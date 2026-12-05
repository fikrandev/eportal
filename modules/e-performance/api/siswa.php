<?php
/**
 * E-Performance — Siswa API
 * CRUD + Sampling + Generate Login
 */
require_once __DIR__ . '/config_perf.php';
require_once __DIR__ . '/scoring_helper.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':             listSiswa(); break;
    case 'create':           createSiswa(); break;
    case 'update':           updateSiswa(); break;
    case 'delete':           deleteSiswa(); break;
    case 'bulk_delete':      bulkDeleteSiswa(); break;
    case 'import':           importSiswa(); break;
    case 'get_portal_students': getPortalStudents(); break;
    case 'import_portal_students': importPortalStudents(); break;
    case 'sync_all_portal_students': syncAllPortalStudents(); break;
    case 'generate_sampling': generateSampling(); break;
    case 'sampling_list':    samplingList(); break;
    case 'get_guru_mapping': getGuruMapping(); break;
    case 'save_guru_mapping': saveGuruMapping(); break;
    case 'list_kelas':       listKelas(); break;
    case 'list_ptk_target':  listPtkTarget(); break;
    case 'list_ptk_by_tupoksi': listPtkByTupoksi(); break;
    case 'list_siswa_by_kelas': listSiswaByKelas(); break;
    case 'save_penugasan':   savePenugasan(); break;
    case 'copy_penugasan':   copyPenugasan(); break;
    case 'sync_from_jadwal': syncFromJadwal(); break;
    default: json_response(400, false, 'Action tidak valid.');
}

function listSiswa() {
    perf_require_admin();
    try {
        perfSyncActiveSiswaFromPortal(db());
        $periodeId = isset($_GET['periode_id']) ? (int)$_GET['periode_id'] : 0;
        
        // Ambil data siswa aktif
        $stmtSiswa = db()->prepare("SELECT * FROM perf_siswa WHERE status = 1 ORDER BY kelas ASC, nama_siswa ASC");
        $stmtSiswa->execute();
        $siswaList = $stmtSiswa->fetchAll(PDO::FETCH_ASSOC);
        
        // Ambil data penugasan (hanya PTK aktif)
        $stmtPenugasan = db()->prepare("
            SELECT psg.perf_siswa_id, p.nama, p.jenis_ptk 
            FROM perf_siswa_guru psg
            JOIN perf_ptk p ON psg.perf_ptk_id = p.id AND p.status = 1
            WHERE psg.periode_id = ?
        ");
        $stmtPenugasan->execute([$periodeId]);
        $penugasanData = $stmtPenugasan->fetchAll(PDO::FETCH_ASSOC);
        
        // Susun mapping penugasan
        $mapPenugasan = [];
        foreach ($penugasanData as $p) {
            $sid = $p['perf_siswa_id'];
            if (!isset($mapPenugasan[$sid])) $mapPenugasan[$sid] = [];
            $mapPenugasan[$sid][] = $p['nama'] . ' (' . $p['jenis_ptk'] . ')';
        }
        
        // Group by kelas
        $grouped = [];
        foreach ($siswaList as $s) {
            $k = $s['kelas'];
            if (!isset($grouped[$k])) $grouped[$k] = [];
            if (isset($mapPenugasan[$s['id']])) {
                $cnt = count($mapPenugasan[$s['id']]);
                if ($cnt > 3) {
                    $s['target_penilaian'] = $cnt . ' Guru (' . implode(', ', array_slice($mapPenugasan[$s['id']], 0, 2)) . ', dst.)';
                } else {
                    $s['target_penilaian'] = implode(', ', $mapPenugasan[$s['id']]);
                }
            } else {
                $s['target_penilaian'] = '-';
            }
            $grouped[$k][] = $s;
        }
        
        json_response(200, true, 'Data Siswa Grouped.', $grouped);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function createSiswa() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $nama = sanitize($input['nama_siswa'] ?? '');
    $kelas = sanitize($input['kelas'] ?? '');
    if (empty($nama) || empty($kelas)) json_response(400, false, 'Nama dan Kelas wajib diisi.');

    try {
        $stmt = db()->prepare("INSERT INTO perf_siswa (nama_siswa, kelas) VALUES (?, ?)");
        $stmt->execute([$nama, $kelas]);
        json_response(201, true, 'Siswa berhasil ditambahkan.', ['id' => db()->lastInsertId()]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function updateSiswa() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);
    try {
        $stmt = db()->prepare("UPDATE perf_siswa SET nama_siswa=?, kelas=? WHERE id=?");
        $stmt->execute([sanitize($input['nama_siswa'] ?? ''), sanitize($input['kelas'] ?? ''), $id]);
        json_response(200, true, 'Siswa berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function deleteSiswa() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);
    try {
        // Delete related user
        $stmt = db()->prepare("SELECT perf_user_id FROM perf_siswa WHERE id = ?");
        $stmt->execute([$id]);
        $s = $stmt->fetch();
        if ($s && $s['perf_user_id']) {
            db()->prepare("DELETE FROM perf_users WHERE id = ?")->execute([$s['perf_user_id']]);
        }
        db()->prepare("DELETE FROM perf_siswa WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Siswa berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function bulkDeleteSiswa() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $ids = $input['ids'] ?? [];
    if (empty($ids)) json_response(400, false, 'Tidak ada data terpilih.');

    try {
        db()->beginTransaction();
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        
        // Delete related users
        $stmt = db()->prepare("SELECT perf_user_id FROM perf_siswa WHERE id IN ($placeholders)");
        $stmt->execute($ids);
        $userIds = $stmt->fetchAll(PDO::FETCH_COLUMN);
        $userIds = array_filter($userIds); // Remove nulls

        if (!empty($userIds)) {
            $up = implode(',', array_fill(0, count($userIds), '?'));
            db()->prepare("DELETE FROM perf_users WHERE id IN ($up)")->execute($userIds);
        }

        // Delete siswa
        db()->prepare("DELETE FROM perf_siswa WHERE id IN ($placeholders)")->execute($ids);
        
        db()->commit();
        json_response(200, true, count($ids) . ' siswa berhasil dihapus.');
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}


function importSiswa() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $rows = $input['data'] ?? [];
    if (empty($rows)) json_response(400, false, 'Data import kosong.');

    $inserted = 0;
    try {
        db()->beginTransaction();
        foreach ($rows as $row) {
            $nama = trim($row['Nama'] ?? $row['nama_siswa'] ?? '');
            $kelas = trim($row['Kelas'] ?? $row['kelas'] ?? '');
            if (empty($nama) || empty($kelas)) continue;
            $stmt = db()->prepare("INSERT INTO perf_siswa (nama_siswa, kelas) VALUES (?, ?)");
            $stmt->execute([$nama, $kelas]);
            $inserted++;
        }
        db()->commit();
        json_response(200, true, "$inserted siswa berhasil diimport.");
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function generateSampling() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $periodeId = (int)($input['periode_id'] ?? 0);
    $jumlah = (int)($input['jumlah'] ?? 10);
    $kelas = $input['kelas'] ?? '';

    if ($periodeId <= 0) json_response(400, false, 'Periode harus dipilih.');
    perf_require_periode_not_finished(db(), $periodeId);

    try {
        // Get eligible siswa
        $sql = "SELECT id FROM perf_siswa WHERE status = 1 AND perf_user_id IS NOT NULL";
        $params = [];
        if ($kelas) { $sql .= " AND kelas = ?"; $params[] = $kelas; }
        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $allSiswa = $stmt->fetchAll(PDO::FETCH_COLUMN);

        if (count($allSiswa) < $jumlah) $jumlah = count($allSiswa);
        if ($jumlah <= 0) json_response(400, false, 'Tidak ada siswa yang memenuhi syarat.');

        // Random pick
        $picked = array_rand(array_flip($allSiswa), $jumlah);
        if (!is_array($picked)) $picked = [$picked];

        // Clear existing sampling for this periode
        $stmt = db()->prepare("DELETE FROM perf_sampling WHERE periode_id = ?");
        $stmt->execute([$periodeId]);

        // Insert new sampling
        $stmt = db()->prepare("INSERT INTO perf_sampling (perf_siswa_id, periode_id) VALUES (?, ?)");
        foreach ($picked as $sid) {
            $stmt->execute([$sid, $periodeId]);
        }

        json_response(200, true, count($picked) . " siswa berhasil di-sampling.");
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function samplingList() {
    perf_require_admin();
    $periodeId = isset($_GET['periode_id']) ? (int)$_GET['periode_id'] : 0;
    try {
        $stmt = db()->prepare("
            SELECT s.*, ps.nama_siswa, ps.kelas, ps.username
            FROM perf_sampling s
            JOIN perf_siswa ps ON s.perf_siswa_id = ps.id
            WHERE s.periode_id = ?
            ORDER BY ps.kelas, ps.nama_siswa
        ");
        $stmt->execute([$periodeId]);
        json_response(200, true, 'Sampling list.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function getPortalStudents() {
    perf_require_admin();
    try {
        $active = get_active_academic_year();
        $ayId = (int)($active['id'] ?? 0);
        
        $sql = "
            SELECT s.id, s.nis, s.nama, s.kelas, 
                   ps.id as perf_id, ps.kelas as perf_kelas, ps.status as perf_status
            FROM students s 
            LEFT JOIN perf_siswa ps ON s.nis = ps.username
            WHERE s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')
        ";
        $params = [];
        if ($ayId > 0) {
            $sql .= " AND s.academic_year_id = ?";
            $params[] = $ayId;
        }
        $sql .= " ORDER BY s.kelas ASC, s.nama ASC";

        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $students = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Get unique classes for checkboxes
        $classes = array_values(array_filter(array_unique(array_column($students, 'kelas'))));
        sort($classes);

        json_response(200, true, 'Portal Students.', [
            'students' => $students,
            'classes' => $classes,
            'active_year' => ($active['tahun_ajaran'] ?? '-') . ' - ' . (($active['semester'] ?? 0) == 1 ? 'Ganjil' : 'Genap')
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function importPortalStudents() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $ids = $input['ids'] ?? [];
    
    if (empty($ids)) json_response(400, false, 'Tidak ada siswa yang dipilih.');

    try {
        $activeYear = get_active_academic_year();
        $activeYearId = (int)($activeYear['id'] ?? 0);
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $sqlImp = "SELECT id, nis, nama, kelas, tanggal_lahir FROM students WHERE id IN ($placeholders) AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
        $paramsImp = array_values($ids);
        if ($activeYearId > 0) {
            $sqlImp .= " AND academic_year_id = ?";
            $paramsImp[] = $activeYearId;
        }
        $stmt = db()->prepare($sqlImp);
        $stmt->execute($paramsImp);
        $students = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $inserted = 0;
        $updated = 0;
        
        db()->beginTransaction();
        foreach ($students as $s) {
            $nis = trim($s['nis'] ?? '');
            if (empty($nis)) continue;

            $nama = trim($s['nama']);
            $kelas = trim($s['kelas']);
            $rawPw = !empty($s['tanggal_lahir']) ? date('dmY', strtotime($s['tanggal_lahir'])) : $nis;

            // Cek apakah sudah ada di perf_siswa (berdasarkan NIS)
            $check = db()->prepare("SELECT id, perf_user_id, nama_siswa, kelas FROM perf_siswa WHERE username = ?");
            $check->execute([$nis]);
            $existing = $check->fetch(PDO::FETCH_ASSOC);

            if ($existing) {
                $sid = (int)$existing['id'];
                $uid = (int)($existing['perf_user_id'] ?? 0);

                // Update data di perf_siswa
                $stmtUp = db()->prepare("UPDATE perf_siswa SET nama_siswa = ?, kelas = ?, password_plain = ?, status = 1 WHERE id = ?");
                $stmtUp->execute([$nama, $kelas, $rawPw, $sid]);

                // Pastikan akun perf_users ada dan nama sinkron
                if ($uid > 0) {
                    db()->prepare("UPDATE perf_users SET nama_lengkap = ?, status = 1 WHERE id = ?")->execute([$nama, $uid]);
                } else {
                    $stmtCheckU = db()->prepare("SELECT id FROM perf_users WHERE username = ?");
                    $stmtCheckU->execute([$nis]);
                    $foundUser = $stmtCheckU->fetch(PDO::FETCH_ASSOC);
                    if ($foundUser) {
                        $uid = (int)$foundUser['id'];
                        db()->prepare("UPDATE perf_users SET nama_lengkap = ?, status = 1 WHERE id = ?")->execute([$nama, $uid]);
                    } else {
                        $hashedPw = password_hash($rawPw, PASSWORD_DEFAULT);
                        $stmtInsU = db()->prepare("INSERT INTO perf_users (username, password, nama_lengkap, role, status) VALUES (?, ?, ?, 'siswa', 1)");
                        $stmtInsU->execute([$nis, $hashedPw, $nama]);
                        $uid = (int)db()->lastInsertId();
                    }
                    db()->prepare("UPDATE perf_siswa SET perf_user_id = ? WHERE id = ?")->execute([$uid, $sid]);
                }
                $updated++;
            } else {
                // Siswa baru
                $stmtIns = db()->prepare("INSERT INTO perf_siswa (nama_siswa, kelas, username, password_plain, status) VALUES (?, ?, ?, ?, 1)");
                $stmtIns->execute([$nama, $kelas, $nis, $rawPw]);
                $sid = (int)db()->lastInsertId();

                $stmtCheckU = db()->prepare("SELECT id FROM perf_users WHERE username = ?");
                $stmtCheckU->execute([$nis]);
                $foundUser = $stmtCheckU->fetch(PDO::FETCH_ASSOC);
                if ($foundUser) {
                    $uid = (int)$foundUser['id'];
                    db()->prepare("UPDATE perf_users SET nama_lengkap = ?, status = 1 WHERE id = ?")->execute([$nama, $uid]);
                } else {
                    $hashedPw = password_hash($rawPw, PASSWORD_DEFAULT);
                    $stmtInsU = db()->prepare("INSERT INTO perf_users (username, password, nama_lengkap, role, status) VALUES (?, ?, ?, 'siswa', 1)");
                    $stmtInsU->execute([$nis, $hashedPw, $nama]);
                    $uid = (int)db()->lastInsertId();
                }

                db()->prepare("UPDATE perf_siswa SET perf_user_id = ? WHERE id = ?")->execute([$uid, $sid]);
                $inserted++;
            }
        }
        db()->commit();
        
        $msg = "";
        if ($inserted > 0 && $updated > 0) {
            $msg = "$inserted siswa baru ditambahkan, $updated data siswa diperbarui.";
        } elseif ($inserted > 0) {
            $msg = "$inserted siswa berhasil diimport.";
        } elseif ($updated > 0) {
            $msg = "$updated data siswa berhasil diperbarui.";
        } else {
            $msg = "Data siswa yang dipilih sudah mutakhir.";
        }

        json_response(200, true, $msg);
    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

/**
 * Sinkronisasi otomatis SEMUA siswa aktif dari E-Portal tahun ajaran aktif
 */
function syncAllPortalStudents() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    try {
        $active = get_active_academic_year();
        $ayId = (int)($active['id'] ?? 0);
        if ($ayId <= 0) {
            json_response(400, false, 'Tidak ada Tahun Pelajaran aktif yang ditemukan.');
        }

        // Ambil semua siswa aktif di tahun ajaran aktif dari tabel students
        $stmt = db()->prepare("
            SELECT id, nis, nama, kelas, tanggal_lahir, status_siswa 
            FROM students 
            WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
            ORDER BY kelas ASC, nama ASC
        ");
        $stmt->execute([$ayId]);
        $portalStudents = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if (empty($portalStudents)) {
            json_response(400, false, 'Tidak ada data siswa aktif pada tahun ajaran ini.');
        }

        // Ambil data perf_siswa yang ada untuk lookup cepat (indexed by username / nis)
        $stmtExisting = db()->query("SELECT id, username, nama_siswa, kelas, perf_user_id, status FROM perf_siswa");
        $existingPerf = [];
        while ($row = $stmtExisting->fetch(PDO::FETCH_ASSOC)) {
            if (!empty($row['username'])) {
                $existingPerf[$row['username']] = $row;
            }
        }

        // Ambil semua perf_users untuk lookup cepat (indexed by username)
        $stmtPerfUsers = db()->query("SELECT id, username, nama_lengkap FROM perf_users WHERE role = 'siswa'");
        $existingUsers = [];
        while ($row = $stmtPerfUsers->fetch(PDO::FETCH_ASSOC)) {
            if (!empty($row['username'])) {
                $existingUsers[$row['username']] = $row;
            }
        }

        $inserted = 0;
        $updated = 0;
        $activeNisList = [];

        db()->beginTransaction();

        $stmtUpdatePerf = db()->prepare("
            UPDATE perf_siswa 
            SET nama_siswa = ?, kelas = ?, password_plain = ?, status = 1, perf_user_id = ? 
            WHERE id = ?
        ");
        $stmtInsertPerf = db()->prepare("
            INSERT INTO perf_siswa (nama_siswa, kelas, username, password_plain, status) 
            VALUES (?, ?, ?, ?, 1)
        ");
        $stmtUpdateUser = db()->prepare("
            UPDATE perf_users 
            SET nama_lengkap = ?, status = 1 
            WHERE id = ?
        ");
        $stmtInsertUser = db()->prepare("
            INSERT INTO perf_users (username, password, nama_lengkap, role, status) 
            VALUES (?, ?, ?, 'siswa', 1)
        ");
        $stmtLinkUser = db()->prepare("UPDATE perf_siswa SET perf_user_id = ? WHERE id = ?");

        foreach ($portalStudents as $s) {
            $nis = trim($s['nis'] ?? '');
            if (empty($nis)) continue;
            $activeNisList[$nis] = true;

            $nama = trim($s['nama']);
            $kelas = trim($s['kelas']);
            $rawPw = !empty($s['tanggal_lahir']) ? date('dmY', strtotime($s['tanggal_lahir'])) : $nis;

            if (isset($existingPerf[$nis])) {
                // Siswa sudah ada di perf_siswa
                $perf = $existingPerf[$nis];
                $perfId = (int)$perf['id'];
                $userId = !empty($perf['perf_user_id']) ? (int)$perf['perf_user_id'] : (isset($existingUsers[$nis]) ? (int)$existingUsers[$nis]['id'] : 0);

                if ($userId <= 0) {
                    $hashedPw = password_hash($rawPw, PASSWORD_DEFAULT);
                    $stmtInsertUser->execute([$nis, $hashedPw, $nama]);
                    $userId = (int)db()->lastInsertId();
                    $existingUsers[$nis] = ['id' => $userId, 'username' => $nis, 'nama_lengkap' => $nama];
                } else {
                    $stmtUpdateUser->execute([$nama, $userId]);
                }

                $needUpdate = ($perf['nama_siswa'] !== $nama || $perf['kelas'] !== $kelas || (int)$perf['status'] !== 1 || (int)$perf['perf_user_id'] !== $userId);

                if ($needUpdate) {
                    $stmtUpdatePerf->execute([$nama, $kelas, $rawPw, $userId, $perfId]);
                    $updated++;
                }
            } else {
                // Siswa baru
                $stmtInsertPerf->execute([$nama, $kelas, $nis, $rawPw]);
                $perfId = (int)db()->lastInsertId();

                $userId = isset($existingUsers[$nis]) ? (int)$existingUsers[$nis]['id'] : 0;
                if ($userId <= 0) {
                    $hashedPw = password_hash($rawPw, PASSWORD_DEFAULT);
                    $stmtInsertUser->execute([$nis, $hashedPw, $nama]);
                    $userId = (int)db()->lastInsertId();
                    $existingUsers[$nis] = ['id' => $userId, 'username' => $nis, 'nama_lengkap' => $nama];
                } else {
                    $stmtUpdateUser->execute([$nama, $userId]);
                }

                $stmtLinkUser->execute([$userId, $perfId]);
                $inserted++;
            }
        }

        // Deaktivasi siswa di perf_siswa yang sudah tidak aktif di portal (misal alumni)
        $deactivated = 0;
        foreach ($existingPerf as $nis => $perf) {
            if (!isset($activeNisList[$nis]) && (int)$perf['status'] === 1) {
                db()->prepare("UPDATE perf_siswa SET status = 0 WHERE id = ?")->execute([$perf['id']]);
                if (!empty($perf['perf_user_id'])) {
                    db()->prepare("UPDATE perf_users SET status = 0 WHERE id = ?")->execute([$perf['perf_user_id']]);
                }
                $deactivated++;
            }
        }

        db()->commit();

        $msg = "Sinkronisasi berhasil! ";
        $parts = [];
        if ($inserted > 0) $parts[] = "$inserted siswa baru ditambahkan";
        if ($updated > 0) $parts[] = "$updated data siswa diperbarui (kelas/nama)";
        if ($deactivated > 0) $parts[] = "$deactivated siswa non-aktif disesuaikan";
        if (empty($parts)) $parts[] = "Semua data siswa sudah mutakhir";
        $msg .= implode(', ', $parts) . '.';

        json_response(200, true, $msg, [
            'inserted' => $inserted,
            'updated' => $updated,
            'deactivated' => $deactivated,
            'total_aktif' => count($portalStudents)
        ]);
    } catch (Exception $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Gagal melakukan sinkronisasi: ' . $e->getMessage());
    }
}

function getGuruMapping() {
    perf_require_admin();
    $id = isset($_GET['id']) ? (int)$_GET['id'] : 0;
    if (!$id) json_response(400, false, 'ID Siswa tidak valid.');

    try {
        // Ambil semua PTK selain TU
        $stmt = db()->query("SELECT id, niy, nama, jenis_ptk FROM perf_ptk WHERE jenis_ptk != 'tu' AND status = 1 ORDER BY jenis_ptk, nama ASC");
        $gurus = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Ambil mapping yang sudah ada
        $stmtMap = db()->prepare("SELECT perf_ptk_id FROM perf_siswa_guru WHERE perf_siswa_id = ?");
        $stmtMap->execute([$id]);
        $mappedIds = $stmtMap->fetchAll(PDO::FETCH_COLUMN);

        json_response(200, true, 'Data Mapping Guru', [
            'gurus' => $gurus,
            'mapped_ids' => $mappedIds
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function saveGuruMapping() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);
    $guru_ids = $input['guru_ids'] ?? [];

    if (!$id) json_response(400, false, 'ID Siswa tidak valid.');

    try {
        db()->beginTransaction();
        
        // Hapus mapping lama
        $stmtDel = db()->prepare("DELETE FROM perf_siswa_guru WHERE perf_siswa_id = ?");
        $stmtDel->execute([$id]);

        // Insert mapping baru
        if (!empty($guru_ids)) {
            $stmtIns = db()->prepare("INSERT INTO perf_siswa_guru (perf_siswa_id, perf_ptk_id) VALUES (?, ?)");
            foreach ($guru_ids as $ptk_id) {
                $stmtIns->execute([$id, (int)$ptk_id]);
            }
        }

        db()->commit();
        json_response(200, true, 'Mapping guru berhasil disimpan.');
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function listKelas() {
    perf_require_admin();
    try {
        $active = get_active_academic_year();
        $ayId = (int)($active['id'] ?? 0);
        if ($ayId > 0) {
            $stmt = db()->prepare("SELECT DISTINCT kelas FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas != '' ORDER BY kelas ASC");
            $stmt->execute([$ayId]);
        } else {
            $stmt = db()->query("SELECT DISTINCT kelas FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas != '' ORDER BY kelas ASC");
        }
        json_response(200, true, 'Data Kelas.', $stmt->fetchAll(PDO::FETCH_COLUMN));
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function listPtkTarget() {
    perf_require_admin();
    try {
        $stmt = db()->query("SELECT DISTINCT jenis_ptk FROM perf_ptk WHERE status = 1 AND jenis_ptk != '' ORDER BY jenis_ptk ASC");
        json_response(200, true, 'Data Tupoksi PTK.', $stmt->fetchAll(PDO::FETCH_ASSOC));
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function listPtkByTupoksi() {
    perf_require_admin();
    $tupoksi = $_GET['tupoksi'] ?? '';
    $kelas = $_GET['kelas'] ?? '';
    $periode_id = (int)($_GET['periode_id'] ?? 0);
    
    if (!$tupoksi) json_response(400, false, 'Tupoksi tidak valid.');
    
    try {
        $stmt = db()->prepare("SELECT id, nama, jenis_ptk FROM perf_ptk WHERE jenis_ptk = ? AND status = 1 ORDER BY nama ASC");
        $stmt->execute([$tupoksi]);
        $ptks = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $assignedIds = [];
        if ($kelas && $periode_id) {
            $stmtA = db()->prepare("
                SELECT DISTINCT p.perf_ptk_id 
                FROM perf_siswa_guru p
                JOIN perf_siswa s ON p.perf_siswa_id = s.id
                WHERE s.kelas = ? AND p.periode_id = ?
            ");
            $stmtA->execute([$kelas, $periode_id]);
            $assignedIds = $stmtA->fetchAll(PDO::FETCH_COLUMN);
        }
        
        json_response(200, true, 'Data PTK.', [
            'ptks' => $ptks,
            'assigned_ids' => $assignedIds
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function listSiswaByKelas() {
    perf_require_admin();
    $kelas = $_GET['kelas'] ?? '';
    $periode_id = (int)($_GET['periode_id'] ?? 0);
    
    if (!$kelas) json_response(400, false, 'Kelas tidak valid.');
    
    try {
        $active = get_active_academic_year();
        $ayId = (int)($active['id'] ?? 0);
        // Ambil semua siswa di kelas tersebut DARI PORTAL
        if ($ayId > 0) {
            $stmt = db()->prepare("SELECT id, nis, nama as nama_siswa FROM students WHERE kelas = ? AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama ASC");
            $stmt->execute([$kelas, $ayId]);
        } else {
            $stmt = db()->prepare("SELECT id, nis, nama as nama_siswa FROM students WHERE kelas = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY nama ASC");
            $stmt->execute([$kelas]);
        }
        $siswaList = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $assignments = [];
        if ($periode_id) {
            $stmtA = db()->prepare("
                SELECT s.username as nis, p.perf_ptk_id 
                FROM perf_siswa_guru p
                JOIN perf_siswa s ON p.perf_siswa_id = s.id
                WHERE s.kelas = ? AND p.periode_id = ?
            ");
            $stmtA->execute([$kelas, $periode_id]);
            $rows = $stmtA->fetchAll(PDO::FETCH_ASSOC);
            
            $nisMap = [];
            foreach ($rows as $r) {
                $nis = $r['nis'];
                if (!isset($nisMap[$nis])) $nisMap[$nis] = [];
                $nisMap[$nis][] = $r['perf_ptk_id'];
            }
            
            foreach ($siswaList as $s) {
                if (isset($nisMap[$s['nis']])) {
                    $assignments[$s['id']] = $nisMap[$s['nis']];
                }
            }
        }
        
        json_response(200, true, 'Data Siswa by Kelas.', [
            'siswa' => $siswaList,
            'assignments' => $assignments
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function savePenugasan() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    
    $periode_id = (int)($input['periode_id'] ?? 0);
    $tupoksi = $input['tupoksi'] ?? '';
    $ptk_ids = $input['ptk_ids'] ?? []; // Array ID PTK yang dicentang
    $kelas = $input['kelas'] ?? '';
    $siswa_ids = $input['siswa_ids'] ?? []; // Array ID siswa yang dicentang
    
    if (!$periode_id || !$tupoksi || !$kelas || empty($siswa_ids)) {
        json_response(400, false, 'Data tidak lengkap. Pastikan Kelas, Tupoksi, dan minimal 1 Siswa terpilih.');
    }
    perf_require_periode_not_finished(db(), $periode_id);
    
    try {
        db()->beginTransaction();
        
        // --- AUTO IMPORT SISWA ---
        $portalSiswaIds = $siswa_ids;
        $perfSiswaIds = [];
        
        if (!empty($portalSiswaIds)) {
            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);
            $placeholdersPortal = implode(',', array_fill(0, count($portalSiswaIds), '?'));
            $sqlPortal = "SELECT id, nis, nama, kelas, tanggal_lahir FROM students WHERE id IN ($placeholdersPortal) AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
            $paramsPortal = array_values($portalSiswaIds);
            if ($activeYearId > 0) {
                $sqlPortal .= " AND academic_year_id = ?";
                $paramsPortal[] = $activeYearId;
            }
            $stmtPortal = db()->prepare($sqlPortal);
            $stmtPortal->execute($paramsPortal);
            $students = $stmtPortal->fetchAll(PDO::FETCH_ASSOC);
            
            foreach ($students as $s) {
                // Check if already exists in perf_siswa
                $check = db()->prepare("SELECT id FROM perf_siswa WHERE username = ?");
                $check->execute([$s['nis']]);
                $existing = $check->fetch(PDO::FETCH_ASSOC);
                
                if ($existing) {
                    $perfSiswaIds[] = $existing['id'];
                    // Update data agar kelas dan nama selalu sinkron dengan data portal
                    db()->prepare("UPDATE perf_siswa SET nama_siswa = ?, kelas = ?, status = 1 WHERE id = ?")
                        ->execute([$s['nama'], $s['kelas'], $existing['id']]);
                } else {
                    $rawPw = !empty($s['tanggal_lahir']) ? date('dmY', strtotime($s['tanggal_lahir'])) : $s['nis'];
                    $stmtInsS = db()->prepare("INSERT INTO perf_siswa (nama_siswa, kelas, username, password_plain) VALUES (?, ?, ?, ?)");
                    $stmtInsS->execute([$s['nama'], $s['kelas'], $s['nis'], $rawPw]);
                    $sid = db()->lastInsertId();

                    $hashedPw = password_hash($rawPw, PASSWORD_DEFAULT);
                    $stmtUser = db()->prepare("INSERT INTO perf_users (username, password, nama_lengkap, role) VALUES (?, ?, ?, 'siswa')");
                    $stmtUser->execute([$s['nis'], $hashedPw, $s['nama']]);
                    $uid = db()->lastInsertId();

                    db()->prepare("UPDATE perf_siswa SET perf_user_id = ? WHERE id = ?")->execute([$uid, $sid]);
                    
                    $perfSiswaIds[] = $sid;
                }
            }
        }
        // --- END AUTO IMPORT ---

        // Ambil semua PTK aktif yang memiliki tupoksi ini
        $stmtPtk = db()->prepare("SELECT id FROM perf_ptk WHERE jenis_ptk = ? AND status = 1");
        $stmtPtk->execute([$tupoksi]);
        $validPtkIds = $stmtPtk->fetchAll(PDO::FETCH_COLUMN);
        
        if (!empty($validPtkIds) && !empty($perfSiswaIds)) {
            $placeholdersPtk = implode(',', array_fill(0, count($validPtkIds), '?'));
            $placeholdersSiswa = implode(',', array_fill(0, count($perfSiswaIds), '?'));
            
            // Hapus penugasan siswa yang dicentang untuk SEMUA PTK di tupoksi ini
            $delParams = array_merge([$periode_id], $validPtkIds, $perfSiswaIds);
            $stmtDel = db()->prepare("DELETE FROM perf_siswa_guru WHERE periode_id = ? AND perf_ptk_id IN ($placeholdersPtk) AND perf_siswa_id IN ($placeholdersSiswa)");
            $stmtDel->execute($delParams);
        }
        
        // Insert penugasan baru hanya untuk PTK yang dicentang
        if (!empty($ptk_ids) && !empty($perfSiswaIds)) {
            $stmtIns = db()->prepare("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES (?, ?, ?)");
            foreach ($perfSiswaIds as $sid) {
                foreach ($ptk_ids as $pid) {
                    if (in_array($pid, $validPtkIds)) {
                        $stmtIns->execute([$periode_id, (int)$sid, (int)$pid]);
                    }
                }
            }
        }
        
        db()->commit();
        json_response(200, true, 'Penugasan berhasil disimpan.');
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function copyPenugasan() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    
    $periode_id = (int)($input['periode_id'] ?? 0);
    $source_id = (int)($input['source_siswa_id'] ?? 0);
    $target_ids = $input['target_siswa_ids'] ?? [];
    
    if (!$periode_id || !$source_id || empty($target_ids)) {
        json_response(400, false, 'Data tidak lengkap. Pilih minimal 1 siswa target.');
    }
    perf_require_periode_not_finished(db(), $periode_id);
    
    try {
        db()->beginTransaction();
        
        // --- AUTO IMPORT SISWA ---
        $portalSiswaIds = $target_ids;
        $perfSiswaIds = [];
        
        if (!empty($portalSiswaIds)) {
            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);
            $placeholdersPortal = implode(',', array_fill(0, count($portalSiswaIds), '?'));
            $sqlPortal = "SELECT id, nis, nama, kelas, tanggal_lahir FROM students WHERE id IN ($placeholdersPortal) AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
            $paramsPortal = array_values($portalSiswaIds);
            if ($activeYearId > 0) {
                $sqlPortal .= " AND academic_year_id = ?";
                $paramsPortal[] = $activeYearId;
            }
            $stmtPortal = db()->prepare($sqlPortal);
            $stmtPortal->execute($paramsPortal);
            $students = $stmtPortal->fetchAll(PDO::FETCH_ASSOC);
            
            foreach ($students as $s) {
                $check = db()->prepare("SELECT id FROM perf_siswa WHERE username = ?");
                $check->execute([$s['nis']]);
                $existing = $check->fetch(PDO::FETCH_ASSOC);
                
                if ($existing) {
                    $perfSiswaIds[] = $existing['id'];
                    // Update data agar kelas dan nama selalu sinkron dengan data portal
                    db()->prepare("UPDATE perf_siswa SET nama_siswa = ?, kelas = ?, status = 1 WHERE id = ?")
                        ->execute([$s['nama'], $s['kelas'], $existing['id']]);
                } else {
                    $rawPw = !empty($s['tanggal_lahir']) ? date('dmY', strtotime($s['tanggal_lahir'])) : $s['nis'];
                    $stmtInsS = db()->prepare("INSERT INTO perf_siswa (nama_siswa, kelas, username, password_plain) VALUES (?, ?, ?, ?)");
                    $stmtInsS->execute([$s['nama'], $s['kelas'], $s['nis'], $rawPw]);
                    $sid = db()->lastInsertId();

                    $hashedPw = password_hash($rawPw, PASSWORD_DEFAULT);
                    $stmtUser = db()->prepare("INSERT INTO perf_users (username, password, nama_lengkap, role) VALUES (?, ?, ?, 'siswa')");
                    $stmtUser->execute([$s['nis'], $hashedPw, $s['nama']]);
                    $uid = db()->lastInsertId();

                    db()->prepare("UPDATE perf_siswa SET perf_user_id = ? WHERE id = ?")->execute([$uid, $sid]);
                    
                    $perfSiswaIds[] = $sid;
                }
            }
        }
        // --- END AUTO IMPORT ---

        // Ambil penugasan dari source siswa
        $stmtSource = db()->prepare("SELECT perf_ptk_id FROM perf_siswa_guru WHERE periode_id = ? AND perf_siswa_id = ?");
        $stmtSource->execute([$periode_id, $source_id]);
        $ptkIds = $stmtSource->fetchAll(PDO::FETCH_COLUMN);
        
        // Hapus penugasan target siswa untuk periode ini (overwrite)
        if (!empty($perfSiswaIds)) {
            $placeholders = implode(',', array_fill(0, count($perfSiswaIds), '?'));
            $delParams = array_merge([$periode_id], $perfSiswaIds);
            $stmtDel = db()->prepare("DELETE FROM perf_siswa_guru WHERE periode_id = ? AND perf_siswa_id IN ($placeholders)");
            $stmtDel->execute($delParams);
        }
        
        // Insert penugasan baru dari source
        if (!empty($ptkIds) && !empty($perfSiswaIds)) {
            $stmtIns = db()->prepare("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES (?, ?, ?)");
            foreach ($perfSiswaIds as $tid) {
                foreach ($ptkIds as $pid) {
                    $stmtIns->execute([$periode_id, (int)$tid, (int)$pid]);
                }
            }
        }
        
        db()->commit();
        json_response(200, true, 'Penugasan berhasil disalin ke ' . count($perfSiswaIds) . ' siswa.');
    } catch (PDOException $e) {
        db()->rollBack();
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

/**
 * Sinkronisasi Penugasan Siswa Otomatis Berdasarkan Jadwal Mengajar Portal (E-Schedule)
 */
function syncFromJadwal() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    
    $input = get_input();
    $periode_id = (int)($input['periode_id'] ?? 0);
    $kelasTarget = trim($input['kelas'] ?? 'all');
    
    $db = db();
    
    if (!$periode_id) {
        $stmtP = $db->query("SELECT id FROM perf_periode WHERE status = 'aktif' LIMIT 1");
        $aktif = $stmtP->fetch();
        if ($aktif) {
            $periode_id = (int)$aktif['id'];
        } else {
            json_response(400, false, 'Periode ID wajib dipilih.');
        }
    }
    perf_require_periode_not_finished($db, $periode_id);
    
    try {
        $db->beginTransaction();

        // 1. Sinkronkan PTK dari Data Guru portal & guru yang ada pada sch_jadwal
        perfSyncPtkFromPortalMaster($db, true);

        // Ambil Tahun Pelajaran aktif agar tidak mencampur kelas siswa tahun ajaran sebelumnya
        $activeAy = function_exists('get_active_academic_year') ? get_active_academic_year() : null;
        $ayId = (int)($activeAy['id'] ?? 0);
        
        // 2. Query jadwal pelajaran portal (match NIY, singkatan, users bridge, dan nama guru ternormalisasi)
        $sqlJadwal = "
            SELECT DISTINCT 
                sk.nama_kelas,
                sg.kode_guru,
                sg.singkatan,
                sg.nama_guru
            FROM sch_jadwal sj
            JOIN sch_distribusi sd ON sj.distribusi_id = sd.id
            JOIN sch_kelas sk ON sj.kelas_id = sk.id
            JOIN sch_guru sg ON sd.guru_id = sg.id
            WHERE sk.nama_kelas != ''
        ";
        $paramsJadwal = [];
        if ($kelasTarget !== 'all' && $kelasTarget !== '') {
            $sqlJadwal .= " AND LOWER(TRIM(sk.nama_kelas)) = LOWER(TRIM(?))";
            $paramsJadwal[] = $kelasTarget;
        }
        $sqlJadwal .= " ORDER BY sk.nama_kelas ASC, sg.nama_guru ASC";
        
        $stmtJ = $db->prepare($sqlJadwal);
        $stmtJ->execute($paramsJadwal);
        $jadwalRows = $stmtJ->fetchAll(PDO::FETCH_ASSOC);

        $lookups = perfBuildPtkResolverLookups($db);
        $classTeachers = [];
        foreach ($jadwalRows as $jr) {
            $resolvedPtkId = perfResolveJadwalPtkId($jr, $lookups);
            if (!$resolvedPtkId) continue;
            $c = trim($jr['nama_kelas']);
            if (!isset($classTeachers[$c])) $classTeachers[$c] = [];
            $classTeachers[$c][$resolvedPtkId] = true;
        }

        if (empty($classTeachers)) {
            $db->rollBack();
            json_response(400, false, 'Tidak ditemukan data jadwal pelajaran yang cocok dengan PTK aktif untuk kelas yang dipilih.');
        }
        
        $totalSiswaSynced = 0;
        $totalClassesSynced = 0;
        $totalPairsInserted = 0;
        
        foreach ($classTeachers as $kelasName => $ptkIdMap) {
            $ptkIds = array_keys($ptkIdMap);
            if (empty($ptkIds)) continue;
            
            // Ambil semua siswa aktif di kelas ini dari tabel portal 'students' pada tahun pelajaran aktif
            if ($ayId > 0) {
                $stmtStudents = $db->prepare("
                    SELECT id, nis, nama, kelas, tanggal_lahir 
                    FROM students 
                    WHERE LOWER(TRIM(kelas)) = LOWER(TRIM(?)) AND academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
                    ORDER BY nama ASC
                ");
                $stmtStudents->execute([$kelasName, $ayId]);
            } else {
                $stmtStudents = $db->prepare("
                    SELECT id, nis, nama, kelas, tanggal_lahir 
                    FROM students 
                    WHERE LOWER(TRIM(kelas)) = LOWER(TRIM(?)) AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
                    ORDER BY nama ASC
                ");
                $stmtStudents->execute([$kelasName]);
            }
            $portalStudents = $stmtStudents->fetchAll(PDO::FETCH_ASSOC);
            
            if (empty($portalStudents)) continue;
            
            $perfSiswaIds = [];
            
            foreach ($portalStudents as $s) {
                $stmtChkS = $db->prepare("SELECT id, perf_user_id FROM perf_siswa WHERE username = ?");
                $stmtChkS->execute([$s['nis']]);
                $existing = $stmtChkS->fetch(PDO::FETCH_ASSOC);
                
                if ($existing) {
                    $sid = $existing['id'];
                    $db->prepare("UPDATE perf_siswa SET kelas = ?, nama_siswa = ? WHERE id = ?")->execute([$s['kelas'], $s['nama'], $sid]);
                    $perfSiswaIds[] = $sid;
                } else {
                    $rawPw = !empty($s['tanggal_lahir']) ? date('dmY', strtotime($s['tanggal_lahir'])) : $s['nis'];
                    $stmtInsS = $db->prepare("INSERT INTO perf_siswa (nama_siswa, kelas, username, password_plain, status) VALUES (?, ?, ?, ?, 1)");
                    $stmtInsS->execute([$s['nama'], $s['kelas'], $s['nis'], $rawPw]);
                    $sid = $db->lastInsertId();
                    
                    $hashPw = password_hash($rawPw, PASSWORD_DEFAULT);
                    $stmtInsU = $db->prepare("INSERT INTO perf_users (username, password, nama_lengkap, role, status) VALUES (?, ?, ?, 'siswa', 1)");
                    $stmtInsU->execute([$s['nis'], $hashPw, $s['nama']]);
                    $uid = $db->lastInsertId();
                    
                    $db->prepare("UPDATE perf_siswa SET perf_user_id = ? WHERE id = ?")->execute([$uid, $sid]);
                    $perfSiswaIds[] = $sid;
                }
            }
            
            if (empty($perfSiswaIds)) continue;
            
            // Hapus penugasan lama untuk siswa di kelas ini pada periode ini
            $placeholdersS = implode(',', array_fill(0, count($perfSiswaIds), '?'));
            $stmtDel = $db->prepare("DELETE FROM perf_siswa_guru WHERE periode_id = ? AND perf_siswa_id IN ($placeholdersS)");
            $stmtDel->execute(array_merge([$periode_id], $perfSiswaIds));
            
            // Masukkan penugasan secara batch (500 per query)
            $batch = [];
            foreach ($perfSiswaIds as $sid) {
                foreach ($ptkIds as $pid) {
                    $batch[] = "($periode_id, $sid, $pid)";
                    $totalPairsInserted++;
                    if (count($batch) >= 500) {
                        $db->exec("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES " . implode(',', $batch));
                        $batch = [];
                    }
                }
            }
            if (!empty($batch)) {
                $db->exec("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES " . implode(',', $batch));
            }
            
            $totalSiswaSynced += count($perfSiswaIds);
            $totalClassesSynced++;
        }
        
        $db->commit();
        
        json_response(200, true, "Sinkronisasi berhasil! Sebanyak {$totalSiswaSynced} siswa dari {$totalClassesSynced} kelas telah dipetakan ke guru pengajar jadwal portal (total {$totalPairsInserted} penugasan).", [
            'total_classes' => $totalClassesSynced,
            'total_students' => $totalSiswaSynced,
            'total_pairs' => $totalPairsInserted
        ]);
        
    } catch (Exception $e) {
        $db->rollBack();
        json_response(500, false, 'Gagal melakukan sinkronisasi: ' . $e->getMessage());
    }
}