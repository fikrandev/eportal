<?php
/**
 * The Alumni — Public Portal (Login / Register / Lengkapi Profil Alumni)
 * Standalone mobile-first portal accessible via link without Admin session.
 */
require_once __DIR__ . '/api/schema_helper.php';

$pdo = db();
alumni_ensure_schema($pdo);

$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_logo = get_setting('logo_sekolah', '');
$favicon = get_setting('favicon_sekolah', '') ?: $school_logo;
$favicon_url = $favicon ? BASE_URL . ltrim(str_replace('\\', '/', $favicon), '/') : '';
$logo_url = $school_logo ? BASE_URL . ltrim(str_replace('\\', '/', $school_logo), '/') : '';

$year_options = alumni_year_options();
$jenjang_list = ALUMNI_JENJANG_LIST;
$status_list = ALUMNI_STATUS_LIST;
$skala_list = ALUMNI_SKALA_LIST;
$privacy_notice = ALUMNI_PRIVACY_NOTICE;
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0">
<title>Portal Alumni — <?= htmlspecialchars($school_name) ?></title>
<?php if ($favicon_url): ?>
<link rel="icon" href="<?= htmlspecialchars($favicon_url) ?>">
<?php endif; ?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  :root {
    --brand: #0D9488;
    --brand-dark: #0F766E;
    --brand-deep: #115E59;
    --brand-soft: #F0FDFA;
    --brand-border: #99F6E4;
    --bg: #F1F5F9;
    --card: #FFFFFF;
    --text: #0F172A;
    --muted: #64748B;
    --border: #E2E8F0;
    --danger: #DC2626;
    --warn: #D97706;
    --radius: 16px;
    --shadow: 0 12px 32px -12px rgba(15, 23, 42, .12), 0 4px 12px -4px rgba(15, 23, 42, .06);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0;
    font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: var(--bg);
    color: var(--text);
    -webkit-font-smoothing: antialiased;
    min-height: 100vh;
  }
  .hero-header {
    background: linear-gradient(135deg, var(--brand-deep) 0%, var(--brand-dark) 52%, var(--brand) 100%);
    color: #fff;
    padding: 28px 18px 66px;
    position: relative;
    overflow: hidden;
  }
  .hero-header::after {
    content: '';
    position: absolute;
    right: -60px; top: -60px;
    width: 240px; height: 240px;
    border-radius: 50%;
    background: rgba(255,255,255,.07);
    pointer-events: none;
  }
  .hero-inner {
    max-width: 820px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    position: relative;
    z-index: 2;
  }
  .brand-block {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .brand-logo {
    width: 50px; height: 50px;
    border-radius: 14px;
    background: rgba(255,255,255,.16);
    border: 1px solid rgba(255,255,255,.28);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
    flex-shrink: 0;
    font-size: 24px;
  }
  .brand-logo img { width: 100%; height: 100%; object-fit: contain; padding: 4px; background: #fff; }
  .brand-title { font-size: 20px; font-weight: 800; letter-spacing: -.02em; margin: 0; line-height: 1.2; }
  .brand-sub { font-size: 13px; opacity: .88; margin: 3px 0 0; font-weight: 500; }

  .main-wrap {
    max-width: 820px;
    margin: -42px auto 48px;
    padding: 0 14px;
    position: relative;
    z-index: 3;
  }
  .card {
    background: var(--card);
    border-radius: var(--radius);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
    overflow: hidden;
  }
  .card-pad { padding: 24px; }

  /* Tabs */
  .auth-tabs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    background: #F8FAFC;
    border-bottom: 1px solid var(--border);
    padding: 6px;
    gap: 6px;
  }
  .auth-tab {
    border: none;
    background: transparent;
    padding: 12px 14px;
    border-radius: 11px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 700;
    color: var(--muted);
    cursor: pointer;
    transition: all .18s ease;
    display: flex; align-items: center; justify-content: center; gap: 8px;
  }
  .auth-tab:hover { color: var(--text); background: rgba(13, 148, 136, .06); }
  .auth-tab.active {
    background: var(--brand);
    color: #fff;
    box-shadow: 0 4px 12px -2px rgba(13, 148, 136, .35);
  }

  /* Notices & Banners */
  .info-banner {
    background: var(--brand-soft);
    border: 1px solid var(--brand-border);
    color: var(--brand-deep);
    border-radius: 12px;
    padding: 13px 15px;
    font-size: 13px;
    line-height: 1.5;
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-bottom: 20px;
  }
  .warn-banner {
    background: #FFFBEB;
    border: 1px solid #FDE68A;
    color: #92400E;
    border-radius: 12px;
    padding: 13px 15px;
    font-size: 13px;
    line-height: 1.5;
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-bottom: 20px;
  }

  /* Forms */
  .section-box {
    border: 1px solid var(--border);
    border-radius: 14px;
    padding: 18px;
    margin-bottom: 18px;
    background: #FCFDFE;
  }
  .section-title {
    font-size: 14px;
    font-weight: 800;
    color: var(--brand-deep);
    margin: 0 0 14px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding-bottom: 10px;
    border-bottom: 1px dashed var(--border);
  }
  .grid-2 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
  .span-2 { grid-column: 1 / -1; }
  .fg { display: flex; flex-direction: column; gap: 6px; }
  .fg label {
    font-size: 12.5px;
    font-weight: 700;
    color: #334155;
  }
  .req { color: var(--danger); margin-left: 2px; }
  .fg input[type="text"],
  .fg input[type="email"],
  .fg input[type="tel"],
  .fg input[type="url"],
  .fg input[type="date"],
  .fg input[type="number"],
  .fg input[type="password"],
  .fg select,
  .fg textarea {
    width: 100%;
    padding: 11px 13px;
    border: 1.5px solid var(--border);
    border-radius: 10px;
    font-family: inherit;
    font-size: 14px;
    color: var(--text);
    background: #fff;
    transition: border-color .15s, box-shadow .15s;
    outline: none;
  }
  .fg input:focus, .fg select:focus, .fg textarea:focus {
    border-color: var(--brand);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, .14);
  }
  .hint { font-size: 11.5px; color: var(--muted); line-height: 1.4; }

  /* Photo upload */
  .photo-upload-row {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }
  .photo-preview {
    width: 82px; height: 82px;
    border-radius: 50%;
    border: 2.5px solid var(--brand-border);
    background: var(--brand-soft);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
    font-size: 26px;
    font-weight: 800;
    color: var(--brand-dark);
    flex-shrink: 0;
  }
  .photo-preview img { width: 100%; height: 100%; object-fit: cover; }

  /* Buttons */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 12px 20px;
    border-radius: 11px;
    font-family: inherit;
    font-size: 14px;
    font-weight: 700;
    border: none;
    cursor: pointer;
    transition: all .16s ease;
    text-decoration: none;
  }
  .btn:disabled { opacity: .6; cursor: not-allowed; }
  .btn-primary {
    background: linear-gradient(135deg, var(--brand) 0%, var(--brand-dark) 100%);
    color: #fff;
    box-shadow: 0 6px 16px -4px rgba(13, 148, 136, .42);
  }
  .btn-primary:hover:not(:disabled) { transform: translateY(-1px); filter: brightness(1.04); }
  .btn-outline {
    background: #fff;
    color: var(--text);
    border: 1.5px solid var(--border);
  }
  .btn-outline:hover:not(:disabled) { border-color: var(--brand); color: var(--brand-dark); background: var(--brand-soft); }
  .btn-ghost-light {
    background: rgba(255,255,255,.15);
    color: #fff;
    border: 1px solid rgba(255,255,255,.28);
    padding: 8px 14px;
    font-size: 13px;
  }
  .btn-ghost-light:hover { background: rgba(255,255,255,.24); }
  .btn-block { width: 100%; }

  /* Agreement Checkbox */
  .agree-box {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    padding: 13px 14px;
    background: #F0FDFA;
    border: 1.5px solid var(--brand-border);
    border-radius: 12px;
    margin-bottom: 18px;
    cursor: pointer;
  }
  .agree-box input {
    width: 18px; height: 18px;
    accent-color: var(--brand);
    margin-top: 2px;
    flex-shrink: 0;
  }
  .agree-box span {
    font-size: 13px;
    color: var(--brand-deep);
    font-weight: 600;
    line-height: 1.45;
  }

  /* Profile Card */
  .profile-hero {
    display: flex;
    align-items: center;
    gap: 18px;
    padding: 24px;
    background: linear-gradient(135deg, #F0FDFA 0%, #FFFFFF 100%);
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }
  .profile-avatar {
    width: 88px; height: 88px;
    border-radius: 22px;
    background: linear-gradient(135deg, var(--brand) 0%, var(--brand-deep) 100%);
    color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-size: 30px; font-weight: 800;
    overflow: hidden;
    flex-shrink: 0;
    box-shadow: 0 8px 20px -6px rgba(13, 148, 136, .45);
  }
  .profile-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .profile-meta h2 { margin: 0; font-size: 20px; font-weight: 800; color: var(--text); }
  .badge-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
  .badge {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 12px; font-weight: 700;
    background: var(--brand-soft);
    color: var(--brand-deep);
    border: 1px solid var(--brand-border);
  }
  .badge-slate { background: #F1F5F9; color: #334155; border-color: #CBD5E1; }
  .badge-amber { background: #FEF3C7; color: #92400E; border-color: #FDE68A; }

  .detail-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
  .detail-item {
    background: #F8FAFC;
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px 14px;
  }
  .detail-label { font-size: 11.5px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; margin-bottom: 4px; }
  .detail-value { font-size: 14px; font-weight: 600; color: var(--text); word-break: break-word; }
  .detail-value a { color: var(--brand-dark); text-decoration: none; font-weight: 700; }
  .detail-value a:hover { text-decoration: underline; }

  /* Privacy Dialog Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, .62);
    backdrop-filter: blur(4px);
    display: none;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 9999;
  }
  .modal-backdrop.open { display: flex; }
  .modal-box {
    background: #fff;
    border-radius: 20px;
    max-width: 440px;
    width: 100%;
    padding: 26px 24px 22px;
    box-shadow: 0 24px 48px -12px rgba(15, 23, 42, .35);
    text-align: center;
    animation: popIn .2s ease-out;
  }
  @keyframes popIn {
    from { opacity: 0; transform: scale(.94) translateY(8px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  .modal-icon {
    width: 58px; height: 58px;
    border-radius: 16px;
    background: var(--brand-soft);
    border: 1.5px solid var(--brand-border);
    color: var(--brand-dark);
    font-size: 28px;
    display: flex; align-items: center; justify-content: center;
    margin: 0 auto 14px;
  }
  .modal-title { font-size: 17px; font-weight: 800; margin: 0 0 10px; color: var(--text); }
  .modal-msg {
    font-size: 14px;
    line-height: 1.6;
    color: #334155;
    background: #F8FAFC;
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 14px 16px;
    margin: 0 0 18px;
    font-weight: 600;
  }

  /* Toast */
  .toast-wrap {
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 10000;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(92vw, 440px);
    pointer-events: none;
  }
  .toast {
    padding: 13px 16px;
    border-radius: 12px;
    font-size: 13.5px;
    font-weight: 700;
    color: #fff;
    box-shadow: 0 12px 28px -8px rgba(15, 23, 42, .35);
    pointer-events: auto;
    text-align: center;
  }
  .toast.ok { background: #0F766E; }
  .toast.err { background: #DC2626; }

  .hidden { display: none !important; }
  .footer-note {
    text-align: center;
    font-size: 12px;
    color: var(--muted);
    margin-top: 20px;
  }

  @media (max-width: 640px) {
    .hero-header { padding: 20px 14px 58px; }
    .card-pad { padding: 16px; }
    .grid-2, .detail-grid { grid-template-columns: 1fr; }
    .brand-title { font-size: 17px; }
    .profile-hero { padding: 18px 16px; }
  }
</style>
</head>
<body>

<header class="hero-header">
  <div class="hero-inner">
    <div class="brand-block">
      <div class="brand-logo">
        <?php if ($logo_url): ?>
          <img src="<?= htmlspecialchars($logo_url) ?>" alt="Logo">
        <?php else: ?>
          🎓
        <?php endif; ?>
      </div>
      <div>
        <h1 class="brand-title">The Alumni</h1>
        <p class="brand-sub"><?= htmlspecialchars($school_name) ?> &bull; Portal Data &amp; Tracer Alumni</p>
      </div>
    </div>
    <div id="headerActions" class="hidden">
      <button type="button" class="btn btn-ghost-light" id="btnLogoutTop">Keluar</button>
    </div>
  </div>
</header>

<main class="main-wrap">
  <!-- AUTH VIEW (Login & Register) -->
  <section id="authCard" class="card">
    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab active" id="tabBtnLogin" role="tab" aria-selected="true">
        🔑 Login Alumni
      </button>
      <button type="button" class="auth-tab" id="tabBtnRegister" role="tab" aria-selected="false">
        📝 Register Alumni Baru
      </button>
    </div>

    <!-- LOGIN PANEL -->
    <div id="panelLogin" class="card-pad">
      <div class="info-banner">
        <span style="font-size:18px;">ℹ️</span>
        <div>
          <strong>Alumni yang datanya sudah disalin dari Portal Admin (Kelulusan):</strong><br>
          Silakan langsung login menggunakan <strong>NIS</strong> sebagai Username dan <strong>Tanggal Lahir (DDMMYYYY)</strong> sebagai Password, kemudian lengkapi profil alumni Anda.
        </div>
      </div>

      <form id="loginForm" autocomplete="on">
        <div class="fg" style="margin-bottom:14px;">
          <label for="loginUsername">NIS / Username / Email <span class="req">*</span></label>
          <input type="text" id="loginUsername" name="username" required placeholder="Masukkan NIS saat bersekolah atau username">
        </div>
        <div class="fg" style="margin-bottom:18px;">
          <label for="loginPassword">Tanggal Lahir / Password <span class="req">*</span></label>
          <input type="password" id="loginPassword" name="password" required placeholder="Format DDMMYYYY (contoh: 17082005)">
          <span class="hint">Gunakan tanggal lahir Anda format <strong>DDMMYYYY</strong> (misal 17 Agustus 2005 &rarr; <code>17082005</code>).</span>
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btnLoginSubmit">
          Masuk ke Portal Alumni
        </button>
      </form>

      <div style="text-align:center; margin-top:18px; padding-top:16px; border-top:1px solid var(--border); font-size:13px; color:var(--muted);">
        Belum terdaftar di Portal Admin sekolah?
        <button type="button" id="btnSwitchToRegister" style="border:none; background:none; color:var(--brand-dark); font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; padding:2px 4px; text-decoration:underline;">
          Register Alumni di sini
        </button>
      </div>
    </div>

    <!-- REGISTER PANEL -->
    <div id="panelRegister" class="card-pad hidden">
      <div class="info-banner">
        <span style="font-size:18px;">🔒</span>
        <div>
          <strong>Pemberitahuan Privasi:</strong><br>
          <?= htmlspecialchars($privacy_notice) ?>.
        </div>
      </div>
      <div id="registerFormMount"></div>
    </div>
  </section>

  <!-- LOGGED-IN PROFILE VIEW -->
  <section id="profileCard" class="card hidden">
    <div class="profile-hero">
      <div class="profile-avatar" id="profAvatar">🎓</div>
      <div class="profile-meta" style="flex:1; min-width:200px;">
        <h2 id="profName">-</h2>
        <div class="badge-row" id="profBadges"></div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="btnToggleEdit">✏️ Edit Data Alumni</button>
      </div>
    </div>

    <!-- Profile Summary Mode -->
    <div id="profileViewBody" class="card-pad">
      <div id="profileIncompleteBanner" class="warn-banner hidden">
        <span style="font-size:18px;">⚠️</span>
        <div>
          <strong>Profil Alumni Belum Lengkap!</strong><br>
          Data Anda disalin dari data kelulusan sekolah. Mohon klik <strong>Edit Data Alumni</strong> untuk melengkapi kontak, pendidikan terakhir, pekerjaan/wirausaha, dan foto terbaru.
        </div>
      </div>
      <div class="detail-grid" id="profileDetailGrid"></div>
    </div>

    <!-- Profile Edit Mode -->
    <div id="profileEditBody" class="card-pad hidden">
      <div id="profileEditBanner" class="info-banner">
        <span style="font-size:18px;">📝</span>
        <div>
          <strong>Perbarui &amp; Lengkapi Data Alumni Anda</strong><br>
          <?= htmlspecialchars($privacy_notice) ?>.
        </div>
      </div>
      <div id="editFormMount"></div>
    </div>
  </section>

  <p class="footer-note">&copy; <?= date('Y') ?> <?= htmlspecialchars($school_name) ?> &bull; The Alumni E-Portal</p>
</main>

<!-- PRIVACY DIALOG BOX MODAL -->
<div class="modal-backdrop" id="privacyModal" role="dialog" aria-modal="true" aria-labelledby="privacyModalTitle">
  <div class="modal-box">
    <div class="modal-icon">🛡️</div>
    <h3 class="modal-title" id="privacyModalTitle">Pemberitahuan Kerahasiaan Data</h3>
    <p class="modal-msg"><?= htmlspecialchars($privacy_notice) ?></p>
    <button type="button" class="btn btn-primary btn-block" id="btnPrivacyAck">
      Saya Mengerti &amp; Lanjutkan
    </button>
  </div>
</div>

<!-- TOAST CONTAINER -->
<div class="toast-wrap" id="toastWrap"></div>

<script>
(function () {
  'use strict';

  const API_URL = 'api/portal.php';
  const TOKEN_KEY = 'the_alumni_token';
  const YEAR_OPTIONS = <?= json_encode($year_options) ?>;
  const JENJANG_LIST = <?= json_encode($jenjang_list) ?>;
  const STATUS_LIST = <?= json_encode($status_list) ?>;
  const SKALA_LIST = <?= json_encode($skala_list) ?>;
  const PRIVACY_NOTICE = <?= json_encode($privacy_notice) ?>;

  let currentAlumni = null;
  let privacyShownForRegister = false;
  let privacyShownForFirstEdit = false;

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, type = 'ok') {
    const wrap = $('toastWrap');
    const el = document.createElement('div');
    el.className = 'toast ' + (type === 'err' ? 'err' : 'ok');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .25s';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function openPrivacyDialog() {
    $('privacyModal').classList.add('open');
  }

  function closePrivacyDialog() {
    $('privacyModal').classList.remove('open');
  }

  $('btnPrivacyAck').addEventListener('click', closePrivacyDialog);
  $('privacyModal').addEventListener('click', (e) => {
    if (e.target === $('privacyModal')) closePrivacyDialog();
  });

  function formatDateId(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
    const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    const [y, m, d] = iso.split('-');
    return `${parseInt(d, 10)} ${months[parseInt(m, 10) - 1] || m} ${y}`;
  }

  function initials(name) {
    const parts = String(name || 'AL').trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || 'AL';
  }

  function buildAlumniFormHtml(mode, data) {
    const d = data || {};
    const isRegister = mode === 'register';
    const curYear = new Date().getFullYear();
    const selYear = Number(d.tahun_lulus) || curYear;

    const yearOpts = YEAR_OPTIONS.map((y) =>
      `<option value="${y}" ${y === selYear ? 'selected' : ''}>${y}</option>`
    ).join('');

    const jenjangOpts = `<option value="">-- Pilih Jenjang --</option>` + JENJANG_LIST.map((j) =>
      `<option value="${esc(j)}" ${d.pendidikan_jenjang === j ? 'selected' : ''}>${esc(j)}</option>`
    ).join('');

    const statusOpts = `<option value="">-- Pilih Status Pekerjaan --</option>` + STATUS_LIST.map((s) =>
      `<option value="${esc(s)}" ${d.status_pekerjaan === s ? 'selected' : ''}>${esc(s)}</option>`
    ).join('');

    const skalaOpts = `<option value="">-- Pilih Skala Bisnis --</option>` + SKALA_LIST.map((s) =>
      `<option value="${esc(s)}" ${d.usaha_skala === s ? 'selected' : ''}>${esc(s)}</option>`
    ).join('');

    const showBekerja = d.status_pekerjaan === 'Bekerja';
    const showWirausaha = d.status_pekerjaan === 'Wirausaha';

    const previewContent = d.foto_url
      ? `<img src="${esc(d.foto_url)}" alt="Foto Alumni">`
      : esc(initials(d.nama_lengkap || 'AL'));

    return `
      <form id="alumniDataForm_${mode}" data-mode="${mode}" enctype="multipart/form-data">
        <div class="section-box">
          <h3 class="section-title">👤 Identitas Alumni</h3>
          <div class="grid-2">
            <div class="fg">
              <label>Lulus Tahun <span class="req">*</span></label>
              <select name="tahun_lulus" required>${yearOpts}</select>
            </div>
            <div class="fg">
              <label>Nomor Induk (NIS saat masih bersekolah)</label>
              <input type="text" name="nis" value="${esc(d.nis || '')}" placeholder="Contoh: 12345">
              <span class="hint">Opsional jika lupa NIS.</span>
            </div>
            <div class="fg span-2">
              <label>Nama Lengkap (beserta gelar akademik saat ini) <span class="req">*</span></label>
              <input type="text" name="nama_lengkap" required value="${esc(d.nama_lengkap || '')}" placeholder="Contoh: Ahmad Fauzi, S.Kom., M.T.">
            </div>
            <div class="fg">
              <label>Jenis Kelamin <span class="req">*</span></label>
              <select name="jenis_kelamin" required>
                <option value="L" ${(d.jenis_kelamin || 'L') === 'L' ? 'selected' : ''}>Laki-laki (L)</option>
                <option value="P" ${d.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan (P)</option>
              </select>
            </div>
            <div class="fg">
              <label>Tempat Lahir</label>
              <input type="text" name="tempat_lahir" value="${esc(d.tempat_lahir || '')}" placeholder="Kota / Kabupaten kelahiran">
            </div>
            <div class="fg span-2">
              <label>Tanggal Lahir <span class="req">*</span></label>
              <input type="date" name="tanggal_lahir" required value="${esc(d.tanggal_lahir || '')}">
              <span class="hint">Tanggal lahir digunakan sebagai password login Anda (format DDMMYYYY).</span>
            </div>
          </div>
        </div>

        <div class="section-box">
          <h3 class="section-title">📱 Kontak, Domisili &amp; Media Sosial</h3>
          <div class="grid-2">
            <div class="fg">
              <label>Nomor WhatsApp / Telepon Aktif ${isRegister ? '<span class="req">*</span>' : ''}</label>
              <input type="tel" name="no_wa" value="${esc(d.no_wa || '')}" placeholder="Contoh: 081234567890">
            </div>
            <div class="fg">
              <label>Alamat Email Pribadi</label>
              <input type="email" name="email" value="${esc(d.email || '')}" placeholder="nama@email.com">
            </div>
            <div class="fg span-2">
              <label>Domisili Saat Ini</label>
              <input type="text" name="domisili" value="${esc(d.domisili || '')}" placeholder="Kota / Provinsi / Negara tempat tinggal saat ini">
            </div>
            <div class="fg">
              <label>Akun LinkedIn (untuk kebutuhan profesional)</label>
              <input type="text" name="linkedin_url" value="${esc(d.linkedin_url || '')}" placeholder="https://linkedin.com/in/username">
            </div>
            <div class="fg">
              <label>Akun Instagram</label>
              <input type="text" name="instagram_handle" value="${esc(d.instagram_handle || '')}" placeholder="@username">
            </div>
          </div>
        </div>

        <div class="section-box">
          <h3 class="section-title">🎓 Pendidikan Terakhir</h3>
          <div class="grid-2">
            <div class="fg">
              <label>Jenjang</label>
              <select name="pendidikan_jenjang">${jenjangOpts}</select>
            </div>
            <div class="fg">
              <label>Lulus Tahun</label>
              <input type="text" name="pendidikan_tahun_lulus" maxlength="10" value="${esc(d.pendidikan_tahun_lulus || '')}" placeholder="Contoh: 2024 atau Masih Kuliah">
            </div>
            <div class="fg span-2">
              <label>Nama Institusi / Perguruan Tinggi / Sekolah</label>
              <input type="text" name="pendidikan_institusi" value="${esc(d.pendidikan_institusi || '')}" placeholder="Contoh: Universitas Airlangga / ITS">
            </div>
          </div>
        </div>

        <div class="section-box">
          <h3 class="section-title">💼 Status Pekerjaan / Karier</h3>
          <div class="grid-2">
            <div class="fg span-2">
              <label>Status Pekerjaan</label>
              <select name="status_pekerjaan" class="js-status-select">${statusOpts}</select>
            </div>
          </div>

          <div class="js-group-bekerja ${showBekerja ? '' : 'hidden'}" style="margin-top:14px; padding-top:14px; border-top:1px dashed var(--border);">
            <div class="grid-2">
              <div class="fg span-2">
                <label>Nama Perusahaan / Instansi</label>
                <input type="text" name="kerja_perusahaan" value="${esc(d.kerja_perusahaan || '')}" placeholder="Nama perusahaan, lembaga, atau instansi">
              </div>
              <div class="fg">
                <label>Bidang Industri</label>
                <input type="text" name="kerja_industri" value="${esc(d.kerja_industri || '')}" placeholder="Misal: IT, Perbankan, Pendidikan, Kesehatan">
              </div>
              <div class="fg">
                <label>Jabatan / Posisi</label>
                <input type="text" name="kerja_jabatan" value="${esc(d.kerja_jabatan || '')}" placeholder="Misal: Software Engineer, Guru, Staf">
              </div>
              <div class="fg">
                <label>Lokasi Kerja (Kota / Negara)</label>
                <input type="text" name="kerja_lokasi" value="${esc(d.kerja_lokasi || '')}" placeholder="Misal: Surabaya / Jakarta / Singapura">
              </div>
              <div class="fg">
                <label>Tahun Mulai Bekerja</label>
                <input type="text" name="kerja_tahun_mulai" maxlength="10" value="${esc(d.kerja_tahun_mulai || '')}" placeholder="Contoh: 2023">
              </div>
            </div>
          </div>

          <div class="js-group-wirausaha ${showWirausaha ? '' : 'hidden'}" style="margin-top:14px; padding-top:14px; border-top:1px dashed var(--border);">
            <div class="grid-2">
              <div class="fg span-2">
                <label>Nama Usaha / Bisnis</label>
                <input type="text" name="usaha_nama" value="${esc(d.usaha_nama || '')}" placeholder="Nama brand / toko / perusahaan Anda">
              </div>
              <div class="fg">
                <label>Bidang Usaha</label>
                <input type="text" name="usaha_bidang" value="${esc(d.usaha_bidang || '')}" placeholder="Misal: Kuliner, Fashion, Jasa IT, Properti">
              </div>
              <div class="fg">
                <label>Skala Bisnis</label>
                <select name="usaha_skala">${skalaOpts}</select>
              </div>
            </div>
          </div>
        </div>

        <div class="section-box">
          <h3 class="section-title">📷 Upload Photo</h3>
          <div class="photo-upload-row">
            <div class="photo-preview js-photo-preview">${previewContent}</div>
            <div class="fg" style="flex:1; min-width:200px;">
              <label>Pilih Foto Profil Terbaru (JPG / PNG / WEBP, maks. 5MB)</label>
              <input type="file" name="foto" accept="image/jpeg,image/png,image/webp,image/gif" class="js-photo-input">
              <span class="hint">Foto resmi atau semi-formal akan tampil pada kartu data alumni sekolah.</span>
            </div>
          </div>
        </div>

        <label class="agree-box">
          <input type="checkbox" name="privacy_agreed" value="1" ${!isRegister ? 'checked' : ''} required>
          <span>Saya menyetujui pernyataan bahwa: "${esc(PRIVACY_NOTICE)}".</span>
        </label>

        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button type="submit" class="btn btn-primary" style="flex:1; min-width:180px;">
            💾 ${isRegister ? 'Simpan &amp; Daftar Alumni' : 'Simpan Perubahan Data'}
          </button>
          ${!isRegister ? `<button type="button" class="btn btn-outline js-cancel-edit">Batal</button>` : ''}
        </div>
      </form>
    `;
  }

  function mountAlumniForm(container, mode, data, onCancel) {
    container.innerHTML = buildAlumniFormHtml(mode, data);
    const form = container.querySelector('form');
    const statusSel = form.querySelector('.js-status-select');
    const grpBekerja = form.querySelector('.js-group-bekerja');
    const grpWirausaha = form.querySelector('.js-group-wirausaha');
    const photoInput = form.querySelector('.js-photo-input');
    const photoPreview = form.querySelector('.js-photo-preview');

    function syncStatusGroups() {
      const v = statusSel.value;
      grpBekerja.classList.toggle('hidden', v !== 'Bekerja');
      grpWirausaha.classList.toggle('hidden', v !== 'Wirausaha');
    }
    statusSel.addEventListener('change', syncStatusGroups);

    photoInput.addEventListener('change', () => {
      const f = photoInput.files && photoInput.files[0];
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) {
        showToast('Ukuran foto maksimal 5MB.', 'err');
        photoInput.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        photoPreview.innerHTML = `<img src="${ev.target.result}" alt="Preview">`;
      };
      reader.readAsDataURL(f);
    });

    const cancelBtn = form.querySelector('.js-cancel-edit');
    if (cancelBtn && typeof onCancel === 'function') {
      cancelBtn.addEventListener('click', onCancel);
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      const origText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Menyimpan data...';

      try {
        const fd = new FormData(form);
        const action = mode === 'register' ? 'register' : 'update_profile';
        const headers = {};
        if (mode !== 'register') {
          const tok = localStorage.getItem(TOKEN_KEY) || '';
          headers['Authorization'] = 'Bearer ' + tok;
        }
        const res = await fetch(`${API_URL}?action=${action}`, {
          method: 'POST',
          headers,
          body: fd,
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Gagal menyimpan data alumni.');
        }

        if (json.data && json.data.token) {
          localStorage.setItem(TOKEN_KEY, json.data.token);
        }
        currentAlumni = (json.data && json.data.alumni) || currentAlumni;
        showToast(json.message || 'Data alumni berhasil disimpan!', 'ok');
        renderLoggedIn(currentAlumni, false);
      } catch (err) {
        showToast(err.message || 'Terjadi kesalahan saat menyimpan.', 'err');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origText;
      }
    });
  }

  function renderProfileDetails(a) {
    const avatar = $('profAvatar');
    if (a.foto_url) {
      avatar.innerHTML = `<img src="${esc(a.foto_url)}" alt="${esc(a.nama_lengkap)}">`;
    } else {
      avatar.textContent = initials(a.nama_lengkap);
    }

    $('profName').textContent = a.nama_lengkap || '-';

    const badges = [
      `<span class="badge">🎓 Angkatan ${esc(a.tahun_lulus || '-')}</span>`,
      a.nis ? `<span class="badge badge-slate">NIS: ${esc(a.nis)}</span>` : '',
      a.status_pekerjaan ? `<span class="badge badge-slate">💼 ${esc(a.status_pekerjaan)}</span>` : '',
      !a.profile_completed ? `<span class="badge badge-amber">⏳ Belum Dilengkapi</span>` : `<span class="badge">✅ Data Lengkap</span>`,
    ].filter(Boolean);
    $('profBadges').innerHTML = badges.join('');

    $('profileIncompleteBanner').classList.toggle('hidden', !!a.profile_completed);

    const ttl = [a.tempat_lahir, formatDateId(a.tanggal_lahir)].filter((x) => x && x !== '-').join(', ') || '-';
    const linkedin = a.linkedin_url
      ? `<a href="${esc(/^https?:\/\//i.test(a.linkedin_url) ? a.linkedin_url : 'https://' + a.linkedin_url)}" target="_blank" rel="noopener">${esc(a.linkedin_url)}</a>`
      : '-';
    const igHandle = a.instagram_handle ? a.instagram_handle.replace(/^@+/, '') : '';
    const instagram = igHandle
      ? `<a href="https://instagram.com/${encodeURIComponent(igHandle)}" target="_blank" rel="noopener">@${esc(igHandle)}</a>`
      : '-';

    const items = [
      { label: 'Username Login', value: esc(a.username || '-') },
      { label: 'Jenis Kelamin', value: a.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki' },
      { label: 'Tempat & Tanggal Lahir', value: esc(ttl) },
      { label: 'Nomor WhatsApp / Telepon', value: esc(a.no_wa || '-') },
      { label: 'Email Pribadi', value: esc(a.email || '-') },
      { label: 'Domisili Saat Ini', value: esc(a.domisili || '-') },
      { label: 'LinkedIn', value: linkedin },
      { label: 'Instagram', value: instagram },
      {
        label: 'Pendidikan Terakhir',
        value: esc([a.pendidikan_jenjang, a.pendidikan_institusi, a.pendidikan_tahun_lulus ? `(Lulus ${a.pendidikan_tahun_lulus})` : ''].filter(Boolean).join(' • ') || '-'),
        span: true,
      },
    ];

    if (a.status_pekerjaan === 'Bekerja') {
      items.push(
        { label: 'Perusahaan / Instansi', value: esc(a.kerja_perusahaan || '-') },
        { label: 'Bidang Industri', value: esc(a.kerja_industri || '-') },
        { label: 'Jabatan / Posisi', value: esc(a.kerja_jabatan || '-') },
        { label: 'Lokasi & Tahun Mulai Kerja', value: esc([a.kerja_lokasi, a.kerja_tahun_mulai ? `Sejak ${a.kerja_tahun_mulai}` : ''].filter(Boolean).join(' • ') || '-') }
      );
    } else if (a.status_pekerjaan === 'Wirausaha') {
      items.push(
        { label: 'Nama Usaha / Bisnis', value: esc(a.usaha_nama || '-') },
        { label: 'Bidang Usaha', value: esc(a.usaha_bidang || '-') },
        { label: 'Skala Bisnis', value: esc(a.usaha_skala || '-') }
      );
    } else {
      items.push({ label: 'Status Pekerjaan', value: esc(a.status_pekerjaan || '-') });
    }

    $('profileDetailGrid').innerHTML = items.map((it) => `
      <div class="detail-item ${it.span ? 'span-2' : ''}">
        <div class="detail-label">${esc(it.label)}</div>
        <div class="detail-value">${it.value}</div>
      </div>
    `).join('');
  }

  function showEditMode(show) {
    $('profileViewBody').classList.toggle('hidden', show);
    $('profileEditBody').classList.toggle('hidden', !show);
    $('btnToggleEdit').innerHTML = show ? '👁️ Lihat Profil' : '✏️ Edit Data Alumni';
    if (show && currentAlumni) {
      mountAlumniForm($('editFormMount'), 'edit', currentAlumni, () => showEditMode(false));
    }
  }

  function renderLoggedIn(alumni, autoOpenIncomplete) {
    currentAlumni = alumni;
    $('authCard').classList.add('hidden');
    $('profileCard').classList.remove('hidden');
    $('headerActions').classList.remove('hidden');
    renderProfileDetails(alumni);

    if (autoOpenIncomplete && !alumni.profile_completed) {
      showEditMode(true);
      if (!privacyShownForFirstEdit) {
        privacyShownForFirstEdit = true;
        openPrivacyDialog();
      }
    } else {
      showEditMode(false);
    }
  }

  function renderAuthScreen(tab = 'login') {
    currentAlumni = null;
    $('profileCard').classList.add('hidden');
    $('headerActions').classList.add('hidden');
    $('authCard').classList.remove('hidden');
    switchAuthTab(tab);
  }

  function switchAuthTab(tab) {
    const isReg = tab === 'register';
    $('tabBtnLogin').classList.toggle('active', !isReg);
    $('tabBtnLogin').setAttribute('aria-selected', String(!isReg));
    $('tabBtnRegister').classList.toggle('active', isReg);
    $('tabBtnRegister').setAttribute('aria-selected', String(isReg));
    $('panelLogin').classList.toggle('hidden', isReg);
    $('panelRegister').classList.toggle('hidden', !isReg);

    if (isReg) {
      if (!$('registerFormMount').innerHTML.trim()) {
        mountAlumniForm($('registerFormMount'), 'register', {}, null);
      }
      if (!privacyShownForRegister) {
        privacyShownForRegister = true;
        openPrivacyDialog();
      }
    }
  }

  $('tabBtnLogin').addEventListener('click', () => switchAuthTab('login'));
  $('tabBtnRegister').addEventListener('click', () => switchAuthTab('register'));
  $('btnSwitchToRegister').addEventListener('click', () => switchAuthTab('register'));

  $('btnToggleEdit').addEventListener('click', () => {
    const isCurrentlyEditing = !$('profileEditBody').classList.contains('hidden');
    showEditMode(!isCurrentlyEditing);
  });

  $('btnLogoutTop').addEventListener('click', () => {
    localStorage.removeItem(TOKEN_KEY);
    showToast('Anda telah keluar dari Portal Alumni.', 'ok');
    renderAuthScreen('login');
  });

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btnLoginSubmit');
    btn.disabled = true;
    btn.textContent = 'Memeriksa akun...';
    try {
      const res = await fetch(`${API_URL}?action=login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: $('loginUsername').value.trim(),
          password: $('loginPassword').value.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Login gagal.');
      }
      localStorage.setItem(TOKEN_KEY, json.data.token);
      showToast('Login berhasil! Selamat datang kembali.', 'ok');
      renderLoggedIn(json.data.alumni, true);
    } catch (err) {
      showToast(err.message || 'Gagal login.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Masuk ke Portal Alumni';
    }
  });

  // Boot: resume session if token exists, or check ?tab=register
  async function boot() {
    const params = new URLSearchParams(window.location.search);
    const initialTab = params.get('tab') === 'register' ? 'register' : 'login';
    const tok = localStorage.getItem(TOKEN_KEY);
    if (!tok) {
      renderAuthScreen(initialTab);
      return;
    }
    try {
      const res = await fetch(`${API_URL}?action=me`, {
        headers: { 'Authorization': 'Bearer ' + tok },
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data || !json.data.alumni) {
        localStorage.removeItem(TOKEN_KEY);
        renderAuthScreen(initialTab);
        return;
      }
      renderLoggedIn(json.data.alumni, true);
    } catch (_) {
      renderAuthScreen(initialTab);
    }
  }

  boot();
})();
</script>
</body>
</html>
