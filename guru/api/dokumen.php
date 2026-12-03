<?php
/**
 * Guru App — Dokumen Perangkat API
 * Upload & list teaching documents (RPP, Modul Ajar, Silabus, dll)
 * Integrated with E-Curriculum verification & approval
 */
require_once __DIR__ . '/auth_helper.php';
if (!defined('NOTIF_LIB_ONLY'))
    define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../api/notifications.php';
$user = guru_auth();

$action = isset($_GET['action']) ? trim($_GET['action']) : '';

switch ($action) {
    case 'list':
        listTeacherDocuments($user);
        break;
    case 'types':
    case 'list_types':
        listDocumentTypesGuru();
        break;
    case 'upload':
        uploadTeacherDocument($user);
        break;
    case 'delete':
        deleteTeacherDocument($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * List master document / perangkat types
 */
function listDocumentTypesGuru()
{
    try {
        $stmt = db()->query("SELECT id, nama_tipe, deskripsi, urutan FROM acad_document_types ORDER BY urutan ASC, id ASC");
        $types = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Fallback default if empty
        if (empty($types)) {
            $defaultTypes = [
                ['nama_tipe' => 'RPP', 'deskripsi' => 'Rencana Pelaksanaan Pembelajaran', 'urutan' => 1],
                ['nama_tipe' => 'Modul Ajar', 'deskripsi' => 'Modul Ajar Kurikulum Merdeka', 'urutan' => 2],
                ['nama_tipe' => 'Silabus', 'deskripsi' => 'Silabus Pembelajaran', 'urutan' => 3],
                ['nama_tipe' => 'Prota / Promes', 'deskripsi' => 'Program Tahunan & Semester', 'urutan' => 4],
                ['nama_tipe' => 'ATP', 'deskripsi' => 'Alur Tujuan Pembelajaran', 'urutan' => 5],
                ['nama_tipe' => 'CP', 'deskripsi' => 'Capaian Pembelajaran', 'urutan' => 6],
                ['nama_tipe' => 'Bahan Ajar', 'deskripsi' => 'Bahan Ajar / Materi Pembelajaran', 'urutan' => 7],
                ['nama_tipe' => 'Lainnya', 'deskripsi' => 'Dokumen Lainnya', 'urutan' => 8],
            ];
            $stmtInsert = db()->prepare("INSERT IGNORE INTO acad_document_types (nama_tipe, deskripsi, urutan) VALUES (?, ?, ?)");
            foreach ($defaultTypes as $dt) {
                $stmtInsert->execute([$dt['nama_tipe'], $dt['deskripsi'], $dt['urutan']]);
            }
            $stmt = db()->query("SELECT id, nama_tipe, deskripsi, urutan FROM acad_document_types ORDER BY urutan ASC, id ASC");
            $types = $stmt->fetchAll(PDO::FETCH_ASSOC);
        }

        json_response(200, true, 'Daftar jenis dokumen berhasil dimuat.', $types);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

/**
 * List documents uploaded by the authenticated teacher
 */
function listTeacherDocuments($user)
{
    try {
        $stmt = db()->prepare("
            SELECT d.id, d.user_id, d.academic_year_id, d.judul, d.tipe_dokumen, 
                   d.file_path, d.status, d.catatan_admin, d.created_at, d.updated_at
            FROM acad_documents d
            WHERE d.user_id = ?
            ORDER BY d.created_at DESC
        ");
        $stmt->execute([$user['user_id']]);
        $documents = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Add file size & exists meta
        foreach ($documents as &$doc) {
            $fullPath = __DIR__ . '/../../' . $doc['file_path'];
            $doc['file_exists'] = file_exists($fullPath);
            $doc['file_size'] = $doc['file_exists'] ? filesize($fullPath) : 0;
            $doc['file_ext'] = strtolower(pathinfo($doc['file_path'], PATHINFO_EXTENSION));
        }

        // Summary counters
        $summary = [
            'total' => count($documents),
            'pending' => count(array_filter($documents, fn($d) => $d['status'] === 'pending')),
            'approved' => count(array_filter($documents, fn($d) => $d['status'] === 'approved')),
            'rejected' => count(array_filter($documents, fn($d) => $d['status'] === 'rejected')),
        ];

        json_response(200, true, 'Daftar dokumen berhasil dimuat.', [
            'documents' => $documents,
            'summary' => $summary
        ]);
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}

/**
 * Handle document upload by teacher
 */
function uploadTeacherDocument($user)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $judul = isset($_POST['judul']) ? trim($_POST['judul']) : '';
    $tipe = isset($_POST['tipe_dokumen']) ? trim($_POST['tipe_dokumen']) : (isset($_POST['tipe']) ? trim($_POST['tipe']) : '');

    if (empty($judul)) {
        json_response(400, false, 'Judul dokumen wajib diisi.');
    }
    if (empty($tipe)) {
        json_response(400, false, 'Tipe dokumen wajib dipilih.');
    }

    if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        $err = $_FILES['file']['error'] ?? 'FILE_MISSING';
        json_response(400, false, 'Silakan pilih berkas file yang ingin diunggah (Error code: ' . $err . ').');
    }

    $file = $_FILES['file'];
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));

    // Validate PDF-only extension and file signature
    $allowed_exts = ['pdf'];
    if (!in_array($ext, $allowed_exts, true)) {
        json_response(400, false, 'Hanya file PDF yang diperbolehkan untuk diunggah.');
    }

    $header = @file_get_contents($file['tmp_name'], false, null, 0, 16);
    if (!is_string($header) || strpos($header, '%PDF-') === false) {
        json_response(400, false, 'File tidak valid. Pastikan berkas benar-benar berformat PDF.');
    }

    // Max 15MB
    if ($file['size'] > 15 * 1024 * 1024) {
        json_response(400, false, 'Ukuran file terlalu besar. Maksimal ukuran file adalah 15MB.');
    }

    $baseUploads = dirname(dirname(__DIR__)) . '/uploads';
    if (!is_dir($baseUploads)) {
        @mkdir($baseUploads, 0777, true);
        @chmod($baseUploads, 0777);
    }

    $uploadDir = $baseUploads . '/academic/';
    if (!is_dir($uploadDir)) {
        @mkdir($uploadDir, 0777, true);
        @chmod($uploadDir, 0777);
    }

    $cleanName = preg_replace('/[^a-zA-Z0-9_\.-]/', '_', basename($file['name']));
    $newFilename = time() . '_' . rand(1000, 9999) . '_' . $cleanName;
    $destination = $uploadDir . $newFilename;

    $moved = false;
    if (is_uploaded_file($file['tmp_name'])) {
        $moved = @move_uploaded_file($file['tmp_name'], $destination);
    }

    if ($moved) {
        @chmod($destination, 0664);
        $dbPath = 'uploads/academic/' . $newFilename;

        // Get active academic year
        $activeYear = get_active_academic_year();
        $academicYearId = (!empty($activeYear) && !empty($activeYear['id'])) ? (int) $activeYear['id'] : 0;

        try {
            $stmt = db()->prepare("
                INSERT INTO acad_documents (user_id, academic_year_id, judul, tipe_dokumen, file_path, status)
                VALUES (?, ?, ?, ?, ?, 'pending')
            ");
            $stmt->execute([$user['user_id'], $academicYearId, $judul, $tipe, $dbPath]);
            $insertedId = db()->lastInsertId();

            $admins = notif_resolve_module_managers('e-academic', (int) $user['user_id']);
            if (!empty($admins)) {
                $guruNama = $user['nama_lengkap'] ?? $user['username'] ?? 'Guru';
                notif_emit_safe([
                    'title' => '📄 Perangkat Ajar Baru Diunggah',
                    'message' => "{$guruNama} mengunggah {$tipe}: \"{$judul}\" dan menunggu persetujuan.",
                    'link_url' => 'modules/e-academic/#/dokumen',
                    'link_label' => 'Verifikasi Dokumen',
                    'source_module' => 'e-academic',
                    'send_modal' => 0,
                    'send_push' => 1
                ], $admins, [], (int) $user['user_id']);
            }

            json_response(201, true, 'Dokumen berhasil diunggah dan sedang menunggu persetujuan Akademik.', [
                'id' => $insertedId,
                'judul' => $judul,
                'status' => 'pending'
            ]);
        } catch (PDOException $e) {
            if (file_exists($destination)) {
                @unlink($destination); // rollback file
            }
            json_response(500, false, 'Gagal menyimpan database: ' . $e->getMessage());
        }
    } else {
        $lastError = error_get_last();
        $errMsg = '';
        if (!is_dir($uploadDir)) {
            $errMsg = ' (Folder uploads/academic belum ada atau gagal dibuat secara otomatis).';
        } elseif (!is_writable($uploadDir)) {
            $errMsg = ' (Folder uploads/academic tidak memiliki izin tulis/write permission. Ubah permission folder menjadi 777/755 di server).';
        } elseif ($lastError && isset($lastError['message'])) {
            $errMsg = ' (' . $lastError['message'] . ')';
        }
        json_response(500, false, 'Gagal menyimpan file ke direktori server' . $errMsg);
    }
}

/**
 * Handle document deletion by teacher (only allowed if not approved yet)
 */
function deleteTeacherDocument($user)
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $id = isset($input['id']) ? (int) $input['id'] : 0;

    if ($id <= 0) {
        json_response(400, false, 'ID dokumen tidak valid.');
    }

    try {
        $stmt = db()->prepare("SELECT * FROM acad_documents WHERE id = ?");
        $stmt->execute([$id]);
        $doc = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$doc) {
            json_response(404, false, 'Dokumen tidak ditemukan.');
        }

        if ($doc['user_id'] != $user['user_id']) {
            json_response(403, false, 'Anda tidak memiliki hak akses untuk menghapus dokumen ini.');
        }

        if ($doc['status'] === 'approved') {
            json_response(400, false, 'Dokumen yang sudah disetujui tidak dapat dihapus.');
        }

        // Delete local file if exists (supports both uploads/academic and legacy uploads/curriculum)
        if (!empty($doc['file_path'])) {
            $subDir = (strpos((string) $doc['file_path'], 'uploads/academic/') === 0) ? 'uploads/academic' : 'uploads/curriculum';
            safe_unlink_in_dir($doc['file_path'], $subDir);
        }

        // Delete from database
        $delStmt = db()->prepare("DELETE FROM acad_documents WHERE id = ?");
        $delStmt->execute([$id]);

        json_response(200, true, 'Dokumen berhasil dihapus.');
    } catch (PDOException $e) {
        json_response(500, false, 'Database error: ' . $e->getMessage());
    }
}
