<?php
/**
 * E-Absen Rekap API
 * Mengkalkulasi jam masuk dan jam pulang berdasarkan absen_logs
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/absen_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$user = acad_auth();
$isAdmin = $user['role'] === 'superadmin';

$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($action === 'generate') {
    if (!$isAdmin) json_response(403, false, 'Akses ditolak.');
    
    // Tarik raw logs untuk tanggal tertentu, lalu proses ke absen_rekap
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        
        // Ambil jadwal kerja untuk hari ini
        $hari_indonesia = [
            'Sunday' => 'Minggu', 'Monday' => 'Senin', 'Tuesday' => 'Selasa', 
            'Wednesday' => 'Rabu', 'Thursday' => 'Kamis', 'Friday' => 'Jumat', 'Saturday' => 'Sabtu'
        ];
        $nama_hari = $hari_indonesia[date('l', strtotime($tanggal))];
        
        $stmtJadwal = db()->prepare("SELECT * FROM absen_jadwal_kerja WHERE hari = ?");
        $stmtJadwal->execute([$nama_hari]);
        $jadwal = $stmtJadwal->fetch();
        
        if (!$jadwal) {
            $batas_masuk = '07:15:00'; // Fallback
        } else {
            $batas_masuk = $jadwal['batas_masuk'];
        }
        
        // Ambil semua mapping pegawai
        $stmtMap = db()->query("SELECT user_id, mesin_pin FROM absen_user_map");
        $mappings = [];
        while ($row = $stmtMap->fetch()) {
            $mappings[$row['mesin_pin']] = $row['user_id'];
        }
        
        // Ambil logs hari ini
        $stmtLogs = db()->prepare("
            SELECT mesin_pin, TIME(waktu_absen) as jam, status_absen 
            FROM absen_logs 
            WHERE DATE(waktu_absen) = ? 
            ORDER BY waktu_absen ASC
        ");
        $stmtLogs->execute([$tanggal]);
        
        $kehadiran = [];
        while ($row = $stmtLogs->fetch()) {
            $pin = $row['mesin_pin'];
            if (!isset($mappings[$pin])) continue; // Skip unmapped PIN
            
            $uid = $mappings[$pin];
            if (!isset($kehadiran[$uid])) {
                $kehadiran[$uid] = ['masuk' => null, 'pulang' => null];
            }
            
            // Asumsi sederhana: Log pertama adalah masuk, log terakhir adalah pulang
            if ($kehadiran[$uid]['masuk'] === null) {
                $kehadiran[$uid]['masuk'] = $row['jam'];
            }
            $kehadiran[$uid]['pulang'] = $row['jam'];
        }
        
        // Simpan ke absen_rekap
        db()->beginTransaction();
        
        $stmtIns = db()->prepare("
            INSERT INTO absen_rekap (user_id, tanggal, jam_masuk, jam_pulang, status)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE jam_masuk=VALUES(jam_masuk), jam_pulang=VALUES(jam_pulang), status=VALUES(status)
        ");
        
        foreach ($kehadiran as $uid => $data) {
            // Jika jam pulang sama dengan jam masuk (hanya absen 1 kali), set pulang null
            if ($data['masuk'] === $data['pulang']) {
                $data['pulang'] = null;
            }
            
            $status = 'Hadir';
            if ($data['masuk'] !== null && $data['masuk'] > $batas_masuk) {
                $status = 'Terlambat';
            }
            
            $stmtIns->execute([$uid, $tanggal, $data['masuk'], $data['pulang'], $status]);
        }
        
        db()->commit();
        $adminsAbsen = notif_resolve_module_managers('e-absen', (int)($user['user_id'] ?? 0));
        if (!empty($adminsAbsen)) {
            notif_emit_safe([
                'title' => '⏱️ Rekap Absen Mesin Selesai',
                'message' => "Kalkulasi rekap absensi tanggal {$tanggal} telah selesai diproses (" . count($kehadiran) . " pegawai).",
                'link_url' => 'modules/e-absen/',
                'link_label' => 'Lihat Rekap Absen',
                'source_module' => 'e-absen',
                'send_modal' => 0,
                'send_push' => 1
            ], $adminsAbsen, [], (int)($user['user_id'] ?? 0) ?: null);
        }
        json_response(200, true, 'Rekapitulasi berhasil dibuat.');
    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else if ($action === 'report') {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $pdo = db();

        $waktuTerlambatGuru = get_setting('waktu_terlambat_guru', '06:30:00') ?: '06:30:00';
        if (strlen($waktuTerlambatGuru) === 5) $waktuTerlambatGuru .= ':00';
        $waktuIstirahatGuru = get_setting('waktu_istirahat_guru_mulai', '10:00:00') ?: '10:00:00';
        if (strlen($waktuIstirahatGuru) === 5) $waktuIstirahatGuru .= ':00';
        $waktuPulangGuru = get_setting('waktu_pulang_guru', '12:45:00') ?: '12:45:00';
        if (strlen($waktuPulangGuru) === 5) $waktuPulangGuru .= ':00';

        $waktuTerlambatSiswa = get_setting('waktu_terlambat_siswa', '06:30:00') ?: '06:30:00';
        if (strlen($waktuTerlambatSiswa) === 5) $waktuTerlambatSiswa .= ':00';
        $waktuIstirahatSiswa = get_setting('waktu_istirahat_siswa_mulai', '10:00:00') ?: '10:00:00';
        if (strlen($waktuIstirahatSiswa) === 5) $waktuIstirahatSiswa .= ':00';
        $waktuPulangSiswa = get_setting('waktu_pulang_siswa_mulai', '') ?: (get_setting('waktu_pulang_siswa', '14:45:00') ?: '14:45:00');
        if (strlen($waktuPulangSiswa) === 5) $waktuPulangSiswa .= ':00';

        $guruLogsByPin = eabsen_partition_daily_logs($tanggal, $waktuIstirahatGuru, $waktuPulangGuru);

        // 1. Data Guru/Pegawai (gabungkan absen_rekap + live absen_logs agar jam datang/masuk/pulang selalu tampil)
        $whereGuru = "r.tanggal = ?";
        $paramsGuru = [$tanggal];
        if (!$isAdmin) {
            $whereGuru .= " AND r.user_id = ?";
            $paramsGuru[] = $user['user_id'];
        }

        $stmtGuru = $pdo->prepare("
            SELECT u.id as user_id, u.nama_lengkap, u.username as nik, u.jabatan,
                   TRIM(LEADING '0' FROM m.mesin_pin) as clean_pin, r.status, r.jam_masuk, r.jam_pulang
            FROM absen_rekap r
            JOIN users u ON r.user_id = u.id
            LEFT JOIN absen_user_map m ON u.id = m.user_id
            WHERE $whereGuru
            ORDER BY u.nama_lengkap ASC
        ");
        $stmtGuru->execute($paramsGuru);
        $guruRowsRaw = $stmtGuru->fetchAll(PDO::FETCH_ASSOC);

        $guruById = [];
        foreach ($guruRowsRaw as $gr) {
            $pin = (string)($gr['clean_pin'] ?? '');
            $log = ($pin !== '' && isset($guruLogsByPin[$pin])) ? $guruLogsByPin[$pin] : null;
            $jm = !empty($gr['jam_masuk']) ? substr($gr['jam_masuk'], 0, 5) : (($log && !empty($log['first_tap'])) ? substr($log['first_tap'], 0, 5) : '-');
            $jp = !empty($gr['jam_pulang']) ? substr($gr['jam_pulang'], 0, 5) : (($log && !empty($log['jam_pulang'])) ? substr($log['jam_pulang'], 0, 5) : '-');
            $ji = ($log && !empty($log['jam_istirahat'])) ? substr($log['jam_istirahat'], 0, 5) : '-';
            $gr['jam_masuk'] = $jm;
            $gr['jam_istirahat'] = $ji;
            $gr['jam_pulang'] = $jp;
            $guruById[(int)$gr['user_id']] = $gr;
        }

        // Include mapped teachers who tapped machine today even if Generate Rekap hasn't been clicked yet
        $sqlLiveGuru = "
            SELECT u.id as user_id, u.nama_lengkap, u.username as nik, COALESCE(NULLIF(TRIM(u.tupoksi),''), u.jabatan, '-') as jabatan,
                   TRIM(LEADING '0' FROM m.mesin_pin) as clean_pin
            FROM absen_user_map m
            JOIN users u ON m.user_id = u.id
            WHERE u.status = 1
        ";
        $liveParams = [];
        if (!$isAdmin) {
            $sqlLiveGuru .= " AND u.id = ?";
            $liveParams[] = $user['user_id'];
        }
        $sqlLiveGuru .= " ORDER BY u.nama_lengkap ASC";
        $stmtLiveG = $pdo->prepare($sqlLiveGuru);
        $stmtLiveG->execute($liveParams);
        while ($lg = $stmtLiveG->fetch(PDO::FETCH_ASSOC)) {
            $uid = (int)$lg['user_id'];
            $pin = (string)($lg['clean_pin'] ?? '');
            if (isset($guruById[$uid]) || $pin === '' || !isset($guruLogsByPin[$pin])) {
                continue;
            }
            $log = $guruLogsByPin[$pin];
            $firstTap = !empty($log['jam_masuk']) ? $log['jam_masuk'] : $log['first_tap'];
            $jm = $firstTap ? substr($firstTap, 0, 5) : '-';
            $ji = !empty($log['jam_istirahat']) ? substr($log['jam_istirahat'], 0, 5) : '-';
            $jp = !empty($log['jam_pulang']) ? substr($log['jam_pulang'], 0, 5) : '-';
            $st = ($firstTap && $firstTap > $waktuTerlambatGuru) ? 'Terlambat' : 'Hadir';
            $guruById[$uid] = [
                'user_id' => $uid,
                'nama_lengkap' => $lg['nama_lengkap'],
                'nik' => $lg['nik'],
                'jabatan' => $lg['jabatan'],
                'status' => $st,
                'jam_masuk' => $jm,
                'jam_istirahat' => $ji,
                'jam_pulang' => $jp
            ];
        }
        $guruData = array_values($guruById);
        usort($guruData, static function ($a, $b) {
            return strnatcasecmp($a['nama_lengkap'], $b['nama_lengkap']);
        });

        // 2. Data Siswa (gabungkan absen_logs + acad_absensi non-jurnal dengan jam datang/masuk & pulang asli)
        $siswaData = [];
        if ($isAdmin) {
            $siswaLogsByPin = eabsen_partition_daily_logs($tanggal, $waktuIstirahatSiswa, $waktuPulangSiswa);
            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);

            $statusLabelMap = [
                'H' => 'Hadir',
                'T' => 'Terlambat',
                'S' => 'Sakit',
                'I' => 'Izin',
                'A' => 'Alpha',
                'D' => 'Dinas',
                'DNS' => 'Dinas'
            ];

            // Fetch non-jurnal gate records on $tanggal (prioritizing jam_ke 0/1)
            $stmtAbs = $pdo->prepare("
                SELECT a.student_id, a.jam_ke, a.status, a.dicatat_oleh, a.sumber,
                       s.nama as nama_lengkap, s.nis as nik, s.kelas as jabatan
                FROM acad_absensi a
                JOIN students s ON a.student_id = s.id
                WHERE a.tanggal = ?
                  AND a.jam_ke IN (0, 1, 2, 3)
                  AND (a.sumber IS NULL OR a.sumber <> 'jurnal')
                  AND s.status = 1
                ORDER BY (a.jam_ke = 1) DESC, (a.jam_ke = 0) DESC, a.jam_ke ASC, a.id DESC
            ");
            $stmtAbs->execute([$tanggal]);
            $absByStudent = [];
            while ($ar = $stmtAbs->fetch(PDO::FETCH_ASSOC)) {
                $sid = (int)$ar['student_id'];
                if (!isset($absByStudent[$sid])) {
                    $absByStudent[$sid] = $ar;
                }
            }

            // Also include any active student who tapped ADMS on $tanggal even if acad_absensi row doesn't exist
            if (!empty($siswaLogsByPin)) {
                $sqlAllStu = "
                    SELECT id, nama, nis, kelas
                    FROM students
                    WHERE status = 1
                      AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
                      AND nis IS NOT NULL AND TRIM(nis) <> ''
                    ORDER BY " . ($activeYearId > 0 ? "(academic_year_id = {$activeYearId}) DESC, " : "") . "academic_year_id DESC, id DESC
                ";
                $stmtAllS = $pdo->query($sqlAllStu);
                $seenPins = [];
                while ($stRow = $stmtAllS->fetch(PDO::FETCH_ASSOC)) {
                    $cleanNis = ltrim(trim((string)$stRow['nis']), '0');
                    if ($cleanNis === '' || isset($seenPins[$cleanNis])) continue;
                    $seenPins[$cleanNis] = true;
                    $sid = (int)$stRow['id'];
                    if (isset($siswaLogsByPin[$cleanNis]) && !isset($absByStudent[$sid])) {
                        $absByStudent[$sid] = [
                            'student_id' => $sid,
                            'jam_ke' => 0,
                            'status' => null,
                            'dicatat_oleh' => null,
                            'sumber' => 'mesin',
                            'nama_lengkap' => $stRow['nama'],
                            'nik' => $stRow['nis'],
                            'jabatan' => $stRow['kelas']
                        ];
                    }
                }
            }

            foreach ($absByStudent as $sr) {
                $cleanNis = ltrim(trim((string)$sr['nik']), '0');
                $log = ($cleanNis !== '' && isset($siswaLogsByPin[$cleanNis])) ? $siswaLogsByPin[$cleanNis] : null;
                $firstTap = ($log && !empty($log['jam_masuk'])) ? $log['jam_masuk'] : (($log && !empty($log['first_tap'])) ? $log['first_tap'] : null);
                $jm = $firstTap ? substr($firstTap, 0, 5) : '-';
                $ji = ($log && !empty($log['jam_istirahat'])) ? substr($log['jam_istirahat'], 0, 5) : '-';
                $jp = ($log && !empty($log['jam_pulang'])) ? substr($log['jam_pulang'], 0, 5) : '-';

                $rawSt = strtoupper(trim((string)($sr['status'] ?? '')));
                if ($firstTap !== null) {
                    $calcCode = (substr($firstTap, 0, 5) <= substr($waktuTerlambatSiswa, 0, 5)) ? 'H' : 'T';
                    if ($rawSt === '' || ($rawSt === 'H' && $calcCode === 'T')) {
                        $rawSt = $calcCode;
                    }
                } elseif ($rawSt === '') {
                    $rawSt = 'A';
                }

                $siswaData[] = [
                    'nama_lengkap' => $sr['nama_lengkap'],
                    'nik' => $sr['nik'],
                    'jabatan' => $sr['jabatan'],
                    'status' => $statusLabelMap[$rawSt] ?? $rawSt,
                    'jam_masuk' => $jm,
                    'jam_istirahat' => $ji,
                    'jam_pulang' => $jp
                ];
            }

            usort($siswaData, static function ($a, $b) {
                $c = strnatcasecmp((string)$a['jabatan'], (string)$b['jabatan']);
                return $c !== 0 ? $c : strnatcasecmp((string)$a['nama_lengkap'], (string)$b['nama_lengkap']);
            });
        }

        $result = [
            'guru' => $guruData,
            'siswa' => $siswaData
        ];
        
        json_response(200, true, 'Data rekap dimuat.', $result);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else if ($action === 'dashboard_stats') {
    try {
        $today = date('Y-m-d');
        $stmt = db()->prepare("SELECT status, COUNT(*) as cnt FROM absen_rekap WHERE tanggal = ? GROUP BY status");
        $stmt->execute([$today]);
        
        $stats = ['Hadir' => 0, 'Terlambat' => 0, 'Alpha' => 0, 'Izin' => 0, 'Sakit' => 0];
        while ($row = $stmt->fetch()) {
            $stats[$row['status']] = (int)$row['cnt'];
        }
        
        json_response(200, true, 'Stats', $stats);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else if ($action === 'send_wa_group') {
    if (!$isAdmin) json_response(403, false, 'Akses ditolak.');
    $input = get_input();
    $tanggal = isset($input['tanggal']) ? $input['tanggal'] : date('Y-m-d');
    $tipe = isset($input['tipe']) ? $input['tipe'] : 'masuk';

    require_once __DIR__ . '/../../e-academic/api/wa_group_helper.php';
    $res = sendWaGroupAbsensiGuruDirect($tanggal, $tipe);
    if (!empty($res['success'])) {
        json_response(200, true, $res['message']);
    } else {
        json_response(400, false, $res['message'] ?? 'Gagal mengirim pesan ke grup WA.');
    }
} else {
    json_response(400, false, 'Action tidak valid.');
}
