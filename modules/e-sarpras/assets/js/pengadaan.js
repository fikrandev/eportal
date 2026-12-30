/**
 * E-Sarpras — SOP & Pengadaan Barang UI Module
 * Terintegrasi penuh dengan Sarpras SPA, EModal, RBAC, QR TTD HP, dan Print Resmi.
 */
const SarprasPengadaan = {
    meta: null,
    activeTab: 'fpb',
    activeSopKode: 'pengadaan',
    cachedList: [],
    currentDetail: null,

    esc(v) {
        return Sarpras.escapeHtml(v == null ? '' : String(v));
    },

    rp(n) {
        return 'Rp ' + new Intl.NumberFormat('id-ID').format(Math.round(Number(n) || 0));
    },

    parseNum(v) {
        const s = String(v == null ? '' : v).replace(/Rp/gi, '').replace(/\./g, '').replace(/,/g, '.').replace(/[^0-9.\-]/g, '');
        const num = parseFloat(s);
        return isNaN(num) ? 0 : num;
    },

    api(path, opts = {}) {
        return Sarpras.api('pengadaan.php?' + path, opts);
    },

    printUrl(type, params = {}) {
        const qs = new URLSearchParams(Object.assign({ type, token: Sarpras.state.token }, params));
        return `${Sarpras.state.apiUrl}pengadaan_print.php?${qs.toString()}`;
    },

    ensureMeta() {
        if (this.meta) return $.Deferred().resolve(this.meta).promise();
        return this.api('action=meta').then(res => {
            if (res.success) this.meta = res.data;
            return this.meta;
        });
    },

    skalaBadge(skala) {
        if (skala === 'besar') return '<span class="sp-badge sp-badge-danger">Besar (&gt; 25 Jt)</span>';
        if (skala === 'menengah') return '<span class="sp-badge sp-badge-warning">Menengah (5–25 Jt)</span>';
        return '<span class="sp-badge sp-badge-success">Kecil (&le; 5 Jt)</span>';
    },

    statusBadge(row) {
        const map = {
            draft: ['#f1f5f9', '#475569'],
            fpb_pending: ['#fef3c7', '#b45309'],
            fpb_approved: ['#dbeafe', '#1d4ed8'],
            survei: ['#e0e7ff', '#4338ca'],
            spk: ['#fae8ff', '#86198f'],
            bast: ['#ffedd5', '#c2410c'],
            selesai: ['#dcfce7', '#15803d'],
        };
        const [bg, fg] = map[row.status] || ['#f1f5f9', '#475569'];
        return `<span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:0.72rem;font-weight:700;background:${bg};color:${fg};white-space:nowrap;">${this.esc(row.status_label || row.status)}</span>`;
    },

    ttdDots(row, prefix) {
        const mk = (ok, lbl) => `<span title="${lbl}: ${ok ? 'Sudah TTD' : 'Belum TTD'}" style="display:inline-flex;align-items:center;gap:3px;padding:2px 6px;border-radius:6px;font-size:0.68rem;font-weight:700;background:${ok ? '#dcfce7' : '#f1f5f9'};color:${ok ? '#15803d' : '#94a3b8'};">${ok ? '✓' : '○'} ${lbl}</span>`;
        return `<div style="display:flex;gap:4px;flex-wrap:wrap;">${mk(!!row[prefix + '_ttd_pengusul'], 'P')}${mk(!!row[prefix + '_ttd_waka'], 'W')}${mk(!!row[prefix + '_ttd_kepsek'], 'KS')}</div>`;
    },

    // =========================================================================
    // 1. S.O.P PENGADAAN & PERBAIKAN (EDITABLE)
    // =========================================================================
    renderSop($container, defaultTab = 'pengadaan') {
        this.activeSopKode = defaultTab === 'perbaikan' ? 'perbaikan' : 'pengadaan';
        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm ${this.activeSopKode === 'pengadaan' ? 'btn-primary' : 'btn-secondary'}" id="btnSopPengadaan" onclick="SarprasPengadaan.switchSop('pengadaan')">SOP Pengadaan Barang</button>
                        <button type="button" class="btn btn-sm ${this.activeSopKode === 'perbaikan' ? 'btn-primary' : 'btn-secondary'}" id="btnSopPerbaikan" onclick="SarprasPengadaan.switchSop('perbaikan')">SOP Perbaikan Barang</button>
                    </div>
                    <div id="sopHeaderActions" style="display:flex;gap:8px;flex-wrap:wrap;"></div>
                </div>
                <div class="sp-card-body" id="sopBody"><div class="skeleton" style="height:300px;border-radius:12px;"></div></div>
            </div>
        `);
        this.loadSop(this.activeSopKode);
    },

    switchSop(kode) {
        this.activeSopKode = kode;
        $('#btnSopPengadaan').toggleClass('btn-primary', kode === 'pengadaan').toggleClass('btn-secondary', kode !== 'pengadaan');
        $('#btnSopPerbaikan').toggleClass('btn-primary', kode === 'perbaikan').toggleClass('btn-secondary', kode !== 'perbaikan');
        this.loadSop(kode);
    },

    ensureSopStyles() {
        if (document.getElementById('spSopPdfStyles')) return;
        const css = `
        .sop-pdf-sheet {
            max-width: 820px;
            margin: 0 auto;
            background: #fff;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            box-shadow: 0 2px 14px rgba(15, 23, 42, 0.06);
            padding: 46px 56px 52px;
            font-family: "Bookman Old Style", "URW Bookman", Georgia, "Times New Roman", serif;
            font-size: 14.5px;
            line-height: 1.48;
            color: #111;
        }
        .sop-pdf-header {
            text-align: left;
            text-transform: uppercase;
            font-weight: 400;
            font-size: 15px;
            line-height: 1.45;
            margin-bottom: 18px;
            color: #111;
        }
        .sop-pdf-meta {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 24px;
            font-size: 14.5px;
            line-height: 1.45;
        }
        .sop-pdf-meta td {
            padding: 2px 4px 2px 0;
            vertical-align: top;
            border: none;
            color: #111;
        }
        .sop-pdf-meta td.sop-meta-lbl {
            width: 168px;
            white-space: nowrap;
        }
        .sop-doc-body {
            font-family: "Bookman Old Style", "URW Bookman", Georgia, "Times New Roman", serif;
            font-size: 14.5px;
            line-height: 1.48;
            color: #111;
        }
        .sop-doc-body .sop-sec {
            display: flex;
            align-items: flex-start;
            margin-bottom: 16px;
        }
        .sop-doc-body .sop-sec-pengesahan {
            margin-bottom: 10px;
        }
        .sop-doc-body .sop-sec-num {
            width: 46px;
            flex-shrink: 0;
            text-align: left;
            padding-left: 10px;
            box-sizing: border-box;
        }
        .sop-doc-body .sop-sec-body {
            flex: 1;
            min-width: 0;
        }
        .sop-doc-body .sop-sec-title {
            font-weight: 400;
            margin: 0 0 2px 0;
        }
        .sop-doc-body p {
            margin: 0 0 6px 0;
            text-align: justify;
        }
        .sop-doc-body ul.sop-dash-list {
            list-style: none;
            margin: 2px 0 6px 0;
            padding-left: 44px;
        }
        .sop-doc-body ul.sop-dash-list > li {
            position: relative;
            margin-bottom: 2px;
            text-align: justify;
        }
        .sop-doc-body ul.sop-dash-list > li::before {
            content: "-";
            position: absolute;
            left: -24px;
            top: 0;
        }
        .sop-doc-body ol.sop-num-list {
            margin: 2px 0 6px 0;
            padding-left: 42px;
            list-style-type: decimal;
        }
        .sop-doc-body ol.sop-num-list > li {
            margin-bottom: 3px;
            padding-left: 4px;
            text-align: justify;
        }
        .sop-doc-body ol.sop-num-list ul.sop-dash-list {
            padding-left: 42px;
            margin-top: 2px;
            margin-bottom: 4px;
        }
        .sop-doc-body table.sop-pengesahan-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
            table-layout: fixed;
        }
        .sop-doc-body table.sop-pengesahan-table td {
            border: 1.5px solid #000;
            width: 33.33%;
            vertical-align: top;
            padding: 8px 10px 6px;
            text-align: left;
        }
        .sop-doc-body .sop-pgs-lbl {
            margin-bottom: 58px;
        }
        .sop-doc-body .sop-pgs-name {
            margin: 0;
        }
        .sop-doc-body table.sop-alur-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 10px;
            font-size: 13.8px;
            line-height: 1.4;
        }
        .sop-doc-body table.sop-alur-table th,
        .sop-doc-body table.sop-alur-table td {
            border: 1px solid #9ca3af;
            padding: 10px 10px;
            vertical-align: middle;
            background: #fff;
            color: #111;
            font-weight: 400;
        }
        .sop-doc-body table.sop-alur-table th {
            text-align: center;
        }
        .sop-doc-body table.sop-alur-table td {
            text-align: left;
        }
        @media (max-width: 768px) {
            .sop-pdf-sheet { padding: 22px 18px; font-size: 13.5px; }
            .sop-pdf-meta td.sop-meta-lbl { width: 130px; }
            .sop-doc-body .sop-sec-num { width: 34px; padding-left: 2px; }
            .sop-doc-body ul.sop-dash-list { padding-left: 26px; }
            .sop-doc-body ul.sop-dash-list > li::before { left: -16px; }
            .sop-doc-body ol.sop-num-list { padding-left: 26px; }
        }
        `;
        const styleEl = document.createElement('style');
        styleEl.id = 'spSopPdfStyles';
        styleEl.textContent = css;
        document.head.appendChild(styleEl);
    },

    formatSopHeaderLines(s) {
        const rawJudul = String(s.judul || '').trim();
        const lines = [];
        const m = rawJudul.match(/^(STANDAR OPERASIONAL PROSEDUR\s*\(SOP\))\s+(.+)$/i);
        if (m) {
            lines.push(m[1].toUpperCase());
            lines.push(m[2].toUpperCase());
        } else {
            lines.push(rawJudul.toUpperCase());
        }
        const inst = String(s.instansi || '').trim();
        if (inst) lines.push(inst.toUpperCase());
        const thn = String(s.tahun || '').trim();
        if (thn) lines.push('TAHUN ' + thn.toUpperCase());
        return lines.map(l => `<div>${this.esc(l)}</div>`).join('');
    },

    loadSop(kode) {
        this.ensureSopStyles();
        $('#sopBody').html('<div class="skeleton" style="height:280px;border-radius:12px;"></div>');
        this.api(`action=sop_get&kode=${encodeURIComponent(kode)}`).done(res => {
            if (!res.success) {
                $('#sopBody').html(`<div class="sp-empty"><p>${this.esc(res.message)}</p></div>`);
                return;
            }
            const s = res.data;
            this._currentSop = s;
            $('#sopHeaderActions').html(`
                <button type="button" class="btn btn-secondary btn-sm" onclick="window.open(SarprasPengadaan.printUrl('sop',{kode:'${kode}'}),'_blank')">🖨️ Cetak SOP</button>
                ${s.can_edit ? `<button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.openSopEditor()">✏️ Edit SOP</button>` : ''}
            `);

            const revHtml = (s.revisions || []).length ? `
                <details style="max-width:820px;margin:20px auto 0;border-top:1px solid #e2e8f0;padding-top:12px;">
                    <summary style="cursor:pointer;font-weight:700;color:#475569;font-size:0.86rem;">Riwayat Revisi SOP (${s.revisions.length})</summary>
                    <div class="sp-table-wrapper" style="margin-top:10px;">
                        <table class="sp-table">
                            <thead><tr><th>Waktu</th><th>Tahun</th><th>Nomor Dokumen</th><th>Revisi</th><th>Catatan</th><th>Oleh</th></tr></thead>
                            <tbody>${s.revisions.map(r => `<tr>
                                <td>${this.esc(r.created_at)}</td>
                                <td>${this.esc(r.tahun)}</td>
                                <td>${this.esc(r.nomor_dokumen)}</td>
                                <td>${this.esc(r.status_revisi)}</td>
                                <td>${this.esc(r.catatan_revisi || '-')}</td>
                                <td>${this.esc(r.saved_by_name || '-')}</td>
                            </tr>`).join('')}</tbody>
                        </table>
                    </div>
                </details>
            ` : '';

            $('#sopBody').html(`
                <div class="sop-pdf-sheet">
                    <div class="sop-pdf-header">${this.formatSopHeaderLines(s)}</div>
                    <table class="sop-pdf-meta">
                        <tr><td class="sop-meta-lbl">Instansi</td><td>${this.esc(s.instansi)}</td></tr>
                        <tr><td class="sop-meta-lbl">Unit Kerja</td><td>${this.esc(s.unit_kerja)}</td></tr>
                        <tr><td class="sop-meta-lbl">Nomor Dokumen</td><td>${this.esc(s.nomor_dokumen)}</td></tr>
                        <tr><td class="sop-meta-lbl">Tanggal Terbit</td><td>${this.esc(s.tanggal_terbit)}</td></tr>
                        <tr><td class="sop-meta-lbl">Status Revisi</td><td>${this.esc(s.status_revisi)}</td></tr>
                        <tr><td class="sop-meta-lbl">Disusun Oleh</td><td>${this.esc(s.disusun_oleh)}</td></tr>
                        <tr><td class="sop-meta-lbl">Disetujui Oleh</td><td>${this.esc(s.disetujui_oleh)}</td></tr>
                    </table>
                    <div class="sop-rendered-content">${s.konten_html || ''}</div>
                </div>
                ${revHtml}
            `);
        });
    },

    openSopEditor() {
        this.ensureSopStyles();
        const s = this._currentSop;
        if (!s) return;
        const modalId = 'emodal-sop-edit';
        $('#' + modalId).remove();
        const html = `
        <div class="emodal-overlay show" id="${modalId}" style="z-index:99990;">
            <div class="emodal-card" style="max-width:920px;width:96%;max-height:92vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;overflow:hidden;">
                <div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                    <h3 style="margin:0;font-size:1.05rem;">Edit SOP ${s.kode === 'perbaikan' ? 'Perbaikan Barang' : 'Pengadaan Barang'}</h3>
                    <button type="button" style="border:none;background:none;font-size:1.4rem;cursor:pointer;color:#64748b;" onclick="EModal.close(this.closest('.emodal-overlay'))">&times;</button>
                </div>
                <div style="padding:16px 20px;overflow-y:auto;flex:1;">
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:12px;">
                        <div class="form-group" style="grid-column:1/-1;margin:0;"><label>Judul SOP</label><input class="form-input" id="sopJudul" value="${this.esc(s.judul)}"></div>
                        <div class="form-group" style="margin:0;"><label>Tahun</label><input class="form-input" id="sopTahun" value="${this.esc(s.tahun)}"></div>
                        <div class="form-group" style="margin:0;"><label>Nomor Dokumen</label><input class="form-input" id="sopNomor" value="${this.esc(s.nomor_dokumen)}"></div>
                        <div class="form-group" style="margin:0;"><label>Tanggal Terbit</label><input class="form-input" id="sopTgl" value="${this.esc(s.tanggal_terbit)}"></div>
                        <div class="form-group" style="margin:0;"><label>Status Revisi</label><input class="form-input" id="sopRevisi" value="${this.esc(s.status_revisi)}"></div>
                        <div class="form-group" style="margin:0;"><label>Instansi</label><input class="form-input" id="sopInstansi" value="${this.esc(s.instansi)}"></div>
                        <div class="form-group" style="margin:0;"><label>Unit Kerja</label><input class="form-input" id="sopUnit" value="${this.esc(s.unit_kerja)}"></div>
                        <div class="form-group" style="margin:0;"><label>Disusun Oleh</label><input class="form-input" id="sopDisusun" value="${this.esc(s.disusun_oleh)}"></div>
                        <div class="form-group" style="margin:0;"><label>Disetujui Oleh</label><input class="form-input" id="sopDisetujui" value="${this.esc(s.disetujui_oleh)}"></div>
                    </div>
                    <div style="margin-bottom:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
                        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                            <strong style="font-size:0.84rem;margin-right:6px;">Isi SOP:</strong>
                            <button type="button" class="btn btn-xs btn-secondary" onclick="document.execCommand('bold')"><b>B</b></button>
                            <button type="button" class="btn btn-xs btn-secondary" onclick="document.execCommand('italic')"><i>I</i></button>
                            <button type="button" class="btn btn-xs btn-secondary" onclick="document.execCommand('underline')"><u>U</u></button>
                            <button type="button" class="btn btn-xs btn-secondary" onclick="document.execCommand('insertUnorderedList')">• List</button>
                            <button type="button" class="btn btn-xs btn-secondary" onclick="document.execCommand('insertOrderedList')">1. List</button>
                        </div>
                        <button type="button" class="btn btn-xs btn-secondary" onclick="SarprasPengadaan.resetSopToPdf()" title="Kembalikan tata letak &amp; isi persis seperti PDF resmi">🔄 Reset Format PDF</button>
                    </div>
                    <div id="sopEditorArea" contenteditable="true" style="min-height:300px;border:1px solid #cbd5e1;border-radius:10px;padding:18px 22px;outline:none;background:#fff;">${s.konten_html || ''}</div>
                    <div class="form-group" style="margin-top:10px;margin-bottom:0;">
                        <label>Catatan Revisi (opsional, untuk riwayat)</label>
                        <input class="form-input" id="sopCatatanRev" placeholder="Cth: Penyesuaian batas skala pembelian tahun 2027">
                    </div>
                </div>
                <div style="padding:12px 20px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="EModal.close(this.closest('.emodal-overlay'))">Batal</button>
                    <button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.saveSop()">💾 Simpan Perubahan SOP</button>
                </div>
            </div>
        </div>`;
        (document.getElementById('modalContainer') || document.body).insertAdjacentHTML('beforeend', html);
    },

    resetSopToPdf() {
        const s = this._currentSop;
        if (!s) return;
        EModal.confirm({
            title: 'Reset Format SOP',
            message: 'Kembalikan seluruh isi dan tata letak SOP ini agar sama persis dengan dokumen PDF resmi? Versi sebelumnya akan tetap tersimpan di riwayat revisi.',
            confirmText: 'Ya, Reset',
            onConfirm: () => {
                this.api('action=sop_reset', { method: 'POST', data: { kode: s.kode } }).done(res => {
                    if (res.success) {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        this.loadSop(s.kode);
                    } else {
                        EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                    }
                }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mereset SOP.' }));
            }
        });
    },

    saveSop() {
        const s = this._currentSop;
        if (!s) return;
        const payload = {
            kode: s.kode,
            judul: $('#sopJudul').val().trim(),
            tahun: $('#sopTahun').val().trim(),
            nomor_dokumen: $('#sopNomor').val().trim(),
            tanggal_terbit: $('#sopTgl').val().trim(),
            status_revisi: $('#sopRevisi').val().trim(),
            instansi: $('#sopInstansi').val().trim(),
            unit_kerja: $('#sopUnit').val().trim(),
            disusun_oleh: $('#sopDisusun').val().trim(),
            disetujui_oleh: $('#sopDisetujui').val().trim(),
            konten_html: $('#sopEditorArea').html(),
            catatan_revisi: $('#sopCatatanRev').val().trim(),
        };
        this.api('action=sop_save', { method: 'POST', data: payload }).done(res => {
            if (res.success) {
                EModal.closeAll();
                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                this.loadSop(s.kode);
            } else {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
            }
        }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan SOP.' }));
    },

    // =========================================================================
    // 2. PENGADAAN BARANG (TABS: FPB | SURVEI | SPK | BAST | LAPORAN)
    // =========================================================================
    renderPengadaan($container, defaultTab = 'fpb') {
        this.activeTab = ['fpb', 'survei', 'spk', 'bast', 'laporan'].includes(defaultTab) ? defaultTab : 'fpb';
        $container.html('<div class="skeleton" style="height:260px;border-radius:12px;"></div>');
        this.ensureMeta().done(() => {
            const tabs = [
                { key: 'fpb', label: '1. Permintaan (FPB)' },
                { key: 'survei', label: '2. Survei Harga' },
                { key: 'spk', label: '3. SPK' },
                { key: 'bast', label: '4. BAST' },
                { key: 'laporan', label: '5. Laporan & Rekap' },
            ];
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div style="display:flex;gap:6px;flex-wrap:wrap;" id="pgTabs">
                            ${tabs.map(t => `<button type="button" class="btn btn-sm ${this.activeTab === t.key ? 'btn-primary' : 'btn-secondary'}" data-pgtab="${t.key}" onclick="SarprasPengadaan.switchTab('${t.key}')">${t.label}</button>`).join('')}
                        </div>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="Sarpras.navigate('sop',{tab:'pengadaan'})">📖 Lihat SOP</button>
                    </div>
                    <div class="sp-card-body" id="pgBody"></div>
                </div>
            `);
            this.renderCurrentTab();
        }).fail(() => $container.html('<div class="sp-empty"><p>Gagal memuat metadata pengadaan.</p></div>'));
    },

    switchTab(tab) {
        this.activeTab = tab;
        $('#pgTabs button').each(function () {
            const active = $(this).data('pgtab') === tab;
            $(this).toggleClass('btn-primary', active).toggleClass('btn-secondary', !active);
        });
        this.renderCurrentTab();
    },

    renderCurrentTab() {
        const $body = $('#pgBody');
        if (this.activeTab === 'fpb') this.renderFpbTab($body);
        else if (this.activeTab === 'survei') this.renderSurveiTab($body);
        else if (this.activeTab === 'spk') this.renderSpkTab($body);
        else if (this.activeTab === 'bast') this.renderBastTab($body);
        else if (this.activeTab === 'laporan') this.renderLaporanTab($body);
    },

    // ------------------------- TAB 1: FPB -------------------------
    renderFpbTab($body) {
        $body.html(`
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
                <div>
                    <h4 style="margin:0;">Formulir Permintaan Barang (FPB)</h4>
                    <div style="font-size:0.8rem;color:#64748b;">Skala otomatis: Kecil (&le; 5 Jt &rarr; langsung BAST setelah TTD Kepsek) &bull; Menengah (&gt; 5–25 Jt) &bull; Besar (&gt; 25 Jt &rarr; wajib Survei &amp; SPK).</div>
                </div>
                <button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.openFpbModal(0)">+ Buat Permintaan Barang</button>
            </div>
            <div id="pgFpbTable"><div class="skeleton" style="height:180px;"></div></div>
        `);
        this.api('action=list').done(res => {
            const rows = res.data || [];
            this.cachedList = rows;
            if (!rows.length) {
                $('#pgFpbTable').html('<div class="sp-empty"><h3>Belum Ada Permintaan</h3><p>Klik tombol <strong>+ Buat Permintaan Barang</strong> untuk mengajukan pengadaan baru.</p></div>');
                return;
            }
            $('#pgFpbTable').html(`
                <div class="sp-table-wrapper">
                    <table class="sp-table">
                        <thead><tr>
                            <th>No. Registrasi / Tgl</th><th>Pengusul &amp; Lokasi</th><th>Skala</th><th>Estimasi</th><th>TTD FPB</th><th>Tahap</th><th style="text-align:right;">Aksi</th>
                        </tr></thead>
                        <tbody>${rows.map(r => `
                            <tr>
                                <td><strong>${this.esc(r.kode_registrasi)}</strong><br><small style="color:#64748b;">${this.esc(r.tanggal_permintaan_indo)}</small></td>
                                <td><strong>${this.esc(r.pengusul_nama)}</strong><br><small style="color:#64748b;">${this.esc(r.lokasi_penempatan)}</small></td>
                                <td>${this.skalaBadge(r.skala)}</td>
                                <td><strong>${this.rp(r.total_estimasi)}</strong><br><small style="color:#64748b;">${r.total_item} item</small></td>
                                <td>${this.ttdDots(r, 'fpb')}</td>
                                <td>${this.statusBadge(r)}</td>
                                <td style="text-align:right;white-space:nowrap;">
                                    <button class="btn btn-xs btn-secondary" title="Tanda Tangan HP / Canvas" onclick="SarprasPengadaan.openSignModal(${r.id},'fpb')">✍️ TTD</button>
                                    <button class="btn btn-xs btn-secondary" title="Cetak FPB" onclick="window.open(SarprasPengadaan.printUrl('fpb',{id:${r.id}}),'_blank')">🖨️</button>
                                    ${!r.has_survei && !r.has_spk && !r.has_bast ? `<button class="btn btn-xs btn-secondary" title="Edit" onclick="SarprasPengadaan.openFpbModal(${r.id})">✏️</button>` : ''}
                                    ${(!r.bast_synced_sarpras || (this.meta && this.meta.is_admin)) ? `<button class="btn btn-xs btn-danger" title="Hapus" onclick="SarprasPengadaan.deleteRecord(${r.id})">🗑️</button>` : ''}
                                </td>
                            </tr>
                        `).join('')}</tbody>
                    </table>
                </div>
            `);
        });
    },

    openFpbModal(id = 0) {
        const load = id > 0 ? this.api(`action=get&id=${id}`) : $.Deferred().resolve({ success: true, data: null }).promise();
        load.done(res => {
            const pg = res.data;
            const me = this.meta.me || {};
            const asalList = (this.meta.asal_dana && this.meta.asal_dana.length) ? this.meta.asal_dana : ['Dana BOS', 'Komite', 'Dana Yayasan', 'APBD', 'Lainnya'];
            const currentAsal = pg ? (pg.sumber_dana || asalList[0]) : asalList[0];
            if (currentAsal && !asalList.includes(currentAsal)) asalList.unshift(currentAsal);

            const items = (pg && pg.items && pg.items.length)
                ? pg.items.map(it => Object.assign({}, it, {
                    lokasi_penempatan: it.lokasi_penempatan || (pg ? pg.lokasi_penempatan : ''),
                    ruang_id: it.ruang_id || (pg ? pg.ruang_id : '')
                }))
                : [{ lokasi_penempatan: '', ruang_id: '', nama_barang: '', spesifikasi: '', jumlah: 1, satuan: 'Unit', estimasi_harga: 0, keterangan: '' }];

            const modalId = 'emodal-fpb';
            $('#' + modalId).remove();
            const html = `
            <div class="emodal-overlay show" id="${modalId}" style="z-index:99990;">
                <div class="emodal-card" style="max-width:860px;width:96%;max-height:92vh;display:flex;flex-direction:column;background:#fff;border-radius:16px;overflow:hidden;">
                    <div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                        <div>
                            <h3 style="margin:0;font-size:1.05rem;">${pg ? 'Edit' : 'Buat'} Formulir Permintaan Barang (FPB)</h3>
                            <div style="font-size:0.78rem;color:#64748b;margin-top:2px;">Isi rincian barang terlebih dahulu. Jika meminta lebih dari 1 barang, klik <strong>+ Tambah Barang Lagi?</strong> di bawah.</div>
                        </div>
                        <button type="button" style="border:none;background:none;font-size:1.4rem;cursor:pointer;color:#64748b;" onclick="EModal.close(this.closest('.emodal-overlay'))">&times;</button>
                    </div>
                    <div style="padding:16px 20px;overflow-y:auto;flex:1;">
                        <datalist id="fpbSatuanList">
                            <option value="Unit"><option value="Pcs"><option value="Set"><option value="Buah"><option value="Rim"><option value="Dus"><option value="Box"><option value="Pak"><option value="Meter"><option value="Lembar">
                        </datalist>

                        <!-- SKALA PEMBELIAN & TOTAL ESTIMASI (LIVE) -->
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 16px;margin-bottom:14px;">
                            <div>
                                <div style="font-size:0.75rem;color:#1e40af;font-weight:700;text-transform:uppercase;letter-spacing:0.3px;">Skala Pembelian (Otomatis dari Total Estimasi)</div>
                                <div style="margin-top:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <span id="fpbSkalaBadge">${this.skalaBadge(pg ? pg.skala : 'kecil')}</span>
                                    <span style="font-size:0.74rem;color:#475569;">Kecil &le; 5 Jt &bull; Menengah &gt; 5–25 Jt &bull; Besar &gt; 25 Jt</span>
                                </div>
                            </div>
                            <div style="text-align:right;">
                                <div style="font-size:0.74rem;color:#475569;">Total Estimasi (<span id="fpbItemCount">${items.length}</span> barang)</div>
                                <strong id="fpbGrandTotal" style="font-size:1.15rem;color:#1d4ed8;">${this.rp(pg ? pg.total_estimasi : 0)}</strong>
                            </div>
                        </div>

                        <!-- STEP 1: DAFTAR KARTU BARANG YANG DIMINTA (ISI PER BARANG) -->
                        <div id="fpbItemsBody">
                            ${items.map((it, idx) => this._fpbCardHtml(it, idx + 1)).join('')}
                        </div>

                        <div style="margin:12px 0 18px;text-align:center;">
                            <button type="button" class="btn btn-secondary btn-sm" style="width:100%;padding:10px 14px;border:1.5px dashed #3b82f6;background:#eff6ff;color:#1d4ed8;font-weight:700;" onclick="SarprasPengadaan.addFpbCard()">
                                + Tambah Barang Lagi? (Isi Form Barang Berikutnya)
                            </button>
                        </div>

                        <!-- STEP 2: DATA PENGUSUL (OTOMATIS DARI LOGIN) & SUMBER DANA -->
                        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
                            <div style="font-weight:700;font-size:0.86rem;color:#0f172a;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                                <span>Data Pengusul (Otomatis dari Akun Login)</span>
                                <span style="font-size:0.74rem;font-weight:500;color:#64748b;">Tanggal permintaan otomatis saat disimpan</span>
                            </div>
                            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;">
                                <div class="form-group" style="margin:0;"><label>Nama Pengusul</label><input class="form-input" value="${this.esc(pg ? pg.pengusul_nama : me.nama_lengkap)}" readonly style="background:#f1f5f9;"></div>
                                <div class="form-group" style="margin:0;"><label>Jabatan / Tupoksi</label><input class="form-input" value="${this.esc(pg ? pg.pengusul_jabatan : me.jabatan)}" readonly style="background:#f1f5f9;"></div>
                                <div class="form-group" style="margin:0;"><label>No. HP Pengusul</label><input class="form-input" id="fpbNoHp" value="${this.esc(pg ? pg.pengusul_no_hp : me.no_hp)}" placeholder="08xxxx"></div>
                                <div class="form-group" style="margin:0;"><label>Sumber Dana</label><select class="form-input" id="fpbSumberDana">
                                    ${asalList.map(sd => `<option value="${this.esc(sd)}" ${currentAsal === sd ? 'selected' : ''}>${this.esc(sd)}</option>`).join('')}
                                </select></div>
                            </div>
                        </div>
                    </div>
                    <div style="padding:12px 20px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;">
                        <button type="button" class="btn btn-secondary btn-sm" onclick="EModal.close(this.closest('.emodal-overlay'))">Batal</button>
                        <button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.saveFpb(${id})">💾 Simpan &amp; Lanjut Tanda Tangan</button>
                    </div>
                </div>
            </div>`;
            (document.getElementById('modalContainer') || document.body).insertAdjacentHTML('beforeend', html);
            this.recalcFpb();
        });
    },

    _fpbRoomOptions(selectedId = '') {
        return '<option value="">-- Pilih Ruangan (atau ketik manual di sebelah) --</option>' +
            (this.meta.ruang || []).map(r => `<option value="${r.id}" data-nama="${this.esc(r.nama)}" ${String(selectedId || '') === String(r.id) ? 'selected' : ''}>${this.esc(r.nama)}${r.bangunan_nama ? ' (' + this.esc(r.bangunan_nama) + ')' : ''}</option>`).join('');
    },

    _fpbCardHtml(it = {}, nomor = 1) {
        return `<div class="fpb-row" style="border:1px solid #cbd5e1;border-radius:12px;padding:14px 16px;margin-bottom:12px;background:#ffffff;box-shadow:0 1px 3px rgba(15,23,42,0.04);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;padding-bottom:8px;border-bottom:1px dashed #e2e8f0;">
                <div style="font-weight:800;color:#1e3a8a;font-size:0.9rem;">Barang #<span class="fpb-card-no">${nomor}</span></div>
                <button type="button" class="btn btn-xs btn-danger fpb-remove-btn" onclick="SarprasPengadaan.removeFpbCard(this)">✕ Hapus Barang</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:10px;">
                <div class="form-group" style="margin:0;">
                    <label>Pilih Ruang Penempatan (Opsional)</label>
                    <select class="form-input fpb-ruang-id" onchange="const n=$(this).find('option:selected').data('nama'); if(n) $(this).closest('.fpb-row').find('.fpb-lokasi').val(n);">
                        ${this._fpbRoomOptions(it.ruang_id || '')}
                    </select>
                </div>
                <div class="form-group" style="margin:0;">
                    <label>Lokasi Penempatan Barang <span style="color:#dc2626">*</span></label>
                    <input class="form-input fpb-lokasi" value="${this.esc(it.lokasi_penempatan || '')}" placeholder="Cth: Lab Komputer / Kelas X-1">
                </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:10px;">
                <div class="form-group" style="margin:0;">
                    <label>Nama Barang <span style="color:#dc2626">*</span></label>
                    <input class="form-input fpb-nama" value="${this.esc(it.nama_barang || '')}" placeholder="Cth: Proyektor Epson / Kursi Siswa">
                </div>
                <div class="form-group" style="margin:0;">
                    <label>Spesifikasi / Tipe / Merek</label>
                    <input class="form-input fpb-spek" value="${this.esc(it.spesifikasi || '')}" placeholder="Ukuran, kapasitas, warna, tipe agar tepat guna...">
                </div>
            </div>
            <div style="display:grid;grid-template-columns:100px 130px 1fr 1fr;gap:10px;margin-bottom:10px;">
                <div class="form-group" style="margin:0;">
                    <label>Jumlah <span style="color:#dc2626">*</span></label>
                    <input type="number" step="any" min="0.01" class="form-input fpb-jml" value="${this.esc(it.jumlah || 1)}" oninput="SarprasPengadaan.recalcFpb()">
                </div>
                <div class="form-group" style="margin:0;">
                    <label>Satuan</label>
                    <input class="form-input fpb-sat" list="fpbSatuanList" value="${this.esc(it.satuan || 'Unit')}" placeholder="pcs/unit/set/rim">
                </div>
                <div class="form-group" style="margin:0;">
                    <label>Perkiraan Harga Satuan (Rp)</label>
                    <input type="number" step="any" min="0" class="form-input fpb-hrg" value="${this.esc(it.estimasi_harga || 0)}" oninput="SarprasPengadaan.recalcFpb()">
                </div>
                <div class="form-group" style="margin:0;">
                    <label>Total Estimasi</label>
                    <div class="fpb-tot" style="height:38px;display:flex;align-items:center;padding:0 12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-weight:700;color:#1d4ed8;">Rp 0</div>
                </div>
            </div>
            <div class="form-group" style="margin:0;">
                <label>Keterangan (Alasan Kebutuhan)</label>
                <input class="form-input fpb-ket" value="${this.esc(it.keterangan || '')}" placeholder="Jelaskan alasan pengadaan barang ini...">
            </div>
        </div>`;
    },

    addFpbCard() {
        const $last = $('#fpbItemsBody .fpb-row').last();
        const prevLoc = $last.length ? ($last.find('.fpb-lokasi').val() || '').trim() : '';
        const prevRuang = $last.length ? ($last.find('.fpb-ruang-id').val() || '') : '';
        const nextNo = $('#fpbItemsBody .fpb-row').length + 1;
        $('#fpbItemsBody').append(this._fpbCardHtml({ lokasi_penempatan: prevLoc, ruang_id: prevRuang, jumlah: 1, satuan: 'Unit', estimasi_harga: 0 }, nextNo));
        this.recalcFpb();
        const $newCard = $('#fpbItemsBody .fpb-row').last();
        if ($newCard.length) {
            $newCard[0].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            $newCard.find('.fpb-nama').focus();
        }
    },

    addFpbRow() {
        this.addFpbCard();
    },

    removeFpbCard(btn) {
        if ($('#fpbItemsBody .fpb-row').length <= 1) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Minimal harus ada 1 barang yang diminta.' });
            return;
        }
        $(btn).closest('.fpb-row').remove();
        this.recalcFpb();
    },

    recalcFpb() {
        let grand = 0;
        const $rows = $('#fpbItemsBody .fpb-row');
        $rows.each(function (idx) {
            $(this).find('.fpb-card-no').text(idx + 1);
            $(this).find('.fpb-remove-btn').toggle($rows.length > 1);
            const jml = parseFloat($(this).find('.fpb-jml').val()) || 0;
            const hrg = parseFloat($(this).find('.fpb-hrg').val()) || 0;
            const tot = jml * hrg;
            grand += tot;
            $(this).find('.fpb-tot').text(SarprasPengadaan.rp(tot));
        });
        $('#fpbItemCount').text($rows.length);
        $('#fpbGrandTotal').text(this.rp(grand));
        const skala = grand > 25000000 ? 'besar' : (grand > 5000000 ? 'menengah' : 'kecil');
        $('#fpbSkalaBadge').html(this.skalaBadge(skala));
    },

    saveFpb(id) {
        const items = [];
        let missingLocIdx = 0;
        $('#fpbItemsBody .fpb-row').each(function (idx) {
            const nama = ($(this).find('.fpb-nama').val() || '').trim();
            const lokasi = ($(this).find('.fpb-lokasi').val() || '').trim();
            const ruangId = $(this).find('.fpb-ruang-id').val() || null;
            if (!nama) return;
            if (!lokasi && !missingLocIdx) missingLocIdx = idx + 1;
            items.push({
                lokasi_penempatan: lokasi,
                ruang_id: ruangId,
                nama_barang: nama,
                spesifikasi: ($(this).find('.fpb-spek').val() || '').trim(),
                jumlah: parseFloat($(this).find('.fpb-jml').val()) || 1,
                satuan: ($(this).find('.fpb-sat').val() || '').trim() || 'Unit',
                estimasi_harga: parseFloat($(this).find('.fpb-hrg').val()) || 0,
                keterangan: ($(this).find('.fpb-ket').val() || '').trim(),
            });
        });

        if (!items.length) {
            EModal.toast({ type: 'error', title: 'Error', message: 'Nama barang wajib diisi minimal 1 barang.' });
            return;
        }
        if (missingLocIdx > 0) {
            EModal.toast({ type: 'error', title: 'Error', message: `Lokasi penempatan barang pada Barang #${missingLocIdx} wajib diisi.` });
            return;
        }

        const uniqueLocs = [...new Set(items.map(x => x.lokasi_penempatan).filter(Boolean))];
        const firstRuang = (items.find(x => x.ruang_id) || {}).ruang_id || null;

        const payload = {
            id,
            ruang_id: firstRuang,
            lokasi_penempatan: uniqueLocs.join(', '),
            pengusul_no_hp: ($('#fpbNoHp').val() || '').trim(),
            sumber_dana: $('#fpbSumberDana').val(),
            items,
        };
        this.api('action=save_fpb', { method: 'POST', data: payload }).done(res => {
            if (res.success) {
                EModal.closeAll();
                EModal.toast({ type: 'success', title: 'Tersimpan', message: res.message });
                this.renderFpbTab($('#pgBody'));
                // Offer immediate signing
                if (res.data && res.data.id && !res.data.fpb_ttd_pengusul) {
                    this.openSignModal(res.data.id, 'fpb');
                }
            } else {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
            }
        }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan permintaan.' }));
    },

    deleteRecord(id) {
        EModal.confirm({
            title: 'Hapus Pengadaan',
            message: 'Yakin menghapus data pengadaan ini beserta seluruh lampiran & tanda tangannya?',
            type: 'danger',
            onConfirm: () => {
                this.api('action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'info', title: 'Dihapus', message: res.message });
                    this.renderCurrentTab();
                }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message }));
            }
        });
    },

    // ------------------------- TAB 2: DOKUMEN SURVEI -------------------------
    renderSurveiTab($body) {
        $body.html(`
            <div style="margin-bottom:14px;">
                <h4 style="margin:0;">Dokumen Survei Harga <small style="color:#64748b;font-weight:400;">(Khusus Skala Menengah &amp; Besar)</small></h4>
                <div style="font-size:0.8rem;color:#64748b;">Hanya menampilkan permintaan skala menengah/besar yang <strong>sudah ditandatangani Kepala Sekolah</strong>.</div>
            </div>
            <div class="form-group" style="max-width:520px;">
                <label>Pilih Permintaan Barang</label>
                <select class="form-input" id="selSurveiPg" onchange="SarprasPengadaan.loadSurveiForm(this.value)"><option value="">-- Memuat daftar... --</option></select>
            </div>
            <div id="surveiFormWrap"></div>
        `);
        this.api('action=list&stage=eligible_survei').done(res => {
            const rows = res.data || [];
            if (!rows.length) {
                $('#selSurveiPg').html('<option value="">-- Tidak ada permintaan yang memenuhi syarat --</option>');
                $('#surveiFormWrap').html('<div class="sp-empty"><p>Belum ada permintaan skala menengah/besar yang sudah ditandatangani Kepala Sekolah pada FPB.</p></div>');
                return;
            }
            $('#selSurveiPg').html('<option value="">-- Pilih Permintaan Barang --</option>' + rows.map(r => `<option value="${r.id}">${this.esc(r.kode_registrasi)} — ${this.esc(r.pengusul_nama)} (${this.rp(r.total_estimasi)}) ${r.has_survei ? '✓ Survei Ada' : ''}</option>`).join(''));
        });
    },

    loadSurveiForm(id) {
        if (!id) { $('#surveiFormWrap').empty(); return; }
        this.api(`action=get&id=${id}`).done(res => {
            const pg = res.data;
            this.currentDetail = pg;
            const filesHtml = (pg.files.survei || []).map(f => {
                const u = Sarpras.getPhotoUrl(f.file_path);
                return `<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;font-size:0.82rem;">
                    <a href="${this.esc(u)}" target="_blank" style="flex:1;color:#1d4ed8;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📎 ${this.esc(f.original_name || 'Lampiran')}</a>
                    <button type="button" class="btn btn-xs btn-danger" onclick="SarprasPengadaan.deleteFile(${f.id}, () => SarprasPengadaan.loadSurveiForm(${pg.id}))">&times;</button>
                </div>`;
            }).join('');

            $('#surveiFormWrap').html(`
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:14px;font-size:0.85rem;display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;">
                    <div><span style="color:#64748b;">Tanggal Permintaan:</span><br><strong>${this.esc(pg.tanggal_permintaan_indo)}</strong></div>
                    <div><span style="color:#64748b;">Pengusul:</span><br><strong>${this.esc(pg.pengusul_nama)}</strong></div>
                    <div><span style="color:#64748b;">Penempatan:</span><br><strong>${this.esc(pg.lokasi_penempatan)}</strong></div>
                    <div><span style="color:#64748b;">Status TTD Survei:</span>${this.ttdDots(pg, 'survei')}</div>
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px;">
                    <div class="form-group" style="margin:0;"><label>Nama Toko / Vendor A</label><input class="form-input" id="svVendorA" value="${this.esc(pg.survei_vendor_a || '')}" placeholder="Cth: Toko A"></div>
                    <div class="form-group" style="margin:0;"><label>Nama Toko / Vendor B</label><input class="form-input" id="svVendorB" value="${this.esc(pg.survei_vendor_b || '')}" placeholder="Cth: Toko B"></div>
                    <div class="form-group" style="margin:0;"><label>Nama Toko / Vendor C</label><input class="form-input" id="svVendorC" value="${this.esc(pg.survei_vendor_c || '')}" placeholder="Cth: Toko C"></div>
                </div>
                <div class="sp-table-wrapper">
                    <table class="sp-table" id="svItemsTable">
                        <thead><tr><th>No</th><th>Nama Barang / Spek</th><th>Jml</th><th>Est. Satuan</th><th>Harga A</th><th>Harga B</th><th>Harga C</th></tr></thead>
                        <tbody>${(pg.items || []).map((it, idx) => `
                            <tr class="sv-row" data-id="${it.id}">
                                <td>${idx + 1}</td>
                                <td><strong>${this.esc(it.nama_barang)}</strong><br><small style="color:#64748b;">${this.esc(it.spesifikasi || '-')}</small></td>
                                <td>${it.jumlah} ${this.esc(it.satuan)}</td>
                                <td>${this.rp(it.estimasi_harga)}</td>
                                <td><input type="number" step="any" min="0" class="form-input sv-a" value="${it.survei_harga_a != null ? it.survei_harga_a : ''}"></td>
                                <td><input type="number" step="any" min="0" class="form-input sv-b" value="${it.survei_harga_b != null ? it.survei_harga_b : ''}"></td>
                                <td><input type="number" step="any" min="0" class="form-input sv-c" value="${it.survei_harga_c != null ? it.survei_harga_c : ''}"></td>
                            </tr>
                        `).join('')}</tbody>
                    </table>
                </div>
                <div class="form-group" style="margin-top:12px;">
                    <label>Upload Foto / Dokumen Hasil Survei (bisa pilih lebih dari 1 file: JPG/PNG/WEBP/PDF)</label>
                    <input type="file" class="form-input" id="svFiles" multiple accept="image/*,.pdf">
                    ${filesHtml ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px;margin-top:8px;">${filesHtml}</div>` : ''}
                </div>
                <div class="form-group">
                    <label>Catatan Survei (opsional)</label>
                    <textarea class="form-input" id="svCatatan" rows="2">${this.esc(pg.survei_catatan || '')}</textarea>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
                    ${pg.has_survei ? `<button type="button" class="btn btn-secondary btn-sm" onclick="SarprasPengadaan.openSignModal(${pg.id},'survei')">✍️ Tanda Tangan</button>
                    <button type="button" class="btn btn-secondary btn-sm" onclick="window.open(SarprasPengadaan.printUrl('survei',{id:${pg.id}}),'_blank')">🖨️ Cetak Survei</button>` : ''}
                    <button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.saveSurvei(${pg.id})">💾 Simpan Dokumen Survei</button>
                </div>
            `);
        });
    },

    saveSurvei(id) {
        const items = [];
        $('#svItemsTable .sv-row').each(function () {
            items.push({
                id: Number($(this).data('id')),
                survei_harga_a: $(this).find('.sv-a').val(),
                survei_harga_b: $(this).find('.sv-b').val(),
                survei_harga_c: $(this).find('.sv-c').val(),
            });
        });
        const fd = new FormData();
        fd.append('id', id);
        fd.append('survei_vendor_a', $('#svVendorA').val().trim());
        fd.append('survei_vendor_b', $('#svVendorB').val().trim());
        fd.append('survei_vendor_c', $('#svVendorC').val().trim());
        fd.append('survei_catatan', $('#svCatatan').val().trim());
        fd.append('items', JSON.stringify(items));
        const input = document.getElementById('svFiles');
        if (input && input.files) {
            for (const f of input.files) fd.append('files[]', f);
        }
        $.ajax({
            url: `${Sarpras.state.apiUrl}pengadaan.php?action=save_survei`,
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + Sarpras.state.token },
            data: fd,
            processData: false,
            contentType: false,
        }).done(res => {
            if (res.success) {
                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                this.loadSurveiForm(id);
            } else EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
        }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan survei.' }));
    },

    deleteFile(fileId, cb) {
        this.api('action=delete_file', { method: 'POST', data: { file_id: fileId } }).done(res => {
            if (res.success) { EModal.toast({ type: 'info', title: 'Dihapus', message: res.message }); if (cb) cb(); }
        });
    },

    // ------------------------- TAB 3: SPK -------------------------
    renderSpkTab($body) {
        const canManage = this.meta && this.meta.can_manage_spk;
        $body.html(`
            <div style="margin-bottom:14px;">
                <h4 style="margin:0;">Surat Perintah Kerja (SPK) <small style="color:#64748b;font-weight:400;">(Waka. Sarpras &bull; Skala Menengah &amp; Besar)</small></h4>
                <div style="font-size:0.8rem;color:#64748b;">Hanya menampilkan permintaan yang <strong>sudah memiliki Dokumen Survei Harga</strong>.</div>
            </div>
            ${!canManage ? '<div style="padding:12px 14px;border-radius:10px;background:#fef3c7;color:#92400e;font-size:0.85rem;margin-bottom:12px;">Mode Lihat Saja: Pembuatan/perubahan SPK dilakukan oleh Waka. Sarpras atau Admin.</div>' : ''}
            <div class="form-group" style="max-width:520px;">
                <label>Pilih Permintaan Barang</label>
                <select class="form-input" id="selSpkPg" onchange="SarprasPengadaan.loadSpkForm(this.value)"><option value="">-- Memuat daftar... --</option></select>
            </div>
            <div id="spkFormWrap"></div>
        `);
        this.api('action=list&stage=eligible_spk').done(res => {
            const rows = res.data || [];
            if (!rows.length) {
                $('#selSpkPg').html('<option value="">-- Belum ada permintaan yang lolos survei --</option>');
                $('#spkFormWrap').html('<div class="sp-empty"><p>SPK belum muncul karena belum ada permintaan skala menengah/besar yang memiliki Dokumen Survei.</p></div>');
                return;
            }
            $('#selSpkPg').html('<option value="">-- Pilih Permintaan Barang --</option>' + rows.map(r => `<option value="${r.id}">${this.esc(r.kode_registrasi)} — ${this.esc(r.pengusul_nama)} (${this.rp(r.total_estimasi)}) ${r.has_spk ? '✓ SPK Terbit' : ''}</option>`).join(''));
        });
    },

    _userOptions(selectedId) {
        return '<option value="">-- Pilih dari Pegawai/Pengusul (opsional) --</option>' + (this.meta.users || []).map(u => `<option value="${u.id}" data-nama="${this.esc(u.nama_lengkap)}" data-jab="${this.esc(u.jabatan_display || '')}" data-hp="${this.esc(u.no_hp || '')}" ${Number(selectedId) === Number(u.id) ? 'selected' : ''}>${this.esc(u.nama_lengkap)} (${this.esc(u.jabatan_display || u.role)})</option>`).join('');
    },

    loadSpkForm(id) {
        if (!id) { $('#spkFormWrap').empty(); return; }
        this.api(`action=get&id=${id}`).done(res => {
            const pg = res.data;
            this.currentDetail = pg;
            const canManage = this.meta && this.meta.can_manage_spk;
            const ro = canManage ? '' : 'readonly';
            const today = new Date().toISOString().slice(0, 10);

            $('#spkFormWrap').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:12px;">
                    <div class="form-group" style="margin:0;grid-column:1/-1;"><label>Judul SPK *</label><input class="form-input" id="spkJudul" value="${this.esc(pg.spk_judul || '')}" ${ro} placeholder="Cth: Pengadaan Proyektor Ruang Kelas X"></div>
                    <div class="form-group" style="margin:0;"><label>Nomor SPK *</label><input class="form-input" id="spkNomor" value="${this.esc(pg.spk_nomor || '')}" ${ro} placeholder="Cth: 012/SPK/SARPRAS/2026"></div>
                    <div class="form-group" style="margin:0;"><label>Tanggal SPK *</label><input type="date" class="form-input" id="spkTanggal" value="${this.esc(pg.spk_tanggal || today)}" ${ro}></div>
                    <div class="form-group" style="margin:0;"><label>Unit</label><input class="form-input" id="spkUnit" value="${this.esc(pg.spk_unit || pg.lokasi_penempatan)}" ${ro}></div>
                    <div class="form-group" style="margin:0;"><label>Batas Waktu Mulai</label><input type="date" class="form-input" id="spkMulai" value="${this.esc(pg.spk_batas_mulai || today)}" ${ro}></div>
                    <div class="form-group" style="margin:0;"><label>Batas Waktu Selesai</label><input type="date" class="form-input" id="spkSelesai" value="${this.esc(pg.spk_batas_selesai || today)}" ${ro}></div>
                </div>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                        <strong style="font-size:0.88rem;">Data Pelaksana</strong>
                        ${canManage ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-xs btn-secondary" onclick="SarprasPengadaan.copyPengusulTo('spk')">Salin dari Pengusul</button>
                            <select class="form-input" style="width:auto;max-width:240px;padding:4px 8px;font-size:0.78rem;" id="spkUserSel" onchange="SarprasPengadaan.fillFromUserSelect(this,'spk')">${this._userOptions(pg.spk_pelaksana_user_id)}</select>
                        </div>` : ''}
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
                        <div class="form-group" style="margin:0;"><label>Nama Pelaksana *</label><input class="form-input" id="spkPelNama" value="${this.esc(pg.spk_pelaksana_nama || '')}" ${ro}></div>
                        <div class="form-group" style="margin:0;"><label>Jabatan Pelaksana</label><input class="form-input" id="spkPelJab" value="${this.esc(pg.spk_pelaksana_jabatan || '')}" ${ro}></div>
                        <div class="form-group" style="margin:0;"><label>Alamat Pelaksana</label><input class="form-input" id="spkPelAlamat" value="${this.esc(pg.spk_pelaksana_alamat || '')}" ${ro}></div>
                        <div class="form-group" style="margin:0;"><label>No. HP Pelaksana</label><input class="form-input" id="spkPelHp" value="${this.esc(pg.spk_pelaksana_no_hp || '')}" ${ro}></div>
                    </div>
                </div>
                <div class="form-group">
                    <label>Rincian Pembiayaan</label>
                    <textarea class="form-input" id="spkRincian" rows="4" ${ro} placeholder="Rincian sumber dana dan nilai pembiayaan sesuai hasil survei...">${this.esc(pg.spk_rincian_pembiayaan || `Sumber Dana: ${pg.sumber_dana} — Estimasi Total: ${this.rp(pg.total_estimasi)}`)}</textarea>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                    <div>Status TTD SPK: ${this.ttdDots(pg, 'spk')}</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        ${pg.has_spk ? `<button type="button" class="btn btn-secondary btn-sm" onclick="SarprasPengadaan.openSignModal(${pg.id},'spk')">✍️ Tanda Tangan</button>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="window.open(SarprasPengadaan.printUrl('spk',{id:${pg.id}}),'_blank')">🖨️ Cetak SPK</button>` : ''}
                        ${canManage ? `<button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.saveSpk(${pg.id})">💾 Simpan SPK</button>` : ''}
                    </div>
                </div>
            `);
        });
    },

    copyPengusulTo(prefix) {
        const pg = this.currentDetail;
        if (!pg) return;
        $(`#${prefix}PelNama`).val(pg.pengusul_nama || '');
        $(`#${prefix}PelJab`).val(pg.pengusul_jabatan || '');
        $(`#${prefix}PelAlamat`).val(pg.pengusul_alamat || '');
        $(`#${prefix}PelHp`).val(pg.pengusul_no_hp || '');
        $(`#${prefix}UserSel`).val(pg.pengusul_user_id || '');
    },

    copySpkToBast() {
        const pg = this.currentDetail;
        if (!pg) return;
        $('#bastPelNama').val(pg.spk_pelaksana_nama || '');
        $('#bastPelJab').val(pg.spk_pelaksana_jabatan || '');
        $('#bastPelAlamat').val(pg.spk_pelaksana_alamat || '');
        $('#bastPelHp').val(pg.spk_pelaksana_no_hp || '');
        $('#bastJudul').val(pg.spk_judul || '');
        $('#bastUserSel').val(pg.spk_pelaksana_user_id || '');
    },

    fillFromUserSelect(sel, prefix) {
        const $opt = $(sel).find('option:selected');
        if (!$opt.val()) return;
        $(`#${prefix}PelNama`).val($opt.data('nama') || '');
        $(`#${prefix}PelJab`).val($opt.data('jab') || '');
        $(`#${prefix}PelHp`).val($opt.data('hp') || '');
    },

    saveSpk(id) {
        const payload = {
            id,
            spk_judul: $('#spkJudul').val().trim(),
            spk_nomor: $('#spkNomor').val().trim(),
            spk_tanggal: $('#spkTanggal').val(),
            spk_unit: $('#spkUnit').val().trim(),
            spk_batas_mulai: $('#spkMulai').val(),
            spk_batas_selesai: $('#spkSelesai').val(),
            spk_pelaksana_user_id: $('#spkUserSel').val() || null,
            spk_pelaksana_nama: $('#spkPelNama').val().trim(),
            spk_pelaksana_jabatan: $('#spkPelJab').val().trim(),
            spk_pelaksana_alamat: $('#spkPelAlamat').val().trim(),
            spk_pelaksana_no_hp: $('#spkPelHp').val().trim(),
            spk_rincian_pembiayaan: $('#spkRincian').val().trim(),
        };
        this.api('action=save_spk', { method: 'POST', data: payload }).done(res => {
            if (res.success) {
                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                this.loadSpkForm(id);
            } else EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
        }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan SPK.' }));
    },

    // ------------------------- TAB 4: BAST -------------------------
    renderBastTab($body) {
        $body.html(`
            <div style="margin-bottom:14px;">
                <h4 style="margin:0;">Berita Acara Serah Terima (BAST)</h4>
                <div style="font-size:0.8rem;color:#64748b;">Skala Kecil muncul setelah FPB ditandatangani Kepala Sekolah. Skala Menengah/Besar muncul setelah Dokumen Survei &amp; SPK selesai. <strong>Ketika Kepala Sekolah menandatangani BAST, barang otomatis masuk ke Data Sarpras!</strong></div>
            </div>
            <div class="form-group" style="max-width:520px;">
                <label>Pilih Permintaan Barang</label>
                <select class="form-input" id="selBastPg" onchange="SarprasPengadaan.loadBastForm(this.value)"><option value="">-- Memuat daftar... --</option></select>
            </div>
            <div id="bastFormWrap"></div>
        `);
        this.api('action=list&stage=eligible_bast').done(res => {
            const rows = res.data || [];
            if (!rows.length) {
                $('#selBastPg').html('<option value="">-- Belum ada permintaan yang siap BAST --</option>');
                $('#bastFormWrap').html('<div class="sp-empty"><p>Belum ada permintaan yang memenuhi syarat untuk BAST.</p></div>');
                return;
            }
            $('#selBastPg').html('<option value="">-- Pilih Permintaan Barang --</option>' + rows.map(r => `<option value="${r.id}">${this.esc(r.kode_registrasi)} [${r.skala.toUpperCase()}] — ${this.esc(r.pengusul_nama)} ${r.bast_synced_sarpras ? '✅ Masuk Sarpras' : (r.has_bast ? '• BAST Ada' : '')}</option>`).join(''));
        });
    },

    loadBastForm(id) {
        if (!id) { $('#bastFormWrap').empty(); return; }
        this.api(`action=get&id=${id}`).done(res => {
            const pg = res.data;
            this.currentDetail = pg;
            const today = new Date().toISOString().slice(0, 10);
            const katOpts = (sel) => '<option value="">Auto</option>' + (this.meta.kategori || []).map(k => `<option value="${k.id}" ${Number(sel) === Number(k.id) ? 'selected' : ''}>${this.esc(k.nama)}</option>`).join('');
            const ruangOpts = (sel) => '<option value="">Gudang</option>' + (this.meta.ruang || []).map(r => `<option value="${r.id}" ${Number(sel) === Number(r.id) ? 'selected' : ''}>${this.esc(r.nama)}</option>`).join('');

            const mkFiles = (list) => (list || []).map(f => `<div style="display:flex;align-items:center;gap:6px;padding:5px 8px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;font-size:0.78rem;">
                <a href="${this.esc(Sarpras.getPhotoUrl(f.file_path))}" target="_blank" style="flex:1;color:#1d4ed8;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📎 ${this.esc(f.original_name)}</a>
                <button type="button" class="btn btn-xs btn-danger" onclick="SarprasPengadaan.deleteFile(${f.id}, () => SarprasPengadaan.loadBastForm(${pg.id}))">&times;</button>
            </div>`).join('');

            $('#bastFormWrap').html(`
                ${pg.bast_synced_sarpras ? `<div style="padding:10px 14px;border-radius:10px;background:#dcfce7;border:1px solid #86efac;color:#166534;font-size:0.86rem;font-weight:600;margin-bottom:12px;">✅ Data barang dari BAST ini sudah otomatis masuk ke Data Sarpras pada ${this.esc(pg.bast_synced_at || '')}.</div>` : ''}
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:12px;">
                    <div class="form-group" style="margin:0;"><label>Nomor BAST *</label><input class="form-input" id="bastNomor" value="${this.esc(pg.bast_nomor || '')}" placeholder="Cth: 015/BAST/SARPRAS/2026"></div>
                    <div class="form-group" style="margin:0;"><label>Judul SPK / Pengadaan</label><input class="form-input" id="bastJudul" value="${this.esc(pg.bast_judul || pg.spk_judul || '')}"></div>
                    <div class="form-group" style="margin:0;"><label>Tanggal BAST *</label><input type="date" class="form-input" id="bastTanggal" value="${this.esc(pg.bast_tanggal || today)}"></div>
                </div>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                        <strong style="font-size:0.88rem;">Data Pelaksana (Yang Menyerahkan)</strong>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" class="btn btn-xs btn-secondary" onclick="SarprasPengadaan.copyPengusulTo('bast')">Salin Pengusul</button>
                            ${pg.has_spk ? `<button type="button" class="btn btn-xs btn-secondary" onclick="SarprasPengadaan.copySpkToBast()">Salin dari SPK</button>` : ''}
                            <select class="form-input" style="width:auto;max-width:220px;padding:4px 8px;font-size:0.78rem;" id="bastUserSel" onchange="SarprasPengadaan.fillFromUserSelect(this,'bast')">${this._userOptions(pg.bast_pelaksana_user_id)}</select>
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;">
                        <div class="form-group" style="margin:0;"><label>Nama Pelaksana *</label><input class="form-input" id="bastPelNama" value="${this.esc(pg.bast_pelaksana_nama || pg.spk_pelaksana_nama || '')}"></div>
                        <div class="form-group" style="margin:0;"><label>Jabatan Pelaksana</label><input class="form-input" id="bastPelJab" value="${this.esc(pg.bast_pelaksana_jabatan || pg.spk_pelaksana_jabatan || '')}"></div>
                        <div class="form-group" style="margin:0;"><label>Alamat Pelaksana</label><input class="form-input" id="bastPelAlamat" value="${this.esc(pg.bast_pelaksana_alamat || pg.spk_pelaksana_alamat || '')}"></div>
                        <div class="form-group" style="margin:0;"><label>No. HP Pelaksana</label><input class="form-input" id="bastPelHp" value="${this.esc(pg.bast_pelaksana_no_hp || pg.spk_pelaksana_no_hp || '')}"></div>
                    </div>
                    <div style="margin-top:8px;font-size:0.8rem;color:#475569;">Penerima otomatis: <strong>${this.esc(pg.bast_penerima_nama || this.meta.waka_nama)}</strong> (Waka. Sarana dan Prasarana)</div>
                </div>

                <strong style="font-size:0.88rem;display:block;margin-bottom:6px;">Rincian Barang &amp; Mapping Otomatis ke Data Sarpras</strong>
                <div class="sp-table-wrapper">
                    <table class="sp-table" id="bastItemsTable" style="min-width:980px;">
                        <thead><tr>
                            <th>Barang &amp; Spek</th><th style="width:7%;">Jml</th><th style="width:8%;">Satuan</th><th style="width:12%;">Harga Nota</th><th style="width:10%;">Total</th><th style="width:11%;">Kondisi</th><th style="width:12%;">Grup Sarpras</th><th style="width:11%;">Kategori</th><th style="width:11%;">Ruang</th>
                        </tr></thead>
                        <tbody>${(pg.items || []).map(it => {
                            const jml = it.bast_jumlah != null ? it.bast_jumlah : it.jumlah;
                            const sat = it.bast_satuan || it.satuan || 'Unit';
                            const hrg = it.bast_harga_satuan != null ? it.bast_harga_satuan : (it.survei_harga_pilih != null ? it.survei_harga_pilih : it.estimasi_harga);
                            return `<tr class="bast-row" data-id="${it.id}">
                                <td><strong>${this.esc(it.nama_barang)}</strong><br><input class="form-input bast-merk" style="margin-top:3px;font-size:0.76rem;padding:4px 6px;" value="${this.esc(it.merk || '')}" placeholder="Merk (opsional)"></td>
                                <td><input type="number" step="any" min="0.01" class="form-input bast-jml" value="${jml}" oninput="SarprasPengadaan.recalcBast()"></td>
                                <td><input class="form-input bast-sat" value="${this.esc(sat)}"></td>
                                <td><input type="number" step="any" min="0" class="form-input bast-hrg" value="${hrg}" oninput="SarprasPengadaan.recalcBast()"></td>
                                <td><div class="bast-tot" style="font-weight:700;font-size:0.82rem;padding-top:8px;">${this.rp(jml * hrg)}</div></td>
                                <td><input class="form-input bast-kond" value="${this.esc(it.bast_kondisi || 'Baik / Lengkap')}"></td>
                                <td><select class="form-input bast-grup">
                                    <option value="ahp-bhp" ${(it.target_grup || 'ahp-bhp') === 'ahp-bhp' ? 'selected' : ''}>Alat</option>
                                    <option value="angkutan" ${it.target_grup === 'angkutan' ? 'selected' : ''}>Angkutan</option>
                                    <option value="buku" ${it.target_grup === 'buku' ? 'selected' : ''}>Buku</option>
                                    <option value="" ${it.target_grup === '' ? 'selected' : ''}>Umum (Tanpa Grup)</option>
                                </select></td>
                                <td><select class="form-input bast-kat">${katOpts(it.kategori_id)}</select></td>
                                <td><select class="form-input bast-ruang">${ruangOpts(it.ruang_id || pg.ruang_id)}</select></td>
                            </tr>`;
                        }).join('')}</tbody>
                    </table>
                </div>
                <div style="text-align:right;margin:10px 0;font-size:1rem;">Total Realisasi: <strong id="bastGrandTotal" style="color:#15803d;">${this.rp(pg.bast_total_realisasi || pg.total_estimasi)}</strong></div>

                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:14px;">
                    <div class="form-group" style="margin:0;">
                        <label>Upload Foto Barang (bisa lebih dari 1)</label>
                        <input type="file" class="form-input" id="bastFotoFiles" multiple accept="image/*,.pdf">
                        <div style="display:grid;gap:4px;margin-top:6px;">${mkFiles(pg.files.bast_foto)}</div>
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Upload Bukti Bayar / Nota / Kwitansi (bisa lebih dari 1)</label>
                        <input type="file" class="form-input" id="bastBuktiFiles" multiple accept="image/*,.pdf">
                        <div style="display:grid;gap:4px;margin-top:6px;">${mkFiles(pg.files.bast_bukti)}</div>
                    </div>
                </div>

                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                    <div>Status TTD BAST: ${this.ttdDots(pg, 'bast')}</div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        ${pg.has_bast ? `<button type="button" class="btn btn-secondary btn-sm" onclick="SarprasPengadaan.openSignModal(${pg.id},'bast')">✍️ Tanda Tangan</button>
                        <button type="button" class="btn btn-secondary btn-sm" onclick="window.open(SarprasPengadaan.printUrl('bast',{id:${pg.id}}),'_blank')">🖨️ Cetak BAST</button>` : ''}
                        <button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.saveBast(${pg.id})">💾 Simpan BAST</button>
                    </div>
                </div>
            `);
            this.recalcBast();
        });
    },

    recalcBast() {
        let g = 0;
        $('#bastItemsTable .bast-row').each(function () {
            const j = parseFloat($(this).find('.bast-jml').val()) || 0;
            const h = parseFloat($(this).find('.bast-hrg').val()) || 0;
            g += j * h;
            $(this).find('.bast-tot').text(SarprasPengadaan.rp(j * h));
        });
        $('#bastGrandTotal').text(this.rp(g));
    },

    saveBast(id) {
        const items = [];
        $('#bastItemsTable .bast-row').each(function () {
            items.push({
                id: Number($(this).data('id')),
                merk: $(this).find('.bast-merk').val().trim(),
                bast_jumlah: parseFloat($(this).find('.bast-jml').val()) || 1,
                bast_satuan: $(this).find('.bast-sat').val().trim() || 'Unit',
                bast_harga_satuan: parseFloat($(this).find('.bast-hrg').val()) || 0,
                bast_kondisi: $(this).find('.bast-kond').val().trim() || 'Baik / Lengkap',
                target_grup: $(this).find('.bast-grup').val(),
                kategori_id: $(this).find('.bast-kat').val() || null,
                ruang_id: $(this).find('.bast-ruang').val() || null,
            });
        });
        const fd = new FormData();
        fd.append('id', id);
        fd.append('bast_nomor', $('#bastNomor').val().trim());
        fd.append('bast_judul', $('#bastJudul').val().trim());
        fd.append('bast_tanggal', $('#bastTanggal').val());
        fd.append('bast_pelaksana_user_id', $('#bastUserSel').val() || '');
        fd.append('bast_pelaksana_nama', $('#bastPelNama').val().trim());
        fd.append('bast_pelaksana_jabatan', $('#bastPelJab').val().trim());
        fd.append('bast_pelaksana_alamat', $('#bastPelAlamat').val().trim());
        fd.append('bast_pelaksana_no_hp', $('#bastPelHp').val().trim());
        fd.append('items', JSON.stringify(items));

        const f1 = document.getElementById('bastFotoFiles');
        if (f1 && f1.files) for (const f of f1.files) fd.append('foto_barang[]', f);
        const f2 = document.getElementById('bastBuktiFiles');
        if (f2 && f2.files) for (const f of f2.files) fd.append('bukti_bayar[]', f);

        $.ajax({
            url: `${Sarpras.state.apiUrl}pengadaan.php?action=save_bast`,
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + Sarpras.state.token },
            data: fd,
            processData: false,
            contentType: false,
        }).done(res => {
            if (res.success) {
                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                this.loadBastForm(id);
            } else EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
        }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan BAST.' }));
    },

    // ------------------------- TAB 5: LAPORAN & REKAP -------------------------
    renderLaporanTab($body) {
        $body.html(`
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:14px;">
                <div class="form-group" style="margin:0;"><label>Dari Tanggal</label><input type="date" class="form-input" id="lpFrom"></div>
                <div class="form-group" style="margin:0;"><label>Sampai Tanggal</label><input type="date" class="form-input" id="lpTo"></div>
                <div class="form-group" style="margin:0;"><label>Skala</label><select class="form-input" id="lpSkala"><option value="">Semua</option><option value="kecil">Kecil (&le;5 Jt)</option><option value="menengah">Menengah (5–25 Jt)</option><option value="besar">Besar (&gt;25 Jt)</option></select></div>
                <button type="button" class="btn btn-primary btn-sm" onclick="SarprasPengadaan.loadLaporan()">Tampilkan</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="SarprasPengadaan.exportLaporan()">📊 Excel</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="SarprasPengadaan.printLaporan()">🖨️ Cetak Rekap</button>
            </div>
            <div id="lpSummary" style="margin-bottom:14px;"></div>
            <div id="lpTable"></div>
        `);
        this.loadLaporan();
    },

    loadLaporan() {
        const qs = new URLSearchParams({
            action: 'rekap',
            date_from: $('#lpFrom').val() || '',
            date_to: $('#lpTo').val() || '',
            skala: $('#lpSkala').val() || '',
        });
        this.api(qs.toString()).done(res => {
            const s = res.data.summary;
            const rows = res.data.rows || [];
            $('#lpSummary').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px;">
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;"><small style="color:#64748b;">Total Pengadaan</small><div style="font-size:1.35rem;font-weight:800;color:#0f172a;">${s.total_pengadaan}</div></div>
                    <div style="background:#dcfce7;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;"><small style="color:#166534;">Selesai (Masuk Sarpras)</small><div style="font-size:1.35rem;font-weight:800;color:#15803d;">${s.total_selesai}</div></div>
                    <div style="background:#dbeafe;border:1px solid #bfdbfe;border-radius:12px;padding:12px 14px;"><small style="color:#1e40af;">Total Estimasi</small><div style="font-size:1.1rem;font-weight:800;color:#1d4ed8;">${this.rp(s.total_estimasi)}</div></div>
                    <div style="background:#fef3c7;border:1px solid #fde68a;border-radius:12px;padding:12px 14px;"><small style="color:#92400e;">Total Realisasi (BAST)</small><div style="font-size:1.1rem;font-weight:800;color:#b45309;">${this.rp(s.total_realisasi)}</div></div>
                </div>
            `);
            if (!rows.length) { $('#lpTable').html('<div class="sp-empty"><p>Tidak ada data pengadaan pada filter ini.</p></div>'); return; }
            $('#lpTable').html(`
                <div class="sp-table-wrapper">
                    <table class="sp-table">
                        <thead><tr><th>No. Registrasi</th><th>Tgl</th><th>Pengusul / Lokasi</th><th>Skala</th><th>Estimasi</th><th>Realisasi</th><th>Status</th><th>Cetak</th></tr></thead>
                        <tbody>${rows.map(r => `<tr>
                            <td><strong>${this.esc(r.kode_registrasi)}</strong></td>
                            <td>${this.esc(r.tanggal_permintaan)}</td>
                            <td>${this.esc(r.pengusul_nama)}<br><small style="color:#64748b;">${this.esc(r.lokasi_penempatan)}</small></td>
                            <td>${this.skalaBadge(r.skala)}</td>
                            <td>${this.rp(r.total_estimasi)}</td>
                            <td>${r.has_bast ? this.rp(r.bast_total_realisasi) : '-'}</td>
                            <td>${this.statusBadge(r)}</td>
                            <td style="white-space:nowrap;">
                                <button class="btn btn-xs btn-secondary" onclick="window.open(SarprasPengadaan.printUrl('fpb',{id:${r.id}}),'_blank')">FPB</button>
                                ${r.has_survei ? `<button class="btn btn-xs btn-secondary" onclick="window.open(SarprasPengadaan.printUrl('survei',{id:${r.id}}),'_blank')">Survei</button>` : ''}
                                ${r.has_spk ? `<button class="btn btn-xs btn-secondary" onclick="window.open(SarprasPengadaan.printUrl('spk',{id:${r.id}}),'_blank')">SPK</button>` : ''}
                                ${r.has_bast ? `<button class="btn btn-xs btn-secondary" onclick="window.open(SarprasPengadaan.printUrl('bast',{id:${r.id}}),'_blank')">BAST</button>` : ''}
                            </td>
                        </tr>`).join('')}</tbody>
                    </table>
                </div>
            `);
        });
    },

    exportLaporan() {
        const qs = new URLSearchParams({
            action: 'export_rekap',
            date_from: $('#lpFrom').val() || '',
            date_to: $('#lpTo').val() || '',
            skala: $('#lpSkala').val() || '',
            token: Sarpras.state.token,
        });
        window.open(`${Sarpras.state.apiUrl}pengadaan.php?${qs.toString()}`, '_blank');
    },

    printLaporan() {
        window.open(this.printUrl('rekap', {
            date_from: $('#lpFrom').val() || '',
            date_to: $('#lpTo').val() || '',
            skala: $('#lpSkala').val() || '',
        }), '_blank');
    },

    // =========================================================================
    // 3. MODAL TANDA TANGAN (CANVAS LANGSUNG + QR HP)
    // =========================================================================
    openSignModal(id, docType) {
        this.api(`action=get&id=${id}`).done(res => {
            const pg = res.data;
            const docLabels = { fpb: 'Formulir Permintaan Barang', survei: 'Dokumen Survei Harga', spk: 'Surat Perintah Kerja (SPK)', bast: 'BAST' };
            const roles = [
                { key: 'pengusul', label: (docType === 'spk' || docType === 'bast') ? 'Pengusul / Pelaksana' : 'Pengusul', name: (docType === 'spk' && pg.spk_pelaksana_nama) ? pg.spk_pelaksana_nama : ((docType === 'bast' && pg.bast_pelaksana_nama) ? pg.bast_pelaksana_nama : pg.pengusul_nama) },
                { key: 'waka', label: 'Waka. Sarpras', name: pg.bast_penerima_nama || pg.fpb_waka_nama || (this.meta && this.meta.waka_nama) || 'Waka. Sarpras' },
                { key: 'kepsek', label: 'Kepala Sekolah', name: pg.fpb_kepsek_nama || (this.meta && this.meta.kepsek_nama) || 'Kepala Sekolah' },
            ];
            const modalId = 'emodal-sign-pg';
            $('#' + modalId).remove();
            const cards = roles.map(rl => {
                const sig = pg[`${docType}_ttd_${rl.key}`];
                const sigUrl = sig ? Sarpras.getPhotoUrl(sig) : '';
                return `<div style="border:1px solid #e2e8f0;border-radius:12px;padding:12px;background:#f8fafc;text-align:center;">
                    <div style="font-size:0.78rem;color:#64748b;font-weight:700;text-transform:uppercase;">${rl.label}</div>
                    <div style="font-weight:700;font-size:0.88rem;margin:2px 0 8px;">${this.esc(rl.name)}</div>
                    <div style="height:68px;background:#fff;border:1px dashed #cbd5e1;border-radius:8px;display:flex;align-items:center;justify-content:center;margin-bottom:8px;">
                        ${sigUrl ? `<img src="${this.esc(sigUrl)}" style="max-height:62px;max-width:100%;object-fit:contain;">` : '<span style="font-size:0.75rem;color:#94a3b8;">Belum TTD</span>'}
                    </div>
                    <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                        <button type="button" class="btn btn-xs btn-primary" onclick="SarprasPengadaan.openCanvasPad(${id},'${docType}','${rl.key}','${this.esc(rl.label)}')">✍️ TTD Disini</button>
                        <button type="button" class="btn btn-xs btn-secondary" onclick="SarprasPengadaan.showQrSign(${id},'${docType}','${rl.key}','${this.esc(rl.label)}')">📱 QR HP</button>
                    </div>
                </div>`;
            }).join('');

            const html = `<div class="emodal-overlay show" id="${modalId}" style="z-index:99991;">
                <div class="emodal-card" style="max-width:740px;width:96%;background:#fff;border-radius:16px;overflow:hidden;">
                    <div style="padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                        <div>
                            <h3 style="margin:0;font-size:1.02rem;">Tanda Tangan — ${docLabels[docType]}</h3>
                            <small style="color:#64748b;">${this.esc(pg.kode_registrasi)} &bull; Bisa tanda tangan langsung atau scan QR lewat HP</small>
                        </div>
                        <button type="button" style="border:none;background:none;font-size:1.4rem;cursor:pointer;color:#64748b;" onclick="EModal.close(this.closest('.emodal-overlay'));SarprasPengadaan.renderCurrentTab();">&times;</button>
                    </div>
                    <div style="padding:18px 20px;">
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">${cards}</div>
                        <div id="qrSignBox" style="margin-top:14px;"></div>
                    </div>
                </div>
            </div>`;
            (document.getElementById('modalContainer') || document.body).insertAdjacentHTML('beforeend', html);
        });
    },

    showQrSign(id, docType, role, label) {
        $('#qrSignBox').html('<div style="text-align:center;padding:12px;color:#64748b;">Membuat QR tanda tangan HP...</div>');
        this.api(`action=sign_url&id=${id}&doc_type=${docType}&signer_role=${role}`).done(res => {
            if (!res.success) return;
            $('#qrSignBox').html(`
                <div style="border:1px solid #bfdbfe;background:#eff6ff;border-radius:12px;padding:14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
                    <img src="${this.esc(res.data.qr_url)}" style="width:128px;height:128px;border-radius:8px;background:#fff;padding:6px;border:1px solid #cbd5e1;" alt="QR TTD">
                    <div style="flex:1;min-width:200px;font-size:0.84rem;">
                        <strong>Scan QR ini menggunakan kamera HP (${this.esc(label)})</strong>
                        <p style="margin:6px 0;color:#475569;">Setelah tanda tangan disimpan di HP, tutup lalu buka ulang modal ini untuk melihat hasilnya.</p>
                        <input class="form-input" style="font-size:0.75rem;margin-bottom:6px;" value="${this.esc(res.data.url)}" readonly onclick="this.select()">
                        <button type="button" class="btn btn-xs btn-secondary" onclick="navigator.clipboard?.writeText('${res.data.url.replace(/'/g, "\\'")}');EModal.toast({type:'success',title:'Disalin',message:'Link tanda tangan HP berhasil disalin.'});">📋 Salin Link HP</button>
                    </div>
                </div>
            `);
        });
    },

    openCanvasPad(id, docType, role, label) {
        const modalId = 'emodal-canvas-pad';
        $('#' + modalId).remove();
        const html = `<div class="emodal-overlay show" id="${modalId}" style="z-index:99999;">
            <div class="emodal-card" style="max-width:480px;width:95%;background:#fff;border-radius:16px;overflow:hidden;">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;">
                    <h4 style="margin:0;">Tanda Tangan: ${this.esc(label)}</h4>
                    <button type="button" style="border:none;background:none;font-size:1.3rem;cursor:pointer;" onclick="EModal.close(this.closest('.emodal-overlay'))">&times;</button>
                </div>
                <div style="padding:16px 18px;">
                    <div style="border:2px dashed #94a3b8;border-radius:12px;background:#fff;touch-action:none;overflow:hidden;">
                        <canvas id="spInAppSigCanvas" style="width:100%;height:200px;display:block;cursor:crosshair;touch-action:none;"></canvas>
                    </div>
                    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
                        <button type="button" class="btn btn-secondary btn-sm" id="spSigClear">Ulangi</button>
                        <button type="button" class="btn btn-primary btn-sm" id="spSigSave">💾 Simpan TTD</button>
                    </div>
                </div>
            </div>
        </div>`;
        (document.getElementById('modalContainer') || document.body).insertAdjacentHTML('beforeend', html);

        const canvas = document.getElementById('spInAppSigCanvas');
        const ctx = canvas.getContext('2d');
        const r = canvas.getBoundingClientRect();
        const ratio = Math.max(window.devicePixelRatio || 1, 1);
        canvas.width = r.width * ratio;
        canvas.height = r.height * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f172a';
        let drawing = false, hasStroke = false;
        const pos = e => { const b = canvas.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return { x: p.clientX - b.left, y: p.clientY - b.top }; };
        const start = e => { e.preventDefault(); drawing = true; hasStroke = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
        const move = e => { if (!drawing) return; e.preventDefault(); const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); };
        const end = () => { drawing = false; };
        canvas.addEventListener('mousedown', start); canvas.addEventListener('mousemove', move); window.addEventListener('mouseup', end);
        canvas.addEventListener('touchstart', start, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); window.addEventListener('touchend', end);

        $('#spSigClear').on('click', () => { ctx.clearRect(0, 0, canvas.width, canvas.height); hasStroke = false; });
        $('#spSigSave').on('click', () => {
            if (!hasStroke) { EModal.toast({ type: 'warning', title: 'Kosong', message: 'Silakan gores tanda tangan dulu.' }); return; }
            this.api('action=save_signature', {
                method: 'POST',
                data: { id, doc_type: docType, signer_role: role, signature_data: canvas.toDataURL('image/png') }
            }).done(res => {
                if (res.success) {
                    EModal.close(document.getElementById(modalId));
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    this.openSignModal(id, docType);
                    this.renderCurrentTab();
                } else EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
            }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan TTD.' }));
        });
    }
};
