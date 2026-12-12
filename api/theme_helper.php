<?php
/**
 * Compute consistent hex color shades & RGB components for dynamic module theming.
 */
function theme_compute_shades($hex, $fallback = '#1565C0') {
    $clean = ltrim(trim((string)$hex), '#');
    if (strlen($clean) === 3 && ctype_xdigit($clean)) {
        $clean = $clean[0].$clean[0].$clean[1].$clean[1].$clean[2].$clean[2];
    }
    if (strlen($clean) !== 6 || !ctype_xdigit($clean)) {
        $clean = ltrim($fallback, '#');
    }

    $r = hexdec(substr($clean, 0, 2));
    $g = hexdec(substr($clean, 2, 2));
    $b = hexdec(substr($clean, 4, 2));

    return [
        'base'    => sprintf('#%02x%02x%02x', $r, $g, $b),
        'light'   => sprintf('#%02x%02x%02x', min(255, $r + 28), min(255, $g + 28), min(255, $b + 28)),
        'lighter' => sprintf('#%02x%02x%02x', min(255, $r + 75), min(255, $g + 75), min(255, $b + 75)),
        'dark'    => sprintf('#%02x%02x%02x', max(0, $r - 26), max(0, $g - 26), max(0, $b - 26)),
        'darker'  => sprintf('#%02x%02x%02x', max(0, $r - 48), max(0, $g - 48), max(0, $b - 48)),
        'rgb'     => "{$r}, {$g}, {$b}",
    ];
}

/**
 * Helper to generate dynamic CSS variables & UI theme overrides for all internal modules
 * based on the module's configured `color` in the `modules` table (skips external-link modules).
 */
function get_module_theme_css($moduleSlug, $defaultColor = null) {
    $defaultMap = [
        'e-sarpras'     => '#1565C0',
        'e-absen'       => '#0D47A1',
        'e-academic'    => '#7C3AED',
        'e-curriculum'  => '#7C3AED',
        'e-examination' => '#2563EB',
        'e-graduation'  => '#0F766E',
        'e-performance' => '#059669',
        'e-schedule'    => '#FF8F00',
        'e-xam-card'    => '#2547A8',
        'presence-events' => '#4F46E5',
        'the-alumni'      => '#0D9488',
    ];
    $fallback = $defaultColor ?: ($defaultMap[$moduleSlug] ?? '#1565C0');
    $themeColor = $fallback;

    try {
        if (function_exists('db')) {
            $themeRow = null;
            $stmtTheme = db()->prepare("SELECT color, url_path FROM modules WHERE slug = ? LIMIT 1");
            $stmtTheme->execute([$moduleSlug]);
            $themeRow = $stmtTheme->fetch(PDO::FETCH_ASSOC);

            // Fallback lookup by internal url_path if slug was customized/renamed
            if (!$themeRow) {
                $stmtPath = db()->prepare("
                    SELECT color, url_path
                    FROM modules
                    WHERE url_path LIKE ?
                      AND url_path NOT LIKE 'http://%'
                      AND url_path NOT LIKE 'https://%'
                    LIMIT 1
                ");
                $stmtPath->execute(['%modules/' . $moduleSlug . '%']);
                $themeRow = $stmtPath->fetch(PDO::FETCH_ASSOC);
            }

            if ($themeRow) {
                $urlPath = trim((string)($themeRow['url_path'] ?? ''));
                // Kecualikan modul dengan link eksternal (http:// atau https://)
                if (preg_match('#^https?://#i', $urlPath)) {
                    return '';
                }
                if (!empty($themeRow['color'])) {
                    $themeColor = trim((string)$themeRow['color']);
                }
            }
        }
    } catch (Throwable $e) {}

    $shades = theme_compute_shades($themeColor, $fallback);
    $base    = $shades['base'];
    $light   = $shades['light'];
    $lighter = $shades['lighter'];
    $dark    = $shades['dark'];
    $darker  = $shades['darker'];
    $rgb     = $shades['rgb'];

    return "
    <meta name=\"theme-color\" content=\"{$base}\">
    <style id=\"module-dynamic-theme\">
        :root {
            --primary: {$base} !important;
            --primary-light: {$light} !important;
            --primary-lighter: {$lighter} !important;
            --primary-dark: {$dark} !important;
            --primary-darker: {$darker} !important;
            --primary-rgb: {$rgb} !important;
            --primary-focus: rgba({$rgb}, 0.16) !important;
            --primary-gradient: linear-gradient(135deg, {$base} 0%, {$dark} 100%) !important;
            --shadow-primary: 0 4px 20px rgba({$rgb}, 0.3) !important;

            /* Module-specific token aliases */
            --acad-primary: {$base} !important;
            --acad-primary-hover: {$dark} !important;
            --acad-primary-light: rgba({$rgb}, 0.12) !important;
            --exam-primary: {$base} !important;
            --exam-primary-strong: {$dark} !important;
            --exam-primary-soft: rgba({$rgb}, 0.12) !important;
            --exam-accent: {$base} !important;
        }

        /* Global Loader & All Spinners */
        #globalLoader.global-loader {
            background: var(--bg-white, #ffffff) !important;
        }
        #globalLoader .loader-text {
            color: var(--text-secondary, #475569) !important;
        }
        .loader-spinner .spinner-svg,
        .spinner-svg {
            stroke: {$base} !important;
        }
        .loader-spinner circle,
        .spinner-svg circle {
            stroke: {$base} !important;
        }
        .sp-acc-loading .spinner,
        .ea-acc-loading .spinner,
        .sp-barcode-overlay .sp-spinner {
            border-top-color: {$base} !important;
        }

        /* Module Sidebars (Colored Sidebar Modules) */
        .sp-sidebar,
        .ea-sidebar,
        .ex-sidebar,
        .pf-sidebar,
        .sch-sidebar,
        .grad-app .sp-sidebar,
        .exam-app .sp-sidebar {
            background: linear-gradient(180deg, {$base} 0%, {$dark} 62%, {$darker} 100%) !important;
        }

        /* E-Academic Dark Sidebar Accent */
        .acad-sidebar-logo {
            background: {$base} !important;
        }
        .acad-nav-item.active {
            background: {$base} !important;
            box-shadow: 0 4px 12px rgba({$rgb}, 0.32) !important;
        }
        .acad-user-avatar {
            background: rgba({$rgb}, 0.16) !important;
            color: {$light} !important;
            border-color: {$base} !important;
        }

        /* Primary & Outline Buttons */
        .btn-primary,
        .sp-btn-primary,
        .btn-acad-primary,
        .ex-app .btn-primary,
        .pf-app .btn-primary,
        .ea-acc-btn.primary {
            background: linear-gradient(135deg, {$base} 0%, {$dark} 100%) !important;
            border-color: {$base} !important;
            color: #ffffff !important;
            box-shadow: 0 4px 14px rgba({$rgb}, 0.28) !important;
        }
        .btn-primary:hover,
        .sp-btn-primary:hover,
        .btn-acad-primary:hover,
        .ex-app .btn-primary:hover,
        .pf-app .btn-primary:hover,
        .ea-acc-btn.primary:hover {
            background: linear-gradient(135deg, {$light} 0%, {$base} 100%) !important;
            box-shadow: 0 6px 20px rgba({$rgb}, 0.38) !important;
        }
        .ex-app .btn-outline,
        .pf-app .btn-outline {
            color: {$base} !important;
            border-color: {$base} !important;
        }
        .ex-app .btn-outline:hover,
        .pf-app .btn-outline:hover,
        .ex-btn-icon:hover,
        .pf-btn-icon:hover {
            background: {$base} !important;
            color: #ffffff !important;
        }

        /* Form Focus, Tabs, Pagination & Accents */
        .form-input:focus,
        .form-select:focus,
        .ex-app .form-input:focus,
        .ex-app .form-select:focus,
        .pf-app .form-input:focus,
        .pf-app .form-select:focus {
            border-color: {$base} !important;
            box-shadow: 0 0 0 3px rgba({$rgb}, 0.16) !important;
        }
        .sp-tab.active,
        .ea-tab.active,
        .dash-ptk-tab.active {
            color: {$base} !important;
            border-bottom-color: {$base} !important;
        }
        .sp-tab:hover,
        .ea-tab:hover {
            color: {$base} !important;
            background: rgba({$rgb}, 0.06) !important;
        }
        .table-page-number-btn.active {
            background: {$base} !important;
            border-color: {$base} !important;
            color: #ffffff !important;
        }
        .table-page-number-btn:hover:not(.active):not(:disabled) {
            border-color: {$base} !important;
            color: {$base} !important;
        }
        .grad-year-pill {
            color: {$base} !important;
            background: rgba({$rgb}, 0.1) !important;
        }
        .grad-dashboard-note {
            background: radial-gradient(circle at 92% 12%, rgba({$rgb}, 0.14), transparent 26%), linear-gradient(135deg, #ffffff 0%, #f8fbff 55%, rgba({$rgb}, 0.06) 100%) !important;
        }
        .grad-score-scroll-control input[type=\"range\"],
        input[type=\"checkbox\"],
        input[type=\"radio\"] {
            accent-color: {$base};
        }
        .toast-icon.info,
        .text-primary {
            color: {$base} !important;
        }
    </style>";
}

// Always trigger pending DB auto-migrations even if api/config.php still holds an older target version
if (function_exists('get_setting') && (int) get_setting('db_migration_version', 0) < 32) {
    require_once __DIR__ . '/migration_helper.php';
    if (function_exists('run_auto_migrations')) {
        run_auto_migrations();
    }
}
