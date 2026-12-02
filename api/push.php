<?php
/**
 * Web Push Subscription & Dispatch API
 * Shared across Web E-Portal, Portal Guru, and Portal Siswa
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/webpush_helper.php';

$action = isset($_GET['action']) ? trim($_GET['action']) : '';

/**
 * Resolve optional user context from either E-Portal/Guru token OR Siswa token.
 */
function push_resolve_actor(): array {
    return webpush_resolve_actor();
}

switch ($action) {
    case 'config':
        handlePushConfig();
        break;
    case 'subscribe':
        handlePushSubscribe();
        break;
    case 'unsubscribe':
        handlePushUnsubscribe();
        break;
    case 'test_self':
        handlePushTestSelf();
        break;
    case 'stats':
        handlePushStats();
        break;
    case 'save_settings':
        handlePushSaveSettings();
        break;
    case 'broadcast_reminder':
        handlePushBroadcastReminder();
        break;
    case 'cron_tick':
        handlePushCronTick();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function handlePushConfig(): void {
    try {
        webpush_ensure_tables();
        $vapid = webpush_get_vapid_keys();

        // Opportunistic lightweight reminder check (shared 60s throttled helper)
        webpush_tick_opportunistic();

        $portal = isset($_GET['portal']) ? trim($_GET['portal']) : 'eportal';
        if (!in_array($portal, ['eportal', 'guru', 'siswa'], true)) $portal = 'eportal';
        $meta = webpush_portal_meta($portal);

        json_response(200, true, 'Konfigurasi Web Push', [
            'public_key' => $vapid['publicKey'],
            'enabled' => ((int)get_setting('push_absen_enabled', '1') === 1),
            'icon' => $meta['icon'],
            'badge' => $meta['badge'],
            'app_name' => $meta['title_prefix'],
            'jam_masuk' => substr((string)get_setting('push_absen_jam_masuk', '06:00') ?: '06:00', 0, 5),
            'jam_istirahat' => substr((string)get_setting('push_absen_jam_istirahat', '10:00') ?: '10:00', 0, 5),
            'jam_pulang' => substr((string)get_setting('push_absen_jam_pulang', '12:45') ?: '12:45', 0, 5),
            'jam_pulang_siswa' => substr((string)(get_setting('push_absen_jam_pulang_siswa', '') ?: (get_setting('waktu_pulang_siswa_mulai', '') ?: get_setting('waktu_pulang_siswa', '14:45'))), 0, 5)
        ]);
    } catch (Exception $e) {
        json_response(500, false, 'Gagal memuat konfigurasi push: ' . $e->getMessage());
    }
}

function handlePushSubscribe(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $portal = isset($input['portal']) ? trim($input['portal']) : 'eportal';
    if (!in_array($portal, ['eportal', 'guru', 'siswa'], true)) {
        $portal = 'eportal';
    }

    $sub = $input['subscription'] ?? $input;
    $endpoint = trim((string)($sub['endpoint'] ?? ''));
    $oldEndpoint = trim((string)($input['old_endpoint'] ?? ($sub['old_endpoint'] ?? '')));
    $keys = $sub['keys'] ?? [];
    $p256dh = trim((string)($keys['p256dh'] ?? ($input['p256dh'] ?? '')));
    $auth = trim((string)($keys['auth'] ?? ($input['auth'] ?? '')));
    $encoding = trim((string)($sub['contentEncoding'] ?? ($input['contentEncoding'] ?? 'aes128gcm')));

    $actor = push_resolve_actor();
    if ($actor['user_role'] === 'guest' && !empty($input['client_id'])) {
        $actor['subscriber_key'] = 'g_' . substr(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$input['client_id']), 0, 60);
    }

    try {
        $saved = webpush_save_subscription([
            'portal' => $portal,
            'user_id' => $actor['user_id'],
            'student_id' => $actor['student_id'],
            'subscriber_key' => $actor['subscriber_key'],
            'user_role' => $actor['user_role'],
            'endpoint' => $endpoint,
            'old_endpoint' => $oldEndpoint,
            'p256dh' => $p256dh,
            'auth_token' => $auth,
            'content_encoding' => $encoding
        ]);
        json_response(200, true, 'Perangkat terdaftar untuk notifikasi push.', $saved);
    } catch (Exception $e) {
        json_response(400, false, $e->getMessage());
    }
}

function handlePushUnsubscribe(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    webpush_ensure_tables();
    $input = get_input();
    $endpoint = trim((string)($input['endpoint'] ?? ''));
    if ($endpoint === '') {
        json_response(400, false, 'Endpoint wajib diisi.');
    }
    $hash = hash('sha256', $endpoint);
    $stmt = db()->prepare("DELETE FROM push_subscriptions WHERE endpoint_hash = ?");
    $stmt->execute([$hash]);
    json_response(200, true, 'Langganan notifikasi dihapus.');
}

function handlePushTestSelf(): void {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    webpush_ensure_tables();
    $input = get_input();
    $portal = isset($input['portal']) && in_array($input['portal'], ['eportal', 'guru', 'siswa'], true)
        ? $input['portal']
        : 'eportal';
    $endpoint = trim((string)($input['endpoint'] ?? ''));

    $actor = push_resolve_actor();
    $subs = [];

    if ($endpoint !== '') {
        $stmt = db()->prepare("SELECT * FROM push_subscriptions WHERE endpoint_hash = ? LIMIT 1");
        $stmt->execute([hash('sha256', $endpoint)]);
        $subs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    } elseif ($actor['user_id']) {
        $stmt = db()->prepare("SELECT * FROM push_subscriptions WHERE user_id = ? AND portal = ?");
        $stmt->execute([$actor['user_id'], $portal]);
        $subs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    } elseif ($actor['student_id']) {
        $stmt = db()->prepare("SELECT * FROM push_subscriptions WHERE student_id = ? AND portal = 'siswa'");
        $stmt->execute([$actor['student_id']]);
        $subs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    if (empty($subs)) {
        json_response(400, false, 'Perangkat ini belum terdaftar. Klik "Aktifkan Notifikasi" terlebih dahulu.');
    }

    $meta = webpush_portal_meta($portal);
    $payload = [
        'title' => 'Pengingat Absen (' . $meta['title_prefix'] . ')',
        'body' => 'Tes notifikasi background berhasil! Suara mengikuti nada default perangkat Anda dan tetap muncul walau aplikasi ditutup.',
        'icon' => $meta['icon'],
        'badge' => $meta['badge'],
        'tag' => 'test_push_' . $portal . '_' . time(),
        'renotify' => true,
        'silent' => false,
        'url' => $meta['url'],
        'portal' => $portal,
        'timestamp' => time() * 1000
    ];

    $res = webpush_send_batch($subs, $payload, 300);
    if ($res['sent'] > 0) {
        json_response(200, true, "Notifikasi tes berhasil dikirim ke {$res['sent']} perangkat!", $res);
    } else {
        $errDetail = !empty($res['errors']) ? ' (' . $res['errors'][0] . ')' : '';
        json_response(500, false, 'Gagal mengirim notifikasi ke layanan push browser' . $errDetail, $res);
    }
}

function handlePushStats(): void {
    portal_require_permission('settings_manage');
    webpush_ensure_tables();
    $pdo = db();

    $counts = ['eportal' => 0, 'guru' => 0, 'siswa' => 0, 'total' => 0];
    $stmt = $pdo->query("SELECT portal, COUNT(*) as total FROM push_subscriptions GROUP BY portal");
    while ($r = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $counts[$r['portal']] = (int)$r['total'];
        $counts['total'] += (int)$r['total'];
    }

    $logs = $pdo->query("SELECT * FROM push_dispatch_logs ORDER BY id DESC LIMIT 15")->fetchAll(PDO::FETCH_ASSOC);

    json_response(200, true, 'Statistik Push Notification', [
        'counts' => $counts,
        'logs' => $logs,
        'settings' => [
            'push_absen_enabled' => get_setting('push_absen_enabled', '1'),
            'push_absen_jam_masuk' => substr((string)get_setting('push_absen_jam_masuk', '06:00') ?: '06:00', 0, 5),
            'push_absen_jam_istirahat' => substr((string)get_setting('push_absen_jam_istirahat', '10:00') ?: '10:00', 0, 5),
            'push_absen_jam_pulang' => substr((string)get_setting('push_absen_jam_pulang', '12:45') ?: '12:45', 0, 5),
            'push_absen_jam_pulang_siswa' => substr((string)(get_setting('push_absen_jam_pulang_siswa', '') ?: (get_setting('waktu_pulang_siswa_mulai', '') ?: get_setting('waktu_pulang_siswa', '14:45'))), 0, 5)
        ]
    ]);
}

function handlePushSaveSettings(): void {
    portal_require_permission('settings_manage');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    $input = get_input();
    $enabled = !empty($input['push_absen_enabled']) && $input['push_absen_enabled'] !== '0' ? '1' : '0';
    $jamMasuk = substr(trim((string)($input['push_absen_jam_masuk'] ?? '06:00')), 0, 5);
    $jamIst = substr(trim((string)($input['push_absen_jam_istirahat'] ?? '10:00')), 0, 5);
    $jamPulang = substr(trim((string)($input['push_absen_jam_pulang'] ?? '12:45')), 0, 5);
    $jamPulangSiswa = substr(trim((string)($input['push_absen_jam_pulang_siswa'] ?? '14:45')), 0, 5);

    upsert_setting('push_absen_enabled', $enabled, 'text', 'Aktifkan notifikasi push pengingat absen otomatis');
    upsert_setting('push_absen_jam_masuk', $jamMasuk ?: '06:00', 'text', 'Jam mulai pengingat push absen masuk');
    upsert_setting('push_absen_jam_istirahat', $jamIst ?: '10:00', 'text', 'Jam mulai pengingat push absen istirahat');
    upsert_setting('push_absen_jam_pulang', $jamPulang ?: '12:45', 'text', 'Jam mulai pengingat push absen pulang guru');
    upsert_setting('push_absen_jam_pulang_siswa', $jamPulangSiswa ?: '14:45', 'text', 'Jam mulai pengingat push absen pulang siswa');

    json_response(200, true, 'Pengaturan pengingat push absen berhasil disimpan.');
}

function handlePushBroadcastReminder(): void {
    portal_require_permission('settings_manage');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    $input = get_input();
    $targetPortal = trim((string)($input['portal'] ?? 'all'));
    $sesi = trim((string)($input['sesi'] ?? 'masuk'));
    $customTitle = trim((string)($input['title'] ?? ''));
    $customBody = trim((string)($input['body'] ?? ''));

    $portals = ($targetPortal === 'all') ? ['guru', 'siswa', 'eportal'] : [$targetPortal];
    $batasTelat = substr((string)get_setting('waktu_terlambat_guru', '06:30'), 0, 5);

    $presets = [
        'masuk' => [
            'guru' => ['Pengingat Absen Masuk Guru', "Selamat pagi! Jangan lupa melakukan absen masuk hari ini sebelum pukul {$batasTelat} WIB."],
            'siswa' => ['Pengingat Presensi Masuk', 'Jangan lupa tap kartu / sidik jari presensi masuk di gerbang sekolah hari ini!'],
            'eportal' => ['Pengingat Absen Harian (E-Portal)', "Selamat pagi! Jangan lupa melakukan absensi masuk hari ini sebelum pukul {$batasTelat} WIB."]
        ],
        'istirahat' => [
            'guru' => ['Pengingat Absen Istirahat', 'Sudah memasuki jam istirahat, jangan lupa scan absen istirahat.'],
            'siswa' => ['Info Waktu Istirahat', 'Waktunya istirahat. Tetap tertib dan jaga kebersihan lingkungan sekolah.'],
            'eportal' => ['Pengingat Absen Istirahat (E-Portal)', 'Sudah memasuki jam istirahat, pastikan absensi tercatat dengan baik.']
        ],
        'pulang' => [
            'guru' => ['Pengingat Absen Pulang Guru', 'Waktunya pulang! Pastikan Anda sudah melakukan absen pulang sebelum meninggalkan sekolah.'],
            'siswa' => ['Pengingat Presensi Pulang', 'Waktunya pulang! Jangan lupa tap presensi pulang sebelum keluar gerbang sekolah.'],
            'eportal' => ['Pengingat Absen Pulang (E-Portal)', 'Waktunya pulang! Pastikan absensi pulang hari ini sudah tercatat di sistem.']
        ]
    ];

    $totalSent = 0;
    $totalFailed = 0;
    $totalPruned = 0;
    $perPortal = [];

    foreach ($portals as $p) {
        if (!in_array($p, ['eportal', 'guru', 'siswa'], true)) continue;
        $def = $presets[$sesi][$p] ?? ['Pengingat Absen', 'Jangan lupa melakukan absensi hari ini.'];
        $title = $customTitle !== '' ? $customTitle : $def[0];
        $body = $customBody !== '' ? $customBody : $def[1];

        // Manual broadcast sends immediately without skipping checked-in users so admin can verify all subscribed devices
        $r = webpush_send_attendance_reminder_for_portal($p, 'manual_' . $sesi . '_' . time(), $title, $body, date('Y-m-d'), false);
        $totalSent += $r['sent'];
        $totalFailed += $r['failed'];
        $totalPruned += $r['pruned'];
        $perPortal[$p] = $r;
    }

    if ($totalSent === 0 && $totalFailed === 0) {
        json_response(200, true, 'Belum ada perangkat yang mengaktifkan izin notifikasi pada target tersebut.', [
            'sent' => 0, 'failed' => 0, 'pruned' => 0, 'detail' => $perPortal
        ]);
    }

    json_response(200, true, "Pengingat absen terkirim ke {$totalSent} perangkat" . ($totalFailed > 0 ? " ({$totalFailed} gagal, {$totalPruned} expired dihapus)." : '.'), [
        'sent' => $totalSent,
        'failed' => $totalFailed,
        'pruned' => $totalPruned,
        'detail' => $perPortal
    ]);
}

function handlePushCronTick(): void {
    $cronToken = isset($_GET['cron_token']) ? $_GET['cron_token'] : '';
    if ($cronToken !== 'eportal_auto_sync_secret') {
        json_response(403, false, 'Token cron tidak valid.');
    }
    $res = webpush_dispatch_attendance_reminders();
    json_response(200, true, 'Cron tick push absen selesai.', $res);
}
