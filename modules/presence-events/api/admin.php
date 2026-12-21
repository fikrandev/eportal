<?php
/**
 * Presence Events (THE EVENTS) — Admin / SuperAdmin API
 * - Dashboard summary
 * - Panitia (Akun Pemindaian) CRUD
 * - Peserta CRUD, Bulk Delete, Import Excel (JSON rows from SheetJS), Export Username & Password per Unit
 * - Acara (Events) CRUD
 * - Undangan QR Code generation (per event & selected participants) & Export QR per Unit
 * - Report Rekapitulasi Undangan per Unit & Rekapitulasi Hadir/Tidak Hadir per Orang
 */

require_once __DIR__ . '/schema_helper.php';

$user = pe_auth_admin();
$rbac = $user['rbac'] ?? null;
$pdo = db();
pe_ensure_schema($pdo);

$action = $_GET['action'] ?? 'dashboard';

function pe_req_view($rbac, $menuKey)
{
    if ($rbac) module_rbac_require_view($rbac, $menuKey);
}

function pe_req_edit($rbac, $menuKey)
{
    if ($rbac) module_rbac_require_edit($rbac, $menuKey);
}

switch ($action) {
    // ==================== DASHBOARD ====================
    case 'dashboard':
        pe_req_view($rbac, 'dashboard');
        $totalEvents = (int)$pdo->query("SELECT COUNT(*) FROM pe_events")->fetchColumn();
        $totalParticipants = (int)$pdo->query("SELECT COUNT(*) FROM pe_participants")->fetchColumn();
        $totalPanitia = (int)$pdo->query("SELECT COUNT(*) FROM pe_committee_users WHERE status = 1")->fetchColumn();
        $totalInvitations = (int)$pdo->query("SELECT COUNT(*) FROM pe_invitations")->fetchColumn();
        $totalAttended = (int)$pdo->query("SELECT COUNT(*) FROM pe_invitations WHERE attended = 1")->fetchColumn();

        $events = $pdo->query("
            SELECT e.*,
                   (SELECT COUNT(*) FROM pe_invitations i WHERE i.event_id = e.id) AS total_undangan,
                   (SELECT COUNT(*) FROM pe_invitations i WHERE i.event_id = e.id AND i.attended = 1) AS total_hadir
            FROM pe_events e
            ORDER BY e.id DESC
            LIMIT 10
        ")->fetchAll();

        $latestCheckins = $pdo->query("
            SELECT i.attended_at, i.scanned_by_name, e.nama_acara,
                   p.nama, p.jabatan, p.asal_unit, p.kode_unit
            FROM pe_invitations i
            JOIN pe_events e ON e.id = i.event_id
            JOIN pe_participants p ON p.id = i.participant_id
            WHERE i.attended = 1
            ORDER BY i.attended_at DESC
            LIMIT 10
        ")->fetchAll();

        json_response(200, true, 'OK', [
            'stats' => [
                'events' => $totalEvents,
                'participants' => $totalParticipants,
                'panitia' => $totalPanitia,
                'invitations' => $totalInvitations,
                'attended' => $totalAttended
            ],
            'events' => $events,
            'latest_checkins' => $latestCheckins
        ]);
        break;

    // ==================== PANITIA CRUD ====================
    case 'panitia_list':
        pe_req_view($rbac, 'panitia');
        $rows = $pdo->query("
            SELECT id, nama, username, status, created_at, updated_at
            FROM pe_committee_users
            ORDER BY id DESC
        ")->fetchAll();
        json_response(200, true, 'OK', $rows);
        break;

    case 'panitia_create':
        pe_req_edit($rbac, 'panitia');
        $in = get_input();
        $nama = trim((string)($in['nama'] ?? ''));
        $username = trim((string)($in['username'] ?? ''));
        $password = (string)($in['password'] ?? '');
        $status = isset($in['status']) ? ((int)$in['status'] ? 1 : 0) : 1;

        if ($nama === '' || $username === '' || $password === '') {
            json_response(400, false, 'Nama, username, dan password panitia wajib diisi.');
        }

        $chk = $pdo->prepare("SELECT id FROM pe_committee_users WHERE LOWER(username) = LOWER(?) LIMIT 1");
        $chk->execute([$username]);
        if ($chk->fetch()) {
            json_response(409, false, 'Username panitia sudah digunakan.');
        }

        $ins = $pdo->prepare("
            INSERT INTO pe_committee_users (nama, username, password_hash, status, created_by)
            VALUES (?, ?, ?, ?, ?)
        ");
        $ins->execute([$nama, $username, password_hash($password, PASSWORD_DEFAULT), $status, (int)$user['user_id']]);
        json_response(201, true, 'Akun panitia berhasil dibuat.', ['id' => (int)$pdo->lastInsertId()]);
        break;

    case 'panitia_update':
        pe_req_edit($rbac, 'panitia');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $nama = trim((string)($in['nama'] ?? ''));
        $username = trim((string)($in['username'] ?? ''));
        $password = (string)($in['password'] ?? '');
        $status = isset($in['status']) ? ((int)$in['status'] ? 1 : 0) : 1;

        if ($id <= 0 || $nama === '' || $username === '') {
            json_response(400, false, 'Data panitia tidak lengkap.');
        }

        $chk = $pdo->prepare("SELECT id FROM pe_committee_users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1");
        $chk->execute([$username, $id]);
        if ($chk->fetch()) {
            json_response(409, false, 'Username panitia sudah digunakan akun lain.');
        }

        if ($password !== '') {
            $upd = $pdo->prepare("UPDATE pe_committee_users SET nama = ?, username = ?, password_hash = ?, status = ? WHERE id = ?");
            $upd->execute([$nama, $username, password_hash($password, PASSWORD_DEFAULT), $status, $id]);
        } else {
            $upd = $pdo->prepare("UPDATE pe_committee_users SET nama = ?, username = ?, status = ? WHERE id = ?");
            $upd->execute([$nama, $username, $status, $id]);
        }
        json_response(200, true, 'Akun panitia berhasil diperbarui.');
        break;

    case 'panitia_delete':
        pe_req_edit($rbac, 'panitia');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID tidak valid.');
        $pdo->prepare("DELETE FROM pe_committee_users WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Akun panitia berhasil dihapus.');
        break;

    // ==================== PESERTA CRUD & IMPORT EXCEL ====================
    case 'peserta_list':
        pe_req_view($rbac, 'peserta');
        $unit = trim((string)($_GET['unit'] ?? ''));
        $kodeUnit = trim((string)($_GET['kode_unit'] ?? ''));
        $jkFilter = trim((string)($_GET['jk'] ?? ''));
        $q = trim((string)($_GET['q'] ?? ''));

        $where = [];
        $params = [];
        if ($unit !== '') {
            $where[] = "asal_unit = ?";
            $params[] = $unit;
        }
        if ($kodeUnit !== '') {
            $where[] = "kode_unit = ?";
            $params[] = $kodeUnit;
        }
        if ($jkFilter === 'L' || $jkFilter === 'P') {
            $where[] = "UPPER(TRIM(COALESCE(jenis_kelamin, ''))) = ?";
            $params[] = $jkFilter;
        } elseif ($jkFilter === 'EMPTY') {
            $where[] = "(jenis_kelamin IS NULL OR TRIM(jenis_kelamin) = '')";
        }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $where[] = "(nama LIKE ? OR jabatan LIKE ? OR asal_unit LIKE ? OR kode_unit LIKE ? OR username LIKE ?)";
            array_push($params, $like, $like, $like, $like, $like);
        }

        $sql = "SELECT id, nama, jenis_kelamin, jabatan, asal_unit, kode_unit, berlaku_untuk, username, password_plain, created_at
                FROM pe_participants";
        if ($where) $sql .= " WHERE " . implode(' AND ', $where);
        $sql .= " ORDER BY kode_unit ASC, username ASC, id ASC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $items = $stmt->fetchAll();

        $units = $pdo->query("
            SELECT asal_unit, kode_unit, COUNT(*) AS total
            FROM pe_participants
            GROUP BY asal_unit, kode_unit
            ORDER BY asal_unit ASC, kode_unit ASC
        ")->fetchAll();

        json_response(200, true, 'OK', [
            'items' => $items,
            'units' => $units
        ]);
        break;

    case 'peserta_create':
        pe_req_edit($rbac, 'peserta');
        $in = get_input();
        $nama = trim((string)($in['nama'] ?? ''));
        $jenisKelamin = pe_normalize_gender($in['jenis_kelamin'] ?? '');
        $jabatan = trim((string)($in['jabatan'] ?? ''));
        $asalUnit = trim((string)($in['asal_unit'] ?? ''));
        $kodeUnit = pe_normalize_kode_unit($in['kode_unit'] ?? '');
        $berlaku = trim((string)($in['berlaku_untuk'] ?? '1 Undangan'));
        if ($berlaku === '') $berlaku = '1 Undangan';

        if ($nama === '') json_response(400, false, 'Nama peserta wajib diisi.');
        if ($asalUnit === '') $asalUnit = $kodeUnit;

        $cred = pe_generate_next_credential($pdo, $kodeUnit);
        $ins = $pdo->prepare("
            INSERT INTO pe_participants (nama, jenis_kelamin, jabatan, asal_unit, kode_unit, berlaku_untuk, username, password_plain, password_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $ins->execute([
            $nama,
            $jenisKelamin,
            $jabatan,
            $asalUnit,
            $kodeUnit,
            $berlaku,
            $cred,
            $cred,
            password_hash($cred, PASSWORD_DEFAULT)
        ]);

        json_response(201, true, 'Peserta berhasil ditambahkan (Akun: ' . $cred . ').', [
            'id' => (int)$pdo->lastInsertId(),
            'username' => $cred,
            'password' => $cred
        ]);
        break;

    case 'peserta_update':
        pe_req_edit($rbac, 'peserta');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $nama = trim((string)($in['nama'] ?? ''));
        $jenisKelamin = pe_normalize_gender($in['jenis_kelamin'] ?? '');
        $jabatan = trim((string)($in['jabatan'] ?? ''));
        $asalUnit = trim((string)($in['asal_unit'] ?? ''));
        $kodeUnit = pe_normalize_kode_unit($in['kode_unit'] ?? '');
        $berlaku = trim((string)($in['berlaku_untuk'] ?? '1 Undangan'));
        $regenCred = !empty($in['regenerate_credential']);

        if ($id <= 0 || $nama === '') json_response(400, false, 'Data peserta tidak valid.');
        if ($berlaku === '') $berlaku = '1 Undangan';
        if ($asalUnit === '') $asalUnit = $kodeUnit;

        $curStmt = $pdo->prepare("SELECT * FROM pe_participants WHERE id = ? LIMIT 1");
        $curStmt->execute([$id]);
        $cur = $curStmt->fetch();
        if (!$cur) json_response(404, false, 'Peserta tidak ditemukan.');

        if ($regenCred || strtoupper((string)$cur['kode_unit']) !== $kodeUnit) {
            $cred = pe_generate_next_credential($pdo, $kodeUnit);
            $upd = $pdo->prepare("
                UPDATE pe_participants
                SET nama = ?, jenis_kelamin = ?, jabatan = ?, asal_unit = ?, kode_unit = ?, berlaku_untuk = ?,
                    username = ?, password_plain = ?, password_hash = ?
                WHERE id = ?
            ");
            $upd->execute([$nama, $jenisKelamin, $jabatan, $asalUnit, $kodeUnit, $berlaku, $cred, $cred, password_hash($cred, PASSWORD_DEFAULT), $id]);
        } else {
            $upd = $pdo->prepare("
                UPDATE pe_participants
                SET nama = ?, jenis_kelamin = ?, jabatan = ?, asal_unit = ?, kode_unit = ?, berlaku_untuk = ?
                WHERE id = ?
            ");
            $upd->execute([$nama, $jenisKelamin, $jabatan, $asalUnit, $kodeUnit, $berlaku, $id]);
        }

        json_response(200, true, 'Data peserta berhasil diperbarui.');
        break;

    case 'peserta_delete':
        pe_req_edit($rbac, 'peserta');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID peserta tidak valid.');

        $pdo->beginTransaction();
        try {
            $pdo->prepare("DELETE FROM pe_invitations WHERE participant_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM pe_participants WHERE id = ?")->execute([$id]);
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menghapus peserta.');
        }
        json_response(200, true, 'Peserta berhasil dihapus.');
        break;

    case 'peserta_bulk_delete':
        pe_req_edit($rbac, 'peserta');
        $in = get_input();
        $ids = array_values(array_unique(array_filter(array_map('intval', is_array($in['ids'] ?? null) ? $in['ids'] : []))));
        if (empty($ids)) json_response(400, false, 'Pilih minimal 1 peserta untuk dihapus.');

        $inClause = implode(',', array_fill(0, count($ids), '?'));
        $pdo->beginTransaction();
        try {
            $pdo->prepare("DELETE FROM pe_invitations WHERE participant_id IN ($inClause)")->execute($ids);
            $stmt = $pdo->prepare("DELETE FROM pe_participants WHERE id IN ($inClause)");
            $stmt->execute($ids);
            $deleted = $stmt->rowCount();
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menghapus massal: ' . $e->getMessage());
        }
        json_response(200, true, $deleted . ' peserta berhasil dihapus.');
        break;

    case 'peserta_import_bulk':
        pe_req_edit($rbac, 'peserta');
        @set_time_limit(180);
        $in = get_input();
        $rows = is_array($in['rows'] ?? null) ? $in['rows'] : [];
        if (empty($rows)) {
            json_response(400, false, 'Tidak ada data peserta yang diimport.');
        }

        // Preload existing usernames once into memory (eliminates N+1 queries and bcrypt overhead)
        $existingUsers = $pdo->query("SELECT username FROM pe_participants")->fetchAll(PDO::FETCH_COLUMN);
        $usedUsernames = [];
        $maxByPrefix = [];
        foreach ($existingUsers as $eu) {
            $uUpper = strtoupper(trim((string)$eu));
            if ($uUpper === '') continue;
            $usedUsernames[$uUpper] = true;
            if (preg_match('/^([A-Z]+)-?(\d+)$/', $uUpper, $m)) {
                $pfx = $m[1];
                $num = (int)$m[2];
                if (!isset($maxByPrefix[$pfx]) || $num > $maxByPrefix[$pfx]) {
                    $maxByPrefix[$pfx] = $num;
                }
            }
        }

        $inserted = 0;
        $skipped = 0;
        $toInsert = [];

        foreach ($rows as $r) {
            $nama = trim((string)($r['nama'] ?? ''));
            if ($nama === '') {
                $skipped++;
                continue;
            }
            $jabatan = trim((string)($r['jabatan'] ?? ''));
            $jenisKelamin = pe_normalize_gender($r['jenis_kelamin'] ?? ($r['jk'] ?? ''));
            $asalUnit = trim((string)($r['asal_unit'] ?? ''));
            $kodeUnit = pe_normalize_kode_unit($r['kode_unit'] ?? ($asalUnit !== '' ? $asalUnit : 'USR'));
            if ($asalUnit === '') $asalUnit = $kodeUnit;
            $berlaku = trim((string)($r['berlaku_untuk'] ?? '1 Undangan'));
            if ($berlaku === '') $berlaku = '1 Undangan';

            $curNum = $maxByPrefix[$kodeUnit] ?? 0;
            do {
                $curNum++;
                $cred = $kodeUnit . str_pad((string)$curNum, 2, '0', STR_PAD_LEFT);
            } while (isset($usedUsernames[strtoupper($cred)]));
            $maxByPrefix[$kodeUnit] = $curNum;
            $usedUsernames[strtoupper($cred)] = true;

            $toInsert[] = [
                $nama,
                $jenisKelamin,
                $jabatan,
                $asalUnit,
                $kodeUnit,
                $berlaku,
                $cred,
                $cred,
                '' // Login peserta mendukung verifikasi password_plain secara cepat tanpa membebani bcrypt saat bulk import
            ];
        }

        $pdo->beginTransaction();
        try {
            foreach (array_chunk($toInsert, 150) as $chunk) {
                $placeholders = implode(',', array_fill(0, count($chunk), '(?, ?, ?, ?, ?, ?, ?, ?, ?)'));
                $flatParams = [];
                foreach ($chunk as $item) {
                    foreach ($item as $v) {
                        $flatParams[] = $v;
                    }
                }
                $stmtBulk = $pdo->prepare("
                    INSERT INTO pe_participants (nama, jenis_kelamin, jabatan, asal_unit, kode_unit, berlaku_untuk, username, password_plain, password_hash)
                    VALUES {$placeholders}
                ");
                $stmtBulk->execute($flatParams);
                $inserted += count($chunk);
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal import Excel: ' . $e->getMessage());
        }

        json_response(200, true, "Import Excel selesai: {$inserted} peserta berhasil ditambahkan" . ($skipped > 0 ? ", {$skipped} baris kosong dilewati." : "."), [
            'inserted' => $inserted,
            'skipped' => $skipped
        ]);
        break;

    // ==================== ACARA (EVENTS) CRUD ====================
    case 'event_list':
        pe_req_view($rbac, 'undangan');
        $rows = $pdo->query("
            SELECT e.*,
                   (SELECT COUNT(*) FROM pe_invitations i WHERE i.event_id = e.id) AS total_undangan,
                   (SELECT COUNT(*) FROM pe_invitations i WHERE i.event_id = e.id AND i.attended = 1) AS total_hadir
            FROM pe_events e
            ORDER BY e.id DESC
        ")->fetchAll();
        json_response(200, true, 'OK', $rows);
        break;

    case 'event_create':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $namaAcara = trim((string)($in['nama_acara'] ?? ''));
        $penyelenggara = trim((string)($in['penyelenggara'] ?? ''));
        $tanggalRaw = trim((string)($in['tanggal'] ?? ''));
        $jam = trim((string)($in['jam'] ?? ''));
        $tempat = trim((string)($in['tempat'] ?? ''));
        $status = isset($in['status']) ? ((int)$in['status'] ? 1 : 0) : 1;

        if ($namaAcara === '' || $penyelenggara === '' || $tanggalRaw === '') {
            json_response(400, false, 'Nama Acara, Penyelenggara, dan Tanggal wajib diisi.');
        }

        [$tanggalDisplay, $tanggalIso] = pe_format_tanggal_display($tanggalRaw);

        $ins = $pdo->prepare("
            INSERT INTO pe_events (nama_acara, penyelenggara, tanggal, tanggal_iso, jam, tempat, status, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $ins->execute([$namaAcara, $penyelenggara, $tanggalDisplay, $tanggalIso, $jam, $tempat, $status, (int)$user['user_id']]);
        json_response(201, true, 'Acara berhasil ditambahkan.', ['id' => (int)$pdo->lastInsertId()]);
        break;

    case 'event_update':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $namaAcara = trim((string)($in['nama_acara'] ?? ''));
        $penyelenggara = trim((string)($in['penyelenggara'] ?? ''));
        $tanggalRaw = trim((string)($in['tanggal'] ?? ''));
        $jam = trim((string)($in['jam'] ?? ''));
        $tempat = trim((string)($in['tempat'] ?? ''));
        $hasStatus = array_key_exists('status', $in);
        $status = $hasStatus ? ((int)$in['status'] ? 1 : 0) : null;

        if ($id <= 0 || $namaAcara === '' || $penyelenggara === '' || $tanggalRaw === '') {
            json_response(400, false, 'Data acara tidak lengkap.');
        }

        [$tanggalDisplay, $tanggalIso] = pe_format_tanggal_display($tanggalRaw);

        if ($hasStatus) {
            $upd = $pdo->prepare("
                UPDATE pe_events
                SET nama_acara = ?, penyelenggara = ?, tanggal = ?, tanggal_iso = ?, jam = ?, tempat = ?, status = ?
                WHERE id = ?
            ");
            $upd->execute([$namaAcara, $penyelenggara, $tanggalDisplay, $tanggalIso, $jam, $tempat, $status, $id]);
        } else {
            $upd = $pdo->prepare("
                UPDATE pe_events
                SET nama_acara = ?, penyelenggara = ?, tanggal = ?, tanggal_iso = ?, jam = ?, tempat = ?
                WHERE id = ?
            ");
            $upd->execute([$namaAcara, $penyelenggara, $tanggalDisplay, $tanggalIso, $jam, $tempat, $id]);
        }
        json_response(200, true, 'Data acara berhasil diperbarui.');
        break;

    case 'event_toggle_status':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        $status = !empty($in['status']) ? 1 : 0;
        if ($id <= 0) json_response(400, false, 'ID acara tidak valid.');
        $pdo->prepare("UPDATE pe_events SET status = ? WHERE id = ?")->execute([$status, $id]);
        json_response(200, true, $status ? 'Acara diaktifkan kembali.' : 'Acara dinonaktifkan (data kehadiran & QR tetap tersimpan aman).', ['status' => $status]);
        break;

    case 'event_delete':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID acara tidak valid.');

        $pdo->beginTransaction();
        try {
            $pdo->prepare("DELETE FROM pe_invitations WHERE event_id = ?")->execute([$id]);
            $pdo->prepare("DELETE FROM pe_events WHERE id = ?")->execute([$id]);
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menghapus acara.');
        }
        json_response(200, true, 'Acara dan seluruh undangan QR terkait berhasil dihapus.');
        break;

    // ==================== UNDANGAN & QR CODE ====================
    case 'invitation_list':
        pe_req_view($rbac, 'undangan');
        $eventId = (int)($_GET['event_id'] ?? 0);
        $unit = trim((string)($_GET['unit'] ?? ''));
        $q = trim((string)($_GET['q'] ?? ''));

        if ($eventId <= 0) json_response(400, false, 'Pilih acara terlebih dahulu.');

        $stmtE = $pdo->prepare("SELECT * FROM pe_events WHERE id = ? LIMIT 1");
        $stmtE->execute([$eventId]);
        $event = $stmtE->fetch();
        if (!$event) json_response(404, false, 'Acara tidak ditemukan.');

        $where = ["i.event_id = ?"];
        $params = [$eventId];
        if ($unit !== '') {
            $where[] = "p.asal_unit = ?";
            $params[] = $unit;
        }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $where[] = "(p.nama LIKE ? OR p.jabatan LIKE ? OR p.asal_unit LIKE ? OR p.kode_unit LIKE ? OR p.username LIKE ? OR i.qr_token LIKE ?)";
            array_push($params, $like, $like, $like, $like, $like, $like);
        }

        $stmt = $pdo->prepare("
            SELECT i.id, i.event_id, i.participant_id, i.qr_token, i.attended, i.scan_count, i.attended_at, i.scanned_by_name,
                   p.nama, p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk, p.username, p.password_plain
            FROM pe_invitations i
            JOIN pe_participants p ON p.id = i.participant_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY p.asal_unit ASC, p.username ASC, p.nama ASC
        ");
        $stmt->execute($params);
        $invitations = $stmt->fetchAll();
        foreach ($invitations as &$invRow) {
            $maxScans = pe_parse_max_scans($invRow['berlaku_untuk'] ?? '1 Undangan');
            $sc = (int)($invRow['scan_count'] ?? 0);
            if ($sc === 0 && (int)$invRow['attended'] === 1) $sc = 1;
            $invRow['scan_count'] = $sc;
            $invRow['max_scans'] = $maxScans;
        }
        unset($invRow);

        $unitsStmt = $pdo->prepare("
            SELECT p.asal_unit, p.kode_unit, COUNT(i.id) AS total
            FROM pe_invitations i
            JOIN pe_participants p ON p.id = i.participant_id
            WHERE i.event_id = ?
            GROUP BY p.asal_unit, p.kode_unit
            ORDER BY p.asal_unit ASC
        ");
        $unitsStmt->execute([$eventId]);
        $units = $unitsStmt->fetchAll();

        json_response(200, true, 'OK', [
            'event' => $event,
            'items' => $invitations,
            'units' => $units
        ]);
        break;

    case 'invitation_generate':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $eventId = (int)($in['event_id'] ?? 0);
        $mode = (string)($in['mode'] ?? 'selected');
        $participantIds = is_array($in['participant_ids'] ?? null) ? array_values(array_unique(array_filter(array_map('intval', $in['participant_ids'])))) : [];
        $unitFilter = trim((string)($in['asal_unit'] ?? ''));

        if ($eventId <= 0) json_response(400, false, 'Pilih acara terlebih dahulu.');

        $chkE = $pdo->prepare("SELECT id FROM pe_events WHERE id = ? LIMIT 1");
        $chkE->execute([$eventId]);
        if (!$chkE->fetch()) json_response(404, false, 'Acara tidak ditemukan.');

        if ($mode === 'all') {
            $participantIds = array_map('intval', $pdo->query("SELECT id FROM pe_participants")->fetchAll(PDO::FETCH_COLUMN));
        } elseif ($mode === 'unit' && $unitFilter !== '') {
            $stU = $pdo->prepare("SELECT id FROM pe_participants WHERE asal_unit = ?");
            $stU->execute([$unitFilter]);
            $participantIds = array_map('intval', $stU->fetchAll(PDO::FETCH_COLUMN));
        }

        if (empty($participantIds)) {
            json_response(400, false, 'Pilih minimal 1 peserta untuk digenerate QR Code.');
        }

        $created = 0;
        $existing = 0;
        $chk = $pdo->prepare("SELECT id FROM pe_invitations WHERE event_id = ? AND participant_id = ? LIMIT 1");
        $ins = $pdo->prepare("INSERT INTO pe_invitations (event_id, participant_id, qr_token) VALUES (?, ?, ?)");

        $pdo->beginTransaction();
        try {
            foreach ($participantIds as $pid) {
                $chk->execute([$eventId, $pid]);
                if ($chk->fetch()) {
                    $existing++;
                    continue;
                }
                $qrToken = pe_generate_qr_token($eventId, $pid);
                $ins->execute([$eventId, $pid, $qrToken]);
                $created++;
            }
            $pdo->commit();
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal generate QR Code: ' . $e->getMessage());
        }

        json_response(200, true, "QR Code berhasil digenerate untuk {$created} peserta" . ($existing > 0 ? " ({$existing} peserta sudah memiliki QR)." : "."), [
            'created' => $created,
            'existing' => $existing
        ]);
        break;

    case 'invitation_delete':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID undangan tidak valid.');
        $pdo->prepare("DELETE FROM pe_invitations WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Undangan QR berhasil dihapus.');
        break;

    case 'invitation_delete_bulk':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $ids = array_values(array_unique(array_filter(array_map('intval', is_array($in['ids'] ?? null) ? $in['ids'] : []), function ($v) { return $v > 0; })));
        $eventId = (int)($in['event_id'] ?? 0);
        $deleteAll = !empty($in['delete_all']);

        if ($deleteAll && $eventId > 0) {
            $del = $pdo->prepare("DELETE FROM pe_invitations WHERE event_id = ?");
            $del->execute([$eventId]);
            $cnt = $del->rowCount();
            json_response(200, true, "Berhasil menghapus semua ({$cnt}) QR undangan pada acara ini.", ['deleted' => $cnt]);
        }

        if (empty($ids)) {
            json_response(400, false, 'Pilih minimal 1 QR undangan untuk dihapus.');
        }
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $del = $pdo->prepare("DELETE FROM pe_invitations WHERE id IN ($ph)");
        $del->execute($ids);
        $cnt = $del->rowCount();
        json_response(200, true, "Berhasil menghapus {$cnt} QR undangan terpilih.", ['deleted' => $cnt]);
        break;

    case 'invitation_reset_attendance':
        pe_req_edit($rbac, 'undangan');
        $in = get_input();
        $id = (int)($in['id'] ?? 0);
        if ($id <= 0) json_response(400, false, 'ID undangan tidak valid.');
        $pdo->prepare("UPDATE pe_invitations SET attended = 0, scan_count = 0, scan_logs = NULL, attended_at = NULL, scanned_by_type = NULL, scanned_by_id = NULL, scanned_by_name = NULL WHERE id = ?")->execute([$id]);
        json_response(200, true, 'Status presensi peserta direset menjadi belum hadir.');
        break;

    // ==================== REPORT ====================
    case 'report':
        pe_req_view($rbac, 'report');
        $eventId = (int)($_GET['event_id'] ?? 0);
        $unitFilter = trim((string)($_GET['unit'] ?? ''));
        $statusFilter = trim((string)($_GET['status'] ?? ''));
        $jkFilter = trim((string)($_GET['jk'] ?? ''));

        $recap = pe_build_event_recap($pdo, $eventId);
        if (!$recap['event']) {
            json_response(200, true, 'Belum ada acara.', [
                'event' => null,
                'totals' => $recap['totals'],
                'units' => [],
                'people' => []
            ]);
        }

        $eid = (int)$recap['event']['id'];
        $where = ["i.event_id = ?"];
        $params = [$eid];
        if ($unitFilter !== '') {
            $where[] = "p.asal_unit = ?";
            $params[] = $unitFilter;
        }
        if ($statusFilter === 'hadir') {
            $where[] = "i.attended = 1";
        } elseif ($statusFilter === 'tidak_hadir') {
            $where[] = "i.attended = 0";
        }
        if ($jkFilter === 'L' || $jkFilter === 'P') {
            $where[] = "UPPER(TRIM(COALESCE(p.jenis_kelamin, ''))) = ?";
            $params[] = $jkFilter;
        }

        $stmtP = $pdo->prepare("
            SELECT i.id, i.attended, i.scan_count, i.attended_at, i.scanned_by_name,
                   p.nama, p.jenis_kelamin, p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk, p.username
            FROM pe_invitations i
            JOIN pe_participants p ON p.id = i.participant_id
            WHERE " . implode(' AND ', $where) . "
            ORDER BY i.attended DESC, i.attended_at ASC, p.asal_unit ASC, p.nama ASC
        ");
        $stmtP->execute($params);
        $people = [];
        foreach ($stmtP->fetchAll() as $r) {
            $maxScans = pe_parse_max_scans($r['berlaku_untuk'] ?? '1 Undangan');
            $sc = (int)($r['scan_count'] ?? 0);
            if ($sc === 0 && (int)$r['attended'] === 1) $sc = 1;
            $isAtt = $sc > 0;
            $ts = '';
            if ($isAtt && !empty($r['attended_at'])) {
                $ts = date('H:i:s', strtotime($r['attended_at']));
            }
            $ket = 'Tidak Hadir';
            if ($isAtt) {
                $ket = $maxScans > 1 ? "Hadir ({$sc}/{$maxScans})" : 'Hadir';
            }
            $jkCode = pe_normalize_gender($r['jenis_kelamin'] ?? '');
            $people[] = [
                'id' => (int)$r['id'],
                'timestamp' => $ts,
                'attended_at' => $r['attended_at'],
                'nama' => $r['nama'],
                'jenis_kelamin' => $jkCode,
                'jenis_kelamin_label' => pe_gender_label($jkCode),
                'jabatan' => $r['jabatan'],
                'unit' => $r['asal_unit'] ?: $r['kode_unit'],
                'kode_unit' => $r['kode_unit'],
                'berlaku_untuk' => $r['berlaku_untuk'],
                'username' => $r['username'],
                'attended' => $isAtt,
                'scan_count' => $sc,
                'max_scans' => $maxScans,
                'keterangan' => $ket,
                'scanned_by_name' => $r['scanned_by_name'] ?? ''
            ];
        }

        json_response(200, true, 'OK', [
            'event' => $recap['event'],
            'totals' => $recap['totals'],
            'units' => $recap['units'],
            'people' => $people
        ]);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
