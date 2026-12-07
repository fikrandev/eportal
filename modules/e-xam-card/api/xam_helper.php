<?php
/**
 * E-Xam Card helper utilities.
 */

function xam_resolve_user_from_token($token)
{
    $token = trim((string) $token);
    if ($token === '') {
        return null;
    }

    $stmt = db()->prepare("
        SELECT u.id as user_id, u.username, u.nama_lengkap, u.role, u.avatar, u.status
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1
    ");
    $stmt->execute([$token]);
    $user = $stmt->fetch();
    if (!$user) {
        return null;
    }

    $roleLower = strtolower((string) $user['role']);
    $isSuperadmin = ($roleLower === 'superadmin');
    $permUser = ['id' => (int) $user['user_id'], 'role' => $user['role']];
    $hasModulePerm = $isSuperadmin || portal_has_permission($permUser, 'module_e-xam-card');

    $user['is_admin'] = $isSuperadmin || ($roleLower === 'user' && $hasModulePerm);
    $user['is_teacher'] = ($roleLower === 'guru');
    $user['access_role'] = $user['is_admin'] ? 'admin' : '';
    $user['managed_class'] = null;
    $user['has_access'] = $user['is_admin'];

    if (!$user['is_admin']) {
        $stmt = db()->prepare("SELECT access_role, kelas FROM xam_teacher_access WHERE user_id = ? AND status = 1 LIMIT 1");
        $stmt->execute([$user['user_id']]);
        $access = $stmt->fetch();
        if ($access) {
            $accessRole = strtolower(trim((string) ($access['access_role'] ?? 'wali_kelas')));
            if ($accessRole === 'admin') {
                $user['is_admin'] = true;
                $user['is_teacher'] = false;
                $user['access_role'] = 'admin';
                $user['managed_class'] = null;
                $user['has_access'] = true;
            } elseif (trim((string) ($access['kelas'] ?? '')) !== '') {
                $user['is_admin'] = false;
                $user['is_teacher'] = true;
                $user['access_role'] = 'wali_kelas';
                $user['managed_class'] = trim((string) $access['kelas']);
                $user['has_access'] = true;
            }
        }
        if (!$user['has_access'] && $hasModulePerm) {
            // Teachers granted full module permission via portal roles act as module managers
            $user['is_admin'] = true;
            $user['is_teacher'] = false;
            $user['access_role'] = 'admin';
            $user['has_access'] = true;
        }
    }

    $user['can_manage_xam'] = $user['has_access']; // Alias for legacy support
    return $user;
}

function xam_auth()
{
    $token = get_bearer_token(true);

    if ($token === '') {
        json_response(401, false, 'Token required');
    }

    $user = xam_resolve_user_from_token($token);
    if (!$user) {
        json_response(401, false, 'Session expired or invalid.');
    }

    return $user;
}

function xam_require_manage()
{
    $user = xam_auth();
    if (!$user['has_access']) {
        json_response(403, false, 'Akses ditolak. Anda tidak memiliki izin untuk mengakses modul ini.');
    }
    return $user;
}

function xam_require_admin()
{
    $user = xam_auth();
    if (!$user['is_admin']) {
        json_response(403, false, 'Akses ditolak. Fitur ini hanya untuk Administrator.');
    }
    return $user;
}

function xam_active_year()
{
    $active = get_active_academic_year();
    $id = (int) ($active['id'] ?? 0);
    if ($id <= 0) {
        json_response(400, false, 'Tahun ajaran aktif belum diatur di admin E-Portal.');
    }
    return $active;
}

function xam_active_year_id()
{
    $active = xam_active_year();
    return (int) $active['id'];
}

function xam_exam_setting($examId)
{
    $stmt = db()->prepare("\n        SELECT s.*, u.nama_lengkap as headmaster_user_name\n        FROM xam_exam_settings s\n        LEFT JOIN users u ON u.id = s.headmaster_user_id\n        WHERE s.exam_id = ?\n    ");
    $stmt->execute([(int) $examId]);
    $setting = $stmt->fetch();
    return $setting ?: [];
}

function xam_exam_classes($examId)
{
    $stmt = db()->prepare("SELECT kelas FROM xam_exam_classes WHERE exam_id = ? ORDER BY kelas ASC");
    $stmt->execute([(int) $examId]);
    return array_values(array_unique(array_filter(array_map('trim', $stmt->fetchAll(PDO::FETCH_COLUMN)))));
}

/**
 * Sync xam_exam_students from active students for given exam, academic year, and classes.
 */
function xam_sync_exam_students($examId, $yearId, array $classes, bool $pruneUnselected = true)
{
    $classes = array_values(array_unique(array_filter(array_map('trim', $classes))));
    if (!$classes) return;

    @set_time_limit(300);
    @ini_set('max_execution_time', '300');
    @ini_set('memory_limit', '256M');

    $placeholders = implode(',', array_fill(0, count($classes), '?'));
    $params = array_merge([(int) $yearId], $classes);

    $stmt = db()->prepare("
        SELECT id, nis, nisn
        FROM students
        WHERE academic_year_id = ? AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND status = 1 AND TRIM(kelas) IN ($placeholders)
    ");
    $stmt->execute($params);
    $students = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $existingStmt = db()->prepare("SELECT student_id, username FROM xam_exam_students WHERE exam_id = ?");
    $existingStmt->execute([(int) $examId]);
    $existingRows = $existingStmt->fetchAll(PDO::FETCH_ASSOC);

    $existingMap = [];
    $usedUsernames = [];
    foreach ($existingRows as $r) {
        $existingMap[(int) $r['student_id']] = true;
        if (!empty($r['username'])) {
            $usedUsernames[$r['username']] = true;
        }
    }

    $newRows = [];
    $studentIds = [];
    $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

    foreach ($students as $student) {
        $sid = (int) $student['id'];
        $studentIds[] = $sid;

        if (!isset($existingMap[$sid])) {
            do {
                $username = (string) random_int(100000, 999999);
            } while (isset($usedUsernames[$username]));
            $usedUsernames[$username] = true;

            $newRows[] = [
                'exam_id' => (int) $examId,
                'student_id' => $sid,
                'username' => $username,
                'password_hash' => null,
                'password_plain' => substr(str_shuffle($chars), 0, 4),
                'status' => 'DITANGGUHKAN'
            ];
        }
    }

    $ownTx = !db()->inTransaction();
    if ($ownTx) db()->beginTransaction();
    try {
        if (!empty($newRows)) {
            foreach (array_chunk($newRows, 100) as $chunk) {
                $valPlaceholders = [];
                $insertParams = [];
                foreach ($chunk as $row) {
                    $valPlaceholders[] = "(?, ?, ?, ?, ?, ?)";
                    $insertParams[] = $row['exam_id'];
                    $insertParams[] = $row['student_id'];
                    $insertParams[] = $row['username'];
                    $insertParams[] = $row['password_hash'];
                    $insertParams[] = $row['password_plain'];
                    $insertParams[] = $row['status'];
                }
                $sql = "INSERT INTO xam_exam_students (exam_id, student_id, username, password_hash, password_plain, status) VALUES " . implode(',', $valPlaceholders) . " ON DUPLICATE KEY UPDATE username = VALUES(username)";
                db()->prepare($sql)->execute($insertParams);
            }
        }

        if ($pruneUnselected) {
            if ($studentIds) {
                $idList = implode(',', array_map('intval', $studentIds));
                db()->exec("DELETE FROM xam_exam_students WHERE exam_id = " . (int) $examId . " AND student_id NOT IN ($idList)");
            } else {
                db()->prepare("DELETE FROM xam_exam_students WHERE exam_id = ?")->execute([(int) $examId]);
            }
        }

        if ($ownTx) db()->commit();
    } catch (PDOException $e) {
        if ($ownTx && db()->inTransaction()) {
            db()->rollBack();
        }
        throw $e;
    }
}

function xam_all_classes($yearId)
{
    $stmt = db()->prepare("
        SELECT kelas, COUNT(*) as total_siswa
        FROM students
        WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas <> ''
        GROUP BY kelas
        ORDER BY kelas ASC
    ");
    $stmt->execute([(int) $yearId]);
    return $stmt->fetchAll();
}

function xam_students_by_class($yearId, $kelas)
{
    $stmt = db()->prepare("
        SELECT id, nis, nisn, nama, kelas, no_urut
        FROM students
        WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas = ?
        ORDER BY no_urut ASC, nama ASC
    ");
    $stmt->execute([(int) $yearId, $kelas]);
    return $stmt->fetchAll();
}

function xam_roman_month($month)
{
    $map = [1 => 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    $month = (int) $month;
    return $map[$month] ?? 'I';
}

function xam_compose_letter_number($manualNo, $letterCode, $letterDate)
{
    $manualNo = trim((string) $manualNo);
    $letterCode = trim((string) $letterCode);
    if ($manualNo === '' || $letterCode === '') {
        return '';
    }

    $ts = strtotime((string) $letterDate);
    if (!$ts) {
        $ts = time();
    }

    return $manualNo . '/' . $letterCode . '/' . xam_roman_month(date('n', $ts)) . '/' . date('Y', $ts);
}

function xam_default_username($examId, $student)
{
    return (string) random_int(100000, 999999);
}

function xam_default_password($student)
{
    $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    return substr(str_shuffle($chars), 0, 4);
}

function xam_h($value)
{
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES, 'UTF-8');
}

function xam_indo_date($date)
{
    if (!$date) return '-';
    $months = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    $ts = strtotime((string) $date);
    if (!$ts) return '-';
    return date('j', $ts) . ' ' . $months[(int) date('n', $ts)] . ' ' . date('Y', $ts);
}

/**
 * Generate/Verify a security signature for card verification.
 */
function xam_verify_signature($studentId, $examId, $letterNumber)
{
    return substr(hash_hmac('sha256', (int)$studentId . '|' . (int)$examId . '|' . (string)$letterNumber, app_secret('qr')), 0, 16);
}

function xam_verify_signature_matches($studentId, $examId, $letterNumber, $sig)
{
    $sig = (string)$sig;
    if ($sig === '') return false;
    $expected = xam_verify_signature($studentId, $examId, $letterNumber);
    if (hash_equals($expected, $sig)) {
        return true;
    }
    // Legacy fallback for previously printed cards (accepted only when DB record is active & valid)
    $legacySecret = DB_NAME . '|' . DB_USER . '|' . DB_PASS;
    $legacyExpected = substr(hash_hmac('sha256', (int)$studentId . '|' . (int)$examId . '|' . (string)$letterNumber, $legacySecret), 0, 16);
    return hash_equals($legacyExpected, $sig);
}

function absoluteBaseUrl()
{
    $protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' || $_SERVER['SERVER_PORT'] == 443) ? "https://" : "http://";
    $host = $_SERVER['HTTP_HOST'];
    return $protocol . $host . BASE_URL;
}

/**
 * Resolve exam card template path on disk.
 * Handles database paths, relative paths, Windows/Linux separators, and file discovery fallback.
 */
function xam_resolve_template_path($cardTemplate, $examId = 0)
{
    $root = realpath(__DIR__ . '/../../../') ?: dirname(dirname(dirname(__DIR__)));

    // 1. Try exact path if provided
    if (!empty($cardTemplate)) {
        $clean = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, ltrim($cardTemplate, '/\\'));
        $full = $root . DIRECTORY_SEPARATOR . $clean;
        if (file_exists($full)) {
            return $full;
        }
    }

    // 2. Fallback: search for template file matching exam id in uploads/templates/
    if ($examId > 0) {
        $uploadDir = __DIR__ . '/../uploads/templates';
        if (is_dir($uploadDir)) {
            $files = glob($uploadDir . '/template_' . (int)$examId . '_*.{png,jpg,jpeg,PNG,JPG,JPEG}', GLOB_BRACE);
            if (!empty($files)) {
                // Pick newest file
                usort($files, function($a, $b) { return filemtime($b) - filemtime($a); });
                $resolved = $files[0];

                // Auto-heal the database record if possible
                try {
                    $rel = 'modules/e-xam-card/uploads/templates/' . basename($resolved);
                    db()->prepare("UPDATE xam_exams SET card_template = ? WHERE id = ?")->execute([$rel, (int)$examId]);
                } catch (Exception $e) {}

                return $resolved;
            }
        }
    }

    return '';
}

/**
 * SQL condition for active students synced with Portal Admin.
 */
function xam_active_student_sql($tableAlias = 's')
{
    $p = ($tableAlias !== '' && $tableAlias !== null) ? "{$tableAlias}." : "";
    return "{$p}status = 1 AND ({$p}status_siswa = 'Aktif' OR {$p}status_siswa IS NULL OR {$p}status_siswa = '')";
}

/**
 * Get latest active student record info (class, photo, name, nisn) by NIS.
 * When $activeOnly is true (default), strictly filters by target/active academic year and active status.
 */
function xam_get_latest_student_info($nis, $preferredYearId = 0, $activeOnly = true)
{
    if (empty($nis)) return null;
    try {
        $activeYear = get_active_academic_year();
        $targetYearId = $preferredYearId > 0 ? (int)$preferredYearId : (int)($activeYear['id'] ?? 0);

        $params = [$nis];
        if ($activeOnly) {
            $sql = "
                SELECT id, nama, nis, nisn, kelas, foto_path, academic_year_id, tanggal_lahir
                FROM students
                WHERE nis = ?
                  AND status = 1
                  AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
            ";
            if ($targetYearId > 0) {
                $sql .= " AND academic_year_id = ?";
                $params[] = $targetYearId;
            }
            $sql .= " ORDER BY academic_year_id DESC, id DESC LIMIT 1";
        } else {
            $sql = "
                SELECT id, nama, nis, nisn, kelas, foto_path, academic_year_id, tanggal_lahir
                FROM students
                WHERE nis = ? AND status = 1
            ";
            if ($targetYearId > 0) {
                $sql .= " ORDER BY (academic_year_id = ?) DESC, academic_year_id DESC, id DESC LIMIT 1";
                $params[] = $targetYearId;
            } else {
                $sql .= " ORDER BY academic_year_id DESC, id DESC LIMIT 1";
            }
        }
        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetch() ?: null;
    } catch (PDOException $e) {
        return null;
    }
}

/**
 * Resolve student photo on disk and return full path and web URL.
 * Checks student's foto_path and common photo upload paths by NIS.
 */
function xam_resolve_student_photo($fotoPath = '', $nis = '')
{
    $root = realpath(__DIR__ . '/../../../') ?: dirname(dirname(dirname(__DIR__)));
    $normRoot = str_replace('\\', '/', $root);

    // 1. Direct path from database
    if (!empty($fotoPath)) {
        $clean = str_replace(['/', '\\'], DIRECTORY_SEPARATOR, ltrim($fotoPath, '/\\'));
        $full = $root . DIRECTORY_SEPARATOR . $clean;
        if (file_exists($full)) {
            $normFull = str_replace('\\', '/', realpath($full) ?: $full);
            $rel = (strpos($normFull, $normRoot) === 0) ? substr($normFull, strlen($normRoot)) : $clean;
            return [
                'full_path' => $full,
                'web_url' => BASE_URL . ltrim($rel, '/')
            ];
        }
    }

    // 2. Fallback search by NIS in uploads/students/ folders
    if (!empty($nis)) {
        $cleanNis = preg_replace('/[^A-Za-z0-9_-]/', '', $nis);
        $candidates = [
            'uploads/students/photos/' . $cleanNis . '.jpg',
            'uploads/students/photos/' . $cleanNis . '.png',
            'uploads/students/photos/' . $cleanNis . '.jpeg',
            'uploads/students/photos/' . $cleanNis . '.webp',
            'uploads/students/' . $cleanNis . '.jpg',
            'uploads/students/' . $cleanNis . '.png',
            'uploads/students/' . $cleanNis . '.jpeg',
            'uploads/students/' . $cleanNis . '.webp',
            'uploads/students/graduation/' . $cleanNis . '.png',
            'uploads/students/graduation/' . $cleanNis . '.jpg',
        ];

        foreach ($candidates as $cand) {
            $full = $root . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $cand);
            if (file_exists($full)) {
                return [
                    'full_path' => $full,
                    'web_url' => BASE_URL . ltrim($cand, '/')
                ];
            }
        }
    }

    return null;
}


