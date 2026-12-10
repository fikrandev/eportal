/**
 * WebApp Guru — Karyaku (My Portofolio) & Agenda Sekolah
 */
(function () {
    'use strict';

    const BULAN_NAMA = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const BULAN_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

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

    function showToast(msg, type = 'success') {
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
        ov.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(15,23,42,0.58);display:flex;align-items:flex-end;justify-content:center;padding:12px;backdrop-filter:blur(3px);';
        ov.innerHTML = `
            <div style="background:#fff;width:100%;max-width:560px;max-height:90vh;border-radius:20px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.28);">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;background:#f8fafc;">
                    <div style="font-weight:800;font-size:0.98rem;color:#0f172a;">${esc(title)}</div>
                    <button type="button" onclick="window.GuruKaryakuAgenda.closeSheet()" style="border:none;background:#e2e8f0;width:30px;height:30px;border-radius:50%;font-weight:800;cursor:pointer;">✕</button>
                </div>
                <div style="padding:16px 18px;overflow-y:auto;flex:1;">${bodyHtml}</div>
            </div>
        `;
        ov.addEventListener('click', (e) => { if (e.target === ov) closeSheet(); });
        document.body.appendChild(ov);
    }

    function closeSheet() {
        const ov = document.getElementById('gkaModalOverlay');
        if (ov) ov.remove();
    }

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
                <div style="padding:14px 14px 90px;max-width:760px;margin:0 auto;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <button type="button" onclick="location.hash='#/home'" style="border:1px solid #e2e8f0;background:#fff;border-radius:10px;padding:7px 11px;font-weight:700;cursor:pointer;">←</button>
                            <div>
                                <h2 style="margin:0;font-size:1.15rem;font-weight:800;color:#0f172a;">Karyaku</h2>
                                <div style="font-size:0.76rem;color:#64748b;">My Portofolio &amp; Approval Bimbingan</div>
                            </div>
                        </div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" onclick="GuruKaryakuAgenda.printKaryaku()" style="border:none;background:#ef4444;color:#fff;padding:8px 12px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;">🖨️ Cetak</button>
                            <button type="button" onclick="GuruKaryakuAgenda.openAddKaryakuModal()" style="border:none;background:#4F46E5;color:#fff;padding:8px 13px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;">+ Tambah Karya</button>
                        </div>
                    </div>

                    <div style="display:flex;gap:8px;margin-bottom:14px;">
                        <button type="button" id="gKarTabMine" onclick="GuruKaryakuAgenda.switchKarTab('mine')" style="flex:1;padding:10px;border-radius:12px;border:none;font-weight:800;font-size:0.82rem;cursor:pointer;background:#4F46E5;color:#fff;">📁 Karya Saya</button>
                        <button type="button" id="gKarTabBimb" onclick="GuruKaryakuAgenda.switchKarTab('bimbingan')" style="flex:1;padding:10px;border-radius:12px;border:1px solid #e2e8f0;font-weight:800;font-size:0.82rem;cursor:pointer;background:#fff;color:#475569;">✅ Approval Bimbingan <span id="gKarBimbBadge" style="display:none;background:#ef4444;color:#fff;padding:1px 7px;border-radius:99px;font-size:0.7rem;margin-left:4px;">0</span></button>
                    </div>

                    <div id="gKarBody"><div style="text-align:center;padding:36px 16px;color:#64748b;">Memuat portofolio karya...</div></div>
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
                    this._karState.pendingBimbingan = Number(listRes.data.pending_bimbingan || 0);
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
                this._renderKaryakuTabBody();
            } catch (e) {
                const body = document.getElementById('gKarBody');
                if (body) body.innerHTML = '<div style="color:#dc2626;padding:24px;">Gagal memuat data Karyaku.</div>';
            }
        },

        switchKarTab(tab) {
            this._karState.tab = tab;
            const b1 = document.getElementById('gKarTabMine');
            const b2 = document.getElementById('gKarTabBimb');
            if (b1 && b2) {
                b1.style.background = tab === 'mine' ? '#4F46E5' : '#fff';
                b1.style.color = tab === 'mine' ? '#fff' : '#475569';
                b1.style.border = tab === 'mine' ? 'none' : '1px solid #e2e8f0';
                b2.style.background = tab === 'bimbingan' ? '#4F46E5' : '#fff';
                b2.style.color = tab === 'bimbingan' ? '#fff' : '#475569';
                b2.style.border = tab === 'bimbingan' ? 'none' : '1px solid #e2e8f0';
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
                    <div style="background:#fff;border:1px dashed #cbd5e1;border-radius:16px;padding:34px 18px;text-align:center;color:#64748b;">
                        <div style="font-size:2rem;margin-bottom:6px;">${isBimb ? '✅' : '🎨'}</div>
                        <div style="font-weight:700;color:#334155;">${isBimb ? 'Belum ada karya murid bimbingan Anda.' : 'Belum ada karya di portofolio Anda.'}</div>
                        <div style="font-size:0.78rem;margin-top:4px;">${isBimb ? 'Karya murid yang memilih Anda sebagai Pembina akan tampil di sini untuk di-approve.' : 'Klik tombol + Tambah Karya untuk menambahkan portofolio karya personal atau tim.'}</div>
                    </div>
                `;
                return;
            }

            body.innerHTML = list.map(it => {
                const stBg = it.status === 'approved' ? '#dcfce7' : (it.status === 'rejected' ? '#fee2e2' : '#fef3c7');
                const stFg = it.status === 'approved' ? '#15803d' : (it.status === 'rejected' ? '#b91c1c' : '#b45309');
                const stTxt = it.status === 'approved' ? '✓ Disetujui' : (it.status === 'rejected' ? '✕ Ditolak' : (isBimb ? '⏳ Menunggu Approval Anda' : '⏳ Menunggu Approval Admin'));
                const fUrl = fileUrl(it.file_path);
                const teamHtml = (it.tipe_karya === 'tim' && it.members && it.members.length)
                    ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#f8fafc;font-size:0.76rem;color:#334155;"><strong>👥 Anggota Tim:</strong> ${esc(it.owner_nama)} (Ketua), ${it.members.map(m => `${esc(m.nama)}${m.kelas ? ` (${esc(m.kelas)})` : ''}`).join(', ')}</div>`
                    : '';

                const fileHtml = fUrl
                    ? (it.file_type === 'pdf'
                        ? `<a href="${esc(fUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:6px 11px;border-radius:9px;background:#fef2f2;color:#dc2626;font-size:0.76rem;font-weight:700;text-decoration:none;">📄 Buka PDF (${esc(it.file_name || 'Lampiran')})</a>`
                        : `<div style="margin-top:8px;"><a href="${esc(fUrl)}" target="_blank"><img src="${esc(fUrl)}" style="max-height:150px;max-width:100%;border-radius:10px;border:1px solid #e2e8f0;object-fit:cover;" alt="Lampiran Karya"></a></div>`)
                    : '';

                let actionsHtml = '';
                if (isBimb) {
                    actionsHtml = `
                        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
                            ${it.status !== 'approved' ? `<button type="button" onclick="GuruKaryakuAgenda.approveBimbingan(${it.id}, 'approved')" style="flex:1;border:none;background:#16a34a;color:#fff;padding:9px 12px;border-radius:10px;font-size:0.8rem;font-weight:700;cursor:pointer;">✓ Setujui (Approve)</button>` : ''}
                            ${it.status !== 'rejected' ? `<button type="button" onclick="GuruKaryakuAgenda.approveBimbingan(${it.id}, 'rejected')" style="flex:1;border:none;background:#ef4444;color:#fff;padding:9px 12px;border-radius:10px;font-size:0.8rem;font-weight:700;cursor:pointer;">✕ Tolak</button>` : ''}
                        </div>
                    `;
                } else if (it.is_owner && it.status !== 'approved') {
                    actionsHtml = `<div style="margin-top:10px;text-align:right;"><button type="button" onclick="GuruKaryakuAgenda.deleteMyKarya(${it.id})" style="border:1px solid #fecaca;background:#fef2f2;color:#dc2626;padding:6px 12px;border-radius:9px;font-size:0.74rem;font-weight:700;cursor:pointer;">🗑️ Hapus</button></div>`;
                }

                return `
                    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:15px;margin-bottom:12px;text-align:left;box-shadow:0 2px 8px rgba(15,23,42,0.04);">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                            <div>
                                <span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:0.7rem;font-weight:800;background:#eef2ff;color:#4338ca;">${esc(it.jenis_nama)}</span>
                                <span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:0.7rem;font-weight:700;background:#f1f5f9;color:#475569;margin-left:4px;">${it.tipe_karya === 'tim' ? '👥 Tim' : '👤 Personal'}</span>
                            </div>
                            <span style="padding:3px 9px;border-radius:99px;font-size:0.71rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                        </div>
                        <div style="font-weight:800;font-size:1rem;color:#0f172a;margin-top:8px;">${esc(it.judul)}</div>
                        ${isBimb ? `<div style="font-size:0.78rem;color:#0369a1;font-weight:700;margin-top:2px;">👤 Murid: ${esc(it.owner_nama)} (${esc(it.owner_sub || '-')})</div>` : (!it.is_owner ? `<div style="font-size:0.76rem;color:#059669;font-weight:700;margin-top:2px;">👥 Karya Tim bersama ${esc(it.owner_nama)}</div>` : '')}
                        ${it.deskripsi ? `<div style="font-size:0.83rem;color:#475569;margin-top:6px;white-space:pre-wrap;line-height:1.45;">${esc(it.deskripsi)}</div>` : ''}
                        ${teamHtml}
                        ${fileHtml}
                        ${it.catatan_approval ? `<div style="margin-top:8px;padding:7px 10px;border-radius:9px;background:#eff6ff;color:#1e40af;font-size:0.76rem;">💬 Catatan Approval: ${esc(it.catatan_approval)}</div>` : ''}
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

            openSheet('Tambah Karya Baru (Guru)', `
                <div style="display:grid;gap:12px;">
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Judul Karya *</label>
                        <input id="gKarJudul" type="text" placeholder="Contoh: Modul Ajar Interaktif / PTK / Media Pembelajaran" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Jenis Karya *</label>
                        <select id="gKarJenis" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">${jenisOpts}</select>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Tipe Karya *</label>
                        <select id="gKarTipe" onchange="GuruKaryakuAgenda._onKarTipeChange()" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">
                            <option value="personal">👤 Personal (Sendiri)</option>
                            <option value="tim">👥 Tim (Kolaborasi)</option>
                        </select>
                    </div>
                    <div id="gKarTeamBox" style="display:none;padding:12px;border-radius:12px;background:#f8fafc;border:1.5px dashed #94a3b8;">
                        <div style="font-weight:800;font-size:0.82rem;color:#0f172a;margin-bottom:6px;">👥 Pilih Anggota Tim</div>
                        <div style="font-size:0.74rem;color:#475569;margin-bottom:10px;">Nama-nama yang dipilih, setelah approval Admin, otomatis akan muncul di portofolio semua anggota tim.</div>
                        <div id="gKarTeamRows"></div>
                        <button type="button" onclick="GuruKaryakuAgenda.addTeamRow()" style="margin-top:8px;border:1px solid #4F46E5;background:#eef2ff;color:#4338ca;padding:7px 12px;border-radius:9px;font-size:0.78rem;font-weight:700;cursor:pointer;">+ Tambah Anggota Tim Lagi</button>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Deskripsi Karya</label>
                        <textarea id="gKarDesk" rows="3" placeholder="Jelaskan secara singkat tentang karya Anda..." style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.86rem;box-sizing:border-box;"></textarea>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Upload Karya (Gambar / PDF, maks 5MB)</label>
                        <input id="gKarFile" type="file" accept="image/*,.pdf" style="width:100%;padding:8px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.82rem;box-sizing:border-box;">
                    </div>
                    <div style="font-size:0.74rem;color:#b45309;background:#fffbeb;padding:8px 10px;border-radius:9px;">⏳ Karya guru yang disimpan akan berstatus <strong>Menunggu Approval Admin</strong>.</div>
                    <button type="button" id="btnGKarSubmit" onclick="GuruKaryakuAgenda.submitKaryaku()" style="width:100%;border:none;background:#4F46E5;color:#fff;padding:12px;border-radius:12px;font-weight:800;font-size:0.9rem;cursor:pointer;">💾 Simpan Karya</button>
                </div>
            `);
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

            wrap.innerHTML = this._karState.teamRows.map((r, i) => {
                let pickerHtml = '';
                if (r.member_type === 'guru') {
                    const opts = ['<option value="">-- Pilih Nama Guru / PTK --</option>'].concat(
                        teachers.map(t => `<option value="${t.id}" ${String(r.member_id) === String(t.id) ? 'selected' : ''}>${esc(t.nama_lengkap)}</option>`)
                    ).join('');
                    pickerHtml = `<select onchange="GuruKaryakuAgenda._onTeamRowMemberChange(${r.key}, this.value)" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.82rem;">${opts}</select>`;
                } else {
                    const kOpts = ['<option value="">-- Pilih Kelas --</option>'].concat(
                        classes.map(c => `<option value="${esc(c)}" ${r.kelas === c ? 'selected' : ''}>${esc(c)}</option>`)
                    ).join('');
                    const studs = this._karState.studentsCache[r.kelas] || [];
                    const sOpts = ['<option value="">-- Pilih Nama Murid --</option>'].concat(
                        studs.map(s => `<option value="${s.id}" ${String(r.member_id) === String(s.id) ? 'selected' : ''}>${esc(s.nama)} (${esc(s.nis || '')})</option>`)
                    ).join('');
                    pickerHtml = `
                        <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:6px;">
                            <select onchange="GuruKaryakuAgenda._onTeamRowKelasChange(${r.key}, this.value)" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.8rem;">${kOpts}</select>
                            <select onchange="GuruKaryakuAgenda._onTeamRowMemberChange(${r.key}, this.value)" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.8rem;">${sOpts}</select>
                        </div>
                    `;
                }

                return `
                    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px;margin-bottom:8px;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                            <select onchange="GuruKaryakuAgenda._onTeamRowTypeChange(${r.key}, this.value)" style="padding:5px 8px;border:1px solid #cbd5e1;border-radius:7px;font-size:0.76rem;font-weight:700;">
                                <option value="guru" ${r.member_type === 'guru' ? 'selected' : ''}>👨‍🏫 Rekan Guru / PTK</option>
                                <option value="student" ${r.member_type === 'student' ? 'selected' : ''}>🎓 Murid (Pilih Kelas → Nama)</option>
                            </select>
                            <button type="button" onclick="GuruKaryakuAgenda.removeTeamRow(${r.key})" style="border:none;background:#fee2e2;color:#dc2626;border-radius:6px;padding:4px 8px;font-size:0.72rem;font-weight:700;cursor:pointer;">Hapus</button>
                        </div>
                        ${pickerHtml}
                    </div>
                `;
            }).join('');
        },

        async submitKaryaku() {
            const judul = (document.getElementById('gKarJudul')?.value || '').trim();
            const jenisId = document.getElementById('gKarJenis')?.value || '';
            const tipe = document.getElementById('gKarTipe')?.value || 'personal';
            const desk = (document.getElementById('gKarDesk')?.value || '').trim();
            const fileEl = document.getElementById('gKarFile');

            if (!judul) { showToast('Judul karya wajib diisi.', 'warning'); return; }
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

        async approveBimbingan(id, decision) {
            const catatan = decision === 'rejected'
                ? (prompt('Masukkan alasan penolakan / revisi:') || '').trim()
                : (prompt('Catatan apresiasi untuk murid (opsional, boleh kosong):') || '').trim();
            if (decision === 'rejected' && !catatan) {
                showToast('Alasan penolakan wajib diisi.', 'warning');
                return;
            }
            const res = await apiPostJson('api/karyaku.php?action=approve', { id, status: decision, catatan_approval: catatan });
            if (res && res.success) {
                showToast(res.message, 'success');
                await this._loadKaryakuData();
            } else {
                showToast(res?.message || 'Gagal memproses approval.', 'error');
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
                return `<tr><td>${i + 1}</td><td style="text-align:left;"><strong>${esc(it.judul)}</strong>${it.deskripsi ? '<br><small>' + esc(it.deskripsi) + '</small>' : ''}${tim}</td><td>${esc(it.jenis_nama)}</td><td>${it.tipe_karya === 'tim' ? 'Tim' : 'Personal'}</td><td><strong>${st}</strong></td></tr>`;
            }).join('') : '<tr><td colspan="5" style="padding:18px;color:#64748b;">Belum ada karya.</td></tr>';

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
                    <div style="font-weight:700;color:#4F46E5;margin-top:2px;">REKAPITULASI PORTOFOLIO KARYAKU (GURU / PTK)</div>
                </div>
                <div><strong>Nama:</strong> ${esc(user.nama_lengkap || '-')} &bull; <strong>Dicetak:</strong> ${new Date().toLocaleString('id-ID')}</div>
                <table>
                    <thead><tr><th>No</th><th style="text-align:left;">Judul &amp; Deskripsi Karya</th><th>Jenis Karya</th><th>Tipe</th><th>Status</th></tr></thead>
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
                <div style="padding:14px 14px 90px;max-width:780px;margin:0 auto;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <button type="button" onclick="location.hash='#/home'" style="border:1px solid #e2e8f0;background:#fff;border-radius:10px;padding:7px 11px;font-weight:700;cursor:pointer;">←</button>
                            <div>
                                <h2 style="margin:0;font-size:1.15rem;font-weight:800;color:#0f172a;">Agenda Sekolah</h2>
                                <div style="font-size:0.76rem;color:#64748b;">Jadwal Kegiatan Per Bulan &amp; Update Pelaksanaan</div>
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;">
                            <div id="gAgYearWrap"></div>
                            <button type="button" onclick="GuruKaryakuAgenda.printAgenda()" style="border:none;background:#ef4444;color:#fff;padding:8px 12px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;">🖨️ Cetak</button>
                        </div>
                    </div>

                    <div style="display:flex;gap:8px;margin-bottom:12px;">
                        <button type="button" id="gAgTabList" onclick="GuruKaryakuAgenda.switchAgTab('list')" style="flex:1;padding:9px;border-radius:11px;border:none;font-weight:800;font-size:0.8rem;cursor:pointer;background:#2563eb;color:#fff;">📅 Daftar Agenda</button>
                        <button type="button" id="gAgTabRekap" onclick="GuruKaryakuAgenda.switchAgTab('rekap')" style="flex:1;padding:9px;border-radius:11px;border:1px solid #e2e8f0;font-weight:800;font-size:0.8rem;cursor:pointer;background:#fff;color:#475569;">📊 Rekapitulasi</button>
                    </div>

                    <div id="gAgBody"><div style="text-align:center;padding:36px 16px;color:#64748b;">Memuat Agenda Sekolah...</div></div>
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
                if (b) b.innerHTML = '<div style="color:#dc2626;">Gagal memuat Agenda Sekolah.</div>';
            }
        },

        switchAgTab(tab) {
            this._agState.tab = tab;
            const b1 = document.getElementById('gAgTabList');
            const b2 = document.getElementById('gAgTabRekap');
            if (b1 && b2) {
                b1.style.background = tab === 'list' ? '#2563eb' : '#fff';
                b1.style.color = tab === 'list' ? '#fff' : '#475569';
                b1.style.border = tab === 'list' ? 'none' : '1px solid #e2e8f0';
                b2.style.background = tab === 'rekap' ? '#2563eb' : '#fff';
                b2.style.color = tab === 'rekap' ? '#fff' : '#475569';
                b2.style.border = tab === 'rekap' ? 'none' : '1px solid #e2e8f0';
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
                    <select onchange="GuruKaryakuAgenda.selectAgYear(this.value)" style="padding:7px 9px;border-radius:10px;border:1.5px solid #cbd5e1;background:#fff;font-size:0.78rem;font-weight:800;color:#0f172a;outline:none;">
                        ${years.map(y => `<option value="${y}" ${Number(this._agState.tahun) === Number(y) ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                `;
            }

            let monthPills = `<button type="button" onclick="GuruKaryakuAgenda.selectAgMonth(0)" style="padding:5px 10px;border-radius:99px;border:none;font-size:0.74rem;font-weight:700;cursor:pointer;background:${this._agState.bulan === 0 ? '#2563eb' : '#e2e8f0'};color:${this._agState.bulan === 0 ? '#fff' : '#334155'};">Semua</button>`;
            for (let m = 1; m <= 12; m++) {
                monthPills += `<button type="button" onclick="GuruKaryakuAgenda.selectAgMonth(${m})" style="padding:5px 9px;border-radius:99px;border:none;font-size:0.74rem;font-weight:700;cursor:pointer;background:${this._agState.bulan === m ? '#2563eb' : '#e2e8f0'};color:${this._agState.bulan === m ? '#fff' : '#334155'};">${BULAN_SHORT[m]}</button>`;
            }

            if (this._agState.tab === 'rekap') {
                const mr = d.monthly_recap || [];
                body.innerHTML = `
                    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:14px;text-align:left;overflow-x:auto;">
                        <div style="font-weight:800;margin-bottom:10px;">📊 Rekapitulasi Agenda Tahun ${this._agState.tahun}</div>
                        <table style="width:100%;border-collapse:collapse;font-size:0.8rem;">
                            <thead><tr style="background:#f8fafc;"><th style="padding:7px;text-align:left;border-bottom:1px solid #e2e8f0;">Bulan</th><th style="padding:7px;border-bottom:1px solid #e2e8f0;">Total</th><th style="padding:7px;border-bottom:1px solid #e2e8f0;">Terlaksana</th><th style="padding:7px;border-bottom:1px solid #e2e8f0;">Tdk Terlaksana</th><th style="padding:7px;border-bottom:1px solid #e2e8f0;">%</th></tr></thead>
                            <tbody>
                                ${mr.map(r => `<tr><td style="padding:7px;border-bottom:1px solid #f1f5f9;font-weight:700;">${esc(r.nama_bulan)}</td><td style="padding:7px;text-align:center;border-bottom:1px solid #f1f5f9;">${r.total}</td><td style="padding:7px;text-align:center;border-bottom:1px solid #f1f5f9;color:#16a34a;font-weight:700;">${r.dilaksanakan}</td><td style="padding:7px;text-align:center;border-bottom:1px solid #f1f5f9;color:#dc2626;">${r.tidak_dilaksanakan}</td><td style="padding:7px;text-align:center;border-bottom:1px solid #f1f5f9;font-weight:800;">${r.persentase}%</td></tr>`).join('')}
                            </tbody>
                        </table>
                    </div>
                `;
                return;
            }

            const items = d.items || [];
            const grouped = {};
            items.forEach(it => {
                if (!grouped[it.bulan]) grouped[it.bulan] = [];
                grouped[it.bulan].push(it);
            });
            const months = Object.keys(grouped).map(Number).sort((a, b) => a - b);

            const listHtml = months.length ? months.map(m => `
                <div style="font-weight:800;font-size:0.86rem;color:#334155;margin:14px 0 8px;text-align:left;">📆 ${BULAN_NAMA[m]} ${this._agState.tahun} (${grouped[m].length})</div>
                ${grouped[m].map(it => {
                    const stBg = it.status_pelaksanaan === 'dilaksanakan' ? '#dcfce7' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fee2e2' : '#e0f2fe');
                    const stFg = it.status_pelaksanaan === 'dilaksanakan' ? '#15803d' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#b91c1c' : '#0369a1');
                    const stTxt = it.status_pelaksanaan === 'dilaksanakan' ? '✓ Dilaksanakan' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '✕ Tidak Dilaksanakan' : '📅 Direncanakan');
                    const docUrl = fileUrl(it.dokumentasi_path);
                    return `
                        <div style="background:#fff;border:1px solid #e2e8f0;border-left:4px solid ${esc(it.jenis_warna || '#2563EB')};border-radius:14px;padding:13px 14px;margin-bottom:10px;text-align:left;">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span style="font-size:0.74rem;font-weight:800;color:${esc(it.jenis_warna || '#2563EB')};">${esc(it.tanggal)}${it.tanggal_selesai && it.tanggal_selesai !== it.tanggal ? ' s.d. ' + esc(it.tanggal_selesai) : ''}${it.waktu ? ' • ' + esc(it.waktu) : ''}</span>
                                <span style="padding:2px 8px;border-radius:99px;font-size:0.69rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                            </div>
                            <div style="font-weight:800;font-size:0.96rem;color:#0f172a;margin-top:5px;">${esc(it.judul)}</div>
                            <div style="font-size:0.75rem;color:#64748b;margin-top:2px;">🏷️ ${esc(it.jenis_nama)} • 👤 PJ: <strong>${esc(it.pj_nama || '-')}</strong></div>
                            ${it.deskripsi ? `<div style="font-size:0.82rem;color:#475569;margin-top:6px;white-space:pre-wrap;">${esc(it.deskripsi)}</div>` : ''}
                            ${it.catatan_pelaksanaan ? `<div style="margin-top:6px;padding:7px 9px;border-radius:9px;font-size:0.76rem;background:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fef2f2' : '#f0fdf4'};color:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#991b1b' : '#166534'};"><strong>${it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Alasan:' : 'Catatan:'}</strong> ${esc(it.catatan_pelaksanaan)}</div>` : ''}
                            ${docUrl ? `<div style="margin-top:7px;"><a href="${esc(docUrl)}" target="_blank" style="font-size:0.76rem;font-weight:700;color:#2563eb;text-decoration:none;">📎 Lihat Dokumentasi (${esc(it.dokumentasi_name || 'Lampiran')})</a></div>` : ''}
                            ${it.can_update_pelaksanaan ? `<div style="margin-top:10px;"><button type="button" onclick="GuruKaryakuAgenda.openPelaksanaanModal(${it.id})" style="border:none;background:#2563eb;color:#fff;padding:7px 12px;border-radius:9px;font-size:0.76rem;font-weight:700;cursor:pointer;">⚡ Update Pelaksanaan</button></div>` : ''}
                        </div>
                    `;
                }).join('')}
            `).join('') : '<div style="background:#fff;border:1px dashed #cbd5e1;border-radius:16px;padding:30px;color:#64748b;">Belum ada agenda pada periode ini.</div>';

            body.innerHTML = `
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
                    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px;"><div style="font-size:1.25rem;font-weight:900;">${s.total || 0}</div><div style="font-size:0.68rem;color:#64748b;font-weight:700;">TOTAL</div></div>
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:10px;"><div style="font-size:1.25rem;font-weight:900;color:#15803d;">${s.dilaksanakan || 0}</div><div style="font-size:0.68rem;color:#15803d;font-weight:700;">TERLAKSANA</div></div>
                    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:10px;"><div style="font-size:1.25rem;font-weight:900;color:#dc2626;">${s.tidak_dilaksanakan || 0}</div><div style="font-size:0.68rem;color:#dc2626;font-weight:700;">TDK TERLAKSANA</div></div>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:12px;justify-content:flex-start;">${monthPills}</div>
                ${listHtml}
            `;
        },

        openPelaksanaanModal(id) {
            const it = (this._agState.data?.items || []).find(x => Number(x.id) === Number(id));
            if (!it) return;
            const cur = it.status_pelaksanaan === 'direncanakan' ? 'dilaksanakan' : it.status_pelaksanaan;
            openSheet('Update Pelaksanaan Agenda', `
                <div style="display:grid;gap:12px;">
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;">
                        <div style="font-weight:800;color:#0f172a;">${esc(it.judul)}</div>
                        <div style="font-size:0.76rem;color:#64748b;">📅 ${esc(it.tanggal)} • ${esc(it.jenis_nama)}</div>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;margin-bottom:4px;">Status Pelaksanaan *</label>
                        <select id="gAgPelStatus" onchange="GuruKaryakuAgenda._togglePelFields()" style="width:100%;padding:10px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.86rem;">
                            <option value="dilaksanakan" ${cur === 'dilaksanakan' ? 'selected' : ''}>✅ Dilaksanakan</option>
                            <option value="tidak_dilaksanakan" ${cur === 'tidak_dilaksanakan' ? 'selected' : ''}>❌ Tidak Dilaksanakan</option>
                        </select>
                    </div>
                    <div id="gAgPelDocWrap" style="${cur === 'dilaksanakan' ? '' : 'display:none;'}">
                        <label style="display:block;font-size:0.78rem;font-weight:700;margin-bottom:4px;">Upload Dokumentasi (Foto / PDF, maks 5MB)</label>
                        <input id="gAgPelFile" type="file" accept="image/*,.pdf" style="width:100%;padding:8px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.82rem;box-sizing:border-box;">
                    </div>
                    <div>
                        <label id="gAgPelNoteLbl" style="display:block;font-size:0.78rem;font-weight:700;margin-bottom:4px;">${cur === 'tidak_dilaksanakan' ? 'Catatan Kenapa Tidak Dilaksanakan *' : 'Catatan Kegiatan'}</label>
                        <textarea id="gAgPelNote" rows="3" style="width:100%;padding:10px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.86rem;box-sizing:border-box;">${esc(it.catatan_pelaksanaan || '')}</textarea>
                    </div>
                    <button type="button" onclick="GuruKaryakuAgenda.submitPelaksanaan(${it.id})" style="width:100%;border:none;background:#2563eb;color:#fff;padding:12px;border-radius:12px;font-weight:800;cursor:pointer;">💾 Simpan Update</button>
                </div>
            `);
        },

        _togglePelFields() {
            const st = document.getElementById('gAgPelStatus')?.value;
            const docW = document.getElementById('gAgPelDocWrap');
            const lbl = document.getElementById('gAgPelNoteLbl');
            if (docW) docW.style.display = st === 'dilaksanakan' ? 'block' : 'none';
            if (lbl) lbl.textContent = st === 'tidak_dilaksanakan' ? 'Catatan Kenapa Tidak Dilaksanakan *' : 'Catatan Kegiatan';
        },

        async submitPelaksanaan(id) {
            const st = document.getElementById('gAgPelStatus')?.value || 'dilaksanakan';
            const note = (document.getElementById('gAgPelNote')?.value || '').trim();
            if (st === 'tidak_dilaksanakan' && !note) {
                showToast('Catatan alasan tidak dilaksanakan wajib diisi.', 'warning');
                return;
            }
            const fd = new FormData();
            fd.append('id', String(id));
            fd.append('status_pelaksanaan', st);
            fd.append('catatan_pelaksanaan', note);
            const fEl = document.getElementById('gAgPelFile');
            if (st === 'dilaksanakan' && fEl && fEl.files && fEl.files[0]) {
                fd.append('dokumentasi', fEl.files[0]);
            }
            const res = await apiPostForm('api/agenda.php?action=update_pelaksanaan', fd);
            if (res && res.success) {
                closeSheet();
                showToast(res.message, 'success');
                await this._loadAgendaData();
            } else {
                showToast(res?.message || 'Gagal memperbarui pelaksanaan.', 'error');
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
