<?php
/**
 * WebApp Guru — Agenda Sekolah API
 * - Lihat Agenda Sekolah per bulan (semua bulan) + Rekapitulasi
 * - Guru Penanggung Jawab dapat Update Pelaksanaan (Dilaksanakan + Upload Dokumentasi + Catatan / Tidak Dilaksanakan + Alasan)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/agenda_helper.php';

$user = guru_auth();
$pdo = db();
agenda_ensure_schema($pdo);

$userId = (int)$user['user_id'];
$isAdmin = (($user['role'] ?? '') === 'superadmin');
$action = $_GET['action'] ?? 'list';

switch ($action) {
    case 'meta':
        json_response(200, true, 'OK', [
            'jenis' => agenda_list_jenis($pdo),
        ]);
        break;

    case 'list':
        $data = agenda_list_and_recap($pdo, [
            'tahun' => (int)($_GET['tahun'] ?? date('Y')),
            'bulan' => (int)($_GET['bulan'] ?? 0),
            'jenis_id' => (int)($_GET['jenis_id'] ?? 0),
            'status' => $_GET['status'] ?? '',
            'q' => $_GET['q'] ?? '',
        ]);
        foreach ($data['items'] as &$it) {
            $it['can_update_pelaksanaan'] = $isAdmin || ((int)$it['pj_user_id'] === $userId);
        }
        unset($it);
        $data['jenis'] = agenda_list_jenis($pdo);
        $data['current_user_id'] = $userId;
        json_response(200, true, 'OK', $data);
        break;

    case 'update_pelaksanaan':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = !empty($_POST) ? $_POST : get_input();
        $id = (int)($in['id'] ?? 0);
        $file = $_FILES['dokumentasi'] ?? null;
        $res = agenda_update_pelaksanaan($pdo, $id, $in, $file, $userId, $isAdmin);
        json_response($res['code'], $res['success'], $res['message']);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
