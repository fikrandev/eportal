<?php
/**
 * Cron Job: Tarik Data Absensi Otomatis
 * Jalankan file ini menggunakan Windows Task Scheduler (e.g., setiap 15 menit)
 * Command: e:\xampp\php\php.exe e:\xampp\htdocs\eportal\cron\tarik_absen.php
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

require_once __DIR__ . '/../api/config.php';
require_once __DIR__ . '/../api/ZKLibrary.php';
require_once __DIR__ . '/../modules/e-absen/api/absen_helper.php';

echo "[".date('Y-m-d H:i:s')."] Memulai penarikan data otomatis...\n";

try {
    $activeYear = get_active_academic_year();
    $activeYearId = (int)($activeYear['id'] ?? 0);
    $siswaCfg = eabsen_get_siswa_time_settings();
    $waktuTerlambatSiswa = substr($siswaCfg['waktu_terlambat'], 0, 5);
    $waktuIstirahatSiswa = $siswaCfg['waktu_istirahat_mulai'];

    // Ambil mesin aktif yang memiliki IP Address (mesin ADMS push tidak perlu ditarik via UDP/TCP)
    $stmt = db()->query("SELECT * FROM absen_mesin WHERE status = 1 AND ip_address IS NOT NULL AND TRIM(ip_address) <> ''");
    $mesins = $stmt->fetchAll();
    
    if (empty($mesins)) {
        echo "Tidak ada mesin fingerprint IP yang aktif (melewati penarikan data).\n";
    } else {
        $stmtInsert = db()->prepare("
            INSERT IGNORE INTO absen_logs (mesin_id, mesin_pin, waktu_absen, status_absen, verify_type)
            VALUES (?, ?, ?, ?, ?)
        ");
        
        foreach ($mesins as $mesin) {
            echo "Menghubungkan ke mesin: {$mesin['nama_mesin']} ({$mesin['ip_address']}:{$mesin['port']})...\n";
            
            $zk = new ZKLibrary($mesin['ip_address'], $mesin['port']);
            $connected = $zk->connect();
            
            if ($connected) {
                $attendance = $zk->getAttendance();
                $zk->disconnect();
                
                if ($attendance && is_array($attendance)) {
                    $newLogsCount = 0;
                    $skippedInvalid = 0;
                    $mesinId = (int)$mesin['id'];
                    db()->beginTransaction();
                    
                    foreach ($attendance as $log) {
                        $uid = trim((string)($log['uid'] ?? ''));
                        $ts = trim((string)($log['timestamp'] ?? ''));
                        if (ltrim($uid, '0') === '' || !eabsen_is_valid_timestamp($ts)) {
                            $skippedInvalid++;
                            continue;
                        }

                        $stmtInsert->execute([
                            $mesinId,
                            $uid,
                            $ts,
                            (int)($log['state'] ?? 0),
                            (int)($log['type'] ?? 1)
                        ]);
                        
                        if ($stmtInsert->rowCount() > 0) {
                            $newLogsCount++;
                        }

                        $siswa = eabsen_find_active_student_by_pin($uid, $activeYearId, $mesinId);
                        if ($siswa) {
                            try {
                                eabsen_record_student_machine_checkin($siswa, $ts, $activeYearId, $waktuTerlambatSiswa, $waktuIstirahatSiswa, $mesinId);
                            } catch (Exception $ex) {}
                        }
                    }
                    
                    db()->prepare("UPDATE absen_mesin SET last_sync = NOW() WHERE id = ?")->execute([$mesinId]);
                    db()->commit();
                    
                    echo "-> Selesai! $newLogsCount data baru berhasil ditarik" . ($skippedInvalid > 0 ? " ($skippedInvalid log rusak diabaikan)" : "") . ".\n";
                } else {
                    echo "-> Tidak ada data baru atau memori log kosong.\n";
                }
            } else {
                echo "-> Gagal terhubung ke mesin (Offline / Jaringan Terputus).\n";
            }
        }
    }

    // Check WA Group Guru batch & evening notification
    try {
        require_once __DIR__ . '/../modules/e-academic/api/wa_group_helper.php';
        checkAndSendWaGroupGuruAbsensiBatch();
    } catch (Exception $ex) {}

    // Dispatch automatic Web Push attendance reminders across Guru, Siswa, and Web E-Portal
    try {
        require_once __DIR__ . '/../api/webpush_helper.php';
        webpush_dispatch_attendance_reminders();
    } catch (Exception $ex) {}
} catch (Exception $e) {
    if (db()->inTransaction()) db()->rollBack();
    echo "ERROR: " . $e->getMessage() . "\n";
}

echo "[".date('Y-m-d H:i:s')."] Cron job selesai.\n";
