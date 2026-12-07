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
        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktu_terlambat_siswa = substr($siswaCfg['waktu_terlambat'], 0, 5);
        $waktu_istirahat_siswa_mulai = $siswaCfg['waktu_istirahat_mulai'];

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
                $uidStr = trim((string)($log['uid'] ?? ''));
                $tsStr = trim((string)($log['timestamp'] ?? ''));
                if (ltrim($uidStr, '0') === '' || !eabsen_is_valid_timestamp($tsStr)) {
                    continue;
                }

                $stmtInsert->execute([
                    $mesin['id'],
                    $uidStr,
                    $tsStr,
                    $log['state'],
                    $log['type']
                ]);
                
                if ($stmtInsert->rowCount() > 0) {
                    $newLogsCount++;

                    $siswa = eabsen_find_active_student_by_pin($uidStr, (int)$year_id, (int)$mesin['id']);

                    if ($siswa) {
                        eabsen_record_student_machine_checkin(
                            $siswa,
                            $tsStr,
                            (int)$year_id,
                            $waktu_terlambat_siswa,
                            $waktu_istirahat_siswa_mulai,
                            (int)$mesin['id']
                        );

                        if ($waTemplate && !empty($siswa['no_hp_ortu'])) {
                            $statusText = $log['state'] == 0 ? 'Hadir (Masuk)' : 'Pulang';
                            $msg = str_replace(
                                ['{nama}', '{status_absen}', '{waktu}'], 
                                [$siswa['nama'], $statusText, $tsStr], 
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
            require_once __DIR__ . '/../../e-academic/api/wa_group_helper.php';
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

        $guruCfg = eabsen_get_guru_time_settings();
        $siswaCfg = eabsen_get_siswa_time_settings();
        $hasPeruntukan = eabsen_has_peruntukan_column();
        $peruntukanSel = $hasPeruntukan ? ", COALESCE(m.peruntukan, 'semua') AS mesin_peruntukan" : ", 'semua' AS mesin_peruntukan";

        // Fetch raw machine logs on $tanggal
        $stmt = $pdo->prepare("
            SELECT l.*, m.nama_mesin, COALESCE(m.status, 1) AS mesin_status{$peruntukanSel}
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
            SELECT TRIM(LEADING '0' FROM TRIM(map.mesin_pin)) AS clean_pin, u.nama_lengkap, COALESCE(NULLIF(TRIM(u.tupoksi),''), u.jabatan, 'Pegawai') AS role_info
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
            SELECT TRIM(LEADING '0' FROM TRIM(nis)) AS clean_pin, nama, kelas, academic_year_id
            FROM students
            WHERE status = 1
              AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
              AND nis IS NOT NULL AND TRIM(nis) <> ''" . ($activeYearId > 0 ? "
              AND academic_year_id = " . (int)$activeYearId : "") . "
            ORDER BY academic_year_id DESC, id DESC
        ";
        $stmtS = $pdo->query($sqlStu);
        while ($sRow = $stmtS->fetch(PDO::FETCH_ASSOC)) {
            $k = (string)$sRow['clean_pin'];
            if ($k !== '' && !isset($pinToStudent[$k])) {
                $pinToStudent[$k] = $sRow;
            }
        }

        // Partition daily logs separately for Guru and Siswa using their own time boundaries & machine roles
        $guruByPin = eabsen_partition_daily_logs($tanggal, $guruCfg['waktu_istirahat_mulai'], $guruCfg['waktu_pulang_mulai'], 'guru');
        $siswaByPin = eabsen_partition_daily_logs($tanggal, $siswaCfg['waktu_istirahat_mulai'], $siswaCfg['waktu_pulang_mulai'], 'siswa');

        $rows = [];
        foreach ($rawLogs as $r) {
            $cleanPin = eabsen_clean_pin((string)$r['mesin_pin']);
            $peruntukan = strtolower(trim((string)($r['mesin_peruntukan'] ?? 'semua')));
            if ($peruntukan === 'semua') {
                $peruntukan = eabsen_infer_peruntukan_from_name($r['nama_mesin'] ?? '');
            }
            $isGuruRow = false;

            if ($peruntukan === 'guru') {
                if (isset($pinToUser[$cleanPin])) {
                    $r['nama_pegawai'] = $pinToUser[$cleanPin]['nama_lengkap'];
                    $r['info_peran'] = $pinToUser[$cleanPin]['role_info'];
                    $isGuruRow = true;
                } else {
                    $r['nama_pegawai'] = '(Belum di-mapping)';
                    $r['info_peran'] = 'Mesin Guru';
                    $isGuruRow = true;
                }
            } elseif ($peruntukan === 'siswa') {
                if (isset($pinToStudent[$cleanPin])) {
                    $r['nama_pegawai'] = $pinToStudent[$cleanPin]['nama'];
                    $r['info_peran'] = 'Siswa (' . ($pinToStudent[$cleanPin]['kelas'] ?: '-') . ')';
                } else {
                    $r['nama_pegawai'] = '(NIS Siswa Tidak Ditemukan)';
                    $r['info_peran'] = 'Mesin Siswa';
                }
            } else {
                // Shared machine: prioritize explicitly mapped Guru/Pegawai in absen_user_map to prevent collisions
                if (isset($pinToUser[$cleanPin])) {
                    $r['nama_pegawai'] = $pinToUser[$cleanPin]['nama_lengkap'];
                    $r['info_peran'] = $pinToUser[$cleanPin]['role_info'];
                    $isGuruRow = true;
                } elseif (isset($pinToStudent[$cleanPin])) {
                    $r['nama_pegawai'] = $pinToStudent[$cleanPin]['nama'];
                    $r['info_peran'] = 'Siswa (' . ($pinToStudent[$cleanPin]['kelas'] ?: '-') . ')';
                } else {
                    $r['nama_pegawai'] = '(Belum di-mapping)';
                    $r['info_peran'] = '-';
                }
            }

            $sum = $isGuruRow ? ($guruByPin[$cleanPin] ?? null) : ($siswaByPin[$cleanPin] ?? null);
            $jamMasuk = ($sum && !empty($sum['jam_masuk'])) ? substr($sum['jam_masuk'], 0, 5) : '-';
            $jamPulang = ($sum && !empty($sum['jam_pulang'])) ? substr($sum['jam_pulang'], 0, 5) : '-';
            $tapTime = strlen((string)$r['waktu_absen']) >= 16 ? substr((string)$r['waktu_absen'], 11, 5) : '-';

            $r['tap_time'] = $tapTime;
            $r['jam_datang'] = $jamMasuk;
            $r['jam_masuk'] = $jamMasuk;
            $r['jam_pulang'] = $jamPulang;
            $r['jam_masuk_mesin'] = ($sum && !empty($sum['jam_masuk_mesin'])) ? (string)$sum['jam_masuk_mesin'] : '';
            $r['morning_tap_count'] = ($sum && !empty($sum['morning_tap_count'])) ? (int)$sum['morning_tap_count'] : 0;
            $r['tap_count'] = ($sum && !empty($sum['tap_count'])) ? (int)$sum['tap_count'] : 1;
            $rows[] = $r;
        }

        json_response(200, true, 'Log dimuat.', $rows);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else if ($action === 'delete_log') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    $input = get_input();
    $logId = isset($input['id']) ? (int)$input['id'] : 0;
    if ($logId <= 0) {
        json_response(400, false, 'ID log tidak valid.');
    }

    try {
        $pdo = db();
        $stmtGet = $pdo->prepare("SELECT id, mesin_id, mesin_pin, waktu_absen FROM absen_logs WHERE id = ? LIMIT 1");
        $stmtGet->execute([$logId]);
        $logRow = $stmtGet->fetch(PDO::FETCH_ASSOC);
        if (!$logRow) {
            json_response(404, false, 'Data log tidak ditemukan.');
        }

        $cleanPin = eabsen_clean_pin((string)$logRow['mesin_pin']);
        $tanggal = substr((string)$logRow['waktu_absen'], 0, 10);

        $pdo->beginTransaction();
        $pdo->prepare("DELETE FROM absen_logs WHERE id = ?")->execute([$logId]);

        if ($cleanPin !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
            // 1) Sinkronkan ulang acad_absensi siswa bila tidak ada lagi tap pagi valid di tanggal tersebut
            $siswaCfg = eabsen_get_siswa_time_settings();
            $remainingSiswa = eabsen_partition_daily_logs(
                $tanggal,
                $siswaCfg['waktu_istirahat_mulai'],
                $siswaCfg['waktu_pulang_mulai'],
                'siswa'
            );
            $hasRemainingStudentMorning = isset($remainingSiswa[$cleanPin]) && !empty($remainingSiswa[$cleanPin]['jam_masuk']);
            if (!$hasRemainingStudentMorning) {
                $stmtCleanStu = $pdo->prepare("
                    DELETE a
                    FROM acad_absensi a
                    JOIN students s ON a.student_id = s.id
                    WHERE a.tanggal = ?
                      AND a.jam_ke IN (0, 1)
                      AND TRIM(LEADING '0' FROM TRIM(s.nis)) COLLATE utf8mb4_unicode_ci = ?
                      AND (
                          a.sumber = 'mesin'
                          OR (a.jam_ke = 0 AND a.dicatat_oleh IS NULL)
                          OR a.keterangan LIKE 'Fingerprint:%'
                          OR a.keterangan LIKE '%via Fingerprint%'
                      )
                ");
                $stmtCleanStu->execute([$tanggal, $cleanPin]);
            }

            // 2) Sinkronkan ulang absen_rekap guru bila PIN dipetakan ke pegawai
            $guruCfg = eabsen_get_guru_time_settings();
            $remainingGuru = eabsen_partition_daily_logs(
                $tanggal,
                $guruCfg['waktu_istirahat_mulai'],
                $guruCfg['waktu_pulang_mulai'],
                'guru'
            );
            $stmtGuruMap = $pdo->prepare("SELECT user_id FROM absen_user_map WHERE TRIM(LEADING '0' FROM TRIM(mesin_pin)) = ?");
            $stmtGuruMap->execute([$cleanPin]);
            $guruIds = $stmtGuruMap->fetchAll(PDO::FETCH_COLUMN);
            foreach ($guruIds as $gid) {
                $gid = (int)$gid;
                if ($gid <= 0) continue;
                $remG = $remainingGuru[$cleanPin] ?? null;
                $remMasuk = ($remG && !empty($remG['jam_masuk'])) ? $remG['jam_masuk'] : null;
                $remPulang = ($remG && !empty($remG['jam_pulang'])) ? $remG['jam_pulang'] : null;
                if ($remMasuk === null && $remPulang === null) {
                    $pdo->prepare("DELETE FROM absen_rekap WHERE user_id = ? AND tanggal = ? AND status NOT IN ('Izin', 'Sakit')")
                        ->execute([$gid, $tanggal]);
                } else {
                    $batasShort = substr($guruCfg['waktu_terlambat'], 0, 5);
                    $newSt = ($remMasuk !== null && substr($remMasuk, 0, 5) > $batasShort) ? 'Terlambat' : 'Hadir';
                    $pdo->prepare("
                        UPDATE absen_rekap
                        SET jam_masuk = ?, jam_pulang = ?, status = IF(status IN ('Izin', 'Sakit'), status, ?)
                        WHERE user_id = ? AND tanggal = ?
                    ")->execute([$remMasuk, $remPulang, $newSt, $gid, $tanggal]);
                }
            }
        }

        $pdo->commit();
        json_response(200, true, 'Log absen berhasil dihapus dan data kehadiran disinkronkan ulang.');
    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else {
    json_response(400, false, 'Action tidak valid.');
}
