<?php
/**
 * E-Graduation teacher access API.
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        grad_require_manage();
        listAccess();
        break;
    case 'save':
        $actor = grad_require_manage();
        saveAccess($actor);
        break;
    case 'delete':
        $actor = grad_require_manage();
        deleteAccess($actor);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function listAccess()
{
    try {
        grad_ensure_access_role_schema();
        $yearId = grad_active_year_id();
        $accesses = db()->query("
            SELECT a.user_id, u.username, u.nama_lengkap, u.jabatan,
                   a.id as access_id, a.access_role, a.kelas, a.status as access_status
            FROM grad_teacher_access a
            JOIN users u ON u.id = a.user_id
            WHERE u.role = 'guru' AND u.status = 1
            ORDER BY (LOWER(a.access_role) = 'admin') DESC, u.nama_lengkap ASC
        ")->fetchAll();

        foreach ($accesses as &$row) {
            $role = strtolower(trim((string) ($row['access_role'] ?? 'wali_kelas')));
            $row['access_role'] = ($role === 'admin') ? 'admin' : 'wali_kelas';
        }
        unset($row);

        $teachers = db()->query("
            SELECT u.id, u.username, u.nama_lengkap, u.jabatan
            FROM users u
            WHERE u.role = 'guru' AND u.status = 1
            ORDER BY u.nama_lengkap ASC
        ")->fetchAll();

        $classes = accessClassesFromActiveStudents($yearId);

        json_response(200, true, 'Data akses berhasil dimuat.', [
            'accesses' => $accesses,
            'teachers' => $teachers,
            'classes' => $classes
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function saveAccess($actor)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $userId = isset($input['user_id']) ? (int) $input['user_id'] : 0;
    $rawRole = strtolower(trim((string) sanitize($input['access_role'] ?? 'wali_kelas')));
    $accessRole = ($rawRole === 'admin') ? 'admin' : 'wali_kelas';
    $kelas = ($accessRole === 'admin') ? '' : trim((string) sanitize($input['kelas'] ?? ''));
    $status = isset($input['status']) ? (int) $input['status'] : 1;

    if ($userId <= 0) {
        json_response(400, false, 'Guru wajib dipilih.');
    }

    if ($accessRole === 'wali_kelas' && $kelas === '') {
        json_response(400, false, 'Kelas wali wajib dipilih untuk akses Wali Kelas.');
    }

    // Cegah guru yang menjadi admin E-Graduation mengunci akses dirinya sendiri secara tidak sengaja
    if (
        strtolower((string) ($actor['role'] ?? '')) === 'guru'
        && (int) ($actor['user_id'] ?? 0) === $userId
        && ($accessRole !== 'admin' || !$status)
    ) {
        json_response(400, false, 'Anda tidak dapat menurunkan atau menonaktifkan akses Admin Anda sendiri.');
    }

    try {
        grad_ensure_access_role_schema();
        $yearId = grad_active_year_id();
        $stmt = db()->prepare("SELECT id FROM users WHERE id = ? AND role = 'guru' AND status = 1");
        $stmt->execute([$userId]);
        if (!$stmt->fetchColumn()) {
            json_response(404, false, 'Data guru tidak ditemukan atau tidak aktif.');
        }

        if ($accessRole === 'wali_kelas') {
            $allowedClasses = array_flip(array_map(function ($row) {
                return (string) ($row['kelas'] ?? '');
            }, accessClassesFromActiveStudents($yearId)));
            if (!isset($allowedClasses[$kelas]) || !grad_is_grade12_class($kelas)) {
                json_response(400, false, 'Kelas wali tidak valid. Pilih kelas 12 dari Data Siswa E-Graduation yang aktif.');
            }
        }

        $stmt = db()->prepare("
            INSERT INTO grad_teacher_access (user_id, access_role, kelas, status)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                access_role = VALUES(access_role),
                kelas = VALUES(kelas),
                status = VALUES(status)
        ");
        $stmt->execute([$userId, $accessRole, $kelas, $status ? 1 : 0]);

        if ($status) {
            if ($accessRole === 'admin') {
                notif_emit_safe([
                    'title' => '🛡️ Penugasan Admin E-Graduation',
                    'message' => 'Anda diberi akses penuh sebagai Admin pada modul E-Graduation.',
                    'link_url' => 'modules/e-graduation/',
                    'link_label' => 'Buka E-Graduation',
                    'source_module' => 'e-graduation',
                    'send_modal' => 1,
                    'send_push' => 1,
                    'push_portal' => 'guru'
                ], [$userId], [], null);
            } else {
                notif_emit_safe([
                    'title' => '🎓 Penugasan Wali Kelas Kelulusan',
                    'message' => "Anda ditugaskan sebagai pengelola kelulusan (E-Graduation) untuk kelas {$kelas}.",
                    'link_url' => 'modules/e-graduation/',
                    'link_label' => 'Buka E-Graduation',
                    'source_module' => 'e-graduation',
                    'send_modal' => 1,
                    'send_push' => 1,
                    'push_portal' => 'guru'
                ], [$userId], [], null);
            }
        }

        json_response(200, true, $accessRole === 'admin' ? 'Akses Admin berhasil disimpan.' : 'Akses guru berhasil disimpan.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function deleteAccess($actor)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $userId = isset($input['user_id']) ? (int) $input['user_id'] : 0;
    if ($userId <= 0) {
        json_response(400, false, 'ID guru tidak valid.');
    }

    if (strtolower((string) ($actor['role'] ?? '')) === 'guru' && (int) ($actor['user_id'] ?? 0) === $userId) {
        json_response(400, false, 'Anda tidak dapat menghapus akses Admin Anda sendiri.');
    }

    try {
        $stmt = db()->prepare("DELETE FROM grad_teacher_access WHERE user_id = ?");
        $stmt->execute([$userId]);
        json_response(200, true, 'Akses berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function accessClassesFromActiveStudents($yearId)
{
    $grade12Sql = grad_grade12_sql_condition('s');
    $activeStuSql = grad_active_student_sql('s');
    $stmt = db()->prepare("
        SELECT s.kelas, COUNT(s.id) as total_siswa
        FROM students s
        WHERE s.academic_year_id = ? AND {$activeStuSql} AND s.kelas <> '' AND {$grade12Sql}
        GROUP BY s.kelas
        ORDER BY s.kelas ASC
    ");
    $stmt->execute([$yearId]);
    return $stmt->fetchAll();
}
