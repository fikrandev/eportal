<?php
/**
 * Cron Job: Pengingat Absen Web Push Otomatis (Portal Guru, Portal Siswa, Web E-Portal)
 * Jalankan via Task Scheduler / cPanel Cron setiap 5-15 menit:
 * Command: php /path/to/eportal/cron/push_absen_reminder.php
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only');
}

require_once __DIR__ . '/../api/config.php';
require_once __DIR__ . '/../api/webpush_helper.php';

echo "[" . date('Y-m-d H:i:s') . "] Memeriksa jadwal pengingat absen Web Push...\n";
try {
    $res = webpush_dispatch_attendance_reminders();
    echo json_encode($res, JSON_UNESCAPED_UNICODE) . "\n";
} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
}
echo "[" . date('Y-m-d H:i:s') . "] Selesai.\n";
