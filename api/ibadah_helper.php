<?php
/**
 * Shared Checklist Ibadah Helper
 * Digunakan bersama oleh Portal PTK (guru/), Portal Murid (siswa/), dan E-Academic (Laporan Ibadah)
 */

require_once __DIR__ . '/config.php';

define('IBADAH_PRAYERS', ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya']);
define('IBADAH_AMALAN', ['tilawah', 'dzikir', 'tadabbur']);
define('IBADAH_LOCATIONS', ['masjid', 'gsg', 'rumah']);

/**
 * Ensure acad_ibadah_logs table (and users.jenis_kelamin column) exists.
 */
function ibadah_ensure_schema(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ibadah_logs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NULL DEFAULT NULL,
            actor_type ENUM('ptk', 'student') NOT NULL,
            actor_id INT NOT NULL,
            tanggal DATE NOT NULL,
            subuh TINYINT(1) NOT NULL DEFAULT 0,
            subuh_loc ENUM('masjid', 'gsg', 'rumah') NULL DEFAULT NULL,
            dzuhur TINYINT(1) NOT NULL DEFAULT 0,
            dzuhur_loc ENUM('masjid', 'gsg', 'rumah') NULL DEFAULT NULL,
            ashar TINYINT(1) NOT NULL DEFAULT 0,
            ashar_loc ENUM('masjid', 'gsg', 'rumah') NULL DEFAULT NULL,
            maghrib TINYINT(1) NOT NULL DEFAULT 0,
            maghrib_loc ENUM('masjid', 'gsg', 'rumah') NULL DEFAULT NULL,
            isya TINYINT(1) NOT NULL DEFAULT 0,
            isya_loc ENUM('masjid', 'gsg', 'rumah') NULL DEFAULT NULL,
            tilawah TINYINT(1) NOT NULL DEFAULT 0,
            tilawah_surah VARCHAR(160) NULL DEFAULT NULL,
            dzikir TINYINT(1) NOT NULL DEFAULT 0,
            tadabbur TINYINT(1) NOT NULL DEFAULT 0,
            catatan VARCHAR(255) NULL DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_ibadah_actor_date (actor_type, actor_id, tanggal),
            KEY idx_ibadah_tanggal (tanggal),
            KEY idx_ibadah_actor (actor_type, actor_id),
            KEY idx_ibadah_ay (academic_year_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Defensive check for users.jenis_kelamin
    try {
        $col = $pdo->query("SHOW COLUMNS FROM users LIKE 'jenis_kelamin'")->fetch();
        if (!$col) {
            $pdo->exec("ALTER TABLE users ADD COLUMN jenis_kelamin ENUM('L','P') NULL DEFAULT NULL AFTER nama_lengkap");
        }
    } catch (Exception $e) {
        // Ignore if insufficient privileges or already exists
    }

    // Defensive check for any missing/older columns on existing acad_ibadah_logs tables
    try {
        $colRows = $pdo->query("SHOW COLUMNS FROM acad_ibadah_logs")->fetchAll(PDO::FETCH_ASSOC);
        $colMap = [];
        foreach ($colRows ?: [] as $cr) {
            $colMap[$cr['Field']] = $cr;
        }
        $alterDefs = [
            'academic_year_id' => "INT NULL DEFAULT NULL",
            'subuh_loc'        => "ENUM('masjid','gsg','rumah') NULL DEFAULT NULL",
            'dzuhur_loc'       => "ENUM('masjid','gsg','rumah') NULL DEFAULT NULL",
            'ashar_loc'        => "ENUM('masjid','gsg','rumah') NULL DEFAULT NULL",
            'maghrib_loc'      => "ENUM('masjid','gsg','rumah') NULL DEFAULT NULL",
            'isya_loc'         => "ENUM('masjid','gsg','rumah') NULL DEFAULT NULL",
            'tilawah'          => "TINYINT(1) NOT NULL DEFAULT 0",
            'tilawah_surah'    => "VARCHAR(160) NULL DEFAULT NULL",
            'dzikir'           => "TINYINT(1) NOT NULL DEFAULT 0",
            'tadabbur'         => "TINYINT(1) NOT NULL DEFAULT 0",
            'is_haid'          => "TINYINT(1) NOT NULL DEFAULT 0",
            'annisa_catatan'   => "VARCHAR(255) NULL DEFAULT NULL",
            'catatan'          => "VARCHAR(255) NULL DEFAULT NULL",
        ];
        foreach ($alterDefs as $cname => $cdef) {
            if (!isset($colMap[$cname])) {
                $pdo->exec("ALTER TABLE acad_ibadah_logs ADD COLUMN `{$cname}` {$cdef}");
            } elseif (substr($cname, -4) === '_loc') {
                $curType = strtolower((string)($colMap[$cname]['Type'] ?? ''));
                if (strpos($curType, "'gsg'") === false) {
                    $pdo->exec("ALTER TABLE acad_ibadah_logs MODIFY COLUMN `{$cname}` ENUM('masjid','gsg','rumah') NULL DEFAULT NULL");
                }
            }
        }
    } catch (Exception $e) {
        // Ignore if insufficient privileges
    }
}

function ibadah_safe_substr(string $str, int $len): string
{
    return function_exists('mb_substr') ? mb_substr($str, 0, $len) : substr($str, 0, $len);
}

/**
 * Normalize gender string to 'L' or 'P'. Defaults to 'L' if unknown.
 */
function ibadah_normalize_gender($raw): string
{
    $v = strtoupper(trim((string)$raw));
    if ($v === 'P' || strpos($v, 'PEREMPUAN') !== false || strpos($v, 'WANITA') !== false || $v === 'F' || $v === 'FEMALE') {
        return 'P';
    }
    return 'L';
}

/**
 * Default prayer location based on gender:
 * Perempuan -> 'rumah', Laki-laki -> 'masjid'
 */
function ibadah_default_location(string $gender): string
{
    return $gender === 'P' ? 'rumah' : 'masjid';
}

/**
 * Validate YYYY-MM-DD date string; fallback to today.
 */
function ibadah_normalize_date($raw, ?string $fallback = null): string
{
    $val = trim((string)$raw);
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $val)) {
        $ts = strtotime($val);
        if ($ts !== false && date('Y-m-d', $ts) === $val) {
            return $val;
        }
    }
    return $fallback ?? date('Y-m-d');
}

/**
 * Active academic year ID helper.
 */
function ibadah_active_year_id(): ?int
{
    $ay = get_active_academic_year();
    return !empty($ay['id']) ? (int)$ay['id'] : null;
}

/**
 * Safely read PTK gender from users table.
 */
function ibadah_get_ptk_gender(PDO $pdo, int $userId): string
{
    try {
        $st = $pdo->prepare("SELECT jenis_kelamin FROM users WHERE id = ? LIMIT 1");
        $st->execute([$userId]);
        $jk = $st->fetchColumn();
        return ibadah_normalize_gender($jk);
    } catch (Exception $e) {
        return 'L';
    }
}

/**
 * Format a raw log row (or empty day) into a clean checklist payload.
 */
function ibadah_format_entry(?array $row, string $tanggal, string $gender): array
{
    $defaultLoc = ibadah_default_location($gender);
    $sholatCount = 0;
    $masjidCount = 0;
    $gsgCount = 0;
    $rumahCount = 0;
    $out = [
        'id' => $row ? (int)$row['id'] : null,
        'tanggal' => $tanggal,
        'filled' => $row !== null,
        'jenis_kelamin' => $gender,
        'default_location' => $defaultLoc,
    ];

    foreach (IBADAH_PRAYERS as $p) {
        $checked = $row ? ((int)$row[$p] === 1) : false;
        $rawLoc = $row ? strtolower(trim((string)($row[$p . '_loc'] ?? ''))) : '';
        $loc = $checked
            ? (in_array($rawLoc, IBADAH_LOCATIONS, true) ? $rawLoc : $defaultLoc)
            : $defaultLoc;
        $out[$p] = $checked ? 1 : 0;
        $out[$p . '_loc'] = $checked ? $loc : null;
        $out[$p . '_display_loc'] = $loc;

        if ($checked) {
            $sholatCount++;
            if ($loc === 'masjid') {
                $masjidCount++;
            } elseif ($loc === 'gsg') {
                $gsgCount++;
            } else {
                $rumahCount++;
            }
        }
    }

    $amalanCount = 0;
    foreach (IBADAH_AMALAN as $a) {
        $val = $row ? ((int)$row[$a] === 1 ? 1 : 0) : 0;
        $out[$a] = $val;
        $amalanCount += $val;
    }

    $isHaid = ($gender === 'P' && $row && !empty($row['is_haid'])) ? 1 : 0;
    $maxScore = $isHaid ? 2 : 8;
    $totalScore = $isHaid ? ((int)$out['dzikir'] + (int)$out['tadabbur']) : ($sholatCount + $amalanCount);
    $out['is_haid'] = $isHaid;
    $out['annisa_catatan'] = $row ? (string)($row['annisa_catatan'] ?? '') : '';
    $out['tilawah_surah'] = $row ? (string)($row['tilawah_surah'] ?? '') : '';
    $out['catatan'] = $row ? (string)($row['catatan'] ?? '') : '';
    $out['sholat_count'] = $sholatCount;
    $out['masjid_count'] = $masjidCount;
    $out['gsg_count'] = $gsgCount;
    $out['rumah_count'] = $rumahCount;
    $out['amalan_count'] = $amalanCount;
    $out['total_score'] = $totalScore;
    $out['max_score'] = $maxScore;
    $out['progress_pct'] = $maxScore > 0 ? (int)round(($totalScore / $maxScore) * 100) : 0;
    $out['updated_at'] = $row ? ($row['updated_at'] ?? null) : null;

    return $out;
}

/**
 * Fetch single actor's daily checklist + current-month summary + recent history.
 */
function ibadah_get_actor_dashboard(PDO $pdo, string $actorType, int $actorId, string $tanggal, string $gender): array
{
    ibadah_ensure_schema($pdo);
    $tanggal = ibadah_normalize_date($tanggal);

    // Selected date entry
    $st = $pdo->prepare("
        SELECT * FROM acad_ibadah_logs
        WHERE actor_type = ? AND actor_id = ? AND tanggal = ?
        LIMIT 1
    ");
    $st->execute([$actorType, $actorId, $tanggal]);
    $row = $st->fetch(PDO::FETCH_ASSOC) ?: null;
    $entry = ibadah_format_entry($row, $tanggal, $gender);

    // Month summary for month of selected date
    $monthStart = substr($tanggal, 0, 7) . '-01';
    $monthEnd = date('Y-m-t', strtotime($monthStart));
    $stM = $pdo->prepare("
        SELECT * FROM acad_ibadah_logs
        WHERE actor_type = ? AND actor_id = ? AND tanggal BETWEEN ? AND ?
        ORDER BY tanggal DESC
    ");
    $stM->execute([$actorType, $actorId, $monthStart, $monthEnd]);
    $monthRows = $stM->fetchAll(PDO::FETCH_ASSOC);

    $summary = [
        'bulan' => substr($tanggal, 0, 7),
        'hari_mengisi' => 0,
        'total_sholat' => 0,
        'total_masjid' => 0,
        'total_gsg' => 0,
        'total_rumah' => 0,
        'total_tilawah' => 0,
        'total_dzikir' => 0,
        'total_tadabbur' => 0,
        'rata_skor_pct' => 0,
    ];
    $totalPctSum = 0;
    foreach ($monthRows as $mr) {
        $f = ibadah_format_entry($mr, $mr['tanggal'], $gender);
        $summary['hari_mengisi']++;
        $summary['total_sholat'] += $f['sholat_count'];
        $summary['total_masjid'] += $f['masjid_count'];
        $summary['total_gsg'] += $f['gsg_count'];
        $summary['total_rumah'] += $f['rumah_count'];
        $summary['total_tilawah'] += $f['tilawah'];
        $summary['total_dzikir'] += $f['dzikir'];
        $summary['total_tadabbur'] += $f['tadabbur'];
        $totalPctSum += $f['progress_pct'];
    }
    if ($summary['hari_mengisi'] > 0) {
        $summary['rata_skor_pct'] = (int)round($totalPctSum / $summary['hari_mengisi']);
    }

    // Last 14 records history
    $stH = $pdo->prepare("
        SELECT * FROM acad_ibadah_logs
        WHERE actor_type = ? AND actor_id = ?
        ORDER BY tanggal DESC
        LIMIT 14
    ");
    $stH->execute([$actorType, $actorId]);
    $history = [];
    foreach ($stH->fetchAll(PDO::FETCH_ASSOC) as $hr) {
        $history[] = ibadah_format_entry($hr, $hr['tanggal'], $gender);
    }

    return [
        'today' => date('Y-m-d'),
        'tanggal' => $tanggal,
        'jenis_kelamin' => $gender,
        'default_location' => ibadah_default_location($gender),
        'entry' => $entry,
        'summary' => $summary,
        'history' => $history,
    ];
}

/**
 * Save or update an actor's daily ibadah checklist.
 */
function ibadah_save_entry(PDO $pdo, string $actorType, int $actorId, string $gender, array $input): array
{
    ibadah_ensure_schema($pdo);
    $tanggal = ibadah_normalize_date($input['tanggal'] ?? date('Y-m-d'));
    if ($tanggal > date('Y-m-d')) {
        json_response(400, false, 'Tidak dapat mengisi checklist ibadah untuk tanggal yang akan datang.');
    }

    $defaultLoc = ibadah_default_location($gender);
    $vals = [];
    foreach (IBADAH_PRAYERS as $p) {
        $checked = !empty($input[$p]) ? 1 : 0;
        $rawLoc = strtolower(trim((string)($input[$p . '_loc'] ?? '')));
        if ($checked === 1) {
            $loc = in_array($rawLoc, IBADAH_LOCATIONS, true) ? $rawLoc : $defaultLoc;
        } else {
            $loc = null;
        }
        $vals[$p] = $checked;
        $vals[$p . '_loc'] = $loc;
    }

    foreach (IBADAH_AMALAN as $a) {
        $vals[$a] = !empty($input[$a]) ? 1 : 0;
    }

    $tilawahSurah = ibadah_safe_substr(trim((string)($input['tilawah_surah'] ?? '')), 160);
    if ($vals['tilawah'] === 0) {
        $tilawahSurah = '';
    }
    $isHaid = ($gender === 'P' && !empty($input['is_haid'])) ? 1 : 0;
    $annisaCatatan = ($isHaid === 1) ? ibadah_safe_substr(trim((string)($input['annisa_catatan'] ?? '')), 255) : '';
    if ($isHaid === 1) {
        foreach (IBADAH_PRAYERS as $p) {
            $vals[$p] = 0;
            $vals[$p . '_loc'] = null;
        }
        $vals['tilawah'] = 0;
        $tilawahSurah = '';
    }
    $catatan = ibadah_safe_substr(trim((string)($input['catatan'] ?? '')), 255);
    $ayId = ibadah_active_year_id();

    $stmt = $pdo->prepare("
        INSERT INTO acad_ibadah_logs (
            academic_year_id, actor_type, actor_id, tanggal,
            subuh, subuh_loc, dzuhur, dzuhur_loc, ashar, ashar_loc, maghrib, maghrib_loc, isya, isya_loc,
            tilawah, tilawah_surah, dzikir, tadabbur, is_haid, annisa_catatan, catatan
        ) VALUES (
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?
        )
        ON DUPLICATE KEY UPDATE
            academic_year_id = COALESCE(VALUES(academic_year_id), academic_year_id),
            subuh = VALUES(subuh),
            subuh_loc = VALUES(subuh_loc),
            dzuhur = VALUES(dzuhur),
            dzuhur_loc = VALUES(dzuhur_loc),
            ashar = VALUES(ashar),
            ashar_loc = VALUES(ashar_loc),
            maghrib = VALUES(maghrib),
            maghrib_loc = VALUES(maghrib_loc),
            isya = VALUES(isya),
            isya_loc = VALUES(isya_loc),
            tilawah = VALUES(tilawah),
            tilawah_surah = VALUES(tilawah_surah),
            dzikir = VALUES(dzikir),
            tadabbur = VALUES(tadabbur),
            is_haid = VALUES(is_haid),
            annisa_catatan = VALUES(annisa_catatan),
            catatan = VALUES(catatan)
    ");
    $stmt->execute([
        $ayId,
        $actorType,
        $actorId,
        $tanggal,
        $vals['subuh'],
        $vals['subuh_loc'],
        $vals['dzuhur'],
        $vals['dzuhur_loc'],
        $vals['ashar'],
        $vals['ashar_loc'],
        $vals['maghrib'],
        $vals['maghrib_loc'],
        $vals['isya'],
        $vals['isya_loc'],
        $vals['tilawah'],
        $tilawahSurah !== '' ? $tilawahSurah : null,
        $vals['dzikir'],
        $vals['tadabbur'],
        $isHaid,
        $annisaCatatan !== '' ? $annisaCatatan : null,
        $catatan !== '' ? $catatan : null
    ]);

    return ibadah_get_actor_dashboard($pdo, $actorType, $actorId, $tanggal, $gender);
}

/**
 * Build full E-Academic Laporan Ibadah dataset (Data Ibadah, Rekap, Matrix, Summary).
 */
function ibadah_build_academic_report(PDO $pdo, array $opts = []): array
{
    ibadah_ensure_schema($pdo);

    $today = date('Y-m-d');
    $tanggalAwal = ibadah_normalize_date($opts['tanggal_awal'] ?? date('Y-m-01'), date('Y-m-01'));
    $tanggalAkhir = ibadah_normalize_date($opts['tanggal_akhir'] ?? $today, $today);
    if ($tanggalAwal > $tanggalAkhir) {
        $tmp = $tanggalAwal;
        $tanggalAwal = $tanggalAkhir;
        $tanggalAkhir = $tmp;
    }

    $tipe = strtolower(trim((string)($opts['tipe'] ?? 'all'))); // all | student | ptk
    if (!in_array($tipe, ['all', 'student', 'ptk'], true)) {
        $tipe = 'all';
    }
    $kelas = trim((string)($opts['kelas'] ?? ''));
    $q = trim((string)($opts['q'] ?? ''));
    $scope = strtolower(trim((string)($opts['scope'] ?? 'all'))); // all | homeroom | self
    $allowedClasses = is_array($opts['allowed_classes'] ?? null) ? array_values(array_unique(array_filter(array_map('trim', $opts['allowed_classes'])))) : [];
    $selfUserId = (int)($opts['self_user_id'] ?? 0);

    // Enforce RBAC scope
    if ($scope === 'homeroom') {
        $tipe = 'student';
        if ($kelas !== '' && !in_array($kelas, $allowedClasses, true)) {
            $kelas = $allowedClasses[0] ?? '__NONE__';
        }
    } elseif ($scope === 'self') {
        $tipe = 'ptk';
        $kelas = '';
    }

    // Build list of dates in range (max 62 days for matrix sanity)
    $dates = [];
    $curTs = strtotime($tanggalAwal);
    $endTs = strtotime($tanggalAkhir);
    $daysCount = 0;
    while ($curTs <= $endTs && $daysCount < 62) {
        $dates[] = date('Y-m-d', $curTs);
        $curTs = strtotime('+1 day', $curTs);
        $daysCount++;
    }
    $totalHariRentang = max(1, count($dates));

    $ayId = ibadah_active_year_id();

    // Available classes for dropdown
    $classes = [];
    if ($scope === 'homeroom') {
        $classes = $allowedClasses;
    } elseif ($scope !== 'self') {
        $sqlC = "SELECT DISTINCT kelas FROM students WHERE status = 1 AND kelas IS NOT NULL AND kelas != ''";
        $paramsC = [];
        if ($ayId) {
            $sqlC .= " AND academic_year_id = ?";
            $paramsC[] = $ayId;
        }
        $sqlC .= " ORDER BY kelas ASC";
        $stC = $pdo->prepare($sqlC);
        $stC->execute($paramsC);
        $classes = $stC->fetchAll(PDO::FETCH_COLUMN);
    }

    // Load matching actors (students + ptk) so Rekap & Matrix show everyone matching the filter
    $actors = []; // key: "student:123" or "ptk:45"

    if ($tipe === 'all' || $tipe === 'student') {
        if ($scope === 'homeroom' && empty($allowedClasses)) {
            // No homeroom class assigned -> no students
        } else {
            $wS = ["status = 1", "(status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')"];
            $pS = [];
            if ($ayId) {
                $wS[] = "academic_year_id = ?";
                $pS[] = $ayId;
            }
            if ($scope === 'homeroom') {
                $ph = implode(',', array_fill(0, count($allowedClasses), '?'));
                $wS[] = "kelas IN ($ph)";
                foreach ($allowedClasses as $ac) {
                    $pS[] = $ac;
                }
            }
            if ($kelas !== '' && $kelas !== '__NONE__') {
                $wS[] = "kelas = ?";
                $pS[] = $kelas;
            } elseif ($kelas === '__NONE__') {
                $wS[] = "1 = 0";
            }
            if ($q !== '') {
                $like = '%' . $q . '%';
                $wS[] = "(nama LIKE ? OR nis LIKE ? OR kelas LIKE ?)";
                array_push($pS, $like, $like, $like);
            }
            $stS = $pdo->prepare("
                SELECT id, nis, nama, kelas, jenis_kelamin
                FROM students
                WHERE " . implode(' AND ', $wS) . "
                ORDER BY kelas ASC, nama ASC
            ");
            $stS->execute($pS);
            foreach ($stS->fetchAll(PDO::FETCH_ASSOC) as $s) {
                $key = 'student:' . (int)$s['id'];
                $actors[$key] = [
                    'actor_key' => $key,
                    'actor_type' => 'student',
                    'actor_label' => 'Murid',
                    'actor_id' => (int)$s['id'],
                    'identifier' => (string)($s['nis'] ?? ''),
                    'nama' => (string)$s['nama'],
                    'group_label' => (string)($s['kelas'] ?? '-'),
                    'jenis_kelamin' => ibadah_normalize_gender($s['jenis_kelamin'] ?? 'L'),
                ];
            }
        }
    }

    if ($tipe === 'all' || $tipe === 'ptk') {
        $wP = ["status = 1", "role = 'guru'"];
        $pP = [];
        if ($scope === 'self') {
            $wP[] = "id = ?";
            $pP[] = $selfUserId;
        }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $wP[] = "(nama_lengkap LIKE ? OR username LIKE ? OR jabatan LIKE ?)";
            array_push($pP, $like, $like, $like);
        }
        $stP = $pdo->prepare("
            SELECT id, username, nama_lengkap, jenis_kelamin, jabatan, tupoksi
            FROM users
            WHERE " . implode(' AND ', $wP) . "
            ORDER BY nama_lengkap ASC
        ");
        $stP->execute($pP);
        foreach ($stP->fetchAll(PDO::FETCH_ASSOC) as $u) {
            $key = 'ptk:' . (int)$u['id'];
            $actors[$key] = [
                'actor_key' => $key,
                'actor_type' => 'ptk',
                'actor_label' => 'PTK',
                'actor_id' => (int)$u['id'],
                'identifier' => (string)($u['username'] ?? ''),
                'nama' => (string)$u['nama_lengkap'],
                'group_label' => trim((string)($u['jabatan'] ?: $u['tupoksi'] ?: 'PTK')),
                'jenis_kelamin' => ibadah_normalize_gender($u['jenis_kelamin'] ?? 'L'),
            ];
        }
    }

    // Fetch all logs within date range
    $logWhere = ["tanggal BETWEEN ? AND ?"];
    $logParams = [$tanggalAwal, $tanggalAkhir];
    if ($tipe !== 'all') {
        $logWhere[] = "actor_type = ?";
        $logParams[] = $tipe;
    }
    $stL = $pdo->prepare("
        SELECT * FROM acad_ibadah_logs
        WHERE " . implode(' AND ', $logWhere) . "
        ORDER BY tanggal DESC, id DESC
    ");
    $stL->execute($logParams);
    $allLogs = $stL->fetchAll(PDO::FETCH_ASSOC);

    // Prepare containers
    $dataRows = [];
    $rekapMap = [];
    $matrixCells = []; // actor_key => [ tanggal => cell ]

    foreach ($actors as $key => $a) {
        $rekapMap[$key] = [
            'actor_key' => $key,
            'actor_type' => $a['actor_type'],
            'actor_label' => $a['actor_label'],
            'actor_id' => $a['actor_id'],
            'identifier' => $a['identifier'],
            'nama' => $a['nama'],
            'group_label' => $a['group_label'],
            'jenis_kelamin' => $a['jenis_kelamin'],
            'hari_mengisi' => 0,
            'total_sholat' => 0,
            'sholat_subuh' => 0,
            'sholat_dzuhur' => 0,
            'sholat_ashar' => 0,
            'sholat_maghrib' => 0,
            'sholat_isya' => 0,
            'total_masjid' => 0,
            'total_gsg' => 0,
            'total_rumah' => 0,
            'total_tilawah' => 0,
            'total_dzikir' => 0,
            'total_tadabbur' => 0,
            'hari_haid' => 0,
            'total_max_skor' => 0,
            'total_skor' => 0,
            'persentase' => 0,
        ];
        $matrixCells[$key] = [];
    }

    $summary = [
        'total_peserta' => count($actors),
        'pengisi_aktif' => 0,
        'total_entri' => 0,
        'total_sholat' => 0,
        'total_masjid' => 0,
        'total_gsg' => 0,
        'total_rumah' => 0,
        'total_tilawah' => 0,
        'total_dzikir' => 0,
        'total_tadabbur' => 0,
        'rata_capaian_pct' => 0,
    ];

    foreach ($allLogs as $log) {
        $key = $log['actor_type'] . ':' . (int)$log['actor_id'];
        if (!isset($actors[$key])) {
            continue;
        }
        $a = $actors[$key];
        $f = ibadah_format_entry($log, $log['tanggal'], $a['jenis_kelamin']);

        $dataRows[] = [
            'id' => $f['id'],
            'tanggal' => $log['tanggal'],
            'actor_type' => $a['actor_type'],
            'actor_label' => $a['actor_label'],
            'actor_id' => $a['actor_id'],
            'identifier' => $a['identifier'],
            'nama' => $a['nama'],
            'group_label' => $a['group_label'],
            'jenis_kelamin' => $a['jenis_kelamin'],
            'subuh' => $f['subuh'],
            'subuh_loc' => $f['subuh_loc'],
            'dzuhur' => $f['dzuhur'],
            'dzuhur_loc' => $f['dzuhur_loc'],
            'ashar' => $f['ashar'],
            'ashar_loc' => $f['ashar_loc'],
            'maghrib' => $f['maghrib'],
            'maghrib_loc' => $f['maghrib_loc'],
            'isya' => $f['isya'],
            'isya_loc' => $f['isya_loc'],
            'tilawah' => $f['tilawah'],
            'tilawah_surah' => $f['tilawah_surah'],
            'dzikir' => $f['dzikir'],
            'tadabbur' => $f['tadabbur'],
            'is_haid' => $f['is_haid'],
            'annisa_catatan' => $f['annisa_catatan'],
            'catatan' => $f['catatan'],
            'sholat_count' => $f['sholat_count'],
            'masjid_count' => $f['masjid_count'],
            'gsg_count' => $f['gsg_count'],
            'rumah_count' => $f['rumah_count'],
            'total_score' => $f['total_score'],
            'max_score' => $f['max_score'],
            'progress_pct' => $f['progress_pct'],
        ];

        $r = &$rekapMap[$key];
        $r['hari_mengisi']++;
        $r['total_sholat'] += $f['sholat_count'];
        $r['sholat_subuh'] += $f['subuh'];
        $r['sholat_dzuhur'] += $f['dzuhur'];
        $r['sholat_ashar'] += $f['ashar'];
        $r['sholat_maghrib'] += $f['maghrib'];
        $r['sholat_isya'] += $f['isya'];
        $r['total_masjid'] += $f['masjid_count'];
        $r['total_gsg'] += $f['gsg_count'];
        $r['total_rumah'] += $f['rumah_count'];
        $r['total_tilawah'] += $f['tilawah'];
        $r['total_dzikir'] += $f['dzikir'];
        $r['total_tadabbur'] += $f['tadabbur'];
        if (!empty($f['is_haid'])) {
            $r['hari_haid']++;
        }
        $r['total_max_skor'] += $f['max_score'];
        $r['total_skor'] += $f['total_score'];
        unset($r);

        $matrixCells[$key][$log['tanggal']] = [
            's' => $f['sholat_count'],
            'm' => $f['masjid_count'],
            'g' => $f['gsg_count'],
            'r' => $f['rumah_count'],
            't' => $f['tilawah'],
            'ts' => $f['tilawah_surah'],
            'd' => $f['dzikir'],
            'b' => $f['tadabbur'],
            'h' => $f['is_haid'],
            'sc' => $f['total_score'],
            'mx' => $f['max_score'],
            'pct' => $f['progress_pct'],
        ];

        $summary['total_entri']++;
        $summary['total_sholat'] += $f['sholat_count'];
        $summary['total_masjid'] += $f['masjid_count'];
        $summary['total_gsg'] += $f['gsg_count'];
        $summary['total_rumah'] += $f['rumah_count'];
        $summary['total_tilawah'] += $f['tilawah'];
        $summary['total_dzikir'] += $f['dzikir'];
        $summary['total_tadabbur'] += $f['tadabbur'];
    }

    // Sort dataRows by tanggal DESC, group_label ASC, nama ASC
    usort($dataRows, static function ($x, $y) {
        $c = strcmp($y['tanggal'], $x['tanggal']);
        if ($c !== 0) return $c;
        $c = strcasecmp($x['group_label'], $y['group_label']);
        if ($c !== 0) return $c;
        return strcasecmp($x['nama'], $y['nama']);
    });

    // Finalize Rekap percentages & Matrix rows
    $rekapList = [];
    $matrixRows = [];
    $pctSum = 0;
    $maxPossibleScore = $totalHariRentang * 8;

    foreach ($rekapMap as $key => $r) {
        if ($r['hari_mengisi'] > 0) {
            $summary['pengisi_aktif']++;
        }
        $nonFilledDays = max(0, $totalHariRentang - $r['hari_mengisi']);
        $actorMaxPossible = ($r['total_max_skor'] > 0 ? $r['total_max_skor'] : 0) + ($nonFilledDays * 8);
        if ($actorMaxPossible <= 0) {
            $actorMaxPossible = $maxPossibleScore;
        }
        $r['persentase'] = $actorMaxPossible > 0
            ? (int)round(($r['total_skor'] / $actorMaxPossible) * 100)
            : 0;
        $pctSum += $r['persentase'];
        $rekapList[] = $r;

        $matrixRows[] = [
            'actor_key' => $key,
            'actor_type' => $r['actor_type'],
            'actor_label' => $r['actor_label'],
            'identifier' => $r['identifier'],
            'nama' => $r['nama'],
            'group_label' => $r['group_label'],
            'jenis_kelamin' => $r['jenis_kelamin'],
            'hari_mengisi' => $r['hari_mengisi'],
            'total_sholat' => $r['total_sholat'],
            'total_masjid' => $r['total_masjid'],
            'total_gsg' => $r['total_gsg'],
            'total_rumah' => $r['total_rumah'],
            'total_tilawah' => $r['total_tilawah'],
            'total_dzikir' => $r['total_dzikir'],
            'total_tadabbur' => $r['total_tadabbur'],
            'persentase' => $r['persentase'],
            'cells' => $matrixCells[$key] ?? [],
        ];
    }

    if ($summary['total_peserta'] > 0) {
        $summary['rata_capaian_pct'] = (int)round($pctSum / $summary['total_peserta']);
    }

    return [
        'filters' => [
            'tanggal_awal' => $tanggalAwal,
            'tanggal_akhir' => $tanggalAkhir,
            'tipe' => $tipe,
            'kelas' => $kelas,
            'q' => $q,
            'scope' => $scope,
            'total_hari' => $totalHariRentang,
        ],
        'classes' => $classes,
        'dates' => $dates,
        'summary' => $summary,
        'data' => $dataRows,
        'rekap' => $rekapList,
        'matrix' => $matrixRows,
    ];
}

/**
 * Build Laporan Annisa' (Haid / Uzur Syar'i) for female PTK & female Students.
 * Flags > 15 haid days in range as potential Istihadhah.
 */
function ibadah_build_annisa_report(PDO $pdo, array $opts = []): array
{
    ibadah_ensure_schema($pdo);

    $tanggalAwal = ibadah_normalize_date($opts['tanggal_awal'] ?? date('Y-m-01'));
    $tanggalAkhir = ibadah_normalize_date($opts['tanggal_akhir'] ?? date('Y-m-d'));
    if ($tanggalAkhir < $tanggalAwal) {
        $tmp = $tanggalAwal;
        $tanggalAwal = $tanggalAkhir;
        $tanggalAkhir = $tmp;
    }

    $tipe = in_array($opts['tipe'] ?? 'all', ['all', 'student', 'ptk'], true) ? ($opts['tipe'] ?? 'all') : 'all';
    $kelas = trim((string)($opts['kelas'] ?? ''));
    $q = strtolower(trim((string)($opts['q'] ?? '')));
    $scope = $opts['scope'] ?? 'all';
    $allowedClasses = $opts['allowed_classes'] ?? [];
    $selfUserId = (int)($opts['self_user_id'] ?? 0);

    $dates = [];
    $cur = new DateTime($tanggalAwal);
    $end = new DateTime($tanggalAkhir);
    $guard = 0;
    while ($cur <= $end && $guard < 62) {
        $dates[] = $cur->format('Y-m-d');
        $cur->modify('+1 day');
        $guard++;
    }

    $participants = [];
    $classes = [];
    $ayId = ibadah_active_year_id();

    if ($tipe === 'all' || $tipe === 'student') {
        $sw = "status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND (UPPER(TRIM(COALESCE(jenis_kelamin,''))) LIKE 'P%' OR UPPER(TRIM(COALESCE(jenis_kelamin,''))) IN ('PEREMPUAN','WANITA','F','FEMALE'))";
        $sp = [];
        if ($ayId) {
            $sw .= " AND academic_year_id = ?";
            $sp[] = $ayId;
        }
        if ($scope === 'homeroom' && !empty($allowedClasses)) {
            $ph = implode(',', array_fill(0, count($allowedClasses), '?'));
            $sw .= " AND kelas IN ($ph)";
            $sp = array_merge($sp, $allowedClasses);
        } elseif ($scope === 'homeroom' && empty($allowedClasses)) {
            $sw .= " AND 1=0";
        }
        $stS = $pdo->prepare("SELECT id, nis, nama, kelas, jenis_kelamin FROM students WHERE $sw ORDER BY kelas ASC, nama ASC");
        $stS->execute($sp);
        foreach ($stS->fetchAll(PDO::FETCH_ASSOC) as $s) {
            $kls = trim((string)($s['kelas'] ?? ''));
            if ($kls !== '' && !in_array($kls, $classes, true)) $classes[] = $kls;
            if ($kelas !== '' && strcasecmp($kls, $kelas) !== 0) continue;
            $nm = (string)($s['nama'] ?? '');
            if ($q !== '' && strpos(strtolower($nm), $q) === false && strpos(strtolower((string)($s['nis'] ?? '')), $q) === false) continue;
            $participants['student:' . (int)$s['id']] = [
                'actor_type' => 'student',
                'actor_id' => (int)$s['id'],
                'identifier' => (string)($s['nis'] ?? ''),
                'nama' => $nm,
                'group_label' => $kls !== '' ? $kls : 'Murid',
            ];
        }
    }

    if ($tipe === 'all' || $tipe === 'ptk') {
        $pw = "role = 'guru' AND status = 1 AND (UPPER(TRIM(COALESCE(jenis_kelamin,''))) LIKE 'P%' OR UPPER(TRIM(COALESCE(jenis_kelamin,''))) IN ('PEREMPUAN','WANITA','F','FEMALE'))";
        $pp = [];
        if ($scope === 'self' && $selfUserId > 0) {
            $pw .= " AND id = ?";
            $pp[] = $selfUserId;
        }
        $stP = $pdo->prepare("SELECT id, username, nama_lengkap, kategori_ptk FROM users WHERE $pw ORDER BY nama_lengkap ASC");
        $stP->execute($pp);
        foreach ($stP->fetchAll(PDO::FETCH_ASSOC) as $u) {
            $nm = (string)($u['nama_lengkap'] ?? $u['username']);
            if ($q !== '' && strpos(strtolower($nm), $q) === false && strpos(strtolower((string)$u['username']), $q) === false) continue;
            if ($kelas !== '') continue;
            $participants['ptk:' . (int)$u['id']] = [
                'actor_type' => 'ptk',
                'actor_id' => (int)$u['id'],
                'identifier' => (string)($u['username'] ?? ''),
                'nama' => $nm,
                'group_label' => trim((string)($u['kategori_ptk'] ?? '')) ?: 'PTK',
            ];
        }
    }

    sort($classes);

    $stLogs = $pdo->prepare("
        SELECT actor_type, actor_id, tanggal, is_haid, annisa_catatan, dzikir, tadabbur, catatan
        FROM acad_ibadah_logs
        WHERE tanggal BETWEEN ? AND ? AND is_haid = 1
        ORDER BY tanggal ASC
    ");
    $stLogs->execute([$tanggalAwal, $tanggalAkhir]);

    $dataRows = [];
    $byActor = [];
    foreach ($stLogs->fetchAll(PDO::FETCH_ASSOC) as $lr) {
        $key = $lr['actor_type'] . ':' . (int)$lr['actor_id'];
        if (!isset($participants[$key])) continue;
        $p = $participants[$key];
        $byActor[$key][$lr['tanggal']] = true;
        $dataRows[] = [
            'actor_type' => $p['actor_type'],
            'actor_id' => $p['actor_id'],
            'identifier' => $p['identifier'],
            'nama' => $p['nama'],
            'group_label' => $p['group_label'],
            'tanggal' => $lr['tanggal'],
            'dzikir' => (int)$lr['dzikir'],
            'tadabbur' => (int)$lr['tadabbur'],
            'annisa_catatan' => (string)($lr['annisa_catatan'] ?? $lr['catatan'] ?? ''),
        ];
    }

    $rekapList = [];
    $matrixRows = [];
    $totalFlagged = 0;
    $totalHaidDays = 0;
    foreach ($participants as $key => $p) {
        $daysMap = $byActor[$key] ?? [];
        $cnt = count($daysMap);
        $totalHaidDays += $cnt;
        $isIstihadhah = $cnt > 15;
        if ($isIstihadhah) $totalFlagged++;

        $dateList = array_keys($daysMap);
        sort($dateList);

        $rekapList[] = [
            'actor_type' => $p['actor_type'],
            'actor_id' => $p['actor_id'],
            'identifier' => $p['identifier'],
            'nama' => $p['nama'],
            'group_label' => $p['group_label'],
            'total_hari_haid' => $cnt,
            'tanggal_pertama' => $cnt > 0 ? $dateList[0] : '-',
            'tanggal_terakhir' => $cnt > 0 ? $dateList[$cnt - 1] : '-',
            'flag_istihadhah' => $isIstihadhah,
        ];

        $cells = [];
        foreach ($dates as $dt) {
            $cells[$dt] = !empty($daysMap[$dt]) ? 1 : 0;
        }
        $matrixRows[] = [
            'actor_type' => $p['actor_type'],
            'actor_id' => $p['actor_id'],
            'identifier' => $p['identifier'],
            'nama' => $p['nama'],
            'group_label' => $p['group_label'],
            'total_hari_haid' => $cnt,
            'flag_istihadhah' => $isIstihadhah,
            'cells' => $cells,
        ];
    }

    usort($rekapList, static function ($a, $b) {
        if ($a['total_hari_haid'] !== $b['total_hari_haid']) return $b['total_hari_haid'] <=> $a['total_hari_haid'];
        return strcasecmp($a['nama'], $b['nama']);
    });

    return [
        'filters' => [
            'tanggal_awal' => $tanggalAwal,
            'tanggal_akhir' => $tanggalAkhir,
            'tipe' => $tipe,
            'kelas' => $kelas,
            'q' => $q,
        ],
        'classes' => $classes,
        'dates' => $dates,
        'summary' => [
            'total_perempuan' => count($participants),
            'total_melapor' => count($byActor),
            'total_hari_haid' => $totalHaidDays,
            'total_istihadhah_flag' => $totalFlagged,
        ],
        'data' => $dataRows,
        'rekap' => $rekapList,
        'matrix' => $matrixRows,
    ];
}
