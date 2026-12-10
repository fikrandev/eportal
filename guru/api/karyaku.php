<?php
/**
 * WebApp Guru — Karyaku (My Portofolio) API
 * - Tambah Karya Guru (Personal / Tim: pilih rekan guru atau siswa kelas -> nama), upload Image/PDF -> menunggu approval Admin
 * - Karya Tim yang sudah di-approve otomatis tampil di semua anggota tim
 * - Tab Approval Bimbingan: Pembina menyetujui / menolak karya murid bimbingannya
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/karyaku_helper.php';

$user = guru_auth();
$pdo = db();
karyaku_ensure_schema($pdo);

$userId = (int)$user['user_id'];
$userName = (string)($user['nama_lengkap'] ?? $user['username'] ?? 'Guru');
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
        json_response(200, true, 'OK', karyaku_list_students_by_class($pdo, $kelas));
        break;

    case 'list':
        $data = karyaku_list_for_guru($pdo, $userId);
        $data['jenis'] = karyaku_list_jenis($pdo);
        json_response(200, true, 'OK', $data);
        break;

    case 'create':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = !empty($_POST) ? $_POST : get_input();
        $file = $_FILES['lampiran'] ?? ($_FILES['file'] ?? null);
        $res = karyaku_create($pdo, 'guru', $userId, $in, $file);
        json_response($res['code'], $res['success'], $res['message'], $res['data'] ?? null);
        break;

    case 'approve':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $decision = trim((string)($in['status'] ?? 'approved'));
        $catatan = trim((string)($in['catatan_approval'] ?? ''));
        $res = karyaku_set_approval($pdo, $id, $decision, $userId, $userName, $catatan, false);
        json_response($res['code'], $res['success'], $res['message']);
        break;

    case 'delete':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID karya tidak valid.');
        $st = $pdo->prepare("SELECT * FROM acad_karyaku WHERE id = ? AND owner_type = 'guru' AND owner_id = ? LIMIT 1");
        $st->execute([$id, $userId]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) json_response(404, false, 'Karya tidak ditemukan atau bukan milik Anda.');
        if ($row['status'] === 'approved') json_response(400, false, 'Karya yang sudah disetujui tidak dapat dihapus.');
        if (!empty($row['file_path'])) safe_unlink_in_dir($row['file_path'], 'uploads');
        $pdo->prepare("DELETE FROM acad_karyaku_members WHERE karyaku_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM acad_karyaku WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Karya berhasil dihapus.');
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
