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
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Rekapitulasi Kehadiran Live — THE EVENTS</title>
    <?php if ($school_icon): ?>
    <link rel="icon" href="<?php echo htmlspecialchars(BASE_URL . ltrim(str_replace('\\', '/', $school_icon), '/'), ENT_QUOTES, 'UTF-8'); ?>">
    <?php endif; ?>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;700;800&family=Outfit:wght@700;800;900&display=swap" rel="stylesheet">
    <style>
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: 'Inter', sans-serif;
            background: linear-gradient(160deg, #0f172a 0%, #1e1b4b 55%, #0f172a 100%);
            color: #ffffff;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
        }
        .header {
            padding: 18px 28px;
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            align-items: center;
            gap: 14px;
            border-bottom: 1px solid rgba(255,255,255,0.12);
            background: rgba(15, 23, 42, 0.55);
            backdrop-filter: blur(8px);
        }
        .event-title { font-family: 'Outfit', sans-serif; font-size: clamp(1.35rem, 2.5vw, 2.2rem); font-weight: 900; margin: 0; letter-spacing: 0.02em; }
        .event-sub { font-size: clamp(0.82rem, 1.1vw, 1rem); opacity: 0.85; margin-top: 2px; }
        .controls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .controls select, .controls button {
            background: rgba(255,255,255,0.12);
            color: #fff;
            border: 1px solid rgba(255,255,255,0.22);
            border-radius: 10px;
            padding: 8px 14px;
            font-weight: 700;
            font-size: 0.84rem;
            cursor: pointer;
        }
        .controls select option { color: #0f172a; }
        .summary-strip {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 14px;
            padding: 18px 28px 8px;
        }
        .sum-box {
            background: rgba(255,255,255,0.08);
            border: 1px solid rgba(255,255,255,0.14);
            border-radius: 16px;
            padding: 14px 18px;
            text-align: center;
        }
        .sum-label { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; opacity: 0.78; font-weight: 700; }
        .sum-val { font-family: 'Outfit', sans-serif; font-size: clamp(1.8rem, 3vw, 2.7rem); font-weight: 900; margin-top: 2px; }
        .main-grid {
            flex: 1;
            padding: 16px 28px 24px;
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
            gap: 20px;
            align-content: start;
        }
        .unit-card {
            background: #ffffff;
            color: #0f172a;
            border-radius: 18px;
            overflow: hidden;
            box-shadow: 0 16px 40px rgba(0,0,0,0.35);
            border: 3px solid #ffffff;
            transition: transform 0.25s ease, box-shadow 0.25s ease;
        }
        .unit-card.bump {
            transform: scale(1.03);
            box-shadow: 0 0 0 4px #4ade80, 0 20px 50px rgba(74, 222, 128, 0.35);
        }
        .unit-head {
            background: #0f172a;
            color: #ffffff;
            text-align: center;
            font-family: 'Outfit', sans-serif;
            font-size: 1.12rem;
            font-weight: 800;
            padding: 12px 14px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .unit-table { width: 100%; border-collapse: collapse; text-align: center; }
        .unit-table th {
            background: #f1f5f9;
            color: #334155;
            font-size: 0.85rem;
            font-weight: 800;
            padding: 10px;
            border-bottom: 2px solid #0f172a;
            width: 50%;
        }
        .unit-table th:first-child, .unit-table td:first-child { border-right: 2px solid #0f172a; }
        .unit-table td {
            font-family: 'Outfit', sans-serif;
            font-size: clamp(2.4rem, 4vw, 3.4rem);
            font-weight: 900;
            padding: 18px 8px;
        }
        .unit-table td.hadir { color: #16a34a; }
        .ticker {
            background: rgba(15, 23, 42, 0.82);
            border-top: 1px solid rgba(255,255,255,0.14);
            padding: 12px 28px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            font-size: 0.92rem;
        }
        .live-dot { display: inline-block; width: 10px; height: 10px; background: #22c55e; border-radius: 50%; margin-right: 8px; animation: pulse 1.4s infinite; }
        @keyframes pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.45; transform: scale(1.25); } }
        @media (max-width: 720px) {
            .summary-strip { grid-template-columns: repeat(2, 1fr); padding: 14px 16px 6px; }
            .header, .main-grid, .ticker { padding-left: 16px; padding-right: 16px; }
        }
    </style>
</head>
<body>
    <header class="header">
        <div>
            <h1 class="event-title" id="evTitle">REKAPITULASI KEHADIRAN</h1>
            <div class="event-sub" id="evSub">Memuat data acara real-time...</div>
        </div>
        <div class="controls">
            <select id="liveEventSelect" onchange="LiveApp.changeEvent(this.value)"></select>
            <button type="button" onclick="LiveApp.toggleFullscreen()">⛶ Fullscreen</button>
        </div>
    </header>

    <section class="summary-strip">
        <div class="sum-box"><div class="sum-label">Total Undangan</div><div class="sum-val" id="totUndangan">0</div></div>
        <div class="sum-box"><div class="sum-label">Total Hadir</div><div class="sum-val" id="totHadir" style="color:#4ade80;">0</div></div>
        <div class="sum-box"><div class="sum-label">Belum Hadir</div><div class="sum-val" id="totBelum" style="color:#f87171;">0</div></div>
        <div class="sum-box"><div class="sum-label">Persentase</div><div class="sum-val" id="totPct" style="color:#818cf8;">0%</div></div>
    </section>

    <main class="main-grid" id="unitGrid"></main>

    <footer class="ticker">
        <div id="latestGuest"><span class="live-dot"></span>Menunggu tamu melakukan scan QR...</div>
        <div style="font-weight:700;opacity:0.85;white-space:nowrap;" id="clockText">--:--:-- WIB</div>
    </footer>

    <script>
        const LiveApp = {
            eventId: <?php echo (int)$eventId; ?>,
            prevUnitHadir: {},
            eventsLoaded: false,

            esc(s) {
                return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
            },

            init() {
                this.poll();
                setInterval(() => this.poll(), 2000);
            },

            changeEvent(id) {
                this.eventId = Number(id || 0);
                this.prevUnitHadir = {};
                this.poll();
            },

            toggleFullscreen() {
                if (!document.fullscreenElement) {
                    document.documentElement.requestFullscreen?.().catch(() => {});
                } else {
                    document.exitFullscreen?.().catch(() => {});
                }
            },

            async poll() {
                try {
                    const res = await fetch('api/scan.php?action=live&event_id=' + this.eventId);
                    const json = await res.json();
                    if (!json.success || !json.data) return;
                    const d = json.data;

                    if (!this.eventsLoaded && Array.isArray(d.events)) {
                        this.eventsLoaded = true;
                        const sel = document.getElementById('liveEventSelect');
                        sel.innerHTML = d.events.map(e => `<option value="${e.id}" ${d.event && Number(e.id) === Number(d.event.id) ? 'selected' : ''}>${this.esc(e.nama_acara)}</option>`).join('');
                        if (d.event) this.eventId = Number(d.event.id);
                    }

                    if (!d.event) {
                        document.getElementById('evTitle').textContent = 'BELUM ADA ACARA AKTIF';
                        document.getElementById('evSub').textContent = 'Silakan buat acara & generate QR Undangan di Dashboard Admin Presence Events.';
                        return;
                    }

                    document.getElementById('evTitle').textContent = d.event.nama_acara;
                    document.getElementById('evSub').textContent = `${d.event.penyelenggara} • ${d.event.tempat}${d.event.tanggal ? ', ' + d.event.tanggal : ''}${d.event.jam ? ' (' + d.event.jam + ')' : ''}`;
                    document.getElementById('totUndangan').textContent = d.totals.undangan;
                    document.getElementById('totHadir').textContent = d.totals.hadir;
                    document.getElementById('totBelum').textContent = d.totals.tidak_hadir;
                    document.getElementById('totPct').textContent = d.totals.persentase + '%';
                    document.getElementById('clockText').textContent = (d.server_time || '') + ' WIB';

                    const units = d.units || [];
                    const grid = document.getElementById('unitGrid');
                    grid.innerHTML = units.length ? units.map(u => {
                        const prev = this.prevUnitHadir[u.nama_unit];
                        const changed = prev !== undefined && prev !== u.hadir;
                        this.prevUnitHadir[u.nama_unit] = u.hadir;
                        return `
                            <div class="unit-card ${changed ? 'bump' : ''}">
                                <div class="unit-head">${this.esc(u.nama_unit)}</div>
                                <table class="unit-table">
                                    <thead><tr><th>UNDANGAN</th><th>HADIR</th></tr></thead>
                                    <tbody><tr><td>${u.undangan}</td><td class="hadir">${u.hadir}</td></tr></tbody>
                                </table>
                            </div>
                        `;
                    }).join('') : '<div style="grid-column:1/-1;text-align:center;opacity:0.75;padding:40px;">Belum ada undangan QR yang digenerate untuk acara ini.</div>';

                    const recent = d.recent || [];
                    if (recent.length) {
                        const r = recent[0];
                        const tm = (r.attended_at || '').substring(11, 19);
                        document.getElementById('latestGuest').innerHTML = `<span class="live-dot"></span>Selamat Datang: <strong>${this.esc(r.nama)}</strong> (${this.esc(r.asal_unit || r.kode_unit)}) — hadir pukul <strong>${this.esc(tm)} WIB</strong>`;
                    }
                } catch (e) {}
            }
        };

        document.addEventListener('DOMContentLoaded', () => LiveApp.init());
    </script>
</body>
</html>
