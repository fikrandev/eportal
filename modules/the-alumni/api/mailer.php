<?php
/**
 * The Alumni — Zero-Dependency SMTP & PHP Mail Helper
 * Supports SSL (465), STARTTLS (587), plain SMTP, and native PHP mail() fallback.
 */

function alumni_get_mail_config(PDO $pdo): array
{
    $schoolName = get_setting('nama_sekolah', 'E-Portal Sekolah');
    $hostDomain = preg_replace('/^www\./i', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $hostDomain = preg_replace('/:\d+$/', '', $hostDomain);
    if ($hostDomain === '' || $hostDomain === 'localhost') {
        $hostDomain = 'school.local';
    }
    $defaultFrom = 'noreply@' . $hostDomain;

    return [
        'smtp_enabled' => get_setting('alumni_smtp_enabled', '0') === '1',
        'smtp_host'    => trim((string)get_setting('alumni_smtp_host', '')),
        'smtp_port'    => (int)get_setting('alumni_smtp_port', '465'),
        'smtp_secure'  => strtolower(trim((string)get_setting('alumni_smtp_secure', 'ssl'))), // ssl | tls | none
        'smtp_user'    => trim((string)get_setting('alumni_smtp_user', '')),
        'smtp_pass'    => (string)get_setting('alumni_smtp_pass', ''),
        'from_email'   => trim((string)get_setting('alumni_mail_from_email', '')) ?: $defaultFrom,
        'from_name'    => trim((string)get_setting('alumni_mail_from_name', '')) ?: ('The Alumni — ' . $schoolName),
    ];
}

function alumni_save_mail_config(PDO $pdo, array $in): void
{
    $map = [
        'alumni_smtp_enabled'    => !empty($in['smtp_enabled']) ? '1' : '0',
        'alumni_smtp_host'       => trim((string)($in['smtp_host'] ?? '')),
        'alumni_smtp_port'       => (string)max(1, (int)($in['smtp_port'] ?? 465)),
        'alumni_smtp_secure'     => in_array(strtolower(trim((string)($in['smtp_secure'] ?? 'ssl'))), ['ssl', 'tls', 'none'], true)
            ? strtolower(trim((string)$in['smtp_secure']))
            : 'ssl',
        'alumni_smtp_user'       => trim((string)($in['smtp_user'] ?? '')),
        'alumni_mail_from_email' => trim((string)($in['from_email'] ?? '')),
        'alumni_mail_from_name'  => trim((string)($in['from_name'] ?? '')),
    ];
    // Only overwrite password if explicitly provided (non-empty)
    if (isset($in['smtp_pass']) && (string)$in['smtp_pass'] !== '' && (string)$in['smtp_pass'] !== '••••••••') {
        $map['alumni_smtp_pass'] = (string)$in['smtp_pass'];
    }

    $st = $pdo->prepare("
        INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)
        ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
    ");
    foreach ($map as $k => $v) {
        $st->execute([$k, $v]);
    }
}

function alumni_smtp_read($fp): string
{
    $out = '';
    while (!feof($fp)) {
        $line = fgets($fp, 515);
        if ($line === false) break;
        $out .= $line;
        if (strlen($line) < 4 || $line[3] === ' ') break;
    }
    return $out;
}

function alumni_smtp_cmd($fp, string $cmd, array $expectCodes): array
{
    fwrite($fp, $cmd . "\r\n");
    $resp = alumni_smtp_read($fp);
    $code = (int)substr(trim($resp), 0, 3);
    if (!in_array($code, $expectCodes, true)) {
        return ['ok' => false, 'resp' => trim($resp)];
    }
    return ['ok' => true, 'resp' => trim($resp)];
}

function alumni_encode_header(string $str): string
{
    if (preg_match('/[^\x20-\x7E]/', $str)) {
        return '=?UTF-8?B?' . base64_encode($str) . '?=';
    }
    return $str;
}

function alumni_send_email(PDO $pdo, string $toEmail, string $toName, string $subject, string $htmlBody): array
{
    $toEmail = trim($toEmail);
    if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
        return ['sent' => false, 'error' => 'Alamat email tujuan tidak valid.'];
    }

    $cfg = alumni_get_mail_config($pdo);
    $fromEmail = filter_var($cfg['from_email'], FILTER_VALIDATE_EMAIL) ? $cfg['from_email'] : 'noreply@localhost';
    $fromName = $cfg['from_name'] ?: 'The Alumni';

    $encodedSubject = alumni_encode_header($subject);
    $encodedFrom = alumni_encode_header($fromName) . " <{$fromEmail}>";
    $encodedTo = $toName !== '' ? (alumni_encode_header($toName) . " <{$toEmail}>") : $toEmail;
    $bodyB64 = chunk_split(base64_encode($htmlBody));

    if ($cfg['smtp_enabled'] && $cfg['smtp_host'] !== '') {
        $host = $cfg['smtp_host'];
        $port = $cfg['smtp_port'] ?: 465;
        $secure = $cfg['smtp_secure'];
        $remote = ($secure === 'ssl' ? 'ssl://' : '') . $host . ':' . $port;

        $ctx = stream_context_create([
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
                'allow_self_signed' => true,
            ],
        ]);
        $errno = 0;
        $errstr = '';
        $fp = @stream_socket_client($remote, $errno, $errstr, 15, STREAM_CLIENT_CONNECT, $ctx);
        if (!$fp) {
            return ['sent' => false, 'error' => "Koneksi SMTP gagal ({$host}:{$port}): {$errstr}"];
        }
        stream_set_timeout($fp, 15);

        $greet = alumni_smtp_read($fp);
        if ((int)substr(trim($greet), 0, 3) !== 220) {
            fclose($fp);
            return ['sent' => false, 'error' => 'SMTP greeting gagal: ' . trim($greet)];
        }

        $ehloHost = preg_replace('/[^a-zA-Z0-9.\-]/', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost')) ?: 'localhost';
        $r = alumni_smtp_cmd($fp, "EHLO {$ehloHost}", [250]);
        if (!$r['ok']) {
            fclose($fp);
            return ['sent' => false, 'error' => 'SMTP EHLO gagal: ' . $r['resp']];
        }

        if ($secure === 'tls') {
            $r = alumni_smtp_cmd($fp, 'STARTTLS', [220]);
            if (!$r['ok']) {
                fclose($fp);
                return ['sent' => false, 'error' => 'SMTP STARTTLS gagal: ' . $r['resp']];
            }
            $cryptoOk = @stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
            if (!$cryptoOk) {
                fclose($fp);
                return ['sent' => false, 'error' => 'Negosiasi TLS SMTP gagal.'];
            }
            $r = alumni_smtp_cmd($fp, "EHLO {$ehloHost}", [250]);
            if (!$r['ok']) {
                fclose($fp);
                return ['sent' => false, 'error' => 'SMTP EHLO (pasca TLS) gagal: ' . $r['resp']];
            }
        }

        if ($cfg['smtp_user'] !== '') {
            $r = alumni_smtp_cmd($fp, 'AUTH LOGIN', [334]);
            if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP AUTH gagal: ' . $r['resp']]; }
            $r = alumni_smtp_cmd($fp, base64_encode($cfg['smtp_user']), [334]);
            if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP username ditolak: ' . $r['resp']]; }
            $r = alumni_smtp_cmd($fp, base64_encode($cfg['smtp_pass']), [235]);
            if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP password/App Password ditolak: ' . $r['resp']]; }
        }

        $envelopeFrom = filter_var($cfg['smtp_user'], FILTER_VALIDATE_EMAIL) ? $cfg['smtp_user'] : $fromEmail;
        $r = alumni_smtp_cmd($fp, "MAIL FROM:<{$envelopeFrom}>", [250]);
        if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP MAIL FROM gagal: ' . $r['resp']]; }

        $r = alumni_smtp_cmd($fp, "RCPT TO:<{$toEmail}>", [250, 251]);
        if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP RCPT TO gagal: ' . $r['resp']]; }

        $r = alumni_smtp_cmd($fp, 'DATA', [354]);
        if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP DATA gagal: ' . $r['resp']]; }

        $headers = [
            "Date: " . date('r'),
            "From: {$encodedFrom}",
            "To: {$encodedTo}",
            "Subject: {$encodedSubject}",
            "MIME-Version: 1.0",
            "Content-Type: text/html; charset=UTF-8",
            "Content-Transfer-Encoding: base64",
        ];
        $payload = implode("\r\n", $headers) . "\r\n\r\n" . $bodyB64 . "\r\n.";
        $r = alumni_smtp_cmd($fp, $payload, [250]);
        @fwrite($fp, "QUIT\r\n");
        fclose($fp);

        if (!$r['ok']) {
            return ['sent' => false, 'error' => 'SMTP pengiriman gagal: ' . $r['resp']];
        }
        return ['sent' => true, 'driver' => 'smtp'];
    }

    // Fallback: native PHP mail()
    $headers = [
        "MIME-Version: 1.0",
        "Content-Type: text/html; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "From: {$encodedFrom}",
        "Reply-To: {$fromEmail}",
        "X-Mailer: PHP/" . phpversion(),
    ];
    $ok = @mail($toEmail, $encodedSubject, $bodyB64, implode("\r\n", $headers));
    if (!$ok) {
        return [
            'sent' => false,
            'error' => 'Pengiriman email gagal. Mohon aktifkan & isi Pengaturan Email (SMTP) di Admin Modul The Alumni.',
        ];
    }
    return ['sent' => true, 'driver' => 'mail'];
}

function alumni_build_verification_email(string $schoolName, string $nama, string $username, string $code, string $verifyUrl, string $purpose = 'register'): string
{
    $title = $purpose === 'account_change'
        ? 'Konfirmasi Perubahan Akun Alumni'
        : 'Verifikasi Email & Aktivasi Akun Alumni';
    $intro = $purpose === 'account_change'
        ? 'Kami menerima permintaan perubahan <strong>Username / Password / Email</strong> pada akun Portal Alumni Anda.'
        : 'Terima kasih telah mendaftar di <strong>Portal The Alumni</strong>. Untuk mengaktifkan akun Anda, silakan verifikasi alamat email ini menggunakan kode atau tombol di bawah ini.';

    $btnHtml = $verifyUrl !== ''
        ? '<div style="text-align:center;margin:22px 0;"><a href="' . htmlspecialchars($verifyUrl) . '" style="display:inline-block;padding:13px 28px;background:#0D9488;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">✅ Konfirmasi &amp; Verifikasi Email</a></div>'
        : '';

    return '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"></head><body style="margin:0;padding:20px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">'
        . '<div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">'
        . '<div style="background:linear-gradient(135deg,#115E59,#0D9488);padding:22px 24px;color:#ffffff;">'
        . '<div style="font-size:18px;font-weight:800;">🎓 The Alumni — ' . htmlspecialchars($schoolName) . '</div>'
        . '<div style="font-size:13px;opacity:.9;margin-top:4px;">' . $title . '</div>'
        . '</div>'
        . '<div style="padding:24px;">'
        . '<p style="margin:0 0 12px;font-size:14px;">Halo <strong>' . htmlspecialchars($nama) . '</strong>,</p>'
        . '<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">' . $intro . '</p>'
        . '<div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:12px;padding:16px;text-align:center;margin-bottom:18px;">'
        . '<div style="font-size:12px;font-weight:700;color:#0f766e;text-transform:uppercase;letter-spacing:.05em;">Kode Verifikasi Anda</div>'
        . '<div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#115e59;margin:8px 0;">' . htmlspecialchars($code) . '</div>'
        . '<div style="font-size:12px;color:#64748b;">Username Akun: <strong>' . htmlspecialchars($username) . '</strong></div>'
        . '</div>'
        . $btnHtml
        . '<p style="margin:18px 0 0;font-size:12px;color:#64748b;line-height:1.5;">Password Anda adalah password yang Anda buat sendiri saat pendaftaran/perubahan akun. Demi keamanan, jangan bagikan kode verifikasi ini kepada siapa pun.</p>'
        . '</div>'
        . '<div style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b;text-align:center;">'
        . 'Data hanya digunakan untuk keperluan data sekolah dan tidak akan disebarluaskan ke pihak lainnya.'
        . '</div></div></body></html>';
}
