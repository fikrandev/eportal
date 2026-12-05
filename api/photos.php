<?php
/**
 * E-Portal Admin — Student Photo Management API
 * Centralized photo upload, listing, and deletion for all students.
 * Photos are matched to students by NIS filename.
 */

// Override PHP limits for large ZIP uploads (up to 200MB)
@ini_set('upload_max_filesize', '200M');
@ini_set('post_max_size', '210M');
@ini_set('max_execution_time', '300');
@ini_set('max_input_time', '300');
@ini_set('memory_limit', '512M');

require_once __DIR__ . '/config.php';

portal_require_permission('foto_siswa_manage');

$action = $_GET['action'] ?? '';

switch ($action) {
    case 'list':
        listPhotos();
        break;
    case 'upload':
        uploadPhoto();
        break;
    case 'upload-zip':
        uploadZip();
        break;
    case 'delete':
        deletePhoto();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * List all students in the active academic year with photo status.
 */
function listPhotos()
{
    $academicYearId = isset($_GET['academic_year_id']) ? (int) $_GET['academic_year_id'] : 0;

    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }

    if ($academicYearId <= 0) {
        json_response(400, false, 'Tahun ajaran aktif belum diatur.');
    }

    $search = isset($_GET['search']) ? sanitize($_GET['search']) : '';
    $filter = isset($_GET['filter']) ? sanitize($_GET['filter']) : 'all';
    $kelas  = isset($_GET['kelas']) ? sanitize($_GET['kelas']) : '';

    $where = "WHERE s.academic_year_id = ? AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')";
    $params = [$academicYearId];

    if ($search !== '') {
        $where .= " AND (s.nis LIKE ? OR s.nama LIKE ?)";
        $like = "%{$search}%";
        $params[] = $like;
        $params[] = $like;
    }

    if ($kelas !== '') {
        $where .= " AND s.kelas = ?";
        $params[] = $kelas;
    }

    $stmt = db()->prepare("
        SELECT s.id, s.nis, s.nisn, s.nama, s.kelas, s.foto_path
        FROM students s
        {$where}
        ORDER BY s.kelas ASC, s.nama ASC
    ");
    $stmt->execute($params);
    $students = $stmt->fetchAll();

    $baseUrl = defined('BASE_URL') ? BASE_URL : '/';
    $root = realpath(__DIR__ . '/../');
    $items = [];

    foreach ($students as $s) {
        $hasPhoto = false;
        if (!empty($s['foto_path'])) {
            $fullPath = $root . DIRECTORY_SEPARATOR . str_replace(['/', '\\'], DIRECTORY_SEPARATOR, ltrim($s['foto_path'], '/\\'));
            $hasPhoto = file_exists($fullPath);
        }

        $item = [
            'id'        => (int) $s['id'],
            'nis'       => $s['nis'],
            'nisn'      => $s['nisn'],
            'nama'      => $s['nama'],
            'kelas'     => $s['kelas'],
            'foto_path' => $s['foto_path'] ?: '',
            'foto_url'  => !empty($s['foto_path']) ? $baseUrl . $s['foto_path'] : '',
            'has_photo'  => $hasPhoto
        ];

        // Apply photo filter
        if ($filter === 'has_photo' && !$hasPhoto) continue;
        if ($filter === 'no_photo' && $hasPhoto) continue;

        $items[] = $item;
    }

    $totalWithPhoto = count(array_filter($items, fn($i) => $i['has_photo']));

    // Get available classes for filter
    $stmtClasses = db()->prepare("SELECT DISTINCT kelas FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '') ORDER BY kelas ASC");
    $stmtClasses->execute([$academicYearId]);
    $classes = $stmtClasses->fetchAll(PDO::FETCH_COLUMN);

    json_response(200, true, 'OK', [
        'items' => $items,
        'total' => count($items),
        'total_all' => count($students),
        'total_with_photo' => $totalWithPhoto,
        'classes' => $classes
    ]);
}

/**
 * Upload a single photo. File name must be the student's NIS (e.g. 10001.jpg).
 */
function uploadPhoto()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    if (empty($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
        json_response(400, false, 'File foto tidak ditemukan atau gagal diupload.');
    }

    $file = $_FILES['photo'];
    $academicYearId = isset($_POST['academic_year_id']) ? (int) $_POST['academic_year_id'] : 0;
    $result = processPhotoFile($file['name'], $file['tmp_name'], $academicYearId);

    if ($result['success']) {
        json_response(200, true, "Foto berhasil diupload untuk {$result['nama']} (NIS: {$result['nis']}).", $result);
    } else {
        json_response(400, false, $result['message']);
    }
}

/**
 * Upload a ZIP file containing multiple student photos.
 */
function uploadZip()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    // Detailed error handling for file upload issues
    if (empty($_FILES['zipfile'])) {
        // Check if the entire $_FILES is empty (could be post_max_size exceeded)
        $postMaxSize = ini_get('post_max_size');
        $uploadMaxSize = ini_get('upload_max_filesize');
        json_response(400, false, "File ZIP tidak ditemukan di request. Pastikan field name = 'zipfile'. Max upload: {$uploadMaxSize}, Max POST: {$postMaxSize}. Content-Length: " . ($_SERVER['CONTENT_LENGTH'] ?? 'unknown'));
    }

    if ($_FILES['zipfile']['error'] !== UPLOAD_ERR_OK) {
        $uploadErrors = [
            UPLOAD_ERR_INI_SIZE   => 'File terlalu besar (melebihi upload_max_filesize: ' . ini_get('upload_max_filesize') . ').',
            UPLOAD_ERR_FORM_SIZE  => 'File terlalu besar (melebihi MAX_FILE_SIZE form).',
            UPLOAD_ERR_PARTIAL    => 'File hanya terupload sebagian. Coba upload ulang.',
            UPLOAD_ERR_NO_FILE    => 'Tidak ada file yang dipilih untuk diupload.',
            UPLOAD_ERR_NO_TMP_DIR => 'Folder temporary server tidak ditemukan (hubungi hosting).',
            UPLOAD_ERR_CANT_WRITE => 'Gagal menulis file ke disk server (hubungi hosting).',
            UPLOAD_ERR_EXTENSION  => 'Upload dihentikan oleh ekstensi PHP.',
        ];
        $errCode = $_FILES['zipfile']['error'];
        $errMsg = $uploadErrors[$errCode] ?? "Error tidak dikenal (code: {$errCode}).";
        json_response(400, false, "Gagal upload ZIP: {$errMsg}");
    }

    $file = $_FILES['zipfile'];
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if ($ext !== 'zip') {
        json_response(400, false, 'File harus berformat ZIP. File yang diupload: ' . $file['name']);
    }

    if (!class_exists('ZipArchive')) {
        json_response(500, false, 'Ekstensi PHP zip belum diaktifkan di server. Hubungi hosting untuk mengaktifkan extension=zip.');
    }

    $zip = new ZipArchive();
    $openResult = $zip->open($file['tmp_name']);
    if ($openResult !== true) {
        json_response(400, false, 'Gagal membuka file ZIP (error code: ' . $openResult . '). File mungkin corrupt.');
    }

    $root = realpath(__DIR__ . '/../');
    $tempDir = $root . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'temp_zip_' . bin2hex(random_bytes(6));
    if (!is_dir($tempDir)) {
        mkdir($tempDir, 0755, true);
    }

    $academicYearId = isset($_POST['academic_year_id']) ? (int) $_POST['academic_year_id'] : 0;
    $results = ['success' => 0, 'failed' => 0, 'skipped' => 0, 'details' => []];
    $allowedExt = ['jpg', 'jpeg', 'png'];
    $maxEntryBytes = 15 * 1024 * 1024;

    // Iterasi entry ZIP satu per satu (anti Zip-Slip, tidak memanggil extractTo langsung)
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $stat = $zip->statIndex($i);
        if (!$stat || empty($stat['name'])) continue;
        $entryName = str_replace('\\', '/', $stat['name']);
        if (substr($entryName, -1) === '/' || strpos($entryName, '..') !== false) {
            continue;
        }
        $baseName = basename($entryName);
        if ($baseName === '' || $baseName[0] === '.') continue; // skip __MACOSX / hidden files

        $fileExt = strtolower(pathinfo($baseName, PATHINFO_EXTENSION));
        if (!in_array($fileExt, $allowedExt, true)) {
            $results['skipped']++;
            continue;
        }
        if (($stat['size'] ?? 0) <= 0 || ($stat['size'] ?? 0) > $maxEntryBytes) {
            $results['failed']++;
            $results['details'][] = "✗ {$baseName}: Ukuran file tidak valid atau terlalu besar.";
            continue;
        }

        $stream = $zip->getStream($stat['name']);
        if (!$stream) {
            $results['failed']++;
            $results['details'][] = "✗ {$baseName}: Gagal membaca entry ZIP.";
            continue;
        }
        $tmpEntryFile = $tempDir . DIRECTORY_SEPARATOR . uniqid('img_', true) . '.' . $fileExt;
        $out = fopen($tmpEntryFile, 'wb');
        $written = 0;
        while (!feof($stream) && $written <= $maxEntryBytes) {
            $buf = fread($stream, 8192);
            if ($buf === false) break;
            $written += strlen($buf);
            if ($written > $maxEntryBytes) break;
            fwrite($out, $buf);
        }
        fclose($out);
        fclose($stream);

        if ($written <= $maxEntryBytes) {
            $result = processPhotoFile($baseName, $tmpEntryFile, $academicYearId);
            if ($result['success']) {
                $results['success']++;
                $results['details'][] = "✓ {$result['nis']} - {$result['nama']}";
            } else {
                $results['failed']++;
                $results['details'][] = "✗ {$baseName}: {$result['message']}";
            }
        } else {
            $results['failed']++;
            $results['details'][] = "✗ {$baseName}: Melebihi batas ukuran 15MB.";
        }
        if (file_exists($tmpEntryFile)) @unlink($tmpEntryFile);
    }
    $zip->close();

    // Clean up temp directory
    deleteDirectory($tempDir);

    $msg = "Import selesai: {$results['success']} berhasil, {$results['failed']} gagal, {$results['skipped']} dilewati.";
    json_response(200, true, $msg, $results);
}

/**
 * Delete a student's photo.
 */
function deletePhoto()
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $studentId = (int) ($input['student_id'] ?? 0);
    if ($studentId <= 0) {
        json_response(400, false, 'ID siswa tidak valid.');
    }

    $stmt = db()->prepare("SELECT foto_path FROM students WHERE id = ?");
    $stmt->execute([$studentId]);
    $student = $stmt->fetch();
    if (!$student) {
        json_response(404, false, 'Siswa tidak ditemukan.');
    }

    // Delete physical file safely inside uploads
    if (!empty($student['foto_path'])) {
        safe_unlink_in_dir($student['foto_path'], 'uploads');
    }

    // Clear database
    db()->prepare("UPDATE students SET foto_path = '' WHERE id = ?")->execute([$studentId]);

    json_response(200, true, 'Foto berhasil dihapus.');
}

/**
 * Process a single photo file: validate, match NIS, save, update DB.
 * If the student already has a photo, the old one is REPLACED.
 */
function processPhotoFile($originalName, $tmpPath, $academicYearId = 0)
{
    $allowedExt = ['jpg', 'jpeg', 'png'];
    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    $baseName = pathinfo($originalName, PATHINFO_FILENAME);

    if (!in_array($ext, $allowedExt, true)) {
        return ['success' => false, 'message' => 'Format file harus JPG atau PNG.'];
    }

    if (!file_exists($tmpPath) || !@getimagesize($tmpPath)) {
        return ['success' => false, 'message' => 'File gambar tidak valid atau corrupt.'];
    }

    // NIS is the filename (without extension)
    $nis = trim($baseName);
    if ($nis === '') {
        return ['success' => false, 'message' => 'Nama file kosong.'];
    }

    // Resolve academic year
    if ($academicYearId <= 0) {
        $active = get_active_academic_year();
        $academicYearId = (int) ($active['id'] ?? 0);
    }

    if ($academicYearId <= 0) {
        return ['success' => false, 'message' => 'Tahun ajaran aktif belum diatur.'];
    }

    // Find student by NIS in the active academic year (only active students)
    $stmt = db()->prepare("
        SELECT s.id, s.nis, s.nama, s.foto_path
        FROM students s
        WHERE s.academic_year_id = ? AND s.nis = ? AND s.status = 1 AND (s.status_siswa = 'Aktif' OR s.status_siswa IS NULL OR s.status_siswa = '')
        LIMIT 1
    ");
    $stmt->execute([$academicYearId, $nis]);
    $student = $stmt->fetch();

    if (!$student) {
        return ['success' => false, 'message' => "NIS '{$nis}' tidak ditemukan di data siswa."];
    }

    // Prepare upload directory
    $root = realpath(__DIR__ . '/../');
    $uploadDir = 'uploads' . DIRECTORY_SEPARATOR . 'students' . DIRECTORY_SEPARATOR . 'photos';
    $fullDir = $root . DIRECTORY_SEPARATOR . $uploadDir;
    if (!is_dir($fullDir)) {
        mkdir($fullDir, 0755, true);
    }

    // Delete old photo if exists (REPLACE behavior)
    if (!empty($student['foto_path'])) {
        safe_unlink_in_dir($student['foto_path'], 'uploads');
    }

    // Save new photo safely
    $safeNis = preg_replace('/[^A-Za-z0-9._-]/', '_', $nis);
    $targetExt = ($ext === 'png') ? 'png' : 'jpg';
    $targetName = $safeNis . '.' . $targetExt;
    $targetPath = $fullDir . DIRECTORY_SEPARATOR . $targetName;
    $relativePath = 'uploads/students/photos/' . $targetName;

    if (!copy($tmpPath, $targetPath)) {
        return ['success' => false, 'message' => 'Gagal menyimpan file.'];
    }

    // Update database
    db()->prepare("UPDATE students SET foto_path = ? WHERE id = ?")->execute([$relativePath, $student['id']]);

    return [
        'success' => true,
        'nis' => $student['nis'],
        'nama' => $student['nama'],
        'foto_path' => $relativePath
    ];
}

/**
 * Recursively delete a directory.
 */
function deleteDirectory($dir)
{
    if (!is_dir($dir)) return;
    $files = array_diff(scandir($dir), ['.', '..']);
    foreach ($files as $file) {
        $path = $dir . DIRECTORY_SEPARATOR . $file;
        is_dir($path) ? deleteDirectory($path) : unlink($path);
    }
    rmdir($dir);
}
