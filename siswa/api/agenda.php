<?php
/**
 * WebApp Murid — Agenda Sekolah API (Read-Only)
 * Menampilkan Agenda Sekolah per bulan (semua bulan) + status pelaksanaan & dokumentasi
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/agenda_helper.php';

$student = siswa_auth();
$pdo = db();
agenda_ensure_schema($pdo);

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
        $data['jenis'] = agenda_list_jenis($pdo);
        json_response(200, true, 'OK', $data);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
