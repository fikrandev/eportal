<?php
/**
 * E-Xam Card student status API.
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/xam_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

xam_auth();
$action = $_GET['action'] ?? '';

switch ($action) {
    case 'classes':
        examClasses();
        break;
    case 'list':
        classStudents();
        break;
    case 'save':
        saveStudentStatus();
        break;
    case 'bulk-generate':
        bulkGenerate();
        break;
    case 'bulk-status':
        bulkStatus();
        break;
    case 'import':
        importAccounts();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function examClasses()
{
    $user = xam_require_manage();
    $examId = (int) ($_GET['exam_id'] ?? 0);
    if ($examId <= 0) {
        json_response(400, false, 'Pilih ujian terlebih dahulu.');
    }
    $classes = xam_exam_classes($examId);
    if (!$classes) {
        json_response(200, true, 'Belum ada kelas terpilih untuk ujian ini.', []);
    }

    // Backfill exam students on the fly if checked classes in xam_exam_classes don't yet have student rows
    $stmtExam = db()->prepare("SELECT id, academic_year_id FROM xam_exams WHERE id = ? LIMIT 1");
    $stmtExam->execute([$examId]);
    $examRow = $stmtExam->fetch();
    $examYearId = (int) ($examRow['academic_year_id'] ?? 0);
    if ($examYearId <= 0) {
        $examYearId = xam_active_year_id();
    }

    $activeStuSql = xam_active_student_sql('s');
    if ($user['is_teacher']) {
        if (!$user['managed_class']) {
            json_response(403, false, 'Akses ditolak. Anda tidak memiliki kelas yang dikelola.');
        }
        $managedClass = trim((string) $user['managed_class']);
        if (!in_array($managedClass, $classes, true)) {
            json_response(200, true, 'Kelas Anda belum dicentang untuk ujian ini.', []);
        }
        $stmtChkCnt = db()->prepare("SELECT COUNT(*) FROM xam_exam_students xs JOIN students s ON s.id = xs.student_id WHERE xs.exam_id = ? AND s.academic_year_id = ? AND {$activeStuSql} AND TRIM(s.kelas) = TRIM(?)");
        $stmtChkCnt->execute([$examId, $examYearId, $managedClass]);
        if ((int) $stmtChkCnt->fetchColumn() === 0) {
            xam_sync_exam_students($examId, $examYearId, [$managedClass], false);
        }
    }

    $sql = "
        SELECT TRIM(s.kelas) as kelas,
               COUNT(*) as total_siswa,
               SUM(CASE WHEN xs.status = 'OKE' THEN 1 ELSE 0 END) as total_oke,
               SUM(CASE WHEN xs.status = 'DITANGGUHKAN' THEN 1 ELSE 0 END) as total_tangguh
        FROM xam_exam_students xs
        JOIN students s ON s.id = xs.student_id
        WHERE xs.exam_id = ? AND s.academic_year_id = ? AND {$activeStuSql}
    ";
    $params = [$examId, $examYearId];

    if ($user['is_teacher']) {
        $sql .= " AND TRIM(s.kelas) = TRIM(?)";
        $params[] = $user['managed_class'];
    }

    $sql .= " GROUP BY TRIM(s.kelas) ORDER BY TRIM(s.kelas) ASC";

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    if ($user['is_teacher'] && empty($rows) && in_array(trim((string) $user['managed_class']), $classes, true)) {
        $rows = [[
            'kelas' => trim((string) $user['managed_class']),
            'total_siswa' => 0,
            'total_oke' => 0,
            'total_tangguh' => 0
        ]];
    }

    json_response(200, true, 'Data kelas ujian berhasil dimuat.', $rows);
}

function classStudents()
{
    $user = xam_require_manage();
    $examId = (int) ($_GET['exam_id'] ?? 0);
    $kelas = trim((string) sanitize($_GET['kelas'] ?? ''));

    // Force teacher to their managed class even if kelas param was omitted
    if ($user['is_teacher']) {
        if (!$user['managed_class']) {
            json_response(403, false, 'Akses ditolak. Anda tidak memiliki kelas yang dikelola.');
        }
        $kelas = $user['managed_class'];
    }

    if ($examId <= 0 || $kelas === '') {
        json_response(400, false, 'Exam dan kelas wajib dipilih.');
    }

    $activeYearId = xam_active_year_id();
    $activeStuSql = xam_active_student_sql('s');
    $sql = "
        SELECT xs.id as exam_student_id, xs.exam_id, xs.student_id, xs.ruang_ujian, xs.username, xs.password_plain, xs.status, xs.suspension_note,
               s.nis, s.nisn, s.nama, TRIM(s.kelas) as kelas, s.no_urut
        FROM xam_exam_students xs
        JOIN students s ON s.id = xs.student_id
        WHERE xs.exam_id = ? AND s.academic_year_id = ? AND {$activeStuSql}
    ";
    
    $params = [$examId, $activeYearId];
    if ($kelas !== 'SEMUA') {
        $sql .= " AND TRIM(s.kelas) = TRIM(?)";
        $params[] = $kelas;
    }
    
    $sql .= " ORDER BY s.kelas ASC, s.no_urut ASC, s.nama ASC";

    $stmt = db()->prepare($sql);
    $stmt->execute($params);

    $rows = [];
    foreach ($stmt->fetchAll() as $row) {
        $rows[] = [
            'exam_student_id' => (int) $row['exam_student_id'],
            'student_id' => (int) $row['student_id'],
            'nis' => $row['nis'],
            'nisn' => $row['nisn'],
            'nama' => $row['nama'],
            'kelas' => $row['kelas'],
            'ruang_ujian' => $row['ruang_ujian'] ?? '',
            'username' => $row['username'] ?? '',
            'password' => ($row['status'] === 'OKE') ? ($row['password_plain'] ?? '') : '',
            'password_raw' => $row['password_plain'] ?? '',
            'status' => $row['status'] ?: 'DITANGGUHKAN',
            'suspension_note' => $row['suspension_note'] ?: 'Silakan hubungi Wali Kelas / Waka. Kesiswaan'
        ];
    }

    json_response(200, true, 'Data status siswa berhasil dimuat.', [
        'kelas' => $kelas,
        'items' => $rows
    ]);
}

function saveStudentStatus()
{
    $user = xam_require_manage();
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = (int) ($input['exam_student_id'] ?? 0);
    if ($id <= 0) {
        json_response(400, false, 'Data siswa ujian tidak valid.');
    }

    if ($user['is_teacher']) {
        if (!$user['managed_class']) {
            json_response(403, false, 'Akses ditolak. Anda tidak memiliki kelas yang dikelola.');
        }
        $activeYearId = xam_active_year_id();
        $activeStuSql = xam_active_student_sql('s');
        $stmtChk = db()->prepare("SELECT s.kelas FROM xam_exam_students xs JOIN students s ON s.id = xs.student_id WHERE xs.id = ? AND s.academic_year_id = ? AND {$activeStuSql}");
        $stmtChk->execute([$id, $activeYearId]);
        $rowKelas = $stmtChk->fetchColumn();
        if (trim((string)$rowKelas) !== trim((string)$user['managed_class'])) {
            json_response(403, false, 'Akses ditolak. Siswa ini bukan dari kelas yang Anda kelola.');
        }
    }

    $status = strtoupper(trim((string) ($input['status'] ?? 'DITANGGUHKAN')));
    if (!in_array($status, ['OKE', 'DITANGGUHKAN'], true)) {
        $status = 'DITANGGUHKAN';
    }

    $ruang = sanitize($input['ruang_ujian'] ?? '');
    $username = sanitize($input['username'] ?? '');
    $password = trim((string) ($input['password'] ?? ''));
    $note = sanitize($input['suspension_note'] ?? 'Silakan hubungi Wali Kelas / Waka. Kesiswaan');

    if ($username === '') {
        json_response(400, false, 'Username wajib diisi.');
    }

    if ($status === 'OKE' && $password === '') {
        json_response(400, false, 'Password wajib diisi untuk status OKE.');
    }

    $sql = "UPDATE xam_exam_students SET ruang_ujian = ?, username = ?, status = ?, suspension_note = ?, updated_at = NOW()";
    $params = [$ruang, $username, $status, $note];

    if ($password !== '') {
        $sql .= ', password_plain = ?, password_hash = ?';
        $params[] = $password;
        $params[] = null;
    }

    $sql .= ' WHERE id = ?';
    $params[] = $id;

    try {
        $stInfo = db()->prepare("
            SELECT xs.student_id, xe.exam_name
            FROM xam_exam_students xs
            JOIN xam_exams xe ON xe.id = xs.exam_id
            WHERE xs.id = ? LIMIT 1
        ");
        $stInfo->execute([$id]);
        $infoRow = $stInfo->fetch(PDO::FETCH_ASSOC);

        $stmt = db()->prepare($sql);
        $stmt->execute($params);

        if ($infoRow && !empty($infoRow['student_id'])) {
            $isOk = ($status === 'OKE');
            $examTitle = (string)($infoRow['exam_name'] ?? 'Ujian');
            notif_emit_safe([
                'title' => $isOk ? '🎫 Kartu Ujian Disetujui (OKE)' : '⚠️ Kartu Ujian Ditangguhkan',
                'message' => $isOk
                    ? "Kartu ujian \"{$examTitle}\" berstatus OKE." . ($ruang !== '' ? " Ruang: {$ruang}." : '')
                    : "Kartu ujian \"{$examTitle}\" berstatus DITANGGUHKAN.\nCatatan: {$note}",
                'link_url' => 'siswa/',
                'link_label' => 'Buka Portal Murid',
                'source_module' => 'e-xam-card',
                'send_modal' => 1,
                'send_push' => 1,
                'push_portal' => 'siswa'
            ], [], [(int)$infoRow['student_id']], (int)($user['user_id'] ?? 0) ?: null);
        }

        json_response(200, true, 'Status siswa berhasil disimpan.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function bulkGenerate()
{
    $user = xam_require_manage();
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    // Mencegah timeout saat hash ratusan password
    set_time_limit(600);

    $input = get_input();
    $examId = (int) ($input['exam_id'] ?? 0);
    $kelas = sanitize($input['kelas'] ?? '');
    if ($user['is_teacher']) {
        if (!$user['managed_class']) {
            json_response(403, false, 'Akses ditolak. Anda tidak memiliki kelas yang dikelola.');
        }
        $kelas = $user['managed_class'];
    }
    if ($examId <= 0 || $kelas === '') {
        json_response(400, false, 'Exam dan kelas wajib dipilih.');
    }

    try {
        $activeYearId = xam_active_year_id();
        $activeStuSql = xam_active_student_sql('s');
        $sql = "
            SELECT xs.id, s.id as student_id, s.nis, s.nisn
            FROM xam_exam_students xs
            JOIN students s ON s.id = xs.student_id
            WHERE xs.exam_id = ? AND s.academic_year_id = ? AND {$activeStuSql}
        ";
        $params = [$examId, $activeYearId];
        
        if ($kelas !== 'SEMUA') {
            $sql .= " AND s.kelas = ?";
            $params[] = $kelas;
        }
        
        $stmt = db()->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();
        if (!$rows) {
            json_response(404, false, 'Data siswa ujian tidak ditemukan pada kelas ini.');
        }

        $upd = db()->prepare("\n            UPDATE xam_exam_students\n            SET username = ?, password_plain = ?, password_hash = ?, status = 'DITANGGUHKAN', updated_at = NOW()\n            WHERE id = ?\n        ");

        foreach ($rows as $row) {
            $username = xam_default_username($examId, $row);
            $pass = xam_default_password($row);
            $upd->execute([$username, $pass, null, $row['id']]);
        }

        json_response(200, true, 'Username & password default berhasil digenerate ulang untuk kelas ini.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function bulkStatus()
{
    $user = xam_require_manage();
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $examId = (int) ($input['exam_id'] ?? 0);
    $kelas = sanitize($input['kelas'] ?? '');
    if ($user['is_teacher']) {
        if (!$user['managed_class']) {
            json_response(403, false, 'Akses ditolak. Anda tidak memiliki kelas yang dikelola.');
        }
        $kelas = $user['managed_class'];
    }
    $status = strtoupper(sanitize($input['status'] ?? ''));
    
    if ($examId <= 0 || $kelas === '') {
        json_response(400, false, 'Exam dan kelas wajib dipilih.');
    }
    
    if (!in_array($status, ['OKE', 'DITANGGUHKAN'], true)) {
        json_response(400, false, 'Status tidak valid.');
    }

    try {
        $activeYearId = xam_active_year_id();
        $activeStuSql = xam_active_student_sql('s');
        $sql = "
            UPDATE xam_exam_students xs
            JOIN students s ON s.id = xs.student_id
            SET xs.status = ?, xs.updated_at = NOW()
            WHERE xs.exam_id = ? AND s.academic_year_id = ? AND {$activeStuSql}
        ";
        $params = [$status, $examId, $activeYearId];
        
        if ($kelas !== 'SEMUA') {
            $sql .= " AND s.kelas = ?";
            $params[] = $kelas;
        }

        $sqlIds = "SELECT xs.student_id FROM xam_exam_students xs JOIN students s ON s.id = xs.student_id WHERE xs.exam_id = ? AND s.academic_year_id = ? AND {$activeStuSql}";
        $paramsIds = [$examId, $activeYearId];
        if ($kelas !== 'SEMUA') {
            $sqlIds .= " AND s.kelas = ?";
            $paramsIds[] = $kelas;
        }
        $stIds = db()->prepare($sqlIds);
        $stIds->execute($paramsIds);
        $targetStudentIds = $stIds->fetchAll(PDO::FETCH_COLUMN);

        $stmt = db()->prepare($sql);
        $stmt->execute($params);

        if (!empty($targetStudentIds)) {
            $stEx = db()->prepare("SELECT exam_name FROM xam_exams WHERE id = ? LIMIT 1");
            $stEx->execute([$examId]);
            $namaUjian = (string)($stEx->fetchColumn() ?: 'Ujian');
            $isOk = ($status === 'OKE');
            notif_emit_safe([
                'title' => $isOk ? '🎫 Kartu Ujian Disetujui (OKE)' : '⚠️ Kartu Ujian Ditangguhkan',
                'message' => $isOk
                    ? "Kartu ujian \"{$namaUjian}\" untuk kelas {$kelas} kini berstatus OKE."
                    : "Kartu ujian \"{$namaUjian}\" untuk kelas {$kelas} berstatus DITANGGUHKAN. Hubungi Wali Kelas.",
                'link_url' => 'siswa/',
                'link_label' => 'Buka Portal Murid',
                'source_module' => 'e-xam-card',
                'send_modal' => 1,
                'send_push' => 1,
                'push_portal' => 'siswa'
            ], [], $targetStudentIds, (int)($user['user_id'] ?? 0) ?: null);
        }

        json_response(200, true, 'Status massal berhasil diubah.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function importAccounts()
{
    $user = xam_require_manage();
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    // Mencegah timeout saat hash ratusan password
    set_time_limit(600);

    $input = get_input();
    $examId = (int) ($input['exam_id'] ?? 0);
    $data = $input['data'] ?? [];

    if ($examId <= 0 || empty($data)) {
        json_response(400, false, 'Data import tidak lengkap.');
    }

    if ($user['is_teacher'] && !$user['managed_class']) {
        json_response(403, false, 'Akses ditolak. Anda tidak memiliki kelas yang dikelola.');
    }

    $pdo = db();
    $pdo->beginTransaction();

    try {
        $activeYearId = xam_active_year_id();
        $activeStuSql = xam_active_student_sql('s');
        $count = 0;
        $sqlUpd = "
            UPDATE xam_exam_students xs
            JOIN students s ON s.id = xs.student_id
            SET xs.ruang_ujian = ?, 
                xs.username = ?, 
                xs.password_plain = ?, 
                xs.password_hash = ?, 
                xs.updated_at = NOW()
            WHERE xs.exam_id = ? AND s.nis = ? AND s.academic_year_id = {$activeYearId} AND {$activeStuSql}
        ";
        if ($user['is_teacher'] && $user['managed_class']) {
            $sqlUpd .= " AND s.kelas = ?";
        }
        $stmt = $pdo->prepare($sqlUpd);

        foreach ($data as $row) {
            $nis = trim((string) ($row['nis'] ?? ''));
            $ruang = sanitize($row['ruang'] ?? '');
            $username = sanitize($row['username'] ?? '');
            $password = trim((string) ($row['password'] ?? ''));

            if ($nis === '' || $username === '') continue;

            $passHash = null; // Do not hash to speed up import
            $execParams = [
                $ruang,
                $username,
                $password,
                $passHash,
                $examId,
                $nis
            ];
            if ($user['is_teacher'] && $user['managed_class']) {
                $execParams[] = $user['managed_class'];
            }
            $stmt->execute($execParams);
            
            if ($stmt->rowCount() > 0) {
                $count++;
            }
        }

        $pdo->commit();
        json_response(200, true, "Berhasil mengupdate $count data akun siswa.");
    } catch (Exception $e) {
        $pdo->rollBack();
        json_response(500, false, 'Gagal mengimport data: ' . $e->getMessage());
    }
}
