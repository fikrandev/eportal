<?php
/**
 * E-Academic Ekskur / Pengembangan Diri API
 * CRUD Ekskur (Guru dari Portal Admin, Nama Ekskur dari Referensi Portal Admin, Kuota/Pagu)
 * + Rekapitulasi Kegiatan Ekskur (Daftar Hadir, Daftar Nama, Catatan Kegiatan, Download Excel)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/ekskur_helper.php';

$user = acad_auth();
$rbac = $user['rbac'] ?? null;
$pdo = db();
ekskur_ensure_schema($pdo);

$action = $_GET['action'] ?? 'list';
$ayId = ekskur_active_year_id();

function ekskur_acad_require_view($rbac)
{
    if ($rbac) {
        module_rbac_require_view($rbac, 'ekskur');
    }
}

function ekskur_acad_require_edit($rbac)
{
    if ($rbac) {
        module_rbac_require_edit($rbac, 'ekskur');
    }
}

function ekskur_acad_scope($rbac)
{
    return $rbac ? module_rbac_scope($rbac, 'ekskur') : 'all';
}

function ekskur_acad_is_self_scope($rbac)
{
    return ekskur_acad_scope($rbac) === 'self';
}

function ekskur_acad_is_homeroom_scope($rbac)
{
    return ekskur_acad_scope($rbac) === 'homeroom';
}

function ekskur_acad_homeroom_classes($rbac)
{
    if (!ekskur_acad_is_homeroom_scope($rbac)) {
        return [];
    }
    return array_values(array_unique(array_filter(array_map('trim', $rbac['homeroom_classes'] ?? []))));
}

function ekskur_acad_block_homeroom_write($rbac)
{
    if (ekskur_acad_is_homeroom_scope($rbac)) {
        json_response(403, false, 'Mode Khusus Wali Kelas hanya dapat melihat daftar ekskur dan rekap peserta sesuai kelas walinya.');
    }
}

switch ($action) {
    case 'meta':
        ekskur_acad_require_view($rbac);
        // Active teachers from Portal Admin (users)
        $stmtT = $pdo->query("
            SELECT id, username, nama_lengkap, kode_guru, jabatan, role
            FROM users
            WHERE status = 1 AND role IN ('guru', 'admin', 'superadmin')
            ORDER BY (role = 'guru') DESC, nama_lengkap ASC
        ");
        $teachers = $stmtT->fetchAll();

        // Ekskur references from Portal Admin Referensi (sarpras_referensi)
        $stmtR = $pdo->query("
            SELECT id, kategori, nama, keterangan
            FROM sarpras_referensi
            WHERE LOWER(kategori) IN ('ekskur', 'ekstrakurikuler', 'pengembangan_diri', 'pengembangan diri')
            ORDER BY nama ASC
        ");
        $refs = $stmtR->fetchAll();

        json_response(200, true, 'OK', [
            'teachers' => $teachers,
            'referensi' => $refs,
            'academic_year_id' => $ayId,
            'academic_year_label' => ekskur_active_year_label()
        ]);
        break;

    case 'add_ref':
        ekskur_acad_require_edit($rbac);
        ekskur_acad_block_homeroom_write($rbac);
        $in = get_input();
        $nama = trim((string)($in['nama'] ?? ''));
        $ket = trim((string)($in['keterangan'] ?? ''));
        if ($nama === '') {
            json_response(400, false, 'Nama referensi ekskur wajib diisi.');
        }
        $chk = $pdo->prepare("SELECT id FROM sarpras_referensi WHERE LOWER(kategori) = 'ekskur' AND LOWER(nama) = LOWER(?) LIMIT 1");
        $chk->execute([$nama]);
        if ($chk->fetch()) {
            json_response(409, false, 'Nama ekskur sudah ada di Referensi Portal Admin.');
        }
        $ins = $pdo->prepare("INSERT INTO sarpras_referensi (kategori, nama, keterangan) VALUES ('ekskur', ?, ?)");
        $ins->execute([$nama, $ket !== '' ? $ket : null]);
        json_response(201, true, 'Referensi ekskur berhasil ditambahkan ke Portal Admin.', [
            'id' => (int)$pdo->lastInsertId(),
            'kategori' => 'ekskur',
            'nama' => $nama,
            'keterangan' => $ket
        ]);
        break;

    case 'list':
        ekskur_acad_require_view($rbac);
        $scope = ekskur_acad_scope($rbac);
        $pembinaFilter = ($scope === 'self') ? (int)$user['user_id'] : 0;
        $homeroomClasses = ekskur_acad_homeroom_classes($rbac);
        // Default tampilkan semua tahun ajaran/semester agar data semester sebelumnya tetap terlihat
        $reqAyRaw = isset($_GET['academic_year_id']) ? trim((string)$_GET['academic_year_id']) : '';
        $filterAyId = ($reqAyRaw !== '' && $reqAyRaw !== 'all' && (int)$reqAyRaw > 0) ? (int)$reqAyRaw : 0;
        if ($scope === 'homeroom' && empty($homeroomClasses)) {
            $rows = [];
        } else {
            $rows = ekskur_list_enriched($pdo, $filterAyId, $pembinaFilter, false, $homeroomClasses);
        }
        json_response(200, true, 'OK', [
            'items' => $rows,
            'can_edit' => (!$rbac || module_rbac_can_edit($rbac, 'ekskur')) && $scope !== 'homeroom',
            'scope' => $scope,
            'homeroom_classes' => $homeroomClasses,
            'academic_year_label' => ekskur_active_year_label()
        ]);
        break;

    case 'create':
        ekskur_acad_require_edit($rbac);
        ekskur_acad_block_homeroom_write($rbac);
        $in = get_input();
        $refId = !empty($in['ref_ekskur_id']) ? (int)$in['ref_ekskur_id'] : null;
        $namaEkskur = trim((string)($in['nama_ekskur'] ?? ''));
        $pembinaId = (int)($in['pembina_user_id'] ?? 0);
        $kuota = max(1, (int)($in['kuota'] ?? 30));
        $hari = trim((string)($in['hari'] ?? ''));
        $jam = trim((string)($in['jam'] ?? ''));
        $lokasi = trim((string)($in['lokasi'] ?? ''));
        $deskripsi = trim((string)($in['deskripsi'] ?? ''));

        if ($refId) {
            $stmtRef = $pdo->prepare("SELECT nama FROM sarpras_referensi WHERE id = ? LIMIT 1");
            $stmtRef->execute([$refId]);
            $refNama = $stmtRef->fetchColumn();
            if ($refNama) {
                $namaEkskur = (string)$refNama;
            }
        }

        if ($namaEkskur === '') {
            json_response(400, false, 'Nama ekskur wajib dipilih dari Referensi Portal Admin.');
        }
        if ($pembinaId <= 0) {
            json_response(400, false, 'Guru / Pembina wajib dipilih.');
        }

        // Prevent duplicate same ekskur + pembina in same academic year
        $dup = $pdo->prepare("SELECT id FROM acad_ekskur WHERE academic_year_id = ? AND LOWER(nama_ekskur) = LOWER(?) AND pembina_user_id = ? LIMIT 1");
        $dup->execute([$ayId, $namaEkskur, $pembinaId]);
        if ($dup->fetch()) {
            json_response(409, false, 'Ekskur dengan pembina tersebut sudah terdaftar pada tahun ajaran aktif.');
        }

        $stmt = $pdo->prepare("
            INSERT INTO acad_ekskur (academic_year_id, ref_ekskur_id, nama_ekskur, pembina_user_id, kuota, hari, jam, lokasi, deskripsi, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        ");
        $stmt->execute([
            $ayId,
            $refId,
            $namaEkskur,
            $pembinaId,
            $kuota,
            $hari !== '' ? $hari : null,
            $jam !== '' ? $jam : null,
            $lokasi !== '' ? $lokasi : null,
            $deskripsi !== '' ? $deskripsi : null
        ]);

        json_response(201, true, 'Ekskur berhasil ditambahkan.', ['id' => (int)$pdo->lastInsertId()]);
        break;

    case 'update':
        ekskur_acad_require_edit($rbac);
        ekskur_acad_block_homeroom_write($rbac);
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID ekskur tidak valid.');

        $existing = $pdo->prepare("SELECT * FROM acad_ekskur WHERE id = ? LIMIT 1");
        $existing->execute([$id]);
        $row = $existing->fetch();
        if (!$row) json_response(404, false, 'Data ekskur tidak ditemukan.');

        if (ekskur_acad_is_self_scope($rbac) && (int)$row['pembina_user_id'] !== (int)$user['user_id']) {
            json_response(403, false, 'Anda hanya dapat mengubah ekskur yang Anda bina.');
        }

        $refId = isset($in['ref_ekskur_id']) && $in['ref_ekskur_id'] !== '' ? (int)$in['ref_ekskur_id'] : null;
        $namaEkskur = trim((string)($in['nama_ekskur'] ?? $row['nama_ekskur']));
        $pembinaId = (int)($in['pembina_user_id'] ?? $row['pembina_user_id']);
        $kuota = max(1, (int)($in['kuota'] ?? $row['kuota']));
        $hari = trim((string)($in['hari'] ?? ''));
        $jam = trim((string)($in['jam'] ?? ''));
        $lokasi = trim((string)($in['lokasi'] ?? ''));
        $deskripsi = trim((string)($in['deskripsi'] ?? ''));
        $status = isset($in['status']) ? ((int)$in['status'] ? 1 : 0) : (int)$row['status'];

        if ($refId) {
            $stmtRef = $pdo->prepare("SELECT nama FROM sarpras_referensi WHERE id = ? LIMIT 1");
            $stmtRef->execute([$refId]);
            $refNama = $stmtRef->fetchColumn();
            if ($refNama) {
                $namaEkskur = (string)$refNama;
            }
        }

        if ($namaEkskur === '' || $pembinaId <= 0) {
            json_response(400, false, 'Nama ekskur dan guru pembina wajib diisi.');
        }

        $stmt = $pdo->prepare("
            UPDATE acad_ekskur
            SET ref_ekskur_id = ?, nama_ekskur = ?, pembina_user_id = ?, kuota = ?,
                hari = ?, jam = ?, lokasi = ?, deskripsi = ?, status = ?
            WHERE id = ?
        ");
        $stmt->execute([
            $refId,
            $namaEkskur,
            $pembinaId,
            $kuota,
            $hari !== '' ? $hari : null,
            $jam !== '' ? $jam : null,
            $lokasi !== '' ? $lokasi : null,
            $deskripsi !== '' ? $deskripsi : null,
            $status,
            $id
        ]);

        json_response(200, true, 'Data ekskur berhasil diperbarui.');
        break;

    case 'delete':
        ekskur_acad_require_edit($rbac);
        ekskur_acad_block_homeroom_write($rbac);
        $in = get_input();
        $id = (int)($in['id'] ?? $_GET['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID ekskur tidak valid.');

        $existing = $pdo->prepare("SELECT * FROM acad_ekskur WHERE id = ? LIMIT 1");
        $existing->execute([$id]);
        $row = $existing->fetch();
        if (!$row) json_response(404, false, 'Data ekskur tidak ditemukan.');

        if (ekskur_acad_is_self_scope($rbac) && (int)$row['pembina_user_id'] !== (int)$user['user_id']) {
            json_response(403, false, 'Anda hanya dapat menghapus ekskur yang Anda bina.');
        }

        $pdo->beginTransaction();
        try {
            $pdo->prepare("DELETE FROM acad_ekskur_attendance WHERE ekskur_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM acad_ekskur_journals WHERE ekskur_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM acad_ekskur_members WHERE ekskur_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM acad_ekskur WHERE id = ?")->execute([$id]);
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menghapus ekskur: ' . $e->getMessage());
        }

        json_response(200, true, 'Ekskur berhasil dihapus.');
        break;

    case 'rekap':
        ekskur_acad_require_view($rbac);
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $dateFrom = trim((string)($_GET['date_from'] ?? ''));
        $dateTo = trim((string)($_GET['date_to'] ?? ''));
        if ($ekskurId <= 0) {
            json_response(400, false, 'Pilih ekskur terlebih dahulu.');
        }

        $homeroomClasses = ekskur_acad_homeroom_classes($rbac);
        if (ekskur_acad_is_homeroom_scope($rbac) && empty($homeroomClasses)) {
            json_response(403, false, 'Akses ditolak. Anda tidak tercatat sebagai Wali Kelas.');
        }

        $rekap = ekskur_build_rekap($pdo, $ekskurId, $dateFrom, $dateTo, $homeroomClasses);
        if (!$rekap) {
            json_response(404, false, 'Data ekskur tidak ditemukan.');
        }
        if (ekskur_acad_is_self_scope($rbac) && (int)$rekap['ekskur']['pembina_user_id'] !== (int)$user['user_id']) {
            json_response(403, false, 'Anda tidak memiliki akses ke ekskur ini.');
        }

        json_response(200, true, 'OK', $rekap);
        break;

    case 'export':
        ekskur_acad_require_view($rbac);
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $dateFrom = trim((string)($_GET['date_from'] ?? ''));
        $dateTo = trim((string)($_GET['date_to'] ?? ''));
        if ($ekskurId <= 0) {
            json_response(400, false, 'Pilih ekskur terlebih dahulu.');
        }

        $homeroomClasses = ekskur_acad_homeroom_classes($rbac);
        if (ekskur_acad_is_homeroom_scope($rbac) && empty($homeroomClasses)) {
            json_response(403, false, 'Akses ditolak. Anda tidak tercatat sebagai Wali Kelas.');
        }

        $rekap = ekskur_build_rekap($pdo, $ekskurId, $dateFrom, $dateTo, $homeroomClasses);
        if (!$rekap) {
            json_response(404, false, 'Data ekskur tidak ditemukan.');
        }
        if (ekskur_acad_is_self_scope($rbac) && (int)$rekap['ekskur']['pembina_user_id'] !== (int)$user['user_id']) {
            json_response(403, false, 'Anda tidak memiliki akses ke ekskur ini.');
        }

        ekskur_output_excel($rekap);
        break;

    case 'grades':
        ekskur_acad_require_view($rbac);
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $semester = trim((string)($_GET['semester'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'Pilih ekskur terlebih dahulu.');

        $homeroomClasses = ekskur_acad_homeroom_classes($rbac);
        if (ekskur_acad_is_homeroom_scope($rbac) && empty($homeroomClasses)) {
            json_response(403, false, 'Akses ditolak. Anda tidak tercatat sebagai Wali Kelas.');
        }

        $payload = ekskur_get_grades_payload($pdo, $ekskurId, $semester, $ayId, $homeroomClasses);
        if (!$payload) json_response(404, false, 'Data ekskur tidak ditemukan.');
        if (ekskur_acad_is_self_scope($rbac) && (int)$payload['ekskur']['pembina_user_id'] !== (int)$user['user_id']) {
            json_response(403, false, 'Anda tidak memiliki akses ke ekskur ini.');
        }
        $payload['can_edit'] = (!$rbac || module_rbac_can_edit($rbac, 'ekskur')) && !ekskur_acad_is_homeroom_scope($rbac);
        json_response(200, true, 'OK', $payload);
        break;

    case 'save_scales':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        ekskur_acad_require_edit($rbac);
        ekskur_acad_block_homeroom_write($rbac);
        $in = get_input();
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        $scales = isset($in['scales']) && is_array($in['scales']) ? $in['scales'] : [];
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');

        $chkEk = $pdo->prepare("SELECT pembina_user_id FROM acad_ekskur WHERE id = ? LIMIT 1");
        $chkEk->execute([$ekskurId]);
        $ownerId = (int)$chkEk->fetchColumn();
        if (!$ownerId) json_response(404, false, 'Data ekskur tidak ditemukan.');
        if (ekskur_acad_is_self_scope($rbac) && $ownerId !== (int)$user['user_id']) {
            json_response(403, false, 'Anda hanya dapat mengelola deskripsi nilai ekskur binaan sendiri.');
        }

        $res = ekskur_save_scales($pdo, $ekskurId, $scales);
        json_response($res['code'], $res['success'], $res['message'], $res['scales'] ?? null);
        break;

    case 'save_grades':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        ekskur_acad_require_edit($rbac);
        ekskur_acad_block_homeroom_write($rbac);
        $in = get_input();
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        $semester = trim((string)($in['semester'] ?? ''));
        $grades = isset($in['grades']) && is_array($in['grades']) ? $in['grades'] : [];
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');

        $chkEk = $pdo->prepare("SELECT pembina_user_id FROM acad_ekskur WHERE id = ? LIMIT 1");
        $chkEk->execute([$ekskurId]);
        $ownerId = (int)$chkEk->fetchColumn();
        if (!$ownerId) json_response(404, false, 'Data ekskur tidak ditemukan.');
        if (ekskur_acad_is_self_scope($rbac) && $ownerId !== (int)$user['user_id']) {
            json_response(403, false, 'Anda hanya dapat menginput nilai ekskur binaan sendiri.');
        }

        $res = ekskur_save_grades_bulk($pdo, $ekskurId, $semester, $grades, (int)$user['user_id'], $ayId);
        json_response($res['code'], $res['success'], $res['message'], $res);
        break;

    case 'export_grades':
        ekskur_acad_require_view($rbac);
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $semester = trim((string)($_GET['semester'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'Pilih ekskur terlebih dahulu.');

        $homeroomClasses = ekskur_acad_homeroom_classes($rbac);
        if (ekskur_acad_is_homeroom_scope($rbac) && empty($homeroomClasses)) {
            json_response(403, false, 'Akses ditolak. Anda tidak tercatat sebagai Wali Kelas.');
        }

        $payload = ekskur_get_grades_payload($pdo, $ekskurId, $semester, $ayId, $homeroomClasses);
        if (!$payload) json_response(404, false, 'Data ekskur tidak ditemukan.');
        if (ekskur_acad_is_self_scope($rbac) && (int)$payload['ekskur']['pembina_user_id'] !== (int)$user['user_id']) {
            json_response(403, false, 'Anda tidak memiliki akses ke ekskur ini.');
        }

        ekskur_output_grades_excel($payload);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
