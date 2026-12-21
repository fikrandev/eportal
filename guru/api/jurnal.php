<?php
/**
 * Guru App — Jurnal Mengajar API
 * CRUD operations for teaching journal
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../api/notifications.php';
$user = guru_auth();

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        listJurnal($user);
        break;
    case 'list_izin':
        listIzin($user);
        break;
    case 'create_izin':
        createIzin($user);
        break;
    case 'get':
        getJurnal($user);
        break;
    case 'create':
        createJurnal($user);
        break;
    case 'update':
        updateJurnal($user);
        break;
    case 'delete':
        deleteJurnal($user);
        break;
    case 'meta':
        getJurnalMeta($user);
        break;
    case 'students':
        getStudentsByKelas($user);
        break;
    case 'wali_kelas_list':
        listJurnalWaliKelas($user);
        break;
    case 'wali_kelas_rekap':
        rekapAbsensiWaliKelas($user);
        break;
    case 'wali_kelas_daily_absen':
        dailyAbsenWaliKelas($user);
        break;
    case 'dashboard_stats':
        getDashboardStats($user);
        break;
    case 'guru_wali_students':
        getGuruWaliStudents($user);
        break;
    case 'guru_wali_rekap':
        rekapAbsensiGuruWali($user);
        break;
    case 'guru_wali_daily_absen':
        dailyAbsenGuruWali($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function helper_save_jurnal_photos($photosInput, $maxPhotos = 3) {
    if (empty($photosInput)) return null;

    if (is_string($photosInput)) {
        $decoded = json_decode($photosInput, true);
        if (is_array($decoded)) {
            $photosInput = $decoded;
        } else {
            $photosInput = [$photosInput];
        }
    }

    if (!is_array($photosInput)) return null;

    $uploadRoot = realpath(__DIR__ . '/../../uploads') ?: (__DIR__ . '/../../uploads');
    $targetDir = $uploadRoot . '/jurnal';
    if (!is_dir($targetDir)) {
        @mkdir($targetDir, 0777, true);
    }

    $savedPaths = [];
    $count = 0;

    foreach ($photosInput as $photo) {
        if ($count >= $maxPhotos) break;
        if (empty($photo) || !is_string($photo)) continue;

        if (strpos($photo, 'uploads/') === 0 || strpos($photo, 'http://') === 0 || strpos($photo, 'https://') === 0) {
            $savedPaths[] = $photo;
            $count++;
            continue;
        }

        if (preg_match('/^data:image\/(\w+);base64,/', $photo, $typeMatch)) {
            $ext = strtolower($typeMatch[1]);
            if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'])) $ext = 'jpg';
            if ($ext === 'jpeg') $ext = 'jpg';

            $base64Body = substr($photo, strpos($photo, ',') + 1);
            $binary = base64_decode($base64Body);
            if ($binary !== false && strlen($binary) > 0) {
                $filename = 'jurnal_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                $filePath = $targetDir . '/' . $filename;
                file_put_contents($filePath, $binary);
                $savedPaths[] = 'uploads/jurnal/' . $filename;
                $count++;
            }
        }
    }

    return !empty($savedPaths) ? json_encode($savedPaths) : null;
}

/**
 * List jurnal entries for teacher
 */
function listJurnal($user) {
    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : '';

        $where = "j.academic_year_id = ? AND j.guru_id = ?";
        $params = [$year_id, $user['user_id']];

        if (!empty($tanggal_akhir)) {
            $where .= " AND j.tanggal BETWEEN ? AND ?";
            $params[] = $tanggal;
            $params[] = $tanggal_akhir;
        } else {
            $where .= " AND j.tanggal = ?";
            $params[] = $tanggal;
        }

        $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
        if ($kelas_id > 0) {
            $where .= " AND j.kelas_id = ?";
            $params[] = $kelas_id;
        }

        $jenis = isset($_GET['jenis_jurnal']) ? trim($_GET['jenis_jurnal']) : '';
        if (!empty($jenis)) {
            $where .= " AND j.jenis_jurnal = ?";
            $params[] = $jenis;
        }

        $stmt = db()->prepare("
            SELECT j.*, k.nama_kelas, m.nama_mapel, s.nama as student_nama, s.nis as student_nis, s.kelas as student_kelas
            FROM acad_jurnal j
            LEFT JOIN sch_kelas k ON j.kelas_id = k.id
            LEFT JOIN sch_mapel m ON j.mapel_id = m.id
            LEFT JOIN students s ON j.student_id = s.id
            WHERE $where
            ORDER BY j.tanggal DESC, j.jam_ke ASC, j.created_at DESC
        ");
        $stmt->execute($params);
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

        json_response(200, true, 'Data jurnal dimuat.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get single jurnal by ID
 */
function getJurnal($user) {
    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    try {
        $stmt = db()->prepare("
            SELECT j.*, k.nama_kelas, m.nama_mapel, s.nama as student_nama, s.nis as student_nis, s.kelas as student_kelas
            FROM acad_jurnal j
            LEFT JOIN sch_kelas k ON j.kelas_id = k.id
            LEFT JOIN sch_mapel m ON j.mapel_id = m.id
            LEFT JOIN students s ON j.student_id = s.id
            WHERE j.id = ? AND j.guru_id = ?
        ");
        $stmt->execute([$id, $user['user_id']]);
        $data = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$data) json_response(404, false, 'Jurnal tidak ditemukan.');

        $data['absensi'] = [];
        if ($data['jenis_jurnal'] === 'kbm' && !empty($data['kelas_id'])) {
            $jam_ke_int = 0;
            if (preg_match('/(\d+)/', $data['jam_ke'], $matches)) {
                $jam_ke_int = (int)$matches[1];
            }

            $stmtAbs = db()->prepare("
                SELECT student_id, status, keterangan 
                FROM acad_absensi 
                WHERE tanggal = ? AND kelas_id = ? AND jam_ke = ?
            ");
            $stmtAbs->execute([$data['tanggal'], $data['kelas_id'], $jam_ke_int]);
            $data['absensi'] = $stmtAbs->fetchAll(PDO::FETCH_ASSOC);
        }

        json_response(200, true, 'Data jurnal.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Create new jurnal entry
 */
function createJurnal($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $allowedJenis = ['kbm', 'kepsek', 'waka', 'tendik', 'bk', 'guru_wali', 'wali_kelas', 'non_kbm'];
    $jenis_jurnal = isset($input['jenis_jurnal']) && in_array($input['jenis_jurnal'], $allowedJenis, true) ? $input['jenis_jurnal'] : 'kbm';
    $tanggal = isset($input['tanggal']) ? $input['tanggal'] : date('Y-m-d');
    
    // Strict restriction: Can only fill journal for today
    if ($tanggal !== date('Y-m-d')) {
        json_response(400, false, 'Jurnal hanya bisa diisi pada hari ini.');
    }

    $active_year = get_active_academic_year();
    $year_id = $active_year['id'] ?? 0;
    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';

    // ==========================================
    // 1. NON-KBM ACTIVITY JOURNAL (Guru Non-Mapel)
    // ==========================================
    if ($jenis_jurnal === 'non_kbm') {
        if (empty($catatan)) {
            json_response(400, false, 'Catatan kegiatan wajib diisi.');
        }

        $foto_kegiatan = helper_save_jurnal_photos($input['foto_kegiatan'] ?? null);

        try {
            $stmt = db()->prepare("
                INSERT INTO acad_jurnal (guru_id, academic_year_id, jenis_jurnal, tanggal, catatan, foto_kegiatan)
                VALUES (?, ?, 'non_kbm', ?, ?, ?)
            ");
            $stmt->execute([$user['user_id'], $year_id, $tanggal, $catatan, $foto_kegiatan]);
            $jurnal_id = db()->lastInsertId();

            json_response(201, true, 'Jurnal kegiatan berhasil disimpan.', ['id' => $jurnal_id]);
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        return;
    }

    // ==========================================
    // 2. WALI KELAS JOURNAL (Catatan Wali Kelas)
    // ==========================================
    if ($jenis_jurnal === 'wali_kelas') {
        if (empty($catatan)) {
            json_response(400, false, 'Catatan kegiatan wali kelas wajib diisi.');
        }

        // Get homeroom class ID
        $stmtWali = db()->prepare("SELECT id, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ? LIMIT 1");
        $stmtWali->execute([$user['user_id']]);
        $wali = $stmtWali->fetch(PDO::FETCH_ASSOC);

        $kelas_id = null;
        if ($wali) {
            $stmtSK = db()->prepare("SELECT id FROM sch_kelas WHERE nama_kelas = ? LIMIT 1");
            $stmtSK->execute([$wali['nama_kelas']]);
            $kelas_id = $stmtSK->fetchColumn() ?: null;
        }

        $foto_kegiatan = helper_save_jurnal_photos($input['foto_kegiatan'] ?? null);

        try {
            $stmt = db()->prepare("
                INSERT INTO acad_jurnal (guru_id, kelas_id, academic_year_id, jenis_jurnal, tanggal, catatan, foto_kegiatan)
                VALUES (?, ?, ?, 'wali_kelas', ?, ?, ?)
            ");
            $stmt->execute([$user['user_id'], $kelas_id, $year_id, $tanggal, $catatan, $foto_kegiatan]);
            $jurnal_id = db()->lastInsertId();

            json_response(201, true, 'Jurnal kegiatan wali kelas berhasil disimpan.', ['id' => $jurnal_id]);
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        return;
    }

    // ==========================================
    // 2.5 GURU WALI / BK JOURNAL (Pembimbing Akademik & Konseling)
    // ==========================================
    if ($jenis_jurnal === 'guru_wali' || $jenis_jurnal === 'bk') {
        $labelJ = $jenis_jurnal === 'bk' ? 'BK' : 'guru wali';
        if (empty($catatan)) {
            json_response(400, false, "Catatan kegiatan {$labelJ} wajib diisi.");
        }
        
        $foto_kegiatan = helper_save_jurnal_photos($input['foto_kegiatan'] ?? null);
        $student_id = !empty($input['student_id']) ? (int)$input['student_id'] : null;

        try {
            $stmt = db()->prepare("
                INSERT INTO acad_jurnal (guru_id, student_id, academic_year_id, jenis_jurnal, tanggal, catatan, foto_kegiatan)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$user['user_id'], $student_id, $year_id, $jenis_jurnal, $tanggal, $catatan, $foto_kegiatan]);
            $jurnal_id = db()->lastInsertId();

            json_response(201, true, "Jurnal kegiatan {$labelJ} berhasil disimpan.", ['id' => $jurnal_id]);
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        return;
    }

    // ==========================================
    // 3. WAKA / KEPSEK / TENDIK JOURNAL
    // ==========================================
    if (in_array($jenis_jurnal, ['waka', 'kepsek', 'tendik'], true)) {
        $labelMap = ['waka' => 'Waka', 'kepsek' => 'Kepala Sekolah', 'tendik' => 'Tenaga Kependidikan'];
        $lbl = $labelMap[$jenis_jurnal] ?? $jenis_jurnal;
        if (empty($catatan)) {
            json_response(400, false, "Catatan kegiatan {$lbl} wajib diisi.");
        }

        $foto_kegiatan = helper_save_jurnal_photos($input['foto_kegiatan'] ?? null);

        try {
            $stmt = db()->prepare("
                INSERT INTO acad_jurnal (guru_id, academic_year_id, jenis_jurnal, tanggal, catatan, foto_kegiatan)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$user['user_id'], $year_id, $jenis_jurnal, $tanggal, $catatan, $foto_kegiatan]);
            $jurnal_id = db()->lastInsertId();

            json_response(201, true, "Jurnal kegiatan {$lbl} berhasil disimpan.", ['id' => $jurnal_id]);
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        return;
    }

    // ==========================================
    // 3. REGULAR KBM JOURNAL (Guru Mengajar)
    // ==========================================
    $kelas_id = isset($input['kelas_id']) ? (int)$input['kelas_id'] : 0;
    $mapel_id = isset($input['mapel_id']) ? (int)$input['mapel_id'] : 0;
    $jam_ke = isset($input['jam_ke']) ? trim($input['jam_ke']) : '';
    $tp = isset($input['tujuan_pembelajaran']) ? trim($input['tujuan_pembelajaran']) : '';
    $iptp = isset($input['indikator_tp']) ? trim($input['indikator_tp']) : '';
    $absensi = isset($input['absensi']) ? $input['absensi'] : [];

    if ($kelas_id <= 0 || $mapel_id <= 0 || empty($jam_ke)) {
        json_response(400, false, 'Kelas, Mata Pelajaran, dan Jam wajib diisi.');
    }

    try {
        // Check for duplicate
        $stmtCheck = db()->prepare("
            SELECT id FROM acad_jurnal 
            WHERE guru_id = ? AND kelas_id = ? AND mapel_id = ? AND tanggal = ? AND jam_ke = ? AND academic_year_id = ? AND jenis_jurnal = 'kbm'
        ");
        $stmtCheck->execute([$user['user_id'], $kelas_id, $mapel_id, $tanggal, $jam_ke, $year_id]);
        if ($stmtCheck->fetch()) {
            json_response(409, false, 'Jurnal untuk jadwal ini sudah pernah diisi.');
        }

        // Compile absent list dynamically
        $absent_list = [];
        if (is_array($absensi) && count($absensi) > 0) {
            $student_ids = array_column($absensi, 'student_id');
            if (count($student_ids) > 0) {
                $placeholders = implode(',', array_fill(0, count($student_ids), '?'));
                $stmtSt = db()->prepare("SELECT id, nama FROM students WHERE id IN ($placeholders)");
                $stmtSt->execute($student_ids);
                $students_lookup = [];
                while ($row = $stmtSt->fetch()) {
                    $students_lookup[$row['id']] = $row['nama'];
                }
                
                foreach ($absensi as $a) {
                    $status = $a['status'] ?? 'H';
                    if ($status !== 'H') {
                        $name = $students_lookup[$a['student_id']] ?? '';
                        if ($name !== '') {
                            $status_label = ($status === 'S') ? 'Sakit' : (($status === 'I') ? 'Izin' : 'Alpa');
                            $absent_list[] = "$name ($status_label)";
                        }
                    }
                }
            }
        }
        $siswa_tidak_hadir = count($absent_list) > 0 ? implode("\n", $absent_list) : 'Semua Hadir';

        db()->beginTransaction();

        $stmt = db()->prepare("
            INSERT INTO acad_jurnal (guru_id, kelas_id, mapel_id, academic_year_id, jenis_jurnal, tanggal, jam_ke, tujuan_pembelajaran, indikator_tp, catatan, siswa_tidak_hadir)
            VALUES (?, ?, ?, ?, 'kbm', ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $user['user_id'], $kelas_id, $mapel_id, $year_id, $tanggal, $jam_ke, $tp, $iptp, $catatan, $siswa_tidak_hadir
        ]);

        $jurnal_id = db()->lastInsertId();

        // Save to acad_absensi (supports merged jam_ke like "2-3" or "1,2,3")
        if (is_array($absensi) && count($absensi) > 0) {
            $jams = [];
            if (preg_match('/(\d+)\s*-\s*(\d+)/', $jam_ke, $matches)) {
                for ($j = (int)$matches[1]; $j <= (int)$matches[2]; $j++) {
                    $jams[] = $j;
                }
            } elseif (preg_match('/(\d+)/', $jam_ke, $matches)) {
                $jams[] = (int)$matches[1];
            }
            if (empty($jams)) $jams = [0];
            
            foreach ($absensi as $a) {
                $student_id = (int)($a['student_id'] ?? 0);
                $status = in_array($a['status'] ?? 'H', ['H','S','I','A']) ? $a['status'] : 'H';
                $keterangan = isset($a['keterangan']) ? trim($a['keterangan']) : '';
                
                if ($student_id > 0) {
                    foreach ($jams as $jam_int) {
                        $stmtAbs = db()->prepare("
                            INSERT INTO acad_absensi (student_id, kelas_id, academic_year_id, tanggal, jam_ke, status, keterangan, sumber, dicatat_oleh)
                            VALUES (?, ?, ?, ?, ?, ?, ?, 'jurnal', ?)
                            ON DUPLICATE KEY UPDATE
                                status = IF(sumber = 'jurnal' OR jam_ke >= 4, VALUES(status), status),
                                keterangan = IF(sumber = 'jurnal' OR jam_ke >= 4, VALUES(keterangan), keterangan),
                                dicatat_oleh = IF(sumber = 'jurnal' OR jam_ke >= 4, VALUES(dicatat_oleh), dicatat_oleh),
                                sumber = IF(sumber = 'jurnal' OR jam_ke >= 4, 'jurnal', sumber)
                        ");
                        $stmtAbs->execute([$student_id, $kelas_id, $year_id, $tanggal, $jam_int, $status, $keterangan, $user['user_id']]);
                    }
                }
            }
        }

        db()->commit();
        json_response(201, true, 'Jurnal mengajar berhasil disimpan.', ['id' => $jurnal_id]);
    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Update jurnal entry
 */
function updateJurnal($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    // Strict restriction: Can only edit today's journal
    try {
        $stmtCheckDate = db()->prepare("SELECT * FROM acad_jurnal WHERE id = ? AND guru_id = ?");
        $stmtCheckDate->execute([$id, $user['user_id']]);
        $existingJurnal = $stmtCheckDate->fetch(PDO::FETCH_ASSOC);
        if (!$existingJurnal) {
            json_response(404, false, 'Jurnal tidak ditemukan.');
        }
        if ($existingJurnal['tanggal'] !== date('Y-m-d')) {
            json_response(400, false, 'Hanya jurnal hari ini yang dapat diubah.');
        }
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }

    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';

    if (in_array($existingJurnal['jenis_jurnal'], ['non_kbm', 'wali_kelas', 'guru_wali', 'waka', 'kepsek', 'tendik', 'bk'], true)) {
        if (empty($catatan)) {
            json_response(400, false, 'Catatan kegiatan wajib diisi.');
        }

        $hasFotoInput = array_key_exists('foto_kegiatan', $input);
        try {
            $updateFields = ["catatan = ?"];
            $params = [$catatan];

            if (in_array($existingJurnal['jenis_jurnal'], ['guru_wali', 'bk'], true) && array_key_exists('student_id', $input)) {
                $student_id = !empty($input['student_id']) ? (int)$input['student_id'] : null;
                $updateFields[] = "student_id = ?";
                $params[] = $student_id;
            }

            if ($hasFotoInput) {
                $foto_kegiatan = helper_save_jurnal_photos($input['foto_kegiatan'] ?? null);
                $updateFields[] = "foto_kegiatan = ?";
                $params[] = $foto_kegiatan;
            }

            $params[] = $id;
            $params[] = $user['user_id'];
            $stmt = db()->prepare("UPDATE acad_jurnal SET " . implode(', ', $updateFields) . " WHERE id = ? AND guru_id = ?");
            $stmt->execute($params);
            json_response(200, true, 'Jurnal kegiatan berhasil diperbarui.');
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        return;
    }

    // KBM update
    $tp = isset($input['tujuan_pembelajaran']) ? trim($input['tujuan_pembelajaran']) : '';
    $iptp = isset($input['indikator_tp']) ? trim($input['indikator_tp']) : '';
    $absensi = isset($input['absensi']) ? $input['absensi'] : [];

    try {
        // Compile absent list dynamically
        $absent_list = [];
        if (is_array($absensi) && count($absensi) > 0) {
            $student_ids = array_column($absensi, 'student_id');
            if (count($student_ids) > 0) {
                $placeholders = implode(',', array_fill(0, count($student_ids), '?'));
                $stmtSt = db()->prepare("SELECT id, nama FROM students WHERE id IN ($placeholders)");
                $stmtSt->execute($student_ids);
                $students_lookup = [];
                while ($row = $stmtSt->fetch()) {
                    $students_lookup[$row['id']] = $row['nama'];
                }
                
                foreach ($absensi as $a) {
                    $status = $a['status'] ?? 'H';
                    if ($status !== 'H') {
                        $name = $students_lookup[$a['student_id']] ?? '';
                        if ($name !== '') {
                            $status_label = ($status === 'S') ? 'Sakit' : (($status === 'I') ? 'Izin' : 'Alpa');
                            $absent_list[] = "$name ($status_label)";
                        }
                    }
                }
            }
        }
        $siswa_tidak_hadir = count($absent_list) > 0 ? implode("\n", $absent_list) : 'Semua Hadir';

        db()->beginTransaction();

        $stmt = db()->prepare("
            UPDATE acad_jurnal SET tujuan_pembelajaran = ?, indikator_tp = ?, catatan = ?, siswa_tidak_hadir = ?
            WHERE id = ? AND guru_id = ?
        ");
        $stmt->execute([
            $tp, $iptp, $catatan, $siswa_tidak_hadir, $id, $user['user_id']
        ]);

        // Save to acad_absensi (supports merged jam_ke like "2-3")
        if (is_array($absensi) && count($absensi) > 0) {
            $jams = [];
            $jam_str = $existingJurnal['jam_ke'] ?? '';
            if (preg_match('/(\d+)\s*-\s*(\d+)/', $jam_str, $matches)) {
                for ($j = (int)$matches[1]; $j <= (int)$matches[2]; $j++) {
                    $jams[] = $j;
                }
            } elseif (preg_match('/(\d+)/', $jam_str, $matches)) {
                $jams[] = (int)$matches[1];
            }
            if (empty($jams)) $jams = [0];
            
            $active_year = get_active_academic_year();
            $year_id = $active_year['id'] ?? 0;
            
            foreach ($absensi as $a) {
                $student_id = (int)($a['student_id'] ?? 0);
                $status = in_array($a['status'] ?? 'H', ['H','S','I','A']) ? $a['status'] : 'H';
                $keterangan = isset($a['keterangan']) ? trim($a['keterangan']) : '';
                
                if ($student_id > 0) {
                    foreach ($jams as $jam_int) {
                        $stmtAbs = db()->prepare("
                            INSERT INTO acad_absensi (student_id, kelas_id, academic_year_id, tanggal, jam_ke, status, keterangan, sumber, dicatat_oleh)
                            VALUES (?, ?, ?, ?, ?, ?, ?, 'jurnal', ?)
                            ON DUPLICATE KEY UPDATE
                                status = IF(sumber = 'jurnal' OR jam_ke >= 4, VALUES(status), status),
                                keterangan = IF(sumber = 'jurnal' OR jam_ke >= 4, VALUES(keterangan), keterangan),
                                dicatat_oleh = IF(sumber = 'jurnal' OR jam_ke >= 4, VALUES(dicatat_oleh), dicatat_oleh),
                                sumber = IF(sumber = 'jurnal' OR jam_ke >= 4, 'jurnal', sumber)
                        ");
                        $stmtAbs->execute([$student_id, $existingJurnal['kelas_id'], $year_id, $existingJurnal['tanggal'], $jam_int, $status, $keterangan, $user['user_id']]);
                    }
                }
            }
        }

        db()->commit();
        json_response(200, true, 'Jurnal berhasil diperbarui.');
    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Delete jurnal entry
 */
function deleteJurnal($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    try {
        // Enforce restriction: Can only delete today's journal
        $stmtCheckDate = db()->prepare("SELECT tanggal, foto_kegiatan FROM acad_jurnal WHERE id = ? AND guru_id = ?");
        $stmtCheckDate->execute([$id, $user['user_id']]);
        $existingJurnal = $stmtCheckDate->fetch();
        if (!$existingJurnal) {
            json_response(404, false, 'Jurnal tidak ditemukan.');
        }
        if ($existingJurnal['tanggal'] !== date('Y-m-d')) {
            json_response(400, false, 'Hanya jurnal hari ini yang dapat dihapus.');
        }

        if (!empty($existingJurnal['foto_kegiatan'])) {
            $photos = json_decode($existingJurnal['foto_kegiatan'], true);
            if (is_array($photos)) {
                foreach ($photos as $p) {
                    safe_unlink_in_dir($p, 'uploads/jurnal');
                }
            }
        }

        $stmt = db()->prepare("DELETE FROM acad_jurnal WHERE id = ? AND guru_id = ?");
        $stmt->execute([$id, $user['user_id']]);
        json_response(200, true, 'Jurnal berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get metadata for jurnal form (classes, subjects, students)
 */
function getJurnalMeta($user) {
    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        // Get classes this teacher teaches
        $stmt = db()->prepare("
            SELECT DISTINCT k.id, k.nama_kelas, k.rombel as tingkat
            FROM sch_distribusi d
            JOIN sch_kelas k ON d.kelas_id = k.id
            JOIN sch_guru g ON d.guru_id = g.id
            WHERE g.kode_guru = ?
            ORDER BY k.rombel, k.nama_kelas
        ");
        $stmt->execute([$user['username']]);
        $classes = $stmt->fetchAll();

        // Get subjects this teacher teaches
        $stmt = db()->prepare("
            SELECT DISTINCT mp.id, mp.nama_mapel as kode_mapel, mp.nama_mapel
            FROM sch_distribusi d
            JOIN sch_mapel mp ON d.mapel_id = mp.id
            JOIN sch_guru g ON d.guru_id = g.id
            WHERE g.kode_guru = ?
            ORDER BY mp.nama_mapel
        ");
        $stmt->execute([$user['username']]);
        $subjects = $stmt->fetchAll();

        // Get students for the classes
        $students = [];
        if (count($classes) > 0) {
            $classNames = [];
            foreach ($classes as $c) $classNames[$c['id']] = $c['nama_kelas'];

            $placeholders = implode(',', array_fill(0, count($classNames), '?'));
            $params = array_values($classNames);
            $params[] = $year_id;
            $stmt = db()->prepare("SELECT id, nis, nama, kelas FROM students WHERE kelas IN ($placeholders) AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY kelas, nama");
            $stmt->execute($params);
            $students = $stmt->fetchAll();
        }

        json_response(200, true, 'Metadata jurnal.', [
            'classes' => $classes,
            'subjects' => $subjects,
            'students' => $students
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get students list of a class (used inside mobile Jurnal form modal)
 */
function getStudentsByKelas($user) {
    $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
    $tanggal = isset($_GET['tanggal']) ? trim((string)$_GET['tanggal']) : date('Y-m-d');
    if ($kelas_id <= 0) json_response(400, false, 'Kelas wajib dipilih.');

    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        // Resolve class name
        $stmtK = db()->prepare("SELECT nama_kelas FROM sch_kelas WHERE id = ?");
        $stmtK->execute([$kelas_id]);
        $kelas = $stmtK->fetch(PDO::FETCH_ASSOC);
        if (!$kelas) json_response(404, false, 'Kelas tidak ditemukan.');

        $stmt = db()->prepare("SELECT id, nis, nama FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
        $stmt->execute([$kelas['nama_kelas'], $year_id]);
        $students = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Pre-fill default_status dari absensi gerbang (manual S/I/A + live absen_logs siswa)
        require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
        $siswaCfg = eabsen_get_siswa_time_settings();
        $siswaLogsToday = [];
        try {
            $siswaLogsToday = eabsen_partition_daily_logs(
                $tanggal,
                $siswaCfg['waktu_istirahat_mulai'],
                $siswaCfg['waktu_pulang_mulai'],
                'siswa'
            );
        } catch (Exception $e) {}

        $gateManual = [];
        try {
            $stmtG = db()->prepare("
                SELECT student_id, status, keterangan, sumber, dicatat_oleh, jam_ke
                FROM acad_absensi
                WHERE kelas_id = ? AND tanggal = ? AND jam_ke IN (0, 1)
                  AND (sumber IS NULL OR sumber = 'manual')
                  AND dicatat_oleh IS NOT NULL
                ORDER BY jam_ke DESC, id DESC
            ");
            $stmtG->execute([$kelas_id, $tanggal]);
            while ($gr = $stmtG->fetch(PDO::FETCH_ASSOC)) {
                if (eabsen_is_passive_machine_override($gr['keterangan'] ?? '')) continue;
                $sid = (int)$gr['student_id'];
                if (!isset($gateManual[$sid])) {
                    $gateManual[$sid] = [
                        'status' => $gr['status'],
                        'keterangan' => trim((string)($gr['keterangan'] ?? ''))
                    ];
                }
            }
        } catch (Exception $e) {}

        $anyMachineLogInClass = false;
        foreach ($students as $stCheck) {
            $cn = ltrim(trim((string)($stCheck['nis'] ?? '')), '0');
            if ($cn !== '' && !empty($siswaLogsToday[$cn]['jam_masuk'])) {
                $anyMachineLogInClass = true;
                break;
            }
        }

        foreach ($students as &$s) {
            $sid = (int)$s['id'];
            $cleanNis = ltrim(trim((string)($s['nis'] ?? '')), '0');
            $jamMasuk = ($cleanNis !== '' && !empty($siswaLogsToday[$cleanNis]['jam_masuk']))
                ? substr($siswaLogsToday[$cleanNis]['jam_masuk'], 0, 5)
                : null;
            $s['jam_masuk'] = $jamMasuk;

            $man = $gateManual[$sid] ?? null;
            if ($man && in_array($man['status'], ['S', 'I', 'A'], true)) {
                // Jika Alpha kosong tapi siswa ternyata sudah tap mesin, jadikan Hadir
                if ($man['status'] === 'A' && $man['keterangan'] === '' && $jamMasuk !== null) {
                    $s['default_status'] = 'H';
                } else {
                    $s['default_status'] = $man['status'];
                }
            } elseif ($jamMasuk !== null) {
                $s['default_status'] = 'H';
            } elseif ($anyMachineLogInClass) {
                // Kelas sudah mulai scan gerbang namun siswa ini belum scan sama sekali -> jangan otomatis Hadir
                $s['default_status'] = 'A';
            } else {
                $s['default_status'] = 'H';
            }
        }
        unset($s);

        json_response(200, true, 'Daftar siswa berhasil dimuat.', $students);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * List journals filled by teachers in the homeroom teacher's class
 */
function listJurnalWaliKelas($user) {
    try {
        // Find homeroom class reference
        $stmtW = db()->prepare("SELECT id, tingkat, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ? LIMIT 1");
        $stmtW->execute([$user['user_id']]);
        $wali = $stmtW->fetch(PDO::FETCH_ASSOC);
        
        if (!$wali) {
            json_response(403, false, 'Akses ditolak. Anda bukan wali kelas.');
        }

        // Resolve matching class ID inside sch_kelas (since journal references sch_kelas.id)
        $stmtSK = db()->prepare("SELECT id FROM sch_kelas WHERE nama_kelas = ? LIMIT 1");
        $stmtSK->execute([$wali['nama_kelas']]);
        $sch_kelas = $stmtSK->fetch(PDO::FETCH_ASSOC);
        $sch_kelas_id = $sch_kelas['id'] ?? 0;

        if (!$sch_kelas_id) {
            json_response(200, true, 'Data jurnal kosong (Kelas belum memiliki jadwal).', [
                'class_name' => $wali['nama_kelas'],
                'journals' => []
            ]);
            return;
        }

        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : '';

        $where = "j.academic_year_id = ? AND j.kelas_id = ?";
        $params = [$year_id, $sch_kelas_id];

        if (!empty($tanggal_akhir)) {
            $where .= " AND j.tanggal BETWEEN ? AND ?";
            $params[] = $tanggal;
            $params[] = $tanggal_akhir;
        } else {
            $where .= " AND j.tanggal = ?";
            $params[] = $tanggal;
        }

        $stmt = db()->prepare("
            SELECT j.*, k.nama_kelas, m.nama_mapel, u.nama_lengkap as nama_guru
            FROM acad_jurnal j
            LEFT JOIN sch_kelas k ON j.kelas_id = k.id
            LEFT JOIN sch_mapel m ON j.mapel_id = m.id
            LEFT JOIN users u ON j.guru_id = u.id
            WHERE $where
            ORDER BY j.tanggal DESC, j.jam_ke ASC, j.created_at DESC
        ");
        $stmt->execute($params);
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

        json_response(200, true, 'Jurnal kelas berhasil dimuat.', [
            'class_name' => $wali['nama_kelas'],
            'journals' => $data
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Fetch attendance stats percentage for homeroom class students
 */
function rekapAbsensiWaliKelas($user) {
    try {
        // Resolve homeroom class reference
        $stmtW = db()->prepare("SELECT id, tingkat, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ? LIMIT 1");
        $stmtW->execute([$user['user_id']]);
        $wali = $stmtW->fetch(PDO::FETCH_ASSOC);
        
        if (!$wali) {
            json_response(403, false, 'Akses ditolak. Anda bukan wali kelas.');
        }

        $className = $wali['nama_kelas'];
        
        // Find matching class ID in sch_kelas
        $stmtSK = db()->prepare("SELECT id FROM sch_kelas WHERE nama_kelas = ? LIMIT 1");
        $stmtSK->execute([$className]);
        $sch_kelas = $stmtSK->fetch(PDO::FETCH_ASSOC);
        $sch_kelas_id = $sch_kelas['id'] ?? 0;

        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        // Get all active students in this class
        $stmtS = db()->prepare("SELECT id, nis, nama FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
        $stmtS->execute([$className, $year_id]);
        $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);

        // Fetch gate attendance stats by merging genuine manual acad_absensi + live absen_logs (role='siswa')
        require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktuTerlambatShort = substr($siswaCfg['waktu_terlambat'], 0, 5);

        $manualByStuDate = [];
        if ($sch_kelas_id > 0) {
            $stmtA = db()->prepare("
                SELECT student_id, tanggal, jam_ke, status, keterangan
                FROM acad_absensi
                WHERE kelas_id = ? AND academic_year_id = ?
                  AND jam_ke IN (0, 1)
                  AND (sumber IS NULL OR sumber = 'manual')
                  AND dicatat_oleh IS NOT NULL
                ORDER BY tanggal ASC, (jam_ke = 1) DESC, id DESC
            ");
            $stmtA->execute([$sch_kelas_id, $year_id]);
            while ($row = $stmtA->fetch(PDO::FETCH_ASSOC)) {
                if (eabsen_is_passive_machine_override($row['keterangan'] ?? '')) continue;
                $sid = (int)$row['student_id'];
                $tgl = $row['tanggal'];
                if (!isset($manualByStuDate[$sid][$tgl])) {
                    $manualByStuDate[$sid][$tgl] = [
                        'status' => $row['status'],
                        'keterangan' => trim((string)($row['keterangan'] ?? ''))
                    ];
                }
            }
        }

        // Determine academic year date bounds for live absen_logs
        $startRange = !empty($active_year['start_date']) ? $active_year['start_date'] : date('Y-01-01');
        $endRange = date('Y-m-d');
        if (!empty($active_year['end_date']) && $active_year['end_date'] < $endRange) {
            $endRange = $active_year['end_date'];
        }
        $nisList = array_values(array_unique(array_filter(array_map(static function ($st) {
            return ltrim(trim((string)($st['nis'] ?? '')), '0');
        }, $students), static function ($p) {
            return $p !== '';
        })));
        $liveLogsByPin = [];
        if (!empty($nisList) && $startRange <= $endRange) {
            try {
                $liveLogsByPin = eabsen_partition_range_logs(
                    $startRange,
                    $endRange,
                    $siswaCfg['waktu_istirahat_mulai'],
                    $siswaCfg['waktu_pulang_mulai'],
                    'siswa',
                    $nisList
                );
            } catch (Exception $e) {}
        }

        // Merge and calculate percentage
        $result = [];
        foreach ($students as $s) {
            $sid = (int)$s['id'];
            $cleanNis = ltrim(trim((string)($s['nis'] ?? '')), '0');
            $manDates = $manualByStuDate[$sid] ?? [];
            $logDates = ($cleanNis !== '' && isset($liveLogsByPin[$cleanNis])) ? $liveLogsByPin[$cleanNis] : [];
            $allDates = array_unique(array_merge(array_keys($manDates), array_keys($logDates)));

            $hadir = 0;
            $sakit = 0;
            $izin = 0;
            $alpha = 0;
            $total = 0;

            foreach ($allDates as $d) {
                $man = $manDates[$d] ?? null;
                $scanMasuk = !empty($logDates[$d]['jam_masuk']) ? $logDates[$d]['jam_masuk'] : null;
                $finalSt = null;
                if ($scanMasuk !== null) {
                    $calcSt = (substr($scanMasuk, 0, 5) <= $waktuTerlambatShort) ? 'H' : 'T';
                    if ($man && !($man['status'] === 'A' && $man['keterangan'] === '')) {
                        $finalSt = ($man['status'] === 'H' && $calcSt === 'T') ? 'T' : $man['status'];
                    } else {
                        $finalSt = $calcSt;
                    }
                } elseif ($man) {
                    $finalSt = $man['status'];
                }
                if ($finalSt === null) continue;
                $total++;
                if (in_array($finalSt, ['H', 'T', 'D', 'DNS'], true)) $hadir++;
                elseif ($finalSt === 'S') $sakit++;
                elseif ($finalSt === 'I') $izin++;
                elseif ($finalSt === 'A') $alpha++;
            }

            $persentase = ($total > 0) ? round(($hadir / $total) * 100, 1) : 0.0;
            
            $result[] = [
                'student_id' => $s['id'],
                'nis' => $s['nis'],
                'nama' => $s['nama'],
                'stats' => [
                    'hadir' => $hadir,
                    'sakit' => $sakit,
                    'izin' => $izin,
                    'alpha' => $alpha,
                    'total' => $total,
                    'persentase' => $persentase
                ]
            ];
        }

        json_response(200, true, 'Rekap absensi kelas berhasil dimuat.', [
            'class_name' => $className,
            'students' => $result
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function dailyAbsenWaliKelas($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? trim($_GET['tanggal']) : date('Y-m-d');
        
        // Resolve homeroom class reference
        $stmtW = db()->prepare("SELECT id, tingkat, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ? LIMIT 1");
        $stmtW->execute([$user['user_id']]);
        $wali = $stmtW->fetch(PDO::FETCH_ASSOC);
        
        if (!$wali) {
            json_response(403, false, 'Akses ditolak. Anda bukan wali kelas.');
        }

        $className = $wali['nama_kelas'];
        
        // Find matching class ID in sch_kelas
        $stmtSK = db()->prepare("SELECT id FROM sch_kelas WHERE nama_kelas = ? LIMIT 1");
        $stmtSK->execute([$className]);
        $sch_kelas = $stmtSK->fetch(PDO::FETCH_ASSOC);
        $sch_kelas_id = $sch_kelas['id'] ?? 0;

        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        // Get all active students in this class
        $stmtS = db()->prepare("SELECT id, nis, nama FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
        $stmtS->execute([$className, $year_id]);
        $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);

        // Fetch daily attendance records from acad_absensi (jurnal + genuine manual gate) & live absen_logs
        require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktuTerlambatShort = substr($siswaCfg['waktu_terlambat'], 0, 5);
        $siswaLogsDay = [];
        try {
            $siswaLogsDay = eabsen_partition_daily_logs(
                $tanggal,
                $siswaCfg['waktu_istirahat_mulai'],
                $siswaCfg['waktu_pulang_mulai'],
                'siswa'
            );
        } catch (Exception $e) {}

        $attendance = [];
        $gateAbsent = [];
        if ($sch_kelas_id > 0) {
            $stmtA = db()->prepare("
                SELECT student_id, jam_ke, status, sumber, keterangan, dicatat_oleh
                FROM acad_absensi
                WHERE kelas_id = ? AND tanggal = ? AND academic_year_id = ? AND jam_ke BETWEEN 0 AND 10
                ORDER BY (sumber = 'jurnal') DESC, id DESC
            ");
            $stmtA->execute([$sch_kelas_id, $tanggal, $year_id]);
            $rawAbsen = $stmtA->fetchAll(PDO::FETCH_ASSOC);
            
            foreach ($rawAbsen as $row) {
                $sumber = $row['sumber'] ?? '';
                if ($sumber === 'mesin' || ((int)$row['jam_ke'] === 0 && empty($row['dicatat_oleh']))) {
                    continue;
                }
                if ($sumber !== 'jurnal' && eabsen_is_passive_machine_override($row['keterangan'] ?? '')) {
                    continue;
                }
                $student_id = (int)$row['student_id'];
                $jam = (int)$row['jam_ke'];
                if ($jam === 0 || ($sumber !== 'jurnal' && $jam === 1)) {
                    if (in_array($row['status'], ['S', 'I', 'A'], true) && !isset($gateAbsent[$student_id])) {
                        $gateAbsent[$student_id] = [
                            'status' => $row['status'],
                            'keterangan' => trim((string)($row['keterangan'] ?? ''))
                        ];
                    }
                }
                if ($jam >= 1 && $jam <= 10 && !isset($attendance[$student_id][$jam])) {
                    $attendance[$student_id][$jam] = $row['status'];
                }
            }
        }

        // Combine student details and attendance (jangan default ke '.' / Hadir bila belum ada catatan!)
        $result = [];
        foreach ($students as $student) {
            $sId = (int)$student['id'];
            $cleanNis = ltrim(trim((string)($student['nis'] ?? '')), '0');
            $scanMasuk = ($cleanNis !== '' && !empty($siswaLogsDay[$cleanNis]['jam_masuk'])) ? $siswaLogsDay[$cleanNis]['jam_masuk'] : null;
            $gateFallback = '-';
            if (isset($gateAbsent[$sId])) {
                if ($gateAbsent[$sId]['status'] === 'A' && $gateAbsent[$sId]['keterangan'] === '' && $scanMasuk !== null) {
                    $gateFallback = (substr($scanMasuk, 0, 5) <= $waktuTerlambatShort) ? 'H' : 'T';
                } else {
                    $gateFallback = $gateAbsent[$sId]['status'];
                }
            } elseif ($scanMasuk !== null) {
                $gateFallback = (substr($scanMasuk, 0, 5) <= $waktuTerlambatShort) ? 'H' : 'T';
            }

            $jams = [];
            for ($i = 1; $i <= 10; $i++) {
                $jams[$i] = $attendance[$sId][$i] ?? ($i === 1 ? $gateFallback : (in_array($gateFallback, ['S', 'I', 'A'], true) ? $gateFallback : '-'));
            }
            $result[] = [
                'id' => $sId,
                'nis' => $student['nis'],
                'nama' => $student['nama'],
                'jam_masuk' => $scanMasuk ? substr($scanMasuk, 0, 5) : null,
                'jams' => $jams
            ];
        }

        json_response(200, true, 'Daily attendance data.', [
            'kelas_name' => $className,
            'tanggal' => $tanggal,
            'students' => $result
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Helper to merge consecutive periods of the same class and subject into 1 slot
 */
function mergeConsecutiveScheduleSlots($rawSchedules, $filledJurnals = []) {
    return guru_merge_schedule_slots($rawSchedules, $filledJurnals);
}

/**
 * Fetch stats for the modern teacher dashboard
 */
function getDashboardStats($user) {
    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;
        $tanggalIni = date('Y-m-d');

        // 1. Get today's teaching schedules
        $dayMap = [1 => 'Senin', 2 => 'Selasa', 3 => 'Rabu', 4 => 'Kamis', 5 => 'Jumat', 6 => 'Sabtu', 7 => 'Minggu'];
        $dayOfWeek = (int)date('N'); // 1=Monday, 7=Sunday
        $hariIni = $dayMap[$dayOfWeek] ?? 'Senin';

        // Find sch_guru.id
        $schGuruId = guru_find_sch_guru_id($user);
        $schedules = [];

        if ($schGuruId) {
            $stmt = db()->prepare("
                SELECT j.id as jadwal_id,
                       k.id as kelas_id, k.nama_kelas,
                       jb.hari, jb.jam_ke, jb.tipe, jb.nama_jam,
                       m.id as mapel_id, m.nama_mapel, m.kode_mapel,
                       d.jp
                FROM sch_jadwal j
                JOIN sch_kelas k ON j.kelas_id = k.id
                JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                JOIN sch_distribusi d ON j.distribusi_id = d.id
                JOIN sch_mapel m ON d.mapel_id = m.id
                WHERE d.guru_id = ? AND jb.hari = ?
                ORDER BY jb.jam_ke ASC
            ");
            $stmt->execute([$schGuruId, $hariIni]);
            $rawSchedules = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Fetch today's journals
            $stmtJurnal = db()->prepare("
                SELECT jam_ke, kelas_id, mapel_id, id
                FROM acad_jurnal
                WHERE guru_id = ? AND tanggal = ? AND academic_year_id = ?
            ");
            $stmtJurnal->execute([$user['user_id'], $tanggalIni, $year_id]);
            $filledJurnals = $stmtJurnal->fetchAll(PDO::FETCH_ASSOC);

            $schedules = mergeConsecutiveScheduleSlots($rawSchedules, $filledJurnals);
        }

        // 2. Wali Kelas Stats
        $waliStats = null;
        $stmtW = db()->prepare("SELECT id, tingkat, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ? LIMIT 1");
        $stmtW->execute([$user['user_id']]);
        $wali = $stmtW->fetch(PDO::FETCH_ASSOC);
        
        if ($wali) {
            $className = $wali['nama_kelas'];
            
            // Get active students in class with NIS to merge manual gate attendance & live fingerprint logs
            $stmtClassS = db()->prepare("SELECT id, nis FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
            $stmtClassS->execute([$className, $year_id]);
            $classStudents = $stmtClassS->fetchAll(PDO::FETCH_ASSOC);
            $totalStudents = count($classStudents);

            // Resolve class ID
            $stmtSK = db()->prepare("SELECT id FROM sch_kelas WHERE nama_kelas = ? LIMIT 1");
            $stmtSK->execute([$className]);
            $sch_kelas_id = (int)($stmtSK->fetchColumn() ?? 0);

            $manualGate = [];
            if ($sch_kelas_id > 0) {
                $stmtGate = db()->prepare("
                    SELECT student_id, jam_ke, status, dicatat_oleh, sumber
                    FROM acad_absensi
                    WHERE kelas_id = ? AND tanggal = ? AND (academic_year_id = ? OR academic_year_id IS NULL)
                      AND jam_ke IN (0, 1) AND (sumber IS NULL OR sumber <> 'jurnal')
                    ORDER BY jam_ke DESC, id DESC
                ");
                $stmtGate->execute([$sch_kelas_id, $tanggalIni, $year_id]);
                while ($gr = $stmtGate->fetch(PDO::FETCH_ASSOC)) {
                    if (($gr['sumber'] ?? '') === 'mesin' || ((int)$gr['jam_ke'] === 0 && empty($gr['dicatat_oleh']))) continue;
                    $sid = (int)$gr['student_id'];
                    if (!isset($manualGate[$sid])) {
                        $manualGate[$sid] = $gr['status'];
                    }
                }
            }

            $siswaCfg = eabsen_get_siswa_time_settings();
            $siswaLogsToday = eabsen_partition_daily_logs($tanggalIni, $siswaCfg['waktu_istirahat_mulai'], $siswaCfg['waktu_pulang_mulai'], 'siswa');

            $presentCount = 0;
            $absentCount = 0;
            foreach ($classStudents as $cs) {
                $sid = (int)$cs['id'];
                $cleanNis = ltrim(trim((string)($cs['nis'] ?? '')), '0');
                $hasMorningScan = ($cleanNis !== '' && !empty($siswaLogsToday[$cleanNis]['jam_masuk']));
                $manSt = $manualGate[$sid] ?? null;

                if ($manSt !== null) {
                    if (in_array($manSt, ['H', 'T', 'D', 'DNS'], true)) $presentCount++;
                    else $absentCount++;
                } elseif ($hasMorningScan) {
                    $presentCount++;
                } else {
                    $absentCount++;
                }
            }
            $attendanceRate = ($totalStudents > 0) ? round(($presentCount / $totalStudents) * 100) : 0;

            $waliStats = [
                'class_name' => $className,
                'total_students' => $totalStudents,
                'present_students' => $presentCount,
                'absent_students' => $absentCount,
                'attendance_rate' => $attendanceRate
            ];
        }

        // 3. Recent journals (last 3 entries — LEFT JOIN so non-KBM journals are included)
        $stmtRecent = db()->prepare("
            SELECT j.*, k.nama_kelas, m.nama_mapel, s.nama as student_nama
            FROM acad_jurnal j
            LEFT JOIN sch_kelas k ON j.kelas_id = k.id
            LEFT JOIN sch_mapel m ON j.mapel_id = m.id
            LEFT JOIN students s ON j.student_id = s.id
            WHERE j.guru_id = ?
            ORDER BY j.tanggal DESC, j.created_at DESC
            LIMIT 3
        ");
        $stmtRecent->execute([$user['user_id']]);
        $recentJournals = $stmtRecent->fetchAll(PDO::FETCH_ASSOC);

        $piketToday = guru_get_piket_assignments((int)$user['user_id'], $tanggalIni, $tanggalIni);

        // 4. Pengingat E-Performance (jika ada periode aktif & guru masih memiliki target belum selesai)
        $eperfReminder = null;
        try {
            $perfHelper = __DIR__ . '/../../modules/e-performance/api/scoring_helper.php';
            if (is_file($perfHelper)) {
                require_once $perfHelper;
                if (function_exists('perf_get_guru_pending_summary')) {
                    $eperfReminder = perf_get_guru_pending_summary(db(), $user);
                }
            }
        } catch (Throwable $e) {
            $eperfReminder = null;
        }

        json_response(200, true, 'Dashboard stats.', [
            'schedules' => $schedules,
            'piket_today' => $piketToday,
            'wali_stats' => $waliStats,
            'recent_journals' => $recentJournals,
            'eperformance_reminder' => $eperfReminder
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function ensureKetidakhadiranJamColumns() {
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        $cols = [];
        foreach (db()->query("SHOW COLUMNS FROM acad_ketidakhadiran")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $cols[$c['Field']] = true;
        }
        if (empty($cols['izin_jam_mode'])) {
            db()->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN izin_jam_mode VARCHAR(20) NOT NULL DEFAULT 'all' AFTER jenis");
        }
        if (empty($cols['izin_jam_list'])) {
            db()->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN izin_jam_list VARCHAR(255) NULL DEFAULT NULL AFTER izin_jam_mode");
        }
    } catch (Exception $e) {}
}

function listIzin($user) {
    ensureKetidakhadiranJamColumns();
    try {
        $stmt = db()->prepare("
            SELECT id, tanggal, jenis, izin_jam_mode, izin_jam_list, catatan, status, created_at
            FROM acad_ketidakhadiran
            WHERE guru_id = ?
            ORDER BY tanggal DESC
        ");
        $stmt->execute([$user['user_id']]);
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
        json_response(200, true, 'Data izin berhasil dimuat.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function createIzin($user) {
    ensureKetidakhadiranJamColumns();
    $input = json_decode(file_get_contents('php://input'), true);
    if (!$input) {
        $input = $_POST;
    }
    
    $tanggal = isset($input['tanggal']) ? trim($input['tanggal']) : '';
    $jenis = isset($input['jenis']) ? trim($input['jenis']) : '';
    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';
    $jamMode = (isset($input['izin_jam_mode']) && $input['izin_jam_mode'] === 'selected') ? 'selected' : 'all';
    $jamRaw = $input['izin_jam_list'] ?? [];
    $jamNums = [];
    if (is_array($jamRaw)) {
        foreach ($jamRaw as $jn) {
            $n = (int)$jn;
            if ($n > 0 && $n <= 20) $jamNums[$n] = $n;
        }
    } elseif (is_string($jamRaw) && trim($jamRaw) !== '') {
        foreach (preg_split('/[,;\s]+/', $jamRaw) as $p) {
            $n = (int)$p;
            if ($n > 0 && $n <= 20) $jamNums[$n] = $n;
        }
    }
    ksort($jamNums, SORT_NUMERIC);
    $jamListStr = !empty($jamNums) ? implode(',', array_values($jamNums)) : null;
    
    if (empty($tanggal)) json_response(400, false, 'Tanggal wajib diisi.');
    if (empty($jenis)) json_response(400, false, 'Jenis izin wajib dipilih.');
    if (!in_array($jenis, ['Sakit', 'Cuti', 'Tugas', 'Izin', 'Lainnya'])) {
        json_response(400, false, 'Jenis izin tidak valid.');
    }
    if ($jamMode === 'selected' && $jamListStr === null) {
        json_response(400, false, 'Pilih minimal satu Jam Belajar yang akan ditinggalkan.');
    }
    if ($jamMode === 'all') {
        $jamListStr = null;
    }
    
    try {
        // Check if there is already an entry for this guru on this date
        $stmtCheck = db()->prepare("SELECT id FROM acad_ketidakhadiran WHERE guru_id = ? AND tanggal = ?");
        $stmtCheck->execute([$user['user_id'], $tanggal]);
        if ($stmtCheck->fetch()) {
            json_response(400, false, 'Anda sudah mengajukan izin pada tanggal tersebut.');
        }
        
        $stmt = db()->prepare("
            INSERT INTO acad_ketidakhadiran (guru_id, tanggal, jenis, izin_jam_mode, izin_jam_list, catatan, status)
            VALUES (?, ?, ?, ?, ?, ?, 'Pending')
        ");
        $stmt->execute([$user['user_id'], $tanggal, $jenis, $jamMode, $jamListStr, $catatan]);
        $admins = notif_resolve_module_managers('e-academic', (int)$user['user_id']);
        if (!empty($admins)) {
            $guruNama = $user['nama_lengkap'] ?? $user['username'] ?? 'Guru';
            $jamInfo = ($jamMode === 'selected' && $jamListStr) ? ("Jam ke-" . str_replace(',', ', ', $jamListStr)) : 'Seluruh Jam';
            notif_emit_safe([
                'title' => "📝 Pengajuan {$jenis} Guru",
                'message' => "{$guruNama} mengajukan {$jenis} ({$jamInfo}) untuk tanggal {$tanggal}." . ($catatan ? "\nAlasan: {$catatan}" : ''),
                'link_url' => 'modules/e-academic/#/ketidakhadiran',
                'link_label' => 'Proses Pengajuan',
                'source_module' => 'e-academic',
                'send_modal' => 0,
                'send_push' => 1
            ], $admins, [], (int)$user['user_id']);
        }
        
        json_response(200, true, 'Pengajuan izin berhasil disimpan. Menunggu persetujuan Wakakur.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Fetch list of students under this teacher as Guru Wali
 */
function getGuruWaliStudents($user) {
    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        $namaLengkap = $user['nama_lengkap'] ?? $user['username'];
        $baseName = trim(preg_replace('/,.*$/', '', $namaLengkap));
        $baseName = trim(preg_replace('/^(Drs\.|Dra\.|Ir\.|H\.|Hj\.)\s*/i', '', $baseName));

        $stmt = db()->prepare("
            SELECT id, nis, nama, kelas, foto_path, guru_wali
            FROM students
            WHERE (guru_wali = ? OR guru_wali LIKE ?) 
              AND academic_year_id = ? 
              AND status = 1 
              AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
            ORDER BY nama ASC
        ");
        $stmt->execute([$namaLengkap, '%' . $baseName . '%', $year_id]);
        $students = $stmt->fetchAll(PDO::FETCH_ASSOC);

        json_response(200, true, 'Data anak perwalian berhasil dimuat.', $students);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Fetch attendance stats percentage for guru wali students
 */
function rekapAbsensiGuruWali($user) {
    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        $namaLengkap = $user['nama_lengkap'] ?? $user['username'];
        $baseName = trim(preg_replace('/,.*$/', '', $namaLengkap));
        $baseName = trim(preg_replace('/^(Drs\.|Dra\.|Ir\.|H\.|Hj\.)\s*/i', '', $baseName));

        $stmtS = db()->prepare("
            SELECT id, nis, nama, kelas 
            FROM students 
            WHERE (guru_wali = ? OR guru_wali LIKE ?) 
              AND academic_year_id = ? 
              AND status = 1 
              AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') 
            ORDER BY nama
        ");
        $stmtS->execute([$namaLengkap, '%' . $baseName . '%', $year_id]);
        $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);

        if (empty($students)) {
            json_response(200, true, 'Data rekap kosong (Belum ada anak wali).', [
                'students' => []
            ]);
            return;
        }

        $stats = [];
        $studentIds = array_column($students, 'id');
        $inClause = implode(',', array_fill(0, count($studentIds), '?'));
        $params = array_merge($studentIds, [$year_id]);
        
        $stmtA = db()->prepare("
            SELECT student_id,
                   SUM(CASE WHEN status IN ('H', 'T', 'D', 'DNS') THEN 1 ELSE 0 END) as hadir,
                   SUM(CASE WHEN status = 'S' THEN 1 ELSE 0 END) as sakit,
                   SUM(CASE WHEN status = 'I' THEN 1 ELSE 0 END) as izin,
                   SUM(CASE WHEN status = 'A' THEN 1 ELSE 0 END) as alpha,
                   COUNT(*) as total
            FROM (
                SELECT student_id, tanggal,
                       COALESCE(
                           MAX(CASE WHEN jam_ke = 1 THEN status END),
                           MAX(status)
                       ) AS status
                FROM acad_absensi
                WHERE student_id IN ($inClause) AND academic_year_id = ?
                  AND jam_ke IN (0, 1)
                  AND (sumber IS NULL OR sumber <> 'jurnal')
                GROUP BY student_id, tanggal
            ) daily_gate
            GROUP BY student_id
        ");
        $stmtA->execute($params);
        while ($r = $stmtA->fetch(PDO::FETCH_ASSOC)) {
            $stats[$r['student_id']] = $r;
        }

        $result = [];
        foreach ($students as $s) {
            $sid = $s['id'];
            $st = $stats[$sid] ?? ['hadir' => 0, 'sakit' => 0, 'izin' => 0, 'alpha' => 0, 'total' => 0];
            
            $total_days = $st['total'];
            $persentase = 0;
            if ($total_days > 0) {
                $persentase = round(($st['hadir'] / $total_days) * 100);
            }

            $result[] = [
                'id' => $sid,
                'nis' => $s['nis'],
                'nama' => $s['nama'],
                'kelas' => $s['kelas'],
                'hadir' => (int)$st['hadir'],
                'sakit' => (int)$st['sakit'],
                'izin' => (int)$st['izin'],
                'alpha' => (int)$st['alpha'],
                'persentase' => $persentase
            ];
        }

        json_response(200, true, 'Rekap absensi guru wali berhasil dimuat.', $result);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Fetch daily attendance of all students under a Guru Wali
 */
function dailyAbsenGuruWali($user) {
    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $namaLengkap = $user['nama_lengkap'] ?? $user['username'];
        $baseName = trim(preg_replace('/,.*$/', '', $namaLengkap));
        $baseName = trim(preg_replace('/^(Drs\.|Dra\.|Ir\.|H\.|Hj\.)\s*/i', '', $baseName));
        
        $stmtS = db()->prepare("
            SELECT id, nis, nama, kelas 
            FROM students 
            WHERE (guru_wali = ? OR guru_wali LIKE ?) 
              AND academic_year_id = ? 
              AND status = 1 
              AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') 
            ORDER BY nama
        ");
        $stmtS->execute([$namaLengkap, '%' . $baseName . '%', $year_id]);
        $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);
        
        if (empty($students)) {
            json_response(400, false, 'Anda tidak memiliki anak wali.');
        }

        $studentIds = array_column($students, 'id');
        $inClause = implode(',', array_fill(0, count($studentIds), '?'));
        $params = array_merge([$tanggal, $year_id], $studentIds);

        $stmtA = db()->prepare("
            SELECT student_id, jam_ke, status, sumber
            FROM acad_absensi
            WHERE tanggal = ? AND academic_year_id = ? AND student_id IN ($inClause)
            ORDER BY (sumber = 'jurnal') DESC, id DESC
        ");
        $stmtA->execute($params);
        $absensi = $stmtA->fetchAll(PDO::FETCH_ASSOC);

        $absenMap = [];
        $gateAbsent = [];
        foreach ($absensi as $a) {
            $sid = (int)$a['student_id'];
            $jamInt = (int) preg_replace('/\D/', '', (string)$a['jam_ke']);
            if ($jamInt === 0 || (($a['sumber'] ?? '') !== 'jurnal' && $jamInt === 1)) {
                if (in_array($a['status'], ['S', 'I', 'A'], true) && !isset($gateAbsent[$sid])) {
                    $gateAbsent[$sid] = $a['status'];
                }
            }
            if ($jamInt > 0 && $jamInt <= 10 && !isset($absenMap[$sid][$jamInt])) {
                $absenMap[$sid][$jamInt] = $a['status'];
            }
        }

        $result = [];
        foreach ($students as $s) {
            $jams = [];
            for ($i = 1; $i <= 10; $i++) {
                $jams[$i] = $absenMap[$s['id']][$i] ?? ($gateAbsent[$s['id']] ?? '-');
            }
            $result[] = [
                'id' => $s['id'],
                'nis' => $s['nis'],
                'nama' => $s['nama'],
                'kelas' => $s['kelas'],
                'jams' => $jams
            ];
        }

        json_response(200, true, 'Data absen harian.', [
            'tanggal' => $tanggal,
            'kelas_name' => 'Anak Wali ' . $namaLengkap,
            'students' => $result
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

