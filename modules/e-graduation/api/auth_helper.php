<?php
/**
 * E-Graduation authentication helper.
 */

function grad_auth()
{
    $token = get_bearer_token(true);

    if (empty($token)) {
        json_response(401, false, 'Token required');
    }

    $stmt = db()->prepare("
        SELECT u.id as user_id, u.username, u.nama_lengkap, u.role, u.avatar
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1
    ");
    $stmt->execute([$token]);
    $user = $stmt->fetch();

    if (!$user) {
        json_response(401, false, 'Session expired or user inactive');
    }

    $roleLower = strtolower($user['role']);
    $isSuperadmin = ($roleLower === 'superadmin');
    $hasModulePerm = $isSuperadmin || portal_has_permission($user, 'module_e-graduation');

    $user['can_manage_graduation'] = $isSuperadmin || ($roleLower === 'user' && $hasModulePerm);
    $user['graduation_role'] = $user['can_manage_graduation'] ? 'admin' : 'viewer';
    $user['scoped_classes'] = [];

    if (!$user['can_manage_graduation']) {
        $stmt = db()->prepare("
            SELECT access_role, kelas
            FROM grad_teacher_access
            WHERE user_id = ? AND status = 1
        ");
        $stmt->execute([$user['user_id']]);
        $access = $stmt->fetchAll();
        if ($access) {
            $hasAdminRow = false;
            foreach ($access as $row) {
                if (strtolower(trim((string) ($row['access_role'] ?? ''))) === 'admin') {
                    $hasAdminRow = true;
                    break;
                }
            }
            if ($hasAdminRow) {
                $user['can_manage_graduation'] = true;
                $user['graduation_role'] = 'admin';
                $user['scoped_classes'] = [];
            } else {
                $user['graduation_role'] = $access[0]['access_role'] ?: 'wali_kelas';
                $user['scoped_classes'] = array_values(array_unique(array_filter(array_map(function ($row) {
                    return trim((string) ($row['kelas'] ?? ''));
                }, $access))));
                if (empty($user['scoped_classes'])) {
                    json_response(403, false, 'Akses ditolak. Kelas wali belum diatur pada Akses Modul E-Graduation.');
                }
            }
        } else {
            json_response(403, false, 'Akses ditolak. Anda belum terdaftar dalam Akses Modul E-Graduation.');
        }
    }
    return $user;
}

/**
 * Ensure grad_teacher_access.access_role supports 'admin' in addition to 'wali_kelas'.
 */
function grad_ensure_access_role_schema()
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;
    try {
        $stmt = db()->query("SHOW COLUMNS FROM grad_teacher_access LIKE 'access_role'");
        $col = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : null;
        if ($col) {
            $type = strtolower((string) ($col['Type'] ?? ''));
            if (strpos($type, 'enum(') === 0 && strpos($type, "'admin'") === false) {
                db()->exec("ALTER TABLE grad_teacher_access MODIFY COLUMN access_role VARCHAR(50) NOT NULL DEFAULT 'wali_kelas'");
            }
        }
    } catch (Exception $e) {
        // Ignore if schema check fails; save will report any DB error clearly.
    }
}

function grad_require_manage()
{
    $user = grad_auth();
    if (empty($user['can_manage_graduation'])) {
        json_response(403, false, 'Akses ditolak. Hanya admin yang dapat mengubah data.');
    }
    return $user;
}

function grad_active_year_id()
{
    $active = get_active_academic_year();
    $id = (int) ($active['id'] ?? 0);
    if ($id <= 0) {
        json_response(400, false, 'Aktifkan tahun ajaran terlebih dahulu.');
    }
    return $id;
}

function grad_can_access_class($user, $kelas)
{
    $kelasClean = trim((string) $kelas);
    if (!grad_is_grade12_class($kelasClean)) {
        return false;
    }
    if (!empty($user['can_manage_graduation'])) {
        return true;
    }
    $kelasLower = strtolower($kelasClean);
    foreach (($user['scoped_classes'] ?? []) as $sc) {
        if (strtolower(trim((string) $sc)) === $kelasLower) {
            return true;
        }
    }
    return false;
}

function grad_require_class_access($user, $kelas)
{
    if (!grad_can_access_class($user, $kelas)) {
        json_response(403, false, 'Akses kelas ditolak.');
    }
}

/**
 * Returns SQL condition for selecting only Grade 12 (kelas 12 / tingkat akhir).
 */
function grad_grade12_sql_condition($tableAlias = '')
{
    $col = ($tableAlias !== '' && $tableAlias !== null) ? "TRIM({$tableAlias}.kelas)" : "TRIM(kelas)";
    return "({$col} LIKE '12.%' OR {$col} LIKE '12-%' OR {$col} LIKE '12 %' OR {$col} = '12' OR {$col} LIKE 'XII%' OR {$col} LIKE 'xii%' OR {$col} REGEXP '^(12|XII)([^0-9]|$)')";
}

/**
 * Returns SQL condition for active students synced with Portal Admin.
 */
function grad_active_student_sql($tableAlias = 's')
{
    $p = ($tableAlias !== '' && $tableAlias !== null) ? "{$tableAlias}." : "";
    return "{$p}status = 1 AND ({$p}status_siswa = 'Aktif' OR {$p}status_siswa IS NULL OR {$p}status_siswa = '')";
}

/**
 * Automatically deactivate stale grad_student_accounts rows whose student is no longer
 * an active Grade 12 student in the active academic year.
 */
function grad_sync_stale_accounts($academicYearId)
{
    static $syncedYears = [];
    $yid = (int) $academicYearId;
    if ($yid <= 0 || isset($syncedYears[$yid])) {
        return;
    }
    $syncedYears[$yid] = true;
    try {
        $grade12Sql = grad_grade12_sql_condition('s');
        $activeStuSql = grad_active_student_sql('s');
        $stmt = db()->prepare("
            UPDATE grad_student_accounts a
            LEFT JOIN students s
              ON s.id = a.student_id
             AND s.academic_year_id = a.academic_year_id
             AND {$activeStuSql}
             AND {$grade12Sql}
            SET a.status = 0
            WHERE a.academic_year_id = ?
              AND a.status = 1
              AND s.id IS NULL
        ");
        $stmt->execute([$yid]);
    } catch (Exception $e) {}
}

/**
 * Ensure grad_student_statuses table exists for per-student graduation status (LULUS / TIDAK LULUS / Belum Ditetapkan).
 */
function grad_ensure_status_schema()
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;
    try {
        db()->exec("
            CREATE TABLE IF NOT EXISTS `grad_student_statuses` (
                `id` INT AUTO_INCREMENT PRIMARY KEY,
                `academic_year_id` INT NOT NULL,
                `student_id` INT NOT NULL,
                `graduation_status` ENUM('belum_ditetapkan', 'lulus', 'tidak_lulus') NOT NULL DEFAULT 'belum_ditetapkan',
                `notes` VARCHAR(255) NULL,
                `updated_by` INT NULL,
                `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY `uk_grad_status_year_student` (`academic_year_id`, `student_id`),
                INDEX `idx_grad_status_year_status` (`academic_year_id`, `graduation_status`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
    } catch (Exception $e) {
        // Ignore if creation fails; queries will report clearly.
    }
}

/**
 * Validates if a class name is Grade 12.
 */
function grad_is_grade12_class($kelas)
{
    $clean = trim((string) $kelas);
    if ($clean === '') {
        return false;
    }
    return (bool) preg_match('/^(12|XII)([^0-9]|$)/i', $clean);
}
