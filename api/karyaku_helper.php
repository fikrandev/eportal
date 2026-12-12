<?php
/**
 * Shared Karyaku (My Portofolio) Helper
 * Digunakan bersama oleh E-Academic (Admin/Kurikulum), WebApp Guru, dan WebApp Murid
 */

require_once __DIR__ . '/config.php';

function karyaku_ensure_schema(PDO $pdo): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_karyaku_jenis (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nama VARCHAR(120) NOT NULL,
            deskripsi VARCHAR(255) NULL DEFAULT NULL,
            urutan INT NOT NULL DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_karyaku_jenis_nama (nama)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_karyaku (
            id INT AUTO_INCREMENT PRIMARY KEY,
            academic_year_id INT NULL DEFAULT NULL,
            owner_type ENUM('student', 'guru') NOT NULL,
            owner_id INT NOT NULL,
            judul VARCHAR(200) NOT NULL,
            tanggal_karya DATE NULL DEFAULT NULL,
            jenis_id INT NULL DEFAULT NULL,
            jenis_nama VARCHAR(120) NOT NULL,
            tipe_karya ENUM('personal', 'tim') NOT NULL DEFAULT 'personal',
            deskripsi TEXT NULL DEFAULT NULL,
            pembina_user_id INT NULL DEFAULT NULL,
            file_path VARCHAR(255) NULL DEFAULT NULL,
            file_name VARCHAR(255) NULL DEFAULT NULL,
            file_type VARCHAR(30) NULL DEFAULT NULL,
            status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
            approved_by INT NULL DEFAULT NULL,
            approved_by_name VARCHAR(150) NULL DEFAULT NULL,
            approved_at DATETIME NULL DEFAULT NULL,
            catatan_approval TEXT NULL DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY idx_karyaku_owner (owner_type, owner_id),
            KEY idx_karyaku_pembina (pembina_user_id),
            KEY idx_karyaku_status (status),
            KEY idx_karyaku_ay (academic_year_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS acad_karyaku_members (
            id INT AUTO_INCREMENT PRIMARY KEY,
            karyaku_id INT NOT NULL,
            member_type ENUM('student', 'guru') NOT NULL,
            member_id INT NOT NULL,
            member_kelas VARCHAR(60) NULL DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_karyaku_member (karyaku_id, member_type, member_id),
            KEY idx_km_member (member_type, member_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    // Auto-upgrade existing acad_karyaku with tanggal_karya column
    try {
        $colTgl = $pdo->query("SHOW COLUMNS FROM acad_karyaku LIKE 'tanggal_karya'");
        if ($colTgl && !$colTgl->fetch()) {
            $pdo->exec("ALTER TABLE acad_karyaku ADD COLUMN tanggal_karya DATE NULL DEFAULT NULL AFTER judul");
            $pdo->exec("UPDATE acad_karyaku SET tanggal_karya = DATE(created_at) WHERE tanggal_karya IS NULL");
        }
    } catch (Exception $e) {}

    // Seed default Jenis Karya once if table is empty
    try {
        $cnt = (int)$pdo->query("SELECT COUNT(*) FROM acad_karyaku_jenis")->fetchColumn();
        if ($cnt === 0) {
            $defaults = [
                ['Karya Tulis Ilmiah', 'Penelitian, makalah, esai ilmiah', 1],
                ['Seni & Desain', 'Lukisan, poster, desain grafis, kriya', 2],
                ['Teknologi & Inovasi', 'Aplikasi, robotik, proyek sains/rekayasa', 3],
                ['Karya Sastra', 'Puisi, cerpen, novel, artikel', 4],
                ['Video & Fotografi', 'Film pendek, dokumenter, fotografi', 5],
                ['Inovasi Pembelajaran', 'Media ajar, modul, PTK, best practice', 6],
                ['Lainnya', 'Karya dan prestasi lainnya', 7],
            ];
            $ins = $pdo->prepare("INSERT IGNORE INTO acad_karyaku_jenis (nama, deskripsi, urutan) VALUES (?, ?, ?)");
            foreach ($defaults as $d) {
                $ins->execute($d);
            }
        }
    } catch (Exception $e) {}
}

function karyaku_active_year_id(): ?int
{
    $ay = get_active_academic_year();
    return !empty($ay['id']) ? (int)$ay['id'] : null;
}

function karyaku_list_jenis(PDO $pdo): array
{
    karyaku_ensure_schema($pdo);
    return $pdo->query("SELECT id, nama, deskripsi, urutan FROM acad_karyaku_jenis ORDER BY urutan ASC, nama ASC")->fetchAll(PDO::FETCH_ASSOC);
}

function karyaku_list_teachers(PDO $pdo): array
{
    return $pdo->query("
        SELECT id, username, nama_lengkap, jabatan, tupoksi, role
        FROM users
        WHERE status = 1 AND role IN ('guru', 'admin', 'superadmin')
        ORDER BY (role = 'guru') DESC, nama_lengkap ASC
    ")->fetchAll(PDO::FETCH_ASSOC);
}

function karyaku_list_classes(PDO $pdo): array
{
    $ayId = karyaku_active_year_id();
    $sql = "SELECT DISTINCT kelas FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') AND kelas IS NOT NULL AND kelas != ''";
    $params = [];
    if ($ayId) {
        $sql .= " AND academic_year_id = ?";
        $params[] = $ayId;
    }
    $sql .= " ORDER BY kelas ASC";
    $st = $pdo->prepare($sql);
    $st->execute($params);
    return $st->fetchAll(PDO::FETCH_COLUMN);
}

function karyaku_list_students_by_class(PDO $pdo, string $kelas = ''): array
{
    $ayId = karyaku_active_year_id();
    $w = ["status = 1", "(status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')"];
    $p = [];
    if ($ayId) {
        $w[] = "academic_year_id = ?";
        $p[] = $ayId;
    }
    if ($kelas !== '') {
        $w[] = "kelas = ?";
        $p[] = $kelas;
    }
    $st = $pdo->prepare("SELECT id, nis, nama, kelas FROM students WHERE " . implode(' AND ', $w) . " ORDER BY kelas ASC, nama ASC");
    $st->execute($p);
    return $st->fetchAll(PDO::FETCH_ASSOC);
}

function karyaku_handle_file_upload(?array $file): array
{
    if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return ['uploaded' => false];
    }
    if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
        return ['uploaded' => false, 'error' => 'Gagal mengunggah lampiran karya.'];
    }
    $maxBytes = defined('MAX_UPLOAD_SIZE') ? (int)MAX_UPLOAD_SIZE : (5 * 1024 * 1024);
    if (($file['size'] ?? 0) > $maxBytes) {
        $mb = round($maxBytes / (1024 * 1024));
        return ['uploaded' => false, 'error' => "Ukuran file maksimal {$mb}MB."];
    }
    $ext = strtolower(pathinfo((string)($file['name'] ?? ''), PATHINFO_EXTENSION));
    $allowed = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf'];
    if (!in_array($ext, $allowed, true)) {
        return ['uploaded' => false, 'error' => 'Format file harus Gambar (JPG/PNG/WEBP/GIF) atau PDF.'];
    }
    $res = handle_upload($file, 'karyaku', $allowed);
    if (empty($res['success'])) {
        return ['uploaded' => false, 'error' => $res['message'] ?? 'Upload gagal.'];
    }
    return [
        'uploaded' => true,
        'path' => $res['path'],
        'name' => basename((string)($file['name'] ?? $res['filename'])),
        'type' => ($ext === 'pdf') ? 'pdf' : 'image',
    ];
}

/**
 * Enrich a list of acad_karyaku rows with owner details, pembina name, and team members.
 */
function karyaku_enrich_rows(PDO $pdo, array $rows): array
{
    if (empty($rows)) {
        return [];
    }

    $ids = array_map(static fn($r) => (int)$r['id'], $rows);
    $studentIds = [];
    $userIds = [];

    foreach ($rows as $r) {
        if ($r['owner_type'] === 'student') {
            $studentIds[] = (int)$r['owner_id'];
        } else {
            $userIds[] = (int)$r['owner_id'];
        }
        if (!empty($r['pembina_user_id'])) {
            $userIds[] = (int)$r['pembina_user_id'];
        }
    }

    // Fetch all team members for these karya IDs
    $ph = implode(',', array_fill(0, count($ids), '?'));
    $stM = $pdo->prepare("SELECT * FROM acad_karyaku_members WHERE karyaku_id IN ({$ph}) ORDER BY id ASC");
    $stM->execute($ids);
    $membersByKarya = [];
    foreach ($stM->fetchAll(PDO::FETCH_ASSOC) as $m) {
        $kid = (int)$m['karyaku_id'];
        $membersByKarya[$kid][] = $m;
        if ($m['member_type'] === 'student') {
            $studentIds[] = (int)$m['member_id'];
        } else {
            $userIds[] = (int)$m['member_id'];
        }
    }

    // Batch fetch students & users
    $studentMap = [];
    $studentIds = array_values(array_unique(array_filter($studentIds)));
    if (!empty($studentIds)) {
        $phS = implode(',', array_fill(0, count($studentIds), '?'));
        $stS = $pdo->prepare("SELECT id, nis, nama, kelas FROM students WHERE id IN ({$phS})");
        $stS->execute($studentIds);
        foreach ($stS->fetchAll(PDO::FETCH_ASSOC) as $s) {
            $studentMap[(int)$s['id']] = $s;
        }
    }

    $userMap = [];
    $userIds = array_values(array_unique(array_filter($userIds)));
    if (!empty($userIds)) {
        $phU = implode(',', array_fill(0, count($userIds), '?'));
        $stU = $pdo->prepare("SELECT id, username, nama_lengkap, jabatan, tupoksi FROM users WHERE id IN ({$phU})");
        $stU->execute($userIds);
        foreach ($stU->fetchAll(PDO::FETCH_ASSOC) as $u) {
            $userMap[(int)$u['id']] = $u;
        }
    }

    $out = [];
    foreach ($rows as $r) {
        $kid = (int)$r['id'];
        $ownerType = $r['owner_type'];
        $ownerId = (int)$r['owner_id'];
        if ($ownerType === 'student') {
            $stInfo = $studentMap[$ownerId] ?? null;
            $ownerName = $stInfo['nama'] ?? ('Murid #' . $ownerId);
            $ownerSub = $stInfo['kelas'] ?? '-';
            $ownerIdent = $stInfo['nis'] ?? '';
        } else {
            $uInfo = $userMap[$ownerId] ?? null;
            $ownerName = $uInfo['nama_lengkap'] ?? ('Guru #' . $ownerId);
            $ownerSub = trim((string)(($uInfo['jabatan'] ?? '') ?: ($uInfo['tupoksi'] ?? '') ?: 'PTK / Guru'));
            $ownerIdent = $uInfo['username'] ?? '';
        }

        $pembinaId = !empty($r['pembina_user_id']) ? (int)$r['pembina_user_id'] : null;
        $pembinaName = $pembinaId && isset($userMap[$pembinaId]) ? $userMap[$pembinaId]['nama_lengkap'] : '';

        $members = [];
        foreach (($membersByKarya[$kid] ?? []) as $m) {
            $mt = $m['member_type'];
            $mid = (int)$m['member_id'];
            if ($mt === 'student') {
                $ms = $studentMap[$mid] ?? null;
                $members[] = [
                    'member_type' => 'student',
                    'member_id' => $mid,
                    'nama' => $ms['nama'] ?? ('Murid #' . $mid),
                    'kelas' => $ms['kelas'] ?? ($m['member_kelas'] ?? ''),
                    'identifier' => $ms['nis'] ?? '',
                ];
            } else {
                $mu = $userMap[$mid] ?? null;
                $members[] = [
                    'member_type' => 'guru',
                    'member_id' => $mid,
                    'nama' => $mu['nama_lengkap'] ?? ('Guru #' . $mid),
                    'kelas' => trim((string)(($mu['jabatan'] ?? '') ?: 'Guru / PTK')),
                    'identifier' => $mu['username'] ?? '',
                ];
            }
        }

        $out[] = [
            'id' => $kid,
            'academic_year_id' => $r['academic_year_id'] ? (int)$r['academic_year_id'] : null,
            'owner_type' => $ownerType,
            'owner_label' => $ownerType === 'student' ? 'Murid' : 'Guru',
            'owner_id' => $ownerId,
            'owner_nama' => $ownerName,
            'owner_sub' => $ownerSub,
            'owner_identifier' => $ownerIdent,
            'judul' => (string)$r['judul'],
            'tanggal_karya' => !empty($r['tanggal_karya']) ? (string)$r['tanggal_karya'] : (!empty($r['created_at']) ? substr((string)$r['created_at'], 0, 10) : ''),
            'jenis_id' => $r['jenis_id'] ? (int)$r['jenis_id'] : null,
            'jenis_nama' => (string)$r['jenis_nama'],
            'tipe_karya' => (string)$r['tipe_karya'],
            'deskripsi' => (string)($r['deskripsi'] ?? ''),
            'pembina_user_id' => $pembinaId,
            'pembina_nama' => $pembinaName,
            'file_path' => (string)($r['file_path'] ?? ''),
            'file_name' => (string)($r['file_name'] ?? ''),
            'file_type' => (string)($r['file_type'] ?? ''),
            'status' => (string)$r['status'],
            'approved_by' => $r['approved_by'] ? (int)$r['approved_by'] : null,
            'approved_by_name' => (string)($r['approved_by_name'] ?? ''),
            'approved_at' => $r['approved_at'],
            'catatan_approval' => (string)($r['catatan_approval'] ?? ''),
            'created_at' => $r['created_at'],
            'updated_at' => $r['updated_at'],
            'members' => $members,
        ];
    }

    return $out;
}

/**
 * Create a new Karyaku entry with optional team members and uploaded file.
 */
function karyaku_create(PDO $pdo, string $ownerType, int $ownerId, array $input, ?array $file = null): array
{
    karyaku_ensure_schema($pdo);

    $judul = trim((string)($input['judul'] ?? ''));
    $rawTgl = trim((string)($input['tanggal_karya'] ?? $input['tanggal'] ?? ''));
    $tanggalKarya = (preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawTgl) && strtotime($rawTgl) !== false)
        ? $rawTgl
        : date('Y-m-d');
    $jenisId = !empty($input['jenis_id']) ? (int)$input['jenis_id'] : null;
    $jenisNama = trim((string)($input['jenis_nama'] ?? ''));
    $tipeKarya = strtolower(trim((string)($input['tipe_karya'] ?? 'personal')));
    if (!in_array($tipeKarya, ['personal', 'tim'], true)) {
        $tipeKarya = 'personal';
    }
    $deskripsi = trim((string)($input['deskripsi'] ?? ''));
    $pembinaId = !empty($input['pembina_user_id']) ? (int)$input['pembina_user_id'] : null;

    if ($jenisId) {
        $stJ = $pdo->prepare("SELECT nama FROM acad_karyaku_jenis WHERE id = ? LIMIT 1");
        $stJ->execute([$jenisId]);
        $foundJ = $stJ->fetchColumn();
        if ($foundJ) {
            $jenisNama = (string)$foundJ;
        }
    }

    if ($judul === '') {
        return ['success' => false, 'code' => 400, 'message' => 'Judul karya wajib diisi.'];
    }
    if ($jenisNama === '') {
        return ['success' => false, 'code' => 400, 'message' => 'Jenis karya wajib dipilih.'];
    }
    if ($ownerType === 'student' && !$pembinaId) {
        return ['success' => false, 'code' => 400, 'message' => 'Guru Pembina wajib dipilih.'];
    }
    if ($ownerType === 'guru') {
        $pembinaId = null; // Karya guru menunggu approval dari Admin
    }

    // Parse team members (JSON string or array)
    $rawMembers = $input['members'] ?? [];
    if (is_string($rawMembers)) {
        $decoded = json_decode($rawMembers, true);
        $rawMembers = is_array($decoded) ? $decoded : [];
    }
    $cleanMembers = [];
    if ($tipeKarya === 'tim' && is_array($rawMembers)) {
        foreach ($rawMembers as $m) {
            if (!is_array($m)) continue;
            $mt = (($m['member_type'] ?? '') === 'guru') ? 'guru' : 'student';
            $mid = (int)($m['member_id'] ?? 0);
            if ($mid <= 0) continue;
            if ($mt === $ownerType && $mid === $ownerId) continue; // owner is implicitly creator
            $cleanMembers[$mt . ':' . $mid] = [
                'member_type' => $mt,
                'member_id' => $mid,
                'member_kelas' => trim((string)($m['member_kelas'] ?? $m['kelas'] ?? '')),
            ];
        }
    }

    if ($tipeKarya === 'tim' && empty($cleanMembers)) {
        return ['success' => false, 'code' => 400, 'message' => 'Untuk karya bertipe Tim, pilih minimal 1 anggota tim.'];
    }

    // Handle optional file upload (Image / PDF)
    $upload = karyaku_handle_file_upload($file);
    if (!empty($upload['error'])) {
        return ['success' => false, 'code' => 400, 'message' => $upload['error']];
    }

    $ayId = karyaku_active_year_id();

    $pdo->beginTransaction();
    try {
        $ins = $pdo->prepare("
            INSERT INTO acad_karyaku
                (academic_year_id, owner_type, owner_id, judul, tanggal_karya, jenis_id, jenis_nama, tipe_karya, deskripsi, pembina_user_id, file_path, file_name, file_type, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        ");
        $ins->execute([
            $ayId,
            $ownerType,
            $ownerId,
            $judul,
            $tanggalKarya,
            $jenisId,
            $jenisNama,
            $tipeKarya,
            $deskripsi !== '' ? $deskripsi : null,
            $pembinaId,
            $upload['uploaded'] ? $upload['path'] : null,
            $upload['uploaded'] ? $upload['name'] : null,
            $upload['uploaded'] ? $upload['type'] : null,
        ]);
        $karyakuId = (int)$pdo->lastInsertId();

        if ($tipeKarya === 'tim' && !empty($cleanMembers)) {
            $insM = $pdo->prepare("
                INSERT IGNORE INTO acad_karyaku_members (karyaku_id, member_type, member_id, member_kelas)
                VALUES (?, ?, ?, ?)
            ");
            foreach ($cleanMembers as $cm) {
                $insM->execute([$karyakuId, $cm['member_type'], $cm['member_id'], $cm['member_kelas'] !== '' ? $cm['member_kelas'] : null]);
            }
        }

        $pdo->commit();
        $stNew = $pdo->prepare("SELECT * FROM acad_karyaku WHERE id = ? LIMIT 1");
        $stNew->execute([$karyakuId]);
        $enriched = karyaku_enrich_rows($pdo, $stNew->fetchAll(PDO::FETCH_ASSOC));

        $waitMsg = $ownerType === 'student'
            ? 'Karya berhasil disimpan dan menunggu approval dari Guru Pembina.'
            : 'Karya berhasil disimpan dan menunggu approval dari Admin.';

        return [
            'success' => true,
            'code' => 201,
            'message' => $waitMsg,
            'data' => $enriched[0] ?? null,
        ];
    } catch (Exception $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return ['success' => false, 'code' => 500, 'message' => 'Gagal menyimpan karya: ' . $e->getMessage()];
    }
}

/**
 * List works for a Student:
 * - All works created by this student (pending / approved / rejected)
 * - PLUS all APPROVED team works where this student is listed in acad_karyaku_members
 */
function karyaku_list_for_student(PDO $pdo, int $studentId): array
{
    karyaku_ensure_schema($pdo);
    $st = $pdo->prepare("
        SELECT DISTINCT k.*
        FROM acad_karyaku k
        LEFT JOIN acad_karyaku_members m
          ON m.karyaku_id = k.id AND m.member_type = 'student' AND m.member_id = ?
        WHERE (k.owner_type = 'student' AND k.owner_id = ?)
           OR (m.id IS NOT NULL AND k.status = 'approved')
        ORDER BY k.created_at DESC, k.id DESC
    ");
    $st->execute([$studentId, $studentId]);
    $items = karyaku_enrich_rows($pdo, $st->fetchAll(PDO::FETCH_ASSOC));
    foreach ($items as &$it) {
        $it['is_owner'] = ($it['owner_type'] === 'student' && (int)$it['owner_id'] === $studentId);
    }
    unset($it);
    return $items;
}

/**
 * List works for a Guru:
 * - my_works: works owned by this guru (all statuses) + APPROVED team works where this guru is a member
 * - bimbingan: student works where pembina_user_id = this guru (for approval!)
 */
function karyaku_list_for_guru(PDO $pdo, int $userId): array
{
    karyaku_ensure_schema($pdo);
    $stMy = $pdo->prepare("
        SELECT DISTINCT k.*
        FROM acad_karyaku k
        LEFT JOIN acad_karyaku_members m
          ON m.karyaku_id = k.id AND m.member_type = 'guru' AND m.member_id = ?
        WHERE (k.owner_type = 'guru' AND k.owner_id = ?)
           OR (m.id IS NOT NULL AND k.status = 'approved')
        ORDER BY k.created_at DESC, k.id DESC
    ");
    $stMy->execute([$userId, $userId]);
    $myWorks = karyaku_enrich_rows($pdo, $stMy->fetchAll(PDO::FETCH_ASSOC));
    foreach ($myWorks as &$it) {
        $it['is_owner'] = ($it['owner_type'] === 'guru' && (int)$it['owner_id'] === $userId);
    }
    unset($it);

    $stBimb = $pdo->prepare("
        SELECT * FROM acad_karyaku
        WHERE owner_type = 'student' AND pembina_user_id = ?
        ORDER BY (status = 'pending') DESC, created_at DESC, id DESC
    ");
    $stBimb->execute([$userId]);
    $bimbingan = karyaku_enrich_rows($pdo, $stBimb->fetchAll(PDO::FETCH_ASSOC));

    return [
        'my_works' => $myWorks,
        'bimbingan' => $bimbingan,
        'pending_bimbingan' => count(array_filter($bimbingan, static fn($b) => $b['status'] === 'pending')),
    ];
}

/**
 * Approve or Reject a Karyaku entry.
 */
function karyaku_set_approval(PDO $pdo, int $karyakuId, string $decision, int $approverId, string $approverName, string $catatan = '', bool $isAdmin = false): array
{
    karyaku_ensure_schema($pdo);
    if (!in_array($decision, ['approved', 'rejected', 'pending'], true)) {
        return ['success' => false, 'code' => 400, 'message' => 'Status approval tidak valid.'];
    }

    $st = $pdo->prepare("SELECT * FROM acad_karyaku WHERE id = ? LIMIT 1");
    $st->execute([$karyakuId]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        return ['success' => false, 'code' => 404, 'message' => 'Data karya tidak ditemukan.'];
    }

    if (!$isAdmin) {
        // Non-admin teacher can only approve/reject student works where they are the Pembina
        if ($row['owner_type'] !== 'student' || (int)$row['pembina_user_id'] !== $approverId) {
            return ['success' => false, 'code' => 403, 'message' => 'Anda bukan Pembina yang ditunjuk untuk karya ini.'];
        }
    }

    $upd = $pdo->prepare("
        UPDATE acad_karyaku
        SET status = ?,
            approved_by = ?,
            approved_by_name = ?,
            approved_at = NOW(),
            catatan_approval = ?
        WHERE id = ?
    ");
    $upd->execute([$decision, $approverId, $approverName, trim($catatan) !== '' ? trim($catatan) : null, $karyakuId]);

    $msg = $decision === 'approved'
        ? 'Karya berhasil disetujui (Approved). Jika karya tim, karya kini otomatis muncul di portofolio semua anggota tim.'
        : ($decision === 'rejected' ? 'Karya ditolak.' : 'Status karya dikembalikan ke Menunggu Approval.');

    return ['success' => true, 'code' => 200, 'message' => $msg];
}
