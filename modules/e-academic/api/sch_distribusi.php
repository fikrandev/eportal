<?php
/**
 * Distribusi API for E-Schedule
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/module_rbac.php';

$user = auth_check();
$rbac = module_rbac_resolve('e-academic', $user);
$action = isset($_GET['action']) ? $_GET['action'] : 'list';

if ($action === 'list') {
    module_rbac_require_view($rbac, 'sch_distribusi');
} else {
    module_rbac_require_edit($rbac, 'sch_distribusi');
}

switch ($action) {
    case 'list':
        $scope = module_rbac_scope($rbac, 'sch_distribusi');
        $selfWhere = '';
        $params = [];
        if ($scope === 'self') {
            $uRow = db()->prepare("SELECT username, kode_guru, nama_lengkap FROM users WHERE id = ? LIMIT 1");
            $uRow->execute([(int)($user['user_id'] ?? $user['id'] ?? 0)]);
            $uInfo = $uRow->fetch(PDO::FETCH_ASSOC) ?: [];
            $uName = trim((string)($uInfo['username'] ?? $user['username'] ?? ''));
            $uKode = trim((string)($uInfo['kode_guru'] ?? ''));
            $uFull = trim((string)($uInfo['nama_lengkap'] ?? $user['nama_lengkap'] ?? ''));
            $selfWhere = " AND (g.kode_guru COLLATE utf8mb4_unicode_ci = ? OR (? <> '' AND g.kode_guru COLLATE utf8mb4_unicode_ci = ?) OR LOWER(TRIM(g.nama_guru)) = LOWER(TRIM(?)))";
            $params = [$uName, $uKode, $uKode, $uFull];
        }
        $query = "
            SELECT d.*, 
                   g.nama_guru, g.kode_guru,
                   k.rombel, k.nama_kelas,
                   m.nama_mapel, m.kode_mapel
            FROM sch_distribusi d
            JOIN sch_guru g ON d.guru_id = g.id
            JOIN sch_kelas k ON d.kelas_id = k.id
            JOIN sch_mapel m ON d.mapel_id = m.id
            WHERE NOT EXISTS (
                SELECT 1 FROM users ux
                WHERE ux.status = 0
                  AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                       OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
            )
            {$selfWhere}
            ORDER BY k.rombel ASC, k.nama_kelas ASC, g.nama_guru ASC
        ";
        $stmt = db()->prepare($query);
        $stmt->execute($params);
        json_response(200, true, 'Sukses', $stmt->fetchAll());
        break;

    case 'create':
        $input = get_input();
        try {
            $stmt = db()->prepare("INSERT INTO sch_distribusi (guru_id, kelas_id, mapel_id, jp) VALUES (?, ?, ?, ?)");
            $stmt->execute([$input['guru_id'], $input['kelas_id'], $input['mapel_id'], $input['jp']]);
            json_response(200, true, 'Data distribusi berhasil ditambahkan', ['id' => db()->lastInsertId()]);
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'create_bulk':
        $input = get_input();
        try {
            db()->beginTransaction();
            $stmt = db()->prepare("INSERT INTO sch_distribusi (guru_id, kelas_id, mapel_id, jp) VALUES (?, ?, ?, ?)");
            $guruIds = $input['guru_ids'] ?? [];
            $kelasIds = $input['kelas_ids'] ?? [];
            
            if (empty($guruIds) || empty($kelasIds) || empty($input['mapel_id']) || empty($input['jp'])) {
                json_response(400, false, 'Data tidak lengkap untuk operasi bulk.');
            }

            foreach ($guruIds as $gId) {
                foreach ($kelasIds as $kId) {
                    $stmt->execute([$gId, $kId, $input['mapel_id'], $input['jp']]);
                }
            }
            db()->commit();
            json_response(200, true, 'Data distribusi berhasil ditambahkan secara massal');
        } catch (PDOException $e) {
            if (db()->inTransaction()) {
                db()->rollBack();
            }
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'save_grouped':
        $input = get_input();
        try {
            $mapelId = (int)($input['mapel_id'] ?? 0);
            $jp = (int)($input['jp'] ?? 0);
            $assignments = isset($input['assignments']) && is_array($input['assignments']) ? $input['assignments'] : [];

            if ($mapelId <= 0 || $jp <= 0 || empty($assignments)) {
                json_response(400, false, 'Data mapel, JP, dan penugasan guru harus diisi lengkap.');
            }

            db()->beginTransaction();
            $stmt = db()->prepare("INSERT INTO sch_distribusi (guru_id, kelas_id, mapel_id, jp) VALUES (?, ?, ?, ?)");
            $insertedCount = 0;

            foreach ($assignments as $assign) {
                $guruId = (int)($assign['guru_id'] ?? 0);
                $kelasIds = isset($assign['kelas_ids']) && is_array($assign['kelas_ids']) ? $assign['kelas_ids'] : [];

                if ($guruId > 0 && !empty($kelasIds)) {
                    foreach ($kelasIds as $kId) {
                        $kId = (int)$kId;
                        if ($kId > 0) {
                            $stmt->execute([$guruId, $kId, $mapelId, $jp]);
                            $insertedCount++;
                        }
                    }
                }
            }

            db()->commit();
            json_response(200, true, "Berhasil menambahkan {$insertedCount} penugasan distribusi mengajar.");
        } catch (PDOException $e) {
            if (db()->inTransaction()) {
                db()->rollBack();
            }
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'update':
        $input = get_input();
        try {
            $stmt = db()->prepare("UPDATE sch_distribusi SET guru_id=?, kelas_id=?, mapel_id=?, jp=? WHERE id=?");
            $stmt->execute([$input['guru_id'], $input['kelas_id'], $input['mapel_id'], $input['jp'], $input['id']]);
            json_response(200, true, 'Data distribusi berhasil diupdate');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'delete_single':
    case 'delete':
        $input = get_input();
        $id = (int)($input['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID Distribusi tidak valid');
        try {
            $stmt = db()->prepare("DELETE FROM sch_distribusi WHERE id=?");
            $stmt->execute([$id]);
            json_response(200, true, 'Data distribusi berhasil dihapus');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'delete_bulk':
        $input = get_input();
        $ids = isset($input['ids']) && is_array($input['ids']) ? array_map('intval', $input['ids']) : [];
        $ids = array_filter($ids, function($v) { return $v > 0; });
        if (empty($ids)) json_response(400, false, 'Pilih setidaknya satu data distribusi');
        try {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $stmt = db()->prepare("DELETE FROM sch_distribusi WHERE id IN ($placeholders)");
            $stmt->execute($ids);
            json_response(200, true, count($ids) . ' data distribusi berhasil dihapus');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'clear_all':
    case 'delete_all':
        try {
            db()->query("DELETE FROM sch_distribusi");
            db()->query("ALTER TABLE sch_distribusi AUTO_INCREMENT = 1");
            json_response(200, true, 'Semua data distribusi mengajar berhasil dihapus');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'import':
        $input = get_input();
        $data = $input['data'] ?? [];
        if (!is_array($data) || empty($data)) json_response(400, false, 'Data kosong');
        
        try {
            db()->beginTransaction();
            db()->query("DELETE FROM sch_distribusi");
            db()->query("ALTER TABLE sch_distribusi AUTO_INCREMENT = 1");

            // Build lookup maps for faster relation finding
            $guruMap = [];
            foreach(db()->query("
                SELECT g.id, g.kode_guru FROM sch_guru g
                WHERE NOT EXISTS (
                    SELECT 1 FROM users ux
                    WHERE ux.status = 0
                      AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                           OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
                )
            ")->fetchAll() as $g) { $guruMap[$g['kode_guru']] = $g['id']; }
            
            $kelasMap = [];
            foreach(db()->query("SELECT id, nama_kelas FROM sch_kelas")->fetchAll() as $k) { $kelasMap[$k['nama_kelas']] = $k['id']; }
            
            $mapelMap = [];
            foreach(db()->query("SELECT id, kode_mapel FROM sch_mapel")->fetchAll() as $m) { $mapelMap[$m['kode_mapel']] = $m['id']; }

            $stmt = db()->prepare("INSERT INTO sch_distribusi (guru_id, kelas_id, mapel_id, jp) VALUES (?, ?, ?, ?)");
            foreach ($data as $row) {
                // Expected header: Kode Guru, Nama Kelas, Kode Mapel, JP
                $gId = $guruMap[$row['Kode Guru']] ?? null;
                $kId = $kelasMap[$row['Nama Kelas']] ?? null;
                $mId = $mapelMap[$row['Kode Mapel']] ?? null;
                $jp = (int)($row['JP'] ?? 0);
                
                if($gId && $kId && $mId && $jp > 0) {
                    $stmt->execute([$gId, $kId, $mId, $jp]);
                }
            }
            db()->commit();
            json_response(200, true, 'Import data distribusi berhasil. Data lama dihapus.');
        } catch(PDOException $e) {
            db()->rollBack();
            json_response(500, false, 'Gagal import: ' . $e->getMessage());
        }
        break;

    default:
        json_response(400, false, 'Invalid action');
}
