<?php
/**
 * Presence Events (THE EVENTS) — Panitia Login, QR Scan Verification & Live Recap API
 */

require_once __DIR__ . '/schema_helper.php';

$pdo = db();
pe_ensure_schema($pdo);

$action = $_GET['action'] ?? 'me';

switch ($action) {
    case 'login':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        $in = get_input();
        $username = trim((string)($in['username'] ?? ''));
        $password = (string)($in['password'] ?? '');

        if ($username === '' || $password === '') {
            json_response(400, false, 'Username dan password panitia wajib diisi.');
        }

        $stmt = $pdo->prepare("SELECT * FROM pe_committee_users WHERE LOWER(username) = LOWER(?) AND status = 1 LIMIT 1");
        $stmt->execute([$username]);
        $row = $stmt->fetch();

        if (!$row || !password_verify($password, $row['password_hash'])) {
            json_response(401, false, 'Username atau password panitia salah.');
        }

        $token = pe_sign_token([
            'type' => 'panitia',
            'id' => (int)$row['id'],
            'username' => $row['username']
        ], 86400 * 7);

        json_response(200, true, 'Login panitia berhasil.', [
            'token' => $token,
            'panitia' => [
                'id' => (int)$row['id'],
                'nama' => $row['nama'],
                'username' => $row['username']
            ]
        ]);
        break;

    case 'me':
        $scanner = pe_auth_scanner();
        $events = $pdo->query("SELECT id, nama_acara, penyelenggara, tanggal, jam, tempat FROM pe_events WHERE status = 1 ORDER BY id DESC")->fetchAll();
        json_response(200, true, 'OK', [
            'scanner' => $scanner,
            'events' => $events
        ]);
        break;

    case 'lookup':
        $scanner = pe_auth_scanner();
        $in = get_input();
        $qrRaw = trim((string)($in['qr_token'] ?? $_GET['qr_token'] ?? ''));
        $eventId = (int)($in['event_id'] ?? $_GET['event_id'] ?? 0);

        if ($qrRaw === '') {
            json_response(400, false, 'Kode QR kosong.');
        }

        // Lookup by exact qr_token first
        $stmt = $pdo->prepare("
            SELECT i.*,
                   e.nama_acara, e.penyelenggara, e.tanggal, e.jam, e.tempat,
                   p.nama, p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk, p.username
            FROM pe_invitations i
            JOIN pe_events e ON e.id = i.event_id
            JOIN pe_participants p ON p.id = i.participant_id
            WHERE i.qr_token = ?
            LIMIT 1
        ");
        $stmt->execute([$qrRaw]);
        $inv = $stmt->fetch();

        // Fallback: if panitia typed/scanned participant username (e.g. YYS01) and event_id is selected
        if (!$inv && $eventId > 0) {
            $cleanQr = str_replace('-', '', $qrRaw);
            $stmtU = $pdo->prepare("
                SELECT i.*,
                       e.nama_acara, e.penyelenggara, e.tanggal, e.jam, e.tempat,
                       p.nama, p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk, p.username
                FROM pe_invitations i
                JOIN pe_events e ON e.id = i.event_id
                JOIN pe_participants p ON p.id = i.participant_id
                WHERE i.event_id = ? AND (LOWER(p.username) = LOWER(?) OR LOWER(REPLACE(p.username, '-', '')) = LOWER(?))
                LIMIT 1
            ");
            $stmtU->execute([$eventId, $qrRaw, $cleanQr]);
            $inv = $stmtU->fetch();
        }

        if (!$inv) {
            json_response(404, false, 'QR Code tidak terdaftar pada undangan acara.', ['scan_status' => 'not_found']);
        }

        if ($eventId > 0 && (int)$inv['event_id'] !== $eventId) {
            json_response(400, false, 'QR Code ini terdaftar untuk acara lain: ' . $inv['nama_acara'], ['scan_status' => 'wrong_event']);
        }

        $maxScans = pe_parse_max_scans($inv['berlaku_untuk'] ?? '1 Undangan');
        $scanCount = max((int)($inv['scan_count'] ?? 0), ((int)$inv['attended'] === 1 ? 1 : 0));
        $remaining = max(0, $maxScans - $scanCount);
        $scanHistory = json_decode((string)($inv['scan_logs'] ?? '[]'), true);
        if (!is_array($scanHistory)) $scanHistory = [];

        $payload = [
            'invitation_id' => (int)$inv['id'],
            'event_id' => (int)$inv['event_id'],
            'qr_token' => $inv['qr_token'],
            'nama_acara' => $inv['nama_acara'],
            'penyelenggara' => $inv['penyelenggara'],
            'tanggal' => $inv['tanggal'],
            'jam' => $inv['jam'],
            'tempat' => $inv['tempat'],
            'nama' => $inv['nama'],
            'jabatan' => $inv['jabatan'],
            'asal_unit' => $inv['asal_unit'],
            'kode_unit' => $inv['kode_unit'],
            'berlaku_untuk' => $inv['berlaku_untuk'],
            'username' => $inv['username'],
            'attended' => $scanCount > 0,
            'scan_count' => $scanCount,
            'max_scans' => $maxScans,
            'remaining_scans' => $remaining,
            'next_scan_no' => $scanCount + 1,
            'scan_history' => $scanHistory,
            'attended_at' => $inv['attended_at'],
            'attended_time' => !empty($inv['attended_at']) ? date('H:i:s', strtotime($inv['attended_at'])) : ''
        ];

        if ($scanCount >= $maxScans) {
            $fullMsg = $maxScans > 1
                ? "MAAF KUOTA PRESENSI QR INI SUDAH TERPENUHI ({$scanCount}/{$maxScans} Orang)"
                : 'MAAF ANDA TELAH MELAKUKAN PRESENSI KEHADIRAN';
            json_response(200, true, $fullMsg, [
                'scan_status' => 'already_attended',
                'invitation' => $payload
            ]);
        }

        $readyMsg = $maxScans > 1
            ? "Data peserta ditemukan (Scan ke-" . ($scanCount + 1) . " dari {$maxScans} Orang). Silakan konfirmasi."
            : 'Data peserta ditemukan. Silakan konfirmasi kehadiran.';
        json_response(200, true, $readyMsg, [
            'scan_status' => 'ready',
            'invitation' => $payload
        ]);
        break;

    case 'confirm':
        $scanner = pe_auth_scanner();
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }
        $in = get_input();
        $invId = (int)($in['invitation_id'] ?? 0);
        if ($invId <= 0) {
            json_response(400, false, 'ID undangan tidak valid.');
        }

        $pdo->beginTransaction();
        try {
            $stmtLock = $pdo->prepare("
                SELECT i.*,
                       e.nama_acara, e.penyelenggara, e.tanggal, e.jam, e.tempat,
                       p.nama, p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk, p.username
                FROM pe_invitations i
                JOIN pe_events e ON e.id = i.event_id
                JOIN pe_participants p ON p.id = i.participant_id
                WHERE i.id = ?
                FOR UPDATE
            ");
            $stmtLock->execute([$invId]);
            $inv = $stmtLock->fetch();
            if (!$inv) {
                $pdo->rollBack();
                json_response(404, false, 'Undangan tidak ditemukan.');
            }

            $maxScans = pe_parse_max_scans($inv['berlaku_untuk'] ?? '1 Undangan');
            $curCount = max((int)($inv['scan_count'] ?? 0), ((int)$inv['attended'] === 1 ? 1 : 0));
            $history = json_decode((string)($inv['scan_logs'] ?? '[]'), true);
            if (!is_array($history)) $history = [];

            if ($curCount >= $maxScans) {
                $pdo->commit();
                $inv['scan_count'] = $curCount;
                $inv['max_scans'] = $maxScans;
                $inv['remaining_scans'] = 0;
                $inv['scan_history'] = $history;
                $inv['attended_time'] = !empty($inv['attended_at']) ? date('H:i:s', strtotime($inv['attended_at'])) : '';
                $fullMsg = $maxScans > 1
                    ? "MAAF KUOTA PRESENSI QR INI SUDAH TERPENUHI ({$curCount}/{$maxScans} Orang)"
                    : 'MAAF ANDA TELAH MELAKUKAN PRESENSI KEHADIRAN';
                json_response(200, true, $fullMsg, [
                    'scan_status' => 'already_attended',
                    'invitation' => $inv
                ]);
            }

            $newCount = $curCount + 1;
            $nowStr = date('Y-m-d H:i:s');
            $history[] = [
                'scan_no' => $newCount,
                'at' => $nowStr,
                'time' => date('H:i:s'),
                'by' => $scanner['nama']
            ];

            $upd = $pdo->prepare("
                UPDATE pe_invitations
                SET attended = 1,
                    scan_count = ?,
                    scan_logs = ?,
                    attended_at = NOW(),
                    scanned_by_type = ?,
                    scanned_by_id = ?,
                    scanned_by_name = ?
                WHERE id = ?
            ");
            $upd->execute([
                $newCount,
                json_encode($history, JSON_UNESCAPED_UNICODE),
                $scanner['type'],
                (int)$scanner['id'],
                $scanner['nama'],
                $invId
            ]);
            $pdo->commit();

            $inv['attended'] = 1;
            $inv['scan_count'] = $newCount;
            $inv['max_scans'] = $maxScans;
            $inv['remaining_scans'] = max(0, $maxScans - $newCount);
            $inv['scan_history'] = $history;
            $inv['attended_at'] = $nowStr;
            $inv['attended_time'] = date('H:i:s');

            $okMsg = $maxScans > 1
                ? "Presensi ke-{$newCount} dari {$maxScans} Orang berhasil dicatat!"
                : 'Presensi kehadiran berhasil dicatat!';

            json_response(200, true, $okMsg, [
                'scan_status' => 'confirmed',
                'invitation' => $inv,
                'attended_time' => $inv['attended_time']
            ]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal mencatat presensi: ' . $e->getMessage());
        }
        break;

    case 'live':
        // Live display screen can be polled by Panitia, Admin, OR direct fullscreen display URL
        $eventId = (int)($_GET['event_id'] ?? 0);
        $recentLimit = isset($_GET['limit']) ? max(1, min(200, (int)$_GET['limit'])) : 12;
        $events = $pdo->query("SELECT id, nama_acara, penyelenggara, tanggal, jam, tempat, status FROM pe_events WHERE status = 1 ORDER BY id DESC")->fetchAll();
        if (empty($events)) {
            $events = $pdo->query("SELECT id, nama_acara, penyelenggara, tanggal, jam, tempat, status FROM pe_events ORDER BY id DESC")->fetchAll();
        }
        $recap = pe_build_event_recap($pdo, $eventId, $recentLimit);
        $recap['events'] = $events;
        json_response(200, true, 'OK', $recap);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
