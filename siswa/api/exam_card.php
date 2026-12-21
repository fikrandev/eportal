<?php
/**
 * Siswa App - Exam Card API
 * Integrates E-Xam Card directly into Portal Siswa (supports MULTIPLE active exams)
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../modules/e-xam-card/api/xam_helper.php';

header('Content-Type: application/json');

try {
    $student = siswa_auth();
    $nis = $student['nis'];
    $studentKelas = trim((string)($student['kelas'] ?? ''));

    // 1. Resolve active academic year
    $activeYear = get_active_academic_year();
    $activeYearId = (int) ($activeYear['id'] ?? 0);
    $fallbackYearLabel = $activeYear['tahun_ajaran'] ?? '2026/2027';

    // 2. Fetch ALL active exams where student is registered (strictly active student & active academic year)
    $stmt = db()->prepare("
        SELECT e.id as exam_id, e.exam_name, e.exam_start_date, e.exam_end_date, e.academic_year_id as exam_year_id,
               xs.id as xam_student_id, xs.student_id, xs.status, xs.suspension_note,
               xs.username as exam_username, xs.password_plain as exam_password, xs.ruang_ujian,
               COALESCE(ay.tahun_ajaran, ?) as tahun_ajaran
        FROM xam_exam_students xs
        JOIN xam_exams e ON e.id = xs.exam_id
        JOIN students s ON s.id = xs.student_id
        LEFT JOIN academic_years ay ON ay.id = e.academic_year_id
        WHERE s.nis = ?
          AND e.status = 1
          AND " . xam_active_student_sql('s') . "
          " . ($activeYearId > 0 ? "AND e.academic_year_id = ? AND s.academic_year_id = ?" : "") . "
        ORDER BY e.exam_start_date DESC, e.id DESC
    ");
    $stmt->execute($activeYearId > 0
        ? [$fallbackYearLabel, $nis, $activeYearId, $activeYearId]
        : [$fallbackYearLabel, $nis]);
    $examRows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $existingExamIds = [];
    foreach ($examRows as $er) {
        $existingExamIds[(int)$er['exam_id']] = true;
    }

    // 3. Auto-enroll into any other active exams matching student's class in active academic year
    $latestStudent = xam_get_latest_student_info($nis, $activeYearId);
    if ($latestStudent) {
        $targetKelas = trim((string)($latestStudent['kelas'] ?? $studentKelas));
        if ($targetKelas !== '') {
            $stmtActiveExams = db()->prepare("
                SELECT e.id as exam_id, e.exam_name, e.exam_start_date, e.exam_end_date, e.academic_year_id as exam_year_id,
                       COALESCE(ay.tahun_ajaran, ?) as tahun_ajaran
                FROM xam_exams e
                JOIN xam_exam_classes ec ON ec.exam_id = e.id AND TRIM(ec.kelas) = TRIM(?)
                LEFT JOIN academic_years ay ON ay.id = e.academic_year_id
                WHERE e.status = 1
                  " . ($activeYearId > 0 ? "AND e.academic_year_id = ?" : "") . "
                ORDER BY e.exam_start_date DESC, e.id DESC
            ");
            $stmtActiveExams->execute($activeYearId > 0
                ? [$fallbackYearLabel, $targetKelas, $activeYearId]
                : [$fallbackYearLabel, $targetKelas]);
            $activeExamsForClass = $stmtActiveExams->fetchAll(PDO::FETCH_ASSOC);

            foreach ($activeExamsForClass as $ae) {
                $eid = (int)$ae['exam_id'];
                if (isset($existingExamIds[$eid])) continue;

                $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                $plain = substr(str_shuffle($chars), 0, 4);
                $hash = password_hash($plain, PASSWORD_BCRYPT, ['cost' => 4]);
                $uname = 'U' . str_pad($latestStudent['nis'], 6, '0', STR_PAD_LEFT);

                try {
                    $stmtIns = db()->prepare("
                        INSERT INTO xam_exam_students (exam_id, student_id, username, password_hash, password_plain, status)
                        VALUES (?, ?, ?, ?, ?, 'OKE')
                    ");
                    $stmtIns->execute([$eid, (int)$latestStudent['id'], $uname, $hash, $plain]);
                    $newXamStudentId = (int) db()->lastInsertId();

                    $examRows[] = [
                        'exam_id' => $eid,
                        'exam_name' => $ae['exam_name'],
                        'exam_start_date' => $ae['exam_start_date'] ?? '',
                        'exam_end_date' => $ae['exam_end_date'] ?? '',
                        'exam_year_id' => $ae['exam_year_id'],
                        'tahun_ajaran' => $ae['tahun_ajaran'],
                        'xam_student_id' => $newXamStudentId,
                        'student_id' => $latestStudent['id'],
                        'status' => 'OKE',
                        'suspension_note' => 'Silakan hubungi Wali Kelas / Waka. Kesiswaan',
                        'exam_username' => $uname,
                        'exam_password' => $plain,
                        'ruang_ujian' => '-'
                    ];
                    $existingExamIds[$eid] = true;
                } catch (Exception $e) {}
            }
        }
    }

    if (empty($examRows)) {
        json_response(200, true, 'Tidak ada ujian aktif', [
            'has_exam' => false,
            'exams' => [],
            'message' => 'Belum ada jadwal kartu ujian aktif saat ini.'
        ]);
    }

    // Build signed payload list for ALL active exams
    $examsList = [];
    foreach ($examRows as $examInfo) {
        $finalStudentId = (int) $examInfo['student_id'];
        if ($latestStudent && (int)$latestStudent['id'] !== $finalStudentId) {
            try {
                db()->prepare("UPDATE xam_exam_students SET student_id = ? WHERE id = ?")
                    ->execute([$latestStudent['id'], $examInfo['xam_student_id']]);
                $finalStudentId = (int) $latestStudent['id'];
            } catch (Exception $e) {
                $finalStudentId = (int) $latestStudent['id'];
            }
        }

        $tokenData = [
            'student_id' => $finalStudentId,
            'exam_id' => (int) $examInfo['exam_id'],
            'exp' => time() + 7200
        ];
        $payloadJson = json_encode($tokenData);
        $token = base64_encode($payloadJson) . '.' . hash_hmac('sha256', $payloadJson, app_secret('xam_card'));

        $previewUrl = BASE_URL . 'modules/e-xam-card/student/view.php?token=' . urlencode($token);
        $downloadUrl = BASE_URL . 'modules/e-xam-card/api/reports.php?action=download-card&exam_id=' . (int)$examInfo['exam_id'] . '&scope=student&student_id=' . $finalStudentId . '&token=' . urlencode($token);

        $examsList[] = [
            'exam_id' => (int) $examInfo['exam_id'],
            'exam_name' => $examInfo['exam_name'],
            'exam_start_date' => $examInfo['exam_start_date'] ?? '',
            'exam_end_date' => $examInfo['exam_end_date'] ?? '',
            'tahun_ajaran' => $examInfo['tahun_ajaran'] ?? $fallbackYearLabel,
            'status' => $examInfo['status'] ?: 'DITANGGUHKAN',
            'suspension_note' => $examInfo['suspension_note'] ?: 'Silakan hubungi Wali Kelas / Waka. Kesiswaan',
            'exam_username' => $examInfo['exam_username'] ?? '-',
            'exam_password' => $examInfo['exam_password'] ?? '-',
            'ruang_ujian' => $examInfo['ruang_ujian'] ?? '-',
            'token' => $token,
            'preview_url' => $previewUrl,
            'download_url' => $downloadUrl
        ];
    }

    // Backwards-compatible top-level fields use the first/latest exam
    $primary = $examsList[0];
    json_response(200, true, 'Sukses', array_merge($primary, [
        'has_exam' => true,
        'exams' => $examsList
    ]));

} catch (Exception $e) {
    json_response(500, false, 'Internal Server Error: ' . $e->getMessage());
}
