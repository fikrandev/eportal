<?php
/**
 * The Alumni — Zero-Dependency SMTP, PHP Mail & WhatsApp OTP Helper
 * - Supports SMTP SSL (465), STARTTLS (587, TLS 1.2/1.3), AUTH LOGIN & AUTH PLAIN
 * - Sends RFC-compliant multipart/alternative (text/plain + text/html) with Message-ID for Inbox delivery
 * - Optional automatic backup delivery via E-Portal's WhatsApp Gateway (api/wa_gateway_client.php)
 */

if (file_exists(__DIR__ . '/../../../api/wa_gateway_client.php')) {
    require_once __DIR__ . '/../../../api/wa_gateway_client.php';
}

function alumni_root_domain(): string
{
    $host = preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $host = preg_replace('/^(www|portal|app)\./i', '', $host);
    if ($host === '' || $host === 'localhost' || filter_var($host, FILTER_VALIDATE_IP)) {
        return 'school.local';
    }
    return strtolower($host);
}

function alumni_get_mail_config(PDO $pdo): array
{
    $schoolName = get_setting('nama_sekolah', 'E-Portal Sekolah');
    $smtpUser = trim((string)get_setting('alumni_smtp_user', ''));
    $savedFrom = trim((string)get_setting('alumni_mail_from_email', ''));
    // Prefer explicit from_email; else match smtp_user (required by Gmail & many cPanel relays); else noreply@rootdomain
    if ($savedFrom !== '' && filter_var($savedFrom, FILTER_VALIDATE_EMAIL)) {
        $fromEmail = $savedFrom;
    } elseif ($smtpUser !== '' && filter_var($smtpUser, FILTER_VALIDATE_EMAIL)) {
        $fromEmail = $smtpUser;
    } else {
        $fromEmail = 'noreply@' . alumni_root_domain();
    }

    return [
        'smtp_enabled'      => get_setting('alumni_smtp_enabled', '0') === '1',
        'smtp_host'         => trim((string)get_setting('alumni_smtp_host', '')),
        'smtp_port'         => (int)get_setting('alumni_smtp_port', '465') ?: 465,
        'smtp_secure'       => strtolower(trim((string)get_setting('alumni_smtp_secure', 'ssl'))), // ssl | tls | none
        'smtp_user'         => $smtpUser,
        'smtp_pass'         => (string)get_setting('alumni_smtp_pass', ''),
        'from_email'        => $fromEmail,
        'from_name'         => trim((string)get_setting('alumni_mail_from_name', '')) ?: ('The Alumni — ' . $schoolName),
        'wa_backup_enabled' => get_setting('alumni_wa_backup_enabled', '1') !== '0',
    ];
}

function alumni_save_mail_config(PDO $pdo, array $in): void
{
    $map = [
        'alumni_smtp_enabled'      => !empty($in['smtp_enabled']) ? '1' : '0',
        'alumni_smtp_host'         => trim((string)($in['smtp_host'] ?? '')),
        'alumni_smtp_port'         => (string)max(1, (int)($in['smtp_port'] ?? 465)),
        'alumni_smtp_secure'       => in_array(strtolower(trim((string)($in['smtp_secure'] ?? 'ssl'))), ['ssl', 'tls', 'none'], true)
            ? strtolower(trim((string)$in['smtp_secure']))
            : 'ssl',
        'alumni_smtp_user'         => trim((string)($in['smtp_user'] ?? '')),
        'alumni_mail_from_email'   => trim((string)($in['from_email'] ?? '')),
        'alumni_mail_from_name'    => trim((string)($in['from_name'] ?? '')),
        'alumni_wa_backup_enabled' => isset($in['wa_backup_enabled']) ? (!empty($in['wa_backup_enabled']) ? '1' : '0') : '1',
    ];
    if (isset($in['smtp_pass']) && (string)$in['smtp_pass'] !== '' && (string)$in['smtp_pass'] !== '••••••••') {
        $map['alumni_smtp_pass'] = (string)$in['smtp_pass'];
    }

    foreach ($map as $k => $v) {
        if (function_exists('upsert_setting')) {
            upsert_setting($k, $v, 'text', 'The Alumni Mail Config');
        } else {
            $st = $pdo->prepare("
                INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)
                ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
            ");
            $st->execute([$k, $v]);
        }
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
        return ['ok' => false, 'code' => $code, 'resp' => trim($resp)];
    }
    return ['ok' => true, 'code' => $code, 'resp' => trim($resp)];
}

function alumni_encode_header(string $str): string
{
    if (preg_match('/[^\x20-\x7E]/', $str)) {
        return '=?UTF-8?B?' . base64_encode($str) . '?=';
    }
    return $str;
}

function alumni_html_to_plain(string $html): string
{
    $txt = preg_replace('/<br\s*\/?>/i', "\n", $html);
    $txt = preg_replace('/<\/(p|div|h1|h2|h3|li|tr)>/i', "\n", $txt);
    $txt = strip_tags($txt);
    $txt = html_entity_decode($txt, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $txt = preg_replace("/\n{3,}/", "\n\n", $txt);
    return trim($txt);
}

function alumni_send_email(PDO $pdo, string $toEmail, string $toName, string $subject, string $htmlBody): array
{
    $toEmail = trim($toEmail);
    if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
        return ['sent' => false, 'smtp_configured' => false, 'error' => 'Alamat email tujuan tidak valid.'];
    }

    $cfg = alumni_get_mail_config($pdo);
    $fromEmail = filter_var($cfg['from_email'], FILTER_VALIDATE_EMAIL) ? $cfg['from_email'] : ('noreply@' . alumni_root_domain());
    $fromName = $cfg['from_name'] ?: 'The Alumni';
    $domainPart = explode('@', $fromEmail)[1] ?? alumni_root_domain();

    $encodedSubject = alumni_encode_header($subject);
    $encodedFrom = alumni_encode_header($fromName) . " <{$fromEmail}>";
    $encodedTo = $toName !== '' ? (alumni_encode_header($toName) . " <{$toEmail}>") : $toEmail;
    $messageId = '<alumni-' . bin2hex(random_bytes(8)) . '@' . $domainPart . '>';
    $boundary = 'b1_' . bin2hex(random_bytes(10));

    $plainText = alumni_html_to_plain($htmlBody);
    $multipartBody = "--{$boundary}\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . rtrim(chunk_split(base64_encode($plainText)), "\r\n") . "\r\n\r\n"
        . "--{$boundary}\r\n"
        . "Content-Type: text/html; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . rtrim(chunk_split(base64_encode($htmlBody)), "\r\n") . "\r\n\r\n"
        . "--{$boundary}--";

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
            return ['sent' => false, 'smtp_configured' => true, 'error' => "Koneksi SMTP gagal ({$host}:{$port}): {$errstr} (#{$errno})"];
        }
        stream_set_timeout($fp, 15);

        $greet = alumni_smtp_read($fp);
        if ((int)substr(trim($greet), 0, 3) !== 220) {
            fclose($fp);
            return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP greeting gagal: ' . trim($greet)];
        }

        $ehloHost = alumni_root_domain();
        $r = alumni_smtp_cmd($fp, "EHLO {$ehloHost}", [250]);
        if (!$r['ok']) {
            fclose($fp);
            return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP EHLO gagal: ' . $r['resp']];
        }

        if ($secure === 'tls') {
            $r = alumni_smtp_cmd($fp, 'STARTTLS', [220]);
            if (!$r['ok']) {
                fclose($fp);
                return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP STARTTLS gagal: ' . $r['resp']];
            }
            $cryptoMethod = STREAM_CRYPTO_METHOD_TLS_CLIENT;
            if (defined('STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT')) {
                $cryptoMethod = STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT;
                if (defined('STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT')) {
                    $cryptoMethod |= STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT;
                }
            }
            $cryptoOk = @stream_socket_enable_crypto($fp, true, $cryptoMethod);
            if (!$cryptoOk) {
                $cryptoOk = @stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
            }
            if (!$cryptoOk) {
                fclose($fp);
                return ['sent' => false, 'smtp_configured' => true, 'error' => 'Negosiasi TLS SMTP gagal. Coba ganti Enkripsi ke SSL (Port 465).'];
            }
            $r = alumni_smtp_cmd($fp, "EHLO {$ehloHost}", [250]);
            if (!$r['ok']) {
                fclose($fp);
                return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP EHLO pasca TLS gagal: ' . $r['resp']];
            }
        }

        if ($cfg['smtp_user'] !== '') {
            $r = alumni_smtp_cmd($fp, 'AUTH LOGIN', [334]);
            if ($r['ok']) {
                $r = alumni_smtp_cmd($fp, base64_encode($cfg['smtp_user']), [334]);
                if (!$r['ok']) { fclose($fp); return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP username ditolak: ' . $r['resp']]; }
                $r = alumni_smtp_cmd($fp, base64_encode($cfg['smtp_pass']), [235]);
                if (!$r['ok']) { fclose($fp); return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP password/App Password ditolak: ' . $r['resp']]; }
            } else {
                // Fallback to AUTH PLAIN
                $plainAuth = base64_encode("\0" . $cfg['smtp_user'] . "\0" . $cfg['smtp_pass']);
                $r2 = alumni_smtp_cmd($fp, "AUTH PLAIN {$plainAuth}", [235]);
                if (!$r2['ok']) {
                    fclose($fp);
                    return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP AUTH gagal: ' . $r2['resp']];
                }
            }
        }

        // For Gmail / strict relays, MAIL FROM & From header must align with authenticated user
        $envelopeFrom = filter_var($cfg['smtp_user'], FILTER_VALIDATE_EMAIL) ? $cfg['smtp_user'] : $fromEmail;
        if (stripos($host, 'gmail.com') !== false && filter_var($cfg['smtp_user'], FILTER_VALIDATE_EMAIL)) {
            $encodedFrom = alumni_encode_header($fromName) . " <{$cfg['smtp_user']}>";
            $fromEmail = $cfg['smtp_user'];
        }

        $r = alumni_smtp_cmd($fp, "MAIL FROM:<{$envelopeFrom}>", [250]);
        if (!$r['ok']) { fclose($fp); return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP MAIL FROM gagal: ' . $r['resp']]; }

        $r = alumni_smtp_cmd($fp, "RCPT TO:<{$toEmail}>", [250, 251]);
        if (!$r['ok']) { fclose($fp); return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP RCPT TO gagal: ' . $r['resp']]; }

        $r = alumni_smtp_cmd($fp, 'DATA', [354]);
        if (!$r['ok']) { fclose($fp); return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP DATA gagal: ' . $r['resp']]; }

        $headers = [
            "Date: " . date('r'),
            "Message-ID: {$messageId}",
            "From: {$encodedFrom}",
            "Reply-To: {$fromEmail}",
            "To: {$encodedTo}",
            "Subject: {$encodedSubject}",
            "MIME-Version: 1.0",
            "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
        ];
        // Dot-stuff lines beginning with '.' per RFC 5321
        $safeBody = preg_replace('/^\./m', '..', $multipartBody);
        $payload = implode("\r\n", $headers) . "\r\n\r\n" . $safeBody . "\r\n.";
        $r = alumni_smtp_cmd($fp, $payload, [250]);
        @fwrite($fp, "QUIT\r\n");
        fclose($fp);

        if (!$r['ok']) {
            return ['sent' => false, 'smtp_configured' => true, 'error' => 'SMTP pengiriman gagal: ' . $r['resp']];
        }
        return ['sent' => true, 'smtp_configured' => true, 'driver' => 'smtp'];
    }

    // SMTP is NOT configured yet — try native PHP mail() with proper envelope sender (-f),
    // but mark smtp_configured=false because shared-host PHP mail() is frequently dropped by Gmail/Yahoo!
    $headers = [
        "MIME-Version: 1.0",
        "Message-ID: {$messageId}",
        "From: {$encodedFrom}",
        "Reply-To: {$fromEmail}",
        "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
        "X-Mailer: PHP/" . phpversion(),
    ];
    $ok = @mail($toEmail, $encodedSubject, $multipartBody, implode("\r\n", $headers), '-f' . $fromEmail);
    return [
        'sent' => (bool)$ok,
        'smtp_configured' => false,
        'driver' => 'mail_unverified',
        'error' => $ok ? '' : 'SMTP belum dikonfigurasi dan PHP mail() gagal di server.',
    ];
}

function alumni_send_whatsapp_otp(string $noWa, string $schoolName, string $nama, string $username, string $code, string $verifyUrl, string $purpose = 'register'): array
{
    $cleanPhone = preg_replace('/[^0-9]+/', '', trim($noWa));
    if (strlen($cleanPhone) < 9) {
        return ['sent' => false, 'error' => 'Nomor WhatsApp tidak valid.'];
    }
    if (strpos($cleanPhone, '0') === 0) {
        $cleanPhone = '62' . substr($cleanPhone, 1);
    }
    if (!function_exists('wa_gateway_endpoint_url')) {
        return ['sent' => false, 'error' => 'WhatsApp Gateway tidak tersedia.'];
    }
    $rawUrl = trim((string)get_setting('wa_gateway_url', ''));
    if ($rawUrl === '') {
        return ['sent' => false, 'error' => 'WhatsApp Gateway belum dikonfigurasi.'];
    }

    $headerTitle = $purpose === 'account_change'
        ? "Konfirmasi Perubahan Akun Alumni"
        : "Verifikasi Akun The Alumni";
    $msgLines = [
        "*{$headerTitle} — {$schoolName}*",
        "",
        "Halo *{$nama}*,",
        "Berikut kode verifikasi akun Portal Alumni Anda:",
        "",
        "🔑 Kode Verifikasi: *{$code}*",
        "👤 Username: *{$username}*",
    ];
    if ($verifyUrl !== '') {
        $msgLines[] = "";
        $msgLines[] = "Atau klik tautan konfirmasi 1-klik:";
        $msgLines[] = $verifyUrl;
    }
    $msgLines[] = "";
    $msgLines[] = "_Jangan bagikan kode ini kepada siapa pun._";

    $payload = json_encode(['number' => $cleanPhone, 'message' => implode("\n", $msgLines)]);
    $ch = curl_init(wa_gateway_endpoint_url('send'));
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'POST');
    curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, wa_gateway_headers($payload));
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 3);
    curl_setopt($ch, CURLOPT_TIMEOUT, 6);
    $resp = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($resp === false || $httpCode < 200 || $httpCode >= 300) {
        return ['sent' => false, 'error' => $curlErr ?: "HTTP {$httpCode}"];
    }
    $decoded = json_decode((string)$resp, true);
    if (is_array($decoded) && isset($decoded['success']) && !$decoded['success']) {
        return ['sent' => false, 'error' => (string)($decoded['message'] ?? 'WA Gateway gagal.')];
    }
    return ['sent' => true, 'phone' => $cleanPhone];
}

/**
 * Unified verification dispatcher:
 * 1) Sends Email via configured SMTP (or native mail fallback)
 * 2) Sends WhatsApp backup via E-Portal WA Gateway if enabled & phone available
 * 3) If SMTP is NOT configured AND WhatsApp did not succeed, returns allow_fallback_code=true so alumni are never dead-ended
 */
function alumni_send_verification_bundle(PDO $pdo, string $email, string $noWa, string $schoolName, string $nama, string $username, string $code, string $verifyUrl, string $purpose = 'register'): array
{
    $cfg = alumni_get_mail_config($pdo);
    $subject = ($purpose === 'account_change' ? 'Konfirmasi Perubahan Akun Alumni' : 'Verifikasi Email Alumni') . " — {$schoolName}";
    $html = alumni_build_verification_email($schoolName, $nama, $username, $code, $verifyUrl, $purpose);

    $mailRes = alumni_send_email($pdo, $email, $nama, $subject, $html);
    $smtpOk = !empty($mailRes['sent']) && !empty($mailRes['smtp_configured']);

    $waSent = false;
    if ($noWa !== '' && ($cfg['wa_backup_enabled'] || !$smtpOk)) {
        $waRes = alumni_send_whatsapp_otp($noWa, $schoolName, $nama, $username, $code, $verifyUrl, $purpose);
        $waSent = !empty($waRes['sent']);
    }

    $channels = [];
    if ($smtpOk) $channels[] = 'email';
    if ($waSent) $channels[] = 'whatsapp';

    // Only allow on-screen fallback code when SMTP is NOT configured yet AND WA wasn't delivered
    $allowFallback = (!$cfg['smtp_enabled'] || $cfg['smtp_host'] === '') && !$waSent;

    return [
        'smtp_configured'     => !empty($mailRes['smtp_configured']),
        'email_sent'          => $smtpOk,
        'mail_driver'         => $mailRes['driver'] ?? '',
        'mail_error'          => (string)($mailRes['error'] ?? ''),
        'wa_sent'             => $waSent,
        'channels'            => $channels,
        'any_delivered'       => $smtpOk || $waSent,
        'allow_fallback_code' => $allowFallback,
    ];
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
