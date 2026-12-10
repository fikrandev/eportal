<?php
/**
 * Kelas API for E-Schedule
 */
require_once __DIR__ . '/auth_helper.php';

$user = acad_auth();
$action = isset($_GET['action']) ? $_GET['action'] : 'list';

try {
    $colChk = db()->query("SHOW COLUMNS FROM sch_kelas LIKE 'wali_id'");
    if ($colChk && !$colChk->fetch()) {
        db()->exec("ALTER TABLE sch_kelas ADD COLUMN wali_id INT NULL AFTER nama_kelas");
    }
} catch (Exception $e) {}

switch ($action) {
    case 'list':
        try {
            $stmt = db()->query("
                SELECT k.*, COALESCE(u.nama_lengkap, ur.nama_lengkap) as wali_nama 
                FROM sch_kelas k 
                LEFT JOIN users u ON k.wali_id = u.id AND u.status = 1
                LEFT JOIN ref_kelas r ON k.nama_kelas = r.nama_kelas
                LEFT JOIN users ur ON r.wali_kelas_id = ur.id AND ur.status = 1
                ORDER BY k.rombel ASC, k.nama_kelas ASC
            ");
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Fallback if sch_kelas is empty: load from ref_kelas
            if (empty($data)) {
                $checkRef = db()->query("SHOW TABLES LIKE 'ref_kelas'")->fetch();
                if ($checkRef) {
                    $stmtRef = db()->query("SELECT id, tingkat as rombel, nama_kelas FROM ref_kelas ORDER BY tingkat ASC, nama_kelas ASC");
                    $data = $stmtRef->fetchAll(PDO::FETCH_ASSOC);
                }
            }

            // Fallback 2: load distinct from active students in active academic year
            if (empty($data)) {
                $activeYear = get_active_academic_year();
                $activeYearId = (int)($activeYear['id'] ?? 0);
                if ($activeYearId > 0) {
                    $stmtStd = db()->prepare("SELECT DISTINCT kelas as nama_kelas, kelas as rombel FROM students WHERE academic_year_id = ? AND kelas IS NOT NULL AND kelas != '' AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY kelas ASC");
                    $stmtStd->execute([$activeYearId]);
                } else {
                    $stmtStd = db()->query("SELECT DISTINCT kelas as nama_kelas, kelas as rombel FROM students WHERE kelas IS NOT NULL AND kelas != '' AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY kelas ASC");
                }
                $raw = $stmtStd->fetchAll(PDO::FETCH_ASSOC);
                $data = array_map(function($idx, $r) {
                    return ['id' => $idx + 1, 'rombel' => $r['rombel'], 'nama_kelas' => $r['nama_kelas']];
                }, array_keys($raw), $raw);
            }

            json_response(200, true, 'Sukses', $data);
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal memuat kelas: ' . $e->getMessage());
        }
        break;

    case 'create':
        module_rbac_require_edit($user['rbac'], 'sch_kelas');
        $input = get_input();
        try {
            $wali_id = isset($input['wali_id']) && $input['wali_id'] !== '' ? (int)$input['wali_id'] : null;
            $stmt = db()->prepare("INSERT INTO sch_kelas (rombel, nama_kelas, wali_id) VALUES (?, ?, ?)");
            $stmt->execute([$input['rombel'], $input['nama_kelas'], $wali_id]);
            json_response(200, true, 'Data kelas berhasil ditambahkan', ['id' => db()->lastInsertId()]);
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'update':
        module_rbac_require_edit($user['rbac'], 'sch_kelas');
        $input = get_input();
        try {
            $wali_id = isset($input['wali_id']) && $input['wali_id'] !== '' ? (int)$input['wali_id'] : null;
            $stmt = db()->prepare("UPDATE sch_kelas SET rombel=?, nama_kelas=?, wali_id=? WHERE id=?");
            $stmt->execute([$input['rombel'], $input['nama_kelas'], $wali_id, $input['id']]);
            json_response(200, true, 'Data kelas berhasil diupdate');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'delete':
        module_rbac_require_edit($user['rbac'], 'sch_kelas');
        $input = get_input();
        try {
            db()->beginTransaction();
            if (isset($input['ids']) && is_array($input['ids'])) {
                $ids = array_map('intval', $input['ids']);
                $ids = array_filter($ids, function($val) { return $val > 0; });
                if (empty($ids)) {
                    db()->rollBack();
                    json_response(400, false, 'ID tidak valid.');
                }
                $inQuery = implode(',', array_fill(0, count($ids), '?'));
                db()->prepare("DELETE FROM sch_distribusi WHERE kelas_id IN ($inQuery)")->execute($ids);
                db()->prepare("DELETE FROM sch_jadwal WHERE kelas_id IN ($inQuery)")->execute($ids);
                $stmt = db()->prepare("DELETE FROM sch_kelas WHERE id IN ($inQuery)");
                $stmt->execute($ids);
                db()->commit();
                json_response(200, true, count($ids) . ' kelas berhasil dihapus.');
            } else {
                $id = (int)($input['id'] ?? 0);
                if ($id <= 0) {
                    db()->rollBack();
                    json_response(400, false, 'ID tidak valid.');
                }
                db()->prepare("DELETE FROM sch_distribusi WHERE kelas_id = ?")->execute([$id]);
                db()->prepare("DELETE FROM sch_jadwal WHERE kelas_id = ?")->execute([$id]);
                $stmt = db()->prepare("DELETE FROM sch_kelas WHERE id=?");
                $stmt->execute([$id]);
                db()->commit();
                json_response(200, true, 'Data kelas berhasil dihapus');
            }
        } catch (PDOException $e) {
            if (db()->inTransaction()) db()->rollBack();
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'import':
        module_rbac_require_edit($user['rbac'], 'sch_kelas');
        $input = get_input();
        $data = $input['data'] ?? [];
        if (!is_array($data) || empty($data)) json_response(400, false, 'Data kosong');
        
        try {
            db()->beginTransaction();
            db()->query("DELETE FROM sch_kelas");
            db()->query("ALTER TABLE sch_kelas AUTO_INCREMENT = 1");

            $stmt = db()->prepare("INSERT INTO sch_kelas (rombel, nama_kelas) VALUES (?, ?)");
            foreach ($data as $row) {
                if(!empty($row['Rombel']) && !empty($row['Nama Kelas'])){
                    $stmt->execute([$row['Rombel'], $row['Nama Kelas']]);
                }
            }
            db()->commit();
            json_response(200, true, 'Import data kelas berhasil. Data sebelumnya dihapus.');
        } catch(PDOException $e) {
            db()->rollBack();
            json_response(500, false, 'Gagal import: ' . $e->getMessage());
        }
        break;
    case 'import_portal':
        module_rbac_require_edit($user['rbac'], 'sch_kelas');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }

        try {
            // Get current existing classes to avoid duplicates
            $stmtExist = db()->query("SELECT nama_kelas FROM sch_kelas");
            $existing = $stmtExist->fetchAll(PDO::FETCH_COLUMN);
            $existingLower = array_map('strtolower', $existing);

            // Fetch distinct classes from active students in active academic year
            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);
            if ($activeYearId > 0) {
                $stmtPortal = db()->prepare("SELECT DISTINCT kelas FROM students WHERE academic_year_id = ? AND kelas != '' AND kelas IS NOT NULL AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
                $stmtPortal->execute([$activeYearId]);
            } else {
                $stmtPortal = db()->query("SELECT DISTINCT kelas FROM students WHERE kelas != '' AND kelas IS NOT NULL AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
            }
            $portalClasses = $stmtPortal->fetchAll(PDO::FETCH_COLUMN);

            $insertedCount = 0;
            $stmtInsert = db()->prepare("INSERT INTO sch_kelas (rombel, nama_kelas) VALUES (?, ?)");

            foreach ($portalClasses as $kelas) {
                $kelasName = trim($kelas);
                if (in_array(strtolower($kelasName), $existingLower)) continue;

                // Simple parser to extract Tingkat (Rombel)
                $parts = explode(' ', $kelasName);
                $tingkat = isset($parts[0]) ? (int)$parts[0] : 0;
                if ($tingkat == 0) $tingkat = 1; // Default rombel if unable to parse

                $stmtInsert->execute([$tingkat, $kelasName]);
                $insertedCount++;
            }

            if ($insertedCount > 0) {
                json_response(200, true, "$insertedCount kelas baru berhasil diimpor dari E-Portal.");
            } else {
                json_response(200, true, 'Tidak ada kelas baru untuk diimpor. Semua kelas sudah sinkron.');
            }
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        break;

    default:
        json_response(400, false, 'Invalid action');
}
