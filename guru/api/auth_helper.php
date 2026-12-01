<?php
/**
 * Guru App — Shared Authentication Helper
 */
require_once __DIR__ . '/../../api/config.php';

function guru_auth() {
    $token = get_bearer_token(true);
    if (empty($token)) {
        json_response(401, false, 'Token tidak ditemukan.');
    }

    $stmt = db()->prepare("
        SELECT u.id as user_id, u.username, u.kode_guru, u.nama_lengkap, u.role, u.avatar, u.tupoksi, u.jabatan
        FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1 AND u.role = 'guru'
    ");
    $stmt->execute([$token]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        json_response(401, false, 'Sesi tidak valid atau telah berakhir.');
    }

    return $user;
}

/**
 * Resolve sch_guru.id for an authenticated teacher user cleanly.
 */
function guru_find_sch_guru_id(array $user): ?int {
    $candidates = array_values(array_unique(array_filter([
        trim((string)($user['username'] ?? '')),
        trim((string)($user['kode_guru'] ?? ''))
    ])));
    if (!empty($candidates)) {
        $stmt = db()->prepare("SELECT id, kode_guru, singkatan FROM sch_guru WHERE kode_guru = ? OR singkatan = ? LIMIT 1");
        foreach ($candidates as $cand) {
            $stmt->execute([$cand, $cand]);
            $id = $stmt->fetchColumn();
            if ($id) return (int)$id;
        }
    }
    $nama = trim((string)($user['nama_lengkap'] ?? ''));
    if ($nama !== '') {
        $stmtN = db()->prepare("SELECT id FROM sch_guru WHERE LOWER(TRIM(nama_guru)) = LOWER(?) LIMIT 1");
        $stmtN->execute([$nama]);
        $id = $stmtN->fetchColumn();
        if ($id) return (int)$id;
    }
    return null;
}

/**
 * Merge consecutive periods of the same class & subject using Admin E-Jadwal lesson numbers (jb.nama_jam).
 */
function guru_merge_schedule_slots(array $rawSchedules, array $filledJurnals = []): array {
    if (empty($rawSchedules)) return [];

    $finalize = static function ($slot) use ($filledJurnals) {
        if (count($slot['jam_list']) > 1) {
            $slot['jam_ke'] = $slot['jam_start'] . '-' . $slot['jam_end'];
            $slot['nama_jam'] = 'Jam ke ' . $slot['jam_start'] . ' - ' . $slot['jam_end'];
            $slot['raw_jam_ke'] = $slot['raw_jam_start'] . '-' . $slot['raw_jam_end'];
        } else {
            $slot['jam_ke'] = (string)$slot['jam_start'];
            $slot['nama_jam'] = 'Jam ke ' . $slot['jam_start'];
            $slot['raw_jam_ke'] = (string)$slot['raw_jam_start'];
        }

        $slot['jurnal_filled'] = false;
        $slot['jurnal_id'] = null;
        $matchPools = array_unique(array_merge($slot['jam_list'], $slot['raw_jam_list']));

        foreach ($filledJurnals as $jr) {
            if ($jr['kelas_id'] == $slot['kelas_id'] && $jr['mapel_id'] == $slot['mapel_id']) {
                $jrJam = trim((string)$jr['jam_ke']);
                if ($jrJam === $slot['jam_ke'] || $jrJam === $slot['raw_jam_ke'] || in_array((int)$jrJam, $matchPools, true)) {
                    $slot['jurnal_filled'] = true;
                    $slot['jurnal_id'] = (int)$jr['id'];
                    break;
                }
                if (preg_match('/(\d+)\s*-\s*(\d+)/', $jrJam, $m)) {
                    $start = (int)$m[1];
                    $end = (int)$m[2];
                    foreach ($matchPools as $jVal) {
                        if ($jVal >= $start && $jVal <= $end) {
                            $slot['jurnal_filled'] = true;
                            $slot['jurnal_id'] = (int)$jr['id'];
                            break 2;
                        }
                    }
                }
            }
        }

        return $slot;
    };

    $merged = [];
    $current = null;

    foreach ($rawSchedules as $slot) {
        $rawJam = (int)$slot['jam_ke'];
        $namaStr = trim((string)($slot['nama_jam'] ?? ''));
        $dispJam = ctype_digit($namaStr) ? (int)$namaStr : $rawJam;

        if ($current === null) {
            $current = $slot;
            $current['jam_list'] = [$dispJam];
            $current['jam_start'] = $dispJam;
            $current['jam_end'] = $dispJam;
            $current['raw_jam_list'] = [$rawJam];
            $current['raw_jam_start'] = $rawJam;
            $current['raw_jam_end'] = $rawJam;
            $current['total_jp'] = 1;
        } else {
            $isSameClass = ($current['kelas_id'] == $slot['kelas_id']);
            $isSameMapel = ($current['mapel_id'] == $slot['mapel_id']);
            $isConsecutiveGrid = ($rawJam === $current['raw_jam_end'] + 1);
            $isConsecutiveDisp = ($dispJam === $current['jam_end'] + 1);

            if ($isSameClass && $isSameMapel && $isConsecutiveGrid && $isConsecutiveDisp) {
                $current['jam_list'][] = $dispJam;
                $current['jam_end'] = $dispJam;
                $current['raw_jam_list'][] = $rawJam;
                $current['raw_jam_end'] = $rawJam;
                $current['total_jp'] += 1;
            } else {
                $merged[] = $finalize($current);
                $current = $slot;
                $current['jam_list'] = [$dispJam];
                $current['jam_start'] = $dispJam;
                $current['jam_end'] = $dispJam;
                $current['raw_jam_list'] = [$rawJam];
                $current['raw_jam_start'] = $rawJam;
                $current['raw_jam_end'] = $rawJam;
                $current['total_jp'] = 1;
            }
        }
    }

    if ($current !== null) {
        $merged[] = $finalize($current);
    }

    return $merged;
}

/**
 * Expand jam_ke string (e.g. "1-3", "1, 2, 4") into ordered list of individual period tokens.
 */
function guru_parse_jam_tokens($jamStr): array {
    $raw = trim((string)$jamStr);
    if ($raw === '') return [];
    $tokens = [];
    foreach (preg_split('/\s*,\s*/', $raw) as $part) {
        if ($part === '') continue;
        if (preg_match('/^(\d+)\s*-\s*(\d+)$/', $part, $m)) {
            $a = (int)$m[1];
            $b = (int)$m[2];
            if ($a <= $b && ($b - $a) <= 20) {
                for ($i = $a; $i <= $b; $i++) {
                    $tokens[] = (string)$i;
                }
                continue;
            }
        }
        $tokens[] = $part;
    }
    return array_values(array_unique($tokens));
}

/**
 * Fetch piket assignments (acad_piket) for a teacher user within an optional date window.
 */
function guru_get_piket_assignments(int $userId, ?string $startDate = null, ?string $endDate = null): array {
    if ($userId <= 0) return [];
    $days = [
        'Sunday' => 'Minggu', 'Monday' => 'Senin', 'Tuesday' => 'Selasa',
        'Wednesday' => 'Rabu', 'Thursday' => 'Kamis', 'Friday' => 'Jumat', 'Saturday' => 'Sabtu'
    ];
    try {
        $sql = "
            SELECT p.id, p.tanggal, p.guru_id, p.guru_diganti_id, p.kelas_id, p.jam_ke, p.catatan,
                   u2.nama_lengkap AS guru_diganti_nama,
                   k.nama_kelas
            FROM acad_piket p
            LEFT JOIN users u2 ON p.guru_diganti_id = u2.id
            LEFT JOIN sch_kelas k ON p.kelas_id = k.id
            WHERE p.guru_id = ?
        ";
        $params = [$userId];
        if ($startDate !== null && $endDate !== null) {
            $sql .= " AND p.tanggal BETWEEN ? AND ?";
            $params[] = $startDate;
            $params[] = $endDate;
        } elseif ($startDate !== null) {
            $sql .= " AND p.tanggal >= ?";
            $params[] = $startDate;
        }
        $sql .= " ORDER BY p.tanggal ASC, p.jam_ke ASC, p.id ASC";
        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$r) {
            $ts = strtotime((string)$r['tanggal']);
            $r['hari'] = $ts ? ($days[date('l', $ts)] ?? '') : '';
            $jamClean = trim((string)($r['jam_ke'] ?? ''));
            $r['jam_display'] = $jamClean !== '' ? ('Jam ke-' . $jamClean) : 'Seharian / Umum';
            $r['jam_slots'] = guru_parse_jam_tokens($jamClean);
            $r['nama_kelas'] = $r['nama_kelas'] ?: 'Semua Kelas';
        }
        unset($r);
        return $rows;
    } catch (Exception $e) {
        return [];
    }
}
