<?php
/**
 * E-Sarpras Inventaris Item API
 */
require_once __DIR__ . '/../../../api/config.php';

require_once __DIR__ . '/auth_helper.php';

$action = $_GET['action'] ?? '';
switch ($action) {
    case 'list': listSarpras(); break;
    case 'get': getSarpras(); break;
    case 'create': createSarpras(); break;
    case 'update': updateSarpras(); break;
    case 'delete': deleteSarpras(); break;
    case 'upload-foto': uploadFoto(); break;
    case 'delete-foto': deleteFoto(); break;
    case 'barcode-data': barcodeData(); break;
    case 'search': searchSarpras(); break;
    case 'copy_to_ruang': copyToRuang(); break;
    case 'distribusi-ahp': distribusiAhp(); break;
    case 'import_koleksi_buku': importKoleksiBuku(); break;
    case 'import_buku': importBuku(); break;
    case 'template_buku': templateBuku(); break;
    case 'update-grup': updateSarprasGrup(); break;
    default: json_response(400, false, 'Invalid action');
}

function templateBuku() {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename=Template_Import_Buku.csv');
    $output = fopen('php://output', 'w');
    fputcsv($output, ['Judul Buku', 'Pengarang', 'Penerbit', 'Tahun Perolehan', 'Klasifikasi Buku', 'Jumlah', 'Sumber Dana', 'Harga']);
    fputcsv($output, ['Laskar Pelangi', 'Andrea Hirata', 'Bentang Pustaka', '2019', 'Fiksi', '10', 'BOS', '75000']);
    fclose($output);
    exit;
}

function isPlaceholderKode($kode) {
    $norm = strtolower(trim((string)$kode));
    return $norm === '' || in_array($norm, ['otomatis', 'pilih katalog dlu', 'pilih katalog dulu', '-'], true);
}

function fixPlaceholderKodeInventaris() {
    try {
        $sqlCond = "(kode_inventaris IS NULL OR TRIM(kode_inventaris) = '' OR LOWER(TRIM(kode_inventaris)) IN ('otomatis', 'pilih katalog dlu', 'pilih katalog dulu', '-'))";
        $cnt = (int)db()->query("SELECT COUNT(*) FROM sarpras WHERE is_hapus = 0 AND $sqlCond")->fetchColumn();
        if ($cnt <= 0) return;

        $rows = db()->query("
            SELECT id, nama, kategori_id, tanggal_perolehan, created_at
            FROM sarpras
            WHERE is_hapus = 0 AND $sqlCond
            ORDER BY (ruang_id IS NULL) DESC, id ASC
        ")->fetchAll(PDO::FETCH_ASSOC);

        if (empty($rows)) return;

        $groups = [];
        foreach ($rows as $row) {
            $normNama = strtolower(trim((string)$row['nama']));
            $katId = (int)$row['kategori_id'];
            $key = $normNama . '|' . $katId;
            if (!isset($groups[$key])) {
                $groups[$key] = [
                    'nama' => trim((string)$row['nama']),
                    'kategori_id' => $katId,
                    'ids' => [],
                    'tahun' => '',
                ];
            }
            $groups[$key]['ids'][] = (int)$row['id'];
            if ($groups[$key]['tahun'] === '') {
                $tgl = trim((string)($row['tanggal_perolehan'] ?? ''));
                if ($tgl !== '' && $tgl !== '0000-00-00') {
                    $yr = substr($tgl, 0, 4);
                    if (is_numeric($yr) && (int)$yr >= 1900 && (int)$yr <= 2100) {
                        $groups[$key]['tahun'] = $yr;
                    }
                }
                if ($groups[$key]['tahun'] === '' && !empty($row['created_at'])) {
                    $yr = substr((string)$row['created_at'], 0, 4);
                    if (is_numeric($yr) && (int)$yr >= 1900 && (int)$yr <= 2100) {
                        $groups[$key]['tahun'] = $yr;
                    }
                }
            }
        }

        $findValidStmt = db()->prepare("
            SELECT kode_inventaris FROM sarpras
            WHERE LOWER(TRIM(nama)) = LOWER(TRIM(?))
              AND kategori_id = ?
              AND is_hapus = 0
              AND NOT $sqlCond
            ORDER BY (ruang_id IS NULL) DESC, id ASC
            LIMIT 1
        ");

        foreach ($groups as $grp) {
            $targetKode = '';
            if ($grp['nama'] !== '') {
                $findValidStmt->execute([$grp['nama'], $grp['kategori_id']]);
                $existingKode = $findValidStmt->fetchColumn();
                if ($existingKode && !isPlaceholderKode($existingKode)) {
                    $targetKode = trim((string)$existingKode);
                }
            }
            if ($targetKode === '') {
                $yr = $grp['tahun'] !== '' ? $grp['tahun'] : date('Y');
                $targetKode = getNextKodeInventaris($grp['kategori_id'], $yr);
            }

            $placeholders = implode(',', array_fill(0, count($grp['ids']), '?'));
            $updS = db()->prepare("UPDATE sarpras SET kode_inventaris = ? WHERE id IN ($placeholders)");
            $updS->execute(array_merge([$targetKode], $grp['ids']));

            try {
                $updR = db()->prepare("
                    UPDATE sarpras_riwayat_masuk
                    SET kode_inventaris = ?
                    WHERE sarpras_id IN ($placeholders) AND $sqlCond
                ");
                $updR->execute(array_merge([$targetKode], $grp['ids']));
            } catch (Exception $e) {}
        }
    } catch (Exception $e) {
        // Silently continue so listing never breaks
    }
}

function consolidateDuplicateSarpras($grup = null) {
    try {
        $whereGrup = $grup ? "AND s1.grup_pintasan = " . db()->quote($grup) : "";
        
        $sql = "
            SELECT LOWER(TRIM(s1.nama)) as norm_name, s1.kategori_id, COALESCE(s1.grup_pintasan, '') as grup_norm, COUNT(*) as cnt, MIN(s1.id) as primary_id
            FROM sarpras s1
            WHERE s1.ruang_id IS NULL AND s1.is_hapus = 0 $whereGrup
            GROUP BY LOWER(TRIM(s1.nama)), s1.kategori_id, COALESCE(s1.grup_pintasan, '')
            HAVING cnt > 1
        ";
        $dupGroups = db()->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        
        foreach ($dupGroups as $grp) {
            $normName = $grp['norm_name'];
            $katId = (int)$grp['kategori_id'];
            $grupNorm = (string)$grp['grup_norm'];
            
            $stmt = db()->prepare("SELECT * FROM sarpras WHERE LOWER(TRIM(nama)) = ? AND kategori_id = ? AND COALESCE(grup_pintasan, '') = ? AND ruang_id IS NULL AND is_hapus = 0 ORDER BY id ASC");
            $stmt->execute([$normName, $katId, $grupNorm]);
            $items = $stmt->fetchAll(PDO::FETCH_ASSOC);
            if (count($items) <= 1) continue;
            
            // Prefer a primary row that already has a valid (non-placeholder) kode_inventaris
            $primary = $items[0];
            foreach ($items as $cand) {
                if (!isPlaceholderKode($cand['kode_inventaris'] ?? '')) {
                    $primary = $cand;
                    break;
                }
            }
            $primaryCode = $primary['kode_inventaris'];
            
            $totJml = 0;
            $totBaik = 0;
            $totRR = 0;
            $totRB = 0;
            $secondaryIds = [];
            $secondaryCodes = [];
            
            foreach ($items as $it) {
                $totJml += max(0, (int)$it['jumlah']);
                $totBaik += max(0, (int)$it['kondisi_baik']);
                $totRR += max(0, (int)$it['kondisi_rusak_ringan']);
                $totRB += max(0, (int)$it['kondisi_rusak_berat']);
                if ($it['id'] != $primary['id']) {
                    $secondaryIds[] = (int)$it['id'];
                    if (!isPlaceholderKode($it['kode_inventaris'] ?? '') && $it['kode_inventaris'] !== $primaryCode) {
                        $secondaryCodes[] = $it['kode_inventaris'];
                    }
                }
            }
            
            $updPrimary = db()->prepare("UPDATE sarpras SET jumlah = ?, kondisi_baik = ?, kondisi_rusak_ringan = ?, kondisi_rusak_berat = ? WHERE id = ?");
            $updPrimary->execute([$totJml, $totBaik, $totRR, $totRB, $primary['id']]);
            
            if (!empty($secondaryCodes) && !isPlaceholderKode($primaryCode)) {
                $codePlaceholders = implode(',', array_fill(0, count($secondaryCodes), '?'));
                $updRooms = db()->prepare("UPDATE sarpras SET kode_inventaris = ? WHERE kode_inventaris IN ($codePlaceholders) AND ruang_id IS NOT NULL");
                $updRooms->execute(array_merge([$primaryCode], $secondaryCodes));
            }
            
            if (!empty($secondaryIds)) {
                $idPlaceholders = implode(',', array_fill(0, count($secondaryIds), '?'));
                $delSecondary = db()->prepare("UPDATE sarpras SET is_hapus = 1 WHERE id IN ($idPlaceholders)");
                $delSecondary->execute($secondaryIds);
            }
        }
    } catch (Exception $e) {
        // Silently continue if error in consolidation
    }
}

function syncWarehouseRecords($grup) {
    if (!$grup) return;
    $stmt = db()->prepare("
        INSERT INTO sarpras (
            ruang_id, kategori_id, nama, kode_inventaris, merk, spesifikasi, jumlah,
            kondisi_baik, kondisi_rusak_ringan, kondisi_rusak_berat, tanggal_perolehan,
            harga_perolehan, asal_perolehan, masa_manfaat_tahun, keterangan, judul_buku,
            pengarang, penerbit, grup_pintasan, no_polisi, no_bpkb, alamat, kepemilikan, jenis_sarana
        )
        SELECT
            NULL, src.kategori_id, src.nama, src.kode_inventaris, src.merk, src.spesifikasi, 0,
            0, 0, 0, src.tanggal_perolehan, src.harga_perolehan, src.asal_perolehan,
            src.masa_manfaat_tahun, src.keterangan, src.judul_buku, src.pengarang,
            src.penerbit, src.grup_pintasan, src.no_polisi, src.no_bpkb, src.alamat,
            src.kepemilikan, src.jenis_sarana
        FROM sarpras src
        INNER JOIN (
            SELECT MIN(id) AS id, kode_inventaris
            FROM sarpras
            WHERE is_hapus = 0 AND grup_pintasan = ? AND ruang_id IS NOT NULL
              AND kode_inventaris IS NOT NULL
              AND LOWER(TRIM(kode_inventaris)) NOT IN ('', 'otomatis', 'pilih katalog dlu', 'pilih katalog dulu', '-')
            GROUP BY kode_inventaris
        ) sample ON sample.id = src.id
        LEFT JOIN sarpras warehouse
            ON warehouse.kode_inventaris = src.kode_inventaris
            AND warehouse.grup_pintasan = ?
            AND warehouse.is_hapus = 0
            AND warehouse.ruang_id IS NULL
        WHERE warehouse.id IS NULL
    ");
    $stmt->execute([$grup, $grup]);
}

function listSarpras() {
    $user = sp_auth();
    $ruangId = (int)($_GET['ruang_id'] ?? 0);
    $kategoriId = (int)($_GET['kategori_id'] ?? 0);
    $search = trim((string)($_GET['search'] ?? ''));
    $kondisi = $_GET['kondisi'] ?? '';
    $page = max(1,(int)($_GET['page'] ?? 1));
    $perPage = min(5000,max(1,(int)($_GET['per_page'] ?? 20)));
    $grup = $_GET['grup'] ?? '';
    $excludeGrup = $_GET['exclude_grup'] ?? '';

    $isWarehouseView = ((isset($_GET['ruang_id']) && (int)$_GET['ruang_id'] === 0) || ($grup && $ruangId === 0));
    if ($isWarehouseView) {
        // Fix legacy misclassified non-vehicle items (e.g., Perlengkapan Kelas) accidentally tagged as 'angkutan'
        if ($grup === 'angkutan') {
            try {
                db()->exec("
                    UPDATE sarpras s
                    JOIN kategori_sarpras k ON s.kategori_id = k.id
                    SET s.grup_pintasan = 'ahp-bhp'
                    WHERE s.grup_pintasan = 'angkutan'
                      AND s.is_hapus = 0
                      AND (s.no_polisi IS NULL OR TRIM(s.no_polisi) = '')
                      AND (s.no_bpkb IS NULL OR TRIM(s.no_bpkb) = '')
                      AND (s.jenis_sarana IS NULL OR TRIM(s.jenis_sarana) = '')
                      AND LOWER(k.nama) NOT LIKE '%kendaraan%'
                      AND LOWER(k.nama) NOT LIKE '%angkut%'
                ");
            } catch (Exception $e) {}
        }
        if ($grup === 'ahp-bhp') {
            try {
                db()->exec("
                    UPDATE sarpras s
                    LEFT JOIN kategori_sarpras k ON s.kategori_id = k.id
                    SET s.grup_pintasan = 'ahp-bhp'
                    WHERE s.ruang_id IS NULL
                      AND s.is_hapus = 0
                      AND (s.grup_pintasan IS NULL OR TRIM(s.grup_pintasan) = '')
                      AND (s.judul_buku IS NULL OR TRIM(s.judul_buku) = '')
                      AND (s.no_polisi IS NULL OR TRIM(s.no_polisi) = '')
                      AND (s.no_bpkb IS NULL OR TRIM(s.no_bpkb) = '')
                      AND LOWER(COALESCE(k.nama, '')) NOT LIKE '%buku%'
                      AND LOWER(COALESCE(k.nama, '')) NOT LIKE '%pustaka%'
                      AND LOWER(COALESCE(k.nama, '')) NOT LIKE '%kendaraan%'
                      AND LOWER(COALESCE(k.nama, '')) NOT LIKE '%angkut%'
                ");
            } catch (Exception $e) {}
        }
        fixPlaceholderKodeInventaris();
        consolidateDuplicateSarpras($grup ?: null);
        if ($grup) {
            syncWarehouseRecords($grup);
        }
    }
    
    $where = "WHERE s.is_hapus = 0";
    
    // Enforcement for PJ: always allow NULL (warehouse) when viewing warehouse / Alat / Angkutan / Buku
    $allowNull = $isWarehouseView;
    $where .= sp_scope_where($user, 's', 'ruang_id', $allowNull);

    $params = [];
    if ($ruangId > 0) { 
        $where .= " AND s.ruang_id=?"; 
        $params[] = $ruangId; 
    } elseif ($isWarehouseView) {
        $where .= " AND s.ruang_id IS NULL";
    }

    if ($grup) { $where .= " AND s.grup_pintasan=?"; $params[] = $grup; }
    if ($excludeGrup) { $where .= " AND (s.grup_pintasan IS NULL OR s.grup_pintasan != ?)"; $params[] = $excludeGrup; }
    
    $katIds = $_GET['kategori_ids'] ?? '';
    if ($kategoriId > 0) { $where .= " AND s.kategori_id=?"; $params[] = $kategoriId; }
    elseif ($katIds) {
        $ids = array_filter(array_map('intval', explode(',', $katIds)));
        if ($ids) {
            $in = str_repeat('?,', count($ids) - 1) . '?';
            $where .= " AND s.kategori_id IN ($in)";
            $params = array_merge($params, $ids);
        }
    }
    if ($search !== '') {
        $where .= " AND (s.nama LIKE ? OR s.kode_inventaris LIKE ? OR s.merk LIKE ? OR s.spesifikasi LIKE ? OR s.judul_buku LIKE ? OR s.pengarang LIKE ? OR s.penerbit LIKE ? OR s.no_polisi LIKE ? OR k.nama LIKE ?)";
        $like = "%$search%";
        array_push($params, $like, $like, $like, $like, $like, $like, $like, $like, $like);
    }
    if ($kondisi === 'baik') { $where .= " AND s.kondisi_baik > 0"; }
    elseif ($kondisi === 'rusak_ringan') { $where .= " AND s.kondisi_rusak_ringan > 0"; }
    elseif ($kondisi === 'rusak_berat') { $where .= " AND s.kondisi_rusak_berat > 0"; }
    
    $countStmt = db()->prepare("SELECT COUNT(*) as total FROM sarpras s LEFT JOIN kategori_sarpras k ON s.kategori_id=k.id $where");
    $countStmt->execute($params);
    $total = $countStmt->fetch()['total'];
    
    $offset = ($page - 1) * $perPage;
    
    // Custom query for warehouse view to include Terpakai/Sisa calculations (sorted A-Z by nama)
    if ($isWarehouseView) {
        $stmt = db()->prepare("SELECT s.*, COALESCE(k.nama, 'Lainnya') as kategori_nama, COALESCE(k.kode, '-') as kategori_kode, 
            (SELECT COALESCE(SUM(jumlah), 0) FROM sarpras WHERE kode_inventaris = s.kode_inventaris AND ruang_id IS NOT NULL AND is_hapus=0 AND LOWER(TRIM(s.kode_inventaris)) NOT IN ('', 'otomatis', 'pilih katalog dlu', 'pilih katalog dulu', '-')) as terpakai_batch,
            (s.jumlah + (SELECT COALESCE(SUM(jumlah), 0) FROM sarpras WHERE kode_inventaris = s.kode_inventaris AND ruang_id IS NOT NULL AND is_hapus=0 AND LOWER(TRIM(s.kode_inventaris)) NOT IN ('', 'otomatis', 'pilih katalog dlu', 'pilih katalog dulu', '-'))) as total_batch,
            (SELECT COUNT(*) FROM sarpras_foto WHERE sarpras_id=s.id) as jumlah_foto,
            (SELECT foto_path FROM sarpras_foto WHERE sarpras_id=s.id ORDER BY urutan ASC, id ASC LIMIT 1) as foto_utama
            FROM sarpras s 
            LEFT JOIN kategori_sarpras k ON s.kategori_id=k.id 
            $where
            ORDER BY s.nama ASC, COALESCE(k.kode, '') ASC LIMIT $perPage OFFSET $offset");
    } else {
        $stmt = db()->prepare("SELECT s.*, COALESCE(k.nama, 'Lainnya') as kategori_nama, COALESCE(k.kode, '-') as kategori_kode, COALESCE(k.nama, 'Lainnya') as jenis_kategori, r.nama as ruang_nama, r.kode_ruang, b.nama as bangunan_nama, t.nama as tanah_nama,
            (SELECT COUNT(*) FROM sarpras_foto WHERE sarpras_id=s.id) as jumlah_foto,
            (SELECT foto_path FROM sarpras_foto WHERE sarpras_id=s.id ORDER BY urutan ASC, id ASC LIMIT 1) as foto_utama
            FROM sarpras s 
            LEFT JOIN kategori_sarpras k ON s.kategori_id=k.id 
            LEFT JOIN ruang r ON s.ruang_id=r.id 
            LEFT JOIN bangunan b ON r.bangunan_id=b.id 
            LEFT JOIN tanah t ON b.tanah_id=t.id 
            $where ORDER BY s.nama ASC, COALESCE(k.kode, '') ASC LIMIT $perPage OFFSET $offset");
    }
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    // Attach batch/receipt count & years per warehouse item (separate PHP query to avoid collation issues)
    if ($isWarehouseView && !empty($rows)) {
        sp_ensure_riwayat_masuk_table();
        try {
            $rowIds = array_values(array_unique(array_filter(array_map(fn($r) => (int)($r['id'] ?? 0), $rows))));
            $rowKodes = array_values(array_unique(array_filter(array_map(function($r) {
                $k = trim((string)($r['kode_inventaris'] ?? ''));
                return isPlaceholderKode($k) ? '' : $k;
            }, $rows))));

            $byId = [];
            $byKode = [];
            $conds = [];
            $rmParams = [];
            if (!empty($rowIds)) {
                $phIds = implode(',', array_fill(0, count($rowIds), '?'));
                $conds[] = "sarpras_id IN ($phIds)";
                $rmParams = array_merge($rmParams, $rowIds);
            }
            if (!empty($rowKodes)) {
                $phKodes = implode(',', array_fill(0, count($rowKodes), '?'));
                $conds[] = "kode_inventaris IN ($phKodes)";
                $rmParams = array_merge($rmParams, $rowKodes);
            }

            if (!empty($conds)) {
                $rmStmt = db()->prepare("SELECT id, sarpras_id, kode_inventaris, tanggal FROM sarpras_riwayat_masuk WHERE " . implode(' OR ', $conds));
                $rmStmt->execute($rmParams);
                $seenByRow = [];
                foreach ($rmStmt->fetchAll(PDO::FETCH_ASSOC) as $rm) {
                    $rmId = (int)$rm['id'];
                    $sid = (int)($rm['sarpras_id'] ?? 0);
                    $kd = trim((string)($rm['kode_inventaris'] ?? ''));
                    $yr = '';
                    if (!empty($rm['tanggal']) && $rm['tanggal'] !== '0000-00-00') {
                        $y = substr((string)$rm['tanggal'], 0, 4);
                        if (is_numeric($y) && (int)$y >= 1900) $yr = $y;
                    }
                    if ($sid > 0) $byId[$sid][$rmId] = $yr;
                    if ($kd !== '') $byKode[$kd][$rmId] = $yr;
                }
                foreach ($rows as &$r) {
                    $sid = (int)($r['id'] ?? 0);
                    $kd = trim((string)($r['kode_inventaris'] ?? ''));
                    $merged = [];
                    if (isset($byId[$sid])) $merged += $byId[$sid];
                    if ($kd !== '' && !isPlaceholderKode($kd) && isset($byKode[$kd])) $merged += $byKode[$kd];
                    $r['jumlah_penerimaan'] = count($merged);
                    $yrs = array_values(array_unique(array_filter(array_values($merged))));
                    sort($yrs);
                    $r['tahun_penerimaan'] = $yrs;
                }
                unset($r);
            }
        } catch (Exception $e) {}
    }
    
    json_response(200, true, 'OK', [
        'data' => $rows,
        'total' => (int)$total,
        'page' => $page,
        'per_page' => $perPage,
        'total_pages' => ceil($total / $perPage)
    ]);
}

function searchSarpras() {
    $user = sp_auth();
    $q = $_GET['q'] ?? '';
    if (strlen($q) < 2) json_response(200, true, 'OK', []);
    
    $where = "WHERE (s.nama LIKE ? OR s.kode_inventaris LIKE ?) AND s.is_hapus=0" . sp_scope_where($user, 's', 'ruang_id');
    $stmt = db()->prepare("SELECT s.id, s.nama, s.kode_inventaris, s.jumlah, r.nama as ruang_nama FROM sarpras s LEFT JOIN ruang r ON s.ruang_id=r.id $where LIMIT 20");
    $stmt->execute(["%$q%", "%$q%"]);
    json_response(200, true, 'OK', $stmt->fetchAll());
}

function getSarpras() {
    $user = sp_auth();
    fixPlaceholderKodeInventaris();
    $id = (int)($_GET['id'] ?? 0);
    if ($id <= 0) json_response(400, false, 'ID tidak valid');
    
    $stmt = db()->prepare("SELECT s.*, k.nama as kategori_nama, k.kode as kategori_kode, r.nama as ruang_nama, r.kode_ruang, b.nama as bangunan_nama, b.id as bangunan_id, t.nama as tanah_nama, t.id as tanah_id
        FROM sarpras s JOIN kategori_sarpras k ON s.kategori_id=k.id LEFT JOIN ruang r ON s.ruang_id=r.id LEFT JOIN bangunan b ON r.bangunan_id=b.id LEFT JOIN tanah t ON b.tanah_id=t.id WHERE s.id=?");
    $stmt->execute([$id]);
    $data = $stmt->fetch();
    if (!$data) json_response(404, false, 'Tidak ditemukan');

    // Scoping check for PJ
    if (!sp_can_access_ruang($user, $data['ruang_id'])) {
        json_response(403, false, 'Anda tidak memiliki akses ke aset di ruangan ini');
    }
    
    // Photos
    $f = db()->prepare("SELECT * FROM sarpras_foto WHERE sarpras_id=? ORDER BY urutan"); $f->execute([$id]);
    $data['fotos'] = $f->fetchAll();

    // Distribution across rooms (for same valid kode_inventaris)
    if (!isPlaceholderKode($data['kode_inventaris'] ?? '')) {
        $distStmt = db()->prepare("
            SELECT s.id, s.ruang_id, s.jumlah, s.kondisi_baik, s.kondisi_rusak_ringan, s.kondisi_rusak_berat,
                   r.nama as ruang_nama, r.kode_ruang, b.nama as bangunan_nama
            FROM sarpras s
            JOIN ruang r ON s.ruang_id = r.id
            LEFT JOIN bangunan b ON r.bangunan_id = b.id
            WHERE s.kode_inventaris = ? AND s.ruang_id IS NOT NULL AND s.is_hapus = 0
            ORDER BY r.nama ASC
        ");
        $distStmt->execute([$data['kode_inventaris']]);
        $data['distribusi'] = $distStmt->fetchAll(PDO::FETCH_ASSOC);

        $whStmt = db()->prepare("SELECT COALESCE(SUM(jumlah), 0) FROM sarpras WHERE kode_inventaris = ? AND ruang_id IS NULL AND is_hapus = 0");
        $whStmt->execute([$data['kode_inventaris']]);
        $data['sisa_gudang'] = (int)$whStmt->fetchColumn();
    } else {
        $data['distribusi'] = [];
        $data['sisa_gudang'] = empty($data['ruang_id']) ? (int)$data['jumlah'] : 0;
    }
    $data['total_terdistribusi'] = array_sum(array_map(fn($x) => (int)$x['jumlah'], $data['distribusi']));
    
    // Periodik history
    $p = db()->prepare("SELECT p.*, u.nama_lengkap as updated_by_name FROM sarpras_periodik p JOIN users u ON p.updated_by=u.id WHERE p.sarpras_id=? ORDER BY p.tahun DESC, FIELD(p.periode,'Q4','Q3','Q2','Q1')");
    $p->execute([$id]);
    $data['periodik'] = $p->fetchAll();
    
    // Perbaikan history
    $pb = db()->prepare("SELECT * FROM sarpras_perbaikan WHERE sarpras_id=? ORDER BY tanggal DESC LIMIT 10");
    $pb->execute([$id]);
    $data['perbaikan'] = $pb->fetchAll();

    // Riwayat Penerimaan / Batch Perolehan (separate query to avoid collation mismatch)
    sp_ensure_riwayat_masuk_table();
    $riwayatMasuk = [];
    try {
        if (!isPlaceholderKode($data['kode_inventaris'] ?? '')) {
            $rmStmt = db()->prepare("
                SELECT id, sarpras_id, kode_inventaris, nama_barang, tanggal, jumlah, harga_satuan, total_harga,
                       asal_perolehan, merk, spesifikasi, keterangan, jenis_transaksi, created_at
                FROM sarpras_riwayat_masuk
                WHERE sarpras_id = ? OR kode_inventaris = ?
                ORDER BY tanggal DESC, id DESC
            ");
            $rmStmt->execute([$id, $data['kode_inventaris']]);
            $riwayatMasuk = $rmStmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            $rmStmt = db()->prepare("
                SELECT id, sarpras_id, kode_inventaris, nama_barang, tanggal, jumlah, harga_satuan, total_harga,
                       asal_perolehan, merk, spesifikasi, keterangan, jenis_transaksi, created_at
                FROM sarpras_riwayat_masuk
                WHERE sarpras_id = ?
                ORDER BY tanggal DESC, id DESC
            ");
            $rmStmt->execute([$id]);
            $riwayatMasuk = $rmStmt->fetchAll(PDO::FETCH_ASSOC);
        }
    } catch (Exception $e) {}

    if (empty($riwayatMasuk)) {
        $fallbackQty = max((int)($data['jumlah'] ?? 0), (int)($data['sisa_gudang'] ?? 0) + (int)($data['total_terdistribusi'] ?? 0));
        $riwayatMasuk[] = [
            'id' => 0,
            'sarpras_id' => (int)$data['id'],
            'kode_inventaris' => $data['kode_inventaris'],
            'nama_barang' => $data['nama'],
            'tanggal' => ($data['tanggal_perolehan'] && $data['tanggal_perolehan'] !== '0000-00-00') ? $data['tanggal_perolehan'] : substr((string)($data['created_at'] ?? date('Y-m-d')), 0, 10),
            'jumlah' => $fallbackQty,
            'harga_satuan' => (float)($data['harga_perolehan'] ?? 0),
            'total_harga' => (float)($data['harga_perolehan'] ?? 0) * $fallbackQty,
            'asal_perolehan' => $data['asal_perolehan'] ?? '-',
            'merk' => $data['merk'] ?? '',
            'spesifikasi' => $data['spesifikasi'] ?? '',
            'keterangan' => $data['keterangan'] ?? 'Data awal inventaris',
            'jenis_transaksi' => 'tambah_baru',
            'created_at' => $data['created_at'] ?? null,
        ];
    }
    $data['riwayat_masuk'] = $riwayatMasuk;
    
    json_response(200, true, 'OK', $data);
}

function getNextKodeInventaris($kategori_id, $tahun) {
    $stmt = db()->prepare("SELECT kode FROM kategori_sarpras WHERE id=?");
    $stmt->execute([$kategori_id]);
    $k = $stmt->fetch();
    $kat_kode = $k ? $k['kode'] : 'INV';
    
    $transactionStarted = false;
    if (!db()->inTransaction()) {
        db()->beginTransaction();
        $transactionStarted = true;
    }
    
    $s = db()->prepare("SELECT last_seq FROM sequence_tracker WHERE kategori_kode=? AND tahun=? FOR UPDATE");
    $s->execute([$kat_kode, $tahun]);
    $seq = $s->fetch();
    if ($seq) {
        $next = (int)$seq['last_seq'] + 1;
    } else {
        $next = 1;
    }

    try {
        $checkMax = db()->prepare("SELECT MAX(CAST(SUBSTRING_INDEX(kode_inventaris, '-', -1) AS UNSIGNED)) FROM sarpras WHERE kode_inventaris LIKE ?");
        $checkMax->execute([$kat_kode . '-' . $tahun . '-%']);
        $maxInSarpras = (int)$checkMax->fetchColumn();
        if ($maxInSarpras >= $next) {
            $next = $maxInSarpras + 1;
        }
    } catch (Exception $e) {}

    if ($seq) {
        db()->prepare("UPDATE sequence_tracker SET last_seq=? WHERE kategori_kode=? AND tahun=?")->execute([$next, $kat_kode, $tahun]);
    } else {
        db()->prepare("INSERT INTO sequence_tracker (kategori_kode, tahun, last_seq) VALUES (?,?,?)")->execute([$kat_kode, $tahun, $next]);
    }
    
    if ($transactionStarted) db()->commit();
    return $kat_kode . '-' . $tahun . '-' . sprintf('%03d', $next);
}

function processFotoUpload($sarpras_id) {
    if (isset($_FILES['foto']) && $_FILES['foto']['error'] === UPLOAD_ERR_OK) {
        $r = handle_upload($_FILES['foto'], 'sarpras/items/');
        if ($r['success']) {
            if (filesize($r['full_path']) > 500*1024) compress_image($r['full_path'], $r['full_path'], 500);
            db()->prepare("INSERT INTO sarpras_foto (sarpras_id,foto_path,urutan) VALUES (?,?,(SELECT COALESCE(MAX(x.urutan),0)+1 FROM sarpras_foto x WHERE x.sarpras_id=?))")->execute([$sarpras_id, $r['path'], $sarpras_id]);
        }
    }
}

function createSarpras() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage', 'ruang_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    $d = get_input();
    
    $ruang_id = (!empty($d['ruang_id']) && (int)$d['ruang_id'] > 0) ? (int)$d['ruang_id'] : null;

    // Enforcement for PJ
    if (!empty($user['is_room_scoped'])) {
        if (!$ruang_id || !sp_can_access_ruang($user, $ruang_id)) {
            json_response(403, false, 'Anda hanya diperbolehkan menambah aset ke ruangan yang Anda kelola');
        }
    }

    $source_id = (int)($d['source_id'] ?? 0);
    $jumlah = max(1, (int)($d['jumlah'] ?? 1));
    $baik = (int)($d['kondisi_baik'] ?? 0);
    // Kondisi Rusak Ringan & Rusak Berat hanya berubah melalui proses Perbaikan / Penghapusan
    $rr = 0;
    $rb = 0;

    if ($baik <= 0) {
        json_response(400, false, 'Kondisi Baik wajib diisi minimal 1 unit.');
    }
    if ($baik !== $jumlah) {
        json_response(400, false, "Kondisi Baik ($baik) harus sama dengan Jumlah ($jumlah). Kondisi Rusak Ringan/Berat hanya diperbarui melalui menu Perbaikan atau Penghapusan.");
    }

    // Resolve Asal Dana from input or Referensi Portal (no blind APBD override)
    $asalPerolehan = trim(sanitize($d['asal_perolehan'] ?? ''));
    if ($asalPerolehan === '') {
        try {
            $refAsal = db()->query("SELECT nama FROM sarpras_referensi WHERE kategori = 'asal_dana' ORDER BY id ASC LIMIT 1")->fetchColumn();
            $asalPerolehan = $refAsal ? (string)$refAsal : 'Dana BOS';
        } catch (Exception $e) {
            $asalPerolehan = 'Dana BOS';
        }
    }
    $d['asal_perolehan'] = $asalPerolehan;

    if ($source_id > 0 && $ruang_id > 0) {
        // DISTRIBUTION LOGIC
        $source = db()->prepare("SELECT * FROM sarpras WHERE id = ? AND ruang_id IS NULL");
        $source->execute([$source_id]);
        $sData = $source->fetch();
        if (!$sData) json_response(404, false, 'Barang sumber di gudang tidak ditemukan');
        if ((int)$sData['jumlah'] < $jumlah) {
            json_response(400, false, "Stok tidak mencukupi. Sisa stok gudang: {$sData['jumlah']}. Penggunaan tidak boleh minus!");
        }

        db()->beginTransaction();
        try {
            // Decrement warehouse original without dropping below 0
            $newWarehouseStock = max(0, (int)$sData['jumlah'] - $jumlah);
            db()->prepare("UPDATE sarpras SET 
                jumlah = ?, 
                kondisi_baik = GREATEST(0, kondisi_baik - ?),
                kondisi_rusak_ringan = GREATEST(0, kondisi_rusak_ringan - ?),
                kondisi_rusak_berat = GREATEST(0, kondisi_rusak_berat - ?) 
                WHERE id = ?")
              ->execute([$newWarehouseStock, $baik, $rr, $rb, $source_id]);
            
            // Check if item already exists in this room with identical kode_inventaris
            $checkRoom = db()->prepare("SELECT id, jumlah, kondisi_baik, kondisi_rusak_ringan, kondisi_rusak_berat FROM sarpras WHERE ruang_id = ? AND kode_inventaris = ? AND is_hapus = 0");
            $checkRoom->execute([$ruang_id, $sData['kode_inventaris']]);
            $existingRoomItem = $checkRoom->fetch();

            if ($existingRoomItem) {
                db()->prepare("UPDATE sarpras SET 
                    jumlah = jumlah + ?,
                    kondisi_baik = kondisi_baik + ?,
                    kondisi_rusak_ringan = kondisi_rusak_ringan + ?,
                    kondisi_rusak_berat = kondisi_rusak_berat + ?
                    WHERE id = ?")
                  ->execute([$jumlah, $baik, $rr, $rb, $existingRoomItem['id']]);
                $finalId = $existingRoomItem['id'];
            } else {
                // Create new room record (clone)
                $cols = "ruang_id,kategori_id,nama,kode_inventaris,merk,spesifikasi,jumlah,kondisi_baik,kondisi_rusak_ringan,kondisi_rusak_berat,tanggal_perolehan,harga_perolehan,asal_perolehan,masa_manfaat_tahun,keterangan,judul_buku,pengarang,penerbit,grup_pintasan,no_polisi,no_bpkb,alamat,kepemilikan,jenis_sarana";
                $newStmt = db()->prepare("INSERT INTO sarpras ($cols) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
                $newStmt->execute([
                    $ruang_id, $sData['kategori_id'], $sData['nama'], $sData['kode_inventaris'], $sData['merk'], $sData['spesifikasi'],
                    $jumlah, $baik, $rr, $rb, $sData['tanggal_perolehan'], $sData['harga_perolehan'], $sData['asal_perolehan'],
                    $sData['masa_manfaat_tahun'], $sData['keterangan'], $sData['judul_buku'], $sData['pengarang'], $sData['penerbit'], $sData['grup_pintasan'],
                    $sData['no_polisi'], $sData['no_bpkb'], $sData['alamat'], $sData['kepemilikan'], $sData['jenis_sarana']
                ]);
                $finalId = db()->lastInsertId();
            }

            db()->commit();
            json_response(201, true, "Barang berhasil didistribusikan ke ruangan. Sisa gudang: {$newWarehouseStock} unit.", ['id' => $finalId, 'sisa_gudang' => $newWarehouseStock]);
        } catch (Exception $e) {
            db()->rollBack();
            json_response(500, false, 'Gagal distribusi: '.$e->getMessage());
        }
    }

    // RESOLVE KATEGORI & NAMA FIRST
    $kategori_id = (int)($d['kategori_id'] ?? 0);
    $jenis_sarana = sanitize($d['jenis_sarana'] ?? null);
    
    // Auto-create/assign Kategori Inventaris for Buku if omitted
    if ($kategori_id <= 0 && ($d['grup_pintasan'] ?? '') === 'buku') {
        $check = db()->query("SELECT id FROM kategori_sarpras WHERE nama LIKE '%buku%' OR nama LIKE '%pustaka%'")->fetch();
        if ($check) {
            $kategori_id = $check['id'];
        } else {
            db()->query("INSERT INTO kategori_sarpras (nama, kode, jenis) VALUES ('Koleksi Buku', 'BK', 'sarana')");
            $kategori_id = db()->lastInsertId();
        }
    } elseif ($kategori_id <= 0 && ($d['grup_pintasan'] ?? '') === 'angkutan') {
        $check = db()->query("SELECT id FROM kategori_sarpras WHERE nama LIKE '%kendaraan%' OR nama LIKE '%angkutan%'")->fetch();
        if ($check) $kategori_id = (int)$check['id'];
    } elseif ($kategori_id <= 0 && ($d['grup_pintasan'] ?? '') === 'ahp-bhp') {
        $check = db()->query("SELECT id FROM kategori_sarpras WHERE nama LIKE '%habis pakai%' OR nama LIKE '%perlengkapan%' OR nama LIKE '%perangkat%'")->fetch();
        if ($check) $kategori_id = (int)$check['id'];
    }

    if ($kategori_id <= 0) {
        $firstKat = db()->query("SELECT id FROM kategori_sarpras ORDER BY id ASC LIMIT 1")->fetchColumn();
        if ($firstKat) $kategori_id = (int)$firstKat;
    }

    // Auto-assign grup_pintasan if omitted so newly added items always appear in Alat / Angkutan / Buku search
    if (empty($d['grup_pintasan'])) {
        $katNameLower = '';
        try {
            $stKn = db()->prepare("SELECT LOWER(nama) FROM kategori_sarpras WHERE id = ? LIMIT 1");
            $stKn->execute([$kategori_id]);
            $katNameLower = (string)($stKn->fetchColumn() ?: '');
        } catch (Exception $e) {}
        if (strpos($katNameLower, 'buku') !== false || strpos($katNameLower, 'pustaka') !== false || !empty($d['judul_buku'])) {
            $d['grup_pintasan'] = 'buku';
        } elseif (strpos($katNameLower, 'kendaraan') !== false || strpos($katNameLower, 'angkut') !== false || !empty($d['no_polisi']) || !empty($d['no_bpkb'])) {
            $d['grup_pintasan'] = 'angkutan';
        } else {
            $d['grup_pintasan'] = 'ahp-bhp';
        }
    }
    
    $nama = sanitize($d['nama'] ?? ($d['judul_buku'] ?? ''));

    // GUDANG RESTOCK / PURCHASING EXISTING ITEM LOGIC
    // When target is warehouse (ruang_id is null or 0), only restock if the item truly matches the requested name & category.
    // Never silently merge a new item with a different name (e.g. "Kursi Murid - Biologi") into an old item (e.g. "Kursi murid").
    if (empty($ruang_id)) {
        $existingWarehouse = null;
        $normReqNama = strtolower(trim($nama));
        if ($source_id > 0) {
            $stmt = db()->prepare("SELECT * FROM sarpras WHERE id = ? AND ruang_id IS NULL AND is_hapus = 0");
            $stmt->execute([$source_id]);
            $cand = $stmt->fetch();
            if ($cand && ($normReqNama === '' || strtolower(trim((string)$cand['nama'])) === $normReqNama)) {
                $existingWarehouse = $cand;
                if ($nama === '') $nama = $cand['nama'];
            } else {
                // User changed the name away from the picked warehouse item -> treat as brand-new item
                $source_id = 0;
                if ($cand && !empty($d['kode_inventaris']) && trim((string)$d['kode_inventaris']) === trim((string)$cand['kode_inventaris'])) {
                    $d['kode_inventaris'] = 'Otomatis';
                }
            }
        }
        
        $reqKode = trim((string)($d['kode_inventaris'] ?? ''));
        if (!$existingWarehouse && !isPlaceholderKode($reqKode)) {
            $stmt = db()->prepare("SELECT * FROM sarpras WHERE kode_inventaris = ? AND ruang_id IS NULL AND is_hapus = 0 ORDER BY id ASC LIMIT 1");
            $stmt->execute([$reqKode]);
            $candKode = $stmt->fetch();
            if ($candKode) {
                if ($normReqNama === '' || strtolower(trim((string)$candKode['nama'])) === $normReqNama) {
                    $existingWarehouse = $candKode;
                } else {
                    // Code belongs to another item name -> generate a fresh code instead of hijacking old item
                    $d['kode_inventaris'] = 'Otomatis';
                }
            }
        }
        
        if (!$existingWarehouse && !empty($nama)) {
            $reqGrup = trim((string)($d['grup_pintasan'] ?? ''));
            if ($kategori_id > 0) {
                $stmt = db()->prepare("SELECT * FROM sarpras WHERE LOWER(TRIM(nama)) = LOWER(TRIM(?)) AND kategori_id = ? AND COALESCE(grup_pintasan, '') = ? AND ruang_id IS NULL AND is_hapus = 0 ORDER BY id ASC LIMIT 1");
                $stmt->execute([$nama, $kategori_id, $reqGrup]);
                $existingWarehouse = $stmt->fetch();
            } else {
                $stmt = db()->prepare("SELECT * FROM sarpras WHERE LOWER(TRIM(nama)) = LOWER(TRIM(?)) AND COALESCE(grup_pintasan, '') = ? AND ruang_id IS NULL AND is_hapus = 0 ORDER BY id ASC LIMIT 1");
                $stmt->execute([$nama, $reqGrup]);
                $existingWarehouse = $stmt->fetch();
            }
        }

        if ($existingWarehouse) {
            sp_ensure_riwayat_masuk_table();

            // Pastikan penerimaan awal barang yang sudah ada tercatat sebelum stok digabung
            // agar tahun perolehan & spesifikasi lama TIDAK pernah hilang/melebur dengan batch baru.
            try {
                $chkRm = db()->prepare("SELECT COUNT(*) FROM sarpras_riwayat_masuk WHERE sarpras_id = ? OR (kode_inventaris = ? AND kode_inventaris != '')");
                $chkRm->execute([(int)$existingWarehouse['id'], (string)($existingWarehouse['kode_inventaris'] ?? '')]);
                if ((int)$chkRm->fetchColumn() === 0 && (int)$existingWarehouse['jumlah'] > 0) {
                    $origTgl = (!empty($existingWarehouse['tanggal_perolehan']) && $existingWarehouse['tanggal_perolehan'] !== '0000-00-00')
                        ? $existingWarehouse['tanggal_perolehan']
                        : substr((string)($existingWarehouse['created_at'] ?? date('Y-m-d')), 0, 10);
                    $origHarga = floatval($existingWarehouse['harga_perolehan'] ?? 0);
                    $origJml = (int)$existingWarehouse['jumlah'];
                    sp_log_barang_masuk([
                        'sarpras_id' => $existingWarehouse['id'],
                        'kode_inventaris' => $existingWarehouse['kode_inventaris'],
                        'nama_barang' => $existingWarehouse['nama'],
                        'kategori_id' => $existingWarehouse['kategori_id'],
                        'grup_pintasan' => $existingWarehouse['grup_pintasan'],
                        'ruang_id' => null,
                        'tanggal' => $origTgl,
                        'jumlah' => $origJml,
                        'harga_satuan' => $origHarga,
                        'total_harga' => $origHarga * $origJml,
                        'asal_perolehan' => $existingWarehouse['asal_perolehan'] ?: 'Dana BOS',
                        'merk' => $existingWarehouse['merk'] ?? '',
                        'spesifikasi' => $existingWarehouse['spesifikasi'] ?? '',
                        'keterangan' => $existingWarehouse['keterangan'] ?: 'Penerimaan Awal',
                        'jenis_transaksi' => 'tambah_baru',
                        'created_by' => $user['user_id'] ?? null
                    ]);
                }
            } catch (Exception $e) {}

            $newWarehouseStock = max(0, (int)$existingWarehouse['jumlah']) + $jumlah;
            $newBaik = max(0, (int)$existingWarehouse['kondisi_baik']) + $baik;
            $newRR = max(0, (int)$existingWarehouse['kondisi_rusak_ringan']) + $rr;
            $newRB = max(0, (int)$existingWarehouse['kondisi_rusak_berat']) + $rb;
            
            $newHarga = floatval($d['harga_perolehan'] ?? 0);
            $newTgl = trim((string)($d['tanggal_perolehan'] ?? ''));
            if ($newTgl === '' || $newTgl === '0000-00-00' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $newTgl)) {
                $newTgl = date('Y-m-d');
            }
            $newMerk = sanitize($d['merk'] ?? '');
            $newSpek = sanitize($d['spesifikasi'] ?? '');
            $newAsal = sanitize($d['asal_perolehan'] ?? '');

            // Pertahankan tanggal_perolehan, merk, & spesifikasi asli pada baris induk;
            // detail setiap penerimaan (2025, 2026, dst.) disimpan terpisah di sarpras_riwayat_masuk.
            // Hitung nilai akhir di PHP (hindari perbandingan kolom DATE dengan '' / '0000-00-00' di MySQL strict mode).
            $existingHarga = floatval($existingWarehouse['harga_perolehan'] ?? 0);
            $finalHarga = ($existingHarga <= 0 && $newHarga > 0) ? $newHarga : $existingHarga;

            $existingTgl = trim((string)($existingWarehouse['tanggal_perolehan'] ?? ''));
            $finalTgl = ($existingTgl === '' || $existingTgl === '0000-00-00' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $existingTgl))
                ? $newTgl
                : $existingTgl;

            $existingMerk = trim((string)($existingWarehouse['merk'] ?? ''));
            $finalMerk = ($newMerk !== '' && ($existingMerk === '' || $existingMerk === '-'))
                ? $newMerk
                : (string)($existingWarehouse['merk'] ?? '');

            $existingSpek = trim((string)($existingWarehouse['spesifikasi'] ?? ''));
            $finalSpek = ($newSpek !== '' && $existingSpek === '')
                ? $newSpek
                : (string)($existingWarehouse['spesifikasi'] ?? '');

            try {
                $upd = db()->prepare("UPDATE sarpras SET
                    jumlah = ?,
                    kondisi_baik = ?,
                    kondisi_rusak_ringan = ?,
                    kondisi_rusak_berat = ?,
                    harga_perolehan = ?,
                    tanggal_perolehan = ?,
                    merk = ?,
                    spesifikasi = ?
                    WHERE id = ?");
                $upd->execute([
                    $newWarehouseStock, $newBaik, $newRR, $newRB,
                    $finalHarga, $finalTgl, $finalMerk, $finalSpek,
                    (int)$existingWarehouse['id']
                ]);
            } catch (PDOException $e) {
                json_response(500, false, 'Gagal menambah stok: ' . $e->getMessage());
            }
            
            processFotoUpload($existingWarehouse['id']);
            
            // Catat batch penerimaan baru ke riwayat barang masuk (restock) dengan spesifikasi & tanggal sendiri
            sp_log_barang_masuk([
                'sarpras_id' => $existingWarehouse['id'],
                'kode_inventaris' => $existingWarehouse['kode_inventaris'],
                'nama_barang' => $existingWarehouse['nama'],
                'kategori_id' => $existingWarehouse['kategori_id'],
                'grup_pintasan' => $existingWarehouse['grup_pintasan'],
                'ruang_id' => null,
                'tanggal' => $newTgl,
                'jumlah' => $jumlah,
                'harga_satuan' => $newHarga > 0 ? $newHarga : floatval($existingWarehouse['harga_perolehan']),
                'total_harga' => ($newHarga > 0 ? $newHarga : floatval($existingWarehouse['harga_perolehan'])) * $jumlah,
                'asal_perolehan' => $newAsal !== '' ? $newAsal : ($existingWarehouse['asal_perolehan'] ?: 'Dana BOS'),
                'merk' => $newMerk,
                'spesifikasi' => $newSpek,
                'keterangan' => sanitize($d['keterangan'] ?? 'Penerimaan Tambahan / Restock'),
                'jenis_transaksi' => 'restock',
                'created_by' => $user['user_id'] ?? null
            ]);
            
            $newYear = substr($newTgl, 0, 4);
            json_response(200, true, "Penerimaan baru '{$existingWarehouse['nama']}' (th. {$newYear}) sebanyak {$jumlah} unit berhasil dicatat terpisah di Riwayat Penerimaan. Total Gudang: {$newWarehouseStock} unit.", [
                'id' => (int)$existingWarehouse['id'],
                'kode_inventaris' => $existingWarehouse['kode_inventaris'],
                'sisa_gudang' => $newWarehouseStock,
                'is_restock' => true
            ]);
            return;
        }
    }

    $rawDate = trim((string)($d['tanggal_perolehan'] ?? ''));
    if ($rawDate === '' || $rawDate === '0000-00-00') {
        $rawDate = date('Y-m-d');
    }
    $tahun_perolehan = sanitize($rawDate);
    $tahun_str = explode('-', $tahun_perolehan)[0];
    if (strlen($tahun_str) !== 4 || !is_numeric($tahun_str) || (int)$tahun_str < 1900) {
        $tahun_str = date('Y');
        $tahun_perolehan = date('Y-m-d');
    }
    
    $kode = sanitize($d['kode_inventaris'] ?? '');
    
    // If adding directly into room without warehouse source, check if item name exists in warehouse to inherit valid kode
    if (!empty($ruang_id) && isPlaceholderKode($kode)) {
        $findExisting = db()->prepare("
            SELECT kode_inventaris, kategori_id FROM sarpras
            WHERE LOWER(TRIM(nama)) = LOWER(TRIM(?)) AND is_hapus = 0
              AND kode_inventaris IS NOT NULL
              AND LOWER(TRIM(kode_inventaris)) NOT IN ('', 'otomatis', 'pilih katalog dlu', 'pilih katalog dulu', '-')
            ORDER BY (ruang_id IS NULL) DESC, id ASC LIMIT 1
        ");
        $findExisting->execute([$nama]);
        $fe = $findExisting->fetch();
        if ($fe && !isPlaceholderKode($fe['kode_inventaris'])) {
            $kode = $fe['kode_inventaris'];
            if ($kategori_id <= 0) $kategori_id = (int)$fe['kategori_id'];
        }
    }
    
    if (isPlaceholderKode($kode)) {
        $kode = getNextKodeInventaris($kategori_id, $tahun_str);
    }

    if (!$kategori_id || !$nama || !$kode) json_response(400, false, 'Kategori, nama, dan kode wajib diisi');
    
    try {
        $cols = "ruang_id,kategori_id,nama,kode_inventaris,merk,spesifikasi,jumlah,kondisi_baik,kondisi_rusak_ringan,kondisi_rusak_berat,tanggal_perolehan,harga_perolehan,asal_perolehan,masa_manfaat_tahun,keterangan,judul_buku,pengarang,penerbit,grup_pintasan,no_polisi,no_bpkb,alamat,kepemilikan,jenis_sarana";
        $stmt = db()->prepare("INSERT INTO sarpras ($cols) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
        $stmt->execute([
            $ruang_id, $kategori_id, $nama, $kode, sanitize($d['merk']??''), sanitize($d['spesifikasi']??''), $jumlah, $baik, $rr, $rb, $tahun_perolehan, floatval($d['harga_perolehan']??0), sanitize($d['asal_perolehan']??'APBD'), (int)($d['masa_manfaat_tahun']??5), sanitize($d['keterangan']??''), 
            sanitize($d['judul_buku']??null), sanitize($d['pengarang']??null), sanitize($d['penerbit']??null), sanitize($d['grup_pintasan']??null),
            sanitize($d['no_polisi']??''), sanitize($d['no_bpkb']??''), sanitize($d['alamat']??''), sanitize($d['kepemilikan']??''), sanitize($d['jenis_sarana']??null)
        ]);
        $newId = db()->lastInsertId();
        processFotoUpload($newId);

        // Catat ke riwayat barang masuk (tambah baru)
        sp_log_barang_masuk([
            'sarpras_id' => $newId,
            'kode_inventaris' => $kode,
            'nama_barang' => $nama,
            'kategori_id' => $kategori_id,
            'grup_pintasan' => sanitize($d['grup_pintasan'] ?? null),
            'ruang_id' => $ruang_id,
            'tanggal' => $tahun_perolehan,
            'jumlah' => $jumlah,
            'harga_satuan' => floatval($d['harga_perolehan'] ?? 0),
            'total_harga' => floatval($d['harga_perolehan'] ?? 0) * $jumlah,
            'asal_perolehan' => sanitize($d['asal_perolehan'] ?? 'APBD'),
            'merk' => sanitize($d['merk'] ?? ''),
            'spesifikasi' => sanitize($d['spesifikasi'] ?? ''),
            'keterangan' => sanitize($d['keterangan'] ?? 'Pengadaan Baru'),
            'jenis_transaksi' => 'tambah_baru',
            'created_by' => $user['user_id'] ?? null
        ]);

        json_response(201, true, "Barang '{$nama}' ({$kode}) berhasil ditambahkan", ['id' => $newId, 'kode_inventaris' => $kode, 'nama' => $nama, 'grup_pintasan' => $d['grup_pintasan'] ?? null]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: '.$e->getMessage());
    }
}

function updateSarpras() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage', 'ruang_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    $d = get_input(); $id = (int)($d['id'] ?? 0);
    $ruang_id = !empty($d['ruang_id']) ? (int)$d['ruang_id'] : null;
    $kategori_id = (int)($d['kategori_id'] ?? 0);
    if ($kategori_id <= 0 && ($d['grup_pintasan'] ?? '') === 'buku') {
        $check = db()->query("SELECT id FROM kategori_sarpras WHERE nama LIKE '%buku%' OR nama LIKE '%pustaka%'")->fetch();
        if ($check) {
            $kategori_id = $check['id'];
        } else {
            db()->query("INSERT INTO kategori_sarpras (nama, kode, jenis) VALUES ('Koleksi Buku', 'BK', 'sarana')");
            $kategori_id = db()->lastInsertId();
        }
        $d['kategori_id'] = $kategori_id;
    }
    if ($id <= 0) json_response(400, false, 'ID tidak valid');

    $checkStmt = db()->prepare("SELECT * FROM sarpras WHERE id=?");
    $checkStmt->execute([$id]);
    $existing = $checkStmt->fetch();
    if (!$existing) json_response(404, false, 'Data sarpras tidak ditemukan');

    // Scoping check for PJ (check existing record)
    if (!empty($user['is_room_scoped'])) {
        if (!sp_can_access_ruang($user, $existing['ruang_id'])) {
            json_response(403, false, 'Anda tidak memiliki akses untuk mengubah aset ini');
        }
        if ($ruang_id > 0 && !sp_can_access_ruang($user, $ruang_id)) {
            json_response(403, false, 'Anda hanya boleh memindahkan aset ke ruangan yang Anda kelola');
        }
    }

    // Kondisi Rusak Ringan & Rusak Berat terkunci pada Edit — hanya berubah via Perbaikan / Penghapusan
    $jumlah = max(1, (int)($d['jumlah'] ?? $existing['jumlah'] ?? 1));
    $rr = max(0, (int)($existing['kondisi_rusak_ringan'] ?? 0));
    $rb = max(0, (int)($existing['kondisi_rusak_berat'] ?? 0));
    if ($jumlah < ($rr + $rb)) {
        json_response(400, false, "Jumlah ($jumlah) tidak boleh kurang dari total unit Rusak Ringan + Rusak Berat (" . ($rr + $rb) . ").");
    }
    $baik = $jumlah - $rr - $rb;

    $rawDate = trim((string)($d['tanggal_perolehan'] ?? ''));
    $tanggal_perolehan = !empty($rawDate) ? sanitize($rawDate) : ($existing['tanggal_perolehan'] ?: date('Y-m-d'));
    $tahun_str = explode('-', $tanggal_perolehan)[0];
    if (strlen($tahun_str) !== 4 || !is_numeric($tahun_str)) {
        $tanggal_perolehan = date('Y-m-d');
    }

    $asalVal = array_key_exists('asal_perolehan', $d) && trim((string)$d['asal_perolehan']) !== ''
        ? sanitize($d['asal_perolehan'])
        : ($existing['asal_perolehan'] ?: 'Dana BOS');
    $grupVal = array_key_exists('grup_pintasan', $d)
        ? (trim((string)$d['grup_pintasan']) !== '' ? sanitize($d['grup_pintasan']) : null)
        : $existing['grup_pintasan'];

    $finalKatId = $kategori_id > 0 ? $kategori_id : (int)$existing['kategori_id'];
    $updatedKode = sanitize($d['kode_inventaris'] ?? $existing['kode_inventaris']);
    if (isPlaceholderKode($updatedKode)) {
        if (!isPlaceholderKode($existing['kode_inventaris'] ?? '')) {
            $updatedKode = trim((string)$existing['kode_inventaris']);
        } else {
            $updatedKode = getNextKodeInventaris($finalKatId, $tahun_str);
        }
    }

    try {
        $set = "ruang_id=?,kategori_id=?,nama=?,kode_inventaris=?,merk=?,spesifikasi=?,jumlah=?,kondisi_baik=?,kondisi_rusak_ringan=?,kondisi_rusak_berat=?,tanggal_perolehan=?,harga_perolehan=?,asal_perolehan=?,masa_manfaat_tahun=?,keterangan=?,judul_buku=?,pengarang=?,penerbit=?,grup_pintasan=?,no_polisi=?,no_bpkb=?,alamat=?,kepemilikan=?,jenis_sarana=?";
        $stmt = db()->prepare("UPDATE sarpras SET $set WHERE id=?");
        $stmt->execute([
            $ruang_id,
            $finalKatId,
            sanitize($d['nama'] ?? $existing['nama']),
            $updatedKode,
            sanitize($d['merk'] ?? $existing['merk']),
            sanitize($d['spesifikasi'] ?? $existing['spesifikasi']),
            $jumlah, $baik, $rr, $rb, $tanggal_perolehan,
            floatval($d['harga_perolehan'] ?? $existing['harga_perolehan']),
            $asalVal,
            (int)($d['masa_manfaat_tahun'] ?? $existing['masa_manfaat_tahun'] ?? 5),
            sanitize($d['keterangan'] ?? $existing['keterangan']),
            sanitize($d['judul_buku'] ?? $existing['judul_buku']),
            sanitize($d['pengarang'] ?? $existing['pengarang']),
            sanitize($d['penerbit'] ?? $existing['penerbit']),
            $grupVal,
            sanitize($d['no_polisi'] ?? $existing['no_polisi']),
            sanitize($d['no_bpkb'] ?? $existing['no_bpkb']),
            sanitize($d['alamat'] ?? $existing['alamat']),
            sanitize($d['kepemilikan'] ?? $existing['kepemilikan']),
            sanitize($d['jenis_sarana'] ?? $existing['jenis_sarana']),
            $id
        ]);

        // Sinkronkan ruang_id pada riwayat barang masuk jika barang dipindahkan dari gudang ke ruangan
        if (!empty($ruang_id)) {
            try {
                db()->prepare("UPDATE sarpras_riwayat_masuk SET ruang_id = ? WHERE sarpras_id = ? AND ruang_id IS NULL")
                    ->execute([$ruang_id, $id]);
            } catch (Exception $e) {}
        }

        // Sinkronkan harga_perolehan ke baris lain berkode sama yang masih 0 agar Rekap Nilai Aset konsisten
        $updatedHarga = floatval($d['harga_perolehan'] ?? $existing['harga_perolehan']);
        if ($updatedHarga > 0 && !isPlaceholderKode($updatedKode)) {
            try {
                db()->prepare("UPDATE sarpras SET harga_perolehan = ? WHERE kode_inventaris = ? AND is_hapus = 0 AND (harga_perolehan IS NULL OR harga_perolehan = 0)")
                    ->execute([$updatedHarga, $updatedKode]);
            } catch (Exception $e) {}
        }
        
        processFotoUpload($id);
        
        json_response(200, true, 'Sarpras berhasil diperbarui');
    } catch (PDOException $e) {
        if (strpos($e->getMessage(), 'uk_kode_inventaris') !== false) json_response(400, false, 'Kode inventaris sudah digunakan');
        json_response(500, false, 'Error: '.$e->getMessage());
    }
}

function updateSarprasGrup() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage', 'ruang_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    $d = get_input();
    $id = (int)($d['id'] ?? 0);
    if ($id <= 0) json_response(400, false, 'ID tidak valid');

    $st = db()->prepare("SELECT id, ruang_id, kode_inventaris, kategori_id FROM sarpras WHERE id = ? LIMIT 1");
    $st->execute([$id]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) json_response(404, false, 'Data barang tidak ditemukan');
    if (!empty($user['is_room_scoped']) && !sp_can_access_ruang($user, $row['ruang_id'])) {
        json_response(403, false, 'Anda tidak memiliki akses untuk mengubah aset ini');
    }

    $grup = trim((string)($d['grup_pintasan'] ?? ''));
    if (!in_array($grup, ['', 'ahp-bhp', 'angkutan', 'buku'], true)) {
        json_response(400, false, 'Grup aset tidak valid.');
    }
    $grupDb = $grup !== '' ? $grup : null;
    $katId = !empty($d['kategori_id']) ? (int)$d['kategori_id'] : (int)$row['kategori_id'];
    $syncAll = !empty($d['sync_batch']);

    if ($syncAll && !isPlaceholderKode($row['kode_inventaris'] ?? '') && empty($user['is_room_scoped'])) {
        db()->prepare("UPDATE sarpras SET grup_pintasan = ?, kategori_id = ? WHERE kode_inventaris = ? AND is_hapus = 0")
            ->execute([$grupDb, $katId, $row['kode_inventaris']]);
    } else {
        db()->prepare("UPDATE sarpras SET grup_pintasan = ?, kategori_id = ? WHERE id = ?")
            ->execute([$grupDb, $katId, $id]);
    }
    json_response(200, true, 'Grup & kategori barang berhasil diperbarui.');
}

function deleteSarpras() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    $d = get_input(); $id = (int)($d['id'] ?? 0);

    $check = db()->prepare("SELECT id, ruang_id, kode_inventaris, nama FROM sarpras WHERE id=?");
    $check->execute([$id]);
    $existing = $check->fetch(PDO::FETCH_ASSOC);
    if (!$existing) json_response(404, false, 'Data barang tidak ditemukan');

    // Scoping check for PJ
    if (!empty($user['is_room_scoped'])) {
        if (!sp_can_access_ruang($user, $existing['ruang_id'])) {
            json_response(403, false, 'Anda tidak memiliki akses untuk menghapus aset ini');
        }
    }

    // Jika ini data gudang (Alat / Angkutan / Buku) dan sudah terdistribusi ke ruang, TOLAK hapus!
    if (empty($existing['ruang_id']) && !isPlaceholderKode($existing['kode_inventaris'] ?? '')) {
        $distStmt = db()->prepare("
            SELECT s.jumlah, r.nama AS ruang_nama
            FROM sarpras s
            JOIN ruang r ON s.ruang_id = r.id
            WHERE s.kode_inventaris = ? AND s.ruang_id IS NOT NULL AND s.is_hapus = 0
            ORDER BY r.nama ASC
        ");
        $distStmt->execute([$existing['kode_inventaris']]);
        $distRows = $distStmt->fetchAll(PDO::FETCH_ASSOC);
        if (!empty($distRows)) {
            $locList = array_map(fn($x) => $x['ruang_nama'] . ' (' . (int)$x['jumlah'] . ' unit)', $distRows);
            $totalDist = array_sum(array_map(fn($x) => (int)$x['jumlah'], $distRows));
            json_response(
                400,
                false,
                "Data \"{$existing['nama']}\" sudah terdistribusi ke ruang (" . implode(', ', $locList) . " — total {$totalDist} unit). Untuk menghapus barang yang sudah terdistribusi, silakan hapus terlebih dahulu di masing-masing lokasi / ruangan.",
                ['distributed' => true, 'locations' => $distRows]
            );
        }
    }

    try { db()->prepare("DELETE FROM sarpras WHERE id=?")->execute([$id]); json_response(200, true, 'Sarpras dihapus'); }
    catch (PDOException $e) { json_response(500, false, 'Error: '.$e->getMessage()); }
}

function uploadFoto() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');
    $id = (int)($_POST['sarpras_id'] ?? 0);
    $cnt = db()->prepare("SELECT COUNT(*) as t FROM sarpras_foto WHERE sarpras_id=?"); $cnt->execute([$id]);
    if ($cnt->fetch()['t'] >= 5) json_response(400, false, 'Maksimal 5 foto');
    if (!isset($_FILES['foto'])) json_response(400, false, 'File required');
    $r = handle_upload($_FILES['foto'], 'sarpras/items/');
    if (!$r['success']) json_response(400, false, $r['message']);
    if (filesize($r['full_path']) > 500*1024) compress_image($r['full_path'], $r['full_path'], 500);
    db()->prepare("INSERT INTO sarpras_foto (sarpras_id,foto_path,keterangan,urutan) VALUES (?,?,?,(SELECT COALESCE(MAX(x.urutan),0)+1 FROM sarpras_foto x WHERE x.sarpras_id=?))")->execute([$id, $r['path'], sanitize($_POST['keterangan']??''), $id]);
    json_response(201, true, 'Foto uploaded', ['path' => $r['path']]);
}

function deleteFoto() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');
    $d = get_input(); $fid = (int)($d['foto_id'] ?? 0);
    $f = db()->prepare("SELECT foto_path FROM sarpras_foto WHERE id=?"); $f->execute([$fid]); $fd=$f->fetch();
    if ($fd && !empty($fd['foto_path'])) { safe_unlink_in_dir($fd['foto_path'], 'uploads'); }
    db()->prepare("DELETE FROM sarpras_foto WHERE id=?")->execute([$fid]);
    json_response(200, true, 'Foto dihapus');
}

function barcodeData() {
    $user = sp_auth();
    $ruangId = (int)($_GET['ruang_id'] ?? 0);
    $sarprasId = (int)($_GET['sarpras_id'] ?? 0);
    
    $where = "WHERE s.is_hapus=0";
    $where .= sp_scope_where($user, 's', 'ruang_id');
    $params = [];
    if ($ruangId > 0) { $where .= " AND s.ruang_id=?"; $params[] = $ruangId; }
    if ($sarprasId > 0) { $where .= " AND s.id=?"; $params[] = $sarprasId; }
    
    $stmt = db()->prepare("SELECT s.id, s.nama, s.kode_inventaris, s.jumlah, s.merk, s.ruang_id, 
        COALESCE(r.nama, 'Gudang / Tanpa Ruangan') as ruang_nama, r.kode_ruang, 
        COALESCE(b.nama, '-') as bangunan_nama, COALESCE(t.nama, '-') as tanah_nama
        FROM sarpras s 
        JOIN kategori_sarpras k ON s.kategori_id=k.id 
        LEFT JOIN ruang r ON s.ruang_id=r.id 
        LEFT JOIN bangunan b ON r.bangunan_id=b.id 
        LEFT JOIN tanah t ON b.tanah_id=t.id 
        $where 
        ORDER BY t.nama ASC, b.nama ASC, r.nama ASC, k.kode ASC, s.nama ASC");
    $stmt->execute($params);
    json_response(200, true, 'OK', $stmt->fetchAll());
}

function copyToRuang() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');
    $d = get_input();
    $source_ruang = (int)($d['source_ruang_id'] ?? 0);
    $target_ruang = (int)($d['target_ruang_id'] ?? 0);
    $rawItemIds = is_array($d['item_ids'] ?? null) ? $d['item_ids'] : [];
    $item_ids = array_values(array_unique(array_filter(array_map('intval', $rawItemIds), function($v) { return $v > 0; })));
    
    if (!$source_ruang || !$target_ruang || empty($item_ids)) json_response(400, false, 'Data tidak lengkap');
    
    // Scoping check for PJ
    if (!empty($user['is_room_scoped'])) {
        if (!sp_can_access_ruang($user, $target_ruang)) {
            json_response(403, false, 'Anda hanya boleh menyalin aset ke ruangan yang Anda kelola');
        }
    }
    
    try {
        db()->beginTransaction();
        $in = str_repeat('?,', count($item_ids) - 1) . '?';
        $getStmt = db()->prepare("SELECT * FROM sarpras WHERE ruang_id=? AND id IN ($in)");
        $params = array_merge([$source_ruang], $item_ids);
        $getStmt->execute($params);
        $items = $getStmt->fetchAll();
        
        $insertStmt = db()->prepare("INSERT INTO sarpras (ruang_id,kategori_id,nama,kode_inventaris,merk,spesifikasi,jumlah,kondisi_baik,kondisi_rusak_ringan,kondisi_rusak_berat,tanggal_perolehan,harga_perolehan,asal_perolehan,masa_manfaat_tahun,keterangan,judul_buku,pengarang,penerbit,grup_pintasan,no_polisi,no_bpkb,alamat,kepemilikan) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
        $updateWstmt = db()->prepare("UPDATE sarpras SET 
            jumlah = GREATEST(0, jumlah - ?), 
            kondisi_baik = GREATEST(0, kondisi_baik - ?),
            kondisi_rusak_ringan = GREATEST(0, kondisi_rusak_ringan - ?),
            kondisi_rusak_berat = GREATEST(0, kondisi_rusak_berat - ?) 
            WHERE id = ?");
        
        $copiedCount = 0;
        foreach ($items as $item) {
            // Find Warehouse record for this code to deduct stock
            $wS = db()->prepare("SELECT id, jumlah FROM sarpras WHERE kode_inventaris = ? AND ruang_id IS NULL LIMIT 1");
            $wS->execute([$item['kode_inventaris']]);
            $w = $wS->fetch();
            
            if ($w) {
                if ((int)$w['jumlah'] < (int)$item['jumlah']) {
                    db()->rollBack();
                    json_response(400, false, "Stok gudang untuk barang '{$item['nama']}' tidak mencukupi (Tersedia: {$w['jumlah']}, Dibutuhkan: {$item['jumlah']}). Stok tidak boleh minus!");
                }
                // Deduct from warehouse
                $updateWstmt->execute([$item['jumlah'], $item['kondisi_baik'], $item['kondisi_rusak_ringan'], $item['kondisi_rusak_berat'], $w['id']]);
            }

            $insertStmt->execute([
                $target_ruang, $item['kategori_id'], $item['nama'], $item['kode_inventaris'], $item['merk'], $item['spesifikasi'], 
                $item['jumlah'], $item['kondisi_baik'], $item['kondisi_rusak_ringan'], $item['kondisi_rusak_berat'], 
                $item['tanggal_perolehan'], $item['harga_perolehan'], $item['asal_perolehan'], $item['masa_manfaat_tahun'], 
                ($item['keterangan'] ?? '') . ' (Disalin)', $item['judul_buku'], $item['pengarang'], $item['penerbit'], $item['grup_pintasan'],
                $item['no_polisi'], $item['no_bpkb'], $item['alamat'], $item['kepemilikan']
            ]);
            $copiedCount++;
        }
        db()->commit();
        json_response(200, true, "Berhasil menyalin $copiedCount item ke ruang saat ini.");
    } catch (Exception $e) {
        db()->rollBack();
        json_response(500, false, 'Gagal salin: '.$e->getMessage());
    }
}

function distribusiAhp() {
    $user = sp_auth();
    sp_require_any($user, ['sarpras_manage', 'ruang_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    fixPlaceholderKodeInventaris();
    
    $d = get_input();
    $sarpras_id = (int)($d['sarpras_id'] ?? 0);
    $ruang_id = (!empty($d['ruang_id']) && (int)$d['ruang_id'] > 0) ? (int)$d['ruang_id'] : null;
    $jumlah = (int)($d['jumlah'] ?? 0);
    $keterangan = sanitize($d['keterangan'] ?? '');
    
    if ($sarpras_id <= 0) json_response(400, false, 'Barang tidak valid');
    if ($jumlah <= 0) json_response(400, false, 'Jumlah penggunaan minimal 1');
    
    // Enforcement for PJ
    if (!empty($user['is_room_scoped'])) {
        if (!$ruang_id || !sp_can_access_ruang($user, $ruang_id)) {
            json_response(403, false, 'Anda hanya dapat mendistribusikan aset ke ruangan yang Anda kelola');
        }
    }
    
    // Source in warehouse
    $stmt = db()->prepare("SELECT * FROM sarpras WHERE id = ? AND ruang_id IS NULL AND is_hapus = 0");
    $stmt->execute([$sarpras_id]);
    $source = $stmt->fetch();
    if (!$source) json_response(404, false, 'Barang di gudang tidak ditemukan');
    
    $stokGudang = (int)$source['jumlah'];
    if ($jumlah > $stokGudang) {
        json_response(400, false, "Jumlah penggunaan ({$jumlah}) melebihi sisa stok gudang ({$stokGudang}). Stok tidak boleh minus!");
    }
    
    $kondisi_baik = min((int)$source['kondisi_baik'], $jumlah);
    
    db()->beginTransaction();
    try {
        $newWarehouseStock = max(0, $stokGudang - $jumlah);
        
        // Update warehouse item (never delete it so it stays visible with Sisa Gudang)
        $updW = db()->prepare("UPDATE sarpras SET 
            jumlah = ?, 
            kondisi_baik = GREATEST(0, kondisi_baik - ?),
            kondisi_rusak_ringan = GREATEST(0, kondisi_rusak_ringan - ?),
            kondisi_rusak_berat = GREATEST(0, kondisi_rusak_berat - ?)
            WHERE id = ?");
        $updW->execute([$newWarehouseStock, $kondisi_baik, 0, 0, $sarpras_id]);
        
        if ($ruang_id > 0) {
            // Check if room already has this item
            $checkRoom = db()->prepare("SELECT id, jumlah, kondisi_baik FROM sarpras WHERE ruang_id = ? AND kode_inventaris = ? AND is_hapus = 0");
            $checkRoom->execute([$ruang_id, $source['kode_inventaris']]);
            $existing = $checkRoom->fetch();
            
            if ($existing) {
                db()->prepare("UPDATE sarpras SET jumlah = jumlah + ?, kondisi_baik = kondisi_baik + ?, keterangan = ? WHERE id = ?")
                  ->execute([
                      $jumlah, 
                      $kondisi_baik, 
                      $keterangan ? ($existing['keterangan'] . ' | ' . $keterangan) : $existing['keterangan'],
                      $existing['id']
                  ]);
            } else {
                $cols = "ruang_id,kategori_id,nama,kode_inventaris,merk,spesifikasi,jumlah,kondisi_baik,kondisi_rusak_ringan,kondisi_rusak_berat,tanggal_perolehan,harga_perolehan,asal_perolehan,masa_manfaat_tahun,keterangan,judul_buku,pengarang,penerbit,grup_pintasan,no_polisi,no_bpkb,alamat,kepemilikan,jenis_sarana";
                $newStmt = db()->prepare("INSERT INTO sarpras ($cols) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
                $newStmt->execute([
                    $ruang_id, $source['kategori_id'], $source['nama'], $source['kode_inventaris'], $source['merk'], $source['spesifikasi'],
                    $jumlah, $kondisi_baik, 0, 0, date('Y-m-d'), $source['harga_perolehan'], $source['asal_perolehan'],
                    $source['masa_manfaat_tahun'], $keterangan ?: 'Distribusi AHP/BHP', null, null, null, 'ahp-bhp',
                    '', '', '', 'Milik Sendiri', $source['jenis_sarana']
                ]);
            }
        }
        
        db()->commit();
        json_response(200, true, "Penggunaan barang berhasil dicatat. Sisa stok gudang: {$newWarehouseStock} unit.", [
            'sisa_stok' => $newWarehouseStock
        ]);
    } catch (Exception $e) {
        db()->rollBack();
        json_response(500, false, 'Gagal mencatat penggunaan: ' . $e->getMessage());
    }
}

function importKoleksiBuku() {
    $user = sp_auth();
    sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');

    $d = get_input();
    $ruangId = (int)($d['ruang_id'] ?? 0);
    $itemIds = $d['item_ids'] ?? [];
    if (!is_array($itemIds)) $itemIds = [$itemIds];
    $itemIds = array_values(array_filter(array_map('intval', $itemIds)));

    if ($ruangId <= 0) json_response(400, false, 'Ruang tujuan tidak valid');
    
    // Scoping check for PJ
    if (!empty($user['is_room_scoped']) && !sp_can_access_ruang($user, $ruangId)) {
        json_response(403, false, 'Anda hanya boleh mengimport ke ruangan yang Anda kelola');
    }
    if (!$itemIds) json_response(400, false, 'Pilih minimal satu buku');

    $roomStmt = db()->prepare("SELECT id, nama, jenis_ruang FROM ruang WHERE id=? LIMIT 1");
    $roomStmt->execute([$ruangId]);
    $room = $roomStmt->fetch();
    if (!$room) json_response(404, false, 'Ruang tidak ditemukan');
    $roomName = trim((string)($room['nama'] ?? ''));
    $roomType = trim((string)($room['jenis_ruang'] ?? ''));
    if (!preg_match('/perpustak/i', $roomType) && !preg_match('/perpustak/i', $roomName)) {
        json_response(400, false, 'Import buku hanya bisa dilakukan ke ruang Perpustakaan');
    }

    $placeholders = implode(',', array_fill(0, count($itemIds), '?'));
    $params = array_merge([$ruangId], $itemIds);

    try {
        db()->beginTransaction();

        $checkStmt = db()->prepare("
            SELECT *
            FROM sarpras
            WHERE ruang_id IS NULL AND grup_pintasan='buku' AND id IN ($placeholders)
            FOR UPDATE
        ");
        $checkStmt->execute($itemIds);
        $sourceItems = $checkStmt->fetchAll();
        $validIds = array_map(static fn($row) => (int)$row['id'], $sourceItems);

        if (!$validIds) {
            db()->rollBack();
            json_response(400, false, 'Tidak ada buku dari Koleksi Buku yang bisa diimport');
        }

        $insertCols = "ruang_id,kategori_id,nama,kode_inventaris,merk,spesifikasi,jumlah,kondisi_baik,kondisi_rusak_ringan,kondisi_rusak_berat,tanggal_perolehan,harga_perolehan,asal_perolehan,masa_manfaat_tahun,keterangan,judul_buku,pengarang,penerbit,grup_pintasan,no_polisi,no_bpkb,alamat,kepemilikan,jenis_sarana";
        $insertStmt = db()->prepare("INSERT INTO sarpras ($insertCols) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
        $zeroPlaceholders = implode(',', array_fill(0, count($validIds), '?'));
        $resetStmt = db()->prepare("
            UPDATE sarpras
            SET jumlah = 0,
                kondisi_baik = 0,
                kondisi_rusak_ringan = 0,
                kondisi_rusak_berat = 0
            WHERE id IN ($zeroPlaceholders)
        ");

        foreach ($sourceItems as $item) {
            $jumlah = max(0, (int)($item['jumlah'] ?? 0));
            if ($jumlah <= 0) {
                continue;
            }

            $baik = min($jumlah, max(0, (int)($item['kondisi_baik'] ?? 0)));
            $rr = min(max(0, $jumlah - $baik), max(0, (int)($item['kondisi_rusak_ringan'] ?? 0)));
            $rb = max(0, $jumlah - $baik - $rr);

            $insertStmt->execute([
                $ruangId,
                $item['kategori_id'],
                $item['nama'],
                $item['kode_inventaris'],
                $item['merk'],
                $item['spesifikasi'],
                $jumlah,
                $baik,
                $rr,
                $rb,
                $item['tanggal_perolehan'],
                $item['harga_perolehan'],
                $item['asal_perolehan'],
                $item['masa_manfaat_tahun'],
                $item['keterangan'],
                $item['judul_buku'],
                $item['pengarang'],
                $item['penerbit'],
                $item['grup_pintasan'],
                $item['no_polisi'],
                $item['no_bpkb'],
                $item['alamat'],
                $item['kepemilikan'],
                $item['jenis_sarana']
            ]);
        }

        $resetStmt->execute($validIds);

        db()->commit();
        json_response(200, true, 'Berhasil mengimport ' . count($validIds) . ' buku ke ruang perpustakaan');
    } catch (Exception $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Gagal import buku: ' . $e->getMessage());
    }
}

function importBuku() {
    $user = sp_auth(); sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');
    $ruang_id = (int)($_POST['ruang_id'] ?? 0);
    
    // Enforcement for PJ
    if (!empty($user['is_room_scoped'])) {
        if (!$ruang_id || !sp_can_access_ruang($user, $ruang_id)) {
            json_response(403, false, 'Anda hanya diperbolehkan mengimport aset ke ruangan yang Anda kelola');
        }
    }
    
    // Find category ID for "Buku" or "BKS"
    $cStmt = db()->prepare("SELECT id FROM kategori_sarpras WHERE kode='BKS' OR nama LIKE '%Buku%' LIMIT 1");
    $cStmt->execute();
    $cat = $cStmt->fetch();
    if (!$cat) json_response(400, false, 'Kategori Buku belum terdaftar di Data Referensi');
    $kategoriId = $cat['id'];
    
    if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File CSV tidak valid');
    }
    
    $file = fopen($_FILES['file']['tmp_name'], 'r');
    if (!$file) json_response(400, false, 'Gagal membaca CSV');
    
    // Skip header line
    fgetcsv($file);
    
    $insertStmt = db()->prepare("INSERT INTO sarpras (ruang_id,kategori_id,nama,kode_inventaris,judul_buku,pengarang,penerbit,jumlah,kondisi_baik,tanggal_perolehan,harga_perolehan,asal_perolehan,jenis_sarana,grup_pintasan) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    
    $imported = 0;
    try {
        db()->beginTransaction();
        while (($data = fgetcsv($file, 1000, ",")) !== FALSE) {
            // CSV columns: 0:Judul Buku, 1:Pengarang, 2:Penerbit, 3:Tahun Perolehan, 4:Klasifikasi Buku, 5:Jumlah, 6:Sumber Dana, 7:Harga
            $judul = sanitize($data[0] ?? '');
            if (!$judul) continue;
            $pengarang = sanitize($data[1] ?? '');
            $penerbit = sanitize($data[2] ?? '');
            $tahun_perolehan = sanitize($data[3] ?? date('Y'));
            $klasifikasi = sanitize($data[4] ?? '-');
            $jumlah = max(1, (int)($data[5] ?? 1));
            $sumber = sanitize($data[6] ?? 'BOS');
            $harga = floatval($data[7] ?? 0);
            
            $tgl_perolehan = $tahun_perolehan . '-01-01'; // Default date matching year
            $kode_baru = getNextKodeInventaris($kategoriId, $tahun_perolehan);
            
            $insertStmt->execute([
                $ruangId, $kategoriId, $judul, $kode_baru, $judul, $pengarang, $penerbit,
                $jumlah, $jumlah, $tgl_perolehan, $harga, $sumber, $klasifikasi, 'buku'
            ]);
            $imported++;
        }
        fclose($file);
        db()->commit();
        json_response(200, true, "Berhasil import $imported data buku");
    } catch (PDOException $e) {
        db()->rollBack();
        fclose($file);
        json_response(500, false, 'Gagal import: ' . $e->getMessage());
    }
}
