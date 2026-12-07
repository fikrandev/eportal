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
    
    // Tarik raw logs untuk tanggal tertentu, lalu proses ke absen_rekap dengan batas jam Guru yang konsisten
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $guruCfg = eabsen_get_guru_time_settings();
        $batasMasukShort = substr($guruCfg['waktu_terlambat'], 0, 5);

        // Ambil semua mapping pegawai aktif menggunakan clean_pin (tanpa leading zero)
        $stmtMap = db()->query("
            SELECT m.user_id, TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) AS clean_pin
            FROM absen_user_map m
            JOIN users u ON m.user_id = u.id
            WHERE u.status = 1
              AND m.mesin_pin IS NOT NULL
              AND TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) <> ''
        ");
        $mappings = [];
        while ($row = $stmtMap->fetch(PDO::FETCH_ASSOC)) {
            $cleanPin = (string)$row['clean_pin'];
            if ($cleanPin !== '') {
                $mappings[$cleanPin] = (int)$row['user_id'];
            }
        }

        // Partisi log harian guru menggunakan batas istirahat & mulai pulang guru (bukan first/last tap mentah)
        $guruLogsByPin = eabsen_partition_daily_logs(
            $tanggal,
            $guruCfg['waktu_istirahat_mulai'],
            $guruCfg['waktu_pulang_mulai'],
            'guru'
        );

        $kehadiran = [];
        foreach ($mappings as $cleanPin => $uid) {
            if (!isset($guruLogsByPin[$cleanPin])) continue;
            $log = $guruLogsByPin[$cleanPin];
            $jamMasuk = !empty($log['jam_masuk']) ? $log['jam_masuk'] : null;
            $jamPulang = !empty($log['jam_pulang']) ? $log['jam_pulang'] : null;
            if ($jamMasuk === null && $jamPulang === null) continue;

            $kehadiran[$uid] = [
                'masuk' => $jamMasuk,
                'pulang' => $jamPulang
            ];
        }
        
        // Simpan ke absen_rekap dan bersihkan baris stale yang tidak memiliki tap live
        db()->beginTransaction();
        
        if (!empty($kehadiran)) {
            $presentIds = array_keys($kehadiran);
            $placeholders = implode(',', array_fill(0, count($presentIds), '?'));
            $stmtClean = db()->prepare("
                DELETE FROM absen_rekap
                WHERE tanggal = ?
                  AND status NOT IN ('Izin', 'Sakit')
                  AND user_id NOT IN ({$placeholders})
            ");
            $stmtClean->execute(array_merge([$tanggal], $presentIds));
        } else {
            db()->prepare("DELETE FROM absen_rekap WHERE tanggal = ? AND status NOT IN ('Izin', 'Sakit')")
                ->execute([$tanggal]);
        }

        $stmtIns = db()->prepare("
            INSERT INTO absen_rekap (user_id, tanggal, jam_masuk, jam_pulang, status)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                jam_masuk = VALUES(jam_masuk),
                jam_pulang = VALUES(jam_pulang),
                status = IF(status IN ('Izin', 'Sakit'), status, VALUES(status))
        ");
        
        foreach ($kehadiran as $uid => $data) {
            if ($data['masuk'] !== null) {
                $status = (substr($data['masuk'], 0, 5) > $batasMasukShort) ? 'Terlambat' : 'Hadir';
            } else {
                $status = 'Hadir';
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

        $guruCfg = eabsen_get_guru_time_settings();
        $siswaCfg = eabsen_get_siswa_time_settings();

        $waktuTerlambatGuruShort = substr($guruCfg['waktu_terlambat'], 0, 5);
        $waktuTerlambatSiswaShort = substr($siswaCfg['waktu_terlambat'], 0, 5);

        $guruLogsByPin = eabsen_partition_daily_logs(
            $tanggal,
            $guruCfg['waktu_istirahat_mulai'],
            $guruCfg['waktu_pulang_mulai'],
            'guru'
        );

        // Status manual dari acad_absensi_guru sesi masuk (jika admin/piket menginput S/I/A/DNS/TA)
        $manualGuruStatus = [];
        try {
            $stmtMG = $pdo->prepare("SELECT guru_id, status, keterangan FROM acad_absensi_guru WHERE tanggal = ? AND sesi = 'masuk'");
            $stmtMG->execute([$tanggal]);
            while ($mg = $stmtMG->fetch(PDO::FETCH_ASSOC)) {
                $ket = trim((string)($mg['keterangan'] ?? ''));
                // Abaikan snapshot pasif "Fingerprint: ..." agar selalu mengikuti log mesin live
                if (eabsen_is_passive_machine_override($ket)) {
                    continue;
                }
                $manualGuruStatus[(int)$mg['guru_id']] = [
                    'status' => strtoupper(trim((string)$mg['status'])),
                    'keterangan' => $ket
                ];
            }
        } catch (Exception $e) {}

        $guruStatusLabelMap = [
            'H' => 'Hadir',
            'T' => 'Terlambat',
            'S' => 'Sakit',
            'I' => 'Izin',
            'A' => 'Alpha',
            'D' => 'Dinas',
            'DNS' => 'Dinas',
            'TA' => 'TA'
        ];

        // 1. Data Guru/Pegawai — selalu prioritaskan jam live dari absen_logs agar tidak pernah menampilkan jam lama/salah dari absen_rekap
        $whereGuru = "r.tanggal = ?";
        $paramsGuru = [$tanggal];
        if (!$isAdmin) {
            $whereGuru .= " AND r.user_id = ?";
            $paramsGuru[] = $user['user_id'];
        }

        $stmtGuru = $pdo->prepare("
            SELECT u.id as user_id, u.nama_lengkap, u.username as nik, COALESCE(NULLIF(TRIM(u.tupoksi),''), u.jabatan, '-') as jabatan,
                   TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) as clean_pin, r.status, r.jam_masuk, r.jam_pulang
            FROM absen_rekap r
            JOIN users u ON r.user_id = u.id AND u.status = 1
            LEFT JOIN absen_user_map m ON u.id = m.user_id
            WHERE $whereGuru
            ORDER BY u.nama_lengkap ASC
        ");
        $stmtGuru->execute($paramsGuru);
        $guruRowsRaw = $stmtGuru->fetchAll(PDO::FETCH_ASSOC);

        $guruById = [];
        foreach ($guruRowsRaw as $gr) {
            $uid = (int)$gr['user_id'];
            $pin = (string)($gr['clean_pin'] ?? '');
            $log = ($pin !== '' && isset($guruLogsByPin[$pin])) ? $guruLogsByPin[$pin] : null;

            $liveMasuk = ($log && !empty($log['jam_masuk'])) ? $log['jam_masuk'] : null;
            $liveIstirahat = ($log && !empty($log['jam_istirahat'])) ? $log['jam_istirahat'] : null;
            $livePulang = ($log && !empty($log['jam_pulang'])) ? $log['jam_pulang'] : null;

            // Jangan pernah menampilkan jam_masuk/jam_pulang stale dari absen_rekap jika tidak ada tap live di absen_logs
            $jmRaw = $liveMasuk;
            $jpRaw = $livePulang;

            $jm = $jmRaw ? substr($jmRaw, 0, 5) : '-';
            $ji = $liveIstirahat ? substr($liveIstirahat, 0, 5) : '-';
            $jp = $jpRaw ? substr($jpRaw, 0, 5) : '-';

            $manRow = $manualGuruStatus[$uid] ?? null;
            $manCode = $manRow['status'] ?? '';
            $manKet = $manRow['keterangan'] ?? '';
            // Abaikan Alpha kosong hasil auto-save form jika guru ternyata sudah scan mesin
            if ($manCode === 'A' && $manKet === '' && ($jmRaw !== null || $liveIstirahat !== null || $jpRaw !== null)) {
                $manCode = '';
            }

            // Jika baris absen_rekap stale (tidak ada tap live dan bukan Izin/Sakit/manual valid), lewati agar tidak jadi false-present
            if ($jmRaw === null && $liveIstirahat === null && $jpRaw === null && $manCode === '' && !in_array($gr['status'], ['Izin', 'Sakit', 'Alpha'], true)) {
                continue;
            }

            if ($manCode !== '' && isset($guruStatusLabelMap[$manCode])) {
                $calcLate = ($jmRaw !== null && substr($jmRaw, 0, 5) > $waktuTerlambatGuruShort);
                $st = ($manCode === 'H' && $calcLate) ? 'Terlambat' : $guruStatusLabelMap[$manCode];
            } elseif ($jmRaw !== null) {
                $st = (substr($jmRaw, 0, 5) > $waktuTerlambatGuruShort) ? 'Terlambat' : 'Hadir';
            } elseif (in_array($gr['status'], ['Izin', 'Sakit', 'Alpha'], true)) {
                $st = $gr['status'];
            } elseif ($liveIstirahat !== null || $jpRaw !== null) {
                $st = 'Hadir';
            } else {
                $st = 'Alpha';
            }

            $gr['status'] = $st;
            $gr['jam_masuk'] = $jm;
            $gr['jam_istirahat'] = $ji;
            $gr['jam_pulang'] = $jp;
            $guruById[$uid] = $gr;
        }

        // Include mapped teachers who tapped machine today even if Generate Rekap hasn't been clicked yet
        $sqlLiveGuru = "
            SELECT u.id as user_id, u.nama_lengkap, u.username as nik, COALESCE(NULLIF(TRIM(u.tupoksi),''), u.jabatan, '-') as jabatan,
                   TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) as clean_pin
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
            $liveMasuk = !empty($log['jam_masuk']) ? $log['jam_masuk'] : null;
            $liveIstirahat = !empty($log['jam_istirahat']) ? $log['jam_istirahat'] : null;
            $livePulang = !empty($log['jam_pulang']) ? $log['jam_pulang'] : null;

            $jm = $liveMasuk ? substr($liveMasuk, 0, 5) : '-';
            $ji = $liveIstirahat ? substr($liveIstirahat, 0, 5) : '-';
            $jp = $livePulang ? substr($livePulang, 0, 5) : '-';

            $manRow = $manualGuruStatus[$uid] ?? null;
            $manCode = $manRow['status'] ?? '';
            $manKet = $manRow['keterangan'] ?? '';
            if ($manCode === 'A' && $manKet === '' && ($liveMasuk !== null || $liveIstirahat !== null || $livePulang !== null)) {
                $manCode = '';
            }
            if ($manCode !== '' && isset($guruStatusLabelMap[$manCode])) {
                $calcLate = ($liveMasuk !== null && substr($liveMasuk, 0, 5) > $waktuTerlambatGuruShort);
                $st = ($manCode === 'H' && $calcLate) ? 'Terlambat' : $guruStatusLabelMap[$manCode];
            } elseif ($liveMasuk !== null) {
                $st = (substr($liveMasuk, 0, 5) > $waktuTerlambatGuruShort) ? 'Terlambat' : 'Hadir';
            } else {
                $st = 'Hadir';
            }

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

        // 2. Data Siswa (gabungkan absen_logs khusus siswa + acad_absensi manual sesi masuk non-jurnal)
        $siswaData = [];
        if ($isAdmin) {
            $siswaLogsByPin = eabsen_partition_daily_logs(
                $tanggal,
                $siswaCfg['waktu_istirahat_mulai'],
                $siswaCfg['waktu_pulang_mulai'],
                'siswa'
            );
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

            // Fetch ONLY genuine manual gate records for morning session (jam_ke 0/1, non-jurnal, dicatat_oleh IS NOT NULL)
            // Abaikan record otomatis mesin (sumber='mesin' / dicatat_oleh IS NULL) serta snapshot pasif "Fingerprint: ..."
            $studentYearFilter = $activeYearId > 0 ? " AND s.academic_year_id = " . (int)$activeYearId : "";
            $stmtAbs = $pdo->prepare("
                SELECT a.student_id, a.jam_ke, a.status, a.keterangan, a.dicatat_oleh, a.sumber,
                       u.nama_lengkap AS dicatat_nama,
                       s.nama as nama_lengkap, s.nis as nik, s.kelas as jabatan
                FROM acad_absensi a
                JOIN students s ON a.student_id = s.id
                LEFT JOIN users u ON a.dicatat_oleh = u.id
                WHERE a.tanggal = ?
                  AND a.jam_ke IN (0, 1)
                  AND (a.sumber IS NULL OR a.sumber = 'manual')
                  AND a.dicatat_oleh IS NOT NULL
                  AND s.status = 1
                  AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearFilter}
                ORDER BY (a.jam_ke = 1) DESC, (a.jam_ke = 0) DESC, a.id DESC
            ");
            $stmtAbs->execute([$tanggal]);
            $absByStudent = [];
            while ($ar = $stmtAbs->fetch(PDO::FETCH_ASSOC)) {
                if (eabsen_is_passive_machine_override($ar['keterangan'] ?? '')) {
                    continue;
                }
                $sid = (int)$ar['student_id'];
                if (!isset($absByStudent[$sid])) {
                    $absByStudent[$sid] = $ar;
                }
            }

            // Include any active student in active academic year who actually tapped a student-eligible ADMS machine on $tanggal
            if (!empty($siswaLogsByPin)) {
                $sqlAllStu = "
                    SELECT id, nama, nis, kelas
                    FROM students
                    WHERE status = 1
                      AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
                      AND nis IS NOT NULL AND TRIM(LEADING '0' FROM TRIM(nis)) <> ''" . ($activeYearId > 0 ? "
                      AND academic_year_id = " . (int)$activeYearId : "") . "
                    ORDER BY academic_year_id DESC, id DESC
                ";
                $stmtAllS = $pdo->query($sqlAllStu);
                $seenPins = [];
                while ($stRow = $stmtAllS->fetch(PDO::FETCH_ASSOC)) {
                    $cleanNis = eabsen_clean_pin((string)$stRow['nis']);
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
                $cleanNis = eabsen_clean_pin((string)$sr['nik']);
                $log = ($cleanNis !== '' && isset($siswaLogsByPin[$cleanNis])) ? $siswaLogsByPin[$cleanNis] : null;
                $morningTap = ($log && !empty($log['jam_masuk'])) ? $log['jam_masuk'] : null;
                $jm = $morningTap ? substr($morningTap, 0, 5) : '-';
                $ji = ($log && !empty($log['jam_istirahat'])) ? substr($log['jam_istirahat'], 0, 5) : '-';
                $jp = ($log && !empty($log['jam_pulang'])) ? substr($log['jam_pulang'], 0, 5) : '-';
                $mesinNama = ($log && !empty($log['mesin_nama'])) ? (string)$log['mesin_nama'] : '';
                $rawPin = ($log && !empty($log['raw_pin'])) ? (string)$log['raw_pin'] : '';

                $rawSt = strtoupper(trim((string)($sr['status'] ?? '')));
                $rawKet = trim((string)($sr['keterangan'] ?? ''));
                $dicatatNama = trim((string)($sr['dicatat_nama'] ?? ''));
                $sumberInfo = '';
                if ($morningTap !== null) {
                    $calcCode = (substr($morningTap, 0, 5) <= $waktuTerlambatSiswaShort) ? 'H' : 'T';
                    if ($rawSt === '' || ($rawSt === 'H' && $calcCode === 'T') || ($rawSt === 'A' && $rawKet === '')) {
                        $rawSt = $calcCode;
                        $sumberInfo = $mesinNama !== '' ? "Mesin: {$mesinNama} (PIN {$rawPin})" : 'Mesin Fingerprint';
                    } else {
                        $sumberInfo = $dicatatNama !== '' ? "Manual oleh {$dicatatNama}" : 'Input Manual';
                    }
                } elseif ($rawSt === '') {
                    $rawSt = 'A';
                    $sumberInfo = $mesinNama !== '' ? "Mesin: {$mesinNama} (PIN {$rawPin})" : 'Belum Scan Masuk';
                } else {
                    $sumberInfo = $dicatatNama !== '' ? "Manual oleh {$dicatatNama}" : 'Input Manual';
                }

                $siswaData[] = [
                    'nama_lengkap' => $sr['nama_lengkap'],
                    'nik' => $sr['nik'],
                    'jabatan' => $sr['jabatan'],
                    'status' => $statusLabelMap[$rawSt] ?? $rawSt,
                    'sumber_info' => $sumberInfo,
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
        $pdo = db();
        $guruCfg = eabsen_get_guru_time_settings();
        $waktuTerlambatShort = substr($guruCfg['waktu_terlambat'], 0, 5);

        $guruLogsByPin = eabsen_partition_daily_logs(
            $today,
            $guruCfg['waktu_istirahat_mulai'],
            $guruCfg['waktu_pulang_mulai'],
            'guru'
        );

        $manualGuru = [];
        try {
            $stmtMG = $pdo->prepare("SELECT guru_id, status, keterangan FROM acad_absensi_guru WHERE tanggal = ? AND sesi = 'masuk'");
            $stmtMG->execute([$today]);
            while ($mg = $stmtMG->fetch(PDO::FETCH_ASSOC)) {
                $ket = trim((string)($mg['keterangan'] ?? ''));
                if (eabsen_is_passive_machine_override($ket)) continue;
                $manualGuru[(int)$mg['guru_id']] = [
                    'status' => strtoupper(trim((string)$mg['status'])),
                    'keterangan' => $ket
                ];
            }
        } catch (Exception $e) {}

        $stmtG = $pdo->query("
            SELECT u.id, TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) AS clean_pin
            FROM users u
            LEFT JOIN absen_user_map m ON u.id = m.user_id
            WHERE u.role = 'guru' AND u.status = 1
        ");
        $stats = ['Hadir' => 0, 'Terlambat' => 0, 'Alpha' => 0, 'Izin' => 0, 'Sakit' => 0];
        while ($g = $stmtG->fetch(PDO::FETCH_ASSOC)) {
            $uid = (int)$g['id'];
            $pin = (string)($g['clean_pin'] ?? '');
            $log = ($pin !== '' && isset($guruLogsByPin[$pin])) ? $guruLogsByPin[$pin] : null;
            $liveMasuk = ($log && !empty($log['jam_masuk'])) ? $log['jam_masuk'] : null;

            $man = $manualGuru[$uid] ?? null;
            $manSt = $man['status'] ?? '';
            $manKet = $man['keterangan'] ?? '';
            if ($manSt === 'A' && $manKet === '' && $liveMasuk !== null) {
                $manSt = '';
            }

            if ($manSt === 'S') {
                $stats['Sakit']++;
            } elseif ($manSt === 'I') {
                $stats['Izin']++;
            } elseif ($manSt === 'TA') {
                // Tidak wajib hadir hari ini
            } elseif ($manSt === 'DNS' || $manSt === 'D') {
                $stats['Hadir']++;
            } elseif ($liveMasuk !== null) {
                if (substr($liveMasuk, 0, 5) > $waktuTerlambatShort) {
                    $stats['Terlambat']++;
                } else {
                    $stats['Hadir']++;
                }
            } elseif ($manSt === 'H') {
                $stats['Hadir']++;
            } elseif ($manSt === 'T') {
                $stats['Terlambat']++;
            } else {
                $stats['Alpha']++;
            }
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
