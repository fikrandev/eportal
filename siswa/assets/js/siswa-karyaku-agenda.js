/**
 * WebApp Murid — Karyaku (My Portofolio) & Agenda Sekolah
 * Unified smooth mobile UI matching Dashboard design system
 */
(function () {
    'use strict';

    const BULAN_NAMA = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const BULAN_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const BACK_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>';

    function ensureStyles() {
        if (document.getElementById('skaSmoothStyle')) return;
        const st = document.createElement('style');
        st.id = 'skaSmoothStyle';
        st.textContent = `
            @keyframes skaFade { from { opacity: 0; } to { opacity: 1; } }
            @keyframes skaSlide { from { transform: translateY(100%); } to { transform: translateY(0); } }
            @keyframes skaShimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
            .ska-hero { background: var(--primary-gradient, linear-gradient(135deg,#1565C0 0%,#0D47A1 100%)); color: #fff; padding: 15px 16px 18px; border-radius: 0 0 24px 24px; margin: -16px -16px 14px; box-shadow: 0 8px 20px -6px rgba(21,101,192,0.28); position: relative; overflow: hidden; }
            .ska-hero::after { content: ''; position: absolute; right: -22px; bottom: -32px; width: 108px; height: 108px; border-radius: 50%; background: rgba(255,255,255,0.06); pointer-events: none; }
            .ska-hero-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; position: relative; z-index: 2; }
            .ska-hero-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
            .ska-back { width: 36px; height: 36px; border-radius: 12px; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.22); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
            .ska-back:active { transform: scale(0.92); }
            .ska-glass-btn { height: 34px; padding: 0 11px; border-radius: 11px; background: rgba(255,255,255,0.16); border: 1px solid rgba(255,255,255,0.25); color: #fff; font-size: 0.74rem; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
            .ska-glass-btn.solid { background: #fff; color: #0D47A1; border-color: #fff; font-weight: 800; box-shadow: 0 4px 12px rgba(15,23,42,0.12); }
            .ska-glass-sel { height: 34px; padding: 0 10px; border-radius: 11px; background: rgba(255,255,255,0.18); border: 1px solid rgba(255,255,255,0.28); color: #fff; font-size: 0.78rem; font-weight: 800; outline: none; cursor: pointer; }
            .ska-glass-sel option { color: #0f172a; background: #fff; }
            .ska-stat-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
            .ska-stat-box { background: #fff; border: 1px solid #e2e8f0; border-radius: 15px; padding: 10px 6px; text-align: center; box-shadow: 0 2px 8px rgba(15,23,42,0.03); }
            .ska-pill-strip { display: flex; gap: 6px; overflow-x: auto; padding: 2px 1px 6px; margin-bottom: 10px; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
            .ska-pill-strip::-webkit-scrollbar { display: none; }
            .ska-pill { padding: 7px 13px; border-radius: 99px; border: 1px solid #e2e8f0; background: #fff; color: #475569; font-size: 0.75rem; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0; transition: all 0.16s ease; }
            .ska-pill.active { background: var(--primary,#1565C0); border-color: var(--primary,#1565C0); color: #fff; box-shadow: 0 4px 10px rgba(21,101,192,0.25); }
            .ska-card { background: #fff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 14px 15px; margin-bottom: 10px; text-align: left; box-shadow: 0 2px 10px rgba(15,23,42,0.04); }
            .ska-empty { background: #fff; border: 1.5px dashed #cbd5e1; border-radius: 18px; padding: 32px 18px; text-align: center; color: #64748b; }
            .ska-skel { background: linear-gradient(90deg,#f1f5f9 25%,#e2e8f0 50%,#f1f5f9 75%); background-size: 200% 100%; animation: skaShimmer 1.3s infinite; border-radius: 18px; }
            .ska-sheet-ov { position: fixed; inset: 0; z-index: 9992; background: rgba(15,23,42,0.52); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); display: flex; align-items: flex-end; justify-content: center; animation: skaFade 0.18s ease forwards; }
            .ska-sheet-card { width: 100%; max-width: 520px; max-height: 88vh; background: #fff; border-radius: 24px 24px 0 0; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 -14px 40px rgba(15,23,42,0.22); animation: skaSlide 0.26s cubic-bezier(0.22,1,0.36,1) forwards; padding-bottom: env(safe-area-inset-bottom, 0px); }
            .ska-input { width: 100%; padding: 11px 13px; border: 1.5px solid #e2e8f0; border-radius: 12px; background: #f8fafc; color: #0f172a; font-size: 0.87rem; box-sizing: border-box; outline: none; }
            .ska-input:focus { background: #fff; border-color: var(--primary,#1565C0); box-shadow: 0 0 0 3px rgba(21,101,192,0.12); }
        `;
        document.head.appendChild(st);
    }

    function esc(v) {
        const d = document.createElement('div');
        d.textContent = v == null ? '' : String(v);
        return d.innerHTML;
    }

    function formatShortDate(tgl) {
        if (!tgl) return '-';
        const parts = String(tgl).split('-');
        if (parts.length !== 3) return tgl;
        const m = parseInt(parts[1], 10);
        const d = parseInt(parts[2], 10);
        return `${d} ${BULAN_SHORT[m] || parts[1]} ${parts[0]}`;
    }

    function getToken() {
        if (typeof App !== 'undefined' && App.state && App.state.token) return App.state.token;
        const ls = localStorage.getItem('siswa_token');
        if (ls) return ls;
        if (typeof App !== 'undefined' && typeof App.getCookie === 'function') {
            return App.getCookie('siswa_token') || '';
        }
        return '';
    }

    function getStudent() {
        if (typeof App !== 'undefined' && App.state && App.state.student) return App.state.student;
        try { return JSON.parse(localStorage.getItem('siswa_data') || 'null') || {}; } catch (e) { return {}; }
    }

    function fileUrl(relPath) {
        if (!relPath) return '';
        if (/^https?:\/\//i.test(relPath) || relPath.startsWith('data:')) return relPath;
        return '../' + relPath.replace(/^\/+/, '');
    }

    function toast(msg, type = 'success') {
        if (typeof App !== 'undefined' && typeof App.showToast === 'function') {
            App.showToast(msg, type);
        } else {
            alert(msg);
        }
    }

    async function apiGet(ep) {
        const res = await fetch(ep, {
            headers: { 'Authorization': 'Bearer ' + getToken(), 'Accept': 'application/json' },
            credentials: 'same-origin'
        });
        return res.json();
    }

    async function apiPostJson(ep, data) {
        const res = await fetch(ep, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + getToken(), 'Content-Type': 'application/json', 'Accept': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(data)
        });
        return res.json();
    }

    async function apiPostForm(ep, fd) {
        const res = await fetch(ep, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + getToken(), 'Accept': 'application/json' },
            credentials: 'same-origin',
            body: fd
        });
        return res.json();
    }

    function openSheet(title, bodyHtml) {
        ensureStyles();
        closeSheet();
        const ov = document.createElement('div');
        ov.id = 'skaModalOverlay';
        ov.className = 'ska-sheet-ov';
        ov.innerHTML = `
            <div class="ska-sheet-card">
                <div style="width:40px;height:4px;border-radius:99px;background:#cbd5e1;margin:10px auto 4px;flex-shrink:0;"></div>
                <div style="padding:8px 18px 12px;border-bottom:1px solid #f1f5f9;display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
                    <div style="font-weight:800;font-size:1rem;color:#0f172a;">${esc(title)}</div>
                    <button type="button" onclick="window.SiswaKaryakuAgenda.closeSheet()" style="border:none;background:#f1f5f9;color:#475569;width:32px;height:32px;border-radius:50%;font-weight:800;cursor:pointer;">✕</button>
                </div>
                <div style="padding:16px 18px 20px;overflow-y:auto;-webkit-overflow-scrolling:touch;flex:1;">${bodyHtml}</div>
            </div>
        `;
        ov.addEventListener('click', (e) => { if (e.target === ov) closeSheet(); });
        document.body.appendChild(ov);
        document.body.style.overflow = 'hidden';
    }

    function closeSheet() {
        const ov = document.getElementById('skaModalOverlay');
        if (ov) ov.remove();
        document.body.style.overflow = '';
    }

    window.addEventListener('hashchange', closeSheet);

    window.SiswaKaryakuAgenda = {
        closeSheet,

        // ==================== KARYAKU (MY PORTOFOLIO — MURID) ====================
        _karState: {
            meta: { jenis: [], teachers: [], classes: [] },
            items: [],
            teamRows: [],
            studentsCache: {}
        },

        async renderKaryaku() {
            ensureStyles();
            const container = document.getElementById('appContent');
            if (!container) return;
            container.innerHTML = `
                <div class="page-enter" style="padding-bottom:24px;">
                    <div class="ska-hero">
                        <div class="ska-hero-row">
                            <div class="ska-hero-left">
                                <button type="button" class="ska-back" onclick="location.hash='#/dashboard'" aria-label="Kembali">${BACK_SVG}</button>
                                <div style="min-width:0;">
                                    <h2 style="margin:0;font-size:1.06rem;font-weight:800;color:#fff;line-height:1.2;">Karyaku</h2>
                                    <div style="font-size:0.72rem;opacity:0.85;margin-top:2px;">My Portofolio — Personal &amp; Tim</div>
                                </div>
                            </div>
                            <div style="display:flex;gap:6px;flex-shrink:0;">
                                <button type="button" class="ska-glass-btn" onclick="SiswaKaryakuAgenda.printKaryaku()" title="Cetak">🖨️</button>
                                <button type="button" class="ska-glass-btn solid" onclick="SiswaKaryakuAgenda.openAddModal()">+ Karya</button>
                            </div>
                        </div>
                    </div>
                    <div id="sKarBody">
                        <div class="ska-skel" style="height:100px;margin-bottom:10px;"></div>
                        <div class="ska-skel" style="height:100px;"></div>
                    </div>
                </div>
            `;
            await this._loadKaryaku();
        },

        async _loadKaryaku() {
            try {
                const [metaRes, listRes] = await Promise.all([
                    apiGet('api/karyaku.php?action=meta'),
                    apiGet('api/karyaku.php?action=list')
                ]);
                if (metaRes && metaRes.success) this._karState.meta = metaRes.data || this._karState.meta;
                if (listRes && listRes.success && listRes.data) {
                    this._karState.items = listRes.data.items || [];
                }
                this._renderKaryakuList();
            } catch (e) {
                const b = document.getElementById('sKarBody');
                if (b) b.innerHTML = '<div class="ska-empty" style="color:#dc2626;">Gagal memuat data Karyaku.</div>';
            }
        },

        _renderKaryakuList() {
            const body = document.getElementById('sKarBody');
            if (!body) return;
            const items = this._karState.items || [];
            const cntApproved = items.filter(x => x.status === 'approved').length;
            const cntPending = items.filter(x => x.status === 'pending').length;

            const statHtml = `
                <div class="ska-stat-grid">
                    <div class="ska-stat-box">
                        <div style="font-size:1.2rem;font-weight:900;color:#0f172a;">${items.length}</div>
                        <div style="font-size:0.65rem;color:#64748b;font-weight:800;">TOTAL KARYA</div>
                    </div>
                    <div class="ska-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                        <div style="font-size:1.2rem;font-weight:900;color:#15803d;">${cntApproved}</div>
                        <div style="font-size:0.65rem;color:#15803d;font-weight:800;">DISETUJUI</div>
                    </div>
                    <div class="ska-stat-box" style="background:#fffbeb;border-color:#fde68a;">
                        <div style="font-size:1.2rem;font-weight:900;color:#d97706;">${cntPending}</div>
                        <div style="font-size:0.65rem;color:#b45309;font-weight:800;">MENUNGGU</div>
                    </div>
                </div>
            `;

            if (!items.length) {
                body.innerHTML = statHtml + `
                    <div class="ska-empty">
                        <div style="font-size:2rem;margin-bottom:6px;">🎨</div>
                        <div style="font-weight:800;color:#1e293b;font-size:0.92rem;">Belum Ada Portofolio Karya</div>
                        <div style="font-size:0.76rem;margin-top:4px;line-height:1.45;">Ketuk tombol <strong>+ Karya</strong> di atas untuk mengunggah karya personal maupun tim Anda.</div>
                    </div>
                `;
                return;
            }

            body.innerHTML = statHtml + items.map(it => {
                const stBg = it.status === 'approved' ? '#ecfdf5' : (it.status === 'rejected' ? '#fef2f2' : '#fffbeb');
                const stFg = it.status === 'approved' ? '#047857' : (it.status === 'rejected' ? '#dc2626' : '#b45309');
                const stTxt = it.status === 'approved' ? '✓ Disetujui' : (it.status === 'rejected' ? '✕ Ditolak' : '⏳ Menunggu');
                const fUrl = fileUrl(it.file_path);

                const teamHtml = (it.tipe_karya === 'tim' && it.members && it.members.length)
                    ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#f8fafc;border:1px solid #f1f5f9;font-size:0.74rem;color:#334155;"><strong>👥 Tim:</strong> ${esc(it.owner_nama)} (${esc(it.owner_sub || '')}), ${it.members.map(m => `${esc(m.nama)}${m.kelas ? ` (${esc(m.kelas)})` : ''}`).join(', ')}</div>`
                    : '';

                const fileHtml = fUrl
                    ? (it.file_type === 'pdf'
                        ? `<a href="${esc(fUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:6px 11px;border-radius:10px;background:#fef2f2;color:#dc2626;font-size:0.74rem;font-weight:700;text-decoration:none;">📄 Buka PDF (${esc(it.file_name || 'Lampiran')})</a>`
                        : `<div style="margin-top:8px;"><img src="${esc(fUrl)}" onclick="if(typeof App!=='undefined'&&App.showImageLightbox){App.showImageLightbox(this.src);}else{window.open(this.src,'_blank');}" style="max-height:160px;width:100%;border-radius:12px;border:1px solid #e2e8f0;object-fit:cover;cursor:pointer;" alt="Lampiran Karya"></div>`)
                    : '';

                return `
                    <div class="ska-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                                <span style="padding:3px 9px;border-radius:99px;font-size:0.68rem;font-weight:800;background:#eef2ff;color:#4338ca;">${esc(it.jenis_nama)}</span>
                                <span style="padding:3px 8px;border-radius:99px;font-size:0.68rem;font-weight:700;background:#f1f5f9;color:#475569;">${it.tipe_karya === 'tim' ? '👥 Tim' : '👤 Personal'}</span>
                            </div>
                            <span style="padding:3px 9px;border-radius:99px;font-size:0.68rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                        </div>
                        <div style="font-weight:800;font-size:0.96rem;color:#0f172a;margin-top:8px;line-height:1.3;">${esc(it.judul)}</div>
                        ${!it.is_owner ? `<div style="font-size:0.74rem;color:#059669;font-weight:700;margin-top:2px;">👥 Karya Tim bersama ${esc(it.owner_nama)}</div>` : ''}
                        <div style="font-size:0.74rem;color:#64748b;margin-top:3px;">👨‍🏫 Pembina: <strong style="color:#334155;">${esc(it.pembina_nama || '-')}</strong></div>
                        ${it.deskripsi ? `<div style="font-size:0.82rem;color:#475569;margin-top:6px;white-space:pre-wrap;line-height:1.45;">${esc(it.deskripsi)}</div>` : ''}
                        ${teamHtml}
                        ${fileHtml}
                        ${it.catatan_approval ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#eff6ff;color:#1e40af;font-size:0.74rem;">💬 Catatan Pembina: ${esc(it.catatan_approval)}</div>` : ''}
                        ${it.is_owner && it.status !== 'approved' ? `<div style="margin-top:10px;display:flex;justify-content:flex-end;"><button type="button" onclick="SiswaKaryakuAgenda.deleteKarya(${it.id})" style="border:1px solid #fecaca;background:#fef2f2;color:#dc2626;padding:6px 12px;border-radius:10px;font-size:0.73rem;font-weight:700;cursor:pointer;">🗑️ Hapus</button></div>` : ''}
                    </div>
                `;
            }).join('');
        },

        openAddModal() {
            const jenis = this._karState.meta.jenis || [];
            const teachers = this._karState.meta.teachers || [];
            this._karState.teamRows = [];

            const jenisOpts = ['<option value="">-- Pilih Jenis Karya --</option>'].concat(
                jenis.map(j => `<option value="${j.id}">${esc(j.nama)}</option>`)
            ).join('');
            const guruOpts = ['<option value="">-- Pilih Guru Pembina --</option>'].concat(
                teachers.map(t => `<option value="${t.id}">${esc(t.nama_lengkap)}${t.jabatan ? ' — ' + esc(t.jabatan) : ''}</option>`)
            ).join('');

            openSheet('Tambah Karya Baru', `
                <div style="display:grid;gap:12px;">
                    <div>
                        <label style="display:block;font-size:0.76rem;font-weight:700;color:#334155;margin-bottom:4px;">Judul Karya *</label>
                        <input id="sKarJudul" class="ska-input" type="text" placeholder="Contoh: Robot Line Follower / Poster Lingkungan">
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                        <div>
                            <label style="display:block;font-size:0.76rem;font-weight:700;color:#334155;margin-bottom:4px;">Jenis Karya *</label>
                            <select id="sKarJenis" class="ska-input">${jenisOpts}</select>
                        </div>
                        <div>
                            <label style="display:block;font-size:0.76rem;font-weight:700;color:#334155;margin-bottom:4px;">Personal / Tim *</label>
                            <select id="sKarTipe" class="ska-input" onchange="SiswaKaryakuAgenda._onTipeChange()">
                                <option value="personal">👤 Personal</option>
                                <option value="tim">👥 Tim</option>
                            </select>
                        </div>
                    </div>
                    <div id="sKarTeamBox" style="display:none;padding:12px;border-radius:14px;background:#f8fafc;border:1.5px dashed #cbd5e1;">
                        <div style="font-weight:800;font-size:0.8rem;color:#0f172a;margin-bottom:4px;">👥 Pilih Anggota Tim (Kelas → Nama)</div>
                        <div style="font-size:0.72rem;color:#64748b;margin-bottom:10px;">Setelah approval pembina, otomatis tampil di portofolio semua anggota tim.</div>
                        <div id="sKarTeamRows"></div>
                        <button type="button" onclick="SiswaKaryakuAgenda.addTeamRow()" style="margin-top:6px;border:1px solid #bfdbfe;background:#eff6ff;color:#1d4ed8;padding:7px 12px;border-radius:10px;font-size:0.76rem;font-weight:700;cursor:pointer;">+ Tambah Anggota Tim</button>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.76rem;font-weight:700;color:#334155;margin-bottom:4px;">Pilih Pembina (Guru) *</label>
                        <select id="sKarPembina" class="ska-input">${guruOpts}</select>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.76rem;font-weight:700;color:#334155;margin-bottom:4px;">Deskripsi Karya</label>
                        <textarea id="sKarDesk" class="ska-input" rows="3" placeholder="Ceritakan tentang karya yang dibuat..."></textarea>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.76rem;font-weight:700;color:#334155;margin-bottom:4px;">Upload Karya (Gambar / PDF, maks 5MB)</label>
                        <input id="sKarFile" class="ska-input" type="file" accept="image/*,.pdf" style="padding:9px;">
                    </div>
                    <div style="font-size:0.73rem;color:#b45309;background:#fffbeb;border:1px solid #fde68a;padding:8px 10px;border-radius:10px;">⏳ Setelah disimpan, karya menunggu approval Guru Pembina.</div>
                    <button type="button" id="btnSKarSubmit" onclick="SiswaKaryakuAgenda.submitKaryaku()" style="width:100%;border:none;background:var(--primary-gradient,linear-gradient(135deg,#1565C0,#0D47A1));color:#fff;padding:12px;border-radius:14px;font-weight:800;font-size:0.88rem;cursor:pointer;">💾 Simpan Karya</button>
                </div>
            `);
        },

        _onTipeChange() {
            const tipe = document.getElementById('sKarTipe')?.value;
            const box = document.getElementById('sKarTeamBox');
            if (!box) return;
            box.style.display = tipe === 'tim' ? 'block' : 'none';
            if (tipe === 'tim' && this._karState.teamRows.length === 0) {
                this.addTeamRow();
            }
        },

        addTeamRow() {
            const key = Date.now() + Math.floor(Math.random() * 1000);
            this._karState.teamRows.push({ key, kelas: '', member_id: '' });
            this._renderTeamRows();
        },

        removeTeamRow(key) {
            this._karState.teamRows = this._karState.teamRows.filter(r => r.key !== key);
            this._renderTeamRows();
        },

        async _onKelasChange(key, kelas) {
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

        _onStudentChange(key, sid) {
            const row = this._karState.teamRows.find(r => r.key === key);
            if (row) row.member_id = sid;
        },

        _renderTeamRows() {
            const wrap = document.getElementById('sKarTeamRows');
            if (!wrap) return;
            const classes = this._karState.meta.classes || [];
            wrap.innerHTML = this._karState.teamRows.map(r => {
                const kOpts = ['<option value="">-- Kelas --</option>'].concat(
                    classes.map(c => `<option value="${esc(c)}" ${r.kelas === c ? 'selected' : ''}>${esc(c)}</option>`)
                ).join('');
                const studs = this._karState.studentsCache[r.kelas] || [];
                const sOpts = ['<option value="">-- Pilih Nama --</option>'].concat(
                    studs.map(s => `<option value="${s.id}" ${String(r.member_id) === String(s.id) ? 'selected' : ''}>${esc(s.nama)} (${esc(s.nis || '')})</option>`)
                ).join('');

                return `
                    <div style="display:grid;grid-template-columns:1fr 1.4fr auto;gap:6px;margin-bottom:8px;align-items:center;">
                        <select class="ska-input" style="padding:8px;font-size:0.78rem;" onchange="SiswaKaryakuAgenda._onKelasChange(${r.key}, this.value)">${kOpts}</select>
                        <select class="ska-input" style="padding:8px;font-size:0.78rem;" onchange="SiswaKaryakuAgenda._onStudentChange(${r.key}, this.value)">${sOpts}</select>
                        <button type="button" onclick="SiswaKaryakuAgenda.removeTeamRow(${r.key})" style="border:none;background:#fee2e2;color:#dc2626;border-radius:10px;padding:8px 10px;font-size:0.75rem;font-weight:800;cursor:pointer;">✕</button>
                    </div>
                `;
            }).join('');
        },

        async submitKaryaku() {
            const judul = (document.getElementById('sKarJudul')?.value || '').trim();
            const jenisId = document.getElementById('sKarJenis')?.value || '';
            const tipe = document.getElementById('sKarTipe')?.value || 'personal';
            const pembinaId = document.getElementById('sKarPembina')?.value || '';
            const desk = (document.getElementById('sKarDesk')?.value || '').trim();
            const fileEl = document.getElementById('sKarFile');

            if (!judul) { toast('Judul karya wajib diisi.', 'error'); return; }
            if (!jenisId) { toast('Jenis karya wajib dipilih.', 'error'); return; }
            if (!pembinaId) { toast('Guru Pembina wajib dipilih.', 'error'); return; }

            const members = this._karState.teamRows
                .filter(r => r.member_id)
                .map(r => ({ member_type: 'student', member_id: Number(r.member_id), member_kelas: r.kelas || '' }));
            if (tipe === 'tim' && members.length === 0) {
                toast('Pilih minimal 1 teman tim (pilih kelas lalu nama).', 'error');
                return;
            }

            const btn = document.getElementById('btnSKarSubmit');
            if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

            const fd = new FormData();
            fd.append('judul', judul);
            fd.append('jenis_id', jenisId);
            fd.append('tipe_karya', tipe);
            fd.append('pembina_user_id', pembinaId);
            fd.append('deskripsi', desk);
            fd.append('members', JSON.stringify(members));
            if (fileEl && fileEl.files && fileEl.files[0]) {
                fd.append('lampiran', fileEl.files[0]);
            }

            try {
                const res = await apiPostForm('api/karyaku.php?action=create', fd);
                if (res && res.success) {
                    closeSheet();
                    toast(res.message || 'Karya berhasil disimpan!', 'success');
                    await this._loadKaryaku();
                } else {
                    toast(res?.message || 'Gagal menyimpan karya.', 'error');
                }
            } catch (e) {
                toast('Gagal menghubungi server.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Karya'; }
            }
        },

        async deleteKarya(id) {
            if (!confirm('Hapus karya ini?')) return;
            const res = await apiPostJson('api/karyaku.php?action=delete', { id });
            if (res && res.success) {
                toast(res.message, 'success');
                await this._loadKaryaku();
            } else {
                toast(res?.message || 'Gagal menghapus karya.', 'error');
            }
        },

        printKaryaku() {
            const st = getStudent();
            const items = this._karState.items || [];
            const schoolName = (window.SISWA_CONFIG && window.SISWA_CONFIG.school && window.SISWA_CONFIG.school.nama) || 'E-Portal Sekolah';
            const rows = items.length ? items.map((it, i) => {
                const tim = it.tipe_karya === 'tim' && it.members.length
                    ? '<br><small>Tim: ' + esc(it.owner_nama) + ', ' + it.members.map(m => esc(m.nama)).join(', ') + '</small>'
                    : '';
                const status = it.status === 'approved' ? 'Disetujui' : (it.status === 'rejected' ? 'Ditolak' : 'Menunggu Approval');
                return `<tr><td>${i + 1}</td><td style="text-align:left;"><strong>${esc(it.judul)}</strong>${it.deskripsi ? '<br><small>' + esc(it.deskripsi) + '</small>' : ''}${tim}</td><td>${esc(it.jenis_nama)}</td><td>${it.tipe_karya === 'tim' ? 'Tim' : 'Personal'}</td><td>${esc(it.pembina_nama || '-')}</td><td><strong>${status}</strong></td></tr>`;
            }).join('') : '<tr><td colspan="6" style="padding:18px;color:#64748b;">Belum ada karya.</td></tr>';

            const w = window.open('', '_blank', 'width=960,height=720');
            w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Rekapitulasi Karyaku — ${esc(st.nama || '')}</title><style>
                @page { size: A4 portrait; margin: 14mm; }
                body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 14px; }
                .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
                table { width:100%; border-collapse:collapse; margin-top:10px; }
                th, td { border:1px solid #cbd5e1; padding:6px; text-align:center; vertical-align:top; }
                th { background:#f1f5f9 !important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            </style></head><body>
                <div class="kop">
                    <h2 style="margin:0;text-transform:uppercase;">${esc(schoolName)}</h2>
                    <div style="font-weight:700;color:#1565C0;margin-top:2px;">REKAPITULASI PORTOFOLIO KARYAKU (MURID)</div>
                </div>
                <div><strong>Nama:</strong> ${esc(st.nama || '-')} &bull; <strong>Kelas:</strong> ${esc(st.kelas || '-')} &bull; <strong>NIS:</strong> ${esc(st.nis || '-')}</div>
                <table>
                    <thead><tr><th>No</th><th style="text-align:left;">Judul &amp; Deskripsi Karya</th><th>Jenis Karya</th><th>Tipe</th><th>Pembina</th><th>Status</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>`);
            w.document.close();
        },

        // ==================== AGENDA SEKOLAH (MURID) ====================
        _agState: {
            tahun: new Date().getFullYear(),
            bulan: 0,
            data: null
        },

        async renderAgenda() {
            ensureStyles();
            const container = document.getElementById('appContent');
            if (!container) return;
            container.innerHTML = `
                <div class="page-enter" style="padding-bottom:24px;">
                    <div class="ska-hero">
                        <div class="ska-hero-row">
                            <div class="ska-hero-left">
                                <button type="button" class="ska-back" onclick="location.hash='#/dashboard'" aria-label="Kembali">${BACK_SVG}</button>
                                <div style="min-width:0;">
                                    <h2 style="margin:0;font-size:1.06rem;font-weight:800;color:#fff;line-height:1.2;">Agenda Sekolah</h2>
                                    <div style="font-size:0.72rem;opacity:0.85;margin-top:2px;">Jadwal kegiatan sekolah per bulan</div>
                                </div>
                            </div>
                            <div id="sAgYearWrap">
                                <select class="ska-glass-sel" onchange="SiswaKaryakuAgenda.selectYear(this.value)">
                                    <option value="${this._agState.tahun}">${this._agState.tahun}</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <div id="sAgBody">
                        <div class="ska-stat-grid">
                            <div class="ska-skel" style="height:60px;border-radius:15px;"></div>
                            <div class="ska-skel" style="height:60px;border-radius:15px;"></div>
                            <div class="ska-skel" style="height:60px;border-radius:15px;"></div>
                        </div>
                        <div class="ska-skel" style="height:98px;margin-bottom:10px;"></div>
                        <div class="ska-skel" style="height:98px;"></div>
                    </div>
                </div>
            `;
            await this._loadAgenda();
        },

        async _loadAgenda() {
            const st = this._agState;
            const qs = new URLSearchParams({ action: 'list', tahun: st.tahun, bulan: st.bulan }).toString();
            try {
                const res = await apiGet('api/agenda.php?' + qs);
                if (res && res.success) this._agState.data = res.data;
                this._renderAgendaList();
            } catch (e) {
                const b = document.getElementById('sAgBody');
                if (b) b.innerHTML = '<div class="ska-empty" style="color:#dc2626;">Gagal memuat Agenda Sekolah.</div>';
            }
        },

        selectYear(y) {
            this._agState.tahun = Number(y) || new Date().getFullYear();
            this._loadAgenda();
        },

        selectMonth(m) {
            this._agState.bulan = Number(m);
            this._loadAgenda();
        },

        _renderAgendaList() {
            const body = document.getElementById('sAgBody');
            if (!body) return;
            const d = this._agState.data || { items: [], summary: {}, years: [this._agState.tahun] };
            const items = d.items || [];
            const s = d.summary || {};
            const years = Array.isArray(d.years) && d.years.length ? d.years : [this._agState.tahun];

            const yWrap = document.getElementById('sAgYearWrap');
            if (yWrap) {
                yWrap.innerHTML = `
                    <select class="ska-glass-sel" onchange="SiswaKaryakuAgenda.selectYear(this.value)">
                        ${years.map(y => `<option value="${y}" ${Number(this._agState.tahun) === Number(y) ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                `;
            }

            let pills = `<button type="button" class="ska-pill ${this._agState.bulan === 0 ? 'active' : ''}" onclick="SiswaKaryakuAgenda.selectMonth(0)">Semua</button>`;
            for (let m = 1; m <= 12; m++) {
                pills += `<button type="button" class="ska-pill ${this._agState.bulan === m ? 'active' : ''}" onclick="SiswaKaryakuAgenda.selectMonth(${m})">${BULAN_SHORT[m]}</button>`;
            }

            const grouped = {};
            items.forEach(it => {
                if (!grouped[it.bulan]) grouped[it.bulan] = [];
                grouped[it.bulan].push(it);
            });
            const months = Object.keys(grouped).map(Number).sort((a, b) => a - b);

            const cardsHtml = months.length ? months.map(m => `
                <div style="display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px;">
                    <div style="font-weight:800;font-size:0.86rem;color:#1e293b;">📆 ${BULAN_NAMA[m]} ${this._agState.tahun}</div>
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
                        <div class="ska-card" style="border-left:4px solid ${esc(accent)};">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span style="font-size:0.73rem;font-weight:800;color:${esc(accent)};">${esc(dateTxt)}${it.waktu ? ' • ' + esc(it.waktu) : ''}</span>
                                <span style="padding:3px 9px;border-radius:99px;font-size:0.68rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                            </div>
                            <div style="font-weight:800;font-size:0.95rem;color:#0f172a;margin-top:6px;line-height:1.3;">${esc(it.judul)}</div>
                            <div style="font-size:0.74rem;color:#64748b;margin-top:3px;">🏷️ ${esc(it.jenis_nama)} • 👤 PJ: <strong style="color:#334155;">${esc(it.pj_nama || '-')}</strong></div>
                            ${it.deskripsi ? `<div style="font-size:0.81rem;color:#475569;margin-top:6px;line-height:1.45;white-space:pre-wrap;">${esc(it.deskripsi)}</div>` : ''}
                            ${it.catatan_pelaksanaan ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;font-size:0.74rem;background:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fef2f2' : '#f0fdf4'};color:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#991b1b' : '#166534'};"><strong>${it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Alasan:' : 'Catatan:'}</strong> ${esc(it.catatan_pelaksanaan)}</div>` : ''}
                            ${docUrl ? (it.dokumentasi_type === 'pdf'
                                ? `<div style="margin-top:8px;"><a href="${esc(docUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9px;background:#fef2f2;font-size:0.74rem;font-weight:700;color:#dc2626;text-decoration:none;">📄 Buka Dokumentasi PDF</a></div>`
                                : `<div style="margin-top:8px;"><img src="${esc(docUrl)}" onclick="if(typeof App!=='undefined'&&App.showImageLightbox){App.showImageLightbox(this.src);}else{window.open(this.src,'_blank');}" style="max-height:160px;width:100%;border-radius:12px;border:1px solid #e2e8f0;object-fit:cover;cursor:pointer;" alt="Dokumentasi"></div>`) : ''}
                        </div>
                    `;
                }).join('')}
            `).join('') : `
                <div class="ska-empty">
                    <div style="font-size:1.9rem;margin-bottom:6px;">📅</div>
                    <div style="font-weight:800;color:#1e293b;font-size:0.9rem;">Belum ada agenda sekolah</div>
                    <div style="font-size:0.76rem;margin-top:3px;">Tidak ada kegiatan tercatat untuk ${this._agState.bulan ? BULAN_NAMA[this._agState.bulan] + ' ' : 'Tahun '}${this._agState.tahun}.</div>
                </div>
            `;

            body.innerHTML = `
                <div class="ska-stat-grid">
                    <div class="ska-stat-box">
                        <div style="font-size:1.2rem;font-weight:900;color:#0f172a;">${s.total || 0}</div>
                        <div style="font-size:0.65rem;color:#64748b;font-weight:800;">TOTAL</div>
                    </div>
                    <div class="ska-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                        <div style="font-size:1.2rem;font-weight:900;color:#15803d;">${s.dilaksanakan || 0}</div>
                        <div style="font-size:0.65rem;color:#15803d;font-weight:800;">TERLAKSANA</div>
                    </div>
                    <div class="ska-stat-box" style="background:#eff6ff;border-color:#bfdbfe;">
                        <div style="font-size:1.2rem;font-weight:900;color:#1d4ed8;">${s.direncanakan || 0}</div>
                        <div style="font-size:0.65rem;color:#1e40af;font-weight:800;">RENCANA</div>
                    </div>
                </div>
                <div class="ska-pill-strip" id="sAgMonthStrip">${pills}</div>
                ${cardsHtml}
            `;

            const activePill = body.querySelector('#sAgMonthStrip .ska-pill.active');
            if (activePill && activePill.scrollIntoView) {
                activePill.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        }
    };
})();
