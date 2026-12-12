<?php
/**
 * Presence Events (THE EVENTS) — Portal Login Panitia (Pemindaian QR & Rekap Kehadiran)
 */
require_once __DIR__ . '/../../api/config.php';
require_once __DIR__ . '/api/schema_helper.php';
pe_ensure_schema(db());

$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_icon = get_setting('icon_sekolah', '');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Panitia — Presence Events</title>
    <?php if ($school_icon): ?>
    <link rel="icon" href="<?php echo htmlspecialchars(BASE_URL . ltrim(str_replace('\\', '/', $school_icon), '/'), ENT_QUOTES, 'UTF-8'); ?>">
    <?php endif; ?>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Outfit:wght@700;800;900&display=swap" rel="stylesheet">
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Inter', sans-serif; background: #f1f5f9; color: #0f172a; min-height: 100vh; }
        .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; background: linear-gradient(135deg, #0f172a 0%, #312e81 100%); }
        .login-card { background: #fff; border-radius: 22px; width: 100%; max-width: 400px; padding: 28px 24px; box-shadow: 0 24px 60px rgba(0,0,0,0.35); }
        .login-card h1 { font-family: 'Outfit', sans-serif; margin: 0 0 4px; font-size: 1.45rem; color: #0f172a; }
        .login-card p { margin: 0 0 20px; font-size: 0.84rem; color: #64748b; }
        .field { margin-bottom: 14px; }
        .field label { display: block; font-size: 0.8rem; font-weight: 700; color: #334155; margin-bottom: 5px; }
        .field input { width: 100%; padding: 11px 14px; border: 1.5px solid #cbd5e1; border-radius: 12px; font-size: 0.92rem; outline: none; }
        .field input:focus { border-color: #4F46E5; }
        .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 11px 16px; border-radius: 12px; border: none; font-weight: 700; font-size: 0.88rem; cursor: pointer; }
        .btn-primary { background: #4F46E5; color: #fff; }
        .btn-success { background: #16a34a; color: #fff; }
        .btn-danger  { background: #dc2626; color: #fff; }
        .btn-dark    { background: #0f172a; color: #fff; }
        .btn-ghost   { background: #e2e8f0; color: #334155; }
        .shell { display: none; max-width: 720px; margin: 0 auto; min-height: 100vh; padding-bottom: 84px; }
        .topbar { background: linear-gradient(135deg, #0f172a 0%, #312e81 100%); color: #fff; padding: 16px 18px; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 50; }
        .topbar h2 { margin: 0; font-family: 'Outfit', sans-serif; font-size: 1.1rem; }
        .topbar small { opacity: 0.8; font-size: 0.74rem; }
        .content { padding: 16px; }
        .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; margin-bottom: 14px; box-shadow: 0 2px 8px rgba(15,23,42,0.04); }
        .bottom-nav { position: fixed; bottom: 0; left: 0; right: 0; background: #fff; border-top: 1px solid #e2e8f0; display: flex; justify-content: center; gap: 8px; padding: 8px 16px; z-index: 60; }
        .bottom-nav button { flex: 1; max-width: 220px; padding: 10px 12px; border-radius: 12px; border: none; background: #f1f5f9; color: #475569; font-weight: 700; font-size: 0.82rem; cursor: pointer; }
        .bottom-nav button.active { background: #4F46E5; color: #fff; }
        .unit-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 10px; }
        .unit-box { border: 2px solid #0f172a; border-radius: 12px; overflow: hidden; background: #fff; text-align: center; }
        .unit-box-head { background: #0f172a; color: #fff; font-weight: 800; font-size: 0.76rem; padding: 7px 6px; text-transform: uppercase; }
        .unit-box table { width: 100%; border-collapse: collapse; }
        .unit-box th { font-size: 0.68rem; background: #f1f5f9; padding: 5px; border-bottom: 1.5px solid #0f172a; }
        .unit-box th:first-child, .unit-box td:first-child { border-right: 1.5px solid #0f172a; }
        .unit-box td { font-family: 'Outfit', sans-serif; font-size: 1.55rem; font-weight: 900; padding: 10px 4px; }
        .modal-bg { position: fixed; inset: 0; background: rgba(15,23,42,0.72); z-index: 999; display: flex; align-items: center; justify-content: center; padding: 16px; }
        .modal-card { background: #fff; border: 2.5px solid #0f172a; border-radius: 18px; width: 100%; max-width: 440px; padding: 26px 22px; text-align: center; box-shadow: 0 24px 60px rgba(0,0,0,0.4); }
        .circle-icon { width: 68px; height: 68px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 2.2rem; font-weight: 900; color: #fff; margin-bottom: 14px; }
        .circle-icon.ok { background: #16a34a; }
        .circle-icon.err { background: #dc2626; }
        .toast { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); background: #0f172a; color: #fff; padding: 10px 18px; border-radius: 99px; font-size: 0.82rem; font-weight: 700; z-index: 1200; box-shadow: 0 10px 25px rgba(0,0,0,0.25); }
        .cam-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
        .cam-reader { width: 100%; min-height: 240px; max-height: 360px; background: #0f172a; border-radius: 14px; overflow: hidden; position: relative; display: flex; align-items: center; justify-content: center; }
        .cam-reader #qr-shaded-region { display: none !important; }
        .cam-reader video { width: 100% !important; height: auto !important; display: block; }
        .cam-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
        .auto-toggle { display: inline-flex; align-items: center; gap: 6px; font-size: 0.78rem; font-weight: 700; color: #334155; background: #f1f5f9; padding: 7px 10px; border-radius: 10px; cursor: pointer; user-select: none; }
        .auto-toggle input { accent-color: #16a34a; width: 15px; height: 15px; }
        .scan-att-panel { display: none; flex-direction: column; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; min-height: 0; }
        .scan-att-head { padding: 12px 14px; border-bottom: 1px solid #e2e8f0; background: #f8fafc; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .scan-att-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 10px 14px; border-bottom: 1px solid #e2e8f0; }
        .scan-att-stat { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 7px 6px; text-align: center; }
        .scan-att-stat .num { font-family: 'Outfit', sans-serif; font-size: 1.25rem; font-weight: 900; line-height: 1.1; }
        .scan-att-stat .lbl { font-size: 0.65rem; font-weight: 700; color: #64748b; text-transform: uppercase; margin-top: 2px; }
        .scan-att-list { flex: 1; overflow-y: auto; padding: 8px 12px; }
        .scan-att-item { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-bottom: 1px solid #f1f5f9; border-radius: 10px; }
        .scan-att-item:first-child { background: #f0fdf4; border: 1px solid #bbf7d0; margin-bottom: 4px; }
        .scan-att-av { width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg, #16a34a, #059669); color: #fff; font-weight: 800; font-size: 0.78rem; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .scan-att-time { font-family: 'Outfit', monospace; font-size: 0.74rem; font-weight: 800; color: #15803d; background: #dcfce7; padding: 3px 8px; border-radius: 99px; white-space: nowrap; }
        .scan-fs-bar { display: none; background: linear-gradient(135deg, #0f172a 0%, #312e81 100%); color: #fff; padding: 12px 16px; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; }
        .tab-scan-wrap.is-fullscreen { position: fixed; inset: 0; z-index: 900; width: 100vw; height: 100vh; height: 100dvh; background: #f1f5f9; display: flex !important; flex-direction: column; overflow: hidden; }
        .tab-scan-wrap.is-fullscreen .scan-fs-bar { display: flex; }
        .tab-scan-wrap.is-fullscreen .scan-fs-grid { flex: 1; min-height: 0; padding: 14px 16px; display: grid; grid-template-columns: 1.15fr 0.85fr; grid-template-rows: 1fr auto; gap: 12px 14px; overflow: hidden; }
        .tab-scan-wrap.is-fullscreen .cam-card { grid-column: 1; grid-row: 1; margin: 0; display: flex; flex-direction: column; min-height: 0; padding: 12px; }
        .tab-scan-wrap.is-fullscreen .cam-reader { flex: 1; height: auto; min-height: 180px; max-height: none; }
        .tab-scan-wrap.is-fullscreen .usb-card { grid-column: 1; grid-row: 2; margin: 0; padding: 10px 12px; }
        .tab-scan-wrap.is-fullscreen .usb-card-desc { display: none; }
        .tab-scan-wrap.is-fullscreen .scan-att-panel { display: flex; grid-column: 2; grid-row: 1 / span 2; height: 100%; }
        @media (max-width: 820px) {
            .tab-scan-wrap.is-fullscreen .scan-fs-grid { grid-template-columns: 1fr; grid-template-rows: minmax(210px, 44%) auto minmax(180px, 1fr); }
            .tab-scan-wrap.is-fullscreen .cam-card { grid-column: 1; grid-row: 1; }
            .tab-scan-wrap.is-fullscreen .usb-card { grid-column: 1; grid-row: 2; }
            .tab-scan-wrap.is-fullscreen .scan-att-panel { grid-column: 1; grid-row: 3; }
        }
        .popup-progress-wrap { width: 100%; height: 5px; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin-top: 14px; }
        .popup-progress-bar { height: 100%; width: 100%; background: linear-gradient(90deg, #16a34a, #22c55e); transform-origin: left center; animation: panitiaCountdown var(--cd, 2.5s) linear forwards; }
        .popup-progress-bar.err { background: linear-gradient(90deg, #dc2626, #ef4444); }
        @keyframes panitiaCountdown { from { transform: scaleX(1); } to { transform: scaleX(0); } }
    </style>
</head>
<body>
    <!-- LOGIN VIEW -->
    <div id="loginView" class="login-wrap">
        <div class="login-card">
            <div style="font-size:0.74rem;font-weight:800;color:#4F46E5;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:4px;">THE EVENTS — <?php echo htmlspecialchars($school_name, ENT_QUOTES, 'UTF-8'); ?></div>
            <h1>Login Panitia</h1>
            <p>Masuk dengan akun panitia untuk pemindaian QR Code &amp; rekapitulasi kehadiran.</p>
            <form id="loginForm" onsubmit="event.preventDefault(); PanitiaApp.login();">
                <div class="field">
                    <label>Username Panitia</label>
                    <input id="loginUser" type="text" autocomplete="username" required placeholder="Masukkan username">
                </div>
                <div class="field">
                    <label>Password</label>
                    <input id="loginPass" type="password" autocomplete="current-password" required placeholder="Masukkan password">
                </div>
                <div id="loginErr" style="display:none;color:#dc2626;font-size:0.8rem;font-weight:700;margin-bottom:12px;"></div>
                <button id="btnLogin" type="submit" class="btn btn-primary" style="width:100%;">Masuk Panitia</button>
            </form>
        </div>
    </div>

    <!-- APP SHELL -->
    <div id="appShell" class="shell">
        <header class="topbar">
            <div>
                <h2>THE EVENTS — Panitia</h2>
                <small id="panitiaNameLabel">-</small>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
                <a href="live.php" target="_blank" class="btn" style="background:rgba(255,255,255,0.16);color:#fff;padding:7px 12px;font-size:0.76rem;text-decoration:none;">📺 Fullscreen</a>
                <button type="button" onclick="PanitiaApp.logout()" class="btn" style="background:rgba(239,68,68,0.22);color:#fecaca;padding:7px 12px;font-size:0.76rem;">Keluar</button>
            </div>
        </header>

        <main class="content">
            <div class="card" style="padding:12px 14px;">
                <label style="display:block;font-size:0.74rem;font-weight:700;color:#64748b;margin-bottom:4px;">Pilih Acara Aktif</label>
                <select id="eventSelect" onchange="PanitiaApp.onEventChange()" style="width:100%;padding:9px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-weight:700;font-size:0.88rem;"></select>
            </div>

            <!-- TAB SCAN -->
            <div id="tabScan" class="tab-scan-wrap">
                <div class="scan-fs-bar">
                    <div>
                        <div style="font-family:'Outfit',sans-serif;font-weight:800;font-size:1rem;">📷 Pemindaian QR — Layar Penuh</div>
                        <div id="panitiaFsEventTitle" style="font-size:0.74rem;opacity:0.8;">Presence Events</div>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;">
                        <button type="button" id="btnPanitiaSoundFs" class="btn" style="background:rgba(255,255,255,0.16);color:#fff;padding:7px 12px;font-size:0.78rem;" onclick="PanitiaApp.toggleSound()">🔊 Suara ON</button>
                        <button type="button" class="btn btn-danger" style="padding:7px 12px;font-size:0.78rem;" onclick="PanitiaApp.exitCameraFullscreen()">✕ Keluar Fullscreen</button>
                    </div>
                </div>
                <div class="scan-fs-grid">
                    <div id="panitiaCamCard" class="card cam-card">
                        <div class="cam-card-head">
                            <div style="font-weight:800;font-size:0.95rem;">📷 Pemindaian Kamera HP</div>
                            <div style="display:flex;gap:6px;align-items:center;">
                                <button type="button" id="btnPanitiaSound" class="btn btn-ghost" style="padding:6px 10px;font-size:0.75rem;" onclick="PanitiaApp.toggleSound()">🔊 Suara ON</button>
                                <button type="button" id="btnCamFsTop" class="btn btn-dark" style="padding:6px 11px;font-size:0.75rem;" onclick="PanitiaApp.toggleCameraFullscreen()">⛶ Fullscreen</button>
                            </div>
                        </div>
                        <div id="qrReader" class="cam-reader"></div>
                        <div class="cam-actions">
                            <button type="button" class="btn btn-primary" style="flex:1;" onclick="PanitiaApp.startCamera()">▶ Nyalakan Kamera</button>
                            <button type="button" class="btn btn-ghost" onclick="PanitiaApp.stopCamera()">⏹ Stop</button>
                            <label class="auto-toggle" title="Langsung catat presensi tanpa klik OK">
                                <input type="checkbox" id="chkPanitiaAutoConfirm" checked onchange="PanitiaApp.toggleAutoConfirm(this.checked)">
                                ⚡ Auto-Absen
                            </label>
                        </div>
                    </div>

                    <div class="card usb-card">
                        <div style="font-weight:800;font-size:0.95rem;margin-bottom:4px;">🔌 Alat Scanner USB / Input Kode</div>
                        <div class="usb-card-desc" style="font-size:0.76rem;color:#64748b;margin-bottom:10px;">Gunakan alat barcode/QR scanner yang terhubung ke komputer atau ketik kode QR / username (misal <code>YYS-01</code>).</div>
                        <form onsubmit="event.preventDefault(); PanitiaApp._unlockAudio(); PanitiaApp.lookupQr(document.getElementById('usbInput').value);" style="display:flex;gap:8px;">
                            <input id="usbInput" type="text" placeholder="Scan QR atau ketik kode..." style="flex:1;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-weight:700;">
                            <button type="submit" class="btn btn-dark">Cek</button>
                        </form>
                    </div>

                    <!-- LIVE ATTENDEE PANEL (SHOWN IN FULLSCREEN) -->
                    <div class="scan-att-panel">
                        <div class="scan-att-head">
                            <div>
                                <div style="font-weight:800;font-size:0.94rem;">📋 Daftar Peserta yang Hadir</div>
                                <div id="panitiaAttSubtitle" style="font-size:0.72rem;color:#64748b;">Real-Time Update</div>
                            </div>
                        </div>
                        <div class="scan-att-stats">
                            <div class="scan-att-stat"><div class="num" id="pAttHadir" style="color:#16a34a;">0</div><div class="lbl">Hadir</div></div>
                            <div class="scan-att-stat"><div class="num" id="pAttUndangan" style="color:#0f172a;">0</div><div class="lbl">Undangan</div></div>
                            <div class="scan-att-stat"><div class="num" id="pAttPct" style="color:#4F46E5;">0%</div><div class="lbl">Capaian</div></div>
                        </div>
                        <div id="panitiaAttList" class="scan-att-list">
                            <div style="text-align:center;padding:30px 12px;color:#94a3b8;font-size:0.8rem;">Memuat daftar hadir...</div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- TAB REKAP -->
            <div id="tabRekap" style="display:none;">
                <div id="rekapContainer">Memuat rekapitulasi kehadiran...</div>
            </div>
        </main>

        <nav class="bottom-nav">
            <button id="navScan" class="active" onclick="PanitiaApp.switchTab('scan')">📷 Pemindaian</button>
            <button id="navRekap" onclick="PanitiaApp.switchTab('rekap')">📊 Rekapitulasi Kehadiran</button>
        </nav>
    </div>

    <div id="modalRoot"></div>
    <div id="toastRoot"></div>

    <script src="<?php echo BASE_URL; ?>assets/vendor/html5-qrcode.min.js?v=<?php echo asset_ver('assets/vendor/html5-qrcode.min.js'); ?>"></script>
    <script>if(typeof Html5Qrcode==='undefined'){document.write('<script src="https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js"><\/script>');}</script>
    <script>
        const PanitiaApp = {
            token: localStorage.getItem('pe_panitia_token') || '',
            panitia: null,
            events: [],
            tab: 'scan',
            qrScanner: null,
            camFullscreen: false,
            scanLocked: false,
            liveTimer: null,
            attTimer: null,
            popupTimer: null,
            audioCtx: null,

            _getSoundEnabled() {
                const v = localStorage.getItem('pe_scan_sound');
                return v === null ? true : v === '1';
            },

            _getAutoConfirm() {
                const v = localStorage.getItem('pe_scan_autoconfirm');
                return v === null ? true : v === '1';
            },

            _unlockAudio() {
                try {
                    const Ctx = window.AudioContext || window.webkitAudioContext;
                    if (!Ctx) return null;
                    if (!this.audioCtx) this.audioCtx = new Ctx();
                    if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
                    return this.audioCtx;
                } catch (e) { return null; }
            },

            playSound(type = 'success') {
                if (!this._getSoundEnabled()) return;
                const ctx = this._unlockAudio();
                if (!ctx) return;
                try {
                    const now = ctx.currentTime;
                    const notes = type === 'success'
                        ? [
                            { freq: 1046.5, start: 0.00, dur: 0.14, gain: 0.22, wave: 'triangle' },
                            { freq: 1318.5, start: 0.09, dur: 0.16, gain: 0.24, wave: 'triangle' },
                            { freq: 1568.0, start: 0.18, dur: 0.30, gain: 0.26, wave: 'triangle' }
                        ]
                        : [
                            { freq: 340, start: 0.00, dur: 0.13, gain: 0.20, wave: 'sawtooth' },
                            { freq: 240, start: 0.15, dur: 0.22, gain: 0.22, wave: 'sawtooth' }
                        ];
                    notes.forEach(n => {
                        const osc = ctx.createOscillator();
                        const g = ctx.createGain();
                        osc.type = n.wave;
                        osc.frequency.setValueAtTime(n.freq, now + n.start);
                        g.gain.setValueAtTime(0.0001, now + n.start);
                        g.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.015);
                        g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
                        osc.connect(g);
                        g.connect(ctx.destination);
                        osc.start(now + n.start);
                        osc.stop(now + n.start + n.dur + 0.02);
                    });
                } catch (e) {}
            },

            toggleSound() {
                const next = !this._getSoundEnabled();
                localStorage.setItem('pe_scan_sound', next ? '1' : '0');
                const txt = next ? '🔊 Suara ON' : '🔇 Mute';
                const b1 = document.getElementById('btnPanitiaSound');
                const b2 = document.getElementById('btnPanitiaSoundFs');
                if (b1) b1.textContent = txt;
                if (b2) b2.textContent = txt;
                if (next) this.playSound('success');
            },

            toggleAutoConfirm(checked) {
                localStorage.setItem('pe_scan_autoconfirm', checked ? '1' : '0');
            },

            esc(s) {
                return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
            },

            toast(msg, bg = '#0f172a') {
                const el = document.createElement('div');
                el.className = 'toast';
                el.style.background = bg;
                el.textContent = msg;
                document.getElementById('toastRoot').appendChild(el);
                setTimeout(() => el.remove(), 3000);
            },

            async api(endpoint, method = 'GET', data = null) {
                const opts = { method, headers: {} };
                if (this.token) opts.headers['Authorization'] = 'Bearer ' + this.token;
                if (data !== null) {
                    opts.headers['Content-Type'] = 'application/json';
                    opts.body = JSON.stringify(data);
                }
                const res = await fetch('api/' + endpoint, opts);
                return res.json();
            },

            async init() {
                if (!this.token) {
                    this.showLogin();
                    return;
                }
                try {
                    const res = await this.api('scan.php?action=me');
                    if (res.success && res.data) {
                        this.panitia = res.data.scanner;
                        this.events = res.data.events || [];
                        this.showApp();
                    } else {
                        this.logout();
                    }
                } catch (e) {
                    this.showLogin();
                }
            },

            showLogin() {
                document.getElementById('loginView').style.display = 'flex';
                document.getElementById('appShell').style.display = 'none';
            },

            showApp() {
                document.getElementById('loginView').style.display = 'none';
                document.getElementById('appShell').style.display = 'block';
                document.getElementById('panitiaNameLabel').textContent = (this.panitia?.nama || 'Panitia') + ' (@' + (this.panitia?.username || '') + ')';

                const sel = document.getElementById('eventSelect');
                sel.innerHTML = ['<option value="0">Auto Deteksi Semua Acara</option>'].concat(
                    this.events.map(e => `<option value="${e.id}">${this.esc(e.nama_acara)} (${this.esc(e.tanggal)})</option>`)
                ).join('');
                if (this.events.length) sel.value = String(this.events[0].id);

                const chk = document.getElementById('chkPanitiaAutoConfirm');
                if (chk) chk.checked = this._getAutoConfirm();
                const sTxt = this._getSoundEnabled() ? '🔊 Suara ON' : '🔇 Mute';
                const b1 = document.getElementById('btnPanitiaSound');
                const b2 = document.getElementById('btnPanitiaSoundFs');
                if (b1) b1.textContent = sTxt;
                if (b2) b2.textContent = sTxt;

                this.switchTab('scan');
                this.loadScanAttendees();
                if (this.attTimer) clearInterval(this.attTimer);
                this.attTimer = setInterval(() => {
                    if (this.camFullscreen) this.loadScanAttendees();
                }, 2500);
            },

            async login() {
                const username = document.getElementById('loginUser').value.trim();
                const password = document.getElementById('loginPass').value;
                const errEl = document.getElementById('loginErr');
                const btn = document.getElementById('btnLogin');
                errEl.style.display = 'none';
                btn.disabled = true;
                btn.textContent = 'Memeriksa...';
                try {
                    const res = await this.api('scan.php?action=login', 'POST', { username, password });
                    if (res.success && res.data?.token) {
                        this.token = res.data.token;
                        localStorage.setItem('pe_panitia_token', this.token);
                        await this.init();
                    } else {
                        errEl.textContent = res.message || 'Login gagal.';
                        errEl.style.display = 'block';
                    }
                } catch (e) {
                    errEl.textContent = 'Gagal terhubung ke server.';
                    errEl.style.display = 'block';
                } finally {
                    btn.disabled = false;
                    btn.textContent = 'Masuk Panitia';
                }
            },

            logout() {
                this.stopCamera();
                if (this.liveTimer) clearInterval(this.liveTimer);
                localStorage.removeItem('pe_panitia_token');
                this.token = '';
                this.showLogin();
            },

            switchTab(tab) {
                this.tab = tab;
                document.getElementById('tabScan').style.display = tab === 'scan' ? 'block' : 'none';
                document.getElementById('tabRekap').style.display = tab === 'rekap' ? 'block' : 'none';
                document.getElementById('navScan').classList.toggle('active', tab === 'scan');
                document.getElementById('navRekap').classList.toggle('active', tab === 'rekap');

                if (this.liveTimer) { clearInterval(this.liveTimer); this.liveTimer = null; }
                if (tab === 'rekap') {
                    this.exitCameraFullscreen();
                    this.stopCamera();
                    this.loadRekap();
                    this.liveTimer = setInterval(() => this.loadRekap(), 2500);
                } else {
                    setTimeout(() => document.getElementById('usbInput')?.focus(), 100);
                }
            },

            onEventChange() {
                if (this.tab === 'rekap') this.loadRekap();
                this.loadScanAttendees();
            },

            async loadScanAttendees() {
                const eid = Number(document.getElementById('eventSelect')?.value || 0);
                try {
                    const res = await this.api('scan.php?action=live&limit=100&event_id=' + eid);
                    if (!res || !res.success || !res.data) return;
                    const d = res.data;
                    const tot = d.totals || {};
                    const elH = document.getElementById('pAttHadir');
                    const elU = document.getElementById('pAttUndangan');
                    const elP = document.getElementById('pAttPct');
                    const elSub = document.getElementById('panitiaAttSubtitle');
                    const elFsT = document.getElementById('panitiaFsEventTitle');
                    if (elH) elH.textContent = tot.hadir || 0;
                    if (elU) elU.textContent = tot.undangan || 0;
                    if (elP) elP.textContent = (tot.persentase || 0) + '%';
                    if (elSub) elSub.textContent = d.event ? `${d.event.nama_acara} • ${d.server_time || ''}` : 'Belum ada acara';
                    if (elFsT) elFsT.textContent = d.event ? `${d.event.nama_acara} (${d.event.tanggal || ''})` : 'Presence Events';

                    const listEl = document.getElementById('panitiaAttList');
                    if (!listEl) return;
                    const rows = d.recent || [];
                    if (!rows.length) {
                        listEl.innerHTML = '<div style="text-align:center;padding:30px 12px;color:#94a3b8;font-size:0.8rem;">Belum ada peserta yang hadir.</div>';
                        return;
                    }
                    listEl.innerHTML = rows.map(r => {
                        const initials = String(r.nama || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
                        const jam = String(r.attended_at || '').substring(11, 19) || '-';
                        const maxSc = Number(r.max_scans || 1);
                        const cntSc = Number(r.scan_count || 1);
                        const multiTag = maxSc > 1 ? ` <span style="font-size:0.66rem;font-weight:800;background:#eef2ff;color:#4338ca;padding:1px 6px;border-radius:99px;">${cntSc}/${maxSc} Org</span>` : '';
                        return `
                            <div class="scan-att-item">
                                <div class="scan-att-av">${this.esc(initials)}</div>
                                <div style="flex:1;min-width:0;">
                                    <div style="font-weight:800;font-size:0.84rem;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(r.nama)}${multiTag}</div>
                                    <div style="font-size:0.72rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(r.asal_unit || r.kode_unit || '-')}${r.jabatan ? ' • ' + this.esc(r.jabatan) : ''}</div>
                                </div>
                                <span class="scan-att-time">✓ ${this.esc(jam)}</span>
                            </div>
                        `;
                    }).join('');
                } catch (e) {}
            },

            async startCamera() {
                this._unlockAudio();
                this.scanLocked = false;
                if (typeof Html5Qrcode === 'undefined') {
                    this.toast('Scanner kamera tidak tersedia. Gunakan input/scanner USB.', '#d97706');
                    return;
                }
                await this.stopCamera();
                const readerEl = document.getElementById('qrReader');
                if (readerEl) readerEl.innerHTML = '';

                // Full-frame QR scan (no qrbox cropping, 1:1 natural video aspect ratio, QR_CODE only)
                const scanCfg = {
                    fps: 12,
                    disableFlip: false
                };
                const onDecoded = (decodedText) => {
                    if (this.scanLocked) return;
                    this.scanLocked = true;
                    this.lookupQr(decodedText);
                };

                try {
                    const qrInitCfg = {
                        verbose: false,
                        experimentalFeatures: { useBarCodeDetectorIfSupported: true }
                    };
                    if (typeof Html5QrcodeSupportedFormats !== 'undefined') {
                        qrInitCfg.formatsToSupport = [Html5QrcodeSupportedFormats.QR_CODE];
                    }
                    const qr = new Html5Qrcode('qrReader', qrInitCfg);
                    this.qrScanner = qr;
                    try {
                        await qr.start({ facingMode: 'environment' }, scanCfg, onDecoded);
                    } catch (envErr) {
                        const cams = await Html5Qrcode.getCameras();
                        if (!cams || !cams.length) throw envErr;
                        const preferred = cams.find(c => /back|rear|environment/i.test(c.label || '')) || cams[0];
                        await qr.start(preferred.id, scanCfg, onDecoded);
                    }
                } catch (e) {
                    this.qrScanner = null;
                    this.toast('Kamera tidak dapat diakses (' + (e?.message || e) + '). Pastikan izin kamera aktif & HTTPS.', '#dc2626');
                }
            },

            async stopCamera() {
                if (this.qrScanner) {
                    const inst = this.qrScanner;
                    this.qrScanner = null;
                    try { await inst.stop(); } catch (e) {}
                    try { inst.clear(); } catch (e) {}
                }
            },

            _syncFsButtons(isFs) {
                const label = isFs ? '✕ Keluar Fullscreen' : '⛶ Fullscreen';
                const b1 = document.getElementById('btnCamFs');
                const b2 = document.getElementById('btnCamFsTop');
                if (b1) b1.textContent = label;
                if (b2) b2.textContent = label;
            },

            toggleCameraFullscreen() {
                this._unlockAudio();
                if (this.camFullscreen) {
                    this.exitCameraFullscreen();
                    return;
                }
                const wrap = document.getElementById('tabScan');
                if (!wrap) return;
                this.camFullscreen = true;
                wrap.classList.add('is-fullscreen');
                document.body.style.overflow = 'hidden';
                this._syncFsButtons(true);
                this.loadScanAttendees();

                const docEl = document.documentElement;
                if (!document.fullscreenElement) {
                    if (docEl.requestFullscreen) {
                        docEl.requestFullscreen().catch(() => {});
                    } else if (docEl.webkitRequestFullscreen) {
                        try { docEl.webkitRequestFullscreen(); } catch (e) {}
                    }
                }
                setTimeout(() => {
                    this.startCamera();
                }, 120);
            },

            exitCameraFullscreen(fromNativeExit = false) {
                const wrap = document.getElementById('tabScan');
                if (wrap) wrap.classList.remove('is-fullscreen');
                this.camFullscreen = false;
                document.body.style.overflow = '';
                this._syncFsButtons(false);
                if (!fromNativeExit && document.fullscreenElement) {
                    if (document.exitFullscreen) {
                        document.exitFullscreen().catch(() => {});
                    } else if (document.webkitExitFullscreen) {
                        try { document.webkitExitFullscreen(); } catch (e) {}
                    }
                }
            },

            async lookupQr(rawCode) {
                const qr_token = String(rawCode || '').trim();
                const usb = document.getElementById('usbInput');
                if (usb) usb.value = '';
                if (!qr_token) { this.scanLocked = false; return; }

                const event_id = Number(document.getElementById('eventSelect')?.value || 0);
                try {
                    const res = await this.api('scan.php?action=lookup', 'POST', { qr_token, event_id });
                    if (!res.success) {
                        this.playSound('error');
                        this.toast(res.message || 'QR Code tidak ditemukan.', '#dc2626');
                        setTimeout(() => { this.scanLocked = false; usb?.focus(); }, 1000);
                        return;
                    }
                    const st = res.data.scan_status;
                    const inv = res.data.invitation;

                    if (st === 'already_attended') {
                        this.playSound('error');
                        this.showAlreadyAttendedModal(inv);
                    } else if (this._getAutoConfirm()) {
                        await this.confirmPresence(inv.invitation_id);
                    } else {
                        this.showConfirmModal(inv);
                    }
                } catch (e) {
                    this.playSound('error');
                    this.toast('Koneksi ke server gagal.', '#dc2626');
                    setTimeout(() => { this.scanLocked = false; }, 1000);
                }
            },

            showConfirmModal(inv) {
                const maxScans = Number(inv.max_scans || 1);
                const nextNo = Number(inv.next_scan_no || 1);
                const scanBadge = maxScans > 1
                    ? `<div style="display:inline-block;margin-top:8px;padding:4px 12px;border-radius:99px;background:#eef2ff;color:#4338ca;font-size:0.8rem;font-weight:800;border:1px solid #c7d2fe;">Scan ke-${nextNo} dari ${maxScans} Orang${nextNo === maxScans ? ' (Scan Terakhir)' : ''}</div>`
                    : '';
                document.getElementById('modalRoot').innerHTML = `
                    <div class="modal-bg">
                        <div class="modal-card">
                            <div class="circle-icon ok">✓</div>
                            <div style="font-weight:800;font-size:1rem;">${this.esc(inv.nama_acara)}</div>
                            <div style="font-size:0.84rem;font-weight:700;color:#334155;">${this.esc(inv.penyelenggara)}</div>
                            <div style="font-size:0.8rem;color:#475569;margin-bottom:14px;">${this.esc(inv.tempat)}${inv.tanggal ? ', ' + this.esc(inv.tanggal) : ''}</div>
                            <div style="font-weight:900;font-size:1.15rem;color:#0f172a;">${this.esc(inv.nama)}</div>
                            <div style="font-size:0.86rem;color:#334155;margin-top:2px;">${this.esc(inv.jabatan || '')}</div>
                            <div style="font-size:0.86rem;color:#334155;">${this.esc(inv.asal_unit || '')}</div>
                            <div style="font-size:0.9rem;font-weight:800;color:#4F46E5;margin-top:6px;">Berlaku ${this.esc(inv.berlaku_untuk || '1 Undangan')}</div>
                            ${scanBadge}
                            <div style="display:flex;gap:10px;justify-content:center;margin-top:20px;">
                                <button id="btnOkConfirm" type="button" class="btn btn-success" style="min-width:115px;" onclick="PanitiaApp.confirmPresence(${inv.invitation_id})">[OK]</button>
                                <button type="button" class="btn btn-ghost" style="min-width:115px;" onclick="PanitiaApp.closeModal()">[BATAL]</button>
                            </div>
                        </div>
                    </div>
                `;
            },

            showAlreadyAttendedModal(inv) {
                if (this.popupTimer) clearTimeout(this.popupTimer);
                const maxScans = Number(inv.max_scans || 1);
                const scanCnt = Number(inv.scan_count || 1);
                const headline = maxScans > 1
                    ? `KUOTA PRESENSI QR SUDAH PENUH (${scanCnt}/${maxScans} Orang)`
                    : 'MAAF ANDA TELAH MELAKUKAN PRESENSI KEHADIRAN';
                document.getElementById('modalRoot').innerHTML = `
                    <div class="modal-bg">
                        <div class="modal-card" style="border-color:#dc2626;">
                            <div class="circle-icon err">✕</div>
                            <div style="font-weight:900;font-size:1.05rem;color:#dc2626;margin-bottom:12px;">${headline}</div>
                            <div style="font-weight:800;font-size:0.96rem;">${this.esc(inv.nama_acara)}</div>
                            <div style="font-size:0.82rem;font-weight:700;color:#334155;">${this.esc(inv.penyelenggara)}</div>
                            <div style="font-size:0.8rem;color:#475569;margin-bottom:14px;">${this.esc(inv.tempat)}${inv.tanggal ? ', ' + this.esc(inv.tanggal) : ''}</div>
                            <div style="font-weight:900;font-size:1.08rem;color:#0f172a;">${this.esc(inv.nama)}</div>
                            <div style="font-size:0.84rem;color:#334155;">${this.esc(inv.jabatan || '')}</div>
                            <div style="font-size:0.84rem;color:#334155;">${this.esc(inv.asal_unit || '')}</div>
                            ${inv.attended_time ? `<div style="margin-top:8px;font-size:0.78rem;color:#dc2626;font-weight:700;">Scan terakhir pukul ${this.esc(inv.attended_time)}</div>` : ''}
                            <div class="popup-progress-wrap"><div class="popup-progress-bar err" style="--cd:3s;"></div></div>
                            <div style="margin-top:16px;">
                                <button type="button" class="btn btn-dark" style="min-width:130px;" onclick="PanitiaApp.closeModal()">[OK]</button>
                            </div>
                        </div>
                    </div>
                `;
                this.popupTimer = setTimeout(() => this.closeModal(), 3000);
            },

            showSuccessModal(inv) {
                if (this.popupTimer) clearTimeout(this.popupTimer);
                const maxScans = Number(inv.max_scans || 1);
                const scanCnt = Number(inv.scan_count || 1);
                const remScans = Math.max(0, maxScans - scanCnt);
                const multiBadge = maxScans > 1
                    ? (remScans > 0
                        ? `<div style="display:inline-block;margin-top:8px;padding:5px 12px;border-radius:99px;background:#fef3c7;color:#b45309;font-size:0.8rem;font-weight:800;border:1px solid #fcd34d;">Scan ke-${scanCnt} dari ${maxScans} Orang • Tersisa ${remScans}× scan lagi</div>`
                        : `<div style="display:inline-block;margin-top:8px;padding:5px 12px;border-radius:99px;background:#dcfce7;color:#15803d;font-size:0.8rem;font-weight:800;border:1px solid #86efac;">Scan ke-${scanCnt} dari ${maxScans} Orang • Kuota QR Lengkap</div>`)
                    : '';
                document.getElementById('modalRoot').innerHTML = `
                    <div class="modal-bg">
                        <div class="modal-card" style="border-color:#16a34a;">
                            <div class="circle-icon ok">✓</div>
                            <div style="font-weight:900;font-size:1.1rem;color:#15803d;margin-bottom:6px;">PRESENSI BERHASIL!</div>
                            <div style="font-size:0.8rem;color:#475569;margin-bottom:12px;">${this.esc(inv.nama_acara || '')}${inv.attended_time ? ' • Pukul ' + this.esc(inv.attended_time) : ''}</div>
                            <div style="font-weight:900;font-size:1.22rem;color:#0f172a;">${this.esc(inv.nama || '')}</div>
                            ${inv.jabatan ? `<div style="font-size:0.86rem;color:#334155;margin-top:2px;">${this.esc(inv.jabatan)}</div>` : ''}
                            ${inv.asal_unit ? `<div style="font-size:0.86rem;font-weight:700;color:#4F46E5;margin-top:2px;">${this.esc(inv.asal_unit)}</div>` : ''}
                            ${multiBadge}
                            <div class="popup-progress-wrap"><div class="popup-progress-bar" style="--cd:2.5s;"></div></div>
                            <div style="font-size:0.72rem;color:#64748b;margin-top:6px;">Menutup otomatis...</div>
                            <div style="margin-top:12px;">
                                <button type="button" class="btn btn-ghost" onclick="PanitiaApp.closeModal()">Tutup</button>
                            </div>
                        </div>
                    </div>
                `;
                this.popupTimer = setTimeout(() => this.closeModal(), 2500);
            },

            async confirmPresence(invId) {
                const btn = document.getElementById('btnOkConfirm');
                if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
                try {
                    const res = await this.api('scan.php?action=confirm', 'POST', { invitation_id: invId });
                    if (res.success && res.data?.scan_status === 'confirmed') {
                        this.playSound('success');
                        this.loadScanAttendees();
                        this.showSuccessModal(res.data.invitation || {});
                    } else if (res.data?.scan_status === 'already_attended') {
                        this.playSound('error');
                        this.showAlreadyAttendedModal(res.data.invitation);
                    } else {
                        this.playSound('error');
                        this.toast(res.message || 'Gagal mencatat presensi.', '#dc2626');
                        this.closeModal();
                    }
                } catch (e) {
                    this.playSound('error');
                    this.toast('Koneksi gagal.', '#dc2626');
                    this.closeModal();
                }
            },

            closeModal() {
                if (this.popupTimer) { clearTimeout(this.popupTimer); this.popupTimer = null; }
                document.getElementById('modalRoot').innerHTML = '';
                setTimeout(() => {
                    this.scanLocked = false;
                    if (this.tab === 'scan') document.getElementById('usbInput')?.focus();
                }, 400);
            },

            async loadRekap() {
                const eid = Number(document.getElementById('eventSelect')?.value || 0);
                try {
                    const res = await this.api('scan.php?action=live&event_id=' + eid);
                    if (!res.success || !res.data || !res.data.event) {
                        document.getElementById('rekapContainer').innerHTML = '<div class="card" style="text-align:center;color:#64748b;">Belum ada acara dengan undangan QR.</div>';
                        return;
                    }
                    const d = res.data;
                    const tot = d.totals || {};
                    const units = d.units || [];
                    const recent = d.recent || [];

                    document.getElementById('rekapContainer').innerHTML = `
                        <div class="card" style="text-align:center;">
                            <div style="font-weight:900;font-size:1.05rem;">${this.esc(d.event.nama_acara)}</div>
                            <div style="font-size:0.78rem;color:#64748b;margin-bottom:10px;">Update Real-Time (${this.esc(d.server_time || '')})</div>
                            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
                                <div style="background:#f8fafc;border-radius:12px;padding:10px 6px;"><div style="font-size:1.35rem;font-weight:900;">${tot.undangan || 0}</div><div style="font-size:0.7rem;color:#64748b;font-weight:700;">UNDANGAN</div></div>
                                <div style="background:#dcfce7;border-radius:12px;padding:10px 6px;"><div style="font-size:1.35rem;font-weight:900;color:#15803d;">${tot.hadir || 0}</div><div style="font-size:0.7rem;color:#166534;font-weight:700;">HADIR</div></div>
                                <div style="background:#fee2e2;border-radius:12px;padding:10px 6px;"><div style="font-size:1.35rem;font-weight:900;color:#dc2626;">${tot.tidak_hadir || 0}</div><div style="font-size:0.7rem;color:#991b1b;font-weight:700;">BELUM</div></div>
                            </div>
                        </div>

                        <div class="unit-grid" style="margin-bottom:14px;">
                            ${units.map(u => `
                                <div class="unit-box">
                                    <div class="unit-box-head">${this.esc(u.nama_unit)}</div>
                                    <table>
                                        <thead><tr><th>UNDANGAN</th><th>HADIR</th></tr></thead>
                                        <tbody><tr><td>${u.undangan}</td><td style="color:#16a34a;">${u.hadir}</td></tr></tbody>
                                    </table>
                                </div>
                            `).join('')}
                        </div>

                        <div class="card">
                            <div style="font-weight:800;font-size:0.9rem;margin-bottom:8px;">🕒 Presensi Terbaru</div>
                            ${recent.length ? recent.map(r => `
                                <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:0.82rem;">
                                    <div>
                                        <div style="font-weight:700;">${this.esc(r.nama)}</div>
                                        <div style="font-size:0.72rem;color:#64748b;">${this.esc(r.asal_unit || r.kode_unit)} &bull; ${this.esc(r.jabatan || '')}</div>
                                    </div>
                                    <span style="font-weight:800;color:#16a34a;">${this.esc((r.attended_at || '').substring(11, 19))}</span>
                                </div>
                            `).join('') : '<div style="font-size:0.8rem;color:#64748b;text-align:center;padding:10px;">Belum ada tamu yang hadir.</div>'}
                        </div>
                    `;
                } catch (e) {}
            }
        };

        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement && PanitiaApp.camFullscreen) {
                PanitiaApp.exitCameraFullscreen(true);
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && PanitiaApp.camFullscreen) {
                PanitiaApp.exitCameraFullscreen();
            }
        });
        document.addEventListener('DOMContentLoaded', () => PanitiaApp.init());
    </script>
</body>
</html>
