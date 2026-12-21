<?php
/**
 * Shared E-Absen helpers for student/teacher PIN matching, machine role isolation,
 * unified time boundaries, machine attendance sync, and daily/range log partitioning.
 */
require_once __DIR__ . '/../../../api/config.php';

/**
 * Normalize flexible time string (e.g. "6:30", "06.30", "06:30:00") to HH:MM:SS.
 */
function eabsen_normalize_time_his(?string $raw, string $default): string {
    $str = trim((string)$raw);
    if ($str === '') {
        return $default;
    }
    $str = str_replace('.', ':', $str);
    if (preg_match('/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/', $str, $m)) {
        $h = (int)$m[1];
        $i = (int)$m[2];
        $s = isset($m[3]) ? (int)$m[3] : 0;
        if ($h >= 0 && $h <= 23 && $i >= 0 && $i <= 59 && $s >= 0 && $s <= 59) {
            return sprintf('%02d:%02d:%02d', $h, $i, $s);
        }
    }
    return $default;
}

/**
 * Validate a fingerprint machine timestamp (YYYY-MM-DD HH:MM:SS) and reject
 * malformed/epoch/0000-00-00 or exact 00:00:00 glitch rows.
 */
function eabsen_is_valid_timestamp(string $ts): bool {
    $ts = trim($ts);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/', $ts, $m)) {
        return false;
    }
    $y = (int)$m[1];
    $mo = (int)$m[2];
    $d = (int)$m[3];
    $h = (int)$m[4];
    $mi = (int)$m[5];
    $s = (int)$m[6];
    if ($y < 2020 || $y > 2100 || !checkdate($mo, $d, $y)) {
        return false;
    }
    if ($h > 23 || $mi > 59 || $s > 59) {
        return false;
    }
    if ($h === 0 && $mi === 0 && $s === 0) {
        return false;
    }
    return true;
}

/**
 * Single source of truth for Teacher/PTK attendance time boundaries.
 */
function eabsen_get_guru_time_settings(): array {
    $waktuTerlambat = eabsen_normalize_time_his(get_setting('waktu_terlambat_guru', '06:30:00'), '06:30:00');
    $waktuIstirahatMulai = eabsen_normalize_time_his(get_setting('waktu_istirahat_guru_mulai', '12:00:00'), '12:00:00');
    $waktuIstirahatSelesai = eabsen_normalize_time_his(get_setting('waktu_istirahat_guru_selesai', '13:00:00'), '13:00:00');
    $waktuPulang = eabsen_normalize_time_his(get_setting('waktu_pulang_guru', '15:30:00'), '15:30:00');
    $waktuPulangMulai = eabsen_normalize_time_his(get_setting('wa_guru_mulai_pulang', '13:00:00'), '13:00:00');
    $waCutoffMasuk = eabsen_normalize_time_his(get_setting('wa_guru_cutoff_masuk', '06:30:00'), '06:30:00');
    $waCutoffPulang = eabsen_normalize_time_his(get_setting('wa_guru_cutoff_pulang', '17:00:00'), '17:00:00');

    // Keep boundaries ordered: if istirahat_mulai > pulang_mulai, clamp istirahat_mulai to pulang_mulai
    if ($waktuIstirahatMulai > $waktuPulangMulai) {
        $waktuIstirahatMulai = $waktuPulangMulai;
    }

    return [
        'waktu_terlambat' => $waktuTerlambat,
        'waktu_istirahat_mulai' => $waktuIstirahatMulai,
        'waktu_istirahat_selesai' => $waktuIstirahatSelesai,
        'waktu_pulang' => $waktuPulang,
        'waktu_pulang_mulai' => $waktuPulangMulai,
        'wa_cutoff_masuk' => $waCutoffMasuk,
        'wa_cutoff_pulang' => $waCutoffPulang
    ];
}

/**
 * Single source of truth for Student attendance time boundaries.
 */
function eabsen_get_siswa_time_settings(): array {
    $waktuTerlambat = eabsen_normalize_time_his(get_setting('waktu_terlambat_siswa', '06:30:00'), '06:30:00');
    $waktuIstirahatMulai = eabsen_normalize_time_his(get_setting('waktu_istirahat_siswa_mulai', '09:30:00'), '09:30:00');
    $waktuIstirahatSelesai = eabsen_normalize_time_his(get_setting('waktu_istirahat_siswa_selesai', '10:15:00'), '10:15:00');
    $waktuPulangMulai = eabsen_normalize_time_his(get_setting('waktu_pulang_siswa_mulai', '13:30:00'), '13:30:00');
    $waktuPulang = eabsen_normalize_time_his(get_setting('waktu_pulang_siswa', '15:30:00'), '15:30:00');

    if ($waktuIstirahatMulai > $waktuPulangMulai) {
        $waktuIstirahatMulai = $waktuPulangMulai;
    }

    return [
        'waktu_terlambat' => $waktuTerlambat,
        'waktu_istirahat_mulai' => $waktuIstirahatMulai,
        'waktu_istirahat_selesai' => $waktuIstirahatSelesai,
        'waktu_pulang_mulai' => $waktuPulangMulai,
        'waktu_pulang' => $waktuPulang
    ];
}

/**
 * Check whether absen_mesin.peruntukan column exists (cached per request).
 */
function eabsen_has_peruntukan_column(): bool {
    static $hasCol = null;
    if ($hasCol !== null) {
        return $hasCol;
    }
    try {
        $cols = db()->query("SHOW COLUMNS FROM absen_mesin LIKE 'peruntukan'")->fetchAll();
        $hasCol = !empty($cols);
    } catch (Exception $e) {
        $hasCol = false;
    }
    return $hasCol;
}

/**
 * Clean a fingerprint PIN / student NIS by trimming whitespace and leading zeros.
 * Rejects empty strings, zero-only values, and non-numeric placeholders like '-' or 'N/A'.
 */
function eabsen_clean_pin(?string $raw): string {
    $s = trim((string)$raw);
    if ($s === '' || !preg_match('/\d/', $s)) {
        return '';
    }
    $clean = ltrim($s, '0');
    return ($clean !== '' && preg_match('/\d/', $clean)) ? $clean : '';
}

/**
 * Detect whether a saved manual row is actually a passively saved machine snapshot
 * (e.g. "Fingerprint: 06:12:00", "Hadir via Fingerprint", "Terlambat via Fingerprint")
 * rather than a deliberate manual override.
 */
function eabsen_is_passive_machine_override(?string $keterangan): bool {
    $ket = trim((string)$keterangan);
    if ($ket === '') {
        return false;
    }
    return stripos($ket, 'Fingerprint:') === 0
        || stripos($ket, 'via Fingerprint') !== false;
}

/**
 * Infer machine role ('guru' | 'siswa' | 'semua') from machine name when peruntukan is still 'semua'.
 * Uses substring matching so names like "MesinGuru", "mesin_siswa", or "AbsenSiswa1" are also matched.
 */
function eabsen_infer_peruntukan_from_name(?string $namaMesin): string {
    $name = strtolower(trim((string)$namaMesin));
    if ($name === '') {
        return 'semua';
    }
    $hasGuru = (bool)preg_match('/(guru|ptk|pegawai|karyawan|staf|staff|pendidik)/', $name);
    $hasSiswa = (bool)preg_match('/(siswa|murid|pelajar|santri|peserta\s*didik)/', $name);
    if ($hasGuru && !$hasSiswa) {
        return 'guru';
    }
    if ($hasSiswa && !$hasGuru) {
        return 'siswa';
    }
    return 'semua';
}

/**
 * SQL expression for effective machine peruntukan ('guru' | 'siswa' | 'semua'),
 * falling back to nama_mesin keywords (pure LIKE, compatible with all MySQL/MariaDB versions)
 * when peruntukan is still 'semua'.
 */
function eabsen_effective_peruntukan_sql(string $mesinAlias = 'm'): string {
    $hasPeruntukan = eabsen_has_peruntukan_column();
    $nameLower = "LOWER(COALESCE({$mesinAlias}.nama_mesin, ''))";
    $guruNameCond = "({$nameLower} LIKE '%guru%' OR {$nameLower} LIKE '%ptk%' OR {$nameLower} LIKE '%pegawai%' OR {$nameLower} LIKE '%karyawan%' OR {$nameLower} LIKE '%staf%' OR {$nameLower} LIKE '%pendidik%')";
    $siswaNameCond = "({$nameLower} LIKE '%siswa%' OR {$nameLower} LIKE '%murid%' OR {$nameLower} LIKE '%pelajar%' OR {$nameLower} LIKE '%santri%')";
    $inferredCase = "CASE WHEN {$guruNameCond} AND NOT {$siswaNameCond} THEN 'guru' WHEN {$siswaNameCond} AND NOT {$guruNameCond} THEN 'siswa' ELSE 'semua' END";

    if (!$hasPeruntukan) {
        return "({$inferredCase})";
    }
    return "(CASE WHEN {$mesinAlias}.peruntukan IN ('guru', 'siswa') THEN {$mesinAlias}.peruntukan ELSE {$inferredCase} END)";
}

/**
 * Get effective peruntukan ('semua', 'guru', 'siswa') for a specific machine ID.
 */
function eabsen_get_mesin_peruntukan(int $mesinId): string {
    static $cache = [];
    if ($mesinId <= 0) {
        return 'semua';
    }
    if (isset($cache[$mesinId])) {
        return $cache[$mesinId];
    }
    try {
        if (eabsen_has_peruntukan_column()) {
            $stmt = db()->prepare("SELECT peruntukan, nama_mesin FROM absen_mesin WHERE id = ? LIMIT 1");
            $stmt->execute([$mesinId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            $val = strtolower(trim((string)($row['peruntukan'] ?? 'semua')));
            if (in_array($val, ['guru', 'siswa'], true)) {
                $cache[$mesinId] = $val;
            } else {
                $cache[$mesinId] = eabsen_infer_peruntukan_from_name($row['nama_mesin'] ?? '');
            }
        } else {
            $stmt = db()->prepare("SELECT nama_mesin FROM absen_mesin WHERE id = ? LIMIT 1");
            $stmt->execute([$mesinId]);
            $cache[$mesinId] = eabsen_infer_peruntukan_from_name((string)$stmt->fetchColumn());
        }
    } catch (Exception $e) {
        $cache[$mesinId] = 'semua';
    }
    return $cache[$mesinId];
}

/**
 * Build SQL fragment restricting absen_logs rows to machines allowed for a given role ('guru' or 'siswa').
 * Assumes absen_mesin is LEFT JOINed with alias $mesinAlias (e.g. 'm').
 */
function eabsen_role_mesin_where(string $role, string $mesinAlias = 'm'): string {
    $eff = eabsen_effective_peruntukan_sql($mesinAlias);
    $activeCond = "({$mesinAlias}.id IS NULL OR {$mesinAlias}.status = 1)";
    if ($role === 'guru') {
        return " AND {$activeCond} AND ({$mesinAlias}.id IS NULL OR {$eff} IN ('semua', 'guru'))";
    }
    if ($role === 'siswa') {
        return " AND {$activeCond} AND ({$mesinAlias}.id IS NULL OR {$eff} IN ('semua', 'siswa'))";
    }
    return " AND {$activeCond}";
}

/**
 * Build SQL fragment preventing cross-role PIN collisions on shared ('semua') machines.
 * - For 'siswa': excludes shared-machine logs that belong to an active mapped teacher
 *   (unless the raw PIN matches an active student's exact NIS and NOT the teacher's exact PIN).
 * - For 'guru': excludes shared-machine logs whose raw PIN matches an active student's exact NIS
 *   while NOT matching an active teacher's exact raw mesin_pin (e.g. student '0012' vs teacher '12').
 */
function eabsen_shared_collision_where(string $role, string $logAlias = 'l', string $mesinAlias = 'm'): string {
    $eff = eabsen_effective_peruntukan_sql($mesinAlias);
    $sharedCond = "({$mesinAlias}.id IS NULL OR {$eff} = 'semua')";

    $activeYear = get_active_academic_year();
    $activeYearId = (int)($activeYear['id'] ?? 0);
    $stuYearCond = $activeYearId > 0 ? " AND st.academic_year_id = " . $activeYearId : "";

    if ($role === 'siswa') {
        // On shared ('semua') machines, ALWAYS exclude any PIN mapped in absen_user_map
        // (including inactive staff whose fingerprint may still exist on the machine)
        // so teacher/staff taps can NEVER mark an absent student as present.
        return "
            AND NOT (
                {$sharedCond}
                AND EXISTS (
                    SELECT 1
                    FROM absen_user_map um
                    WHERE um.mesin_pin IS NOT NULL
                      AND TRIM(LEADING '0' FROM TRIM(um.mesin_pin)) COLLATE utf8mb4_unicode_ci
                        = TRIM(LEADING '0' FROM TRIM({$logAlias}.mesin_pin)) COLLATE utf8mb4_unicode_ci
                )
            )
        ";
    }

    if ($role === 'guru') {
        return "
            AND NOT (
                {$sharedCond}
                AND EXISTS (
                    SELECT 1
                    FROM students st
                    WHERE st.status = 1
                      AND (st.status_siswa = 'Aktif' OR st.status_siswa IS NULL OR st.status_siswa = ''){$stuYearCond}
                      AND TRIM(st.nis) COLLATE utf8mb4_unicode_ci = TRIM({$logAlias}.mesin_pin) COLLATE utf8mb4_unicode_ci
                )
                AND NOT EXISTS (
                    SELECT 1
                    FROM absen_user_map um2
                    JOIN users uu2 ON um2.user_id = uu2.id
                    WHERE uu2.status = 1
                      AND TRIM(um2.mesin_pin) COLLATE utf8mb4_unicode_ci = TRIM({$logAlias}.mesin_pin) COLLATE utf8mb4_unicode_ci
                )
            )
        ";
    }

    return '';
}

/**
 * Return map of cleaned PINs currently mapped to active staff/teachers in absen_user_map.
 */
function eabsen_get_mapped_guru_clean_pins(bool $refresh = false, bool $includeInactive = false): array {
    static $cacheActive = null;
    static $cacheAll = null;
    if ($includeInactive && $cacheAll !== null && !$refresh) {
        return $cacheAll;
    }
    if (!$includeInactive && $cacheActive !== null && !$refresh) {
        return $cacheActive;
    }
    $result = [];
    try {
        $sql = $includeInactive
            ? "
                SELECT TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) AS clean_pin, m.user_id
                FROM absen_user_map m
                WHERE m.mesin_pin IS NOT NULL
                  AND TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) <> ''
            "
            : "
                SELECT TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) AS clean_pin, m.user_id
                FROM absen_user_map m
                JOIN users u ON m.user_id = u.id
                WHERE u.status = 1
                  AND m.mesin_pin IS NOT NULL
                  AND TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) <> ''
            ";
        $stmt = db()->query($sql);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $k = eabsen_clean_pin((string)$row['clean_pin']);
            if ($k !== '') {
                $result[$k] = (int)$row['user_id'];
            }
        }
    } catch (Exception $e) {}
    if ($includeInactive) {
        $cacheAll = $result;
    } else {
        $cacheActive = $result;
    }
    return $result;
}

/**
 * Look up an active student matching the fingerprint PIN (trimmed of leading zeros).
 * Prioritizes active academic year, respects machine peruntukan, and prevents teacher PIN collisions.
 */
function eabsen_find_active_student_by_pin(string $pin, int $activeYearId = 0, ?int $mesinId = null): ?array {
    $cleanPin = eabsen_clean_pin($pin);
    if ($cleanPin === '') {
        return null;
    }

    $peruntukan = ($mesinId !== null && $mesinId > 0) ? eabsen_get_mesin_peruntukan($mesinId) : 'semua';
    if ($peruntukan === 'guru') {
        return null;
    }

    // On shared ('semua') machines, if this PIN is mapped to any teacher/staff in absen_user_map,
    // never let teacher/staff taps cross-contaminate student attendance.
    if ($peruntukan !== 'siswa') {
        $guruPins = eabsen_get_mapped_guru_clean_pins(false, true);
        if (isset($guruPins[$cleanPin])) {
            return null;
        }
    }

    $sql = "
        SELECT id, nis, nama, no_hp_ortu, kelas, academic_year_id
        FROM students
        WHERE TRIM(LEADING '0' FROM nis) = ?
          AND nis IS NOT NULL
          AND TRIM(nis) <> ''
          AND status = 1
          AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
    ";
    $params = [$cleanPin];
    if ($activeYearId > 0) {
        $sql .= " AND academic_year_id = ? ORDER BY id DESC LIMIT 1";
        $params[] = $activeYearId;
    } else {
        $sql .= " ORDER BY academic_year_id DESC, id DESC LIMIT 1";
    }

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    return $row ?: null;
}

/**
 * Register a student's morning fingerprint tap in acad_absensi (jam_ke = 0, sumber = 'mesin').
 * Computes status from the earliest valid morning tap so a second tap never overwrites Hadir with Terlambat.
 * Never overwrites manual E-Academic records.
 */
function eabsen_record_student_machine_checkin(
    array $siswa,
    string $timestamp,
    int $yearId,
    string $waktuTerlambat,
    string $waktuIstirahatMulai,
    ?int $mesinId = null
): void {
    if ($yearId <= 0 || empty($siswa['id']) || !eabsen_is_valid_timestamp($timestamp)) {
        return;
    }

    if ($mesinId !== null && $mesinId > 0 && eabsen_get_mesin_peruntukan($mesinId) === 'guru') {
        return;
    }

    $stmtKelas = db()->prepare("SELECT id FROM sch_kelas WHERE TRIM(nama_kelas) = TRIM(?) LIMIT 1");
    $stmtKelas->execute([$siswa['kelas'] ?? '']);
    $kelasId = (int)($stmtKelas->fetchColumn() ?: 0);
    if ($kelasId <= 0) {
        return;
    }

    $tsAbsen = strtotime($timestamp);
    if (!$tsAbsen) return;

    $tanggalAbsen = date('Y-m-d', $tsAbsen);
    $jamFull = date('H:i:s', $tsAbsen);
    $waktuIstirahatNorm = eabsen_normalize_time_his($waktuIstirahatMulai, '09:30:00');
    $waktuTerlambatShort = substr(eabsen_normalize_time_his($waktuTerlambat, '06:30:00'), 0, 5);

    if ($jamFull >= $waktuIstirahatNorm) {
        return;
    }

    // Use earliest morning tap on this date so a late re-tap does not flip an on-time arrival to Terlambat
    $cleanNis = ltrim(trim((string)($siswa['nis'] ?? '')), '0');
    $earliestMorning = $jamFull;
    if ($cleanNis !== '') {
        try {
            $roleWhere = eabsen_role_mesin_where('siswa', 'm');
            $collisionWhere = eabsen_shared_collision_where('siswa', 'l', 'm');
            $stmtMin = db()->prepare("
                SELECT MIN(TIME(l.waktu_absen))
                FROM absen_logs l
                LEFT JOIN absen_mesin m ON l.mesin_id = m.id
                WHERE TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) = ?
                  AND DATE(l.waktu_absen) = ?
                  AND TIME(l.waktu_absen) > '00:00:00'
                  AND TIME(l.waktu_absen) < ?{$roleWhere}{$collisionWhere}
            ");
            $stmtMin->execute([$cleanNis, $tanggalAbsen, $waktuIstirahatNorm]);
            $minTap = $stmtMin->fetchColumn();
            if ($minTap && $minTap < $earliestMorning) {
                $earliestMorning = $minTap;
            }
        } catch (Exception $e) {}
    }

    $jamShort = substr($earliestMorning, 0, 5);
    $autoStatus = ($jamShort <= $waktuTerlambatShort) ? 'H' : 'T';
    $autoKet = ($autoStatus === 'T' ? 'Terlambat' : 'Hadir') . ' via Fingerprint';

    $stmtAbsensi = db()->prepare("
        INSERT INTO acad_absensi (student_id, kelas_id, academic_year_id, tanggal, jam_ke, status, keterangan, dicatat_oleh, sumber)
        VALUES (?, ?, ?, ?, 0, ?, ?, NULL, 'mesin')
        ON DUPLICATE KEY UPDATE
            status = IF(sumber = 'mesin' OR dicatat_oleh IS NULL, VALUES(status), status),
            keterangan = IF(sumber = 'mesin' OR dicatat_oleh IS NULL, VALUES(keterangan), keterangan),
            sumber = IF(sumber = 'mesin' OR dicatat_oleh IS NULL, 'mesin', sumber)
    ");
    $stmtAbsensi->execute([$siswa['id'], $kelasId, $yearId, $tanggalAbsen, $autoStatus, $autoKet]);
}

/**
 * Partition all valid absen_logs on a date by trimmed PIN into jam_masuk, jam_istirahat, jam_pulang, and first_tap.
 * Supports role isolation ('all' | 'guru' | 'siswa') and optional upper time cap ($maxScanTime).
 */
/**
 * Classify PTK role for attendance reporting:
 * - 'excluded': Pembina Ekskur, Kebersihan, Satpam/Keamanan
 * - 'mandatory': Kepsek, Waka, TU, IT, Pustakawan, Guru BK, Tendik (wajib hadir tiap hari efektif, tidak pernah TA)
 * - 'teaching': Guru Mapel biasa (mengikuti jadwal mengajar / kesediaan)
 */
function eabsen_classify_ptk_report_role(array $u): string
{
    $tupoksi = strtolower(trim((string)($u['tupoksi'] ?? '')));
    $jabatan = strtolower(trim((string)($u['jabatan'] ?? '')));
    $kategori = strtolower(trim((string)($u['kategori_ptk'] ?? '')));
    $combined = trim($tupoksi . ' ' . $jabatan . ' ' . $kategori);
    if ($combined === '') {
        return 'teaching';
    }

    // Excluded roles from E-Academic PTK attendance & WA broadcast
    $excludedKw = [
        'pembina ekskur',
        'pembina ekstrakurikuler',
        'ekstrakurikuler',
        'ekskur',
        'tenaga kebersihan',
        'kebersihan',
        'tenaga keamanan',
        'satpam',
        'keamanan',
        'cleaning',
        'security',
        'penjaga sekolah',
    ];
    foreach ($excludedKw as $kw) {
        if (strpos($combined, $kw) !== false) {
            return 'excluded';
        }
    }

    // Mandatory daily attendance roles
    $mandatoryKw = [
        'kepala sekolah',
        'kepsek',
        'wakil kepala',
        'waka',
        'kepala tu',
        'ka. tu',
        'tenaga administrasi',
        'tata usaha',
        'it-support',
        'it support',
        'pustakawan',
        'perpustakaan',
        'guru bk',
        'bimbingan konseling',
        'bimbingan dan konseling',
        'tenaga kependidikan',
        'tendik',
    ];
    foreach ($mandatoryKw as $kw) {
        if (strpos($combined, $kw) !== false) {
            return 'mandatory';
        }
    }
    if (preg_match('/\b(bk|tu|it)\b/i', $tupoksi . ' ' . $jabatan)) {
        return 'mandatory';
    }
    return 'teaching';
}

/**
 * Resolve early-checkout flags for guru logs (when status_absen=1 or multi-tap with >=60min gap before pulang cutoff).
 */
function eabsen_apply_guru_early_checkout(array &$row): void
{
    $row['is_early_checkout'] = 0;
    if (!empty($row['jam_pulang'])) {
        return;
    }
    $first = trim((string)($row['first_tap'] ?? ''));
    $last = trim((string)($row['last_tap'] ?? ''));
    $cnt = (int)($row['tap_count'] ?? 0);
    if ($cnt >= 2 && $first !== '' && $last !== '' && $first !== $last) {
        $gapSec = strtotime('2000-01-01 ' . $last) - strtotime('2000-01-01 ' . $first);
        if ($gapSec >= 3600) {
            $row['jam_pulang'] = $last;
            $row['is_early_checkout'] = 1;
        }
    }
}

function eabsen_partition_daily_logs(
    string $tanggal,
    string $waktuIstirahatMulai,
    string $waktuPulangMulai,
    string $role = 'all',
    ?string $maxScanTime = null
): array {
    $ist = eabsen_normalize_time_his($waktuIstirahatMulai, $role === 'guru' ? '12:00:00' : '09:30:00');
    $pul = eabsen_normalize_time_his($waktuPulangMulai, $role === 'guru' ? '13:00:00' : '13:30:00');
    if ($ist > $pul) {
        $ist = $pul;
    }

    $roleWhere = eabsen_role_mesin_where($role, 'm');
    $maxTimeWhere = '';
    $params = [$ist, $ist, $ist, $ist, $pul, $pul, $tanggal];

    if ($maxScanTime !== null && trim($maxScanTime) !== '') {
        $maxTimeWhere = " AND TIME(l.waktu_absen) <= ?";
        $params[] = trim($maxScanTime);
    }

    $collisionWhere = eabsen_shared_collision_where($role, 'l', 'm');

    $stmt = db()->prepare("
        SELECT TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci AS clean_pin,
               MIN(TIME(l.waktu_absen)) AS first_tap,
               MAX(TIME(l.waktu_absen)) AS last_tap,
               COUNT(*) AS tap_count,
               SUM(CASE WHEN TIME(l.waktu_absen) < ? THEN 1 ELSE 0 END) AS morning_tap_count,
               MIN(CASE WHEN TIME(l.waktu_absen) < ? THEN TIME(l.waktu_absen) END) AS jam_masuk,
               SUBSTRING_INDEX(
                   GROUP_CONCAT(
                       CASE WHEN TIME(l.waktu_absen) < ?
                            THEN COALESCE(NULLIF(TRIM(m.nama_mesin), ''), CONCAT('Mesin #', l.mesin_id))
                       END
                       ORDER BY l.waktu_absen ASC SEPARATOR '||'
                   ),
                   '||',
                   1
               ) AS jam_masuk_mesin,
               MIN(CASE WHEN TIME(l.waktu_absen) >= ? AND TIME(l.waktu_absen) < ? THEN TIME(l.waktu_absen) END) AS jam_istirahat,
               MAX(CASE WHEN TIME(l.waktu_absen) >= ? THEN TIME(l.waktu_absen) END) AS jam_pulang,
               GROUP_CONCAT(DISTINCT COALESCE(NULLIF(TRIM(m.nama_mesin), ''), CONCAT('Mesin #', l.mesin_id)) ORDER BY m.id SEPARATOR ', ') AS mesin_nama,
               MIN(TRIM(l.mesin_pin)) AS raw_pin
        FROM absen_logs l
        LEFT JOIN absen_mesin m ON l.mesin_id = m.id
        WHERE DATE(l.waktu_absen) = ?
          AND TIME(l.waktu_absen) > '00:00:00'
          AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) <> ''{$roleWhere}{$maxTimeWhere}{$collisionWhere}
        GROUP BY clean_pin
    ");
    $stmt->execute($params);

    $byPin = [];
    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $pinKey = (string)$row['clean_pin'];
        if ($pinKey === '') continue;
        if ($role === 'guru') {
            eabsen_apply_guru_early_checkout($row);
        }
        $byPin[$pinKey] = $row;
    }
    return $byPin;
}

/**
 * Partition valid absen_logs over a date range [tanggalAwal..tanggalAkhir] by [clean_pin][YYYY-MM-DD].
 */
function eabsen_partition_range_logs(
    string $tanggalAwal,
    string $tanggalAkhir,
    string $waktuIstirahatMulai,
    string $waktuPulangMulai,
    string $role = 'all',
    array $cleanPins = []
): array {
    $ist = eabsen_normalize_time_his($waktuIstirahatMulai, $role === 'guru' ? '12:00:00' : '09:30:00');
    $pul = eabsen_normalize_time_his($waktuPulangMulai, $role === 'guru' ? '13:00:00' : '13:30:00');
    if ($ist > $pul) {
        $ist = $pul;
    }

    $cleanPins = array_values(array_unique(array_filter(array_map(static function ($p) {
        return ltrim(trim((string)$p), '0');
    }, $cleanPins), static function ($p) {
        return $p !== '';
    })));

    $roleWhere = eabsen_role_mesin_where($role, 'm');

    $pinWhere = '';
    $params = [$ist, $ist, $pul, $pul, $tanggalAwal . ' 00:00:01', $tanggalAkhir . ' 23:59:59'];
    if (!empty($cleanPins)) {
        $placeholders = implode(',', array_fill(0, count($cleanPins), '?'));
        $pinWhere = " AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci IN ({$placeholders})";
        $params = array_merge($params, $cleanPins);
    }

    $collisionWhere = eabsen_shared_collision_where($role, 'l', 'm');

    $stmt = db()->prepare("
        SELECT TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci AS clean_pin,
               DATE(l.waktu_absen) AS tgl,
               MIN(TIME(l.waktu_absen)) AS first_tap,
               MAX(TIME(l.waktu_absen)) AS last_tap,
               COUNT(*) AS tap_count,
               MIN(CASE WHEN TIME(l.waktu_absen) < ? THEN TIME(l.waktu_absen) END) AS jam_masuk,
               MIN(CASE WHEN TIME(l.waktu_absen) >= ? AND TIME(l.waktu_absen) < ? THEN TIME(l.waktu_absen) END) AS jam_istirahat,
               MAX(CASE WHEN TIME(l.waktu_absen) >= ? THEN TIME(l.waktu_absen) END) AS jam_pulang
        FROM absen_logs l
        LEFT JOIN absen_mesin m ON l.mesin_id = m.id
        WHERE l.waktu_absen BETWEEN ? AND ?
          AND TIME(l.waktu_absen) > '00:00:00'
          AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) <> ''{$roleWhere}{$pinWhere}{$collisionWhere}
        GROUP BY clean_pin, tgl
    ");
    $stmt->execute($params);

    $map = [];
    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $k = (string)$row['clean_pin'];
        if ($k === '') continue;
        if ($role === 'guru') {
            eabsen_apply_guru_early_checkout($row);
        }
        $map[$k][$row['tgl']] = $row;
    }
    return $map;
}
