<?php
/**
 * E-Curriculum / E-Academic — Piket Guru API
 * - Support tanggal tunggal & rentang tanggal
 * - Daftar guru tidak hadir (acad_ketidakhadiran) + jadwal kelas & jam yang ditinggalkan
 * - Auto-fill & rekomendasi guru piket merujuk data Kesediaan Guru (sch_kesediaan), jadwal mengajar (sch_jadwal), & daftar piket aktif (acad_piket)
 * - Simpan satuan / massal (save_bulk) + notifikasi & Web Push ke WebApp Guru Mobile
 * - Rekapitulasi Piket Matrix per tanggal (format resmi) + Export Excel
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/module_rbac.php';
if (!defined('NOTIF_LIB_ONLY')) {
    define('NOTIF_LIB_ONLY', true);
}
require_once __DIR__ . '/../../../api/notifications.php';

$user = acad_auth();
$rbac = module_rbac_resolve('e-academic', $user);
$action = isset($_GET['action']) ? $_GET['action'] : '';

$piketReadActions = ['list', 'daily_board', 'available_guru'];
$piketReportActions = ['rekap', 'rekap_matrix', 'export_rekap_excel', 'export_piket_excel'];
$piketWriteActions = ['save', 'save_bulk', 'notify', 'delete'];

if (in_array($action, $piketReadActions, true)) {
    module_rbac_require_view($rbac, 'piket');
} elseif (in_array($action, $piketReportActions, true)) {
    if (!module_rbac_can_view($rbac, 'piket') && !module_rbac_can_view($rbac, 'laporan_piket')) {
        json_response(403, false, 'Akses ditolak.');
    }
} elseif (in_array($action, $piketWriteActions, true)) {
    module_rbac_require_edit($rbac, 'piket');
}

switch ($action) {
    case 'list':
        listPiket($user);
        break;
    case 'daily_board':
        dailyPiketBoard($user);
        break;
    case 'save':
        savePiket($user);
        break;
    case 'save_bulk':
        savePiketBulk($user);
        break;
    case 'notify':
        notifyPiket($user);
        break;
    case 'delete':
        deletePiket($user);
        break;
    case 'rekap':
        rekapPiket($user);
        break;
    case 'rekap_matrix':
        rekapPiketMatrix($user);
        break;
    case 'export_rekap_excel':
        exportRekapPiketExcel($user);
        break;
    case 'export_piket_excel':
        exportDaftarPiketExcel($user);
        break;
    case 'available_guru':
        availableGuru($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/* ==================== SHARED HELPERS ==================== */

function piket_day_name(string $tanggal): string {
    $dayMap = [
        1 => 'Senin', 2 => 'Selasa', 3 => 'Rabu',
        4 => 'Kamis', 5 => 'Jumat', 6 => 'Sabtu', 7 => 'Minggu'
    ];
    try {
        $d = new DateTime($tanggal);
        return $dayMap[(int)$d->format('N')] ?? 'Senin';
    } catch (Exception $e) {
        return 'Senin';
    }
}

function piket_format_tanggal_id(string $tanggal, bool $withDay = true): string {
    $days = [
        'Sunday' => 'Minggu', 'Monday' => 'Senin', 'Tuesday' => 'Selasa',
        'Wednesday' => 'Rabu', 'Thursday' => 'Kamis', 'Friday' => 'Jumat', 'Saturday' => 'Sabtu'
    ];
    $months = [
        1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
        5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
        9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember'
    ];
    $ts = strtotime($tanggal);
    if (!$ts) return $tanggal;
    $bulan = $months[(int)date('n', $ts)] ?? date('M', $ts);
    $core = date('j', $ts) . " {$bulan} " . date('Y', $ts);
    if (!$withDay) return $core;
    $hari = $days[date('l', $ts)] ?? '';
    return "{$hari}, {$core}";
}

/**
 * Parse jam_ke string like "1-2", "1, 3, 4", "3-5, 7" into sorted unique integer jam list.
 */
function piket_parse_jam_numbers(?string $jamStr): array {
    $s = trim((string)$jamStr);
    if ($s === '') return [];
    $parts = preg_split('/[,;&]+/', $s);
    $nums = [];
    foreach ($parts as $p) {
        $p = trim($p);
        if ($p === '') continue;
        if (preg_match('/^(\d+)\s*[-–]\s*(\d+)$/', $p, $m)) {
            $a = (int)$m[1];
            $b = (int)$m[2];
            if ($a > $b) { $tmp = $a; $a = $b; $b = $tmp; }
            for ($i = $a; $i <= $b && $i <= 20; $i++) {
                $nums[$i] = $i;
            }
        } elseif (preg_match('/(\d+)/', $p, $m)) {
            $n = (int)$m[1];
            if ($n > 0 && $n <= 20) $nums[$n] = $n;
        }
    }
    ksort($nums, SORT_NUMERIC);
    return array_values($nums);
}

function piket_count_jp(?string $jamStr): int {
    $nums = piket_parse_jam_numbers($jamStr);
    return !empty($nums) ? count($nums) : 1;
}

function piket_jams_overlap(array $a, array $b): bool {
    // Empty jam_nums means "Seharian / Semua Jam" -> overlaps with anything
    if (empty($a) || empty($b)) return true;
    return !empty(array_intersect($a, $b));
}

function piket_get_school_meta(): array {
    $schoolName = get_setting('nama_sekolah', '') ?: get_setting('school_name', 'Sekolah');
    $schoolAddr = get_setting('alamat_sekolah', '') ?: get_setting('school_address', '');
    $city = get_setting('school_city', '');
    if ($city === '' && $schoolAddr !== '') {
        if (preg_match('/\b(Surabaya|Sidoarjo|Gresik|Malang|Jakarta|Bandung|Semarang|Yogyakarta|Medan|Makassar|Denpasar)\b/i', $schoolAddr, $m)) {
            $city = ucfirst(strtolower($m[1]));
        }
    }
    if ($city === '' && preg_match('/\b(Surabaya|Sidoarjo|Gresik|Malang|Jakarta|Bandung|Semarang|Yogyakarta)\b/i', $schoolName, $m)) {
        $city = ucfirst(strtolower($m[1]));
    }
    if ($city === '') $city = 'Surabaya';

    $wakaName = get_setting('waka_kurikulum_name', '');
    if ($wakaName === '') {
        try {
            $stW = db()->query("
                SELECT nama_lengkap FROM users
                WHERE status = 1 AND (
                    LOWER(COALESCE(jabatan,'')) LIKE '%kurikulum%'
                    OR LOWER(COALESCE(tupoksi,'')) LIKE '%kurikulum%'
                )
                ORDER BY id ASC LIMIT 1
            ");
            $found = $stW->fetchColumn();
            if ($found) $wakaName = (string)$found;
        } catch (Exception $e) {}
    }

    return [
        'school_name' => $schoolName,
        'school_city' => $city,
        'waka_kurikulum_name' => $wakaName,
    ];
}

function piket_ensure_ketidakhadiran_cols(): void {
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        $cols = [];
        foreach (db()->query("SHOW COLUMNS FROM acad_ketidakhadiran")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $cols[$c['Field']] = true;
        }
        if (empty($cols['izin_jam_mode'])) {
            db()->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN izin_jam_mode VARCHAR(20) NOT NULL DEFAULT 'all' AFTER jenis");
        }
        if (empty($cols['izin_jam_list'])) {
            db()->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN izin_jam_list VARCHAR(255) NULL DEFAULT NULL AFTER izin_jam_mode");
        }
    } catch (Exception $e) {}
}

function piket_make_short_code(string $rawKode, string $nama): string {
    $k = strtoupper(trim($rawKode));
    // Use existing kode_guru if it's a clean short alphabetic/alphanumeric code (not a long NIP/NIK)
    if ($k !== '' && strlen($k) <= 6 && !ctype_digit($k)) {
        return $k;
    }
    // Strip common Indonesian academic titles & honorifics
    $clean = preg_replace('/,.*$/', '', $nama);
    $clean = preg_replace('/^(Drs?\.|Dra\.|Ir\.|Prof\.|H\.|Hj\.|K\.?H\.?|Ust\.?|Rr\.|R\.)\s*/i', '', trim($clean));
    $words = array_values(array_filter(preg_split('/\s+/', preg_replace('/[^A-Za-z\s]/', '', $clean))));
    if (count($words) >= 3) {
        return strtoupper(substr($words[0], 0, 1) . substr($words[1], 0, 1) . substr($words[2], 0, 1));
    }
    if (count($words) === 2) {
        return strtoupper(substr($words[0], 0, 2) . substr($words[1], 0, 1));
    }
    if (count($words) === 1) {
        return strtoupper(substr($words[0], 0, 3));
    }
    return 'GRU';
}

function piket_get_all_active_teachers(): array {
    try {
        $rows = db()->query("
            SELECT id, nama_lengkap, username,
                   COALESCE(kode_guru, '') AS kode_guru,
                   COALESCE(jabatan, '') AS jabatan,
                   COALESCE(tupoksi, '') AS tupoksi,
                   COALESCE(kategori_ptk, '') AS kategori_ptk
            FROM users
            WHERE role = 'guru' AND status = 1
            ORDER BY nama_lengkap ASC
        ")->fetchAll(PDO::FETCH_ASSOC);
    } catch (Exception $e) {
        $rows = db()->query("
            SELECT id, nama_lengkap, username, '' AS kode_guru, '' AS jabatan, '' AS tupoksi, '' AS kategori_ptk
            FROM users
            WHERE role = 'guru' AND status = 1
            ORDER BY nama_lengkap ASC
        ")->fetchAll(PDO::FETCH_ASSOC);
    }

    // Exclude Tendik, Kepala Sekolah, Pembina Ekskur, Kebersihan, Satpam from Piket pool
    // so Guru BK truly acts as the last fallback option behind active subject teachers.
    $rows = array_values(array_filter($rows, static function ($r) {
        $kat = strtolower(trim((string)($r['kategori_ptk'] ?? '')));
        $txt = strtolower(trim((string)($r['jabatan'] ?? '') . ' ' . (string)($r['tupoksi'] ?? '') . ' ' . $kat));
        if (strpos($kat, 'kependidikan') !== false || strpos($kat, 'tendik') !== false || strpos($kat, 'ekskur') !== false || strpos($kat, 'ekstrakurikuler') !== false) {
            return false;
        }
        $isKepsek = (strpos($txt, 'kepala sekolah') !== false || strpos($txt, 'kepsek') !== false)
            && strpos($txt, 'wakil') === false && strpos($txt, 'waka') === false;
        if ($isKepsek) return false;
        foreach (['pembina ekskur', 'pembina ekstrakurikuler', 'kebersihan', 'satpam', 'keamanan', 'tata usaha', 'kepala tu', 'pustakawan', 'perpustakaan', 'it-support', 'it support'] as $ex) {
            if (strpos($txt, $ex) !== false) return false;
        }
        return true;
    }));

    // Detect Guru BK from jabatan/tupoksi or sch_distribusi/sch_mapel (join both kode_guru & singkatan)
    $hasSingkatanCol = false;
    try {
        $chkSg = db()->query("SHOW COLUMNS FROM sch_guru LIKE 'singkatan'");
        $hasSingkatanCol = ($chkSg && $chkSg->rowCount() > 0);
    } catch (Exception $e) {}
    $sgSingSelect = $hasSingkatanCol ? "COALESCE(sg.singkatan, '') AS singkatan," : "'' AS singkatan,";

    $bkBySchMatch = [];
    $schKodeByName = [];
    try {
        $stSch = db()->query("
            SELECT sg.id, sg.kode_guru, {$sgSingSelect} sg.nama_guru,
                   MAX(CASE WHEN LOWER(COALESCE(m.nama_mapel,'')) REGEXP '(^|[^a-z])bk([^a-z]|$)|bimbingan.*konseling' THEN 1 ELSE 0 END) AS teaches_bk
            FROM sch_guru sg
            LEFT JOIN sch_distribusi d ON d.guru_id = sg.id
            LEFT JOIN sch_mapel m ON d.mapel_id = m.id
            GROUP BY sg.id, sg.kode_guru, " . ($hasSingkatanCol ? "sg.singkatan, " : "") . "sg.nama_guru
        ");
        foreach ($stSch->fetchAll(PDO::FETCH_ASSOC) as $sr) {
            $cn = preg_replace('/[^a-z0-9]/', '', strtolower((string)$sr['nama_guru']));
            $kl = strtolower(trim((string)$sr['kode_guru']));
            $sl = strtolower(trim((string)($sr['singkatan'] ?? '')));
            if ($kl !== '' && !empty($sr['teaches_bk'])) $bkBySchMatch[$kl] = true;
            if ($sl !== '' && !empty($sr['teaches_bk'])) $bkBySchMatch[$sl] = true;
            if ($cn !== '' && !empty($sr['teaches_bk'])) $bkBySchMatch[$cn] = true;
            if ($cn !== '') {
                if ($sl !== '') $schKodeByName[$cn] = trim((string)$sr['singkatan']);
                elseif ($kl !== '') $schKodeByName[$cn] = trim((string)$sr['kode_guru']);
            }
        }
    } catch (Exception $e) {}

    foreach ($rows as &$g) {
        $jab = strtolower(trim((string)($g['jabatan'] ?? '') . ' ' . (string)($g['tupoksi'] ?? '')));
        $cn = preg_replace('/[^a-z0-9]/', '', strtolower((string)$g['nama_lengkap']));
        $ul = strtolower(trim((string)$g['username']));
        $kl = strtolower(trim((string)$g['kode_guru']));
        $isBk = (bool)preg_match('/(^|[^a-z])bk([^a-z]|$)|bimbingan\s*(dan\s*)?konseling/i', $jab)
            || !empty($bkBySchMatch[$ul])
            || !empty($bkBySchMatch[$kl])
            || !empty($bkBySchMatch[$cn]);
        $g['is_bk'] = $isBk;
        $rawKode = trim((string)($g['kode_guru'] ?? '')) ?: ($schKodeByName[$cn] ?? '');
        $g['kode_piket'] = piket_make_short_code($rawKode, (string)$g['nama_lengkap']);
    }
    unset($g);
    return $rows;
}

function piket_build_teacher_lookup(array $allGuru): array {
    $byKode = [];
    $byUser = [];
    $byName = [];
    foreach ($allGuru as $g) {
        $gid = (int)$g['id'];
        $u = strtolower(trim((string)($g['username'] ?? '')));
        $k = strtolower(trim((string)($g['kode_guru'] ?? '')));
        $n = preg_replace('/[^a-z0-9]/', '', strtolower((string)($g['nama_lengkap'] ?? '')));
        if ($u !== '') $byUser[$u] = $gid;
        if ($k !== '') $byKode[$k] = $gid;
        if ($n !== '') $byName[$n] = $gid;
    }
    return [$byKode, $byUser, $byName];
}

function piket_match_sch_guru(string $kodeGuru, string $namaGuru, array $allGuru, array $byKode, array $byUser, array $byName, string $singkatan = ''): ?int {
    $kl = strtolower(trim($kodeGuru));
    if ($kl !== '' && isset($byKode[$kl])) return $byKode[$kl];
    if ($kl !== '' && isset($byUser[$kl])) return $byUser[$kl];
    $sl = strtolower(trim($singkatan));
    if ($sl !== '' && isset($byKode[$sl])) return $byKode[$sl];
    if ($sl !== '' && isset($byUser[$sl])) return $byUser[$sl];
    $cn = preg_replace('/[^a-z0-9]/', '', strtolower($namaGuru));
    if ($cn !== '' && isset($byName[$cn])) return $byName[$cn];
    if ($cn !== '') {
        foreach ($allGuru as $ag) {
            $ac = preg_replace('/[^a-z0-9]/', '', strtolower((string)$ag['nama_lengkap']));
            if ($ac !== '' && (strpos($cn, $ac) !== false || strpos($ac, $cn) !== false)) {
                return (int)$ag['id'];
            }
        }
    }
    return null;
}

/**
 * Compute full availability context for a single date, integrating:
 * - acad_ketidakhadiran (absent teachers)
 * - sch_jadwal (teaching slots & busy jams)
 * - sch_kesediaan (teacher availability per day & jam)
 * - acad_piket (existing piket assignments on this date + monthly workload)
 */
function piket_build_day_context(string $tanggal, array $allGuru, array $lookups, array $monthlyPiketJp): array {
    piket_ensure_ketidakhadiran_cols();
    [$byKode, $byUser, $byName] = $lookups;
    $hariIni = piket_day_name($tanggal);

    // 1. Absent teachers on $tanggal (including izin_jam_mode & izin_jam_list)
    $stmtAbsent = db()->prepare("
        SELECT k.guru_id, k.jenis, k.izin_jam_mode, k.izin_jam_list, k.catatan, k.status, u.nama_lengkap, u.username
        FROM acad_ketidakhadiran k
        JOIN users u ON k.guru_id = u.id AND u.status = 1
        WHERE k.tanggal = ? AND (k.status IS NULL OR k.status IN ('Pending', 'Approved', 'Disetujui'))
        ORDER BY u.nama_lengkap ASC
    ");
    $stmtAbsent->execute([$tanggal]);
    $absentRecords = $stmtAbsent->fetchAll(PDO::FETCH_ASSOC);

    $absentInfoMap = [];
    $absentJenisMap = [];
    $absentStatusMap = [];
    $absentGuruIds = [];
    $absentJamScope = []; // [guru_id => null (all) | [jamNum => true]]
    foreach ($absentRecords as $ar) {
        $gid = (int)$ar['guru_id'];
        $absentGuruIds[$gid] = true;
        $jenis = trim((string)($ar['jenis'] ?? 'Izin')) ?: 'Izin';
        $absentJenisMap[$gid] = $jenis;
        $ket = trim($jenis . (!empty($ar['catatan']) ? ' (' . $ar['catatan'] . ')' : ''));
        $absentInfoMap[$gid] = $ket ?: 'Izin / Tidak Hadir';
        $absentStatusMap[$gid] = $ar['status'] ?: 'Approved';
        $mode = (string)($ar['izin_jam_mode'] ?? 'all');
        $jList = piket_parse_jam_numbers((string)($ar['izin_jam_list'] ?? ''));
        if ($mode === 'selected' && !empty($jList)) {
            $scopeMap = [];
            foreach ($jList as $jn) $scopeMap[$jn] = true;
            $absentJamScope[$gid] = $scopeMap;
        } else {
            $absentJamScope[$gid] = null; // Seluruh Jam
        }
    }

    // 1b. Determine Jam columns (1..10 or max jam on $hariIni)
    $jamColumns = range(1, 10);
    try {
        $stJc = db()->prepare("
            SELECT jam_ke, nama_jam
            FROM sch_jam_belajar
            WHERE hari = ? AND (tipe = 'Pembelajaran' OR tipe IS NULL OR tipe = '')
            ORDER BY jam_ke ASC
        ");
        $stJc->execute([$hariIni]);
        $jcList = [];
        foreach ($stJc->fetchAll(PDO::FETCH_ASSOC) as $jr) {
            $nj = trim((string)($jr['nama_jam'] ?? ''));
            $dj = ctype_digit($nj) ? (int)$nj : (int)$jr['jam_ke'];
            if ($dj > 0 && $dj <= 15) $jcList[$dj] = $dj;
        }
        if (!empty($jcList)) {
            $maxJ = max(10, max($jcList));
            $jamColumns = range(1, min(12, $maxJ));
        }
    } catch (Exception $e) {}

    // Detect whether sch_guru.singkatan exists for dual-column matching
    $hasSgSing = false;
    try {
        $chkS = db()->query("SHOW COLUMNS FROM sch_guru LIKE 'singkatan'");
        $hasSgSing = ($chkS && $chkS->rowCount() > 0);
    } catch (Exception $e) {}
    $sgSingExpr = $hasSgSing ? "COALESCE(sg.singkatan, '') AS singkatan," : "'' AS singkatan,";

    // 2. Teaching schedule (sch_jadwal) on $hariIni
    $jadwalRows = [];
    try {
        $stmtJadwal = db()->prepare("
            SELECT j.id AS jadwal_id,
                   sg.id AS sch_guru_id, sg.kode_guru, {$sgSingExpr} sg.nama_guru,
                   k.id AS kelas_id, k.nama_kelas,
                   jb.id AS jam_belajar_id, jb.jam_ke, jb.nama_jam,
                   m.nama_mapel
            FROM sch_jadwal j
            JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
            JOIN sch_distribusi d ON j.distribusi_id = d.id
            JOIN sch_guru sg ON d.guru_id = sg.id
            JOIN sch_kelas k ON j.kelas_id = k.id
            JOIN sch_mapel m ON d.mapel_id = m.id
            WHERE jb.hari = ? AND (jb.tipe = 'Pembelajaran' OR jb.tipe IS NULL OR jb.tipe = '')
            ORDER BY sg.nama_guru ASC, k.nama_kelas ASC, jb.jam_ke ASC
        ");
        $stmtJadwal->execute([$hariIni]);
        $jadwalRows = $stmtJadwal->fetchAll(PDO::FETCH_ASSOC);
    } catch (Exception $e) {
        $jadwalRows = [];
    }

    $teacherClasses = [];
    $teacherJamCell = []; // [user_id => [jamNum => ['kelas_id'=>..., 'nama_kelas'=>..., 'mapel'=>...]]]
    $teacherMapels = [];  // [user_id => [mapel => true]]
    $teacherBusyJams = []; // [user_id => [jamNum => true]]
    $teacherJpCount = [];

    foreach ($jadwalRows as $row) {
        $uid = piket_match_sch_guru((string)$row['kode_guru'], (string)$row['nama_guru'], $allGuru, $byKode, $byUser, $byName, (string)($row['singkatan'] ?? ''));
        if (!$uid) continue;

        $namaJamStr = trim((string)($row['nama_jam'] ?? ''));
        $dispJam = ctype_digit($namaJamStr) ? (int)$namaJamStr : (int)$row['jam_ke'];

        $teacherBusyJams[$uid][$dispJam] = true;
        $teacherJpCount[$uid] = ($teacherJpCount[$uid] ?? 0) + 1;
        $mapelClean = trim((string)$row['nama_mapel']);
        if ($mapelClean !== '') $teacherMapels[$uid][$mapelClean] = true;

        $kId = (int)$row['kelas_id'];
        $teacherJamCell[$uid][$dispJam] = [
            'kelas_id' => $kId,
            'nama_kelas' => (string)$row['nama_kelas'],
            'mapel' => $mapelClean,
        ];
        $groupKey = $kId . '|' . $mapelClean;
        if (!isset($teacherClasses[$uid][$groupKey])) {
            $teacherClasses[$uid][$groupKey] = [
                'kelas_id' => $kId,
                'nama_kelas' => $row['nama_kelas'],
                'mapel' => $mapelClean,
                'jam_list' => [],
            ];
        }
        $teacherClasses[$uid][$groupKey]['jam_list'][] = $dispJam;
    }

    // Format classes per teacher (splitting non-consecutive blocks so each block has clean jam_ke)
    $formattedTeacherClasses = [];
    foreach ($teacherClasses as $uid => $groups) {
        $formattedTeacherClasses[$uid] = [];
        foreach ($groups as $c) {
            $jams = array_values(array_unique($c['jam_list']));
            sort($jams, SORT_NUMERIC);
            // Format jam string
            $jamStr = implode(', ', $jams);
            if (count($jams) > 1) {
                $first = reset($jams);
                $last = end($jams);
                if ((int)$last - (int)$first + 1 === count($jams)) {
                    $jamStr = $first . '-' . $last;
                }
            }
            $formattedTeacherClasses[$uid][] = [
                'kelas_id' => $c['kelas_id'],
                'nama_kelas' => $c['nama_kelas'],
                'mapel' => $c['mapel'],
                'jam_ke' => $jamStr,
                'jam_nums' => $jams,
                'first_jam' => !empty($jams) ? (int)$jams[0] : 99,
            ];
        }
        usort($formattedTeacherClasses[$uid], static fn($a, $b) => $a['first_jam'] <=> $b['first_jam']);
    }

    // 3. Kesediaan Guru (sch_kesediaan) on $hariIni
    $kesediaanByUser = [];      // [user_id => [jamNum => true]]
    $hasAnyKesediaanData = [];  // [user_id => true] (across any day, to know if kesediaan was configured for this guru)
    try {
        $stKesAll = db()->query("
            SELECT DISTINCT sg.kode_guru, {$sgSingExpr} sg.nama_guru
            FROM sch_kesediaan ks
            JOIN sch_guru sg ON ks.guru_id = sg.id
        ");
        foreach ($stKesAll->fetchAll(PDO::FETCH_ASSOC) as $kr) {
            $uid = piket_match_sch_guru((string)$kr['kode_guru'], (string)$kr['nama_guru'], $allGuru, $byKode, $byUser, $byName, (string)($kr['singkatan'] ?? ''));
            if ($uid) $hasAnyKesediaanData[$uid] = true;
        }

        $stKesDay = db()->prepare("
            SELECT sg.kode_guru, {$sgSingExpr} sg.nama_guru, jb.jam_ke, jb.nama_jam
            FROM sch_kesediaan ks
            JOIN sch_guru sg ON ks.guru_id = sg.id
            JOIN sch_jam_belajar jb ON ks.jam_belajar_id = jb.id
            WHERE jb.hari = ? AND (jb.tipe = 'Pembelajaran' OR jb.tipe IS NULL OR jb.tipe = '')
        ");
        $stKesDay->execute([$hariIni]);
        foreach ($stKesDay->fetchAll(PDO::FETCH_ASSOC) as $kr) {
            $uid = piket_match_sch_guru((string)$kr['kode_guru'], (string)$kr['nama_guru'], $allGuru, $byKode, $byUser, $byName, (string)($kr['singkatan'] ?? ''));
            if (!$uid) continue;
            $nj = trim((string)($kr['nama_jam'] ?? ''));
            $dj = ctype_digit($nj) ? (int)$nj : (int)$kr['jam_ke'];
            $kesediaanByUser[$uid][$dj] = true;
        }
    } catch (Exception $e) {}

    // 4. Existing Piket on $tanggal
    $stmtEx = db()->prepare("
        SELECT p.*, u1.nama_lengkap AS guru_piket_nama, u2.nama_lengkap AS guru_diganti_nama, k.nama_kelas
        FROM acad_piket p
        JOIN users u1 ON p.guru_id = u1.id
        LEFT JOIN users u2 ON p.guru_diganti_id = u2.id
        LEFT JOIN sch_kelas k ON p.kelas_id = k.id
        WHERE p.tanggal = ?
        ORDER BY p.id ASC
    ");
    $stmtEx->execute([$tanggal]);
    $existingPikets = $stmtEx->fetchAll(PDO::FETCH_ASSOC);

    $existingPiketBusyJams = []; // [guru_id => [ [jam_nums], ... ]]
    foreach ($existingPikets as $ep) {
        $pgid = (int)$ep['guru_id'];
        $existingPiketBusyJams[$pgid][] = piket_parse_jam_numbers((string)($ep['jam_ke'] ?? ''));
    }

    return [
        'tanggal' => $tanggal,
        'hari' => $hariIni,
        'jam_columns' => $jamColumns,
        'absent_records' => $absentRecords,
        'absent_ids' => $absentGuruIds,
        'absent_jenis' => $absentJenisMap,
        'absent_info' => $absentInfoMap,
        'absent_status' => $absentStatusMap,
        'absent_jam_scope' => $absentJamScope,
        'teacher_classes' => $formattedTeacherClasses,
        'teacher_jam_cell' => $teacherJamCell,
        'teacher_mapels' => $teacherMapels,
        'teacher_busy_jams' => $teacherBusyJams,
        'teacher_jp_count' => $teacherJpCount,
        'kesediaan_by_user' => $kesediaanByUser,
        'has_any_kesediaan' => $hasAnyKesediaanData,
        'existing_pikets' => $existingPikets,
        'existing_piket_busy_jams' => $existingPiketBusyJams,
        'monthly_piket_jp' => $monthlyPiketJp,
    ];
}

/**
 * Rank eligible piket teachers for a single jam ke- on a specific day according to ALUR PIKET spec:
 * 1) Non-BK teachers who have schedule/kesediaan on that day and are FREE at jam $jamNum
 * 2) Other non-BK free teachers (fallback if no schedule on that day)
 * 3) Guru BK (available Senin-Jumat all jam, strictly LAST option)
 */
function piket_candidates_for_single_jam(array $allGuru, array $ctx, int $jamNum): array {
    $out = [];
    foreach ($allGuru as $g) {
        $gid = (int)$g['id'];
        // Skip if absent on this jam
        if (!empty($ctx['absent_ids'][$gid])) {
            $scope = $ctx['absent_jam_scope'][$gid] ?? null;
            if ($scope === null || !empty($scope[$jamNum])) {
                continue;
            }
        }
        $busyJams = $ctx['teacher_busy_jams'][$gid] ?? [];
        // Never offer a teacher who is teaching a class at this exact jam
        if (!empty($busyJams[$jamNum])) {
            continue;
        }
        $kesJams = $ctx['kesediaan_by_user'][$gid] ?? [];
        $hasDayPresence = !empty($busyJams) || !empty($kesJams);
        $isBk = !empty($g['is_bk']);
        $monthJp = (int)($ctx['monthly_piket_jp'][$gid] ?? 0);

        if (!$isBk && $hasDayPresence) {
            $group = 1; // Prioritas 1: Punya jam hari ini & kosong di jam ini
            $groupLabel = 'Tersedia di Jam Kosong';
        } elseif (!$isBk) {
            $group = 2; // Prioritas 2: Bebas jadwal hari ini
            $groupLabel = 'Bebas Jadwal Hari Ini';
        } else {
            $group = 3; // Opsi Terakhir: Guru BK (Senin-Jumat, semua jam)
            $groupLabel = 'Guru BK (Opsi Terakhir)';
        }

        $out[] = [
            'id' => $gid,
            'kode' => (string)($g['kode_piket'] ?? ''),
            'nama' => (string)$g['nama_lengkap'],
            'is_bk' => $isBk,
            'group' => $group,
            'group_label' => $groupLabel,
            'total_jp' => count($busyJams),
            'month_piket_jp' => $monthJp,
        ];
    }

    usort($out, static function ($a, $b) {
        if ($a['group'] !== $b['group']) return $a['group'] <=> $b['group'];
        if ($a['month_piket_jp'] !== $b['month_piket_jp']) return $a['month_piket_jp'] <=> $b['month_piket_jp'];
        return strcmp($a['nama'], $b['nama']);
    });

    return $out;
}

function piket_get_monthly_jp_map(string $refDate): array {
    $ym = substr($refDate, 0, 7);
    $start = $ym . '-01';
    $end = date('Y-m-t', strtotime($start));
    $map = [];
    try {
        $st = db()->prepare("SELECT guru_id, jam_ke FROM acad_piket WHERE tanggal BETWEEN ? AND ?");
        $st->execute([$start, $end]);
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $gid = (int)$r['guru_id'];
            $map[$gid] = ($map[$gid] ?? 0) + piket_count_jp($r['jam_ke'] ?? '');
        }
    } catch (Exception $e) {}
    return $map;
}

/**
 * Evaluate and rank all active non-absent teachers for a specific slot (date + jam_nums).
 */
function piket_rank_candidates_for_slot(array $allGuru, array $ctx, array $slotJams, array $simulatedBusy, array $simulatedCount): array {
    $candidates = [];
    foreach ($allGuru as $g) {
        $gid = (int)$g['id'];
        if (!empty($ctx['absent_ids'][$gid])) continue; // Cannot pick absent teacher

        $busyJams = array_keys($ctx['teacher_busy_jams'][$gid] ?? []);
        $kesJams = array_keys($ctx['kesediaan_by_user'][$gid] ?? []);
        $hasKesConfig = !empty($ctx['has_any_kesediaan'][$gid]);
        $hasKesToday = !empty($kesJams);

        // Is teacher teaching during any of $slotJams?
        $teachingConflict = !empty($slotJams) && !empty(array_intersect($slotJams, $busyJams));

        // Is teacher already assigned piket (saved or simulated) during any of $slotJams?
        $piketConflict = false;
        foreach (($ctx['existing_piket_busy_jams'][$gid] ?? []) as $ej) {
            if (piket_jams_overlap($slotJams, $ej)) { $piketConflict = true; break; }
        }
        if (!$piketConflict) {
            foreach (($simulatedBusy[$gid] ?? []) as $sj) {
                if (piket_jams_overlap($slotJams, $sj)) { $piketConflict = true; break; }
            }
        }

        // Kesediaan match for this slot
        $kesMatchesSlot = false;
        if (!empty($slotJams)) {
            $matchedCount = count(array_intersect($slotJams, $kesJams));
            $kesMatchesSlot = ($matchedCount > 0 && $matchedCount === count($slotJams));
        } else {
            $kesMatchesSlot = $hasKesToday;
        }
        $kesPartialSlot = !$kesMatchesSlot && !empty($slotJams) && !empty(array_intersect($slotJams, $kesJams));

        $totalJp = (int)($ctx['teacher_jp_count'][$gid] ?? 0);
        $monthJp = (int)($ctx['monthly_piket_jp'][$gid] ?? 0) + (int)($simulatedCount[$gid] ?? 0);
        $dayPiketCnt = count($ctx['existing_piket_busy_jams'][$gid] ?? []) + count($simulatedBusy[$gid] ?? []);

        // Tiering:
        // 1: Available di Kesediaan Guru & tidak mengajar jam tsb & tidak bentrok piket
        // 2: Bebas jadwal hari ini & belum ada konfigurasi kesediaan / tersedia sebagian & tidak bentrok piket
        // 3: Sedang kosong di jam tsb (walau mengajar jam lain) & tidak bentrok piket
        // 4: Bentrok jadwal mengajar / piket (tetap bisa dipilih manual jika darurat)
        if (!$teachingConflict && !$piketConflict && $kesMatchesSlot) {
            $tier = 1;
            $badge = 'Available (Kesediaan)';
            $reason = $totalJp === 0 ? 'Tersedia di Kesediaan & bebas jadwal' : "Tersedia di Kesediaan & kosong jam ini ({$totalJp} JP lain)";
        } elseif (!$teachingConflict && !$piketConflict && ($kesPartialSlot || (!$hasKesConfig && $totalJp === 0))) {
            $tier = 2;
            $badge = $kesPartialSlot ? 'Tersedia Sebagian' : 'Bebas Jadwal';
            $reason = $kesPartialSlot ? 'Sebagian jam cocok di Kesediaan & kosong' : 'Tidak ada jadwal mengajar hari ini';
        } elseif (!$teachingConflict && !$piketConflict) {
            $tier = 3;
            $badge = $hasKesToday ? 'Kosong Jam Ini' : ($hasKesConfig ? 'Di Luar Kesediaan' : 'Kosong Jam Ini');
            $reason = $totalJp === 0
                ? ($hasKesConfig ? 'Tidak dicentang di Kesediaan hari ini' : 'Bebas jadwal hari ini')
                : "Kosong di jam ini (ada {$totalJp} JP di jam lain)";
        } else {
            $tier = 4;
            $badge = $piketConflict ? 'Sudah Ada Piket' : 'Ada Jadwal Mengajar';
            $reason = $piketConflict ? 'Sudah bertugas piket pada jam ini' : 'Sedang mengajar kelas lain pada jam ini';
        }

        $candidates[] = [
            'id' => $gid,
            'nama_lengkap' => $g['nama_lengkap'],
            'tier' => $tier,
            'badge' => $badge,
            'reason' => $reason,
            'is_kesediaan' => $kesMatchesSlot,
            'is_free_slot' => !$teachingConflict && !$piketConflict,
            'total_jp' => $totalJp,
            'month_piket_jp' => $monthJp,
            'day_piket_count' => $dayPiketCnt,
        ];
    }

    usort($candidates, static function ($a, $b) {
        if ($a['tier'] !== $b['tier']) return $a['tier'] <=> $b['tier'];
        if ($a['day_piket_count'] !== $b['day_piket_count']) return $a['day_piket_count'] <=> $b['day_piket_count'];
        if ($a['month_piket_jp'] !== $b['month_piket_jp']) return $a['month_piket_jp'] <=> $b['month_piket_jp'];
        if ($a['total_jp'] !== $b['total_jp']) return $a['total_jp'] <=> $b['total_jp'];
        return strcmp($a['nama_lengkap'], $b['nama_lengkap']);
    });

    return $candidates;
}

/* ==================== ENDPOINTS ==================== */

function listPiket($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : '';

        $where = "1=1";
        $params = [];

        if (!empty($tanggal_akhir) && $tanggal_akhir >= $tanggal) {
            $where .= " AND p.tanggal BETWEEN ? AND ?";
            $params[] = $tanggal;
            $params[] = $tanggal_akhir;
        } else {
            $where .= " AND p.tanggal = ?";
            $params[] = $tanggal;
        }

        $stmt = db()->prepare("
            SELECT p.*,
                   u1.nama_lengkap AS guru_piket_nama,
                   u2.nama_lengkap AS guru_diganti_nama,
                   k.nama_kelas
            FROM acad_piket p
            JOIN users u1 ON p.guru_id = u1.id
            LEFT JOIN users u2 ON p.guru_diganti_id = u2.id
            LEFT JOIN sch_kelas k ON p.kelas_id = k.id
            WHERE $where
            ORDER BY p.tanggal ASC, p.jam_ke ASC, u1.nama_lengkap ASC
        ");
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $r['hari'] = piket_day_name((string)$r['tanggal']);
            $r['jp_count'] = piket_count_jp($r['jam_ke'] ?? '');
        }
        unset($r);
        json_response(200, true, 'Data piket dimuat.', $rows);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Full Piket Board for a single date or date range:
 * - Absent teachers from acad_ketidakhadiran expanded with their class/jam slots
 * - Available teachers ranked by sch_kesediaan + sch_jadwal + acad_piket
 * - Smart conflict-free auto-fill suggestion per slot
 * - Saved acad_piket rows for the selected period
 */
function dailyPiketBoard($user) {
    try {
        $tanggal = isset($_GET['tanggal']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['tanggal'])
            ? $_GET['tanggal'] : date('Y-m-d');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['tanggal_akhir'])
            ? $_GET['tanggal_akhir'] : $tanggal;
        if ($tanggal_akhir < $tanggal) $tanggal_akhir = $tanggal;

        // Build date list (cap at 31 days for board performance)
        $dates = [];
        $cur = new DateTime($tanggal);
        $end = new DateTime($tanggal_akhir);
        $diffDays = (int)$cur->diff($end)->days;
        if ($diffDays > 30) {
            $end = (clone $cur)->modify('+30 days');
            $tanggal_akhir = $end->format('Y-m-d');
        }
        while ($cur <= $end) {
            $dates[] = $cur->format('Y-m-d');
            $cur->modify('+1 day');
        }

        $allGuru = piket_get_all_active_teachers();
        $lookups = piket_build_teacher_lookup($allGuru);
        $monthlyJp = piket_get_monthly_jp_map($tanggal);

        $absentSlots = [];
        $matrixDays = [];
        $savedPikets = [];
        $allDaySummaries = [];
        $guruCodeMap = [];
        foreach ($allGuru as $ag) {
            $guruCodeMap[(int)$ag['id']] = (string)($ag['kode_piket'] ?? '');
        }

        foreach ($dates as $tgl) {
            $ctx = piket_build_day_context($tgl, $allGuru, $lookups, $monthlyJp);
            foreach ($ctx['existing_pikets'] as $ep) {
                $ep['hari'] = $ctx['hari'];
                $ep['jp_count'] = piket_count_jp($ep['jam_ke'] ?? '');
                $ep['guru_piket_kode'] = $guruCodeMap[(int)$ep['guru_id']] ?? '';
                $savedPikets[] = $ep;
            }

            // Build ALUR PIKET Matrix per date (rows = absent teachers, cols = Jam 1..10)
            $jamCols = $ctx['jam_columns'] ?? range(1, 10);
            $candidatesByJam = [];
            foreach ($jamCols as $jn) {
                $candidatesByJam[(string)$jn] = piket_candidates_for_single_jam($allGuru, $ctx, (int)$jn);
            }

            $matrixRows = [];
            foreach ($ctx['absent_records'] as $ar) {
                $agid = (int)$ar['guru_id'];
                $jamScope = $ctx['absent_jam_scope'][$agid] ?? null; // null = all, array = selected jams
                $rawCells = $ctx['teacher_jam_cell'][$agid] ?? [];
                $mapelSet = array_keys($ctx['teacher_mapels'][$agid] ?? []);
                $cells = [];
                $needCount = 0;

                foreach ($jamCols as $jn) {
                    $cellData = $rawCells[$jn] ?? null;
                    // Respect PTK's Pilih Jam choice!
                    if ($cellData !== null && $jamScope !== null && empty($jamScope[$jn])) {
                        $cellData = null;
                    }
                    if (!$cellData) {
                        $cells[(string)$jn] = null;
                        continue;
                    }
                    $needCount++;
                    $kId = (int)$cellData['kelas_id'];

                    // Match saved acad_piket covering this teacher + class + jam
                    $matchedPiket = null;
                    foreach ($ctx['existing_pikets'] as $ep) {
                        if ((int)($ep['guru_diganti_id'] ?? 0) === $agid && (int)($ep['kelas_id'] ?? 0) === $kId) {
                            $epJams = piket_parse_jam_numbers((string)($ep['jam_ke'] ?? ''));
                            if (empty($epJams) || in_array((int)$jn, $epJams, true)) {
                                $matchedPiket = $ep;
                                break;
                            }
                        }
                    }

                    $assignedId = $matchedPiket ? (int)$matchedPiket['guru_id'] : 0;
                    $cells[(string)$jn] = [
                        'jam_ke' => (int)$jn,
                        'kelas_id' => $kId,
                        'nama_kelas' => (string)$cellData['nama_kelas'],
                        'mapel' => (string)$cellData['mapel'],
                        'piket_id' => $matchedPiket ? (int)$matchedPiket['id'] : 0,
                        'assigned_guru_id' => $assignedId,
                        'assigned_kode' => $assignedId ? ($guruCodeMap[$assignedId] ?? '') : '',
                        'assigned_nama' => $matchedPiket ? (string)$matchedPiket['guru_piket_nama'] : '',
                        'catatan' => $matchedPiket ? (string)($matchedPiket['catatan'] ?? '') : '',
                    ];
                }

                $matrixRows[] = [
                    'tanggal' => $tgl,
                    'hari' => $ctx['hari'],
                    'guru_diganti_id' => $agid,
                    'guru_diganti_nama' => (string)$ar['nama_lengkap'],
                    'mapel_summary' => !empty($mapelSet) ? implode(', ', $mapelSet) : '-',
                    'jenis_absen' => (string)($ctx['absent_jenis'][$agid] ?? 'Izin'),
                    'alasan_absen' => (string)($ctx['absent_info'][$agid] ?? 'Tidak Hadir'),
                    'status_absen' => (string)($ctx['absent_status'][$agid] ?? 'Approved'),
                    'izin_jam_mode' => (string)($ar['izin_jam_mode'] ?? 'all'),
                    'izin_jam_list' => (string)($ar['izin_jam_list'] ?? ''),
                    'need_count' => $needCount,
                    'cells' => $cells,
                ];
            }

            if (!empty($matrixRows) || count($dates) === 1) {
                $matrixDays[] = [
                    'tanggal' => $tgl,
                    'hari' => $ctx['hari'],
                    'tanggal_label' => piket_format_tanggal_id($tgl, true),
                    'jam_columns' => $jamCols,
                    'candidates_by_jam' => $candidatesByJam,
                    'rows' => $matrixRows,
                ];
            }

            // Track simulated assignments within this date so auto-suggest never double-books a teacher
            $simulatedBusy = [];
            $simulatedCount = [];

            foreach ($ctx['absent_records'] as $ar) {
                $agid = (int)$ar['guru_id'];
                $classes = $ctx['teacher_classes'][$agid] ?? [];

                if (empty($classes)) {
                    // Absent teacher has no scheduled class on this day; still surface them
                    $matchedPiket = null;
                    foreach ($ctx['existing_pikets'] as $ep) {
                        if ((int)($ep['guru_diganti_id'] ?? 0) === $agid) {
                            $matchedPiket = $ep;
                            break;
                        }
                    }
                    $absentSlots[] = [
                        'slot_key' => "{$tgl}_{$agid}_0_none",
                        'tanggal' => $tgl,
                        'hari' => $ctx['hari'],
                        'guru_diganti_id' => $agid,
                        'guru_diganti_nama' => $ar['nama_lengkap'],
                        'alasan_absen' => $ctx['absent_info'][$agid] ?? 'Tidak Hadir',
                        'status_absen' => $ctx['absent_status'][$agid] ?? 'Approved',
                        'kelas_id' => null,
                        'nama_kelas' => 'Tidak ada jam mengajar',
                        'mapel' => '-',
                        'jam_ke' => '',
                        'jam_nums' => [],
                        'no_schedule' => true,
                        'existing_piket_id' => $matchedPiket ? (int)$matchedPiket['id'] : 0,
                        'assigned_guru_id' => $matchedPiket ? (int)$matchedPiket['guru_id'] : 0,
                        'assigned_guru_nama' => $matchedPiket ? (string)$matchedPiket['guru_piket_nama'] : '',
                        'assigned_catatan' => $matchedPiket ? (string)($matchedPiket['catatan'] ?? '') : '',
                        'auto_guru_id' => 0,
                        'auto_guru_nama' => '',
                        'auto_badge' => '',
                        'candidates' => [],
                    ];
                    continue;
                }

                foreach ($classes as $cl) {
                    $kId = (int)$cl['kelas_id'];
                    $jamKe = (string)$cl['jam_ke'];
                    $jamNums = $cl['jam_nums'] ?? [];

                    // Check if already saved in acad_piket
                    $matchedPiket = null;
                    foreach ($ctx['existing_pikets'] as $ep) {
                        if ((int)($ep['guru_diganti_id'] ?? 0) === $agid && (int)($ep['kelas_id'] ?? 0) === $kId) {
                            $epJams = piket_parse_jam_numbers((string)($ep['jam_ke'] ?? ''));
                            if ($ep['jam_ke'] === $jamKe || piket_jams_overlap($jamNums, $epJams)) {
                                $matchedPiket = $ep;
                                break;
                            }
                        }
                    }

                    $ranked = piket_rank_candidates_for_slot($allGuru, $ctx, $jamNums, $simulatedBusy, $simulatedCount);

                    // Pick top conflict-free candidate for auto-fill (prefer tier 1..3)
                    $autoPick = null;
                    if (!$matchedPiket) {
                        foreach ($ranked as $cand) {
                            if ($cand['tier'] <= 3) {
                                $autoPick = $cand;
                                break;
                            }
                        }
                        if ($autoPick) {
                            $pickId = (int)$autoPick['id'];
                            $simulatedBusy[$pickId][] = $jamNums;
                            $simulatedCount[$pickId] = ($simulatedCount[$pickId] ?? 0) + max(1, count($jamNums));
                        }
                    }

                    $absentSlots[] = [
                        'slot_key' => "{$tgl}_{$agid}_{$kId}_" . preg_replace('/[^0-9a-z]/i', '', $jamKe),
                        'tanggal' => $tgl,
                        'hari' => $ctx['hari'],
                        'guru_diganti_id' => $agid,
                        'guru_diganti_nama' => $ar['nama_lengkap'],
                        'alasan_absen' => $ctx['absent_info'][$agid] ?? 'Tidak Hadir',
                        'status_absen' => $ctx['absent_status'][$agid] ?? 'Approved',
                        'kelas_id' => $kId,
                        'nama_kelas' => $cl['nama_kelas'],
                        'mapel' => $cl['mapel'],
                        'jam_ke' => $jamKe,
                        'jam_nums' => $jamNums,
                        'no_schedule' => false,
                        'existing_piket_id' => $matchedPiket ? (int)$matchedPiket['id'] : 0,
                        'assigned_guru_id' => $matchedPiket ? (int)$matchedPiket['guru_id'] : 0,
                        'assigned_guru_nama' => $matchedPiket ? (string)$matchedPiket['guru_piket_nama'] : '',
                        'assigned_catatan' => $matchedPiket ? (string)($matchedPiket['catatan'] ?? '') : '',
                        'auto_guru_id' => $autoPick ? (int)$autoPick['id'] : 0,
                        'auto_guru_nama' => $autoPick ? (string)$autoPick['nama_lengkap'] : '',
                        'auto_badge' => $autoPick ? (string)$autoPick['badge'] : '',
                        'candidates' => $ranked,
                    ];
                }
            }

            $allDaySummaries[] = [
                'tanggal' => $tgl,
                'hari' => $ctx['hari'],
                'absent_count' => count($ctx['absent_records']),
                'piket_count' => count($ctx['existing_pikets']),
            ];
        }

        // Count summary metrics from matrix cells (exact per-JP count)
        $totalNeedCells = 0;
        $totalAssignedCells = 0;
        $uniqueAbsent = [];
        foreach ($matrixDays as $md) {
            foreach ($md['rows'] as $mr) {
                $uniqueAbsent[$mr['tanggal'] . '_' . $mr['guru_diganti_id']] = true;
                foreach ($mr['cells'] as $c) {
                    if ($c !== null) {
                        $totalNeedCells++;
                        if (!empty($c['assigned_guru_id'])) $totalAssignedCells++;
                    }
                }
            }
        }

        json_response(200, true, 'Papan piket dimuat.', [
            'tanggal' => $tanggal,
            'tanggal_akhir' => $tanggal_akhir,
            'matrix_days' => $matrixDays,
            'absent_slots' => $absentSlots,
            'piket_rows' => $savedPikets,
            'day_summaries' => $allDaySummaries,
            'summary' => [
                'total_absent_guru' => count($uniqueAbsent),
                'total_need_slots' => $totalNeedCells,
                'total_assigned_slots' => $totalAssignedCells,
                'total_unassigned_slots' => max(0, $totalNeedCells - $totalAssignedCells),
                'total_saved_piket' => count($savedPikets),
            ],
            'school' => piket_get_school_meta(),
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Send notification (Portal Guru Modal + Inbox + Background Web Push) for a piket assignment.
 */
function piket_send_guru_notification(int $piketId, int $senderUserId = 0): array {
    $stmt = db()->prepare("
        SELECT p.*, u1.nama_lengkap AS guru_piket_nama, u2.nama_lengkap AS guru_diganti_nama, k.nama_kelas
        FROM acad_piket p
        JOIN users u1 ON p.guru_id = u1.id
        LEFT JOIN users u2 ON p.guru_diganti_id = u2.id
        LEFT JOIN sch_kelas k ON p.kelas_id = k.id
        WHERE p.id = ?
        LIMIT 1
    ");
    $stmt->execute([$piketId]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        return ['sent' => false, 'error' => 'Data piket tidak ditemukan.'];
    }

    $tglFormatted = piket_format_tanggal_id((string)$row['tanggal']);
    $jamText = trim((string)($row['jam_ke'] ?? '')) !== '' ? ('Jam ke-' . trim((string)$row['jam_ke'])) : 'Seharian / Sesuai Penugasan';
    $kelasText = !empty($row['nama_kelas']) ? ('Kelas ' . $row['nama_kelas']) : 'Semua Kelas';

    $lines = [
        "Anda mendapat jatah Piket pada {$tglFormatted}.",
        "• Jam: {$jamText}",
        "• Kelas: {$kelasText}",
    ];
    if (!empty($row['guru_diganti_nama'])) {
        $lines[] = "• Menggantikan: {$row['guru_diganti_nama']}";
    }
    if (trim((string)($row['catatan'] ?? '')) !== '') {
        $lines[] = "• Catatan: " . trim((string)$row['catatan']);
    }

    $portalLink = (defined('BASE_URL') ? BASE_URL : '/') . 'guru/#/piket';
    try {
        $notifRes = notif_create_and_send([
            'title' => '📌 Jatah Piket Hari Ini — ' . $kelasText,
            'message' => implode("\n", $lines),
            'link_url' => $portalLink,
            'link_label' => 'Lihat Jadwal Piket',
            'send_modal' => 1,
            'send_push' => 1,
            'target_group' => 'guru',
            'target_mode' => 'individual',
            'target_values' => [(int)$row['guru_id']],
        ], $senderUserId ?: null);
        return ['sent' => true, 'detail' => $notifRes];
    } catch (Exception $e) {
        return ['sent' => false, 'error' => $e->getMessage()];
    }
}

/**
 * Validate whether assigning $guruId on $tanggal at $jamKe conflicts with:
 * 1) Teacher being absent on that day/jam
 * 2) Teacher already teaching a class at that jam
 * 3) Teacher already assigned another piket slot at that exact jam (excluding $excludePiketId)
 */
function piket_validate_assignment_conflict(string $tanggal, int $guruId, string $jamKe, int $excludePiketId = 0): ?string {
    $allGuru = piket_get_all_active_teachers();
    $guruName = '';
    foreach ($allGuru as $g) {
        if ((int)$g['id'] === $guruId) {
            $guruName = (string)$g['nama_lengkap'];
            break;
        }
    }
    if ($guruName === '') {
        try {
            $stN = db()->prepare("SELECT nama_lengkap FROM users WHERE id = ? LIMIT 1");
            $stN->execute([$guruId]);
            $guruName = (string)($stN->fetchColumn() ?: "Guru #{$guruId}");
        } catch (Exception $e) {
            $guruName = "Guru #{$guruId}";
        }
    }

    $lookups = piket_build_teacher_lookup($allGuru);
    $ctx = piket_build_day_context($tanggal, $allGuru, $lookups, []);
    $slotJams = piket_parse_jam_numbers($jamKe);

    // 1. Check absent conflict
    if (!empty($ctx['absent_ids'][$guruId])) {
        $scope = $ctx['absent_jam_scope'][$guruId] ?? null;
        if ($scope === null) {
            return "{$guruName} sedang tercatat tidak hadir (seluruh jam) pada {$tanggal}.";
        }
        if (empty($slotJams) || !empty(array_intersect($slotJams, array_keys($scope)))) {
            return "{$guruName} sedang tercatat tidak hadir pada jam yang dipilih ({$tanggal}).";
        }
    }

    // 2. Check teaching schedule conflict
    $busyJams = $ctx['teacher_busy_jams'][$guruId] ?? [];
    if (!empty($slotJams) && !empty($busyJams)) {
        $clash = array_values(array_intersect($slotJams, array_keys($busyJams)));
        if (!empty($clash)) {
            return "{$guruName} sedang mengajar pada Jam ke-" . implode(', ', $clash) . " ({$ctx['hari']}).";
        }
    }

    // 3. Check double-booked piket conflict (ignoring $excludePiketId)
    foreach ($ctx['existing_pikets'] as $ep) {
        if ($excludePiketId > 0 && (int)$ep['id'] === $excludePiketId) continue;
        if ((int)$ep['guru_id'] !== $guruId) continue;
        $epJams = piket_parse_jam_numbers((string)($ep['jam_ke'] ?? ''));
        if (piket_jams_overlap($slotJams, $epJams)) {
            $epJamTxt = trim((string)($ep['jam_ke'] ?? '')) ?: 'Seharian';
            return "{$guruName} sudah bertugas piket pada {$tanggal} (Jam {$epJamTxt}). Tidak boleh ganda di jam yang sama.";
        }
    }

    return null;
}

/**
 * Send ONE combined notification per (tanggal, guru_id) listing ALL classes/jams assigned.
 */
function piket_send_grouped_guru_notification(array $piketIds, int $senderUserId = 0): array {
    $piketIds = array_values(array_unique(array_filter(array_map('intval', $piketIds))));
    if (empty($piketIds)) return ['sent' => false, 'error' => 'Tidak ada ID piket.'];

    $ph = implode(',', array_fill(0, count($piketIds), '?'));
    $stmt = db()->prepare("
        SELECT p.*, u1.nama_lengkap AS guru_piket_nama, u2.nama_lengkap AS guru_diganti_nama, k.nama_kelas
        FROM acad_piket p
        JOIN users u1 ON p.guru_id = u1.id
        LEFT JOIN users u2 ON p.guru_diganti_id = u2.id
        LEFT JOIN sch_kelas k ON p.kelas_id = k.id
        WHERE p.id IN ({$ph})
        ORDER BY p.jam_ke ASC, p.id ASC
    ");
    $stmt->execute($piketIds);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    if (empty($rows)) return ['sent' => false, 'error' => 'Data piket tidak ditemukan.'];

    $first = $rows[0];
    $tglFormatted = piket_format_tanggal_id((string)$first['tanggal']);
    $lines = ["Anda mendapat jatah Piket pada {$tglFormatted} (" . count($rows) . " tugas):"];
    $kelasSummary = [];
    foreach ($rows as $r) {
        $jamText = trim((string)($r['jam_ke'] ?? '')) !== '' ? ('Jam ke-' . trim((string)$r['jam_ke'])) : 'Seharian';
        $kelasText = !empty($r['nama_kelas']) ? ('Kelas ' . $r['nama_kelas']) : 'Semua Kelas';
        $kelasSummary[] = $kelasText;
        $gantiTxt = !empty($r['guru_diganti_nama']) ? " (menggantikan {$r['guru_diganti_nama']})" : '';
        $catTxt = trim((string)($r['catatan'] ?? '')) !== '' ? " — " . trim((string)$r['catatan']) : '';
        $lines[] = "• {$jamText} • {$kelasText}{$gantiTxt}{$catTxt}";
    }

    $uniqKelas = array_values(array_unique($kelasSummary));
    $titleKelas = count($uniqKelas) === 1 ? $uniqKelas[0] : (count($uniqKelas) . ' Kelas');
    $portalLink = (defined('BASE_URL') ? BASE_URL : '/') . 'guru/#/piket';

    try {
        $notifRes = notif_create_and_send([
            'title' => '📌 Jatah Piket — ' . $titleKelas,
            'message' => implode("\n", $lines),
            'link_url' => $portalLink,
            'link_label' => 'Lihat Jadwal Piket',
            'send_modal' => 1,
            'send_push' => 1,
            'target_group' => 'guru',
            'target_mode' => 'individual',
            'target_values' => [(int)$first['guru_id']],
        ], $senderUserId ?: null);
        return ['sent' => true, 'detail' => $notifRes];
    } catch (Exception $e) {
        return ['sent' => false, 'error' => $e->getMessage()];
    }
}

function savePiket($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $tanggal = isset($input['tanggal']) ? trim((string)$input['tanggal']) : date('Y-m-d');
    $guru_id = isset($input['guru_id']) ? (int)$input['guru_id'] : 0;
    $guru_diganti_id = !empty($input['guru_diganti_id']) ? (int)$input['guru_diganti_id'] : null;
    $kelas_id = !empty($input['kelas_id']) ? (int)$input['kelas_id'] : null;
    $jam_ke = isset($input['jam_ke']) ? trim((string)$input['jam_ke']) : '';
    $catatan = isset($input['catatan']) ? trim((string)$input['catatan']) : '';
    $sendNotif = !isset($input['send_notif']) || !empty($input['send_notif']);

    if ($guru_id <= 0) json_response(400, false, 'Guru piket wajib dipilih.');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
        json_response(400, false, 'Format tanggal tidak valid.');
    }

    // Server-side conflict validation (absent / teaching / double-booked piket)
    $conflictErr = piket_validate_assignment_conflict($tanggal, $guru_id, $jam_ke, $id);
    if ($conflictErr !== null) {
        json_response(409, false, $conflictErr);
    }

    try {
        if ($id > 0) {
            $stmt = db()->prepare("
                UPDATE acad_piket
                SET tanggal = ?, guru_id = ?, guru_diganti_id = ?, kelas_id = ?, jam_ke = ?, catatan = ?
                WHERE id = ?
            ");
            $stmt->execute([$tanggal, $guru_id, $guru_diganti_id, $kelas_id, $jam_ke !== '' ? $jam_ke : null, $catatan, $id]);
            $piketId = $id;
            $baseMsg = 'Piket berhasil diperbarui.';
        } else {
            $stmt = db()->prepare("
                INSERT INTO acad_piket (tanggal, guru_id, guru_diganti_id, kelas_id, jam_ke, catatan)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            $stmt->execute([$tanggal, $guru_id, $guru_diganti_id, $kelas_id, $jam_ke !== '' ? $jam_ke : null, $catatan]);
            $piketId = (int)db()->lastInsertId();
            $baseMsg = 'Piket berhasil ditambahkan.';
        }

        $notifStatus = null;
        if ($sendNotif && $piketId > 0) {
            $notifStatus = piket_send_guru_notification($piketId, (int)($user['user_id'] ?? 0));
            if (!empty($notifStatus['sent'])) {
                $baseMsg = ($id > 0 ? 'Piket diperbarui' : 'Piket ditambahkan') . ' & notifikasi terkirim ke Portal Guru!';
            }
        }

        json_response($id > 0 ? 200 : 201, true, $baseMsg, [
            'id' => $piketId,
            'notif' => $notifStatus
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Bulk save piket assignments from the daily/range Piket Board.
 */
function savePiketBulk($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $items = isset($input['items']) && is_array($input['items']) ? $input['items'] : [];
    $replaceScope = isset($input['replace_scope']) && is_array($input['replace_scope']) ? $input['replace_scope'] : [];
    $sendNotif = !isset($input['send_notif']) || !empty($input['send_notif']);

    if (empty($items) && empty($replaceScope)) {
        json_response(400, false, 'Tidak ada data penugasan piket yang dipilih untuk disimpan.');
    }

    // Intra-batch double-booking check per (tanggal, guru_id, jam_ke)
    $batchAssigned = []; // [tanggal][guru_id] => [jam_nums, ...]
    foreach ($items as $it) {
        $gId = (int)($it['guru_id'] ?? 0);
        $tgl = trim((string)($it['tanggal'] ?? ''));
        if ($gId <= 0 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tgl)) continue;
        $jNums = piket_parse_jam_numbers((string)($it['jam_ke'] ?? ''));
        foreach (($batchAssigned[$tgl][$gId] ?? []) as $prevJ) {
            if (piket_jams_overlap($jNums, $prevJ)) {
                $jamLbl = !empty($jNums) ? ('Jam ke-' . implode(', ', $jNums)) : 'Seharian';
                json_response(409, false, "Terdeteksi bentrok ganda: guru yang sama dipilih lebih dari sekali pada {$tgl} ({$jamLbl}).");
            }
        }
        $batchAssigned[$tgl][$gId][] = $jNums;
    }

    $pdo = db();
    $savedIds = [];
    $inserted = 0;
    $updated = 0;
    $cleared = 0;

    try {
        $pdo->beginTransaction();

        // If matrix mode sends replace_scope: [{ tanggal, guru_diganti_id }], cleanly replace per-jam rows for those absent teachers on those dates
        if (!empty($replaceScope)) {
            $stDelScope = $pdo->prepare("DELETE FROM acad_piket WHERE tanggal = ? AND guru_diganti_id = ?");
            foreach ($replaceScope as $sc) {
                $scTgl = trim((string)($sc['tanggal'] ?? ''));
                $scDig = (int)($sc['guru_diganti_id'] ?? 0);
                if ($scDig > 0 && preg_match('/^\d{4}-\d{2}-\d{2}$/', $scTgl)) {
                    $stDelScope->execute([$scTgl, $scDig]);
                    $cleared += $stDelScope->rowCount();
                }
            }
        }

        $stUpd = $pdo->prepare("
            UPDATE acad_piket
            SET tanggal = ?, guru_id = ?, guru_diganti_id = ?, kelas_id = ?, jam_ke = ?, catatan = ?
            WHERE id = ?
        ");
        $stFind = $pdo->prepare("
            SELECT id FROM acad_piket
            WHERE tanggal = ? AND guru_diganti_id <=> ? AND kelas_id <=> ? AND COALESCE(jam_ke,'') = ?
            LIMIT 1
        ");
        $stIns = $pdo->prepare("
            INSERT INTO acad_piket (tanggal, guru_id, guru_diganti_id, kelas_id, jam_ke, catatan)
            VALUES (?, ?, ?, ?, ?, ?)
        ");

        foreach ($items as $it) {
            $guruId = (int)($it['guru_id'] ?? 0);
            $tanggal = trim((string)($it['tanggal'] ?? ''));
            if ($guruId <= 0 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) continue;

            $id = !empty($replaceScope) ? 0 : (int)($it['id'] ?? 0);
            $digantiId = !empty($it['guru_diganti_id']) ? (int)$it['guru_diganti_id'] : null;
            $kelasId = !empty($it['kelas_id']) ? (int)$it['kelas_id'] : null;
            $jamKe = trim((string)($it['jam_ke'] ?? ''));
            $catatan = trim((string)($it['catatan'] ?? ''));

            if ($id <= 0 && $digantiId !== null) {
                $stFind->execute([$tanggal, $digantiId, $kelasId, $jamKe]);
                $foundId = (int)$stFind->fetchColumn();
                if ($foundId > 0) $id = $foundId;
            }

            if ($id > 0) {
                $stUpd->execute([$tanggal, $guruId, $digantiId, $kelasId, $jamKe !== '' ? $jamKe : null, $catatan, $id]);
                $savedIds[] = $id;
                $updated++;
            } else {
                $stIns->execute([$tanggal, $guruId, $digantiId, $kelasId, $jamKe !== '' ? $jamKe : null, $catatan]);
                $savedIds[] = (int)$pdo->lastInsertId();
                $inserted++;
            }
        }

        $pdo->commit();
    } catch (PDOException $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        json_response(500, false, 'Gagal menyimpan piket: ' . $e->getMessage());
    }

    // Group ALL assigned rows per (tanggal, guru_id) so a teacher assigned multiple classes/jams
    // receives ONE complete notification listing EVERY class & jam instead of dropping extra rows!
    $notifSent = 0;
    if ($sendNotif && !empty($savedIds)) {
        $senderId = (int)($user['user_id'] ?? 0);
        $ph = implode(',', array_fill(0, count($savedIds), '?'));
        $stAll = $pdo->prepare("SELECT id, tanggal, guru_id FROM acad_piket WHERE id IN ({$ph})");
        $stAll->execute($savedIds);
        $groupedIds = [];
        foreach ($stAll->fetchAll(PDO::FETCH_ASSOC) as $pi) {
            $nKey = $pi['tanggal'] . '_' . $pi['guru_id'];
            $groupedIds[$nKey][] = (int)$pi['id'];
        }
        foreach ($groupedIds as $idList) {
            $nr = piket_send_grouped_guru_notification($idList, $senderId);
            if (!empty($nr['sent'])) $notifSent++;
        }
    }

    $total = $inserted + $updated;
    $msg = $total > 0
        ? "Berhasil menyimpan {$total} penugasan piket."
        : "Penugasan piket dibersihkan ({$cleared} slot dikosongkan).";
    if ($sendNotif && $notifSent > 0) {
        $msg .= " Notifikasi terkirim ke {$notifSent} guru piket di WebApp Guru.";
    }
    json_response(200, true, $msg, [
        'saved_ids' => $savedIds,
        'inserted' => $inserted,
        'updated' => $updated,
        'cleared' => $cleared,
        'notif_sent' => $notifSent,
    ]);
}

function notifyPiket($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    acad_require_admin($user);

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID piket tidak valid.');

    $res = piket_send_guru_notification($id, (int)($user['user_id'] ?? 0));
    if (!empty($res['sent'])) {
        $d = $res['detail'] ?? [];
        $pushTxt = !empty($d['push_sent']) ? " (Push terkirim ke {$d['push_sent']} perangkat)" : ' (Tersimpan di Inbox & Modal Portal Guru)';
        json_response(200, true, 'Notifikasi piket terkirim ke akun guru!' . $pushTxt, $d);
    } else {
        json_response(400, false, $res['error'] ?? 'Gagal mengirim notifikasi piket.');
    }
}

function deletePiket($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    acad_require_admin($user);

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    try {
        $stmt = db()->prepare("DELETE FROM acad_piket WHERE id = ?");
        $stmt->execute([$id]);
        json_response(200, true, 'Piket berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function piket_build_matrix_data(string $tanggal, string $tanggal_akhir): array {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) $tanggal = date('Y-m-01');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal_akhir)) $tanggal_akhir = $tanggal;
    if ($tanggal_akhir < $tanggal) $tanggal_akhir = $tanggal;

    // Build chronological date columns (cap at 62 days to prevent runaway tables)
    $dates = [];
    $cur = new DateTime($tanggal);
    $end = new DateTime($tanggal_akhir);
    if ((int)$cur->diff($end)->days > 61) {
        $end = (clone $cur)->modify('+61 days');
        $tanggal_akhir = $end->format('Y-m-d');
    }
    $holidayDates = [];
    try {
        $stLib = db()->prepare("SELECT tanggal FROM acad_hari_libur WHERE tanggal BETWEEN ? AND ?");
        $stLib->execute([$tanggal, $tanggal_akhir]);
        $holidayDates = array_flip($stLib->fetchAll(PDO::FETCH_COLUMN));
    } catch (Exception $e) {}

    $monthsShort = [1=>'Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    while ($cur <= $end) {
        $ymd = $cur->format('Y-m-d');
        $dow = (int)$cur->format('N'); // 6=Sat, 7=Sun
        if ($dow < 6 && !isset($holidayDates[$ymd])) {
            $dates[] = [
                'ymd' => $ymd,
                'day' => (int)$cur->format('j'),
                'month_short' => $monthsShort[(int)$cur->format('n')] ?? '',
                'hari' => piket_day_name($ymd),
            ];
        }
        $cur->modify('+1 day');
    }

    $stmt = db()->prepare("
        SELECT p.id, p.tanggal, p.guru_id, p.jam_ke, u.nama_lengkap AS guru_nama
        FROM acad_piket p
        JOIN users u ON p.guru_id = u.id
        WHERE p.tanggal BETWEEN ? AND ?
        ORDER BY u.nama_lengkap ASC, p.tanggal ASC
    ");
    $stmt->execute([$tanggal, $tanggal_akhir]);
    $raw = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $teacherMap = [];
    $colTotals = [];
    foreach ($dates as $d) $colTotals[$d['ymd']] = 0;

    foreach ($raw as $r) {
        $gid = (int)$r['guru_id'];
        $ymd = (string)$r['tanggal'];
        $jp = piket_count_jp($r['jam_ke'] ?? '');

        if (!isset($teacherMap[$gid])) {
            $teacherMap[$gid] = [
                'guru_id' => $gid,
                'guru_nama' => (string)$r['guru_nama'],
                'counts' => [],
                'total' => 0,
                'total_sesi' => 0,
            ];
        }
        $teacherMap[$gid]['counts'][$ymd] = ($teacherMap[$gid]['counts'][$ymd] ?? 0) + $jp;
        $teacherMap[$gid]['total'] += $jp;
        $teacherMap[$gid]['total_sesi'] += 1;

        if (isset($colTotals[$ymd])) {
            $colTotals[$ymd] += $jp;
        }
    }

    $rows = array_values($teacherMap);
    usort($rows, static function ($a, $b) {
        if ($a['total'] !== $b['total']) return $b['total'] <=> $a['total'];
        return strcmp($a['guru_nama'], $b['guru_nama']);
    });

    $grandTotal = array_sum($colTotals);
    $school = piket_get_school_meta();

    $periodeLabel = ($tanggal === $tanggal_akhir)
        ? piket_format_tanggal_id($tanggal, true)
        : (piket_format_tanggal_id($tanggal, false) . ' - ' . piket_format_tanggal_id($tanggal_akhir, false));

    return [
        'tanggal' => $tanggal,
        'tanggal_akhir' => $tanggal_akhir,
        'periode_label' => $periodeLabel,
        'tgl_akhir_label' => piket_format_tanggal_id($tanggal_akhir, false),
        'dates' => $dates,
        'rows' => $rows,
        'col_totals' => $colTotals,
        'grand_total' => $grandTotal,
        'school' => $school,
    ];
}

function rekapPiket($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-01');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : date('Y-m-d');

        $matrix = piket_build_matrix_data($tanggal, $tanggal_akhir);
        // Legacy-compatible list + full matrix attached
        $legacy = array_map(static function ($r) {
            return [
                'guru_id' => $r['guru_id'],
                'guru_nama' => $r['guru_nama'],
                'total_piket' => $r['total'],
                'total_sesi' => $r['total_sesi'],
                'counts' => $r['counts'],
            ];
        }, $matrix['rows']);

        json_response(200, true, 'Rekap piket dimuat.', [
            'legacy' => $legacy,
            'matrix' => $matrix,
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function rekapPiketMatrix($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-01');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : date('Y-m-d');
        $matrix = piket_build_matrix_data($tanggal, $tanggal_akhir);
        json_response(200, true, 'Rekapitulasi piket dimuat.', $matrix);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function exportRekapPiketExcel($user) {
    $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-01');
    $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : date('Y-m-d');
    $wakaOverride = trim((string)($_GET['waka'] ?? ''));
    $kotaOverride = trim((string)($_GET['kota'] ?? ''));

    $m = piket_build_matrix_data($tanggal, $tanggal_akhir);
    $schoolName = htmlspecialchars($m['school']['school_name'] ?? 'Sekolah', ENT_QUOTES, 'UTF-8');
    $kota = htmlspecialchars($kotaOverride !== '' ? $kotaOverride : ($m['school']['school_city'] ?? 'Surabaya'), ENT_QUOTES, 'UTF-8');
    $waka = htmlspecialchars($wakaOverride !== '' ? $wakaOverride : ($m['school']['waka_kurikulum_name'] ?: '................................'), ENT_QUOTES, 'UTF-8');
    $dates = $m['dates'];
    $colCount = max(1, count($dates));
    $totalCols = $colCount + 3;

    $filename = "Rekapitulasi_Piket_{$m['tanggal']}_sd_{$m['tanggal_akhir']}.xls";
    header('Content-Type: application/vnd.ms-excel; charset=UTF-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Pragma: no-cache');
    header('Expires: 0');

    echo "\xEF\xBB\xBF";
    echo "<!DOCTYPE html><html><head><meta charset='UTF-8'><style>
        body { font-family: 'Times New Roman', Arial, sans-serif; font-size: 11pt; color: #000; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border: 1px solid #000; padding: 5px 7px; font-size: 10pt; }
        th { background: #f3f4f6; text-align: center; font-weight: bold; }
        .title { text-align: center; font-weight: bold; font-size: 13pt; border: none !important; }
        .sub { text-align: center; font-size: 11pt; border: none !important; }
        .noborder td { border: none !important; }
    </style></head><body>";

    echo "<table>";
    echo "<tr><td colspan='{$totalCols}' class='title'>REKAPITULASI PIKET</td></tr>";
    echo "<tr><td colspan='{$totalCols}' class='title'>{$schoolName}</td></tr>";
    echo "<tr><td colspan='{$totalCols}' class='sub'>Periode : " . htmlspecialchars($m['periode_label'], ENT_QUOTES, 'UTF-8') . "</td></tr>";
    echo "<tr><td colspan='{$totalCols}' style='border:none;height:10px;'></td></tr>";

    echo "<thead>";
    echo "<tr>";
    echo "<th rowspan='2' style='width:36px;'>No</th>";
    echo "<th rowspan='2' style='min-width:180px;'>Data Guru Piket</th>";
    echo "<th colspan='{$colCount}'>Tanggal</th>";
    echo "<th rowspan='2' style='width:50px;'>Tot</th>";
    echo "</tr><tr>";
    foreach ($dates as $d) {
        echo "<th style='width:28px;'>{$d['day']}</th>";
    }
    echo "</tr></thead><tbody>";

    if (empty($m['rows'])) {
        echo "<tr><td colspan='{$totalCols}' style='text-align:center;padding:14px;'>Belum ada data piket pada periode ini.</td></tr>";
    } else {
        foreach ($m['rows'] as $i => $r) {
            echo "<tr>";
            echo "<td style='text-align:center;'>" . ($i + 1) . "</td>";
            echo "<td>" . htmlspecialchars($r['guru_nama'], ENT_QUOTES, 'UTF-8') . "</td>";
            foreach ($dates as $d) {
                $val = (int)($r['counts'][$d['ymd']] ?? 0);
                echo "<td style='text-align:center;'>" . ($val > 0 ? $val : '-') . "</td>";
            }
            echo "<td style='text-align:center;font-weight:bold;'>{$r['total']}</td>";
            echo "</tr>";
        }
    }

    echo "<tr>";
    echo "<td colspan='2' style='text-align:right;font-weight:bold;'>Jumlah</td>";
    foreach ($dates as $d) {
        $ct = (int)($m['col_totals'][$d['ymd']] ?? 0);
        echo "<td style='text-align:center;font-weight:bold;'>" . ($ct > 0 ? $ct : '-') . "</td>";
    }
    echo "<td style='text-align:center;font-weight:bold;'>{$m['grand_total']}</td>";
    echo "</tr>";
    echo "</tbody></table>";

    $sigPadCols = max(1, $totalCols - 4);
    echo "<br><table class='noborder'>";
    echo "<tr><td colspan='{$sigPadCols}'></td><td colspan='4'>{$kota}, " . htmlspecialchars($m['tgl_akhir_label'], ENT_QUOTES, 'UTF-8') . "</td></tr>";
    echo "<tr><td colspan='{$sigPadCols}'></td><td colspan='4'>Waka. Kurikulum</td></tr>";
    echo "<tr><td colspan='{$totalCols}' style='height:45px;'></td></tr>";
    echo "<tr><td colspan='{$sigPadCols}'></td><td colspan='4'><u><strong>{$waka}</strong></u></td></tr>";
    echo "</table></body></html>";
    exit;
}

function exportDaftarPiketExcel($user) {
    $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
    $tanggal_akhir = isset($_GET['tanggal_akhir']) && $_GET['tanggal_akhir'] !== '' ? $_GET['tanggal_akhir'] : $tanggal;
    if ($tanggal_akhir < $tanggal) $tanggal_akhir = $tanggal;

    $stmt = db()->prepare("
        SELECT p.*, u1.nama_lengkap AS guru_piket_nama, u2.nama_lengkap AS guru_diganti_nama, k.nama_kelas
        FROM acad_piket p
        JOIN users u1 ON p.guru_id = u1.id
        LEFT JOIN users u2 ON p.guru_diganti_id = u2.id
        LEFT JOIN sch_kelas k ON p.kelas_id = k.id
        WHERE p.tanggal BETWEEN ? AND ?
        ORDER BY p.tanggal ASC, p.jam_ke ASC, u1.nama_lengkap ASC
    ");
    $stmt->execute([$tanggal, $tanggal_akhir]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $school = piket_get_school_meta();
    $schoolName = htmlspecialchars($school['school_name'], ENT_QUOTES, 'UTF-8');
    $periode = ($tanggal === $tanggal_akhir)
        ? piket_format_tanggal_id($tanggal, true)
        : (piket_format_tanggal_id($tanggal, false) . ' - ' . piket_format_tanggal_id($tanggal_akhir, false));

    $filename = "Daftar_Piket_Guru_{$tanggal}_sd_{$tanggal_akhir}.xls";
    header('Content-Type: application/vnd.ms-excel; charset=UTF-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Pragma: no-cache');
    header('Expires: 0');

    echo "\xEF\xBB\xBF<!DOCTYPE html><html><head><meta charset='UTF-8'><style>
        body { font-family: Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border: 1px solid #000; padding: 6px 8px; }
        th { background: #f3f4f6; text-align: center; }
    </style></head><body>";
    echo "<h3 style='text-align:center;margin:0;'>DAFTAR PIKET GURU</h3>";
    echo "<h4 style='text-align:center;margin:2px 0;'>{$schoolName}</h4>";
    echo "<p style='text-align:center;margin:2px 0 14px;'>Periode : " . htmlspecialchars($periode, ENT_QUOTES, 'UTF-8') . "</p>";
    echo "<table><thead><tr><th>No</th><th>Tanggal</th><th>Hari</th><th>Guru Piket</th><th>Menggantikan</th><th>Kelas</th><th>Jam Ke-</th><th>JP</th><th>Catatan</th></tr></thead><tbody>";
    if (empty($rows)) {
        echo "<tr><td colspan='9' style='text-align:center;'>Belum ada data piket.</td></tr>";
    } else {
        foreach ($rows as $i => $r) {
            echo "<tr>";
            echo "<td style='text-align:center;'>" . ($i + 1) . "</td>";
            echo "<td>" . htmlspecialchars($r['tanggal'], ENT_QUOTES, 'UTF-8') . "</td>";
            echo "<td>" . htmlspecialchars(piket_day_name($r['tanggal']), ENT_QUOTES, 'UTF-8') . "</td>";
            echo "<td>" . htmlspecialchars($r['guru_piket_nama'], ENT_QUOTES, 'UTF-8') . "</td>";
            echo "<td>" . htmlspecialchars($r['guru_diganti_nama'] ?: '-', ENT_QUOTES, 'UTF-8') . "</td>";
            echo "<td>" . htmlspecialchars($r['nama_kelas'] ?: 'Semua Kelas', ENT_QUOTES, 'UTF-8') . "</td>";
            echo "<td style='text-align:center;'>" . htmlspecialchars($r['jam_ke'] ?: 'Seharian', ENT_QUOTES, 'UTF-8') . "</td>";
            echo "<td style='text-align:center;'>" . piket_count_jp($r['jam_ke'] ?? '') . "</td>";
            echo "<td>" . htmlspecialchars($r['catatan'] ?: '-', ENT_QUOTES, 'UTF-8') . "</td>";
            echo "</tr>";
        }
    }
    echo "</tbody></table></body></html>";
    exit;
}

function availableGuru($user) {
    $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');

    try {
        $allGuru = piket_get_all_active_teachers();
        $lookups = piket_build_teacher_lookup($allGuru);
        $monthlyJp = piket_get_monthly_jp_map($tanggal);
        $ctx = piket_build_day_context($tanggal, $allGuru, $lookups, $monthlyJp);

        $piketCandidates = [];
        $busyTeachers = [];
        $absentTeachers = [];

        foreach ($allGuru as $g) {
            $gid = (int)$g['id'];
            $isAbsent = !empty($ctx['absent_ids'][$gid]);
            $jpCount = (int)($ctx['teacher_jp_count'][$gid] ?? 0);
            $hasSchedule = $jpCount > 0;
            $kesJams = array_keys($ctx['kesediaan_by_user'][$gid] ?? []);
            $hasKesToday = !empty($kesJams);
            $dayPiketCnt = count($ctx['existing_piket_busy_jams'][$gid] ?? []);

            $info = [
                'id' => $gid,
                'nama_lengkap' => $g['nama_lengkap'],
                'username' => $g['username'],
                'has_schedule' => $hasSchedule,
                'is_absent' => $isAbsent,
                'is_kesediaan_today' => $hasKesToday,
                'kesediaan_jams' => $kesJams,
                'day_piket_count' => $dayPiketCnt,
                'month_piket_jp' => (int)($monthlyJp[$gid] ?? 0),
                'total_jp' => $jpCount,
                'alasan_absen' => $ctx['absent_info'][$gid] ?? '',
                'classes' => $ctx['teacher_classes'][$gid] ?? [],
            ];

            if ($isAbsent) {
                $absentTeachers[] = $info;
            } elseif (!$hasSchedule) {
                $piketCandidates[] = $info;
            } else {
                $busyTeachers[] = $info;
            }
        }

        // Prioritize teachers marked available in sch_kesediaan today, then fewest piket count
        usort($piketCandidates, static function ($a, $b) {
            if ($a['is_kesediaan_today'] !== $b['is_kesediaan_today']) return $b['is_kesediaan_today'] <=> $a['is_kesediaan_today'];
            if ($a['day_piket_count'] !== $b['day_piket_count']) return $a['day_piket_count'] <=> $b['day_piket_count'];
            if ($a['month_piket_jp'] !== $b['month_piket_jp']) return $a['month_piket_jp'] <=> $b['month_piket_jp'];
            return strcmp($a['nama_lengkap'], $b['nama_lengkap']);
        });

        $allKelas = [];
        try {
            $allKelas = db()->query("SELECT id, nama_kelas, rombel FROM sch_kelas ORDER BY rombel ASC, nama_kelas ASC")->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $ek) {}
        if (empty($allKelas)) {
            try {
                $allKelas = db()->query("SELECT id, nama_kelas, tingkat AS rombel FROM ref_kelas ORDER BY tingkat ASC, nama_kelas ASC")->fetchAll(PDO::FETCH_ASSOC);
            } catch (Exception $er) {}
        }

        json_response(200, true, 'Data guru dan jadwal piket dimuat.', [
            'hari' => $ctx['hari'],
            'tanggal' => $tanggal,
            'piket_candidates' => $piketCandidates,
            'busy_teachers' => $busyTeachers,
            'absent_teachers' => $absentTeachers,
            'all_teachers' => $allGuru,
            'teacher_classes' => $ctx['teacher_classes'],
            'all_classes' => $allKelas,
            'available' => !empty($piketCandidates) ? $piketCandidates : $allGuru,
            'absent' => $absentTeachers,
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}
