<?php
/**
 * Presence Events (THE EVENTS) — Portal Login Peserta Kegiatan & Undangan QR Digital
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
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Undangan Peserta — THE EVENTS</title>
    <?php if ($school_icon): ?>
    <link rel="icon" href="<?php echo htmlspecialchars(BASE_URL . ltrim(str_replace('\\', '/', $school_icon), '/'), ENT_QUOTES, 'UTF-8'); ?>">
    <?php endif; ?>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&family=Outfit:wght@700;800;900&display=swap" rel="stylesheet">
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Inter', sans-serif; background: #f1f5f9; color: #0f172a; min-height: 100vh; }
        .login-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); }
        .login-card { background: #fff; border-radius: 22px; width: 100%; max-width: 400px; padding: 28px 24px; box-shadow: 0 24px 60px rgba(0,0,0,0.35); }
        .login-card h1 { font-family: 'Outfit', sans-serif; margin: 0 0 4px; font-size: 1.45rem; }
        .login-card p { margin: 0 0 20px; font-size: 0.84rem; color: #64748b; }
        .field { margin-bottom: 14px; }
        .field label { display: block; font-size: 0.8rem; font-weight: 700; color: #334155; margin-bottom: 5px; }
        .field input { width: 100%; padding: 11px 14px; border: 1.5px solid #cbd5e1; border-radius: 12px; font-size: 0.94rem; outline: none; }
        .field input:focus { border-color: #4F46E5; }
        .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 11px 16px; border-radius: 12px; border: none; font-weight: 700; font-size: 0.88rem; cursor: pointer; }
        .btn-primary { background: #4F46E5; color: #fff; }
        .btn-dark    { background: #0f172a; color: #fff; }
        .btn-danger  { background: #fee2e2; color: #dc2626; }
        .shell { display: none; max-width: 560px; margin: 0 auto; padding: 18px 16px 40px; }
        .top-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
        .invite-card {
            background: #ffffff;
            border: 2.5px solid #0f172a;
            border-radius: 16px;
            padding: 26px 20px;
            text-align: center;
            margin-bottom: 18px;
            box-shadow: 0 12px 30px rgba(15, 23, 42, 0.08);
        }
        .ev-name { font-family: 'Outfit', sans-serif; font-weight: 900; font-size: 1.25rem; color: #0f172a; text-transform: uppercase; }
        .ev-org { font-weight: 700; font-size: 0.92rem; color: #334155; margin-top: 2px; text-transform: uppercase; }
        .ev-meta { font-size: 0.86rem; color: #475569; margin-top: 3px; }
        .p-name { font-family: 'Outfit', sans-serif; font-weight: 900; font-size: 1.2rem; color: #0f172a; margin-top: 18px; }
        .p-sub { font-size: 0.9rem; color: #334155; margin-top: 2px; }
        .p-valid { font-size: 0.92rem; font-weight: 800; color: #0f172a; margin-top: 6px; }
        .qr-frame { display: inline-flex; padding: 12px; background: #fff; border: 1.5px solid #e2e8f0; border-radius: 14px; margin: 16px auto 10px; }
        .save-hint { font-size: 0.86rem; color: #334155; margin-top: 4px; }
        .save-note { font-size: 0.84rem; font-weight: 800; font-style: italic; color: #0f172a; margin-top: 4px; }
    </style>
</head>
<body>
    <!-- LOGIN -->
    <div id="loginView" class="login-wrap">
        <div class="login-card">
            <div style="font-size:0.74rem;font-weight:800;color:#4F46E5;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:4px;">THE EVENTS — <?php echo htmlspecialchars($school_name, ENT_QUOTES, 'UTF-8'); ?></div>
            <h1>Login Peserta Kegiatan</h1>
            <p>Masukkan username dan password undangan Anda (contoh: <code>YYS-01</code>) untuk menampilkan QR Code presensi.</p>
            <form onsubmit="event.preventDefault(); PesertaApp.login();">
                <div class="field">
                    <label>Username</label>
                    <input id="pUser" type="text" required autocomplete="username" placeholder="Contoh: YYS-01">
                </div>
                <div class="field">
                    <label>Password</label>
                    <input id="pPass" type="password" required autocomplete="current-password" placeholder="Sama dengan username">
                </div>
                <div id="loginErr" style="display:none;color:#dc2626;font-size:0.8rem;font-weight:700;margin-bottom:12px;"></div>
                <button id="btnLogin" type="submit" class="btn btn-primary" style="width:100%;">Masuk &amp; Lihat Undangan</button>
            </form>
        </div>
    </div>

    <!-- INVITATION PORTAL -->
    <div id="portalView" class="shell">
        <div class="top-bar">
            <div>
                <div style="font-weight:900;font-size:1.05rem;" id="topName">-</div>
                <div style="font-size:0.78rem;color:#64748b;" id="topUnit">-</div>
            </div>
            <button type="button" class="btn btn-danger" style="padding:8px 14px;font-size:0.8rem;" onclick="PesertaApp.logout()">Log Out</button>
        </div>
        <div id="invitationsList">Memuat undangan...</div>
    </div>

    <script src="<?php echo BASE_URL; ?>assets/vendor/qrcode.min.js"></script>
    <script>
        const PesertaApp = {
            token: localStorage.getItem('pe_peserta_token') || '',
            peserta: null,
            invitations: [],

            esc(s) {
                return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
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
                    const res = await this.api('peserta.php?action=invitations');
                    if (res.success && res.data) {
                        this.peserta = res.data.peserta;
                        this.invitations = res.data.invitations || [];
                        this.showPortal();
                    } else {
                        this.logout();
                    }
                } catch (e) {
                    this.showLogin();
                }
            },

            showLogin() {
                document.getElementById('loginView').style.display = 'flex';
                document.getElementById('portalView').style.display = 'none';
            },

            showPortal() {
                document.getElementById('loginView').style.display = 'none';
                document.getElementById('portalView').style.display = 'block';
                const p = this.peserta || {};
                document.getElementById('topName').textContent = p.nama || '-';
                document.getElementById('topUnit').textContent = (p.asal_unit || p.kode_unit || '') + ' • ' + (p.username || '');

                const container = document.getElementById('invitationsList');
                if (!this.invitations.length) {
                    container.innerHTML = `
                        <div class="invite-card" style="border-style:dashed;border-color:#94a3b8;">
                            <div style="font-weight:800;font-size:1rem;color:#334155;">Belum Ada Undangan QR Code</div>
                            <div style="font-size:0.84rem;color:#64748b;margin-top:6px;">Admin belum menerbitkan undangan QR Code untuk akun Anda. Silakan cek kembali nanti.</div>
                        </div>
                    `;
                    return;
                }

                container.innerHTML = this.invitations.map((inv, idx) => {
                    const maxScans = Number(inv.max_scans || 1);
                    const scanCount = Number(inv.scan_count || (inv.attended ? 1 : 0));
                    const rem = Math.max(0, maxScans - scanCount);
                    let statusBadge = '';
                    if (scanCount > 0) {
                        if (maxScans > 1 && rem > 0) {
                            statusBadge = `<div style="display:inline-block;background:#fef3c7;color:#b45309;font-size:0.74rem;font-weight:800;padding:4px 12px;border-radius:99px;margin-bottom:10px;">✓ Presensi ${scanCount}/${maxScans} Orang (Tersisa ${rem}× scan lagi • ${this.esc(inv.attended_time)} WIB)</div>`;
                        } else if (maxScans > 1) {
                            statusBadge = `<div style="display:inline-block;background:#dcfce7;color:#15803d;font-size:0.74rem;font-weight:800;padding:4px 12px;border-radius:99px;margin-bottom:10px;">✓ Presensi Lengkap ${scanCount}/${maxScans} Orang (${this.esc(inv.attended_time)} WIB)</div>`;
                        } else {
                            statusBadge = `<div style="display:inline-block;background:#dcfce7;color:#15803d;font-size:0.74rem;font-weight:800;padding:4px 12px;border-radius:99px;margin-bottom:10px;">✓ Sudah Melakukan Presensi (${this.esc(inv.attended_time)} WIB)</div>`;
                        }
                    }
                    return `
                    <div class="invite-card" id="inviteCard_${idx}">
                        ${statusBadge}
                        <div class="ev-name">${this.esc(inv.nama_acara)}</div>
                        <div class="ev-org">${this.esc(inv.penyelenggara)}</div>
                        <div class="ev-meta">${this.esc(inv.tempat)}${inv.tanggal ? ', ' + this.esc(inv.tanggal) : ''}</div>
                        ${inv.jam ? `<div class="ev-meta">Pukul ${this.esc(inv.jam)}</div>` : ''}

                        <div class="p-name">${this.esc(p.nama)}</div>
                        ${p.jabatan ? `<div class="p-sub">${this.esc(p.jabatan)}</div>` : ''}
                        ${p.asal_unit ? `<div class="p-sub">${this.esc(p.asal_unit)}</div>` : ''}
                        <div class="p-valid">Berlaku ${this.esc(p.berlaku_untuk || '1 Undangan')}</div>

                        <div class="qr-frame" id="qrSlot_${idx}"></div>
                        <div class="save-hint">Silakan Save</div>
                        <div class="save-note">QR Code digunakan untuk absensi saat menghadiri acara</div>

                        <div style="margin-top:16px;">
                            <button type="button" class="btn btn-dark" onclick="PesertaApp.saveInvitationPng(${idx})">💾 Save Undangan &amp; QR Code (PNG)</button>
                        </div>
                    </div>
                `;
                }).join('');

                this.invitations.forEach((inv, idx) => {
                    const slot = document.getElementById('qrSlot_' + idx);
                    if (slot && typeof QRCode !== 'undefined') {
                        new QRCode(slot, { text: inv.qr_token, width: 210, height: 210, correctLevel: QRCode.CorrectLevel.M });
                    }
                });
            },

            saveInvitationPng(idx) {
                const inv = this.invitations[idx];
                const p = this.peserta || {};
                const slot = document.getElementById('qrSlot_' + idx);
                if (!inv || !slot) return;

                const qrCanvas = slot.querySelector('canvas');
                const qrImg = slot.querySelector('img');
                const qrSrc = qrCanvas ? qrCanvas.toDataURL('image/png') : (qrImg ? qrImg.src : '');
                if (!qrSrc) return;

                const img = new Image();
                img.onload = () => {
                    const c = document.createElement('canvas');
                    c.width = 760;
                    c.height = 980;
                    const ctx = c.getContext('2d');

                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, c.width, c.height);
                    ctx.strokeStyle = '#0f172a';
                    ctx.lineWidth = 6;
                    ctx.strokeRect(24, 24, c.width - 48, c.height - 48);

                    ctx.fillStyle = '#0f172a';
                    ctx.textAlign = 'center';

                    let y = 92;
                    ctx.font = '900 32px Arial, sans-serif';
                    ctx.fillText((inv.nama_acara || '').toUpperCase(), 380, y); y += 36;

                    ctx.font = '700 22px Arial, sans-serif';
                    ctx.fillStyle = '#334155';
                    ctx.fillText((inv.penyelenggara || '').toUpperCase(), 380, y); y += 32;

                    ctx.font = '600 20px Arial, sans-serif';
                    ctx.fillStyle = '#475569';
                    const locDate = [inv.tempat, inv.tanggal].filter(Boolean).join(', ');
                    ctx.fillText(locDate, 380, y); y += 28;
                    if (inv.jam) { ctx.fillText('Pukul ' + inv.jam, 380, y); y += 28; }

                    y += 30;
                    ctx.fillStyle = '#0f172a';
                    ctx.font = '900 30px Arial, sans-serif';
                    ctx.fillText(p.nama || '', 380, y); y += 34;

                    ctx.font = '600 21px Arial, sans-serif';
                    ctx.fillStyle = '#334155';
                    if (p.jabatan) { ctx.fillText(p.jabatan, 380, y); y += 30; }
                    if (p.asal_unit) { ctx.fillText(p.asal_unit, 380, y); y += 30; }

                    ctx.fillStyle = '#0f172a';
                    ctx.font = '800 22px Arial, sans-serif';
                    ctx.fillText('Berlaku ' + (p.berlaku_untuk || '1 Undangan'), 380, y + 6);
                    y += 42;

                    const qrSize = 360;
                    ctx.drawImage(img, (c.width - qrSize) / 2, y, qrSize, qrSize);
                    y += qrSize + 44;

                    ctx.fillStyle = '#334155';
                    ctx.font = '600 20px Arial, sans-serif';
                    ctx.fillText('Silakan Save', 380, y); y += 32;

                    ctx.fillStyle = '#0f172a';
                    ctx.font = 'italic bold 21px Arial, sans-serif';
                    ctx.fillText('QR Code digunakan untuk absensi saat menghadiri acara', 380, y);

                    const a = document.createElement('a');
                    a.href = c.toDataURL('image/png');
                    a.download = `Undangan_${(p.username || 'Peserta')}_${(inv.nama_acara || 'Event').replace(/[^a-zA-Z0-9]+/g, '_')}.png`;
                    a.click();
                };
                img.src = qrSrc;
            },

            async login() {
                const username = document.getElementById('pUser').value.trim();
                const password = document.getElementById('pPass').value.trim();
                const errEl = document.getElementById('loginErr');
                const btn = document.getElementById('btnLogin');
                errEl.style.display = 'none';
                btn.disabled = true;
                btn.textContent = 'Memeriksa...';
                try {
                    const res = await this.api('peserta.php?action=login', 'POST', { username, password });
                    if (res.success && res.data?.token) {
                        this.token = res.data.token;
                        localStorage.setItem('pe_peserta_token', this.token);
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
                    btn.textContent = 'Masuk & Lihat Undangan';
                }
            },

            logout() {
                localStorage.removeItem('pe_peserta_token');
                this.token = '';
                this.showLogin();
            }
        };

        document.addEventListener('DOMContentLoaded', () => PesertaApp.init());
    </script>
</body>
</html>
