/**
 * E-Academic — Enhanced Piket Guru & Laporan (Rekapitulasi Piket Matrix, Kehadiran Siswa, Jurnal Mengajar)
 * Extends Curriculum cleanly without breaking existing methods.
 */
(function () {
    'use strict';

    if (typeof window.Curriculum === 'undefined') return;

    function fmtDateIndo(ymd) {
        if (!ymd) return '-';
        const m = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const p = String(ymd).split('-');
        if (p.length !== 3) return ymd;
        return `${parseInt(p[2], 10)} ${m[parseInt(p[1], 10)] || p[1]} ${p[0]}`;
    }

    function parseJamSet(jamStr) {
        const s = String(jamStr || '').trim();
        if (!s) return [];
        const out = new Set();
        s.split(/[,;&]+/).forEach(part => {
            const t = part.trim();
            const rng = t.match(/^(\d+)\s*[-–]\s*(\d+)$/);
            if (rng) {
                let a = parseInt(rng[1], 10), b = parseInt(rng[2], 10);
                if (a > b) { const tmp = a; a = b; b = tmp; }
                for (let i = a; i <= b && i <= 20; i++) out.add(i);
            } else {
                const one = t.match(/(\d+)/);
                if (one) out.add(parseInt(one[1], 10));
            }
        });
        return Array.from(out);
    }

    function jamsOverlap(a, b) {
        if (!a.length || !b.length) return true;
        return a.some(x => b.includes(x));
    }

    Object.assign(Curriculum, {
        _piketBoardState: {
            tab: 'board', // 'board' | 'rekap'
            mode: 'single', // 'single' | 'range'
            tanggal: '',
            tanggal_akhir: '',
            boardData: null,
            rekapMatrix: null,
        },

        /* ============================================================
           1. PIKET GURU (HARI INI / RENTANG, TABEL GURU TIDAK HADIR,
              AUTO-FILL KESEDIAAN GURU, SAVE BULK, CETAK & EXCEL)
           ============================================================ */
        renderPiket($container) {
            const today = Curriculum.getLocalDateStr();
            if (this.state && this.state._piketInitialTab) {
                this._piketBoardState.tab = this.state._piketInitialTab;
                this.state._piketInitialTab = null;
            }
            if (!this._piketBoardState.tanggal) this._piketBoardState.tanggal = today;
            if (!this._piketBoardState.tanggal_akhir) this._piketBoardState.tanggal_akhir = today;
            const st = this._piketBoardState;
            const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('piket');

            $container.html(`
                <div class="acad-card" style="margin-bottom:16px;">
                    <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                        <div>
                            <h3>📅 Piket Guru</h3>
                            <p class="acad-subtitle">Daftar guru tidak hadir, pengisian otomatis/manual guru piket merujuk Kesediaan Guru, simpan massal, cetak &amp; rekapitulasi.</p>
                        </div>
                        <div class="acad-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;">
                            <div style="display:inline-flex;background:#f1f5f9;border-radius:10px;padding:3px;gap:3px;">
                                <button type="button" class="btn-acad ${st.tab === 'board' ? 'btn-acad-primary' : ''}" id="piketTabBoard" onclick="Curriculum.switchPiketTab('board')" style="padding:7px 14px;font-size:0.82rem;${st.tab !== 'board' ? 'background:transparent;color:#475569;border:none;' : ''}">📋 Penugasan Piket</button>
                                <button type="button" class="btn-acad ${st.tab === 'rekap' ? 'btn-acad-primary' : ''}" id="piketTabRekap" onclick="Curriculum.switchPiketTab('rekap')" style="padding:7px 14px;font-size:0.82rem;${st.tab !== 'rekap' ? 'background:transparent;color:#475569;border:none;' : ''}">📊 Rekapitulasi Piket</button>
                            </div>
                            ${canEdit ? `
                                <button class="btn-acad btn-acad-outline" onclick="Curriculum.showPiketForm()">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                    Tambah Piket Manual
                                </button>
                            ` : ''}
                        </div>
                    </div>
                    <div class="acad-card-body" id="piketMainBody"></div>
                </div>
            `);

            if (st.tab === 'rekap') {
                this._renderPiketRekapPanel($('#piketMainBody'), 'piketTab');
            } else {
                this._renderPiketBoardPanel($('#piketMainBody'));
            }
        },

        switchPiketTab(tab) {
            this._piketBoardState.tab = tab;
            this.renderPiket($('#mainContent'));
        },

        _renderPiketBoardPanel($body) {
            const st = this._piketBoardState;
            const isRange = st.mode === 'range';

            $body.html(`
                <div class="filter-bar" style="align-items:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
                    <div class="filter-item">
                        <label>Mode Tanggal</label>
                        <select class="form-select-acad" id="piketDateMode" onchange="Curriculum.onPiketModeChange()">
                            <option value="single" ${!isRange ? 'selected' : ''}>Hari Ini / 1 Tanggal</option>
                            <option value="range" ${isRange ? 'selected' : ''}>Rentang Tanggal</option>
                        </select>
                    </div>
                    <div class="filter-item">
                        <label id="piketTglLabel">${isRange ? 'Dari Tanggal' : 'Tanggal'}</label>
                        <input type="date" class="form-input-acad" id="piketTgl" value="${this.escapeHtml(st.tanggal)}">
                    </div>
                    <div class="filter-item" id="piketTglAkhirWrap" style="display:${isRange ? 'block' : 'none'};">
                        <label>Sampai Tanggal</label>
                        <input type="date" class="form-input-acad" id="piketTglAkhir" value="${this.escapeHtml(st.tanggal_akhir || st.tanggal)}">
                    </div>
                    <div class="filter-item" style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.loadPiketTable()">🔍 Tampilkan</button>
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.setPiketQuickDate('today')" style="font-size:0.78rem;">Hari Ini</button>
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.setPiketQuickDate('week')" style="font-size:0.78rem;">Minggu Ini</button>
                    </div>
                </div>

                <div id="piketKpiRow" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px;"></div>

                <!-- Panel 1: Guru Tidak Hadir (Ketidakhadiran -> Auto/Manual Piket) -->
                <div style="border:1.5px solid #e2e8f0;border-radius:14px;overflow:hidden;margin-bottom:18px;background:#fff;">
                    <div style="padding:13px 16px;background:linear-gradient(135deg,#fffbeb 0%,#fef3c7 100%);border-bottom:1px solid #fde68a;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div>
                            <div style="font-weight:800;color:#92400e;font-size:0.95rem;">🚨 Tabel Guru Tidak Hadir &amp; Penugasan Piket</div>
                            <div style="font-size:0.76rem;color:#b45309;margin-top:2px;">Merujuk data <strong>Ketidakhadiran Guru</strong> &amp; <strong>Kesediaan Guru</strong> (otomatis menghindari bentrok jadwal mengajar dan daftar piket).</div>
                        </div>
                        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;" id="piketBoardActions"></div>
                    </div>
                    <div id="piketAbsentBoardWrapper" style="padding:14px;">
                        <div class="skeleton-module" style="height:140px;"></div>
                    </div>
                </div>

                <!-- Panel 2: Daftar Piket Tersimpan -->
                <div style="border:1.5px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#fff;">
                    <div style="padding:13px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div>
                            <div style="font-weight:800;color:#0f172a;font-size:0.95rem;">📌 Daftar Piket Tersimpan</div>
                            <div style="font-size:0.76rem;color:#64748b;margin-top:2px;">Tugas piket yang sudah tersimpan otomatis tampil di <strong>WebApp Guru Mobile</strong> guru bersangkutan.</div>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.printDaftarPiket()">🖨️ Cetak</button>
                            <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.downloadDaftarPiketExcel()" style="color:#15803d;border-color:#86efac;">📥 Download Excel</button>
                        </div>
                    </div>
                    <div id="piketTableWrapper" style="padding:14px;">
                        <div class="skeleton-module" style="height:140px;"></div>
                    </div>
                </div>
            `);

            this.loadPiketTable();
        },

        onPiketModeChange() {
            const mode = $('#piketDateMode').val() || 'single';
            this._piketBoardState.mode = mode;
            if (mode === 'range') {
                $('#piketTglLabel').text('Dari Tanggal');
                $('#piketTglAkhirWrap').show();
                if (!$('#piketTglAkhir').val()) $('#piketTglAkhir').val($('#piketTgl').val());
            } else {
                $('#piketTglLabel').text('Tanggal');
                $('#piketTglAkhirWrap').hide();
                $('#piketTglAkhir').val($('#piketTgl').val());
            }
        },

        setPiketQuickDate(preset) {
            const today = Curriculum.getLocalDateStr();
            if (preset === 'today') {
                this._piketBoardState.mode = 'single';
                this._piketBoardState.tanggal = today;
                this._piketBoardState.tanggal_akhir = today;
                $('#piketDateMode').val('single');
                $('#piketTgl').val(today);
                $('#piketTglAkhir').val(today);
                this.onPiketModeChange();
            } else if (preset === 'week') {
                const d = new Date();
                const day = d.getDay();
                const diffMon = day === 0 ? -6 : 1 - day;
                const mon = new Date(d); mon.setDate(d.getDate() + diffMon);
                const sat = new Date(mon); sat.setDate(mon.getDate() + 5);
                const fmt = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
                this._piketBoardState.mode = 'range';
                this._piketBoardState.tanggal = fmt(mon);
                this._piketBoardState.tanggal_akhir = fmt(sat);
                $('#piketDateMode').val('range');
                $('#piketTgl').val(this._piketBoardState.tanggal);
                $('#piketTglAkhir').val(this._piketBoardState.tanggal_akhir);
                this.onPiketModeChange();
            }
            this.loadPiketTable();
        },

        loadPiketTable() {
            const tgl = $('#piketTgl').val() || Curriculum.getLocalDateStr();
            const isRange = ($('#piketDateMode').val() === 'range');
            const tglAkhir = isRange ? ($('#piketTglAkhir').val() || tgl) : tgl;

            this._piketBoardState.tanggal = tgl;
            this._piketBoardState.tanggal_akhir = tglAkhir;

            $('#piketAbsentBoardWrapper').html('<div class="skeleton-module" style="height:120px;"></div>');
            $('#piketTableWrapper').html('<div class="skeleton-module" style="height:120px;"></div>');

            this.api(`piket.php?action=daily_board&tanggal=${encodeURIComponent(tgl)}&tanggal_akhir=${encodeURIComponent(tglAkhir)}`).done(res => {
                if (!res || !res.success || !res.data) {
                    $('#piketAbsentBoardWrapper').html('<div class="acad-empty"><p>Gagal memuat papan piket.</p></div>');
                    return;
                }
                const d = res.data;
                this._piketBoardState.boardData = d;
                const sum = d.summary || {};

                $('#piketKpiRow').html(`
                    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:12px 14px;">
                        <div style="font-size:0.72rem;font-weight:700;color:#991b1b;text-transform:uppercase;">Guru Tidak Hadir</div>
                        <div style="font-size:1.45rem;font-weight:900;color:#dc2626;margin-top:2px;">${sum.total_absent_guru || 0}</div>
                    </div>
                    <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:12px 14px;">
                        <div style="font-size:0.72rem;font-weight:700;color:#92400e;text-transform:uppercase;">Slot Butuh Piket</div>
                        <div style="font-size:1.45rem;font-weight:900;color:#d97706;margin-top:2px;">${sum.total_need_slots || 0}</div>
                    </div>
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;">
                        <div style="font-size:0.72rem;font-weight:700;color:#166534;text-transform:uppercase;">Sudah Terisi Piket</div>
                        <div style="font-size:1.45rem;font-weight:900;color:#16a34a;margin-top:2px;">${sum.total_assigned_slots || 0}</div>
                    </div>
                    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 14px;">
                        <div style="font-size:0.72rem;font-weight:700;color:#1e40af;text-transform:uppercase;">Total Piket Tersimpan</div>
                        <div style="font-size:1.45rem;font-weight:900;color:#2563eb;margin-top:2px;">${sum.total_saved_piket || 0}</div>
                    </div>
                `);

                this._renderAbsentBoardTable(d);
                this._renderSavedPiketTable(d.piket_rows || []);
            }).fail(() => {
                $('#piketAbsentBoardWrapper').html('<div class="acad-empty"><p>Gagal menghubungi server.</p></div>');
            });
        },

        _renderAbsentBoardTable(boardData) {
            const matrixDays = boardData.matrix_days || [];
            const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('piket');
            const totalAbsentRows = matrixDays.reduce((acc, md) => acc + (md.rows || []).length, 0);
            const totalNeedCells = (boardData.summary && boardData.summary.total_need_slots) || 0;

            if (canEdit && totalNeedCells > 0) {
                $('#piketBoardActions').html(`
                    <button type="button" class="btn-acad" onclick="Curriculum.autoFillPiketBoard()" style="background:#059669;color:#fff;border:none;font-size:0.8rem;padding:8px 13px;">
                        ⚡ Isi Otomatis
                    </button>
                    <label style="display:inline-flex;align-items:center;gap:5px;font-size:0.78rem;font-weight:700;color:#78350f;background:#fff;padding:6px 10px;border-radius:8px;border:1px solid #fcd34d;cursor:pointer;">
                        <input type="checkbox" id="piketBulkSendNotif" checked style="accent-color:#2563eb;">
                        🔔 Notif WebApp Guru
                    </label>
                    <button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.savePiketBoardBulk()" style="font-size:0.8rem;padding:8px 14px;">
                        💾 Simpan Semua Piket
                    </button>
                `);
            } else {
                $('#piketBoardActions').html('');
            }

            if (totalAbsentRows === 0) {
                $('#piketAbsentBoardWrapper').html(`
                    <div style="text-align:center;padding:24px 12px;color:#64748b;">
                        <div style="font-size:1.8rem;margin-bottom:6px;">✅</div>
                        <div style="font-weight:700;color:#334155;">Tidak ada guru yang tercatat tidak hadir pada periode ini</div>
                        <div style="font-size:0.8rem;margin-top:3px;">Data guru tidak hadir otomatis ditarik dari menu <strong>Ketidakhadiran</strong>. Anda tetap dapat menambah piket mandiri melalui tombol <em>Tambah Piket Manual</em>.</div>
                    </div>
                `);
                return;
            }

            // Store initial selected state per cell: _piketMatrixSelections[date][rowIdx][jamStr] = guruId (number)
            this._piketMatrixSelections = {};

            const dayBlocksHtml = matrixDays.map((md, dayIdx) => {
                const rows = md.rows || [];
                if (!rows.length) return '';
                const jamCols = md.jam_columns || [1,2,3,4,5,6,7,8,9,10];
                this._piketMatrixSelections[md.tanggal] = {};

                const bodyHtml = rows.map((r, rIdx) => {
                    this._piketMatrixSelections[md.tanggal][rIdx] = {};
                    const statusTag = r.status_absen === 'Pending'
                        ? `<span style="display:inline-block;margin-left:4px;font-size:0.66rem;background:#fef3c7;color:#b45309;padding:1px 6px;border-radius:99px;font-weight:700;">Pending</span>`
                        : '';
                    const jamScopeTag = (r.izin_jam_mode === 'selected' && r.izin_jam_list)
                        ? `<div style="font-size:0.7rem;color:#2563eb;font-weight:700;margin-top:2px;">🕒 Izin Jam ke-${this.escapeHtml(String(r.izin_jam_list).split(',').join(', '))}</div>`
                        : '';

                    const kelasRowTds = jamCols.map(j => {
                        const cell = r.cells ? r.cells[String(j)] : null;
                        if (!cell) {
                            return `<td style="text-align:center;color:#94a3b8;padding:6px 4px;border:1px solid #cbd5e1;background:#fafafa;">-</td>`;
                        }
                        return `<td title="${this.escapeHtml(cell.nama_kelas)} — ${this.escapeHtml(cell.mapel)}" style="text-align:center;font-weight:800;font-size:0.79rem;color:#0f172a;padding:6px 4px;border:1px solid #cbd5e1;background:#f0f9ff;white-space:nowrap;">${this.escapeHtml(cell.nama_kelas)}</td>`;
                    }).join('');

                    const piketRowTds = jamCols.map(j => {
                        const cell = r.cells ? r.cells[String(j)] : null;
                        if (!cell) {
                            return `<td style="text-align:center;color:#94a3b8;padding:5px 4px;border:1px solid #cbd5e1;background:#fafafa;">-</td>`;
                        }
                        const curGid = Number(cell.assigned_guru_id || 0);
                        this._piketMatrixSelections[md.tanggal][rIdx][String(j)] = curGid;
                        return `
                            <td style="text-align:center;padding:4px 3px;border:1px solid #cbd5e1;background:${curGid ? '#ecfdf5' : '#fffbeb'};min-width:74px;">
                                <select
                                    class="piket-matrix-select"
                                    data-day-idx="${dayIdx}"
                                    data-tgl="${this.escapeHtml(md.tanggal)}"
                                    data-row-idx="${rIdx}"
                                    data-jam="${j}"
                                    data-kelas-id="${cell.kelas_id}"
                                    data-diganti-id="${r.guru_diganti_id}"
                                    onchange="Curriculum.onPiketMatrixCellChange(this)"
                                    ${!canEdit ? 'disabled' : ''}
                                    style="width:100%;max-width:86px;padding:4px 3px;border:1.5px solid ${curGid ? '#10b981' : '#f59e0b'};border-radius:7px;font-size:0.76rem;font-weight:800;text-align:center;background:#fff;color:${curGid ? '#065f46' : '#b45309'};cursor:pointer;"
                                ></select>
                            </td>
                        `;
                    }).join('');

                    return `
                        <tr>
                            <td rowspan="2" style="text-align:center;vertical-align:middle;font-weight:800;border:1px solid #cbd5e1;background:#fff;">${rIdx + 1}</td>
                            <td rowspan="2" style="vertical-align:middle;border:1px solid #cbd5e1;background:#fff;min-width:190px;max-width:240px;">
                                <div style="font-weight:800;color:#0f172a;font-size:0.84rem;line-height:1.3;">${this.escapeHtml(r.guru_diganti_nama)}${statusTag}</div>
                                <div style="font-size:0.74rem;color:#475569;margin-top:2px;">${this.escapeHtml(r.mapel_summary || '-')} / <strong style="color:#dc2626;">${this.escapeHtml(r.jenis_absen || 'Izin')}</strong></div>
                                ${jamScopeTag}
                                ${r.need_count === 0 ? `<div style="font-size:0.7rem;color:#64748b;font-style:italic;margin-top:2px;">(Tidak ada jam mengajar)</div>` : ''}
                            </td>
                            ${kelasRowTds}
                        </tr>
                        <tr>
                            ${piketRowTds}
                        </tr>
                    `;
                }).join('');

                return `
                    <div style="margin-bottom:${matrixDays.length > 1 ? '18px' : '4px'};">
                        ${matrixDays.length > 1 ? `<div style="font-weight:800;color:#0f172a;font-size:0.86rem;margin-bottom:8px;">📅 ${this.escapeHtml(md.tanggal_label || md.tanggal)}</div>` : ''}
                        <div style="overflow-x:auto;">
                            <table class="piket-matrix-table" style="width:100%;border-collapse:collapse;font-size:0.8rem;">
                                <thead>
                                    <tr>
                                        <th rowspan="2" style="width:38px;text-align:center;border:1px solid #94a3b8;background:#f1f5f9;padding:7px 4px;">No</th>
                                        <th rowspan="2" style="min-width:190px;text-align:center;border:1px solid #94a3b8;background:#f1f5f9;padding:7px 8px;">Data Guru TH</th>
                                        <th colspan="${jamCols.length}" style="text-align:center;border:1px solid #94a3b8;background:#f1f5f9;padding:6px 4px;">Jam Ke- / Kode Guru</th>
                                    </tr>
                                    <tr>
                                        ${jamCols.map(j => `<th style="text-align:center;border:1px solid #94a3b8;background:#f8fafc;padding:5px 4px;min-width:74px;">${j}</th>`).join('')}
                                    </tr>
                                </thead>
                                <tbody>${bodyHtml}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            }).join('');

            $('#piketAbsentBoardWrapper').html(`
                <style>
                    .piket-matrix-select option { font-weight: 600; color: #0f172a; text-align: left; }
                </style>
                ${dayBlocksHtml}
                <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:12px;font-size:0.74rem;color:#475569;align-items:center;">
                    <span>💡 <strong>Petunjuk:</strong> Baris atas = <strong>Kelas</strong> ditinggalkan, baris bawah = <strong>Dropdown Kode Guru Piket</strong> (merujuk Kesediaan &amp; Jam Kosong).</span>
                    <span>🔒 Guru yang sudah dipilih di jam yang sama otomatis hilang dari dropdown guru lainnya.</span>
                    <span>🛡️ <strong>Guru BK</strong> muncul di urutan paling bawah sebagai opsi terakhir.</span>
                </div>
            `);

            // Populate all dropdown options cleanly with live anti-double-booking per (date, jam)
            this._refreshAllMatrixDropdowns();
        },

        _refreshAllMatrixDropdowns(onlyTanggal = null, onlyJam = null) {
            const d = this._piketBoardState.boardData;
            if (!d || !Array.isArray(d.matrix_days)) return;
            const self = this;

            d.matrix_days.forEach((md, dayIdx) => {
                if (onlyTanggal && md.tanggal !== onlyTanggal) return;
                const jamCols = md.jam_columns || [1,2,3,4,5,6,7,8,9,10];
                const daySel = (self._piketMatrixSelections && self._piketMatrixSelections[md.tanggal]) || {};

                jamCols.forEach(j => {
                    const jStr = String(j);
                    if (onlyJam !== null && String(onlyJam) !== jStr) return;

                    // Collect guru IDs already taken at (md.tanggal, jStr) across all rows
                    const takenByRow = {};
                    Object.keys(daySel).forEach(rKey => {
                        const gid = Number(daySel[rKey]?.[jStr] || 0);
                        if (gid > 0) takenByRow[rKey] = gid;
                    });

                    const allCands = (md.candidates_by_jam && md.candidates_by_jam[jStr]) || [];

                    $(`.piket-matrix-select[data-day-idx="${dayIdx}"][data-jam="${jStr}"]`).each(function () {
                        const rIdx = String($(this).attr('data-row-idx'));
                        const myGid = Number(takenByRow[rIdx] || 0);

                        // Build set of guru IDs used by OTHER rows on this exact (date, jam)
                        const usedByOthers = new Set();
                        Object.keys(takenByRow).forEach(otherR => {
                            if (otherR !== rIdx) usedByOthers.add(takenByRow[otherR]);
                        });

                        const available = allCands.filter(c => !usedByOthers.has(Number(c.id)) || Number(c.id) === myGid);
                        const g1 = available.filter(c => c.group === 1);
                        const g2 = available.filter(c => c.group === 2);
                        const g3 = available.filter(c => c.group === 3);

                        const fmtOpt = (c) => {
                            const sel = Number(c.id) === myGid ? 'selected' : '';
                            const bkTag = c.is_bk ? '[BK] ' : '';
                            const jpTag = c.month_piket_jp > 0 ? ` (${c.month_piket_jp} JP)` : '';
                            return `<option value="${c.id}" ${sel} data-kode="${self.escapeHtml(c.kode)}" title="${self.escapeHtml(c.nama)}">${self.escapeHtml(c.kode)} — ${bkTag}${self.escapeHtml(c.nama)}${jpTag}</option>`;
                        };

                        let html = `<option value="">🔽 Pilih</option>`;
                        if (g1.length) html += `<optgroup label="⭐ Punya Jam Hari Ini &amp; Kosong Jam ${jStr} (${g1.length})">${g1.map(fmtOpt).join('')}</optgroup>`;
                        if (g2.length) html += `<optgroup label="✅ Bebas Jadwal Hari Ini (${g2.length})">${g2.map(fmtOpt).join('')}</optgroup>`;
                        if (g3.length) html += `<optgroup label="🛡️ Opsi Terakhir — Guru BK (${g3.length})">${g3.map(fmtOpt).join('')}</optgroup>`;

                        // If previously saved guru is somehow outside candidates (e.g. manual assignment), preserve it
                        if (myGid > 0 && !available.some(c => Number(c.id) === myGid)) {
                            const rowObj = md.rows[Number(rIdx)];
                            const cellObj = rowObj && rowObj.cells ? rowObj.cells[jStr] : null;
                            const fallbackKode = (cellObj && cellObj.assigned_kode) || 'PKT';
                            const fallbackNama = (cellObj && cellObj.assigned_nama) || ('Guru #' + myGid);
                            html += `<optgroup label="Tersimpan"><option value="${myGid}" selected>${self.escapeHtml(fallbackKode)} — ${self.escapeHtml(fallbackNama)}</option></optgroup>`;
                        }

                        $(this).html(html).val(myGid > 0 ? String(myGid) : '');

                        // Style cell & tooltip nicely
                        const selectedCand = allCands.find(c => Number(c.id) === myGid);
                        $(this).attr('title', selectedCand ? `${selectedCand.kode} — ${selectedCand.nama} (${selectedCand.group_label})` : 'Klik untuk memilih guru piket');
                        $(this).css({
                            borderColor: myGid > 0 ? '#10b981' : '#f59e0b',
                            color: myGid > 0 ? '#065f46' : '#b45309'
                        });
                        $(this).closest('td').css('background', myGid > 0 ? '#ecfdf5' : '#fffbeb');
                    });
                });
            });
        },

        onPiketMatrixCellChange(selectEl) {
            const $el = $(selectEl);
            const tgl = $el.attr('data-tgl');
            const rIdx = String($el.attr('data-row-idx'));
            const jam = String($el.attr('data-jam'));
            const gid = parseInt($el.val() || '0', 10) || 0;

            if (!this._piketMatrixSelections) this._piketMatrixSelections = {};
            if (!this._piketMatrixSelections[tgl]) this._piketMatrixSelections[tgl] = {};
            if (!this._piketMatrixSelections[tgl][rIdx]) this._piketMatrixSelections[tgl][rIdx] = {};
            this._piketMatrixSelections[tgl][rIdx][jam] = gid;

            // Immediately remove/restore this teacher across all other rows at the same (tgl, jam)
            this._refreshAllMatrixDropdowns(tgl, jam);
        },

        autoFillPiketBoard() {
            const d = this._piketBoardState.boardData;
            if (!d || !Array.isArray(d.matrix_days)) return;

            let filled = 0;
            const self = this;

            d.matrix_days.forEach(md => {
                const jamCols = md.jam_columns || [1,2,3,4,5,6,7,8,9,10];
                const rows = md.rows || [];
                if (!self._piketMatrixSelections[md.tanggal]) self._piketMatrixSelections[md.tanggal] = {};

                // Track daily load so auto-fill distributes fairly
                const simLoad = {};
                rows.forEach((r, rIdx) => {
                    const rSel = self._piketMatrixSelections[md.tanggal][String(rIdx)] || {};
                    Object.values(rSel).forEach(gid => {
                        if (gid > 0) simLoad[gid] = (simLoad[gid] || 0) + 1;
                    });
                });

                jamCols.forEach(j => {
                    const jStr = String(j);
                    const cands = (md.candidates_by_jam && md.candidates_by_jam[jStr]) || [];
                    const usedThisJam = new Set();
                    rows.forEach((r, rIdx) => {
                        const gid = Number(self._piketMatrixSelections[md.tanggal]?.[String(rIdx)]?.[jStr] || 0);
                        if (gid > 0) usedThisJam.add(gid);
                    });

                    rows.forEach((r, rIdx) => {
                        const cell = r.cells ? r.cells[jStr] : null;
                        if (!cell) return;
                        const rKey = String(rIdx);
                        if (!self._piketMatrixSelections[md.tanggal][rKey]) self._piketMatrixSelections[md.tanggal][rKey] = {};
                        if (Number(self._piketMatrixSelections[md.tanggal][rKey][jStr] || 0) > 0) return;

                        // Pick lowest group (1 -> 2 -> 3 Guru BK last!), then lowest total load
                        const pool = cands
                            .filter(c => !usedThisJam.has(Number(c.id)))
                            .sort((a, b) => {
                                if (a.group !== b.group) return a.group - b.group;
                                const la = (a.month_piket_jp || 0) + (simLoad[a.id] || 0);
                                const lb = (b.month_piket_jp || 0) + (simLoad[b.id] || 0);
                                if (la !== lb) return la - lb;
                                return String(a.nama).localeCompare(String(b.nama));
                            });

                        if (pool.length) {
                            const pick = pool[0];
                            self._piketMatrixSelections[md.tanggal][rKey][jStr] = Number(pick.id);
                            usedThisJam.add(Number(pick.id));
                            simLoad[pick.id] = (simLoad[pick.id] || 0) + 1;
                            filled++;
                        }
                    });
                });
            });

            this._refreshAllMatrixDropdowns();
            if (filled > 0) {
                EModal.toast({ type: 'success', title: 'Auto-Fill Selesai', message: `${filled} jam piket terisi otomatis (prioritas jam kosong → Guru BK opsi terakhir). Klik "Simpan Semua Piket" untuk menyimpan.` });
            } else {
                EModal.toast({ type: 'info', title: 'Informasi', message: 'Semua slot sudah terisi atau tidak ada kandidat tambahan.' });
            }
        },

        checkPiketBoardConflicts() {
            // Kept for backward compatibility; conflicts are prevented live in _refreshAllMatrixDropdowns
        },

        savePiketBoardBulk() {
            const d = this._piketBoardState.boardData;
            if (!d || !Array.isArray(d.matrix_days)) return;

            const items = [];
            const replaceScope = [];

            d.matrix_days.forEach(md => {
                const jamCols = md.jam_columns || [1,2,3,4,5,6,7,8,9,10];
                const rows = md.rows || [];

                rows.forEach((r, rIdx) => {
                    if (r.need_count > 0) {
                        replaceScope.push({ tanggal: md.tanggal, guru_diganti_id: r.guru_diganti_id });
                    }
                    const rSel = (this._piketMatrixSelections && this._piketMatrixSelections[md.tanggal] && this._piketMatrixSelections[md.tanggal][String(rIdx)]) || {};

                    // Group consecutive jams with same (guru_id, kelas_id) for clean saved records (e.g. Jam 1-2)
                    let activeBlock = null;
                    const flushBlock = () => {
                        if (!activeBlock) return;
                        const jamStr = activeBlock.jams.length > 1
                            ? `${activeBlock.jams[0]}-${activeBlock.jams[activeBlock.jams.length - 1]}`
                            : String(activeBlock.jams[0]);
                        items.push({
                            tanggal: md.tanggal,
                            guru_id: activeBlock.guru_id,
                            guru_diganti_id: r.guru_diganti_id,
                            kelas_id: activeBlock.kelas_id,
                            jam_ke: jamStr,
                            catatan: activeBlock.catatan || '',
                        });
                        activeBlock = null;
                    };

                    jamCols.forEach(j => {
                        const jStr = String(j);
                        const cell = r.cells ? r.cells[jStr] : null;
                        const gid = Number(rSel[jStr] || 0);
                        if (!cell || gid <= 0) {
                            flushBlock();
                            return;
                        }
                        if (
                            activeBlock &&
                            activeBlock.guru_id === gid &&
                            activeBlock.kelas_id === cell.kelas_id &&
                            activeBlock.jams[activeBlock.jams.length - 1] + 1 === Number(j)
                        ) {
                            activeBlock.jams.push(Number(j));
                        } else {
                            flushBlock();
                            activeBlock = {
                                guru_id: gid,
                                kelas_id: cell.kelas_id,
                                jams: [Number(j)],
                                catatan: cell.catatan || '',
                            };
                        }
                    });
                    flushBlock();
                });
            });

            if (!items.length && !replaceScope.length) {
                EModal.toast({ type: 'warning', title: 'Belum Ada Pilihan', message: 'Pilih minimal satu guru piket sebelum menyimpan.' });
                return;
            }

            const sendNotif = $('#piketBulkSendNotif').is(':checked') ? 1 : 0;
            const loader = EModal.loading(`Menyimpan penugasan piket...`);
            this.api('piket.php?action=save_bulk', {
                method: 'POST',
                data: { items, replace_scope: replaceScope, send_notif: sendNotif }
            }).done(res => {
                EModal.close(loader);
                EModal.toast({ type: 'success', title: 'Tersimpan', message: res.message || 'Data piket tersimpan.' });
                this.loadPiketTable();
            }).fail(xhr => {
                EModal.close(loader);
                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan data piket.' });
            });
        },

        _renderSavedPiketTable(data) {
            this._piketRowsMap = {};
            const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('piket');
            if (!data.length) {
                $('#piketTableWrapper').html(`<div class="acad-empty" style="padding:26px;"><h3>Belum Ada Piket Tersimpan</h3><p>Belum ada penugasan piket pada periode tanggal ini.</p></div>`);
                return;
            }

            const rows = data.map((p, idx) => {
                this._piketRowsMap[p.id] = p;
                const jamLabel = p.jam_ke ? `Jam ${this.escapeHtml(p.jam_ke)}` : '<span style="color:#64748b;">Seharian</span>';
                const catHtml = p.catatan ? `<div style="font-size:0.75rem;color:#64748b;margin-top:2px;">📝 ${this.escapeHtml(p.catatan)}</div>` : '';
                return `
                    <tr>
                        <td>${idx + 1}</td>
                        <td style="white-space:nowrap;"><strong>${this.escapeHtml(p.tanggal)}</strong><div style="font-size:0.72rem;color:#64748b;">${this.escapeHtml(p.hari || '')}</div></td>
                        <td><strong>${this.escapeHtml(p.guru_piket_nama)}</strong>${catHtml}</td>
                        <td>${p.guru_diganti_nama ? this.escapeHtml(p.guru_diganti_nama) : '<span style="color:#64748b;">Piket Mandiri</span>'}</td>
                        <td>${p.nama_kelas ? this.escapeHtml(p.nama_kelas) : '<span style="color:#64748b;">Semua</span>'}</td>
                        <td><span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:8px;font-weight:700;font-size:0.78rem;">${jamLabel}</span></td>
                        <td style="text-align:center;font-weight:700;">${p.jp_count || 1}</td>
                        ${canEdit ? `
                            <td>
                                <div style="display:flex;gap:6px;align-items:center;">
                                    <button class="btn-icon" title="Kirim Ulang Notifikasi ke Portal Guru" onclick="Curriculum.notifyPiket(${p.id})" style="color:#2563eb;background:#eff6ff;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></button>
                                    <button class="btn-icon" title="Edit Piket" onclick="Curriculum.editPiket(${p.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                    <button class="btn-icon danger" title="Hapus Piket" onclick="Curriculum.deletePiket(${p.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                                </div>
                            </td>
                        ` : ''}
                    </tr>
                `;
            }).join('');

            $('#piketTableWrapper').html(`
                <div class="data-table-wrapper">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:40px;">No</th>
                                <th>Tanggal</th>
                                <th>Guru Piket</th>
                                <th>Menggantikan</th>
                                <th>Kelas</th>
                                <th>Jam</th>
                                <th style="text-align:center;">JP</th>
                                ${canEdit ? '<th style="width:130px;">Aksi</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `);
        },

        printDaftarPiket() {
            const d = this._piketBoardState.boardData;
            const rows = (d && d.piket_rows) ? d.piket_rows : [];
            const school = (d && d.school) || {};
            const schoolName = school.school_name || (this.state.school && this.state.school.nama) || 'Sekolah';
            const kota = school.school_city || 'Surabaya';
            const waka = school.waka_kurikulum_name || '................................';
            const tgl1 = this._piketBoardState.tanggal;
            const tgl2 = this._piketBoardState.tanggal_akhir || tgl1;
            const periode = tgl1 === tgl2 ? fmtDateIndo(tgl1) : `${fmtDateIndo(tgl1)} - ${fmtDateIndo(tgl2)}`;

            const trs = rows.length ? rows.map((p, i) => `
                <tr>
                    <td style="text-align:center;">${i + 1}</td>
                    <td>${this.escapeHtml(p.tanggal)} (${this.escapeHtml(p.hari || '')})</td>
                    <td><strong>${this.escapeHtml(p.guru_piket_nama)}</strong></td>
                    <td>${this.escapeHtml(p.guru_diganti_nama || '-')}</td>
                    <td style="text-align:center;">${this.escapeHtml(p.nama_kelas || 'Semua Kelas')}</td>
                    <td style="text-align:center;">${this.escapeHtml(p.jam_ke || 'Seharian')}</td>
                    <td style="text-align:center;">${p.jp_count || 1}</td>
                    <td>${this.escapeHtml(p.catatan || '-')}</td>
                </tr>
            `).join('') : `<tr><td colspan="8" style="text-align:center;padding:18px;">Belum ada data piket pada periode ini.</td></tr>`;

            const win = window.open('', '_blank');
            win.document.write(`
                <!DOCTYPE html><html><head><meta charset="UTF-8"><title>Daftar Piket Guru</title>
                <style>
                    body { font-family: 'Times New Roman', Arial, sans-serif; padding: 24px; color: #000; }
                    h2, h3 { text-align: center; margin: 2px 0; }
                    p.periode { text-align: center; margin: 4px 0 18px; font-size: 13px; }
                    table { width: 100%; border-collapse: collapse; font-size: 12px; }
                    th, td { border: 1px solid #000; padding: 6px 8px; }
                    th { background: #f3f4f6; text-align: center; }
                    .sig { margin-top: 32px; display: flex; justify-content: flex-end; }
                    .sig-box { width: 240px; font-size: 13px; line-height: 1.6; }
                </style></head><body>
                <h2>DAFTAR PIKET GURU</h2>
                <h3>${this.escapeHtml(schoolName)}</h3>
                <p class="periode">Periode : ${this.escapeHtml(periode)}</p>
                <table>
                    <thead><tr><th>No</th><th>Tanggal</th><th>Guru Piket</th><th>Menggantikan</th><th>Kelas</th><th>Jam Ke-</th><th>JP</th><th>Catatan</th></tr></thead>
                    <tbody>${trs}</tbody>
                </table>
                <div class="sig"><div class="sig-box">
                    ${this.escapeHtml(kota)}, ${this.escapeHtml(fmtDateIndo(tgl2))}<br>
                    Waka. Kurikulum<br><br><br><br>
                    <u><strong>${this.escapeHtml(waka)}</strong></u>
                </div></div>
                <script>window.onload=function(){window.print();};<\/script>
                </body></html>
            `);
            win.document.close();
        },

        downloadDaftarPiketExcel() {
            const tgl1 = this._piketBoardState.tanggal || Curriculum.getLocalDateStr();
            const tgl2 = this._piketBoardState.tanggal_akhir || tgl1;
            const url = `api/piket.php?action=export_piket_excel&tanggal=${encodeURIComponent(tgl1)}&tanggal_akhir=${encodeURIComponent(tgl2)}&token=${encodeURIComponent(this.state.token || '')}`;
            window.open(url, '_blank');
        },

        /* ============================================================
           2. REKAPITULASI PIKET MATRIX (FORMAT RESMI SESUAI SPESIFIKASI)
           ============================================================ */
        renderLaporanPiket($container) {
            $container.html(`
                <div class="acad-card">
                    <div class="acad-card-header">
                        <div>
                            <h3>📊 Rekapitulasi Piket</h3>
                            <p class="acad-subtitle">Rekapitulasi jumlah jam piket guru per hari, tanggal, atau rentang tanggal — siap cetak &amp; download Excel.</p>
                        </div>
                    </div>
                    <div class="acad-card-body" id="lapPiketMainBody"></div>
                </div>
            `);
            this._renderPiketRekapPanel($('#lapPiketMainBody'), 'lapPiket');
        },

        _renderPiketRekapPanel($container, prefix) {
            const today = Curriculum.getLocalDateStr();
            const monthAgo = Curriculum.getLocalDateStr(-29);
            const curMonth = today.substring(0, 7);

            $container.html(`
                <div class="filter-bar" style="align-items:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                    <div class="filter-item">
                        <label>Mode Periode</label>
                        <select class="form-select-acad" id="${prefix}Mode" onchange="Curriculum._onRekapPiketModeChange('${prefix}')">
                            <option value="range" selected>Rentang Tanggal</option>
                            <option value="monthly">Bulanan</option>
                            <option value="single">Harian / 1 Tanggal</option>
                        </select>
                    </div>
                    <div class="filter-item" id="${prefix}BulanWrap" style="display:none;">
                        <label>Pilih Bulan</label>
                        <input type="month" class="form-input-acad" id="${prefix}Bulan" value="${curMonth}" onchange="Curriculum._onRekapPiketModeChange('${prefix}')">
                    </div>
                    <div class="filter-item" id="${prefix}DariWrap">
                        <label id="${prefix}DariLbl">Dari Tanggal</label>
                        <input type="date" class="form-input-acad" id="${prefix}Dari" value="${monthAgo}">
                    </div>
                    <div class="filter-item" id="${prefix}SampaiWrap">
                        <label>Sampai Tanggal</label>
                        <input type="date" class="form-input-acad" id="${prefix}Sampai" value="${today}">
                    </div>
                    <div class="filter-item">
                        <label>Kota (TTD)</label>
                        <input type="text" class="form-input-acad" id="${prefix}Kota" placeholder="Surabaya" style="width:120px;">
                    </div>
                    <div class="filter-item">
                        <label>Nama Waka. Kurikulum</label>
                        <input type="text" class="form-input-acad" id="${prefix}Waka" placeholder="Nama Waka. Kurikulum" style="width:190px;">
                    </div>
                    <div class="filter-item" style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.loadRekapPiketMatrix('${prefix}')">📋 Tampilkan</button>
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum._setRekapPreset2625('${prefix}')" style="font-size:0.78rem;">📅 Periode 26–25</button>
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.printRekapPiketMatrix('${prefix}')">🖨️ Cetak</button>
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.downloadRekapPiketExcel('${prefix}')" style="color:#15803d;border-color:#86efac;">📥 Excel</button>
                    </div>
                </div>
                <div id="${prefix}MatrixWrapper"><div class="skeleton-module" style="height:180px;"></div></div>
            `);

            this.loadRekapPiketMatrix(prefix);
        },

        _setRekapPreset2625(prefix) {
            const now = new Date();
            let startY = now.getFullYear(), startM = now.getMonth() - 1;
            let endY = now.getFullYear(), endM = now.getMonth();
            if (now.getDate() >= 26) {
                startM = now.getMonth();
                endM = now.getMonth() + 1;
            }
            const dStart = new Date(startY, startM, 26);
            const dEnd = new Date(endY, endM, 25);
            const fmt = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
            $(`#${prefix}Mode`).val('range');
            this._onRekapPiketModeChange(prefix);
            $(`#${prefix}Dari`).val(fmt(dStart));
            $(`#${prefix}Sampai`).val(fmt(dEnd));
            this.loadRekapPiketMatrix(prefix);
        },

        _onRekapPiketModeChange(prefix) {
            const mode = $(`#${prefix}Mode`).val();
            if (mode === 'single') {
                $(`#${prefix}BulanWrap`).hide();
                $(`#${prefix}DariWrap`).show();
                $(`#${prefix}DariLbl`).text('Tanggal');
                $(`#${prefix}SampaiWrap`).hide();
                const today = Curriculum.getLocalDateStr();
                $(`#${prefix}Dari`).val(today);
                $(`#${prefix}Sampai`).val(today);
            } else if (mode === 'monthly') {
                $(`#${prefix}BulanWrap`).show();
                $(`#${prefix}DariWrap`).hide();
                $(`#${prefix}SampaiWrap`).hide();
                const ym = $(`#${prefix}Bulan`).val() || Curriculum.getLocalDateStr().substring(0, 7);
                const [y, m] = ym.split('-').map(Number);
                if (y && m) {
                    const lastDay = new Date(y, m, 0).getDate();
                    const mm = String(m).padStart(2, '0');
                    $(`#${prefix}Dari`).val(`${y}-${mm}-01`);
                    $(`#${prefix}Sampai`).val(`${y}-${mm}-${String(lastDay).padStart(2, '0')}`);
                }
            } else {
                $(`#${prefix}BulanWrap`).hide();
                $(`#${prefix}DariWrap`).show();
                $(`#${prefix}DariLbl`).text('Dari Tanggal');
                $(`#${prefix}SampaiWrap`).show();
            }
        },

        loadRekapPiketMatrix(prefix) {
            const mode = $(`#${prefix}Mode`).val() || 'range';
            const dari = $(`#${prefix}Dari`).val() || Curriculum.getLocalDateStr(-29);
            const sampai = mode === 'single' ? dari : ($(`#${prefix}Sampai`).val() || dari);

            $(`#${prefix}MatrixWrapper`).html('<div class="skeleton-module" style="height:180px;"></div>');
            this.api(`piket.php?action=rekap_matrix&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}`).done(res => {
                if (!res || !res.success || !res.data) {
                    $(`#${prefix}MatrixWrapper`).html('<div class="acad-empty"><h3>Gagal Memuat</h3></div>');
                    return;
                }
                const m = res.data;
                this._piketBoardState.rekapMatrix = m;

                if (!$(`#${prefix}Kota`).val() && m.school && m.school.school_city) {
                    $(`#${prefix}Kota`).val(m.school.school_city);
                }
                if (!$(`#${prefix}Waka`).val() && m.school && m.school.waka_kurikulum_name) {
                    $(`#${prefix}Waka`).val(m.school.waka_kurikulum_name);
                }

                const html = this._buildRekapPiketMatrixHtml(m, $(`#${prefix}Kota`).val(), $(`#${prefix}Waka`).val(), false);
                $(`#${prefix}MatrixWrapper`).html(html);
            });
        },

        _buildRekapPiketMatrixHtml(m, kotaOverride, wakaOverride, forPrint) {
            const dates = m.dates || [];
            const rows = m.rows || [];
            const colTotals = m.col_totals || {};
            const schoolName = (m.school && m.school.school_name) || (this.state.school && this.state.school.nama) || 'Sekolah';
            const kota = (kotaOverride || '').trim() || (m.school && m.school.school_city) || 'Surabaya';
            const waka = (wakaOverride || '').trim() || (m.school && m.school.waka_kurikulum_name) || '................................';

            const thDates = dates.map(d => `<th title="${this.escapeHtml(d.hari)}, ${this.escapeHtml(d.ymd)}" style="text-align:center;min-width:${forPrint ? '22px' : '30px'};padding:5px 4px;">${d.day}</th>`).join('');
            const bodyRows = rows.length ? rows.map((r, i) => {
                const cells = dates.map(d => {
                    const v = Number((r.counts && r.counts[d.ymd]) || 0);
                    return `<td style="text-align:center;padding:6px 4px;${v > 0 ? 'font-weight:700;color:#0f172a;' : 'color:#94a3b8;'}">${v > 0 ? v : '-'}</td>`;
                }).join('');
                return `
                    <tr>
                        <td style="text-align:center;padding:6px;">${i + 1}</td>
                        <td style="padding:6px 10px;white-space:nowrap;font-weight:600;">${this.escapeHtml(r.guru_nama)}</td>
                        ${cells}
                        <td style="text-align:center;padding:6px;font-weight:800;background:${forPrint ? '#f9fafb' : '#f8fafc'};">${r.total}</td>
                    </tr>
                `;
            }).join('') : `<tr><td colspan="${dates.length + 3}" style="text-align:center;padding:24px;color:#64748b;">Belum ada data piket pada periode ini.</td></tr>`;

            const totalCells = dates.map(d => {
                const ct = Number(colTotals[d.ymd] || 0);
                return `<td style="text-align:center;padding:6px 4px;font-weight:800;">${ct > 0 ? ct : '-'}</td>`;
            }).join('');

            return `
                <div style="${forPrint ? '' : 'background:#fff;border:1px solid #cbd5e1;border-radius:14px;padding:20px;'}">
                    <div style="text-align:center;margin-bottom:16px;font-family:${forPrint ? "'Times New Roman', serif" : 'inherit'};">
                        <div style="font-size:${forPrint ? '16px' : '1.05rem'};font-weight:800;letter-spacing:0.4px;">REKAPITULASI PIKET</div>
                        <div style="font-size:${forPrint ? '15px' : '0.98rem'};font-weight:700;margin-top:2px;">${this.escapeHtml(schoolName)}</div>
                        <div style="font-size:${forPrint ? '13px' : '0.86rem'};margin-top:3px;color:${forPrint ? '#000' : '#475569'};">Periode : ${this.escapeHtml(m.periode_label || '')}</div>
                    </div>
                    <div style="overflow-x:auto;">
                        <table class="${forPrint ? 'print-matrix-table' : 'data-table'}" style="width:100%;border-collapse:collapse;font-size:${forPrint ? '11px' : '0.82rem'};">
                            <thead>
                                <tr>
                                    <th rowspan="2" style="width:36px;text-align:center;border:1px solid ${forPrint ? '#000' : '#cbd5e1'};">No</th>
                                    <th rowspan="2" style="min-width:170px;text-align:center;border:1px solid ${forPrint ? '#000' : '#cbd5e1'};">Data Guru Piket</th>
                                    <th colspan="${Math.max(1, dates.length)}" style="text-align:center;border:1px solid ${forPrint ? '#000' : '#cbd5e1'};">Tanggal</th>
                                    <th rowspan="2" style="width:48px;text-align:center;border:1px solid ${forPrint ? '#000' : '#cbd5e1'};">Tot</th>
                                </tr>
                                <tr>${thDates}</tr>
                            </thead>
                            <tbody>
                                ${bodyRows}
                                <tr style="background:${forPrint ? '#f3f4f6' : '#f1f5f9'};font-weight:800;">
                                    <td colspan="2" style="text-align:right;padding:7px 12px;border:1px solid ${forPrint ? '#000' : '#cbd5e1'};">Jumlah</td>
                                    ${totalCells}
                                    <td style="text-align:center;padding:7px;border:1px solid ${forPrint ? '#000' : '#cbd5e1'};">${m.grand_total || 0}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <div style="display:flex;justify-content:flex-end;margin-top:26px;">
                        <div style="min-width:220px;font-size:${forPrint ? '13px' : '0.86rem'};line-height:1.6;font-family:${forPrint ? "'Times New Roman', serif" : 'inherit'};">
                            <div>${this.escapeHtml(kota)}, ${this.escapeHtml(m.tgl_akhir_label || '')}</div>
                            <div>Waka. Kurikulum</div>
                            <div style="height:56px;"></div>
                            <div><u><strong>${this.escapeHtml(waka)}</strong></u></div>
                        </div>
                    </div>
                </div>
            `;
        },

        printRekapPiketMatrix(prefix) {
            const m = this._piketBoardState.rekapMatrix;
            if (!m) {
                EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tampilkan data rekapitulasi terlebih dahulu.' });
                return;
            }
            const kota = $(`#${prefix}Kota`).val() || '';
            const waka = $(`#${prefix}Waka`).val() || '';
            const body = this._buildRekapPiketMatrixHtml(m, kota, waka, true);
            const isLandscape = (m.dates || []).length > 10;

            const win = window.open('', '_blank');
            win.document.write(`
                <!DOCTYPE html><html><head><meta charset="UTF-8"><title>Rekapitulasi Piket</title>
                <style>
                    @page { size: ${isLandscape ? 'landscape' : 'portrait'}; margin: 12mm; }
                    body { font-family: 'Times New Roman', Arial, sans-serif; color: #000; margin: 0; padding: 8px; }
                    .print-matrix-table th, .print-matrix-table td { border: 1px solid #000 !important; }
                    .print-matrix-table th { background: #f3f4f6; font-weight: bold; }
                </style></head><body>
                ${body}
                <script>window.onload=function(){window.print();};<\/script>
                </body></html>
            `);
            win.document.close();
        },

        downloadRekapPiketExcel(prefix) {
            const mode = $(`#${prefix}Mode`).val() || 'range';
            const dari = $(`#${prefix}Dari`).val() || Curriculum.getLocalDateStr(-29);
            const sampai = mode === 'single' ? dari : ($(`#${prefix}Sampai`).val() || dari);
            const kota = $(`#${prefix}Kota`).val() || '';
            const waka = $(`#${prefix}Waka`).val() || '';
            const url = `api/piket.php?action=export_rekap_excel&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}&kota=${encodeURIComponent(kota)}&waka=${encodeURIComponent(waka)}&token=${encodeURIComponent(this.state.token || '')}`;
            window.open(url, '_blank');
        },

        /* ============================================================
           3. LAPORAN KEHADIRAN (KEHADIRAN SISWA PERHARI/TANGGAL,
              KETIDAKHADIRAN GURU, & REKAPITULASI PIKET MATRIX)
           ============================================================ */
        renderLaporanKehadiran($container) {
            const today = Curriculum.getLocalDateStr();
            $container.html(`
                <div class="acad-card">
                    <div class="acad-card-header">
                        <div>
                            <h3>📊 Laporan Kehadiran</h3>
                            <p class="acad-subtitle">Laporan Kehadiran Siswa per hari/tanggal, Ketidakhadiran Guru, dan Rekapitulasi Piket.</p>
                        </div>
                    </div>
                    <div class="acad-card-body">
                        <div class="filter-bar" style="align-items:flex-end;gap:10px;flex-wrap:wrap;">
                            <div class="filter-item">
                                <label>Jenis Laporan</label>
                                <select class="form-select-acad" id="lapHadirTipe" onchange="Curriculum._onLapHadirTipeChange()">
                                    <option value="siswa" selected>Kehadiran Siswa (Per Hari / Tanggal)</option>
                                    <option value="guru">Ketidakhadiran Guru</option>
                                    <option value="piket">Rekapitulasi Piket (Matrix)</option>
                                </select>
                            </div>
                            <div class="filter-item" id="lapHadirModeWrap">
                                <label>Mode</label>
                                <select class="form-select-acad" id="lapHadirMode" onchange="Curriculum._onLapHadirModeChange()">
                                    <option value="single" selected>Per Hari / 1 Tanggal</option>
                                    <option value="range">Rentang Tanggal</option>
                                </select>
                            </div>
                            <div class="filter-item">
                                <label id="lapHadirDariLbl">Tanggal</label>
                                <input type="date" class="form-input-acad" id="lapHadirDari" value="${today}">
                            </div>
                            <div class="filter-item" id="lapHadirSampaiWrap" style="display:none;">
                                <label>Sampai Tanggal</label>
                                <input type="date" class="form-input-acad" id="lapHadirSampai" value="${today}">
                            </div>
                            <div class="filter-item" id="lapHadirKelasWrap">
                                <label>Kelas</label>
                                <select class="form-select-acad" id="lapHadirKelas"><option value="0">Semua Kelas</option></select>
                            </div>
                            <div class="filter-item">
                                <button class="btn-acad btn-acad-primary" onclick="Curriculum.loadLaporanKehadiran()">📋 Tampilkan</button>
                            </div>
                        </div>
                        <div id="lapHadirWrapper" style="margin-top:14px;"></div>
                    </div>
                </div>
            `);

            this.api('kelas.php?action=list').done(res => {
                const { isHomeroom, classes } = this._filterHomeroomClasses('laporan_kehadiran', res.data);
                const opts = classes.map(k => `<option value="${k.id}">${this.escapeHtml(k.nama_kelas)}</option>`).join('');
                if (isHomeroom) {
                    $('#lapHadirKelas').html(opts || '<option value="0">Tidak ada kelas wali</option>');
                } else {
                    $('#lapHadirKelas').html(`<option value="0">Semua Kelas</option>${opts}`);
                }
            }).always(() => {
                this.loadLaporanKehadiran();
            });
        },

        _onLapHadirTipeChange() {
            const tipe = $('#lapHadirTipe').val();
            if (tipe === 'siswa') {
                $('#lapHadirKelasWrap').show();
            } else {
                $('#lapHadirKelasWrap').hide();
                if ($('#lapHadirMode').val() === 'single' && tipe !== 'siswa') {
                    $('#lapHadirMode').val('range');
                    $('#lapHadirDari').val(Curriculum.getLocalDateStr(-29));
                    $('#lapHadirSampai').val(Curriculum.getLocalDateStr());
                    this._onLapHadirModeChange();
                }
            }
        },

        _onLapHadirModeChange() {
            const mode = $('#lapHadirMode').val();
            if (mode === 'range') {
                $('#lapHadirDariLbl').text('Dari Tanggal');
                $('#lapHadirSampaiWrap').show();
                if (!$('#lapHadirSampai').val()) $('#lapHadirSampai').val($('#lapHadirDari').val());
            } else {
                $('#lapHadirDariLbl').text('Tanggal');
                $('#lapHadirSampaiWrap').hide();
                $('#lapHadirSampai').val($('#lapHadirDari').val());
            }
        },

        loadLaporanKehadiran() {
            const tipe = $('#lapHadirTipe').val() || 'siswa';
            const mode = $('#lapHadirMode').val() || 'single';
            const dari = $('#lapHadirDari').val() || Curriculum.getLocalDateStr();
            const sampai = mode === 'range' ? ($('#lapHadirSampai').val() || dari) : dari;

            $('#lapHadirWrapper').html('<div class="skeleton-module" style="height:180px;"></div>');

            if (tipe === 'siswa') {
                const kelasId = parseInt($('#lapHadirKelas').val() || '0', 10);
                this.api(`absensi.php?action=rekap&kelas_id=${kelasId}&tanggal_awal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}`).done(res => {
                    if (!res || !res.success || !res.data) {
                        $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Gagal Memuat Data</h3><p>${this.escapeHtml(res?.message || '')}</p></div>`);
                        return;
                    }
                    const d = res.data;
                    const rekap = d.rekap || [];
                    if (!rekap.length) {
                        $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data Siswa</h3><p>Belum ada data kehadiran siswa untuk periode ini.</p></div>`);
                        return;
                    }

                    let totH = 0, totT = 0, totS = 0, totI = 0, totA = 0, totHari = 0;
                    const byClass = {};
                    const nonPresent = [];

                    rekap.forEach(r => {
                        totH += Number(r.hadir || 0);
                        totT += Number(r.terlambat || 0);
                        totS += Number(r.sakit || 0);
                        totI += Number(r.izin || 0);
                        totA += Number(r.alpha || 0);
                        totHari += Number(r.wh || 0);

                        const k = r.kelas || 'Tanpa Kelas';
                        if (!byClass[k]) byClass[k] = { kelas: k, siswa: 0, h: 0, t: 0, s: 0, i: 0, a: 0, wh: 0 };
                        byClass[k].siswa++;
                        byClass[k].h += Number(r.hadir || 0);
                        byClass[k].t += Number(r.terlambat || 0);
                        byClass[k].s += Number(r.sakit || 0);
                        byClass[k].i += Number(r.izin || 0);
                        byClass[k].a += Number(r.alpha || 0);
                        byClass[k].wh += Number(r.wh || 0);

                        if (Number(r.sakit || 0) > 0 || Number(r.izin || 0) > 0 || Number(r.alpha || 0) > 0) {
                            nonPresent.push(r);
                        }
                    });

                    const pctAll = totHari > 0 ? Math.min(100, Math.round((totH / totHari) * 1000) / 10) : 0;
                    const excelUrl = `api/absensi.php?action=export_excel&kelas_id=${kelasId}&tanggal_awal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}&token=${encodeURIComponent(this.state.token || '')}`;
                    const periodeLabel = dari === sampai ? fmtDateIndo(dari) : `${fmtDateIndo(dari)} - ${fmtDateIndo(sampai)}`;

                    let mainTableHtml = '';
                    if (kelasId === 0) {
                        const clsRows = Object.values(byClass).sort((a, b) => a.kelas.localeCompare(b.kelas)).map((c, idx) => {
                            const pct = c.wh > 0 ? Math.min(100, Math.round((c.h / c.wh) * 1000) / 10) : 0;
                            return `
                                <tr>
                                    <td>${idx + 1}</td>
                                    <td><strong>${this.escapeHtml(c.kelas)}</strong></td>
                                    <td style="text-align:center;">${c.siswa}</td>
                                    <td style="text-align:center;color:#15803d;font-weight:700;">${c.h}</td>
                                    <td style="text-align:center;color:#d97706;">${c.t}</td>
                                    <td style="text-align:center;color:#2563eb;">${c.s}</td>
                                    <td style="text-align:center;color:#7c3aed;">${c.i}</td>
                                    <td style="text-align:center;color:#dc2626;font-weight:700;">${c.a}</td>
                                    <td style="text-align:center;font-weight:800;">${pct}%</td>
                                </tr>
                            `;
                        }).join('');

                        const absListHtml = nonPresent.length ? `
                            <h4 style="margin:18px 0 8px;font-size:0.92rem;color:#991b1b;">📋 Daftar Siswa Tidak Hadir (${nonPresent.length} siswa)</h4>
                            <div class="data-table-wrapper">
                                <table class="data-table">
                                    <thead><tr><th>No</th><th>NIS</th><th>Nama Siswa</th><th>Kelas</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Izin</th><th style="text-align:center;">Alpha</th></tr></thead>
                                    <tbody>
                                        ${nonPresent.map((s, i) => `
                                            <tr>
                                                <td>${i + 1}</td>
                                                <td>${this.escapeHtml(s.nis || '-')}</td>
                                                <td><strong>${this.escapeHtml(s.nama)}</strong></td>
                                                <td>${this.escapeHtml(s.kelas || '-')}</td>
                                                <td style="text-align:center;color:#2563eb;font-weight:700;">${s.sakit || 0}</td>
                                                <td style="text-align:center;color:#7c3aed;font-weight:700;">${s.izin || 0}</td>
                                                <td style="text-align:center;color:#dc2626;font-weight:700;">${s.alpha || 0}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        ` : `<div style="margin-top:14px;padding:12px 16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;color:#166534;font-weight:700;font-size:0.84rem;">✅ Tidak ada siswa yang tercatat Sakit / Izin / Alpha pada periode ini.</div>`;

                        mainTableHtml = `
                            <div class="data-table-wrapper">
                                <table class="data-table" id="lapHadirTable">
                                    <thead>
                                        <tr><th>No</th><th>Kelas</th><th style="text-align:center;">Jml Siswa</th><th style="text-align:center;">Hadir</th><th style="text-align:center;">Terlambat</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Izin</th><th style="text-align:center;">Alpha</th><th style="text-align:center;">% Hadir</th></tr>
                                    </thead>
                                    <tbody>${clsRows}</tbody>
                                </table>
                            </div>
                            ${absListHtml}
                        `;
                    } else {
                        const stRows = rekap.map((s, idx) => `
                            <tr>
                                <td>${idx + 1}</td>
                                <td>${this.escapeHtml(s.nis || '-')}</td>
                                <td><strong>${this.escapeHtml(s.nama)}</strong></td>
                                <td style="text-align:center;">${this.escapeHtml(s.jenis_kelamin || '-')}</td>
                                <td style="text-align:center;color:#15803d;font-weight:700;">${s.hadir || 0}</td>
                                <td style="text-align:center;color:#d97706;">${s.terlambat || 0}</td>
                                <td style="text-align:center;color:#2563eb;">${s.sakit || 0}</td>
                                <td style="text-align:center;color:#7c3aed;">${s.izin || 0}</td>
                                <td style="text-align:center;color:#dc2626;font-weight:700;">${s.alpha || 0}</td>
                                <td style="text-align:center;font-weight:800;">${s.persentase || 0}%</td>
                            </tr>
                        `).join('');
                        mainTableHtml = `
                            <div class="data-table-wrapper">
                                <table class="data-table" id="lapHadirTable">
                                    <thead>
                                        <tr><th>No</th><th>NIS</th><th>Nama Siswa</th><th style="text-align:center;">L/P</th><th style="text-align:center;">Hadir</th><th style="text-align:center;">Terlambat</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Izin</th><th style="text-align:center;">Alpha</th><th style="text-align:center;">% Hadir</th></tr>
                                    </thead>
                                    <tbody>${stRows}</tbody>
                                </table>
                            </div>
                        `;
                    }

                    $('#lapHadirWrapper').html(`
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                            <div style="font-size:0.86rem;color:#334155;">
                                <strong>Kehadiran Siswa — ${this.escapeHtml(d.kelas || 'Semua Kelas')}</strong> • Periode: <strong>${this.escapeHtml(periodeLabel)}</strong>
                                (Hari Efektif: <strong>${d.hari_efektif || 0}</strong>)
                            </div>
                            <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                <button class="btn-acad btn-acad-outline" onclick="Curriculum.printTable('lapHadirTable')">🖨️ Cetak</button>
                                <a class="btn-acad btn-acad-outline" href="${excelUrl}" target="_blank" style="color:#15803d;border-color:#86efac;text-decoration:none;">📥 Download Excel</a>
                            </div>
                        </div>
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:14px;">
                            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#64748b;font-weight:700;">SISWA</div><div style="font-size:1.25rem;font-weight:900;">${rekap.length}</div></div>
                            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#166534;font-weight:700;">HADIR</div><div style="font-size:1.25rem;font-weight:900;color:#15803d;">${totH}</div></div>
                            <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#92400e;font-weight:700;">TERLAMBAT</div><div style="font-size:1.25rem;font-weight:900;color:#d97706;">${totT}</div></div>
                            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#1e40af;font-weight:700;">SAKIT</div><div style="font-size:1.25rem;font-weight:900;color:#2563eb;">${totS}</div></div>
                            <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#5b21b6;font-weight:700;">IZIN</div><div style="font-size:1.25rem;font-weight:900;color:#7c3aed;">${totI}</div></div>
                            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#991b1b;font-weight:700;">ALPHA</div><div style="font-size:1.25rem;font-weight:900;color:#dc2626;">${totA}</div></div>
                            <div style="background:#ecfeff;border:1px solid #a5f3fc;border-radius:10px;padding:10px;"><div style="font-size:0.7rem;color:#155e75;font-weight:700;">% HADIR</div><div style="font-size:1.25rem;font-weight:900;color:#0e7490;">${pctAll}%</div></div>
                        </div>
                        ${mainTableHtml}
                    `);
                }).fail(xhr => {
                    $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Gagal Memuat</h3><p>${this.escapeHtml(xhr.responseJSON?.message || 'Tidak dapat memuat rekap kehadiran siswa.')}</p></div>`);
                });
            } else if (tipe === 'guru') {
                this.api(`ketidakhadiran.php?action=rekap&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}`).done(res => {
                    const data = res.data || [];
                    if (!data.length) { $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3><p>Belum ada data ketidakhadiran guru pada periode ini.</p></div>`); return; }
                    const rows = data.map((r, idx) => `
                        <tr>
                            <td>${idx + 1}</td>
                            <td><strong>${this.escapeHtml(r.guru_nama)}</strong></td>
                            <td>${this.escapeHtml(r.nik || '-')}</td>
                            <td style="text-align:center;">${r.sakit}</td>
                            <td style="text-align:center;">${r.izin}</td>
                            <td style="text-align:center;"><strong>${r.total}</strong></td>
                        </tr>
                    `).join('');
                    $('#lapHadirWrapper').html(`
                        <div style="margin-bottom:12px;text-align:right;">
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.printTable('lapHadirTable')">🖨️ Cetak</button>
                        </div>
                        <div class="data-table-wrapper"><table class="data-table" id="lapHadirTable"><thead><tr><th>No</th><th>Guru</th><th>NIK</th><th style="text-align:center;">Sakit</th><th style="text-align:center;">Izin</th><th style="text-align:center;">Total</th></tr></thead><tbody>${rows}</tbody></table></div>
                    `);
                });
            } else {
                // Rekapitulasi Piket Matrix inside Laporan Kehadiran
                this.api(`piket.php?action=rekap_matrix&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}`).done(res => {
                    if (!res || !res.success || !res.data) {
                        $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3></div>`);
                        return;
                    }
                    const m = res.data;
                    this._piketBoardState.rekapMatrix = m;
                    const excelUrl = `api/piket.php?action=export_rekap_excel&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}&token=${encodeURIComponent(this.state.token || '')}`;
                    $('#lapHadirWrapper').html(`
                        <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
                            <input type="text" class="form-input-acad" id="lapHadirPiketKota" value="${this.escapeHtml((m.school && m.school.school_city) || 'Surabaya')}" placeholder="Kota" style="width:120px;">
                            <input type="text" class="form-input-acad" id="lapHadirPiketWaka" value="${this.escapeHtml((m.school && m.school.waka_kurikulum_name) || '')}" placeholder="Nama Waka. Kurikulum" style="width:200px;">
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.printRekapPiketMatrix('lapHadirPiket')">🖨️ Cetak Matrix</button>
                            <a class="btn-acad btn-acad-outline" href="${excelUrl}" target="_blank" style="color:#15803d;border-color:#86efac;text-decoration:none;">📥 Download Excel</a>
                        </div>
                        ${this._buildRekapPiketMatrixHtml(m, (m.school && m.school.school_city) || 'Surabaya', (m.school && m.school.waka_kurikulum_name) || '', false)}
                    `);
                });
            }
        },

        /* ============================================================
           4. LAPORAN JURNAL MENGAJAR (HARIAN / TANGGAL / RENTANG)
           ============================================================ */
        renderLaporanJurnal($container, embedded = false) {
            const today = Curriculum.getLocalDateStr();
            const inner = `
                <div class="filter-bar" style="align-items:flex-end;gap:10px;flex-wrap:wrap;">
                    <div class="filter-item">
                        <label>Mode</label>
                        <select class="form-select-acad" id="lapJurnalMode" onchange="Curriculum._onLapJurnalModeChange()">
                            <option value="single" selected>Harian / 1 Tanggal</option>
                            <option value="range">Rentang Tanggal</option>
                        </select>
                    </div>
                    <div class="filter-item">
                        <label id="lapJurnalDariLbl">Tanggal</label>
                        <input type="date" class="form-input-acad" id="lapJurnalDari" value="${today}">
                    </div>
                    <div class="filter-item" id="lapJurnalSampaiWrap" style="display:none;">
                        <label>Sampai Tanggal</label>
                        <input type="date" class="form-input-acad" id="lapJurnalSampai" value="${today}">
                    </div>
                    <div class="filter-item">
                        <label>Jenis Jurnal</label>
                        <select class="form-select-acad" id="lapJurnalJenis">
                            <option value="">Semua Jenis</option>
                            <option value="kbm">KBM / Mengajar</option>
                            <option value="kepsek">Kepala Sekolah</option>
                            <option value="waka">Waka</option>
                            <option value="tendik">Tendik</option>
                            <option value="bk">Guru BK</option>
                            <option value="guru_wali">Guru Wali</option>
                            <option value="wali_kelas">Wali Kelas</option>
                            <option value="non_kbm">Non-KBM</option>
                        </select>
                    </div>
                    <div class="filter-item">
                        <label>Kelas</label>
                        <select class="form-select-acad" id="lapJurnalKelas"><option value="">Semua Kelas</option></select>
                    </div>
                    <div class="filter-item">
                        <label>Guru</label>
                        <select class="form-select-acad" id="lapJurnalGuru"><option value="">Semua Guru</option></select>
                    </div>
                    <div class="filter-item">
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.loadLaporanJurnal()">📋 Tampilkan</button>
                    </div>
                </div>
                <div id="lapJurnalSummary" style="margin-top:12px;"></div>
                <div id="lapJurnalWrapper" style="margin-top:12px;"></div>
            `;
            if (embedded) {
                $container.html(inner);
            } else {
                $container.html(`
                    <div class="acad-card">
                        <div class="acad-card-header">
                            <div>
                                <h3>📊 Laporan Jurnal Mengajar</h3>
                                <p class="acad-subtitle">Laporan jurnal mengajar &amp; kegiatan harian, per tanggal, atau rentang tanggal — filter per jenis, kelas &amp; guru.</p>
                            </div>
                        </div>
                        <div class="acad-card-body">${inner}</div>
                    </div>
                `);
            }

            this.api('kelas.php?action=list').done(res => {
                const { isHomeroom, classes } = this._filterHomeroomClasses('laporan_jurnal', res.data);
                const opts = classes.map(k => `<option value="${k.id}">${this.escapeHtml(k.nama_kelas)}</option>`).join('');
                if (isHomeroom) {
                    $('#lapJurnalKelas').html(opts || '<option value="">Tidak ada kelas wali</option>');
                    if (classes.length > 0) $('#lapJurnalKelas').val(String(classes[0].id));
                } else {
                    $('#lapJurnalKelas').html(`<option value="">Semua Kelas</option>${opts}`);
                }
            });

            this.api('ketidakhadiran.php?action=teachers').done(res => {
                const teachers = (res && res.data) || [];
                const opts = teachers.map(t => `<option value="${t.id}">${this.escapeHtml(t.nama_lengkap)}</option>`).join('');
                $('#lapJurnalGuru').html(`<option value="">Semua Guru</option>${opts}`);
            });

            this.loadLaporanJurnal();
        },

        _onLapJurnalModeChange() {
            const mode = $('#lapJurnalMode').val();
            if (mode === 'range') {
                $('#lapJurnalDariLbl').text('Dari Tanggal');
                $('#lapJurnalSampaiWrap').show();
                $('#lapJurnalDari').val(Curriculum.getLocalDateStr(-6));
                $('#lapJurnalSampai').val(Curriculum.getLocalDateStr());
            } else {
                $('#lapJurnalDariLbl').text('Tanggal');
                $('#lapJurnalSampaiWrap').hide();
                const t = Curriculum.getLocalDateStr();
                $('#lapJurnalDari').val(t);
                $('#lapJurnalSampai').val(t);
            }
        },

        loadLaporanJurnal() {
            const mode = $('#lapJurnalMode').val() || 'single';
            const dari = $('#lapJurnalDari').val() || Curriculum.getLocalDateStr();
            const sampai = mode === 'range' ? ($('#lapJurnalSampai').val() || dari) : dari;
            if (mode !== 'range') $('#lapJurnalSampai').val(dari);
            const kelas = $('#lapJurnalKelas').val() || '';
            const guru = $('#lapJurnalGuru').val() || '';
            const jenis = $('#lapJurnalJenis').val() || '';

            let url = `jurnal.php?action=report&type=kelas&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}`;
            if (kelas) url += `&kelas_id=${encodeURIComponent(kelas)}`;
            if (guru) url += `&guru_id=${encodeURIComponent(guru)}`;
            if (jenis) url += `&jenis_jurnal=${encodeURIComponent(jenis)}`;

            $('#lapJurnalWrapper').html('<div class="skeleton-module" style="height:160px;"></div>');
            this.api(url).done(res => {
                const data = res.data || [];
                const summary = res.summary || {};
                this.state.laporanJurnalData = data;
                this.state.laporanJurnalSummary = summary;
                if (!data.length) {
                    $('#lapJurnalSummary').empty();
                    $('#lapJurnalWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3><p>Belum ada jurnal mengajar pada tanggal/periode ini.</p></div>`);
                    return;
                }
                const abs = summary.absensi_total || { H: 0, S: 0, I: 0, A: 0 };
                const bkTotal = (summary.bk_count || 0) + (summary.guru_wali_count || 0);
                $('#lapJurnalSummary').html(`
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;">
                        <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:10px 12px;">
                            <div style="font-size:11px;font-weight:700;color:#0369a1;">TOTAL JURNAL</div>
                            <div style="font-size:20px;font-weight:800;color:#0c4a6e;">${summary.total || data.length}</div>
                        </div>
                        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px;">
                            <div style="font-size:11px;font-weight:700;color:#15803d;">REKAP ABSENSI SISWA</div>
                            <div style="font-size:13px;font-weight:700;color:#166534;margin-top:4px;">H: ${abs.H || 0} &bull; S: ${abs.S || 0} &bull; I: ${abs.I || 0} &bull; A: ${abs.A || 0}</div>
                        </div>
                        <div style="background:#faf5ff;border:1px solid #ddd6fe;border-radius:10px;padding:10px 12px;">
                            <div style="font-size:11px;font-weight:700;color:#6d28d9;">BK / GURU WALI / PENGHUBUNG</div>
                            <div style="font-size:13px;font-weight:700;color:#5b21b6;margin-top:4px;">${bkTotal} Entri &bull; ${summary.buku_penghubung_count || 0} Penghubung</div>
                        </div>
                    </div>
                `);

                const uniqKelas = new Set(data.map(x => x.nama_kelas).filter(Boolean)).size;
                const uniqGuru = new Set(data.map(x => x.guru_nama).filter(Boolean)).size;

                const rows = data.map(j => {
                    const jj = j.jenis_jurnal || 'kbm';
                    const jl = typeof this._jurnalJenisLabel === 'function' ? this._jurnalJenisLabel(jj) : { label: jj, bg: '#e2e8f0', color: '#334155' };
                    const badge = `<span style="display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:${jl.bg};color:${jl.color};">${jl.label}</span>`;
                    const absCell = j.abs_rekap ? `<small style="font-weight:700;color:#334155;">H:${j.abs_rekap.H} S:${j.abs_rekap.S} I:${j.abs_rekap.I} A:${j.abs_rekap.A}</small>` : '-';
                    return `
                        <tr>
                            <td style="white-space:nowrap;">${this.escapeHtml(j.tanggal)}</td>
                            <td>${badge}</td>
                            <td><strong>${this.escapeHtml(j.nama_kelas || j.student_nama || '-')}</strong></td>
                            <td style="white-space:nowrap;">${jj === 'kbm' ? 'Jam ' + this.escapeHtml(j.jam_ke || '-') : '-'}</td>
                            <td>${this.escapeHtml(j.nama_mapel || '-')}</td>
                            <td>${this.escapeHtml(j.guru_nama || '-')}</td>
                            <td style="max-width:220px;">${this.escapeHtml(j.tujuan_pembelajaran || j.catatan || '-')}</td>
                            <td>${absCell}</td>
                        </tr>
                    `;
                }).join('');

                $('#lapJurnalWrapper').html(`
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
                        <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:0.82rem;color:#334155;">
                            <span style="background:#eff6ff;color:#1d4ed8;padding:4px 10px;border-radius:99px;font-weight:700;">Total: ${data.length} Jurnal</span>
                            <span style="background:#f0fdf4;color:#15803d;padding:4px 10px;border-radius:99px;font-weight:700;">${uniqKelas} Kelas</span>
                            <span style="background:#fef3c7;color:#92400e;padding:4px 10px;border-radius:99px;font-weight:700;">${uniqGuru} Guru</span>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.printJurnalReport()">🖨️ Cetak PDF</button>
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.downloadJurnalExcel()" style="color:#15803d;border-color:#86efac;">📥 Download Excel</button>
                        </div>
                    </div>
                    <div class="data-table-wrapper">
                        <table class="data-table" id="lapJurnalTable">
                            <thead><tr><th>Tanggal</th><th>Jenis</th><th>Kelas / Siswa</th><th>Jam</th><th>Mapel</th><th>Guru</th><th>TP / Catatan</th><th>Absensi</th></tr></thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                `);
            });
        },

        downloadJurnalExcel() {
            const data = this.state.laporanJurnalData || [];
            if (!data.length) return;
            const mode = $('#lapJurnalMode').val() || 'single';
            const dari = $('#lapJurnalDari').val() || Curriculum.getLocalDateStr();
            const sampai = mode === 'range' ? ($('#lapJurnalSampai').val() || dari) : dari;
            const schoolName = (this.state.school && this.state.school.nama) || 'Sekolah';

            const rowsHtml = data.map((j, i) => {
                const jj = j.jenis_jurnal || 'kbm';
                const jl = typeof this._jurnalJenisLabel === 'function' ? this._jurnalJenisLabel(jj) : { label: jj };
                const absTxt = j.abs_rekap ? `H:${j.abs_rekap.H} S:${j.abs_rekap.S} I:${j.abs_rekap.I} A:${j.abs_rekap.A}` : (j.siswa_tidak_hadir || '-');
                return `
                <tr>
                    <td style="text-align:center;">${i + 1}</td>
                    <td>${this.escapeHtml(j.tanggal)}</td>
                    <td>${this.escapeHtml(jl.label)}</td>
                    <td>${this.escapeHtml(j.nama_kelas || j.student_nama || '-')}</td>
                    <td style="text-align:center;">${jj === 'kbm' ? this.escapeHtml(j.jam_ke || '-') : '-'}</td>
                    <td>${this.escapeHtml(j.nama_mapel || '-')}</td>
                    <td>${this.escapeHtml(j.guru_nama || '-')}</td>
                    <td>${this.escapeHtml(j.tujuan_pembelajaran || '-')}</td>
                    <td>${this.escapeHtml(j.catatan || '-')}</td>
                    <td>${this.escapeHtml(absTxt)}</td>
                </tr>`;
            }).join('');

            const html = `\uFEFF<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
                body{font-family:Arial,sans-serif;font-size:11pt;}
                table{border-collapse:collapse;width:100%;}
                th,td{border:1px solid #000;padding:5px 7px;}
                th{background:#f3f4f6;text-align:center;}
            </style></head><body>
                <h3 style="text-align:center;margin:0;">LAPORAN JURNAL MENGAJAR &amp; KEGIATAN</h3>
                <h4 style="text-align:center;margin:2px 0;">${this.escapeHtml(schoolName)}</h4>
                <p style="text-align:center;margin:2px 0 12px;">Periode: ${this.escapeHtml(dari === sampai ? fmtDateIndo(dari) : `${fmtDateIndo(dari)} - ${fmtDateIndo(sampai)}`)}</p>
                <table>
                    <thead><tr><th>No</th><th>Tanggal</th><th>Jenis</th><th>Kelas / Siswa</th><th>Jam Ke-</th><th>Mata Pelajaran</th><th>Guru</th><th>Tujuan Pembelajaran</th><th>Catatan</th><th>Absensi / Tidak Hadir</th></tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </body></html>`;

            const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `Laporan_Jurnal_${dari}_sd_${sampai}.xls`;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
        }
    });
})();
