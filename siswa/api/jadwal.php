<?php
require_once __DIR__ . '/auth_helper.php';
$siswa = siswa_auth();

try {
    $pdo = db();
    $kelas = trim((string)($siswa['kelas'] ?? ''));

    // 1. Fetch class lessons from sch_jadwal
    $stmt = $pdo->prepare("
        SELECT jb.hari, jb.jam_ke, jb.tipe, jb.nama_jam,
               m.id AS mapel_id, m.nama_mapel,
               d.guru_id, COALESCE(u.nama_lengkap, g.nama_guru) AS nama_guru
        FROM sch_jadwal j
        JOIN sch_kelas k ON j.kelas_id = k.id
        JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
        JOIN sch_distribusi d ON j.distribusi_id = d.id
        JOIN sch_mapel m ON d.mapel_id = m.id
        JOIN sch_guru g ON d.guru_id = g.id
        LEFT JOIN users u ON g.kode_guru COLLATE utf8mb4_unicode_ci = u.username COLLATE utf8mb4_unicode_ci AND u.status = 1
        WHERE TRIM(k.nama_kelas) = ?
          AND NOT EXISTS (
              SELECT 1 FROM users ux
              WHERE ux.status = 0
                AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                     OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
          )
        ORDER BY FIELD(jb.hari, 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'), jb.jam_ke ASC
    ");
    $stmt->execute([$kelas]);
    $rawLessons = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Index lessons by [hari][jam_ke] and track last scheduled grid slot per day
    $lessonsByDayJam = [];
    $maxJamByDay = [];
    foreach ($rawLessons as $row) {
        $h = trim((string)$row['hari']);
        $jk = (int)$row['jam_ke'];
        $lessonsByDayJam[$h][$jk] = $row;
        if (!isset($maxJamByDay[$h]) || $jk > $maxJamByDay[$h]) {
            $maxJamByDay[$h] = $jk;
        }
    }

    // 2. Fetch master daily grid (sch_jam_belajar) so Upacara / Pembiasaan / Istirahat match Admin E-Jadwal
    $allJams = $pdo->query("
        SELECT hari, jam_ke, tipe, nama_jam
        FROM sch_jam_belajar
        ORDER BY FIELD(hari, 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'), jam_ke ASC
    ")->fetchAll(PDO::FETCH_ASSOC);

    $jamsByDay = [];
    foreach ($allJams as $jb) {
        $h = trim((string)$jb['hari']);
        $jamsByDay[$h][] = $jb;
    }

    $grouped = [];
    $hariOrder = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    foreach ($hariOrder as $hari) {
        if (empty($lessonsByDayJam[$hari])) continue;

        $daySlots = $jamsByDay[$hari] ?? [];
        $maxJam = $maxJamByDay[$hari] ?? 0;

        // Build chronological list (non-KBM markers + lessons) and merge consecutive identical lessons
        $timeline = [];
        $currentLesson = null;

        $flushLesson = static function (&$cur) use (&$timeline) {
            if ($cur === null) return;
            $labelJam = ($cur['jam_start'] === $cur['jam_end'])
                ? ('Jam ke ' . $cur['jam_start'])
                : ('Jam ke ' . $cur['jam_start'] . ' - ' . $cur['jam_end']);
            $timeline[] = [
                'hari' => $cur['hari'],
                'jam_ke' => (string)(($cur['jam_start'] === $cur['jam_end']) ? $cur['jam_start'] : ($cur['jam_start'] . '-' . $cur['jam_end'])),
                'nama_jam' => $labelJam,
                'tipe' => 'Pembelajaran',
                'nama_mapel' => $cur['nama_mapel'],
                'nama_guru' => $cur['nama_guru'],
                'jp' => $cur['jp']
            ];
            $cur = null;
        };

        foreach ($daySlots as $jb) {
            $jk = (int)$jb['jam_ke'];
            if ($jk > $maxJam) break;

            $tipe = trim((string)$jb['tipe']);
            if ($tipe !== 'Pembelajaran') {
                $flushLesson($currentLesson);
                $labelNonKbm = trim((string)$jb['nama_jam']) ?: $tipe;
                // Deduplicate adjacent identical non-KBM markers (e.g. 2 slots of Upacara)
                $lastIdx = count($timeline) - 1;
                if ($lastIdx >= 0 && $timeline[$lastIdx]['tipe'] === $tipe && strcasecmp($timeline[$lastIdx]['nama_mapel'], $labelNonKbm) === 0) {
                    continue;
                }
                $timeline[] = [
                    'hari' => $hari,
                    'jam_ke' => (string)$jk,
                    'nama_jam' => $labelNonKbm,
                    'tipe' => $tipe,
                    'nama_mapel' => $labelNonKbm,
                    'nama_guru' => '',
                    'jp' => 0
                ];
                continue;
            }

            if (!isset($lessonsByDayJam[$hari][$jk])) {
                $flushLesson($currentLesson);
                continue;
            }

            $slot = $lessonsByDayJam[$hari][$jk];
            $namaStr = trim((string)$slot['nama_jam']);
            $dispJam = ctype_digit($namaStr) ? (int)$namaStr : $jk;

            if (
                $currentLesson !== null
                && (int)$currentLesson['mapel_id'] === (int)$slot['mapel_id']
                && (int)$currentLesson['guru_id'] === (int)$slot['guru_id']
                && $jk === ($currentLesson['raw_jam_end'] + 1)
                && $dispJam === ($currentLesson['jam_end'] + 1)
            ) {
                $currentLesson['jam_end'] = $dispJam;
                $currentLesson['raw_jam_end'] = $jk;
                $currentLesson['jp']++;
            } else {
                $flushLesson($currentLesson);
                $currentLesson = [
                    'hari' => $hari,
                    'mapel_id' => $slot['mapel_id'],
                    'guru_id' => $slot['guru_id'],
                    'nama_mapel' => $slot['nama_mapel'],
                    'nama_guru' => $slot['nama_guru'],
                    'jam_start' => $dispJam,
                    'jam_end' => $dispJam,
                    'raw_jam_end' => $jk,
                    'jp' => 1
                ];
            }
        }
        $flushLesson($currentLesson);

        if (!empty($timeline)) {
            $grouped[$hari] = $timeline;
        }
    }

    json_response(200, true, 'Jadwal berhasil dimuat', $grouped);
} catch (Exception $e) {
    json_response(500, false, $e->getMessage());
}
