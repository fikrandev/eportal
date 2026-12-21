<?php
/**
 * WebApp Guru — Ekskur / Pengembangan Diri API
 * - Daftar Ekskur yang dibina oleh guru login
 * - Approval Join Ekskur (Approve / Reject / Hapus peserta, enforcing quota)
 * - Jurnal Kegiatan (Daftar Hadir H/I/S/A + Catatan Kegiatan + Catatan Pembina per siswa)
 * - Rekapitulasi & Download Excel
 */

require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../api/ekskur_helper.php';

$user = guru_auth();
$pdo = db();
ekskur_ensure_schema($pdo);

$action = $_GET['action'] ?? 'list';
$userId = (int)$user['user_id'];
$ayId = ekskur_active_year_id();

function guru_require_owned_ekskur($pdo, $ekskurId, $userId)
{
    $stmt = $pdo->prepare("SELECT * FROM acad_ekskur WHERE id = ? LIMIT 1");
    $stmt->execute([$ekskurId]);
    $ekskur = $stmt->fetch();
    if (!$ekskur) {
        json_response(404, false, 'Ekskur tidak ditemukan.');
    }
    if ((int)$ekskur['pembina_user_id'] !== $userId) {
        json_response(403, false, 'Anda bukan pembina untuk ekskur ini.');
    }
    return $ekskur;
}

switch ($action) {
    case 'list':
        $items = ekskur_list_enriched($pdo, $ayId, $userId, false);
        $totalPending = 0;
        foreach ($items as $it) {
            $totalPending += (int)$it['pending_count'];
        }
        json_response(200, true, 'OK', [
            'items' => $items,
            'total_pending' => $totalPending,
            'academic_year_label' => ekskur_active_year_label()
        ]);
        break;

    case 'members':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        $ekskur = guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $stmt = $pdo->prepare("
            SELECT m.*, s.nis, s.nisn, s.nama, s.kelas, s.jenis_kelamin
            FROM acad_ekskur_members m
            JOIN students s ON s.id = m.student_id
            WHERE m.ekskur_id = ?
            ORDER BY FIELD(m.status, 'pending', 'approved', 'rejected'), m.created_at DESC, s.nama ASC
        ");
        $stmt->execute([$ekskurId]);
        $rows = $stmt->fetchAll();

        $pending = [];
        $approved = [];
        $rejected = [];
        foreach ($rows as $r) {
            $r['id'] = (int)$r['id'];
            $r['student_id'] = (int)$r['student_id'];
            if ($r['status'] === 'pending') $pending[] = $r;
            elseif ($r['status'] === 'approved') $approved[] = $r;
            else $rejected[] = $r;
        }

        $kuota = max(0, (int)$ekskur['kuota']);
        $terpakai = count($approved);

        json_response(200, true, 'OK', [
            'ekskur' => [
                'id' => (int)$ekskur['id'],
                'nama_ekskur' => $ekskur['nama_ekskur'],
                'kuota' => $kuota,
                'terpakai' => $terpakai,
                'sisa' => max(0, $kuota - $terpakai)
            ],
            'pending' => $pending,
            'approved' => $approved,
            'rejected' => $rejected
        ]);
        break;

    case 'approve_member':
        $in = get_input();
        $memberId = (int)($in['member_id'] ?? 0);
        $catatan = trim((string)($in['catatan'] ?? ''));
        if ($memberId <= 0) json_response(400, false, 'ID permintaan tidak valid.');

        $stmt = $pdo->prepare("SELECT * FROM acad_ekskur_members WHERE id = ? LIMIT 1");
        $stmt->execute([$memberId]);
        $member = $stmt->fetch();
        if (!$member) json_response(404, false, 'Permintaan pendaftaran tidak ditemukan.');

        $ekskur = guru_require_owned_ekskur($pdo, (int)$member['ekskur_id'], $userId);

        if ($member['status'] !== 'approved') {
            $stmtCnt = $pdo->prepare("SELECT COUNT(*) FROM acad_ekskur_members WHERE ekskur_id = ? AND status = 'approved'");
            $stmtCnt->execute([(int)$ekskur['id']]);
            $currentApproved = (int)$stmtCnt->fetchColumn();
            if ($currentApproved >= (int)$ekskur['kuota']) {
                json_response(400, false, 'Kuota ekskur sudah penuh (' . $currentApproved . '/' . (int)$ekskur['kuota'] . ').');
            }
        }

        $upd = $pdo->prepare("
            UPDATE acad_ekskur_members
            SET status = 'approved', catatan_approval = ?, approved_by = ?, approved_at = NOW()
            WHERE id = ?
        ");
        $upd->execute([$catatan !== '' ? $catatan : null, $userId, $memberId]);

        json_response(200, true, 'Permintaan siswa disetujui.');
        break;

    case 'reject_member':
        $in = get_input();
        $memberId = (int)($in['member_id'] ?? 0);
        $catatan = trim((string)($in['catatan'] ?? ''));
        if ($memberId <= 0) json_response(400, false, 'ID permintaan tidak valid.');

        $stmt = $pdo->prepare("SELECT * FROM acad_ekskur_members WHERE id = ? LIMIT 1");
        $stmt->execute([$memberId]);
        $member = $stmt->fetch();
        if (!$member) json_response(404, false, 'Permintaan pendaftaran tidak ditemukan.');

        guru_require_owned_ekskur($pdo, (int)$member['ekskur_id'], $userId);

        $upd = $pdo->prepare("
            UPDATE acad_ekskur_members
            SET status = 'rejected', catatan_approval = ?, approved_by = ?, approved_at = NOW()
            WHERE id = ?
        ");
        $upd->execute([$catatan !== '' ? $catatan : null, $userId, $memberId]);

        json_response(200, true, 'Permintaan siswa ditolak.');
        break;

    case 'remove_member':
        $in = get_input();
        $memberId = (int)($in['member_id'] ?? 0);
        if ($memberId <= 0) json_response(400, false, 'ID peserta tidak valid.');

        $stmt = $pdo->prepare("SELECT * FROM acad_ekskur_members WHERE id = ? LIMIT 1");
        $stmt->execute([$memberId]);
        $member = $stmt->fetch();
        if (!$member) json_response(404, false, 'Data peserta tidak ditemukan.');

        guru_require_owned_ekskur($pdo, (int)$member['ekskur_id'], $userId);

        $pdo->prepare("DELETE FROM acad_ekskur_members WHERE id = ?")->execute([$memberId]);
        json_response(200, true, 'Peserta dikeluarkan dari ekskur.');
        break;

    case 'journals':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $rekap = ekskur_build_rekap($pdo, $ekskurId);
        json_response(200, true, 'OK', [
            'ekskur' => $rekap['ekskur'],
            'members' => $rekap['members'],
            'journals' => $rekap['journals']
        ]);
        break;

    case 'save_journal':
        $in = get_input();
        $journalId = (int)($in['id'] ?? 0);
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        $tanggal = trim((string)($in['tanggal'] ?? date('Y-m-d')));
        $judul = trim((string)($in['judul_kegiatan'] ?? ''));
        $catatan = trim((string)($in['catatan'] ?? ''));
        $fotoBase64 = trim((string)($in['foto_base64'] ?? ''));
        $fotosInput = $in['fotos_base64'] ?? $in['foto_paths'] ?? null;
        $removeFoto = !empty($in['remove_foto']);
        $attendance = is_array($in['attendance'] ?? null) ? $in['attendance'] : [];

        if ($ekskurId <= 0) json_response(400, false, 'Ekskur wajib dipilih.');
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) json_response(400, false, 'Format tanggal tidak valid.');
        if ($judul === '') json_response(400, false, 'Judul / materi kegiatan wajib diisi.');

        $ekskur = guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $newFotos = [];
        if (is_array($fotosInput) && !empty($fotosInput)) {
            $newFotos = ekskur_save_journal_photos($fotosInput, $ekskurId, 6);
        } elseif ($fotoBase64 !== '') {
            $pOne = ekskur_save_journal_photo($fotoBase64, $ekskurId);
            if ($pOne) $newFotos = [$pOne];
        }
        $newFotoPath = !empty($newFotos) ? $newFotos[0] : null;

        $pdo->beginTransaction();
        try {
            $oldFotosToDelete = [];
            $savedFotos = $newFotos;
            $savedFotoPath = $newFotoPath;

            if ($journalId > 0) {
                $chk = $pdo->prepare("SELECT id, foto_path, foto_paths FROM acad_ekskur_journals WHERE id = ? AND ekskur_id = ? LIMIT 1");
                $chk->execute([$journalId, $ekskurId]);
                $existingJ = $chk->fetch(PDO::FETCH_ASSOC);
                if (!$existingJ) {
                    $pdo->rollBack();
                    foreach ($newFotos as $nf) ekskur_delete_journal_photo($nf);
                    json_response(404, false, 'Jurnal kegiatan tidak ditemukan.');
                }
                $existingFotos = ekskur_decode_journal_photos($existingJ);
                if (is_array($fotosInput)) {
                    $savedFotos = $newFotos;
                    $savedFotoPath = !empty($savedFotos) ? $savedFotos[0] : null;
                    foreach ($existingFotos as $ef) {
                        if (!in_array($ef, $savedFotos, true)) $oldFotosToDelete[] = $ef;
                    }
                } elseif ($newFotoPath !== null) {
                    $savedFotos = [$newFotoPath];
                    $savedFotoPath = $newFotoPath;
                    $oldFotosToDelete = $existingFotos;
                } elseif ($removeFoto) {
                    $savedFotos = [];
                    $savedFotoPath = null;
                    $oldFotosToDelete = $existingFotos;
                } else {
                    $savedFotos = $existingFotos;
                    $savedFotoPath = !empty($savedFotos) ? $savedFotos[0] : null;
                }

                $upd = $pdo->prepare("
                    UPDATE acad_ekskur_journals
                    SET tanggal = ?, judul_kegiatan = ?, catatan = ?, foto_path = ?, foto_paths = ?
                    WHERE id = ?
                ");
                $upd->execute([$tanggal, $judul, $catatan !== '' ? $catatan : null, $savedFotoPath, !empty($savedFotos) ? json_encode($savedFotos) : null, $journalId]);
            } else {
                $ins = $pdo->prepare("
                    INSERT INTO acad_ekskur_journals (academic_year_id, ekskur_id, tanggal, judul_kegiatan, catatan, foto_path, foto_paths, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ");
                $ins->execute([
                    (int)($ekskur['academic_year_id'] ?: $ayId),
                    $ekskurId,
                    $tanggal,
                    $judul,
                    $catatan !== '' ? $catatan : null,
                    $savedFotoPath,
                    !empty($savedFotos) ? json_encode($savedFotos) : null,
                    $userId
                ]);
                $journalId = (int)$pdo->lastInsertId();
            }

            // Save per-student attendance & mentor notes
            if (!empty($attendance)) {
                $validStatuses = ['H', 'I', 'S', 'A'];
                $upsert = $pdo->prepare("
                    INSERT INTO acad_ekskur_attendance (journal_id, ekskur_id, student_id, status, catatan_pembina)
                    VALUES (?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                        status = VALUES(status),
                        catatan_pembina = VALUES(catatan_pembina),
                        updated_at = CURRENT_TIMESTAMP
                ");
                foreach ($attendance as $row) {
                    $sid = (int)($row['student_id'] ?? 0);
                    if ($sid <= 0) continue;
                    $st = strtoupper(trim((string)($row['status'] ?? 'H')));
                    if (!in_array($st, $validStatuses, true)) $st = 'H';
                    $note = trim((string)($row['catatan_pembina'] ?? ''));
                    $upsert->execute([$journalId, $ekskurId, $sid, $st, $note !== '' ? $note : null]);
                }
            }

            $pdo->commit();
            foreach ($oldFotosToDelete as $of) {
                ekskur_delete_journal_photo($of);
            }
            json_response(200, true, 'Jurnal kegiatan & daftar hadir berhasil disimpan.', [
                'id' => $journalId,
                'foto_path' => $savedFotoPath,
                'foto_paths' => $savedFotos
            ]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            foreach ($newFotos as $nf) ekskur_delete_journal_photo($nf);
            json_response(500, false, 'Gagal menyimpan jurnal kegiatan: ' . $e->getMessage());
        }
        break;

    case 'delete_journal':
        $in = get_input();
        $journalId = (int)($in['id'] ?? 0);
        if ($journalId <= 0) json_response(400, false, 'ID jurnal tidak valid.');

        $stmt = $pdo->prepare("SELECT * FROM acad_ekskur_journals WHERE id = ? LIMIT 1");
        $stmt->execute([$journalId]);
        $j = $stmt->fetch();
        if (!$j) json_response(404, false, 'Jurnal tidak ditemukan.');

        guru_require_owned_ekskur($pdo, (int)$j['ekskur_id'], $userId);

        $pdo->beginTransaction();
        try {
            $pdo->prepare("DELETE FROM acad_ekskur_attendance WHERE journal_id = ?")->execute([$journalId]);
            $pdo->prepare("DELETE FROM acad_ekskur_journals WHERE id = ?")->execute([$journalId]);
            $pdo->commit();
            foreach (ekskur_decode_journal_photos($j) as $dp) {
                ekskur_delete_journal_photo($dp);
            }
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            json_response(500, false, 'Gagal menghapus jurnal: ' . $e->getMessage());
        }

        json_response(200, true, 'Jurnal kegiatan berhasil dihapus.');
        break;

    case 'rekap':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $dateFrom = trim((string)($_GET['date_from'] ?? ''));
        $dateTo = trim((string)($_GET['date_to'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $rekap = ekskur_build_rekap($pdo, $ekskurId, $dateFrom, $dateTo);
        json_response(200, true, 'OK', $rekap);
        break;

    case 'export':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $dateFrom = trim((string)($_GET['date_from'] ?? ''));
        $dateTo = trim((string)($_GET['date_to'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $rekap = ekskur_build_rekap($pdo, $ekskurId, $dateFrom, $dateTo);
        ekskur_output_excel($rekap);
        break;

    case 'grades':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $semester = trim((string)($_GET['semester'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $payload = ekskur_get_grades_payload($pdo, $ekskurId, $semester, $ayId);
        json_response(200, true, 'OK', $payload);
        break;

    case 'save_scales':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        $scales = isset($in['scales']) && is_array($in['scales']) ? $in['scales'] : [];
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $res = ekskur_save_scales($pdo, $ekskurId, $scales);
        json_response($res['code'], $res['success'], $res['message'], $res['scales'] ?? null);
        break;

    case 'save_grades':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $ekskurId = (int)($in['ekskur_id'] ?? 0);
        $semester = trim((string)($in['semester'] ?? ''));
        $grades = isset($in['grades']) && is_array($in['grades']) ? $in['grades'] : [];
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $res = ekskur_save_grades_bulk($pdo, $ekskurId, $semester, $grades, $userId, $ayId);
        json_response($res['code'], $res['success'], $res['message'], $res);
        break;

    case 'export_grades':
        $ekskurId = (int)($_GET['ekskur_id'] ?? 0);
        $semester = trim((string)($_GET['semester'] ?? ''));
        if ($ekskurId <= 0) json_response(400, false, 'ekskur_id wajib diisi.');
        guru_require_owned_ekskur($pdo, $ekskurId, $userId);

        $payload = ekskur_get_grades_payload($pdo, $ekskurId, $semester, $ayId);
        if (!$payload) json_response(404, false, 'Ekskur tidak ditemukan.');
        ekskur_output_grades_excel($payload);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
