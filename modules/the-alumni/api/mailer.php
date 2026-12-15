<?php
/**
 * The Alumni — Reliable SMTP, HTTP Email API (Brevo/Resend) & WhatsApp OTP Helper
 * - Loop-safe SSL/STARTTLS SMTP client (465 <-> 587 auto-fallback, AUTH LOGIN/PLAIN, Gmail App Password space-stripping)
 * - Optional HTTPS port-443 Email APIs (Brevo / Resend) for hostings that block outbound SMTP ports
 * - RFC-compliant multipart/alternative (text/plain + text/html) with Message-ID
 * - Strict WhatsApp Gateway backup verification + recent delivery log for diagnostics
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

function alumni_get_mail_config(PDO $pdo, bool $rawForForm = false): array
{
    $schoolName = get_setting('nama_sekolah', 'E-Portal Sekolah');
    $mailDriver = strtolower(trim((string)get_setting('alumni_mail_driver', 'smtp')));
    if (!in_array($mailDriver, ['smtp', 'brevo', 'resend'], true)) {
        $mailDriver = 'smtp';
    }
    $smtpUser = trim((string)get_setting('alumni_smtp_user', ''));
    $savedFrom = trim((string)get_setting('alumni_mail_from_email', ''));

    // Auto-resolve effective sender email (prevent stale noreply@ mismatch when smtp_user is set)
    if ($savedFrom !== '' && filter_var($savedFrom, FILTER_VALIDATE_EMAIL) && stripos($savedFrom, 'noreply@') !== 0) {
        $effectiveFrom = $savedFrom;
    } elseif ($smtpUser !== '' && filter_var($smtpUser, FILTER_VALIDATE_EMAIL)) {
        $effectiveFrom = $smtpUser;
    } elseif ($savedFrom !== '' && filter_var($savedFrom, FILTER_VALIDATE_EMAIL)) {
        $effectiveFrom = $savedFrom;
    } else {
        $effectiveFrom = 'noreply@' . alumni_root_domain();
    }

    return [
        'mail_driver'       => $mailDriver, // smtp | brevo | resend
        'smtp_enabled'      => get_setting('alumni_smtp_enabled', '0') === '1',
        'smtp_host'         => trim((string)get_setting('alumni_smtp_host', '')),
        'smtp_port'         => (int)get_setting('alumni_smtp_port', '465') ?: 465,
        'smtp_secure'       => strtolower(trim((string)get_setting('alumni_smtp_secure', 'ssl'))), // ssl | tls | none
        'smtp_user'         => $smtpUser,
        'smtp_pass'         => (string)get_setting('alumni_smtp_pass', ''),
        'api_key'           => (string)get_setting('alumni_mail_api_key', ''),
        'from_email'        => $rawForForm ? ($savedFrom !== '' && stripos($savedFrom, 'noreply@') !== 0 ? $savedFrom : ($smtpUser ?: '')) : $effectiveFrom,
        'from_name'         => trim((string)get_setting('alumni_mail_from_name', '')) ?: ('The Alumni — ' . $schoolName),
        'wa_backup_enabled' => get_setting('alumni_wa_backup_enabled', '1') !== '0',
    ];
}

function alumni_is_mail_configured(array $cfg): bool
{
    if (empty($cfg['smtp_enabled'])) return false;
    if ($cfg['mail_driver'] === 'brevo' || $cfg['mail_driver'] === 'resend') {
        return trim((string)$cfg['api_key']) !== '';
    }
    return trim((string)$cfg['smtp_host']) !== '';
}

function alumni_save_mail_config(PDO $pdo, array $in): void
{
    $driver = strtolower(trim((string)($in['mail_driver'] ?? 'smtp')));
    if (!in_array($driver, ['smtp', 'brevo', 'resend'], true)) $driver = 'smtp';

    $smtpHost = trim((string)($in['smtp_host'] ?? ''));
    $smtpUser = trim((string)($in['smtp_user'] ?? ''));
    $fromEmail = trim((string)($in['from_email'] ?? ''));
    if ($fromEmail === '' && filter_var($smtpUser, FILTER_VALIDATE_EMAIL)) {
        $fromEmail = $smtpUser;
    }

    $map = [
        'alumni_mail_driver'       => $driver,
        'alumni_smtp_enabled'      => !empty($in['smtp_enabled']) ? '1' : '0',
        'alumni_smtp_host'         => $smtpHost,
        'alumni_smtp_port'         => (string)max(1, (int)($in['smtp_port'] ?? 465)),
        'alumni_smtp_secure'       => in_array(strtolower(trim((string)($in['smtp_secure'] ?? 'ssl'))), ['ssl', 'tls', 'none'], true)
            ? strtolower(trim((string)$in['smtp_secure']))
            : 'ssl',
        'alumni_smtp_user'         => $smtpUser,
        'alumni_mail_from_email'   => $fromEmail,
        'alumni_mail_from_name'    => trim((string)($in['from_name'] ?? '')),
        'alumni_wa_backup_enabled' => isset($in['wa_backup_enabled']) ? (!empty($in['wa_backup_enabled']) ? '1' : '0') : '1',
    ];
    if (isset($in['smtp_pass']) && (string)$in['smtp_pass'] !== '' && (string)$in['smtp_pass'] !== '••••••••') {
        $passRaw = (string)$in['smtp_pass'];
        // Automatically strip spaces from 16-char Google App Passwords (e.g. "abcd efgh ijkl mnop")
        if (stripos($smtpHost, 'gmail.com') !== false) {
            $compact = preg_replace('/\s+/', '', $passRaw);
            if (strlen($compact) === 16) {
                $passRaw = $compact;
            }
        }
        $map['alumni_smtp_pass'] = $passRaw;
    }
    if (isset($in['api_key']) && (string)$in['api_key'] !== '' && (string)$in['api_key'] !== '••••••••') {
        $map['alumni_mail_api_key'] = trim((string)$in['api_key']);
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

function alumni_get_mail_logs(): array
{
    $raw = (string)get_setting('alumni_mail_recent_logs', '[]');
    $arr = json_decode($raw, true);
    return is_array($arr) ? $arr : [];
}

function alumni_log_mail_attempt(PDO $pdo, string $to, string $driver, bool $ok, string $detail): void
{
    try {
        $logs = alumni_get_mail_logs();
        array_unshift($logs, [
            'time'   => date('Y-m-d H:i:s'),
            'to'     => $to,
            'driver' => $driver,
            'ok'     => $ok,
            'detail' => substr($detail, 0, 260),
        ]);
        $logs = array_slice($logs, 0, 8);
        $json = json_encode($logs, JSON_UNESCAPED_UNICODE);
        if (function_exists('upsert_setting')) {
            upsert_setting('alumni_mail_recent_logs', $json, 'text', 'The Alumni Recent Mail Logs');
        }
    } catch (Throwable $e) {
        // Never break mail flow on logging error
    }
}

function alumni_smtp_write_all($fp, string $data): bool
{
    $total = strlen($data);
    $written = 0;
    while ($written < $total) {
        $n = @fwrite($fp, substr($data, $written));
        if ($n === false || $n === 0) {
            return false;
        }
        $written += $n;
    }
    return true;
}

function alumni_smtp_read($fp): string
{
    $out = '';
    while (!feof($fp)) {
        $line = @fgets($fp, 4096);
        if ($line === false) break;
        $out .= $line;
        if (preg_match('/^\d{3}(\s|\r|\n|$)/', $line)) break;
    }
    return $out;
}

function alumni_smtp_cmd($fp, string $cmd, array $expectCodes): array
{
    if (!alumni_smtp_write_all($fp, $cmd . "\r\n")) {
        return ['ok' => false, 'code' => 0, 'resp' => 'Gagal menulis ke socket SMTP (koneksi terputus).'];
    }
    $resp = alumni_smtp_read($fp);
    $code = (int)substr(trim($resp), 0, 3);
    if (!in_array($code, $expectCodes, true)) {
        return ['ok' => false, 'code' => $code, 'resp' => trim($resp) ?: 'Tidak ada respons dari server SMTP (timeout).'];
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

function alumni_send_via_http_api(array $cfg, string $toEmail, string $toName, string $fromEmail, string $fromName, string $subject, string $htmlBody, string $plainText): array
{
    $driver = $cfg['mail_driver'];
    $apiKey = trim((string)$cfg['api_key']);
    if ($apiKey === '') {
        return ['sent' => false, 'smtp_configured' => true, 'driver' => $driver, 'error' => 'API Key email belum diisi.'];
    }

    if ($driver === 'brevo') {
        $url = 'https://api.brevo.com/v3/smtp/email';
        $payload = json_encode([
            'sender'      => ['name' => $fromName, 'email' => $fromEmail],
            'to'          => [['email' => $toEmail, 'name' => $toName ?: $toEmail]],
            'subject'     => $subject,
            'htmlContent' => $htmlBody,
            'textContent' => $plainText,
        ]);
        $headers = [
            'accept: application/json',
            'content-type: application/json',
            'api-key: ' . $apiKey,
        ];
    } else {
        // Resend API
        $url = 'https://api.resend.com/emails';
        $payload = json_encode([
            'from'    => "{$fromName} <{$fromEmail}>",
            'to'      => [$toEmail],
            'subject' => $subject,
            'html'    => $htmlBody,
            'text'    => $plainText,
        ]);
        $headers = [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $apiKey,
        ];
    }

    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 8);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $resp = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($resp === false) {
        return ['sent' => false, 'smtp_configured' => true, 'driver' => $driver, 'error' => "Koneksi API {$driver} gagal: {$curlErr}"];
    }
    if ($httpCode >= 200 && $httpCode < 300) {
        return ['sent' => true, 'smtp_configured' => true, 'driver' => $driver];
    }
    $dec = json_decode((string)$resp, true);
    $errMsg = is_array($dec) ? (string)($dec['message'] ?? $dec['error'] ?? $resp) : (string)$resp;
    return ['sent' => false, 'smtp_configured' => true, 'driver' => $driver, 'error' => "API {$driver} ditolak (HTTP {$httpCode}): {$errMsg}"];
}

function alumni_try_smtp_once(string $host, int $port, string $secure, string $smtpUser, string $smtpPass, string $fromEmail, string $fromName, string $toEmail, string $toName, string $subject, string $multipartBody, string $boundary, string $messageId): array
{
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
    $fp = @stream_socket_client($remote, $errno, $errstr, 12, STREAM_CLIENT_CONNECT, $ctx);
    if (!$fp) {
        return ['sent' => false, 'connect_failed' => true, 'error' => "Koneksi SMTP gagal ({$host}:{$port} {$secure}): {$errstr} (#{$errno})"];
    }
    stream_set_timeout($fp, 15);

    $greet = alumni_smtp_read($fp);
    if ((int)substr(trim($greet), 0, 3) !== 220) {
        fclose($fp);
        return ['sent' => false, 'connect_failed' => true, 'error' => 'SMTP greeting gagal: ' . trim($greet)];
    }

    $ehloHost = alumni_root_domain();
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
            return ['sent' => false, 'error' => 'Negosiasi TLS gagal pada port ' . $port . '.'];
        }
        $r = alumni_smtp_cmd($fp, "EHLO {$ehloHost}", [250]);
        if (!$r['ok']) {
            fclose($fp);
            return ['sent' => false, 'error' => 'SMTP EHLO pasca TLS gagal: ' . $r['resp']];
        }
    }

    if ($smtpUser !== '') {
        $passToUse = $smtpPass;
        if (stripos($host, 'gmail.com') !== false) {
            $compact = preg_replace('/\s+/', '', $passToUse);
            if (strlen($compact) === 16) $passToUse = $compact;
        }
        $r = alumni_smtp_cmd($fp, 'AUTH LOGIN', [334]);
        if ($r['ok']) {
            $r = alumni_smtp_cmd($fp, base64_encode($smtpUser), [334]);
            if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP username ditolak: ' . $r['resp']]; }
            $r = alumni_smtp_cmd($fp, base64_encode($passToUse), [235]);
            if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP password/App Password ditolak: ' . $r['resp']]; }
        } else {
            $plainAuth = base64_encode("\0" . $smtpUser . "\0" . $passToUse);
            $r2 = alumni_smtp_cmd($fp, "AUTH PLAIN {$plainAuth}", [235]);
            if (!$r2['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP AUTH gagal: ' . $r2['resp']]; }
        }
    }

    $envelopeFrom = filter_var($smtpUser, FILTER_VALIDATE_EMAIL) ? $smtpUser : $fromEmail;
    $effectiveFrom = (stripos($host, 'gmail.com') !== false && filter_var($smtpUser, FILTER_VALIDATE_EMAIL)) ? $smtpUser : $fromEmail;
    $encodedFrom = alumni_encode_header($fromName) . " <{$effectiveFrom}>";
    $encodedTo = $toName !== '' ? (alumni_encode_header($toName) . " <{$toEmail}>") : $toEmail;
    $encodedSubject = alumni_encode_header($subject);

    $r = alumni_smtp_cmd($fp, "MAIL FROM:<{$envelopeFrom}>", [250]);
    if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP MAIL FROM gagal: ' . $r['resp']]; }

    $r = alumni_smtp_cmd($fp, "RCPT TO:<{$toEmail}>", [250, 251]);
    if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP RCPT TO gagal: ' . $r['resp']]; }

    $r = alumni_smtp_cmd($fp, 'DATA', [354]);
    if (!$r['ok']) { fclose($fp); return ['sent' => false, 'error' => 'SMTP DATA gagal: ' . $r['resp']]; }

    $headers = [
        "Date: " . date('r'),
        "Message-ID: {$messageId}",
        "From: {$encodedFrom}",
        "Reply-To: {$effectiveFrom}",
        "To: {$encodedTo}",
        "Subject: {$encodedSubject}",
        "MIME-Version: 1.0",
        "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
    ];
    $safeBody = preg_replace('/^\./m', '..', $multipartBody);
    $payload = implode("\r\n", $headers) . "\r\n\r\n" . $safeBody . "\r\n.";
    $r = alumni_smtp_cmd($fp, $payload, [250]);
    @alumni_smtp_write_all($fp, "QUIT\r\n");
    fclose($fp);

    if (!$r['ok']) {
        return ['sent' => false, 'error' => 'SMTP pengiriman gagal: ' . $r['resp']];
    }
    return ['sent' => true, 'driver' => "smtp:{$host}:{$port}"];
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
    $plainText = alumni_html_to_plain($htmlBody);

    // 1. HTTP API Drivers (Brevo / Resend — HTTPS port 443, never blocked by hosting firewalls)
    if ($cfg['smtp_enabled'] && ($cfg['mail_driver'] === 'brevo' || $cfg['mail_driver'] === 'resend')) {
        $res = alumni_send_via_http_api($cfg, $toEmail, $toName, $fromEmail, $fromName, $subject, $htmlBody, $plainText);
        alumni_log_mail_attempt($pdo, $toEmail, $cfg['mail_driver'], !empty($res['sent']), !empty($res['sent']) ? 'Terkirim via ' . strtoupper($cfg['mail_driver']) : ($res['error'] ?? 'Gagal'));
        return $res;
    }

    $messageId = '<alumni-' . bin2hex(random_bytes(8)) . '@' . $domainPart . '>';
    $boundary = 'b1_' . bin2hex(random_bytes(10));
    $multipartBody = "--{$boundary}\r\n"
        . "Content-Type: text/plain; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . rtrim(chunk_split(base64_encode($plainText)), "\r\n") . "\r\n\r\n"
        . "--{$boundary}\r\n"
        . "Content-Type: text/html; charset=UTF-8\r\n"
        . "Content-Transfer-Encoding: base64\r\n\r\n"
        . rtrim(chunk_split(base64_encode($htmlBody)), "\r\n") . "\r\n\r\n"
        . "--{$boundary}--";

    // 2. SMTP Driver (with automatic 465 SSL <-> 587 STARTTLS retry if port is blocked by hosting firewall)
    if ($cfg['smtp_enabled'] && $cfg['smtp_host'] !== '') {
        $host = $cfg['smtp_host'];
        $port = $cfg['smtp_port'] ?: 465;
        $secure = $cfg['smtp_secure'];

        $res = alumni_try_smtp_once($host, $port, $secure, $cfg['smtp_user'], $cfg['smtp_pass'], $fromEmail, $fromName, $toEmail, $toName, $subject, $multipartBody, $boundary, $messageId);
        if (empty($res['sent']) && !empty($res['connect_failed'])) {
            // Auto-retry alternate port (465 SSL <-> 587 STARTTLS)
            $altPort = ($port === 465) ? 587 : 465;
            $altSecure = ($altPort === 587) ? 'tls' : 'ssl';
            $resAlt = alumni_try_smtp_once($host, $altPort, $altSecure, $cfg['smtp_user'], $cfg['smtp_pass'], $fromEmail, $fromName, $toEmail, $toName, $subject, $multipartBody, $boundary, $messageId);
            if (!empty($resAlt['sent'])) {
                $res = $resAlt;
            } else {
                $res['error'] .= " | Fallback port {$altPort}: " . ($resAlt['error'] ?? '');
            }
        }
        $res['smtp_configured'] = true;
        alumni_log_mail_attempt($pdo, $toEmail, $res['driver'] ?? 'smtp', !empty($res['sent']), !empty($res['sent']) ? 'Terkirim (250 OK)' : ($res['error'] ?? 'Gagal'));
        return $res;
    }

    // 3. Unconfigured fallback (PHP mail() — flagged smtp_configured=false because shared hosts drop unauthenticated mail)
    $encodedSubject = alumni_encode_header($subject);
    $encodedFrom = alumni_encode_header($fromName) . " <{$fromEmail}>";
    $headers = [
        "MIME-Version: 1.0",
        "Message-ID: {$messageId}",
        "From: {$encodedFrom}",
        "Reply-To: {$fromEmail}",
        "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
        "X-Mailer: PHP/" . phpversion(),
    ];
    $ok = @mail($toEmail, $encodedSubject, $multipartBody, implode("\r\n", $headers), '-f' . $fromEmail);
    alumni_log_mail_attempt($pdo, $toEmail, 'php_mail_unconfigured', false, 'SMTP/API belum diaktifkan di Pengaturan Email Admin The Alumni');
    return [
        'sent' => (bool)$ok,
        'smtp_configured' => false,
        'driver' => 'mail_unverified',
        'error' => 'Pengaturan Email (SMTP / Brevo / Resend) belum diaktifkan di Admin The Alumni.',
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
    // Strict success check matching E-Portal WA Gateway response contract ({ success: true })
    if (!is_array($decoded) || empty($decoded['success'])) {
        return ['sent' => false, 'error' => is_array($decoded) ? (string)($decoded['message'] ?? 'WA Gateway gagal.') : 'Respons WA Gateway tidak valid.'];
    }
    return ['sent' => true, 'phone' => $cleanPhone];
}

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

    // Only allow on-screen fallback code when mail provider is NOT configured AND WA wasn't delivered
    $allowFallback = !alumni_is_mail_configured($cfg) && !$waSent;

    return [
        'smtp_configured'     => alumni_is_mail_configured($cfg),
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

function alumni_generate_temp_password(int $length = 8): string
{
    $upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    $lower = 'abcdefghjkmnpqrstuvwxyz';
    $digits = '23456789';
    $all = $upper . $lower . $digits;
    $chars = [
        $upper[random_int(0, strlen($upper) - 1)],
        $lower[random_int(0, strlen($lower) - 1)],
        $digits[random_int(0, strlen($digits) - 1)],
        $digits[random_int(0, strlen($digits) - 1)],
    ];
    while (count($chars) < max(8, $length)) {
        $chars[] = $all[random_int(0, strlen($all) - 1)];
    }
    for ($i = count($chars) - 1; $i > 0; $i--) {
        $j = random_int(0, $i);
        $tmp = $chars[$i];
        $chars[$i] = $chars[$j];
        $chars[$j] = $tmp;
    }
    return implode('', $chars);
}

function alumni_mask_email(string $email): string
{
    $parts = explode('@', trim($email));
    if (count($parts) !== 2) return $email;
    $name = $parts[0];
    $keep = min(3, max(1, (int)floor(strlen($name) / 2)));
    return substr($name, 0, $keep) . str_repeat('*', max(3, strlen($name) - $keep)) . '@' . $parts[1];
}

function alumni_build_reset_password_email(string $schoolName, string $nama, string $username, string $newPassword, string $loginUrl): string
{
    $btnHtml = $loginUrl !== ''
        ? '<div style="text-align:center;margin:22px 0;"><a href="' . htmlspecialchars($loginUrl) . '" style="display:inline-block;padding:13px 28px;background:#0D9488;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">🔑 Login ke Portal Alumni</a></div>'
        : '';

    return '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"></head><body style="margin:0;padding:20px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">'
        . '<div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">'
        . '<div style="background:linear-gradient(135deg,#115E59,#0D9488);padding:22px 24px;color:#ffffff;">'
        . '<div style="font-size:18px;font-weight:800;">🎓 The Alumni — ' . htmlspecialchars($schoolName) . '</div>'
        . '<div style="font-size:13px;opacity:.9;margin-top:4px;">Reset Password Akun Portal Alumni</div>'
        . '</div>'
        . '<div style="padding:24px;">'
        . '<p style="margin:0 0 12px;font-size:14px;">Halo <strong>' . htmlspecialchars($nama) . '</strong>,</p>'
        . '<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">Password akun Portal Alumni Anda telah berhasil direset. Silakan login menggunakan kredensial baru di bawah ini:</p>'
        . '<div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:12px;padding:16px;text-align:center;margin-bottom:18px;">'
        . '<div style="font-size:12px;color:#64748b;margin-bottom:4px;">Username Login</div>'
        . '<div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:12px;">' . htmlspecialchars($username) . '</div>'
        . '<div style="font-size:12px;font-weight:700;color:#0f766e;text-transform:uppercase;letter-spacing:.05em;">Password Baru Anda</div>'
        . '<div style="font-size:28px;font-weight:800;letter-spacing:4px;color:#115e59;margin:6px 0;font-family:monospace;">' . htmlspecialchars($newPassword) . '</div>'
        . '</div>'
        . $btnHtml
        . '<p style="margin:18px 0 0;font-size:12px;color:#64748b;line-height:1.5;">Setelah berhasil masuk, Anda dapat mengganti password ini kapan saja melalui menu <strong>Akun, Password &amp; Verifikasi Email</strong>. Demi keamanan, jangan bagikan password ini kepada siapa pun.</p>'
        . '</div>'
        . '<div style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b;text-align:center;">'
        . 'Data hanya digunakan untuk keperluan data sekolah dan tidak akan disebarluaskan ke pihak lainnya.'
        . '</div></div></body></html>';
}
