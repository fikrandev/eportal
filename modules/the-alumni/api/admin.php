<?php
/**
 * The Alumni — Admin API
 * - Dashboard KPI & Charts
 * - Data Alumni CRUD + Photo Upload
 * - Salin Data Kelulusan dari Portal Admin / E-Graduation (username=NIS, password=DDMMYYYY)
 * - Rekapitulasi & Download/Cetak Data Alumni
 */

require_once __DIR__ . '/schema_helper.php';

$pdo = db();
alumni_ensure_schema($pdo);
$user = alumni_auth_admin();
$rbac = $user['rbac'] ?? null;

$action = $_GET['action'] ?? 'dashboard';

function alumni_req_view($rbac, $menuKey): void
{
    if ($rbac) module_rbac_require_view($rbac, $menuKey);
}

function alumni_req_edit($rbac, $menuKey): void
{
    if ($rbac) module_rbac_require_edit($rbac, $menuKey);
}

switch ($action) {
    // ==================== DASHBOARD ====================
    case 'dashboard':
        alumni_req_view($rbac, 'dashboard');
        $total = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles")->fetchColumn();
        $fromPortal = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE source_type = 'portal_admin'")->fetchColumn();
        $fromReg = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE source_type = 'register'")->fetchColumn();
        $completed = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE profile_completed = 1")->fetchColumn();
        $bekerja = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan = 'Bekerja'")->fetchColumn();
        $wirausaha = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan = 'Wirausaha'")->fetchColumn();
        $studi = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan = 'Melanjutkan Studi'")->fetchColumn();
        $irt = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan = 'Ibu Rumah Tangga'")->fetchColumn();
        $tidakBekerja = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan = 'Tidak Bekerja'")->fetchColumn();
        $lainnya = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan = 'Lainnya'")->fetchColumn();
        $belumDiisi = (int)$pdo->query("SELECT COUNT(*) FROM alumni_profiles WHERE status_pekerjaan IS NULL OR TRIM(status_pekerjaan) = ''")->fetchColumn();

        $byYear = $pdo->query("
            SELECT tahun_lulus, COUNT(*) AS total,
                   SUM(status_pekerjaan = 'Bekerja') AS bekerja,
                   SUM(status_pekerjaan = 'Wirausaha') AS wirausaha,
                   SUM(status_pekerjaan = 'Melanjutkan Studi') AS studi,
                   SUM(status_pekerjaan = 'Ibu Rumah Tangga') AS irt,
                   SUM(status_pekerjaan = 'Tidak Bekerja') AS tidak_bekerja,
                   SUM(status_pekerjaan IS NULL OR TRIM(status_pekerjaan) = '' OR status_pekerjaan NOT IN ('Bekerja','Wirausaha','Melanjutkan Studi','Ibu Rumah Tangga','Tidak Bekerja')) AS lainnya
            FROM alumni_profiles
            GROUP BY tahun_lulus
            ORDER BY tahun_lulus DESC
            LIMIT 12
        ")->fetchAll(PDO::FETCH_ASSOC);

        $byJenjang = $pdo->query("
            SELECT COALESCE(NULLIF(TRIM(pendidikan_jenjang), ''), 'Belum Diisi') AS label, COUNT(*) AS total
            FROM alumni_profiles
            GROUP BY label
            ORDER BY total DESC
        ")->fetchAll(PDO::FETCH_ASSOC);

        $rawStatusRows = $pdo->query("
            SELECT COALESCE(NULLIF(TRIM(status_pekerjaan), ''), 'Belum Diisi') AS label, COUNT(*) AS total
            FROM alumni_profiles
            GROUP BY label
        ")->fetchAll(PDO::FETCH_ASSOC);
        $statusCounts = [];
        foreach ($rawStatusRows as $sr) {
            $statusCounts[(string)$sr['label']] = (int)$sr['total'];
        }
        $byStatus = [];
        foreach (ALUMNI_STATUS_LIST as $stLabel) {
            $byStatus[] = ['label' => $stLabel, 'total' => $statusCounts[$stLabel] ?? 0];
            unset($statusCounts[$stLabel]);
        }
        foreach ($statusCounts as $extraLabel => $extraCnt) {
            if ($extraLabel === 'Belum Diisi') continue;
            $byStatus[] = ['label' => $extraLabel, 'total' => $extraCnt];
        }
        $byStatus[] = ['label' => 'Belum Diisi', 'total' => $statusCounts['Belum Diisi'] ?? 0];

        $recent = $pdo->query("SELECT * FROM alumni_profiles ORDER BY updated_at DESC, id DESC LIMIT 8")->fetchAll(PDO::FETCH_ASSOC);
        $recent = array_map('alumni_public_row', $recent);

        json_response(200, true, 'OK', [
            'stats' => [
                'total' => $total,
                'from_portal' => $fromPortal,
                'from_register' => $fromReg,
                'completed' => $completed,
                'pending_profile' => max(0, $total - $completed),
                'bekerja' => $bekerja,
                'wirausaha' => $wirausaha,
                'studi' => $studi,
                'irt' => $irt,
                'tidak_bekerja' => $tidakBekerja,
                'lainnya' => $lainnya,
                'belum_diisi' => $belumDiisi,
            ],
            'by_year' => $byYear,
            'by_jenjang' => $byJenjang,
            'by_status' => $byStatus,
            'recent' => $recent,
            'year_options' => alumni_year_options(),
        ]);
        break;

    // ==================== LIST & FILTER DATA ALUMNI ====================
    case 'list':
        alumni_req_view($rbac, 'alumni');
        $tahun = (int)($_GET['tahun_lulus'] ?? 0);
        $status = trim((string)($_GET['status_pekerjaan'] ?? ''));
        $jenjang = trim((string)($_GET['pendidikan_jenjang'] ?? ''));
        $source = trim((string)($_GET['source_type'] ?? ''));
        $q = trim((string)($_GET['q'] ?? ''));

        $w = ['1 = 1'];
        $p = [];
        if ($tahun > 0) {
            $w[] = 'tahun_lulus = ?';
            $p[] = $tahun;
        }
        if ($status !== '') {
            if ($status === '__EMPTY__') {
                $w[] = "(status_pekerjaan IS NULL OR status_pekerjaan = '')";
            } else {
                $w[] = 'status_pekerjaan = ?';
                $p[] = $status;
            }
        }
        if ($jenjang !== '') {
            $w[] = 'pendidikan_jenjang = ?';
            $p[] = $jenjang;
        }
        if (in_array($source, ['portal_admin', 'register'], true)) {
            $w[] = 'source_type = ?';
            $p[] = $source;
        }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $w[] = '(nama_lengkap LIKE ? OR nis LIKE ? OR username LIKE ? OR no_wa LIKE ? OR email LIKE ? OR domisili LIKE ? OR kerja_perusahaan LIKE ? OR usaha_nama LIKE ? OR pendidikan_institusi LIKE ?)';
            array_push($p, $like, $like, $like, $like, $like, $like, $like, $like, $like);
        }

        $st = $pdo->prepare("
            SELECT * FROM alumni_profiles
            WHERE " . implode(' AND ', $w) . "
            ORDER BY tahun_lulus DESC, nama_lengkap ASC
        ");
        $st->execute($p);
        $items = array_map('alumni_public_row', $st->fetchAll(PDO::FETCH_ASSOC));

        $years = $pdo->query("SELECT DISTINCT tahun_lulus FROM alumni_profiles ORDER BY tahun_lulus DESC")->fetchAll(PDO::FETCH_COLUMN);

        json_response(200, true, 'OK', [
            'items' => $items,
            'years' => array_map('intval', $years),
            'year_options' => alumni_year_options(),
        ]);
        break;

    // ==================== CREATE / UPDATE ALUMNI ====================
    case 'save':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = !empty($_POST) ? $_POST : get_input();
        $id = (int)($in['id'] ?? 0);
        $data = alumni_sanitize_payload(is_array($in) ? $in : []);

        if ($data['nama_lengkap'] === '') {
            json_response(400, false, 'Nama lengkap wajib diisi.');
        }

        $photoFile = $_FILES['foto'] ?? ($_FILES['photo'] ?? null);
        $upload = alumni_handle_photo_upload($photoFile);
        if (!empty($upload['error'])) {
            json_response(400, false, $upload['error']);
        }

        $dobPass = alumni_dob_to_password($data['tanggal_lahir']);

        if ($id > 0) {
            $stOld = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
            $stOld->execute([$id]);
            $old = $stOld->fetch(PDO::FETCH_ASSOC);
            if (!$old) json_response(404, false, 'Data alumni tidak ditemukan.');

            $fotoPath = $old['foto_path'];
            if (!empty($upload['uploaded'])) {
                if (!empty($old['foto_path']) && strpos($old['foto_path'], 'uploads/alumni/') === 0) {
                    safe_unlink_in_dir($old['foto_path'], 'uploads');
                }
                $fotoPath = $upload['path'];
            }

            $newUsername = $old['username'];
            if ($data['nis'] !== '' && $data['nis'] !== (string)$old['nis']) {
                $chkU = $pdo->prepare("SELECT id FROM alumni_profiles WHERE username = ? AND id != ? LIMIT 1");
                $chkU->execute([$data['nis'], $id]);
                if (!$chkU->fetchColumn()) {
                    $newUsername = $data['nis'];
                }
            }

            $newPassPlain = $dobPass !== '' ? $dobPass : ($old['password_plain'] ?: $newUsername);

            $upd = $pdo->prepare("
                UPDATE alumni_profiles SET
                    tahun_lulus = ?, nis = ?, username = ?, password_plain = ?,
                    nama_lengkap = ?, jenis_kelamin = ?, tempat_lahir = ?, tanggal_lahir = ?, kelas_terakhir = ?,
                    no_wa = ?, email = ?, domisili = ?, linkedin_url = ?, tiktok_handle = ?, instagram_handle = ?,
                    pendidikan_jenjang = ?, pendidikan_institusi = ?, pendidikan_tahun_lulus = ?,
                    status_pekerjaan = ?, kerja_perusahaan = ?, kerja_industri = ?, kerja_jabatan = ?, kerja_lokasi = ?, kerja_tahun_mulai = ?,
                    usaha_nama = ?, usaha_bidang = ?, usaha_skala = ?,
                    studi_jenjang = ?, studi_kampus = ?, studi_jurusan = ?, studi_tahun_masuk = ?, studi_lokasi = ?,
                    foto_path = ?, profile_completed = 1
                WHERE id = ?
            ");
            $upd->execute([
                $data['tahun_lulus'],
                $data['nis'] !== '' ? $data['nis'] : null,
                $newUsername,
                $newPassPlain,
                $data['nama_lengkap'],
                $data['jenis_kelamin'],
                $data['tempat_lahir'] !== '' ? $data['tempat_lahir'] : null,
                $data['tanggal_lahir'],
                $data['kelas_terakhir'] !== '' ? $data['kelas_terakhir'] : null,
                $data['no_wa'] !== '' ? $data['no_wa'] : null,
                $data['email'] !== '' ? $data['email'] : null,
                $data['domisili'] !== '' ? $data['domisili'] : null,
                $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
                $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
                $data['instagram_handle'] !== '' ? $data['instagram_handle'] : null,
                $data['pendidikan_jenjang'] !== '' ? $data['pendidikan_jenjang'] : null,
                $data['pendidikan_institusi'] !== '' ? $data['pendidikan_institusi'] : null,
                $data['pendidikan_tahun_lulus'] !== '' ? $data['pendidikan_tahun_lulus'] : null,
                $data['status_pekerjaan'] !== '' ? $data['status_pekerjaan'] : null,
                $data['kerja_perusahaan'] !== '' ? $data['kerja_perusahaan'] : null,
                $data['kerja_industri'] !== '' ? $data['kerja_industri'] : null,
                $data['kerja_jabatan'] !== '' ? $data['kerja_jabatan'] : null,
                $data['kerja_lokasi'] !== '' ? $data['kerja_lokasi'] : null,
                $data['kerja_tahun_mulai'] !== '' ? $data['kerja_tahun_mulai'] : null,
                $data['usaha_nama'] !== '' ? $data['usaha_nama'] : null,
                $data['usaha_bidang'] !== '' ? $data['usaha_bidang'] : null,
                $data['usaha_skala'] !== '' ? $data['usaha_skala'] : null,
                $data['studi_jenjang'] !== '' ? $data['studi_jenjang'] : null,
                $data['studi_kampus'] !== '' ? $data['studi_kampus'] : null,
                $data['studi_jurusan'] !== '' ? $data['studi_jurusan'] : null,
                $data['studi_tahun_masuk'] !== '' ? $data['studi_tahun_masuk'] : null,
                $data['studi_lokasi'] !== '' ? $data['studi_lokasi'] : null,
                $fotoPath,
                $id
            ]);
            json_response(200, true, 'Data alumni berhasil diperbarui.');
        }

        // Create new alumni
        if ($data['nis'] !== '') {
            $chkNis = $pdo->prepare("SELECT id FROM alumni_profiles WHERE nis = ? OR username = ? LIMIT 1");
            $chkNis->execute([$data['nis'], $data['nis']]);
            if ($chkNis->fetchColumn()) {
                json_response(409, false, 'NIS tersebut sudah terdaftar di database Alumni.');
            }
        }
        $username = alumni_generate_username($pdo, $data['nis'], $data['email'], $data['no_wa']);
        $passPlain = $dobPass !== '' ? $dobPass : $username;

        $ins = $pdo->prepare("
            INSERT INTO alumni_profiles (
                source_type, tahun_lulus, nis, username, password_plain,
                nama_lengkap, jenis_kelamin, tempat_lahir, tanggal_lahir, kelas_terakhir,
                no_wa, email, domisili, linkedin_url, tiktok_handle, instagram_handle,
                pendidikan_jenjang, pendidikan_institusi, pendidikan_tahun_lulus,
                status_pekerjaan, kerja_perusahaan, kerja_industri, kerja_jabatan, kerja_lokasi, kerja_tahun_mulai,
                usaha_nama, usaha_bidang, usaha_skala,
                studi_jenjang, studi_kampus, studi_jurusan, studi_tahun_masuk, studi_lokasi,
                foto_path, privacy_agreed, email_verified, profile_completed
            ) VALUES (
                'register', ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, 1, 1, 1
            )
        ");
        $ins->execute([
            $data['tahun_lulus'],
            $data['nis'] !== '' ? $data['nis'] : null,
            $username,
            $passPlain,
            $data['nama_lengkap'],
            $data['jenis_kelamin'],
            $data['tempat_lahir'] !== '' ? $data['tempat_lahir'] : null,
            $data['tanggal_lahir'],
            $data['kelas_terakhir'] !== '' ? $data['kelas_terakhir'] : null,
            $data['no_wa'] !== '' ? $data['no_wa'] : null,
            $data['email'] !== '' ? $data['email'] : null,
            $data['domisili'] !== '' ? $data['domisili'] : null,
            $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
            $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
            $data['instagram_handle'] !== '' ? $data['instagram_handle'] : null,
            $data['pendidikan_jenjang'] !== '' ? $data['pendidikan_jenjang'] : null,
            $data['pendidikan_institusi'] !== '' ? $data['pendidikan_institusi'] : null,
            $data['pendidikan_tahun_lulus'] !== '' ? $data['pendidikan_tahun_lulus'] : null,
            $data['status_pekerjaan'] !== '' ? $data['status_pekerjaan'] : null,
            $data['kerja_perusahaan'] !== '' ? $data['kerja_perusahaan'] : null,
            $data['kerja_industri'] !== '' ? $data['kerja_industri'] : null,
            $data['kerja_jabatan'] !== '' ? $data['kerja_jabatan'] : null,
            $data['kerja_lokasi'] !== '' ? $data['kerja_lokasi'] : null,
            $data['kerja_tahun_mulai'] !== '' ? $data['kerja_tahun_mulai'] : null,
            $data['usaha_nama'] !== '' ? $data['usaha_nama'] : null,
            $data['usaha_bidang'] !== '' ? $data['usaha_bidang'] : null,
            $data['usaha_skala'] !== '' ? $data['usaha_skala'] : null,
            $data['studi_jenjang'] !== '' ? $data['studi_jenjang'] : null,
            $data['studi_kampus'] !== '' ? $data['studi_kampus'] : null,
            $data['studi_jurusan'] !== '' ? $data['studi_jurusan'] : null,
            $data['studi_tahun_masuk'] !== '' ? $data['studi_tahun_masuk'] : null,
            $data['studi_lokasi'] !== '' ? $data['studi_lokasi'] : null,
            !empty($upload['uploaded']) ? $upload['path'] : null,
        ]);
        json_response(201, true, 'Data alumni berhasil ditambahkan.', ['id' => (int)$pdo->lastInsertId()]);
        break;

    case 'delete':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID alumni tidak valid.');
        $st = $pdo->prepare("SELECT foto_path FROM alumni_profiles WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) json_response(404, false, 'Data alumni tidak ditemukan.');
        if (!empty($row['foto_path']) && strpos($row['foto_path'], 'uploads/alumni/') === 0) {
            safe_unlink_in_dir($row['foto_path'], 'uploads');
        }
        $pdo->prepare("DELETE FROM alumni_profiles WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Data alumni berhasil dihapus.');
        break;

    case 'bulk_delete':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $ids = array_values(array_unique(array_filter(array_map('intval', is_array($in['ids'] ?? null) ? $in['ids'] : []), function ($v) { return $v > 0; })));
        if (empty($ids)) {
            json_response(400, false, 'Pilih minimal satu data alumni untuk dihapus.');
        }
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $stPhotos = $pdo->prepare("SELECT foto_path FROM alumni_profiles WHERE id IN ($ph) AND foto_path IS NOT NULL AND foto_path != ''");
        $stPhotos->execute($ids);
        foreach ($stPhotos->fetchAll(PDO::FETCH_COLUMN) as $fp) {
            if (strpos((string)$fp, 'uploads/alumni/') === 0) {
                safe_unlink_in_dir((string)$fp, 'uploads');
            }
        }
        $del = $pdo->prepare("DELETE FROM alumni_profiles WHERE id IN ($ph)");
        $del->execute($ids);
        $deletedCount = $del->rowCount();
        json_response(200, true, "Berhasil menghapus {$deletedCount} data alumni.", ['deleted' => $deletedCount]);
        break;

    case 'bulk_update_year':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $ids = array_values(array_unique(array_filter(array_map('intval', is_array($in['ids'] ?? null) ? $in['ids'] : []), function ($v) { return $v > 0; })));
        $targetYear = (int)($in['tahun_lulus'] ?? 0);
        if (empty($ids)) {
            json_response(400, false, 'Pilih minimal satu data alumni.');
        }
        if ($targetYear < 1950 || $targetYear > ((int)date('Y') + 5)) {
            json_response(400, false, 'Tahun lulus tujuan tidak valid.');
        }
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $params = array_merge([$targetYear], $ids);
        $upd = $pdo->prepare("UPDATE alumni_profiles SET tahun_lulus = ? WHERE id IN ($ph)");
        $upd->execute($params);
        $updatedCount = $upd->rowCount();
        json_response(200, true, "Berhasil mengubah tahun lulus {$updatedCount} alumni menjadi {$targetYear}.", ['updated' => $updatedCount, 'tahun_lulus' => $targetYear]);
        break;

    // ==================== SALIN DATA KELULUSAN DARI PORTAL ADMIN ====================
    case 'graduation_candidates':
        alumni_req_view($rbac, 'salin');
        $rawAyParam = trim((string)($_GET['academic_year_id'] ?? ''));
        $isAllYears = ($rawAyParam === 'all');
        $ayId = $isAllYears ? 0 : (int)$rawAyParam;
        $mode = trim((string)($_GET['mode'] ?? 'lulus')); // lulus | grade12 | all
        $kelas = trim((string)($_GET['kelas'] ?? ''));
        $q = trim((string)($_GET['q'] ?? ''));

        // Detect optional columns on students table safely
        $hasAyLulusCol = false;
        $hasTglLulusCol = false;
        try {
            $chkCol = $pdo->query("SHOW COLUMNS FROM students LIKE 'academic_year_id_lulus'");
            $hasAyLulusCol = (bool)($chkCol && $chkCol->fetchColumn());
            $chkCol2 = $pdo->query("SHOW COLUMNS FROM students LIKE 'tanggal_lulus'");
            $hasTglLulusCol = (bool)($chkCol2 && $chkCol2->fetchColumn());
        } catch (Exception $e) {}

        // Check whether grad_student_statuses table exists
        $hasGradTable = false;
        try {
            $chkG = $pdo->query("SHOW TABLES LIKE 'grad_student_statuses'");
            $hasGradTable = (bool)($chkG && $chkG->fetchColumn());
        } catch (Exception $e) {}

        $extractEndYear = static function (string $label, ?string $tglLulus = null): int {
            if (preg_match('/(\d{4})\s*\/\s*(\d{4})/', $label, $m)) {
                return (int)$m[2];
            }
            if ($tglLulus && preg_match('/^(\d{4})-\d{2}-\d{2}$/', $tglLulus, $dm)) {
                $y = (int)$dm[1];
                if ($y >= 1980 && $y <= ((int)date('Y') + 5)) return $y;
            }
            if (preg_match('/(\d{4})/', $label, $m2)) {
                return (int)$m2[1];
            }
            return (int)date('Y');
        };

        $effectiveAyExpr = $hasAyLulusCol
            ? "COALESCE(NULLIF(s.academic_year_id_lulus, 0), s.academic_year_id)"
            : "s.academic_year_id";

        // Load ALL academic years from Portal Admin with accurate graduated student counts
        $years = [];
        try {
            $aySql = "
                SELECT ay.id, ay.tahun_ajaran, ay.semester, ay.is_active,
                       (SELECT COUNT(*) FROM students st
                        WHERE LOWER(TRIM(COALESCE(st.status_siswa, ''))) = 'lulus'
                          AND " . ($hasAyLulusCol ? "COALESCE(NULLIF(st.academic_year_id_lulus, 0), st.academic_year_id)" : "st.academic_year_id") . " = ay.id
                       ) AS total_lulus
                FROM academic_years ay
                ORDER BY ay.tahun_ajaran DESC, ay.semester DESC, ay.id DESC
            ";
            $years = $pdo->query($aySql)->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            try {
                $years = $pdo->query("SELECT id, tahun_ajaran, '' AS semester, is_active, 0 AS total_lulus FROM academic_years ORDER BY tahun_ajaran DESC, id DESC")->fetchAll(PDO::FETCH_ASSOC);
            } catch (Exception $e2) {}
        }

        // Default selection on initial load: prefer the latest academic year that actually has graduated students
        if (!$isAllYears && $ayId <= 0 && !empty($years)) {
            $picked = 0;
            foreach ($years as $yr) {
                if ((int)($yr['total_lulus'] ?? 0) > 0) {
                    $picked = (int)$yr['id'];
                    break;
                }
            }
            if ($picked <= 0) {
                foreach ($years as $yr) {
                    if ((int)($yr['is_active'] ?? 0) === 1) {
                        $picked = (int)$yr['id'];
                        break;
                    }
                }
            }
            $ayId = $picked > 0 ? $picked : (int)$years[0]['id'];
        }

        $w = [];
        $p = [];
        if ($mode === 'lulus') {
            if ($hasGradTable) {
                $w[] = "(LOWER(TRIM(COALESCE(s.status_siswa, ''))) = 'lulus' OR (s.status = 1 AND g.graduation_status = 'lulus'))";
            } else {
                $w[] = "LOWER(TRIM(COALESCE(s.status_siswa, ''))) = 'lulus'";
            }
            if (!$isAllYears && $ayId > 0) {
                $w[] = "{$effectiveAyExpr} = ?";
                $p[] = $ayId;
            }
        } else {
            $w[] = "s.status = 1";
            if (!$isAllYears && $ayId > 0) {
                $w[] = "s.academic_year_id = ?";
                $p[] = $ayId;
            }
            if ($mode === 'grade12') {
                $w[] = "(s.kelas LIKE '12%' OR s.kelas LIKE 'XII%' OR LOWER(TRIM(COALESCE(s.status_siswa, ''))) = 'lulus')";
            }
        }
        if ($kelas !== '') {
            $w[] = "s.kelas = ?";
            $p[] = $kelas;
        }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $w[] = "(s.nama LIKE ? OR s.nis LIKE ? OR s.kelas LIKE ?)";
            array_push($p, $like, $like, $like);
        }

        $gradJoin = $hasGradTable
            ? "LEFT JOIN grad_student_statuses g ON g.student_id = s.id AND g.academic_year_id = s.academic_year_id"
            : "";
        $gradCol = $hasGradTable
            ? "COALESCE(g.graduation_status, '') AS graduation_status"
            : "'' AS graduation_status";
        $ayLulusJoin = $hasAyLulusCol
            ? "LEFT JOIN academic_years ay_lulus ON ay_lulus.id = s.academic_year_id_lulus"
            : "";
        $ayEnrJoin = "LEFT JOIN academic_years ay_enr ON ay_enr.id = s.academic_year_id";
        $ayLulusCols = $hasAyLulusCol
            ? "s.academic_year_id_lulus, ay_lulus.tahun_ajaran AS ta_lulus, ay_lulus.semester AS sem_lulus,"
            : "NULL AS academic_year_id_lulus, NULL AS ta_lulus, NULL AS sem_lulus,";
        $tglLulusCol = $hasTglLulusCol ? "s.tanggal_lulus," : "NULL AS tanggal_lulus,";

        $sql = "
            SELECT s.id, s.academic_year_id, {$ayLulusCols} {$tglLulusCol}
                   ay_enr.tahun_ajaran AS ta_enrolled, ay_enr.semester AS sem_enrolled,
                   s.nis, s.nama, s.jenis_kelamin, s.tempat_lahir, s.tanggal_lahir,
                   s.kelas, s.email, s.no_hp_siswa, s.foto_path, s.status_siswa, {$gradCol}
            FROM students s
            {$gradJoin}
            {$ayLulusJoin}
            {$ayEnrJoin}
            WHERE " . implode(' AND ', $w) . "
            ORDER BY COALESCE(ay_lulus.tahun_ajaran, ay_enr.tahun_ajaran) DESC, s.kelas ASC, s.nama ASC
        ";
        if (!$hasAyLulusCol) {
            $sql = str_replace('COALESCE(ay_lulus.tahun_ajaran, ay_enr.tahun_ajaran)', 'ay_enr.tahun_ajaran', $sql);
        }
        $st = $pdo->prepare($sql);
        $st->execute($p);
        $students = $st->fetchAll(PDO::FETCH_ASSOC);

        // Preload already copied student IDs & NIS
        $copiedIds = [];
        $copiedNis = [];
        foreach ($pdo->query("SELECT source_student_id, nis FROM alumni_profiles")->fetchAll(PDO::FETCH_ASSOC) as $ex) {
            if (!empty($ex['source_student_id'])) $copiedIds[(int)$ex['source_student_id']] = true;
            if (!empty($ex['nis'])) $copiedNis[strtolower(trim((string)$ex['nis']))] = true;
        }

        $items = [];
        foreach ($students as $s) {
            $sid = (int)$s['id'];
            $nisNorm = strtolower(trim((string)($s['nis'] ?? '')));
            $already = isset($copiedIds[$sid]) || ($nisNorm !== '' && isset($copiedNis[$nisNorm]));
            $isLulus = ($s['graduation_status'] === 'lulus') || (strtolower(trim((string)$s['status_siswa'])) === 'lulus');
            $taSource = trim((string)($s['ta_lulus'] ?: ($s['ta_enrolled'] ?? '')));
            $tglLulus = trim((string)($s['tanggal_lulus'] ?? '')) ?: null;
            $tahunLulusAuto = $extractEndYear($taSource, $tglLulus);
            $items[] = [
                'id' => $sid,
                'nis' => $s['nis'] ?? '',
                'nama' => $s['nama'] ?? '',
                'jenis_kelamin' => alumni_normalize_gender($s['jenis_kelamin'] ?? 'L'),
                'tempat_lahir' => $s['tempat_lahir'] ?? '',
                'tanggal_lahir' => $s['tanggal_lahir'] ?? '',
                'password_preview' => alumni_dob_to_password($s['tanggal_lahir'] ?? ''),
                'kelas' => $s['kelas'] ?? '',
                'ta_kelulusan' => $taSource,
                'tanggal_lulus' => $tglLulus ?: '',
                'tahun_lulus_auto' => $tahunLulusAuto,
                'status_lulus' => $isLulus ? 'Lulus' : ($s['status_siswa'] ?: 'Aktif'),
                'already_copied' => $already,
            ];
        }

        // Class list for chosen scope
        if ($mode === 'lulus') {
            $clsWhere = "LOWER(TRIM(COALESCE(s.status_siswa, ''))) = 'lulus'" . (!$isAllYears && $ayId > 0 ? " AND {$effectiveAyExpr} = ?" : "");
            $stC = $pdo->prepare("SELECT DISTINCT s.kelas FROM students s WHERE {$clsWhere} AND s.kelas IS NOT NULL AND s.kelas != '' ORDER BY s.kelas ASC");
            $stC->execute(!$isAllYears && $ayId > 0 ? [$ayId] : []);
        } else {
            $clsWhere = "s.status = 1" . (!$isAllYears && $ayId > 0 ? " AND s.academic_year_id = ?" : "");
            $stC = $pdo->prepare("SELECT DISTINCT s.kelas FROM students s WHERE {$clsWhere} AND s.kelas IS NOT NULL AND s.kelas != '' ORDER BY s.kelas ASC");
            $stC->execute(!$isAllYears && $ayId > 0 ? [$ayId] : []);
        }
        $classes = $stC->fetchAll(PDO::FETCH_COLUMN);

        // Suggest tahun_lulus from selected academic year label (e.g. "2025/2026" -> 2026)
        $suggestedYear = (int)date('Y');
        foreach ($years as $yr) {
            if (!$isAllYears && (int)$yr['id'] === $ayId) {
                $suggestedYear = $extractEndYear((string)$yr['tahun_ajaran']);
                break;
            }
        }

        json_response(200, true, 'OK', [
            'academic_years' => $years,
            'selected_ay_id' => $isAllYears ? 'all' : $ayId,
            'suggested_tahun_lulus' => $suggestedYear,
            'classes' => $classes,
            'items' => $items,
            'year_options' => alumni_year_options(),
        ]);
        break;

    case 'copy_from_portal':
        alumni_req_edit($rbac, 'salin');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $studentIds = is_array($in['student_ids'] ?? null)
            ? array_values(array_unique(array_filter(array_map('intval', $in['student_ids']))))
            : [];
        $fallbackYear = (int)($in['tahun_lulus'] ?? date('Y'));
        if ($fallbackYear < 1950 || $fallbackYear > ((int)date('Y') + 5)) {
            $fallbackYear = (int)date('Y');
        }
        if (empty($studentIds)) {
            json_response(400, false, 'Pilih minimal 1 siswa untuk disalin ke database Alumni.');
        }

        $hasAyLulusCol = false;
        $hasTglLulusCol = false;
        try {
            $chkCol = $pdo->query("SHOW COLUMNS FROM students LIKE 'academic_year_id_lulus'");
            $hasAyLulusCol = (bool)($chkCol && $chkCol->fetchColumn());
            $chkCol2 = $pdo->query("SHOW COLUMNS FROM students LIKE 'tanggal_lulus'");
            $hasTglLulusCol = (bool)($chkCol2 && $chkCol2->fetchColumn());
        } catch (Exception $e) {}

        $ph = implode(',', array_fill(0, count($studentIds), '?'));
        $ayLulusJoin = $hasAyLulusCol ? "LEFT JOIN academic_years ay_lulus ON ay_lulus.id = s.academic_year_id_lulus" : "";
        $ayLulusSel = $hasAyLulusCol ? "ay_lulus.tahun_ajaran AS ta_lulus," : "NULL AS ta_lulus,";
        $tglLulusSel = $hasTglLulusCol ? "s.tanggal_lulus," : "NULL AS tanggal_lulus,";
        $st = $pdo->prepare("
            SELECT s.id, s.nis, s.nama, s.jenis_kelamin, s.tempat_lahir, s.tanggal_lahir, s.kelas,
                   s.email, s.no_hp_siswa, s.foto_path, {$ayLulusSel} {$tglLulusSel}
                   ay_enr.tahun_ajaran AS ta_enrolled
            FROM students s
            {$ayLulusJoin}
            LEFT JOIN academic_years ay_enr ON ay_enr.id = s.academic_year_id
            WHERE s.id IN ({$ph})
        ");
        $st->execute($studentIds);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);

        $existingByNis = [];
        $existingBySid = [];
        foreach ($pdo->query("SELECT source_student_id, nis, username FROM alumni_profiles")->fetchAll(PDO::FETCH_ASSOC) as $ex) {
            if (!empty($ex['source_student_id'])) $existingBySid[(int)$ex['source_student_id']] = true;
            if (!empty($ex['nis'])) $existingByNis[strtolower(trim((string)$ex['nis']))] = true;
            if (!empty($ex['username'])) $existingByNis[strtolower(trim((string)$ex['username']))] = true;
        }

        $ins = $pdo->prepare("
            INSERT INTO alumni_profiles (
                source_student_id, source_type, tahun_lulus, nis, username, password_plain,
                nama_lengkap, jenis_kelamin, tempat_lahir, tanggal_lahir, kelas_terakhir,
                no_wa, email, pendidikan_jenjang, foto_path, privacy_agreed, profile_completed
            ) VALUES (
                ?, 'portal_admin', ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, 'SMA', ?, 0, 0
            )
        ");

        $copied = 0;
        $skipped = 0;
        $pdo->beginTransaction();
        try {
            foreach ($rows as $s) {
                $sid = (int)$s['id'];
                $nis = trim((string)($s['nis'] ?? ''));
                $nisLow = strtolower($nis);
                if (isset($existingBySid[$sid]) || ($nisLow !== '' && isset($existingByNis[$nisLow]))) {
                    $skipped++;
                    continue;
                }
                // Derive tahun_lulus automatically from student's actual graduation year in Portal Admin
                $taLabel = trim((string)($s['ta_lulus'] ?: ($s['ta_enrolled'] ?? '')));
                $studentTahunLulus = $fallbackYear;
                if (preg_match('/(\d{4})\s*\/\s*(\d{4})/', $taLabel, $ym)) {
                    $studentTahunLulus = (int)$ym[2];
                } elseif (!empty($s['tanggal_lulus']) && preg_match('/^(\d{4})-\d{2}-\d{2}$/', (string)$s['tanggal_lulus'], $dm)) {
                    $dy = (int)$dm[1];
                    if ($dy >= 1980 && $dy <= ((int)date('Y') + 5)) $studentTahunLulus = $dy;
                }

                $username = $nis !== '' ? $nis : alumni_generate_username($pdo, '', (string)($s['email'] ?? ''), (string)($s['no_hp_siswa'] ?? ''));
                $dobIso = alumni_normalize_date($s['tanggal_lahir'] ?? '');
                $passPlain = alumni_dob_to_password($dobIso) ?: $username;

                $ins->execute([
                    $sid,
                    $studentTahunLulus,
                    $nis !== '' ? $nis : null,
                    $username,
                    $passPlain,
                    trim((string)$s['nama']),
                    alumni_normalize_gender($s['jenis_kelamin'] ?? 'L'),
                    trim((string)($s['tempat_lahir'] ?? '')) ?: null,
                    $dobIso,
                    trim((string)($s['kelas'] ?? '')) ?: null,
                    trim((string)($s['no_hp_siswa'] ?? '')) ?: null,
                    trim((string)($s['email'] ?? '')) ?: null,
                    trim((string)($s['foto_path'] ?? '')) ?: null,
                ]);
                $existingBySid[$sid] = true;
                if ($nisLow !== '') $existingByNis[$nisLow] = true;
                $existingByNis[strtolower($username)] = true;
                $copied++;
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menyalin data kelulusan: ' . $e->getMessage());
        }

        json_response(200, true, "Berhasil menyalin {$copied} siswa ke database Alumni" . ($skipped > 0 ? " ({$skipped} sudah ada sebelumnya)." : "."), [
            'copied' => $copied,
            'skipped' => $skipped,
        ]);
        break;

    // ==================== REKAPITULASI & EXPORT ====================
    case 'rekap':
        alumni_req_view($rbac, 'rekap');
        $tahun = (int)($_GET['tahun_lulus'] ?? 0);
        $status = trim((string)($_GET['status_pekerjaan'] ?? ''));
        $jenjang = trim((string)($_GET['pendidikan_jenjang'] ?? ''));
        $q = trim((string)($_GET['q'] ?? ''));

        $w = ['1 = 1'];
        $p = [];
        if ($tahun > 0) { $w[] = 'tahun_lulus = ?'; $p[] = $tahun; }
        if ($status !== '') {
            if ($status === '__EMPTY__') $w[] = "(status_pekerjaan IS NULL OR TRIM(status_pekerjaan) = '')";
            else { $w[] = 'status_pekerjaan = ?'; $p[] = $status; }
        }
        if ($jenjang !== '') { $w[] = 'pendidikan_jenjang = ?'; $p[] = $jenjang; }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $w[] = '(nama_lengkap LIKE ? OR nis LIKE ? OR domisili LIKE ? OR kerja_perusahaan LIKE ? OR usaha_nama LIKE ?)';
            array_push($p, $like, $like, $like, $like, $like);
        }

        $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE " . implode(' AND ', $w) . " ORDER BY tahun_lulus DESC, nama_lengkap ASC");
        $st->execute($p);
        $items = array_map('alumni_public_row', $st->fetchAll(PDO::FETCH_ASSOC));

        $byYear = [];
        $byJenjang = [];
        $byStatus = [];
        $bySkala = [];
        foreach ($items as $it) {
            $y = (string)$it['tahun_lulus'];
            if (!isset($byYear[$y])) $byYear[$y] = ['tahun_lulus' => (int)$y, 'total' => 0, 'bekerja' => 0, 'wirausaha' => 0, 'studi' => 0, 'irt' => 0, 'tidak_bekerja' => 0, 'lainnya' => 0];
            $byYear[$y]['total']++;
            if ($it['status_pekerjaan'] === 'Bekerja') $byYear[$y]['bekerja']++;
            elseif ($it['status_pekerjaan'] === 'Wirausaha') $byYear[$y]['wirausaha']++;
            elseif ($it['status_pekerjaan'] === 'Melanjutkan Studi') $byYear[$y]['studi']++;
            elseif ($it['status_pekerjaan'] === 'Ibu Rumah Tangga') $byYear[$y]['irt']++;
            elseif ($it['status_pekerjaan'] === 'Tidak Bekerja') $byYear[$y]['tidak_bekerja']++;
            else $byYear[$y]['lainnya']++;

            $j = $it['pendidikan_jenjang'] ?: 'Belum Diisi';
            $byJenjang[$j] = ($byJenjang[$j] ?? 0) + 1;

            $s = $it['status_pekerjaan'] ?: 'Belum Diisi';
            $byStatus[$s] = ($byStatus[$s] ?? 0) + 1;

            if ($it['status_pekerjaan'] === 'Wirausaha') {
                $sk = $it['usaha_skala'] ?: 'Belum Diisi';
                $bySkala[$sk] = ($bySkala[$sk] ?? 0) + 1;
            }
        }
        krsort($byYear);

        $years = $pdo->query("SELECT DISTINCT tahun_lulus FROM alumni_profiles ORDER BY tahun_lulus DESC")->fetchAll(PDO::FETCH_COLUMN);

        json_response(200, true, 'OK', [
            'total' => count($items),
            'by_year' => array_values($byYear),
            'by_jenjang' => $byJenjang,
            'by_status' => $byStatus,
            'by_skala' => $bySkala,
            'items' => $items,
            'years' => array_map('intval', $years),
        ]);
        break;

    case 'verify_manual':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID alumni tidak valid.');
        $pdo->prepare("UPDATE alumni_profiles SET email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL WHERE id = ?")
            ->execute([$id]);
        json_response(200, true, 'Email alumni berhasil diverifikasi secara manual.');
        break;

    case 'reset_password':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID alumni tidak valid.');

        $cfg = alumni_get_mail_config($pdo);
        if (!alumni_is_mail_configured($cfg)) {
            json_response(400, false, 'Aktifkan pengaturan Email SMTP / API terlebih dahulu di menu 📧 Email SMTP.');
        }

        $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) json_response(404, false, 'Data alumni tidak ditemukan.');

        $targetEmail = trim((string)($row['email'] ?? ''));
        if ($targetEmail === '' || !filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            json_response(400, false, 'Alumni ini belum memiliki alamat email yang valid. Edit data alumni dan isi email aktif terlebih dahulu.');
        }

        $newPassword = alumni_generate_temp_password(8);
        $schoolName = get_setting('nama_sekolah', 'E-Portal');
        $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
        $dir = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/modules/the-alumni/api/admin.php'))), '/');
        $loginUrl = $scheme . '://' . $host . $dir . '/portal.php?tab=login';

        $html = alumni_build_reset_password_email($schoolName, (string)$row['nama_lengkap'], (string)$row['username'], $newPassword, $loginUrl);
        $mailRes = alumni_send_email($pdo, $targetEmail, (string)$row['nama_lengkap'], "Reset Password Alumni — {$schoolName}", $html);
        if (empty($mailRes['sent'])) {
            json_response(500, false, 'Gagal mengirim email reset password: ' . ($mailRes['error'] ?? 'SMTP error.'));
        }

        $pdo->prepare("
            UPDATE alumni_profiles
            SET password_hash = ?, password_plain = NULL, email_verified = 1,
                email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL
            WHERE id = ?
        ")->execute([password_hash($newPassword, PASSWORD_BCRYPT), $id]);

        json_response(200, true, "Password baru untuk {$row['nama_lengkap']} berhasil dikirim ke email {$targetEmail}.");
        break;

    case 'mail_settings_get':
        alumni_req_edit($rbac, 'alumni');
        $cfg = alumni_get_mail_config($pdo, true);
        $cfg['smtp_pass_set'] = $cfg['smtp_pass'] !== '';
        $cfg['smtp_pass'] = $cfg['smtp_pass'] !== '' ? '••••••••' : '';
        $cfg['api_key_set'] = $cfg['api_key'] !== '';
        $cfg['api_key'] = $cfg['api_key'] !== '' ? '••••••••' : '';
        $cfg['recent_logs'] = alumni_get_mail_logs();
        json_response(200, true, 'OK', $cfg);
        break;

    case 'mail_settings_save':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        alumni_save_mail_config($pdo, is_array($in) ? $in : []);
        json_response(200, true, 'Pengaturan Email berhasil disimpan.');
        break;

    case 'mail_settings_test':
        alumni_req_edit($rbac, 'alumni');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $to = trim((string)($in['test_email'] ?? ''));
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            json_response(400, false, 'Masukkan alamat email tujuan tes yang valid.');
        }
        $cfg = alumni_get_mail_config($pdo);
        if (!alumni_is_mail_configured($cfg)) {
            json_response(400, false, 'Centang "Aktifkan Pengiriman Email" dan lengkapi SMTP Host/Username/Password (atau API Key Brevo/Resend) terlebih dahulu.');
        }
        $schoolName = get_setting('nama_sekolah', 'E-Portal');
        $html = alumni_build_verification_email($schoolName, 'Admin Sekolah (Tes)', 'admin_tes', '123456', '', 'register');
        $res = alumni_send_email($pdo, $to, 'Tes Email Alumni', "Tes Pengiriman Email The Alumni — {$schoolName}", $html);
        if (empty($res['sent'])) {
            json_response(500, false, $res['error'] ?? 'Gagal mengirim email tes.', ['recent_logs' => alumni_get_mail_logs()]);
        }
        json_response(200, true, "Email tes berhasil dikirim ke {$to} via " . strtoupper((string)($res['driver'] ?? $cfg['mail_driver'])) . "! Silakan cek Inbox / folder Spam.", [
            'recent_logs' => alumni_get_mail_logs(),
        ]);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
