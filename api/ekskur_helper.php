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
            created_by INT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_journal_ekskur_tgl (ekskur_id, tanggal)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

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
    $sem = trim((string)($ay['semester'] ?? ''));
    if ($ta !== '' && $sem !== '') return $ta . ' (' . $sem . ')';
    return $ta !== '' ? $ta : '-';
}

/**
 * Fetch enriched ekskur list with pembina name, approved/pending counts, and journal counts.
 */
function ekskur_list_enriched($pdo, $academicYearId = 0, $pembinaUserId = 0, $onlyActive = false)
{
    ekskur_ensure_schema($pdo);

    $where = [];
    $params = [];

    if ($academicYearId > 0) {
        $where[] = "(e.academic_year_id = ? OR e.academic_year_id = 0)";
        $params[] = $academicYearId;
    }
    if ($pembinaUserId > 0) {
        $where[] = "e.pembina_user_id = ?";
        $params[] = $pembinaUserId;
    }
    if ($onlyActive) {
        $where[] = "e.status = 1";
    }

    $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

    $sql = "
        SELECT
            e.*,
            u.nama_lengkap AS pembina_nama,
            u.username AS pembina_username,
            COALESCE(r.nama, e.nama_ekskur) AS ref_nama,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'approved') AS terpakai,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'pending') AS pending_count,
            (SELECT COUNT(*) FROM acad_ekskur_journals j WHERE j.ekskur_id = e.id) AS total_kegiatan
        FROM acad_ekskur e
        LEFT JOIN users u ON u.id = e.pembina_user_id
        LEFT JOIN sarpras_referensi r ON r.id = e.ref_ekskur_id
        $whereSql
        ORDER BY e.nama_ekskur ASC, e.id DESC
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $kuota = max(0, (int)$row['kuota']);
        $terpakai = (int)$row['terpakai'];
        $row['id'] = (int)$row['id'];
        $row['ref_ekskur_id'] = $row['ref_ekskur_id'] ? (int)$row['ref_ekskur_id'] : null;
        $row['pembina_user_id'] = (int)$row['pembina_user_id'];
        $row['kuota'] = $kuota;
        $row['terpakai'] = $terpakai;
        $row['sisa'] = max(0, $kuota - $terpakai);
        $row['pending_count'] = (int)$row['pending_count'];
        $row['total_kegiatan'] = (int)$row['total_kegiatan'];
        $row['status'] = (int)$row['status'];
    }
    unset($row);

    return $rows;
}

/**
 * Build comprehensive recap for one ekskur (optionally filtered by date range).
 */
function ekskur_build_rekap($pdo, $ekskurId, $dateFrom = '', $dateTo = '')
{
    ekskur_ensure_schema($pdo);

    $stmt = $pdo->prepare("
        SELECT
            e.*,
            u.nama_lengkap AS pembina_nama,
            u.username AS pembina_username,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'approved') AS terpakai,
            (SELECT COUNT(*) FROM acad_ekskur_members m WHERE m.ekskur_id = e.id AND m.status = 'pending') AS pending_count
        FROM acad_ekskur e
        LEFT JOIN users u ON u.id = e.pembina_user_id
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
    $ekskur['tahun_ajaran'] = ekskur_active_year_label();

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

    // Fetch all attendance rows for these journals
    $attByJournal = [];
    $attByStudent = [];
    if (!empty($journalIds)) {
        $in = implode(',', array_fill(0, count($journalIds), '?'));
        $stmtA = $pdo->prepare("
            SELECT a.*, s.nis, s.nama AS student_nama, s.kelas AS student_kelas
            FROM acad_ekskur_attendance a
            LEFT JOIN students s ON s.id = a.student_id
            WHERE a.journal_id IN ($in)
            ORDER BY s.kelas ASC, s.nama ASC
        ");
        $stmtA->execute($journalIds);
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

    // Approved members
    $stmtM = $pdo->prepare("
        SELECT m.id, m.student_id, m.status, m.approved_at, m.created_at,
               s.nis, s.nisn, s.nama, s.kelas, s.jenis_kelamin
        FROM acad_ekskur_members m
        JOIN students s ON s.id = m.student_id
        WHERE m.ekskur_id = ? AND m.status = 'approved'
        ORDER BY s.kelas ASC, s.nama ASC
    ");
    $stmtM->execute([$ekskurId]);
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

    return [
        'ekskur' => $ekskur,
        'date_from' => $dateFrom,
        'date_to' => $dateTo,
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
    $schoolName = get_setting('school_name', 'Sekolah');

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

    echo '<table class="meta" style="width:auto;">
        <tr><td><strong>Nama Ekskur</strong></td><td>: ' . $e($ekskur['nama_ekskur']) . '</td></tr>
        <tr><td><strong>Guru / Pembina</strong></td><td>: ' . $e($ekskur['pembina_nama'] ?: '-') . '</td></tr>
        <tr><td><strong>Tahun Ajaran</strong></td><td>: ' . $e($ekskur['tahun_ajaran']) . '</td></tr>
        <tr><td><strong>Kuota / Peserta Aktif</strong></td><td>: ' . $e($ekskur['terpakai'] . ' / ' . $ekskur['kuota'] . ' siswa') . '</td></tr>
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
