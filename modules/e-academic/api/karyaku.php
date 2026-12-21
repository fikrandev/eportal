<?php
/**
 * E-Academic — Karyaku (My Portofolio) API
 * Kelola Master Jenis Karya, Monitoring, Approval (Guru & Murid), Rekapitulasi & Cetak
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/karyaku_helper.php';

$user = acad_auth();
$rbac = $user['rbac'] ?? null;
$pdo = db();
karyaku_ensure_schema($pdo);

$action = $_GET['action'] ?? 'list';
$userId = (int)$user['user_id'];
$userName = (string)($user['nama_lengkap'] ?? $user['username'] ?? 'Admin');

$canView = !$rbac || module_rbac_can_view($rbac, 'karyaku');
$canEdit = !$rbac || module_rbac_can_edit($rbac, 'karyaku');
$scope = $rbac ? module_rbac_scope($rbac, 'karyaku') : 'all';
$isAdminRole = ($user['role'] === 'superadmin') || !empty($rbac['is_admin']) || (($user['acad_role'] ?? '') === 'admin_kurikulum');
$homeroomClasses = ($scope === 'homeroom')
    ? array_values(array_unique(array_filter(array_map('trim', $rbac['homeroom_classes'] ?? []))))
    : [];

switch ($action) {
    case 'meta':
        if (!$canView) json_response(403, false, 'Akses ditolak.');
        json_response(200, true, 'OK', [
            'jenis' => karyaku_list_jenis($pdo),
            'teachers' => karyaku_list_teachers($pdo),
            'classes' => $scope === 'homeroom' ? $homeroomClasses : karyaku_list_classes($pdo),
            'available_years' => $pdo->query("SELECT DISTINCT YEAR(COALESCE(NULLIF(tanggal_karya,'0000-00-00'), DATE(created_at))) AS yr FROM acad_karyaku ORDER BY yr DESC")->fetchAll(PDO::FETCH_COLUMN),
            'can_edit' => $canEdit && $scope !== 'homeroom',
            'is_admin' => $isAdminRole,
            'scope' => $scope,
            'homeroom_classes' => $homeroomClasses,
        ]);
        break;

    case 'students':
        if (!$canView) json_response(403, false, 'Akses ditolak.');
        $kelas = trim((string)($_GET['kelas'] ?? ''));
        json_response(200, true, 'OK', karyaku_list_students_by_class($pdo, $kelas));
        break;

    case 'list':
        if (!$canView) json_response(403, false, 'Akses ditolak.');
        $ownerType = trim((string)($_GET['owner_type'] ?? 'all')); // all | student | guru
        $status = trim((string)($_GET['status'] ?? 'all'));        // all | pending | approved | rejected
        $jenisId = (int)($_GET['jenis_id'] ?? 0);
        $kelas = trim((string)($_GET['kelas'] ?? ''));
        $tahun = trim((string)($_GET['tahun'] ?? ''));
        $tglAwal = trim((string)($_GET['tanggal_awal'] ?? ''));
        $tglAkhir = trim((string)($_GET['tanggal_akhir'] ?? ''));
        $q = trim((string)($_GET['q'] ?? ''));

        $w = ['1=1'];
        $p = [];

        if (preg_match('/^\d{4}$/', $tahun)) {
            $w[] = 'YEAR(COALESCE(NULLIF(k.tanggal_karya, "0000-00-00"), DATE(k.created_at))) = ?';
            $p[] = (int)$tahun;
        }
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $tglAwal)) {
            $w[] = 'COALESCE(NULLIF(k.tanggal_karya, "0000-00-00"), DATE(k.created_at)) >= ?';
            $p[] = $tglAwal;
        }
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $tglAkhir)) {
            $w[] = 'COALESCE(NULLIF(k.tanggal_karya, "0000-00-00"), DATE(k.created_at)) <= ?';
            $p[] = $tglAkhir;
        }

        if (in_array($ownerType, ['student', 'guru'], true)) {
            $w[] = 'k.owner_type = ?';
            $p[] = $ownerType;
        }
        if (in_array($status, ['pending', 'approved', 'rejected'], true)) {
            $w[] = 'k.status = ?';
            $p[] = $status;
        }
        if ($jenisId > 0) {
            $w[] = 'k.jenis_id = ?';
            $p[] = $jenisId;
        }

        // Enforce RBAC scope
        if ($scope === 'self' && !$isAdminRole) {
            $w[] = "((k.owner_type = 'guru' AND k.owner_id = ?) OR k.pembina_user_id = ? OR (k.status = 'approved' AND EXISTS (SELECT 1 FROM acad_karyaku_members km WHERE km.karyaku_id = k.id AND km.member_type = 'guru' AND km.member_id = ?)))";
            array_push($p, $userId, $userId, $userId);
        } elseif ($scope === 'homeroom' && !$isAdminRole) {
            if (empty($homeroomClasses)) {
                $w[] = '1=0';
            } else {
                $phH = implode(',', array_fill(0, count($homeroomClasses), '?'));
                $w[] = "k.owner_type = 'student' AND (
                    EXISTS (SELECT 1 FROM students s WHERE s.id = k.owner_id AND s.kelas IN ({$phH}))
                    OR (k.status = 'approved' AND EXISTS (SELECT 1 FROM acad_karyaku_members km JOIN students sm ON sm.id = km.member_id WHERE km.karyaku_id = k.id AND km.member_type = 'student' AND sm.kelas IN ({$phH})))
                )";
                foreach ($homeroomClasses as $hc) $p[] = $hc;
                foreach ($homeroomClasses as $hc) $p[] = $hc;
            }
        }

        if ($kelas !== '') {
            $w[] = "(
                (k.owner_type = 'student' AND EXISTS (SELECT 1 FROM students s WHERE s.id = k.owner_id AND s.kelas = ?))
                OR EXISTS (SELECT 1 FROM acad_karyaku_members km JOIN students sm ON sm.id = km.member_id WHERE km.karyaku_id = k.id AND km.member_type = 'student' AND sm.kelas = ?)
            )";
            array_push($p, $kelas, $kelas);
        }

        $st = $pdo->prepare("SELECT k.* FROM acad_karyaku k WHERE " . implode(' AND ', $w) . " ORDER BY (k.status = 'pending') DESC, k.created_at DESC, k.id DESC");
        $st->execute($p);
        $items = karyaku_enrich_rows($pdo, $st->fetchAll(PDO::FETCH_ASSOC));

        if ($q !== '') {
            $ql = mb_strtolower($q);
            $items = array_values(array_filter($items, static function ($it) use ($ql) {
                $hay = mb_strtolower($it['judul'] . ' ' . $it['jenis_nama'] . ' ' . $it['owner_nama'] . ' ' . $it['owner_sub'] . ' ' . $it['pembina_nama'] . ' ' . $it['deskripsi']);
                foreach ($it['members'] as $m) {
                    $hay .= ' ' . mb_strtolower($m['nama'] . ' ' . $m['kelas']);
                }
                return strpos($hay, $ql) !== false;
            }));
        }

        $summary = [
            'total' => count($items),
            'pending' => 0,
            'approved' => 0,
            'rejected' => 0,
            'murid' => 0,
            'guru' => 0,
            'tim' => 0,
            'personal' => 0,
        ];
        foreach ($items as $it) {
            if (isset($summary[$it['status']])) $summary[$it['status']]++;
            if ($it['owner_type'] === 'student') $summary['murid']++; else $summary['guru']++;
            if ($it['tipe_karya'] === 'tim') $summary['tim']++; else $summary['personal']++;
        }

        json_response(200, true, 'OK', [
            'items' => $items,
            'summary' => $summary,
            'jenis' => karyaku_list_jenis($pdo),
            'can_edit' => $canEdit && $scope !== 'homeroom',
            'is_admin' => $isAdminRole,
            'scope' => $scope,
        ]);
        break;

    case 'approve':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Anda tidak memiliki izin melakukan approval.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $decision = trim((string)($in['status'] ?? 'approved'));
        $catatan = trim((string)($in['catatan_approval'] ?? ''));
        $res = karyaku_set_approval($pdo, $id, $decision, $userId, $userName, $catatan, $isAdminRole);
        json_response($res['code'], $res['success'], $res['message']);
        break;

    case 'delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Anda tidak memiliki izin menghapus karya.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID karya tidak valid.');
        $st = $pdo->prepare("SELECT * FROM acad_karyaku WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) json_response(404, false, 'Karya tidak ditemukan.');
        if (!$isAdminRole && !($row['owner_type'] === 'guru' && (int)$row['owner_id'] === $userId)) {
            json_response(403, false, 'Anda tidak berwenang menghapus karya ini.');
        }
        if (!empty($row['file_path'])) {
            safe_unlink_in_dir($row['file_path'], 'uploads');
        }
        $pdo->prepare("DELETE FROM acad_karyaku_members WHERE karyaku_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM acad_karyaku WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Karya berhasil dihapus.');
        break;

    case 'jenis_add':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit || $scope === 'homeroom') json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $nama = trim((string)($in['nama'] ?? ''));
        $desk = trim((string)($in['deskripsi'] ?? ''));
        if ($nama === '') json_response(400, false, 'Nama jenis karya wajib diisi.');
        $chk = $pdo->prepare("SELECT id FROM acad_karyaku_jenis WHERE LOWER(nama) = LOWER(?) LIMIT 1");
        $chk->execute([$nama]);
        if ($chk->fetch()) json_response(409, false, 'Jenis karya tersebut sudah ada.');
        $nextOrd = (int)$pdo->query("SELECT COALESCE(MAX(urutan), 0) + 1 FROM acad_karyaku_jenis")->fetchColumn();
        $ins = $pdo->prepare("INSERT INTO acad_karyaku_jenis (nama, deskripsi, urutan) VALUES (?, ?, ?)");
        $ins->execute([$nama, $desk !== '' ? $desk : null, $nextOrd]);
        json_response(201, true, 'Jenis karya berhasil ditambahkan.', [
            'id' => (int)$pdo->lastInsertId(),
            'nama' => $nama,
            'deskripsi' => $desk,
            'urutan' => $nextOrd,
        ]);
        break;

    case 'jenis_update':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit || $scope === 'homeroom') json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $nama = trim((string)($in['nama'] ?? ''));
        $desk = trim((string)($in['deskripsi'] ?? ''));
        if ($id <= 0 || $nama === '') json_response(400, false, 'ID dan nama jenis karya wajib diisi.');
        $upd = $pdo->prepare("UPDATE acad_karyaku_jenis SET nama = ?, deskripsi = ? WHERE id = ?");
        $upd->execute([$nama, $desk !== '' ? $desk : null, $id]);
        $pdo->prepare("UPDATE acad_karyaku SET jenis_nama = ? WHERE jenis_id = ?")->execute([$nama, $id]);
        json_response(200, true, 'Jenis karya berhasil diperbarui.');
        break;

    case 'jenis_delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit || $scope === 'homeroom') json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID jenis karya tidak valid.');
        $pdo->prepare("DELETE FROM acad_karyaku_jenis WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Jenis karya berhasil dihapus.');
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
