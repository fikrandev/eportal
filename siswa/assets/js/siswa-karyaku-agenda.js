/**
 * WebApp Murid — Karyaku (My Portofolio) & Agenda Sekolah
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
        closeSheet();
        const ov = document.createElement('div');
        ov.id = 'skaModalOverlay';
        ov.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(15,23,42,0.58);display:flex;align-items:flex-end;justify-content:center;padding:12px;backdrop-filter:blur(3px);';
        ov.innerHTML = `
            <div style="background:#fff;width:100%;max-width:560px;max-height:90vh;border-radius:20px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.28);">
                <div style="padding:14px 18px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;justify-content:space-between;background:#f8fafc;">
                    <div style="font-weight:800;font-size:0.98rem;color:#0f172a;">${esc(title)}</div>
                    <button type="button" onclick="window.SiswaKaryakuAgenda.closeSheet()" style="border:none;background:#e2e8f0;width:30px;height:30px;border-radius:50%;font-weight:800;cursor:pointer;">✕</button>
                </div>
                <div style="padding:16px 18px;overflow-y:auto;flex:1;">${bodyHtml}</div>
            </div>
        `;
        ov.addEventListener('click', (e) => { if (e.target === ov) closeSheet(); });
        document.body.appendChild(ov);
    }

    function closeSheet() {
        const ov = document.getElementById('skaModalOverlay');
        if (ov) ov.remove();
    }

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
            const container = document.getElementById('appContent');
            if (!container) return;
            container.innerHTML = `
                <div class="page-enter" style="padding-bottom:24px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap;">
                        <div>
                            <h2 style="margin:0 0 2px;font-size:1.3rem;">Karyaku</h2>
                            <p style="margin:0;font-size:0.78rem;color:var(--text-muted);">My Portofolio — Personal &amp; Tim</p>
                        </div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button type="button" onclick="SiswaKaryakuAgenda.printKaryaku()" style="border:none;background:#ef4444;color:#fff;padding:8px 12px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;">🖨️ Cetak</button>
                            <button type="button" onclick="SiswaKaryakuAgenda.openAddModal()" style="border:none;background:#4F46E5;color:#fff;padding:8px 13px;border-radius:10px;font-size:0.78rem;font-weight:700;cursor:pointer;">+ Tambah Karya</button>
                        </div>
                    </div>
                    <div id="sKarBody"><div style="text-align:center;padding:36px 16px;color:#64748b;">Memuat portofolio Karyaku...</div></div>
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
                if (b) b.innerHTML = '<div class="card" style="padding:24px;color:#dc2626;">Gagal memuat data Karyaku.</div>';
            }
        },

        _renderKaryakuList() {
            const body = document.getElementById('sKarBody');
            if (!body) return;
            const items = this._karState.items || [];
            if (!items.length) {
                body.innerHTML = `
                    <div class="card" style="text-align:center;padding:36px 18px;color:#64748b;border:1.5px dashed #cbd5e1;">
                        <div style="font-size:2.1rem;margin-bottom:6px;">🎨</div>
                        <div style="font-weight:800;color:#334155;">Belum Ada Portofolio Karya</div>
                        <div style="font-size:0.78rem;margin-top:4px;">Klik tombol <strong>+ Tambah Karya</strong> untuk mengunggah karya personal maupun tim Anda.</div>
                    </div>
                `;
                return;
            }

            body.innerHTML = items.map(it => {
                const stBg = it.status === 'approved' ? '#dcfce7' : (it.status === 'rejected' ? '#fee2e2' : '#fef3c7');
                const stFg = it.status === 'approved' ? '#15803d' : (it.status === 'rejected' ? '#b91c1c' : '#b45309');
                const stTxt = it.status === 'approved' ? '✓ Disetujui Pembina' : (it.status === 'rejected' ? '✕ Ditolak' : '⏳ Menunggu Approval Pembina');
                const fUrl = fileUrl(it.file_path);

                const teamHtml = (it.tipe_karya === 'tim' && it.members && it.members.length)
                    ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:#f8fafc;font-size:0.76rem;color:#334155;"><strong>👥 Tim:</strong> ${esc(it.owner_nama)} (${esc(it.owner_sub || '')}), ${it.members.map(m => `${esc(m.nama)}${m.kelas ? ` (${esc(m.kelas)})` : ''}`).join(', ')}</div>`
                    : '';

                const fileHtml = fUrl
                    ? (it.file_type === 'pdf'
                        ? `<a href="${esc(fUrl)}" target="_blank" style="display:inline-flex;align-items:center;gap:5px;margin-top:8px;padding:6px 11px;border-radius:9px;background:#fef2f2;color:#dc2626;font-size:0.76rem;font-weight:700;text-decoration:none;">📄 Buka PDF (${esc(it.file_name || 'Lampiran')})</a>`
                        : `<div style="margin-top:8px;"><img src="${esc(fUrl)}" onclick="if(typeof App!=='undefined'&&App.showImageLightbox){App.showImageLightbox(this.src);}else{window.open(this.src,'_blank');}" style="max-height:160px;max-width:100%;border-radius:10px;border:1px solid #e2e8f0;object-fit:cover;cursor:pointer;" alt="Lampiran Karya"></div>`)
                    : '';

                return `
                    <div class="card" style="padding:15px;margin-bottom:12px;text-align:left;">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                            <div>
                                <span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:0.7rem;font-weight:800;background:#eef2ff;color:#4338ca;">${esc(it.jenis_nama)}</span>
                                <span style="display:inline-block;padding:2px 8px;border-radius:99px;font-size:0.7rem;font-weight:700;background:#f1f5f9;color:#475569;margin-left:4px;">${it.tipe_karya === 'tim' ? '👥 Tim' : '👤 Personal'}</span>
                            </div>
                            <span style="padding:3px 9px;border-radius:99px;font-size:0.7rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                        </div>
                        <div style="font-weight:800;font-size:1rem;color:#0f172a;margin-top:8px;">${esc(it.judul)}</div>
                        ${!it.is_owner ? `<div style="font-size:0.76rem;color:#059669;font-weight:700;margin-top:2px;">👥 Karya Tim bersama ${esc(it.owner_nama)}</div>` : ''}
                        <div style="font-size:0.75rem;color:#64748b;margin-top:3px;">👨‍🏫 Pembina: <strong>${esc(it.pembina_nama || '-')}</strong></div>
                        ${it.deskripsi ? `<div style="font-size:0.84rem;color:#475569;margin-top:6px;white-space:pre-wrap;line-height:1.45;">${esc(it.deskripsi)}</div>` : ''}
                        ${teamHtml}
                        ${fileHtml}
                        ${it.catatan_approval ? `<div style="margin-top:8px;padding:7px 10px;border-radius:9px;background:#eff6ff;color:#1e40af;font-size:0.76rem;">💬 Catatan Pembina: ${esc(it.catatan_approval)}</div>` : ''}
                        ${it.is_owner && it.status !== 'approved' ? `<div style="margin-top:10px;text-align:right;"><button type="button" onclick="SiswaKaryakuAgenda.deleteKarya(${it.id})" style="border:1px solid #fecaca;background:#fef2f2;color:#dc2626;padding:6px 12px;border-radius:9px;font-size:0.74rem;font-weight:700;cursor:pointer;">🗑️ Hapus</button></div>` : ''}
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
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Judul Karya *</label>
                        <input id="sKarJudul" type="text" placeholder="Contoh: Robot Line Follower / Poster Lingkungan" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Jenis Karya *</label>
                        <select id="sKarJenis" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">${jenisOpts}</select>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Personal / Tim *</label>
                        <select id="sKarTipe" onchange="SiswaKaryakuAgenda._onTipeChange()" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">
                            <option value="personal">👤 Personal (Sendiri)</option>
                            <option value="tim">👥 Tim (Kelompok)</option>
                        </select>
                    </div>
                    <div id="sKarTeamBox" style="display:none;padding:12px;border-radius:12px;background:#f8fafc;border:1.5px dashed #94a3b8;">
                        <div style="font-weight:800;font-size:0.82rem;color:#0f172a;margin-bottom:4px;">👥 Pilih Anggota Tim (Pilih Kelas → Pilih Nama)</div>
                        <div style="font-size:0.73rem;color:#475569;margin-bottom:10px;">Nama-nama yang dipilih, setelah approval dari pembina, otomatis akan muncul di portofolio semua anggota tim.</div>
                        <div id="sKarTeamRows"></div>
                        <button type="button" onclick="SiswaKaryakuAgenda.addTeamRow()" style="margin-top:6px;border:1px solid #4F46E5;background:#eef2ff;color:#4338ca;padding:7px 12px;border-radius:9px;font-size:0.78rem;font-weight:700;cursor:pointer;">+ Tim Lagi?</button>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Pilih Pembina (Guru) *</label>
                        <select id="sKarPembina" style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.88rem;box-sizing:border-box;">${guruOpts}</select>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Deskripsi Karya</label>
                        <textarea id="sKarDesk" rows="3" placeholder="Ceritakan tentang karya yang dibuat..." style="width:100%;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.86rem;box-sizing:border-box;"></textarea>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.78rem;font-weight:700;color:#334155;margin-bottom:4px;">Upload Karya (Gambar/Image atau PDF, maks 5MB)</label>
                        <input id="sKarFile" type="file" accept="image/*,.pdf" style="width:100%;padding:8px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:0.82rem;box-sizing:border-box;">
                    </div>
                    <div style="font-size:0.74rem;color:#b45309;background:#fffbeb;padding:8px 10px;border-radius:9px;">⏳ Setelah disimpan, karya akan menunggu approval dari Guru Pembina.</div>
                    <button type="button" id="btnSKarSubmit" onclick="SiswaKaryakuAgenda.submitKaryaku()" style="width:100%;border:none;background:#4F46E5;color:#fff;padding:12px;border-radius:12px;font-weight:800;font-size:0.9rem;cursor:pointer;">💾 Simpan Karya</button>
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
            wrap.innerHTML = this._karState.teamRows.map((r, i) => {
                const kOpts = ['<option value="">-- Pilih Kelas --</option>'].concat(
                    classes.map(c => `<option value="${esc(c)}" ${r.kelas === c ? 'selected' : ''}>${esc(c)}</option>`)
                ).join('');
                const studs = this._karState.studentsCache[r.kelas] || [];
                const sOpts = ['<option value="">-- Pilih Nama --</option>'].concat(
                    studs.map(s => `<option value="${s.id}" ${String(r.member_id) === String(s.id) ? 'selected' : ''}>${esc(s.nama)} (${esc(s.nis || '')})</option>`)
                ).join('');

                return `
                    <div style="display:grid;grid-template-columns:1fr 1.4fr auto;gap:6px;margin-bottom:8px;align-items:center;">
                        <select onchange="SiswaKaryakuAgenda._onKelasChange(${r.key}, this.value)" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.8rem;">${kOpts}</select>
                        <select onchange="SiswaKaryakuAgenda._onStudentChange(${r.key}, this.value)" style="padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.8rem;">${sOpts}</select>
                        <button type="button" onclick="SiswaKaryakuAgenda.removeTeamRow(${r.key})" style="border:none;background:#fee2e2;color:#dc2626;border-radius:8px;padding:7px 9px;font-size:0.75rem;font-weight:700;cursor:pointer;">✕</button>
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
                    <div style="font-weight:700;color:#4F46E5;margin-top:2px;">REKAPITULASI PORTOFOLIO KARYAKU (MURID)</div>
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
            const container = document.getElementById('appContent');
            if (!container) return;
            container.innerHTML = `
                <div class="page-enter" style="padding-bottom:24px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;">
                        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                            <button type="button" onclick="location.hash='#/dashboard'" style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;width:38px;height:38px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:#334155;flex-shrink:0;">
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                            </button>
                            <div style="min-width:0;">
                                <h2 style="margin:0;font-size:1.15rem;font-weight:800;color:var(--text-primary,#0f172a);">Agenda Sekolah</h2>
                                <p style="margin:2px 0 0;font-size:0.74rem;color:var(--text-muted,#64748b);">Jadwal kegiatan sekolah per bulan</p>
                            </div>
                        </div>
                        <div id="sAgYearWrap"></div>
                    </div>
                    <div id="sAgBody"><div style="text-align:center;padding:36px 16px;color:#64748b;">Memuat Agenda Sekolah...</div></div>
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
                if (b) b.innerHTML = '<div class="card" style="padding:24px;text-align:center;color:#dc2626;">Gagal memuat Agenda Sekolah.</div>';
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
                    <select onchange="SiswaKaryakuAgenda.selectYear(this.value)" style="padding:7px 10px;border-radius:10px;border:1.5px solid #cbd5e1;background:#fff;font-size:0.8rem;font-weight:800;color:#0f172a;outline:none;">
                        ${years.map(y => `<option value="${y}" ${Number(this._agState.tahun) === Number(y) ? 'selected' : ''}>${y}</option>`).join('')}
                    </select>
                `;
            }

            let pills = `<button type="button" onclick="SiswaKaryakuAgenda.selectMonth(0)" style="padding:7px 12px;border-radius:99px;border:none;font-size:0.75rem;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;background:${this._agState.bulan === 0 ? 'var(--primary,#2563eb)' : '#f1f5f9'};color:${this._agState.bulan === 0 ? '#fff' : '#334155'};">Semua Bulan</button>`;
            for (let m = 1; m <= 12; m++) {
                pills += `<button type="button" onclick="SiswaKaryakuAgenda.selectMonth(${m})" style="padding:7px 11px;border-radius:99px;border:none;font-size:0.75rem;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;background:${this._agState.bulan === m ? 'var(--primary,#2563eb)' : '#f1f5f9'};color:${this._agState.bulan === m ? '#fff' : '#334155'};">${BULAN_SHORT[m]}</button>`;
            }

            const grouped = {};
            items.forEach(it => {
                if (!grouped[it.bulan]) grouped[it.bulan] = [];
                grouped[it.bulan].push(it);
            });
            const months = Object.keys(grouped).map(Number).sort((a, b) => a - b);

            const cardsHtml = months.length ? months.map(m => `
                <div style="display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px;">
                    <div style="font-weight:800;font-size:0.88rem;color:#1e293b;">📆 ${BULAN_NAMA[m]} ${this._agState.tahun}</div>
                    <span style="font-size:0.72rem;font-weight:700;color:#64748b;background:#f1f5f9;padding:2px 8px;border-radius:99px;">${grouped[m].length} kegiatan</span>
                </div>
                ${grouped[m].map(it => {
                    const stBg = it.status_pelaksanaan === 'dilaksanakan' ? '#dcfce7' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fee2e2' : '#e0f2fe');
                    const stFg = it.status_pelaksanaan === 'dilaksanakan' ? '#15803d' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#b91c1c' : '#0369a1');
                    const stTxt = it.status_pelaksanaan === 'dilaksanakan' ? '✓ Dilaksanakan' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? '✕ Tidak Dilaksanakan' : '📅 Direncanakan');
                    const docUrl = fileUrl(it.dokumentasi_path);
                    return `
                        <div class="card" style="padding:14px 15px;margin-bottom:10px;text-align:left;border-radius:16px;border:1px solid #e2e8f0;border-left:4px solid ${esc(it.jenis_warna || '#2563EB')};background:#fff;">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span style="font-size:0.75rem;font-weight:800;color:${esc(it.jenis_warna || '#2563EB')};">${esc(it.tanggal)}${it.tanggal_selesai && it.tanggal_selesai !== it.tanggal ? ' s.d. ' + esc(it.tanggal_selesai) : ''}${it.waktu ? ' • ' + esc(it.waktu) : ''}</span>
                                <span style="padding:3px 9px;border-radius:99px;font-size:0.69rem;font-weight:800;background:${stBg};color:${stFg};">${stTxt}</span>
                            </div>
                            <div style="font-weight:800;font-size:0.96rem;color:#0f172a;margin-top:6px;">${esc(it.judul)}</div>
                            <div style="font-size:0.75rem;color:#64748b;margin-top:3px;">🏷️ ${esc(it.jenis_nama)} • 👤 PJ: <strong>${esc(it.pj_nama || '-')}</strong></div>
                            ${it.deskripsi ? `<div style="font-size:0.82rem;color:#475569;margin-top:7px;line-height:1.45;white-space:pre-wrap;">${esc(it.deskripsi)}</div>` : ''}
                            ${it.catatan_pelaksanaan ? `<div style="margin-top:8px;padding:8px 10px;border-radius:10px;font-size:0.76rem;background:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fef2f2' : '#f0fdf4'};color:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#991b1b' : '#166534'};"><strong>${it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Alasan:' : 'Catatan:'}</strong> ${esc(it.catatan_pelaksanaan)}</div>` : ''}
                            ${docUrl ? (it.dokumentasi_type === 'pdf'
                                ? `<div style="margin-top:8px;"><a href="${esc(docUrl)}" target="_blank" style="font-size:0.76rem;font-weight:700;color:#dc2626;text-decoration:none;">📄 Buka Dokumentasi PDF</a></div>`
                                : `<div style="margin-top:8px;"><img src="${esc(docUrl)}" onclick="if(typeof App!=='undefined'&&App.showImageLightbox){App.showImageLightbox(this.src);}else{window.open(this.src,'_blank');}" style="max-height:160px;width:100%;border-radius:10px;border:1px solid #e2e8f0;object-fit:cover;cursor:pointer;" alt="Dokumentasi"></div>`) : ''}
                        </div>
                    `;
                }).join('')}
            `).join('') : `
                <div class="card" style="padding:32px 18px;text-align:center;color:#64748b;border-radius:16px;border:1.5px dashed #cbd5e1;background:#fff;">
                    <div style="font-size:1.8rem;margin-bottom:6px;">📅</div>
                    <div style="font-weight:700;color:#334155;font-size:0.88rem;">Belum ada agenda sekolah</div>
                    <div style="font-size:0.76rem;margin-top:3px;">Belum ada kegiatan tercatat untuk ${this._agState.bulan ? BULAN_NAMA[this._agState.bulan] + ' ' : 'Tahun '}${this._agState.tahun}.</div>
                </div>
            `;

            body.innerHTML = `
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;text-align:center;">
                    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:10px 6px;"><div style="font-size:1.2rem;font-weight:900;color:#0f172a;">${s.total || 0}</div><div style="font-size:0.68rem;color:#64748b;font-weight:700;">TOTAL</div></div>
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:14px;padding:10px 6px;"><div style="font-size:1.2rem;font-weight:900;color:#15803d;">${s.dilaksanakan || 0}</div><div style="font-size:0.68rem;color:#166534;font-weight:700;">TERLAKSANA</div></div>
                    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:14px;padding:10px 6px;"><div style="font-size:1.2rem;font-weight:900;color:#1d4ed8;">${s.direncanakan || 0}</div><div style="font-size:0.68rem;color:#1e40af;font-weight:700;">RENCANA</div></div>
                </div>
                <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:10px;margin-bottom:12px;">
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">${pills}</div>
                </div>
                ${cardsHtml}
            `;
        }
    };
})();
