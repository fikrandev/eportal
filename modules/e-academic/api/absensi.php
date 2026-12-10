<?php
/**
 * E-Curriculum Absensi Siswa API
 * Manages student attendance integrated with E-Absen logs & manual overrides
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/wa_gateway_client.php';
require_once __DIR__ . '/wa_group_helper.php';
require_once __DIR__ . '/hari_libur.php';
require_once __DIR__ . '/../../e-absen/api/absen_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

if (!defined('ACAD_LIB_ONLY')) {
    $user = acad_auth();
    $rbac = $user['rbac'] ?? module_rbac_resolve('e-academic', $user);
    $action = isset($_GET['action']) ? $_GET['action'] : '';

    if (in_array($action, ['rekap', 'export_excel'], true)) {
        if (!module_rbac_can_view($rbac, 'absensi') && !module_rbac_can_view($rbac, 'laporan_kehadiran')) {
            json_response(403, false, 'Anda tidak memiliki izin melihat laporan kehadiran siswa.');
        }
    } elseif (in_array($action, ['list', 'students', 'get_settings'], true)) {
        module_rbac_require_view($rbac, 'absensi');
    } elseif (in_array($action, ['save', 'reset_manual', 'save_settings'], true)) {
        module_rbac_require_edit($rbac, 'absensi');
    }

    switch ($action) {
        case 'list':
            listAbsensi($user);
            break;
        case 'save':
            saveAbsensi($user);
            break;
        case 'reset_manual':
            resetManualAbsensi($user);
            break;
        case 'students':
            getStudentsByKelas($user);
            break;
        case 'rekap':
            rekapAbsensi($user);
            break;
        case 'export_excel':
            exportExcelAbsensi($user);
            break;
        case 'get_settings':
            getSettings($user);
            break;
        case 'save_settings':
            saveSettings($user);
            break;
        default:
            json_response(400, false, 'Action tidak valid.');
    }
}

/**
 * Enforce homeroom class restriction for Absensi Siswa APIs.
 * Returns the validated (or auto-picked for rekap/export when kelas_id=0) kelas_id.
 */
function absensi_enforce_homeroom_kelas($user, $kelas_id, $allowAutoPick = false) {
    $rbac = $user['rbac'] ?? module_rbac_resolve('e-academic', $user);
    if (module_rbac_scope($rbac, 'absensi') !== 'homeroom') {
        return (int)$kelas_id;
    }

    $allowedNames = array_values(array_unique(array_filter(array_map(static function ($n) {
        return strtolower(trim((string)$n));
    }, $rbac['homeroom_classes'] ?? []))));

    if (empty($allowedNames)) {
        json_response(403, false, 'Akses dibatasi: Anda tidak tercatat sebagai Wali Kelas.');
    }

    // Resolve allowed sch_kelas rows matching homeroom class names
    $ph = implode(',', array_fill(0, count($allowedNames), '?'));
    $stmtAllowed = db()->prepare("SELECT id, nama_kelas FROM sch_kelas WHERE LOWER(TRIM(nama_kelas)) IN ({$ph}) ORDER BY nama_kelas ASC");
    $stmtAllowed->execute($allowedNames);
    $allowedRows = $stmtAllowed->fetchAll(PDO::FETCH_ASSOC);

    $allowedIdMap = [];
    foreach ($allowedRows as $ar) {
        $allowedIdMap[(int)$ar['id']] = strtolower(trim((string)$ar['nama_kelas']));
    }

    $kelas_id = (int)$kelas_id;
    if ($kelas_id <= 0) {
        if ($allowAutoPick && !empty($allowedRows)) {
            return (int)$allowedRows[0]['id'];
        }
        json_response(403, false, 'Akses dibatasi: Wali kelas hanya dapat mengakses absensi pada kelas yang diampu.');
    }

    if (isset($allowedIdMap[$kelas_id])) {
        return $kelas_id;
    }

    // Fallback check by nama_kelas from sch_kelas
    $stmtK = db()->prepare("SELECT nama_kelas FROM sch_kelas WHERE id = ? LIMIT 1");
    $stmtK->execute([$kelas_id]);
    $nama = $stmtK->fetchColumn();
    if ($nama && in_array(strtolower(trim((string)$nama)), $allowedNames, true)) {
        return $kelas_id;
    }

    json_response(403, false, 'Akses dibatasi: Wali kelas hanya dapat mengakses absensi pada kelas yang diampu.');
}

/**
 * List absensi for a class on a given date (merging E-Absen logs and acad_absensi for 3 sessions)
 */
function listAbsensi($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
        $jam_ke = isset($_GET['jam_ke']) ? (int)$_GET['jam_ke'] : 1;
        if ($jam_ke <= 0) $jam_ke = 1;

        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktu_terlambat = $siswaCfg['waktu_terlambat'];
        $waktu_istirahat_mulai = $siswaCfg['waktu_istirahat_mulai'];
        $waktu_istirahat_selesai = $siswaCfg['waktu_istirahat_selesai'];
        $waktu_pulang = $siswaCfg['waktu_pulang'];
        $waktu_pulang_mulai = $siswaCfg['waktu_pulang_mulai'];

        if ($kelas_id <= 0) json_response(400, false, 'Kelas wajib dipilih.');

        // Get class name mapping
        $stmtK = db()->prepare("SELECT nama_kelas FROM sch_kelas WHERE id = ?");
        $stmtK->execute([$kelas_id]);
        $kelas = $stmtK->fetch();
        if (!$kelas) json_response(404, false, 'Kelas tidak ditemukan.');

        // Enforce homeroom scope if configured
        $rbac = $user['rbac'] ?? module_rbac_resolve('e-academic', $user);
        if (module_rbac_scope($rbac, 'absensi') === 'homeroom') {
            $allowedNames = array_map('strtolower', $rbac['homeroom_classes'] ?? []);
            if (!in_array(strtolower(trim((string)$kelas['nama_kelas'])), $allowedNames, true)) {
                json_response(403, false, 'Akses dibatasi: Wali kelas hanya dapat melihat absensi pada kelas yang diampu.');
            }
        }

        // Get students in this class (filter active academic year & active status)
        $active_year = get_active_academic_year();
        $year_id = (int)($active_year['id'] ?? 0);

        if ($year_id > 0) {
            $stmtS = db()->prepare("SELECT id, nis, nama FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
            $stmtS->execute([$kelas['nama_kelas'], $year_id]);
        } else {
            $stmtS = db()->prepare("SELECT id, nis, nama FROM students WHERE kelas = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
            $stmtS->execute([$kelas['nama_kelas']]);
        }
        $students = $stmtS->fetchAll();

        // Get existing manual absensi from acad_absensi (beserta nama pencatat agar sumber data transparan)
        $yearFilterSql = $year_id > 0 ? " AND (a.academic_year_id = ? OR a.academic_year_id IS NULL)" : "";
        $stmtA = db()->prepare("
            SELECT a.student_id, a.jam_ke, a.status, a.keterangan, a.dicatat_oleh, a.sumber,
                   u.nama_lengkap AS dicatat_nama
            FROM acad_absensi a
            LEFT JOIN users u ON a.dicatat_oleh = u.id
            WHERE a.tanggal = ? AND a.kelas_id = ? AND (a.jam_ke = ? " . ($jam_ke == 1 ? "OR a.jam_ke = 0" : "") . ")
              AND (a.sumber IS NULL OR a.sumber <> 'jurnal'){$yearFilterSql}
            ORDER BY a.jam_ke DESC, a.id DESC
        ");
        $paramsA = [$tanggal, $kelas_id, $jam_ke];
        if ($year_id > 0) $paramsA[] = $year_id;
        $stmtA->execute($paramsA);
        $existingManual = [];
        $resetToMachine = !empty($_GET['reset_to_machine']) && $_GET['reset_to_machine'] == '1';
        if (!$resetToMachine) {
            while ($row = $stmtA->fetch()) {
                // Abaikan record otomatis mesin (sumber = 'mesin' atau jam_ke = 0 & dicatat_oleh IS NULL)
                // serta snapshot pasif "Fingerprint: ..." agar status Hadir/Terlambat selalu mengikuti absen_logs live
                if (
                    ($row['sumber'] ?? '') === 'mesin'
                    || ((int)$row['jam_ke'] === 0 && empty($row['dicatat_oleh']))
                    || eabsen_is_passive_machine_override($row['keterangan'] ?? '')
                ) {
                    continue;
                }
                if (!isset($existingManual[$row['student_id']])) {
                    $existingManual[$row['student_id']] = $row;
                }
            }
        }

        // Jika sesi 2 atau 3, cek apakah sesi 1 divalidasi Sakit (S), Izin (I), atau Alpha (A) untuk auto-inheritance
        $sesi1SakitIzin = [];
        if ($jam_ke > 1) {
            $stmtSesi1 = db()->prepare("
                SELECT a.student_id, a.status, a.keterangan 
                FROM acad_absensi a
                WHERE a.tanggal = ? AND a.kelas_id = ? AND a.jam_ke IN (0, 1) AND a.status IN ('S', 'I', 'A')
                  AND (a.sumber IS NULL OR a.sumber <> 'jurnal'){$yearFilterSql}
                ORDER BY a.jam_ke DESC
            ");
            $paramsSesi1 = [$tanggal, $kelas_id];
            if ($year_id > 0) $paramsSesi1[] = $year_id;
            $stmtSesi1->execute($paramsSesi1);
            while ($s1 = $stmtSesi1->fetch()) {
                if (!isset($sesi1SakitIzin[$s1['student_id']])) {
                    $sesi1SakitIzin[$s1['student_id']] = $s1;
                }
            }
        }

        // Get E-Absen logs for this date partitioned into 3 sessions (role='siswa' isolates guru machines & teacher PINs)
        $eAbsenLogs = eabsen_partition_daily_logs($tanggal, $waktu_istirahat_mulai, $waktu_pulang_mulai, 'siswa');

        $waktu_terlambat_short = substr($waktu_terlambat, 0, 5);

        // Merge student list with E-Absen log and manual override based on active session (jam_ke)
        $result = [];
        foreach ($students as $s) {
            $cleanNis = eabsen_clean_pin((string)($s['nis'] ?? ''));
            $log = ($cleanNis !== '' && isset($eAbsenLogs[$cleanNis])) ? $eAbsenLogs[$cleanNis] : null;
            $jamMasuk = ($log && !empty($log['jam_masuk'])) ? $log['jam_masuk'] : null;
            $jamIstirahat = ($log && !empty($log['jam_istirahat'])) ? $log['jam_istirahat'] : null;
            $jamPulang = ($log && !empty($log['jam_pulang'])) ? $log['jam_pulang'] : null;
            $mesinNama = ($log && !empty($log['mesin_nama'])) ? (string)$log['mesin_nama'] : '';
            $rawPin = ($log && !empty($log['raw_pin'])) ? (string)$log['raw_pin'] : '';

            $calculatedStatus = 'A'; // Default jika belum scan adalah Alpha
            $scanInfo = 'Belum Scan Mesin';
            $jamScanSesi = null;

            if ($jam_ke == 1) { // 1. Absen Masuk
                $jamScanSesi = $jamMasuk;
                if ($jamMasuk !== null) {
                    $masukShort = substr($jamMasuk, 0, 5);
                    if ($masukShort <= $waktu_terlambat_short) {
                        $calculatedStatus = 'H';
                        $scanInfo = "Hadir ({$masukShort})";
                    } else {
                        $calculatedStatus = 'T';
                        $scanInfo = "Terlambat ({$masukShort})";
                    }
                } else {
                    $calculatedStatus = 'A';
                    $scanInfo = 'Belum Scan Mesin';
                }
            } else if ($jam_ke == 2) { // 2. Absen Istirahat (tampilan jam saja)
                $jamScanSesi = $jamIstirahat;
                if ($jamIstirahat !== null) {
                    $calculatedStatus = 'H';
                    $scanInfo = substr($jamIstirahat, 0, 5);
                } else {
                    $calculatedStatus = 'A';
                    $scanInfo = 'Belum Scan';
                }
            } else if ($jam_ke == 3) { // 3. Absen Pulang (tampilan jam saja)
                $jamScanSesi = $jamPulang;
                if ($jamPulang !== null) {
                    $calculatedStatus = 'H';
                    $scanInfo = substr($jamPulang, 0, 5);
                } else {
                    $calculatedStatus = 'A';
                    $scanInfo = 'Belum Scan';
                }
            }

            // Manual override takes precedence if recorded in acad_absensi for this session
            // Jika sesi 2/3 belum ada manual override dan tidak ada scan mesin, warisi S / I / A dari sesi masuk
            $inherited = ($jam_ke > 1 && !isset($existingManual[$s['id']]) && $jamScanSesi === null && isset($sesi1SakitIzin[$s['id']])) ? $sesi1SakitIzin[$s['id']] : null;
            $isManualOverride = false;
            $sumberInfo = '';
            if (isset($existingManual[$s['id']])) {
                $manRow = $existingManual[$s['id']];
                $manKet = trim((string)($manRow['keterangan'] ?? ''));
                $pencatat = trim((string)($manRow['dicatat_nama'] ?? ''));
                // Jika manual tercatat Alpha kosong (hasil auto-save sebelum siswa scan) namun kini ada tap mesin live,
                // prioritaskan hasil scan mesin live agar kehadiran tidak tertutupi Alpha pasif.
                if ($jamScanSesi !== null && $manRow['status'] === 'A' && $manKet === '') {
                    $finalStatus = $calculatedStatus;
                    $keterangan = "Fingerprint: $jamScanSesi";
                    $sumberInfo = $mesinNama !== '' ? "Mesin: {$mesinNama} (PIN {$rawPin})" : 'Mesin Fingerprint';
                } elseif ($jam_ke == 1 && $calculatedStatus === 'T' && $manRow['status'] === 'H') {
                    // Jika sesi 1 dan hasil scan fingerprint menunjukkan Terlambat, selaraskan ke Terlambat ('T')
                    $finalStatus = 'T';
                    $keterangan = $manRow['keterangan'];
                    $sumberInfo = $mesinNama !== '' ? "Mesin: {$mesinNama} (PIN {$rawPin})" : 'Mesin Fingerprint';
                } else {
                    $finalStatus = $manRow['status'];
                    $keterangan = $manRow['keterangan'];
                    $isManualOverride = true;
                    $sumberInfo = $pencatat !== '' ? "Manual oleh {$pencatat}" : 'Input Manual';
                }
            } else {
                $finalStatus = $inherited ? $inherited['status'] : $calculatedStatus;
                $keterangan = $inherited ? $inherited['keterangan'] : ($jamScanSesi !== null ? "Fingerprint: $jamScanSesi" : '');
                if ($inherited) {
                    $sumberInfo = 'Warisan Sesi Masuk';
                } elseif ($jamScanSesi !== null) {
                    $sumberInfo = $mesinNama !== '' ? "Mesin: {$mesinNama} (PIN {$rawPin})" : 'Mesin Fingerprint';
                }
            }

            $result[] = [
                'student_id' => $s['id'],
                'nis' => $s['nis'],
                'nama' => $s['nama'],
                'jam_scan' => $jamScanSesi,
                'jam_masuk' => $jamMasuk,
                'jam_istirahat' => $jamIstirahat,
                'jam_pulang' => $jamPulang,
                'scan_info' => $scanInfo,
                'sumber_info' => $sumberInfo,
                'is_manual' => $isManualOverride,
                'status' => $finalStatus,
                'keterangan' => $keterangan
            ];
        }

        json_response(200, true, 'Data absensi dimuat.', [
            'jam_ke' => $jam_ke,
            'waktu_terlambat' => substr($waktu_terlambat, 0, 5),
            'waktu_istirahat_mulai' => substr($waktu_istirahat_mulai, 0, 5),
            'waktu_istirahat_selesai' => substr($waktu_istirahat_selesai, 0, 5),
            'waktu_pulang' => substr($waktu_pulang, 0, 5),
            'waktu_pulang_mulai' => substr($waktu_pulang_mulai, 0, 5),
            'students' => $result
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Save/update absensi for a class on a date per session
 */
function saveAbsensi($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $tanggal = isset($input['tanggal']) ? $input['tanggal'] : date('Y-m-d');
    $kelas_id = isset($input['kelas_id']) ? (int)$input['kelas_id'] : 0;
    $jam_ke = isset($input['jam_ke']) ? (int)$input['jam_ke'] : 1;
    if ($jam_ke <= 0) $jam_ke = 1;
    $absensi = isset($input['absensi']) ? $input['absensi'] : [];

    $active_year = get_active_academic_year();
    $year_id = $active_year['id'] ?? 0;

    if ($kelas_id <= 0 || empty($absensi)) {
        json_response(400, false, 'Data tidak lengkap.');
    }

    $kelas_id = absensi_enforce_homeroom_kelas($user, $kelas_id, false);

    try {
        db()->beginTransaction();

        // Ambil template WA
        $waTemplateStmt = db()->query("SELECT setting_value FROM settings WHERE setting_key = 'wa_message_template'");
        $waTemplate = $waTemplateStmt->fetchColumn();
        
        $statusLabels = [
            'H' => 'Hadir',
            'S' => 'Sakit',
            'I' => 'Izin',
            'A' => 'Alpa',
            'T' => 'Terlambat'
        ];

        $sesiLabels = [
            1 => 'Masuk',
            2 => 'Istirahat',
            3 => 'Pulang'
        ];
        $sesiText = $sesiLabels[$jam_ke] ?? 'Harian';
        $notifyStudents = [];

        // Siapkan data log mesin live hari ini agar baris yang memang mengikuti mesin TIDAK dibekukan sebagai override manual
        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktuTerlambatShort = substr($siswaCfg['waktu_terlambat'], 0, 5);
        $liveLogsByPin = eabsen_partition_daily_logs(
            $tanggal,
            $siswaCfg['waktu_istirahat_mulai'],
            $siswaCfg['waktu_pulang_mulai'],
            'siswa'
        );

        $studentIdsInput = array_values(array_unique(array_filter(array_map(static function ($row) {
            return (int)($row['student_id'] ?? 0);
        }, $absensi))));
        $nisByStudentId = [];
        if (!empty($studentIdsInput)) {
            $phIds = implode(',', array_fill(0, count($studentIdsInput), '?'));
            $stmtNis = db()->prepare("SELECT id, nis FROM students WHERE id IN ({$phIds})");
            $stmtNis->execute($studentIdsInput);
            while ($nr = $stmtNis->fetch(PDO::FETCH_ASSOC)) {
                $nisByStudentId[(int)$nr['id']] = eabsen_clean_pin((string)($nr['nis'] ?? ''));
            }
        }

        $stmtDelManual = db()->prepare("
            DELETE FROM acad_absensi
            WHERE student_id = ? AND kelas_id = ? AND tanggal = ? AND jam_ke = ?
              AND (sumber IS NULL OR sumber = 'manual')
        ");

        foreach ($absensi as $a) {
            $student_id = (int)$a['student_id'];
            $rawStatus = strtoupper(trim((string)($a['status'] ?? 'A')));
            if ($rawStatus === 'D') $rawStatus = 'DNS';
            $status = in_array($rawStatus, ['H','S','I','A','T','TA','DNS'], true) ? $rawStatus : 'A';
            $keterangan = isset($a['keterangan']) ? trim($a['keterangan']) : '';

            // Hitung status asli dari mesin fingerprint untuk sesi ini
            $cleanNis = $nisByStudentId[$student_id] ?? '';
            $log = ($cleanNis !== '' && isset($liveLogsByPin[$cleanNis])) ? $liveLogsByPin[$cleanNis] : null;
            $calcMachineSt = 'A';
            if ($jam_ke == 1) {
                $jm = ($log && !empty($log['jam_masuk'])) ? $log['jam_masuk'] : null;
                if ($jm !== null) {
                    $calcMachineSt = (substr($jm, 0, 5) <= $waktuTerlambatShort) ? 'H' : 'T';
                }
            } elseif ($jam_ke == 2) {
                if ($log && !empty($log['jam_istirahat'])) $calcMachineSt = 'H';
            } elseif ($jam_ke == 3) {
                if ($log && !empty($log['jam_pulang'])) $calcMachineSt = 'H';
            }

            // Jika status sama persis dengan hasil mesin & keterangan kosong/snapshot pasif mesin,
            // hapus override manual lama agar siswa tetap 100% mengikuti data live mesin (tidak membekukan status pasif!)
            $isPassiveKet = ($keterangan === '' || eabsen_is_passive_machine_override($keterangan));
            if ($status === $calcMachineSt && $isPassiveKet) {
                $stmtDelManual->execute([$student_id, $kelas_id, $tanggal, $jam_ke]);
                if ($jam_ke == 1) {
                    $stmtDelManual->execute([$student_id, $kelas_id, $tanggal, 0]);
                }
                continue;
            }

            // Cek status lama untuk mencegah pengiriman pesan berulang
            $stmtCek = db()->prepare("SELECT status FROM acad_absensi WHERE student_id = ? AND kelas_id = ? AND tanggal = ? AND jam_ke = ?");
            $stmtCek->execute([$student_id, $kelas_id, $tanggal, $jam_ke]);
            $oldData = $stmtCek->fetch();
            $oldStatus = $oldData ? $oldData['status'] : null;

            $stmt = db()->prepare("
                INSERT INTO acad_absensi (student_id, kelas_id, academic_year_id, tanggal, jam_ke, status, keterangan, sumber, dicatat_oleh)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?)
                ON DUPLICATE KEY UPDATE status = VALUES(status), keterangan = VALUES(keterangan), sumber = 'manual', dicatat_oleh = VALUES(dicatat_oleh)
            ");
            $stmt->execute([$student_id, $kelas_id, $year_id, $tanggal, $jam_ke, $status, $keterangan, $user['user_id']]);
            // Jika sesi 1 (Absen Masuk / Harian Utama), selaraskan juga ke jam_ke = 0 agar sistem legacy/rekap selalu sinkron
            if ($jam_ke == 1) {
                $stmt->execute([$student_id, $kelas_id, $year_id, $tanggal, 0, $status, $keterangan, $user['user_id']]);
                // Jika sakit / izin / alpha pada absen kehadiran (sesi masuk), maka di absen istirahat (2) dan pulang (3) otomatis terisi sama.
                if (in_array($status, ['S', 'I', 'A'], true)) {
                    $stmt->execute([$student_id, $kelas_id, $year_id, $tanggal, 2, $status, $keterangan, $user['user_id']]);
                    $stmt->execute([$student_id, $kelas_id, $year_id, $tanggal, 3, $status, $keterangan, $user['user_id']]);
                }
            }

            // Jika status berubah atau baru pertama kali, dan template WA diset, kirim Notifikasi WA
            if ($oldStatus !== $status) {
                if (in_array($status, ['S', 'I', 'A', 'T'], true)) {
                    $notifyStudents[$statusLabels[$status] ?? $status][] = $student_id;
                }
            }
            if ($oldStatus !== $status && $waTemplate) {
                $stmtSiswa = db()->prepare("SELECT nama, no_hp_ortu FROM students WHERE id = ?");
                $stmtSiswa->execute([$student_id]);
                $siswa = $stmtSiswa->fetch();
                
                if ($siswa && !empty($siswa['no_hp_ortu'])) {
                    $statusText = $statusLabels[$status] ?? 'Hadir';
                    $msg = str_replace(
                        ['{nama}', '{status_absen}', '{waktu}', '{sesi}'], 
                        [$siswa['nama'], $statusText, $tanggal, $sesiText], 
                        $waTemplate
                    );
                    triggerWAGateway($siswa['no_hp_ortu'], $msg);
                }
            }
        }

        db()->commit();
        foreach ($notifyStudents as $stLabel => $sids) {
            notif_emit_safe([
                'title' => "📋 Status Presensi {$sesiText}: {$stLabel}",
                'message' => "Status presensi {$sesiText} Anda tanggal {$tanggal} tercatat: {$stLabel}.",
                'link_url' => 'siswa/#/kehadiran',
                'link_label' => 'Cek Kehadiran',
                'source_module' => 'e-academic',
                'send_modal' => 0,
                'send_push' => 1,
                'push_portal' => 'siswa'
            ], [], $sids, (int)$user['user_id']);
        }
        json_response(200, true, "Absensi {$sesiText} berhasil disimpan.");
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Hapus override manual absensi siswa untuk kelas, tanggal, dan sesi tertentu agar 100% mengikuti data mesin live.
 */
function resetManualAbsensi($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $tanggal = isset($input['tanggal']) ? trim((string)$input['tanggal']) : date('Y-m-d');
    $kelas_id = isset($input['kelas_id']) ? (int)$input['kelas_id'] : 0;
    $jam_ke = isset($input['jam_ke']) ? (int)$input['jam_ke'] : 1;
    if ($kelas_id <= 0) json_response(400, false, 'Kelas wajib dipilih.');
    $kelas_id = absensi_enforce_homeroom_kelas($user, $kelas_id, false);
    if ($jam_ke <= 0) $jam_ke = 1;

    try {
        if ($jam_ke === 1) {
            $stmt = db()->prepare("
                DELETE FROM acad_absensi
                WHERE kelas_id = ? AND tanggal = ? AND jam_ke IN (0, 1)
                  AND (sumber IS NULL OR sumber <> 'jurnal')
            ");
            $stmt->execute([$kelas_id, $tanggal]);
        } else {
            $stmt = db()->prepare("
                DELETE FROM acad_absensi
                WHERE kelas_id = ? AND tanggal = ? AND jam_ke = ?
                  AND (sumber IS NULL OR sumber <> 'jurnal')
            ");
            $stmt->execute([$kelas_id, $tanggal, $jam_ke]);
        }
        $deleted = $stmt->rowCount();
        json_response(200, true, "Override manual dibersihkan ({$deleted} baris). Absensi kini 100% mengikuti data mesin.");
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get students by kelas for dropdown
 */
function getStudentsByKelas($user) {
    $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
    if ($kelas_id <= 0) json_response(400, false, 'Kelas wajib dipilih.');
    $kelas_id = absensi_enforce_homeroom_kelas($user, $kelas_id, false);

    try {
        $stmtK = db()->prepare("SELECT nama_kelas FROM sch_kelas WHERE id = ?");
        $stmtK->execute([$kelas_id]);
        $kelas = $stmtK->fetch();
        if (!$kelas) json_response(404, false, 'Kelas tidak ditemukan.');

        $active_year = get_active_academic_year();
        $year_id = (int)($active_year['id'] ?? 0);

        if ($year_id > 0) {
            $stmt = db()->prepare("SELECT id, nis, nisn, nama, jenis_kelamin FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
            $stmt->execute([$kelas['nama_kelas'], $year_id]);
        } else {
            $stmt = db()->prepare("SELECT id, nis, nisn, nama, jenis_kelamin FROM students WHERE kelas = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
            $stmt->execute([$kelas['nama_kelas']]);
        }
        json_response(200, true, 'Siswa dimuat.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Helper untuk mengambil seluruh data rekapitulasi absensi siswa
 */
function getRekapAbsensiData($kelas_id, $tanggal_awal, $tanggal_akhir) {
    $siswaCfg = eabsen_get_siswa_time_settings();
    $waktu_terlambat = $siswaCfg['waktu_terlambat'];
    $waktu_istirahat_mulai = $siswaCfg['waktu_istirahat_mulai'];
    $waktu_istirahat_selesai = $siswaCfg['waktu_istirahat_selesai'];
    $waktu_pulang = $siswaCfg['waktu_pulang'];
    $waktu_pulang_mulai = $siswaCfg['waktu_pulang_mulai'];

    $active_year = get_active_academic_year();
    $year_id = (int)($active_year['id'] ?? 0);

    // Ambil info nama kelas & wali kelas
    $nama_kelas_filter = null;
    $wali_kelas = '-';
    if ($kelas_id > 0) {
        // 1. Coba cari nama_kelas dan wali dari sch_kelas (join users & ref_kelas)
        $stmtK = db()->prepare("
            SELECT k.nama_kelas, COALESCE(u.nama_lengkap, ur.nama_lengkap) as nama_wali 
            FROM sch_kelas k 
            LEFT JOIN users u ON k.wali_id = u.id AND u.status = 1
            LEFT JOIN ref_kelas r ON k.nama_kelas = r.nama_kelas
            LEFT JOIN users ur ON r.wali_kelas_id = ur.id AND ur.status = 1
            WHERE k.id = ?
        ");
        $stmtK->execute([$kelas_id]);
        $kData = $stmtK->fetch(PDO::FETCH_ASSOC);

        // 2. Jika tidak ditemukan di sch_kelas, cek ref_kelas langsung (jika kelas_id berasal dari ref_kelas)
        if (!$kData || empty($kData['nama_kelas'])) {
            $stmtR = db()->prepare("
                SELECT r.nama_kelas, u.nama_lengkap as nama_wali
                FROM ref_kelas r
                LEFT JOIN users u ON r.wali_kelas_id = u.id AND u.status = 1
                WHERE r.id = ?
            ");
            $stmtR->execute([$kelas_id]);
            $kData = $stmtR->fetch(PDO::FETCH_ASSOC);
        }

        // 3. Jika masih belum ditemukan, cek acad_kelas
        if (!$kData || empty($kData['nama_kelas'])) {
            $stmtA = db()->prepare("
                SELECT ak.nama_kelas, COALESCE(u.nama_lengkap, ur.nama_lengkap) as nama_wali
                FROM acad_kelas ak
                LEFT JOIN users u ON ak.wali_id = u.id AND u.status = 1
                LEFT JOIN ref_kelas r ON ak.nama_kelas = r.nama_kelas
                LEFT JOIN users ur ON r.wali_kelas_id = ur.id AND ur.status = 1
                WHERE ak.id = ?
            ");
            $stmtA->execute([$kelas_id]);
            $kData = $stmtA->fetch(PDO::FETCH_ASSOC);
        }

        if ($kData && !empty($kData['nama_kelas'])) {
            $nama_kelas_filter = $kData['nama_kelas'];
            if (!empty($kData['nama_wali'])) {
                $wali_kelas = $kData['nama_wali'];
            }
        }
    }

    // Jika wali_kelas masih '-' tapi nama_kelas_filter sudah ada, cari langsung ke ref_kelas berdasarkan nama_kelas
    if ($wali_kelas === '-' && $nama_kelas_filter) {
        $stmtWali = db()->prepare("
            SELECT u.nama_lengkap 
            FROM ref_kelas r 
            JOIN users u ON r.wali_kelas_id = u.id AND u.status = 1
            WHERE r.nama_kelas = ?
        ");
        $stmtWali->execute([$nama_kelas_filter]);
        $foundWali = $stmtWali->fetchColumn();
        if ($foundWali) {
            $wali_kelas = $foundWali;
        }
    }

    // 1. Get all relevant students
    if ($nama_kelas_filter) {
        if ($year_id > 0) {
            $stmtS = db()->prepare("SELECT id, nis, nisn, nama, jenis_kelamin, kelas, guru_wali FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
            $stmtS->execute([$nama_kelas_filter, $year_id]);
        } else {
            $stmtS = db()->prepare("SELECT id, nis, nisn, nama, jenis_kelamin, kelas, guru_wali FROM students WHERE kelas = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama");
            $stmtS->execute([$nama_kelas_filter]);
        }
    } else {
        if ($year_id > 0) {
            $stmtS = db()->prepare("SELECT id, nis, nisn, nama, jenis_kelamin, kelas, guru_wali FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY kelas, nama");
            $stmtS->execute([$year_id]);
        } else {
            $stmtS = db()->query("SELECT id, nis, nisn, nama, jenis_kelamin, kelas, guru_wali FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY kelas, nama");
        }
    }
    $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);

    // Jangan sembarangan ambil students[0]['guru_wali'] karena di students guru_wali adalah pembimbing perorangan, bukan wali rombel

    $nama_sekolah = get_setting('nama_sekolah', 'SMA WACHID HASYIM 1 SURABAYA') ?: 'SMA WACHID HASYIM 1 SURABAYA';

    // Format bulan text
    $bulanIndo = [
        '01' => 'Januari', '02' => 'Februari', '03' => 'Maret', '04' => 'April',
        '05' => 'Mei', '06' => 'Juni', '07' => 'Juli', '08' => 'Agustus',
        '09' => 'September', '10' => 'Oktober', '11' => 'November', '12' => 'Desember'
    ];
    $m1 = date('m', strtotime($tanggal_awal));
    $y1 = date('Y', strtotime($tanggal_awal));
    $m2 = date('m', strtotime($tanggal_akhir));
    $y2 = date('Y', strtotime($tanggal_akhir));

    if ($m1 === $m2 && $y1 === $y2) {
        $bulan_text = ($bulanIndo[$m1] ?? '') . ' ' . $y1;
    } else {
        $bulan_text = date('d/m/Y', strtotime($tanggal_awal)) . ' s/d ' . date('d/m/Y', strtotime($tanggal_akhir));
    }

    // Ambil hari libur dari database
    $holidays = [];
    try {
        $stmtH = db()->prepare("SELECT tanggal FROM acad_hari_libur WHERE academic_year_id = ? AND tanggal BETWEEN ? AND ?");
        $stmtH->execute([$year_id, $tanggal_awal, $tanggal_akhir]);
        $holidays = $stmtH->fetchAll(PDO::FETCH_COLUMN) ?: [];
    } catch (Exception $e) {}

    // Susun daftar hari efektif dalam rentang (skip Sabtu & Minggu serta tanggal libur)
    $effectiveDates = [];
    $current_ts = strtotime($tanggal_awal);
    $end_ts = strtotime($tanggal_akhir);

    while ($current_ts <= $end_ts) {
        $dayOfWeek = (int)date('N', $current_ts); // 1 = Senin, 7 = Minggu
        $dateStr = date('Y-m-d', $current_ts);
        if ($dayOfWeek < 6 && !in_array($dateStr, $holidays)) {
            $effectiveDates[] = [
                'date' => $dateStr,
                'day' => (int)date('j', $current_ts),
                'day_name' => date('D', $current_ts)
            ];
        }
        $current_ts = strtotime('+1 day', $current_ts);
    }

    $hari_efektif = count($effectiveDates);

    if (empty($students)) {
        return [
            'nama_sekolah' => $nama_sekolah,
            'kelas' => $nama_kelas_filter ?: 'Semua Kelas',
            'wali_kelas' => $wali_kelas,
            'bulan' => $bulan_text,
            'waktu_terlambat' => substr($waktu_terlambat, 0, 5),
            'tanggal_awal' => $tanggal_awal,
            'tanggal_akhir' => $tanggal_akhir,
            'hari_efektif' => $hari_efektif,
            'effective_dates' => $effectiveDates,
            'rekap' => []
        ];
    }

    $studentIds = array_column($students, 'id');
    $nisList = array_values(array_unique(array_filter(array_map(function($s) {
        return ltrim(trim((string)($s['nis'] ?? '')), '0');
    }, $students), function($p) {
        return $p !== '';
    })));

    // 2. Fetch manual records from acad_absensi for date range
    $manualMap = []; 
    try {
        $placeholdersS = implode(',', array_fill(0, count($studentIds), '?'));
        $stmtA = db()->prepare("
            SELECT student_id, tanggal, jam_ke, status, keterangan, dicatat_oleh, sumber
            FROM acad_absensi 
            WHERE student_id IN ($placeholdersS) 
              AND tanggal BETWEEN ? AND ? 
              AND (sumber IS NULL OR sumber <> 'jurnal')
            ORDER BY tanggal ASC, id ASC
        ");
        $paramsA = array_merge($studentIds, [$tanggal_awal, $tanggal_akhir]);
        $stmtA->execute($paramsA);
        
        while ($row = $stmtA->fetch(PDO::FETCH_ASSOC)) {
            $sid = $row['student_id'];
            $tgl = $row['tanggal'];
            $jke = (int)$row['jam_ke'];
            if (
                ($row['sumber'] ?? '') === 'mesin'
                || ($jke === 0 && empty($row['dicatat_oleh']))
                || eabsen_is_passive_machine_override($row['keterangan'] ?? '')
            ) {
                continue;
            }
            $manualMap[$sid][$tgl][$jke] = [
                'status' => $row['status'],
                'keterangan' => trim((string)($row['keterangan'] ?? ''))
            ];
        }
    } catch (Exception $e) {}

    // 3. Fetch E-Absen logs partitioned into 3 sessions (role='siswa' isolates guru machines & teacher PINs)
    $eAbsenMap = [];
    if (count($nisList) > 0) {
        try {
            $eAbsenMap = eabsen_partition_range_logs($tanggal_awal, $tanggal_akhir, $waktu_istirahat_mulai, $waktu_pulang_mulai, 'siswa', $nisList);
        } catch (Exception $e) {}
    }

    // 4. Calculate attendance per student
    $rekap = [];
    $waktu_terlambat_short = substr($waktu_terlambat, 0, 5);

    foreach ($students as $s) {
        $sid = $s['id'];
        $cleanNis = ltrim(trim((string)($s['nis'] ?? '')), '0');

        $daily = [];
        $totA = 0; 
        $totB = 0; 
        $totC = 0;

        $countH = 0; 
        $countT = 0; 
        $countS = 0; 
        $countI = 0; 
        $countA = 0;
        $countTA = 0;
        $countDNS = 0;

        foreach ($effectiveDates as $ed) {
            $d = $ed['date'];
            $manual = $manualMap[$sid][$d] ?? [];
            $log = ($cleanNis !== '' && isset($eAbsenMap[$cleanNis][$d])) ? $eAbsenMap[$cleanNis][$d] : null;

            // Sesi 1 (A: Datang / Masuk)
            $man1 = $manual[1] ?? ($manual[0] ?? null);
            $stA = is_array($man1) ? $man1['status'] : $man1;
            $ketA = is_array($man1) ? ($man1['keterangan'] ?? '') : '';
            $calcA = ($log && !empty($log['jam_masuk'])) ? ((substr($log['jam_masuk'], 0, 5) <= $waktu_terlambat_short) ? 'H' : 'T') : null;

            if (!$stA && $calcA) {
                $stA = $calcA;
            } elseif ($stA === 'A' && $ketA === '' && $calcA) {
                $stA = $calcA;
            } elseif ($stA === 'H' && $calcA === 'T') {
                $stA = 'T';
            }
            if (!$stA) {
                $man2St = is_array($manual[2] ?? null) ? $manual[2]['status'] : ($manual[2] ?? null);
                $man3St = is_array($manual[3] ?? null) ? $manual[3]['status'] : ($manual[3] ?? null);
                if ($man2St && in_array($man2St, ['S','I','A','D','DNS','TA'], true)) $stA = $man2St;
                elseif ($man3St && in_array($man3St, ['S','I','A','D','DNS','TA'], true)) $stA = $man3St;
            }
            if ($stA === 'DNS') $stA = 'D';

            if (in_array($stA, ['S', 'I', 'A', 'D', 'TA'], true)) {
                $stB = $stA;
                $stC = $stA;
            } else {
                // Sesi 2 (B: Istirahat)
                $man2 = $manual[2] ?? null;
                $stB = is_array($man2) ? $man2['status'] : $man2;
                $ketB = is_array($man2) ? ($man2['keterangan'] ?? '') : '';
                if ($stB === 'DNS') $stB = 'D';
                if (in_array($stA, ['H', 'T'], true) && $stB === 'A' && $ketB === '' && !empty($log['jam_istirahat'])) {
                    $stB = 'H';
                } elseif (in_array($stA, ['H', 'T'], true) && $stB === 'A' && $ketB === '' && empty($log['jam_istirahat'])) {
                    $stB = '';
                } elseif (!$stB && $log && !empty($log['jam_istirahat'])) {
                    $stB = 'H';
                }

                // Sesi 3 (C: Pulang)
                $man3 = $manual[3] ?? null;
                $stC = is_array($man3) ? $man3['status'] : $man3;
                $ketC = is_array($man3) ? ($man3['keterangan'] ?? '') : '';
                if ($stC === 'DNS') $stC = 'D';
                if (in_array($stA, ['H', 'T'], true) && $stC === 'A' && $ketC === '' && !empty($log['jam_pulang'])) {
                    $stC = 'H';
                } elseif (in_array($stA, ['H', 'T'], true) && $stC === 'A' && $ketC === '' && empty($log['jam_pulang'])) {
                    $stC = '';
                } elseif (!$stC && $log && !empty($log['jam_pulang'])) {
                    $stC = 'H';
                }
            }

            $daily[$d] = [
                'a' => $stA ?: '',
                'b' => $stB ?: '',
                'c' => $stC ?: ''
            ];

            // TOTAL (A, B, C): Jika terisi variabel apapun (H, S, I, A, T, D/DNS, TA), maka akan terhitung
            if (!empty($daily[$d]['a'])) $totA++;
            if (!empty($daily[$d]['b'])) $totB++;
            if (!empty($daily[$d]['c'])) $totC++;

            // Kehadiran:
            if ($stA === 'TA') {
                $countTA++;
            } else {
                if ($stA === 'T') {
                    $countT++;
                }
                if ($stA === 'S') {
                    $countS++;
                } elseif ($stA === 'I') {
                    $countI++;
                } elseif ($stA === 'A') {
                    $countA++;
                } elseif ($stA === 'D') {
                    $countDNS++;
                }
                if (in_array($stA, ['H', 'T', 'D'], true) && in_array($stC, ['H', 'T', 'D'], true)) {
                    $countH++;
                }
            }
        }

        $wh = max(0, $hari_efektif - $countTA);
        $th = $countS + $countI + $countA;
        $persentase = $wh > 0 ? round(($countH / $wh) * 100) : 0;
        if ($persentase > 100) $persentase = 100;

        $rekap[] = [
            'student_id' => $sid,
            'nis' => $s['nis'],
            'nisn' => $s['nisn'] ?: '-',
            'nama' => $s['nama'],
            'jenis_kelamin' => $s['jenis_kelamin'] ?: 'L',
            'kelas' => $s['kelas'],
            'daily' => $daily,
            'tot_a' => $totA,
            'tot_b' => $totB,
            'tot_c' => $totC,
            'ta' => $countTA,
            'wh' => $wh,
            'hadir' => $countH,
            'terlambat' => $countT,
            'sakit' => $countS,
            'izin' => $countI,
            'alpha' => $countA,
            'dns' => $countDNS,
            'th' => $th,
            'total_hadir' => $countH,
            'total_hari' => $wh,
            'persentase' => $persentase
        ];
    }

    return [
        'nama_sekolah' => $nama_sekolah,
        'kelas' => $nama_kelas_filter ?: 'Semua Kelas',
        'wali_kelas' => $wali_kelas,
        'bulan' => $bulan_text,
        'waktu_terlambat' => substr($waktu_terlambat, 0, 5),
        'tanggal_awal' => $tanggal_awal,
        'tanggal_akhir' => $tanggal_akhir,
        'hari_efektif' => $hari_efektif,
        'effective_dates' => $effectiveDates,
        'rekap' => $rekap
    ];
}

/**
 * Rekapitulasi absensi per kelas & range tanggal (tgl_awal s/d tgl_akhir)
 * JSON response untuk SPA table
 */
function rekapAbsensi($user) {
    try {
        $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
        $kelas_id = absensi_enforce_homeroom_kelas($user, $kelas_id, true);
        $tanggal_awal = isset($_GET['tanggal_awal']) ? $_GET['tanggal_awal'] : date('Y-m-01');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : date('Y-m-d');

        $data = getRekapAbsensiData($kelas_id, $tanggal_awal, $tanggal_akhir);
        json_response(200, true, 'Rekap absensi dimuat.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Direct Excel Export (.xls HTML stream)
 * Menghasilkan file Excel terformat rapi sesuai Gambar Rekap Detail & Ringkasan
 */
function exportExcelAbsensi($user) {
    try {
        $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
        $kelas_id = absensi_enforce_homeroom_kelas($user, $kelas_id, true);
        $tanggal_awal = isset($_GET['tanggal_awal']) ? $_GET['tanggal_awal'] : date('Y-m-01');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : date('Y-m-d');
        $mode = isset($_GET['mode']) ? $_GET['mode'] : 'all'; // 'detail', 'ringkasan', or 'all'

        $data = getRekapAbsensiData($kelas_id, $tanggal_awal, $tanggal_akhir);
        $rekap = $data['rekap'] ?? [];
        $effectiveDates = $data['effective_dates'] ?? [];
        $numDates = count($effectiveDates);

        $cleanKelas = preg_replace('/[^a-zA-Z0-9_\-\.]/', '_', $data['kelas'] ?: 'Semua_Kelas');
        $filename = "Rekap_Kehadiran_Murid_{$cleanKelas}_{$tanggal_awal}_sd_{$tanggal_akhir}.xls";

        header('Content-Type: application/vnd.ms-excel; charset=UTF-8');
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('Pragma: no-cache');
        header('Expires: 0');

        echo "\xEF\xBB\xBF"; // UTF-8 BOM
        echo "<!DOCTYPE html><html><head><meta charset='UTF-8'>";
        echo "<style>
            body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #000; }
            table { border-collapse: collapse; margin-bottom: 25px; }
            th, td { border: 1px solid #777; padding: 4px 6px; font-size: 10pt; }
            th { text-align: center; vertical-align: middle; }
            .th-total { background-color: #D9EAD3; font-weight: bold; }
            .th-keh { background-color: #FFF2CC; font-weight: bold; }
            .th-date { background-color: #FCE5CD; font-weight: bold; }
            .th-sesi { background-color: #FFF2CC; font-size: 9pt; }
            .center { text-align: center; }
            .bold { font-weight: bold; }
            .title-h1 { font-size: 14pt; font-weight: bold; border: none; }
            .title-h2 { font-size: 12pt; font-weight: bold; border: none; }
            .no-border { border: none; }
            .legend-title { font-weight: bold; font-size: 10pt; border: none; }
        </style></head><body>";

        // DETAIL TABLE (Sesuai Gambar 2)
        if ($mode === 'detail' || $mode === 'all') {
            echo "<table>";
            echo "<tr><td class='title-h1' colspan='" . (6 + ($numDates * 3) + 11) . "'>REKAPITULASI KEHADIRAN MURID</td></tr>";
            echo "<tr><td class='title-h2' colspan='" . (6 + ($numDates * 3) + 11) . "'>" . htmlspecialchars(strtoupper($data['nama_sekolah'])) . "</td></tr>";
            echo "<tr><td class='no-border' colspan='" . (6 + ($numDates * 3) + 11) . "'></td></tr>";
            
            // Info Row 1
            echo "<tr>";
            echo "<td class='no-border bold' colspan='2'>Kelas</td><td class='no-border' colspan='3'>: " . htmlspecialchars($data['kelas']) . "</td>";
            echo "<td class='no-border' colspan='" . max(1, ($numDates * 3) - 2) . "'></td>";
            echo "<td class='no-border bold'>A</td><td class='no-border'>:</td><td class='no-border' colspan='6'>Absen datang</td>";
            echo "</tr>";

            // Info Row 2
            echo "<tr>";
            echo "<td class='no-border bold' colspan='2'>Nama Wali Kelas</td><td class='no-border' colspan='3'>: " . htmlspecialchars($data['wali_kelas']) . "</td>";
            echo "<td class='no-border' colspan='" . max(1, ($numDates * 3) - 2) . "'></td>";
            echo "<td class='no-border bold'>B</td><td class='no-border'>:</td><td class='no-border' colspan='6'>Absen setelah istirahat</td>";
            echo "</tr>";

            // Info Row 3
            echo "<tr>";
            echo "<td class='no-border bold' colspan='2'>Bulan</td><td class='no-border' colspan='3'>: " . htmlspecialchars($data['bulan']) . "</td>";
            echo "<td class='no-border' colspan='" . max(1, ($numDates * 3) - 2) . "'></td>";
            echo "<td class='no-border bold'>C</td><td class='no-border'>:</td><td class='no-border' colspan='6'>Absen pulang</td>";
            echo "</tr>";

            echo "<tr><td class='no-border' colspan='" . (6 + ($numDates * 3) + 11) . "'></td></tr>";

            // Table Header 1
            echo "<tr>";
            echo "<th rowspan='2' style='width:35px;'>NO</th>";
            echo "<th rowspan='2' style='width:80px;'>NIS</th>";
            echo "<th rowspan='2' style='width:100px;'>NISN</th>";
            echo "<th rowspan='2' style='width:220px;'>NAMA MURID</th>";
            echo "<th rowspan='2' style='width:90px;'>KELAS</th>";
            echo "<th rowspan='2' style='width:40px;'>L/P</th>";
            foreach ($effectiveDates as $ed) {
                echo "<th colspan='3' class='th-date'>" . $ed['day'] . "</th>";
            }
            echo "<th colspan='3' class='th-total'>TOTAL</th>";
            echo "<th colspan='8' class='th-keh'>KEHADIRAN</th>";
            echo "</tr>";

            // Table Header 2
            echo "<tr>";
            foreach ($effectiveDates as $ed) {
                echo "<th class='th-sesi'>A</th><th class='th-sesi'>B</th><th class='th-sesi'>C</th>";
            }
            echo "<th class='th-total'>A</th><th class='th-total'>B</th><th class='th-total'>C</th>";
            echo "<th class='th-keh'>WH</th><th class='th-keh'>H</th><th class='th-keh'>T</th><th class='th-keh'>S</th><th class='th-keh'>I</th><th class='th-keh'>A</th><th class='th-keh'>TH</th><th class='th-keh'>%</th>";
            echo "</tr>";

            // Table Rows
            foreach ($rekap as $idx => $r) {
                echo "<tr>";
                echo "<td class='center'>" . ($idx + 1) . "</td>";
                echo "<td class='center' style='mso-number-format:\"\\@\";'>" . htmlspecialchars($r['nis'] ?? '') . "</td>";
                echo "<td class='center' style='mso-number-format:\"\\@\";'>" . htmlspecialchars($r['nisn'] ?? '') . "</td>";
                echo "<td>" . htmlspecialchars($r['nama'] ?? '') . "</td>";
                echo "<td class='center'>" . htmlspecialchars($r['kelas'] ?? '') . "</td>";
                echo "<td class='center'>" . htmlspecialchars($r['jenis_kelamin'] ?? 'L') . "</td>";

                foreach ($effectiveDates as $ed) {
                    $d = $r['daily'][$ed['date']] ?? [];
                    echo "<td class='center'>" . htmlspecialchars($d['a'] ?? '') . "</td>";
                    echo "<td class='center'>" . htmlspecialchars($d['b'] ?? '') . "</td>";
                    echo "<td class='center'>" . htmlspecialchars($d['c'] ?? '') . "</td>";
                }

                echo "<td class='center bold'>" . (int)($r['tot_a'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['tot_b'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['tot_c'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['wh'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['hadir'] ?? 0) . "</td>";
                echo "<td class='center'>" . (!empty($r['terlambat']) ? (int)$r['terlambat'] : '-') . "</td>";
                echo "<td class='center'>" . (!empty($r['sakit']) ? (int)$r['sakit'] : '-') . "</td>";
                echo "<td class='center'>" . (!empty($r['izin']) ? (int)$r['izin'] : '-') . "</td>";
                echo "<td class='center'>" . (!empty($r['alpha']) ? (int)$r['alpha'] : '-') . "</td>";
                echo "<td class='center bold'>" . (int)($r['th'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['persentase'] ?? 0) . "</td>";
                echo "</tr>";
            }

            echo "<tr><td class='no-border' colspan='" . (6 + ($numDates * 3) + 11) . "'></td></tr>";

            // Legend Footer
            echo "<tr><td class='no-border legend-title' colspan='3'>Keterangan Singkatan :</td><td class='no-border' colspan='2'></td><td class='no-border legend-title' colspan='10'>Ketentuan Perhitungan</td></tr>";
            echo "<tr><td class='no-border center'>1</td><td class='no-border bold'>WH</td><td class='no-border' colspan='3'>WAJIB HADIR</td><td class='no-border' colspan='1'></td><td class='no-border bold' colspan='3'>TOTAL (A, B, C)</td><td class='no-border' colspan='10'>: Menghitung apakah absen datang, istirahat, dan pulang terisi (H, S, I, A, T, DNS)</td></tr>";
            echo "<tr><td class='no-border center'>2</td><td class='no-border bold'>H</td><td class='no-border' colspan='3'>HADIR</td><td class='no-border' colspan='4'></td><td class='no-border' colspan='10'>  Bagian ini berfungsi sebagai kontrol bahwa melakukan absensi 3x</td></tr>";
            echo "<tr><td class='no-border center'>3</td><td class='no-border bold'>T</td><td class='no-border' colspan='3'>TERLAMBAT</td><td class='no-border' colspan='1'></td><td class='no-border bold' colspan='3'>WH</td><td class='no-border' colspan='10'>: Semua hari efektif pada bulan tersebut (selama tidak ditentukan libur)</td></tr>";
            echo "<tr><td class='no-border center'>4</td><td class='no-border bold'>S</td><td class='no-border' colspan='3'>SAKIT</td><td class='no-border' colspan='1'></td><td class='no-border bold' colspan='3'>H</td><td class='no-border' colspan='10'>: Dihitung jika A dan C terisi T, H, atau d</td></tr>";
            echo "<tr><td class='no-border center'>5</td><td class='no-border bold'>I</td><td class='no-border' colspan='3'>IZIN</td><td class='no-border' colspan='1'></td><td class='no-border bold' colspan='3'>T</td><td class='no-border' colspan='10'>: Dihitung jika A terisi T</td></tr>";
            echo "<tr><td class='no-border center'>6</td><td class='no-border bold'>A</td><td class='no-border' colspan='3'>ALPHA</td><td class='no-border' colspan='1'></td><td class='no-border bold' colspan='3'>S / I / A</td><td class='no-border' colspan='10'>: Dihitung jika A terisi S / I / A, B dan C terisi otomatis sama</td></tr>";
            echo "<tr><td class='no-border center'>7</td><td class='no-border bold'>TOT</td><td class='no-border' colspan='3'>TOTAL</td><td class='no-border' colspan='1'></td><td class='no-border bold' colspan='3'>TH / %</td><td class='no-border' colspan='10'>: Total Tidak Hadir (S + I + A) | % = (Hadir / Wajib Hadir) * 100%</td></tr>";
            echo "</table>";
        }

        // RINGKASAN TABLE (Sesuai Gambar 1)
        if ($mode === 'all' || $mode === 'ringkasan') {
            if ($mode === 'all') {
                echo "<br><br><hr style='border:1px dashed #ccc;'><br><br>";
            }
            echo "<table>";
            echo "<tr><td class='title-h1' colspan='17'>REKAPITULASI KEHADIRAN MURID (RINGKASAN)</td></tr>";
            echo "<tr><td class='title-h2' colspan='17'>" . htmlspecialchars(strtoupper($data['nama_sekolah'])) . "</td></tr>";
            echo "<tr><td class='no-border' colspan='17'></td></tr>";
            echo "<tr><td class='no-border bold' colspan='2'>Kelas</td><td class='no-border' colspan='15'>: " . htmlspecialchars($data['kelas']) . "</td></tr>";
            echo "<tr><td class='no-border bold' colspan='2'>Nama Wali Kelas</td><td class='no-border' colspan='15'>: " . htmlspecialchars($data['wali_kelas']) . "</td></tr>";
            echo "<tr><td class='no-border bold' colspan='2'>Bulan</td><td class='no-border' colspan='15'>: " . htmlspecialchars($data['bulan']) . "</td></tr>";
            echo "<tr><td class='no-border' colspan='17'></td></tr>";

            // Header 1
            echo "<tr>";
            echo "<th rowspan='2' style='width:35px;'>NO</th>";
            echo "<th rowspan='2' style='width:80px;'>NIS</th>";
            echo "<th rowspan='2' style='width:100px;'>NISN</th>";
            echo "<th rowspan='2' style='width:220px;'>NAMA MURID</th>";
            echo "<th rowspan='2' style='width:90px;'>KELAS</th>";
            echo "<th rowspan='2' style='width:40px;'>L/P</th>";
            echo "<th colspan='3' class='th-total'>TOTAL</th>";
            echo "<th colspan='8' class='th-keh'>KEHADIRAN</th>";
            echo "</tr>";

            // Header 2
            echo "<tr>";
            echo "<th class='th-total'>A</th><th class='th-total'>B</th><th class='th-total'>C</th>";
            echo "<th class='th-keh'>WH</th><th class='th-keh'>H</th><th class='th-keh'>T</th><th class='th-keh'>S</th><th class='th-keh'>I</th><th class='th-keh'>A</th><th class='th-keh'>TH</th><th class='th-keh'>%</th>";
            echo "</tr>";

            foreach ($rekap as $idx => $r) {
                echo "<tr>";
                echo "<td class='center'>" . ($idx + 1) . "</td>";
                echo "<td class='center' style='mso-number-format:\"\\@\";'>" . htmlspecialchars($r['nis'] ?? '') . "</td>";
                echo "<td class='center' style='mso-number-format:\"\\@\";'>" . htmlspecialchars($r['nisn'] ?? '') . "</td>";
                echo "<td>" . htmlspecialchars($r['nama'] ?? '') . "</td>";
                echo "<td class='center'>" . htmlspecialchars($r['kelas'] ?? '') . "</td>";
                echo "<td class='center'>" . htmlspecialchars($r['jenis_kelamin'] ?? 'L') . "</td>";
                echo "<td class='center bold'>" . (int)($r['tot_a'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['tot_b'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['tot_c'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['wh'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['hadir'] ?? 0) . "</td>";
                echo "<td class='center'>" . (!empty($r['terlambat']) ? (int)$r['terlambat'] : '-') . "</td>";
                echo "<td class='center'>" . (!empty($r['sakit']) ? (int)$r['sakit'] : '-') . "</td>";
                echo "<td class='center'>" . (!empty($r['izin']) ? (int)$r['izin'] : '-') . "</td>";
                echo "<td class='center'>" . (!empty($r['alpha']) ? (int)$r['alpha'] : '-') . "</td>";
                echo "<td class='center bold'>" . (int)($r['th'] ?? 0) . "</td>";
                echo "<td class='center bold'>" . (int)($r['persentase'] ?? 0) . "</td>";
                echo "</tr>";
            }

            echo "<tr><td class='no-border' colspan='17'></td></tr>";
            echo "<tr><td class='no-border legend-title' colspan='17'>Keterangan Singkatan :</td></tr>";
            echo "<tr><td class='no-border center'>1</td><td class='no-border bold'>WH</td><td class='no-border' colspan='15'>WAJIB HADIR</td></tr>";
            echo "<tr><td class='no-border center'>2</td><td class='no-border bold'>H</td><td class='no-border' colspan='15'>HADIR</td></tr>";
            echo "<tr><td class='no-border center'>3</td><td class='no-border bold'>T</td><td class='no-border' colspan='15'>TERLAMBAT</td></tr>";
            echo "<tr><td class='no-border center'>4</td><td class='no-border bold'>S</td><td class='no-border' colspan='15'>SAKIT</td></tr>";
            echo "<tr><td class='no-border center'>5</td><td class='no-border bold'>I</td><td class='no-border' colspan='15'>IZIN</td></tr>";
            echo "<tr><td class='no-border center'>6</td><td class='no-border bold'>A</td><td class='no-border' colspan='15'>ALPHA</td></tr>";
            echo "<tr><td class='no-border center'>7</td><td class='no-border bold'>TOT</td><td class='no-border' colspan='15'>TOTAL</td></tr>";
            echo "</table>";
        }

        echo "</body></html>";
        exit;
    } catch (PDOException $e) {
        header('Content-Type: text/plain; charset=UTF-8');
        echo 'Export Error: ' . $e->getMessage();
        exit;
    }
}

/**
 * Get setting waktu absensi siswa
 */
function getSettings($user) {
    json_response(200, true, 'Setting dimuat.', [
        'waktu_terlambat' => substr(get_setting('waktu_terlambat_siswa', '06:30:00'), 0, 5),
        'waktu_istirahat_mulai' => substr(get_setting('waktu_istirahat_siswa_mulai', '09:30:00'), 0, 5),
        'waktu_istirahat_selesai' => substr(get_setting('waktu_istirahat_siswa_selesai', '10:15:00'), 0, 5),
        'waktu_pulang' => substr(get_setting('waktu_pulang_siswa', '15:30:00'), 0, 5),
        'waktu_pulang_mulai' => substr(get_setting('waktu_pulang_siswa_mulai', '13:30:00'), 0, 5)
    ]);
}

/**
 * Save setting waktu absensi siswa
 */
function saveSettings($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    if ($user['role'] !== 'superadmin' && $user['role'] !== 'admin') {
        json_response(403, false, 'Hanya admin yang dapat mengedit setting.');
    }

    $input = get_input();
    
    // Check if body was passed as raw JSON
    if (!isset($input['waktu_terlambat']) && !isset($input['waktu_istirahat_mulai']) && !isset($input['waktu_pulang'])) {
        $raw = file_get_contents('php://input');
        if (!empty($raw)) {
            $json = json_decode($raw, true);
            if (is_array($json)) {
                $input = array_merge($input, $json);
            }
        }
    }

    if (isset($input['waktu_terlambat'])) {
        $w = trim($input['waktu_terlambat']);
        if (strlen($w) === 5) $w .= ':00';
        upsert_setting('waktu_terlambat_siswa', $w, 'text', 'Batas jam masuk / terlambat absensi siswa');
    }
    if (isset($input['waktu_istirahat_mulai'])) {
        $w = trim($input['waktu_istirahat_mulai']);
        if (strlen($w) === 5) $w .= ':00';
        upsert_setting('waktu_istirahat_siswa_mulai', $w, 'text', 'Jam mulai istirahat siswa');
    }
    if (isset($input['waktu_istirahat_selesai'])) {
        $w = trim($input['waktu_istirahat_selesai']);
        if (strlen($w) === 5) $w .= ':00';
        upsert_setting('waktu_istirahat_siswa_selesai', $w, 'text', 'Jam selesai istirahat siswa');
    }
    if (isset($input['waktu_pulang'])) {
        $w = trim($input['waktu_pulang']);
        if (strlen($w) === 5) $w .= ':00';
        upsert_setting('waktu_pulang_siswa', $w, 'text', 'Jam batas pulang siswa');
    }
    if (isset($input['waktu_pulang_mulai'])) {
        $w = trim($input['waktu_pulang_mulai']);
        if (strlen($w) === 5) $w .= ':00';
        upsert_setting('waktu_pulang_siswa_mulai', $w, 'text', 'Jam mulai tap mesin untuk absen pulang siswa');
    }

    json_response(200, true, 'Pengaturan jam absensi siswa berhasil disimpan.', [
        'waktu_terlambat' => substr(get_setting('waktu_terlambat_siswa', '06:30:00'), 0, 5),
        'waktu_istirahat_mulai' => substr(get_setting('waktu_istirahat_siswa_mulai', '09:30:00'), 0, 5),
        'waktu_istirahat_selesai' => substr(get_setting('waktu_istirahat_siswa_selesai', '10:15:00'), 0, 5),
        'waktu_pulang' => substr(get_setting('waktu_pulang_siswa', '15:30:00'), 0, 5),
        'waktu_pulang_mulai' => substr(get_setting('waktu_pulang_siswa_mulai', '13:30:00'), 0, 5)
    ]);
}
