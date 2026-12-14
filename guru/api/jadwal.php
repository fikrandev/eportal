<?php
/**
 * Guru App — Jadwal Mengajar API
 * Returns schedule filtered by logged-in teacher
 */
require_once __DIR__ . '/auth_helper.php';
$user = guru_auth();

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'daily':
    case 'today':
        getJadwalToday($user);
        break;
    case 'weekly':
        getJadwalWeekly($user);
        break;
    case 'by_date':
        getJadwalByDateRaw($user);
        break;
    case 'piket_list':
        getGuruPiketList($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Helper delegates to shared guru_merge_schedule_slots in auth_helper.php
 */
function mergeConsecutiveScheduleSlots($rawSchedules, $filledJurnals = []) {
    return guru_merge_schedule_slots($rawSchedules, $filledJurnals);
}

/**
 * Get today's schedule for the logged-in teacher
 */
function getJadwalToday($user) {
    try {
        $dayMap = [
            1 => 'Senin',
            2 => 'Selasa',
            3 => 'Rabu',
            4 => 'Kamis',
            5 => 'Jumat',
            6 => 'Sabtu',
            7 => 'Minggu'
        ];
        
        $hariParam = isset($_GET['hari']) ? $_GET['hari'] : '';
        if (!empty($hariParam) && in_array($hariParam, $dayMap)) {
            $hariIni = $hariParam;
        } else {
            $dayOfWeek = (int)date('N');
            $hariIni = $dayMap[$dayOfWeek] ?? 'Senin';
        }

        $schGuruId = guru_find_sch_guru_id($user);
        $today = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $jadwal = [];

        if ($schGuruId) {
            $stmt = db()->prepare("
                SELECT j.id,
                       k.id as kelas_id, k.nama_kelas, k.rombel,
                       jb.hari, jb.jam_ke, jb.tipe, jb.nama_jam,
                       m.id as mapel_id, m.nama_mapel, m.kode_mapel,
                       d.jp
                FROM sch_jadwal j
                JOIN sch_kelas k ON j.kelas_id = k.id
                JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                JOIN sch_distribusi d ON j.distribusi_id = d.id
                JOIN sch_mapel m ON d.mapel_id = m.id
                WHERE d.guru_id = ? AND jb.hari = ?
                ORDER BY jb.jam_ke ASC
            ");
            $stmt->execute([$schGuruId, $hariIni]);
            $rawJadwal = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Check which slots already have jurnal entries for today
            $activeYear = get_active_academic_year();
            $yearId = $activeYear['id'] ?? 0;

            $stmtJurnal = db()->prepare("
                SELECT id, id as jurnal_id, jam_ke, kelas_id, mapel_id
                FROM acad_jurnal
                WHERE guru_id = ? AND tanggal = ? AND academic_year_id = ?
            ");
            $stmtJurnal->execute([$user['user_id'], $today, $yearId]);
            $jurnalList = $stmtJurnal->fetchAll(PDO::FETCH_ASSOC);

            // Merge consecutive schedules of same class & subject
            $jadwal = mergeConsecutiveScheduleSlots($rawJadwal, $jurnalList);
        }

        $piketList = guru_get_piket_assignments((int)$user['user_id'], $today, $today);

        json_response(200, true, 'Data jadwal dimuat.', [
            'hari' => $hariIni,
            'tanggal' => $today,
            'jadwal' => $jadwal,
            'piket' => $piketList
        ]);

    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Get weekly schedule for the logged-in teacher
 */
function getJadwalWeekly($user) {
    try {
        $schGuruId = guru_find_sch_guru_id($user);
        $hariOrder = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        $rawGrouped = [];
        $piketGrouped = [];
        foreach ($hariOrder as $h) {
            $rawGrouped[$h] = [];
            $piketGrouped[$h] = [];
        }

        $totalJP = 0;
        if ($schGuruId) {
            $stmt = db()->prepare("
                SELECT j.id,
                       k.id as kelas_id, k.nama_kelas, k.rombel,
                       jb.hari, jb.jam_ke, jb.tipe, jb.nama_jam,
                       m.id as mapel_id, m.nama_mapel, m.kode_mapel,
                       d.jp
                FROM sch_jadwal j
                JOIN sch_kelas k ON j.kelas_id = k.id
                JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                JOIN sch_distribusi d ON j.distribusi_id = d.id
                JOIN sch_mapel m ON d.mapel_id = m.id
                WHERE d.guru_id = ?
                ORDER BY 
                    CASE jb.hari
                        WHEN 'Senin' THEN 1 WHEN 'Selasa' THEN 2 WHEN 'Rabu' THEN 3
                        WHEN 'Kamis' THEN 4 WHEN 'Jumat' THEN 5 WHEN 'Sabtu' THEN 6 ELSE 7
                    END,
                    jb.jam_ke ASC
            ");
            $stmt->execute([$schGuruId]);
            $allJadwal = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($allJadwal as $j) {
                if (isset($rawGrouped[$j['hari']])) {
                    $rawGrouped[$j['hari']][] = $j;
                }
                $totalJP++;
            }
        }

        // Merge consecutive slots for each day
        $grouped = [];
        foreach ($rawGrouped as $h => $slots) {
            $grouped[$h] = mergeConsecutiveScheduleSlots($slots, []);
        }

        // Fetch this week's piket (Senin..Sabtu) and all upcoming piket from today onward
        $mondayTs = strtotime('monday this week');
        $mondayDate = date('Y-m-d', $mondayTs);
        $saturdayDate = date('Y-m-d', strtotime('+5 days', $mondayTs));
        $weekPiketRows = guru_get_piket_assignments((int)$user['user_id'], $mondayDate, $saturdayDate);
        foreach ($weekPiketRows as $pr) {
            if (isset($piketGrouped[$pr['hari']])) {
                $piketGrouped[$pr['hari']][] = $pr;
            }
        }
        $piketUpcoming = guru_get_piket_assignments((int)$user['user_id'], date('Y-m-d'));

        json_response(200, true, 'Data jadwal mingguan dimuat.', [
            'jadwal' => $grouped,
            'piket' => $piketGrouped,
            'piket_upcoming' => $piketUpcoming,
            'total_jp' => $totalJP,
            'total_hari_mengajar' => count(array_filter($grouped, fn($v) => !empty($v)))
        ]);

    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Raw per-jam schedule for a specific YYYY-MM-DD date (used by PTK Izin Pilih Jam)
 */
function getJadwalByDateRaw($user) {
    $tanggal = isset($_GET['tanggal']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['tanggal'])
        ? $_GET['tanggal'] : date('Y-m-d');
    $dayMap = [1 => 'Senin', 2 => 'Selasa', 3 => 'Rabu', 4 => 'Kamis', 5 => 'Jumat', 6 => 'Sabtu', 7 => 'Minggu'];
    $dow = (int)date('N', strtotime($tanggal));
    $hari = $dayMap[$dow] ?? 'Senin';

    try {
        $schGuruId = guru_find_sch_guru_id($user);
        $slots = [];
        if ($schGuruId) {
            $stmt = db()->prepare("
                SELECT jb.jam_ke, jb.nama_jam, k.id AS kelas_id, k.nama_kelas, m.nama_mapel
                FROM sch_jadwal j
                JOIN sch_kelas k ON j.kelas_id = k.id
                JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                JOIN sch_distribusi d ON j.distribusi_id = d.id
                JOIN sch_mapel m ON d.mapel_id = m.id
                WHERE d.guru_id = ? AND jb.hari = ?
                  AND (jb.tipe = 'Pembelajaran' OR jb.tipe IS NULL OR jb.tipe = '')
                ORDER BY jb.jam_ke ASC
            ");
            $stmt->execute([$schGuruId, $hari]);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
                $nj = trim((string)($r['nama_jam'] ?? ''));
                $dispJam = ctype_digit($nj) ? (int)$nj : (int)$r['jam_ke'];
                $slots[] = [
                    'jam_ke' => $dispJam,
                    'nama_jam' => $nj,
                    'kelas_id' => (int)$r['kelas_id'],
                    'nama_kelas' => (string)$r['nama_kelas'],
                    'nama_mapel' => (string)$r['nama_mapel'],
                ];
            }
            usort($slots, static fn($a, $b) => $a['jam_ke'] <=> $b['jam_ke']);
        }
        json_response(200, true, 'OK', [
            'tanggal' => $tanggal,
            'hari' => $hari,
            'slots' => $slots,
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

/**
 * Dedicated Piket list for Guru WebApp menu PIKET (#/piket)
 */
function getGuruPiketList($user) {
    try {
        $today = date('Y-m-d');
        $past60 = date('Y-m-d', strtotime('-60 days'));
        $uid = (int)$user['user_id'];

        $todayList = guru_get_piket_assignments($uid, $today, $today);
        $upcomingAll = guru_get_piket_assignments($uid, $today);
        $upcomingList = array_values(array_filter($upcomingAll, static fn($x) => ($x['tanggal'] ?? '') > $today));
        $historyAll = guru_get_piket_assignments($uid, $past60, date('Y-m-d', strtotime('-1 day')));
        usort($historyAll, static fn($a, $b) => strcmp((string)$b['tanggal'], (string)$a['tanggal']));

        $ym = date('Y-m');
        $monthList = guru_get_piket_assignments($uid, $ym . '-01', date('Y-m-t'));
        $monthJp = 0;
        foreach ($monthList as $m) {
            $slots = is_array($m['jam_slots'] ?? null) ? $m['jam_slots'] : [];
            $monthJp += max(1, count($slots));
        }

        json_response(200, true, 'Data piket dimuat.', [
            'tanggal' => $today,
            'today' => $todayList,
            'upcoming' => $upcomingList,
            'history' => $historyAll,
            'month_jp' => $monthJp,
            'month_count' => count($monthList),
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}
