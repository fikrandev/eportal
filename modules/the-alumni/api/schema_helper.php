<?php
/**
 * The Alumni — Database Schema, Auth & Shared Helpers
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/module_rbac.php';
require_once __DIR__ . '/mailer.php';

define('ALUMNI_PRIVACY_NOTICE', 'Data hanya digunakan untuk keperluan data sekolah dan tidak akan disebarluaskan ke pihak lainnya');
define('ALUMNI_JENJANG_LIST', ['SMA', 'DI', 'DII', 'DIII', 'DIV', 'S1', 'S2', 'S3']);
define('ALUMNI_STUDI_JENJANG_LIST', ['D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3', 'Profesi', 'Kursus / Vokasi']);
define('ALUMNI_STATUS_LIST', ['Bekerja', 'Wirausaha', 'Melanjutkan Studi', 'Ibu Rumah Tangga', 'Tidak Bekerja', 'Lainnya']);
define('ALUMNI_SKALA_LIST', ['UMKM', 'Nasional', 'Multinasional']);

function alumni_ensure_schema(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS alumni_profiles (
            id INT AUTO_INCREMENT PRIMARY KEY,
            source_student_id INT NULL DEFAULT NULL,
            source_type ENUM('portal_admin', 'register') NOT NULL DEFAULT 'register',
            tahun_lulus SMALLINT UNSIGNED NOT NULL,
            nis VARCHAR(50) NULL DEFAULT NULL,
            username VARCHAR(80) NOT NULL,
            password_plain VARCHAR(60) NULL DEFAULT NULL,
            password_hash VARCHAR(255) NULL DEFAULT NULL,
            nama_lengkap VARCHAR(180) NOT NULL,
            jenis_kelamin ENUM('L','P') NOT NULL DEFAULT 'L',
            tempat_lahir VARCHAR(100) NULL DEFAULT NULL,
            tanggal_lahir DATE NULL DEFAULT NULL,
            kelas_terakhir VARCHAR(60) NULL DEFAULT NULL,
            no_wa VARCHAR(40) NULL DEFAULT NULL,
            email VARCHAR(150) NULL DEFAULT NULL,
            domisili VARCHAR(255) NULL DEFAULT NULL,
            linkedin_url VARCHAR(255) NULL DEFAULT NULL,
            instagram_handle VARCHAR(120) NULL DEFAULT NULL,
            pendidikan_jenjang VARCHAR(20) NULL DEFAULT NULL,
            pendidikan_institusi VARCHAR(180) NULL DEFAULT NULL,
            pendidikan_tahun_lulus VARCHAR(10) NULL DEFAULT NULL,
            status_pekerjaan VARCHAR(40) NULL DEFAULT NULL,
            kerja_perusahaan VARCHAR(180) NULL DEFAULT NULL,
            kerja_industri VARCHAR(120) NULL DEFAULT NULL,
            kerja_jabatan VARCHAR(120) NULL DEFAULT NULL,
            kerja_lokasi VARCHAR(150) NULL DEFAULT NULL,
            kerja_tahun_mulai VARCHAR(10) NULL DEFAULT NULL,
            usaha_nama VARCHAR(180) NULL DEFAULT NULL,
            usaha_bidang VARCHAR(140) NULL DEFAULT NULL,
            usaha_skala VARCHAR(40) NULL DEFAULT NULL,
            foto_path VARCHAR(255) NULL DEFAULT NULL,
            privacy_agreed TINYINT(1) NOT NULL DEFAULT 0,
            profile_completed TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_alumni_username (username),
            KEY idx_alumni_nis (nis),
            KEY idx_alumni_source_student (source_student_id),
            KEY idx_alumni_tahun (tahun_lulus),
            KEY idx_alumni_status (status_pekerjaan),
            KEY idx_alumni_jenjang (pendidikan_jenjang)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Incremental safe column migrations for TikTok, Melanjutkan Studi & Email Verification
    $cols = [];
    try {
        foreach ($pdo->query("SHOW COLUMNS FROM alumni_profiles")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $cols[$c['Field']] = true;
        }
    } catch (Exception $e) {
        return;
    }

    $migrations = [
        'tiktok_handle'        => "ALTER TABLE alumni_profiles ADD COLUMN tiktok_handle VARCHAR(120) NULL DEFAULT NULL AFTER instagram_handle",
        'studi_jenjang'        => "ALTER TABLE alumni_profiles ADD COLUMN studi_jenjang VARCHAR(40) NULL DEFAULT NULL AFTER usaha_skala",
        'studi_kampus'         => "ALTER TABLE alumni_profiles ADD COLUMN studi_kampus VARCHAR(180) NULL DEFAULT NULL AFTER studi_jenjang",
        'studi_jurusan'        => "ALTER TABLE alumni_profiles ADD COLUMN studi_jurusan VARCHAR(150) NULL DEFAULT NULL AFTER studi_kampus",
        'studi_tahun_masuk'    => "ALTER TABLE alumni_profiles ADD COLUMN studi_tahun_masuk VARCHAR(10) NULL DEFAULT NULL AFTER studi_jurusan",
        'studi_lokasi'         => "ALTER TABLE alumni_profiles ADD COLUMN studi_lokasi VARCHAR(150) NULL DEFAULT NULL AFTER studi_tahun_masuk",
        'email_verified'       => "ALTER TABLE alumni_profiles ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0 AFTER privacy_agreed",
        'email_verify_code'    => "ALTER TABLE alumni_profiles ADD COLUMN email_verify_code VARCHAR(12) NULL DEFAULT NULL AFTER email_verified",
        'email_verify_token'   => "ALTER TABLE alumni_profiles ADD COLUMN email_verify_token VARCHAR(80) NULL DEFAULT NULL AFTER email_verify_code",
        'email_verify_expires' => "ALTER TABLE alumni_profiles ADD COLUMN email_verify_expires DATETIME NULL DEFAULT NULL AFTER email_verify_token",
        'pending_account_json' => "ALTER TABLE alumni_profiles ADD COLUMN pending_account_json TEXT NULL DEFAULT NULL AFTER email_verify_expires",
    ];
    foreach ($migrations as $colName => $sql) {
        if (empty($cols[$colName])) {
            try {
                $pdo->exec($sql);
            } catch (Exception $e) {
                // Ignore if already exists in race condition
            }
        }
    }
}

function alumni_normalize_gender($raw): string
{
    $v = strtoupper(trim((string)$raw));
    if ($v === 'P' || strpos($v, 'PEREMPUAN') !== false || strpos($v, 'WANITA') !== false || $v === 'F' || $v === 'FEMALE') {
        return 'P';
    }
    return 'L';
}

function alumni_normalize_date($raw): ?string
{
    $v = trim((string)$raw);
    if ($v === '') return null;
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) && strtotime($v) !== false) {
        return $v;
    }
    if (preg_match('/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/', $v, $m)) {
        $iso = "{$m[3]}-{$m[2]}-{$m[1]}";
        if (strtotime($iso) !== false) return $iso;
    }
    if (preg_match('/^(\d{2})(\d{2})(\d{4})$/', $v, $m)) {
        $iso = "{$m[3]}-{$m[2]}-{$m[1]}";
        if (strtotime($iso) !== false) return $iso;
    }
    return null;
}

function alumni_dob_to_password(?string $dobIso): string
{
    if (!$dobIso || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $dobIso, $m)) {
        return '';
    }
    return $m[3] . $m[2] . $m[1]; // DDMMYYYY (same convention as Portal Murid)
}

function alumni_year_options(): array
{
    $cur = (int)date('Y') + 1;
    $years = [];
    for ($y = $cur; $y >= 1980; $y--) {
        $years[] = $y;
    }
    return $years;
}

function alumni_token_secret(): string
{
    return app_secret('the_alumni_portal_v1');
}

function alumni_sign_token(array $payload, int $ttlSeconds = 604800): string
{
    $payload['exp'] = time() + $ttlSeconds;
    $data = rtrim(strtr(base64_encode(json_encode($payload)), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $data, alumni_token_secret());
    return $data . '.' . $sig;
}

function alumni_verify_token($token): ?array
{
    $token = trim((string)$token);
    if ($token === '' || strpos($token, '.') === false) return null;
    [$data, $sig] = explode('.', $token, 2);
    $expected = hash_hmac('sha256', $data, alumni_token_secret());
    if (!hash_equals($expected, $sig)) return null;
    $json = base64_decode(strtr($data, '-_', '+/'));
    if ($json === false) return null;
    $payload = json_decode($json, true);
    if (!is_array($payload) || empty($payload['exp']) || (int)$payload['exp'] < time()) {
        return null;
    }
    return $payload;
}

/**
 * RBAC access gate for The Alumni Admin module.
 */
function alumni_user_has_module_access(array $user, array $rbac): bool
{
    $roleLower = strtolower((string)($user['role'] ?? ''));
    if ($roleLower === 'superadmin' || !empty($rbac['is_superadmin'])) {
        return true;
    }

    $hasAnyViewMenu = false;
    foreach (($rbac['menus'] ?? []) as $m) {
        if (!empty($m['view'])) {
            $hasAnyViewMenu = true;
            break;
        }
    }
    if (!$hasAnyViewMenu) {
        return false;
    }

    $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);
    if ($uid > 0) {
        try {
            $st = db()->prepare("SELECT 1 FROM module_rbac_user_roles WHERE module_key = 'the-alumni' AND user_id = ? LIMIT 1");
            $st->execute([$uid]);
            if ($st->fetchColumn()) {
                return true;
            }
        } catch (Exception $e) {}
    }

    if ($roleLower !== 'guru') {
        if (portal_has_permission($user, 'module_the-alumni') || portal_has_permission($user, '*')) {
            return true;
        }
    }

    return false;
}

function alumni_resolve_portal_user($token): ?array
{
    $token = trim((string)$token);
    if ($token === '') return null;
    try {
        $stmt = db()->prepare("
            SELECT u.id AS user_id, u.username, u.nama_lengkap, u.role, u.avatar
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1
            LIMIT 1
        ");
        $stmt->execute([$token]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$user) return null;

        $perms = portal_get_user_permissions((int)$user['user_id']);
        if (strtolower((string)$user['role']) === 'superadmin') {
            $perms[] = '*';
        }
        $user['permissions'] = array_values(array_unique($perms));
        $rbac = module_rbac_resolve('the-alumni', $user);
        $user['rbac'] = $rbac;
        $user['has_access'] = alumni_user_has_module_access($user, $rbac);
        return $user;
    } catch (Exception $e) {
        return null;
    }
}

function alumni_auth_admin(): array
{
    $token = get_bearer_token(true);
    $user = alumni_resolve_portal_user($token);
    if (!$user) {
        json_response(401, false, 'Sesi tidak valid atau telah berakhir. Silakan login kembali.');
    }
    if (empty($user['has_access'])) {
        json_response(403, false, 'Akses ditolak. Anda belum memiliki izin untuk mengakses modul The Alumni.');
    }
    return $user;
}

function alumni_auth_member(PDO $pdo): array
{
    $token = get_bearer_token(true);
    $payload = alumni_verify_token($token);
    if (!$payload || ($payload['type'] ?? '') !== 'alumni' || empty($payload['id'])) {
        json_response(401, false, 'Sesi alumni tidak valid atau telah berakhir. Silakan login kembali.');
    }
    alumni_ensure_schema($pdo);
    $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
    $st->execute([(int)$payload['id']]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        json_response(401, false, 'Data alumni tidak ditemukan.');
    }
    return alumni_public_row($row);
}

function alumni_public_row(array $r): array
{
    $hasCustomPass = !empty($r['password_hash']);
    $pendingRaw = (string)($r['pending_account_json'] ?? '');
    $pendingDecoded = $pendingRaw !== '' ? json_decode($pendingRaw, true) : null;
    unset($r['password_hash'], $r['email_verify_code'], $r['email_verify_token'], $r['email_verify_expires'], $r['pending_account_json']);
    $r['id'] = (int)$r['id'];
    $r['source_student_id'] = !empty($r['source_student_id']) ? (int)$r['source_student_id'] : null;
    $r['tahun_lulus'] = (int)$r['tahun_lulus'];
    $r['privacy_agreed'] = (int)($r['privacy_agreed'] ?? 0) === 1;
    $r['email_verified'] = (int)($r['email_verified'] ?? 0) === 1;
    $r['profile_completed'] = (int)($r['profile_completed'] ?? 0) === 1;
    $r['has_custom_password'] = $hasCustomPass;
    $r['has_pending_account_change'] = is_array($pendingDecoded) && !empty($pendingDecoded);
    $r['pending_account_email'] = is_array($pendingDecoded) ? (string)($pendingDecoded['email'] ?? '') : '';
    if (empty($r['tiktok_handle']) && !empty($r['linkedin_url'])) {
        $r['tiktok_handle'] = $r['linkedin_url'];
    }
    $foto = trim((string)($r['foto_path'] ?? ''));
    $r['foto_url'] = $foto !== ''
        ? (preg_match('/^https?:\/\//i', $foto) ? $foto : BASE_URL . ltrim(str_replace('\\', '/', $foto), '/'))
        : '';
    return $r;
}

function alumni_handle_photo_upload(?array $file): array
{
    if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return ['uploaded' => false];
    }
    if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
        return ['uploaded' => false, 'error' => 'Gagal mengunggah foto alumni.'];
    }
    $maxBytes = 5 * 1024 * 1024;
    if (($file['size'] ?? 0) > $maxBytes) {
        return ['uploaded' => false, 'error' => 'Ukuran foto maksimal 5MB.'];
    }
    $ext = strtolower(pathinfo((string)($file['name'] ?? ''), PATHINFO_EXTENSION));
    $allowed = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
    if (!in_array($ext, $allowed, true)) {
        return ['uploaded' => false, 'error' => 'Format foto harus JPG, PNG, WEBP, atau GIF.'];
    }
    $res = handle_upload($file, 'alumni', $allowed);
    if (empty($res['success'])) {
        return ['uploaded' => false, 'error' => $res['message'] ?? 'Upload foto gagal.'];
    }
    return ['uploaded' => true, 'path' => $res['path']];
}

function alumni_generate_username(PDO $pdo, string $nis, string $email, string $noWa): string
{
    $base = trim($nis);
    if ($base === '' && $email !== '') {
        $base = strtolower(trim($email));
    }
    if ($base === '' && $noWa !== '') {
        $base = preg_replace('/[^0-9]+/', '', $noWa);
    }
    if ($base === '') {
        $base = 'ALM-' . date('Y') . '-' . strtoupper(bin2hex(random_bytes(3)));
    }
    $base = substr($base, 0, 72);
    $candidate = $base;
    $i = 1;
    $chk = $pdo->prepare("SELECT 1 FROM alumni_profiles WHERE username = ? LIMIT 1");
    while (true) {
        $chk->execute([$candidate]);
        if (!$chk->fetchColumn()) {
            return $candidate;
        }
        $i++;
        $candidate = substr($base, 0, 68) . '-' . $i;
    }
}

/**
 * Extract & sanitize alumni payload fields from POST/JSON input.
 */
function alumni_sanitize_payload(array $in): array
{
    $tahunLulus = (int)($in['tahun_lulus'] ?? date('Y'));
    if ($tahunLulus < 1950 || $tahunLulus > ((int)date('Y') + 5)) {
        $tahunLulus = (int)date('Y');
    }

    $jenjang = trim((string)($in['pendidikan_jenjang'] ?? ''));
    if ($jenjang !== '' && !in_array($jenjang, ALUMNI_JENJANG_LIST, true)) {
        $jenjang = strtoupper($jenjang);
    }

    $statusPekerjaan = trim((string)($in['status_pekerjaan'] ?? ''));
    $skala = trim((string)($in['usaha_skala'] ?? ''));

    return [
        'tahun_lulus' => $tahunLulus,
        'nis' => trim((string)($in['nis'] ?? '')),
        'nama_lengkap' => trim((string)($in['nama_lengkap'] ?? '')),
        'jenis_kelamin' => alumni_normalize_gender($in['jenis_kelamin'] ?? 'L'),
        'tempat_lahir' => trim((string)($in['tempat_lahir'] ?? '')),
        'tanggal_lahir' => alumni_normalize_date($in['tanggal_lahir'] ?? ''),
        'kelas_terakhir' => trim((string)($in['kelas_terakhir'] ?? '')),
        'no_wa' => trim((string)($in['no_wa'] ?? '')),
        'email' => trim((string)($in['email'] ?? '')),
        'domisili' => trim((string)($in['domisili'] ?? '')),
        'tiktok_handle' => trim((string)($in['tiktok_handle'] ?? ($in['linkedin_url'] ?? ''))),
        'linkedin_url' => trim((string)($in['tiktok_handle'] ?? ($in['linkedin_url'] ?? ''))),
        'instagram_handle' => trim((string)($in['instagram_handle'] ?? '')),
        'pendidikan_jenjang' => $jenjang,
        'pendidikan_institusi' => trim((string)($in['pendidikan_institusi'] ?? '')),
        'pendidikan_tahun_lulus' => trim((string)($in['pendidikan_tahun_lulus'] ?? '')),
        'status_pekerjaan' => $statusPekerjaan,
        'kerja_perusahaan' => ($statusPekerjaan === 'Bekerja') ? trim((string)($in['kerja_perusahaan'] ?? '')) : '',
        'kerja_industri' => ($statusPekerjaan === 'Bekerja') ? trim((string)($in['kerja_industri'] ?? '')) : '',
        'kerja_jabatan' => ($statusPekerjaan === 'Bekerja') ? trim((string)($in['kerja_jabatan'] ?? '')) : '',
        'kerja_lokasi' => ($statusPekerjaan === 'Bekerja') ? trim((string)($in['kerja_lokasi'] ?? '')) : '',
        'kerja_tahun_mulai' => ($statusPekerjaan === 'Bekerja') ? trim((string)($in['kerja_tahun_mulai'] ?? '')) : '',
        'usaha_nama' => ($statusPekerjaan === 'Wirausaha') ? trim((string)($in['usaha_nama'] ?? '')) : '',
        'usaha_bidang' => ($statusPekerjaan === 'Wirausaha') ? trim((string)($in['usaha_bidang'] ?? '')) : '',
        'usaha_skala' => ($statusPekerjaan === 'Wirausaha') ? $skala : '',
        'studi_jenjang' => ($statusPekerjaan === 'Melanjutkan Studi') ? trim((string)($in['studi_jenjang'] ?? '')) : '',
        'studi_kampus' => ($statusPekerjaan === 'Melanjutkan Studi') ? trim((string)($in['studi_kampus'] ?? '')) : '',
        'studi_jurusan' => ($statusPekerjaan === 'Melanjutkan Studi') ? trim((string)($in['studi_jurusan'] ?? '')) : '',
        'studi_tahun_masuk' => ($statusPekerjaan === 'Melanjutkan Studi') ? trim((string)($in['studi_tahun_masuk'] ?? '')) : '',
        'studi_lokasi' => ($statusPekerjaan === 'Melanjutkan Studi') ? trim((string)($in['studi_lokasi'] ?? '')) : '',
        'privacy_agreed' => !empty($in['privacy_agreed']) ? 1 : 0,
    ];
}
