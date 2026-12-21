<?php
/**
 * Dynamic PWA Manifest for Guru App
 * Uses school favicon/icon for the install icon
 */
require_once __DIR__ . '/../api/config.php';

$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_icon = get_setting('icon_sekolah', '');

$app_name = get_setting('app_name_guru', 'Portal Guru ' . $school_name);
$app_icon = get_setting('app_icon_guru', $school_icon);
$clean_icon = $app_icon ? ltrim(str_replace('\\', '/', $app_icon), '/') : '';
$icon_ver = $clean_icon ? asset_ver($clean_icon) : asset_ver('assets/icons/icon-192.png');

// Use absolute BASE_URL path + cache-buster version for reliable icon updates in PWA installer
$icon_url = $clean_icon
    ? BASE_URL . $clean_icon . '?v=' . rawurlencode((string)$icon_ver)
    : BASE_URL . 'assets/icons/icon-192.png?v=' . rawurlencode((string)$icon_ver);

$basePath = parse_url(BASE_URL, PHP_URL_PATH) ?: '/';
$basePath = '/' . trim($basePath, '/') . '/';
if ($basePath === '//') $basePath = '/';

header('Content-Type: application/manifest+json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
echo json_encode([
    'name' => $app_name,
    'short_name' => $app_name,
    'description' => $app_name . ' - Jadwal & Jurnal Mengajar',
    'start_url' => './',
    'scope' => './',
    'id' => $basePath . 'guru/',
    'display' => 'standalone',
    'background_color' => '#FFFFFF',
    'theme_color' => '#1565C0',
    'orientation' => 'portrait-primary',
    'icons' => [
        [
            'src' => $icon_url,
            'sizes' => '48x48',
            'type' => 'image/png',
            'purpose' => 'any'
        ],
        [
            'src' => $icon_url,
            'sizes' => '72x72',
            'type' => 'image/png',
            'purpose' => 'any'
        ],
        [
            'src' => $icon_url,
            'sizes' => '96x96',
            'type' => 'image/png',
            'purpose' => 'any'
        ],
        [
            'src' => $icon_url,
            'sizes' => '144x144',
            'type' => 'image/png',
            'purpose' => 'any'
        ],
        [
            'src' => $icon_url,
            'sizes' => '192x192',
            'type' => 'image/png',
            'purpose' => 'any maskable'
        ],
        [
            'src' => $icon_url,
            'sizes' => '512x512',
            'type' => 'image/png',
            'purpose' => 'any maskable'
        ]
    ],
    'categories' => ['education', 'productivity'],
    'screenshots' => [],
    'prefer_related_applications' => false
], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
