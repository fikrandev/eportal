<?php
/**
 * E-Absen Sync API
 * Menarik data dari semua mesin fingerprint dan memicu WA Gateway
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/wa_gateway_client.php';
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/absen_helper.php';
require_once __DIR__ . '/../../../api/ZKLibrary.php';

$user = acad_auth();
acad_require_admin($user);

$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($action === 'pull') {
    try {
        $stmt = db()->query("SELECT * FROM absen_mesin WHERE status = 1");
        $mesins = $stmt->fetchAll();
        
        if (!$mesins || count($mesins) === 0) {
            json_response(400, false, 'Tidak ada mesin aktif yang dikonfigurasi.');
        }

        $waTemplate = get_setting('wa_message_template', '');

        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;
        $waktu_terlambat_siswa = substr(get_setting('waktu_terlambat_siswa', '06:30:00') ?: '06:30:00', 0, 5);
        $waktu_istirahat_siswa_mulai = get_setting('waktu_istirahat_siswa_mulai', '09:30:00') ?: '09:30:00';
        if (strlen($waktu_istirahat_siswa_mulai) === 5) $waktu_istirahat_siswa_mulai .= ':00';

        $newLogsCount = 0;
        $mesinErrors = [];
        $admsCount = 0;
        $pendingWa = [];

        foreach ($mesins as $mesin) {
            if (empty($mesin['ip_address']) || trim($mesin['ip_address']) === '') {
                try {
                    db()->prepare("UPDATE absen_mesin SET force_sync = 1 WHERE id = ?")->execute([$mesin['id']]);
                    $admsCount++;
                } catch (Exception $e) {}
                continue;
            }

            $zk = new ZKLibrary($mesin['ip_address'], $mesin['port']);
            $connected = $zk->connect();
            
            if (!$connected) {
                $mesinErrors[] = "Mesin {$mesin['nama_mesin']} ({$mesin['ip_address']}) gagal dihubungi.";
                continue;
            }
            
            $attendance = $zk->getAttendance();
            $zk->disconnect();
            
            if ($attendance === false) {
                continue;
            }
            
            db()->beginTransaction();
            $stmtInsert = db()->prepare("
                INSERT IGNORE INTO absen_logs (mesin_id, mesin_pin, waktu_absen, status_absen, verify_type)
                VALUES (?, ?, ?, ?, ?)
            ");
            
            foreach ($attendance as $log) {
                $stmtInsert->execute([
                    $mesin['id'],
                    $log['uid'],
                    $log['timestamp'],
                    $log['state'],
                    $log['type']
                ]);
                
                if ($stmtInsert->rowCount() > 0) {
                    $newLogsCount++;

                    $siswa = eabsen_find_active_student_by_pin((string)$log['uid'], (int)$year_id);

                    if ($siswa) {
                        eabsen_record_student_machine_checkin(
                            $siswa,
                            (string)$log['timestamp'],
                            (int)$year_id,
                            $waktu_terlambat_siswa,
                            $waktu_istirahat_siswa_mulai
                        );

                        if ($waTemplate && !empty($siswa['no_hp_ortu'])) {
                            $statusText = $log['state'] == 0 ? 'Hadir (Masuk)' : 'Pulang';
                            $msg = str_replace(
                                ['{nama}', '{status_absen}', '{waktu}'], 
                                [$siswa['nama'], $statusText, $log['timestamp']], 
                                $waTemplate
                            );
                            $pendingWa[] = ['phone' => $siswa['no_hp_ortu'], 'msg' => $msg];
                        }
                    }
                }
            }
            
            db()->prepare("UPDATE absen_mesin SET last_sync = NOW() WHERE id = ?")->execute([$mesin['id']]);
            db()->commit();
        }

        foreach ($pendingWa as $item) {
            triggerWAGateway($item['phone'], $item['msg']);
        }

        // Check if 10 teachers threshold reached for WA Group auto notification
        try {
            require_once __DIR__ . '/../../e-curriculum/api/wa_group_helper.php';
            checkAndSendWaGroupGuruAbsensiBatch();
        } catch (Exception $ex) {}
        
        $msg = "Sinkronisasi selesai. $newLogsCount log baru ditarik.";
        if ($admsCount > 0) {
            $msg .= " Perintah tarik ulang data telah dikirimkan ke $admsCount mesin ADMS (akan sync saat heartbeat berikutnya).";
        }
        if (count($mesinErrors) > 0) {
            $msg .= " Namun terdapat error: " . implode(", ", $mesinErrors);
        }

        json_response(200, true, $msg);
    } catch (Exception $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Terjadi kesalahan: ' . $e->getMessage());
    }
} else if ($action === 'logs') {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $pdo = db();

        $activeYear = get_active_academic_year();
        $activeYearId = (int)($activeYear['id'] ?? 0);

        $waktuIstirahat = get_setting('waktu_istirahat_siswa_mulai', '10:00:00') ?: '10:00:00';
        if (strlen($waktuIstirahat) === 5) $waktuIstirahat .= ':00';
        $waktuPulangMulai = get_setting('waktu_pulang_siswa_mulai', '') ?: (get_setting('waktu_pulang_siswa', '14:45:00') ?: '14:45:00');
        if (strlen($waktuPulangMulai) === 5) $waktuPulangMulai .= ':00';

        // Fetch raw machine logs on $tanggal
        $stmt = $pdo->prepare("
            SELECT l.*, m.nama_mesin
            FROM absen_logs l
            LEFT JOIN absen_mesin m ON l.mesin_id = m.id
            WHERE DATE(l.waktu_absen) = ?
            ORDER BY l.waktu_absen DESC
        ");
        $stmt->execute([$tanggal]);
        $rawLogs = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Map clean PIN -> user (guru/pegawai) and clean PIN -> active student
        $pinToUser = [];
        $stmtU = $pdo->query("
            SELECT TRIM(LEADING '0' FROM map.mesin_pin) AS clean_pin, u.nama_lengkap, COALESCE(NULLIF(TRIM(u.tupoksi),''), u.jabatan, 'Pegawai') AS role_info
            FROM absen_user_map map
            JOIN users u ON map.user_id = u.id
            WHERE u.status = 1
        ");
        while ($uRow = $stmtU->fetch(PDO::FETCH_ASSOC)) {
            $k = (string)$uRow['clean_pin'];
            if ($k !== '') $pinToUser[$k] = $uRow;
        }

        $pinToStudent = [];
        $sqlStu = "
            SELECT TRIM(LEADING '0' FROM nis) AS clean_pin, nama, kelas, academic_year_id
            FROM students
            WHERE status = 1
              AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
              AND nis IS NOT NULL AND TRIM(nis) <> ''
            ORDER BY " . ($activeYearId > 0 ? "(academic_year_id = {$activeYearId}) DESC, " : "") . "academic_year_id DESC, id DESC
        ";
        $stmtS = $pdo->query($sqlStu);
        while ($sRow = $stmtS->fetch(PDO::FETCH_ASSOC)) {
            $k = (string)$sRow['clean_pin'];
            if ($k !== '' && !isset($pinToStudent[$k])) {
                $pinToStudent[$k] = $sRow;
            }
        }

        // Partition daily logs by PIN so every row displays Jam Datang (pertama) & Jam Masuk/Pulang
        $dailyByPin = eabsen_partition_daily_logs($tanggal, $waktuIstirahat, $waktuPulangMulai);

        $rows = [];
        foreach ($rawLogs as $r) {
            $cleanPin = ltrim(trim((string)$r['mesin_pin']), '0');
            if (isset($pinToStudent[$cleanPin])) {
                $r['nama_pegawai'] = $pinToStudent[$cleanPin]['nama'];
                $r['info_peran'] = 'Siswa (' . ($pinToStudent[$cleanPin]['kelas'] ?: '-') . ')';
            } elseif (isset($pinToUser[$cleanPin])) {
                $r['nama_pegawai'] = $pinToUser[$cleanPin]['nama_lengkap'];
                $r['info_peran'] = $pinToUser[$cleanPin]['role_info'];
            } else {
                $r['nama_pegawai'] = '(Belum di-mapping)';
                $r['info_peran'] = '-';
            }

            $sum = $dailyByPin[$cleanPin] ?? null;
            $firstTap = ($sum && !empty($sum['first_tap'])) ? substr($sum['first_tap'], 0, 5) : substr((string)$r['waktu_absen'], 11, 5);
            $jamMasuk = ($sum && !empty($sum['jam_masuk'])) ? substr($sum['jam_masuk'], 0, 5) : $firstTap;
            $jamPulang = ($sum && !empty($sum['jam_pulang'])) ? substr($sum['jam_pulang'], 0, 5) : '-';

            $r['jam_datang'] = $firstTap;
            $r['jam_masuk'] = $jamMasuk;
            $r['jam_pulang'] = $jamPulang;
            $rows[] = $r;
        }

        json_response(200, true, 'Log dimuat.', $rows);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else {
    json_response(400, false, 'Action tidak valid.');
}
