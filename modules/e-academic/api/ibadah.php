<?php
/**
 * E-Academic — Laporan Ibadah API (PTK & Murid)
 * Menyediakan:
 * - Data Ibadah (Log harian detail: Sholat 5 waktu + lokasi Masjid/Rumah, Tilawah, Dzikir, Tadabbur)
 * - Rekap Ibadah (Agregat per orang dalam rentang tanggal)
 * - Matrix Ibadah (Grid tanggal x nama)
 * - Filter berdasarkan rentang tanggal, nama/NIS, tipe (Semua / Murid / PTK), dan kelas
 * - Mendukung RBAC scope (all | homeroom | self)
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/ibadah_helper.php';

$user = acad_auth();
$pdo = db();
ibadah_ensure_schema($pdo);

$rbac = $user['rbac'] ?? [];
$action = $_GET['action'] ?? 'report';

switch ($action) {
    case 'report':
        module_rbac_require_view($rbac, 'laporan_ibadah');
        $scope = module_rbac_scope($rbac, 'laporan_ibadah');
        $allowedClasses = ($scope === 'homeroom')
            ? array_values(array_unique(array_filter(array_map('trim', $rbac['homeroom_classes'] ?? []))))
            : [];

        $report = ibadah_build_academic_report($pdo, [
            'tanggal_awal' => $_GET['tanggal_awal'] ?? date('Y-m-01'),
            'tanggal_akhir' => $_GET['tanggal_akhir'] ?? date('Y-m-d'),
            'tipe' => $_GET['tipe'] ?? 'all',
            'kelas' => $_GET['kelas'] ?? '',
            'q' => $_GET['q'] ?? '',
            'scope' => $scope,
            'allowed_classes' => $allowedClasses,
            'self_user_id' => (int)$user['user_id'],
        ]);

        json_response(200, true, 'OK', $report);
        break;

    case 'annisa_report':
        if (!module_rbac_can_view($rbac, 'laporan_annisa') && !module_rbac_can_view($rbac, 'laporan_ibadah')) {
            json_response(403, false, 'Akses ditolak.');
        }
        $scope = module_rbac_can_view($rbac, 'laporan_annisa')
            ? module_rbac_scope($rbac, 'laporan_annisa')
            : module_rbac_scope($rbac, 'laporan_ibadah');
        $allowedClasses = ($scope === 'homeroom')
            ? array_values(array_unique(array_filter(array_map('trim', $rbac['homeroom_classes'] ?? []))))
            : [];

        $report = ibadah_build_annisa_report($pdo, [
            'tanggal_awal' => $_GET['tanggal_awal'] ?? date('Y-m-01'),
            'tanggal_akhir' => $_GET['tanggal_akhir'] ?? date('Y-m-d'),
            'tipe' => $_GET['tipe'] ?? 'all',
            'kelas' => $_GET['kelas'] ?? '',
            'q' => $_GET['q'] ?? '',
            'scope' => $scope,
            'allowed_classes' => $allowedClasses,
            'self_user_id' => (int)$user['user_id'],
        ]);

        json_response(200, true, 'OK', $report);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
