/**
 * WebApp Guru — Karyaku (My Portofolio) & Agenda Sekolah
 * Unified smooth mobile UI matching Dashboard design system
 */
(function () {
    'use strict';

    const BULAN_NAMA = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const BULAN_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const BACK_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';

    function esc(v) {
        const d = document.createElement('div');
        d.textContent = v == null ? '' : String(v);
        return d.innerHTML;
    }

    function getToken() {
        if (typeof Auth !== 'undefined' && Auth.token) return Auth.token;
        return localStorage.getItem('guru_token') || '';
    }

    function getUser() {
        try { return JSON.parse(localStorage.getItem('guru_user') || 'null') || {}; } catch (e) { return {}; }
    }

    function getSchool() {
        try { return JSON.parse(localStorage.getItem('guru_school') || 'null') || {}; } catch (e) { return {}; }
    }

    function baseUrl() {
        return ((window.GURU_CONFIG && window.GURU_CONFIG.baseUrl) || '../').replace(/\/+$/, '') + '/';
    }

    function fileUrl(relPath) {
        if (!relPath) return '';
        if (/^https?:\/\//i.test(relPath) || relPath.startsWith('data:')) return relPath;
        return baseUrl() + relPath.replace(/^\/+/, '');
    }

    function formatShortDate(tgl) {
        if (!tgl) return '-';
        const parts = String(tgl).split('-');
        if (parts.length !== 3) return tgl;
        const m = parseInt(parts[1], 10);
        const d = parseInt(parts[2], 10);
        return `${d} ${BULAN_SHORT[m] || parts[1]} ${parts[0]}`;
    }

    function showToast(msg, type = 'success') {
        if (typeof Toast !== 'undefined' && typeof Toast.show === 'function') {
            Toast.show(msg, type);
            return;
        }
        const container = document.getElementById('toastContainer');
        if (!container) { alert(msg); return; }
        const el = document.createElement('div');
        el.className = 'toast toast-' + type;
        el.style.cssText = 'background:' + (type === 'error' ? '#dc2626' : (type === 'warning' ? '#d97706' : '#059669')) + ';color:#fff;padding:11px 16px;border-radius:12px;font-size:0.84rem;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,0.18);margin-bottom:8px;';
        el.textContent = msg;
        container.appendChild(el);
        setTimeout(() => el.remove(), 3200);
    }

    async function apiGet(ep) {
        const res = await fetch(ep, { headers: { 'Authorization': 'Bearer ' + getToken() } });
        return res.json();
    }

    async function apiPostJson(ep, data) {
        const res = await fetch(ep, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + getToken(), 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        return res.json();
    }

    async function apiPostForm(ep, fd) {
        const res = await fetch(ep, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + getToken() },
            body: fd
        });
        return res.json();
    }

    function openSheet(title, bodyHtml) {
        closeSheet();
        const ov = document.createElement('div');
        ov.id = 'gkaModalOverlay';
        ov.className = 'smooth-sheet-overlay';
        ov.innerHTML = `
            <div class="smooth-sheet-card">
                <div class="smooth-sheet-handle"></div>
                <div class="smooth-sheet-head">
                    <div class="smooth-sheet-title">${esc(title)}</div>
                    <button type="button" class="smooth-sheet-close" onclick="window.GuruKaryakuAgenda.closeSheet()">✕</button>
                </div>
                <div class="smooth-sheet-body">${bodyHtml}</div>
            </div>
        `;
        ov.addEventListener('click', (e) => { if (e.target === ov) closeSheet(); });
        document.body.appendChild(ov);
        document.body.style.overflow = 'hidden';
    }

    function closeSheet() {
        const ov = document.getElementById('gkaModalOverlay');
        if (ov) ov.remove();
        document.body.style.overflow = '';
    }

    window.addEventListener('hashchange', closeSheet);

    window.GuruKaryakuAgenda = {
        closeSheet,

        // ==================== KARYAKU (MY PORTOFOLIO) ====================
        _karState: {
            tab: 'mine', // mine | bimbingan
            meta: { jenis: [], teachers: [], classes: [] },
            myWorks: [],
            bimbingan: [],
            pendingBimbingan: 0,
            teamRows: [],
            studentsCache: {}
        },

        async renderKaryaku() {
            const main = document.getElementById('appContent');
            if (!main) return;
            main.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">${BACK_SVG}</button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Karyaku</h2>
                                    <div class="subpage-hero-sub">Portofolio Karya &amp; Approval Bimbingan</div>
                                </div>
                            </div>
                            <div class="subpage-hero-actions">
                                <button type="button" class="subpage-glass-btn" onclick="GuruKaryakuAgenda.printKaryaku()" title="Cetak Rekap">🖨️</button>
                                <button type="button" class="subpage-glass-btn solid" onclick="GuruKaryakuAgenda.openAddKaryakuModal()">+ Karya</button>
                            </div>
                        </div>
                    </div>

                    <div id="gKarSummaryWrap"></div>

                    <div class="smooth-tabs">
                        <button type="button" id="gKarTabMine" class="smooth-tab-btn ${this._karState.tab === 'mine' ? 'active' : ''}" onclick="GuruKaryakuAgenda.switchKarTab('mine')">📁 Karya Saya</button>
                        <button type="button" id="gKarTabBimb" class="smooth-tab-btn ${this._karState.tab === 'bimbingan' ? 'active' : ''}" onclick="GuruKaryakuAgenda.switchKarTab('bimbingan')">
                            ✅ Bimbingan <span id="gKarBimbBadge" style="display:none;background:#ef4444;color:#fff;padding:1px 7px;border-radius:99px;font-size:0.68rem;">0</span>
                        </button>
                    </div>

                    <div id="gKarBody">
                        <div class="skeleton skeleton-card" style="height:104px;margin-bottom:10px;border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="height:104px;margin-bottom:10px;border-radius:18px;"></div>
                    </div>
                </div>
            `;

            await this._loadKaryakuData();
        },

        async _loadKaryakuData() {
            try {
                const [metaRes, listRes] = await Promise.all([
                    apiGet('api/karyaku.php?action=meta'),
                    apiGet('api/karyaku.php?action=list')
                ]);
                if (metaRes && metaRes.success) this._karState.meta = metaRes.data || this._karState.meta;
                if (listRes && listRes.success && listRes.data) {
                    this._karState.myWorks = listRes.data.my_works || [];
                    this._karState.bimbingan = listRes.data.bimbingan || [];
                    this._karState.pendingBimbingan = Number(listRes.data.pending_bimbingan || listRes.data.summary?.pending_bimbingan || 0);
                }
                const badge = document.getElementById('gKarBimbBadge');
                if (badge) {
                    if (this._karState.pendingBimbingan > 0) {
                        badge.textContent = String(this._karState.pendingBimbingan);
                        badge.style.display = 'inline-block';
                    } else {
                        badge.style.display = 'none';
                    }
                }
                this._renderKaryakuSummary();
                this._renderKaryakuTabBody();
            } catch (e) {
                const body = document.getElementById('gKarBody');
                if (body) body.innerHTML = '<div class="smooth-empty" style="color:#dc2626;">Gagal memuat data Karyaku.</div>';
            }
        },

        _renderKaryakuSummary() {
            const wrap = document.getElementById('gKarSummaryWrap');
            if (!wrap) return;
            const mine = this._karState.myWorks || [];
            const approved = mine.filter(x => x.status === 'approved').length;
            const pendingBimb = this._karState.pendingBimbingan || 0;
            wrap.innerHTML = `
                <div class="smooth-stat-grid">
                    <div class="smooth-stat-box">
                        <div class="smooth-stat-num">${mine.length}</div>
                        <div class="smooth-stat-lbl">Karya Saya</div>
                    </div>
                    <div class="smooth-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                        <div class="smooth-stat-num" style="color:#15803d;">${approved}</div>
                        <div class="smooth-stat-lbl" style="color:#15803d;">Disetujui</div>
                    </div>
                    <div class="smooth-stat-box" style="background:${pendingBimb > 0 ? '#fffbeb' : '#fff'};border-color:${pendingBimb > 0 ? '#fde68a' : '#e2e8f0'};">
                        <div class="smooth-stat-num" style="color:${pendingBimb > 0 ? '#d97706' : '#0f172a'};">${pendingBimb}</div>
                        <div class="smooth-stat-lbl" style="color:${pendingBimb > 0 ? '#b45309' : '#475569'};">Pending Bimb</div>
                    </div>
                </div>
            `;
        },

        switchKarTab(tab) {
            this._karState.tab = tab;
            const b1 = document.getElementById('gKarTabMine');
            const b2 = document.getElementById('gKarTabBimb');
            if (b1 && b2) {
                b1.classList.toggle('active', tab === 'mine');
                b2.classList.toggle('active', tab === 'bimbingan');
            }
            this._renderKaryakuTabBody();
        },

        _renderKaryakuTabBody() {
            const body = document.getElementById('gKarBody');
            if (!body) return;
            const isBimb = this._karState.tab === 'bimbingan';
            const list = isBimb ? this._karState.bimbingan : this._karState.myWorks;

            if (!list.length) {
                body.innerHTML = `
                    <div class="smooth-empty">
                        <div style="font-size:2rem;margin-bottom:6px;">${isBimb ? '✅' : '🎨'}</div>
                        <div style="font-weight:800;color:#1e293b;font-size:0.92rem;">${isBimb ? 'Belum ada karya bimbingan' : 'Belum ada karya di portofolio'}</div>
                        <div style="font-size:0.76rem;margin-top:4px;line-height:1.45;">${isBimb ? 'Karya murid yang memilih Anda sebagai Pembina akan tampil di sini untuk di-approve.' : 'Ketuk tombol + Karya di atas untuk menambah portofolio personal atau tim.'}</div>
                    </div>
                `;
                return;
            }

            body.innerHTML = list.map(it => {
                const stBg = it.status === 'approved' ? '#ecfdf5' : (it.status === 'rejected' ? '#fef2f2' : '#fffbeb');
                const stFg = it.status === 'approved' ? '#047857' : (it.status === 'rejected' ? '#dc2626' : '#b45309');
                const stTxt = it.status === 'approved' ? '✓ Disetujui' : (it.status === 'rejected' ? '✕ Ditolak' : (isBimb ? '⏳ Perlu Approval' : '⏳ Menunggu Admin'));
                const fUrl = fileUrl(it.file_path);
                const teamHtml = (it.tipe_karya === 'tim' && it.members && it.members.length)
                    ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#f8fafc;border:1px solid #f1f5f9;font-size:0.74rem;color:#334155;"><strong>👥 Tim:</strong> ${esc(it.owner_nama)} (Ketua), ${it.members.map(m => `${esc(m.nama)}${m.kelas ? ` (${esc(m.kelas)})` : ''}`).join(', ')}</div>`
                    : '';

                const fileHtml = fUrl
                    ? (it.file_type === 'pdf'
                        ? `<a href="${esc(fUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:6px 11px;border-radius:10px;background:#fef2f2;color:#dc2626;font-size:0.74rem;font-weight:700;text-decoration:none;">📄 Buka PDF (${esc(it.file_name || 'Lampiran')})</a>`
                        : `<div style="margin-top:8px;"><a href="${esc(fUrl)}" target="_blank"><img src="${esc(fUrl)}" style="max-height:160px;width:100%;border-radius:12px;border:1px solid #e2e8f0;object-fit:cover;" alt="Lampiran Karya"></a></div>`)
                    : '';

                let actionsHtml = '';
                if (isBimb) {
                    actionsHtml = `
                        <div style="display:flex;gap:8px;margin-top:11px;">
                            ${it.status !== 'approved' ? `<button type="button" onclick="GuruKaryakuAgenda.openApproveModal(${it.id}, 'approved')" style="flex:1;border:none;background:#059669;color:#fff;padding:9px 12px;border-radius:11px;font-size:0.78rem;font-weight:800;cursor:pointer;">✓ Setujui</button>` : ''}
                            ${it.status !== 'rejected' ? `<button type="button" onclick="GuruKaryakuAgenda.openApproveModal(${it.id}, 'rejected')" style="flex:1;border:1px solid #fecaca;background:#fef2f2;color:#dc2626;padding:9px 12px;border-radius:11px;font-size:0.78rem;font-weight:800;cursor:pointer;">✕ Tolak</button>` : ''}
                        </div>
                    `;
                } else if (it.is_owner && it.status !== 'approved') {
                    actionsHtml = `<div style="margin-top:10px;display:flex;justify-content:flex-end;"><button type="button" onclick="GuruKaryakuAgenda.deleteMyKarya(${it.id})" style="border:1px solid #fecaca;background:#fef2f2;color:#dc2626;padding:6px 12px;border-radius:10px;font-size:0.73rem;font-weight:700;cursor:pointer;">🗑️ Hapus</button></div>`;
                }

                return `
                    <div class="smooth-card" style="text-align:left;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                                <span style="padding:3px 9px;border-radius:99px;font-size:0.68rem;font-weight:800;background:#eef2ff;color:#4338ca;">${esc(it.jenis_nama)}</span>
                                <span style="padding:3px 8px;border-radius:99px;font-size:0.68rem;font-weight:700;background:#f1f5f9;color:#475569;">${it.tipe_karya === 'tim' ? '👥 Tim' : '👤 Personal'}</span>
                            </div>
                            <span style="padding:3px 9px;border-radius:99px;font-size:0.68rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                        </div>
                        <div style="font-family:var(--font-heading);font-weight:800;font-size:0.96rem;color:#0f172a;margin-top:8px;line-height:1.3;">${esc(it.judul)}</div>
                        <div style="font-size:0.72rem;color:#64748b;margin-top:3px;font-weight:600;">📅 ${esc(formatShortDate(it.tanggal_karya || (it.created_at || '').substring(0, 10)))}</div>
                        ${isBimb ? `<div style="font-size:0.75rem;color:#0284c7;font-weight:700;margin-top:3px;">👤 Murid: ${esc(it.owner_nama)} (${esc(it.owner_sub || '-')})</div>` : (!it.is_owner ? `<div style="font-size:0.74rem;color:#059669;font-weight:700;margin-top:3px;">👥 Karya Tim bersama ${esc(it.owner_nama)}</div>` : '')}
                        ${it.deskripsi ? `<div style="font-size:0.81rem;color:#475569;margin-top:6px;max-height:120px;overflow-y:auto;-webkit-overflow-scrolling:touch;white-space:pre-wrap;line-height:1.45;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;scrollbar-width:thin;">${esc(it.deskripsi)}</div>` : ''}
                        ${teamHtml}
                        ${fileHtml}
                        ${it.catatan_approval ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#eff6ff;color:#1e40af;font-size:0.74rem;">💬 Catatan: ${esc(it.catatan_approval)}</div>` : ''}
                        ${actionsHtml}
                    </div>
                `;
            }).join('');
        },

        openAddKaryakuModal() {
            const jenis = this._karState.meta.jenis || [];
            this._karState.teamRows = [];
            const jenisOpts = ['<option value="">-- Pilih Jenis Karya --</option>'].concat(
                jenis.map(j => `<option value="${j.id}">${esc(j.nama)}</option>`)
            ).join('');

            const now = new Date();
            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

            openSheet('Tambah Karya Baru', `
                <div style="display:grid;gap:12px;">
                    <div>
                        <label class="smooth-field-lbl">Judul Karya *</label>
                        <input id="gKarJudul" class="smooth-input" type="text" placeholder="Contoh: Modul Ajar Interaktif / PTK / Media Pembelajaran">
                    </div>
                    <div>
                        <label class="smooth-field-lbl">Tanggal Karya *</label>
                        <input id="gKarTanggal" class="smooth-input" type="date" value="${todayStr}">
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                        <div>
                            <label class="smooth-field-lbl">Jenis Karya *</label>
                            <select id="gKarJenis" class="smooth-input">${jenisOpts}</select>
                        </div>
                        <div>
                            <label class="smooth-field-lbl">Tipe Karya *</label>
                            <select id="gKarTipe" class="smooth-input" onchange="GuruKaryakuAgenda._onKarTipeChange()">
                                <option value="personal">👤 Personal</option>
                                <option value="tim">👥 Tim</option>
                            </select>
                        </div>
                    </div>
                    <div id="gKarTeamBox" style="display:none;padding:12px;border-radius:14px;background:#f8fafc;border:1.5px dashed #cbd5e1;">
                        <div style="font-weight:800;font-size:0.8rem;color:#0f172a;margin-bottom:4px;">👥 Pilih Anggota Tim</div>
                        <div style="font-size:0.72rem;color:#64748b;margin-bottom:10px;">Setelah approval Admin, karya otomatis muncul di portofolio semua anggota tim.</div>
                        <div id="gKarTeamRows"></div>
                        <button type="button" onclick="GuruKaryakuAgenda.addTeamRow()" style="margin-top:6px;border:1px solid #bfdbfe;background:#eff6ff;color:#1d4ed8;padding:7px 12px;border-radius:10px;font-size:0.76rem;font-weight:700;cursor:pointer;">+ Tambah Anggota Tim</button>
                    </div>
                    <div>
                        <label class="smooth-field-lbl">Deskripsi Karya</label>
                        <textarea id="gKarDesk" class="smooth-input" rows="3" placeholder="Jelaskan secara singkat tentang karya Anda..."></textarea>
                    </div>
                    <div>
                        <label class="smooth-field-lbl">Lampiran (Gambar / PDF, maks 5MB)</label>
                        <input id="gKarFile" class="smooth-input" type="file" accept="image/*,.pdf" style="padding:9px;">
                    </div>
                    <div style="font-size:0.73rem;color:#b45309;background:#fffbeb;border:1px solid #fde68a;padding:9px 11px;border-radius:11px;">⏳ Karya guru yang disimpan akan berstatus <strong>Menunggu Approval Admin</strong>.</div>
                    <button type="button" id="btnGKarSubmit" class="smooth-btn-primary" onclick="GuruKaryakuAgenda.submitKaryaku()">💾 Simpan Karya</button>
                </div>
            `);
        },

        openApproveModal(id, decision) {
            const it = (this._karState.bimbingan || []).find(x => Number(x.id) === Number(id));
            const isReject = decision === 'rejected';
            openSheet(isReject ? 'Tolak Karya Murid' : 'Setujui Karya Murid', `
                <div style="display:grid;gap:12px;">
                    ${it ? `
                        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:11px 12px;">
                            <div style="font-weight:800;font-size:0.9rem;color:#0f172a;">${esc(it.judul)}</div>
                            <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">👤 ${esc(it.owner_nama)} (${esc(it.owner_sub || '-')})</div>
                        </div>
                    ` : ''}
                    <div>
                        <label class="smooth-field-lbl">${isReject ? 'Alasan Penolakan / Revisi *' : 'Catatan Apresiasi (Opsional)'}</label>
                        <textarea id="gKarApproveNote" class="smooth-input" rows="3" placeholder="${isReject ? 'Tuliskan alasan penolakan atau saran perbaikan...' : 'Misal: Karya sangat kreatif dan bermanfaat!'}"></textarea>
                    </div>
                    <button type="button" id="btnGKarApproveSubmit" onclick="GuruKaryakuAgenda.submitApproveBimbingan(${id}, '${decision}')" style="width:100%;padding:12px;border:none;border-radius:14px;background:${isReject ? '#dc2626' : '#059669'};color:#fff;font-weight:800;font-size:0.88rem;cursor:pointer;">
                        ${isReject ? '✕ Konfirmasi Tolak' : '✓ Konfirmasi Setujui'}
                    </button>
                </div>
            `);
        },

        async submitApproveBimbingan(id, decision) {
            const catatan = (document.getElementById('gKarApproveNote')?.value || '').trim();
            if (decision === 'rejected' && !catatan) {
                showToast('Alasan penolakan wajib diisi.', 'warning');
                return;
            }
            const btn = document.getElementById('btnGKarApproveSubmit');
            if (btn) { btn.disabled = true; btn.textContent = 'Memproses...'; }
            try {
                const res = await apiPostJson('api/karyaku.php?action=approve', { id, status: decision, catatan_approval: catatan });
                if (res && res.success) {
                    closeSheet();
                    showToast(res.message || 'Status karya diperbarui.', 'success');
                    await this._loadKaryakuData();
                } else {
                    showToast(res?.message || 'Gagal memproses approval.', 'error');
                }
            } catch (e) {
                showToast('Gagal menghubungi server.', 'error');
            } finally {
                if (btn) btn.disabled = false;
            }
        },

        _onKarTipeChange() {
            const tipe = document.getElementById('gKarTipe')?.value;
            const box = document.getElementById('gKarTeamBox');
            if (!box) return;
            box.style.display = tipe === 'tim' ? 'block' : 'none';
            if (tipe === 'tim' && this._karState.teamRows.length === 0) {
                this.addTeamRow();
            }
        },

        addTeamRow() {
            const idx = Date.now() + Math.floor(Math.random() * 1000);
            this._karState.teamRows.push({ key: idx, member_type: 'guru', kelas: '', member_id: '' });
            this._renderTeamRows();
        },

        removeTeamRow(key) {
            this._karState.teamRows = this._karState.teamRows.filter(r => r.key !== key);
            this._renderTeamRows();
        },

        async _onTeamRowTypeChange(key, mtype) {
            const row = this._karState.teamRows.find(r => r.key === key);
            if (!row) return;
            row.member_type = mtype;
            row.kelas = '';
            row.member_id = '';
            this._renderTeamRows();
        },

        async _onTeamRowKelasChange(key, kelas) {
            const row = this._karState.teamRows.find(r => r.key === key);
            if (!row) return;
            row.kelas = kelas;
            row.member_id = '';
            if (kelas && !this._karState.studentsCache[kelas]) {
                const res = await apiGet('api/karyaku.php?action=students&kelas=' + encodeURIComponent(kelas));
                this._karState.studentsCache[kelas] = (res && res.success) ? (res.data || []) : [];
            }
            this._renderTeamRows();
        },

        _onTeamRowMemberChange(key, mid) {
            const row = this._karState.teamRows.find(r => r.key === key);
            if (row) row.member_id = mid;
        },

        _renderTeamRows() {
            const wrap = document.getElementById('gKarTeamRows');
            if (!wrap) return;
            const curUid = Number(getUser().id || 0);
            const teachers = (this._karState.meta.teachers || []).filter(t => Number(t.id) !== curUid);
            const classes = this._karState.meta.classes || [];

            wrap.innerHTML = this._karState.teamRows.map(r => {
                let pickerHtml = '';
                if (r.member_type === 'guru') {
                    const opts = ['<option value="">-- Pilih Nama Guru / PTK --</option>'].concat(
                        teachers.map(t => `<option value="${t.id}" ${String(r.member_id) === String(t.id) ? 'selected' : ''}>${esc(t.nama_lengkap)}</option>`)
                    ).join('');
                    pickerHtml = `<select class="smooth-input" style="padding:8px 10px;font-size:0.8rem;" onchange="GuruKaryakuAgenda._onTeamRowMemberChange(${r.key}, this.value)">${opts}</select>`;
                } else {
                    const kOpts = ['<option value="">-- Kelas --</option>'].concat(
                        classes.map(c => `<option value="${esc(c)}" ${r.kelas === c ? 'selected' : ''}>${esc(c)}</option>`)
                    ).join('');
                    const studs = this._karState.studentsCache[r.kelas] || [];
                    const sOpts = ['<option value="">-- Pilih Murid --</option>'].concat(
                        studs.map(s => `<option value="${s.id}" ${String(r.member_id) === String(s.id) ? 'selected' : ''}>${esc(s.nama)} (${esc(s.nis || '')})</option>`)
                    ).join('');
                    pickerHtml = `
                        <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:6px;">
                            <select class="smooth-input" style="padding:8px;font-size:0.78rem;" onchange="GuruKaryakuAgenda._onTeamRowKelasChange(${r.key}, this.value)">${kOpts}</select>
                            <select class="smooth-input" style="padding:8px;font-size:0.78rem;" onchange="GuruKaryakuAgenda._onTeamRowMemberChange(${r.key}, this.value)">${sOpts}</select>
                        </div>
                    `;
                }

                return `
                    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:9px;margin-bottom:8px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                            <select onchange="GuruKaryakuAgenda._onTeamRowTypeChange(${r.key}, this.value)" style="padding:5px 8px;border:1px solid #e2e8f0;background:#f8fafc;border-radius:8px;font-size:0.74rem;font-weight:700;">
                                <option value="guru" ${r.member_type === 'guru' ? 'selected' : ''}>👨‍🏫 Rekan Guru / PTK</option>
                                <option value="student" ${r.member_type === 'student' ? 'selected' : ''}>🎓 Murid</option>
                            </select>
                            <button type="button" onclick="GuruKaryakuAgenda.removeTeamRow(${r.key})" style="border:none;background:#fee2e2;color:#dc2626;border-radius:8px;padding:4px 9px;font-size:0.72rem;font-weight:700;cursor:pointer;">Hapus</button>
                        </div>
                        ${pickerHtml}
                    </div>
                `;
            }).join('');
        },

        async submitKaryaku() {
            const judul = (document.getElementById('gKarJudul')?.value || '').trim();
            const jenisId = document.getElementById('gKarJenis')?.value || '';
            const tanggalKarya = (document.getElementById('gKarTanggal')?.value || '').trim();
            const tipe = document.getElementById('gKarTipe')?.value || 'personal';
            const desk = (document.getElementById('gKarDesk')?.value || '').trim();
            const fileEl = document.getElementById('gKarFile');

            if (!judul) { showToast('Judul karya wajib diisi.', 'warning'); return; }
            if (!tanggalKarya) { showToast('Tanggal karya wajib diisi.', 'warning'); return; }
            if (!jenisId) { showToast('Jenis karya wajib dipilih.', 'warning'); return; }

            const members = this._karState.teamRows
                .filter(r => r.member_id)
                .map(r => ({ member_type: r.member_type, member_id: Number(r.member_id), member_kelas: r.kelas || '' }));
            if (tipe === 'tim' && members.length === 0) {
                showToast('Pilih minimal 1 anggota tim.', 'warning');
                return;
            }

            const btn = document.getElementById('btnGKarSubmit');
            if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

            const fd = new FormData();
            fd.append('judul', judul);
            fd.append('tanggal_karya', tanggalKarya);
            fd.append('jenis_id', jenisId);
            fd.append('tipe_karya', tipe);
            fd.append('deskripsi', desk);
            fd.append('members', JSON.stringify(members));
            if (fileEl && fileEl.files && fileEl.files[0]) {
                fd.append('lampiran', fileEl.files[0]);
            }

            try {
                const res = await apiPostForm('api/karyaku.php?action=create', fd);
                if (res && res.success) {
                    closeSheet();
                    showToast(res.message || 'Karya berhasil disimpan!', 'success');
                    await this._loadKaryakuData();
                } else {
                    showToast(res?.message || 'Gagal menyimpan karya.', 'error');
                }
            } catch (e) {
                showToast('Gagal menghubungi server.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Karya'; }
            }
        },

        async deleteMyKarya(id) {
            if (!confirm('Hapus karya ini?')) return;
            const res = await apiPostJson('api/karyaku.php?action=delete', { id });
            if (res && res.success) {
                showToast(res.message, 'success');
                await this._loadKaryakuData();
            } else {
                showToast(res?.message || 'Gagal menghapus karya.', 'error');
            }
        },

        printKaryaku() {
            const user = getUser();
            const school = getSchool();
            const list = this._karState.myWorks || [];
            const rows = list.length ? list.map((it, i) => {
                const tim = it.tipe_karya === 'tim' && it.members.length
                    ? '<br><small>Tim: ' + esc(it.owner_nama) + ', ' + it.members.map(m => esc(m.nama)).join(', ') + '</small>'
                    : '';
                const st = it.status === 'approved' ? 'Disetujui' : (it.status === 'rejected' ? 'Ditolak' : 'Menunggu Approval');
                const tglTxt = formatShortDate(it.tanggal_karya || (it.created_at || '').substring(0, 10));
                return `<tr><td>${i + 1}</td><td style="white-space:nowrap;">${esc(tglTxt)}</td><td style="text-align:left;"><strong>${esc(it.judul)}</strong>${it.deskripsi ? '<br><small>' + esc(it.deskripsi) + '</small>' : ''}${tim}</td><td>${esc(it.jenis_nama)}</td><td>${it.tipe_karya === 'tim' ? 'Tim' : 'Personal'}</td><td><strong>${st}</strong></td></tr>`;
            }).join('') : '<tr><td colspan="6" style="padding:18px;color:#64748b;">Belum ada karya.</td></tr>';

            const w = window.open('', '_blank', 'width=960,height=720');
            w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Rekapitulasi Karyaku — ${esc(user.nama_lengkap || '')}</title><style>
                @page { size: A4 portrait; margin: 14mm; }
                body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 14px; }
                .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
                table { width:100%; border-collapse:collapse; margin-top:10px; }
                th, td { border:1px solid #cbd5e1; padding:6px; text-align:center; vertical-align:top; }
                th { background:#f1f5f9 !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            </style></head><body>
                <div class="kop">
                    <h2 style="margin:0;text-transform:uppercase;">${esc(school.nama || 'E-Portal Sekolah')}</h2>
                    <div style="font-weight:700;color:#1565C0;margin-top:2px;">REKAPITULASI PORTOFOLIO KARYAKU (GURU / PTK)</div>
                </div>
                <div><strong>Nama:</strong> ${esc(user.nama_lengkap || '-')} &bull; <strong>Dicetak:</strong> ${new Date().toLocaleString('id-ID')}</div>
                <table>
                    <thead><tr><th>No</th><th>Tanggal</th><th style="text-align:left;">Judul &amp; Deskripsi Karya</th><th>Jenis Karya</th><th>Tipe</th><th>Status</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>`);
            w.document.close();
        },

        // ==================== AGENDA SEKOLAH (GURU) ====================
        _agState: {
            tab: 'list', // list | rekap
            tahun: new Date().getFullYear(),
            bulan: 0,
            jenis_id: '',
            data: null
        },

        async renderAgenda() {
            const main = document.getElementById('appContent');
            if (!main) return;
            main.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">${BACK_SVG}</button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Agenda Sekolah</h2>
                                    <div class="subpage-hero-sub">Jadwal Kegiatan &amp; Update Pelaksanaan</div>
                                </div>
                            </div>
                            <div class="subpage-hero-actions">
                                <div id="gAgYearWrap">
                                    <select class="subpage-glass-select" onchange="GuruKaryakuAgenda.selectAgYear(this.value)">
                                        <option value="${this._agState.tahun}">${this._agState.tahun}</option>
                                    </select>
                                </div>
                                <button type="button" class="subpage-glass-btn" onclick="GuruKaryakuAgenda.printAgenda()" title="Cetak Laporan">🖨️</button>
                            </div>
                        </div>
                    </div>

                    <div class="smooth-tabs">
                        <button type="button" id="gAgTabList" class="smooth-tab-btn ${this._agState.tab === 'list' ? 'active' : ''}" onclick="GuruKaryakuAgenda.switchAgTab('list')">📅 Daftar Agenda</button>
                        <button type="button" id="gAgTabRekap" class="smooth-tab-btn ${this._agState.tab === 'rekap' ? 'active' : ''}" onclick="GuruKaryakuAgenda.switchAgTab('rekap')">📊 Rekapitulasi</button>
                    </div>

                    <div id="gAgBody">
                        <div class="smooth-stat-grid">
                            <div class="skeleton" style="height:60px;border-radius:15px;"></div>
                            <div class="skeleton" style="height:60px;border-radius:15px;"></div>
                            <div class="skeleton" style="height:60px;border-radius:15px;"></div>
                        </div>
                        <div class="skeleton skeleton-card" style="height:98px;margin-bottom:10px;border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="height:98px;border-radius:18px;"></div>
                    </div>
                </div>
            `;
            await this._loadAgendaData();
        },

        async _loadAgendaData() {
            const st = this._agState;
            const qs = new URLSearchParams({ action: 'list', tahun: st.tahun, bulan: st.bulan, jenis_id: st.jenis_id }).toString();
            try {
                const res = await apiGet('api/agenda.php?' + qs);
                if (res && res.success) this._agState.data = res.data;
                this._renderAgendaBody();
            } catch (e) {
                const b = document.getElementById('gAgBody');
                if (b) b.innerHTML = '<div class="smooth-empty" style="color:#dc2626;">Gagal memuat Agenda Sekolah.</div>';
            }
        },

        switchAgTab(tab) {
            this._agState.tab = tab;
            const b1 = document.getElementById('gAgTabList');
            const b2 = document.getElementById('gAgTabRekap');
            if (b1 && b2) {
                b1.classList.toggle('active', tab === 'list');
                b2.classList.toggle('active', tab === 'rekap');
            }
            this._renderAgendaBody();
        },

        selectAgYear(y) {
            this._agState.tahun = Number(y) || new Date().getFullYear();
            this._loadAgendaData();
        },

        selectAgMonth(m) {
            this._agState.bulan = Number(m);
            this._loadAgendaData();
        },

        _renderAgendaBody() {
            const body = document.getElementById('gAgBody');
            if (!body) return;
            const d = this._agState.data || { items: [], monthly_recap: [], summary: {}, years: [this._agState.tahun], jenis: [] };
            const s = d.summary || {};
            const years = Array.isArray(d.years) && d.years.length ? d.years : [this._agState.tahun];
            const yWrap = document.getElementById('gAgYearWrap');
            if (yWrap) {
                yWrap.innerHTML = `
                    <select class="subpage-glass-select" onchange="GuruKaryakuAgenda.selectAgYear(this.value)">
                        ${years.map(y => `<option value="${y}" ${Number(this._agState.tahun) === Number(y) ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                `;
            }

            if (this._agState.tab === 'rekap') {
                const mr = d.monthly_recap || [];
                body.innerHTML = `
                    <div class="smooth-stat-grid">
                        <div class="smooth-stat-box">
                            <div class="smooth-stat-num">${s.total || 0}</div>
                            <div class="smooth-stat-lbl">Total</div>
                        </div>
                        <div class="smooth-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                            <div class="smooth-stat-num" style="color:#15803d;">${s.dilaksanakan || 0}</div>
                            <div class="smooth-stat-lbl" style="color:#15803d;">Terlaksana</div>
                        </div>
                        <div class="smooth-stat-box" style="background:#fef2f2;border-color:#fecaca;">
                            <div class="smooth-stat-num" style="color:#dc2626;">${s.tidak_dilaksanakan || 0}</div>
                            <div class="smooth-stat-lbl" style="color:#dc2626;">Tdk Terlaksana</div>
                        </div>
                    </div>
                    <div class="smooth-card" style="padding:14px 12px;overflow-x:auto;">
                        <div style="font-family:var(--font-heading);font-weight:800;font-size:0.9rem;color:#0f172a;margin-bottom:10px;">📊 Rekapitulasi Tahun ${this._agState.tahun}</div>
                        <table style="width:100%;border-collapse:collapse;font-size:0.78rem;">
                            <thead>
                                <tr style="background:#f8fafc;color:#475569;">
                                    <th style="padding:8px 6px;text-align:left;border-bottom:1.5px solid #e2e8f0;">Bulan</th>
                                    <th style="padding:8px 4px;border-bottom:1.5px solid #e2e8f0;">Total</th>
                                    <th style="padding:8px 4px;border-bottom:1.5px solid #e2e8f0;">Selesai</th>
                                    <th style="padding:8px 4px;border-bottom:1.5px solid #e2e8f0;">Batal</th>
                                    <th style="padding:8px 4px;border-bottom:1.5px solid #e2e8f0;">%</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${mr.map(r => `
                                    <tr>
                                        <td style="padding:8px 6px;border-bottom:1px solid #f1f5f9;font-weight:700;color:#0f172a;">${esc(r.nama_bulan)}</td>
                                        <td style="padding:8px 4px;text-align:center;border-bottom:1px solid #f1f5f9;font-weight:600;">${r.total}</td>
                                        <td style="padding:8px 4px;text-align:center;border-bottom:1px solid #f1f5f9;color:#059669;font-weight:800;">${r.dilaksanakan}</td>
                                        <td style="padding:8px 4px;text-align:center;border-bottom:1px solid #f1f5f9;color:#dc2626;font-weight:700;">${r.tidak_dilaksanakan}</td>
                                        <td style="padding:8px 4px;text-align:center;border-bottom:1px solid #f1f5f9;font-weight:800;color:#1565C0;">${r.persentase}%</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `;
                return;
            }

            let monthPills = `<button type="button" class="smooth-pill ${this._agState.bulan === 0 ? 'active' : ''}" onclick="GuruKaryakuAgenda.selectAgMonth(0)">Semua</button>`;
            for (let m = 1; m <= 12; m++) {
                monthPills += `<button type="button" class="smooth-pill ${this._agState.bulan === m ? 'active' : ''}" onclick="GuruKaryakuAgenda.selectAgMonth(${m})">${BULAN_SHORT[m]}</button>`;
            }

            const items = d.items || [];
            const grouped = {};
            items.forEach(it => {
                if (!grouped[it.bulan]) grouped[it.bulan] = [];
                grouped[it.bulan].push(it);
            });
            const months = Object.keys(grouped).map(Number).sort((a, b) => a - b);

            const listHtml = months.length ? months.map(m => `
                <div style="display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px;">
                    <div style="font-family:var(--font-heading);font-weight:800;font-size:0.86rem;color:#1e293b;">📆 ${BULAN_NAMA[m]} ${this._agState.tahun}</div>
                    <span style="font-size:0.7rem;font-weight:800;color:#64748b;background:#e2e8f0;padding:2px 8px;border-radius:99px;">${grouped[m].length}</span>
                </div>
                ${grouped[m].map(it => {
                    const stBg = it.status_pelaksanaan === 'dilaksanakan' ? '#ecfdf5' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fef2f2' : '#eff6ff');
                    const stFg = it.status_pelaksanaan === 'dilaksanakan' ? '#047857' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#dc2626' : '#1d4ed8');
                    const stTxt = it.status_pelaksanaan === 'dilaksanakan' ? '✓ Dilaksanakan' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '✕ Tidak Dilaksanakan' : '📅 Direncanakan');
                    const accent = it.jenis_warna || '#1565C0';
                    const docUrl = fileUrl(it.dokumentasi_path);
                    const dateTxt = formatShortDate(it.tanggal) + (it.tanggal_selesai && it.tanggal_selesai !== it.tanggal ? ' – ' + formatShortDate(it.tanggal_selesai) : '');
                    return `
                        <div class="smooth-card" style="border-left:4px solid ${esc(accent)};text-align:left;">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span style="font-size:0.72rem;font-weight:800;color:${esc(accent)};">${esc(dateTxt)}${it.waktu ? ' • ' + esc(it.waktu) : ''}</span>
                                <span style="padding:3px 9px;border-radius:99px;font-size:0.68rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                            </div>
                            <div style="font-family:var(--font-heading);font-weight:800;font-size:0.95rem;color:#0f172a;margin-top:6px;line-height:1.3;">${esc(it.judul)}</div>
                            <div style="font-size:0.74rem;color:#64748b;margin-top:3px;">🏷️ ${esc(it.jenis_nama)} • 👤 PJ: <strong style="color:#334155;">${esc(it.pj_nama || '-')}</strong></div>
                            ${it.deskripsi ? `<div style="font-size:0.81rem;color:#475569;margin-top:6px;max-height:120px;overflow-y:auto;-webkit-overflow-scrolling:touch;white-space:pre-wrap;line-height:1.45;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;scrollbar-width:thin;">${esc(it.deskripsi)}</div>` : ''}
                            ${it.catatan_pelaksanaan ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;font-size:0.74rem;background:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fef2f2' : '#f0fdf4'};color:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#991b1b' : '#166534'};"><strong>${it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Alasan:' : 'Catatan:'}</strong> ${esc(it.catatan_pelaksanaan)}</div>` : ''}
                            ${docUrl ? `<div style="margin-top:8px;"><a href="${esc(docUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:#eff6ff;font-size:0.74rem;font-weight:700;color:#1d4ed8;text-decoration:none;">📎 Lihat Dokumentasi</a></div>` : ''}
                            ${it.can_update_pelaksanaan ? `<div style="margin-top:10px;"><button type="button" onclick="GuruKaryakuAgenda.openPelaksanaanModal(${it.id})" style="width:100%;border:none;background:var(--primary-gradient);color:#fff;padding:9px 12px;border-radius:11px;font-size:0.77rem;font-weight:800;cursor:pointer;">⚡ Update Pelaksanaan</button></div>` : ''}
                        </div>
                    `;
                }).join('')}
            `).join('') : `
                <div class="smooth-empty">
                    <div style="font-size:1.9rem;margin-bottom:6px;">📅</div>
                    <div style="font-weight:800;color:#1e293b;font-size:0.9rem;">Belum ada agenda sekolah</div>
                    <div style="font-size:0.76rem;margin-top:3px;">Tidak ada kegiatan tercatat pada periode yang dipilih.</div>
                </div>
            `;

            body.innerHTML = `
                <div class="smooth-stat-grid">
                    <div class="smooth-stat-box">
                        <div class="smooth-stat-num">${s.total || 0}</div>
                        <div class="smooth-stat-lbl">Total</div>
                    </div>
                    <div class="smooth-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                        <div class="smooth-stat-num" style="color:#15803d;">${s.dilaksanakan || 0}</div>
                        <div class="smooth-stat-lbl" style="color:#15803d;">Terlaksana</div>
                    </div>
                    <div class="smooth-stat-box" style="background:#fef2f2;border-color:#fecaca;">
                        <div class="smooth-stat-num" style="color:#dc2626;">${s.tidak_dilaksanakan || 0}</div>
                        <div class="smooth-stat-lbl" style="color:#dc2626;">Batal</div>
                    </div>
                </div>
                <div class="smooth-pill-strip" id="gAgMonthStrip">${monthPills}</div>
                ${listHtml}
            `;

            const activePill = body.querySelector('#gAgMonthStrip .smooth-pill.active');
            if (activePill && activePill.scrollIntoView) {
                activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        },

        openPelaksanaanModal(id) {
            const it = (this._agState.data?.items || []).find(x => Number(x.id) === Number(id));
            if (!it) return;
            const cur = it.status_pelaksanaan === 'direncanakan' ? 'dilaksanakan' : it.status_pelaksanaan;
            openSheet('Update Pelaksanaan Agenda', `
                <div style="display:grid;gap:12px;">
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:11px 12px;">
                        <div style="font-weight:800;font-size:0.9rem;color:#0f172a;">${esc(it.judul)}</div>
                        <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">📅 ${esc(formatShortDate(it.tanggal))} • ${esc(it.jenis_nama)}</div>
                    </div>
                    <div>
                        <label class="smooth-field-lbl">Status Pelaksanaan *</label>
                        <select id="gAgPelStatus" class="smooth-input" onchange="GuruKaryakuAgenda._togglePelFields()">
                            <option value="dilaksanakan" ${cur === 'dilaksanakan' ? 'selected' : ''}>✅ Dilaksanakan</option>
                            <option value="tidak_dilaksanakan" ${cur === 'tidak_dilaksanakan' ? 'selected' : ''}>❌ Tidak Dilaksanakan</option>
                        </select>
                    </div>
                    <div id="gAgPelDocWrap" style="${cur === 'dilaksanakan' ? '' : 'display:none;'}">
                        <label class="smooth-field-lbl">Upload Dokumentasi (Foto / PDF, maks 5MB)</label>
                        <input id="gAgPelFile" class="smooth-input" type="file" accept="image/*,.pdf" style="padding:9px;">
                    </div>
                    <div>
                        <label id="gAgPelNoteLbl" class="smooth-field-lbl">${cur === 'tidak_dilaksanakan' ? 'Alasan Tidak Dilaksanakan *' : 'Catatan Kegiatan'}</label>
                        <textarea id="gAgPelNote" class="smooth-input" rows="3" placeholder="Tuliskan catatan pelaksanaan...">${esc(it.catatan_pelaksanaan || '')}</textarea>
                    </div>
                    <button type="button" id="btnGAgPelSubmit" class="smooth-btn-primary" onclick="GuruKaryakuAgenda.submitPelaksanaan(${it.id})">💾 Simpan Update</button>
                </div>
            `);
        },

        _togglePelFields() {
            const st = document.getElementById('gAgPelStatus')?.value;
            const docW = document.getElementById('gAgPelDocWrap');
            const lbl = document.getElementById('gAgPelNoteLbl');
            if (docW) docW.style.display = st === 'dilaksanakan' ? 'block' : 'none';
            if (lbl) lbl.textContent = st === 'tidak_dilaksanakan' ? 'Alasan Tidak Dilaksanakan *' : 'Catatan Kegiatan';
        },

        async submitPelaksanaan(id) {
            const st = document.getElementById('gAgPelStatus')?.value || 'dilaksanakan';
            const note = (document.getElementById('gAgPelNote')?.value || '').trim();
            if (st === 'tidak_dilaksanakan' && !note) {
                showToast('Catatan alasan tidak dilaksanakan wajib diisi.', 'warning');
                return;
            }
            const btn = document.getElementById('btnGAgPelSubmit');
            if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
            const fd = new FormData();
            fd.append('id', String(id));
            fd.append('status_pelaksanaan', st);
            fd.append('catatan_pelaksanaan', note);
            const fEl = document.getElementById('gAgPelFile');
            if (st === 'dilaksanakan' && fEl && fEl.files && fEl.files[0]) {
                fd.append('dokumentasi', fEl.files[0]);
            }
            try {
                const res = await apiPostForm('api/agenda.php?action=update_pelaksanaan', fd);
                if (res && res.success) {
                    closeSheet();
                    showToast(res.message || 'Pelaksanaan diperbarui.', 'success');
                    await this._loadAgendaData();
                } else {
                    showToast(res?.message || 'Gagal memperbarui pelaksanaan.', 'error');
                }
            } catch (e) {
                showToast('Gagal menghubungi server.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Update'; }
            }
        },

        printAgenda() {
            const d = this._agState.data || { items: [], summary: {} };
            const school = getSchool();
            const rows = (d.items || []).map((it, i) => `
                <tr>
                    <td>${i + 1}</td>
                    <td>${esc(it.tanggal)}</td>
                    <td style="text-align:left;"><strong>${esc(it.judul)}</strong>${it.deskripsi ? '<br><small>' + esc(it.deskripsi) + '</small>' : ''}</td>
                    <td>${esc(it.jenis_nama)}</td>
                    <td>${esc(it.pj_nama || '-')}</td>
                    <td>${it.status_pelaksanaan === 'dilaksanakan' ? 'Dilaksanakan' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Tidak Dilaksanakan' : 'Direncanakan')}</td>
                    <td style="text-align:left;">${esc(it.catatan_pelaksanaan || '-')}</td>
                </tr>
            `).join('') || '<tr><td colspan="7">Belum ada agenda.</td></tr>';
            const w = window.open('', '_blank', 'width=1050,height=740');
            w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Agenda Sekolah</title><style>
                @page { size: A4 landscape; margin: 12mm; }
                body { font-family: Arial, sans-serif; font-size: 11px; padding: 14px; }
                table { width:100%; border-collapse:collapse; margin-top:10px; }
                th, td { border:1px solid #cbd5e1; padding:6px; text-align:center; vertical-align:top; }
                th { background:#f1f5f9 !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            </style></head><body>
                <h2 style="margin:0;text-transform:uppercase;">${esc(school.nama || 'E-Portal Sekolah')} — LAPORAN AGENDA SEKOLAH (${this._agState.tahun})</h2>
                <table><thead><tr><th>No</th><th>Tanggal</th><th style="text-align:left;">Agenda</th><th>Jenis</th><th>PJ</th><th>Status</th><th style="text-align:left;">Catatan</th></tr></thead><tbody>${rows}</tbody></table>
                <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>`);
            w.document.close();
        }
    };
})();
