<?php
/**
 * The Alumni — Public Portal API
 * Register (with mandatory Email OTP/Link verification), Login, Profile Update & Account Credentials Change
 */

require_once __DIR__ . '/schema_helper.php';

$pdo = db();
alumni_ensure_schema($pdo);

function alumni_portal_base_url(): string
{
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $dir = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/modules/the-alumni/api/portal.php'))), '/');
    return $scheme . '://' . $host . $dir . '/portal.php';
}

function alumni_validate_username(string $u): ?string
{
    $u = trim($u);
    if (strlen($u) < 4 || strlen($u) > 40) {
        return 'Username harus terdiri dari 4 sampai 40 karakter.';
    }
    if (!preg_match('/^[A-Za-z0-9._\-]+$/', $u)) {
        return 'Username hanya boleh berisi huruf, angka, titik (.), garis bawah (_), atau strip (-).';
    }
    return null;
}

$action = $_GET['action'] ?? 'meta';

switch ($action) {
    case 'meta':
        json_response(200, true, 'OK', [
            'school_name' => get_setting('nama_sekolah', 'E-Portal'),
            'privacy_notice' => ALUMNI_PRIVACY_NOTICE,
            'year_options' => alumni_year_options(),
            'jenjang_list' => ALUMNI_JENJANG_LIST,
            'studi_jenjang_list' => ALUMNI_STUDI_JENJANG_LIST,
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
            json_response(400, false, 'Username / NIS dan Password / Tanggal Lahir wajib diisi.');
        }

        $st = $pdo->prepare("
            SELECT * FROM alumni_profiles
            WHERE LOWER(username) = LOWER(?) OR LOWER(COALESCE(nis, '')) = LOWER(?) OR LOWER(COALESCE(email, '')) = LOWER(?)
            LIMIT 1
        ");
        $st->execute([$identifier, $identifier, $identifier]);
        $row = $st->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            json_response(401, false, 'Akun alumni tidak ditemukan. Alumni sebelum tahun pelajaran 2025/2026 silakan Register terlebih dahulu.');
        }

        // Verify password:
        // 1) If user has custom password_hash, verify against it first
        // 2) Otherwise (alumni 2025/2026 copied from Portal Admin), allow NIS + Tanggal Lahir (DDMMYYYY / ISO)
        $valid = false;
        if (!empty($row['password_hash'])) {
            $valid = password_verify($password, $row['password_hash']);
        } else {
            $normInputIso = alumni_normalize_date($password);
            $normInputDmy = $normInputIso ? alumni_dob_to_password($normInputIso) : preg_replace('/[^0-9]+/', '', $password);
            $rowDobIso = $row['tanggal_lahir'] ? (string)$row['tanggal_lahir'] : '';
            $rowDobDmy = alumni_dob_to_password($rowDobIso);
            $rowPassPlain = (string)($row['password_plain'] ?? '');

            if ($rowPassPlain !== '' && (strcasecmp($password, $rowPassPlain) === 0 || ($normInputDmy !== '' && strcasecmp($normInputDmy, $rowPassPlain) === 0))) {
                $valid = true;
            } elseif ($rowDobIso !== '' && ($normInputIso === $rowDobIso || ($normInputDmy !== '' && $normInputDmy === $rowDobDmy))) {
                $valid = true;
            }
        }

        if (!$valid) {
            $hint = !empty($row['password_hash'])
                ? 'Username atau password yang Anda masukkan salah.'
                : 'Tanggal lahir / password tidak sesuai. Untuk login awal alumni 2025/2026 gunakan format DDMMYYYY (contoh: 17082008).';
            json_response(401, false, $hint);
        }

        // Enforce email verification for self-registered alumni
        if (($row['source_type'] ?? 'register') === 'register' && (int)($row['email_verified'] ?? 0) !== 1) {
            json_response(403, false, 'Email Anda belum diverifikasi. Silakan masukkan kode verifikasi yang telah dikirim ke email aktif Anda.', [
                'needs_verification' => true,
                'email' => (string)($row['email'] ?? ''),
                'username' => (string)$row['username'],
            ]);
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
        $in = is_array($in) ? $in : [];
        $data = alumni_sanitize_payload($in);

        if (!$data['privacy_agreed']) {
            json_response(400, false, 'Mohon setujui pernyataan privasi data sekolah terlebih dahulu.');
        }
        if ($data['nama_lengkap'] === '') {
            json_response(400, false, 'Nama lengkap wajib diisi.');
        }
        if (!$data['tanggal_lahir']) {
            json_response(400, false, 'Tanggal lahir wajib diisi.');
        }
        if ($data['email'] === '' || !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            json_response(400, false, 'Alamat Email pribadi yang aktif & valid wajib diisi untuk verifikasi akun.');
        }

        $username = trim((string)($in['username'] ?? ''));
        $uErr = alumni_validate_username($username);
        if ($uErr !== null) {
            json_response(400, false, $uErr);
        }

        $password = (string)($in['password'] ?? '');
        $passwordConfirm = (string)($in['password_confirm'] ?? '');
        if (strlen($password) < 6) {
            json_response(400, false, 'Password minimal 6 karakter.');
        }
        if ($password !== $passwordConfirm) {
            json_response(400, false, 'Konfirmasi password tidak cocok.');
        }

        // Check existing email
        $chkEmail = $pdo->prepare("SELECT id, email_verified, source_type FROM alumni_profiles WHERE LOWER(COALESCE(email, '')) = LOWER(?) LIMIT 1");
        $chkEmail->execute([$data['email']]);
        $existingByEmail = $chkEmail->fetch(PDO::FETCH_ASSOC);
        $reuseUnverifiedId = 0;
        if ($existingByEmail) {
            if ((int)$existingByEmail['email_verified'] === 1 || $existingByEmail['source_type'] === 'portal_admin') {
                json_response(409, false, 'Email ini sudah terdaftar dan aktif. Silakan langsung Login.');
            }
            // Allow overwriting a previously unverified registration with the same email
            $reuseUnverifiedId = (int)$existingByEmail['id'];
        }

        // Check duplicate username
        $chkUser = $pdo->prepare("SELECT id FROM alumni_profiles WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1");
        $chkUser->execute([$username, $reuseUnverifiedId]);
        if ($chkUser->fetchColumn()) {
            json_response(409, false, 'Username tersebut sudah dipakai alumni lain. Silakan pilih username lain.');
        }

        // Check duplicate NIS if entered
        if ($data['nis'] !== '') {
            $chkNis = $pdo->prepare("SELECT id FROM alumni_profiles WHERE nis = ? AND id != ? LIMIT 1");
            $chkNis->execute([$data['nis'], $reuseUnverifiedId]);
            if ($chkNis->fetchColumn()) {
                json_response(409, false, 'Nomor Induk (NIS) ini sudah terdaftar di database Alumni. Jika Anda lulusan mulai 2025/2026, silakan langsung Login menggunakan NIS & Tanggal Lahir.');
            }
        }

        $photoFile = $_FILES['foto'] ?? ($_FILES['photo'] ?? null);
        $upload = alumni_handle_photo_upload($photoFile);
        if (!empty($upload['error'])) {
            json_response(400, false, $upload['error']);
        }

        $passHash = password_hash($password, PASSWORD_BCRYPT);
        $verifyCode = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $verifyToken = bin2hex(random_bytes(24));
        $verifyExpires = date('Y-m-d H:i:s', time() + 86400); // 24 hours

        if ($reuseUnverifiedId > 0) {
            $upd = $pdo->prepare("
                UPDATE alumni_profiles SET
                    tahun_lulus = ?, nis = ?, username = ?, password_plain = NULL, password_hash = ?,
                    nama_lengkap = ?, jenis_kelamin = ?, tempat_lahir = ?, tanggal_lahir = ?, kelas_terakhir = ?,
                    no_wa = ?, email = ?, domisili = ?, linkedin_url = ?, tiktok_handle = ?, instagram_handle = ?,
                    pendidikan_jenjang = ?, pendidikan_institusi = ?, pendidikan_tahun_lulus = ?,
                    status_pekerjaan = ?, kerja_perusahaan = ?, kerja_industri = ?, kerja_jabatan = ?, kerja_lokasi = ?, kerja_tahun_mulai = ?,
                    usaha_nama = ?, usaha_bidang = ?, usaha_skala = ?,
                    studi_jenjang = ?, studi_kampus = ?, studi_jurusan = ?, studi_tahun_masuk = ?, studi_lokasi = ?,
                    foto_path = COALESCE(?, foto_path),
                    privacy_agreed = 1, email_verified = 0, email_verify_code = ?, email_verify_token = ?, email_verify_expires = ?,
                    profile_completed = 1
                WHERE id = ?
            ");
            $upd->execute([
                $data['tahun_lulus'],
                $data['nis'] !== '' ? $data['nis'] : null,
                $username,
                $passHash,
                $data['nama_lengkap'],
                $data['jenis_kelamin'],
                $data['tempat_lahir'] !== '' ? $data['tempat_lahir'] : null,
                $data['tanggal_lahir'],
                $data['kelas_terakhir'] !== '' ? $data['kelas_terakhir'] : null,
                $data['no_wa'] !== '' ? $data['no_wa'] : null,
                $data['email'],
                $data['domisili'] !== '' ? $data['domisili'] : null,
                $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
                $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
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
                $data['studi_jenjang'] !== '' ? $data['studi_jenjang'] : null,
                $data['studi_kampus'] !== '' ? $data['studi_kampus'] : null,
                $data['studi_jurusan'] !== '' ? $data['studi_jurusan'] : null,
                $data['studi_tahun_masuk'] !== '' ? $data['studi_tahun_masuk'] : null,
                $data['studi_lokasi'] !== '' ? $data['studi_lokasi'] : null,
                !empty($upload['uploaded']) ? $upload['path'] : null,
                $verifyCode,
                $verifyToken,
                $verifyExpires,
                $reuseUnverifiedId,
            ]);
        } else {
            $ins = $pdo->prepare("
                INSERT INTO alumni_profiles (
                    source_type, tahun_lulus, nis, username, password_plain, password_hash,
                    nama_lengkap, jenis_kelamin, tempat_lahir, tanggal_lahir, kelas_terakhir,
                    no_wa, email, domisili, linkedin_url, tiktok_handle, instagram_handle,
                    pendidikan_jenjang, pendidikan_institusi, pendidikan_tahun_lulus,
                    status_pekerjaan, kerja_perusahaan, kerja_industri, kerja_jabatan, kerja_lokasi, kerja_tahun_mulai,
                    usaha_nama, usaha_bidang, usaha_skala,
                    studi_jenjang, studi_kampus, studi_jurusan, studi_tahun_masuk, studi_lokasi,
                    foto_path, privacy_agreed, email_verified, email_verify_code, email_verify_token, email_verify_expires, profile_completed
                ) VALUES (
                    'register', ?, ?, ?, NULL, ?,
                    ?, ?, ?, ?, ?,
                    ?, ?, ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?, ?, ?,
                    ?, ?, ?,
                    ?, ?, ?, ?, ?,
                    ?, 1, 0, ?, ?, ?, 1
                )
            ");
            $ins->execute([
                $data['tahun_lulus'],
                $data['nis'] !== '' ? $data['nis'] : null,
                $username,
                $passHash,
                $data['nama_lengkap'],
                $data['jenis_kelamin'],
                $data['tempat_lahir'] !== '' ? $data['tempat_lahir'] : null,
                $data['tanggal_lahir'],
                $data['kelas_terakhir'] !== '' ? $data['kelas_terakhir'] : null,
                $data['no_wa'] !== '' ? $data['no_wa'] : null,
                $data['email'],
                $data['domisili'] !== '' ? $data['domisili'] : null,
                $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
                $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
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
                $data['studi_jenjang'] !== '' ? $data['studi_jenjang'] : null,
                $data['studi_kampus'] !== '' ? $data['studi_kampus'] : null,
                $data['studi_jurusan'] !== '' ? $data['studi_jurusan'] : null,
                $data['studi_tahun_masuk'] !== '' ? $data['studi_tahun_masuk'] : null,
                $data['studi_lokasi'] !== '' ? $data['studi_lokasi'] : null,
                !empty($upload['uploaded']) ? $upload['path'] : null,
                $verifyCode,
                $verifyToken,
                $verifyExpires,
            ]);
        }

        $schoolName = get_setting('nama_sekolah', 'E-Portal');
        $verifyUrl = alumni_portal_base_url() . '?verify=' . urlencode($verifyToken);
        $bundle = alumni_send_verification_bundle($pdo, $data['email'], $data['no_wa'], $schoolName, $data['nama_lengkap'], $username, $verifyCode, $verifyUrl, 'register');

        if ($bundle['email_sent'] && $bundle['wa_sent']) {
            $msg = "Pendaftaran tersimpan! Kode & tautan verifikasi telah dikirim ke Email {$data['email']} dan WhatsApp {$data['no_wa']}.";
        } elseif ($bundle['email_sent']) {
            $msg = "Pendaftaran tersimpan! Kode & tautan verifikasi telah dikirim ke Email {$data['email']}. Periksa Inbox atau folder Spam.";
        } elseif ($bundle['wa_sent']) {
            $msg = "Pendaftaran tersimpan! Kode verifikasi telah dikirim ke WhatsApp {$data['no_wa']} (dan email {$data['email']}).";
        } elseif ($bundle['allow_fallback_code']) {
            $msg = "Pendaftaran tersimpan! Email SMTP sekolah belum dikonfigurasi, silakan gunakan kode verifikasi di layar untuk mengaktifkan akun Anda.";
        } else {
            $msg = "Data pendaftaran tersimpan, namun email verifikasi gagal terkirim ({$bundle['mail_error']}). Periksa pengaturan SMTP di Admin The Alumni lalu klik Kirim Ulang Kode.";
        }

        $respData = [
            'requires_verification' => true,
            'email' => $data['email'],
            'username' => $username,
            'mail_sent' => $bundle['any_delivered'],
            'email_sent' => $bundle['email_sent'],
            'wa_sent' => $bundle['wa_sent'],
            'channels' => $bundle['channels'],
            'mail_error' => $bundle['any_delivered'] ? '' : $bundle['mail_error'],
        ];
        if ($bundle['allow_fallback_code']) {
            $respData['fallback_code'] = $verifyCode;
        }
        json_response(201, true, $msg, $respData);
        break;

    case 'verify_email':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $vToken = trim((string)($in['token'] ?? ''));
        $email = trim((string)($in['email'] ?? ''));
        $code = preg_replace('/[^0-9]+/', '', (string)($in['code'] ?? ''));

        $row = null;
        if ($vToken !== '') {
            $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE email_verify_token = ? LIMIT 1");
            $st->execute([$vToken]);
            $row = $st->fetch(PDO::FETCH_ASSOC);
        } elseif ($email !== '' && strlen($code) === 6) {
            $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE LOWER(COALESCE(email,'')) = LOWER(?) AND email_verify_code = ? LIMIT 1");
            $st->execute([$email, $code]);
            $row = $st->fetch(PDO::FETCH_ASSOC);
        } else {
            json_response(400, false, 'Masukkan alamat email dan kode verifikasi 6 digit.');
        }

        if (!$row) {
            json_response(400, false, 'Kode atau tautan verifikasi tidak valid.');
        }
        if (!empty($row['email_verify_expires']) && strtotime((string)$row['email_verify_expires']) < time()) {
            json_response(400, false, 'Kode verifikasi telah kedaluwarsa. Silakan klik Kirim Ulang Kode.');
        }

        // If this verification is for a pending account change, apply it too!
        $pendingRaw = (string)($row['pending_account_json'] ?? '');
        $pending = $pendingRaw !== '' ? json_decode($pendingRaw, true) : null;
        if (is_array($pending) && !empty($pending)) {
            $newUser = trim((string)($pending['username'] ?? $row['username']));
            $newEmail = trim((string)($pending['email'] ?? $row['email']));
            $newHash = (string)($pending['password_hash'] ?? '');

            $chkU = $pdo->prepare("SELECT id FROM alumni_profiles WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1");
            $chkU->execute([$newUser, (int)$row['id']]);
            if ($chkU->fetchColumn()) {
                json_response(409, false, 'Username tujuan sudah digunakan akun lain. Ulangi pengajuan perubahan.');
            }

            if ($newHash !== '') {
                $pdo->prepare("
                    UPDATE alumni_profiles
                    SET username = ?, email = ?, password_hash = ?, password_plain = NULL,
                        email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL, pending_account_json = NULL
                    WHERE id = ?
                ")->execute([$newUser, $newEmail, $newHash, (int)$row['id']]);
            } else {
                $pdo->prepare("
                    UPDATE alumni_profiles
                    SET username = ?, email = ?,
                        email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL, pending_account_json = NULL
                    WHERE id = ?
                ")->execute([$newUser, $newEmail, (int)$row['id']]);
            }

            $stUpd = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
            $stUpd->execute([(int)$row['id']]);
            $updated = $stUpd->fetch(PDO::FETCH_ASSOC);
            $jwt = alumni_sign_token(['type' => 'alumni', 'id' => (int)$row['id']]);
            json_response(200, true, 'Verifikasi berhasil! Perubahan username, password, dan email aktif Anda telah diterapkan.', [
                'token' => $jwt,
                'alumni' => alumni_public_row($updated),
            ]);
        }

        // Registration email verification
        $pdo->prepare("
            UPDATE alumni_profiles
            SET email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL
            WHERE id = ?
        ")->execute([(int)$row['id']]);

        $stUpd = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
        $stUpd->execute([(int)$row['id']]);
        $updated = $stUpd->fetch(PDO::FETCH_ASSOC);

        $jwt = alumni_sign_token(['type' => 'alumni', 'id' => (int)$row['id']]);
        json_response(200, true, 'Email berhasil diverifikasi! Akun alumni Anda kini aktif.', [
            'token' => $jwt,
            'alumni' => alumni_public_row($updated),
        ]);
        break;

    case 'resend_verification':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $email = trim((string)($in['email'] ?? ''));
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            json_response(400, false, 'Masukkan alamat email yang valid.');
        }

        $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE LOWER(COALESCE(email,'')) = LOWER(?) LIMIT 1");
        $st->execute([$email]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            json_response(404, false, 'Email tersebut belum terdaftar.');
        }
        if ((int)$row['email_verified'] === 1 && empty($row['pending_account_json'])) {
            json_response(400, false, 'Email ini sudah terverifikasi. Silakan langsung Login.');
        }

        $verifyCode = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $verifyToken = bin2hex(random_bytes(24));
        $verifyExpires = date('Y-m-d H:i:s', time() + 86400);

        $pdo->prepare("UPDATE alumni_profiles SET email_verify_code = ?, email_verify_token = ?, email_verify_expires = ? WHERE id = ?")
            ->execute([$verifyCode, $verifyToken, $verifyExpires, (int)$row['id']]);

        $schoolName = get_setting('nama_sekolah', 'E-Portal');
        $verifyUrl = alumni_portal_base_url() . '?verify=' . urlencode($verifyToken);
        $purpose = !empty($row['pending_account_json']) ? 'account_change' : 'register';
        $bundle = alumni_send_verification_bundle($pdo, $email, (string)($row['no_wa'] ?? ''), $schoolName, (string)$row['nama_lengkap'], (string)$row['username'], $verifyCode, $verifyUrl, $purpose);

        if (!$bundle['any_delivered'] && !$bundle['allow_fallback_code']) {
            json_response(500, false, $bundle['mail_error'] ?: 'Gagal mengirim email verifikasi. Pastikan Pengaturan Email SMTP di Admin The Alumni sudah benar.');
        }

        $rData = [
            'email_sent' => $bundle['email_sent'],
            'wa_sent' => $bundle['wa_sent'],
            'channels' => $bundle['channels'],
        ];
        if ($bundle['allow_fallback_code']) {
            $rData['fallback_code'] = $verifyCode;
            $rMsg = 'SMTP sekolah belum aktif. Gunakan kode verifikasi sementara yang tampil di layar.';
        } elseif ($bundle['email_sent'] && $bundle['wa_sent']) {
            $rMsg = "Kode verifikasi baru telah dikirim ke Email {$email} dan WhatsApp Anda.";
        } elseif ($bundle['wa_sent']) {
            $rMsg = "Kode verifikasi baru telah dikirim ke WhatsApp Anda.";
        } else {
            $rMsg = "Kode verifikasi baru telah dikirim ke Email {$email}. Cek Inbox / folder Spam.";
        }
        json_response(200, true, $rMsg, $rData);
        break;

    case 'forgot_password':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $in = get_input();
        $identifier = trim((string)($in['identifier'] ?? $in['email'] ?? $in['username'] ?? ''));
        if ($identifier === '') {
            json_response(400, false, 'Masukkan Email aktif, Username, atau NIS yang terdaftar.');
        }

        $cfg = alumni_get_mail_config($pdo);
        if (!alumni_is_mail_configured($cfg)) {
            json_response(500, false, 'Pengiriman email sekolah belum aktif. Mohon hubungi Admin The Alumni untuk mengaktifkan pengaturan Email SMTP.');
        }

        $st = $pdo->prepare("
            SELECT * FROM alumni_profiles
            WHERE LOWER(COALESCE(email,'')) = LOWER(?)
               OR LOWER(username) = LOWER(?)
               OR LOWER(COALESCE(nis,'')) = LOWER(?)
            LIMIT 1
        ");
        $st->execute([$identifier, $identifier, $identifier]);
        $row = $st->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            json_response(404, false, 'Akun alumni tidak ditemukan. Pastikan Email, Username, atau NIS yang Anda masukkan benar.');
        }

        $targetEmail = trim((string)($row['email'] ?? ''));
        if ($targetEmail === '' || !filter_var($targetEmail, FILTER_VALIDATE_EMAIL)) {
            json_response(400, false, 'Akun ini belum memiliki alamat email pribadi yang aktif. Silakan hubungi Admin sekolah untuk memperbarui email atau mereset password Anda.');
        }

        $newPassword = alumni_generate_temp_password(8);
        $schoolName = get_setting('nama_sekolah', 'E-Portal');
        $loginUrl = alumni_portal_base_url() . '?tab=login';
        $html = alumni_build_reset_password_email($schoolName, (string)$row['nama_lengkap'], (string)$row['username'], $newPassword, $loginUrl);
        $mailRes = alumni_send_email($pdo, $targetEmail, (string)$row['nama_lengkap'], "Reset Password Alumni — {$schoolName}", $html);

        if (empty($mailRes['sent'])) {
            json_response(500, false, 'Gagal mengirim password baru ke email: ' . ($mailRes['error'] ?? 'Cek pengaturan SMTP sekolah.'));
        }

        // Only update password after email is confirmed delivered
        $newHash = password_hash($newPassword, PASSWORD_BCRYPT);
        $pdo->prepare("
            UPDATE alumni_profiles
            SET password_hash = ?, password_plain = NULL,
                email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL
            WHERE id = ?
        ")->execute([$newHash, (int)$row['id']]);

        $masked = alumni_mask_email($targetEmail);
        json_response(200, true, "Password baru berhasil dikirim ke email {$masked}! Silakan cek Inbox atau folder Spam, lalu login menggunakan password baru tersebut.", [
            'masked_email' => $masked,
            'username' => (string)$row['username'],
        ]);
        break;

    case 'me':
        $alumni = alumni_auth_member($pdo);
        json_response(200, true, 'OK', ['alumni' => $alumni]);
        break;

    case 'request_account_change':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $me = alumni_auth_member($pdo);
        $in = get_input();

        $newUsername = trim((string)($in['username'] ?? $me['username']));
        $newEmail = trim((string)($in['email'] ?? ($me['email'] ?? '')));
        $newPassword = (string)($in['new_password'] ?? '');
        $confirmPassword = (string)($in['confirm_password'] ?? '');

        $uErr = alumni_validate_username($newUsername);
        if ($uErr !== null) {
            json_response(400, false, $uErr);
        }
        if ($newEmail === '' || !filter_var($newEmail, FILTER_VALIDATE_EMAIL)) {
            json_response(400, false, 'Alamat Email aktif yang valid wajib diisi untuk verifikasi perubahan akun.');
        }
        if ($newPassword !== '') {
            if (strlen($newPassword) < 6) {
                json_response(400, false, 'Password baru minimal 6 karakter.');
            }
            if ($newPassword !== $confirmPassword) {
                json_response(400, false, 'Konfirmasi password baru tidak cocok.');
            }
        }

        // Check unique username
        $chkU = $pdo->prepare("SELECT id FROM alumni_profiles WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1");
        $chkU->execute([$newUsername, (int)$me['id']]);
        if ($chkU->fetchColumn()) {
            json_response(409, false, 'Username tersebut sudah digunakan alumni lain.');
        }
        // Check unique verified email
        $chkE = $pdo->prepare("SELECT id FROM alumni_profiles WHERE LOWER(COALESCE(email,'')) = LOWER(?) AND id != ? AND email_verified = 1 LIMIT 1");
        $chkE->execute([$newEmail, (int)$me['id']]);
        if ($chkE->fetchColumn()) {
            json_response(409, false, 'Email tersebut sudah digunakan oleh akun alumni lain.');
        }

        $pending = [
            'username' => $newUsername,
            'email' => $newEmail,
            'password_hash' => $newPassword !== '' ? password_hash($newPassword, PASSWORD_BCRYPT) : '',
        ];
        $verifyCode = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $verifyToken = bin2hex(random_bytes(24));
        $verifyExpires = date('Y-m-d H:i:s', time() + 1800); // 30 minutes

        $pdo->prepare("
            UPDATE alumni_profiles
            SET pending_account_json = ?, email_verify_code = ?, email_verify_token = ?, email_verify_expires = ?
            WHERE id = ?
        ")->execute([json_encode($pending), $verifyCode, $verifyToken, $verifyExpires, (int)$me['id']]);

        $schoolName = get_setting('nama_sekolah', 'E-Portal');
        $verifyUrl = alumni_portal_base_url() . '?verify=' . urlencode($verifyToken);
        $bundle = alumni_send_verification_bundle($pdo, $newEmail, (string)($me['no_wa'] ?? ''), $schoolName, (string)$me['nama_lengkap'], $newUsername, $verifyCode, $verifyUrl, 'account_change');

        if (!$bundle['any_delivered'] && !$bundle['allow_fallback_code']) {
            json_response(500, false, 'Gagal mengirim kode verifikasi ke email: ' . ($bundle['mail_error'] ?: 'SMTP belum dikonfigurasi dengan benar.'));
        }

        $resPayload = [
            'pending_email' => $newEmail,
            'email_sent' => $bundle['email_sent'],
            'wa_sent' => $bundle['wa_sent'],
        ];
        if ($bundle['allow_fallback_code']) {
            $resPayload['fallback_code'] = $verifyCode;
            $cMsg = 'Email SMTP belum dikonfigurasi. Gunakan kode konfirmasi sementara di layar untuk menyimpan perubahan akun Anda.';
        } elseif ($bundle['email_sent'] && $bundle['wa_sent']) {
            $cMsg = "Kode konfirmasi 6 digit telah dikirim ke Email {$newEmail} dan WhatsApp Anda.";
        } elseif ($bundle['wa_sent']) {
            $cMsg = "Kode konfirmasi 6 digit telah dikirim ke WhatsApp Anda.";
        } else {
            $cMsg = "Kode konfirmasi 6 digit telah dikirim ke Email {$newEmail}. Cek Inbox / folder Spam.";
        }
        json_response(200, true, $cMsg, $resPayload);
        break;

    case 'confirm_account_change':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') json_response(405, false, 'Method not allowed.');
        $me = alumni_auth_member($pdo);
        $in = get_input();
        $code = preg_replace('/[^0-9]+/', '', (string)($in['code'] ?? ''));
        if (strlen($code) !== 6) {
            json_response(400, false, 'Masukkan kode verifikasi 6 digit dari email Anda.');
        }

        $st = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
        $st->execute([(int)$me['id']]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if (!$row || empty($row['pending_account_json'])) {
            json_response(400, false, 'Tidak ada pengajuan perubahan akun yang menunggu verifikasi.');
        }
        if ((string)$row['email_verify_code'] !== $code) {
            json_response(400, false, 'Kode verifikasi salah. Periksa kembali inbox/spam email Anda.');
        }
        if (!empty($row['email_verify_expires']) && strtotime((string)$row['email_verify_expires']) < time()) {
            json_response(400, false, 'Kode verifikasi telah kedaluwarsa. Silakan ajukan ulang.');
        }

        $pending = json_decode((string)$row['pending_account_json'], true);
        if (!is_array($pending)) {
            json_response(400, false, 'Data perubahan tidak valid.');
        }

        $newUser = trim((string)($pending['username'] ?? $row['username']));
        $newEmail = trim((string)($pending['email'] ?? $row['email']));
        $newHash = (string)($pending['password_hash'] ?? '');

        $chkU = $pdo->prepare("SELECT id FROM alumni_profiles WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1");
        $chkU->execute([$newUser, (int)$row['id']]);
        if ($chkU->fetchColumn()) {
            json_response(409, false, 'Username tersebut sudah dipakai akun lain.');
        }

        if ($newHash !== '') {
            $pdo->prepare("
                UPDATE alumni_profiles
                SET username = ?, email = ?, password_hash = ?, password_plain = NULL,
                    email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL, pending_account_json = NULL
                WHERE id = ?
            ")->execute([$newUser, $newEmail, $newHash, (int)$row['id']]);
        } else {
            $pdo->prepare("
                UPDATE alumni_profiles
                SET username = ?, email = ?,
                    email_verified = 1, email_verify_code = NULL, email_verify_token = NULL, email_verify_expires = NULL, pending_account_json = NULL
                WHERE id = ?
            ")->execute([$newUser, $newEmail, (int)$row['id']]);
        }

        $stUpd = $pdo->prepare("SELECT * FROM alumni_profiles WHERE id = ? LIMIT 1");
        $stUpd->execute([(int)$row['id']]);
        $updated = $stUpd->fetch(PDO::FETCH_ASSOC);

        json_response(200, true, 'Username, password, dan email aktif Anda berhasil diverifikasi & diperbarui!', [
            'alumni' => alumni_public_row($updated),
        ]);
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
        // Keep existing password_plain ONLY if they haven't set a custom password yet
        $passPlain = empty($me['has_custom_password'])
            ? (alumni_dob_to_password($dobIso) ?: ($me['password_plain'] ?? $me['username']))
            : null;
        // Keep verified email immutable through biodata save (changing verified email goes via Account Change OTP)
        $emailToSave = !empty($me['email_verified']) ? ($me['email'] ?? null) : ($data['email'] !== '' ? $data['email'] : ($me['email'] ?? null));

        $upd = $pdo->prepare("
            UPDATE alumni_profiles SET
                tahun_lulus = ?, nis = ?, password_plain = ?,
                nama_lengkap = ?, jenis_kelamin = ?, tempat_lahir = ?, tanggal_lahir = ?, kelas_terakhir = ?,
                no_wa = ?, email = ?, domisili = ?, linkedin_url = ?, tiktok_handle = ?, instagram_handle = ?,
                pendidikan_jenjang = ?, pendidikan_institusi = ?, pendidikan_tahun_lulus = ?,
                status_pekerjaan = ?, kerja_perusahaan = ?, kerja_industri = ?, kerja_jabatan = ?, kerja_lokasi = ?, kerja_tahun_mulai = ?,
                usaha_nama = ?, usaha_bidang = ?, usaha_skala = ?,
                studi_jenjang = ?, studi_kampus = ?, studi_jurusan = ?, studi_tahun_masuk = ?, studi_lokasi = ?,
                foto_path = ?, privacy_agreed = 1, profile_completed = 1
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
            $emailToSave,
            $data['domisili'] !== '' ? $data['domisili'] : null,
            $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
            $data['tiktok_handle'] !== '' ? $data['tiktok_handle'] : null,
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
            $data['studi_jenjang'] !== '' ? $data['studi_jenjang'] : null,
            $data['studi_kampus'] !== '' ? $data['studi_kampus'] : null,
            $data['studi_jurusan'] !== '' ? $data['studi_jurusan'] : null,
            $data['studi_tahun_masuk'] !== '' ? $data['studi_tahun_masuk'] : null,
            $data['studi_lokasi'] !== '' ? $data['studi_lokasi'] : null,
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
