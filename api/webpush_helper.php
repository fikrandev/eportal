<?php
/**
 * Self-Hosted Web Push Notification Engine (RFC 8292 VAPID ES256 + RFC 8291 aes128gcm)
 * Zero external SaaS or Composer dependencies — uses native PHP OpenSSL & cURL.
 * Notifications preserve device default audio (silent=false) and wake background Service Workers.
 */
require_once __DIR__ . '/config.php';

function webpush_b64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function webpush_b64url_decode(string $data): string {
    $pad = strlen($data) % 4;
    if ($pad) {
        $data .= str_repeat('=', 4 - $pad);
    }
    return base64_decode(strtr($data, '-_', '+/')) ?: '';
}

/**
 * Ensure push tables exist even if helper is invoked directly before index migration runs.
 */
function webpush_ensure_tables(): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;

    $pdo = db();
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `push_subscriptions` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `portal` ENUM('eportal','guru','siswa') NOT NULL DEFAULT 'eportal',
            `user_id` INT UNSIGNED NULL DEFAULT NULL,
            `student_id` INT UNSIGNED NULL DEFAULT NULL,
            `subscriber_key` VARCHAR(100) NULL DEFAULT NULL,
            `user_role` VARCHAR(50) NULL DEFAULT NULL,
            `endpoint` TEXT NOT NULL,
            `endpoint_hash` CHAR(64) NOT NULL,
            `p256dh` VARCHAR(255) NOT NULL,
            `auth_token` VARCHAR(255) NOT NULL,
            `content_encoding` VARCHAR(30) NOT NULL DEFAULT 'aes128gcm',
            `user_agent` VARCHAR(255) NULL DEFAULT NULL,
            `last_seen_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uk_endpoint_hash` (`endpoint_hash`),
            KEY `idx_portal_user` (`portal`, `user_id`),
            KEY `idx_portal_student` (`portal`, `student_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    $pdo->exec("
        CREATE TABLE IF NOT EXISTS `push_dispatch_logs` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
            `tanggal` DATE NOT NULL,
            `reminder_key` VARCHAR(60) NOT NULL,
            `portal` VARCHAR(20) NOT NULL,
            `sent_count` INT NOT NULL DEFAULT 0,
            `failed_count` INT NOT NULL DEFAULT 0,
            `details` TEXT NULL,
            `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (`id`),
            UNIQUE KEY `uk_tgl_key_portal` (`tanggal`, `reminder_key`, `portal`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
}

/**
 * Resolve OpenSSL config args cleanly on both Linux and Windows XAMPP.
 */
function webpush_openssl_ec_config(): array {
    $base = [
        'curve_name' => 'prime256v1',
        'private_key_type' => OPENSSL_KEYTYPE_EC
    ];

    $test = @openssl_pkey_new($base);
    if ($test !== false) {
        return $base;
    }

    $candidates = array_filter([
        getenv('OPENSSL_CONF') ?: '',
        dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf',
        dirname(PHP_BINARY) . '/extras/openssl/openssl.cnf',
        dirname(PHP_BINARY, 2) . '/apache/conf/openssl.cnf',
        dirname(PHP_BINARY, 2) . '/php/extras/ssl/openssl.cnf',
        'C:/xampp/php/extras/ssl/openssl.cnf',
        'C:/xampp/apache/conf/openssl.cnf',
        'E:/xampp/php/extras/ssl/openssl.cnf',
        'E:/xampp/apache/conf/openssl.cnf',
    ]);
    foreach ($candidates as $path) {
        if ($path !== '' && is_file($path)) {
            $base['config'] = $path;
            return $base;
        }
    }

    // Minimal temporary openssl.cnf fallback if environment has no readable cnf
    $tmpCnf = rtrim(sys_get_temp_dir(), '/\\') . DIRECTORY_SEPARATOR . 'eportal_openssl.cnf';
    if (!is_file($tmpCnf)) {
        @file_put_contents($tmpCnf, "[req]\ndistinguished_name=dn\n[dn]\n");
    }
    if (is_file($tmpCnf)) {
        $base['config'] = $tmpCnf;
    }
    return $base;
}

/**
 * Generate or fetch persistent VAPID EC P-256 keys from DB settings.
 * Returns ['publicKey' => base64url, 'privatePem' => string, 'subject' => string]
 */
function webpush_get_vapid_keys(): array {
    $pub = trim((string)get_setting('vapid_public_key', ''));
    $privPem = trim((string)get_setting('vapid_private_key_pem', ''));

    if ($pub !== '' && $privPem !== '' && strlen(webpush_b64url_decode($pub)) === 65) {
        $pkey = @openssl_pkey_get_private($privPem);
        if ($pkey !== false) {
            webpush_capture_public_context();
            return [
                'publicKey' => $pub,
                'privatePem' => $privPem,
                'subject' => webpush_get_vapid_subject()
            ];
        }
    }

    $ecConfig = webpush_openssl_ec_config();
    $pkey = openssl_pkey_new($ecConfig);
    if ($pkey === false) {
        throw new RuntimeException('Gagal membuat kunci VAPID OpenSSL prime256v1: ' . openssl_error_string());
    }

    $details = openssl_pkey_get_details($pkey);
    if (!$details || empty($details['ec']['x']) || empty($details['ec']['y'])) {
        throw new RuntimeException('Gagal membaca detail kurva EC P-256 VAPID.');
    }

    $x = str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT);
    $y = str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);
    $uncompressed = "\x04" . $x . $y;
    $pub = webpush_b64url_encode($uncompressed);

    $privOut = '';
    if (!openssl_pkey_export($pkey, $privOut, null, $ecConfig)) {
        throw new RuntimeException('Gagal mengekspor private key VAPID.');
    }

    upsert_setting('vapid_public_key', $pub, 'text', 'VAPID Public Key Web Push');
    upsert_setting('vapid_private_key_pem', $privOut, 'text', 'VAPID Private Key PEM Web Push');

    webpush_capture_public_context();

    return [
        'publicKey' => $pub,
        'privatePem' => $privOut,
        'subject' => webpush_get_vapid_subject()
    ];
}

/**
 * Capture and persist real public host/origin & base path from non-CLI web requests
 * so CLI cron jobs sign APNs/FCM VAPID JWTs with the live HTTPS domain instead of eportal.local.
 */
function webpush_is_public_host(string $host): bool {
    $host = strtolower(trim((string)preg_replace('/:\d+$/', '', $host)));
    if ($host === '' || $host === 'localhost' || substr($host, -6) === '.local') {
        return false;
    }
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        return false;
    }
    return strpos($host, '.') !== false;
}

function webpush_capture_public_context(): void {
    if (PHP_SAPI === 'cli') {
        return;
    }
    try {
        $rawHost = trim((string)($_SERVER['HTTP_HOST'] ?? ($_SERVER['SERVER_NAME'] ?? '')));
        $cleanHost = strtolower((string)preg_replace('/:\d+$/', '', $rawHost));
        if (!webpush_is_public_host($cleanHost)) {
            return;
        }
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https')
            || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443);
        $scheme = $isHttps ? 'https' : 'http';
        $origin = $scheme . '://' . $rawHost;
        $basePath = defined('BASE_URL') ? BASE_URL : '/';
        if (!preg_match('/^https?:\/\//i', $basePath)) {
            $basePath = '/' . ltrim($basePath, '/');
        } else {
            $parsed = parse_url($basePath);
            $basePath = $parsed['path'] ?? '/';
        }

        if (get_setting('webpush_vapid_host', '') !== $cleanHost) {
            upsert_setting('webpush_vapid_host', $cleanHost, 'text', 'Host domain publik untuk VAPID subject');
        }
        if (get_setting('webpush_public_origin', '') !== $origin) {
            upsert_setting('webpush_public_origin', $origin, 'text', 'Origin HTTPS publik untuk Web Push');
        }
        if (get_setting('webpush_public_base_path', '') !== $basePath) {
            upsert_setting('webpush_public_base_path', $basePath, 'text', 'Base path URL aplikasi untuk Web Push');
        }
    } catch (Exception $e) {}
}

function webpush_get_public_origin(): string {
    if (PHP_SAPI !== 'cli' && !empty($_SERVER['HTTP_HOST'])) {
        $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https')
            || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443);
        return ($isHttps ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST'];
    }
    if (defined('BASE_URL_OVERRIDE') && preg_match('/^(https?:\/\/[^\/]+)/i', BASE_URL_OVERRIDE, $m)) {
        return rtrim($m[1], '/');
    }
    try {
        $saved = trim((string)get_setting('webpush_public_origin', ''));
        if (preg_match('/^https?:\/\/[^\/]+$/i', $saved)) {
            return $saved;
        }
    } catch (Exception $e) {}
    return '';
}

function webpush_get_public_base_url(): string {
    if (defined('BASE_URL') && preg_match('/^https?:\/\//i', BASE_URL)) {
        return rtrim(BASE_URL, '/') . '/';
    }
    $origin = webpush_get_public_origin();
    if (PHP_SAPI === 'cli') {
        $savedBase = '';
        try {
            $savedBase = trim((string)get_setting('webpush_public_base_path', ''));
        } catch (Exception $e) {}
        if ($savedBase === '') {
            $savedBase = defined('BASE_URL') ? BASE_URL : '/';
        }
        $savedBase = '/' . ltrim($savedBase, '/');
        return $origin !== '' ? ($origin . rtrim($savedBase, '/') . '/') : $savedBase;
    }
    $base = defined('BASE_URL') ? ('/' . ltrim(BASE_URL, '/')) : '/';
    return $origin !== '' ? ($origin . rtrim($base, '/') . '/') : $base;
}

function webpush_log_error(string $message): void {
    try {
        $logDir = dirname(__DIR__) . '/logs';
        if (!is_dir($logDir)) {
            @mkdir($logDir, 0755, true);
        }
        $logFile = $logDir . '/webpush_errors.log';
        if (is_file($logFile) && @filesize($logFile) > 256 * 1024) {
            @file_put_contents($logFile, '');
        }
        @file_put_contents($logFile, '[' . date('Y-m-d H:i:s') . '] ' . $message . "\n", FILE_APPEND);
    } catch (Exception $e) {}
}

function webpush_get_vapid_subject(): string {
    if (PHP_SAPI !== 'cli') {
        $host = trim((string)($_SERVER['HTTP_HOST'] ?? ''));
        $host = preg_replace('/:\d+$/', '', $host);
        if (webpush_is_public_host($host)) {
            return 'mailto:admin@' . strtolower($host);
        }
    }
    if (defined('BASE_URL_OVERRIDE') && BASE_URL_OVERRIDE !== '') {
        $ovHost = (string)parse_url(BASE_URL_OVERRIDE, PHP_URL_HOST);
        if (webpush_is_public_host($ovHost)) {
            return 'mailto:admin@' . strtolower($ovHost);
        }
    }
    try {
        $savedHost = trim((string)get_setting('webpush_vapid_host', ''));
        if (webpush_is_public_host($savedHost)) {
            return 'mailto:admin@' . strtolower($savedHost);
        }
    } catch (Exception $e) {}
    return 'mailto:admin@eportal.local';
}

/**
 * Convert DER ASN.1 ECDSA signature into raw 64-byte IEEE P1363 (R || S).
 */
function webpush_der_sig_to_raw(string $der): string {
    $offset = 0;
    if (strlen($der) < 8 || ord($der[$offset++]) !== 0x30) {
        throw new RuntimeException('Format tanda tangan DER tidak valid.');
    }
    $seqLen = ord($der[$offset++]);
    if ($seqLen & 0x80) {
        $lenBytes = $seqLen & 0x7F;
        $offset += $lenBytes;
    }

    $readInt = static function () use ($der, &$offset): string {
        if (ord($der[$offset++]) !== 0x02) {
            throw new RuntimeException('Komponen INTEGER DER tidak ditemukan.');
        }
        $len = ord($der[$offset++]);
        $val = substr($der, $offset, $len);
        $offset += $len;
        if (strlen($val) > 32 && ord($val[0]) === 0x00) {
            $val = substr($val, -32);
        }
        return str_pad($val, 32, "\x00", STR_PAD_LEFT);
    };

    return $readInt() . $readInt();
}

/**
 * Wrap a 65-byte uncompressed P-256 public key into PEM SubjectPublicKeyInfo (SPKI).
 */
function webpush_raw_pub_to_pem(string $raw65): string {
    if (strlen($raw65) !== 65 || ord($raw65[0]) !== 0x04) {
        throw new InvalidArgumentException('Kunci publik p256dh harus 65 byte uncompressed (0x04 || X || Y).');
    }
    // ASN.1 SPKI prefix for id-ecPublicKey (1.2.840.10045.2.1) + prime256v1 (1.2.840.10045.3.1.7)
    $spkiPrefix = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
    $der = $spkiPrefix . $raw65;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/**
 * Create RFC 8292 VAPID Authorization header value for a push endpoint.
 */
function webpush_build_vapid_header(string $endpoint, array $vapidKeys): string {
    $parts = parse_url($endpoint);
    if (!$parts || empty($parts['scheme']) || empty($parts['host'])) {
        throw new InvalidArgumentException('Endpoint push tidak valid.');
    }
    $aud = $parts['scheme'] . '://' . $parts['host'] . (!empty($parts['port']) ? ':' . $parts['port'] : '');

    $headerB64 = webpush_b64url_encode(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $claimsB64 = webpush_b64url_encode(json_encode([
        'aud' => $aud,
        'exp' => time() + 43200,
        'sub' => $vapidKeys['subject']
    ], JSON_UNESCAPED_SLASHES));

    $signingInput = $headerB64 . '.' . $claimsB64;
    $privKey = openssl_pkey_get_private($vapidKeys['privatePem']);
    if ($privKey === false) {
        throw new RuntimeException('Kunci privat VAPID tidak dapat dimuat.');
    }

    $derSig = '';
    if (!openssl_sign($signingInput, $derSig, $privKey, OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Gagal menandatangani token VAPID JWT.');
    }

    $rawSig = webpush_der_sig_to_raw($derSig);
    $jwt = $signingInput . '.' . webpush_b64url_encode($rawSig);

    return 'vapid t=' . $jwt . ', k=' . $vapidKeys['publicKey'];
}

/**
 * Encrypt a Web Push payload using RFC 8291 + RFC 8188 (aes128gcm).
 */
function webpush_encrypt_aes128gcm(string $payload, string $userPubB64, string $userAuthB64): string {
    $uaPublic = webpush_b64url_decode($userPubB64);
    $authSecret = webpush_b64url_decode($userAuthB64);

    if (strlen($uaPublic) !== 65 || ord($uaPublic[0]) !== 0x04) {
        throw new InvalidArgumentException('Kunci p256dh subscriber tidak valid.');
    }
    if (strlen($authSecret) !== 16) {
        throw new InvalidArgumentException('Kunci auth subscriber harus 16 byte.');
    }

    $uaPem = webpush_raw_pub_to_pem($uaPublic);
    $uaKey = openssl_pkey_get_public($uaPem);
    if ($uaKey === false) {
        throw new RuntimeException('Gagal membaca public key subscriber.');
    }

    $asKey = openssl_pkey_new(webpush_openssl_ec_config());
    if ($asKey === false) {
        throw new RuntimeException('Gagal membuat kunci sementara ECDH.');
    }
    $asDetails = openssl_pkey_get_details($asKey);
    $asPublic = "\x04"
        . str_pad($asDetails['ec']['x'], 32, "\x00", STR_PAD_LEFT)
        . str_pad($asDetails['ec']['y'], 32, "\x00", STR_PAD_LEFT);

    $sharedSecret = openssl_pkey_derive($uaKey, $asKey, 256);
    if ($sharedSecret === false || $sharedSecret === '') {
        throw new RuntimeException('Gagal menurunkan shared secret ECDH.');
    }
    $sharedSecret = str_pad($sharedSecret, 32, "\x00", STR_PAD_LEFT);

    $salt = random_bytes(16);

    // RFC 8291 Section 3.3: IKM = HKDF(salt=auth_secret, ikm=ecdh_secret, info="WebPush: info\0" || ua_pub || as_pub, 32)
    $prkKey = hash_hmac('sha256', $sharedSecret, $authSecret, true);
    $keyInfo = "WebPush: info\x00" . $uaPublic . $asPublic . "\x01";
    $ikm = hash_hmac('sha256', $keyInfo, $prkKey, true);

    // RFC 8188 Section 2.2/2.3: PRK = HMAC(salt, ikm)
    $prk = hash_hmac('sha256', $ikm, $salt, true);
    $cek = substr(hash_hmac('sha256', "Content-Encoding: aes128gcm\x00\x01", $prk, true), 0, 16);
    $nonce = substr(hash_hmac('sha256', "Content-Encoding: nonce\x00\x01", $prk, true), 0, 12);

    $paddedPlaintext = $payload . "\x02"; // Final record delimiter
    $tag = '';
    $ciphertext = openssl_encrypt($paddedPlaintext, 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($ciphertext === false || strlen($tag) !== 16) {
        throw new RuntimeException('Gagal mengenkripsi payload Web Push aes128gcm.');
    }

    // RFC 8188 content-coding header: salt (16) || rs (4, uint32BE = 4096) || idlen (1 = 65) || keyid (65)
    $header = $salt . pack('N', 4096) . chr(strlen($asPublic)) . $asPublic;
    return $header . $ciphertext . $tag;
}

/**
 * Save or update a browser PushSubscription in push_subscriptions.
 */
function webpush_save_subscription(array $data): array {
    webpush_ensure_tables();
    webpush_capture_public_context();
    $portal = in_array($data['portal'] ?? '', ['eportal', 'guru', 'siswa'], true) ? $data['portal'] : 'eportal';
    $endpoint = trim((string)($data['endpoint'] ?? ''));
    $oldEndpoint = trim((string)($data['old_endpoint'] ?? ''));
    $p256dh = trim((string)($data['p256dh'] ?? ''));
    $authToken = trim((string)($data['auth_token'] ?? ''));
    $encoding = trim((string)($data['content_encoding'] ?? 'aes128gcm'));
    if ($encoding !== 'aes128gcm') $encoding = 'aes128gcm';

    if ($endpoint === '' || $p256dh === '' || $authToken === '') {
        throw new InvalidArgumentException('Data langganan push tidak lengkap.');
    }
    $parts = parse_url($endpoint);
    if (!$parts || ($parts['scheme'] ?? '') !== 'https') {
        throw new InvalidArgumentException('Endpoint Web Push harus menggunakan HTTPS.');
    }

    $hash = hash('sha256', $endpoint);
    $userId = !empty($data['user_id']) ? (int)$data['user_id'] : null;
    $studentId = !empty($data['student_id']) ? (int)$data['student_id'] : null;
    $userRole = substr(trim((string)($data['user_role'] ?? '')), 0, 50) ?: null;
    $subKey = substr(trim((string)($data['subscriber_key'] ?? '')), 0, 100) ?: null;
    $ua = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 250) ?: null;

    // Inherit actor identity when browser rotates subscription in SW pushsubscriptionchange without a Bearer token
    if ($oldEndpoint !== '' && $oldEndpoint !== $endpoint) {
        $oldHash = hash('sha256', $oldEndpoint);
        $stmtOld = db()->prepare("SELECT portal, user_id, student_id, subscriber_key, user_role FROM push_subscriptions WHERE endpoint_hash = ? LIMIT 1");
        $stmtOld->execute([$oldHash]);
        $oldRow = $stmtOld->fetch(PDO::FETCH_ASSOC);
        if ($oldRow) {
            if ($userId === null && !empty($oldRow['user_id'])) $userId = (int)$oldRow['user_id'];
            if ($studentId === null && !empty($oldRow['student_id'])) $studentId = (int)$oldRow['student_id'];
            if (($subKey === null || strpos($subKey, 'g_') === 0) && !empty($oldRow['subscriber_key'])) {
                $subKey = $oldRow['subscriber_key'];
            }
            if (($userRole === null || $userRole === 'guest') && !empty($oldRow['user_role'])) {
                $userRole = $oldRow['user_role'];
            }
            if (empty($data['portal']) && !empty($oldRow['portal'])) {
                $portal = $oldRow['portal'];
            }
        }
    }

    $stmt = db()->prepare("
        INSERT INTO push_subscriptions
            (portal, user_id, student_id, subscriber_key, user_role, endpoint, endpoint_hash, p256dh, auth_token, content_encoding, user_agent, last_seen_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE
            portal = VALUES(portal),
            user_id = COALESCE(VALUES(user_id), user_id),
            student_id = COALESCE(VALUES(student_id), student_id),
            subscriber_key = COALESCE(VALUES(subscriber_key), subscriber_key),
            user_role = COALESCE(VALUES(user_role), user_role),
            p256dh = VALUES(p256dh),
            auth_token = VALUES(auth_token),
            content_encoding = VALUES(content_encoding),
            user_agent = VALUES(user_agent),
            last_seen_at = NOW()
    ");
    $stmt->execute([
        $portal, $userId, $studentId, $subKey, $userRole,
        $endpoint, $hash, $p256dh, $authToken, $encoding, $ua
    ]);

    if ($oldEndpoint !== '' && $oldEndpoint !== $endpoint) {
        db()->prepare("DELETE FROM push_subscriptions WHERE endpoint_hash = ?")->execute([hash('sha256', $oldEndpoint)]);
    }

    return ['endpoint_hash' => $hash, 'portal' => $portal];
}

/**
 * Send one push notification payload to a list of subscription rows in parallel cURL batches.
 * Prunes dead endpoints (HTTP 404 / 410).
 */
function webpush_send_batch(array $subscriptions, array $payloadData, int $ttl = 3600): array {
    if (empty($subscriptions)) {
        return ['sent' => 0, 'failed' => 0, 'pruned' => 0, 'errors' => []];
    }

    webpush_ensure_tables();
    $vapid = webpush_get_vapid_keys();
    $payloadJson = json_encode($payloadData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    $sent = 0;
    $failed = 0;
    $pruned = 0;
    $errors = [];
    $deadIds = [];

    $chunks = array_chunk($subscriptions, 20);
    foreach ($chunks as $chunk) {
        $mh = curl_multi_init();
        $handles = [];

        foreach ($chunk as $sub) {
            try {
                $authHeader = webpush_build_vapid_header($sub['endpoint'], $vapid);
                $encryptedBody = webpush_encrypt_aes128gcm($payloadJson, $sub['p256dh'], $sub['auth_token']);

                $ch = curl_init($sub['endpoint']);
                $curlOpts = [
                    CURLOPT_POST => true,
                    CURLOPT_POSTFIELDS => $encryptedBody,
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_HEADER => false,
                    CURLOPT_CONNECTTIMEOUT => 6,
                    CURLOPT_TIMEOUT => 12,
                    CURLOPT_HTTPHEADER => [
                        'Content-Type: application/octet-stream',
                        'Content-Encoding: aes128gcm',
                        'Content-Length: ' . strlen($encryptedBody),
                        'TTL: ' . max(60, $ttl),
                        'Urgency: high',
                        'Authorization: ' . $authHeader,
                        'Expect:'
                    ]
                ];
                if (defined('CURL_HTTP_VERSION_2TLS')) {
                    $curlOpts[CURLOPT_HTTP_VERSION] = CURL_HTTP_VERSION_2TLS;
                } elseif (defined('CURL_HTTP_VERSION_2_0')) {
                    $curlOpts[CURLOPT_HTTP_VERSION] = CURL_HTTP_VERSION_2_0;
                }
                curl_setopt_array($ch, $curlOpts);
                curl_multi_add_handle($mh, $ch);
                $handles[(int)$ch] = ['ch' => $ch, 'sub' => $sub];
            } catch (Exception $ex) {
                $failed++;
                if (count($errors) < 10) {
                    $errors[] = $ex->getMessage();
                }
            }
        }

        $running = null;
        do {
            $status = curl_multi_exec($mh, $running);
            if ($running > 0) {
                curl_multi_select($mh, 0.5);
            }
        } while ($running > 0 && $status === CURLM_OK);

        foreach ($handles as $item) {
            $ch = $item['ch'];
            $sub = $item['sub'];
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $curlErr = curl_error($ch);
            $body = curl_multi_getcontent($ch);

            if ($httpCode >= 200 && $httpCode < 300) {
                $sent++;
            } elseif (
                $httpCode === 404
                || $httpCode === 410
                || ($httpCode === 400 && preg_match('/BadDeviceToken|Unregistered|DeviceTokenNotForTopic/i', (string)$body))
            ) {
                $failed++;
                $pruned++;
                if (!empty($sub['id'])) {
                    $deadIds[] = (int)$sub['id'];
                }
            } else {
                $failed++;
                $host = parse_url((string)($sub['endpoint'] ?? ''), PHP_URL_HOST) ?: 'unknown';
                $errMsg = "HTTP {$httpCode} ({$host})" . ($curlErr ? " ({$curlErr})" : ($body ? ': ' . substr(trim((string)$body), 0, 140) : ''));
                webpush_log_error('Send failed portal=' . ($sub['portal'] ?? '') . ' sub_id=' . ($sub['id'] ?? 0) . ' ' . $errMsg);
                if (count($errors) < 10) {
                    $errors[] = $errMsg;
                }
            }
            curl_multi_remove_handle($mh, $ch);
            curl_close($ch);
        }

        curl_multi_close($mh);
    }

    if (!empty($deadIds)) {
        $in = implode(',', array_map('intval', $deadIds));
        db()->exec("DELETE FROM push_subscriptions WHERE id IN ($in)");
    }

    return ['sent' => $sent, 'failed' => $failed, 'pruned' => $pruned, 'errors' => $errors];
}

/**
 * Resolve first existing relative asset path on disk from candidates.
 */
function webpush_resolve_existing_rel_path(array $candidates, string $fallback = 'assets/icons/icon-192.png'): string {
    $rootDir = dirname(__DIR__);
    foreach ($candidates as $cand) {
        $rel = ltrim(str_replace('\\', '/', trim((string)$cand)), '/');
        if ($rel !== '' && is_file($rootDir . '/' . $rel)) {
            return $rel;
        }
    }
    return $fallback;
}

/**
 * Generate a 96x96 transparent monochrome white PNG notification badge from a school/portal logo.
 * Android Chrome requires a transparent alpha-masked badge for the top status bar notification icon.
 */
function webpush_get_or_create_badge_icon(string $sourceRelPath): string {
    $rootDir = dirname(__DIR__);
    $cleanRel = ltrim(str_replace('\\', '/', $sourceRelPath), '/');
    $absSrc = $rootDir . '/' . $cleanRel;

    if ($cleanRel === '' || !is_file($absSrc) || !extension_loaded('gd')) {
        return BASE_URL . ($cleanRel !== '' ? $cleanRel : 'assets/icons/icon-192.png');
    }

    $hash = substr(md5($cleanRel . '|' . @filemtime($absSrc) . '|' . @filesize($absSrc)), 0, 12);
    $badgeDirRel = 'uploads/icons';
    $badgeDirAbs = $rootDir . '/' . $badgeDirRel;
    if (!is_dir($badgeDirAbs)) {
        @mkdir($badgeDirAbs, 0755, true);
    }

    $badgeRel = $badgeDirRel . '/notif_badge_' . $hash . '.png';
    $badgeAbs = $rootDir . '/' . $badgeRel;
    if (is_file($badgeAbs) && filesize($badgeAbs) > 0) {
        return BASE_URL . $badgeRel;
    }

    $info = @getimagesize($absSrc);
    if (!$info || empty($info['mime'])) {
        return BASE_URL . $cleanRel;
    }

    $srcImg = null;
    switch ($info['mime']) {
        case 'image/png':
            $srcImg = @imagecreatefrompng($absSrc);
            break;
        case 'image/jpeg':
            $srcImg = @imagecreatefromjpeg($absSrc);
            break;
        case 'image/webp':
            if (function_exists('imagecreatefromwebp')) {
                $srcImg = @imagecreatefromwebp($absSrc);
            }
            break;
        case 'image/gif':
            $srcImg = @imagecreatefromgif($absSrc);
            break;
    }

    if (!$srcImg) {
        return BASE_URL . $cleanRel;
    }

    $srcW = imagesx($srcImg);
    $srcH = imagesy($srcImg);
    if ($srcW <= 0 || $srcH <= 0) {
        imagedestroy($srcImg);
        return BASE_URL . $cleanRel;
    }

    // Detect if source already has meaningful transparency
    $hasAlpha = false;
    $stepX = max(1, (int)floor($srcW / 24));
    $stepY = max(1, (int)floor($srcH / 24));
    for ($y = 0; $y < $srcH && !$hasAlpha; $y += $stepY) {
        for ($x = 0; $x < $srcW; $x += $stepX) {
            $rgba = imagecolorat($srcImg, $x, $y);
            $alpha = ($rgba >> 24) & 0x7F;
            if ($alpha > 20) {
                $hasAlpha = true;
                break;
            }
        }
    }

    $size = 96;
    $pad = 4;
    $maxDim = $size - ($pad * 2);
    $scale = min($maxDim / $srcW, $maxDim / $srcH);
    $dstW = max(1, (int)round($srcW * $scale));
    $dstH = max(1, (int)round($srcH * $scale));
    $dstX = (int)floor(($size - $dstW) / 2);
    $dstY = (int)floor(($size - $dstH) / 2);

    $tmp = imagecreatetruecolor($size, $size);
    imagealphablending($tmp, false);
    imagesavealpha($tmp, true);
    $transparent = imagecolorallocatealpha($tmp, 0, 0, 0, 127);
    imagefill($tmp, 0, 0, $transparent);
    imagecopyresampled($tmp, $srcImg, $dstX, $dstY, 0, 0, $dstW, $dstH, $srcW, $srcH);
    imagedestroy($srcImg);

    $out = imagecreatetruecolor($size, $size);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    $outTrans = imagecolorallocatealpha($out, 255, 255, 255, 127);
    imagefill($out, 0, 0, $outTrans);

    for ($y = 0; $y < $size; $y++) {
        for ($x = 0; $x < $size; $x++) {
            $c = imagecolorat($tmp, $x, $y);
            $a = ($c >> 24) & 0x7F;
            if ($hasAlpha) {
                if ($a >= 118) {
                    continue;
                }
                $col = imagecolorallocatealpha($out, 255, 255, 255, $a);
                imagesetpixel($out, $x, $y, $col);
            } else {
                $r = ($c >> 16) & 0xFF;
                $g = ($c >> 8) & 0xFF;
                $b = $c & 0xFF;
                if ($a >= 118 || ($r > 232 && $g > 232 && $b > 232)) {
                    continue;
                }
                // Feather near-white edge slightly for smooth monochrome silhouette
                $lum = ($r + $g + $b) / 3;
                $newAlpha = ($lum > 205) ? min(110, (int)round((($lum - 205) / 27) * 90)) : 0;
                $col = imagecolorallocatealpha($out, 255, 255, 255, $newAlpha);
                imagesetpixel($out, $x, $y, $col);
            }
        }
    }
    imagedestroy($tmp);

    $saved = @imagepng($out, $badgeAbs, 6);
    imagedestroy($out);

    if ($saved && is_file($badgeAbs)) {
        // Remove outdated cached badge icons so uploads/icons stays tidy
        foreach (glob($badgeDirAbs . '/notif_badge_*.png') ?: [] as $oldFile) {
            if ($oldFile !== $badgeAbs) {
                @unlink($oldFile);
            }
        }
        return BASE_URL . $badgeRel;
    }

    return BASE_URL . $cleanRel;
}

/**
 * Build portal-specific URL, logo icon, & monochrome top-bar badge metadata for push payload.
 */
function webpush_portal_meta(string $portal): array {
    $schoolName = get_setting('nama_sekolah', 'E-Portal');
    $schoolIconRaw = (string)get_setting('icon_sekolah', '');
    $schoolIconRel = webpush_resolve_existing_rel_path([$schoolIconRaw], 'assets/icons/icon-192.png');
    $pubBase = webpush_get_public_base_url();

    $badgeFull = webpush_get_or_create_badge_icon($schoolIconRel);
    if ($pubBase !== '' && preg_match('/^https?:\/\//i', $pubBase) && !preg_match('/^https?:\/\//i', $badgeFull)) {
        $badgeRel = ltrim(substr($badgeFull, strlen(BASE_URL)), '/');
        if ($badgeRel === '' || strpos($badgeFull, BASE_URL) !== 0) {
            $badgeRel = ltrim($badgeFull, '/');
        }
        $badgeFull = $pubBase . $badgeRel;
    }

    if ($portal === 'guru') {
        $iconRel = webpush_resolve_existing_rel_path(
            [get_setting('app_icon_guru', ''), $schoolIconRaw],
            'assets/icons/icon-192.png'
        );
        return [
            'title_prefix' => get_setting('app_name_guru', 'Portal Guru'),
            'icon' => $pubBase . $iconRel,
            'badge' => $badgeFull,
            'url' => $pubBase . 'guru/#/home',
            'school' => $schoolName
        ];
    }
    if ($portal === 'siswa') {
        $iconRel = webpush_resolve_existing_rel_path(
            [get_setting('app_icon_siswa', ''), $schoolIconRaw],
            'assets/icons/icon-192.png'
        );
        return [
            'title_prefix' => get_setting('app_name_siswa', 'Portal Murid'),
            'icon' => $pubBase . $iconRel,
            'badge' => $badgeFull,
            'url' => $pubBase . 'siswa/#/kehadiran',
            'school' => $schoolName
        ];
    }
    return [
        'title_prefix' => $schoolName ?: 'E-Portal',
        'icon' => $pubBase . $schoolIconRel,
        'badge' => $badgeFull,
        'url' => $pubBase . '#/dashboard',
        'school' => $schoolName
    ];
}

/**
 * Send attendance reminder push to all subscribers of a portal (with optional PIN/check-in filtering).
 */
function webpush_send_attendance_reminder_for_portal(
    string $portal,
    string $reminderKey,
    string $title,
    string $body,
    ?string $tanggal = null,
    bool $skipAlreadyScanned = true
): array {
    webpush_ensure_tables();
    $tanggal = $tanggal ?: date('Y-m-d');
    $pdo = db();

    $stmt = $pdo->prepare("SELECT * FROM push_subscriptions WHERE portal = ?");
    $stmt->execute([$portal]);
    $subs = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if (empty($subs)) {
        return ['sent' => 0, 'failed' => 0, 'pruned' => 0, 'skipped' => 0, 'total_subs' => 0];
    }

    $filtered = $subs;
    $skipped = 0;

    if ($skipAlreadyScanned && in_array($reminderKey, ['masuk', 'istirahat', 'pulang'], true)) {
        if ($portal === 'guru' || $portal === 'eportal') {
            $waktuIstirahat = get_setting('waktu_istirahat_guru_mulai', '10:00:00') ?: '10:00:00';
            if (strlen($waktuIstirahat) === 5) $waktuIstirahat .= ':00';
            $waktuPulang = get_setting('waktu_pulang_guru', '12:45:00') ?: '12:45:00';
            if (strlen($waktuPulang) === 5) $waktuPulang .= ':00';

            $stmtMap = $pdo->query("SELECT user_id, TRIM(LEADING '0' FROM mesin_pin) as clean_pin FROM absen_user_map");
            $userToPin = [];
            while ($m = $stmtMap->fetch(PDO::FETCH_ASSOC)) {
                $userToPin[(int)$m['user_id']] = (string)$m['clean_pin'];
            }

            $stmtLogs = $pdo->prepare("
                SELECT TRIM(LEADING '0' FROM mesin_pin) as clean_pin,
                       MIN(TIME(waktu_absen)) as min_t,
                       MIN(CASE WHEN TIME(waktu_absen) >= ? AND TIME(waktu_absen) < ? THEN TIME(waktu_absen) END) as ist_t,
                       MAX(TIME(waktu_absen)) as max_t
                FROM absen_logs
                WHERE DATE(waktu_absen) = ?
                GROUP BY TRIM(LEADING '0' FROM mesin_pin)
            ");
            $stmtLogs->execute([$waktuIstirahat, $waktuPulang, $tanggal]);
            $logByPin = [];
            while ($l = $stmtLogs->fetch(PDO::FETCH_ASSOC)) {
                $logByPin[(string)$l['clean_pin']] = $l;
            }

            // Also check manual teacher status (H/S/I/TA/DNS) for active session or inherited from masuk
            $manualGuru = [];
            try {
                $stmtMG = $pdo->prepare("
                    SELECT DISTINCT guru_id
                    FROM acad_absensi_guru
                    WHERE tanggal = ?
                      AND (
                          (sesi = ? AND status IN ('H','S','I','TA','DNS'))
                          OR (sesi = 'masuk' AND status IN ('S','I','TA','DNS'))
                      )
                ");
                $stmtMG->execute([$tanggal, $reminderKey]);
                while ($uid = $stmtMG->fetchColumn()) {
                    $manualGuru[(int)$uid] = true;
                }
            } catch (Exception $ex) {}

            $filtered = [];
            foreach ($subs as $s) {
                $uid = !empty($s['user_id']) ? (int)$s['user_id'] : 0;
                $alreadyDone = false;
                if ($uid > 0) {
                    if (isset($manualGuru[$uid])) {
                        $alreadyDone = true;
                    } elseif (isset($userToPin[$uid], $logByPin[$userToPin[$uid]])) {
                        $rowLog = $logByPin[$userToPin[$uid]];
                        if ($reminderKey === 'masuk' && !empty($rowLog['min_t'])) {
                            $alreadyDone = true;
                        } elseif ($reminderKey === 'istirahat' && !empty($rowLog['ist_t'])) {
                            $alreadyDone = true;
                        } elseif ($reminderKey === 'pulang' && !empty($rowLog['max_t']) && $rowLog['max_t'] >= $waktuPulang) {
                            $alreadyDone = true;
                        }
                    }
                }
                if ($alreadyDone) {
                    $skipped++;
                } else {
                    $filtered[] = $s;
                }
            }
        } elseif ($portal === 'siswa' && in_array($reminderKey, ['masuk', 'pulang'], true)) {
            $waktuPulangSiswa = get_setting('waktu_pulang_siswa_mulai', '') ?: (get_setting('waktu_pulang_siswa', '14:45:00') ?: '14:45:00');
            if (strlen($waktuPulangSiswa) === 5) $waktuPulangSiswa .= ':00';

            $stmtLogs = $pdo->prepare("
                SELECT TRIM(LEADING '0' FROM mesin_pin) as clean_pin,
                       MIN(TIME(waktu_absen)) as min_t,
                       MAX(TIME(waktu_absen)) as max_t
                FROM absen_logs
                WHERE DATE(waktu_absen) = ?
                GROUP BY TRIM(LEADING '0' FROM mesin_pin)
            ");
            $stmtLogs->execute([$tanggal]);
            $logByPin = [];
            while ($l = $stmtLogs->fetch(PDO::FETCH_ASSOC)) {
                $logByPin[(string)$l['clean_pin']] = $l;
            }

            $activeYear = get_active_academic_year();
            $activeYearId = (int)($activeYear['id'] ?? 0);
            if ($activeYearId > 0) {
                $stmtStu = $pdo->prepare("SELECT id, TRIM(LEADING '0' FROM nis) as clean_nis FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
                $stmtStu->execute([$activeYearId]);
            } else {
                $stmtStu = $pdo->query("SELECT id, TRIM(LEADING '0' FROM nis) as clean_nis FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
            }
            $stuToPin = [];
            while ($st = $stmtStu->fetch(PDO::FETCH_ASSOC)) {
                $stuToPin[(int)$st['id']] = (string)$st['clean_nis'];
            }

            $filtered = [];
            foreach ($subs as $s) {
                $sid = !empty($s['student_id']) ? (int)$s['student_id'] : 0;
                if ($sid > 0 && !isset($stuToPin[$sid])) {
                    $skipped++;
                    continue;
                }
                $alreadyDone = false;
                if ($sid > 0 && isset($stuToPin[$sid], $logByPin[$stuToPin[$sid]])) {
                    $rowLog = $logByPin[$stuToPin[$sid]];
                    if ($reminderKey === 'masuk' && !empty($rowLog['min_t'])) {
                        $alreadyDone = true;
                    } elseif ($reminderKey === 'pulang' && !empty($rowLog['max_t']) && $rowLog['max_t'] >= $waktuPulangSiswa) {
                        $alreadyDone = true;
                    }
                }
                if ($alreadyDone) {
                    $skipped++;
                } else {
                    $filtered[] = $s;
                }
            }
        }
    }

    $meta = webpush_portal_meta($portal);
    $payload = [
        'title' => $title,
        'body' => $body,
        'icon' => $meta['icon'],
        'badge' => $meta['badge'],
        'tag' => "absen_{$tanggal}_{$portal}_{$reminderKey}",
        'renotify' => true,
        'silent' => false,
        'url' => $meta['url'],
        'portal' => $portal,
        'reminder_key' => $reminderKey,
        'timestamp' => time() * 1000
    ];

    $res = webpush_send_batch($filtered, $payload, 7200);
    $res['skipped'] = $skipped;
    $res['total_subs'] = count($subs);
    return $res;
}

/**
 * Send targeted Portal Guru background reminders (e.g., Tugas Piket Hari Ini, Isi Jurnal Mengajar)
 * strictly to teachers who match today's schedule/assignment so unrelated users are not spammed.
 */
function webpush_send_guru_targeted_reminder(
    string $reminderKey,
    string $title,
    string $body,
    ?string $tanggal = null
): array {
    webpush_ensure_tables();
    $tanggal = $tanggal ?: date('Y-m-d');
    $pdo = db();

    $stmt = $pdo->query("SELECT * FROM push_subscriptions WHERE portal = 'guru' AND user_id IS NOT NULL");
    $subs = $stmt->fetchAll(PDO::FETCH_ASSOC);
    if (empty($subs)) {
        return ['sent' => 0, 'failed' => 0, 'pruned' => 0, 'skipped' => 0, 'total_subs' => 0];
    }

    $targetUserIds = [];
    $targetHashRoute = '#/home';

    try {
        if ($reminderKey === 'piket_hari_ini') {
            $targetHashRoute = '#/jadwal';
            $stmtP = $pdo->prepare("SELECT DISTINCT guru_id FROM acad_piket WHERE tanggal = ? AND guru_id IS NOT NULL");
            $stmtP->execute([$tanggal]);
            while ($gid = $stmtP->fetchColumn()) {
                $targetUserIds[(int)$gid] = true;
            }
        } elseif ($reminderKey === 'isi_jurnal') {
            $targetHashRoute = '#/jurnal';
            $dayMap = [1 => 'Senin', 2 => 'Selasa', 3 => 'Rabu', 4 => 'Kamis', 5 => 'Jumat', 6 => 'Sabtu', 7 => 'Minggu'];
            $hari = $dayMap[(int)date('N', strtotime($tanggal))] ?? '';
            if ($hari !== '' && $hari !== 'Minggu') {
                $stmtSched = $pdo->prepare("
                    SELECT DISTINCT sg.kode_guru, sg.singkatan, sg.nama_guru
                    FROM sch_jadwal j
                    JOIN sch_jam_belajar jb ON j.jam_belajar_id = jb.id
                    JOIN sch_distribusi d ON j.distribusi_id = d.id
                    JOIN sch_guru sg ON d.guru_id = sg.id
                    WHERE jb.hari = ?
                ");
                $stmtSched->execute([$hari]);
                $schedTeachers = $stmtSched->fetchAll(PDO::FETCH_ASSOC);
                if (!empty($schedTeachers)) {
                    $stmtUsers = $pdo->query("SELECT id, username, kode_guru, nama_lengkap FROM users WHERE role = 'guru' AND status = 1");
                    $usersList = $stmtUsers->fetchAll(PDO::FETCH_ASSOC);

                    $filledUsers = [];
                    $activeYear = function_exists('get_active_academic_year') ? get_active_academic_year() : null;
                    $yearId = (int)($activeYear['id'] ?? 0);
                    if ($yearId > 0) {
                        $stmtJ = $pdo->prepare("SELECT DISTINCT guru_id FROM acad_jurnal WHERE tanggal = ? AND academic_year_id = ?");
                        $stmtJ->execute([$tanggal, $yearId]);
                    } else {
                        $stmtJ = $pdo->prepare("SELECT DISTINCT guru_id FROM acad_jurnal WHERE tanggal = ?");
                        $stmtJ->execute([$tanggal]);
                    }
                    while ($jid = $stmtJ->fetchColumn()) {
                        $filledUsers[(int)$jid] = true;
                    }

                    foreach ($schedTeachers as $st) {
                        $kode = strtolower(trim((string)($st['kode_guru'] ?? '')));
                        $sing = strtolower(trim((string)($st['singkatan'] ?? '')));
                        $nama = strtolower(trim((string)($st['nama_guru'] ?? '')));
                        foreach ($usersList as $u) {
                            $uid = (int)$u['id'];
                            if (isset($filledUsers[$uid])) continue;
                            $ukode = strtolower(trim((string)($u['kode_guru'] ?? '')));
                            $uname = strtolower(trim((string)($u['username'] ?? '')));
                            $unama = strtolower(trim((string)($u['nama_lengkap'] ?? '')));
                            if (
                                ($kode !== '' && ($kode === $ukode || $kode === $uname))
                                || ($sing !== '' && ($sing === $ukode || $sing === $uname))
                                || ($nama !== '' && $nama === $unama)
                            ) {
                                $targetUserIds[$uid] = true;
                            }
                        }
                    }
                }
            }
        }
    } catch (Exception $e) {}

    $filtered = [];
    foreach ($subs as $s) {
        if (isset($targetUserIds[(int)$s['user_id']])) {
            $filtered[] = $s;
        }
    }
    $skipped = count($subs) - count($filtered);

    if (empty($filtered)) {
        return ['sent' => 0, 'failed' => 0, 'pruned' => 0, 'skipped' => $skipped, 'total_subs' => count($subs)];
    }

    $meta = webpush_portal_meta('guru');
    $targetUrl = preg_replace('/#.*$/', '', $meta['url']) . $targetHashRoute;
    $payload = [
        'title' => $title,
        'body' => $body,
        'icon' => $meta['icon'],
        'badge' => $meta['badge'],
        'tag' => "guru_{$reminderKey}_{$tanggal}",
        'renotify' => true,
        'silent' => false,
        'url' => $targetUrl,
        'hasCustomUrl' => true,
        'portal' => 'guru',
        'reminder_key' => $reminderKey,
        'timestamp' => time() * 1000
    ];

    $res = webpush_send_batch($filtered, $payload, 7200);
    $res['skipped'] = $skipped;
    $res['total_subs'] = count($subs);
    return $res;
}

/**
 * Automatic time-window attendance reminder dispatcher across Guru, Siswa, and Web E-Portal.
 * Safe to invoke frequently (cron or traffic tick): uses DB lock + push_dispatch_logs deduplication.
 */
function webpush_dispatch_attendance_reminders(?string $tanggal = null, ?string $nowHi = null): array {
    $absenEnabled = notif_is_rule_enabled('absen_harian');
    $jurnalPiketEnabled = notif_is_rule_enabled('jurnal_piket');
    if (!$absenEnabled && !$jurnalPiketEnabled) {
        return ['ran' => false, 'reason' => 'disabled'];
    }

    $tanggal = $tanggal ?: date('Y-m-d');
    $nowHi = $nowHi ?: date('H:i');

    // Skip Sunday
    if ((int)date('w', strtotime($tanggal)) === 0) {
        return ['ran' => false, 'reason' => 'sunday'];
    }

    webpush_ensure_tables();
    $pdo = db();

    // Skip official school holidays in acad_hari_libur
    try {
        $stmtLibur = $pdo->prepare("SELECT COUNT(*) FROM acad_hari_libur WHERE tanggal = ?");
        $stmtLibur->execute([$tanggal]);
        if ((int)$stmtLibur->fetchColumn() > 0) {
            return ['ran' => false, 'reason' => 'holiday'];
        }
    } catch (Exception $ex) {}

    $toMin = static function (string $hi): int {
        $p = explode(':', substr(trim($hi), 0, 5));
        return ((int)($p[0] ?? 0)) * 60 + ((int)($p[1] ?? 0));
    };

    $curMin = $toMin($nowHi);

    $jamMasuk = substr((string)get_setting('push_absen_jam_masuk', '06:00') ?: '06:00', 0, 5);
    $jamIstirahat = substr((string)get_setting('push_absen_jam_istirahat', '') ?: (get_setting('waktu_istirahat_guru_mulai', '10:00') ?: '10:00'), 0, 5);
    $jamPulangGuru = substr((string)get_setting('push_absen_jam_pulang', '') ?: (get_setting('waktu_pulang_guru', '12:45') ?: '12:45'), 0, 5);
    $jamPulangSiswa = substr((string)(get_setting('push_absen_jam_pulang_siswa', '') ?: (get_setting('waktu_pulang_siswa_mulai', '') ?: get_setting('waktu_pulang_siswa', '14:45'))), 0, 5);

    $batasTelat = substr((string)get_setting('waktu_terlambat_guru', '06:30'), 0, 5);

    $schedule = [];
    if ($absenEnabled) {
        $schedule = array_merge($schedule, [
            [
                'portal' => 'guru',
                'key' => 'masuk',
                'start' => $toMin($jamMasuk),
                'end' => $toMin($jamMasuk) + 150,
                'title' => 'Pengingat Absen Pagi Guru',
                'body' => "Selamat pagi! Jangan lupa melakukan absen masuk hari ini sebelum pukul {$batasTelat} WIB."
            ],
            [
                'portal' => 'guru',
                'key' => 'istirahat',
                'start' => $toMin($jamIstirahat),
                'end' => $toMin($jamIstirahat) + 60,
                'title' => 'Pengingat Absen Istirahat',
                'body' => 'Sudah memasuki jam istirahat, jangan lupa scan absen istirahat.'
            ],
            [
                'portal' => 'guru',
                'key' => 'pulang',
                'start' => $toMin($jamPulangGuru),
                'end' => $toMin($jamPulangGuru) + 180,
                'title' => 'Pengingat Absen Pulang Guru',
                'body' => 'Waktunya pulang! Pastikan Anda sudah melakukan absen pulang sebelum meninggalkan sekolah.'
            ],
            [
                'portal' => 'siswa',
                'key' => 'masuk',
                'start' => $toMin($jamMasuk),
                'end' => $toMin($jamMasuk) + 120,
                'title' => 'Pengingat Presensi Pagi Siswa',
                'body' => 'Jangan lupa tap kartu / sidik jari presensi masuk di gerbang sekolah hari ini!'
            ],
            [
                'portal' => 'siswa',
                'key' => 'istirahat',
                'start' => $toMin($jamIstirahat),
                'end' => $toMin($jamIstirahat) + 60,
                'title' => 'Info Jam Istirahat Sekolah',
                'body' => 'Sudah memasuki jam istirahat. Tetap tertib dan persiapkan diri untuk jam pelajaran berikutnya.'
            ],
            [
                'portal' => 'siswa',
                'key' => 'pulang',
                'start' => $toMin($jamPulangSiswa),
                'end' => $toMin($jamPulangSiswa) + 150,
                'title' => 'Pengingat Presensi Pulang Siswa',
                'body' => 'Waktunya pulang! Jangan lupa tap presensi pulang sebelum keluar gerbang sekolah.'
            ],
            [
                'portal' => 'eportal',
                'key' => 'masuk',
                'start' => $toMin($jamMasuk),
                'end' => $toMin($jamMasuk) + 150,
                'title' => 'Pengingat Absen Pagi (E-Portal)',
                'body' => "Selamat pagi! Jangan lupa melakukan absensi masuk hari ini sebelum pukul {$batasTelat} WIB."
            ],
            [
                'portal' => 'eportal',
                'key' => 'istirahat',
                'start' => $toMin($jamIstirahat),
                'end' => $toMin($jamIstirahat) + 60,
                'title' => 'Pengingat Absen Istirahat (E-Portal)',
                'body' => 'Sudah memasuki jam istirahat, jangan lupa scan absen istirahat sesuai jadwal.'
            ],
            [
                'portal' => 'eportal',
                'key' => 'pulang',
                'start' => $toMin($jamPulangGuru),
                'end' => $toMin($jamPulangGuru) + 180,
                'title' => 'Pengingat Absen Pulang (E-Portal)',
                'body' => 'Waktunya pulang! Pastikan absensi pulang hari ini sudah tercatat di sistem.'
            ]
        ]);
    }
    if ($jurnalPiketEnabled) {
        $schedule[] = [
            'portal' => 'guru',
            'key' => 'piket_hari_ini',
            'start' => max(375, $toMin($jamMasuk)),
            'end' => 630,
            'title' => 'Tugas Piket Guru Hari Ini',
            'body' => 'Anda terjadwal sebagai Guru Piket hari ini. Buka Portal Guru untuk melihat rincian jam dan kelas.'
        ];
        $schedule[] = [
            'portal' => 'guru',
            'key' => 'isi_jurnal',
            'start' => 690,
            'end' => 960,
            'title' => 'Pengingat Isi Jurnal Mengajar',
            'body' => 'Jangan lupa mengisi jurnal mengajar untuk kelas yang Anda ajar hari ini.'
        ];
    }

    $due = [];
    foreach ($schedule as $item) {
        if ($curMin >= $item['start'] && $curMin <= $item['end']) {
            $due[] = $item;
        }
    }
    if (empty($due)) {
        return ['ran' => true, 'dispatched' => [], 'reason' => 'outside_windows'];
    }

    $locked = false;
    try {
        $locked = ((int)$pdo->query("SELECT GET_LOCK('eportal_push_absen_lock', 0)")->fetchColumn()) === 1;
        if (!$locked) {
            return ['ran' => false, 'reason' => 'busy'];
        }
    } catch (Exception $ex) {}

    $dispatched = [];
    try {
        $stmtCheck = $pdo->prepare("SELECT id FROM push_dispatch_logs WHERE tanggal = ? AND reminder_key = ? AND portal = ? LIMIT 1");
        $stmtLog = $pdo->prepare("
            INSERT IGNORE INTO push_dispatch_logs (tanggal, reminder_key, portal, sent_count, failed_count, details)
            VALUES (?, ?, ?, ?, ?, ?)
        ");

        foreach ($due as $item) {
            $stmtCheck->execute([$tanggal, $item['key'], $item['portal']]);
            if ($stmtCheck->fetchColumn()) {
                continue;
            }

            // Reserve slot atomically first so concurrent requests never double-send
            $stmtLog->execute([$tanggal, $item['key'], $item['portal'], 0, 0, 'dispatching']);
            if ($stmtLog->rowCount() === 0) {
                continue;
            }

            if ($item['key'] === 'piket_hari_ini') {
                $res = webpush_send_guru_targeted_reminder('piket_hari_ini', $item['title'], $item['body'], $tanggal);
            } elseif ($item['key'] === 'isi_jurnal') {
                $res = webpush_send_guru_targeted_reminder('isi_jurnal', $item['title'], $item['body'], $tanggal);
            } else {
                $res = webpush_send_attendance_reminder_for_portal(
                    $item['portal'],
                    $item['key'],
                    $item['title'],
                    $item['body'],
                    $tanggal,
                    true
                );
            }

            $stmtUpd = $pdo->prepare("
                UPDATE push_dispatch_logs
                SET sent_count = ?, failed_count = ?, details = ?
                WHERE tanggal = ? AND reminder_key = ? AND portal = ?
            ");
            $stmtUpd->execute([
                (int)$res['sent'],
                (int)$res['failed'],
                json_encode(['skipped' => $res['skipped'], 'pruned' => $res['pruned'], 'total_subs' => $res['total_subs']]),
                $tanggal,
                $item['key'],
                $item['portal']
            ]);

            $dispatched[] = [
                'portal' => $item['portal'],
                'key' => $item['key'],
                'sent' => $res['sent'],
                'skipped' => $res['skipped'],
                'failed' => $res['failed']
            ];
        }
    } finally {
        if ($locked) {
            try { $pdo->query("SELECT RELEASE_LOCK('eportal_push_absen_lock')"); } catch (Exception $ex) {}
        }
    }

    return ['ran' => true, 'dispatched' => $dispatched];
}

/**
 * Throttled (60s) background dispatch helper safe to call from heartbeats/requests.
 */
function webpush_tick_opportunistic(): void {
    try {
        $lastTick = (int)get_setting('push_last_cron_tick_ts', 0);
        if ((time() - $lastTick) >= 60) {
            upsert_setting('push_last_cron_tick_ts', (string)time(), 'number', 'Timestamp tick terakhir push absen');
            webpush_dispatch_attendance_reminders();
            webpush_dispatch_scheduled_default_rules();

            // Jadwalkan pengecekan WA Group absen guru di akhir request agar tidak memperlambat respon API user
            static $waShutdownRegistered = false;
            if (!$waShutdownRegistered) {
                $waShutdownRegistered = true;
                register_shutdown_function(static function () {
                    try {
                        if (function_exists('fastcgi_finish_request')) {
                            @fastcgi_finish_request();
                        }
                        $waHelperPath = __DIR__ . '/../modules/e-academic/api/wa_group_helper.php';
                        if (is_file($waHelperPath)) {
                            require_once $waHelperPath;
                            if (function_exists('checkAndSendWaGroupGuruAbsensiBatch')) {
                                checkAndSendWaGroupGuruAbsensiBatch();
                            }
                        }
                    } catch (Throwable $e) {}
                });
            }
        }
    } catch (Exception $e) {}
}

/**
 * Resolve optional authenticated actor from either E-Portal/Guru session token OR Siswa signed token.
 */
function webpush_resolve_actor(): array {
    $actor = [
        'user_id' => null,
        'student_id' => null,
        'user_role' => 'guest',
        'subscriber_key' => null,
        'is_admin' => false,
        'portal_user' => null
    ];

    $token = get_bearer_token(true);
    if (!$token && !empty($_COOKIE['siswa_token'])) {
        $token = trim($_COOKIE['siswa_token']);
    }

    if ($token !== '') {
        try {
            $stmt = db()->prepare("
                SELECT u.id, u.username, u.nama_lengkap, u.role, u.tupoksi
                FROM sessions s
                JOIN users u ON s.user_id = u.id
                WHERE s.token = ? AND s.expired_at > NOW() AND u.status = 1
                LIMIT 1
            ");
            $stmt->execute([$token]);
            $u = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($u) {
                $actor['user_id'] = (int)$u['id'];
                $actor['user_role'] = $u['role'];
                $actor['subscriber_key'] = 'u_' . (int)$u['id'];
                $actor['portal_user'] = $u;
                $actor['is_admin'] = ($u['role'] === 'superadmin') || portal_has_permission($u, 'settings_manage');
                return $actor;
            }
        } catch (Exception $e) {}

        $decoded = base64_decode($token, true);
        if ($decoded && strpos($decoded, ':') !== false) {
            list($nis, $hash) = explode(':', $decoded, 2);
            try {
                $activeYear = get_active_academic_year();
                $activeYearId = (int)($activeYear['id'] ?? 0);
                $sql = "SELECT id, nis, nama, tanggal_lahir FROM students WHERE nis = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
                $params = [$nis];
                if ($activeYearId > 0) {
                    $sql .= " AND academic_year_id = ? ORDER BY id DESC LIMIT 1";
                    $params[] = $activeYearId;
                } else {
                    $sql .= " ORDER BY academic_year_id DESC, id DESC LIMIT 1";
                }
                $stmtS = db()->prepare($sql);
                $stmtS->execute($params);
                $stu = $stmtS->fetch(PDO::FETCH_ASSOC);
                if ($stu) {
                    $expectedHmac = hash_hmac('sha256', $stu['nis'] . '|' . $stu['tanggal_lahir'], app_secret('siswa_auth'));
                    $legacyHash = md5($stu['nis'] . $stu['tanggal_lahir'] . 'SISWA_APP_SECRET_2026');
                    if (hash_equals($expectedHmac, (string)$hash) || hash_equals($legacyHash, (string)$hash)) {
                        $actor['student_id'] = (int)$stu['id'];
                        $actor['user_role'] = 'siswa';
                        $actor['subscriber_key'] = 's_' . (int)$stu['id'];
                        return $actor;
                    }
                }
            } catch (Exception $e) {}
        }

        // Fallback: E-Performance standalone session token (perf_sessions)
        try {
            $stmtPerf = db()->prepare("
                SELECT pu.username, pu.role
                FROM perf_sessions ps
                JOIN perf_users pu ON ps.perf_user_id = pu.id
                WHERE ps.token = ? AND ps.expired_at > NOW() AND pu.status = 1
                LIMIT 1
            ");
            $stmtPerf->execute([$token]);
            $pu = $stmtPerf->fetch(PDO::FETCH_ASSOC);
            if ($pu && !empty($pu['username'])) {
                if (strtolower((string)$pu['role']) === 'siswa') {
                    $activeYear = get_active_academic_year();
                    $activeYearId = (int)($activeYear['id'] ?? 0);
                    $sqlS = "SELECT id FROM students WHERE nis = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
                    $paramsS = [$pu['username']];
                    if ($activeYearId > 0) {
                        $sqlS .= " AND academic_year_id = ? ORDER BY id DESC LIMIT 1";
                        $paramsS[] = $activeYearId;
                    } else {
                        $sqlS .= " ORDER BY academic_year_id DESC, id DESC LIMIT 1";
                    }
                    $stS = db()->prepare($sqlS);
                    $stS->execute($paramsS);
                    $sid = (int)$stS->fetchColumn();
                    if ($sid > 0) {
                        $actor['student_id'] = $sid;
                        $actor['user_role'] = 'siswa';
                        $actor['subscriber_key'] = 's_' . $sid;
                        return $actor;
                    }
                } else {
                    $stU = db()->prepare("SELECT id, username, nama_lengkap, role, tupoksi FROM users WHERE username = ? AND status = 1 LIMIT 1");
                    $stU->execute([$pu['username']]);
                    $u = $stU->fetch(PDO::FETCH_ASSOC);
                    if ($u) {
                        $actor['user_id'] = (int)$u['id'];
                        $actor['user_role'] = $u['role'];
                        $actor['subscriber_key'] = 'u_' . (int)$u['id'];
                        $actor['portal_user'] = $u;
                        $actor['is_admin'] = ($u['role'] === 'superadmin') || portal_has_permission($u, 'settings_manage');
                        return $actor;
                    }
                }
            }
        } catch (Exception $e) {}
    }

    return $actor;
}

if (!function_exists('notif_default_rules_catalog')) {
/**
 * Katalog jenis notifikasi default sistem yang dapat diaktifkan/nonaktifkan dari Pusat Notifikasi.
 */
function notif_default_rules_catalog(): array {
    return [
        [
            'key' => 'eperformance',
            'setting_key' => 'notif_rule_eperformance',
            'category' => 'scheduled',
            'title' => 'Pengingat Pengisian E-Performance',
            'description' => 'Mengingatkan guru/PTK dan siswa yang belum menyelesaikan pengisian penilaian E-Performance saat periode aktif.',
            'targets' => 'Guru & Siswa',
            'default' => '1'
        ],
        [
            'key' => 'sholat_wib',
            'setting_key' => 'notif_rule_sholat_wib',
            'category' => 'scheduled',
            'title' => 'Pengingat Waktu Sholat (WIB)',
            'description' => 'Mengirim pengingat sholat Dzuhur / Jumat & Ashar sesuai zona waktu WIB kepada Guru dan Siswa.',
            'targets' => 'Semua (Guru & Siswa)',
            'default' => '1'
        ],
        [
            'key' => 'absen_harian',
            'setting_key' => 'push_absen_enabled',
            'category' => 'scheduled',
            'title' => 'Pengingat Absen Masuk, Istirahat & Pulang',
            'description' => 'Mengirim pengingat presensi gerbang harian otomatis sesuai jadwal masuk, istirahat & pulang (WIB).',
            'targets' => 'Guru, Siswa & E-Portal',
            'default' => '1'
        ],
        [
            'key' => 'jurnal_piket',
            'setting_key' => 'notif_rule_jurnal_piket',
            'category' => 'scheduled',
            'title' => 'Pengingat Tugas Piket & Isi Jurnal KBM',
            'description' => 'Mengingatkan guru piket pagi hari dan guru yang belum mengisi jurnal mengajar.',
            'targets' => 'Guru Piket & Pengajar',
            'default' => '1'
        ],
        [
            'key' => 'pensiun_ptk',
            'setting_key' => 'notif_rule_pensiun_ptk',
            'category' => 'scheduled',
            'title' => 'Pengingat Pensiun PTK (Tahun Berjalan & H-6 Bulan)',
            'description' => 'Mengirim info berkala kepada pengelola akademik jika ada PTK (GTT/GTY 60 th, PTT/PTY 58 th) masuk H-6 bulan pensiun.',
            'targets' => 'Admin & Akademik',
            'default' => '1'
        ],
        [
            'key' => 'approval',
            'setting_key' => 'notif_rule_approval',
            'category' => 'workflow',
            'title' => 'Notifikasi Approve / Reject & Verifikasi',
            'description' => 'Persetujuan/penolakan Perangkat Ajar, Izin Guru, Status Kartu Ujian (OKE/Ditangguhkan), dan Pengembalian Sarpras.',
            'targets' => 'Guru & Siswa',
            'default' => '1'
        ],
        [
            'key' => 'izin_kehadiran',
            'setting_key' => 'notif_rule_izin_kehadiran',
            'category' => 'workflow',
            'title' => 'Notifikasi Pengajuan Izin & Presensi',
            'description' => 'Pengajuan izin siswa ke Wali Kelas/Guru Wali, izin guru ke Akademik, perubahan presensi (S/I/A/T), dan rekap E-Absen.',
            'targets' => 'Wali Kelas, Siswa & Admin',
            'default' => '1'
        ],
        [
            'key' => 'ujian_nilai',
            'setting_key' => 'notif_rule_ujian_nilai',
            'category' => 'workflow',
            'title' => 'Notifikasi Ujian, Proktor & Rilis Nilai',
            'description' => 'Aktivasi ujian E-Examination, nilai koreksi esai, peringatan kecurangan ke proktor, dan rilis nilai E-Performance.',
            'targets' => 'Siswa, Guru & Proktor',
            'default' => '1'
        ],
        [
            'key' => 'jadwal_akademik',
            'setting_key' => 'notif_rule_jadwal_akademik',
            'category' => 'workflow',
            'title' => 'Notifikasi Jadwal KBM, Buku Penghubung & Kelulusan',
            'description' => 'Penetapan jadwal mengajar, penugasan piket guru, catatan Buku Penghubung siswa, dan terbitnya SKL E-Graduation.',
            'targets' => 'Guru & Siswa',
            'default' => '1'
        ],
        [
            'key' => 'sarpras_tugas',
            'setting_key' => 'notif_rule_sarpras_tugas',
            'category' => 'workflow',
            'title' => 'Notifikasi Sarpras & Penugasan Akses Modul',
            'description' => 'Laporan/update perbaikan barang, peminjaman sarpras, penugasan PJ Ruangan, dan pemberian akses operator modul.',
            'targets' => 'Operator, PJ & Peminjam',
            'default' => '1'
        ]
    ];
}
}

if (!function_exists('notif_is_rule_enabled')) {
function notif_is_rule_enabled(string $ruleKey): bool {
    $catalog = notif_default_rules_catalog();
    $settingKey = 'notif_rule_' . $ruleKey;
    $default = '1';
    foreach ($catalog as $item) {
        if ($item['key'] === $ruleKey) {
            $settingKey = $item['setting_key'];
            $default = $item['default'];
            break;
        }
    }
    return trim((string)get_setting($settingKey, $default)) === '1';
}
}

if (!function_exists('notif_get_default_rules_state')) {
function notif_get_default_rules_state(?string $tanggal = null): array {
    $rules = [];
    foreach (notif_default_rules_catalog() as $item) {
        $item['enabled'] = notif_is_rule_enabled($item['key']);
        $rules[] = $item;
    }
    $sholatInfo = notif_get_sholat_schedule_wib($tanggal);
    return [
        'rules' => $rules,
        'config' => [
            'sholat_mode' => get_setting('notif_sholat_mode', 'auto') ?: 'auto',
            'sholat_dzuhur' => get_setting('notif_sholat_dzuhur', $sholatInfo['dzuhur']),
            'sholat_ashar' => get_setting('notif_sholat_ashar', $sholatInfo['ashar']),
            'sholat_schedule_today' => $sholatInfo,
            'eperf_jam' => substr((string)get_setting('notif_eperf_jam', '08:00') ?: '08:00', 0, 5),
        ]
    ];
}
}

if (!function_exists('notif_resolve_rule_key')) {
/**
 * Petakan event notif_emit_safe() ke rule_key default agar toggle checkbox langsung mengontrol workflow terkait.
 */
function notif_resolve_rule_key(array $opts): string {
    if (!empty($opts['rule_key'])) {
        return trim((string)$opts['rule_key']);
    }
    $title = strtolower(trim((string)($opts['title'] ?? '')));
    $mod = strtolower(trim((string)($opts['source_module'] ?? '')));

    if (
        strpos($title, 'disetujui') !== false ||
        strpos($title, 'ditolak') !== false ||
        strpos($title, 'revisi') !== false ||
        strpos($title, 'approve') !== false ||
        strpos($title, 'reject') !== false ||
        strpos($title, 'ditangguhkan') !== false ||
        strpos($title, 'kartu ujian') !== false && strpos($title, 'verifikasi') === false ||
        strpos($title, 'pengembalian sarpras') !== false ||
        strpos($title, 'status izin') !== false ||
        preg_match('/pengajuan izin (disetujui|ditolak)/i', $title)
    ) {
        return 'approval';
    }

    if (
        strpos($title, 'pengajuan') !== false ||
        strpos($title, 'status presensi') !== false ||
        strpos($title, 'rekap absen') !== false ||
        $mod === 'e-absen'
    ) {
        return 'izin_kehadiran';
    }

    if (
        $mod === 'e-examination' ||
        $mod === 'e-performance' ||
        strpos($title, 'ujian') !== false ||
        strpos($title, 'koreksi') !== false ||
        strpos($title, 'periode penilaian') !== false
    ) {
        return 'ujian_nilai';
    }

    if (
        $mod === 'e-graduation' ||
        $mod === 'e-schedule' ||
        strpos($title, 'jadwal') !== false ||
        strpos($title, 'tugas piket') !== false ||
        strpos($title, 'catatan siswa') !== false ||
        strpos($title, 'kelulusan') !== false
    ) {
        return 'jadwal_akademik';
    }

    if (
        $mod === 'e-sarpras' ||
        $mod === 'e-xam-card' ||
        strpos($title, 'sarpras') !== false ||
        strpos($title, 'perbaikan') !== false ||
        strpos($title, 'peminjaman') !== false ||
        strpos($title, 'penugasan') !== false
    ) {
        return 'sarpras_tugas';
    }

    return '';
}
}

if (!function_exists('notif_get_sholat_schedule_wib')) {
/**
 * Hitung jadwal sholat Dzuhur & Ashar (WIB / Asia/Jakarta) secara astronomis atau pakai override manual admin.
 */
function notif_get_sholat_schedule_wib(?string $tanggal = null): array {
    $tanggal = $tanggal ?: date('Y-m-d');
    $mode = get_setting('notif_sholat_mode', 'auto') ?: 'auto';
    $lat = (float)get_setting('notif_sholat_lat', '-7.2575'); // Default Surabaya WIB
    $lng = (float)get_setting('notif_sholat_lng', '112.7521');

    $ts = strtotime($tanggal . ' 12:00:00');
    $dzuhurHi = '11:45';
    $asharHi = '15:05';

    if (function_exists('date_sun_info')) {
        $sun = @date_sun_info($ts, $lat, $lng);
        if (is_array($sun) && !empty($sun['transit'])) {
            $tzWib = new DateTimeZone('Asia/Jakarta');
            $transitTs = (int)$sun['transit'];
            $dzDt = (new DateTimeImmutable('@' . ($transitTs + 180)))->setTimezone($tzWib); // +3 mnt ihtiyat
            $dzuhurHi = $dzDt->format('H:i');

            // Deklinasi matahari & sudut jam Ashar (mazhab Syafi'i: panjang bayangan = 1x tinggi + bayangan dzuhur)
            $dayOfYear = (int)date('z', $ts) + 1;
            $declDeg = 23.44 * sin(deg2rad((360.0 / 365.0) * ($dayOfYear - 81)));
            $phi = deg2rad($lat);
            $delta = deg2rad($declDeg);
            $altAshar = atan(1.0 / (1.0 + tan(abs($phi - $delta))));
            $cosH = (sin($altAshar) - sin($phi) * sin($delta)) / max(0.0001, (cos($phi) * cos($delta)));
            if ($cosH >= -1.0 && $cosH <= 1.0) {
                $hourAngleHours = rad2deg(acos($cosH)) / 15.0;
                $asharTs = (int)round($transitTs + ($hourAngleHours * 3600) + 120); // +2 mnt ihtiyat
                $asDt = (new DateTimeImmutable('@' . $asharTs))->setTimezone($tzWib);
                $asharHi = $asDt->format('H:i');
            }
        }
    }

    if ($mode === 'manual') {
        $manDz = trim((string)get_setting('notif_sholat_dzuhur', ''));
        $manAs = trim((string)get_setting('notif_sholat_ashar', ''));
        if (preg_match('/^\d{2}:\d{2}$/', $manDz)) $dzuhurHi = $manDz;
        if (preg_match('/^\d{2}:\d{2}$/', $manAs)) $asharHi = $manAs;
    }

    $isJumat = ((int)date('N', $ts) === 5);
    return [
        'tanggal' => $tanggal,
        'mode' => $mode,
        'is_jumat' => $isJumat,
        'dzuhur_label' => $isJumat ? 'Sholat Jumat' : 'Sholat Dzuhur',
        'dzuhur' => $dzuhurHi,
        'ashar' => $asharHi
    ];
}
}

if (!function_exists('webpush_dispatch_scheduled_default_rules')) {
/**
 * Jalankan pengingat otomatis terjadwal untuk jenis notifikasi default yang dicentang aktif:
 * - sholat_wib (Dzuhur/Jumat & Ashar WIB)
 * - eperformance (pengingat pengisian periode aktif)
 * - pensiun_ptk (pengingat bulanan PTK H-6 bulan & tahun berjalan)
 */
function webpush_dispatch_scheduled_default_rules(
    ?string $tanggal = null,
    ?string $nowHi = null,
    bool $forceManualRun = false,
    ?string $onlyRule = null
): array {
    if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
    require_once __DIR__ . '/notifications.php';

    $tanggal = $tanggal ?: date('Y-m-d');
    $nowHi = $nowHi ?: date('H:i');
    $dayOfWeek = (int)date('w', strtotime($tanggal));

    if (!$forceManualRun && $dayOfWeek === 0) {
        return ['ran' => false, 'reason' => 'sunday'];
    }

    webpush_ensure_tables();
    notif_ensure_tables();
    $pdo = db();

    if (!$forceManualRun) {
        try {
            $stmtLibur = $pdo->prepare("SELECT COUNT(*) FROM acad_hari_libur WHERE tanggal = ?");
            $stmtLibur->execute([$tanggal]);
            if ((int)$stmtLibur->fetchColumn() > 0) {
                return ['ran' => false, 'reason' => 'holiday'];
            }
        } catch (Exception $e) {}
    }

    $toMin = static function (string $hi): int {
        $p = explode(':', substr(trim($hi), 0, 5));
        return ((int)($p[0] ?? 0)) * 60 + ((int)($p[1] ?? 0));
    };
    $curMin = $toMin($nowHi);

    $results = [];
    $stmtSlotCheck = $pdo->prepare("SELECT id FROM push_dispatch_logs WHERE tanggal = ? AND reminder_key = ? AND portal = ? LIMIT 1");
    $stmtSlotReserve = $pdo->prepare("INSERT IGNORE INTO push_dispatch_logs (tanggal, reminder_key, portal, sent_count, failed_count, details) VALUES (?, ?, ?, 0, 0, 'dispatching')");
    $stmtSlotDone = $pdo->prepare("UPDATE push_dispatch_logs SET sent_count = ?, failed_count = ?, details = ? WHERE tanggal = ? AND reminder_key = ? AND portal = ?");

    $reserveSlot = static function (string $slotTanggal, string $key, string $portal) use ($stmtSlotCheck, $stmtSlotReserve, $forceManualRun): bool {
        if ($forceManualRun) return true;
        $stmtSlotCheck->execute([$slotTanggal, $key, $portal]);
        if ($stmtSlotCheck->fetchColumn()) return false;
        $stmtSlotReserve->execute([$slotTanggal, $key, $portal]);
        return $stmtSlotReserve->rowCount() > 0;
    };

    // 1. Pengingat Waktu Sholat (WIB)
    if (($onlyRule === null || $onlyRule === 'sholat_wib') && notif_is_rule_enabled('sholat_wib')) {
        $sholat = notif_get_sholat_schedule_wib($tanggal);
        $slots = [
            ['key' => 'sholat_dzuhur', 'label' => $sholat['dzuhur_label'], 'jam' => $sholat['dzuhur']],
            ['key' => 'sholat_ashar', 'label' => 'Sholat Ashar', 'jam' => $sholat['ashar']]
        ];
        foreach ($slots as $sl) {
            $slMin = $toMin($sl['jam']);
            $inWindow = ($curMin >= ($slMin - 5) && $curMin <= ($slMin + 45));
            if (!$inWindow && !$forceManualRun) continue;
            if ($forceManualRun && $onlyRule === 'sholat_wib' && $sl['key'] === 'sholat_ashar' && $curMin < ($slMin - 30)) {
                // Saat manual trigger sebelum Ashar, kirim slot Dzuhur atau terdekat saja agar tidak double kirim
                continue;
            }
            if (!$reserveSlot($tanggal, $sl['key'], 'all')) continue;

            $userIds = array_map('intval', $pdo->query("SELECT id FROM users WHERE status = 1 AND role IN ('superadmin','user','guru')")->fetchAll(PDO::FETCH_COLUMN));
            $activeYearSholat = get_active_academic_year();
            $activeYearSholatId = (int)($activeYearSholat['id'] ?? 0);
            if ($activeYearSholatId > 0) {
                $stmtStuSholat = $pdo->prepare("SELECT id FROM students WHERE academic_year_id = ? AND status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')");
                $stmtStuSholat->execute([$activeYearSholatId]);
                $studentIds = array_map('intval', $stmtStuSholat->fetchAll(PDO::FETCH_COLUMN));
            } else {
                $studentIds = array_map('intval', $pdo->query("SELECT id FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')")->fetchAll(PDO::FETCH_COLUMN));
            }

            $sendRes = notif_persist_and_push_campaign([
                'title' => "🕌 Pengingat {$sl['label']} ({$sl['jam']} WIB)",
                'message' => "Sudah memasuki waktu {$sl['label']} pukul {$sl['jam']} WIB. Mari tunaikan ibadah tepat waktu.",
                'link_url' => '',
                'send_modal' => 0,
                'send_push' => 1,
                'push_only' => true,
                'target_group' => 'all',
                'target_mode' => 'all',
                'target_summary' => "Pengingat {$sl['label']} WIB",
                'source_module' => 'eportal',
                'push_portal' => 'all'
            ], $userIds, $studentIds, 'user', 0);

            if (!$forceManualRun) {
                $stmtSlotDone->execute([(int)$sendRes['push_sent'], (int)$sendRes['push_failed'], json_encode($sendRes), $tanggal, $sl['key'], 'all']);
            }
            $results[] = ['rule' => 'sholat_wib', 'slot' => $sl['key'], 'targets' => $sendRes['total_targets'], 'push_sent' => $sendRes['push_sent']];
            if ($forceManualRun) break;
        }
    }

    // 2. Pengingat Pengisian E-Performance (untuk Guru/PTK & Siswa yang belum selesai)
    if (($onlyRule === null || $onlyRule === 'eperformance') && notif_is_rule_enabled('eperformance')) {
        $startHi = substr((string)get_setting('notif_eperf_jam', '08:00') ?: '08:00', 0, 5);
        $inWindow = ($curMin >= $toMin($startHi) && $curMin <= 960);
        if ($inWindow || $forceManualRun) {
            $perfHelperPath = __DIR__ . '/../modules/e-performance/api/scoring_helper.php';
            if (is_file($perfHelperPath)) {
                require_once $perfHelperPath;
            }
            $periode = function_exists('perf_get_active_open_periode')
                ? perf_get_active_open_periode($pdo)
                : $pdo->query("SELECT id, judul, tgl_mulai, tgl_selesai, status FROM perf_periode WHERE status = 'aktif' ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);

            if ($periode) {
                $periodeId = (int)$periode['id'];
                $deadline = !empty($periode['tgl_selesai']) ? " (batas: {$periode['tgl_selesai']})" : '';
                $allPeriodInstrumen = function_exists('perfLoadPeriodInstrumen') ? perfLoadPeriodInstrumen($pdo, $periodeId) : null;

                // 2a. Pengingat untuk Guru / PTK yang belum menyelesaikan seluruh target (diri sendiri / sejawat / kepsek)
                if ($reserveSlot($tanggal, 'eperf_pengisian_' . $periodeId, 'guru')) {
                    $pendingUserIds = [];
                    if (function_exists('perf_get_guru_pending_summary')) {
                        $allGurus = $pdo->query("SELECT id, username, nama_lengkap, tupoksi, jabatan FROM users WHERE role = 'guru' AND status = 1")->fetchAll(PDO::FETCH_ASSOC);
                        foreach ($allGurus as $gu) {
                            $sum = perf_get_guru_pending_summary($pdo, $gu, $periode, $allPeriodInstrumen);
                            if ($sum && !empty($sum['has_pending'])) {
                                $pendingUserIds[] = (int)$gu['id'];
                            }
                        }
                    } else {
                        $stmtPending = $pdo->prepare("
                            SELECT DISTINCT u.id
                            FROM users u
                            JOIN perf_ptk pt ON LOWER(TRIM(pt.niy)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(u.username)) COLLATE utf8mb4_unicode_ci
                            WHERE u.role = 'guru' AND u.status = 1 AND pt.status = 1
                              AND NOT EXISTS (
                                  SELECT 1 FROM perf_penilaian pn
                                  WHERE pn.periode_id = ? AND pn.dinilai_ptk_id = pt.id AND pn.penilai_type = 'diri'
                              )
                        ");
                        $stmtPending->execute([$periodeId]);
                        $pendingUserIds = array_map('intval', $stmtPending->fetchAll(PDO::FETCH_COLUMN));
                    }

                    if (!empty($pendingUserIds)) {
                        $sendRes = notif_persist_and_push_campaign([
                            'title' => '📝 Pengingat Pengisian E-Performance',
                            'message' => "Anda belum menyelesaikan pengisian penilaian E-Performance pada periode \"{$periode['judul']}\"{$deadline}. Mohon segera dilengkapi melalui Portal Guru atau E-Performance.",
                            'link_url' => 'modules/e-performance/',
                            'link_label' => 'Isi E-Performance',
                            'send_modal' => 1,
                            'send_push' => 1,
                            'target_group' => 'user',
                            'target_mode' => 'individual',
                            'target_summary' => count($pendingUserIds) . ' PTK belum mengisi E-Performance',
                            'source_module' => 'e-performance',
                            'push_portal' => 'guru'
                        ], $pendingUserIds, [], 'user', 0);

                        if (!$forceManualRun) {
                            $stmtSlotDone->execute([(int)$sendRes['push_sent'], (int)$sendRes['push_failed'], json_encode($sendRes), $tanggal, 'eperf_pengisian_' . $periodeId, 'guru']);
                        }
                        $results[] = ['rule' => 'eperformance_guru', 'targets' => $sendRes['total_targets'], 'push_sent' => $sendRes['push_sent']];
                    }
                }

                // 2b. Pengingat untuk Siswa yang belum menyelesaikan penilaian guru E-Performance
                if ($reserveSlot($tanggal, 'eperf_pengisian_siswa_' . $periodeId, 'siswa')) {
                    $pendingStudentIds = function_exists('perf_collect_pending_siswa_ids_batch')
                        ? perf_collect_pending_siswa_ids_batch($pdo, $periodeId)
                        : [];

                    if (!empty($pendingStudentIds)) {
                        $sendResSiswa = notif_persist_and_push_campaign([
                            'title' => '📝 Pengingat Penilaian Guru (E-Performance)',
                            'message' => "Anda belum menyelesaikan penilaian guru pada E-Performance periode \"{$periode['judul']}\"{$deadline}. Silakan isi melalui Portal Murid sekarang.",
                            'link_url' => 'siswa/#/dashboard',
                            'link_label' => 'Isi E-Performance',
                            'send_modal' => 1,
                            'send_push' => 1,
                            'target_group' => 'siswa',
                            'target_mode' => 'individual',
                            'target_summary' => count($pendingStudentIds) . ' Siswa belum mengisi E-Performance',
                            'source_module' => 'e-performance',
                            'push_portal' => 'siswa'
                        ], [], $pendingStudentIds, 'user', 0);

                        if (!$forceManualRun) {
                            $stmtSlotDone->execute([(int)$sendResSiswa['push_sent'], (int)$sendResSiswa['push_failed'], json_encode($sendResSiswa), $tanggal, 'eperf_pengisian_siswa_' . $periodeId, 'siswa']);
                        }
                        $results[] = ['rule' => 'eperformance_siswa', 'targets' => $sendResSiswa['total_targets'], 'push_sent' => $sendResSiswa['push_sent']];
                    }
                }
            }
        }
    }

    // 3. Pengingat Pensiun PTK (Bulanan per awal bulan / manual)
    if (($onlyRule === null || $onlyRule === 'pensiun_ptk') && notif_is_rule_enabled('pensiun_ptk')) {
        $monthSlot = date('Y-m-01', strtotime($tanggal));
        if ($reserveSlot($monthSlot, 'pensiun_ptk', 'eportal')) {
            $todayDt = new DateTimeImmutable($tanggal);
            $ptkList = $pdo->query("SELECT id, nama_lengkap, tgl_lahir, tupoksi, kategori_ptk, jabatan, status_guru FROM users WHERE role = 'guru' AND status = 1 AND tgl_lahir IS NOT NULL AND tgl_lahir != '0000-00-00'")->fetchAll(PDO::FETCH_ASSOC);
            $dueNames = [];
            $curYr = (int)$todayDt->format('Y');
            foreach ($ptkList as $ptk) {
                try {
                    $dob = new DateTimeImmutable($ptk['tgl_lahir']);
                } catch (Exception $e) {
                    continue;
                }
                $stRaw = strtoupper(trim((string)($ptk['status_guru'] ?? '')));
                $batas = (strpos($stRaw, 'PTT') !== false || strpos($stRaw, 'PTY') !== false) ? 58 : 60;
                $tglPensiun = $dob->modify('+' . $batas . ' years');
                $tglHMin6 = $tglPensiun->modify('-6 months');
                if ((int)$tglPensiun->format('Y') === $curYr || ($todayDt >= $tglHMin6 && $todayDt <= $tglPensiun)) {
                    $dueNames[] = $ptk['nama_lengkap'] . ' (' . $tglPensiun->format('d/m/Y') . ')';
                }
            }
            if (!empty($dueNames)) {
                $mgrIds = notif_resolve_module_managers('e-academic');
                if (!empty($mgrIds)) {
                    $preview = implode(', ', array_slice($dueNames, 0, 5)) . (count($dueNames) > 5 ? ' +' . (count($dueNames) - 5) . ' lainnya' : '');
                    $sendRes = notif_persist_and_push_campaign([
                        'title' => '📅 Pengingat Pensiun PTK (' . count($dueNames) . ' Orang)',
                        'message' => "Terdapat " . count($dueNames) . " PTK dalam masa H-6 bulan / tahun pensiun {$curYr}: {$preview}.",
                        'link_url' => 'modules/e-academic/#/dashboard',
                        'link_label' => 'Lihat Dashboard PTK',
                        'send_modal' => 1,
                        'send_push' => 1,
                        'target_group' => 'user',
                        'target_mode' => 'individual',
                        'target_summary' => count($mgrIds) . ' Pengelola Akademik',
                        'source_module' => 'e-academic',
                        'push_portal' => 'eportal'
                    ], $mgrIds, [], 'user', 0);

                    if (!$forceManualRun) {
                        $stmtSlotDone->execute([(int)$sendRes['push_sent'], (int)$sendRes['push_failed'], json_encode($sendRes), $monthSlot, 'pensiun_ptk', 'eportal']);
                    }
                    $results[] = ['rule' => 'pensiun_ptk', 'targets' => $sendRes['total_targets'], 'push_sent' => $sendRes['push_sent']];
                }
            }
        }
    }

    return ['ran' => true, 'dispatched' => $results];
}
}
