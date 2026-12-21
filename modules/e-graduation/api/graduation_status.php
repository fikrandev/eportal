<?php
/**
 * E-Graduation student graduation status (Penetapan Kelulusan) API.
 * Admin determines LULUS / TIDAK LULUS per student, with bulk "Luluskan Semua" option.
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        $user = grad_require_manage();
        listGraduationStatuses($user);
        break;
    case 'set-single':
        $user = grad_require_manage();
        setSingleGraduationStatus($user);
        break;
    case 'bulk-set':
        $user = grad_require_manage();
        bulkSetGraduationStatus($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function getGraduationStatusSummary($yearId, $kelas = '')
{
    grad_ensure_status_schema();
    $grade12Sql = grad_grade12_sql_condition('s');
    $activeStuSql = grad_active_student_sql('s');
    $params = [$yearId];
    $where = "s.academic_year_id = ? AND {$activeStuSql} AND {$grade12Sql}";
    if ($kelas !== '' && grad_is_grade12_class($kelas)) {
        $where .= " AND LOWER(TRIM(s.kelas)) = LOWER(TRIM(?))";
        $params[] = $kelas;
    }

    $stmt = db()->prepare("
        SELECT
            COUNT(s.id) AS total,
            SUM(CASE WHEN gs.graduation_status = 'lulus' THEN 1 ELSE 0 END) AS lulus,
            SUM(CASE WHEN gs.graduation_status = 'tidak_lulus' THEN 1 ELSE 0 END) AS tidak_lulus,
            SUM(CASE WHEN gs.graduation_status IS NULL OR gs.graduation_status = 'belum_ditetapkan' THEN 1 ELSE 0 END) AS belum_ditetapkan,
            SUM(CASE WHEN l.letter_number IS NOT NULL AND TRIM(l.letter_number) <> '' THEN 1 ELSE 0 END) AS with_letter,
            SUM(CASE WHEN l.letter_number IS NULL OR TRIM(l.letter_number) = '' THEN 1 ELSE 0 END) AS without_letter
        FROM students s
        LEFT JOIN grad_student_statuses gs
          ON gs.student_id = s.id AND gs.academic_year_id = s.academic_year_id
        LEFT JOIN grad_student_letters l
          ON l.student_id = s.id AND l.academic_year_id = s.academic_year_id
        WHERE {$where}
    ");
    $stmt->execute($params);
    $row = $stmt->fetch() ?: [];

    return [
        'total'            => (int) ($row['total'] ?? 0),
        'lulus'            => (int) ($row['lulus'] ?? 0),
        'tidak_lulus'      => (int) ($row['tidak_lulus'] ?? 0),
        'belum_ditetapkan' => (int) ($row['belum_ditetapkan'] ?? 0),
        'with_letter'      => (int) ($row['with_letter'] ?? 0),
        'without_letter'   => (int) ($row['without_letter'] ?? 0),
    ];
}

function listGraduationStatuses($user)
{
    try {
        grad_ensure_status_schema();
        $yearId = grad_active_year_id();
        $kelas = sanitize($_GET['kelas'] ?? '');
        $statusFilter = sanitize($_GET['status'] ?? '');
        $search = sanitize($_GET['search'] ?? '');

        $grade12Sql = grad_grade12_sql_condition('s');
        $activeStuSql = grad_active_student_sql('s');

        // Classes list for filter dropdown
        $cStmt = db()->prepare("
            SELECT s.kelas, COUNT(s.id) AS total_siswa
            FROM students s
            WHERE s.academic_year_id = ? AND {$activeStuSql} AND s.kelas <> '' AND {$grade12Sql}
            GROUP BY s.kelas
            ORDER BY s.kelas ASC
        ");
        $cStmt->execute([$yearId]);
        $classes = $cStmt->fetchAll() ?: [];

        $params = [$yearId];
        $where = "s.academic_year_id = ? AND {$activeStuSql} AND {$grade12Sql}";
        if ($kelas !== '') {
            if (!grad_is_grade12_class($kelas)) {
                $where .= " AND 1 = 0";
            } else {
                $where .= " AND LOWER(TRIM(s.kelas)) = LOWER(TRIM(?))";
                $params[] = $kelas;
            }
        }
        if (in_array($statusFilter, ['lulus', 'tidak_lulus', 'belum_ditetapkan'], true)) {
            if ($statusFilter === 'belum_ditetapkan') {
                $where .= " AND (gs.graduation_status IS NULL OR gs.graduation_status = 'belum_ditetapkan')";
            } else {
                $where .= " AND gs.graduation_status = ?";
                $params[] = $statusFilter;
            }
        }
        if ($search !== '') {
            $where .= " AND (s.nama LIKE ? OR s.nis LIKE ? OR s.nisn LIKE ? OR s.kelas LIKE ?)";
            $like = "%{$search}%";
            array_push($params, $like, $like, $like, $like);
        }

        $stmt = db()->prepare("
            SELECT
                s.id AS student_id,
                s.no_urut,
                s.nis,
                s.nisn,
                s.nama,
                s.kelas,
                s.rata_rata,
                l.letter_number,
                COALESCE(gs.graduation_status, 'belum_ditetapkan') AS graduation_status,
                gs.notes,
                gs.updated_at,
                u.nama_lengkap AS updated_by_name,
                (
                    SELECT ROUND(AVG(CAST(REPLACE(sc.nilai_akhir, ',', '.') AS DECIMAL(10,2))), 2)
                    FROM grad_student_scores sc
                    WHERE sc.academic_year_id = s.academic_year_id
                      AND sc.student_id = s.id
                      AND sc.nilai_akhir IS NOT NULL
                      AND sc.nilai_akhir <> ''
                ) AS avg_score
            FROM students s
            LEFT JOIN grad_student_statuses gs
              ON gs.student_id = s.id AND gs.academic_year_id = s.academic_year_id
            LEFT JOIN grad_student_letters l
              ON l.student_id = s.id AND l.academic_year_id = s.academic_year_id
            LEFT JOIN users u ON u.id = gs.updated_by
            WHERE {$where}
            ORDER BY s.kelas ASC, s.no_urut ASC, s.nama ASC
        ");
        $stmt->execute($params);
        $rows = $stmt->fetchAll() ?: [];

        $students = [];
        foreach ($rows as $row) {
            $avg = ($row['rata_rata'] !== null && $row['rata_rata'] !== '')
                ? (float) $row['rata_rata']
                : ($row['avg_score'] !== null ? (float) $row['avg_score'] : null);
            $students[] = [
                'student_id'        => (int) $row['student_id'],
                'no_urut'           => (int) ($row['no_urut'] ?? 0),
                'nis'               => (string) ($row['nis'] ?? ''),
                'nisn'              => (string) ($row['nisn'] ?? ''),
                'nama'              => (string) ($row['nama'] ?? ''),
                'kelas'             => (string) ($row['kelas'] ?? ''),
                'letter_number'     => (string) ($row['letter_number'] ?? ''),
                'rata_rata'         => $avg,
                'graduation_status' => (string) ($row['graduation_status'] ?: 'belum_ditetapkan'),
                'notes'             => (string) ($row['notes'] ?? ''),
                'updated_at'        => $row['updated_at'],
                'updated_by_name'   => (string) ($row['updated_by_name'] ?? ''),
            ];
        }

        json_response(200, true, 'Data penetapan kelulusan berhasil dimuat.', [
            'classes'       => $classes,
            'summary'       => getGraduationStatusSummary($yearId, $kelas),
            'global_summary'=> getGraduationStatusSummary($yearId, ''),
            'students'      => $students,
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function setSingleGraduationStatus($user)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    grad_ensure_status_schema();
    $input = get_input();
    $yearId = grad_active_year_id();
    $studentId = isset($input['student_id']) ? (int) $input['student_id'] : 0;
    $status = sanitize($input['status'] ?? '');
    $notes = sanitize($input['notes'] ?? '');
    $filterKelas = sanitize($input['filter_kelas'] ?? '');

    if ($studentId <= 0) {
        json_response(400, false, 'ID siswa tidak valid.');
    }
    if (!in_array($status, ['belum_ditetapkan', 'lulus', 'tidak_lulus'], true)) {
        json_response(400, false, 'Status kelulusan harus belum_ditetapkan, lulus, atau tidak_lulus.');
    }

    try {
        $grade12Sql = grad_grade12_sql_condition('s');
        $activeStuSql = grad_active_student_sql('s');
        $chk = db()->prepare("
            SELECT s.id, s.nama, l.letter_number
            FROM students s
            LEFT JOIN grad_student_letters l
              ON l.student_id = s.id AND l.academic_year_id = s.academic_year_id
            WHERE s.id = ? AND s.academic_year_id = ? AND {$activeStuSql} AND {$grade12Sql}
            LIMIT 1
        ");
        $chk->execute([$studentId, $yearId]);
        $stu = $chk->fetch();
        if (!$stu) {
            json_response(404, false, 'Siswa kelas 12 tidak ditemukan pada tahun ajaran aktif.');
        }

        // Penetapan kelulusan (LULUS / TIDAK LULUS) wajib setelah Nomor Surat tergenerate
        if (in_array($status, ['lulus', 'tidak_lulus'], true) && trim((string)($stu['letter_number'] ?? '')) === '') {
            json_response(400, false, "Penetapan kelulusan tidak dapat dilakukan karena Nomor Surat untuk {$stu['nama']} belum digenerate. Silakan generate Nomor Surat terlebih dahulu di menu Input Nomor Surat.");
        }

        $stmt = db()->prepare("
            INSERT INTO grad_student_statuses (academic_year_id, student_id, graduation_status, notes, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?, NOW())
            ON DUPLICATE KEY UPDATE
                graduation_status = VALUES(graduation_status),
                notes = VALUES(notes),
                updated_by = VALUES(updated_by),
                updated_at = NOW()
        ");
        $stmt->execute([$yearId, $studentId, $status, $notes !== '' ? $notes : null, (int) $user['user_id']]);

        $labelMap = [
            'lulus'            => 'LULUS',
            'tidak_lulus'      => 'TIDAK LULUS',
            'belum_ditetapkan' => 'Belum Ditetapkan',
        ];
        json_response(200, true, "Status {$stu['nama']} diubah menjadi {$labelMap[$status]}.", [
            'student_id'        => $studentId,
            'graduation_status' => $status,
            'summary'           => getGraduationStatusSummary($yearId, $filterKelas),
            'global_summary'    => getGraduationStatusSummary($yearId, ''),
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function bulkSetGraduationStatus($user)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    grad_ensure_status_schema();
    $input = get_input();
    $yearId = grad_active_year_id();
    $status = sanitize($input['status'] ?? '');
    $scope = sanitize($input['scope'] ?? 'all');
    $kelas = sanitize($input['kelas'] ?? '');

    if (!in_array($status, ['belum_ditetapkan', 'lulus', 'tidak_lulus'], true)) {
        json_response(400, false, 'Status kelulusan tidak valid.');
    }
    if (!in_array($scope, ['all', 'class'], true)) {
        $scope = 'all';
    }
    if ($scope === 'class' && ($kelas === '' || !grad_is_grade12_class($kelas))) {
        json_response(400, false, 'Pilih kelas 12 yang valid terlebih dahulu.');
    }

    try {
        $grade12Sql = grad_grade12_sql_condition('s');
        $activeStuSql = grad_active_student_sql('s');
        $params = [$yearId];
        $where = "s.academic_year_id = ? AND {$activeStuSql} AND {$grade12Sql}";
        if ($scope === 'class') {
            $where .= " AND LOWER(TRIM(s.kelas)) = LOWER(TRIM(?))";
            $params[] = $kelas;
        }

        $sel = db()->prepare("
            SELECT s.id, l.letter_number
            FROM students s
            LEFT JOIN grad_student_letters l
              ON l.student_id = s.id AND l.academic_year_id = s.academic_year_id
            WHERE {$where}
        ");
        $sel->execute($params);
        $rows = $sel->fetchAll(PDO::FETCH_ASSOC);

        if (empty($rows)) {
            json_response(400, false, 'Tidak ada siswa kelas 12 yang ditemukan untuk pilihan ini.');
        }

        $requireLetter = in_array($status, ['lulus', 'tidak_lulus'], true);
        $studentIds = [];
        $skippedNoLetter = 0;
        foreach ($rows as $row) {
            if ($requireLetter && trim((string)($row['letter_number'] ?? '')) === '') {
                $skippedNoLetter++;
                continue;
            }
            $studentIds[] = (int) $row['id'];
        }

        if (empty($studentIds)) {
            json_response(400, false, 'Penetapan kelulusan tidak dapat dilakukan karena Nomor Surat belum digenerate untuk siswa pada pilihan ini. Silakan generate Nomor Surat terlebih dahulu di menu Input Nomor Surat.');
        }

        db()->beginTransaction();
        $upsert = db()->prepare("
            INSERT INTO grad_student_statuses (academic_year_id, student_id, graduation_status, updated_by, updated_at)
            VALUES (?, ?, ?, ?, NOW())
            ON DUPLICATE KEY UPDATE
                graduation_status = VALUES(graduation_status),
                updated_by = VALUES(updated_by),
                updated_at = NOW()
        ");
        foreach ($studentIds as $sid) {
            $upsert->execute([$yearId, $sid, $status, (int) $user['user_id']]);
        }
        db()->commit();

        $labelMap = [
            'lulus'            => 'LULUS',
            'tidak_lulus'      => 'TIDAK LULUS',
            'belum_ditetapkan' => 'Belum Ditetapkan',
        ];
        $scopeLabel = ($scope === 'class') ? "kelas {$kelas}" : 'siswa kelas 12';
        $msg = count($studentIds) . " siswa ({$scopeLabel}) berhasil ditetapkan menjadi {$labelMap[$status]}.";
        if ($skippedNoLetter > 0) {
            $msg .= " ({$skippedNoLetter} siswa dilewati karena Nomor Surat belum digenerate.)";
        }
        json_response(200, true, $msg, [
            'affected'          => count($studentIds),
            'skipped_no_letter' => $skippedNoLetter,
            'summary'           => getGraduationStatusSummary($yearId, $scope === 'class' ? $kelas : ''),
            'global_summary'    => getGraduationStatusSummary($yearId, ''),
        ]);
    } catch (PDOException $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}
