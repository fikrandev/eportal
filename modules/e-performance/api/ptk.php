<?php
/**
 * E-Performance — PTK API
 * CRUD for Pendidik & Tenaga Kependidikan
 */
require_once __DIR__ . '/config_perf.php';
require_once __DIR__ . '/scoring_helper.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        listPtk();
        break;
    case 'get':
        getPtk();
        break;
    case 'create':
        createPtk();
        break;
    case 'update':
        updatePtk();
        break;
    case 'delete':
        deletePtk();
        break;
    case 'bulk_delete':
        bulkDeletePtk();
        break;
    case 'import':
        importPtk();
        break;
    case 'get_portal_ptk':
        getPortalPtk();
        break;
    case 'import_portal_ptk':
        importPortalPtk();
        break;
    case 'stats':
        statsPtk();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function listPtk()
{
    perf_auth_check();
    try {
        perfSyncPtkFromPortalMaster(db(), false);
        $jenis = isset($_GET['jenis']) ? $_GET['jenis'] : '';
        $sql = "SELECT * FROM perf_ptk WHERE status = 1";
        $params = [];
        if ($jenis) {
            $sql .= " AND jenis_ptk = ?";
            $params[] = $jenis;
        }
        $sql .= " ORDER BY jenis_ptk, nama ASC";
        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        json_response(200, true, 'Data PTK.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function getPtk()
{
    perf_auth_check();
    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    try {
        $stmt = db()->prepare("SELECT * FROM perf_ptk WHERE id = ?");
        $stmt->execute([$id]);
        $data = $stmt->fetch();
        if (!$data)
            json_response(404, false, 'Data tidak ditemukan.');
        json_response(200, true, 'Detail PTK.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function createPtk()
{
    $auth = perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST')
        json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $niy = sanitize($input['niy'] ?? '');
    $nama = sanitize($input['nama'] ?? '');
    $jenis = sanitize($input['jenis_ptk'] ?? 'guru');

    if (empty($niy) || empty($nama)) {
        json_response(400, false, 'NIY dan Nama wajib diisi.');
    }

    try {
        // Check duplicate NIY
        $stmt = db()->prepare("SELECT id FROM perf_ptk WHERE niy = ?");
        $stmt->execute([$niy]);
        if ($stmt->fetch())
            json_response(400, false, 'NIY sudah terdaftar.');

        $stmt = db()->prepare("
            INSERT INTO perf_ptk (niy, nama, tmt, tempat_lahir, tgl_lahir, jabatan, mata_pelajaran, jenis_ptk)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $niy,
            $nama,
            $input['tmt'] ?? null,
            sanitize($input['tempat_lahir'] ?? ''),
            $input['tgl_lahir'] ?? null,
            sanitize($input['jabatan'] ?? ''),
            sanitize($input['mata_pelajaran'] ?? ''),
            $jenis
        ]);

        $ptkId = db()->lastInsertId();

        // Auto-create login user with NIY as username & password
        $userRole = perf_map_ptk_to_user_role($jenis, $input['jabatan'] ?? '');
        $hashedPw = password_hash($niy, PASSWORD_DEFAULT);
        $stmt = db()->prepare("
            INSERT INTO perf_users (username, password, perf_ptk_id, nama_lengkap, role)
            VALUES (?, ?, ?, ?, ?)
        ");
        $stmt->execute([$niy, $hashedPw, $ptkId, $nama, $userRole]);

        // Create PTK manually -> remove from excluded list if previously deleted
        perf_unexclude_ptk_niy(db(), $niy);

        // Auto-sync scheduled classes from sch_jadwal into perf_siswa_guru
        perf_sync_ptk_siswa_from_jadwal(db(), (int)$ptkId);

        json_response(201, true, 'PTK berhasil ditambahkan.', ['id' => $ptkId]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function updatePtk()
{
    $auth = perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST')
        json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $id = (int) ($input['id'] ?? 0);
    if ($id <= 0)
        json_response(400, false, 'ID tidak valid.');

    try {
        $stmt = db()->prepare("
            UPDATE perf_ptk SET niy=?, nama=?, tmt=?, tempat_lahir=?, tgl_lahir=?, 
            jabatan=?, mata_pelajaran=?, jenis_ptk=? WHERE id=?
        ");
        $stmt->execute([
            sanitize($input['niy'] ?? ''),
            sanitize($input['nama'] ?? ''),
            $input['tmt'] ?? null,
            sanitize($input['tempat_lahir'] ?? ''),
            $input['tgl_lahir'] ?? null,
            sanitize($input['jabatan'] ?? ''),
            sanitize($input['mata_pelajaran'] ?? ''),
            sanitize($input['jenis_ptk'] ?? 'guru'),
            $id
        ]);

        // Update the corresponding perf_users record
        $userRole = perf_map_ptk_to_user_role($input['jenis_ptk'] ?? 'guru', $input['jabatan'] ?? '');
        $stmt = db()->prepare("UPDATE perf_users SET nama_lengkap=?, role=? WHERE perf_ptk_id=?");
        $stmt->execute([sanitize($input['nama'] ?? ''), $userRole, $id]);

        // Re-sync scheduled classes from sch_jadwal if NIY/nama changed
        perf_sync_ptk_siswa_from_jadwal(db(), $id);

        json_response(200, true, 'PTK berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function deletePtk()
{
    $auth = perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST')
        json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $id = (int) ($input['id'] ?? 0);
    if ($id <= 0) {
        json_response(400, false, 'ID PTK tidak valid.');
    }

    try {
        $stmtNiy = db()->prepare("SELECT niy FROM perf_ptk WHERE id = ? LIMIT 1");
        $stmtNiy->execute([$id]);
        $niy = trim((string)($stmtNiy->fetchColumn() ?: ''));

        // Record NIY in exclusion list so portal auto-sync won't re-add it
        if ($niy !== '') {
            perf_exclude_ptk_niy(db(), [$niy]);
        }

        // Cleanup stale assignment links for this PTK
        db()->prepare("DELETE FROM perf_siswa_guru WHERE perf_ptk_id = ?")->execute([$id]);
        db()->prepare("DELETE FROM perf_penugasan_sejawat WHERE penilai_ptk_id = ? OR dinilai_ptk_id = ?")->execute([$id, $id]);
        // Delete related perf_user
        db()->prepare("DELETE FROM perf_users WHERE perf_ptk_id = ?")->execute([$id]);
        // Delete PTK
        db()->prepare("DELETE FROM perf_ptk WHERE id = ?")->execute([$id]);

        json_response(200, true, 'PTK berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function bulkDeletePtk()
{
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST')
        json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $ids = array_values(array_filter(array_map('intval', (array)($input['ids'] ?? [])), fn($v) => $v > 0));
    if (empty($ids))
        json_response(400, false, 'Tidak ada data terpilih.');

    try {
        db()->beginTransaction();
        $placeholders = implode(',', array_fill(0, count($ids), '?'));

        $stmtNiys = db()->prepare("SELECT niy FROM perf_ptk WHERE id IN ($placeholders)");
        $stmtNiys->execute($ids);
        $niys = array_filter(array_map('trim', $stmtNiys->fetchAll(PDO::FETCH_COLUMN)));
        if (!empty($niys)) {
            perf_exclude_ptk_niy(db(), $niys);
        }

        // Cleanup stale assignment links
        db()->prepare("DELETE FROM perf_siswa_guru WHERE perf_ptk_id IN ($placeholders)")->execute($ids);
        db()->prepare("DELETE FROM perf_penugasan_sejawat WHERE penilai_ptk_id IN ($placeholders) OR dinilai_ptk_id IN ($placeholders)")->execute(array_merge($ids, $ids));

        // Delete related users
        db()->prepare("DELETE FROM perf_users WHERE perf_ptk_id IN ($placeholders)")->execute($ids);

        // Delete PTK
        db()->prepare("DELETE FROM perf_ptk WHERE id IN ($placeholders)")->execute($ids);

        db()->commit();
        json_response(200, true, count($ids) . ' PTK berhasil dihapus.');
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}


function importPtk()
{
    $auth = perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST')
        json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $rows = $input['data'] ?? [];
    if (empty($rows))
        json_response(400, false, 'Data import kosong.');

    $inserted = 0;
    $skipped = 0;
    $importedIds = [];

    try {
        db()->beginTransaction();

        foreach ($rows as $row) {
            $niy = trim($row['NIY'] ?? $row['niy'] ?? '');
            $nama = trim($row['Nama'] ?? $row['nama'] ?? '');
            $rawJenis = trim($row['Jabatan PTK'] ?? $row['jenis_ptk'] ?? 'guru');
            $jabatanRow = trim($row['Jabatan'] ?? $row['jabatan'] ?? '');

            if (empty($niy) || empty($nama)) {
                $skipped++;
                continue;
            }

            $jenis = ($rawJenis === '' || $rawJenis === '-') ? 'guru' : $rawJenis;
            $userRole = perf_map_ptk_to_user_role($jenis, $jabatanRow);

            // Skip duplicate NIY
            $check = db()->prepare("SELECT id FROM perf_ptk WHERE niy = ?");
            $check->execute([$niy]);
            if ($check->fetch()) {
                $skipped++;
                continue;
            }

            $stmt = db()->prepare("
                INSERT INTO perf_ptk (niy, nama, tmt, tempat_lahir, tgl_lahir, jabatan, mata_pelajaran, jenis_ptk)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([
                $niy,
                $nama,
                $row['TMT'] ?? $row['tmt'] ?? null,
                $row['Tempat Lahir'] ?? $row['tempat_lahir'] ?? '',
                $row['Tgl Lahir'] ?? $row['tgl_lahir'] ?? null,
                $jabatanRow,
                $row['Mata Pelajaran'] ?? $row['mata_pelajaran'] ?? '',
                $jenis
            ]);

            $ptkId = db()->lastInsertId();

            // Auto-create login
            $hashedPw = password_hash($niy, PASSWORD_DEFAULT);
            $stmt2 = db()->prepare("INSERT INTO perf_users (username, password, perf_ptk_id, nama_lengkap, role) VALUES (?, ?, ?, ?, ?)");
            $stmt2->execute([$niy, $hashedPw, $ptkId, $nama, $userRole]);

            $importedIds[] = (int)$ptkId;
            perf_unexclude_ptk_niy(db(), $niy);
            $inserted++;
        }

        db()->commit();
        foreach ($importedIds as $impId) {
            perf_sync_ptk_siswa_from_jadwal(db(), $impId);
        }
        json_response(200, true, "Import selesai. $inserted data ditambahkan, $skipped dilewati.");
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error import: ' . $e->getMessage());
    }
}

function statsPtk()
{
    perf_auth_check();
    try {
        $stats = [];
        $stmt = db()->query("SELECT jenis_ptk, COUNT(*) as total FROM perf_ptk WHERE status=1 GROUP BY jenis_ptk");
        $byJenis = $stmt->fetchAll();
        $stats['by_jenis'] = $byJenis;

        $stmt = db()->query("SELECT COUNT(*) as total FROM perf_ptk WHERE status=1");
        $stats['total_ptk'] = $stmt->fetch()['total'];

        $stmt = db()->query("SELECT COUNT(*) as total FROM perf_siswa WHERE status=1");
        $stats['total_siswa'] = $stmt->fetch()['total'];

        $stmt = db()->query("SELECT COUNT(*) as total FROM perf_periode WHERE status='aktif'");
        $stats['periode_aktif'] = $stmt->fetch()['total'];

        $stmt = db()->query("SELECT COUNT(*) as total FROM perf_users WHERE status=1");
        $stats['total_users'] = $stmt->fetch()['total'];

        json_response(200, true, 'Statistik.', $stats);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function getPortalPtk()
{
    perf_require_admin();
    try {
        // Fetch users from portal with role guru
        $stmt = db()->query("SELECT id, username, nama_lengkap, tupoksi FROM users WHERE role = 'guru' AND status = 1 ORDER BY nama_lengkap ASC");
        json_response(200, true, 'Portal PTK.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function importPortalPtk()
{
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST')
        json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $ids = $input['ids'] ?? [];

    if (empty($ids))
        json_response(400, false, 'Tidak ada guru yang dipilih.');

    try {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = db()->prepare("SELECT username, nama_lengkap, tupoksi, tmt, tempat_lahir, tgl_lahir, jabatan FROM users WHERE id IN ($placeholders) AND role = 'guru' AND status = 1");
        $stmt->execute($ids);
        $teachers = $stmt->fetchAll();

        $inserted = 0;
        $skipped = 0;
        $importedIds = [];

        db()->beginTransaction();
        foreach ($teachers as $t) {
            // Check if already exists in perf_ptk (by niy/username)
            $check = db()->prepare("SELECT id FROM perf_ptk WHERE niy = ?");
            $check->execute([$t['username']]);
            if ($check->fetch()) {
                $skipped++;
                continue;
            }

            $tupoksi = trim($t['tupoksi'] ?? '');
            if ($tupoksi === '-' || $tupoksi === '') {
                $jenisPtk = 'guru';
            } else {
                $jenisPtk = $tupoksi;
            }

            // Insert into perf_ptk
            $stmtIns = db()->prepare("INSERT INTO perf_ptk (niy, nama, jenis_ptk, tmt, tempat_lahir, tgl_lahir, jabatan) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $stmtIns->execute([
                $t['username'],
                $t['nama_lengkap'],
                $jenisPtk,
                $t['tmt'],
                $t['tempat_lahir'],
                $t['tgl_lahir'],
                $t['jabatan']
            ]);
            $ptkId = db()->lastInsertId();

            // Determine valid enum role for perf_users login (Wakil Kepala Sekolah -> guru, Kepala TU -> tu, Kepala Sekolah -> kepsek)
            $userRole = perf_map_ptk_to_user_role($jenisPtk, $t['jabatan'] ?? '');

            // Auto-create perf_users login (password same as username/niy)
            $hashedPw = password_hash($t['username'], PASSWORD_DEFAULT);
            $stmt2 = db()->prepare("INSERT INTO perf_users (username, password, perf_ptk_id, nama_lengkap, role) VALUES (?, ?, ?, ?, ?)");
            $stmt2->execute([$t['username'], $hashedPw, $ptkId, $t['nama_lengkap'], $userRole]);

            $importedIds[] = (int)$ptkId;
            perf_unexclude_ptk_niy(db(), $t['username']);
            $inserted++;
        }
        db()->commit();

        foreach ($importedIds as $impId) {
            perf_sync_ptk_siswa_from_jadwal(db(), $impId);
        }

        json_response(200, true, "$inserted guru berhasil diimport. $skipped data dilewati karena sudah ada.");
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

