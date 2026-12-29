<?php
/**
 * E-Portal Authentication API
 * Handles login, logout, session verification
 */
require_once __DIR__ . '/config.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'login':
        handleLogin();
        break;
    case 'logout':
        handleLogout();
        break;
    case 'check':
        handleCheck();
        break;
    case 'force_change_password':
        handleForceChangePassword();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Safely ensure users.must_change_password column exists
 */
function auth_ensure_must_change_column(): bool {
    static $checked = null;
    if ($checked !== null) return $checked;
    try {
        $stmt = db()->query("SHOW COLUMNS FROM `users` LIKE 'must_change_password'");
        if ($stmt && $stmt->fetch()) {
            $checked = true;
            return true;
        }
        db()->exec("ALTER TABLE `users` ADD COLUMN `must_change_password` TINYINT(1) NOT NULL DEFAULT 0 AFTER `password`");
        $checked = true;
        return true;
    } catch (Throwable $e) {
        $checked = false;
        return false;
    }
}

/**
 * Set or clear eportal_token HTTP-only cookie to improve cross-refresh session stability
 */
function auth_set_session_cookie(string $token, int $expiresTs): void {
    if (headers_sent()) return;
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443)
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower((string)$_SERVER['HTTP_X_FORWARDED_PROTO']) === 'https');
    $path = defined('BASE_URL') ? BASE_URL : '/';
    @setcookie('eportal_token', $token, [
        'expires' => $expiresTs,
        'path' => $path,
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax'
    ]);
}

/**
 * Handle Login
 */
function handleLogin() {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $username = isset($input['username']) ? sanitize($input['username']) : '';
    $password = isset($input['password']) ? $input['password'] : '';
    $intended_module = isset($input['intended_module']) ? $input['intended_module'] : '';

    if (empty($username) || empty($password)) {
        json_response(400, false, 'Username dan password harus diisi.');
    }

    try {
        $stmt = db()->prepare("SELECT * FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if ($user && password_verify($password, $user['password'])) {
            if ((int)$user['status'] !== 1) {
                json_response(403, false, 'Akun Anda sedang dinonaktifkan. Hubungi administrator.');
            }
        } else {
            // Check Student Login (fallback) - strictly active student in active academic year
            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);
            $stmtSiswa = db()->prepare("
                SELECT id, nama, kelas, academic_year_id, tanggal_lahir 
                FROM students 
                WHERE nis = ?
                  AND status = 1
                  AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
                  " . ($activeYearId > 0 ? "AND academic_year_id = ?" : "") . "
                ORDER BY academic_year_id DESC, id DESC
                LIMIT 1
            ");
            $stmtSiswa->execute($activeYearId > 0 ? [$username, $activeYearId] : [$username]);
            $student = $stmtSiswa->fetch();

            if ($student) {
                $dbDob = $student['tanggal_lahir'] ?? '';
                $tsDob = ($dbDob && $dbDob !== '0000-00-00') ? strtotime($dbDob) : false;
                $expectedPassword = $tsDob ? date('dmY', $tsDob) : '';
                
                if ($expectedPassword !== '' && $password === $expectedPassword) {
                    // Check if intended module is e-sarpras
                    if (strpos($intended_module, 'e-sarpras') !== false) {
                        require_once __DIR__ . '/module_rbac.php';
                        $spRbac = module_rbac_resolve_student('e-sarpras', $student);
                        if ($spRbac) {
                            $stuSig = hash_hmac('sha256', $student['nis'] . '|' . $student['tanggal_lahir'], app_secret('siswa_auth'));
                            $stuToken = base64_encode($student['nis'] . ':' . $stuSig);
                            json_response(200, true, 'Login Siswa E-Sarpras Berhasil', [
                                'is_student_perf' => true,
                                'nama' => $student['nama'],
                                'redirect_url' => 'modules/e-sarpras/index.php?token=' . urlencode($stuToken)
                            ]);
                        } else {
                            json_response(403, false, 'Akun murid Anda belum diberi akses ke modul E-Sarpras.');
                        }
                    }

                    // Check if intended module is e-performance
                    if (strpos($intended_module, 'e-performance') !== false) {
                        require_once __DIR__ . '/../modules/e-performance/api/config_perf.php';
                        $stmtPerf = db()->prepare("SELECT id, username, nama_lengkap FROM perf_users WHERE username = ? AND role = 'siswa' AND status = 1 LIMIT 1");
                        $stmtPerf->execute([$username]);
                        $perfUser = $stmtPerf->fetch();
                        
                        if ($perfUser) {
                            $perfToken = perf_generate_token($perfUser['id']);
                            json_response(200, true, 'Login Siswa E-Performance Berhasil', [
                                'is_student_perf' => true,
                                'nama' => $perfUser['nama_lengkap'],
                                'redirect_url' => 'modules/e-performance/index.php?token=' . $perfToken . '&mode=perf'
                            ]);
                        } else {
                            json_response(401, false, 'Anda belum terdaftar di modul E-Performance.');
                        }
                    }

                    // Password matches. Find ALL active exams for E-Xam Card
                    $stmtExam = db()->prepare("
                        SELECT e.id as exam_id, e.exam_name, e.exam_start_date, e.exam_end_date, xs.status, xs.suspension_note
                        FROM xam_exams e
                        JOIN xam_exam_classes ec ON ec.exam_id = e.id
                        JOIN xam_exam_students xs ON xs.exam_id = e.id AND xs.student_id = ?
                        WHERE e.academic_year_id = ? AND e.status = 1 AND TRIM(ec.kelas) = TRIM(?)
                        ORDER BY e.exam_start_date DESC, e.id DESC
                    ");
                    $stmtExam->execute([$student['id'], $student['academic_year_id'], $student['kelas']]);
                    $examRows = $stmtExam->fetchAll(PDO::FETCH_ASSOC);

                    if (empty($examRows)) {
                        json_response(404, false, 'Belum ada jadwal ujian aktif untuk kelas Anda.');
                    }

                    $examsPayload = [];
                    foreach ($examRows as $ex) {
                        $td = [
                            'student_id' => $student['id'],
                            'exam_id' => (int)$ex['exam_id'],
                            'exp' => time() + 3600 // 1 hour
                        ];
                        $pj = json_encode($td);
                        $tk = base64_encode($pj) . '.' . hash_hmac('sha256', $pj, app_secret('xam_card'));
                        $examsPayload[] = [
                            'exam_id' => (int)$ex['exam_id'],
                            'exam_name' => $ex['exam_name'] ?? 'Ujian',
                            'exam_start_date' => $ex['exam_start_date'] ?? '',
                            'exam_end_date' => $ex['exam_end_date'] ?? '',
                            'status_ujian' => $ex['status'],
                            'suspension_note' => $ex['suspension_note'],
                            'redirect_url' => 'modules/e-xam-card/student/view.php?token=' . urlencode($tk)
                        ];
                    }
                    $primaryExam = $examsPayload[0];

                    json_response(200, true, 'Login Siswa Berhasil', [
                        'is_student' => true,
                        'nama' => $student['nama'],
                        'kelas' => $student['kelas'],
                        'status_ujian' => $primaryExam['status_ujian'],
                        'suspension_note' => $primaryExam['suspension_note'],
                        'redirect_url' => $primaryExam['redirect_url'],
                        'exams' => $examsPayload
                    ]);
                }
            }

            // Check perf_users for custom roles (E-Performance)
            $stmtPerfCustom = db()->prepare("SELECT id, username, nama_lengkap, password FROM perf_users WHERE username = ? AND status = 1 LIMIT 1");
            $stmtPerfCustom->execute([$username]);
            $perfCustomUser = $stmtPerfCustom->fetch();
            
            if ($perfCustomUser && password_verify($password, $perfCustomUser['password'])) {
                require_once __DIR__ . '/../modules/e-performance/api/config_perf.php';
                $perfToken = perf_generate_token($perfCustomUser['id']);
                json_response(200, true, 'Login E-Performance Berhasil', [
                    'is_student_perf' => true, // Re-use this flag for frontend redirection logic
                    'nama' => $perfCustomUser['nama_lengkap'],
                    'redirect_url' => 'modules/e-performance/index.php?token=' . $perfToken . '&mode=perf'
                ]);
            }

            // Authentication completely failed
            json_response(401, false, 'Username/NIS atau password salah.');
        }

        // Generate token (7 days TTL with sliding refresh, independent of api/config.php)
        $token = generate_token();
        $sessionTtl = max((int)SESSION_DURATION, 604800);
        $expiredAt = date('Y-m-d H:i:s', time() + $sessionTtl);

        // Clean only expired sessions (keep valid sessions for other tabs/modules)
        $stmt = db()->prepare("DELETE FROM sessions WHERE expired_at < NOW()");
        $stmt->execute();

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
        $hasMustChangeCol = auth_ensure_must_change_column();
        $stmt = db()->prepare("UPDATE users SET last_login = NOW() WHERE id = ?");
        $stmt->execute([$user['id']]);

        // Determine if user must change password for account security
        $isDefaultPassword = ($password === '1234567');
        $mustChangePassword = $isDefaultPassword || ((int)($user['must_change_password'] ?? 0) === 1);
        if ($hasMustChangeCol && $isDefaultPassword && (int)($user['must_change_password'] ?? 0) !== 1) {
            try {
                $stmtMc = db()->prepare("UPDATE users SET must_change_password = 1 WHERE id = ?");
                $stmtMc->execute([$user['id']]);
            } catch (Throwable $eMc) {
                // Non-fatal
            }
        }

        // Persist HTTP-only session cookie so module refreshes/direct links stay valid
        auth_set_session_cookie($token, time() + $sessionTtl);

        // Get school settings
        $namaSekolah = get_setting('nama_sekolah', 'E-Portal Sekolah');
        $iconSekolah = get_setting('icon_sekolah', '');
        $kepalaSekolah = get_setting('kepala_sekolah', '');
        $kopSurat = get_setting('kop_surat', '');
        $activeAcademicYear = get_active_academic_year();

        // Get user role info and permissions
        $permissions = portal_get_user_permissions($user['id']);
        if ($user['role'] === 'superadmin') {
            $permissions[] = '*';
        }
        $stmtR = db()->prepare("
            SELECT pur.role_id, prd.nama as role_nama 
            FROM portal_user_roles pur 
            JOIN portal_roles_def prd ON prd.id = pur.role_id 
            WHERE pur.user_id = ?
        ");
        $stmtR->execute([$user['id']]);
        $uRole = $stmtR->fetch();

        json_response(200, true, 'Login berhasil!', [
            'token'        => $token,
            'user'         => [
                'id'               => (int) $user['id'],
                'username'         => $user['username'],
                'nama_lengkap'     => $user['nama_lengkap'],
                'role'             => $user['role'],
                'avatar'           => $user['avatar'],
                'must_change_password' => $mustChangePassword,
                'portal_role_id'   => (int) ($uRole['role_id'] ?? 0),
                'portal_role_nama' => $uRole['role_nama'] ?? '',
                'permissions'      => array_values(array_unique($permissions))
            ],
            'school' => [
                'nama' => $namaSekolah,
                'icon' => $iconSekolah,
                'kepala_sekolah' => $kepalaSekolah,
                'kop_surat' => $kopSurat
            ],
            'academic_year' => $activeAcademicYear
        ]);

    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Handle Logout
 */
function handleLogout() {
    $token = get_bearer_token(true);

    if (!empty($token)) {
        try {
            $stmt = db()->prepare("DELETE FROM sessions WHERE token = ?");
            $stmt->execute([$token]);
        } catch (PDOException $e) {
            // Silent fail
        }
    }

    auth_set_session_cookie('', time() - 3600);
    json_response(200, true, 'Logout berhasil.');
}

/**
 * Handle Session Check
 */
function handleCheck() {
    // Cookie fallback so module refreshes/direct links stay valid without modifying api/config.php
    if (get_bearer_token(true) === '' && !empty($_COOKIE['eportal_token'])) {
        $_GET['token'] = (string)$_COOKIE['eportal_token'];
    }
    $user = auth_check();

    // Sliding session refresh: extend active session if less than half of 7-day lifetime remains
    $sessionTtl = max((int)SESSION_DURATION, 604800);
    $tok = get_bearer_token(true);
    if ($tok !== '') {
        try {
            $stmtExp = db()->prepare("SELECT expired_at FROM sessions WHERE token = ? LIMIT 1");
            $stmtExp->execute([$tok]);
            $expStr = $stmtExp->fetchColumn();
            $expTs = $expStr ? strtotime((string)$expStr) : 0;
            if ($expTs > 0 && ($expTs - time()) < ($sessionTtl / 2)) {
                $newExpTs = time() + $sessionTtl;
                $stmtRef = db()->prepare("UPDATE sessions SET expired_at = ? WHERE token = ?");
                $stmtRef->execute([date('Y-m-d H:i:s', $newExpTs), $tok]);
                auth_set_session_cookie($tok, $newExpTs);
            }
        } catch (Throwable $eRef) {
            // Non-fatal
        }
    }
    $hasMustChangeCol = auth_ensure_must_change_column();
    $user['must_change_password'] = false;
    if ($hasMustChangeCol) {
        try {
            $stmtMc = db()->prepare("SELECT must_change_password FROM users WHERE id = ? LIMIT 1");
            $stmtMc->execute([(int)$user['id']]);
            $user['must_change_password'] = ((int)$stmtMc->fetchColumn() === 1);
        } catch (Throwable $eMc) {
            // Non-fatal
        }
    }
    
    // Get school settings
    $namaSekolah = get_setting('nama_sekolah', 'E-Portal Sekolah');
    $iconSekolah = get_setting('icon_sekolah', '');
    $kepalaSekolah = get_setting('kepala_sekolah', '');
    $kopSurat = get_setting('kop_surat', '');
    $activeAcademicYear = get_active_academic_year();

    json_response(200, true, 'Sesi aktif.', [
        'user'   => $user,
        'school' => [
            'nama' => $namaSekolah,
            'icon' => $iconSekolah,
            'kepala_sekolah' => $kepalaSekolah,
            'kop_surat' => $kopSurat
        ],
        'academic_year' => $activeAcademicYear
    ]);
}

/**
 * Handle Forced Password Change on Login (or default/reset account security)
 */
function handleForceChangePassword() {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $user = auth_check();
    $hasMustChangeCol = auth_ensure_must_change_column();
    $input = get_input();

    $newPassword = isset($input['new_password']) ? (string)$input['new_password'] : '';
    $confirmPassword = isset($input['confirm_password']) ? (string)$input['confirm_password'] : '';

    if ($newPassword === '' || $confirmPassword === '') {
        json_response(400, false, 'Password baru dan konfirmasi password wajib diisi.');
    }
    if (strlen($newPassword) < 6) {
        json_response(400, false, 'Password baru minimal 6 karakter.');
    }
    if ($newPassword === '1234567') {
        json_response(400, false, 'Password baru tidak boleh menggunakan password default (1234567).');
    }
    if ($newPassword !== $confirmPassword) {
        json_response(400, false, 'Konfirmasi password baru tidak cocok.');
    }

    try {
        $stmt = db()->prepare("SELECT password FROM users WHERE id = ? LIMIT 1");
        $stmt->execute([(int)$user['id']]);
        $currentHash = (string)$stmt->fetchColumn();
        if ($currentHash !== '' && password_verify($newPassword, $currentHash)) {
            json_response(400, false, 'Password baru harus berbeda dari password lama Anda.');
        }

        $newHash = password_hash($newPassword, PASSWORD_DEFAULT);
        if ($hasMustChangeCol) {
            $stmtUpd = db()->prepare("UPDATE users SET password = ?, must_change_password = 0 WHERE id = ?");
            $stmtUpd->execute([$newHash, (int)$user['id']]);
        } else {
            $stmtUpd = db()->prepare("UPDATE users SET password = ? WHERE id = ?");
            $stmtUpd->execute([$newHash, (int)$user['id']]);
        }

        $user['must_change_password'] = false;
        json_response(200, true, 'Password berhasil diperbarui demi keamanan akun Anda.', [
            'user' => $user
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Gagal memperbarui password: ' . $e->getMessage());
    }
}
