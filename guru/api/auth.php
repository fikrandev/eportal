<?php
/**
 * Guru App — Authentication API
 * Login with permanent session (10 years expiry)
 * Only allows role 'guru'
 */
require_once __DIR__ . '/../../api/config.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'login':
        handleGuruLogin();
        break;
    case 'check':
        handleGuruCheck();
        break;
    case 'logout':
        handleGuruLogout();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Handle Guru Login — session expires in 10 years
 */
function handleGuruLogin() {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $username = isset($input['username']) ? sanitize($input['username']) : '';
    $password = isset($input['password']) ? $input['password'] : '';

    if (empty($username) || empty($password)) {
        json_response(400, false, 'Username dan password harus diisi.');
    }

    try {
        $stmt = db()->prepare("SELECT * FROM users WHERE username = ? AND status = 1");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password'])) {
            json_response(401, false, 'Username atau password salah.');
        }

        // Only allow guru role
        if ($user['role'] !== 'guru') {
            json_response(403, false, 'Akses ditolak. Hanya guru yang dapat menggunakan aplikasi ini.');
        }

        // Generate token with 10-year expiry for "permanent" session
        $token = generate_token();
        $expiredAt = date('Y-m-d H:i:s', time() + (10 * 365 * 24 * 60 * 60));

        // Clean only expired sessions
        db()->prepare("DELETE FROM sessions WHERE expired_at < NOW()")->execute();

        // Create new session
        $stmt = db()->prepare("
            INSERT INTO sessions (user_id, token, ip_address, user_agent, expired_at)
            VALUES (?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $user['id'],
            $token,
            $_SERVER['REMOTE_ADDR'] ?? '',
            $_SERVER['HTTP_USER_AGENT'] ?? '',
            $expiredAt
        ]);

        // Update last login
        db()->prepare("UPDATE users SET last_login = NOW() WHERE id = ?")->execute([$user['id']]);

        // Get school settings
        $namaSekolah = get_setting('nama_sekolah', 'E-Portal Sekolah');
        $iconSekolah = get_setting('icon_sekolah', '');
        $activeAcademicYear = get_active_academic_year();

        // Get teacher capabilities & homeroom status
        $meta = getTeacherMetadata($user['id'], $user['username']);

        json_response(200, true, 'Login berhasil!', [
            'token' => $token,
            'user' => [
                'id'            => $user['id'],
                'username'      => $user['username'],
                'nama_lengkap'  => $user['nama_lengkap'],
                'email'         => $user['email'] ?? '',
                'email_belajar' => $user['email_belajar'] ?? '',
                'kategori_ptk'  => $user['kategori_ptk'] ?? '',
                'role'          => $user['role'],
                'avatar'        => $user['avatar'],
                'wali_kelas'    => $meta['wali_kelas'],
                'has_mapel'     => $meta['has_mapel'],
                'teacher_type'  => $meta['teacher_type'],
                'is_waka'       => $meta['is_waka'],
                'jabatan_waka'  => $meta['jabatan_waka'],
                'is_guru_wali'  => $meta['is_guru_wali'],
                'is_kepsek'     => $meta['is_kepsek'],
                'is_bk'         => $meta['is_bk'],
                'is_tendik'     => $meta['is_tendik'],
                'jenis_kelamin' => $user['jenis_kelamin'] ?? ''
            ],
            'school' => [
                'nama' => $namaSekolah,
                'icon' => $iconSekolah
            ],
            'academic_year' => $activeAcademicYear
        ]);

    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Helper to fetch teacher metadata (homeroom, teaching assignment, profile type)
 */
function getTeacherMetadata($userId, $username) {
    // 1. Wali Kelas check
    $stmtWali = db()->prepare("SELECT id, tingkat, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ? LIMIT 1");
    $stmtWali->execute([$userId]);
    $waliKelas = $stmtWali->fetch(PDO::FETCH_ASSOC) ?: null;

    // 2. Fetch User Tupoksi and Jabatan
    $stmtUser = db()->prepare("SELECT nama_lengkap, tupoksi, jabatan, kategori_ptk FROM users WHERE id = ? LIMIT 1");
    $stmtUser->execute([$userId]);
    $userRow = $stmtUser->fetch(PDO::FETCH_ASSOC);
    
    $tupoksiStr = strtolower($userRow['tupoksi'] ?? '');
    $jabatanStr = strtolower($userRow['jabatan'] ?? '');
    $kategoriStr = strtolower($userRow['kategori_ptk'] ?? '');
    $combinedRoleStr = $tupoksiStr . ' ' . $jabatanStr . ' ' . $kategoriStr;
    $isKepsek = (strpos($combinedRoleStr, 'kepala sekolah') !== false || strpos($combinedRoleStr, 'kepsek') !== false)
        && strpos($combinedRoleStr, 'wakil') === false && strpos($combinedRoleStr, 'waka') === false;
    $isBk = (preg_match('/\bbk\b/i', $combinedRoleStr) || strpos($combinedRoleStr, 'bimbingan konseling') !== false || strpos($combinedRoleStr, 'bimbingan dan konseling') !== false);
    $isTendik = (strpos($kategoriStr, 'kependidikan') !== false || strpos($kategoriStr, 'tendik') !== false);
    
    // 3. Determine if Guru Mata Pelajaran
    $isGuruMapel = (strpos($tupoksiStr, 'guru mata pelajaran') !== false);
    
    // Check if they actually have a schedule
    $stmtJadwal = db()->prepare("SELECT COUNT(*) FROM sch_distribusi d JOIN sch_guru g ON d.guru_id = g.id WHERE g.kode_guru = ?");
    $stmtJadwal->execute([$username]);
    $hasJadwal = ((int)$stmtJadwal->fetchColumn() > 0);

    // has_mapel now represents if they are supposed to have teaching schedules (KBM) based on tupoksi or actual assignment
    $hasMapel = $isGuruMapel || $hasJadwal;

    $teacherType = 'kbm';
    if (!$hasMapel) {
        $teacherType = $waliKelas ? 'non_kbm_wali' : 'non_kbm';
    } else {
        $teacherType = $waliKelas ? 'kbm_wali' : 'kbm';
    }

    // 4. Waka (Wakil Kepala Sekolah) check
    $isWaka = false;
    $jabatanWaka = '';
    
    if ($userRow) {
        if (strpos($tupoksiStr, 'waka') !== false || strpos($tupoksiStr, 'wakil kepala sekolah') !== false ||
            strpos($jabatanStr, 'waka') !== false || strpos($jabatanStr, 'wakil kepala sekolah') !== false) {
            $isWaka = true;
            $jabatanWaka = $userRow['jabatan'] ?: 'Wakil Kepala Sekolah';
        }
    }
    
    // 5. Guru Wali check (from students table)
    $namaLengkap = $userRow['nama_lengkap'] ?? $username;
    $baseName = trim(preg_replace('/,.*$/', '', $namaLengkap));
    $baseName = trim(preg_replace('/^(Drs\.|Dra\.|Ir\.|H\.|Hj\.)\s*/i', '', $baseName));
    
    $activeAcademicYear = get_active_academic_year();
    $yearId = $activeAcademicYear['id'] ?? 0;

    $stmtGw = db()->prepare("
        SELECT COUNT(*) 
        FROM students 
        WHERE (guru_wali = ? OR guru_wali LIKE ?) 
          AND academic_year_id = ? 
          AND status = 1 
          AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
    ");
    $stmtGw->execute([$namaLengkap, '%' . $baseName . '%', $yearId]);
    $isGuruWali = ((int)$stmtGw->fetchColumn() > 0);

    // Fallback: Check if tupoksi or jabatan contains 'guru wali'
    if (!$isGuruWali && $userRow) {
        $tupoksiStr = strtolower($userRow['tupoksi'] ?? '');
        $jabatanStr = strtolower($userRow['jabatan'] ?? '');
        if (strpos($tupoksiStr, 'guru wali') !== false || strpos($jabatanStr, 'guru wali') !== false) {
            $isGuruWali = true;
        }
    }

    return [
        'wali_kelas' => $waliKelas,
        'is_guru_mapel' => $isGuruMapel,
        'has_mapel' => $hasMapel,
        'teacher_type' => $teacherType,
        'is_waka' => $isWaka,
        'jabatan_waka' => $jabatanWaka,
        'is_guru_wali' => $isGuruWali,
        'is_kepsek' => $isKepsek,
        'is_bk' => $isBk,
        'is_tendik' => $isTendik
    ];
}

/**
 * Handle session check
 */
function handleGuruCheck() {
    $token = extractGuruToken();
    
    if (empty($token)) {
        json_response(401, false, 'Token tidak ditemukan.');
    }

    try {
        $stmt = db()->prepare("
            SELECT u.id as user_id, u.username, u.nama_lengkap, u.email, u.email_belajar, u.kategori_ptk, u.jenis_kelamin, u.role, u.avatar
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1 AND u.role = 'guru'
        ");
        $stmt->execute([$token]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            json_response(401, false, 'Sesi tidak valid atau telah berakhir.');
        }

        // Get teacher metadata
        $meta = getTeacherMetadata($user['user_id'], $user['username']);
        $user['wali_kelas'] = $meta['wali_kelas'];
        $user['has_mapel'] = $meta['has_mapel'];
        $user['is_guru_mapel'] = $meta['is_guru_mapel'];
        $user['teacher_type'] = $meta['teacher_type'];
        $user['is_waka'] = $meta['is_waka'];
        $user['jabatan_waka'] = $meta['jabatan_waka'];
        $user['is_guru_wali'] = $meta['is_guru_wali'];
        $user['is_kepsek'] = $meta['is_kepsek'];
        $user['is_bk'] = $meta['is_bk'];
        $user['is_tendik'] = $meta['is_tendik'];

        // Get school settings
        $namaSekolah = get_setting('nama_sekolah', 'E-Portal Sekolah');
        $iconSekolah = get_setting('icon_sekolah', '');
        $activeAcademicYear = get_active_academic_year();

        json_response(200, true, 'Sesi aktif.', [
            'user' => $user,
            'school' => [
                'nama' => $namaSekolah,
                'icon' => $iconSekolah
            ],
            'academic_year' => $activeAcademicYear
        ]);

    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Handle logout
 */
function handleGuruLogout() {
    $token = extractGuruToken();

    if (!empty($token)) {
        try {
            db()->prepare("DELETE FROM sessions WHERE token = ?")->execute([$token]);
        } catch (PDOException $e) {
            // Silent fail
        }
    }

    json_response(200, true, 'Logout berhasil.');
}

/**
 * Extract token from Authorization header or query parameter
 */
function extractGuruToken() {
    return get_bearer_token(true);
}
