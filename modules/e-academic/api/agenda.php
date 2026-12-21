<?php
/**
 * E-Academic — Agenda Sekolah API
 * CRUD Agenda per bulan (semua bulan), Master Jenis Kegiatan, Update Pelaksanaan + Dokumentasi, Rekapitulasi & Cetak
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/agenda_helper.php';

$user = acad_auth();
$rbac = $user['rbac'] ?? null;
$pdo = db();
agenda_ensure_schema($pdo);

$action = $_GET['action'] ?? 'list';
$userId = (int)$user['user_id'];
$canView = !$rbac || module_rbac_can_view($rbac, 'agenda_sekolah');
$canEdit = !$rbac || module_rbac_can_edit($rbac, 'agenda_sekolah');
$scope = $rbac ? module_rbac_scope($rbac, 'agenda_sekolah') : 'all';
$isAdminRole = ($user['role'] === 'superadmin') || !empty($rbac['is_admin']) || (($user['acad_role'] ?? '') === 'admin_kurikulum');

switch ($action) {
    case 'meta':
        if (!$canView) json_response(403, false, 'Akses ditolak.');
        json_response(200, true, 'OK', [
            'jenis' => agenda_list_jenis($pdo),
            'teachers' => agenda_list_teachers($pdo),
            'years' => agenda_list_years($pdo),
            'can_edit' => $canEdit,
            'is_admin' => $isAdminRole,
            'scope' => $scope,
        ]);
        break;

    case 'list':
        if (!$canView) json_response(403, false, 'Akses ditolak.');
        $data = agenda_list_and_recap($pdo, [
            'tahun' => (int)($_GET['tahun'] ?? date('Y')),
            'bulan' => (int)($_GET['bulan'] ?? 0),
            'jenis_id' => (int)($_GET['jenis_id'] ?? 0),
            'status' => $_GET['status'] ?? '',
            'q' => $_GET['q'] ?? '',
            'pj_only_user_id' => ($scope === 'self' && !$isAdminRole) ? $userId : 0,
        ]);
        $data['jenis'] = agenda_list_jenis($pdo);
        $data['can_edit'] = $canEdit;
        $data['is_admin'] = $isAdminRole;
        $data['current_user_id'] = $userId;
        json_response(200, true, 'OK', $data);
        break;

    case 'create':
    case 'update':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Anda tidak memiliki izin mengelola agenda.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $judul = trim((string)($in['judul'] ?? ''));
        $tanggal = trim((string)($in['tanggal'] ?? ''));
        $tanggalSelesai = trim((string)($in['tanggal_selesai'] ?? ''));
        $waktu = trim((string)($in['waktu'] ?? ''));
        $jenisId = !empty($in['jenis_id']) ? (int)$in['jenis_id'] : null;
        $jenisNama = trim((string)($in['jenis_nama'] ?? ''));
        $deskripsi = trim((string)($in['deskripsi'] ?? ''));
        $pjUserId = !empty($in['pj_user_id']) ? (int)$in['pj_user_id'] : null;

        if ($jenisId) {
            $stJ = $pdo->prepare("SELECT nama FROM acad_agenda_jenis WHERE id = ? LIMIT 1");
            $stJ->execute([$jenisId]);
            $foundJ = $stJ->fetchColumn();
            if ($foundJ) $jenisNama = (string)$foundJ;
        }

        if ($judul === '') json_response(400, false, 'Nama agenda wajib diisi.');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) json_response(400, false, 'Tanggal kegiatan wajib diisi (YYYY-MM-DD).');
        if ($tanggalSelesai !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggalSelesai)) $tanggalSelesai = '';
        if ($tanggalSelesai !== '' && $tanggalSelesai < $tanggal) $tanggalSelesai = $tanggal;
        if ($jenisNama === '') json_response(400, false, 'Jenis kegiatan wajib dipilih.');

        $ayId = agenda_active_year_id();
        if ($action === 'update' && $id > 0) {
            $upd = $pdo->prepare("
                UPDATE acad_agenda
                SET judul = ?, tanggal = ?, tanggal_selesai = ?, waktu = ?, jenis_id = ?, jenis_nama = ?, deskripsi = ?, pj_user_id = ?
                WHERE id = ?
            ");
            $upd->execute([
                $judul,
                $tanggal,
                $tanggalSelesai !== '' ? $tanggalSelesai : null,
                $waktu !== '' ? $waktu : null,
                $jenisId,
                $jenisNama,
                $deskripsi !== '' ? $deskripsi : null,
                $pjUserId,
                $id,
            ]);
            json_response(200, true, 'Agenda sekolah berhasil diperbarui.');
        } else {
            $ins = $pdo->prepare("
                INSERT INTO acad_agenda (academic_year_id, judul, tanggal, tanggal_selesai, waktu, jenis_id, jenis_nama, deskripsi, pj_user_id, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $ins->execute([
                $ayId,
                $judul,
                $tanggal,
                $tanggalSelesai !== '' ? $tanggalSelesai : null,
                $waktu !== '' ? $waktu : null,
                $jenisId,
                $jenisNama,
                $deskripsi !== '' ? $deskripsi : null,
                $pjUserId,
                $userId,
            ]);
            json_response(201, true, 'Agenda sekolah berhasil ditambahkan.', ['id' => (int)$pdo->lastInsertId()]);
        }
        break;

    case 'delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Anda tidak memiliki izin menghapus agenda.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID agenda tidak valid.');
        $st = $pdo->prepare("SELECT dokumentasi_path, dokumentasi_list FROM acad_agenda WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            foreach (agenda_decode_docs($row) as $doc) {
                safe_unlink_in_dir($doc['path'], 'uploads');
            }
        }
        $pdo->prepare("DELETE FROM acad_agenda WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Agenda sekolah berhasil dihapus.');
        break;

    case 'update_pelaksanaan':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = !empty($_POST) ? $_POST : get_input();
        $id = (int)($in['id'] ?? 0);
        $file = $_FILES['dokumentasi'] ?? null;
        $multiFiles = $_FILES['dokumentasi_files'] ?? null;
        $res = agenda_update_pelaksanaan($pdo, $id, $in, $file, $userId, $canEdit || $isAdminRole, $multiFiles);
        json_response($res['code'], $res['success'], $res['message']);
        break;

    case 'jenis_add':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $nama = trim((string)($in['nama'] ?? ''));
        $warna = trim((string)($in['warna'] ?? '#2563EB'));
        $desk = trim((string)($in['deskripsi'] ?? ''));
        if ($nama === '') json_response(400, false, 'Nama jenis kegiatan wajib diisi.');
        if (!preg_match('/^#[0-9a-fA-F]{6}$/', $warna)) $warna = '#2563EB';
        $chk = $pdo->prepare("SELECT id FROM acad_agenda_jenis WHERE LOWER(nama) = LOWER(?) LIMIT 1");
        $chk->execute([$nama]);
        if ($chk->fetch()) json_response(409, false, 'Jenis kegiatan tersebut sudah ada.');
        $nextOrd = (int)$pdo->query("SELECT COALESCE(MAX(urutan), 0) + 1 FROM acad_agenda_jenis")->fetchColumn();
        $ins = $pdo->prepare("INSERT INTO acad_agenda_jenis (nama, warna, deskripsi, urutan) VALUES (?, ?, ?, ?)");
        $ins->execute([$nama, $warna, $desk !== '' ? $desk : null, $nextOrd]);
        json_response(201, true, 'Jenis kegiatan berhasil ditambahkan.', [
            'id' => (int)$pdo->lastInsertId(),
            'nama' => $nama,
            'warna' => $warna,
            'deskripsi' => $desk,
        ]);
        break;

    case 'jenis_update':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $nama = trim((string)($in['nama'] ?? ''));
        $warna = trim((string)($in['warna'] ?? '#2563EB'));
        $desk = trim((string)($in['deskripsi'] ?? ''));
        if ($id <= 0 || $nama === '') json_response(400, false, 'ID dan nama jenis kegiatan wajib diisi.');
        if (!preg_match('/^#[0-9a-fA-F]{6}$/', $warna)) $warna = '#2563EB';
        $pdo->prepare("UPDATE acad_agenda_jenis SET nama = ?, warna = ?, deskripsi = ? WHERE id = ?")->execute([$nama, $warna, $desk !== '' ? $desk : null, $id]);
        $pdo->prepare("UPDATE acad_agenda SET jenis_nama = ? WHERE jenis_id = ?")->execute([$nama, $id]);
        json_response(200, true, 'Jenis kegiatan berhasil diperbarui.');
        break;

    case 'tahun_add':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $tahun = (int)($in['tahun'] ?? 0);
        $res = agenda_add_year($pdo, $tahun);
        json_response($res['code'], $res['success'], $res['message'], $res['success'] ? ['tahun' => $res['tahun'], 'years' => $res['years']] : null);
        break;

    case 'jenis_delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEdit) json_response(403, false, 'Akses ditolak.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID jenis kegiatan tidak valid.');
        $pdo->prepare("DELETE FROM acad_agenda_jenis WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Jenis kegiatan berhasil dihapus.');
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
