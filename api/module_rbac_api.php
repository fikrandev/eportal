<?php
/**
 * Shared Per-Module RBAC Management API
 * Endpoint: /api/module_rbac_api.php?module=<module_key>&action=<action>
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/module_rbac.php';

function mrbac_auth_user()
{
    $token = get_bearer_token(true);
    if (empty($token)) {
        json_response(401, false, 'Token diperlukan.');
    }
    $stmt = db()->prepare("
        SELECT u.id as user_id, u.username, u.nama_lengkap, u.role, u.avatar
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1
        LIMIT 1
    ");
    $stmt->execute([$token]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$user) {
        json_response(401, false, 'Sesi tidak valid atau telah berakhir.');
    }
    return $user;
}

$moduleKey = sanitize($_GET['module'] ?? '');
$action = sanitize($_GET['action'] ?? '');

$catalog = module_rbac_catalog($moduleKey);
if (!$catalog) {
    json_response(400, false, 'Module tidak dikenal.');
}

$user = mrbac_auth_user();
$rbac = module_rbac_resolve($moduleKey, $user);

if ($action === 'me') {
    json_response(200, true, 'OK', $rbac);
}

// All management endpoints require superadmin OR explicit edit permission on the module's access menu
$canManage = !empty($rbac['is_superadmin']) || !empty($rbac['can_manage_rbac']) || ($user['role'] ?? '') === 'superadmin';
if (!$canManage) {
    json_response(403, false, 'Akses ditolak. Hanya Superadmin atau admin berwenang yang dapat mengatur Akses Role modul ini.');
}

switch ($action) {
    case 'matrix':
        mrbac_get_matrix($moduleKey, $catalog);
        break;
    case 'save_matrix':
        mrbac_save_matrix($moduleKey, $catalog);
        break;
    case 'save_role':
        mrbac_save_role($moduleKey, $catalog);
        break;
    case 'delete_role':
        mrbac_delete_role($moduleKey);
        break;
    case 'assign_user':
        mrbac_assign_user($moduleKey, $user);
        break;
    case 'search_students':
        mrbac_search_students($moduleKey, $catalog);
        break;
    case 'assign_student':
        mrbac_assign_student($moduleKey, $catalog, $user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function mrbac_get_matrix($moduleKey, $catalog)
{
    try {
        module_rbac_ensure_seeded($moduleKey);
        $pdo = db();
        $supportsStudents = !empty($catalog['supports_students']);

        $stR = $pdo->prepare("
            SELECT r.*,
                   (SELECT COUNT(*) FROM module_rbac_user_roles ur WHERE ur.role_id = r.id)
                   + (SELECT COUNT(*) FROM module_rbac_student_roles sr WHERE sr.role_id = r.id) AS user_count
            FROM module_rbac_roles r
            WHERE r.module_key = ?
            ORDER BY r.is_locked DESC, r.is_admin_role DESC, r.id ASC
        ");
        $stR->execute([$moduleKey]);
        $roles = $stR->fetchAll(PDO::FETCH_ASSOC) ?: [];

        $stP = $pdo->prepare("
            SELECT p.role_id, p.menu_key, p.can_view, p.can_edit, p.data_scope
            FROM module_rbac_permissions p
            JOIN module_rbac_roles r ON r.id = p.role_id
            WHERE r.module_key = ?
        ");
        $stP->execute([$moduleKey]);
        $permByRole = [];
        foreach ($stP->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $rid = (int) $row['role_id'];
            $permByRole[$rid][$row['menu_key']] = [
                'can_view'   => (int) $row['can_view'],
                'can_edit'   => (int) $row['can_edit'],
                'data_scope' => (string) $row['data_scope'],
            ];
        }

        foreach ($roles as &$r) {
            $rid = (int) $r['id'];
            $r['id'] = $rid;
            $r['is_locked'] = (int) $r['is_locked'];
            $r['is_admin_role'] = (int) $r['is_admin_role'];
            $r['user_count'] = (int) $r['user_count'];
            $r['permissions'] = $permByRole[$rid] ?? [];
        }
        unset($r);

        // Load active staff/teachers + homeroom classes + assigned role in this module
        $stU = $pdo->prepare("
            SELECT u.id, u.username, u.nama_lengkap, u.role AS portal_role, u.jabatan, u.tupoksi,
                   ur.role_id AS assigned_role_id,
                   mr.nama AS assigned_role_name,
                   mr.slug AS assigned_role_slug
            FROM users u
            LEFT JOIN module_rbac_user_roles ur ON ur.user_id = u.id AND ur.module_key = ?
            LEFT JOIN module_rbac_roles mr ON mr.id = ur.role_id
            WHERE u.status = 1 AND u.role NOT IN ('siswa', 'orangtua')
            ORDER BY u.nama_lengkap ASC
        ");
        $stU->execute([$moduleKey]);
        $users = $stU->fetchAll(PDO::FETCH_ASSOC) ?: [];

        // Map homeroom classes once
        $homeroomMap = [];
        try {
            $stH = $pdo->query("SELECT wali_kelas_id, nama_kelas FROM ref_kelas WHERE wali_kelas_id IS NOT NULL ORDER BY nama_kelas ASC");
            foreach ($stH->fetchAll(PDO::FETCH_ASSOC) as $hr) {
                $wid = (int) $hr['wali_kelas_id'];
                $homeroomMap[$wid][] = $hr['nama_kelas'];
            }
        } catch (Exception $e) {}

        foreach ($users as &$u) {
            $uid = (int) $u['id'];
            $u['id'] = $uid;
            $u['assigned_role_id'] = $u['assigned_role_id'] ? (int) $u['assigned_role_id'] : null;
            $u['homeroom_classes'] = $homeroomMap[$uid] ?? [];
        }
        unset($u);

        $studentsAssigned = [];
        if ($supportsStudents) {
            try {
                $activeYear = get_active_academic_year();
                $activeYearId = (int)($activeYear['id'] ?? 0);
                $stS = $pdo->prepare("
                    SELECT sr.student_id, sr.nis, sr.role_id AS assigned_role_id,
                           mr.nama AS assigned_role_name, mr.slug AS assigned_role_slug,
                           COALESCE(s_cur.id, s_any.id, sr.student_id) AS resolved_student_id,
                           COALESCE(s_cur.nama, s_any.nama, sr.nis) AS nama,
                           COALESCE(s_cur.kelas, s_any.kelas, '-') AS kelas
                    FROM module_rbac_student_roles sr
                    JOIN module_rbac_roles mr ON mr.id = sr.role_id
                    LEFT JOIN students s_cur ON s_cur.nis = sr.nis AND s_cur.academic_year_id = ? AND s_cur.status = 1
                    LEFT JOIN students s_any ON s_any.id = (
                        SELECT s2.id FROM students s2 WHERE s2.nis = sr.nis ORDER BY s2.academic_year_id DESC, s2.id DESC LIMIT 1
                    )
                    WHERE sr.module_key = ?
                    ORDER BY kelas ASC, nama ASC
                ");
                $stS->execute([$activeYearId, $moduleKey]);
                foreach ($stS->fetchAll(PDO::FETCH_ASSOC) as $sr) {
                    $studentsAssigned[] = [
                        'student_id'         => (int)$sr['resolved_student_id'],
                        'nis'                => (string)$sr['nis'],
                        'nama'               => (string)$sr['nama'],
                        'kelas'              => (string)$sr['kelas'],
                        'assigned_role_id'   => (int)$sr['assigned_role_id'],
                        'assigned_role_name' => (string)$sr['assigned_role_name'],
                        'assigned_role_slug' => (string)$sr['assigned_role_slug'],
                    ];
                }
            } catch (Exception $e) {}
        }

        json_response(200, true, 'OK', [
            'module_key'        => $moduleKey,
            'module_name'       => $catalog['name'],
            'menus'             => $catalog['menus'],
            'roles'             => $roles,
            'users'             => $users,
            'supports_students' => $supportsStudents,
            'students_assigned' => $studentsAssigned,
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

function mrbac_save_matrix($moduleKey, $catalog)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $matrix = $input['matrix'] ?? [];
    if (!is_array($matrix) || empty($matrix)) {
        json_response(400, false, 'Data matriks hak akses kosong.');
    }

    $validMenus = [];
    foreach ($catalog['menus'] as $m) {
        $validMenus[$m['key']] = $m;
    }

    try {
        $pdo = db();
        $stRoles = $pdo->prepare("SELECT id FROM module_rbac_roles WHERE module_key = ?");
        $stRoles->execute([$moduleKey]);
        $validRoleIds = array_map('intval', $stRoles->fetchAll(PDO::FETCH_COLUMN));

        $pdo->beginTransaction();
        $upsert = $pdo->prepare("
            INSERT INTO module_rbac_permissions (role_id, menu_key, can_view, can_edit, data_scope)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                can_view = VALUES(can_view),
                can_edit = VALUES(can_edit),
                data_scope = VALUES(data_scope)
        ");

        foreach ($matrix as $roleIdRaw => $perms) {
            $roleId = (int) $roleIdRaw;
            if (!in_array($roleId, $validRoleIds, true) || !is_array($perms)) {
                continue;
            }
            foreach ($perms as $menuKey => $p) {
                if (!isset($validMenus[$menuKey]) || !is_array($p)) {
                    continue;
                }
                $canEdit = !empty($p['can_edit']) ? 1 : 0;
                $canView = ($canEdit === 1 || !empty($p['can_view'])) ? 1 : 0;
                $allowedScopes = $validMenus[$menuKey]['scopes'] ?? ['all'];
                $scope = (string) ($p['data_scope'] ?? 'all');
                if (!in_array($scope, $allowedScopes, true)) {
                    $scope = $allowedScopes[0] ?? 'all';
                }
                $upsert->execute([$roleId, $menuKey, $canView, $canEdit, $scope]);
            }
        }

        $pdo->commit();
        json_response(200, true, 'Matriks hak akses role berhasil disimpan.');
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Gagal menyimpan matriks: ' . $e->getMessage());
    }
}

function mrbac_save_role($moduleKey, $catalog)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = (int) ($input['id'] ?? 0);
    $nama = trim((string) ($input['nama'] ?? ''));
    $deskripsi = trim((string) ($input['deskripsi'] ?? ''));
    $isAdminRole = !empty($input['is_admin_role']) ? 1 : 0;

    if ($nama === '') {
        json_response(400, false, 'Nama role wajib diisi.');
    }

    try {
        $pdo = db();
        if ($id > 0) {
            $chk = $pdo->prepare("SELECT id, is_locked FROM module_rbac_roles WHERE id = ? AND module_key = ? LIMIT 1");
            $chk->execute([$id, $moduleKey]);
            $row = $chk->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                json_response(404, false, 'Role tidak ditemukan.');
            }
            $pdo->prepare("UPDATE module_rbac_roles SET nama = ?, deskripsi = ?, is_admin_role = ? WHERE id = ?")
                ->execute([$nama, $deskripsi ?: null, $isAdminRole, $id]);
            json_response(200, true, 'Role berhasil diperbarui.', ['id' => $id]);
        } else {
            $slugBase = strtolower(preg_replace('/[^a-z0-9]+/i', '_', $nama));
            $slugBase = trim($slugBase, '_') ?: 'role';
            $slug = $slugBase . '_' . substr(uniqid(), -4);

            $pdo->beginTransaction();
            $pdo->prepare("
                INSERT INTO module_rbac_roles (module_key, slug, nama, deskripsi, is_admin_role, is_locked)
                VALUES (?, ?, ?, ?, ?, 0)
            ")->execute([$moduleKey, $slug, $nama, $deskripsi ?: null, $isAdminRole]);
            $newId = (int) $pdo->lastInsertId();

            $insP = $pdo->prepare("
                INSERT INTO module_rbac_permissions (role_id, menu_key, can_view, can_edit, data_scope)
                VALUES (?, ?, ?, ?, ?)
            ");
            foreach ($catalog['menus'] as $m) {
                $defV = ($m['key'] === 'dashboard') ? 1 : 0;
                $insP->execute([$newId, $m['key'], $defV, 0, 'all']);
            }
            $pdo->commit();
            json_response(200, true, "Role '{$nama}' berhasil ditambahkan.", ['id' => $newId]);
        }
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

function mrbac_delete_role($moduleKey)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = (int) ($input['id'] ?? 0);
    if ($id <= 0) {
        json_response(400, false, 'ID role tidak valid.');
    }

    try {
        $pdo = db();
        $chk = $pdo->prepare("SELECT id, nama, is_locked FROM module_rbac_roles WHERE id = ? AND module_key = ? LIMIT 1");
        $chk->execute([$id, $moduleKey]);
        $row = $chk->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            json_response(404, false, 'Role tidak ditemukan.');
        }
        if ((int) $row['is_locked'] === 1) {
            json_response(400, false, 'Role bawaan (Admin / Guru) tidak dapat dihapus.');
        }

        $pdo->beginTransaction();
        $pdo->prepare("DELETE FROM module_rbac_user_roles WHERE role_id = ? AND module_key = ?")->execute([$id, $moduleKey]);
        $pdo->prepare("DELETE FROM module_rbac_student_roles WHERE role_id = ? AND module_key = ?")->execute([$id, $moduleKey]);
        $pdo->prepare("DELETE FROM module_rbac_permissions WHERE role_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM module_rbac_roles WHERE id = ? AND module_key = ?")->execute([$id, $moduleKey]);
        $pdo->commit();
        json_response(200, true, "Role '{$row['nama']}' berhasil dihapus.");
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

function mrbac_assign_user($moduleKey, $actor)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $targetUserId = (int) ($input['user_id'] ?? 0);
    $roleId = (int) ($input['role_id'] ?? 0);

    if ($targetUserId <= 0) {
        json_response(400, false, 'ID pengguna tidak valid.');
    }

    try {
        $pdo = db();
        if ($roleId <= 0) {
            $pdo->prepare("DELETE FROM module_rbac_user_roles WHERE module_key = ? AND user_id = ?")
                ->execute([$moduleKey, $targetUserId]);
            json_response(200, true, 'Role pengguna dikembalikan ke default.');
        }

        $chk = $pdo->prepare("SELECT id, nama FROM module_rbac_roles WHERE id = ? AND module_key = ? LIMIT 1");
        $chk->execute([$roleId, $moduleKey]);
        $r = $chk->fetch(PDO::FETCH_ASSOC);
        if (!$r) {
            json_response(404, false, 'Role tidak ditemukan pada modul ini.');
        }

        $pdo->prepare("
            INSERT INTO module_rbac_user_roles (module_key, user_id, role_id, updated_by, updated_at)
            VALUES (?, ?, ?, ?, NOW())
            ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), updated_by = VALUES(updated_by), updated_at = NOW()
        ")->execute([$moduleKey, $targetUserId, $roleId, (int) $actor['user_id']]);

        json_response(200, true, "Role pengguna berhasil diubah menjadi {$r['nama']}.");
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

function mrbac_search_students($moduleKey, $catalog)
{
    if (empty($catalog['supports_students'])) {
        json_response(400, false, 'Modul ini tidak mendukung akses murid.');
    }

    $q = trim((string)($_GET['q'] ?? ''));
    $kelas = trim((string)($_GET['kelas'] ?? ''));

    try {
        module_rbac_ensure_schema();
        $pdo = db();
        $activeYear = get_active_academic_year();
        $activeYearId = (int)($activeYear['id'] ?? 0);

        $where = ["s.status = 1", "(s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')"];
        $params = [$moduleKey];
        if ($activeYearId > 0) {
            $where[] = "s.academic_year_id = ?";
            $params[] = $activeYearId;
        }
        if ($kelas !== '') {
            $where[] = "s.kelas = ?";
            $params[] = $kelas;
        }
        if ($q !== '') {
            $where[] = "(s.nama LIKE ? OR s.nis LIKE ? OR s.kelas LIKE ?)";
            $like = '%' . $q . '%';
            array_push($params, $like, $like, $like);
        }

        $sql = "
            SELECT s.id AS student_id, s.nis, s.nama, s.kelas,
                   sr.role_id AS assigned_role_id,
                   mr.nama AS assigned_role_name
            FROM students s
            LEFT JOIN module_rbac_student_roles sr ON sr.nis = s.nis AND sr.module_key = ?
            LEFT JOIN module_rbac_roles mr ON mr.id = sr.role_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY s.kelas ASC, s.nama ASC
            LIMIT 40
        ";
        $st = $pdo->prepare($sql);
        $st->execute($params);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC) ?: [];
        foreach ($rows as &$row) {
            $row['student_id'] = (int)$row['student_id'];
            $row['assigned_role_id'] = $row['assigned_role_id'] ? (int)$row['assigned_role_id'] : null;
        }
        unset($row);

        json_response(200, true, 'OK', $rows);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

function mrbac_assign_student($moduleKey, $catalog, $actor)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    if (empty($catalog['supports_students'])) {
        json_response(400, false, 'Modul ini tidak mendukung akses murid.');
    }

    $input = get_input();
    $studentId = (int)($input['student_id'] ?? 0);
    $nis = trim((string)($input['nis'] ?? ''));
    $roleId = (int)($input['role_id'] ?? 0);

    try {
        module_rbac_ensure_schema();
        $pdo = db();

        if ($nis === '' && $studentId > 0) {
            $stN = $pdo->prepare("SELECT nis FROM students WHERE id = ? LIMIT 1");
            $stN->execute([$studentId]);
            $nis = trim((string)($stN->fetchColumn() ?: ''));
        }
        if ($nis === '') {
            json_response(400, false, 'Data murid (NIS) tidak valid.');
        }

        if ($roleId <= 0) {
            $pdo->prepare("DELETE FROM module_rbac_student_roles WHERE module_key = ? AND nis = ?")
                ->execute([$moduleKey, $nis]);
            json_response(200, true, 'Akses modul untuk murid telah dicabut.');
        }

        $chk = $pdo->prepare("SELECT id, nama FROM module_rbac_roles WHERE id = ? AND module_key = ? LIMIT 1");
        $chk->execute([$roleId, $moduleKey]);
        $r = $chk->fetch(PDO::FETCH_ASSOC);
        if (!$r) {
            json_response(404, false, 'Role tidak ditemukan pada modul ini.');
        }

        if ($studentId <= 0) {
            $stId = $pdo->prepare("SELECT id FROM students WHERE nis = ? ORDER BY academic_year_id DESC, id DESC LIMIT 1");
            $stId->execute([$nis]);
            $studentId = (int)($stId->fetchColumn() ?: 0);
        }

        $pdo->prepare("
            INSERT INTO module_rbac_student_roles (module_key, student_id, nis, role_id, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?, NOW())
            ON DUPLICATE KEY UPDATE
                student_id = VALUES(student_id),
                role_id = VALUES(role_id),
                updated_by = VALUES(updated_by),
                updated_at = NOW()
        ")->execute([$moduleKey, $studentId, $nis, $roleId, (int)$actor['user_id']]);

        json_response(200, true, "Akses murid berhasil ditetapkan sebagai {$r['nama']}.");
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}
