<?php
/**
 * E-Curriculum Buku Penghubung API
 */
require_once __DIR__ . '/auth_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../../api/notifications.php';

$user = acad_auth();
$rbac = $user['rbac'] ?? module_rbac_resolve('e-academic', $user);
$action = isset($_GET['action']) ? $_GET['action'] : '';

if (in_array($action, ['list', 'student_detail', 'list_types'], true)) {
    module_rbac_require_view($rbac, 'buku_penghubung');
} elseif (in_array($action, ['create', 'update', 'delete', 'save_type', 'delete_type'], true)) {
    module_rbac_require_edit($rbac, 'buku_penghubung');
}

switch ($action) {
    case 'list':
        listBuku($user);
        break;
    case 'create':
        createBuku($user);
        break;
    case 'update':
        updateBuku($user);
        break;
    case 'delete':
        deleteBuku($user);
        break;
    case 'student_detail':
        studentDetail($user);
        break;
    case 'list_types':
        listBukuTypes($user);
        break;
    case 'save_type':
        saveBukuType($user);
        break;
    case 'delete_type':
        deleteBukuType($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

function ensure_buku_tables() {
    static $done = false;
    if ($done) return;
    $done = true;
    try {
        $pdo = db();
        $cols = [];
        foreach ($pdo->query("SHOW COLUMNS FROM acad_buku_penghubung")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $cols[$c['Field']] = true;
        }
        if (empty($cols['fotos'])) {
            $pdo->exec("ALTER TABLE acad_buku_penghubung ADD COLUMN fotos TEXT NULL DEFAULT NULL AFTER foto");
        }
        if (empty($cols['nama_ortu'])) {
            $pdo->exec("ALTER TABLE acad_buku_penghubung ADD COLUMN nama_ortu VARCHAR(150) NULL DEFAULT NULL AFTER catatan");
        }
        if (empty($cols['ttd_guru'])) {
            $pdo->exec("ALTER TABLE acad_buku_penghubung ADD COLUMN ttd_guru TEXT NULL DEFAULT NULL AFTER nama_ortu");
        }
        if (empty($cols['ttd_ortu'])) {
            $pdo->exec("ALTER TABLE acad_buku_penghubung ADD COLUMN ttd_ortu TEXT NULL DEFAULT NULL AFTER ttd_guru");
        }
    } catch (Exception $e) {}
}

function buku_save_multi_photos($photosInput, $strictFour = true): array {
    if (empty($photosInput)) return [];
    if (is_string($photosInput)) {
        $dec = json_decode($photosInput, true);
        $photosInput = is_array($dec) ? $dec : [trim($photosInput)];
    }
    if (!is_array($photosInput)) return [];
    $cleanRaw = array_values(array_filter(array_map('trim', $photosInput), static fn($v) => $v !== ''));
    if (empty($cleanRaw)) return [];
    if ($strictFour && count($cleanRaw) !== 4) {
        json_response(400, false, 'Dokumentasi foto bersifat opsional, namun jika diisi harus tepat 4 foto (grid 2x2). Saat ini ada ' . count($cleanRaw) . ' foto.');
    }
    $saved = [];
    foreach ($cleanRaw as $raw) {
        if (count($saved) >= 4) break;
        $p = helper_save_base64_photo($raw, 'bk');
        if ($p) $saved[] = $p;
    }
    return $saved;
}

function helper_save_base64_photo($base64Data, $subfolder = 'bk') {
    if (empty($base64Data)) return null;

    if (strpos($base64Data, 'uploads/') === 0 || strpos($base64Data, 'http://') === 0 || strpos($base64Data, 'https://') === 0) {
        return $base64Data;
    }

    if (!preg_match('/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i', $base64Data, $typeMatch)) {
        return null;
    }

    $ext = strtolower($typeMatch[1]);
    if ($ext === 'jpeg') $ext = 'jpg';

    $base64Body = substr($base64Data, strpos($base64Data, ',') + 1);
    $binary = base64_decode($base64Body, true);
    if ($binary === false || strlen($binary) === 0 || strlen($binary) > 10 * 1024 * 1024) return null;

    $uploadRoot = realpath(__DIR__ . '/../../../uploads') ?: (__DIR__ . '/../../../uploads');
    $targetDir = $uploadRoot . '/' . trim($subfolder, '/');
    if (!is_dir($targetDir)) {
        @mkdir($targetDir, 0777, true);
    }

    $filename = $subfolder . '_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
    $filePath = $targetDir . '/' . $filename;
    file_put_contents($filePath, $binary);

    return 'uploads/' . trim($subfolder, '/') . '/' . $filename;
}

function get_buku_input() {
    $input = get_input();
    if (empty($input) || (!isset($input['student_id']) && !isset($input['id']) && !isset($input['nama_jenis']))) {
        $raw = file_get_contents('php://input');
        if (!empty($raw)) {
            $json = json_decode($raw, true);
            if (is_array($json)) {
                $input = array_merge($input ?: [], $json);
            }
        }
    }
    return $input ?: [];
}

function listBuku($user) {
    ensure_buku_tables();
    try {
        $kelas_id = isset($_GET['kelas_id']) ? (int)$_GET['kelas_id'] : 0;
        $student_id = isset($_GET['student_id']) ? (int)$_GET['student_id'] : 0;
        $jenis = isset($_GET['jenis']) ? trim($_GET['jenis']) : '';
        // Default tampilkan semua catatan lintas semester/tahun ajaran agar histori tidak hilang saat lanjut semester / naik kelas
        $reqAyRaw = isset($_GET['academic_year_id']) ? trim((string)$_GET['academic_year_id']) : '';
        $filter_year_id = ($reqAyRaw !== '' && $reqAyRaw !== 'all' && (int)$reqAyRaw > 0) ? (int)$reqAyRaw : 0;

        $where = "1=1";
        $params = [];

        if ($filter_year_id > 0) {
            $where .= " AND b.academic_year_id = ?";
            $params[] = $filter_year_id;
        }
        $where .= " AND s.status = 1 AND (s.status_siswa IN ('Aktif','Naik Kelas') OR s.status_siswa IS NULL OR s.status_siswa = '')";

        if ($kelas_id > 0) {
            $where .= " AND b.kelas_id = ?";
            $params[] = $kelas_id;
        }
        if ($student_id > 0) {
            $where .= " AND b.student_id = ?";
            $params[] = $student_id;
        }
        if (!empty($jenis)) {
            $where .= " AND b.jenis = ?";
            $params[] = $jenis;
        }

        // Enforce homeroom scope if configured (also include previous-semester notes via matching NIS)
        $rbac = $user['rbac'] ?? module_rbac_resolve('e-academic', $user);
        if (module_rbac_scope($rbac, 'buku_penghubung') === 'homeroom') {
            $allowedClasses = $rbac['homeroom_classes'] ?? [];
            if (empty($allowedClasses)) {
                json_response(200, true, 'Data buku penghubung dimuat.', []);
            }
            $ph = implode(',', array_fill(0, count($allowedClasses), '?'));
            $where .= " AND (s.kelas IN ($ph) OR (s.nis <> '' AND s.nis IN (SELECT sx.nis FROM students sx WHERE sx.kelas IN ($ph) AND sx.status = 1 AND sx.nis <> '')))";
            $params = array_merge($params, $allowedClasses, $allowedClasses);
        }

        $stmt = db()->prepare("
            SELECT b.*, s.nama as nama_siswa, s.nis, COALESCE(k.nama_kelas, s.kelas) as nama_kelas, u.nama_lengkap as dicatat_nama,
                   COALESCE(t.warna_badge, 'badge-info') as warna_badge, t.deskripsi as jenis_deskripsi,
                   ay.tahun_ajaran, ay.semester
            FROM acad_buku_penghubung b
            JOIN students s ON b.student_id = s.id
            LEFT JOIN sch_kelas k ON b.kelas_id = k.id
            LEFT JOIN users u ON b.dicatat_oleh = u.id
            LEFT JOIN acad_buku_types t ON b.jenis = t.nama_jenis
            LEFT JOIN academic_years ay ON ay.id = b.academic_year_id
            WHERE $where
            ORDER BY b.tanggal DESC, b.id DESC
        ");
        $stmt->execute($params);
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($data as &$row) {
            $fl = [];
            if (!empty($row['fotos'])) {
                $dec = json_decode((string)$row['fotos'], true);
                if (is_array($dec)) {
                    foreach ($dec as $fp) {
                        $fp = trim((string)$fp);
                        if ($fp !== '') $fl[] = $fp;
                    }
                }
            }
            if (empty($fl) && !empty($row['foto'])) {
                $fl[] = trim((string)$row['foto']);
            }
            $row['fotos_list'] = array_values(array_unique($fl));
        }
        unset($row);
        json_response(200, true, 'Data buku penghubung dimuat.', $data);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function createBuku($user) {
    ensure_buku_tables();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_buku_input();
    $student_id = isset($input['student_id']) ? (int)$input['student_id'] : 0;
    $kelas_id = isset($input['kelas_id']) ? (int)$input['kelas_id'] : 0;
    $jenis = isset($input['jenis']) ? trim($input['jenis']) : '';
    $tanggal = isset($input['tanggal']) && !empty($input['tanggal']) ? trim($input['tanggal']) : date('Y-m-d');
    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';

    if ($student_id <= 0) {
        json_response(400, false, 'Silakan pilih siswa terlebih dahulu.');
    }

    $active_year = get_active_academic_year();
    $year_id = !empty($active_year['id']) ? (int)$active_year['id'] : 0;
    if ($year_id <= 0) {
        $year_id = (int)db()->query("SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1")->fetchColumn();
        if ($year_id <= 0) {
            $year_id = (int)db()->query("SELECT id FROM academic_years ORDER BY id DESC LIMIT 1")->fetchColumn();
        }
    }

    // Validasi siswa aktif pada tahun ajaran aktif
    $stmtCheckStd = db()->prepare("
        SELECT id, kelas
        FROM students
        WHERE id = ?
          AND status = 1
          AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
          " . ($year_id > 0 ? "AND academic_year_id = ?" : "") . "
        LIMIT 1
    ");
    $stmtCheckStd->execute($year_id > 0 ? [$student_id, $year_id] : [$student_id]);
    $validStudent = $stmtCheckStd->fetch(PDO::FETCH_ASSOC);
    if (!$validStudent) {
        json_response(400, false, 'Siswa tidak aktif pada tahun ajaran aktif.');
    }

    // Auto-resolve kelas_id if not provided
    if ($kelas_id <= 0) {
        $stmtK = db()->prepare("
            SELECT k.id FROM sch_kelas k
            WHERE k.nama_kelas = ? LIMIT 1
        ");
        $stmtK->execute([$validStudent['kelas']]);
        $kelas_id = (int)$stmtK->fetchColumn();
    }

    if ($kelas_id <= 0) {
        json_response(400, false, 'Kelas siswa tidak ditemukan.');
    }

    if (empty($jenis)) {
        $jenis = 'Konsultasi';
    }

    if (empty($catatan)) {
        json_response(400, false, 'Isi catatan tidak boleh kosong.');
    }

    $foto_raw = isset($input['foto']) ? trim($input['foto']) : '';
    $fotos_input = $input['fotos'] ?? null;
    $saved_fotos = buku_save_multi_photos($fotos_input, true);
    $fotos_json = !empty($saved_fotos) ? json_encode($saved_fotos) : null;
    $foto_path = !empty($saved_fotos) ? $saved_fotos[0] : helper_save_base64_photo($foto_raw, 'bk');
    $nama_ortu = isset($input['nama_ortu']) ? trim((string)$input['nama_ortu']) : '';

    try {
        $stmt = db()->prepare("
            INSERT INTO acad_buku_penghubung (student_id, kelas_id, academic_year_id, jenis, tanggal, catatan, nama_ortu, foto, fotos, dicatat_oleh)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$student_id, $kelas_id, $year_id, $jenis, $tanggal, $catatan, $nama_ortu !== '' ? $nama_ortu : null, $foto_path, $fotos_json, $user['user_id']]);
        $guruNama = $user['nama_lengkap'] ?? $user['username'] ?? 'Guru';
        notif_emit_safe([
            'title' => "📘 Catatan Siswa: {$jenis}",
            'message' => "{$guruNama} menambahkan catatan ({$jenis}) tanggal {$tanggal}:\n{$catatan}",
            'link_url' => 'siswa/#/catatan',
            'link_label' => 'Lihat Buku Penghubung',
            'source_module' => 'e-academic',
            'send_modal' => 1,
            'send_push' => 1,
            'push_portal' => 'siswa'
        ], [], [$student_id], (int)$user['user_id']);
        json_response(201, true, 'Catatan buku penghubung berhasil ditambahkan.');
    } catch (PDOException $e) {
        json_response(500, false, 'Gagal menyimpan catatan: ' . $e->getMessage());
    }
}

function updateBuku($user) {
    ensure_buku_tables();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_buku_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $catatan = isset($input['catatan']) ? trim($input['catatan']) : '';
    $jenis = isset($input['jenis']) ? trim($input['jenis']) : '';
    $foto_raw = isset($input['foto']) ? trim($input['foto']) : null;
    $has_fotos = array_key_exists('fotos', $input);
    $has_ortu = array_key_exists('nama_ortu', $input);
    $nama_ortu = $has_ortu ? trim((string)$input['nama_ortu']) : null;

    if ($id <= 0) json_response(400, false, 'ID tidak valid.');
    if (empty($catatan)) json_response(400, false, 'Catatan tidak boleh kosong.');
    if (empty($jenis)) $jenis = 'Konsultasi';

    try {
        $fields = ['catatan = ?', 'jenis = ?'];
        $params = [$catatan, $jenis];

        if ($has_ortu) {
            $fields[] = 'nama_ortu = ?';
            $params[] = $nama_ortu !== '' ? $nama_ortu : null;
        }

        if ($has_fotos) {
            $savedFotos = buku_save_multi_photos($input['fotos'], true);
            $fields[] = 'fotos = ?';
            $params[] = !empty($savedFotos) ? json_encode($savedFotos) : null;
            $fields[] = 'foto = ?';
            $params[] = !empty($savedFotos) ? $savedFotos[0] : null;
        } elseif ($foto_raw !== null) {
            if ($foto_raw === '' || $foto_raw === 'delete') {
                $fields[] = 'foto = NULL';
                $fields[] = 'fotos = NULL';
            } else {
                $foto_path = helper_save_base64_photo($foto_raw, 'bk');
                $fields[] = 'foto = ?';
                $params[] = $foto_path;
            }
        }

        $params[] = $id;
        $stmt = db()->prepare("UPDATE acad_buku_penghubung SET " . implode(', ', $fields) . " WHERE id = ?");
        $stmt->execute($params);
        json_response(200, true, 'Catatan berhasil diperbarui.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function listBukuTypes($user) {
    try {
        $stmt = db()->query("SELECT * FROM acad_buku_types ORDER BY urutan ASC, id ASC");
        $types = $stmt->fetchAll(PDO::FETCH_ASSOC);
        json_response(200, true, 'Daftar jenis catatan dimuat.', $types);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function saveBukuType($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_buku_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    $nama_jenis = isset($input['nama_jenis']) ? trim($input['nama_jenis']) : '';
    $deskripsi = isset($input['deskripsi']) ? trim($input['deskripsi']) : '';
    $warna_badge = isset($input['warna_badge']) && !empty($input['warna_badge']) ? trim($input['warna_badge']) : 'badge-info';

    if (empty($nama_jenis)) {
        json_response(400, false, 'Nama jenis catatan wajib diisi.');
    }

    try {
        if ($id > 0) {
            // Update
            $stmt = db()->prepare("UPDATE acad_buku_types SET nama_jenis = ?, deskripsi = ?, warna_badge = ? WHERE id = ?");
            $stmt->execute([$nama_jenis, $deskripsi, $warna_badge, $id]);
            json_response(200, true, 'Jenis catatan berhasil diperbarui.');
        } else {
            // Insert
            $maxUrutan = (int)db()->query("SELECT MAX(urutan) FROM acad_buku_types")->fetchColumn();
            $stmt = db()->prepare("INSERT INTO acad_buku_types (nama_jenis, deskripsi, warna_badge, urutan) VALUES (?, ?, ?, ?)");
            $stmt->execute([$nama_jenis, $deskripsi, $warna_badge, $maxUrutan + 1]);
            json_response(201, true, 'Jenis catatan baru berhasil ditambahkan.');
        }
    } catch (PDOException $e) {
        if ($e->getCode() == 23000) {
            json_response(400, false, 'Nama jenis catatan sudah ada. Silakan gunakan nama lain.');
        }
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function deleteBukuType($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_buku_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    try {
        $stmtCheck = db()->prepare("SELECT nama_jenis FROM acad_buku_types WHERE id = ?");
        $stmtCheck->execute([$id]);
        $namaJenis = $stmtCheck->fetchColumn();

        if (!$namaJenis) {
            json_response(404, false, 'Jenis catatan tidak ditemukan.');
        }

        $stmt = db()->prepare("DELETE FROM acad_buku_types WHERE id = ?");
        $stmt->execute([$id]);
        json_response(200, true, 'Jenis catatan "' . $namaJenis . '" berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function deleteBuku($user) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');

    $input = get_buku_input();
    $id = isset($input['id']) ? (int)$input['id'] : 0;
    if ($id <= 0) json_response(400, false, 'ID tidak valid.');

    try {
        $stmtFoto = db()->prepare("SELECT foto FROM acad_buku_penghubung WHERE id = ?");
        $stmtFoto->execute([$id]);
        $oldFoto = $stmtFoto->fetchColumn();
        if ($oldFoto && !empty($oldFoto)) {
            $fullPath = realpath(__DIR__ . '/../../../' . $oldFoto);
            if ($fullPath && file_exists($fullPath)) {
                @unlink($fullPath);
            }
        }

        $stmt = db()->prepare("DELETE FROM acad_buku_penghubung WHERE id = ?");
        $stmt->execute([$id]);
        json_response(200, true, 'Catatan berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function studentDetail($user) {
    $student_id = isset($_GET['student_id']) ? (int)$_GET['student_id'] : 0;
    if ($student_id <= 0) json_response(400, false, 'ID siswa tidak valid.');

    try {
        $active_year = get_active_academic_year();
        $year_id = $active_year['id'] ?? 0;

        $stmtS = db()->prepare("SELECT * FROM students WHERE id = ?");
        $stmtS->execute([$student_id]);
        $student = $stmtS->fetch();
        if (!$student) json_response(404, false, 'Siswa tidak ditemukan.');

        $studentNis = trim((string)($student['nis'] ?? ''));
        $stuIds = [$student_id];
        if ($studentNis !== '') {
            $stIds = db()->prepare("SELECT id FROM students WHERE nis = ?");
            $stIds->execute([$studentNis]);
            $foundIds = array_map('intval', $stIds->fetchAll(PDO::FETCH_COLUMN));
            if (!empty($foundIds)) {
                $stuIds = array_values(array_unique(array_merge([$student_id], $foundIds)));
            }
        }
        $stuPh = implode(',', array_fill(0, count($stuIds), '?'));

        // Get absensi summary (active year if available)
        $stmtA = db()->prepare("
            SELECT 
                SUM(CASE WHEN status='S' THEN 1 ELSE 0 END) as sakit,
                SUM(CASE WHEN status='I' THEN 1 ELSE 0 END) as izin,
                SUM(CASE WHEN status='A' THEN 1 ELSE 0 END) as alpha
            FROM acad_absensi WHERE student_id = ? AND (academic_year_id = ? OR academic_year_id IS NULL) AND jam_ke = 0
        ");
        $stmtA->execute([$student_id, $year_id]);
        $absensi = $stmtA->fetch();

        // Get buku penghubung entries across all semesters/years for this student (matching NIS)
        $stmtB = db()->prepare("
            SELECT b.*, u.nama_lengkap as dicatat_nama, ay.tahun_ajaran, ay.semester
            FROM acad_buku_penghubung b
            LEFT JOIN users u ON b.dicatat_oleh = u.id
            LEFT JOIN academic_years ay ON ay.id = b.academic_year_id
            WHERE b.student_id IN ($stuPh)
            ORDER BY b.tanggal DESC, b.id DESC
        ");
        $stmtB->execute($stuIds);
        $entries = $stmtB->fetchAll();

        json_response(200, true, 'Detail siswa dimuat.', [
            'student' => $student,
            'absensi' => $absensi,
            'entries' => $entries
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

