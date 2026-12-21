<?php
/**
 * Siswa App — PWA Entry Point
 * Mobile PWA for students: Attendance, Leave Requests, and Guidance & Counseling (BK)
 */
require_once __DIR__ . '/../api/config.php';

$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_icon = get_setting('icon_sekolah', '');
$app_name = get_setting('app_name_siswa', 'Portal Murid ' . $school_name);
$app_icon = get_setting('app_icon_siswa', $school_icon);
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="description" content="<?php echo htmlspecialchars($app_name, ENT_QUOTES, 'UTF-8'); ?>">
    <meta name="theme-color" content="#1565C0">
    <meta name="format-detection" content="telephone=no">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="<?php echo htmlspecialchars($app_name, ENT_QUOTES, 'UTF-8'); ?>">

    <title><?php echo htmlspecialchars($app_name, ENT_QUOTES, 'UTF-8'); ?></title>

    <?php
    $siswaIconRel = $app_icon ? ltrim(str_replace('\\', '/', $app_icon), '/') : 'assets/icons/icon-192.png';
    $siswaIconHref = BASE_URL . $siswaIconRel . '?v=' . rawurlencode((string)asset_ver($siswaIconRel));
    ?>
    <link rel="icon" href="<?php echo htmlspecialchars($siswaIconHref, ENT_QUOTES, 'UTF-8'); ?>">
    <link rel="apple-touch-icon" href="<?php echo htmlspecialchars($siswaIconHref, ENT_QUOTES, 'UTF-8'); ?>">

    <link rel="manifest" href="manifest.php?v=<?php echo rawurlencode((string)get_setting('icon_version', '1')); ?>">

    <!-- Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap" rel="stylesheet">

    <!-- CSS -->
    <link rel="stylesheet" href="assets/css/siswa.css?v=<?php echo asset_ver('siswa/assets/css/siswa.css'); ?>">
    <script>
        window.APP_CONFIG = <?php echo json_encode([
            'baseUrl' => BASE_URL . 'siswa/',
            'rootUrl' => BASE_URL
        ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?>;
    </script>
    
    <!-- OneSignal Web Push -->
    <script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script>
    <script>
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      OneSignalDeferred.push(function(OneSignal) {
        let appId = <?php echo json_encode((string)get_setting('onesignal_app_id', ''), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT); ?>;
        if (appId) {
            OneSignal.init({
              appId: appId,
            });
        }
      });
    </script>
</head>
<body>
    <!-- Global Loading Screen -->
    <div id="globalLoader" class="app-loader">
        <div class="app-loader-content">
            <div class="app-loader-spinner"></div>
            <p class="app-loader-text">Portal Murid</p>
        </div>
    </div>

    <!-- ========== LOGIN PAGE ========== -->
    <div id="loginPage" class="login-page" style="display:none;">
        <div class="login-card">
            <div class="login-logo">
                <?php if($school_icon): ?>
                    <img src="<?php echo BASE_URL . ltrim(str_replace('\\', '/', htmlspecialchars($school_icon)), '/'); ?>" alt="Logo Sekolah" onerror="this.onerror=null;this.parentElement.innerHTML='<svg class=\'login-logo-fallback\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'currentColor\' stroke-width=\'1.8\'><path d=\'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z\'/><path d=\'M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z\'/></svg>'">
                <?php else: ?>
                    <svg class="login-logo-fallback" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>
                        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>
                    </svg>
                <?php endif; ?>
            </div>
            <h1 class="login-title">Portal Murid</h1>
            <p class="login-subtitle"><?php echo htmlspecialchars($school_name); ?></p>

            <form id="loginForm" autocomplete="off">
                <div class="login-form-group">
                    <label class="login-form-label" for="loginUsername">Nomor Induk Siswa (NIS)</label>
                    <div class="login-form-input-wrap">
                        <input type="text" class="login-form-input" id="loginUsername" placeholder="Masukkan NIS" required autocomplete="off">
                        <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                            <circle cx="12" cy="7" r="4"/>
                        </svg>
                    </div>
                </div>
                <div class="login-form-group">
                    <label class="login-form-label" for="loginPassword">Tanggal Lahir (DDMMYYYY)</label>
                    <div class="login-form-input-wrap">
                        <input type="password" inputmode="numeric" class="login-form-input" id="loginPassword" placeholder="Contoh: 12111998" required>
                        <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                            <line x1="16" y1="2" x2="16" y2="6"/>
                            <line x1="8" y1="2" x2="8" y2="6"/>
                            <line x1="3" y1="10" x2="21" y2="10"/>
                        </svg>
                    </div>
                </div>
                <button type="submit" class="login-btn" id="loginBtn">
                    <span class="btn-label">Masuk ke Portal</span>
                </button>
                <div class="login-error" id="loginError"></div>
            </form>
        </div>
        <div class="login-footer">
            &copy; <?php echo date('Y'); ?> E-Portal &bull; <?php echo htmlspecialchars($school_name); ?>
        </div>
    </div>

    <!-- ========== APP SHELL ========== -->
    <div id="appShell" class="app-shell" style="display:none;">
        <!-- Header -->
        <header class="app-header">
            <div class="app-header-left">
                <div class="app-header-avatar" id="headerAvatar">S</div>
                <div>
                    <div class="app-header-greeting" id="headerGreeting">Assalamualaikum 👋</div>
                    <div class="app-header-name" id="headerName">Siswa</div>
                </div>
            </div>
            <div class="app-header-right">
                <button class="app-header-btn" id="headerNotifBtnSiswa" onclick="App.toggleNotifPanel()" title="Notifikasi" style="position:relative; margin-right:5px;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                    </svg>
                    <span id="headerNotifBadgeSiswa" style="position:absolute; top:4px; right:4px; min-width:14px; height:14px; background:#ef4444; border-radius:8px; border:1.5px solid white; font-size:0.55rem; font-weight:800; display:none; align-items:center; justify-content:center; color:white; padding:0 2px;"></span>
                </button>
                <button class="app-header-btn" onclick="App.logout()" title="Keluar">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                        <polyline points="16 17 21 12 16 7"/>
                        <line x1="21" y1="12" x2="9" y2="12"/>
                    </svg>
                </button>
            </div>
        </header>

        <!-- Main Content -->
        <main class="app-content" id="appContent">
            <!-- Injected by SPA router -->
        </main>

        <!-- Notification Panel -->
        <div id="notifPanelSiswa" style="display:none; position:fixed; top:60px; right:15px; width:320px; max-width:calc(100vw - 30px); background:#fff; border-radius:16px; box-shadow:0 10px 25px rgba(0,0,0,0.15); z-index:1000; overflow:hidden; border:1px solid #e2e8f0;">
            <div style="display:flex; justify-content:space-between; align-items:center; padding:14px 16px; border-bottom:1px solid #f1f5f9; background:#f8fafc;">
                <h3 style="margin:0; font-size:0.95rem; font-weight:700; color:#1e293b;">Notifikasi Siswa</h3>
                <button onclick="App.clearNotifs()" style="background:none; border:none; font-size:0.75rem; color:#3b82f6; font-weight:600; cursor:pointer;">Tandai Dibaca</button>
            </div>
            <div id="siswaNotifPushBar" style="padding:10px 16px; border-bottom:1px solid #f1f5f9; background:#f8fafc;"></div>
            <div id="notifListSiswa" style="max-height:350px; overflow-y:auto; padding:0;">
                <!-- Notif items go here -->
            </div>
        </div>

        <!-- Bottom Navigation with iOS Safe Area -->
        <nav class="bottom-nav">
            <button class="bottom-nav-item active" data-page="dashboard" onclick="location.hash='#/dashboard'">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
                    <polyline points="9 22 9 12 15 12 15 22"/>
                </svg>
                <span>Beranda</span>
            </button>
            <button class="bottom-nav-item" data-page="izin" onclick="location.hash='#/izin'">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                    <line x1="16" y1="13" x2="8" y2="13"/>
                    <line x1="16" y1="17" x2="8" y2="17"/>
                    <polyline points="10 9 9 9 8 9"/>
                </svg>
                <span>Izin</span>
            </button>
            <button class="bottom-nav-item" data-page="kehadiran" onclick="location.hash='#/kehadiran'">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                    <line x1="16" y1="2" x2="16" y2="6"/>
                    <line x1="8" y1="2" x2="8" y2="6"/>
                    <line x1="3" y1="10" x2="21" y2="10"/>
                </svg>
                <span>Presensi</span>
            </button>
            <button class="bottom-nav-item" data-page="ekskur" onclick="location.hash='#/ekskur'">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
                <span>Ekskur</span>
            </button>
            <button class="bottom-nav-item" data-page="bk" onclick="location.hash='#/bk'">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
                <span>Buku BK</span>
            </button>
        </nav>
    </div>

    <!-- Modals & Toasts Container -->
    <div id="modalContainer"></div>
    <div id="toastContainer" class="toast-container"></div>

    <!-- Scripts -->
    <script src="<?php echo BASE_URL; ?>assets/js/core-utils.js?v=<?php echo asset_ver('assets/js/core-utils.js'); ?>"></script>
    <script src="<?php echo BASE_URL; ?>assets/js/push-client.js?v=<?php echo asset_ver('assets/js/push-client.js'); ?>"></script>
    <script src="assets/js/siswa.js?v=<?php echo asset_ver('siswa/assets/js/siswa.js'); ?>"></script>
    <script src="assets/js/siswa-karyaku-agenda.js?v=<?php echo asset_ver('siswa/assets/js/siswa-karyaku-agenda.js'); ?>"></script>

    <!-- Register PWA Service Worker -->
    <script>
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('./sw.js')
                    .then(reg => console.log('Siswa SW registered.', reg))
                    .catch(err => console.log('Siswa SW registration failed: ', err));
            });
        }
    </script>
</body>
</html>
