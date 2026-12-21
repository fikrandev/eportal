<?php
/**
 * Presence Events (THE EVENTS) — Shared Schema, Auth & Utility Helper
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/module_rbac.php';

function pe_ensure_schema($pdo = null)
{
    static $done = false;
    if ($done) return;
    $pdo = $pdo ?: db();

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS pe_committee_users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama VARCHAR(150) NOT NULL,
            username VARCHAR(80) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            status TINYINT(1) NOT NULL DEFAULT 1,
            created_by INT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS pe_participants (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama VARCHAR(160) NOT NULL,
            jenis_kelamin VARCHAR(2) NOT NULL DEFAULT '',
            jabatan VARCHAR(160) NOT NULL DEFAULT '',
            asal_unit VARCHAR(160) NOT NULL DEFAULT '',
            kode_unit VARCHAR(40) NOT NULL,
            berlaku_untuk VARCHAR(120) NOT NULL DEFAULT '1 Undangan',
            username VARCHAR(80) NOT NULL UNIQUE,
            password_plain VARCHAR(80) NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_pe_part_unit (asal_unit),
            INDEX idx_pe_part_kode (kode_unit)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS pe_events (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama_acara VARCHAR(200) NOT NULL,
            penyelenggara VARCHAR(200) NOT NULL,
            tanggal VARCHAR(100) NOT NULL,
            tanggal_iso DATE NULL,
            jam VARCHAR(80) NOT NULL DEFAULT '',
            tempat VARCHAR(200) NOT NULL DEFAULT '',
            status TINYINT(1) NOT NULL DEFAULT 1,
            created_by INT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS pe_invitations (
            id INT AUTO_INCREMENT PRIMARY KEY,
            event_id INT NOT NULL,
            participant_id INT NOT NULL,
            qr_token VARCHAR(64) NOT NULL UNIQUE,
            attended TINYINT(1) NOT NULL DEFAULT 0,
            scan_count INT NOT NULL DEFAULT 0,
            scan_logs TEXT NULL,
            attended_at DATETIME NULL,
            scanned_by_type VARCHAR(20) NULL,
            scanned_by_id INT NULL,
            scanned_by_name VARCHAR(150) NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_pe_event_participant (event_id, participant_id),
            INDEX idx_pe_inv_event (event_id),
            INDEX idx_pe_inv_part (participant_id),
            INDEX idx_pe_inv_att (event_id, attended)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Auto-upgrade existing pe_invitations tables with multi-scan columns
    try {
        $colScanCnt = $pdo->query("SHOW COLUMNS FROM pe_invitations LIKE 'scan_count'");
        if ($colScanCnt && !$colScanCnt->fetch()) {
            $pdo->exec("ALTER TABLE pe_invitations ADD COLUMN scan_count INT NOT NULL DEFAULT 0 AFTER attended");
            $pdo->exec("UPDATE pe_invitations SET scan_count = 1 WHERE attended = 1 AND scan_count = 0");
        }
        $colScanLogs = $pdo->query("SHOW COLUMNS FROM pe_invitations LIKE 'scan_logs'");
        if ($colScanLogs && !$colScanLogs->fetch()) {
            $pdo->exec("ALTER TABLE pe_invitations ADD COLUMN scan_logs TEXT NULL AFTER scan_count");
        }
        $colJk = $pdo->query("SHOW COLUMNS FROM pe_participants LIKE 'jenis_kelamin'");
        if ($colJk && !$colJk->fetch()) {
            $pdo->exec("ALTER TABLE pe_participants ADD COLUMN jenis_kelamin VARCHAR(2) NOT NULL DEFAULT '' AFTER nama");
        }
        // Auto-strip hyphen '-' from existing participant usernames & passwords (e.g., YYS-01 -> YYS01)
        $hyphenRows = $pdo->query("SELECT id, username, password_plain FROM pe_participants WHERE username LIKE '%-%' OR password_plain LIKE '%-%'")->fetchAll(PDO::FETCH_ASSOC);
        if (!empty($hyphenRows)) {
            $chkU = $pdo->prepare("SELECT id FROM pe_participants WHERE username = ? AND id != ? LIMIT 1");
            $updU = $pdo->prepare("UPDATE pe_participants SET username = ?, password_plain = ?, password_hash = '' WHERE id = ?");
            foreach ($hyphenRows as $hr) {
                $newU = str_replace('-', '', (string)$hr['username']);
                $newP = str_replace('-', '', (string)$hr['password_plain']);
                if ($newU === '') continue;
                $chkU->execute([$newU, (int)$hr['id']]);
                if (!$chkU->fetchColumn()) {
                    $updU->execute([$newU, $newP, (int)$hr['id']]);
                }
            }
        }
    } catch (Exception $e) {}

    $done = true;
}

/**
 * Parse maximum allowed scans from berlaku_untuk text.
 * Supports numeric & Indonesian wording formats:
 * - "2 Orang", "Berlaku 2 Orang", "1 Undangan (2 Orang)", "1 Undangan / 2 Org" -> 2
 * - "Dua Orang", "Berdua", "Suami Istri", "Suami/Istri", "Pasangan", "1 Pasang" -> 2
 * - "2 Pasang" -> 4, "Tiga Orang" -> 3, "2x", "2" -> 2
 * - "1 Undangan" / empty -> 1
 */
function pe_parse_max_scans($berlakuUntuk)
{
    $raw = trim((string)$berlakuUntuk);
    if ($raw === '') {
        return 1;
    }

    // 1. Prioritize explicit person/guest count with digits (e.g. "1 Undangan (2 Orang)" -> 2)
    if (preg_match('/(\d+)\s*(?:orang|org|peserta|tamu|pax|kursi|jiwa|individu)\b/i', $raw, $m)) {
        $n = (int)$m[1];
        if ($n >= 1 && $n <= 50) {
            return $n;
        }
    }

    // 2. Pair / couple wording (e.g. "1 Pasang" -> 2, "2 Pasang" -> 4, "Suami Istri" -> 2, "Berdua" -> 2)
    if (preg_match('/(\d+)\s*pasang(?:an)?\b/i', $raw, $m)) {
        $n = (int)$m[1] * 2;
        if ($n >= 2 && $n <= 50) {
            return $n;
        }
    }
    if (preg_match('/\b(suami\s*(?:&|dan|\/|-|\+)?\s*istri|berdua|pasangan|couple)\b/i', $raw)) {
        return 2;
    }

    // 3. Explicit scan/multiplier count (e.g. "2x", "2 kali", "2 scan")
    if (preg_match('/(\d+)\s*(?:x|kali|scan)\b/i', $raw, $m)) {
        $n = (int)$m[1];
        if ($n >= 1 && $n <= 50) {
            return $n;
        }
    }

    // 4. Indonesian number words (e.g. "Dua Orang", "Tiga Orang")
    $wordMap = [
        'sepuluh' => 10, 'sembilan' => 9, 'delapan' => 8, 'tujuh' => 7,
        'enam' => 6, 'lima' => 5, 'empat' => 4, 'tiga' => 3, 'dua' => 2,
    ];
    foreach ($wordMap as $word => $val) {
        if (preg_match('/\b' . $word . '\b/i', $raw)) {
            return $val;
        }
    }

    // 5. Fallback to largest valid number found (e.g. "2 Undangan", "2", "1 / 2")
    if (preg_match_all('/(\d+)/', $raw, $ms) && !empty($ms[1])) {
        $best = 1;
        foreach ($ms[1] as $numStr) {
            $n = (int)$numStr;
            if ($n >= 1 && $n <= 50 && $n > $best) {
                $best = $n;
            }
        }
        return $best;
    }

    return 1;
}

function pe_normalize_gender($raw): string
{
    $v = strtoupper(trim((string)$raw));
    if ($v === '') return '';
    if ($v === 'L' || $v === 'LK' || $v === 'M' || strpos($v, 'LAKI') !== false || strpos($v, 'PRIA') !== false || $v === 'MALE') {
        return 'L';
    }
    if ($v === 'P' || $v === 'PR' || $v === 'F' || strpos($v, 'PEREMPUAN') !== false || strpos($v, 'WANITA') !== false || $v === 'FEMALE') {
        return 'P';
    }
    return '';
}

function pe_gender_label($jk): string
{
    $g = strtoupper(trim((string)$jk));
    if ($g === 'L') return 'Laki-laki';
    if ($g === 'P') return 'Perempuan';
    return '-';
}

/**
 * Normalize unit code (e.g. "yys ", "RT-RW" -> "YYS", "RTRW") — no hyphens
 */
function pe_normalize_kode_unit($kode)
{
    $k = strtoupper(trim((string)$kode));
    $k = preg_replace('/[^A-Z0-9]+/', '', $k);
    return $k !== '' ? substr($k, 0, 24) : 'USR';
}

/**
 * Generate next unique username/password for a given Kode Unit (e.g., YYS01, YYS02).
 * Username and password are identical per specification (without hyphen).
 */
function pe_generate_next_credential($pdo, $kodeUnit, &$usedCache = null)
{
    $prefix = pe_normalize_kode_unit($kodeUnit);
    $maxNum = 0;

    if (is_array($usedCache) && isset($usedCache[$prefix])) {
        $maxNum = $usedCache[$prefix];
    } else {
        $stmt = $pdo->prepare("SELECT username FROM pe_participants WHERE username LIKE ?");
        $stmt->execute([$prefix . '%']);
        foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $u) {
            if (preg_match('/^' . preg_quote($prefix, '/') . '-?(\d+)$/i', (string)$u, $m)) {
                $num = (int)$m[1];
                if ($num > $maxNum) $maxNum = $num;
            }
        }
    }

    do {
        $maxNum++;
        $candidate = $prefix . str_pad((string)$maxNum, 2, '0', STR_PAD_LEFT);
        $chk = $pdo->prepare("SELECT 1 FROM pe_participants WHERE username = ? LIMIT 1");
        $chk->execute([$candidate]);
    } while ($chk->fetchColumn());

    if (is_array($usedCache)) {
        $usedCache[$prefix] = $maxNum;
    }

    return $candidate;
}

/**
 * Generate compact unique QR token for an event invitation
 */
function pe_generate_qr_token($eventId, $participantId)
{
    $rand = strtoupper(bin2hex(random_bytes(5)));
    return 'EV' . (int)$eventId . '-' . (int)$participantId . '-' . $rand;
}

/**
 * Format Indonesian uppercase date string from YYYY-MM-DD (e.g. 2027-05-16 -> 16 MEI 2027)
 */
function pe_format_tanggal_display($tanggalInput)
{
    $raw = trim((string)$tanggalInput);
    if ($raw === '') return ['', null];
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $raw, $m)) {
        $months = [
            '01' => 'JANUARI', '02' => 'FEBRUARI', '03' => 'MARET', '04' => 'APRIL',
            '05' => 'MEI', '06' => 'JUNI', '07' => 'JULI', '08' => 'AGUSTUS',
            '09' => 'SEPTEMBER', '10' => 'OKTOBER', '11' => 'NOVEMBER', '12' => 'DESEMBER'
        ];
        $day = (int)$m[3];
        $mon = $months[$m[2]] ?? $m[2];
        return [$day . ' ' . $mon . ' ' . $m[1], $raw];
    }
    return [$raw, null];
}

/**
 * HMAC signing secret derived from DB config (deterministic per installation)
 */
function pe_token_secret()
{
    $seed = (defined('DB_PASS') ? DB_PASS : '') . '|' . (defined('DB_NAME') ? DB_NAME : 'eportal') . '|presence_events_v1';
    return hash('sha256', $seed);
}

function pe_sign_token(array $payload, $ttlSeconds = 86400)
{
    $payload['exp'] = time() + (int)$ttlSeconds;
    $data = rtrim(strtr(base64_encode(json_encode($payload)), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $data, pe_token_secret());
    return $data . '.' . $sig;
}

function pe_verify_token($token)
{
    $token = trim((string)$token);
    if ($token === '' || strpos($token, '.') === false) return null;
    [$data, $sig] = explode('.', $token, 2);
    $expected = hash_hmac('sha256', $data, pe_token_secret());
    if (!hash_equals($expected, $sig)) return null;
    $json = base64_decode(strtr($data, '-_', '+/'));
    if ($json === false) return null;
    $payload = json_decode($json, true);
    if (!is_array($payload) || empty($payload['exp']) || (int)$payload['exp'] < time()) {
        return null;
    }
    return $payload;
}

/**
 * Check whether an authenticated E-Portal user is explicitly authorized
 * to access the Presence Events module (Superadmin, explicit module_rbac_user_roles assignment
 * with at least 1 viewable menu, or non-guru portal user with module_presence-events / * permission).
 */
function pe_user_has_module_access(array $user, array $rbac): bool
{
    $roleLower = strtolower((string)($user['role'] ?? ''));
    if ($roleLower === 'superadmin' || !empty($rbac['is_superadmin'])) {
        return true;
    }

    $hasAnyViewMenu = false;
    foreach (($rbac['menus'] ?? []) as $m) {
        if (!empty($m['view'])) {
            $hasAnyViewMenu = true;
            break;
        }
    }
    if (!$hasAnyViewMenu) {
        return false;
    }

    $uid = (int)($user['user_id'] ?? $user['id'] ?? 0);
    if ($uid > 0) {
        try {
            $st = db()->prepare("
                SELECT 1
                FROM module_rbac_user_roles
                WHERE module_key = 'presence-events' AND user_id = ?
                LIMIT 1
            ");
            $st->execute([$uid]);
            if ($st->fetchColumn()) {
                return true;
            }
        } catch (Exception $e) {
            // Fall through to portal permission check
        }
    }

    if ($roleLower !== 'guru') {
        if (portal_has_permission($user, 'module_presence-events') || portal_has_permission($user, '*')) {
            return true;
        }
    }

    return false;
}

/**
 * Authenticate E-Portal Admin / User via sessions table + Module RBAC
 */
function pe_resolve_portal_user($token)
{
    $token = trim((string)$token);
    if ($token === '') return null;
    try {
        $stmt = db()->prepare("
            SELECT u.id AS user_id, u.username, u.nama_lengkap, u.role, u.avatar
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1
            LIMIT 1
        ");
        $stmt->execute([$token]);
        $user = $stmt->fetch();
        if (!$user) return null;

        $perms = portal_get_user_permissions((int)$user['user_id']);
        if (strtolower((string)$user['role']) === 'superadmin') {
            $perms[] = '*';
        }
        $user['permissions'] = array_values(array_unique($perms));
        $rbac = module_rbac_resolve('presence-events', $user);
        $user['rbac'] = $rbac;
        $user['has_access'] = pe_user_has_module_access($user, $rbac);
        return $user;
    } catch (Exception $e) {
        return null;
    }
}

function pe_auth_admin()
{
    $token = get_bearer_token(true);
    $user = pe_resolve_portal_user($token);
    if (!$user) {
        json_response(401, false, 'Sesi tidak valid atau telah berakhir. Silakan login kembali.');
    }
    if (empty($user['has_access'])) {
        json_response(403, false, 'Akses ditolak. Anda belum memiliki izin untuk mengakses modul Presence Events.');
    }
    return $user;
}

/**
 * Authenticate Panitia (committee token OR portal admin/scanner session token)
 */
function pe_auth_scanner()
{
    $token = get_bearer_token(true);
    if ($token === '') {
        json_response(401, false, 'Silakan login sebagai Panitia terlebih dahulu.');
    }

    // 1. Try Panitia HMAC token
    $payload = pe_verify_token($token);
    if ($payload && ($payload['type'] ?? '') === 'panitia' && !empty($payload['id'])) {
        $pdo = db();
        pe_ensure_schema($pdo);
        $stmt = $pdo->prepare("SELECT id, nama, username, status FROM pe_committee_users WHERE id = ? AND status = 1 LIMIT 1");
        $stmt->execute([(int)$payload['id']]);
        $row = $stmt->fetch();
        if ($row) {
            return [
                'type' => 'panitia',
                'id' => (int)$row['id'],
                'nama' => $row['nama'],
                'username' => $row['username']
            ];
        }
    }

    // 2. Fallback: Portal session token with explicit module access & scanner view/edit permission
    $portalUser = pe_resolve_portal_user($token);
    if ($portalUser && !empty($portalUser['has_access'])) {
        $rbac = $portalUser['rbac'] ?? null;
        if ($rbac && module_rbac_can_view($rbac, 'scanner')) {
            return [
                'type' => 'admin',
                'id' => (int)$portalUser['user_id'],
                'nama' => $portalUser['nama_lengkap'],
                'username' => $portalUser['username']
            ];
        }
    }

    json_response(401, false, 'Sesi panitia tidak valid atau telah berakhir.');
}

/**
 * Authenticate Peserta (HMAC token)
 */
function pe_auth_peserta()
{
    $token = get_bearer_token(true);
    $payload = pe_verify_token($token);
    if (!$payload || ($payload['type'] ?? '') !== 'peserta' || empty($payload['id'])) {
        json_response(401, false, 'Sesi peserta tidak valid atau telah berakhir.');
    }

    $pdo = db();
    pe_ensure_schema($pdo);
    $stmt = $pdo->prepare("
        SELECT id, nama, jabatan, asal_unit, kode_unit, berlaku_untuk, username
        FROM pe_participants
        WHERE id = ?
        LIMIT 1
    ");
    $stmt->execute([(int)$payload['id']]);
    $row = $stmt->fetch();
    if (!$row) {
        json_response(401, false, 'Data peserta tidak ditemukan.');
    }
    $row['id'] = (int)$row['id'];
    return $row;
}

/**
 * Build live & unit recap data for an event
 */
function pe_build_event_recap($pdo, $eventId, $recentLimit = 12)
{
    pe_ensure_schema($pdo);

    if ($eventId <= 0) {
        $eventId = (int)$pdo->query("SELECT id FROM pe_events WHERE status = 1 ORDER BY id DESC LIMIT 1")->fetchColumn();
        if ($eventId <= 0) {
            $eventId = (int)$pdo->query("SELECT id FROM pe_events ORDER BY id DESC LIMIT 1")->fetchColumn();
        }
    }

    $event = null;
    if ($eventId > 0) {
        $stmtE = $pdo->prepare("SELECT * FROM pe_events WHERE id = ? LIMIT 1");
        $stmtE->execute([$eventId]);
        $event = $stmtE->fetch();
    }

    if (!$event) {
        return [
            'event' => null,
            'totals' => ['undangan' => 0, 'hadir' => 0, 'tidak_hadir' => 0, 'persentase' => 0],
            'units' => [],
            'recent' => []
        ];
    }

    $stmtU = $pdo->prepare("
        SELECT
            COALESCE(NULLIF(TRIM(p.asal_unit), ''), p.kode_unit, 'UMUM') AS nama_unit,
            p.kode_unit,
            p.jenis_kelamin,
            p.berlaku_untuk,
            i.attended,
            i.scan_count
        FROM pe_invitations i
        JOIN pe_participants p ON p.id = i.participant_id
        WHERE i.event_id = ?
        ORDER BY nama_unit ASC
    ");
    $stmtU->execute([$eventId]);
    $invRows = $stmtU->fetchAll();

    // Aggregate per unit respecting multi-person QR quotas (e.g. "2 Orang" -> 2 undangan, up to 2 hadir)
    $unitMap = [];
    $totUndangan = 0;
    $totHadir = 0;
    $totL = 0;
    $totP = 0;
    $totHadirL = 0;
    $totHadirP = 0;
    foreach ($invRows as $r) {
        $uName = trim((string)$r['nama_unit']);
        if (!isset($unitMap[$uName])) {
            $unitMap[$uName] = [
                'nama_unit' => $uName,
                'kode_unit' => $r['kode_unit'],
                'undangan' => 0,
                'hadir' => 0,
                'tidak_hadir' => 0,
                'undangan_l' => 0,
                'undangan_p' => 0,
                'hadir_l' => 0,
                'hadir_p' => 0
            ];
        }
        $maxScans = pe_parse_max_scans($r['berlaku_untuk'] ?? '1 Undangan');
        $actualScans = max((int)($r['scan_count'] ?? 0), ((int)$r['attended'] === 1 ? 1 : 0));
        $cappedHadir = min($maxScans, $actualScans);
        $belum = max(0, $maxScans - $cappedHadir);
        $jk = strtoupper(trim((string)($r['jenis_kelamin'] ?? '')));

        $unitMap[$uName]['undangan'] += $maxScans;
        $unitMap[$uName]['hadir'] += $cappedHadir;
        $unitMap[$uName]['tidak_hadir'] += $belum;
        if ($jk === 'L') {
            $unitMap[$uName]['undangan_l'] += $maxScans;
            $unitMap[$uName]['hadir_l'] += $cappedHadir;
            $totL += $maxScans;
            $totHadirL += $cappedHadir;
        } elseif ($jk === 'P') {
            $unitMap[$uName]['undangan_p'] += $maxScans;
            $unitMap[$uName]['hadir_p'] += $cappedHadir;
            $totP += $maxScans;
            $totHadirP += $cappedHadir;
        }
        $totUndangan += $maxScans;
        $totHadir += $cappedHadir;
    }

    $units = array_values($unitMap);
    $totTidak = max(0, $totUndangan - $totHadir);
    $pct = $totUndangan > 0 ? round(($totHadir / $totUndangan) * 100, 1) : 0;

    $recentLimit = max(1, min(200, (int)$recentLimit));
    $stmtRecent = $pdo->prepare("
        SELECT i.id, i.attended_at, i.scanned_by_name, i.attended, i.scan_count,
               p.nama, p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk
        FROM pe_invitations i
        JOIN pe_participants p ON p.id = i.participant_id
        WHERE i.event_id = ? AND (i.attended = 1 OR i.scan_count > 0)
        ORDER BY i.attended_at DESC, i.id DESC
        LIMIT {$recentLimit}
    ");
    $stmtRecent->execute([$eventId]);
    $recent = $stmtRecent->fetchAll();
    foreach ($recent as &$rc) {
        $rc['max_scans'] = pe_parse_max_scans($rc['berlaku_untuk'] ?? '1 Undangan');
        $rc['scan_count'] = max((int)($rc['scan_count'] ?? 0), ((int)$rc['attended'] === 1 ? 1 : 0));
    }
    unset($rc);

    return [
        'event' => $event,
        'totals' => [
            'undangan' => $totUndangan,
            'hadir' => $totHadir,
            'tidak_hadir' => $totTidak,
            'persentase' => $pct,
            'undangan_l' => $totL,
            'undangan_p' => $totP,
            'hadir_l' => $totHadirL,
            'hadir_p' => $totHadirP
        ],
        'units' => $units,
        'recent' => $recent,
        'server_time' => date('H:i:s')
    ];
}
