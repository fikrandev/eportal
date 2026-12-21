<?php
/**
 * E-Examination — Ujian API
 * CRUD Ujian, Setting Kelas, Generate Token, Aktifasi
 */
require_once __DIR__ . '/config_exam.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

header('Content-Type: application/json; charset=UTF-8');

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

function exam_ensure_xam_exam_id_column(): bool {
    static $checked = null;
    if ($checked !== null) return $checked;
    try {
        $stmt = db()->query("SHOW COLUMNS FROM `exam_ujian` LIKE 'xam_exam_id'");
        if ($stmt && $stmt->fetch()) {
            $checked = true;
            return true;
        }
        db()->exec("ALTER TABLE `exam_ujian` ADD COLUMN `xam_exam_id` INT NULL DEFAULT NULL AFTER `metode_login`");
        $checked = true;
        return true;
    } catch (Throwable $e) {
        $checked = false;
        return false;
    }
}

try {
    exam_ensure_xam_exam_id_column();
    switch ($action) {

        case 'options_examcard':
            exam_require_admin_or_guru();
            $activeYear = get_active_academic_year();
            $ayId = (int)($activeYear['id'] ?? 0);
            if ($ayId > 0) {
                $stmtEc = db()->prepare("SELECT id, exam_name, exam_start_date, exam_end_date FROM xam_exams WHERE status = 1 AND academic_year_id = ? ORDER BY exam_start_date DESC, id DESC");
                $stmtEc->execute([$ayId]);
            } else {
                $stmtEc = db()->query("SELECT id, exam_name, exam_start_date, exam_end_date FROM xam_exams WHERE status = 1 ORDER BY exam_start_date DESC, id DESC");
            }
            json_response(200, true, '', $stmtEc->fetchAll(PDO::FETCH_ASSOC));
            break;

        // ==========================================
        // DAFTAR UJIAN
        // ==========================================
        case 'list':
            $user = exam_auth();
            if (!$user['is_admin'] && !$user['is_guru'] && !$user['is_proktor']) {
                json_response(403, false, 'Akses ditolak.');
            }
            
            $where = "1=1";
            $params = [];

            // Jika guru (bukan admin & bukan proktor), hanya lihat ujian yang dia buat
            if ($user['is_guru'] && !$user['is_admin'] && !$user['is_proktor']) {
                $where .= " AND u.created_by = ?";
                $params[] = $user['user_id'];
            }

            $sql = "
                SELECT u.*, b.judul as nama_bank_soal, b.jenis as jenis_bank,
                       (SELECT exam_name FROM xam_exams WHERE id = u.xam_exam_id LIMIT 1) as xam_exam_name,
                       (SELECT GROUP_CONCAT(kelas SEPARATOR ', ') FROM exam_ujian_kelas WHERE ujian_id = u.id) as kelas_peserta,
                       (SELECT COUNT(*) FROM exam_sesi WHERE ujian_id = u.id) as total_peserta
                FROM exam_ujian u
                JOIN exam_bank_soal b ON u.bank_soal_id = b.id
                WHERE $where
                ORDER BY u.created_at DESC
            ";
            $stmt = db()->prepare($sql);
            $stmt->execute($params);
            
            json_response(200, true, '', $stmt->fetchAll());
            break;

        case 'get':
            $user = exam_require_admin_or_guru();
            $id = (int)($_GET['id'] ?? 0);
            if (!$id) throw new Exception('ID tidak valid', 400);
            exam_require_ujian_access($id, $user);

            $stmt = db()->prepare("
                SELECT u.*, b.judul as nama_bank_soal
                FROM exam_ujian u
                JOIN exam_bank_soal b ON u.bank_soal_id = b.id
                WHERE u.id = ?
            ");
            $stmt->execute([$id]);
            $ujian = $stmt->fetch();
            if (!$ujian) throw new Exception('Ujian tidak ditemukan', 404);

            // Get classes
            $stmtKelas = db()->prepare("SELECT kelas FROM exam_ujian_kelas WHERE ujian_id = ?");
            $stmtKelas->execute([$id]);
            $ujian['kelas'] = $stmtKelas->fetchAll(PDO::FETCH_COLUMN);

            json_response(200, true, '', $ujian);
            break;

        // ==========================================
        // CREATE / UPDATE UJIAN
        // ==========================================
        case 'create':
            $user = exam_require_admin_or_guru();
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            $data = get_input();

            $bank_id = (int)($data['bank_soal_id'] ?? 0);
            $judul = trim($data['judul'] ?? '');
            $durasi = (int)($data['durasi_menit'] ?? 60);
            $kelasArr = $data['kelas'] ?? []; // Array of string

            if (!$bank_id || empty($judul)) {
                throw new Exception('Bank soal dan judul wajib diisi', 400);
            }
            if (empty($kelasArr) || !is_array($kelasArr)) {
                throw new Exception('Pilih minimal satu kelas peserta', 400);
            }

            $metode_login = in_array(($data['metode_login'] ?? ''), ['nis_dob', 'examcard']) ? $data['metode_login'] : 'nis_dob';
            $xam_exam_id = ($metode_login === 'examcard' && !empty($data['xam_exam_id'])) ? (int)$data['xam_exam_id'] : null;
            exam_require_bank_access($bank_id, $user);

            // Get bank jenis
            $stmtBank = db()->prepare("SELECT jenis FROM exam_bank_soal WHERE id = ?");
            $stmtBank->execute([$bank_id]);
            $jenis = $stmtBank->fetchColumn();
            if (!$jenis) throw new Exception('Bank soal tidak ditemukan', 404);

            try {
                db()->beginTransaction();

                $stmt = db()->prepare("
                    INSERT INTO exam_ujian (judul, bank_soal_id, jenis, metode_login, xam_exam_id, durasi_menit, acak_soal, acak_opsi, tampil_nilai, status, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
                ");
                $stmt->execute([
                    $judul,
                    $bank_id,
                    $jenis,
                    $metode_login,
                    $xam_exam_id,
                    $durasi,
                    isset($data['acak_soal']) && $data['acak_soal'] ? 1 : 0,
                    isset($data['acak_opsi']) && $data['acak_opsi'] ? 1 : 0,
                    isset($data['tampil_nilai']) && $data['tampil_nilai'] ? 1 : 0,
                    $user['user_id']
                ]);
                
                $ujian_id = db()->lastInsertId();

                // Insert classes
                $stmtKelas = db()->prepare("INSERT INTO exam_ujian_kelas (ujian_id, kelas) VALUES (?, ?)");
                foreach ($kelasArr as $k) {
                    $stmtKelas->execute([$ujian_id, trim($k)]);
                }

                db()->commit();
                json_response(201, true, 'Ujian berhasil dibuat', ['id' => $ujian_id]);
            } catch (Exception $e) {
                db()->rollBack();
                throw $e;
            }
            break;

        case 'update':
            $user = exam_require_admin_or_guru();
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            $data = get_input();
            
            $id = (int)($data['id'] ?? 0);
            $judul = trim($data['judul'] ?? '');
            $durasi = (int)($data['durasi_menit'] ?? 60);
            $metode_login = in_array(($data['metode_login'] ?? ''), ['nis_dob', 'examcard']) ? $data['metode_login'] : 'nis_dob';
            $xam_exam_id = ($metode_login === 'examcard' && !empty($data['xam_exam_id'])) ? (int)$data['xam_exam_id'] : null;
            $kelasArr = $data['kelas'] ?? [];

            if (!$id || empty($judul)) throw new Exception('Data tidak valid', 400);
            if (empty($kelasArr) || !is_array($kelasArr)) {
                throw new Exception('Pilih minimal satu kelas peserta', 400);
            }
            exam_require_ujian_access($id, $user);

            // Cek status
            $stmtStatus = db()->prepare("SELECT status FROM exam_ujian WHERE id = ?");
            $stmtStatus->execute([$id]);
            $status = $stmtStatus->fetchColumn();
            if ($status === 'aktif') {
                throw new Exception('Tidak bisa mengedit ujian yang sedang aktif. Nonaktifkan terlebih dahulu.', 400);
            }

            try {
                db()->beginTransaction();

                $stmt = db()->prepare("
                    UPDATE exam_ujian SET 
                        judul = ?, metode_login = ?, xam_exam_id = ?, durasi_menit = ?, acak_soal = ?, acak_opsi = ?, tampil_nilai = ?
                    WHERE id = ?
                ");
                $stmt->execute([
                    $judul,
                    $metode_login,
                    $xam_exam_id,
                    $durasi,
                    isset($data['acak_soal']) && $data['acak_soal'] ? 1 : 0,
                    isset($data['acak_opsi']) && $data['acak_opsi'] ? 1 : 0,
                    isset($data['tampil_nilai']) && $data['tampil_nilai'] ? 1 : 0,
                    $id
                ]);

                // Update classes: delete old, insert new
                db()->prepare("DELETE FROM exam_ujian_kelas WHERE ujian_id = ?")->execute([$id]);
                $stmtKelas = db()->prepare("INSERT INTO exam_ujian_kelas (ujian_id, kelas) VALUES (?, ?)");
                foreach ($kelasArr as $k) {
                    $stmtKelas->execute([$id, trim($k)]);
                }

                db()->commit();
                json_response(200, true, 'Ujian berhasil diperbarui');
            } catch (Exception $e) {
                db()->rollBack();
                throw $e;
            }
            break;

        case 'delete':
            $user = exam_require_admin_or_guru();
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            $data = get_input();
            $id = (int)($data['id'] ?? 0);
            if (!$id) throw new Exception('ID tidak valid', 400);
            exam_require_ujian_access($id, $user);

            // Check ujian status
            $stmtStatus = db()->prepare("SELECT status FROM exam_ujian WHERE id = ?");
            $stmtStatus->execute([$id]);
            $ujianStatus = $stmtStatus->fetchColumn();

            if (!$ujianStatus) throw new Exception('Ujian tidak ditemukan', 404);

            // Only prevent deletion if ujian is 'aktif' and has active sessions
            if ($ujianStatus === 'aktif') {
                $checkActive = db()->prepare("SELECT COUNT(*) FROM exam_sesi WHERE ujian_id = ? AND status = 'mengerjakan'");
                $checkActive->execute([$id]);
                if ($checkActive->fetchColumn() > 0) {
                    throw new Exception('Tidak bisa menghapus ujian yang sedang aktif dan masih ada siswa yang mengerjakan. Selesaikan ujian terlebih dahulu.', 400);
                }
            }

            try {
                db()->beginTransaction();

                // Delete cheat logs for sessions of this ujian
                db()->prepare("DELETE cl FROM exam_cheat_log cl INNER JOIN exam_sesi es ON cl.sesi_id = es.id WHERE es.ujian_id = ?")->execute([$id]);

                // Delete jawaban for sessions of this ujian
                db()->prepare("DELETE ej FROM exam_jawaban ej INNER JOIN exam_sesi es ON ej.sesi_id = es.id WHERE es.ujian_id = ?")->execute([$id]);

                // Delete sessions
                db()->prepare("DELETE FROM exam_sesi WHERE ujian_id = ?")->execute([$id]);

                // Delete class assignments
                db()->prepare("DELETE FROM exam_ujian_kelas WHERE ujian_id = ?")->execute([$id]);

                // Delete the ujian itself
                db()->prepare("DELETE FROM exam_ujian WHERE id = ?")->execute([$id]);

                db()->commit();
                json_response(200, true, 'Ujian berhasil dihapus beserta seluruh data terkait');
            } catch (Exception $e) {
                db()->rollBack();
                throw $e;
            }
            break;

        // ==========================================
        // AKTIFASI & TOKEN
        // ==========================================
        case 'set_status':
            $user = exam_require_admin_or_guru();
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            $data = get_input();
            
            $id = (int)($data['id'] ?? 0);
            $status = $data['status'] ?? ''; // aktif, selesai, draft
            
            if (!$id || !in_array($status, ['aktif', 'selesai', 'draft'])) {
                throw new Exception('Status tidak valid', 400);
            }
            exam_require_ujian_access($id, $user);

            $updateData = [$status];
            $sql = "UPDATE exam_ujian SET status = ?";

            if ($status === 'aktif') {
                $token = exam_generate_token(6);
                $sql .= ", token = ?, tgl_mulai = NOW()";
                $updateData[] = $token;
            } elseif ($status === 'selesai') {
                $sql .= ", tgl_selesai = NOW()";
                // Force close all active sessions
                db()->prepare("UPDATE exam_sesi SET status = 'selesai', waktu_selesai = NOW() WHERE ujian_id = ? AND status = 'mengerjakan'")->execute([$id]);
            }

            $sql .= " WHERE id = ?";
            $updateData[] = $id;

            $stmt = db()->prepare($sql);
            $stmt->execute($updateData);

            if ($status === 'aktif') {
                $stU = db()->prepare("SELECT judul, jenis FROM exam_ujian WHERE id = ? LIMIT 1");
                $stU->execute([$id]);
                $uRow = $stU->fetch(PDO::FETCH_ASSOC);
                $judulUjian = $uRow ? $uRow['judul'] : 'Ujian';

                $activeYear = get_active_academic_year();
                $ayId = (int)($activeYear['id'] ?? 0);
                $sqlStu = "
                    SELECT DISTINCT s.id
                    FROM exam_ujian_kelas uk
                    JOIN students s ON TRIM(s.kelas) = TRIM(uk.kelas)
                    WHERE uk.ujian_id = ? AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')
                ";
                $paramsStu = [$id];
                if ($ayId > 0) {
                    $sqlStu .= " AND s.academic_year_id = ?";
                    $paramsStu[] = $ayId;
                }
                $stStu = db()->prepare($sqlStu);
                $stStu->execute($paramsStu);
                $studentIds = $stStu->fetchAll(PDO::FETCH_COLUMN);
                if (!empty($studentIds)) {
                    notif_emit_safe([
                        'title' => '📝 Ujian Telah Dibuka',
                        'message' => "Pelaksanaan \"{$judulUjian}\" kini berstatus AKTIF. Silakan bersiap mengikuti ujian sesuai arahan pengawas.",
                        'link_url' => 'siswa/',
                        'link_label' => 'Buka Portal Murid',
                        'source_module' => 'e-examination',
                        'send_modal' => 1,
                        'send_push' => 1,
                        'push_portal' => 'siswa'
                    ], [], $studentIds, (int)($user['user_id'] ?? 0) ?: null);
                }

                $admins = notif_resolve_module_managers('e-examination', (int)($user['user_id'] ?? 0));
                if (!empty($admins)) {
                    notif_emit_safe([
                        'title' => '🟢 Sesi Ujian Diaktifkan',
                        'message' => "\"{$judulUjian}\" telah diaktifkan. Token sesi: {$token}.",
                        'link_url' => 'modules/e-examination/#/proktor',
                        'link_label' => 'Pantau Proktor',
                        'source_module' => 'e-examination',
                        'send_modal' => 0,
                        'send_push' => 1
                    ], $admins, [], (int)($user['user_id'] ?? 0) ?: null);
                }
            }

            $msg = $status === 'aktif' ? "Ujian diaktifkan. TOKEN: $token" : "Ujian diset menjadi " . $status;
            json_response(200, true, $msg, ['token' => $token ?? null]);
            break;

        case 'refresh_token':
            $user = exam_require_admin_or_guru();
            if ($method !== 'POST') throw new Exception('Method not allowed', 405);
            $data = get_input();
            $id = (int)($data['id'] ?? 0);
            if (!$id) throw new Exception('ID tidak valid', 400);
            exam_require_ujian_access($id, $user);

            $token = exam_generate_token(6);
            $stmt = db()->prepare("UPDATE exam_ujian SET token = ? WHERE id = ? AND status = 'aktif'");
            $stmt->execute([$token, $id]);

            if ($stmt->rowCount() === 0) {
                throw new Exception('Ujian belum aktif atau tidak ditemukan.', 400);
            }

            json_response(200, true, "Token berhasil diperbarui", ['token' => $token]);
            break;

        // ==========================================
        // OPTIONS DATA (Untuk Select)
        // ==========================================
        case 'options_bank':
            $user = exam_require_admin_or_guru();
            $where = "status = 1";
            $params = [];
            if ($user['is_guru'] && !$user['is_admin']) {
                $where .= " AND created_by = ?";
                $params[] = $user['user_id'];
            }
            $stmt = db()->prepare("SELECT id, judul, jenis FROM exam_bank_soal WHERE $where ORDER BY created_at DESC");
            $stmt->execute($params);
            json_response(200, true, '', $stmt->fetchAll());
            break;

        default:
            throw new Exception('Action tidak valid: ' . $action, 400);
    }
} catch (Exception $e) {
    $code = $e->getCode() ?: 500;
    if ($code < 100 || $code >= 600) $code = 500;
    json_response($code, false, $e->getMessage());
}
