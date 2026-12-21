<?php
/**
 * Dynamic PWA Manifest for Root E-Portal
 * Automatically reflects updated school name & icon without reinstalling stale static manifest
 */
require_once __DIR__ . '/api/config.php';

$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_icon = get_setting('icon_sekolah', '');
$clean_icon = $school_icon ? ltrim(str_replace('\\', '/', $school_icon), '/') : '';
$icon_ver = $clean_icon ? asset_ver($clean_icon) : asset_ver('assets/icons/icon-192.png');
$icon_url = $clean_icon
    ? (BASE_URL . $clean_icon . '?v=' . rawurlencode((string)$icon_ver))
    : (BASE_URL . 'assets/icons/icon-192.png?v=' . rawurlencode((string)$icon_ver));

header('Content-Type: application/manifest+json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

echo json_encode([
    'name' => 'E-Portal - ' . $school_name,
    'short_name' => 'E-Portal',
    'description' => 'Portal Digital Sekolah Terpadu',
    'start_url' => '.',
    'scope' => '.',
    'display' => 'standalone',
    'background_color' => '#FFFFFF',
    'theme_color' => '#1565C0',
    'orientation' => 'portrait-primary',
    'icons' => [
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
    'categories' => ['education', 'productivity']
], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
