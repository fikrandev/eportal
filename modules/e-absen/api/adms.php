<?php
/**
 * ADMS Receiver API untuk ZKTeco Cloud Server
 * Diletakkan di /modules/e-absen/api/adms.php, di-route via .htaccess dari /iclock/cdata dan /iclock/getrequest
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/wa_gateway_client.php';
require_once __DIR__ . '/../../../api/webpush_helper.php';
require_once __DIR__ . '/absen_helper.php';

function adms_tick_background_push(): void {
    // Cek dan kirim siaran rekap absen WA Group Guru (Pagi / Pulang) pada setiap heartbeat & push ADMS
    try {
        require_once __DIR__ . '/../../e-academic/api/wa_group_helper.php';
        checkAndSendWaGroupGuruAbsensiBatch();
    } catch (Exception $ex) {}

    webpush_tick_opportunistic();
}

/**
 * Balas cepat ke mesin ZKTeco terlebih dahulu agar mesin tidak timeout saat WA Gateway sedang mengirim broadcast grup.
 */
function adms_reply_and_tick(string $replyBody = "OK"): void {
    if (function_exists('ignore_user_abort')) {
        @ignore_user_abort(true);
    }
    header('Connection: close');
    header('Content-Length: ' . strlen($replyBody));
    echo $replyBody;
    if (function_exists('fastcgi_finish_request')) {
        @fastcgi_finish_request();
    } else {
        while (ob_get_level() > 0) {
            @ob_end_flush();
        }
        @flush();
    }
    adms_tick_background_push();
    exit;
}

// Bounded debug log (auto-rotates at 1MB so disk never fills up)
$RAW_BODY = file_get_contents("php://input");
$debugLog = __DIR__ . '/adms_debug.log';
if (file_exists($debugLog) && @filesize($debugLog) > 1024 * 1024) {
    @file_put_contents($debugLog, '');
}
$logEntry = date('Y-m-d H:i:s') . " | " . ($_SERVER['REQUEST_METHOD'] ?? '') . " | " . ($_SERVER['REQUEST_URI'] ?? '') . " | GET: " . json_encode($_GET) . " | BODY: " . substr((string)$RAW_BODY, 0, 500) . "\n";
@file_put_contents($debugLog, $logEntry, FILE_APPEND);

// Detect route — support both .htaccess rewrite and direct folder access
$requestUri = $_SERVER['REQUEST_URI'];
$scriptName = isset($_SERVER['SCRIPT_NAME']) ? $_SERVER['SCRIPT_NAME'] : '';
$isCdata = (strpos($requestUri, '/iclock/cdata') !== false) || (strpos($scriptName, '/iclock/cdata') !== false);
$isGetrequest = (strpos($requestUri, '/iclock/getrequest') !== false) || (strpos($scriptName, '/iclock/getrequest') !== false);

// Fallback: jika tidak terdeteksi sama sekali, cek dari SCRIPT_FILENAME (direct include)
if (!$isCdata && !$isGetrequest) {
    $scriptFile = isset($_SERVER['SCRIPT_FILENAME']) ? $_SERVER['SCRIPT_FILENAME'] : '';
    if (strpos($scriptFile, 'iclock') !== false) {
        if (strpos($scriptFile, 'cdata') !== false) $isCdata = true;
        if (strpos($scriptFile, 'getrequest') !== false) $isGetrequest = true;
    }
}

// 1. GET /iclock/cdata - Initialization (Handshake)
// Query params: SN=...&options=all&pushver=...
if ($_SERVER['REQUEST_METHOD'] === 'GET' && $isCdata) {
    header("Content-Type: text/plain");
    
    // Extract SN (case-insensitive)
    $handshakeSn = '';
    foreach ($_GET as $key => $val) {
        if (strtolower($key) === 'sn') { $handshakeSn = trim($val); break; }
    }
    
    // Auto-register: jika SN belum ada di database, otomatis daftarkan
    if ($handshakeSn) {
        try {
            $stmtCheck = db()->prepare("SELECT id FROM absen_mesin WHERE sn = ?");
            $stmtCheck->execute([$handshakeSn]);
            if (!$stmtCheck->fetch()) {
                // Belum terdaftar, auto-register
                $stmtIns = db()->prepare("INSERT INTO absen_mesin (nama_mesin, ip_address, port, sn, com_key, status, last_sync) VALUES (?, '', 4370, ?, '0', 1, NOW())");
                $stmtIns->execute(['Mesin ' . $handshakeSn, $handshakeSn]);
                file_put_contents($debugLog, date('Y-m-d H:i:s') . " | AUTO-REGISTER | New machine SN=$handshakeSn\n", FILE_APPEND);
            } else {
                // Sudah terdaftar, update last_sync
                db()->prepare("UPDATE absen_mesin SET last_sync = NOW() WHERE sn = ?")->execute([$handshakeSn]);
            }
        } catch (Exception $e) {
            file_put_contents($debugLog, date('Y-m-d H:i:s') . " | AUTO-REGISTER ERROR | " . $e->getMessage() . "\n", FILE_APPEND);
        }
    }
    
    echo "GET OPTION FROM: " . ($handshakeSn ?: 'UNKNOWN') . "\n";
    echo "Stamp=0\n";
    echo "OpStamp=0\n";
    echo "ErrorDelay=60\n";
    echo "Delay=30\n";
    echo "TransTimes=00:00;14:00\n";
    echo "TransInterval=1\n";
    echo "TransFlag=1111000000\n";
    echo "Realtime=1\n";
    echo "Encrypt=0\n";
    exit;
}

// 2. GET /iclock/getrequest - Get command from Server
// Query params: SN=...
if ($_SERVER['REQUEST_METHOD'] === 'GET' && $isGetrequest) {
    header("Content-Type: text/plain");
    
    // Cek SN mesin (case-insensitive)
    $grSn = '';
    foreach ($_GET as $key => $val) {
        if (strtolower($key) === 'sn') { $grSn = trim($val); break; }
    }
    
    $sendCommand = null;
    if ($grSn) {
        try {
            $stmtMesin = db()->prepare("SELECT id, force_sync FROM absen_mesin WHERE sn = ?");
            $stmtMesin->execute([$grSn]);
            $mesinRow = $stmtMesin->fetch();
            
            if (!$mesinRow) {
                // Auto-register mesin baru (force_sync = 0 agar tidak looping)
                $stmtIns = db()->prepare("INSERT INTO absen_mesin (nama_mesin, ip_address, port, sn, com_key, status, last_sync, force_sync) VALUES (?, '', 4370, ?, '0', 1, NOW(), 0)");
                $stmtIns->execute(['Mesin ' . $grSn, $grSn]);
                file_put_contents($debugLog, date('Y-m-d H:i:s') . " | AUTO-REGISTER (getrequest) | New machine SN=$grSn\n", FILE_APPEND);
            } else {
                // Update last_sync
                db()->prepare("UPDATE absen_mesin SET last_sync = NOW() WHERE id = ?")->execute([$mesinRow['id']]);
                
                // Cek apakah ada permintaan force_sync manual dari web
                if (!empty($mesinRow['force_sync']) && (int)$mesinRow['force_sync'] === 1) {
                    $sendCommand = "C:1:DATA UPDATE ATTLOG\n";
                    // PENTING: Langsung reset force_sync = 0 agar tidak memicu loop log storm ke mesin
                    db()->prepare("UPDATE absen_mesin SET force_sync = 0 WHERE id = ?")->execute([$mesinRow['id']]);
                    file_put_contents($debugLog, date('Y-m-d H:i:s') . " | COMMAND SENT & RESET | DATA UPDATE ATTLOG to SN=$grSn\n", FILE_APPEND);
                }
            }
        } catch (Exception $e) {
            file_put_contents($debugLog, date('Y-m-d H:i:s') . " | GETREQUEST ERROR | " . $e->getMessage() . "\n", FILE_APPEND);
        }
    }
    
    adms_reply_and_tick($sendCommand ?: "OK");
}

// 3. POST /iclock/cdata - Push Data
// Query params: SN=...&table=ATTLOG / OPERLOG
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isCdata) {
    header("Content-Type: text/plain");
    
    // Case-insensitive SN query parameter
    $sn = '';
    foreach ($_GET as $key => $val) {
        if (strtolower($key) === 'sn') {
            $sn = trim($val);
            break;
        }
    }
    
    // Case-insensitive table query parameter
    $table = '';
    foreach ($_GET as $key => $val) {
        if (strtolower($key) === 'table') {
            $table = strtoupper(trim($val));
            break;
        }
    }
    
    $body = $RAW_BODY;
    
    if (empty($sn)) {
        echo "OK"; // Ignore if no SN
        exit;
    }
    
    // Update last_sync for this machine based on SN (auto-register if unknown)
    $mesin = null;
    try {
        $stmtMesin = db()->prepare("SELECT id, status FROM absen_mesin WHERE sn = ?");
        $stmtMesin->execute([$sn]);
        $mesin = $stmtMesin->fetch();
        
        if ($mesin) {
            db()->prepare("UPDATE absen_mesin SET last_sync = NOW() WHERE id = ?")->execute([$mesin['id']]);
        } else {
            // Auto-register mesin baru
            $stmtIns = db()->prepare("INSERT INTO absen_mesin (nama_mesin, ip_address, port, sn, com_key, status, last_sync) VALUES (?, '', 4370, ?, '0', 1, NOW())");
            $stmtIns->execute(['Mesin ' . $sn, $sn]);
            $newId = db()->lastInsertId();
            $mesin = ['id' => $newId, 'status' => 1];
            file_put_contents($debugLog, date('Y-m-d H:i:s') . " | AUTO-REGISTER (POST) | New machine SN=$sn, ID=$newId\n", FILE_APPEND);
        }
    } catch (PDOException $e) {
        // Ignore DB error, proceed to parse
    }
    
    if ($table === 'ATTLOG') {
        // Format body (Tab Separated):
        // PIN  Timestamp   State   Verify_Type WorkCode
        // 1    2023-10-10 08:00:00 0   1   0
        
        $lines = explode("\n", $body);
        $insertedCount = 0;
        $parseErrors = 0;
        $validLineCount = 0;
        $latestTapEpoch = null;
        $lastMesinId = $mesin ? (int)$mesin['id'] : 0;
        
        $waTemplateStmt = db()->query("SELECT setting_value FROM settings WHERE setting_key = 'wa_message_template'");
        $waTemplate = $waTemplateStmt->fetchColumn();
        
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;
        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktu_terlambat_siswa = substr($siswaCfg['waktu_terlambat'], 0, 5);
        $waktu_istirahat_siswa_mulai = $siswaCfg['waktu_istirahat_mulai'];
        
        foreach ($lines as $line) {
            $line = trim($line);
            if (empty($line)) continue;
            
            // Support multiple separators: TAB, multiple spaces, or mixed
            $cols = preg_split('/\t+/', $line);
            if (count($cols) < 4) {
                // Fallback: coba split dengan spasi (beberapa mesin pakai spasi)
                $cols = preg_split('/\s+/', $line, 6);
                // Jika split spasi menghasilkan timestamp terpisah (tanggal dan jam), gabungkan kembali
                if (count($cols) >= 5 && preg_match('/^\d{4}-\d{2}-\d{2}$/', $cols[1]) && preg_match('/^\d{2}:\d{2}:\d{2}$/', $cols[2])) {
                    // Format: PIN YYYY-MM-DD HH:MM:SS State VerifyType
                    $cols = [$cols[0], $cols[1] . ' ' . $cols[2], $cols[3], $cols[4], isset($cols[5]) ? $cols[5] : '0'];
                }
            }
            
            if (count($cols) >= 4) {
                $pin = trim($cols[0]);
                $timestamp = trim($cols[1]);
                $state = (int)trim($cols[2]);
                $verifyType = (int)trim($cols[3]);
                $mesinId = $mesin ? (int)$mesin['id'] : 0;

                // Tolak baris PIN kosong/0 atau timestamp rusak (mis. 0000-00-00 / 00:00:00)
                if (ltrim($pin, '0') === '' || !eabsen_is_valid_timestamp($timestamp)) {
                    $parseErrors++;
                    continue;
                }

                $validLineCount++;
                $tapEpoch = strtotime($timestamp);
                $nowEpoch = time();
                if ($tapEpoch !== false && ($latestTapEpoch === null || $tapEpoch > $latestTapEpoch)) {
                    $latestTapEpoch = $tapEpoch;
                }
                // Jika jam fisik mesin lebih cepat dari WIB server (> 2 menit s/d 2 jam ke depan),
                // tap tidak mungkin terjadi di masa depan — selaraskan ke waktu WIB server agar jam datang akurat.
                if ($tapEpoch !== false && $tapEpoch > ($nowEpoch + 120) && $tapEpoch <= ($nowEpoch + 7200)) {
                    $timestamp = date('Y-m-d H:i:s', $nowEpoch);
                }
                
                try {
                    $stmtInsert = db()->prepare("
                        INSERT IGNORE INTO absen_logs (mesin_id, mesin_pin, waktu_absen, status_absen, verify_type)
                        VALUES (?, ?, ?, ?, ?)
                    ");
                    $stmtInsert->execute([$mesinId, $pin, $timestamp, $state, $verifyType]);
                    $isNewLog = ($stmtInsert->rowCount() > 0);
                    if ($isNewLog) $insertedCount++;
                    
                    // Look up active student by NIS (respecting machine peruntukan & excluding mapped teacher PINs)
                    $siswa = eabsen_find_active_student_by_pin($pin, (int)$year_id, $mesinId);

                    if ($siswa) {
                        // 1. Automatically register student attendance in acad_absensi (jam_ke = 0, sumber = 'mesin')
                        try {
                            eabsen_record_student_machine_checkin($siswa, $timestamp, (int)$year_id, $waktu_terlambat_siswa, $waktu_istirahat_siswa_mulai, $mesinId);
                        } catch (Exception $ex) {
                            // Don't let class attendance insertion fail the rest of the flow
                        }

                        // 2. Trigger WA Gateway for parents if new log & parents phone number is set
                        if ($isNewLog && $waTemplate && !empty($siswa['no_hp_ortu'])) {
                            $statusText = $state == 0 ? 'Hadir (Masuk)' : 'Pulang';
                            $msg = str_replace(
                                ['{nama}', '{status_absen}', '{waktu}'], 
                                [$siswa['nama'], $statusText, $timestamp], 
                                $waTemplate
                            );
                            triggerWAGateway($siswa['no_hp_ortu'], $msg);
                        }
                    }
                } catch (PDOException $e) {
                    // Skip errors per row
                }
            }
        }

        // Deteksi selisih jam mesin (clock drift) pada push realtime (1-5 baris, dalam rentang +/- 2 jam server WIB)
        if ($lastMesinId > 0 && $insertedCount > 0 && $validLineCount >= 1 && $validLineCount <= 5 && $latestTapEpoch !== null) {
            $driftSec = $latestTapEpoch - time();
            if (abs($driftSec) <= 7200) {
                try {
                    $hasDriftCol = !empty(db()->query("SHOW COLUMNS FROM absen_mesin LIKE 'clock_drift_sec'")->fetchAll());
                    if ($hasDriftCol) {
                        db()->prepare("UPDATE absen_mesin SET clock_drift_sec = ?, clock_checked_at = NOW() WHERE id = ?")
                            ->execute([$driftSec, $lastMesinId]);
                    }
                } catch (Exception $ex) {}
            }
        }
    }

    // Balas OK dulu ke mesin agar mesin tidak timeout, lalu cek WA Group broadcast & Web Push
    adms_reply_and_tick("OK");
}

// Fallback
echo "OK";
