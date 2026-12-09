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
            <div id="tabScan">
                <div class="card">
                    <div style="font-weight:800;font-size:0.95rem;margin-bottom:8px;">📷 Pemindaian Kamera HP</div>
                    <div id="qrReader" style="width:100%;min-height:260px;background:#0f172a;border-radius:14px;overflow:hidden;"></div>
                    <div style="display:flex;gap:8px;margin-top:10px;">
                        <button type="button" class="btn btn-primary" style="flex:1;" onclick="PanitiaApp.startCamera()">▶ Nyalakan Kamera</button>
                        <button type="button" class="btn btn-ghost" onclick="PanitiaApp.stopCamera()">⏹ Stop</button>
                    </div>
                </div>

                <div class="card">
                    <div style="font-weight:800;font-size:0.95rem;margin-bottom:4px;">🔌 Alat Scanner USB / Input Kode</div>
                    <div style="font-size:0.76rem;color:#64748b;margin-bottom:10px;">Gunakan alat barcode/QR scanner yang terhubung ke komputer atau ketik kode QR / username (misal <code>YYS-01</code>).</div>
                    <form onsubmit="event.preventDefault(); PanitiaApp.lookupQr(document.getElementById('usbInput').value);" style="display:flex;gap:8px;">
                        <input id="usbInput" type="text" placeholder="Scan QR atau ketik kode..." style="flex:1;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-weight:700;">
                        <button type="submit" class="btn btn-dark">Cek</button>
                    </form>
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

    <script src="https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"></script>
    <script>
        const PanitiaApp = {
            token: localStorage.getItem('pe_panitia_token') || '',
            panitia: null,
            events: [],
            tab: 'scan',
            qrScanner: null,
            scanLocked: false,
            liveTimer: null,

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

                this.switchTab('scan');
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
                    this.stopCamera();
                    this.loadRekap();
                    this.liveTimer = setInterval(() => this.loadRekap(), 2500);
                } else {
                    setTimeout(() => document.getElementById('usbInput')?.focus(), 100);
                }
            },

            onEventChange() {
                if (this.tab === 'rekap') this.loadRekap();
            },

            async startCamera() {
                if (typeof Html5Qrcode === 'undefined') {
                    this.toast('Scanner kamera tidak tersedia. Gunakan input/scanner USB.', '#d97706');
                    return;
                }
                await this.stopCamera();
                try {
                    const qr = new Html5Qrcode('qrReader');
                    this.qrScanner = qr;
                    await qr.start(
                        { facingMode: 'environment' },
                        { fps: 10, qrbox: { width: 230, height: 230 } },
                        (decodedText) => {
                            if (this.scanLocked) return;
                            this.scanLocked = true;
                            this.lookupQr(decodedText);
                        }
                    );
                } catch (e) {
                    this.toast('Kamera tidak dapat diakses. Pastikan izin kamera aktif & HTTPS.', '#dc2626');
                }
            },

            async stopCamera() {
                if (this.qrScanner) {
                    try { await this.qrScanner.stop(); } catch (e) {}
                    this.qrScanner = null;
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
                        this.toast(res.message || 'QR Code tidak ditemukan.', '#dc2626');
                        setTimeout(() => { this.scanLocked = false; usb?.focus(); }, 1000);
                        return;
                    }
                    const st = res.data.scan_status;
                    const inv = res.data.invitation;

                    if (st === 'already_attended') {
                        this.showAlreadyAttendedModal(inv);
                    } else {
                        this.showConfirmModal(inv);
                    }
                } catch (e) {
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
                const maxScans = Number(inv.max_scans || 1);
                const scanCnt = Number(inv.scan_count || 1);
                const headline = maxScans > 1
                    ? `KUOTA PRESENSI QR SUDAH PENUH (${scanCnt}/${maxScans} Orang)`
                    : 'MAAF ANDA TELAH MELAKUKAN PRESENSI KEHADIRAN';
                document.getElementById('modalRoot').innerHTML = `
                    <div class="modal-bg">
                        <div class="modal-card">
                            <div class="circle-icon err">✕</div>
                            <div style="font-weight:900;font-size:1.05rem;color:#dc2626;margin-bottom:12px;">${headline}</div>
                            <div style="font-weight:800;font-size:0.96rem;">${this.esc(inv.nama_acara)}</div>
                            <div style="font-size:0.82rem;font-weight:700;color:#334155;">${this.esc(inv.penyelenggara)}</div>
                            <div style="font-size:0.8rem;color:#475569;margin-bottom:14px;">${this.esc(inv.tempat)}${inv.tanggal ? ', ' + this.esc(inv.tanggal) : ''}</div>
                            <div style="font-weight:900;font-size:1.08rem;color:#0f172a;">${this.esc(inv.nama)}</div>
                            <div style="font-size:0.84rem;color:#334155;">${this.esc(inv.jabatan || '')}</div>
                            <div style="font-size:0.84rem;color:#334155;">${this.esc(inv.asal_unit || '')}</div>
                            ${inv.attended_time ? `<div style="margin-top:8px;font-size:0.78rem;color:#dc2626;font-weight:700;">Scan terakhir pukul ${this.esc(inv.attended_time)}</div>` : ''}
                            <div style="margin-top:20px;">
                                <button type="button" class="btn btn-dark" style="min-width:130px;" onclick="PanitiaApp.closeModal()">[OK]</button>
                            </div>
                        </div>
                    </div>
                `;
            },

            async confirmPresence(invId) {
                const btn = document.getElementById('btnOkConfirm');
                if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
                try {
                    const res = await this.api('scan.php?action=confirm', 'POST', { invitation_id: invId });
                    if (res.success && res.data?.scan_status === 'confirmed') {
                        this.toast('✓ ' + (res.message || 'Presensi berhasil dicatat!'), '#16a34a');
                        this.closeModal();
                    } else if (res.data?.scan_status === 'already_attended') {
                        this.showAlreadyAttendedModal(res.data.invitation);
                    } else {
                        this.toast(res.message || 'Gagal mencatat presensi.', '#dc2626');
                        this.closeModal();
                    }
                } catch (e) {
                    this.toast('Koneksi gagal.', '#dc2626');
                    this.closeModal();
                }
            },

            closeModal() {
                document.getElementById('modalRoot').innerHTML = '';
                setTimeout(() => {
                    this.scanLocked = false;
                    if (this.tab === 'scan') document.getElementById('usbInput')?.focus();
                }, 450);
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

        document.addEventListener('DOMContentLoaded', () => PanitiaApp.init());
    </script>
</body>
</html>
