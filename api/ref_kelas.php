<?php
/**
 * E-Portal API untuk Data Referensi Kelas
 * CRUD for ref_kelas table
 */
require_once __DIR__ . '/config.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list': listRefKelas(); break;
    case 'create': createRefKelas(); break;
    case 'update': updateRefKelas(); break;
    case 'delete': deleteRefKelas(); break;
    case 'get': getRefKelas(); break;
    case 'list_teachers': listTeachers(); break;
    default: json_response(400, false, 'Action tidak valid.');
}

function syncRefKelasFromStudents() {
    try {
        $pdo = db();
        
        // Fetch all distinct classes from active students in active academic year
        $activeYear = get_active_academic_year();
        $activeYearId = (int)($activeYear['id'] ?? 0);
        if ($activeYearId > 0) {
            $stmt = $pdo->prepare("SELECT DISTINCT kelas FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas IS NOT NULL AND kelas != ''");
            $stmt->execute([$activeYearId]);
        } else {
            $stmt = $pdo->query("SELECT DISTINCT kelas FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas IS NOT NULL AND kelas != ''");
        }
        $studentClasses = $stmt->fetchAll(PDO::FETCH_COLUMN);
        
        if (empty($studentClasses)) {
            return;
        }
        
        // Fetch existing classes in ref_kelas
        $stmtExisting = $pdo->query("SELECT DISTINCT nama_kelas FROM ref_kelas");
        $existingClasses = $stmtExisting->fetchAll(PDO::FETCH_COLUMN);
        $existingClassesLower = array_map('strtolower', $existingClasses);
        
        $stmtInsert = $pdo->prepare("INSERT INTO ref_kelas (tingkat, nama_kelas, keterangan) VALUES (?, ?, ?)");
        
        foreach ($studentClasses as $rawKelas) {
            $rawKelasTrimmed = trim($rawKelas);
            if (in_array(strtolower($rawKelasTrimmed), $existingClassesLower)) {
                continue; // Already exists
            }
            
            // Parse tingkat from raw kelas (e.g. "10.1" -> tingkat = "10")
            if (preg_match('/^([a-zA-Z0-9]+)[\s\.\-](.+)$/', $rawKelasTrimmed, $matches)) {
                $tingkat = $matches[1];
                $nama_kelas = $rawKelasTrimmed;
            } else {
                $tingkat = $rawKelasTrimmed;
                $nama_kelas = $rawKelasTrimmed;
            }
            
            $stmtInsert->execute([$tingkat, $nama_kelas, 'Sinkronisasi Otomatis dari Data Siswa']);
        }
    } catch (Exception $e) {
        // Silent catch to prevent API failure
    }
}

function listRefKelas() {
    auth_check();
    // Auto-sync classes from students table
    syncRefKelasFromStudents();

    $stmt = db()->prepare("
        SELECT r.*, u.nama_lengkap as wali_kelas_nama 
        FROM ref_kelas r 
        LEFT JOIN users u ON r.wali_kelas_id = u.id AND u.status = 1
        ORDER BY r.tingkat ASC, r.nama_kelas ASC
    ");
    $stmt->execute();
    json_response(200, true, 'Data kelas berhasil dimuat.', $stmt->fetchAll(PDO::FETCH_ASSOC));
}

function getRefKelas() {
    auth_check();
    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    $stmt = db()->prepare("SELECT * FROM ref_kelas WHERE id = ?");
    $stmt->execute([$id]);
    json_response(200, true, 'OK', $stmt->fetch(PDO::FETCH_ASSOC));
}

function createRefKelas() {
    portal_require_permission('referensi_manage');
    $input = get_input();
    $tingkat = sanitize($input['tingkat'] ?? '');
    $nama_kelas = sanitize($input['nama_kelas'] ?? '');
    $keterangan = sanitize($input['keterangan'] ?? '');
    $wali_kelas_id = isset($input['wali_kelas_id']) && (int)$input['wali_kelas_id'] > 0 ? (int)$input['wali_kelas_id'] : null;
    
    if (!$tingkat || !$nama_kelas) json_response(400, false, 'Tingkat dan Nama Kelas wajib diisi.');
    
    $stmt = db()->prepare("INSERT INTO ref_kelas (tingkat, nama_kelas, wali_kelas_id, keterangan) VALUES (?, ?, ?, ?)");
    $stmt->execute([$tingkat, $nama_kelas, $wali_kelas_id, $keterangan]);

    // Keep sch_kelas and acad_kelas in sync
    try {
        $stmtSync1 = db()->prepare("UPDATE sch_kelas SET wali_id = ? WHERE nama_kelas = ?");
        $stmtSync1->execute([$wali_kelas_id, $nama_kelas]);
        $stmtSync2 = db()->prepare("UPDATE acad_kelas SET wali_id = ? WHERE nama_kelas = ?");
        $stmtSync2->execute([$wali_kelas_id, $nama_kelas]);
    } catch (Exception $e) {}

    json_response(201, true, 'Data Kelas berhasil ditambahkan.');
}

function updateRefKelas() {
    portal_require_permission('referensi_manage');
    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $tingkat = sanitize($input['tingkat'] ?? '');
    $nama_kelas = sanitize($input['nama_kelas'] ?? '');
    $keterangan = sanitize($input['keterangan'] ?? '');
    $wali_kelas_id = isset($input['wali_kelas_id']) && (int)$input['wali_kelas_id'] > 0 ? (int)$input['wali_kelas_id'] : null;
    
    if (!$id || !$tingkat || !$nama_kelas) json_response(400, false, 'ID, Tingkat dan Nama Kelas wajib diisi.');
    
    $stmt = db()->prepare("UPDATE ref_kelas SET tingkat=?, nama_kelas=?, wali_kelas_id=?, keterangan=? WHERE id=?");
    $stmt->execute([$tingkat, $nama_kelas, $wali_kelas_id, $keterangan, $id]);

    // Keep sch_kelas and acad_kelas in sync
    try {
        $stmtSync1 = db()->prepare("UPDATE sch_kelas SET wali_id = ? WHERE nama_kelas = ?");
        $stmtSync1->execute([$wali_kelas_id, $nama_kelas]);
        $stmtSync2 = db()->prepare("UPDATE acad_kelas SET wali_id = ? WHERE nama_kelas = ?");
        $stmtSync2->execute([$wali_kelas_id, $nama_kelas]);
    } catch (Exception $e) {}

    json_response(200, true, 'Data Kelas berhasil diperbarui.');
}

function deleteRefKelas() {
    portal_require_permission('referensi_manage');
    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if (!$id) json_response(400, false, 'ID tidak valid.');
    
    try {
        db()->beginTransaction();
        
        // Get class name before deletion
        $stmtGet = db()->prepare("SELECT nama_kelas FROM ref_kelas WHERE id = ?");
        $stmtGet->execute([$id]);
        $classRow = $stmtGet->fetch(PDO::FETCH_ASSOC);
        
        if ($classRow && !empty($classRow['nama_kelas'])) {
            $namaKelas = $classRow['nama_kelas'];
            // Unassign active-year students currently assigned to this deleted class so syncRefKelasFromStudents won't auto-recreate it
            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);
            if ($activeYearId > 0) {
                $stmtUpd = db()->prepare("UPDATE students SET kelas = '' WHERE academic_year_id = ? AND LOWER(TRIM(kelas)) = LOWER(TRIM(?))");
                $stmtUpd->execute([$activeYearId, $namaKelas]);
            } else {
                $stmtUpd = db()->prepare("UPDATE students SET kelas = '' WHERE LOWER(TRIM(kelas)) = LOWER(TRIM(?))");
                $stmtUpd->execute([$namaKelas]);
            }
        }
        
        $stmt = db()->prepare("DELETE FROM ref_kelas WHERE id = ?");
        $stmt->execute([$id]);
        
        db()->commit();
        json_response(200, true, 'Data Kelas berhasil dihapus.');
    } catch (Exception $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Gagal menghapus data kelas: ' . $e->getMessage());
    }
}

function listTeachers() {
    portal_require_any_permission(['referensi_manage', 'students_manage', 'gurus_manage']);
    $stmt = db()->prepare("SELECT id, username, nama_lengkap FROM users WHERE role = 'guru' AND status = 1 ORDER BY nama_lengkap ASC");
    $stmt->execute();
    json_response(200, true, 'Daftar guru.', $stmt->fetchAll(PDO::FETCH_ASSOC));
}
