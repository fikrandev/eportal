<?php
/**
 * E-Portal Users API
 * CRUD operations for user management (Superadmin only)
 */
if (!defined('USERS_LIB_ONLY')) {
    require_once __DIR__ . '/config.php';
    require_once __DIR__ . '/migration_helper.php';
}

function portal_users_sync_downstream(): void {
    try {
        $helperPath = __DIR__ . '/../modules/e-performance/api/scoring_helper.php';
        if (file_exists($helperPath)) {
            require_once $helperPath;
            if (function_exists('perfSyncAllDownstreamFromPortalMaster')) {
                perfSyncAllDownstreamFromPortalMaster(db());
            }
        }
    } catch (Throwable $e) {
        // Optional downstream sync should not block core user CRUD
    }
}

if (!defined('USERS_LIB_ONLY')) {
$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        listUsers();
        break;
    case 'get':
        getUser();
        break;
    case 'create':
        createUser();
        break;
    case 'update':
        updateUser();
        break;
    case 'delete':
        deleteUser();
        break;
    case 'update_kode_guru':
        updateKodeGuru();
        break;
    case 'delete-bulk':
        deleteBulkUsers();
        break;
    case 'reset-password':
        resetPassword();
        break;
    case 'stats':
        getStats();
        break;
    case 'update-superadmin-password':
        updateSuperadminPassword();
        break;
    case 'update-guru-password':
        updateGuruPassword();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}
}

/**
 * List users with pagination and search
 */
function listUsers() {
    portal_require_any_permission(['users_manage', 'gurus_manage']);

    $page = isset($_GET['page']) ? (int)$_GET['page'] : 1;
    $perPage = isset($_GET['per_page']) ? (int)$_GET['per_page'] : 10;
    $search = isset($_GET['search']) ? sanitize($_GET['search']) : '';
    $role = isset($_GET['role']) ? sanitize($_GET['role']) : '';
    $excludeGuru = isset($_GET['exclude_guru']) ? (int)$_GET['exclude_guru'] : 0;
    $kategoriPtkFilter = isset($_GET['kategori_ptk']) ? sanitize($_GET['kategori_ptk']) : '';

    try {
        mig_ensure_users_ptk_columns(db());
        $where = "WHERE 1=1";
        $params = [];

        if (!empty($search)) {
            $where .= " AND (username LIKE ? OR nama_lengkap LIKE ? OR nik LIKE ? OR email LIKE ? OR email_belajar LIKE ?)";
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
            $params[] = "%{$search}%";
        }

        if (!empty($role) && in_array($role, ['superadmin', 'user', 'guru'])) {
            $where .= " AND role = ?";
            $params[] = $role;
        } elseif ($excludeGuru === 1) {
            $where .= " AND role != 'guru'";
        }

        $query = "SELECT id, username, kode_guru, nama_lengkap, jenis_kelamin, nik, email, email_belajar, no_hp, tempat_lahir, tgl_lahir, tupoksi, kategori_ptk, jabatan, mapel, status_guru, ijazah_terakhir, tpg, tmt, role, avatar, status, last_login, created_at FROM users {$where} ORDER BY created_at DESC";
        if ($kategoriPtkFilter !== '' && $kategoriPtkFilter !== 'all') {
            $stmtAll = db()->prepare($query);
            $stmtAll->execute($params);
            $allRows = $stmtAll->fetchAll(PDO::FETCH_ASSOC);
            $filtered = [];
            foreach ($allRows as $row) {
                $resolved = ptk_classify_kategori($row['kategori_ptk'] ?? null, $row['tupoksi'] ?? '', $row['jabatan'] ?? '');
                $row['kategori_ptk_resolved'] = $resolved;
                if ($resolved === $kategoriPtkFilter) {
                    $filtered[] = $row;
                }
            }
            $total = count($filtered);
            $page = max(1, $page);
            $perPage = max(1, min(5000, $perPage));
            $offset = ($page - 1) * $perPage;
            $result = [
                'data' => array_slice($filtered, $offset, $perPage),
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
                'total_pages' => (int)ceil($total / $perPage)
            ];
        } else {
            $result = paginate($query, $params, $page, $perPage, 5000);
            if (!empty($result['data']) && is_array($result['data'])) {
                foreach ($result['data'] as &$row) {
                    $row['kategori_ptk_resolved'] = ptk_classify_kategori($row['kategori_ptk'] ?? null, $row['tupoksi'] ?? '', $row['jabatan'] ?? '');
                }
                unset($row);
            }
        }

        json_response(200, true, 'Data user berhasil dimuat.', $result);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Update kode guru
 */
function updateKodeGuru() {
    portal_require_any_permission(['gurus_manage', 'users_manage']);
    
    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $kode = isset($input['kode_guru']) ? sanitize($input['kode_guru']) : '';

    if ($id <= 0 || empty($kode)) {
        json_response(400, false, 'ID dan Kode Guru harus diisi.');
    }

    try {
        $stmt = db()->prepare("UPDATE users SET kode_guru = ? WHERE id = ? AND role = 'guru'");
        $stmt->execute([strtoupper($kode), $id]);
        portal_users_sync_downstream();
        json_response(200, true, 'Kode Guru berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get single user
 */
function getUser() {
    portal_require_any_permission(['users_manage', 'gurus_manage']);

    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if ($id <= 0) {
        json_response(400, false, 'ID user tidak valid.');
    }

    try {
        mig_ensure_users_ptk_columns(db());
        $stmt = db()->prepare("SELECT id, username, kode_guru, nama_lengkap, jenis_kelamin, nik, email, email_belajar, no_hp, tempat_lahir, tgl_lahir, tupoksi, kategori_ptk, jabatan, mapel, status_guru, ijazah_terakhir, tpg, tmt, role, avatar, status, last_login, created_at FROM users WHERE id = ?");
        $stmt->execute([$id]);
        $user = $stmt->fetch();

        if (!$user) {
            json_response(404, false, 'User tidak ditemukan.');
        }
        $user['kategori_ptk_resolved'] = ptk_classify_kategori($user['kategori_ptk'] ?? null, $user['tupoksi'] ?? '', $user['jabatan'] ?? '');

        json_response(200, true, 'Data user.', $user);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Create new user
 */
function createUser() {
    $actor = portal_require_any_permission(['users_manage', 'gurus_manage']);

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = $_POST ?: get_input();
    mig_ensure_users_ptk_columns(db());
    $username = isset($input['username']) ? sanitize($input['username']) : '';
    $password = isset($input['password']) ? $input['password'] : '';
    $namaLengkap = isset($input['nama_lengkap']) ? sanitize($input['nama_lengkap']) : '';
    $jenisKelamin = normalize_user_gender($input['jenis_kelamin'] ?? null);
    $nik = isset($input['nik']) ? sanitize($input['nik']) : '';
    $email = isset($input['email']) ? strtolower(sanitize($input['email'])) : '';
    $emailBelajar = isset($input['email_belajar']) ? strtolower(sanitize($input['email_belajar'])) : '';
    $no_hp = isset($input['no_hp']) ? sanitize($input['no_hp']) : '';
    $tempatLahir = isset($input['tempat_lahir']) ? sanitize($input['tempat_lahir']) : '';
    $tglLahir = normalize_user_date($input['tgl_lahir'] ?? null);
    $tupoksi = isset($input['tupoksi']) ? sanitize($input['tupoksi']) : '';
    $jabatan = isset($input['jabatan']) ? sanitize($input['jabatan']) : '';
    $kategoriPtk = normalize_user_kategori_ptk($input['kategori_ptk'] ?? null, $tupoksi, $jabatan);
    $mapel = isset($input['mapel']) ? sanitize($input['mapel']) : '';
    $statusGuru = isset($input['status_guru']) ? sanitize($input['status_guru']) : '';
    $ijazahTerakhir = normalize_user_ijazah($input['ijazah_terakhir'] ?? $input['pendidikan_terakhir'] ?? null);
    $tpg = normalize_tpg($input['sertifikasi'] ?? $input['tpg'] ?? 'Tidak');
    $tmt = normalize_user_date($input['tmt'] ?? null);
    $role = isset($input['role']) ? sanitize($input['role']) : 'user';

    if (!in_array($role, ['superadmin', 'user', 'guru'], true)) {
        $role = 'user';
    }
    if ($role === 'superadmin' && ($actor['role'] ?? '') !== 'superadmin') {
        json_response(403, false, 'Hanya Super Administrator yang dapat membuat akun Super Administrator.');
    }

    $kode_guru = null;
    // Auto-generate username/password for Guru
    if ($role === 'guru') {
        if (empty($username) && !empty($nik)) {
            $username = $nik;
        }
        if (empty($password)) {
            $password = '1234567';
        }
        
        // Auto-generate kode_guru dari nama
        $consonants = preg_replace('/[AEIOUaeiou\s]/', '', strtoupper(trim($namaLengkap)));
        $kode_guru = substr($consonants, 0, 4);
        if (empty($kode_guru)) $kode_guru = substr(strtoupper(trim($namaLengkap)), 0, 4);
    }

    if (empty($username) || empty($password) || empty($namaLengkap)) {
        json_response(400, false, 'Username, password, dan nama lengkap harus diisi.');
    }

    if (strlen($username) < 3) {
        json_response(400, false, 'Username minimal 3 karakter.');
    }

    if (strlen($password) < 5) {
        json_response(400, false, 'Password minimal 5 karakter.');
    }

    if (!empty($email) && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(400, false, 'Format email tidak valid.');
    }

    try {
        // Check duplicate
        $stmt = db()->prepare("SELECT id FROM users WHERE username = ?");
        $stmt->execute([$username]);
        if ($stmt->fetch()) {
            json_response(400, false, 'Username sudah digunakan.');
        }

        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);

        $avatarPath = null;
        if (isset($_FILES['avatar']) && $_FILES['avatar']['error'] === UPLOAD_ERR_OK) {
            $upload = handle_upload($_FILES['avatar'], 'avatars/', ['jpg', 'jpeg', 'png', 'webp']);
            if (!$upload['success']) {
                json_response(400, false, $upload['message']);
            }
            $avatarPath = $upload['path'];
        }

        $stmt = db()->prepare("
            INSERT INTO users (username, kode_guru, password, nama_lengkap, jenis_kelamin, nik, email, email_belajar, no_hp, tempat_lahir, tgl_lahir, tupoksi, kategori_ptk, jabatan, mapel, status_guru, ijazah_terakhir, tpg, tmt, role, avatar)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$username, $kode_guru, $hashedPassword, $namaLengkap, $jenisKelamin, $nik ?: null, $email ?: null, $emailBelajar ?: null, $no_hp ?: null, $tempatLahir, $tglLahir, $tupoksi, $kategoriPtk, $jabatan, $mapel, $statusGuru, $ijazahTerakhir, $tpg, $tmt, $role, $avatarPath]);
        $newId = db()->lastInsertId();
        if ($password === '1234567') {
            try {
                if (db()->query("SHOW COLUMNS FROM `users` LIKE 'must_change_password'")->fetch()) {
                    db()->prepare("UPDATE users SET must_change_password = 1 WHERE id = ?")->execute([$newId]);
                }
            } catch (Throwable $eMc) {}
        }
        if ($role === 'guru') {
            portal_users_sync_downstream();
        }

        json_response(201, true, 'User berhasil ditambahkan.', [
            'id' => $newId
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Update user
 */
function updateUser() {
    $actor = portal_require_any_permission(['users_manage', 'gurus_manage']);

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = $_POST ?: get_input();
    mig_ensure_users_ptk_columns(db());
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    
    if ($id <= 0) {
        json_response(400, false, 'ID user tidak valid.');
    }

    $stmtTarget = db()->prepare("SELECT role, avatar FROM users WHERE id = ?");
    $stmtTarget->execute([$id]);
    $targetUser = $stmtTarget->fetch(PDO::FETCH_ASSOC);
    if (!$targetUser) {
        json_response(404, false, 'User tidak ditemukan.');
    }

    $namaLengkap = isset($input['nama_lengkap']) ? sanitize($input['nama_lengkap']) : '';
    $jenisKelamin = normalize_user_gender($input['jenis_kelamin'] ?? null);
    $nik = isset($input['nik']) ? sanitize($input['nik']) : '';
    $email = isset($input['email']) ? strtolower(sanitize($input['email'])) : '';
    $emailBelajar = isset($input['email_belajar']) ? strtolower(sanitize($input['email_belajar'])) : '';
    $no_hp = isset($input['no_hp']) ? sanitize($input['no_hp']) : '';
    $tempatLahir = isset($input['tempat_lahir']) ? sanitize($input['tempat_lahir']) : '';
    $tglLahir = normalize_user_date($input['tgl_lahir'] ?? null);
    $tupoksi = isset($input['tupoksi']) ? sanitize($input['tupoksi']) : '';
    $jabatan = isset($input['jabatan']) ? sanitize($input['jabatan']) : '';
    $kategoriPtk = normalize_user_kategori_ptk($input['kategori_ptk'] ?? null, $tupoksi, $jabatan);
    $mapel = isset($input['mapel']) ? sanitize($input['mapel']) : '';
    $statusGuru = isset($input['status_guru']) ? sanitize($input['status_guru']) : '';
    $ijazahTerakhir = normalize_user_ijazah($input['ijazah_terakhir'] ?? $input['pendidikan_terakhir'] ?? null);
    $tpg = normalize_tpg($input['sertifikasi'] ?? $input['tpg'] ?? 'Tidak');
    $tmt = normalize_user_date($input['tmt'] ?? null);
    $role = isset($input['role']) ? sanitize($input['role']) : $targetUser['role'];
    $status = isset($input['status']) ? (int)$input['status'] : 1;

    if (!in_array($role, ['superadmin', 'user', 'guru'], true)) {
        json_response(400, false, 'Role tidak valid.');
    }
    if (($targetUser['role'] === 'superadmin' || $role === 'superadmin') && ($actor['role'] ?? '') !== 'superadmin') {
        json_response(403, false, 'Hanya Super Administrator yang dapat mengubah atau menetapkan role Super Administrator.');
    }

    if (empty($namaLengkap)) {
        json_response(400, false, 'Nama lengkap harus diisi.');
    }

    if (!empty($email) && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(400, false, 'Format email tidak valid.');
    }

    if (!empty($input['password'])) {
        if (strlen((string)$input['password']) < 5) {
            json_response(400, false, 'Password minimal 5 karakter.');
        }
        $hashedPassword = password_hash($input['password'], PASSWORD_DEFAULT);
    }

    try {
        $avatarPath = null;
        if (isset($_FILES['avatar']) && $_FILES['avatar']['error'] === UPLOAD_ERR_OK) {
            $upload = handle_upload($_FILES['avatar'], 'avatars/', ['jpg', 'jpeg', 'png', 'webp']);
            if (!$upload['success']) {
                json_response(400, false, $upload['message']);
            }
            $avatarPath = $upload['path'];
            
            if (!empty($targetUser['avatar'])) {
                safe_unlink_in_dir($targetUser['avatar'], 'uploads');
            }
        }

        if (!empty($input['password'])) {
            if ($avatarPath !== null) {
                $stmt = db()->prepare("
                    UPDATE users SET nama_lengkap = ?, jenis_kelamin = ?, nik = ?, email = ?, email_belajar = ?, no_hp = ?, tempat_lahir = ?, tgl_lahir = ?, tupoksi = ?, kategori_ptk = ?, jabatan = ?, mapel = ?, status_guru = ?, ijazah_terakhir = ?, tpg = ?, tmt = ?, role = ?, status = ?, password = ?, avatar = ?
                    WHERE id = ?
                ");
                $stmt->execute([$namaLengkap, $jenisKelamin, $nik ?: null, $email ?: null, $emailBelajar ?: null, $no_hp ?: null, $tempatLahir, $tglLahir, $tupoksi, $kategoriPtk, $jabatan, $mapel, $statusGuru, $ijazahTerakhir, $tpg, $tmt, $role, $status, $hashedPassword, $avatarPath, $id]);
            } else {
                $stmt = db()->prepare("
                    UPDATE users SET nama_lengkap = ?, jenis_kelamin = ?, nik = ?, email = ?, email_belajar = ?, no_hp = ?, tempat_lahir = ?, tgl_lahir = ?, tupoksi = ?, kategori_ptk = ?, jabatan = ?, mapel = ?, status_guru = ?, ijazah_terakhir = ?, tpg = ?, tmt = ?, role = ?, status = ?, password = ?
                    WHERE id = ?
                ");
                $stmt->execute([$namaLengkap, $jenisKelamin, $nik ?: null, $email ?: null, $emailBelajar ?: null, $no_hp ?: null, $tempatLahir, $tglLahir, $tupoksi, $kategoriPtk, $jabatan, $mapel, $statusGuru, $ijazahTerakhir, $tpg, $tmt, $role, $status, $hashedPassword, $id]);
            }
        } else {
            if ($avatarPath !== null) {
                $stmt = db()->prepare("
                    UPDATE users SET nama_lengkap = ?, jenis_kelamin = ?, nik = ?, email = ?, email_belajar = ?, no_hp = ?, tempat_lahir = ?, tgl_lahir = ?, tupoksi = ?, kategori_ptk = ?, jabatan = ?, mapel = ?, status_guru = ?, ijazah_terakhir = ?, tpg = ?, tmt = ?, role = ?, status = ?, avatar = ?
                    WHERE id = ?
                ");
                $stmt->execute([$namaLengkap, $jenisKelamin, $nik ?: null, $email ?: null, $emailBelajar ?: null, $no_hp ?: null, $tempatLahir, $tglLahir, $tupoksi, $kategoriPtk, $jabatan, $mapel, $statusGuru, $ijazahTerakhir, $tpg, $tmt, $role, $status, $avatarPath, $id]);
            } else {
                $stmt = db()->prepare("
                    UPDATE users SET nama_lengkap = ?, jenis_kelamin = ?, nik = ?, email = ?, email_belajar = ?, no_hp = ?, tempat_lahir = ?, tgl_lahir = ?, tupoksi = ?, kategori_ptk = ?, jabatan = ?, mapel = ?, status_guru = ?, ijazah_terakhir = ?, tpg = ?, tmt = ?, role = ?, status = ?
                    WHERE id = ?
                ");
                $stmt->execute([$namaLengkap, $jenisKelamin, $nik ?: null, $email ?: null, $emailBelajar ?: null, $no_hp ?: null, $tempatLahir, $tglLahir, $tupoksi, $kategoriPtk, $jabatan, $mapel, $statusGuru, $ijazahTerakhir, $tpg, $tmt, $role, $status, $id]);
            }
        }

        if ($role === 'guru' || ($targetUser['role'] ?? '') === 'guru') {
            portal_users_sync_downstream();
        }

        json_response(200, true, 'User berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function normalize_user_date($value) {
    if ($value === null || $value === '') return null;
    if (is_numeric($value)) {
        $serial = (float)$value;
        if ($serial > 20000 && $serial < 80000) {
            return gmdate('Y-m-d', (int)(($serial - 25569) * 86400));
        }
    }
    $value = trim((string)$value);
    $formats = ['Y-m-d', 'd/m/Y', 'd-m-Y', 'm/d/Y'];
    foreach ($formats as $format) {
        $date = DateTime::createFromFormat($format, $value);
        if ($date && $date->format($format) === $value) {
            return $date->format('Y-m-d');
        }
    }
    $time = strtotime($value);
    return $time ? date('Y-m-d', $time) : null;
}

function normalize_tpg($value) {
    $value = strtolower(trim((string)$value));
    return in_array($value, ['ya', 'y', 'yes', '1', 'true']) ? 'Ya' : 'Tidak';
}

function normalize_user_gender($value) {
    $v = strtoupper(trim((string)$value));
    if ($v === '') return null;
    if (in_array($v, ['L', 'LAKI-LAKI', 'LAKI', 'PRIA', 'M', 'MALE'], true) || strpos($v, 'LAKI') !== false) return 'L';
    if (in_array($v, ['P', 'PEREMPUAN', 'WANITA', 'W', 'F', 'FEMALE'], true) || strpos($v, 'PEREMPUAN') !== false || strpos($v, 'WANITA') !== false) return 'P';
    return null;
}

function normalize_user_kategori_ptk($value, $tupoksi = '', $jabatan = '') {
    $kat = ptk_classify_kategori($value !== null ? (string)$value : null, (string)$tupoksi, (string)$jabatan);
    return in_array($kat, ['Pendidik', 'Tenaga Kependidikan', 'Pembina Ekstrakurikuler'], true) ? $kat : null;
}

function normalize_user_ijazah($value) {
    $v = trim((string)$value);
    if ($v === '' || $v === '-') return null;
    $upper = strtoupper(str_replace([' ', '.', '-', '_'], '', $v));
    $map = [
        'SD' => 'SMP', 'SMP' => 'SMP', 'MTS' => 'SMP', 'SDSMP' => 'SMP', 'SD/SMP' => 'SMP',
        'SMA' => 'SMA', 'SMK' => 'SMA', 'MA' => 'SMA', 'SLTA' => 'SMA', 'SMA/SMK' => 'SMA', 'SMASMK' => 'SMA',
        'D1' => 'DI', 'DI' => 'DI',
        'D2' => 'DII', 'DII' => 'DII',
        'D3' => 'DIII', 'DIII' => 'DIII',
        'D4' => 'DIV', 'DIV' => 'DIV',
        'S1' => 'S1', 'D4/S1' => 'S1', 'S1/D4' => 'S1', 'D4S1' => 'S1', 'S1D4' => 'S1',
        'S2' => 'S2',
        'S3' => 'S3'
    ];
    return $map[$upper] ?? sanitize($v);
}

/**
 * Delete user
 */
function deleteUser() {
    $currentUser = portal_require_any_permission(['users_manage', 'gurus_manage']);

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;

    if ($id <= 0) {
        json_response(400, false, 'ID user tidak valid.');
    }

    // Prevent deleting self
    if ($currentUser['user_id'] == $id) {
        json_response(400, false, 'Tidak dapat menghapus akun sendiri.');
    }

    try {
        $stmtChk = db()->prepare("SELECT role, avatar FROM users WHERE id = ?");
        $stmtChk->execute([$id]);
        $target = $stmtChk->fetch(PDO::FETCH_ASSOC);
        if (!$target) {
            json_response(404, false, 'User tidak ditemukan.');
        }
        if ($target['role'] === 'superadmin' && ($currentUser['role'] ?? '') !== 'superadmin') {
            json_response(403, false, 'Hanya Super Administrator yang dapat menghapus akun Super Administrator.');
        }

        $stmt = db()->prepare("DELETE FROM users WHERE id = ?");
        $stmt->execute([$id]);
        if (!empty($target['avatar'])) {
            safe_unlink_in_dir($target['avatar'], 'uploads');
        }
        if (($target['role'] ?? '') === 'guru') {
            portal_users_sync_downstream();
        }

        json_response(200, true, 'User berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Bulk delete users
 */
function deleteBulkUsers() {
    $currentUser = portal_require_any_permission(['users_manage', 'gurus_manage']);

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $rawIds = isset($input['ids']) && is_array($input['ids']) ? $input['ids'] : [];
    $ids = array_values(array_unique(array_filter(array_map('intval', $rawIds), function($v) { return $v > 0; })));

    if (empty($ids)) {
        json_response(400, false, 'Tidak ada user yang dipilih.');
    }

    // Prevent deleting self
    if (in_array((int)$currentUser['user_id'], $ids, true)) {
        json_response(400, false, 'Tidak dapat menghapus akun sendiri.');
    }

    try {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmtChk = db()->prepare("SELECT id, role, avatar FROM users WHERE id IN ($placeholders)");
        $stmtChk->execute($ids);
        $targets = $stmtChk->fetchAll(PDO::FETCH_ASSOC);
        foreach ($targets as $t) {
            if ($t['role'] === 'superadmin' && ($currentUser['role'] ?? '') !== 'superadmin') {
                json_response(403, false, 'Hanya Super Administrator yang dapat menghapus akun Super Administrator.');
            }
        }

        $stmt = db()->prepare("DELETE FROM users WHERE id IN ($placeholders)");
        $stmt->execute($ids);
        foreach ($targets as $t) {
            if (!empty($t['avatar'])) {
                safe_unlink_in_dir($t['avatar'], 'uploads');
            }
        }
        portal_users_sync_downstream();

        json_response(200, true, count($ids) . ' user berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Reset user password
 */
function resetPassword() {
    $currentUser = portal_require_any_permission(['users_manage', 'gurus_manage']);

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $newPassword = isset($input['password']) ? $input['password'] : '';

    if ($id <= 0 || empty($newPassword)) {
        json_response(400, false, 'ID user dan password baru harus diisi.');
    }

    if (strlen($newPassword) < 5) {
        json_response(400, false, 'Password minimal 5 karakter.');
    }

    try {
        $stmtChk = db()->prepare("SELECT role FROM users WHERE id = ?");
        $stmtChk->execute([$id]);
        $targetRole = $stmtChk->fetchColumn();
        if (!$targetRole) {
            json_response(404, false, 'User tidak ditemukan.');
        }
        if ($targetRole === 'superadmin' && ($currentUser['role'] ?? '') !== 'superadmin') {
            json_response(403, false, 'Hanya Super Administrator yang dapat mereset password Super Administrator.');
        }

        $hashedPassword = password_hash($newPassword, PASSWORD_DEFAULT);
        $hasMustChangeCol = false;
        try {
            $hasMustChangeCol = (bool)db()->query("SHOW COLUMNS FROM `users` LIKE 'must_change_password'")->fetch();
        } catch (Throwable $eMc) {}
        if ($hasMustChangeCol) {
            $stmt = db()->prepare("UPDATE users SET password = ?, must_change_password = 1 WHERE id = ?");
        } else {
            $stmt = db()->prepare("UPDATE users SET password = ? WHERE id = ?");
        }
        $stmt->execute([$hashedPassword, $id]);

        json_response(200, true, 'Password berhasil direset.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Normalize class / grade token into numeric grade string (e.g. '10', '11', '12')
 */
function portal_extract_tingkat_kelas(string $kelasName, ?string $refTingkat = null): string {
    $candidates = [];
    if ($refTingkat !== null && trim($refTingkat) !== '') {
        $candidates[] = trim($refTingkat);
    }
    $candidates[] = trim($kelasName);

    $romanMap = [
        'XII' => '12', 'XI' => '11', 'X' => '10',
        'IX' => '9', 'VIII' => '8', 'VII' => '7',
        'VI' => '6', 'V' => '5', 'IV' => '4', 'III' => '3', 'II' => '2', 'I' => '1'
    ];

    foreach ($candidates as $raw) {
        if ($raw === '') continue;
        $cleaned = preg_replace('/^kelas\s+/i', '', $raw);
        if (preg_match('/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)(?=\b|[\s.\-_0-9]|$)/i', $cleaned, $m)) {
            $key = strtoupper($m[1]);
            if (isset($romanMap[$key])) {
                return $romanMap[$key];
            }
        }
        if (preg_match('/^(\d{1,2})(?=\b|[\s.\-_a-zA-Z]|$)/', $cleaned, $m)) {
            return (string)((int)$m[1]);
        }
    }

    return 'Lainnya';
}

/**
 * Normalize gender code ('L', 'P', or 'unknown')
 */
function portal_normalize_rombel_gender(?string $raw): string {
    $v = strtoupper(trim((string)$raw));
    if ($v === '') return 'unknown';
    if (in_array($v, ['L', 'LAKI-LAKI', 'LAKI', 'PRIA', 'M'], true) || strpos($v, 'LAKI') !== false) {
        return 'L';
    }
    if (in_array($v, ['P', 'PEREMPUAN', 'WANITA', 'W', 'F'], true) || strpos($v, 'PEREMPUAN') !== false || strpos($v, 'WANITA') !== false) {
        return 'P';
    }
    return 'unknown';
}

/**
 * Aggregate active rombel count and student L/P/Total per grade level (10, 11, 12, etc.).
 */
function portal_build_rombel_summary(array $students, array $refKelas = []): array {
    $refTingkatMap = [];
    foreach ($refKelas as $rk) {
        $nama = strtolower(trim((string)($rk['nama_kelas'] ?? '')));
        $t = trim((string)($rk['tingkat'] ?? ''));
        if ($nama !== '' && $t !== '') {
            $refTingkatMap[$nama] = $t;
        }
    }

    $levels = [];
    foreach (['10', '11', '12'] as $defaultGrade) {
        $levels[$defaultGrade] = [
            'tingkat' => $defaultGrade,
            'label' => 'Rombel Kelas ' . $defaultGrade,
            'laki_laki' => 0,
            'perempuan' => 0,
            'belum_diisi_jk' => 0,
            'total' => 0,
            'classes' => []
        ];
    }

    $summary = [
        'total_rombel' => 0,
        'laki_laki' => 0,
        'perempuan' => 0,
        'belum_diisi_jk' => 0,
        'total' => 0,
        'belum_ada_kelas' => 0
    ];

    foreach ($students as $st) {
        $jk = portal_normalize_rombel_gender($st['jenis_kelamin'] ?? null);
        if ($jk === 'L') $summary['laki_laki']++;
        elseif ($jk === 'P') $summary['perempuan']++;
        else $summary['belum_diisi_jk']++;
        $summary['total']++;

        $kelas = trim((string)($st['kelas'] ?? ''));
        if ($kelas === '') {
            $summary['belum_ada_kelas']++;
            continue;
        }

        $kKey = strtolower($kelas);
        $tingkat = portal_extract_tingkat_kelas($kelas, $refTingkatMap[$kKey] ?? null);

        if (!isset($levels[$tingkat])) {
            $levels[$tingkat] = [
                'tingkat' => $tingkat,
                'label' => $tingkat === 'Lainnya' ? 'Rombel Kelas Lainnya' : ('Rombel Kelas ' . $tingkat),
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi_jk' => 0,
                'total' => 0,
                'classes' => []
            ];
        }

        if (!isset($levels[$tingkat]['classes'][$kKey])) {
            $levels[$tingkat]['classes'][$kKey] = [
                'nama_kelas' => $kelas,
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi_jk' => 0,
                'total' => 0
            ];
        }

        if ($jk === 'L') {
            $levels[$tingkat]['laki_laki']++;
            $levels[$tingkat]['classes'][$kKey]['laki_laki']++;
        } elseif ($jk === 'P') {
            $levels[$tingkat]['perempuan']++;
            $levels[$tingkat]['classes'][$kKey]['perempuan']++;
        } else {
            $levels[$tingkat]['belum_diisi_jk']++;
            $levels[$tingkat]['classes'][$kKey]['belum_diisi_jk']++;
        }
        $levels[$tingkat]['total']++;
        $levels[$tingkat]['classes'][$kKey]['total']++;
    }

    $levelRows = [];
    foreach ($levels as $tKey => $lvl) {
        if ($tKey === 'Lainnya' && $lvl['total'] === 0) {
            continue;
        }
        $classRows = array_values($lvl['classes']);
        usort($classRows, static fn($a, $b) => strnatcasecmp($a['nama_kelas'], $b['nama_kelas']));
        $lvl['jumlah_rombel'] = count($classRows);
        $lvl['classes'] = $classRows;
        $summary['total_rombel'] += $lvl['jumlah_rombel'];
        $levelRows[] = $lvl;
    }

    usort($levelRows, static function ($a, $b) {
        $ta = $a['tingkat'];
        $tb = $b['tingkat'];
        $na = is_numeric($ta) ? (int)$ta : 999;
        $nb = is_numeric($tb) ? (int)$tb : 999;
        if ($na !== $nb) return $na <=> $nb;
        return strnatcasecmp($ta, $tb);
    });

    return [
        'levels' => $levelRows,
        'summary' => $summary
    ];
}

/**
 * Get stats for admin dashboard
 */
function getStats() {
    portal_require_any_permission(['admin_dashboard', 'users_manage', 'gurus_manage', 'students_manage']);

    try {
        $stats = [];

        // Total users
        $stmt = db()->query("SELECT COUNT(*) as total FROM users");
        $stats['total_users'] = (int)$stmt->fetch()['total'];

        // Active users
        $stmt = db()->query("SELECT COUNT(*) as total FROM users WHERE status = 1");
        $stats['active_users'] = (int)$stmt->fetch()['total'];

        // Total modules
        $stmt = db()->query("SELECT COUNT(*) as total FROM modules WHERE status = 1");
        $stats['total_modules'] = (int)$stmt->fetch()['total'];

        // Total students & rombel breakdown (active in current academic year)
        $activeYear = get_active_academic_year();
        $activeYearId = (int)($activeYear['id'] ?? 0);
        if ($activeYearId > 0) {
            $stmtStu = db()->prepare("SELECT kelas, jenis_kelamin FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
            $stmtStu->execute([$activeYearId]);
        } else {
            $stmtStu = db()->query("SELECT kelas, jenis_kelamin FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
        }
        $activeStudentsRows = $stmtStu->fetchAll(PDO::FETCH_ASSOC);
        $stats['total_students'] = count($activeStudentsRows);

        $refKelasRows = [];
        try {
            $refKelasRows = db()->query("SELECT tingkat, nama_kelas FROM ref_kelas")->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            $refKelasRows = [];
        }
        $stats['rombel'] = portal_build_rombel_summary($activeStudentsRows, $refKelasRows);

        // Total active teachers
        $stmt = db()->query("SELECT COUNT(*) as total FROM users WHERE role = 'guru' AND status = 1");
        $stats['total_teachers'] = (int)$stmt->fetch()['total'];

        // Total classes
        $stats['total_classes'] = !empty($stats['rombel']['summary']['total_rombel'])
            ? (int)$stats['rombel']['summary']['total_rombel']
            : count($refKelasRows);

        // Total journals today
        try {
            $stmt = db()->prepare("SELECT COUNT(*) as total FROM acad_jurnal WHERE tanggal = ?");
            $stmt->execute([date('Y-m-d')]);
            $stats['total_journals_today'] = (int)$stmt->fetch()['total'];
        } catch (Exception $e) {
            $stats['total_journals_today'] = 0;
        }

        // Recent journals list
        try {
            $stmtRecent = db()->prepare("
                SELECT j.id, j.tanggal, j.jam_ke, j.created_at,
                       u.nama_lengkap as guru_nama,
                       k.nama_kelas, m.nama_mapel
                FROM acad_jurnal j
                LEFT JOIN users u ON j.guru_id = u.id
                LEFT JOIN sch_kelas k ON j.kelas_id = k.id
                LEFT JOIN sch_mapel m ON j.mapel_id = m.id
                ORDER BY j.created_at DESC
                LIMIT 5
            ");
            $stmtRecent->execute();
            $stats['recent_journals'] = $stmtRecent->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            $stats['recent_journals'] = [];
        }

        json_response(200, true, 'Statistik berhasil dimuat.', $stats);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Update Superadmin password
 */
function updateSuperadminPassword() {
    $user = require_strict_superadmin();
    $input = get_input();
    
    $oldPass = isset($input['old_password']) ? $input['old_password'] : '';
    $newPass = isset($input['new_password']) ? $input['new_password'] : '';
    
    if (empty($oldPass) || empty($newPass)) {
        json_response(400, false, 'Password lama dan baru harus diisi.');
    }
    
    if (strlen($newPass) < 5) {
        json_response(400, false, 'Password baru minimal 5 karakter.');
    }
    
    try {
        $stmt = db()->prepare("SELECT password FROM users WHERE id = ? AND role = 'superadmin'");
        $stmt->execute([$user['user_id']]);
        $userData = $stmt->fetch();
        
        if (!$userData || !password_verify($oldPass, $userData['password'])) {
            json_response(400, false, 'Password lama tidak sesuai.');
        }
        
        $hash = password_hash($newPass, PASSWORD_DEFAULT);
        $hasMustChangeCol = false;
        try {
            $hasMustChangeCol = (bool)db()->query("SHOW COLUMNS FROM `users` LIKE 'must_change_password'")->fetch();
        } catch (Throwable $eMc) {}
        if ($hasMustChangeCol) {
            $stmtUpd = db()->prepare("UPDATE users SET password = ?, must_change_password = 0 WHERE id = ?");
        } else {
            $stmtUpd = db()->prepare("UPDATE users SET password = ? WHERE id = ?");
        }
        $stmtUpd->execute([$hash, $user['user_id']]);
        
        json_response(200, true, 'Password superadmin berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

function updateGuruPassword() {
    $auth = auth_check();
    if (!$auth) {
        json_response(401, false, 'Sesi tidak valid atau telah berakhir.');
    }
    
    $input = get_input();
    $oldPass = $input['old_password'] ?? '';
    $newPass = $input['new_password'] ?? '';

    if (empty($oldPass) || empty($newPass)) {
        json_response(400, false, 'Password lama dan baru wajib diisi.');
    }

    if (strlen($newPass) < 5) {
        json_response(400, false, 'Password baru minimal 5 karakter.');
    }

    try {
        $stmt = db()->prepare("SELECT id, password FROM users WHERE id = ?");
        $stmt->execute([$auth['user_id']]);
        $user = $stmt->fetch();

        if (!$user) {
            json_response(404, false, 'Pengguna tidak ditemukan.');
        }

        if (!password_verify($oldPass, $user['password'])) {
            json_response(400, false, 'Password lama tidak sesuai.');
        }

        $newHash = password_hash($newPass, PASSWORD_DEFAULT);
        $hasMustChangeCol = false;
        try {
            $hasMustChangeCol = (bool)db()->query("SHOW COLUMNS FROM `users` LIKE 'must_change_password'")->fetch();
        } catch (Throwable $eMc) {}
        if ($hasMustChangeCol) {
            $updateStmt = db()->prepare("UPDATE users SET password = ?, must_change_password = 0 WHERE id = ?");
        } else {
            $updateStmt = db()->prepare("UPDATE users SET password = ? WHERE id = ?");
        }
        $updateStmt->execute([$newHash, $auth['user_id']]);

        json_response(200, true, 'Password berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}
