<?php
/**
 * E-Performance — Instrumen & Penilai API
 */
require_once __DIR__ . '/config_perf.php';
require_once __DIR__ . '/scoring_helper.php';

$auth = perf_auth_check();
$role = $auth['role'];

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$db = db();

try {
    switch ($action) {
        case 'list_pertanyaan':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            $periode_id = (int)($_GET['periode_id'] ?? 0);
            $is_manual = isset($_GET['is_manual']) ? (int)$_GET['is_manual'] : 0;
            $stmt = $db->prepare("SELECT * FROM perf_instrumen WHERE periode_id = ? AND is_manual = ? ORDER BY kategori, id");
            $stmt->execute([$periode_id, $is_manual]);
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
            json_response(200, true, 'Data pertanyaan', $data);
            break;

        case 'create_pertanyaan':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            
            $kategori = trim($input['kategori'] ?? '');
            $pertanyaan = trim($input['pertanyaan'] ?? '');
            $target_penilai = $input['target_penilai'] ?? [];
            $target_dinilai = $input['target_dinilai'] ?? [];
            $periode_id = (int)($input['periode_id'] ?? 0);
            
            if (!$periode_id) throw new Exception('Periode belum dipilih', 400);
            perf_require_periode_not_finished($db, $periode_id);
            if (!$kategori || !$pertanyaan) {
                throw new Exception('Kategori dan pertanyaan harus diisi', 400);
            }
            if (empty($target_penilai)) {
                throw new Exception('Pilih minimal satu penilai', 400);
            }
            if (empty($target_dinilai)) {
                throw new Exception('Pilih minimal satu target dinilai', 400);
            }
            
            $target_jabatan_str = is_array($target_penilai) ? implode(',', $target_penilai) : $target_penilai;
            $target_dinilai_str = is_array($target_dinilai) ? implode(',', $target_dinilai) : $target_dinilai;
            $is_manual = isset($input['is_manual']) ? (int)$input['is_manual'] : 0;
            $tipe_jawaban = $input['tipe_jawaban'] ?? 'angka';
            $skor_ya = isset($input['skor_ya']) && $input['skor_ya'] !== '' ? (float)$input['skor_ya'] : 100;
            $skor_tidak = isset($input['skor_tidak']) && $input['skor_tidak'] !== '' ? (float)$input['skor_tidak'] : 0;
            
            $stmt = $db->prepare("INSERT INTO perf_instrumen (periode_id, kode, kategori, target_jabatan, target_dinilai, pertanyaan, is_manual, tipe_jawaban, skor_ya, skor_tidak) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$periode_id, 'P'.time(), $kategori, $target_jabatan_str, $target_dinilai_str, $pertanyaan, $is_manual, $tipe_jawaban, $skor_ya, $skor_tidak]);
            
            json_response(200, true, 'Pertanyaan berhasil disimpan');
            break;

        case 'delete_pertanyaan':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $id = (int)($input['id'] ?? 0);
            $stmtPer = $db->prepare("SELECT periode_id FROM perf_instrumen WHERE id = ? LIMIT 1");
            $stmtPer->execute([$id]);
            $instPeriodeId = (int)$stmtPer->fetchColumn();
            if ($instPeriodeId > 0) {
                perf_require_periode_not_finished($db, $instPeriodeId);
            }
            
            // Check if already assessed
            $chk = $db->prepare("SELECT COUNT(*) FROM perf_penilaian WHERE instrumen_id = ?");
            $chk->execute([$id]);
            if ($chk->fetchColumn() > 0) {
                throw new Exception('Pertanyaan ini sudah dinilai oleh penilai sehingga tidak dapat dihapus', 400);
            }
            
            $stmt = $db->prepare("DELETE FROM perf_instrumen WHERE id = ?");
            $stmt->execute([$id]);
            
            json_response(200, true, 'Pertanyaan berhasil dihapus');
            break;

        case 'bulk_delete_pertanyaan':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $ids = $input['ids'] ?? [];
            if (!is_array($ids) || empty($ids)) {
                throw new Exception('Tidak ada pertanyaan yang dipilih', 400);
            }
            $cleanIds = array_values(array_filter(array_map('intval', $ids), fn($v) => $v > 0));
            if (!empty($cleanIds)) {
                $phPer = implode(',', array_fill(0, count($cleanIds), '?'));
                $stmtPer = $db->prepare("SELECT DISTINCT periode_id FROM perf_instrumen WHERE id IN ($phPer)");
                $stmtPer->execute($cleanIds);
                foreach ($stmtPer->fetchAll(PDO::FETCH_COLUMN) as $pId) {
                    if ((int)$pId > 0) {
                        perf_require_periode_not_finished($db, (int)$pId);
                    }
                }
            }

            $success = 0;
            $failed = 0;
            $failed_reasons = [];

            $chk = $db->prepare("SELECT COUNT(*) FROM perf_penilaian WHERE instrumen_id = ?");
            $del = $db->prepare("DELETE FROM perf_instrumen WHERE id = ?");
            
            foreach ($ids as $id) {
                $chk->execute([$id]);
                if ($chk->fetchColumn() > 0) {
                    $failed++;
                    continue;
                }
                $del->execute([$id]);
                $success++;
            }
            
            $msg = "Berhasil menghapus $success pertanyaan.";
            if ($failed > 0) {
                $msg .= " $failed gagal dihapus karena sudah digunakan dalam penilaian.";
            }
            
            json_response(200, true, $msg, ['success' => $success, 'failed' => $failed]);
            break;

        case 'import_pertanyaan':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $target_penilai = $input['target_penilai'] ?? [];
            $target_dinilai = $input['target_dinilai'] ?? [];
            $periode_id = (int)($input['periode_id'] ?? 0);
            
            if (!$periode_id) throw new Exception('Periode belum dipilih', 400);
            perf_require_periode_not_finished($db, $periode_id);
            if (empty($target_penilai)) throw new Exception('Pilih minimal satu penilai', 400);
            if (empty($target_dinilai)) throw new Exception('Pilih minimal satu dinilai', 400);
            
            $target_jabatan_str = is_array($target_penilai) ? implode(',', $target_penilai) : $target_penilai;
            $target_dinilai_str = is_array($target_dinilai) ? implode(',', $target_dinilai) : $target_dinilai;
            $is_manual = isset($input['is_manual']) ? (int)$input['is_manual'] : 0;
            
            $data = $input['data'] ?? [];
            if (empty($data)) throw new Exception('Tidak ada data yang valid untuk diimpor.', 400);
            
            $success_count = 0;
            foreach ($data as $row) {
                // Header must match 'Kategori Penilaian' and 'Pertanyaan'
                $kategori = trim($row['Kategori Penilaian'] ?? $row['kategori_penilaian'] ?? $row['Kategori'] ?? '');
                $pertanyaan = trim($row['Pertanyaan'] ?? $row['pertanyaan'] ?? '');
                
                if ($kategori && $pertanyaan) {
                    $tipe_jawaban = trim($row['Tipe Isian'] ?? $row['tipe_isian'] ?? 'angka');
                    $tipe_jawaban = (strtolower($tipe_jawaban) === 'ya/tidak' || strtolower($tipe_jawaban) === 'ya_tidak') ? 'ya_tidak' : 'angka';
                    $skor_ya = isset($row['Skor Ya']) && $row['Skor Ya'] !== '' ? (float)$row['Skor Ya'] : 100;
                    $skor_tidak = isset($row['Skor Tidak']) && $row['Skor Tidak'] !== '' ? (float)$row['Skor Tidak'] : 0;

                    $stmt = $db->prepare("INSERT INTO perf_instrumen (periode_id, kode, kategori, target_jabatan, target_dinilai, pertanyaan, is_manual, tipe_jawaban, skor_ya, skor_tidak) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                    $stmt->execute([$periode_id, 'P'.time().$success_count, $kategori, $target_jabatan_str, $target_dinilai_str, $pertanyaan, $is_manual, $tipe_jawaban, $skor_ya, $skor_tidak]);
                    $success_count++;
                }
            }
            
            json_response(200, true, "Berhasil mengimpor $success_count pertanyaan.");
            break;

        case 'list_penilai':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            $periode_id = (int)($_GET['periode_id'] ?? 0);
            $stmt = $db->prepare("SELECT * FROM perf_jenis_penilai WHERE periode_id = ? ORDER BY id");
            $stmt->execute([$periode_id]);
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
            json_response(200, true, 'Data penilai', $data);
            break;

        case 'list_dinilai':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            $stmt = $db->query("SELECT DISTINCT jenis_ptk FROM perf_ptk WHERE status = 1 ORDER BY jenis_ptk ASC");
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $data[] = ['jenis_ptk' => 'Teman Sejawat'];
            $data[] = ['jenis_ptk' => 'Diri Sendiri'];
            json_response(200, true, 'Data dinilai', $data);
            break;

        case 'create_penilai':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            
            $jenis_penilai = trim($input['jenis_penilai'] ?? '');
            $periode_id = (int)($input['periode_id'] ?? 0);
            
            if (!$periode_id) throw new Exception('Periode belum dipilih', 400);
            perf_require_periode_not_finished($db, $periode_id);
            if (!$jenis_penilai) {
                throw new Exception('Penilai harus diisi', 400);
            }
            
            $stmt = $db->prepare("INSERT INTO perf_jenis_penilai (periode_id, jenis_penilai, target_dinilai) VALUES (?, ?, ?)");
            $stmt->execute([$periode_id, $jenis_penilai, 'Semua PTK']); 
            
            json_response(200, true, 'Penilai berhasil disimpan');
            break;

        case 'delete_penilai':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $id = (int)($input['id'] ?? 0);
            $stmtPer = $db->prepare("SELECT periode_id FROM perf_jenis_penilai WHERE id = ? LIMIT 1");
            $stmtPer->execute([$id]);
            $jpPeriodeId = (int)$stmtPer->fetchColumn();
            if ($jpPeriodeId > 0) {
                perf_require_periode_not_finished($db, $jpPeriodeId);
            }
            
            $stmt = $db->prepare("DELETE FROM perf_jenis_penilai WHERE id = ?");
            $stmt->execute([$id]);
            
            json_response(200, true, 'Penilai berhasil dihapus');
            break;

        case 'list_tupoksi':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            // Fetch distinct jenis_ptk from perf_ptk (sebelumnya dari sarpras_referensi)
            $stmt = $db->query("SELECT DISTINCT jenis_ptk as nama FROM perf_ptk WHERE status = 1 ORDER BY jenis_ptk ASC");
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
            json_response(200, true, 'Data tupoksi', $data);
            break;

        case 'list_progress':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin' && !in_array('instrumen', $auth['permissions'] ?? [], true) && !in_array('pengaturan', $auth['permissions'] ?? [], true) && !in_array('hasil', $auth['permissions'] ?? [], true)) {
                throw new Exception('Akses ditolak', 403);
            }
            $periode_id = (int)($_GET['periode_id'] ?? 0);
            
            // 1. Get all assigned penilai roles for this period
            $stmt = $db->prepare("SELECT jenis_penilai FROM perf_jenis_penilai WHERE periode_id = ?");
            $stmt->execute([$periode_id]);
            $roles = $stmt->fetchAll(PDO::FETCH_COLUMN);

            // Preload shared lookups once so expected counts match perfGetInstrumenForTarget() consistently
            perf_reconcile_all_jadwal_siswa($db, (int)$periode_id);
            $allPeriodInstrumen = perfLoadPeriodInstrumen($db, $periode_id);
            $qIdCache = [];

            $stmtPsgAll = $db->prepare("SELECT DISTINCT perf_siswa_id, perf_ptk_id FROM perf_siswa_guru WHERE periode_id = ?");
            $stmtPsgAll->execute([$periode_id]);
            $psgBySiswa = [];
            $assignedPtkIdSet = [];
            while ($psgRow = $stmtPsgAll->fetch(PDO::FETCH_ASSOC)) {
                $psgBySiswa[(int)$psgRow['perf_siswa_id']][] = (int)$psgRow['perf_ptk_id'];
                $assignedPtkIdSet[(int)$psgRow['perf_ptk_id']] = true;
            }

            $ptkById = [];
            $ptkByNiy = [];
            $openStaffIds = [];
            $nonKepsekActivePtks = [];
            $stmtAllPtk = $db->query("SELECT id, niy, jenis_ptk, jabatan, mata_pelajaran, status FROM perf_ptk");
            while ($pr = $stmtAllPtk->fetch(PDO::FETCH_ASSOC)) {
                $pid = (int)$pr['id'];
                $ptkById[$pid] = $pr;
                if ((int)$pr['status'] === 1) {
                    $niyKey = strtolower(trim((string)($pr['niy'] ?? '')));
                    if ($niyKey !== '') {
                        $ptkByNiy[$niyKey] = $pr;
                    }
                    if (perfIsSiswaOpenTarget($pr, $assignedPtkIdSet)) {
                        $openStaffIds[$pid] = true;
                    }
                    if (strtolower(trim((string)($pr['jenis_ptk'] ?? ''))) !== 'kepala sekolah') {
                        $nonKepsekActivePtks[] = $pr;
                    }
                }
            }

            $perfUsersByUsername = [];
            $stmtPUAll = $db->query("SELECT id, username FROM perf_users");
            while ($pur = $stmtPUAll->fetch(PDO::FETCH_ASSOC)) {
                $uKey = strtolower(trim((string)($pur['username'] ?? '')));
                if ($uKey !== '') {
                    $perfUsersByUsername[$uKey] = (int)$pur['id'];
                }
            }

            // Preload distinct answered (dinilai_ptk_id, instrumen_id) pairs per penilai_id
            $ansSetByPenilai = [];
            $stmtAnsAll = $db->prepare("
                SELECT DISTINCT penilai_id, dinilai_ptk_id, instrumen_id
                FROM perf_penilaian
                WHERE periode_id = ?
            ");
            $stmtAnsAll->execute([$periode_id]);
            while ($ar = $stmtAnsAll->fetch(PDO::FETCH_ASSOC)) {
                $ansSetByPenilai[(int)$ar['penilai_id']][(int)$ar['dinilai_ptk_id'] . '_' . (int)$ar['instrumen_id']] = true;
            }

            // Preload peer assignments for this periode
            $peersByPenilaiPtk = [];
            $stmtPeerAll = $db->prepare("SELECT DISTINCT penilai_ptk_id, dinilai_ptk_id FROM perf_penugasan_sejawat WHERE periode_id = ?");
            $stmtPeerAll->execute([$periode_id]);
            while ($peerRow = $stmtPeerAll->fetch(PDO::FETCH_ASSOC)) {
                $peersByPenilaiPtk[(int)$peerRow['penilai_ptk_id']][] = (int)$peerRow['dinilai_ptk_id'];
            }
            
            $progress_data = [];
            
            foreach ($roles as $role) {
                if (strtolower($role) === 'siswa') {
                    $openStaffSpecs = [];
                    foreach ($openStaffIds as $staffPid => $_true) {
                        $info = $ptkById[$staffPid];
                        $openStaffSpecs[] = [
                            'target_id' => $staffPid,
                            'mode' => 'siswa',
                            'jenis_ptk' => $info['jenis_ptk'] ?? 'Guru',
                            'jabatan' => $info['jabatan'] ?? '',
                            'mata_pelajaran' => $info['mata_pelajaran'] ?? '',
                        ];
                    }

                    $stmtS = $db->query("SELECT id, perf_user_id, username, nama_siswa as nama FROM perf_siswa WHERE status = 1");
                    $users = $stmtS->fetchAll(PDO::FETCH_ASSOC);

                    foreach ($users as $u) {
                        $p_id = (int)$u['perf_user_id'];
                        $targetSpecs = $openStaffSpecs;

                        if (!empty($psgBySiswa[$u['id']])) {
                            foreach ($psgBySiswa[$u['id']] as $assignedPtkId) {
                                if (isset($openStaffIds[$assignedPtkId]) || !isset($ptkById[$assignedPtkId]) || (int)$ptkById[$assignedPtkId]['status'] !== 1) {
                                    continue;
                                }
                                $info = $ptkById[$assignedPtkId];
                                $targetSpecs[] = [
                                    'target_id' => $assignedPtkId,
                                    'mode' => 'siswa',
                                    'jenis_ptk' => $info['jenis_ptk'] ?? 'Guru',
                                    'jabatan' => $info['jabatan'] ?? '',
                                    'mata_pelajaran' => $info['mata_pelajaran'] ?? '',
                                ];
                            }
                        }

                        $stats = perfComputeEvaluatorProgressStats(
                            $db,
                            $periode_id,
                            'Siswa',
                            $p_id,
                            $targetSpecs,
                            $ansSetByPenilai,
                            $qIdCache,
                            $allPeriodInstrumen
                        );

                        $progress_data[] = [
                            'id' => $u['id'],
                            'penilai_id' => $p_id,
                            'penilai_type' => 'siswa',
                            'nama' => $u['nama'],
                            'role' => 'Siswa',
                            'username' => $u['username'],
                            'answered' => $stats['answered'],
                            'total' => $stats['total'],
                            'percentage' => $stats['percentage']
                        ];
                    }
                } else if (strtolower($role) === 'kepsek' || strtolower($role) === 'kepala sekolah') {
                    $kepsekSpecs = [];
                    foreach ($nonKepsekActivePtks as $tg) {
                        $kepsekSpecs[] = [
                            'target_id' => (int)$tg['id'],
                            'mode' => 'kepsek',
                            'jenis_ptk' => $tg['jenis_ptk'] ?: 'Guru',
                            'jabatan' => $tg['jabatan'] ?? '',
                        ];
                    }

                    $stmtU = $db->prepare("SELECT id as portal_id, username, nama_lengkap as nama FROM users WHERE tupoksi = ? AND status = 1");
                    $stmtU->execute([$role]);
                    $users = $stmtU->fetchAll(PDO::FETCH_ASSOC);
                    
                    foreach ($users as $u) {
                        $uKey = strtolower(trim((string)$u['username']));
                        $perf_user_id = $perfUsersByUsername[$uKey] ?? 0;

                        $stats = perfComputeEvaluatorProgressStats(
                            $db,
                            $periode_id,
                            'Kepala Sekolah',
                            $perf_user_id,
                            $kepsekSpecs,
                            $ansSetByPenilai,
                            $qIdCache,
                            $allPeriodInstrumen
                        );
                        
                        $progress_data[] = [
                            'id' => $u['portal_id'],
                            'penilai_id' => $perf_user_id,
                            'penilai_type' => 'kepsek',
                            'nama' => $u['nama'],
                            'role' => $role,
                            'username' => $u['username'],
                            'answered' => $stats['answered'],
                            'total' => $stats['total'],
                            'percentage' => $stats['percentage']
                        ];
                    }
                } else {
                    // Guru / Staf
                    $stmtU = $db->prepare("SELECT id as portal_id, username, nama_lengkap as nama, jabatan FROM users WHERE tupoksi = ? AND status = 1");
                    $stmtU->execute([$role]);
                    $users = $stmtU->fetchAll(PDO::FETCH_ASSOC);
                    
                    foreach ($users as $u) {
                        $uKey = strtolower(trim((string)$u['username']));
                        $selfPtk = $ptkByNiy[$uKey] ?? null;
                        $perf_user_id = $perfUsersByUsername[$uKey] ?? 0;
                        $targetSpecs = [];

                        if ($selfPtk) {
                            $selfPtkId = (int)$selfPtk['id'];
                            $targetSpecs[] = [
                                'target_id' => $selfPtkId,
                                'mode' => 'self',
                                'jenis_ptk' => $selfPtk['jenis_ptk'] ?: $role,
                                'jabatan' => trim((string)($selfPtk['jabatan'] ?? '')) !== '' ? $selfPtk['jabatan'] : ($u['jabatan'] ?? ''),
                            ];

                            foreach ($peersByPenilaiPtk[$selfPtkId] ?? [] as $peerPtkId) {
                                $peerPtk = $ptkById[$peerPtkId] ?? null;
                                if (!$peerPtk || (int)$peerPtk['status'] !== 1) {
                                    continue;
                                }
                                $targetSpecs[] = [
                                    'target_id' => $peerPtkId,
                                    'mode' => 'peer',
                                    'jenis_ptk' => $peerPtk['jenis_ptk'] ?: 'Guru',
                                    'jabatan' => $peerPtk['jabatan'] ?? '',
                                ];
                            }
                        }

                        $stats = perfComputeEvaluatorProgressStats(
                            $db,
                            $periode_id,
                            $role,
                            $perf_user_id,
                            $targetSpecs,
                            $ansSetByPenilai,
                            $qIdCache,
                            $allPeriodInstrumen
                        );
                        
                        $progress_data[] = [
                            'id' => $u['portal_id'],
                            'penilai_id' => $perf_user_id,
                            'penilai_type' => 'guru',
                            'nama' => $u['nama'],
                            'role' => $role,
                            'username' => $u['username'],
                            'answered' => $stats['answered'],
                            'total' => $stats['total'],
                            'percentage' => $stats['percentage']
                        ];
                    }
                }
            }
            
            json_response(200, true, 'Data progress penilai', $progress_data);
            break;

        case 'reset_penilaian':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $raw = file_get_contents("php://input");
            $input = json_decode($raw, true);
            $penilai_id = (int)($input['penilai_id'] ?? 0);
            $penilai_type = $input['penilai_type'] ?? '';
            $periode_id = (int)($input['periode_id'] ?? 0);
            
            if (!$penilai_id || !$penilai_type || !$periode_id) {
                file_put_contents(__DIR__ . '/debug_reset.txt', "RAW: $raw\nINPUT: " . print_r($input, true) . "\nID: $penilai_id, TYPE: $penilai_type, PERIODE: $periode_id");
                throw new Exception('Data tidak lengkap', 400);
            }
            perf_require_periode_not_finished($db, $periode_id);
            
            $stmt = $db->prepare("DELETE FROM perf_penilaian WHERE penilai_id = ? AND penilai_type = ? AND periode_id = ?");
            $stmt->execute([$penilai_id, $penilai_type, $periode_id]);
            $deleted = $stmt->rowCount();
            
            json_response(200, true, "Berhasil menghapus $deleted penilaian.");
            break;

        case 'list_laporan':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            $periode_id = (int)($_GET['periode_id'] ?? 0);
            
            // Get active evaluator roles
            $stmtR = $db->prepare("SELECT jenis_penilai FROM perf_jenis_penilai WHERE periode_id = ?");
            $stmtR->execute([$periode_id]);
            $active_roles = $stmtR->fetchAll(PDO::FETCH_COLUMN);
            $active_roles_lower = array_map('strtolower', $active_roles);
            
            $has_siswa = in_array('siswa', $active_roles_lower);
            $has_kepsek = in_array('kepala sekolah', $active_roles_lower) || in_array('kepsek', $active_roles_lower);
            $has_guru = false;
            foreach ($active_roles_lower as $r) {
                if ($r !== 'siswa' && $r !== 'kepala sekolah' && $r !== 'kepsek') {
                    $has_guru = true;
                    break;
                }
            }

            // Get total potential evaluators
            $total_siswa = 0;
            if ($has_siswa) {
                $stmtS = $db->query("SELECT COUNT(id) FROM perf_siswa WHERE status = 1");
                $total_siswa = (int)$stmtS->fetchColumn();
            }

            $total_kepsek = 0;
            if ($has_kepsek) {
                $stmtK = $db->query("SELECT COUNT(id) FROM users WHERE tupoksi = 'Kepala Sekolah' AND status = 1");
                $total_kepsek = (int)$stmtK->fetchColumn();
            }

            // Sync active PTK roles/mapel & class student links, then preload perf_siswa_guru counts
            if ($has_siswa) {
                perf_reconcile_all_jadwal_siswa($db, (int)$periode_id);
            } else {
                perfSyncPtkFromPortalMaster($db, false);
            }
            $psgCountByPtk = [];
            $assignedPtkIdSet = [];
            $stmtPsgCnt = $db->prepare("SELECT perf_ptk_id, COUNT(DISTINCT perf_siswa_id) AS cnt FROM perf_siswa_guru WHERE periode_id = ? GROUP BY perf_ptk_id");
            $stmtPsgCnt->execute([$periode_id]);
            while ($pcRow = $stmtPsgCnt->fetch(PDO::FETCH_ASSOC)) {
                $pid = (int)$pcRow['perf_ptk_id'];
                $psgCountByPtk[$pid] = (int)$pcRow['cnt'];
                if ((int)$pcRow['cnt'] > 0) {
                    $assignedPtkIdSet[$pid] = true;
                }
            }

            $stmtP = $db->query("SELECT id, nama, jenis_ptk, jabatan, mata_pelajaran FROM perf_ptk WHERE status = 1 ORDER BY nama ASC");
            $ptks = $stmtP->fetchAll(PDO::FETCH_ASSOC);
            $allPeriodInstrumen = perfLoadPeriodInstrumen($db, (int)$periode_id);

            $laporan_data = [];
            foreach ($ptks as $p) {
                $total_expected = 0;
                $ptk_id = (int)$p['id'];
                $jenis_ptk = $p['jenis_ptk'];
                $ptkInfo = ['id' => $ptk_id, 'jenis_ptk' => $jenis_ptk, 'jabatan' => $p['jabatan'] ?? '', 'mata_pelajaran' => $p['mata_pelajaran'] ?? ''];
                $kepsekExpectedQuestions = [];

                if (strtolower($jenis_ptk) === 'kepala sekolah') {
                    $kepsekExpectedQuestions = perfGetInstrumenForTarget($db, (int)$periode_id, 'kepsek', $ptkInfo, 'Kepala Sekolah', $allPeriodInstrumen);
                    if ($has_kepsek && count($kepsekExpectedQuestions) > 0) {
                        $total_expected += $total_kepsek;
                    }
                } else {
                    if ($has_siswa) {
                        $siswaQ = perfGetInstrumenForTarget($db, (int)$periode_id, 'siswa', $ptkInfo, 'Siswa', $allPeriodInstrumen);
                        if (count($siswaQ) > 0) {
                            if (perfIsSiswaOpenTarget($ptkInfo, $assignedPtkIdSet)) {
                                $total_expected += $total_siswa;
                            } else {
                                $total_expected += (int)($psgCountByPtk[$ptk_id] ?? 0);
                            }
                        }
                    }

                    if ($has_kepsek) {
                        $kepsekExpectedQuestions = perfGetInstrumenForTarget($db, (int)$periode_id, 'kepsek', $ptkInfo, 'Kepala Sekolah', $allPeriodInstrumen);
                        if (count($kepsekExpectedQuestions) > 0) {
                            $total_expected += $total_kepsek;
                        }
                    }

                    if ($has_guru) {
                        $selfQ = perfGetInstrumenForTarget($db, (int)$periode_id, 'self', $ptkInfo, $jenis_ptk, $allPeriodInstrumen);
                        if (count($selfQ) > 0) {
                            $total_expected += 1;
                        }

                        $peerQ = perfGetInstrumenForTarget($db, (int)$periode_id, 'peer', $ptkInfo, $jenis_ptk, $allPeriodInstrumen);
                        if (count($peerQ) > 0) {
                            $stmtPeer = $db->prepare("SELECT COUNT(*) FROM perf_penugasan_sejawat WHERE dinilai_ptk_id = ? AND periode_id = ?");
                            $stmtPeer->execute([$ptk_id, $periode_id]);
                            $total_expected += (int)$stmtPeer->fetchColumn();
                        }
                    }
                }

                if ($total_expected === 0) $total_expected = 1;

                // Hitung penilai non-kepsek yang sudah menjawab
                $stmtAnsNonKs = $db->prepare("SELECT COUNT(DISTINCT penilai_id, penilai_type) FROM perf_penilaian WHERE dinilai_ptk_id = ? AND periode_id = ? AND LOWER(penilai_type) NOT IN ('kepsek', 'kepala sekolah')");
                $stmtAnsNonKs->execute([$ptk_id, $periode_id]);
                $answered = (int)$stmtAnsNonKs->fetchColumn();

                // Untuk Kepala Sekolah: jika target punya soal Sebagai Guru + Tugas Tambahan (misal Waka),
                // baru dihitung selesai penuh apabila keduanya sudah dinilai (bukan hanya salah satu)
                if ($has_kepsek && count($kepsekExpectedQuestions) > 0) {
                    $mainIds = [];
                    $tamIds = [];
                    foreach ($kepsekExpectedQuestions as $kq) {
                        if (!empty($kq['is_tambahan'])) $tamIds[] = (int)$kq['instrumen_id'];
                        else $mainIds[] = (int)$kq['instrumen_id'];
                    }
                    $stmtAnsKs = $db->prepare("SELECT DISTINCT instrumen_id FROM perf_penilaian WHERE dinilai_ptk_id = ? AND periode_id = ? AND LOWER(penilai_type) IN ('kepsek', 'kepala sekolah')");
                    $stmtAnsKs->execute([$ptk_id, $periode_id]);
                    $ksAnsweredIds = array_map('intval', $stmtAnsKs->fetchAll(PDO::FETCH_COLUMN));

                    if (!empty($ksAnsweredIds)) {
                        $hasMainDone = empty($mainIds) || count(array_intersect($mainIds, $ksAnsweredIds)) > 0;
                        $hasTamDone = empty($tamIds) || count(array_intersect($tamIds, $ksAnsweredIds)) > 0;
                        if ($hasMainDone && $hasTamDone) {
                            $answered += max(1, $total_kepsek);
                        }
                    }
                }

                $laporan_data[] = [
                    'id' => $ptk_id,
                    'nama' => $p['nama'],
                    'jenis_ptk' => $p['jenis_ptk'],
                    'answered' => $answered,
                    'total' => $total_expected,
                    'percentage' => min(100, (int)round(($answered / $total_expected) * 100))
                ];
            }

            json_response(200, true, 'Data laporan penilaian', $laporan_data);
            break;

        case 'copy_from_period':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $from_id = (int)($input['from_periode_id'] ?? 0);
            $to_id = (int)($input['to_periode_id'] ?? 0);
            
            if (!$from_id || !$to_id) throw new Exception('Periode asal dan tujuan harus dipilih', 400);
            if ($from_id === $to_id) throw new Exception('Periode asal dan tujuan tidak boleh sama', 400);
            perf_require_periode_not_finished($db, $to_id, 'Periode tujuan sudah selesai dan terkunci. Tidak dapat menyalin instrumen ke periode tersebut.');
            
            // Check if to_id already has data
            $chk1 = $db->prepare("SELECT COUNT(*) FROM perf_instrumen WHERE periode_id = ?");
            $chk1->execute([$to_id]);
            if ($chk1->fetchColumn() > 0) throw new Exception('Periode tujuan sudah memiliki data instrumen. Kosongkan dulu untuk menyalin.', 400);
            
            // Transaction so copy is complete and atomic (penilai, semua soal termasuk manual, dan aturan sejawat)
            $db->beginTransaction();
            try {
                // 1. Copy penilai (skip duplicates)
                $stmtSrcPen = $db->prepare("SELECT jenis_penilai, target_dinilai FROM perf_jenis_penilai WHERE periode_id = ? ORDER BY id ASC");
                $stmtSrcPen->execute([$from_id]);
                $chkPen = $db->prepare("SELECT id FROM perf_jenis_penilai WHERE periode_id = ? AND jenis_penilai = ? LIMIT 1");
                $insPen = $db->prepare("INSERT INTO perf_jenis_penilai (periode_id, jenis_penilai, target_dinilai) VALUES (?, ?, ?)");
                $cPen = 0;
                foreach ($stmtSrcPen->fetchAll(PDO::FETCH_ASSOC) as $jp) {
                    $chkPen->execute([$to_id, $jp['jenis_penilai']]);
                    if (!$chkPen->fetch()) {
                        $insPen->execute([$to_id, $jp['jenis_penilai'], $jp['target_dinilai'] ?: 'Semua PTK']);
                        $cPen++;
                    }
                }

                // 2. Copy ALL instrumen (both is_manual = 0 and is_manual = 1)
                $stmt2 = $db->prepare("SELECT * FROM perf_instrumen WHERE periode_id = ? ORDER BY is_manual ASC, urutan ASC, id ASC");
                $stmt2->execute([$from_id]);
                $questions = $stmt2->fetchAll(PDO::FETCH_ASSOC);

                $ins = $db->prepare("INSERT INTO perf_instrumen (periode_id, kode, kategori, target_jabatan, target_dinilai, pertanyaan, urutan, bobot, is_manual, tipe_jawaban, skor_ya, skor_tidak, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                $c = 0;
                $cManual = 0;
                foreach ($questions as $q) {
                    $isMan = (int)($q['is_manual'] ?? 0);
                    $ins->execute([
                        $to_id,
                        'P' . time() . '_' . $c,
                        $q['kategori'] ?? '',
                        $q['target_jabatan'] ?? '',
                        $q['target_dinilai'] ?? 'Semua',
                        $q['pertanyaan'] ?? '',
                        (int)($q['urutan'] ?? ($c + 1)),
                        (float)($q['bobot'] ?? 0),
                        $isMan,
                        $q['tipe_jawaban'] ?? 'angka',
                        (float)($q['skor_ya'] ?? 100),
                        (float)($q['skor_tidak'] ?? 0),
                        isset($q['status']) ? (int)$q['status'] : 1
                    ]);
                    if ($isMan === 1) $cManual++;
                    $c++;
                }

                // 3. Copy aturan sejawat (who evaluates whom)
                $cAturan = 0;
                $stmtSrcAt = $db->prepare("SELECT penilai_jenis, dinilai_jenis FROM perf_aturan_sejawat WHERE periode_id = ? ORDER BY id ASC");
                $stmtSrcAt->execute([$from_id]);
                $chkAt = $db->prepare("SELECT id FROM perf_aturan_sejawat WHERE periode_id = ? AND penilai_jenis = ? AND dinilai_jenis = ? LIMIT 1");
                $insAt = $db->prepare("INSERT INTO perf_aturan_sejawat (periode_id, penilai_jenis, dinilai_jenis) VALUES (?, ?, ?)");
                foreach ($stmtSrcAt->fetchAll(PDO::FETCH_ASSOC) as $at) {
                    $chkAt->execute([$to_id, $at['penilai_jenis'], $at['dinilai_jenis']]);
                    if (!$chkAt->fetch()) {
                        $insAt->execute([$to_id, $at['penilai_jenis'], $at['dinilai_jenis']]);
                        $cAturan++;
                    }
                }

                $db->commit();
                $cReguler = $c - $cManual;
                json_response(200, true, "Berhasil menyalin lengkap: {$cReguler} pertanyaan utama, {$cManual} soal penilaian lainnya, {$cPen} penilai, dan {$cAturan} aturan sejawat.");
            } catch (Exception $eCopy) {
                if ($db->inTransaction()) $db->rollBack();
                throw $eCopy;
            }
            break;

        case 'list_aturan_sejawat':
            if ($method !== 'GET') throw new Exception('Method not allowed', 405);
            $periode_id = (int)($_GET['periode_id'] ?? 0);
            $stmt = $db->prepare("SELECT penilai_jenis, GROUP_CONCAT(dinilai_jenis SEPARATOR '||') as dinilai_list FROM perf_aturan_sejawat WHERE periode_id = ? GROUP BY penilai_jenis");
            $stmt->execute([$periode_id]);
            $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
            json_response(200, true, 'Data aturan sejawat', $data);
            break;

        case 'create_aturan_sejawat':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $penilai = $input['penilai'] ?? [];
            $dinilai = $input['dinilai'] ?? [];
            $periode_id = (int)($input['periode_id'] ?? 0);
            
            if (!$periode_id) throw new Exception('Periode belum dipilih', 400);
            perf_require_periode_not_finished($db, $periode_id);
            if (empty($penilai)) throw new Exception('Pilih minimal satu penilai', 400);
            if (empty($dinilai)) throw new Exception('Pilih minimal satu target dinilai', 400);
            
            $stmt = $db->prepare("INSERT INTO perf_aturan_sejawat (periode_id, penilai_jenis, dinilai_jenis) VALUES (?, ?, ?)");
            $inserted = 0;
            foreach ($penilai as $p) {
                // Hapus aturan lama untuk penilai ini di periode ini agar bisa ditimpa (opsional, tapi lebih baik append saja seperti sebelumnya, namun ini menghindari duplikat)
                foreach ($dinilai as $d) {
                    $chk = $db->prepare("SELECT id FROM perf_aturan_sejawat WHERE periode_id=? AND penilai_jenis=? AND dinilai_jenis=?");
                    $chk->execute([$periode_id, $p, $d]);
                    if (!$chk->fetch()) {
                        $stmt->execute([$periode_id, $p, $d]);
                        $inserted++;
                    }
                }
            }
            
            json_response(200, true, "Berhasil menambahkan $inserted aturan sejawat");
            break;

        case 'delete_aturan_sejawat':
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            if ($role !== 'admin' && $role !== 'superadmin') throw new Exception('Akses ditolak', 403);
            
            $input = get_input();
            $penilai_jenis = $input['penilai_jenis'] ?? '';
            $periode_id = (int)($input['periode_id'] ?? 0);
            perf_require_periode_not_finished($db, $periode_id);
            
            $stmt = $db->prepare("DELETE FROM perf_aturan_sejawat WHERE periode_id = ? AND penilai_jenis = ?");
            $stmt->execute([$periode_id, $penilai_jenis]);
            
            json_response(200, true, 'Aturan berhasil dihapus');
            break;

        default:
            throw new Exception('Aksi tidak valid', 400);
    }
} catch (Exception $e) {
    $code = (is_numeric($e->getCode()) && $e->getCode() >= 400) ? $e->getCode() : 500;
    json_response($code, false, $e->getMessage());
}
