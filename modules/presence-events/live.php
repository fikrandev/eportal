<?php
/**
 * Presence Events (THE EVENTS) — Layar Rekapitulasi Kehadiran Fullscreen (Real-Time Display)
 */
require_once __DIR__ . '/../../api/config.php';
require_once __DIR__ . '/api/schema_helper.php';
pe_ensure_schema(db());

$eventId = (int)($_GET['event_id'] ?? 0);
$school_name = get_setting('nama_sekolah', 'E-Portal');
$school_icon = get_setting('icon_sekolah', '');
$school_icon_url = $school_icon ? BASE_URL . ltrim(str_replace('\\', '/', $school_icon), '/') : '';
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>LIVE Attendance — THE EVENTS</title>
    <?php if ($school_icon_url): ?>
    <link rel="icon" href="<?php echo htmlspecialchars($school_icon_url, ENT_QUOTES, 'UTF-8'); ?>">
    <?php endif; ?>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Outfit:wght@600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
    <style>
        :root {
            --bg-base: #050816;
            --bg-elev: rgba(15, 23, 42, 0.68);
            --bg-elev-strong: rgba(15, 23, 42, 0.86);
            --border-subtle: rgba(148, 163, 184, 0.14);
            --border-bright: rgba(148, 163, 184, 0.28);
            --text-main: #f8fafc;
            --text-muted: #94a3b8;
            --accent-emerald: #34d399;
            --accent-cyan: #38bdf8;
            --accent-indigo: #818cf8;
            --accent-amber: #fbbf24;
            --accent-rose: #fb7185;
        }

        * { box-sizing: border-box; margin: 0; padding: 0; }

        html, body {
            min-height: 100vh;
            background: var(--bg-base);
            color: var(--text-main);
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
            overflow-x: hidden;
            -webkit-font-smoothing: antialiased;
        }

        /* Ambient Stage Backdrop */
        .stage-bg {
            position: fixed;
            inset: 0;
            z-index: 0;
            pointer-events: none;
            overflow: hidden;
            background:
                radial-gradient(ellipse 80% 55% at 15% -10%, rgba(99, 102, 241, 0.26), transparent 65%),
                radial-gradient(ellipse 65% 50% at 88% 5%, rgba(16, 185, 129, 0.18), transparent 60%),
                radial-gradient(ellipse 70% 55% at 50% 108%, rgba(56, 189, 248, 0.16), transparent 60%),
                linear-gradient(170deg, #050816 0%, #0b1124 52%, #060a18 100%);
        }
        .stage-bg::after {
            content: '';
            position: absolute;
            inset: 0;
            background-image:
                linear-gradient(rgba(148, 163, 184, 0.04) 1px, transparent 1px),
                linear-gradient(90deg, rgba(148, 163, 184, 0.04) 1px, transparent 1px);
            background-size: 48px 48px;
            mask-image: radial-gradient(ellipse 85% 75% at 50% 35%, #000 30%, transparent 100%);
        }
        .orb {
            position: absolute;
            border-radius: 50%;
            filter: blur(90px);
            opacity: 0.32;
            animation: floatOrb 18s ease-in-out infinite alternate;
        }
        .orb-1 { width: 420px; height: 420px; background: #4f46e5; top: -140px; left: -100px; }
        .orb-2 { width: 380px; height: 380px; background: #059669; top: 18%; right: -120px; animation-delay: -6s; }
        .orb-3 { width: 360px; height: 360px; background: #0284c7; bottom: -140px; left: 32%; animation-delay: -11s; }
        @keyframes floatOrb {
            0%   { transform: translate(0, 0) scale(1); }
            100% { transform: translate(28px, -22px) scale(1.08); }
        }

        .app-shell {
            position: relative;
            z-index: 1;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            max-width: 1920px;
            margin: 0 auto;
        }

        /* Header */
        .topbar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            padding: 18px 28px;
            border-bottom: 1px solid var(--border-subtle);
            background: rgba(7, 11, 26, 0.62);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
        }
        .brand-wrap {
            display: flex;
            align-items: center;
            gap: 16px;
            min-width: 0;
            flex: 1;
        }
        .school-logo-box {
            width: 54px;
            height: 54px;
            border-radius: 16px;
            background: linear-gradient(145deg, rgba(255,255,255,0.12), rgba(255,255,255,0.03));
            border: 1px solid rgba(255,255,255,0.16);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255,255,255,0.2);
            overflow: hidden;
            padding: 6px;
        }
        .school-logo-box img {
            width: 100%;
            height: 100%;
            object-fit: contain;
        }
        .school-logo-fallback {
            font-family: 'Outfit', sans-serif;
            font-weight: 900;
            font-size: 1.3rem;
            background: linear-gradient(135deg, #38bdf8, #818cf8);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        .title-group { min-width: 0; }
        .live-eyebrow {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            margin-bottom: 5px;
        }
        .live-pill {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(16, 185, 129, 0.16);
            border: 1px solid rgba(52, 211, 153, 0.42);
            color: #6ee7b7;
            font-size: 0.7rem;
            font-weight: 800;
            letter-spacing: 0.1em;
            text-transform: uppercase;
        }
        .live-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #34d399;
            box-shadow: 0 0 10px #34d399;
            animation: livePulse 1.6s ease-in-out infinite;
        }
        @keyframes livePulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50%      { opacity: 0.4; transform: scale(1.35); }
        }
        .org-tag {
            font-size: 0.74rem;
            font-weight: 700;
            color: var(--text-muted);
            letter-spacing: 0.06em;
            text-transform: uppercase;
        }
        .event-title {
            font-family: 'Outfit', sans-serif;
            font-size: clamp(1.3rem, 2.35vw, 2.15rem);
            font-weight: 900;
            line-height: 1.12;
            letter-spacing: -0.01em;
            background: linear-gradient(100deg, #ffffff 0%, #e0f2fe 58%, #a5f3fc 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .meta-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-top: 6px;
        }
        .meta-chip {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.06);
            border: 1px solid rgba(255, 255, 255, 0.1);
            font-size: 0.76rem;
            font-weight: 600;
            color: #cbd5e1;
        }

        /* Header Controls & Clock */
        .header-right {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }
        .clock-box {
            display: flex;
            align-items: baseline;
            gap: 6px;
            padding: 8px 16px;
            border-radius: 14px;
            background: rgba(15, 23, 42, 0.8);
            border: 1px solid rgba(56, 189, 248, 0.25);
            box-shadow: inset 0 1px 0 rgba(255,255,255,0.08);
        }
        .clock-time {
            font-family: 'JetBrains Mono', monospace;
            font-size: clamp(1.05rem, 1.5vw, 1.35rem);
            font-weight: 800;
            color: #f8fafc;
            letter-spacing: 0.03em;
        }
        .clock-tz {
            font-size: 0.72rem;
            font-weight: 800;
            color: #38bdf8;
            letter-spacing: 0.08em;
        }
        .ctrl-select, .ctrl-btn {
            height: 42px;
            background: rgba(255, 255, 255, 0.07);
            color: #f8fafc;
            border: 1px solid rgba(255, 255, 255, 0.14);
            border-radius: 12px;
            padding: 0 14px;
            font-family: 'Inter', sans-serif;
            font-weight: 700;
            font-size: 0.8rem;
            cursor: pointer;
            transition: all 0.2s ease;
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .ctrl-select { max-width: 230px; }
        .ctrl-select:hover, .ctrl-btn:hover {
            background: rgba(255, 255, 255, 0.14);
            border-color: rgba(255, 255, 255, 0.28);
            transform: translateY(-1px);
        }
        .ctrl-btn.active {
            background: rgba(16, 185, 129, 0.2);
            border-color: rgba(52, 211, 153, 0.5);
            color: #6ee7b7;
        }
        .ctrl-select option { background: #0f172a; color: #f8fafc; }

        /* Hero KPI Strip */
        .kpi-strip {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(260px, 1.15fr);
            gap: 16px;
            padding: 18px 28px 6px;
        }
        .kpi-card {
            position: relative;
            overflow: hidden;
            border-radius: 20px;
            padding: 18px 22px;
            background: var(--bg-elev);
            border: 1px solid var(--border-subtle);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
            box-shadow: 0 14px 34px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255,255,255,0.06);
        }
        .kpi-card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 20px;
            right: 20px;
            height: 2px;
            border-radius: 2px;
            opacity: 0.85;
        }
        .kpi-card.kpi-total::before  { background: linear-gradient(90deg, transparent, #818cf8, transparent); }
        .kpi-card.kpi-hadir::before  { background: linear-gradient(90deg, transparent, #34d399, transparent); }
        .kpi-card.kpi-belum::before  { background: linear-gradient(90deg, transparent, #fb7185, transparent); }
        .kpi-card.kpi-rate::before   { background: linear-gradient(90deg, transparent, #38bdf8, #34d399, transparent); }

        .kpi-meta { min-width: 0; }
        .kpi-label {
            font-size: 0.74rem;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            color: var(--text-muted);
        }
        .kpi-val {
            font-family: 'Outfit', sans-serif;
            font-size: clamp(2rem, 3.1vw, 3rem);
            font-weight: 900;
            line-height: 1.05;
            margin-top: 4px;
            letter-spacing: -0.02em;
        }
        .kpi-sub {
            font-size: 0.74rem;
            color: #64748b;
            font-weight: 600;
            margin-top: 3px;
        }
        .kpi-icon {
            width: 50px;
            height: 50px;
            border-radius: 15px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 1.35rem;
            flex-shrink: 0;
        }
        .kpi-total .kpi-icon { background: rgba(129, 140, 248, 0.14); border: 1px solid rgba(129, 140, 248, 0.28); color: #a5b4fc; }
        .kpi-hadir .kpi-icon { background: rgba(52, 211, 153, 0.14); border: 1px solid rgba(52, 211, 153, 0.32); color: #6ee7b7; }
        .kpi-belum .kpi-icon { background: rgba(251, 113, 133, 0.14); border: 1px solid rgba(251, 113, 133, 0.28); color: #fda4af; }
        .kpi-hadir .kpi-val  { color: #34d399; text-shadow: 0 0 28px rgba(52, 211, 153, 0.32); }
        .kpi-belum .kpi-val  { color: #fda4af; }

        /* Circular SVG Donut Gauge */
        .donut-wrap {
            position: relative;
            width: 72px;
            height: 72px;
            flex-shrink: 0;
        }
        .donut-svg {
            width: 72px;
            height: 72px;
            transform: rotate(-90deg);
        }
        .donut-track {
            fill: none;
            stroke: rgba(148, 163, 184, 0.16);
            stroke-width: 7;
        }
        .donut-fill {
            fill: none;
            stroke: url(#donutGrad);
            stroke-width: 7;
            stroke-linecap: round;
            stroke-dasharray: 188.495;
            stroke-dashoffset: 188.495;
            transition: stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1);
            filter: drop-shadow(0 0 6px rgba(52, 211, 153, 0.45));
        }
        .donut-center {
            position: absolute;
            inset: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: 'Outfit', sans-serif;
            font-size: 0.85rem;
            font-weight: 800;
            color: #e0f2fe;
        }
        .kpi-rate .kpi-val {
            background: linear-gradient(120deg, #38bdf8, #34d399);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }

        /* Main Stage 2-Column Layout */
        .stage-main {
            flex: 1;
            display: grid;
            grid-template-columns: minmax(0, 1fr) 390px;
            gap: 20px;
            padding: 16px 28px 22px;
            align-items: start;
        }

        .panel-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            margin-bottom: 12px;
        }
        .panel-title {
            font-family: 'Outfit', sans-serif;
            font-size: 0.92rem;
            font-weight: 800;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            color: #cbd5e1;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .panel-title .bar {
            width: 4px;
            height: 16px;
            border-radius: 4px;
            background: linear-gradient(180deg, #38bdf8, #34d399);
        }
        .panel-badge {
            font-size: 0.72rem;
            font-weight: 700;
            padding: 4px 10px;
            border-radius: 999px;
            background: rgba(255, 255, 255, 0.06);
            border: 1px solid var(--border-subtle);
            color: var(--text-muted);
        }

        /* Unit Grid Cards */
        .unit-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(245px, 1fr));
            gap: 16px;
        }
        .unit-card {
            position: relative;
            border-radius: 20px;
            padding: 18px 18px 16px;
            background: linear-gradient(160deg, rgba(20, 30, 56, 0.84) 0%, rgba(11, 17, 36, 0.86) 100%);
            border: 1px solid var(--border-subtle);
            backdrop-filter: blur(14px);
            -webkit-backdrop-filter: blur(14px);
            box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.07);
            transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.35s ease, box-shadow 0.35s ease;
            overflow: hidden;
        }
        .unit-card:hover {
            border-color: rgba(148, 163, 184, 0.28);
            transform: translateY(-2px);
        }
        .unit-card.complete {
            border-color: rgba(251, 191, 36, 0.42);
            background: linear-gradient(160deg, rgba(30, 36, 52, 0.86) 0%, rgba(14, 24, 34, 0.9) 100%);
        }
        .unit-card.bump {
            transform: translateY(-4px) scale(1.025);
            border-color: rgba(52, 211, 153, 0.85);
            box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.25), 0 18px 42px rgba(16, 185, 129, 0.32);
        }
        .unit-top {
            display: flex;
            align-items: flex-start;
            justify-content: space-between;
            gap: 10px;
            margin-bottom: 14px;
        }
        .unit-name {
            font-family: 'Outfit', sans-serif;
            font-size: 1.02rem;
            font-weight: 800;
            color: #f8fafc;
            line-height: 1.25;
            letter-spacing: 0.01em;
            text-transform: uppercase;
        }
        .unit-pct-pill {
            flex-shrink: 0;
            padding: 3px 9px;
            border-radius: 999px;
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.72rem;
            font-weight: 800;
            background: rgba(56, 189, 248, 0.14);
            border: 1px solid rgba(56, 189, 248, 0.3);
            color: #7dd3fc;
        }
        .unit-card.complete .unit-pct-pill {
            background: rgba(251, 191, 36, 0.18);
            border-color: rgba(251, 191, 36, 0.48);
            color: #fde68a;
        }
        .unit-metrics {
            display: grid;
            grid-template-columns: 1fr 1px 1fr;
            align-items: center;
            gap: 10px;
            padding: 10px 0 14px;
        }
        .unit-divider {
            height: 44px;
            background: linear-gradient(180deg, transparent, rgba(148, 163, 184, 0.22), transparent);
        }
        .metric-col { text-align: center; }
        .metric-lbl {
            font-size: 0.66rem;
            font-weight: 700;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            color: var(--text-muted);
        }
        .metric-num {
            font-family: 'Outfit', sans-serif;
            font-size: clamp(2rem, 2.7vw, 2.65rem);
            font-weight: 900;
            line-height: 1.08;
            margin-top: 2px;
        }
        .metric-num.undangan { color: #e2e8f0; }
        .metric-num.hadir {
            color: #34d399;
            text-shadow: 0 0 22px rgba(52, 211, 153, 0.28);
        }
        .unit-progress-track {
            height: 7px;
            border-radius: 999px;
            background: rgba(148, 163, 184, 0.14);
            overflow: hidden;
        }
        .unit-progress-bar {
            height: 100%;
            border-radius: 999px;
            background: linear-gradient(90deg, #38bdf8, #34d399);
            transition: width 0.65s cubic-bezier(0.22, 1, 0.36, 1);
            box-shadow: 0 0 12px rgba(52, 211, 153, 0.45);
        }
        .unit-card.complete .unit-progress-bar {
            background: linear-gradient(90deg, #34d399, #fbbf24);
            box-shadow: 0 0 14px rgba(251, 191, 36, 0.5);
        }
        .unit-foot {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-top: 8px;
            font-size: 0.72rem;
            font-weight: 600;
            color: var(--text-muted);
        }

        /* Right Sidebar: Spotlight + Live Feed */
        .feed-column {
            display: flex;
            flex-direction: column;
            gap: 14px;
            position: sticky;
            top: 18px;
        }
        .spotlight-card {
            position: relative;
            border-radius: 22px;
            padding: 20px;
            background: linear-gradient(150deg, rgba(16, 185, 129, 0.16) 0%, rgba(15, 23, 42, 0.88) 48%, rgba(79, 70, 229, 0.18) 100%);
            border: 1px solid rgba(52, 211, 153, 0.36);
            box-shadow: 0 18px 44px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255,255,255,0.12);
            overflow: hidden;
        }
        .spotlight-card.flash {
            animation: spotlightFlash 0.9s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @keyframes spotlightFlash {
            0%   { transform: scale(0.97); box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.65); }
            45%  { transform: scale(1.015); box-shadow: 0 0 0 10px rgba(52, 211, 153, 0); }
            100% { transform: scale(1); }
        }
        .spot-kicker {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 14px;
        }
        .spot-tag {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            font-size: 0.68rem;
            font-weight: 800;
            letter-spacing: 0.12em;
            text-transform: uppercase;
            color: #6ee7b7;
        }
        .spot-time {
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.74rem;
            font-weight: 700;
            color: #cbd5e1;
            background: rgba(15, 23, 42, 0.65);
            border: 1px solid rgba(255,255,255,0.1);
            padding: 3px 8px;
            border-radius: 8px;
        }
        .spot-body {
            display: flex;
            align-items: center;
            gap: 14px;
        }
        .avatar-lg {
            width: 56px;
            height: 56px;
            border-radius: 18px;
            background: linear-gradient(135deg, #10b981, #0284c7);
            color: #fff;
            font-family: 'Outfit', sans-serif;
            font-size: 1.25rem;
            font-weight: 900;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            box-shadow: 0 10px 24px rgba(16, 185, 129, 0.35);
        }
        .spot-info { min-width: 0; flex: 1; }
        .spot-name {
            font-family: 'Outfit', sans-serif;
            font-size: 1.18rem;
            font-weight: 900;
            color: #ffffff;
            line-height: 1.2;
            word-break: break-word;
        }
        .spot-role {
            font-size: 0.78rem;
            color: #cbd5e1;
            margin-top: 3px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .spot-badges {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-top: 10px;
        }
        .pill-unit {
            font-size: 0.72rem;
            font-weight: 700;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(56, 189, 248, 0.16);
            border: 1px solid rgba(56, 189, 248, 0.32);
            color: #bae6fd;
        }
        .pill-scan {
            font-size: 0.72rem;
            font-weight: 800;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(251, 191, 36, 0.18);
            border: 1px solid rgba(251, 191, 36, 0.4);
            color: #fde68a;
        }

        /* Recent Arrivals List */
        .feed-card {
            border-radius: 22px;
            padding: 16px;
            background: var(--bg-elev);
            border: 1px solid var(--border-subtle);
            backdrop-filter: blur(16px);
            -webkit-backdrop-filter: blur(16px);
            box-shadow: 0 14px 34px rgba(0, 0, 0, 0.28);
        }
        .feed-list {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .feed-item {
            display: flex;
            align-items: center;
            gap: 11px;
            padding: 10px 12px;
            border-radius: 14px;
            background: rgba(255, 255, 255, 0.035);
            border: 1px solid rgba(255, 255, 255, 0.06);
            transition: background 0.2s ease;
        }
        .feed-item:first-child {
            background: rgba(52, 211, 153, 0.07);
            border-color: rgba(52, 211, 153, 0.18);
        }
        .avatar-sm {
            width: 36px;
            height: 36px;
            border-radius: 11px;
            background: linear-gradient(135deg, rgba(99, 102, 241, 0.45), rgba(14, 165, 233, 0.45));
            border: 1px solid rgba(255,255,255,0.14);
            color: #f8fafc;
            font-family: 'Outfit', sans-serif;
            font-size: 0.8rem;
            font-weight: 800;
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }
        .feed-text { min-width: 0; flex: 1; }
        .feed-name {
            font-size: 0.84rem;
            font-weight: 700;
            color: #f1f5f9;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .feed-sub {
            font-size: 0.72rem;
            color: var(--text-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            margin-top: 1px;
        }
        .feed-right {
            text-align: right;
            flex-shrink: 0;
        }
        .feed-time {
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.72rem;
            font-weight: 700;
            color: #6ee7b7;
        }
        .feed-quota {
            font-size: 0.66rem;
            font-weight: 800;
            color: #fde68a;
            margin-top: 2px;
        }
        .empty-state {
            text-align: center;
            padding: 36px 20px;
            color: var(--text-muted);
            font-size: 0.88rem;
            border-radius: 18px;
            border: 1px dashed rgba(148, 163, 184, 0.22);
            background: rgba(15, 23, 42, 0.35);
        }

        /* Footer */
        .statusbar {
            padding: 10px 28px;
            border-top: 1px solid var(--border-subtle);
            background: rgba(7, 11, 26, 0.72);
            backdrop-filter: blur(14px);
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            font-size: 0.76rem;
            color: var(--text-muted);
        }
        .status-left {
            display: flex;
            align-items: center;
            gap: 10px;
        }
        .kbd-hint {
            padding: 2px 6px;
            border-radius: 5px;
            background: rgba(255,255,255,0.08);
            border: 1px solid rgba(255,255,255,0.14);
            font-family: 'JetBrains Mono', monospace;
            font-size: 0.68rem;
            color: #cbd5e1;
        }

        /* Responsive & Auto-Fit Fullscreen TV Display */
        @media (min-width: 1121px) {
            html, body {
                height: 100vh;
                overflow: hidden;
            }
            .app-shell {
                height: 100vh;
                max-height: 100vh;
                overflow: hidden;
            }
            .topbar { padding: 11px 22px; gap: 12px; flex-shrink: 0; }
            .school-logo-box { width: 44px; height: 44px; border-radius: 13px; }
            .event-title { font-size: clamp(1.15rem, 1.9vw, 1.75rem); }
            .kpi-strip { padding: 12px 22px 6px; gap: 14px; flex-shrink: 0; }
            .kpi-card { padding: 14px 20px; border-radius: 18px; }
            .kpi-label { font-size: 0.84rem; letter-spacing: 0.09em; }
            .kpi-val {
                font-size: clamp(2.4rem, 3.6vw, 3.75rem);
                line-height: 1.02;
                font-variant-numeric: tabular-nums;
            }
            .kpi-sub { font-size: 0.8rem; }
            .kpi-icon { width: 48px; height: 48px; border-radius: 14px; font-size: 1.3rem; }
            .donut-wrap, .donut-svg { width: 72px; height: 72px; }
            .donut-center { font-size: 1rem; font-variant-numeric: tabular-nums; }
            .stage-main {
                flex: 1;
                min-height: 0;
                overflow: hidden;
                padding: 10px 22px 12px;
                gap: 16px;
                align-items: stretch;
                grid-template-columns: minmax(0, 1fr) 350px;
            }
            .units-section {
                display: flex;
                flex-direction: column;
                min-height: 0;
                height: 100%;
                overflow: hidden;
            }
            .unit-grid {
                flex: 1;
                min-height: 0;
                height: 100%;
                overflow: hidden;
                gap: 12px;
                align-content: stretch;
            }
            .unit-card {
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                min-height: 0;
                padding: 14px 18px;
                border-radius: 18px;
            }
            .unit-top { margin-bottom: 6px; gap: 10px; align-items: center; }
            .unit-name {
                font-size: clamp(0.98rem, 1.12vw, 1.28rem);
                line-height: 1.2;
            }
            .unit-pct-pill {
                font-size: clamp(0.86rem, 0.96vw, 1.08rem);
                padding: 4px 12px;
                font-variant-numeric: tabular-nums;
            }
            .unit-metrics {
                flex: 1;
                display: grid;
                grid-template-columns: 1fr 1px 1fr;
                align-items: center;
                gap: 12px;
                padding: 4px 0;
            }
            .unit-divider { height: clamp(54px, 7vh, 92px); }
            .metric-lbl {
                font-size: clamp(0.76rem, 0.85vw, 0.95rem);
                letter-spacing: 0.1em;
                margin-bottom: 2px;
            }
            .metric-num {
                font-size: clamp(3.1rem, 4.9vw, 5.5rem);
                line-height: 1;
                margin-top: 2px;
                font-variant-numeric: tabular-nums;
            }
            .unit-progress-track { height: 10px; }
            .unit-foot {
                margin-top: 8px;
                font-size: clamp(0.8rem, 0.9vw, 0.98rem);
                font-variant-numeric: tabular-nums;
            }

            .unit-grid.density-compact { gap: 10px; }
            .unit-grid.density-compact .unit-card { padding: 11px 14px; border-radius: 15px; }
            .unit-grid.density-compact .unit-top { margin-bottom: 4px; }
            .unit-grid.density-compact .unit-name { font-size: clamp(0.86rem, 0.98vw, 1.08rem); line-height: 1.16; }
            .unit-grid.density-compact .unit-pct-pill { font-size: 0.82rem; padding: 3px 9px; }
            .unit-grid.density-compact .unit-metrics { padding: 2px 0; }
            .unit-grid.density-compact .metric-lbl { font-size: 0.72rem; }
            .unit-grid.density-compact .metric-num { font-size: clamp(2.25rem, 3.2vw, 3.5rem); }
            .unit-grid.density-compact .unit-divider { height: 46px; }
            .unit-grid.density-compact .unit-progress-track { height: 8px; }
            .unit-grid.density-compact .unit-foot { margin-top: 6px; font-size: 0.76rem; }

            .unit-grid.density-dense { gap: 8px; }
            .unit-grid.density-dense .unit-card { padding: 8px 11px; border-radius: 12px; }
            .unit-grid.density-dense .unit-top { margin-bottom: 3px; gap: 6px; }
            .unit-grid.density-dense .unit-name { font-size: 0.76rem; line-height: 1.12; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
            .unit-grid.density-dense .unit-pct-pill { font-size: 0.7rem; padding: 2px 7px; }
            .unit-grid.density-dense .unit-metrics { padding: 2px 0; gap: 6px; }
            .unit-grid.density-dense .metric-lbl { font-size: 0.62rem; }
            .unit-grid.density-dense .metric-num { font-size: clamp(1.65rem, 2.2vw, 2.45rem); }
            .unit-grid.density-dense .unit-divider { height: 34px; }
            .unit-grid.density-dense .unit-progress-track { height: 6px; }
            .unit-grid.density-dense .unit-foot { margin-top: 4px; font-size: 0.66rem; }

            .unit-grid.density-ultra { gap: 6px; }
            .unit-grid.density-ultra .unit-card { padding: 6px 8px; border-radius: 10px; }
            .unit-grid.density-ultra .unit-top { margin-bottom: 2px; gap: 4px; }
            .unit-grid.density-ultra .unit-name { font-size: 0.66rem; line-height: 1.08; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .unit-grid.density-ultra .unit-pct-pill { font-size: 0.6rem; padding: 1px 6px; }
            .unit-grid.density-ultra .unit-metrics { padding: 1px 0 2px; gap: 4px; }
            .unit-grid.density-ultra .metric-lbl { font-size: 0.54rem; letter-spacing: 0.04em; }
            .unit-grid.density-ultra .metric-num { font-size: clamp(1.2rem, 1.55vw, 1.7rem); margin-top: 0; }
            .unit-grid.density-ultra .unit-divider { height: 24px; }
            .unit-grid.density-ultra .unit-progress-track { height: 5px; }
            .unit-grid.density-ultra .unit-foot { display: none; }

            .feed-column {
                position: static;
                height: 100%;
                min-height: 0;
                overflow: hidden;
                gap: 10px;
            }
            .spotlight-card { padding: 14px 16px; border-radius: 18px; flex-shrink: 0; }
            .spot-name { font-size: 1.32rem; }
            .feed-card {
                flex: 1;
                min-height: 0;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                padding: 12px 14px;
                border-radius: 18px;
            }
            .feed-list {
                flex: 1;
                min-height: 0;
                overflow-y: auto;
                gap: 6px;
            }
            .feed-item { padding: 8px 10px; }
            .feed-name { font-size: 0.9rem; }
            .feed-time { font-size: 0.78rem; font-variant-numeric: tabular-nums; }
            .statusbar { padding: 7px 22px; flex-shrink: 0; }
        }
        @media (max-width: 1120px) {
            .kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .stage-main { grid-template-columns: 1fr; }
            .feed-column { position: static; }
        }
        @media (max-width: 640px) {
            .topbar, .kpi-strip, .stage-main, .statusbar { padding-left: 16px; padding-right: 16px; }
            .event-title { white-space: normal; }
            .kpi-strip { gap: 10px; }
            .kpi-card { padding: 14px 16px; }
            .unit-grid { grid-template-columns: 1fr; }
        }
    </style>
</head>
<body>
    <div class="stage-bg" aria-hidden="true">
        <div class="orb orb-1"></div>
        <div class="orb orb-2"></div>
        <div class="orb orb-3"></div>
    </div>

    <div class="app-shell">
        <!-- HEADER -->
        <header class="topbar">
            <div class="brand-wrap">
                <div class="school-logo-box">
                    <?php if ($school_icon_url): ?>
                        <img src="<?php echo htmlspecialchars($school_icon_url, ENT_QUOTES, 'UTF-8'); ?>" alt="Logo">
                    <?php else: ?>
                        <span class="school-logo-fallback">EV</span>
                    <?php endif; ?>
                </div>
                <div class="title-group">
                    <div class="live-eyebrow">
                        <span class="live-pill"><span class="live-dot"></span>LIVE ATTENDANCE</span>
                        <span class="org-tag" id="evOrg"><?php echo htmlspecialchars($school_name, ENT_QUOTES, 'UTF-8'); ?></span>
                    </div>
                    <h1 class="event-title" id="evTitle">REKAPITULASI KEHADIRAN</h1>
                    <div class="meta-row" id="evMeta">
                        <span class="meta-chip">⏳ Memuat data acara real-time...</span>
                    </div>
                </div>
            </div>

            <div class="header-right">
                <div class="clock-box" title="Waktu Server">
                    <span class="clock-time" id="clockText">--:--:--</span>
                    <span class="clock-tz">WIB</span>
                </div>
                <select id="liveEventSelect" class="ctrl-select" onchange="LiveApp.changeEvent(this.value)" aria-label="Pilih Acara"></select>
                <button type="button" id="btnSound" class="ctrl-btn" onclick="LiveApp.toggleSound()" title="Nyalakan/Matikan suara notifikasi saat tamu check-in">🔇 Suara</button>
                <button type="button" id="btnFullscreen" class="ctrl-btn" onclick="LiveApp.toggleFullscreen()">⛶ Fullscreen</button>
            </div>
        </header>

        <!-- KPI STRIP -->
        <section class="kpi-strip">
            <div class="kpi-card kpi-total">
                <div class="kpi-meta">
                    <div class="kpi-label">Total Undangan</div>
                    <div class="kpi-val" id="totUndangan">0</div>
                    <div class="kpi-sub">Total kuota peserta</div>
                </div>
                <div class="kpi-icon" aria-hidden="true">🎫</div>
            </div>

            <div class="kpi-card kpi-hadir">
                <div class="kpi-meta">
                    <div class="kpi-label">Total Hadir</div>
                    <div class="kpi-val" id="totHadir">0</div>
                    <div class="kpi-sub">Sudah melakukan scan QR</div>
                </div>
                <div class="kpi-icon" aria-hidden="true">✅</div>
            </div>

            <div class="kpi-card kpi-belum">
                <div class="kpi-meta">
                    <div class="kpi-label">Belum Hadir</div>
                    <div class="kpi-val" id="totBelum">0</div>
                    <div class="kpi-sub">Menunggu kedatangan</div>
                </div>
                <div class="kpi-icon" aria-hidden="true">⏳</div>
            </div>

            <div class="kpi-card kpi-rate">
                <div class="kpi-meta">
                    <div class="kpi-label">Tingkat Kehadiran</div>
                    <div class="kpi-val" id="totPct">0%</div>
                    <div class="kpi-sub" id="totRatioSub">0 dari 0 kuota hadir</div>
                </div>
                <div class="donut-wrap" aria-hidden="true">
                    <svg class="donut-svg" viewBox="0 0 72 72">
                        <defs>
                            <linearGradient id="donutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stop-color="#38bdf8"/>
                                <stop offset="100%" stop-color="#34d399"/>
                            </linearGradient>
                        </defs>
                        <circle class="donut-track" cx="36" cy="36" r="30"/>
                        <circle class="donut-fill" id="donutCircle" cx="36" cy="36" r="30"/>
                    </svg>
                    <div class="donut-center" id="donutPct">0%</div>
                </div>
            </div>
        </section>

        <!-- MAIN STAGE -->
        <main class="stage-main">
            <!-- Left: Unit Cards -->
            <section class="units-section">
                <div class="panel-header">
                    <div class="panel-title"><span class="bar"></span>Rekapitulasi Kehadiran Per Unit</div>
                    <div class="panel-badge" id="unitCountBadge">0 Unit</div>
                </div>
                <div class="unit-grid" id="unitGrid">
                    <div class="empty-state" style="grid-column:1/-1;">Memuat data rekapitulasi unit...</div>
                </div>
            </section>

            <!-- Right: Spotlight + Live Feed -->
            <aside class="feed-column">
                <div class="panel-header" style="margin-bottom:0;">
                    <div class="panel-title"><span class="bar"></span>Kedatangan Terbaru</div>
                    <div class="panel-badge">Real-Time</div>
                </div>

                <div class="spotlight-card" id="spotlightCard">
                    <div class="spot-kicker">
                        <span class="spot-tag"><span class="live-dot"></span>Selamat Datang</span>
                        <span class="spot-time" id="spotTime">--:--:--</span>
                    </div>
                    <div class="spot-body" id="spotlightBody">
                        <div class="avatar-lg">✨</div>
                        <div class="spot-info">
                            <div class="spot-name" style="font-size:1rem;color:#cbd5e1;">Menunggu Tamu Hadir</div>
                            <div class="spot-role">Arahkan QR Code undangan ke scanner panitia</div>
                        </div>
                    </div>
                </div>

                <div class="feed-card">
                    <div class="panel-header" style="margin-bottom:10px;">
                        <div class="panel-title" style="font-size:0.78rem;letter-spacing:0.08em;color:#94a3b8;">Riwayat Check-In Terakhir</div>
                        <span style="font-size:0.7rem;color:#64748b;font-weight:700;" id="feedCount">0 tamu</span>
                    </div>
                    <div class="feed-list" id="recentList">
                        <div class="empty-state" style="padding:20px 14px;font-size:0.8rem;">Belum ada tamu yang melakukan scan QR.</div>
                    </div>
                </div>
            </aside>
        </main>

        <!-- FOOTER -->
        <footer class="statusbar">
            <div class="status-left">
                <span class="live-dot" style="width:7px;height:7px;"></span>
                <span><strong>THE EVENTS</strong> • <?php echo htmlspecialchars($school_name, ENT_QUOTES, 'UTF-8'); ?></span>
                <span style="opacity:0.45;">|</span>
                <span>Pembaruan otomatis setiap 2 detik</span>
            </div>
            <div>
                Tekan <span class="kbd-hint">F</span> untuk Fullscreen
            </div>
        </footer>
    </div>

    <script>
        const LiveApp = {
            eventId: <?php echo (int)$eventId; ?>,
            prevUnitHadir: {},
            eventsLoaded: false,
            lastCheckinKey: null,
            soundEnabled: false,
            audioCtx: null,
            serverOffsetMs: 0,
            hasServerSync: false,
            donutCircumference: 2 * Math.PI * 30,

            esc(s) {
                return String(s ?? '')
                    .replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;')
                    .replace(/"/g, '&quot;');
            },

            initials(name) {
                const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
                if (!parts.length) return 'T';
                if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
                return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
            },

            init() {
                this.poll();
                setInterval(() => this.poll(), 2000);
                setInterval(() => this.tickClock(), 1000);

                document.addEventListener('keydown', (e) => {
                    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
                    if (e.key === 'f' || e.key === 'F') {
                        e.preventDefault();
                        this.toggleFullscreen();
                    }
                });

                document.addEventListener('fullscreenchange', () => {
                    const btn = document.getElementById('btnFullscreen');
                    if (btn) btn.textContent = document.fullscreenElement ? '🗗 Keluar Fullscreen' : '⛶ Fullscreen';
                    setTimeout(() => this.fitUnitGrid(), 80);
                });
                window.addEventListener('resize', () => this.fitUnitGrid());
            },

            fitUnitGrid() {
                const grid = document.getElementById('unitGrid');
                if (!grid) return;
                const cards = grid.querySelectorAll('.unit-card');
                const n = cards.length;
                grid.classList.remove('density-compact', 'density-dense', 'density-ultra');
                if (window.innerWidth <= 1120 || n === 0) {
                    grid.style.gridTemplateColumns = '';
                    grid.style.gridTemplateRows = '';
                    return;
                }

                const rect = grid.getBoundingClientRect();
                const availW = Math.max(320, rect.width || (window.innerWidth - 400));
                const availH = Math.max(240, rect.height || (window.innerHeight - 250));
                const targetAspect = 1.65; // card width / height sweet spot

                let bestCols = 1;
                let bestScore = Infinity;
                const maxCols = Math.min(n, 8);
                for (let c = 1; c <= maxCols; c++) {
                    const r = Math.ceil(n / c);
                    const cardW = availW / c;
                    const cardH = availH / r;
                    const aspect = cardW / Math.max(1, cardH);
                    const emptyPenalty = ((c * r) - n) * 0.14;
                    const minWidthPenalty = cardW < 150 ? 2.5 : 0;
                    const minHeightPenalty = cardH < 72 ? 2.5 : 0;
                    const score = Math.abs(Math.log(aspect / targetAspect)) + emptyPenalty + minWidthPenalty + minHeightPenalty;
                    if (score < bestScore) {
                        bestScore = score;
                        bestCols = c;
                    }
                }
                const bestRows = Math.ceil(n / bestCols);
                grid.style.gridTemplateColumns = `repeat(${bestCols}, minmax(0, 1fr))`;
                grid.style.gridTemplateRows = `repeat(${bestRows}, minmax(0, 1fr))`;

                const estCardW = availW / bestCols;
                const estCardH = availH / bestRows;
                if (estCardH < 92) {
                    grid.classList.add('density-ultra');
                } else if (estCardH < 128 || estCardW < 175) {
                    grid.classList.add('density-dense');
                } else if (estCardH < 175 || estCardW < 230) {
                    grid.classList.add('density-compact');
                }
            },

            tickClock() {
                if (!this.hasServerSync) return;
                const d = new Date(Date.now() + this.serverOffsetMs);
                const hh = String(d.getHours()).padStart(2, '0');
                const mm = String(d.getMinutes()).padStart(2, '0');
                const ss = String(d.getSeconds()).padStart(2, '0');
                const el = document.getElementById('clockText');
                if (el) el.textContent = `${hh}:${mm}:${ss}`;
            },

            syncClock(serverTimeStr) {
                if (!serverTimeStr || !/^\d{2}:\d{2}:\d{2}$/.test(serverTimeStr)) return;
                const [h, m, s] = serverTimeStr.split(':').map(Number);
                const now = new Date();
                const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, s);
                this.serverOffsetMs = target.getTime() - now.getTime();
                this.hasServerSync = true;
                const el = document.getElementById('clockText');
                if (el) el.textContent = serverTimeStr;
            },

            toggleSound() {
                this.soundEnabled = !this.soundEnabled;
                const btn = document.getElementById('btnSound');
                if (btn) {
                    btn.classList.toggle('active', this.soundEnabled);
                    btn.textContent = this.soundEnabled ? '🔔 Suara Aktif' : '🔇 Suara';
                }
                if (this.soundEnabled) this.playChime();
            },

            playChime() {
                if (!this.soundEnabled) return;
                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    if (!AudioCtx) return;
                    if (!this.audioCtx) this.audioCtx = new AudioCtx();
                    if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
                    const now = this.audioCtx.currentTime;
                    const notes = [587.33, 880]; // D5 -> A5 soft chime
                    notes.forEach((freq, idx) => {
                        const osc = this.audioCtx.createOscillator();
                        const gain = this.audioCtx.createGain();
                        osc.type = 'sine';
                        osc.frequency.setValueAtTime(freq, now + idx * 0.11);
                        gain.gain.setValueAtTime(0.001, now + idx * 0.11);
                        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.11 + 0.03);
                        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.35);
                        osc.connect(gain);
                        gain.connect(this.audioCtx.destination);
                        osc.start(now + idx * 0.11);
                        osc.stop(now + idx * 0.11 + 0.38);
                    });
                } catch (e) {}
            },

            changeEvent(id) {
                this.eventId = Number(id || 0);
                this.prevUnitHadir = {};
                this.lastCheckinKey = null;
                this.poll();
            },

            toggleFullscreen() {
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen?.().catch(() => {});
                } else {
                    document.exitFullscreen?.().catch(() => {});
                }
            },

            renderUnits(units) {
                const grid = document.getElementById('unitGrid');
                const badge = document.getElementById('unitCountBadge');
                if (badge) badge.textContent = `${units.length} Unit`;

                if (!units.length) {
                    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">Belum ada undangan QR yang digenerate untuk acara ini.</div>';
                    return;
                }

                const existingKeys = new Set();
                units.forEach((u, idx) => {
                    const key = String(u.nama_unit || ('UNIT_' + idx));
                    existingKeys.add(key);

                    const undangan = Number(u.undangan || 0);
                    const hadir = Number(u.hadir || 0);
                    const belum = Math.max(0, Number(u.tidak_hadir ?? (undangan - hadir)));
                    const pct = undangan > 0 ? Math.min(100, Math.round((hadir / undangan) * 100)) : 0;
                    const isComplete = undangan > 0 && hadir >= undangan;

                    const prev = this.prevUnitHadir[key];
                    const bumped = prev !== undefined && hadir > prev;
                    this.prevUnitHadir[key] = hadir;

                    let card = grid.querySelector(`.unit-card[data-unit-key="${CSS.escape(key)}"]`);
                    if (!card) {
                        if (grid.querySelector('.empty-state')) grid.innerHTML = '';
                        card = document.createElement('div');
                        card.className = 'unit-card';
                        card.dataset.unitKey = key;
                        card.innerHTML = `
                            <div class="unit-top">
                                <div class="unit-name"></div>
                                <div class="unit-pct-pill"></div>
                            </div>
                            <div class="unit-metrics">
                                <div class="metric-col">
                                    <div class="metric-lbl">Undangan</div>
                                    <div class="metric-num undangan">0</div>
                                </div>
                                <div class="unit-divider"></div>
                                <div class="metric-col">
                                    <div class="metric-lbl">Hadir</div>
                                    <div class="metric-num hadir">0</div>
                                </div>
                            </div>
                            <div class="unit-progress-track">
                                <div class="unit-progress-bar" style="width:0%"></div>
                            </div>
                            <div class="unit-foot">
                                <span class="unit-rem"></span>
                                <span class="unit-status"></span>
                            </div>
                        `;
                        grid.appendChild(card);
                    }

                    card.classList.toggle('complete', isComplete);
                    card.querySelector('.unit-name').textContent = u.nama_unit || '-';
                    card.querySelector('.unit-pct-pill').textContent = isComplete ? '✓ 100%' : `${pct}%`;
                    card.querySelector('.metric-num.undangan').textContent = undangan;
                    card.querySelector('.metric-num.hadir').textContent = hadir;
                    card.querySelector('.unit-progress-bar').style.width = pct + '%';
                    card.querySelector('.unit-rem').textContent = belum > 0 ? `Belum hadir: ${belum}` : 'Semua peserta hadir';
                    card.querySelector('.unit-status').textContent = `${hadir}/${undangan}`;

                    if (bumped) {
                        card.classList.remove('bump');
                        void card.offsetWidth;
                        card.classList.add('bump');
                        clearTimeout(card._bumpTimer);
                        card._bumpTimer = setTimeout(() => card.classList.remove('bump'), 1600);
                    }
                });

                // Remove stale cards when switching event
                grid.querySelectorAll('.unit-card').forEach(el => {
                    if (!existingKeys.has(el.dataset.unitKey)) el.remove();
                });

                this.fitUnitGrid();
            },

            renderRecent(recent) {
                const spotCard = document.getElementById('spotlightCard');
                const spotBody = document.getElementById('spotlightBody');
                const spotTime = document.getElementById('spotTime');
                const feedEl = document.getElementById('recentList');
                const feedCount = document.getElementById('feedCount');

                if (feedCount) feedCount.textContent = `${recent.length} terbaru`;

                if (!recent.length) {
                    spotTime.textContent = '--:--:--';
                    spotBody.innerHTML = `
                        <div class="avatar-lg">✨</div>
                        <div class="spot-info">
                            <div class="spot-name" style="font-size:1rem;color:#cbd5e1;">Menunggu Tamu Hadir</div>
                            <div class="spot-role">Arahkan QR Code undangan ke scanner panitia</div>
                        </div>
                    `;
                    feedEl.innerHTML = '<div class="empty-state" style="padding:20px 14px;font-size:0.8rem;">Belum ada tamu yang melakukan scan QR.</div>';
                    return;
                }

                const latest = recent[0];
                const checkinKey = `${latest.id}_${latest.scan_count || 1}_${latest.attended_at || ''}`;
                const isNewArrival = this.lastCheckinKey !== null && this.lastCheckinKey !== checkinKey;
                this.lastCheckinKey = checkinKey;

                const latestTime = (latest.attended_at || '').substring(11, 19) || '--:--:--';
                const latestMax = Number(latest.max_scans || 1);
                const latestScan = Number(latest.scan_count || 1);

                spotTime.textContent = latestTime + ' WIB';
                spotBody.innerHTML = `
                    <div class="avatar-lg">${this.esc(this.initials(latest.nama))}</div>
                    <div class="spot-info">
                        <div class="spot-name">${this.esc(latest.nama)}</div>
                        ${latest.jabatan ? `<div class="spot-role">${this.esc(latest.jabatan)}</div>` : ''}
                        <div class="spot-badges">
                            <span class="pill-unit">${this.esc(latest.asal_unit || latest.kode_unit || 'Tamu')}</span>
                            ${latestMax > 1 ? `<span class="pill-scan">Scan ${latestScan}/${latestMax} Orang</span>` : ''}
                        </div>
                    </div>
                `;

                if (isNewArrival) {
                    spotCard.classList.remove('flash');
                    void spotCard.offsetWidth;
                    spotCard.classList.add('flash');
                    this.playChime();
                }

                const listItems = recent.slice(1, 8);
                if (!listItems.length) {
                    feedEl.innerHTML = '<div class="empty-state" style="padding:18px 12px;font-size:0.78rem;">Tamu pertama baru saja hadir 🎉</div>';
                    return;
                }

                feedEl.innerHTML = listItems.map(r => {
                    const tm = (r.attended_at || '').substring(11, 19);
                    const mx = Number(r.max_scans || 1);
                    const sc = Number(r.scan_count || 1);
                    return `
                        <div class="feed-item">
                            <div class="avatar-sm">${this.esc(this.initials(r.nama))}</div>
                            <div class="feed-text">
                                <div class="feed-name">${this.esc(r.nama)}</div>
                                <div class="feed-sub">${this.esc(r.asal_unit || r.kode_unit || '-')}${r.jabatan ? ' • ' + this.esc(r.jabatan) : ''}</div>
                            </div>
                            <div class="feed-right">
                                <div class="feed-time">${this.esc(tm)}</div>
                                ${mx > 1 ? `<div class="feed-quota">${sc}/${mx} org</div>` : ''}
                            </div>
                        </div>
                    `;
                }).join('');
            },

            async poll() {
                try {
                    const res = await fetch('api/scan.php?action=live&event_id=' + this.eventId, { cache: 'no-store' });
                    const json = await res.json();
                    if (!json.success || !json.data) return;
                    const d = json.data;

                    if (!this.eventsLoaded && Array.isArray(d.events)) {
                        this.eventsLoaded = true;
                        const sel = document.getElementById('liveEventSelect');
                        sel.innerHTML = d.events.map(e =>
                            `<option value="${e.id}" ${d.event && Number(e.id) === Number(d.event.id) ? 'selected' : ''}>${this.esc(e.nama_acara)}</option>`
                        ).join('');
                        if (d.event) this.eventId = Number(d.event.id);
                    }

                    this.syncClock(d.server_time);

                    if (!d.event) {
                        document.getElementById('evTitle').textContent = 'BELUM ADA ACARA AKTIF';
                        document.getElementById('evMeta').innerHTML = '<span class="meta-chip">Silakan buat acara &amp; generate QR Undangan di Dashboard Admin Presence Events</span>';
                        return;
                    }

                    document.getElementById('evTitle').textContent = d.event.nama_acara;
                    if (d.event.penyelenggara) {
                        document.getElementById('evOrg').textContent = d.event.penyelenggara;
                    }

                    const metaChips = [];
                    if (d.event.tempat) metaChips.push(`<span class="meta-chip">📍 ${this.esc(d.event.tempat)}</span>`);
                    if (d.event.tanggal) metaChips.push(`<span class="meta-chip">📅 ${this.esc(d.event.tanggal)}</span>`);
                    if (d.event.jam) metaChips.push(`<span class="meta-chip">🕒 ${this.esc(d.event.jam)}</span>`);
                    document.getElementById('evMeta').innerHTML = metaChips.join('') || '<span class="meta-chip">Live Real-Time Display</span>';

                    const undangan = Number(d.totals?.undangan || 0);
                    const hadir = Number(d.totals?.hadir || 0);
                    const belum = Number(d.totals?.tidak_hadir || 0);
                    const pct = Math.max(0, Math.min(100, Number(d.totals?.persentase || 0)));

                    document.getElementById('totUndangan').textContent = undangan.toLocaleString('id-ID');
                    document.getElementById('totHadir').textContent = hadir.toLocaleString('id-ID');
                    document.getElementById('totBelum').textContent = belum.toLocaleString('id-ID');
                    document.getElementById('totPct').textContent = pct + '%';
                    document.getElementById('donutPct').textContent = Math.round(pct) + '%';
                    document.getElementById('totRatioSub').textContent = `${hadir.toLocaleString('id-ID')} dari ${undangan.toLocaleString('id-ID')} kuota hadir`;

                    const circle = document.getElementById('donutCircle');
                    if (circle) {
                        const offset = this.donutCircumference * (1 - pct / 100);
                        circle.style.strokeDashoffset = offset.toFixed(2);
                    }

                    this.renderUnits(d.units || []);
                    this.renderRecent(d.recent || []);
                } catch (e) {}
            }
        };

        document.addEventListener('DOMContentLoaded', () => LiveApp.init());
    </script>
</body>
</html>
