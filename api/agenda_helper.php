<?php
/**
 * Shared Agenda Sekolah Helper
 * Digunakan bersama oleh E-Academic (Admin/Kurikulum), WebApp Guru, dan WebApp Murid
 */

require_once __DIR__ . '/config.php';

function agenda_ensure_schema(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_agenda_years (
            tahun INT NOT NULL PRIMARY KEY,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_agenda_jenis (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama VARCHAR(120) NOT NULL,
            warna VARCHAR(20) NOT NULL DEFAULT '#2563EB',
            deskripsi VARCHAR(255) NULL DEFAULT NULL,
            urutan INT NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_agenda_jenis_nama (nama)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_agenda (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NULL DEFAULT NULL,
            judul VARCHAR(220) NOT NULL,
            tanggal DATE NOT NULL,
            tanggal_selesai DATE NULL DEFAULT NULL,
            waktu VARCHAR(50) NULL DEFAULT NULL,
            jenis_id INT NULL DEFAULT NULL,
            jenis_nama VARCHAR(120) NOT NULL,
            deskripsi TEXT NULL DEFAULT NULL,
            pj_user_id INT NULL DEFAULT NULL,
            status_pelaksanaan ENUM('direncanakan', 'dilaksanakan', 'tidak_dilaksanakan') NOT NULL DEFAULT 'direncanakan',
            dokumentasi_path VARCHAR(255) NULL DEFAULT NULL,
            dokumentasi_name VARCHAR(255) NULL DEFAULT NULL,
            dokumentasi_type VARCHAR(30) NULL DEFAULT NULL,
            catatan_pelaksanaan TEXT NULL DEFAULT NULL,
            updated_pelaksanaan_by INT NULL DEFAULT NULL,
            updated_pelaksanaan_at DATETIME NULL DEFAULT NULL,
            created_by INT NULL DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY idx_agenda_tanggal (tanggal),
            KEY idx_agenda_status (status_pelaksanaan),
            KEY idx_agenda_pj (pj_user_id),
            KEY idx_agenda_ay (academic_year_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Auto-add multi-documentation JSON column for existing databases
    try {
        $colChk = $pdo->query("SHOW COLUMNS FROM acad_agenda LIKE 'dokumentasi_list'");
        if ($colChk && $colChk->rowCount() === 0) {
            $pdo->exec("ALTER TABLE acad_agenda ADD COLUMN dokumentasi_list TEXT NULL DEFAULT NULL AFTER dokumentasi_type");
        }
    } catch (Exception $e) {}

    // Seed default Jenis Kegiatan once if empty
    try {
        $cnt = (int)$pdo->query("SELECT COUNT(*) FROM acad_agenda_jenis")->fetchColumn();
        if ($cnt === 0) {
            $defaults = [
                ['Akademik & Ujian', '#2563EB', 'PTS, PAS, Ujian Sekolah, Workshop', 1],
                ['Upacara & Peringatan', '#DC2626', 'Upacara bendera, PHBN, hari besar', 2],
                ['Kesiswaan & Lomba', '#D97706', 'OSIS, classmeeting, perlombaan', 3],
                ['Rapat & Koordinasi', '#7C3AED', 'Rapat guru, dinas, komite, wali murid', 4],
                ['Keagamaan', '#059669', 'PHBI, istighosah, pesantren kilat', 5],
                ['Ekstrakurikuler', '#0891B2', 'Kegiatan pengembangan diri & kemah', 6],
                ['Lainnya', '#475569', 'Agenda sekolah lainnya', 7],
            ];
            $ins = $pdo->prepare("INSERT IGNORE INTO acad_agenda_jenis (nama, warna, deskripsi, urutan) VALUES (?, ?, ?, ?)");
            foreach ($defaults as $d) {
                $ins->execute($d);
            }
        }
    } catch (Exception $e) {}
}

function agenda_active_year_id(): ?int
{
    $ay = get_active_academic_year();
    return !empty($ay['id']) ? (int)$ay['id'] : null;
}

function agenda_list_jenis(PDO $pdo): array
{
    agenda_ensure_schema($pdo);
    return $pdo->query("SELECT id, nama, warna, deskripsi, urutan FROM acad_agenda_jenis ORDER BY urutan ASC, nama ASC")->fetchAll(PDO::FETCH_ASSOC);
}

function agenda_list_years(PDO $pdo): array
{
    agenda_ensure_schema($pdo);
    $years = [];
    try {
        $fromCustom = $pdo->query("SELECT tahun FROM acad_agenda_years")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($fromCustom ?: [] as $y) $years[(int)$y] = (int)$y;
    } catch (Exception $e) {}
    try {
        $fromAgenda = $pdo->query("SELECT DISTINCT YEAR(tanggal) FROM acad_agenda")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($fromAgenda ?: [] as $y) {
            if ((int)$y >= 2000) $years[(int)$y] = (int)$y;
        }
    } catch (Exception $e) {}
    $curY = (int)date('Y');
    foreach ([$curY - 1, $curY, $curY + 1] as $y) {
        $years[$y] = $y;
    }
    $list = array_values($years);
    rsort($list, SORT_NUMERIC);
    return $list;
}

function agenda_add_year(PDO $pdo, int $tahun): array
{
    agenda_ensure_schema($pdo);
    if ($tahun < 2000 || $tahun > 2100) {
        return ['success' => false, 'code' => 400, 'message' => 'Tahun harus antara 2000 sampai 2100.'];
    }
    $st = $pdo->prepare("INSERT IGNORE INTO acad_agenda_years (tahun) VALUES (?)");
    $st->execute([$tahun]);
    return [
        'success' => true,
        'code' => 200,
        'message' => "Tahun {$tahun} berhasil ditambahkan.",
        'tahun' => $tahun,
        'years' => agenda_list_years($pdo),
    ];
}

function agenda_list_teachers(PDO $pdo): array
{
    return $pdo->query("
        SELECT id, username, nama_lengkap, jabatan, tupoksi, role
        FROM users
        WHERE status = 1 AND role IN ('guru', 'admin', 'superadmin')
        ORDER BY (role = 'guru') DESC, nama_lengkap ASC
    ")->fetchAll(PDO::FETCH_ASSOC);
}

function agenda_handle_doc_upload(?array $file): array
{
    if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return ['uploaded' => false];
    }
    if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
        return ['uploaded' => false, 'error' => 'Gagal mengunggah file dokumentasi.'];
    }
    $maxBytes = defined('MAX_UPLOAD_SIZE') ? (int)MAX_UPLOAD_SIZE : (5 * 1024 * 1024);
    if (($file['size'] ?? 0) > $maxBytes) {
        $mb = round($maxBytes / (1024 * 1024));
        return ['uploaded' => false, 'error' => "Ukuran file dokumentasi maksimal {$mb}MB."];
    }
    $ext = strtolower(pathinfo((string)($file['name'] ?? ''), PATHINFO_EXTENSION));
    $allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf'];
    if (!in_array($ext, $allowed, true)) {
        return ['uploaded' => false, 'error' => 'Format dokumentasi harus Gambar (JPG/PNG/WEBP/GIF) atau PDF.'];
    }
    $res = handle_upload($file, 'agenda', $allowed);
    if (empty($res['success'])) {
        return ['uploaded' => false, 'error' => $res['message'] ?? 'Upload dokumentasi gagal.'];
    }
    return [
        'uploaded' => true,
        'path' => $res['path'],
        'name' => basename((string)($file['name'] ?? $res['filename'])),
        'type' => ($ext === 'pdf') ? 'pdf' : 'image',
    ];
}

/**
 * Fetch Agenda Sekolah items + monthly grouping + summary recap.
 */
function agenda_list_and_recap(PDO $pdo, array $opts = []): array
{
    agenda_ensure_schema($pdo);

    $tahun = isset($opts['tahun']) && (int)$opts['tahun'] >= 2000 ? (int)$opts['tahun'] : (int)date('Y');
    $bulan = isset($opts['bulan']) ? (int)$opts['bulan'] : 0; // 0 = semua bulan (1..12)
    $jenisId = isset($opts['jenis_id']) ? (int)$opts['jenis_id'] : 0;
    $status = trim((string)($opts['status'] ?? ''));
    $q = trim((string)($opts['q'] ?? ''));
    $pjOnlyUserId = isset($opts['pj_only_user_id']) ? (int)$opts['pj_only_user_id'] : 0;

    $w = ["YEAR(a.tanggal) = ?"];
    $p = [$tahun];

    if ($bulan >= 1 && $bulan <= 12) {
        $w[] = "MONTH(a.tanggal) = ?";
        $p[] = $bulan;
    }
    if ($jenisId > 0) {
        $w[] = "a.jenis_id = ?";
        $p[] = $jenisId;
    }
    if (in_array($status, ['direncanakan', 'dilaksanakan', 'tidak_dilaksanakan'], true)) {
        $w[] = "a.status_pelaksanaan = ?";
        $p[] = $status;
    }
    if ($pjOnlyUserId > 0) {
        $w[] = "a.pj_user_id = ?";
        $p[] = $pjOnlyUserId;
    }
    if ($q !== '') {
        $like = '%' . $q . '%';
        $w[] = "(a.judul LIKE ? OR a.jenis_nama LIKE ? OR a.deskripsi LIKE ? OR COALESCE(u.nama_lengkap, '') LIKE ?)";
        array_push($p, $like, $like, $like, $like);
    }

    $st = $pdo->prepare("
        SELECT a.*,
               u.nama_lengkap AS pj_nama,
               u.jabatan AS pj_jabatan,
               j.warna AS jenis_warna,
               u2.nama_lengkap AS updated_pelaksanaan_by_name
        FROM acad_agenda a
        LEFT JOIN users u ON u.id = a.pj_user_id
        LEFT JOIN acad_agenda_jenis j ON j.id = a.jenis_id
        LEFT JOIN users u2 ON u2.id = a.updated_pelaksanaan_by
        WHERE " . implode(' AND ', $w) . "
        ORDER BY a.tanggal ASC, a.id ASC
    ");
    $st->execute($p);
    $raw = $st->fetchAll(PDO::FETCH_ASSOC);

    $bulanNames = [
        1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
        5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
        9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember'
    ];

    // Prepare 12-month buckets for recap
    $monthlyRecap = [];
    for ($m = 1; $m <= 12; $m++) {
        $monthlyRecap[$m] = [
            'bulan' => $m,
            'nama_bulan' => $bulanNames[$m],
            'total' => 0,
            'direncanakan' => 0,
            'dilaksanakan' => 0,
            'tidak_dilaksanakan' => 0,
            'persentase' => 0,
        ];
    }

    $jenisRecapMap = [];
    $items = [];
    $summary = [
        'total' => 0,
        'direncanakan' => 0,
        'dilaksanakan' => 0,
        'tidak_dilaksanakan' => 0,
        'persentase_terlaksana' => 0,
    ];

    foreach ($raw as $r) {
        $mNum = (int)date('n', strtotime($r['tanggal']));
        $stPel = (string)$r['status_pelaksanaan'];
        $jName = (string)$r['jenis_nama'];
        $jColor = (string)($r['jenis_warna'] ?: '#2563EB');

        $item = [
            'id' => (int)$r['id'],
            'judul' => (string)$r['judul'],
            'tanggal' => (string)$r['tanggal'],
            'tanggal_selesai' => $r['tanggal_selesai'] ? (string)$r['tanggal_selesai'] : null,
            'waktu' => (string)($r['waktu'] ?? ''),
            'bulan' => $mNum,
            'nama_bulan' => $bulanNames[$mNum] ?? '',
            'jenis_id' => $r['jenis_id'] ? (int)$r['jenis_id'] : null,
            'jenis_nama' => $jName,
            'jenis_warna' => $jColor,
            'deskripsi' => (string)($r['deskripsi'] ?? ''),
            'pj_user_id' => $r['pj_user_id'] ? (int)$r['pj_user_id'] : null,
            'pj_nama' => (string)($r['pj_nama'] ?? '-'),
            'pj_jabatan' => (string)($r['pj_jabatan'] ?? ''),
            'status_pelaksanaan' => $stPel,
            'dokumentasi_path' => (string)($r['dokumentasi_path'] ?? ''),
            'dokumentasi_name' => (string)($r['dokumentasi_name'] ?? ''),
            'dokumentasi_type' => (string)($r['dokumentasi_type'] ?? ''),
            'dokumentasi_list' => agenda_decode_docs($r),
            'catatan_pelaksanaan' => (string)($r['catatan_pelaksanaan'] ?? ''),
            'updated_pelaksanaan_by' => $r['updated_pelaksanaan_by'] ? (int)$r['updated_pelaksanaan_by'] : null,
            'updated_pelaksanaan_by_name' => (string)($r['updated_pelaksanaan_by_name'] ?? ''),
            'updated_pelaksanaan_at' => $r['updated_pelaksanaan_at'],
        ];
        $items[] = $item;

        $summary['total']++;
        if (isset($summary[$stPel])) {
            $summary[$stPel]++;
        }

        if (isset($monthlyRecap[$mNum])) {
            $monthlyRecap[$mNum]['total']++;
            if (isset($monthlyRecap[$mNum][$stPel])) {
                $monthlyRecap[$mNum][$stPel]++;
            }
        }

        if (!isset($jenisRecapMap[$jName])) {
            $jenisRecapMap[$jName] = [
                'jenis_nama' => $jName,
                'warna' => $jColor,
                'total' => 0,
                'direncanakan' => 0,
                'dilaksanakan' => 0,
                'tidak_dilaksanakan' => 0,
                'persentase' => 0,
            ];
        }
        $jenisRecapMap[$jName]['total']++;
        if (isset($jenisRecapMap[$jName][$stPel])) {
            $jenisRecapMap[$jName][$stPel]++;
        }
    }

    if ($summary['total'] > 0) {
        $summary['persentase_terlaksana'] = (int)round(($summary['dilaksanakan'] / $summary['total']) * 100);
    }
    foreach ($monthlyRecap as &$mr) {
        $mr['persentase'] = $mr['total'] > 0 ? (int)round(($mr['dilaksanakan'] / $mr['total']) * 100) : 0;
    }
    unset($mr);
    foreach ($jenisRecapMap as &$jr) {
        $jr['persentase'] = $jr['total'] > 0 ? (int)round(($jr['dilaksanakan'] / $jr['total']) * 100) : 0;
    }
    unset($jr);

    $years = agenda_list_years($pdo);

    return [
        'filters' => [
            'tahun' => $tahun,
            'bulan' => $bulan,
            'jenis_id' => $jenisId,
            'status' => $status,
            'q' => $q,
        ],
        'years' => $years,
        'summary' => $summary,
        'items' => $items,
        'monthly_recap' => array_values($monthlyRecap),
        'jenis_recap' => array_values($jenisRecapMap),
    ];
}

function agenda_decode_docs(array $row): array
{
    $list = [];
    if (!empty($row['dokumentasi_list'])) {
        $dec = json_decode((string)$row['dokumentasi_list'], true);
        if (is_array($dec)) {
            foreach ($dec as $d) {
                if (is_array($d) && !empty($d['path'])) {
                    $list[] = [
                        'path' => (string)$d['path'],
                        'name' => (string)($d['name'] ?? basename($d['path'])),
                        'type' => (string)($d['type'] ?? 'image'),
                    ];
                }
            }
        }
    }
    if (empty($list) && !empty($row['dokumentasi_path'])) {
        $list[] = [
            'path' => (string)$row['dokumentasi_path'],
            'name' => (string)($row['dokumentasi_name'] ?: basename($row['dokumentasi_path'])),
            'type' => (string)($row['dokumentasi_type'] ?: 'image'),
        ];
    }
    return $list;
}

function agenda_normalize_uploaded_files(?array $fileInput): array
{
    if (empty($fileInput) || !isset($fileInput['name'])) return [];
    if (!is_array($fileInput['name'])) {
        return !empty($fileInput['tmp_name']) ? [$fileInput] : [];
    }
    $out = [];
    $cnt = count($fileInput['name']);
    for ($i = 0; $i < $cnt; $i++) {
        if (empty($fileInput['tmp_name'][$i]) || (int)($fileInput['error'][$i] ?? 0) === UPLOAD_ERR_NO_FILE) continue;
        $out[] = [
            'name' => $fileInput['name'][$i],
            'type' => $fileInput['type'][$i] ?? '',
            'tmp_name' => $fileInput['tmp_name'][$i],
            'error' => $fileInput['error'][$i] ?? 0,
            'size' => $fileInput['size'][$i] ?? 0,
        ];
    }
    return $out;
}

function agenda_update_pelaksanaan(PDO $pdo, int $agendaId, array $input, ?array $file, int $actorUserId, bool $isAdmin = false, ?array $multiFiles = null): array
{
    agenda_ensure_schema($pdo);

    $st = $pdo->prepare("SELECT * FROM acad_agenda WHERE id = ? LIMIT 1");
    $st->execute([$agendaId]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        return ['success' => false, 'code' => 404, 'message' => 'Agenda tidak ditemukan.'];
    }

    if (!$isAdmin && (int)$row['pj_user_id'] !== $actorUserId) {
        return ['success' => false, 'code' => 403, 'message' => 'Hanya Admin atau Penanggung Jawab kegiatan yang dapat memperbarui pelaksanaan agenda ini.'];
    }

    $statusPel = trim((string)($input['status_pelaksanaan'] ?? ''));
    if (!in_array($statusPel, ['direncanakan', 'dilaksanakan', 'tidak_dilaksanakan'], true)) {
        return ['success' => false, 'code' => 400, 'message' => 'Status pelaksanaan tidak valid.'];
    }

    $catatan = trim((string)($input['catatan_pelaksanaan'] ?? ''));
    if ($statusPel === 'tidak_dilaksanakan' && $catatan === '') {
        return ['success' => false, 'code' => 400, 'message' => 'Catatan alasan kenapa kegiatan tidak dilaksanakan wajib diisi.'];
    }

    $existingDocs = agenda_decode_docs($row);
    $docList = $existingDocs;
    $docPath = $row['dokumentasi_path'];
    $docName = $row['dokumentasi_name'];
    $docType = $row['dokumentasi_type'];

    if ($statusPel === 'dilaksanakan') {
        $uploads = agenda_normalize_uploaded_files($multiFiles);
        if (empty($uploads) && !empty($file)) {
            $uploads = agenda_normalize_uploaded_files($file);
        }
        $newlyUploaded = [];
        foreach ($uploads as $uf) {
            if (count($newlyUploaded) >= 10) break;
            $up = agenda_handle_doc_upload($uf);
            if (!empty($up['error'])) {
                foreach ($newlyUploaded as $nu) safe_unlink_in_dir($nu['path'], 'uploads');
                return ['success' => false, 'code' => 400, 'message' => $up['error']];
            }
            if (!empty($up['uploaded'])) {
                $newlyUploaded[] = ['path' => $up['path'], 'name' => $up['name'], 'type' => $up['type']];
            }
        }
        if (!empty($newlyUploaded)) {
            $docList = array_merge($existingDocs, $newlyUploaded);
            $docPath = $docList[0]['path'];
            $docName = $docList[0]['name'];
            $docType = $docList[0]['type'];
        }
    } elseif ($statusPel === 'tidak_dilaksanakan') {
        if (!empty($input['clear_dokumentasi'])) {
            foreach ($existingDocs as $ed) safe_unlink_in_dir($ed['path'], 'uploads');
            $docList = [];
            $docPath = null;
            $docName = null;
            $docType = null;
        }
    }

    $upd = $pdo->prepare("
        UPDATE acad_agenda
        SET status_pelaksanaan = ?,
            dokumentasi_path = ?,
            dokumentasi_name = ?,
            dokumentasi_type = ?,
            dokumentasi_list = ?,
            catatan_pelaksanaan = ?,
            updated_pelaksanaan_by = ?,
            updated_pelaksanaan_at = NOW()
        WHERE id = ?
    ");
    $upd->execute([
        $statusPel,
        $docPath,
        $docName,
        $docType,
        !empty($docList) ? json_encode($docList) : null,
        $catatan !== '' ? $catatan : null,
        $actorUserId,
        $agendaId,
    ]);

    return ['success' => true, 'code' => 200, 'message' => 'Status pelaksanaan agenda berhasil diperbarui.'];
}
