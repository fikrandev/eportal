<?php
/**
 * E-Absen Mapping API
 * Memetakan Data Guru/Karyawan di Web dengan PIN Mesin
 */
require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/auth_helper.php';

$user = acad_auth();
if ($user['role'] !== 'superadmin') {
    json_response(403, false, 'Akses ditolak.');
}

$action = isset($_GET['action']) ? $_GET['action'] : '';

if ($action === 'list') {
    try {
        $stmt = db()->query("
            SELECT u.id as user_id, u.nama_lengkap, u.username as nik, u.role, u.jabatan, m.mesin_pin 
            FROM users u
            LEFT JOIN absen_user_map m ON u.id = m.user_id
            WHERE u.status = 1 AND u.role IN ('guru', 'superadmin', 'user')
            ORDER BY u.nama_lengkap ASC
        ");
        json_response(200, true, 'Data pegawai dimuat.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else if ($action === 'save') {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    
    $input = get_input();
    $mappings = isset($input['mappings']) ? $input['mappings'] : [];
    
    if (empty($mappings)) {
        json_response(400, false, 'Tidak ada data untuk disimpan.');
    }
    
    try {
        // Validasi duplikat PIN (setelah normalisasi leading zero) di payload agar tidak bentrok antar guru
        $seenCleanPins = [];
        $normalized = [];
        foreach ($mappings as $m) {
            $user_id = (int)($m['user_id'] ?? 0);
            if ($user_id <= 0) continue;
            $pin = trim((string)($m['mesin_pin'] ?? ''));
            $cleanPin = ltrim($pin, '0');
            if ($pin !== '' && $cleanPin === '') {
                json_response(400, false, 'PIN mesin tidak boleh bernilai 0.');
            }
            if ($cleanPin !== '') {
                if (isset($seenCleanPins[$cleanPin])) {
                    json_response(400, false, "PIN mesin '{$pin}' duplikat (sama dengan PIN lain yang diinput). Setiap pegawai wajib memiliki PIN unik.");
                }
                $seenCleanPins[$cleanPin] = $user_id;
            }
            $normalized[] = ['user_id' => $user_id, 'mesin_pin' => $pin];
        }

        db()->beginTransaction();
        
        $stmtDel = db()->prepare("DELETE FROM absen_user_map WHERE user_id = ?");
        $stmtIns = db()->prepare("INSERT INTO absen_user_map (user_id, mesin_pin) VALUES (?, ?)");
        
        // Hapus mapping lama terlebih dahulu agar tukar PIN antar 2 pegawai tidak gagal kena UNIQUE KEY
        foreach ($normalized as $m) {
            $stmtDel->execute([$m['user_id']]);
        }
        foreach ($normalized as $m) {
            if ($m['mesin_pin'] !== '') {
                $stmtIns->execute([$m['user_id'], $m['mesin_pin']]);
            }
        }
        
        db()->commit();
        json_response(200, true, 'Mapping PIN Mesin berhasil disimpan.');
    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
} else {
    json_response(400, false, 'Action tidak valid.');
}
