<?php
/**
 * Siswa App - Dashboard API
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
$siswa = siswa_auth();

$month = date('m');
$year = date('Y');
$monthStart = "{$year}-{$month}-01";
$monthEnd = date('Y-m-t', strtotime($monthStart));

$studentId = (int)$siswa['id'];
$studentNis = trim((string)($siswa['nis'] ?? ''));
$cleanPin = eabsen_clean_pin($studentNis);
$hasValidNis = ($cleanPin !== '');

try {
    $siswaCfg = eabsen_get_siswa_time_settings();
    $waktuTerlambatShort = substr($siswaCfg['waktu_terlambat'], 0, 5);

    // Fetch Calendar Data (khusus manual non-jurnal & non-mesin; data mesin dihitung langsung dari absen_logs)
    $calendar_data = [];
    $stuWhere = $hasValidNis
        ? "(student_id = ? OR student_id IN (SELECT id FROM students WHERE nis = ?))"
        : "student_id = ?";
    $calParams = $hasValidNis ? [$studentId, $studentNis, $month, $year] : [$studentId, $month, $year];

    $stmtCal = db()->prepare("
        SELECT tanggal, status, keterangan, jam_ke, dicatat_oleh, sumber
        FROM acad_absensi 
        WHERE {$stuWhere}
        AND MONTH(tanggal) = ? AND YEAR(tanggal) = ?
        AND jam_ke IN (0, 1)
        AND (sumber IS NULL OR sumber = 'manual')
        AND dicatat_oleh IS NOT NULL
        ORDER BY jam_ke DESC, id DESC
    ");
    $stmtCal->execute($calParams);
    $manualKetByDate = [];
    foreach ($stmtCal->fetchAll(PDO::FETCH_ASSOC) as $row) {
        if (eabsen_is_passive_machine_override($row['keterangan'] ?? '')) {
            continue;
        }
        if (!isset($calendar_data[$row['tanggal']])) {
            $calendar_data[$row['tanggal']] = $row['status'];
            $manualKetByDate[$row['tanggal']] = trim((string)($row['keterangan'] ?? ''));
        }
    }
    
    // Merge live fingerprint morning logs (role='siswa' isolates guru machines & teacher PINs)
    try {
        if ($hasValidNis) {
            $rangeLogs = eabsen_partition_range_logs(
                $monthStart,
                $monthEnd,
                $siswaCfg['waktu_istirahat_mulai'],
                $siswaCfg['waktu_pulang_mulai'],
                'siswa',
                [$cleanPin]
            );
            $stuLogs = $rangeLogs[$cleanPin] ?? [];
            foreach ($stuLogs as $tgl => $lRow) {
                if (empty($lRow['jam_masuk'])) continue;
                $calcSt = (substr($lRow['jam_masuk'], 0, 5) > $waktuTerlambatShort) ? 'T' : 'H';
                if (!isset($calendar_data[$tgl])) {
                    $calendar_data[$tgl] = $calcSt;
                } elseif ($calendar_data[$tgl] === 'A' && ($manualKetByDate[$tgl] ?? '') === '') {
                    $calendar_data[$tgl] = $calcSt;
                } elseif ($calendar_data[$tgl] === 'H' && $calcSt === 'T') {
                    $calendar_data[$tgl] = 'T';
                }
            }
        }
    } catch (Exception $e) {}
    
    // Add approved Izin/Sakit from acad_izin_siswa if not in acad_absensi
    try {
        $izinParams = $hasValidNis ? [$studentId, $studentNis, $month, $year] : [$studentId, $month, $year];
        $stmtIzinCal = db()->prepare("
            SELECT tanggal, jenis 
            FROM acad_izin_siswa 
            WHERE {$stuWhere}
            AND MONTH(tanggal) = ? AND YEAR(tanggal) = ? AND (status = 'Disetujui' OR status = 'Approved')
        ");
        $stmtIzinCal->execute($izinParams);
        foreach ($stmtIzinCal->fetchAll(PDO::FETCH_ASSOC) as $row) {
            if (!isset($calendar_data[$row['tanggal']])) {
                $calendar_data[$row['tanggal']] = ($row['jenis'] === 'Sakit') ? 'S' : 'I';
            }
        }
    } catch (Exception $e) {}
    
    // Recalculate totals from calendar_data to ensure consistency
    $hadir = 0; $terlambat = 0; $izin = 0; $sakit = 0; $alfa = 0;
    foreach ($calendar_data as $date => $st) {
        if ($st === 'H') $hadir++;
        else if ($st === 'T') $terlambat++;
        else if ($st === 'I') $izin++;
        else if ($st === 'S') $sakit++;
        else if ($st === 'A') $alfa++;
    }

    // Fetch Wali Kelas and Guru Wali
    $guru_wali = $siswa['guru_wali'] ?? '-';
    $wali_kelas = '-';
    
    if (!empty($siswa['kelas'])) {
        try {
            $stmtWali = db()->prepare("
                SELECT u.nama_lengkap 
                FROM acad_kelas k
                JOIN users u ON k.wali_id = u.id AND u.status = 1
                WHERE k.nama_kelas = ?
            ");
            $stmtWali->execute([$siswa['kelas']]);
            $nama_wali = $stmtWali->fetchColumn();
            if ($nama_wali) {
                $wali_kelas = $nama_wali;
            } else {
                // Try ref_kelas
                $stmtWali2 = db()->prepare("
                    SELECT u.nama_lengkap 
                    FROM ref_kelas k
                    JOIN users u ON k.wali_kelas_id = u.id AND u.status = 1
                    WHERE k.nama_kelas = ?
                ");
                $stmtWali2->execute([$siswa['kelas']]);
                $nama_wali2 = $stmtWali2->fetchColumn();
                if ($nama_wali2) {
                    $wali_kelas = $nama_wali2;
                }
            }
        } catch (Exception $e) {}
    }
    // Fetch Active Exams (CBT) for the student's class
    $active_exams = [];
    if (!empty($siswa['kelas'])) {
        try {
            $stmtExams = db()->prepare("
                SELECT u.id, u.judul, u.jenis as jenis_ujian, u.jenis, u.durasi_menit, u.metode_login, u.status, b.judul as nama_bank_soal
                FROM exam_ujian u
                JOIN exam_bank_soal b ON u.bank_soal_id = b.id
                JOIN exam_ujian_kelas uk ON uk.ujian_id = u.id
                WHERE u.status = 'aktif' AND TRIM(uk.kelas) = TRIM(?)
                ORDER BY u.created_at DESC
            ");
            $stmtExams->execute([$siswa['kelas']]);
            $active_exams = $stmtExams->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {}
    }

    // Check if any exam card is configured in E-Xam Card module (xam_exams with status = 1)
    $global_cbt_active = false;
    try {
        $activeYear = get_active_academic_year();
        $activeYearId = (int) ($activeYear['id'] ?? 0);
        $stmtXam = db()->prepare("
            SELECT COUNT(*) 
            FROM xam_exams 
            WHERE status = 1 AND academic_year_id = ?
        ");
        $stmtXam->execute([$activeYearId]);
        $global_cbt_active = ($stmtXam->fetchColumn() > 0);
    } catch (Exception $e) {}

    $photoInfo = siswa_resolve_photo($siswa);

    // Cek pengingat pengisian E-Performance aktif untuk siswa ini
    $eperfReminder = null;
    try {
        $perfHelper = __DIR__ . '/../../modules/e-performance/api/scoring_helper.php';
        if (is_file($perfHelper)) {
            require_once $perfHelper;
            if (function_exists('perf_get_siswa_pending_summary')) {
                $eperfReminder = perf_get_siswa_pending_summary(db(), $siswa);
            }
        }
    } catch (Throwable $e) {
        $eperfReminder = null;
    }

    // Cek apakah murid diberi akses modul E-Sarpras (misal Ketua Kelas / Peminjaman)
    $sarprasAccess = ['enabled' => false, 'role_name' => ''];
    try {
        require_once __DIR__ . '/../../api/module_rbac.php';
        $spRbac = module_rbac_resolve_student('e-sarpras', $siswa);
        if ($spRbac) {
            $sarprasAccess = [
                'enabled' => true,
                'role_name' => (string)($spRbac['role_name'] ?? 'Murid'),
                'can_edit_peminjaman' => !empty($spRbac['menus']['peminjaman']['edit']),
            ];
        }
    } catch (Throwable $e) {
        $sarprasAccess = ['enabled' => false, 'role_name' => ''];
    }

    json_response(200, true, 'Dashboard loaded', [
        'student' => [
            'id' => (int)$siswa['id'],
            'nama' => $siswa['nama'],
            'nis' => $siswa['nis'],
            'nisn' => $siswa['nisn'] ?? '',
            'email_belajar' => $siswa['email_belajar'] ?? '',
            'kelas' => $siswa['kelas'] ?? '',
            'jenis_kelamin' => $siswa['jenis_kelamin'] ?? '',
            'foto_path' => $photoInfo['foto_path'],
            'foto_url' => $photoInfo['foto_url']
        ],
        'hadir' => $hadir,
        'terlambat' => $terlambat,
        'izin' => $izin,
        'sakit' => $sakit,
        'alfa' => $alfa,
        'wali_kelas' => $wali_kelas,
        'guru_wali' => $guru_wali,
        'active_exams' => $active_exams,
        'calendar_data' => $calendar_data,
        'global_cbt_active' => $global_cbt_active,
        'eperformance_reminder' => $eperfReminder,
        'sarpras_access' => $sarprasAccess
    ]);
} catch (PDOException $e) {
    json_response(500, false, 'Database Error: ' . $e->getMessage());
}

