<?php
/**
 * E-Portal Settings API
 * School settings management (Superadmin only)
 */
require_once __DIR__ . '/config.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'get':
        getSettings();
        break;
    case 'update':
        updateSettings();
        break;
    case 'upload-icon':
        uploadSchoolIcon();
        break;
    case 'upload-kop-surat':
        uploadLetterhead();
        break;
    case 'upload-icon-siswa':
        uploadIconSiswa();
        break;
    case 'upload-icon-guru':
        uploadIconGuru();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Get all settings
 */
function getSettings()
{
    portal_require_permission('settings_manage');

    try {
        $defaults = [
            'nama_sekolah' => ['value' => 'E-Portal Sekolah', 'type' => 'text', 'keterangan' => 'Nama sekolah yang ditampilkan'],
            'icon_sekolah' => ['value' => '', 'type' => 'file', 'keterangan' => 'Path icon/logo sekolah'],
            'kepala_sekolah' => ['value' => get_setting('sarpras_kepala_sekolah', ''), 'type' => 'text', 'keterangan' => 'Nama kepala sekolah untuk surat'],
            'kop_surat' => ['value' => '', 'type' => 'file', 'keterangan' => 'Path kop surat global untuk semua modul'],
            'app_name_siswa' => ['value' => 'Portal Murid E-Portal', 'type' => 'text', 'keterangan' => 'Nama Aplikasi Portal Siswa'],
            'app_name_guru' => ['value' => 'Portal Guru E-Portal', 'type' => 'text', 'keterangan' => 'Nama Aplikasi Portal Guru'],
            'app_icon_siswa' => ['value' => '', 'type' => 'file', 'keterangan' => 'Icon/Logo Portal Siswa'],
            'app_icon_guru' => ['value' => '', 'type' => 'file', 'keterangan' => 'Icon/Logo Portal Guru'],
        ];

        $stmt = db()->query("SELECT * FROM settings ORDER BY id ASC");
        $settings = $stmt->fetchAll();

        // Convert to key-value format
        $result = $defaults;
        foreach ($settings as $s) {
            $result[$s['setting_key']] = [
                'value' => $s['setting_value'],
                'type' => $s['setting_type'],
                'keterangan' => $s['keterangan']
            ];
        }

        json_response(200, true, 'Settings berhasil dimuat.', $result);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Update settings
 */
function updateSettings()
{
    portal_require_permission('settings_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();

    if (empty($input)) {
        json_response(400, false, 'Data settings tidak valid.');
    }

    try {
        foreach ($input as $key => $value) {
            if (!in_array($key, ['nama_sekolah', 'kepala_sekolah', 'app_name_siswa', 'app_name_guru'], true)) {
                continue;
            }
            $ket = 'Pengaturan';
            if ($key === 'kepala_sekolah')
                $ket = 'Nama kepala sekolah untuk surat';
            if ($key === 'nama_sekolah')
                $ket = 'Nama sekolah yang ditampilkan';
            if ($key === 'app_name_siswa')
                $ket = 'Nama Aplikasi Portal Siswa';
            if ($key === 'app_name_guru')
                $ket = 'Nama Aplikasi Portal Guru';
            upsert_setting($key, sanitize($value), 'text', $ket);
        }

        json_response(200, true, 'Settings berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Upload global letterhead.
 */
function uploadLetterhead()
{
    portal_require_permission('settings_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    if (!isset($_FILES['kop_surat']) || $_FILES['kop_surat']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File kop surat harus diupload.');
    }

    $upload = handle_upload($_FILES['kop_surat'], 'letterheads/', ['jpg', 'jpeg', 'png', 'webp']);
    if (!$upload['success']) {
        json_response(400, false, $upload['message']);
    }

    if ($_FILES['kop_surat']['size'] > 900 * 1024) {
        compress_image($upload['full_path'], $upload['full_path'], 900);
    }

    $old = get_setting('kop_surat', '');
    if (!empty($old)) {
        safe_unlink_in_dir($old, 'uploads');
    }

    upsert_setting('kop_surat', $upload['path'], 'file', 'Path kop surat global untuk semua modul');

    json_response(200, true, 'Kop surat berhasil diperbarui.', [
        'path' => $upload['path']
    ]);
}

/**
 * Upload school icon
 */
function uploadSchoolIcon()
{
    portal_require_permission('settings_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    if (!isset($_FILES['icon']) || $_FILES['icon']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File icon harus diupload.');
    }

    $upload = handle_upload($_FILES['icon'], 'icons/', ['jpg', 'jpeg', 'png', 'webp']);
    if (!$upload['success']) {
        json_response(400, false, $upload['message']);
    }

    // Check size and compress if needed (> 500KB)
    if ($_FILES['icon']['size'] > 500 * 1024) {
        compress_image($upload['full_path'], $upload['full_path'], 500);
    }

    // Delete old icon if exists
    $oldIcon = get_setting('icon_sekolah', '');
    if (!empty($oldIcon)) {
        safe_unlink_in_dir($oldIcon, 'uploads');
    }

    // Update setting & icon cache-buster version
    $iconVer = (string) time();
    update_setting('icon_sekolah', $upload['path']);
    upsert_setting('icon_version', $iconVer, 'text', 'Versi cache-buster logo/icon portal');

    // Regenerate notification badge silhouette from updated school logo
    try {
        require_once __DIR__ . '/webpush_helper.php';
        webpush_get_or_create_badge_icon($upload['path']);
    } catch (Exception $e) {
    }

    json_response(200, true, 'Icon sekolah berhasil diperbarui.', [
        'path' => $upload['path'],
        'version' => $iconVer
    ]);
}

/**
 * Upload portal siswa icon
 */
function uploadIconSiswa()
{
    portal_require_permission('settings_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    if (!isset($_FILES['icon']) || $_FILES['icon']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File icon harus diupload.');
    }

    $upload = handle_upload($_FILES['icon'], 'icons/', ['jpg', 'jpeg', 'png', 'webp']);
    if (!$upload['success']) {
        json_response(400, false, $upload['message']);
    }

    if ($_FILES['icon']['size'] > 500 * 1024) {
        compress_image($upload['full_path'], $upload['full_path'], 500);
    }

    $oldIcon = get_setting('app_icon_siswa', '');
    if (!empty($oldIcon)) {
        safe_unlink_in_dir($oldIcon, 'uploads');
    }

    $iconVer = (string) time();
    upsert_setting('app_icon_siswa', $upload['path'], 'file', 'Icon/Logo Portal Siswa');
    upsert_setting('icon_version', $iconVer, 'text', 'Versi cache-buster logo/icon portal');

    json_response(200, true, 'Icon Portal Siswa berhasil diperbarui.', [
        'path' => $upload['path'],
        'version' => $iconVer
    ]);
}

/**
 * Upload portal guru icon
 */
function uploadIconGuru()
{
    portal_require_permission('settings_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    if (!isset($_FILES['icon']) || $_FILES['icon']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File icon harus diupload.');
    }

    $upload = handle_upload($_FILES['icon'], 'icons/', ['jpg', 'jpeg', 'png', 'webp']);
    if (!$upload['success']) {
        json_response(400, false, $upload['message']);
    }

    if ($_FILES['icon']['size'] > 500 * 1024) {
        compress_image($upload['full_path'], $upload['full_path'], 500);
    }

    $oldIcon = get_setting('app_icon_guru', '');
    if (!empty($oldIcon)) {
        safe_unlink_in_dir($oldIcon, 'uploads');
    }

    $iconVer = (string) time();
    upsert_setting('app_icon_guru', $upload['path'], 'file', 'Icon/Logo Portal Guru');
    upsert_setting('icon_version', $iconVer, 'text', 'Versi cache-buster logo/icon portal');

    json_response(200, true, 'Icon Portal Guru berhasil diperbarui.', [
        'path' => $upload['path'],
        'version' => $iconVer
    ]);
}
