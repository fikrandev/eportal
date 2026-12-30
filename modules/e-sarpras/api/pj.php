<?php
/**
 * E-Sarpras Penanggung Jawab (PJ) API
 */
require_once __DIR__ . '/../../../api/config.php';

require_once __DIR__ . '/auth_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$action = $_GET['action'] ?? '';
switch ($action) {
    case 'list': listPj(); break;
    case 'get': getPj(); break;
    case 'create': createPj(); break;
    case 'update': updatePj(); break;
    case 'delete': deletePj(); break;
    case 'guru_list': getGuruList(); break;
    case 'my_rooms': getMyRooms(); break;
    default: json_response(400, false, 'Invalid action');
}

function pj_ensure_multi_role_schema() {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $pdo = db();
        $indexes = $pdo->query("SHOW INDEX FROM sarpras_pj WHERE Column_name = 'user_id'")->fetchAll(PDO::FETCH_ASSOC);
        $hasNonUnique = false;
        $uniqueNames = [];
        foreach ($indexes as $idx) {
            if ((int)($idx['Non_unique'] ?? 1) === 0 && strtoupper((string)$idx['Key_name']) !== 'PRIMARY') {
                $uniqueNames[$idx['Key_name']] = true;
            } else {
                $hasNonUnique = true;
            }
        }
        foreach (array_keys($uniqueNames) as $keyName) {
            $safeKey = preg_replace('/[^A-Za-z0-9_]/', '', (string)$keyName);
            if ($safeKey !== '') {
                $pdo->exec("ALTER TABLE `sarpras_pj` DROP INDEX `{$safeKey}`");
            }
        }
        if (!$hasNonUnique) {
            $pdo->exec("ALTER TABLE `sarpras_pj` ADD INDEX `idx_pj_user_id` (`user_id`)");
        }
    } catch (Exception $e) {}
}

function pj_parse_ruang_ids($d) {
    $ids = [];
    if (isset($d['ruang_ids'])) {
        $raw = $d['ruang_ids'];
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : explode(',', $raw);
        }
        if (is_array($raw)) {
            foreach ($raw as $v) {
                $iv = (int)$v;
                if ($iv > 0) $ids[$iv] = $iv;
            }
        }
    }
    if (empty($ids) && !empty($d['ruang_id'])) {
        $iv = (int)$d['ruang_id'];
        if ($iv > 0) $ids[$iv] = $iv;
    }
    return array_values($ids);
}

function getMyRooms() {
    $user = sp_auth();
    if (empty($user['scoped_ruang_ids'])) {
        json_response(200, true, 'OK', []);
    }
    
    $ids = implode(',', array_map('intval', $user['scoped_ruang_ids']));
    $stmt = db()->query("SELECT r.id, r.nama, r.kode_ruang, b.nama as bangunan_nama FROM ruang r JOIN bangunan b ON r.bangunan_id=b.id WHERE r.id IN ($ids) ORDER BY r.nama ASC");
    json_response(200, true, 'OK', $stmt->fetchAll(PDO::FETCH_ASSOC));
}

function getGuruList() {
    sp_auth();
    $stmt = db()->query("SELECT id, username as nip, nama_lengkap, COALESCE(NULLIF(TRIM(jabatan), ''), NULLIF(TRIM(tupoksi), ''), '') as jabatan, tupoksi FROM users WHERE role NOT IN ('siswa','orangtua') AND status=1 ORDER BY nama_lengkap ASC");
    json_response(200, true, 'OK', $stmt->fetchAll(PDO::FETCH_ASSOC));
}

function listPj() {
    sp_auth();
    pj_ensure_multi_role_schema();
    $bangunan_id = (int)($_GET['bangunan_id'] ?? 0);
    $where = $bangunan_id > 0 ? "WHERE p.bangunan_id = $bangunan_id" : "WHERE 1=1";
    
    $stmt = db()->query("
        SELECT p.*, b.nama as bangunan_nama, t.nama as tanah_nama, t.id as tanah_id,
        (SELECT COUNT(*) FROM ruang WHERE pj_id=p.id) as jumlah_ruang,
        (SELECT GROUP_CONCAT(r2.nama ORDER BY r2.nama ASC SEPARATOR ', ') FROM ruang r2 WHERE r2.pj_id=p.id) as ruang_names
        FROM sarpras_pj p 
        LEFT JOIN users u ON p.user_id = u.id
        LEFT JOIN bangunan b ON p.bangunan_id=b.id 
        LEFT JOIN tanah t ON b.tanah_id=t.id 
        $where AND (p.user_id IS NULL OR u.status = 1) ORDER BY p.nama ASC, p.id ASC
    ");
    json_response(200, true, 'OK', $stmt->fetchAll());
}

function getPj() {
    sp_auth();
    $id = (int)($_GET['id'] ?? 0);
    if ($id <= 0) json_response(400, false, 'ID tidak valid');
    $stmt = db()->prepare("SELECT p.*, b.nama as bangunan_nama, t.nama as tanah_nama, t.id as tanah_id,
        (SELECT id FROM ruang WHERE pj_id=p.id ORDER BY nama ASC LIMIT 1) as ruang_id,
        (SELECT nama FROM ruang WHERE pj_id=p.id ORDER BY nama ASC LIMIT 1) as ruang_nama
        FROM sarpras_pj p LEFT JOIN bangunan b ON p.bangunan_id=b.id LEFT JOIN tanah t ON b.tanah_id=t.id WHERE p.id=?");
    $stmt->execute([$id]); $data = $stmt->fetch();
    if (!$data) json_response(404, false, 'Tidak ditemukan');

    $stRooms = db()->prepare("SELECT r.id, r.nama, r.jenis_ruang, b.nama as bangunan_nama FROM ruang r LEFT JOIN bangunan b ON r.bangunan_id=b.id WHERE r.pj_id=? ORDER BY r.nama ASC");
    $stRooms->execute([$id]);
    $assignedRooms = $stRooms->fetchAll(PDO::FETCH_ASSOC);
    $data['ruang_list'] = $assignedRooms;
    $data['ruang_ids'] = array_map(fn($r) => (int)$r['id'], $assignedRooms);

    json_response(200, true, 'OK', $data);
}

function createPj() {
    $user = sp_auth(); sp_require_any($user, ['ruang_manage', 'referensi_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    pj_ensure_multi_role_schema();
    $d = get_input();
    $bangunan_id = !empty($d['bangunan_id']) ? (int)$d['bangunan_id'] : null;
    $nama = sanitize($d['nama'] ?? '');
    
    if (!$nama) json_response(400, false, 'Wajib isi nama PJ');
    $pjUserId = !empty($d['user_id']) ? (int)$d['user_id'] : null;
    if ($pjUserId !== null) {
        $stmtChkU = db()->prepare("SELECT id FROM users WHERE id = ? AND status = 1 LIMIT 1");
        $stmtChkU->execute([$pjUserId]);
        if (!$stmtChkU->fetchColumn()) {
            json_response(400, false, 'Akun guru/PTK yang dipilih tidak aktif.');
        }
    }
    $ruangIds = pj_parse_ruang_ids($d);
    try {
        db()->beginTransaction();
        $stmt = db()->prepare("INSERT INTO sarpras_pj (bangunan_id, nama, nip, keterangan, user_id) VALUES (?,?,?,?,?)");
        $stmt->execute([$bangunan_id, $nama, sanitize($d['nip']??''), sanitize($d['keterangan']??''), $pjUserId]);
        $pj_id = db()->lastInsertId();
        
        if (!empty($ruangIds)) {
            $updR = db()->prepare("UPDATE ruang SET pj_id=? WHERE id=?");
            foreach ($ruangIds as $rid) {
                $updR->execute([$pj_id, $rid]);
            }
        }
        
        db()->commit();
        if (!empty($d['user_id'])) {
            notif_emit_safe([
                'title' => '🏛️ Penugasan PJ Ruangan / Sarpras',
                'message' => "Anda ditunjuk sebagai Penanggung Jawab (PJ) Sarpras atas nama {$nama}.",
                'link_url' => 'modules/e-sarpras/',
                'link_label' => 'Buka E-Sarpras',
                'source_module' => 'e-sarpras',
                'send_modal' => 1,
                'send_push' => 1,
                'push_portal' => 'guru'
            ], [(int)$d['user_id']], [], (int)($user['user_id'] ?? 0) ?: null);
        }
        json_response(201, true, 'Penanggung Jawab berhasil ditambahkan', ['id' => $pj_id]);
    } catch (PDOException $e) {
        if(db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Error: '.$e->getMessage());
    }
}

function updatePj() {
    $user = sp_auth(); sp_require_any($user, ['ruang_manage', 'referensi_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    pj_ensure_multi_role_schema();
    $d = get_input(); $id = (int)($d['id'] ?? 0);
    if ($id <= 0) json_response(400, false, 'ID tidak valid');
    
    $pjUserId = array_key_exists('user_id', $d) ? (!empty($d['user_id']) ? (int)$d['user_id'] : null) : false;
    try {
        db()->beginTransaction();
        if ($pjUserId !== false) {
            $stmt = db()->prepare("UPDATE sarpras_pj SET bangunan_id=?, nama=?, nip=?, keterangan=?, user_id=? WHERE id=?");
            $stmt->execute([
                !empty($d['bangunan_id']) ? (int)$d['bangunan_id'] : null,
                sanitize($d['nama'] ?? ''),
                sanitize($d['nip'] ?? ''),
                sanitize($d['keterangan'] ?? ''),
                $pjUserId,
                $id
            ]);
        } else {
            $stmt = db()->prepare("UPDATE sarpras_pj SET bangunan_id=?, nama=?, nip=?, keterangan=? WHERE id=?");
            $stmt->execute([
                !empty($d['bangunan_id']) ? (int)$d['bangunan_id'] : null,
                sanitize($d['nama'] ?? ''),
                sanitize($d['nip'] ?? ''),
                sanitize($d['keterangan'] ?? ''),
                $id
            ]);
        }
        
        // Handle multi-room or single-room assignment
        if (array_key_exists('ruang_ids', $d) || array_key_exists('ruang_id', $d)) {
            $ruangIds = pj_parse_ruang_ids($d);
            db()->prepare("UPDATE ruang SET pj_id=NULL WHERE pj_id=?")->execute([$id]);
            if (!empty($ruangIds)) {
                $updR = db()->prepare("UPDATE ruang SET pj_id=? WHERE id=?");
                foreach ($ruangIds as $rid) {
                    $updR->execute([$id, $rid]);
                }
            }
        }
        
        db()->commit();
        json_response(200, true, 'Penanggung Jawab berhasil diperbarui');
    } catch (PDOException $e) {
        if(db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Error: '.$e->getMessage());
    }
}

function deletePj() {
    $user = sp_auth(); sp_require_any($user, ['ruang_manage', 'referensi_manage'], 'Akses ditolak');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed');
    $d = get_input(); $id = (int)($d['id'] ?? 0);
    try { db()->prepare("DELETE FROM sarpras_pj WHERE id=?")->execute([$id]); json_response(200, true, 'Penanggung Jawab dihapus'); }
    catch (PDOException $e) { json_response(500, false, 'Error: '.$e->getMessage()); }
}
