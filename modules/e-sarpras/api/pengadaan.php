<?php
/**
 * E-Sarpras — API SOP & Pengadaan Barang
 * Endpoints: SOP (Pengadaan/Perbaikan editable), FPB, Dokumen Survei, SPK, BAST,
 * Tanda Tangan (in-app & QR HP), Multi-Upload, Laporan & Rekapitulasi Pengadaan.
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/pengadaan_helper.php';

$pdo = db();
sp_pg_ensure_schema($pdo);

$action = trim((string) ($_GET['action'] ?? ''));

$user = sp_auth();
$userId = (int) $user['user_id'];
$isAdmin = sp_pg_is_admin($user);
$isWaka = sp_pg_is_waka($user);
$isKepsek = sp_pg_is_kepsek($user);
$rbac = $user['rbac'] ?? null;
$pgScope = $rbac ? module_rbac_scope($rbac, 'pengadaan') : ($isAdmin || $isWaka || $isKepsek ? 'all' : 'self');
$canEditSop = $isAdmin || $isWaka || ($rbac && module_rbac_can_edit($rbac, 'sop')) || sp_has($user, 'sop_manage');
$canManageSpk = $isAdmin || $isWaka;

function sp_pg_can_access_record(array $pg, int $userId, bool $isAdmin, bool $isWaka, bool $isKepsek, string $scope): bool {
    if ($isAdmin || $isWaka || $isKepsek || $scope === 'all') return true;
    return (int) $pg['pengusul_user_id'] === $userId;
}

function sp_pg_hydrate(PDO $pdo, array $pg): array {
    $id = (int) $pg['id'];
    $pg['id'] = $id;
    $pg['total_estimasi'] = (float) $pg['total_estimasi'];
    $pg['bast_total_realisasi'] = (float) $pg['bast_total_realisasi'];
    $pg['skala_label'] = sp_pg_skala_label((string) $pg['skala']);
    $pg['status_label'] = sp_pg_status_label((string) $pg['status']);
    $pg['tanggal_permintaan_indo'] = sp_pg_format_indo_date($pg['tanggal_permintaan'] ?? null);
    $pg['tanggal_survei_indo'] = sp_pg_format_indo_date($pg['tanggal_survei'] ?? null);
    $pg['spk_tanggal_indo'] = sp_pg_format_indo_date($pg['spk_tanggal'] ?? null);
    $pg['bast_tanggal_indo'] = sp_pg_format_indo_date($pg['bast_tanggal'] ?? null);

    // Gating flags
    $isSmall = ($pg['skala'] === 'kecil');
    $fpbApproved = !empty($pg['fpb_ttd_kepsek']);
    $pg['can_survei'] = !$isSmall && $fpbApproved;
    $pg['can_spk'] = !$isSmall && !empty($pg['has_survei']);
    $pg['can_bast'] = $isSmall ? $fpbApproved : (!empty($pg['has_survei']) && !empty($pg['has_spk']));

    $stItems = $pdo->prepare("
        SELECT i.*, k.nama AS kategori_nama, r.nama AS ruang_nama
        FROM sp_pengadaan_items i
        LEFT JOIN kategori_sarpras k ON k.id = i.kategori_id
        LEFT JOIN ruang r ON r.id = i.ruang_id
        WHERE i.pengadaan_id = ?
        ORDER BY i.urutan ASC, i.id ASC
    ");
    $stItems->execute([$id]);
    $pg['items'] = $stItems->fetchAll(PDO::FETCH_ASSOC);

    $stFiles = $pdo->prepare("SELECT id, pengadaan_id, stage, file_path, original_name, mime_type, created_at FROM sp_pengadaan_files WHERE pengadaan_id = ? ORDER BY id ASC");
    $stFiles->execute([$id]);
    $files = ['survei' => [], 'bast_foto' => [], 'bast_bukti' => []];
    foreach ($stFiles->fetchAll(PDO::FETCH_ASSOC) as $f) {
        $files[$f['stage']][] = $f;
    }
    $pg['files'] = $files;

    return $pg;
}

switch ($action) {
    // =========================================================
    // META & HELPERS
    // =========================================================
    case 'meta':
        $me = sp_pg_get_user_meta($userId);
        $ruang = $pdo->query("SELECT r.id, r.nama, r.kode_ruang, b.nama AS bangunan_nama FROM ruang r LEFT JOIN bangunan b ON b.id = r.bangunan_id ORDER BY b.nama ASC, r.nama ASC")->fetchAll(PDO::FETCH_ASSOC);
        $kategori = $pdo->query("SELECT id, nama, kode, jenis FROM kategori_sarpras ORDER BY jenis ASC, nama ASC")->fetchAll(PDO::FETCH_ASSOC);
        $users = $pdo->query("SELECT id, username, nama_lengkap, tupoksi, jabatan, no_hp, role FROM users WHERE status = 1 ORDER BY nama_lengkap ASC")->fetchAll(PDO::FETCH_ASSOC);
        foreach ($users as &$uRow) {
            $jab = trim((string) ($uRow['jabatan'] ?? ''));
            $tup = trim((string) ($uRow['tupoksi'] ?? ''));
            $uRow['jabatan_display'] = ($jab !== '' && $tup !== '' && stripos($jab, $tup) === false && stripos($tup, $jab) === false)
                ? "{$tup} / {$jab}"
                : ($jab !== '' ? $jab : $tup);
        }
        unset($uRow);
        $asalDana = [];
        try {
            $asalDana = $pdo->query("SELECT nama FROM sarpras_referensi WHERE kategori = 'asal_dana' ORDER BY id ASC")->fetchAll(PDO::FETCH_COLUMN);
        } catch (Exception $e) {}
        if (empty($asalDana)) {
            $asalDana = ['Dana BOS', 'Komite', 'Dana Yayasan', 'APBD', 'Lainnya'];
        }
        json_response(200, true, 'OK', [
            'me' => $me,
            'is_admin' => $isAdmin,
            'is_waka' => $isWaka,
            'is_kepsek' => $isKepsek,
            'can_edit_sop' => $canEditSop,
            'can_manage_spk' => $canManageSpk,
            'scope' => $pgScope,
            'waka_nama' => sp_pg_waka_nama(),
            'kepsek_nama' => sp_pg_kepsek_nama(),
            'kota' => sp_pg_kota(),
            'ruang' => $ruang,
            'kategori' => $kategori,
            'asal_dana' => $asalDana,
            'users' => $users,
        ]);
        break;

    // =========================================================
    // SOP (EDITABLE)
    // =========================================================
    case 'sop_get':
        $kode = trim((string) ($_GET['kode'] ?? 'pengadaan'));
        if (!in_array($kode, ['pengadaan', 'perbaikan'], true)) {
            json_response(400, false, 'Kode SOP tidak valid.');
        }
        $st = $pdo->prepare("SELECT * FROM sp_sop_dokumen WHERE kode = ? LIMIT 1");
        $st->execute([$kode]);
        $sop = $st->fetch(PDO::FETCH_ASSOC);
        if (!$sop) json_response(404, false, 'SOP tidak ditemukan.');

        $stRev = $pdo->prepare("SELECT id, tahun, nomor_dokumen, status_revisi, catatan_revisi, saved_by_name, created_at FROM sp_sop_revisi WHERE sop_kode = ? ORDER BY id DESC LIMIT 20");
        $stRev->execute([$kode]);
        $sop['revisions'] = $stRev->fetchAll(PDO::FETCH_ASSOC);
        $sop['can_edit'] = $canEditSop;
        json_response(200, true, 'OK', $sop);
        break;

    case 'sop_save':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEditSop) json_response(403, false, 'Akses ditolak. Hanya Admin / Waka. Sarpras yang dapat mengubah SOP.');
        $d = get_input();
        $kode = trim((string) ($d['kode'] ?? ''));
        if (!in_array($kode, ['pengadaan', 'perbaikan'], true)) {
            json_response(400, false, 'Kode SOP tidak valid.');
        }
        $judul = trim((string) ($d['judul'] ?? ''));
        if ($judul === '') json_response(400, false, 'Judul SOP wajib diisi.');

        // Snapshot previous version before updating
        $stOld = $pdo->prepare("SELECT * FROM sp_sop_dokumen WHERE kode = ? LIMIT 1");
        $stOld->execute([$kode]);
        $old = $stOld->fetch(PDO::FETCH_ASSOC);
        if ($old) {
            $pdo->prepare("INSERT INTO sp_sop_revisi (sop_kode, tahun, nomor_dokumen, status_revisi, konten_html, catatan_revisi, saved_by, saved_by_name) VALUES (?,?,?,?,?,?,?,?)")
                ->execute([
                    $kode,
                    $old['tahun'],
                    $old['nomor_dokumen'],
                    $old['status_revisi'],
                    $old['konten_html'],
                    trim((string) ($d['catatan_revisi'] ?? 'Pembaruan SOP')),
                    $userId,
                    (string) ($user['nama_lengkap'] ?? ''),
                ]);
        }

        // Light HTML sanitization (keep safe formatting tags, strip scripts/events)
        $rawHtml = (string) ($d['konten_html'] ?? '');
        $cleanHtml = preg_replace('/<script\b[^>]*>.*?<\/script>/is', '', $rawHtml);
        $cleanHtml = preg_replace('/<style\b[^>]*>.*?<\/style>/is', '', $cleanHtml);
        $cleanHtml = preg_replace('/\son[a-z]+\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>]+)/i', '', $cleanHtml);
        $cleanHtml = preg_replace('/(href|src)\s*=\s*([\'"]?)\s*javascript:[^\'">\s]*/i', '$1=$2#', $cleanHtml);

        $stUpd = $pdo->prepare("
            UPDATE sp_sop_dokumen
            SET judul = ?, tahun = ?, instansi = ?, unit_kerja = ?, nomor_dokumen = ?,
                tanggal_terbit = ?, status_revisi = ?, disusun_oleh = ?, disetujui_oleh = ?,
                konten_html = ?, updated_by = ?
            WHERE kode = ?
        ");
        $stUpd->execute([
            $judul,
            trim((string) ($d['tahun'] ?? date('Y'))),
            trim((string) ($d['instansi'] ?? '')),
            trim((string) ($d['unit_kerja'] ?? '')),
            trim((string) ($d['nomor_dokumen'] ?? '')),
            trim((string) ($d['tanggal_terbit'] ?? '')),
            trim((string) ($d['status_revisi'] ?? '-')),
            trim((string) ($d['disusun_oleh'] ?? '')),
            trim((string) ($d['disetujui_oleh'] ?? '')),
            $cleanHtml,
            $userId,
            $kode,
        ]);
        json_response(200, true, 'Dokumen SOP berhasil diperbarui.');
        break;

    case 'sop_reset':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canEditSop) json_response(403, false, 'Akses ditolak. Hanya Admin / Waka. Sarpras yang dapat mereset SOP.');
        $d = get_input();
        $kode = trim((string) ($d['kode'] ?? ''));
        if (!in_array($kode, ['pengadaan', 'perbaikan'], true)) {
            json_response(400, false, 'Kode SOP tidak valid.');
        }
        $def = sp_pg_default_sop_data($kode);
        $stOld = $pdo->prepare("SELECT * FROM sp_sop_dokumen WHERE kode = ? LIMIT 1");
        $stOld->execute([$kode]);
        $old = $stOld->fetch(PDO::FETCH_ASSOC);
        if ($old) {
            $pdo->prepare("INSERT INTO sp_sop_revisi (sop_kode, tahun, nomor_dokumen, status_revisi, konten_html, catatan_revisi, saved_by, saved_by_name) VALUES (?,?,?,?,?,?,?,?)")
                ->execute([
                    $kode,
                    $old['tahun'],
                    $old['nomor_dokumen'],
                    $old['status_revisi'],
                    $old['konten_html'],
                    'Reset ke format resmi PDF',
                    $userId,
                    (string) ($user['nama_lengkap'] ?? ''),
                ]);
        }
        $pdo->prepare("
            UPDATE sp_sop_dokumen
            SET judul = ?, tahun = ?, instansi = ?, unit_kerja = ?, nomor_dokumen = ?,
                tanggal_terbit = ?, status_revisi = ?, disusun_oleh = ?, disetujui_oleh = ?,
                konten_html = ?, updated_by = ?
            WHERE kode = ?
        ")->execute([
            $def['judul'], $def['tahun'], $def['instansi'], $def['unit_kerja'],
            $def['nomor_dokumen'], $def['tanggal_terbit'], $def['status_revisi'],
            $def['disusun_oleh'], $def['disetujui_oleh'], $def['konten_html'],
            $userId, $kode,
        ]);
        json_response(200, true, 'Format SOP berhasil dikembalikan sesuai template resmi PDF.');
        break;

    // =========================================================
    // PENGADAAN LIST & DETAIL (WITH WORKFLOW GATING)
    // =========================================================
    case 'list':
        $stageFilter = trim((string) ($_GET['stage'] ?? ''));
        $skala = trim((string) ($_GET['skala'] ?? ''));
        $status = trim((string) ($_GET['status'] ?? ''));
        $dateFrom = trim((string) ($_GET['date_from'] ?? ''));
        $dateTo = trim((string) ($_GET['date_to'] ?? ''));
        $q = trim((string) ($_GET['q'] ?? ''));

        $where = ['1=1'];
        $params = [];
        if (!$isAdmin && !$isWaka && !$isKepsek && $pgScope === 'self') {
            $where[] = 'p.pengusul_user_id = ?';
            $params[] = $userId;
        }
        if ($skala !== '' && in_array($skala, ['kecil', 'menengah', 'besar'], true)) {
            $where[] = 'p.skala = ?';
            $params[] = $skala;
        }
        if ($status !== '') {
            $where[] = 'p.status = ?';
            $params[] = $status;
        }
        if ($dateFrom !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
            $where[] = 'p.tanggal_permintaan >= ?';
            $params[] = $dateFrom;
        }
        if ($dateTo !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
            $where[] = 'p.tanggal_permintaan <= ?';
            $params[] = $dateTo;
        }
        if ($q !== '') {
            $like = "%{$q}%";
            $where[] = '(p.kode_registrasi LIKE ? OR p.pengusul_nama LIKE ? OR p.lokasi_penempatan LIKE ? OR p.spk_judul LIKE ? OR p.bast_nomor LIKE ?)';
            array_push($params, $like, $like, $like, $like, $like);
        }

        // Strict stage gating filters for dropdown selectors / stage tabs
        if ($stageFilter === 'eligible_survei') {
            $where[] = "p.skala IN ('menengah','besar') AND p.fpb_ttd_kepsek IS NOT NULL AND p.fpb_ttd_kepsek <> ''";
        } elseif ($stageFilter === 'has_survei') {
            $where[] = 'p.has_survei = 1';
        } elseif ($stageFilter === 'eligible_spk') {
            $where[] = "p.skala IN ('menengah','besar') AND p.has_survei = 1";
        } elseif ($stageFilter === 'has_spk') {
            $where[] = 'p.has_spk = 1';
        } elseif ($stageFilter === 'eligible_bast') {
            $where[] = "((p.skala = 'kecil' AND p.fpb_ttd_kepsek IS NOT NULL AND p.fpb_ttd_kepsek <> '') OR (p.skala IN ('menengah','besar') AND p.has_survei = 1 AND p.has_spk = 1))";
        } elseif ($stageFilter === 'has_bast') {
            $where[] = 'p.has_bast = 1';
        }

        $st = $pdo->prepare("
            SELECT p.*,
                   (SELECT COUNT(*) FROM sp_pengadaan_items i WHERE i.pengadaan_id = p.id) AS total_item
            FROM sp_pengadaan p
            WHERE " . implode(' AND ', $where) . "
            ORDER BY p.id DESC
        ");
        $st->execute($params);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$r) {
            $r['id'] = (int) $r['id'];
            $r['total_estimasi'] = (float) $r['total_estimasi'];
            $r['bast_total_realisasi'] = (float) $r['bast_total_realisasi'];
            $r['total_item'] = (int) $r['total_item'];
            $r['skala_label'] = sp_pg_skala_label((string) $r['skala']);
            $r['status_label'] = sp_pg_status_label((string) $r['status']);
            $r['tanggal_permintaan_indo'] = sp_pg_format_indo_date($r['tanggal_permintaan'] ?? null);
            $r['tanggal_survei_indo'] = sp_pg_format_indo_date($r['tanggal_survei'] ?? null);
            $r['spk_tanggal_indo'] = sp_pg_format_indo_date($r['spk_tanggal'] ?? null);
            $r['bast_tanggal_indo'] = sp_pg_format_indo_date($r['bast_tanggal'] ?? null);
            $isSmall = ($r['skala'] === 'kecil');
            $fpbApproved = !empty($r['fpb_ttd_kepsek']);
            $r['can_survei'] = !$isSmall && $fpbApproved;
            $r['can_spk'] = !$isSmall && !empty($r['has_survei']);
            $r['can_bast'] = $isSmall ? $fpbApproved : (!empty($r['has_survei']) && !empty($r['has_spk']));
        }
        unset($r);
        json_response(200, true, 'OK', $rows);
        break;

    case 'get':
        $id = (int) ($_GET['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID tidak valid.');
        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) json_response(404, false, 'Data pengadaan tidak ditemukan.');
        if (!sp_pg_can_access_record($pg, $userId, $isAdmin, $isWaka, $isKepsek, $pgScope)) {
            json_response(403, false, 'Akses ditolak.');
        }
        json_response(200, true, 'OK', sp_pg_hydrate($pdo, $pg));
        break;

    // =========================================================
    // 1. FORMULIR PERMINTAAN BARANG (FPB)
    // =========================================================
    case 'save_fpb':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $d = get_input();
        $id = (int) ($d['id'] ?? 0);
        $headerLokasi = trim((string) ($d['lokasi_penempatan'] ?? ''));
        $headerRuangId = !empty($d['ruang_id']) ? (int) $d['ruang_id'] : null;
        $sumberDana = trim((string) ($d['sumber_dana'] ?? 'Dana BOS')) ?: 'Dana BOS';
        $noHpInput = trim((string) ($d['pengusul_no_hp'] ?? ''));
        $alamatInput = trim((string) ($d['pengusul_alamat'] ?? ''));
        $items = is_array($d['items'] ?? null) ? $d['items'] : [];

        if (empty($items)) json_response(400, false, 'Minimal harus ada 1 barang yang diminta.');

        $cleanItems = [];
        $totalEstimasi = 0.0;
        $uniqueLocations = [];
        $firstItemRuangId = null;

        foreach ($items as $idx => $it) {
            $nama = trim((string) ($it['nama_barang'] ?? ''));
            if ($nama === '') continue;
            $itemLoc = trim((string) ($it['lokasi_penempatan'] ?? ''));
            if ($itemLoc === '') $itemLoc = $headerLokasi;
            $itemRuangId = !empty($it['ruang_id']) ? (int) $it['ruang_id'] : $headerRuangId;
            if ($itemLoc !== '' && !in_array($itemLoc, $uniqueLocations, true)) {
                $uniqueLocations[] = $itemLoc;
            }
            if ($firstItemRuangId === null && $itemRuangId) {
                $firstItemRuangId = $itemRuangId;
            }

            $jml = max(0.01, (float) ($it['jumlah'] ?? 1));
            $sat = trim((string) ($it['satuan'] ?? 'Unit')) ?: 'Unit';
            $est = max(0, (float) str_replace(['Rp', '.', ' ', ','], ['', '', '', '.'], (string) ($it['estimasi_harga'] ?? 0)));
            $tot = round($jml * $est, 2);
            $totalEstimasi += $tot;
            $cleanItems[] = [
                'urutan' => $idx + 1,
                'nama_barang' => $nama,
                'spesifikasi' => trim((string) ($it['spesifikasi'] ?? '')),
                'jumlah' => $jml,
                'satuan' => $sat,
                'estimasi_harga' => $est,
                'total_estimasi' => $tot,
                'keterangan' => trim((string) ($it['keterangan'] ?? '')),
                'target_grup' => in_array($it['target_grup'] ?? '', ['', 'ahp-bhp', 'angkutan', 'buku'], true) ? $it['target_grup'] : '',
                'kategori_id' => !empty($it['kategori_id']) ? (int) $it['kategori_id'] : null,
                'ruang_id' => $itemRuangId,
                'lokasi_penempatan' => $itemLoc,
                'merk' => trim((string) ($it['merk'] ?? '')),
            ];
        }
        if (empty($cleanItems)) json_response(400, false, 'Nama barang wajib diisi minimal 1 barang.');

        $lokasi = !empty($uniqueLocations) ? implode(', ', $uniqueLocations) : $headerLokasi;
        $ruangId = $firstItemRuangId ?: $headerRuangId;
        if ($lokasi === '') json_response(400, false, 'Lokasi penempatan barang wajib diisi.');

        // Skala auto-calculated from total estimasi (user can't spoof smaller scale if > threshold)
        $skalaAuto = sp_pg_detect_skala($totalEstimasi);
        $skala = $skalaAuto;

        $me = sp_pg_get_user_meta($userId);
        $pdo->beginTransaction();
        try {
            if ($id > 0) {
                $chk = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? FOR UPDATE");
                $chk->execute([$id]);
                $old = $chk->fetch(PDO::FETCH_ASSOC);
                if (!$old) {
                    $pdo->rollBack();
                    json_response(404, false, 'Data permintaan tidak ditemukan.');
                }
                if (!$isAdmin && !$isWaka && (int) $old['pengusul_user_id'] !== $userId) {
                    $pdo->rollBack();
                    json_response(403, false, 'Anda hanya dapat mengubah permintaan milik sendiri.');
                }
                if (!empty($old['has_survei']) || !empty($old['has_spk']) || !empty($old['has_bast'])) {
                    $pdo->rollBack();
                    json_response(400, false, 'Permintaan tidak bisa diubah karena sudah masuk tahap berikutnya.');
                }
                $pdo->prepare("
                    UPDATE sp_pengadaan
                    SET pengusul_no_hp = ?, pengusul_alamat = ?, lokasi_penempatan = ?, ruang_id = ?,
                        skala = ?, total_estimasi = ?, sumber_dana = ?,
                        fpb_waka_nama = ?, fpb_kepsek_nama = ?
                    WHERE id = ?
                ")->execute([
                    $noHpInput !== '' ? $noHpInput : $old['pengusul_no_hp'],
                    $alamatInput,
                    $lokasi,
                    $ruangId,
                    $skala,
                    $totalEstimasi,
                    $sumberDana,
                    sp_pg_waka_nama(),
                    sp_pg_kepsek_nama(),
                    $id,
                ]);
                $pdo->prepare("DELETE FROM sp_pengadaan_items WHERE pengadaan_id = ?")->execute([$id]);
            } else {
                $kode = sp_pg_next_kode_registrasi($pdo, date('Y'));
                $pdo->prepare("
                    INSERT INTO sp_pengadaan (
                        kode_registrasi, tanggal_permintaan, pengusul_user_id, pengusul_nama,
                        pengusul_jabatan, pengusul_no_hp, pengusul_alamat, lokasi_penempatan,
                        ruang_id, skala, total_estimasi, sumber_dana, status, fpb_waka_nama, fpb_kepsek_nama
                    ) VALUES (?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
                ")->execute([
                    $kode,
                    $userId,
                    $me['nama_lengkap'] ?: $user['nama_lengkap'],
                    $me['jabatan'],
                    $noHpInput !== '' ? $noHpInput : $me['no_hp'],
                    $alamatInput,
                    $lokasi,
                    $ruangId,
                    $skala,
                    $totalEstimasi,
                    $sumberDana,
                    sp_pg_waka_nama(),
                    sp_pg_kepsek_nama(),
                ]);
                $id = (int) $pdo->lastInsertId();
            }

            $insItem = $pdo->prepare("
                INSERT INTO sp_pengadaan_items (
                    pengadaan_id, urutan, nama_barang, spesifikasi, jumlah, satuan,
                    estimasi_harga, total_estimasi, keterangan, target_grup, kategori_id, ruang_id, lokasi_penempatan, merk
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ");
            foreach ($cleanItems as $ci) {
                $insItem->execute([
                    $id, $ci['urutan'], $ci['nama_barang'], $ci['spesifikasi'], $ci['jumlah'], $ci['satuan'],
                    $ci['estimasi_harga'], $ci['total_estimasi'], $ci['keterangan'], $ci['target_grup'],
                    $ci['kategori_id'], $ci['ruang_id'], $ci['lokasi_penempatan'], $ci['merk'],
                ]);
            }

            $pdo->commit();
            $stFresh = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ?");
            $stFresh->execute([$id]);
            $fresh = sp_pg_hydrate($pdo, $stFresh->fetch(PDO::FETCH_ASSOC));
            json_response(200, true, 'Formulir Permintaan Barang berhasil disimpan.', $fresh);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menyimpan permintaan: ' . $e->getMessage());
        }
        break;

    case 'delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $d = get_input();
        $id = (int) ($d['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID tidak valid.');
        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) json_response(404, false, 'Data tidak ditemukan.');
        if (!$isAdmin && (int) $pg['pengusul_user_id'] !== $userId) {
            json_response(403, false, 'Akses ditolak.');
        }
        if ((int) $pg['bast_synced_sarpras'] === 1 && !$isAdmin) {
            json_response(400, false, 'Pengadaan yang sudah masuk data Sarpras tidak dapat dihapus.');
        }

        // Delete associated files safely
        $stF = $pdo->prepare("SELECT file_path FROM sp_pengadaan_files WHERE pengadaan_id = ?");
        $stF->execute([$id]);
        foreach ($stF->fetchAll(PDO::FETCH_COLUMN) as $fp) {
            safe_unlink_in_dir((string) $fp, 'uploads/sarpras/pengadaan');
        }
        foreach (['fpb','survei','spk','bast'] as $dt) {
            foreach (['pengusul','waka','kepsek'] as $sr) {
                $col = "{$dt}_ttd_{$sr}";
                if (!empty($pg[$col])) safe_unlink_in_dir((string) $pg[$col], 'uploads/sarpras/signatures');
            }
        }
        $pdo->prepare("DELETE FROM sp_pengadaan_files WHERE pengadaan_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM sp_pengadaan_items WHERE pengadaan_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM sp_pengadaan WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Data pengadaan berhasil dihapus.');
        break;

    // =========================================================
    // 2. DOKUMEN SURVEI HARGA (MENENGAH / BESAR)
    // =========================================================
    case 'save_survei':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $d = get_input();
        $id = (int) ($d['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'Pilih permintaan terlebih dahulu.');

        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) json_response(404, false, 'Permintaan tidak ditemukan.');
        if (!sp_pg_can_access_record($pg, $userId, $isAdmin, $isWaka, $isKepsek, $pgScope)) {
            json_response(403, false, 'Akses ditolak.');
        }
        if ($pg['skala'] === 'kecil') {
            json_response(400, false, 'Skala Kecil (≤ Rp 5 Jt) tidak memerlukan Dokumen Survei Harga. Silakan langsung ke BAST.');
        }
        if (empty($pg['fpb_ttd_kepsek'])) {
            json_response(400, false, 'Dokumen Survei belum bisa diisi karena Permintaan Barang belum ditandatangani Kepala Sekolah.');
        }

        $items = is_array($d['items'] ?? null) ? $d['items'] : [];
        if (is_string($d['items'] ?? null)) {
            $dec = json_decode($d['items'], true);
            if (is_array($dec)) $items = $dec;
        }

        $pdo->beginTransaction();
        try {
            $updItem = $pdo->prepare("
                UPDATE sp_pengadaan_items
                SET survei_harga_a = ?, survei_harga_b = ?, survei_harga_c = ?, survei_harga_pilih = ?
                WHERE id = ? AND pengadaan_id = ?
            ");
            foreach ($items as $it) {
                $itemId = (int) ($it['id'] ?? 0);
                if ($itemId <= 0) continue;
                $parse = fn($v) => ($v !== '' && $v !== null) ? max(0, (float) str_replace(['Rp', '.', ' ', ','], ['', '', '', '.'], (string) $v)) : null;
                $ha = $parse($it['survei_harga_a'] ?? null);
                $hb = $parse($it['survei_harga_b'] ?? null);
                $hc = $parse($it['survei_harga_c'] ?? null);
                $hp = $parse($it['survei_harga_pilih'] ?? null);
                if ($hp === null) {
                    $cands = array_filter([$ha, $hb, $hc], fn($x) => $x !== null && $x > 0);
                    $hp = !empty($cands) ? min($cands) : null;
                }
                $updItem->execute([$ha, $hb, $hc, $hp, $itemId, $id]);
            }

            $tglSurvei = !empty($pg['tanggal_survei']) ? $pg['tanggal_survei'] : date('Y-m-d');
            $pdo->prepare("
                UPDATE sp_pengadaan
                SET has_survei = 1, tanggal_survei = ?,
                    survei_vendor_a = ?, survei_vendor_b = ?, survei_vendor_c = ?,
                    survei_catatan = ?
                WHERE id = ?
            ")->execute([
                $tglSurvei,
                trim((string) ($d['survei_vendor_a'] ?? '')),
                trim((string) ($d['survei_vendor_b'] ?? '')),
                trim((string) ($d['survei_vendor_c'] ?? '')),
                trim((string) ($d['survei_catatan'] ?? '')),
                $id,
            ]);

            $pg['has_survei'] = 1;
            $newStatus = sp_pg_compute_status($pg);
            $pdo->prepare("UPDATE sp_pengadaan SET status = ? WHERE id = ?")->execute([$newStatus, $id]);
            $pdo->commit();

            // Multi-file upload (if multipart)
            $uploaded = sp_pg_upload_stage_files($id, 'survei', 'files', $userId);

            $stFresh = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ?");
            $stFresh->execute([$id]);
            $fresh = sp_pg_hydrate($pdo, $stFresh->fetch(PDO::FETCH_ASSOC));
            $fresh['uploaded_count'] = count($uploaded);
            json_response(200, true, 'Dokumen Survei Harga berhasil disimpan.', $fresh);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menyimpan survei: ' . $e->getMessage());
        }
        break;

    // =========================================================
    // 3. SURAT PERINTAH KERJA (SPK) (WAKA SARPRAS / MENENGAH & BESAR)
    // =========================================================
    case 'save_spk':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        if (!$canManageSpk) json_response(403, false, 'Hanya Waka. Sarpras atau Admin yang dapat membuat/mengubah SPK.');
        $d = get_input();
        $id = (int) ($d['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'Pilih permintaan terlebih dahulu.');

        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) json_response(404, false, 'Permintaan tidak ditemukan.');
        if ($pg['skala'] === 'kecil') {
            json_response(400, false, 'Skala Kecil (≤ Rp 5 Jt) tidak memerlukan SPK.');
        }
        if (empty($pg['has_survei'])) {
            json_response(400, false, 'SPK belum bisa diisi karena Dokumen Survei Harga belum ada.');
        }

        $judul = trim((string) ($d['spk_judul'] ?? ''));
        $nomor = trim((string) ($d['spk_nomor'] ?? ''));
        $tglSpk = trim((string) ($d['spk_tanggal'] ?? date('Y-m-d')));
        $pelNama = trim((string) ($d['spk_pelaksana_nama'] ?? ''));
        if ($judul === '' || $nomor === '' || $pelNama === '') {
            json_response(400, false, 'Judul SPK, Nomor SPK, dan Nama Pelaksana wajib diisi.');
        }

        $pdo->prepare("
            UPDATE sp_pengadaan
            SET has_spk = 1, spk_nomor = ?, spk_judul = ?, spk_tanggal = ?, spk_unit = ?,
                spk_pelaksana_user_id = ?, spk_pelaksana_nama = ?, spk_pelaksana_jabatan = ?,
                spk_pelaksana_alamat = ?, spk_pelaksana_no_hp = ?,
                spk_batas_mulai = ?, spk_batas_selesai = ?, spk_rincian_pembiayaan = ?
            WHERE id = ?
        ")->execute([
            $nomor,
            $judul,
            preg_match('/^\d{4}-\d{2}-\d{2}$/', $tglSpk) ? $tglSpk : date('Y-m-d'),
            trim((string) ($d['spk_unit'] ?? $pg['lokasi_penempatan'])),
            !empty($d['spk_pelaksana_user_id']) ? (int) $d['spk_pelaksana_user_id'] : null,
            $pelNama,
            trim((string) ($d['spk_pelaksana_jabatan'] ?? '')),
            trim((string) ($d['spk_pelaksana_alamat'] ?? '')),
            trim((string) ($d['spk_pelaksana_no_hp'] ?? '')),
            !empty($d['spk_batas_mulai']) ? $d['spk_batas_mulai'] : null,
            !empty($d['spk_batas_selesai']) ? $d['spk_batas_selesai'] : null,
            trim((string) ($d['spk_rincian_pembiayaan'] ?? '')),
            $id,
        ]);

        $pg['has_spk'] = 1;
        $newStatus = sp_pg_compute_status($pg);
        $pdo->prepare("UPDATE sp_pengadaan SET status = ? WHERE id = ?")->execute([$newStatus, $id]);

        $stFresh = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ?");
        $stFresh->execute([$id]);
        json_response(200, true, 'Surat Perintah Kerja (SPK) berhasil disimpan.', sp_pg_hydrate($pdo, $stFresh->fetch(PDO::FETCH_ASSOC)));
        break;

    // =========================================================
    // 4. BAST (BERITA ACARA SERAH TERIMA)
    // =========================================================
    case 'save_bast':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $d = get_input();
        $id = (int) ($d['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'Pilih permintaan terlebih dahulu.');

        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) json_response(404, false, 'Permintaan tidak ditemukan.');
        if (!sp_pg_can_access_record($pg, $userId, $isAdmin, $isWaka, $isKepsek, $pgScope)) {
            json_response(403, false, 'Akses ditolak.');
        }

        // Strict gating enforcement
        if ($pg['skala'] === 'kecil') {
            if (empty($pg['fpb_ttd_kepsek'])) {
                json_response(400, false, 'Permintaan skala kecil belum ditandatangani Kepala Sekolah.');
            }
        } else {
            if (empty($pg['has_survei']) || empty($pg['has_spk'])) {
                json_response(400, false, 'BAST skala menengah/besar hanya bisa dibuat setelah Dokumen Survei dan SPK selesai.');
            }
        }

        $nomor = trim((string) ($d['bast_nomor'] ?? ''));
        $judul = trim((string) ($d['bast_judul'] ?? $pg['spk_judul']));
        $tglBast = trim((string) ($d['bast_tanggal'] ?? date('Y-m-d')));
        $pelNama = trim((string) ($d['bast_pelaksana_nama'] ?? ''));
        if ($nomor === '' || $pelNama === '') {
            json_response(400, false, 'Nomor BAST dan Nama Pelaksana wajib diisi.');
        }

        $items = is_array($d['items'] ?? null) ? $d['items'] : [];
        if (is_string($d['items'] ?? null)) {
            $dec = json_decode($d['items'], true);
            if (is_array($dec)) $items = $dec;
        }

        $pdo->beginTransaction();
        try {
            $updItem = $pdo->prepare("
                UPDATE sp_pengadaan_items
                SET bast_jumlah = ?, bast_satuan = ?, bast_harga_satuan = ?, bast_total = ?, bast_kondisi = ?,
                    target_grup = ?, kategori_id = ?, ruang_id = ?, merk = ?,
                    judul_buku = ?, pengarang = ?, penerbit = ?, no_polisi = ?, no_bpkb = ?
                WHERE id = ? AND pengadaan_id = ?
            ");
            $totalRealisasi = 0.0;
            foreach ($items as $it) {
                $itemId = (int) ($it['id'] ?? 0);
                if ($itemId <= 0) continue;
                $jml = max(0.01, (float) ($it['bast_jumlah'] ?? $it['jumlah'] ?? 1));
                $sat = trim((string) ($it['bast_satuan'] ?? 'Unit')) ?: 'Unit';
                $hrg = max(0, (float) str_replace(['Rp', '.', ' ', ','], ['', '', '', '.'], (string) ($it['bast_harga_satuan'] ?? 0)));
                $tot = round($jml * $hrg, 2);
                $totalRealisasi += $tot;
                $kond = trim((string) ($it['bast_kondisi'] ?? 'Baik / Lengkap')) ?: 'Baik / Lengkap';
                $grup = in_array($it['target_grup'] ?? '', ['', 'ahp-bhp', 'angkutan', 'buku'], true) ? $it['target_grup'] : '';
                $updItem->execute([
                    $jml,
                    $sat,
                    $hrg,
                    $tot,
                    $kond,
                    $grup,
                    !empty($it['kategori_id']) ? (int) $it['kategori_id'] : null,
                    !empty($it['ruang_id']) ? (int) $it['ruang_id'] : ($pg['ruang_id'] ? (int) $pg['ruang_id'] : null),
                    trim((string) ($it['merk'] ?? '')),
                    trim((string) ($it['judul_buku'] ?? '')) ?: null,
                    trim((string) ($it['pengarang'] ?? '')) ?: null,
                    trim((string) ($it['penerbit'] ?? '')) ?: null,
                    trim((string) ($it['no_polisi'] ?? '')) ?: null,
                    trim((string) ($it['no_bpkb'] ?? '')) ?: null,
                    $itemId,
                    $id,
                ]);
            }

            $pdo->prepare("
                UPDATE sp_pengadaan
                SET has_bast = 1, bast_nomor = ?, bast_judul = ?, bast_tanggal = ?,
                    bast_pelaksana_user_id = ?, bast_pelaksana_nama = ?, bast_pelaksana_jabatan = ?,
                    bast_pelaksana_alamat = ?, bast_pelaksana_no_hp = ?,
                    bast_penerima_nama = ?, bast_penerima_jabatan = 'Waka. Sarana dan Prasarana',
                    bast_total_realisasi = ?
                WHERE id = ?
            ")->execute([
                $nomor,
                $judul,
                preg_match('/^\d{4}-\d{2}-\d{2}$/', $tglBast) ? $tglBast : date('Y-m-d'),
                !empty($d['bast_pelaksana_user_id']) ? (int) $d['bast_pelaksana_user_id'] : null,
                $pelNama,
                trim((string) ($d['bast_pelaksana_jabatan'] ?? '')),
                trim((string) ($d['bast_pelaksana_alamat'] ?? '')),
                trim((string) ($d['bast_pelaksana_no_hp'] ?? '')),
                sp_pg_waka_nama(),
                $totalRealisasi,
                $id,
            ]);

            $pg['has_bast'] = 1;
            $newStatus = sp_pg_compute_status($pg);
            $pdo->prepare("UPDATE sp_pengadaan SET status = ? WHERE id = ?")->execute([$newStatus, $id]);
            $pdo->commit();

            sp_pg_upload_stage_files($id, 'bast_foto', 'foto_barang', $userId);
            sp_pg_upload_stage_files($id, 'bast_bukti', 'bukti_bayar', $userId);

            // If Kepala Sekolah had already signed BAST earlier, ensure synced
            $syncRes = null;
            if (!empty($pg['bast_ttd_kepsek']) && empty($pg['bast_synced_sarpras'])) {
                $syncRes = sp_pg_sync_bast_to_sarpras($id, $userId);
            }

            $stFresh = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ?");
            $stFresh->execute([$id]);
            $fresh = sp_pg_hydrate($pdo, $stFresh->fetch(PDO::FETCH_ASSOC));
            $fresh['sync_result'] = $syncRes;
            json_response(200, true, 'BAST berhasil disimpan.' . ($syncRes && !empty($syncRes['synced']) ? ' ' . $syncRes['message'] : ''), $fresh);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menyimpan BAST: ' . $e->getMessage());
        }
        break;

    case 'upload_files':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $id = (int) ($_POST['id'] ?? 0);
        $stage = trim((string) ($_POST['stage'] ?? ''));
        if ($id <= 0 || !in_array($stage, ['survei', 'bast_foto', 'bast_bukti'], true)) {
            json_response(400, false, 'Parameter upload tidak valid.');
        }
        $saved = sp_pg_upload_stage_files($id, $stage, 'files', $userId);
        if (empty($saved)) json_response(400, false, 'Tidak ada file valid yang terunggah (gunakan JPG/PNG/WEBP/PDF).');
        json_response(200, true, count($saved) . ' file berhasil diunggah.', $saved);
        break;

    case 'delete_file':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $d = get_input();
        $fileId = (int) ($d['file_id'] ?? 0);
        if ($fileId <= 0) json_response(400, false, 'ID file tidak valid.');
        $st = $pdo->prepare("SELECT * FROM sp_pengadaan_files WHERE id = ? LIMIT 1");
        $st->execute([$fileId]);
        $f = $st->fetch(PDO::FETCH_ASSOC);
        if (!$f) json_response(404, false, 'File tidak ditemukan.');
        safe_unlink_in_dir((string) $f['file_path'], 'uploads/sarpras/pengadaan');
        $pdo->prepare("DELETE FROM sp_pengadaan_files WHERE id = ?")->execute([$fileId]);
        json_response(200, true, 'File berhasil dihapus.');
        break;

    // =========================================================
    // 5. TANDA TANGAN (CANVAS IN-APP & GENERATE QR LINK HP)
    // =========================================================
    case 'sign_url':
        $id = (int) ($_GET['id'] ?? 0);
        $docType = trim((string) ($_GET['doc_type'] ?? ''));
        $signerRole = trim((string) ($_GET['signer_role'] ?? ''));
        if ($id <= 0 || !in_array($docType, ['fpb', 'survei', 'spk', 'bast'], true) || !in_array($signerRole, ['pengusul', 'waka', 'kepsek'], true)) {
            json_response(400, false, 'Parameter tanda tangan tidak valid.');
        }
        $tok = sp_pg_sign_token($id, $docType, $signerRole);
        $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
        $url = "{$scheme}://{$host}" . BASE_URL . "modules/e-sarpras/sign_pengadaan.php?token=" . urlencode($tok);
        $qrUrl = "{$scheme}://{$host}" . BASE_URL . "modules/e-xam-card/api/qr.php?size=6&data=" . urlencode($url);
        json_response(200, true, 'OK', ['url' => $url, 'qr_url' => $qrUrl, 'token' => $tok]);
        break;

    case 'save_signature':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $d = get_input();
        $id = (int) ($d['id'] ?? 0);
        $docType = trim((string) ($d['doc_type'] ?? ''));
        $signerRole = trim((string) ($d['signer_role'] ?? ''));
        $sigData = (string) ($d['signature_data'] ?? '');

        if ($id <= 0 || !in_array($docType, ['fpb', 'survei', 'spk', 'bast'], true) || !in_array($signerRole, ['pengusul', 'waka', 'kepsek'], true)) {
            json_response(400, false, 'Parameter tanda tangan tidak valid.');
        }

        $st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $pg = $st->fetch(PDO::FETCH_ASSOC);
        if (!$pg) json_response(404, false, 'Data pengadaan tidak ditemukan.');

        // Check signer permission
        $canSign = $isAdmin
            || ($signerRole === 'waka' && $isWaka)
            || ($signerRole === 'kepsek' && $isKepsek)
            || ($signerRole === 'pengusul' && ((int) $pg['pengusul_user_id'] === $userId || $isWaka));
        if (!$canSign) {
            json_response(403, false, 'Anda tidak berwenang menandatangani sebagai ' . strtoupper($signerRole) . '.');
        }

        $path = sp_pg_save_signature_png($sigData, $id, $docType, $signerRole);
        if (!$path) json_response(400, false, 'Gambar tanda tangan tidak valid atau kosong.');

        $col = "{$docType}_ttd_{$signerRole}";
        $colAt = "{$docType}_ttd_{$signerRole}_at";
        if (!empty($pg[$col])) {
            safe_unlink_in_dir((string) $pg[$col], 'uploads/sarpras/signatures');
        }
        $pdo->prepare("UPDATE sp_pengadaan SET `{$col}` = ?, `{$colAt}` = NOW() WHERE id = ?")->execute([$path, $id]);

        // Refresh record and update status + trigger auto-import if Kepala Sekolah signed BAST
        $stFresh = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ?");
        $stFresh->execute([$id]);
        $pgFresh = $stFresh->fetch(PDO::FETCH_ASSOC);

        $syncRes = null;
        if ($docType === 'bast' && $signerRole === 'kepsek') {
            $syncRes = sp_pg_sync_bast_to_sarpras($id, $userId);
            $stFresh->execute([$id]);
            $pgFresh = $stFresh->fetch(PDO::FETCH_ASSOC);
        } else {
            $newStatus = sp_pg_compute_status($pgFresh);
            if ($newStatus !== $pgFresh['status']) {
                $pdo->prepare("UPDATE sp_pengadaan SET status = ? WHERE id = ?")->execute([$newStatus, $id]);
                $pgFresh['status'] = $newStatus;
            }
        }

        $msg = 'Tanda tangan berhasil disimpan.';
        if ($syncRes && !empty($syncRes['synced'])) {
            $msg .= ' ' . $syncRes['message'];
        }
        $out = sp_pg_hydrate($pdo, $pgFresh);
        $out['sync_result'] = $syncRes;
        json_response(200, true, $msg, $out);
        break;

    // =========================================================
    // 6. LAPORAN & REKAPITULASI PENGADAAN
    // =========================================================
    case 'rekap':
    case 'export_rekap':
        $dateFrom = trim((string) ($_GET['date_from'] ?? ''));
        $dateTo = trim((string) ($_GET['date_to'] ?? ''));
        $skala = trim((string) ($_GET['skala'] ?? ''));
        $status = trim((string) ($_GET['status'] ?? ''));

        $where = ['1=1'];
        $params = [];
        if (!$isAdmin && !$isWaka && !$isKepsek && $pgScope === 'self') {
            $where[] = 'p.pengusul_user_id = ?';
            $params[] = $userId;
        }
        if ($dateFrom !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
            $where[] = 'p.tanggal_permintaan >= ?';
            $params[] = $dateFrom;
        }
        if ($dateTo !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
            $where[] = 'p.tanggal_permintaan <= ?';
            $params[] = $dateTo;
        }
        if (in_array($skala, ['kecil', 'menengah', 'besar'], true)) {
            $where[] = 'p.skala = ?';
            $params[] = $skala;
        }
        if ($status !== '') {
            $where[] = 'p.status = ?';
            $params[] = $status;
        }

        $st = $pdo->prepare("
            SELECT p.*,
                   (SELECT COUNT(*) FROM sp_pengadaan_items i WHERE i.pengadaan_id = p.id) AS total_item,
                   (SELECT SUM(COALESCE(i.survei_harga_pilih, i.estimasi_harga) * i.jumlah) FROM sp_pengadaan_items i WHERE i.pengadaan_id = p.id) AS total_survei
            FROM sp_pengadaan p
            WHERE " . implode(' AND ', $where) . "
            ORDER BY p.tanggal_permintaan DESC, p.id DESC
        ");
        $st->execute($params);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);

        $summary = [
            'total_pengadaan' => count($rows),
            'total_selesai' => 0,
            'total_proses' => 0,
            'total_estimasi' => 0.0,
            'total_realisasi' => 0.0,
            'by_skala' => ['kecil' => 0, 'menengah' => 0, 'besar' => 0],
        ];
        foreach ($rows as &$r) {
            $r['total_estimasi'] = (float) $r['total_estimasi'];
            $r['total_survei'] = (float) ($r['total_survei'] ?? 0);
            $r['bast_total_realisasi'] = (float) $r['bast_total_realisasi'];
            $r['status_label'] = sp_pg_status_label((string) $r['status']);
            $r['skala_label'] = sp_pg_skala_label((string) $r['skala']);
            $summary['total_estimasi'] += $r['total_estimasi'];
            $summary['total_realisasi'] += $r['bast_total_realisasi'];
            if (isset($summary['by_skala'][$r['skala']])) $summary['by_skala'][$r['skala']]++;
            if ($r['status'] === 'selesai') $summary['total_selesai']++;
            else $summary['total_proses']++;
        }
        unset($r);

        if ($action === 'export_rekap') {
            $filename = 'Rekap_Pengadaan_Sarpras_' . date('Ymd') . '.xls';
            header('Content-Type: application/vnd.ms-excel; charset=UTF-8');
            header('Content-Disposition: attachment; filename="' . $filename . '"');
            echo "\xEF\xBB\xBF<html><head><meta charset='UTF-8'><style>body{font-family:Arial,sans-serif;font-size:10pt;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid #000;padding:5px;}th{background:#1e3a8a;color:#fff;}</style></head><body>";
            echo "<h3>REKAPITULASI PENGADAAN BARANG SARANA & PRASARANA</h3>";
            echo "<p>" . htmlspecialchars(get_setting('nama_sekolah', 'Sekolah')) . "</p>";
            echo "<table><thead><tr><th>No</th><th>No. Registrasi</th><th>Tanggal</th><th>Pengusul</th><th>Lokasi</th><th>Skala</th><th>Item</th><th>Total Estimasi</th><th>Total Survei</th><th>Total Realisasi (BAST)</th><th>Status</th><th>No. SPK</th><th>No. BAST</th></tr></thead><tbody>";
            foreach ($rows as $i => $r) {
                echo "<tr><td>" . ($i + 1) . "</td><td>" . htmlspecialchars($r['kode_registrasi']) . "</td><td>" . htmlspecialchars($r['tanggal_permintaan']) . "</td><td>" . htmlspecialchars($r['pengusul_nama']) . "</td><td>" . htmlspecialchars($r['lokasi_penempatan']) . "</td><td>" . htmlspecialchars(ucfirst($r['skala'])) . "</td><td>" . (int) $r['total_item'] . "</td><td>" . (float) $r['total_estimasi'] . "</td><td>" . (float) $r['total_survei'] . "</td><td>" . (float) $r['bast_total_realisasi'] . "</td><td>" . htmlspecialchars($r['status_label']) . "</td><td>" . htmlspecialchars($r['spk_nomor'] ?? '-') . "</td><td>" . htmlspecialchars($r['bast_nomor'] ?? '-') . "</td></tr>";
            }
            echo "</tbody></table></body></html>";
            exit;
        }

        json_response(200, true, 'OK', ['summary' => $summary, 'rows' => $rows]);
        break;

    default:
        json_response(400, false, 'Action tidak valid.');
}
