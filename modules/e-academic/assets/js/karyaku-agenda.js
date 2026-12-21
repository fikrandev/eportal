/**
 * E-Academic Companion Module:
 * 1. Karyaku (My Portofolio) — Monitoring, Approval, Master Jenis Karya, Rekapitulasi Cetak
 * 2. Agenda Sekolah — Agenda per bulan (semua bulan), Master Jenis Kegiatan, Update Pelaksanaan + Dokumentasi, Rekapitulasi & Cetak Laporan
 */
(function () {
    if (typeof Curriculum === 'undefined') return;

    const BULAN_NAMA = [
        '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const BULAN_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    Object.assign(Curriculum, {
        // =========================================================================
        // 1. KARYAKU (MY PORTOFOLIO) — E-ACADEMIC
        // =========================================================================
        _karyakuState: {
            tab: 'list', // list | jenis
            meta: { jenis: [], teachers: [], classes: [], available_years: [], can_edit: true, is_admin: true, scope: 'all' },
            items: [],
            summary: {},
            filters: { owner_type: 'all', status: 'all', jenis_id: '', kelas: '', tahun: '', tanggal_awal: '', tanggal_akhir: '', q: '' }
        },

        _karyakuFileUrl(relPath) {
            if (!relPath) return '';
            if (/^https?:\/\//i.test(relPath) || relPath.startsWith('data:')) return relPath;
            return (this.baseUrl || '/').replace(/\/+$/, '') + '/' + relPath.replace(/^\/+/, '');
        },

        renderKaryaku($content) {
            $content.html(`
                <div class="acad-card" style="margin-bottom:16px;">
                    <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                            <button type="button" id="karTabListBtn" class="btn btn-sm btn-primary" onclick="Curriculum.switchKaryakuTab('list')">📁 Daftar Karyaku</button>
                            <button type="button" id="karTabJenisBtn" class="btn btn-sm btn-ghost" onclick="Curriculum.switchKaryakuTab('jenis')">🏷️ Master Jenis Karya</button>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;" id="karyakuTopActions">
                            <button type="button" class="btn btn-sm" style="background:#ef4444;color:#fff;" onclick="Curriculum.printKaryakuRekap()">🖨️ Rekapitulasi Cetak</button>
                        </div>
                    </div>
                </div>
                <div id="karyakuBody"><div style="text-align:center;padding:42px;color:#64748b;">Memuat data Karyaku...</div></div>
            `);

            this._karyakuState.tab = 'list';
            this._loadKaryakuAll();
        },

        switchKaryakuTab(tab) {
            this._karyakuState.tab = tab;
            $('#karTabListBtn').toggleClass('btn-primary', tab === 'list').toggleClass('btn-ghost', tab !== 'list');
            $('#karTabJenisBtn').toggleClass('btn-primary', tab === 'jenis').toggleClass('btn-ghost', tab !== 'jenis');
            this._renderKaryakuCurrentTab();
        },

        _loadKaryakuAll() {
            const f = this._karyakuState.filters;
            const qs = new URLSearchParams({
                action: 'list',
                owner_type: f.owner_type || 'all',
                status: f.status || 'all',
                jenis_id: f.jenis_id || '',
                kelas: f.kelas || '',
                tahun: f.tahun || '',
                tanggal_awal: f.tanggal_awal || '',
                tanggal_akhir: f.tanggal_akhir || '',
                q: f.q || ''
            }).toString();

            $.when(
                this.api('karyaku.php?action=meta'),
                this.api('karyaku.php?' + qs)
            ).done((metaRes, listRes) => {
                if (metaRes[0] && metaRes[0].success) {
                    this._karyakuState.meta = metaRes[0].data || this._karyakuState.meta;
                }
                if (listRes[0] && listRes[0].success) {
                    const d = listRes[0].data || {};
                    this._karyakuState.items = d.items || [];
                    this._karyakuState.summary = d.summary || {};
                    if (Array.isArray(d.jenis)) this._karyakuState.meta.jenis = d.jenis;
                }
                this._renderKaryakuCurrentTab();
            }).fail(() => {
                $('#karyakuBody').html('<div class="acad-card"><div class="acad-card-body" style="color:#ef4444;text-align:center;padding:30px;">Gagal memuat data Karyaku.</div></div>');
            });
        },

        _reloadKaryakuListOnly() {
            const f = this._karyakuState.filters;
            const qs = new URLSearchParams({
                action: 'list',
                owner_type: f.owner_type || 'all',
                status: f.status || 'all',
                jenis_id: f.jenis_id || '',
                kelas: f.kelas || '',
                tahun: f.tahun || '',
                tanggal_awal: f.tanggal_awal || '',
                tanggal_akhir: f.tanggal_akhir || '',
                q: f.q || ''
            }).toString();
            this.api('karyaku.php?' + qs).done(res => {
                if (res && res.success && res.data) {
                    this._karyakuState.items = res.data.items || [];
                    this._karyakuState.summary = res.data.summary || {};
                    if (Array.isArray(res.data.jenis)) this._karyakuState.meta.jenis = res.data.jenis;
                    this._renderKaryakuCurrentTab();
                }
            });
        },

        _renderKaryakuCurrentTab() {
            const st = this._karyakuState;
            const canEdit = !!(st.meta.can_edit && (!window.ModuleRBAC || ModuleRBAC.canEdit('karyaku')));
            if (!canEdit) {
                $('#karTabJenisBtn').hide();
            } else {
                $('#karTabJenisBtn').show();
            }
            if (st.tab === 'jenis') {
                this._renderKaryakuJenisView(canEdit);
            } else {
                this._renderKaryakuListView(canEdit);
            }
        },

        _renderKaryakuListView(canEdit) {
            const st = this._karyakuState;
            const s = st.summary || {};
            const f = st.filters;
            const items = st.items || [];
            const jenisList = st.meta.jenis || [];
            const classes = st.meta.classes || [];
            const isAdmin = !!st.meta.is_admin;
            const curUid = Number(this.state.user?.id || 0);

            const jenisOpts = ['<option value="">Semua Jenis Karya</option>'].concat(
                jenisList.map(j => `<option value="${j.id}" ${String(f.jenis_id) === String(j.id) ? 'selected' : ''}>${this.escapeHtml(j.nama)}</option>`)
            ).join('');
            const kelasOpts = ['<option value="">Semua Kelas</option>'].concat(
                classes.map(c => `<option value="${this.escapeHtml(c)}" ${f.kelas === c ? 'selected' : ''}>${this.escapeHtml(c)}</option>`)
            ).join('');
            const years = Array.isArray(st.meta.available_years) ? st.meta.available_years : [];
            const yearOpts = ['<option value="">Semua Tahun</option>'].concat(
                years.filter(Boolean).map(y => `<option value="${this.escapeHtml(y)}" ${String(f.tahun) === String(y) ? 'selected' : ''}>${this.escapeHtml(y)}</option>`)
            ).join('');

            const rowsHtml = items.length ? items.map((it, idx) => {
                const stBadge = it.status === 'approved'
                    ? '<span class="badge badge-success">✓ Disetujui</span>'
                    : (it.status === 'rejected'
                        ? '<span class="badge badge-danger">✕ Ditolak</span>'
                        : '<span class="badge badge-warning" style="background:#fef3c7;color:#b45309;">⏳ Menunggu</span>');

                const membersHtml = (it.tipe_karya === 'tim' && Array.isArray(it.members) && it.members.length)
                    ? (() => {
                        const ownerTxt = `${this.escapeHtml(it.owner_nama)}${it.owner_sub ? ` (${this.escapeHtml(it.owner_sub)})` : ''}`;
                        const others = it.members
                            .filter(m => !(String(m.member_type || '') === String(it.owner_type || '') && Number(m.member_id || 0) === Number(it.owner_id || 0)))
                            .map(m => `${this.escapeHtml(m.nama)}${m.kelas ? ` (${this.escapeHtml(m.kelas)})` : ''}`);
                        return `<div style="margin-top:4px;font-size:0.73rem;color:#475569;"><strong>Tim:</strong> ${[ownerTxt, ...others].join(', ')}</div>`;
                    })()
                    : '';

                const fileUrl = this._karyakuFileUrl(it.file_path);
                const fileBtn = fileUrl
                    ? (it.file_type === 'pdf'
                        ? `<a href="${this.escapeHtml(fileUrl)}" target="_blank" class="btn btn-xs btn-ghost" style="text-decoration:none;color:#dc2626;font-weight:700;">📄 PDF</a>`
                        : `<button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.previewImageModal('${this.escapeHtml(fileUrl)}')">🖼️ Foto</button>`)
                    : '<span style="color:#94a3b8;font-size:0.75rem;">—</span>';

                const canApproveRow = canEdit && (isAdmin || (it.owner_type === 'student' && Number(it.pembina_user_id) === curUid));

                const tglRaw = it.tanggal_karya || (it.created_at || '').substring(0, 10);
                const tglLabel = (() => {
                    if (!tglRaw) return '-';
                    const parts = String(tglRaw).split('-');
                    if (parts.length !== 3) return tglRaw;
                    const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                    return `${parseInt(parts[2], 10)} ${months[parseInt(parts[1], 10)] || parts[1]} ${parts[0]}`;
                })();

                return `
                    <tr>
                        <td style="text-align:center;width:44px;">${idx + 1}</td>
                        <td style="white-space:nowrap;font-weight:600;color:#334155;font-size:0.8rem;">${this.escapeHtml(tglLabel)}</td>
                        <td>
                            <div style="font-weight:800;color:#0f172a;">${this.escapeHtml(it.judul)}</div>
                            ${it.deskripsi ? `<div style="font-size:0.78rem;color:#475569;margin-top:5px;min-width:220px;max-width:340px;max-height:110px;overflow-y:auto;-webkit-overflow-scrolling:touch;white-space:pre-wrap;line-height:1.45;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px;scrollbar-width:thin;">${this.escapeHtml(it.deskripsi)}</div>` : ''}
                            ${membersHtml}
                            ${it.catatan_approval ? `<div style="font-size:0.72rem;color:#0369a1;margin-top:3px;">💬 ${this.escapeHtml(it.catatan_approval)}</div>` : ''}
                        </td>
                        <td>
                            <span style="display:inline-block;padding:2px 7px;border-radius:99px;font-size:0.68rem;font-weight:800;background:${it.owner_type === 'guru' ? '#ede9fe' : '#e0f2fe'};color:${it.owner_type === 'guru' ? '#6d28d9' : '#0369a1'};">${this.escapeHtml(it.owner_label)}</span>
                            <div style="font-weight:700;color:#1e293b;margin-top:2px;">${this.escapeHtml(it.owner_nama)}</div>
                            <div style="font-size:0.73rem;color:#64748b;">${this.escapeHtml(it.owner_sub || '-')}</div>
                        </td>
                        <td>
                            <div style="font-weight:600;color:#334155;">${this.escapeHtml(it.jenis_nama)}</div>
                            <span style="font-size:0.71rem;color:${it.tipe_karya === 'tim' ? '#7c3aed' : '#475569'};font-weight:700;">${it.tipe_karya === 'tim' ? '👥 Tim' : '👤 Personal'}</span>
                        </td>
                        <td>
                            ${it.owner_type === 'student'
                                ? `<div style="font-size:0.8rem;font-weight:600;">${this.escapeHtml(it.pembina_nama || '-')}</div><div style="font-size:0.7rem;color:#64748b;">Approval Pembina</div>`
                                : `<div style="font-size:0.78rem;font-weight:700;color:#4F46E5;">Admin Kurikulum</div>`}
                        </td>
                        <td style="text-align:center;">${fileBtn}</td>
                        <td style="text-align:center;">
                            ${stBadge}
                            ${it.approved_by_name ? `<div style="font-size:0.68rem;color:#64748b;margin-top:2px;">oleh ${this.escapeHtml(it.approved_by_name)}</div>` : ''}
                        </td>
                        <td style="text-align:right;white-space:nowrap;">
                            ${canApproveRow && it.status !== 'approved' ? `<button type="button" class="btn btn-xs" style="background:#16a34a;color:#fff;" onclick="Curriculum.openKaryakuApprovalModal(${it.id}, 'approved')">✓ Approve</button>` : ''}
                            ${canApproveRow && it.status !== 'rejected' ? `<button type="button" class="btn btn-xs" style="background:#f59e0b;color:#fff;" onclick="Curriculum.openKaryakuApprovalModal(${it.id}, 'rejected')">✕ Tolak</button>` : ''}
                            ${canEdit && isAdmin ? `<button type="button" class="btn btn-xs btn-ghost" style="color:#ef4444;" onclick="Curriculum.deleteKaryaku(${it.id})">🗑️</button>` : ''}
                        </td>
                    </tr>
                `;
            }).join('') : `
                <tr><td colspan="9" style="text-align:center;padding:38px;color:#64748b;">Belum ada data karya yang sesuai filter.</td></tr>
            `;

            $('#karyakuBody').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px;">
                    <div class="acad-card" style="padding:14px 16px;">
                        <div style="font-size:0.74rem;color:#64748b;font-weight:700;text-transform:uppercase;">Total Karya</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#0f172a;margin-top:2px;">${s.total || 0}</div>
                        <div style="font-size:0.72rem;color:#64748b;">Murid: ${s.murid || 0} • Guru: ${s.guru || 0}</div>
                    </div>
                    <div class="acad-card" style="padding:14px 16px;border-left:4px solid #f59e0b;">
                        <div style="font-size:0.74rem;color:#b45309;font-weight:700;text-transform:uppercase;">Menunggu Approval</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#d97706;margin-top:2px;">${s.pending || 0}</div>
                    </div>
                    <div class="acad-card" style="padding:14px 16px;border-left:4px solid #16a34a;">
                        <div style="font-size:0.74rem;color:#15803d;font-weight:700;text-transform:uppercase;">Disetujui</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#16a34a;margin-top:2px;">${s.approved || 0}</div>
                    </div>
                    <div class="acad-card" style="padding:14px 16px;border-left:4px solid #6366f1;">
                        <div style="font-size:0.74rem;color:#4338ca;font-weight:700;text-transform:uppercase;">Personal / Tim</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#4f46e5;margin-top:2px;">${s.personal || 0} / ${s.tim || 0}</div>
                    </div>
                </div>

                <div class="acad-card">
                    <div class="acad-card-header" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;">
                        <div>
                            <h3 style="margin:0;font-size:1rem;font-weight:800;">Portofolio Karyaku (Murid &amp; Guru)</h3>
                            <div style="font-size:0.78rem;color:#64748b;margin-top:2px;">Karya tim yang disetujui otomatis tampil pada portofolio semua anggota tim.</div>
                        </div>
                        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                            <select id="karFilterOwner" class="form-select" style="width:auto;min-width:130px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyKaryakuFilter()">
                                <option value="all" ${f.owner_type === 'all' ? 'selected' : ''}>Semua Pemilik</option>
                                <option value="student" ${f.owner_type === 'student' ? 'selected' : ''}>Murid</option>
                                <option value="guru" ${f.owner_type === 'guru' ? 'selected' : ''}>Guru / PTK</option>
                            </select>
                            <select id="karFilterStatus" class="form-select" style="width:auto;min-width:130px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyKaryakuFilter()">
                                <option value="all" ${f.status === 'all' ? 'selected' : ''}>Semua Status</option>
                                <option value="pending" ${f.status === 'pending' ? 'selected' : ''}>Menunggu</option>
                                <option value="approved" ${f.status === 'approved' ? 'selected' : ''}>Disetujui</option>
                                <option value="rejected" ${f.status === 'rejected' ? 'selected' : ''}>Ditolak</option>
                            </select>
                            <select id="karFilterJenis" class="form-select" style="width:auto;min-width:145px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyKaryakuFilter()">${jenisOpts}</select>
                            <select id="karFilterKelas" class="form-select" style="width:auto;min-width:125px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyKaryakuFilter()">${kelasOpts}</select>
                            <select id="karFilterTahun" class="form-select" style="width:auto;min-width:115px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyKaryakuFilter()">${yearOpts}</select>
                            <input type="date" id="karFilterDari" class="form-input" style="width:138px;padding:6px 8px;font-size:0.8rem;" value="${this.escapeHtml(f.tanggal_awal || '')}" title="Dari Tanggal" onchange="Curriculum._applyKaryakuFilter()">
                            <input type="date" id="karFilterSampai" class="form-input" style="width:138px;padding:6px 8px;font-size:0.8rem;" value="${this.escapeHtml(f.tanggal_akhir || '')}" title="Sampai Tanggal" onchange="Curriculum._applyKaryakuFilter()">
                            <input type="text" id="karFilterQ" class="form-input" style="width:170px;padding:7px 10px;font-size:0.82rem;" placeholder="Cari judul / nama..." value="${this.escapeHtml(f.q)}" onkeydown="if(event.key==='Enter'){Curriculum._applyKaryakuFilter();}">
                            <button type="button" class="btn btn-sm btn-primary" onclick="Curriculum._applyKaryakuFilter()">🔍 Cari</button>
                        </div>
                    </div>
                    <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                        <table class="data-table" style="min-width:980px;">
                            <thead>
                                <tr>
                                    <th style="text-align:center;">No</th>
                                    <th>Tanggal</th>
                                    <th>Judul &amp; Deskripsi Karya</th>
                                    <th>Pembuat</th>
                                    <th>Jenis &amp; Tipe</th>
                                    <th>Pembina / Approver</th>
                                    <th style="text-align:center;">Lampiran</th>
                                    <th style="text-align:center;">Status</th>
                                    <th style="text-align:right;">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>${rowsHtml}</tbody>
                        </table>
                    </div>
                </div>
            `);
        },

        _applyKaryakuFilter() {
            this._karyakuState.filters = {
                owner_type: $('#karFilterOwner').val() || 'all',
                status: $('#karFilterStatus').val() || 'all',
                jenis_id: $('#karFilterJenis').val() || '',
                kelas: $('#karFilterKelas').val() || '',
                tahun: $('#karFilterTahun').val() || '',
                tanggal_awal: $('#karFilterDari').val() || '',
                tanggal_akhir: $('#karFilterSampai').val() || '',
                q: ($('#karFilterQ').val() || '').trim()
            };
            this._reloadKaryakuListOnly();
        },

        openKaryakuApprovalModal(id, defaultStatus) {
            const it = (this._karyakuState.items || []).find(x => Number(x.id) === Number(id));
            if (!it) return;
            const isApprove = defaultStatus === 'approved';
            EModal.show({
                title: isApprove ? 'Setujui (Approve) Karya' : 'Tolak Karya',
                size: 'sm',
                content: `
                    <div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;">
                        <div style="font-weight:800;color:#0f172a;">${this.escapeHtml(it.judul)}</div>
                        <div style="font-size:0.8rem;color:#64748b;margin-top:2px;">Oleh: <strong>${this.escapeHtml(it.owner_nama)}</strong> (${this.escapeHtml(it.owner_label)})</div>
                        ${it.tipe_karya === 'tim' && it.members.length ? `<div style="font-size:0.76rem;color:#4338ca;margin-top:4px;">👥 Tim (${it.members.length + 1} orang) — setelah disetujui akan muncul di semua anggota tim.</div>` : ''}
                    </div>
                    <div class="form-group">
                        <label class="form-label">${isApprove ? 'Catatan Apresiasi / Approval (Opsional)' : 'Alasan Penolakan / Revisi *'}</label>
                        <textarea id="karApproveNote" class="form-input" rows="3" placeholder="${isApprove ? 'Karya sangat baik...' : 'Mohon lengkapi deskripsi atau lampiran...'}">${this.escapeHtml(it.catatan_approval || '')}</textarea>
                    </div>
                `,
                buttons: [
                    { text: 'Batal', class: 'btn-ghost', close: true },
                    {
                        text: isApprove ? '✓ Setujui Karya' : '✕ Tolak Karya',
                        class: isApprove ? 'btn-primary' : 'btn-danger',
                        onClick: ($modal) => {
                            const catatan = ($('#karApproveNote').val() || '').trim();
                            if (!isApprove && !catatan) {
                                EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Mohon isi alasan penolakan.' });
                                return;
                            }
                            this.api('karyaku.php?action=approve', {
                                method: 'POST',
                                data: { id: it.id, status: defaultStatus, catatan_approval: catatan }
                            }).done(res => {
                                if (res.success) {
                                    EModal.close($modal);
                                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                    this._reloadKaryakuListOnly();
                                } else {
                                    EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal memproses approval.' });
                                }
                            }).fail(xhr => {
                                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error server.' });
                            });
                        }
                    }
                ]
            });
        },

        deleteKaryaku(id) {
            EModal.confirm({
                title: 'Hapus Data Karya',
                message: 'Yakin ingin menghapus karya ini secara permanen?',
                type: 'danger',
                confirmText: 'Ya, Hapus',
                onConfirm: () => {
                    this.api('karyaku.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                        if (res.success) {
                            EModal.toast({ type: 'success', title: 'Terhapus', message: res.message });
                            this._reloadKaryakuListOnly();
                        } else {
                            EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                        }
                    });
                }
            });
        },

        _renderKaryakuJenisView(canEdit) {
            const list = this._karyakuState.meta.jenis || [];
            const rows = list.length ? list.map((j, i) => `
                <tr>
                    <td style="text-align:center;width:48px;">${i + 1}</td>
                    <td style="font-weight:700;color:#0f172a;">${this.escapeHtml(j.nama)}</td>
                    <td style="color:#64748b;">${this.escapeHtml(j.deskripsi || '-')}</td>
                    <td style="text-align:right;white-space:nowrap;">
                        ${canEdit ? `
                            <button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.openKaryakuJenisModal(${j.id})">✏️ Edit</button>
                            <button type="button" class="btn btn-xs btn-ghost" style="color:#ef4444;" onclick="Curriculum.deleteKaryakuJenis(${j.id})">🗑️ Hapus</button>
                        ` : ''}
                    </td>
                </tr>
            `).join('') : '<tr><td colspan="4" style="text-align:center;padding:30px;color:#64748b;">Belum ada jenis karya.</td></tr>';

            $('#karyakuBody').html(`
                <div class="acad-card">
                    <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div>
                            <h3 style="margin:0;font-size:1rem;font-weight:800;">Master Jenis Karya</h3>
                            <div style="font-size:0.78rem;color:#64748b;">Pilihan jenis karya ini otomatis tampil pada WebApp Murid dan WebApp Guru.</div>
                        </div>
                        ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" onclick="Curriculum.openKaryakuJenisModal()">+ Tambah Jenis Karya</button>` : ''}
                    </div>
                    <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                        <table class="data-table">
                            <thead><tr><th style="text-align:center;">No</th><th>Nama Jenis Karya</th><th>Keterangan</th><th style="text-align:right;">Aksi</th></tr></thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>
            `);
        },

        openKaryakuJenisModal(id = null) {
            const existing = id ? (this._karyakuState.meta.jenis || []).find(x => Number(x.id) === Number(id)) : null;
            EModal.show({
                title: existing ? 'Edit Jenis Karya' : 'Tambah Jenis Karya',
                size: 'sm',
                content: `
                    <div class="form-group">
                        <label class="form-label">Nama Jenis Karya *</label>
                        <input type="text" id="karJenisNama" class="form-input" value="${this.escapeHtml(existing?.nama || '')}" placeholder="Contoh: Karya Tulis Ilmiah, Poster, Aplikasi">
                    </div>
                    <div class="form-group" style="margin-top:10px;">
                        <label class="form-label">Deskripsi Singkat (Opsional)</label>
                        <input type="text" id="karJenisDesk" class="form-input" value="${this.escapeHtml(existing?.deskripsi || '')}" placeholder="Keterangan singkat jenis karya">
                    </div>
                `,
                buttons: [
                    { text: 'Batal', class: 'btn-ghost', close: true },
                    {
                        text: 'Simpan',
                        class: 'btn-primary',
                        onClick: ($modal) => {
                            const nama = ($('#karJenisNama').val() || '').trim();
                            const deskripsi = ($('#karJenisDesk').val() || '').trim();
                            if (!nama) {
                                EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Nama jenis karya wajib diisi.' });
                                return;
                            }
                            this.api(`karyaku.php?action=${existing ? 'jenis_update' : 'jenis_add'}`, {
                                method: 'POST',
                                data: { id: existing ? existing.id : undefined, nama, deskripsi }
                            }).done(res => {
                                if (res.success) {
                                    EModal.close($modal);
                                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                    this._loadKaryakuAll();
                                } else {
                                    EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                                }
                            }).fail(xhr => {
                                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error server.' });
                            });
                        }
                    }
                ]
            });
        },

        deleteKaryakuJenis(id) {
            EModal.confirm({
                title: 'Hapus Jenis Karya',
                message: 'Yakin menghapus jenis karya ini dari daftar master?',
                type: 'danger',
                onConfirm: () => {
                    this.api('karyaku.php?action=jenis_delete', { method: 'POST', data: { id } }).done(res => {
                        if (res.success) {
                            EModal.toast({ type: 'success', title: 'Terhapus', message: res.message });
                            this._loadKaryakuAll();
                        }
                    });
                }
            });
        },

        printKaryakuRekap() {
            const items = this._karyakuState.items || [];
            const s = this._karyakuState.summary || {};
            const schoolName = (window.CURRICULUM_CONFIG && window.CURRICULUM_CONFIG.school && window.CURRICULUM_CONFIG.school.nama) || 'E-Portal Sekolah';
            const rows = items.length ? items.map((it, i) => {
                const timStr = it.tipe_karya === 'tim' && it.members.length
                    ? (() => {
                        const ownerTxt = `${this.escapeHtml(it.owner_nama)}${it.owner_sub ? ` (${this.escapeHtml(it.owner_sub)})` : ''}`;
                        const others = it.members
                            .filter(m => !(String(m.member_type || '') === String(it.owner_type || '') && Number(m.member_id || 0) === Number(it.owner_id || 0)))
                            .map(m => `${this.escapeHtml(m.nama)}${m.kelas ? ` (${this.escapeHtml(m.kelas)})` : ''}`);
                        return '<br><small>Tim: ' + [ownerTxt, ...others].join(', ') + '</small>';
                    })()
                    : '';
                const stTxt = it.status === 'approved' ? 'Disetujui' : (it.status === 'rejected' ? 'Ditolak' : 'Menunggu');
                const tglRaw = it.tanggal_karya || (it.created_at || '').substring(0, 10);
                const tglTxt = (() => {
                    if (!tglRaw) return '-';
                    const p = String(tglRaw).split('-');
                    if (p.length !== 3) return tglRaw;
                    const m = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                    return `${parseInt(p[2], 10)} ${m[parseInt(p[1], 10)] || p[1]} ${p[0]}`;
                })();
                return `
                    <tr>
                        <td>${i + 1}</td>
                        <td style="white-space:nowrap;">${this.escapeHtml(tglTxt)}</td>
                        <td style="text-align:left;"><strong>${this.escapeHtml(it.judul)}</strong>${it.deskripsi ? `<br><small>${this.escapeHtml(it.deskripsi)}</small>` : ''}${timStr}</td>
                        <td style="text-align:left;">${this.escapeHtml(it.owner_nama)}<br><small>${this.escapeHtml(it.owner_label)} • ${this.escapeHtml(it.owner_sub || '-')}</small></td>
                        <td>${this.escapeHtml(it.jenis_nama)}</td>
                        <td>${it.tipe_karya === 'tim' ? 'Tim' : 'Personal'}</td>
                        <td>${this.escapeHtml(it.owner_type === 'student' ? (it.pembina_nama || '-') : 'Admin')}</td>
                        <td><strong>${stTxt}</strong></td>
                    </tr>
                `;
            }).join('') : '<tr><td colspan="8" style="padding:18px;color:#64748b;">Belum ada data karya.</td></tr>';

            const w = window.open('', '_blank', 'width=1100,height=760');
            w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Rekapitulasi Karyaku — ${this.escapeHtml(schoolName)}</title><style>
                @page { size: A4 landscape; margin: 12mm; }
                body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 14px; }
                .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display:flex; justify-content:space-between; align-items:flex-end; }
                .kop h2 { margin: 0; font-size: 16px; text-transform: uppercase; }
                .kpi { display:flex; gap:10px; margin-bottom:12px; }
                .kpi-box { flex:1; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; background:#f8fafc; }
                table { width:100%; border-collapse:collapse; font-size:10px; }
                th, td { border:1px solid #cbd5e1; padding:6px; text-align:center; vertical-align:top; }
                th { background:#f1f5f9 !important; font-weight:700; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            </style></head><body>
                <div class="kop">
                    <div><h2>${this.escapeHtml(schoolName)}</h2><div style="font-weight:700;color:#2563eb;margin-top:2px;">REKAPITULASI PORTOFOLIO KARYAKU (MURID &amp; GURU)</div></div>
                    <div style="font-size:10px;color:#475569;">Dicetak: ${new Date().toLocaleString('id-ID')}</div>
                </div>
                <div class="kpi">
                    <div class="kpi-box"><small>Total Karya</small><div style="font-size:14px;font-weight:800;">${s.total || 0}</div></div>
                    <div class="kpi-box"><small>Disetujui</small><div style="font-size:14px;font-weight:800;color:#15803d;">${s.approved || 0}</div></div>
                    <div class="kpi-box"><small>Menunggu</small><div style="font-size:14px;font-weight:800;color:#b45309;">${s.pending || 0}</div></div>
                    <div class="kpi-box"><small>Murid / Guru</small><div style="font-size:14px;font-weight:800;">${s.murid || 0} / ${s.guru || 0}</div></div>
                </div>
                <table>
                    <thead><tr><th>No</th><th>Tanggal</th><th style="text-align:left;">Judul &amp; Deskripsi Karya</th><th style="text-align:left;">Pembuat</th><th>Jenis Karya</th><th>Tipe</th><th>Pembina</th><th>Status</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                <div style="margin-top:26px;display:flex;justify-content:flex-end;page-break-inside:avoid;">
                    <div style="text-align:center;min-width:210px;font-size:11px;">Mengetahui,<br>Kepala Sekolah<br><br><br><br><strong><u>${this.escapeHtml((this.state.school && this.state.school.kepala_sekolah) || '_______________________')}</u></strong></div>
                </div>
                <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>`);
            w.document.close();
        },

        // =========================================================================
        // 2. AGENDA SEKOLAH — E-ACADEMIC
        // =========================================================================
        _agendaState: {
            tab: 'list', // list | rekap | jenis
            meta: { jenis: [], teachers: [], can_edit: true, is_admin: true },
            data: null,
            filters: { tahun: new Date().getFullYear(), bulan: 0, jenis_id: '', status: '', q: '' }
        },

        renderAgendaSekolah($content) {
            $content.html(`
                <div class="acad-card" style="margin-bottom:16px;">
                    <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                            <button type="button" id="agTabListBtn" class="btn btn-sm btn-primary" onclick="Curriculum.switchAgendaTab('list')">📅 Agenda Sekolah</button>
                            <button type="button" id="agTabRekapBtn" class="btn btn-sm btn-ghost" onclick="Curriculum.switchAgendaTab('rekap')">📊 Rekapitulasi</button>
                            <button type="button" id="agTabJenisBtn" class="btn btn-sm btn-ghost" onclick="Curriculum.switchAgendaTab('jenis')">🏷️ Jenis Kegiatan</button>
                        </div>
                        <div style="display:flex;gap:8px;flex-wrap:wrap;" id="agendaTopActions">
                            <button type="button" class="btn btn-sm" style="background:#ef4444;color:#fff;" onclick="Curriculum.printAgendaLaporan()">🖨️ Cetak Laporan</button>
                            <button type="button" id="btnAddAgendaTop" class="btn btn-sm btn-primary" onclick="Curriculum.openAgendaFormModal()">+ Tambah Agenda</button>
                        </div>
                    </div>
                </div>
                <div id="agendaBody"><div style="text-align:center;padding:42px;color:#64748b;">Memuat Agenda Sekolah...</div></div>
            `);

            this._agendaState.tab = 'list';
            this._loadAgendaAll();
        },

        switchAgendaTab(tab) {
            this._agendaState.tab = tab;
            $('#agTabListBtn').toggleClass('btn-primary', tab === 'list').toggleClass('btn-ghost', tab !== 'list');
            $('#agTabRekapBtn').toggleClass('btn-primary', tab === 'rekap').toggleClass('btn-ghost', tab !== 'rekap');
            $('#agTabJenisBtn').toggleClass('btn-primary', tab === 'jenis').toggleClass('btn-ghost', tab !== 'jenis');
            this._renderAgendaCurrentTab();
        },

        _loadAgendaAll() {
            const f = this._agendaState.filters;
            const qs = new URLSearchParams({
                action: 'list',
                tahun: f.tahun || new Date().getFullYear(),
                bulan: f.bulan || 0,
                jenis_id: f.jenis_id || '',
                status: f.status || '',
                q: f.q || ''
            }).toString();

            $.when(
                this.api('agenda.php?action=meta'),
                this.api('agenda.php?' + qs)
            ).done((metaRes, listRes) => {
                if (metaRes[0] && metaRes[0].success) {
                    this._agendaState.meta = metaRes[0].data || this._agendaState.meta;
                }
                if (listRes[0] && listRes[0].success) {
                    this._agendaState.data = listRes[0].data || null;
                    if (Array.isArray(listRes[0].data?.jenis)) this._agendaState.meta.jenis = listRes[0].data.jenis;
                }
                this._renderAgendaCurrentTab();
            }).fail(() => {
                $('#agendaBody').html('<div class="acad-card"><div class="acad-card-body" style="color:#ef4444;text-align:center;padding:30px;">Gagal memuat Agenda Sekolah.</div></div>');
            });
        },

        _reloadAgendaListOnly() {
            const f = this._agendaState.filters;
            const qs = new URLSearchParams({
                action: 'list',
                tahun: f.tahun || new Date().getFullYear(),
                bulan: f.bulan || 0,
                jenis_id: f.jenis_id || '',
                status: f.status || '',
                q: f.q || ''
            }).toString();
            this.api('agenda.php?' + qs).done(res => {
                if (res && res.success && res.data) {
                    this._agendaState.data = res.data;
                    if (Array.isArray(res.data.jenis)) this._agendaState.meta.jenis = res.data.jenis;
                    this._renderAgendaCurrentTab();
                }
            });
        },

        _renderAgendaCurrentTab() {
            const st = this._agendaState;
            const canEdit = !!(st.meta.can_edit && (!window.ModuleRBAC || ModuleRBAC.canEdit('agenda_sekolah')));
            $('#btnAddAgendaTop').toggle(canEdit);
            $('#agTabJenisBtn').toggle(canEdit);

            if (st.tab === 'rekap') {
                this._renderAgendaRekapView();
            } else if (st.tab === 'jenis') {
                this._renderAgendaJenisView(canEdit);
            } else {
                this._renderAgendaListView(canEdit);
            }
        },

        _agendaStatusBadge(st) {
            if (st === 'dilaksanakan') return '<span class="badge badge-success">✓ Dilaksanakan</span>';
            if (st === 'tidak_dilaksanakan') return '<span class="badge badge-danger">✕ Tidak Dilaksanakan</span>';
            return '<span class="badge badge-info">📅 Direncanakan</span>';
        },

        _renderAgendaListView(canEdit) {
            const d = this._agendaState.data || { items: [], summary: {}, years: [new Date().getFullYear()] };
            const f = this._agendaState.filters;
            const s = d.summary || {};
            const items = d.items || [];
            const jenisList = this._agendaState.meta.jenis || [];
            const curUid = Number(this.state.user?.id || 0);

            const yearOpts = (d.years || [new Date().getFullYear()]).map(y => `<option value="${y}" ${Number(f.tahun) === Number(y) ? 'selected' : ''}>Tahun ${y}</option>`).join('');
            const jenisOpts = ['<option value="">Semua Jenis Kegiatan</option>'].concat(
                jenisList.map(j => `<option value="${j.id}" ${String(f.jenis_id) === String(j.id) ? 'selected' : ''}>${this.escapeHtml(j.nama)}</option>`)
            ).join('');

            // Month pills: Semua Bulan (0) + Jan..Des (1..12)
            let monthPills = `<button type="button" class="btn btn-xs ${Number(f.bulan) === 0 ? 'btn-primary' : 'btn-ghost'}" onclick="Curriculum._selectAgendaMonth(0)">Semua Bulan</button>`;
            for (let m = 1; m <= 12; m++) {
                monthPills += `<button type="button" class="btn btn-xs ${Number(f.bulan) === m ? 'btn-primary' : 'btn-ghost'}" onclick="Curriculum._selectAgendaMonth(${m})">${BULAN_SHORT[m]}</button>`;
            }

            // Group items by month
            const grouped = {};
            items.forEach(it => {
                const m = Number(it.bulan || 1);
                if (!grouped[m]) grouped[m] = [];
                grouped[m].push(it);
            });
            const monthsToShow = Object.keys(grouped).map(Number).sort((a, b) => a - b);

            let contentHtml = '';
            if (!monthsToShow.length) {
                contentHtml = `<div class="acad-card"><div class="acad-card-body" style="text-align:center;padding:42px;color:#64748b;">Belum ada agenda sekolah pada periode yang dipilih.${canEdit ? ' Klik <strong>+ Tambah Agenda</strong> untuk menambahkan.' : ''}</div></div>`;
            } else {
                contentHtml = monthsToShow.map(mNum => {
                    const mItems = grouped[mNum];
                    const rows = mItems.map((it, idx) => {
                        const docs = Array.isArray(it.dokumentasi_list) && it.dokumentasi_list.length
                            ? it.dokumentasi_list
                            : (it.dokumentasi_path ? [{ path: it.dokumentasi_path, name: it.dokumentasi_name || 'Lampiran', type: it.dokumentasi_type || 'image' }] : []);
                        const docBtn = docs.length
                            ? `<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">` + docs.map((dc, di) => {
                                const u = this._karyakuFileUrl(dc.path);
                                return dc.type === 'pdf'
                                    ? `<a href="${this.escapeHtml(u)}" target="_blank" class="btn btn-xs btn-ghost" style="text-decoration:none;color:#dc2626;font-weight:700;">📄 PDF${docs.length>1?' '+(di+1):''}</a>`
                                    : `<button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.previewImageModal('${this.escapeHtml(u)}')">🖼️${docs.length>1?' '+(di+1):' Foto'}</button>`;
                            }).join('') + `</div>`
                            : '<span style="color:#94a3b8;font-size:0.74rem;">—</span>';

                        const tglLabel = it.tanggal_selesai && it.tanggal_selesai !== it.tanggal
                            ? `${it.tanggal} s.d. ${it.tanggal_selesai}`
                            : it.tanggal;

                        const canUpdatePel = canEdit || Number(it.pj_user_id) === curUid;

                        return `
                            <tr>
                                <td style="text-align:center;width:40px;">${idx + 1}</td>
                                <td style="white-space:nowrap;">
                                    <div style="font-weight:700;color:#0f172a;">${this.escapeHtml(tglLabel)}</div>
                                    ${it.waktu ? `<div style="font-size:0.73rem;color:#64748b;">🕒 ${this.escapeHtml(it.waktu)}</div>` : ''}
                                </td>
                                <td>
                                    <div style="font-weight:800;color:#0f172a;">${this.escapeHtml(it.judul)}</div>
                                    ${it.deskripsi ? `<div style="font-size:0.78rem;color:#475569;margin-top:2px;white-space:pre-wrap;">${this.escapeHtml(it.deskripsi)}</div>` : ''}
                                    ${it.catatan_pelaksanaan ? `<div style="margin-top:5px;padding:6px 9px;border-radius:8px;font-size:0.75rem;background:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#fef2f2' : '#f0fdf4'};color:${it.status_pelaksanaan === 'tidak_dilaksanakan' ? '#991b1b' : '#166534'};"><strong>${it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Alasan tidak dilaksanakan:' : 'Catatan kegiatan:'}</strong> ${this.escapeHtml(it.catatan_pelaksanaan)}</div>` : ''}
                                </td>
                                <td>
                                    <span style="display:inline-block;padding:3px 9px;border-radius:99px;font-size:0.72rem;font-weight:700;background:${this.escapeHtml(it.jenis_warna)}1a;color:${this.escapeHtml(it.jenis_warna)};border:1px solid ${this.escapeHtml(it.jenis_warna)}40;">${this.escapeHtml(it.jenis_nama)}</span>
                                </td>
                                <td>
                                    <div style="font-weight:700;font-size:0.82rem;color:#1e293b;">${this.escapeHtml(it.pj_nama || '-')}</div>
                                </td>
                                <td style="text-align:center;">${this._agendaStatusBadge(it.status_pelaksanaan)}</td>
                                <td style="text-align:center;">${docBtn}</td>
                                <td style="text-align:right;white-space:nowrap;">
                                    <button type="button" class="btn btn-xs btn-ghost" title="Cetak Kegiatan + Semua Foto" onclick="Curriculum.printAgendaSingle(${it.id})">🖨️</button>
                                    ${canUpdatePel ? `<button type="button" class="btn btn-xs btn-primary" onclick="Curriculum.openAgendaPelaksanaanModal(${it.id})">⚡ Pelaksanaan</button>` : ''}
                                    ${canEdit ? `<button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.openAgendaFormModal(${it.id})">✏️</button>` : ''}
                                    ${canEdit ? `<button type="button" class="btn btn-xs btn-ghost" style="color:#ef4444;" onclick="Curriculum.deleteAgenda(${it.id})">🗑️</button>` : ''}
                                </td>
                            </tr>
                        `;
                    }).join('');

                    return `
                        <div class="acad-card" style="margin-bottom:14px;">
                            <div class="acad-card-header" style="padding:12px 16px;background:#f8fafc;display:flex;justify-content:space-between;align-items:center;">
                                <div style="font-weight:800;font-size:0.95rem;color:#0f172a;">📆 ${BULAN_NAMA[mNum]} ${f.tahun}</div>
                                <span style="font-size:0.76rem;font-weight:700;color:#475569;">${mItems.length} kegiatan</span>
                            </div>
                            <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                                <table class="data-table" style="min-width:980px;">
                                    <thead>
                                        <tr>
                                            <th style="text-align:center;">No</th>
                                            <th>Tanggal</th>
                                            <th>Agenda &amp; Deskripsi Kegiatan</th>
                                            <th>Jenis Kegiatan</th>
                                            <th>Penanggung Jawab</th>
                                            <th style="text-align:center;">Status</th>
                                            <th style="text-align:center;">Dokumentasi</th>
                                            <th style="text-align:right;">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody>${rows}</tbody>
                                </table>
                            </div>
                        </div>
                    `;
                }).join('');
            }

            $('#agendaBody').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:12px;margin-bottom:14px;">
                    <div class="acad-card" style="padding:14px 16px;">
                        <div style="font-size:0.72rem;color:#64748b;font-weight:700;text-transform:uppercase;">Total Agenda</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#0f172a;">${s.total || 0}</div>
                    </div>
                    <div class="acad-card" style="padding:14px 16px;border-left:4px solid #3b82f6;">
                        <div style="font-size:0.72rem;color:#1d4ed8;font-weight:700;text-transform:uppercase;">Direncanakan</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#2563eb;">${s.direncanakan || 0}</div>
                    </div>
                    <div class="acad-card" style="padding:14px 16px;border-left:4px solid #16a34a;">
                        <div style="font-size:0.72rem;color:#15803d;font-weight:700;text-transform:uppercase;">Dilaksanakan</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#16a34a;">${s.dilaksanakan || 0} <span style="font-size:0.85rem;">(${s.persentase_terlaksana || 0}%)</span></div>
                    </div>
                    <div class="acad-card" style="padding:14px 16px;border-left:4px solid #ef4444;">
                        <div style="font-size:0.72rem;color:#b91c1c;font-weight:700;text-transform:uppercase;">Tidak Dilaksanakan</div>
                        <div style="font-size:1.5rem;font-weight:900;color:#dc2626;">${s.tidak_dilaksanakan || 0}</div>
                    </div>
                </div>

                <div class="acad-card" style="margin-bottom:14px;padding:14px 16px;">
                    <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">${monthPills}</div>
                    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                        <div style="display:inline-flex;align-items:center;gap:4px;">
                            <select id="agFilterTahun" class="form-select" style="width:auto;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyAgendaFilter()">${yearOpts}</select>
                            ${canEdit ? `<button type="button" class="btn btn-sm btn-ghost" onclick="Curriculum.openAgendaAddYearModal()" title="Tambah Tahun Agenda Baru" style="padding:6px 10px;font-size:0.78rem;white-space:nowrap;">+ Tahun</button>` : ''}
                        </div>
                        <select id="agFilterJenis" class="form-select" style="width:auto;min-width:155px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyAgendaFilter()">${jenisOpts}</select>
                        <select id="agFilterStatus" class="form-select" style="width:auto;min-width:145px;padding:7px 10px;font-size:0.82rem;" onchange="Curriculum._applyAgendaFilter()">
                            <option value="" ${!f.status ? 'selected' : ''}>Semua Status</option>
                            <option value="direncanakan" ${f.status === 'direncanakan' ? 'selected' : ''}>Direncanakan</option>
                            <option value="dilaksanakan" ${f.status === 'dilaksanakan' ? 'selected' : ''}>Dilaksanakan</option>
                            <option value="tidak_dilaksanakan" ${f.status === 'tidak_dilaksanakan' ? 'selected' : ''}>Tidak Dilaksanakan</option>
                        </select>
                        <input type="text" id="agFilterQ" class="form-input" style="width:200px;padding:7px 10px;font-size:0.82rem;" placeholder="Cari agenda / PJ..." value="${this.escapeHtml(f.q)}" onkeydown="if(event.key==='Enter'){Curriculum._applyAgendaFilter();}">
                        <button type="button" class="btn btn-sm btn-primary" onclick="Curriculum._applyAgendaFilter()">🔍 Filter</button>
                    </div>
                </div>

                ${contentHtml}
            `);
        },

        _selectAgendaMonth(m) {
            this._agendaState.filters.bulan = Number(m);
            this._reloadAgendaListOnly();
        },

        _applyAgendaFilter() {
            this._agendaState.filters.tahun = Number($('#agFilterTahun').val() || new Date().getFullYear());
            this._agendaState.filters.jenis_id = $('#agFilterJenis').val() || '';
            this._agendaState.filters.status = $('#agFilterStatus').val() || '';
            this._agendaState.filters.q = ($('#agFilterQ').val() || '').trim();
            this._reloadAgendaListOnly();
        },

        openAgendaAddYearModal() {
            const years = (this._agendaState.data && Array.isArray(this._agendaState.data.years)) ? this._agendaState.data.years : [new Date().getFullYear()];
            const suggested = Math.max(...years.map(Number)) + 1;
            EModal.show({
                title: '📅 Tambah Tahun Agenda Sekolah',
                size: 'sm',
                body: `
                    <div class="form-group">
                        <label class="form-label">Masukkan Tahun (2000 – 2100) *</label>
                        <input type="number" id="agNewYearInput" class="form-input" min="2000" max="2100" value="${suggested}" placeholder="Contoh: ${suggested}" style="font-size:1rem;font-weight:700;">
                        <div style="font-size:0.76rem;color:#64748b;margin-top:6px;">Tahun yang ditambahkan akan otomatis muncul di daftar pilihan tahun E-Academic, WebApp Guru, dan WebApp Murid.</div>
                    </div>
                `,
                confirmText: 'Simpan Tahun',
                onConfirm: () => {
                    const tahun = parseInt($('#agNewYearInput').val() || '0', 10);
                    if (!tahun || tahun < 2000 || tahun > 2100) {
                        EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Masukkan tahun yang valid (2000 - 2100).' });
                        return false;
                    }
                    this.api('agenda.php?action=tahun_add', {
                        method: 'POST',
                        data: { tahun }
                    }).done(res => {
                        if (res && res.success) {
                            EModal.closeAll();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || `Tahun ${tahun} ditambahkan.` });
                            this._agendaState.filters.tahun = tahun;
                            this._reloadAgendaListOnly();
                        } else {
                            EModal.toast({ type: 'error', title: 'Gagal', message: res?.message || 'Gagal menambah tahun.' });
                        }
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menambah tahun.' });
                    });
                    return false;
                }
            });
        },

        openAgendaFormModal(id = null) {
            const items = this._agendaState.data?.items || [];
            const existing = id ? items.find(x => Number(x.id) === Number(id)) : null;
            const jenisList = this._agendaState.meta.jenis || [];
            const teachers = this._agendaState.meta.teachers || [];

            const jenisOpts = ['<option value="">-- Pilih Jenis Kegiatan --</option>'].concat(
                jenisList.map(j => `<option value="${j.id}" ${existing && Number(existing.jenis_id) === Number(j.id) ? 'selected' : ''}>${this.escapeHtml(j.nama)}</option>`)
            ).join('');
            const pjOpts = ['<option value="">-- Pilih Guru Penanggung Jawab --</option>'].concat(
                teachers.map(t => `<option value="${t.id}" ${existing && Number(existing.pj_user_id) === Number(t.id) ? 'selected' : ''}>${this.escapeHtml(t.nama_lengkap)}${t.jabatan ? ' — ' + this.escapeHtml(t.jabatan) : ''}</option>`)
            ).join('');

            EModal.show({
                title: existing ? 'Edit Agenda Sekolah' : 'Tambah Agenda Sekolah',
                size: 'md',
                content: `
                    <div class="form-group">
                        <label class="form-label">Nama Agenda / Kegiatan *</label>
                        <input type="text" id="agJudul" class="form-input" value="${this.escapeHtml(existing?.judul || '')}" placeholder="Contoh: Rapat Kerja Awal Semester, Peringatan Maulid Nabi">
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:10px;">
                        <div class="form-group">
                            <label class="form-label">Tanggal Mulai *</label>
                            <input type="date" id="agTanggal" class="form-input" value="${this.escapeHtml(existing?.tanggal || this.getLocalDateStr())}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Tanggal Selesai (Opsional)</label>
                            <input type="date" id="agTanggalSelesai" class="form-input" value="${this.escapeHtml(existing?.tanggal_selesai || '')}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Waktu (Opsional)</label>
                            <input type="text" id="agWaktu" class="form-input" value="${this.escapeHtml(existing?.waktu || '')}" placeholder="07.30 - 12.00">
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;">
                        <div class="form-group">
                            <label class="form-label">Jenis Kegiatan *</label>
                            <select id="agJenisId" class="form-select">${jenisOpts}</select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Penanggung Jawab (Guru) *</label>
                            <select id="agPjUserId" class="form-select">${pjOpts}</select>
                        </div>
                    </div>
                    <div class="form-group" style="margin-top:10px;">
                        <label class="form-label">Deskripsi Kegiatan</label>
                        <textarea id="agDeskripsi" class="form-input" rows="3" placeholder="Uraian singkat, lokasi, peserta, dan tujuan kegiatan...">${this.escapeHtml(existing?.deskripsi || '')}</textarea>
                    </div>
                `,
                buttons: [
                    { text: 'Batal', class: 'btn-ghost', close: true },
                    {
                        text: existing ? 'Simpan Perubahan' : 'Simpan Agenda',
                        class: 'btn-primary',
                        onClick: ($modal) => {
                            const payload = {
                                id: existing ? existing.id : undefined,
                                judul: ($('#agJudul').val() || '').trim(),
                                tanggal: $('#agTanggal').val() || '',
                                tanggal_selesai: $('#agTanggalSelesai').val() || '',
                                waktu: ($('#agWaktu').val() || '').trim(),
                                jenis_id: Number($('#agJenisId').val() || 0),
                                pj_user_id: Number($('#agPjUserId').val() || 0),
                                deskripsi: ($('#agDeskripsi').val() || '').trim()
                            };
                            if (!payload.judul || !payload.tanggal || !payload.jenis_id) {
                                EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Agenda, Tanggal, dan Jenis Kegiatan wajib diisi.' });
                                return;
                            }
                            this.api(`agenda.php?action=${existing ? 'update' : 'create'}`, {
                                method: 'POST',
                                data: payload
                            }).done(res => {
                                if (res.success) {
                                    EModal.close($modal);
                                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                    this._reloadAgendaListOnly();
                                } else {
                                    EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                                }
                            }).fail(xhr => {
                                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error server.' });
                            });
                        }
                    }
                ]
            });
        },

        openAgendaPelaksanaanModal(id) {
            const items = this._agendaState.data?.items || [];
            const it = items.find(x => Number(x.id) === Number(id));
            if (!it) return;
            const curSt = it.status_pelaksanaan === 'direncanakan' ? 'dilaksanakan' : it.status_pelaksanaan;

            EModal.show({
                title: 'Update Pelaksanaan Agenda',
                size: 'md',
                content: `
                    <div style="margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;">
                        <div style="font-weight:800;color:#0f172a;">${this.escapeHtml(it.judul)}</div>
                        <div style="font-size:0.78rem;color:#64748b;margin-top:2px;">📅 ${this.escapeHtml(it.tanggal)} • PJ: <strong>${this.escapeHtml(it.pj_nama || '-')}</strong></div>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Status Pelaksanaan *</label>
                        <select id="agPelStatus" class="form-select" onchange="Curriculum._toggleAgendaPelFields()">
                            <option value="dilaksanakan" ${curSt === 'dilaksanakan' ? 'selected' : ''}>✅ Dilaksanakan</option>
                            <option value="tidak_dilaksanakan" ${curSt === 'tidak_dilaksanakan' ? 'selected' : ''}>❌ Tidak Dilaksanakan</option>
                            <option value="direncanakan" ${curSt === 'direncanakan' ? 'selected' : ''}>📅 Direncanakan (Belum Terlaksana)</option>
                        </select>
                    </div>
                    <div id="agPelDocWrap" class="form-group" style="margin-top:12px;${curSt === 'dilaksanakan' ? '' : 'display:none;'}">
                        <label class="form-label">Upload Dokumentasi (Bisa lebih dari 1 Foto / PDF, maks 5MB/file)</label>
                        <input type="file" id="agPelFile" class="form-input" accept="image/*,.pdf" multiple>
                        ${(() => {
                            const ds = Array.isArray(it.dokumentasi_list) && it.dokumentasi_list.length ? it.dokumentasi_list : (it.dokumentasi_name ? [{ name: it.dokumentasi_name }] : []);
                            return ds.length ? `<small style="display:block;margin-top:4px;color:#059669;">File saat ini (${ds.length}): <strong>${ds.map(x => this.escapeHtml(x.name || 'file')).join(', ')}</strong></small>` : '';
                        })()}
                    </div>
                    <div class="form-group" style="margin-top:12px;">
                        <label id="agPelNoteLabel" class="form-label">${curSt === 'tidak_dilaksanakan' ? 'Catatan Kenapa Tidak Dilaksanakan *' : 'Catatan Kegiatan'}</label>
                        <textarea id="agPelCatatan" class="form-input" rows="3" placeholder="${curSt === 'tidak_dilaksanakan' ? 'Jelaskan alasan kegiatan tidak dilaksanakan...' : 'Ringkasan hasil pelaksanaan kegiatan...'}">${this.escapeHtml(it.catatan_pelaksanaan || '')}</textarea>
                    </div>
                `,
                buttons: [
                    { text: 'Batal', class: 'btn-ghost', close: true },
                    {
                        text: 'Simpan Update Pelaksanaan',
                        class: 'btn-primary',
                        onClick: ($modal) => {
                            const statusPel = $('#agPelStatus').val();
                            const catatan = ($('#agPelCatatan').val() || '').trim();
                            if (statusPel === 'tidak_dilaksanakan' && !catatan) {
                                EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Catatan alasan kenapa tidak dilaksanakan wajib diisi.' });
                                return;
                            }
                            const fd = new FormData();
                            fd.append('id', String(it.id));
                            fd.append('status_pelaksanaan', statusPel);
                            fd.append('catatan_pelaksanaan', catatan);
                            const fileInput = document.getElementById('agPelFile');
                            if (statusPel === 'dilaksanakan' && fileInput && fileInput.files && fileInput.files.length) {
                                Array.from(fileInput.files).forEach(f => fd.append('dokumentasi_files[]', f));
                            }
                            $.ajax({
                                url: this.moduleUrl + 'api/agenda.php?action=update_pelaksanaan',
                                method: 'POST',
                                data: fd,
                                processData: false,
                                contentType: false,
                                headers: { 'Authorization': 'Bearer ' + this.state.token }
                            }).done(res => {
                                if (res.success) {
                                    EModal.close($modal);
                                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                    this._reloadAgendaListOnly();
                                } else {
                                    EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal update pelaksanaan.' });
                                }
                            }).fail(xhr => {
                                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error server.' });
                            });
                        }
                    }
                ]
            });
        },

        _toggleAgendaPelFields() {
            const st = $('#agPelStatus').val();
            $('#agPelDocWrap').toggle(st === 'dilaksanakan');
            if (st === 'tidak_dilaksanakan') {
                $('#agPelNoteLabel').text('Catatan Kenapa Tidak Dilaksanakan *');
                $('#agPelCatatan').attr('placeholder', 'Jelaskan alasan kegiatan tidak dilaksanakan...');
            } else {
                $('#agPelNoteLabel').text('Catatan Kegiatan');
                $('#agPelCatatan').attr('placeholder', 'Ringkasan hasil pelaksanaan kegiatan...');
            }
        },

        deleteAgenda(id) {
            EModal.confirm({
                title: 'Hapus Agenda Sekolah',
                message: 'Yakin ingin menghapus agenda ini?',
                type: 'danger',
                onConfirm: () => {
                    this.api('agenda.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                        if (res.success) {
                            EModal.toast({ type: 'success', title: 'Terhapus', message: res.message });
                            this._reloadAgendaListOnly();
                        }
                    });
                }
            });
        },

        _renderAgendaRekapView() {
            const d = this._agendaState.data || { monthly_recap: [], jenis_recap: [], summary: {} };
            const mr = d.monthly_recap || [];
            const jr = d.jenis_recap || [];
            const f = this._agendaState.filters;

            const monthRows = mr.map(r => `
                <tr>
                    <td style="font-weight:700;">${this.escapeHtml(r.nama_bulan)}</td>
                    <td style="text-align:center;font-weight:700;">${r.total}</td>
                    <td style="text-align:center;color:#2563eb;font-weight:700;">${r.direncanakan}</td>
                    <td style="text-align:center;color:#16a34a;font-weight:700;">${r.dilaksanakan}</td>
                    <td style="text-align:center;color:#dc2626;font-weight:700;">${r.tidak_dilaksanakan}</td>
                    <td style="text-align:center;"><span class="badge ${r.persentase >= 80 ? 'badge-success' : (r.persentase >= 50 ? 'badge-warning' : 'badge-info')}">${r.persentase}%</span></td>
                </tr>
            `).join('');

            const jenisRows = jr.length ? jr.map(j => `
                <tr>
                    <td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${this.escapeHtml(j.warna)};margin-right:6px;"></span><strong>${this.escapeHtml(j.jenis_nama)}</strong></td>
                    <td style="text-align:center;font-weight:700;">${j.total}</td>
                    <td style="text-align:center;color:#2563eb;">${j.direncanakan}</td>
                    <td style="text-align:center;color:#16a34a;font-weight:700;">${j.dilaksanakan}</td>
                    <td style="text-align:center;color:#dc2626;">${j.tidak_dilaksanakan}</td>
                    <td style="text-align:center;font-weight:700;">${j.persentase}%</td>
                </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Belum ada data kegiatan.</td></tr>';

            $('#agendaBody').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px;">
                    <div class="acad-card">
                        <div class="acad-card-header"><h3 style="margin:0;font-size:0.96rem;font-weight:800;">📊 Rekapitulasi Per Bulan (${f.tahun})</h3></div>
                        <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                            <table class="data-table">
                                <thead><tr><th>Bulan</th><th style="text-align:center;">Total</th><th style="text-align:center;">Rencana</th><th style="text-align:center;">Terlaksana</th><th style="text-align:center;">Tdk Terlaksana</th><th style="text-align:center;">%</th></tr></thead>
                                <tbody>${monthRows}</tbody>
                            </table>
                        </div>
                    </div>
                    <div class="acad-card">
                        <div class="acad-card-header"><h3 style="margin:0;font-size:0.96rem;font-weight:800;">🏷️ Rekapitulasi Per Jenis Kegiatan</h3></div>
                        <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                            <table class="data-table">
                                <thead><tr><th>Jenis Kegiatan</th><th style="text-align:center;">Total</th><th style="text-align:center;">Rencana</th><th style="text-align:center;">Terlaksana</th><th style="text-align:center;">Tdk Terlaksana</th><th style="text-align:center;">%</th></tr></thead>
                                <tbody>${jenisRows}</tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `);
        },

        _renderAgendaJenisView(canEdit) {
            const list = this._agendaState.meta.jenis || [];
            const rows = list.length ? list.map((j, i) => `
                <tr>
                    <td style="text-align:center;width:48px;">${i + 1}</td>
                    <td><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${this.escapeHtml(j.warna || '#2563EB')};margin-right:8px;vertical-align:middle;"></span><strong>${this.escapeHtml(j.nama)}</strong></td>
                    <td style="color:#64748b;">${this.escapeHtml(j.deskripsi || '-')}</td>
                    <td style="text-align:right;white-space:nowrap;">
                        ${canEdit ? `
                            <button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.openAgendaJenisModal(${j.id})">✏️ Edit</button>
                            <button type="button" class="btn btn-xs btn-ghost" style="color:#ef4444;" onclick="Curriculum.deleteAgendaJenis(${j.id})">🗑️ Hapus</button>
                        ` : ''}
                    </td>
                </tr>
            `).join('') : '<tr><td colspan="4" style="text-align:center;padding:28px;color:#64748b;">Belum ada jenis kegiatan.</td></tr>';

            $('#agendaBody').html(`
                <div class="acad-card">
                    <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                        <div>
                            <h3 style="margin:0;font-size:1rem;font-weight:800;">Master Jenis Kegiatan Agenda</h3>
                            <div style="font-size:0.78rem;color:#64748b;">Kategori jenis kegiatan untuk Agenda Sekolah.</div>
                        </div>
                        ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" onclick="Curriculum.openAgendaJenisModal()">+ Tambah Jenis Kegiatan</button>` : ''}
                    </div>
                    <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                        <table class="data-table">
                            <thead><tr><th style="text-align:center;">No</th><th>Nama Jenis Kegiatan</th><th>Keterangan</th><th style="text-align:right;">Aksi</th></tr></thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>
            `);
        },

        openAgendaJenisModal(id = null) {
            const existing = id ? (this._agendaState.meta.jenis || []).find(x => Number(x.id) === Number(id)) : null;
            EModal.show({
                title: existing ? 'Edit Jenis Kegiatan' : 'Tambah Jenis Kegiatan',
                size: 'sm',
                content: `
                    <div class="form-group">
                        <label class="form-label">Nama Jenis Kegiatan *</label>
                        <input type="text" id="agJenisNama" class="form-input" value="${this.escapeHtml(existing?.nama || '')}" placeholder="Contoh: Akademik, Upacara, Rapat">
                    </div>
                    <div class="form-group" style="margin-top:10px;">
                        <label class="form-label">Warna Label</label>
                        <input type="color" id="agJenisWarna" class="form-input" style="height:40px;padding:4px;" value="${this.escapeHtml(existing?.warna || '#2563EB')}">
                    </div>
                    <div class="form-group" style="margin-top:10px;">
                        <label class="form-label">Deskripsi Singkat (Opsional)</label>
                        <input type="text" id="agJenisDesk" class="form-input" value="${this.escapeHtml(existing?.deskripsi || '')}">
                    </div>
                `,
                buttons: [
                    { text: 'Batal', class: 'btn-ghost', close: true },
                    {
                        text: 'Simpan',
                        class: 'btn-primary',
                        onClick: ($modal) => {
                            const nama = ($('#agJenisNama').val() || '').trim();
                            const warna = $('#agJenisWarna').val() || '#2563EB';
                            const deskripsi = ($('#agJenisDesk').val() || '').trim();
                            if (!nama) {
                                EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Nama jenis kegiatan wajib diisi.' });
                                return;
                            }
                            this.api(`agenda.php?action=${existing ? 'jenis_update' : 'jenis_add'}`, {
                                method: 'POST',
                                data: { id: existing ? existing.id : undefined, nama, warna, deskripsi }
                            }).done(res => {
                                if (res.success) {
                                    EModal.close($modal);
                                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                    this._loadAgendaAll();
                                } else {
                                    EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                                }
                            }).fail(xhr => {
                                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error server.' });
                            });
                        }
                    }
                ]
            });
        },

        deleteAgendaJenis(id) {
            EModal.confirm({
                title: 'Hapus Jenis Kegiatan',
                message: 'Yakin menghapus jenis kegiatan ini?',
                type: 'danger',
                onConfirm: () => {
                    this.api('agenda.php?action=jenis_delete', { method: 'POST', data: { id } }).done(res => {
                        if (res.success) {
                            EModal.toast({ type: 'success', title: 'Terhapus', message: res.message });
                            this._loadAgendaAll();
                        }
                    });
                }
            });
        },

        printAgendaLaporan() {
            const d = this._agendaState.data || { items: [], monthly_recap: [], summary: {} };
            const f = this._agendaState.filters;
            const s = d.summary || {};
            const items = d.items || [];
            const mr = d.monthly_recap || [];
            const schoolName = (window.CURRICULUM_CONFIG && window.CURRICULUM_CONFIG.school && window.CURRICULUM_CONFIG.school.nama) || 'E-Portal Sekolah';
            const periodeLabel = Number(f.bulan) > 0 ? `${BULAN_NAMA[Number(f.bulan)]} ${f.tahun}` : `Semua Bulan Tahun ${f.tahun}`;

            const rows = items.length ? items.map((it, i) => {
                const stTxt = it.status_pelaksanaan === 'dilaksanakan' ? 'Dilaksanakan' : (it.status_pelaksanaan === 'tidak_dilaksanakan' ? 'Tidak Dilaksanakan' : 'Direncanakan');
                return `
                    <tr>
                        <td>${i + 1}</td>
                        <td style="white-space:nowrap;">${this.escapeHtml(it.tanggal)}${it.tanggal_selesai && it.tanggal_selesai !== it.tanggal ? ' s.d. ' + this.escapeHtml(it.tanggal_selesai) : ''}</td>
                        <td style="text-align:left;"><strong>${this.escapeHtml(it.judul)}</strong>${it.deskripsi ? `<br><small>${this.escapeHtml(it.deskripsi)}</small>` : ''}</td>
                        <td>${this.escapeHtml(it.jenis_nama)}</td>
                        <td style="text-align:left;">${this.escapeHtml(it.pj_nama || '-')}</td>
                        <td><strong>${stTxt}</strong></td>
                        <td style="text-align:left;">${this.escapeHtml(it.catatan_pelaksanaan || '-')}</td>
                    </tr>
                `;
            }).join('') : '<tr><td colspan="7" style="padding:18px;color:#64748b;">Tidak ada data agenda.</td></tr>';

            const mRows = mr.map(r => `<tr><td style="text-align:left;">${this.escapeHtml(r.nama_bulan)}</td><td>${r.total}</td><td>${r.direncanakan}</td><td>${r.dilaksanakan}</td><td>${r.tidak_dilaksanakan}</td><td>${r.persentase}%</td></tr>`).join('');

            const w = window.open('', '_blank', 'width=1120,height=780');
            w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Laporan Agenda Sekolah — ${this.escapeHtml(schoolName)}</title><style>
                @page { size: A4 landscape; margin: 12mm; }
                body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 14px; }
                .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display:flex; justify-content:space-between; align-items:flex-end; }
                .kop h2 { margin: 0; font-size: 16px; text-transform: uppercase; }
                .kpi { display:flex; gap:10px; margin-bottom:12px; }
                .kpi-box { flex:1; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; background:#f8fafc; }
                table { width:100%; border-collapse:collapse; font-size:10px; margin-bottom:16px; }
                th, td { border:1px solid #cbd5e1; padding:6px; text-align:center; vertical-align:top; }
                th { background:#f1f5f9 !important; font-weight:700; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            </style></head><body>
                <div class="kop">
                    <div><h2>${this.escapeHtml(schoolName)}</h2><div style="font-weight:700;color:#2563eb;margin-top:2px;">LAPORAN AGENDA SEKOLAH — ${this.escapeHtml(periodeLabel)}</div></div>
                    <div style="font-size:10px;color:#475569;">Dicetak: ${new Date().toLocaleString('id-ID')}</div>
                </div>
                <div class="kpi">
                    <div class="kpi-box"><small>Total Agenda</small><div style="font-size:14px;font-weight:800;">${s.total || 0}</div></div>
                    <div class="kpi-box"><small>Direncanakan</small><div style="font-size:14px;font-weight:800;color:#2563eb;">${s.direncanakan || 0}</div></div>
                    <div class="kpi-box"><small>Dilaksanakan</small><div style="font-size:14px;font-weight:800;color:#15803d;">${s.dilaksanakan || 0} (${s.persentase_terlaksana || 0}%)</div></div>
                    <div class="kpi-box"><small>Tidak Dilaksanakan</small><div style="font-size:14px;font-weight:800;color:#dc2626;">${s.tidak_dilaksanakan || 0}</div></div>
                </div>
                <table>
                    <thead><tr><th>No</th><th>Tanggal</th><th style="text-align:left;">Agenda &amp; Deskripsi</th><th>Jenis Kegiatan</th><th style="text-align:left;">Penanggung Jawab</th><th>Status</th><th style="text-align:left;">Catatan / Alasan</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
                <h4 style="margin:8px 0 6px;">Rekapitulasi Per Bulan (${f.tahun})</h4>
                <table>
                    <thead><tr><th style="text-align:left;">Bulan</th><th>Total</th><th>Direncanakan</th><th>Dilaksanakan</th><th>Tidak Dilaksanakan</th><th>% Terlaksana</th></tr></thead>
                    <tbody>${mRows}</tbody>
                </table>
                <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>`);
            w.document.close();
        },

        printAgendaSingle(id) {
            const items = (this._agendaState.data && this._agendaState.data.items) || [];
            const it = items.find(x => Number(x.id) === Number(id));
            if (!it) return;
            const school = this.state.school || {};
            const schoolName = school.nama || 'E-Portal Sekolah';
            const kopImg = school.kop_surat ? `<img src="${this.baseUrl}${String(school.kop_surat).replace(/^\/+/, '')}" style="max-width:100%;max-height:110px;margin-bottom:6px;object-fit:contain;">` : '';
            const docs = Array.isArray(it.dokumentasi_list) && it.dokumentasi_list.length
                ? it.dokumentasi_list
                : (it.dokumentasi_path ? [{ path: it.dokumentasi_path, name: it.dokumentasi_name || 'Lampiran', type: it.dokumentasi_type || 'image' }] : []);
            const imgDocs = docs.filter(d => d.type !== 'pdf');
            const pdfDocs = docs.filter(d => d.type === 'pdf');
            const photosHtml = imgDocs.length ? `
                <div style="margin-top:16px;">
                    <div style="font-weight:700;margin-bottom:8px;">Foto Dokumentasi Kegiatan (${imgDocs.length} Foto):</div>
                    <div style="display:grid;grid-template-columns:repeat(${imgDocs.length === 1 ? 1 : 2},1fr);gap:10px;">
                        ${imgDocs.map((d, i) => `<div style="border:1px solid #cbd5e1;border-radius:6px;padding:6px;text-align:center;page-break-inside:avoid;">
                            <img src="${this.escapeHtml(this._karyakuFileUrl(d.path))}" style="width:100%;max-height:240px;object-fit:cover;border-radius:4px;">
                            <div style="font-size:10px;color:#475569;margin-top:3px;">${this.escapeHtml(d.name || 'Foto ' + (i+1))}</div>
                        </div>`).join('')}
                    </div>
                </div>` : '';
            const pdfHtml = pdfDocs.length ? `<div style="margin-top:10px;font-size:11px;"><strong>Lampiran Dokumen PDF:</strong> ${pdfDocs.map(d => this.escapeHtml(d.name)).join(', ')}</div>` : '';
            const stMap = { direncanakan: 'Direncanakan', dilaksanakan: 'Dilaksanakan', tidak_dilaksanakan: 'Tidak Dilaksanakan' };
            const tglLabel = it.tanggal_selesai && it.tanggal_selesai !== it.tanggal ? `${it.tanggal} s.d. ${it.tanggal_selesai}` : it.tanggal;

            const w = window.open('', '_blank', 'width=920,height=740');
            w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Agenda — ${this.escapeHtml(it.judul)}</title><style>
                @page { size: A4 portrait; margin: 14mm; }
                body { font-family: Arial, sans-serif; font-size: 12px; color: #0f172a; line-height: 1.5; }
                .kop { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
                table.meta { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
                table.meta td { padding: 4px 6px; vertical-align: top; }
                .box { border: 1px solid #334155; border-radius: 6px; padding: 10px 12px; background: #f8fafc; white-space: pre-wrap; margin-bottom: 10px; }
                .sign { margin-top: 32px; display: flex; justify-content: flex-end; page-break-inside: avoid; }
            </style></head><body>
                <div class="kop">${kopImg}<h2 style="margin:0;font-size:15px;text-transform:uppercase;">${this.escapeHtml(schoolName)}</h2><div style="font-size:11px;font-weight:700;">LAPORAN PELAKSANAAN KEGIATAN / AGENDA SEKOLAH</div></div>
                <table class="meta">
                    <tr><td style="width:160px;font-weight:700;">Nama Kegiatan</td><td>: <strong>${this.escapeHtml(it.judul)}</strong></td></tr>
                    <tr><td style="font-weight:700;">Jenis Kegiatan</td><td>: ${this.escapeHtml(it.jenis_nama || '-')}</td></tr>
                    <tr><td style="font-weight:700;">Tanggal / Waktu</td><td>: ${this.escapeHtml(tglLabel)}${it.waktu ? ' • ' + this.escapeHtml(it.waktu) : ''}</td></tr>
                    <tr><td style="font-weight:700;">Penanggung Jawab</td><td>: ${this.escapeHtml(it.pj_nama || '-')}</td></tr>
                    <tr><td style="font-weight:700;">Status Pelaksanaan</td><td>: <strong>${this.escapeHtml(stMap[it.status_pelaksanaan] || it.status_pelaksanaan)}</strong></td></tr>
                </table>
                ${it.deskripsi ? `<div style="font-weight:700;margin-bottom:4px;">Deskripsi Kegiatan:</div><div class="box">${this.escapeHtml(it.deskripsi)}</div>` : ''}
                ${it.catatan_pelaksanaan ? `<div style="font-weight:700;margin-bottom:4px;">Catatan Pelaksanaan:</div><div class="box">${this.escapeHtml(it.catatan_pelaksanaan)}</div>` : ''}
                ${photosHtml}
                ${pdfHtml}
                <div class="sign"><div style="text-align:center;min-width:210px;">Mengetahui,<br>Kepala Sekolah<br><br><br><br><strong><u>${this.escapeHtml(school.kepala_sekolah || '_______________________')}</u></strong></div></div>
                <script>window.onload=function(){setTimeout(function(){window.print();},350);};<\/script>
            </body></html>`);
            w.document.close();
        }
    });
})();
