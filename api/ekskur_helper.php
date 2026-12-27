<?php
/**
 * Shared Ekskur / Pengembangan Diri Schema & Recap Helper
 * Used across E-Academic, WebApp Guru, and WebApp Murid
 */

require_once __DIR__ . '/config.php';

function ekskur_ensure_schema($pdo = null)
{
    static $done = false;
    if ($done) return;
    $pdo = $pdo ?: db();

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ekskur (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NOT NULL DEFAULT 0,
            ref_ekskur_id INT NULL,
            nama_ekskur VARCHAR(150) NOT NULL,
            pembina_user_id INT NOT NULL,
            kuota INT NOT NULL DEFAULT 30,
            hari VARCHAR(50) NULL,
            jam VARCHAR(60) NULL,
            lokasi VARCHAR(120) NULL,
            deskripsi TEXT NULL,
            status TINYINT(1) NOT NULL DEFAULT 1,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_ekskur_ay (academic_year_id),
            INDEX idx_ekskur_pembina (pembina_user_id),
            INDEX idx_ekskur_ref (ref_ekskur_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ekskur_members (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NOT NULL DEFAULT 0,
            ekskur_id INT NOT NULL,
            student_id INT NOT NULL,
            status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
            catatan_daftar VARCHAR(255) NULL,
            catatan_approval VARCHAR(255) NULL,
            approved_by INT NULL,
            approved_at DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_ekskur_student (ekskur_id, student_id),
            INDEX idx_member_student (student_id),
            INDEX idx_member_status (ekskur_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ekskur_journals (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NOT NULL DEFAULT 0,
            ekskur_id INT NOT NULL,
            tanggal DATE NOT NULL,
            judul_kegiatan VARCHAR(200) NOT NULL,
            catatan TEXT NULL,
            foto_path VARCHAR(255) NULL,
            created_by INT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_journal_ekskur_tgl (ekskur_id, tanggal)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Auto-add foto_path / foto_paths columns for existing databases
    try {
        $colChk = $pdo->query("SHOW COLUMNS FROM acad_ekskur_journals LIKE 'foto_path'");
        if ($colChk && !$colChk->fetch()) {
            $pdo->exec("ALTER TABLE acad_ekskur_journals ADD COLUMN foto_path VARCHAR(255) NULL AFTER catatan");
        }
        $colChk2 = $pdo->query("SHOW COLUMNS FROM acad_ekskur_journals LIKE 'foto_paths'");
        if ($colChk2 && !$colChk2->fetch()) {
            $pdo->exec("ALTER TABLE acad_ekskur_journals ADD COLUMN foto_paths TEXT NULL AFTER foto_path");
        }
    } catch (Exception $e) {}

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ekskur_attendance (
            id INT AUTO_INCREMENT PRIMARY KEY,
            journal_id INT NOT NULL,
            ekskur_id INT NOT NULL,
            student_id INT NOT NULL,
            status ENUM('H','I','S','A') NOT NULL DEFAULT 'H',
            catatan_pembina VARCHAR(255) NULL,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_journal_student (journal_id, student_id),
            INDEX idx_att_ekskur_student (ekskur_id, student_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Ensure sarpras_referensi exists for Portal Admin Referensi integration
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS sarpras_referensi (
            id INT AUTO_INCREMENT PRIMARY KEY,
            kategori VARCHAR(50) NOT NULL,
            nama VARCHAR(150) NOT NULL,
            keterangan VARCHAR(255) DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_kategori (kategori)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Master Skor & Deskripsi Nilai Ekskur (per ekskur, bisa tambah/edit/hapus)
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ekskur_grade_scales (
            id INT AUTO_INCREMENT PRIMARY KEY,
            ekskur_id INT NOT NULL,
            skor VARCHAR(20) NOT NULL,
            deskripsi VARCHAR(255) NOT NULL,
            urutan INT NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_ekskur_skor (ekskur_id, skor),
            INDEX idx_scale_ekskur (ekskur_id, urutan)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Nilai Ekskur per Semester (Ganjil / Genap)
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_ekskur_grades (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NOT NULL DEFAULT 0,
            ekskur_id INT NOT NULL,
            student_id INT NOT NULL,
            semester ENUM('Ganjil','Genap') NOT NULL DEFAULT 'Ganjil',
            skor VARCHAR(20) NOT NULL DEFAULT '',
            deskripsi VARCHAR(500) NULL,
            graded_by INT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uniq_ekskur_grade (academic_year_id, ekskur_id, student_id, semester),
            INDEX idx_grade_ekskur_sem (ekskur_id, academic_year_id, semester),
            INDEX idx_grade_student (student_id, semester)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $done = true;
}

function ekskur_active_year_id()
{
    $ay = get_active_academic_year();
    return (int)($ay['id'] ?? 0);
}

function ekskur_active_year_label()
{
    $ay = get_active_academic_year();
    $ta = trim((string)($ay['tahun_ajaran'] ?? ''));
    return $ta !== '' ? $ta : '-';
}

/**
 * Return all academic_years.id sharing the same tahun_ajaran (e.g. Semester 1 & 2).
 */
function ekskur_same_school_year_ids($pdo, $academicYearId)
{
    $id = (int)$academicYearId;
    if ($id <= 0) {
        return [];
    }
    static $cache = [];
    if (isset($cache[$id])) {
        return $cache[$id];
    }
    try {
        $st = $pdo->prepare("SELECT tahun_ajaran FROM academic_years WHERE id = ? LIMIT 1");
        $st->execute([$id]);
        $ta = trim((string)$st->fetchColumn());
        if ($ta !== '') {
            $stAll = $pdo->prepare("SELECT id FROM academic_years WHERE tahun_ajaran = ? ORDER BY id ASC");
            $stAll->execute([$ta]);
            $ids = array_values(array_unique(array_map('intval', $stAll->fetchAll(PDO::FETCH_COLUMN))));
            if (!empty($ids)) {
                $cache[$id] = $ids;
                return $ids;
            }
        }
    } catch (Exception $e) {}
    $cache[$id] = [$id];
    return [$id];
}

/**
 * Decode multi-photo JSON column `foto_paths` with fallback to single `foto_path`.
 */
function ekskur_decode_journal_photos(array $j): array
{
    $out = [];
    if (!empty($j['foto_paths'])) {
        $dec = json_decode((string)$j['foto_paths'], true);
        if (is_array($dec)) {
            foreach ($dec as $p) {
                $p = trim((string)$p);
                if ($p !== '') $out[] = $p;
            }
        }
    }
    if (empty($out) && !empty($j['foto_path'])) {
        $out[] = trim((string)$j['foto_path']);
    }
    return array_values(array_unique($out));
}

/**
 * Save multiple base64/existing photos for an ekskur activity journal.
 */
function ekskur_save_journal_photos($photosInput, $ekskurId, $maxPhotos = 6): array
{
    if (empty($photosInput)) return [];
    if (is_string($photosInput)) {
        $dec = json_decode($photosInput, true);
        $photosInput = is_array($dec) ? $dec : [$photosInput];
    }
    if (!is_array($photosInput)) return [];
    $saved = [];
    foreach ($photosInput as $raw) {
        if (count($saved) >= $maxPhotos) break;
        $raw = trim((string)$raw);
        if ($raw === '') continue;
        if (strpos($raw, 'uploads/') === 0 || strpos($raw, 'http://') === 0 || strpos($raw, 'https://') === 0) {
            $saved[] = $raw;
            continue;
        }
        $p = ekskur_save_journal_photo($raw, $ekskurId);
        if ($p) $saved[] = $p;
    }
    return array_values(array_unique($saved));
}

/**
 * Save base64 data URI photo for an ekskur activity journal into uploads/ekskur/.
 * Returns relative path 'uploads/ekskur/...' or null on empty input.
 */
function ekskur_save_journal_photo($base64Data, $ekskurId)
{
    $raw = trim((string)$base64Data);
    if ($raw === '') {
        return null;
    }
    if (!preg_match('/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/is', $raw, $m)) {
        json_response(400, false, 'Format foto tidak valid. Gunakan gambar JPG, PNG, atau WEBP.');
    }
    $ext = strtolower($m[1]);
    if ($ext === 'jpeg') $ext = 'jpg';
    $binary = base64_decode(str_replace(' ', '+', $m[2]), true);
    if ($binary === false || strlen($binary) === 0) {
        json_response(400, false, 'Data foto tidak dapat dibaca.');
    }
    if (strlen($binary) > 5 * 1024 * 1024) {
        json_response(400, false, 'Ukuran foto terlalu besar (maksimal 5 MB).');
    }

    $root = realpath(__DIR__ . '/..') ?: dirname(__DIR__);
    $dir = $root . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'ekskur';
    if (!is_dir($dir)) {
        if (!@mkdir($dir, 0755, true) && !is_dir($dir)) {
            json_response(500, false, 'Gagal membuat folder penyimpanan foto ekskur.');
        }
    }

    $filename = 'ekskur_' . (int)$ekskurId . '_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    $fullPath = $dir . DIRECTORY_SEPARATOR . $filename;
    if (@file_put_contents($fullPath, $binary) === false) {
        json_response(500, false, 'Gagal menyimpan file foto kegiatan.');
    }
    return 'uploads/ekskur/' . $filename;
}

function ekskur_delete_journal_photo($relPath)
{
    $rel = ltrim(str_replace('\\', '/', trim((string)$relPath)), '/');
    if ($rel === '' || strpos($rel, 'uploads/ekskur/') !== 0) {
        return;
    }
    if (function_exists('safe_unlink_in_dir')) {
        safe_unlink_in_dir($rel, 'uploads/ekskur');
        return;
    }
    $root = realpath(__DIR__ . '/..') ?: dirname(__DIR__);
    $full = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
    if (is_file($full)) {
        @unlink($full);
    }
}

/**
 * Fetch enriched ekskur list with pembina name, approved/pending counts, and journal counts.
 * When $allowedClasses is non-empty, filters to ekskur followed by students in those classes
 * and counts approved/pending members within those classes.
 */
function ekskur_list_enriched($pdo, $academicYearId = 0, $pembinaUserId = 0, $onlyActive = false, $allowedClasses = [])
{
    ekskur_ensure_schema($pdo);

    $normClasses = array_values(array_unique(array_filter(array_map(function ($c) {
        return strtolower(trim((string)$c));
    }, is_array($allowedClasses) ? $allowedClasses : []))));

    $where = [];
    $params = [];

    if ($academicYearId > 0) {
        $sameYearIds = ekskur_same_school_year_ids($pdo, $academicYearId);
        if (!empty($sameYearIds)) {
            $ayPh = implode(',', array_fill(0, count($sameYearIds), '?'));
            $where[] = "(e.academic_year_id IN ($ayPh) OR e.academic_year_id = 0)";
            $params = array_merge($params, $sameYearIds);
        } else {
            $where[] = "(e.academic_year_id = ? OR e.academic_year_id = 0)";
            $params[] = $academicYearId;
        }
    }
    if ($pembinaUserId > 0) {
        $where[] = "e.pembina_user_id = ?";
        $params[] = $pembinaUserId;
    }
    if ($onlyActive) {
        $where[] = "e.status = 1";
    }

    $selectParams = [];
    if (!empty($normClasses)) {
        $clsPh = implode(',', array_fill(0, count($normClasses), '?'));
        $terpakaiSub = "(SELECT COUNT(*) FROM acad_ekskur_members m JOIN students sx ON sx.id = m.student_id WHERE m.ekskur_id = e.id AND m.status = 'approved' AND LOWER(TRIM(sx.kelas)) IN ($clsPh))";
        $pendingSub = "(SELECT COUNT(*) FROM acad_ekskur_members m JOIN students sx ON sx.id = m.student_id WHERE m.ekskur_id = e.id AND m.status = 'pending' AND LOWER(TRIM(sx.kelas)) IN ($clsPh))";
        $selectParams = array_merge($normClasses, $normClasses);

        $where[] = "EXISTS (SELECT 1 FROM acad_ekskur_members mx JOIN students sx ON sx.id = mx.student_id WHERE mx.ekskur_id = e.id AND mx.status IN ('approved','pending') AND LOWER(TRIM(sx.kelas)) IN ($clsPh))";
        $params = array_merge($params, $normClasses);
    } else {
        $terpakaiSub = "(SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'approved')";
        $pendingSub = "(SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'pending')";
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            e.*,
            u.nama_lengkap AS pembina_nama,
            u.username AS pembina_username,
            COALESCE(r.nama, e.nama_ekskur) AS ref_nama,
            ay.tahun_ajaran AS ay_tahun_ajaran,
            ay.semester AS ay_semester,
            {$terpakaiSub} AS terpakai,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'approved') AS terpakai_total,
            {$pendingSub} AS pending_count,
            (SELECT COUNT(*) FROM acad_ekskur_journals j WHERE j.ekskur_id = e.id) AS total_kegiatan
        FROM acad_ekskur e
        LEFT JOIN users u ON u.id = e.pembina_user_id
        LEFT JOIN sarpras_referensi r ON r.id = e.ref_ekskur_id
        LEFT JOIN academic_years ay ON ay.id = e.academic_year_id
        $whereSql
        ORDER BY e.nama_ekskur ASC, e.id DESC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute(array_merge($selectParams, $params));
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $kuota = max(0, (int)$row['kuota']);
        $terpakai = (int)$row['terpakai'];
        $terpakaiTotal = (int)($row['terpakai_total'] ?? $terpakai);
        $row['id'] = (int)$row['id'];
        $row['academic_year_id'] = (int)($row['academic_year_id'] ?? 0);
        $row['tahun_ajaran'] = (string)($row['ay_tahun_ajaran'] ?? '');
        $row['semester'] = (string)($row['ay_semester'] ?? '');
        $row['tahun_ajaran_label'] = !empty($row['ay_tahun_ajaran'])
            ? ($row['ay_tahun_ajaran'] . (!empty($row['ay_semester']) ? (' • Sem ' . $row['ay_semester']) : ''))
            : '';
        $row['ref_ekskur_id'] = $row['ref_ekskur_id'] ? (int)$row['ref_ekskur_id'] : null;
        $row['pembina_user_id'] = (int)$row['pembina_user_id'];
        $row['kuota'] = $kuota;
        $row['terpakai'] = $terpakai;
        $row['terpakai_total'] = $terpakaiTotal;
        $row['sisa'] = max(0, $kuota - $terpakaiTotal);
        $row['pending_count'] = (int)$row['pending_count'];
        $row['total_kegiatan'] = (int)$row['total_kegiatan'];
        $row['status'] = (int)$row['status'];
    }
    unset($row);

    return $rows;
}

/**
 * Build comprehensive recap for one ekskur (optionally filtered by date range and/or allowed student classes).
 */
function ekskur_build_rekap($pdo, $ekskurId, $dateFrom = '', $dateTo = '', $allowedClasses = [])
{
    ekskur_ensure_schema($pdo);

    $cleanClasses = array_values(array_unique(array_filter(array_map('trim', is_array($allowedClasses) ? $allowedClasses : []))));
    $normClasses = array_map('strtolower', $cleanClasses);

    $stmt = $pdo->prepare("
        SELECT
            e.*,
            u.nama_lengkap AS pembina_nama,
            u.username AS pembina_username,
            ay.tahun_ajaran AS ay_tahun_ajaran,
            ay.semester AS ay_semester,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'approved') AS terpakai,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'pending') AS pending_count
        FROM acad_ekskur e
        LEFT JOIN users u ON u.id = e.pembina_user_id
        LEFT JOIN academic_years ay ON ay.id = e.academic_year_id
        WHERE e.id = ?
        LIMIT 1
    ");
    $stmt->execute([$ekskurId]);
    $ekskur = $stmt->fetch();
    if (!$ekskur) {
        return null;
    }

    $ekskur['id'] = (int)$ekskur['id'];
    $ekskur['kuota'] = max(0, (int)$ekskur['kuota']);
    $ekskur['terpakai'] = (int)$ekskur['terpakai'];
    $ekskur['sisa'] = max(0, $ekskur['kuota'] - $ekskur['terpakai']);
    $ekskur['pending_count'] = (int)$ekskur['pending_count'];
    $ekskur['tahun_ajaran'] = !empty($ekskur['ay_tahun_ajaran'])
        ? (string)$ekskur['ay_tahun_ajaran']
        : ekskur_active_year_label();

    // Journals in date range
    $jWhere = ["j.ekskur_id = ?"];
    $jParams = [$ekskurId];
    if ($dateFrom !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
        $jWhere[] = "j.tanggal >= ?";
        $jParams[] = $dateFrom;
    }
    if ($dateTo !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
        $jWhere[] = "j.tanggal <= ?";
        $jParams[] = $dateTo;
    }

    $stmtJ = $pdo->prepare("
        SELECT j.*, u.nama_lengkap AS pencatat_nama
        FROM acad_ekskur_journals j
        LEFT JOIN users u ON u.id = j.created_by
        WHERE " . implode(' AND ', $jWhere) . "
        ORDER BY j.tanggal DESC, j.id DESC
    ");
    $stmtJ->execute($jParams);
    $journals = $stmtJ->fetchAll();

    $journalIds = array_map(fn($j) => (int)$j['id'], $journals);

    // Fetch all attendance rows for these journals (scoped to allowed classes if specified)
    $attByJournal = [];
    $attByStudent = [];
    if (!empty($journalIds)) {
        $in = implode(',', array_fill(0, count($journalIds), '?'));
        $attSql = "
            SELECT a.*, s.nis, s.nama AS student_nama, s.kelas AS student_kelas
            FROM acad_ekskur_attendance a
            LEFT JOIN students s ON s.id = a.student_id
            WHERE a.journal_id IN ($in)
        ";
        $attParams = $journalIds;
        if (!empty($normClasses)) {
            $clsPh = implode(',', array_fill(0, count($normClasses), '?'));
            $attSql .= " AND LOWER(TRIM(s.kelas)) IN ($clsPh)";
            $attParams = array_merge($attParams, $normClasses);
        }
        $attSql .= " ORDER BY s.kelas ASC, s.nama ASC";
        $stmtA = $pdo->prepare($attSql);
        $stmtA->execute($attParams);
        foreach ($stmtA->fetchAll() as $a) {
            $jid = (int)$a['journal_id'];
            $sid = (int)$a['student_id'];
            $st = strtoupper((string)$a['status']);
            if (!isset($attByJournal[$jid])) {
                $attByJournal[$jid] = ['H' => 0, 'I' => 0, 'S' => 0, 'A' => 0, 'items' => []];
            }
            if (isset($attByJournal[$jid][$st])) {
                $attByJournal[$jid][$st]++;
            }
            $attByJournal[$jid]['items'][] = [
                'student_id' => $sid,
                'nis' => $a['nis'] ?? '',
                'nama' => $a['student_nama'] ?? '',
                'kelas' => $a['student_kelas'] ?? '',
                'status' => $st,
                'catatan_pembina' => $a['catatan_pembina'] ?? ''
            ];

            if (!isset($attByStudent[$sid])) {
                $attByStudent[$sid] = ['H' => 0, 'I' => 0, 'S' => 0, 'A' => 0, 'notes' => []];
            }
            if (isset($attByStudent[$sid][$st])) {
                $attByStudent[$sid][$st]++;
            }
            if (!empty(trim((string)$a['catatan_pembina']))) {
                $attByStudent[$sid]['notes'][] = trim((string)$a['catatan_pembina']);
            }
        }
    }

    // Approved members (scoped to allowed classes if specified)
    $memSql = "
        SELECT m.id, m.student_id, m.status, m.approved_at, m.created_at,
               s.nis, s.nisn, s.nama, s.kelas, s.jenis_kelamin
        FROM acad_ekskur_members m
        JOIN students s ON s.id = m.student_id
        WHERE m.ekskur_id = ? AND m.status = 'approved'
    ";
    $memParams = [$ekskurId];
    if (!empty($normClasses)) {
        $clsPh = implode(',', array_fill(0, count($normClasses), '?'));
        $memSql .= " AND LOWER(TRIM(s.kelas)) IN ($clsPh)";
        $memParams = array_merge($memParams, $normClasses);
    }
    $memSql .= " ORDER BY s.kelas ASC, s.nama ASC";
    $stmtM = $pdo->prepare($memSql);
    $stmtM->execute($memParams);
    $rawMembers = $stmtM->fetchAll();

    $totalKegiatan = count($journals);
    $sumH = 0; $sumI = 0; $sumS = 0; $sumA = 0;
    $members = [];

    foreach ($rawMembers as $m) {
        $sid = (int)$m['student_id'];
        $stats = $attByStudent[$sid] ?? ['H' => 0, 'I' => 0, 'S' => 0, 'A' => 0, 'notes' => []];
        $recorded = $stats['H'] + $stats['I'] + $stats['S'] + $stats['A'];
        $denom = $totalKegiatan > 0 ? $totalKegiatan : $recorded;
        $pct = $denom > 0 ? round(($stats['H'] / $denom) * 100, 1) : 0;

        $sumH += $stats['H'];
        $sumI += $stats['I'];
        $sumS += $stats['S'];
        $sumA += $stats['A'];

        $members[] = [
            'member_id' => (int)$m['id'],
            'student_id' => $sid,
            'nis' => $m['nis'] ?? '',
            'nisn' => $m['nisn'] ?? '',
            'nama' => $m['nama'] ?? '',
            'kelas' => $m['kelas'] ?? '',
            'jenis_kelamin' => $m['jenis_kelamin'] ?? '',
            'approved_at' => $m['approved_at'],
            'hadir' => $stats['H'],
            'izin' => $stats['I'],
            'sakit' => $stats['S'],
            'alpha' => $stats['A'],
            'total_pertemuan' => $totalKegiatan,
            'persentase' => $pct,
            'catatan_terbaru' => !empty($stats['notes']) ? end($stats['notes']) : ''
        ];
    }

    $formattedJournals = [];
    foreach ($journals as $j) {
        $jid = (int)$j['id'];
        $info = $attByJournal[$jid] ?? ['H' => 0, 'I' => 0, 'S' => 0, 'A' => 0, 'items' => []];
        $formattedJournals[] = [
            'id' => $jid,
            'tanggal' => $j['tanggal'],
            'judul_kegiatan' => $j['judul_kegiatan'],
            'catatan' => $j['catatan'] ?? '',
            'foto_path' => $j['foto_path'] ?? '',
            'foto_paths' => ekskur_decode_journal_photos($j),
            'pencatat_nama' => $j['pencatat_nama'] ?? ($ekskur['pembina_nama'] ?? ''),
            'hadir' => $info['H'],
            'izin' => $info['I'],
            'sakit' => $info['S'],
            'alpha' => $info['A'],
            'attendances' => $info['items']
        ];
    }

    $totalSlots = count($members) * $totalKegiatan;
    $avgRate = $totalSlots > 0 ? round(($sumH / $totalSlots) * 100, 1) : 0;

    if (!empty($cleanClasses)) {
        $ekskur['terpakai_kelas'] = count($members);
    }

    return [
        'ekskur' => $ekskur,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
        'kelas_filter' => $cleanClasses,
        'summary' => [
            'total_peserta' => count($members),
            'total_kegiatan' => $totalKegiatan,
            'total_hadir' => $sumH,
            'total_izin' => $sumI,
            'total_sakit' => $sumS,
            'total_alpha' => $sumA,
            'rata_kehadiran' => $avgRate
        ],
        'members' => $members,
        'journals' => $formattedJournals
    ];
}

/**
 * Output downloadable Excel (.xls HTML table) for Ekskur Recap
 */
function ekskur_output_excel($rekap)
{
    $ekskur = $rekap['ekskur'];
    $members = $rekap['members'];
    $journals = $rekap['journals'];
    $summary = $rekap['summary'];
    $schoolName = get_setting('nama_sekolah', 'Sekolah');

    $slug = preg_replace('/[^a-zA-Z0-9_-]+/', '_', strtolower($ekskur['nama_ekskur'] ?? 'ekskur'));
    $filename = 'Rekap_Ekskur_' . trim($slug, '_') . '_' . date('Ymd') . '.xls';

    header('Content-Type: application/vnd.ms-excel; charset=UTF-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Cache-Control: max-age=0');

    $e = fn($v) => htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');
    $periodeTxt = ($rekap['date_from'] || $rekap['date_to'])
        ? (($rekap['date_from'] ?: 'Awal') . ' s/d ' . ($rekap['date_to'] ?: 'Sekarang'))
        : 'Semua Pertemuan';

    echo "\xEF\xBB\xBF";
    echo '<html><head><meta charset="UTF-8"><style>
        body { font-family: Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; margin-bottom: 18px; }
        th, td { border: 1px solid #334155; padding: 6px 8px; vertical-align: top; }
        th { background: #1e293b; color: #ffffff; font-weight: bold; text-align: center; }
        .meta td { border: none; padding: 3px 6px; }
        .num { text-align: center; }
        .section { font-size: 12pt; font-weight: bold; margin: 14px 0 6px; }
    </style></head><body>';

    echo '<h2 style="margin:0 0 4px;">REKAPITULASI KEGIATAN EKSKUR / PENGEMBANGAN DIRI</h2>';
    echo '<div style="margin-bottom:10px;color:#475569;">' . $e($schoolName) . '</div>';

    $kelasFilter = !empty($rekap['kelas_filter']) ? implode(', ', (array)$rekap['kelas_filter']) : '';
    echo '<table class="meta" style="width:auto;">
        <tr><td><strong>Nama Ekskur</strong></td><td>: ' . $e($ekskur['nama_ekskur']) . '</td></tr>
        <tr><td><strong>Guru / Pembina</strong></td><td>: ' . $e($ekskur['pembina_nama'] ?: '-') . '</td></tr>
        <tr><td><strong>Tahun Ajaran</strong></td><td>: ' . $e($ekskur['tahun_ajaran']) . '</td></tr>' .
        ($kelasFilter !== '' ? '<tr><td><strong>Filter Kelas Wali</strong></td><td>: ' . $e($kelasFilter) . '</td></tr>' : '') . '
        <tr><td><strong>Kuota / Peserta Aktif</strong></td><td>: ' . $e(($kelasFilter !== '' ? ($summary['total_peserta'] . ' siswa kelas wali (total ekskur ' . $ekskur['terpakai'] . '/' . $ekskur['kuota'] . ')') : ($ekskur['terpakai'] . ' / ' . $ekskur['kuota'] . ' siswa'))) . '</td></tr>
        <tr><td><strong>Periode Rekap</strong></td><td>: ' . $e($periodeTxt) . '</td></tr>
        <tr><td><strong>Total Kegiatan</strong></td><td>: ' . $e($summary['total_kegiatan'] . ' pertemuan (Rata-rata Hadir: ' . $summary['rata_kehadiran'] . '%)') . '</td></tr>
    </table>';

    echo '<div class="section">A. Daftar Nama Peserta &amp; Rekap Kehadiran</div>';
    echo '<table>
        <thead>
            <tr>
                <th>No</th>
                <th>NIS</th>
                <th>Nama Peserta</th>
                <th>Kelas</th>
                <th>Hadir (H)</th>
                <th>Izin (I)</th>
                <th>Sakit (S)</th>
                <th>Alpha (A)</th>
                <th>% Hadir</th>
                <th>Catatan Pembina Terakhir</th>
            </tr>
        </thead>
        <tbody>';
    if (empty($members)) {
        echo '<tr><td colspan="10" class="num">Belum ada peserta disetujui.</td></tr>';
    } else {
        foreach ($members as $idx => $m) {
            echo '<tr>
                <td class="num">' . ($idx + 1) . '</td>
                <td style="mso-number-format:\'@\';">' . $e($m['nis']) . '</td>
                <td>' . $e($m['nama']) . '</td>
                <td class="num">' . $e($m['kelas']) . '</td>
                <td class="num">' . (int)$m['hadir'] . '</td>
                <td class="num">' . (int)$m['izin'] . '</td>
                <td class="num">' . (int)$m['sakit'] . '</td>
                <td class="num">' . (int)$m['alpha'] . '</td>
                <td class="num">' . $e($m['persentase'] . '%') . '</td>
                <td>' . $e($m['catatan_terbaru'] ?: '-') . '</td>
            </tr>';
        }
    }
    echo '</tbody></table>';

    echo '<div class="section">B. Rekapitulasi Jurnal &amp; Catatan Kegiatan</div>';
    echo '<table>
        <thead>
            <tr>
                <th>No</th>
                <th>Tanggal</th>
                <th>Judul / Materi Kegiatan</th>
                <th>Catatan Kegiatan</th>
                <th>Hadir</th>
                <th>Izin</th>
                <th>Sakit</th>
                <th>Alpha</th>
            </tr>
        </thead>
        <tbody>';
    if (empty($journals)) {
        echo '<tr><td colspan="8" class="num">Belum ada jurnal kegiatan tercatat.</td></tr>';
    } else {
        foreach ($journals as $idx => $j) {
            echo '<tr>
                <td class="num">' . ($idx + 1) . '</td>
                <td class="num">' . $e($j['tanggal']) . '</td>
                <td>' . $e($j['judul_kegiatan']) . '</td>
                <td>' . nl2br($e($j['catatan'] ?: '-')) . '</td>
                <td class="num">' . (int)$j['hadir'] . '</td>
                <td class="num">' . (int)$j['izin'] . '</td>
                <td class="num">' . (int)$j['sakit'] . '</td>
                <td class="num">' . (int)$j['alpha'] . '</td>
            </tr>';
        }
    }
    echo '</tbody></table>';
    echo '</body></html>';
    exit;
}

/* ==================== NILAI SEMESTER EKSKUR HELPERS ==================== */

function ekskur_safe_substr(string $str, int $len): string
{
    return function_exists('mb_substr') ? mb_substr($str, 0, $len) : substr($str, 0, $len);
}

function ekskur_normalize_semester($sem = null): string
{
    $raw = strtolower(trim((string)$sem));
    if ($raw === 'genap' || $raw === '2' || strpos($raw, 'genap') !== false) return 'Genap';
    if ($raw === 'ganjil' || $raw === '1' || strpos($raw, 'ganjil') !== false) return 'Ganjil';

    $ay = get_active_academic_year();
    $aySem = strtolower(trim((string)($ay['semester'] ?? '')));
    if (strpos($aySem, 'genap') !== false || $aySem === '2') return 'Genap';
    if (strpos($aySem, 'ganjil') !== false || $aySem === '1') return 'Ganjil';

    return ((int)date('n') >= 7) ? 'Ganjil' : 'Genap';
}

function ekskur_default_grade_scales(): array
{
    return [
        ['skor' => 'A', 'deskripsi' => 'Rajin', 'urutan' => 1],
        ['skor' => 'B', 'deskripsi' => 'Baik', 'urutan' => 2],
        ['skor' => 'C', 'deskripsi' => 'Cukup', 'urutan' => 3],
        ['skor' => 'D', 'deskripsi' => 'Tidak baik', 'urutan' => 4],
        ['skor' => 'E', 'deskripsi' => 'Sangat kurang', 'urutan' => 5],
    ];
}

function ekskur_get_scales(PDO $pdo, int $ekskurId): array
{
    ekskur_ensure_schema($pdo);
    $st = $pdo->prepare("SELECT id, skor, deskripsi, urutan FROM acad_ekskur_grade_scales WHERE ekskur_id = ? ORDER BY urutan ASC, id ASC");
    $st->execute([$ekskurId]);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    if (empty($rows) && $ekskurId > 0) {
        $ins = $pdo->prepare("INSERT IGNORE INTO acad_ekskur_grade_scales (ekskur_id, skor, deskripsi, urutan) VALUES (?, ?, ?, ?)");
        foreach (ekskur_default_grade_scales() as $d) {
            $ins->execute([$ekskurId, $d['skor'], $d['deskripsi'], $d['urutan']]);
        }
        $st->execute([$ekskurId]);
        $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    }

    foreach ($rows as &$r) {
        $r['id'] = (int)$r['id'];
        $r['urutan'] = (int)$r['urutan'];
    }
    unset($r);
    return $rows;
}

function ekskur_save_scales(PDO $pdo, int $ekskurId, array $scales): array
{
    ekskur_ensure_schema($pdo);
    $clean = [];
    $seen = [];
    $order = 1;
    foreach ($scales as $s) {
        $skor = trim((string)($s['skor'] ?? ''));
        $desk = trim((string)($s['deskripsi'] ?? ''));
        if ($skor === '' || $desk === '') continue;
        $key = strtolower($skor);
        if (isset($seen[$key])) continue;
        $seen[$key] = true;
        $clean[] = [
            'skor' => ekskur_safe_substr($skor, 20),
            'deskripsi' => ekskur_safe_substr($desk, 255),
            'urutan' => $order++,
        ];
    }
    if (empty($clean)) {
        return ['success' => false, 'code' => 400, 'message' => 'Minimal harus ada 1 skor dan deskripsi.'];
    }

    try {
        $pdo->beginTransaction();
        $pdo->prepare("DELETE FROM acad_ekskur_grade_scales WHERE ekskur_id = ?")->execute([$ekskurId]);
        $ins = $pdo->prepare("INSERT INTO acad_ekskur_grade_scales (ekskur_id, skor, deskripsi, urutan) VALUES (?, ?, ?, ?)");
        foreach ($clean as $c) {
            $ins->execute([$ekskurId, $c['skor'], $c['deskripsi'], $c['urutan']]);
        }
        // Also sync existing grades that match a skor so updated descriptions reflect cleanly
        $updG = $pdo->prepare("UPDATE acad_ekskur_grades SET deskripsi = ? WHERE ekskur_id = ? AND skor = ?");
        foreach ($clean as $c) {
            $updG->execute([$c['deskripsi'], $ekskurId, $c['skor']]);
        }
        $pdo->commit();
        return ['success' => true, 'code' => 200, 'message' => 'Daftar skor & deskripsi berhasil disimpan.', 'scales' => ekskur_get_scales($pdo, $ekskurId)];
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return ['success' => false, 'code' => 500, 'message' => 'Gagal menyimpan deskripsi: ' . $e->getMessage()];
    }
}

function ekskur_get_grades_payload(PDO $pdo, int $ekskurId, string $semester = '', int $ayId = 0, array $allowedClasses = []): ?array
{
    ekskur_ensure_schema($pdo);
    $semester = ekskur_normalize_semester($semester);
    if ($ayId <= 0) $ayId = ekskur_active_year_id();

    $stEk = $pdo->prepare("
        SELECT e.*, u.nama_lengkap AS pembina_nama, ay.tahun_ajaran AS ay_tahun_ajaran
        FROM acad_ekskur e
        LEFT JOIN users u ON u.id = e.pembina_user_id
        LEFT JOIN academic_years ay ON ay.id = e.academic_year_id
        WHERE e.id = ?
        LIMIT 1
    ");
    $stEk->execute([$ekskurId]);
    $ekskur = $stEk->fetch(PDO::FETCH_ASSOC);
    if (!$ekskur) return null;

    $ekAyId = (int)($ekskur['academic_year_id'] ?? 0);
    $gradeYearIds = array_values(array_unique(array_filter(array_merge(
        ekskur_same_school_year_ids($pdo, $ayId),
        $ekAyId > 0 ? ekskur_same_school_year_ids($pdo, $ekAyId) : []
    ))));
    if (empty($gradeYearIds)) {
        $gradeYearIds = [$ayId];
    }

    $scales = ekskur_get_scales($pdo, $ekskurId);
    $scaleMap = [];
    foreach ($scales as $sc) {
        $scaleMap[strtolower(trim($sc['skor']))] = $sc['deskripsi'];
    }

    $normClasses = array_values(array_unique(array_filter(array_map(static function ($c) {
        return strtolower(trim((string)$c));
    }, $allowedClasses))));

    $whereClass = '';
    $params = [$ekskurId];
    if (!empty($normClasses)) {
        $ph = implode(',', array_fill(0, count($normClasses), '?'));
        $whereClass = " AND LOWER(TRIM(s.kelas)) IN ({$ph})";
        $params = array_merge($params, $normClasses);
    }

    $sql = "
        SELECT m.student_id, s.nis, s.nama, COALESCE(s.jenis_kelamin, '') AS jenis_kelamin, COALESCE(s.kelas, '') AS kelas
        FROM acad_ekskur_members m
        JOIN students s ON s.id = m.student_id
        WHERE m.ekskur_id = ? AND m.status = 'approved' {$whereClass}
        ORDER BY s.kelas ASC, s.nama ASC
    ";
    $st = $pdo->prepare($sql);
    $st->execute($params);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    // Load grades across all semester IDs of the same academic year (preferring active ayId, then latest)
    $gPh = implode(',', array_fill(0, count($gradeYearIds), '?'));
    $stG = $pdo->prepare("
        SELECT student_id, academic_year_id, skor, deskripsi, updated_at
        FROM acad_ekskur_grades
        WHERE ekskur_id = ? AND semester = ? AND academic_year_id IN ({$gPh})
        ORDER BY (academic_year_id = ?) DESC, updated_at DESC, id DESC
    ");
    $stG->execute(array_merge([$ekskurId, $semester], $gradeYearIds, [$ayId]));
    $gradeMap = [];
    foreach ($stG->fetchAll(PDO::FETCH_ASSOC) as $gRow) {
        $gsid = (int)$gRow['student_id'];
        if (!isset($gradeMap[$gsid])) {
            $gradeMap[$gsid] = $gRow;
        }
    }
    foreach ($rows as &$rG) {
        $gMatch = $gradeMap[(int)$rG['student_id']] ?? null;
        $rG['skor'] = $gMatch['skor'] ?? '';
        $rG['deskripsi'] = $gMatch['deskripsi'] ?? '';
        $rG['graded_at'] = $gMatch['updated_at'] ?? null;
    }
    unset($rG);

    $gradedCount = 0;
    $distribusi = [];
    foreach ($rows as &$r) {
        $r['student_id'] = (int)$r['student_id'];
        $jkRaw = strtoupper(trim((string)($r['jenis_kelamin'] ?? '')));
        if ($jkRaw === 'LAKI-LAKI' || $jkRaw === 'L') $jk = 'L';
        elseif ($jkRaw === 'PEREMPUAN' || $jkRaw === 'P') $jk = 'P';
        else $jk = $jkRaw !== '' ? ekskur_safe_substr($jkRaw, 1) : '-';
        $r['jenis_kelamin'] = $jk;

        $skor = trim((string)($r['skor'] ?? ''));
        $desk = trim((string)($r['deskripsi'] ?? ''));
        if ($skor !== '' && $desk === '' && isset($scaleMap[strtolower($skor)])) {
            $desk = $scaleMap[strtolower($skor)];
        }
        $r['skor'] = $skor;
        $r['deskripsi'] = $desk;

        if ($skor !== '') {
            $gradedCount++;
            $distribusi[$skor] = ($distribusi[$skor] ?? 0) + 1;
        }
    }
    unset($r);

    $schoolName = get_setting('nama_sekolah', 'Sekolah');
    $schoolCity = get_setting('school_city', '');
    if ($schoolCity === '') {
        $addr = get_setting('school_address', '');
        if (preg_match('/\b(Surabaya|Sidoarjo|Gresik|Malang|Jakarta|Bandung|Semarang|Yogyakarta)\b/i', $addr . ' ' . $schoolName, $m)) {
            $schoolCity = ucfirst(strtolower($m[1]));
        } else {
            $schoolCity = 'Surabaya';
        }
    }

    return [
        'ekskur' => [
            'id' => (int)$ekskur['id'],
            'nama_ekskur' => (string)$ekskur['nama_ekskur'],
            'pembina_user_id' => (int)$ekskur['pembina_user_id'],
            'pembina_nama' => (string)($ekskur['pembina_nama'] ?: 'Belum ditentukan'),
            'hari' => (string)($ekskur['hari'] ?? ''),
            'jam' => (string)($ekskur['jam'] ?? ''),
            'lokasi' => (string)($ekskur['lokasi'] ?? ''),
        ],
        'academic_year_id' => $ayId,
        'academic_year_label' => !empty($ekskur['ay_tahun_ajaran']) ? (string)$ekskur['ay_tahun_ajaran'] : ekskur_active_year_label(),
        'semester' => $semester,
        'school_name' => $schoolName,
        'school_city' => $schoolCity,
        'scales' => $scales,
        'rows' => $rows,
        'summary' => [
            'total_siswa' => count($rows),
            'sudah_dinilai' => $gradedCount,
            'belum_dinilai' => max(0, count($rows) - $gradedCount),
            'distribusi' => $distribusi,
        ],
    ];
}

function ekskur_save_grades_bulk(PDO $pdo, int $ekskurId, string $semester, array $grades, int $gradedBy, int $ayId = 0): array
{
    ekskur_ensure_schema($pdo);
    $semester = ekskur_normalize_semester($semester);
    if ($ayId <= 0) $ayId = ekskur_active_year_id();
    // Anchor grades to the ekskur's own academic_year_id so Ganjil & Genap remain unified
    $stEkAy = $pdo->prepare("SELECT academic_year_id FROM acad_ekskur WHERE id = ? LIMIT 1");
    $stEkAy->execute([$ekskurId]);
    $ekAyId = (int)$stEkAy->fetchColumn();
    if ($ekAyId > 0) {
        $ayId = $ekAyId;
    }

    $scales = ekskur_get_scales($pdo, $ekskurId);
    $scaleMap = [];
    foreach ($scales as $sc) {
        $scaleMap[strtolower(trim($sc['skor']))] = $sc['deskripsi'];
    }

    try {
        $pdo->beginTransaction();
        $stUpsert = $pdo->prepare("
            INSERT INTO acad_ekskur_grades (academic_year_id, ekskur_id, student_id, semester, skor, deskripsi, graded_by)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                skor = VALUES(skor),
                deskripsi = VALUES(deskripsi),
                graded_by = VALUES(graded_by),
                updated_at = CURRENT_TIMESTAMP
        ");
        $stDel = $pdo->prepare("
            DELETE FROM acad_ekskur_grades
            WHERE academic_year_id = ? AND ekskur_id = ? AND student_id = ? AND semester = ?
        ");

        $saved = 0;
        $cleared = 0;
        foreach ($grades as $g) {
            $sid = (int)($g['student_id'] ?? 0);
            if ($sid <= 0) continue;
            $skor = trim((string)($g['skor'] ?? ''));
            $desk = trim((string)($g['deskripsi'] ?? ''));

            if ($skor === '') {
                $stDel->execute([$ayId, $ekskurId, $sid, $semester]);
                $cleared++;
                continue;
            }

            // Always auto-resolve deskripsi from scale when empty
            if ($desk === '' && isset($scaleMap[strtolower($skor)])) {
                $desk = $scaleMap[strtolower($skor)];
            }
            $stUpsert->execute([$ayId, $ekskurId, $sid, $semester, ekskur_safe_substr($skor, 20), ekskur_safe_substr($desk, 500), $gradedBy ?: null]);
            $saved++;
        }

        $pdo->commit();
        return [
            'success' => true,
            'code' => 200,
            'message' => "Nilai Semester {$semester} berhasil disimpan ({$saved} siswa dinilai).",
            'saved' => $saved,
            'cleared' => $cleared,
        ];
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return ['success' => false, 'code' => 500, 'message' => 'Gagal menyimpan nilai ekskur: ' . $e->getMessage()];
    }
}

function ekskur_output_grades_excel(array $payload)
{
    $ek = $payload['ekskur'];
    $rows = $payload['rows'] ?? [];
    $sem = $payload['semester'] ?? 'Ganjil';
    $school = $payload['school_name'] ?? 'Sekolah';
    $city = $payload['school_city'] ?? 'Surabaya';
    $ayLabel = $payload['academic_year_label'] ?? '-';

    $safeName = preg_replace('/[^A-Za-z0-9_\-]+/', '_', (string)$ek['nama_ekskur']);
    $filename = "Laporan_Nilai_Ekskur_{$safeName}_Semester_{$sem}.xls";

    header('Content-Type: application/vnd.ms-excel; charset=UTF-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Pragma: no-cache');
    header('Expires: 0');

    $e = static fn($v) => htmlspecialchars((string)$v, ENT_QUOTES, 'UTF-8');
    $months = [1=>'Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    $tglCetak = date('j') . ' ' . ($months[(int)date('n')] ?? date('M')) . ' ' . date('Y');

    echo "\xEF\xBB\xBF<!DOCTYPE html><html><head><meta charset='UTF-8'><style>
        body { font-family: Arial, sans-serif; font-size: 11pt; color: #000; }
        table { border-collapse: collapse; width: 100%; }
        th, td { border: 1px solid #000; padding: 6px 8px; font-size: 10pt; }
        th { background: #f3f4f6; text-align: center; font-weight: bold; }
        .center { text-align: center; }
        .noborder td { border: none !important; padding: 2px 4px; }
    </style></head><body>";

    echo "<h3 style='text-align:center;margin:0;'>LAPORAN NILAI EKSTRAKURIKULER</h3>";
    echo "<h4 style='text-align:center;margin:2px 0;'>" . $e($school) . "</h4>";
    echo "<p style='text-align:center;margin:2px 0 14px;'>Tahun Pelajaran: " . $e($ayLabel) . " &bull; Semester: " . $e($sem) . "</p>";

    echo "<table class='noborder' style='margin-bottom:10px;'>
        <tr><td style='width:140px;'><strong>Ekstrakurikuler</strong></td><td>: " . $e($ek['nama_ekskur']) . "</td></tr>
        <tr><td><strong>Guru / Pembina</strong></td><td>: " . $e($ek['pembina_nama']) . "</td></tr>
        <tr><td><strong>Semester</strong></td><td>: " . $e($sem) . "</td></tr>
    </table>";

    echo "<table>
        <thead>
            <tr>
                <th style='width:40px;'>No</th>
                <th style='width:90px;'>NIS</th>
                <th style='min-width:180px;'>Nama</th>
                <th style='width:50px;'>L/P</th>
                <th style='width:90px;'>Kelas</th>
                <th style='width:70px;'>Nilai</th>
                <th style='min-width:220px;'>Deskripsi</th>
            </tr>
        </thead>
        <tbody>";

    if (empty($rows)) {
        echo "<tr><td colspan='7' class='center' style='padding:16px;'>Belum ada peserta ekskur yang disetujui.</td></tr>";
    } else {
        foreach ($rows as $i => $r) {
            echo "<tr>
                <td class='center'>" . ($i + 1) . "</td>
                <td class='center'>" . $e($r['nis'] ?: '-') . "</td>
                <td>" . $e($r['nama']) . "</td>
                <td class='center'>" . $e($r['jenis_kelamin'] ?: '-') . "</td>
                <td class='center'>" . $e($r['kelas'] ?: '-') . "</td>
                <td class='center'><strong>" . $e($r['skor'] ?: '-') . "</strong></td>
                <td>" . $e($r['deskripsi'] ?: '-') . "</td>
            </tr>";
        }
    }
    echo "</tbody></table>";

    echo "<br><table class='noborder'>
        <tr><td colspan='4'></td><td colspan='3'>" . $e($city) . ", " . $e($tglCetak) . "</td></tr>
        <tr><td colspan='4'></td><td colspan='3'>Pembina Ekstrakurikuler</td></tr>
        <tr><td colspan='7' style='height:48px;'></td></tr>
        <tr><td colspan='4'></td><td colspan='3'><u><strong>" . $e($ek['pembina_nama']) . "</strong></u></td></tr>
    </table>";
    echo "</body></html>";
    exit;
}
