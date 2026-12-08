/**
 * E-Absen Module SPA
 * Handles Machine Config, Log Syncing, Mapping, and Reports
 */

const Absen = {
    state: {
        user: window.ABSEN_CONFIG ? window.ABSEN_CONFIG.user : null,
        token: new URLSearchParams(window.location.search).get('token'),
        school: window.ABSEN_CONFIG ? window.ABSEN_CONFIG.school : null,
        currentRoute: 'dashboard',
        params: {}
    },
    
    baseUrl: window.ABSEN_CONFIG ? window.ABSEN_CONFIG.baseUrl : '/',
    moduleUrl: window.ABSEN_CONFIG ? window.ABSEN_CONFIG.moduleUrl : 'modules/e-absen/',

    getLocalDateStr(offsetDays = 0) {
        const d = new Date();
        if (offsetDays) d.setDate(d.getDate() + offsetDays);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    },

    init() {
        try {
            if (window.ModuleRBAC) {
                ModuleRBAC.init({
                    moduleKey: 'e-absen',
                    baseUrl: this.baseUrl,
                    token: this.state.token || (window.ABSEN_CONFIG ? window.ABSEN_CONFIG.token : ''),
                    rbac: window.ABSEN_CONFIG ? window.ABSEN_CONFIG.rbac : null
                });
            }
            this.bindEvents();
        this.renderSidebar();
        this.loadRouteFromHash();

        if (this.state.user) {
            $('#sidebarAvatar').text(this.getInitials(this.state.user.nama_lengkap));
            $('#sidebarUserName').text(this.state.user.nama_lengkap);
            $('#sidebarUserRole').text(this.state.user.role);
        }

        setTimeout(() => {
            $('#globalLoader').addClass('hidden');
            setTimeout(() => $('#globalLoader').remove(), 600);
        }, 500);
        } catch (e) {
            $('#globalLoader').remove();
            $('#mainContent').html(`<div style="color:red; padding:20px;"><h3>JavaScript Error:</h3><pre>${e.stack || e.message || e}</pre></div>`);
        }
    },

    bindEvents() {
        window.addEventListener('hashchange', () => this.loadRouteFromHash());
        $('#menuToggle').on('click', () => this.toggleSidebar());
        $('#sidebarOverlay').on('click', () => this.toggleSidebar(false));
    },

    renderSidebar() {
        const hasRbac = !!(window.ModuleRBAC && ModuleRBAC.data);
        const isAdmin = this.state.user.role === 'superadmin';
        const canV = (k) => hasRbac ? ModuleRBAC.canView(k) : (isAdmin || ['dashboard', 'rekap'].includes(k));
        const canAccessMgr = hasRbac ? ModuleRBAC.canManageAccess() : isAdmin;

        let mainItems = '';
        if (canV('dashboard')) {
            mainItems += `
                <button class="ea-nav-item" data-route="dashboard">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                    Dashboard
                </button>`;
        }
        if (canV('rekap')) {
            mainItems += `
                <button class="ea-nav-item" data-route="rekap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    Data Kehadiran
                </button>`;
        }
        let navHtml = mainItems ? `<div class="ea-nav-group"><div class="ea-nav-label">Menu Utama</div>${mainItems}</div>` : '';

        let mesinItems = '';
        if (canV('mesin')) {
            mesinItems += `
                <button class="ea-nav-item" data-route="mesin">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></svg>
                    Koneksi Mesin
                </button>`;
        }
        if (canV('mapping')) {
            mesinItems += `
                <button class="ea-nav-item" data-route="mapping">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                    Mapping Pegawai
                </button>`;
        }
        if (canV('log')) {
            mesinItems += `
                <button class="ea-nav-item" data-route="log">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                    Data Log / Sinkronisasi
                </button>`;
        }
        if (canV('wagateway')) {
            mesinItems += `
                <button class="ea-nav-item" data-route="wagateway">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    WhatsApp Gateway
                </button>`;
        }
        if (mesinItems) {
            navHtml += `<div class="ea-nav-group"><div class="ea-nav-label">Pengaturan Mesin</div>${mesinItems}</div>`;
        }

        if (canAccessMgr) {
            navHtml += `
                <div class="ea-nav-group">
                    <div class="ea-nav-label">Pengaturan Modul</div>
                    <button class="ea-nav-item" data-route="akses_modul">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                        Akses Modul
                    </button>
                </div>
            `;
        }

        $('#sidebarNav').html(navHtml);

        $('.ea-nav-item').on('click', function() {
            Absen.navigate($(this).data('route'));
        });
    },

    toggleSidebar(show = null) {
        if (show === null) {
            $('#eaSidebar').toggleClass('show');
            $('#sidebarOverlay').toggleClass('show');
        } else if (show) {
            $('#eaSidebar').addClass('show');
            $('#sidebarOverlay').addClass('show');
        } else {
            $('#eaSidebar').removeClass('show');
            $('#sidebarOverlay').removeClass('show');
        }
    },

    navigate(route) {
        window.location.hash = `#/${route}`;
    },

    loadRouteFromHash() {
        const hash = window.location.hash || '#/dashboard';
        const route = hash.replace('#/', '').split('?')[0] || 'dashboard';

        this.state.currentRoute = route;

        $('.ea-nav-item').removeClass('active');
        $(`.ea-nav-item[data-route="${route}"]`).addClass('active');

        this.toggleSidebar(false);
        this.renderPage(route);
    },

    renderPage(route) {
        const $content = $('#mainContent');
        const $title = $('#pageTitle');

        switch (route) {
            case 'dashboard':
                $title.text('Dashboard');
                this.renderDashboard($content);
                break;
            case 'mesin':
                $title.text('Pengaturan Mesin');
                this.renderMesin($content);
                break;
            case 'mapping':
                $title.text('Mapping Pegawai');
                this.renderMapping($content);
                break;
            case 'log':
                $title.text('Data Log / Sinkronisasi');
                this.renderLog($content);
                break;
            case 'rekap':
                $title.text('Data Kehadiran');
                this.renderRekap($content);
                break;
            case 'wagateway':
                $title.text('WhatsApp Gateway');
                this.renderWAGateway($content);
                break;
            case 'akses_modul':
                $title.text('Akses Modul');
                if (window.ModuleRBAC) ModuleRBAC.renderAccessPage($content);
                break;
            default:
                this.navigate('dashboard');
                return;
        }
        if (window.ModuleRBAC && route !== 'akses_modul') {
            ModuleRBAC.applyViewOnlyGuard($content, route);
        }
    },

    // ==================== DASHBOARD ====================
    renderDashboard($container) {
        $container.html(`
            <div class="ea-stats" id="dashboardStats">
                <div class="skeleton-card" style="height: 100px;"></div>
                <div class="skeleton-card" style="height: 100px;"></div>
                <div class="skeleton-card" style="height: 100px;"></div>
            </div>
            
            <div class="card">
                <div class="card-header">
                    <h3>Fingerprint System (E-Absen)</h3>
                </div>
                <div class="card-body">
                    <p>Modul E-Absen terintegrasi dengan mesin sidik jari Interactive F4000 melalui jaringan lokal. Pastikan mesin dalam keadaan aktif dan terhubung dengan jaringan.</p>
                    <div style="margin-top:20px; display:flex; gap:10px;">
                        ${this.state.user.role === 'superadmin' ? `
                            <button class="btn btn-primary" onclick="Absen.navigate('log')">Tarik Data Sekarang</button>
                            <button class="btn btn-outline" onclick="Absen.navigate('mesin')">Pengaturan Mesin</button>
                        ` : ''}
                    </div>
                </div>
            </div>
        `);

        this.api('rekap.php?action=dashboard_stats').done(res => {
            if (!res.success) return;
            const s = res.data;
            $('#dashboardStats').html(`
                <div class="ea-stat-card slide-up">
                    <div class="ea-stat-icon" style="background: rgba(16, 185, 129, 0.1); color: #10B981;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    </div>
                    <div class="ea-stat-info">
                        <h4>${s.Hadir}</h4>
                        <p>Hadir Hari Ini</p>
                    </div>
                </div>
                <div class="ea-stat-card slide-up" style="animation-delay: 0.1s">
                    <div class="ea-stat-icon" style="background: rgba(245, 158, 11, 0.1); color: #F59E0B;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="ea-stat-info">
                        <h4>${s.Terlambat}</h4>
                        <p>Terlambat</p>
                    </div>
                </div>
                <div class="ea-stat-card slide-up" style="animation-delay: 0.2s">
                    <div class="ea-stat-icon" style="background: rgba(239, 68, 68, 0.1); color: #EF4444;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                    </div>
                    <div class="ea-stat-info">
                        <h4>${s.Alpha}</h4>
                        <p>Alpha / Belum Absen</p>
                    </div>
                </div>
            `);
        });
    },

    // ==================== PENGATURAN MESIN ====================
    // ==================== PENGATURAN MESIN ====================
    renderMesin($container) {
        $container.html(`
            <div class="card">
                <div class="card-header" style="display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <h3>Daftar Mesin Fingerprint</h3>
                        <p class="text-muted">Mendukung koneksi Langsung (IP) dan ADMS/Cloud Server.</p>
                    </div>
                    <button class="btn btn-primary" onclick="Absen.showMesinModal()">+ Tambah Mesin</button>
                </div>
                <div class="card-body">
                    <div id="mesinWarningBox"></div>
                    <div class="ea-table-container">
                        <table class="ea-table">
                            <thead>
                                <tr>
                                    <th>Nama Mesin</th>
                                    <th>Serial Number (SN)</th>
                                    <th>IP Address / Mode</th>
                                    <th>Peruntukan</th>
                                    <th>Port</th>
                                    <th>Status</th>
                                    <th>Terakhir Sync</th>
                                    <th style="text-align:right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody id="mesinTbody">
                                <tr><td colspan="8" style="text-align:center;">Memuat data...</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `);

        this.loadMesinList();
    },

    loadMesinList() {
        this.api('mesin.php?action=list').done(res => {
            const data = res.data || [];
            if (data.length === 0) {
                $('#mesinTbody').html('<tr><td colspan="8" style="text-align:center;">Belum ada mesin.</td></tr>');
                return;
            }
            const peruntukanBadge = {
                semua: '<span class="badge" style="background:#f1f5f9; color:#334155;">Semua</span>',
                guru: '<span class="badge" style="background:#ede9fe; color:#6d28d9;">Khusus Guru</span>',
                siswa: '<span class="badge" style="background:#dcfce7; color:#166534;">Khusus Siswa</span>'
            };
            const activeMachines = data.filter(m => String(m.status) === '1');
            const sharedActive = activeMachines.filter(m => ((m.peruntukan || 'semua').toLowerCase() === 'semua'));
            const driftedMachines = activeMachines.filter(m => m.clock_drift_sec !== null && m.clock_drift_sec !== undefined && Math.abs(parseInt(m.clock_drift_sec, 10)) >= 120);

            let warnHtml = '';
            if (driftedMachines.length > 0) {
                const driftList = driftedMachines.map(m => {
                    const sec = parseInt(m.clock_drift_sec, 10);
                    const mins = Math.round(Math.abs(sec) / 60);
                    const dir = sec > 0 ? 'lebih cepat' : 'lebih lambat';
                    return `<strong>${this.escapeHtml(m.nama_mesin)}</strong> (${dir} ±${mins} menit dari WIB server)`;
                }).join(', ');
                warnHtml += `
                    <div style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:12px 14px; border-radius:8px; margin-bottom:12px; font-size:0.85rem; line-height:1.45;">
                        <strong>⚠️ Peringatan Jam Mesin Tidak Sesuai Server (WIB):</strong> ${driftList}.
                        Silakan sesuaikan tanggal &amp; jam langsung di menu pengaturan mesin fingerprint agar waktu tap akurat.
                    </div>
                `;
            }
            if (activeMachines.length > 1 && sharedActive.length > 0) {
                warnHtml += `
                    <div style="background:#fffbeb; border:1px solid #fde68a; color:#92400e; padding:12px 14px; border-radius:8px; margin-bottom:12px; font-size:0.85rem; line-height:1.45;">
                        <strong>ℹ️ Rekomendasi Pemisahan Mesin:</strong> Terdapat ${sharedActive.length} mesin aktif berstatus <b>Semua</b>.
                        Jika sekolah memiliki mesin terpisah untuk Guru dan Siswa, klik <b>Edit</b> lalu atur <b>Peruntukan Mesin</b> ke <b>Khusus Guru / PTK</b> atau <b>Khusus Siswa</b> untuk mencegah bentrok PIN/NIS.
                    </div>
                `;
            }
            $('#mesinWarningBox').html(warnHtml);

            let html = '';
            data.forEach(m => {
                const isAdms = !m.ip_address || m.ip_address.trim() === '';
                const snDisplay = m.sn ? `<code>${this.escapeHtml(m.sn)}</code>` : '<span style="color:#ef4444; font-style:italic;">(Wajib diisi untuk ADMS)</span>';
                const ipDisplay = isAdms ? '<span class="badge badge-info" style="background:#e0f2fe; color:#0369a1;">ADMS (Push)</span>' : `<code>${this.escapeHtml(m.ip_address)}</code>`;
                const peruntukanKey = (m.peruntukan || 'semua').toLowerCase();
                let driftBadge = '';
                if (m.clock_drift_sec !== null && m.clock_drift_sec !== undefined) {
                    const driftVal = parseInt(m.clock_drift_sec, 10);
                    if (!isNaN(driftVal) && Math.abs(driftVal) >= 120) {
                        const mins = Math.round(Math.abs(driftVal) / 60);
                        const dir = driftVal > 0 ? '+' : '-';
                        driftBadge = `<div style="margin-top:4px;"><span class="badge" style="background:#fee2e2; color:#991b1b; font-size:0.72rem;">⚠️ Jam ${dir}${mins} mnt</span></div>`;
                    }
                }

                html += `
                    <tr>
                        <td><strong>${this.escapeHtml(m.nama_mesin)}</strong></td>
                        <td>${snDisplay}</td>
                        <td>${ipDisplay}</td>
                        <td>${peruntukanBadge[peruntukanKey] || peruntukanBadge.semua}</td>
                        <td>${m.port}</td>
                        <td>${m.status == 1 ? '<span style="color:green; font-weight:600;">Aktif</span>' : '<span style="color:red; font-weight:600;">Nonaktif</span>'}</td>
                        <td><strong>${m.last_sync || '-'}</strong>${driftBadge}</td>
                        <td style="text-align:right">
                            ${!isAdms ? `<button class="btn btn-outline" style="padding:4px 8px; font-size:12px;" onclick="Absen.testMesin('${this.escapeHtml(m.ip_address)}', ${m.port})">Tes</button>` : ''}
                            <button class="btn btn-outline" style="padding:4px 8px; font-size:12px;" onclick='Absen.showMesinModal(${JSON.stringify(m).replace(/'/g, "&apos;")})'>Edit</button>
                            <button class="btn btn-outline" style="padding:4px 8px; font-size:12px; color:red; border-color:red;" onclick="Absen.deleteMesin(${m.id}, '${this.escapeHtml(m.nama_mesin)}')">Hapus</button>
                        </td>
                    </tr>
                `;
            });
            $('#mesinTbody').html(html);
        });
    },

    showMesinModal(m = null) {
        const isEdit = !!m;
        const d = m || { id: 0, nama_mesin: 'Mesin Fingerprint', ip_address: '', port: 4370, sn: '', com_key: '0', status: 1 };
        
        EModal.form({
            title: isEdit ? 'Edit Mesin' : 'Tambah Mesin',
            size: 'md',
            form: `
                <input type="hidden" id="formMesinId" value="${d.id}">
                <div class="form-group">
                    <label class="form-label">Nama Mesin</label>
                    <input type="text" class="form-input" id="formMesinNama" value="${this.escapeHtml(d.nama_mesin)}">
                </div>
                <div style="display:flex; gap:16px;">
                    <div class="form-group" style="flex:1;">
                        <label class="form-label">IP Address (Kosongkan jika ADMS)</label>
                        <input type="text" class="form-input" id="formMesinIp" value="${this.escapeHtml(d.ip_address)}" placeholder="192.168.1.xxx">
                    </div>
                    <div class="form-group" style="flex:1;">
                        <label class="form-label">SN Mesin (Untuk ADMS)</label>
                        <input type="text" class="form-input" id="formMesinSn" value="${this.escapeHtml(d.sn || '')}" placeholder="Serial Number">
                    </div>
                </div>
                <div style="display:flex; gap:16px;">
                    <div class="form-group" style="flex:1;">
                        <label class="form-label">Port (Default: 4370)</label>
                        <input type="number" class="form-input" id="formMesinPort" value="${d.port}">
                    </div>
                    <div class="form-group" style="flex:1;">
                        <label class="form-label">Com Key (Default: 0)</label>
                        <input type="text" class="form-input" id="formMesinKey" value="${this.escapeHtml(d.com_key)}">
                    </div>
                </div>
                <div style="display:flex; gap:16px;">
                    <div class="form-group" style="flex:1;">
                        <label class="form-label">Peruntukan Mesin</label>
                        <select class="form-select" id="formMesinPeruntukan">
                            <option value="semua" ${(d.peruntukan || 'semua') === 'semua' ? 'selected' : ''}>Semua (Guru & Siswa)</option>
                            <option value="guru" ${d.peruntukan === 'guru' ? 'selected' : ''}>Khusus Guru / PTK</option>
                            <option value="siswa" ${d.peruntukan === 'siswa' ? 'selected' : ''}>Khusus Siswa</option>
                        </select>
                    </div>
                    <div class="form-group" style="flex:1;">
                        <label class="form-label">Status</label>
                        <select class="form-select" id="formMesinStatus">
                            <option value="1" ${d.status == 1 ? 'selected' : ''}>Aktif</option>
                            <option value="0" ${d.status == 0 ? 'selected' : ''}>Nonaktif</option>
                        </select>
                    </div>
                </div>
            `,
            confirmText: 'Simpan',
            onConfirm: () => {
                const data = {
                    id: $('#formMesinId').val(),
                    nama_mesin: $('#formMesinNama').val(),
                    ip_address: $('#formMesinIp').val(),
                    port: $('#formMesinPort').val(),
                    sn: $('#formMesinSn').val(),
                    com_key: $('#formMesinKey').val(),
                    peruntukan: $('#formMesinPeruntukan').val() || 'semua',
                    status: $('#formMesinStatus').val()
                };
                if (!data.ip_address && !data.sn) return EModal.toast({ type: 'warning', message: 'IP Address atau SN harus diisi!' }), false;
                
                this.api('mesin.php?action=save', { method: 'POST', data }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', message: res.message });
                    this.loadMesinList();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', message: xhr.responseJSON?.message || 'Error' });
                });
                return false;
            }
        });
    },

    deleteMesin(id, nama) {
        EModal.confirm({
            title: 'Hapus Mesin',
            message: `Apakah Anda yakin ingin menghapus <strong>${this.escapeHtml(nama)}</strong>?`,
            type: 'danger',
            confirmText: 'Hapus',
            onConfirm: () => {
                this.api('mesin.php?action=delete', { method: 'POST', data: { id: id } }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', message: res.message });
                    this.loadMesinList();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', message: 'Gagal menghapus mesin.' });
                });
                return false;
            }
        });
    },

    testMesin(ip, port) {
        EModal.toast({ type: 'info', message: 'Mencoba terhubung...' });
        this.api('mesin.php?action=test', { method: 'POST', data: { ip_address: ip, port: port } }).done(res => {
            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Mesin tidak terjangkau.' });
        });
    },

    // ==================== WHATSAPP GATEWAY ====================
    renderWAGateway($container) {
        $container.html(`
            <div style="display:grid; grid-template-columns: 1fr 1.5fr; gap:20px; align-items:start;">
                <!-- QR Code & Status Panel -->
                <div class="card">
                    <div class="card-header" style="text-align:center;">
                        <h3>Status Koneksi WA</h3>
                    </div>
                    <div class="card-body" style="text-align:center; padding-bottom:30px;">
                        <div id="waStatusBadge" style="display:inline-block; padding:6px 12px; border-radius:20px; font-size:0.85rem; font-weight:600; margin-bottom:20px; background:#f3f4f6; color:#6b7280;">
                            Memeriksa Server...
                        </div>
                        <div id="waQrContainer" style="min-height:220px; display:flex; align-items:center; justify-content:center; border:2px dashed var(--border-light); border-radius:12px; background:#fafafa;">
                            <div class="skeleton-card" style="width:200px; height:200px; margin:0;"></div>
                        </div>
                        <p id="waQrInstruction" style="margin-top:15px; font-size:0.9rem; color:var(--text-muted); display:none;">
                            Buka WhatsApp di HP Anda, pilih <b>Perangkat Taut (Linked Devices)</b> lalu scan Barcode di atas.
                        </p>
                        <div id="waDisconnectWrapper" style="margin-top:20px; display:none;">
                            <button class="btn btn-danger" onclick="Absen.disconnectWa()" style="width:100%; display:flex; align-items:center; justify-content:center; gap:8px; background:#ef4444; color:white; border:none; padding:10px 16px; border-radius:8px; font-weight:600; cursor:pointer;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>
                                Putuskan Koneksi (Ganti Perangkat)
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Konfigurasi Panel -->
                <div class="card">
                    <div class="card-header">
                        <h3>Konfigurasi & Testing</h3>
                        <p class="text-muted">Pengaturan Gateway dan Template Pesan.</p>
                    </div>
                    <div class="card-body" id="waFormWrapper">
                        <div class="skeleton-card" style="height:200px;"></div>
                    </div>
                </div>
            </div>
        `);

        this.loadWaSettings();
        this.checkWaStatus();
        
        // Polling status setiap 5 detik
        if (this.waPollingInterval) clearInterval(this.waPollingInterval);
        this.waPollingInterval = setInterval(() => this.checkWaStatus(), 5000);
    },

    checkWaStatus() {
        if (this.state.currentRoute !== 'wagateway') {
            clearInterval(this.waPollingInterval);
            return;
        }

        this.api('settings.php?action=wa_status').done(res => {
            if (!res.success) {
                // PHP merespon sukses HTTP 200 tapi isinya success: false karena curl ke node.js gagal
                $('#waStatusBadge').css({background: '#fee2e2', color: '#991b1b'}).text('❌ Server Node.js Mati/Offline');
                $('#waQrContainer').html('<p style="color:red; font-size:0.9rem;">Server WA mandiri (Node.js) tidak merespon di port 3000. Pastikan Anda telah menjalankan <code>node server.js</code> di VPS.</p>');
                $('#waQrInstruction').hide();
                $('#waDisconnectWrapper').hide();
                return;
            }

            const data = res.data || {};
            if (data.isReady) {
                $('#waStatusBadge').css({background: '#dcfce7', color: '#166534'}).text('✅ WhatsApp Terhubung!');
                $('#waQrContainer').html('<div style="color:var(--primary);"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="64" height="64" style="margin-bottom:10px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg><br><b>Server WhatsApp Aktif</b></div>');
                $('#waQrInstruction').hide();
                $('#waDisconnectWrapper').show();
            } else if (data.qr) {
                $('#waStatusBadge').css({background: '#fef3c7', color: '#b45309'}).text('⏳ Menunggu Scan Barcode');
                $('#waQrContainer').html(`<img src="${data.qr}" alt="QR Code" style="width:200px; height:200px; display:block; margin:0 auto; border-radius:8px;">`);
                $('#waQrInstruction').show();
                $('#waDisconnectWrapper').hide();
            } else {
                $('#waStatusBadge').css({background: '#fef3c7', color: '#b45309'}).text('⏳ Menginisiasi WhatsApp...');
                $('#waQrContainer').html('<p style="color:var(--text-muted);">Menunggu generate QR Code...</p>');
                $('#waQrInstruction').hide();
                $('#waDisconnectWrapper').hide();
            }
        }).fail(() => {
            $('#waStatusBadge').css({background: '#fee2e2', color: '#991b1b'}).text('❌ Server Node.js Mati/Offline');
            $('#waQrContainer').html('<p style="color:red; font-size:0.9rem;">Server WA mandiri (Node.js) tidak merespon di port 3000. Pastikan Anda telah menjalankan <code>node server.js</code> di VPS.</p>');
            $('#waQrInstruction').hide();
            $('#waDisconnectWrapper').hide();
        });
    },

    disconnectWa() {
        EModal.confirm({
            title: 'Putuskan Koneksi WhatsApp',
            message: 'Yakin ingin memutuskan koneksi WhatsApp saat ini? Sesi perangkat akan dikeluarkan dan Barcode baru akan segera dibuat untuk menghubungkan nomor/perangkat baru.',
            type: 'danger',
            confirmText: 'Ya, Putuskan & Buat QR Baru',
            onConfirm: () => {
                const loader = EModal.loading('Memutuskan koneksi WhatsApp...');
                this.api('settings.php?action=wa_logout', { method: 'POST' }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Koneksi berhasil diputuskan.' });
                    this.checkWaStatus();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal memutuskan koneksi.' });
                    this.checkWaStatus();
                });
            }
        });
    },

    loadWaSettings() {
        this.api('settings.php?action=get_wa').done(res => {
            const s = res.data || {};
            const savedGroupId = s.wa_group_guru_id || '';

            const todayStr = Absen.getLocalDateStr();
            const lastMasukDate = s.wa_guru_last_sent_date_masuk || '';
            const lastMasukTime = s.wa_guru_last_sent_time_masuk ? s.wa_guru_last_sent_time_masuk.substring(11, 16) : '';
            const lastPulangDate = s.wa_guru_last_sent_date_pulang || '';
            const lastPulangTime = s.wa_guru_last_sent_time_pulang ? s.wa_guru_last_sent_time_pulang.substring(11, 16) : '';

            const isMasukSentToday = (lastMasukDate === todayStr);
            const isPulangSentToday = (lastPulangDate === todayStr);

            const statusPagiBadge = isMasukSentToday 
                ? `<span style="color:#16a34a; font-weight:600;">✅ Terkirim (pk ${lastMasukTime || 'Pagi'} WIB)</span>`
                : `<span style="color:#d97706; font-weight:600;">⏳ Belum Terkirim</span>`;

            const statusPulangBadge = isPulangSentToday
                ? `<span style="color:#16a34a; font-weight:600;">✅ Terkirim (pk ${lastPulangTime || 'Sore'} WIB)</span>`
                : `<span style="color:#64748b; font-weight:600;">⏳ Belum Terkirim</span>`;

            $('#waFormWrapper').html(`
                <div class="form-group">
                    <label class="form-label">URL Gateway Lokal / Server</label>
                    <input type="text" class="form-input" id="waUrl" value="${this.escapeHtml(s.wa_gateway_url || 'http://localhost:3000/send')}">
                    <small class="text-muted">Default: <code>http://localhost:3000/send</code> (Sesuai port Node.js di server)</small>
                </div>
                <div class="form-group">
                    <label class="form-label" style="display:flex; justify-content:space-between; align-items:center;">
                        <span>Grup WA Tujuan Notifikasi Guru</span>
                        <a href="javascript:void(0)" onclick="$('#manualGroupWrapper').slideToggle(150)" style="font-size:0.8rem; font-weight:normal; text-decoration:none; color:var(--primary);">
                            ✏️ Input Manual ID
                        </a>
                    </label>
                    <div style="display:flex; gap:8px;">
                        <select class="form-select" id="waGroupGuru" style="flex:1;">
                            <option value="${this.escapeHtml(savedGroupId)}">${savedGroupId ? '👥 Grup Tersimpan: ' + this.escapeHtml(savedGroupId) : '-- Pilih Grup WA Guru --'}</option>
                        </select>
                        <button type="button" class="btn btn-outline btn-sm" id="btnRefreshGroups" onclick="Absen.fetchWaGroups('${this.escapeHtml(savedGroupId)}')" title="Muat Ulang Daftar Grup WA">
                            🔄 Refresh Grup
                        </button>
                    </div>
                    <div id="manualGroupWrapper" style="display:none; margin-top:8px;">
                        <input type="text" class="form-input" id="waGroupGuruManual" placeholder="Tempel ID Grup WhatsApp (misal: 120363xxx@g.us)" value="${this.escapeHtml(savedGroupId)}" oninput="$('#waGroupGuru').val(this.value)">
                        <small class="text-muted">Masukkan ID grup secara langsung jika tidak muncul dalam daftar.</small>
                    </div>
                    <small class="text-muted" style="display:block; margin-top:4px;">Grup ini akan menerima siaran Absen Pagi & Absen Pulang Guru secara otomatis setiap hari kerja.</small>
                </div>

                <div style="background:var(--bg-light, #f8fafc); border:1px solid var(--border-light, #e2e8f0); border-radius:8px; padding:15px; margin-bottom:15px;">
                    <div style="font-weight:600; font-size:0.95rem; margin-bottom:12px; color:var(--text-dark, #1e293b); display:flex; align-items:center; gap:8px;">
                        <span>⏰ Jadwal Siaran Otomatis (Auto Broadcast) Rekap Guru</span>
                    </div>
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px;">
                        <div>
                            <label class="form-label" style="font-size:0.85rem;">Jam Broadcast Absen Pagi (WIB)</label>
                            <input type="time" class="form-input" id="waCutoffMasuk" value="${this.escapeHtml(s.wa_guru_cutoff_masuk || '06:30')}">
                            <small class="text-muted">Default: 06:30. Sistem otomatis mengirim rekap kehadiran pagi ke grup.</small>
                        </div>
                        <div>
                            <label class="form-label" style="font-size:0.85rem;">Jam Broadcast Absen Pulang (WIB)</label>
                            <input type="time" class="form-input" id="waCutoffPulang" value="${this.escapeHtml(s.wa_guru_cutoff_pulang || '17:00')}">
                            <small class="text-muted">Default: 17:00. Sistem otomatis mengirim rekap kepulangan sore ke grup.</small>
                        </div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding-top:10px; border-top:1px dashed var(--border-light, #cbd5e1); font-size:0.85rem;">
                        <div>
                            <div><b>Status Hari Ini:</b></div>
                            <div style="margin-top:2px;">
                                <span>Pagi: ${statusPagiBadge}</span> &nbsp;•&nbsp; 
                                <span>Pulang: ${statusPulangBadge}</span>
                            </div>
                        </div>
                        <button type="button" class="btn btn-outline btn-sm" onclick="Absen.resetWaBroadcastToday()" title="Hapus catatan pengiriman hari ini agar auto-sync dapat mengirim ulang otomatis">
                            🔄 Reset Status Hari Ini (Kirim Ulang)
                        </button>
                    </div>
                </div>

                <div style="background:var(--bg-light, #f0fdf4); border:1px solid #bbf7d0; border-radius:8px; padding:12px; margin-bottom:15px;">
                    <div style="font-weight:600; font-size:0.9rem; color:#166534; margin-bottom:6px;">
                        🚀 Kirim Instan Rekap Absen ke Grup (Manual / Pengujian)
                    </div>
                    <p style="font-size:0.82rem; color:#15803d; margin:0 0 10px 0;">
                        Klik tombol di bawah ini untuk langsung mengirimkan laporan kehadiran guru saat ini ke grup WhatsApp tanpa menunggu jam otomatis:
                    </p>
                    <div style="display:flex; gap:10px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="Absen.sendWaRekapNow('masuk')" style="border-color:#16a34a; color:#15803d; background:#fff;">
                            📋 Kirim Rekap Absen Pagi Sekarang
                        </button>
                        <button type="button" class="btn btn-outline btn-sm" onclick="Absen.sendWaRekapNow('pulang')" style="border-color:#0284c7; color:#0369a1; background:#fff;">
                            🏠 Kirim Rekap Absen Pulang Sekarang
                        </button>
                    </div>
                </div>

                <div class="form-group">
                    <label class="form-label">Template Pesan Notifikasi Siswa (Ke Orang Tua)</label>
                    <textarea class="form-input" id="waTemplate" rows="3" style="resize:vertical;">${this.escapeHtml(s.wa_message_template || 'Halo Orang Tua/Wali dari {nama}. Menginformasikan bahwa ananda telah {status_absen} di sekolah pada {waktu}. Terima Kasih.')}</textarea>
                    <small class="text-muted" style="display:block; margin-bottom:15px;">Gunakan <b>{nama}</b>, <b>{status_absen}</b>, <b>{waktu}</b> sebagai variabel.</small>
                </div>
                <div style="border-top:1px solid var(--border-light); padding-top:15px; margin-top:10px;">
                    <label class="form-label">Testing Pengiriman Pesan Bebas</label>
                    <div style="display:flex; gap:10px; margin-bottom:8px;">
                        <input type="text" class="form-input" id="waTestPhone" placeholder="Nomor HP / Group ID (misal: 0812xxx atau 120363xxx@g.us)" style="flex:1;">
                        <button class="btn btn-outline" onclick="Absen.testWa()">Tes Kirim Pesan</button>
                    </div>
                    <div style="margin-bottom:15px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="Absen.testSendToGroup()" style="border-color:#10B981; color:#059669;">
                            📲 Tes Kirim Pesan ke Grup Guru Terpilih
                        </button>
                    </div>
                </div>
                <div style="text-align:right;">
                    <button class="btn btn-primary" onclick="Absen.saveWaSettings()">💾 Simpan Semua Pengaturan</button>
                </div>
            `);
            this.checkWaStatus();
            this.fetchWaGroups(savedGroupId);
        });
    },

    fetchWaGroups(selectedId = '') {
        const $sel = $('#waGroupGuru');
        const $btn = $('#btnRefreshGroups');
        const currentSelected = selectedId || $sel.val() || $('#waGroupGuruManual').val() || '';

        $btn.html('Memuat... ⏳').prop('disabled', true);

        this.api('settings.php?action=get_wa_groups', { timeout: 65000 }).done(res => {
            if (res.success && Array.isArray(res.data) && res.data.length > 0) {
                let html = '<option value="">-- Pilih Grup WA Guru --</option>';
                let matched = false;

                res.data.forEach(g => {
                    const isSel = (g.id === currentSelected) ? 'selected' : '';
                    if (isSel) matched = true;
                    html += `<option value="${this.escapeHtml(g.id)}" ${isSel}>👥 ${this.escapeHtml(g.name)} (${this.escapeHtml(g.id)})</option>`;
                });

                if (currentSelected && !matched) {
                    html = `<option value="${this.escapeHtml(currentSelected)}" selected>👥 [Tersimpan] ID: ${this.escapeHtml(currentSelected)}</option>` + html;
                }

                $sel.html(html);
                $sel.on('change', function() {
                    $('#waGroupGuruManual').val($(this).val());
                });
                EModal.toast({ type: 'success', message: `${res.data.length} Grup WA berhasil dimuat!` });
            } else if (res.success && Array.isArray(res.data) && res.data.length === 0) {
                $sel.html(`<option value="${this.escapeHtml(currentSelected)}">${currentSelected ? '👥 Grup Tersimpan: ' + this.escapeHtml(currentSelected) : '-- Tidak Ada Grup Terdeteksi --'}</option>`);
                EModal.toast({ type: 'info', message: 'Tidak ada grup WhatsApp terdeteksi pada akun ini.' });
            } else {
                EModal.toast({ type: 'warning', title: 'Perhatian', message: res.message || 'Pastikan status WhatsApp sudah TERHUBUNG (Scan Barcode).' });
            }
        }).fail(xhr => {
            const msg = xhr.responseJSON?.message || 'Server WA Gateway belum aktif atau tidak merespon.';
            EModal.toast({ type: 'error', title: 'Gagal Muat Grup', message: msg });
        }).always(() => {
            $btn.html('🔄 Refresh Grup').prop('disabled', false);
        });
    },

    resetWaBroadcastToday() {
        EModal.confirm({
            title: 'Reset Status Siaran Hari Ini',
            message: 'Yakin ingin mereset status siaran hari ini? Sistem akan menghapus tanda kirim hari ini sehingga laporan kehadiran guru dapat dikirim ulang secara otomatis jika waktu saat ini sudah melewati jam broadcast.',
            type: 'warning',
            confirmText: 'Ya, Reset Status',
            onConfirm: () => {
                const loader = EModal.loading('Mereset status siaran...');
                this.api('settings.php?action=reset_wa_broadcast_today', { method: 'POST' }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    this.loadWaSettings();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mereset status siaran.' });
                });
            }
        });
    },

    sendWaRekapNow(tipe = 'masuk') {
        const label = (tipe === 'masuk') ? 'Absen Pagi' : 'Absen Pulang';
        EModal.confirm({
            title: `Kirim Rekap ${label} Sekarang`,
            message: `Kirim laporan ${label} seluruh guru hari ini ke grup WhatsApp yang dipilih sekarang?`,
            type: 'info',
            confirmText: 'Ya, Kirim Sekarang',
            onConfirm: () => {
                const loader = EModal.loading(`Menyusun dan mengirim laporan ${label} ke Grup WA...`);
                this.api('settings.php?action=send_wa_rekap_now', {
                    method: 'POST',
                    timeout: 70000,
                    data: { tipe: tipe }
                }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    this.loadWaSettings();
                }).fail(xhr => {
                    EModal.close(loader);
                    const msg = xhr.statusText === 'timeout'
                        ? 'Pengiriman membutuhkan waktu lebih lama di server WA. Silakan cek grup WhatsApp Anda.'
                        : (xhr.responseJSON?.message || `Gagal mengirim rekap ${label}.`);
                    EModal.toast({ type: 'error', title: 'Gagal', message: msg });
                });
            }
        });
    },

    testSendToGroup() {
        const groupId = $('#waGroupGuru').val() || $('#waGroupGuruManual').val();
        if (!groupId) {
            return EModal.toast({ type: 'warning', message: 'Pilih atau masukkan ID Grup WhatsApp terlebih dahulu!' });
        }

        const loader = EModal.loading('Mengirim pesan pengujian ke grup...');
        this.api('settings.php?action=wa_test', {
            method: 'POST',
            timeout: 70000,
            data: {
                number: groupId,
                message: 'Halo! Ini adalah pesan uji coba integrasi Grup WhatsApp E-Portal Absensi.'
            }
        }).done(res => {
            EModal.close(loader);
            EModal.toast({ type: 'success', title: 'Terkirim', message: res.message });
        }).fail(xhr => {
            EModal.close(loader);
            const msg = xhr.statusText === 'timeout'
                ? 'Waktu pengujian melebihi batas waktu (timeout), namun pesan kemungkinan sedang dikirim oleh server WhatsApp.'
                : (xhr.responseJSON?.message || 'Gagal mengirim pesan ke grup.');
            EModal.toast({ type: 'error', title: 'Gagal', message: msg });
        });
    },

    testWa() {
        const phone = $('#waTestPhone').val();
        
        if (!phone) {
            return EModal.toast({ type: 'warning', message: 'Masukkan Nomor HP / Group ID untuk testing!' });
        }

        const loader = EModal.loading('Mengirim pesan percobaan...');
        
        this.api('settings.php?action=wa_test', {
            method: 'POST',
            timeout: 70000,
            data: { number: phone, message: 'Halo! Ini adalah pesan pengujian WhatsApp Gateway dari E-Portal.' }
        }).done(res => {
            EModal.close(loader);
            EModal.toast({ type: 'success', title: 'Terkirim', message: res.message });
        }).fail(xhr => {
            EModal.close(loader);
            const msg = xhr.statusText === 'timeout'
                ? 'Waktu pengujian melebihi batas waktu (timeout), namun pesan kemungkinan sedang dikirim oleh server WhatsApp.'
                : (xhr.responseJSON?.message || 'Gagal mengirim pesan.');
            EModal.toast({ type: 'error', title: 'Gagal', message: msg });
        });
    },

    saveWaSettings() {
        const groupId = $('#waGroupGuruManual').val() || $('#waGroupGuru').val() || '';
        const data = {
            wa_gateway_url: $('#waUrl').val(),
            wa_message_template: $('#waTemplate').val(),
            wa_group_guru_id: groupId,
            wa_guru_cutoff_masuk: $('#waCutoffMasuk').val() || '06:30',
            wa_guru_cutoff_pulang: $('#waCutoffPulang').val() || '17:00'
        };
        const loader = EModal.loading('Menyimpan pengaturan WhatsApp...');
        this.api('settings.php?action=save_wa', { method: 'POST', data }).done(res => {
            EModal.close(loader);
            EModal.toast({ type: 'success', message: res.message });
            this.loadWaSettings();
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({ type: 'error', message: xhr.responseJSON?.message || 'Gagal menyimpan pengaturan.' });
        });
    },

    // ==================== MAPPING PEGAWAI ====================
    renderMapping($container) {
        $container.html(`
            <div class="card">
                <div class="card-header">
                    <div>
                        <h3>Mapping ID Pegawai & Mesin</h3>
                        <p class="text-muted">Cocokkan ID/PIN di mesin fingerprint dengan data guru/karyawan di portal.</p>
                    </div>
                </div>
                <div class="card-body">
                    <div id="mappingTableWrapper"><div class="skeleton-card" style="height:300px;"></div></div>
                    <div style="margin-top:20px; display:flex; justify-content:flex-end;">
                        <button class="btn btn-primary" onclick="Absen.saveMapping()">💾 Simpan Semua Mapping</button>
                    </div>
                </div>
            </div>
        `);

        this.api('mapping.php?action=list').done(res => {
            const data = res.data || [];
            const rows = data.map((u, idx) => `
                <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${this.escapeHtml(u.nama_lengkap)}</strong></td>
                    <td>${this.escapeHtml(u.nik || '-')}</td>
                    <td><span class="badge badge-info">${this.escapeHtml(u.role)}</span></td>
                    <td>
                        <input type="text" class="form-input mapping-input" 
                               data-userid="${u.user_id}" 
                               value="${this.escapeHtml(u.mesin_pin || '')}" 
                               placeholder="PIN di Mesin" style="max-width:150px;">
                    </td>
                </tr>
            `).join('');

            $('#mappingTableWrapper').html(`
                <div class="data-table-wrapper">
                    <table class="data-table">
                        <thead>
                            <tr><th width="50">No</th><th>Nama Pegawai</th><th>NIK</th><th>Role</th><th>PIN di Mesin Fingerprint</th></tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            `);
        });
    },

    saveMapping() {
        const mappings = [];
        $('.mapping-input').each(function() {
            const user_id = $(this).data('userid');
            const mesin_pin = $(this).val().trim();
            mappings.push({ user_id, mesin_pin });
        });

        this.api('mapping.php?action=save', { method: 'POST', data: { mappings } }).done(res => {
            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan.' });
        });
    },

    // ==================== TARIK DATA / LOG ====================
    renderLog($container) {
        const today = Absen.getLocalDateStr();
        $container.html(`
            <div class="card">
                <div class="card-header">
                    <div>
                        <h3 style="display:flex; align-items:center; gap:10px;">
                            Data Log Mesin 
                            <span style="font-size:0.75rem; padding:4px 8px; background:#dcfce7; color:#166534; border-radius:12px;">Auto-Sync Aktif</span>
                        </h3>
                        <p class="text-muted">Sistem otomatis menarik data dari mesin setiap saat.</p>
                    </div>
                    <div class="ea-toolbar">
                        <button class="btn btn-outline" onclick="Absen.pullData()" id="btnPullData">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                            Tarik Manual (Darurat)
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    <div class="filter-bar" style="flex-wrap:wrap; gap:10px; align-items:flex-end;">
                        <div class="filter-item"><label>Tanggal Log</label><input type="date" class="form-input" id="logTanggal" value="${today}"></div>
                        <div class="filter-item" style="flex:1 1 200px; min-width:180px;"><label>Cari Nama / PIN</label><input type="text" class="form-input" id="logSearch" placeholder="🔍 Cari nama atau PIN..."></div>
                        <div class="filter-item" style="min-width:160px;"><label>Filter Mesin</label><select class="form-select" id="logMesinFilter"><option value="">Semua Mesin</option></select></div>
                        <div class="filter-item"><button class="btn btn-outline" onclick="Absen.loadLogs()">🔍 Filter</button></div>
                    </div>
                    <div id="logFilterInfo" style="font-size:0.8rem; color:#64748b; margin-bottom:8px;"></div>
                    <div id="logTableWrapper"><div class="skeleton-card" style="height:200px;"></div></div>
                </div>
            </div>
        `);
        $('#logSearch').on('input', () => this.renderLogsTable());
        $('#logMesinFilter').on('change', () => this.renderLogsTable());
        this.loadLogs();
    },

    pullData() {
        const $btn = $('#btnPullData');
        $btn.html('Menarik Data... ⏳').prop('disabled', true);
        
        this.api('sync.php?action=pull').done(res => {
            EModal.toast({ type: 'success', title: 'Sinkronisasi Manual Selesai', message: res.message });
            this.loadLogs();
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Mesin tidak merespon.' });
        }).always(() => {
            $btn.html('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg> Tarik Manual (Darurat)').prop('disabled', false);
        });
    },

    loadLogs() {
        const tgl = $('#logTanggal').val();
        this.api(`sync.php?action=logs&tanggal=${tgl}`).done(res => {
            const data = res.data || [];
            this.state.logsCache = data;

            // Populate machine filter dropdown dynamically
            const prevMesin = $('#logMesinFilter').val() || '';
            const mesinNames = Array.from(new Set(data.map(l => (l.nama_mesin || '').trim()).filter(Boolean))).sort();
            let opts = '<option value="">Semua Mesin</option>';
            mesinNames.forEach(mn => {
                opts += `<option value="${this.escapeHtml(mn)}" ${mn === prevMesin ? 'selected' : ''}>${this.escapeHtml(mn)}</option>`;
            });
            $('#logMesinFilter').html(opts);
            this.renderLogsTable();
        });
    },

    filterLogByPin(pin) {
        $('#logSearch').val(pin || '').trigger('input');
    },

    renderLogsTable() {
        const allData = this.state.logsCache || [];
        if (!allData.length) {
            $('#logFilterInfo').text('');
            $('#logTableWrapper').html(`<div class="empty-state"><h3>Kosong</h3><p>Belum ada data log yang ditarik untuk tanggal ini.</p></div>`);
            return;
        }

        const q = String($('#logSearch').val() || '').trim().toLowerCase();
        const mesinFilter = String($('#logMesinFilter').val() || '').trim();
        const data = allData.filter(l => {
            if (mesinFilter && (l.nama_mesin || '').trim() !== mesinFilter) return false;
            if (!q) return true;
            return String(l.nama_pegawai || '').toLowerCase().includes(q)
                || String(l.mesin_pin || '').toLowerCase().includes(q)
                || String(l.nama_mesin || '').toLowerCase().includes(q)
                || String(l.info_peran || '').toLowerCase().includes(q);
        });

        $('#logFilterInfo').html(
            (q || mesinFilter)
                ? `Menampilkan <strong>${data.length}</strong> dari ${allData.length} log. <a href="javascript:void(0)" onclick="$('#logSearch').val(''); $('#logMesinFilter').val(''); Absen.renderLogsTable();" style="margin-left:8px; color:var(--primary-color);">Reset Filter</a>`
                : `Total: <strong>${allData.length}</strong> log tap mesin`
        );

        if (!data.length) {
            $('#logTableWrapper').html(`<div class="empty-state"><h3>Tidak Ditemukan</h3><p>Tidak ada log yang cocok dengan filter pencarian.</p></div>`);
            return;
        }

        const stateLabels = {
            0: 'Check-In',
            1: 'Check-Out',
            2: 'Break-Out',
            3: 'Break-In',
            4: 'OT-In',
            5: 'OT-Out',
            127: 'Normal (Auto)',
            255: 'Normal (Auto)'
        };
        const typeLabels = {
            0: 'Password',
            1: 'Fingerprint',
            2: 'Card',
            3: 'Password',
            4: 'Card',
            15: 'Face',
            16: 'Face',
            25: 'Palm'
        };

        const rows = data.map(l => {
            const stCode = parseInt(l.status_absen, 10);
            const stLabel = stateLabels[stCode] || String(l.status_absen);
            const stBadgeClass = stCode === 0
                ? 'badge-success'
                : ((stCode === 127 || stCode === 255) ? 'badge-info' : 'badge-warning');
            const vLabel = typeLabels[parseInt(l.verify_type, 10)] || String(l.verify_type);
            const safeNama = this.escapeHtml(l.nama_pegawai || '(Belum di-mapping)');
            const safeWaktu = this.escapeHtml(l.waktu_absen);
            const safePin = this.escapeHtml(l.mesin_pin);
            const tapTime = l.tap_time || (l.waktu_absen ? String(l.waktu_absen).substring(11, 16) : '-');
            const jamDatang = l.jam_datang || '-';
            let datangHint = '';
            if (jamDatang !== '-' && tapTime !== '-' && jamDatang !== tapTime) {
                const asalMesin = l.jam_masuk_mesin ? `di ${this.escapeHtml(l.jam_masuk_mesin)}` : '';
                const jmlTap = l.morning_tap_count > 1 ? ` • ${l.morning_tap_count} tap pagi` : '';
                datangHint = `<div style="font-size:0.7rem; color:#b45309; margin-top:2px;"><a href="javascript:void(0)" onclick="Absen.filterLogByPin('${safePin.replace(/'/g, '&#39;')}')" style="color:#b45309; text-decoration:underline;">Tap awal ${asalMesin}${jmlTap}</a></div>`;
            }

            // Show subtle server-received time hint if machine timestamp drifted >= 3 minutes from created_at
            let driftHint = '';
            if (l.created_at && l.waktu_absen) {
                const tTap = new Date(String(l.waktu_absen).replace(' ', 'T')).getTime();
                const tSrv = new Date(String(l.created_at).replace(' ', 'T')).getTime();
                if (!isNaN(tTap) && !isNaN(tSrv)) {
                    const diffMin = Math.round((tTap - tSrv) / 60000);
                    if (Math.abs(diffMin) >= 3 && Math.abs(diffMin) <= 180) {
                        const srvShort = String(l.created_at).substring(11, 16);
                        driftHint = `<div style="font-size:0.7rem; color:#64748b; margin-top:2px;">Server WIB: ${this.escapeHtml(srvShort)} (${diffMin > 0 ? '+' : ''}${diffMin} mnt)</div>`;
                    }
                }
            }

            return `
            <tr>
                <td>${safeWaktu}${driftHint}</td>
                <td><strong>${this.escapeHtml(jamDatang)}</strong>${datangHint}</td>
                <td><strong>${this.escapeHtml(l.jam_pulang || '-')}</strong></td>
                <td><a href="javascript:void(0)" onclick="Absen.filterLogByPin('${safePin.replace(/'/g, '&#39;')}')" title="Lihat semua tap PIN ini" style="font-weight:600; color:var(--primary-color); text-decoration:none;">${safePin}</a></td>
                <td><strong>${safeNama}</strong><br><small class="text-muted">${this.escapeHtml(l.info_peran || '-')}</small></td>
                <td><span class="badge ${stBadgeClass}">${this.escapeHtml(stLabel)}</span></td>
                <td>${this.escapeHtml(vLabel)}</td>
                <td>${this.escapeHtml(l.nama_mesin)}</td>
                <td style="text-align:right;">
                    <button class="btn btn-outline" style="padding:4px 8px; font-size:12px; color:#dc2626; border-color:#fecaca;" onclick="Absen.deleteLog(${parseInt(l.id, 10)}, '${safeNama.replace(/'/g, '&#39;')}', '${safeWaktu.replace(/'/g, '&#39;')}')">Hapus</button>
                </td>
            </tr>
        `;
        }).join('');

        $('#logTableWrapper').html(`
            <div class="data-table-wrapper">
                <table class="data-table">
                    <thead><tr><th>Waktu Tap</th><th>Jam Datang</th><th>Jam Pulang</th><th>PIN Mesin</th><th>Nama (Mapping)</th><th>Status Mesin</th><th>Metode</th><th>Nama Mesin</th><th style="text-align:right;">Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `);
    },

    deleteLog(id, nama, waktu) {
        if (!id) return;
        EModal.confirm({
            title: 'Hapus Log Absen Salah',
            message: `Yakin ingin menghapus log milik <strong>${nama}</strong> pada <strong>${waktu}</strong>?<br><small style="color:#64748b;">Gunakan fitur ini jika mesin salah mengenali wajah/PIN. Data kehadiran di E-Absen, E-Academic & Portal Siswa akan langsung disinkronkan ulang.</small>`,
            type: 'danger',
            confirmText: 'Ya, Hapus Log',
            onConfirm: () => {
                this.api('sync.php?action=delete_log', { method: 'POST', data: { id } }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message || 'Log berhasil dihapus.' });
                    this.loadLogs();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus log.' });
                });
                return false;
            }
        });
    },

    // ==================== REKAP ====================
    renderRekap($container) {
        const today = Absen.getLocalDateStr();
        const isAdmin = this.state.user.role === 'superadmin';
        
        $container.html(`
            <div class="card">
                <div class="card-header">
                    <div>
                        <h3>Rekapitulasi Kehadiran</h3>
                        <p class="text-muted">Data jam masuk dan pulang hasil kalkulasi dari log mesin.</p>
                    </div>
                    ${isAdmin ? `
                    <div class="ea-toolbar" style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn btn-primary" onclick="Absen.generateRekap()" id="btnGenRekap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21.5 2v6h-6M2.13 15.57a10 10 0 1 0 14.9-10.42L21.5 8M2.5 22v-6h6M21.87 8.43a10 10 0 1 0-14.9 10.42L2.5 16"/></svg>
                            Generate Rekap Hari Ini
                        </button>
                        <button class="btn btn-outline" onclick="Absen.sendWaGroup('masuk')" title="Kirim Laporan Absen Pagi Guru ke Grup WA" style="border-color:#10B981; color:#059669; font-weight:600; display:flex; align-items:center; gap:6px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M22 2L11 13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                            Kirim Absen Pagi ke WA
                        </button>
                        <button class="btn btn-outline" onclick="Absen.sendWaGroup('pulang')" title="Kirim Laporan Absen Pulang Guru ke Grup WA" style="border-color:#3B82F6; color:#2563EB; font-weight:600; display:flex; align-items:center; gap:6px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M22 2L11 13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                            Kirim Absen Pulang ke WA
                        </button>
                    </div>
                    ` : ''}
                </div>
                <div class="card-body">
                    <div class="filter-bar">
                        <div class="filter-item"><label>Tanggal</label><input type="date" class="form-input" id="rekapTanggal" value="${today}"></div>
                        <div class="filter-item" style="flex-direction:row; gap:8px;">
                            <button class="btn btn-outline" onclick="Absen.loadRekap()">🔍 Tampilkan</button>
                            <button class="btn btn-success" onclick="Absen.exportExcel()" style="background:#10B981; color:white; border:none;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M14 2H6a2 2 0 0 0-2 2v16c0 1.1.9 2 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/><path d="M14 3v5h5M16 13H8M16 17H8M10 9H8"/></svg>
                                Export Excel
                            </button>
                        </div>
                    </div>
                    
                    ${isAdmin ? `
                    <div style="margin-bottom: 16px; border-bottom: 1px solid var(--border-color); display: flex; gap: 16px;">
                        <button class="rekap-tab-btn active" data-tab="guru" onclick="Absen.switchRekapTab('guru')" style="background: none; border: none; padding: 8px 16px; cursor: pointer; border-bottom: 2px solid var(--primary-color); font-weight: 600; color: var(--primary-color);">Guru / Pegawai</button>
                        <button class="rekap-tab-btn" data-tab="siswa" onclick="Absen.switchRekapTab('siswa')" style="background: none; border: none; padding: 8px 16px; cursor: pointer; border-bottom: 2px solid transparent; color: var(--text-muted);">Siswa</button>
                    </div>
                    <div id="rekapTableWrapperGuru" class="rekap-tab-content active"><div class="skeleton-card" style="height:200px;"></div></div>
                    <div id="rekapTableWrapperSiswa" class="rekap-tab-content" style="display:none;"><div class="skeleton-card" style="height:200px;"></div></div>
                    <input type="hidden" id="activeRekapTab" value="guru">
                    ` : `
                    <div id="rekapTableWrapperGuru" class="rekap-tab-content active"><div class="skeleton-card" style="height:200px;"></div></div>
                    <input type="hidden" id="activeRekapTab" value="guru">
                    `}
                </div>
            </div>
        `);
        this.loadRekap();
    },

    switchRekapTab(tab) {
        $('.rekap-tab-btn').css({ 'border-bottom': '2px solid transparent', 'color': 'var(--text-muted)', 'font-weight': 'normal' });
        $(`.rekap-tab-btn[data-tab="${tab}"]`).css({ 'border-bottom': '2px solid var(--primary-color)', 'color': 'var(--primary-color)', 'font-weight': '600' });
        
        $('.rekap-tab-content').hide();
        $(`#rekapTableWrapper${tab === 'guru' ? 'Guru' : 'Siswa'}`).fadeIn(200);
        $('#activeRekapTab').val(tab);
    },

    generateRekap() {
        const tgl = $('#rekapTanggal').val();
        $('#btnGenRekap').text('Processing...').prop('disabled', true);
        
        this.api(`rekap.php?action=generate&tanggal=${tgl}`).done(res => {
            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
            this.loadRekap();
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error.' });
        }).always(() => {
            $('#btnGenRekap').html('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21.5 2v6h-6M2.13 15.57a10 10 0 1 0 14.9-10.42L21.5 8M2.5 22v-6h6M21.87 8.43a10 10 0 1 0-14.9 10.42L2.5 16"/></svg> Generate Rekap Hari Ini').prop('disabled', false);
        });
    },

    sendWaGroup(tipe = 'masuk') {
        const tanggal = $('#rekapTanggal').val() || Absen.getLocalDateStr();
        const label = tipe === 'masuk' ? 'Absen Pagi' : 'Absen Pulang';
        
        EModal.confirm({
            title: `Kirim ${label} ke Grup WA`,
            message: `Kirim rekapitulasi <strong>${label} Guru</strong> untuk tanggal <strong>${tanggal}</strong> ke Grup WhatsApp yang telah dikonfigurasi?`,
            type: 'info',
            confirmText: 'Ya, Kirim Sekarang',
            onConfirm: () => {
                const loader = EModal.loading(`Mengirim laporan ${label} ke Grup WhatsApp...`);
                this.api('rekap.php?action=send_wa_group', {
                    method: 'POST',
                    data: { tanggal, tipe }
                }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Terkirim', message: res.message || 'Laporan berhasil dikirim ke grup WhatsApp!' });
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mengirim laporan ke grup WA.' });
                });
            }
        });
    },

    loadRekap() {
        const tgl = $('#rekapTanggal').val();
        this.api(`rekap.php?action=report&tanggal=${tgl}`).done(res => {
            const data = res.data || { guru: [], siswa: [] };
            
            const badgeMap = { 'Hadir': 'badge-success', 'Terlambat': 'badge-warning', 'Alpha': 'badge-danger', 'Izin': 'badge-info', 'Sakit': 'badge-info' };
            
            // 1. Render Guru Table
            if (!data.guru || !data.guru.length) {
                $('#rekapTableWrapperGuru').html(`<div class="empty-state"><h3>Belum Ada Data Rekap</h3><p>Pilih tanggal lalu klik Generate Rekap.</p></div>`);
            } else {
                const rowsGuru = data.guru.map((r, idx) => `
                    <tr>
                        <td>${idx + 1}</td>
                        <td><strong>${this.escapeHtml(r.nama_lengkap)}</strong></td>
                        <td><span class="badge ${badgeMap[r.status] || 'badge-info'}">${this.escapeHtml(r.status)}</span></td>
                        <td><strong>${this.escapeHtml(r.jam_masuk || '-')}</strong></td>
                        <td>${this.escapeHtml(r.jam_istirahat || '-')}</td>
                        <td><strong>${this.escapeHtml(r.jam_pulang || '-')}</strong></td>
                    </tr>
                `).join('');
                $('#rekapTableWrapperGuru').html(`
                    <div class="data-table-wrapper">
                        <table class="data-table" id="rekapTableExportGuru">
                            <thead><tr><th width="50">No</th><th>Nama Pegawai</th><th>Status</th><th>Jam Datang / Masuk</th><th>Jam Istirahat</th><th>Jam Pulang</th></tr></thead>
                            <tbody>${rowsGuru}</tbody>
                        </table>
                    </div>
                `);
            }

            // 2. Render Siswa Table (if admin)
            if ($('#rekapTableWrapperSiswa').length) {
                if (!data.siswa || !data.siswa.length) {
                    $('#rekapTableWrapperSiswa').html(`<div class="empty-state"><h3>Belum Ada Data Siswa</h3><p>Siswa melakukan presensi via mesin atau sinkronisasi absen.</p></div>`);
                } else {
                    const rowsSiswa = data.siswa.map((r, idx) => `
                        <tr>
                            <td>${idx + 1}</td>
                            <td><strong>${this.escapeHtml(r.nama_lengkap)}</strong><br><small class="text-muted">NIS: ${this.escapeHtml(r.nik)}</small></td>
                            <td>${this.escapeHtml(r.jabatan)}</td>
                            <td>
                                <span class="badge ${badgeMap[r.status] || 'badge-info'}">${this.escapeHtml(r.status)}</span>
                                ${r.sumber_info ? `<div style="font-size:0.72rem; color:#64748b; margin-top:3px;">${this.escapeHtml(r.sumber_info)}</div>` : ''}
                            </td>
                            <td><strong>${this.escapeHtml(r.jam_masuk || '-')}</strong></td>
                            <td>${this.escapeHtml(r.jam_istirahat || '-')}</td>
                            <td><strong>${this.escapeHtml(r.jam_pulang || '-')}</strong></td>
                        </tr>
                    `).join('');
                    $('#rekapTableWrapperSiswa').html(`
                        <div class="data-table-wrapper">
                            <table class="data-table" id="rekapTableExportSiswa">
                                <thead><tr><th width="50">No</th><th>Nama Siswa</th><th>Kelas</th><th>Status</th><th>Jam Datang / Masuk</th><th>Jam Istirahat</th><th>Jam Pulang</th></tr></thead>
                                <tbody>${rowsSiswa}</tbody>
                            </table>
                        </div>
                    `);
                }
            }
        });
    },

    loadSheetJS(callback) {
        if (window.XLSX) { callback(); return; }
        const loader = EModal.loading('Memuat komponen Excel...');
        const localVendor = (this.baseUrl || '../../') + 'assets/vendor/xlsx.full.min.js';
        $.getScript(localVendor)
            .done(() => { EModal.close(loader); callback(); })
            .fail(() => {
                $.getScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js')
                    .done(() => { EModal.close(loader); callback(); })
                    .fail(() => {
                        EModal.close(loader);
                        EModal.toast({ type: 'error', message: 'Gagal memuat pustaka Excel.' });
                    });
            });
    },

    exportExcel() {
        const tgl = $('#rekapTanggal').val() || Absen.getLocalDateStr();
        const activeTab = $('#activeRekapTab').val() || 'guru';
        const tableId = activeTab === 'guru' ? 'rekapTableExportGuru' : 'rekapTableExportSiswa';
        
        const table = document.getElementById(tableId);
        if (!table) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data untuk diekspor.' });
            return;
        }

        this.loadSheetJS(() => {
            try {
                const wb = XLSX.utils.table_to_book(table, {sheet: "Rekap " + activeTab});
                const filename = `Rekap_Absen_${activeTab}_${tgl}.xlsx`;
                const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
                const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => {
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                }, 1500);
                EModal.toast({ type: 'success', title: 'Berhasil', message: 'File Excel rekap presensi berhasil diunduh.' });
            } catch (err) {
                console.error('Export excel error:', err);
                XLSX.writeFile(wb, `Rekap_Absen_${activeTab}_${tgl}.xlsx`);
            }
        });
    },

    // ==================== HELPERS ====================
    api(endpoint, options = {}) {
        const isWa = endpoint.includes('wa') || endpoint.includes('send_wa_group');
        const defaultTimeout = isWa ? 70000 : 15000;
        const defaults = {
            url: this.moduleUrl + 'api/' + endpoint,
            dataType: 'json',
            contentType: 'application/json',
            timeout: defaultTimeout,
            headers: { 'Authorization': 'Bearer ' + (this.state.token || '') }
        };
        if (options.data && typeof options.data === 'object' && !(options.data instanceof FormData)) {
            options.data = JSON.stringify(options.data);
        }
        return $.ajax({ ...defaults, ...options });
    },

    doLogout() {
        EModal.confirm({
            title: 'Logout',
            message: 'Yakin ingin keluar dari E-Absen?',
            type: 'danger',
            confirmText: 'Ya, Logout',
            onConfirm: () => {
                const loader = EModal.loading('Logging out...');
                const token = this.state.token || (window.localStorage ? localStorage.getItem('eportal_token') : null);
                $.ajax({
                    url: this.baseUrl + 'api/auth.php?action=logout',
                    method: 'POST',
                    headers: { 'Authorization': 'Bearer ' + token },
                    complete: () => {
                        if (window.localStorage) {
                            localStorage.removeItem('eportal_token');
                            localStorage.removeItem('eportal_user');
                            localStorage.removeItem('eportal_school');
                            localStorage.removeItem('eportal_academic_year');
                        }
                        EModal.close(loader);
                        window.location.href = this.baseUrl + '#/login';
                    }
                });
            }
        });
    },

    getInitials(name) {
        if (!name) return '??';
        return name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
    },

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
};

$(document).ready(() => Absen.init());

