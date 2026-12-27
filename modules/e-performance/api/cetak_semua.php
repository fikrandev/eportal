<?php
/**
 * E-Performance - Cetak Seluruh Laporan
 */

require_once __DIR__ . '/config_perf.php';
require_once __DIR__ . '/scoring_helper.php';
$auth = perf_auth_check();
if (!perf_can_view_all_reports($auth)) {
    die("Akses ditolak.");
}

$db = db();
$periode_id = isset($_GET['periode_id']) ? (int)$_GET['periode_id'] : 0;
if (!$periode_id) die("Periode ID diperlukan.");

$stmtPer = $db->prepare("SELECT nama_periode, tahun_ajaran, semester FROM perf_periode WHERE id = ?");
$stmtPer->execute([$periode_id]);
$perInfo = $stmtPer->fetch(PDO::FETCH_ASSOC);
$doc_title = 'Laporan Penilaian Kinerja PTK';
if ($perInfo) {
    $sem_lbl = ($perInfo['semester'] == '1') ? 'Ganjil' : (($perInfo['semester'] == '2') ? 'Genap' : $perInfo['semester']);
    $doc_title .= ' - ' . trim($perInfo['nama_periode']) . ' (' . trim($perInfo['tahun_ajaran']) . ' ' . $sem_lbl . ')';
}

$stmtPtk = $db->prepare("SELECT id FROM perf_ptk WHERE status = 1 ORDER BY jenis_ptk ASC, nama ASC");
$stmtPtk->execute();
$ptks = $stmtPtk->fetchAll(PDO::FETCH_ASSOC);

function get_lampiran_html($ptk_id, $periode_id, $is_first, $doc_title = '') {
    $_GET['ptk_id'] = $ptk_id;
    $_GET['periode_id'] = $periode_id;
    ob_start();
    include __DIR__ . '/cetak_lampiran.php';
    $out = ob_get_clean();
    
    if ($is_first) {
        // Ganti <title> milik PTK pertama dengan judul umum agar tidak muncul di semua halaman
        if ($doc_title !== '') {
            $safe_title = htmlspecialchars($doc_title, ENT_QUOTES, 'UTF-8');
            $out = preg_replace('/<title>.*?<\/title>/is', '<title>' . $safe_title . '</title>', $out, 1);
        }
        // Return everything except closing body/html
        return preg_replace('/<\/body>\s*<\/html>\s*$/i', '', $out);
    } else {
        // Extract only body contents and add a page break before it
        if (preg_match('/<body[^>]*>(.*?)<\/body>/is', $out, $matches)) {
            // hapus print button div jika ada
            $body = preg_replace('/<div class="(?:print-actions|no-print)".*?<\/div>/is', '', $matches[1]);
            return '<div style="page-break-before: always; break-before: page;"></div>' . $body;
        }
        return $out;
    }
}

$first = true;
foreach ($ptks as $ptk) {
    echo get_lampiran_html($ptk['id'], $periode_id, $first, $doc_title);
    $first = false;
}

// Kemudian tambahkan rekap keseluruhan di akhir
$_GET['periode_id'] = $periode_id;
if (!defined('REKAP_INCLUDED')) define('REKAP_INCLUDED', true);

ob_start();
include __DIR__ . '/cetak_rekap_keseluruhan.php';
$rekap_out = ob_get_clean();

// Bersihkan tombol print dari rekap jika ada
$rekap_out = preg_replace('/<div class="(?:print-actions|no-print)".*?<\/div>/is', '', $rekap_out);

// cetak_rekap_keseluruhan.php sudah menyertakan page-break-before saat REKAP_INCLUDED
echo $rekap_out;

echo '</body></html>';
