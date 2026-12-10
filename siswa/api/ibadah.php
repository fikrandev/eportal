<?php
/**
 * WebApp Murid — Checklist Ibadah Harian API
 * - Sholat 5 Waktu (Subuh, Dzuhur, Ashar, Maghrib, Isya) dengan lokasi otomatis (L: Masjid, P: Rumah) yang bisa diubah
 * - Amalan Harian: Tilawah, Dzikir, Tadabbur
 * - Ringkasan bulan berjalan & riwayat 14 hari terakhir
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/ibadah_helper.php';

$student = siswa_auth();
$pdo = db();

try {
    ibadah_ensure_schema($pdo);

    $studentId = (int)$student['id'];
    $gender = ibadah_normalize_gender($student['jenis_kelamin'] ?? 'L');
    $action = $_GET['action'] ?? ($_SERVER['REQUEST_METHOD'] === 'POST' ? 'save' : 'get');

    switch ($action) {
        case 'get':
            $tanggal = ibadah_normalize_date($_GET['tanggal'] ?? date('Y-m-d'));
            $data = ibadah_get_actor_dashboard($pdo, 'student', $studentId, $tanggal, $gender);
            json_response(200, true, 'OK', $data);
            break;

        case 'save':
            if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
                json_response(405, false, 'Method tidak diizinkan.');
            }
            $input = get_input();
            $data = ibadah_save_entry($pdo, 'student', $studentId, $gender, is_array($input) ? $input : []);
            json_response(200, true, 'Checklist ibadah berhasil disimpan.', $data);
            break;

        default:
            json_response(400, false, 'Action tidak dikenal.');
    }
} catch (Throwable $e) {
    json_response(500, false, 'Gagal memproses checklist ibadah: ' . $e->getMessage());
}
