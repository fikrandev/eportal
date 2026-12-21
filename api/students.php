<?php
/**
 * E-Portal Students API
 * Master student data used by E-Graduation and other modules.
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/migration_helper.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        listStudents();
        break;
    case 'get':
        getStudent();
        break;
    case 'create':
        saveStudent(false);
        break;
    case 'update':
        saveStudent(true);
        break;
    case 'delete':
        deleteStudent();
        break;
    case 'delete-bulk':
        deleteBulkStudents();
        break;
    case 'resignations':
        listResignations();
        break;
    case 'delete_resignation':
        deleteResignationLog();
        break;
    case 'get_classes':
        getClasses();
        break;
    case 'set_guru_wali_bulk':
        setGuruWaliBulk();
        break;
    case 'import':
        importRows();
        break;
    case 'import-csv':
        importCsv();
        break;
    case 'template-csv':
        templateCsv();
        break;
    case 'promote_students':
        promoteStudents();
        break;
    case 'graduate_students':
        graduateStudents();
        break;
    case 'cancel_graduation':
        cancelGraduation();
        break;
    case 'get_graduation_years':
        getGraduationYears();
        break;
    case 'rekap_wali':
        rekapWali();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function listStudents()
{
    portal_require_any_permission(['students_manage', 'siswa_lulus_manage']);

    $page = isset($_GET['page']) ? (int) $_GET['page'] : 1;
    $perPage = isset($_GET['per_page']) ? (int) $_GET['per_page'] : 10;
    $search = isset($_GET['search']) ? sanitize($_GET['search']) : '';
    $kelas = isset($_GET['kelas']) ? sanitize($_GET['kelas']) : '';
    $academicYearId = isset($_GET['academic_year_id']) ? (int) $_GET['academic_year_id'] : 0;
    $academicYearIdLulus = isset($_GET['academic_year_id_lulus']) ? (int) $_GET['academic_year_id_lulus'] : 0;
    $statusSiswa = isset($_GET['status_siswa']) ? sanitize($_GET['status_siswa']) : 'Aktif';
    $allYears = isset($_GET['all_years']) ? (int) $_GET['all_years'] : 0;

    if ($academicYearId <= 0 && $allYears !== 1 && $statusSiswa === 'Aktif') {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }

    try {
        mig_ensure_students_email_belajar(db());
        $where = "WHERE 1=1";
        $params = [];

        if ($statusSiswa !== '' && $statusSiswa !== 'all') {
            if ($statusSiswa === 'Aktif') {
                $where .= " AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')";
            } else {
                $where .= " AND s.status_siswa = ?";
                $params[] = $statusSiswa;
            }
        }

        if ($statusSiswa === 'Lulus') {
            if ($academicYearIdLulus > 0) {
                $where .= " AND s.academic_year_id_lulus = ?";
                $params[] = $academicYearIdLulus;
            }
        } else {
            if ($academicYearId > 0) {
                $where .= " AND s.academic_year_id = ?";
                $params[] = $academicYearId;
            }
        }

        if ($search !== '') {
            $where .= " AND (s.nis LIKE ? OR s.nisn LIKE ? OR s.nama LIKE ? OR s.email LIKE ? OR s.email_belajar LIKE ? OR s.tempat_lahir LIKE ? OR s.kelas LIKE ?)";
            $like = "%{$search}%";
            array_push($params, $like, $like, $like, $like, $like, $like, $like);
        }
        if ($kelas !== '') {
            $where .= " AND s.kelas = ?";
            $params[] = $kelas;
        }

        $query = "
            SELECT s.*, 
                   ay.tahun_ajaran, ay.semester,
                   ay_lulus.tahun_ajaran AS tahun_lulus_name, ay_lulus.semester AS semester_lulus_name
            FROM students s
            LEFT JOIN academic_years ay ON ay.id = s.academic_year_id
            LEFT JOIN academic_years ay_lulus ON ay_lulus.id = s.academic_year_id_lulus
            {$where}
            ORDER BY s.no_urut ASC, s.nama ASC
        ";
        $result = paginate($query, $params, $page, $perPage, 5000);
        json_response(200, true, 'Data siswa berhasil dimuat.', $result);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function getStudent()
{
    portal_require_any_permission(['students_manage', 'siswa_lulus_manage']);

    $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
    if ($id <= 0) {
        json_response(400, false, 'ID siswa tidak valid.');
    }

    try {
        $stmt = db()->prepare("
            SELECT s.*, ay.tahun_ajaran, ay.semester
            FROM students s
            LEFT JOIN academic_years ay ON ay.id = s.academic_year_id
            WHERE s.id = ?
        ");
        $stmt->execute([$id]);
        $student = $stmt->fetch();
        if (!$student) {
            json_response(404, false, 'Data siswa tidak ditemukan.');
        }
        json_response(200, true, 'Data siswa.', $student);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function saveStudent($isUpdate)
{
    portal_require_permission('students_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = $_POST ?: get_input();
    $id = isset($input['id']) ? (int) $input['id'] : 0;
    $academicYearId = isset($input['academic_year_id']) ? (int) $input['academic_year_id'] : 0;
    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }

    $data = normalizeStudentInput($input);

    if ($isUpdate && $id <= 0) {
        json_response(400, false, 'ID siswa tidak valid.');
    }
    if ($academicYearId <= 0) {
        json_response(400, false, 'Aktifkan tahun ajaran terlebih dahulu.');
    }
    validateStudent($data);

    try {
        mig_ensure_students_email_belajar(db());
        $photoPath = null;
        if (isset($_FILES['foto']) && $_FILES['foto']['error'] === UPLOAD_ERR_OK) {
            $upload = handle_upload($_FILES['foto'], 'students/', ['jpg', 'jpeg', 'png', 'webp']);
            if (!$upload['success']) {
                json_response(400, false, $upload['message']);
            }
            $photoPath = $upload['path'];
        }

        if ($isUpdate) {
            if ($photoPath !== null) {
                $old = db()->prepare("SELECT foto_path FROM students WHERE id = ?");
                $old->execute([$id]);
                $oldPath = $old->fetchColumn();
                if ($oldPath) {
                    safe_unlink_in_dir($oldPath, 'uploads');
                }

                $stmt = db()->prepare("
                    UPDATE students SET academic_year_id=?, no_urut=?, nis=?, nisn=?, nama=?, email=?, email_belajar=?, no_hp_ortu=?, no_hp_siswa=?, tempat_lahir=?, jenis_kelamin=?, tanggal_lahir=?, kelas=?, guru_wali=?, foto_path=?
                    WHERE id=?
                ");
                $stmt->execute([$academicYearId, $data['no_urut'], $data['nis'], $data['nisn'], $data['nama'], $data['email'], $data['email_belajar'], $data['no_hp_ortu'], $data['no_hp_siswa'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas'], $data['guru_wali'], $photoPath, $id]);
            } else {
                $stmt = db()->prepare("
                    UPDATE students SET academic_year_id=?, no_urut=?, nis=?, nisn=?, nama=?, email=?, email_belajar=?, no_hp_ortu=?, no_hp_siswa=?, tempat_lahir=?, jenis_kelamin=?, tanggal_lahir=?, kelas=?, guru_wali=?
                    WHERE id=?
                ");
                $stmt->execute([$academicYearId, $data['no_urut'], $data['nis'], $data['nisn'], $data['nama'], $data['email'], $data['email_belajar'], $data['no_hp_ortu'], $data['no_hp_siswa'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas'], $data['guru_wali'], $id]);
            }
            json_response(200, true, 'Data siswa berhasil diperbarui.');
        }

        $stmt = db()->prepare("
            INSERT INTO students (academic_year_id, no_urut, nis, nisn, nama, email, email_belajar, no_hp_ortu, no_hp_siswa, tempat_lahir, jenis_kelamin, tanggal_lahir, kelas, guru_wali, foto_path)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$academicYearId, $data['no_urut'], $data['nis'], $data['nisn'], $data['nama'], $data['email'], $data['email_belajar'], $data['no_hp_ortu'], $data['no_hp_siswa'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas'], $data['guru_wali'], $photoPath]);
        json_response(201, true, 'Data siswa berhasil ditambahkan.', ['id' => db()->lastInsertId()]);
    } catch (PDOException $e) {
        if (strpos($e->getMessage(), 'uk_student_nis_year') !== false) {
            json_response(400, false, 'NIS sudah terdaftar pada tahun ajaran ini.');
        }
        if (strpos($e->getMessage(), 'uk_student_nisn_year') !== false) {
            json_response(400, false, 'NISN sudah terdaftar pada tahun ajaran ini.');
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function students_allowed_delete_reasons(): array
{
    return ['Mengundurkan diri', 'Meninggal dunia', 'Mutasi', 'Dikeluarkan', 'Data ganda'];
}

function students_normalize_delete_reason(?string $raw): string
{
    $v = strtolower(trim((string)$raw));
    if ($v === '') return '';
    foreach (students_allowed_delete_reasons() as $allowed) {
        if (strtolower($allowed) === $v) {
            return $allowed;
        }
    }
    return '';
}

function students_purge_exec(PDO $pdo, string $sql, array $params): int
{
    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return (int)$stmt->rowCount();
    } catch (Throwable $e) {
        // Lewati jika modul/tabel belum terpasang
        return 0;
    }
}

/**
 * Hapus seluruh data terkait student_id & NIS (jika tidak ada kembaran NIS aktif tersisa) di semua modul E-Portal.
 */
function students_purge_across_modules(PDO $pdo, array $studentRows): int
{
    if (empty($studentRows)) return 0;
    $ids = array_values(array_unique(array_filter(array_map(static function ($r) {
        return (int)($r['id'] ?? 0);
    }, $studentRows), static function ($v) {
        return $v > 0;
    })));
    if (empty($ids)) return 0;

    $phIds = implode(',', array_fill(0, count($ids), '?'));
    $purgedRows = 0;

    // 1. Portal Siswa, Push & Notifikasi
    $purgedRows += students_purge_exec($pdo, "DELETE FROM student_sessions WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM push_subscriptions WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM notification_recipients WHERE recipient_type = 'siswa' AND student_id IN ($phIds)", $ids);

    // 2. E-Academic (Presensi, Izin Siswa, Buku Penghubung, Catatan Jurnal BK/Siswa)
    $purgedRows += students_purge_exec($pdo, "DELETE FROM acad_absensi WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM acad_izin_siswa WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM acad_buku_penghubung WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM acad_jurnal WHERE student_id IN ($phIds)", $ids);

    // 3. E-Examination (Login Ujian, Hasil Psikologi, Jawaban, Cheat Log, Sesi Ujian)
    $purgedRows += students_purge_exec($pdo, "DELETE FROM exam_student_login WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM exam_psikologi_hasil WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM exam_jawaban WHERE sesi_id IN (SELECT id FROM exam_sesi WHERE student_id IN ($phIds))", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM exam_cheat_log WHERE sesi_id IN (SELECT id FROM exam_sesi WHERE student_id IN ($phIds))", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM exam_sesi WHERE student_id IN ($phIds)", $ids);

    // 4. E-Xam Card
    $purgedRows += students_purge_exec($pdo, "DELETE FROM xam_exam_students WHERE student_id IN ($phIds)", $ids);

    // 5. E-Graduation
    $purgedRows += students_purge_exec($pdo, "DELETE FROM grad_student_scores WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM grad_student_letters WHERE student_id IN ($phIds)", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM grad_student_sessions WHERE account_id IN (SELECT id FROM grad_student_accounts WHERE student_id IN ($phIds))", $ids);
    $purgedRows += students_purge_exec($pdo, "DELETE FROM grad_student_accounts WHERE student_id IN ($phIds)", $ids);

    // 6. E-Performance (hanya hapus akun/jawaban berbasis NIS jika tidak ada baris siswa lain yang memakai NIS sama)
    $nisList = array_values(array_unique(array_filter(array_map(static function ($r) {
        return trim((string)($r['nis'] ?? ''));
    }, $studentRows), static function ($v) {
        return $v !== '';
    })));

    if (!empty($nisList)) {
        $remainingNis = [];
        try {
            $phNis = implode(',', array_fill(0, count($nisList), '?'));
            $stmtRem = $pdo->prepare("SELECT DISTINCT TRIM(nis) FROM students WHERE TRIM(nis) IN ($phNis) AND id NOT IN ($phIds)");
            $stmtRem->execute(array_merge($nisList, $ids));
            while ($rn = $stmtRem->fetchColumn()) {
                $remainingNis[(string)$rn] = true;
            }
        } catch (Throwable $e) {}

        $purgeNis = array_values(array_filter($nisList, static function ($n) use ($remainingNis) {
            return !isset($remainingNis[$n]);
        }));

        if (!empty($purgeNis)) {
            $phPN = implode(',', array_fill(0, count($purgeNis), '?'));
            try {
                $stPS = $pdo->prepare("SELECT id, perf_user_id FROM perf_siswa WHERE TRIM(username) IN ($phPN)");
                $stPS->execute($purgeNis);
                $perfSiswaIds = [];
                $perfUserIds = [];
                while ($ps = $stPS->fetch(PDO::FETCH_ASSOC)) {
                    if (!empty($ps['id'])) $perfSiswaIds[] = (int)$ps['id'];
                    if (!empty($ps['perf_user_id'])) $perfUserIds[] = (int)$ps['perf_user_id'];
                }
                if (!empty($perfSiswaIds)) {
                    $phPsIds = implode(',', array_fill(0, count($perfSiswaIds), '?'));
                    $purgedRows += students_purge_exec($pdo, "DELETE FROM perf_sampling WHERE perf_siswa_id IN ($phPsIds)", $perfSiswaIds);
                    $purgedRows += students_purge_exec($pdo, "DELETE FROM perf_siswa_guru WHERE perf_siswa_id IN ($phPsIds)", $perfSiswaIds);
                    $purgedRows += students_purge_exec($pdo, "DELETE FROM perf_siswa WHERE id IN ($phPsIds)", $perfSiswaIds);
                }
                if (!empty($perfUserIds)) {
                    $phPuIds = implode(',', array_fill(0, count($perfUserIds), '?'));
                    $purgedRows += students_purge_exec($pdo, "DELETE FROM perf_penilaian WHERE penilai_type = 'siswa' AND penilai_id IN ($phPuIds)", $perfUserIds);
                    $purgedRows += students_purge_exec($pdo, "DELETE FROM perf_sessions WHERE perf_user_id IN ($phPuIds)", $perfUserIds);
                    $purgedRows += students_purge_exec($pdo, "DELETE FROM perf_users WHERE id IN ($phPuIds) AND role = 'siswa'", $perfUserIds);
                }
            } catch (Throwable $e) {}
        }
    }

    return $purgedRows;
}

function students_execute_removal(array $ids, string $reason, string $keterangan, ?string $tanggalKeluar, array $actor): array
{
    $pdo = db();
    mig_ensure_student_resignation_table($pdo);

    $ph = implode(',', array_fill(0, count($ids), '?'));
    $stmtFetch = $pdo->prepare("
        SELECT s.*, ay.tahun_ajaran
        FROM students s
        LEFT JOIN academic_years ay ON s.academic_year_id = ay.id
        WHERE s.id IN ($ph)
    ");
    $stmtFetch->execute($ids);
    $studentRows = $stmtFetch->fetchAll(PDO::FETCH_ASSOC);
    if (empty($studentRows)) {
        json_response(404, false, 'Data siswa tidak ditemukan.');
    }

    $tglKeluar = ($tanggalKeluar && preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggalKeluar)) ? $tanggalKeluar : date('Y-m-d');
    $actorId = (int)($actor['user_id'] ?? $actor['id'] ?? 0) ?: null;
    $actorName = trim((string)($actor['nama_lengkap'] ?? $actor['username'] ?? 'Admin'));

    $pdo->beginTransaction();
    try {
        $stmtArch = $pdo->prepare("
            INSERT INTO student_pengunduran_diri
                (student_id_asal, academic_year_id, tahun_ajaran, nis, nisn, nama, jenis_kelamin, tempat_lahir, tanggal_lahir, kelas, email, no_hp_ortu, no_hp_siswa, guru_wali, alasan, keterangan, tanggal_keluar, deleted_by, deleted_by_name)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        foreach ($studentRows as $st) {
            $stmtArch->execute([
                (int)$st['id'],
                !empty($st['academic_year_id']) ? (int)$st['academic_year_id'] : null,
                $st['tahun_ajaran'] ?? null,
                $st['nis'] ?? null,
                $st['nisn'] ?? null,
                $st['nama'] ?? '-',
                $st['jenis_kelamin'] ?? null,
                $st['tempat_lahir'] ?? null,
                !empty($st['tanggal_lahir']) ? $st['tanggal_lahir'] : null,
                $st['kelas'] ?? null,
                $st['email'] ?? null,
                $st['no_hp_ortu'] ?? null,
                $st['no_hp_siswa'] ?? null,
                $st['guru_wali'] ?? null,
                $reason,
                $keterangan !== '' ? $keterangan : null,
                $tglKeluar,
                $actorId,
                $actorName
            ]);
        }

        $purgedModuleRows = students_purge_across_modules($pdo, $studentRows);

        $stmtDelete = $pdo->prepare("DELETE FROM students WHERE id IN ($ph)");
        $stmtDelete->execute($ids);

        $pdo->commit();

        foreach ($studentRows as $st) {
            if (!empty($st['foto_path'])) {
                safe_unlink_in_dir($st['foto_path'], 'uploads');
            }
        }

        return [
            'deleted_count' => count($studentRows),
            'purged_module_rows' => $purgedModuleRows,
            'alasan' => $reason
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function deleteStudent()
{
    $actor = portal_require_permission('students_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = isset($input['id']) ? (int) $input['id'] : 0;
    if ($id <= 0) {
        json_response(400, false, 'ID siswa tidak valid.');
    }

    $reason = students_normalize_delete_reason($input['alasan'] ?? '');
    if ($reason === '') {
        json_response(400, false, 'Pilih alasan penghapusan murid (Mengundurkan diri, Meninggal dunia, Mutasi, Dikeluarkan, atau Data ganda).');
    }
    $keterangan = isset($input['keterangan']) ? sanitize($input['keterangan']) : '';
    $tanggalKeluar = isset($input['tanggal_keluar']) ? sanitize($input['tanggal_keluar']) : null;

    try {
        $res = students_execute_removal([$id], $reason, $keterangan, $tanggalKeluar, $actor);
        json_response(200, true, "Data siswa dihapus dengan alasan \"{$reason}\" dan dibersihkan dari seluruh modul/aplikasi terkait.", $res);
    } catch (Throwable $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function deleteBulkStudents()
{
    $actor = portal_require_permission('students_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $rawIds = isset($input['ids']) && is_array($input['ids']) ? $input['ids'] : [];
    $ids = array_values(array_unique(array_filter(array_map('intval', $rawIds), function($v) { return $v > 0; })));
    if (empty($ids)) {
        json_response(400, false, 'Tidak ada data siswa yang dipilih.');
    }

    $reason = students_normalize_delete_reason($input['alasan'] ?? '');
    if ($reason === '') {
        json_response(400, false, 'Pilih alasan penghapusan murid terlebih dahulu.');
    }
    $keterangan = isset($input['keterangan']) ? sanitize($input['keterangan']) : '';
    $tanggalKeluar = isset($input['tanggal_keluar']) ? sanitize($input['tanggal_keluar']) : null;

    try {
        $res = students_execute_removal($ids, $reason, $keterangan, $tanggalKeluar, $actor);
        json_response(200, true, "{$res['deleted_count']} data siswa dihapus (alasan: {$reason}) dan dibersihkan dari seluruh modul/aplikasi terkait.", $res);
    } catch (Throwable $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function listResignations()
{
    portal_require_any_permission(['siswa_resign_manage', 'students_manage', 'siswa_lulus_manage']);
    $pdo = db();
    mig_ensure_student_resignation_table($pdo);

    $page = max(1, (int)($_GET['page'] ?? 1));
    $perPage = max(1, min(100, (int)($_GET['per_page'] ?? 20)));
    $search = isset($_GET['search']) ? sanitize($_GET['search']) : '';
    $alasan = isset($_GET['alasan']) ? students_normalize_delete_reason($_GET['alasan']) : '';
    $academicYearId = isset($_GET['academic_year_id']) ? (int)$_GET['academic_year_id'] : 0;

    try {
        mig_ensure_students_email_belajar(db());
        $where = "WHERE 1=1";
        $params = [];
        if ($alasan !== '') {
            $where .= " AND r.alasan = ?";
            $params[] = $alasan;
        }
        if ($academicYearId > 0) {
            $where .= " AND r.academic_year_id = ?";
            $params[] = $academicYearId;
        }
        if ($search !== '') {
            $where .= " AND (r.nama LIKE ? OR r.nis LIKE ? OR r.nisn LIKE ? OR r.kelas LIKE ? OR r.keterangan LIKE ?)";
            $kw = "%{$search}%";
            array_push($params, $kw, $kw, $kw, $kw, $kw);
        }

        $query = "
            SELECT r.*, COALESCE(NULLIF(TRIM(r.tahun_ajaran), ''), ay.tahun_ajaran) AS tahun_ajaran_label
            FROM student_pengunduran_diri r
            LEFT JOIN academic_years ay ON r.academic_year_id = ay.id
            {$where}
            ORDER BY r.created_at DESC, r.id DESC
        ";
        $result = paginate($query, $params, $page, $perPage, 5000);

        $summary = [
            'Total' => 0,
            'Mengundurkan diri' => 0,
            'Meninggal dunia' => 0,
            'Mutasi' => 0,
            'Dikeluarkan' => 0,
            'Data ganda' => 0
        ];
        $stmtSum = $pdo->query("SELECT alasan, COUNT(*) AS cnt FROM student_pengunduran_diri GROUP BY alasan");
        while ($sr = $stmtSum->fetch(PDO::FETCH_ASSOC)) {
            $a = (string)$sr['alasan'];
            $cnt = (int)$sr['cnt'];
            if (array_key_exists($a, $summary)) $summary[$a] = $cnt;
            $summary['Total'] += $cnt;
        }
        $result['summary'] = $summary;

        json_response(200, true, 'Data pengunduran diri siswa berhasil dimuat.', $result);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function deleteResignationLog()
{
    portal_require_any_permission(['siswa_resign_manage', 'students_manage']);
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    $pdo = db();
    mig_ensure_student_resignation_table($pdo);

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) {
        json_response(400, false, 'ID riwayat tidak valid.');
    }

    try {
        $stmt = $pdo->prepare("DELETE FROM student_pengunduran_diri WHERE id = ?");
        $stmt->execute([$id]);
        json_response(200, true, 'Riwayat pengunduran diri dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function importCsv()
{
    portal_require_permission('students_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    if (!isset($_FILES['csv']) || $_FILES['csv']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File CSV harus diupload.');
    }

    $academicYearId = isset($_POST['academic_year_id']) ? (int) $_POST['academic_year_id'] : 0;
    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }
    if ($academicYearId <= 0) {
        json_response(400, false, 'Aktifkan tahun ajaran terlebih dahulu.');
    }

    $ext = strtolower(pathinfo($_FILES['csv']['name'], PATHINFO_EXTENSION));
    if ($ext !== 'csv') {
        json_response(400, false, 'Gunakan file CSV.');
    }

    $rows = readCsvRows($_FILES['csv']['tmp_name']);
    if (empty($rows)) {
        json_response(400, false, 'Data CSV kosong.');
    }

    $inserted = 0;
    $updated = 0;
    $failed = 0;
    $errors = [];

    try {
        db()->beginTransaction();
        $check = db()->prepare("SELECT id FROM students WHERE academic_year_id = ? AND nis = ?");
        $insert = db()->prepare("
            INSERT INTO students (academic_year_id, no_urut, nis, nisn, nama, email, tempat_lahir, jenis_kelamin, tanggal_lahir, kelas)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $update = db()->prepare("
            UPDATE students SET no_urut=?, nisn=?, nama=?, email=?, tempat_lahir=?, jenis_kelamin=?, tanggal_lahir=?, kelas=?
            WHERE id=?
        ");

        $maxNoUrut = [];

        foreach ($rows as $idx => $row) {
            $line = $idx + 2;
            $data = normalizeStudentInput($row);
            $error = validateStudent($data, false);
            if ($error) {
                $failed++;
                $errors[] = "Baris {$line}: {$error}";
                continue;
            }

            $kelas = $data['kelas'];
            if ($data['no_urut'] <= 0) {
                if (!isset($maxNoUrut[$kelas])) {
                    $stmtMax = db()->prepare("SELECT MAX(no_urut) FROM students WHERE academic_year_id = ? AND kelas = ?");
                    $stmtMax->execute([$academicYearId, $kelas]);
                    $maxNoUrut[$kelas] = (int) $stmtMax->fetchColumn();
                }
                $maxNoUrut[$kelas]++;
                $data['no_urut'] = $maxNoUrut[$kelas];
            } else {
                if (!isset($maxNoUrut[$kelas]) || $data['no_urut'] > $maxNoUrut[$kelas]) {
                    $maxNoUrut[$kelas] = $data['no_urut'];
                }
            }

            $check->execute([$academicYearId, $data['nis']]);
            $existingId = $check->fetchColumn();
            if ($existingId) {
                $update->execute([$data['no_urut'], $data['nisn'], $data['nama'], $data['email'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas'], $existingId]);
                $updated++;
            } else {
                $insert->execute([$academicYearId, $data['no_urut'], $data['nis'], $data['nisn'], $data['nama'], $data['email'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas']]);
                $inserted++;
            }
        }

        db()->commit();
        json_response(200, true, "Import selesai. Baru: {$inserted}, diperbarui: {$updated}, gagal: {$failed}.", [
            'inserted' => $inserted,
            'updated' => $updated,
            'failed' => $failed,
            'errors' => $errors
        ]);
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function importRows()
{
    portal_require_permission('students_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $rows = isset($input['students']) && is_array($input['students']) ? $input['students'] : [];
    if (empty($rows)) {
        json_response(400, false, 'Data siswa kosong.');
    }

    $academicYearId = isset($input['academic_year_id']) ? (int) $input['academic_year_id'] : 0;
    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }
    if ($academicYearId <= 0) {
        json_response(400, false, 'Aktifkan tahun ajaran terlebih dahulu.');
    }

    $inserted = 0;
    $updated = 0;
    $failed = 0;
    $errors = [];

    try {
        db()->beginTransaction();
        $check = db()->prepare("SELECT id FROM students WHERE academic_year_id = ? AND nis = ?");
        $insert = db()->prepare("
            INSERT INTO students (academic_year_id, no_urut, nis, nisn, nama, email, tempat_lahir, jenis_kelamin, tanggal_lahir, kelas)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $update = db()->prepare("
            UPDATE students SET no_urut=?, nisn=?, nama=?, email=?, tempat_lahir=?, jenis_kelamin=?, tanggal_lahir=?, kelas=?
            WHERE id=?
        ");

        $maxNoUrut = [];

        foreach ($rows as $idx => $row) {
            $line = $idx + 2;
            if (!is_array($row)) {
                $failed++;
                $errors[] = "Baris {$line}: Format data tidak valid.";
                continue;
            }

            $data = normalizeStudentInput($row);
            $error = validateStudent($data, false);
            if ($error) {
                $failed++;
                $errors[] = "Baris {$line}: {$error}";
                continue;
            }

            $kelas = $data['kelas'];
            if ($data['no_urut'] <= 0) {
                if (!isset($maxNoUrut[$kelas])) {
                    $stmtMax = db()->prepare("SELECT MAX(no_urut) FROM students WHERE academic_year_id = ? AND kelas = ?");
                    $stmtMax->execute([$academicYearId, $kelas]);
                    $maxNoUrut[$kelas] = (int) $stmtMax->fetchColumn();
                }
                $maxNoUrut[$kelas]++;
                $data['no_urut'] = $maxNoUrut[$kelas];
            } else {
                if (!isset($maxNoUrut[$kelas]) || $data['no_urut'] > $maxNoUrut[$kelas]) {
                    $maxNoUrut[$kelas] = $data['no_urut'];
                }
            }

            $check->execute([$academicYearId, $data['nis']]);
            $existingId = $check->fetchColumn();
            if ($existingId) {
                $update->execute([$data['no_urut'], $data['nisn'], $data['nama'], $data['email'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas'], $existingId]);
                $updated++;
            } else {
                $insert->execute([$academicYearId, $data['no_urut'], $data['nis'], $data['nisn'], $data['nama'], $data['email'], $data['tempat_lahir'], $data['jenis_kelamin'], $data['tanggal_lahir'], $data['kelas']]);
                $inserted++;
            }
        }

        db()->commit();
        json_response(200, true, "Import selesai. Baru: {$inserted}, diperbarui: {$updated}, gagal: {$failed}.", [
            'inserted' => $inserted,
            'updated' => $updated,
            'failed' => $failed,
            'errors' => $errors
        ]);
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function templateCsv()
{
    portal_require_permission('students_manage');

    header('Content-Type: text/csv');
    header('Content-Disposition: attachment; filename="template_import_siswa.csv"');
    $output = fopen('php://output', 'w');
    fputcsv($output, ['No Urut', 'NIS', 'NISN', 'Nama', 'Tempat Lahir', 'Tanggal Lahir (YYYY-MM-DD)', 'Jenis Kelamin (L/P)', 'Kelas', 'Email']);
    fputcsv($output, ['1', '1001', '0011223344', 'Siswa Contoh', 'Jakarta', '2005-12-31', 'L', 'XII IPA 1', 'siswa@email.com']);
    fclose($output);
    exit;
}

function getClasses()
{
    portal_require_any_permission(['students_manage', 'siswa_lulus_manage']);
    $academicYearId = isset($_GET['academic_year_id']) ? (int) $_GET['academic_year_id'] : 0;
    
    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }

    try {
        $stmt = db()->prepare("SELECT DISTINCT kelas FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas IS NOT NULL AND kelas != '' ORDER BY kelas ASC");
        $stmt->execute([$academicYearId]);
        $classes = $stmt->fetchAll(PDO::FETCH_COLUMN);
        json_response(200, true, 'Daftar kelas', $classes);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function setGuruWaliBulk()
{
    portal_require_permission('students_manage');
    
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }
    
    $input = $_POST ?: get_input();
    $guruWali = isset($input['guru_wali']) ? sanitize($input['guru_wali']) : '';
    $rawIds = isset($input['ids']) && is_array($input['ids']) ? $input['ids'] : [];
    $studentIds = array_values(array_unique(array_filter(array_map('intval', $rawIds), function($v) { return $v > 0; })));

    if (empty($guruWali)) {
        json_response(400, false, 'Nama Guru Wali harus diisi.');
    }

    if (empty($studentIds)) {
        json_response(400, false, 'Pilih setidaknya satu siswa.');
    }

    try {
        $placeholders = implode(',', array_fill(0, count($studentIds), '?'));
        $query = "UPDATE students SET guru_wali = ? WHERE id IN ($placeholders)";
        $params = array_merge([$guruWali], $studentIds);
        
        $stmt = db()->prepare($query);
        $stmt->execute($params);
        
        json_response(200, true, 'Berhasil menetapkan Guru Wali untuk ' . $stmt->rowCount() . ' siswa.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function normalizeStudentInput($input)
{
    $gender = strtoupper(sanitize($input['jenis_kelamin'] ?? $input['lp'] ?? $input['l_p'] ?? ''));
    if (in_array($gender, ['LAKI-LAKI', 'LAKI LAKI', 'LAKI', 'L', 'PRIA', 'MALE', 'M', 'LAKILAKI'])) {
        $gender = 'L';
    } elseif (in_array($gender, ['PEREMPUAN', 'P', 'WANITA', 'FEMALE', 'F'])) {
        $gender = 'P';
    }

    return [
        'no_urut' => isset($input['no_urut']) ? (int) $input['no_urut'] : (int) ($input['no'] ?? 0),
        'nis' => trim(strip_tags((string) ($input['nis'] ?? ''))),
        'nisn' => trim(strip_tags((string) ($input['nisn'] ?? ''))) ?: null,
        'nama' => trim(strip_tags((string) ($input['nama'] ?? $input['nama_siswa'] ?? ''))),
        'email' => normalizeStudentEmail($input['email'] ?? $input['email_siswa'] ?? ''),
        'email_belajar' => normalizeStudentEmail($input['email_belajar'] ?? $input['akun_belajar'] ?? ''),
        'no_hp_ortu' => trim(strip_tags((string) ($input['no_hp_ortu'] ?? ''))) ?: null,
        'no_hp_siswa' => trim(strip_tags((string) ($input['no_hp_siswa'] ?? ''))) ?: null,
        'guru_wali' => trim(strip_tags((string) ($input['guru_wali'] ?? ''))) ?: null,
        'tempat_lahir' => trim(strip_tags((string) ($input['tempat_lahir'] ?? $input['tempat'] ?? ''))) ?: null,
        'jenis_kelamin' => $gender ?: 'L', // Default to 'L' if missing or unrecognized
        'tanggal_lahir' => normalizeDate($input['tanggal_lahir'] ?? $input['tgl_lahir'] ?? ''),
        'kelas' => trim(strip_tags((string) ($input['kelas'] ?? ''))) ?: 'Belum Ada Kelas'
    ];
}

function validateStudent($data, $sendResponse = true)
{
    $message = '';
    // Be very forgiving. Only nis and nama are strictly required for the system to function.
    if (empty($data['nis']) || empty($data['nama'])) {
        $message = 'NIS dan nama wajib diisi.';
    } elseif (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        $message = 'Format email siswa tidak valid.';
    } elseif (!empty($data['email_belajar']) && !filter_var($data['email_belajar'], FILTER_VALIDATE_EMAIL)) {
        $message = 'Format email akun belajar siswa tidak valid.';
    }

    if ($message && $sendResponse) {
        json_response(400, false, $message);
    }

    return $message;
}

function normalizeDate($value)
{
    $value = strtolower(trim((string) $value));
    if ($value === '') {
        return '2000-01-01'; // Default valid date instead of empty to prevent DB strict mode errors
    }

    // Parse Indonesian month names
    $value = str_ireplace(
        ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'],
        ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
        $value
    );

    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
        return $value;
    }
    // Handle DD/MM/YYYY or DD-MM-YYYY
    if (preg_match('/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/', $value, $m)) {
        return sprintf('%04d-%02d-%02d', (int) $m[3], (int) $m[2], (int) $m[1]);
    }

    $ts = strtotime($value);
    return $ts ? date('Y-m-d', $ts) : '2000-01-01';
}

function normalizeStudentEmail($value)
{
    $email = strtolower(trim((string) $value));
    return $email !== '' ? $email : null;
}

function readCsvRows($path)
{
    $handle = fopen($path, 'r');
    if (!$handle) {
        return [];
    }

    $firstLine = fgets($handle);
    if ($firstLine === false) {
        fclose($handle);
        return [];
    }
    $delimiter = substr_count($firstLine, ';') > substr_count($firstLine, ',') ? ';' : ',';
    rewind($handle);

    $headers = fgetcsv($handle, 0, $delimiter);
    if (!$headers) {
        fclose($handle);
        return [];
    }
    $headers = array_map(function ($h) {
        $h = strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $h)));
        $h = str_replace(['.', ' ', '-', '/'], ['_', '_', '_', '_'], $h);
        $h = trim($h, '_');
        if ($h === 'l_p') {
            return 'jenis_kelamin';
        }
        if ($h === 'no') {
            return 'no_urut';
        }
        return $h;
    }, $headers);

    $rows = [];
    while (($line = fgetcsv($handle, 0, $delimiter)) !== false) {
        $nonEmpty = array_filter($line, function ($v) {
            return trim((string) $v) !== '';
        });
        if (count($nonEmpty) === 0) {
            continue;
        }
        $row = [];
        foreach ($headers as $idx => $key) {
            $row[$key] = $line[$idx] ?? '';
        }
        $rows[] = $row;
    }
    fclose($handle);
    return $rows;
}

function promoteStudents()
{
    portal_require_permission('students_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $rawIds = isset($input['source_student_ids']) && is_array($input['source_student_ids']) ? $input['source_student_ids'] : [];
    $sourceStudentIds = array_values(array_unique(array_filter(array_map('intval', $rawIds), function($v) { return $v > 0; })));
    $targetAcademicYearId = isset($input['target_academic_year_id']) ? (int) $input['target_academic_year_id'] : 0;
    $targetKelas = isset($input['target_kelas']) ? sanitize($input['target_kelas']) : '';

    if (empty($sourceStudentIds)) {
        json_response(400, false, 'Pilih setidaknya satu siswa.');
    }
    if ($targetAcademicYearId <= 0) {
        json_response(400, false, 'Tahun ajaran tujuan tidak valid.');
    }
    if (empty($targetKelas)) {
        json_response(400, false, 'Kelas tujuan tidak valid.');
    }

    $inserted = 0;
    $updated = 0;

    try {
        db()->beginTransaction();

        mig_ensure_students_email_belajar(db());
        $check = db()->prepare("SELECT id FROM students WHERE academic_year_id = ? AND nis = ?");
        $update = db()->prepare("UPDATE students SET kelas = ? WHERE id = ?");
        $insert = db()->prepare("
            INSERT INTO students (academic_year_id, no_urut, nis, nisn, nama, email, email_belajar, no_hp_ortu, no_hp_siswa, tempat_lahir, jenis_kelamin, tanggal_lahir, kelas, guru_wali, foto_path)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        
        $placeholders = implode(',', array_fill(0, count($sourceStudentIds), '?'));
        $stmt = db()->prepare("SELECT * FROM students WHERE id IN ($placeholders)");
        $stmt->execute($sourceStudentIds);
        $sourceStudents = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($sourceStudents as $student) {
            $check->execute([$targetAcademicYearId, $student['nis']]);
            $existingId = $check->fetchColumn();

            if ($existingId) {
                // Already exists in target year, just update the class
                $update->execute([$targetKelas, $existingId]);
                $updated++;
            } else {
                // Insert as new record for the target year
                $newFotoPath = $student['foto_path'];
                
                // Copy photo to avoid breaking references if one is deleted
                if ($newFotoPath && file_exists(__DIR__ . '/../' . $newFotoPath)) {
                    $ext = pathinfo($newFotoPath, PATHINFO_EXTENSION);
                    $newFileName = 'uploads/students/' . uniqid('promo_') . '.' . $ext;
                    if (copy(__DIR__ . '/../' . $newFotoPath, __DIR__ . '/../' . $newFileName)) {
                        $newFotoPath = $newFileName;
                    }
                }

                $insert->execute([
                    $targetAcademicYearId,
                    $student['no_urut'],
                    $student['nis'],
                    $student['nisn'],
                    $student['nama'],
                    $student['email'],
                    $student['email_belajar'] ?? null,
                    $student['no_hp_ortu'],
                    $student['no_hp_siswa'],
                    $student['tempat_lahir'],
                    $student['jenis_kelamin'],
                    $student['tanggal_lahir'],
                    $targetKelas,
                    $student['guru_wali'],
                    $newFotoPath
                ]);
                $inserted++;
            }
        }

        db()->commit();
        json_response(200, true, "Proses naik kelas selesai. {$inserted} siswa baru ditambahkan, {$updated} siswa diperbarui.");

    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function graduateStudents()
{
    portal_require_permission('siswa_lulus_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $rawIds = isset($input['student_ids']) && is_array($input['student_ids']) ? $input['student_ids'] : [];
    $studentIds = array_values(array_unique(array_filter(array_map('intval', $rawIds), function($v) { return $v > 0; })));
    $kelas = isset($input['kelas']) ? sanitize($input['kelas']) : '';
    $academicYearIdLulus = isset($input['academic_year_id_lulus']) ? (int) $input['academic_year_id_lulus'] : 0;
    $academicYearIdFrom = isset($input['academic_year_id']) ? (int) $input['academic_year_id'] : 0;
    $tanggalLulus = isset($input['tanggal_lulus']) ? sanitize($input['tanggal_lulus']) : date('Y-m-d');

    if ($academicYearIdLulus <= 0) {
        $active = get_active_academic_year();
        $academicYearIdLulus = (int) ($active['id'] ?? 0);
    }
    if ($academicYearIdLulus <= 0) {
        json_response(400, false, 'Pilih Tahun Ajaran Kelulusan.');
    }
    if (empty($studentIds) && empty($kelas)) {
        json_response(400, false, 'Pilih kelas atau siswa yang akan diluluskan.');
    }

    if ($academicYearIdFrom <= 0) {
        $active = get_active_academic_year();
        $academicYearIdFrom = (int) ($active['id'] ?? 0);
    }

    try {
        db()->beginTransaction();

        if (!empty($studentIds)) {
            $placeholders = implode(',', array_fill(0, count($studentIds), '?'));
            $stmt = db()->prepare("
                UPDATE students 
                SET status_siswa = 'Lulus', academic_year_id_lulus = ?, tanggal_lulus = ?
                WHERE id IN ($placeholders)
            ");
            $params = array_merge([$academicYearIdLulus, $tanggalLulus], $studentIds);
            $stmt->execute($params);
            $updated = $stmt->rowCount();
        } else {
            $whereYear = $academicYearIdFrom > 0 ? " AND academic_year_id = ?" : "";
            $stmt = db()->prepare("
                UPDATE students 
                SET status_siswa = 'Lulus', academic_year_id_lulus = ?, tanggal_lulus = ?
                WHERE kelas = ? AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = ''){$whereYear}
            ");
            $params = [$academicYearIdLulus, $tanggalLulus, $kelas];
            if ($academicYearIdFrom > 0) $params[] = $academicYearIdFrom;
            $stmt->execute($params);
            $updated = $stmt->rowCount();
        }

        db()->commit();
        json_response(200, true, "Berhasil meluluskan {$updated} siswa.");
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function cancelGraduation()
{
    portal_require_permission('siswa_lulus_manage');

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $rawIds = isset($input['student_ids']) && is_array($input['student_ids']) ? $input['student_ids'] : [];
    $studentIds = array_values(array_unique(array_filter(array_map('intval', $rawIds), function($v) { return $v > 0; })));

    if (empty($studentIds)) {
        json_response(400, false, 'Pilih setidaknya satu siswa.');
    }

    try {
        $placeholders = implode(',', array_fill(0, count($studentIds), '?'));
        $stmt = db()->prepare("
            UPDATE students 
            SET status_siswa = 'Aktif', academic_year_id_lulus = NULL, tanggal_lulus = NULL
            WHERE id IN ($placeholders)
        ");
        $stmt->execute($studentIds);
        $count = $stmt->rowCount();

        json_response(200, true, "Berhasil membatalkan kelulusan {$count} siswa.");
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function getGraduationYears()
{
    portal_require_permission('siswa_lulus_manage');

    try {
        $stmt = db()->query("
            SELECT ay.id, ay.tahun_ajaran, ay.semester, COUNT(s.id) AS total_lulus
            FROM academic_years ay
            LEFT JOIN students s ON s.academic_year_id_lulus = ay.id AND s.status_siswa = 'Lulus'
            GROUP BY ay.id
            HAVING total_lulus > 0
            ORDER BY ay.tahun_ajaran DESC, ay.semester DESC
        ");
        $years = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // If no years have graduated students yet, return all academic years so user can select
        if (empty($years)) {
            $stmtAll = db()->query("
                SELECT ay.id, ay.tahun_ajaran, ay.semester, 0 AS total_lulus
                FROM academic_years ay
                ORDER BY ay.tahun_ajaran DESC, ay.semester DESC
            ");
            $years = $stmtAll->fetchAll(PDO::FETCH_ASSOC);
        }

        json_response(200, true, 'Daftar Tahun Ajaran Kelulusan.', $years);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function rekapWali() {
    portal_require_permission('students_manage');

    $academicYearId = isset($_GET['academic_year_id']) ? (int)$_GET['academic_year_id'] : 0;
    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int)($active['id'] ?? 0);
    }

    try {
        // Jumlah siswa aktif dengan dan tanpa wali
        $stmtPunya = db()->prepare("SELECT COUNT(*) as count FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND guru_wali IS NOT NULL AND guru_wali != ''");
        $stmtPunya->execute([$academicYearId]);
        $punyaWali = $stmtPunya->fetchColumn();

        $stmtTidakPunya = db()->prepare("SELECT COUNT(*) as count FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND (guru_wali IS NULL OR guru_wali = '')");
        $stmtTidakPunya->execute([$academicYearId]);
        $tidakPunyaWali = $stmtTidakPunya->fetchColumn();

        // Guru dan jumlah anak walinya
        $stmtGuru = db()->prepare("
            SELECT guru_wali, COUNT(id) as total_siswa 
            FROM students 
            WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND guru_wali IS NOT NULL AND guru_wali != ''
            GROUP BY guru_wali
            ORDER BY total_siswa DESC, guru_wali ASC
        ");
        $stmtGuru->execute([$academicYearId]);
        $guruWaliList = $stmtGuru->fetchAll(PDO::FETCH_ASSOC);

        // Rekap siswa yang tidak punya wali dikelompokkan berdasarkan kelas
        $stmtTanpaWaliKelas = db()->prepare("
            SELECT kelas, COUNT(id) as total_siswa
            FROM students
            WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND (guru_wali IS NULL OR guru_wali = '')
            GROUP BY kelas
            ORDER BY kelas ASC
        ");
        $stmtTanpaWaliKelas->execute([$academicYearId]);
        $tanpaWaliKelas = $stmtTanpaWaliKelas->fetchAll(PDO::FETCH_ASSOC);

        $data = [
            'summary' => [
                'punya_wali' => $punyaWali,
                'tidak_punya_wali' => $tidakPunyaWali,
                'total_siswa' => $punyaWali + $tidakPunyaWali
            ],
            'guru_wali_list' => $guruWaliList,
            'tanpa_wali_kelas' => $tanpaWaliKelas
        ];

        json_response(200, true, 'Rekap guru wali berhasil dimuat.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}
