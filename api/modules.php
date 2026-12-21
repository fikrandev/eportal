<?php
/**
 * E-Portal Modules API
 * CRUD operations for portal modules
 */
require_once __DIR__ . '/config.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        listModules();
        break;
    case 'list_all':
        listAllModules();
        break;
    case 'get':
        getModule();
        break;
    case 'create':
        createModule();
        break;
    case 'update':
        updateModule();
        break;
    case 'delete':
        deleteModule();
        break;
    case 'reorder':
        reorderModules();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Auto-register built-in Presence Events module if missing (idempotent).
 */
function ensurePresenceEventsModule()
{
    static $checked = false;
    if ($checked)
        return;
    $checked = true;
    try {
        $pdo = db();
        $chk = $pdo->prepare("SELECT id FROM modules WHERE slug = 'presence-events' LIMIT 1");
        $chk->execute();
        if (!$chk->fetch()) {
            $nextOrder = (int) $pdo->query("SELECT COALESCE(MAX(urutan), 0) + 1 FROM modules")->fetchColumn();
            $svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/></svg>';
            $ins = $pdo->prepare("INSERT INTO modules (nama_modul, slug, deskripsi, icon_svg, url_path, color, status, urutan) VALUES (?, ?, ?, ?, ?, ?, 1, ?)");
            $ins->execute([
                'Presence Events',
                'presence-events',
                'Presensi kehadiran kegiatan (event), QR undangan, pemindaian panitia & live monitor real-time',
                $svg,
                'modules/presence-events/',
                '#4F46E5',
                $nextOrder
            ]);
        }

        // Auto-register built-in The Alumni module if missing (idempotent)
        $chkAl = $pdo->prepare("SELECT id FROM modules WHERE slug = 'the-alumni' LIMIT 1");
        $chkAl->execute();
        if (!$chkAl->fetch()) {
            $nextOrderAl = (int) $pdo->query("SELECT COALESCE(MAX(urutan), 0) + 1 FROM modules")->fetchColumn();
            $svgAl = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>';
            $insAl = $pdo->prepare("INSERT INTO modules (nama_modul, slug, deskripsi, icon_svg, url_path, color, status, urutan) VALUES (?, ?, ?, ?, ?, ?, 1, ?)");
            $insAl->execute([
                'The Alumni',
                'the-alumni',
                'Database & portal tracer alumni sekolah, salin data kelulusan, register/login alumni & rekapitulasi',
                $svgAl,
                'modules/the-alumni/',
                '#0D9488',
                $nextOrderAl
            ]);
        }
    } catch (Exception $e) {
        // Ignore if modules table not yet initialized
    }
}

/**
 * Ensure modules.icon_image column exists safely (supports PNG/image module icons)
 */
function ensureModuleIconImageColumn(): bool
{
    static $checked = null;
    if ($checked !== null)
        return $checked;
    try {
        $stmt = db()->query("SHOW COLUMNS FROM `modules` LIKE 'icon_image'");
        if ($stmt && $stmt->fetch()) {
            $checked = true;
            return true;
        }
        db()->exec("ALTER TABLE `modules` ADD COLUMN `icon_image` VARCHAR(255) NULL DEFAULT NULL AFTER `icon_svg`");
        $checked = true;
        return true;
    } catch (Throwable $e) {
        $checked = false;
        return false;
    }
}

/**
 * List all active modules (for dashboard)
 */
function listModules()
{
    ensurePresenceEventsModule();
    ensureModuleIconImageColumn();
    try {
        $user = auth_get_optional_user();

        $stmt = db()->query("SELECT * FROM modules WHERE status = 1 ORDER BY urutan ASC, nama_modul ASC");
        $modules = $stmt->fetchAll();

        if ($user && ($user['role'] ?? '') !== 'superadmin') {
            $userPerms = $user['permissions'] ?? [];
            $uid = (int) ($user['user_id'] ?? 0);
            $roleLower = strtolower((string) ($user['role'] ?? ''));

            // Explicit restricted module access checks (Presence Events & The Alumni)
            $checkRestrictedAccess = function ($modSlug) use ($roleLower, $userPerms, $uid) {
                if ($roleLower !== 'guru' && (in_array('module_' . $modSlug, $userPerms, true) || in_array('*', $userPerms, true))) {
                    return true;
                }
                if ($uid > 0) {
                    try {
                        $stmtMod = db()->prepare("
                            SELECT 1
                            FROM module_rbac_user_roles ur
                            JOIN module_rbac_permissions mp ON mp.role_id = ur.role_id
                            WHERE ur.module_key = ?
                              AND ur.user_id = ?
                              AND (mp.can_view = 1 OR mp.can_edit = 1)
                            LIMIT 1
                        ");
                        $stmtMod->execute([$modSlug, $uid]);
                        return (bool) $stmtMod->fetchColumn();
                    } catch (Exception $e) {
                    }
                }
                return false;
            };
            $hasPresenceAccess = $checkRestrictedAccess('presence-events');
            $hasAlumniAccess = $checkRestrictedAccess('the-alumni');

            if (!in_array('*', $userPerms, true) && !empty($user['portal_role_id'])) {
                $hasXamAccess = false;
                try {
                    $stmtXa = db()->prepare("SELECT 1 FROM xam_teacher_access WHERE user_id = ? AND status = 1 LIMIT 1");
                    $stmtXa->execute([$uid]);
                    $hasXamAccess = (bool) $stmtXa->fetchColumn();
                } catch (Exception $e) {
                }

                $hasGradAccess = false;
                try {
                    $stmtGa = db()->prepare("SELECT 1 FROM grad_teacher_access WHERE user_id = ? AND status = 1 LIMIT 1");
                    $stmtGa->execute([$uid]);
                    $hasGradAccess = (bool) $stmtGa->fetchColumn();
                } catch (Exception $e) {
                }

                $filtered = [];
                foreach ($modules as $m) {
                    if ($m['slug'] === 'presence-events') {
                        if ($hasPresenceAccess)
                            $filtered[] = $m;
                        continue;
                    }
                    if ($m['slug'] === 'the-alumni') {
                        if ($hasAlumniAccess)
                            $filtered[] = $m;
                        continue;
                    }
                    if (
                        in_array('module_' . $m['slug'], $userPerms, true)
                        || ($m['slug'] === 'e-xam-card' && $hasXamAccess)
                        || ($m['slug'] === 'e-graduation' && $hasGradAccess)
                    ) {
                        $filtered[] = $m;
                    }
                }
                $modules = $filtered;
            } else {
                // Even without a custom portal_role_id (e.g., standard Guru), never expose restricted modules unless explicitly granted
                $modules = array_values(array_filter($modules, function ($m) use ($hasPresenceAccess, $hasAlumniAccess) {
                    if (($m['slug'] ?? '') === 'presence-events')
                        return $hasPresenceAccess;
                    if (($m['slug'] ?? '') === 'the-alumni')
                        return $hasAlumniAccess;
                    return true;
                }));
            }
        }

        json_response(200, true, 'Data modul berhasil dimuat.', $modules);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * List ALL modules including inactive ones (for Admin Panel)
 */
function listAllModules()
{
    portal_require_permission('modules_manage');
    ensurePresenceEventsModule();
    ensureModuleIconImageColumn();
    try {
        $stmt = db()->query("SELECT * FROM modules ORDER BY urutan ASC, nama_modul ASC");
        json_response(200, true, 'Data semua modul berhasil dimuat.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get single module
 */
function getModule()
{
    portal_require_permission('modules_manage');

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        json_response(400, false, 'ID modul tidak valid.');
    }

    try {
        $stmt = db()->prepare("SELECT * FROM modules WHERE id = ?");
        $stmt->execute([$id]);
        $module = $stmt->fetch();

        if (!$module) {
            json_response(404, false, 'Modul tidak ditemukan.');
        }

        json_response(200, true, 'Data modul.', $module);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Create new module
 */
function createModule()
{
    portal_require_permission('modules_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $hasIconImgCol = ensureModuleIconImageColumn();
    $input = $_POST ?: get_input();
    $nama = isset($input['nama_modul']) ? sanitize($input['nama_modul']) : '';
    $slug = isset($input['slug']) ? sanitize($input['slug']) : '';
    $deskripsi = isset($input['deskripsi']) ? sanitize($input['deskripsi']) : '';
    $iconSvg = isset($input['icon_svg']) ? sanitize_module_svg($input['icon_svg']) : '';
    $urlPath = isset($input['url_path']) ? sanitize($input['url_path']) : '';
    $color = isset($input['color']) ? sanitize($input['color']) : '#1565C0';

    $iconImagePath = null;
    if (isset($_FILES['icon_image']) && $_FILES['icon_image']['error'] === UPLOAD_ERR_OK) {
        $upload = handle_upload($_FILES['icon_image'], 'modules/', ['png', 'jpg', 'jpeg', 'webp']);
        if (!$upload['success']) {
            json_response(400, false, $upload['message']);
        }
        $iconImagePath = $upload['path'];
    }

    if (empty($nama) || empty($slug) || (empty($iconSvg) && empty($iconImagePath))) {
        json_response(400, false, 'Nama modul, slug, dan icon (SVG atau PNG) harus diisi.');
    }

    // Auto-slug if not provided
    if (empty($slug)) {
        $slug = strtolower(str_replace(' ', '-', $nama));
    }

    try {
        // Check duplicate slug
        $stmt = db()->prepare("SELECT id FROM modules WHERE slug = ?");
        $stmt->execute([$slug]);
        if ($stmt->fetch()) {
            json_response(400, false, 'Slug modul sudah digunakan.');
        }

        // Get max order
        $stmt = db()->query("SELECT COALESCE(MAX(urutan), 0) + 1 as next_order FROM modules");
        $nextOrder = $stmt->fetch()['next_order'];

        if ($hasIconImgCol) {
            $stmt = db()->prepare("
                INSERT INTO modules (nama_modul, slug, deskripsi, icon_svg, icon_image, url_path, color, urutan)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$nama, $slug, $deskripsi, $iconSvg, $iconImagePath, $urlPath, $color, $nextOrder]);
        } else {
            $stmt = db()->prepare("
                INSERT INTO modules (nama_modul, slug, deskripsi, icon_svg, url_path, color, urutan)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$nama, $slug, $deskripsi, $iconSvg, $urlPath, $color, $nextOrder]);
        }

        json_response(201, true, 'Modul berhasil ditambahkan.', [
            'id' => db()->lastInsertId(),
            'icon_image' => $iconImagePath
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Update module
 */
function updateModule()
{
    portal_require_permission('modules_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $hasIconImgCol = ensureModuleIconImageColumn();
    $input = $_POST ?: get_input();
    $id = isset($input['id']) ? (int) $input['id'] : 0;

    if ($id <= 0) {
        json_response(400, false, 'ID modul tidak valid.');
    }

    $nama = isset($input['nama_modul']) ? sanitize($input['nama_modul']) : '';
    $deskripsi = isset($input['deskripsi']) ? sanitize($input['deskripsi']) : '';
    $iconSvg = isset($input['icon_svg']) ? sanitize_module_svg($input['icon_svg']) : '';
    $urlPath = isset($input['url_path']) ? sanitize($input['url_path']) : '';
    $color = isset($input['color']) ? sanitize($input['color']) : '#1565C0';
    $status = isset($input['status']) ? (int) $input['status'] : 1;
    $removeIconImage = isset($input['remove_icon_image']) && (string) $input['remove_icon_image'] === '1';

    if (empty($nama)) {
        json_response(400, false, 'Nama modul harus diisi.');
    }

    try {
        $oldIconImg = '';
        if ($hasIconImgCol) {
            $stmtOld = db()->prepare("SELECT icon_image FROM modules WHERE id = ?");
            $stmtOld->execute([$id]);
            $oldIconImg = (string) ($stmtOld->fetchColumn() ?: '');
        }

        $newIconImg = null;
        if (isset($_FILES['icon_image']) && $_FILES['icon_image']['error'] === UPLOAD_ERR_OK) {
            $upload = handle_upload($_FILES['icon_image'], 'modules/', ['png', 'jpg', 'jpeg', 'webp']);
            if (!$upload['success']) {
                json_response(400, false, $upload['message']);
            }
            $newIconImg = $upload['path'];
            if ($oldIconImg !== '') {
                safe_unlink_in_dir($oldIconImg, 'uploads');
            }
        } elseif ($removeIconImage && $oldIconImg !== '') {
            safe_unlink_in_dir($oldIconImg, 'uploads');
        }

        if ($hasIconImgCol) {
            if ($newIconImg !== null) {
                $stmt = db()->prepare("
                    UPDATE modules SET nama_modul = ?, deskripsi = ?, icon_svg = ?, icon_image = ?, url_path = ?, color = ?, status = ?
                    WHERE id = ?
                ");
                $stmt->execute([$nama, $deskripsi, $iconSvg, $newIconImg, $urlPath, $color, $status, $id]);
            } elseif ($removeIconImage) {
                $stmt = db()->prepare("
                    UPDATE modules SET nama_modul = ?, deskripsi = ?, icon_svg = ?, icon_image = NULL, url_path = ?, color = ?, status = ?
                    WHERE id = ?
                ");
                $stmt->execute([$nama, $deskripsi, $iconSvg, $urlPath, $color, $status, $id]);
            } else {
                $stmt = db()->prepare("
                    UPDATE modules SET nama_modul = ?, deskripsi = ?, icon_svg = ?, url_path = ?, color = ?, status = ?
                    WHERE id = ?
                ");
                $stmt->execute([$nama, $deskripsi, $iconSvg, $urlPath, $color, $status, $id]);
            }
        } else {
            $stmt = db()->prepare("
                UPDATE modules SET nama_modul = ?, deskripsi = ?, icon_svg = ?, url_path = ?, color = ?, status = ?
                WHERE id = ?
            ");
            $stmt->execute([$nama, $deskripsi, $iconSvg, $urlPath, $color, $status, $id]);
        }

        json_response(200, true, 'Modul berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Delete module
 */
function deleteModule()
{
    portal_require_permission('modules_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = isset($input['id']) ? (int) $input['id'] : 0;

    if ($id <= 0) {
        json_response(400, false, 'ID modul tidak valid.');
    }

    try {
        $stmt = db()->prepare("DELETE FROM modules WHERE id = ?");
        $stmt->execute([$id]);

        json_response(200, true, 'Modul berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Reorder modules
 */
function reorderModules()
{
    portal_require_permission('modules_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $orders = isset($input['orders']) ? $input['orders'] : [];

    if (empty($orders)) {
        json_response(400, false, 'Data urutan tidak valid.');
    }

    try {
        $stmt = db()->prepare("UPDATE modules SET urutan = ? WHERE id = ?");
        foreach ($orders as $order) {
            $stmt->execute([(int) $order['urutan'], (int) $order['id']]);
        }

        json_response(200, true, 'Urutan modul berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function sanitize_module_svg($svg)
{
    $svg = (string) $svg;
    $svg = preg_replace('/<script\b[^>]*>.*?<\/script>/is', '', $svg);
    $svg = preg_replace('/\son\w+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $svg);
    $svg = preg_replace('/javascript\s*:/i', '', $svg);
    return trim($svg);
}
