/**
 * E-Schedule Module — Single Page Application (SPA)
 */

const Schedule = {
    state: {
        currentRoute: 'dashboard',
        params: {},
        user: window.SCHEDULE_CONFIG.user,
        school: window.SCHEDULE_CONFIG.school,
        academicYear: window.SCHEDULE_CONFIG.academicYear,
        token: window.SCHEDULE_CONFIG.token,
        baseUrl: window.SCHEDULE_CONFIG.baseUrl,
        apiUrl: window.SCHEDULE_CONFIG.baseUrl + 'modules/e-schedule/api/'
    },

    // Helpers
    getInitials(name) { 
        return name ? name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) : '?'; 
    },
    formatDate(dateStr) {
        if (!dateStr) return '-';
        const d = new Date(dateStr);
        return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    },
    formatNumber(num) {
        return new Intl.NumberFormat('id-ID').format(num || 0);
    },
    escapeHtml(str) {
        if (window.EPortalUtils && window.EPortalUtils.escapeHtml) {
            return window.EPortalUtils.escapeHtml(str);
        }
        if (str === null || str === undefined) return '';
        return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
    },
    reloadCurrentPage() {
        this.loadRouteFromHash();
    },


    init() {
        try {
            if (window.ModuleRBAC) {
                ModuleRBAC.init({
                    moduleKey: 'e-schedule',
                    baseUrl: this.state.baseUrl,
                    token: this.state.token,
                    rbac: window.SCHEDULE_CONFIG ? window.SCHEDULE_CONFIG.rbac : null
                });
            }
            this.bindEvents();
            this.renderSidebar();
            this.loadRouteFromHash();
            
            // Hide global loader
            setTimeout(() => {
                $('#globalLoader').addClass('hidden');
                setTimeout(() => $('#globalLoader').remove(), 500);
            }, 500);
        } catch(e) {
            console.error('Initialisation failed', e);
            $('#globalLoader').remove();
        }
    },

    bindEvents() {
        window.addEventListener('hashchange', () => this.loadRouteFromHash());
        $('#menuToggle').on('click', () => this.toggleSidebar());
        $('#sidebarOverlay').on('click', () => this.toggleSidebar(false));
    },

    api(endpoint, options = {}) {
        const isLongTask = endpoint.includes('action=generate') || endpoint.includes('action=auto_fill_gaps');
        return $.ajax({
            url: this.state.apiUrl + endpoint,
            method: options.method || 'GET',
            data: options.data,
            processData: !(options.data instanceof FormData),
            contentType: options.data instanceof FormData ? false : 'application/x-www-form-urlencoded; charset=UTF-8',
            timeout: options.timeout || (isLongTask ? 120000 : 30000),
            headers: { 'Authorization': 'Bearer ' + this.state.token }
        }).fail(xhr => {
            if (xhr.status === 401) {
                EModal.toast({ type: 'error', title: 'Sesi Berakhir', message: 'Silakan masuk kembali.' });
            }
        });
    },

    renderSidebar() {
        const u = this.state.user;
        const hasRbac = !!(window.ModuleRBAC && ModuleRBAC.data);
        const canV = (k) => hasRbac ? ModuleRBAC.canView(k) : true;
        const canMgr = hasRbac ? ModuleRBAC.canManageAccess() : (u.role === 'superadmin');

        let navHtml = '';
        if (canV('dashboard')) {
            navHtml += `
                <div class="sch-nav-group">
                    <div class="sch-nav-label">Menu Utama</div>
                    <button class="sch-nav-item" data-route="dashboard">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                        Dashboard
                    </button>
                </div>`;
        }

        let masterItems = '';
        if (canV('jam')) {
            masterItems += `
                <button class="sch-nav-item" data-route="jam">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    Jam Belajar
                </button>`;
        }
        if (canV('mapel')) {
            masterItems += `
                <button class="sch-nav-item" data-route="mapel">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                    Mata Pelajaran
                </button>`;
        }
        if (canV('kelas')) {
            masterItems += `
                <button class="sch-nav-item" data-route="kelas">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                    Data Kelas
                </button>`;
        }
        if (canV('guru')) {
            masterItems += `
                <button class="sch-nav-item" data-route="guru">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    Data Guru
                </button>`;
        }
        if (masterItems) {
            navHtml += `<div class="sch-nav-group"><div class="sch-nav-label">Data Master</div>${masterItems}</div>`;
        }

        let assignItems = '';
        if (canV('distribusi')) {
            assignItems += `
                <button class="sch-nav-item" data-route="distribusi">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M9 14h6"/><path d="M9 10h6"/></svg>
                    Distribusi Mengajar
                </button>`;
        }
        if (canV('kesediaan')) {
            assignItems += `
                <button class="sch-nav-item" data-route="kesediaan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/></svg>
                    Kesediaan Guru
                </button>`;
        }
        if (assignItems) {
            navHtml += `<div class="sch-nav-group"><div class="sch-nav-label">Penugasan &amp; Integrasi</div>${assignItems}</div>`;
        }

        if (canV('jadwal')) {
            navHtml += `
                <div class="sch-nav-group">
                    <div class="sch-nav-label">Manajemen Jadwal</div>
                    <button class="sch-nav-item" data-route="jadwal">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                        Generate Jadwal
                    </button>
                </div>`;
        }

        if (canMgr) {
            navHtml += `
                <div class="sch-nav-group">
                    <div class="sch-nav-label">Pengaturan Modul</div>
                    <button class="sch-nav-item" data-route="akses_modul">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                        Akses Modul
                    </button>
                </div>`;
        }

        $('#sidebarNav').html(navHtml);
        
        // Bind sidebar clicks
        $('.sch-nav-item').on('click', (e) => {
            const route = $(e.currentTarget).data('route');
            this.navigate(route);
        });

        // Update user info
        $('#sidebarAvatar').text(this.getInitials(u.nama_lengkap));
        $('#sidebarUserName').text(u.nama_lengkap);
        $('#sidebarUserRole').text((u.role === 'superadmin' ? 'Administrator' : 'User'));
    },

    toggleSidebar(show = null) {
        if (show === null) {
            $('#schSidebar').toggleClass('show');
            $('#sidebarOverlay').toggleClass('show');
        } else if (show) {
            $('#schSidebar').addClass('show');
            $('#sidebarOverlay').addClass('show');
        } else {
            $('#schSidebar').removeClass('show');
            $('#sidebarOverlay').removeClass('show');
        }
    },

    navigate(route, params = {}) {
        window.location.hash = `#/${route}` + (Object.keys(params).length ? `?${$.param(params)}` : '');
    },

    reloadCurrentPage() {
        this.renderPage(this.state.currentRoute, this.state.params);
    },

    loadRouteFromHash() {
        const hash = window.location.hash || '#/dashboard';
        const parts = hash.replace('#/', '').split('?');
        const route = parts[0] || 'dashboard';
        const searchParams = new URLSearchParams(parts[1] || '');
        const params = Object.fromEntries(searchParams.entries());

        this.state.currentRoute = route;
        this.state.params = params;

        // Update active menu
        $('.sch-nav-item').removeClass('active');
        $(`.sch-nav-item[data-route="${route.split('/')[0]}"]`).addClass('active');

        this.toggleSidebar(false);
        this.renderPage(route, params);
    },

    setBreadcrumbs(items) {
        const $breadcrumb = $('#breadcrumb');
        $breadcrumb.empty();
        $breadcrumb.append(`<a href="#/dashboard" style="display:inline-flex;align-items:center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:2px"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg></a>`);
        items.forEach((item, index) => {
            $breadcrumb.append('<span class="sep">/</span>');
            if (item.route) {
                const query = item.params ? `?${$.param(item.params)}` : '';
                $breadcrumb.append(`<a href="#/${item.route}${query}">${item.label}</a>`);
            } else {
                $breadcrumb.append(`<span class="current">${item.label}</span>`);
            }
        });
    },

    renderPage(route, params) {
        const $content = $('#mainContent');
        const $title = $('#pageTitle');

        switch (route) {
            case 'dashboard':
                $title.text('Dashboard');
                this.setBreadcrumbs([]);
                this.renderDashboard($content);
                break;
            case 'jam':
                $title.text('Data Jam Belajar');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Jam Belajar' }]);
                this.renderJam($content);
                break;
            case 'mapel':
                $title.text('Data Mata Pelajaran');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Mapel' }]);
                this.renderMaster('mapel', $content, { title: 'Mata Pelajaran', field1: 'kode_mapel', label1: 'Kode Mapel', field2: 'nama_mapel', label2: 'Nama Mapel' });
                break;
            case 'kelas':
                $title.text('Data Kelas');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Kelas' }]);
                this.renderMaster('kelas', $content, { title: 'Data Kelas', field1: 'rombel', label1: 'Rombel', field2: 'nama_kelas', label2: 'Nama Kelas', isRombel: true });
                break;
            case 'guru':
                $title.text('Data Guru');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Guru' }]);
                this.renderMaster('guru', $content, { title: 'Data Guru', field1: 'kode_guru', label1: 'Kode Guru', field2: 'nama_guru', label2: 'Nama Guru' });
                break;
            case 'distribusi':
                $title.text('Distribusi Mengajar');
                this.setBreadcrumbs([{ label: 'Penugasan' }, { label: 'Distribusi JP' }]);
                this.renderDistribusi($content);
                break;
            case 'kesediaan':
                $title.text('Kesediaan Mengajar');
                this.setBreadcrumbs([{ label: 'Penugasan' }, { label: 'Kesediaan Guru' }]);
                this.renderKesediaan($content);
                break;
            case 'jadwal':
                $title.text('Manajemen Jadwal');
                this.setBreadcrumbs([{ label: 'Jadwal' }, { label: 'Generate & Review' }]);
                this.renderJadwal($content);
                break;
            case 'akses_modul':
                $title.text('Akses Modul');
                this.setBreadcrumbs([{ label: 'Pengaturan' }, { label: 'Akses Modul' }]);
                if (window.ModuleRBAC) ModuleRBAC.renderAccessPage($content);
                break;
            default:
                $content.html('<div class="sch-empty"><h3>Halaman Tidak Ditemukan</h3></div>');
        }
        if (window.ModuleRBAC && route !== 'akses_modul') {
            ModuleRBAC.applyViewOnlyGuard($content, route);
        }
    },

    // ==============================================
    // DASHBOARD VIEWS
    // ==============================================

    renderDashboard($container) {
        $container.html(`
            <div class="sch-stats-grid">
                <div class="sch-stat-card">
                    <div class="sch-stat-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                    </div>
                    <div class="sch-stat-info">
                        <h4 id="dashGuru">-</h4>
                        <p>Total Guru</p>
                    </div>
                </div>
                <div class="sch-stat-card">
                    <div class="sch-stat-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
                    </div>
                    <div class="sch-stat-info">
                        <h4 id="dashKelas">-</h4>
                        <p>Total Kelas</p>
                    </div>
                </div>
                <div class="sch-stat-card">
                    <div class="sch-stat-icon">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="sch-stat-info">
                        <h4 id="dashKeb">-</h4>
                        <p>Kebutuhan JP Sekolah</p>
                    </div>
                </div>
            </div>
            
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Aksi Cepat</h3>
                </div>
                <div class="sch-card-body" style="display:flex;gap:12px;flex-wrap:wrap">
                    <button class="btn btn-outline" onclick="Schedule.navigate('distribusi')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg> Atur Penugasan
                    </button>
                    <button class="btn btn-outline" onclick="Schedule.navigate('kesediaan')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><path d="M9 16l2 2 4-4"/></svg> Matriks Kesediaan
                    </button>
                    <button class="btn btn-primary" onclick="Schedule.navigate('jadwal')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg> Lihat & Generate Jadwal
                    </button>
                </div>
            </div>
        `);

        this.api('jadwal.php?action=stats').done(res => {
            if (res.success) {
                $('#dashGuru').text(res.data.total_guru);
                $('#dashKelas').text(res.data.total_kelas);
                $('#dashKeb').text(res.data.total_kebutuhan_jp_sekolah + ' Jam');
            }
        });
    },


    // ==============================================
    // GENERIC MASTER VIEWS (Mapel, Kelas, Guru)
    // ==============================================

    renderMaster(type, $container, meta) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>${meta.title}</h3>
                    <div class="sch-toolbar">
                        <button class="btn btn-outline" onclick="Schedule.exportData('${type}', '${meta.label1}', '${meta.label2}', '${meta.field1}', '${meta.field2}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Export</button>
                        <button class="btn btn-outline" onclick="Schedule.importData('${type}')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Import</button>
                        <button class="btn btn-primary" onclick="Schedule.formMaster('${type}', null, '${meta.field1}','${meta.label1}','${meta.field2}','${meta.label2}', ${meta.isRombel})">Tambah Baru</button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div class="sch-table-wrapper" id="${type}Table"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat data...</h3></div></div>
                </div>
            </div>
        `);
        this.loadMaster(type, meta);
    },

    loadMaster(type, meta) {
        this.api(type + '.php?action=list').done(res => {
            if (!res.data.length) {
                $('#' + type + 'Table').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada data</h3><p>Data belum ditambahkan ke dalam sistem.</p></div>');
                return;
            }
            // Add a global memory reference for export
            this.state[type + 'Data'] = res.data;

            const rows = res.data.map(d => `
                <tr>
                    <td>${d[meta.field1]}</td>
                    <td><strong>${d[meta.field2]}</strong></td>
                    <td style="width:120px">
                        <div class="sch-actions">
                            <button class="sch-btn-icon" onclick="Schedule.formMaster('${type}', ${d.id}, '${meta.field1}','${meta.label1}','${meta.field2}','${meta.label2}', ${meta.isRombel}, '${d[meta.field1]}', '${d[meta.field2]}')" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="sch-btn-icon danger" onclick="Schedule.deleteMaster('${type}', ${d.id})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                        </div>
                    </td>
                </tr>
            `).join('');

            $('#' + type + 'Table').html(`
                <table class="sch-table">
                    <thead><tr><th>${meta.label1}</th><th>${meta.label2}</th><th>Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        });
    },

    formMaster(type, id, f1, l1, f2, l2, isRombel, val1='', val2='') {
        let input1Html = `<input class="form-input" id="fmInput1" required value="${val1}">`;
        if (isRombel) {
            let opts = '';
            for(let i=1; i<=12; i++) opts += `<option value="${i}" ${val1==i?'selected':''}>Rombel ${i}</option>`;
            input1Html = `<select class="form-select" id="fmInput1">${opts}</select>`;
        }

        EModal.form({
            title: id ? 'Edit Data' : 'Tambah Data',
            form: `
                <input type="hidden" id="fmId" value="${id || ''}">
                <div class="sch-form-row">
                    <div class="form-group"><label>${l1}</label>${input1Html}</div>
                    <div class="form-group"><label>${l2}</label><input class="form-input" id="fmInput2" required value="${val2}"></div>
                </div>
            `,
            onConfirm: () => {
                const data = { id: $('#fmId').val() };
                data[f1] = $('#fmInput1').val();
                data[f2] = $('#fmInput2').val();
                
                const action = id ? 'update' : 'create';
                this.api(type + '.php?action=' + action, { method: 'POST', data }).done(res => {
                    if (res.success) {
                        EModal.closeAll();
                        this.reloadCurrentPage();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    }
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message });
                });
                return false; // Prevent auto close to wait for API
            }
        });
    },

    deleteMaster(type, id) {
        EModal.confirm({
            title: 'Hapus Data',
            message: 'Yakin menghapus data ini? Semua data terkait (Distribusi/Kesediaan) mungkin ikut terhapus.',
            type: 'danger',
            onConfirm: () => {
                this.api(type + '.php?action=delete', { method: 'POST', data: {id} }).done(res => {
                    this.reloadCurrentPage();
                    EModal.toast({ type: 'success', message: 'Dihapus' });
                });
            }
        });
    },

    // ==============================================
    // JAM BELAJAR VIEWS
    // ==============================================
    renderJam($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Daftar Jam Belajar</h3>
                    <div class="sch-toolbar">
                        <button class="btn btn-outline" onclick="Schedule.exportData('jam')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Export</button>
                        <button class="btn btn-outline" onclick="Schedule.importData('jam')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Import</button>
                        <button class="btn btn-outline" id="btnCopyJam">Salin Data Hari</button>
                        <button class="btn btn-primary" onclick="Schedule.formJam()">Tambah Jam</button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div class="sch-table-wrapper" id="jamTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat data...</h3></div></div>
                </div>
            </div>
        `);
        
        $('#btnCopyJam').on('click', () => {
            EModal.form({
                title: 'Salin Jam Belajar',
                form: `
                    <div class="form-group"><label>Dari Hari (Sumber)</label>
                        <select class="form-select" id="copySrc"><option>Senin</option><option>Selasa</option><option>Rabu</option><option>Kamis</option><option>Jumat</option><option>Sabtu</option></select>
                    </div>
                    <div class="form-group"><label>Ke Hari (Target)</label>
                        <select class="form-select" id="copyTgt"><option>Senin</option><option>Selasa</option><option>Rabu</option><option>Kamis</option><option>Jumat</option><option>Sabtu</option></select>
                    </div>
                    <p style="color:var(--text-muted);font-size:0.8rem">Data target yang sudah ada akan dihapus dan ditimpa secara penuh.</p>
                `,
                onConfirm: () => {
                    const data = { source_hari: $('#copySrc').val(), target_hari: $('#copyTgt').val() };
                    this.api('jam.php?action=copy', {method:'POST', data}).done(res => {
                        EModal.closeAll();
                        this.reloadCurrentPage();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: 'Data jam berhasil disalin.' });
                    });
                    return false;
                }
            });
        });

        this.api('jam.php?action=list').done(res => {
            this.state.jamData = res.data;
            if (!res.data.length) { $('#jamTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Belum ada jam belajar</h3><p>Tambahkan jam belajar per hari untuk menyusun blok jadwal.</p></div>'); return; }
            
            const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            let maxJamKe = 0;
            res.data.forEach(d => {
                if (parseInt(d.jam_ke) > maxJamKe) maxJamKe = parseInt(d.jam_ke);
            });

            if (maxJamKe === 0) maxJamKe = 1;

            let html = '<div style="overflow-x:auto"><table class="sch-table matrix-table" style="min-width:1000px;border-collapse:collapse;width:100%"><thead><tr><th style="width:80px;text-align:center;border-bottom:2px solid var(--border-color);padding:12px;background:#f8fafc">Jam Ke</th>';
            days.forEach(day => {
                html += `<th style="text-align:center;border-bottom:2px solid var(--border-color);padding:12px;background:#f8fafc">${day}</th>`;
            });
            html += '</tr></thead><tbody>';

            for (let i = 1; i <= maxJamKe; i++) {
                html += `<tr><td style="text-align:center;font-weight:bold;border-bottom:1px solid var(--border-color);padding:12px">${i}</td>`;
                days.forEach(day => {
                    const cell = res.data.find(x => x.hari === day && parseInt(x.jam_ke) === i);
                    if (cell) {
                        html += `<td style="border-bottom:1px solid var(--border-color);padding:8px">
                            <div style="padding:10px;border:1px solid var(--border-color);border-radius:8px;background:${cell.tipe !== 'Pembelajaran' ? '#FFF3E0' : '#fff'};position:relative;min-height:85px;box-shadow:0 1px 2px rgba(0,0,0,0.05)">
                                <div style="font-size:0.7rem;padding:3px 6px;border-radius:4px;background:rgba(0,0,0,0.05);display:inline-block;margin-bottom:6px;color:var(--text-muted);font-weight:500">${cell.tipe}</div>
                                <div style="font-weight:600;font-size:0.85rem;margin-bottom:12px;color:${cell.tipe !== 'Pembelajaran' ? '#E65100' : 'var(--text-main)'};line-height:1.3">${cell.nama_jam}</div>
                                <div class="sch-actions" style="position:absolute;bottom:8px;right:8px;gap:6px;display:flex">
                                    <button class="sch-btn-icon" style="width:26px;height:26px;background:#f1f5f9;border-radius:4px;display:flex;align-items:center;justify-content:center" onclick="Schedule.formJam(${cell.id})" title="Edit"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                    <button class="sch-btn-icon danger" style="width:26px;height:26px;background:#FEE2E2;color:#DC2626;border-radius:4px;display:flex;align-items:center;justify-content:center" onclick="Schedule.deleteMaster('jam', ${cell.id})" title="Hapus"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                                </div>
                            </div>
                        </td>`;
                    } else {
                        html += `<td style="background:#fafafa;border-bottom:1px solid var(--border-color);padding:8px">
                            <div style="height:100%;min-height:85px;display:flex;align-items:center;justify-content:center;color:#ccc;font-size:0.8rem;border:1px dashed #e2e8f0;border-radius:8px">
                                Kosong
                            </div>
                        </td>`;
                    }
                });
                html += '</tr>';
            }
            html += '</tbody></table></div>';
            $('#jamTable').html(html);
        });
    },

    formJam(id = null) {
        let isEdit = id !== null;
        EModal.form({
            title: isEdit ? 'Edit Jam Belajar' : 'Tambah Jam Belajar',
            form: `
                <input type="hidden" id="fId" value="${id || ''}">
                <div class="sch-form-row">
                    <div class="form-group"><label>Hari</label><select class="form-select" id="fHari"><option>Senin</option><option>Selasa</option><option>Rabu</option><option>Kamis</option><option>Jumat</option><option>Sabtu</option></select></div>
                    <div class="form-group"><label>Jam Ke</label><input type="number" class="form-input" id="fJamKe" min="1" required></div>
                </div>
                <div class="form-group"><label>Tipe</label>
                    <select class="form-select" id="fTipe">
                        <option value="Pembelajaran">Pembelajaran (Bisa diisi Mapel)</option>
                        <option value="Istirahat">Istirahat</option>
                        <option value="Upacara">Upacara</option>
                        <option value="Pembiasaan">Pembiasaan</option>
                    </select>
                </div>
                <div class="form-group"><label>Nama Jam</label><input class="form-input" id="fNama" required placeholder="Contoh: Jam Pelajaran 1 / Upacara Bendera"></div>
            `,
            onOpen: () => {
                $('#fTipe').on('change', function() {
                    if ($(this).val() !== 'Pembelajaran') {
                        $('#fNama').val($(this).val()).prop('readonly', true).css('background', '#f1f5f9');
                    } else {
                        $('#fNama').prop('readonly', false).css('background', '#fff').val('');
                    }
                });

                if (isEdit) {
                    const row = this.state.jamData.find(x => x.id == id);
                    if(row) {
                        $('#fHari').val(row.hari); $('#fJamKe').val(row.jam_ke); 
                        $('#fTipe').val(row.tipe); $('#fNama').val(row.nama_jam);
                        if(row.tipe !== 'Pembelajaran') $('#fNama').prop('readonly', true).css('background', '#f1f5f9');
                    }
                }
            },
            onConfirm: () => {
                const data = { id: $('#fId').val(), hari: $('#fHari').val(), jam_ke: $('#fJamKe').val(), tipe: $('#fTipe').val(), nama_jam: $('#fNama').val() };
                const act = isEdit ? 'update' : 'create';
                this.api('jam.php?action=' + act, { method:'POST', data }).done(res => {
                    EModal.closeAll(); this.reloadCurrentPage();
                    EModal.toast({ type: 'success', title: 'Berhasil', message: isEdit ? 'Jam belajar diperbarui.' : 'Jam belajar ditambahkan.' });
                });
                return false;
            }
        });
    },

    // ==============================================
    // DISTRIBUSI MENGAJAR
    // ==============================================
    renderDistribusi($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Penugasan / Distribusi Mengajar</h3>
                    <div class="sch-toolbar">
                        <button class="btn btn-outline" onclick="Schedule.exportData('distribusi')">Export</button>
                        <button class="btn btn-outline" onclick="Schedule.importData('distribusi')">Import</button>
                        <button class="btn btn-primary" onclick="Schedule.formDist()">Tambah Distribusi</button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div style="margin-bottom:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between;">
                        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                            <span style="font-size:0.85rem;font-weight:600;color:var(--text-muted);">Filter:</span>
                            <select id="distFilterKelas" class="form-select" style="width:190px"><option value="">Semua Kelas</option></select>
                            
                            <button type="button" class="btn btn-sm" id="btnBukaRekapModal" onclick="Schedule.showRekapDistribusiModal()" style="display:inline-flex;align-items:center;gap:6px;background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;font-weight:600;padding:6px 13px;border-radius:8px;cursor:pointer;" title="Lihat Rekapitulasi Mengajar Semua Guru & Total JP">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                                Rekapitulasi Mengajar Guru
                            </button>

                            <div class="sch-view-switcher" style="display:inline-flex;background:#f1f5f9;border-radius:8px;padding:3px;border:1px solid #e2e8f0;">
                                <button type="button" class="btn btn-sm btn-dist-view active" id="btnDistViewTable" onclick="Schedule.setDistViewMode('table')" style="border-radius:6px;font-size:0.8rem;padding:4px 10px;font-weight:600;border:none;background:#fff;color:#0f172a;box-shadow:0 1px 2px rgba(0,0,0,0.05);cursor:pointer;">
                                    📋 Per Penugasan
                                </button>
                                <button type="button" class="btn btn-sm btn-dist-view" id="btnDistViewRekap" onclick="Schedule.setDistViewMode('rekap')" style="border-radius:6px;font-size:0.8rem;padding:4px 10px;font-weight:600;border:none;background:transparent;color:#64748b;cursor:pointer;">
                                    📊 Rekap Guru & JP
                                </button>
                            </div>
                        </div>

                        <div id="distRekapSummaryStats" style="font-size:0.82rem;color:#475569;background:#f8fafc;padding:5px 12px;border-radius:20px;border:1px solid #e2e8f0;display:inline-flex;align-items:center;gap:10px;">
                            <span>👨‍🏫 <strong id="statTotalGuruDist">0</strong> Guru Mengajar</span>
                            <span style="color:#cbd5e1;">•</span>
                            <span>⏱️ <strong id="statTotalJpDist">0</strong> Total JP</span>
                        </div>
                    </div>
                    <div class="sch-table-wrapper" id="distTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat data...</h3></div></div>
                </div>
            </div>
        `);
        
        // Fetch kelas for filter
        this.api('kelas.php?action=list').done(res => {
            res.data.forEach(k => $('#distFilterKelas').append(`<option value="${k.id}">Rombel ${k.rombel} - ${k.nama_kelas}</option>`));
        });

        $('#distFilterKelas').on('change', (e) => this.renderDistribusiTable($(e.target).val()));
        this.loadDistribusi();
    },

    loadDistribusi(kelasId = '') {
        this.api('distribusi.php?action=list').done(res => {
            this.state.distData = res.data || [];
            this.updateRekapSummaryBadge();
            const activeFilter = kelasId || $('#distFilterKelas').val() || '';
            this.renderDistribusiTable(activeFilter);
        });
    },

    updateRekapSummaryBadge() {
        const rekap = this.getRekapitulasiData('');
        const totalGuru = rekap.length;
        const totalJp = rekap.reduce((acc, g) => acc + g.total_jp, 0);
        $('#statTotalGuruDist').text(totalGuru);
        $('#statTotalJpDist').text(totalJp);
    },

    setDistViewMode(mode) {
        this.state.distViewMode = mode;
        if (mode === 'rekap') {
            $('#btnDistViewTable').css({ background: 'transparent', color: '#64748b', 'box-shadow': 'none' });
            $('#btnDistViewRekap').css({ background: '#fff', color: '#0f172a', 'box-shadow': '0 1px 2px rgba(0,0,0,0.05)' });
        } else {
            $('#btnDistViewTable').css({ background: '#fff', color: '#0f172a', 'box-shadow': '0 1px 2px rgba(0,0,0,0.05)' });
            $('#btnDistViewRekap').css({ background: 'transparent', color: '#64748b', 'box-shadow': 'none' });
        }
        const kelasId = $('#distFilterKelas').val() || '';
        this.renderDistribusiTable(kelasId);
    },

    getRekapitulasiData(filterKelasId = '') {
        let list = this.state.distData || [];
        if (filterKelasId) {
            list = list.filter(d => d.kelas_id == filterKelasId);
        }

        const guruMap = {};
        list.forEach(d => {
            const gid = d.guru_id;
            if (!guruMap[gid]) {
                guruMap[gid] = {
                    guru_id: gid,
                    nama_guru: d.nama_guru,
                    kode_guru: d.kode_guru,
                    total_jp: 0,
                    assignments: [],
                    kelasSet: new Set(),
                    mapelSet: new Set()
                };
            }
            const jp = parseInt(d.jp, 10) || 0;
            guruMap[gid].total_jp += jp;
            guruMap[gid].assignments.push({
                id: d.id,
                kelas_id: d.kelas_id,
                nama_kelas: d.nama_kelas,
                rombel: d.rombel,
                mapel_id: d.mapel_id,
                nama_mapel: d.nama_mapel,
                jp: jp
            });
            if (d.nama_kelas) guruMap[gid].kelasSet.add(d.nama_kelas);
            if (d.nama_mapel) guruMap[gid].mapelSet.add(d.nama_mapel);
        });

        return Object.values(guruMap).sort((a, b) => a.nama_guru.localeCompare(b.nama_guru));
    },

    renderDistribusiTable(kelasId = '') {
        const mode = this.state.distViewMode || 'table';

        // Rekapitulasi View
        if (mode === 'rekap') {
            const rekap = this.getRekapitulasiData(kelasId);
            if (!rekap.length) {
                $('#distTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada data rekapitulasi</h3><p>Pilih kelas lain atau tambahkan penugasan baru.</p></div>');
                return;
            }

            let totalJpSemua = 0;
            let html = '<table class="sch-table"><thead><tr>';
            html += '<th style="width:40px;text-align:center">No</th>';
            html += '<th style="min-width:200px">Guru</th>';
            html += '<th>Mengajar di Mana Saja (Kelas & Mata Pelajaran)</th>';
            html += '<th style="width:110px;text-align:center">Jumlah Kelas</th>';
            html += '<th style="width:120px;text-align:center">Total JP</th>';
            html += '</tr></thead><tbody>';

            rekap.forEach((g, i) => {
                totalJpSemua += g.total_jp;
                const badges = g.assignments.map(a => `
                    <span style="display:inline-flex;align-items:center;gap:5px;background:#f8fafc;border:1px solid #cbd5e1;padding:3px 8px;border-radius:6px;font-size:12px;margin:2px 3px 2px 0;">
                        <span style="background:#0284c7;color:#fff;font-weight:700;padding:1px 5px;border-radius:4px;font-size:10px;">${this.escapeHtml(a.nama_kelas)}</span>
                        <span style="color:#1e293b;font-weight:500;">${this.escapeHtml(a.nama_mapel)}</span>
                        <span style="background:#fef3c7;color:#b45309;font-weight:700;padding:1px 5px;border-radius:4px;font-size:11px;">${a.jp} JP</span>
                    </span>
                `).join('');

                const isStandard = g.total_jp >= 24;
                const badgeJp = `<span style="display:inline-flex;align-items:center;justify-content:center;padding:4px 12px;border-radius:12px;font-weight:700;font-size:13px;${isStandard ? 'background:#dcfce7;color:#15803d;border:1px solid #86efac;' : 'background:#fef3c7;color:#b45309;border:1px solid #fde68a;'}" title="${isStandard ? 'Memenuhi standar 24 JP' : 'Kurang dari 24 JP'}">${g.total_jp} JP</span>`;

                html += `<tr>
                    <td style="text-align:center">${i+1}</td>
                    <td>
                        <strong>${this.escapeHtml(g.nama_guru)}</strong>
                        <br><small style="color:var(--text-muted)">${this.escapeHtml(g.kode_guru || '-')}</small>
                    </td>
                    <td>
                        <div style="display:flex;flex-wrap:wrap;align-items:center;">${badges}</div>
                        <div style="font-size:11px;color:#64748b;margin-top:4px;">
                            Mengajar <strong>${g.kelasSet.size} Kelas</strong>: ${Array.from(g.kelasSet).map(k=>this.escapeHtml(k)).join(', ')} • <strong>${g.mapelSet.size} Mapel</strong>: ${Array.from(g.mapelSet).map(m=>this.escapeHtml(m)).join(', ')}
                        </div>
                    </td>
                    <td style="text-align:center;font-weight:600;color:#334155;">${g.kelasSet.size} Kelas</td>
                    <td style="text-align:center;">${badgeJp}</td>
                </tr>`;
            });

            html += `</tbody><tfoot><tr>
                <td colspan="3" style="text-align:right;font-weight:700">Total: ${rekap.length} Guru Mengajar</td>
                <td style="text-align:center;font-weight:700">-</td>
                <td style="text-align:center;font-weight:700;color:var(--primary-dark)">${totalJpSemua} Jam</td>
            </tr></tfoot></table>`;
            $('#distTable').html(html);
            return;
        }

        // Standard Table Mode
        let data = this.state.distData || [];
        if (kelasId) data = data.filter(d => d.kelas_id == kelasId);

        if (!data.length) {
            $('#distTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada distribusi</h3><p>Pilih kelas lain atau tambahkan penugasan baru.</p></div>');
            return;
        }

        let totalJp = 0;
        let html = '<table class="sch-table"><thead><tr><th>No</th><th>Guru</th><th>Kelas</th><th>Mata Pelajaran</th><th>JP</th><th>Aksi</th></tr></thead><tbody>';
        data.forEach((d, i) => {
            totalJp += parseInt(d.jp);
            html += `<tr>
                <td>${i+1}</td>
                <td><strong>${this.escapeHtml(d.nama_guru)}</strong><br><small style="color:var(--text-muted)">${this.escapeHtml(d.kode_guru)}</small></td>
                <td>Rbl ${this.escapeHtml(d.rombel)} - ${this.escapeHtml(d.nama_kelas)}</td>
                <td>${this.escapeHtml(d.nama_mapel)}</td>
                <td><span style="background:var(--primary-light);padding:2px 8px;border-radius:12px;font-weight:600">${d.jp}</span></td>
                <td>
                    <div class="sch-actions">
                        <button class="sch-btn-icon" onclick="Schedule.formDist(${d.id})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        <button class="sch-btn-icon danger" onclick="Schedule.deleteMaster('distribusi', ${d.id})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                    </div>
                </td>
            </tr>`;
        });
        html += `</tbody><tfoot><tr><td colspan="4" style="text-align:right;font-weight:700">Total JP:</td><td colspan="2" style="font-weight:700;color:var(--primary-dark)">${totalJp} Jam</td></tr></tfoot></table>`;
        $('#distTable').html(html);
    },

    showRekapDistribusiModal() {
        const rekapList = this.getRekapitulasiData('');
        if (!rekapList.length) {
            alert('Belum ada data penugasan mengajar untuk direkap.');
            return;
        }

        const totalGuru = rekapList.length;
        const totalJp = rekapList.reduce((acc, g) => acc + g.total_jp, 0);
        const rataRataJp = (totalJp / (totalGuru || 1)).toFixed(1);
        const guruStandar = rekapList.filter(g => g.total_jp >= 24).length;

        const modalHtml = `
            <div style="margin-bottom:12px;">
                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(160px, 1fr));gap:12px;margin-bottom:16px;">
                    <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#0369a1;text-transform:uppercase;">Total Guru</div>
                        <div style="font-size:22px;font-weight:700;color:#0284c7;margin-top:2px;">${totalGuru} <span style="font-size:13px;font-weight:normal;">Guru</span></div>
                    </div>
                    <div style="background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#92400e;text-transform:uppercase;">Total JP</div>
                        <div style="font-size:22px;font-weight:700;color:#b45309;margin-top:2px;">${totalJp} <span style="font-size:13px;font-weight:normal;">JP</span></div>
                    </div>
                    <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#6d28d9;text-transform:uppercase;">Rata-rata JP</div>
                        <div style="font-size:22px;font-weight:700;color:#7c3aed;margin-top:2px;">${rataRataJp} <span style="font-size:13px;font-weight:normal;">JP</span></div>
                    </div>
                    <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#047857;text-transform:uppercase;">&ge; 24 JP</div>
                        <div style="font-size:22px;font-weight:700;color:#059669;margin-top:2px;">${guruStandar} <span style="font-size:13px;font-weight:normal;">Guru</span></div>
                    </div>
                </div>

                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
                    <div style="position:relative;flex:1;max-width:300px;">
                        <input type="text" id="rekapModalSearchInput" class="form-input" placeholder="🔍 Cari guru, kelas, mapel..." oninput="Schedule.filterRekapModalTable(this.value)" style="font-size:0.85rem;padding:7px 12px;">
                    </div>
                    <div style="display:flex;gap:8px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="Schedule.printRekapDistribusi()" style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;">
                            🖨️ Cetak Rekap
                        </button>
                    </div>
                </div>

                <div style="max-height:52vh;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;" id="rekapModalTableWrapper">
                    ${this.buildRekapTableHtml(rekapList)}
                </div>
            </div>
        `;

        if (window.EModal && EModal.form) {
            EModal.form({
                title: 'Rekapitulasi Distribusi Mengajar Guru & Total JP',
                size: 'xl',
                form: modalHtml,
                confirmText: 'Tutup',
                cancelText: 'Batal',
                onOpen: () => { $('.emodal-footer .btn-ghost').hide(); },
                onConfirm: () => { EModal.closeAll(); return true; }
            });
        }
    },

    buildRekapTableHtml(rekapList) {
        let totalJpSemua = 0;
        let html = '<table class="sch-table" style="margin-bottom:0;" id="tableRekapData"><thead><tr>';
        html += '<th style="width:40px;text-align:center">No</th>';
        html += '<th style="min-width:200px">Guru</th>';
        html += '<th>Mengajar di Mana Saja (Kelas & Mata Pelajaran)</th>';
        html += '<th style="width:110px;text-align:center">Jumlah Kelas</th>';
        html += '<th style="width:110px;text-align:center">Total JP</th>';
        html += '</tr></thead><tbody>';

        rekapList.forEach((g, i) => {
            totalJpSemua += g.total_jp;
            const badges = g.assignments.map(a => `
                <span style="display:inline-flex;align-items:center;gap:5px;background:#f8fafc;border:1px solid #cbd5e1;padding:3px 8px;border-radius:6px;font-size:12px;margin:2px 3px 2px 0;">
                    <span style="background:#0284c7;color:#fff;font-weight:700;padding:1px 5px;border-radius:4px;font-size:10px;">${this.escapeHtml(a.nama_kelas)}</span>
                    <span style="color:#1e293b;font-weight:500;">${this.escapeHtml(a.nama_mapel)}</span>
                    <span style="background:#fef3c7;color:#b45309;font-weight:700;padding:1px 5px;border-radius:4px;font-size:11px;">${a.jp} JP</span>
                </span>
            `).join('');

            const isStandard = g.total_jp >= 24;
            const badgeJp = `<span style="display:inline-flex;align-items:center;justify-content:center;padding:4px 12px;border-radius:12px;font-weight:700;font-size:13px;${isStandard ? 'background:#dcfce7;color:#15803d;border:1px solid #86efac;' : 'background:#fef3c7;color:#b45309;border:1px solid #fde68a;'}" title="${isStandard ? 'Memenuhi standar 24 JP' : 'Kurang dari 24 JP'}">${g.total_jp} JP</span>`;

            html += `<tr class="rekap-row" data-search="${this.escapeHtml((g.nama_guru + ' ' + (g.kode_guru||'') + ' ' + Array.from(g.kelasSet).join(' ') + ' ' + Array.from(g.mapelSet).join(' ')).toLowerCase())}">
                <td style="text-align:center">${i+1}</td>
                <td>
                    <strong>${this.escapeHtml(g.nama_guru)}</strong>
                    <br><small style="color:var(--text-muted)">${this.escapeHtml(g.kode_guru || '-')}</small>
                </td>
                <td>
                    <div style="display:flex;flex-wrap:wrap;align-items:center;">${badges}</div>
                    <div style="font-size:11px;color:#64748b;margin-top:4px;">
                        Mengajar <strong>${g.kelasSet.size} Kelas</strong>: ${Array.from(g.kelasSet).map(k=>this.escapeHtml(k)).join(', ')} • <strong>${g.mapelSet.size} Mapel</strong>: ${Array.from(g.mapelSet).map(m=>this.escapeHtml(m)).join(', ')}
                    </div>
                </td>
                <td style="text-align:center;font-weight:600;color:#334155;">${g.kelasSet.size} Kelas</td>
                <td style="text-align:center;">${badgeJp}</td>
            </tr>`;
        });

        html += `</tbody><tfoot><tr>
            <td colspan="3" style="text-align:right;font-weight:700">Total: ${rekapList.length} Guru Mengajar</td>
            <td style="text-align:center;font-weight:700">-</td>
            <td style="text-align:center;font-weight:700;color:var(--primary-dark)">${totalJpSemua} Jam</td>
        </tr></tfoot></table>`;
        return html;
    },

    filterRekapModalTable(query) {
        const q = (query || '').toLowerCase().trim();
        $('#tableRekapData tbody tr.rekap-row').each(function() {
            const rowSearch = $(this).data('search') || '';
            if (!q || rowSearch.includes(q)) {
                $(this).show();
            } else {
                $(this).hide();
            }
        });
    },

    printRekapDistribusi() {
        const rekap = this.getRekapitulasiData('');
        if (!rekap.length) return;
        const totalGuru = rekap.length;
        const totalJp = rekap.reduce((acc, g) => acc + g.total_jp, 0);

        const rows = rekap.map((g, i) => `
            <tr>
                <td style="text-align:center;padding:6px;border:1px solid #333;">${i+1}</td>
                <td style="padding:6px;border:1px solid #333;"><strong>${this.escapeHtml(g.nama_guru)}</strong><br><small style="color:#555;">${this.escapeHtml(g.kode_guru||'-')}</small></td>
                <td style="padding:6px;border:1px solid #333;">
                    ${g.assignments.map(a => `<span style="display:inline-block;margin-right:8px;margin-bottom:2px;">• <strong>${this.escapeHtml(a.nama_kelas)}</strong>: ${this.escapeHtml(a.nama_mapel)} (<strong>${a.jp} JP</strong>)</span>`).join('<br>')}
                </td>
                <td style="text-align:center;padding:6px;border:1px solid #333;">${g.kelasSet.size} Kelas</td>
                <td style="text-align:center;padding:6px;border:1px solid #333;font-weight:bold;">${g.total_jp} JP</td>
            </tr>
        `).join('');

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Rekapitulasi Penugasan Mengajar Guru</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 20px; color: #111; }
                    h2 { margin: 0 0 6px 0; text-align: center; text-transform: uppercase; font-size: 16px; }
                    .sub { text-align: center; color: #444; margin-bottom: 20px; font-size: 12px; }
                    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
                    th { background: #f1f5f9; padding: 8px; border: 1px solid #333; }
                    tfoot td { font-weight: bold; background: #f8fafc; padding: 8px; border: 1px solid #333; }
                    @media print { @page { size: landscape; margin: 12mm; } }
                </style>
            </head>
            <body>
                <h2>Rekapitulasi Penugasan / Distribusi Mengajar Guru</h2>
                <div class="sub">Total: <strong>${totalGuru}</strong> Guru Mengajar • Total Beban: <strong>${totalJp}</strong> Jam Pelajaran (JP)</div>
                <table>
                    <thead>
                        <tr>
                            <th style="width:35px;">No</th>
                            <th style="width:220px;">Nama Guru</th>
                            <th>Mengajar di Mana Saja (Kelas & Mata Pelajaran)</th>
                            <th style="width:90px;">Jml Kelas</th>
                            <th style="width:80px;">Total JP</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                    <tfoot>
                        <tr>
                            <td colspan="3" style="text-align:right;">Total Keseluruhan:</td>
                            <td style="text-align:center;">-</td>
                            <td style="text-align:center;">${totalJp} JP</td>
                        </tr>
                    </tfoot>
                </table>
                <script>window.onload = function() { window.print(); }<\/script>
            </body>
            </html>
        `);
        printWin.document.close();
    },

    formDist(id = null) {
        // Prepare options
        let optG = '', optK = '', optM = '';
        
        let promiseG = this.api('guru.php?action=list');
        let promiseK = this.api('kelas.php?action=list');
        let promiseM = this.api('mapel.php?action=list');

        Promise.all([promiseG, promiseK, promiseM]).then(results => {
            results[0].data.forEach(x => optG += `<option value="${x.id}">${x.kode_guru} - ${x.nama_guru}</option>`);
            results[1].data.forEach(x => optK += `<option value="${x.id}">Rbl ${x.rombel} - ${x.nama_kelas}</option>`);
            results[2].data.forEach(x => optM += `<option value="${x.id}">${x.kode_mapel} - ${x.nama_mapel}</option>`);

            EModal.form({
                title: id ? 'Edit Distribusi' : 'Tambah Distribusi Mengajar',
                form: `
                    <input type="hidden" id="fId" value="${id || ''}">
                    <div class="form-group"><label>Pilih Guru</label><select class="form-select" id="fG" required multiple style="height:100px">${optG}</select><p style="font-size:0.75rem;color:gray;margin-top:4px">Bisa pilih lebih dari 1 guru sekaligus (Ctrl+Click)</p></div>
                    <div class="form-group"><label>Pilih Kelas</label><select class="form-select" id="fK" required multiple style="height:100px">${optK}</select><p style="font-size:0.75rem;color:gray;margin-top:4px">Bisa pilih lebih dari 1 kelas sekaligus (Ctrl+Click)</p></div>
                    <div class="sch-form-row">
                        <div class="form-group"><label>Mata Pelajaran</label><select class="form-select" id="fM" required>${optM}</select></div>
                        <div class="form-group"><label>Jumlah JP</label><select class="form-select" id="fJp">${[1,2,3,4,5,6,7].map(j=>'<option value="'+j+'">'+j+' JP</option>').join('')}</select></div>
                    </div>
                `,
                onOpen: () => {
                    if (id) {
                        const row = this.state.distData.find(x => x.id == id);
                        if(row) { 
                            $('#fG').val(row.guru_id).prop('multiple', false).css('height','auto'); 
                            $('#fK').val([row.kelas_id]).prop('multiple', false).css('height','auto'); 
                            $('#fM').val(row.mapel_id); 
                            $('#fJp').val(row.jp); 
                        }
                    }
                },
                onConfirm: () => {
                    const gIdVal = $('#fG').val(), mId = $('#fM').val(), jp = $('#fJp').val();
                    const kIdsVal = $('#fK').val();
                    if(!gIdVal || !mId || !kIdsVal || (Array.isArray(kIdsVal) && kIdsVal.length===0) || (Array.isArray(gIdVal) && gIdVal.length===0)) return false;

                    let targetAction = id ? 'update' : 'create';
                    
                    if (id) {
                        let gId = Array.isArray(gIdVal) ? gIdVal[0] : gIdVal;
                        let kId = Array.isArray(kIdsVal) ? kIdsVal[0] : kIdsVal;
                        let data = { id: id, guru_id: gId, kelas_id: kId, mapel_id: mId, jp: jp };
                        this.api('distribusi.php?action=update', {method:'POST', data}).done(() => {
                            EModal.closeAll(); this.reloadCurrentPage();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: 'Distribusi diperbarui.' });
                        });
                    } else {
                        const gIds = Array.isArray(gIdVal) ? gIdVal : [gIdVal];
                        const kIds = Array.isArray(kIdsVal) ? kIdsVal : [kIdsVal];
                        
                        let requests = [];
                        gIds.forEach(gId => {
                            kIds.forEach(kId => {
                                let data = { guru_id: gId, kelas_id: kId, mapel_id: mId, jp: jp };
                                requests.push(this.api('distribusi.php?action=create', {method:'POST', data}));
                            });
                        });

                        Promise.all(requests).then(() => {
                            EModal.closeAll(); this.reloadCurrentPage();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: 'Distribusi berhasil ditambahkan.' });
                        });
                    }
                    return false;
                }
            });
        });
    },

    // ==============================================
    // ==============================================
    // KESEDIAAN GURU
    // ==============================================
    renderKesediaan($container) {
        const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('kesediaan');
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Matriks Ketersediaan Guru</h3>
                    <div class="sch-toolbar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                        ${canEdit ? `
                        <button class="btn btn-sm" id="btnBulkDeleteKesediaan" style="display:none;background:#fee2e2;color:#dc2626;border:1px solid #fca5a5;font-weight:600;" onclick="Schedule.bulkDeleteKesediaan()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:2px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg> Hapus Terpilih (<span id="bulkKesediaanCount">0</span>)
                        </button>
                        <button class="btn btn-sm" style="background:#fef2f2;color:#ef4444;border:1px solid #fecaca;font-weight:600;" onclick="Schedule.clearAllKesediaan()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:2px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Hapus Semua
                        </button>
                        ` : ''}
                        <button class="btn btn-outline" onclick="Schedule.exportData('kesediaan')">Export</button>
                        ${canEdit ? `<button class="btn btn-outline" onclick="Schedule.importData('kesediaan')">Import</button>` : ''}
                    </div>
                </div>
                <div class="sch-card-body">
                    <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:16px">${canEdit ? 'Pilih hari dimana guru <strong>siap</strong> untuk mengajar. Hari yang kosong dan tipe non-pembelajaran diabaikan.' : 'Menampilkan jam ketersediaan mengajar yang sudah ditetapkan (mode lihat saja).'}</p>
                    <div class="matrix-container" id="kesediaanTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat matriks...</h3></div></div>
                    ${canEdit ? `<div style="margin-top:20px;text-align:right">
                        <button class="btn btn-primary" id="btnSaveKesediaan" style="display:none">Simpan Ketersediaan</button>
                    </div>` : ''}
                </div>
            </div>
        `);

        // Fetch jam and guru kesediaan
        Promise.all([
            this.api('jam.php?action=list'),
            this.api('kesediaan.php?action=list')
        ]).then(res => {
            const jams = res[0].data.filter(j => j.tipe === 'Pembelajaran'); // Only learning block
            const data = res[1].data;
            this.state.jamMatrixData = jams;
            
            // grouping jams by Hari
            let daysMap = {};
            jams.forEach(j => { if(!daysMap[j.hari]) daysMap[j.hari] = []; daysMap[j.hari].push(j); });
            const days = Object.keys(daysMap);

            if (!data.length || !jams.length) { $('#kesediaanTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Master Jam / Guru belum lengkap</h3><p>Pastikan jam belajar harian dan data guru sudah disiapkan terlebih dahulu.</p></div>'); return; }

            let html = '<table class="matrix-table"><thead><tr>';
            if (canEdit) {
                html += '<th style="width:40px;text-align:center"><input type="checkbox" id="selectAllKesediaanGuru" onchange="Schedule.toggleSelectAllKesediaanGuru(this.checked)" title="Pilih Semua Guru"></th>';
            }
            html += '<th style="min-width:150px;text-align:left">Nama Guru</th>';
            if (canEdit) {
                html += '<th style="width:110px;text-align:center">Aksi</th>';
            }
            days.forEach(d => html += `<th>${d} <br><small style="font-weight:400">Jam: ${daysMap[d].map(j=>j.jam_ke).join(',')}</small></th>`);
            html += '</tr></thead><tbody>';

            data.forEach(g => {
                const escapedName = this.escapeHtml ? this.escapeHtml(g.nama_guru) : g.nama_guru;
                html += `<tr data-gid="${g.id}">`;
                if (canEdit) {
                    html += `<td style="text-align:center"><input type="checkbox" class="ks-guru-cb" value="${g.id}" onchange="Schedule.updateBulkDeleteKesediaanState()"></td>`;
                }
                html += `<td style="text-align:left"><strong>${escapedName}</strong><br><small>${g.kode_guru}</small></td>`;
                if (canEdit) {
                    html += `<td style="text-align:center">
                        <div style="display:flex;gap:4px;justify-content:center;align-items:center">
                            <button class="btn btn-sm btn-outline" onclick="Schedule.checkAllRow(${g.id}, true)" title="Pilih Semua Jam">All</button>
                            <button class="btn btn-sm btn-outline" onclick="Schedule.checkAllRow(${g.id}, false)" title="Kosongkan Jam">0</button>
                            <button class="btn btn-sm" style="background:#fee2e2;color:#dc2626;border:1px solid #fca5a5;padding:2px 6px;" onclick="Schedule.deleteSingleKesediaan(${g.id}, '${escapedName.replace(/'/g, "\\'")}')" title="Hapus ketersediaan guru ini">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                        </div>
                    </td>`;
                }
                
                days.forEach(d => {
                    html += `<td><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center">`;
                    daysMap[d].forEach(j => {
                        const isChecked = g.jam_ids.includes(j.id) ? 'checked' : '';
                        html += `
                        <label title="Jam ${j.jam_ke}" ${canEdit ? '' : 'style="pointer-events:none;cursor:default;"'}>
                            <input type="checkbox" ${canEdit ? '' : 'disabled'} class="matrix-checkbox jcb-${g.id}" style="display:none" value="${j.id}" ${isChecked}>
                            <div class="chk-btn" ${canEdit ? '' : 'style="cursor:default;"'}>${j.jam_ke}</div>
                        </label>`;
                    });
                    html += `</div></td>`;
                });
                html += '</tr>';
            });
            html += '</tbody></table>';

            $('#kesediaanTable').html(html);
            if (canEdit) {
                this.updateBulkDeleteKesediaanState();
                $('#btnSaveKesediaan').show().on('click', () => this.saveKesediaan(data));
            }
        });
    },

    toggleSelectAllKesediaanGuru(checked) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) return;
        $('.ks-guru-cb').prop('checked', checked);
        this.updateBulkDeleteKesediaanState();
    },

    updateBulkDeleteKesediaanState() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) {
            $('#btnBulkDeleteKesediaan').hide();
            return;
        }
        const selectedCount = $('.ks-guru-cb:checked').length;
        const totalCount = $('.ks-guru-cb').length;
        $('#selectAllKesediaanGuru').prop('checked', totalCount > 0 && selectedCount === totalCount);
        if (selectedCount > 0) {
            $('#bulkKesediaanCount').text(selectedCount);
            $('#btnBulkDeleteKesediaan').show();
        } else {
            $('#btnBulkDeleteKesediaan').hide();
        }
    },

    deleteSingleKesediaan(gid, namaGuru) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) return;
        EModal.confirm({
            title: 'Hapus Ketersediaan Guru',
            message: `Yakin ingin menghapus semua jam ketersediaan mengajar untuk <strong>${namaGuru}</strong>?`,
            onConfirm: () => {
                this.api('kesediaan.php?action=delete_single', {
                    method: 'POST',
                    data: { guru_id: gid }
                }).done(res => {
                    $(`.jcb-${gid}`).prop('checked', false);
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Ketersediaan guru berhasil dihapus' });
                    this.navigate('kesediaan');
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus ketersediaan guru' });
                });
            }
        });
    },

    bulkDeleteKesediaan() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) return;
        const selectedGids = [];
        $('.ks-guru-cb:checked').each(function() {
            selectedGids.push(parseInt($(this).val()));
        });
        if (selectedGids.length === 0) return;

        EModal.confirm({
            title: 'Hapus Ketersediaan Terpilih',
            message: `Yakin ingin menghapus ketersediaan mengajar untuk <strong>${selectedGids.length} guru</strong> yang dicentang?`,
            onConfirm: () => {
                this.api('kesediaan.php?action=delete_bulk', {
                    method: 'POST',
                    data: { guru_ids: selectedGids }
                }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Ketersediaan guru terpilih berhasil dihapus' });
                    this.navigate('kesediaan');
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus ketersediaan guru' });
                });
            }
        });
    },

    clearAllKesediaan() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) return;
        EModal.confirm({
            title: 'Hapus Semua Ketersediaan',
            message: '<strong>PERINGATAN!</strong> Yakin ingin menghapus SELURUH data ketersediaan mengajar semua guru? Tindakan ini tidak dapat dibatalkan.',
            onConfirm: () => {
                this.api('kesediaan.php?action=clear_all', {
                    method: 'POST'
                }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Semua ketersediaan mengajar berhasil dihapus' });
                    this.navigate('kesediaan');
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus semua ketersediaan' });
                });
            }
        });
    },

    checkAllRow(gid, state) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) return;
        $(`.jcb-${gid}`).prop('checked', state);
    },

    saveKesediaan(guruList) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('kesediaan')) return;
        const payload = [];
        let requests = [];
        guruList.forEach(g => {
            let jids = [];
            $(`.jcb-${g.id}:checked`).each(function() { jids.push(parseInt($(this).val())); });
            requests.push(this.api('kesediaan.php?action=save', { method:'POST', data: { guru_id: g.id, jam_ids: jids }}));
        });
        
        EModal.loading('Menyimpan matriks...');
        Promise.all(requests).then(() => {
            EModal.closeAll();
            EModal.toast({ type:'success', message:'Kesediaan disimpan.' });
        }).catch(()=>EModal.closeAll());
    },

    // ==============================================
    // ENGINE JADWAL
    // ==============================================
    renderJadwal($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <h3 style="margin:0;">Manajemen Jadwal & Generator</h3>
                    </div>
                    <div id="schLockStatusContainer" style="display:flex; align-items:center; gap:10px;">
                        <span class="badge" style="background:#f1f5f9; color:#64748b; padding:6px 12px; border-radius:20px; font-size:0.85rem;">Memeriksa status kunci...</span>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div style="display:flex;gap:12px;background:var(--bg-color);padding:20px;border-radius:12px;margin-bottom:24px;align-items:center;justify-content:space-between;flex-wrap:wrap;border:1px solid var(--border-color);">
                        <div style="max-width:650px;">
                            <h4 style="margin:0 0 6px">Engine Algoritma & Pengatur Jadwal</h4>
                            <p style="margin:0;font-size:0.85rem;color:var(--text-muted)">Padatkan slot kosong, hilangkan jam bolong di tengah hari, mematuhi kesediaan guru & blok JP. Jadwal yang telah resmi dapat dikunci agar tidak berubah.</p>
                        </div>
                        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                            <button id="btnLockJadwal" class="btn btn-outline" onclick="Schedule.toggleLockJadwal()" style="display:inline-flex;align-items:center;gap:8px;padding:10px 16px;font-size:0.95rem;font-weight:600;border-radius:8px;transition:all 0.2s;">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Memuat...
                            </button>
                            <button class="btn btn-warning" onclick="Schedule.autoFillGaps()" style="padding:10px 18px;font-size:0.95rem;display:flex;align-items:center;gap:8px;font-weight:700;" title="Otomatis isi slot jam yang masih kosong dan padatkan jadwal">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Padatkan & Isi Jam Kosong
                            </button>
                            <button id="btnGenerateJadwal" class="btn btn-primary" onclick="Schedule.generateJadwal()" style="padding:10px 20px;font-size:0.95rem;display:flex;align-items:center;gap:8px;box-shadow:0 4px 12px rgba(59,130,246,0.3);">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg> Generate Jadwal
                            </button>
                        </div>
                    </div>

                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
                        <select id="jdwFilter" class="form-select" style="max-width:300px"><option value="">Semua Kelas</option></select>
                        <div style="display:flex;gap:8px;">
                            <button class="btn btn-outline" id="btnCetakJadwal" onclick="Schedule.printJadwal()" style="display:inline-flex;align-items:center;gap:6px;">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg> Cetak PDF
                            </button>
                            <button class="btn btn-success" id="btnExportExcelJadwal" onclick="Schedule.exportJadwalExcel()" style="display:inline-flex;align-items:center;gap:6px;background:#10B981;color:white;border:none;">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Export Excel
                            </button>
                        </div>
                    </div>
                    <div id="jdwViewer"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat jadwal...</h3></div></div>
                </div>
            </div>
        `);
        
        this.api('kelas.php?action=list').done(res => {
            res.data.forEach(k => $('#jdwFilter').append(`<option value="${k.id}">Rombel ${k.rombel} - ${k.nama_kelas}</option>`));
        });
        $('#jdwFilter').on('change', (e) => this.viewJadwal($(e.target).val()));
        this.loadLockStatus();
        this.viewJadwal('');
    },


    loadLockStatus() {
        return this.api('jadwal.php?action=get_lock').done(res => {
            if (!res.success) return;
            this.isJadwalLocked = res.data.locked === 1;
            this.lockMeta = res.data;
            this.updateLockUI();
        });
    },

    updateLockUI() {
        const isLocked = this.isJadwalLocked;
        const meta = this.lockMeta || {};

        const $lockContainer = $('#schLockStatusContainer');
        const $btnLock = $('#btnLockJadwal');
        const $btnGen = $('#btnGenerateJadwal');

        if (isLocked) {
            $lockContainer.html(`
                <span class="badge" title="Dikunci oleh: ${meta.locked_by || 'Admin'} (${meta.locked_at || '-'})" style="background:#fef3c7; border:1px solid #f59e0b; color:#b45309; padding:8px 14px; border-radius:20px; font-size:0.85rem; font-weight:700; display:inline-flex; align-items:center; gap:6px;">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> 🔒 Jadwal Terkunci (Resmi)
                </span>
                <span style="font-size:0.8rem; color:var(--text-muted); display:inline-block;">oleh <strong>${meta.locked_by || 'Admin'}</strong> (${meta.locked_at || '-'})</span>
            `);

            $btnLock.html(`
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg> Buka Kunci Jadwal
            `).css({
                'background': '#fff',
                'border': '1.5px solid #d97706',
                'color': '#d97706',
                'box-shadow': 'none'
            }).attr('title', 'Klik untuk membuka kunci jadwal agar dapat di-generate ulang atau dipindahkan');

            $btnGen.attr('disabled', true).css({
                'opacity': '0.5',
                'cursor': 'not-allowed',
                'pointer-events': 'none',
                'box-shadow': 'none'
            }).attr('title', 'Jadwal sedang dikunci resmi. Buka kunci terlebih dahulu jika ingin men-generate ulang.');

        } else {
            $lockContainer.html(`
                <span class="badge" style="background:#ecfdf5; border:1px solid #10b981; color:#047857; padding:8px 14px; border-radius:20px; font-size:0.85rem; font-weight:700; display:inline-flex; align-items:center; gap:6px;">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg> Status: Draft (Terbuka)
                </span>
            `);

            $btnLock.html(`
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Kunci Jadwal (Resmikan)
            `).css({
                'background': '#047857',
                'border': 'none',
                'color': '#ffffff',
                'box-shadow': '0 2px 6px rgba(4,120,87,0.2)'
            }).attr('title', 'Kunci jadwal agar tidak dapat di-generate ulang atau dipindahkan secara tidak sengaja');

            $btnGen.removeAttr('disabled').css({
                'opacity': '1',
                'cursor': 'pointer',
                'pointer-events': 'auto',
                'box-shadow': '0 4px 12px rgba(59,130,246,0.3)'
            }).removeAttr('title');
        }
    },

    toggleLockJadwal() {
        const isCurrentlyLocked = this.isJadwalLocked;
        const title = isCurrentlyLocked ? 'Buka Kunci Jadwal?' : 'Kunci Jadwal Pelajaran?';
        const message = isCurrentlyLocked 
            ? 'Jadwal akan kembali ke status <strong>Draft (Terbuka)</strong>.<br>Tombol generate ulang dan fitur penggeseran (drag & drop) jadwal akan aktif kembali. Lanjutkan?' 
            : 'Jadwal akan <strong>dikunci resmi</strong>.<br>Fitur acak ulang (generate) dan penggeseran jadwal akan dinonaktifkan agar susunan tidak berubah secara tidak sengaja. Lanjutkan?';

        EModal.confirm({
            title: title,
            message: message,
            onConfirm: () => {
                const loader = EModal.loading('Memproses status kunci jadwal...');
                this.api('jadwal.php?action=toggle_lock', { method: 'POST' }).done(res => {
                    EModal.close(loader);
                    this.isJadwalLocked = res.data.locked === 1;
                    this.lockMeta = res.data;
                    this.updateLockUI();
                    EModal.toast({
                        type: res.data.locked ? 'warning' : 'success',
                        title: res.data.locked ? 'Jadwal Dikunci' : 'Kunci Dibuka',
                        message: res.message
                    });
                    this.viewJadwal($('#jdwFilter').val() || '');
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({
                        type: 'error',
                        title: 'Gagal',
                        message: xhr.responseJSON?.message || 'Gagal mengubah status kunci jadwal.'
                    });
                });
            }

            });
    },

    autoFillGaps() {
        if (this.isJadwalLocked) {
            EModal.info({
                title: 'Jadwal Terkunci',
                message: 'Jadwal saat ini dalam status <strong>Terkunci Resmi</strong>.<br>Silakan klik tombol <strong>Buka Kunci Jadwal</strong> terlebih dahulu jika Anda ingin memadatkan jadwal.'
            });
            return;
        }

        const loader = EModal.loading('Memeriksa slot jam kosong dan memadatkan jadwal...');
        this.api('jadwal.php?action=auto_fill_gaps', { method: 'POST' }).done(res => {
            EModal.close(loader);
            if (res.data?.has_clashes) {
                EModal.toast({
                    type: 'warning',
                    title: 'Jadwal Dipadatkan!',
                    message: res.message
                });
            } else {
                EModal.toast({
                    type: 'success',
                    title: 'Sukses!',
                    message: res.message
                });
            }
            this.viewJadwal($('#jdwFilter').val());
        }).fail(err => {
            EModal.close(loader);
            EModal.toast({
                type: 'error',
                title: 'Gagal',
                message: err.responseJSON?.message || 'Gagal memproses pengisian jam kosong.'
            });

        });
    },

    generateJadwal() {
        if (this.isJadwalLocked) {
            EModal.info({
                title: 'Jadwal Terkunci',
                message: 'Jadwal saat ini dalam status <strong>Terkunci Resmi</strong>.<br>Silakan klik tombol <strong>Buka Kunci Jadwal</strong> terlebih dahulu jika Anda ingin men-generate ulang.'
            });
            return;
        }

        EModal.confirm({
            title: 'Generate Baru?',
            message: 'Proses ini akan <strong>menghapus semua jadwal yang ada saat ini</strong> dan membuat ulang acakan. Lanjutkan?',
            onConfirm: () => {
                const loader = EModal.loading('Engine sedang bekerja... mencari pattern terbaik.');
                this.api('jadwal.php?action=generate', { method: 'POST' }).done(res => {
                    EModal.close(loader);
                    EModal.info({ title: 'Selesai', message: res.message });
                    this.loadLockStatus();
                    this.viewJadwal('');
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message || 'Gagal memproses jadwal.'});
                });
            }
        });
    },

    viewJadwal(kelasId) {
        // Fetch structural jam to build the grid headers and ALL schedules to detect clashes globally
        Promise.all([
            this.api('jadwal.php?action=list'),
            this.api('jam.php?action=list')
        ]).then(res => {
            const allJadwal = res[0].data || [];
            const jams = res[1].data || [];
            if (!allJadwal.length) { 
                $('#jdwViewer').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Jadwal Masih Kosong</h3><p>Silakan klik tombol <strong>Generate Jadwal</strong> untuk mulai memproses distribusi mengajar.</p></div>'); 
                return; 
            }

            // Map kelas Name -> ID
            const kelasNameToId = {};
            allJadwal.forEach(j => {
                if (j.nama_kelas && j.kelas_id) {
                    kelasNameToId[j.nama_kelas] = j.kelas_id;
                }
            });

            // Filter for display if class is selected
            const displayJadwal = kelasId ? allJadwal.filter(x => x.kelas_id == kelasId) : allJadwal;

            // Group by Kelas
            const kelasGroups = {};
            displayJadwal.forEach(j => {
                if (!kelasGroups[j.nama_kelas]) kelasGroups[j.nama_kelas] = [];
                kelasGroups[j.nama_kelas].push(j);
            });

            // Deteksi tabrakan / bentrok guru secara global
            const teacherSlotMap = {};
            allJadwal.forEach(j => {
                const key = `${j.jam_belajar_id}_${j.guru_id}`;
                if (!teacherSlotMap[key]) teacherSlotMap[key] = [];
                teacherSlotMap[key].push(j);
            });

            const clashingIds = new Set();
            const clashDetails = {};
            Object.values(teacherSlotMap).forEach(list => {
                if (list.length > 1) {
                    const classNames = list.map(x => x.nama_kelas).join(', ');
                    list.forEach(item => {
                        clashingIds.add(item.id);
                        clashDetails[item.id] = `⚠️ BENTROK: Guru ${item.nama_guru} mengajar di ${list.length} kelas (${classNames}) pada jam ini!`;
                    });
                }
            });

            // Group Jam structure
            let daysMap = {};
            let maxJams = 0;
            jams.forEach(j => { 
                if (!daysMap[j.hari]) daysMap[j.hari] = []; 
                daysMap[j.hari].push(j); 
            });
            Object.values(daysMap).forEach(arr => { if (arr.length > maxJams) maxJams = arr.length; });
            const daysArr = Object.keys(daysMap);

            // Hitung slot pembelajaran yang masih kosong secara akurat
            const pembelajaranJams = jams.filter(j => j.tipe === 'Pembelajaran');
            let emptySlotCount = 0;
            Object.values(kelasGroups).forEach(kjadwal => {
                const filledJamIds = new Set(kjadwal.map(x => String(x.jam_belajar_id)));
                pembelajaranJams.forEach(pj => {
                    if (!filledJamIds.has(String(pj.id))) emptySlotCount++;
                });
            });

            let html = '';

            // Banner Status Tabrakan / Slot Kosong / Validitas
            if (clashingIds.size > 0) {
                html += `
                    <div style="background:#fef2f2; border:1px solid #fca5a5; border-left:5px solid #ef4444; border-radius:10px; padding:12px 18px; margin-bottom:18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; box-shadow:0 2px 6px rgba(239,68,68,0.1);">
                        <div style="display:flex; align-items:center; gap:12px;">
                            <div style="width:36px; height:36px; border-radius:8px; background:#ef4444; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                            </div>
                            <div>
                                <div style="font-weight:800; font-size:0.95rem; color:#991b1b;">Terdeteksi ${clashingIds.size} Jadwal Tabrakan / Bentrok Guru!</div>
                                <div style="font-size:0.8rem; color:#b91c1c; margin-top:2px;">Slot berwarna <strong>Merah</strong> menandakan guru mengajar di lebih dari 1 kelas pada jam yang sama. Gunakan fitur <strong>Drag & Drop</strong> (geser & lepas) ke slot lain untuk memindahkan atau menukar jadwal.</div>
                            </div>
                        </div>
                        ${this.isJadwalLocked ? '<div style="font-size:0.75rem; background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:4px 10px; border-radius:6px; font-weight:700;">🔒 Terkunci Resmi</div>' : '<div style="font-size:0.75rem; background:#fee2e2; color:#991b1b; padding:4px 10px; border-radius:6px; font-weight:700;">Drag & Drop Aktif</div>'}
                    </div>
                `;
            } else if (emptySlotCount > 0) {
                html += `
                    <div style="background:#fffbeb; border:1px solid #fcd34d; border-left:5px solid #f59e0b; border-radius:10px; padding:12px 18px; margin-bottom:18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; box-shadow:0 2px 6px rgba(245,158,11,0.08);">
                        <div style="display:flex; align-items:center; gap:12px;">
                            <div style="width:36px; height:36px; border-radius:8px; background:#f59e0b; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                            </div>
                            <div>
                                <div style="font-weight:800; font-size:0.95rem; color:#92400e;">Terdeteksi ${emptySlotCount} Slot Jam Kosong</div>
                                <div style="font-size:0.8rem; color:#b45309; margin-top:2px;">Terdapat ${emptySlotCount} slot pembelajaran yang belum terisi (0 bentrok guru). Gunakan tombol <strong>Isi Jam Kosong Otomatis</strong> atau <strong>Drag & Drop</strong> untuk menyesuaikannya.</div>
                            </div>
                        </div>
                        ${this.isJadwalLocked ? '<div style="font-size:0.75rem; background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:4px 10px; border-radius:6px; font-weight:700;">🔒 Terkunci Resmi</div>' : '<div style="font-size:0.75rem; background:#fef3c7; color:#92400e; padding:4px 10px; border-radius:6px; font-weight:700;">Drag & Drop Aktif</div>'}
                    </div>
                `;
            } else {
                html += `
                    <div style="background:#f0fdf4; border:1px solid #86efac; border-left:5px solid #22c55e; border-radius:10px; padding:10px 16px; margin-bottom:18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; font-size:0.85rem; color:#166534;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                            <span><strong>Jadwal Rapi & Bebas Bentrok:</strong> Semua jam mengajar tersusun padat tanpa jam kosong di tengah dan tanpa guru tabrakan. Anda dapat menggunakan <strong>Drag & Drop</strong> untuk menukar slot jadwal secara fleksibel.</span>
                        </div>
                        ${this.isJadwalLocked ? '<div style="font-size:0.75rem; background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:4px 10px; border-radius:6px; font-weight:700;">🔒 Terkunci Resmi</div>' : '<div style="font-size:0.75rem; background:#dcfce7; color:#166534; padding:4px 10px; border-radius:6px; font-weight:700;">Drag & Drop Aktif</div>'}
                    </div>
                `;
            }
            
            const renderCell = (cellJam, kjadwal, targetKelasId) => {
                if (!cellJam) return `<td style="background:#f1f5f9; border:1px solid #e2e8f0;"></td>`;
                
                if (cellJam.tipe !== 'Pembelajaran') {
                    return `<td style="background:#f8fafc; border:1px solid #e2e8f0; text-align:center; vertical-align:middle; padding:4px 2px; width:58px; min-width:54px; max-width:64px;">
                                <div style="font-size:0.7rem; font-weight:700; color:#64748b; letter-spacing:0.5px;">${cellJam.nama_jam.toUpperCase()}</div>
                            </td>`;
                }

                const slotApp = kjadwal.find(x => x.jam_belajar_id == cellJam.id);
                if (!slotApp) {
                    return `<td class="sch-cell-slot sch-cell-empty"
                                data-kelas-id="${targetKelasId}"
                                data-jam-id="${cellJam.id}"
                                data-hari="${cellJam.hari}"
                                data-jam-ke="${cellJam.jam_ke}"
                                title="Slot Kosong (Lepaskan jadwal di sini untuk memindahkan)"
                                style="background:#fff; width:58px; min-width:54px; max-width:64px; border:1px dashed #cbd5e1; text-align:center; vertical-align:middle; padding:4px 2px; transition:all 0.15s;">
                                <div style="font-size:0.7rem; color:#94a3b8; font-weight:500; pointer-events:none;">(Kosong)</div>
                            </td>`;
                }
                
                const isClash = clashingIds.has(slotApp.id);
                const tooltip = isClash 
                    ? (clashDetails[slotApp.id] || '⚠️ Jadwal Bertabrakan!') 
                    : 'Tahan & Geser (Drag & Drop) untuk menukar atau memindahkan jadwal';

                let bgWarna = isClash ? '#fee2e2' : '#f8fafc';
                let borderWarna = isClash ? 'border: 2px solid #ef4444 !important;' : 'border: 1px solid #cbd5e1;';
                
                return `<td class="sch-cell-slot sch-cell-filled ${isClash ? 'sch-clash-cell' : ''}"
                            draggable="${this.isJadwalLocked ? 'false' : 'true'}"
                            data-jadwal-id="${slotApp.id}"
                            data-kelas-id="${slotApp.kelas_id || targetKelasId}"
                            data-jam-id="${cellJam.id}"
                            data-hari="${cellJam.hari}"
                            data-jam-ke="${cellJam.jam_ke}"
                            title="${tooltip}"
                            style="background-color:${bgWarna}; ${borderWarna} padding:4px 2px; width:58px; min-width:54px; max-width:64px; text-align:center; vertical-align:middle; cursor:${this.isJadwalLocked ? 'default' : 'grab'}; transition:all 0.15s;">
                            <div style="font-weight:800; color:${isClash ? '#991b1b' : 'var(--primary)'}; font-size:0.78rem;">${slotApp.kode_mapel}</div>
                            <div style="font-size:0.67rem; color:${isClash ? '#b91c1c' : 'var(--text-muted)'}; line-height:1.2; margin-top:2px; font-weight:700;">${slotApp.singkatan || slotApp.nama_guru}</div>
                            ${isClash ? '<div class="sch-clash-badge">⚠️ TABRAKAN</div>' : ''}
                        </td>`;
            };

            if (kelasId) {
                // TAMPILAN PER KELAS
                const sortedKelasNames = Object.keys(kelasGroups).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
                for (const kname of sortedKelasNames) {
                    const kjadwal = kelasGroups[kname];
                    const kId = kelasNameToId[kname] || (kjadwal[0] ? kjadwal[0].kelas_id : kelasId);

                    html += `<div style="margin-bottom:40px">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                            <h4 style="font-size:1.1rem; padding:8px 16px; background:var(--primary); color:white; display:inline-block; border-radius:8px; margin:0;">Kelas: ${kname}</h4>
                            <span style="font-size:0.8rem; color:var(--text-muted);">💡 Tarik & lepaskan kotak pelajaran untuk menukar / memindahkan jam.</span>
                        </div>
                        <div style="overflow-x:auto; border:1px solid var(--border-color); border-radius:8px;">
                            <table class="sch-table matrix-table sch-grid-compact" style="width:max-content; min-width:0; background:white; border-collapse:collapse; margin:0;">
                                <thead>
                                    <tr><th style="width:100px; background:var(--primary); color:white; border:1px solid #cbd5e1;">HARI</th>
                                    <th colspan="${maxJams}" style="background:var(--primary); color:white; border:1px solid #cbd5e1;">JADWAL</th></tr>
                                </thead>
                                <tbody>`;
                    
                    daysArr.forEach(d => {
                        html += `<tr><td style="font-weight:700; text-align:center; vertical-align:middle; background:#f8fafc; border:1px solid #cbd5e1; border-right:2px solid #94a3b8; text-transform:uppercase;">${d}</td>`;
                        
                        let dayJams = jams.filter(x => x.hari === d).sort((a,b) => parseInt(a.jam_ke) - parseInt(b.jam_ke));
                        
                        for (let idx = 0; idx < maxJams; idx++) {
                            html += renderCell(dayJams[idx], kjadwal, kId);
                        }
                        html += `</tr>`;
                    });
                    html += `</tbody></table></div></div>`;
                }
            } else {
                // TAMPILAN MASTER JADWAL (SEMUA KELAS)
                const kelasNames = Object.keys(kelasGroups).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
                
                html += `<div style="overflow-x:auto; border:1px solid var(--border-color); border-radius:8px;">
                    <table class="sch-table matrix-table sch-grid-compact" style="width:max-content; min-width:0; background:white; border-collapse:collapse; margin:0;">`;
                
                daysArr.forEach(d => {
                    const dayJams = jams.filter(x => x.hari === d).sort((a,b) => parseInt(a.jam_ke) - parseInt(b.jam_ke));
                    
                    html += `<tbody>`;
                    // Baris Nama Hari
                    html += `<tr><td colspan="${kelasNames.length + 1}" style="font-weight:800; font-size:1.2rem; text-align:center; padding:12px 16px; background:var(--primary); border:1px solid #cbd5e1; color:white; text-transform:uppercase; letter-spacing:1px;">${d}</td></tr>`;
                    
                    // Baris Nama Kelas (Header Horizontal)
                    html += `<tr>`;
                    html += `<td style="font-weight:700; background:#e2e8f0; border:1px solid #cbd5e1; color:var(--primary-dark); text-align:center; width:44px; min-width:44px; max-width:48px; padding:5px 2px; font-size:0.75rem;">JAM</td>`;
                    kelasNames.forEach(kname => {
                        html += `<td style="font-weight:700; background:#f1f5f9; border:1px solid #cbd5e1; color:var(--primary-dark); text-align:center; width:58px; min-width:54px; max-width:64px; padding:5px 2px; font-size:0.75rem; white-space:nowrap;">${kname}</td>`;
                    });
                    html += `</tr>`;
                    
                    // Baris Jam (Data vertikal - render tepat sesuai jumlah jam hari tsb)
                    for (let idx = 0; idx < dayJams.length; idx++) {
                        const cellJam = dayJams[idx];
                        let labelJam = cellJam ? (cellJam.tipe === 'Pembelajaran' ? cellJam.nama_jam : cellJam.nama_jam.toUpperCase()) : (idx+1);
                        
                        html += `<tr>`;
                        if (cellJam && cellJam.tipe !== 'Pembelajaran') {
                            html += `<td colspan="${kelasNames.length + 1}" style="background:#f8fafc; border:1px solid #e2e8f0; text-align:center; vertical-align:middle; padding:6px; letter-spacing: 2px;">
                                        <div style="font-size:0.75rem; font-weight:800; color:#64748b;">${cellJam.nama_jam.toUpperCase()}</div>
                                     </td>`;
                        } else {
                            html += `<td style="font-weight:700; background:#f8fafc; border:1px solid #e2e8f0; border-right:2px solid #94a3b8; color:var(--primary-dark); text-align:center; width:44px; min-width:44px; max-width:48px; padding:4px 2px; font-size:0.75rem; letter-spacing:0.2px;">${labelJam}</td>`;
                            kelasNames.forEach(kname => {
                                const kjadwal = kelasGroups[kname];
                                const kId = kelasNameToId[kname] || (kjadwal[0] ? kjadwal[0].kelas_id : '');
                                html += renderCell(cellJam, kjadwal, kId);
                            });
                        }
                        html += `</tr>`;
                    }
                    html += `</tbody>`;
                });
                
                html += `</table></div>`;
            }

            $('#jdwViewer').html(html);
            this.initJadwalDragAndDrop();
        });
    },

    initJadwalDragAndDrop() {
        const $viewer = $('#jdwViewer');
        if (this.isJadwalLocked) {
            $viewer.find('.sch-cell-filled').removeAttr('draggable').css('cursor', 'default');
            return;
        }
        let draggedItem = null;

        $viewer.find('.sch-cell-filled').on('dragstart', function(e) {
            draggedItem = {
                id: $(this).data('jadwal-id'),
                kelasId: $(this).data('kelas-id'),
                jamId: $(this).data('jam-id'),
                hari: $(this).data('hari'),
                jamKe: $(this).data('jam-ke')
            };
            $(this).addClass('sch-dragging');
            e.originalEvent.dataTransfer.effectAllowed = 'move';
            try {
                e.originalEvent.dataTransfer.setData('text/plain', JSON.stringify(draggedItem));
            } catch(err) {}
        });

        $viewer.find('.sch-cell-filled').on('dragend', function() {
            $(this).removeClass('sch-dragging');
            $viewer.find('.sch-cell-slot').removeClass('sch-drop-target-empty sch-drop-target-swap');
            draggedItem = null;
        });

        $viewer.find('.sch-cell-slot').on('dragover', function(e) {
            if (!draggedItem) return;
            e.preventDefault();
            e.originalEvent.dataTransfer.dropEffect = 'move';
        });

        $viewer.find('.sch-cell-slot').on('dragenter', function(e) {
            if (!draggedItem) return;
            const targetJamId = $(this).data('jam-id');
            const targetKelasId = $(this).data('kelas-id');

            if (draggedItem.kelasId != targetKelasId) return;
            if (draggedItem.jamId == targetJamId && draggedItem.kelasId == targetKelasId) return;

            if ($(this).hasClass('sch-cell-empty')) {
                $(this).addClass('sch-drop-target-empty');
            } else {
                $(this).addClass('sch-drop-target-swap');
            }
        });

        $viewer.find('.sch-cell-slot').on('dragleave', function(e) {
            $(this).removeClass('sch-drop-target-empty sch-drop-target-swap');
        });

        $viewer.find('.sch-cell-slot').on('drop', function(e) {
            e.preventDefault();
            $viewer.find('.sch-cell-slot').removeClass('sch-drop-target-empty sch-drop-target-swap');
            if (!draggedItem) return;

            const targetJamId = $(this).data('jam-id');
            const targetKelasId = $(this).data('kelas-id');
            const sourceId = draggedItem.id;

            if (!targetJamId || !targetKelasId) return;
            if (draggedItem.kelasId != targetKelasId) {
                EModal.toast({
                    type: 'warning',
                    title: 'Aksi Ditolak',
                    message: 'Jadwal hanya dapat dipindahkan atau ditukar di dalam kelas yang sama.'
                });
                return;
            }
            if (draggedItem.jamId == targetJamId && draggedItem.kelasId == targetKelasId) return;

            const isSwap = $(this).hasClass('sch-cell-filled');
            const actionDesc = isSwap ? 'menukar' : 'memindahkan';

            const loader = EModal.loading('Sedang ' + actionDesc + ' jadwal...');

            Schedule.api('jadwal.php?action=move_slot', {
                method: 'POST',
                data: {
                    source_id: sourceId,
                    target_jam_id: targetJamId,
                    target_kelas_id: targetKelasId
                }
            }).done(res => {
                EModal.close(loader);
                if (res.data?.has_clashes) {
                    EModal.toast({
                        type: 'warning',
                        title: 'Perhatian!',
                        message: res.message
                    });
                } else {
                    EModal.toast({
                        type: 'success',
                        title: 'Berhasil',
                        message: res.message
                    });
                }
                Schedule.viewJadwal($('#jdwFilter').val());
            }).fail(err => {
                EModal.close(loader);
                EModal.toast({
                    type: 'error',
                    title: 'Gagal',
                    message: err.responseJSON?.message || 'Gagal memindahkan jadwal.'
                });
            });
        });
    },

    printJadwal() {
        const viewer = document.getElementById('jdwViewer');
        if (!viewer) return;

        // Clone viewer so we can clean up web-only elements before printing
        const clone = viewer.cloneNode(true);

        // Remove banners, tooltips, buttons, badges
        const removeSelectors = [
            '#genProgressOverlay',
            '.sch-clash-badge',
            '.sch-empty',
            'div[style*="fef2f2"]',
            'div[style*="f0fdf4"]',
            'span[style*="💡"]',
            'button',
            '#btnCetakJadwal',
            '#btnExportExcelJadwal'
        ];
        removeSelectors.forEach(sel => {
            clone.querySelectorAll(sel).forEach(el => el.remove());
        });

        clone.querySelectorAll('div').forEach(el => {
            if (el.textContent.includes('Jadwal Rapi & Bebas Bentrok') || el.textContent.includes('Jadwal Tabrakan / Bentrok')) {
                el.remove();
            }
        });

        // Remove overflow-x styling that breaks browser print pagination
        clone.querySelectorAll('div').forEach(d => {
            if (d.style.overflowX === 'auto' || d.style.overflow === 'auto') {
                d.style.overflow = 'visible';
                d.style.border = 'none';
            }
        });

        // Format empty cells with clean hyphen
        clone.querySelectorAll('.sch-cell-empty').forEach(td => {
            td.innerHTML = '<span style="color:#94a3b8;font-size:7pt;">-</span>';
            td.style.border = '1px solid #475569';
        });

        const filterKelasVal = $('#jdwFilter').val();
        const filterKelasText = $('#jdwFilter option:selected').text();
        const subTitleKelas = filterKelasVal ? `Kelas: ${filterKelasText}` : 'Semua Kelas';
        const schoolName = this.state.school?.nama || 'E-Portal';
        const acad = this.state.academicYear;
        const thnAjaran = acad ? `Tahun Pelajaran ${acad.tahun_ajaran} (Semester ${acad.semester})` : '';

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <!DOCTYPE html>
            <html lang="id">
            <head>
                <meta charset="UTF-8">
                <title>Jadwal Pelajaran - ${schoolName}</title>
                <style>
                    :root {
                        --primary: #1e3a8a;
                        --primary-dark: #0f172a;
                        --text-muted: #475569;
                    }
                    @page {
                        size: landscape;
                        margin: 8mm 10mm 10mm 10mm;
                    }
                    * {
                        box-sizing: border-box;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    body {
                        font-family: Arial, Helvetica, sans-serif;
                        margin: 0;
                        padding: 0;
                        color: #0f172a;
                        background: #fff;
                    }
                    .header-print {
                        text-align: center;
                        margin-bottom: 12px;
                        border-bottom: 2px solid #0f172a;
                        padding-bottom: 8px;
                    }
                    .header-print h2 {
                        margin: 0 0 3px 0;
                        font-size: 15pt;
                        font-weight: 800;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                        color: #0f172a;
                    }
                    .header-print .school-name {
                        font-size: 12pt;
                        font-weight: 700;
                        color: #1e293b;
                        margin-bottom: 2px;
                    }
                    .header-print .sub-info {
                        font-size: 8.5pt;
                        color: #475569;
                    }
                    
                    div {
                        overflow: visible !important;
                        height: auto !important;
                        max-height: none !important;
                    }
                    table {
                        width: 100% !important;
                        border-collapse: collapse !important;
                        margin-bottom: 14px;
                        page-break-inside: auto !important;
                    }
                    thead {
                        display: table-header-group;
                    }
                    tr {
                        page-break-inside: avoid !important;
                    }
                    tbody {
                        page-break-inside: avoid;
                    }
                    th, td {
                        border: 1px solid #475569 !important;
                        padding: 3px 2px !important;
                        font-size: 8pt !important;
                        text-align: center;
                        vertical-align: middle;
                    }
                    
                    /* Custom background overrides */
                    tr:first-child td[colspan], td[style*="var(--primary)"] {
                        background: #1e293b !important;
                        color: #ffffff !important;
                        font-weight: 800 !important;
                        font-size: 9pt !important;
                        letter-spacing: 1px;
                        padding: 5px !important;
                        text-transform: uppercase;
                    }
                    th {
                        background: #1e3a8a !important;
                        color: #ffffff !important;
                        font-weight: 700 !important;
                    }
                    h4 {
                        font-size: 11pt !important;
                        margin: 8px 0 !important;
                        color: #0f172a !important;
                        font-weight: 700 !important;
                    }
                    td[style*="background:#e2e8f0"], td[style*="background: #e2e8f0"] {
                        background-color: #cbd5e1 !important;
                        font-weight: 800 !important;
                        color: #0f172a !important;
                    }
                    td[style*="background:#f1f5f9"], td[style*="background: #f1f5f9"] {
                        background-color: #e2e8f0 !important;
                        font-weight: 700 !important;
                        color: #0f172a !important;
                    }
                    td[style*="background:#f8fafc"], td[style*="background: #f8fafc"] {
                        background-color: #f8fafc !important;
                    }
                    .sch-cell-filled div:first-child {
                        font-weight: 800 !important;
                        color: #0f172a !important;
                        font-size: 8pt !important;
                    }
                    .sch-cell-filled div:nth-child(2) {
                        font-size: 7pt !important;
                        color: #334155 !important;
                        font-weight: 600 !important;
                    }
                    
                    .footer-ttd {
                        margin-top: 18px;
                        display: flex;
                        justify-content: space-between;
                        page-break-inside: avoid;
                        font-size: 9pt;
                        padding: 0 40px;
                    }
                    .footer-ttd .ttd-box {
                        text-align: center;
                        min-width: 200px;
                    }
                    .footer-ttd .ttd-space {
                        height: 55px;
                    }
                    .footer-ttd .ttd-name {
                        font-weight: 700;
                        text-decoration: underline;
                    }
                    .no-print {
                        display: none !important;
                    }
                </style>
            </head>
            <body>
                <div class="header-print">
                    <h2>JADWAL PELAJARAN</h2>
                    <div class="school-name">${schoolName}</div>
                    <div class="sub-info">${thnAjaran} &bull; ${subTitleKelas} &bull; Dicetak: ${new Date().toLocaleDateString('id-ID', {day:'numeric', month:'long', year:'numeric'})}</div>
                </div>
                
                ${clone.innerHTML}
                
                <div class="footer-ttd">
                    <div class="ttd-box">
                        <div>Mengetahui,</div>
                        <div>Kepala Sekolah</div>
                        <div class="ttd-space"></div>
                        <div class="ttd-name">( ............................................ )</div>
                    </div>
                    <div class="ttd-box">
                        <div>${new Date().toLocaleDateString('id-ID', {day:'numeric', month:'long', year:'numeric'})}</div>
                        <div>Waka Kurikulum</div>
                        <div class="ttd-space"></div>
                        <div class="ttd-name">( ............................................ )</div>
                    </div>
                </div>

                <script>
                    window.onload = function() {
                        setTimeout(function() {
                            window.print();
                            window.close();
                        }, 300);
                    };
                <\/script>
            </body>
            </html>
        `);
        printWin.document.close();
    },

    exportJadwalExcel() {
        const viewer = document.getElementById('jdwViewer');
        if (!viewer || !viewer.querySelector('table')) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data jadwal untuk diekspor.' });
            return;
        }

        const filterKelasVal = $('#jdwFilter').val();
        const filterKelasText = $('#jdwFilter option:selected').text();
        const cleanFilter = filterKelasVal ? filterKelasText.replace(/[^a-zA-Z0-9_\-\.]/g, '_') : 'Semua_Kelas';
        const schoolName = this.state.school?.nama || 'E-Portal';
        const acadYear = this.state.academicYear;
        const thnAjaran = acadYear ? `${acadYear.tahun_ajaran} Semester ${acadYear.semester}` : '';

        this.loadSheetJS(() => {
            try {
                const wsData = [
                    ['JADWAL PELAJARAN'],
                    [schoolName],
                    ['Tahun Pelajaran: ' + thnAjaran + (filterKelasVal ? ' | Kelas: ' + filterKelasText : ' | Semua Kelas')],
                    ['Tanggal Export: ' + new Date().toLocaleDateString('id-ID')],
                    []
                ];

                const tables = viewer.querySelectorAll('table.sch-table');
                let maxCols = 0;

                tables.forEach(table => {
                    const trs = table.querySelectorAll('tr');
                    trs.forEach(tr => {
                        const rowData = [];
                        const cells = tr.querySelectorAll('th, td');
                        cells.forEach(cell => {
                            const filled = cell.classList.contains('sch-cell-filled');
                            const empty = cell.classList.contains('sch-cell-empty');
                            let text = '';
                            if (filled) {
                                const mapel = cell.querySelector('div:first-child')?.innerText?.trim() || '';
                                const guru = cell.querySelector('div:nth-child(2)')?.innerText?.trim() || '';
                                text = guru ? `${mapel} (${guru})` : mapel;
                            } else if (empty) {
                                text = '-';
                            } else {
                                text = cell.innerText.trim();
                            }
                            rowData.push(text);
                        });
                        if (rowData.length > maxCols) maxCols = rowData.length;
                        wsData.push(rowData);
                    });
                    wsData.push([]);
                });

                const ws = XLSX.utils.aoa_to_sheet(wsData);

                const colWidths = [{ wch: 10 }];
                for (let c = 1; c < maxCols; c++) {
                    colWidths.push({ wch: 16 });
                }
                ws['!cols'] = colWidths;

                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Jadwal Pelajaran");

                const todayStr = new Date().toISOString().split('T')[0];
                XLSX.writeFile(wb, `Jadwal_Pelajaran_${cleanFilter}_${todayStr}.xlsx`);
                EModal.toast({ type: 'success', title: 'Berhasil', message: 'File Excel Jadwal Pelajaran berhasil diunduh.' });
            } catch (err) {
                console.error('Export Jadwal Excel error:', err);
                EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal membuat file Excel: ' + err.message });
            }
        });
    },

    // ==============================================
    // SHEETJS IMPORT/EXPORT WRAPPERS
    // ==============================================
    loadSheetJS(callback) {
        if (window.XLSX) { callback(); return; }
        const loader = EModal.loading('Memuat modul SheetJS...');
        const script = document.createElement('script');
        script.src = (this.state.baseUrl || '') + 'assets/vendor/xlsx.full.min.js';
        script.onload = () => { EModal.close(loader); callback(); };
        script.onerror = () => {
            $.getScript('https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js')
                .done(() => { EModal.close(loader); callback(); })
                .fail(() => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat pustaka XLSX. Periksa koneksi internet.' });
                });
        };
        document.head.appendChild(script);
    },

    exportData(type, l1, l2, f1, f2) {
        this.loadSheetJS(() => {
            let data = [];
            if (['mapel','kelas','guru'].includes(type) && this.state[type+'Data']) {
                data = this.state[type+'Data'].map(row => {
                    let obj = {};
                    obj[l1] = row[f1];
                    obj[l2] = row[f2];
                    return obj;
                });
            } else if (type === 'jam' && this.state.jamData) {
                data = this.state.jamData.map(row => ({ 'Hari': row.hari, 'Jam': row.jam_ke, 'Tipe': row.tipe, 'Nama Jam': row.nama_jam }));
            } else if (type === 'distribusi' && this.state.distData) {
                data = this.state.distData.map(row => ({ 'Kode Guru': row.kode_guru, 'Nama Kelas': row.nama_kelas, 'Kode Mapel': row.kode_mapel, 'JP': row.jp }));
            } else if (type === 'kesediaan') {
                data = [{'Kode Guru': 'CONTOH_KODE', 'Hari': 'senin,selasa,rabu', 'INFO': 'Isi dengan kode guru dan hari koma-sparated / kolom baru.'}];
            } else {
                alert('Tidak ada data untuk di-export.'); return;
            }

            const ws = XLSX.utils.json_to_sheet(data);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Data");
            XLSX.writeFile(wb, "E-Schedule_Export_" + type + ".xlsx");
        });
    },

    importData(type) {
        this.loadSheetJS(() => {
            // Buat input file on the fly
            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.accept = '.xlsx, .xls, .csv';
            fileInput.onchange = (e) => {
                const file = e.target.files[0];
                if (!file) return;

                EModal.confirm({
                    title: 'Konfirmasi Import',
                    message: 'PERINGATAN: Semua data lama pada tabel ini akan <strong>dihapus total</strong> dan diganti dengan data dari file impor. Apakah Anda yakin?',
                    type: 'danger',
                    onConfirm: () => {
                        const reader = new FileReader();
                        reader.onload = (evt) => {
                            const data = evt.target.result;
                            const workbook = XLSX.read(data, {type: 'binary'});
                            const firstSheet = workbook.SheetNames[0];
                            const excelRows = XLSX.utils.sheet_to_row_object_array(workbook.Sheets[firstSheet]);
                            
                            if(excelRows.length > 0) {
                                EModal.loading('Memproses import...');
                                this.api(type + '.php?action=import', { method: 'POST', data: { data: excelRows } }).done(res => {
                                    EModal.closeAll();
                                    EModal.toast({type:'success', message: res.message});
                                    this.reloadCurrentPage();
                                });
                            } else {
                                alert("Data tidak ditemukan di file excel.");
                            }
                        };
                        reader.readAsBinaryString(file);
                    }
                });
            };
            fileInput.click();
        });
    }
};

$(document).ready(() => Schedule.init());
