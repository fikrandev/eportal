<?php
/**
 * E-Curriculum Ketidakhadiran Guru API
 */
require_once __DIR__ . '/auth_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$user = acad_auth();
$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':
        listKetidakhadiran($user);
        break;
    case 'create':
        createKetidakhadiran($user);
        break;
    case 'guru_list':
    case 'teachers':
        getGuruList($user);
        break;
    case 'delete':
        deleteKetidakhadiran($user);
        break;
    case 'rekap':
        rekapKetidakhadiran($user);
        break;
    case 'update_status':
        updateStatusKetidakhadiran($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function getGuruList($user) {
    try {
        $stmt = db()->query("
            SELECT id, username, nama_lengkap 
            FROM users 
            WHERE role = 'guru' AND status = 1 
            ORDER BY nama_lengkap ASC
        ");
        json_response(200, true, 'Daftar guru dimuat.', $stmt->fetchAll(PDO::FETCH_ASSOC));
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function listKetidakhadiran($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : '';
        $canManage = in_array($user['role'], ['superadmin', 'admin']) || acad_can($user, 'ketidakhadiran_manage') || acad_can($user, 'kurikulum_manage');

        $where = "1=1";
        $params = [];

        if (!$canManage) {
            $where .= " AND k.guru_id = ?";
            $params[] = $user['user_id'];
        }

        if (!empty($tanggal_akhir)) {
            $where .= " AND k.tanggal BETWEEN ? AND ?";
            $params[] = $tanggal;
            $params[] = $tanggal_akhir;
        } else {
            $where .= " AND k.tanggal = ?";
            $params[] = $tanggal;
        }

        $stmt = db()->prepare("
            SELECT k.*, u.nama_lengkap as guru_nama
            FROM acad_ketidakhadiran k
            JOIN users u ON k.guru_id = u.id
            WHERE $where
            ORDER BY k.tanggal DESC, u.nama_lengkap ASC
        ");
        $stmt->execute($params);
        json_response(200, true, 'Data ketidakhadiran dimuat.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function createKetidakhadiran($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $guru_id = !empty($input['guru_id']) ? (int)$input['guru_id'] : $user['user_id'];
    if ($guru_id <= 0) {
        json_response(400, false, 'Guru wajib dipilih.');
    }

    $tanggal = isset($input['tanggal']) ? $input['tanggal'] : date('Y-m-d');
    $jenis = isset($input['jenis']) && in_array($input['jenis'], ['Izin', 'Sakit', 'Cuti', 'Tugas', 'Lainnya']) ? $input['jenis'] : 'Izin';
    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';

    $canManage = in_array($user['role'], ['superadmin', 'admin']) || acad_can($user, 'ketidakhadiran_manage') || acad_can($user, 'kurikulum_manage');
    $status = $canManage ? 'Approved' : 'Pending';
    if (!empty($input['status']) && in_array($input['status'], ['Approved', 'Pending', 'Rejected'])) {
        $status = $input['status'];
    }

    try {
        $stmt = db()->prepare("
            INSERT INTO acad_ketidakhadiran (guru_id, tanggal, jenis, catatan, status)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE jenis = VALUES(jenis), catatan = VALUES(catatan), status = VALUES(status)
        ");
        $stmt->execute([$guru_id, $tanggal, $jenis, $catatan, $status]);

        if ($status === 'Pending') {
            $admins = notif_resolve_module_managers('e-academic', (int)$user['user_id']);
            if (!empty($admins)) {
                $gName = $user['nama_lengkap'] ?? $user['username'] ?? 'Guru';
                notif_emit_safe([
                    'title' => '📝 Pengajuan Izin Guru',
                    'message' => "{$gName} mengajukan {$jenis} untuk tanggal {$tanggal}." . ($catatan ? "\nAlasan: {$catatan}" : ''),
                    'link_url' => 'modules/e-academic/#/ketidakhadiran',
                    'link_label' => 'Proses Pengajuan',
                    'source_module' => 'e-academic',
                    'send_modal' => 0,
                    'send_push' => 1
                ], $admins, [], (int)$user['user_id']);
            }
        } elseif ($guru_id && (int)$guru_id !== (int)$user['user_id']) {
            notif_emit_safe([
                'title' => "📌 Catatan {$jenis} ({$status})",
                'message' => "Admin Akademik mencatat status {$jenis} Anda untuk tanggal {$tanggal} sebagai {$status}." . ($catatan ? "\nCatatan: {$catatan}" : ''),
                'link_url' => 'guru/#/izin',
                'link_label' => 'Lihat Riwayat Izin',
                'source_module' => 'e-academic',
                'send_modal' => 1,
                'send_push' => 1
            ], [(int)$guru_id], [], (int)$user['user_id']);
        }
        json_response(201, true, 'Ketidakhadiran berhasil dicatat.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function deleteKetidakhadiran($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    try {
        $stmt = db()->prepare("DELETE FROM acad_ketidakhadiran WHERE id = ?");
        $stmt->execute([$id]);
        json_response(200, true, 'Data berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function rekapKetidakhadiran($user) {
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-01');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : date('Y-m-d');

        $stmt = db()->prepare("
            SELECT u.nama_lengkap as guru_nama, u.username as nik,
                   SUM(CASE WHEN k.jenis = 'Izin' THEN 1 ELSE 0 END) as izin,
                   SUM(CASE WHEN k.jenis = 'Sakit' THEN 1 ELSE 0 END) as sakit,
                   COUNT(*) as total
            FROM acad_ketidakhadiran k
            JOIN users u ON k.guru_id = u.id
            WHERE k.tanggal BETWEEN ? AND ?
            GROUP BY u.id, u.nama_lengkap, u.username
            ORDER BY u.nama_lengkap
        ");
        $stmt->execute([$tanggal, $tanggal_akhir]);
        json_response(200, true, 'Rekap ketidakhadiran dimuat.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function updateStatusKetidakhadiran($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    acad_require_admin($user);

    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $status = isset($input['status']) ? $input['status'] : '';

    if ($id <= 0) json_response(400, false, 'ID tidak valid.');
    if (!in_array($status, ['Approved', 'Rejected', 'Pending'])) {
        json_response(400, false, 'Status tidak valid. Gunakan: Approved, Rejected, atau Pending.');
    }

    try {
        $stOld = db()->prepare("SELECT guru_id, tanggal, jenis FROM acad_ketidakhadiran WHERE id = ? LIMIT 1");
        $stOld->execute([$id]);
        $rowK = $stOld->fetch(PDO::FETCH_ASSOC);

        $stmt = db()->prepare("UPDATE acad_ketidakhadiran SET status = ? WHERE id = ?");
        $stmt->execute([$status, $id]);

        if (!$rowK) {
            json_response(404, false, 'Data ketidakhadiran tidak ditemukan.');
        }

        $label = $status === 'Approved' ? 'disetujui' : ($status === 'Rejected' ? 'ditolak' : 'dikembalikan ke pending');
        if (!empty($rowK['guru_id'])) {
            $icon = $status === 'Approved' ? '✅' : ($status === 'Rejected' ? '❌' : '⏳');
            notif_emit_safe([
                'title' => "{$icon} Pengajuan Izin " . ucfirst($label),
                'message' => "Pengajuan {$rowK['jenis']} Anda pada tanggal {$rowK['tanggal']} telah {$label}.",
                'link_url' => 'guru/#/izin',
                'link_label' => 'Lihat Status Izin',
                'source_module' => 'e-academic',
                'send_modal' => 1,
                'send_push' => 1
            ], [(int)$rowK['guru_id']], [], (int)$user['user_id']);
        }
        json_response(200, true, "Pengajuan izin berhasil {$label}.");
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

