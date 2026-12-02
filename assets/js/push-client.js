/**
 * Shared Web Push Client across Web E-Portal, Portal Guru, and Portal Siswa.
 * Handles VAPID subscription, post-login actor binding, 1-tap permission prompt,
 * and self-test dispatch using each device's native default notification sound.
 */
(function (window, document) {
    'use strict';

    const STATE = {
        initialized: false,
        portal: 'eportal',
        apiBase: './',
        swPath: './sw.js',
        swScope: null,
        getToken: null,
        promptMode: 'banner',
        onStateChange: null,
        config: null,
        registration: null,
        subscription: null,
        lastSyncedKey: '',
        bannerEl: null,
        busy: false,
        inboxItems: [],
        inboxUnreadCount: 0,
        modalQueue: [],
        queuedModalIds: {},
        modalEl: null,
        inboxPollTimer: null,
        lastInboxFetchAt: 0,
        lastSyncCheckAt: 0,
        swMessageBound: false
    };

    const DISMISS_KEY = 'eportal_push_banner_dismissed_at';
    const CLIENT_ID_KEY = 'eportal_push_client_id';
    const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000;

    function getClientId() {
        try {
            let id = localStorage.getItem(CLIENT_ID_KEY);
            if (!id) {
                id = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
                localStorage.setItem(CLIENT_ID_KEY, id);
            }
            return id;
        } catch (e) {
            return 'dev_' + Date.now().toString(36);
        }
    }

    function normalizeBase(base) {
        if (!base) return './';
        return base.endsWith('/') ? base : (base + '/');
    }

    function urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    }

    function arrayBufferToBase64Url(buf) {
        if (!buf) return '';
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function isIosDevice() {
        const ua = window.navigator.userAgent || '';
        return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
    }

    function isStandaloneMode() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
            || window.navigator.standalone === true;
    }

    function isSecureOrigin() {
        return window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    }

    function isSupported() {
        return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
    }

    function getCurrentToken() {
        try {
            if (typeof STATE.getToken === 'function') {
                return String(STATE.getToken() || '').trim();
            }
        } catch (e) {}
        return '';
    }

    function buildHeaders(includeJson) {
        const headers = {};
        if (includeJson) headers['Content-Type'] = 'application/json';
        const token = getCurrentToken();
        if (token) headers['Authorization'] = 'Bearer ' + token;
        return headers;
    }

    async function fetchConfig(force) {
        if (STATE.config && !force) return STATE.config;
        const url = STATE.apiBase + 'api/push.php?action=config&portal=' + encodeURIComponent(STATE.portal);
        const res = await fetch(url, { headers: buildHeaders(false), cache: 'no-store' });
        const json = await res.json();
        if (json && json.success && json.data) {
            STATE.config = json.data;
            return STATE.config;
        }
        throw new Error((json && json.message) || 'Gagal memuat konfigurasi push');
    }

    async function ensureServiceWorker() {
        if (!('serviceWorker' in navigator)) return null;
        if (STATE.registration && STATE.registration.active) return STATE.registration;
        try {
            const opts = STATE.swScope ? { scope: STATE.swScope } : undefined;
            const reg = await navigator.serviceWorker.register(STATE.swPath, opts);
            try { reg.update(); } catch (e) {}
            if (!reg.active) {
                const readyReg = await navigator.serviceWorker.ready;
                STATE.registration = readyReg || reg;
            } else {
                STATE.registration = reg;
            }
            return STATE.registration;
        } catch (err) {
            console.warn('[EPortalPush] SW register/ready error:', err);
            return null;
        }
    }

    function emitState() {
        const status = getStatus();
        if (typeof STATE.onStateChange === 'function') {
            try { STATE.onStateChange(status); } catch (e) {}
        }
        try {
            window.dispatchEvent(new CustomEvent('eportal:push-state', { detail: status }));
        } catch (e) {}
        renderBannerIfNeeded(status);
    }

    function getStatus() {
        const iosNeedsHomeScreen = isIosDevice() && !isStandaloneMode() && !('PushManager' in window);
        const supported = isSupported();
        const permission = ('Notification' in window) ? Notification.permission : 'unsupported';
        return {
            initialized: STATE.initialized,
            portal: STATE.portal,
            supported: supported,
            isSecure: isSecureOrigin(),
            iosNeedsHomeScreen: iosNeedsHomeScreen,
            permission: permission,
            subscribed: Boolean(STATE.subscription && STATE.subscription.endpoint),
            endpoint: STATE.subscription ? STATE.subscription.endpoint : null,
            config: STATE.config,
            busy: STATE.busy
        };
    }

    async function sendSubscriptionToServer(sub, force) {
        if (!sub || !sub.endpoint) return null;
        const token = getCurrentToken();
        const syncKey = sub.endpoint + '|' + (token ? token.slice(0, 24) : 'guest') + '|' + STATE.portal;
        if (!force && STATE.lastSyncedKey === syncKey) {
            return null;
        }

        const payload = {
            portal: STATE.portal,
            client_id: getClientId(),
            subscription: typeof sub.toJSON === 'function' ? sub.toJSON() : {
                endpoint: sub.endpoint,
                keys: {
                    p256dh: arrayBufferToBase64Url(sub.getKey && sub.getKey('p256dh')),
                    auth: arrayBufferToBase64Url(sub.getKey && sub.getKey('auth'))
                }
            }
        };

        const res = await fetch(STATE.apiBase + 'api/push.php?action=subscribe', {
            method: 'POST',
            headers: buildHeaders(true),
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json || !json.success) {
            throw new Error((json && json.message) || 'Gagal mendaftarkan perangkat ke server');
        }
        STATE.lastSyncedKey = syncKey;
        return json.data || null;
    }

    async function syncSubscription(force) {
        if (!STATE.initialized) return getStatus();
        try {
            const cfg = await fetchConfig(Boolean(force));
            if (!isSupported()) {
                emitState();
                return getStatus();
            }

            const reg = await ensureServiceWorker();
            if (!reg || !reg.pushManager) {
                emitState();
                return getStatus();
            }

            let sub = await reg.pushManager.getSubscription();
            if (Notification.permission === 'granted' && cfg && cfg.public_key) {
                // Re-subscribe if existing subscription uses an outdated VAPID key
                if (sub && sub.options && sub.options.applicationServerKey) {
                    const currentAppKey = arrayBufferToBase64Url(sub.options.applicationServerKey);
                    if (currentAppKey && currentAppKey !== cfg.public_key) {
                        try { await sub.unsubscribe(); } catch (e) {}
                        sub = null;
                    }
                }
                if (!sub) {
                    sub = await reg.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: urlBase64ToUint8Array(cfg.public_key)
                    });
                }
                STATE.subscription = sub;
                await sendSubscriptionToServer(sub, Boolean(force));
            } else {
                STATE.subscription = sub;
            }
        } catch (err) {
            console.warn('[EPortalPush] sync error:', err);
        }
        emitState();
        fetchInbox(true);
        return getStatus();
    }

    async function enable() {
        if (STATE.busy) return { ok: false, message: 'Sedang memproses...' };
        if (isIosDevice() && !isStandaloneMode() && !('PushManager' in window)) {
            return {
                ok: false,
                message: 'Di iPhone/iPad, tekan tombol Bagikan (Share) lalu pilih "Tambah ke Layar Utama" (Add to Home Screen), kemudian buka aplikasi dari ikon tersebut untuk mengaktifkan notifikasi.'
            };
        }
        if (!isSupported()) {
            return { ok: false, message: 'Browser/perangkat ini belum mendukung Web Push background.' };
        }
        if (!isSecureOrigin()) {
            return { ok: false, message: 'Notifikasi background membutuhkan koneksi HTTPS (atau localhost).' };
        }

        STATE.busy = true;
        emitState();
        try {
            let perm = Notification.permission;
            if (perm === 'default') {
                perm = await Notification.requestPermission();
            }
            if (perm !== 'granted') {
                STATE.busy = false;
                emitState();
                return {
                    ok: false,
                    message: 'Izin notifikasi diblokir/ditolak browser. Aktifkan izin Notifikasi di pengaturan situs browser Anda.'
                };
            }

            const cfg = await fetchConfig(true);
            const reg = await ensureServiceWorker();
            if (!reg || !reg.pushManager) {
                throw new Error('Service Worker belum siap. Coba muat ulang halaman.');
            }

            let sub = await reg.pushManager.getSubscription();
            if (sub && sub.options && sub.options.applicationServerKey) {
                const currentAppKey = arrayBufferToBase64Url(sub.options.applicationServerKey);
                if (currentAppKey && cfg.public_key && currentAppKey !== cfg.public_key) {
                    try { await sub.unsubscribe(); } catch (e) {}
                    sub = null;
                }
            }
            if (!sub) {
                sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(cfg.public_key)
                });
            }
            STATE.subscription = sub;
            await sendSubscriptionToServer(sub, true);
            removeBanner(false);
            STATE.busy = false;
            emitState();
            return {
                ok: true,
                message: 'Notifikasi background aktif! Pengingat absen akan muncul walau aplikasi ditutup dengan suara default perangkat Anda.'
            };
        } catch (err) {
            STATE.busy = false;
            emitState();
            return { ok: false, message: err.message || 'Gagal mengaktifkan notifikasi.' };
        }
    }

    async function disable() {
        if (STATE.busy) return { ok: false, message: 'Sedang memproses...' };
        STATE.busy = true;
        emitState();
        try {
            const reg = await ensureServiceWorker();
            const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : STATE.subscription;
            const endpoint = sub ? sub.endpoint : (STATE.subscription ? STATE.subscription.endpoint : '');
            if (sub) {
                await sub.unsubscribe();
            }
            if (endpoint) {
                await fetch(STATE.apiBase + 'api/push.php?action=unsubscribe', {
                    method: 'POST',
                    headers: buildHeaders(true),
                    body: JSON.stringify({ endpoint: endpoint })
                });
            }
            STATE.subscription = null;
            STATE.lastSyncedKey = '';
            STATE.busy = false;
            emitState();
            return { ok: true, message: 'Notifikasi push perangkat ini dinonaktifkan.' };
        } catch (err) {
            STATE.busy = false;
            emitState();
            return { ok: false, message: err.message || 'Gagal menonaktifkan notifikasi.' };
        }
    }

    async function sendTestSelf() {
        if (STATE.busy) return { ok: false, message: 'Sedang memproses...' };
        const status = getStatus();
        if (!status.subscribed) {
            const en = await enable();
            if (!en.ok) return en;
        }
        STATE.busy = true;
        emitState();
        try {
            const res = await fetch(STATE.apiBase + 'api/push.php?action=test_self', {
                method: 'POST',
                headers: buildHeaders(true),
                body: JSON.stringify({
                    portal: STATE.portal,
                    endpoint: STATE.subscription ? STATE.subscription.endpoint : ''
                })
            });
            const json = await res.json();
            STATE.busy = false;
            emitState();
            if (!json || !json.success) {
                return { ok: false, message: (json && json.message) || 'Gagal mengirim tes notifikasi.' };
            }
            return { ok: true, message: json.message || 'Tes push notifikasi terkirim ke perangkat ini!' };
        } catch (err) {
            STATE.busy = false;
            emitState();
            return { ok: false, message: err.message || 'Gagal menghubungi server push.' };
        }
    }

    function wasBannerDismissedRecently() {
        try {
            const ts = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10);
            return ts > 0 && (Date.now() - ts) < DISMISS_TTL_MS;
        } catch (e) {
            return false;
        }
    }

    function removeBanner(rememberDismiss) {
        if (rememberDismiss) {
            try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
        }
        if (STATE.bannerEl && STATE.bannerEl.parentNode) {
            STATE.bannerEl.parentNode.removeChild(STATE.bannerEl);
        }
        STATE.bannerEl = null;
    }

    function renderBannerIfNeeded(status) {
        if (STATE.promptMode === 'none') return;
        const shouldPromptDefault = status.supported && status.isSecure && status.permission === 'default' && !status.subscribed;
        const shouldPromptIos = status.iosNeedsHomeScreen;

        if (!shouldPromptDefault && !shouldPromptIos) {
            removeBanner(false);
            return;
        }
        if (wasBannerDismissedRecently()) return;
        if (STATE.bannerEl && document.body.contains(STATE.bannerEl)) return;

        const wrap = document.createElement('div');
        wrap.id = 'eportalPushPromptBanner';
        wrap.style.cssText = [
            'position:fixed', 'right:16px', 'bottom:16px', 'left:16px', 'max-width:410px', 'margin-left:auto',
            'z-index:9998', 'background:#ffffff', 'color:#0f172a', 'border:1px solid #cbd5e1',
            'border-radius:14px', 'box-shadow:0 12px 32px rgba(15,23,42,0.16)', 'padding:14px 16px',
            'display:flex', 'align-items:flex-start', 'gap:12px', 'font-family:inherit'
        ].join(';');

        const title = shouldPromptIos
            ? 'Pasang ke Layar Utama (iOS)'
            : 'Aktifkan Pengingat Absen';
        const desc = shouldPromptIos
            ? 'Tekan ikon Bagikan di Safari lalu pilih "Tambah ke Layar Utama" agar notifikasi pengingat absen tetap muncul saat aplikasi ditutup.'
            : 'Dapatkan popup pengingat absen otomatis dengan suara default HP/PC Anda walau aplikasi sedang ditutup.';

        const bannerIconUrl = (STATE.config && STATE.config.icon) ? STATE.config.icon : '';
        const bannerIconHtml = bannerIconUrl
            ? '<img src="' + escapeHtml(bannerIconUrl) + '" alt="Logo" style="width:26px;height:26px;object-fit:contain;" onerror="this.style.display=\'none\';">'
            : '🔔';

        wrap.innerHTML =
            '<div style="width:38px;height:38px;border-radius:10px;background:#dbeafe;color:#1d4ed8;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:18px;overflow:hidden;">' + bannerIconHtml + '</div>' +
            '<div style="flex:1;min-width:0;">' +
                '<div style="font-size:13.5px;font-weight:700;margin-bottom:2px;color:#0f172a;">' + title + '</div>' +
                '<div style="font-size:12px;line-height:1.45;color:#475569;margin-bottom:10px;">' + desc + '</div>' +
                '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">' +
                    (shouldPromptIos
                        ? '<button type="button" data-push-action="dismiss" style="border:none;background:#1d4ed8;color:#fff;font-size:12px;font-weight:600;padding:7px 14px;border-radius:8px;cursor:pointer;">Mengerti</button>'
                        : '<button type="button" data-push-action="enable" style="border:none;background:#1d4ed8;color:#fff;font-size:12px;font-weight:600;padding:7px 14px;border-radius:8px;cursor:pointer;">Aktifkan Notifikasi</button>' +
                          '<button type="button" data-push-action="dismiss" style="border:1px solid #cbd5e1;background:#f8fafc;color:#475569;font-size:12px;font-weight:500;padding:6px 12px;border-radius:8px;cursor:pointer;">Nanti</button>') +
                '</div>' +
            '</div>';

        wrap.addEventListener('click', async function (ev) {
            const btn = ev.target.closest('[data-push-action]');
            if (!btn) return;
            const act = btn.getAttribute('data-push-action');
            if (act === 'dismiss') {
                removeBanner(true);
            } else if (act === 'enable') {
                btn.disabled = true;
                btn.textContent = 'Mengaktifkan...';
                const res = await enable();
                if (!res.ok) {
                    btn.disabled = false;
                    btn.textContent = 'Aktifkan Notifikasi';
                    if (window.alert) window.alert(res.message);
                }
            }
        });

        document.body.appendChild(wrap);
        STATE.bannerEl = wrap;
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function resolveActionLink(rawUrl) {
        const u = String(rawUrl || '').trim();
        if (!u) return '';
        if (/^(javascript|data|vbscript):/i.test(u)) return '';
        if (/^https?:\/\//i.test(u) || u.startsWith('/') || u.startsWith('#')) {
            return u;
        }
        return STATE.apiBase + u.replace(/^\.\//, '');
    }

    function formatInboxDate(dtStr) {
        if (!dtStr) return '';
        try {
            const d = new Date(dtStr.replace(' ', 'T'));
            if (!isNaN(d.getTime())) {
                return d.toLocaleString('id-ID', {
                    day: '2-digit', month: 'short', year: 'numeric',
                    hour: '2-digit', minute: '2-digit'
                });
            }
        } catch (e) {}
        return dtStr;
    }

    async function markCampaignRead(campaignId, useKeepalive) {
        const cid = parseInt(campaignId || 0, 10);
        if (!cid || !getCurrentToken()) return;
        try {
            await fetch(STATE.apiBase + 'api/notifications.php?action=mark_read', {
                method: 'POST',
                headers: buildHeaders(true),
                keepalive: Boolean(useKeepalive),
                body: JSON.stringify({ campaign_id: cid })
            });
            STATE.inboxItems = STATE.inboxItems.map(it => (
                parseInt(it.campaign_id, 10) === cid ? Object.assign({}, it, { is_read: 1 }) : it
            ));
            STATE.inboxUnreadCount = STATE.inboxItems.filter(it => parseInt(it.is_read, 10) === 0).length;
            emitInbox();
        } catch (e) {}
    }

    async function markReadAll() {
        if (!getCurrentToken()) return;
        try {
            await fetch(STATE.apiBase + 'api/notifications.php?action=mark_read', {
                method: 'POST',
                headers: buildHeaders(true),
                body: JSON.stringify({ all: true })
            });
            STATE.inboxItems = STATE.inboxItems.map(it => Object.assign({}, it, { is_read: 1 }));
            STATE.inboxUnreadCount = 0;
            emitInbox();
        } catch (e) {}
    }

    function emitInbox() {
        try {
            window.dispatchEvent(new CustomEvent('eportal:inbox-updated', {
                detail: {
                    recent_items: STATE.inboxItems,
                    unread_count: STATE.inboxUnreadCount
                }
            }));
        } catch (e) {}
    }

    function closeActiveModal() {
        if (STATE.modalEl && STATE.modalEl.parentNode) {
            STATE.modalEl.parentNode.removeChild(STATE.modalEl);
        }
        STATE.modalEl = null;
    }

    function showNextModal() {
        if (STATE.modalEl && document.body.contains(STATE.modalEl)) return;
        if (!STATE.modalQueue.length) return;
        const item = STATE.modalQueue.shift();
        const linkHref = resolveActionLink(item.link_url);
        const linkLabel = item.link_label || 'Buka Tautan';
        const isExternal = /^https?:\/\//i.test(linkHref) && linkHref.indexOf(location.origin) !== 0;

        const overlay = document.createElement('div');
        overlay.id = 'eportalNotifCenterModal';
        overlay.style.cssText = [
            'position:fixed', 'inset:0', 'z-index:10050', 'background:rgba(15,23,42,0.62)',
            'backdrop-filter:blur(4px)', 'display:flex', 'align-items:center', 'justify-content:center',
            'padding:18px', 'font-family:inherit'
        ].join(';');

        const logoUrl = (STATE.config && STATE.config.icon) ? STATE.config.icon : '';
        const appTitle = (STATE.config && STATE.config.app_name) ? STATE.config.app_name : 'Pemberitahuan Admin';
        const modalLogoHtml = logoUrl
            ? '<img src="' + escapeHtml(logoUrl) + '" alt="Logo" style="width:26px;height:26px;object-fit:contain;" onerror="this.style.display=\'none\';">'
            : '📢';

        overlay.innerHTML =
            '<div style="width:100%;max-width:460px;background:#ffffff;border-radius:18px;box-shadow:0 24px 60px rgba(15,23,42,0.28);overflow:hidden;border:1px solid #e2e8f0;animation:eportalModalIn 0.2s ease;">' +
                '<div style="background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 100%);color:#fff;padding:16px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;">' +
                    '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
                        '<div style="width:38px;height:38px;border-radius:10px;background:rgba(255,255,255,0.92);display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;overflow:hidden;">' + modalLogoHtml + '</div>' +
                        '<div style="min-width:0;">' +
                            '<div style="font-size:11px;opacity:0.9;text-transform:uppercase;letter-spacing:0.6px;font-weight:700;">' + escapeHtml(appTitle) + '</div>' +
                            '<div style="font-size:12px;opacity:0.9;">' + escapeHtml(formatInboxDate(item.created_at)) + '</div>' +
                        '</div>' +
                    '</div>' +
                    '<button type="button" data-modal-action="close" aria-label="Tutup" style="width:32px;height:32px;border-radius:999px;border:none;background:rgba(255,255,255,0.18);color:#fff;font-size:18px;line-height:1;cursor:pointer;">&times;</button>' +
                '</div>' +
                '<div style="padding:20px;">' +
                    '<h3 style="margin:0 0 10px;font-size:17px;font-weight:800;color:#0f172a;line-height:1.35;">' + escapeHtml(item.title) + '</h3>' +
                    '<div style="font-size:14px;line-height:1.6;color:#334155;max-height:46vh;overflow-y:auto;word-break:break-word;">' + escapeHtml(item.message).replace(/\r?\n/g, '<br>') + '</div>' +
                    (linkHref
                        ? '<div style="margin-top:14px;padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:12px;color:#475569;word-break:break-all;">' +
                            '<span style="font-weight:700;color:#1e293b;">Tautan:</span> ' + escapeHtml(item.link_url) +
                          '</div>'
                        : '') +
                    '<div style="display:flex;gap:10px;margin-top:18px;flex-wrap:wrap;">' +
                        (linkHref
                            ? '<button type="button" data-modal-action="open-link" style="flex:1;min-width:140px;border:none;background:#1d4ed8;color:#fff;padding:11px 16px;border-radius:10px;font-size:13.5px;font-weight:700;cursor:pointer;">' + escapeHtml(linkLabel) + ' &rarr;</button>'
                            : '') +
                        '<button type="button" data-modal-action="close" style="flex:' + (linkHref ? '0 0 auto' : '1') + ';border:1px solid #cbd5e1;background:#f8fafc;color:#334155;padding:11px 16px;border-radius:10px;font-size:13.5px;font-weight:600;cursor:pointer;">Tutup</button>' +
                    '</div>' +
                '</div>' +
            '</div>';

        overlay.addEventListener('click', async function (ev) {
            const btn = ev.target.closest('[data-modal-action]');
            if (!btn && ev.target !== overlay) return;
            const act = btn ? btn.getAttribute('data-modal-action') : 'close';
            if (act === 'open-link') {
                markCampaignRead(item.campaign_id, true);
                closeActiveModal();
                if (isExternal) {
                    window.open(linkHref, '_blank', 'noopener,noreferrer');
                } else {
                    window.location.href = linkHref;
                }
                setTimeout(showNextModal, 180);
            } else {
                await markCampaignRead(item.campaign_id, false);
                closeActiveModal();
                setTimeout(showNextModal, 180);
            }
        });

        document.body.appendChild(overlay);
        STATE.modalEl = overlay;
    }

    async function fetchInbox(force) {
        if (!STATE.initialized) return;
        const token = getCurrentToken();
        if (!token) {
            STATE.inboxItems = [];
            STATE.inboxUnreadCount = 0;
            emitInbox();
            return;
        }
        const now = Date.now();
        if (!force && (now - STATE.lastInboxFetchAt) < 12000) return;
        STATE.lastInboxFetchAt = now;

        try {
            const res = await fetch(STATE.apiBase + 'api/notifications.php?action=inbox', {
                headers: buildHeaders(false),
                cache: 'no-store'
            });
            const json = await res.json();
            if (!json || !json.success || !json.data) return;

            STATE.inboxItems = Array.isArray(json.data.recent_items) ? json.data.recent_items : [];
            STATE.inboxUnreadCount = parseInt(json.data.unread_count || 0, 10);
            emitInbox();

            const modals = Array.isArray(json.data.unread_modals) ? json.data.unread_modals : [];
            modals.forEach(m => {
                const cid = String(m.campaign_id);
                if (!STATE.queuedModalIds[cid]) {
                    STATE.queuedModalIds[cid] = true;
                    STATE.modalQueue.push(m);
                }
            });
            showNextModal();
        } catch (err) {
            // Silent retry on next poll
        }
    }

    function init(options) {
        const opts = options || {};
        STATE.portal = opts.portal || 'eportal';
        STATE.apiBase = normalizeBase(opts.apiBase || './');
        STATE.swPath = opts.swPath || (STATE.apiBase + 'sw.js');
        STATE.swScope = opts.swScope || null;
        STATE.getToken = opts.getToken || null;
        STATE.promptMode = opts.promptMode || 'banner';
        STATE.onStateChange = opts.onStateChange || null;
        STATE.initialized = true;

        // Defer sync slightly so boot critical requests complete first
        setTimeout(() => { syncSubscription(false); }, 350);

        if (!STATE.swMessageBound && 'serviceWorker' in navigator) {
            STATE.swMessageBound = true;
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event && event.data && event.data.type === 'EPORTAL_PUSH_RECEIVED') {
                    if (getCurrentToken()) {
                        fetchInbox(true);
                    }
                }
            });
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                STATE.registration = null;
                syncSubscription(false);
            });
        }

        if (!STATE.inboxPollTimer) {
            window.addEventListener('focus', () => {
                if (getCurrentToken()) fetchInbox(false);
            });
            window.addEventListener('online', () => {
                syncSubscription(false);
            });
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') {
                    const now = Date.now();
                    if ((now - STATE.lastSyncCheckAt) >= 30000) {
                        STATE.lastSyncCheckAt = now;
                        syncSubscription(false);
                    } else if (getCurrentToken()) {
                        fetchInbox(false);
                    }
                }
            });
            STATE.inboxPollTimer = setInterval(() => {
                if (document.visibilityState === 'visible' && getCurrentToken()) {
                    fetchInbox(true);
                }
            }, 45000);
        }
    }

    function renderInboxRowsHtml() {
        if (!STATE.inboxItems.length) return '';
        const modNames = {
            'e-absen': 'E-Absen',
            'e-academic': 'E-Academic',
            'e-examination': 'E-Examination',
            'e-graduation': 'E-Graduation',
            'e-performance': 'E-Performance',
            'e-sarpras': 'E-Sarpras',
            'e-schedule': 'E-Schedule',
            'e-xam-card': 'E-Xam Card',
            'guru': 'Portal Guru',
            'siswa': 'Portal Murid'
        };
        return STATE.inboxItems.map(it => {
            const linkHref = resolveActionLink(it.link_url);
            const isUnread = parseInt(it.is_read, 10) === 0;
            const linkLabel = it.link_label || 'Buka Tautan';
            const cid = parseInt(it.campaign_id, 10);
            const isExt = /^https?:\/\//i.test(linkHref) && linkHref.indexOf(location.origin) !== 0;
            const modKey = String(it.source_module || '').toLowerCase();
            const modBadge = modKey
                ? '<span style="display:inline-block;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;background:#e0e7ff;color:#3730a3;margin-right:5px;">' + escapeHtml(modNames[modKey] || modKey) + '</span>'
                : '';
            return '<div style="display:flex;align-items:flex-start;gap:10px;padding:10px 16px;border-bottom:1px solid #f1f5f9;background:' + (isUnread ? '#eff6ff' : '#ffffff') + ';">' +
                '<div style="width:32px;height:32px;border-radius:10px;background:#dbeafe;color:#1d4ed8;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:15px;">📢</div>' +
                '<div style="flex:1;min-width:0;">' +
                    (modBadge ? '<div style="margin-bottom:2px;">' + modBadge + '</div>' : '') +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
                        '<div style="font-size:0.82rem;font-weight:700;color:#1e293b;">' + escapeHtml(it.title) + '</div>' +
                        (isUnread ? '<span style="width:7px;height:7px;border-radius:50%;background:#2563eb;flex-shrink:0;"></span>' : '') +
                    '</div>' +
                    '<div style="font-size:0.73rem;color:#475569;margin-top:2px;line-height:1.4;white-space:pre-line;">' + escapeHtml(it.message) + '</div>' +
                    (linkHref
                        ? '<div style="margin-top:6px;"><a href="' + escapeHtml(linkHref) + '" ' + (isExt ? 'target="_blank" rel="noopener noreferrer"' : '') + ' onclick="window.EPortalPush && window.EPortalPush.markRead(' + cid + ')" style="display:inline-flex;align-items:center;gap:4px;font-size:0.72rem;font-weight:700;color:#1d4ed8;text-decoration:none;background:#ffffff;border:1px solid #bfdbfe;padding:3px 9px;border-radius:6px;">' + escapeHtml(linkLabel) + ' &rarr;</a></div>'
                        : '') +
                    '<div style="font-size:0.65rem;color:#94a3b8;margin-top:4px;">🕒 ' + escapeHtml(formatInboxDate(it.created_at)) + '</div>' +
                '</div>' +
            '</div>';
        }).join('');
    }

    window.EPortalPush = {
        init: init,
        syncSubscription: syncSubscription,
        enable: enable,
        disable: disable,
        sendTestSelf: sendTestSelf,
        getStatus: getStatus,
        fetchInbox: fetchInbox,
        getInboxItems: () => STATE.inboxItems.slice(),
        getInboxUnreadCount: () => STATE.inboxUnreadCount,
        markRead: (cid) => markCampaignRead(cid, false),
        markReadAll: markReadAll,
        resolveActionLink: resolveActionLink,
        renderInboxRowsHtml: renderInboxRowsHtml
    };
})(window, document);
