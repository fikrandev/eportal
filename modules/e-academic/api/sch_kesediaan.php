<?php
/**
 * Kesediaan API for E-Schedule
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/module_rbac.php';

$user = auth_check();
$rbac = module_rbac_resolve('e-academic', $user);
$action = isset($_GET['action']) ? $_GET['action'] : 'list';

if ($action === 'list') {
    module_rbac_require_view($rbac, 'sch_kesediaan');
} else {
    module_rbac_require_edit($rbac, 'sch_kesediaan');
}

switch ($action) {
    case 'list':
        $scope = module_rbac_scope($rbac, 'sch_kesediaan');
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
        // Get active Guru and their checked Jam IDs
        $stG = db()->prepare("
            SELECT g.id, g.kode_guru, g.nama_guru
            FROM sch_guru g
            WHERE NOT EXISTS (
                SELECT 1 FROM users ux
                WHERE ux.status = 0
                  AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                       OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
            )
            {$selfWhere}
            ORDER BY g.nama_guru ASC
        ");
        $stG->execute($params);
        $guruList = $stG->fetchAll();
        $kesediaan = db()->query("SELECT guru_id, jam_belajar_id FROM sch_kesediaan")->fetchAll();
        
        // Group by guru_id
        $map = [];
        foreach($kesediaan as $k) {
            $map[$k['guru_id']][] = $k['jam_belajar_id'];
        }
        
        $result = [];
        foreach($guruList as $g) {
            $result[] = [
                'id' => $g['id'],
                'kode_guru' => $g['kode_guru'],
                'nama_guru' => $g['nama_guru'],
                'jam_ids' => isset($map[$g['id']]) ? $map[$g['id']] : []
            ];
        }
        json_response(200, true, 'Sukses', $result);
        break;

    case 'save':
        $input = get_input();
        $guru_id = $input['guru_id'] ?? null;
        $jam_ids = $input['jam_ids'] ?? []; // Array of jam_belajar_id
        
        if (!$guru_id) json_response(400, false, 'ID Guru diperlukan');
        
        try {
            db()->beginTransaction();
            // Clear current kesediaan for this guru
            $stmt = db()->prepare("DELETE FROM sch_kesediaan WHERE guru_id = ?");
            $stmt->execute([$guru_id]);
            
            // Insert new ones
            if (!empty($jam_ids)) {
                $stmt = db()->prepare("INSERT INTO sch_kesediaan (guru_id, jam_belajar_id) VALUES (?, ?)");
                foreach($jam_ids as $jid) {
                    $stmt->execute([$guru_id, $jid]);
                }
            }
            db()->commit();
            json_response(200, true, 'Kesediaan guru berhasil disimpan');
        } catch (PDOException $e) {
            db()->rollBack();
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'delete_single':
    case 'delete':
        $input = get_input();
        $guruId = (int)($input['guru_id'] ?? $input['id'] ?? 0);
        if ($guruId <= 0) json_response(400, false, 'ID Guru tidak valid');
        try {
            $stmt = db()->prepare("DELETE FROM sch_kesediaan WHERE guru_id = ?");
            $stmt->execute([$guruId]);
            json_response(200, true, 'Kesediaan mengajar untuk guru ini berhasil dihapus');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'delete_bulk':
        $input = get_input();
        $guruIds = isset($input['guru_ids']) && is_array($input['guru_ids']) ? array_map('intval', $input['guru_ids']) : [];
        $guruIds = array_filter($guruIds, function($v) { return $v > 0; });
        if (empty($guruIds)) json_response(400, false, 'Pilih setidaknya satu guru');
        try {
            $placeholders = implode(',', array_fill(0, count($guruIds), '?'));
            $stmt = db()->prepare("DELETE FROM sch_kesediaan WHERE guru_id IN ($placeholders)");
            $stmt->execute($guruIds);
            json_response(200, true, count($guruIds) . ' kesediaan guru berhasil dihapus');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'clear_all':
    case 'delete_all':
        try {
            db()->query("DELETE FROM sch_kesediaan");
            db()->query("ALTER TABLE sch_kesediaan AUTO_INCREMENT = 1");
            json_response(200, true, 'Semua data kesediaan mengajar berhasil dihapus');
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
            db()->query("DELETE FROM sch_kesediaan"); // Clear all previous kesediaan data as requested
            db()->query("ALTER TABLE sch_kesediaan AUTO_INCREMENT = 1");

            // Lookups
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
            
            // Get all Jam Pembelajaran mapped by hari
            // The instruction says "artinya guru dengan kode SAY, memilih hari senin s.d kamis dan akan ter-checkbox otomatis semua jam" (only Tipe Pembelajaran usually?)
            // We'll map all Jam Belajar
            $jamMap = [];
            foreach(db()->query("SELECT id, LOWER(hari) as hari FROM sch_jam_belajar WHERE tipe = 'Pembelajaran'")->fetchAll() as $j) { 
                $jamMap[$j['hari']][] = $j['id']; 
            }

            $stmt = db()->prepare("INSERT IGNORE INTO sch_kesediaan (guru_id, jam_belajar_id) VALUES (?, ?)");
            foreach ($data as $row) {
                // Example column: Kode Guru, Hari
                $gId = $guruMap[$row['Kode Guru']] ?? null;
                if ($gId && !empty($row['Hari'])) {
                    // Hari can be a single word or comma-separated if we want to support flexible imports or just specific fields 'senin', 'selasa' etc.
                    // Based on instruction: "SAY|senin|selasa|rabu|kamis|" -> maybe the row has multiple hari columns or a comma separated string
                    // Let's iterate all keys in the row looking for day names
                    $daysProvided = [];
                    foreach($row as $key => $val) {
                        if(strtolower($key) !== 'kode guru' && !empty($val)) {
                            // The cell might contain a 'v' or 'yes' or be the day name itself. For safety, if column matches a day name conceptually:
                            $dayRaw = strtolower(trim($val));
                            if(isset($jamMap[$dayRaw])) {
                                $daysProvided[] = $dayRaw;
                            } else if (isset($jamMap[strtolower($key)])) {
                                // if Header is the day name and val is 'yes' or something
                                $daysProvided[] = strtolower($key);
                            }
                        }
                    }
                    
                    // Insert for each identified day
                    foreach($daysProvided as $d) {
                        foreach($jamMap[$d] as $jId) {
                            $stmt->execute([$gId, $jId]);
                        }
                    }
                }
            }
            db()->commit();
            json_response(200, true, 'Import kesediaan berhasil. Data lama dihapus.');
        } catch(PDOException $e) {
            db()->rollBack();
            json_response(500, false, 'Gagal import: ' . $e->getMessage());
        }
        break;

    default:
        json_response(400, false, 'Invalid action');
}
