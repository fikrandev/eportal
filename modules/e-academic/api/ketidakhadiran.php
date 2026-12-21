<?php
/**
 * E-Curriculum Ketidakhadiran Guru API
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/module_rbac.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$user = acad_auth();
$rbac = module_rbac_resolve('e-academic', $user);
$action = isset($_GET['action']) ? $_GET['action'] : '';

if (in_array($action, ['list', 'guru_list', 'teachers', 'rekap', 'guru_schedule_by_date'], true)) {
    module_rbac_require_view($rbac, 'ketidakhadiran');
} elseif (in_array($action, ['create', 'delete'], true)) {
    module_rbac_require_edit($rbac, 'ketidakhadiran');
} elseif ($action === 'update_status') {
    acad_require_admin($user);
}

switch ($action) {
    case 'list':
        listKetidakhadiran($user, $rbac);
        break;
    case 'create':
        createKetidakhadiran($user, $rbac);
        break;
    case 'guru_list':
    case 'teachers':
        getGuruList($user);
        break;
    case 'guru_schedule_by_date':
        getGuruScheduleByDate($user);
        break;
    case 'delete':
        deleteKetidakhadiran($user, $rbac);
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

function getGuruScheduleByDate($user) {
    $guruId = isset($_GET['guru_id']) ? (int)$_GET['guru_id'] : (int)$user['user_id'];
    $tanggal = isset($_GET['tanggal']) ? trim((string)$_GET['tanggal']) : date('Y-m-d');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) $tanggal = date('Y-m-d');

    $dayMap = ['Monday' => 'Senin', 'Tuesday' => 'Selasa', 'Wednesday' => 'Rabu', 'Thursday' => 'Kamis', 'Friday' => 'Jumat', 'Saturday' => 'Sabtu', 'Sunday' => 'Minggu'];
    $hari = $dayMap[date('l', strtotime($tanggal))] ?? 'Senin';

    try {
        $stU = db()->prepare("SELECT username, kode_guru, nama_lengkap FROM users WHERE id = ? LIMIT 1");
        $stU->execute([$guruId]);
        $uRow = $stU->fetch(PDO::FETCH_ASSOC);
        $slots = [];
        if ($uRow) {
            $stJ = db()->prepare("
                SELECT DISTINCT jb.jam_ke, jb.nama_jam, k.nama_kelas, m.nama_mapel
                FROM sch_jadwal j
                JOIN sch_distribusi d ON j.distribusi_id = d.id
                JOIN sch_guru sg ON d.guru_id = sg.id
                JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                LEFT JOIN sch_kelas k ON d.kelas_id = k.id
                LEFT JOIN sch_mapel m ON d.mapel_id = m.id
                WHERE jb.hari = ?
                  AND (sg.kode_guru = ? OR (sg.singkatan IS NOT NULL AND sg.singkatan <> '' AND sg.singkatan = ?))
                ORDER BY jb.jam_ke ASC
            ");
            $stJ->execute([$hari, (string)($uRow['username'] ?? ''), (string)($uRow['kode_guru'] ?? '')]);
            $slots = $stJ->fetchAll(PDO::FETCH_ASSOC);
        }
        $allDaySlots = db()->prepare("SELECT jam_ke, nama_jam, tipe FROM sch_jam_belajar WHERE hari = ? AND tipe = 'Pembelajaran' ORDER BY jam_ke ASC");
        $allDaySlots->execute([$hari]);
        json_response(200, true, 'OK', [
            'hari' => $hari,
            'teacher_slots' => $slots,
            'all_slots' => $allDaySlots->fetchAll(PDO::FETCH_ASSOC),
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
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

function ensureKetidakhadiranJamCols() {
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        $cols = [];
        foreach (db()->query("SHOW COLUMNS FROM acad_ketidakhadiran")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $cols[$c['Field']] = true;
        }
        if (empty($cols['izin_jam_mode'])) {
            db()->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN izin_jam_mode VARCHAR(20) NOT NULL DEFAULT 'all' AFTER jenis");
        }
        if (empty($cols['izin_jam_list'])) {
            db()->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN izin_jam_list VARCHAR(255) NULL DEFAULT NULL AFTER izin_jam_mode");
        }
    } catch (Exception $e) {}
}

function listKetidakhadiran($user, $rbac = null) {
    ensureKetidakhadiranJamCols();
    try {
        $tanggal = isset($_GET['tanggal']) ? $_GET['tanggal'] : date('Y-m-d');
        $tanggal_akhir = isset($_GET['tanggal_akhir']) ? $_GET['tanggal_akhir'] : '';
        $scope = $rbac ? module_rbac_scope($rbac, 'ketidakhadiran') : 'all';
        $canManage = ($scope === 'all') || in_array($user['role'], ['superadmin', 'admin']) || acad_can($user, 'ketidakhadiran_manage') || acad_can($user, 'kurikulum_manage');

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

function createKetidakhadiran($user, $rbac = null) {
    ensureKetidakhadiranJamCols();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_input();
    $canManage = in_array($user['role'], ['superadmin', 'admin']) || ($rbac && module_rbac_scope($rbac, 'ketidakhadiran') === 'all') || acad_can($user, 'ketidakhadiran_manage') || acad_can($user, 'kurikulum_manage');
    $guru_id = ($canManage && !empty($input['guru_id'])) ? (int)$input['guru_id'] : (int)$user['user_id'];
    if ($guru_id <= 0) {
        json_response(400, false, 'Guru wajib dipilih.');
    }

    $tanggal = isset($input['tanggal']) ? $input['tanggal'] : date('Y-m-d');
    $jenis = isset($input['jenis']) && in_array($input['jenis'], ['Izin', 'Sakit', 'Cuti', 'Tugas', 'Lainnya']) ? $input['jenis'] : 'Izin';
    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';
    $jamMode = (isset($input['izin_jam_mode']) && $input['izin_jam_mode'] === 'selected') ? 'selected' : 'all';
    $jamRaw = $input['izin_jam_list'] ?? [];
    $jamNums = [];
    if (is_array($jamRaw)) {
        foreach ($jamRaw as $jn) {
            $n = (int)$jn;
            if ($n > 0 && $n <= 20) $jamNums[$n] = $n;
        }
    } elseif (is_string($jamRaw) && trim($jamRaw) !== '') {
        foreach (preg_split('/[,;\s]+/', $jamRaw) as $p) {
            $n = (int)$p;
            if ($n > 0 && $n <= 20) $jamNums[$n] = $n;
        }
    }
    ksort($jamNums, SORT_NUMERIC);
    $jamListStr = ($jamMode === 'selected' && !empty($jamNums)) ? implode(',', array_values($jamNums)) : null;
    if ($jamMode === 'selected' && $jamListStr === null) {
        json_response(400, false, 'Pilih minimal satu Jam Belajar yang ditinggalkan.');
    }

    $status = $canManage ? 'Approved' : 'Pending';
    if ($canManage && !empty($input['status']) && in_array($input['status'], ['Approved', 'Pending', 'Rejected'], true)) {
        $status = $input['status'];
    }

    try {
        $stmt = db()->prepare("
            INSERT INTO acad_ketidakhadiran (guru_id, tanggal, jenis, izin_jam_mode, izin_jam_list, catatan, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE jenis = VALUES(jenis), izin_jam_mode = VALUES(izin_jam_mode), izin_jam_list = VALUES(izin_jam_list), catatan = VALUES(catatan), status = VALUES(status)
        ");
        $stmt->execute([$guru_id, $tanggal, $jenis, $jamMode, $jamListStr, $catatan, $status]);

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

function deleteKetidakhadiran($user, $rbac = null) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    $canManage = in_array($user['role'], ['superadmin', 'admin']) || ($rbac && module_rbac_scope($rbac, 'ketidakhadiran') === 'all') || acad_can($user, 'ketidakhadiran_manage') || acad_can($user, 'kurikulum_manage');
    try {
        $st = db()->prepare("SELECT guru_id, status FROM acad_ketidakhadiran WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            json_response(404, false, 'Data tidak ditemukan.');
        }
        if (!$canManage && ((int)$row['guru_id'] !== (int)$user['user_id'] || ($row['status'] ?? '') !== 'Pending')) {
            json_response(403, false, 'Anda hanya dapat menghapus pengajuan milik sendiri yang masih Pending.');
        }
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
                   SUM(CASE WHEN k.jenis = 'Cuti' THEN 1 ELSE 0 END) as cuti,
                   SUM(CASE WHEN k.jenis = 'Tugas' THEN 1 ELSE 0 END) as tugas,
                   SUM(CASE WHEN k.jenis = 'Lainnya' THEN 1 ELSE 0 END) as lainnya,
                   COUNT(*) as total
            FROM acad_ketidakhadiran k
            JOIN users u ON k.guru_id = u.id
            WHERE k.tanggal BETWEEN ? AND ?
              AND COALESCE(k.status, 'Approved') <> 'Rejected'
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

