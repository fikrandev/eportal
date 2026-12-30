<?php
/**
 * E-Sarpras — SOP & Pengadaan Barang Helper
 * Schema, SOP default seed (dari PDF), Terbilang, Signature (HP QR/Canvas),
 * Multi-upload, Gating workflow, dan Auto-Import BAST ke tabel `sarpras`.
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';

function sp_pg_kop_surat_path(): string {
    $global = trim((string) get_setting('kop_surat', ''));
    if ($global !== '') {
        return ltrim(str_replace('\\', '/', $global), '/');
    }
    $legacy = trim((string) get_setting('sarpras_kop_surat', ''));
    return $legacy !== '' ? 'uploads/sarpras/kop/' . $legacy : '';
}

function sp_pg_kota(): string {
    $val = trim((string) get_setting('kota', ''));
    if ($val === '' || strcasecmp($val, 'Palu') === 0) {
        $val = trim((string) get_setting('sarpras_kota', ''));
    }
    if ($val === '' || strcasecmp($val, 'Palu') === 0) {
        $val = 'Surabaya';
    }
    return ucfirst(strtolower($val));
}

function sp_pg_kepsek_nama(): string {
    $k = trim((string) get_setting('sarpras_kepala_sekolah', ''));
    if ($k === '') $k = trim((string) get_setting('kepala_sekolah', ''));
    if ($k === '') {
        try {
            $st = db()->query("SELECT nama_lengkap FROM users WHERE status = 1 AND LOWER(TRIM(tupoksi)) = 'kepala sekolah' LIMIT 1");
            $k = trim((string) $st->fetchColumn());
        } catch (Exception $e) {}
    }
    return $k !== '' ? $k : 'Kepala Sekolah';
}

function sp_pg_waka_nama(): string {
    $w = trim((string) get_setting('sarpras_waka_sarpras', ''));
    if ($w === '') {
        try {
            $st = db()->query("SELECT nama_lengkap FROM users WHERE status = 1 AND (LOWER(jabatan) LIKE '%sarpras%' OR LOWER(tupoksi) LIKE '%sarpras%') LIMIT 1");
            $w = trim((string) $st->fetchColumn());
        } catch (Exception $e) {}
    }
    return $w !== '' ? $w : 'Waka. Sarana dan Prasarana';
}

function sp_pg_get_user_meta(int $userId): array {
    $st = db()->prepare("SELECT id, username, nama_lengkap, role, tupoksi, jabatan, no_hp FROM users WHERE id = ? LIMIT 1");
    $st->execute([$userId]);
    $u = $st->fetch(PDO::FETCH_ASSOC);
    if (!$u) {
        return ['id' => $userId, 'nama_lengkap' => '', 'jabatan' => '', 'tupoksi' => '', 'no_hp' => '', 'role' => ''];
    }
    $jab = trim((string) ($u['jabatan'] ?? ''));
    $tup = trim((string) ($u['tupoksi'] ?? ''));
    if ($jab !== '' && $tup !== '' && stripos($jab, $tup) === false && stripos($tup, $jab) === false) {
        $jabLabel = $tup . ' / ' . $jab;
    } else {
        $jabLabel = $jab !== '' ? $jab : ($tup !== '' ? $tup : ucfirst((string) ($u['role'] ?? '')));
    }
    return [
        'id' => (int) $u['id'],
        'username' => (string) ($u['username'] ?? ''),
        'nama_lengkap' => (string) ($u['nama_lengkap'] ?? ''),
        'tupoksi' => $tup,
        'jabatan' => $jabLabel,
        'no_hp' => (string) ($u['no_hp'] ?? ''),
        'role' => (string) ($u['role'] ?? ''),
    ];
}

function sp_pg_is_admin(array $user): bool {
    if (($user['role'] ?? '') === 'superadmin') return true;
    if (($user['sarpras_role'] ?? '') === 'admin_sarpras') return true;
    if (!empty($user['rbac']['is_admin'])) return true;
    return false;
}

function sp_pg_is_waka(array $user): bool {
    if (sp_pg_is_admin($user)) return true;
    $meta = sp_pg_get_user_meta((int) ($user['user_id'] ?? 0));
    $hay = strtolower($meta['jabatan'] . ' ' . $meta['tupoksi']);
    return strpos($hay, 'sarpras') !== false && (strpos($hay, 'waka') !== false || strpos($hay, 'wakil') !== false || strpos($hay, 'koordinator') !== false);
}

function sp_pg_is_kepsek(array $user): bool {
    if (($user['role'] ?? '') === 'superadmin') return true;
    $meta = sp_pg_get_user_meta((int) ($user['user_id'] ?? 0));
    $tup = strtolower(trim($meta['tupoksi']));
    $jab = strtolower(trim($meta['jabatan']));
    if (strpos($tup, 'wakil') !== false || strpos($tup, 'waka') !== false) return false;
    if (strpos($jab, 'wakil') !== false || strpos($jab, 'waka') !== false) return false;
    return $tup === 'kepala sekolah' || $jab === 'kepala sekolah' || strpos($tup, 'kepsek') !== false;
}

function sp_pg_detect_skala(float $totalEstimasi): string {
    if ($totalEstimasi > 25000000) return 'besar';
    if ($totalEstimasi > 5000000) return 'menengah';
    return 'kecil';
}

function sp_pg_skala_label(string $skala): string {
    switch ($skala) {
        case 'besar': return 'Besar (> Rp 25 Jt)';
        case 'menengah': return 'Menengah (> Rp 5 Jt s.d. ≤ Rp 25 Jt)';
        default: return 'Kecil (≤ Rp 5 Jt)';
    }
}

function sp_pg_compute_status(array $row): string {
    if (!empty($row['bast_synced_sarpras'])) return 'selesai';
    if (!empty($row['has_bast'])) return 'bast';
    if (!empty($row['has_spk'])) return 'spk';
    if (!empty($row['has_survei'])) return 'survei';
    if (!empty($row['fpb_ttd_kepsek'])) return 'fpb_approved';
    if (!empty($row['fpb_ttd_pengusul']) || !empty($row['fpb_ttd_waka'])) return 'fpb_pending';
    return 'draft';
}

function sp_pg_status_label(string $status): string {
    $map = [
        'draft' => 'Draft Permintaan',
        'fpb_pending' => 'Menunggu TTD Kepsek',
        'fpb_approved' => 'FPB Disetujui Kepsek',
        'survei' => 'Survei Harga Selesai',
        'spk' => 'SPK Terbit',
        'bast' => 'BAST Menunggu TTD Kepsek',
        'selesai' => 'Selesai & Masuk Sarpras',
    ];
    return $map[$status] ?? ucfirst($status);
}

function sp_pg_terbilang_int(int $n): string {
    $n = abs($n);
    $huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if ($n < 12) return $huruf[$n];
    if ($n < 20) return sp_pg_terbilang_int($n - 10) . ' Belas';
    if ($n < 100) return trim(sp_pg_terbilang_int(intdiv($n, 10)) . ' Puluh ' . sp_pg_terbilang_int($n % 10));
    if ($n < 200) return trim('Seratus ' . sp_pg_terbilang_int($n - 100));
    if ($n < 1000) return trim(sp_pg_terbilang_int(intdiv($n, 100)) . ' Ratus ' . sp_pg_terbilang_int($n % 100));
    if ($n < 2000) return trim('Seribu ' . sp_pg_terbilang_int($n - 1000));
    if ($n < 1000000) return trim(sp_pg_terbilang_int(intdiv($n, 1000)) . ' Ribu ' . sp_pg_terbilang_int($n % 1000));
    if ($n < 1000000000) return trim(sp_pg_terbilang_int(intdiv($n, 1000000)) . ' Juta ' . sp_pg_terbilang_int($n % 1000000));
    return (string) $n;
}

function sp_pg_format_indo_date(?string $dateStr): string {
    if (!$dateStr || $dateStr === '0000-00-00') return '-';
    $t = strtotime($dateStr);
    if (!$t) return $dateStr;
    $bulan = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return date('j', $t) . ' ' . $bulan[(int) date('n', $t)] . ' ' . date('Y', $t);
}

function sp_pg_format_hari_tanggal(?string $dateStr): array {
    $t = ($dateStr && $dateStr !== '0000-00-00') ? strtotime($dateStr) : time();
    if (!$t) $t = time();
    $hariArr = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    $bulanArr = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    $d = (int) date('j', $t);
    $m = (int) date('n', $t);
    $y = (int) date('Y', $t);
    return [
        'hari' => $hariArr[(int) date('w', $t)],
        'tanggal_angka' => sprintf('%02d', $d),
        'tanggal_kata' => sp_pg_terbilang_int($d),
        'bulan' => $bulanArr[$m],
        'tahun_angka' => (string) $y,
        'tahun_kata' => sp_pg_terbilang_int($y),
        'ddmmyyyy' => date('d/m/Y', $t),
        'kalimat' => "Pada hari ini, <b>{$hariArr[(int) date('w', $t)]}</b>, tanggal <b>" . sp_pg_terbilang_int($d) . "</b> bulan <b>{$bulanArr[$m]}</b> tahun <b>" . sp_pg_terbilang_int($y) . "</b> (<b>" . date('d/m/Y', $t) . "</b>)",
    ];
}

function sp_pg_ensure_schema($pdo = null): void {
    static $done = false;
    if ($done) return;
    $done = true;
    $pdo = $pdo ?: db();

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sp_sop_dokumen` (
            `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
            `kode` VARCHAR(40) NOT NULL,
            `judul` VARCHAR(200) NOT NULL,
            `tahun` VARCHAR(10) NOT NULL DEFAULT '2026',
            `instansi` VARCHAR(200) NOT NULL DEFAULT '',
            `unit_kerja` VARCHAR(200) NOT NULL DEFAULT '',
            `nomor_dokumen` VARCHAR(120) NOT NULL DEFAULT '',
            `tanggal_terbit` VARCHAR(80) NOT NULL DEFAULT '',
            `status_revisi` VARCHAR(80) NOT NULL DEFAULT '-',
            `disusun_oleh` VARCHAR(150) NOT NULL DEFAULT '',
            `disetujui_oleh` VARCHAR(150) NOT NULL DEFAULT '',
            `konten_html` LONGTEXT NULL,
            `updated_by` INT(11) UNSIGNED NULL DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uk_sp_sop_kode` (`kode`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sp_sop_revisi` (
            `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
            `sop_kode` VARCHAR(40) NOT NULL,
            `tahun` VARCHAR(10) NOT NULL DEFAULT '',
            `nomor_dokumen` VARCHAR(120) NOT NULL DEFAULT '',
            `status_revisi` VARCHAR(80) NOT NULL DEFAULT '',
            `konten_html` LONGTEXT NULL,
            `catatan_revisi` VARCHAR(255) NULL DEFAULT NULL,
            `saved_by` INT(11) UNSIGNED NULL DEFAULT NULL,
            `saved_by_name` VARCHAR(150) NULL DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            INDEX `idx_sop_rev_kode` (`sop_kode`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sp_pengadaan` (
            `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
            `kode_registrasi` VARCHAR(60) NOT NULL,
            `tanggal_permintaan` DATE NOT NULL,
            `pengusul_user_id` INT(11) UNSIGNED NOT NULL,
            `pengusul_nama` VARCHAR(150) NOT NULL,
            `pengusul_jabatan` VARCHAR(180) NULL DEFAULT '',
            `pengusul_no_hp` VARCHAR(40) NULL DEFAULT '',
            `pengusul_alamat` VARCHAR(255) NULL DEFAULT '',
            `lokasi_penempatan` VARCHAR(200) NOT NULL DEFAULT '',
            `ruang_id` INT(11) UNSIGNED NULL DEFAULT NULL,
            `skala` ENUM('kecil','menengah','besar') NOT NULL DEFAULT 'kecil',
            `total_estimasi` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
            `sumber_dana` VARCHAR(60) NOT NULL DEFAULT 'BOS',
            `status` VARCHAR(40) NOT NULL DEFAULT 'draft',

            `fpb_waka_nama` VARCHAR(150) NULL DEFAULT '',
            `fpb_kepsek_nama` VARCHAR(150) NULL DEFAULT '',
            `fpb_ttd_pengusul` VARCHAR(255) NULL DEFAULT NULL,
            `fpb_ttd_pengusul_at` DATETIME NULL DEFAULT NULL,
            `fpb_ttd_waka` VARCHAR(255) NULL DEFAULT NULL,
            `fpb_ttd_waka_at` DATETIME NULL DEFAULT NULL,
            `fpb_ttd_kepsek` VARCHAR(255) NULL DEFAULT NULL,
            `fpb_ttd_kepsek_at` DATETIME NULL DEFAULT NULL,

            `has_survei` TINYINT(1) NOT NULL DEFAULT 0,
            `tanggal_survei` DATE NULL DEFAULT NULL,
            `survei_vendor_a` VARCHAR(150) NULL DEFAULT '',
            `survei_vendor_b` VARCHAR(150) NULL DEFAULT '',
            `survei_vendor_c` VARCHAR(150) NULL DEFAULT '',
            `survei_catatan` TEXT NULL,
            `survei_ttd_pengusul` VARCHAR(255) NULL DEFAULT NULL,
            `survei_ttd_pengusul_at` DATETIME NULL DEFAULT NULL,
            `survei_ttd_waka` VARCHAR(255) NULL DEFAULT NULL,
            `survei_ttd_waka_at` DATETIME NULL DEFAULT NULL,
            `survei_ttd_kepsek` VARCHAR(255) NULL DEFAULT NULL,
            `survei_ttd_kepsek_at` DATETIME NULL DEFAULT NULL,

            `has_spk` TINYINT(1) NOT NULL DEFAULT 0,
            `spk_nomor` VARCHAR(100) NULL DEFAULT '',
            `spk_judul` VARCHAR(255) NULL DEFAULT '',
            `spk_tanggal` DATE NULL DEFAULT NULL,
            `spk_unit` VARCHAR(150) NULL DEFAULT '',
            `spk_pelaksana_user_id` INT(11) UNSIGNED NULL DEFAULT NULL,
            `spk_pelaksana_nama` VARCHAR(150) NULL DEFAULT '',
            `spk_pelaksana_jabatan` VARCHAR(180) NULL DEFAULT '',
            `spk_pelaksana_alamat` VARCHAR(255) NULL DEFAULT '',
            `spk_pelaksana_no_hp` VARCHAR(40) NULL DEFAULT '',
            `spk_batas_mulai` DATE NULL DEFAULT NULL,
            `spk_batas_selesai` DATE NULL DEFAULT NULL,
            `spk_rincian_pembiayaan` TEXT NULL,
            `spk_ttd_pengusul` VARCHAR(255) NULL DEFAULT NULL,
            `spk_ttd_pengusul_at` DATETIME NULL DEFAULT NULL,
            `spk_ttd_waka` VARCHAR(255) NULL DEFAULT NULL,
            `spk_ttd_waka_at` DATETIME NULL DEFAULT NULL,
            `spk_ttd_kepsek` VARCHAR(255) NULL DEFAULT NULL,
            `spk_ttd_kepsek_at` DATETIME NULL DEFAULT NULL,

            `has_bast` TINYINT(1) NOT NULL DEFAULT 0,
            `bast_nomor` VARCHAR(100) NULL DEFAULT '',
            `bast_judul` VARCHAR(255) NULL DEFAULT '',
            `bast_tanggal` DATE NULL DEFAULT NULL,
            `bast_pelaksana_user_id` INT(11) UNSIGNED NULL DEFAULT NULL,
            `bast_pelaksana_nama` VARCHAR(150) NULL DEFAULT '',
            `bast_pelaksana_jabatan` VARCHAR(180) NULL DEFAULT '',
            `bast_pelaksana_alamat` VARCHAR(255) NULL DEFAULT '',
            `bast_pelaksana_no_hp` VARCHAR(40) NULL DEFAULT '',
            `bast_penerima_nama` VARCHAR(150) NULL DEFAULT '',
            `bast_penerima_jabatan` VARCHAR(180) NULL DEFAULT 'Waka. Sarana dan Prasarana',
            `bast_total_realisasi` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
            `bast_synced_sarpras` TINYINT(1) NOT NULL DEFAULT 0,
            `bast_synced_at` DATETIME NULL DEFAULT NULL,
            `bast_ttd_pengusul` VARCHAR(255) NULL DEFAULT NULL,
            `bast_ttd_pengusul_at` DATETIME NULL DEFAULT NULL,
            `bast_ttd_waka` VARCHAR(255) NULL DEFAULT NULL,
            `bast_ttd_waka_at` DATETIME NULL DEFAULT NULL,
            `bast_ttd_kepsek` VARCHAR(255) NULL DEFAULT NULL,
            `bast_ttd_kepsek_at` DATETIME NULL DEFAULT NULL,

            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uk_sp_pg_kode` (`kode_registrasi`),
            INDEX `idx_sp_pg_user` (`pengusul_user_id`),
            INDEX `idx_sp_pg_skala` (`skala`),
            INDEX `idx_sp_pg_status` (`status`),
            INDEX `idx_sp_pg_tgl` (`tanggal_permintaan`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sp_pengadaan_items` (
            `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
            `pengadaan_id` INT(11) UNSIGNED NOT NULL,
            `urutan` INT(11) NOT NULL DEFAULT 1,
            `nama_barang` VARCHAR(200) NOT NULL,
            `spesifikasi` TEXT NULL,
            `jumlah` DECIMAL(12,2) NOT NULL DEFAULT 1.00,
            `satuan` VARCHAR(40) NOT NULL DEFAULT 'Unit',
            `estimasi_harga` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
            `total_estimasi` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
            `keterangan` TEXT NULL,

            `survei_harga_a` DECIMAL(15,2) NULL DEFAULT NULL,
            `survei_harga_b` DECIMAL(15,2) NULL DEFAULT NULL,
            `survei_harga_c` DECIMAL(15,2) NULL DEFAULT NULL,
            `survei_harga_pilih` DECIMAL(15,2) NULL DEFAULT NULL,

            `bast_jumlah` DECIMAL(12,2) NULL DEFAULT NULL,
            `bast_satuan` VARCHAR(40) NULL DEFAULT NULL,
            `bast_harga_satuan` DECIMAL(15,2) NULL DEFAULT NULL,
            `bast_total` DECIMAL(15,2) NULL DEFAULT NULL,
            `bast_kondisi` VARCHAR(100) NULL DEFAULT 'Baik / Lengkap',

            `target_grup` VARCHAR(30) NULL DEFAULT '',
            `kategori_id` INT(11) UNSIGNED NULL DEFAULT NULL,
            `ruang_id` INT(11) UNSIGNED NULL DEFAULT NULL,
            `lokasi_penempatan` VARCHAR(200) NULL DEFAULT '',
            `merk` VARCHAR(100) NULL DEFAULT '',
            `judul_buku` VARCHAR(255) NULL DEFAULT NULL,
            `pengarang` VARCHAR(150) NULL DEFAULT NULL,
            `penerbit` VARCHAR(150) NULL DEFAULT NULL,
            `no_polisi` VARCHAR(30) NULL DEFAULT NULL,
            `no_bpkb` VARCHAR(50) NULL DEFAULT NULL,
            `synced_sarpras_id` INT(11) UNSIGNED NULL DEFAULT NULL,
            PRIMARY KEY (`id`),
            INDEX `idx_sp_pgi_pg` (`pengadaan_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `sp_pengadaan_files` (
            `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
            `pengadaan_id` INT(11) UNSIGNED NOT NULL,
            `stage` ENUM('survei','bast_foto','bast_bukti') NOT NULL,
            `file_path` VARCHAR(255) NOT NULL,
            `original_name` VARCHAR(255) NOT NULL DEFAULT '',
            `mime_type` VARCHAR(100) NOT NULL DEFAULT '',
            `uploaded_by` INT(11) UNSIGNED NULL DEFAULT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            INDEX `idx_sp_pgf_pg` (`pengadaan_id`, `stage`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    sp_pg_seed_default_sops($pdo);

    try {
        $chkLoc = $pdo->query("SHOW COLUMNS FROM `sp_pengadaan_items` LIKE 'lokasi_penempatan'");
        if ($chkLoc && !$chkLoc->fetch()) {
            $pdo->exec("ALTER TABLE `sp_pengadaan_items` ADD COLUMN `lokasi_penempatan` VARCHAR(200) NULL DEFAULT '' AFTER `ruang_id`");
        }
    } catch (Exception $e) {}
}

function sp_pg_seed_default_sops($pdo): void {
    $schoolName = get_setting('nama_sekolah', 'SMA Wachid Hasyim 1 Surabaya');
    $portalHost = (isset($_SERVER['HTTP_HOST']) ? ((isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'] . BASE_URL) : 'https://portal.sma-waha1.sch.id/');

    $cnt = (int) $pdo->query("SELECT COUNT(*) FROM sp_sop_dokumen WHERE kode = 'pengadaan'")->fetchColumn();
    if ($cnt === 0) {
        $htmlPengadaan = <<<HTML
<h4>I. Tujuan</h4>
<p>SOP ini bertujuan untuk memastikan seluruh proses pengadaan barang sarana dan prasarana di lingkungan {$schoolName} berjalan secara tertib, transparan, akuntabel, efisien, tepat guna, dan sesuai dengan anggaran yang telah ditetapkan dalam Rencana Kegiatan dan Anggaran Sekolah (RKAS).</p>

<h4>II. Ruang Lingkup</h4>
<p>Prosedur ini berlaku untuk seluruh pengadaan barang habis pakai (ATK, bahan praktik laboratorium, perlengkapan kebersihan) maupun barang modal/aset tetap (peralatan IT, mebeler, perlengkapan kelas, alat olahraga/kesenian, dan fasilitas pendukung lainnya), baik yang bersumber dari Dana BOS, Dana Komite, maupun Dana Yayasan.</p>

<h4>III. Definisi</h4>
<ul>
  <li><strong>Pengadaan Barang:</strong> Kegiatan memperoleh barang untuk memenuhi kebutuhan operasional dan pembelajaran sekolah melalui pembelian langsung atau kerja sama dengan penyedia/vendor.</li>
  <li><strong>User / Unit Pengusul:</strong> Guru, wali kelas, kepala laboratorium, staf tata usaha, atau unit kerja lain yang membutuhkan barang.</li>
  <li><strong>BAST (Berita Acara Serah Terima):</strong> Dokumen resmi bukti penyerahan dan pemeriksaan kondisi barang antara penyedia/tim pengadaan dan sekolah.</li>
  <li><strong>Inventarisasi:</strong> Proses pencatatan, pemberian kode aset, dan pendataan barang melalui portal sarana dan prasarana ({$portalHost}).</li>
</ul>

<h4>IV. Pihak yang Terkait (Tugas &amp; Tanggung Jawab)</h4>
<ul>
  <li><strong>Unit Pengusul (Guru/Staf/Kepala Lab):</strong> Mengajukan kebutuhan barang secara tertulis disertai spesifikasi dan alasan kebutuhan.</li>
  <li><strong>Wakasek Sarpras / Tim Pengadaan:</strong> Memverifikasi kebutuhan, memeriksa ketersediaan stok, melakukan survei harga, melaksanakan pembelian, serta memeriksa kelayakan barang.</li>
  <li><strong>Bendahara Sekolah:</strong> Memverifikasi ketersediaan anggaran di RKAS, memproses pencairan dana, pembayaran, dan memastikan kelengkapan bukti pajak/keuangan.</li>
  <li><strong>Kepala Sekolah:</strong> Memberikan persetujuan (<em>approval</em>) atas usulan pengadaan dan penandatanganan dokumen kontrak/PO/SPK (jika diperlukan).</li>
  <li><strong>Pengurus Barang / Tata Usaha:</strong> Melakukan pencatatan aset ke dalam daftar inventaris sekolah melalui portal sarana dan prasarana dan mendistribusikan barang kepada unit pengusul.</li>
</ul>

<h4>V. Prosedur Pelaksanaan Pengadaan Barang</h4>
<ol>
  <li><strong>Pengajuan Kebutuhan:</strong> Unit pengusul mengisi Formulir Permintaan Barang (FPB) yang memuat jenis barang, spesifikasi teknis, jumlah, perkiraan waktu pemakaian, dan urgensi kebutuhan, lalu menyerahkannya kepada Wakasek Sarpras.</li>
  <li><strong>Verifikasi Kebutuhan &amp; Cek Stok:</strong> Wakasek Sarpras memeriksa apakah barang yang diminta masih tersedia di gudang atau inventaris sekolah. Jika tidak tersedia atau perlu peremajaan, Wakasek Sarpras mengecek kesesuaiannya dengan program kerja dan RKAS tahun berjalan.</li>
  <li><strong>Survei Harga &amp; Pemilihan Penyedia:</strong> Tim Pengadaan melakukan survei harga pasar untuk mendapatkan kualitas terbaik dengan harga yang wajar:
    <ul>
      <li><strong>Pembelian Skala Kecil (&le; Rp 5 Juta) / Rutin:</strong> Dapat dilakukan secara langsung ke penyedia/toko langganan yang terpercaya.</li>
      <li><strong>Pembelian Skala Menengah (&gt; Rp 5 Juta s.d. &le; Rp 25 Juta) hingga Besar (&gt; Rp 25 Juta):</strong> Wajib menyertakan minimal 2&ndash;3 pembanding harga (quotation/penawaran) dari penyedia berbeda untuk menjaga transparansi dan efisiensi anggaran.</li>
    </ul>
  </li>
  <li><strong>Verifikasi Anggaran &amp; Persetujuan:</strong> Wakasek Sarpras menyusun Rencana Anggaran Biaya (RAB) pembelian dan menyerahkannya kepada Bendahara Sekolah (kecukupan dana BOS/Komite/Yayasan) dan Kepala Sekolah untuk tanda tangan persetujuan pengadaan.</li>
  <li><strong>Pemesanan dan Pelaksanaan Pengadaan:</strong> Setelah persetujuan diterbitkan, Tim Pengadaan menerbitkan Surat Pesanan / Surat Perintah Kerja (SPK) untuk skala menengah/besar atau melakukan pembelian langsung sesuai spesifikasi dan harga yang telah disetujui.</li>
  <li><strong>Penerimaan &amp; Pemeriksaan Barang:</strong> Saat barang tiba, Wakasek Sarpras bersama Pengurus Barang dan perwakilan Unit Pengusul melakukan pemeriksaan kesesuaian jumlah &amp; spesifikasi teknis, kondisi fisik barang, kelengkapan garansi/manual/faktur. Jika tidak sesuai ditolak/diretur; jika sesuai ditandatangani Berita Acara Serah Terima (BAST).</li>
  <li><strong>Pencatatan Inventaris &amp; Distribusi:</strong> Pengurus Barang mencatat barang modal/aset tetap ke dalam Buku Induk Inventaris, memberikan label kode aset, dan mencatat Kartu Inventaris Ruangan (KIR). Barang diserahkan kepada Unit Pengusul dengan bukti tanda terima distribusi.</li>
  <li><strong>Pembayaran &amp; Pengarsipan SPJ:</strong> Bendahara memproses pelunasan pembayaran berdasarkan kelengkapan dokumen SPJ, kemudian seluruh berkas pengadaan diarsipkan secara rapi oleh bagian Keuangan dan Sarpras.</li>
</ol>

<h4>VI. Daftar Dokumen &amp; Formulir Terkait</h4>
<ul>
  <li><strong>FPB:</strong> Formulir Permintaan Barang</li>
  <li><strong>Dokumen Survei Harga:</strong> Daftar perbandingan harga / surat penawaran dari penyedia</li>
  <li><strong>PO / SPK:</strong> Surat Pesanan / Surat Perintah Kerja (untuk pembelian skala menengah/besar)</li>
  <li><strong>BAST:</strong> Berita Acara Serah Terima Barang</li>
  <li><strong>Bukti Pembayaran:</strong> Nota/Faktur asli, Kwitansi bermeterai (sesuai ketentuan nilai transaksi), dan bukti potong/setor pajak (bila menggunakan dana pemerintah/BOS)</li>
  <li><strong>KIR &amp; Buku Induk Inventaris:</strong> Dokumen pencatatan aset sekolah</li>
</ul>
HTML;
        $st = $pdo->prepare("INSERT INTO sp_sop_dokumen (kode, judul, tahun, instansi, unit_kerja, nomor_dokumen, tanggal_terbit, status_revisi, disusun_oleh, disetujui_oleh, konten_html) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
        $st->execute([
            'pengadaan',
            'STANDAR OPERASIONAL PROSEDUR (SOP) PENGADAAN BARANG SARANA DAN PRASARANA',
            '2026',
            'SMA Wachid Hasyim 1 Surabaya',
            'Wakil Kepala Sekolah Bidang Sarana & Prasarana (Sarpras)',
            '065 / I.04.1 / SMA.WH1 / SK / I / 2026',
            '03 Januari 2026',
            '-',
            'Wakasek Sarana dan Prasarana',
            'Kepala SMA Wachid Hasyim 1 Surabaya',
            $htmlPengadaan
        ]);
    }

    $cnt2 = (int) $pdo->query("SELECT COUNT(*) FROM sp_sop_dokumen WHERE kode = 'perbaikan'")->fetchColumn();
    if ($cnt2 === 0) {
        $htmlPerbaikan = <<<HTML
<h4>I. Tujuan</h4>
<p>Memastikan seluruh proses pelaporan, pemantauan, perbaikan, hingga penghapusan barang inventaris di lingkungan {$schoolName} berjalan secara tertib, cepat, transparan, dan terintegrasi melalui Portal Sarana dan Prasarana sehingga data kondisi aset sekolah selalu akurat dan <em>real-time</em>.</p>

<h4>II. Ruang Lingkup</h4>
<p>Berlaku untuk seluruh aset dan barang inventaris sekolah yang tercatat di dalam Portal Sarana dan Prasarana, baik peralatan elektronik/IT, mebeler, perlengkapan ruang kelas, alat laboratorium, maupun fasilitas pendukung pembelajaran lainnya.</p>

<h4>III. Pihak yang Terkait (Peran &amp; Tanggung Jawab)</h4>
<ul>
  <li><strong>Penanggung Jawab Barang/Ruangan:</strong> Mengakses Portal Sarpras untuk melaporkan barang yang rusak dan mengajukan permohonan perbaikan.</li>
  <li><strong>Wakasek Sarpras:</strong> Memantau status laporan di portal, memverifikasi kondisi fisik barang, menindaklanjuti perbaikan (atau merekomendasikan penghapusan), serta memperbarui status dan laporan hasil perbaikan di portal.</li>
  <li><strong>Teknisi/Vendor Eksternal:</strong> Melaksanakan proses perbaikan barang sesuai instruksi Wakasek Sarpras.</li>
  <li><strong>Kepala Sekolah &amp; Bendahara:</strong> Memberikan persetujuan anggaran perbaikan (jika membutuhkan biaya eksternal/suku cadang) atau persetujuan penghapusan barang.</li>
</ul>

<h4>IV. Prosedur Pelaksanaan (Alur Portal Sarpras)</h4>
<ol>
  <li><strong>Pelaporan Kerusakan via Portal:</strong> Apabila ditemukan barang rusak, Penanggung Jawab login ke Portal Sarana dan Prasarana, memilih barang yang rusak dari daftar inventaris, lalu mengajukan laporan kerusakan untuk dilakukan perbaikan.</li>
  <li><strong>Pemantauan &amp; Verifikasi oleh Wakasek Sarpras:</strong> Wakasek Sarpras membuka Portal Sarpras untuk melihat laporan dan status barang yang masuk, kemudian melakukan pengecekan fisik guna menentukan apakah barang masih layak diperbaiki atau tidak memungkinkan diperbaiki.</li>
  <li><strong>Tindak Lanjut Perbaikan / Penghapusan:</strong>
    <ul>
      <li><strong>Jika Dapat Diperbaiki:</strong> Barang diproses oleh teknisi internal maupun vendor eksternal (apabila membutuhkan biaya suku cadang/servis pihak ketiga, diajukan persetujuan anggaran ke Bendahara dan Kepala Sekolah).</li>
      <li><strong>Jika Tidak Mungkin Diperbaiki:</strong> Apabila kerusakan permanen atau biaya tidak ekonomis, Wakasek Sarpras menindaklanjuti dengan prosedur Penghapusan Barang dengan Berita Acara dari data inventaris sekolah dan persetujuan Kepala Sekolah/Yayasan.</li>
    </ul>
  </li>
  <li><strong>Pelaporan Hasil Perbaikan:</strong> Setelah perbaikan selesai dan barang berfungsi normal, pelaksana/Wakasek Sarpras melaporkan hasil perbaikan ke dalam Portal Sarpras (tindakan perbaikan, tanggal selesai, dan biaya bila ada).</li>
  <li><strong>Pembaruan Status &amp; Sinkronisasi Data Inventaris:</strong> Wakasek Sarpras mengubah status perbaikan menjadi <strong>Selesai</strong>. Secara otomatis, kondisi barang pada data inventaris kembali menjadi <strong>Baik</strong> dan siap digunakan.</li>
</ol>

<h4>V. Ringkasan Alur Kerja di Portal Sarpras</h4>
<table border="1" cellpadding="6" cellspacing="0" style="width:100%; border-collapse:collapse; font-size:0.9em;">
  <thead>
    <tr style="background:#f1f5f9;">
      <th style="width:6%; text-align:center;">No</th>
      <th style="width:18%;">Tahapan Kegiatan</th>
      <th style="width:20%;">Pelaksana</th>
      <th style="width:32%;">Aksi di Portal / Status</th>
      <th style="width:24%;">Output</th>
    </tr>
  </thead>
  <tbody>
    <tr><td style="text-align:center;">1</td><td>Pelaporan Kerusakan</td><td>Penanggung Jawab</td><td>Login portal &rarr; pilih barang rusak &rarr; ajukan perbaikan</td><td>Laporan masuk di portal</td></tr>
    <tr><td style="text-align:center;">2</td><td>Verifikasi Status</td><td>Wakasek Sarpras</td><td>Cek status &amp; verifikasi kondisi fisik barang</td><td>Keputusan: Diperbaiki / Dihapus</td></tr>
    <tr><td style="text-align:center;">3a</td><td>Proses Perbaikan</td><td>Teknisi / Vendor &amp; Sarpras</td><td>Perbaikan dilaksanakan</td><td>Barang berfungsi kembali</td></tr>
    <tr><td style="text-align:center;">3b</td><td>Penghapusan Barang</td><td>Wakasek Sarpras &amp; Kepsek</td><td>Jika tidak mungkin diperbaiki &rarr; proses penghapusan</td><td>Barang dihapus dari inventaris &amp; Berita Acara</td></tr>
    <tr><td style="text-align:center;">4</td><td>Laporan Hasil</td><td>Wakasek Sarpras</td><td>Input hasil perbaikan &amp; ubah status menjadi Selesai</td><td>Data inventaris kembali Baik</td></tr>
  </tbody>
</table>
HTML;
        $st = $pdo->prepare("INSERT INTO sp_sop_dokumen (kode, judul, tahun, instansi, unit_kerja, nomor_dokumen, tanggal_terbit, status_revisi, disusun_oleh, disetujui_oleh, konten_html) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
        $st->execute([
            'perbaikan',
            'STANDAR OPERASIONAL PROSEDUR (SOP) PERBAIKAN BARANG MELALUI PORTAL SARANA DAN PRASARANA',
            '2026',
            'SMA Wachid Hasyim 1 Surabaya',
            'Wakil Kepala Sekolah Bidang Sarana & Prasarana (Sarpras)',
            '067 / I.04.1 / SMA.WH1 / SK / I / 2026',
            '03 Januari 2026',
            '-',
            'Wakasek Sarana dan Prasarana',
            'Kepala SMA Wachid Hasyim 1 Surabaya',
            $htmlPerbaikan
        ]);
    }
}

function sp_pg_next_kode_registrasi($pdo, string $tahun = ''): string {
    if ($tahun === '' || strlen($tahun) !== 4) $tahun = date('Y');
    $prefix = "FPB/SARPRAS/{$tahun}/";
    $st = $pdo->prepare("SELECT kode_registrasi FROM sp_pengadaan WHERE kode_registrasi LIKE ? ORDER BY id DESC LIMIT 100");
    $st->execute([$prefix . '%']);
    $max = 0;
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $kode) {
        if (preg_match('/(\d+)$/', (string) $kode, $m)) {
            $max = max($max, (int) $m[1]);
        }
    }
    return $prefix . sprintf('%03d', $max + 1);
}

function sp_pg_sign_token(int $pengadaanId, string $docType, string $signerRole, int $ttlSec = 604800): string {
    $exp = time() + $ttlSec;
    $payload = "{$pengadaanId}|{$docType}|{$signerRole}|{$exp}";
    $sig = hash_hmac('sha256', $payload, app_secret('sarpras_pengadaan_sign'));
    return rtrim(strtr(base64_encode($payload . '|' . $sig), '+/', '-_'), '=');
}

function sp_pg_verify_sign_token(string $token): ?array {
    $raw = base64_decode(strtr(trim($token), '-_', '+/'), true);
    if (!$raw) return null;
    $parts = explode('|', $raw);
    if (count($parts) !== 5) return null;
    [$idStr, $docType, $role, $expStr, $sig] = $parts;
    $id = (int) $idStr;
    $exp = (int) $expStr;
    if ($id <= 0 || $exp < time()) return null;
    if (!in_array($docType, ['fpb', 'survei', 'spk', 'bast'], true)) return null;
    if (!in_array($role, ['pengusul', 'waka', 'kepsek'], true)) return null;
    $expected = hash_hmac('sha256', "{$idStr}|{$docType}|{$role}|{$expStr}", app_secret('sarpras_pengadaan_sign'));
    if (!hash_equals($expected, $sig)) return null;
    return ['pengadaan_id' => $id, 'doc_type' => $docType, 'signer_role' => $role, 'exp' => $exp];
}

function sp_pg_save_signature_png(string $dataUri, int $pengadaanId, string $docType, string $signerRole): ?string {
    $raw = trim($dataUri);
    if (!preg_match('/^data:image\/png;base64,(.+)$/is', $raw, $m)) {
        return null;
    }
    $bin = base64_decode(str_replace(' ', '+', $m[1]), true);
    if ($bin === false || strlen($bin) < 100 || strlen($bin) > 2 * 1024 * 1024) {
        return null;
    }
    if (substr($bin, 0, 8) !== "\x89PNG\r\n\x1a\n") {
        return null;
    }
    $root = realpath(__DIR__ . '/../../..') ?: dirname(__DIR__, 3);
    $dir = $root . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'sarpras' . DIRECTORY_SEPARATOR . 'signatures';
    if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) {
        return null;
    }
    $name = "sig_{$pengadaanId}_{$docType}_{$signerRole}_" . date('YmdHis') . '_' . bin2hex(random_bytes(3)) . '.png';
    $full = $dir . DIRECTORY_SEPARATOR . $name;
    if (@file_put_contents($full, $bin) === false) {
        return null;
    }
    @chmod($full, 0644);
    return 'uploads/sarpras/signatures/' . $name;
}

function sp_pg_upload_stage_files(int $pengadaanId, string $stage, string $fieldName, ?int $userId = null): array {
    if (!isset($_FILES[$fieldName])) return [];
    $f = $_FILES[$fieldName];
    $allowed = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf'];
    $saved = [];

    $names = is_array($f['name']) ? $f['name'] : [$f['name']];
    $tmps = is_array($f['tmp_name']) ? $f['tmp_name'] : [$f['tmp_name']];
    $errs = is_array($f['error']) ? $f['error'] : [$f['error']];
    $sizes = is_array($f['size']) ? $f['size'] : [$f['size']];

    $pdo = db();
    $ins = $pdo->prepare("INSERT INTO sp_pengadaan_files (pengadaan_id, stage, file_path, original_name, mime_type, uploaded_by) VALUES (?,?,?,?,?,?)");

    for ($i = 0; $i < count($names); $i++) {
        if (($errs[$i] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) continue;
        $one = [
            'name' => $names[$i],
            'tmp_name' => $tmps[$i],
            'error' => $errs[$i],
            'size' => $sizes[$i],
        ];
        $res = handle_upload($one, 'sarpras/pengadaan/', $allowed);
        if (!$res['success']) continue;
        $ext = strtolower($res['ext'] ?? '');
        if (in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) && @filesize($res['full_path']) > 600 * 1024) {
            compress_image($res['full_path'], $res['full_path'], 600);
        }
        $mime = function_exists('mime_content_type') ? (@mime_content_type($res['full_path']) ?: '') : '';
        $ins->execute([$pengadaanId, $stage, $res['path'], substr(basename((string) $one['name']), 0, 250), substr($mime, 0, 95), $userId]);
        $saved[] = [
            'id' => (int) $pdo->lastInsertId(),
            'stage' => $stage,
            'file_path' => $res['path'],
            'original_name' => basename((string) $one['name']),
            'mime_type' => $mime,
        ];
    }
    return $saved;
}

function sp_pg_next_kode_inventaris($pdo, int $kategoriId, string $tahun): string {
    $st = $pdo->prepare("SELECT kode FROM kategori_sarpras WHERE id = ? LIMIT 1");
    $st->execute([$kategoriId]);
    $katKode = trim((string) $st->fetchColumn()) ?: 'INV';

    $s = $pdo->prepare("SELECT last_seq FROM sequence_tracker WHERE kategori_kode = ? AND tahun = ? FOR UPDATE");
    $s->execute([$katKode, $tahun]);
    $seq = $s->fetch(PDO::FETCH_ASSOC);
    $next = $seq ? ((int) $seq['last_seq'] + 1) : 1;

    try {
        $checkMax = $pdo->prepare("SELECT MAX(CAST(SUBSTRING_INDEX(kode_inventaris, '-', -1) AS UNSIGNED)) FROM sarpras WHERE kode_inventaris LIKE ?");
        $checkMax->execute([$katKode . '-' . $tahun . '-%']);
        $maxInSarpras = (int) $checkMax->fetchColumn();
        if ($maxInSarpras >= $next) $next = $maxInSarpras + 1;
    } catch (Exception $e) {}

    if ($seq) {
        $pdo->prepare("UPDATE sequence_tracker SET last_seq = ? WHERE kategori_kode = ? AND tahun = ?")->execute([$next, $katKode, $tahun]);
    } else {
        $pdo->prepare("INSERT INTO sequence_tracker (kategori_kode, tahun, last_seq) VALUES (?,?,?)")->execute([$katKode, $tahun, $next]);
    }

    return $katKode . '-' . $tahun . '-' . sprintf('%03d', $next);
}

/**
 * Automatically import BAST items into `sarpras` table when Kepala Sekolah signs BAST.
 * Idempotent: skips items already synced (`synced_sarpras_id > 0` or `bast_synced_sarpras = 1`).
 */
function sp_pg_sync_bast_to_sarpras(int $pengadaanId, ?int $actorUserId = null): array {
    $pdo = db();
    // Ensure auxiliary DDL runs BEFORE beginTransaction() (MySQL implicit commit on CREATE TABLE)
    if (function_exists('sp_ensure_riwayat_masuk_table')) {
        sp_ensure_riwayat_masuk_table();
    }
    $startedTx = false;
    try {
        if (!$pdo->inTransaction()) {
            $pdo->beginTransaction();
            $startedTx = true;
        }

        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? FOR UPDATE");
        $st->execute([$pengadaanId]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) {
            if ($startedTx) $pdo->rollBack();
            return ['synced' => 0, 'message' => 'Data pengadaan tidak ditemukan.'];
        }
        if ((int) $pg['bast_synced_sarpras'] === 1) {
            if ($startedTx) $pdo->commit();
            return ['synced' => 0, 'already' => true, 'message' => 'Barang sudah masuk ke data Sarpras sebelumnya.'];
        }
        if (empty($pg['has_bast']) || empty($pg['bast_ttd_kepsek'])) {
            if ($startedTx) $pdo->rollBack();
            return ['synced' => 0, 'message' => 'BAST belum ditandatangani Kepala Sekolah.'];
        }

        $stItems = $pdo->prepare("SELECT * FROM sp_pengadaan_items WHERE pengadaan_id = ? ORDER BY urutan ASC, id ASC");
        $stItems->execute([$pengadaanId]);
        $items = $stItems->fetchAll(PDO::FETCH_ASSOC);

        // Fetch uploaded barang photos to attach to created sarpras items
        $stFiles = $pdo->prepare("SELECT file_path FROM sp_pengadaan_files WHERE pengadaan_id = ? AND stage = 'bast_foto' ORDER BY id ASC");
        $stFiles->execute([$pengadaanId]);
        $fotoPaths = [];
        foreach ($stFiles->fetchAll(PDO::FETCH_COLUMN) as $fp) {
            $ext = strtolower(pathinfo((string) $fp, PATHINFO_EXTENSION));
            if (in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
                $fotoPaths[] = (string) $fp;
            }
        }

        // Resolve default category IDs
        $allKat = $pdo->query("SELECT id, LOWER(nama) AS nama, LOWER(kode) AS kode FROM kategori_sarpras ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $defaultKatId = !empty($allKat) ? (int) $allKat[0]['id'] : 1;
        $bukuKatId = $defaultKatId;
        $angkutKatId = $defaultKatId;
        $lainKatId = $defaultKatId;
        foreach ($allKat as $k) {
            if (strpos($k['nama'], 'buku') !== false || strpos($k['nama'], 'pustaka') !== false || $k['kode'] === 'bks') {
                $bukuKatId = (int) $k['id'];
            }
            if (strpos($k['nama'], 'kendaraan') !== false || strpos($k['nama'], 'angkut') !== false || $k['kode'] === 'kdr') {
                $angkutKatId = (int) $k['id'];
            }
            if (strpos($k['nama'], 'lain') !== false || $k['kode'] === 'lln') {
                $lainKatId = (int) $k['id'];
            }
        }

        $tglPerolehan = (!empty($pg['bast_tanggal']) && $pg['bast_tanggal'] !== '0000-00-00')
            ? $pg['bast_tanggal']
            : date('Y-m-d');
        $tahunStr = substr($tglPerolehan, 0, 4);
        if (!is_numeric($tahunStr) || strlen($tahunStr) !== 4) $tahunStr = date('Y');

        $insSarpras = $pdo->prepare("
            INSERT INTO sarpras (
                ruang_id, kategori_id, nama, kode_inventaris, merk, spesifikasi,
                jumlah, kondisi_baik, kondisi_rusak_ringan, kondisi_rusak_berat,
                tanggal_perolehan, harga_perolehan, asal_perolehan, masa_manfaat_tahun,
                keterangan, judul_buku, pengarang, penerbit, grup_pintasan,
                no_polisi, no_bpkb, alamat, kepemilikan
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ");
        $insFoto = $pdo->prepare("INSERT INTO sarpras_foto (sarpras_id, foto_path, urutan) VALUES (?,?,?)");
        $updItem = $pdo->prepare("UPDATE sp_pengadaan_items SET synced_sarpras_id = ? WHERE id = ?");

        $syncedCount = 0;
        $createdItems = [];

        foreach ($items as $it) {
            if (!empty($it['synced_sarpras_id'])) continue;

            $grup = trim((string) ($it['target_grup'] ?? ''));
            if (!in_array($grup, ['', 'ahp-bhp', 'angkutan', 'buku'], true)) {
                $grup = '';
            }
            $katId = (int) ($it['kategori_id'] ?? 0);
            if ($katId <= 0) {
                if ($grup === 'buku') $katId = $bukuKatId;
                elseif ($grup === 'angkutan') $katId = $angkutKatId;
                else $katId = $lainKatId ?: $defaultKatId;
            }
            $ruangId = !empty($it['ruang_id']) ? (int) $it['ruang_id'] : (!empty($pg['ruang_id']) ? (int) $pg['ruang_id'] : null);
            $jumlah = max(1, (int) round((float) ($it['bast_jumlah'] !== null ? $it['bast_jumlah'] : $it['jumlah'])));
            $hargaSat = (float) ($it['bast_harga_satuan'] !== null ? $it['bast_harga_satuan'] : $it['estimasi_harga']);
            $kondisiStr = strtolower(trim((string) ($it['bast_kondisi'] ?? 'Baik / Lengkap')));
            $baik = $jumlah; $rr = 0; $rb = 0;
            if (strpos($kondisiStr, 'berat') !== false) {
                $baik = 0; $rb = $jumlah;
            } elseif (strpos($kondisiStr, 'ringan') !== false || strpos($kondisiStr, 'kurang') !== false) {
                $baik = 0; $rr = $jumlah;
            }

            $kodeInv = sp_pg_next_kode_inventaris($pdo, $katId, $tahunStr);
            $ketParts = [
                "Otomatis dari Pengadaan {$pg['kode_registrasi']}",
                !empty($pg['bast_nomor']) ? "BAST No: {$pg['bast_nomor']}" : '',
                !empty($it['keterangan']) ? $it['keterangan'] : '',
            ];
            $keterangan = implode(' | ', array_filter($ketParts));
            $nama = trim((string) $it['nama_barang']);
            $judulBuku = ($grup === 'buku') ? (trim((string) ($it['judul_buku'] ?? '')) ?: $nama) : null;

            $insSarpras->execute([
                $ruangId,
                $katId,
                $nama,
                $kodeInv,
                trim((string) ($it['merk'] ?? '')),
                trim((string) ($it['spesifikasi'] ?? '')),
                $jumlah,
                $baik,
                $rr,
                $rb,
                $tglPerolehan,
                $hargaSat,
                $pg['sumber_dana'] ?: 'BOS',
                5,
                $keterangan,
                $judulBuku,
                $grup === 'buku' ? ($it['pengarang'] ?: null) : null,
                $grup === 'buku' ? ($it['penerbit'] ?: null) : null,
                $grup !== '' ? $grup : null,
                $grup === 'angkutan' ? ($it['no_polisi'] ?: '') : '',
                $grup === 'angkutan' ? ($it['no_bpkb'] ?: '') : '',
                '',
                '',
            ]);

            $sarprasId = (int) $pdo->lastInsertId();
            foreach ($fotoPaths as $idx => $fp) {
                $insFoto->execute([$sarprasId, $fp, $idx + 1]);
            }
            $updItem->execute([$sarprasId, (int) $it['id']]);

            if (function_exists('sp_log_barang_masuk')) {
                sp_log_barang_masuk([
                    'sarpras_id' => $sarprasId,
                    'kode_inventaris' => $kodeInv,
                    'nama_barang' => $nama,
                    'kategori_id' => $katId,
                    'grup_pintasan' => $grup !== '' ? $grup : null,
                    'ruang_id' => $ruangId,
                    'tanggal' => $tglPerolehan,
                    'jumlah' => $jumlah,
                    'harga_satuan' => $hargaSat,
                    'total_harga' => $hargaSat * $jumlah,
                    'asal_perolehan' => $pg['sumber_dana'] ?: 'BOS',
                    'merk' => trim((string) ($it['merk'] ?? '')),
                    'spesifikasi' => trim((string) ($it['spesifikasi'] ?? '')),
                    'keterangan' => $keterangan,
                    'jenis_transaksi' => 'pengadaan_bast',
                    'created_by' => $actorUserId,
                ]);
            }

            $syncedCount++;
            $createdItems[] = ['sarpras_id' => $sarprasId, 'kode_inventaris' => $kodeInv, 'nama' => $nama];
        }

        $pdo->prepare("UPDATE sp_pengadaan SET bast_synced_sarpras = 1, bast_synced_at = NOW(), status = 'selesai' WHERE id = ?")
            ->execute([$pengadaanId]);

        if ($startedTx) $pdo->commit();
        return [
            'synced' => $syncedCount,
            'items' => $createdItems,
            'message' => "{$syncedCount} item barang otomatis masuk ke Data Sarpras.",
        ];
    } catch (Exception $e) {
        if ($startedTx && $pdo->inTransaction()) $pdo->rollBack();
        error_log('sp_pg_sync_bast_to_sarpras error: ' . $e->getMessage());
        return ['synced' => 0, 'error' => true, 'message' => 'Gagal sinkron ke Sarpras: ' . $e->getMessage()];
    }
}
