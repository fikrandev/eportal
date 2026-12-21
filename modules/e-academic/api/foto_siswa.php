<?php
/**
 * E-Academic — Foto Siswa API (Read-only gallery with RBAC & homeroom scoping)
 * Uses Portal Admin's `students.foto_path` convention (`uploads/students/photos/...`).
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/module_rbac.php';

$user = acad_auth();
$rbac = module_rbac_resolve('e-academic', $user);
$action = $_GET['action'] ?? 'list';

if ($action !== 'list') {
    json_response(400, false, 'Action tidak valid.');
}

module_rbac_require_view($rbac, 'foto_siswa');

try {
    $pdo = db();
    $activeYear = get_active_academic_year();
    $ayId = (int)($activeYear['id'] ?? 0);
    if ($ayId <= 0) {
        json_response(200, true, 'OK', [
            'items' => [],
            'total' => 0,
            'total_all' => 0,
            'total_with_photo' => 0,
            'classes' => [],
        ]);
    }

    $scope = module_rbac_scope($rbac, 'foto_siswa');
    $homeroomClasses = array_values(array_filter(array_map(function ($c) {
        return strtolower(trim((string)$c));
    }, $rbac['homeroom_classes'] ?? [])));

    if ($scope === 'homeroom' && empty($homeroomClasses)) {
        json_response(200, true, 'OK', [
            'items' => [],
            'total' => 0,
            'total_all' => 0,
            'total_with_photo' => 0,
            'classes' => [],
        ]);
    }

    $baseWhere = "s.academic_year_id = ? AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')";
    $baseParams = [$ayId];
    if ($scope === 'homeroom') {
        $ph = implode(',', array_fill(0, count($homeroomClasses), '?'));
        $baseWhere .= " AND LOWER(TRIM(s.kelas)) IN ($ph)";
        $baseParams = array_merge($baseParams, $homeroomClasses);
    }

    // Classes list within scope
    $stCls = $pdo->prepare("SELECT DISTINCT s.kelas FROM students s WHERE {$baseWhere} AND s.kelas IS NOT NULL AND TRIM(s.kelas) <> '' ORDER BY s.kelas ASC");
    $stCls->execute($baseParams);
    $classes = $stCls->fetchAll(PDO::FETCH_COLUMN);

    // Totals within scope
    $stTot = $pdo->prepare("
        SELECT COUNT(*) AS total_all,
               SUM(CASE WHEN s.foto_path IS NOT NULL AND TRIM(s.foto_path) <> '' THEN 1 ELSE 0 END) AS total_with_photo
        FROM students s
        WHERE {$baseWhere}
    ");
    $stTot->execute($baseParams);
    $totRow = $stTot->fetch(PDO::FETCH_ASSOC) ?: [];

    // Filtered items
    $where = $baseWhere;
    $params = $baseParams;
    $kelasFilter = trim((string)($_GET['kelas'] ?? ''));
    $search = trim((string)($_GET['search'] ?? ''));
    $filter = trim((string)($_GET['filter'] ?? 'all'));

    if ($kelasFilter !== '') {
        $where .= " AND LOWER(TRIM(s.kelas)) = LOWER(TRIM(?))";
        $params[] = $kelasFilter;
    }
    if ($search !== '') {
        $like = '%' . $search . '%';
        $where .= " AND (s.nama LIKE ? OR s.nis LIKE ? OR s.nisn LIKE ? OR s.kelas LIKE ?)";
        array_push($params, $like, $like, $like, $like);
    }
    if ($filter === 'has_photo') {
        $where .= " AND s.foto_path IS NOT NULL AND TRIM(s.foto_path) <> ''";
    } elseif ($filter === 'no_photo') {
        $where .= " AND (s.foto_path IS NULL OR TRIM(s.foto_path) = '')";
    }

    $st = $pdo->prepare("
        SELECT s.id, s.nis, s.nisn, s.nama, s.jenis_kelamin, s.kelas, s.foto_path
        FROM students s
        WHERE {$where}
        ORDER BY s.kelas ASC, s.no_urut ASC, s.nama ASC
    ");
    $st->execute($params);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    $items = [];
    foreach ($rows as $r) {
        $fp = trim((string)($r['foto_path'] ?? ''));
        $fotoUrl = '';
        if ($fp !== '') {
            $fotoUrl = preg_match('/^https?:\/\//i', $fp)
                ? $fp
                : BASE_URL . ltrim(str_replace('\\', '/', $fp), '/');
        }
        $items[] = [
            'id' => (int)$r['id'],
            'nis' => (string)($r['nis'] ?? ''),
            'nisn' => (string)($r['nisn'] ?? ''),
            'nama' => (string)($r['nama'] ?? ''),
            'jenis_kelamin' => (string)($r['jenis_kelamin'] ?? ''),
            'kelas' => (string)($r['kelas'] ?? ''),
            'foto_path' => $fp,
            'foto_url' => $fotoUrl,
            'has_photo' => $fp !== '',
        ];
    }

    json_response(200, true, 'OK', [
        'items' => $items,
        'total' => count($items),
        'total_all' => (int)($totRow['total_all'] ?? 0),
        'total_with_photo' => (int)($totRow['total_with_photo'] ?? 0),
        'classes' => $classes,
    ]);
} catch (PDOException $e) {
    json_response(500, false, 'Server error: ' . $e->getMessage());
}
