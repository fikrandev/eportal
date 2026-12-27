<?php
/**
 * E-Performance — Cetak Rekap Keseluruhan
 * Render Rekapitulasi Penilaian Kinerja Sesuai Guideline 2026 (Halaman 49)
 */

require_once __DIR__ . '/config_perf.php';
require_once __DIR__ . '/scoring_helper.php';

$auth = perf_auth_check();
if (!$auth || !perf_can_view_all_reports($auth)) {
    die("Akses ditolak.");
}

$db = db();
$periode_id = isset($_GET['periode_id']) ? (int)$_GET['periode_id'] : 0;

if (!$periode_id) {
    die("Periode ID diperlukan.");
}

// 1. Get Periode
$stmtPer = $db->prepare("SELECT * FROM perf_periode WHERE id = ?");
$stmtPer->execute([$periode_id]);
$periode = $stmtPer->fetch(PDO::FETCH_ASSOC);
if (!$periode) die("Periode tidak ditemukan.");

// 2. Get School Info & Settings
$school_name = get_setting('nama_sekolah', 'Sekolah');
$kop_surat = get_setting('kop_surat', '');

$setting_kepsek = get_setting('kepala_sekolah', '');
if ($setting_kepsek) {
    $nama_kepsek = $setting_kepsek;
} else {
    $stmtKS = $db->query("SELECT nama_lengkap FROM users WHERE tupoksi = 'Kepala Sekolah' AND status = 1 LIMIT 1");
    $kepsek = $stmtKS->fetch(PDO::FETCH_ASSOC);
    $nama_kepsek = $kepsek ? $kepsek['nama_lengkap'] : "RIYATI, S.Psi.";
}

// 3. Get Manual Instruments
$stmtManualInst = $db->prepare("SELECT id, kategori, bobot, tipe_jawaban, skor_ya, target_dinilai, urutan FROM perf_instrumen WHERE periode_id = ? AND is_manual = 1 ORDER BY urutan ASC, id ASC");
$stmtManualInst->execute([$periode_id]);
$allManualInst = $stmtManualInst->fetchAll(PDO::FETCH_ASSOC);

// Penilai list & bobot
$penilai_list = [
    'kepsek'  => ['label' => 'Kepala Sekolah', 'bobot' => 0.40],
    'sendiri' => ['label' => 'Diri Sendiri', 'bobot' => 0.10],
    'teman'   => ['label' => 'Teman Sejawat', 'bobot' => 0.20],
    'siswa'   => ['label' => 'Murid', 'bobot' => 0.30]
];

// 4. Get All Active PTKs
$stmtPtk = $db->prepare("
    SELECT pt.id, pt.nama, pt.niy,
           COALESCE(NULLIF(TRIM(pt.jabatan), ''), NULLIF(TRIM(u.jabatan), ''), '') as jabatan,
           pt.jenis_ptk,
           COALESCE(NULLIF(TRIM(pt.mata_pelajaran), ''), NULLIF(TRIM(u.mapel), ''), '') as mata_pelajaran,
           COALESCE(NULLIF(TRIM(u.tupoksi), ''), pt.jenis_ptk) as tupoksi
    FROM perf_ptk pt
    LEFT JOIN users u ON pt.niy COLLATE utf8mb4_unicode_ci = u.username COLLATE utf8mb4_unicode_ci
    WHERE pt.status = 1 
    ORDER BY pt.jenis_ptk ASC, pt.nama ASC
");
$stmtPtk->execute();
$all_ptks = $stmtPtk->fetchAll(PDO::FETCH_ASSOC);

$results = [];

foreach ($all_ptks as $ptk) {
    $ptk_id = $ptk['id'];
    $roleFlags = getPtkRoleFlags($ptk);
    $ptk_jenis = $roleFlags['ptk_jenis'];
    $is_staff = $roleFlags['is_staff'];
    $is_waka = $roleFlags['is_waka'];
    $allowed_tambahan = $roleFlags['allowed_tambahan'];

    // A. Manual Scores
    $stmtManual = $db->prepare("SELECT data FROM perf_penilaian_manual WHERE periode_id = ? AND ptk_id = ? LIMIT 1");
    $stmtManual->execute([$periode_id, $ptk_id]);
    $manualRow = $stmtManual->fetch(PDO::FETCH_ASSOC);
    $manualData = ($manualRow && $manualRow['data']) ? json_decode($manualRow['data'], true) : [];

    $grouped_manual = calculateManualGroups($allManualInst, $manualData, $ptk, $is_staff);
    $has_perangkat = isset($grouped_manual['Perangkat Mengajar']);

    $val_perangkat = '';
    $val_kehadiran = 0;
    $val_rapat = 0;
    $val_partisipasi = 0;

    foreach ($grouped_manual as $kat => $group) {
        if ($kat === 'Perangkat Mengajar') {
            $val_perangkat = $group['group_nilai'];
        } elseif ($kat === 'Kehadiran') {
            $val_kehadiran = $group['group_nilai'];
        } elseif ($kat === 'Keikutsertaan dalam rapat/kedinasan') {
            $val_rapat = $group['group_nilai'];
        } elseif ($kat === 'Partisipasi kegiatan sekolah') {
            $val_partisipasi = $group['group_nilai'];
        }
    }

    // B. Angket Scores
    $stmtNilai = $db->prepare("
        SELECT 
            p.penilai_type, 
            p.penilai_id,
            p.dinilai_ptk_id,
            u.perf_ptk_id as rater_ptk_id,
            u.role as rater_role,
            i.target_jabatan,
            TRIM(REPLACE(i.kategori, '\xc2\xa0', '')) as kategori,
            p.nilai
        FROM perf_penilaian p
        JOIN perf_instrumen i ON p.instrumen_id = i.id
        LEFT JOIN perf_users u ON p.penilai_id = u.id
        WHERE p.periode_id = ? AND p.dinilai_ptk_id = ? AND i.is_manual = 0
    ");
    $stmtNilai->execute([$periode_id, $ptk_id]);
    $rawScores = $stmtNilai->fetchAll(PDO::FETCH_ASSOC);

    $angketCalc = calculateAngketScores($rawScores, $is_staff, $is_waka, $allowed_tambahan, $penilai_list);
    $angket_nilai_weighted = $angketCalc['rounded_nilai_angket'];

    // Susun Nilai Kolom 1 s.d 5
    $col_scores = [
        $has_perangkat ? $val_perangkat : '',
        $val_kehadiran,
        $val_rapat,
        $val_partisipasi,
        $angket_nilai_weighted
    ];

    $total_score_ptk = ($has_perangkat ? (float)$val_perangkat : 0) + $val_kehadiran + $val_rapat + $val_partisipasi + $angket_nilai_weighted;
    $total_score_ptk = round($total_score_ptk, 2);

    // Predikat
    $predikat_full = getPredikatSkala100($total_score_ptk);
    $pred_initial = "K";
    $p_check = strtolower($predikat_full);
    if (strpos($p_check, 'sangat baik') !== false || strpos($p_check, 'istimewa') !== false) $pred_initial = "SB";
    elseif (strpos($p_check, 'baik') !== false) $pred_initial = "B";
    elseif (strpos($p_check, 'cukup') !== false) $pred_initial = "C";
    elseif (strpos($p_check, 'sangat kurang') !== false) $pred_initial = "SK";

    $deskripsi = getDeskripsiRaporUtama($db, $ptk_jenis, $total_score_ptk);

    $results[] = [
        'nama' => $ptk['nama'],
        'jabatan' => $ptk['jabatan'] ? $ptk['jabatan'] : $ptk['jenis_ptk'],
        'jenis_ptk' => $ptk_jenis,
        'scores' => $col_scores,
        'tot' => $total_score_ptk,
        'predikat' => $pred_initial,
        'deskripsi' => $deskripsi
    ];
}

// Set tanggal tanda tangan
$tgl_ttd_str = (new DateTime($periode['tgl_selesai'] ?? 'now'))->format('d F Y');
$bulan_en = ['January','February','March','April','May','June','July','August','September','October','November','December'];
$bulan_id = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
$tgl_ttd = str_replace($bulan_en, $bulan_id, $tgl_ttd_str);

$protocol = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on') ? "https" : "http";
$host = $_SERVER['HTTP_HOST'] ?? 'localhost';
$full_base_url = rtrim($protocol . "://" . $host . BASE_URL, '/');
$qr_data = $full_base_url . "/modules/e-performance/verify_rekap.php?periode=" . $periode_id;
$qr_url = $full_base_url . "/modules/e-xam-card/api/qr.php?size=4&data=" . urlencode($qr_data);

// Paginate rows explicitly per page in PHP so NO browser/PDF viewer (Chrome/Safari/iPad/A4/Letter/F4)
// can ever slice a row, drop the repeated <thead>, or leak vertical borders across a page break.
$has_kop = !empty($kop_surat);
$page_budget_mm = 240.0; // Safe printable height for A4 (297mm), Letter (279mm), and F4 (330mm)
$kop_mm = $has_kop ? 36.0 : 0.0;
$title_mm = 20.0;
$thead_mm = 14.0;
$sig_mm = 38.0;

$estimate_row_mm = function (array $r): float {
    $len_nama = function_exists('mb_strlen') ? mb_strlen((string)($r['nama'] ?? '')) : strlen((string)($r['nama'] ?? ''));
    $len_jab = function_exists('mb_strlen') ? mb_strlen((string)($r['jabatan'] ?? '')) : strlen((string)($r['jabatan'] ?? ''));
    $len_desk = function_exists('mb_strlen') ? mb_strlen((string)($r['deskripsi'] ?? '')) : strlen((string)($r['deskripsi'] ?? ''));
    $lines_nama = max(1, (int)ceil($len_nama / 18));
    $lines_jab = max(1, (int)ceil($len_jab / 12));
    $lines_desk = max(1, (int)ceil($len_desk / 38));
    $max_lines = max($lines_nama, $lines_jab, $lines_desk);
    return ($max_lines * 4.0) + 3.2;
};

$pages = [];
$current_page = [];
$current_used = $kop_mm + $title_mm + $thead_mm;
$row_no = 1;
foreach ($results as $r) {
    $r['_no'] = $row_no++;
    $r_mm = $estimate_row_mm($r);
    if (!empty($current_page) && ($current_used + $r_mm) > $page_budget_mm) {
        $pages[] = ['rows' => $current_page, 'used' => $current_used];
        $current_page = [];
        $current_used = $thead_mm;
    }
    $current_page[] = $r;
    $current_used += $r_mm;
}
if (!empty($current_page) || empty($pages)) {
    $pages[] = ['rows' => $current_page, 'used' => $current_used];
}
$last_idx = count($pages) - 1;
$sig_on_new_page = ($pages[$last_idx]['used'] + $sig_mm) > $page_budget_mm;
?>
<?php $is_included_rekap = defined('REKAP_INCLUDED'); ?>
<?php if (!$is_included_rekap): ?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Rekapitulasi Penilaian Kinerja</title>
<?php endif; ?>
    <style>
        <?php if (!$is_included_rekap): ?>
        @page {
            size: 215.9mm 330.2mm; /* F4 / Folio Size */
            margin: 10mm 12mm;
        }
        body {
            font-family: "Times New Roman", Times, serif;
            font-size: 10pt;
            color: #000;
            background: #fff;
            margin: 0;
            padding: 0;
        }
        <?php endif; ?>
        .rekap-container {
            width: 100%;
            max-width: 100%;
            margin: 0 auto;
            font-family: "Times New Roman", Times, serif;
            font-size: 10pt;
            color: #000;
        }
        .rekap-container .kop-surat {
            text-align: center;
            margin-bottom: 10px;
        }
        .rekap-container .kop-surat img {
            max-width: 100%;
            height: auto;
        }
        .rekap-container .title {
            text-align: center;
            font-weight: bold;
            font-size: 11pt;
            margin-bottom: 15px;
            line-height: 1.4;
        }
        .rekap-container .rekap-page {
            width: 100%;
            page-break-after: always;
            break-after: page;
        }
        .rekap-container .rekap-page:last-of-type {
            page-break-after: auto;
            break-after: auto;
        }
        .rekap-container .main-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 12px;
            font-size: 9pt;
            line-height: 1.25;
            table-layout: fixed;
        }
        .rekap-container .main-table thead {
            display: table-header-group;
        }
        .rekap-container .main-table tr {
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .rekap-container .main-table th, .rekap-container .main-table td {
            border: 1px solid #000;
            padding: 3px 4px;
            vertical-align: top;
        }
        .rekap-container .main-table th {
            text-align: center;
            vertical-align: middle;
        }
        .rekap-container .main-table th.col-nowrap,
        .rekap-container .main-table td.col-nowrap {
            white-space: nowrap;
            padding-left: 2px;
            padding-right: 2px;
        }
        .rekap-container .main-table th.col-wrap,
        .rekap-container .main-table td.col-wrap {
            word-wrap: break-word;
            overflow-wrap: break-word;
        }
        .text-center {
            text-align: center;
        }
        .rekap-container .signature-area {
            width: 100%;
            margin-top: 20px;
            page-break-inside: avoid;
            break-inside: avoid;
        }
        .rekap-container .signature-box {
            float: right;
            width: 300px;
            text-align: center;
            page-break-inside: avoid;
            break-inside: avoid;
        }
        .rekap-container .signature-box img {
            margin: 5px 0;
            width: 65px;
            height: 65px;
        }
        .clearfix::after {
            content: "";
            clear: both;
            display: table;
        }
        @media print {
            .no-print {
                display: none !important;
            }
            body {
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
            }
        }
    </style>
<?php if (!$is_included_rekap): ?>
</head>
<body>
    <div class="no-print" style="text-align:center; padding:15px; background:#f3f4f6; margin-bottom:20px; border-bottom:1px solid #ddd;">
        <button onclick="window.print()" style="padding:8px 16px; background:#10B981; color:white; border:none; border-radius:4px; font-size:14px; cursor:pointer;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle; margin-right:5px;"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            Print Rekapitulasi
        </button>
        <button onclick="window.close()" style="padding:8px 16px; background:#fff; color:#374151; border:1px solid #d1d5db; border-radius:4px; font-size:14px; cursor:pointer; margin-left:10px;">
            Tutup
        </button>
    </div>
<?php else: ?>
    <div style="page-break-before: always; break-before: page;"></div>
<?php endif; ?>

    <div class="container rekap-container">
        <?php foreach ($pages as $p_idx => $page_data): ?>
        <div class="rekap-page">
            <?php if ($p_idx === 0): ?>
                <?php if (!empty($kop_surat)): 
                    $clean_kop = ltrim(str_replace('\\', '/', $kop_surat), '/');
                    $kop_img_src = (preg_match('/^https?:\/\//i', $kop_surat)) ? $kop_surat : (defined('BASE_URL') ? BASE_URL . $clean_kop : '../../../' . $clean_kop);
                ?>
                    <div class="kop-surat">
                        <img src="<?php echo htmlspecialchars($kop_img_src); ?>" alt="Kop Surat" onerror="this.style.display='none'">
                    </div>
                <?php endif; ?>

                <div class="title">
                    REKAPITULASI PENILAIAN KINERJA<br>
                    <?php echo htmlspecialchars(strtoupper($school_name)); ?><br>
                    PERIODE : <?php 
                        $sem_label = ($periode['semester'] == '1') ? 'GANJIL' : (($periode['semester'] == '2') ? 'GENAP' : strtoupper($periode['semester']));
                        $nama_periode = strtoupper($periode['nama_periode'] ?? '');
                        echo htmlspecialchars($nama_periode . ' (' . $periode['tahun_ajaran'] . ' (' . $sem_label . '))'); 
                    ?>
                </div>
            <?php endif; ?>

            <table class="main-table">
                <colgroup>
                    <col style="width: 4.5%;">
                    <col style="width: 17%;">
                    <col style="width: 12%;">
                    <col style="width: 4%;">
                    <col style="width: 4%;">
                    <col style="width: 4%;">
                    <col style="width: 4%;">
                    <col style="width: 4%;">
                    <col style="width: 5%;">
                    <col style="width: 8.5%;">
                    <col style="width: 33%;">
                </colgroup>
                <thead>
                    <tr>
                        <th rowspan="2" class="col-nowrap">No</th>
                        <th rowspan="2">Nama</th>
                        <th rowspan="2">Jabatan</th>
                        <th colspan="5">Penilaian</th>
                        <th rowspan="2" class="col-nowrap">TOT</th>
                        <th rowspan="2" class="col-nowrap">Predikat</th>
                        <th rowspan="2">Deskripsi</th>
                    </tr>
                    <tr>
                        <th class="col-nowrap">1</th>
                        <th class="col-nowrap">2</th>
                        <th class="col-nowrap">3</th>
                        <th class="col-nowrap">4</th>
                        <th class="col-nowrap">5</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($page_data['rows'] as $r): ?>
                    <tr>
                        <td class="text-center col-nowrap"><?php echo (int)$r['_no']; ?></td>
                        <td class="col-wrap"><?php echo htmlspecialchars($r['nama']); ?></td>
                        <td class="col-wrap"><?php echo htmlspecialchars($r['jabatan']); ?></td>
                        <?php 
                        // Tampilkan nilai 1 s.d 5
                        for ($ci = 0; $ci < 5; $ci++): 
                            $val_col = isset($r['scores'][$ci]) ? $r['scores'][$ci] : '';
                        ?>
                        <td class="text-center col-nowrap"><?php 
                            if ($val_col === '') echo '';
                            else echo number_format(round((float)$val_col), 0);
                        ?></td>
                        <?php endfor; ?>
                        <td class="text-center col-nowrap"><b><?php echo number_format(round((float)$r['tot']), 0); ?></b></td>
                        <td class="text-center col-nowrap"><b><?php echo $r['predikat']; ?></b></td>
                        <td class="col-wrap" style="font-size: 8.5pt; text-align: justify;"><?php echo htmlspecialchars($r['deskripsi']); ?></td>
                    </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>

            <?php if ($p_idx === $last_idx && !$sig_on_new_page): ?>
            <div class="signature-area clearfix">
                <div class="signature-box">
                    Surabaya, <?php echo $tgl_ttd; ?><br>
                    Kepala Sekolah,
                    <br>
                    <img src="<?php echo $qr_url; ?>" alt="QR Code TTD" style="width: 65px; height: 65px; margin: 5px 0;">
                    <br>
                    <u><b><?php echo htmlspecialchars($nama_kepsek); ?></b></u>
                </div>
            </div>
            <?php endif; ?>
        </div>
        <?php endforeach; ?>

        <?php if ($sig_on_new_page): ?>
        <div class="rekap-page">
            <div class="signature-area clearfix">
                <div class="signature-box">
                    Surabaya, <?php echo $tgl_ttd; ?><br>
                    Kepala Sekolah,
                    <br>
                    <img src="<?php echo $qr_url; ?>" alt="QR Code TTD" style="width: 65px; height: 65px; margin: 5px 0;">
                    <br>
                    <u><b><?php echo htmlspecialchars($nama_kepsek); ?></b></u>
                </div>
            </div>
        </div>
        <?php endif; ?>
    </div>
<?php if (!$is_included_rekap): ?>
</body>
</html>
<?php endif; ?>