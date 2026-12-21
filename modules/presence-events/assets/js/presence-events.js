/**
 * Presence Events (THE EVENTS) — Admin SPA Application
 */
const PresenceEvents = {
    cfg: window.PE_CONFIG || {},
    state: {
        route: 'dashboard',
        events: [],
        panitia: [],
        participants: [],
        participantUnits: [],
        selectedParticipantIds: new Set(),
        selectedEventId: 0,
        undanganSubTab: 'events',
        invitations: [],
        selectedInvitationIds: new Set(),
        invitationUnits: [],
        reportData: null,
        html5Qr: null,
        liveTimer: null,
        lastScanLock: false
    },

    init() {
        if (window.ModuleRBAC) {
            ModuleRBAC.init({
                moduleKey: 'presence-events',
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
            try { this.stopScanner(); } catch (e) {}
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

    toast(msg, type = 'info') {
        const root = document.getElementById('peToastRoot');
        if (!root) return;
        const el = document.createElement('div');
        el.className = 'pe-toast ' + type;
        el.textContent = msg;
        root.appendChild(el);
        setTimeout(() => el.remove(), 3600);
    },

    api(endpoint, opts = {}) {
        const method = opts.method || 'GET';
        const headers = { 'Authorization': 'Bearer ' + (this.cfg.token || '') };
        const fetchOpts = { method, headers };
        if (opts.data !== undefined && method !== 'GET') {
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
        const initials = name.split(' ').map(s => s[0]).join('').substring(0, 2).toUpperCase();
        $('#sidebarAvatar').text(initials);
        $('#sidebarUserName').text(name);
        $('#sidebarUserRole').text((u.role || 'user').toUpperCase());
    },

    renderSidebar() {
        const items = [
            { group: 'Utama', key: 'dashboard', label: 'Dashboard', icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>' },
            { group: 'Kelola Data', key: 'panitia', label: 'Akun Panitia', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
            { group: 'Kelola Data', key: 'peserta', label: 'Peserta Kegiatan', icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>' },
            { group: 'Kelola Data', key: 'undangan', label: 'Undangan & QR Code', icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M18 18h3v3h-3z"/>' },
            { group: 'Presensi', key: 'scanner', label: 'Pemindaian QR', icon: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/>' },
            { group: 'Presensi', key: 'live', label: 'Rekap Kehadiran Live', icon: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>' },
            { group: 'Laporan', key: 'report', label: 'Report & Download', icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>' },
            { group: 'Pengaturan Modul', key: 'access', label: 'Akses Modul', icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' }
        ];

        const grouped = {};
        items.forEach(it => {
            if (!this.canView(it.key)) return;
            if (!grouped[it.group]) grouped[it.group] = [];
            grouped[it.group].push(it);
        });

        let html = '';
        Object.entries(grouped).forEach(([grp, list]) => {
            html += `<div class="sp-nav-group"><div class="sp-nav-label">${grp}</div>`;
            list.forEach(it => {
                html += `
                    <button type="button" class="sp-nav-item" data-route="${it.key}" onclick="PresenceEvents.navigate('${it.key}')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">${it.icon}</svg>
                        <span>${it.label}</span>
                    </button>
                `;
            });
            html += `</div>`;
        });
        $('#sidebarNav').html(html);
    },

    bindGlobalEvents() {
        $('#menuToggle, #sidebarOverlay').on('click', () => {
            $('#peSidebar').toggleClass('open');
            $('#sidebarOverlay').toggleClass('show');
        });
        window.addEventListener('hashchange', () => {
            const r = this.getRouteFromHash();
            if (r !== this.state.route) this.navigate(r, false);
        });
    },

    getRouteFromHash() {
        const h = (location.hash || '').replace(/^#\/?/, '').split('/')[0];
        return h || 'dashboard';
    },

    stopBackgroundWorkers() {
        if (this.state.liveTimer) {
            clearInterval(this.state.liveTimer);
            this.state.liveTimer = null;
        }
        if (this.state.scanAttTimer) {
            clearInterval(this.state.scanAttTimer);
            this.state.scanAttTimer = null;
        }
        if (this.state.popupAutoCloseTimer) {
            clearTimeout(this.state.popupAutoCloseTimer);
            this.state.popupAutoCloseTimer = null;
        }
        if (this.state.html5Qr) {
            try { this.state.html5Qr.stop().catch(() => {}); } catch (e) {}
            this.state.html5Qr = null;
        }
        this.exitAdminCameraFullscreen();
    },

    navigate(route, updateHash = true) {
        if (!this.canView(route)) route = 'dashboard';
        this.stopBackgroundWorkers();
        this.state.route = route;
        if (updateHash) location.hash = '#/' + route;

        $('.sp-nav-item').removeClass('active');
        $(`.sp-nav-item[data-route="${route}"]`).addClass('active');
        $('#peSidebar').removeClass('open');
        $('#sidebarOverlay').removeClass('show');

        const titles = {
            dashboard: ['Dashboard', 'Ringkasan aktivitas Presence Events (THE EVENTS)'],
            panitia: ['Akun Panitia', 'Kelola username & password panitia untuk pemindaian QR'],
            peserta: ['Data Peserta', 'Import Excel (.xlsx/.xls), auto-generate akun per kode unit & bulk delete'],
            undangan: ['Undangan & QR Code', 'Input data acara, generate QR Code undangan & download per unit'],
            scanner: ['Pemindaian QR', 'Scan QR undangan dengan kamera HP atau scanner USB'],
            live: ['Rekapitulasi Kehadiran Live', 'Monitoring kehadiran peserta per unit secara real-time'],
            report: ['Report & Download', 'Rekapitulasi undangan per unit & kehadiran per orang'],
            access: ['Akses Modul', 'Pengaturan hak akses View & Edit untuk Presence Events']
        };
        const t = titles[route] || ['Presence Events', ''];
        $('#pageTitle').text(t[0]);
        $('#pageSubtitle').text(t[1]);

        const $main = $('#mainContent');
        switch (route) {
            case 'dashboard': this.renderDashboard($main); break;
            case 'panitia': this.renderPanitia($main); break;
            case 'peserta': this.renderPeserta($main); break;
            case 'undangan': this.renderUndangan($main); break;
            case 'scanner': this.renderScanner($main); break;
            case 'live': this.renderLivePreview($main); break;
            case 'report': this.renderReport($main); break;
            case 'access': this.renderAccess($main); break;
        }
    },

    fullUrl(rel) {
        return new URL(rel, window.location.href).href;
    },

    copyText(text, label = 'Link') {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text).then(() => this.toast(label + ' berhasil disalin!', 'success'));
        } else {
            prompt('Salin link berikut:', text);
        }
    },

    openModal(title, bodyHtml, footHtml = '', sizeClass = '') {
        $('#peModalRoot').html(`
            <div class="pe-modal-overlay" id="peModalOverlay">
                <div class="pe-modal ${sizeClass}">
                    <div class="pe-modal-head">
                        <h3>${title}</h3>
                        <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">✕</button>
                    </div>
                    <div class="pe-modal-body">${bodyHtml}</div>
                    ${footHtml ? `<div class="pe-modal-foot">${footHtml}</div>` : ''}
                </div>
            </div>
        `);
        $('#peModalOverlay').on('click', (e) => {
            if (e.target.id === 'peModalOverlay') this.closeModal();
        });
    },

    closeModal() {
        if (this.state.popupAutoCloseTimer) {
            clearTimeout(this.state.popupAutoCloseTimer);
            this.state.popupAutoCloseTimer = null;
        }
        $('#peModalRoot').empty();
        if (this.state.lastScanLock) {
            setTimeout(() => { this.state.lastScanLock = false; }, 350);
        }
    },

    // ==================== 1. DASHBOARD ====================
    async renderDashboard($main) {
        $main.html('<div class="pe-card"><div class="pe-card-body">Memuat ringkasan...</div></div>');
        const res = await this.api('admin.php?action=dashboard');
        if (!res.success) {
            $main.html(`<div class="pe-card"><div class="pe-card-body" style="color:#dc2626;">${this.esc(res.message)}</div></div>`);
            return;
        }
        const st = res.data.stats || {};
        const events = res.data.events || [];
        const checkins = res.data.latest_checkins || [];
        this.state.events = events;

        const panitiaUrl = this.fullUrl('panitia.php');
        const pesertaUrl = this.fullUrl('peserta.php');
        const liveUrl = this.fullUrl('live.php');

        $main.html(`
            <div class="pe-kpi-grid">
                <div class="pe-kpi"><div class="pe-kpi-label">Total Acara</div><div class="pe-kpi-value">${st.events || 0}</div></div>
                <div class="pe-kpi"><div class="pe-kpi-label">Total Peserta</div><div class="pe-kpi-value" style="color:#4F46E5;">${st.participants || 0}</div></div>
                <div class="pe-kpi"><div class="pe-kpi-label">Akun Panitia Aktif</div><div class="pe-kpi-value" style="color:#0284c7;">${st.panitia || 0}</div></div>
                <div class="pe-kpi"><div class="pe-kpi-label">Undangan QR Terbit</div><div class="pe-kpi-value" style="color:#d97706;">${st.invitations || 0}</div></div>
                <div class="pe-kpi"><div class="pe-kpi-label">Total Hadir</div><div class="pe-kpi-value" style="color:#16a34a;">${st.attended || 0}</div></div>
            </div>

            <div class="pe-portal-grid">
                <div class="pe-portal-card">
                    <div>
                        <div style="font-weight:800;font-size:0.98rem;color:#0f172a;">📱 Login Panitia (Pemindaian)</div>
                        <div style="font-size:0.8rem;color:#64748b;margin-top:4px;">Halaman khusus panitia untuk scan QR via kamera HP / scanner USB &amp; pantau rekap kehadiran.</div>
                    </div>
                    <div style="display:flex;gap:8px;">
                        <a href="${panitiaUrl}" target="_blank" class="btn btn-sm btn-primary" style="text-decoration:none;">Buka Portal</a>
                        <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.copyText('${panitiaUrl}', 'Link Panitia')">Salin Link</button>
                    </div>
                </div>
                <div class="pe-portal-card">
                    <div>
                        <div style="font-weight:800;font-size:0.98rem;color:#0f172a;">🎫 Login Peserta Kegiatan</div>
                        <div style="font-size:0.8rem;color:#64748b;margin-top:4px;">Peserta login memakai username &amp; password (misal YYS01) untuk melihat &amp; menyimpan QR Undangan.</div>
                    </div>
                    <div style="display:flex;gap:8px;">
                        <a href="${pesertaUrl}" target="_blank" class="btn btn-sm btn-primary" style="text-decoration:none;">Buka Portal</a>
                        <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.copyText('${pesertaUrl}', 'Link Peserta')">Salin Link</button>
                    </div>
                </div>
                <div class="pe-portal-card">
                    <div>
                        <div style="font-weight:800;font-size:0.98rem;color:#0f172a;">📺 Layar Rekap Real-Time (Fullscreen)</div>
                        <div style="font-size:0.8rem;color:#64748b;margin-top:4px;">Tampilkan di TV / proyektor acara untuk memantau pergerakan jumlah hadir per unit secara real-time.</div>
                    </div>
                    <div style="display:flex;gap:8px;">
                        <a href="${liveUrl}" target="_blank" class="btn btn-sm" style="background:#0f172a;color:#fff;text-decoration:none;">Buka Layar Fullscreen</a>
                        <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.copyText('${liveUrl}', 'Link Layar Live')">Salin Link</button>
                    </div>
                </div>
            </div>

            <div class="pe-card">
                <div class="pe-card-header">
                    <h3>Daftar Acara Terbaru</h3>
                    <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.navigate('undangan')">Kelola Acara &amp; QR</button>
                </div>
                <div class="pe-table-wrap">
                    <table class="pe-table">
                        <thead><tr><th>Nama Acara</th><th>Penyelenggara</th><th>Tanggal &amp; Jam</th><th>Tempat</th><th style="text-align:center;">Hadir / Undangan</th><th style="text-align:right;">Aksi</th></tr></thead>
                        <tbody>
                            ${events.length ? events.map(e => `
                                <tr>
                                    <td style="font-weight:700;color:#0f172a;">${this.esc(e.nama_acara)}</td>
                                    <td>${this.esc(e.penyelenggara)}</td>
                                    <td>${this.esc(e.tanggal)} ${e.jam ? `<br><small style="color:#64748b;">${this.esc(e.jam)}</small>` : ''}</td>
                                    <td>${this.esc(e.tempat || '-')}</td>
                                    <td style="text-align:center;"><span class="pe-badge pe-badge-success">${e.total_hadir} / ${e.total_undangan}</span></td>
                                    <td style="text-align:right;white-space:nowrap;">
                                        <a href="live.php?event_id=${e.id}" target="_blank" class="btn btn-xs btn-ghost" style="text-decoration:none;">📺 Live</a>
                                        <button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.state.selectedEventId=${e.id};PresenceEvents.navigate('report')">📊 Report</button>
                                    </td>
                                </tr>
                            `).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Belum ada acara. Tambahkan di menu Undangan &amp; QR Code.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="pe-card">
                <div class="pe-card-header"><h3>Presensi Masuk Terbaru</h3></div>
                <div class="pe-table-wrap">
                    <table class="pe-table">
                        <thead><tr><th>Waktu</th><th>Nama Peserta</th><th>Jabatan</th><th>Unit</th><th>Acara</th><th>Panitia</th></tr></thead>
                        <tbody>
                            ${checkins.length ? checkins.map(c => `
                                <tr>
                                    <td style="white-space:nowrap;font-weight:700;color:#15803d;">${this.esc((c.attended_at || '').substring(11, 19) || c.attended_at)}</td>
                                    <td style="font-weight:700;">${this.esc(c.nama)}</td>
                                    <td>${this.esc(c.jabatan || '-')}</td>
                                    <td>${this.esc(c.asal_unit || c.kode_unit)}</td>
                                    <td>${this.esc(c.nama_acara)}</td>
                                    <td>${this.esc(c.scanned_by_name || '-')}</td>
                                </tr>
                            `).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Belum ada tamu yang melakukan presensi.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `);
    },

    // ==================== 2. AKUN PANITIA ====================
    async renderPanitia($main) {
        $main.html('<div class="pe-card"><div class="pe-card-body">Memuat akun panitia...</div></div>');
        const res = await this.api('admin.php?action=panitia_list');
        const list = res.success ? (res.data || []) : [];
        this.state.panitia = list;
        const canEdit = this.canEdit('panitia');
        const panitiaUrl = this.fullUrl('panitia.php');

        $main.html(`
            <div class="pe-card">
                <div class="pe-card-header">
                    <div>
                        <h3>Akun Login Panitia (Pemindaian QR)</h3>
                        <div style="font-size:0.78rem;color:#64748b;margin-top:2px;">Link Login Panitia: <a href="${panitiaUrl}" target="_blank" style="color:#4F46E5;font-weight:700;">${panitiaUrl}</a></div>
                    </div>
                    <div class="pe-toolbar-group">
                        <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.copyText('${panitiaUrl}', 'Link Panitia')">📋 Salin Link</button>
                        ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.showPanitiaModal()">+ Buat Akun Panitia</button>` : ''}
                    </div>
                </div>
                <div class="pe-table-wrap">
                    <table class="pe-table">
                        <thead><tr><th>No</th><th>Nama Panitia</th><th>Username</th><th>Status</th><th>Dibuat</th><th style="text-align:right;">Aksi</th></tr></thead>
                        <tbody>
                            ${list.length ? list.map((p, i) => `
                                <tr>
                                    <td>${i + 1}</td>
                                    <td style="font-weight:700;">${this.esc(p.nama)}</td>
                                    <td><code>${this.esc(p.username)}</code></td>
                                    <td><span class="pe-badge ${Number(p.status) ? 'pe-badge-success' : 'pe-badge-danger'}">${Number(p.status) ? 'Aktif' : 'Nonaktif'}</span></td>
                                    <td style="font-size:0.78rem;color:#64748b;">${this.esc(p.created_at || '')}</td>
                                    <td style="text-align:right;white-space:nowrap;">
                                        ${canEdit ? `
                                            <button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.editPanitiaById(${p.id})">✏️ Edit</button>
                                            <button type="button" class="btn btn-xs btn-ghost" style="color:#dc2626;" onclick="PresenceEvents.deletePanitiaById(${p.id})">🗑️ Hapus</button>
                                        ` : '-'}
                                    </td>
                                </tr>
                            `).join('') : '<tr><td colspan="6" style="text-align:center;padding:28px;color:#64748b;">Belum ada akun panitia. Klik "+ Buat Akun Panitia".</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `);
    },

    showPanitiaModal(item = null) {
        const isEdit = !!item;
        this.openModal(
            isEdit ? 'Edit Akun Panitia' : 'Buat Akun Panitia',
            `
                <div style="display:grid;gap:12px;">
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Nama Panitia *</label>
                        <input id="pNama" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.nama || '')}" placeholder="Contoh: Panitia Meja 1">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Username *</label>
                        <input id="pUser" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.username || '')}" placeholder="Contoh: panitia1">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Password ${isEdit ? '(kosongkan jika tidak diubah)' : '*'}</label>
                        <input id="pPass" type="text" class="pe-input" style="width:100%;box-sizing:border-box;" placeholder="${isEdit ? 'Isi untuk ganti password...' : 'Masukkan password'}">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Status</label>
                        <select id="pStatus" class="pe-select" style="width:100%;">
                            <option value="1" ${!item || Number(item.status) === 1 ? 'selected' : ''}>Aktif</option>
                            <option value="0" ${item && Number(item.status) === 0 ? 'selected' : ''}>Nonaktif</option>
                        </select>
                    </div>
                </div>
            `,
            `
                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">Batal</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.savePanitia(${item ? item.id : 0})">Simpan</button>
            `
        );
    },

    async savePanitia(id) {
        const payload = {
            id: id || undefined,
            nama: ($('#pNama').val() || '').trim(),
            username: ($('#pUser').val() || '').trim(),
            password: ($('#pPass').val() || '').trim(),
            status: Number($('#pStatus').val())
        };
        const res = await this.api(`admin.php?action=${id ? 'panitia_update' : 'panitia_create'}`, { method: 'POST', data: payload });
        if (res.success) {
            this.closeModal();
            this.toast(res.message, 'success');
            this.renderPanitia($('#mainContent'));
        } else {
            this.toast(res.message || 'Gagal menyimpan.', 'error');
        }
    },

    async deletePanitia(id, nama) {
        if (!confirm(`Hapus akun panitia "${nama}"?`)) return;
        const res = await this.api('admin.php?action=panitia_delete', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.renderPanitia($('#mainContent'));
        } else {
            this.toast(res.message || 'Gagal menghapus.', 'error');
        }
    },

    // ==================== 3. DATA PESERTA (EXCEL IMPORT, AUTO CRED, BULK DELETE, EXPORT PER UNIT) ====================
    async renderPeserta($main) {
        this.state.selectedParticipantIds.clear();
        const canEdit = this.canEdit('peserta');

        $main.html(`
            <div class="pe-card">
                <div class="pe-card-header">
                    <div>
                        <h3>Daftar Peserta Kegiatan</h3>
                        <div style="font-size:0.78rem;color:#64748b;margin-top:2px;">Username &amp; Password otomatis dibuat sama sesuai Kode Unit (contoh: <code>YYS01</code>).</div>
                    </div>
                    <div class="pe-toolbar-group">
                        ${canEdit ? `
                            <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.downloadPesertaTemplate()">📄 Template Excel (.xlsx)</button>
                            <button type="button" class="btn btn-sm" style="background:#0284c7;color:#fff;border:none;" onclick="PresenceEvents.showImportExcelModal()">📥 Import Excel (.xlsx)</button>
                            <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.showPesertaModal()">+ Tambah Peserta</button>
                        ` : ''}
                    </div>
                </div>
                <div class="pe-card-body">
                    <div class="pe-toolbar">
                        <div class="pe-toolbar-group">
                            <select id="pesertaUnitFilter" class="pe-select" onchange="PresenceEvents.loadPesertaTable()">
                                <option value="">Semua Unit</option>
                            </select>
                            <select id="pesertaJkFilter" class="pe-select" onchange="PresenceEvents.loadPesertaTable()">
                                <option value="">Semua JK</option>
                                <option value="L">Laki-laki (L)</option>
                                <option value="P">Perempuan (P)</option>
                                <option value="EMPTY">Belum Diisi</option>
                            </select>
                            <input id="pesertaSearch" class="pe-input" placeholder="Cari nama / jabatan / unit / username..." oninput="PresenceEvents._debouncedPesertaLoad()">
                        </div>
                        <div class="pe-toolbar-group">
                            <button type="button" class="btn btn-sm" style="background:#16a34a;color:#fff;border:none;" onclick="PresenceEvents.downloadCredentialsPerUnit()">⬇️ Download Akun (Excel) per Unit</button>
                            ${canEdit ? `<button type="button" id="btnBulkDeletePeserta" class="btn btn-sm" style="background:#dc2626;color:#fff;border:none;display:none;" onclick="PresenceEvents.bulkDeletePeserta()">🗑️ Hapus Terpilih (<span id="bulkDelCount">0</span>)</button>` : ''}
                        </div>
                    </div>
                    <div id="pesertaTableWrap" class="pe-table-wrap">Memuat peserta...</div>
                </div>
            </div>
        `);

        await this.loadPesertaTable(true);
    },

    _pesertaDebounce: null,
    _debouncedPesertaLoad() {
        clearTimeout(this._pesertaDebounce);
        this._pesertaDebounce = setTimeout(() => this.loadPesertaTable(false), 250);
    },

    async loadPesertaTable(refreshUnits = false) {
        const unit = ($('#pesertaUnitFilter').val() || '').trim();
        const jk = ($('#pesertaJkFilter').val() || '').trim();
        const q = ($('#pesertaSearch').val() || '').trim();
        const qs = new URLSearchParams({ action: 'peserta_list' });
        if (unit) qs.set('unit', unit);
        if (jk) qs.set('jk', jk);
        if (q) qs.set('q', q);

        const res = await this.api('admin.php?' + qs.toString());
        if (!res.success) return;

        const items = res.data.items || [];
        const units = res.data.units || [];
        this.state.participants = items;
        this.state.participantUnits = units;
        this.state.selectedParticipantIds.clear();
        this._syncBulkDeleteBtn();

        if (refreshUnits) {
            const curVal = $('#pesertaUnitFilter').val() || '';
            const opts = ['<option value="">Semua Unit</option>'].concat(
                units.map(u => `<option value="${this.esc(u.asal_unit)}" ${u.asal_unit === curVal ? 'selected' : ''}>${this.esc(u.asal_unit)} (${this.esc(u.kode_unit)} — ${u.total})</option>`)
            );
            $('#pesertaUnitFilter').html(opts.join(''));
        }

        const canEdit = this.canEdit('peserta');
        const rows = items.length ? items.map((p, idx) => `
            <tr>
                ${canEdit ? `<td style="width:36px;text-align:center;"><input type="checkbox" class="pe-chk-part" value="${p.id}" onchange="PresenceEvents._toggleParticipantChk(${p.id}, this.checked)"></td>` : ''}
                <td>${idx + 1}</td>
                <td style="font-weight:700;color:#0f172a;">${this.esc(p.nama)}</td>
                <td style="text-align:center;">${p.jenis_kelamin === 'L' ? '<span class="pe-badge pe-badge-info">L</span>' : (p.jenis_kelamin === 'P' ? '<span class="pe-badge" style="background:#fce7f3;color:#be185d;">P</span>' : '<span style="color:#94a3b8;">-</span>')}</td>
                <td>${this.esc(p.jabatan || '-')}</td>
                <td>${this.esc(p.asal_unit || '-')}</td>
                <td><span class="pe-badge pe-badge-info">${this.esc(p.kode_unit)}</span></td>
                <td>${this.esc(p.berlaku_untuk || '1 Undangan')}</td>
                <td><code>${this.esc(p.username)}</code></td>
                <td><code>${this.esc(p.password_plain)}</code></td>
                <td style="text-align:right;white-space:nowrap;">
                    ${canEdit ? `
                        <button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.editPesertaById(${p.id})">✏️ Edit</button>
                        <button type="button" class="btn btn-xs btn-ghost" style="color:#dc2626;" onclick="PresenceEvents.deletePesertaById(${p.id})">🗑️ Hapus</button>
                    ` : '-'}
                </td>
            </tr>
        `).join('') : `<tr><td colspan="${canEdit ? 11 : 10}" style="text-align:center;padding:30px;color:#64748b;">Belum ada data peserta. Gunakan <strong>Import Excel (.xlsx)</strong> atau <strong>+ Tambah Peserta</strong>.</td></tr>`;

        $('#pesertaTableWrap').html(`
            <table class="pe-table">
                <thead>
                    <tr>
                        ${canEdit ? `<th style="width:36px;text-align:center;"><input type="checkbox" id="chkAllPeserta" onchange="PresenceEvents._toggleAllParticipants(this.checked)"></th>` : ''}
                        <th>No</th>
                        <th>Nama</th>
                        <th style="text-align:center;">L/P</th>
                        <th>Jabatan</th>
                        <th>Asal Unit</th>
                        <th>Kode Unit</th>
                        <th>Berlaku Untuk</th>
                        <th>Username</th>
                        <th>Password</th>
                        <th style="text-align:right;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    _toggleParticipantChk(id, checked) {
        if (checked) this.state.selectedParticipantIds.add(Number(id));
        else this.state.selectedParticipantIds.delete(Number(id));
        this._syncBulkDeleteBtn();
    },

    _toggleAllParticipants(checked) {
        this.state.selectedParticipantIds.clear();
        document.querySelectorAll('.pe-chk-part').forEach(cb => {
            cb.checked = checked;
            if (checked) this.state.selectedParticipantIds.add(Number(cb.value));
        });
        this._syncBulkDeleteBtn();
    },

    _syncBulkDeleteBtn() {
        const cnt = this.state.selectedParticipantIds.size;
        $('#bulkDelCount').text(cnt);
        $('#btnBulkDeletePeserta').toggle(cnt > 0);
    },

    async bulkDeletePeserta() {
        const ids = Array.from(this.state.selectedParticipantIds);
        if (!ids.length) return;
        if (!confirm(`Hapus ${ids.length} peserta terpilih beserta undangan QR-nya?`)) return;
        const res = await this.api('admin.php?action=peserta_bulk_delete', { method: 'POST', data: { ids } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.loadPesertaTable(true);
        } else {
            this.toast(res.message || 'Gagal hapus massal.', 'error');
        }
    },

    showPesertaModal(item = null) {
        const isEdit = !!item;
        this.openModal(
            isEdit ? 'Edit Data Peserta' : 'Tambah Peserta Kegiatan',
            `
                <div style="display:grid;gap:12px;">
                    <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:10px;">
                        <div>
                            <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Nama Peserta *</label>
                            <input id="psNama" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.nama || '')}" placeholder="Contoh: SHOBAHUL HOIR, S.Pd., M.Pd.">
                        </div>
                        <div>
                            <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Jenis Kelamin</label>
                            <select id="psJk" class="pe-select" style="width:100%;box-sizing:border-box;">
                                <option value="" ${!item?.jenis_kelamin ? 'selected' : ''}>- Pilih -</option>
                                <option value="L" ${item?.jenis_kelamin === 'L' ? 'selected' : ''}>Laki-laki (L)</option>
                                <option value="P" ${item?.jenis_kelamin === 'P' ? 'selected' : ''}>Perempuan (P)</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Jabatan</label>
                        <input id="psJabatan" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.jabatan || '')}" placeholder="Contoh: Wakil Kepala Sekolah Sarana dan Prasarana">
                    </div>
                    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:10px;">
                        <div>
                            <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Asal Unit *</label>
                            <input id="psUnit" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.asal_unit || '')}" placeholder="Contoh: SMA Wachid Hasyim 1 Surabaya">
                        </div>
                        <div>
                            <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Kode Unit *</label>
                            <input id="psKode" class="pe-input" style="width:100%;box-sizing:border-box;text-transform:uppercase;" value="${this.esc(item?.kode_unit || '')}" placeholder="YYS / SMA / SMK / SMP / SD / RT-RW">
                        </div>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Berlaku Untuk</label>
                        <input id="psBerlaku" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.berlaku_untuk || '1 Undangan')}" placeholder="Contoh: 1 Undangan / 2 Orang">
                        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                            <button type="button" class="btn btn-xs btn-ghost" onclick="$('#psBerlaku').val('1 Undangan')">1 Undangan (1× scan)</button>
                            <button type="button" class="btn btn-xs btn-ghost" onclick="$('#psBerlaku').val('2 Orang')">2 Orang (2× scan)</button>
                            <button type="button" class="btn btn-xs btn-ghost" onclick="$('#psBerlaku').val('3 Orang')">3 Orang (3× scan)</button>
                            <button type="button" class="btn btn-xs btn-ghost" onclick="$('#psBerlaku').val('Suami Istri (2 Orang)')">Suami Istri (2× scan)</button>
                        </div>
                        <small style="display:block;margin-top:4px;color:#64748b;font-size:0.74rem;">Jika berlaku <strong>2 Orang</strong> (atau lebih), QR Code yang sama otomatis dapat dipindai sebanyak kuota orang tersebut.</small>
                    </div>
                    <div style="background:#f8fafc;border-radius:10px;padding:10px 12px;font-size:0.78rem;color:#475569;">
                        Username &amp; Password tergenerate otomatis sesuai Kode Unit (contoh: <strong>YYS01</strong>). Username dan password dibuat sama.
                    </div>
                </div>
            `,
            `
                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">Batal</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.savePeserta(${item ? item.id : 0})">Simpan</button>
            `
        );
    },

    async savePeserta(id) {
        const payload = {
            id: id || undefined,
            nama: ($('#psNama').val() || '').trim(),
            jenis_kelamin: ($('#psJk').val() || '').trim(),
            jabatan: ($('#psJabatan').val() || '').trim(),
            asal_unit: ($('#psUnit').val() || '').trim(),
            kode_unit: ($('#psKode').val() || '').trim(),
            berlaku_untuk: ($('#psBerlaku').val() || '').trim() || '1 Undangan'
        };
        if (!payload.nama || !payload.kode_unit) {
            this.toast('Nama dan Kode Unit wajib diisi.', 'warning');
            return;
        }
        const res = await this.api(`admin.php?action=${id ? 'peserta_update' : 'peserta_create'}`, { method: 'POST', data: payload });
        if (res.success) {
            this.closeModal();
            this.toast(res.message, 'success');
            this.loadPesertaTable(true);
        } else {
            this.toast(res.message || 'Gagal menyimpan peserta.', 'error');
        }
    },

    async deletePeserta(id, nama) {
        if (!confirm(`Hapus peserta "${nama}"?`)) return;
        const res = await this.api('admin.php?action=peserta_delete', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.loadPesertaTable(true);
        } else {
            this.toast(res.message || 'Gagal menghapus peserta.', 'error');
        }
    },

    downloadPesertaTemplate() {
        if (typeof XLSX === 'undefined') {
            this.toast('Library Excel (XLSX) belum termuat.', 'error');
            return;
        }
        const rows = [
            ['Nama', 'Jenis Kelamin', 'Jabatan', 'Asal Unit', 'Kode Unit', 'Berlaku Untuk'],
            ['H. Ahmad Fauzi', 'L', 'Ketua Pengurus', 'PENGURUS YAYASAN', 'YYS', '1 Undangan'],
            ['SHOBAHUL HOIR, S.Pd., M.Pd.', 'L', 'Wakil Kepala Sekolah Sarana dan Prasarana', 'SMA Wachid Hasyim 1 Surabaya', 'SMA', '1 Undangan'],
            ['Budi Santoso', 'L', 'Guru', 'SMP Wachid Hasyim 1 Surabaya', 'SMP', '1 Undangan'],
            ['Siti Aminah', 'P', 'Ketua RT 02', 'RT / RW / WARGA', 'RT-RW', '2 Orang']
        ];
        const ws = XLSX.utils.aoa_to_sheet(rows);
        ws['!cols'] = [{ wch: 30 }, { wch: 15 }, { wch: 34 }, { wch: 32 }, { wch: 14 }, { wch: 18 }];
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Template_Peserta');
        XLSX.writeFile(wb, 'Template_Import_Peserta_Events.xlsx');
    },

    showImportExcelModal() {
        this._importParsedRows = [];
        this.openModal(
            'Import Peserta dari File Excel (.xlsx / .xls)',
            `
                <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 14px;font-size:0.8rem;color:#1e3a8a;margin-bottom:14px;">
                    <strong>Ketentuan Import Excel (BUKAN CSV):</strong><br>
                    • Format file wajib <strong>.xlsx</strong> atau <strong>.xls</strong> (file .csv ditolak).<br>
                    • Kolom header: <code>Nama</code>, <code>Jenis Kelamin</code> (L/P), <code>Jabatan</code>, <code>Asal Unit</code>, <code>Kode Unit</code>, <code>Berlaku Untuk</code>.<br>
                    • <strong>Username &amp; Password</strong> otomatis dibuat sama sesuai <code>Kode Unit</code> (contoh: <code>YYS01</code>, <code>SMA01</code>).
                </div>
                <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;">
                    <input type="file" id="peExcelInput" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" class="pe-input" style="flex:1;" onchange="PresenceEvents._handleExcelFileSelect(this)">
                    <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.downloadPesertaTemplate()">📄 Download Template</button>
                </div>
                <div id="peImportPreview" style="font-size:0.82rem;color:#64748b;">Pilih file Excel (.xlsx / .xls) untuk melihat pratinjau data.</div>
            `,
            `
                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">Batal</button>
                <button type="button" id="btnDoImportExcel" class="btn btn-sm btn-primary" disabled onclick="PresenceEvents.submitImportExcel()">Import Sekarang</button>
            `,
            'lg'
        );
    },

    _handleExcelFileSelect(input) {
        const file = input.files && input.files[0];
        this._importParsedRows = [];
        $('#btnDoImportExcel').prop('disabled', true);
        if (!file) return;

        const nameLower = (file.name || '').toLowerCase();
        if (nameLower.endsWith('.csv') || (!nameLower.endsWith('.xlsx') && !nameLower.endsWith('.xls'))) {
            this.toast('Format file ditolak! Gunakan file Excel (.xlsx / .xls), bukan CSV.', 'error');
            input.value = '';
            $('#peImportPreview').html('<div style="color:#dc2626;font-weight:700;">File harus berformat Excel (.xlsx atau .xls), bukan CSV.</div>');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
                const firstSheet = wb.Sheets[wb.SheetNames[0]];
                const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
                const mapped = [];

                rawRows.forEach(r => {
                    const norm = {};
                    Object.keys(r).forEach(k => {
                        norm[String(k).trim().toLowerCase().replace(/\s+/g, ' ')] = String(r[k] ?? '').trim();
                    });
                    const nama = norm['nama'] || norm['nama peserta'] || norm['nama lengkap'] || '';
                    if (!nama) return;
                    const jenisKelamin = norm['jenis kelamin'] || norm['jk'] || norm['l/p'] || norm['gender'] || norm['sex'] || '';
                    const jabatan = norm['jabatan'] || norm['posisi'] || '';
                    const asalUnit = norm['asal unit'] || norm['unit'] || norm['nama unit'] || '';
                    const kodeUnit = norm['kode unit'] || norm['kode'] || asalUnit.replace(/[^A-Za-z0-9]/g, '').substring(0, 6).toUpperCase() || 'USR';
                    const berlaku = norm['berlaku untuk'] || norm['berlaku'] || norm['berlaku untuk (orang)'] || norm['kuota'] || norm['jumlah orang'] || norm['jumlah undangan'] || norm['jumlah'] || '1 Undangan';
                    mapped.push({ nama, jenis_kelamin: jenisKelamin, jabatan, asal_unit: asalUnit || kodeUnit, kode_unit: kodeUnit, berlaku_untuk: berlaku });
                });

                this._importParsedRows = mapped;
                if (!mapped.length) {
                    $('#peImportPreview').html('<div style="color:#d97706;font-weight:700;">Tidak ditemukan baris data peserta yang valid. Pastikan kolom header bernama "Nama", "Jenis Kelamin", "Jabatan", "Asal Unit", "Kode Unit", "Berlaku Untuk".</div>');
                    return;
                }

                $('#btnDoImportExcel').prop('disabled', false);
                const previewRows = mapped.slice(0, 8).map((m, i) => `
                    <tr><td>${i + 1}</td><td>${this.esc(m.nama)}</td><td>${this.esc(m.jenis_kelamin || '-')}</td><td>${this.esc(m.jabatan)}</td><td>${this.esc(m.asal_unit)}</td><td><strong>${this.esc(m.kode_unit)}</strong></td><td>${this.esc(m.berlaku_untuk)}</td></tr>
                `).join('');
                $('#peImportPreview').html(`
                    <div style="margin-bottom:8px;font-weight:700;color:#15803d;">Ditemukan ${mapped.length} baris peserta siap diimport:</div>
                    <div class="pe-table-wrap"><table class="pe-table"><thead><tr><th>#</th><th>Nama</th><th>JK</th><th>Jabatan</th><th>Asal Unit</th><th>Kode Unit</th><th>Berlaku</th></tr></thead><tbody>${previewRows}</tbody></table></div>
                    ${mapped.length > 8 ? `<div style="margin-top:6px;font-size:0.76rem;color:#64748b;">... dan ${mapped.length - 8} peserta lainnya.</div>` : ''}
                `);
            } catch (err) {
                $('#peImportPreview').html('<div style="color:#dc2626;">Gagal membaca file Excel: ' + this.esc(err.message) + '</div>');
            }
        };
        reader.readAsArrayBuffer(file);
    },

    async submitImportExcel() {
        const rows = this._importParsedRows || [];
        if (!rows.length) return;
        $('#btnDoImportExcel').prop('disabled', true).text('Mengimport...');
        const res = await this.api('admin.php?action=peserta_import_bulk', { method: 'POST', data: { rows } });
        if (res.success) {
            this.closeModal();
            this.toast(res.message, 'success');
            this.loadPesertaTable(true);
        } else {
            this.toast(res.message || 'Gagal import Excel.', 'error');
            $('#btnDoImportExcel').prop('disabled', false).text('Import Sekarang');
        }
    },

    async downloadCredentialsPerUnit() {
        if (typeof XLSX === 'undefined') {
            this.toast('Library Excel (XLSX) belum termuat.', 'error');
            return;
        }
        const selectedUnit = ($('#pesertaUnitFilter').val() || '').trim();
        const qs = new URLSearchParams({ action: 'peserta_list' });
        if (selectedUnit) qs.set('unit', selectedUnit);

        const res = await this.api('admin.php?' + qs.toString());
        if (!res.success || !(res.data.items || []).length) {
            this.toast('Tidak ada data peserta untuk diunduh.', 'warning');
            return;
        }

        const items = res.data.items;
        const wb = XLSX.utils.book_new();
        const grouped = {};
        items.forEach(p => {
            const key = (p.asal_unit || p.kode_unit || 'UMUM').trim();
            if (!grouped[key]) grouped[key] = [];
            grouped[key].push(p);
        });

        Object.entries(grouped).forEach(([unitName, rows]) => {
            const aoa = [
                ['No', 'Nama', 'Jenis Kelamin', 'Jabatan', 'Asal Unit', 'Kode Unit', 'Berlaku Untuk', 'Username', 'Password']
            ];
            rows.forEach((p, i) => {
                aoa.push([i + 1, p.nama, p.jenis_kelamin || '', p.jabatan, p.asal_unit, p.kode_unit, p.berlaku_untuk, p.username, p.password_plain]);
            });
            const ws = XLSX.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [{ wch: 5 }, { wch: 28 }, { wch: 14 }, { wch: 28 }, { wch: 26 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 14 }];
            const safeSheet = unitName.replace(/[\\/*?:[\]]/g, '').substring(0, 28) || 'Unit';
            XLSX.utils.book_append_sheet(wb, ws, safeSheet);
        });

        const fileSuffix = selectedUnit ? selectedUnit.replace(/[^a-zA-Z0-9_-]+/g, '_') : 'Semua_Unit';
        XLSX.writeFile(wb, `Akun_Peserta_${fileSuffix}.xlsx`);
        this.toast('File Excel username & password per unit berhasil diunduh.', 'success');
    },

    // ==================== 4. UNDANGAN (ACARA + QR CODE PER UNIT) ====================
    async renderUndangan($main) {
        $main.html(`
            <div class="pe-tabs">
                <button type="button" class="pe-tab-btn ${this.state.undanganSubTab === 'events' ? 'active' : ''}" onclick="PresenceEvents.state.undanganSubTab='events';PresenceEvents.renderUndangan($('#mainContent'))">📅 Input Data Acara</button>
                <button type="button" class="pe-tab-btn ${this.state.undanganSubTab === 'qr' ? 'active' : ''}" onclick="PresenceEvents.state.undanganSubTab='qr';PresenceEvents.renderUndangan($('#mainContent'))">🔳 Generate &amp; Download QR Undangan</button>
            </div>
            <div id="undanganSubBody"></div>
        `);

        const evRes = await this.api('admin.php?action=event_list');
        this.state.events = evRes.success ? (evRes.data || []) : [];
        if (!this.state.selectedEventId && this.state.events.length) {
            this.state.selectedEventId = Number(this.state.events[0].id);
        }

        if (this.state.undanganSubTab === 'events') {
            this._renderEventsSubTab();
        } else {
            this._renderQrSubTab();
        }
    },

    _renderEventsSubTab() {
        const events = this.state.events || [];
        const canEdit = this.canEdit('undangan');

        $('#undanganSubBody').html(`
            <div class="pe-card">
                <div class="pe-card-header">
                    <h3>Daftar Acara / Kegiatan</h3>
                    ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.showEventModal()">+ Tambah Acara</button>` : ''}
                </div>
                <div class="pe-table-wrap">
                    <table class="pe-table">
                        <thead><tr><th>No</th><th>Nama Acara</th><th>Penyelenggara</th><th>Tanggal</th><th>Jam</th><th>Tempat</th><th style="text-align:center;">Status</th><th style="text-align:center;">QR / Hadir</th><th style="text-align:right;">Aksi</th></tr></thead>
                        <tbody>
                            ${events.length ? events.map((e, i) => {
                                const isActive = Number(e.status ?? 1) === 1;
                                return `
                                <tr style="${isActive ? '' : 'opacity:0.72;background:#f8fafc;'}">
                                    <td>${i + 1}</td>
                                    <td style="font-weight:800;color:#0f172a;">${this.esc(e.nama_acara)}</td>
                                    <td>${this.esc(e.penyelenggara)}</td>
                                    <td style="white-space:nowrap;">${this.esc(e.tanggal)}</td>
                                    <td style="white-space:nowrap;">${this.esc(e.jam || '-')}</td>
                                    <td>${this.esc(e.tempat || '-')}</td>
                                    <td style="text-align:center;white-space:nowrap;">
                                        <span class="pe-badge ${isActive ? 'pe-badge-success' : 'pe-badge-neutral'}">${isActive ? '✅ Aktif' : '⏸️ Non-Aktif'}</span>
                                    </td>
                                    <td style="text-align:center;"><span class="pe-badge pe-badge-info">${e.total_undangan} QR</span> <span class="pe-badge pe-badge-success">${e.total_hadir} Hadir</span></td>
                                    <td style="text-align:right;white-space:nowrap;">
                                        <button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.state.selectedEventId=${e.id};PresenceEvents.state.undanganSubTab='qr';PresenceEvents.renderUndangan($('#mainContent'))">🔳 Kelola QR</button>
                                        ${canEdit ? `
                                            <button type="button" class="btn btn-xs btn-ghost" style="color:${isActive ? '#d97706' : '#059669'};" onclick="PresenceEvents.toggleEventStatus(${e.id}, ${isActive ? 0 : 1})" title="${isActive ? 'Non-Aktifkan acara agar data tetap tersimpan namun tidak tampil di scan aktif' : 'Aktifkan kembali acara'}">${isActive ? '⏸️ Non-Aktifkan' : '▶️ Aktifkan'}</button>
                                            <button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.editEventById(${e.id})">✏️ Edit</button>
                                            <button type="button" class="btn btn-xs btn-ghost" style="color:#dc2626;" onclick="PresenceEvents.deleteEventById(${e.id})">🗑️ Hapus</button>
                                        ` : ''}
                                    </td>
                                </tr>
                            `;
                            }).join('') : '<tr><td colspan="9" style="text-align:center;padding:30px;color:#64748b;">Belum ada data acara. Klik <strong>+ Tambah Acara</strong>.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `);
    },

    showEventModal(item = null) {
        const isEdit = !!item;
        this.openModal(
            isEdit ? 'Edit Data Acara' : 'Tambah Data Acara',
            `
                <div style="display:grid;gap:12px;">
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Nama Acara *</label>
                        <input id="evNama" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.nama_acara || '')}" placeholder="Contoh: HALAL BI HALAL">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Penyelenggara *</label>
                        <input id="evOrg" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.penyelenggara || '')}" placeholder="Contoh: TAMAN PENDIDIKAN WACHID HASYIM 1 SURABAYA">
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                        <div>
                            <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Tanggal *</label>
                            <input id="evTgl" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.tanggal || '')}" placeholder="Contoh: 16 MEI 2027">
                        </div>
                        <div>
                            <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Jam</label>
                            <input id="evJam" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.jam || '')}" placeholder="Contoh: 07:30 - 09:00">
                        </div>
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Tempat</label>
                        <input id="evTempat" class="pe-input" style="width:100%;box-sizing:border-box;" value="${this.esc(item?.tempat || '')}" placeholder="Contoh: GEDUNG SERBAGUNA">
                    </div>
                    <div>
                        <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Status Acara</label>
                        <select id="evStatus" class="pe-select" style="width:100%;box-sizing:border-box;">
                            <option value="1" ${Number(item?.status ?? 1) === 1 ? 'selected' : ''}>✅ Aktif (Tampil di Scan Panitia, Portal Peserta &amp; Live)</option>
                            <option value="0" ${Number(item?.status ?? 1) === 0 ? 'selected' : ''}>⏸️ Non-Aktif / Arsip (Data kehadiran &amp; report tetap tersimpan)</option>
                        </select>
                    </div>
                </div>
            `,
            `
                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">Batal</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.saveEvent(${item ? item.id : 0})">Simpan</button>
            `
        );
    },

    async saveEvent(id) {
        const payload = {
            id: id || undefined,
            nama_acara: ($('#evNama').val() || '').trim(),
            penyelenggara: ($('#evOrg').val() || '').trim(),
            tanggal: ($('#evTgl').val() || '').trim(),
            jam: ($('#evJam').val() || '').trim(),
            tempat: ($('#evTempat').val() || '').trim(),
            status: Number($('#evStatus').val() ?? 1)
        };
        if (!payload.nama_acara || !payload.penyelenggara || !payload.tanggal) {
            this.toast('Nama Acara, Penyelenggara, dan Tanggal wajib diisi.', 'warning');
            return;
        }
        const res = await this.api(`admin.php?action=${id ? 'event_update' : 'event_create'}`, { method: 'POST', data: payload });
        if (res.success) {
            this.closeModal();
            this.toast(res.message, 'success');
            if (!id && res.data?.id) this.state.selectedEventId = Number(res.data.id);
            this.renderUndangan($('#mainContent'));
        } else {
            this.toast(res.message || 'Gagal menyimpan acara.', 'error');
        }
    },

    editPanitiaById(id) {
        const item = (this.state.panitia || []).find(x => Number(x.id) === Number(id));
        if (item) this.showPanitiaModal(item);
    },

    deletePanitiaById(id) {
        const item = (this.state.panitia || []).find(x => Number(x.id) === Number(id));
        if (item) this.deletePanitia(item.id, item.nama);
    },

    editPesertaById(id) {
        const item = (this.state.participants || []).find(x => Number(x.id) === Number(id));
        if (item) this.showPesertaModal(item);
    },

    deletePesertaById(id) {
        const item = (this.state.participants || []).find(x => Number(x.id) === Number(id));
        if (item) this.deletePeserta(item.id, item.nama);
    },

    editEventById(id) {
        const item = (this.state.events || []).find(x => Number(x.id) === Number(id));
        if (item) this.showEventModal(item);
    },

    deleteEventById(id) {
        const item = (this.state.events || []).find(x => Number(x.id) === Number(id));
        if (item) this.deleteEvent(item.id, item.nama_acara);
    },

    previewSingleQrById(id) {
        const item = (this.state.invitations || []).find(x => Number(x.id) === Number(id));
        if (item) this.previewSingleQr(item);
    },

    async toggleEventStatus(id, newStatus) {
        const item = (this.state.events || []).find(x => Number(x.id) === Number(id));
        const nama = item ? item.nama_acara : 'acara ini';
        const msg = newStatus
            ? `Aktifkan kembali acara "${nama}"?`
            : `Non-aktifkan acara "${nama}"? Data QR & kehadiran tetap tersimpan aman untuk arsip/laporan, namun tidak tampil sebagai acara aktif di Portal Panitia & Peserta.`;
        if (!confirm(msg)) return;
        const res = await this.api('admin.php?action=event_toggle_status', { method: 'POST', data: { id, status: newStatus } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.renderUndangan($('#mainContent'));
        } else {
            this.toast(res.message || 'Gagal mengubah status acara.', 'error');
        }
    },

    async deleteEvent(id, nama) {
        if (!confirm(`Hapus acara "${nama}" beserta seluruh undangan QR-nya?`)) return;
        const res = await this.api('admin.php?action=event_delete', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message, 'success');
            if (this.state.selectedEventId === Number(id)) this.state.selectedEventId = 0;
            this.renderUndangan($('#mainContent'));
        } else {
            this.toast(res.message || 'Gagal menghapus acara.', 'error');
        }
    },

    async _renderQrSubTab() {
        const events = this.state.events || [];
        if (!events.length) {
            $('#undanganSubBody').html('<div class="pe-card"><div class="pe-card-body" style="text-align:center;color:#64748b;">Silakan buat Data Acara terlebih dahulu sebelum generate QR Code.</div></div>');
            return;
        }
        const canEdit = this.canEdit('undangan');
        const evOpts = events.map(e => `<option value="${e.id}" ${Number(e.id) === Number(this.state.selectedEventId) ? 'selected' : ''}>${this.esc(e.nama_acara)} (${this.esc(e.tanggal)})</option>`).join('');

        $('#undanganSubBody').html(`
            <div class="pe-card">
                <div class="pe-card-body">
                    <div class="pe-toolbar">
                        <div class="pe-toolbar-group">
                            <select id="qrEventSelect" class="pe-select" onchange="PresenceEvents.state.selectedEventId=Number(this.value);PresenceEvents.loadInvitationsTable(true)">${evOpts}</select>
                            <select id="qrUnitFilter" class="pe-select" onchange="PresenceEvents.loadInvitationsTable(false)"><option value="">Semua Unit</option></select>
                            <input id="qrSearch" class="pe-input" placeholder="Cari peserta / kode QR..." oninput="PresenceEvents.loadInvitationsTable(false)">
                        </div>
                        <div class="pe-toolbar-group">
                            ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.showGenerateQrModal()">🔳 Generate QR Code</button>` : ''}
                            <button type="button" class="btn btn-sm" style="background:#0f172a;color:#fff;border:none;" onclick="PresenceEvents.printQrPerUnit()">🖨️ Download / Cetak QR per Unit</button>
                        </div>
                    </div>
                    <div id="qrInvTableWrap">Memuat undangan QR...</div>
                </div>
            </div>
        `);

        await this.loadInvitationsTable(true);
    },

    async loadInvitationsTable(refreshUnits = false) {
        const eventId = Number($('#qrEventSelect').val() || this.state.selectedEventId || 0);
        if (!eventId) return;
        const unit = ($('#qrUnitFilter').val() || '').trim();
        const q = ($('#qrSearch').val() || '').trim();
        const qs = new URLSearchParams({ action: 'invitation_list', event_id: String(eventId) });
        if (unit) qs.set('unit', unit);
        if (q) qs.set('q', q);

        const res = await this.api('admin.php?' + qs.toString());
        if (!res.success) return;

        const items = res.data.items || [];
        const units = res.data.units || [];
        this.state.invitations = items;
        this.state.selectedInvitationIds = new Set();
        this.state.invitationUnits = units;
        this.state.currentEventObj = res.data.event;

        if (refreshUnits) {
            const cur = $('#qrUnitFilter').val() || '';
            const opts = ['<option value="">Semua Unit (' + items.length + ')</option>'].concat(
                units.map(u => `<option value="${this.esc(u.asal_unit)}" ${u.asal_unit === cur ? 'selected' : ''}>${this.esc(u.asal_unit)} (${u.total})</option>`)
            );
            $('#qrUnitFilter').html(opts.join(''));
        }

        const canEdit = this.canEdit('undangan');
        const rows = items.length ? items.map((inv, idx) => {
            const maxSc = Number(inv.max_scans || 1);
            const cntSc = Number(inv.scan_count || (Number(inv.attended) ? 1 : 0));
            const remSc = Math.max(0, maxSc - cntSc);
            const jam = (inv.attended_at || '').substring(11, 19);
            let statusHtml = '<span class="pe-badge pe-badge-neutral">Belum Hadir</span>';
            if (cntSc > 0) {
                if (maxSc > 1 && remSc > 0) {
                    statusHtml = `<span class="pe-badge" style="background:#fef3c7;color:#b45309;font-weight:700;">✓ ${cntSc}/${maxSc} Org (Sisa ${remSc}×) ${jam}</span>`;
                } else if (maxSc > 1) {
                    statusHtml = `<span class="pe-badge pe-badge-success">✓ Lengkap ${cntSc}/${maxSc} Org ${jam}</span>`;
                } else {
                    statusHtml = `<span class="pe-badge pe-badge-success">✓ Hadir ${jam}</span>`;
                }
            }
            return `
            <tr>
                ${canEdit ? `<td style="width:36px;text-align:center;"><input type="checkbox" class="pe-chk-inv" value="${inv.id}" onchange="PresenceEvents._toggleInvitationChk(${inv.id}, this.checked)"></td>` : ''}
                <td>${idx + 1}</td>
                <td style="font-weight:700;">${this.esc(inv.nama)}<br><small style="color:#64748b;">${this.esc(inv.jabatan || '-')}</small></td>
                <td>${this.esc(inv.asal_unit)} <span class="pe-badge pe-badge-info">${this.esc(inv.kode_unit)}</span></td>
                <td>${this.esc(inv.berlaku_untuk)}${maxSc > 1 ? ` <span style="font-size:0.7rem;font-weight:800;color:#4338ca;background:#eef2ff;padding:1px 6px;border-radius:99px;">${maxSc}× scan</span>` : ''}</td>
                <td><code>${this.esc(inv.username)}</code></td>
                <td><code>${this.esc(inv.qr_token)}</code></td>
                <td style="text-align:center;">${statusHtml}</td>
                <td style="text-align:right;white-space:nowrap;">
                    <button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.previewSingleQrById(${inv.id})">👁️ Lihat QR</button>
                    ${canEdit && cntSc > 0 ? `<button type="button" class="btn btn-xs btn-ghost" onclick="PresenceEvents.resetAttendance(${inv.id})">↺ Reset</button>` : ''}
                    ${canEdit ? `<button type="button" class="btn btn-xs btn-ghost" style="color:#dc2626;" onclick="PresenceEvents.deleteInvitation(${inv.id})">🗑️</button>` : ''}
                </td>
            </tr>
        `;
        }).join('') : `<tr><td colspan="${canEdit ? 9 : 8}" style="text-align:center;padding:30px;color:#64748b;">Belum ada QR Code digenerate untuk acara ini. Klik <strong>🔳 Generate QR Code</strong>.</td></tr>`;

        $('#qrInvTableWrap').html(`
            ${canEdit && items.length ? `
                <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;padding:8px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
                    <div style="font-size:0.8rem;color:#475569;">
                        Total <strong>${items.length}</strong> QR Undangan • <span id="peInvSelInfo" style="font-weight:700;color:#4f46e5;">0 dipilih</span>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" id="btnDelSelectedInv" class="btn btn-xs" style="background:#dc2626;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:700;" onclick="PresenceEvents.deleteSelectedInvitations()" disabled>🗑️ Hapus Terpilih</button>
                        <button type="button" class="btn btn-xs btn-ghost" style="border:1px solid #fca5a5;color:#dc2626;font-weight:700;" onclick="PresenceEvents.deleteAllEventInvitations(${eventId}, ${items.length})">⚠️ Hapus Semua QR (${items.length})</button>
                    </div>
                </div>
            ` : ''}
            <div class="pe-table-wrap">
                <table class="pe-table">
                    <thead><tr>${canEdit ? `<th style="width:36px;text-align:center;"><input type="checkbox" id="chkAllInvitations" onchange="PresenceEvents._toggleAllInvitations(this.checked)" title="Pilih Semua"></th>` : ''}<th>No</th><th>Peserta</th><th>Unit</th><th>Berlaku</th><th>Akun</th><th>Token QR</th><th style="text-align:center;">Status</th><th style="text-align:right;">Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `);
    },

    _toggleAllInvitations(checked) {
        this.state.selectedInvitationIds = new Set();
        document.querySelectorAll('.pe-chk-inv').forEach(cb => {
            cb.checked = checked;
            if (checked) this.state.selectedInvitationIds.add(Number(cb.value));
        });
        this._updateInvSelUI();
    },

    _toggleInvitationChk(id, checked) {
        if (checked) this.state.selectedInvitationIds.add(Number(id));
        else this.state.selectedInvitationIds.delete(Number(id));
        const allCbs = document.querySelectorAll('.pe-chk-inv');
        const chkAll = document.getElementById('chkAllInvitations');
        if (chkAll) chkAll.checked = allCbs.length > 0 && this.state.selectedInvitationIds.size === allCbs.length;
        this._updateInvSelUI();
    },

    _updateInvSelUI() {
        const cnt = this.state.selectedInvitationIds.size;
        const info = document.getElementById('peInvSelInfo');
        const btn = document.getElementById('btnDelSelectedInv');
        if (info) info.textContent = cnt + ' dipilih';
        if (btn) {
            btn.disabled = cnt === 0;
            btn.textContent = cnt > 0 ? `🗑️ Hapus Terpilih (${cnt})` : '🗑️ Hapus Terpilih';
        }
    },

    async deleteSelectedInvitations() {
        const ids = Array.from(this.state.selectedInvitationIds);
        if (!ids.length) return;
        if (!confirm(`Hapus ${ids.length} QR undangan terpilih? Data scan kehadiran untuk QR tersebut juga akan terhapus.`)) return;
        const res = await this.api('admin.php?action=invitation_delete_bulk', { method: 'POST', data: { ids } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.loadInvitationsTable(true);
        } else {
            this.toast(res.message || 'Gagal menghapus QR terpilih.', 'error');
        }
    },

    async deleteAllEventInvitations(eventId, count) {
        const ev = this.state.currentEventObj;
        const label = ev ? ev.nama_acara : 'acara ini';
        if (!confirm(`Hapus SEMUA (${count}) QR undangan pada acara "${label}"?`)) return;
        const res = await this.api('admin.php?action=invitation_delete_bulk', { method: 'POST', data: { event_id: eventId, delete_all: true } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.loadInvitationsTable(true);
        } else {
            this.toast(res.message || 'Gagal menghapus semua QR.', 'error');
        }
    },

    async showGenerateQrModal() {
        const eventId = Number($('#qrEventSelect').val() || this.state.selectedEventId || 0);
        const res = await this.api('admin.php?action=peserta_list');
        const allParts = res.success ? (res.data.items || []) : [];
        const units = res.success ? (res.data.units || []) : [];

        if (!allParts.length) {
            this.toast('Belum ada data peserta. Silakan import/tambah peserta terlebih dahulu.', 'warning');
            return;
        }

        const unitOpts = ['<option value="">-- Semua Unit --</option>'].concat(
            units.map(u => `<option value="${this.esc(u.asal_unit)}">${this.esc(u.asal_unit)} (${u.total})</option>`)
        ).join('');

        this.openModal(
            'Generate QR Code Undangan',
            `
                <div style="margin-bottom:12px;">
                    <label style="display:block;font-size:0.8rem;font-weight:700;margin-bottom:4px;">Mode Pemilihan Peserta</label>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.runGenerateQr(${eventId}, 'all')">⚡ Generate Semua Peserta (${allParts.length})</button>
                    </div>
                </div>
                <div style="border-top:1px solid #e2e8f0;padding-top:12px;">
                    <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap;">
                        <select id="genUnitFilter" class="pe-select" onchange="PresenceEvents._filterGenParticipants()">${unitOpts}</select>
                        <label style="font-size:0.8rem;font-weight:700;cursor:pointer;"><input type="checkbox" id="genChkAll" onchange="PresenceEvents._toggleAllGenParts(this.checked)"> Pilih Semua Tampil</label>
                    </div>
                    <div id="genPartsList" style="max-height:280px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:10px;padding:8px;">
                        ${allParts.map(p => `
                            <label class="gen-part-row" data-unit="${this.esc(p.asal_unit)}" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid #f1f5f9;cursor:pointer;font-size:0.82rem;">
                                <input type="checkbox" class="gen-part-chk" value="${p.id}">
                                <span style="font-weight:700;">${this.esc(p.nama)}</span>
                                <span style="color:#64748b;">(${this.esc(p.asal_unit)} — ${this.esc(p.username)})</span>
                            </label>
                        `).join('')}
                    </div>
                </div>
            `,
            `
                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">Batal</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.runGenerateQr(${eventId}, 'selected')">Generate Peserta Terpilih</button>
            `,
            'lg'
        );
    },

    _filterGenParticipants() {
        const u = ($('#genUnitFilter').val() || '').trim();
        document.querySelectorAll('.gen-part-row').forEach(row => {
            row.style.display = (!u || row.dataset.unit === u) ? 'flex' : 'none';
        });
    },

    _toggleAllGenParts(checked) {
        document.querySelectorAll('.gen-part-row').forEach(row => {
            if (row.style.display !== 'none') {
                const cb = row.querySelector('.gen-part-chk');
                if (cb) cb.checked = checked;
            }
        });
    },

    async runGenerateQr(eventId, mode) {
        const ids = [];
        if (mode === 'selected') {
            document.querySelectorAll('.gen-part-chk:checked').forEach(cb => ids.push(Number(cb.value)));
            if (!ids.length) {
                this.toast('Pilih minimal 1 peserta.', 'warning');
                return;
            }
        }
        const res = await this.api('admin.php?action=invitation_generate', {
            method: 'POST',
            data: { event_id: eventId, mode, participant_ids: ids }
        });
        if (res.success) {
            this.closeModal();
            this.toast(res.message, 'success');
            this.loadInvitationsTable(true);
        } else {
            this.toast(res.message || 'Gagal generate QR.', 'error');
        }
    },

    previewSingleQr(inv) {
        const ev = this.state.currentEventObj || {};
        this.openModal(
            'Kartu Undangan & QR Code',
            `
                <div style="border:2px solid #0f172a;border-radius:14px;padding:20px;text-align:center;">
                    <div style="font-weight:800;font-size:1.05rem;color:#0f172a;">${this.esc(ev.nama_acara || '')}</div>
                    <div style="font-size:0.85rem;font-weight:700;color:#334155;">${this.esc(ev.penyelenggara || '')}</div>
                    <div style="font-size:0.82rem;color:#475569;margin-bottom:12px;">${this.esc(ev.tempat || '')}${ev.tanggal ? ', ' + this.esc(ev.tanggal) : ''}</div>
                    <div style="font-weight:800;font-size:1rem;color:#0f172a;">${this.esc(inv.nama)}</div>
                    <div style="font-size:0.82rem;color:#334155;">${this.esc(inv.jabatan || '')}</div>
                    <div style="font-size:0.82rem;color:#334155;">${this.esc(inv.asal_unit || '')}</div>
                    <div style="font-size:0.82rem;font-weight:700;color:#4F46E5;margin-top:4px;">Berlaku ${this.esc(inv.berlaku_untuk || '1 Undangan')}</div>
                    <div id="singleQrBox" class="pe-qr-box"></div>
                    <div style="font-size:0.75rem;color:#64748b;">Akun Peserta: <code>${this.esc(inv.username)}</code> / <code>${this.esc(inv.password_plain)}</code></div>
                </div>
            `,
            `
                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.closeModal()">Tutup</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.downloadSingleQrPng('${this.esc(inv.username)}_${this.esc(inv.nama).replace(/[^a-zA-Z0-9]/g, '_')}')">⬇️ Download PNG</button>
            `
        );
        setTimeout(() => {
            const box = document.getElementById('singleQrBox');
            if (box && typeof QRCode !== 'undefined') {
                new QRCode(box, { text: inv.qr_token, width: 190, height: 190, correctLevel: QRCode.CorrectLevel.M });
            }
        }, 40);
    },

    downloadSingleQrPng(fileName) {
        const box = document.getElementById('singleQrBox');
        if (!box) return;
        const canvas = box.querySelector('canvas');
        const img = box.querySelector('img');
        const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : '');
        if (!dataUrl) return;
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `QR_${fileName}.png`;
        a.click();
    },

    printQrPerUnit() {
        const items = this.state.invitations || [];
        const ev = this.state.currentEventObj || {};
        if (!items.length) {
            this.toast('Belum ada undangan QR pada filter unit ini.', 'warning');
            return;
        }
        const unitLabel = ($('#qrUnitFilter').val() || 'Semua Unit').trim();
        const w = window.open('', '_blank', 'width=1024,height=780');
        const qrScriptUrl = new URL((this.cfg.baseUrl || '../../') + 'assets/vendor/qrcode.min.js', window.location.href).href;

        const cardsHtml = items.map((inv, idx) => `
            <div class="card">
                <div class="ev-title">${this.esc(ev.nama_acara || '')}</div>
                <div class="ev-org">${this.esc(ev.penyelenggara || '')}</div>
                <div class="ev-meta">${this.esc(ev.tempat || '')}${ev.tanggal ? ', ' + this.esc(ev.tanggal) : ''}${ev.jam ? ' (' + this.esc(ev.jam) + ')' : ''}</div>
                <div class="p-name">${this.esc(inv.nama)}</div>
                <div class="p-sub">${this.esc(inv.jabatan || '')}</div>
                <div class="p-sub">${this.esc(inv.asal_unit || '')}</div>
                <div class="p-valid">Berlaku ${this.esc(inv.berlaku_untuk || '1 Undangan')}</div>
                <div class="qr-slot" id="qr_${idx}" data-token="${this.esc(inv.qr_token)}"></div>
                <div class="qr-foot"><strong>QR Code digunakan untuk absensi saat menghadiri acara</strong><br>Kode: ${this.esc(inv.username)}</div>
            </div>
        `).join('');

        w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Undangan QR - ${this.esc(unitLabel)}</title>
            <style>
                @page { size: A4 portrait; margin: 10mm; }
                body { font-family: Arial, sans-serif; margin: 0; padding: 14px; color: #0f172a; }
                .bar { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:2px solid #0f172a; }
                .grid { display:grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
                .card { border: 1.5px solid #0f172a; border-radius: 10px; padding: 14px 12px; text-align: center; break-inside: avoid; page-break-inside: avoid; }
                .ev-title { font-weight: 800; font-size: 13px; }
                .ev-org { font-weight: 700; font-size: 11px; color: #334155; }
                .ev-meta { font-size: 10px; color: #475569; margin-bottom: 8px; }
                .p-name { font-weight: 800; font-size: 13px; margin-top: 4px; }
                .p-sub { font-size: 11px; color: #334155; }
                .p-valid { font-size: 11px; font-weight: 700; margin: 4px 0; }
                .qr-slot { display:inline-block; margin: 6px auto; padding: 4px; border: 1px solid #e2e8f0; }
                .qr-foot { font-size: 9.5px; color: #334155; margin-top: 4px; }
                @media print { .no-print { display:none !important; } body { padding: 0; } }
            </style>
        </head><body>
            <div class="bar no-print">
                <div><strong>Cetak / Save PDF Undangan QR — ${this.esc(ev.nama_acara || '')}</strong><br><small>Unit: ${this.esc(unitLabel)} (${items.length} undangan)</small></div>
                <button onclick="window.print()" style="background:#4F46E5;color:#fff;border:none;padding:9px 16px;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ Cetak / Simpan PDF</button>
            </div>
            <div class="grid">${cardsHtml}</div>
            <script src="${qrScriptUrl}"><\/script>
            <script>
                window.onload = function() {
                    document.querySelectorAll('.qr-slot').forEach(function(el) {
                        new QRCode(el, { text: el.getAttribute('data-token'), width: 130, height: 130, correctLevel: QRCode.CorrectLevel.M });
                    });
                };
            <\/script>
        </body></html>`);
        w.document.close();
    },

    async deleteInvitation(id) {
        if (!confirm('Hapus undangan QR ini?')) return;
        const res = await this.api('admin.php?action=invitation_delete', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.loadInvitationsTable(true);
        }
    },

    async resetAttendance(id) {
        if (!confirm('Reset status kehadiran peserta ini menjadi Belum Hadir?')) return;
        const res = await this.api('admin.php?action=invitation_reset_attendance', { method: 'POST', data: { id } });
        if (res.success) {
            this.toast(res.message, 'success');
            this.loadInvitationsTable(false);
        }
    },

    // ==================== 5. PEMINDAIAN QR (ADMIN & SCANNER USB / KAMERA) ====================
    _getScanSoundEnabled() {
        const v = localStorage.getItem('pe_scan_sound');
        return v === null ? true : v === '1';
    },

    _getAutoConfirmEnabled() {
        const v = localStorage.getItem('pe_scan_autoconfirm');
        return v === null ? true : v === '1';
    },

    _unlockAudio() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return null;
            if (!this._audioCtx) this._audioCtx = new Ctx();
            if (this._audioCtx.state === 'suspended') {
                this._audioCtx.resume().catch(() => {});
            }
            return this._audioCtx;
        } catch (e) {
            return null;
        }
    },

    playScanSound(type = 'success') {
        if (!this._getScanSoundEnabled()) return;
        const ctx = this._unlockAudio();
        if (!ctx) return;
        try {
            const now = ctx.currentTime;
            if (type === 'success') {
                // Crisp ascending check-in chime (C6 -> E6 -> G6)
                const notes = [
                    { freq: 1046.5, start: 0.00, dur: 0.14, gain: 0.22 },
                    { freq: 1318.5, start: 0.09, dur: 0.16, gain: 0.24 },
                    { freq: 1568.0, start: 0.18, dur: 0.30, gain: 0.26 }
                ];
                notes.forEach(n => {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(n.freq, now + n.start);
                    g.gain.setValueAtTime(0.0001, now + n.start);
                    g.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.015);
                    g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
                    osc.connect(g);
                    g.connect(ctx.destination);
                    osc.start(now + n.start);
                    osc.stop(now + n.start + n.dur + 0.02);
                });
            } else {
                // Soft double alert tone for error / already attended
                const notes = [
                    { freq: 340, start: 0.00, dur: 0.13, gain: 0.20 },
                    { freq: 240, start: 0.15, dur: 0.22, gain: 0.22 }
                ];
                notes.forEach(n => {
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'sawtooth';
                    osc.frequency.setValueAtTime(n.freq, now + n.start);
                    g.gain.setValueAtTime(0.0001, now + n.start);
                    g.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.01);
                    g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
                    osc.connect(g);
                    g.connect(ctx.destination);
                    osc.start(now + n.start);
                    osc.stop(now + n.start + n.dur + 0.02);
                });
            }
        } catch (e) {}
    },

    toggleScanSound() {
        const next = !this._getScanSoundEnabled();
        localStorage.setItem('pe_scan_sound', next ? '1' : '0');
        $('#btnAdminScanSound').text(next ? '🔊 Suara ON' : '🔇 Mute');
        if (next) this.playScanSound('success');
    },

    toggleAutoConfirm(checked) {
        localStorage.setItem('pe_scan_autoconfirm', checked ? '1' : '0');
    },

    async renderScanner($main) {
        this.state.lastScanLock = false;
        const evRes = await this.api('admin.php?action=event_list');
        const events = evRes.success ? (evRes.data || []) : [];
        const evOpts = ['<option value="0">Semua Acara (Auto Deteksi QR)</option>'].concat(
            events.map(e => `<option value="${e.id}" ${Number(e.id) === Number(this.state.selectedEventId) ? 'selected' : ''}>${this.esc(e.nama_acara)} (${this.esc(e.tanggal)})</option>`)
        ).join('');
        const soundOn = this._getScanSoundEnabled();
        const autoOn = this._getAutoConfirmEnabled();

        $main.html(`
            <div id="adminScannerShell" class="pe-card pe-scan-shell">
                <div class="pe-card-header">
                    <h3>Pemindaian QR Kehadiran</h3>
                    <div class="pe-toolbar-group">
                        <select id="adminScanEvent" class="pe-select" onchange="PresenceEvents.state.selectedEventId=Number(this.value);PresenceEvents.refreshScannerAttendees();">${evOpts}</select>
                        <button type="button" id="btnAdminScanSound" class="btn btn-sm btn-ghost" onclick="PresenceEvents.toggleScanSound()" title="Aktifkan/Matikan Efek Suara">${soundOn ? '🔊 Suara ON' : '🔇 Mute'}</button>
                        <button type="button" id="btnAdminCamFs" class="btn btn-sm" style="background:#0f172a;color:#fff;" onclick="PresenceEvents.toggleAdminCameraFullscreen()" title="Mode Layar Penuh + Daftar Hadir">⛶ Fullscreen</button>
                        <a href="panitia.php" target="_blank" class="btn btn-sm btn-ghost pe-open-panitia-link" style="text-decoration:none;">📱 Buka Mode HP Panitia</a>
                    </div>
                </div>
                <div class="pe-card-body">
                    <div class="pe-scan-grid">
                        <div id="adminCamCard" class="pe-cam-card">
                            <div class="pe-cam-head">
                                <div style="font-weight:800;">📷 Kamera QR Scanner</div>
                                <span style="font-size:0.74rem;color:#16a34a;font-weight:700;">Full-Frame Responsif</span>
                            </div>
                            <div id="adminQrReader" class="pe-cam-reader"></div>
                            <div class="pe-cam-actions">
                                <button type="button" class="btn btn-sm btn-primary" onclick="PresenceEvents.startAdminCamera()">▶ Mulai Kamera</button>
                                <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.stopAdminCamera()">⏹ Stop Kamera</button>
                                <label class="pe-auto-toggle" title="Langsung catat kehadiran tanpa klik OK">
                                    <input type="checkbox" id="chkAdminAutoConfirm" ${autoOn ? 'checked' : ''} onchange="PresenceEvents.toggleAutoConfirm(this.checked)">
                                    ⚡ Auto-Absen
                                </label>
                            </div>
                        </div>

                        <div id="adminUsbCard" class="pe-usb-card" style="border:1px solid #e2e8f0;border-radius:14px;padding:16px;background:#fff;">
                            <div style="font-weight:800;margin-bottom:8px;">🔌 Alat Barcode/QR Scanner USB &amp; Input Manual</div>
                            <p class="pe-usb-desc" style="font-size:0.8rem;color:#64748b;margin:0 0 12px;">Arahkan kursor pada kolom di bawah, scan dengan alat scanner USB (otomatis Enter), atau ketik Kode QR / Username peserta (misal <code>YYS01</code>).</p>
                            <form onsubmit="event.preventDefault();PresenceEvents._unlockAudio();PresenceEvents.lookupAdminQr($('#adminUsbScanInput').val())" style="display:flex;gap:8px;">
                                <input id="adminUsbScanInput" class="pe-input" style="flex:1;font-weight:700;" placeholder="Scan QR atau ketik token / YYS01..." autofocus>
                                <button type="submit" class="btn btn-sm btn-primary">Cek QR</button>
                            </form>
                            <div id="adminScanHint" style="margin-top:14px;font-size:0.8rem;color:#475569;background:#f8fafc;padding:12px;border-radius:10px;">
                                ✅ Aktifkan <strong>⚡ Auto-Absen</strong> untuk absen langsung otomatis dengan popup + efek suara, atau matikan untuk konfirmasi manual <strong>[OK] / [BATAL]</strong>.<br>
                                ⛶ Klik <strong>Fullscreen</strong> untuk menampilkan kamera sekaligus <strong>Daftar Peserta yang Hadir</strong> secara real-time.
                            </div>
                        </div>

                        <!-- LIVE ATTENDEE LIST PANEL (VISIBLE IN FULLSCREEN) -->
                        <div id="adminAttendeePanel" class="pe-scan-attendee-panel">
                            <div class="pe-scan-att-head">
                                <div>
                                    <div style="font-weight:800;font-size:0.98rem;color:#0f172a;">📋 Daftar Peserta yang Hadir</div>
                                    <div id="adminAttEventLabel" style="font-size:0.76rem;color:#64748b;">Real-Time Update</div>
                                </div>
                                <input type="text" id="adminAttSearch" class="pe-input" style="max-width:190px;padding:6px 10px;font-size:0.8rem;" placeholder="Cari nama / unit..." oninput="PresenceEvents._renderScannerAttendeeRows()">
                            </div>
                            <div class="pe-scan-att-stats">
                                <div class="pe-scan-att-stat">
                                    <div class="num" id="adminAttTotHadir" style="color:#16a34a;">0</div>
                                    <div class="lbl">Hadir</div>
                                </div>
                                <div class="pe-scan-att-stat">
                                    <div class="num" id="adminAttTotUndangan" style="color:#0f172a;">0</div>
                                    <div class="lbl">Undangan</div>
                                </div>
                                <div class="pe-scan-att-stat">
                                    <div class="num" id="adminAttTotPct" style="color:#4F46E5;">0%</div>
                                    <div class="lbl">Capaian</div>
                                </div>
                            </div>
                            <div id="adminAttListBody" class="pe-scan-att-list">
                                <div style="text-align:center;padding:36px 16px;color:#94a3b8;font-size:0.84rem;">Memuat daftar kehadiran...</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `);
        setTimeout(() => $('#adminUsbScanInput').focus(), 100);
        this.refreshScannerAttendees();
        if (this.state.scanAttTimer) clearInterval(this.state.scanAttTimer);
        this.state.scanAttTimer = setInterval(() => {
            if (this.state.camFullscreen) this.refreshScannerAttendees();
        }, 2500);
    },

    async refreshScannerAttendees() {
        const eid = Number($('#adminScanEvent').val() || this.state.selectedEventId || 0);
        try {
            const res = await this.api('scan.php?action=live&limit=100&event_id=' + eid);
            if (!res || !res.success || !res.data) return;
            this.state.scannerLiveData = res.data;
            const tot = res.data.totals || {};
            const ev = res.data.event || null;
            $('#adminAttTotHadir').text(tot.hadir || 0);
            $('#adminAttTotUndangan').text(tot.undangan || 0);
            $('#adminAttTotPct').text((tot.persentase || 0) + '%');
            $('#adminAttEventLabel').text(ev ? `${ev.nama_acara} • Update ${res.data.server_time || ''}` : 'Belum ada acara aktif');
            this._renderScannerAttendeeRows();
        } catch (e) {}
    },

    _renderScannerAttendeeRows() {
        const listEl = document.getElementById('adminAttListBody');
        if (!listEl) return;
        const rows = (this.state.scannerLiveData && Array.isArray(this.state.scannerLiveData.recent)) ? this.state.scannerLiveData.recent : [];
        const q = ($('#adminAttSearch').val() || '').trim().toLowerCase();
        const filtered = q
            ? rows.filter(r => `${r.nama || ''} ${r.jabatan || ''} ${r.asal_unit || ''} ${r.kode_unit || ''}`.toLowerCase().includes(q))
            : rows;

        if (!filtered.length) {
            listEl.innerHTML = `<div style="text-align:center;padding:40px 16px;color:#94a3b8;font-size:0.84rem;">${q ? 'Peserta tidak ditemukan.' : 'Belum ada peserta yang hadir. Arahkan QR Code ke kamera.'}</div>`;
            return;
        }

        listEl.innerHTML = filtered.map((r) => {
            const initials = String(r.nama || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
            const jam = String(r.attended_at || '').substring(11, 19) || '-';
            const maxSc = Number(r.max_scans || 1);
            const cntSc = Number(r.scan_count || 1);
            const multiTag = maxSc > 1 ? ` <span style="font-size:0.68rem;font-weight:800;background:#eef2ff;color:#4338ca;padding:1px 6px;border-radius:99px;">${cntSc}/${maxSc} Org</span>` : '';
            return `
                <div class="pe-scan-att-item">
                    <div class="pe-scan-att-avatar">${this.esc(initials)}</div>
                    <div style="flex:1;min-width:0;">
                        <div style="font-weight:800;font-size:0.88rem;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(r.nama)}${multiTag}</div>
                        <div style="font-size:0.75rem;color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this.esc(r.asal_unit || r.kode_unit || '-')}${r.jabatan ? ' • ' + this.esc(r.jabatan) : ''}</div>
                    </div>
                    <div class="pe-scan-att-time">✓ ${this.esc(jam)}</div>
                </div>
            `;
        }).join('');
    },

    async startAdminCamera() {
        this._unlockAudio();
        this.state.lastScanLock = false;
        if (typeof Html5Qrcode === 'undefined') {
            this.toast('Library kamera scanner tidak tersedia. Gunakan scanner USB/input manual.', 'warning');
            return;
        }
        await this.stopAdminCamera();
        const readerEl = document.getElementById('adminQrReader');
        if (readerEl) readerEl.innerHTML = '';

        // Full-frame QR scan (no qrbox cropping, 1:1 natural video aspect ratio, QR_CODE only)
        const scanCfg = {
            fps: 12,
            disableFlip: false
        };
        const onDecoded = (decoded) => {
            if (this.state.lastScanLock) return;
            this.state.lastScanLock = true;
            this.lookupAdminQr(decoded);
        };

        try {
            const qrInitCfg = {
                verbose: false,
                experimentalFeatures: { useBarCodeDetectorIfSupported: true }
            };
            if (typeof Html5QrcodeSupportedFormats !== 'undefined') {
                qrInitCfg.formatsToSupport = [Html5QrcodeSupportedFormats.QR_CODE];
            }
            const qr = new Html5Qrcode('adminQrReader', qrInitCfg);
            this.state.html5Qr = qr;
            try {
                await qr.start({ facingMode: 'environment' }, scanCfg, onDecoded);
            } catch (envErr) {
                const cams = await Html5Qrcode.getCameras();
                if (!cams || !cams.length) throw envErr;
                const preferred = cams.find(c => /back|rear|environment/i.test(c.label || '')) || cams[0];
                await qr.start(preferred.id, scanCfg, onDecoded);
            }
        } catch (err) {
            this.state.html5Qr = null;
            this.toast('Gagal mengakses kamera: ' + (err?.message || err), 'error');
        }
    },

    async stopAdminCamera() {
        if (this.state.html5Qr) {
            const inst = this.state.html5Qr;
            this.state.html5Qr = null;
            try { await inst.stop(); } catch (e) {}
            try { inst.clear(); } catch (e) {}
        }
    },

    _bindAdminFsListeners() {
        if (this._adminFsBound) return;
        this._adminFsBound = true;
        document.addEventListener('fullscreenchange', () => {
            if (!document.fullscreenElement && this.state.camFullscreen) {
                this.exitAdminCameraFullscreen(true);
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.state.camFullscreen) {
                this.exitAdminCameraFullscreen();
            }
        });
    },

    _syncAdminFsButtons(isFs) {
        const label = isFs ? '✕ Keluar Fullscreen' : '⛶ Fullscreen';
        $('#btnAdminCamFs').text(label);
    },

    toggleAdminCameraFullscreen() {
        this._unlockAudio();
        this._bindAdminFsListeners();
        if (this.state.camFullscreen) {
            this.exitAdminCameraFullscreen();
            return;
        }
        const shell = document.getElementById('adminScannerShell');
        if (!shell) return;
        this.state.camFullscreen = true;
        shell.classList.add('is-fullscreen');
        document.body.style.overflow = 'hidden';
        this._syncAdminFsButtons(true);
        this.refreshScannerAttendees();

        const docEl = document.documentElement;
        if (!document.fullscreenElement) {
            if (docEl.requestFullscreen) {
                docEl.requestFullscreen().catch(() => {});
            } else if (docEl.webkitRequestFullscreen) {
                try { docEl.webkitRequestFullscreen(); } catch (e) {}
            }
        }
        if (!this.state.html5Qr) {
            this.startAdminCamera();
        }
    },

    exitAdminCameraFullscreen(fromNativeExit = false) {
        const shell = document.getElementById('adminScannerShell');
        if (shell) shell.classList.remove('is-fullscreen');
        this.state.camFullscreen = false;
        document.body.style.overflow = '';
        this._syncAdminFsButtons(false);
        if (!fromNativeExit && document.fullscreenElement) {
            if (document.exitFullscreen) {
                document.exitFullscreen().catch(() => {});
            } else if (document.webkitExitFullscreen) {
                try { document.webkitExitFullscreen(); } catch (e) {}
            }
        }
    },

    async lookupAdminQr(code) {
        const qrToken = String(code || '').trim();
        $('#adminUsbScanInput').val('');
        if (!qrToken) { this.state.lastScanLock = false; return; }

        const eventId = Number($('#adminScanEvent').val() || 0);
        const res = await this.api('scan.php?action=lookup', {
            method: 'POST',
            data: { qr_token: qrToken, event_id: eventId }
        });

        if (!res.success) {
            this.playScanSound('error');
            this.toast(res.message || 'QR tidak valid.', 'error');
            setTimeout(() => { this.state.lastScanLock = false; $('#adminUsbScanInput').focus(); }, 1000);
            return;
        }

        const st = res.data.scan_status;
        const inv = res.data.invitation;
        const maxScans = Number(inv.max_scans || 1);
        const scanCnt = Number(inv.scan_count || 0);
        const nextNo = Number(inv.next_scan_no || (scanCnt + 1));

        if (st === 'already_attended') {
            this.playScanSound('error');
            this._showAdminAlreadyAttendedPopup(inv);
        } else if (this._getAutoConfirmEnabled()) {
            // Instant Auto-Checkin -> confirm directly, play chime, show auto-close success popup
            await this.confirmAdminScan(inv.invitation_id);
        } else {
            const multiBadge = maxScans > 1
                ? `<div style="display:inline-block;margin-top:8px;padding:4px 12px;border-radius:99px;background:#eef2ff;color:#4338ca;font-size:0.8rem;font-weight:800;border:1px solid #c7d2fe;">Scan ke-${nextNo} dari ${maxScans} Orang${nextNo === maxScans ? ' (Scan Terakhir)' : ''}</div>`
                : '';
            this.openModal(
                'Konfirmasi Kehadiran Peserta',
                `
                    <div class="pe-confirm-box">
                        <div class="pe-confirm-icon ok">✓</div>
                        <div style="font-weight:800;font-size:1rem;">${this.esc(inv.nama_acara)}</div>
                        <div style="font-size:0.85rem;font-weight:700;color:#334155;">${this.esc(inv.penyelenggara)}</div>
                        <div style="font-size:0.82rem;color:#475569;margin-bottom:14px;">${this.esc(inv.tempat)}, ${this.esc(inv.tanggal)}</div>
                        <div style="font-weight:900;font-size:1.15rem;color:#0f172a;">${this.esc(inv.nama)}</div>
                        <div style="font-size:0.88rem;color:#334155;">${this.esc(inv.jabatan || '')}</div>
                        <div style="font-size:0.88rem;color:#334155;">${this.esc(inv.asal_unit || '')}</div>
                        <div style="font-size:0.9rem;font-weight:800;color:#4F46E5;margin-top:6px;">Berlaku ${this.esc(inv.berlaku_untuk || '1 Undangan')}</div>
                        ${multiBadge}
                        <div style="margin-top:18px;display:flex;justify-content:center;gap:12px;">
                            <button type="button" id="btnConfirmOkScan" class="btn btn-primary" style="background:#16a34a;border-color:#16a34a;min-width:110px;" onclick="PresenceEvents.confirmAdminScan(${inv.invitation_id})">[OK]</button>
                            <button type="button" class="btn btn-ghost" style="min-width:110px;" onclick="PresenceEvents._closeScanModal()">[BATAL]</button>
                        </div>
                    </div>
                `
            );
        }
    },

    _showAdminAlreadyAttendedPopup(inv) {
        if (this.state.popupAutoCloseTimer) clearTimeout(this.state.popupAutoCloseTimer);
        const maxScans = Number(inv.max_scans || 1);
        const scanCnt = Number(inv.scan_count || 1);
        const fullHead = maxScans > 1
            ? `KUOTA PRESENSI QR SUDAH PENUH (${scanCnt}/${maxScans} Orang)`
            : 'MAAF ANDA TELAH MELAKUKAN PRESENSI KEHADIRAN';
        this.openModal(
            'Status Presensi',
            `
                <div class="pe-confirm-box" style="border-color:#dc2626;">
                    <div class="pe-confirm-icon err pop">✕</div>
                    <div style="font-weight:900;font-size:1.05rem;color:#dc2626;margin-bottom:12px;">${fullHead}</div>
                    <div style="font-weight:800;font-size:0.95rem;">${this.esc(inv.nama_acara)}</div>
                    <div style="font-size:0.84rem;font-weight:700;color:#334155;">${this.esc(inv.penyelenggara)}</div>
                    <div style="font-size:0.82rem;color:#475569;margin-bottom:14px;">${this.esc(inv.tempat)}, ${this.esc(inv.tanggal)}</div>
                    <div style="font-weight:900;font-size:1.08rem;color:#0f172a;">${this.esc(inv.nama)}</div>
                    <div style="font-size:0.86rem;color:#334155;">${this.esc(inv.jabatan || '')}</div>
                    <div style="font-size:0.86rem;color:#334155;">${this.esc(inv.asal_unit || '')}</div>
                    ${inv.attended_time ? `<div style="margin-top:8px;font-size:0.8rem;color:#dc2626;font-weight:700;">Scan terakhir pukul ${this.esc(inv.attended_time)}</div>` : ''}
                    <div class="pe-popup-progress-wrap"><div class="pe-popup-progress-bar err" style="--pe-countdown:3s;"></div></div>
                    <div style="margin-top:14px;">
                        <button type="button" class="btn btn-primary" onclick="PresenceEvents._closeScanModal()">[OK]</button>
                    </div>
                </div>
            `
        );
        this.state.popupAutoCloseTimer = setTimeout(() => this._closeScanModal(), 3000);
    },

    _showAdminSuccessPopup(inv, message = '') {
        if (this.state.popupAutoCloseTimer) clearTimeout(this.state.popupAutoCloseTimer);
        const maxScans = Number(inv.max_scans || 1);
        const scanCnt = Number(inv.scan_count || 1);
        const remScans = Math.max(0, maxScans - scanCnt);
        const multiBadge = maxScans > 1
            ? (remScans > 0
                ? `<div style="display:inline-block;margin-top:8px;padding:5px 14px;border-radius:99px;background:#fef3c7;color:#b45309;font-size:0.82rem;font-weight:800;border:1px solid #fcd34d;">Scan ke-${scanCnt} dari ${maxScans} Orang • Tersisa ${remScans}× scan lagi</div>`
                : `<div style="display:inline-block;margin-top:8px;padding:5px 14px;border-radius:99px;background:#dcfce7;color:#15803d;font-size:0.82rem;font-weight:800;border:1px solid #86efac;">Scan ke-${scanCnt} dari ${maxScans} Orang • Kuota QR Lengkap</div>`)
            : '';
        this.openModal(
            'Presensi Berhasil',
            `
                <div class="pe-confirm-box" style="border-color:#16a34a;">
                    <div class="pe-confirm-icon ok pop">✓</div>
                    <div style="font-weight:900;font-size:1.12rem;color:#15803d;margin-bottom:6px;">PRESENSI BERHASIL DICATAT!</div>
                    <div style="font-size:0.84rem;color:#475569;margin-bottom:14px;">${this.esc(inv.nama_acara || '')}${inv.attended_time ? ' • Pukul ' + this.esc(inv.attended_time) : ''}</div>
                    <div style="font-weight:900;font-size:1.25rem;color:#0f172a;">${this.esc(inv.nama || '')}</div>
                    ${inv.jabatan ? `<div style="font-size:0.88rem;color:#334155;margin-top:2px;">${this.esc(inv.jabatan)}</div>` : ''}
                    ${inv.asal_unit ? `<div style="font-size:0.88rem;font-weight:700;color:#4F46E5;margin-top:2px;">${this.esc(inv.asal_unit)}</div>` : ''}
                    ${multiBadge}
                    <div class="pe-popup-progress-wrap"><div class="pe-popup-progress-bar" style="--pe-countdown:2.5s;"></div></div>
                    <div style="font-size:0.74rem;color:#64748b;margin-top:6px;">Menutup otomatis...</div>
                    <div style="margin-top:12px;">
                        <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents._closeScanModal()">Tutup Sekarang</button>
                    </div>
                </div>
            `
        );
        this.state.popupAutoCloseTimer = setTimeout(() => this._closeScanModal(), 2500);
    },

    _closeScanModal() {
        if (this.state.popupAutoCloseTimer) {
            clearTimeout(this.state.popupAutoCloseTimer);
            this.state.popupAutoCloseTimer = null;
        }
        this.closeModal();
        setTimeout(() => {
            this.state.lastScanLock = false;
            $('#adminUsbScanInput').focus();
        }, 400);
    },

    async confirmAdminScan(invId) {
        $('#btnConfirmOkScan').prop('disabled', true).text('Menyimpan...');
        const res = await this.api('scan.php?action=confirm', { method: 'POST', data: { invitation_id: invId } });
        if (res.success && res.data?.scan_status === 'confirmed') {
            this.playScanSound('success');
            this.refreshScannerAttendees();
            this._showAdminSuccessPopup(res.data.invitation || {}, res.message || '');
        } else if (res.success && res.data?.scan_status === 'already_attended') {
            this.playScanSound('error');
            this._showAdminAlreadyAttendedPopup(res.data.invitation || {});
        } else {
            this.playScanSound('error');
            this.toast(res.message || 'Gagal mencatat presensi.', 'error');
            this._closeScanModal();
        }
    },

    // ==================== 6. REKAPITULASI KEHADIRAN LIVE ====================
    async renderLivePreview($main) {
        const evRes = await this.api('admin.php?action=event_list');
        const events = evRes.success ? (evRes.data || []) : [];
        if (!this.state.selectedEventId && events.length) this.state.selectedEventId = Number(events[0].id);
        const evOpts = events.map(e => `<option value="${e.id}" ${Number(e.id) === Number(this.state.selectedEventId) ? 'selected' : ''}>${this.esc(e.nama_acara)} (${this.esc(e.tanggal)})</option>`).join('');

        $main.html(`
            <div class="pe-card">
                <div class="pe-card-header">
                    <div class="pe-toolbar-group">
                        <h3 style="margin-right:8px;">Rekap Kehadiran Real-Time</h3>
                        <select id="liveEventSel" class="pe-select" onchange="PresenceEvents.state.selectedEventId=Number(this.value);PresenceEvents._pollLive()">${evOpts}</select>
                    </div>
                    <a id="btnOpenFullscreenLive" href="live.php?event_id=${this.state.selectedEventId}" target="_blank" class="btn btn-sm" style="background:#0f172a;color:#fff;text-decoration:none;">🖥️ Buka Layar Fullscreen</a>
                </div>
                <div class="pe-card-body" id="livePreviewBody">Memuat data live...</div>
            </div>
        `);

        this._pollLive();
        this.state.liveTimer = setInterval(() => this._pollLive(), 2500);
    },

    async _pollLive() {
        const eid = Number($('#liveEventSel').val() || this.state.selectedEventId || 0);
        $('#btnOpenFullscreenLive').attr('href', 'live.php?event_id=' + eid);
        const res = await this.api('scan.php?action=live&event_id=' + eid);
        if (!res.success || !res.data || !res.data.event) {
            $('#livePreviewBody').html('<div style="text-align:center;padding:30px;color:#64748b;">Belum ada acara dengan undangan QR.</div>');
            return;
        }
        const d = res.data;
        const units = d.units || [];
        const tot = d.totals || {};

        $('#livePreviewBody').html(`
            <div style="text-align:center;margin-bottom:18px;">
                <div style="font-size:1.2rem;font-weight:900;color:#0f172a;">${this.esc(d.event.nama_acara)}</div>
                <div style="font-size:0.86rem;color:#475569;">${this.esc(d.event.penyelenggara)} &bull; ${this.esc(d.event.tempat)}, ${this.esc(d.event.tanggal)}</div>
                <div style="margin-top:8px;display:inline-flex;gap:14px;background:#f8fafc;border:1px solid #e2e8f0;padding:8px 18px;border-radius:99px;font-size:0.86rem;font-weight:800;">
                    <span>Undangan: ${tot.undangan || 0}</span>
                    <span style="color:#16a34a;">Hadir: ${tot.hadir || 0}</span>
                    <span style="color:#dc2626;">Belum Hadir: ${tot.tidak_hadir || 0}</span>
                    <span style="color:#4F46E5;">${tot.persentase || 0}%</span>
                </div>
            </div>
            <div class="pe-live-grid">
                ${units.length ? units.map(u => `
                    <div class="pe-live-unit-card">
                        <div class="pe-live-unit-title">${this.esc(u.nama_unit)}</div>
                        <table class="pe-live-unit-table">
                            <thead><tr><th>UNDANGAN</th><th>HADIR</th></tr></thead>
                            <tbody><tr><td>${u.undangan}</td><td class="hadir-num">${u.hadir}</td></tr></tbody>
                        </table>
                    </div>
                `).join('') : '<div style="text-align:center;color:#64748b;grid-column:1/-1;padding:24px;">Belum ada undangan QR pada acara ini.</div>'}
            </div>
        `);
    },

    // ==================== 7. REPORT (UNIT & PER ORANG — DOWNLOAD EXCEL & CETAK) ====================
    async renderReport($main) {
        const evRes = await this.api('admin.php?action=event_list');
        const events = evRes.success ? (evRes.data || []) : [];
        if (!this.state.selectedEventId && events.length) this.state.selectedEventId = Number(events[0].id);

        if (!events.length) {
            $main.html('<div class="pe-card"><div class="pe-card-body" style="text-align:center;color:#64748b;">Belum ada acara untuk dilaporkan.</div></div>');
            return;
        }
        const evOpts = events.map(e => `<option value="${e.id}" ${Number(e.id) === Number(this.state.selectedEventId) ? 'selected' : ''}>${this.esc(e.nama_acara)} (${this.esc(e.tanggal)})</option>`).join('');

        $main.html(`
            <div class="pe-card">
                <div class="pe-card-body">
                    <div class="pe-toolbar" style="margin-bottom:0;">
                        <div class="pe-toolbar-group">
                            <select id="repEventSel" class="pe-select" onchange="PresenceEvents.state.selectedEventId=Number(this.value);PresenceEvents.loadReport()">${evOpts}</select>
                            <select id="repStatusSel" class="pe-select" onchange="PresenceEvents.loadReport()">
                                <option value="">Semua Status</option>
                                <option value="hadir">Hadir Saja</option>
                                <option value="tidak_hadir">Tidak Hadir Saja</option>
                            </select>
                            <select id="repJkSel" class="pe-select" onchange="PresenceEvents.loadReport()">
                                <option value="">Semua JK</option>
                                <option value="L">Laki-laki (L)</option>
                                <option value="P">Perempuan (P)</option>
                            </select>
                        </div>
                        <div class="pe-toolbar-group">
                            <button type="button" class="btn btn-sm" style="background:#16a34a;color:#fff;border:none;" onclick="PresenceEvents.downloadReportExcel('unit')">📥 Excel Rekap Unit</button>
                            <button type="button" class="btn btn-sm" style="background:#0284c7;color:#fff;border:none;" onclick="PresenceEvents.downloadReportExcel('people')">📥 Excel Rekap Per Orang</button>
                            <button type="button" class="btn btn-sm btn-ghost" onclick="PresenceEvents.printReport()">🖨️ Cetak Laporan</button>
                        </div>
                    </div>
                </div>
            </div>
            <div id="reportBody">Memuat laporan...</div>
        `);
        await this.loadReport();
    },

    async loadReport() {
        const eid = Number($('#repEventSel').val() || this.state.selectedEventId || 0);
        const status = ($('#repStatusSel').val() || '').trim();
        const jk = ($('#repJkSel').val() || '').trim();
        const qs = new URLSearchParams({ action: 'report', event_id: String(eid) });
        if (status) qs.set('status', status);
        if (jk) qs.set('jk', jk);

        const res = await this.api('admin.php?' + qs.toString());
        if (!res.success || !res.data || !res.data.event) {
            $('#reportBody').html('<div class="pe-card"><div class="pe-card-body">Belum ada data laporan.</div></div>');
            return;
        }
        this.state.reportData = res.data;
        const ev = res.data.event;
        const tot = res.data.totals || {};
        const units = res.data.units || [];
        const people = res.data.people || [];

        $('#reportBody').html(`
            <div class="pe-card">
                <div class="pe-card-header">
                    <div>
                        <h3>1. Rekapitulasi Undangan per Unit — ${this.esc(ev.nama_acara)}</h3>
                        <div style="font-size:0.78rem;color:#64748b;">${this.esc(ev.penyelenggara)} &bull; ${this.esc(ev.tempat)}, ${this.esc(ev.tanggal)}</div>
                    </div>
                </div>
                <div class="pe-table-wrap">
                    <table class="pe-table">
                        <thead>
                            <tr>
                                <th rowspan="2" style="text-align:center;width:54px;">No</th>
                                <th rowspan="2">Nama Unit</th>
                                <th colspan="3" style="text-align:center;border-bottom:1px solid #cbd5e1;">Jumlah</th>
                            </tr>
                            <tr>
                                <th style="text-align:center;">Undangan</th>
                                <th style="text-align:center;">Hadir</th>
                                <th style="text-align:center;">Tidak Hadir</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${units.length ? units.map((u, i) => `
                                <tr>
                                    <td style="text-align:center;">${i + 1}</td>
                                    <td style="font-weight:700;">${this.esc(u.nama_unit)}</td>
                                    <td style="text-align:center;font-weight:700;">${u.undangan}</td>
                                    <td style="text-align:center;font-weight:800;color:#15803d;">${u.hadir}</td>
                                    <td style="text-align:center;font-weight:800;color:#dc2626;">${u.tidak_hadir}</td>
                                </tr>
                            `).join('') + `
                                <tr style="background:#f8fafc;font-weight:900;">
                                    <td colspan="2" style="text-align:right;">TOTAL</td>
                                    <td style="text-align:center;">${tot.undangan || 0}</td>
                                    <td style="text-align:center;color:#15803d;">${tot.hadir || 0}</td>
                                    <td style="text-align:center;color:#dc2626;">${tot.tidak_hadir || 0}</td>
                                </tr>
                            ` : '<tr><td colspan="5" style="text-align:center;padding:24px;color:#64748b;">Belum ada undangan pada acara ini.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>

            <div class="pe-card">
                <div class="pe-card-header">
                    <h3>2. Rekapitulasi Hadir &amp; Tidak Hadir per Orang (${people.length})</h3>
                    <div style="font-size:0.78rem;color:#475569;font-weight:700;">
                        Total Hadir: <span style="color:#0284c7;">L: ${tot.hadir_l || 0}</span> • <span style="color:#be185d;">P: ${tot.hadir_p || 0}</span>
                        <span style="color:#94a3b8;margin:0 6px;">|</span>
                        Undangan: L: ${tot.undangan_l || 0} • P: ${tot.undangan_p || 0}
                    </div>
                </div>
                <div class="pe-table-wrap">
                    <table class="pe-table">
                        <thead>
                            <tr>
                                <th style="text-align:center;width:54px;">No</th>
                                <th>Timestamp</th>
                                <th>Nama</th>
                                <th style="text-align:center;">L/P</th>
                                <th>Jabatan</th>
                                <th>Unit</th>
                                <th>Ket.</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${people.length ? people.map((p, i) => `
                                <tr>
                                    <td style="text-align:center;">${i + 1}</td>
                                    <td style="white-space:nowrap;font-weight:700;">${this.esc(p.timestamp || '')}</td>
                                    <td style="font-weight:700;">${this.esc(p.nama)}</td>
                                    <td style="text-align:center;">${p.jenis_kelamin === 'L' ? '<span class="pe-badge pe-badge-info">L</span>' : (p.jenis_kelamin === 'P' ? '<span class="pe-badge" style="background:#fce7f3;color:#be185d;">P</span>' : '<span style="color:#94a3b8;">-</span>')}</td>
                                    <td>${this.esc(p.jabatan || '-')}</td>
                                    <td>${this.esc(p.unit || '-')}</td>
                                    <td><span class="pe-badge ${p.attended ? 'pe-badge-success' : 'pe-badge-danger'}">${this.esc(p.keterangan)}</span></td>
                                </tr>
                            `).join('') : '<tr><td colspan="7" style="text-align:center;padding:24px;color:#64748b;">Belum ada data peserta.</td></tr>'}
                        </tbody>
                    </table>
                </div>
            </div>
        `);
    },

    downloadReportExcel(type) {
        const d = this.state.reportData;
        if (!d || !d.event || typeof XLSX === 'undefined') return;
        const wb = XLSX.utils.book_new();
        const slug = (d.event.nama_acara || 'Event').replace(/[^a-zA-Z0-9_-]+/g, '_');

        if (type === 'unit') {
            const aoa = [
                ['REKAPITULASI UNDANGAN PER UNIT'],
                [d.event.nama_acara + ' — ' + d.event.penyelenggara],
                [d.event.tempat + ', ' + d.event.tanggal],
                [],
                ['No', 'Nama Unit', 'Undangan', 'Hadir', 'Tidak Hadir', 'Undangan L', 'Undangan P', 'Hadir L', 'Hadir P']
            ];
            (d.units || []).forEach((u, i) => aoa.push([i + 1, u.nama_unit, u.undangan, u.hadir, u.tidak_hadir, u.undangan_l || 0, u.undangan_p || 0, u.hadir_l || 0, u.hadir_p || 0]));
            aoa.push(['', 'TOTAL', d.totals.undangan, d.totals.hadir, d.totals.tidak_hadir, d.totals.undangan_l || 0, d.totals.undangan_p || 0, d.totals.hadir_l || 0, d.totals.hadir_p || 0]);
            const ws = XLSX.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [{ wch: 6 }, { wch: 30 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 10 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Unit');
            XLSX.writeFile(wb, `Rekap_Undangan_Unit_${slug}.xlsx`);
        } else {
            const aoa = [
                ['REKAPITULASI HADIR DAN TIDAK HADIR PESERTA'],
                [d.event.nama_acara + ' — ' + d.event.penyelenggara],
                [d.event.tempat + ', ' + d.event.tanggal],
                [],
                ['No', 'Timestamp', 'Nama', 'Jenis Kelamin', 'Jabatan', 'Unit', 'Ket.']
            ];
            (d.people || []).forEach((p, i) => aoa.push([i + 1, p.timestamp || '', p.nama, p.jenis_kelamin || '', p.jabatan, p.unit, p.keterangan]));
            const ws = XLSX.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 28 }, { wch: 14 }, { wch: 26 }, { wch: 24 }, { wch: 14 }];
            XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Peserta');
            XLSX.writeFile(wb, `Rekap_Kehadiran_Peserta_${slug}.xlsx`);
        }
        this.toast('Laporan Excel berhasil diunduh.', 'success');
    },

    printReport() {
        const html = $('#reportBody').html();
        if (!html) return;
        const w = window.open('', '_blank', 'width=960,height=760');
        w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>Cetak Report Presence Events</title>
            <style>
                body{font-family:Arial,sans-serif;padding:20px;color:#0f172a;}
                table{width:100%;border-collapse:collapse;margin-bottom:20px;font-size:12px;}
                th,td{border:1px solid #334155;padding:6px 8px;text-align:left;}
                th{background:#f1f5f9;}
                .pe-card{margin-bottom:20px;}
                .pe-card-header h3{margin:0 0 6px;font-size:14px;}
                .pe-badge{font-weight:700;}
            </style></head><body>${html}<script>window.onload=function(){window.print();}<\/script></body></html>`);
        w.document.close();
    },

    // ==================== 8. AKSES MODUL (SHARED RBAC) ====================
    renderAccess($main) {
        if (window.ModuleRBAC && typeof ModuleRBAC.renderAccessPage === 'function') {
            ModuleRBAC.renderAccessPage($main);
        } else {
            $main.html('<div class="pe-card"><div class="pe-card-body">RBAC helper tidak tersedia.</div></div>');
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    PresenceEvents.init();
});
