<?php
/**
 * E-Performance — Periode Penilaian API
 */
require_once __DIR__ . '/config_perf.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'list':   listPeriode(); break;
    case 'create': createPeriode(); break;
    case 'update': updatePeriode(); break;
    case 'delete': deletePeriode(); break;
    case 'activate': activatePeriode(); break;
    case 'finish': finishPeriode(); break;
    case 'toggle_release': toggleRelease(); break;
    case 'get_active_year': getActiveYear(); break;
    case 'get_all_years': getAllYears(); break;
    default: json_response(400, false, 'Action tidak valid.');
}

function toggleRelease() {
    $auth = perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);
    $status = (int)($input['is_released'] ?? 0);

    try {
        $stP = db()->prepare("SELECT nama_periode, tahun_ajaran, semester FROM perf_periode WHERE id = ? LIMIT 1");
        $stP->execute([$id]);
        $pInfo = $stP->fetch(PDO::FETCH_ASSOC);

        $stmt = db()->prepare("UPDATE perf_periode SET is_released = ? WHERE id = ?");
        $stmt->execute([$status, $id]);

        if ($status === 1 && $pInfo) {
            $ptkUserIds = db()->query("
                SELECT DISTINCT u.id
                FROM users u
                JOIN perf_ptk pp ON pp.niy COLLATE utf8mb4_unicode_ci = u.username COLLATE utf8mb4_unicode_ci
                WHERE u.status = 1 AND pp.status = 1
            ")->fetchAll(PDO::FETCH_COLUMN);
            if (!empty($ptkUserIds)) {
                $pName = $pInfo['nama_periode'] ?: ($pInfo['tahun_ajaran'] . ' Sem ' . $pInfo['semester']);
                notif_emit_safe([
                    'title' => '📊 Hasil Penilaian Kinerja Dirilis',
                    'message' => "Hasil penilaian kinerja periode \"{$pName}\" telah dirilis. Anda dapat melihat laporan hasil Anda di E-Performance.",
                    'link_url' => 'modules/e-performance/',
                    'link_label' => 'Lihat Hasil Saya',
                    'source_module' => 'e-performance',
                    'send_modal' => 1,
                    'send_push' => 1,
                    'push_portal' => 'guru'
                ], $ptkUserIds, [], (int)($auth['user_id'] ?? 0) ?: null);
            }
        }
        json_response(200, true, 'Status release hasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function listPeriode() {
    perf_auth_check();
    try {
        $stmt = db()->query("SELECT * FROM perf_periode ORDER BY created_at DESC");
        json_response(200, true, 'Daftar Periode.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function createPeriode() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();

    try {
        $stmt = db()->prepare("
            INSERT INTO perf_periode (nama_periode, tahun_ajaran, semester, tgl_mulai, tgl_selesai, status)
            VALUES (?, ?, ?, ?, ?, 'draft')
        ");
        $stmt->execute([
            sanitize($input['nama_periode'] ?? ''),
            sanitize($input['tahun_ajaran'] ?? ''),
            $input['semester'] ?? '1',
            $input['tgl_mulai'] ?? null,
            $input['tgl_selesai'] ?? null
        ]);
        json_response(201, true, 'Periode berhasil dibuat.', ['id' => db()->lastInsertId()]);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function updatePeriode() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);

    try {
        perf_require_periode_not_finished(db(), $id, 'Periode penilaian yang sudah selesai dan terkunci tidak dapat diubah.');

        $stmt = db()->prepare("
            UPDATE perf_periode SET nama_periode=?, tahun_ajaran=?, semester=?, tgl_mulai=?, tgl_selesai=?
            WHERE id=?
        ");
        $stmt->execute([
            sanitize($input['nama_periode'] ?? ''),
            sanitize($input['tahun_ajaran'] ?? ''),
            $input['semester'] ?? '1',
            $input['tgl_mulai'] ?? null,
            $input['tgl_selesai'] ?? null,
            $id
        ]);
        json_response(200, true, 'Periode berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function deletePeriode() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);

    try {
        perf_require_periode_not_finished(db(), $id, 'Periode penilaian yang sudah selesai dan terkunci tidak dapat dihapus atau diubah.');

        // Clean related data
        db()->prepare("DELETE FROM perf_sampling WHERE periode_id = ?")->execute([$id]);
        db()->prepare("DELETE FROM perf_penugasan_sejawat WHERE periode_id = ?")->execute([$id]);
        db()->prepare("DELETE FROM perf_penilaian WHERE periode_id = ?")->execute([$id]);
        db()->prepare("DELETE FROM perf_progress WHERE periode_id = ?")->execute([$id]);
        db()->prepare("DELETE FROM perf_periode WHERE id = ?")->execute([$id]);

        json_response(200, true, 'Periode dan semua data terkait berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function finishPeriode() {
    perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);

    try {
        perf_require_periode_not_finished(db(), $id, 'Periode penilaian ini sudah berstatus selesai dan terkunci.');
        $stmt = db()->prepare("UPDATE perf_periode SET status = 'selesai' WHERE id = ?");
        $stmt->execute([$id]);
        json_response(200, true, 'Periode penilaian berhasil diselesaikan dan dikunci. Penilaian serta pengaturan periode tidak dapat diubah lagi.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function activatePeriode() {
    $auth = perf_require_admin();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
    $input = get_input();
    $id = (int)($input['id'] ?? 0);
    $status = strtolower(trim(sanitize($input['status'] ?? 'aktif')));
    if (!in_array($status, ['draft', 'aktif', 'selesai'], true)) {
        json_response(400, false, 'Status periode tidak valid.');
    }

    try {
        // Finished periods are permanently locked and cannot be re-activated or edited
        perf_require_periode_not_finished(db(), $id, 'Periode penilaian yang sudah selesai dan terkunci tidak dapat diaktifkan atau diubah lagi.');

        // If activating, deactivate others
        if ($status === 'aktif') {
            db()->exec("UPDATE perf_periode SET status = 'draft' WHERE status = 'aktif'");
        }
        $stmt = db()->prepare("UPDATE perf_periode SET status = ? WHERE id = ?");
        $stmt->execute([$status, $id]);

        if ($status === 'aktif') {
            $stP = db()->prepare("SELECT nama_periode, tahun_ajaran, semester FROM perf_periode WHERE id = ? LIMIT 1");
            $stP->execute([$id]);
            $pInfo = $stP->fetch(PDO::FETCH_ASSOC);
            $pName = $pInfo ? ($pInfo['nama_periode'] ?: ($pInfo['tahun_ajaran'] . ' Sem ' . $pInfo['semester'])) : 'Aktif';
            $guruIds = db()->query("SELECT id FROM users WHERE role = 'guru' AND status = 1")->fetchAll(PDO::FETCH_COLUMN);
            $activeYear = get_active_academic_year();
            $ayId = (int)($activeYear['id'] ?? 0);
            $stuSql = "SELECT id FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
            $studentIds = $ayId > 0
                ? (function () use ($stuSql, $ayId) { $s = db()->prepare($stuSql . " AND academic_year_id = ?"); $s->execute([$ayId]); return $s->fetchAll(PDO::FETCH_COLUMN); })()
                : db()->query($stuSql)->fetchAll(PDO::FETCH_COLUMN);
            notif_emit_safe([
                'title' => '⭐ Periode Penilaian Kinerja Dibuka',
                'message' => "Pengisian E-Performance periode \"{$pName}\" kini aktif. Silakan lengkapi kuesioner penilaian Anda.",
                'link_url' => 'modules/e-performance/',
                'link_label' => 'Isi Penilaian',
                'source_module' => 'e-performance',
                'send_modal' => 0,
                'send_push' => 1
            ], $guruIds, $studentIds, (int)($auth['user_id'] ?? 0) ?: null);
        }
        json_response(200, true, 'Status periode diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function getActiveYear() {
    perf_auth_check();
    try {
        $active = get_active_academic_year();
        json_response(200, true, 'Active year.', $active);
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}

function getAllYears() {
    perf_auth_check();
    try {
        $stmt = db()->query("SELECT id, tahun_ajaran, semester, is_active FROM academic_years ORDER BY tahun_ajaran DESC, semester DESC");
        json_response(200, true, 'All academic years.', $stmt->fetchAll());
    } catch (PDOException $e) {
        json_response(500, false, 'Error: ' . $e->getMessage());
    }
}


