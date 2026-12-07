<?php
/**
 * E-Academic Dashboard API (Enriched & Real-Time)
 * Menyediakan statistik terpadu: Murid (per kelas/JK/wali kelas & umur),
 * Guru/PTK (Pendidik vs Tenaga Kependidikan, JK, Tupoksi, Kepegawaian, Sertifikasi,
 * Ijazah Terakhir, Umur, TMT, Pensiun tahun berjalan & H-6 bulan), serta
 * metrik operasional KBM, Presensi, Piket, dan Perangkat Ajar.
 */
if (!defined('ACAD_DASHBOARD_LIB_ONLY')) {
    require_once __DIR__ . '/auth_helper.php';
}
if (!function_exists('ptk_classify_kategori')) {
    require_once __DIR__ . '/../../../api/migration_helper.php';
}
require_once __DIR__ . '/../../e-absen/api/absen_helper.php';

function academic_parse_date(?string $raw): ?DateTimeImmutable {
    $val = trim((string)$raw);
    if ($val === '' || $val === '0000-00-00' || strpos($val, '0000-') === 0) {
        return null;
    }
    try {
        $dt = new DateTimeImmutable($val);
        $y = (int)$dt->format('Y');
        if ($y < 1920 || $y > 2100) return null;
        return $dt;
    } catch (Exception $e) {
        return null;
    }
}

function academic_compute_age(?string $birthRaw, DateTimeImmutable $today): ?int {
    $dob = academic_parse_date($birthRaw);
    if (!$dob || $dob > $today) return null;
    return (int)$dob->diff($today)->y;
}

function academic_normalize_gender(?string $raw): string {
    $v = strtoupper(trim((string)$raw));
    if ($v === '') return 'Belum Diisi';
    if (in_array($v, ['L', 'LAKI-LAKI', 'LAKI', 'PRIA', 'M'], true) || strpos($v, 'LAKI') !== false) return 'L';
    if (in_array($v, ['P', 'PEREMPUAN', 'WANITA', 'W', 'F'], true) || strpos($v, 'PEREMPUAN') !== false || strpos($v, 'WANITA') !== false) return 'P';
    return 'Belum Diisi';
}

function academic_normalize_kepegawaian(?string $raw): string {
    $v = trim((string)$raw);
    if ($v === '' || $v === '-') return 'Belum Diisi';
    $u = strtoupper($v);
    if (preg_match('/\b(GTT|GTY|PTT|PTY)\b/', $u, $m)) {
        return $m[1];
    }
    return $v;
}

/**
 * Hitung profil & proyeksi pensiun PTK berdasarkan tanggal lahir & status kepegawaian:
 * - GTT / GTY = 60 tahun
 * - PTT / PTY = 58 tahun
 * - Fallback jika status kepegawaian tidak menyebutkan kode tersebut: Pendidik = 60 tahun, TK = 58 tahun.
 * Termasuk jendela peringatan H-6 bulan sebelum tanggal pensiun dan tahun berjalan.
 */
function academic_compute_ptk_retirement(array $ptk, DateTimeImmutable $today): ?array {
    $dob = academic_parse_date($ptk['tgl_lahir'] ?? null);
    if (!$dob) return null;

    $kategori = ptk_classify_kategori($ptk['kategori_ptk'] ?? null, $ptk['tupoksi'] ?? '', $ptk['jabatan'] ?? '');
    $kepegawaianRaw = strtoupper(trim((string)($ptk['status_guru'] ?? '')));

    if (strpos($kepegawaianRaw, 'PTT') !== false || strpos($kepegawaianRaw, 'PTY') !== false) {
        $batasUsia = 58;
        $aturan = strpos($kepegawaianRaw, 'PTY') !== false ? 'PTY (58 Th)' : 'PTT (58 Th)';
    } elseif (strpos($kepegawaianRaw, 'GTT') !== false || strpos($kepegawaianRaw, 'GTY') !== false) {
        $batasUsia = 60;
        $aturan = strpos($kepegawaianRaw, 'GTY') !== false ? 'GTY (60 Th)' : 'GTT (60 Th)';
    } elseif ($kategori === 'Tenaga Kependidikan') {
        $batasUsia = 58;
        $aturan = 'Default TK (58 Th)';
    } else {
        $batasUsia = 60;
        $aturan = 'Default Pendidik (60 Th)';
    }

    $tglPensiun = $dob->modify('+' . $batasUsia . ' years');
    $tglHMin6 = $tglPensiun->modify('-6 months');

    $currentYear = (int)$today->format('Y');
    $pensiunYear = (int)$tglPensiun->format('Y');
    $hMin6Year = (int)$tglHMin6->format('Y');

    $inSixMonthWindow = ($today >= $tglHMin6 && $today <= $tglPensiun);
    $retiresThisYear = ($pensiunYear === $currentYear);
    $warningThisYear = ($hMin6Year === $currentYear);
    $isPast = ($today > $tglPensiun);

    $diffDays = (int)$today->diff($tglPensiun)->format('%r%a');
    if ($isPast) {
        $statusKode = 'lewat_batas';
        $statusLabel = 'Lewat Usia Pensiun (' . abs($diffDays) . ' hr lalu)';
    } elseif ($inSixMonthWindow) {
        $statusKode = 'h_min_6';
        $sisaBln = max(0, (int)round($diffDays / 30));
        $statusLabel = $diffDays === 0
            ? 'Pensiun Hari Ini'
            : ($sisaBln >= 1 ? "H-6 Bulan (~{$sisaBln} bln lagi)" : "H-6 Bulan ({$diffDays} hr lagi)");
    } elseif ($retiresThisYear) {
        $statusKode = 'tahun_berjalan';
        $statusLabel = "Pensiun Tahun {$currentYear}";
    } elseif ($warningThisYear) {
        $statusKode = 'h_min_6_tahun_ini';
        $statusLabel = 'Masuk H-6 Bulan (' . $tglHMin6->format('d/m/Y') . ')';
    } else {
        $statusKode = 'mendatang';
        $statusLabel = 'Pensiun ' . $pensiunYear;
    }

    return [
        'id' => (int)($ptk['id'] ?? 0),
        'nama_lengkap' => (string)($ptk['nama_lengkap'] ?? '-'),
        'kategori_ptk' => $kategori,
        'tupoksi' => trim((string)($ptk['tupoksi'] ?? '')) ?: '-',
        'status_guru' => academic_normalize_kepegawaian($ptk['status_guru'] ?? ''),
        'tgl_lahir' => $dob->format('Y-m-d'),
        'usia_sekarang' => (int)$dob->diff($today)->y,
        'batas_usia' => $batasUsia,
        'aturan' => $aturan,
        'tgl_pensiun' => $tglPensiun->format('Y-m-d'),
        'tgl_h_min_6' => $tglHMin6->format('Y-m-d'),
        'pensiun_year' => $pensiunYear,
        'h_min_6_year' => $hMin6Year,
        'in_six_month_window' => $inSixMonthWindow,
        'retires_this_year' => $retiresThisYear,
        'warning_this_year' => $warningThisYear,
        'is_past' => $isPast,
        'sisa_hari' => $diffDays,
        'status_kode' => $statusKode,
        'status_label' => $statusLabel
    ];
}

/**
 * Extract grade level (10, 11, 12, etc.) from class name / ref_kelas tingkat (aligned with Admin Dashboard).
 */
function academic_extract_tingkat_kelas(string $kelasName, ?string $refTingkat = null): string {
    $candidates = [];
    if ($refTingkat !== null && trim($refTingkat) !== '') {
        $candidates[] = trim($refTingkat);
    }
    $candidates[] = trim($kelasName);

    $romanMap = [
        'XII' => '12', 'XI' => '11', 'X' => '10',
        'IX' => '9', 'VIII' => '8', 'VII' => '7',
        'VI' => '6', 'V' => '5', 'IV' => '4', 'III' => '3', 'II' => '2', 'I' => '1'
    ];

    foreach ($candidates as $raw) {
        if ($raw === '') continue;
        $cleaned = preg_replace('/^kelas\s+/i', '', $raw);
        if (preg_match('/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)(?=\b|[\s.\-_0-9]|$)/i', $cleaned, $m)) {
            $key = strtoupper($m[1]);
            if (isset($romanMap[$key])) {
                return $romanMap[$key];
            }
        }
        if (preg_match('/^(\d{1,2})(?=\b|[\s.\-_a-zA-Z]|$)/', $cleaned, $m)) {
            return (string)((int)$m[1]);
        }
    }

    return 'Lainnya';
}

/**
 * Aggregate active rombel count and student L/P/Total per grade level (10, 11, 12, etc.).
 */
function academic_build_rombel_summary(array $students, array $classDirectory = []): array {
    $refTingkatMap = [];
    foreach ($classDirectory as $rk) {
        $nama = strtolower(trim((string)($rk['nama_kelas'] ?? '')));
        $t = trim((string)($rk['tingkat'] ?? ''));
        if ($nama !== '' && $t !== '' && !isset($refTingkatMap[$nama])) {
            $refTingkatMap[$nama] = $t;
        }
    }

    $levels = [];
    foreach (['10', '11', '12'] as $defaultGrade) {
        $levels[$defaultGrade] = [
            'tingkat' => $defaultGrade,
            'label' => 'Rombel Kelas ' . $defaultGrade,
            'laki_laki' => 0,
            'perempuan' => 0,
            'belum_diisi_jk' => 0,
            'total' => 0,
            'classes' => []
        ];
    }

    $summary = [
        'total_rombel' => 0,
        'laki_laki' => 0,
        'perempuan' => 0,
        'belum_diisi_jk' => 0,
        'total' => 0,
        'belum_ada_kelas' => 0
    ];

    foreach ($students as $st) {
        $jk = academic_normalize_gender($st['jenis_kelamin'] ?? null);
        if ($jk === 'L') $summary['laki_laki']++;
        elseif ($jk === 'P') $summary['perempuan']++;
        else $summary['belum_diisi_jk']++;
        $summary['total']++;

        $kelas = trim((string)($st['kelas'] ?? ''));
        if ($kelas === '') {
            $summary['belum_ada_kelas']++;
            continue;
        }

        $kKey = strtolower($kelas);
        $tingkat = academic_extract_tingkat_kelas($kelas, $refTingkatMap[$kKey] ?? null);

        if (!isset($levels[$tingkat])) {
            $levels[$tingkat] = [
                'tingkat' => $tingkat,
                'label' => $tingkat === 'Lainnya' ? 'Rombel Kelas Lainnya' : ('Rombel Kelas ' . $tingkat),
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi_jk' => 0,
                'total' => 0,
                'classes' => []
            ];
        }

        if (!isset($levels[$tingkat]['classes'][$kKey])) {
            $levels[$tingkat]['classes'][$kKey] = [
                'nama_kelas' => $kelas,
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi_jk' => 0,
                'total' => 0
            ];
        }

        if ($jk === 'L') {
            $levels[$tingkat]['laki_laki']++;
            $levels[$tingkat]['classes'][$kKey]['laki_laki']++;
        } elseif ($jk === 'P') {
            $levels[$tingkat]['perempuan']++;
            $levels[$tingkat]['classes'][$kKey]['perempuan']++;
        } else {
            $levels[$tingkat]['belum_diisi_jk']++;
            $levels[$tingkat]['classes'][$kKey]['belum_diisi_jk']++;
        }
        $levels[$tingkat]['total']++;
        $levels[$tingkat]['classes'][$kKey]['total']++;
    }

    $levelRows = [];
    foreach ($levels as $tKey => $lvl) {
        if ($tKey === 'Lainnya' && $lvl['total'] === 0) {
            continue;
        }
        $classRows = array_values($lvl['classes']);
        usort($classRows, static function ($a, $b) {
            return strnatcasecmp($a['nama_kelas'], $b['nama_kelas']);
        });
        $lvl['jumlah_rombel'] = count($classRows);
        $lvl['classes'] = $classRows;
        $summary['total_rombel'] += $lvl['jumlah_rombel'];
        $levelRows[] = $lvl;
    }

    usort($levelRows, static function ($a, $b) {
        $ta = $a['tingkat'];
        $tb = $b['tingkat'];
        $na = is_numeric($ta) ? (int)$ta : 999;
        $nb = is_numeric($tb) ? (int)$tb : 999;
        if ($na !== $nb) return $na <=> $nb;
        return strnatcasecmp($ta, $tb);
    });

    return [
        'levels' => $levelRows,
        'summary' => $summary
    ];
}

/**
 * Bangun statistik data murid: total L/P, jumlah per kelas beserta wali kelas, & sebaran umur.
 */
function academic_build_student_stats(array $students, array $classDirectory, DateTimeImmutable $today): array {
    $perKelas = [];
    foreach ($classDirectory as $c) {
        $namaKelas = trim((string)($c['nama_kelas'] ?? ''));
        if ($namaKelas === '') continue;
        $key = strtolower($namaKelas);
        if (!isset($perKelas[$key])) {
            $perKelas[$key] = [
                'nama_kelas' => $namaKelas,
                'tingkat' => trim((string)($c['tingkat'] ?? '')),
                'wali_kelas' => trim((string)($c['wali_kelas'] ?? '')) ?: 'Belum ditentukan',
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi' => 0,
                'total' => 0
            ];
        } elseif ($perKelas[$key]['wali_kelas'] === 'Belum ditentukan' && !empty($c['wali_kelas'])) {
            $perKelas[$key]['wali_kelas'] = trim((string)$c['wali_kelas']);
        }
    }

    $totalL = 0;
    $totalP = 0;
    $totalUnknownJk = 0;
    $ageMap = [];
    $ageSum = 0;
    $ageCount = 0;

    foreach ($students as $s) {
        $jk = academic_normalize_gender($s['jenis_kelamin'] ?? null);
        if ($jk === 'L') $totalL++;
        elseif ($jk === 'P') $totalP++;
        else $totalUnknownJk++;

        $namaKelas = trim((string)($s['kelas'] ?? ''));
        if ($namaKelas === '') $namaKelas = 'Belum Ada Kelas';
        $kKey = strtolower($namaKelas);
        if (!isset($perKelas[$kKey])) {
            $perKelas[$kKey] = [
                'nama_kelas' => $namaKelas,
                'tingkat' => '',
                'wali_kelas' => 'Belum ditentukan',
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi' => 0,
                'total' => 0
            ];
        }
        if ($jk === 'L') $perKelas[$kKey]['laki_laki']++;
        elseif ($jk === 'P') $perKelas[$kKey]['perempuan']++;
        else $perKelas[$kKey]['belum_diisi']++;
        $perKelas[$kKey]['total']++;

        $age = academic_compute_age($s['tanggal_lahir'] ?? null, $today);
        $ageKey = $age !== null ? (string)$age : 'unknown';
        if (!isset($ageMap[$ageKey])) {
            $ageMap[$ageKey] = [
                'umur' => $age,
                'label' => $age !== null ? ($age . ' Tahun') : 'Belum Diisi Tgl Lahir',
                'laki_laki' => 0,
                'perempuan' => 0,
                'belum_diisi' => 0,
                'total' => 0
            ];
        }
        if ($jk === 'L') $ageMap[$ageKey]['laki_laki']++;
        elseif ($jk === 'P') $ageMap[$ageKey]['perempuan']++;
        else $ageMap[$ageKey]['belum_diisi']++;
        $ageMap[$ageKey]['total']++;

        if ($age !== null) {
            $ageSum += $age;
            $ageCount++;
        }
    }

    $kelasRows = array_values($perKelas);
    $gradeRank = static function (array $row): int {
        $src = trim((string)($row['tingkat'] !== '' ? $row['tingkat'] : $row['nama_kelas']));
        if (preg_match('/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\b/i', $src, $m)) {
            $romanMap = [
                'I' => 1, 'II' => 2, 'III' => 3, 'IV' => 4, 'V' => 5, 'VI' => 6,
                'VII' => 7, 'VIII' => 8, 'IX' => 9, 'X' => 10, 'XI' => 11, 'XII' => 12
            ];
            return $romanMap[strtoupper($m[1])] ?? 99;
        }
        if (preg_match('/^(\d+)/', $src, $m)) {
            return (int)$m[1];
        }
        return 999;
    };
    usort($kelasRows, static function ($a, $b) use ($gradeRank) {
        $ra = $gradeRank($a);
        $rb = $gradeRank($b);
        if ($ra !== $rb) return $ra <=> $rb;
        return strnatcasecmp($a['nama_kelas'], $b['nama_kelas']);
    });

    $ageRows = array_values($ageMap);
    usort($ageRows, static function ($a, $b) {
        if ($a['umur'] === null && $b['umur'] === null) return 0;
        if ($a['umur'] === null) return 1;
        if ($b['umur'] === null) return -1;
        return $a['umur'] <=> $b['umur'];
    });

    return [
        'total' => count($students),
        'laki_laki' => $totalL,
        'perempuan' => $totalP,
        'belum_diisi_jk' => $totalUnknownJk,
        'total_kelas_terdata' => count($kelasRows),
        'avg_umur' => $ageCount > 0 ? round($ageSum / $ageCount, 1) : 0,
        'per_kelas' => $kelasRows,
        'per_umur' => $ageRows
    ];
}

function dashboard_inc_ptk_bucket(array &$map, string $key, string $kategori, array $extra = []): void {
    if (!isset($map[$key])) {
        $map[$key] = array_merge([
            'label' => $key,
            'pendidik' => 0,
            'tendik' => 0,
            'belum_dipetakan' => 0,
            'total' => 0
        ], $extra);
    }
    if ($kategori === 'Pendidik') $map[$key]['pendidik']++;
    elseif ($kategori === 'Tenaga Kependidikan') $map[$key]['tendik']++;
    else $map[$key]['belum_dipetakan']++;
    $map[$key]['total']++;
}

/**
 * Bangun statistik lengkap data Guru / PTK beserta pemetaan Pendidik (P) vs Tenaga Kependidikan (TK)
 * serta monitoring pensiun tahun berjalan & 6 bulan sebelumnya.
 */
function academic_build_ptk_stats(array $ptkRows, DateTimeImmutable $today): array {
    $totalPtk = count($ptkRows);
    $pendidikCount = 0;
    $tendikCount = 0;
    $unmappedCount = 0;

    $jkMap = [
        'L' => ['label' => 'Laki-laki (L)', 'kode' => 'L', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'P' => ['label' => 'Perempuan (P)', 'kode' => 'P', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'Belum Diisi' => ['label' => 'Belum Diisi', 'kode' => '-', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0]
    ];
    $tupoksiMap = [];
    $kepegawaianMap = [
        'GTT' => ['label' => 'GTT', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'GTY' => ['label' => 'GTY', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'PTT' => ['label' => 'PTT', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'PTY' => ['label' => 'PTY', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0]
    ];
    $sertifikasiMap = [
        'Sudah Sertifikasi' => ['label' => 'Sudah Sertifikasi', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'Belum Sertifikasi' => ['label' => 'Belum Sertifikasi', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0]
    ];
    $ijazahMap = [
        'S2' => ['label' => 'S2', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'S1' => ['label' => 'S1', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'DIV' => ['label' => 'DIV', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'DIII' => ['label' => 'DIII', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'DII' => ['label' => 'DII', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'DI' => ['label' => 'DI', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'SMA' => ['label' => 'SMA', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'SMP' => ['label' => 'SMP', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0]
    ];
    $umurBuckets = [
        '< 25 Tahun' => ['label' => '< 25 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '25 - 29 Tahun' => ['label' => '25 - 29 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '30 - 34 Tahun' => ['label' => '30 - 34 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '35 - 39 Tahun' => ['label' => '35 - 39 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '40 - 44 Tahun' => ['label' => '40 - 44 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '45 - 49 Tahun' => ['label' => '45 - 49 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '50 - 54 Tahun' => ['label' => '50 - 54 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '55 - 57 Tahun' => ['label' => '55 - 57 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '58 - 59 Tahun' => ['label' => '58 - 59 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '>= 60 Tahun' => ['label' => '>= 60 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'Belum Diisi' => ['label' => 'Belum Diisi', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0]
    ];
    $tmtMasaKerja = [
        '< 1 Tahun' => ['label' => '< 1 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '1 - 5 Tahun' => ['label' => '1 - 5 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '6 - 10 Tahun' => ['label' => '6 - 10 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '11 - 15 Tahun' => ['label' => '11 - 15 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '16 - 20 Tahun' => ['label' => '16 - 20 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        '> 20 Tahun' => ['label' => '> 20 Tahun', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0],
        'Belum Diisi' => ['label' => 'Belum Diisi', 'pendidik' => 0, 'tendik' => 0, 'belum_dipetakan' => 0, 'total' => 0]
    ];
    $tmtTahunMap = [];

    $pensiunMonitor = [];
    $tahunBerjalanCount = 0;
    $hMin6Count = 0;
    $lewatBatasCount = 0;
    $tanpaTglLahirCount = 0;

    foreach ($ptkRows as $row) {
        $kat = ptk_classify_kategori($row['kategori_ptk'] ?? null, $row['tupoksi'] ?? '', $row['jabatan'] ?? '');
        if ($kat === 'Pendidik') $pendidikCount++;
        elseif ($kat === 'Tenaga Kependidikan') $tendikCount++;
        else $unmappedCount++;

        $jk = academic_normalize_gender($row['jenis_kelamin'] ?? null);
        dashboard_inc_ptk_bucket($jkMap, $jk, $kat);

        $tupoksiLabel = trim((string)($row['tupoksi'] ?? ''));
        if ($tupoksiLabel === '' || $tupoksiLabel === '-') $tupoksiLabel = 'Belum Diisi';
        dashboard_inc_ptk_bucket($tupoksiMap, $tupoksiLabel, $kat, [
            'kategori' => $kat,
            'laki_laki' => 0,
            'perempuan' => 0
        ]);
        if ($jk === 'L') $tupoksiMap[$tupoksiLabel]['laki_laki']++;
        elseif ($jk === 'P') $tupoksiMap[$tupoksiLabel]['perempuan']++;

        $kepLabel = academic_normalize_kepegawaian($row['status_guru'] ?? '');
        dashboard_inc_ptk_bucket($kepegawaianMap, $kepLabel, $kat);

        $tpgVal = strtolower(trim((string)($row['tpg'] ?? '')));
        $isSertif = in_array($tpgVal, ['ya', 'y', 'yes', '1', 'true'], true);
        dashboard_inc_ptk_bucket($sertifikasiMap, $isSertif ? 'Sudah Sertifikasi' : 'Belum Sertifikasi', $kat);

        $rawIj = trim((string)($row['ijazah_terakhir'] ?? ''));
        $ijKey = 'Belum Diisi';
        if ($rawIj !== '' && $rawIj !== '-') {
            $uIj = strtoupper(str_replace([' ', '.', '-', '_'], '', $rawIj));
            $ijMap = [
                'S3' => 'S3', 'S2' => 'S2',
                'S1' => 'S1', 'D4/S1' => 'S1', 'S1/D4' => 'S1', 'D4S1' => 'S1', 'S1D4' => 'S1',
                'D4' => 'DIV', 'DIV' => 'DIV',
                'D3' => 'DIII', 'DIII' => 'DIII',
                'D2' => 'DII', 'DII' => 'DII',
                'D1' => 'DI', 'DI' => 'DI',
                'SMA' => 'SMA', 'SMK' => 'SMA', 'MA' => 'SMA', 'SLTA' => 'SMA', 'SMA/SMK' => 'SMA', 'SMASMK' => 'SMA',
                'SD' => 'SMP', 'SMP' => 'SMP', 'MTS' => 'SMP', 'SD/SMP' => 'SMP', 'SDSMP' => 'SMP'
            ];
            $ijKey = $ijMap[$uIj] ?? $rawIj;
        }
        dashboard_inc_ptk_bucket($ijazahMap, $ijKey, $kat);

        $umur = academic_compute_age($row['tgl_lahir'] ?? null, $today);
        if ($umur === null) {
            $umurKey = 'Belum Diisi';
        } elseif ($umur < 25) {
            $umurKey = '< 25 Tahun';
        } elseif ($umur <= 29) {
            $umurKey = '25 - 29 Tahun';
        } elseif ($umur <= 34) {
            $umurKey = '30 - 34 Tahun';
        } elseif ($umur <= 39) {
            $umurKey = '35 - 39 Tahun';
        } elseif ($umur <= 44) {
            $umurKey = '40 - 44 Tahun';
        } elseif ($umur <= 49) {
            $umurKey = '45 - 49 Tahun';
        } elseif ($umur <= 54) {
            $umurKey = '50 - 54 Tahun';
        } elseif ($umur <= 57) {
            $umurKey = '55 - 57 Tahun';
        } elseif ($umur <= 59) {
            $umurKey = '58 - 59 Tahun';
        } else {
            $umurKey = '>= 60 Tahun';
        }
        dashboard_inc_ptk_bucket($umurBuckets, $umurKey, $kat);

        $tmtDt = academic_parse_date($row['tmt'] ?? null);
        if (!$tmtDt || $tmtDt > $today) {
            dashboard_inc_ptk_bucket($tmtMasaKerja, 'Belum Diisi', $kat);
            dashboard_inc_ptk_bucket($tmtTahunMap, 'Belum Diisi', $kat);
        } else {
            $yearsSvc = (int)$tmtDt->diff($today)->y;
            if ($yearsSvc < 1) $mkKey = '< 1 Tahun';
            elseif ($yearsSvc <= 5) $mkKey = '1 - 5 Tahun';
            elseif ($yearsSvc <= 10) $mkKey = '6 - 10 Tahun';
            elseif ($yearsSvc <= 15) $mkKey = '11 - 15 Tahun';
            elseif ($yearsSvc <= 20) $mkKey = '16 - 20 Tahun';
            else $mkKey = '> 20 Tahun';
            dashboard_inc_ptk_bucket($tmtMasaKerja, $mkKey, $kat);

            $tmtYear = $tmtDt->format('Y');
            dashboard_inc_ptk_bucket($tmtTahunMap, $tmtYear, $kat);
        }

        $ret = academic_compute_ptk_retirement($row, $today);
        if ($ret === null) {
            $tanpaTglLahirCount++;
        } else {
            if ($ret['retires_this_year']) $tahunBerjalanCount++;
            if ($ret['in_six_month_window']) $hMin6Count++;
            if ($ret['is_past']) $lewatBatasCount++;
            if ($ret['retires_this_year'] || $ret['in_six_month_window'] || $ret['warning_this_year'] || $ret['is_past']) {
                $pensiunMonitor[] = $ret;
            }
        }
    }

    $tupoksiRows = array_values($tupoksiMap);
    usort($tupoksiRows, static function ($a, $b) {
        if ($a['total'] === $b['total']) return strnatcasecmp($a['label'], $b['label']);
        return $b['total'] <=> $a['total'];
    });

    $tmtTahunRows = array_values($tmtTahunMap);
    usort($tmtTahunRows, static function ($a, $b) {
        if ($a['label'] === 'Belum Diisi') return 1;
        if ($b['label'] === 'Belum Diisi') return -1;
        return strcmp($a['label'], $b['label']);
    });

    usort($pensiunMonitor, static function ($a, $b) {
        return $a['sisa_hari'] <=> $b['sisa_hari'];
    });

    $ijazahRows = [];
    foreach ($ijazahMap as $ijKey => $ijItem) {
        if ($ijItem['total'] > 0 || in_array($ijKey, ['S2', 'S1', 'DIV', 'DIII', 'DII', 'DI', 'SMA', 'SMP'], true)) {
            $ijazahRows[] = $ijItem;
        }
    }

    return [
        'total_ptk' => $totalPtk,
        'total_pendidik' => $pendidikCount,
        'total_tenaga_kependidikan' => $tendikCount,
        'total_belum_dipetakan' => $unmappedCount,
        'per_kategori' => [
            ['kode' => 'P', 'label' => 'Pendidik (Guru)', 'total' => $pendidikCount],
            ['kode' => 'TK', 'label' => 'Tenaga Kependidikan', 'total' => $tendikCount],
            ['kode' => '?', 'label' => 'Belum Dipetakan', 'total' => $unmappedCount]
        ],
        'per_jenis_kelamin' => array_values($jkMap),
        'per_tupoksi' => $tupoksiRows,
        'per_kepegawaian' => array_values($kepegawaianMap),
        'per_sertifikasi' => array_values($sertifikasiMap),
        'per_ijazah' => $ijazahRows,
        'per_umur' => array_values($umurBuckets),
        'per_tmt_masa_kerja' => array_values($tmtMasaKerja),
        'per_tmt_tahun' => $tmtTahunRows,
        'pensiun' => [
            'tahun_berjalan' => (int)$today->format('Y'),
            'tahun_berjalan_count' => $tahunBerjalanCount,
            'h_min_6_count' => $hMin6Count,
            'lewat_batas_count' => $lewatBatasCount,
            'tanpa_tgl_lahir_count' => $tanpaTglLahirCount,
            'items' => $pensiunMonitor
        ]
    ];
}

if (!defined('ACAD_DASHBOARD_LIB_ONLY')) {
    $user = acad_auth();
    $action = isset($_GET['action']) ? $_GET['action'] : 'stats';

    if ($action !== 'stats') {
        json_response(400, false, 'Action tidak valid.');
    }

    try {
        $pdo = db();
        mig_ensure_users_ptk_columns($pdo);

        $today = date('Y-m-d');
        $todayDt = new DateTimeImmutable($today);
        $this_month = date('Y-m');
        $active_year = get_active_academic_year();
        $year_id = (int)($active_year['id'] ?? 0);

        $hari_indo = [
            1 => 'Senin', 2 => 'Selasa', 3 => 'Rabu', 4 => 'Kamis', 5 => 'Jumat', 6 => 'Sabtu', 7 => 'Minggu'
        ];
        $today_day_num = (int)date('N');
        $today_day_name = $hari_indo[$today_day_num] ?? 'Senin';

        $studentYearWhere = $year_id > 0 ? "academic_year_id = {$year_id} AND " : "";
        $studentActiveCond = "{$studentYearWhere}status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";

        // 1. Data Murid + Direktori Kelas & Wali Kelas
        $studentsList = $pdo->query("
            SELECT id, nis, nama, jenis_kelamin, tanggal_lahir, kelas
            FROM students
            WHERE {$studentActiveCond}
            ORDER BY kelas ASC, nama ASC
        ")->fetchAll(PDO::FETCH_ASSOC);

        $classDirectory = [];
        try {
            $stmtRefK = $pdo->query("
                SELECT r.nama_kelas, r.tingkat,
                       COALESCE(NULLIF(TRIM(uk.nama_lengkap), ''), NULLIF(TRIM(ur.nama_lengkap), '')) AS wali_kelas
                FROM ref_kelas r
                LEFT JOIN sch_kelas sk ON LOWER(TRIM(sk.nama_kelas)) = LOWER(TRIM(r.nama_kelas))
                LEFT JOIN users uk ON sk.wali_id = uk.id AND uk.status = 1
                LEFT JOIN users ur ON r.wali_kelas_id = ur.id AND ur.status = 1
                ORDER BY r.tingkat ASC, r.nama_kelas ASC
            ");
            if ($stmtRefK) {
                $classDirectory = $stmtRefK->fetchAll(PDO::FETCH_ASSOC);
            }
        } catch (Exception $e) {}

        try {
            $stmtSchK = $pdo->query("
                SELECT sk.nama_kelas, sk.rombel AS tingkat, uk.nama_lengkap AS wali_kelas
                FROM sch_kelas sk
                LEFT JOIN users uk ON sk.wali_id = uk.id AND uk.status = 1
                ORDER BY sk.rombel ASC, sk.nama_kelas ASC
            ");
            if ($stmtSchK) {
                foreach ($stmtSchK->fetchAll(PDO::FETCH_ASSOC) as $skRow) {
                    $classDirectory[] = $skRow;
                }
            }
        } catch (Exception $e) {}

        $student_stats = academic_build_student_stats($studentsList, $classDirectory, $todayDt);
        $rombel_summary = academic_build_rombel_summary($studentsList, $classDirectory);
        $total_siswa = $student_stats['total'];
        $total_kelas = $student_stats['total_kelas_terdata'];

        // 2. Data Guru / PTK Aktif (Pendidik vs Tenaga Kependidikan) & Profil Demografi/Pensiun
        $ptkRows = $pdo->query("
            SELECT id, username, kode_guru, nama_lengkap, jenis_kelamin, tgl_lahir,
                   tupoksi, kategori_ptk, jabatan, mapel, status_guru, ijazah_terakhir,
                   tpg, tmt, avatar
            FROM users
            WHERE role = 'guru' AND status = 1
            ORDER BY nama_lengkap ASC
        ")->fetchAll(PDO::FETCH_ASSOC);

        $total_ptk_nonaktif = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'guru' AND status = 0")->fetchColumn();
        $ptk_stats = academic_build_ptk_stats($ptkRows, $todayDt);
        $total_ptk = $ptk_stats['total_ptk'];
        $total_pendidik = $ptk_stats['total_pendidik'];
        $total_tenaga_kependidikan = $ptk_stats['total_tenaga_kependidikan'];
        $total_guru = $total_pendidik > 0 ? $total_pendidik : $total_ptk;

        $total_mapel = (int)$pdo->query("SELECT COUNT(*) FROM sch_mapel")->fetchColumn();
        $total_jp = (int)$pdo->query("SELECT COALESCE(SUM(jp), 0) FROM sch_distribusi")->fetchColumn();
        $total_distribusi = (int)$pdo->query("SELECT COUNT(*) FROM sch_distribusi")->fetchColumn();

        // 3. Jurnal Mengajar Today & Recent (scoped by active academic year when present)
        $jurnalYearWhere = $year_id > 0 ? " AND (j.academic_year_id = {$year_id} OR j.academic_year_id IS NULL)" : "";
        $stmtJ = $pdo->prepare("SELECT COUNT(*) FROM acad_jurnal j WHERE j.tanggal = ?{$jurnalYearWhere}");
        $stmtJ->execute([$today]);
        $jurnal_today_count = (int)$stmtJ->fetchColumn();

        $stmtRJ = $pdo->prepare("
            SELECT j.*, u.nama_lengkap AS guru_nama, u.avatar,
                   COALESCE(k.nama_kelas, '-') AS nama_kelas,
                   COALESCE(m.nama_mapel, '-') AS nama_mapel
            FROM acad_jurnal j
            JOIN users u ON j.guru_id = u.id
            LEFT JOIN sch_kelas k ON j.kelas_id = k.id
            LEFT JOIN sch_mapel m ON j.mapel_id = m.id
            WHERE j.tanggal = ?{$jurnalYearWhere}
            ORDER BY j.jam_ke ASC, j.id DESC LIMIT 6
        ");
        $stmtRJ->execute([$today]);
        $recent_jurnals = $stmtRJ->fetchAll(PDO::FETCH_ASSOC);

        if (empty($recent_jurnals)) {
            $jurnalFallbackWhere = $year_id > 0 ? "WHERE (j.academic_year_id = {$year_id} OR j.academic_year_id IS NULL)" : "";
            $recent_jurnals = $pdo->query("
                SELECT j.*, u.nama_lengkap AS guru_nama, u.avatar,
                       COALESCE(k.nama_kelas, '-') AS nama_kelas,
                       COALESCE(m.nama_mapel, '-') AS nama_mapel
                FROM acad_jurnal j
                JOIN users u ON j.guru_id = u.id
                LEFT JOIN sch_kelas k ON j.kelas_id = k.id
                LEFT JOIN sch_mapel m ON j.mapel_id = m.id
                {$jurnalFallbackWhere}
                ORDER BY j.tanggal DESC, j.id DESC LIMIT 6
            ")->fetchAll(PDO::FETCH_ASSOC);
        }

        // 4. Absensi Guru/PTK Today (deduplicated per guru_id untuk sesi 'masuk' + sinkron scan fingerprint hari ini)
        $guruCfg = eabsen_get_guru_time_settings();
        $waktuTerlambatGuruShort = substr($guruCfg['waktu_terlambat'], 0, 5);

        $stmtAGRows = $pdo->prepare("
            SELECT g.guru_id, g.status, g.keterangan, g.created_at, u.nama_lengkap AS guru_nama, u.avatar
            FROM acad_absensi_guru g
            JOIN users u ON g.guru_id = u.id AND u.status = 1
            WHERE g.tanggal = ? AND g.sesi = 'masuk'
            ORDER BY g.id DESC
        ");
        $stmtAGRows->execute([$today]);
        $guruManualMasuk = [];
        while ($row = $stmtAGRows->fetch(PDO::FETCH_ASSOC)) {
            if (eabsen_is_passive_machine_override($row['keterangan'] ?? '')) continue;
            $gid = (int)$row['guru_id'];
            if (!isset($guruManualMasuk[$gid])) {
                $guruManualMasuk[$gid] = $row;
            }
        }

        // Gabungkan dengan scan mesin fingerprint hari ini (role='guru', batas jam konsisten)
        $guruMachineScans = [];
        try {
            $guruPinToId = eabsen_get_mapped_guru_clean_pins();
            $guruLogsToday = eabsen_partition_daily_logs($today, $guruCfg['waktu_istirahat_mulai'], $guruCfg['waktu_pulang_mulai'], 'guru');
            foreach ($guruPinToId as $cleanPin => $gid) {
                if (!empty($guruLogsToday[$cleanPin]['jam_masuk'])) {
                    $guruMachineScans[$gid] = $guruLogsToday[$cleanPin]['jam_masuk'];
                }
            }
        } catch (Exception $e) {}

        $absensi_guru_summary = [
            'hadir' => 0, 'sakit' => 0, 'izin' => 0, 'alpha' => 0, 'terlambat' => 0, 'total_recorded' => 0
        ];
        $guru_tidak_hadir = [];
        $guru_terlambat_today = [];

        foreach ($ptkRows as $ptk) {
            $gid = (int)$ptk['id'];
            $man = $guruManualMasuk[$gid] ?? null;
            $scanMasuk = $guruMachineScans[$gid] ?? null;
            $finalSt = null;
            $ket = '';
            $lateTime = '';

            if ($scanMasuk !== null) {
                $scanShort = substr($scanMasuk, 0, 5);
                $calcSt = ($scanShort <= $waktuTerlambatGuruShort) ? 'H' : 'T';
                if ($man) {
                    $manSt = $man['status'] === 'D' ? 'DNS' : $man['status'];
                    $manKet = trim((string)($man['keterangan'] ?? ''));
                    if ($manSt === 'A' && $manKet === '') {
                        $finalSt = $calcSt;
                        $ket = 'Fingerprint: ' . $scanShort;
                    } else {
                        $finalSt = ($manSt === 'H' && $calcSt === 'T') ? 'T' : $manSt;
                        $ket = $manKet;
                    }
                } else {
                    $finalSt = $calcSt;
                    $ket = 'Fingerprint: ' . $scanShort;
                }
                $lateTime = $scanShort;
            } elseif ($man) {
                $finalSt = $man['status'] === 'D' ? 'DNS' : $man['status'];
                $ket = (string)($man['keterangan'] ?? '');
                $lateTime = 'Manual';
            }

            if ($finalSt === null) continue;
            $absensi_guru_summary['total_recorded']++;
            if ($finalSt === 'H') {
                $absensi_guru_summary['hadir']++;
            } elseif ($finalSt === 'T') {
                $absensi_guru_summary['terlambat']++;
                $guru_terlambat_today[] = [
                    'waktu' => $lateTime ?: '-',
                    'guru_nama' => $ptk['nama_lengkap'],
                    'avatar' => $ptk['avatar'] ?? null
                ];
            } elseif ($finalSt === 'S') {
                $absensi_guru_summary['sakit']++;
                $guru_tidak_hadir[] = [
                    'status' => 'S',
                    'keterangan' => $ket,
                    'guru_nama' => $ptk['nama_lengkap'],
                    'avatar' => $ptk['avatar'] ?? null
                ];
            } elseif (in_array($finalSt, ['I', 'DNS'], true)) {
                $absensi_guru_summary['izin']++;
                $guru_tidak_hadir[] = [
                    'status' => 'I',
                    'keterangan' => $ket !== '' ? $ket : ($finalSt === 'DNS' ? 'Dinas Luar' : ''),
                    'guru_nama' => $ptk['nama_lengkap'],
                    'avatar' => $ptk['avatar'] ?? null
                ];
            } elseif ($finalSt === 'A') {
                $absensi_guru_summary['alpha']++;
                $guru_tidak_hadir[] = [
                    'status' => 'A',
                    'keterangan' => $ket,
                    'guru_nama' => $ptk['nama_lengkap'],
                    'avatar' => $ptk['avatar'] ?? null
                ];
            }
        }

        // 5. Piket Guru Today
        $stmtPiket = $pdo->prepare("
            SELECT p.*, ug.nama_lengkap AS guru_piket_nama, ud.nama_lengkap AS guru_diganti_nama, k.nama_kelas
            FROM acad_piket p
            JOIN users ug ON p.guru_id = ug.id
            LEFT JOIN users ud ON p.guru_diganti_id = ud.id
            LEFT JOIN sch_kelas k ON p.kelas_id = k.id
            WHERE p.tanggal = ?
            ORDER BY p.id DESC
        ");
        $stmtPiket->execute([$today]);
        $piket_today = $stmtPiket->fetchAll(PDO::FETCH_ASSOC);

        // 6. Dokumen Guru Stats & Recent
        $docStats = $pdo->query("
            SELECT
                COUNT(*) AS total,
                COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending,
                COUNT(CASE WHEN status = 'approved' THEN 1 END) AS approved,
                COUNT(CASE WHEN status = 'rejected' THEN 1 END) AS rejected
            FROM acad_documents
        ")->fetch(PDO::FETCH_ASSOC);

        $recentDocs = $pdo->query("
            SELECT d.*, u.nama_lengkap AS guru_nama
            FROM acad_documents d
            JOIN users u ON d.user_id = u.id
            ORDER BY d.created_at DESC LIMIT 4
        ")->fetchAll(PDO::FETCH_ASSOC);

        // 7. Buku Penghubung Today & Recent (scoped to active students in active academic year)
        $studentYearJoinCond = $year_id > 0 ? " AND s.academic_year_id = {$year_id}" : "";
        $stmtBukuToday = $pdo->prepare("
            SELECT COUNT(*)
            FROM acad_buku_penghubung b
            JOIN students s ON b.student_id = s.id AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearJoinCond}
            WHERE b.tanggal = ?
        ");
        $stmtBukuToday->execute([$today]);
        $buku_today_count = (int)$stmtBukuToday->fetchColumn();

        $recentBuku = $pdo->query("
            SELECT b.*, s.nama AS nama_siswa, s.nis, COALESCE(k.nama_kelas, s.kelas) AS nama_kelas, u.nama_lengkap AS dicatat_nama,
                   COALESCE(t.warna_badge, 'badge-info') AS warna_badge
            FROM acad_buku_penghubung b
            JOIN students s ON b.student_id = s.id AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearJoinCond}
            LEFT JOIN sch_kelas k ON b.kelas_id = k.id
            LEFT JOIN users u ON b.dicatat_oleh = u.id
            LEFT JOIN acad_buku_types t ON b.jenis = t.nama_jenis
            ORDER BY b.tanggal DESC, b.id DESC LIMIT 4
        ")->fetchAll(PDO::FETCH_ASSOC);

        // 8. Presensi Siswa (Hari Ini & Bulan Ini) - Perbaikan: deduplikasi per siswa/hari & hindari duplikat jurnal KBM / bentrok PIN guru
        $siswaCfg = eabsen_get_siswa_time_settings();
        $waktuTerlambatSiswaShort = substr($siswaCfg['waktu_terlambat'], 0, 5);

        $absenSiswaYearCond = $year_id > 0 ? " AND (a.academic_year_id = {$year_id} OR a.academic_year_id IS NULL)" : "";

        // Ambil entri gate sesi masuk terbaik per student_id pada hari ini (khusus manual; record mesin dihitung langsung dari absen_logs)
        $stmtAbsTodayRows = $pdo->prepare("
            SELECT a.student_id, a.jam_ke, a.status, a.keterangan, a.dicatat_oleh, a.sumber, a.created_at
            FROM acad_absensi a
            JOIN students s ON a.student_id = s.id AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearJoinCond}
            WHERE a.tanggal = ? AND a.jam_ke IN (0, 1) AND (a.sumber IS NULL OR a.sumber <> 'jurnal'){$absenSiswaYearCond}
            ORDER BY a.jam_ke DESC, a.id DESC
        ");
        $stmtAbsTodayRows->execute([$today]);
        $siswaManualToday = [];
        while ($ar = $stmtAbsTodayRows->fetch(PDO::FETCH_ASSOC)) {
            $sid = (int)$ar['student_id'];
            if (
                ($ar['sumber'] ?? '') === 'mesin'
                || ((int)$ar['jam_ke'] === 0 && empty($ar['dicatat_oleh']))
                || eabsen_is_passive_machine_override($ar['keterangan'] ?? '')
            ) continue;
            if (!isset($siswaManualToday[$sid])) {
                $siswaManualToday[$sid] = $ar;
            }
        }

        $siswaMachineToday = [];
        try {
            $siswaLogsToday = eabsen_partition_daily_logs($today, $siswaCfg['waktu_istirahat_mulai'], $siswaCfg['waktu_pulang_mulai'], 'siswa');
            foreach ($siswaLogsToday as $cleanPin => $sl) {
                if (!empty($sl['jam_masuk'])) {
                    $siswaMachineToday[$cleanPin] = $sl['jam_masuk'];
                }
            }
        } catch (Exception $e) {}

        $siswa_today = ['hadir' => 0, 'sakit' => 0, 'izin' => 0, 'alpha' => 0, 'terlambat' => 0, 'total' => 0];
        $siswa_terlambat_today = [];

        foreach ($studentsList as $stu) {
            $sid = (int)$stu['id'];
            $cleanNis = ltrim(trim((string)($stu['nis'] ?? '')), '0');
            $scanMasuk = $cleanNis !== '' ? ($siswaMachineToday[$cleanNis] ?? null) : null;
            $man = $siswaManualToday[$sid] ?? null;

            $finalSt = null;
            $lateTime = '';
            if ($scanMasuk !== null) {
                $scanShort = substr($scanMasuk, 0, 5);
                $calcSt = ($scanShort <= $waktuTerlambatSiswaShort) ? 'H' : 'T';
                if ($man) {
                    $manKet = trim((string)($man['keterangan'] ?? ''));
                    if ($man['status'] === 'A' && $manKet === '') {
                        $finalSt = $calcSt;
                    } else {
                        $finalSt = ($man['status'] === 'H' && $calcSt === 'T') ? 'T' : $man['status'];
                    }
                } else {
                    $finalSt = $calcSt;
                }
                $lateTime = $scanShort;
            } elseif ($man) {
                $finalSt = $man['status'];
                $lateTime = 'Manual';
            }

            if ($finalSt === null) continue;
            $siswa_today['total']++;
            if ($finalSt === 'H') $siswa_today['hadir']++;
            elseif ($finalSt === 'S') $siswa_today['sakit']++;
            elseif ($finalSt === 'I') $siswa_today['izin']++;
            elseif ($finalSt === 'A') $siswa_today['alpha']++;
            elseif ($finalSt === 'T') {
                $siswa_today['terlambat']++;
                $siswa_terlambat_today[] = [
                    'waktu' => $lateTime ?: '-',
                    'nama_siswa' => $stu['nama'],
                    'nama_kelas' => $stu['kelas'] ?: '-'
                ];
            }
        }
        $siswa_today_total = (int)$siswa_today['total'];
        $siswa_today_present = (int)$siswa_today['hadir'] + (int)$siswa_today['terlambat'];
        $siswa_today_rate = $siswa_today_total > 0 ? round(($siswa_today_present / $siswa_today_total) * 100, 1) : 100;

        // Bulan ini: gabungkan manual murni (non-mesin/non-jurnal) + log mesin live (role='siswa') agar bebas baris mesin yatim
        $monthStart = $this_month . '-01';
        $monthEnd = date('Y-m-t', strtotime($monthStart));
        $stmtAbsMonthManual = $pdo->prepare("
            SELECT a.student_id, a.tanggal, a.jam_ke, a.status, a.keterangan, a.dicatat_oleh, a.sumber
            FROM acad_absensi a
            JOIN students s ON a.student_id = s.id AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearJoinCond}
            WHERE a.tanggal BETWEEN ? AND ?
              AND a.jam_ke IN (0, 1)
              AND (a.sumber IS NULL OR a.sumber = 'manual')
              AND a.dicatat_oleh IS NOT NULL{$absenSiswaYearCond}
            ORDER BY a.tanggal ASC, (a.jam_ke = 1) DESC, a.id DESC
        ");
        $stmtAbsMonthManual->execute([$monthStart, $monthEnd]);
        $monthManualMap = [];
        while ($mr = $stmtAbsMonthManual->fetch(PDO::FETCH_ASSOC)) {
            if (eabsen_is_passive_machine_override($mr['keterangan'] ?? '')) continue;
            $sid = (int)$mr['student_id'];
            $tgl = $mr['tanggal'];
            if (!isset($monthManualMap[$sid][$tgl])) {
                $monthManualMap[$sid][$tgl] = [
                    'status' => $mr['status'],
                    'keterangan' => trim((string)($mr['keterangan'] ?? ''))
                ];
            }
        }

        $nisMonthList = array_values(array_unique(array_filter(array_map(static function ($st) {
            return ltrim(trim((string)($st['nis'] ?? '')), '0');
        }, $studentsList), static function ($p) {
            return $p !== '';
        })));
        $monthMachineLogs = [];
        if (!empty($nisMonthList)) {
            try {
                $monthMachineLogs = eabsen_partition_range_logs(
                    $monthStart,
                    $monthEnd,
                    $siswaCfg['waktu_istirahat_mulai'],
                    $siswaCfg['waktu_pulang_mulai'],
                    'siswa',
                    $nisMonthList
                );
            } catch (Exception $e) {}
        }

        $siswa_month = ['hadir' => 0, 'sakit' => 0, 'izin' => 0, 'alpha' => 0, 'terlambat' => 0, 'total' => 0];
        foreach ($studentsList as $stu) {
            $sid = (int)$stu['id'];
            $cleanNis = ltrim(trim((string)($stu['nis'] ?? '')), '0');
            $manDates = $monthManualMap[$sid] ?? [];
            $logDates = ($cleanNis !== '' && isset($monthMachineLogs[$cleanNis])) ? $monthMachineLogs[$cleanNis] : [];
            $allDates = array_unique(array_merge(array_keys($manDates), array_keys($logDates)));
            foreach ($allDates as $d) {
                $man = $manDates[$d] ?? null;
                $scanMasuk = !empty($logDates[$d]['jam_masuk']) ? $logDates[$d]['jam_masuk'] : null;
                $finalSt = null;
                if ($scanMasuk !== null) {
                    $calcSt = (substr($scanMasuk, 0, 5) <= $waktuTerlambatSiswaShort) ? 'H' : 'T';
                    if ($man && !($man['status'] === 'A' && $man['keterangan'] === '')) {
                        $finalSt = ($man['status'] === 'H' && $calcSt === 'T') ? 'T' : $man['status'];
                    } else {
                        $finalSt = $calcSt;
                    }
                } elseif ($man) {
                    $finalSt = $man['status'];
                }
                if ($finalSt === null) continue;
                $siswa_month['total']++;
                if ($finalSt === 'H') $siswa_month['hadir']++;
                elseif ($finalSt === 'T') $siswa_month['terlambat']++;
                elseif ($finalSt === 'S') $siswa_month['sakit']++;
                elseif ($finalSt === 'I') $siswa_month['izin']++;
                elseif ($finalSt === 'A') $siswa_month['alpha']++;
            }
        }
        $siswa_month_total = (int)$siswa_month['total'];
        $siswa_month_present = (int)$siswa_month['hadir'] + (int)$siswa_month['terlambat'];
        $siswa_month_rate = $siswa_month_total > 0 ? round(($siswa_month_present / $siswa_month_total) * 100, 1) : 100;

        // 9. Jadwal KBM Hari Ini (hanya guru aktif)
        $activeSchGuruCond = "NOT EXISTS (
            SELECT 1 FROM users ux
            WHERE ux.status = 0
              AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                   OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
        )";
        $stmtJadwalToday = $pdo->prepare("
            SELECT j.id, jb.hari, jb.jam_ke, jb.nama_jam, jb.tipe,
                   k.nama_kelas, m.nama_mapel, g.nama_guru AS guru_nama
            FROM sch_jadwal j
            JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
            JOIN sch_distribusi d ON j.distribusi_id = d.id
            JOIN sch_guru g ON d.guru_id = g.id
            JOIN sch_mapel m ON d.mapel_id = m.id
            JOIN sch_kelas k ON j.kelas_id = k.id
            WHERE jb.hari = ? AND {$activeSchGuruCond}
            ORDER BY jb.jam_ke ASC, k.nama_kelas ASC
            LIMIT 12
        ");
        $stmtJadwalToday->execute([$today_day_name]);
        $jadwal_today = $stmtJadwalToday->fetchAll(PDO::FETCH_ASSOC);

        $is_fallback_jadwal = false;
        if (empty($jadwal_today)) {
            $jadwal_today = $pdo->query("
                SELECT j.id, jb.hari, jb.jam_ke, jb.nama_jam, jb.tipe,
                       k.nama_kelas, m.nama_mapel, g.nama_guru AS guru_nama
                FROM sch_jadwal j
                JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                JOIN sch_distribusi d ON j.distribusi_id = d.id
                JOIN sch_guru g ON d.guru_id = g.id
                JOIN sch_mapel m ON d.mapel_id = m.id
                JOIN sch_kelas k ON j.kelas_id = k.id
                WHERE {$activeSchGuruCond}
                ORDER BY jb.hari ASC, jb.jam_ke ASC
                LIMIT 12
            ")->fetchAll(PDO::FETCH_ASSOC);
            $is_fallback_jadwal = true;
        }

        // 10. Top 5 Active Teachers (Leaderboard KBM scoped to active year)
        $topJurnalJoinYear = $year_id > 0 ? " AND (j.academic_year_id = {$year_id} OR j.academic_year_id IS NULL)" : "";
        $top_teachers = $pdo->query("
            SELECT u.id, u.nama_lengkap, u.avatar, COUNT(j.id) AS total_jurnal,
                   (SELECT COUNT(DISTINCT sd.kelas_id, sd.mapel_id)
                    FROM sch_distribusi sd
                    JOIN sch_guru sg ON sd.guru_id = sg.id
                    WHERE LOWER(TRIM(sg.nama_guru)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(u.nama_lengkap)) COLLATE utf8mb4_unicode_ci
                       OR (u.kode_guru IS NOT NULL AND u.kode_guru != '' AND LOWER(TRIM(sg.kode_guru)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(u.kode_guru)) COLLATE utf8mb4_unicode_ci)
                   ) AS total_kelas_ajar,
                   COALESCE((SELECT SUM(sd.jp)
                    FROM sch_distribusi sd
                    JOIN sch_guru sg ON sd.guru_id = sg.id
                    WHERE LOWER(TRIM(sg.nama_guru)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(u.nama_lengkap)) COLLATE utf8mb4_unicode_ci
                       OR (u.kode_guru IS NOT NULL AND u.kode_guru != '' AND LOWER(TRIM(sg.kode_guru)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(u.kode_guru)) COLLATE utf8mb4_unicode_ci)
                   ), 0) AS total_jp
            FROM users u
            LEFT JOIN acad_jurnal j ON u.id = j.guru_id{$topJurnalJoinYear}
            WHERE u.role = 'guru' AND u.status = 1 AND (u.kategori_ptk = 'Pendidik' OR u.kategori_ptk IS NULL)
            GROUP BY u.id
            ORDER BY total_jurnal DESC, total_jp DESC, u.nama_lengkap ASC
            LIMIT 5
        ")->fetchAll(PDO::FETCH_ASSOC);

        // 11. Perangkat Ajar By Type
        $doc_by_type = $pdo->query("
            SELECT tipe_dokumen,
                   COUNT(*) AS total,
                   COUNT(CASE WHEN status = 'approved' THEN 1 END) AS approved,
                   COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending,
                   COUNT(CASE WHEN status = 'rejected' THEN 1 END) AS rejected
            FROM acad_documents
            GROUP BY tipe_dokumen
            ORDER BY total DESC
        ")->fetchAll(PDO::FETCH_ASSOC);

        // 12. Buku Penghubung By Type (scoped to active students in active academic year)
        $buku_by_type = $pdo->query("
            SELECT b.jenis, COUNT(b.id) AS total,
                   COALESCE(t.warna_badge, 'badge-info') AS warna_badge
            FROM acad_buku_penghubung b
            JOIN students s ON b.student_id = s.id AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearJoinCond}
            LEFT JOIN acad_buku_types t ON b.jenis = t.nama_jenis
            GROUP BY b.jenis
            ORDER BY total DESC
        ")->fetchAll(PDO::FETCH_ASSOC);

        // 13. Workload Stats (Distribusi JP Mengajar Guru Aktif)
        $workload = $pdo->query("
            SELECT
                COUNT(DISTINCT guru_id) AS total_guru_mengajar,
                COALESCE(SUM(guru_total_jp), 0) AS total_all_jp,
                COALESCE(ROUND(AVG(guru_total_jp), 1), 0) AS avg_jp_per_guru,
                COALESCE(MAX(guru_total_jp), 0) AS max_jp
            FROM (
                SELECT d.guru_id, SUM(d.jp) AS guru_total_jp
                FROM sch_distribusi d
                JOIN sch_guru g ON d.guru_id = g.id
                WHERE NOT EXISTS (
                    SELECT 1 FROM users ux
                    WHERE ux.status = 0
                      AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                           OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
                )
                GROUP BY d.guru_id
            ) AS sub
        ")->fetch(PDO::FETCH_ASSOC);

        // 14. Grafik Keterlambatan 7 Hari Terakhir (deduplicated per siswa & guru sesi masuk, plus sinkron hari ini)
        $chart_terlambat = [];
        $stmtLateSiswa = $pdo->prepare("
            SELECT a.tanggal, COUNT(DISTINCT a.student_id) AS jml
            FROM acad_absensi a
            JOIN students s ON a.student_id = s.id AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = ''){$studentYearJoinCond}
            WHERE a.status = 'T' AND a.jam_ke IN (0, 1) AND (a.sumber IS NULL OR a.sumber <> 'jurnal')
              AND a.tanggal BETWEEN DATE_SUB(?, INTERVAL 6 DAY) AND ?{$absenSiswaYearCond}
            GROUP BY a.tanggal
        ");
        $stmtLateSiswa->execute([$today, $today]);
        $late_siswa_data = $stmtLateSiswa->fetchAll(PDO::FETCH_KEY_PAIR);

        $stmtLateGuru = $pdo->prepare("
            SELECT g.tanggal, COUNT(DISTINCT g.guru_id) AS jml
            FROM acad_absensi_guru g
            JOIN users u ON g.guru_id = u.id AND u.status = 1
            WHERE g.status = 'T' AND g.sesi = 'masuk'
              AND g.tanggal BETWEEN DATE_SUB(?, INTERVAL 6 DAY) AND ?
            GROUP BY g.tanggal
        ");
        $stmtLateGuru->execute([$today, $today]);
        $late_guru_data = $stmtLateGuru->fetchAll(PDO::FETCH_KEY_PAIR);

        // Sinkronkan jumlah terlambat hari ini dengan hasil perhitungan gabungan absen_logs + manual
        $late_siswa_data[$today] = count($siswa_terlambat_today);
        $late_guru_data[$today] = count($guru_terlambat_today);

        for ($i = 6; $i >= 0; $i--) {
            $tgl = date('Y-m-d', strtotime("-{$i} days", strtotime($today)));
            $chart_terlambat[] = [
                'tanggal' => $tgl,
                'siswa' => (int)($late_siswa_data[$tgl] ?? 0),
                'guru' => (int)($late_guru_data[$tgl] ?? 0)
            ];
        }

        json_response(200, true, 'Ultra-informative dashboard data loaded.', [
            'summary' => [
                'total_guru' => $total_guru,
                'total_ptk' => $total_ptk,
                'total_pendidik' => $total_pendidik,
                'total_tenaga_kependidikan' => $total_tenaga_kependidikan,
                'total_ptk_nonaktif' => $total_ptk_nonaktif,
                'total_siswa' => $total_siswa,
                'total_kelas' => $total_kelas,
                'total_mapel' => $total_mapel,
                'total_distribusi' => $total_distribusi,
                'total_jp' => $total_jp,
                'jurnal_today_count' => $jurnal_today_count,
                'buku_today_count' => $buku_today_count,
                'absensi_guru' => $absensi_guru_summary,
                'absensi_siswa' => [
                    'today' => [
                        'hadir' => (int)$siswa_today['hadir'],
                        'sakit' => (int)$siswa_today['sakit'],
                        'izin' => (int)$siswa_today['izin'],
                        'alpha' => (int)$siswa_today['alpha'],
                        'terlambat' => (int)$siswa_today['terlambat'],
                        'total' => $siswa_today_total,
                        'rate' => $siswa_today_rate
                    ],
                    'month' => [
                        'hadir' => (int)($siswa_month['hadir'] ?? 0),
                        'sakit' => (int)($siswa_month['sakit'] ?? 0),
                        'izin' => (int)($siswa_month['izin'] ?? 0),
                        'alpha' => (int)($siswa_month['alpha'] ?? 0),
                        'terlambat' => (int)($siswa_month['terlambat'] ?? 0),
                        'total' => $siswa_month_total,
                        'rate' => $siswa_month_rate
                    ]
                ],
                'dokumen' => [
                    'total' => (int)($docStats['total'] ?? 0),
                    'pending' => (int)($docStats['pending'] ?? 0),
                    'approved' => (int)($docStats['approved'] ?? 0),
                    'rejected' => (int)($docStats['rejected'] ?? 0),
                ],
                'workload' => [
                    'total_guru_mengajar' => (int)($workload['total_guru_mengajar'] ?? 0),
                    'total_all_jp' => (int)($workload['total_all_jp'] ?? 0),
                    'avg_jp_per_guru' => (float)($workload['avg_jp_per_guru'] ?? 0),
                    'max_jp' => (int)($workload['max_jp'] ?? 0),
                ]
            ],
            'rombel' => $rombel_summary,
            'student_stats' => $student_stats,
            'ptk_stats' => $ptk_stats,
            'jadwal_today' => $jadwal_today,
            'is_fallback_jadwal' => $is_fallback_jadwal,
            'today_day_name' => $today_day_name,
            'top_teachers' => $top_teachers,
            'doc_by_type' => $doc_by_type,
            'buku_by_type' => $buku_by_type,
            'recent_jurnals' => $recent_jurnals,
            'guru_tidak_hadir' => $guru_tidak_hadir,
            'piket_today' => $piket_today,
            'recent_docs' => $recentDocs,
            'recent_buku' => $recentBuku,
            'academic_year' => $active_year,
            'server_date' => $today,
            'chart_terlambat' => $chart_terlambat,
            'siswa_terlambat_today' => $siswa_terlambat_today,
            'guru_terlambat_today' => $guru_terlambat_today
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}
