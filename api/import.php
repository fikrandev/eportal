<?php
/**
 * E-Portal Import API
 * Excel import for users with SheetJS (processed client-side)
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/migration_helper.php';

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'users':
        importUsers();
        break;
    case 'template':
        downloadTemplate();
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Import users from parsed Excel data
 * Client sends JSON array of user data (parsed by SheetJS)
 */
function importUsers() {
    $actor = portal_require_any_permission(['users_manage', 'gurus_manage']);

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(405, false, 'Method not allowed.');
    }

    $input = get_input();
    $users = isset($input['users']) ? $input['users'] : [];
    $importType = isset($input['type']) ? sanitize($input['type']) : 'users';

    if (empty($users) || !is_array($users)) {
        json_response(400, false, 'Data users tidak valid atau kosong.');
    }

    $success = 0;
    $failed = 0;
    $errors = [];

    try {
        mig_ensure_users_ptk_columns(db());
        $stmtCheck = db()->prepare("SELECT id FROM users WHERE username = ?");
        $stmtInsert = db()->prepare("
            INSERT INTO users (username, kode_guru, password, nama_lengkap, jenis_kelamin, nik, email, tempat_lahir, tgl_lahir, tupoksi, kategori_ptk, jabatan, mapel, status_guru, ijazah_terakhir, tpg, tmt, role)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");

        db()->beginTransaction();

        foreach ($users as $index => $user) {
            $row = $index + 2; // Excel row (header = row 1)
            
            $username = import_value($user, ['username', 'nip', 'NIP', 'NIP / Username', 'NIP/Username']);
            $password = import_value($user, ['password', 'Password']);
            $namaLengkap = import_value($user, ['nama_lengkap', 'Nama Lengkap', 'nama', 'Nama']);
            $rawGender = strtoupper(import_value($user, ['jenis_kelamin', 'Jenis Kelamin', 'jk', 'JK', 'L/P']));
            $jenisKelamin = null;
            if ($rawGender !== '') {
                if (in_array($rawGender, ['L', 'LAKI-LAKI', 'LAKI', 'PRIA', 'M'], true) || strpos($rawGender, 'LAKI') !== false) $jenisKelamin = 'L';
                elseif (in_array($rawGender, ['P', 'PEREMPUAN', 'WANITA', 'W', 'F'], true) || strpos($rawGender, 'PEREMPUAN') !== false || strpos($rawGender, 'WANITA') !== false) $jenisKelamin = 'P';
            }
            $nik = import_value($user, ['nik', 'NIK', 'Nomor Induk Kependudukan']);
            $email = strtolower(import_value($user, ['email', 'Email', 'E-mail']));
            $tempatLahir = import_value($user, ['tempat_lahir', 'Tempat Lahir']);
            $tglLahir = normalize_import_date(import_value($user, ['tgl_lahir', 'Tgl Lahir', 'Tanggal Lahir']));
            $tupoksi = import_value($user, ['tupoksi', 'Tupoksi']);
            $jabatan = import_value($user, ['jabatan', 'Jabatan']);
            $rawKatPtk = import_value($user, ['kategori_ptk', 'Kategori PTK', 'Kategori (P/TK)']);
            $classifiedKat = ptk_classify_kategori($rawKatPtk !== '' ? $rawKatPtk : null, $tupoksi, $jabatan);
            $kategoriPtk = in_array($classifiedKat, ['Pendidik', 'Tenaga Kependidikan'], true) ? $classifiedKat : null;
            $mapel = import_value($user, ['mapel', 'Mapel', 'Mata Pelajaran']);
            $statusGuru = import_value($user, ['status_guru', 'Status Guru', 'Jenis Kepegawaian', 'status_dropdown', 'Status']);
            $rawIjazah = import_value($user, ['ijazah_terakhir', 'Pendidikan Terakhir', 'Pendidikan', 'Ijazah Terakhir', 'Ijazah', 'ijazah']);
            $ijazahTerakhir = null;
            if ($rawIjazah !== '') {
                $uIj = strtoupper(str_replace([' ', '.', '-', '_'], '', $rawIjazah));
                $ijMap = [
                    'SD' => 'SMP', 'SMP' => 'SMP', 'MTS' => 'SMP', 'SDSMP' => 'SMP', 'SD/SMP' => 'SMP',
                    'SMA' => 'SMA', 'SMK' => 'SMA', 'MA' => 'SMA', 'SLTA' => 'SMA', 'SMA/SMK' => 'SMA', 'SMASMK' => 'SMA',
                    'D1' => 'DI', 'DI' => 'DI', 'D2' => 'DII', 'DII' => 'DII', 'D3' => 'DIII', 'DIII' => 'DIII', 'D4' => 'DIV', 'DIV' => 'DIV',
                    'S1' => 'S1', 'D4/S1' => 'S1', 'S1/D4' => 'S1', 'D4S1' => 'S1', 'S1D4' => 'S1', 'S2' => 'S2', 'S3' => 'S3'
                ];
                $ijazahTerakhir = $ijMap[$uIj] ?? $rawIjazah;
            }
            $tpg = normalize_import_tpg(import_value($user, ['sertifikasi', 'Sertifikasi', 'tpg', 'TPG']));
            $tmt = normalize_import_date(import_value($user, ['tmt', 'TMT']));
            $role = strtolower(import_value($user, ['role', 'Role'], $importType === 'gurus' ? 'guru' : 'user'));

            $kode_guru = null;
            if ($importType === 'gurus') {
                $role = 'guru';
                if (empty($username) && !empty($nik)) {
                    $username = $nik;
                }
                if (empty($password)) {
                    $password = '1234567';
                }
                
                // Auto-generate kode_guru dari nama
                $consonants = preg_replace('/[AEIOUaeiou\s]/', '', strtoupper(trim($namaLengkap)));
                $kode_guru = substr($consonants, 0, 4);
                if (empty($kode_guru)) $kode_guru = substr(strtoupper(trim($namaLengkap)), 0, 4);
            }

            // Validate
            if (empty($username)) {
                $errors[] = "Baris {$row}: Username kosong.";
                $failed++;
                continue;
            }

            if (empty($password)) {
                $errors[] = "Baris {$row}: Password kosong.";
                $failed++;
                continue;
            }

            if (empty($namaLengkap)) {
                $errors[] = "Baris {$row}: Nama lengkap kosong.";
                $failed++;
                continue;
            }

            if (!empty($email) && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = "Baris {$row}: Format email tidak valid.";
                $failed++;
                continue;
            }

            if (!in_array($role, ['superadmin', 'user', 'guru'])) {
                $role = 'user';
            }
            if ($role === 'superadmin' && ($actor['role'] ?? '') !== 'superadmin') {
                $errors[] = "Baris {$row}: Hanya Super Administrator yang dapat mengimpor akun superadmin.";
                $failed++;
                continue;
            }

            // Check duplicate
            $stmtCheck->execute([$username]);
            if ($stmtCheck->fetch()) {
                $errors[] = "Baris {$row}: Username '{$username}' sudah ada.";
                $failed++;
                continue;
            }

            // Insert
            $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
            $stmtInsert->execute([$username, $kode_guru, $hashedPassword, $namaLengkap, $jenisKelamin, $nik ?: null, $email ?: null, $tempatLahir, $tglLahir, $tupoksi, $kategoriPtk, $jabatan, $mapel, $statusGuru, $ijazahTerakhir, $tpg, $tmt, $role]);
            $success++;
        }

        db()->commit();

        if ($success > 0) {
            try {
                $helperPath = __DIR__ . '/../modules/e-performance/api/scoring_helper.php';
                if (file_exists($helperPath)) {
                    require_once $helperPath;
                    if (function_exists('perfSyncAllDownstreamFromPortalMaster')) {
                        perfSyncAllDownstreamFromPortalMaster(db());
                    }
                }
            } catch (Throwable $e) {}
        }

        $message = "Import selesai. Berhasil: {$success}, Gagal: {$failed}.";
        json_response(200, true, $message, [
            'success_count' => $success,
            'failed_count'  => $failed,
            'errors'        => $errors
        ]);

    } catch (PDOException $e) {
        if (db()->inTransaction()) db()->rollBack();
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}

function import_value($row, $keys, $default = '') {
    foreach ($keys as $key) {
        if (isset($row[$key]) && trim((string)$row[$key]) !== '') {
            return sanitize(trim((string)$row[$key]));
        }
    }
    return $default;
}

function normalize_import_date($value) {
    if ($value === null || $value === '') return null;
    if (is_numeric($value)) {
        $serial = (float)$value;
        if ($serial > 20000 && $serial < 80000) {
            return gmdate('Y-m-d', (int)(($serial - 25569) * 86400));
        }
    }
    $value = trim((string)$value);
    $formats = ['Y-m-d', 'd/m/Y', 'd-m-Y', 'm/d/Y'];
    foreach ($formats as $format) {
        $date = DateTime::createFromFormat($format, $value);
        if ($date && $date->format($format) === $value) {
            return $date->format('Y-m-d');
        }
    }
    $time = strtotime($value);
    return $time ? date('Y-m-d', $time) : null;
}

function normalize_import_tpg($value) {
    $value = strtolower(trim((string)$value));
    return in_array($value, ['ya', 'y', 'yes', '1', 'true']) ? 'Ya' : 'Tidak';
}

/**
 * Return template format info
 */
function downloadTemplate() {
    portal_require_any_permission(['users_manage', 'gurus_manage']);

    json_response(200, true, 'Template format.', [
        'columns' => [
            ['key' => 'username', 'label' => 'Username', 'required' => true],
            ['key' => 'password', 'label' => 'Password', 'required' => true],
            ['key' => 'nama_lengkap', 'label' => 'Nama Lengkap', 'required' => true],
            ['key' => 'jenis_kelamin', 'label' => 'Jenis Kelamin (L/P)', 'required' => false],
            ['key' => 'nik', 'label' => 'NIK', 'required' => false],
            ['key' => 'email', 'label' => 'Email', 'required' => false],
            ['key' => 'tempat_lahir', 'label' => 'Tempat Lahir', 'required' => false],
            ['key' => 'tgl_lahir', 'label' => 'Tgl Lahir', 'required' => false],
            ['key' => 'tupoksi', 'label' => 'Tupoksi', 'required' => false],
            ['key' => 'kategori_ptk', 'label' => 'Kategori PTK (Pendidik/Tenaga Kependidikan)', 'required' => false],
            ['key' => 'jabatan', 'label' => 'Jabatan', 'required' => false],
            ['key' => 'mapel', 'label' => 'Mata Pelajaran', 'required' => false],
            ['key' => 'status_guru', 'label' => 'Jenis Kepegawaian (GTT/GTY/PTT/PTY)', 'required' => false],
            ['key' => 'ijazah_terakhir', 'label' => 'Pendidikan Terakhir (SMP/SMA/DI/DII/DIII/DIV/S1/S2)', 'required' => false],
            ['key' => 'tpg', 'label' => 'Sertifikasi (Ya/Tidak)', 'required' => false, 'default' => 'Tidak'],
            ['key' => 'tmt', 'label' => 'TMT', 'required' => false],
            ['key' => 'role', 'label' => 'Role (user/superadmin/guru)', 'required' => false, 'default' => 'user']
        ],
        'example' => [
            ['username' => 'guru001', 'password' => 'pass123', 'nama_lengkap' => 'Budi Santoso', 'nik' => '7201010203040001', 'email' => 'budi.santoso@email.com', 'role' => 'user'],
            ['username' => 'guru002', 'password' => 'pass456', 'nama_lengkap' => 'Siti Rahayu', 'nik' => '7201010203040002', 'email' => 'siti.rahayu@email.com', 'role' => 'user']
        ]
    ]);
}
