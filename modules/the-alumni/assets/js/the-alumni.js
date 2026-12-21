/**
 * The Alumni — Admin SPA Application
 */
const TheAlumni = {
    cfg: window.ALUMNI_CONFIG || {},
    state: {
        route: 'dashboard',
        items: [],
        selectedIds: new Set(),
        years: [],
        filters: { tahun_lulus: '', status_pekerjaan: '', pendidikan_jenjang: '', source_type: '', q: '' },
        salin: { academic_years: [], selected_ay_id: 0, mode: 'lulus', kelas: '', q: '', items: [], classes: [], selectedIds: new Set(), tahun_lulus: new Date().getFullYear() },
        rekapData: null,
        rekapFilters: { tahun_lulus: '', status_pekerjaan: '', pendidikan_jenjang: '', q: '' }
    },

    init() {
        if (window.ModuleRBAC) {
            ModuleRBAC.init({
                moduleKey: 'the-alumni',
                baseUrl: this.cfg.baseUrl || '../../',
                token: this.cfg.token || '',
                rbac: this.cfg.rbac || null
            });
        }
        this.renderUserFooter();
        this.renderSidebar();
        this.bindGlobalEvents();
        this.navigate(this.getRouteFromHash());
    },

    doLogout() {
        const execLogout = () => {
            const loader = window.EModal ? EModal.loading('Logging out...') : null;
            const baseUrl = this.cfg.baseUrl || '../../';
            const token = this.cfg.token || (window.localStorage ? localStorage.getItem('eportal_token') : '') || '';
            const finish = () => {
                try {
                    if (window.localStorage) {
                        localStorage.removeItem('eportal_token');
                        localStorage.removeItem('eportal_user');
                        localStorage.removeItem('eportal_school');
                        localStorage.removeItem('eportal_academic_year');
                        localStorage.removeItem('perf_token');
                    }
                    if (window.sessionStorage) {
                        sessionStorage.removeItem('eportal_intended_module');
                        sessionStorage.removeItem('eportal_intended_slug');
                    }
                } catch (e) {}
                if (loader && window.EModal) EModal.close(loader);
                window.location.href = baseUrl + '#/login';
            };
            fetch(baseUrl + 'api/auth.php?action=logout&token=' + encodeURIComponent(token), {
                method: 'POST',
                headers: token ? { 'Authorization': 'Bearer ' + token } : {}
            }).finally(finish);
        };

        if (window.EModal && typeof EModal.confirm === 'function') {
            EModal.confirm({
                title: 'Logout',
                message: 'Yakin ingin keluar dari akun E-Portal?',
                type: 'danger',
                confirmText: 'Ya, Logout',
                onConfirm: execLogout
            });
        } else if (confirm('Yakin ingin keluar dari akun E-Portal?')) {
            execLogout();
        }
    },

    esc(v) {
        if (v === null || v === undefined) return '';
        return String(v)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    initials(name) {
        const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
        return parts.slice(0, 2).map(s => s[0]).join('').toUpperCase() || 'A';
    },

    toast(msg, type = 'info') {
        const root = document.getElementById('alumniToastRoot');
        if (!root) return;
        const el = document.createElement('div');
        el.className = 'alm-toast ' + type;
        el.textContent = msg;
        root.appendChild(el);
        setTimeout(() => el.remove(), 3600);
    },

    copyPortalLink() {
        const url = this.cfg.portalUrl || (window.location.origin + window.location.pathname.replace(/[^/]*$/, '') + 'portal.php');
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(url).then(() => this.toast('Link Portal Alumni disalin: ' + url, 'success')).catch(() => prompt('Salin link Portal Alumni:', url));
        } else {
            prompt('Salin link Portal Alumni:', url);
        }
    },

    api(endpoint, opts = {}) {
        const method = opts.method || 'GET';
        const headers = { 'Authorization': 'Bearer ' + (this.cfg.token || '') };
        const fetchOpts = { method, headers };
        if (opts.formData instanceof FormData) {
            fetchOpts.body = opts.formData;
        } else if (opts.data !== undefined && method !== 'GET') {
            headers['Content-Type'] = 'application/json';
            fetchOpts.body = JSON.stringify(opts.data);
        }
        return fetch('api/' + endpoint, fetchOpts).then(async res => {
            const txt = await res.text();
            try { return JSON.parse(txt); } catch (e) { return { success: false, message: 'Respon server tidak valid.' }; }
        });
    },

    canView(key) {
        if ((this.cfg.user?.role || '') === 'superadmin') return true;
        if (key === 'access') return window.ModuleRBAC ? ModuleRBAC.canManageAccess() : false;
        return window.ModuleRBAC ? ModuleRBAC.canView(key) : false;
    },

    canEdit(key) {
        if ((this.cfg.user?.role || '') === 'superadmin') return true;
        return window.ModuleRBAC ? ModuleRBAC.canEdit(key) : false;
    },

    renderUserFooter() {
        const u = this.cfg.user || {};
        const name = u.nama_lengkap || u.username || 'Admin';
        $('#sidebarAvatar').text(this.initials(name));
        $('#sidebarUserName').text(name);
        $('#sidebarUserRole').text((u.role || 'user').toUpperCase());
    },

    renderSidebar() {
        const items = [
            { group: 'Utama', key: 'dashboard', label: 'Dashboard', icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>' },
            { group: 'Kelola Alumni', key: 'salin', label: 'Salin Data Kelulusan', icon: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 14 2 2 4-4"/>' },
            { group: 'Kelola Alumni', key: 'alumni', label: 'Data Alumni', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
            { group: 'Laporan', key: 'rekap', label: 'Rekapitulasi & Cetak', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>' },
            { group: 'Pengaturan Modul', key: 'access', label: 'Akses Modul', icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' }
        ];

        const groups = {};
        items.forEach(it => {
            if (!this.canView(it.key)) return;
            if (!groups[it.group]) groups[it.group] = [];
            groups[it.group].push(it);
        });

        let html = '';
        Object.keys(groups).forEach(g => {
            html += `<div class="sp-nav-group"><div class="sp-nav-label">${this.esc(g)}</div>`;
            groups[g].forEach(it => {
                html += `<button type="button" class="sp-nav-item" data-route="${it.key}" onclick="TheAlumni.navigate('${it.key}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${it.icon}</svg><span>${this.esc(it.label)}</span></button>`;
            });
            html += `</div>`;
        });
        $('#sidebarNav').html(html);
    },

    bindGlobalEvents() {
        $('#menuToggle, #sidebarOverlay').on('click', () => {
            $('#alumniSidebar').toggleClass('open');
            $('#sidebarOverlay').toggleClass('show');
        });
        window.addEventListener('hashchange', () => {
            const r = this.getRouteFromHash();
            if (r !== this.state.route) this.navigate(r, false);
        });
    },

    getRouteFromHash() {
        const raw = (window.location.hash || '').replace(/^#\/?/, '').trim();
        const allowed = ['dashboard', 'salin', 'alumni', 'rekap', 'access'];
        if (allowed.includes(raw) && this.canView(raw)) return raw;
        for (const r of allowed) {
            if (this.canView(r)) return r;
        }
        return 'dashboard';
    },

    navigate(route, updateHash = true) {
        if (!this.canView(route)) {
            this.toast('Anda tidak memiliki izin membuka menu ini.', 'error');
            return;
        }
        this.state.route = route;
        if (updateHash && window.location.hash !== '#/' + route) {
            window.location.hash = '#/' + route;
        }
        $('#alumniSidebar').removeClass('open');
        $('#sidebarOverlay').removeClass('show');
        $('.sp-nav-item').removeClass('active');
        $(`.sp-nav-item[data-route="${route}"]`).addClass('active');

        const titles = {
            dashboard: ['Dashboard', 'Ringkasan Database & Sebaran Alumni'],
            alumni: ['Data Alumni', 'Kelola Profil Lengkap Alumni Sekolah'],
            salin: ['Salin Data Kelulusan', 'Salin Siswa Lulus dari Portal Admin ke Database Alumni'],
            rekap: ['Rekapitulasi & Cetak', 'Unduh Excel & Cetak Laporan Data Alumni'],
            access: ['Akses Modul', 'Pengaturan Hak Akses Peran Modul The Alumni']
        };
        const [t, sub] = titles[route] || ['The Alumni', ''];
        $('#pageTitle').text(t);
        $('#pageSubtitle').text(sub);

        const $c = $('#mainContent');
        if (route === 'dashboard') this.renderDashboard($c);
        else if (route === 'alumni') this.renderAlumniList($c);
        else if (route === 'salin') this.renderSalinKelulusan($c);
        else if (route === 'rekap') this.renderRekap($c);
        else if (route === 'access') {
            if (window.ModuleRBAC) ModuleRBAC.renderAccessPage($c);
        }

        if (window.ModuleRBAC && route !== 'access') {
            ModuleRBAC.applyViewOnlyGuard($c, route);
        }
    },

    // ==================== DASHBOARD ====================
    async renderDashboard($c) {
        $c.html('<div class="alm-card"><div class="alm-card-body" style="text-align:center;padding:36px;color:#64748b;">Memuat ringkasan data alumni...</div></div>');
        const res = await this.api('admin.php?action=dashboard');
        if (!res.success || !res.data) {
            $c.html(`<div class="alm-card"><div class="alm-card-body" style="color:#dc2626;">${this.esc(res.message || 'Gagal memuat dashboard.')}</div></div>`);
            return;
        }
        const s = res.data.stats || {};
        const byYear = res.data.by_year || [];
        const byJenjang = res.data.by_jenjang || [];
        const byStatus = res.data.by_status || [];
        const recent = res.data.recent || [];
        const portalUrl = this.cfg.portalUrl || 'portal.php';
        const totalNum = Number(s.total || 0);
        const statusColor = {
            'Bekerja': '#0284c7',
            'Wirausaha': '#d97706',
            'Melanjutkan Studi': '#7c3aed',
            'Ibu Rumah Tangga': '#db2777',
            'Tidak Bekerja': '#64748b',
            'Lainnya': '#0f766e',
            'Belum Diisi': '#94a3b8'
        };
        const statusEmoji = {
            'Bekerja': '💼',
            'Wirausaha': '🚀',
            'Melanjutkan Studi': '🎓',
            'Ibu Rumah Tangga': '🏡',
            'Tidak Bekerja': '⏸️',
            'Lainnya': '✨',
            'Belum Diisi': '⏳'
        };

        $c.html(`
            <div class="alm-card" style="background:linear-gradient(135deg,#0f766e 0%,#0d9488 60%,#14b8a6 100%);color:#fff;border:none;">
                <div class="alm-card-body" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:14px;">
                    <div>
                        <div style="font-size:0.75rem;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;opacity:0.88;">Portal Registrasi &amp; Login Alumni</div>
                        <div style="font-family:'Outfit',sans-serif;font-size:1.25rem;font-weight:900;margin-top:3px;">Bagikan link portal agar alumni dapat login / mendaftar mandiri</div>
                        <div style="font-size:0.8rem;opacity:0.9;margin-top:4px;word-break:break-all;">${this.esc(portalUrl)}</div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <a href="${this.esc(portalUrl)}" target="_blank" class="btn btn-sm" style="background:#fff;color:#0f766e;font-weight:800;text-decoration:none;border-radius:10px;">🌐 Buka Portal Alumni</a>
                        <button type="button" class="btn btn-sm" onclick="TheAlumni.copyPortalLink()" style="background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.35);font-weight:700;border-radius:10px;">📋 Salin Link</button>
                    </div>
                </div>
            </div>

            <div class="alm-kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));">
                <div class="alm-kpi"><div class="alm-kpi-lbl">Total Alumni</div><div class="alm-kpi-val" style="color:#0f766e;">${s.total || 0}</div><div class="alm-kpi-sub">Portal Admin: ${s.from_portal || 0} • Register: ${s.from_register || 0}</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Bekerja</div><div class="alm-kpi-val" style="color:#0284c7;">${s.bekerja || 0}</div><div class="alm-kpi-sub">Karyawan / Profesional</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Wirausaha</div><div class="alm-kpi-val" style="color:#d97706;">${s.wirausaha || 0}</div><div class="alm-kpi-sub">Pemilik Usaha / Bisnis</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Melanjutkan Studi</div><div class="alm-kpi-val" style="color:#7c3aed;">${s.studi || 0}</div><div class="alm-kpi-sub">Kuliah / Pendidikan Lanjut</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Ibu Rumah Tangga</div><div class="alm-kpi-val" style="color:#db2777;">${s.irt || 0}</div><div class="alm-kpi-sub">Mengurus Rumah Tangga</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Tidak Bekerja</div><div class="alm-kpi-val" style="color:#64748b;">${s.tidak_bekerja || 0}</div><div class="alm-kpi-sub">Belum / Sedang Mencari Kerja</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Lainnya / Belum Diisi</div><div class="alm-kpi-val" style="color:#475569;">${Number(s.lainnya || 0) + Number(s.belum_diisi || 0)}</div><div class="alm-kpi-sub">Lainnya: ${s.lainnya || 0} • Kosong: ${s.belum_diisi || 0}</div></div>
                <div class="alm-kpi"><div class="alm-kpi-lbl">Profil Lengkap</div><div class="alm-kpi-val" style="color:#16a34a;">${s.completed || 0}</div><div class="alm-kpi-sub">Belum dilengkapi: ${s.pending_profile || 0}</div></div>
            </div>

            <div class="alm-card">
                <div class="alm-card-head">
                    <h3>📊 Sebaran Status / Aktivitas Alumni</h3>
                    <span style="font-size:0.78rem;color:#64748b;">Klik baris status untuk memfilter Data Alumni</span>
                </div>
                <div class="alm-card-body">
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;">
                        ${byStatus.map(r => {
                            const cnt = Number(r.total || 0);
                            const pct = totalNum > 0 ? Math.round((cnt / totalNum) * 1000) / 10 : 0;
                            const col = statusColor[r.label] || '#0f766e';
                            const emo = statusEmoji[r.label] || '📌';
                            const filterVal = r.label === 'Belum Diisi' ? '__EMPTY__' : r.label;
                            return `
                                <div onclick="TheAlumni.state.filters.status_pekerjaan='${this.esc(filterVal)}'; TheAlumni.navigate('alumni');" style="cursor:pointer;padding:12px 14px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;transition:transform .12s;" onmouseover="this.style.borderColor='${col}'" onmouseout="this.style.borderColor='#e2e8f0'">
                                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;">
                                        <span style="font-size:0.84rem;font-weight:700;color:#0f172a;">${emo} ${this.esc(r.label)}</span>
                                        <span style="font-size:0.86rem;font-weight:900;color:${col};">${cnt} <small style="font-weight:600;color:#64748b;">(${pct}%)</small></span>
                                    </div>
                                    <div style="width:100%;height:7px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
                                        <div style="width:${pct}%;height:100%;background:${col};border-radius:99px;"></div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            </div>

            <div class="alm-grid-2">
                <div class="alm-card">
                    <div class="alm-card-head"><h3>📅 Sebaran Per Tahun Lulus</h3></div>
                    <div class="alm-table-wrap">
                        <table class="alm-table" style="min-width:560px;">
                            <thead><tr><th>Tahun Lulus</th><th style="text-align:center;">Total</th><th style="text-align:center;">Bekerja</th><th style="text-align:center;">Wirausaha</th><th style="text-align:center;">Studi</th><th style="text-align:center;">IRT</th><th style="text-align:center;">Tdk Kerja</th><th style="text-align:center;">Lain/Kosong</th></tr></thead>
                            <tbody>
                                ${byYear.length ? byYear.map(r => `
                                    <tr>
                                        <td><strong>Angkatan ${r.tahun_lulus}</strong></td>
                                        <td style="text-align:center;"><strong>${r.total}</strong></td>
                                        <td style="text-align:center;color:#0284c7;font-weight:700;">${r.bekerja || 0}</td>
                                        <td style="text-align:center;color:#d97706;font-weight:700;">${r.wirausaha || 0}</td>
                                        <td style="text-align:center;color:#7c3aed;font-weight:700;">${r.studi || 0}</td>
                                        <td style="text-align:center;color:#db2777;font-weight:700;">${r.irt || 0}</td>
                                        <td style="text-align:center;color:#64748b;font-weight:700;">${r.tidak_bekerja || 0}</td>
                                        <td style="text-align:center;color:#94a3b8;font-weight:700;">${r.lainnya || 0}</td>
                                    </tr>
                                `).join('') : '<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:24px;">Belum ada data alumni.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="alm-card">
                    <div class="alm-card-head"><h3>🎓 Pendidikan Terakhir</h3></div>
                    <div class="alm-table-wrap">
                        <table class="alm-table">
                            <thead><tr><th>Jenjang</th><th style="text-align:right;">Jumlah Alumni</th></tr></thead>
                            <tbody>
                                ${byJenjang.length ? byJenjang.map(r => `
                                    <tr><td><strong>${this.esc(r.label)}</strong></td><td style="text-align:right;font-weight:800;color:#0f766e;">${r.total}</td></tr>
                                `).join('') : '<tr><td colspan="2" style="text-align:center;color:#94a3b8;padding:24px;">Belum ada data.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <div class="alm-card">
                <div class="alm-card-head">
                    <h3>✨ Pembaruan Alumni Terbaru</h3>
                    <button type="button" class="btn btn-sm btn-ghost" onclick="TheAlumni.navigate('alumni')">Lihat Semua →</button>
                </div>
                <div class="alm-table-wrap">
                    <table class="alm-table">
                        <thead><tr><th>Alumni</th><th>Lulus</th><th>Pendidikan</th><th>Status Pekerjaan</th><th>Domisili</th></tr></thead>
                        <tbody>
                            ${recent.length ? recent.map(r => `
                                <tr>
                                    <td>
                                        <div style="display:flex;align-items:center;gap:10px;">
                                            <div class="alm-avatar">${r.foto_url ? `<img src="${this.esc(r.foto_url)}" alt="">` : this.esc(this.initials(r.nama_lengkap))}</div>
                                            <div>
                                                <div style="font-weight:700;">${this.esc(r.nama_lengkap)}</div>
                                                <div style="font-size:0.74rem;color:#64748b;">NIS: ${this.esc(r.nis || '-')} • ${this.esc(r.no_wa || r.email || '-')}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td><span class="alm-badge alm-badge-teal">${r.tahun_lulus}</span></td>
                                    <td>${this.esc(r.pendidikan_jenjang || '-')}${r.pendidikan_institusi ? ` — ${this.esc(r.pendidikan_institusi)}` : ''}</td>
                                    <td>${this._statusBadge(r)}</td>
                                    <td>${this.esc(r.domisili || '-')}</td>
                                </tr>
                            `).join('') : '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:28px;">Belum ada data alumni. Mulai dengan Salin Data Kelulusan atau bagikan link Portal Alumni.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `);
    },

    _statusBadge(r) {
        const st = r.status_pekerjaan || '';
        if (st === 'Bekerja') {
            return `<span class="alm-badge alm-badge-blue">💼 Bekerja</span>${r.kerja_perusahaan ? `<div style="font-size:0.73rem;color:#475569;margin-top:2px;">${this.esc(r.kerja_jabatan ? r.kerja_jabatan + ' @ ' : '')}${this.esc(r.kerja_perusahaan)}</div>` : ''}`;
        }
        if (st === 'Wirausaha') {
            return `<span class="alm-badge alm-badge-amber">🚀 Wirausaha</span>${r.usaha_nama ? `<div style="font-size:0.73rem;color:#475569;margin-top:2px;">${this.esc(r.usaha_nama)}${r.usaha_skala ? ' (' + this.esc(r.usaha_skala) + ')' : ''}</div>` : ''}`;
        }
        if (st === 'Melanjutkan Studi') {
            return `<span class="alm-badge alm-badge-purple">🎓 Melanjutkan Studi</span>${r.studi_kampus ? `<div style="font-size:0.73rem;color:#475569;margin-top:2px;">${this.esc(r.studi_jenjang ? r.studi_jenjang + ' ' : '')}${this.esc(r.studi_jurusan ? r.studi_jurusan + ' — ' : '')}${this.esc(r.studi_kampus)}</div>` : ''}`;
        }
        if (st === 'Ibu Rumah Tangga') {
            return `<span class="alm-badge" style="background:#fce7f3;color:#be185d;">🏡 Ibu Rumah Tangga</span>`;
        }
        if (st === 'Tidak Bekerja') {
            return `<span class="alm-badge alm-badge-slate">⏸️ Tidak Bekerja</span>`;
        }
        if (st) return `<span class="alm-badge alm-badge-slate">${this.esc(st)}</span>`;
        return `<span class="alm-badge alm-badge-slate">Belum diisi</span>`;
    },

    // ==================== DATA ALUMNI ====================
    async renderAlumniList($c) {
        const f = this.state.filters;
        const canEdit = this.canEdit('alumni');
        $c.html(`
            <div class="alm-card">
                <div class="alm-card-head">
                    <h3>👥 Daftar Database Alumni</h3>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" style="background:#0D9488;border:none;color:#fff;" onclick="TheAlumni.openAlumniForm()">+ Tambah Alumni</button>` : ''}
                    </div>
                </div>
                <div class="alm-card-body">
                    <div class="alm-filter-bar" style="margin-bottom:14px;">
                        <select id="almFilterTahun" class="alm-select" onchange="TheAlumni.loadAlumniList()">
                            <option value="">Semua Tahun Lulus</option>
                        </select>
                        <select id="almFilterStatus" class="alm-select" onchange="TheAlumni.loadAlumniList()">
                            <option value="">Semua Status Pekerjaan</option>
                            ${(this.cfg.statusList || []).map(st => `<option value="${this.esc(st)}" ${f.status_pekerjaan === st ? 'selected' : ''}>${this.esc(st)}</option>`).join('')}
                            <option value="__EMPTY__" ${f.status_pekerjaan === '__EMPTY__' ? 'selected' : ''}>Belum Diisi</option>
                        </select>
                        <select id="almFilterJenjang" class="alm-select" onchange="TheAlumni.loadAlumniList()">
                            <option value="">Semua Jenjang</option>
                            ${(this.cfg.jenjangList || []).map(j => `<option value="${this.esc(j)}" ${f.pendidikan_jenjang === j ? 'selected' : ''}>${this.esc(j)}</option>`).join('')}
                        </select>
                        <select id="almFilterSource" class="alm-select" onchange="TheAlumni.loadAlumniList()">
                            <option value="">Semua Sumber</option>
                            <option value="portal_admin" ${f.source_type === 'portal_admin' ? 'selected' : ''}>Salinan Kelulusan</option>
                            <option value="register" ${f.source_type === 'register' ? 'selected' : ''}>Register Mandiri</option>
                        </select>
                        <input type="text" id="almFilterQ" class="alm-input" style="flex:1;min-width:180px;" placeholder="Cari nama, NIS, domisili, perusahaan..." value="${this.esc(f.q)}" onkeydown="if(event.key==='Enter') TheAlumni.loadAlumniList();">
                        <button type="button" class="btn btn-sm btn-primary" style="background:#0f172a;color:#fff;" onclick="TheAlumni.loadAlumniList()">🔍 Cari</button>
                    </div>
                    <div id="almTableContainer"><div style="text-align:center;padding:30px;color:#64748b;">Memuat data alumni...</div></div>
                </div>
            </div>
        `);
        await this.loadAlumniList();
    },

    async loadAlumniList() {
        const f = {
            tahun_lulus: $('#almFilterTahun').val() || '',
            status_pekerjaan: $('#almFilterStatus').val() || '',
            pendidikan_jenjang: $('#almFilterJenjang').val() || '',
            source_type: $('#almFilterSource').val() || '',
            q: ($('#almFilterQ').val() || '').trim()
        };
        this.state.filters = f;
        const qs = new URLSearchParams({ action: 'list', ...f }).toString();
        const res = await this.api('admin.php?' + qs);
        if (!res.success || !res.data) {
            $('#almTableContainer').html(`<div style="color:#dc2626;padding:24px;text-align:center;">${this.esc(res.message || 'Gagal memuat data.')}</div>`);
            return;
        }
        this.state.items = res.data.items || [];
        this.state.selectedIds = new Set();
        this.state.years = res.data.years || [];

        const curYear = f.tahun_lulus;
        $('#almFilterTahun').html(
            '<option value="">Semua Tahun Lulus</option>' +
            this.state.years.map(y => `<option value="${y}" ${String(curYear) === String(y) ? 'selected' : ''}>Lulus ${y}</option>`).join('')
        );

        const canEdit = this.canEdit('alumni');
        const rows = this.state.items;
        if (!rows.length) {
            $('#almTableContainer').html('<div style="text-align:center;padding:36px;color:#94a3b8;">Belum ada data alumni sesuai filter.</div>');
            return;
        }

        const yearOptsBulk = (this.cfg.yearOptions || []).map(y => `<option value="${y}" ${Number(y) === (new Date().getFullYear()) ? 'selected' : ''}>${y}</option>`).join('');

        $('#almTableContainer').html(`
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
                <div style="font-size:0.78rem;color:#64748b;">
                    Menampilkan <strong>${rows.length}</strong> alumni
                    ${canEdit ? `• <span id="almSelInfo" style="font-weight:700;color:#0f766e;">0 dipilih</span>` : ''}
                </div>
                ${canEdit ? `
                    <div id="almBulkBar" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                        <select id="almBulkTargetYear" class="alm-select" style="padding:5px 10px;font-size:0.78rem;font-weight:700;" title="Tahun Lulus Tujuan">${yearOptsBulk}</select>
                        <button type="button" id="btnAlmBulkYear" class="btn btn-xs btn-ghost" style="border:1px solid #0d9488;color:#0f766e;font-weight:700;" onclick="TheAlumni.bulkUpdateYear()" disabled>📅 Ubah Tahun Terpilih</button>
                        <button type="button" id="btnAlmBulkDelete" class="btn btn-xs" style="background:#dc2626;color:#fff;border:none;font-weight:700;border-radius:8px;padding:6px 12px;" onclick="TheAlumni.bulkDeleteAlumni()" disabled>🗑️ Hapus Terpilih</button>
                        <button type="button" class="btn btn-xs btn-ghost" style="border:1px solid #fca5a5;color:#dc2626;font-weight:700;" onclick="TheAlumni.deleteAllFilteredAlumni()">⚠️ Hapus Semua (${rows.length})</button>
                    </div>
                ` : ''}
            </div>
            <div class="alm-table-wrap">
                <table class="alm-table" style="min-width:980px;">
                    <thead>
                        <tr>
                            ${canEdit ? `<th style="width:38px;text-align:center;"><input type="checkbox" id="almCheckAll" onchange="TheAlumni._toggleAlumniAll(this.checked)" title="Pilih Semua"></th>` : ''}
                            <th style="width:42px;text-align:center;">No</th>
                            <th>Alumni</th>
                            <th style="text-align:center;">Lulus</th>
                            <th>Kontak &amp; Domisili</th>
                            <th>Pendidikan Terakhir</th>
                            <th>Status Pekerjaan</th>
                            <th style="text-align:center;">Sumber</th>
                            <th style="text-align:right;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map((r, i) => `
                            <tr>
                                ${canEdit ? `<td style="text-align:center;"><input type="checkbox" class="alm-row-cb" value="${r.id}" onchange="TheAlumni._toggleAlumniOne(${r.id}, this.checked)"></td>` : ''}
                                <td style="text-align:center;">${i + 1}</td>
                                <td>
                                    <div style="display:flex;align-items:center;gap:10px;">
                                        <div class="alm-avatar">${r.foto_url ? `<img src="${this.esc(r.foto_url)}" alt="">` : this.esc(this.initials(r.nama_lengkap))}</div>
                                        <div>
                                            <div style="font-weight:700;color:#0f172a;">${this.esc(r.nama_lengkap)}</div>
                                            <div style="font-size:0.73rem;color:#64748b;">NIS: ${this.esc(r.nis || '-')} • ${r.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki'}</div>
                                        </div>
                                    </div>
                                </td>
                                <td style="text-align:center;"><span class="alm-badge alm-badge-teal">${r.tahun_lulus}</span></td>
                                <td>
                                    <div style="font-size:0.8rem;font-weight:600;">${this.esc(r.no_wa || '-')}</div>
                                    <div style="font-size:0.73rem;color:#64748b;">${this.esc(r.email || '-')}</div>
                                    ${r.domisili ? `<div style="font-size:0.72rem;color:#0f766e;">📍 ${this.esc(r.domisili)}</div>` : ''}
                                </td>
                                <td>
                                    <div style="font-weight:700;">${this.esc(r.pendidikan_jenjang || '-')}</div>
                                    <div style="font-size:0.74rem;color:#64748b;">${this.esc(r.pendidikan_institusi || '')}${r.pendidikan_tahun_lulus ? ` (${this.esc(r.pendidikan_tahun_lulus)})` : ''}</div>
                                </td>
                                <td>${this._statusBadge(r)}</td>
                                <td style="text-align:center;">
                                    <span class="alm-badge ${r.source_type === 'portal_admin' ? 'alm-badge-green' : 'alm-badge-purple'}">${r.source_type === 'portal_admin' ? 'Kelulusan' : 'Register'}</span>
                                    <div style="margin-top:3px;font-size:0.7rem;font-weight:700;color:${r.email_verified ? '#0f766e' : '#d97706'};">
                                        ${r.email_verified ? '✅ Email Aktif' : '⏳ Belum Verif'}
                                    </div>
                                </td>
                                <td style="text-align:right;white-space:nowrap;">
                                    <button type="button" class="btn btn-xs btn-ghost" onclick="TheAlumni.viewAlumniDetail(${r.id})">👁️ Detail</button>
                                    ${canEdit ? `
                                        ${!r.email_verified && r.source_type === 'register' ? `<button type="button" class="btn btn-xs btn-ghost" style="color:#0f766e;" onclick="TheAlumni.verifyManual(${r.id})" title="Verifikasi Email Manual">✅ Verif</button>` : ''}
                                        ${r.email ? `<button type="button" class="btn btn-xs btn-ghost" style="color:#0284c7;" onclick="TheAlumni.resetAlumniPassword(${r.id})" title="Reset Password &amp; Kirim ke Email Alumni">🔑 Reset</button>` : ''}
                                        <button type="button" class="btn btn-xs btn-ghost" onclick="TheAlumni.openAlumniForm(${r.id})">✏️ Edit</button>
                                        <button type="button" class="btn btn-xs btn-ghost" style="color:#dc2626;" onclick="TheAlumni.deleteAlumni(${r.id})">🗑️</button>
                                    ` : ''}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `);
    },

    closeModal() {
        document.getElementById('alumniModalRoot').innerHTML = '';
    },

    viewAlumniDetail(id) {
        const r = this.state.items.find(x => Number(x.id) === Number(id));
        if (!r) return;
        const jobDetail = r.status_pekerjaan === 'Bekerja' ? `
            <div class="alm-section-box">
                <div class="alm-section-title">💼 Detail Pekerjaan</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.84rem;">
                    <div><small style="color:#64748b;">Perusahaan / Instansi</small><div style="font-weight:700;">${this.esc(r.kerja_perusahaan || '-')}</div></div>
                    <div><small style="color:#64748b;">Bidang Industri</small><div style="font-weight:700;">${this.esc(r.kerja_industri || '-')}</div></div>
                    <div><small style="color:#64748b;">Jabatan / Posisi</small><div style="font-weight:700;">${this.esc(r.kerja_jabatan || '-')}</div></div>
                    <div><small style="color:#64748b;">Lokasi Kerja</small><div style="font-weight:700;">${this.esc(r.kerja_lokasi || '-')}</div></div>
                    <div><small style="color:#64748b;">Tahun Mulai Bekerja</small><div style="font-weight:700;">${this.esc(r.kerja_tahun_mulai || '-')}</div></div>
                </div>
            </div>
        ` : (r.status_pekerjaan === 'Wirausaha' ? `
            <div class="alm-section-box">
                <div class="alm-section-title">🚀 Detail Wirausaha</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.84rem;">
                    <div><small style="color:#64748b;">Nama Usaha / Bisnis</small><div style="font-weight:700;">${this.esc(r.usaha_nama || '-')}</div></div>
                    <div><small style="color:#64748b;">Bidang Usaha</small><div style="font-weight:700;">${this.esc(r.usaha_bidang || '-')}</div></div>
                    <div><small style="color:#64748b;">Skala Bisnis</small><div style="font-weight:700;">${this.esc(r.usaha_skala || '-')}</div></div>
                </div>
            </div>
        ` : (r.status_pekerjaan === 'Melanjutkan Studi' ? `
            <div class="alm-section-box">
                <div class="alm-section-title">🎓 Detail Melanjutkan Studi</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.84rem;">
                    <div><small style="color:#64748b;">Jenjang Studi</small><div style="font-weight:700;">${this.esc(r.studi_jenjang || '-')}</div></div>
                    <div><small style="color:#64748b;">Nama Perguruan Tinggi / Kampus</small><div style="font-weight:700;">${this.esc(r.studi_kampus || '-')}</div></div>
                    <div><small style="color:#64748b;">Program Studi / Jurusan</small><div style="font-weight:700;">${this.esc(r.studi_jurusan || '-')}</div></div>
                    <div><small style="color:#64748b;">Tahun Masuk</small><div style="font-weight:700;">${this.esc(r.studi_tahun_masuk || '-')}</div></div>
                    <div><small style="color:#64748b;">Lokasi Kampus</small><div style="font-weight:700;">${this.esc(r.studi_lokasi || '-')}</div></div>
                </div>
            </div>
        ` : ''));

        document.getElementById('alumniModalRoot').innerHTML = `
            <div class="alm-modal-ov" onclick="if(event.target===this) TheAlumni.closeModal()">
                <div class="alm-modal">
                    <div class="alm-modal-head">
                        <h3>Profil Alumni</h3>
                        <button type="button" class="btn btn-xs btn-ghost" onclick="TheAlumni.closeModal()">✕</button>
                    </div>
                    <div class="alm-modal-body">
                        <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;">
                            <div class="alm-avatar" style="width:72px;height:72px;font-size:1.5rem;border-radius:18px;">
                                ${r.foto_url ? `<img src="${this.esc(r.foto_url)}" alt="">` : this.esc(this.initials(r.nama_lengkap))}
                            </div>
                            <div>
                                <div style="font-family:'Outfit',sans-serif;font-size:1.2rem;font-weight:900;">${this.esc(r.nama_lengkap)}</div>
                                <div style="font-size:0.82rem;color:#64748b;">Lulus Tahun <strong>${r.tahun_lulus}</strong> • NIS: <strong>${this.esc(r.nis || '-')}</strong> • ${r.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki'}</div>
                                <div style="font-size:0.75rem;color:#0f766e;margin-top:3px;">Username: <code>${this.esc(r.username)}</code> • ${r.has_custom_password ? 'Password: <em>diatur alumni</em>' : `Password Awal: <code>${this.esc(r.password_plain || '-')}</code>`} • ${r.email_verified ? '✅ Email Terverifikasi' : '⏳ Belum Verifikasi Email'}</div>
                            </div>
                        </div>
                        <div class="alm-section-box">
                            <div class="alm-section-title">📋 Biodata &amp; Kontak</div>
                            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.84rem;">
                                <div><small style="color:#64748b;">Tempat, Tanggal Lahir</small><div style="font-weight:600;">${this.esc(r.tempat_lahir || '-')}, ${this.esc(r.tanggal_lahir || '-')}</div></div>
                                <div><small style="color:#64748b;">WhatsApp / Telepon</small><div style="font-weight:600;">${this.esc(r.no_wa || '-')}</div></div>
                                <div><small style="color:#64748b;">Email Pribadi</small><div style="font-weight:600;">${this.esc(r.email || '-')}</div></div>
                                <div><small style="color:#64748b;">Domisili Saat Ini</small><div style="font-weight:600;">${this.esc(r.domisili || '-')}</div></div>
                                <div><small style="color:#64748b;">TikTok</small><div style="font-weight:600;word-break:break-all;">${this.esc(r.tiktok_handle || '-')}</div></div>
                                <div><small style="color:#64748b;">Instagram</small><div style="font-weight:600;">${this.esc(r.instagram_handle || '-')}</div></div>
                            </div>
                        </div>
                        <div class="alm-section-box">
                            <div class="alm-section-title">🎓 Pendidikan Terakhir</div>
                            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:0.84rem;">
                                <div><small style="color:#64748b;">Jenjang</small><div style="font-weight:700;">${this.esc(r.pendidikan_jenjang || '-')}</div></div>
                                <div><small style="color:#64748b;">Nama Institusi</small><div style="font-weight:700;">${this.esc(r.pendidikan_institusi || '-')}</div></div>
                                <div><small style="color:#64748b;">Lulus Tahun</small><div style="font-weight:700;">${this.esc(r.pendidikan_tahun_lulus || '-')}</div></div>
                            </div>
                        </div>
                        ${jobDetail}
                    </div>
                    <div class="alm-modal-foot">
                        <button type="button" class="btn btn-sm btn-ghost" onclick="TheAlumni.closeModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
    },

    openAlumniForm(id = 0) {
        const r = id ? (this.state.items.find(x => Number(x.id) === Number(id)) || {}) : {};
        const years = this.cfg.yearOptions || [];
        const yearOpts = years.map(y => `<option value="${y}" ${Number(r.tahun_lulus || new Date().getFullYear()) === y ? 'selected' : ''}>${y}</option>`).join('');
        const jenjangOpts = ['<option value="">-- Pilih Jenjang --</option>'].concat(
            (this.cfg.jenjangList || []).map(j => `<option value="${this.esc(j)}" ${r.pendidikan_jenjang === j ? 'selected' : ''}>${this.esc(j)}</option>`)
        ).join('');
        const statusOpts = ['<option value="">-- Pilih Status Pekerjaan --</option>'].concat(
            (this.cfg.statusList || []).map(st => `<option value="${this.esc(st)}" ${r.status_pekerjaan === st ? 'selected' : ''}>${this.esc(st)}</option>`)
        ).join('');
        const skalaOpts = ['<option value="">-- Pilih Skala --</option>'].concat(
            (this.cfg.skalaList || []).map(sk => `<option value="${this.esc(sk)}" ${r.usaha_skala === sk ? 'selected' : ''}>${this.esc(sk)}</option>`)
        ).join('');
        const studiJenjangOpts = ['<option value="">-- Pilih Jenjang Studi --</option>'].concat(
            (this.cfg.studiJenjangList || ['D1','D2','D3','D4','S1','S2','S3','Profesi','Kursus / Vokasi']).map(sj => `<option value="${this.esc(sj)}" ${r.studi_jenjang === sj ? 'selected' : ''}>${this.esc(sj)}</option>`)
        ).join('');

        document.getElementById('alumniModalRoot').innerHTML = `
            <div class="alm-modal-ov" onclick="if(event.target===this) TheAlumni.closeModal()">
                <div class="alm-modal">
                    <div class="alm-modal-head">
                        <h3>${id ? '✏️ Edit Data Alumni' : '+ Tambah Data Alumni'}</h3>
                        <button type="button" class="btn btn-xs btn-ghost" onclick="TheAlumni.closeModal()">✕</button>
                    </div>
                    <form id="almEditForm" class="alm-modal-body" onsubmit="event.preventDefault(); TheAlumni.saveAlumniForm();">
                        <input type="hidden" name="id" value="${id || 0}">
                        <div class="alm-form-grid">
                            <div class="alm-field"><label>Lulus Tahun *</label><select name="tahun_lulus">${yearOpts}</select></div>
                            <div class="alm-field"><label>Nomor Induk (NIS saat bersekolah)</label><input type="text" name="nis" value="${this.esc(r.nis || '')}" placeholder="Contoh: 12345"></div>
                            <div class="alm-field" style="grid-column:1/-1;"><label>Nama Lengkap (beserta gelar akademik saat ini) *</label><input type="text" name="nama_lengkap" required value="${this.esc(r.nama_lengkap || '')}" placeholder="Contoh: Dr. Ahmad Fauzi, S.Kom., M.T."></div>
                            <div class="alm-field"><label>Jenis Kelamin *</label><select name="jenis_kelamin"><option value="L" ${(r.jenis_kelamin || 'L') === 'L' ? 'selected' : ''}>Laki-laki</option><option value="P" ${r.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan</option></select></div>
                            <div class="alm-field"><label>Tempat Lahir</label><input type="text" name="tempat_lahir" value="${this.esc(r.tempat_lahir || '')}"></div>
                            <div class="alm-field"><label>Tanggal Lahir</label><input type="date" name="tanggal_lahir" value="${this.esc(r.tanggal_lahir || '')}"></div>
                            <div class="alm-field"><label>No. WhatsApp / Telepon Aktif</label><input type="text" name="no_wa" value="${this.esc(r.no_wa || '')}" placeholder="08xxxxxxxxxx"></div>
                            <div class="alm-field"><label>Alamat Email Pribadi</label><input type="email" name="email" value="${this.esc(r.email || '')}"></div>
                            <div class="alm-field"><label>Domisili Saat Ini</label><input type="text" name="domisili" value="${this.esc(r.domisili || '')}" placeholder="Kota / Kabupaten / Negara"></div>
                            <div class="alm-field"><label>TikTok</label><input type="text" name="tiktok_handle" value="${this.esc(r.tiktok_handle || '')}" placeholder="@username"></div>
                            <div class="alm-field"><label>Instagram</label><input type="text" name="instagram_handle" value="${this.esc(r.instagram_handle || '')}" placeholder="@username"></div>
                        </div>

                        <div class="alm-section-box">
                            <div class="alm-section-title">🎓 Pendidikan Terakhir</div>
                            <div class="alm-form-grid">
                                <div class="alm-field"><label>Jenjang</label><select name="pendidikan_jenjang">${jenjangOpts}</select></div>
                                <div class="alm-field"><label>Nama Institusi</label><input type="text" name="pendidikan_institusi" value="${this.esc(r.pendidikan_institusi || '')}" placeholder="Universitas / Institut / Sekolah"></div>
                                <div class="alm-field"><label>Lulus Tahun</label><input type="text" name="pendidikan_tahun_lulus" value="${this.esc(r.pendidikan_tahun_lulus || '')}" placeholder="Contoh: 2024"></div>
                            </div>
                        </div>

                        <div class="alm-section-box">
                            <div class="alm-section-title">💼 Status Pekerjaan</div>
                            <div class="alm-field" style="margin-bottom:10px;">
                                <label>Status Pekerjaan</label>
                                <select id="almFormStatus" name="status_pekerjaan" onchange="TheAlumni._toggleFormJobFields()">${statusOpts}</select>
                            </div>
                            <div id="almFormBekerja" class="alm-form-grid" style="display:${r.status_pekerjaan === 'Bekerja' ? 'grid' : 'none'};">
                                <div class="alm-field"><label>Nama Perusahaan / Instansi</label><input type="text" name="kerja_perusahaan" value="${this.esc(r.kerja_perusahaan || '')}"></div>
                                <div class="alm-field"><label>Bidang Industri</label><input type="text" name="kerja_industri" value="${this.esc(r.kerja_industri || '')}" placeholder="IT, Perbankan, Pendidikan, Kesehatan"></div>
                                <div class="alm-field"><label>Jabatan / Posisi</label><input type="text" name="kerja_jabatan" value="${this.esc(r.kerja_jabatan || '')}"></div>
                                <div class="alm-field"><label>Lokasi Kerja (Kota/Negara)</label><input type="text" name="kerja_lokasi" value="${this.esc(r.kerja_lokasi || '')}"></div>
                                <div class="alm-field"><label>Tahun Mulai Bekerja</label><input type="text" name="kerja_tahun_mulai" value="${this.esc(r.kerja_tahun_mulai || '')}" placeholder="Contoh: 2023"></div>
                            </div>
                            <div id="almFormWirausaha" class="alm-form-grid" style="display:${r.status_pekerjaan === 'Wirausaha' ? 'grid' : 'none'};">
                                <div class="alm-field"><label>Nama Usaha / Bisnis</label><input type="text" name="usaha_nama" value="${this.esc(r.usaha_nama || '')}"></div>
                                <div class="alm-field"><label>Bidang Usaha</label><input type="text" name="usaha_bidang" value="${this.esc(r.usaha_bidang || '')}"></div>
                                <div class="alm-field"><label>Skala Bisnis</label><select name="usaha_skala">${skalaOpts}</select></div>
                            </div>
                            <div id="almFormStudi" class="alm-form-grid" style="display:${r.status_pekerjaan === 'Melanjutkan Studi' ? 'grid' : 'none'};">
                                <div class="alm-field"><label>Jenjang Studi</label><select name="studi_jenjang">${studiJenjangOpts}</select></div>
                                <div class="alm-field"><label>Nama Perguruan Tinggi / Kampus</label><input type="text" name="studi_kampus" value="${this.esc(r.studi_kampus || '')}" placeholder="Contoh: Universitas Airlangga / ITS"></div>
                                <div class="alm-field"><label>Program Studi / Jurusan</label><input type="text" name="studi_jurusan" value="${this.esc(r.studi_jurusan || '')}" placeholder="Contoh: Teknik Informatika"></div>
                                <div class="alm-field"><label>Tahun Masuk</label><input type="text" name="studi_tahun_masuk" value="${this.esc(r.studi_tahun_masuk || '')}" placeholder="Contoh: 2026"></div>
                                <div class="alm-field"><label>Lokasi Kampus (Kota/Negara)</label><input type="text" name="studi_lokasi" value="${this.esc(r.studi_lokasi || '')}" placeholder="Contoh: Surabaya / Malang"></div>
                            </div>
                        </div>

                        <div class="alm-section-box">
                            <div class="alm-section-title">📷 Foto Profil Alumni</div>
                            <input type="file" name="foto" accept="image/*">
                            ${r.foto_url ? `<div style="margin-top:8px;"><img src="${this.esc(r.foto_url)}" style="height:64px;border-radius:10px;border:1px solid #cbd5e1;" alt=""></div>` : ''}
                        </div>
                    </form>
                    <div class="alm-modal-foot">
                        <button type="button" class="btn btn-sm btn-ghost" onclick="TheAlumni.closeModal()">Batal</button>
                        <button type="button" id="btnAlmSave" class="btn btn-sm btn-primary" style="background:#0D9488;border:none;color:#fff;" onclick="TheAlumni.saveAlumniForm()">💾 Simpan Data</button>
                    </div>
                </div>
            </div>
        `;
    },

    _toggleFormJobFields() {
        const val = document.getElementById('almFormStatus')?.value || '';
        const b = document.getElementById('almFormBekerja');
        const w = document.getElementById('almFormWirausaha');
        const s = document.getElementById('almFormStudi');
        if (b) b.style.display = val === 'Bekerja' ? 'grid' : 'none';
        if (w) w.style.display = val === 'Wirausaha' ? 'grid' : 'none';
        if (s) s.style.display = val === 'Melanjutkan Studi' ? 'grid' : 'none';
    },

    async saveAlumniForm() {
        const form = document.getElementById('almEditForm');
        if (!form) return;
        const fd = new FormData(form);
        fd.append('privacy_agreed', '1');
        const btn = document.getElementById('btnAlmSave');
        if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
        const res = await this.api('admin.php?action=save', { method: 'POST', formData: fd });
        if (res.success) {
            this.closeModal();
            this.toast(res.message || 'Tersimpan!', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal menyimpan.', 'error');
            if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Data'; }
        }
    },

    async deleteAlumni(id) {
        if (!confirm('Hapus data alumni ini secara permanen?')) return;
        const res = await this.api('admin.php?action=delete', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message || 'Dihapus.', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal menghapus.', 'error');
        }
    },

    _toggleAlumniAll(checked) {
        this.state.selectedIds = new Set();
        document.querySelectorAll('.alm-row-cb').forEach(cb => {
            cb.checked = checked;
            if (checked) this.state.selectedIds.add(Number(cb.value));
        });
        this._updateAlumniSelectionUI();
    },

    _toggleAlumniOne(id, checked) {
        if (checked) this.state.selectedIds.add(Number(id));
        else this.state.selectedIds.delete(Number(id));
        const allCbs = document.querySelectorAll('.alm-row-cb');
        const chkAll = document.getElementById('almCheckAll');
        if (chkAll) chkAll.checked = allCbs.length > 0 && this.state.selectedIds.size === allCbs.length;
        this._updateAlumniSelectionUI();
    },

    _updateAlumniSelectionUI() {
        const count = this.state.selectedIds.size;
        const info = document.getElementById('almSelInfo');
        const btnDel = document.getElementById('btnAlmBulkDelete');
        const btnYr = document.getElementById('btnAlmBulkYear');
        if (info) info.textContent = count + ' dipilih';
        if (btnDel) {
            btnDel.disabled = count === 0;
            btnDel.textContent = count > 0 ? `🗑️ Hapus Terpilih (${count})` : '🗑️ Hapus Terpilih';
        }
        if (btnYr) {
            btnYr.disabled = count === 0;
            btnYr.textContent = count > 0 ? `📅 Ubah Tahun (${count})` : '📅 Ubah Tahun Terpilih';
        }
    },

    confirmAction(title, message, confirmText = 'Ya, Lanjutkan') {
        return new Promise((resolve) => {
            if (window.EModal && typeof EModal.confirm === 'function') {
                EModal.confirm({
                    title,
                    message,
                    type: 'danger',
                    confirmText,
                    onConfirm: () => resolve(true),
                    onCancel: () => resolve(false)
                });
            } else {
                resolve(window.confirm(`${title}\n\n${message}`));
            }
        });
    },

    async bulkUpdateYear() {
        const ids = Array.from(this.state.selectedIds);
        if (!ids.length) {
            this.toast('Centang minimal satu data alumni terlebih dahulu.', 'error');
            return;
        }
        const targetYear = Number($('#almBulkTargetYear').val() || 0);
        if (!targetYear) return;
        const ok = await this.confirmAction('Ubah Tahun Lulus Massal', `Ubah tahun lulus ${ids.length} alumni terpilih menjadi Lulus Tahun ${targetYear}?`, 'Ya, Ubah');
        if (!ok) return;

        const res = await this.api('admin.php?action=bulk_update_year', {
            method: 'POST',
            data: { ids, tahun_lulus: targetYear }
        });
        if (res.success) {
            this.toast(res.message || 'Tahun lulus diperbarui.', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal mengubah tahun lulus.', 'error');
        }
    },

    async bulkDeleteAlumni() {
        const ids = Array.from(this.state.selectedIds);
        if (!ids.length) {
            this.toast('Centang minimal satu data alumni untuk dihapus.', 'error');
            return;
        }
        const ok = await this.confirmAction('Hapus Massal Alumni', `Yakin ingin menghapus ${ids.length} data alumni yang dipilih? Data yang dihapus tidak dapat dikembalikan.`, 'Ya, Hapus Semua');
        if (!ok) return;

        const res = await this.api('admin.php?action=bulk_delete', {
            method: 'POST',
            data: { ids }
        });
        if (res.success) {
            this.toast(res.message || 'Data alumni berhasil dihapus.', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal menghapus data alumni.', 'error');
        }
    },

    async verifyManual(id) {
        const ok = await this.confirmAction('Verifikasi Email Manual', 'Tandai email alumni ini sebagai terverifikasi agar dapat langsung login?', 'Ya, Verifikasi');
        if (!ok) return;
        const res = await this.api('admin.php?action=verify_manual', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message || 'Email diverifikasi.', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal memverifikasi.', 'error');
        }
    },

    async resetAlumniPassword(id) {
        const r = (this.state.items || []).find(x => Number(x.id) === Number(id));
        if (!r) return;
        const ok = await this.confirmAction(
            'Reset Password Alumni',
            `Buat password baru acak untuk ${r.nama_lengkap} dan langsung kirimkan ke email ${r.email}?`,
            '🔑 Reset & Kirim Email'
        );
        if (!ok) return;
        const res = await this.api('admin.php?action=reset_password', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message || 'Password baru terkirim ke email alumni!', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal mereset password.', 'error');
        }
    },

    async openMailSettingsModal() {
        if (!this.canEdit('alumni')) {
            this.toast('Hanya Admin dengan izin edit yang dapat mengatur Email SMTP.', 'error');
            return;
        }
        const res = await this.api('admin.php?action=mail_settings_get');
        if (!res.success || !res.data) {
            this.toast(res.message || 'Gagal memuat pengaturan email.', 'error');
            return;
        }
        const c = res.data;
        const rootDomain = (window.location.hostname || '').replace(/^(www|portal|app)\./i, '') || 'domainsekolah.sch.id';
        const drv = c.mail_driver || 'smtp';
        const logsHtml = (c.recent_logs || []).length
            ? (c.recent_logs || []).map(l => `
                <div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px dashed #e2e8f0;font-size:0.74rem;">
                    <span>${l.ok ? '✅' : '❌'} <strong>${this.esc(l.to)}</strong> <code style="color:#64748b;">[${this.esc(l.driver)}]</code><br><span style="color:${l.ok ? '#065f46' : '#b91c1c'};">${this.esc(l.detail)}</span></span>
                    <span style="color:#94a3b8;white-space:nowrap;">${this.esc(l.time)}</span>
                </div>
            `).join('')
            : '<div style="font-size:0.75rem;color:#94a3b8;">Belum ada riwayat pengiriman email.</div>';

        document.getElementById('alumniModalRoot').innerHTML = `
            <div class="alm-modal-ov" onclick="if(event.target===this) TheAlumni.closeModal()">
                <div class="alm-modal" style="max-width:640px;">
                    <div class="alm-modal-head">
                        <h3>📧 Pengaturan Email Verifikasi (SMTP / API)</h3>
                        <button type="button" class="btn btn-xs btn-ghost" onclick="TheAlumni.closeModal()">✕</button>
                    </div>
                    <form id="almMailForm" class="alm-modal-body" onsubmit="event.preventDefault(); TheAlumni.saveMailSettings();">
                        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:11px 13px;font-size:0.8rem;color:#115e59;margin-bottom:12px;line-height:1.5;">
                            Pilih <strong>SMTP</strong> (Gmail App Password / cPanel) — atau gunakan <strong>Brevo API / Resend API (HTTPS Port 443)</strong> jika hosting memblokir port SMTP 465/587.
                        </div>
                        <label style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:0.85rem;margin-bottom:8px;cursor:pointer;">
                            <input type="checkbox" id="almSmtpEnabled" name="smtp_enabled" value="1" ${c.smtp_enabled ? 'checked' : ''} style="width:17px;height:17px;">
                            Aktifkan Pengiriman Email Verifikasi
                        </label>
                        <label style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:0.82rem;color:#0f766e;margin-bottom:14px;cursor:pointer;">
                            <input type="checkbox" name="wa_backup_enabled" value="1" ${c.wa_backup_enabled !== false ? 'checked' : ''} style="width:16px;height:16px;">
                            📱 Kirim salinan kode OTP juga ke WhatsApp alumni (via WA Gateway E-Portal)
                        </label>

                        <div class="alm-field" style="margin-bottom:12px;">
                            <label>Metode Pengiriman Email</label>
                            <select id="almMailDriver" name="mail_driver" onchange="TheAlumni._toggleMailDriverFields()">
                                <option value="smtp" ${drv === 'smtp' ? 'selected' : ''}>SMTP (Gmail App Password / Email Hosting cPanel)</option>
                                <option value="brevo" ${drv === 'brevo' ? 'selected' : ''}>Brevo API (HTTPS Port 443 — Gratis 300 email/hari, anti-blokir hosting)</option>
                                <option value="resend" ${drv === 'resend' ? 'selected' : ''}>Resend API (HTTPS Port 443 — Anti-blokir hosting)</option>
                            </select>
                        </div>

                        <div id="almSmtpFieldsWrap" style="display:${drv === 'smtp' ? 'block' : 'none'};">
                            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                                <button type="button" class="btn btn-xs btn-ghost" style="border:1px solid #cbd5e1;" onclick="TheAlumni._applySmtpPreset('gmail')">📨 Preset Gmail (SSL 465)</button>
                                <button type="button" class="btn btn-xs btn-ghost" style="border:1px solid #cbd5e1;" onclick="TheAlumni._applySmtpPreset('cpanel', '${this.esc(rootDomain)}')">🌐 Preset cPanel (mail.${this.esc(rootDomain)})</button>
                            </div>
                            <div class="alm-form-grid">
                                <div class="alm-field"><label>SMTP Host</label><input type="text" id="almSmtpHost" name="smtp_host" value="${this.esc(c.smtp_host || '')}" placeholder="smtp.gmail.com / mail.${this.esc(rootDomain)}"></div>
                                <div class="alm-field"><label>Port</label><input type="number" id="almSmtpPort" name="smtp_port" value="${this.esc(c.smtp_port || 465)}" placeholder="465 atau 587"></div>
                                <div class="alm-field"><label>Enkripsi</label>
                                    <select id="almSmtpSecure" name="smtp_secure">
                                        <option value="ssl" ${c.smtp_secure === 'ssl' ? 'selected' : ''}>SSL (Port 465)</option>
                                        <option value="tls" ${c.smtp_secure === 'tls' ? 'selected' : ''}>STARTTLS (Port 587)</option>
                                        <option value="none" ${c.smtp_secure === 'none' ? 'selected' : ''}>Tanpa Enkripsi (Port 25)</option>
                                    </select>
                                </div>
                                <div class="alm-field"><label>Username SMTP (Email)</label><input type="text" id="almSmtpUser" name="smtp_user" autocomplete="off" value="${this.esc(c.smtp_user || '')}" placeholder="emailsekolah@gmail.com"></div>
                                <div class="alm-field" style="grid-column:1/-1;"><label>Password SMTP / Gmail App Password (16 huruf)</label><input type="password" name="smtp_pass" autocomplete="new-password" value="${this.esc(c.smtp_pass || '')}" placeholder="${c.smtp_pass_set ? 'Kosongkan / biarkan jika tidak diganti' : 'Masukkan password SMTP / Gmail App Password'}"></div>
                            </div>
                        </div>

                        <div id="almApiFieldsWrap" style="display:${drv !== 'smtp' ? 'block' : 'none'};margin-bottom:10px;">
                            <div class="alm-field">
                                <label>API Key (Brevo / Resend)</label>
                                <input type="password" name="api_key" value="${this.esc(c.api_key || '')}" placeholder="${c.api_key_set ? 'Kosongkan / biarkan jika tidak diganti' : 'xkeysib-... atau re_...'}">
                            </div>
                        </div>

                        <div class="alm-form-grid" style="margin-top:10px;">
                            <div class="alm-field"><label>Email Pengirim (From)</label><input type="email" id="almFromEmail" name="from_email" value="${this.esc(c.from_email || '')}" placeholder="Kosongkan agar otomatis sama dengan Username SMTP"></div>
                            <div class="alm-field"><label>Nama Pengirim</label><input type="text" name="from_name" value="${this.esc(c.from_name || '')}" placeholder="The Alumni Sekolah"></div>
                        </div>

                        <div class="alm-section-box" style="margin-top:14px;">
                            <div class="alm-section-title">🧪 Kirim Email Tes</div>
                            <div style="display:flex;gap:8px;">
                                <input type="email" id="almTestEmailInput" class="alm-input" style="flex:1;" placeholder="Masukkan email Anda untuk tes pengiriman...">
                                <button type="button" id="btnAlmTestMail" class="btn btn-sm btn-ghost" style="border:1px solid #0d9488;color:#0f766e;font-weight:700;" onclick="TheAlumni.sendTestMail()">Kirim Tes</button>
                            </div>
                            <div id="almTestMailStatus" style="display:none;margin-top:10px;padding:9px 11px;border-radius:8px;font-size:0.78rem;font-weight:600;line-height:1.45;"></div>
                        </div>

                        <div class="alm-section-box" style="margin-top:12px;">
                            <div class="alm-section-title">📜 Log Pengiriman Email Terakhir</div>
                            <div id="almMailLogsWrap" style="max-height:140px;overflow-y:auto;">${logsHtml}</div>
                        </div>
                    </form>
                    <div class="alm-modal-foot">
                        <button type="button" class="btn btn-sm btn-ghost" onclick="TheAlumni.closeModal()">Tutup</button>
                        <button type="button" id="btnAlmSaveMail" class="btn btn-sm btn-primary" style="background:#0D9488;border:none;color:#fff;" onclick="TheAlumni.saveMailSettings()">💾 Simpan Pengaturan</button>
                    </div>
                </div>
            </div>
        `;
    },

    _toggleMailDriverFields() {
        const drv = $('#almMailDriver').val() || 'smtp';
        $('#almSmtpFieldsWrap').toggle(drv === 'smtp');
        $('#almApiFieldsWrap').toggle(drv !== 'smtp');
    },

    _applySmtpPreset(kind, domain = '') {
        const chk = document.getElementById('almSmtpEnabled');
        if (chk) chk.checked = true;
        $('#almMailDriver').val('smtp');
        this._toggleMailDriverFields();
        const curFrom = ($('#almFromEmail').val() || '').trim();
        if (curFrom.toLowerCase().startsWith('noreply@')) $('#almFromEmail').val('');
        if (kind === 'gmail') {
            $('#almSmtpHost').val('smtp.gmail.com');
            $('#almSmtpPort').val('465');
            $('#almSmtpSecure').val('ssl');
            this.toast('Preset Gmail diterapkan! Isi Username Gmail & 16-digit App Password Google Anda.', 'info');
        } else {
            $('#almSmtpHost').val('mail.' + (domain || 'domainsekolah.sch.id'));
            $('#almSmtpPort').val('465');
            $('#almSmtpSecure').val('ssl');
            this.toast('Preset cPanel diterapkan! Isi akun email & password email hosting Anda.', 'info');
        }
    },

    async saveMailSettings() {
        const form = document.getElementById('almMailForm');
        if (!form) return;
        const fd = new FormData(form);
        const payload = {
            mail_driver: fd.get('mail_driver') || 'smtp',
            smtp_enabled: fd.get('smtp_enabled') ? 1 : 0,
            wa_backup_enabled: fd.get('wa_backup_enabled') ? 1 : 0,
            smtp_host: fd.get('smtp_host') || '',
            smtp_port: Number(fd.get('smtp_port') || 465),
            smtp_secure: fd.get('smtp_secure') || 'ssl',
            smtp_user: fd.get('smtp_user') || '',
            smtp_pass: fd.get('smtp_pass') || '',
            api_key: fd.get('api_key') || '',
            from_email: fd.get('from_email') || '',
            from_name: fd.get('from_name') || ''
        };
        const btn = document.getElementById('btnAlmSaveMail');
        if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
        const res = await this.api('admin.php?action=mail_settings_save', { method: 'POST', data: payload });
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Pengaturan'; }
        if (res.success) {
            this.toast(res.message || 'Pengaturan email tersimpan!', 'success');
        } else {
            this.toast(res.message || 'Gagal menyimpan pengaturan email.', 'error');
        }
    },

    async sendTestMail() {
        const to = ($('#almTestEmailInput').val() || '').trim();
        if (!to) { this.toast('Isi alamat email tujuan tes terlebih dahulu.', 'error'); return; }
        await this.saveMailSettings();
        const btn = document.getElementById('btnAlmTestMail');
        const stBox = document.getElementById('almTestMailStatus');
        if (btn) { btn.disabled = true; btn.textContent = 'Mengirim...'; }
        if (stBox) {
            stBox.style.display = 'block';
            stBox.style.background = '#f8fafc';
            stBox.style.color = '#475569';
            stBox.style.border = '1px solid #cbd5e1';
            stBox.textContent = 'Menghubungkan ke server email...';
        }
        const res = await this.api('admin.php?action=mail_settings_test', { method: 'POST', data: { test_email: to } });
        if (btn) { btn.disabled = false; btn.textContent = 'Kirim Tes'; }
        if (res.data && Array.isArray(res.data.recent_logs)) {
            $('#almMailLogsWrap').html(res.data.recent_logs.map(l => `
                <div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px dashed #e2e8f0;font-size:0.74rem;">
                    <span>${l.ok ? '✅' : '❌'} <strong>${this.esc(l.to)}</strong> <code style="color:#64748b;">[${this.esc(l.driver)}]</code><br><span style="color:${l.ok ? '#065f46' : '#b91c1c'};">${this.esc(l.detail)}</span></span>
                    <span style="color:#94a3b8;white-space:nowrap;">${this.esc(l.time)}</span>
                </div>
            `).join(''));
        }
        if (res.success) {
            this.toast(res.message || 'Email tes terkirim!', 'success');
            if (stBox) {
                stBox.style.background = '#ecfdf5';
                stBox.style.color = '#065f46';
                stBox.style.border = '1px solid #a7f3d0';
                stBox.textContent = '✅ ' + (res.message || 'Email tes berhasil terkirim!');
            }
        } else {
            this.toast(res.message || 'Gagal mengirim email tes.', 'error');
            if (stBox) {
                stBox.style.background = '#fef2f2';
                stBox.style.color = '#991b1b';
                stBox.style.border = '1px solid #fecaca';
                stBox.textContent = '❌ ' + (res.message || 'Gagal mengirim email tes.');
            }
        }
    },

    async deleteAllFilteredAlumni() {
        const ids = (this.state.items || []).map(x => Number(x.id)).filter(Boolean);
        if (!ids.length) return;
        const f = this.state.filters || {};
        const scopeLabel = f.tahun_lulus ? `Lulus Tahun ${f.tahun_lulus}` : 'yang tampil saat ini';
        const ok = await this.confirmAction(
            'Hapus Semua Data Alumni',
            `Yakin ingin menghapus SEMUA ${ids.length} data alumni (${scopeLabel})? Tindakan ini tidak bisa dibatalkan.`,
            `Ya, Hapus ${ids.length} Data`
        );
        if (!ok) return;

        const res = await this.api('admin.php?action=bulk_delete', {
            method: 'POST',
            data: { ids }
        });
        if (res.success) {
            this.toast(res.message || 'Semua data alumni dihapus.', 'success');
            this.loadAlumniList();
        } else {
            this.toast(res.message || 'Gagal menghapus data alumni.', 'error');
        }
    },

    // ==================== SALIN DATA KELULUSAN ====================
    async renderSalinKelulusan($c) {
        $c.html(`
            <div class="alm-card">
                <div class="alm-card-head">
                    <div>
                        <h3>📥 Salin Data Kelulusan dari Portal Admin</h3>
                        <div style="font-size:0.78rem;color:#64748b;margin-top:2px;">Username tetap memakai <strong>NIS</strong> &amp; password tetap <strong>Tanggal Lahir (DDMMYYYY)</strong>. <strong>Tahun lulus otomatis</strong> mengikuti Tahun Pelajaran Kelulusan di Portal Admin (tanpa pilih tahun ulang).</div>
                    </div>
                </div>
                <div class="alm-card-body">
                    <div class="alm-filter-bar" style="margin-bottom:14px;">
                        <select id="salinAy" class="alm-select" onchange="TheAlumni.loadSalinCandidates()"></select>
                        <select id="salinMode" class="alm-select" onchange="TheAlumni.loadSalinCandidates()">
                            <option value="lulus">Siswa Berstatus Lulus (Kelulusan Portal Admin)</option>
                            <option value="grade12">Kelas 12 / XII &amp; Lulus</option>
                            <option value="all">Semua Siswa</option>
                        </select>
                        <select id="salinKelas" class="alm-select" onchange="TheAlumni.loadSalinCandidates()">
                            <option value="">Semua Kelas</option>
                        </select>
                        <input type="text" id="salinQ" class="alm-input" style="flex:1;min-width:170px;" placeholder="Cari nama / NIS..." onkeydown="if(event.key==='Enter') TheAlumni.loadSalinCandidates();">
                        <button type="button" class="btn btn-sm btn-ghost" onclick="TheAlumni.loadSalinCandidates()">🔍 Filter</button>
                    </div>

                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-radius:12px;background:#f0fdfa;border:1px solid #99f6e4;margin-bottom:14px;">
                        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                            <span id="salinAutoYearInfo" style="font-size:0.82rem;font-weight:700;color:#0f766e;">📅 Tahun Lulus otomatis mengikuti Tahun Pelajaran sumber dari Portal Admin</span>
                            <span id="salinSelectedCount" style="font-size:0.8rem;font-weight:800;color:#0f172a;background:#fff;padding:3px 10px;border-radius:99px;border:1px solid #99f6e4;">0 siswa dipilih</span>
                        </div>
                        <button type="button" id="btnDoSalin" class="btn btn-sm btn-primary" style="background:#0D9488;border:none;color:#fff;font-weight:800;" onclick="TheAlumni.executeSalin()">📥 Salin ke Database Alumni</button>
                    </div>

                    <div id="salinTableContainer"><div style="text-align:center;padding:30px;color:#64748b;">Memuat daftar siswa kelulusan...</div></div>
                </div>
            </div>
        `);
        await this.loadSalinCandidates(true);
    },

    async loadSalinCandidates(initial = false) {
        const ayVal = initial ? '' : ($('#salinAy').val() || '');
        const mode = $('#salinMode').val() || 'lulus';
        const kelas = initial ? '' : ($('#salinKelas').val() || '');
        const q = ($('#salinQ').val() || '').trim();

        const qs = new URLSearchParams({ action: 'graduation_candidates', academic_year_id: ayVal, mode, kelas, q }).toString();
        const res = await this.api('admin.php?' + qs);
        if (!res.success || !res.data) {
            $('#salinTableContainer').html(`<div style="color:#dc2626;padding:24px;text-align:center;">${this.esc(res.message || 'Gagal memuat kandidat.')}</div>`);
            return;
        }
        const d = res.data;
        this.state.salin.items = d.items || [];
        this.state.salin.selectedIds = new Set();

        const selAy = String(d.selected_ay_id ?? '');
        const ayOpts = [`<option value="all" ${selAy === 'all' ? 'selected' : ''}>Semua Tahun Pelajaran</option>`].concat(
            (d.academic_years || []).map(y => {
                const semTxt = y.semester ? ` - ${this.esc(y.semester)}` : '';
                const lulusTxt = Number(y.total_lulus || 0) > 0 ? ` (${y.total_lulus} Lulus)` : ' (0 Lulus)';
                const actTxt = Number(y.is_active) === 1 ? ' • Aktif' : '';
                return `<option value="${y.id}" ${String(y.id) === selAy ? 'selected' : ''}>TA ${this.esc(y.tahun_ajaran)}${semTxt}${actTxt}${lulusTxt}</option>`;
            })
        ).join('');
        $('#salinAy').html(ayOpts);

        const infoEl = document.getElementById('salinAutoYearInfo');
        if (infoEl) {
            if (selAy === 'all') {
                infoEl.innerHTML = '📅 Menampilkan <strong>Semua Tahun Pelajaran</strong> — Tahun Lulus otomatis mengikuti data masing-masing siswa';
            } else {
                const chosenAy = (d.academic_years || []).find(y => String(y.id) === selAy);
                if (chosenAy) {
                    infoEl.innerHTML = `📅 Sumber: <strong>TA ${this.esc(chosenAy.tahun_ajaran)}</strong> → otomatis disimpan sebagai <strong>Lulus ${this.esc(d.suggested_tahun_lulus)}</strong>`;
                } else {
                    infoEl.innerHTML = '📅 Tahun Lulus otomatis mengikuti Tahun Pelajaran sumber dari Portal Admin';
                }
            }
        }

        $('#salinKelas').html('<option value="">Semua Kelas</option>' + (d.classes || []).map(c => `<option value="${this.esc(c)}" ${kelas === c ? 'selected' : ''}>${this.esc(c)}</option>`).join(''));

        const items = this.state.salin.items;
        const copyable = items.filter(x => !x.already_copied);
        copyable.forEach(x => this.state.salin.selectedIds.add(x.id));
        this._updateSalinCount();

        if (!items.length) {
            $('#salinTableContainer').html('<div style="text-align:center;padding:36px;color:#94a3b8;">Tidak ada siswa lulus ditemukan pada Tahun Pelajaran ini. Pilih Tahun Pelajaran lain (lihat jumlah <strong>(X Lulus)</strong> di dropdown) atau ganti mode ke <strong>Kelas 12 / XII &amp; Lulus</strong>.</div>');
            return;
        }

        $('#salinTableContainer').html(`
            <div class="alm-table-wrap">
                <table class="alm-table" style="min-width:860px;">
                    <thead>
                        <tr>
                            <th style="width:40px;text-align:center;"><input type="checkbox" id="salinCheckAll" ${copyable.length > 0 ? 'checked' : ''} onchange="TheAlumni._toggleSalinAll(this.checked)"></th>
                            <th>NIS (Username)</th>
                            <th>Nama Siswa</th>
                            <th style="text-align:center;">Kelas</th>
                            <th style="text-align:center;">TA / Tahun Lulus (Otomatis)</th>
                            <th>Tgl Lahir (Password)</th>
                            <th style="text-align:center;">Status</th>
                            <th style="text-align:center;">Status Database Alumni</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${items.map(s => `
                            <tr style="${s.already_copied ? 'opacity:0.65;' : ''}">
                                <td style="text-align:center;">
                                    ${s.already_copied
                                        ? '✓'
                                        : `<input type="checkbox" class="salin-cb" value="${s.id}" checked onchange="TheAlumni._toggleSalinOne(${s.id}, this.checked)">`}
                                </td>
                                <td><code>${this.esc(s.nis || '-')}</code></td>
                                <td><strong>${this.esc(s.nama)}</strong> <small style="color:#64748b;">(${s.jenis_kelamin})</small></td>
                                <td style="text-align:center;">${this.esc(s.kelas || '-')}</td>
                                <td style="text-align:center;">
                                    <span class="alm-badge alm-badge-teal">Lulus ${this.esc(s.tahun_lulus_auto || '-')}</span>
                                    ${s.ta_kelulusan ? `<div style="font-size:0.7rem;color:#64748b;margin-top:2px;">TA ${this.esc(s.ta_kelulusan)}</div>` : ''}
                                </td>
                                <td>${this.esc(s.tanggal_lahir || '-')} ${s.password_preview ? `<code style="margin-left:4px;color:#0f766e;">${this.esc(s.password_preview)}</code>` : ''}</td>
                                <td style="text-align:center;"><span class="alm-badge ${s.status_lulus === 'Lulus' ? 'alm-badge-green' : 'alm-badge-slate'}">${this.esc(s.status_lulus)}</span></td>
                                <td style="text-align:center;">${s.already_copied ? '<span class="alm-badge alm-badge-teal">✓ Sudah Disalin</span>' : '<span class="alm-badge alm-badge-amber">Belum Disalin</span>'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `);
    },

    _toggleSalinAll(checked) {
        this.state.salin.selectedIds = new Set();
        document.querySelectorAll('.salin-cb').forEach(cb => {
            cb.checked = checked;
            if (checked) this.state.salin.selectedIds.add(Number(cb.value));
        });
        this._updateSalinCount();
    },

    _toggleSalinOne(id, checked) {
        if (checked) this.state.salin.selectedIds.add(Number(id));
        else this.state.salin.selectedIds.delete(Number(id));
        this._updateSalinCount();
    },

    _updateSalinCount() {
        const el = document.getElementById('salinSelectedCount');
        if (el) el.textContent = `${this.state.salin.selectedIds.size} siswa dipilih`;
    },

    async executeSalin() {
        const ids = Array.from(this.state.salin.selectedIds);
        if (!ids.length) {
            this.toast('Pilih minimal 1 siswa yang belum disalin.', 'warning');
            return;
        }
        const btn = document.getElementById('btnDoSalin');
        if (btn) { btn.disabled = true; btn.textContent = 'Menyalin...'; }
        const res = await this.api('admin.php?action=copy_from_portal', {
            method: 'POST',
            data: { student_ids: ids }
        });
        if (btn) { btn.disabled = false; btn.textContent = '📥 Salin ke Database Alumni'; }
        if (res.success) {
            this.toast(res.message || 'Berhasil disalin!', 'success');
            await this.loadSalinCandidates();
        } else {
            this.toast(res.message || 'Gagal menyalin data.', 'error');
        }
    },

    // ==================== REKAPITULASI & DOWNLOAD / CETAK ====================
    async renderRekap($c) {
        $c.html(`
            <div class="alm-card">
                <div class="alm-card-head">
                    <h3>📊 Rekapitulasi Data Alumni</h3>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm" style="background:#16a34a;color:#fff;border:none;border-radius:10px;font-weight:700;" onclick="TheAlumni.downloadRekapExcel()">📥 Download Excel</button>
                        <button type="button" class="btn btn-sm" style="background:#ef4444;color:#fff;border:none;border-radius:10px;font-weight:700;" onclick="TheAlumni.printRekapPdf()">🖨️ Cetak / PDF</button>
                    </div>
                </div>
                <div class="alm-card-body">
                    <div class="alm-filter-bar" style="margin-bottom:14px;">
                        <select id="rkTahun" class="alm-select" onchange="TheAlumni.loadRekap()"><option value="">Semua Tahun Lulus</option></select>
                        <select id="rkStatus" class="alm-select" onchange="TheAlumni.loadRekap()">
                            <option value="">Semua Status Pekerjaan</option>
                            ${(this.cfg.statusList || []).map(st => `<option value="${this.esc(st)}">${this.esc(st)}</option>`).join('')}
                        </select>
                        <select id="rkJenjang" class="alm-select" onchange="TheAlumni.loadRekap()">
                            <option value="">Semua Jenjang Pendidikan</option>
                            ${(this.cfg.jenjangList || []).map(j => `<option value="${this.esc(j)}">${this.esc(j)}</option>`).join('')}
                        </select>
                        <input type="text" id="rkQ" class="alm-input" style="flex:1;min-width:160px;" placeholder="Cari nama / instansi..." onkeydown="if(event.key==='Enter') TheAlumni.loadRekap();">
                        <button type="button" class="btn btn-sm btn-primary" style="background:#0f172a;color:#fff;" onclick="TheAlumni.loadRekap()">🔍 Tampilkan</button>
                    </div>
                    <div id="rkContent"><div style="text-align:center;padding:30px;color:#64748b;">Memuat rekapitulasi...</div></div>
                </div>
            </div>
        `);
        await this.loadRekap();
    },

    async loadRekap() {
        const f = {
            tahun_lulus: $('#rkTahun').val() || '',
            status_pekerjaan: $('#rkStatus').val() || '',
            pendidikan_jenjang: $('#rkJenjang').val() || '',
            q: ($('#rkQ').val() || '').trim()
        };
        this.state.rekapFilters = f;
        const qs = new URLSearchParams({ action: 'rekap', ...f }).toString();
        const res = await this.api('admin.php?' + qs);
        if (!res.success || !res.data) {
            $('#rkContent').html(`<div style="color:#dc2626;padding:24px;text-align:center;">${this.esc(res.message || 'Gagal memuat rekap.')}</div>`);
            return;
        }
        const d = res.data;
        this.state.rekapData = d;
        $('#rkTahun').html('<option value="">Semua Tahun Lulus</option>' + (d.years || []).map(y => `<option value="${y}" ${String(f.tahun_lulus) === String(y) ? 'selected' : ''}>Lulus ${y}</option>`).join(''));

        const byYear = d.by_year || [];
        const items = d.items || [];

        $('#rkContent').html(`
            <div class="alm-table-wrap" style="margin-bottom:18px;">
                <table class="alm-table">
                    <thead><tr><th>Tahun Lulus</th><th style="text-align:center;">Total Alumni</th><th style="text-align:center;">Bekerja</th><th style="text-align:center;">Wirausaha</th><th style="text-align:center;">Melanjutkan Studi</th><th style="text-align:center;">Ibu Rumah Tangga</th><th style="text-align:center;">Tidak Bekerja</th><th style="text-align:center;">Lainnya / Kosong</th></tr></thead>
                    <tbody>
                        ${byYear.length ? byYear.map(r => `
                            <tr>
                                <td><strong>Angkatan ${r.tahun_lulus}</strong></td>
                                <td style="text-align:center;"><strong>${r.total}</strong></td>
                                <td style="text-align:center;color:#0284c7;font-weight:700;">${r.bekerja}</td>
                                <td style="text-align:center;color:#d97706;font-weight:700;">${r.wirausaha}</td>
                                <td style="text-align:center;color:#7c3aed;font-weight:700;">${r.studi}</td>
                                <td style="text-align:center;color:#db2777;font-weight:700;">${r.irt || 0}</td>
                                <td style="text-align:center;color:#64748b;font-weight:700;">${r.tidak_bekerja || 0}</td>
                                <td style="text-align:center;color:#94a3b8;">${r.lainnya}</td>
                            </tr>
                        `).join('') : '<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:20px;">Belum ada data rekap.</td></tr>'}
                    </tbody>
                </table>
            </div>

            <div style="font-weight:800;font-size:0.9rem;margin-bottom:8px;">Daftar Rincian Alumni (${items.length} data)</div>
            <div class="alm-table-wrap">
                <table class="alm-table" style="min-width:1100px;">
                    <thead>
                        <tr>
                            <th>No</th><th>Lulus</th><th>NIS</th><th>Nama Lengkap &amp; Gelar</th><th>L/P</th><th>TTL</th><th>No. WA / Email</th><th>Domisili</th><th>Sosial Media</th><th>Pendidikan Terakhir</th><th>Status &amp; Detail Pekerjaan / Wirausaha</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${items.length ? items.map((r, i) => {
                            const karir = r.status_pekerjaan === 'Bekerja'
                                ? `Bekerja: ${r.kerja_jabatan || '-'} di ${r.kerja_perusahaan || '-'} (${r.kerja_industri || '-'}, ${r.kerja_lokasi || '-'}, mulai ${r.kerja_tahun_mulai || '-'})`
                                : (r.status_pekerjaan === 'Wirausaha'
                                    ? `Wirausaha: ${r.usaha_nama || '-'} (${r.usaha_bidang || '-'}, Skala ${r.usaha_skala || '-'})`
                                    : (r.status_pekerjaan === 'Melanjutkan Studi'
                                        ? `Studi ${r.studi_jenjang || ''}: ${r.studi_jurusan || '-'} di ${r.studi_kampus || '-'} (${r.studi_lokasi || '-'}, masuk ${r.studi_tahun_masuk || '-'})`
                                        : (r.status_pekerjaan || '-')));
                            return `
                                <tr>
                                    <td>${i + 1}</td>
                                    <td><strong>${r.tahun_lulus}</strong></td>
                                    <td>${this.esc(r.nis || '-')}</td>
                                    <td><strong>${this.esc(r.nama_lengkap)}</strong></td>
                                    <td>${this.esc(r.jenis_kelamin)}</td>
                                    <td>${this.esc(r.tempat_lahir || '-')}, ${this.esc(r.tanggal_lahir || '-')}</td>
                                    <td>${this.esc(r.no_wa || '-')}<br><small style="color:#64748b;">${this.esc(r.email || '')}</small></td>
                                    <td>${this.esc(r.domisili || '-')}</td>
                                    <td><small>${r.tiktok_handle ? 'TikTok: ' + this.esc(r.tiktok_handle) + '<br>' : ''}${r.instagram_handle ? 'IG: ' + this.esc(r.instagram_handle) : ''}</small></td>
                                    <td>${this.esc(r.pendidikan_jenjang || '-')} ${this.esc(r.pendidikan_institusi || '')} ${r.pendidikan_tahun_lulus ? '(' + this.esc(r.pendidikan_tahun_lulus) + ')' : ''}</td>
                                    <td>${this.esc(karir)}</td>
                                </tr>
                            `;
                        }).join('') : '<tr><td colspan="11" style="text-align:center;color:#94a3b8;padding:24px;">Tidak ada data.</td></tr>'}
                    </tbody>
                </table>
            </div>
        `);
    },

    downloadRekapExcel() {
        const d = this.state.rekapData;
        if (!d || !Array.isArray(d.items)) {
            this.toast('Data rekap belum tersedia.', 'warning');
            return;
        }
        if (typeof XLSX === 'undefined') {
            this.toast('Library Excel (XLSX) belum termuat.', 'error');
            return;
        }
        const rows = d.items.map((r, i) => ({
            'No': i + 1,
            'Lulus Tahun': r.tahun_lulus,
            'NIS': r.nis || '',
            'Nama Lengkap & Gelar': r.nama_lengkap || '',
            'Jenis Kelamin': r.jenis_kelamin || '',
            'Tempat Lahir': r.tempat_lahir || '',
            'Tanggal Lahir': r.tanggal_lahir || '',
            'No WhatsApp / Telp': r.no_wa || '',
            'Email Pribadi': r.email || '',
            'Domisili Saat Ini': r.domisili || '',
            'TikTok': r.tiktok_handle || '',
            'Instagram': r.instagram_handle || '',
            'Pendidikan Jenjang': r.pendidikan_jenjang || '',
            'Institusi Pendidikan': r.pendidikan_institusi || '',
            'Tahun Lulus Pendidikan': r.pendidikan_tahun_lulus || '',
            'Status Pekerjaan': r.status_pekerjaan || '',
            'Perusahaan / Instansi': r.kerja_perusahaan || '',
            'Bidang Industri': r.kerja_industri || '',
            'Jabatan / Posisi': r.kerja_jabatan || '',
            'Lokasi Kerja': r.kerja_lokasi || '',
            'Tahun Mulai Bekerja': r.kerja_tahun_mulai || '',
            'Nama Usaha / Bisnis': r.usaha_nama || '',
            'Bidang Usaha': r.usaha_bidang || '',
            'Skala Bisnis': r.usaha_skala || '',
            'Jenjang Studi Lanjut': r.studi_jenjang || '',
            'Kampus / Perguruan Tinggi': r.studi_kampus || '',
            'Program Studi / Jurusan': r.studi_jurusan || '',
            'Tahun Masuk Studi': r.studi_tahun_masuk || '',
            'Lokasi Kampus': r.studi_lokasi || '',
            'Email Terverifikasi': r.email_verified ? 'Ya' : 'Belum',
            'Sumber Data': r.source_type === 'portal_admin' ? 'Salinan Kelulusan' : 'Register Mandiri'
        }));

        const rekapYearRows = (d.by_year || []).map(y => ({
            'Tahun Lulus': y.tahun_lulus,
            'Total Alumni': y.total,
            'Bekerja': y.bekerja,
            'Wirausaha': y.wirausaha,
            'Melanjutkan Studi': y.studi,
            'Ibu Rumah Tangga': y.irt || 0,
            'Tidak Bekerja': y.tidak_bekerja || 0,
            'Lainnya / Belum Diisi': y.lainnya
        }));

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Data Alumni');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rekapYearRows), 'Rekap Per Angkatan');
        XLSX.writeFile(wb, `Rekapitulasi_The_Alumni_${new Date().toISOString().slice(0, 10)}.xlsx`);
        this.toast('File Excel berhasil diunduh!', 'success');
    },

    printRekapPdf() {
        const d = this.state.rekapData;
        if (!d) return;
        const schoolName = (this.cfg.school && this.cfg.school.nama) || 'E-Portal Sekolah';
        const items = d.items || [];
        const rowsHtml = items.length ? items.map((r, i) => {
            const karir = r.status_pekerjaan === 'Bekerja'
                ? `<strong>Bekerja</strong> — ${this.esc(r.kerja_jabatan || '')} di ${this.esc(r.kerja_perusahaan || '')} (${this.esc(r.kerja_industri || '-')}, ${this.esc(r.kerja_lokasi || '-')}, ${this.esc(r.kerja_tahun_mulai || '-')})`
                : (r.status_pekerjaan === 'Wirausaha'
                    ? `<strong>Wirausaha</strong> — ${this.esc(r.usaha_nama || '')} (${this.esc(r.usaha_bidang || '-')}, Skala ${this.esc(r.usaha_skala || '-')})`
                    : (r.status_pekerjaan === 'Melanjutkan Studi'
                        ? `<strong>Melanjutkan Studi</strong> — ${this.esc(r.studi_jenjang || '')} ${this.esc(r.studi_jurusan || '')} di ${this.esc(r.studi_kampus || '')} (${this.esc(r.studi_lokasi || '-')}, masuk ${this.esc(r.studi_tahun_masuk || '-')})`
                        : this.esc(r.status_pekerjaan || '-')));
            return `
                <tr>
                    <td>${i + 1}</td>
                    <td><strong>${r.tahun_lulus}</strong></td>
                    <td>${this.esc(r.nis || '-')}</td>
                    <td style="text-align:left;"><strong>${this.esc(r.nama_lengkap)}</strong><br><small>${this.esc(r.tempat_lahir || '-')}, ${this.esc(r.tanggal_lahir || '-')}</small></td>
                    <td>${this.esc(r.jenis_kelamin)}</td>
                    <td style="text-align:left;">${this.esc(r.no_wa || '-')}<br><small>${this.esc(r.email || '')}</small></td>
                    <td style="text-align:left;">${this.esc(r.domisili || '-')}</td>
                    <td style="text-align:left;">${this.esc(r.pendidikan_jenjang || '-')} ${this.esc(r.pendidikan_institusi || '')} ${r.pendidikan_tahun_lulus ? '(' + this.esc(r.pendidikan_tahun_lulus) + ')' : ''}</td>
                    <td style="text-align:left;">${karir}</td>
                </tr>
            `;
        }).join('') : '<tr><td colspan="9" style="padding:18px;color:#64748b;">Tidak ada data alumni.</td></tr>';

        const w = window.open('', '_blank', 'width=1180,height=780');
        w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Rekapitulasi Data Alumni — ${this.esc(schoolName)}</title><style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; font-size: 10px; margin: 0; padding: 12px; }
            .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display:flex; justify-content:space-between; align-items:flex-end; }
            .kop h2 { margin: 0; font-size: 15px; text-transform: uppercase; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #cbd5e1; padding: 5px; text-align: center; vertical-align: top; }
            th { background: #f1f5f9 !important; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        </style></head><body>
            <div class="kop">
                <div><h2>${this.esc(schoolName)}</h2><div style="font-weight:700;color:#0f766e;margin-top:2px;">REKAPITULASI DATA ALUMNI — THE ALUMNI</div></div>
                <div style="text-align:right;color:#475569;">Total: <strong>${items.length}</strong> Alumni • Dicetak: ${new Date().toLocaleString('id-ID')}</div>
            </div>
            <table>
                <thead><tr><th>No</th><th>Lulus</th><th>NIS</th><th style="text-align:left;">Nama Lengkap &amp; TTL</th><th>L/P</th><th style="text-align:left;">Kontak</th><th style="text-align:left;">Domisili</th><th style="text-align:left;">Pendidikan Terakhir</th><th style="text-align:left;">Status Pekerjaan / Wirausaha</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
            </table>
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
        w.document.close();
    }
};

document.addEventListener('DOMContentLoaded', () => TheAlumni.init());
