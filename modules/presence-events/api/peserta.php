<?php
/**
 * Presence Events (THE EVENTS) — Peserta Kegiatan Login & Undangan QR API
 */

require_once __DIR__ . '/schema_helper.php';

$pdo = db();
pe_ensure_schema($pdo);

$action = $_GET['action'] ?? 'invitations';

switch ($action) {
    case 'login':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        $in = get_input();
        $username = trim((string)($in['username'] ?? ''));
        $password = trim((string)($in['password'] ?? ''));

        if ($username === '' || $password === '') {
            json_response(400, false, 'Username dan password wajib diisi.');
        }

        $cleanUser = str_replace('-', '', $username);
        $cleanPass = str_replace('-', '', $password);
        $stmt = $pdo->prepare("SELECT * FROM pe_participants WHERE LOWER(username) = LOWER(?) OR LOWER(REPLACE(username, '-', '')) = LOWER(?) LIMIT 1");
        $stmt->execute([$username, $cleanUser]);
        $row = $stmt->fetch();

        $valid = false;
        if ($row) {
            if (!empty($row['password_hash']) && (password_verify($password, $row['password_hash']) || password_verify($cleanPass, $row['password_hash']))) {
                $valid = true;
            } elseif (strcasecmp($password, (string)$row['password_plain']) === 0 || strcasecmp($cleanPass, str_replace('-', '', (string)$row['password_plain'])) === 0) {
                $valid = true;
            }
        }

        if (!$valid) {
            json_response(401, false, 'Username atau password peserta tidak sesuai.');
        }

        $token = pe_sign_token([
            'type' => 'peserta',
            'id' => (int)$row['id'],
            'username' => $row['username']
        ], 86400 * 30);

        json_response(200, true, 'Login berhasil.', [
            'token' => $token,
            'peserta' => [
                'id' => (int)$row['id'],
                'nama' => $row['nama'],
                'jabatan' => $row['jabatan'],
                'asal_unit' => $row['asal_unit'],
                'kode_unit' => $row['kode_unit'],
                'berlaku_untuk' => $row['berlaku_untuk'],
                'username' => $row['username']
            ]
        ]);
        break;

    case 'invitations':
        $peserta = pe_auth_peserta();
        $stmt = $pdo->prepare("
            SELECT i.id, i.event_id, i.qr_token, i.attended, i.scan_count, i.attended_at,
                   e.nama_acara, e.penyelenggara, e.tanggal, e.jam, e.tempat
            FROM pe_invitations i
            JOIN pe_events e ON e.id = i.event_id
            WHERE i.participant_id = ? AND e.status = 1
            ORDER BY e.id DESC, i.id DESC
        ");
        $stmt->execute([(int)$peserta['id']]);
        $invitations = $stmt->fetchAll();
        $maxScans = pe_parse_max_scans($peserta['berlaku_untuk'] ?? '1 Undangan');

        foreach ($invitations as &$inv) {
            $sc = max((int)($inv['scan_count'] ?? 0), ((int)$inv['attended'] === 1 ? 1 : 0));
            $inv['id'] = (int)$inv['id'];
            $inv['event_id'] = (int)$inv['event_id'];
            $inv['attended'] = $sc > 0;
            $inv['scan_count'] = $sc;
            $inv['max_scans'] = $maxScans;
            $inv['remaining_scans'] = max(0, $maxScans - $sc);
            $inv['attended_time'] = !empty($inv['attended_at']) ? date('H:i:s', strtotime($inv['attended_at'])) : '';
        }
        unset($inv);

        json_response(200, true, 'OK', [
            'peserta' => $peserta,
            'invitations' => $invitations
        ]);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
