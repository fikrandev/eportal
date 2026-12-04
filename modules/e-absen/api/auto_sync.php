<?php
/**
 * E-Absen Auto Sync API (Daemon/Cron)
 * Menarik data dari semua mesin fingerprint secara otomatis di background
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/wa_gateway_client.php';
require_once __DIR__ . '/../../../api/ZKLibrary.php';
require_once __DIR__ . '/absen_helper.php';

// Verifikasi akses khusus robot/cron (bukan untuk user biasa)
$cronToken = isset($_GET['cron_token']) ? $_GET['cron_token'] : '';
if ($cronToken !== 'eportal_auto_sync_secret') {
    json_response(403, false, 'Akses ditolak. Token tidak valid.');
}

if (function_exists('ignore_user_abort')) {
    @ignore_user_abort(true);
}
if (function_exists('set_time_limit')) {
    @set_time_limit(120);
}

try {
    // 1. CRON JOB: Check WA Group Guru Absensi Batch + Web Push Attendance Reminders
    $waTriggered = false;
    try {
        require_once __DIR__ . '/../../e-academic/api/wa_group_helper.php';
        $waTriggered = (bool) checkAndSendWaGroupGuruAbsensiBatch();
    } catch (Exception $ex) {}
    try {
        require_once __DIR__ . '/../../../api/webpush_helper.php';
        webpush_dispatch_attendance_reminders();
    } catch (Exception $ex) {}

    // 2. FINGERPRINT SYNC: Tarik log absen
    $stmt = db()->query("SELECT * FROM absen_mesin WHERE status = 1");
    $mesins = $stmt->fetchAll();
    
    if (!$mesins || count($mesins) === 0) {
        json_response(200, true, 'Cron WA berhasil dicek (tidak ada mesin TCP aktif untuk sinkronisasi fingerprint).', [
            'wa_triggered' => $waTriggered
        ]);
    }

    $waTemplate = get_setting('wa_message_template', '');

    $active_year = get_active_academic_year();
    $year_id = $active_year['id'] ?? 0;
    $siswaCfg = eabsen_get_siswa_time_settings();
    $waktu_terlambat_siswa = substr($siswaCfg['waktu_terlambat'], 0, 5);
    $waktu_istirahat_siswa_mulai = $siswaCfg['waktu_istirahat_mulai'];

    $newLogsCount = 0;
    $pendingWa = [];
    
    foreach ($mesins as $mesin) {
        if (empty($mesin['ip_address']) || trim($mesin['ip_address']) === '') continue;
        $zk = new ZKLibrary($mesin['ip_address'], $mesin['port']);
        $connected = $zk->connect();
        
        if (!$connected) continue;
        
        $attendance = $zk->getAttendance();
        $zk->disconnect();
        
        if ($attendance === false) continue;
        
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
            $isNew = ($stmtInsert->rowCount() > 0);
            if (!$isNew) continue;
            $newLogsCount++;
            
            // Cek apakah ini milik siswa (PIN = NIS, hormati peruntukan mesin & cegah bentrok PIN guru)
            $siswa = eabsen_find_active_student_by_pin($uidStr, (int)$year_id, (int)$mesin['id']);

            if ($siswa) {
                try {
                    eabsen_record_student_machine_checkin($siswa, $tsStr, (int)$year_id, $waktu_terlambat_siswa, $waktu_istirahat_siswa_mulai, (int)$mesin['id']);
                } catch (Exception $ex) {}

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
        
        db()->prepare("UPDATE absen_mesin SET last_sync = NOW() WHERE id = ?")->execute([$mesin['id']]);
        db()->commit();
    }

    foreach ($pendingWa as $item) {
        triggerWAGateway($item['phone'], $item['msg']);
    }
    
    json_response(200, true, "Auto-Sync selesai. $newLogsCount log baru.");
} catch (Exception $e) {
    if (db()->inTransaction()) db()->rollBack();
    json_response(500, false, 'Kesalahan Auto-Sync: ' . $e->getMessage());
}
