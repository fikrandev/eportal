<?php
/**
 * The Alumni — Public Portal API (Register / Login / Self Profile Update)
 */

require_once __DIR__ . '/schema_helper.php';

$pdo = db();
alumni_ensure_schema($pdo);

$action = $_GET['action'] ?? 'meta';

switch ($action) {
    case 'meta':
        json_response(200, true, 'OK', [
            'school_name' => get_setting('nama_sekolah', 'E-Portal'),
            'privacy_notice' => ALUMNI_PRIVACY_NOTICE,
            'year_options' => alumni_year_options(),
            'jenjang_list' => ALUMNI_JENJANG_LIST,
            'status_list' => ALUMNI_STATUS_LIST,
            'skala_list' => ALUMNI_SKALA_LIST,
        ]);
        break;

    case 'login':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $identifier = trim((string)($in['username'] ?? $in['nis'] ?? $in['identifier'] ?? ''));
        $password = trim((string)($in['password'] ?? $in['tanggal_lahir'] ?? ''));

        if ($identifier === '' || $password === '') {
            json_response(400, false, 'NIS / Username dan Tanggal Lahir wajib diisi.');
        }

        $st = $pdo->prepare("
            SELECT * FROM alumni_profiles
            WHERE LOWER(username) = LOWER(?) OR LOWER(COALESCE(nis, '')) = LOWER(?) OR LOWER(COALESCE(email, '')) = LOWER(?)
            LIMIT 1
        ");
        $st->execute([$identifier, $identifier, $identifier]);
        $row = $st->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            json_response(401, false, 'Data alumni tidak ditemukan. Jika Anda alumni yang belum terdaftar di Portal Admin, silakan klik menu Register.');
        }

        // Accept DDMMYYYY, YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or password_plain / password_hash
        $normInputIso = alumni_normalize_date($password);
        $normInputDmy = $normInputIso ? alumni_dob_to_password($normInputIso) : preg_replace('/[^0-9]+/', '', $password);
        $rowDobIso = $row['tanggal_lahir'] ? (string)$row['tanggal_lahir'] : '';
        $rowDobDmy = alumni_dob_to_password($rowDobIso);
        $rowPassPlain = (string)($row['password_plain'] ?? '');

        $valid = false;
        if (!empty($row['password_hash']) && password_verify($password, $row['password_hash'])) {
            $valid = true;
        } elseif ($rowPassPlain !== '' && (strcasecmp($password, $rowPassPlain) === 0 || ($normInputDmy !== '' && strcasecmp($normInputDmy, $rowPassPlain) === 0))) {
            $valid = true;
        } elseif ($rowDobIso !== '' && ($normInputIso === $rowDobIso || ($normInputDmy !== '' && $normInputDmy === $rowDobDmy))) {
            $valid = true;
        }

        if (!$valid) {
            json_response(401, false, 'Tanggal lahir / password tidak sesuai. Format: DDMMYYYY (contoh: 17082005).');
        }

        $token = alumni_sign_token(['type' => 'alumni', 'id' => (int)$row['id']]);
        json_response(200, true, 'Login berhasil.', [
            'token' => $token,
            'alumni' => alumni_public_row($row),
        ]);
        break;

    case 'register':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = !empty($_POST) ? $_POST : get_input();
        $data = alumni_sanitize_payload(is_array($in) ? $in : []);

        if (!$data['privacy_agreed']) {
            json_response(400, false, 'Mohon setujui pernyataan privasi data sekolah terlebih dahulu.');
        }
        if ($data['nama_lengkap'] === '') {
            json_response(400, false, 'Nama lengkap wajib diisi.');
        }
        if (!$data['tanggal_lahir']) {
            json_response(400, false, 'Tanggal lahir wajib diisi (digunakan sebagai password login Anda).');
        }
        if ($data['no_wa'] === '' && $data['email'] === '') {
            json_response(400, false, 'Isi minimal Nomor WhatsApp/Telepon aktif atau Email pribadi.');
        }

        // Check duplicate NIS if entered
        if ($data['nis'] !== '') {
            $chk = $pdo->prepare("SELECT id FROM alumni_profiles WHERE nis = ? OR username = ? LIMIT 1");
            $chk->execute([$data['nis'], $data['nis']]);
            if ($chk->fetchColumn()) {
                json_response(409, false, 'Nomor Induk (NIS) ini sudah terdaftar di database Alumni. Silakan langsung Login menggunakan NIS & Tanggal Lahir Anda.');
            }
        }

        $photoFile = $_FILES['foto'] ?? ($_FILES['photo'] ?? null);
        $upload = alumni_handle_photo_upload($photoFile);
        if (!empty($upload['error'])) {
            json_response(400, false, $upload['error']);
        }

        $username = alumni_generate_username($pdo, $data['nis'], $data['email'], $data['no_wa']);
        $passPlain = alumni_dob_to_password($data['tanggal_lahir']);

        $ins = $pdo->prepare("
            INSERT INTO alumni_profiles (
                source_type, tahun_lulus, nis, username, password_plain,
                nama_lengkap, jenis_kelamin, tempat_lahir, tanggal_lahir, kelas_terakhir,
                no_wa, email, domisili, linkedin_url, instagram_handle,
                pendidikan_jenjang, pendidikan_institusi, pendidikan_tahun_lulus,
                status_pekerjaan, kerja_perusahaan, kerja_industri, kerja_jabatan, kerja_lokasi, kerja_tahun_mulai,
                usaha_nama, usaha_bidang, usaha_skala, foto_path, privacy_agreed, profile_completed
            ) VALUES (
                'register', ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, 1, 1
            )
        ");
        $ins->execute([
            $data['tahun_lulus'],
            $data['nis'] !== '' ? $data['nis'] : null,
            $username,
            $passPlain,
            $data['nama_lengkap'],
            $data['jenis_kelamin'],
            $data['tempat_lahir'] !== '' ? $data['tempat_lahir'] : null,
            $data['tanggal_lahir'],
            $data['kelas_terakhir'] !== '' ? $data['kelas_terakhir'] : null,
            $data['no_wa'] !== '' ? $data['no_wa'] : null,
            $data['email'] !== '' ? $data['email'] : null,
            $data['domisili'] !== '' ? $data['domisili'] : null,
            $data['linkedin_url'] !== '' ? $data['linkedin_url'] : null,
            $data['instagram_handle'] !== '' ? $data['instagram_handle'] : null,
            $data['pendidikan_jenjang'] !== '' ? $data['pendidikan_jenjang'] : null,
            $data['pendidikan_institusi'] !== '' ? $data['pendidikan_institusi'] : null,
            $data['pendidikan_tahun_lulus'] !== '' ? $data['pendidikan_tahun_lulus'] : null,
            $data['status_pekerjaan'] !== '' ? $data['status_pekerjaan'] : null,
            $data['kerja_perusahaan'] !== '' ? $data['kerja_perusahaan'] : null,
            $data['kerja_industri'] !== '' ? $data['kerja_industri'] : null,
            $data['kerja_jabatan'] !== '' ? $data['kerja_jabatan'] : null,
            $data['kerja_lokasi'] !== '' ? $data['kerja_lokasi'] : null,
            $data['kerja_tahun_mulai'] !== '' ? $data['kerja_tahun_mulai'] : null,
            $data['usaha_nama'] !== '' ? $data['usaha_nama'] : null,
            $data['usaha_bidang'] !== '' ? $data['usaha_bidang'] : null,
            $data['usaha_skala'] !== '' ? $data['usaha_skala'] : null,
            !empty($upload['uploaded']) ? $upload['path'] : null,
        ]);

        $newId = (int)$pdo->lastInsertId();
        $stNew = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
        $stNew->execute([$newId]);
        $rowNew = $stNew->fetch(PDO::FETCH_ASSOC);

        $token = alumni_sign_token(['type' => 'alumni', 'id' => $newId]);
        json_response(201, true, 'Pendaftaran alumni berhasil disimpan! Terima kasih telah melengkapi data.', [
            'token' => $token,
            'alumni' => alumni_public_row($rowNew),
        ]);
        break;

    case 'me':
        $alumni = alumni_auth_member($pdo);
        json_response(200, true, 'OK', ['alumni' => $alumni]);
        break;

    case 'update_profile':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $me = alumni_auth_member($pdo);
        $in = !empty($_POST) ? $_POST : get_input();
        $data = alumni_sanitize_payload(is_array($in) ? $in : []);

        if ($data['nama_lengkap'] === '') {
            json_response(400, false, 'Nama lengkap wajib diisi.');
        }

        $photoFile = $_FILES['foto'] ?? ($_FILES['photo'] ?? null);
        $upload = alumni_handle_photo_upload($photoFile);
        if (!empty($upload['error'])) {
            json_response(400, false, $upload['error']);
        }

        $fotoPath = $me['foto_path'] ?? null;
        if (!empty($upload['uploaded'])) {
            if (!empty($fotoPath) && strpos($fotoPath, 'uploads/alumni/') === 0) {
                safe_unlink_in_dir($fotoPath, 'uploads');
            }
            $fotoPath = $upload['path'];
        }

        $dobIso = $data['tanggal_lahir'] ?: ($me['tanggal_lahir'] ?? null);
        $passPlain = alumni_dob_to_password($dobIso) ?: ($me['password_plain'] ?? $me['username']);

        $upd = $pdo->prepare("
            UPDATE alumni_profiles SET
                tahun_lulus = ?, nis = ?, password_plain = ?,
                nama_lengkap = ?, jenis_kelamin = ?, tempat_lahir = ?, tanggal_lahir = ?, kelas_terakhir = ?,
                no_wa = ?, email = ?, domisili = ?, linkedin_url = ?, instagram_handle = ?,
                pendidikan_jenjang = ?, pendidikan_institusi = ?, pendidikan_tahun_lulus = ?,
                status_pekerjaan = ?, kerja_perusahaan = ?, kerja_industri = ?, kerja_jabatan = ?, kerja_lokasi = ?, kerja_tahun_mulai = ?,
                usaha_nama = ?, usaha_bidang = ?, usaha_skala = ?, foto_path = ?,
                privacy_agreed = 1, profile_completed = 1
            WHERE id = ?
        ");
        $upd->execute([
            $data['tahun_lulus'],
            $data['nis'] !== '' ? $data['nis'] : ($me['nis'] ?? null),
            $passPlain,
            $data['nama_lengkap'],
            $data['jenis_kelamin'],
            $data['tempat_lahir'] !== '' ? $data['tempat_lahir'] : null,
            $dobIso,
            $data['kelas_terakhir'] !== '' ? $data['kelas_terakhir'] : ($me['kelas_terakhir'] ?? null),
            $data['no_wa'] !== '' ? $data['no_wa'] : null,
            $data['email'] !== '' ? $data['email'] : null,
            $data['domisili'] !== '' ? $data['domisili'] : null,
            $data['linkedin_url'] !== '' ? $data['linkedin_url'] : null,
            $data['instagram_handle'] !== '' ? $data['instagram_handle'] : null,
            $data['pendidikan_jenjang'] !== '' ? $data['pendidikan_jenjang'] : null,
            $data['pendidikan_institusi'] !== '' ? $data['pendidikan_institusi'] : null,
            $data['pendidikan_tahun_lulus'] !== '' ? $data['pendidikan_tahun_lulus'] : null,
            $data['status_pekerjaan'] !== '' ? $data['status_pekerjaan'] : null,
            $data['kerja_perusahaan'] !== '' ? $data['kerja_perusahaan'] : null,
            $data['kerja_industri'] !== '' ? $data['kerja_industri'] : null,
            $data['kerja_jabatan'] !== '' ? $data['kerja_jabatan'] : null,
            $data['kerja_lokasi'] !== '' ? $data['kerja_lokasi'] : null,
            $data['kerja_tahun_mulai'] !== '' ? $data['kerja_tahun_mulai'] : null,
            $data['usaha_nama'] !== '' ? $data['usaha_nama'] : null,
            $data['usaha_bidang'] !== '' ? $data['usaha_bidang'] : null,
            $data['usaha_skala'] !== '' ? $data['usaha_skala'] : null,
            $fotoPath,
            (int)$me['id'],
        ]);

        $stUpd = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
        $stUpd->execute([(int)$me['id']]);
        $updated = $stUpd->fetch(PDO::FETCH_ASSOC);

        json_response(200, true, 'Data profil alumni berhasil disimpan!', [
            'alumni' => alumni_public_row($updated),
        ]);
        break;

    default:
        json_response(400, false, 'Action tidak dikenal.');
}
