<?php
/**
 * The Alumni — Public Portal (Register, Email Verification, Login, Biodata & Akun)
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
$studi_jenjang_list = ALUMNI_STUDI_JENJANG_LIST;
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
  .brand-block { display: flex; align-items: center; gap: 14px; min-width: 0; }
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
    line-height: 1.55;
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-bottom: 18px;
  }
  .info-banner ul { margin: 4px 0 0; padding-left: 18px; }
  .info-banner li { margin-bottom: 4px; }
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
    margin-bottom: 18px;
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
  .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .span-2 { grid-column: 1 / -1; }
  .fg { display: flex; flex-direction: column; gap: 6px; }
  .fg label { font-size: 12.5px; font-weight: 700; color: #334155; }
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

  .otp-input {
    text-align: center;
    font-size: 26px !important;
    font-weight: 800 !important;
    letter-spacing: 10px;
    padding: 14px 16px !important;
  }

  /* Photo upload */
  .photo-upload-row { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
  .photo-preview {
    width: 82px; height: 82px;
    border-radius: 50%;
    border: 2.5px solid var(--brand-border);
    background: var(--brand-soft);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
    font-size: 26px; font-weight: 800; color: var(--brand-dark);
    flex-shrink: 0;
  }
  .photo-preview img { width: 100%; height: 100%; object-fit: cover; }

  /* Buttons */
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 11px 18px;
    border-radius: 11px;
    font-family: inherit;
    font-size: 13.5px;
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
    padding: 8px 13px;
    font-size: 12.5px;
  }
  .btn-ghost-light:hover { background: rgba(255,255,255,.24); }
  .btn-block { width: 100%; }

  .agree-box {
    display: flex; gap: 10px; align-items: flex-start;
    padding: 13px 14px;
    background: #F0FDFA;
    border: 1.5px solid var(--brand-border);
    border-radius: 12px;
    margin-bottom: 18px;
    cursor: pointer;
  }
  .agree-box input { width: 18px; height: 18px; accent-color: var(--brand); margin-top: 2px; flex-shrink: 0; }
  .agree-box span { font-size: 13px; color: var(--brand-deep); font-weight: 600; line-height: 1.45; }

  /* Profile Card */
  .profile-hero {
    display: flex; align-items: center; gap: 18px;
    padding: 24px;
    background: linear-gradient(135deg, #F0FDFA 0%, #FFFFFF 100%);
    border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }
  .profile-avatar {
    width: 86px; height: 86px;
    border-radius: 22px;
    background: linear-gradient(135deg, var(--brand) 0%, var(--brand-deep) 100%);
    color: #fff;
    display: flex; align-items: center; justify-content: center;
    font-size: 28px; font-weight: 800;
    overflow: hidden; flex-shrink: 0;
    box-shadow: 0 8px 20px -6px rgba(13, 148, 136, .45);
  }
  .profile-avatar img { width: 100%; height: 100%; object-fit: cover; }
  .profile-meta h2 { margin: 0; font-size: 20px; font-weight: 800; color: var(--text); }
  .badge-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
  .badge {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 4px 10px; border-radius: 999px;
    font-size: 12px; font-weight: 700;
    background: var(--brand-soft); color: var(--brand-deep); border: 1px solid var(--brand-border);
  }
  .badge-slate { background: #F1F5F9; color: #334155; border-color: #CBD5E1; }
  .badge-amber { background: #FEF3C7; color: #92400E; border-color: #FDE68A; }

  .prof-nav {
    display: flex; gap: 6px; padding: 10px 18px;
    background: #F8FAFC; border-bottom: 1px solid var(--border);
    flex-wrap: wrap;
  }
  .prof-nav-btn {
    border: 1px solid var(--border); background: #fff; color: var(--muted);
    padding: 8px 14px; border-radius: 10px;
    font-family: inherit; font-size: 13px; font-weight: 700;
    cursor: pointer; transition: all .15s;
  }
  .prof-nav-btn.active { background: var(--brand); color: #fff; border-color: var(--brand); }

  .detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .detail-item {
    background: #F8FAFC; border: 1px solid var(--border);
    border-radius: 12px; padding: 12px 14px;
  }
  .detail-label { font-size: 11.5px; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; margin-bottom: 4px; }
  .detail-value { font-size: 14px; font-weight: 600; color: var(--text); word-break: break-word; }
  .detail-value a { color: var(--brand-dark); text-decoration: none; font-weight: 700; }
  .detail-value a:hover { text-decoration: underline; }

  /* Privacy Dialog Modal */
  .modal-backdrop {
    position: fixed; inset: 0;
    background: rgba(15, 23, 42, .62);
    backdrop-filter: blur(4px);
    display: none; align-items: center; justify-content: center;
    padding: 16px; z-index: 9999;
  }
  .modal-backdrop.open { display: flex; }
  .modal-box {
    background: #fff; border-radius: 20px; max-width: 440px; width: 100%;
    padding: 26px 24px 22px;
    box-shadow: 0 24px 48px -12px rgba(15, 23, 42, .35);
    text-align: center;
    animation: popIn .2s ease-out;
  }
  @keyframes popIn { from { opacity: 0; transform: scale(.94) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }
  .modal-icon {
    width: 58px; height: 58px; border-radius: 16px;
    background: var(--brand-soft); border: 1.5px solid var(--brand-border);
    color: var(--brand-dark); font-size: 28px;
    display: flex; align-items: center; justify-content: center; margin: 0 auto 14px;
  }
  .modal-title { font-size: 17px; font-weight: 800; margin: 0 0 10px; color: var(--text); }
  .modal-msg {
    font-size: 14px; line-height: 1.6; color: #334155;
    background: #F8FAFC; border: 1px solid var(--border);
    border-radius: 12px; padding: 14px 16px; margin: 0 0 18px; font-weight: 600;
  }

  .toast-wrap {
    position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
    z-index: 10000; display: flex; flex-direction: column; gap: 8px;
    width: min(92vw, 460px); pointer-events: none;
  }
  .toast {
    padding: 13px 16px; border-radius: 12px; font-size: 13.5px; font-weight: 700;
    color: #fff; box-shadow: 0 12px 28px -8px rgba(15, 23, 42, .35);
    pointer-events: auto; text-align: center;
  }
  .toast.ok { background: #0F766E; }
  .toast.err { background: #DC2626; }

  .hidden { display: none !important; }
  .footer-note { text-align: center; font-size: 12px; color: var(--muted); margin-top: 20px; }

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
    <div style="display:flex;align-items:center;gap:8px;">
      <a href="../../#/login" class="btn btn-ghost-light" id="btnAdminLogin" title="Khusus Admin / Operator Sekolah">🔐 Admin</a>
      <div id="headerActions" class="hidden">
        <button type="button" class="btn btn-ghost-light" id="btnLogoutTop">Keluar</button>
      </div>
    </div>
  </div>
</header>

<main class="main-wrap">
  <!-- AUTH VIEW (Register, Login & Email Verification) -->
  <section id="authCard" class="card">
    <div class="auth-tabs" role="tablist">
      <button type="button" class="auth-tab active" id="tabBtnRegister" role="tab" aria-selected="true">
        📝 Register Alumni
      </button>
      <button type="button" class="auth-tab" id="tabBtnLogin" role="tab" aria-selected="false">
        🔑 Login Alumni
      </button>
    </div>

    <!-- REGISTER PANEL -->
    <div id="panelRegister" class="card-pad">
      <div class="info-banner">
        <span style="font-size:18px;">ℹ️</span>
        <div>
          <strong>Informasi Akses The Alumni:</strong>
          <ul>
            <li>Alumni mulai tahun pelajaran <strong>2025/2026</strong> login dengan menggunakan <strong>NIS dan tanggal lahir</strong>.</li>
            <li>Alumni sebelum tahun pelajaran <strong>2025/2026</strong>, <strong>register terlebih dahulu</strong>, lalu login menggunakan <strong>username dan password yang dikirim melalui email aktif</strong>.</li>
          </ul>
          <div style="margin-top:6px;font-size:12px;">
            Sudah punya akun atau alumni mulai TP 2025/2026?
            <button type="button" id="btnSwitchToLogin" style="border:none;background:none;color:var(--brand-deep);font-weight:800;cursor:pointer;font-family:inherit;font-size:12px;padding:0;text-decoration:underline;">Masuk ke menu Login di sini</button>.
          </div>
        </div>
      </div>
      <div id="registerFormMount"></div>
    </div>

    <!-- LOGIN PANEL -->
    <div id="panelLogin" class="card-pad hidden">
      <div class="info-banner">
        <span style="font-size:18px;">ℹ️</span>
        <div>
          <strong>Informasi Login Alumni:</strong>
          <ul>
            <li>Alumni mulai tahun pelajaran <strong>2025/2026</strong> login awal dengan menggunakan <strong>NIS</strong> dan <strong>tanggal lahir (DDMMYYYY)</strong>, selanjutnya dapat mengganti username &amp; password melalui verifikasi email aktif.</li>
            <li>Alumni sebelum tahun pelajaran <strong>2025/2026</strong>, register terlebih dahulu lalu login menggunakan <strong>username dan password</strong> setelah konfirmasi &amp; verifikasi email aktif.</li>
          </ul>
        </div>
      </div>

      <form id="loginForm" autocomplete="on">
        <div class="fg" style="margin-bottom:14px;">
          <label for="loginUsername">Username / NIS / Email <span class="req">*</span></label>
          <input type="text" id="loginUsername" name="username" required placeholder="Masukkan Username atau NIS (mulai TP 2025/2026)">
        </div>
        <div class="fg" style="margin-bottom:18px;">
          <label for="loginPassword">Password / Tanggal Lahir <span class="req">*</span></label>
          <input type="password" id="loginPassword" name="password" required placeholder="Password Anda atau Tanggal Lahir format DDMMYYYY">
          <span class="hint">Untuk login awal alumni mulai TP 2025/2026: gunakan tanggal lahir format <strong>DDMMYYYY</strong> (misal 17 Agustus 2008 &rarr; <code>17082008</code>).</span>
        </div>
        <button type="submit" class="btn btn-primary btn-block" id="btnLoginSubmit">
          Masuk ke Portal Alumni
        </button>
      </form>

      <div style="text-align:center; margin-top:14px;">
        <button type="button" id="btnOpenForgot" style="border:none; background:none; color:var(--brand-dark); font-weight:700; cursor:pointer; font-family:inherit; font-size:13px; padding:4px 8px; text-decoration:underline;">
          🔑 Lupa Password? Reset Password via Email
        </button>
      </div>

      <div style="text-align:center; margin-top:14px; padding-top:16px; border-top:1px solid var(--border); font-size:13px; color:var(--muted);">
        Alumni sebelum TP 2025/2026 &amp; belum punya akun?
        <button type="button" id="btnSwitchToRegister" style="border:none; background:none; color:var(--brand-dark); font-weight:800; cursor:pointer; font-family:inherit; font-size:13px; padding:2px 4px; text-decoration:underline;">
          Register Alumni di sini
        </button>
      </div>
    </div>

    <!-- FORGOT / RESET PASSWORD PANEL -->
    <div id="panelForgot" class="card-pad hidden">
      <div style="max-width:460px;margin:0 auto;">
        <div style="text-align:center;margin-bottom:16px;">
          <div class="modal-icon" style="margin-bottom:10px;">🔑</div>
          <h2 style="margin:0 0 6px;font-size:19px;font-weight:800;">Reset Password via Email</h2>
          <p style="margin:0;font-size:13.5px;color:#475569;line-height:1.55;">
            Masukkan <strong>Email aktif</strong>, <strong>Username</strong>, atau <strong>NIS</strong> Anda. Password baru akan langsung dikirimkan ke email yang terdaftar pada akun Anda.
          </p>
        </div>
        <div id="forgotResultBox" class="info-banner hidden"></div>
        <form id="forgotForm">
          <div class="fg" style="margin-bottom:16px;">
            <label for="forgotIdentifier">Email Aktif / Username / NIS <span class="req">*</span></label>
            <input type="text" id="forgotIdentifier" required placeholder="Contoh: nama@gmail.com atau username Anda">
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btnForgotSubmit">
            📧 Kirim Password Baru ke Email
          </button>
        </form>
        <div style="text-align:center;margin-top:16px;">
          <button type="button" class="btn btn-outline" id="btnBackFromForgot">← Kembali ke Login</button>
        </div>
      </div>
    </div>

    <!-- EMAIL VERIFICATION PANEL (shown right after Register or unverified login) -->
    <div id="panelVerify" class="card-pad hidden">
      <div style="text-align:center;max-width:460px;margin:0 auto;">
        <div class="modal-icon" style="margin-bottom:12px;">📧</div>
        <h2 style="margin:0 0 8px;font-size:19px;font-weight:800;">Konfirmasi &amp; Verifikasi Email</h2>
        <p id="verifyDesc" style="margin:0 0 18px;font-size:13.5px;color:#475569;line-height:1.55;">
          Kami telah mengirimkan kode verifikasi 6 digit beserta tautan konfirmasi ke email aktif Anda. Periksa kotak masuk (Inbox) atau folder Spam.
        </p>
        <div id="verifyMailWarn" class="warn-banner hidden" style="text-align:left;"></div>
        <form id="verifyForm">
          <div class="fg" style="margin-bottom:14px;text-align:left;">
            <label for="verifyEmail">Alamat Email Aktif</label>
            <input type="email" id="verifyEmail" required placeholder="nama@email.com">
          </div>
          <div class="fg" style="margin-bottom:18px;text-align:left;">
            <label for="verifyCode">Kode Verifikasi 6 Digit <span class="req">*</span></label>
            <input type="text" id="verifyCode" class="otp-input" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" required placeholder="000000">
          </div>
          <button type="submit" class="btn btn-primary btn-block" id="btnVerifySubmit">
            ✅ Verifikasi &amp; Aktifkan Akun
          </button>
        </form>
        <div style="display:flex;justify-content:center;gap:12px;margin-top:16px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline" id="btnResendVerify">🔄 Kirim Ulang Kode</button>
          <button type="button" class="btn btn-outline" id="btnBackFromVerify">← Kembali ke Login</button>
        </div>
      </div>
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
    </div>

    <div class="prof-nav">
      <button type="button" class="prof-nav-btn active" id="profNavView">👁️ Kartu Profil</button>
      <button type="button" class="prof-nav-btn" id="profNavEdit">✏️ Edit Biodata Alumni</button>
      <button type="button" class="prof-nav-btn" id="profNavAccount">🔐 Akun, Password &amp; Verifikasi Email</button>
    </div>

    <!-- Profile Summary Mode -->
    <div id="profileViewBody" class="card-pad">
      <div id="profileIncompleteBanner" class="warn-banner hidden">
        <span style="font-size:18px;">⚠️</span>
        <div>
          <strong>Lengkapi Profil &amp; Amankan Akun Anda!</strong><br>
          Data awal Anda disalin dari kelulusan sekolah. Silakan lengkapi biodata di tab <strong>Edit Biodata Alumni</strong>, lalu atur username, password pribadi, dan verifikasi email aktif di tab <strong>Akun, Password &amp; Verifikasi Email</strong>.
        </div>
      </div>
      <div class="detail-grid" id="profileDetailGrid"></div>
    </div>

    <!-- Profile Edit Mode -->
    <div id="profileEditBody" class="card-pad hidden">
      <div class="info-banner">
        <span style="font-size:18px;">📝</span>
        <div>
          <strong>Perbarui &amp; Lengkapi Data Alumni Anda</strong><br>
          <?= htmlspecialchars($privacy_notice) ?>.
        </div>
      </div>
      <div id="editFormMount"></div>
    </div>

    <!-- Account Credentials & Email Verification Mode -->
    <div id="profileAccountBody" class="card-pad hidden">
      <div class="info-banner">
        <span style="font-size:18px;">🔐</span>
        <div>
          <strong>Ganti Username, Password &amp; Verifikasi Email Aktif</strong><br>
          Username dan password dapat Anda atur sendiri kapan saja. Setiap perubahan username, password, atau email <strong>wajib dikonfirmasi melalui kode verifikasi 6 digit yang dikirim ke email aktif Anda</strong>.
        </div>
      </div>

      <div class="section-box">
        <h3 class="section-title">⚙️ Ajukan Perubahan Akun / Verifikasi Email</h3>
        <form id="accountChangeForm">
          <div class="grid-2">
            <div class="fg">
              <label>Username Login <span class="req">*</span></label>
              <input type="text" id="accUsername" required minlength="4" maxlength="40" placeholder="Minimal 4 karakter (huruf/angka/._-)">
            </div>
            <div class="fg">
              <label>Alamat Email Aktif <span class="req">*</span></label>
              <input type="email" id="accEmail" required placeholder="nama@email.com">
              <span class="hint">Kode konfirmasi 6 digit akan dikirim ke email ini.</span>
            </div>
            <div class="fg">
              <label>Password Baru</label>
              <input type="password" id="accNewPass" minlength="6" placeholder="Kosongkan jika tidak ingin ganti password">
            </div>
            <div class="fg">
              <label>Konfirmasi Password Baru</label>
              <input type="password" id="accConfirmPass" minlength="6" placeholder="Ulangi password baru">
            </div>
          </div>
          <div style="margin-top:16px;">
            <button type="submit" class="btn btn-primary" id="btnRequestAccChange">📧 Kirim Kode Konfirmasi ke Email</button>
          </div>
        </form>
      </div>

      <div id="accOtpBox" class="section-box hidden" style="border-color:var(--brand);background:var(--brand-soft);">
        <h3 class="section-title">✅ Masukkan Kode Konfirmasi dari Email</h3>
        <p id="accOtpInfo" style="margin:0 0 12px;font-size:13px;color:var(--brand-deep);"></p>
        <form id="accountConfirmForm" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;">
          <div class="fg" style="flex:1;min-width:180px;">
            <label>Kode Verifikasi 6 Digit</label>
            <input type="text" id="accOtpCode" class="otp-input" maxlength="6" inputmode="numeric" required placeholder="000000">
          </div>
          <button type="submit" class="btn btn-primary" id="btnConfirmAccChange">Konfirmasi &amp; Simpan Perubahan</button>
        </form>
      </div>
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
  const STUDI_JENJANG_LIST = <?= json_encode($studi_jenjang_list) ?>;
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
    }, 4200);
  }

  function openPrivacyDialog() { $('privacyModal').classList.add('open'); }
  function closePrivacyDialog() { $('privacyModal').classList.remove('open'); }
  $('btnPrivacyAck').addEventListener('click', closePrivacyDialog);
  $('privacyModal').addEventListener('click', (e) => { if (e.target === $('privacyModal')) closePrivacyDialog(); });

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

    const yearOpts = YEAR_OPTIONS.map((y) => `<option value="${y}" ${y === selYear ? 'selected' : ''}>${y}</option>`).join('');
    const jenjangOpts = `<option value="">-- Pilih Jenjang --</option>` + JENJANG_LIST.map((j) =>
      `<option value="${esc(j)}" ${d.pendidikan_jenjang === j ? 'selected' : ''}>${esc(j)}</option>`
    ).join('');
    const studiJenjangOpts = `<option value="">-- Pilih Jenjang Studi --</option>` + STUDI_JENJANG_LIST.map((j) =>
      `<option value="${esc(j)}" ${d.studi_jenjang === j ? 'selected' : ''}>${esc(j)}</option>`
    ).join('');
    const statusOpts = `<option value="">-- Pilih Status Pekerjaan --</option>` + STATUS_LIST.map((s) =>
      `<option value="${esc(s)}" ${d.status_pekerjaan === s ? 'selected' : ''}>${esc(s)}</option>`
    ).join('');
    const skalaOpts = `<option value="">-- Pilih Skala Bisnis --</option>` + SKALA_LIST.map((s) =>
      `<option value="${esc(s)}" ${d.usaha_skala === s ? 'selected' : ''}>${esc(s)}</option>`
    ).join('');

    const showBekerja = d.status_pekerjaan === 'Bekerja';
    const showWirausaha = d.status_pekerjaan === 'Wirausaha';
    const showStudi = d.status_pekerjaan === 'Melanjutkan Studi';

    const previewContent = d.foto_url
      ? `<img src="${esc(d.foto_url)}" alt="Foto Alumni">`
      : esc(initials(d.nama_lengkap || 'AL'));

    const accountRegisterSection = isRegister ? `
        <div class="section-box" style="border-color:var(--brand-border);background:var(--brand-soft);">
          <h3 class="section-title">🔐 Akun Login &amp; Email Aktif (Wajib Verifikasi Email)</h3>
          <div class="grid-2">
            <div class="fg span-2">
              <label>Alamat Email Pribadi Aktif <span class="req">*</span></label>
              <input type="email" name="email" required value="${esc(d.email || '')}" placeholder="nama@email.com">
              <span class="hint">Wajib aktif! Kode verifikasi 6 digit &amp; tautan aktivasi akun akan dikirim ke email ini.</span>
            </div>
            <div class="fg span-2">
              <label>Buat Username Login <span class="req">*</span></label>
              <input type="text" name="username" required minlength="4" maxlength="40" value="${esc(d.username || '')}" placeholder="Contoh: ahmad.fauzi2020 (min. 4 karakter)">
              <span class="hint">Hanya huruf, angka, titik (.), garis bawah (_), atau strip (-). Bisa diganti lagi nanti via verifikasi email.</span>
            </div>
            <div class="fg">
              <label>Buat Password <span class="req">*</span></label>
              <input type="password" name="password" required minlength="6" placeholder="Minimal 6 karakter">
            </div>
            <div class="fg">
              <label>Konfirmasi Password <span class="req">*</span></label>
              <input type="password" name="password_confirm" required minlength="6" placeholder="Ulangi password">
            </div>
          </div>
        </div>
    ` : '';

    return `
      <form id="alumniDataForm_${mode}" data-mode="${mode}" enctype="multipart/form-data">
        ${accountRegisterSection}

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
            </div>
          </div>
        </div>

        <div class="section-box">
          <h3 class="section-title">📱 Kontak, Domisili &amp; Media Sosial</h3>
          <div class="grid-2">
            <div class="fg ${isRegister ? 'span-2' : ''}">
              <label>Nomor WhatsApp / Telepon Aktif <span class="req">*</span></label>
              <input type="tel" name="no_wa" ${isRegister ? 'required' : ''} value="${esc(d.no_wa || '')}" placeholder="Contoh: 081234567890">
            </div>
            ${!isRegister ? `
            <div class="fg">
              <label>Alamat Email Pribadi</label>
              <input type="email" name="email" value="${esc(d.email || '')}" ${d.email_verified ? 'readonly style="background:#f1f5f9;"' : ''} placeholder="nama@email.com">
              <span class="hint">${d.email_verified ? 'Email terverifikasi. Untuk mengganti email/username/password, gunakan tab Akun & Password.' : 'Untuk verifikasi email aktif, buka tab Akun & Password.'}</span>
            </div>
            ` : ''}
            <div class="fg span-2">
              <label>Domisili Saat Ini</label>
              <input type="text" name="domisili" value="${esc(d.domisili || '')}" placeholder="Kota / Provinsi / Negara tempat tinggal saat ini">
            </div>
            <div class="fg">
              <label>Akun TikTok</label>
              <input type="text" name="tiktok_handle" value="${esc(d.tiktok_handle || '')}" placeholder="@username">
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
          <h3 class="section-title">💼 Status Pekerjaan / Karier / Studi Lanjut</h3>
          <div class="grid-2">
            <div class="fg span-2">
              <label>Status Saat Ini</label>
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

          <div class="js-group-studi ${showStudi ? '' : 'hidden'}" style="margin-top:14px; padding-top:14px; border-top:1px dashed var(--border);">
            <div class="grid-2">
              <div class="fg">
                <label>Jenjang Studi yang Ditempuh</label>
                <select name="studi_jenjang">${studiJenjangOpts}</select>
              </div>
              <div class="fg">
                <label>Tahun Masuk</label>
                <input type="text" name="studi_tahun_masuk" maxlength="10" value="${esc(d.studi_tahun_masuk || '')}" placeholder="Contoh: 2026">
              </div>
              <div class="fg span-2">
                <label>Nama Perguruan Tinggi / Kampus / Institusi</label>
                <input type="text" name="studi_kampus" value="${esc(d.studi_kampus || '')}" placeholder="Contoh: Universitas Airlangga / ITS / UNESA">
              </div>
              <div class="fg">
                <label>Program Studi / Jurusan</label>
                <input type="text" name="studi_jurusan" value="${esc(d.studi_jurusan || '')}" placeholder="Contoh: Teknik Informatika / Kedokteran">
              </div>
              <div class="fg">
                <label>Lokasi Kampus (Kota / Negara)</label>
                <input type="text" name="studi_lokasi" value="${esc(d.studi_lokasi || '')}" placeholder="Contoh: Surabaya / Malang / Jepang">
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
            💾 ${isRegister ? 'Daftar &amp; Kirim Kode Verifikasi Email' : 'Simpan Perubahan Biodata'}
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
    const grpStudi = form.querySelector('.js-group-studi');
    const photoInput = form.querySelector('.js-photo-input');
    const photoPreview = form.querySelector('.js-photo-preview');

    function syncStatusGroups() {
      const v = statusSel.value;
      grpBekerja.classList.toggle('hidden', v !== 'Bekerja');
      grpWirausaha.classList.toggle('hidden', v !== 'Wirausaha');
      grpStudi.classList.toggle('hidden', v !== 'Melanjutkan Studi');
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
      reader.onload = (ev) => { photoPreview.innerHTML = `<img src="${ev.target.result}" alt="Preview">`; };
      reader.readAsDataURL(f);
    });

    const cancelBtn = form.querySelector('.js-cancel-edit');
    if (cancelBtn && typeof onCancel === 'function') cancelBtn.addEventListener('click', onCancel);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (mode === 'register') {
        const pw = form.querySelector('input[name="password"]').value;
        const pwc = form.querySelector('input[name="password_confirm"]').value;
        if (pw !== pwc) {
          showToast('Konfirmasi password tidak cocok.', 'err');
          return;
        }
      }
      const submitBtn = form.querySelector('button[type="submit"]');
      const origText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.textContent = mode === 'register' ? 'Mendaftar & mengirim email verifikasi...' : 'Menyimpan data...';

      try {
        const fd = new FormData(form);
        const action = mode === 'register' ? 'register' : 'update_profile';
        const headers = {};
        if (mode !== 'register') {
          headers['Authorization'] = 'Bearer ' + (localStorage.getItem(TOKEN_KEY) || '');
        }
        const res = await fetch(`${API_URL}?action=${action}`, { method: 'POST', headers, body: fd });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Gagal menyimpan data alumni.');
        }

        if (mode === 'register' && json.data && json.data.requires_verification) {
          showToast(json.message || 'Silakan cek email Anda untuk verifikasi.', (json.data.mail_sent || json.data.fallback_code) ? 'ok' : 'err');
          showVerifyPanel(json.data.email || '', {
            mailError: json.data.mail_error || '',
            emailSent: !!json.data.email_sent,
            waSent: !!json.data.wa_sent,
            fallbackCode: json.data.fallback_code || '',
          });
          return;
        }

        if (json.data && json.data.token) localStorage.setItem(TOKEN_KEY, json.data.token);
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

  function showVerifyPanel(email, opts = {}) {
    if (typeof opts === 'string') opts = { mailError: opts };
    $('panelRegister').classList.add('hidden');
    $('panelLogin').classList.add('hidden');
    $('panelVerify').classList.remove('hidden');
    $('verifyEmail').value = email || '';
    $('verifyCode').value = '';

    const desc = $('verifyDesc');
    if (opts.emailSent && opts.waSent) {
      desc.innerHTML = `Kode verifikasi 6 digit telah dikirim ke <strong>Email (${esc(email)})</strong> dan <strong>WhatsApp</strong> Anda. Periksa Inbox / folder Spam atau chat WhatsApp.`;
    } else if (opts.waSent) {
      desc.innerHTML = `Kode verifikasi 6 digit telah dikirim ke <strong>WhatsApp</strong> Anda. Masukkan kode 6 digit di bawah ini untuk mengaktifkan akun.`;
    } else if (opts.emailSent) {
      desc.innerHTML = `Kode verifikasi 6 digit beserta tautan konfirmasi telah dikirim ke <strong>${esc(email)}</strong>. Periksa kotak masuk (Inbox) atau folder Spam.`;
    } else if (opts.fallbackCode) {
      desc.innerHTML = `Akun Anda sudah tersimpan. Karena server Email SMTP sekolah belum dikonfigurasi, silakan konfirmasi menggunakan kode sementara di bawah ini.`;
    } else {
      desc.innerHTML = `Masukkan alamat email aktif dan kode verifikasi 6 digit yang telah dikirimkan kepada Anda.`;
    }

    const warn = $('verifyMailWarn');
    if (opts.fallbackCode) {
      warn.innerHTML = `
        <span>🔑</span>
        <div style="width:100%;">
          <strong>Kode Verifikasi Sementara (SMTP belum aktif):</strong>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;background:#fff;border:1px dashed #d97706;border-radius:10px;padding:8px 12px;">
            <span style="font-size:22px;font-weight:900;letter-spacing:6px;color:#0f766e;">${esc(opts.fallbackCode)}</span>
            <button type="button" class="btn btn-outline" style="padding:6px 12px;font-size:12px;" onclick="document.getElementById('verifyCode').value='${esc(opts.fallbackCode)}';document.getElementById('verifyCode').focus();">Isi Kode</button>
          </div>
        </div>
      `;
      warn.classList.remove('hidden');
    } else if (opts.mailError) {
      warn.innerHTML = `<span>⚠️</span><div><strong>Info Pengiriman Email:</strong> ${esc(opts.mailError)}</div>`;
      warn.classList.remove('hidden');
    } else {
      warn.classList.add('hidden');
    }
    setTimeout(() => $('verifyCode').focus(), 200);
  }

  function renderProfileDetails(a) {
    const avatar = $('profAvatar');
    if (a.foto_url) avatar.innerHTML = `<img src="${esc(a.foto_url)}" alt="${esc(a.nama_lengkap)}">`;
    else avatar.textContent = initials(a.nama_lengkap);

    $('profName').textContent = a.nama_lengkap || '-';

    const badges = [
      `<span class="badge">🎓 Angkatan ${esc(a.tahun_lulus || '-')}</span>`,
      a.nis ? `<span class="badge badge-slate">NIS: ${esc(a.nis)}</span>` : '',
      a.status_pekerjaan ? `<span class="badge badge-slate">💼 ${esc(a.status_pekerjaan)}</span>` : '',
      a.email_verified ? `<span class="badge">✅ Email Terverifikasi</span>` : `<span class="badge badge-amber">⏳ Email Belum Verifikasi</span>`,
    ].filter(Boolean);
    $('profBadges').innerHTML = badges.join('');

    $('profileIncompleteBanner').classList.toggle('hidden', !!(a.profile_completed && a.email_verified));

    const ttl = [a.tempat_lahir, formatDateId(a.tanggal_lahir)].filter((x) => x && x !== '-').join(', ') || '-';
    const ttHandle = (a.tiktok_handle || '').replace(/^@+/, '');
    const tiktok = ttHandle
      ? `<a href="${/^https?:\/\//i.test(a.tiktok_handle) ? esc(a.tiktok_handle) : 'https://www.tiktok.com/@' + encodeURIComponent(ttHandle)}" target="_blank" rel="noopener">@${esc(ttHandle)}</a>`
      : '-';
    const igHandle = (a.instagram_handle || '').replace(/^@+/, '');
    const instagram = igHandle
      ? `<a href="https://instagram.com/${encodeURIComponent(igHandle)}" target="_blank" rel="noopener">@${esc(igHandle)}</a>`
      : '-';

    const items = [
      { label: 'Username Login', value: esc(a.username || '-') },
      { label: 'Jenis Kelamin', value: a.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki' },
      { label: 'Tempat & Tanggal Lahir', value: esc(ttl) },
      { label: 'Nomor WhatsApp / Telepon', value: esc(a.no_wa || '-') },
      { label: 'Email Pribadi', value: esc(a.email || '-') + (a.email_verified ? ' <span style="color:#0f766e;font-size:11px;">(Terverifikasi)</span>' : '') },
      { label: 'Domisili Saat Ini', value: esc(a.domisili || '-') },
      { label: 'TikTok', value: tiktok },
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
    } else if (a.status_pekerjaan === 'Melanjutkan Studi') {
      items.push(
        { label: 'Jenjang Studi', value: esc(a.studi_jenjang || '-') },
        { label: 'Perguruan Tinggi / Kampus', value: esc(a.studi_kampus || '-') },
        { label: 'Program Studi / Jurusan', value: esc(a.studi_jurusan || '-') },
        { label: 'Tahun Masuk & Lokasi Kampus', value: esc([a.studi_tahun_masuk ? `Masuk ${a.studi_tahun_masuk}` : '', a.studi_lokasi].filter(Boolean).join(' • ') || '-') }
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

  function switchProfileSubTab(tab) {
    $('profileViewBody').classList.toggle('hidden', tab !== 'view');
    $('profileEditBody').classList.toggle('hidden', tab !== 'edit');
    $('profileAccountBody').classList.toggle('hidden', tab !== 'account');
    $('profNavView').classList.toggle('active', tab === 'view');
    $('profNavEdit').classList.toggle('active', tab === 'edit');
    $('profNavAccount').classList.toggle('active', tab === 'account');

    if (tab === 'edit' && currentAlumni) {
      mountAlumniForm($('editFormMount'), 'edit', currentAlumni, () => switchProfileSubTab('view'));
    }
    if (tab === 'account' && currentAlumni) {
      $('accUsername').value = currentAlumni.username || '';
      $('accEmail').value = currentAlumni.pending_account_email || currentAlumni.email || '';
      $('accNewPass').value = '';
      $('accConfirmPass').value = '';
      if (currentAlumni.has_pending_account_change) {
        $('accOtpBox').classList.remove('hidden');
        $('accOtpInfo').textContent = `Ada pengajuan perubahan yang menunggu konfirmasi. Masukkan kode 6 digit yang dikirim ke ${currentAlumni.pending_account_email || currentAlumni.email || 'email Anda'}.`;
      } else {
        $('accOtpBox').classList.add('hidden');
      }
    }
  }

  function renderLoggedIn(alumni, autoOpenIncomplete) {
    currentAlumni = alumni;
    $('authCard').classList.add('hidden');
    $('profileCard').classList.remove('hidden');
    $('headerActions').classList.remove('hidden');
    if ($('btnAdminLogin')) $('btnAdminLogin').classList.add('hidden');
    renderProfileDetails(alumni);

    if (autoOpenIncomplete && !alumni.profile_completed) {
      switchProfileSubTab('edit');
      if (!privacyShownForFirstEdit) {
        privacyShownForFirstEdit = true;
        openPrivacyDialog();
      }
    } else {
      switchProfileSubTab('view');
    }
  }

  function renderAuthScreen(tab = 'register') {
    currentAlumni = null;
    $('profileCard').classList.add('hidden');
    $('headerActions').classList.add('hidden');
    if ($('btnAdminLogin')) $('btnAdminLogin').classList.remove('hidden');
    $('authCard').classList.remove('hidden');
    switchAuthTab(tab);
  }

  function switchAuthTab(tab) {
    const isReg = tab === 'register';
    $('panelVerify').classList.add('hidden');
    if ($('panelForgot')) $('panelForgot').classList.add('hidden');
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
  if ($('btnSwitchToLogin')) $('btnSwitchToLogin').addEventListener('click', () => switchAuthTab('login'));
  $('btnBackFromVerify').addEventListener('click', () => switchAuthTab('login'));

  if ($('btnOpenForgot')) {
    $('btnOpenForgot').addEventListener('click', () => {
      $('panelRegister').classList.add('hidden');
      $('panelLogin').classList.add('hidden');
      $('panelVerify').classList.add('hidden');
      $('panelForgot').classList.remove('hidden');
      $('forgotResultBox').classList.add('hidden');
      const curUser = $('loginUsername').value.trim();
      if (curUser && !$('forgotIdentifier').value.trim()) $('forgotIdentifier').value = curUser;
      setTimeout(() => $('forgotIdentifier').focus(), 150);
    });
  }
  if ($('btnBackFromForgot')) {
    $('btnBackFromForgot').addEventListener('click', () => switchAuthTab('login'));
  }
  if ($('forgotForm')) {
    $('forgotForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const identifier = $('forgotIdentifier').value.trim();
      if (!identifier) return;
      const btn = $('btnForgotSubmit');
      const box = $('forgotResultBox');
      btn.disabled = true;
      btn.textContent = 'Mengirim password baru ke email...';
      box.classList.add('hidden');
      try {
        const res = await fetch(`${API_URL}?action=forgot_password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.message || 'Gagal mereset password.');
        }
        showToast(json.message || 'Password baru terkirim ke email!', 'ok');
        box.className = 'info-banner';
        box.innerHTML = `<span style="font-size:18px;">✅</span><div><strong>Password Baru Terkirim!</strong><br>${esc(json.message || '')}</div>`;
        box.classList.remove('hidden');
        if (json.data && json.data.username) {
          $('loginUsername').value = json.data.username;
        }
      } catch (err) {
        showToast(err.message || 'Gagal mereset password.', 'err');
        box.className = 'warn-banner';
        box.innerHTML = `<span style="font-size:18px;">⚠️</span><div>${esc(err.message || 'Gagal mereset password.')}</div>`;
        box.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '📧 Kirim Password Baru ke Email';
      }
    });
  }

  $('profNavView').addEventListener('click', () => switchProfileSubTab('view'));
  $('profNavEdit').addEventListener('click', () => switchProfileSubTab('edit'));
  $('profNavAccount').addEventListener('click', () => switchProfileSubTab('account'));

  if ($('btnAdminLogin')) {
    $('btnAdminLogin').addEventListener('click', () => {
      try {
        sessionStorage.setItem('eportal_intended_module', 'modules/the-alumni/');
        sessionStorage.setItem('eportal_intended_slug', 'the-alumni');
      } catch (e) {}
    });
  }

  $('btnLogoutTop').addEventListener('click', () => {
    localStorage.removeItem(TOKEN_KEY);
    showToast('Anda telah keluar dari Portal Alumni.', 'ok');
    renderAuthScreen('login');
  });

  // Login submit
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
        if (json.data && json.data.needs_verification) {
          showToast(json.message || 'Email belum diverifikasi.', 'err');
          showVerifyPanel(json.data.email || '');
          return;
        }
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

  // Email OTP Verification Submit
  $('verifyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btnVerifySubmit');
    btn.disabled = true;
    btn.textContent = 'Memverifikasi...';
    try {
      const res = await fetch(`${API_URL}?action=verify_email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: $('verifyEmail').value.trim(),
          code: $('verifyCode').value.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Kode verifikasi salah.');
      if (json.data && json.data.token) localStorage.setItem(TOKEN_KEY, json.data.token);
      showToast(json.message || 'Email berhasil diverifikasi!', 'ok');
      renderLoggedIn(json.data.alumni, false);
    } catch (err) {
      showToast(err.message || 'Verifikasi gagal.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '✅ Verifikasi & Aktifkan Akun';
    }
  });

  // Resend Verification Code
  $('btnResendVerify').addEventListener('click', async () => {
    const email = $('verifyEmail').value.trim();
    if (!email) { showToast('Isi alamat email terlebih dahulu.', 'err'); return; }
    const btn = $('btnResendVerify');
    btn.disabled = true;
    btn.textContent = 'Mengirim ulang...';
    try {
      const res = await fetch(`${API_URL}?action=resend_verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Gagal mengirim ulang kode.');
      showToast(json.message || 'Kode baru dikirim!', 'ok');
      if (json.data && json.data.fallback_code) {
        showVerifyPanel(email, { fallbackCode: json.data.fallback_code });
      } else {
        showVerifyPanel(email, { emailSent: !!(json.data && json.data.email_sent), waSent: !!(json.data && json.data.wa_sent) });
      }
    } catch (err) {
      showToast(err.message || 'Gagal mengirim ulang kode.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '🔄 Kirim Ulang Kode';
    }
  });

  // Request Account Change (Username / Password / Email -> sends OTP)
  $('accountChangeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPass = $('accNewPass').value;
    const confPass = $('accConfirmPass').value;
    if (newPass && newPass !== confPass) {
      showToast('Konfirmasi password baru tidak cocok.', 'err');
      return;
    }
    const btn = $('btnRequestAccChange');
    btn.disabled = true;
    btn.textContent = 'Mengirim kode ke email...';
    try {
      const res = await fetch(`${API_URL}?action=request_account_change`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + (localStorage.getItem(TOKEN_KEY) || ''),
        },
        body: JSON.stringify({
          username: $('accUsername').value.trim(),
          email: $('accEmail').value.trim(),
          new_password: newPass,
          confirm_password: confPass,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Gagal mengirim kode konfirmasi.');
      showToast(json.message || 'Kode konfirmasi terkirim!', 'ok');
      $('accOtpBox').classList.remove('hidden');
      if (json.data && json.data.fallback_code) {
        $('accOtpInfo').innerHTML = `Server Email SMTP belum aktif. Gunakan kode konfirmasi sementara: <strong style="font-size:16px;letter-spacing:4px;background:#fff;padding:2px 8px;border-radius:6px;border:1px dashed #0d9488;">${esc(json.data.fallback_code)}</strong>`;
      } else if (json.data && json.data.wa_sent && !json.data.email_sent) {
        $('accOtpInfo').textContent = `Kode 6 digit telah dikirim ke WhatsApp Anda. Masukkan kode tersebut di bawah ini untuk mengaktifkan perubahan.`;
      } else {
        $('accOtpInfo').textContent = `Kode 6 digit telah dikirim ke ${json.data?.pending_email || $('accEmail').value.trim()}${json.data?.wa_sent ? ' & WhatsApp Anda' : ''}. Masukkan kode tersebut di bawah ini untuk mengaktifkan perubahan.`;
      }
      $('accOtpCode').value = '';
      $('accOtpCode').focus();
    } catch (err) {
      showToast(err.message || 'Gagal mengajukan perubahan akun.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '📧 Kirim Kode Konfirmasi ke Email';
    }
  });

  // Confirm Account Change OTP
  $('accountConfirmForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('btnConfirmAccChange');
    btn.disabled = true;
    btn.textContent = 'Memverifikasi...';
    try {
      const res = await fetch(`${API_URL}?action=confirm_account_change`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + (localStorage.getItem(TOKEN_KEY) || ''),
        },
        body: JSON.stringify({ code: $('accOtpCode').value.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Kode verifikasi salah.');
      currentAlumni = json.data.alumni;
      showToast(json.message || 'Perubahan akun berhasil dikonfirmasi!', 'ok');
      $('accOtpBox').classList.add('hidden');
      renderLoggedIn(currentAlumni, false);
    } catch (err) {
      showToast(err.message || 'Verifikasi gagal.', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Konfirmasi & Simpan Perubahan';
    }
  });

  // Boot: handle ?verify=TOKEN first, else resume session, else default Register tab
  async function boot() {
    const params = new URLSearchParams(window.location.search);
    const verifyTok = params.get('verify');
    if (verifyTok) {
      try {
        const res = await fetch(`${API_URL}?action=verify_email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: verifyTok }),
        });
        const json = await res.json();
        if (res.ok && json.success && json.data && json.data.alumni) {
          if (json.data.token) localStorage.setItem(TOKEN_KEY, json.data.token);
          try { window.history.replaceState({}, '', window.location.pathname); } catch (e) {}
          showToast(json.message || 'Email berhasil diverifikasi!', 'ok');
          renderLoggedIn(json.data.alumni, false);
          return;
        }
        showToast(json.message || 'Tautan verifikasi tidak valid atau kedaluwarsa.', 'err');
      } catch (_) {
        showToast('Gagal memproses tautan verifikasi.', 'err');
      }
    }

    const initialTab = params.get('tab') === 'login' ? 'login' : 'register';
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
