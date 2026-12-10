<?php
/**
 * WebApp Murid — Karyaku (My Portofolio) API
 * - Tambah Karya (Personal / Tim: pilih kelas >> pilih nama), pilih Guru Pembina, upload Image/PDF -> menunggu approval Pembina
 * - Karya Tim yang sudah di-approve otomatis tampil di semua anggota tim
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/karyaku_helper.php';

$student = siswa_auth();
$pdo = db();
karyaku_ensure_schema($pdo);

$studentId = (int)$student['id'];
$action = $_GET['action'] ?? 'list';

switch ($action) {
    case 'meta':
        json_response(200, true, 'OK', [
            'jenis' => karyaku_list_jenis($pdo),
            'teachers' => karyaku_list_teachers($pdo),
            'classes' => karyaku_list_classes($pdo),
        ]);
        break;

    case 'students':
        $kelas = trim((string)($_GET['kelas'] ?? ''));
        $list = karyaku_list_students_by_class($pdo, $kelas);
        // Exclude current student from selectable team members
        $list = array_values(array_filter($list, static fn($s) => (int)$s['id'] !== $studentId));
        json_response(200, true, 'OK', $list);
        break;

    case 'list':
        $items = karyaku_list_for_student($pdo, $studentId);
        json_response(200, true, 'OK', [
            'items' => $items,
            'jenis' => karyaku_list_jenis($pdo),
        ]);
        break;

    case 'create':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = !empty($_POST) ? $_POST : get_input();
        $file = $_FILES['lampiran'] ?? ($_FILES['file'] ?? null);
        $res = karyaku_create($pdo, 'student', $studentId, $in, $file);
        json_response($res['code'], $res['success'], $res['message'], $res['data'] ?? null);
        break;

    case 'delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID karya tidak valid.');
        $st = $pdo->prepare("SELECT * FROM acad_karyaku WHERE id = ? AND owner_type = 'student' AND owner_id = ? LIMIT 1");
        $st->execute([$id, $studentId]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) json_response(404, false, 'Karya tidak ditemukan atau bukan milik Anda.');
        if ($row['status'] === 'approved') json_response(400, false, 'Karya yang sudah disetujui pembina tidak dapat dihapus.');
        if (!empty($row['file_path'])) safe_unlink_in_dir($row['file_path'], 'uploads');
        $pdo->prepare("DELETE FROM acad_karyaku_members WHERE karyaku_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM acad_karyaku WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Karya berhasil dihapus.');
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
