const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcodeTerminal = require('qrcode-terminal');
const qrcode = require('qrcode');
const express = require('express');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const app = express();
app.use(express.json({ limit: '10mb' }));

// Set up CORS so E-Portal can access the API
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-WA-Secret');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

const WA_SECRET = (process.env.WA_SECRET || '').trim();
function requireWaSecret(req, res, next) {
    if (!WA_SECRET) return next();
    const provided = String(req.headers['x-wa-secret'] || req.query.secret || '').trim();
    if (provided !== WA_SECRET) {
        return res.status(401).json({ success: false, not_attempted: true, message: 'Unauthorized WA Gateway request.' });
    }
    return next();
}

// ==========================================
// RUNTIME CONFIG & TUNABLES
// ==========================================
const AUTH_DIR = path.join(__dirname, '.wwebjs_auth');
const MAX_BROWSER_RAM_MB = Math.max(250, Number(process.env.WA_MAX_BROWSER_RAM_MB || 520));
const MAX_NODE_RAM_MB = Math.max(180, Number(process.env.WA_MAX_NODE_RAM_MB || 320));
const MAX_TOTAL_RAM_MB = Math.max(400, Number(process.env.WA_MAX_TOTAL_RAM_MB || 680));
const RECYCLE_INTERVAL_HOURS = Math.max(2, Number(process.env.WA_RECYCLE_HOURS || 6));
const MAX_QUEUE_SIZE = 100;
const INIT_TIMEOUT_MS = 95000;

let client = null;
let isReady = false;
let currentQR = '';
let isReinitializing = false;
let initWatchdogTimer = null;
let lastClientReadyAt = 0;
let lastWaState = 'INITIALIZING';
let recycleCount = 0;
let consecutiveHealthFails = 0;
let consecutiveSendFailures = 0;
let consecutiveHighRamTicks = 0;
let consecutiveInitFailures = 0;
let lastBrowserRssMb = 0;
let lastBrowserHeapMb = 0;
let lastRecycleReason = '';
let lastRecycleAt = null;
let isShuttingDown = false;

// Sequential message queue to prevent concurrent spikes in Puppeteer
const sendQueue = [];
let isProcessingQueue = false;

// Anti-Spam / Anti-Duplicate cache: ONLY populated AFTER successful send
const recentMessages = new Map();
// In-flight dedup keys (cleared in finally even if send fails)
const inFlightKeys = new Set();

/**
 * Deteksi path executable Google Chrome atau Microsoft Edge
 * Di Linux/VPS: Biarkan default Puppeteer (menghindari snap wrapper yang sering crash/hang)
 */
function getChromeExecutable() {
    if (process.platform === 'win32') {
        const candidates = [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
            'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
            'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
        ];
        for (const p of candidates) {
            if (p && fs.existsSync(p)) return p;
        }
    }
    if (process.env.PUPPETEER_EXECUTABLE_PATH && fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
        return process.env.PUPPETEER_EXECUTABLE_PATH;
    }
    return undefined;
}

/**
 * Get Chromium main process PID if available
 */
function getBrowserPid() {
    try {
        const proc = client && client.pupBrowser && typeof client.pupBrowser.process === 'function'
            ? client.pupBrowser.process()
            : null;
        return proc && proc.pid ? Number(proc.pid) : null;
    } catch (e) {
        return null;
    }
}

/**
 * Measure total RSS (MB) of Chromium process tree on Linux via /proc (zero subprocess overhead)
 * or fallback to CDP JSHeapUsedSize on non-Linux platforms.
 */
async function measureBrowserMemory() {
    const pid = getBrowserPid();
    let rssMb = 0;
    let heapMb = 0;

    if (pid && process.platform === 'linux') {
        try {
            const entries = fs.readdirSync('/proc');
            const ppidMap = new Map(); // pid -> { ppid, rssKb }
            for (const entry of entries) {
                if (!/^\d+$/.test(entry)) continue;
                try {
                    const status = fs.readFileSync(`/proc/${entry}/status`, 'utf8');
                    const ppidMatch = status.match(/^PPid:\s+(\d+)/m);
                    const rssMatch = status.match(/^VmRSS:\s+(\d+)\s+kB/m);
                    ppidMap.set(Number(entry), {
                        ppid: ppidMatch ? Number(ppidMatch[1]) : 0,
                        rssKb: rssMatch ? Number(rssMatch[1]) : 0
                    });
                } catch (e) {}
            }
            // BFS from main Chromium PID to include renderer, GPU, network, utility children
            const visited = new Set([pid]);
            const stack = [pid];
            let totalKb = 0;
            while (stack.length > 0) {
                const cur = stack.pop();
                const info = ppidMap.get(cur);
                if (info) totalKb += info.rssKb;
                for (const [childPid, childInfo] of ppidMap.entries()) {
                    if (childInfo.ppid === cur && !visited.has(childPid)) {
                        visited.add(childPid);
                        stack.push(childPid);
                    }
                }
            }
            rssMb = Math.round(totalKb / 1024);
        } catch (e) {}
    }

    // Also query CDP Performance.getMetrics for JS Heap inside WhatsApp Web tab
    if (client && client.pupPage && !client.pupPage.isClosed()) {
        let cdp = null;
        try {
            cdp = await Promise.race([
                client.pupPage.target().createCDPSession(),
                new Promise((_, rej) => setTimeout(() => rej(new Error('CDP timeout')), 4000))
            ]);
            const metrics = await Promise.race([
                cdp.send('Performance.getMetrics'),
                new Promise((_, rej) => setTimeout(() => rej(new Error('Metrics timeout')), 4000))
            ]);
            if (metrics && Array.isArray(metrics.metrics)) {
                const used = metrics.metrics.find(m => m.name === 'JSHeapUsedSize');
                if (used && used.value) {
                    heapMb = Math.round(used.value / (1024 * 1024));
                }
            }
        } catch (e) {
        } finally {
            if (cdp) {
                try { await cdp.detach(); } catch (e) {}
            }
        }
    }

    lastBrowserRssMb = rssMb;
    lastBrowserHeapMb = heapMb;
    return { rssMb, heapMb };
}

/**
 * Forcefully terminate a lingering Chromium process tree so zero zombie RAM leaks
 */
function forceKillBrowserPid(pid) {
    if (!pid) return;
    try {
        if (process.platform === 'win32') {
            try {
                execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore', timeout: 5000 });
            } catch (e) {}
        } else {
            // Kill children first on Linux if possible, then main PID
            try {
                execSync(`pkill -9 -P ${pid} 2>/dev/null || true`, { stdio: 'ignore', timeout: 3000 });
            } catch (e) {}
            try {
                process.kill(pid, 'SIGKILL');
            } catch (e) {}
        }
    } catch (e) {}
}

/**
 * Check if an error indicates a broken/zombie Chromium or WhatsApp Web context
 */
function isFatalBrowserError(err) {
    const msg = String((err && err.message) || err || '').toLowerCase();
    const patterns = [
        'target closed',
        'session closed',
        'protocol error',
        'execution context was destroyed',
        'detached frame',
        'navigating frame was detached',
        'browser has disconnected',
        'browser is not connected',
        'page closed',
        'cannot find context',
        'connection closed',
        'not connected',
        'ebadf',
        'epipe',
        'socket hang up',
        'timeout'
    ];
    return patterns.some(p => msg.includes(p));
}

/**
 * Quick pre-flight check to verify Chromium & WA page are actually alive
 */
async function verifyBrowserAlive(timeoutMs = 6000) {
    if (!client || !client.pupBrowser || !client.pupPage) {
        return { alive: false, reason: 'Client/browser belum siap' };
    }
    try {
        if (typeof client.pupBrowser.isConnected === 'function' && !client.pupBrowser.isConnected()) {
            return { alive: false, reason: 'Chromium browser disconnected' };
        }
        if (typeof client.pupPage.isClosed === 'function' && client.pupPage.isClosed()) {
            return { alive: false, reason: 'WhatsApp Web page closed' };
        }
        const ping = await Promise.race([
            client.pupPage.evaluate(() => ({
                ok: true,
                hasWWebJS: Boolean(window.WWebJS),
                online: typeof navigator !== 'undefined' ? navigator.onLine : true
            })),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Page ping timeout')), timeoutMs))
        ]);
        if (!ping || !ping.ok) {
            return { alive: false, reason: 'Page tidak merespon' };
        }
        return { alive: true, hasWWebJS: ping.hasWWebJS, online: ping.online };
    } catch (err) {
        return { alive: false, reason: err.message || 'Page ping gagal' };
    }
}

/**
 * Safe memory cleaning:
 * 1. Trim excessive cached DOM/old messages in inactive chats (tanpa menyentuh Signal session keys)
 * 2. Safe in-browser GC if exposed
 * 3. Chrome DevTools Protocol HeapProfiler GC
 * 4. Node.js V8 GC & dedup map prune
 */
async function cleanBrowserMemory() {
    pruneRecentMessages();
    if (!isReady || !client || !client.pupPage || client.pupPage.isClosed()) return;
    try {
        // 1. Safe in-browser GC + trim bloated message arrays in memory (keep last 25 msgs per chat)
        await Promise.race([
            client.pupPage.evaluate(() => {
                try {
                    const Collections = window.require && window.require('WAWebCollections');
                    if (Collections && Collections.Chat && typeof Collections.Chat.getModelsArray === 'function') {
                        const chats = Collections.Chat.getModelsArray() || [];
                        for (const c of chats) {
                            try {
                                if (c && c.msgs && typeof c.msgs.length === 'number' && c.msgs.length > 40) {
                                    const models = typeof c.msgs.getModelsArray === 'function' ? c.msgs.getModelsArray() : null;
                                    if (models && models.length > 40 && typeof c.msgs.remove === 'function') {
                                        const toRemove = models.slice(0, models.length - 25);
                                        c.msgs.remove(toRemove);
                                    }
                                }
                            } catch (e) {}
                        }
                    }
                    if (typeof window.gc === 'function') {
                        window.gc();
                    }
                } catch (e) {}
            }),
            new Promise((_, rej) => setTimeout(() => rej(new Error('clean evaluate timeout')), 8000))
        ]);

        // 2. Chrome DevTools Protocol HeapProfiler Garbage Collection
        let cdp = null;
        try {
            cdp = await Promise.race([
                client.pupPage.target().createCDPSession(),
                new Promise((_, rej) => setTimeout(() => rej(new Error('CDP open timeout')), 4000))
            ]);
            await Promise.race([
                cdp.send('HeapProfiler.collectGarbage'),
                new Promise((_, rej) => setTimeout(() => rej(new Error('CDP GC timeout')), 6000))
            ]);
        } catch (cdpErr) {
        } finally {
            if (cdp) {
                try { await cdp.detach(); } catch (e) {}
            }
        }

        // 3. Node.js V8 Garbage Collection
        if (typeof global.gc === 'function') {
            global.gc();
        }

        const mem = process.memoryUsage();
        const nodeRssMb = Math.round(mem.rss / 1024 / 1024);
        const nodeHeapMb = Math.round(mem.heapUsed / 1024 / 1024);
        const browserMem = await measureBrowserMemory();
        console.log(`[WA Memory] Cleanup selesai. Node RSS: ${nodeRssMb}MB (Heap: ${nodeHeapMb}MB) | Chromium RSS: ${browserMem.rssMb}MB (JSHeap: ${browserMem.heapMb}MB)`);
    } catch (err) {
        // Silently handle if page is navigating or closed
    }
}

function pruneRecentMessages() {
    const now = Date.now();
    for (const [k, ts] of recentMessages.entries()) {
        const maxAge = k.startsWith('custom:::') ? (12 * 60 * 60 * 1000) : 60000;
        if (now - ts > maxAge) {
            recentMessages.delete(k);
        }
    }
}

/**
 * Wait briefly for client to finish an ongoing recycle (e.g. scheduled 15s restart)
 */
async function waitUntilReady(maxWaitMs = 25000) {
    if (isReady && client) return true;
    if (!isReinitializing && currentQR) return false; // Needs QR scan, don't wait
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
        if (isReady && client) return true;
        if (!isReinitializing && currentQR) return false;
        await new Promise(r => setTimeout(r, 800));
    }
    return Boolean(isReady && client);
}

/**
 * Process outgoing send queue sequentially
 */
async function processSendQueue() {
    if (isProcessingQueue) return;
    isProcessingQueue = true;

    try {
        while (sendQueue.length > 0) {
            const item = sendQueue.shift();
            // Drop expired queued items (> 4 minutes old)
            if (item.enqueuedAt && (Date.now() - item.enqueuedAt) > 4 * 60 * 1000) {
                const expErr = new Error('Pesan kedaluwarsa di antrean WA Gateway.');
                expErr.notAttempted = true;
                item.reject(expErr);
                continue;
            }
            try {
                const result = await executeSendMessage(item.chatId, item.message);
                consecutiveSendFailures = 0;
                item.resolve(result);
            } catch (err) {
                consecutiveSendFailures++;
                item.reject(err);

                // If browser died / hung or multiple consecutive sends failed, auto-recycle Chromium cleanly
                if (isFatalBrowserError(err) || consecutiveSendFailures >= 2) {
                    console.error(`[WA Recovery] Kegagalan kirim fatal (#${consecutiveSendFailures}: ${err.message}). Memicu auto-recycle browser tanpa hapus sesi...`);
                    isReady = false;
                    lastWaState = 'RECOVERING';
                    setImmediate(() => {
                        resetAndReinit(false, `send_failure: ${err.message}`);
                    });
                }
            }
            // Small breathing window between sends (350ms) to keep CPU & RAM flat
            await new Promise(r => setTimeout(r, 350));
        }
    } finally {
        isProcessingQueue = false;
    }
}

/**
 * Execute actual message send via whatsapp-web.js
 * Dioptimalkan untuk pesan personal (@c.us) dan grup WhatsApp (@g.us)
 * ZERO false-positive: hanya mengembalikan sukses bila pesan benar-benar terkonfirmasi terkirim.
 */
async function executeSendMessage(chatId, message) {
    const isGroup = chatId.endsWith('@g.us');
    const sendOptions = {
        linkPreview: false // Hindari overhead parsing link preview
    };

    // Pre-flight check: pastikan browser & halaman WhatsApp Web benar-benar hidup sebelum kirim
    const preflight = await verifyBrowserAlive(6000);
    if (!preflight.alive) {
        const err = new Error(`WhatsApp Web tidak responsif (${preflight.reason}). Gateway akan otomatis restart sesi.`);
        err.notAttempted = true;
        throw err;
    }

    // Timeout: 60 detik untuk group chat (fan-out enkripsi), 30 detik untuk personal
    const timeoutDuration = isGroup ? 60000 : 30000;
    const sendStartSec = Math.floor(Date.now() / 1000) - 3;

    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
            reject(new Error(`Timeout ${timeoutDuration / 1000}s: WhatsApp Web lambat/hang menunggu respon ${isGroup ? 'grup' : 'chat'}.`));
        }, timeoutDuration);
    });

    try {
        const sendAction = (async () => {
            let lastErrMsg = '';
            let attemptedDispatch = false;

            // 1. Evaluasi pengiriman langsung di browser page context (paling andal untuk grup)
            if (client && client.pupPage && typeof client.pupPage.evaluate === 'function') {
                try {
                    const result = await client.pupPage.evaluate(async (targetChatId, textContent, options, isGroupChat) => {
                        try {
                            const WWebJS = window.WWebJS;
                            if (!WWebJS || !window.require) return { error: 'WWebJS belum terinisialisasi di halaman', notAttempted: true };

                            const Collections = window.require('WAWebCollections');
                            const WidFactory = window.require('WAWebWidFactory');
                            if (!Collections || !Collections.Chat || !WidFactory) {
                                return { error: 'WAWebCollections tidak tersedia', notAttempted: true };
                            }

                            const chatWid = WidFactory.createWid(targetChatId);
                            let chat = Collections.Chat.get(chatWid);

                            // Jika belum ada di memory, cari di database internal WhatsApp
                            if (!chat && typeof Collections.Chat.find === 'function') {
                                try {
                                    chat = await Collections.Chat.find(chatWid);
                                } catch (findErr) {}
                            }

                            // Fallback findOrCreateLatestChat untuk personal chat
                            if (!chat && !isGroupChat) {
                                try {
                                    const findAction = window.require('WAWebFindChatAction');
                                    if (findAction && typeof findAction.findOrCreateLatestChat === 'function') {
                                        const res = await findAction.findOrCreateLatestChat(chatWid);
                                        chat = res ? res.chat : null;
                                    }
                                } catch (findActionErr) {}
                            }

                            if (!chat) {
                                if (isGroupChat) {
                                    return {
                                        notAttempted: true,
                                        fatalNotFound: true,
                                        error: `Grup ${targetChatId} tidak ditemukan di akun WhatsApp ini. Pastikan akun WhatsApp yang di-scan adalah anggota grup tersebut, atau buka menu WhatsApp Gateway dan klik Refresh Grup untuk memilih grup yang benar.`
                                    };
                                }
                                return {
                                    notAttempted: true,
                                    fatalNotFound: true,
                                    error: `Nomor/Chat ${targetChatId} tidak ditemukan di WhatsApp.`
                                };
                            }

                            // Untuk grup: pastikan metadata peserta sudah termuat sebelum kirim agar fan-out enkripsi tidak macet
                            if (isGroupChat && chat.groupMetadata && typeof chat.groupMetadata.update === 'function') {
                                try {
                                    if (!chat.groupMetadata.participants || chat.groupMetadata.participants.length === 0) {
                                        await chat.groupMetadata.update();
                                    }
                                } catch (gmErr) {}
                            }

                            const sent = await WWebJS.sendMessage(chat, textContent, options);
                            return { success: true, messageId: sent ? (sent.id?._serialized || 'ok') : 'ok' };
                        } catch (evalErr) {
                            return { error: evalErr.message || String(evalErr), attempted: true };
                        }
                    }, chatId, message, sendOptions, isGroup);

                    if (result) {
                        if (result.success) {
                            return result;
                        }
                        if (result.fatalNotFound) {
                            const nfErr = new Error(result.error);
                            nfErr.notAttempted = true;
                            throw nfErr;
                        }
                        if (result.attempted) attemptedDispatch = true;
                        if (result.error) {
                            lastErrMsg = result.error;
                            console.log(`[WA Send] Direct evaluate warning: ${result.error}. Mencoba fallback library...`);
                        }
                    }
                } catch (browserErr) {
                    if (browserErr.notAttempted) throw browserErr;
                    lastErrMsg = browserErr.message || String(browserErr);
                    console.log(`[WA Send] Direct evaluate error: ${lastErrMsg}.`);
                    if (isFatalBrowserError(browserErr)) {
                        throw browserErr;
                    }
                }
            }

            // 2. Fallback via library client.sendMessage
            try {
                attemptedDispatch = true;
                const sentMsg = await client.sendMessage(chatId, message, sendOptions);
                if (sentMsg) return { success: true, messageId: sentMsg.id?._serialized || 'ok' };
            } catch (libErr) {
                lastErrMsg = libErr.message || String(libErr);
                console.log(`[WA Send] client.sendMessage warning: ${lastErrMsg}`);
                if (isFatalBrowserError(libErr)) {
                    throw libErr;
                }
            }

            // 3. Fallback via chat.sendMessage
            try {
                const chat = await client.getChatById(chatId);
                if (chat && typeof chat.sendMessage === 'function') {
                    attemptedDispatch = true;
                    const resChat = await chat.sendMessage(message, sendOptions);
                    if (resChat) return { success: true, messageId: resChat.id?._serialized || 'ok' };
                }
            } catch (chatErr) {
                lastErrMsg = chatErr.message || String(chatErr);
                console.log(`[WA Send] chat.sendMessage warning: ${lastErrMsg}`);
                if (isFatalBrowserError(chatErr)) {
                    throw chatErr;
                }
            }

            // 4. Verifikasi ketat di page context: pastikan ada pesan keluar BARU yang cocok (timestamp >= sendStartSec & isi cocok)
            if (client && client.pupPage && !client.pupPage.isClosed()) {
                const snippet = String(message).trim().slice(0, 48);
                const verified = await client.pupPage.evaluate((targetChatId, minTs, bodyPrefix) => {
                    try {
                        const Collections = window.require('WAWebCollections');
                        const WidFactory = window.require('WAWebWidFactory');
                        const chatWid = WidFactory.createWid(targetChatId);
                        const chat = Collections.Chat.get(chatWid);
                        if (!chat || !chat.msgs) return false;
                        const models = typeof chat.msgs.getModelsArray === 'function'
                            ? chat.msgs.getModelsArray()
                            : [];
                        const recent = models.slice(-6);
                        for (let i = recent.length - 1; i >= 0; i--) {
                            const m = recent[i];
                            const isOut = Boolean(m && (m.self === 'out' || m.id?.fromMe));
                            const msgTs = Number(m && m.t ? m.t : 0);
                            const msgBody = String((m && (m.body || m.caption)) || '').trim();
                            if (isOut && msgTs >= minTs && (!bodyPrefix || msgBody.startsWith(bodyPrefix))) {
                                return true;
                            }
                        }
                        return false;
                    } catch (e) {
                        return false;
                    }
                }, chatId, sendStartSec, snippet).catch(() => false);

                if (verified) {
                    console.log(`[WA Send] Terverifikasi pesan baru berhasil keluar di chat ${chatId}`);
                    return { success: true, messageId: 'verified_out' };
                }
            }

            // JANGAN berbohong mengembalikan success jika semua metode gagal!
            const failErr = new Error(lastErrMsg || `Gagal mengirim pesan ke ${chatId} (tidak ada konfirmasi dari WhatsApp Web).`);
            if (!attemptedDispatch) {
                failErr.notAttempted = true;
            }
            throw failErr;
        })();

        const sentMsg = await Promise.race([sendAction, timeoutPromise]);
        clearTimeout(timeoutId);
        return sentMsg;
    } catch (err) {
        clearTimeout(timeoutId);
        throw err;
    }
}

/**
 * Attach crash/disconnect listeners directly to Puppeteer browser & page
 */
function attachPuppeteerWatchers() {
    if (!client) return;
    try {
        if (client.pupBrowser && !client.pupBrowser.__waWatched) {
            client.pupBrowser.__waWatched = true;
            client.pupBrowser.on('disconnected', () => {
                if (isReinitializing || isShuttingDown) return;
                console.error('[WA Watchdog] Chromium browser terputus tiba-tiba! Memulai pemulihan otomatis...');
                isReady = false;
                lastWaState = 'BROWSER_DISCONNECTED';
                setTimeout(() => resetAndReinit(false, 'browser_disconnected'), 2000);
            });
        }
        if (client.pupPage && !client.pupPage.__waWatched) {
            client.pupPage.__waWatched = true;
            client.pupPage.on('close', () => {
                if (isReinitializing || isShuttingDown) return;
                console.error('[WA Watchdog] Tab WhatsApp Web tertutup tiba-tiba! Memulai pemulihan otomatis...');
                isReady = false;
                lastWaState = 'PAGE_CLOSED';
                setTimeout(() => resetAndReinit(false, 'page_closed'), 2000);
            });
            client.pupPage.on('error', (pageErr) => {
                if (isReinitializing || isShuttingDown) return;
                console.error('[WA Watchdog] Tab WhatsApp Web crash (OOM/renderer error):', pageErr.message);
                isReady = false;
                lastWaState = 'PAGE_CRASHED';
                setTimeout(() => resetAndReinit(false, 'page_crashed'), 2000);
            });
        }
    } catch (e) {}
}

/**
 * Initialize WhatsApp Client instance
 */
function initClient() {
    if (isShuttingDown) return;
    isReady = false;
    currentQR = '';
    lastWaState = 'INITIALIZING';

    if (initWatchdogTimer) {
        clearTimeout(initWatchdogTimer);
        initWatchdogTimer = null;
    }

    console.log('[WA] Menginisialisasi WhatsApp Client...');

    const chromePath = getChromeExecutable();
    if (chromePath) {
        console.log(`[WA] Menggunakan Chrome/Browser: ${chromePath}`);
    } else {
        console.log('[WA] Menggunakan browser bawaan Puppeteer.');
    }

    const activeClient = new Client({
        authStrategy: new LocalAuth({
            dataPath: AUTH_DIR
        }),
        webVersionCache: { type: 'none' },
        puppeteer: {
            headless: true,
            executablePath: chromePath,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--disable-gpu',
                '--disable-software-rasterizer',
                '--disable-default-apps',
                '--disable-extensions',
                '--disable-sync',
                '--disable-translate',
                '--disable-breakpad',
                '--disable-crash-reporter',
                '--disable-component-update',
                '--disable-domain-reliability',
                '--disable-background-networking',
                '--disable-ipc-flooding-protection',
                '--hide-scrollbars',
                '--metrics-recording-only',
                '--mute-audio',
                '--no-default-browser-check',
                '--safebrowsing-disable-auto-update',
                // Optimasi Background & RAM aman
                '--disable-background-timer-throttling',
                '--disable-backgrounding-occluded-windows',
                '--disable-renderer-backgrounding',
                '--renderer-process-limit=1',
                '--disable-features=Translate,OptimizationHints,MediaRouter,DialMediaRouteProvider,AudioServiceOutOfProcess',
                '--js-flags=--expose-gc --max-old-space-size=384'
            ]
        }
    });
    client = activeClient;

    // Watchdog: jika client tidak mencapai 'ready' atau 'qr' dalam 95 detik, otomatis retry
    initWatchdogTimer = setTimeout(() => {
        if (client === activeClient && !isReady && !currentQR && !isShuttingDown) {
            consecutiveInitFailures++;
            console.error(`[WA Init Watchdog] Inisialisasi hang > ${INIT_TIMEOUT_MS / 1000}s (percobaan #${consecutiveInitFailures}). Merestart client...`);
            if (consecutiveInitFailures >= 3) {
                console.error('[WA Fatal Recovery] Gagal inisialisasi 3x berturut-turut. Keluar agar PM2 restart bersih...');
                forceKillBrowserPid(getBrowserPid());
                process.exit(1);
            }
            resetAndReinit(false, 'init_timeout');
        }
    }, INIT_TIMEOUT_MS);

    activeClient.on('qr', async (qr) => {
        if (client !== activeClient) return;
        if (initWatchdogTimer) { clearTimeout(initWatchdogTimer); initWatchdogTimer = null; }
        consecutiveInitFailures = 0;
        lastWaState = 'QR_REQUIRED';
        attachPuppeteerWatchers();

        console.log('\n[WA] ======================================================');
        console.log('[WA] SILAKAN SCAN QR CODE DI BAWAH INI UNTUK LOGIN WHATSAPP:');
        console.log('[WA] Atau buka E-Portal -> Pengaturan WA untuk scan via web');
        console.log('[WA] ======================================================\n');
        qrcodeTerminal.generate(qr, { small: true });

        try {
            currentQR = await qrcode.toDataURL(qr);
        } catch (err) {
            console.error('[WA] Failed to generate QR Data URL', err);
        }
    });

    activeClient.on('ready', () => {
        if (client !== activeClient) return;
        if (initWatchdogTimer) { clearTimeout(initWatchdogTimer); initWatchdogTimer = null; }
        console.log('\n[WA] ======================================================');
        console.log('[WA] WhatsApp Client BERHASIL TERHUBUNG & SIAP DIGUNAKAN!');
        console.log('[WA] ======================================================\n');
        isReady = true;
        isReinitializing = false;
        currentQR = '';
        lastWaState = 'CONNECTED';
        lastClientReadyAt = Date.now();
        consecutiveHealthFails = 0;
        consecutiveSendFailures = 0;
        consecutiveHighRamTicks = 0;
        consecutiveInitFailures = 0;
        attachPuppeteerWatchers();
        setTimeout(cleanBrowserMemory, 5000);
    });

    activeClient.on('authenticated', () => {
        if (client !== activeClient) return;
        console.log('[WA] Sesi WhatsApp berhasil diautentikasi (Authenticated)!');
        lastWaState = 'AUTHENTICATED';
        attachPuppeteerWatchers();
    });

    activeClient.on('change_state', (state) => {
        if (client !== activeClient) return;
        lastWaState = String(state || 'UNKNOWN');
        console.log(`[WA State] Status berubah: ${lastWaState}`);
        if (['CONFLICT', 'UNPAIRED', 'UNLAUNCHED', 'TIMEOUT'].includes(lastWaState)) {
            isReady = false;
        }
    });

    activeClient.on('auth_failure', (msg) => {
        if (client !== activeClient) return;
        console.error('[WA] Auth failure:', msg);
        lastWaState = 'AUTH_FAILURE';
        resetAndReinit(true, 'auth_failure');
    });

    activeClient.on('disconnected', (reason) => {
        if (client !== activeClient || isReinitializing || isShuttingDown) return;
        console.log('[WA] Client terputus (disconnected):', reason);
        isReady = false;
        currentQR = '';
        lastWaState = 'DISCONNECTED';
        const isLoggedOut = String(reason || '').toUpperCase().includes('LOGOUT');
        setTimeout(() => {
            resetAndReinit(isLoggedOut, `disconnected:${reason}`);
        }, 3000);
    });

    activeClient.initialize().catch(err => {
        if (client !== activeClient || isShuttingDown) return;
        consecutiveInitFailures++;
        console.error(`[WA] Initialize Error (#${consecutiveInitFailures}):`, err.message);
        if (consecutiveInitFailures >= 3) {
            console.error('[WA Fatal Recovery] Initialize gagal 3x berturut-turut. Keluar agar PM2 restart bersih...');
            forceKillBrowserPid(getBrowserPid());
            process.exit(1);
        }
        const delayMs = Math.min(30000, consecutiveInitFailures * 10000);
        setTimeout(() => resetAndReinit(false, `init_error:${err.message}`), delayMs);
    });
}

/**
 * Gracefully teardown old client (with hard timeout & PID cleanup), purge session if requested, and spawn fresh client
 */
async function resetAndReinit(deleteSession = false, reason = 'manual') {
    if (isShuttingDown) return;
    if (isReinitializing) {
        console.log(`[WA] Reset sedang berjalan, melewati permintaan duplikat (${reason}).`);
        return;
    }
    isReinitializing = true;
    isReady = false;
    currentQR = '';
    lastWaState = 'RECYCLING';
    lastRecycleReason = reason;
    lastRecycleAt = new Date().toISOString();
    recycleCount++;

    if (initWatchdogTimer) {
        clearTimeout(initWatchdogTimer);
        initWatchdogTimer = null;
    }

    console.log(`[WA] Mereset client WhatsApp (deleteSession: ${deleteSession}, reason: ${reason}, recycle #${recycleCount})...`);

    const oldClient = client;
    const oldPid = getBrowserPid();
    client = null;

    if (oldClient) {
        if (deleteSession) {
            try {
                await Promise.race([
                    oldClient.logout().catch(() => {}),
                    new Promise(res => setTimeout(res, 3000))
                ]);
            } catch (e) {}
        }

        // Batasi destroy() maksimal 10 detik agar tidak deadlock bila Chromium hang
        try {
            await Promise.race([
                oldClient.destroy().catch(() => {}),
                new Promise(res => setTimeout(res, 10000))
            ]);
        } catch (e) {}
    }

    // Pastikan proses Chromium lama benar-benar mati (anti-zombie RAM leak)
    if (oldPid) {
        forceKillBrowserPid(oldPid);
    }

    if (deleteSession) {
        await new Promise(res => setTimeout(res, 1500));

        if (fs.existsSync(AUTH_DIR)) {
            try {
                fs.rmSync(AUTH_DIR, { recursive: true, force: true });
                console.log('[WA] Direktori sesi berhasil dibersihkan.');
            } catch (err) {
                console.warn('[WA] Warning deleting session dir:', err.message);
            }
        }
    } else {
        await new Promise(res => setTimeout(res, 1500));
    }

    if (typeof global.gc === 'function') {
        try { global.gc(); } catch (e) {}
    }

    isReinitializing = false;
    initClient();
}

// Start WhatsApp on startup
initClient();

// Handle graceful shutdown & uncaught errors
const shutdownGracefully = async (signal) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`\n[WA] Menerima sinyal ${signal}. Menutup client dengan aman...`);
    const pid = getBrowserPid();
    if (client) {
        try {
            await Promise.race([
                client.destroy().catch(() => {}),
                new Promise(res => setTimeout(res, 6000))
            ]);
            console.log('[WA] Client berhasil ditutup.');
        } catch (e) {
            console.error('[WA] Gagal menutup client:', e.message);
        }
    }
    if (pid) forceKillBrowserPid(pid);
    process.exit(0);
};

process.on('SIGINT', () => shutdownGracefully('SIGINT'));
process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
process.on('unhandledRejection', (reason) => {
    const msg = String((reason && reason.message) || reason || '');
    console.error('[WA UnhandledRejection]', msg);
    if (isFatalBrowserError(msg) && !isReinitializing && !isShuttingDown) {
        isReady = false;
        setTimeout(() => resetAndReinit(false, 'unhandled_rejection'), 2000);
    }
});

// ==========================================
// HTTP API ENDPOINTS
// ==========================================

// Health check endpoint
app.get('/', async (req, res) => {
    const mem = process.memoryUsage();
    const nodeRssMb = Math.round(mem.rss / 1024 / 1024);
    const nodeHeapMb = Math.round(mem.heapUsed / 1024 / 1024);
    const totalRssMb = nodeRssMb + lastBrowserRssMb;
    res.json({
        name: 'E-Portal WhatsApp Gateway API (Self-Healing & Memory-Guarded)',
        status: isReady ? 'connected' : (currentQR ? 'qr_ready' : (isReinitializing ? 'restarting' : 'initializing')),
        isReady,
        isReinitializing,
        wa_state: lastWaState,
        hasQr: Boolean(currentQR),
        uptime_sec: Math.round(process.uptime()),
        recycle_count: recycleCount,
        last_recycle_reason: lastRecycleReason || null,
        last_recycle_at: lastRecycleAt,
        consecutive_send_failures: consecutiveSendFailures,
        memory: {
            rss_mb: nodeRssMb,
            heap_mb: nodeHeapMb,
            browser_rss_mb: lastBrowserRssMb,
            browser_heap_mb: lastBrowserHeapMb,
            total_rss_mb: totalRssMb,
            max_browser_ram_mb: MAX_BROWSER_RAM_MB,
            max_total_ram_mb: MAX_TOTAL_RAM_MB
        },
        queue_length: sendQueue.length
    });
});

// Endpoint to check status and get QR Code
app.get('/status', (req, res) => {
    res.json({
        isReady,
        qr: currentQR,
        wa_state: lastWaState,
        isReinitializing,
        browser_rss_mb: lastBrowserRssMb
    });
});

// Endpoint to trigger manual memory cleanup
app.post('/clean-memory', requireWaSecret, async (req, res) => {
    await cleanBrowserMemory();
    const mem = process.memoryUsage();
    res.json({
        success: true,
        message: 'Pembersihan memori aman selesai.',
        memory: {
            rss_mb: Math.round(mem.rss / 1024 / 1024),
            heap_mb: Math.round(mem.heapUsed / 1024 / 1024),
            browser_rss_mb: lastBrowserRssMb,
            browser_heap_mb: lastBrowserHeapMb
        }
    });
});

// Endpoint to recycle browser cleanly WITHOUT losing QR session
app.post('/restart', requireWaSecret, async (req, res) => {
    res.json({
        success: true,
        message: 'Browser WhatsApp sedang di-refresh ulang tanpa memutus sesi login (estimasi 10-20 detik).'
    });
    setImmediate(() => {
        resetAndReinit(false, 'manual_api_restart');
    });
});

// Endpoint to disconnect / logout device session
app.post('/logout', requireWaSecret, async (req, res) => {
    try {
        console.log('[WA] Memutuskan koneksi WhatsApp...');
        res.json({
            success: true,
            message: 'Koneksi WhatsApp berhasil diputuskan. Silakan tunggu beberapa detik dan lakukan scan Barcode baru.'
        });

        setImmediate(async () => {
            await resetAndReinit(true, 'manual_logout');
        });
    } catch (error) {
        console.error('[WA Logout Error]', error);
        res.status(500).json({ success: false, message: 'Gagal memutuskan koneksi: ' + error.message });
    }
});

// Endpoint to list WhatsApp Groups (Fast & Pure Local - Zero Network Blocking)
app.get('/groups', requireWaSecret, async (req, res) => {
    if (!isReady || !client) {
        const recovered = await waitUntilReady(15000);
        if (!recovered) {
            return res.status(503).json({ success: false, message: 'WhatsApp Client belum terhubung. Silakan tunggu beberapa detik atau scan QR Code terlebih dahulu.' });
        }
    }

    try {
        console.log('[WA Groups] Mengambil daftar grup WhatsApp secara lokal...');
        let groups = [];
        if (client.pupPage && typeof client.pupPage.evaluate === 'function') {
            groups = await Promise.race([
                client.pupPage.evaluate(async () => {
                    const groupMap = new Map();
                    try {
                        const Collections = window.require('WAWebCollections');
                        if (Collections) {
                            if (Collections.Chat && typeof Collections.Chat.getModelsArray === 'function') {
                                const chats = Collections.Chat.getModelsArray() || [];
                                for (const c of chats) {
                                    try {
                                        const rawId = c.id?._serialized || (c.id && typeof c.id.toString === 'function' ? c.id.toString() : '');
                                        const isGroup = Boolean(c.isGroup) || (rawId && rawId.endsWith('@g.us')) || Boolean(c.groupMetadata);
                                        if (isGroup && rawId && rawId.endsWith('@g.us')) {
                                            const name = c.name || c.formattedTitle || (c.contact && (c.contact.name || c.contact.pushname)) || 'Grup WhatsApp';
                                            groupMap.set(rawId, { id: rawId, name: String(name).trim() || 'Grup WhatsApp' });
                                        }
                                    } catch (e) {}
                                }
                            }

                            if (Collections.Contact && typeof Collections.Contact.getModelsArray === 'function') {
                                const contacts = Collections.Contact.getModelsArray() || [];
                                for (const c of contacts) {
                                    try {
                                        const rawId = c.id?._serialized || (c.id && typeof c.id.toString === 'function' ? c.id.toString() : '');
                                        const isGroup = Boolean(c.isGroup) || (rawId && rawId.endsWith('@g.us'));
                                        if (isGroup && rawId && rawId.endsWith('@g.us') && !groupMap.has(rawId)) {
                                            const name = c.name || c.pushname || c.formattedTitle || 'Grup WhatsApp';
                                            groupMap.set(rawId, { id: rawId, name: String(name).trim() || 'Grup WhatsApp' });
                                        }
                                    } catch (e) {}
                                }
                            }

                            const gmColl = Collections.GroupMetadata || Collections.WAWebGroupMetadataCollection;
                            if (gmColl && typeof gmColl.getModelsArray === 'function') {
                                const gmList = gmColl.getModelsArray() || [];
                                for (const gm of gmList) {
                                    try {
                                        const rawId = gm.id?._serialized || (gm.id && typeof gm.id.toString === 'function' ? gm.id.toString() : '');
                                        if (rawId && rawId.endsWith('@g.us') && !groupMap.has(rawId)) {
                                            const name = gm.subject || 'Grup WhatsApp';
                                            groupMap.set(rawId, { id: rawId, name: String(name).trim() || 'Grup WhatsApp' });
                                        }
                                    } catch (e) {}
                                }
                            }
                        }
                    } catch (e) {}

                    return Array.from(groupMap.values());
                }),
                new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout membaca daftar grup dari WhatsApp Web.')), 20000))
            ]);
        }

        console.log(`[WA Groups] Ditemukan ${(groups || []).length} grup WhatsApp.`);
        res.json({ success: true, groups: groups || [] });
    } catch (error) {
        console.error('[WA Groups Error]', error.message);
        if (isFatalBrowserError(error)) {
            isReady = false;
            setImmediate(() => resetAndReinit(false, 'groups_eval_error'));
        }
        res.status(500).json({ success: false, message: 'Gagal mengambil daftar grup: ' + error.message });
    }
});

// Endpoint to send message (Supports individual numbers & group IDs)
app.post('/send', requireWaSecret, async (req, res) => {
    // Jika sedang auto-recycle / reconnect singkat, tunggu hingga 25 detik agar pesan tetap terkirim mulus
    if (!isReady || !client) {
        const recovered = await waitUntilReady(25000);
        if (!recovered) {
            return res.status(503).json({
                success: false,
                not_attempted: true,
                message: isReinitializing
                    ? 'WhatsApp Gateway sedang menyegarkan sesi otomatis. Silakan coba beberapa detik lagi.'
                    : 'WhatsApp Client belum terhubung. Harap scan QR Code terlebih dahulu.'
            });
        }
    }

    const { number, message, dedup_key } = req.body;

    if (!number || !message) {
        return res.status(400).json({ success: false, not_attempted: true, message: 'Nomor tujuan atau pesan tidak boleh kosong.' });
    }

    if (sendQueue.length >= MAX_QUEUE_SIZE) {
        return res.status(503).json({ success: false, not_attempted: true, message: 'Antrean pengiriman WhatsApp sedang penuh. Silakan coba sebentar lagi.' });
    }

    let inFlightToken = '';
    try {
        let chatId = '';
        const numStr = String(number).trim();

        // Deteksi format Group vs Personal
        if (numStr.includes('@g.us')) {
            chatId = numStr;
        } else if (numStr.includes('@c.us')) {
            chatId = numStr;
        } else if (numStr.startsWith('120363') || numStr.includes('-') || numStr.endsWith('-group')) {
            const cleanGroup = numStr.replace(/-group$/, '');
            chatId = cleanGroup.endsWith('@g.us') ? cleanGroup : `${cleanGroup}@g.us`;
        } else {
            let formattedNumber = numStr.replace(/\D/g, '');
            if (formattedNumber.startsWith('0')) {
                formattedNumber = '62' + formattedNumber.substring(1);
            }
            chatId = `${formattedNumber}@c.us`;
        }

        const now = Date.now();
        const customDedupKey = dedup_key ? `custom:::${chatId}:::${String(dedup_key).trim()}` : '';
        const dedupKey = `${chatId}:::${message}`;
        inFlightToken = customDedupKey || dedupKey;

        // 1) Anti-duplicate hanya menolak jika pengiriman sebelumnya BENAR-BENAR BERHASIL
        if (customDedupKey && recentMessages.has(customDedupKey) && (now - recentMessages.get(customDedupKey)) < 12 * 60 * 60 * 1000) {
            console.log(`[WA Dedup] Broadcast otomatis dengan kunci ${dedup_key} sudah pernah terkirim ke ${chatId}. Melewati duplikat.`);
            return res.json({ success: true, message: 'Broadcast harian sudah terkirim sebelumnya.' });
        }

        if (recentMessages.has(dedupKey) && (now - recentMessages.get(dedupKey)) < 5000) {
            console.log(`[WA Dedup] Double-click terdeteksi ke ${chatId}. Melewati pengiriman.`);
            return res.json({ success: true, message: 'Pesan sudah terkirim.' });
        }

        // 2) Cegah pengiriman bersamaan saat pesan identik sedang dalam proses
        if (inFlightKeys.has(inFlightToken)) {
            console.log(`[WA Dedup] Pesan yang sama sedang diproses untuk ${chatId}.`);
            return res.json({ success: true, message: 'Pesan sedang dalam proses pengiriman.' });
        }

        inFlightKeys.add(inFlightToken);

        // Masukkan ke antrean berurutan (Sequential Queue) untuk stabilitas
        await new Promise((resolve, reject) => {
            sendQueue.push({
                chatId,
                message,
                customDedupKey,
                enqueuedAt: Date.now(),
                resolve,
                reject
            });
            processSendQueue();
        });

        // Catat dedup HANYA SETELAH pesan benar-benar berhasil terkirim
        const sentTs = Date.now();
        recentMessages.set(dedupKey, sentTs);
        if (customDedupKey) {
            recentMessages.set(customDedupKey, sentTs);
        }
        if (recentMessages.size > 200) {
            pruneRecentMessages();
        }

        console.log(`[WA] Berhasil mengirim pesan ke ${chatId}`);
        res.json({ success: true, message: 'Pesan berhasil terkirim ke WhatsApp.' });
    } catch (error) {
        console.error('[WA Send Error]', error.message);
        const statusCode = error.notAttempted ? 503 : 500;
        res.status(statusCode).json({
            success: false,
            not_attempted: Boolean(error.notAttempted),
            message: 'Gagal mengirim pesan: ' + error.message
        });
    } finally {
        if (inFlightToken) {
            inFlightKeys.delete(inFlightToken);
        }
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`\n======================================================`);
    console.log(`WhatsApp API Server running on port ${PORT}`);
    console.log(`Endpoint: POST http://localhost:${PORT}/send`);
    console.log(`Status:   GET  http://localhost:${PORT}/status`);
    console.log(`Limits:   Browser <= ${MAX_BROWSER_RAM_MB}MB | Total <= ${MAX_TOTAL_RAM_MB}MB | Recycle: ${RECYCLE_INTERVAL_HOURS}h`);
    console.log(`======================================================\n`);
});

// ==========================================
// 1. CONNECTION & ZOMBIE-TAB HEALTH WATCHDOG (Setiap 45 detik)
// ==========================================
setInterval(async () => {
    if (!isReady || isReinitializing || isShuttingDown || isProcessingQueue) return;

    try {
        const health = await verifyBrowserAlive(8000);
        if (!health.alive) {
            consecutiveHealthFails++;
            console.warn(`[WA Health Watchdog] Browser/tab tidak responsif (${health.reason}) [${consecutiveHealthFails}/2]`);
        } else {
            let state = 'UNKNOWN';
            try {
                state = await Promise.race([
                    client.getState(),
                    new Promise((_, rej) => setTimeout(() => rej(new Error('getState timeout')), 8000))
                ]);
            } catch (stErr) {
                state = 'TIMEOUT';
            }
            lastWaState = String(state || 'UNKNOWN');

            if (lastWaState === 'CONNECTED') {
                consecutiveHealthFails = 0;
                return;
            }
            consecutiveHealthFails++;
            console.warn(`[WA Health Watchdog] State WA bukan CONNECTED (${lastWaState}) [${consecutiveHealthFails}/2]`);
        }

        if (consecutiveHealthFails >= 2) {
            console.error(`[WA Health Watchdog] Koneksi/tab WA macet (state: ${lastWaState}). Melakukan auto-recycle browser tanpa hapus sesi...`);
            consecutiveHealthFails = 0;
            await resetAndReinit(false, `health_watchdog:${lastWaState}`);
        }
    } catch (e) {}
}, 45 * 1000);

// ==========================================
// 2. REAL MEMORY WATCHDOG: NODE + CHROMIUM (Setiap 60 detik)
// ==========================================
setInterval(async () => {
    if (isReinitializing || isShuttingDown) return;

    try {
        const mem = process.memoryUsage();
        const nodeRssMb = Math.round(mem.rss / 1024 / 1024);
        const browserMem = await measureBrowserMemory();
        const totalRssMb = nodeRssMb + browserMem.rssMb;

        // Hard guard jika Node.js sendiri bocor parah -> keluar bersih agar PM2 restart
        if (nodeRssMb > MAX_NODE_RAM_MB + 120 && sendQueue.length === 0 && !isProcessingQueue) {
            console.error(`[WA Memory Watchdog] Node RSS kritis (${nodeRssMb}MB). Keluar bersih agar PM2 restart...`);
            await shutdownGracefully('HIGH_NODE_RAM');
            return;
        }

        const isBrowserHigh = browserMem.rssMb > MAX_BROWSER_RAM_MB || browserMem.heapMb > 320;
        const isTotalHigh = totalRssMb > MAX_TOTAL_RAM_MB;
        const isNodeHigh = nodeRssMb > MAX_NODE_RAM_MB;

        if (isBrowserHigh || isTotalHigh || isNodeHigh) {
            consecutiveHighRamTicks++;
            console.log(`[WA Memory Watchdog] RAM tinggi (Node: ${nodeRssMb}MB, Chromium: ${browserMem.rssMb}MB, JSHeap: ${browserMem.heapMb}MB, Total: ${totalRssMb}MB) [tick #${consecutiveHighRamTicks}]`);
            await cleanBrowserMemory();

            // Jika setelah GC memori masih tetap tinggi (2x berturut-turut) dan tidak sedang mengirim, recycle Chromium!
            if (consecutiveHighRamTicks >= 2 && sendQueue.length === 0 && !isProcessingQueue) {
                console.warn(`[WA Memory Watchdog] Memori Chromium tetap tinggi (${lastBrowserRssMb}MB / Total ${nodeRssMb + lastBrowserRssMb}MB). Melakukan auto-recycle browser untuk mengosongkan RAM...`);
                consecutiveHighRamTicks = 0;
                await resetAndReinit(false, `high_memory:browser=${lastBrowserRssMb}MB,total=${nodeRssMb + lastBrowserRssMb}MB`);
            }
        } else {
            consecutiveHighRamTicks = 0;
        }
    } catch (e) {}
}, 60 * 1000);

// ==========================================
// 3. PERIODIC GC (Setiap 10 menit) & PREVENTIVE BROWSER RECYCLE (Tiap N jam saat idle)
// ==========================================
setInterval(async () => {
    if (!isReady || isReinitializing || isShuttingDown) return;

    await cleanBrowserMemory();

    // Preventive recycle agar Chromium selalu segar sebelum sempat hang/full memory
    const readyAgeHours = lastClientReadyAt > 0 ? ((Date.now() - lastClientReadyAt) / (1000 * 60 * 60)) : 0;
    if (readyAgeHours >= RECYCLE_INTERVAL_HOURS && sendQueue.length === 0 && !isProcessingQueue) {
        console.log(`[WA Preventive Recycle] Chromium sudah aktif ${readyAgeHours.toFixed(1)} jam (batas ${RECYCLE_INTERVAL_HOURS} jam). Menyegarkan browser saat idle...`);
        await resetAndReinit(false, `scheduled_recycle_${RECYCLE_INTERVAL_HOURS}h`);
    }
}, 10 * 60 * 1000);

// ==========================================
// 4. BACKGROUND AUTO-SYNC POLLING (Setiap 15 detik)
// Mendukung VPS (/modules/...) dan Localhost (/eportal/modules/...)
// ==========================================
let resolvedAutoSyncUrl = null;
let isAutoSyncPolling = false;

setInterval(async () => {
    if (isAutoSyncPolling || isShuttingDown) return;
    isAutoSyncPolling = true;
    try {
        const envAutoSyncUrl = (process.env.EPORTAL_AUTO_SYNC_URL || '').trim();
        const urls = [
            ...(envAutoSyncUrl ? [envAutoSyncUrl] : []),
            'http://localhost/modules/e-absen/api/auto_sync.php?cron_token=eportal_auto_sync_secret',
            'http://localhost/eportal/modules/e-absen/api/auto_sync.php?cron_token=eportal_auto_sync_secret',
            'http://127.0.0.1/modules/e-absen/api/auto_sync.php?cron_token=eportal_auto_sync_secret',
            'http://127.0.0.1/eportal/modules/e-absen/api/auto_sync.php?cron_token=eportal_auto_sync_secret'
        ];

        if (resolvedAutoSyncUrl) {
            try {
                const controller = new AbortController();
                // Beri waktu 85 detik agar tidak memutus auto_sync.php saat menunggu pengiriman broadcast grup WA
                const timer = setTimeout(() => controller.abort(), 85000);
                const res = await fetch(resolvedAutoSyncUrl, { signal: controller.signal });
                clearTimeout(timer);
                if (res.status === 200 || res.status === 400) {
                    const data = await res.json().catch(() => null);
                    if (data && data.message && data.message.includes('baru') && !data.message.includes('0 log baru')) {
                        console.log('[Auto-Sync]', data.message);
                    }
                    return;
                } else {
                    resolvedAutoSyncUrl = null;
                }
            } catch (err) {
                resolvedAutoSyncUrl = null;
            }
        }

        for (const testUrl of urls) {
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 15000);
                const res = await fetch(testUrl, { signal: controller.signal });
                clearTimeout(timer);
                if (res.status === 200 || res.status === 400) {
                    resolvedAutoSyncUrl = testUrl;
                    const data = await res.json().catch(() => null);
                    if (data && data.message && data.message.includes('baru') && !data.message.includes('0 log baru')) {
                        console.log('[Auto-Sync]', data.message);
                    }
                    break;
                }
            } catch (e) {}
        }
    } finally {
        isAutoSyncPolling = false;
    }
}, 15000);
