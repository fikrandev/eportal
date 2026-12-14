<?php
/**
 * Presence Events (THE EVENTS) — Admin / SuperAdmin Module Entry Point
 */
require_once __DIR__ . '/../../api/config.php';
require_once __DIR__ . '/../../api/theme_helper.php';
require_once __DIR__ . '/../../api/module_rbac.php';
require_once __DIR__ . '/api/schema_helper.php';

pe_ensure_schema(db());

$token = isset($_GET['token']) ? trim((string)$_GET['token']) : '';
$user = pe_resolve_portal_user($token);

if (!$user) {
    echo '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Akses Ditolak - Presence Events</title></head><body style="display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:Inter,sans-serif;background:#F5F7FA;margin:0;"><div style="text-align:center;padding:40px;background:#fff;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,0.08);max-width:420px;"><h2 style="color:#EF4444;margin:0 0 10px;">Sesi Tidak Valid</h2><p style="color:#6B7280;margin:0 0 20px;">Token sesi tidak ditemukan atau telah berakhir. Silakan login melalui E-Portal.</p><a href="' . BASE_URL . '#/login" style="display:inline-block;padding:12px 24px;background:linear-gradient(135deg,#4F46E5,#6366F1);color:white;border-radius:12px;text-decoration:none;font-weight:600;">Login E-Portal</a></div></body></html>';
    exit;
}

if (empty($user['has_access'])) {
    http_response_code(403);
    echo '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Akses Ditolak - Presence Events</title></head><body style="display:flex;align-items:center;justify-content:center;min-height:100vh;font-family:Inter,sans-serif;background:#F5F7FA;margin:0;padding:16px;"><div style="text-align:center;padding:38px 32px;background:#fff;border-radius:18px;box-shadow:0 12px 32px rgba(15,23,42,0.08);max-width:440px;width:100%;"><div style="width:56px;height:56px;border-radius:16px;background:#FEE2E2;color:#DC2626;display:inline-flex;align-items:center;justify-content:center;font-size:26px;margin-bottom:14px;">🔒</div><h2 style="color:#0F172A;margin:0 0 10px;font-size:1.3rem;">Akses Ditolak</h2><p style="color:#64748B;margin:0 0 22px;font-size:0.92rem;line-height:1.55;">Akun Anda belum memiliki izin untuk mengakses modul <strong>Presence Events</strong>. Hubungi Superadmin untuk mendapatkan akses melalui menu <strong>Akses Modul</strong>.</p><a href="' . BASE_URL . '#/dashboard" style="display:inline-block;padding:11px 22px;background:linear-gradient(135deg,#4F46E5,#6366F1);color:white;border-radius:12px;text-decoration:none;font-weight:700;font-size:0.9rem;">← Kembali ke E-Portal</a></div></body></html>';
    exit;
}

$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_icon = get_setting('icon_sekolah', '');
$rbac = $user['rbac'] ?? module_rbac_resolve('presence-events', $user);
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Presence Events — THE EVENTS</title>

    <?php if ($school_icon): ?>
    <link rel="icon" href="<?php echo htmlspecialchars(BASE_URL . ltrim(str_replace('\\', '/', $school_icon), '/'), ENT_QUOTES, 'UTF-8'); ?>">
    <?php endif; ?>

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@500;600;700;800;900&display=swap" rel="stylesheet">

    <link rel="stylesheet" href="<?php echo BASE_URL; ?>assets/css/app.css?v=<?php echo asset_ver('assets/css/app.css'); ?>">
    <link rel="stylesheet" href="../e-sarpras/assets/css/sarpras.css?v=<?php echo asset_ver('modules/e-sarpras/assets/css/sarpras.css'); ?>">
    <link rel="stylesheet" href="assets/css/presence-events.css?v=<?php echo asset_ver('modules/presence-events/assets/css/presence-events.css'); ?>">

    <script>
        window.PE_CONFIG = <?php echo json_encode([
            'baseUrl' => BASE_URL,
            'moduleUrl' => BASE_URL . 'modules/presence-events/',
            'token' => $token,
            'user' => [
                'id' => (int)$user['user_id'],
                'username' => $user['username'],
                'nama_lengkap' => $user['nama_lengkap'],
                'role' => $user['role'],
                'avatar' => $user['avatar'] ?? '',
            ],
            'rbac' => $rbac,
            'school' => [
                'nama' => $school_name,
                'icon' => $school_icon,
            ]
        ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE); ?>;
    </script>
    <?php echo get_module_theme_css('presence-events', '#4F46E5'); ?>
</head>
<body>
    <div id="peApp" class="sarpras-app pe-app">
        <div class="sp-sidebar-overlay" id="sidebarOverlay"></div>
        <aside class="sp-sidebar" id="peSidebar">
            <div class="sp-sidebar-header">
                <div class="sp-sidebar-logo" style="background:linear-gradient(135deg,#4F46E5,#6366F1);color:#fff;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/></svg>
                </div>
                <div class="sp-sidebar-brand">
                    <h3>Presence Events</h3>
                    <span>THE EVENTS</span>
                </div>
            </div>
            <nav class="sp-sidebar-nav" id="sidebarNav"></nav>
            <div class="sp-sidebar-footer">
                <div class="sp-sidebar-user">
                    <div class="sp-user-avatar" id="sidebarAvatar"></div>
                    <div class="sp-user-info">
                        <div class="sp-user-name" id="sidebarUserName"></div>
                        <div class="sp-user-role" id="sidebarUserRole"></div>
                    </div>
                    <button type="button" class="sp-logout-btn" onclick="PresenceEvents.doLogout()" title="Logout">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    </button>
                </div>
            </div>
        </aside>

        <main class="sp-main">
            <header class="sp-topbar">
                <div class="sp-topbar-left">
                    <button class="sp-menu-toggle" id="menuToggle" type="button">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                    </button>
                    <div>
                        <h1 class="sp-page-title" id="pageTitle">Dashboard</h1>
                        <div class="sp-breadcrumb" id="pageSubtitle">THE EVENTS — Presensi Kehadiran Kegiatan Real-Time</div>
                    </div>
                </div>
                <div class="sp-topbar-right" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <a href="live.php" target="_blank" class="btn btn-sm" style="background:#0f172a;color:#fff;text-decoration:none;border-radius:10px;font-weight:700;">📺 Layar Live</a>
                    <a href="panitia.php" target="_blank" class="btn btn-sm btn-ghost" style="text-decoration:none;">📱 Portal Panitia</a>
                    <a href="peserta.php" target="_blank" class="btn btn-sm btn-ghost" style="text-decoration:none;">🎫 Portal Peserta</a>
                    <a href="<?php echo BASE_URL; ?>#/dashboard" class="btn btn-sm btn-ghost" style="text-decoration:none;">← Portal</a>
                </div>
            </header>

            <section class="sp-content" id="mainContent">
                <div class="pe-card"><div style="padding:36px;text-align:center;color:#64748b;">Memuat Presence Events...</div></div>
            </section>
        </main>
    </div>

    <div id="peModalRoot"></div>
    <div id="peToastRoot" class="pe-toast-root"></div>

    <script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
    <script src="<?php echo BASE_URL; ?>assets/js/core-utils.js?v=<?php echo asset_ver('assets/js/core-utils.js'); ?>"></script>
    <script src="<?php echo BASE_URL; ?>assets/js/modal.js?v=<?php echo asset_ver('assets/js/modal.js'); ?>"></script>
    <script src="<?php echo BASE_URL; ?>assets/js/module-rbac.js?v=<?php echo asset_ver('assets/js/module-rbac.js'); ?>"></script>
    <script src="<?php echo BASE_URL; ?>assets/vendor/xlsx.full.min.js"></script>
    <script src="<?php echo BASE_URL; ?>assets/vendor/qrcode.min.js"></script>
    <script src="<?php echo BASE_URL; ?>assets/vendor/html5-qrcode.min.js?v=<?php echo asset_ver('assets/vendor/html5-qrcode.min.js'); ?>"></script>
    <script>if(typeof Html5Qrcode==='undefined'){document.write('<script src="https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js"><\/script>');}</script>
    <script src="assets/js/presence-events.js?v=<?php echo asset_ver('modules/presence-events/assets/js/presence-events.js'); ?>"></script>
</body>
</html>
