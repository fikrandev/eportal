<?php
/**
 * Admin Notification Center & Multi-Portal Inbox API
 * Supports Popup Modal & Background Web Push delivery targeting Guru (all/tupoksi/individual) & Siswa (all/kelas/individual).
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/webpush_helper.php';

$action = isset($_GET['action']) ? trim($_GET['action']) : '';

function notif_ensure_tables(): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;

    $pdo = db();
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `notification_campaigns` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `title` VARCHAR(200) NOT NULL,
            `message` TEXT NOT NULL,
            `link_url` VARCHAR(500) NULL DEFAULT NULL,
            `link_label` VARCHAR(80) NULL DEFAULT NULL,
            `send_modal` TINYINT(1) NOT NULL DEFAULT 1,
            `send_push` TINYINT(1) NOT NULL DEFAULT 0,
            `target_group` ENUM('all','guru','siswa','user') NOT NULL DEFAULT 'all',
            `target_mode` ENUM('all','tupoksi','kelas','individual') NOT NULL DEFAULT 'all',
            `target_summary` VARCHAR(255) NULL DEFAULT NULL,
            `source_module` VARCHAR(40) NULL DEFAULT NULL,
            `total_targets` INT UNSIGNED NOT NULL DEFAULT 0,
            `push_sent` INT UNSIGNED NOT NULL DEFAULT 0,
            `push_failed` INT UNSIGNED NOT NULL DEFAULT 0,
            `is_active` TINYINT(1) NOT NULL DEFAULT 1,
            `created_by` INT UNSIGNED NULL DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_created_at` (`created_at`),
            KEY `idx_active` (`is_active`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `notification_recipients` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `campaign_id` BIGINT UNSIGNED NOT NULL,
            `recipient_type` ENUM('guru','siswa','user') NOT NULL,
            `user_id` INT UNSIGNED NULL DEFAULT NULL,
            `student_id` INT UNSIGNED NULL DEFAULT NULL,
            `is_read` TINYINT(1) NOT NULL DEFAULT 0,
            `read_at` DATETIME NULL DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            KEY `idx_campaign` (`campaign_id`),
            KEY `idx_guru_unread` (`recipient_type`, `user_id`, `is_read`, `campaign_id`),
            KEY `idx_siswa_unread` (`recipient_type`, `student_id`, `is_read`, `campaign_id`),
            CONSTRAINT `fk_notif_rec_campaign` FOREIGN KEY (`campaign_id`) REFERENCES `notification_campaigns`(`id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    try {
        $hasSource = $pdo->query("SHOW COLUMNS FROM `notification_campaigns` LIKE 'source_module'")->fetchAll();
        if (empty($hasSource)) {
            $pdo->exec("ALTER TABLE `notification_campaigns` ADD COLUMN `source_module` VARCHAR(40) NULL DEFAULT NULL AFTER `target_summary`");
        }
        $colRec = $pdo->query("SHOW COLUMNS FROM `notification_recipients` LIKE 'recipient_type'")->fetch(PDO::FETCH_ASSOC);
        if ($colRec && strpos((string)($colRec['Type'] ?? ''), "'user'") === false) {
            $pdo->exec("ALTER TABLE `notification_recipients` MODIFY COLUMN `recipient_type` ENUM('guru','siswa','user') NOT NULL");
        }
        $colGrp = $pdo->query("SHOW COLUMNS FROM `notification_campaigns` LIKE 'target_group'")->fetch(PDO::FETCH_ASSOC);
        if ($colGrp && strpos((string)($colGrp['Type'] ?? ''), "'user'") === false) {
            $pdo->exec("ALTER TABLE `notification_campaigns` MODIFY COLUMN `target_group` ENUM('all','guru','siswa','user') NOT NULL DEFAULT 'all'");
        }
    } catch (Exception $e) {}
}

function notif_sanitize_link(string $raw): string {
    $link = trim($raw);
    if ($link === '') return '';
    if (preg_match('/^(javascript|data|vbscript):/i', $link)) {
        throw new Exception('Skema link tidak diizinkan. Gunakan link http://, https://, atau path portal (misal /guru/).');
    }
    return substr($link, 0, 500);
}

/**
 * Fetch active gurus & active students (in active academic year) cleanly.
 */
function notif_fetch_directory(): array {
    $pdo = db();
    $gurus = $pdo->query("
        SELECT id, nama_lengkap, COALESCE(NULLIF(TRIM(kode_guru), ''), username) AS kode_guru,
               COALESCE(NULLIF(TRIM(tupoksi), ''), 'Lainnya') AS tupoksi
        FROM users
        WHERE role = 'guru' AND status = 1
        ORDER BY nama_lengkap ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $activeYear = get_active_academic_year();
    $activeYearId = (int)($activeYear['id'] ?? 0);
    $sqlS = "
        SELECT id, nis, nama, COALESCE(NULLIF(TRIM(kelas), ''), 'Tanpa Kelas') AS kelas
        FROM students
        WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
    ";
    $params = [];
    if ($activeYearId > 0) {
        $sqlS .= " AND academic_year_id = ?";
        $params[] = $activeYearId;
    }
    $sqlS .= " ORDER BY kelas ASC, nama ASC";
    $stmtS = $pdo->prepare($sqlS);
    $stmtS->execute($params);
    $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);

    return [
        'gurus' => $gurus,
        'students' => $students,
        'active_year' => $activeYear
    ];
}

/**
 * Resolve exact guru user IDs & student IDs for the requested target filters.
 */
function notif_resolve_targets(string $targetGroup, string $targetMode, array $targetValues): array {
    $dir = notif_fetch_directory();
    $guruIds = [];
    $studentIds = [];
    $summary = '';

    if ($targetGroup === 'all') {
        $guruIds = array_map(static function ($g) { return (int)$g['id']; }, $dir['gurus']);
        $studentIds = array_map(static function ($s) { return (int)$s['id']; }, $dir['students']);
        $summary = 'Semua Guru & Siswa (' . count($guruIds) . ' PTK, ' . count($studentIds) . ' Siswa)';
    } elseif ($targetGroup === 'guru') {
        if ($targetMode === 'all') {
            $guruIds = array_map(static function ($g) { return (int)$g['id']; }, $dir['gurus']);
            $summary = 'Semua Guru / PTK (' . count($guruIds) . ' orang)';
        } elseif ($targetMode === 'tupoksi') {
            $wanted = array_values(array_unique(array_filter(array_map('trim', array_map('strval', $targetValues)), static function ($v) {
                return $v !== '';
            })));
            $wantedSet = array_flip($wanted);
            foreach ($dir['gurus'] as $g) {
                if (isset($wantedSet[$g['tupoksi']])) {
                    $guruIds[] = (int)$g['id'];
                }
            }
            $labelList = count($wanted) > 3
                ? implode(', ', array_slice($wanted, 0, 3)) . ' (+' . (count($wanted) - 3) . ' lainnya)'
                : implode(', ', $wanted);
            $summary = 'Guru Tupoksi: ' . ($labelList ?: '-') . ' (' . count($guruIds) . ' orang)';
        } elseif ($targetMode === 'individual') {
            $wantedIds = array_flip(array_filter(array_map('intval', $targetValues), static function ($id) {
                return $id > 0;
            }));
            $names = [];
            foreach ($dir['gurus'] as $g) {
                $gid = (int)$g['id'];
                if (isset($wantedIds[$gid])) {
                    $guruIds[] = $gid;
                    if (count($names) < 2) $names[] = $g['nama_lengkap'];
                }
            }
            $summary = count($guruIds) === 1
                ? 'Guru: ' . $names[0]
                : 'Guru Terpilih (' . count($guruIds) . ' orang)';
        }
    } elseif ($targetGroup === 'siswa') {
        if ($targetMode === 'all') {
            $studentIds = array_map(static function ($s) { return (int)$s['id']; }, $dir['students']);
            $summary = 'Semua Siswa Aktif (' . count($studentIds) . ' siswa)';
        } elseif ($targetMode === 'kelas') {
            $wanted = array_values(array_unique(array_filter(array_map('trim', array_map('strval', $targetValues)), static function ($v) {
                return $v !== '';
            })));
            $wantedSet = array_flip($wanted);
            foreach ($dir['students'] as $s) {
                if (isset($wantedSet[$s['kelas']])) {
                    $studentIds[] = (int)$s['id'];
                }
            }
            $labelList = count($wanted) > 4
                ? implode(', ', array_slice($wanted, 0, 4)) . ' (+' . (count($wanted) - 4) . ' kelas)'
                : implode(', ', $wanted);
            $summary = 'Siswa Kelas: ' . ($labelList ?: '-') . ' (' . count($studentIds) . ' siswa)';
        } elseif ($targetMode === 'individual') {
            $wantedIds = array_flip(array_filter(array_map('intval', $targetValues), static function ($id) {
                return $id > 0;
            }));
            $names = [];
            foreach ($dir['students'] as $s) {
                $sid = (int)$s['id'];
                if (isset($wantedIds[$sid])) {
                    $studentIds[] = $sid;
                    if (count($names) < 2) $names[] = $s['nama'] . ' (' . $s['kelas'] . ')';
                }
            }
            $summary = count($studentIds) === 1
                ? 'Siswa: ' . $names[0]
                : 'Siswa Terpilih (' . count($studentIds) . ' siswa)';
        }
    }

    return [
        'guru_ids' => array_values(array_unique($guruIds)),
        'student_ids' => array_values(array_unique($studentIds)),
        'summary' => substr($summary, 0, 250)
    ];
}

/**
 * Core dispatch handler usable both via HTTP and programmatic integration tests.
 */
function notif_create_and_send(array $input, ?int $createdBy = null): array {
    notif_ensure_tables();
    webpush_ensure_tables();

    $title = trim((string)($input['title'] ?? ''));
    $message = trim((string)($input['message'] ?? ''));
    $linkUrl = notif_sanitize_link((string)($input['link_url'] ?? ''));
    $linkLabel = trim((string)($input['link_label'] ?? ''));
    if ($linkLabel === '' && $linkUrl !== '') {
        $linkLabel = 'Buka Tautan';
    }
    $sendModal = !empty($input['send_modal']) && $input['send_modal'] !== '0' ? 1 : 0;
    $sendPush = !empty($input['send_push']) && $input['send_push'] !== '0' ? 1 : 0;

    if (!$sendModal && !$sendPush) {
        throw new Exception('Pilih minimal 1 jenis notifikasi (Popup Modal atau Push Notifikasi).');
    }
    if ($title === '') {
        throw new Exception('Judul notifikasi wajib diisi.');
    }
    if ($message === '') {
        throw new Exception('Keterangan / isi notifikasi wajib diisi.');
    }

    $targetGroup = trim((string)($input['target_group'] ?? 'all'));
    if (!in_array($targetGroup, ['all', 'guru', 'siswa'], true)) {
        throw new Exception('Target penerima tidak valid.');
    }
    $targetMode = trim((string)($input['target_mode'] ?? 'all'));
    if (!in_array($targetMode, ['all', 'tupoksi', 'kelas', 'individual'], true)) {
        $targetMode = 'all';
    }
    if ($targetGroup === 'all') {
        $targetMode = 'all';
    }

    $targetValues = isset($input['target_values']) && is_array($input['target_values'])
        ? $input['target_values']
        : [];

    $resolved = notif_resolve_targets($targetGroup, $targetMode, $targetValues);
    $guruIds = $resolved['guru_ids'];
    $studentIds = $resolved['student_ids'];
    $totalTargets = count($guruIds) + count($studentIds);

    if ($totalTargets === 0) {
        throw new Exception('Tidak ada penerima yang sesuai dengan target yang dipilih.');
    }

    $userIds = array_values(array_unique(array_filter(array_map('intval', $guruIds), static function ($v) { return $v > 0; })));
    $studentIdsClean = array_values(array_unique(array_filter(array_map('intval', $studentIds), static function ($v) { return $v > 0; })));
    $sourceModule = trim((string)($input['source_module'] ?? ''));

    return notif_persist_and_push_campaign([
        'title' => $title,
        'message' => $message,
        'link_url' => $linkUrl,
        'link_label' => $linkLabel,
        'send_modal' => $sendModal,
        'send_push' => $sendPush,
        'target_group' => $targetGroup,
        'target_mode' => $targetMode,
        'target_summary' => $resolved['summary'],
        'source_module' => $sourceModule !== '' ? substr($sourceModule, 0, 40) : null,
        'push_portal' => $targetGroup === 'siswa' ? 'siswa' : ($targetGroup === 'guru' ? 'guru' : 'eportal')
    ], $userIds, $studentIdsClean, 'guru', $createdBy);
}

/**
 * Shared persistence & Web Push delivery core for both Admin Center and module workflow events.
 */
function notif_persist_and_push_campaign(
    array $opts,
    array $userIds = [],
    array $studentIds = [],
    string $userRecipientType = 'user',
    ?int $createdBy = null
): array {
    notif_ensure_tables();
    webpush_ensure_tables();

    $userIds = array_values(array_unique(array_filter(array_map('intval', $userIds), static function ($v) { return $v > 0; })));
    $studentIds = array_values(array_unique(array_filter(array_map('intval', $studentIds), static function ($v) { return $v > 0; })));
    $totalTargets = count($userIds) + count($studentIds);
    if ($totalTargets === 0) {
        return [
            'campaign_id' => 0,
            'total_targets' => 0,
            'guru_count' => 0,
            'student_count' => 0,
            'push_matched_subs' => 0,
            'push_sent' => 0,
            'push_failed' => 0
        ];
    }

    $title = substr(trim((string)($opts['title'] ?? '')), 0, 200);
    $message = trim((string)($opts['message'] ?? ''));
    $linkUrl = notif_sanitize_link((string)($opts['link_url'] ?? ''));
    $linkLabel = trim((string)($opts['link_label'] ?? ''));
    if ($linkLabel === '' && $linkUrl !== '') {
        $linkLabel = 'Buka Tautan';
    }
    $sendModal = isset($opts['send_modal']) ? ((int)$opts['send_modal'] ? 1 : 0) : 1;
    $sendPush = isset($opts['send_push']) ? ((int)$opts['send_push'] ? 1 : 0) : 1;
    $pushOnly = !empty($opts['push_only']);
    $targetGroup = (string)($opts['target_group'] ?? (!empty($studentIds) && empty($userIds) ? 'siswa' : (!empty($userIds) && !empty($studentIds) ? 'all' : 'user')));
    if (!in_array($targetGroup, ['all', 'guru', 'siswa', 'user'], true)) $targetGroup = 'user';
    $targetMode = (string)($opts['target_mode'] ?? 'individual');
    if (!in_array($targetMode, ['all', 'tupoksi', 'kelas', 'individual'], true)) $targetMode = 'individual';
    $targetSummary = substr(trim((string)($opts['target_summary'] ?? 'Notifikasi Proses')), 0, 250);
    $sourceModule = !empty($opts['source_module']) ? substr(trim((string)$opts['source_module']), 0, 40) : null;
    $recTypeUser = $userRecipientType === 'guru' ? 'guru' : 'user';

    $pdo = db();
    $campaignId = 0;

    // Jika push_only = true (misal pengingat rutin seperti Sholat), kirim push notification saja
    // tanpa memenuhi kotak masuk / lonceng Notifikasi Proses.
    if (!$pushOnly) {
        $pdo->beginTransaction();
        try {
            $stmtC = $pdo->prepare("
                INSERT INTO notification_campaigns
                    (title, message, link_url, link_label, send_modal, send_push, target_group, target_mode, target_summary, source_module, total_targets, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");
            $stmtC->execute([
                $title,
                $message,
                $linkUrl !== '' ? $linkUrl : null,
                $linkLabel !== '' ? substr($linkLabel, 0, 80) : null,
                $sendModal,
                $sendPush,
                $targetGroup,
                $targetMode,
                $targetSummary,
                $sourceModule,
                $totalTargets,
                $createdBy
            ]);
            $campaignId = (int)$pdo->lastInsertId();

            $rows = [];
            foreach ($userIds as $uid) {
                $rows[] = [$campaignId, $recTypeUser, $uid, null];
            }
            foreach ($studentIds as $sid) {
                $rows[] = [$campaignId, 'siswa', null, $sid];
            }

            foreach (array_chunk($rows, 300) as $chunk) {
                $placeholders = implode(', ', array_fill(0, count($chunk), '(?, ?, ?, ?)'));
                $flat = [];
                foreach ($chunk as $r) {
                    $flat[] = $r[0];
                    $flat[] = $r[1];
                    $flat[] = $r[2];
                    $flat[] = $r[3];
                }
                $stmtIns = $pdo->prepare("INSERT INTO notification_recipients (campaign_id, recipient_type, user_id, student_id) VALUES {$placeholders}");
                $stmtIns->execute($flat);
            }

            $pdo->commit();
        } catch (Exception $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    $pushSent = 0;
    $pushFailed = 0;
    $pushMatchedSubs = 0;

    if ($sendPush) {
        $subsByHash = [];
        if (!empty($userIds)) {
            $ph = implode(',', array_fill(0, count($userIds), '?'));
            $stmtSubG = $pdo->prepare("SELECT * FROM push_subscriptions WHERE user_id IN ({$ph})");
            $stmtSubG->execute($userIds);
            while ($s = $stmtSubG->fetch(PDO::FETCH_ASSOC)) {
                $subsByHash[$s['endpoint_hash']] = $s;
            }
        }
        if (!empty($studentIds)) {
            $ph = implode(',', array_fill(0, count($studentIds), '?'));
            $stmtSubS = $pdo->prepare("SELECT * FROM push_subscriptions WHERE student_id IN ({$ph})");
            $stmtSubS->execute($studentIds);
            while ($s = $stmtSubS->fetch(PDO::FETCH_ASSOC)) {
                $subsByHash[$s['endpoint_hash']] = $s;
            }
        }

        $subs = array_values($subsByHash);
        $pushMatchedSubs = count($subs);
        if ($pushMatchedSubs > 0) {
            $pushPortal = (string)($opts['push_portal'] ?? (!empty($studentIds) && empty($userIds) ? 'siswa' : 'guru'));
            $meta = webpush_portal_meta($pushPortal);
            $payload = [
                'title' => $title,
                'body' => $message,
                'icon' => $meta['icon'],
                'badge' => $meta['badge'],
                'tag' => ($sourceModule ?: 'notif') . '_' . ($campaignId > 0 ? $campaignId : time()),
                'renotify' => true,
                'silent' => false,
                'vibrate' => [150, 80, 150],
                'requireInteraction' => false,
                'url' => $linkUrl !== '' ? $linkUrl : './',
                'hasCustomUrl' => ($linkUrl !== ''),
                'campaign_id' => $campaignId,
                'source_module' => $sourceModule,
                'timestamp' => time() * 1000
            ];

            $batchRes = webpush_send_batch($subs, $payload, 3600);
            $pushSent = (int)$batchRes['sent'];
            $pushFailed = (int)$batchRes['failed'];

            if ($campaignId > 0) {
                $pdo->prepare("UPDATE notification_campaigns SET push_sent = ?, push_failed = ? WHERE id = ?")
                    ->execute([$pushSent, $pushFailed, $campaignId]);
            }
        }
    }

    return [
        'campaign_id' => $campaignId,
        'total_targets' => $totalTargets,
        'guru_count' => count($userIds),
        'student_count' => count($studentIds),
        'target_summary' => $targetSummary,
        'send_modal' => $sendModal,
        'send_push' => $sendPush,
        'push_matched_subs' => $pushMatchedSubs,
        'push_sent' => $pushSent,
        'push_failed' => $pushFailed
    ];
}

/**
 * Resolve user IDs of admins/operators authorized to manage a module (excluding optional actor).
 */
function notif_resolve_module_managers(string $moduleSlug, int $excludeUserId = 0): array {
    $pdo = db();
    $ids = [];
    try {
        $stmt = $pdo->prepare("
            SELECT DISTINCT u.id
            FROM users u
            LEFT JOIN portal_role_permissions prp ON prp.role_id = u.portal_role_id
            WHERE u.status = 1
              AND (
                  u.role = 'superadmin'
                  OR prp.permission_key IN ('*', ?)
              )
        ");
        $stmt->execute(['module_' . $moduleSlug]);
        while ($uid = $stmt->fetchColumn()) {
            $uidInt = (int)$uid;
            if ($uidInt > 0 && $uidInt !== $excludeUserId) {
                $ids[$uidInt] = true;
            }
        }

        // Also include active users explicitly granted access inside the module's own RBAC table
        if ($moduleSlug === 'e-academic') {
            $stA = $pdo->query("SELECT DISTINCT r.user_id FROM acad_roles r JOIN users u ON u.id = r.user_id AND u.status = 1 WHERE r.role = 'admin_kurikulum' OR r.custom_role_id IS NOT NULL");
            while ($uid = $stA->fetchColumn()) {
                $uidInt = (int)$uid;
                if ($uidInt > 0 && $uidInt !== $excludeUserId) $ids[$uidInt] = true;
            }
        } elseif ($moduleSlug === 'e-sarpras') {
            $stS = $pdo->query("SELECT DISTINCT r.user_id FROM sarpras_roles r JOIN users u ON u.id = r.user_id AND u.status = 1 WHERE r.role IN ('admin_sarpras','operator_sarpras') OR r.custom_role_id IS NOT NULL");
            while ($uid = $stS->fetchColumn()) {
                $uidInt = (int)$uid;
                if ($uidInt > 0 && $uidInt !== $excludeUserId) $ids[$uidInt] = true;
            }
        } elseif ($moduleSlug === 'e-examination') {
            $stE = $pdo->query("SELECT DISTINCT r.user_id FROM exam_roles r JOIN users u ON u.id = r.user_id AND u.status = 1 WHERE r.status = 1 AND r.role IN ('admin','proktor')");
            while ($uid = $stE->fetchColumn()) {
                $uidInt = (int)$uid;
                if ($uidInt > 0 && $uidInt !== $excludeUserId) $ids[$uidInt] = true;
            }
        }
    } catch (Exception $e) {}
    return array_keys($ids);
}

/**
 * Resolve Wali Kelas & Guru Wali user IDs for a given student_id.
 */
function notif_resolve_student_advisors(int $studentId): array {
    if ($studentId <= 0) return [];
    $pdo = db();
    $ids = [];
    try {
        $stS = $pdo->prepare("SELECT kelas, guru_wali FROM students WHERE id = ? LIMIT 1");
        $stS->execute([$studentId]);
        $stu = $stS->fetch(PDO::FETCH_ASSOC);
        if (!$stu) return [];

        if (!empty($stu['kelas'])) {
            $stW = $pdo->prepare("SELECT r.wali_kelas_id FROM ref_kelas r JOIN users u ON u.id = r.wali_kelas_id AND u.status = 1 WHERE TRIM(r.nama_kelas) = TRIM(?) AND r.wali_kelas_id IS NOT NULL");
            $stW->execute([$stu['kelas']]);
            while ($wid = $stW->fetchColumn()) {
                if ((int)$wid > 0) $ids[(int)$wid] = true;
            }
        }
        if (!empty($stu['guru_wali'])) {
            $gw = trim((string)$stu['guru_wali']);
            $stG = $pdo->prepare("SELECT id FROM users WHERE status = 1 AND (TRIM(nama_lengkap) = ? OR TRIM(kode_guru) = ? OR TRIM(username) = ?)");
            $stG->execute([$gw, $gw, $gw]);
            while ($gid = $stG->fetchColumn()) {
                if ((int)$gid > 0) $ids[(int)$gid] = true;
            }
        }
    } catch (Exception $e) {}
    return array_keys($ids);
}

/**
 * Fire-and-forget safe notification emitter for module workflow processes (never throws).
 */
function notif_emit_safe(array $opts, array $userIds = [], array $studentIds = [], ?int $createdBy = null): void {
    try {
        $ruleKey = function_exists('notif_resolve_rule_key') ? notif_resolve_rule_key($opts) : '';
        if ($ruleKey !== '' && function_exists('notif_is_rule_enabled') && !notif_is_rule_enabled($ruleKey)) {
            return;
        }
        notif_persist_and_push_campaign($opts, $userIds, $studentIds, 'user', $createdBy);
    } catch (Throwable $e) {
        error_log('[notif_emit_safe] ' . $e->getMessage());
    }
}

if (!defined('NOTIF_LIB_ONLY')) {
switch ($action) {
    case 'targets':
        portal_require_permission('settings_manage');
        notif_ensure_tables();
        webpush_ensure_tables();

        $dir = notif_fetch_directory();
        $tupoksiCounts = [];
        foreach ($dir['gurus'] as $g) {
            $t = $g['tupoksi'];
            $tupoksiCounts[$t] = ($tupoksiCounts[$t] ?? 0) + 1;
        }
        ksort($tupoksiCounts);
        $tupoksiList = [];
        foreach ($tupoksiCounts as $name => $cnt) {
            $tupoksiList[] = ['tupoksi' => $name, 'count' => $cnt];
        }

        $kelasCounts = [];
        foreach ($dir['students'] as $s) {
            $k = $s['kelas'];
            $kelasCounts[$k] = ($kelasCounts[$k] ?? 0) + 1;
        }
        uksort($kelasCounts, 'strnatcasecmp');
        $kelasList = [];
        foreach ($kelasCounts as $name => $cnt) {
            $kelasList[] = ['kelas' => $name, 'count' => $cnt];
        }

        $pdo = db();
        $pushGuruUsers = (int)$pdo->query("SELECT COUNT(DISTINCT user_id) FROM push_subscriptions WHERE user_id IS NOT NULL")->fetchColumn();
        $pushSiswaUsers = (int)$pdo->query("SELECT COUNT(DISTINCT student_id) FROM push_subscriptions WHERE student_id IS NOT NULL")->fetchColumn();

        json_response(200, true, 'Data target notifikasi', [
            'tupoksi_list' => $tupoksiList,
            'gurus' => $dir['gurus'],
            'kelas_list' => $kelasList,
            'students' => $dir['students'],
            'counts' => [
                'guru' => count($dir['gurus']),
                'siswa' => count($dir['students']),
                'total' => count($dir['gurus']) + count($dir['students']),
                'push_guru_users' => $pushGuruUsers,
                'push_siswa_users' => $pushSiswaUsers
            ]
        ]);
        break;

    case 'campaigns':
        portal_require_permission('settings_manage');
        notif_ensure_tables();
        $pdo = db();
        $rows = $pdo->query("
            SELECT c.*, u.nama_lengkap AS creator_name
            FROM notification_campaigns c
            LEFT JOIN users u ON c.created_by = u.id
            ORDER BY c.id DESC
            LIMIT 30
        ")->fetchAll(PDO::FETCH_ASSOC);

        if (!empty($rows)) {
            $ids = array_map(static function ($r) { return (int)$r['id']; }, $rows);
            $ph = implode(',', array_fill(0, count($ids), '?'));
            $stmtR = $pdo->prepare("
                SELECT campaign_id, SUM(is_read = 1) AS read_count
                FROM notification_recipients
                WHERE campaign_id IN ({$ph})
                GROUP BY campaign_id
            ");
            $stmtR->execute($ids);
            $readMap = [];
            while ($rr = $stmtR->fetch(PDO::FETCH_ASSOC)) {
                $readMap[(int)$rr['campaign_id']] = (int)$rr['read_count'];
            }
            foreach ($rows as &$row) {
                $row['read_count'] = $readMap[(int)$row['id']] ?? 0;
            }
            unset($row);
        }

        json_response(200, true, 'Riwayat Pusat Notifikasi', ['campaigns' => $rows]);
        break;

    case 'send':
        $adminUser = portal_require_permission('settings_manage');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        $input = get_input();
        try {
            $res = notif_create_and_send($input, (int)($adminUser['id'] ?? 0));
            $parts = ["Notifikasi berhasil dibuat untuk {$res['total_targets']} penerima."];
            if ($res['send_modal']) {
                $parts[] = "Popup modal aktif untuk portal penerima.";
            }
            if ($res['send_push']) {
                $parts[] = "Push background terkirim ke {$res['push_sent']} perangkat" . ($res['push_matched_subs'] === 0 ? " (belum ada perangkat penerima yang aktifkan izin push)" : ($res['push_failed'] > 0 ? " ({$res['push_failed']} gagal)" : ".")) ;
            }
            json_response(200, true, implode(' ', $parts), $res);
        } catch (Exception $e) {
            json_response(400, false, $e->getMessage());
        }
        break;

    case 'toggle_active':
        portal_require_permission('settings_manage');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        notif_ensure_tables();
        $input = get_input();
        $cid = (int)($input['campaign_id'] ?? 0);
        $active = !empty($input['is_active']) ? 1 : 0;
        if ($cid <= 0) json_response(400, false, 'ID kampanye tidak valid.');
        db()->prepare("UPDATE notification_campaigns SET is_active = ? WHERE id = ?")->execute([$active, $cid]);
        json_response(200, true, $active ? 'Popup notifikasi diaktifkan kembali.' : 'Popup notifikasi dinonaktifkan.');
        break;

    case 'delete_campaign':
        portal_require_permission('settings_manage');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        notif_ensure_tables();
        $input = get_input();
        $cid = (int)($input['campaign_id'] ?? 0);
        if ($cid <= 0) json_response(400, false, 'ID kampanye tidak valid.');
        db()->prepare("DELETE FROM notification_campaigns WHERE id = ?")->execute([$cid]);
        json_response(200, true, 'Riwayat notifikasi dihapus.');
        break;

    case 'inbox':
        notif_ensure_tables();
        webpush_tick_opportunistic();
        $actor = webpush_resolve_actor();
        if (!$actor['user_id'] && !$actor['student_id']) {
            json_response(200, true, 'Inbox kosong', [
                'unread_modals' => [],
                'recent_items' => [],
                'unread_count' => 0
            ]);
        }

        $isStudent = !empty($actor['student_id']);
        $actorDbId = $isStudent ? (int)$actor['student_id'] : (int)$actor['user_id'];
        $recCondition = $isStudent ? "r.recipient_type = 'siswa' AND r.student_id = ?" : "r.recipient_type IN ('guru','user') AND r.user_id = ?";
        $pdo = db();

        // Kecualikan pengingat rutin non-proses (seperti Pengingat Sholat) agar kotak lonceng hanya berisi notifikasi penting
        $excludeRoutineSql = " AND c.title NOT LIKE '%Pengingat Sholat%' AND (c.target_summary IS NULL OR c.target_summary NOT LIKE 'Pengingat Sholat%')";

        $stmtModals = $pdo->prepare("
            SELECT c.id AS campaign_id, r.id AS recipient_id, c.title, c.message, c.link_url, c.link_label, c.source_module, c.created_at
            FROM notification_recipients r
            JOIN notification_campaigns c ON r.campaign_id = c.id
            WHERE {$recCondition} AND r.is_read = 0 AND c.is_active = 1 AND c.send_modal = 1{$excludeRoutineSql}
            ORDER BY c.id ASC
            LIMIT 10
        ");
        $stmtModals->execute([$actorDbId]);
        $unreadModals = $stmtModals->fetchAll(PDO::FETCH_ASSOC);

        $stmtRecent = $pdo->prepare("
            SELECT c.id AS campaign_id, r.id AS recipient_id, c.title, c.message, c.link_url, c.link_label, c.source_module,
                   c.send_modal, c.send_push, r.is_read, c.created_at
            FROM notification_recipients r
            JOIN notification_campaigns c ON r.campaign_id = c.id
            WHERE {$recCondition} AND c.is_active = 1{$excludeRoutineSql}
            ORDER BY c.id DESC
            LIMIT 25
        ");
        $stmtRecent->execute([$actorDbId]);
        $recentItems = $stmtRecent->fetchAll(PDO::FETCH_ASSOC);

        $unreadCount = 0;
        foreach ($recentItems as $ri) {
            if ((int)$ri['is_read'] === 0) $unreadCount++;
        }

        json_response(200, true, 'Inbox notifikasi', [
            'unread_modals' => $unreadModals,
            'recent_items' => $recentItems,
            'unread_count' => $unreadCount
        ]);
        break;

    case 'mark_read':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        notif_ensure_tables();
        $actor = webpush_resolve_actor();
        if (!$actor['user_id'] && !$actor['student_id']) {
            json_response(401, false, 'Sesi tidak valid.');
        }

        $input = get_input();
        $isStudent = !empty($actor['student_id']);
        $actorDbId = $isStudent ? (int)$actor['student_id'] : (int)$actor['user_id'];
        $recWhere = $isStudent ? "recipient_type = 'siswa' AND student_id = ?" : "recipient_type IN ('guru','user') AND user_id = ?";
        $pdo = db();

        if (!empty($input['all'])) {
            $stmt = $pdo->prepare("
                UPDATE notification_recipients
                SET is_read = 1, read_at = COALESCE(read_at, NOW())
                WHERE {$recWhere} AND is_read = 0
            ");
            $stmt->execute([$actorDbId]);
        } else {
            $cid = (int)($input['campaign_id'] ?? 0);
            if ($cid <= 0) json_response(400, false, 'campaign_id wajib diisi.');
            $stmt = $pdo->prepare("
                UPDATE notification_recipients
                SET is_read = 1, read_at = COALESCE(read_at, NOW())
                WHERE campaign_id = ? AND {$recWhere}
            ");
            $stmt->execute([$cid, $actorDbId]);
        }

        json_response(200, true, 'Notifikasi ditandai sudah dibaca.');
        break;

    case 'default_rules':
        portal_require_permission('settings_manage');
        json_response(200, true, 'Konfigurasi jenis notifikasi default.', notif_get_default_rules_state());
        break;

    case 'save_default_rules':
        portal_require_permission('settings_manage');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        $input = get_input();
        $rulesMap = isset($input['rules']) && is_array($input['rules']) ? $input['rules'] : [];
        $catalog = notif_default_rules_catalog();
        foreach ($catalog as $item) {
            $k = $item['key'];
            if (array_key_exists($k, $rulesMap)) {
                $val = !empty($rulesMap[$k]) && $rulesMap[$k] !== '0' && $rulesMap[$k] !== false ? '1' : '0';
                upsert_setting($item['setting_key'], $val, 'number', 'Status aktif jenis notifikasi default: ' . $item['title']);
            }
        }
        if (isset($input['sholat_mode'])) {
            $mode = $input['sholat_mode'] === 'manual' ? 'manual' : 'auto';
            upsert_setting('notif_sholat_mode', $mode, 'text', 'Mode jadwal sholat WIB (auto/manual)');
        }
        if (isset($input['sholat_dzuhur']) && preg_match('/^\d{2}:\d{2}$/', trim((string)$input['sholat_dzuhur']))) {
            upsert_setting('notif_sholat_dzuhur', trim((string)$input['sholat_dzuhur']), 'text', 'Jam sholat Dzuhur manual (WIB)');
        }
        if (isset($input['sholat_ashar']) && preg_match('/^\d{2}:\d{2}$/', trim((string)$input['sholat_ashar']))) {
            upsert_setting('notif_sholat_ashar', trim((string)$input['sholat_ashar']), 'text', 'Jam sholat Ashar manual (WIB)');
        }
        if (isset($input['eperf_jam']) && preg_match('/^\d{2}:\d{2}$/', trim((string)$input['eperf_jam']))) {
            upsert_setting('notif_eperf_jam', trim((string)$input['eperf_jam']), 'text', 'Jam mulai pengingat E-Performance (WIB)');
        }
        json_response(200, true, 'Pengaturan jenis notifikasi default berhasil disimpan.', notif_get_default_rules_state());
        break;

    case 'run_scheduled_rule':
        portal_require_permission('settings_manage');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        $input = get_input();
        $ruleKey = trim((string)($input['rule_key'] ?? ''));
        if ($ruleKey === '') {
            json_response(400, false, 'rule_key wajib diisi.');
        }
        if (!notif_is_rule_enabled($ruleKey)) {
            json_response(400, false, 'Jenis notifikasi ini belum dicentang/aktif. Centang dan simpan terlebih dahulu.');
        }
        if (in_array($ruleKey, ['absen_harian', 'jurnal_piket'], true)) {
            $res = webpush_dispatch_attendance_reminders();
        } else {
            $res = webpush_dispatch_scheduled_default_rules(date('Y-m-d'), date('H:i'), true, $ruleKey);
        }
        $dispatched = $res['dispatched'] ?? [];
        if (empty($dispatched)) {
            json_response(200, true, 'Pengecekan selesai: tidak ada penerima yang memenuhi kondisi saat ini (mis. periode tidak aktif atau semua sudah lengkap / di luar jam sesi).', $res);
        }
        json_response(200, true, 'Pengingat berhasil dijalankan (' . count($dispatched) . ' batch diproses).', $res);
        break;

    default:
        json_response(400, false, 'Action tidak valid.');
}
}
