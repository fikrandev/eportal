<?php
/**
 * E-Sarpras — Cetak Resmi Dokumen Pengadaan & SOP
 * Tipe: fpb | survei | spk | bast | sop | rekap
 * Sesuai template PDF: Kop Surat, Terbilang Hari/Tanggal, Tanda Tangan HP, QR, & Footer Registrasi Portal.
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/pengadaan_helper.php';

$pdo = db();
sp_pg_ensure_schema($pdo);
$user = sp_auth();

$type = trim((string) ($_GET['type'] ?? 'fpb'));
$id = (int) ($_GET['id'] ?? 0);
$schoolName = get_setting('nama_sekolah', 'SMA Wachid Hasyim 1 Surabaya');
$kopPath = sp_pg_kop_surat_path();
$kopUrl = $kopPath !== '' ? (BASE_URL . $kopPath) : '';
$kota = sp_pg_kota();
$portalHost = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . BASE_URL;

function pg_rupiah($n): string {
    return 'Rp ' . number_format((float) $n, 0, ',', '.');
}

function pg_sig_img(?string $path): string {
    if (!$path) return '<div style="height:68px;"></div>';
    $url = BASE_URL . ltrim(str_replace('\\', '/', $path), '/');
    return '<div style="height:68px;display:flex;align-items:center;justify-content:center;"><img src="' . htmlspecialchars($url, ENT_QUOTES, 'UTF-8') . '" style="max-height:66px;max-width:160px;object-fit:contain;" alt="TTD"></div>';
}

function pg_print_head(string $title, string $pageSize = '215.9mm 330.2mm'): void {
    echo '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . '</title>
    <style>
        @page { size: ' . $pageSize . '; margin: 12mm 15mm; }
        body { font-family: "Times New Roman", Times, serif; font-size: 11pt; color: #000; background: #fff; margin: 0; padding: 0; line-height: 1.38; }
        .sheet { max-width: 780px; margin: 0 auto; }
        .kop { text-align: center; margin-bottom: 10px; }
        .kop img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }
        .doc-title { text-align: center; font-weight: bold; font-size: 12.5pt; margin: 6px 0 14px; text-transform: uppercase; line-height: 1.35; }
        .meta { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5pt; }
        .meta td { padding: 2px 4px; vertical-align: top; }
        .meta td.lbl { width: 195px; }
        .meta td.sep { width: 12px; }
        table.grid { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 9.8pt; }
        table.grid th, table.grid td { border: 1px solid #000; padding: 5px 6px; vertical-align: top; }
        table.grid th { background: #f1f5f9; text-align: center; font-weight: bold; }
        table.grid tr { page-break-inside: avoid; break-inside: avoid; }
        .tc { text-align: center; } .tr { text-align: right; }
        .ttd-wrap { width: 100%; margin-top: 24px; border-collapse: collapse; page-break-inside: avoid; break-inside: avoid; }
        .ttd-wrap td { width: 33.33%; text-align: center; vertical-align: top; padding: 4px 8px; font-size: 10.5pt; }
        .ttd-name { font-weight: bold; text-decoration: underline; margin-top: 2px; }
        .reg-footer { margin-top: 22px; padding-top: 8px; border-top: 1px dashed #64748b; font-size: 8.8pt; color: #334155; font-style: italic; page-break-inside: avoid; }
        .photo-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-top: 10px; }
        .photo-box { border: 1px solid #94a3b8; padding: 6px; text-align: center; page-break-inside: avoid; break-inside: avoid; }
        .photo-box img { width: 100%; max-height: 190px; object-fit: cover; }
        .no-print { text-align: center; padding: 12px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; margin-bottom: 16px; font-family: Arial, sans-serif; }
        .no-print button { padding: 8px 18px; border: none; border-radius: 6px; background: #1d4ed8; color: #fff; font-weight: bold; cursor: pointer; margin: 0 4px; }
        .no-print button.close { background: #fff; color: #334155; border: 1px solid #cbd5e1; }
        @media print { .no-print { display: none !important; } }
    </style></head><body>
    <div class="no-print">
        <button onclick="window.print()">Cetak / Simpan PDF</button>
        <button class="close" onclick="window.close()">Tutup</button>
    </div><div class="sheet">';
}

function pg_print_kop(string $kopUrl): void {
    if ($kopUrl !== '') {
        echo '<div class="kop"><img src="' . htmlspecialchars($kopUrl, ENT_QUOTES, 'UTF-8') . '" alt="Kop Surat" onerror="this.style.display=\'none\'"></div>';
    }
}

function pg_print_signatures(string $kota, string $tglLabel, string $kepsekNama, ?string $sigKepsek, string $wakaNama, ?string $sigWaka, string $pengusulLabel, string $pengusulNama, ?string $sigPengusul): void {
    echo '<table class="ttd-wrap"><tr>
        <td>Menyetujui,<br>Kepala Sekolah' . pg_sig_img($sigKepsek) . '<div class="ttd-name">' . htmlspecialchars($kepsekNama, ENT_QUOTES, 'UTF-8') . '</div></td>
        <td>Mengetahui,<br>Waka. Sarpras' . pg_sig_img($sigWaka) . '<div class="ttd-name">' . htmlspecialchars($wakaNama, ENT_QUOTES, 'UTF-8') . '</div></td>
        <td>' . htmlspecialchars($kota . ', ' . $tglLabel, ENT_QUOTES, 'UTF-8') . '<br>' . htmlspecialchars($pengusulLabel, ENT_QUOTES, 'UTF-8') . pg_sig_img($sigPengusul) . '<div class="ttd-name">' . htmlspecialchars($pengusulNama, ENT_QUOTES, 'UTF-8') . '</div></td>
    </tr></table>';
}

function pg_print_footer(string $kodeReg, string $schoolName, string $portalHost, string $extraLabel = ''): void {
    echo '<div class="reg-footer">
        Dokumen ini tercatat &amp; tersimpan secara resmi oleh sistem <strong>E-Portal &mdash; Modul E-Sarpras ' . htmlspecialchars($schoolName, ENT_QUOTES, 'UTF-8') . '</strong>
        (' . htmlspecialchars(rtrim($portalHost, '/'), ENT_QUOTES, 'UTF-8') . ') dengan Kode Registrasi: <strong>' . htmlspecialchars($kodeReg, ENT_QUOTES, 'UTF-8') . '</strong>' .
        ($extraLabel !== '' ? ' &bull; ' . htmlspecialchars($extraLabel, ENT_QUOTES, 'UTF-8') : '') . '
    </div></div></body></html>';
}

// =========================================================
// SOP PRINT (Tata Letak Sama Persis dengan PDF Resmi)
// =========================================================
if ($type === 'sop') {
    $kode = trim((string) ($_GET['kode'] ?? 'pengadaan'));
    $st = $pdo->prepare("SELECT * FROM sp_sop_dokumen WHERE kode = ? LIMIT 1");
    $st->execute([$kode]);
    $sop = $st->fetch(PDO::FETCH_ASSOC);
    if (!$sop) die('SOP tidak ditemukan.');

    $rawJudul = trim((string) ($sop['judul'] ?? ''));
    $headerLines = [];
    if (preg_match('/^(STANDAR OPERASIONAL PROSEDUR\s*\(SOP\))\s+(.+)$/i', $rawJudul, $m)) {
        $headerLines[] = strtoupper($m[1]);
        $headerLines[] = strtoupper($m[2]);
    } else {
        $headerLines[] = strtoupper($rawJudul);
    }
    if (trim((string) $sop['instansi']) !== '') $headerLines[] = strtoupper(trim((string) $sop['instansi']));
    if (trim((string) $sop['tahun']) !== '') $headerLines[] = 'TAHUN ' . strtoupper(trim((string) $sop['tahun']));

    echo '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>' . htmlspecialchars($rawJudul, ENT_QUOTES, 'UTF-8') . '</title>
    <style>
        @page { size: A4 portrait; margin: 18mm 20mm 18mm 20mm; }
        body { font-family: "Bookman Old Style", "URW Bookman", Georgia, "Times New Roman", serif; font-size: 10.8pt; color: #000; background: #fff; margin: 0; padding: 0; line-height: 1.42; }
        .no-print { text-align: center; padding: 12px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; margin-bottom: 18px; font-family: Arial, sans-serif; }
        .no-print button { padding: 8px 18px; border: none; border-radius: 6px; background: #1d4ed8; color: #fff; font-weight: bold; cursor: pointer; margin: 0 4px; }
        .no-print button.close { background: #fff; color: #334155; border: 1px solid #cbd5e1; }
        .sop-sheet { max-width: 720px; margin: 0 auto; padding: 8px 0; }
        .sop-pdf-header { text-align: left; text-transform: uppercase; font-weight: 400; font-size: 11pt; line-height: 1.42; margin-bottom: 16px; }
        .sop-pdf-meta { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 10.8pt; line-height: 1.42; }
        .sop-pdf-meta td { padding: 1.5px 4px 1.5px 0; vertical-align: top; border: none; }
        .sop-pdf-meta td.sop-meta-lbl { width: 145px; white-space: nowrap; }
        .sop-doc-body .sop-sec { display: flex; align-items: flex-start; margin-bottom: 13px; }
        .sop-doc-body .sop-sec-pengesahan { margin-bottom: 8px; }
        .sop-doc-body .sop-sec-num { width: 42px; flex-shrink: 0; padding-left: 8px; box-sizing: border-box; }
        .sop-doc-body .sop-sec-body { flex: 1; min-width: 0; }
        .sop-doc-body .sop-sec-title { font-weight: 400; margin: 0 0 2px 0; }
        .sop-doc-body p { margin: 0 0 4px 0; text-align: justify; }
        .sop-doc-body ul.sop-dash-list { list-style: none; margin: 2px 0 4px 0; padding-left: 38px; }
        .sop-doc-body ul.sop-dash-list > li { position: relative; margin-bottom: 2px; text-align: justify; }
        .sop-doc-body ul.sop-dash-list > li::before { content: "-"; position: absolute; left: -20px; top: 0; }
        .sop-doc-body ol.sop-num-list { margin: 2px 0 4px 0; padding-left: 36px; list-style-type: decimal; }
        .sop-doc-body ol.sop-num-list > li { margin-bottom: 3px; padding-left: 3px; text-align: justify; }
        .sop-doc-body ol.sop-num-list ul.sop-dash-list { padding-left: 36px; margin-top: 2px; margin-bottom: 3px; }
        .sop-doc-body table.sop-pengesahan-table { width: 100%; border-collapse: collapse; margin-top: 8px; table-layout: fixed; page-break-inside: avoid; break-inside: avoid; }
        .sop-doc-body table.sop-pengesahan-table td { border: 1.2pt solid #000; width: 33.33%; vertical-align: top; padding: 7px 9px 5px; text-align: left; }
        .sop-doc-body .sop-pgs-lbl { margin-bottom: 52px; }
        .sop-doc-body table.sop-alur-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.2pt; line-height: 1.38; }
        .sop-doc-body table.sop-alur-table th, .sop-doc-body table.sop-alur-table td { border: 1px solid #999; padding: 8px 8px; vertical-align: middle; background: #fff; color: #000; font-weight: 400; }
        .sop-doc-body table.sop-alur-table th { text-align: center; }
        .sop-doc-body table.sop-alur-table tr { page-break-inside: avoid; break-inside: avoid; }
        @media print { .no-print { display: none !important; } .sop-sheet { max-width: none; padding: 0; } }
    </style></head><body>
    <div class="no-print">
        <button onclick="window.print()">Cetak / Simpan PDF</button>
        <button class="close" onclick="window.close()">Tutup</button>
    </div>
    <div class="sop-sheet">
        <div class="sop-pdf-header">';
    foreach ($headerLines as $hl) {
        echo '<div>' . htmlspecialchars($hl, ENT_QUOTES, 'UTF-8') . '</div>';
    }
    echo '</div>
        <table class="sop-pdf-meta">
            <tr><td class="sop-meta-lbl">Instansi</td><td>' . htmlspecialchars($sop['instansi'], ENT_QUOTES, 'UTF-8') . '</td></tr>
            <tr><td class="sop-meta-lbl">Unit Kerja</td><td>' . htmlspecialchars($sop['unit_kerja'], ENT_QUOTES, 'UTF-8') . '</td></tr>
            <tr><td class="sop-meta-lbl">Nomor Dokumen</td><td>' . htmlspecialchars($sop['nomor_dokumen'], ENT_QUOTES, 'UTF-8') . '</td></tr>
            <tr><td class="sop-meta-lbl">Tanggal Terbit</td><td>' . htmlspecialchars($sop['tanggal_terbit'], ENT_QUOTES, 'UTF-8') . '</td></tr>
            <tr><td class="sop-meta-lbl">Status Revisi</td><td>' . htmlspecialchars($sop['status_revisi'], ENT_QUOTES, 'UTF-8') . '</td></tr>
            <tr><td class="sop-meta-lbl">Disusun Oleh</td><td>' . htmlspecialchars($sop['disusun_oleh'], ENT_QUOTES, 'UTF-8') . '</td></tr>
            <tr><td class="sop-meta-lbl">Disetujui Oleh</td><td>' . htmlspecialchars($sop['disetujui_oleh'], ENT_QUOTES, 'UTF-8') . '</td></tr>
        </table>
        <div>' . $sop['konten_html'] . '</div>
    </div></body></html>';
    exit;
}

// =========================================================
// REKAP PENGADAAN PRINT
// =========================================================
if ($type === 'rekap') {
    $dateFrom = trim((string) ($_GET['date_from'] ?? ''));
    $dateTo = trim((string) ($_GET['date_to'] ?? ''));
    $skala = trim((string) ($_GET['skala'] ?? ''));
    $where = ['1=1'];
    $params = [];
    if ($dateFrom !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) { $where[] = 'p.tanggal_permintaan >= ?'; $params[] = $dateFrom; }
    if ($dateTo !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) { $where[] = 'p.tanggal_permintaan <= ?'; $params[] = $dateTo; }
    if (in_array($skala, ['kecil', 'menengah', 'besar'], true)) { $where[] = 'p.skala = ?'; $params[] = $skala; }

    $st = $pdo->prepare("SELECT p.*, (SELECT COUNT(*) FROM sp_pengadaan_items i WHERE i.pengadaan_id = p.id) AS total_item FROM sp_pengadaan p WHERE " . implode(' AND ', $where) . " ORDER BY p.tanggal_permintaan DESC, p.id DESC");
    $st->execute($params);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    pg_print_head('Rekapitulasi Pengadaan Barang Sarpras', '330.2mm 215.9mm');
    pg_print_kop($kopUrl);
    echo '<div class="doc-title">REKAPITULASI PENGADAAN BARANG SARANA DAN PRASARANA<br>' . htmlspecialchars(strtoupper($schoolName)) . '</div>';
    echo '<table class="grid"><thead><tr><th>No</th><th>No. Registrasi</th><th>Tanggal</th><th>Pengusul</th><th>Lokasi</th><th>Skala</th><th>Item</th><th>Total Estimasi</th><th>Realisasi (BAST)</th><th>Status</th></tr></thead><tbody>';
    $sumEst = 0; $sumReal = 0;
    foreach ($rows as $i => $r) {
        $sumEst += (float) $r['total_estimasi'];
        $sumReal += (float) $r['bast_total_realisasi'];
        echo '<tr>
            <td class="tc">' . ($i + 1) . '</td>
            <td>' . htmlspecialchars($r['kode_registrasi']) . '</td>
            <td class="tc">' . htmlspecialchars(sp_pg_format_indo_date($r['tanggal_permintaan'])) . '</td>
            <td>' . htmlspecialchars($r['pengusul_nama']) . '</td>
            <td>' . htmlspecialchars($r['lokasi_penempatan']) . '</td>
            <td class="tc">' . htmlspecialchars(ucfirst($r['skala'])) . '</td>
            <td class="tc">' . (int) $r['total_item'] . '</td>
            <td class="tr">' . pg_rupiah($r['total_estimasi']) . '</td>
            <td class="tr">' . ($r['has_bast'] ? pg_rupiah($r['bast_total_realisasi']) : '-') . '</td>
            <td class="tc">' . htmlspecialchars(sp_pg_status_label($r['status'])) . '</td>
        </tr>';
    }
    echo '<tr><th colspan="7" class="tr">TOTAL</th><th class="tr">' . pg_rupiah($sumEst) . '</th><th class="tr">' . pg_rupiah($sumReal) . '</th><th></th></tr>';
    echo '</tbody></table>';
    pg_print_footer('REKAP/PENGADAAN/' . date('Ymd'), $schoolName, $portalHost);
    exit;
}

// =========================================================
// DOKUMEN PENGADAAN: FPB / SURVEI / SPK / BAST
// =========================================================
if ($id <= 0) die('ID pengadaan tidak valid.');
$st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
$st->execute([$id]);
$pg = $st->fetch(PDO::FETCH_ASSOC);
if (!$pg) die('Data pengadaan tidak ditemukan.');

$stItems = $pdo->prepare("SELECT * FROM sp_pengadaan_items WHERE pengadaan_id = ? ORDER BY urutan ASC, id ASC");
$stItems->execute([$id]);
$items = $stItems->fetchAll(PDO::FETCH_ASSOC);

$stFiles = $pdo->prepare("SELECT * FROM sp_pengadaan_files WHERE pengadaan_id = ? ORDER BY id ASC");
$stFiles->execute([$id]);
$filesByStage = ['survei' => [], 'bast_foto' => [], 'bast_bukti' => []];
foreach ($stFiles->fetchAll(PDO::FETCH_ASSOC) as $f) $filesByStage[$f['stage']][] = $f;

$kepsekNama = $pg['fpb_kepsek_nama'] ?: sp_pg_kepsek_nama();
$wakaNama = $pg['fpb_waka_nama'] ?: sp_pg_waka_nama();

if ($type === 'fpb') {
    pg_print_head('Formulir Permintaan Barang - ' . $pg['kode_registrasi']);
    pg_print_kop($kopUrl);
    echo '<div class="doc-title">FORMULIR PERMINTAAN BARANG<br>PENGADAAN BARANG SARANA DAN PRASARANA<br>' . htmlspecialchars(strtoupper($schoolName)) . '</div>';
    echo '<table class="meta">
        <tr><td class="lbl">Tanggal Permintaan</td><td class="sep">:</td><td>' . htmlspecialchars(sp_pg_format_indo_date($pg['tanggal_permintaan'])) . '</td></tr>
        <tr><td class="lbl">Skala Pembelian</td><td class="sep">:</td><td><b>' . htmlspecialchars(sp_pg_skala_label($pg['skala'])) . '</b></td></tr>
        <tr><td class="lbl">Nama Pengusul</td><td class="sep">:</td><td>' . htmlspecialchars($pg['pengusul_nama']) . '</td></tr>
        <tr><td class="lbl">Jabatan Pengusul</td><td class="sep">:</td><td>' . htmlspecialchars($pg['pengusul_jabatan'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Nomor HP</td><td class="sep">:</td><td>' . htmlspecialchars($pg['pengusul_no_hp'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Penempatan Barang</td><td class="sep">:</td><td>' . htmlspecialchars($pg['lokasi_penempatan']) . '</td></tr>
    </table>';
    echo '<p style="margin:6px 0;">Dengan ini mengajukan permintaan barang dengan rincian sebagai berikut:</p>';
    echo '<table class="grid"><thead><tr><th style="width:4%;">No</th><th style="width:19%;">Nama Barang</th><th style="width:20%;">Spesifikasi / Tipe / Merk</th><th style="width:11%;">Jumlah</th><th style="width:14%;">Estimasi Harga Satuan</th><th style="width:14%;">Total Estimasi</th><th style="width:18%;">Alasan</th></tr></thead><tbody>';
    $distinctLocs = array_values(array_unique(array_filter(array_map(function($x) { return trim((string)($x['lokasi_penempatan'] ?? '')); }, $items))));
    $showItemLoc = count($distinctLocs) > 1;
    foreach ($items as $i => $it) {
        $locSub = ($showItemLoc && !empty($it['lokasi_penempatan']))
            ? '<br><span style="font-size:8.5pt;color:#444;">Lokasi: ' . htmlspecialchars($it['lokasi_penempatan']) . '</span>'
            : '';
        echo '<tr>
            <td class="tc">' . ($i + 1) . '</td>
            <td>' . htmlspecialchars($it['nama_barang']) . $locSub . '</td>
            <td>' . htmlspecialchars($it['spesifikasi'] ?: '-') . '</td>
            <td class="tc">' . rtrim(rtrim(number_format((float) $it['jumlah'], 2, '.', ''), '0'), '.') . ' ' . htmlspecialchars($it['satuan']) . '</td>
            <td class="tr">' . pg_rupiah($it['estimasi_harga']) . '</td>
            <td class="tr">' . pg_rupiah($it['total_estimasi']) . '</td>
            <td>' . htmlspecialchars($it['keterangan'] ?: '-') . '</td>
        </tr>';
    }
    echo '<tr><th colspan="5" class="tr">Total Estimasi Harga</th><th class="tr">' . pg_rupiah($pg['total_estimasi']) . '</th><th></th></tr></tbody></table>';
    pg_print_signatures($kota, sp_pg_format_indo_date($pg['tanggal_permintaan']), $kepsekNama, $pg['fpb_ttd_kepsek'], $wakaNama, $pg['fpb_ttd_waka'], 'Pengusul', $pg['pengusul_nama'], $pg['fpb_ttd_pengusul']);
    pg_print_footer($pg['kode_registrasi'], $schoolName, $portalHost, 'Formulir Permintaan Barang');
} elseif ($type === 'survei') {
    pg_print_head('Dokumen Survey Barang - ' . $pg['kode_registrasi']);
    pg_print_kop($kopUrl);
    echo '<div class="doc-title">DOKUMEN SURVEY BARANG<br>PENGADAAN BARANG SARANA DAN PRASARANA<br>' . htmlspecialchars(strtoupper($schoolName)) . '</div>';
    echo '<table class="meta">
        <tr><td class="lbl">Tanggal Permintaan</td><td class="sep">:</td><td>' . htmlspecialchars(sp_pg_format_indo_date($pg['tanggal_permintaan'])) . '</td></tr>
        <tr><td class="lbl">Tanggal Input Survey</td><td class="sep">:</td><td>' . htmlspecialchars(sp_pg_format_indo_date($pg['tanggal_survei'])) . '</td></tr>
        <tr><td class="lbl">Nama Pengusul</td><td class="sep">:</td><td>' . htmlspecialchars($pg['pengusul_nama']) . '</td></tr>
        <tr><td class="lbl">Jabatan Pengusul</td><td class="sep">:</td><td>' . htmlspecialchars($pg['pengusul_jabatan'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Nomor HP</td><td class="sep">:</td><td>' . htmlspecialchars($pg['pengusul_no_hp'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Penempatan Barang</td><td class="sep">:</td><td>' . htmlspecialchars($pg['lokasi_penempatan']) . '</td></tr>
    </table>';
    echo '<p style="margin:6px 0;">Berikut ini adalah hasil survey barang:</p>';
    $vA = $pg['survei_vendor_a'] ? '<br><small>(' . htmlspecialchars($pg['survei_vendor_a']) . ')</small>' : '';
    $vB = $pg['survei_vendor_b'] ? '<br><small>(' . htmlspecialchars($pg['survei_vendor_b']) . ')</small>' : '';
    $vC = $pg['survei_vendor_c'] ? '<br><small>(' . htmlspecialchars($pg['survei_vendor_c']) . ')</small>' : '';
    echo '<table class="grid"><thead><tr><th style="width:4%;">No</th><th style="width:18%;">Nama Barang</th><th style="width:18%;">Spesifikasi / Tipe / Merk</th><th style="width:10%;">Jumlah</th><th style="width:12%;">Estimasi Satuan</th><th style="width:12%;">Harga A' . $vA . '</th><th style="width:12%;">Harga B' . $vB . '</th><th style="width:12%;">Harga C' . $vC . '</th></tr></thead><tbody>';
    foreach ($items as $i => $it) {
        echo '<tr>
            <td class="tc">' . ($i + 1) . '</td>
            <td>' . htmlspecialchars($it['nama_barang']) . '</td>
            <td>' . htmlspecialchars($it['spesifikasi'] ?: '-') . '</td>
            <td class="tc">' . rtrim(rtrim(number_format((float) $it['jumlah'], 2, '.', ''), '0'), '.') . ' ' . htmlspecialchars($it['satuan']) . '</td>
            <td class="tr">' . pg_rupiah($it['estimasi_harga']) . '</td>
            <td class="tr">' . ($it['survei_harga_a'] !== null ? pg_rupiah($it['survei_harga_a']) : '-') . '</td>
            <td class="tr">' . ($it['survei_harga_b'] !== null ? pg_rupiah($it['survei_harga_b']) : '-') . '</td>
            <td class="tr">' . ($it['survei_harga_c'] !== null ? pg_rupiah($it['survei_harga_c']) : '-') . '</td>
        </tr>';
    }
    echo '<tr><th colspan="4" class="tr">Total Estimasi Harga</th><th class="tr">' . pg_rupiah($pg['total_estimasi']) . '</th><th colspan="3"></th></tr></tbody></table>';
    if (!empty($pg['survei_catatan'])) {
        echo '<p style="font-size:10pt;"><b>Catatan Survey:</b> ' . nl2br(htmlspecialchars($pg['survei_catatan'])) . '</p>';
    }
    if (!empty($filesByStage['survei'])) {
        echo '<div style="margin-top:12px;"><b>Lampiran Foto / Dokumen Survey:</b><div class="photo-grid">';
        foreach ($filesByStage['survei'] as $idx => $f) {
            $url = BASE_URL . ltrim(str_replace('\\', '/', $f['file_path']), '/');
            $ext = strtolower(pathinfo($f['file_path'], PATHINFO_EXTENSION));
            if ($ext === 'pdf') {
                echo '<div class="photo-box"><div style="padding:18px 8px;">Dokumen PDF ' . ($idx + 1) . '<br><a href="' . htmlspecialchars($url) . '" target="_blank">' . htmlspecialchars($f['original_name']) . '</a></div></div>';
            } else {
                echo '<div class="photo-box"><img src="' . htmlspecialchars($url) . '" alt="Foto Survey"><div style="font-size:9pt;margin-top:3px;">Foto / Dokumen ' . ($idx + 1) . '</div></div>';
            }
        }
        echo '</div></div>';
    }
    pg_print_signatures($kota, sp_pg_format_indo_date($pg['tanggal_survei']), $kepsekNama, $pg['survei_ttd_kepsek'], $wakaNama, $pg['survei_ttd_waka'], 'Pengusul', $pg['pengusul_nama'], $pg['survei_ttd_pengusul']);
    pg_print_footer($pg['kode_registrasi'], $schoolName, $portalHost, 'Dokumen Survey Harga');
} elseif ($type === 'spk') {
    $ht = sp_pg_format_hari_tanggal($pg['spk_tanggal']);
    $batas = ($pg['spk_batas_mulai'] || $pg['spk_batas_selesai'])
        ? (sp_pg_format_indo_date($pg['spk_batas_mulai']) . ' s.d. ' . sp_pg_format_indo_date($pg['spk_batas_selesai']))
        : '-';
    pg_print_head('SPK - ' . ($pg['spk_nomor'] ?: $pg['kode_registrasi']));
    pg_print_kop($kopUrl);
    echo '<div class="doc-title">SURAT PERINTAH KERJA<br>PENGADAAN BARANG SARANA DAN PRASARANA<br>' . htmlspecialchars(strtoupper($schoolName)) . '<br><span style="font-size:10.5pt;font-weight:normal;">Nomor: ' . htmlspecialchars($pg['spk_nomor'] ?: '-') . '</span></div>';
    echo '<p style="text-align:justify;">' . $ht['kalimat'] . ', yang bertanda tangan di bawah ini:</p>';
    echo '<table class="meta" style="margin-left:18px;">
        <tr><td class="lbl">Nama</td><td class="sep">:</td><td>' . htmlspecialchars($kepsekNama) . '</td></tr>
        <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>Kepala Sekolah</td></tr>
        <tr><td class="lbl">Unit</td><td class="sep">:</td><td>' . htmlspecialchars($pg['spk_unit'] ?: $schoolName) . '</td></tr>
    </table>';
    echo '<p style="margin:10px 0 6px;">Memberikan perintah kepada:</p>';
    echo '<table class="meta" style="margin-left:18px;">
        <tr><td class="lbl">Nama</td><td class="sep">:</td><td>' . htmlspecialchars($pg['spk_pelaksana_nama'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>' . htmlspecialchars($pg['spk_pelaksana_jabatan'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Alamat</td><td class="sep">:</td><td>' . htmlspecialchars($pg['spk_pelaksana_alamat'] ?: '-') . '</td></tr>
        <tr><td class="lbl">No. HP</td><td class="sep">:</td><td>' . htmlspecialchars($pg['spk_pelaksana_no_hp'] ?: '-') . '</td></tr>
    </table>';
    echo '<p style="text-align:justify;margin-top:12px;">Untuk <b>' . htmlspecialchars($pg['spk_judul'] ?: '-') . '</b> dengan batas waktu <b>' . htmlspecialchars($batas) . '</b> dan rincian pembiayaan sebagai berikut:</p>';
    echo '<div style="border:1px solid #000;padding:10px 12px;min-height:60px;white-space:pre-wrap;font-size:10.5pt;">' . htmlspecialchars($pg['spk_rincian_pembiayaan'] ?: '-') . '</div>';
    pg_print_signatures($kota, sp_pg_format_indo_date($pg['spk_tanggal']), $kepsekNama, $pg['spk_ttd_kepsek'], $wakaNama, $pg['spk_ttd_waka'], 'Pelaksana / Pengusul', $pg['spk_pelaksana_nama'] ?: $pg['pengusul_nama'], $pg['spk_ttd_pengusul']);
    pg_print_footer($pg['kode_registrasi'], $schoolName, $portalHost, 'No. SPK: ' . ($pg['spk_nomor'] ?: '-'));
} elseif ($type === 'bast') {
    $ht = sp_pg_format_hari_tanggal($pg['bast_tanggal']);
    pg_print_head('BAST - ' . ($pg['bast_nomor'] ?: $pg['kode_registrasi']));
    pg_print_kop($kopUrl);
    echo '<div class="doc-title">BERITA ACARA SERAH TERIMA BARANG / PEKERJAAN<br>SARANA DAN PRASARANA<br>' . htmlspecialchars(strtoupper($schoolName)) . '<br><span style="font-size:10.5pt;font-weight:normal;">Nomor: ' . htmlspecialchars($pg['bast_nomor'] ?: '-') . '</span></div>';
    echo '<p style="text-align:justify;">' . $ht['kalimat'] . ', yang bertanda tangan di bawah ini:</p>';
    echo '<table class="meta" style="margin-left:18px;">
        <tr><td class="lbl">Nama</td><td class="sep">:</td><td>' . htmlspecialchars($pg['bast_pelaksana_nama'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>' . htmlspecialchars($pg['bast_pelaksana_jabatan'] ?: '-') . '</td></tr>
        <tr><td class="lbl">Alamat</td><td class="sep">:</td><td>' . htmlspecialchars($pg['bast_pelaksana_alamat'] ?: '-') . '</td></tr>
        <tr><td class="lbl">No. HP</td><td class="sep">:</td><td>' . htmlspecialchars($pg['bast_pelaksana_no_hp'] ?: '-') . '</td></tr>
    </table>';
    echo '<p style="margin:8px 0 4px;">Menyerahkan barang / hasil pekerjaan kepada:</p>';
    echo '<table class="meta" style="margin-left:18px;">
        <tr><td class="lbl">Nama</td><td class="sep">:</td><td>' . htmlspecialchars($pg['bast_penerima_nama'] ?: $wakaNama) . '</td></tr>
        <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>' . htmlspecialchars($pg['bast_penerima_jabatan'] ?: 'Waka. Sarana dan Prasarana') . '</td></tr>
    </table>';
    if (!empty($pg['bast_judul'])) {
        echo '<p style="margin:6px 0;">Pengadaan / SPK: <b>' . htmlspecialchars($pg['bast_judul']) . '</b></p>';
    }
    echo '<p style="margin:6px 0;">dengan rincian sebagai berikut:</p>';
    echo '<table class="grid"><thead><tr><th style="width:5%;">No</th><th style="width:22%;">Nama Barang</th><th style="width:21%;">Spesifikasi / Tipe / Merk</th><th style="width:11%;">Jumlah</th><th style="width:14%;">Harga Satuan</th><th style="width:14%;">Total</th><th style="width:13%;">Kondisi</th></tr></thead><tbody>';
    foreach ($items as $i => $it) {
        $jml = $it['bast_jumlah'] !== null ? $it['bast_jumlah'] : $it['jumlah'];
        $sat = $it['bast_satuan'] ?: $it['satuan'];
        $hrg = $it['bast_harga_satuan'] !== null ? $it['bast_harga_satuan'] : $it['estimasi_harga'];
        $tot = $it['bast_total'] !== null ? $it['bast_total'] : ($jml * $hrg);
        echo '<tr>
            <td class="tc">' . ($i + 1) . '</td>
            <td>' . htmlspecialchars($it['nama_barang']) . '</td>
            <td>' . htmlspecialchars($it['spesifikasi'] ?: '-') . '</td>
            <td class="tc">' . rtrim(rtrim(number_format((float) $jml, 2, '.', ''), '0'), '.') . ' ' . htmlspecialchars($sat) . '</td>
            <td class="tr">' . pg_rupiah($hrg) . '</td>
            <td class="tr">' . pg_rupiah($tot) . '</td>
            <td class="tc">' . htmlspecialchars($it['bast_kondisi'] ?: 'Baik / Lengkap') . '</td>
        </tr>';
    }
    echo '<tr><th colspan="5" class="tr">Total Harga Realisasi</th><th class="tr">' . pg_rupiah($pg['bast_total_realisasi']) . '</th><th></th></tr></tbody></table>';
    pg_print_signatures($kota, sp_pg_format_indo_date($pg['bast_tanggal']), $kepsekNama, $pg['bast_ttd_kepsek'], $pg['bast_penerima_nama'] ?: $wakaNama, $pg['bast_ttd_waka'], 'Pengusul / Pelaksana', $pg['bast_pelaksana_nama'] ?: $pg['pengusul_nama'], $pg['bast_ttd_pengusul']);

    // Attachment pages (Foto barang & bukti bayar)
    $allAtt = array_merge(
        array_map(fn($f) => $f + ['label' => 'Foto Barang'], $filesByStage['bast_foto']),
        array_map(fn($f) => $f + ['label' => 'Bukti Bayar / Nota'], $filesByStage['bast_bukti'])
    );
    if (!empty($allAtt)) {
        echo '<div style="margin-top:18px;"><b>Lampiran Foto Barang &amp; Bukti Pembayaran:</b><div class="photo-grid">';
        foreach ($allAtt as $idx => $f) {
            $url = BASE_URL . ltrim(str_replace('\\', '/', $f['file_path']), '/');
            $ext = strtolower(pathinfo($f['file_path'], PATHINFO_EXTENSION));
            if ($ext === 'pdf') {
                echo '<div class="photo-box"><div style="padding:18px 8px;">' . htmlspecialchars($f['label']) . '<br><a href="' . htmlspecialchars($url) . '" target="_blank">' . htmlspecialchars($f['original_name']) . '</a></div></div>';
            } else {
                echo '<div class="photo-box"><img src="' . htmlspecialchars($url) . '" alt="Lampiran"><div style="font-size:9pt;margin-top:3px;">' . htmlspecialchars($f['label']) . ' #' . ($idx + 1) . '</div></div>';
            }
        }
        echo '</div></div>';
    }
    pg_print_footer($pg['kode_registrasi'], $schoolName, $portalHost, 'No. BAST: ' . ($pg['bast_nomor'] ?: '-'));
} else {
    die('Tipe cetak tidak dikenal.');
}
