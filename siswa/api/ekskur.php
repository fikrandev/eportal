<?php
/**
 * WebApp Murid — Ekskur / Pengembangan Diri API
 * - Pilih Join Ekskur: tampil nama Ekskur, Pembina, Kuota tersedia & terpakai
 * - Harus di-approval oleh Pembina agar muncul di data keikutan ekskur
 * - Setelah approval: tampil daftar Ekskur yang diikuti
 * - Klik Ekskur yang diikuti -> tampil keaktifan (Kehadiran pada kegiatan & Catatan Pembina)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/ekskur_helper.php';

$student = siswa_auth();
$pdo = db();
ekskur_ensure_schema($pdo);

$studentId = (int)$student['id'];
$studentNis = trim((string)($student['nis'] ?? ''));
// Collect all student IDs sharing the same NIS across semesters / academic years
$studentIds = [$studentId];
if ($studentNis !== '') {
    $stIds = $pdo->prepare("SELECT id FROM students WHERE nis = ?");
    $stIds->execute([$studentNis]);
    $foundIds = array_map('intval', $stIds->fetchAll(PDO::FETCH_COLUMN));
    if (!empty($foundIds)) {
        $studentIds = array_values(array_unique(array_merge([$studentId], $foundIds)));
    }
}
$stuPh = implode(',', array_fill(0, count($studentIds), '?'));
$ayId = ekskur_active_year_id();
$action = $_GET['action'] ?? 'list';

switch ($action) {
    case 'list':
        $allEkskur = ekskur_list_enriched($pdo, $ayId, 0, true);

        // Fetch student's membership records across all semesters (matching same NIS)
        $stmtM = $pdo->prepare("
            SELECT id, ekskur_id, student_id, status, catatan_daftar, catatan_approval, approved_at, created_at
            FROM acad_ekskur_members
            WHERE student_id IN ($stuPh)
            ORDER BY (student_id = ?) DESC, FIELD(status, 'approved', 'pending', 'rejected'), id DESC
        ");
        $stmtM->execute(array_merge($studentIds, [$studentId]));
        $memberMap = [];
        foreach ($stmtM->fetchAll() as $m) {
            $eidKey = (int)$m['ekskur_id'];
            if (!isset($memberMap[$eidKey])) {
                $memberMap[$eidKey] = $m;
            }
        }

        // Attendance summary per ekskur for this student across all matching student IDs
        $stmtAtt = $pdo->prepare("
            SELECT ekskur_id,
                   SUM(status = 'H') AS hadir,
                   SUM(status = 'I') AS izin,
                   SUM(status = 'S') AS sakit,
                   SUM(status = 'A') AS alpha,
                   COUNT(*) AS total_recorded
            FROM acad_ekskur_attendance
            WHERE student_id IN ($stuPh)
            GROUP BY ekskur_id
        ");
        $stmtAtt->execute($studentIds);
        $attMap = [];
        foreach ($stmtAtt->fetchAll() as $a) {
            $attMap[(int)$a['ekskur_id']] = [
                'hadir' => (int)$a['hadir'],
                'izin' => (int)$a['izin'],
                'sakit' => (int)$a['sakit'],
                'alpha' => (int)$a['alpha'],
                'total_recorded' => (int)$a['total_recorded']
            ];
        }

        $available = [];
        $myEkskur = [];

        foreach ($allEkskur as $ek) {
            $eid = (int)$ek['id'];
            $mem = $memberMap[$eid] ?? null;
            $joinStatus = $mem ? $mem['status'] : 'none';
            $att = $attMap[$eid] ?? ['hadir' => 0, 'izin' => 0, 'sakit' => 0, 'alpha' => 0, 'total_recorded' => 0];

            $item = [
                'id' => $eid,
                'nama_ekskur' => $ek['nama_ekskur'],
                'pembina_nama' => $ek['pembina_nama'] ?: 'Belum ditentukan',
                'kuota' => (int)$ek['kuota'],
                'terpakai' => (int)$ek['terpakai'],
                'sisa' => (int)$ek['sisa'],
                'hari' => $ek['hari'] ?? '',
                'jam' => $ek['jam'] ?? '',
                'lokasi' => $ek['lokasi'] ?? '',
                'deskripsi' => $ek['deskripsi'] ?? '',
                'total_kegiatan' => (int)$ek['total_kegiatan'],
                'join_status' => $joinStatus,
                'member_id' => $mem ? (int)$mem['id'] : null,
                'catatan_approval' => $mem['catatan_approval'] ?? '',
                'approved_at' => $mem['approved_at'] ?? null,
                'attendance_summary' => $att
            ];

            $available[] = $item;
            if ($joinStatus === 'approved') {
                $myEkskur[] = $item;
            }
        }

        json_response(200, true, 'OK', [
            'my_ekskur' => $myEkskur,
            'available' => $available,
            'academic_year_label' => ekskur_active_year_label()
        ]);
        break;

    case 'join':
        $in = get_input();
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        $catatan = trim((string)($in['catatan'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'Pilih ekskur terlebih dahulu.');

        $stmt = $pdo->prepare("SELECT * FROM acad_ekskur WHERE id = ? AND status = 1 LIMIT 1");
        $stmt->execute([$ekskurId]);
        $ekskur = $stmt->fetch();
        if (!$ekskur) json_response(404, false, 'Ekskur tidak ditemukan atau sudah tidak aktif.');

        // Check existing membership
        $chk = $pdo->prepare("SELECT * FROM acad_ekskur_members WHERE ekskur_id = ? AND student_id = ? LIMIT 1");
        $chk->execute([$ekskurId, $studentId]);
        $existing = $chk->fetch();

        if ($existing) {
            if ($existing['status'] === 'approved') {
                json_response(409, false, 'Kamu sudah terdaftar dan disetujui di ekskur ini.');
            }
            if ($existing['status'] === 'pending') {
                json_response(409, false, 'Permintaan join sudah terkirim dan sedang menunggu persetujuan pembina.');
            }
        }

        // Check quota availability
        $cntStmt = $pdo->prepare("SELECT COUNT(*) FROM acad_ekskur_members WHERE ekskur_id = ? AND status = 'approved'");
        $cntStmt->execute([$ekskurId]);
        $terpakai = (int)$cntStmt->fetchColumn();
        if ($terpakai >= (int)$ekskur['kuota']) {
            json_response(400, false, 'Kuota ekskur ini sudah penuh (' . $terpakai . '/' . (int)$ekskur['kuota'] . ').');
        }

        if ($existing && $existing['status'] === 'rejected') {
            $upd = $pdo->prepare("
                UPDATE acad_ekskur_members
                SET status = 'pending', catatan_daftar = ?, catatan_approval = NULL, approved_by = NULL, approved_at = NULL, created_at = NOW()
                WHERE id = ?
            ");
            $upd->execute([$catatan !== '' ? $catatan : null, (int)$existing['id']]);
        } else {
            $ins = $pdo->prepare("
                INSERT INTO acad_ekskur_members (academic_year_id, ekskur_id, student_id, status, catatan_daftar)
                VALUES (?, ?, ?, 'pending', ?)
            ");
            $ins->execute([
                (int)($ekskur['academic_year_id'] ?: $ayId),
                $ekskurId,
                $studentId,
                $catatan !== '' ? $catatan : null
            ]);
        }

        json_response(200, true, 'Permintaan join berhasil dikirim. Menunggu approval dari pembina.');
        break;

    case 'cancel':
        $in = get_input();
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        if ($ekskurId <= 0) json_response(400, false, 'ID ekskur tidak valid.');

        $stmt = $pdo->prepare("DELETE FROM acad_ekskur_members WHERE ekskur_id = ? AND student_id = ? AND status = 'pending'");
        $stmt->execute([$ekskurId, $studentId]);
        if ($stmt->rowCount() === 0) {
            json_response(400, false, 'Permintaan pending tidak ditemukan atau sudah diproses.');
        }
        json_response(200, true, 'Pengajuan join ekskur dibatalkan.');
        break;

    case 'detail':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');

        // Verify approved membership (matching same NIS across semesters)
        $chk = $pdo->prepare("
            SELECT m.*, e.nama_ekskur, e.kuota, e.hari, e.jam, e.lokasi, e.deskripsi, e.academic_year_id AS ekskur_ay_id,
                   u.nama_lengkap AS pembina_nama
            FROM acad_ekskur_members m
            JOIN acad_ekskur e ON e.id = m.ekskur_id
            LEFT JOIN users u ON u.id = e.pembina_user_id
            WHERE m.ekskur_id = ? AND m.student_id IN ($stuPh) AND m.status = 'approved'
            ORDER BY (m.student_id = ?) DESC, m.id DESC
            LIMIT 1
        ");
        $chk->execute(array_merge([$ekskurId], $studentIds, [$studentId]));
        $membership = $chk->fetch();
        if (!$membership) {
            json_response(403, false, 'Data keaktifan hanya tersedia untuk ekskur yang sudah disetujui pembina.');
        }
        $memberStudentId = (int)$membership['student_id'];

        // Fetch all journals for this ekskur joined with this student's attendance & mentor note
        $stmtJ = $pdo->prepare("
            SELECT j.id, j.tanggal, j.judul_kegiatan, j.catatan AS catatan_kegiatan, j.foto_path,
                   a.status AS status_hadir, a.catatan_pembina
            FROM acad_ekskur_journals j
            LEFT JOIN acad_ekskur_attendance a ON a.journal_id = j.id AND a.student_id = ?
            WHERE j.ekskur_id = ?
            ORDER BY j.tanggal DESC, j.id DESC
        ");
        $stmtJ->execute([$memberStudentId, $ekskurId]);
        $activities = $stmtJ->fetchAll();

        $h = 0; $i = 0; $s = 0; $aCnt = 0;
        foreach ($activities as &$act) {
            $st = strtoupper((string)($act['status_hadir'] ?? ''));
            if ($st === 'H') $h++;
            elseif ($st === 'I') $i++;
            elseif ($st === 'S') $s++;
            elseif ($st === 'A') $aCnt++;
            $act['id'] = (int)$act['id'];
            $act['status_hadir'] = $st !== '' ? $st : '-';
            $act['catatan_kegiatan'] = $act['catatan_kegiatan'] ?? '';
            $act['foto_path'] = $act['foto_path'] ?? '';
            $act['catatan_pembina'] = $act['catatan_pembina'] ?? '';
        }
        unset($act);

        $totalAct = count($activities);
        $pct = $totalAct > 0 ? round(($h / $totalAct) * 100, 1) : 0;

        // Fetch student's semester grades for this ekskur across matching academic years / student IDs
        $ekAyId = (int)($membership['ekskur_ay_id'] ?? 0);
        $gradeYearIds = array_values(array_unique(array_filter(array_merge(
            ekskur_same_school_year_ids($pdo, $ayId),
            $ekAyId > 0 ? ekskur_same_school_year_ids($pdo, $ekAyId) : []
        ))));
        if (empty($gradeYearIds)) $gradeYearIds = [$ayId];
        $gPh = implode(',', array_fill(0, count($gradeYearIds), '?'));
        $stGr = $pdo->prepare("
            SELECT semester, skor, deskripsi, updated_at
            FROM acad_ekskur_grades
            WHERE academic_year_id IN ($gPh) AND ekskur_id = ? AND student_id IN ($stuPh)
            ORDER BY FIELD(semester, 'Ganjil', 'Genap'), updated_at DESC
        ");
        $stGr->execute(array_merge($gradeYearIds, [$ekskurId], $studentIds));
        $grades = [];
        $seenSem = [];
        foreach ($stGr->fetchAll(PDO::FETCH_ASSOC) as $gRow) {
            if (!isset($seenSem[$gRow['semester']])) {
                $seenSem[$gRow['semester']] = true;
                $grades[] = $gRow;
            }
        }

        json_response(200, true, 'OK', [
            'ekskur' => [
                'id' => $ekskurId,
                'nama_ekskur' => $membership['nama_ekskur'],
                'pembina_nama' => $membership['pembina_nama'] ?: 'Belum ditentukan',
                'hari' => $membership['hari'] ?? '',
                'jam' => $membership['jam'] ?? '',
                'lokasi' => $membership['lokasi'] ?? '',
                'deskripsi' => $membership['deskripsi'] ?? '',
                'approved_at' => $membership['approved_at']
            ],
            'summary' => [
                'total_kegiatan' => $totalAct,
                'hadir' => $h,
                'izin' => $i,
                'sakit' => $s,
                'alpha' => $aCnt,
                'persentase' => $pct
            ],
            'grades' => $grades,
            'activities' => $activities
        ]);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
