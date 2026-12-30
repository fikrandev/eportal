<?php
/**
 * E-Sarpras Kategori, Perbaikan, Penyusutan, Periodik, Laporan, Roles API
 * Combined into one file for efficiency
 */
require_once __DIR__ . '/../../../api/config.php';

require_once __DIR__ . '/auth_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$entity = $_GET['entity'] ?? '';
$action = $_GET['action'] ?? '';
$type = $_GET['type'] ?? '';

function global_kop_surat_path() {
    $global = trim((string) get_setting('kop_surat', ''));
    if ($global !== '') return $global;
    $legacy = trim((string) get_setting('sarpras_kop_surat', ''));
    return $legacy !== '' ? 'uploads/sarpras/kop/' . $legacy : '';
}

function global_kop_surat_url() {
    $path = global_kop_surat_path();
    if (!$path) return '';
    $clean = ltrim(str_replace('\\', '/', $path), '/');
    if (preg_match('/^https?:\/\//i', $path)) return $path;
    if (defined('BASE_URL')) return BASE_URL . $clean;
    return '../../../' . $clean;
}

function global_kepala_sekolah($default = '') {
    $value = trim((string) get_setting('kepala_sekolah', ''));
    if ($value !== '') return $value;
    return trim((string) get_setting('sarpras_kepala_sekolah', $default));
}

function global_kota($default = 'Surabaya') {
    $value = trim((string) get_setting('kota', ''));
    if ($value === '' || strcasecmp($value, 'Palu') === 0) {
        $value = trim((string) get_setting('sarpras_kota', ''));
    }
    if ($value === '' || strcasecmp($value, 'Palu') === 0) {
        $value = $default;
    }
    return strtoupper($value);
}

function report_clean_keterangan($value) {
    $text = trim((string)$value);
    if ($text === '') return '-';
    $text = preg_replace('/\(?\s*disalin\s*\)?/i', '', $text);
    $text = preg_replace('/\s{2,}/', ' ', trim((string)$text));
    return $text !== '' ? $text : '-';
}

switch ($entity) {
    case 'kategori': handleKategori($action); break;
    case 'perbaikan': handlePerbaikan($action); break;
    case 'penyusutan': handlePenyusutan($action); break;
    case 'periodik': handlePeriodik($action); break;
    case 'laporan': handleLaporan($action); break;
    case 'roles': handleRoles($action); break;
    case 'settings': handleSettings($action); break;
    case 'penghapusan': handlePenghapusan($action); break;
    case 'peminjaman': handlePeminjaman($action); break;
    default: json_response(400, false, 'Invalid entity');
}

// ==================== KATEGORI ====================
function handleKategori($action) {
    switch ($action) {
        case 'list':
            sp_auth();
            $stmt = db()->query("SELECT k.*, (SELECT COUNT(*) FROM sarpras WHERE kategori_id=k.id AND is_hapus=0) as jumlah_sarpras FROM kategori_sarpras k ORDER BY k.kode ASC, k.nama ASC");
            json_response(200, true, 'OK', $stmt->fetchAll());
            break;
        case 'create':
            $user = sp_auth(); sp_require_any($user, ['referensi_manage'], 'Akses ditolak');
            $d = get_input();
            try {
                db()->prepare("INSERT INTO kategori_sarpras (nama,kode,jenis,keterangan) VALUES (?,?,?,?)")->execute([sanitize($d['nama']??''), strtoupper(sanitize($d['kode']??'')), sanitize($d['jenis']??'sarana'), sanitize($d['keterangan']??'')]);
                json_response(201, true, 'Kategori ditambahkan');
            } catch (PDOException $e) { json_response(500, false, 'Error: '.$e->getMessage()); }
            break;
        case 'update':
            $user = sp_auth(); sp_require_any($user, ['referensi_manage'], 'Akses ditolak');
            $d = get_input();
            try {
                db()->prepare("UPDATE kategori_sarpras SET nama=?,kode=?,jenis=?,keterangan=? WHERE id=?")->execute([sanitize($d['nama']??''), strtoupper(sanitize($d['kode']??'')), sanitize($d['jenis']??'sarana'), sanitize($d['keterangan']??''), (int)($d['id']??0)]);
                json_response(200, true, 'Kategori diperbarui');
            } catch (PDOException $e) { json_response(500, false, 'Error: '.$e->getMessage()); }
            break;
        case 'delete':
            $user = sp_auth(); sp_require_any($user, ['referensi_manage'], 'Akses ditolak');
            $d = get_input();
            $id = (int)($d['id']??0);
            
            // Check active sarpras
            $cnt = db()->prepare("SELECT COUNT(*) as t FROM sarpras WHERE kategori_id=? AND is_hapus=0"); 
            $cnt->execute([$id]);
            if ($cnt->fetch()['t'] > 0) json_response(400, false, 'Kategori tidak dapat dihapus karena masih digunakan oleh item Sarpras yang aktif.');
            
            // Check master sarpras
            try {
                $cnt2 = db()->prepare("SELECT COUNT(*) as t FROM master_sarpras WHERE kategori_id=?"); 
                $cnt2->execute([$id]);
                if ($cnt2->fetch()['t'] > 0) json_response(400, false, 'Kategori tidak dapat dihapus karena masih digunakan di Data Master Sarpras.');
            } catch (Exception $e) {
                // Ignore if table doesn't exist
            }
            
            try {
                db()->beginTransaction();
                
                // Hard delete associated soft-deleted sarpras items to satisfy FK constraint
                db()->prepare("DELETE FROM sarpras WHERE kategori_id=? AND is_hapus=1")->execute([$id]);
                
                // Delete the category itself
                db()->prepare("DELETE FROM kategori_sarpras WHERE id=?")->execute([$id]);
                
                db()->commit();
                json_response(200, true, 'Kategori berhasil dihapus');
            } catch (PDOException $e) {
                db()->rollBack();
                json_response(400, false, 'Gagal menghapus kategori. Kategori ini terhubung ke data lain yang tidak bisa dihapus.');
            }
            break;
    }
}

// ==================== PERBAIKAN ====================
function sp_apply_perbaikan_condition($sid, $oldStatus, $newStatus, $oldQty, $newQty) {
    $st = db()->prepare("SELECT id, jumlah, kondisi_baik, kondisi_rusak_ringan, kondisi_rusak_berat, is_hapus FROM sarpras WHERE id = ? LIMIT 1");
    $st->execute([$sid]);
    $item = $st->fetch(PDO::FETCH_ASSOC);
    if (!$item) return;

    $totalJml = max(1, (int)$item['jumlah']);
    $baik = max(0, (int)$item['kondisi_baik']);
    $rr = max(0, (int)$item['kondisi_rusak_ringan']);
    $rb = max(0, (int)$item['kondisi_rusak_berat']);

    $activeRepairStatuses = ['Diajukan', 'Proses'];
    $wasRepair = in_array((string)$oldStatus, $activeRepairStatuses, true);
    $isRepair = in_array((string)$newStatus, $activeRepairStatuses, true);

    $qOld = max(1, min($totalJml, (int)($oldQty ?: $totalJml)));
    $qNew = max(1, min($totalJml, (int)($newQty ?: $totalJml)));

    if ($newStatus === 'Penghapusan') {
        // Jika seluruh jumlah dihapus (atau tidak ada pengurangan parsial), hilangkan barang dari ruang (is_hapus=1)
        if ($qNew >= $totalJml) {
            db()->prepare("UPDATE sarpras SET is_hapus = 1, tanggal_hapus = ?, kondisi_baik = 0, kondisi_rusak_ringan = 0, kondisi_rusak_berat = 0 WHERE id = ?")
                ->execute([date('Y-m-d'), $sid]);
        } else {
            // Hapus parsial: kurangi dari RR dulu, lalu RB, lalu Baik
            $rem = $qNew;
            $takeRR = min($rr, $rem); $rr -= $takeRR; $rem -= $takeRR;
            $takeRB = min($rb, $rem); $rb -= $takeRB; $rem -= $takeRB;
            $takeB = min($baik, $rem); $baik -= $takeB; $rem -= $takeB;
            $newJml = max(0, $totalJml - $qNew);
            if ($newJml <= 0) {
                db()->prepare("UPDATE sarpras SET is_hapus = 1, tanggal_hapus = ?, jumlah = 0, kondisi_baik = 0, kondisi_rusak_ringan = 0, kondisi_rusak_berat = 0 WHERE id = ?")
                    ->execute([date('Y-m-d'), $sid]);
            } else {
                db()->prepare("UPDATE sarpras SET jumlah = ?, kondisi_baik = ?, kondisi_rusak_ringan = ?, kondisi_rusak_berat = ? WHERE id = ?")
                    ->execute([$newJml, $baik, $rr, $rb, $sid]);
            }
        }
        return;
    }

    if (!$wasRepair && $isRepair) {
        // Masuk proses perbaikan: pindahkan dari Baik -> Rusak Ringan
        $shift = min($qNew, $baik);
        if ($shift > 0) {
            $baik -= $shift;
            $rr += $shift;
        }
        db()->prepare("UPDATE sarpras SET kondisi_baik = ?, kondisi_rusak_ringan = ?, kondisi_rusak_berat = ? WHERE id = ?")
            ->execute([$baik, $rr, $rb, $sid]);
    } elseif ($wasRepair && !$isRepair) {
        // Selesai atau Batal: kembalikan dari Rusak Ringan -> Baik
        $shift = min($qOld, $rr);
        if ($shift > 0) {
            $rr -= $shift;
            $baik += $shift;
        }
        db()->prepare("UPDATE sarpras SET kondisi_baik = ?, kondisi_rusak_ringan = ?, kondisi_rusak_berat = ? WHERE id = ?")
            ->execute([$baik, $rr, $rb, $sid]);
    } elseif ($wasRepair && $isRepair && $qOld !== $qNew) {
        // Jumlah unit diperbaiki berubah selama perbaikan berlangsung
        $diff = $qNew - $qOld;
        if ($diff > 0) {
            $shift = min($diff, $baik);
            $baik -= $shift;
            $rr += $shift;
        } else {
            $shift = min(abs($diff), $rr);
            $rr -= $shift;
            $baik += $shift;
        }
        db()->prepare("UPDATE sarpras SET kondisi_baik = ?, kondisi_rusak_ringan = ?, kondisi_rusak_berat = ? WHERE id = ?")
            ->execute([$baik, $rr, $rb, $sid]);
    }
}

function handlePerbaikan($action) {
    $user = sp_auth();
    sp_require_any($user, ['perbaikan_manage'], 'Akses ditolak');

    switch ($action) {
        case 'list':
            $status = $_GET['status'] ?? '';
            $where = "WHERE s.is_hapus = 0 AND p.status != 'Penghapusan'"; $params = [];
            $where .= sp_scope_where($user, 's', 'ruang_id');
            if ($status) { $where .= " AND p.status=?"; $params[] = $status; }
            $stmt = db()->prepare("SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, s.jumlah as sarpras_jumlah, r.nama as ruang_nama, u.nama_lengkap as pelapor FROM sarpras_perbaikan p JOIN sarpras s ON p.sarpras_id=s.id LEFT JOIN ruang r ON s.ruang_id=r.id LEFT JOIN users u ON p.updated_by=u.id $where ORDER BY p.created_at DESC");
            $stmt->execute($params);
            json_response(200, true, 'OK', $stmt->fetchAll());
            break;
        case 'create':
            $d = get_input();
            $sid = (int)($d['sarpras_id']??0);
            $status = sanitize($d['status']??'Diajukan');
            if ($status === 'Dibatalkan') $status = 'Batal';
            if (!$sid) json_response(400, false, 'ID Barang tidak valid');

            $stS = db()->prepare("SELECT jumlah FROM sarpras WHERE id = ? LIMIT 1");
            $stS->execute([$sid]);
            $maxQty = max(1, (int)($stS->fetchColumn() ?: 1));
            $reqQty = isset($d['jumlah']) && (int)$d['jumlah'] > 0 ? min($maxQty, (int)$d['jumlah']) : ($status === 'Penghapusan' ? $maxQty : 1);
            
            try {
                $stmt = db()->prepare("INSERT INTO sarpras_perbaikan (sarpras_id,tanggal,tanggal_selesai,deskripsi,biaya,jumlah,vendor,no_spk,status,alasan_batal,catatan,updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
                $stmt->execute([
                    $sid, 
                    !empty($d['tanggal']) ? $d['tanggal'] : date('Y-m-d'), 
                    !empty($d['tanggal_selesai']) ? $d['tanggal_selesai'] : ($status === 'Selesai' ? date('Y-m-d') : null), 
                    sanitize($d['deskripsi']??''), 
                    floatval($d['biaya']??0),
                    $reqQty,
                    sanitize($d['vendor']??''), 
                    sanitize($d['no_spk']??''), 
                    $status, 
                    sanitize($d['alasan_batal']??''), 
                    sanitize($d['catatan']??''), 
                    $user['user_id']
                ]);
                $newId = db()->lastInsertId();
                processBuktiBayar($newId);
                
                // Add to Log
                db()->prepare("INSERT INTO sarpras_perbaikan_log (perbaikan_id, tanggal, status, catatan, updated_by) VALUES (?,?,?,?,?)")->execute([
                    $newId,
                    !empty($d['tanggal']) ? $d['tanggal'] : date('Y-m-d'),
                    $status,
                    sanitize($d['catatan']??'Baru diajukan'),
                    $user['user_id']
                ]);

                // Otomatis sinkron kondisi sarpras (Baik <-> Rusak Ringan, atau Penghapusan -> hilang dari ruang)
                sp_apply_perbaikan_condition($sid, '', $status, 0, $reqQty);

                try {
                    $stItem = db()->prepare("SELECT s.nama, r.nama AS ruang_nama, pj.user_id AS pj_user_id FROM sarpras s LEFT JOIN ruang r ON s.ruang_id = r.id LEFT JOIN sarpras_pj pj ON r.pj_id = pj.id WHERE s.id = ? LIMIT 1");
                    $stItem->execute([$sid]);
                    $item = $stItem->fetch(PDO::FETCH_ASSOC);
                    $targets = notif_resolve_module_managers('e-sarpras', (int)($user['user_id'] ?? 0));
                    if (!empty($item['pj_user_id']) && (int)$item['pj_user_id'] !== (int)($user['user_id'] ?? 0)) {
                        $targets[] = (int)$item['pj_user_id'];
                    }
                    if (!empty($targets)) {
                        $namaBarang = $item['nama'] ?? 'Sarpras';
                        $ruangTxt = !empty($item['ruang_nama']) ? " ({$item['ruang_nama']})" : '';
                        notif_emit_safe([
                            'title' => "🔧 Pengajuan Perbaikan Sarpras ({$status})",
                            'message' => "{$namaBarang}{$ruangTxt} tercatat dengan status {$status}." . (!empty($d['deskripsi']) ? "\nKet: " . sanitize($d['deskripsi']) : ''),
                            'link_url' => 'modules/e-sarpras/#/perbaikan',
                            'link_label' => 'Lihat Perbaikan',
                            'source_module' => 'e-sarpras',
                            'send_modal' => 0,
                            'send_push' => 1
                        ], array_values(array_unique($targets)), [], (int)($user['user_id'] ?? 0) ?: null);
                    }
                } catch (Exception $ex) {}
                
                json_response(201, true, 'Perbaikan dicatat', ['id' => $newId]);
            } catch (PDOException $e) { json_response(500, false, 'Error Simpan: '.$e->getMessage()); }
            break;
        case 'update':
            $d = get_input();
            $id = (int)($d['id']??0);
            $status = sanitize($d['status']??'Diajukan');
            if ($status === 'Dibatalkan') $status = 'Batal';
            if (!$id) json_response(400, false, 'ID Perbaikan tidak valid');

            $oldSt = db()->prepare("SELECT sarpras_id, status, jumlah FROM sarpras_perbaikan WHERE id = ? LIMIT 1");
            $oldSt->execute([$id]);
            $oldRow = $oldSt->fetch(PDO::FETCH_ASSOC);
            if (!$oldRow) json_response(404, false, 'Data perbaikan tidak ditemukan');
            $sid = (int)($d['sarpras_id'] ?: $oldRow['sarpras_id']);
            $oldStatus = (string)$oldRow['status'];
            $oldQty = max(1, (int)($oldRow['jumlah'] ?: 1));
            $stS = db()->prepare("SELECT jumlah FROM sarpras WHERE id = ? LIMIT 1");
            $stS->execute([$sid]);
            $maxQty = max(1, (int)($stS->fetchColumn() ?: 1));
            $newQty = isset($d['jumlah']) && (int)$d['jumlah'] > 0 ? min($maxQty, (int)$d['jumlah']) : ($status === 'Penghapusan' ? $maxQty : $oldQty);
            
            try {
                $stmt = db()->prepare("UPDATE sarpras_perbaikan SET tanggal=?,tanggal_selesai=?,deskripsi=?,biaya=?,jumlah=?,vendor=?,no_spk=?,status=?,alasan_batal=?,catatan=?,updated_by=? WHERE id=?");
                $stmt->execute([
                    !empty($d['tanggal']) ? $d['tanggal'] : date('Y-m-d'), 
                    !empty($d['tanggal_selesai']) ? $d['tanggal_selesai'] : ($status === 'Selesai' ? date('Y-m-d') : null), 
                    sanitize($d['deskripsi']??''), 
                    floatval($d['biaya']??0),
                    $newQty,
                    sanitize($d['vendor']??''), 
                    sanitize($d['no_spk']??''), 
                    $status, 
                    sanitize($d['alasan_batal']??''), 
                    sanitize($d['catatan']??''), 
                    $user['user_id'], 
                    $id
                ]);
                processBuktiBayar($id);
                
                // Add to Log
                db()->prepare("INSERT INTO sarpras_perbaikan_log (perbaikan_id, tanggal, status, catatan, updated_by) VALUES (?,?,?,?,?)")->execute([
                    $id,
                    !empty($d['tanggal']) ? $d['tanggal'] : date('Y-m-d'),
                    $status,
                    sanitize($d['catatan']??'Update status'),
                    $user['user_id']
                ]);

                // Otomatis sinkron kondisi sarpras (Baik <-> Rusak Ringan, atau Penghapusan -> hilang dari ruang)
                sp_apply_perbaikan_condition($sid, $oldStatus, $status, $oldQty, $newQty);

                try {
                    $stItem = db()->prepare("SELECT s.nama, r.nama AS ruang_nama, pj.user_id AS pj_user_id FROM sarpras_perbaikan pb JOIN sarpras s ON pb.sarpras_id = s.id LEFT JOIN ruang r ON s.ruang_id = r.id LEFT JOIN sarpras_pj pj ON r.pj_id = pj.id WHERE pb.id = ? LIMIT 1");
                    $stItem->execute([$id]);
                    $item = $stItem->fetch(PDO::FETCH_ASSOC);
                    $targets = notif_resolve_module_managers('e-sarpras', (int)($user['user_id'] ?? 0));
                    if (!empty($item['pj_user_id']) && (int)$item['pj_user_id'] !== (int)($user['user_id'] ?? 0)) {
                        $targets[] = (int)$item['pj_user_id'];
                    }
                    if (!empty($targets)) {
                        $namaBarang = $item['nama'] ?? 'Sarpras';
                        notif_emit_safe([
                            'title' => "🛠️ Update Status Perbaikan ({$status})",
                            'message' => "Perbaikan {$namaBarang} diperbarui menjadi status: {$status}.",
                            'link_url' => 'modules/e-sarpras/#/perbaikan',
                            'link_label' => 'Lihat Perbaikan',
                            'source_module' => 'e-sarpras',
                            'send_modal' => 0,
                            'send_push' => 1
                        ], array_values(array_unique($targets)), [], (int)($user['user_id'] ?? 0) ?: null);
                    }
                } catch (Exception $ex) {}
                
                json_response(200, true, 'Perbaikan diperbarui');
            } catch (PDOException $e) { json_response(500, false, 'Error Update: '.$e->getMessage()); }
            break;
        case 'delete':
            $d = get_input();
            db()->prepare("DELETE FROM sarpras_perbaikan WHERE id=?")->execute([(int)($d['id']??0)]);
            db()->prepare("DELETE FROM sarpras_perbaikan_log WHERE perbaikan_id=?")->execute([(int)($d['id']??0)]);
            json_response(200, true, 'Perbaikan dihapus');
            break;
        case 'log':
            $id = (int)($_GET['id'] ?? 0);
            $stmt = db()->prepare("SELECT l.*, u.nama_lengkap as updated_by_name FROM sarpras_perbaikan_log l LEFT JOIN users u ON l.updated_by = u.id WHERE l.perbaikan_id = ? ORDER BY l.created_at DESC");
            $stmt->execute([$id]);
            json_response(200, true, 'OK', $stmt->fetchAll());
            break;
    }
}

function processBuktiBayar($id) {
    if (!isset($_FILES['bukti_bayar']) || $_FILES['bukti_bayar']['error'] !== UPLOAD_ERR_OK) return;
    $file = $_FILES['bukti_bayar'];
    if (!is_uploaded_file($file['tmp_name']) || (int)$file['size'] > 10 * 1024 * 1024) return;
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg','jpeg','png','pdf'], true)) return;

    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = $finfo ? finfo_file($finfo, $file['tmp_name']) : '';
    if ($finfo) finfo_close($finfo);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'application/pdf'], true)) return;
    
    $dir = UPLOAD_DIR . 'sarpras/bukti_bayar/';
    if (!is_dir($dir)) mkdir($dir, 0777, true);
    
    $oldStmt = db()->prepare("SELECT bukti_bayar FROM sarpras_perbaikan WHERE id=?");
    $oldStmt->execute([$id]);
    $oldFile = $oldStmt->fetchColumn();

    $filename = 'bukti_' . (int)$id . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    if (move_uploaded_file($file['tmp_name'], $dir . $filename)) {
        if (!empty($oldFile)) {
            safe_unlink_in_dir('uploads/sarpras/bukti_bayar/' . basename((string)$oldFile), 'uploads/sarpras/bukti_bayar');
        }
        db()->prepare("UPDATE sarpras_perbaikan SET bukti_bayar=? WHERE id=?")->execute([$filename, $id]);
    }
}

// ==================== PENYUSUTAN ====================
function handlePenyusutan($action) {
    $user = sp_auth();
    sp_require_any($user, ['report_view'], 'Akses ditolak');

    switch ($action) {
        case 'list':
        case 'excel':
        case 'pdf':
            $bulan = (int)($_GET['bulan'] ?? date('n'));
            $tahun = (int)($_GET['tahun'] ?? date('Y'));
            
            $stmt = db()->query("
                SELECT s.id, s.kode_inventaris, s.nama as sarpras_nama, s.tanggal_perolehan as tahun_perolehan, 
                       s.harga_perolehan, s.jumlah, s.masa_manfaat_tahun,
                       k.nama as kategori_nama, r.nama as ruang_nama
                FROM sarpras s 
                JOIN kategori_sarpras k ON s.kategori_id=k.id 
                LEFT JOIN ruang r ON s.ruang_id=r.id 
                WHERE s.is_hapus=0
                " . sp_scope_where($user, 's', 'ruang_id') . "
                ORDER BY s.nama
            ");
            $items = $stmt->fetchAll();
            $results = [];
            
            $t_perolehan = 0; $t_beban = 0; $t_akumulasi = 0; $t_buku = 0;
            
            foreach ($items as $item) {
                // Harga Dasar
                $hargaTotal = floatval($item['harga_perolehan']) * intval($item['jumlah']);
                if ($hargaTotal <= 0) continue; // Skip jika tidak ada harga
                
                $masaTahun = intval($item['masa_manfaat_tahun'] ?? 0);
                $thnBeli = (int)date('Y', strtotime($item['tahun_perolehan'] ?? $tahun));
                
                $totalBulanManfaat = $masaTahun * 12;
                $bebanBulanan = ($totalBulanManfaat > 0) ? ($hargaTotal / $totalBulanManfaat) : 0;
                
                // Selisih bulan dari Jan (Tahun Beli) ke Bulan (Tahun Filter)
                $bulanBerlalu = (($tahun - $thnBeli) * 12) + ($bulan - 1);
                
                if ($bulanBerlalu < 0) {
                    $akumulasi = 0; $bebanBulanIni = 0; $nilaiBuku = $hargaTotal;
                } else if ($bulanBerlalu >= $totalBulanManfaat) {
                    $akumulasi = $hargaTotal; $bebanBulanIni = 0; $nilaiBuku = 0;
                } else {
                    $akumulasi = $bebanBulanan * $bulanBerlalu;
                    $bebanBulanIni = $bebanBulanan;
                    $nilaiBuku = $hargaTotal - $akumulasi;
                }
                
                $bebanBulanIni = round($bebanBulanIni); $akumulasi = round($akumulasi); $nilaiBuku = round($nilaiBuku);
                if ($nilaiBuku < 0) $nilaiBuku = 0;
                
                $t_perolehan += $hargaTotal; $t_beban += $bebanBulanIni; $t_akumulasi += $akumulasi; $t_buku += $nilaiBuku;
                
                $results[] = [
                    'sarpras_nama' => $item['sarpras_nama'],
                    'kode_inventaris' => $item['kode_inventaris'],
                    'kategori_nama' => $item['kategori_nama'],
                    'ruang_nama' => $item['ruang_nama'] ?? 'Gudang',
                    'tahun_perolehan' => $thnBeli,
                    'masa_manfaat_tahun' => $masaTahun,
                    'nilai_perolehan' => $hargaTotal,
                    'beban_penyusutan' => $bebanBulanIni,
                    'akumulasi_penyusutan' => $akumulasi,
                    'nilai_buku' => $nilaiBuku
                ];
            }
            
            if ($action === 'list') {
                json_response(200, true, 'OK', ['items' => $results, 'summary' => ['total_item' => count($results), 'total_perolehan' => $t_perolehan, 'total_beban' => $t_beban, 'total_akumulasi' => $t_akumulasi, 'total_nilai_buku' => $t_buku], 'bulan' => $bulan, 'tahun' => $tahun]);
            } else {
                $school_name = get_setting('nama_sekolah', 'Sekolah');
                $school_kepala = global_kepala_sekolah('.............................');
                $school_waka = get_setting('sarpras_waka_sarpras', '.............................');
                $kopSurat = global_kop_surat_path();
                $months = ['','Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
                $periodStr = strtoupper($months[$bulan]) . ' ' . $tahun;

                $isExcel = ($action === 'excel');
                if ($isExcel) {
                    header("Content-Type: application/vnd.ms-excel");
                    header("Content-Disposition: attachment; filename=\"Laporan_Penyusutan_{$bulan}_{$tahun}.xls\"");
                }

                $css = '
                <style>
                    * { margin:0; padding:0; box-sizing:border-box; }
                    body { font-family: "Times New Roman", Times, serif; font-size: 10pt; color: #000; padding: 20px; background: white; line-height: 1.3; }
                    .kop-surat { width: 100%; padding-bottom: 10px; margin-bottom: 20px; text-align: center; }
                    .kop-surat img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }
                    .header { width: 100%; text-align: center; margin-bottom: 20px; }
                    .header h1 { font-size: 14pt; margin: 0; text-transform: uppercase; }
                    .header p { font-size: 11pt; margin: 5px 0 0; font-weight: bold; }
                    .title { text-align: center; margin-bottom: 20px; text-decoration: underline; font-weight: bold; font-size: 12pt; text-transform: uppercase; }
                    table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                    th, td { border: 1px solid #000; padding: 5px 8px; }
                    th { background: #f0f0f0; text-transform: uppercase; font-size: 9pt; }
                    .right { text-align: right; }
                    .center { text-align: center; }
                    .bold { font-weight: bold; }
                    .ttd-wrapper { display: flex; justify-content: space-between; margin-top: 40px; page-break-inside: avoid; }
                    .ttd { text-align: center; width: 250px; }
                    .ttd .label { margin-bottom: 70px; font-weight: bold; }
                    .ttd .nama { font-weight: bold; text-decoration: underline; }
                    .footer-note { font-style: italic; font-size: 9pt; color: #333; margin-top: 10px; }
                    @media print { .btn-print { display:none; } @page { margin: 10mm; } }
                    .btn-print { position:fixed; top:20px; right:20px; background:#1e293b; color:white; border:none; padding:10px 20px; border-radius:6px; cursor:pointer; }
                </style>';

                echo "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Laporan Penyusutan</title>{$css}</head><body>";
                if (!$isExcel) echo '<button class="btn-print" onclick="window.print()">Cetak Laporan</button>';
                
                if ($kopSurat) {
                    echo '<div class="kop-surat"><img src="' . htmlspecialchars(global_kop_surat_url()) . '" onerror="this.style.display=\'none\'"></div>';
                }
                
                echo "<div class='header'><h1>" . htmlspecialchars($school_name) . "</h1><p>E-SARPRAS — SISTEM INFORMASI SARANA & PRASARANA</p></div>";
                echo "<div class='title'>LAPORAN PENYUSUTAN ASET TETAP BERJALAN<br>PERIODE {$periodStr}</div>";

                echo "<table><thead><tr>
                    <th>No</th><th>Kode Inventaris</th><th>Nama Barang</th>
                    <th>Thn Beli</th><th>Nilai Perolehan</th>
                    <th>Beban Bulanan</th><th>Akumulasi</th><th>Nilai Buku</th>
                </tr></thead><tbody>";

                foreach($results as $i=>$r) {
                    echo "<tr>
                        <td class='center'>".($i+1)."</td>
                        <td class='center'>{$r['kode_inventaris']}</td>
                        <td>{$r['sarpras_nama']}</td>
                        <td class='center'>{$r['tahun_perolehan']}</td>
                        <td class='right'>".number_format($r['nilai_perolehan'],0,',','.')."</td>
                        <td class='right'>".number_format($r['beban_penyusutan'],0,',','.')."</td>
                        <td class='right'>".number_format($r['akumulasi_penyusutan'],0,',','.')."</td>
                        <td class='right' style='font-weight:bold'>".number_format($r['nilai_buku'],0,',','.')."</td>
                    </tr>";
                }

                echo "</tbody><tfoot><tr class='bold' style='background:#f0f0f0'>
                    <td colspan='4' class='center'>TOTAL KESELURUHAN</td>
                    <td class='right'>".number_format($t_perolehan,0,',','.')."</td>
                    <td class='right'>".number_format($t_beban,0,',','.')."</td>
                    <td class='right'>".number_format($t_akumulasi,0,',','.')."</td>
                    <td class='right'>".number_format($t_buku,0,',','.')."</td>
                </tr></tfoot></table>";

                echo '<div class="ttd-wrapper">';
                echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>WAKA. SARANA PRASARANA</div><div class="nama">'.$school_waka.'</div></div>';
                echo '  <div class="ttd"><div class="label">'.global_kota().', '.date('d F Y').'<br>MENGETAHUI,<br>KEPALA SEKOLAH</div><div class="nama">'.$school_kepala.'</div></div>';
                echo '</div>';
                
                echo '<p class="footer-note">Data telah diperbarui pertanggal ' . date('d F Y') . '</p>';

                if (!$isExcel) echo "<script>window.print();</script>";
                echo "</body></html>";
                exit;
            }
            break;
    }
}

// ==================== PERIODIK ====================
function handlePeriodik($action) {
    $user = sp_auth();
    sp_require_any($user, ['sarpras_manage'], 'Akses ditolak');

    switch ($action) {
        case 'list':
            $periode = $_GET['periode'] ?? '';
            $tahun = (int)($_GET['tahun'] ?? date('Y'));
            $params = [$tahun];
            $periodeWhere = '';
            if ($periode) { $periodeWhere = " AND sp.periode=?"; $params[] = $periode; }
            
            $where = "WHERE s.is_hapus=0" . sp_scope_where($user, 's', 'ruang_id');
            $stmt = db()->prepare("SELECT s.id, s.nama, s.kode_inventaris, s.jumlah, s.kondisi_baik, s.kondisi_rusak_ringan, s.kondisi_rusak_berat, r.nama as ruang_nama, sp.id as periodik_id, sp.periode, sp.kondisi_baik as p_baik, sp.kondisi_rusak_ringan as p_rr, sp.kondisi_rusak_berat as p_rb, sp.catatan as p_catatan
                FROM sarpras s 
                LEFT JOIN ruang r ON s.ruang_id=r.id 
                LEFT JOIN sarpras_periodik sp ON sp.sarpras_id=s.id AND sp.tahun=? $periodeWhere
                $where
                ORDER BY r.nama, s.nama");
            $stmt->execute($params);
            json_response(200, true, 'OK', $stmt->fetchAll());
            break;
            
        case 'save':
            $d = get_input();
            $items = $d['items'] ?? [];
            $periode = sanitize($d['periode'] ?? '');
            $tahun = (int)($d['tahun'] ?? date('Y'));
            if (!in_array($periode, ['Q1','Q2','Q3','Q4'])) json_response(400, false, 'Periode tidak valid');
            foreach ($items as $item) {
                db()->prepare("INSERT INTO sarpras_periodik (sarpras_id,periode,tahun,kondisi_baik,kondisi_rusak_ringan,kondisi_rusak_berat,catatan,updated_by) VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE kondisi_baik=VALUES(kondisi_baik), kondisi_rusak_ringan=VALUES(kondisi_rusak_ringan), kondisi_rusak_berat=VALUES(kondisi_rusak_berat), catatan=VALUES(catatan), updated_by=VALUES(updated_by)")->execute([(int)$item['sarpras_id'], $periode, $tahun, (int)($item['kondisi_baik']??0), (int)($item['kondisi_rusak_ringan']??0), (int)($item['kondisi_rusak_berat']??0), sanitize($item['catatan']??''), $user['user_id']]);
                db()->prepare("UPDATE sarpras SET kondisi_baik=?, kondisi_rusak_ringan=?, kondisi_rusak_berat=? WHERE id=?")->execute([(int)($item['kondisi_baik']??0), (int)($item['kondisi_rusak_ringan']??0), (int)($item['kondisi_rusak_berat']??0), (int)$item['sarpras_id']]);
            }
            json_response(200, true, "Data periodik disimpan");
            break;
    }
}


// ==================== ROLES ====================
function handleRoles($action) {
    $user = sp_auth();
    sp_require_any($user, ['roles_manage'], 'Akses ditolak');
    
    switch ($action) {
        case 'list_roles': // Get all custom roles
            $stmt = db()->query("SELECT r.*, (SELECT GROUP_CONCAT(permission_key) FROM sarpras_role_permissions WHERE role_id=r.id) as permissions FROM sarpras_roles_def r ORDER BY r.is_locked DESC, r.nama ASC");
            json_response(200, true, 'OK', $stmt->fetchAll());
            break;

        case 'save_role': // Create/Update custom role
            $d = get_input();
            $id = (int)($d['id'] ?? 0);
            $nama = sanitize($d['nama'] ?? '');
            $perms = $d['permissions'] ?? []; // Array of keys

            if (!$nama) json_response(400, false, 'Nama role wajib diisi');

            try {
                db()->beginTransaction();
                if ($id > 0) {
                    $stmt = db()->prepare("UPDATE sarpras_roles_def SET nama=?, deskripsi=? WHERE id=? AND is_locked=0");
                    $stmt->execute([$nama, sanitize($d['deskripsi']??''), $id]);
                } else {
                    $stmt = db()->prepare("INSERT INTO sarpras_roles_def (nama, deskripsi) VALUES (?,?)");
                    $stmt->execute([$nama, sanitize($d['deskripsi']??'')]);
                    $id = db()->lastInsertId();
                }

                // Sync permissions
                db()->prepare("DELETE FROM sarpras_role_permissions WHERE role_id=?")->execute([$id]);
                $stmt_p = db()->prepare("INSERT INTO sarpras_role_permissions (role_id, permission_key) VALUES (?,?)");
                foreach ($perms as $p) {
                    $stmt_p->execute([$id, sanitize($p)]);
                }

                db()->commit();
                json_response(200, true, 'Role berhasil disimpan');
            } catch (Exception $e) { if(db()->inTransaction()) db()->rollBack(); json_response(500, false, $e->getMessage()); }
            break;

        case 'delete_role':
            $id = (int)(get_input()['id'] ?? 0);
            $check = db()->prepare("SELECT is_locked FROM sarpras_roles_def WHERE id=?"); $check->execute([$id]);
            if ($check->fetchColumn()) json_response(400, false, 'Role sistem tidak dapat dihapus');
            db()->prepare("DELETE FROM sarpras_roles_def WHERE id=?")->execute([$id]);
            json_response(200, true, 'Role dihapus');
            break;

        case 'accounts_list': // List users with their sarpras access
            $stmt = db()->query("
                SELECT u.id, u.username, u.nama_lengkap, u.nik, u.role as portal_role, 
                       sr.role as sarpras_role_legacy, sr.custom_role_id, rd.nama as custom_role_nama,
                       (SELECT GROUP_CONCAT(DISTINCT nama SEPARATOR ', ') FROM sarpras_pj WHERE user_id = u.id) as pj_name
                FROM users u 
                LEFT JOIN sarpras_roles sr ON u.id = sr.user_id 
                LEFT JOIN sarpras_roles_def rd ON sr.custom_role_id = rd.id
                WHERE u.status = 1 AND u.role NOT IN ('siswa', 'orangtua')
                ORDER BY u.nama_lengkap ASC
            ");
            json_response(200, true, 'OK', $stmt->fetchAll());
            break;

        case 'assign_account': // Assign role to user
            $d = get_input();
            $uid = (int)($d['user_id'] ?? 0);
            $rid = (int)($d['role_id'] ?? 0); // custom_role_id
            if ($uid <= 0) json_response(400, false, 'User tidak valid');

            if ($rid <= 0) {
                db()->prepare("DELETE FROM sarpras_roles WHERE user_id=?")->execute([$uid]);
                json_response(200, true, 'Akses user berhasil dicabut');
            }

            $stmtU = db()->prepare("SELECT id FROM users WHERE id = ? AND status = 1 LIMIT 1");
            $stmtU->execute([$uid]);
            if (!$stmtU->fetchColumn()) {
                json_response(404, false, 'Akun pengguna tidak aktif atau tidak ditemukan.');
            }
             
            // Get base role name from def
            $stmt_r = db()->prepare("
                SELECT rd.nama, GROUP_CONCAT(rp.permission_key) as permissions
                FROM sarpras_roles_def rd
                LEFT JOIN sarpras_role_permissions rp ON rp.role_id = rd.id
                WHERE rd.id=?
                GROUP BY rd.id, rd.nama
            ");
            $stmt_r->execute([$rid]);
            $roleRow = $stmt_r->fetch();
            $rname = $roleRow['nama'] ?? '';
            if (!$rname) json_response(404, false, 'Role tidak ditemukan');
            $rolePermissions = sp_normalize_permissions(explode(',', (string) ($roleRow['permissions'] ?? '')), false);
            $base_role = sp_has_any(['permissions' => $rolePermissions], ['roles_manage', 'settings_manage']) ? 'admin_sarpras' : 'operator_sarpras';

            db()->prepare("INSERT INTO sarpras_roles (user_id, custom_role_id, role) VALUES (?,?,?) ON DUPLICATE KEY UPDATE custom_role_id=?, role=?")
              ->execute([$uid, $rid, $base_role, $rid, $base_role]);
            json_response(200, true, 'Akses user berhasil diperbarui');
            break;

        case 'generate_pj_accounts':
            // 1. Get PJs who don't have accounts linked
            $stmt = db()->query("SELECT * FROM sarpras_pj WHERE user_id IS NULL OR user_id = 0");
            $pjs = $stmt->fetchAll();
            $count = 0;
            $logs = [];

            // Get PJ Role ID
            $pj_role_id = db()->query("SELECT id FROM sarpras_roles_def WHERE nama='Penanggung Jawab Ruangan'")->fetchColumn();
            if (!$pj_role_id) json_response(400, false, 'Role Penanggung Jawab tidak ditemukan. Jalankan migrasi.');

            foreach ($pjs as $pj) {
                // Generate username: pj_ + name sanitized
                $username = 'pj_' . strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $pj['nama']));
                // Check if username exists, if so append unique
                $check = db()->prepare("SELECT COUNT(*) FROM users WHERE username=?"); $check->execute([$username]);
                if ($check->fetchColumn() > 0) $username .= rand(10, 99);

                $password = '12345678';
                $hash = password_hash($password, PASSWORD_BCRYPT);

                try {
                    db()->beginTransaction();
                    // Insert into portal users
                    $stmt_u = db()->prepare("INSERT INTO users (username, password, nama_lengkap, role, status) VALUES (?,?,?,?,?)");
                    $stmt_u->execute([$username, $hash, $pj['nama'], 'guru', 1]);
                    $new_uid = db()->lastInsertId();

                    // Link to sarpras_pj
                    db()->prepare("UPDATE sarpras_pj SET user_id=? WHERE id=?")->execute([$new_uid, $pj['id']]);

                    // Assign role
                    db()->prepare("INSERT INTO sarpras_roles (user_id, custom_role_id, role) VALUES (?,?,?)")
                      ->execute([$new_uid, $pj_role_id, 'operator_sarpras']);

                    db()->commit();
                    $count++;
                    $logs[] = "{$pj['nama']} -> User: $username / Pass: $password";
                } catch (Exception $e) { if(db()->inTransaction()) db()->rollBack(); }
            }
            json_response(200, true, "Berhasil membuat $count akun otomatis.", $logs);
            break;
    }
}

// ==================== PRINT HTML LAPORAN ====================
function handlePrintLaporan($type) {
    if ($type === 'perbaikan-log') {
        $start = $_GET['start'] ?? date('Y-m-01');
        $end = $_GET['end'] ?? date('Y-m-d');
        $stmt = db()->prepare("SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris FROM sarpras_perbaikan p JOIN sarpras s ON p.sarpras_id=s.id WHERE p.tanggal BETWEEN ? AND ? ORDER BY p.tanggal ASC");
        $stmt->execute([$start, $end]);
        $data = $stmt->fetchAll();
        
        $school = get_setting('nama_sekolah', 'E-Portal Sekolah');
        $kopSurat = global_kop_surat_path();
        
        $tbody = ''; $total = 0;
        foreach($data as $i=>$r) {
            $total += floatval($r['biaya']);
            $tbody .= "<tr><td style='text-align:center'>".($i+1)."</td><td>{$r['tanggal']}</td><td>{$r['sarpras_nama']} ({$r['kode_inventaris']})</td><td>{$r['deskripsi']}</td><td style='text-align:right'>Rp ".number_format($r['biaya'],0,',','.')."</td><td style='text-align:center'>{$r['status']}</td></tr>";
        }
        
        echo "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Log Perbaikan</title>
        <style>
            @page { size: A4; margin: 15mm 20mm; }
            body { font-family: 'Times New Roman', serif; font-size: 12pt; color: #000; margin: 0; padding: 20px; }
            .kop-img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }
            .kop-line { margin-bottom: 20px; padding-bottom: 5px; }
            table.data { width: 100%; border-collapse: collapse; margin-top: 15px; }
            table.data th, table.data td { border: 1px solid #000; padding: 6px 8px; font-size: 11pt; }
            table.data th { background: #f0f0f0; }
            @media print { body { padding: 0; } }
        </style></head><body>";
        
        if ($kopSurat) {
            echo "<div class='kop-line'><img class='kop-img' src='" . htmlspecialchars(global_kop_surat_url()) . "' onerror=\"this.style.display='none'\"></div>";
        } else {
            echo "<div class='kop-line' style='text-align:center'><h2 style='margin:0'>{$school}</h2><p style='margin:5px 0'>Laporan Riwayat Perbaikan</p></div>";
        }
        
        echo "<h3 style='text-align:center; margin:20px 0'>LAPORAN RIWAYAT PERBAIKAN</h3>";
        echo "<p>Periode: {$start} s/d {$end}</p>";
        echo "<table class='data'><thead><tr><th>No</th><th>Tanggal</th><th>Barang</th><th>Deskripsi</th><th>Biaya</th><th>Status</th></tr></thead><tbody>{$tbody}</tbody>";
        echo "<tfoot><tr style='font-weight:bold'><td colspan='4' style='text-align:right'>TOTAL BIAYA</td><td style='text-align:right'>Rp ".number_format($total,0,',','.')."</td><td></td></tr></tfoot></table>";
        echo "<script>window.print();</script></body></html>";
        exit;
        
    } elseif ($type === 'berita-acara') {
        $id = (int)($_GET['id'] ?? 0);
        $baId = (int)($_GET['ba_id'] ?? 0);
        
        $items = [];
        $nomorBa = '................';
        $tanggalDoc = date('Y-m-d');
        
        if ($baId) {
            $stmt = db()->prepare("SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, s.jumlah, ba.nomor_ba, ba.tanggal_ba FROM sarpras_perbaikan p JOIN sarpras s ON p.sarpras_id=s.id JOIN sarpras_berita_acara ba ON p.berita_acara_id=ba.id WHERE p.berita_acara_id=?");
            $stmt->execute([$baId]);
            $items = $stmt->fetchAll();
            if (empty($items)) die("Data Berita Acara tidak ditemukan");
            $nomorBa = $items[0]['nomor_ba'];
            $tanggalDoc = $items[0]['tanggal_ba'];
        } else {
            $stmt = db()->prepare("SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, s.jumlah FROM sarpras_perbaikan p JOIN sarpras s ON p.sarpras_id=s.id WHERE p.id=?");
            $stmt->execute([$id]);
            $r = $stmt->fetch();
            if (!$r) die("Data tidak ditemukan");
            $items = [$r];
            $tanggalDoc = $r['tanggal'];
        }

        $school = get_setting('nama_sekolah', 'E-Portal Sekolah');
        $kopSurat = global_kop_surat_path();
        $kepalaSekolah = global_kepala_sekolah('.............................');
        $wakaSarpras = get_setting('sarpras_waka_sarpras', '.............................');
        
        // Terbilang tanggal
        $tgl = strtotime($tanggalDoc);
        $hariArr = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
        $bulanArr = ['','Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
        $hariNama = $hariArr[date('w', $tgl)];
        $tanggalNum = date('j', $tgl);
        $bulanNama = $bulanArr[(int)date('n', $tgl)];
        $tahunNum = date('Y', $tgl);
        
        $terbilangArr = ['','Satu','Dua','Tiga','Empat','Lima','Enam','Tujuh','Delapan','Sembilan','Sepuluh',
            'Sebelas','Dua Belas','Tiga Belas','Empat Belas','Lima Belas','Enam Belas','Tujuh Belas',
            'Delapan Belas','Sembilan Belas','Dua Puluh','Dua Puluh Satu','Dua Puluh Dua','Dua Puluh Tiga',
            'Dua Puluh Empat','Dua Puluh Lima','Dua Puluh Enam','Dua Puluh Tujuh','Dua Puluh Delapan',
            'Dua Puluh Sembilan','Tiga Puluh','Tiga Puluh Satu'];
        $tglTerbilang = $terbilangArr[$tanggalNum] ?? $tanggalNum;
        
        function terbilangTahun($tahun) {
            $ribuan = floor($tahun / 1000);
            $sisa = $tahun - ($ribuan * 1000);
            $ratusan = floor($sisa / 100);
            $sisa2 = $sisa - ($ratusan * 100);
            $puluhan = floor($sisa2 / 10);
            $satuan = $sisa2 % 10;
            $arr = ['','Satu','Dua','Tiga','Empat','Lima','Enam','Tujuh','Delapan','Sembilan'];
            $result = '';
            if ($ribuan == 2) $result .= 'Dua Ribu ';
            elseif ($ribuan == 1) $result .= 'Seribu ';
            if ($ratusan > 0) $result .= $arr[$ratusan] . ' Ratus ';
            if ($puluhan == 1) {
                if ($satuan == 0) $result .= 'Sepuluh';
                elseif ($satuan == 1) $result .= 'Sebelas';
                else $result .= $arr[$satuan] . ' Belas';
            } else {
                if ($puluhan > 0) $result .= $arr[$puluhan] . ' Puluh ';
                if ($satuan > 0) $result .= $arr[$satuan];
            }
            return trim($result);
        }
        $tahunTerbilang = terbilangTahun((int)$tahunNum);
        
        echo "<!DOCTYPE html><html><head><meta charset='utf-8'><title>Berita Acara Penghapusan Barang</title>
        <style>
            @page { size: A4; margin: 10mm 15mm; }
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body { font-family: 'Times New Roman', serif; font-size: 11pt; color: #000; padding: 10px 20px; line-height: 1.1; }
            .kop-wrapper { text-align: center; margin-bottom: 2px; }
            .kop-img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }
            .kop-line { margin-bottom: 10px; padding-bottom: 2px; }
            .judul { text-align: center; margin-bottom: 10px; }
            .judul h3 { font-size: 12pt; letter-spacing: 1px; margin-bottom: 1px; }
            .judul .sub { font-size: 11pt; text-decoration: underline; font-weight: bold; margin-bottom: 1px; }
            .judul .nomor { font-size: 10pt; }
            .isi { text-align: justify; margin-bottom: 8px; }
            .identitas { margin: 8px 0; }
            .identitas table td { padding: 1px 0; vertical-align: top; font-size: 11pt; }
            .identitas table td:first-child { width: 100px; }
            .identitas table td:nth-child(2) { width: 12px; text-align: center; }
            table.barang { width: 100%; border-collapse: collapse; margin: 8px 0; }
            table.barang th, table.barang td { border: 1px solid #000; padding: 4px 8px; font-size: 10pt; }
            table.barang th { text-align: center; }
            table.barang td:first-child { text-align: center; width: 40px; }
            table.barang td:last-child { text-align: center; width: 80px; }
            ol { margin-left: 25px; margin-bottom: 10px; }
            ol li { margin-bottom: 2px; }
            .ttd-wrapper { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 80px; }
            .ttd { text-align: center; width: 250px; }
            .ttd .label { font-weight: bold; font-size: 10pt; margin-bottom: 60px; min-height: 35px; display: flex; align-items: center; justify-content: center; flex-direction: column; }
            .ttd .nama { font-weight: bold; text-decoration: underline; font-size: 10pt; }
            @media print { body { padding: 0; } }
        </style></head><body>";
        
        if ($kopSurat) {
            echo "<div class='kop-wrapper'><img class='kop-img' src='" . htmlspecialchars(global_kop_surat_url()) . "' onerror=\"this.style.display='none'\"></div>";
            echo "<div class='kop-line'></div>";
        } else {
            echo "<div class='kop-line' style='text-align:center; padding-bottom:10px'><h2 style='margin:0 0 5px 0; font-size:16pt'>{$school}</h2></div>";
        }
        
        echo "<div class='judul'><h3>BERITA ACARA</h3><div class='sub'>PENGHAPUSAN BARANG</div><div class='nomor'>Nomor : {$nomorBa}</div></div>";
        echo "<div class='isi'><p>Pada hari ini, {$hariNama} tanggal {$tglTerbilang} bulan {$bulanNama} tahun {$tahunTerbilang}, kami yang bertanda tangan di bawah ini:</p></div>";
        echo "<div class='identitas'><table><tr><td>Nama</td><td>:</td><td>{$wakaSarpras}</td></tr><tr><td>Jabatan</td><td>:</td><td>Wakil Kepala Sekolah Sarana dan Prasarana</td></tr><tr><td>Unit</td><td>:</td><td>SMA Wachid Hasyim 1 Surabaya</td></tr></table></div>";
        echo "<div class='isi'><p>berdasarkan hasil pengecekan dinyatakan bahwa alat tersebut sudah tidak bisa diperbaiki dan lebih baik dilakukan penghapusan.</p><p>adapun barang tersebut adalah sebagai berikut:</p></div>";
        
        echo "<table class='barang'><thead><tr><th>No</th><th>Nama Barang</th><th>Jumlah</th></tr></thead><tbody>";
        foreach($items as $idx => $item) {
            echo "<tr><td>" . ($idx + 1) . "</td><td>{$item['sarpras_nama']}</td><td>{$item['jumlah']}</td></tr>";
        }
        echo "</tbody></table>";
        
        echo "<div class='isi'><p>Dengan ditandatanganinya Berita Acara ini, maka barang-barang tersebut di atas:</p><ol><li>Telah dikeluarkan dari daftar inventaris aktif sekolah.</li><li>Akan dipindahtangankan/dimusnahkan/dijual sesuai dengan prosedur yang berlaku.</li></ol><p>Demikian Berita Acara ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.</p></div>";
        echo "<div class='ttd-wrapper'><div class='ttd'><div class='label'>MENGETAHUI/MENYETUJUI<br>KEPALA SEKOLAH</div><div class='nama'>{$kepalaSekolah}</div></div><div class='ttd'><div class='label'>WAKA. SARPRAS</div><div class='nama'>{$wakaSarpras}</div></div></div>";
        echo "<script>window.print();</script></body></html>";
        exit;
        
    } else {
        die("Report Type Unknown");
    }
}

// ==================== SETTINGS SARPRAS ====================
function handleSettings($action) {
    $user = sp_auth();
    sp_require_any($user, ['settings_manage'], 'Akses ditolak');
    switch ($action) {
        case 'get':
            $kopSurat = global_kop_surat_path();
            $kepalaSekolah = global_kepala_sekolah('');
            $wakaSarpras = get_setting('sarpras_waka_sarpras', '');
            $kota = ucfirst(strtolower(global_kota('Surabaya')));
            json_response(200, true, 'OK', [
                'kop_surat' => $kopSurat,
                'kepala_sekolah' => $kepalaSekolah,
                'waka_sarpras' => $wakaSarpras,
                'kota' => $kota
            ]);
            break;
        case 'save':
            $d = get_input();
            
            if (isset($d['waka_sarpras'])) {
                upsert_setting('sarpras_waka_sarpras', sanitize($d['waka_sarpras']), 'text', 'Nama waka sarpras untuk surat');
            }
            if (isset($d['kota']) && trim($d['kota']) !== '') {
                $cleanKota = sanitize(trim($d['kota']));
                upsert_setting('kota', $cleanKota, 'text', 'Nama Kota untuk TTD');
                upsert_setting('sarpras_kota', $cleanKota, 'text', 'Nama Kota untuk TTD Sarpras');
            }
            
            json_response(200, true, 'Pengaturan disimpan');
            break;
    }
}

// ==================== LAPORAN ====================
function handleLaporan($action) {
    $user = sp_auth();
    sp_require_any($user, ['report_view', 'sarpras_manage'], 'Akses ditolak');
    $type = $_GET['type'] ?? '';

    // Legacy: action=print routes by type param  
    if ($action === 'print' && in_array($type, ['perbaikan-log', 'berita-acara'])) {
        handlePrintLaporan($type);
        return;
    }
    // For action=print with our new types, just use $type below

    // Common school info for header
    $school_name = get_setting('nama_sekolah', 'SMA Wachid Hasyim 1 Surabaya');
    $kopSurat = global_kop_surat_path();
    
    $headerHtml = '';
    if ($kopSurat) {
        $headerHtml .= '<div class="kop-surat"><img src="' . htmlspecialchars(global_kop_surat_url()) . '" onerror="this.style.display=\'none\'"></div>';
    }

    $headerHtml .= '
    <div class="school-title">
        <h2>' . htmlspecialchars($school_name) . '</h2>
        <p>E-Sarpras — SISTEM INFORMASI SARANA & PRASARANA</p>
    </div>';

    // Common CSS for all reports
    $css = '
    <style>
        * { margin:0; padding:0; box-sizing:border-box; }
        body { font-family: "Times New Roman", Times, serif; font-size: 10.5pt; color: #000; padding: 16px 24px; background: white; line-height: 1.28; }
        
        /* Header Style */
        .kop-surat { width: 100%; padding-bottom: 6px; margin-bottom: 10px; text-align: center; }
        .kop-surat img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }
        
        .school-title { text-align: center; margin-bottom: 12px; }
        .school-title h2 { font-size: 13pt; font-weight: bold; text-transform: uppercase; margin: 0; }
        .school-title p { font-size: 10pt; font-weight: bold; text-transform: uppercase; margin: 3px 0 0; }

        .identitas-section { margin-bottom: 10px; }
        .identitas-section h3 { font-size: 10.5pt; font-weight: bold; text-transform: uppercase; margin-bottom: 5px; border-bottom: 1px solid #000; display: inline-block; }
        .identitas-grid { display: grid; grid-template-columns: 140px 10px 1fr; gap: 2px 4px; }
        .identitas-grid div { font-size: 10.5pt; font-weight: bold; }

        .report-section-title { font-size: 11.5pt; font-weight: bold; text-transform: uppercase; margin: 10px 0 8px; text-decoration: underline; }

        table { width: 100%; border-collapse: collapse; border: 1.5px solid #000; margin-bottom: 16px; }
        thead { display: table-header-group; }
        tfoot { display: table-row-group; }
        tr { page-break-inside: avoid; break-inside: avoid; }
        th { 
            background: #f2f2f2; 
            border: 1px solid #000; 
            padding: 5px 4px; 
            font-size: 9.5pt; 
            font-weight: bold; 
            text-align: center; 
            text-transform: uppercase;
        }
        td { border: 1px solid #000; padding: 3.5px 6px; font-size: 9.5pt; vertical-align: middle; }
        
        .sub-row { background: #f9f9f9; font-weight: bold; page-break-after: avoid; break-after: avoid; }
        .group-row { background: #f2f2f2; font-weight: bold; font-size: 9.5pt; page-break-after: avoid; break-after: avoid; }
        
        .center { text-align: center; }
        .right { text-align: right; }
        .bold { font-weight: bold; }
        
        /* Signatures */
        .ttd-wrapper { display: flex; justify-content: space-between; margin-top: 22px; page-break-inside: avoid; break-inside: avoid; }
        .ttd { text-align: center; width: 240px; }
        .ttd .label { margin-bottom: 52px; font-weight: bold; }
        .ttd .nama { font-weight: bold; text-decoration: underline; }
        
        .ttd-center { display: flex; justify-content: center; margin-top: 10px; page-break-inside: avoid; break-inside: avoid; }
        
        .sp-report-page { position: relative; page-break-after: always; break-after: page; padding-bottom: 30px; box-sizing: border-box; }
        .sp-report-page:last-of-type { page-break-after: auto; break-after: auto; }
        
        .footer-note { margin-top: 20px; font-style: italic; font-size: 9pt; color: #666; border-top: 1px solid #e5e7eb; padding-top: 5px; page-break-inside: avoid; break-inside: avoid; }
        
        @media print { 
            html, body { height: auto; width: 100%; }
            body { padding: 0; margin: 0; } 
            @page { size: A4 portrait; margin: 12mm 14mm 16mm 14mm; }
            .sp-report-page { min-height: auto; page-break-after: always; break-after: page; padding-bottom: 0; }
            .sp-report-page:last-of-type { page-break-after: auto; break-after: auto; }
            .footer-note { position: relative; margin-top: 18px; bottom: auto; page-break-inside: avoid; break-inside: avoid; }
            .btn-print { display:none; }
        }
        .btn-print { position:fixed; top:15px; right:20px; background:#1e293b; color:white; border:none; padding:10px 22px; border-radius:8px; cursor:pointer; font-weight:600; font-size:13px; z-index:999; box-shadow:0 4px 12px rgba(0,0,0,0.2); }
    </style>';

    // Header and CSS are now ready in $headerHtml and $css

    switch ($type) {
        // ============================
        // REKAP KONDISI BARANG
        // ============================
        case 'rekap-kondisi':
            // ... (keep existing logic or slightly adjust if needed, but focus on room detail first)
            // For now, I'll update detail-per-ruang strictly as requested.
            // I'll skip re-implementing rekap-kondisi to keep the diff clean if not asked.
            // But since the CSS changed, I should ensure it still looks okay.
            // Actually, I'll just keep the original logic for other reports but wrap them in the new style.
            
            // ... (Existing rekap-kondisi logic)
            $stmt = db()->query("
                SELECT 
                    r.id as ruang_id, r.nama as ruang_nama, r.kode_ruang,
                    b.nama as bangunan_nama, t.nama as tanah_nama,
                    COUNT(s.id) as total_item,
                    COALESCE(SUM(s.jumlah),0) as total_unit,
                    COALESCE(SUM(s.kondisi_baik),0) as total_baik,
                    COALESCE(SUM(s.kondisi_rusak_ringan),0) as total_rr,
                    COALESCE(SUM(s.kondisi_rusak_berat),0) as total_rb
                FROM ruang r
                JOIN bangunan b ON r.bangunan_id = b.id
                JOIN tanah t ON b.tanah_id = t.id
                LEFT JOIN sarpras s ON s.ruang_id = r.id AND s.is_hapus = 0
                WHERE 1=1 " . sp_scope_where($user, 'r', 'id') . "
                GROUP BY r.id
                ORDER BY t.nama, b.nama, r.nama
            ");
            $data = $stmt->fetchAll();
            $grandItem = 0; $grandUnit = 0; $grandBaik = 0; $grandRr = 0; $grandRb = 0;
            $rows = ''; $no = 1;
            foreach ($data as $d) {
                $grandItem += $d['total_item']; $grandUnit += $d['total_unit']; $grandBaik += $d['total_baik'];
                $grandRr += $d['total_rr']; $grandRb += $d['total_rb'];
                $rows .= '<tr><td class="center">'.$no++.'</td><td>'.$d['ruang_nama'].'</td><td class="center">'.$d['kode_ruang'].'</td><td class="right">'.$d['total_item'].'</td><td class="right">'.$d['total_unit'].'</td><td class="right">'.$d['total_baik'].'</td><td class="right">'.$d['total_rr'].'</td><td class="right">'.$d['total_rb'].'</td></tr>';
            }
            $school_kepala = trim(global_kepala_sekolah('')) ?: '.............................';
            $school_waka = trim(get_setting('sarpras_waka_sarpras', '')) ?: '.............................';
            
            echo '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Rekap Kondisi</title>'.$css.'</head><body>';
            echo '<button class="btn-print" onclick="window.print()">🖨️ Cetak</button>';
            echo '<div class="sp-report-page">';
            echo $headerHtml;
            echo '<div class="report-section-title" style="text-align:center">LAPORAN REKAP KONDISI BARANG</div>';
            echo '<table><thead><tr><th>NO</th><th>RUANG / LOKASI</th><th>KODE</th><th>JML ITEM</th><th>TOTAL UNIT</th><th>BAIK</th><th>RR</th><th>RB</th></tr></thead><tbody>'.$rows.'</tbody></table>';
            
            echo '<div class="ttd-wrapper">';
            echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>WAKA. SARANA PRASARANA</div><div class="nama">'.$school_waka.'</div></div>';
            echo '  <div class="ttd"><div class="label">'.global_kota().', '.date('d F Y').'<br>PETUGAS INVENTARIS</div><div class="nama">.............................</div></div>';
            echo '</div>';
            echo '<div class="ttd-center">';
            echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>KEPALA SEKOLAH</div><div class="nama">'.$school_kepala.'</div></div>';
            echo '</div>';
            
            echo '</div>';
            
            echo '<p class="footer-note">Data telah diperbarui pertanggal ' . date('d F Y') . '</p>';
            echo '</div>'; // End sp-report-page
            echo '</body></html>';
            exit;

        // ============================
        // REKAP NILAI ASET
        // ============================
        case 'rekap-nilai':
            sp_ensure_riwayat_masuk_table();
            $scope = sp_scope_where($user, 's', 'ruang_id');

            // Ambil detail seluruh item aktif yang valid (jumlah > 0 dan lokasi gudang atau ruang aktif)
            // Resolve harga efektif dari baris sendiri -> kode_inventaris yang sama -> riwayat barang masuk
            $riwayatHargaByKode = [];
            try {
                $stRm = db()->query("SELECT kode_inventaris, MAX(harga_satuan) AS max_harga FROM sarpras_riwayat_masuk WHERE kode_inventaris IS NOT NULL AND kode_inventaris <> '' AND harga_satuan > 0 GROUP BY kode_inventaris");
                foreach ($stRm->fetchAll(PDO::FETCH_ASSOC) as $rmr) {
                    $riwayatHargaByKode[trim((string)$rmr['kode_inventaris'])] = floatval($rmr['max_harga']);
                }
            } catch (Exception $e) {}

            $stmtItems = db()->query("
                SELECT
                    s.id,
                    s.kategori_id,
                    k.nama AS kategori,
                    k.kode AS kategori_kode,
                    s.kode_inventaris,
                    s.nama AS nama_barang,
                    s.ruang_id,
                    r.nama AS ruang_nama,
                    s.jumlah,
                    COALESCE(
                        NULLIF(s.harga_perolehan, 0),
                        (SELECT MAX(s2.harga_perolehan)
                           FROM sarpras s2
                          WHERE s2.kode_inventaris = s.kode_inventaris
                            AND s2.kode_inventaris IS NOT NULL
                            AND s2.kode_inventaris <> ''
                            AND s2.is_hapus = 0
                            AND s2.harga_perolehan > 0),
                        0
                    ) AS harga_efektif
                FROM sarpras s
                JOIN kategori_sarpras k ON s.kategori_id = k.id
                LEFT JOIN ruang r ON s.ruang_id = r.id
                WHERE s.is_hapus = 0
                  AND s.jumlah > 0
                  AND (s.ruang_id IS NULL OR r.id IS NOT NULL)
                  $scope
                ORDER BY k.kode ASC, s.nama ASC, r.nama ASC
            ");
            $allItems = $stmtItems->fetchAll(PDO::FETCH_ASSOC);
            foreach ($allItems as &$ait) {
                if (floatval($ait['harga_efektif']) <= 0) {
                    $kInv = trim((string)($ait['kode_inventaris'] ?? ''));
                    if ($kInv !== '' && isset($riwayatHargaByKode[$kInv])) {
                        $ait['harga_efektif'] = $riwayatHargaByKode[$kInv];
                    }
                }
            }
            unset($ait);

            $allCats = db()->query("SELECT id, nama AS kategori, kode FROM kategori_sarpras ORDER BY kode ASC, nama ASC")->fetchAll(PDO::FETCH_ASSOC);
            $catMap = [];
            foreach ($allCats as $c) {
                $catMap[(int)$c['id']] = [
                    'id' => (int)$c['id'],
                    'kategori' => $c['kategori'],
                    'kode' => $c['kode'],
                    'unit_ruang' => 0,
                    'unit_gudang' => 0,
                    'total_unit' => 0,
                    'total_perolehan' => 0.0,
                    'zero_price_items' => 0,
                    'items' => [],
                ];
            }

            foreach ($allItems as $it) {
                $cid = (int)$it['kategori_id'];
                if (!isset($catMap[$cid])) {
                    $catMap[$cid] = [
                        'id' => $cid,
                        'kategori' => $it['kategori'],
                        'kode' => $it['kategori_kode'],
                        'unit_ruang' => 0,
                        'unit_gudang' => 0,
                        'total_unit' => 0,
                        'total_perolehan' => 0.0,
                        'zero_price_items' => 0,
                        'items' => [],
                    ];
                }
                $qty = (int)$it['jumlah'];
                $hrg = floatval($it['harga_efektif']);
                $sub = $qty * $hrg;
                if (!empty($it['ruang_id'])) {
                    $catMap[$cid]['unit_ruang'] += $qty;
                } else {
                    $catMap[$cid]['unit_gudang'] += $qty;
                }
                $catMap[$cid]['total_unit'] += $qty;
                $catMap[$cid]['total_perolehan'] += $sub;
                if ($hrg <= 0) {
                    $catMap[$cid]['zero_price_items']++;
                }
                $it['subtotal'] = $sub;
                $catMap[$cid]['items'][] = $it;
            }

            $rows = '';
            $detailHtml = '';
            $no = 1;
            $grandRuang = 0;
            $grandGudang = 0;
            $grandUnit = 0;
            $grandNilai = 0.0;
            $grandZeroItems = 0;

            foreach ($catMap as $d) {
                $grandRuang += $d['unit_ruang'];
                $grandGudang += $d['unit_gudang'];
                $grandUnit += $d['total_unit'];
                $grandNilai += $d['total_perolehan'];
                $grandZeroItems += $d['zero_price_items'];

                $warnNote = $d['zero_price_items'] > 0
                    ? ' <span style="font-size:8pt; color:#b45309;">(' . $d['zero_price_items'] . ' item harga Rp 0)</span>'
                    : '';

                $rows .= '<tr>'
                    . '<td class="center">' . $no++ . '</td>'
                    . '<td>' . htmlspecialchars($d['kategori']) . $warnNote . '</td>'
                    . '<td class="center">' . htmlspecialchars($d['kode']) . '</td>'
                    . '<td class="right">' . number_format($d['unit_ruang'], 0, ',', '.') . '</td>'
                    . '<td class="right">' . number_format($d['unit_gudang'], 0, ',', '.') . '</td>'
                    . '<td class="right bold">' . number_format($d['total_unit'], 0, ',', '.') . '</td>'
                    . '<td class="right bold">' . number_format($d['total_perolehan'], 0, ',', '.') . '</td>'
                    . '</tr>';

                if (!empty($d['items'])) {
                    $detailHtml .= '<tr class="group-row"><td colspan="6">' . htmlspecialchars($d['kategori']) . ' (' . htmlspecialchars($d['kode']) . ') — Total: ' . number_format($d['total_unit'], 0, ',', '.') . ' unit | Rp ' . number_format($d['total_perolehan'], 0, ',', '.') . '</td></tr>';
                    $dNo = 1;
                    foreach ($d['items'] as $it) {
                        $loc = !empty($it['ruang_nama']) ? htmlspecialchars($it['ruang_nama']) : 'Gudang Utama';
                        $detailHtml .= '<tr>'
                            . '<td class="center">' . $dNo++ . '</td>'
                            . '<td>' . htmlspecialchars($it['nama_barang']) . ' <span style="font-size:8pt; color:#555;">[' . htmlspecialchars($it['kode_inventaris'] ?: '-') . ']</span></td>'
                            . '<td>' . $loc . '</td>'
                            . '<td class="right">' . number_format((int)$it['jumlah'], 0, ',', '.') . '</td>'
                            . '<td class="right">' . number_format(floatval($it['harga_efektif']), 0, ',', '.') . '</td>'
                            . '<td class="right">' . number_format(floatval($it['subtotal']), 0, ',', '.') . '</td>'
                            . '</tr>';
                    }
                }
            }
            $school_kepala = trim(global_kepala_sekolah('')) ?: '.............................';
            $school_waka = trim(get_setting('sarpras_waka_sarpras', '')) ?: '.............................';

            echo '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Rekap Nilai Aset</title>' . $css . '
            <style>
                .btn-toggle-detail { position: fixed; top: 15px; right: 120px; padding: 8px 14px; background: #1d4ed8; color: #fff; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; z-index: 999; }
                @media print { .btn-toggle-detail { display: none; } }
            </style>
            </head><body>';
            echo '<button class="btn-toggle-detail" id="btnToggleDetail" onclick="var el=document.getElementById(\'rekapDetailBox\'); el.style.display=(el.style.display===\'none\'?\'block\':\'none\'); this.textContent=(el.style.display===\'none\'?\'📋 Tampilkan Rincian Item\':\'📋 Sembunyikan Rincian\');">📋 Tampilkan Rincian Item</button>';
            echo '<button class="btn-print" onclick="window.print()">🖨️ Cetak</button>';
            echo '<div class="sp-report-page">';
            echo $headerHtml;
            echo '<div class="report-section-title" style="text-align:center">LAPORAN REKAP NILAI ASET</div>';
            if ($grandZeroItems > 0) {
                echo '<div style="margin-bottom:10px; padding:6px 10px; background:#fffbeb; border:1px solid #f59e0b; font-size:9pt; color:#92400e;">Catatan: Terdapat <strong>' . $grandZeroItems . '</strong> item inventaris aktif yang harga perolehannya belum diisi (Rp 0). Klik <em>Tampilkan Rincian Item</em> di kanan atas untuk menelusuri item secara detail.</div>';
            }
            echo '<table><thead><tr><th>NO</th><th>KATEGORI</th><th>KODE</th><th>DI RUANG</th><th>DI GUDANG</th><th>TOTAL UNIT</th><th>NILAI PEROLEHAN (RP)</th></tr></thead><tbody>' . $rows . '</tbody><tfoot><tr class="group-row"><td colspan="3" class="center">TOTAL</td><td class="right">' . number_format($grandRuang, 0, ',', '.') . '</td><td class="right">' . number_format($grandGudang, 0, ',', '.') . '</td><td class="right">' . number_format($grandUnit, 0, ',', '.') . '</td><td class="right">' . number_format($grandNilai, 0, ',', '.') . '</td></tr></tfoot></table>';

            echo '<div id="rekapDetailBox" style="display:none; margin-top:18px;">';
            echo '<div class="report-section-title" style="text-align:center; font-size:11pt;">RINCIAN PENELUSURAN INVENTARIS PER KATEGORI</div>';
            echo '<table><thead><tr><th style="width:35px;">NO</th><th>NAMA BARANG / KODE</th><th>LOKASI</th><th style="width:65px;">QTY</th><th style="width:110px;">HARGA SATUAN</th><th style="width:120px;">TOTAL NILAI</th></tr></thead><tbody>' . ($detailHtml ?: '<tr><td colspan="6" class="center">Tidak ada data inventaris aktif.</td></tr>') . '</tbody></table>';
            echo '</div>';
            
            echo '<div class="ttd-wrapper">';
            echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>WAKA. SARANA PRASARANA</div><div class="nama">' . $school_waka . '</div></div>';
            echo '  <div class="ttd"><div class="label">' . global_kota() . ', ' . date('d F Y') . '<br>PETUGAS INVENTARIS</div><div class="nama">.............................</div></div>';
            echo '</div>';
            echo '<div class="ttd-center">';
            echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>KEPALA SEKOLAH</div><div class="nama">' . $school_kepala . '</div></div>';
            echo '</div>';

            echo '<p class="footer-note">Data telah diperbarui pertanggal ' . date('d F Y') . '</p>';
            echo '</div>'; // End sp-report-page
            echo '</body></html>';
            exit;

        // ============================
        // DETAIL PER RUANG (REFINED)
        // ============================
        case 'detail-per-ruang':
            $ruang_id = (int)($_GET['ruang_id'] ?? 0);
            $roomsQuery = "
                SELECT r.*, pj.nama as pj_nama, b.nama as bangunan_nama, t.nama as tanah_nama
                FROM ruang r 
                LEFT JOIN sarpras_pj pj ON r.pj_id = pj.id
                JOIN bangunan b ON r.bangunan_id = b.id 
                JOIN tanah t ON b.tanah_id = t.id
            ";
            $where = " WHERE 1=1";
            $params = [];
            if ($ruang_id > 0) {
                $where .= " AND r.id = ?";
                $params[] = $ruang_id;
            }
            $where .= sp_scope_where($user, 'r', 'id');
            $roomsQuery .= $where . " ORDER BY t.nama, b.nama, r.nama";
            
            $stmt = db()->prepare($roomsQuery);
            $stmt->execute($params);
            $rooms = $stmt->fetchAll();

            $school_kepala = trim(global_kepala_sekolah('')) ?: '.............................';
            $school_waka = trim(get_setting('sarpras_waka_sarpras', '')) ?: '.............................';

            echo '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Daftar Inventaris Ruang</title>' . $css . '</head><body>';
            echo '<button class="btn-print" onclick="window.print()">🖨️ Cetak</button>';

            foreach ($rooms as $room) {
                // Fetch items for this room grouped by category
                $stmt = db()->prepare("
                    SELECT s.*, k.nama as kategori_nama, k.kode as kategori_kode
                    FROM sarpras s 
                    JOIN kategori_sarpras k ON s.kategori_id = k.id
                    WHERE s.ruang_id = ? AND s.is_hapus = 0
                    ORDER BY k.kode ASC, s.nama ASC
                ");
                $stmt->execute([$room['id']]);
                $items = $stmt->fetchAll();

                if (empty($items)) continue;

                echo '<div class="sp-report-page">'; // Start Room Page
                echo $headerHtml;

                // Identitas Seksi
                echo '<div class="identitas-section">';
                echo '<h3>IDENTITAS RUANG / KELAS</h3>';
                echo '<div class="identitas-grid">';
                echo '<div>Kode Ruang</div><div>:</div><div>' . $room['kode_ruang'] . '</div>';
                echo '<div>Nama Ruang</div><div>:</div><div>' . $room['nama'] . '</div>';
                echo '<div>Penanggung Jawab</div><div>:</div><div>' . ($room['pj_nama'] ?: '-') . '</div>';
                echo '<div>Lokasi / Bangunan</div><div>:</div><div>' . $room['bangunan_nama'] . ' (' . $room['tanah_nama'] . ')</div>';
                echo '</div>';
                echo '</div>';

                echo '<div class="report-section-title">DAFTAR INVENTARIS RUANG</div>';

                echo '<table>';
                echo '<thead>';
                echo '<tr>';
                echo '<th rowspan="2" style="width:30px">NO</th>';
                echo '<th rowspan="2">NAMA BARANG / MERK SPESIFIKASI</th>';
                echo '<th rowspan="2" style="width:100px">KODE INVENTARIS</th>';
                echo '<th rowspan="2" style="width:40px">JML</th>';
                echo '<th colspan="2">KONDISI</th>';
                echo '<th rowspan="2" style="width:80px">KET</th>';
                echo '</tr>';
                echo '<tr><th style="width:40px">B</th><th style="width:40px">R</th></tr>';
                echo '</thead>';
                echo '<tbody>';

                // Separate items into Inventaris and Non-Inventaris
                $nonInventaris = [];
                $inventaris = [];
                foreach ($items as $item) {
                    if ($item['kategori_kode'] === 'D') {
                        $nonInventaris[$item['kategori_nama']][] = $item;
                    } else {
                        $inventaris[$item['kategori_nama']][] = $item;
                    }
                }

                $globalNo = 1;

                // II. BARANG INVENTARIS
                if (!empty($inventaris)) {
                    echo '<tr class="group-row"><td class="center">I</td><td colspan="6">BARANG INVENTARIS</td></tr>';
                    foreach ($inventaris as $catName => $catItems) {
                        echo '<tr class="sub-row"><td></td><td colspan="6">' . $catName . '</td></tr>';
                        foreach ($catItems as $s) {
                            $rsk = $s['kondisi_rusak_ringan'] + $s['kondisi_rusak_berat'];
                            echo '<tr>';
                            echo '<td class="center">' . $globalNo++ . '</td>';
                            echo '<td>' . $s['nama'] . ($s['merk'] ? ' - ' . $s['merk'] : '') . '</td>';
                            echo '<td class="center">' . $s['kode_inventaris'] . '</td>';
                            echo '<td class="center">' . $s['jumlah'] . '</td>';
                            echo '<td class="center">' . $s['kondisi_baik'] . '</td>';
                            echo '<td class="center">' . $rsk . '</td>';
                            echo '<td>' . report_clean_keterangan($s['keterangan'] ?? '') . '</td>';
                            echo '</tr>';
                        }
                    }
                }

                // I. BARANG NON-INVENTARIS
                if (!empty($nonInventaris)) {
                    echo '<tr class="group-row"><td class="center">II</td><td colspan="6">BARANG NON-INVENTARIS</td></tr>';
                    foreach ($nonInventaris as $catName => $catItems) {
                        echo '<tr class="sub-row"><td></td><td colspan="6">' . $catName . '</td></tr>';
                        foreach ($catItems as $s) {
                            $rsk = $s['kondisi_rusak_ringan'] + $s['kondisi_rusak_berat'];
                            echo '<tr>';
                            echo '<td class="center">' . $globalNo++ . '</td>';
                            echo '<td>' . $s['nama'] . ($s['merk'] ? ' - ' . $s['merk'] : '') . '</td>';
                            echo '<td class="center">' . $s['kode_inventaris'] . '</td>';
                            echo '<td class="center">' . $s['jumlah'] . '</td>';
                            echo '<td class="center">' . $s['kondisi_baik'] . '</td>';
                            echo '<td class="center">' . $rsk . '</td>';
                            echo '<td>' . report_clean_keterangan($s['keterangan'] ?? '') . '</td>';
                            echo '</tr>';
                        }
                    }
                }

                echo '</tbody>';
                echo '</table>';
                
                echo '<div class="ttd-wrapper">';
                echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>WAKA. SARANA PRASARANA</div><div class="nama">'.$school_waka.'</div></div>';
                echo '  <div class="ttd"><div class="label">'.global_kota().', '.date('d F Y').'<br>PENANGGUNG JAWAB RUANG</div><div class="nama">'.($room['pj_nama'] ?: '.............................').'</div></div>';
                echo '</div>';
                echo '<div class="ttd-center">';
                echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>KEPALA SEKOLAH</div><div class="nama">'.$school_kepala.'</div></div>';
                echo '</div>';
                
                echo '<p class="footer-note">Data telah diperbarui pertanggal ' . date('d F Y') . '</p>';
                echo '</div>'; // End sp-report-page
            }

            echo '</body></html>';
            exit;

        // ============================
        // LAPORAN BARANG MASUK / TAMBAH BARANG (AHP-BHP & SARPRAS)
        // ============================
        case 'barang-masuk':
            sp_ensure_riwayat_masuk_table();

            $mode = trim($_GET['mode'] ?? 'range'); // 'single' atau 'range'
            $tanggal = trim($_GET['tanggal'] ?? date('Y-m-d'));
            $start_date = trim($_GET['start_date'] ?? ($mode === 'single' ? $tanggal : date('Y-m-01')));
            $end_date = trim($_GET['end_date'] ?? ($mode === 'single' ? $tanggal : date('Y-m-d')));
            if ($mode === 'single') {
                $start_date = $tanggal;
                $end_date = $tanggal;
            }

            $grup = trim($_GET['grup'] ?? 'ahp-bhp'); // 'ahp-bhp', 'all', 'angkutan', 'buku'
            $isExcel = (isset($_GET['format']) && $_GET['format'] === 'excel');

            $where = ["rm.tanggal BETWEEN ? AND ?"];
            $params = [$start_date, $end_date];

            if ($grup !== '' && $grup !== 'all') {
                $where[] = "(rm.grup_pintasan = ? OR (rm.grup_pintasan IS NULL AND s.grup_pintasan = ?))";
                $params[] = $grup;
                $params[] = $grup;
            }

            // Scope for room if applicable
            if (!empty($user['is_room_scoped'])) {
                $scopedIds = array_map('intval', $user['scoped_ruang_ids'] ?? []);
                if (!empty($scopedIds)) {
                    $where[] = "(rm.ruang_id IS NULL OR rm.ruang_id IN (" . implode(',', $scopedIds) . "))";
                }
            }

            $whereSql = implode(' AND ', $where);

            $sql = "
                SELECT rm.*, 
                       COALESCE(k.nama, 'Lainnya') as kategori_nama,
                       r.nama as ruang_nama,
                       s.ruang_id as current_ruang_id,
                       s.jumlah as current_sisa_gudang
                FROM sarpras_riwayat_masuk rm
                LEFT JOIN sarpras s ON rm.sarpras_id = s.id
                LEFT JOIN kategori_sarpras k ON rm.kategori_id = k.id
                LEFT JOIN ruang r ON COALESCE(rm.ruang_id, s.ruang_id) = r.id
                WHERE $whereSql
                ORDER BY rm.tanggal ASC, rm.id ASC
            ";
            $stmt = db()->prepare($sql);
            $stmt->execute($params);
            $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Preload lokasi penempatan aktual (distribusi ke ruangan) berdasarkan kode_inventaris
            $distByKode = [];
            $kodeList = array_values(array_unique(array_filter(array_map(function($x) {
                return trim((string)($x['kode_inventaris'] ?? ''));
            }, $items))));
            if (!empty($kodeList)) {
                $inPh = implode(',', array_fill(0, count($kodeList), '?'));
                $stDist = db()->prepare("
                    SELECT s.kode_inventaris, r.nama AS ruang_nama, SUM(s.jumlah) AS qty_ruang
                    FROM sarpras s
                    JOIN ruang r ON s.ruang_id = r.id
                    WHERE s.kode_inventaris IN ($inPh)
                      AND s.ruang_id IS NOT NULL
                      AND s.is_hapus = 0
                      AND s.jumlah > 0
                    GROUP BY s.kode_inventaris, r.id, r.nama
                    ORDER BY r.nama ASC
                ");
                $stDist->execute($kodeList);
                foreach ($stDist->fetchAll(PDO::FETCH_ASSOC) as $dr) {
                    $distByKode[$dr['kode_inventaris']][] = $dr;
                }
            }

            // Group Label for title
            $grupLabel = 'SEMUA SARANA & PRASARANA';
            if ($grup === 'ahp-bhp') $grupLabel = 'ALAT';
            elseif ($grup === 'angkutan') $grupLabel = 'ANGKUTAN';
            elseif ($grup === 'buku') $grupLabel = 'BUKU';

            // Periode label
            if ($mode === 'single' || $start_date === $end_date) {
                $periodeText = "Tanggal: " . sp_format_indo_date($start_date);
                $fileSuffix = $start_date;
            } else {
                $periodeText = "Periode: " . sp_format_indo_date($start_date) . " s/d " . sp_format_indo_date($end_date);
                $fileSuffix = "{$start_date}_sd_{$end_date}";
            }

            if ($isExcel) {
                header("Content-Type: application/vnd.ms-excel; charset=utf-8");
                header("Content-Disposition: attachment; filename=\"Laporan_Barang_Masuk_{$grup}_{$fileSuffix}.xls\"");
                echo "\xEF\xBB\xBF"; // UTF-8 BOM
            }

            $school_kepala = trim(global_kepala_sekolah('')) ?: '.............................';
            $school_waka = trim(get_setting('sarpras_waka_sarpras', '')) ?: '.............................';

            $totalItems = count($items);
            $totalUnit = 0;
            $totalNilai = 0;
            $rowsHtml = '';

            if (empty($items)) {
                $rowsHtml = '<tr><td colspan="12" class="center" style="padding:30px; font-style:italic; color:#64748b;">Tidak ada data barang masuk / pengadaan pada periode tanggal yang dipilih.</td></tr>';
            } else {
                foreach ($items as $idx => $r) {
                    $jml = (int)$r['jumlah'];
                    $hrg = floatval($r['harga_satuan']);
                    $subtotal = floatval($r['total_harga']) > 0 ? floatval($r['total_harga']) : ($jml * $hrg);
                    $totalUnit += $jml;
                    $totalNilai += $subtotal;

                    $tglIndo = sp_format_indo_date($r['tanggal']);
                    $kodeInv = trim((string)($r['kode_inventaris'] ?? ''));
                    if (!empty($r['ruang_nama'])) {
                        $lokasi = htmlspecialchars($r['ruang_nama']);
                    } elseif ($kodeInv !== '' && !empty($distByKode[$kodeInv])) {
                        $parts = [];
                        foreach ($distByKode[$kodeInv] as $dr) {
                            $parts[] = htmlspecialchars($dr['ruang_nama']) . ' (' . (int)$dr['qty_ruang'] . ')';
                        }
                        $sisaGdg = (int)($r['current_sisa_gudang'] ?? 0);
                        if ($sisaGdg > 0) {
                            $parts[] = '<span style="color:#15803d;">Gudang Utama (' . $sisaGdg . ')</span>';
                        }
                        $lokasi = implode(', ', $parts);
                    } else {
                        $lokasi = '<span style="color:#15803d; font-weight:600;">Gudang Utama</span>';
                    }
                    
                    $jenisBadge = ($r['jenis_transaksi'] === 'restock') 
                        ? '<span style="display:inline-block; font-size:8pt; padding:1px 6px; border-radius:10px; background:#dbeafe; color:#1e40af; font-weight:bold;">Restock</span>'
                        : '<span style="display:inline-block; font-size:8pt; padding:1px 6px; border-radius:10px; background:#dcfce7; color:#166534; font-weight:bold;">Baru</span>';

                    $spekMerk = trim(($r['merk'] ? $r['merk'] : '') . ($r['spesifikasi'] ? ' / ' . $r['spesifikasi'] : ''));
                    if ($spekMerk === '') $spekMerk = '-';

                    $ketText = trim((string)($r['keterangan'] ?? ''));
                    $ketCol = $jenisBadge . ($ketText !== '' ? ' <div style="font-size:9pt; margin-top:2px;">' . htmlspecialchars($ketText) . '</div>' : '');

                    $rowsHtml .= '<tr>';
                    $rowsHtml .= '<td class="center">' . ($idx + 1) . '</td>';
                    $rowsHtml .= '<td class="center" style="white-space:nowrap;">' . $tglIndo . '</td>';
                    $rowsHtml .= '<td class="center font-mono" style="font-family:monospace; font-weight:bold;">' . htmlspecialchars($r['kode_inventaris'] ?: '-') . '</td>';
                    $rowsHtml .= '<td><strong>' . htmlspecialchars($r['nama_barang']) . '</strong></td>';
                    $rowsHtml .= '<td>' . htmlspecialchars($r['kategori_nama']) . '</td>';
                    $rowsHtml .= '<td>' . htmlspecialchars($spekMerk) . '</td>';
                    $rowsHtml .= '<td class="center">' . htmlspecialchars($r['asal_perolehan'] ?: 'APBD') . '</td>';
                    $rowsHtml .= '<td class="center bold">' . number_format($jml, 0, ',', '.') . '</td>';
                    $rowsHtml .= '<td class="right" style="white-space:nowrap;">Rp ' . number_format($hrg, 0, ',', '.') . '</td>';
                    $rowsHtml .= '<td class="right bold" style="white-space:nowrap;">Rp ' . number_format($subtotal, 0, ',', '.') . '</td>';
                    $rowsHtml .= '<td>' . $lokasi . '</td>';
                    $rowsHtml .= '<td>' . $ketCol . '</td>';
                    $rowsHtml .= '</tr>';
                }
            }

            echo '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Laporan Barang Masuk - ' . htmlspecialchars($grupLabel) . '</title>' . $css . '</head><body>';
            if (!$isExcel) {
                echo '<button class="btn-print" onclick="window.print()">🖨️ Cetak Laporan</button>';
            }
            echo '<div class="sp-report-page">';
            echo $headerHtml;

            echo '<div class="report-section-title" style="text-align:center; font-size:13pt; margin-bottom:4px;">LAPORAN BARANG MASUK / PENAMBAHAN INVENTARIS</div>';
            echo '<div style="text-align:center; font-weight:bold; font-size:11pt; color:#334155; margin-bottom:4px;">GRUP: ' . htmlspecialchars($grupLabel) . '</div>';
            echo '<div style="text-align:center; font-size:10pt; color:#475569; margin-bottom:18px;">' . htmlspecialchars($periodeText) . '</div>';

            // Ringkasan Pengadaan
            echo '<div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:10pt; background:#f8fafc; border:1px solid #cbd5e1; padding:8px 14px; border-radius:6px;">';
            echo '  <div><strong>Total Jenis Barang:</strong> ' . $totalItems . ' item</div>';
            echo '  <div><strong>Total Unit Masuk:</strong> ' . number_format($totalUnit, 0, ',', '.') . ' unit</div>';
            echo '  <div><strong>Total Nilai Pengadaan:</strong> Rp ' . number_format($totalNilai, 0, ',', '.') . '</div>';
            echo '</div>';

            echo '<table>';
            echo '<thead><tr>';
            echo '  <th style="width:30px;">NO</th>';
            echo '  <th style="width:90px;">TANGGAL</th>';
            echo '  <th style="width:95px;">KODE</th>';
            echo '  <th>NAMA BARANG</th>';
            echo '  <th>KATEGORI</th>';
            echo '  <th>MERK / SPESIFIKASI</th>';
            echo '  <th style="width:75px;">SUMBER</th>';
            echo '  <th style="width:50px;">JUMLAH</th>';
            echo '  <th style="width:95px;">HARGA SATUAN</th>';
            echo '  <th style="width:110px;">TOTAL NILAI</th>';
            echo '  <th>LOKASI PENEMPATAN</th>';
            echo '  <th style="width:110px;">KETERANGAN</th>';
            echo '</tr></thead>';
            echo '<tbody>' . $rowsHtml . '</tbody>';
            echo '<tfoot>';
            echo '<tr class="group-row" style="background:#f1f5f9; font-weight:bold;">';
            echo '  <td colspan="7" class="right" style="padding:8px;">TOTAL KESELURUHAN</td>';
            echo '  <td class="center bold">' . number_format($totalUnit, 0, ',', '.') . '</td>';
            echo '  <td></td>';
            echo '  <td class="right bold" style="white-space:nowrap;">Rp ' . number_format($totalNilai, 0, ',', '.') . '</td>';
            echo '  <td colspan="2"></td>';
            echo '</tr>';
            echo '</tfoot>';
            echo '</table>';

            // Signatures
            echo '<div class="ttd-wrapper">';
            echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>WAKA. SARANA PRASARANA</div><div class="nama">' . $school_waka . '</div></div>';
            echo '  <div class="ttd"><div class="label">' . global_kota() . ', ' . date('d F Y') . '<br>PETUGAS INVENTARIS</div><div class="nama">.............................</div></div>';
            echo '</div>';
            echo '<div class="ttd-center">';
            echo '  <div class="ttd"><div class="label">MENGETAHUI,<br>KEPALA SEKOLAH</div><div class="nama">' . $school_kepala . '</div></div>';
            echo '</div>';

            echo '<p class="footer-note">Laporan ini dibuat otomatis melalui Sistem Informasi E-Sarpras pada ' . date('d F Y H:i') . '</p>';
            echo '</div>'; // End sp-report-page
            echo '</body></html>';
            exit;

        default:
            json_response(400, false, 'Tipe laporan tidak valid');
    }
}

// ==================== PENGHAPUSAN (BATCH BA) ====================
function handlePenghapusan($action) {
    $user = sp_auth();
    sp_require_any($user, ['penghapusan_manage', 'perbaikan_manage'], 'Akses ditolak');

    switch ($action) {
        case 'list':
            // Get all items with status Penghapusan, joined with BA info if available
            $where = "WHERE p.status = 'Penghapusan'" . sp_scope_where($user, 's', 'ruang_id');
            $stmt = db()->query("
                SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, s.jumlah,
                       ba.nomor_ba, ba.tanggal_ba, ba.id as ba_id
                FROM sarpras_perbaikan p 
                JOIN sarpras s ON p.sarpras_id = s.id 
                LEFT JOIN sarpras_berita_acara ba ON p.berita_acara_id = ba.id
                $where
                ORDER BY ba.id DESC, p.tanggal DESC
            ");
            $data = $stmt->fetchAll();
            
            // Count pending (items without BA)
            $pending = 0;
            foreach($data as $r) if(!$r['ba_id']) $pending++;
            
            json_response(200, true, 'OK', ['items' => $data, 'count_pending' => $pending]);
            break;

        case 'generate-ba':
            $d = get_input();
            $nomorBa = sanitize($d['nomor_ba'] ?? '');
            $tanggalBa = sanitize($d['tanggal_ba'] ?? date('Y-m-d'));
            
            if (!$nomorBa) json_response(400, false, 'Nomor Berita Acara harus diisi');

            // Find all items that don't have BA yet (respecting room scope)
            $scopeBa = sp_scope_where($user, 's', 'ruang_id');
            $stmt = db()->query("SELECT p.id FROM sarpras_perbaikan p JOIN sarpras s ON p.sarpras_id = s.id WHERE p.status='Penghapusan' AND p.berita_acara_id IS NULL $scopeBa");
            $items = $stmt->fetchAll();
            
            if (empty($items)) json_response(400, false, 'Tidak ada data penghapusan baru untuk dibuatkan Berita Acara');

            try {
                $db = db();
                $db->beginTransaction();

                // 1. Create BA record
                $ins = $db->prepare("INSERT INTO sarpras_berita_acara (nomor_ba, tanggal_ba, tahun_ba, updated_by) VALUES (?,?,?,?)");
                $ins->execute([$nomorBa, $tanggalBa, (int)date('Y', strtotime($tanggalBa)), $user['user_id']]);
                $ba_id = $db->lastInsertId();

                // 2. Link items
                $upd = $db->prepare("UPDATE sarpras_perbaikan SET berita_acara_id = ? WHERE id = ?");
                foreach($items as $item) {
                    $upd->execute([$ba_id, $item['id']]);
                }

                $db->commit();
                json_response(200, true, 'Berita Acara berhasil dibuat untuk ' . count($items) . ' barang.');
            } catch (Exception $e) {
                if (isset($db) && $db->inTransaction()) $db->rollBack();
                json_response(500, false, 'Gagal membuat BA: ' . $e->getMessage());
            }
            break;
            
        case 'delete-ba':
            // Logic to unlink items and delete BA record if needed
            $id = (int)($_GET['id'] ?? 0);
            if (!$id) json_response(400, false, 'ID BA tidak valid');
            
            db()->prepare("UPDATE sarpras_perbaikan SET berita_acara_id = NULL WHERE berita_acara_id = ?")->execute([$id]);
            db()->prepare("DELETE FROM sarpras_berita_acara WHERE id = ?")->execute([$id]);
            json_response(200, true, 'Berita Acara dibatalkan, items kembali ke status pending');
            break;

        case 'delete-history':
            $id = (int)($_GET['id'] ?? 0);
            $baId = (int)($_GET['ba_id'] ?? 0);
            
            try {
                $db = db();
                $db->beginTransaction();
                
                if ($baId > 0) {
                    // Restore all items in this BA
                    $stmt = $db->prepare("SELECT sarpras_id FROM sarpras_perbaikan WHERE berita_acara_id = ?");
                    $stmt->execute([$baId]);
                    $items = $stmt->fetchAll();
                    foreach ($items as $item) {
                        $db->prepare("UPDATE sarpras SET is_hapus = 0, tanggal_hapus = NULL WHERE id = ?")->execute([$item['sarpras_id']]);
                    }
                    
                    // Delete records
                    $db->prepare("DELETE FROM sarpras_perbaikan_log WHERE perbaikan_id IN (SELECT id FROM sarpras_perbaikan WHERE berita_acara_id = ?)")->execute([$baId]);
                    $db->prepare("DELETE FROM sarpras_perbaikan WHERE berita_acara_id = ?")->execute([$baId]);
                    $db->prepare("DELETE FROM sarpras_berita_acara WHERE id = ?")->execute([$baId]);
                    
                    $msg = "Berita Acara dan semua riwayat terkait berhasil dihapus permanen.";
                } elseif ($id > 0) {
                    // Restore single item
                    $stmt = $db->prepare("SELECT sarpras_id FROM sarpras_perbaikan WHERE id = ?");
                    $stmt->execute([$id]);
                    $sid = $stmt->fetchColumn();
                    if ($sid) {
                        $db->prepare("UPDATE sarpras SET is_hapus = 0, tanggal_hapus = NULL WHERE id = ?")->execute([$sid]);
                    }
                    
                    // Delete record
                    $db->prepare("DELETE FROM sarpras_perbaikan WHERE id = ?")->execute([$id]);
                    $db->prepare("DELETE FROM sarpras_perbaikan_log WHERE perbaikan_id = ?")->execute([$id]);
                    
                    $msg = "Riwayat penghapusan item berhasil dihapus permanen.";
                } else {
                    json_response(400, false, 'ID tidak valid');
                }
                
                $db->commit();
                json_response(200, true, $msg);
            } catch (Exception $e) {
                if ($db->inTransaction()) $db->rollBack();
                json_response(500, false, 'Error: ' . $e->getMessage());
            }
            break;
    }
}

// ==================== PEMINJAMAN ====================
function sp_ensure_peminjaman_batch_col() {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $chk = db()->query("SHOW COLUMNS FROM sarpras_peminjaman LIKE 'kode_peminjaman'");
        if ($chk && !$chk->fetch()) {
            db()->exec("ALTER TABLE sarpras_peminjaman ADD COLUMN kode_peminjaman VARCHAR(50) NULL DEFAULT NULL AFTER id, ADD INDEX idx_pjm_kode (kode_peminjaman)");
        }
    } catch (Exception $e) {}
}

function handlePeminjaman($action) {
    $user = sp_auth();
    sp_require_any($user, ['peminjaman_manage'], 'Akses ditolak');
    sp_ensure_peminjaman_batch_col();

    $pjmRbac = $user['rbac'] ?? null;
    $pjmScopeSelf = ($pjmRbac && empty($pjmRbac['is_superadmin']) && empty($pjmRbac['is_admin']) && module_rbac_scope($pjmRbac, 'peminjaman') === 'self');
    $actorId = (int)($user['user_id'] ?? 0);

    switch ($action) {
        case 'list':
            $status = sanitize($_GET['status'] ?? '');
            $search = sanitize($_GET['search'] ?? '');
            
            $where = "WHERE 1=1" . sp_scope_where($user, 's', 'ruang_id');
            $params = [];
            if ($pjmScopeSelf && $actorId !== 0) {
                $where .= " AND (p.created_by = ? OR p.user_id = ?)";
                $params[] = $actorId;
                $params[] = $actorId;
            }
            if ($status) {
                $where .= " AND p.status = ?";
                $params[] = $status;
            }
            if ($search) {
                $where .= " AND (p.nama_peminjam LIKE ? OR s.nama LIKE ? OR s.kode_inventaris LIKE ? OR p.nama_kegiatan LIKE ? OR p.kode_peminjaman LIKE ?)";
                $sParam = "%$search%";
                array_push($params, $sParam, $sParam, $sParam, $sParam, $sParam);
            }
            
            $stmt = db()->prepare("
                SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, r.nama as ruang_nama,
                       CASE WHEN p.kode_peminjaman IS NOT NULL AND p.kode_peminjaman <> ''
                            THEN (SELECT COUNT(*) FROM sarpras_peminjaman p2 WHERE p2.kode_peminjaman = p.kode_peminjaman)
                            ELSE 1 END AS batch_count
                FROM sarpras_peminjaman p
                JOIN sarpras s ON p.sarpras_id = s.id
                LEFT JOIN ruang r ON s.ruang_id = r.id
                $where
                ORDER BY p.status ASC, p.tanggal_pinjam DESC, p.created_at DESC
            ");
            $stmt->execute($params);
            
            $data = $stmt->fetchAll();
            json_response(200, true, 'OK', $data);
            break;
            
        case 'create':
            $d = get_input();
            
            // Support multi-item borrowing (same room OR multiple rooms) as well as legacy single-item payload
            $namaPeminjam = sanitize($d['nama_peminjam'] ?? '');
            $rawItems = is_array($d['items'] ?? null) ? $d['items'] : [];
            if (empty($rawItems) && !empty($d['sarpras_id'])) {
                $rawItems[] = [
                    'sarpras_id' => (int)$d['sarpras_id'],
                    'jumlah' => max(1, (int)($d['jumlah'] ?? 1)),
                    'kondisi_sebelum' => $d['kondisi_sebelum'] ?? '',
                ];
            }
            $cleanItems = [];
            foreach ($rawItems as $ri) {
                $sid = (int)($ri['sarpras_id'] ?? 0);
                if ($sid <= 0) continue;
                $cleanItems[] = [
                    'sarpras_id' => $sid,
                    'jumlah' => max(1, (int)($ri['jumlah'] ?? 1)),
                    'kondisi_sebelum' => sanitize($ri['kondisi_sebelum'] ?? ($d['kondisi_sebelum'] ?? '')),
                ];
            }
            if (empty($cleanItems) || !$namaPeminjam) {
                json_response(400, false, 'Minimal 1 barang dan Nama Peminjam wajib diisi');
            }
            
            $kodeBatch = 'PJM-' . date('Ymd-His') . '-' . strtoupper(substr(bin2hex(random_bytes(2)), 0, 4));
            try {
                db()->beginTransaction();
                $q = "INSERT INTO sarpras_peminjaman 
                      (kode_peminjaman, user_id, nama_peminjam, jabatan, no_hp, asal_unit, nama_kegiatan, sarpras_id, jumlah, kondisi_sebelum, tanggal_pinjam, tanggal_kembali_rencana, created_by, updated_by) 
                      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
                $ins = db()->prepare($q);
                $firstId = 0;
                $itemSummaries = [];
                foreach ($cleanItems as $ci) {
                    $ins->execute([
                        $kodeBatch,
                        (!empty($user['is_student'])) ? null : (!empty($d['user_id']) ? (int)$d['user_id'] : null),
                        $namaPeminjam,
                        sanitize($d['jabatan'] ?? (!empty($user['is_student']) ? 'Siswa' : '')),
                        sanitize($d['no_hp'] ?? ''),
                        sanitize($d['asal_unit'] ?? (!empty($user['kelas']) ? 'Kelas ' . $user['kelas'] : '')),
                        sanitize($d['nama_kegiatan'] ?? ''),
                        $ci['sarpras_id'],
                        $ci['jumlah'],
                        $ci['kondisi_sebelum'],
                        sanitize($d['tanggal_pinjam'] ?? date('Y-m-d')),
                        !empty($d['tanggal_kembali_rencana']) ? sanitize($d['tanggal_kembali_rencana']) : null,
                        $actorId,
                        $actorId
                    ]);
                    $insertedId = (int)db()->lastInsertId();
                    if ($firstId === 0) $firstId = $insertedId;
                    $stB = db()->prepare("SELECT nama FROM sarpras WHERE id = ? LIMIT 1");
                    $stB->execute([$ci['sarpras_id']]);
                    $itemSummaries[] = ((string)($stB->fetchColumn() ?: 'Barang')) . " ({$ci['jumlah']} unit)";
                }
                db()->commit();

                try {
                    $peminjamUserId = (!empty($user['is_student']) || empty($d['user_id'])) ? 0 : (int)$d['user_id'];
                    $notifActor = !empty($user['is_student']) ? null : ($actorId > 0 ? $actorId : null);
                    $targets = notif_resolve_module_managers('e-sarpras', (int)($notifActor ?: 0));
                    if ($peminjamUserId > 0) $targets[] = $peminjamUserId;
                    if (!empty($targets)) {
                        notif_emit_safe([
                            'title' => '📦 Peminjaman Sarpras Dicatat',
                            'message' => "{$namaPeminjam} meminjam: " . implode(', ', $itemSummaries) . '.',
                            'link_url' => 'modules/e-sarpras/#/peminjaman',
                            'link_label' => 'Lihat Peminjaman',
                            'source_module' => 'e-sarpras',
                            'send_modal' => $peminjamUserId > 0 ? 1 : 0,
                            'send_push' => 1,
                            'push_portal' => $peminjamUserId > 0 ? 'guru' : 'eportal'
                        ], array_values(array_unique($targets)), [], $notifActor);
                    }
                } catch (Exception $ex) {}
                json_response(201, true, count($cleanItems) . ' barang peminjaman berhasil dicatat', ['id' => $firstId, 'kode_peminjaman' => $kodeBatch, 'count' => count($cleanItems)]);
            } catch (PDOException $e) {
                if (db()->inTransaction()) db()->rollBack();
                json_response(500, false, 'Error: ' . $e->getMessage());
            }
            break;
            
        case 'update':
            // Can return a single item or all items sharing kode_peminjaman
            $d = get_input();
            
            $id = (int)($d['id'] ?? 0);
            if (!$id) json_response(400, false, 'ID tidak valid');
            $returnBatch = !empty($d['return_batch']);
            
            try {
                $stCur = db()->prepare("SELECT kode_peminjaman, created_by, user_id FROM sarpras_peminjaman WHERE id = ? LIMIT 1");
                $stCur->execute([$id]);
                $curRow = $stCur->fetch(PDO::FETCH_ASSOC);
                if (!$curRow) json_response(404, false, 'Data peminjaman tidak ditemukan');
                if ($pjmScopeSelf && (int)($curRow['created_by'] ?? 0) !== $actorId && (int)($curRow['user_id'] ?? 0) !== $actorId) {
                    json_response(403, false, 'Anda hanya dapat memperbarui data peminjaman milik Anda sendiri.');
                }
                $kodeBatch = trim((string)($curRow['kode_peminjaman'] ?? ''));

                if ($returnBatch && $kodeBatch !== '') {
                    $q = "UPDATE sarpras_peminjaman 
                          SET tanggal_kembali_aktual = ?, kondisi_sesudah = ?, catatan = ?, status = 'Dikembalikan', updated_by = ? 
                          WHERE kode_peminjaman = ? AND status = 'Dipinjam'";
                    db()->prepare($q)->execute([
                        sanitize($d['tanggal_kembali_aktual'] ?? date('Y-m-d')),
                        sanitize($d['kondisi_sesudah'] ?? ''),
                        sanitize($d['catatan'] ?? ''),
                        $actorId,
                        $kodeBatch
                    ]);
                } else {
                    $q = "UPDATE sarpras_peminjaman 
                          SET tanggal_kembali_aktual = ?, kondisi_sesudah = ?, catatan = ?, status = 'Dikembalikan', updated_by = ? 
                          WHERE id = ?";
                    db()->prepare($q)->execute([
                        sanitize($d['tanggal_kembali_aktual'] ?? date('Y-m-d')),
                        sanitize($d['kondisi_sesudah'] ?? ''),
                        sanitize($d['catatan'] ?? ''),
                        $actorId,
                        $id
                    ]);
                }
                try {
                    $stPm = db()->prepare("SELECT p.user_id, p.nama_peminjam, s.nama AS barang_nama FROM sarpras_peminjaman p JOIN sarpras s ON p.sarpras_id = s.id WHERE p.id = ? LIMIT 1");
                    $stPm->execute([$id]);
                    $pm = $stPm->fetch(PDO::FETCH_ASSOC);
                    if ($pm) {
                        $notifActor = !empty($user['is_student']) ? null : ($actorId > 0 ? $actorId : null);
                        $targets = notif_resolve_module_managers('e-sarpras', (int)($notifActor ?: 0));
                        if (!empty($pm['user_id']) && (int)$pm['user_id'] > 0) $targets[] = (int)$pm['user_id'];
                        if (!empty($targets)) {
                            notif_emit_safe([
                                'title' => '✅ Pengembalian Sarpras Selesai',
                                'message' => "{$pm['barang_nama']} yang dipinjam oleh {$pm['nama_peminjam']} telah dikembalikan.",
                                'link_url' => 'modules/e-sarpras/#/peminjaman',
                                'link_label' => 'Lihat Peminjaman',
                                'source_module' => 'e-sarpras',
                                'send_modal' => 0,
                                'send_push' => 1
                            ], array_values(array_unique($targets)), [], $notifActor);
                        }
                    }
                } catch (Exception $ex) {}
                json_response(200, true, 'Barang berhasil dikembalikan');
            } catch (PDOException $e) {
                json_response(500, false, 'Error: ' . $e->getMessage());
            }
            break;
            
        case 'delete':
            $d = get_input();
            $id = (int)($d['id'] ?? 0);
            try {
                if ($pjmScopeSelf) {
                    $stChk = db()->prepare("SELECT created_by, user_id FROM sarpras_peminjaman WHERE id = ? LIMIT 1");
                    $stChk->execute([$id]);
                    $cRow = $stChk->fetch(PDO::FETCH_ASSOC);
                    if ($cRow && (int)($cRow['created_by'] ?? 0) !== $actorId && (int)($cRow['user_id'] ?? 0) !== $actorId) {
                        json_response(403, false, 'Anda hanya dapat menghapus data peminjaman milik Anda sendiri.');
                    }
                }
                db()->prepare("DELETE FROM sarpras_peminjaman WHERE id=?")->execute([$id]);
                json_response(200, true, 'Data peminjaman dihapus');
            } catch (PDOException $e) {
                json_response(500, false, 'Error: ' . $e->getMessage());
            }
            break;
            
        case 'print':
            $id = (int)($_GET['id'] ?? 0);
            if (!$id) die("ID Invalid");
            
            // Get Peminjaman data (and all sibling items in same batch if kode_peminjaman is set)
            $stmt = db()->prepare("
                SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, COALESCE(r.nama, 'Gudang') as ruang_nama
                FROM sarpras_peminjaman p
                JOIN sarpras s ON p.sarpras_id = s.id
                LEFT JOIN ruang r ON s.ruang_id = r.id
                WHERE p.id = ?
            ");
            $stmt->execute([$id]);
            $pData = $stmt->fetch();
            if (!$pData) die("Data peminjaman tidak ditemukan");

            $batchItems = [$pData];
            if (!empty($pData['kode_peminjaman'])) {
                $stBatch = db()->prepare("
                    SELECT p.*, s.nama as sarpras_nama, s.kode_inventaris, COALESCE(r.nama, 'Gudang') as ruang_nama
                    FROM sarpras_peminjaman p
                    JOIN sarpras s ON p.sarpras_id = s.id
                    LEFT JOIN ruang r ON s.ruang_id = r.id
                    WHERE p.kode_peminjaman = ?
                    ORDER BY p.id ASC
                ");
                $stBatch->execute([$pData['kode_peminjaman']]);
                $rowsBatch = $stBatch->fetchAll();
                if (!empty($rowsBatch)) $batchItems = $rowsBatch;
            }
            
            // Get settings for Kop and Signature
            $namaWaka = get_setting('sarpras_waka_sarpras', '..........................');
            $jenisSurat = ($pData['status'] == 'Dikembalikan') ? "SURAT BUKTI PENGEMBALIAN BARANG" : "SURAT BUKTI PEMINJAMAN BARANG";
            
            $html = "<!DOCTYPE html><html><head><meta charset='UTF-8'><title>Cetak Peminjaman</title>";
            $html .= "<style>
                @page { size: A4 portrait; margin: 14mm 16mm; }
                body { font-family: 'Times New Roman', Times, serif; font-size: 11pt; max-width: 780px; margin: 0 auto; line-height: 1.42; color: #000; background: #fff; }
                .sp-print-kop { width: 100%; text-align: center; margin: 0 0 14px 0; padding: 0; }
                .sp-print-kop img { width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }
                .sp-print-header { text-align: center; margin-bottom: 16px; }
                .sp-print-header h2 { margin: 0; font-size: 13.5pt; font-weight: bold; text-transform: uppercase; text-decoration: underline; }
                .sp-print-table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; }
                .sp-print-table td { padding: 3px 4px; vertical-align: top; }
                .sp-print-table td:first-child { width: 28%; }
                .sp-print-table td:nth-child(2) { width: 4%; text-align: center; }
                .sp-items-grid { width: 100%; border-collapse: collapse; margin: 10px 0 14px; font-size: 10pt; }
                .sp-items-grid th, .sp-items-grid td { border: 1px solid #000; padding: 5px 6px; vertical-align: top; }
                .sp-items-grid th { background: #f1f5f9; text-align: center; font-weight: bold; }
                .sp-signature-container { margin-top: 32px; display: table; width: 100%; page-break-inside: avoid; }
                .sp-signature-box { display: table-cell; width: 50%; text-align: center; vertical-align: bottom; }
                .sp-signature-space { height: 68px; }
                @media print { 
                    body { padding: 0; max-width: 100%; margin: 0; } 
                    .no-print { display: none; }
                }
            </style>";
            $html .= "</head><body onload='window.print()'>";
            
            // Render KOP proporsional
            $kopUrl = global_kop_surat_url();
            if ($kopUrl) {
                $html .= "<div class='sp-print-kop'><img src='{$kopUrl}' alt='Kop Surat' onerror=\"this.style.display='none'\"></div>";
            } else {
                $html .= "<div class='sp-print-kop' style='border-bottom:2px solid #000; padding: 10px 0; font-weight:bold;'>" . htmlspecialchars(get_setting('nama_sekolah', 'Sekolah')) . "</div>";
            }
            
            $html .= "<div class='sp-print-header'><h2>{$jenisSurat}</h2>" . (!empty($pData['kode_peminjaman']) ? "<div style='font-size:9.5pt;margin-top:3px;'>Kode: " . htmlspecialchars($pData['kode_peminjaman']) . "</div>" : "") . "</div>";
            
            $html .= "<p style='margin:6px 0;'>Yang bertanda tangan di bawah ini:</p>";
            $html .= "<table class='sp-print-table'>";
            $html .= "<tr><td>Nama</td><td>:</td><td>" . htmlspecialchars($pData['nama_peminjam']) . "</td></tr>";
            $html .= "<tr><td>Jabatan</td><td>:</td><td>" . htmlspecialchars($pData['jabatan'] ?: '-') . "</td></tr>";
            $html .= "<tr><td>No. HP</td><td>:</td><td>" . htmlspecialchars($pData['no_hp'] ?: '-') . "</td></tr>";
            $html .= "<tr><td>Asal Unit</td><td>:</td><td>" . htmlspecialchars($pData['asal_unit'] ?: '-') . "</td></tr>";
            $html .= "<tr><td>Keperluan Kegiatan</td><td>:</td><td>" . htmlspecialchars($pData['nama_kegiatan'] ?: '-') . "</td></tr>";
            $html .= "<tr><td>Tanggal Pinjam</td><td>:</td><td>" . date('d/m/Y', strtotime($pData['tanggal_pinjam'])) . "</td></tr>";
            if ($pData['status'] == 'Dikembalikan') {
                $html .= "<tr><td>Tanggal Kembali Aktual</td><td>:</td><td>" . ($pData['tanggal_kembali_aktual'] ? date('d/m/Y', strtotime($pData['tanggal_kembali_aktual'])) : '-') . "</td></tr>";
            } elseif (!empty($pData['tanggal_kembali_rencana'])) {
                $html .= "<tr><td>Rencana Kembali</td><td>:</td><td>" . date('d/m/Y', strtotime($pData['tanggal_kembali_rencana'])) . "</td></tr>";
            }
            $html .= "</table>";
            
            $txt1 = ($pData['status'] == 'Dikembalikan') ? "Telah mengembalikan" : "Dengan ini meminjam";
            $html .= "<p style='margin:6px 0;'>{$txt1} Barang/Aset Sekolah dengan rincian sebagai berikut:</p>";
            $html .= "<table class='sp-items-grid'><thead><tr><th style='width:6%;'>No</th><th style='width:28%;'>Nama Barang</th><th style='width:18%;'>Kode Inventaris</th><th style='width:18%;'>Lokasi / Ruang</th><th style='width:10%;'>Jumlah</th><th style='width:20%;'>Kondisi</th></tr></thead><tbody>";
            foreach ($batchItems as $idx => $bi) {
                $kond = ($bi['status'] == 'Dikembalikan') ? ($bi['kondisi_sesudah'] ?: 'Baik') : ($bi['kondisi_sebelum'] ?: 'Baik');
                $html .= "<tr>
                    <td style='text-align:center;'>" . ($idx + 1) . "</td>
                    <td><b>" . htmlspecialchars($bi['sarpras_nama']) . "</b></td>
                    <td style='text-align:center;'>" . htmlspecialchars($bi['kode_inventaris']) . "</td>
                    <td>" . htmlspecialchars($bi['ruang_nama'] ?: '-') . "</td>
                    <td style='text-align:center;'>" . (int)$bi['jumlah'] . " Unit</td>
                    <td>" . nl2br(htmlspecialchars($kond)) . "</td>
                </tr>";
            }
            $html .= "</tbody></table>";
            
            $txt2 = ($pData['status'] == 'Dikembalikan') ? "Demikian bukti pengembalian ini dibuat untuk digunakan sebagaimana mestinya." : "Demikian berita acara peminjaman ini dibuat. Peminjam bertanggung jawab atas kondisi barang tersebut selama masa peminjaman.";
            $html .= "<p>{$txt2}</p>";
            
            $todayDate = date('j F Y');
            $mon = array('January' => 'Januari', 'February' => 'Februari', 'March' => 'Maret', 'April' => 'April', 'May' => 'Mei', 'June' => 'Juni', 'July' => 'Juli', 'August' => 'Agustus', 'September' => 'September', 'October' => 'Oktober', 'November' => 'November', 'December' => 'Desember');
            $todayDate = strtr($todayDate, $mon);
            
            $html .= "<div class='sp-signature-container'>";
            $html .= "<div class='sp-signature-box'>";
            $html .= "Mengetahui,<br>Wakil Kepala Sarpras<br><div class='sp-signature-space'></div><b>" . htmlspecialchars($namaWaka) . "</b>";
            $html .= "</div>";
            $html .= "<div class='sp-signature-box'>";
            $kotaTitle = ucfirst(strtolower(global_kota()));
            $html .= "{$kotaTitle}, {$todayDate}<br>Yang ".($pData['status'] == 'Dikembalikan' ? 'mengembalikan' : 'meminjam')."<br><div class='sp-signature-space'></div><b>" . htmlspecialchars($pData['nama_peminjam']) . "</b>";
            $html .= "</div>";
            $html .= "</div>";
            
            $html .= "</body></html>";
            
            header('Content-Type: text/html; charset=utf-8');
            echo $html;
            exit;
    }
}
