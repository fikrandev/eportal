/**
 * E-Portal Superadmin Panel
 * Complete admin interface for managing users, modules, and settings
 */
const Admin = {
    currentSection: 'dashboard',

    render(container, section = 'dashboard') {
        this.currentSection = section;
        const user = App.state.user;
        const school = App.state.school;

        if (user.role !== 'superadmin' && !App.hasPermission('admin_panel')) {
            App.navigate('dashboard');
            EModal.toast({ type: 'error', title: 'Akses Ditolak', message: 'Hanya administrator.' });
            return;
        }

        const canDashboard = App.hasPermission('admin_dashboard');
        const canYears = App.hasPermission('academic_years_manage');
        const canStudents = App.hasPermission('students_manage');
        const canLulus = App.hasPermission('siswa_lulus_manage');
        const canResign = canStudents || canLulus || App.hasPermission('siswa_resign_manage');
        const canFoto = App.hasPermission('foto_siswa_manage');
        const canGurus = App.hasPermission('gurus_manage');
        const canReferensi = App.hasPermission('referensi_manage');
        const canUsers = App.hasPermission('users_manage');
        const canModules = App.hasPermission('modules_manage');
        const canRoles = App.hasPermission('roles_manage');
        const canSettings = App.hasPermission('settings_manage');
        const canReset = App.hasPermission('reset_data_manage');

        const hasAkademik = canYears || canStudents || canLulus || canFoto || canGurus || canReferensi;
        const hasAdminPortal = canUsers || canModules || canRoles;
        const hasSistem = canSettings || canReset;

        container.innerHTML = `
        <div class="admin-wrapper">
            <div class="sidebar-overlay" id="sidebarOverlay" onclick="Admin.closeSidebar()"></div>
            <aside class="admin-sidebar" id="adminSidebar">
                <div class="sidebar-header">
                    <div class="sidebar-logo">
                        ${school.icon ? `<img src="${App.baseUrl}${school.icon}" alt="Logo">` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="3"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`}
                    </div>
                    <div class="sidebar-brand">
                        <h3>Admin Panel</h3>
                        <span>E-Portal</span>
                    </div>
                </div>
                <nav class="sidebar-nav">
                    ${canDashboard ? `
                    <div class="sidebar-nav-group">
                        <div class="sidebar-nav-label">Ringkasan</div>
                        <button class="sidebar-nav-item ${section==='dashboard'?'active':''}" data-section="dashboard" onclick="Admin.goTo('dashboard')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                            Dashboard
                        </button>
                    </div>` : ''}

                    ${hasAkademik ? `
                    <div class="sidebar-nav-group">
                        <div class="sidebar-nav-label">Data Akademik</div>
                        ${canYears ? `
                        <button class="sidebar-nav-item ${section==='academic-years'?'active':''}" data-section="academic-years" onclick="Admin.goTo('academic-years')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-5"/></svg>
                            Tahun Ajaran
                        </button>` : ''}
                        ${canStudents ? `
                        <button class="sidebar-nav-item ${section==='students'?'active':''}" data-section="students" onclick="Admin.goTo('students')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/><path d="M12 16v5"/></svg>
                            Data Siswa
                        </button>` : ''}
                        ${canLulus ? `
                        <button class="sidebar-nav-item ${section==='siswa-lulus'?'active':''}" data-section="siswa-lulus" onclick="Admin.goTo('siswa-lulus')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/><circle cx="12" cy="12" r="9" opacity="0.15"/></svg>
                            Siswa Lulus
                        </button>` : ''}
                        ${canResign ? `
                        <button class="sidebar-nav-item ${section==='pengunduran-diri'?'active':''}" data-section="pengunduran-diri" onclick="Admin.goTo('pengunduran-diri')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                            Pengunduran Diri
                        </button>` : ''}
                        ${canFoto ? `
                        <button class="sidebar-nav-item ${section==='foto-siswa'?'active':''}" data-section="foto-siswa" onclick="Admin.goTo('foto-siswa')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                            Foto Siswa
                        </button>` : ''}
                        ${canGurus ? `
                        <button class="sidebar-nav-item ${section==='gurus'?'active':''}" data-section="gurus" onclick="Admin.goTo('gurus')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            Data PTK
                        </button>` : ''}
                        ${canReferensi ? `
                        <button class="sidebar-nav-item ${section==='referensi'?'active':''}" data-section="referensi" onclick="Admin.goTo('referensi')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/><circle cx="12" cy="12" r="10" opacity="0.3"/></svg>
                            Data Referensi
                        </button>` : ''}
                    </div>` : ''}

                    ${hasAdminPortal ? `
                    <div class="sidebar-nav-group">
                        <div class="sidebar-nav-label">Administrasi Portal</div>
                        ${canUsers ? `
                        <button class="sidebar-nav-item ${section==='users'?'active':''}" data-section="users" onclick="Admin.goTo('users')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            Kelola User
                        </button>` : ''}
                        ${canModules ? `
                        <button class="sidebar-nav-item ${section==='modules'?'active':''}" data-section="modules" onclick="Admin.goTo('modules')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 8v8M8 12h8"/></svg>
                            Kelola Modul
                        </button>` : ''}
                        ${canRoles ? `
                        <button class="sidebar-nav-item ${section==='roles'?'active':''}" data-section="roles" onclick="Admin.goTo('roles')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                            Akses Modul
                        </button>` : ''}
                    </div>` : ''}

                    ${hasSistem ? `
                    <div class="sidebar-nav-group">
                        <div class="sidebar-nav-label">Sistem</div>
                        ${canSettings ? `
                        <button class="sidebar-nav-item ${section==='notifications'?'active':''}" data-section="notifications" onclick="Admin.goTo('notifications')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                            Pusat Notifikasi
                        </button>
                        <button class="sidebar-nav-item ${section==='settings'?'active':''}" data-section="settings" onclick="Admin.goTo('settings')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                            Pengaturan
                        </button>` : ''}
                        ${canReset ? `
                        <button class="sidebar-nav-item ${section==='reset-data'?'active':''}" data-section="reset-data" onclick="Admin.goTo('reset-data')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="m12 7v5l4 2"/></svg>
                            Reset Data
                        </button>` : ''}
                    </div>` : ''}
                </nav>
                <div class="sidebar-footer">
                    <div class="sidebar-user">
                        <div class="sidebar-user-avatar">${App.getInitials(user.nama_lengkap)}</div>
                        <div class="sidebar-user-info">
                            <div class="name">${App.escapeHtml(user.nama_lengkap)}</div>
                            <div class="role">${App.escapeHtml(user.portal_role_nama || (user.role === 'superadmin' ? 'Super Administrator' : user.role))}</div>
                        </div>
                    </div>
                </div>
            </aside>
            <main class="admin-main">
                <header class="admin-topbar">
                    <div class="admin-topbar-left">
                        <button class="menu-toggle" onclick="Admin.toggleSidebar()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                        </button>
                        <h1 class="admin-page-title" id="adminPageTitle">Dashboard</h1>
                    </div>
                    <div class="admin-topbar-right">
                        <button class="back-to-portal" onclick="App.navigate('dashboard')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
                            Kembali ke Portal
                        </button>
                    </div>
                </header>
                <div class="admin-content" id="adminContent">
                    <div class="skeleton skeleton-card" style="height:200px;margin-bottom:16px"></div>
                </div>
            </main>
        </div>`;

        if (window.EPortalModuleBell) {
            const adminTopbarRight = document.querySelector('.admin-topbar-right');
            if (adminTopbarRight) {
                window.EPortalModuleBell.init({
                    baseUrl: App.baseUrl || '/',
                    moduleSlug: 'eportal',
                    container: adminTopbarRight,
                    prepend: true
                });
            }
        }

        this.loadSection(section);
    },

    goTo(section) {
        window.location.hash = '#/admin/' + section;
    },

    toggleSidebar() {
        $('#adminSidebar').toggleClass('show');
        $('#sidebarOverlay').toggleClass('show');
    },

    closeSidebar() {
        $('#adminSidebar').removeClass('show');
        $('#sidebarOverlay').removeClass('show');
    },

    loadSection(section) {
        this.closeSidebar();

        const permMap = {
            'dashboard': 'admin_dashboard',
            'users': 'users_manage',
            'roles': 'roles_manage',
            'gurus': 'gurus_manage',
            'students': 'students_manage',
            'siswa-lulus': 'siswa_lulus_manage',
            'foto-siswa': 'foto_siswa_manage',
            'referensi': 'referensi_manage',
            'modules': 'modules_manage',
            'academic-years': 'academic_years_manage',
            'notifications': 'settings_manage',
            'settings': 'settings_manage',
            'reset-data': 'reset_data_manage'
        };

        const requiredPerm = permMap[section];
        const hasResignAccess = section === 'pengunduran-diri' && (App.hasPermission('siswa_resign_manage') || App.hasPermission('students_manage') || App.hasPermission('siswa_lulus_manage'));
        if (requiredPerm && !App.hasPermission(requiredPerm) && !hasResignAccess) {
            EModal.toast({ type: 'warning', title: 'Akses Ditolak', message: 'Anda tidak memiliki hak akses untuk menu ini.' });
            for (const [sec, perm] of Object.entries(permMap)) {
                if (App.hasPermission(perm)) {
                    this.goTo(sec);
                    return;
                }
            }
            App.navigate('dashboard');
            return;
        }

        const titles = { dashboard:'Dashboard', users:'Kelola User', roles:'Akses Modul & Role', gurus:'Data PTK', students:'Data Siswa', 'siswa-lulus':'Siswa Lulus (Alumni)', 'pengunduran-diri':'Pengunduran Diri Siswa', 'foto-siswa':'Foto Siswa', referensi: 'Data Referensi', modules:'Kelola Modul', 'academic-years':'Tahun Ajaran', notifications:'Pusat Notifikasi', settings:'Pengaturan', 'reset-data':'Reset Data' };
        $('#adminPageTitle').text(titles[section] || 'Dashboard');
        $('.sidebar-nav-item').removeClass('active');
        $(`.sidebar-nav-item[data-section="${section}"]`).addClass('active');

        switch(section) {
            case 'dashboard': this.renderAdminDashboard(); break;
            case 'users': this.renderUserTabs(this.userTab || 'gurus'); break;
            case 'roles': this.renderRoles(); break;
            case 'gurus': this.usersType = 'gurus'; this.renderUsers("gurus"); break;
            case 'students': this.renderStudents(); break;
            case 'siswa-lulus': this.renderSiswaLulus(); break;
            case 'pengunduran-diri': this.renderPengunduranDiri(); break;
            case 'foto-siswa': this.renderFotoSiswa(); break;
            case 'referensi': this.renderReferensi(); break;
            case 'modules': this.renderModules(); break;
            case 'academic-years': this.renderAcademicYears(); break;
            case 'notifications': this.renderNotificationCenter(); break;
            case 'settings': this.renderSettings(); break;
            case 'reset-data': this.renderResetData(); break;
            default: this.renderAdminDashboard();
        }
    },

    // ==================== ADMIN DASHBOARD ====================
    renderAdminDashboard() {
        const user = App.state.user;
        const activeYear = App.state.academicYear;

        $('#adminContent').html(`
            <div style="display:flex; flex-direction:column; gap:20px;">
                <div class="skeleton" style="height:120px; border-radius:16px;"></div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:20px;">
                    <div class="skeleton" style="height:90px; border-radius:12px;"></div>
                    <div class="skeleton" style="height:90px; border-radius:12px;"></div>
                    <div class="skeleton" style="height:90px; border-radius:12px;"></div>
                    <div class="skeleton" style="height:90px; border-radius:12px;"></div>
                </div>
                <div style="display:grid; grid-template-columns:1fr; gap:24px;">
                    <div class="skeleton" style="height:200px; border-radius:12px;"></div>
                </div>
            </div>
        `);

        App.api('api/users.php?action=stats').done(res => {
            if (!res.success) {
                $('#adminContent').html(`
                    <div style="background:#fee2e2; border:1px solid #f87171; color:#991b1b; padding:18px 24px; border-radius:12px; margin:20px 0;">
                        <strong>Gagal memuat statistik dashboard:</strong> ${App.escapeHtml(res.message || 'Terjadi kesalahan sistem.')}
                        <div style="margin-top:12px;"><button class="btn btn-sm btn-primary" onclick="Admin.renderAdminDashboard()">Coba Lagi</button></div>
                    </div>
                `);
                return;
            }
            const s = res.data;

            const formatTimeAgo = (dateStr) => {
                try {
                    const date = new Date(dateStr.replace(/-/g, '/')); // Fix Safari parse
                    const seconds = Math.floor((new Date() - date) / 1000);
                    if (seconds < 60) return 'baru saja';
                    const minutes = Math.floor(seconds / 60);
                    if (minutes < 60) return `${minutes} menit lalu`;
                    const hours = Math.floor(minutes / 60);
                    if (hours < 24) return `${hours} jam lalu`;
                    const days = Math.floor(hours / 24);
                    return `${days} hari lalu`;
                } catch(e) {
                    return 'beberapa saat lalu';
                }
            };

            const rombelData = s.rombel || { levels: [], summary: { total_rombel: 0, laki_laki: 0, perempuan: 0, belum_diisi_jk: 0, total: 0 } };
            const rombelLevels = Array.isArray(rombelData.levels) ? rombelData.levels : [];
            const rombelSummary = rombelData.summary || { total_rombel: 0, laki_laki: 0, perempuan: 0, belum_diisi_jk: 0, total: 0 };

            const rombelPalette = [
                { bg: '#EFF6FF', border: '#BFDBFE', accent: '#1D4ED8', badgeBg: '#DBEAFE', badgeText: '#1E40AF' },
                { bg: '#ECFDF5', border: '#A7F3D0', accent: '#047857', badgeBg: '#D1FAE5', badgeText: '#065F46' },
                { bg: '#FFFBEB', border: '#FDE68A', accent: '#B45309', badgeBg: '#FEF3C7', badgeText: '#92400E' },
                { bg: '#F5F3FF', border: '#DDD6FE', accent: '#6D28D9', badgeBg: '#EDE9FE', badgeText: '#5B21B6' }
            ];

            const rombelCardsHtml = rombelLevels.length > 0
                ? rombelLevels.map((lvl, idx) => {
                    const pal = rombelPalette[idx % rombelPalette.length];
                    const classes = Array.isArray(lvl.classes) ? lvl.classes : [];
                    const classRowsHtml = classes.length > 0
                        ? classes.map(c => `
                            <tr style="border-top:1px solid #e2e8f0;">
                                <td style="padding:6px 8px; font-weight:600; color:#1e293b;">${App.escapeHtml(c.nama_kelas)}</td>
                                <td style="padding:6px 8px; text-align:right; color:#1d4ed8; font-weight:600;">${c.laki_laki}</td>
                                <td style="padding:6px 8px; text-align:right; color:#be185d; font-weight:600;">${c.perempuan}</td>
                                <td style="padding:6px 8px; text-align:right; color:#0f172a; font-weight:700;">${c.total}</td>
                            </tr>
                        `).join('')
                        : `<tr><td colspan="4" style="padding:8px; text-align:center; color:#94a3b8; font-size:0.78rem;">Belum ada siswa di tingkat ini</td></tr>`;

                    return `
                        <div style="background:${pal.bg}; border:1px solid ${pal.border}; border-radius:12px; padding:16px 18px; display:flex; flex-direction:column; gap:12px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <strong style="font-size:1rem; color:#0f172a;">${App.escapeHtml(lvl.label)}</strong>
                                <span style="background:${pal.badgeBg}; color:${pal.badgeText}; padding:4px 10px; border-radius:999px; font-size:0.75rem; font-weight:700; white-space:nowrap;">${lvl.jumlah_rombel} Rombel</span>
                            </div>
                            <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">
                                <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:10px 8px; text-align:center;">
                                    <div style="font-size:0.72rem; color:#64748b; font-weight:700; text-transform:uppercase;">L</div>
                                    <div style="font-size:1.25rem; font-weight:800; color:#1d4ed8; margin-top:2px;">${lvl.laki_laki}</div>
                                </div>
                                <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:10px 8px; text-align:center;">
                                    <div style="font-size:0.72rem; color:#64748b; font-weight:700; text-transform:uppercase;">P</div>
                                    <div style="font-size:1.25rem; font-weight:800; color:#be185d; margin-top:2px;">${lvl.perempuan}</div>
                                </div>
                                <div style="background:#ffffff; border:1px solid ${pal.border}; border-radius:8px; padding:10px 8px; text-align:center;">
                                    <div style="font-size:0.72rem; color:${pal.accent}; font-weight:700; text-transform:uppercase;">Total</div>
                                    <div style="font-size:1.25rem; font-weight:800; color:#0f172a; margin-top:2px;">${lvl.total}</div>
                                </div>
                            </div>
                            ${lvl.belum_diisi_jk > 0 ? `<div style="font-size:0.74rem; color:#b45309;">* ${lvl.belum_diisi_jk} siswa belum terisi L/P</div>` : ''}
                            <details style="background:#ffffff; border:1px solid #e2e8f0; border-radius:8px; padding:6px 10px;">
                                <summary style="cursor:pointer; font-size:0.78rem; font-weight:600; color:#475569; user-select:none;">Rincian per Kelas (${lvl.jumlah_rombel} rombel)</summary>
                                <div style="margin-top:8px; max-height:190px; overflow:auto;">
                                    <table style="width:100%; border-collapse:collapse; font-size:0.78rem;">
                                        <thead>
                                            <tr style="color:#64748b; text-align:left; font-size:0.72rem; text-transform:uppercase;">
                                                <th style="padding:4px 8px;">Kelas</th>
                                                <th style="padding:4px 8px; text-align:right;">L</th>
                                                <th style="padding:4px 8px; text-align:right;">P</th>
                                                <th style="padding:4px 8px; text-align:right;">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody>${classRowsHtml}</tbody>
                                    </table>
                                </div>
                            </details>
                        </div>
                    `;
                }).join('')
                : `<div style="grid-column:1/-1; text-align:center; padding:20px; color:#94a3b8; font-size:0.85rem;">Belum ada data rombel aktif.</div>`;

            let recentJournalsHtml = '';
            if (s.recent_journals && s.recent_journals.length > 0) {
                recentJournalsHtml = s.recent_journals.map(j => {
                    const timeLabel = formatTimeAgo(j.created_at || j.tanggal);
                    return `
                        <div style="padding:12px 16px; border-left:4px solid var(--primary); background:#f8fafc; border-radius: 0 8px 8px 0; border-top:1px solid #e2e8f0; border-right:1px solid #e2e8f0; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; gap:10px;">
                            <div>
                                <strong style="font-size:0.9rem; color:#1e293b; display:block;">${App.escapeHtml(j.guru_nama)}</strong>
                                <span style="font-size:0.78rem; color:#64748b;">Kelas: <strong>${App.escapeHtml(j.nama_kelas || '-')}</strong> • Mapel: <strong>${App.escapeHtml(j.nama_mapel || '-')}</strong> • Jam ke: ${App.escapeHtml(j.jam_ke || '-')}</span>
                            </div>
                            <span style="font-size:0.7rem; color:#94a3b8; font-weight:700; white-space:nowrap;">${timeLabel}</span>
                        </div>
                    `;
                }).join('');
            } else {
                recentJournalsHtml = `
                    <div style="text-align:center; padding:40px 20px; color:#94a3b8; font-style:italic; font-size:0.85rem; border: 1px dashed #cbd5e1; border-radius:8px; background:#f8fafc;">
                        Belum ada aktivitas pengisian jurnal guru hari ini.
                    </div>
                `;
            }

            $('#adminContent').html(`
                <style>
                    .admin-details-grid {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 24px;
                    }
                    @media (max-width: 900px) {
                        .admin-details-grid {
                            grid-template-columns: 1fr !important;
                        }
                    }
                </style>
                <div style="display:flex; flex-direction:column; gap:24px;">
                    <!-- HERO BANNER -->
                    <div class="admin-welcome-hero fade-in" style="background: linear-gradient(135deg, var(--primary) 0%, #1e40af 100%); color: white; padding: 28px 32px; border-radius: 16px; box-shadow: 0 10px 25px rgba(37,99,235,0.15); display: flex; justify-content: space-between; align-items: center; position: relative; overflow: hidden;">
                        <div style="z-index: 2;">
                            <h2 style="margin: 0 0 8px 0; font-size: 1.6rem; font-weight: 800; font-family: var(--font-heading);">Selamat Datang Kembali, ${App.escapeHtml(user.nama_lengkap)}! 👋</h2>
                            <p style="margin: 0; opacity: 0.85; font-size: 0.95rem;">Kelola administrasi portal sekolah, modul akademik, dan pengawasan aktivitas jurnal guru.</p>
                        </div>
                        <div style="z-index: 2; text-align: right; flex-shrink: 0;">
                            <span style="background: rgba(255,255,255,0.15); padding: 8px 16px; border-radius: 30px; font-size: 0.8rem; font-weight: 700; border: 1px solid rgba(255,255,255,0.2); backdrop-filter: blur(10px);">
                                TA: ${activeYear?.tahun_ajaran ? App.escapeHtml(activeYear.tahun_ajaran) : 'Belum Diatur'} (${activeYear?.semester === '1' ? 'Ganjil' : 'Genap'})
                            </span>
                        </div>
                        <div style="position: absolute; right: -50px; top: -50px; width: 180px; height: 180px; background: rgba(255,255,255,0.08); border-radius: 50%; z-index: 1;"></div>
                        <div style="position: absolute; left: 40%; bottom: -80px; width: 220px; height: 220px; background: rgba(255,255,255,0.05); border-radius: 50%; z-index: 1;"></div>
                    </div>

                    <!-- METRICS GRID -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px;">
                        <!-- Total Siswa -->
                        <div class="stat-card fade-in" style="background: white; padding: 22px 24px; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.02); display: flex; align-items: center; gap: 16px; border: 1px solid #f1f5f9;">
                            <div style="background: rgba(37,99,235,0.1); color: var(--primary); width: 48px; height: 48px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink:0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            </div>
                            <div><h3 style="margin:0 0 2px 0; font-size:1.5rem; font-weight:800; color:#1e293b;">${s.total_students}</h3><p style="margin:0; color:#64748b; font-size:0.8rem; font-weight:700; text-transform:uppercase; letter-spacing:0.5px;">Total Siswa</p></div>
                        </div>
                        <!-- Total Guru -->
                        <div class="stat-card fade-in" style="background: white; padding: 22px 24px; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.02); display: flex; align-items: center; gap: 16px; border: 1px solid #f1f5f9; animation-delay:0.05s">
                            <div style="background: rgba(16,185,129,0.1); color: var(--success); width: 48px; height: 48px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink:0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            </div>
                            <div><h3 style="margin:0 0 2px 0; font-size:1.5rem; font-weight:800; color:#1e293b;">${s.total_teachers}</h3><p style="margin:0; color:#64748b; font-size:0.8rem; font-weight:700; text-transform:uppercase; letter-spacing:0.5px;">Total Guru</p></div>
                        </div>
                        <!-- Total Kelas -->
                        <div class="stat-card fade-in" style="background: white; padding: 22px 24px; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.02); display: flex; align-items: center; gap: 16px; border: 1px solid #f1f5f9; animation-delay:0.1s">
                            <div style="background: rgba(245,158,11,0.1); color: #d97706; width: 48px; height: 48px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink:0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                            </div>
                            <div><h3 style="margin:0 0 2px 0; font-size:1.5rem; font-weight:800; color:#1e293b;">${s.total_classes}</h3><p style="margin:0; color:#64748b; font-size:0.8rem; font-weight:700; text-transform:uppercase; letter-spacing:0.5px;">Total Kelas</p></div>
                        </div>
                        <!-- Jurnal Hari Ini -->
                        <div class="stat-card fade-in" style="background: white; padding: 22px 24px; border-radius: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.02); display: flex; align-items: center; gap: 16px; border: 1px solid #f1f5f9; animation-delay:0.15s">
                            <div style="background: rgba(239,68,68,0.1); color: #dc2626; width: 48px; height: 48px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink:0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            </div>
                            <div><h3 style="margin:0 0 2px 0; font-size:1.5rem; font-weight:800; color:#1e293b;">${s.total_journals_today}</h3><p style="margin:0; color:#64748b; font-size:0.8rem; font-weight:700; text-transform:uppercase; letter-spacing:0.5px;">Jurnal Hari Ini</p></div>
                        </div>
                    </div>

                    <!-- JUMLAH ROMBEL PER TINGKAT -->
                    <div class="admin-card fade-in" style="background: white; padding: 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: 0 4px 10px rgba(0,0,0,0.01); display:flex; flex-direction:column; gap:16px; animation-delay:0.18s">
                        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                            <h3 style="margin:0; font-size:1.05rem; font-family:var(--font-heading); color:#0f172a; display:flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>
                                Jumlah Rombel &amp; Siswa per Tingkat
                            </h3>
                            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; font-size:0.8rem; font-weight:700;">
                                <span style="background:#f1f5f9; color:#334155; padding:5px 12px; border-radius:999px;">${rombelSummary.total_rombel} Rombel</span>
                                <span style="background:#eff6ff; color:#1d4ed8; padding:5px 12px; border-radius:999px;">L: ${rombelSummary.laki_laki}</span>
                                <span style="background:#fdf2f8; color:#be185d; padding:5px 12px; border-radius:999px;">P: ${rombelSummary.perempuan}</span>
                                <span style="background:#ecfdf5; color:#047857; padding:5px 12px; border-radius:999px;">Total: ${rombelSummary.total}</span>
                            </div>
                        </div>
                        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:16px;">
                            ${rombelCardsHtml}
                        </div>
                    </div>

                    <!-- DETAILS SPLIT SECTION -->
                    <div class="admin-details-grid">
                        <!-- LEFT: PORTAL SYSTEM & MODULES INFO -->
                        <div class="admin-card fade-in" style="background: white; padding: 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: 0 4px 10px rgba(0,0,0,0.01); display:flex; flex-direction:column; gap:16px; animation-delay:0.2s">
                            <h3 style="margin:0; font-size:1.05rem; font-family:var(--font-heading); color:#0f172a; display:flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                                Sistem Portal & Modul
                            </h3>
                            <div style="display:flex; flex-direction:column; gap:12px;">
                                <div style="padding:14px; background:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                                    <span style="color:#64748b; font-size:0.875rem;">Status Kepegawaian</span>
                                    <strong style="color:#1e293b;">${s.total_teachers} Guru Terdaftar</strong>
                                </div>
                                <div style="padding:14px; background:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                                    <span style="color:#64748b; font-size:0.875rem;">Total User Sistem</span>
                                    <strong style="color:#1e293b;">${s.total_users} Akun (${s.active_users} Aktif)</strong>
                                </div>
                                <div style="padding:14px; background:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                                    <span style="color:#64748b; font-size:0.875rem;">Modul Portal</span>
                                    <strong style="color:#1e293b;">${s.total_modules} Modul Aktif</strong>
                                </div>
                                <div style="padding:14px; background:#f8fafc; border-radius:8px; border:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                                    <span style="color:#64748b; font-size:0.875rem;">Skema Migrasi DB</span>
                                    <strong style="color:#1e293b;">Versi 3.0.0</strong>
                                </div>
                            </div>
                        </div>

                        <!-- RIGHT: LIVE ACTIVITY JOURNAL FEED -->
                        <div class="admin-card fade-in" style="background: white; padding: 24px; border-radius: 12px; border: 1px solid #e2e8f0; box-shadow: 0 4px 10px rgba(0,0,0,0.01); display:flex; flex-direction:column; gap:16px; animation-delay:0.25s">
                            <h3 style="margin:0; font-size:1.05rem; font-family:var(--font-heading); color:#0f172a; display:flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                                Jurnal Mengajar Terbaru (Live Feed)
                            </h3>
                            <div style="display:flex; flex-direction:column; gap:12px;">
                                ${recentJournalsHtml}
                            </div>
                        </div>
                    </div>
                </div>
            `);
        }).fail(xhr => {
            const msg = xhr.responseJSON?.message || 'Tidak dapat terhubung ke server atau sesi telah berakhir.';
            $('#adminContent').html(`
                <div style="background:#fee2e2; border:1px solid #f87171; color:#991b1b; padding:18px 24px; border-radius:12px; margin:20px 0;">
                    <strong>Terjadi Kesalahan:</strong> ${App.escapeHtml(msg)}
                    <div style="margin-top:12px;"><button class="btn btn-sm btn-primary" onclick="Admin.renderAdminDashboard()">Coba Lagi</button></div>
                </div>
            `);
        });
    },


    // ==================== USERS & GURU SECTION ====================
    usersPage: 1,
    usersSearch: '',
    usersType: 'users', // 'users' or 'gurus'
    userTab: 'gurus',
    accountTeacherSearch: '',
    accountStudentSearch: '',
    accountStudentYearId: '',

    renderUserTabs(activeTab = 'gurus') {
        this.userTab = activeTab === 'students' ? 'students' : 'gurus';
        $('#adminContent').html(`
            <div class="user-tabs-shell">
                <div class="admin-card user-tabs-card">
                    <div class="user-tabs-hero">
                        <div class="user-tabs-hero-main">
                            <div class="user-tabs-hero-icon">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            </div>
                            <div>
                                <h3>Kelola User</h3>
                                <p>Kelola akun guru dan data siswa dari satu tempat dengan tab yang terpisah.</p>
                            </div>
                        </div>
                        <div class="admin-tabs user-management-tabs">
                            <button class="admin-tab ${this.userTab === 'gurus' ? 'active' : ''}" onclick="Admin.switchUserTab('gurus')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>
                                Guru
                            </button>
                            <button class="admin-tab ${this.userTab === 'students' ? 'active' : ''}" onclick="Admin.switchUserTab('students')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/></svg>
                                Siswa
                            </button>
                        </div>
                    </div>
                </div>
                <div id="userTabContent"></div>
            </div>
        `);
        this.renderUserTabContent(this.userTab);
    },

    switchUserTab(tab) {
        this.userTab = tab === 'students' ? 'students' : 'gurus';
        $('.user-management-tabs .admin-tab').removeClass('active');
        $(`.user-management-tabs .admin-tab:eq(${this.userTab === 'gurus' ? 0 : 1})`).addClass('active');
        this.renderUserTabContent(this.userTab);
    },

    renderUserTabContent(tab) {
        if (tab === 'students') {
            this.renderStudentAccounts();
            return;
        }
        this.renderTeacherAccounts();
    },

    renderTeacherAccounts() {
        $('#userTabContent').html(`
            <div class="admin-card account-card">
                <div class="admin-card-header">
                    <div>
                        <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg> Akun Guru</h3>
                        <p class="admin-subtitle">Username akun guru otomatis memakai <strong>NIK</strong>. Password default: <strong>1234567</strong>.</p>
                    </div>
                    <div class="admin-toolbar account-toolbar-inline">
                        <div class="search-box">
                            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="text" placeholder="Cari nama, NIK, username, jabatan..." id="accountTeacherSearch" value="${App.escapeHtml(this.accountTeacherSearch)}">
                        </div>
                        <button class="btn btn-primary btn-sm" onclick="Admin.generateTeacherAccounts()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.74-6.26L21 8"/><path d="M16 8h5V3"/></svg>
                            Generate Akun
                        </button>
                    </div>
                </div>
                <div class="account-summary" id="teacherAccountSummary">
                    <span>Memuat akun guru...</span>
                </div>
                <div class="admin-card-body">
                    <div class="data-table-wrapper" id="teacherAccountTable"><div class="skeleton" style="height:300px;border-radius:8px;"></div></div>
                </div>
            </div>
        `);
        $('#accountTeacherSearch').on('input', App.debounce(e => {
            this.accountTeacherSearch = e.target.value;
            this.loadTeacherAccounts();
        }, 300));
        this.loadTeacherAccounts();
    },

    loadTeacherAccounts() {
        const q = encodeURIComponent(this.accountTeacherSearch || '');
        App.api(`api/accounts.php?action=teachers&search=${q}`).done(res => {
            if (!res.success) return;
            const rows = res.data?.data || [];
            const ready = res.data?.ready || 0;
            const total = res.data?.total || 0;
            const missingNik = res.data?.missing_nik || 0;
            $('#teacherAccountSummary').html(`
                <span><strong>${ready}</strong> dari <strong>${total}</strong> akun guru sudah siap.</span>
                <span>Generate hanya memproses guru yang username-nya belum sama dengan NIK${missingNik ? ` - ${missingNik} guru belum punya NIK` : ''}.</span>
            `);
            if (!rows.length) {
                $('#teacherAccountTable').html('<div class="empty-state"><h3>Data Guru Tidak Ditemukan</h3><p>Coba kata kunci lain atau tambahkan Data Guru terlebih dahulu.</p></div>');
                return;
            }
            const html = rows.map(g => `
                <tr>
                    <td><div class="d-flex gap-sm" style="align-items:center">
                        <div class="user-avatar" style="width:32px;height:32px;font-size:11px;border:none;cursor:default;">${App.getInitials(g.nama_lengkap)}</div>
                        <div><strong style="font-size:13px">${App.escapeHtml(g.nama_lengkap)}</strong><br><span class="text-muted" style="font-size:11px">NIK: ${App.escapeHtml(g.nik || '-')} - ${App.escapeHtml(g.jabatan || '-')}</span></div>
                    </div></td>
                    <td>
                        <div class="account-credential"><code>${App.escapeHtml(g.username || '-')}</code></div>
                        ${g.has_generated_account ? '' : `<div class="account-muted">Saran: ${App.escapeHtml(g.suggested_username || 'Isi NIK dulu')}</div>`}
                    </td>
                    <td><code class="account-password">${App.escapeHtml(g.default_password || '1234567')}</code></td>
                    <td><span class="badge ${g.has_generated_account ? 'badge-success' : 'badge-warning'}">${App.escapeHtml(g.account_status || '-')}</span></td>
                    <td style="font-size:12px;color:var(--text-muted)">${g.last_login ? App.formatDate(g.last_login) : '-'}</td>
                    <td><div class="actions">
                        <button class="btn-icon" title="Ubah Username" onclick='Admin.editTeacherUsername(${JSON.stringify(g).replace(/'/g,"&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></button>
                        <button class="btn-icon" title="Reset Password" onclick="Admin.showResetPasswordModal(${g.id}, '${App.escapeHtml(g.nama_lengkap)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg></button>
                        <button class="btn-icon" title="Reset Akun ke Default" onclick="Admin.resetTeacherAccount(${g.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg></button>
                    </div></td>
                </tr>
            `).join('');
            $('#teacherAccountTable').html(`<table class="data-table account-table"><thead><tr><th>Guru</th><th>Username (NIK)</th><th>Password Default</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr></thead><tbody>${html}</tbody></table>`);
        }).fail(xhr => {
            $('#teacherAccountTable').html(`<div class="empty-state"><h3>Gagal Memuat</h3><p>${xhr.responseJSON?.message || 'Terjadi kesalahan.'}</p></div>`);
        });
    },

    editTeacherUsername(guru) {
        const current = guru.username || guru.suggested_username || '';
        EModal.form({
            title: 'Ubah Username Guru',
            size: 'md',
            form: `
                <div class="form-group">
                    <label class="form-label">Nama Guru</label>
                    <input class="form-input" value="${App.escapeHtml(guru.nama_lengkap || '-')}" readonly style="opacity:0.75">
                </div>
                <div class="form-group">
                    <label class="form-label">NIK</label>
                    <input class="form-input" value="${App.escapeHtml(guru.nik || '-')}" readonly style="opacity:0.75">
                </div>
                <div class="form-group">
                    <label class="form-label">Username</label>
                    <input class="form-input" id="teacherUsernameInput" value="${App.escapeHtml(current)}" placeholder="contoh: 7201010203040001">
                    <p class="account-help">Disarankan sama dengan NIK agar konsisten dengan proses generate akun.</p>
                </div>
            `,
            confirmText: 'Simpan Username',
            onOpen: () => {
                setTimeout(() => $('#teacherUsernameInput').trigger('focus').select(), 50);
            },
            onConfirm: () => {
                const value = ($('#teacherUsernameInput').val() || '').trim();
                if (!value) {
                    EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Username wajib diisi.' });
                    return false;
                }
                App.api('api/accounts.php?action=update-teacher-username', {
                    method: 'POST',
                    data: { id: guru.id, username: value }
                }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Berhasil', message: `Username diubah menjadi ${res.data?.username || value}` });
                    this.loadTeacherAccounts();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Username gagal disimpan.' });
                });
                return false;
            }
        });
    },

    generateTeacherAccounts() {
        EModal.confirm({
            title: 'Generate Akun Guru',
            message: 'Generate akan menyamakan username guru menjadi NIK dan password default <strong>1234567</strong>. Guru tanpa NIK akan dilewati.',
            type: 'info',
            confirmText: 'Generate',
            onConfirm: () => {
                const loader = EModal.loading('Generate akun guru...');
                App.api('api/accounts.php?action=generate-teachers', { method: 'POST', data: {} }).done(res => {
                    EModal.close(loader);
                    EModal.info({ type: 'success', title: 'Selesai', message: `${res.data?.generated || 0} akun dibuat, ${res.data?.skipped || 0} dilewati${res.data?.failed ? `, ${res.data.failed} gagal` : ''}. Password default: ${res.data?.default_password || '1234567'}` });
                    this.loadTeacherAccounts();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Generate gagal.' });
                });
            }
        });
    },

    resetTeacherAccount(id) {
        EModal.confirm({
            title: 'Reset Akun Guru',
            message: 'Username akan diset ke NIK guru, dan password direset ke <strong>1234567</strong>.',
            type: 'warning',
            confirmText: 'Reset Akun',
            onConfirm: () => {
                const loader = EModal.loading('Reset akun guru...');
                App.api('api/accounts.php?action=reset-teacher', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.info({ type: 'success', title: 'Akun Direset', message: `Username: <strong>${App.escapeHtml(res.data?.username || '-')}</strong><br>Password: <strong>${App.escapeHtml(res.data?.password || '1234567')}</strong>` });
                    this.loadTeacherAccounts();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Reset gagal.' });
                });
            }
        });
    },

    renderStudentAccounts() {
        const active = App.state.academicYear;
        $('#userTabContent').html(`
            <div class="admin-card account-card">
                <div class="admin-card-header">
                    <div>
                        <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/></svg> Akun Siswa</h3>
                        <p class="admin-subtitle">Username siswa memakai <strong>NIS</strong>, password memakai tanggal lahir format <strong>DDMMYYYY</strong>. Tahun aktif: <strong>${active?.tahun_ajaran ? App.escapeHtml(active.tahun_ajaran) + ' Semester ' + App.escapeHtml(active.semester || '-') : 'Belum diatur'}</strong></p>
                    </div>
                    <div class="admin-toolbar account-toolbar-inline">
                        <select class="form-select student-year-select" id="accountStudentYear"><option value="">Tahun aktif</option></select>
                        <div class="search-box">
                            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="text" placeholder="Cari NIS, nama, kelas..." id="accountStudentSearch" value="${App.escapeHtml(this.accountStudentSearch)}">
                        </div>
                        <button class="btn btn-primary btn-sm" onclick="Admin.generateStudentAccounts()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.74-6.26L21 8"/><path d="M16 8h5V3"/></svg>
                            Generate Akun
                        </button>
                    </div>
                </div>
                <div class="account-summary" id="studentAccountSummary">
                    <span>Memuat akun siswa...</span>
                </div>
                <div class="admin-card-body">
                    <div class="data-table-wrapper" id="studentAccountTable"><div class="skeleton" style="height:300px;border-radius:8px;"></div></div>
                </div>
            </div>
        `);
        this.loadAcademicYearOptions('#accountStudentYear', this.accountStudentYearId);
        $('#accountStudentYear').on('change', e => {
            this.accountStudentYearId = e.target.value;
            this.loadStudentAccounts();
        });
        $('#accountStudentSearch').on('input', App.debounce(e => {
            this.accountStudentSearch = e.target.value;
            this.loadStudentAccounts();
        }, 300));
        this.loadStudentAccounts();
    },

    loadStudentAccounts() {
        const q = encodeURIComponent(this.accountStudentSearch || '');
        const year = this.accountStudentYearId ? `&academic_year_id=${this.accountStudentYearId}` : '';
        App.api(`api/accounts.php?action=students&search=${q}${year}`).done(res => {
            if (!res.success) return;
            const rows = res.data?.data || [];
            const ready = res.data?.ready || 0;
            const total = res.data?.total || 0;
            $('#studentAccountSummary').html(`
                <span><strong>${ready}</strong> dari <strong>${total}</strong> akun siswa sudah siap.</span>
                <span>Generate hanya membuat akun siswa yang belum punya akun.</span>
            `);
            if (!rows.length) {
                $('#studentAccountTable').html('<div class="empty-state"><h3>Data Siswa Tidak Ditemukan</h3><p>Coba kata kunci lain atau tambahkan Data Siswa terlebih dahulu.</p></div>');
                return;
            }
            const html = rows.map(s => `
                <tr>
                    <td><div class="d-flex gap-sm" style="align-items:center">
                        <div class="user-avatar" style="width:32px;height:32px;font-size:11px;border:none;cursor:default;">${App.getInitials(s.nama)}</div>
                        <div><strong style="font-size:13px">${App.escapeHtml(s.nama)}</strong><br><span class="text-muted" style="font-size:11px">${App.escapeHtml(s.kelas || '-')}</span></div>
                    </div></td>
                    <td>
                        <code>${App.escapeHtml(s.username || s.suggested_username || s.nis || '-')}</code>
                        ${s.username && s.username !== s.suggested_username ? `<div class="account-muted">Saran: ${App.escapeHtml(s.suggested_username || '-')}</div>` : ''}
                    </td>
                    <td><code class="account-password">${App.escapeHtml(s.default_password || '-')}</code></td>
                    <td><span class="badge ${s.has_generated_account ? 'badge-success' : 'badge-warning'}">${App.escapeHtml(s.account_label || '-')}</span></td>
                    <td style="font-size:12px;color:var(--text-muted)">${s.last_login ? App.formatDate(s.last_login) : '-'}</td>
                    <td><div class="actions">
                        <button class="btn-icon" title="Reset Akun" onclick="Admin.resetStudentAccount(${s.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/><path d="M12 7v5l3 2"/></svg></button>
                    </div></td>
                </tr>
            `).join('');
            $('#studentAccountTable').html(`<table class="data-table account-table"><thead><tr><th>Siswa</th><th>Username / NIS</th><th>Password Default</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr></thead><tbody>${html}</tbody></table>`);
        }).fail(xhr => {
            $('#studentAccountTable').html(`<div class="empty-state"><h3>Gagal Memuat</h3><p>${xhr.responseJSON?.message || 'Terjadi kesalahan.'}</p></div>`);
        });
    },

    generateStudentAccounts() {
        EModal.confirm({
            title: 'Generate Akun Siswa',
            message: 'Generate akan membuat akun dari Data Siswa yang belum punya akun. Akun yang sudah ada tidak akan dibuat ulang.',
            type: 'info',
            confirmText: 'Generate',
            onConfirm: () => {
                const loader = EModal.loading('Generate akun siswa...');
                App.api('api/accounts.php?action=generate-students', { method: 'POST', data: { academic_year_id: this.accountStudentYearId } }).done(res => {
                    EModal.close(loader);
                    EModal.info({ type: 'success', title: 'Selesai', message: `${res.data?.generated || 0} akun dibuat, ${res.data?.skipped || 0} dilewati${res.data?.failed ? `, ${res.data.failed} gagal karena data belum lengkap` : ''}.` });
                    this.loadStudentAccounts();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Generate gagal.' });
                });
            }
        });
    },

    resetStudentAccount(studentId) {
        EModal.confirm({
            title: 'Reset Akun Siswa',
            message: 'Username akan diset ke NIS dan password direset ke tanggal lahir format <strong>DDMMYYYY</strong>.',
            type: 'warning',
            confirmText: 'Reset Akun',
            onConfirm: () => {
                const loader = EModal.loading('Reset akun siswa...');
                App.api('api/accounts.php?action=reset-student', { method: 'POST', data: { student_id: studentId } }).done(res => {
                    EModal.close(loader);
                    EModal.info({ type: 'success', title: 'Akun Direset', message: `Username: <strong>${App.escapeHtml(res.data?.username || '-')}</strong><br>Password: <strong>${App.escapeHtml(res.data?.password || '-')}</strong>` });
                    this.loadStudentAccounts();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Reset gagal.' });
                });
            }
        });
    },

    renderUsers(type = "users", embedded = false) {
        this.usersType = type;
        if (type === 'gurus' && !this.ptkKategoriFilter) this.ptkKategoriFilter = 'all';
        const icon = type === 'gurus' 
            ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>' 
            : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>';

        const ptkTabs = type === 'gurus' ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;padding:0 20px 14px;border-bottom:1px solid var(--border-color,#e2e8f0);" id="ptkCategoryTabs">
                <button type="button" class="btn btn-sm ${this.ptkKategoriFilter==='all'?'btn-primary':'btn-ghost'}" data-ptk-kat="all" onclick="Admin.setPtkKategoriFilter('all')">Semua PTK</button>
                <button type="button" class="btn btn-sm ${this.ptkKategoriFilter==='Pendidik'?'btn-primary':'btn-ghost'}" data-ptk-kat="Pendidik" onclick="Admin.setPtkKategoriFilter('Pendidik')">Guru</button>
                <button type="button" class="btn btn-sm ${this.ptkKategoriFilter==='Tenaga Kependidikan'?'btn-primary':'btn-ghost'}" data-ptk-kat="Tenaga Kependidikan" onclick="Admin.setPtkKategoriFilter('Tenaga Kependidikan')">Tenaga Kependidikan</button>
                <button type="button" class="btn btn-sm ${this.ptkKategoriFilter==='Pembina Ekstrakurikuler'?'btn-primary':'btn-ghost'}" data-ptk-kat="Pembina Ekstrakurikuler" onclick="Admin.setPtkKategoriFilter('Pembina Ekstrakurikuler')">Pembina Ekstrakurikuler</button>
            </div>` : '';
        
        const target = embedded ? '#userTabContent' : '#adminContent';
        $(target).html(`
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3>${icon} ${type === 'gurus' ? 'Data PTK' : 'Kelola User'}</h3>
                    <div class="admin-toolbar">
                        <div class="search-box">
                            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="text" placeholder="Cari nama, NIK, atau username..." id="userSearch" value="${this.usersSearch}">
                        </div>
                        <button class="btn btn-danger btn-sm" id="bulkDeleteUsersBtn" style="display:none;" onclick="Admin.bulkDeleteUsers('${type}')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            Hapus Terpilih
                        </button>
                        <button class="btn btn-accent btn-sm" onclick="Admin.showImportModal()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Import Excel
                        </button>
                        <button class="btn btn-ghost btn-sm" onclick="Admin.exportUsersToExcel()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Ekspor Excel
                        </button>
                        <button class="btn btn-primary btn-sm" onclick="Admin.showUserForm(null, '${type}')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah ${type === 'gurus' ? 'PTK' : 'User'}
                        </button>
                    </div>
                </div>
                ${ptkTabs}
                <div class="admin-card-body">
                    <div class="data-table-wrapper" id="usersTableWrapper">
                        <div class="skeleton" style="height:300px;border-radius:8px;"></div>
                    </div>
                </div>
            </div>
        `);

        $('#userSearch').on('input', App.debounce((e) => {
            this.usersSearch = e.target.value;
            this.usersPage = 1;
            this.loadUsersTable();
        }, 400));

        this.loadUsersTable();
    },

    setPtkKategoriFilter(kat) {
        this.ptkKategoriFilter = kat || 'all';
        this.usersPage = 1;
        $('#ptkCategoryTabs [data-ptk-kat]').each((_, el) => {
            const $el = $(el);
            const active = $el.attr('data-ptk-kat') === this.ptkKategoriFilter;
            $el.toggleClass('btn-primary', active).toggleClass('btn-ghost', !active);
        });
        this.loadUsersTable();
    },

    updateKodeGuru(id, kode) {
        if (!kode.trim()) {
            EModal.toast({type: 'error', title: 'Gagal', message: 'Kode Guru tidak boleh kosong'});
            return;
        }
        App.api('api/users.php?action=update_kode_guru', {
            method: 'POST',
            data: { id: id, kode_guru: kode.trim().toUpperCase() }
        }).done(res => {
            if (res.success) {
                EModal.toast({type: 'success', title: 'Tersimpan', message: res.message});
            } else {
                EModal.toast({type: 'error', title: 'Gagal', message: res.message});
            }
        }).fail(xhr => {
            EModal.toast({type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan kode'});
        });
    },

    loadUsersTable() {
        const extraRole = this.usersType === 'gurus' ? '&role=guru' : '&exclude_guru=1';
        const katFilter = (this.usersType === 'gurus' && this.ptkKategoriFilter && this.ptkKategoriFilter !== 'all')
            ? `&kategori_ptk=${encodeURIComponent(this.ptkKategoriFilter)}`
            : '';
        const params = `action=list&page=${this.usersPage}&per_page=50&search=${encodeURIComponent(this.usersSearch)}${extraRole}${katFilter}`;
        App.api(`api/users.php?${params}`).done(res => {
            if (!res.success) return;
            const d = res.data;
            if (!d.data.length) {
                $('#usersTableWrapper').html(`<div class="empty-state"><h3>Belum Ada ${this.usersType === 'gurus' ? 'Data PTK' : 'User'}</h3><p>Tambahkan ${this.usersType === 'gurus' ? 'PTK' : 'user'} baru atau import dari Excel.</p></div>`);
                return;
            }
            let rows = d.data.map(u => {
                const safeName = App.escapeHtml(u.nama_lengkap);
                const photo = u.avatar ? `<img src="${App.baseUrl}${u.avatar}" class="user-avatar" style="width:32px;height:32px;border-radius:50%;object-fit:cover;">` : `<div class="user-avatar" style="width:32px;height:32px;font-size:11px;border:none;cursor:default;">${App.getInitials(u.nama_lengkap)}</div>`;
                if (this.usersType === 'gurus') {
                    const ptkKat = u.kategori_ptk_resolved || u.kategori_ptk || 'Belum Dipetakan';
                    const ptkShort = ptkKat === 'Pendidik'
                        ? '<span class="badge badge-primary" title="Pendidik / Guru">Guru</span>'
                        : (ptkKat === 'Tenaga Kependidikan'
                            ? '<span class="badge badge-warning" title="Tenaga Kependidikan">Tendik</span>'
                            : (ptkKat === 'Pembina Ekstrakurikuler'
                                ? '<span class="badge badge-info" title="Pembina Ekstrakurikuler">Pembina Ekskur</span>'
                                : '<span class="badge badge-danger" style="opacity:.8">Belum Dipetakan</span>'));
                    const jkBadge = u.jenis_kelamin === 'L' ? '<span class="badge badge-primary">L</span>' : (u.jenis_kelamin === 'P' ? '<span class="badge badge-warning">P</span>' : '<span class="text-muted">-</span>');
                    return `
                    <tr>
                        <td style="text-align: center;"><input type="checkbox" class="user-checkbox" value="${u.id}" onchange="Admin.checkUserSelection()"></td>
                        <td><div class="d-flex gap-sm" style="align-items:center">
                            ${photo}
                            <div><strong style="font-size:13px">${safeName}</strong><br><span class="text-muted" style="font-size:11px">Username: ${App.escapeHtml(u.username || '-')}</span></div>
                        </div></td>
                        <td style="text-align:center;">${jkBadge}</td>
                        <td>
                            <input type="text" value="${App.escapeHtml(u.kode_guru || '')}" class="form-input" style="width: 70px; text-transform: uppercase; padding: 4px; height: 30px; font-weight: bold; font-size: 12px; text-align: center;" 
                                oninput="clearTimeout(this.timer); this.timer = setTimeout(() => Admin.updateKodeGuru(${u.id}, this.value), 600);" 
                                onkeydown="if(event.key === 'Enter') { clearTimeout(this.timer); Admin.updateKodeGuru(${u.id}, this.value); this.blur(); }"
                                title="Ketik untuk otomatis menyimpan">
                        </td>
                        <td><strong>${App.escapeHtml(u.nik || '-')}</strong><br><span class="text-muted" style="font-size:11px">${App.escapeHtml(u.email || '-')}</span>${u.email_belajar ? `<br><span style="font-size:11px;color:#1d4ed8;">Belajar.id: ${App.escapeHtml(u.email_belajar)}</span>` : ''}</td>
                        <td style="font-size:12px">${App.escapeHtml(u.tempat_lahir || '-')}<br><span class="text-muted">${u.tgl_lahir ? App.formatDate(u.tgl_lahir) : '-'}</span></td>
                        <td>${ptkShort}<div style="font-size:11.5px;margin-top:3px;">${App.escapeHtml(u.tupoksi || '-')}</div></td>
                        <td>${App.escapeHtml(u.jabatan || '-')}<div class="text-muted" style="font-size:11px;">Pendidikan: ${App.escapeHtml(u.ijazah_terakhir || '-')}</div></td>
                        <td><span class="badge badge-info">${App.escapeHtml(u.status_guru || '-')}</span></td>
                        <td style="font-size:12px"><span class="badge ${u.tpg === 'Ya' ? 'badge-success' : 'badge-warning'}">Sertifikasi: ${App.escapeHtml(u.tpg || 'Tidak')}</span><br><span class="text-muted">TMT ${u.tmt ? App.formatDate(u.tmt) : '-'}</span></td>
                        <td><span class="badge ${u.status==1?'badge-success':'badge-danger'}">${u.status==1?'Aktif':'Nonaktif'}</span></td>
                        <td><div class="actions">
                            <button class="btn-icon" title="Reset Password" onclick="Admin.showResetPasswordModal(${u.id}, '${safeName}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg></button>
                            <button class="btn-icon" title="Edit" onclick="Admin.showUserForm(${u.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="btn-icon danger" title="Hapus" onclick="Admin.deleteUser(${u.id},'${safeName}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div></td>
                    </tr>`;
                }
                return `
                <tr>
                    <td style="text-align: center;"><input type="checkbox" class="user-checkbox" value="${u.id}" onchange="Admin.checkUserSelection()"></td>
                    <td><div class="d-flex gap-sm" style="align-items:center">
                        ${u.avatar ? `<img src="${App.baseUrl}${u.avatar}" class="user-avatar" style="width:32px;height:32px;border-radius:50%;object-fit:cover;">` : `<div class="user-avatar" style="width:32px;height:32px;font-size:11px;border:none;cursor:default;">${App.getInitials(u.nama_lengkap)}</div>`}
                        <div><strong style="font-size:13px">${safeName}</strong><br><span class="text-muted" style="font-size:11px">${u.jabatan ? App.escapeHtml(u.jabatan) : ''} @${App.escapeHtml(u.username)}</span></div>
                    </div></td>
                    <td><span class="badge ${u.role==='superadmin'?'badge-primary':'badge-warning'}">${u.role}</span></td>
                    <td><span class="badge ${u.status==1?'badge-success':'badge-danger'}">${u.status==1?'Aktif':'Nonaktif'}</span></td>
                    <td style="font-size:12px;color:var(--text-muted)">${u.last_login ? App.formatDate(u.last_login) : '-'}</td>
                    <td><div class="actions">
                        <button class="btn-icon" title="Reset Password" onclick="Admin.showResetPasswordModal(${u.id}, '${safeName}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg></button>
                        <button class="btn-icon" title="Edit" onclick="Admin.showUserForm(${u.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        <button class="btn-icon danger" title="Hapus" onclick="Admin.deleteUser(${u.id},'${safeName}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                    </div></td>
                </tr>`;
            }).join('');

            let pagination = '';
            if (d.total_pages > 1) {
                pagination = '<div class="pagination">';
                const current = d.page;
                const total = d.total_pages;

                // Tombol Previous
                pagination += `<button class="page-btn" ${current === 1 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : `onclick="Admin.usersPage=${current - 1};Admin.loadUsersTable()"`} title="Sebelumnya"><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><polyline points="15 18 9 12 15 6"></polyline></svg></button>`;

                let startPage = Math.max(1, current - 1);
                let endPage = Math.min(total, current + 1);

                if (current === 1) {
                    endPage = Math.min(total, 3);
                } else if (current === total) {
                    startPage = Math.max(1, total - 2);
                }

                for (let i = startPage; i <= endPage; i++) {
                    pagination += `<button class="page-btn ${i === current ? 'active' : ''}" onclick="Admin.usersPage=${i};Admin.loadUsersTable()">${i}</button>`;
                }

                // Tombol Next
                pagination += `<button class="page-btn" ${current === total ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : `onclick="Admin.usersPage=${current + 1};Admin.loadUsersTable()"`} title="Selanjutnya"><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><polyline points="9 18 15 12 9 6"></polyline></svg></button>`;

                pagination += '</div>';
            }

            const headers = this.usersType === 'gurus'
                ? '<tr><th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllUsers" onclick="Admin.toggleSelectAllUsers(this)"></th><th>Nama</th><th>JK</th><th>Kode</th><th>NIK / Email</th><th>TTL</th><th>PTK / Tupoksi</th><th>Jabatan / Pendidikan</th><th>Kepegawaian</th><th>Sertifikasi / TMT</th><th>Status Akun</th><th>Aksi</th></tr>'
                : '<tr><th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllUsers" onclick="Admin.toggleSelectAllUsers(this)"></th><th>User</th><th>Role</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th></tr>';
            $('#usersTableWrapper').html(`
                <table class="data-table"><thead>${headers}</thead><tbody>${rows}</tbody></table>
                ${pagination}
            `);
        });
    },

    showResetPasswordModal(id, name) {
        const html = `
            <div class="form-group" style="text-align: left;">
                <label class="form-label" style="font-size: 1.1rem; margin-bottom: 15px;">Reset Password <strong>${App.escapeHtml(name)}</strong></label>
                <div style="margin-bottom: 15px; display: flex; gap: 15px;">
                    <label style="display:flex; align-items:center; cursor:pointer;"><input type="radio" name="reset_type" value="generate" checked onchange="$('#customPassWrap').hide()" style="margin-right: 8px;"> Generate Otomatis</label>
                    <label style="display:flex; align-items:center; cursor:pointer;"><input type="radio" name="reset_type" value="manual" onchange="$('#customPassWrap').show(); $('#resetCustomPass').focus();" style="margin-right: 8px;"> Buat Sendiri</label>
                </div>
                <div class="form-group" id="customPassWrap" style="display:none;">
                    <input type="text" id="resetCustomPass" class="form-input" placeholder="Ketik password baru...">
                    <small style="color: #666; display: block; margin-top: 5px;">Minimal 5 karakter</small>
                </div>
            </div>
        `;
        EModal.form({
            title: 'Reset Password',
            form: html,
            size: 'md',
            confirmText: 'Proses Reset',
            onConfirm: () => {
                const type = $('input[name="reset_type"]:checked').val();
                let customPass = $('#resetCustomPass').val();
                
                if (type === 'manual') {
                    if (!customPass) {
                        EModal.toast({type: 'warning', message: 'Password tidak boleh kosong'});
                        return false;
                    }
                    if (customPass.length < 5) {
                        EModal.toast({type: 'warning', message: 'Password minimal 5 karakter'});
                        return false;
                    }
                } else {
                    // Generate random 8 chars password
                    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
                    customPass = Array.from({length: 8}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
                }

                const loader = EModal.loading('Meriset password...');
                App.api('api/users.php?action=reset-password', {
                    method: 'POST',
                    data: { id: id, password: customPass }
                }).done(res => {
                    EModal.closeAll();
                    if (res.success) {
                        const resultHtml = `
                            <div style="text-align: center; margin-bottom: 15px;">
                                <p style="margin-bottom: 15px; color: #555;">Password baru untuk <strong>${App.escapeHtml(name)}</strong> berhasil diatur:</p>
                                <div style="display:flex; align-items:center; justify-content:center; gap:10px;">
                                    <input type="text" id="copyNewPass" value="${customPass}" readonly style="font-size: 1.2rem; padding: 10px 15px; background: #f3f4f6; border: 1px solid #ddd; border-radius: 8px; color: #111; text-align: center; width: 160px; font-family: monospace;">
                                    <button class="btn btn-primary" onclick="
                                        const input = document.getElementById('copyNewPass');
                                        input.select();
                                        document.execCommand('copy');
                                        EModal.toast({type:'success', message:'Password disalin ke clipboard!'});
                                    ">Salin</button>
                                </div>
                            </div>
                        `;
                        EModal.info({type: 'success', title: 'Berhasil', message: resultHtml, buttonText: 'Tutup'});
                    } else {
                        EModal.toast({type: 'error', message: res.message || 'Gagal reset password'});
                    }
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({type: 'error', message: xhr.responseJSON?.message || 'Gagal reset password'});
                });
                return false;
            }
        });
    },

    showUserForm(id = null, type = 'users') {
        const isEdit = id !== null;
        let title = isEdit ? 'Edit User' : 'Tambah User Baru';
        if (type === 'gurus' || this.usersType === 'gurus') title = isEdit ? 'Edit Data PTK' : 'Tambah Data PTK';

        const modal = `
        <div class="admin-form-modal show" id="userFormModal" onclick="if(event.target===this)Admin.closeFormModal('userFormModal')">
            <div class="admin-form-panel" style="animation:scaleIn 0.3s cubic-bezier(0.34,1.56,0.64,1)">
                <div class="panel-header"><h3>${title}</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('userFormModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <input type="hidden" id="userId" value="${id||''}">
                    <div class="form-group"><label class="form-label">${this.usersType === 'gurus' ? 'Username (kosongkan = NIK)' : 'Username'}</label><input class="form-input" id="userUsername" placeholder="${this.usersType === 'gurus' ? 'Otomatis dari NIK' : 'Username'}" ${isEdit?'readonly style="opacity:0.6"':''}></div>
                    ${this.usersType !== 'gurus' ? `<div class="form-group"><label class="form-label">Password ${isEdit?'(kosongkan jika tidak diubah)':''}</label><input class="form-input" id="userPassword" type="password" placeholder="Password"></div>` : `<input type="hidden" id="userPassword" value="">`}
                    <div class="form-group"><label class="form-label">${this.usersType === 'gurus' ? 'Nama' : 'Nama Lengkap'}</label><input class="form-input" id="userNama" placeholder="${this.usersType === 'gurus' ? 'Nama Guru' : 'Nama Lengkap'}"></div>
                    ${this.usersType === 'gurus' ? `
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Jenis Kelamin (L / P)</label><select class="form-select" id="userJenisKelamin"><option value="">-- Pilih (L / P) --</option><option value="L">L (Laki-laki)</option><option value="P">P (Perempuan)</option></select></div>
                        <div class="form-group"><label class="form-label">NIK</label><input class="form-input" id="userNik" placeholder="NIK guru"></div>
                        <div class="form-group"><label class="form-label">Email</label><input class="form-input" type="email" id="userEmail" placeholder="nama@email.com"></div>
                        <div class="form-group"><label class="form-label">Email Akun Belajar (belajar.id)</label><input class="form-input" type="email" id="userEmailBelajar" placeholder="nama@guru.sma.belajar.id"></div>
                        <div class="form-group"><label class="form-label">No HP</label><input class="form-input" id="userNoHp" placeholder="08123..."></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Tempat Lahir</label><input class="form-input" id="userTempatLahir" placeholder="Tempat lahir"></div>
                        <div class="form-group"><label class="form-label">Tgl Lahir</label><input class="form-input" type="date" id="userTglLahir"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Tupoksi</label><select class="form-select" id="userTupoksi"><option value="">-- Pilih Tupoksi --</option></select></div>
                        <div class="form-group"><label class="form-label">Kategori PTK</label><select class="form-select" id="userKategoriPtk"><option value="">-- Otomatis dari Tupoksi --</option><option value="Pendidik">Guru (Pendidik)</option><option value="Tenaga Kependidikan">Tenaga Kependidikan</option><option value="Pembina Ekstrakurikuler">Pembina Ekstrakurikuler</option></select></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Jabatan</label><select class="form-select" id="userJabatan"><option value="">-- Pilih Jabatan --</option></select></div>
                        <div class="form-group"><label class="form-label">Mata Pelajaran (Opsional)</label><input class="form-input" id="userMapel" placeholder="Contoh: Matematika"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Jenis Kepegawaian</label><select class="form-select" id="userStatusGuru"><option value="">-- Pilih Status --</option></select></div>
                        <div class="form-group"><label class="form-label">Pendidikan Terakhir</label><select class="form-select" id="userIjazah"><option value="">-- Pilih Pendidikan --</option><option value="SMP">SMP</option><option value="SMA">SMA</option><option value="DI">DI</option><option value="DII">DII</option><option value="DIII">DIII</option><option value="DIV">DIV</option><option value="S1">S1</option><option value="S2">S2</option></select></div>
                        <div class="form-group"><label class="form-label">Sertifikasi</label><select class="form-select" id="userTpg"><option value="Tidak">Tidak</option><option value="Ya">Ya</option></select></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">TMT</label><input class="form-input" type="date" id="userTmt"></div>
                        <div class="form-group"><label class="form-label">Foto / Avatar (Opsional)</label><input class="form-input" type="file" id="userAvatar" accept="image/*" style="padding:10px"><div id="userAvatarPreview" class="mt-sm"></div></div>
                    </div>
                    ` : `<input type="hidden" id="userJenisKelamin" value=""><input type="hidden" id="userNik" value=""><input type="hidden" id="userEmail" value=""><input type="hidden" id="userEmailBelajar" value=""><input type="hidden" id="userNoHp" value=""><input type="hidden" id="userTempatLahir" value=""><input type="hidden" id="userTglLahir" value=""><input type="hidden" id="userTupoksi" value=""><input type="hidden" id="userKategoriPtk" value=""><input type="hidden" id="userJabatan" value=""><input type="hidden" id="userMapel" value=""><input type="hidden" id="userStatusGuru" value=""><input type="hidden" id="userIjazah" value=""><input type="hidden" id="userTpg" value="Tidak"><input type="hidden" id="userTmt" value="">`}
                    ${this.usersType === 'gurus' ? `<input type="hidden" id="userRole" value="guru">` : `<div class="form-group"><label class="form-label">Role Akses</label><select class="form-select" id="userRole"><option value="user">User Standar</option><option value="superadmin">Superadmin</option></select></div>`}
                    ${isEdit?`<div class="form-group"><label class="form-label">Status Akun</label><select class="form-select" id="userStatus"><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>`:''}
                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('userFormModal')">Batal</button>
                    <button class="btn btn-primary" id="saveUserBtn" onclick="Admin.saveUser()"><span class="btn-text">Simpan</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);

        if (this.usersType === 'gurus') {
            $('#userTupoksi').on('change', function() {
                const t = ($(this).val() || '').toLowerCase();
                if (!t) return;
                if (/\b(pembina\s+ekstra|pembina\s+ekskur|ekstrakurikuler|ekskur|pelatih)\b/i.test(t) && !t.includes('guru')) {
                    $('#userKategoriPtk').val('Pembina Ekstrakurikuler');
                } else if (/\b(tenaga\s+kependidikan|tata\s+usaha|tu|it[\s\-_]*support|teknisi|pustakawan|perpustakaan|tukan[g]?\s*keb[ou]n|kebun|kebon|satpam|security|keamanan|penjaga|tenaga\s+kebersihan|kebersihan|cleaning|office\s+boy|ob|laboran|bendahara|administrasi|operator|staf|staff|sopir|driver)\b/i.test(t) && !t.includes('guru')) {
                    $('#userKategoriPtk').val('Tenaga Kependidikan');
                } else if (/\b(guru|pendidik|pengajar|wali\s*kelas|kepala\s*sekolah|kepsek|wakil\s*kepala|waka|wakasek|konselor)\b/i.test(t) || t.includes('guru')) {
                    $('#userKategoriPtk').val('Pendidik');
                }
            });
            $.when(
                App.api('api/referensi.php?action=list&kategori=tupoksi'),
                App.api('api/referensi.php?action=list&kategori=jabatan'),
                App.api('api/referensi.php?action=list&kategori=status_guru'),
                App.api('api/referensi.php?action=list&kategori=ijazah')
            ).done((resTupoksi, resJab, resStatus, resIjazah) => {
                this.fillSelectOptions('#userTupoksi', resTupoksi[0]?.data || []);
                this.fillSelectOptions('#userJabatan', resJab[0]?.data || []);
                this.fillSelectOptions('#userStatusGuru', resStatus[0]?.data || []);
                (resIjazah[0]?.data || []).forEach(r => this.setSelectValue('#userIjazah', r.nama));
                if (isEdit) {
                    App.api(`api/users.php?action=get&id=${id}`).done(res => {
                        if (res.success) {
                            const u = res.data;
                            $('#userUsername').val(u.username);
                            $('#userNama').val(u.nama_lengkap);
                            $('#userJenisKelamin').val(u.jenis_kelamin || '');
                            $('#userNik').val(u.nik || '');
                            $('#userEmail').val(u.email || '');
                            $('#userEmailBelajar').val(u.email_belajar || '');
                            $('#userNoHp').val(u.no_hp || '');
                            $('#userTempatLahir').val(u.tempat_lahir || '');
                            $('#userTglLahir').val(u.tgl_lahir || '');
                            this.setSelectValue('#userTupoksi', u.tupoksi || '');
                            $('#userKategoriPtk').val(u.kategori_ptk || '');
                            this.setSelectValue('#userJabatan', u.jabatan || '');
                            $('#userMapel').val(u.mapel || '');
                            this.setSelectValue('#userStatusGuru', u.status_guru || '');
                            const ijLegacyMap = { 'SD/SMP':'SMP', 'SD':'SMP', 'SMA/SMK':'SMA', 'SMK':'SMA', 'D1':'DI', 'D2':'DII', 'D3':'DIII', 'D4':'DIV', 'D4/S1':'S1', 'S1/D4':'S1' };
                            const rawIj = String(u.ijazah_terakhir || '').trim();
                            this.setSelectValue('#userIjazah', ijLegacyMap[rawIj.toUpperCase()] || rawIj);
                            $('#userTpg').val(u.tpg || 'Tidak');
                            $('#userTmt').val(u.tmt || '');
                            $('#userStatus').val(u.status);
                            if (u.avatar) $('#userAvatarPreview').html(`<img src="${App.baseUrl}${u.avatar}" style="width:64px;height:64px;border-radius:8px;object-fit:cover;border:1px solid var(--border-color);" alt="Avatar">`);
                        }
                    });
                }
            });
        } else if (isEdit) {
            App.api(`api/users.php?action=get&id=${id}`).done(res => {
                if (res.success) {
                    const u = res.data;
                    $('#userUsername').val(u.username);
                    $('#userNama').val(u.nama_lengkap);
                    $('#userRole').val(u.role);
                    $('#userStatus').val(u.status);
                }
            });
        }
    },

    fillSelectOptions(selector, rows) {
        rows.forEach(r => $(selector).append($('<option>', { value: r.nama, text: r.nama })));
    },

    setSelectValue(selector, value) {
        const exists = $(selector).find('option').filter(function(){ return $(this).val() === value; }).length > 0;
        if (value && !exists) {
            $(selector).append($('<option>', { value, text: value }));
        }
        $(selector).val(value);
    },

    saveUser() {
        const id = $('#userId').val();
        const btn = document.getElementById('saveUserBtn');
        const data = new FormData();
        data.append('username', $('#userUsername').val().trim());
        data.append('password', $('#userPassword').val());
        data.append('nama_lengkap', $('#userNama').val().trim());
        data.append('jenis_kelamin', $('#userJenisKelamin').val() || '');
        data.append('nik', $('#userNik').val().trim());
        data.append('email', $('#userEmail').val().trim());
        data.append('email_belajar', ($('#userEmailBelajar').val() || '').trim());
        data.append('no_hp', $('#userNoHp').val().trim());
        data.append('tempat_lahir', $('#userTempatLahir').val().trim());
        data.append('tgl_lahir', $('#userTglLahir').val());
        data.append('tupoksi', $('#userTupoksi').val() || '');
        data.append('kategori_ptk', $('#userKategoriPtk').val() || '');
        data.append('jabatan', $('#userJabatan').val() || '');
        data.append('mapel', $('#userMapel').val().trim());
        data.append('status_guru', $('#userStatusGuru').val() || '');
        data.append('ijazah_terakhir', $('#userIjazah').val() || '');
        data.append('tpg', $('#userTpg').val() || 'Tidak');
        data.append('tmt', $('#userTmt').val());
        data.append('role', $('#userRole').val());

        const avatarFile = $('#userAvatar')[0]?.files[0];
        if (avatarFile) data.append('avatar', avatarFile);

        if (id) {
            data.append('id', id);
            data.append('status', $('#userStatus').val());
        }

        const role = data.get('role');
        let username = data.get('username');
        let password = data.get('password');
        let nama_lengkap = data.get('nama_lengkap');
        const nik = data.get('nik');

        if (!id && this.usersType === 'gurus') {
            if (!username && nik) { username = nik; data.set('username', username); }
            if (!password) { password = '1234567'; data.set('password', password); }
        }

        if (!nama_lengkap) { EModal.toast({type:'warning',title:'Perhatian',message:'Nama lengkap harus diisi.'}); return; }
        if (!id && (!username || (this.usersType !== 'gurus' && !password))) { EModal.toast({type:'warning',title:'Perhatian',message: this.usersType === 'gurus' ? 'NIK harus diisi agar username bisa digenerate.' : 'Username dan password harus diisi.'}); return; }

        EModal.btnLoading(btn, true);
        const action = id ? 'update' : 'create';
        
        App.api(`api/users.php?action=${action}`, { 
            method:'POST', 
            data: data,
            processData: false,
            contentType: false
        }).done(res => {
            if (res.success) {
                this.closeFormModal('userFormModal');
                EModal.info({type:'success',title:'Berhasil!',message:res.message});
                this.loadUsersTable();
            }
        }).fail(xhr => {
            EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Terjadi kesalahan.'});
        }).always(() => EModal.btnLoading(btn, false));
    },

    deleteUser(id, name) {
        EModal.confirm({
            title:'Hapus User', message:`Yakin ingin menghapus user <strong>${name}</strong>?`, type:'danger', confirmText:'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus...');
                App.api('api/users.php?action=delete',{method:'POST',data:{id}}).done(res => {
                    EModal.close(loader);
                    if (res.success) { EModal.info({type:'success',title:'Dihapus!',message:res.message}); this.loadUsersTable(); }
                }).fail(xhr => { EModal.close(loader); EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'}); });
            }
        });
    },

    deleteStudent(id, name) {
        EModal.confirm({
            title:'Hapus Siswa', message:`Yakin ingin menghapus siswa <strong>${name}</strong>? Data lain yang terkait siswa ini mungkin akan ikut terhapus.`, type:'danger', confirmText:'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus...');
                App.api('api/students.php?action=delete',{method:'POST',data:{id}}).done(res => {
                    EModal.close(loader);
                    if (res.success) { EModal.info({type:'success',title:'Dihapus!',message:res.message}); this.loadStudentsTable(); }
                }).fail(xhr => { EModal.close(loader); EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'}); });
            }
        });
    },

    toggleSelectAllStudents(el) {
        $('.student-checkbox').prop('checked', el.checked);
        this.checkStudentSelection();
    },

    checkStudentSelection() {
        const checkedCount = $('.student-checkbox:checked').length;
        if (checkedCount > 0) {
            $('#bulkDeleteStudentsBtn').show();
        } else {
            $('#bulkDeleteStudentsBtn').hide();
            $('#selectAllStudents').prop('checked', false);
        }
    },

    bulkDeleteStudents() {
        const ids = $('.student-checkbox:checked').map(function() { return parseInt($(this).val(), 10); }).get().filter(v => v > 0);
        if (ids.length === 0) return;
        this.showStudentDeleteReasonModal(ids, `<strong>${ids.length}</strong> siswa terpilih`);
    },

    showStudentDeleteReasonModal(ids, labelHtml) {
        const reasons = [
            'Mengundurkan diri',
            'Meninggal dunia',
            'Mutasi',
            'Dikeluarkan',
            'Data ganda'
        ];
        const todayIso = new Date().toISOString().slice(0, 10);
        const isBulk = ids.length > 1;
        const modal = `
        <div class="admin-form-modal show" id="studentDeleteReasonModal" onclick="if(event.target===this)Admin.closeFormModal('studentDeleteReasonModal')">
            <div class="admin-form-panel" style="max-width:520px;">
                <div class="panel-header">
                    <h3>🗑️ Hapus Data Murid</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('studentDeleteReasonModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <div style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:12px 14px;border-radius:10px;font-size:13px;line-height:1.45;margin-bottom:16px;">
                        Anda akan menghapus ${labelHtml}. Data murid akan <strong>dicatat di menu Pengunduran Diri</strong> dan <strong>terhapus permanen dari seluruh aplikasi &amp; modul lainnya</strong> (E-Academic, E-Examination, E-Graduation, E-Xam Card, E-Performance, Notifikasi).
                    </div>
                    <div class="form-group">
                        <label class="form-label">Kenapa Murid Dihapus? <span style="color:var(--danger)">*</span></label>
                        <select class="form-select" id="stuDeleteReason">
                            <option value="">-- Pilih Alasan Penghapusan --</option>
                            ${reasons.map(r => `<option value="${App.escapeHtml(r)}">${App.escapeHtml(r)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Tanggal Penghapusan / Keluar</label>
                        <input type="date" class="form-input" id="stuDeleteDate" value="${todayIso}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Keterangan / Catatan Tambahan (Opsional)</label>
                        <textarea class="form-input" id="stuDeleteNote" rows="3" placeholder="Misal: Pindah sekolah ke..., nomor surat, atau catatan lain"></textarea>
                    </div>
                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('studentDeleteReasonModal')">Batal</button>
                    <button class="btn btn-danger" id="confirmDeleteStuReasonBtn" onclick="Admin.confirmStudentDeleteWithReason(${JSON.stringify(ids)}, ${isBulk ? 'true' : 'false'})">
                        <span class="btn-text">Hapus dari Semua Modul</span>
                    </button>
                </div>
            </div>
        </div>`;
        $('#studentDeleteReasonModal').remove();
        $('body').append(modal);
    },

    confirmStudentDeleteWithReason(ids, isBulk) {
        const alasan = $('#stuDeleteReason').val() || '';
        const tanggal_keluar = $('#stuDeleteDate').val() || '';
        const keterangan = ($('#stuDeleteNote').val() || '').trim();
        if (!alasan) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih alasan kenapa murid dihapus terlebih dahulu.' });
            return;
        }
        const btn = document.getElementById('confirmDeleteStuReasonBtn');
        EModal.btnLoading(btn, true);

        const endpoint = isBulk ? 'api/students.php?action=delete-bulk' : 'api/students.php?action=delete';
        const payload = isBulk
            ? { ids, alasan, tanggal_keluar, keterangan }
            : { id: ids[0], alasan, tanggal_keluar, keterangan };

        App.api(endpoint, { method: 'POST', data: payload }).done(res => {
            this.closeFormModal('studentDeleteReasonModal');
            if (res.success) {
                EModal.info({ type: 'success', title: 'Berhasil Dihapus', message: res.message });
                $('#bulkDeleteStudentsBtn').hide();
                this.loadStudentsTable();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus data siswa.' });
        }).always(() => EModal.btnLoading(btn, false));
    },

    toggleSelectAllUsers(el) {
        $('.user-checkbox').prop('checked', el.checked);
        this.checkUserSelection();
    },

    checkUserSelection() {
        const checkedCount = $('.user-checkbox:checked').length;
        if (checkedCount > 0) {
            $('#bulkDeleteUsersBtn').show();
        } else {
            $('#bulkDeleteUsersBtn').hide();
            $('#selectAllUsers').prop('checked', false);
        }
    },

    bulkDeleteUsers(type) {
        const ids = $('.user-checkbox:checked').map(function() { return $(this).val(); }).get();
        if (ids.length === 0) return;
        
        const typeLabel = type === 'gurus' ? 'Guru' : 'User';
        
        EModal.confirm({
            title: `Hapus ${ids.length} ${typeLabel}?`, 
            message: `Yakin ingin menghapus <strong>${ids.length}</strong> data ${typeLabel} yang dipilih? Data tidak bisa dikembalikan.`, 
            type: 'danger', 
            confirmText: 'Ya, Hapus Terpilih',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus data...');
                App.api('api/users.php?action=delete-bulk', {method: 'POST', data: {ids}}).done(res => {
                    EModal.close(loader);
                    if (res.success) { 
                        EModal.info({type: 'success', title: 'Dihapus!', message: res.message}); 
                        $('#bulkDeleteUsersBtn').hide();
                        this.loadUsersTable(); 
                    }
                }).fail(xhr => { 
                    EModal.close(loader); 
                    EModal.toast({type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error'}); 
                });
            }
        });
    },

    showImportModal() {
        const isGuruImport = this.usersType === 'gurus';
        const title = isGuruImport ? 'Import Data Guru dari Excel' : 'Import User dari Excel';
        const formatInfo = isGuruImport
            ? 'Format kolom Excel: <strong>Username (Opsional) | NIK | Email | Nama | Jenis Kelamin (L/P) | Tempat Lahir | Tgl Lahir | Tupoksi | Kategori PTK (Pendidik/Tenaga Kependidikan) | Jabatan | Mata Pelajaran | Jenis Kepegawaian (GTT/GTY/PTT/PTY) | Pendidikan Terakhir (SMP/SMA/DI/DII/DIII/DIV/S1/S2) | Sertifikasi (Ya/Tidak) | TMT | Password</strong>. Jika username kosong akan otomatis memakai NIK. Jika password kosong default <strong>1234567</strong>.'
            : 'Format kolom Excel: <strong>Username | Password | Nama Lengkap | Role</strong>';
        const modal = `
        <div class="admin-form-modal show" id="importModal" onclick="if(event.target===this)Admin.closeFormModal('importModal')">
            <div class="admin-form-panel">
                <div class="panel-header"><h3>${title}</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('importModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">${formatInfo}</p>
                    <button type="button" class="btn btn-ghost btn-sm" style="margin-bottom:12px;" onclick="Admin.downloadUserImportTemplate()">Download Template Excel</button>
                    <div class="drop-zone" id="excelDropZone" onclick="document.getElementById('excelFile').click()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <p>Klik atau drag file Excel di sini</p>
                        <p style="font-size:11px;color:var(--text-muted);margin-top:4px;">.xlsx, .xls</p>
                    </div>
                    <input type="file" id="excelFile" accept=".xlsx,.xls" style="display:none" onchange="Admin.handleExcelFile(this)">
                    <div id="importPreview" class="mt-md"></div>
                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('importModal')">Batal</button>
                    <button class="btn btn-primary hidden" id="doImportBtn" onclick="Admin.doImport()"><span class="btn-text">Import Sekarang</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);

        // Drag and drop
        const dz = document.getElementById('excelDropZone');
        dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
        dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('dragover'); if(e.dataTransfer.files.length) Admin.handleExcelFile({files:e.dataTransfer.files}); });
    },

    importData: [],

    handleExcelFile(input) {
        const file = input.files[0];
        if (!file) return;

        this.loadSheetJS(() => this.parseExcel(file), () => {
            EModal.toast({type:'error',title:'Gagal',message:'Gagal memuat modul Excel. Periksa koneksi internet.'});
        });
    },

    parseExcel(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const wb = XLSX.read(e.target.result, {type:'binary'});
                const ws = wb.Sheets[wb.SheetNames[0]];
                let data = [];
                if (this.usersType === 'gurus') {
                    const aoa = XLSX.utils.sheet_to_json(ws, {header:1, raw:false, defval:''});
                    if (aoa.length > 0) {
                        const rawHeader = aoa[0].map(h => String(h || '').trim());
                        const headerNorm = rawHeader.map(h => h.toLowerCase());
                        const hasNamedCols = headerNorm.some(h => h.includes('jenis kelamin') || h.includes('pendidikan') || h.includes('ijazah') || h.includes('kategori ptk') || h.includes('sertifikasi'));
                        if (hasNamedCols) {
                            data = XLSX.utils.sheet_to_json(ws, {raw:false, defval:''});
                        } else {
                            const legacyHeaders = ['username','nik','email','nama_lengkap','tempat_lahir','tgl_lahir','tupoksi','jabatan','mapel','status_guru','tpg','tmt','password'];
                            data = XLSX.utils.sheet_to_json(ws, {header:legacyHeaders, raw:false, defval:''});
                            data.shift();
                        }
                    }
                    data.forEach(row => { row.role = 'guru'; });
                } else {
                    const headers = ['username','password','nama_lengkap','role'];
                    data = XLSX.utils.sheet_to_json(ws, {header:headers, raw:false, defval:''});
                    data.shift();
                }

                this.importData = data;
                $('#importPreview').html(`<p class="text-success" style="font-size:13px;font-weight:600;">${data.length} data ${this.usersType === 'gurus' ? 'guru' : 'user'} ditemukan</p>`);
                $('#doImportBtn').removeClass('hidden');
            } catch (err) {
                EModal.toast({type:'error',title:'Gagal',message:'Gagal membaca file Excel.'});
            }
        };
        reader.readAsBinaryString(file);
    },

    doImport() {
        if (!this.importData.length) return;
        const btn = document.getElementById('doImportBtn');
        EModal.btnLoading(btn, true);

        App.api('api/import.php?action=users',{method:'POST',data:{users:this.importData, type:this.usersType}}).done(res => {
            this.closeFormModal('importModal');
            const msg = res.data?.errors?.length ? res.message + '\n\nError:\n' + res.data.errors.slice(0,5).join('\n') : res.message;
            EModal.info({type: res.data?.failed_count > 0 ? 'warning' : 'success', title:'Import Selesai', message:msg});
            this.loadUsersTable();
        }).fail(xhr => {
            EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'});
        }).always(() => EModal.btnLoading(btn, false));
    },

    loadSheetJS(onReady, onFail = null) {
        if (window.XLSX) {
            onReady();
            return;
        }
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
        script.onload = () => onReady();
        script.onerror = () => {
            if (typeof onFail === 'function') onFail();
        };
        document.head.appendChild(script);
    },

    downloadUserImportTemplate() {
        const isGuruImport = this.usersType === 'gurus';
        this.loadSheetJS(() => {
            const headers = isGuruImport
                ? ['Username (Opsional)', 'NIK', 'Email', 'Nama', 'Jenis Kelamin', 'Tempat Lahir', 'Tgl Lahir', 'Tupoksi', 'Kategori PTK', 'Jabatan', 'Mata Pelajaran', 'Jenis Kepegawaian', 'Pendidikan Terakhir', 'Sertifikasi', 'TMT', 'Password']
                : ['Username', 'Password', 'Nama Lengkap', 'Role'];
            const sample = isGuruImport
                ? ['', '7201010203040001', 'budi.santoso@email.com', 'Budi Santoso', 'L', 'Surabaya', '1986-12-10', 'Guru Mata Pelajaran', 'Pendidik', 'Wali Kelas', 'Matematika', 'GTY', 'S1', 'Ya', '2010-01-01', '']
                : ['operator01', 'password123', 'Operator Sekolah', 'user'];
            const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
            ws['!cols'] = headers.map(() => ({ wch: 20 }));
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Template');
            XLSX.writeFile(wb, isGuruImport ? 'Template-Import-Guru.xlsx' : 'Template-Import-User.xlsx');
        }, () => {
            EModal.toast({type:'error', title:'Gagal', message:'Tidak bisa memuat modul Excel.'});
        });
    },

    closeFormModal(id) {
        $(`#${id}`).remove();
    },

    // ==================== STUDENTS SECTION ====================
    studentsPage: 1,
    studentsSearch: '',
    studentsAcademicYearId: '',
    studentImportData: [],

    renderStudents(embedded = false) {
        const active = App.state.academicYear;
        const target = embedded ? '#userTabContent' : '#adminContent';
        $(target).html(`
            <div class="admin-card students-card">
                <div class="admin-card-header" style="flex-direction:column; align-items:stretch; gap:16px;">
                    <!-- Baris 1: Judul + Filter + Search -->
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
                        <div>
                            <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/></svg> Data Siswa</h3>
                            <p class="admin-subtitle">Tahun aktif: <strong>${active?.tahun_ajaran ? App.escapeHtml(active.tahun_ajaran) + ' Semester ' + App.escapeHtml(active.semester || '-') : 'Belum diatur'}</strong></p>
                        </div>
                        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                            <select class="form-select student-year-select" id="studentYearFilter" style="width:170px; height:40px; font-size:13px;"><option value="">Tahun aktif</option></select>
                            <div class="search-box" style="width:300px; min-width:200px;">
                                <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                <input type="text" placeholder="Cari NIS, NISN, nama, kelas..." id="studentSearch" value="${this.studentsSearch}">
                            </div>
                        </div>
                    </div>
                    <!-- Baris 2: Tombol Aksi -->
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; border-top:1px solid #e2e8f0; padding-top:14px;">
                        <button class="btn btn-primary btn-sm" onclick="Admin.showStudentForm()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Siswa
                        </button>
                        <button class="btn btn-accent btn-sm" onclick="Admin.showStudentImportExcel()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Import Excel
                        </button>
                        <button class="btn btn-ghost btn-sm" onclick="Admin.exportStudentsToExcel()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Ekspor Excel
                        </button>
                        <div style="width:1px; height:24px; background:#d1d5db; margin:0 4px;"></div>
                        <button class="btn btn-info btn-sm" onclick="Admin.showRekapWaliModal()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/></svg>
                            Rekap Guru Wali
                        </button>
                        <button class="btn btn-warning btn-sm" onclick="Admin.showSetGuruWaliModal()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                            Set Guru Wali
                        </button>
                        <button class="btn btn-success btn-sm" onclick="Admin.showPromoteClassModal()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="13 17 18 12 13 7"></polyline><polyline points="6 17 11 12 6 7"></polyline></svg>
                            Naik Kelas
                        </button>
                        <button class="btn btn-warning btn-sm" onclick="Admin.showGraduateStudentsModal()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/></svg>
                            Luluskan Siswa
                        </button>
                        <button class="btn btn-danger btn-sm" id="bulkDeleteStudentsBtn" style="display:none;" onclick="Admin.bulkDeleteStudents()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            Hapus Terpilih
                        </button>
                    </div>
                </div>
                <div class="admin-card-body">
                    <div class="data-table-wrapper" id="studentsTableWrapper">
                        <div class="skeleton" style="height:300px;border-radius:8px;"></div>
                    </div>
                </div>
            </div>
        `);

        this.loadAcademicYearOptions('#studentYearFilter', this.studentsAcademicYearId);
        $('#studentYearFilter').on('change', e => {
            this.studentsAcademicYearId = e.target.value;
            this.studentsPage = 1;
            this.loadStudentsTable();
        });
        $('#studentSearch').on('input', App.debounce((e) => {
            this.studentsSearch = e.target.value;
            this.studentsPage = 1;
            this.loadStudentsTable();
        }, 400));

        this.loadStudentsTable();
    },

    loadStudentsTable() {
        const year = this.studentsAcademicYearId ? `&academic_year_id=${this.studentsAcademicYearId}` : '';
        const params = `action=list&page=${this.studentsPage}&per_page=50&search=${encodeURIComponent(this.studentsSearch)}${year}`;
        App.api(`api/students.php?${params}`).done(res => {
            if (!res.success) return;
            const d = res.data;
            if (!d.data.length) {
                $('#studentsTableWrapper').html(`
                    <div class="student-empty">
                        <div class="student-empty-illustration">
                            <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <rect x="18" y="28" width="84" height="68" rx="18" fill="#EFF6FF"/>
                                <path d="M24 48l36-20 36 20-36 20-36-20Z" fill="#2563EB"/>
                                <path d="M39 63v15c9 7 33 7 42 0V63" stroke="#1D4ED8" stroke-width="6" stroke-linecap="round"/>
                                <circle cx="60" cy="79" r="13" fill="#FBBF24"/>
                                <path d="M52 95c3-8 13-8 16 0" stroke="#111827" stroke-width="5" stroke-linecap="round"/>
                            </svg>
                        </div>
                        <h3>Belum Ada Data Siswa</h3>
                        <p>Tambahkan siswa satu per satu atau import Excel untuk tahun ajaran aktif. Data ini akan menjadi sumber utama E-Graduation.</p>
                        <div class="student-empty-actions">
                            <button class="btn btn-primary" onclick="Admin.showStudentForm()">Tambah Siswa</button>
                            <button class="btn btn-ghost" onclick="Admin.showStudentImportExcel()">Import Excel</button>
                            <button class="btn btn-ghost" onclick="Admin.exportStudentsToExcel()">Ekspor Excel</button>
                        </div>
                    </div>
                `);
                return;
            }

            const rows = d.data.map(s => {
                const photo = s.foto_path
                    ? `<img src="${App.baseUrl}${s.foto_path}" alt="${App.escapeHtml(s.nama)}" class="student-photo-sm">`
                    : `<div class="user-avatar student-photo-sm">${App.getInitials(s.nama)}</div>`;
                return `
                <tr>
                    <td style="text-align: center;"><input type="checkbox" class="student-checkbox" value="${s.id}" onchange="Admin.checkStudentSelection()"></td>
                    <td><div class="d-flex gap-sm" style="align-items:center">
                        ${photo}
                        <div><strong style="font-size:13px">${App.escapeHtml(s.nama)}</strong><br><span class="text-muted" style="font-size:11px">${App.escapeHtml(s.nisn || '-')}</span></div>
                    </div></td>
                    <td><strong>${App.escapeHtml(s.nis || '-')}</strong></td>
                    <td>${App.escapeHtml(s.email || '-')}${s.email_belajar ? `<br><span style="font-size:11px;color:#1d4ed8;">Belajar.id: ${App.escapeHtml(s.email_belajar)}</span>` : ''}</td>
                    <td><span class="badge ${s.jenis_kelamin === 'L' ? 'badge-primary' : 'badge-warning'}">${s.jenis_kelamin}</span></td>
                    <td>${App.escapeHtml(s.tempat_lahir || '-')}<br><span class="text-muted">${App.escapeHtml(s.tanggal_lahir || '-')}</span></td>
                    <td><strong>${App.escapeHtml(s.kelas || '-')}</strong></td>
                    <td style="font-size:12px;color:var(--text-muted)">${App.escapeHtml(s.tahun_ajaran || '-')} / ${App.escapeHtml(s.semester || '-')}</td>
                    <td><div class="actions">
                        <button class="btn-icon" title="Edit" onclick="Admin.showStudentForm(${s.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        <button class="btn-icon danger" title="Hapus" onclick="Admin.deleteStudent(${s.id},'${App.escapeHtml(s.nama)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                    </div></td>
                </tr>`;
            }).join('');

            let pagination = '';
            if (d.total_pages > 1) {
                pagination = '<div class="pagination">';
                const current = d.page;
                const total = d.total_pages;

                // Tombol Previous
                pagination += `<button class="page-btn" ${current === 1 ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : `onclick="Admin.studentsPage=${current - 1};Admin.loadStudentsTable()"`} title="Sebelumnya"><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><polyline points="15 18 9 12 15 6"></polyline></svg></button>`;

                let startPage = Math.max(1, current - 1);
                let endPage = Math.min(total, current + 1);

                if (current === 1) {
                    endPage = Math.min(total, 3);
                } else if (current === total) {
                    startPage = Math.max(1, total - 2);
                }

                for (let i = startPage; i <= endPage; i++) {
                    pagination += `<button class="page-btn ${i === current ? 'active' : ''}" onclick="Admin.studentsPage=${i};Admin.loadStudentsTable()">${i}</button>`;
                }

                // Tombol Next
                pagination += `<button class="page-btn" ${current === total ? 'disabled style="opacity:0.5;cursor:not-allowed;"' : `onclick="Admin.studentsPage=${current + 1};Admin.loadStudentsTable()"`} title="Selanjutnya"><svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><polyline points="9 18 15 12 9 6"></polyline></svg></button>`;

                pagination += '</div>';
            }

            $('#studentsTableWrapper').html(`
                <table class="data-table no-pagination" data-no-paginate="true"><thead><tr><th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllStudents" onclick="Admin.toggleSelectAllStudents(this)"></th><th>Siswa</th><th>NIS</th><th>Email / Belajar.id</th><th>L/P</th><th>Tempat, Tgl Lahir</th><th>Kelas</th><th>Tahun Ajaran</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>
                ${pagination}
            `);
        }).fail(xhr => {
            $('#studentsTableWrapper').html(`<div class="empty-state"><h3>Gagal Memuat</h3><p>${xhr.responseJSON?.message || 'Pastikan migrasi database sudah dijalankan.'}</p></div>`);
        });
    },

    showStudentForm(id = null) {
        const isEdit = id !== null;
        const modal = `
        <div class="admin-form-modal show" id="studentFormModal" onclick="if(event.target===this)Admin.closeFormModal('studentFormModal')">
            <div class="admin-form-panel">
                <div class="panel-header"><h3>${isEdit ? 'Edit' : 'Tambah'} Data Siswa</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('studentFormModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <input type="hidden" id="studentId" value="${id || ''}">
                    <div class="form-group"><label class="form-label">Tahun Ajaran</label><select class="form-select" id="studentAcademicYear"></select></div>
                    <input type="hidden" id="studentNo" value="0">
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Kelas</label><input class="form-input" id="studentKelas" placeholder="XII IPA 1"></div>
                        <div class="form-group"><label class="form-label">Guru Wali</label><input class="form-input" id="studentGuruWali" placeholder="Nama Wali Kelas"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">NIS</label><input class="form-input" id="studentNis" placeholder="NIS"></div>
                        <div class="form-group"><label class="form-label">NISN</label><input class="form-input" id="studentNisn" placeholder="NISN"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Nama</label><input class="form-input" id="studentNama" placeholder="Nama lengkap siswa"></div>
                        <div class="form-group"><label class="form-label">Email</label><input class="form-input" id="studentEmail" type="email" placeholder="nama@email.com"></div>
                    </div>
                    <div class="form-group"><label class="form-label">Email Akun Belajar (belajar.id)</label><input class="form-input" id="studentEmailBelajar" type="email" placeholder="nama@sma.belajar.id"></div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">No HP Orang Tua</label><input class="form-input" id="studentNoHpOrtu" placeholder="0812..."></div>
                        <div class="form-group"><label class="form-label">No HP Siswa</label><input class="form-input" id="studentNoHpSiswa" placeholder="0857..."></div>
                    </div>
                    <div class="form-group"><label class="form-label">Tempat Lahir</label><input class="form-input" id="studentBirthPlace" placeholder="Tempat lahir"></div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">L/P</label><select class="form-select" id="studentGender"><option value="L">L</option><option value="P">P</option></select></div>
                        <div class="form-group"><label class="form-label">Tanggal Lahir</label><input type="date" class="form-input" id="studentBirthDate"></div>
                    </div>
                    <div class="form-group"><label class="form-label">Foto Siswa</label><input type="file" class="form-input" id="studentPhoto" accept="image/*" style="padding:10px"><div id="studentPhotoPreview" class="mt-sm"></div></div>
                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('studentFormModal')">Batal</button>
                    <button class="btn btn-primary" id="saveStudentBtn" onclick="Admin.saveStudent()"><span class="btn-text">Simpan</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);
        this.loadAcademicYearOptions('#studentAcademicYear', this.studentsAcademicYearId || (App.state.academicYear?.id || ''));

        if (isEdit) {
            App.api(`api/students.php?action=get&id=${id}`).done(res => {
                if (res.success) {
                    const s = res.data;
                    this.loadAcademicYearOptions('#studentAcademicYear', s.academic_year_id);
                    $('#studentNo').val(s.no_urut);
                    $('#studentNis').val(s.nis);
                    $('#studentNisn').val(s.nisn);
                    $('#studentEmail').val(s.email || '');
                    $('#studentEmailBelajar').val(s.email_belajar || '');
                    $('#studentNama').val(s.nama);
                    $('#studentNoHpOrtu').val(s.no_hp_ortu || '');
                    $('#studentNoHpSiswa').val(s.no_hp_siswa || '');
                    $('#studentGuruWali').val(s.guru_wali || '');
                    $('#studentBirthPlace').val(s.tempat_lahir || '');
                    $('#studentGender').val(s.jenis_kelamin);
                    $('#studentBirthDate').val(s.tanggal_lahir);
                    $('#studentKelas').val(s.kelas);
                    if (s.foto_path) $('#studentPhotoPreview').html(`<img src="${App.baseUrl}${s.foto_path}" class="student-photo-preview" alt="Foto siswa">`);
                }
            });
        }
    },

    saveStudent() {
        const id = $('#studentId').val();
        const btn = document.getElementById('saveStudentBtn');
        const fd = new FormData();
        if (id) fd.append('id', id);
        fd.append('academic_year_id', $('#studentAcademicYear').val());
        fd.append('no_urut', $('#studentNo').val());
        fd.append('nis', $('#studentNis').val().trim());
        fd.append('nisn', $('#studentNisn').val().trim());
        fd.append('email', $('#studentEmail').val().trim());
        fd.append('email_belajar', ($('#studentEmailBelajar').val() || '').trim());
        fd.append('nama', $('#studentNama').val().trim());
        fd.append('no_hp_ortu', $('#studentNoHpOrtu').val().trim());
        fd.append('no_hp_siswa', $('#studentNoHpSiswa').val().trim());
        fd.append('guru_wali', $('#studentGuruWali').val().trim());
        fd.append('tempat_lahir', $('#studentBirthPlace').val().trim());
        fd.append('jenis_kelamin', $('#studentGender').val());
        fd.append('tanggal_lahir', $('#studentBirthDate').val());
        fd.append('kelas', $('#studentKelas').val().trim());
        const photo = $('#studentPhoto')[0].files[0];
        if (photo) fd.append('foto', photo);

        if (!$('#studentNis').val().trim() || !$('#studentNama').val().trim() || !$('#studentBirthDate').val() || !$('#studentKelas').val().trim()) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'NIS, nama, tanggal lahir, dan kelas wajib diisi.' });
            return;
        }

        EModal.btnLoading(btn, true);
        App.api(`api/students.php?action=${id ? 'update' : 'create'}`, { method: 'POST', data: fd }).done(res => {
            if (res.success) {
                this.closeFormModal('studentFormModal');
                EModal.info({ type: 'success', title: 'Berhasil!', message: res.message });
                this.loadStudentsTable();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan.' });
        }).always(() => EModal.btnLoading(btn, false));
    },

    deleteStudent(id, name) {
        this.showStudentDeleteReasonModal([parseInt(id, 10)], `<strong>${App.escapeHtml(name)}</strong>`);
    },

    showRekapWaliModal() {
        const loader = EModal.loading('Memuat rekap...');
        App.api('api/students.php?action=rekap_wali&academic_year_id=' + (this.studentsAcademicYearId || '')).done(res => {
            EModal.close(loader);
            if (!res.success) return;
            const d = res.data;
            
            let guruHtml = '';
            if (d.guru_wali_list.length > 0) {
                guruHtml = d.guru_wali_list.map((g, idx) => `
                    <tr>
                        <td style="text-align:center;">${idx + 1}</td>
                        <td><strong>${App.escapeHtml(g.guru_wali)}</strong></td>
                        <td style="text-align:center;"><span class="badge" style="background:#e0f2fe; color:#0369a1; padding:4px 10px; border-radius:12px; font-weight:600;">${g.total_siswa} Siswa</span></td>
                    </tr>
                `).join('');
            } else {
                guruHtml = `<tr><td colspan="3" class="text-center text-muted" style="padding:15px;">Belum ada data guru wali.</td></tr>`;
            }

            let tanpaWaliHtml = '';
            if (d.tanpa_wali_kelas.length > 0) {
                tanpaWaliHtml = d.tanpa_wali_kelas.map(k => `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px dashed #e2e8f0;">
                        <span style="font-size:14px;">Kelas <strong>${App.escapeHtml(k.kelas || 'Tanpa Kelas')}</strong></span>
                        <span class="badge" style="background:#fee2e2; color:#b91c1c; padding:4px 10px; border-radius:12px; font-weight:600;">${k.total_siswa} Siswa</span>
                    </div>
                `).join('');
            } else {
                tanpaWaliHtml = `<div class="text-center text-muted" style="padding:20px 10px; font-size:14px;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="32" height="32" style="margin-bottom:10px; color:#10b981; display:block; margin:0 auto 10px auto;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg> Semua siswa sudah memiliki guru wali.</div>`;
            }

            const modal = `
            <div class="admin-form-modal show" id="rekapWaliModal" onclick="if(event.target===this)Admin.closeFormModal('rekapWaliModal')">
                <div class="admin-form-panel" style="max-width: 800px; max-height:85vh; display:flex; flex-direction:column; padding:0; overflow:hidden;">
                    <div class="panel-header" style="padding:20px 24px; background:#fff; border-bottom:1px solid #e2e8f0; border-radius:12px 12px 0 0;">
                        <h3 style="margin:0; font-size:18px; color:#1e293b; display:flex; align-items:center; gap:8px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" style="color:#0ea5e9;"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/></svg>
                            Rekapitulasi Guru Wali
                        </h3>
                        <button class="panel-close" onclick="Admin.closeFormModal('rekapWaliModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                    </div>
                    <div class="panel-body" style="overflow-y:auto; flex:1; padding:24px; background:#f8fafc;">
                        
                        <!-- Summary Cards -->
                        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px; margin-bottom:24px;">
                            <div style="background:#fff; padding:20px; border-radius:12px; border:1px solid #e2e8f0; text-align:center; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                                <div style="font-size:13px; font-weight:600; color:#64748b; margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px;">Total Siswa Aktif</div>
                                <div style="font-size:32px; font-weight:700; color:#0f172a; line-height:1;">${d.summary.total_siswa}</div>
                            </div>
                            <div style="background:#fff; padding:20px; border-radius:12px; border:1px solid #bbf7d0; text-align:center; box-shadow:0 1px 3px rgba(0,0,0,0.05); position:relative; overflow:hidden;">
                                <div style="position:absolute; top:0; left:0; width:100%; height:4px; background:#22c55e;"></div>
                                <div style="font-size:13px; font-weight:600; color:#166534; margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px;">Sudah Punya Wali</div>
                                <div style="font-size:32px; font-weight:700; color:#15803d; line-height:1;">${d.summary.punya_wali}</div>
                            </div>
                            <div style="background:#fff; padding:20px; border-radius:12px; border:1px solid #fecaca; text-align:center; box-shadow:0 1px 3px rgba(0,0,0,0.05); position:relative; overflow:hidden;">
                                <div style="position:absolute; top:0; left:0; width:100%; height:4px; background:#ef4444;"></div>
                                <div style="font-size:13px; font-weight:600; color:#991b1b; margin-bottom:8px; text-transform:uppercase; letter-spacing:0.5px;">Belum Punya Wali</div>
                                <div style="font-size:32px; font-weight:700; color:#b91c1c; line-height:1;">${d.summary.tidak_punya_wali}</div>
                            </div>
                        </div>

                        <!-- Data Section -->
                        <div style="display:grid; grid-template-columns:1fr; gap:24px;">
                            <style>
                                @media (min-width: 768px) {
                                    .rekap-grid { grid-template-columns: 3fr 2fr !important; }
                                }
                            </style>
                            <div class="rekap-grid" style="display:grid; grid-template-columns:1fr; gap:24px;">
                                <!-- Teacher List -->
                                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,0.05); display:flex; flex-direction:column;">
                                    <div style="padding:16px 20px; background:#f1f5f9; border-bottom:1px solid #e2e8f0;">
                                        <h4 style="margin:0; font-size:15px; color:#334155; display:flex; align-items:center; gap:8px;">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                                            Distribusi Siswa per Guru Wali
                                        </h4>
                                    </div>
                                    <div class="data-table-wrapper" style="max-height: 350px; overflow-y: auto;">
                                        <table class="data-table" style="margin: 0; font-size:14px; border:none;">
                                            <thead style="position:sticky; top:0; background:#fff; z-index:10; box-shadow:0 1px 2px rgba(0,0,0,0.05);">
                                                <tr>
                                                    <th style="width:50px; text-align:center; padding:12px 16px;">No</th>
                                                    <th style="padding:12px 16px;">Nama Guru Wali</th>
                                                    <th style="width:140px; text-align:center; padding:12px 16px;">Jumlah Anak Wali</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                ${guruHtml}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                <!-- Students Without Wali -->
                                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,0.05); display:flex; flex-direction:column;">
                                    <div style="padding:16px 20px; background:#fef2f2; border-bottom:1px solid #fee2e2;">
                                        <h4 style="margin:0; font-size:15px; color:#991b1b; display:flex; align-items:center; gap:8px;">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                                            Daftar Kelas Belum Punya Wali
                                        </h4>
                                    </div>
                                    <div style="padding:0 20px; max-height:350px; overflow-y:auto;">
                                        ${tanpaWaliHtml}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
            $('body').append(modal);
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({type: 'error', message: xhr.responseJSON?.message || 'Gagal memuat rekap.'});
        });
    },

    showSetGuruWaliModal() {
        const modal = `
        <div class="admin-form-modal show" id="setGuruWaliModal" onclick="if(event.target===this)Admin.closeFormModal('setGuruWaliModal')">
            <div class="admin-form-panel" style="max-width: 600px;">
                <div class="panel-header"><h3>Set Guru Wali Massal</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('setGuruWaliModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <div class="form-group" style="position:relative; z-index:9999;">
                        <label class="form-label">Nama Guru Wali</label>
                        <div class="sp-cs-wrapper" style="position:relative; width:100%;">
                            <input type="hidden" id="guruWaliInput" value="">
                            <div class="sp-cs-display" id="csGuruWaliDisplay" tabindex="0" style="padding:10px 14px; border:1px solid var(--border-color, #cbd5e1); border-radius:8px; background:var(--bg-panel, #fff); cursor:pointer; display:flex; justify-content:space-between; align-items:center;">
                                <span class="cs-placeholder text-muted" id="csGuruWaliText" style="font-size: 14px;">Pilih Guru Wali...</span>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="6 9 12 15 18 9"></polyline></svg>
                            </div>
                            <div class="sp-cs-dropdown" id="csGuruWaliDropdown" style="display:none; position:absolute; top:calc(100% + 4px); left:0; width:100%; background:var(--bg-panel, #fff); border:1px solid var(--border-color, #cbd5e1); border-radius:8px; z-index:99999; box-shadow:0 10px 25px rgba(0,0,0,0.15);">
                                <div class="cs-search-box" style="padding:10px; border-bottom:1px solid var(--border-color, #f1f5f9); background:var(--bg-body, #f8fafc); border-radius:8px 8px 0 0;">
                                    <input type="text" id="csGuruWaliSearch" class="form-input" placeholder="Ketik nama guru..." autocomplete="off" style="width:100%; padding:8px 12px; font-size:13px; border:1px solid var(--border-color, #cbd5e1); border-radius:6px; outline:none;">
                                </div>
                                <div class="cs-options-list" id="csGuruWaliOptions" style="max-height:220px; overflow-y:auto; padding:0;">
                                    <div style="padding: 10px; text-align: center;" class="text-muted">Memuat...</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="form-group" style="position:relative; z-index:1;">
                        <label class="form-label">Pilih Kelas</label>
                        <select class="form-select" id="guruWaliKelas" onchange="Admin.loadSetGuruWaliStudents(this.value)">
                            <option value="">-- Pilih Kelas --</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Pilih Siswa</label>
                        <div class="data-table-wrapper" style="max-height: 250px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 8px;">
                            <table class="data-table" style="margin: 0;">
                                <thead>
                                    <tr>
                                        <th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllWaliStudents" onclick="Admin.toggleSelectAllWaliStudents(this)"></th>
                                        <th>Nama Siswa</th>
                                        <th>Guru Wali Saat Ini</th>
                                    </tr>
                                </thead>
                                <tbody id="waliStudentsList">
                                    <tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas terlebih dahulu</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('setGuruWaliModal')">Batal</button>
                    <button class="btn btn-primary" id="saveGuruWaliBtn" onclick="Admin.saveGuruWaliBulk()"><span class="btn-text">Simpan Guru Wali</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);

        // Load Gurus for custom dropdown
        App.api('api/users.php?action=list&role=guru&per_page=1000').done(res => {
            if (res.success && res.data && res.data.data) {
                const list = res.data.data.map(g => `<div class="sp-cs-option" data-value="${App.escapeHtml(g.nama_lengkap)}" style="padding: 10px 14px; cursor: pointer; font-size: 14px; border-bottom:1px solid var(--border-color, #f1f5f9);" onmouseover="this.style.background='var(--bg-hover, #f8fafc)'" onmouseout="this.style.background='transparent'">${App.escapeHtml(g.nama_lengkap)}</div>`).join('');
                $('#csGuruWaliOptions').html(list);
            }
        });

        // Dropdown Events
        $('#csGuruWaliDisplay').on('click', function() {
            $('#csGuruWaliDropdown').toggle();
            if ($('#csGuruWaliDropdown').is(':visible')) {
                $('#csGuruWaliSearch').val('').trigger('input').focus();
            }
        });

        $('#csGuruWaliSearch').on('input', function() {
            const val = $(this).val().toLowerCase();
            $('#csGuruWaliOptions .sp-cs-option').each(function() {
                const text = $(this).text().toLowerCase();
                $(this).toggle(text.includes(val));
            });
        });

        $('#csGuruWaliOptions').on('click', '.sp-cs-option', function() {
            const val = $(this).data('value');
            const text = $(this).text();
            $('#guruWaliInput').val(val);
            $('#csGuruWaliText').text(text).removeClass('text-muted');
            $('#csGuruWaliDropdown').hide();
        });

        $(document).on('click.csGuruWali', function(e) {
            if (!$(e.target).closest('.sp-cs-wrapper').length) {
                $('#csGuruWaliDropdown').hide();
            }
        });

        // Cleanup on close
        const originalClose = Admin.closeFormModal;
        Admin.closeFormModal = function(id) {
            if (id === 'setGuruWaliModal') {
                $(document).off('click.csGuruWali');
                Admin.closeFormModal = originalClose;
            }
            originalClose.call(Admin, id);
        };

        // Load Classes
        const activeYear = this.studentsAcademicYearId || (App.state.academicYear?.id || '');
        App.api(`api/students.php?action=get_classes&academic_year_id=${activeYear}`).done(res => {
            if (res.success && res.data) {
                const options = res.data.map(c => `<option value="${App.escapeHtml(c)}">${App.escapeHtml(c)}</option>`).join('');
                $('#guruWaliKelas').append(options);
            }
        });
    },

    loadSetGuruWaliStudents(kelas) {
        if (!kelas) {
            $('#waliStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas terlebih dahulu</td></tr>');
            return;
        }
        $('#waliStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;">Memuat data siswa...</td></tr>');
        
        const activeYear = this.studentsAcademicYearId || (App.state.academicYear?.id || '');
        App.api(`api/students.php?action=list&kelas=${encodeURIComponent(kelas)}&academic_year_id=${activeYear}&per_page=1000`).done(res => {
            if (res.success && res.data && res.data.data) {
                const students = res.data.data;
                if (students.length === 0) {
                    $('#waliStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Tidak ada siswa di kelas ini</td></tr>');
                    return;
                }
                const rows = students.map(s => `
                    <tr>
                        <td style="text-align: center;"><input type="checkbox" class="wali-student-checkbox" value="${s.id}"></td>
                        <td><strong>${App.escapeHtml(s.nama)}</strong><br><span class="text-muted" style="font-size:11px">${s.nis}</span></td>
                        <td>${s.guru_wali ? App.escapeHtml(s.guru_wali) : '<span class="text-muted">-</span>'}</td>
                    </tr>
                `).join('');
                $('#waliStudentsList').html(rows);
                $('#selectAllWaliStudents').prop('checked', false);
            }
        });
    },

    toggleSelectAllWaliStudents(checkbox) {
        $('.wali-student-checkbox').prop('checked', checkbox.checked);
    },

    saveGuruWaliBulk() {
        const guruWali = $('#guruWaliInput').val().trim();
        if (!guruWali) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Nama Guru Wali harus diisi.' });
            return;
        }

        const selectedIds = [];
        $('.wali-student-checkbox:checked').each(function() {
            selectedIds.push($(this).val());
        });

        if (selectedIds.length === 0) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih setidaknya satu siswa.' });
            return;
        }

        const btn = document.getElementById('saveGuruWaliBtn');
        EModal.btnLoading(btn, true);

        App.api('api/students.php?action=set_guru_wali_bulk', {
            method: 'POST',
            data: {
                guru_wali: guruWali,
                ids: selectedIds
            }
        }).done(res => {
            if (res.success) {
                this.closeFormModal('setGuruWaliModal');
                EModal.info({ type: 'success', title: 'Berhasil!', message: res.message });
                this.loadStudentsTable();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan.' });
        }).always(() => EModal.btnLoading(btn, false));
    },
    showPromoteClassModal() {
        const activeYear = App.state.academicYear;
        if (!activeYear || !activeYear.id) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tidak ada Tahun Ajaran aktif. Silakan aktifkan terlebih dahulu di menu Tahun Ajaran.' });
            return;
        }

        const modal = `
        <div class="admin-form-modal show" id="promoteClassModal" onclick="if(event.target===this)Admin.closeFormModal('promoteClassModal')">
            <div class="admin-form-panel" style="max-width: 650px;">
                <div class="panel-header"><h3>Proses Naik Kelas</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('promoteClassModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">Pilih siswa dari kelas di tahun ajaran sebelumnya, dan pindahkan (naikkan) ke kelas baru pada Tahun Ajaran yang aktif saat ini.</p>
                    
                    <div style="background:var(--bg-body, #f8fafc); border:1px solid var(--border-color, #e2e8f0); border-radius:8px; padding:16px; margin-bottom:16px;">
                        <h4 style="margin:0 0 12px 0; font-size:14px; font-weight:600;">Sumber Data (Kelas Lama)</h4>
                        <div class="form-row">
                            <div class="form-group"><label class="form-label">Tahun Ajaran Sumber</label><select class="form-select" id="promoteSourceYear" onchange="Admin.loadPromoteSourceClasses(this.value)"><option value="">Memuat...</option></select></div>
                            <div class="form-group"><label class="form-label">Kelas Sumber</label><select class="form-select" id="promoteSourceClass" onchange="Admin.loadPromoteStudents()"><option value="">-- Pilih Tahun Ajaran Dulu --</option></select></div>
                        </div>
                    </div>

                    <div class="form-group">
                        <label class="form-label">Pilih Siswa yang Naik Kelas</label>
                        <div class="data-table-wrapper" style="max-height: 250px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 8px;">
                            <table class="data-table" style="margin: 0;">
                                <thead>
                                    <tr>
                                        <th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllPromoteStudents" onclick="Admin.toggleSelectAllPromoteStudents(this)"></th>
                                        <th>Nama Siswa</th>
                                        <th>NIS</th>
                                    </tr>
                                </thead>
                                <tbody id="promoteStudentsList">
                                    <tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas sumber terlebih dahulu</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div style="background:var(--bg-body, #f8fafc); border:1px solid var(--border-color, #e2e8f0); border-radius:8px; padding:16px; margin-top:16px;">
                        <h4 style="margin:0 0 12px 0; font-size:14px; font-weight:600;">Tujuan (Kelas Baru)</h4>
                        <div class="form-row">
                            <div class="form-group"><label class="form-label">Tahun Ajaran Tujuan</label><input type="text" class="form-input" value="${App.escapeHtml(activeYear.tahun_ajaran + ' Semester ' + activeYear.semester)}" readonly style="opacity:0.7"></div>
                            <div class="form-group"><label class="form-label">Nama Kelas Baru</label><select class="form-select" id="promoteTargetClass"><option value="">Memuat...</option></select></div>
                        </div>
                    </div>

                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('promoteClassModal')">Batal</button>
                    <button class="btn btn-success" id="savePromoteBtn" onclick="Admin.savePromoteClass()"><span class="btn-text">Proses Naik Kelas</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);

        // Load Academic Years
        App.api('api/academic_years.php?action=list').done(res => {
            if (res.success && res.data) {
                let options = '<option value="">-- Pilih Tahun Ajaran Lama --</option>';
                res.data.forEach(y => {
                    if (y.id !== activeYear.id) {
                        options += `<option value="${y.id}">${App.escapeHtml(y.tahun_ajaran)} Semester ${App.escapeHtml(y.semester)}</option>`;
                    }
                });
                $('#promoteSourceYear').html(options);
            }
        });

        // Load Target Classes
        App.api('api/ref_kelas.php?action=list').done(res => {
            if (res.success && res.data) {
                let options = '<option value="">-- Pilih Kelas --</option>';
                res.data.forEach(c => {
                    options += `<option value="${App.escapeHtml(c.nama_kelas)}">${App.escapeHtml(c.nama_kelas)}</option>`;
                });
                $('#promoteTargetClass').html(options);
            } else {
                $('#promoteTargetClass').html('<option value="">-- Tidak ada data kelas --</option>');
            }
        }).fail(() => {
            $('#promoteTargetClass').html('<option value="">-- Gagal memuat kelas --</option>');
        });
    },

    loadPromoteSourceClasses(yearId) {
        $('#promoteSourceClass').html('<option value="">Memuat...</option>');
        $('#promoteStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas sumber terlebih dahulu</td></tr>');
        
        if (!yearId) {
            $('#promoteSourceClass').html('<option value="">-- Pilih Tahun Ajaran Dulu --</option>');
            return;
        }

        App.api(`api/students.php?action=get_classes&academic_year_id=${yearId}`).done(res => {
            if (res.success && res.data) {
                let options = '<option value="">-- Pilih Kelas Lama --</option>';
                res.data.forEach(c => {
                    options += `<option value="${App.escapeHtml(c)}">${App.escapeHtml(c)}</option>`;
                });
                $('#promoteSourceClass').html(options);
            }
        });
    },

    loadPromoteStudents() {
        const yearId = $('#promoteSourceYear').val();
        const kelas = $('#promoteSourceClass').val();

        if (!yearId || !kelas) {
            $('#promoteStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas sumber terlebih dahulu</td></tr>');
            return;
        }

        $('#promoteStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;">Memuat data siswa...</td></tr>');
        
        App.api(`api/students.php?action=list&kelas=${encodeURIComponent(kelas)}&academic_year_id=${yearId}&per_page=1000`).done(res => {
            if (res.success && res.data && res.data.data) {
                const students = res.data.data;
                if (students.length === 0) {
                    $('#promoteStudentsList').html('<tr><td colspan="3" style="text-align:center; padding: 20px;" class="text-muted">Tidak ada siswa di kelas ini</td></tr>');
                    return;
                }
                const rows = students.map(s => `
                    <tr>
                        <td style="text-align: center;"><input type="checkbox" checked class="promote-student-checkbox" value="${s.id}"></td>
                        <td><strong>${App.escapeHtml(s.nama)}</strong></td>
                        <td>${App.escapeHtml(s.nis || '-')}</td>
                    </tr>
                `).join('');
                $('#promoteStudentsList').html(rows);
                $('#selectAllPromoteStudents').prop('checked', true);
            }
        });
    },

    toggleSelectAllPromoteStudents(checkbox) {
        $('.promote-student-checkbox').prop('checked', checkbox.checked);
    },

    savePromoteClass() {
        const targetClass = $('#promoteTargetClass').val().trim();
        if (!targetClass) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Nama Kelas Baru harus diisi.' });
            return;
        }

        const selectedIds = [];
        $('.promote-student-checkbox:checked').each(function() {
            selectedIds.push($(this).val());
        });

        if (selectedIds.length === 0) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih setidaknya satu siswa.' });
            return;
        }

        const btn = document.getElementById('savePromoteBtn');
        EModal.btnLoading(btn, true);

        const activeYear = App.state.academicYear;

        App.api('api/students.php?action=promote_students', {
            method: 'POST',
            data: {
                source_student_ids: selectedIds,
                target_academic_year_id: activeYear.id,
                target_kelas: targetClass
            }
        }).done(res => {
            if (res.success) {
                EModal.toast({ type: 'success', title: 'Berhasil!', message: res.message });
                this.loadStudentsTable();
                this.loadPromoteStudents();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan.' });
        }).always(() => EModal.btnLoading(btn, false));
    },

    showGraduateStudentsModal() {
        const activeYear = App.state.academicYear;
        const todayStr = new Date().toISOString().split('T')[0];

        const modal = `
        <div class="admin-form-modal show" id="graduateStudentsModal" onclick="if(event.target===this)Admin.closeFormModal('graduateStudentsModal')">
            <div class="admin-form-panel" style="max-width: 650px;">
                <div class="panel-header">
                    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" style="vertical-align:middle;margin-right:6px;"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/></svg> Proses Luluskan Siswa</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('graduateStudentsModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">Pilih kelas dan tentukan siswa yang akan diluluskan. Siswa yang diluluskan akan dipindahkan ke kelompok <strong>Siswa Lulus (Alumni)</strong>.</p>
                    
                    <div style="background:var(--bg-body, #f8fafc); border:1px solid var(--border-color, #e2e8f0); border-radius:8px; padding:16px; margin-bottom:16px;">
                        <h4 style="margin:0 0 12px 0; font-size:14px; font-weight:600;">Detail Kelulusan</h4>
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">Pilih Kelas</label>
                                <select class="form-select" id="graduateClassSelect" onchange="Admin.loadGraduateStudentsList(this.value)">
                                    <option value="">Memuat kelas...</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Tahun Ajaran Kelulusan</label>
                                <select class="form-select" id="graduateYearSelect">
                                    <option value="">Memuat tahun ajaran...</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-group" style="margin-top:12px;">
                            <label class="form-label">Tanggal Kelulusan</label>
                            <input type="date" class="form-input" id="graduateDateInput" value="${todayStr}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label class="form-label" style="display:flex; justify-content:space-between; align-items:center;">
                            <span>Daftar Siswa yang Akan Diluluskan</span>
                            <span id="graduateCountBadge" class="badge badge-info" style="font-weight:normal; font-size:11px;">0 siswa dipilih</span>
                        </label>
                        <div class="data-table-wrapper" style="max-height: 250px; overflow-y: auto; border: 1px solid var(--border-color); border-radius: 8px;">
                            <table class="data-table" style="margin: 0;">
                                <thead>
                                    <tr>
                                        <th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllGraduateStudents" checked onclick="Admin.toggleSelectAllGraduateStudents(this)"></th>
                                        <th>Nama Siswa</th>
                                        <th>NIS</th>
                                        <th>Kelas</th>
                                    </tr>
                                </thead>
                                <tbody id="graduateStudentsList">
                                    <tr><td colspan="4" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas terlebih dahulu</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('graduateStudentsModal')">Batal</button>
                    <button class="btn btn-warning" id="saveGraduateBtn" onclick="Admin.saveGraduateStudents()"><span class="btn-text">Proses Luluskan Siswa</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);

        // Fetch active classes for active students
        App.api('api/students.php?action=get_classes&status_siswa=Aktif').done(res => {
            if (res.success && res.data) {
                let options = '<option value="">-- Pilih Kelas --</option>';
                res.data.forEach(c => {
                    options += `<option value="${App.escapeHtml(c)}">${App.escapeHtml(c)}</option>`;
                });
                $('#graduateClassSelect').html(options);
            }
        });

        // Fetch academic years
        App.api('api/academic_years.php?action=list').done(res => {
            if (res.success && res.data) {
                let options = '';
                res.data.forEach(y => {
                    const isSelected = activeYear && y.id === activeYear.id ? 'selected' : '';
                    options += `<option value="${y.id}" ${isSelected}>${App.escapeHtml(y.tahun_ajaran)} Semester ${App.escapeHtml(y.semester)}</option>`;
                });
                $('#graduateYearSelect').html(options);
            }
        });
    },

    loadGraduateStudentsList(kelas) {
        if (!kelas) {
            $('#graduateStudentsList').html('<tr><td colspan="4" style="text-align:center; padding: 20px;" class="text-muted">Silakan pilih kelas terlebih dahulu</td></tr>');
            $('#graduateCountBadge').text('0 siswa dipilih');
            return;
        }

        $('#graduateStudentsList').html('<tr><td colspan="4" style="text-align:center; padding: 20px;">Memuat siswa...</td></tr>');

        App.api(`api/students.php?action=list&kelas=${encodeURIComponent(kelas)}&status_siswa=Aktif&all_years=1&per_page=500`).done(res => {
            const students = (res.success && res.data && res.data.data) ? res.data.data : [];
            if (students.length > 0) {
                let rows = '';
                students.forEach(s => {
                    rows += `
                        <tr>
                            <td style="text-align:center;"><input type="checkbox" class="graduate-student-cb" value="${s.id}" checked onchange="Admin.updateGraduateCount()"></td>
                            <td><strong>${App.escapeHtml(s.nama)}</strong></td>
                            <td>${App.escapeHtml(s.nis || '-')}</td>
                            <td><span class="badge badge-sm badge-secondary">${App.escapeHtml(s.kelas)}</span></td>
                        </tr>
                    `;
                });
                $('#graduateStudentsList').html(rows);
                $('#selectAllGraduateStudents').prop('checked', true);
                this.updateGraduateCount();
            } else {
                $('#graduateStudentsList').html('<tr><td colspan="4" style="text-align:center; padding: 20px;" class="text-muted">Tidak ada siswa aktif di kelas ini.</td></tr>');
                $('#graduateCountBadge').text('0 siswa dipilih');
            }
        });
    },

    toggleSelectAllGraduateStudents(masterCb) {
        $('.graduate-student-cb').prop('checked', $(masterCb).is(':checked'));
        this.updateGraduateCount();
    },

    updateGraduateCount() {
        const count = $('.graduate-student-cb:checked').length;
        $('#graduateCountBadge').text(`${count} siswa dipilih`);
    },

    saveGraduateStudents() {
        const selectedIds = [];
        $('.graduate-student-cb:checked').each(function() {
            selectedIds.push($(this).val());
        });

        const kelas = $('#graduateClassSelect').val();
        const academicYearIdLulus = $('#graduateYearSelect').val();
        const tanggalLulus = $('#graduateDateInput').val();

        if (selectedIds.length === 0) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih setidaknya satu siswa untuk diluluskan.' });
            return;
        }

        if (!academicYearIdLulus) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih Tahun Ajaran Kelulusan.' });
            return;
        }

        if (!tanggalLulus) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tentukan tanggal kelulusan.' });
            return;
        }

        const btn = document.getElementById('saveGraduateBtn');
        EModal.btnLoading(btn, true);

        App.api('api/students.php?action=graduate_students', {
            method: 'POST',
            data: {
                student_ids: selectedIds,
                kelas: kelas,
                academic_year_id_lulus: academicYearIdLulus,
                tanggal_lulus: tanggalLulus
            }
        }).done(res => {
            if (res.success) {
                Admin.closeFormModal('graduateStudentsModal');
                EModal.info({ type: 'success', title: 'Berhasil!', message: res.message });
                Admin.loadStudentsTable();
            } else {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal meluluskan siswa.' });
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan sistem.' });
        }).always(() => {
            if (btn) EModal.btnLoading(btn, false);
        });
    },

    renderSiswaLulus() {
        const target = '#adminContent';
        $(target).html(`
            <div class="admin-card">
                <div class="admin-card-header" style="flex-direction:column; align-items:stretch; gap:16px;">
                    <!-- Baris 1: Judul + Group Tahun Ajaran Lulus + Search -->
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
                        <div>
                            <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20" style="vertical-align:middle;margin-right:6px;"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/><path d="M18 10l-6 4-6-4"/></svg> Data Siswa Lulus (Alumni)</h3>
                            <p class="admin-subtitle">Siswa yang telah diluluskan, dikelompokkan berdasarkan Tahun Ajaran Kelulusan.</p>
                        </div>
                        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                            <div style="display:flex; align-items:center; gap:6px;">
                                <label style="font-size:13px; font-weight:500; white-space:nowrap;">Tahun Lulus:</label>
                                <select class="form-select" id="alumniYearFilter" style="width:200px; height:40px; font-size:13px;" onchange="Admin.alumniYearId=this.value; Admin.alumniPage=1; Admin.loadAlumniList();">
                                    <option value="">Semua Tahun Lulus</option>
                                </select>
                            </div>
                            <div class="search-box" style="width:260px; min-width:180px;">
                                <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                <input type="text" placeholder="Cari NIS, nama, kelas..." id="alumniSearch" value="${this.alumniSearch || ''}" onkeyup="if(event.key==='Enter'){Admin.alumniSearch=this.value; Admin.alumniPage=1; Admin.loadAlumniList();}">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="admin-card-body">
                    <div class="data-table-wrapper" id="alumniTableWrapper">
                        <div class="skeleton" style="height:300px;border-radius:8px;"></div>
                    </div>
                </div>
            </div>
        `);

        // Load Graduation Years for the dropdown
        App.api('api/students.php?action=get_graduation_years').done(res => {
            if (res.success && res.data) {
                let options = '<option value="">Semua Tahun Lulus</option>';
                res.data.forEach(y => {
                    const sel = (Admin.alumniYearId == y.id) ? 'selected' : '';
                    options += `<option value="${y.id}" ${sel}>Tahun Lulus ${App.escapeHtml(y.tahun_ajaran)} (${y.total_lulus || 0} siswa)</option>`;
                });
                $('#alumniYearFilter').html(options);
            }
        });

        this.loadAlumniList();
    },

    loadAlumniList() {
        const page = this.alumniPage || 1;
        const search = this.alumniSearch || '';
        const yearId = this.alumniYearId || '';

        let url = `api/students.php?action=list&status_siswa=Lulus&page=${page}&per_page=15&all_years=1`;
        if (search) url += `&search=${encodeURIComponent(search)}`;
        if (yearId) url += `&academic_year_id_lulus=${yearId}`;

        App.api(url).done(res => {
            if (!res.success || !res.data) {
                $('#alumniTableWrapper').html('<p class="text-center text-muted" style="padding:40px;">Gagal memuat data alumni.</p>');
                return;
            }

            const items = (res.data && res.data.data) ? res.data.data : [];
            if (items.length === 0) {
                $('#alumniTableWrapper').html(`
                    <div style="text-align:center; padding:40px 20px;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48" style="margin-bottom:12px; color:var(--text-secondary); opacity:0.5;"><path d="M22 10.5 12 5 2 10.5 12 16l10-5.5Z"/><path d="M6 13v4c2 1.5 10 1.5 12 0v-4"/></svg>
                        <p style="margin:0; font-weight:500; color:var(--text-secondary);">Belum ada data siswa lulus${search ? ' yang cocok dengan pencarian' : ''}.</p>
                        <p style="margin:4px 0 0 0; font-size:12px; color:var(--text-muted);">Anda dapat meluluskan siswa melalui menu <strong>Data Siswa</strong> &gt; tombol <strong>Luluskan Siswa</strong>.</p>
                    </div>
                `);
                return;
            }

            let rows = '';
            items.forEach((s, idx) => {
                const no = ((res.data.page - 1) * res.data.per_page) + idx + 1;
                const tglLulusFormatted = s.tanggal_lulus ? new Date(s.tanggal_lulus).toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' }) : '-';
                rows += `
                    <tr>
                        <td style="text-align:center; width:50px;">${no}</td>
                        <td><strong>${App.escapeHtml(s.nama)}</strong></td>
                        <td>${App.escapeHtml(s.nis || '-')}</td>
                        <td>${App.escapeHtml(s.nisn || '-')}</td>
                        <td><span class="badge badge-sm badge-secondary">${App.escapeHtml(s.kelas)}</span></td>
                        <td><span class="badge badge-sm badge-warning">Tahun ${App.escapeHtml(s.tahun_lulus_name || s.tahun_ajaran || '-')}</span></td>
                        <td>${tglLulusFormatted}</td>
                        <td style="text-align:center; width:120px;">
                            <button class="btn btn-ghost btn-sm text-danger" title="Batalkan Kelulusan" onclick="Admin.cancelGraduation(${s.id}, '${App.escapeHtml(s.nama)}')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="vertical-align:middle;margin-right:4px;"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                                Batalkan
                            </button>
                        </td>
                    </tr>
                `;
            });

            // Pagination
            let paginationHtml = '';
            if (res.data.total_pages > 1) {
                paginationHtml = `<div class="pagination-wrapper" style="display:flex; justify-content:space-between; align-items:center; margin-top:16px;">
                    <span style="font-size:12px; color:var(--text-secondary);">Total: ${res.data.total} alumni (Halaman ${res.data.page} dari ${res.data.total_pages})</span>
                    <div style="display:flex; gap:6px;">
                        <button class="btn btn-ghost btn-sm" ${res.data.page <= 1 ? 'disabled' : ''} onclick="Admin.alumniPage=${res.data.page - 1}; Admin.loadAlumniList();">SBLM</button>
                        <button class="btn btn-ghost btn-sm" ${res.data.page >= res.data.total_pages ? 'disabled' : ''} onclick="Admin.alumniPage=${res.data.page + 1}; Admin.loadAlumniList();">SELANJUTNYA</button>
                    </div>
                </div>`;
            }

            $('#alumniTableWrapper').html(`
                <table class="data-table no-pagination" data-no-paginate="true">
                    <thead>
                        <tr>
                            <th style="width:50px; text-align:center;">No</th>
                            <th>Nama Siswa</th>
                            <th>NIS</th>
                            <th>NISN</th>
                            <th>Kelas Terakhir</th>
                            <th>Tahun Kelulusan</th>
                            <th>Tanggal Lulus</th>
                            <th style="text-align:center;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
                ${paginationHtml}
            `);
        });
    },

    cancelGraduation(id, nama) {
        EModal.confirm({
            title: 'Batalkan Kelulusan',
            message: `Apakah Anda yakin ingin membatalkan status kelulusan untuk <strong>${App.escapeHtml(nama)}</strong>? Siswa ini akan dikembalikan ke status Aktif.`,
            confirmText: 'Ya, Kembalikan ke Aktif',
            confirmClass: 'btn-danger',
            onConfirm: () => {
                App.api('api/students.php?action=cancel_graduation', {
                    method: 'POST',
                    data: { student_ids: [id] }
                }).done(res => {
                    if (res.success) {
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        Admin.loadAlumniList();
                    } else {
                        EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                    }
                });
            }
        });
    },

    // ==================== PENGUNDURAN DIRI SISWA SECTION ====================
    resignPage: 1,
    resignSearch: '',
    resignAlasan: '',
    resignYearId: '',

    renderPengunduranDiri() {
        $('#adminContent').html(`
            <div class="admin-card">
                <div class="admin-card-header" style="flex-direction:column; align-items:stretch; gap:16px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
                        <div>
                            <h3>🚪 Pengunduran Diri &amp; Penghapusan Murid</h3>
                            <p class="admin-subtitle">Riwayat murid yang keluar / dihapus (Mengundurkan diri, Meninggal dunia, Mutasi, Dikeluarkan, Data ganda) dan telah dibersihkan dari seluruh modul.</p>
                        </div>
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <select class="form-select" id="resignReasonFilter" style="width:190px; height:40px; font-size:13px;" onchange="Admin.resignAlasan=this.value; Admin.resignPage=1; Admin.loadResignationsList();">
                                <option value="">Semua Alasan</option>
                                <option value="Mengundurkan diri" ${this.resignAlasan==='Mengundurkan diri'?'selected':''}>Mengundurkan diri</option>
                                <option value="Meninggal dunia" ${this.resignAlasan==='Meninggal dunia'?'selected':''}>Meninggal dunia</option>
                                <option value="Mutasi" ${this.resignAlasan==='Mutasi'?'selected':''}>Mutasi</option>
                                <option value="Dikeluarkan" ${this.resignAlasan==='Dikeluarkan'?'selected':''}>Dikeluarkan</option>
                                <option value="Data ganda" ${this.resignAlasan==='Data ganda'?'selected':''}>Data ganda</option>
                            </select>
                            <div class="search-box" style="width:240px; min-width:180px;">
                                <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                <input type="text" placeholder="Cari NIS, nama, kelas..." id="resignSearchInput" value="${App.escapeHtml(this.resignSearch || '')}">
                            </div>
                            <button class="btn btn-ghost btn-sm" onclick="Admin.exportResignationsToExcel()">📥 Ekspor Excel</button>
                        </div>
                    </div>
                    <div id="resignSummaryPills" style="display:flex; flex-wrap:wrap; gap:8px;"></div>
                </div>
                <div class="admin-card-body">
                    <div class="data-table-wrapper" id="resignTableWrapper">
                        <div class="skeleton" style="height:260px;border-radius:8px;"></div>
                    </div>
                </div>
            </div>
        `);

        $('#resignSearchInput').on('input', App.debounce(e => {
            this.resignSearch = e.target.value;
            this.resignPage = 1;
            this.loadResignationsList();
        }, 400));

        this.loadResignationsList();
    },

    loadResignationsList() {
        const params = `action=resignations&page=${this.resignPage || 1}&per_page=20&alasan=${encodeURIComponent(this.resignAlasan || '')}&search=${encodeURIComponent(this.resignSearch || '')}`;
        App.api(`api/students.php?${params}`).done(res => {
            if (!res.success || !res.data) {
                $('#resignTableWrapper').html('<p class="text-center text-muted" style="padding:36px;">Gagal memuat data pengunduran diri.</p>');
                return;
            }
            const sum = res.data.summary || {};
            const reasons = ['Mengundurkan diri', 'Meninggal dunia', 'Mutasi', 'Dikeluarkan', 'Data ganda'];
            $('#resignSummaryPills').html(`
                <span class="badge badge-primary" style="font-size:12px;padding:5px 11px;cursor:pointer;" onclick="Admin.resignAlasan='';$('#resignReasonFilter').val('');Admin.resignPage=1;Admin.loadResignationsList();">Total: <strong>${sum.Total || 0}</strong></span>
                ${reasons.map(r => `<span class="badge badge-info" style="font-size:12px;padding:5px 11px;cursor:pointer;" onclick="Admin.resignAlasan='${r}';$('#resignReasonFilter').val('${r}');Admin.resignPage=1;Admin.loadResignationsList();">${App.escapeHtml(r)}: <strong>${sum[r] || 0}</strong></span>`).join('')}
            `);

            const items = res.data.data || [];
            if (!items.length) {
                $('#resignTableWrapper').html('<div class="empty-state"><h3>Belum Ada Data</h3><p>Belum ada data murid yang dihapus / mengundurkan diri sesuai filter saat ini.</p></div>');
                return;
            }

            const reasonBadge = (alasan) => {
                if (alasan === 'Mengundurkan diri') return 'badge-warning';
                if (alasan === 'Meninggal dunia') return 'badge-secondary';
                if (alasan === 'Mutasi') return 'badge-info';
                if (alasan === 'Dikeluarkan') return 'badge-danger';
                return 'badge-primary';
            };

            const rows = items.map((s, idx) => {
                const no = ((res.data.page - 1) * res.data.per_page) + idx + 1;
                return `
                    <tr>
                        <td style="text-align:center;">${no}</td>
                        <td><strong>${App.escapeHtml(s.nama)}</strong><br><span class="text-muted" style="font-size:11px;">NIS: ${App.escapeHtml(s.nis || '-')} • NISN: ${App.escapeHtml(s.nisn || '-')}</span></td>
                        <td style="text-align:center;"><span class="badge ${s.jenis_kelamin === 'L' ? 'badge-primary' : 'badge-warning'}">${App.escapeHtml(s.jenis_kelamin || '-')}</span></td>
                        <td>${App.escapeHtml(s.kelas || '-')}<br><span class="text-muted" style="font-size:11px;">${App.escapeHtml(s.tahun_ajaran_label || '-')}</span></td>
                        <td><span class="badge ${reasonBadge(s.alasan)}">${App.escapeHtml(s.alasan)}</span></td>
                        <td style="font-size:12px;">${App.escapeHtml(s.keterangan || '-')}</td>
                        <td style="font-size:12px;">${s.tanggal_keluar ? App.formatDate(s.tanggal_keluar) : '-'}<br><span class="text-muted" style="font-size:11px;">Oleh: ${App.escapeHtml(s.deleted_by_name || '-')}</span></td>
                        <td style="text-align:center;">
                            <button class="btn-icon danger" title="Hapus Riwayat Log" onclick="Admin.deleteResignationLog(${s.id}, '${App.escapeHtml(s.nama)}')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');

            let pag = '';
            if (res.data.total_pages > 1) {
                pag = `<div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
                    <span style="font-size:12px;color:var(--text-secondary);">Total: ${res.data.total} data (Halaman ${res.data.page}/${res.data.total_pages})</span>
                    <div style="display:flex;gap:6px;">
                        <button class="btn btn-ghost btn-sm" ${res.data.page <= 1 ? 'disabled' : ''} onclick="Admin.resignPage=${res.data.page - 1};Admin.loadResignationsList();">Sebelumnya</button>
                        <button class="btn btn-ghost btn-sm" ${res.data.page >= res.data.total_pages ? 'disabled' : ''} onclick="Admin.resignPage=${res.data.page + 1};Admin.loadResignationsList();">Berikutnya</button>
                    </div>
                </div>`;
            }

            $('#resignTableWrapper').html(`
                <table class="data-table no-pagination" data-no-paginate="true">
                    <thead>
                        <tr>
                            <th style="width:45px;text-align:center;">No</th>
                            <th>Nama / NIS</th>
                            <th style="text-align:center;">L/P</th>
                            <th>Kelas / TA</th>
                            <th>Alasan Penghapusan</th>
                            <th>Keterangan</th>
                            <th>Tanggal / Diproses</th>
                            <th style="width:70px;text-align:center;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
                ${pag}
            `);
        });
    },

    deleteResignationLog(id, nama) {
        EModal.confirm({
            title: 'Hapus Riwayat',
            message: `Hapus catatan riwayat pengunduran diri untuk <strong>${App.escapeHtml(nama)}</strong>?`,
            type: 'danger',
            confirmText: 'Hapus Log',
            onConfirm: () => {
                App.api('api/students.php?action=delete_resignation', { method: 'POST', data: { id } }).done(res => {
                    if (res.success) {
                        EModal.toast({ type: 'success', title: 'Dihapus', message: res.message });
                        this.loadResignationsList();
                    }
                });
            }
        });
    },

    exportResignationsToExcel() {
        const loader = EModal.loading('Menyiapkan ekspor data...');
        const params = `action=resignations&page=1&per_page=100&alasan=${encodeURIComponent(this.resignAlasan || '')}&search=${encodeURIComponent(this.resignSearch || '')}`;
        App.api(`api/students.php?${params}`).done(res => {
            EModal.close(loader);
            const items = res.data?.data || [];
            if (!res.success || !items.length) {
                EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data untuk diekspor.' });
                return;
            }
            this.loadSheetJS(() => {
                const headers = ['No', 'NIS', 'NISN', 'Nama Siswa', 'L/P', 'Kelas Terakhir', 'Tahun Ajaran', 'Alasan', 'Keterangan', 'Tanggal Keluar', 'Dihapus Oleh'];
                const rows = items.map((s, idx) => [
                    idx + 1, s.nis || '', s.nisn || '', s.nama || '', s.jenis_kelamin || '',
                    s.kelas || '', s.tahun_ajaran_label || '', s.alasan || '', s.keterangan || '',
                    s.tanggal_keluar || '', s.deleted_by_name || ''
                ]);
                const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
                ws['!cols'] = headers.map(() => ({ wch: 18 }));
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, 'Pengunduran Diri');
                XLSX.writeFile(wb, `Pengunduran-Diri-Siswa-${Date.now()}.xlsx`);
            });
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal mengekspor data.' });
        });
    },

    showStudentImportExcel() {
        this.studentImportData = [];
        const modal = `
        <div class="admin-form-modal show" id="studentImportModal" onclick="if(event.target===this)Admin.closeFormModal('studentImportModal')">
            <div class="admin-form-panel">
                <div class="panel-header"><h3>Import Siswa dari Excel</h3>
                    <button class="panel-close" onclick="Admin.closeFormModal('studentImportModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                </div>
                <div class="panel-body">
                    <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">Format Excel: <strong>No, NIS, NISN, Nama, Email, Tempat Lahir, Jenis Kelamin, Tanggal Lahir, Kelas</strong>. Gunakan template agar konsisten.</p>
                    <div class="form-group"><label class="form-label">Tahun Ajaran</label><select class="form-select" id="studentImportYear"></select></div>
                    <button type="button" class="btn btn-ghost btn-sm" style="margin-bottom:12px" onclick="Admin.downloadStudentImportTemplate()">Download Template Excel</button>
                    <div class="drop-zone" id="studentExcelDropZone" onclick="document.getElementById('studentExcelFile').click()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <p>Klik atau drag file Excel di sini</p>
                        <p style="font-size:11px;color:var(--text-muted);margin-top:4px;">.xlsx, .xls</p>
                    </div>
                    <input type="file" id="studentExcelFile" accept=".xlsx,.xls" style="display:none" onchange="Admin.handleStudentExcelFile(this)">
                    <div id="studentExcelName" class="mt-sm text-muted" style="font-size:13px"></div>
                    <div id="studentImportPreview" class="mt-sm text-muted" style="font-size:13px"></div>
                </div>
                <div class="panel-footer">
                    <button class="btn btn-ghost" onclick="Admin.closeFormModal('studentImportModal')">Batal</button>
                    <button class="btn btn-primary" id="importStudentBtn" onclick="Admin.importStudentExcel()"><span class="btn-text">Import</span></button>
                </div>
            </div>
        </div>`;
        $('body').append(modal);
        this.loadAcademicYearOptions('#studentImportYear', this.studentsAcademicYearId || (App.state.academicYear?.id || ''));

        const dz = document.getElementById('studentExcelDropZone');
        dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('dragover'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
        dz.addEventListener('drop', e => {
            e.preventDefault();
            dz.classList.remove('dragover');
            if (e.dataTransfer.files.length) Admin.handleStudentExcelFile({ files: e.dataTransfer.files });
        });
    },

    downloadStudentImportTemplate() {
        this.loadSheetJS(() => {
            const headers = ['No', 'NIS', 'NISN', 'Nama', 'Email', 'Tempat Lahir', 'Jenis Kelamin', 'Tanggal Lahir', 'Kelas'];
            const sample = ['1', '12345', '0012345678', 'Ahmad Fikri', 'ahmad.fikri@email.com', 'Surabaya', 'L', '2008-05-12', 'XII IPA 1'];
            const ws = XLSX.utils.aoa_to_sheet([headers, sample]);
            ws['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 16 }, { wch: 28 }, { wch: 28 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Template Siswa');
            XLSX.writeFile(wb, 'Template-Import-Siswa.xlsx');
        }, () => {
            EModal.toast({type:'error', title:'Gagal', message:'Tidak bisa memuat modul Excel.'});
        });
    },

    handleStudentExcelFile(input) {
        const file = input.files[0];
        if (!file) {
            return;
        }
        $('#studentExcelName').text(file.name || '');
        this.loadSheetJS(() => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const wb = XLSX.read(e.target.result, { type: 'binary' });
                    const ws = wb.Sheets[wb.SheetNames[0]];
                    const headers = ['no_urut', 'nis', 'nisn', 'nama', 'email', 'tempat_lahir', 'jenis_kelamin', 'tanggal_lahir', 'kelas'];
                    const data = XLSX.utils.sheet_to_json(ws, { header: headers, raw: false, defval: '' });
                    data.shift();
                    this.studentImportData = data.filter(row => Object.values(row).some(v => String(v ?? '').trim() !== ''));
                    $('#studentImportPreview').html(`<span class="text-success"><strong>${this.studentImportData.length}</strong> data siswa siap diimport.</span>`);
                } catch (err) {
                    this.studentImportData = [];
                    $('#studentImportPreview').html('<span class="text-danger">Gagal membaca file Excel.</span>');
                    EModal.toast({ type: 'error', title: 'Gagal', message: 'Format file Excel tidak valid.' });
                }
            };
            reader.readAsBinaryString(file);
        }, () => {
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat modul Excel.' });
        });
    },

    importStudentExcel() {
        if (!this.studentImportData.length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih file Excel terlebih dahulu.' });
            return;
        }
        const btn = document.getElementById('importStudentBtn');
        const payload = {
            academic_year_id: $('#studentImportYear').val(),
            students: this.studentImportData
        };

        EModal.btnLoading(btn, true);
        App.api('api/students.php?action=import', { method: 'POST', data: payload }).done(res => {
            this.closeFormModal('studentImportModal');
            const errors = res.data?.errors?.length ? '<br><br>' + res.data.errors.slice(0, 8).map(App.escapeHtml).join('<br>') : '';
            EModal.info({ type: res.data?.failed > 0 ? 'warning' : 'success', title: 'Import Selesai', message: res.message + errors });
            this.loadStudentsTable();
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error' });
        }).always(() => EModal.btnLoading(btn, false));
    },

    exportUsersToExcel() {
        const type = this.usersType;
        const loader = EModal.loading(`Menyiapkan data ${type === 'gurus' ? 'guru' : 'user'}...`);
        const extraRole = type === 'gurus' ? '&role=guru' : '&exclude_guru=1';
        
        App.api(`api/users.php?action=list&per_page=9999${extraRole}`).done(res => {
            EModal.close(loader);
            if (!res.success || !res.data?.data?.length) {
                EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data untuk diekspor.' });
                return;
            }

            this.loadSheetJS(() => {
                const isGuru = type === 'gurus';
                const headers = isGuru
                    ? ['Username', 'NIK', 'Email', 'Email Akun Belajar', 'Nama', 'Jenis Kelamin', 'Tempat Lahir', 'Tgl Lahir', 'Tupoksi', 'Kategori PTK', 'Jabatan', 'Mata Pelajaran', 'Jenis Kepegawaian', 'Pendidikan Terakhir', 'Sertifikasi', 'TMT', 'Password']
                    : ['Username', 'Password', 'Nama Lengkap', 'Role'];
                
                const data = res.data.data.map(u => {
                    if (isGuru) {
                        return [
                            u.username || '',
                            u.nik || '',
                            u.email || '',
                            u.email_belajar || '',
                            u.nama_lengkap || '',
                            u.jenis_kelamin || '',
                            u.tempat_lahir || '',
                            u.tgl_lahir || '',
                            u.tupoksi || '',
                            u.kategori_ptk_resolved || u.kategori_ptk || '',
                            u.jabatan || '',
                            u.mapel || '',
                            u.status_guru || '',
                            u.ijazah_terakhir || '',
                            u.tpg || 'Tidak',
                            u.tmt || '',
                            '' // Password empty for export
                        ];
                    }
                    return [
                        u.username || '',
                        '', // Password empty
                        u.nama_lengkap || '',
                        u.role || 'user'
                    ];
                });

                const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
                ws['!cols'] = headers.map(() => ({ wch: 20 }));
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, isGuru ? 'Data PTK' : 'Data User');
                XLSX.writeFile(wb, isGuru ? `Data-PTK-${Date.now()}.xlsx` : `Data-User-${Date.now()}.xlsx`);
            });
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal mengambil data dari server.' });
        });
    },

    exportStudentsToExcel() {
        const yearId = this.studentsAcademicYearId || (App.state.academicYear?.id || '');
        if (!yearId) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih tahun ajaran terlebih dahulu.' });
            return;
        }

        const loader = EModal.loading('Menyiapkan data siswa...');
        App.api(`api/students.php?action=list&academic_year_id=${yearId}&per_page=9999`).done(res => {
            EModal.close(loader);
            if (!res.success || !res.data?.data?.length) {
                EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data siswa untuk diekspor.' });
                return;
            }

            this.loadSheetJS(() => {
                const headers = ['NIS', 'NISN', 'Nama', 'Email', 'Email Akun Belajar', 'Tempat Lahir', 'Jenis Kelamin', 'Tanggal Lahir', 'Kelas'];
                const data = res.data.data.map(s => [
                    s.nis || '',
                    s.nisn || '',
                    s.nama || '',
                    s.email || '',
                    s.email_belajar || '',
                    s.tempat_lahir || '',
                    s.jenis_kelamin || '',
                    s.tanggal_lahir || '',
                    s.kelas || ''
                ]);

                const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
                ws['!cols'] = [{ wch: 14 }, { wch: 16 }, { wch: 28 }, { wch: 28 }, { wch: 30 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
                XLSX.writeFile(wb, `Data-Siswa-${Date.now()}.xlsx`);
            });
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal mengambil data siswa.' });
        });
    },

    // ==================== ACADEMIC YEAR SECTION ====================
    renderAcademicYears() {
        $('#adminContent').html(`
            <div class="admin-card">
                <div class="admin-card-header">
                    <div>
                        <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-5"/></svg> Tahun Ajaran</h3>
                        <p class="admin-subtitle">Tahun ajaran aktif menjadi konteks bersama untuk semua modul eportal.</p>
                    </div>
                    <button class="btn btn-primary btn-sm" onclick="Admin.showAcademicYearForm()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Tambah Tahun Ajaran</button>
                </div>
                <div class="admin-card-body" id="academicYearsWrapper"><div class="skeleton" style="height:220px;border-radius:8px"></div></div>
            </div>`);
        this.loadAcademicYears();
    },

    loadAcademicYears() {
        App.api('api/academic_years.php?action=list').done(res => {
            if (!res.success || !res.data.length) {
                $('#academicYearsWrapper').html('<div class="empty-state"><h3>Belum Ada Tahun Ajaran</h3><p>Tambahkan tahun ajaran dan aktifkan salah satunya.</p></div>');
                return;
            }
            const rows = res.data.map(y => `
                <tr>
                    <td><strong>${App.escapeHtml(y.tahun_ajaran)}</strong></td>
                    <td>Semester ${App.escapeHtml(y.semester)}</td>
                    <td>${App.escapeHtml(y.tanggal_mulai || '-')} s.d. ${App.escapeHtml(y.tanggal_selesai || '-')}</td>
                    <td><span class="badge ${y.is_active == 1 ? 'badge-success' : 'badge-warning'}">${y.is_active == 1 ? 'Aktif' : 'Nonaktif'}</span></td>
                    <td><div class="actions">
                        ${y.is_active == 1 ? '' : `<button class="btn-icon" title="Aktifkan" onclick="Admin.activateAcademicYear(${y.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg></button>`}
                        <button class="btn-icon" title="Edit" onclick="Admin.showAcademicYearForm(${y.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        ${y.is_active == 1 ? '' : `<button class="btn-icon danger" title="Hapus" onclick="Admin.deleteAcademicYear(${y.id},'${App.escapeHtml(y.tahun_ajaran)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>`}
                    </div></td>
                </tr>`).join('');
            $('#academicYearsWrapper').html(`<table class="data-table"><thead><tr><th>Tahun Ajaran</th><th>Semester</th><th>Periode</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
        });
    },

    showAcademicYearForm(id = null) {
        const isEdit = id !== null;
        const modal = `
        <div class="admin-form-modal show" id="academicYearFormModal" onclick="if(event.target===this)Admin.closeFormModal('academicYearFormModal')">
            <div class="admin-form-panel">
                <div class="panel-header"><h3>${isEdit ? 'Edit' : 'Tambah'} Tahun Ajaran</h3><button class="panel-close" onclick="Admin.closeFormModal('academicYearFormModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
                <div class="panel-body">
                    <input type="hidden" id="yearId" value="${id || ''}">
                    <div class="form-group"><label class="form-label">Tahun Ajaran</label><input class="form-input" id="yearLabel" placeholder="2025/2026"></div>
                    <div class="form-group"><label class="form-label">Semester</label><select class="form-select" id="yearSemester"><option value="1">Semester 1</option><option value="2">Semester 2</option></select></div>
                    <div class="form-row">
                        <div class="form-group"><label class="form-label">Tanggal Mulai</label><input type="date" class="form-input" id="yearStart"></div>
                        <div class="form-group"><label class="form-label">Tanggal Selesai</label><input type="date" class="form-input" id="yearEnd"></div>
                    </div>
                    <div class="form-group"><label class="form-label">Status</label><select class="form-select" id="yearActive"><option value="0">Nonaktif</option><option value="1">Aktifkan sebagai tahun ajaran global</option></select></div>
                </div>
                <div class="panel-footer"><button class="btn btn-ghost" onclick="Admin.closeFormModal('academicYearFormModal')">Batal</button><button class="btn btn-primary" id="saveYearBtn" onclick="Admin.saveAcademicYear()"><span class="btn-text">Simpan</span></button></div>
            </div>
        </div>`;
        $('body').append(modal);
        if (isEdit) {
            App.api(`api/academic_years.php?action=get&id=${id}`).done(res => {
                if (res.success) {
                    const y = res.data;
                    $('#yearLabel').val(y.tahun_ajaran);
                    $('#yearSemester').val(y.semester);
                    $('#yearStart').val(y.tanggal_mulai);
                    $('#yearEnd').val(y.tanggal_selesai);
                    $('#yearActive').val(y.is_active);
                }
            });
        }
    },

    saveAcademicYear() {
        const id = $('#yearId').val();
        const btn = document.getElementById('saveYearBtn');
        const data = {
            tahun_ajaran: $('#yearLabel').val().trim(),
            semester: $('#yearSemester').val(),
            tanggal_mulai: $('#yearStart').val(),
            tanggal_selesai: $('#yearEnd').val(),
            is_active: parseInt($('#yearActive').val())
        };
        if (id) data.id = parseInt(id);
        if (!/^\d{4}\/\d{4}$/.test(data.tahun_ajaran)) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Format tahun ajaran harus seperti 2025/2026.' });
            return;
        }
        EModal.btnLoading(btn, true);
        App.api(`api/academic_years.php?action=${id ? 'update' : 'create'}`, { method: 'POST', data }).done(res => {
            this.closeFormModal('academicYearFormModal');
            EModal.info({ type: 'success', title: 'Berhasil!', message: res.message });
            this.refreshActiveYearState().always(() => this.loadAcademicYears());
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error' });
        }).always(() => EModal.btnLoading(btn, false));
    },

    activateAcademicYear(id) {
        const loader = EModal.loading('Mengaktifkan tahun ajaran...');
        App.api('api/academic_years.php?action=activate', { method: 'POST', data: { id } }).done(res => {
            EModal.close(loader);
            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
            this.refreshActiveYearState().always(() => this.loadAcademicYears());
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error' });
        });
    },

    deleteAcademicYear(id, label) {
        EModal.confirm({
            title: 'Hapus Tahun Ajaran',
            message: `Yakin hapus tahun ajaran <strong>${label}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus...');
                App.api('api/academic_years.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.info({ type: 'success', title: 'Dihapus!', message: res.message });
                    this.loadAcademicYears();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error' });
                });
            }
        });
    },

    loadAcademicYearOptions(selector, selected = '') {
        return App.api('api/academic_years.php?action=list').done(res => {
            const $el = $(selector);
            $el.empty();
            if (selector === '#studentYearFilter') {
                $el.append('<option value="">Tahun aktif</option>');
            }
            if (res.success && res.data.length) {
                res.data.forEach(y => {
                    const active = y.is_active == 1 ? ' (Aktif)' : '';
                    $el.append(`<option value="${y.id}">${App.escapeHtml(y.tahun_ajaran)} - Semester ${App.escapeHtml(y.semester)}${active}</option>`);
                });
                if (selected) $el.val(selected);
            } else {
                $el.append('<option value="">Belum ada tahun ajaran</option>');
            }
        });
    },

    refreshActiveYearState() {
        return App.api('api/academic_years.php?action=active').done(res => {
            if (res.success) {
                App.state.academicYear = res.data;
                localStorage.setItem('eportal_academic_year', JSON.stringify(res.data));
            }
        });
    },

    // ==================== MODULES SECTION ====================
    renderModules() {
        $('#adminContent').html(`
            <div class="admin-card">
                <div class="admin-card-header">
                    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 8v8M8 12h8"/></svg> Kelola Modul</h3>
                    <button class="btn btn-primary btn-sm" onclick="Admin.showModuleForm()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Tambah Modul</button>
                </div>
                <div class="admin-card-body" id="modulesTableWrapper"><div class="skeleton" style="height:200px;border-radius:8px"></div></div>
            </div>`);
        this.loadModulesTable();
    },

    loadModulesTable() {
        App.api('api/modules.php?action=list_all').done(res => {
            if (!res.success || !res.data.length) {
                $('#modulesTableWrapper').html('<div class="empty-state"><h3>Belum Ada Modul</h3><p>Tambahkan modul untuk dashboard.</p></div>');
                return;
            }
            const rows = res.data.map(m => {
                const cleanImg = m.icon_image ? String(m.icon_image).replace(/^[\\\/]+/, '').replace(/\\/g, '/') : '';
                const iconEl = cleanImg
                    ? `<img src="${App.baseUrl}${App.escapeHtml(cleanImg)}" alt="${App.escapeHtml(m.nama_modul)}" style="width:24px;height:24px;object-fit:contain;border-radius:4px;">`
                    : (m.icon_svg || '').replace(/width="\d+"/g,'width="18"').replace(/height="\d+"/g,'height="18"');
                return `
                <tr>
                    <td><div class="d-flex gap-sm" style="align-items:center"><div style="width:36px;height:36px;border-radius:8px;background:${m.color}15;color:${m.color};display:flex;align-items:center;justify-content:center;overflow:hidden;">${iconEl}</div><strong style="font-size:13px">${App.escapeHtml(m.nama_modul)}</strong></div></td>
                    <td style="font-size:12px">${App.escapeHtml(m.slug)}</td>
                    <td><span class="badge ${m.status==1?'badge-success':'badge-danger'}">${m.status==1?'Aktif':'Nonaktif'}</span></td>
                    <td><div class="actions">
                        <button class="btn-icon" title="Edit" onclick='Admin.showModuleForm(${JSON.stringify(m).replace(/'/g,"&#39;")})'><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        <button class="btn-icon danger" title="Hapus" onclick="Admin.deleteModule(${m.id},'${App.escapeHtml(m.nama_modul)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                    </div></td>
                </tr>`;
            }).join('');
            $('#modulesTableWrapper').html(`<table class="data-table"><thead><tr><th>Modul</th><th>Slug</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
        });
    },

    showModuleForm(mod = null) {
        const isEdit = mod !== null;
        const m = mod || {};
        const modal = `
        <div class="admin-form-modal show" id="moduleFormModal" onclick="if(event.target===this)Admin.closeFormModal('moduleFormModal')">
            <div class="admin-form-panel">
                <div class="panel-header"><h3>${isEdit?'Edit':'Tambah'} Modul</h3><button class="panel-close" onclick="Admin.closeFormModal('moduleFormModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
                <div class="panel-body">
                    <div class="form-group"><label class="form-label">Nama Modul</label><input class="form-input" id="modNama" value="${App.escapeHtml(m.nama_modul||'')}"></div>
                    <div class="form-group"><label class="form-label">Slug</label><input class="form-input" id="modSlug" value="${App.escapeHtml(m.slug||'')}" ${isEdit?'readonly style="opacity:0.6"':''}></div>
                    <div class="form-group"><label class="form-label">Deskripsi</label><input class="form-input" id="modDesc" value="${App.escapeHtml(m.deskripsi||'')}"></div>
                    <div class="form-group"><label class="form-label">URL Path</label><input class="form-input" id="modUrl" value="${App.escapeHtml(m.url_path||'')}"></div>
                    <div class="form-group"><label class="form-label">Warna</label><input type="color" class="form-input" id="modColor" value="${m.color||'#1565C0'}" style="height:50px;padding:8px;cursor:pointer"></div>
                    <div class="form-group">
                        <label class="form-label">Icon Gambar (PNG / JPG / WEBP — Opsional, diprioritaskan di atas SVG)</label>
                        ${m.icon_image ? `<div id="modIconImgPreview" style="display:flex;align-items:center;gap:12px;margin-bottom:8px;padding:8px 10px;border:1px solid var(--border-color);border-radius:10px;background:#f8fafc;">
                            <img src="${App.baseUrl}${App.escapeHtml(String(m.icon_image).replace(/^[\\\/]+/,''))}" style="width:42px;height:42px;object-fit:contain;border-radius:8px;background:#fff;padding:4px;border:1px solid #e2e8f0;" alt="Icon">
                            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#b91c1c;cursor:pointer;margin:0;"><input type="checkbox" id="modRemoveIconImg" value="1"> Hapus gambar (kembali ke SVG)</label>
                        </div>` : `<div id="modIconImgPreview"></div>`}
                        <input type="file" class="form-input" id="modIconImage" accept="image/png,image/jpeg,image/webp" style="padding:10px">
                    </div>
                    <div class="form-group">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 8px;">
                            <label class="form-label" style="margin:0;">Icon SVG (Fallback)</label>
                            <select class="form-select" style="width: auto; padding: 4px 8px; font-size: 12px; height: 28px;" onchange="if(this.value)$('#modIcon').val(this.value)">
                                <option value="">Rekomendasi Icon...</option>
                                <optgroup label="Pendidikan & Akademik">
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>'>Materi / E-Learning</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>'>Jadwal (E-Schedule)</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polyline points="9 15 11 17 15 11"/></svg>'>Ujian Online (CBT)</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M15 2H9a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1z"/><path d="M9 14h6"/><path d="M9 18h6"/><path d="M9 10h6"/></svg>'>E-Rapor / Nilai</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>'>Kelulusan / Alumni</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20s-1-4 7-4 7 4 7 4"/></svg>'>Data Siswa</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h20"/><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3"/><path d="M10 21h4"/><path d="M12 16v5"/><path d="M8 8l4 4 4-4"/></svg>'>Data Guru / Kelas</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v5c0 .6-.2 1.1-.4 1.6L5.3 16.2C4.5 17.6 5 19.5 6.4 20.6c.5.3 1.1.4 1.6.4h8c1.6 0 2.9-1.3 2.9-2.9 0-.5-.1-1-.4-1.6l-4.3-6.6c-.3-.5-.4-1-.4-1.6V3"/></svg>'>Laboratorium</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>'>Perpustakaan</option>
                                </optgroup>
                                <optgroup label="Umum & Operasional">
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>'>Sarpras / Bangunan</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'>Kinerja (E-Performance)</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>'>Keuangan / SPP</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'>Website Publik / Portal</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'>Kepegawaian (HRD)</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'>Pengumuman / Berita</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>'>Penghargaan / Sertifikat</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>'>Statistik / Data</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" ry="2"/><path d="M3 8l9 6 9-6"/></svg>'>Surat Menyurat / Email</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>'>Server / Database</option>
                                    <option value='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>'>Komputer / IT</option>
                                </optgroup>
                            </select>
                        </div>
                        <textarea class="form-input" id="modIcon" rows="3" placeholder='<svg>...</svg>'>${m.icon_svg||''}</textarea>
                    </div>
                    ${isEdit?'<div class="form-group"><label class="form-label">Status</label><select class="form-select" id="modStatus"><option value="1" '+(m.status==1?'selected':'')+'>Aktif</option><option value="0" '+(m.status==0?'selected':'')+'>Nonaktif</option></select></div>':''}
                </div>
                <div class="panel-footer"><button class="btn btn-ghost" onclick="Admin.closeFormModal('moduleFormModal')">Batal</button><button class="btn btn-primary" id="saveModBtn" onclick="Admin.saveModule(${isEdit?m.id:'null'})"><span class="btn-text">Simpan</span></button></div>
            </div>
        </div>`;
        $('body').append(modal);
        if(!isEdit) $('#modNama').on('input',function(){ $('#modSlug').val($(this).val().toLowerCase().replace(/\s+/g,'-').replace(/[^a-z0-9-]/g,'')); });
    },

    saveModule(id) {
        const btn=document.getElementById('saveModBtn');
        const nama=$('#modNama').val().trim();
        const slug=$('#modSlug').val().trim();
        const iconSvg=$('#modIcon').val().trim();
        const iconFile=$('#modIconImage')[0]?.files[0];
        const removeImg=$('#modRemoveIconImg').is(':checked');
        const hasExistingImg=Boolean($('#modIconImgPreview img').length && !removeImg);
        if(!nama||(!iconSvg&&!iconFile&&!hasExistingImg)){EModal.toast({type:'warning',title:'Perhatian',message:'Nama modul dan icon (SVG atau PNG) wajib diisi.'});return;}
        const fd=new FormData();
        if(id){fd.append('id',id);fd.append('status',$('#modStatus').val());}
        fd.append('nama_modul',nama);
        fd.append('slug',slug);
        fd.append('deskripsi',$('#modDesc').val().trim());
        fd.append('url_path',$('#modUrl').val().trim());
        fd.append('color',$('#modColor').val());
        fd.append('icon_svg',iconSvg);
        if(iconFile) fd.append('icon_image',iconFile);
        if(removeImg) fd.append('remove_icon_image','1');
        EModal.btnLoading(btn,true);
        App.api(`api/modules.php?action=${id?'update':'create'}`,{method:'POST',data:fd}).done(res=>{
            if(res.success){this.closeFormModal('moduleFormModal');EModal.info({type:'success',title:'Berhasil!',message:res.message});this.loadModulesTable();}
        }).fail(xhr=>EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'})).always(()=>EModal.btnLoading(btn,false));
    },

    deleteModule(id,name) {
        EModal.confirm({title:'Hapus Modul',message:`Yakin hapus modul <strong>${name}</strong>?`,type:'danger',confirmText:'Ya, Hapus',
            onConfirm:()=>{const l=EModal.loading('Menghapus...');App.api('api/modules.php?action=delete',{method:'POST',data:{id}}).done(res=>{EModal.close(l);if(res.success){EModal.info({type:'success',title:'Dihapus!',message:res.message});this.loadModulesTable();}}).fail(xhr=>{EModal.close(l);EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'});});}
        });
    },

    // ==================== SETTINGS SECTION ====================
    renderSettings() {
        $('#adminContent').html(`<div class="admin-card"><div class="admin-card-body" id="settingsContent"><div class="skeleton" style="height:300px;border-radius:8px"></div></div></div>`);
        App.api('api/settings.php?action=get').done(res => {
            if (!res.success) return;
            const s = res.data;
            $('#settingsContent').html(`
                <div class="settings-section">
                    <h4>Identitas Sekolah</h4><p>Atur nama dan ikon sekolah yang ditampilkan di portal.</p>
                    <div class="form-group"><label class="form-label">Nama Sekolah</label><input class="form-input" id="setNamaSekolah" value="${App.escapeHtml(s.nama_sekolah?.value||'')}"></div>
                    <div class="form-group"><label class="form-label">Nama Kepala Sekolah</label><input class="form-input" id="setKepalaSekolah" value="${App.escapeHtml(s.kepala_sekolah?.value||'')}" placeholder="Nama kepala sekolah"></div>
                    <div class="form-group"><label class="form-label">Icon/Logo Sekolah</label>
                        <div class="icon-preview" id="iconPreview">${s.icon_sekolah?.value?`<img src="${App.baseUrl}${String(s.icon_sekolah.value).replace(/^[\\\/]+/,'')}" onerror="this.style.display='none'">`:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'}</div>
                        <input type="file" class="form-input" id="schoolIconFile" accept="image/*" style="padding:10px" onchange="Admin.uploadSchoolIcon()">
                    </div>
                    <div class="form-group"><label class="form-label">Kop Surat</label>
                        <div class="kop-preview" id="kopPreview">${s.kop_surat?.value?`<img src="${App.baseUrl}${String(s.kop_surat.value).replace(/^[\\\/]+/,'')}" onerror="this.style.display='none'">`:'<span>Belum ada kop surat</span>'}</div>
                        <input type="file" class="form-input" id="kopSuratFile" accept="image/*" style="padding:10px" onchange="Admin.uploadKopSurat()">
                        <p class="admin-subtitle">Kop ini menjadi kop default untuk surat di semua modul.</p>
                    </div>
                </div>
                <div class="settings-section" style="margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border-color);">
                    <h4>Aplikasi PWA (Portal)</h4><p>Atur nama aplikasi dan ikon khusus untuk masing-masing portal.</p>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 16px;">
                        <div>
                            <h5 style="margin-bottom:12px;">Portal Siswa</h5>
                            <div class="form-group"><label class="form-label">Nama Aplikasi</label><input class="form-input" id="setAppNameSiswa" value="${App.escapeHtml(s.app_name_siswa?.value||'Portal Murid E-Portal')}"></div>
                            <div class="form-group"><label class="form-label">Icon / Logo Siswa</label>
                                <div class="icon-preview" id="iconPreviewSiswa">${s.app_icon_siswa?.value?`<img src="${App.baseUrl}${String(s.app_icon_siswa.value).replace(/^[\\\/]+/,'')}" onerror="this.style.display='none'">`:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'}</div>
                                <input type="file" class="form-input" id="iconSiswaFile" accept="image/*" style="padding:10px" onchange="Admin.uploadIconSiswa()">
                            </div>
                        </div>
                        <div>
                            <h5 style="margin-bottom:12px;">Portal Guru</h5>
                            <div class="form-group"><label class="form-label">Nama Aplikasi</label><input class="form-input" id="setAppNameGuru" value="${App.escapeHtml(s.app_name_guru?.value||'Portal Guru E-Portal')}"></div>
                            <div class="form-group"><label class="form-label">Icon / Logo Guru</label>
                                <div class="icon-preview" id="iconPreviewGuru">${s.app_icon_guru?.value?`<img src="${App.baseUrl}${String(s.app_icon_guru.value).replace(/^[\\\/]+/,'')}" onerror="this.style.display='none'">`:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'}</div>
                                <input type="file" class="form-input" id="iconGuruFile" accept="image/*" style="padding:10px" onchange="Admin.uploadIconGuru()">
                            </div>
                        </div>
                    </div>
                </div>
                <div class="settings-section" id="adminPushSection" style="margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border-color);">
                    <h4>Push Notifikasi Web &amp; Pengingat Absen Background</h4>
                    <p>Notifikasi dikirim ke browser/PWA walau aplikasi ditutup, memakai nada default masing-masing perangkat.</p>
                    <div id="adminPushStatsBox" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:12px 0 16px;">
                        <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary,#f8fafc);border:1px solid var(--border-color);">
                            <div style="font-size:11px;color:var(--text-secondary);">Total Perangkat</div>
                            <div id="pushCountTotal" style="font-size:20px;font-weight:700;">-</div>
                        </div>
                        <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary,#f8fafc);border:1px solid var(--border-color);">
                            <div style="font-size:11px;color:var(--text-secondary);">Portal Guru</div>
                            <div id="pushCountGuru" style="font-size:20px;font-weight:700;">-</div>
                        </div>
                        <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary,#f8fafc);border:1px solid var(--border-color);">
                            <div style="font-size:11px;color:var(--text-secondary);">Portal Siswa</div>
                            <div id="pushCountSiswa" style="font-size:20px;font-weight:700;">-</div>
                        </div>
                        <div style="padding:10px 12px;border-radius:10px;background:var(--bg-secondary,#f8fafc);border:1px solid var(--border-color);">
                            <div style="font-size:11px;color:var(--text-secondary);">Web E-Portal</div>
                            <div id="pushCountEportal" style="font-size:20px;font-weight:700;">-</div>
                        </div>
                    </div>

                    <div class="form-group" style="display:flex;align-items:center;gap:10px;">
                        <input type="checkbox" id="setPushAbsenEnabled" checked style="width:18px;height:18px;">
                        <label for="setPushAbsenEnabled" style="margin:0;font-weight:600;cursor:pointer;">Aktifkan Pengingat Absen Otomatis Harian (Senin–Sabtu, lewati hari libur)</label>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:12px;">
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">Reminder Pagi / Masuk</label>
                            <input type="time" class="form-input" id="setPushJamMasuk" value="06:00">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">Reminder Istirahat</label>
                            <input type="time" class="form-input" id="setPushJamIstirahat" value="10:00">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">Reminder Pulang (Guru)</label>
                            <input type="time" class="form-input" id="setPushJamPulang" value="12:45">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label class="form-label">Reminder Pulang (Siswa)</label>
                            <input type="time" class="form-input" id="setPushJamPulangSiswa" value="14:45">
                        </div>
                    </div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
                        <button type="button" class="btn btn-outline" id="btnSavePushSettings" onclick="Admin.savePushSettings()">Simpan Jadwal Push</button>
                        <small style="color:var(--text-secondary);">Auto-terkirim 1x per sesi/hari (Pagi, Istirahat, Pulang), otomatis melewati hari Minggu, libur, dan yang sudah scan.</small>
                    </div>
                    <div id="adminPushDispatchLogs" style="margin-bottom:16px;font-size:12px;color:var(--text-secondary);"></div>

                    <div style="padding:14px;border-radius:12px;background:var(--bg-secondary,#f8fafc);border:1px solid var(--border-color);">
                        <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">Kirim Pengingat Absen Manual / Tes Broadcast</div>
                        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:10px;">
                            <div class="form-group" style="margin-bottom:0;">
                                <label class="form-label">Target Portal</label>
                                <select class="form-input" id="pushBroadcastPortal">
                                    <option value="all">Semua Portal (Guru, Siswa, E-Portal)</option>
                                    <option value="guru">Portal Guru</option>
                                    <option value="siswa">Portal Siswa</option>
                                    <option value="eportal">Web E-Portal</option>
                                </select>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label class="form-label">Sesi Pengingat</label>
                                <select class="form-input" id="pushBroadcastSesi">
                                    <option value="masuk">Pengingat Absen Masuk</option>
                                    <option value="istirahat">Pengingat Absen Istirahat</option>
                                    <option value="pulang">Pengingat Absen Pulang</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-group" style="margin-bottom:10px;">
                            <label class="form-label">Pesan Tambahan (Opsional)</label>
                            <input type="text" class="form-input" id="pushBroadcastBody" placeholder="Kosongkan untuk memakai pesan pengingat absen default">
                        </div>
                        <button type="button" class="btn btn-primary btn-sm" id="btnBroadcastPush" onclick="Admin.broadcastPushReminder()">Kirim Pengingat Absen Sekarang</button>
                    </div>
                </div>
                <div class="settings-section" style="margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border-color);">
                    <h4>Keamanan Akun</h4>
                    <p>Ubah password untuk akun superadmin Anda.</p>
                    <div class="form-group"><label class="form-label">Password Lama</label><input type="password" class="form-input" id="setOldPassword" placeholder="Masukkan password lama"></div>
                    <div class="form-group"><label class="form-label">Password Baru</label><input type="password" class="form-input" id="setNewPassword" placeholder="Minimal 5 karakter"></div>
                    <button class="btn btn-outline" id="btnUpdateSuperadminPassword" onclick="Admin.updateSuperadminPassword()">Update Password</button>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:24px;padding-top:24px;border-top:1px solid var(--border-color);">
                    <button class="btn btn-ghost btn-sm" onclick="Admin.goTo('reset-data')" style="color:var(--danger)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16" style="margin-right:6px"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                        Reset Data Sistem
                    </button>
                    <button class="btn btn-primary" id="saveSettingsBtn" onclick="Admin.saveSettings()"><span class="btn-text">Simpan Pengaturan</span></button>
                </div>
            `);
            this.loadPushStats();
        });
    },

    loadPushStats() {
        App.api('api/push.php?action=stats').done(res => {
            if (!res.success || !res.data) return;
            const c = res.data.counts || {};
            $('#pushCountTotal').text(c.total ?? 0);
            $('#pushCountGuru').text(c.guru ?? 0);
            $('#pushCountSiswa').text(c.siswa ?? 0);
            $('#pushCountEportal').text(c.eportal ?? 0);

            const st = res.data.settings || {};
            $('#setPushAbsenEnabled').prop('checked', String(st.push_absen_enabled ?? '1') !== '0');
            if (st.push_absen_jam_masuk) $('#setPushJamMasuk').val(st.push_absen_jam_masuk);
            if (st.push_absen_jam_istirahat) $('#setPushJamIstirahat').val(st.push_absen_jam_istirahat);
            if (st.push_absen_jam_pulang) $('#setPushJamPulang').val(st.push_absen_jam_pulang);
            if (st.push_absen_jam_pulang_siswa) $('#setPushJamPulangSiswa').val(st.push_absen_jam_pulang_siswa);

            const logs = res.data.logs || [];
            if (logs.length) {
                const items = logs.slice(0, 6).map(l =>
                    `<span style="display:inline-block;margin:2px 6px 2px 0;padding:3px 8px;border-radius:6px;background:#f1f5f9;border:1px solid #e2e8f0;">${App.escapeHtml(l.tanggal)} &bull; <b>${App.escapeHtml(l.portal)}</b> (${App.escapeHtml(l.reminder_key)}): ${Number(l.sent_count)} terkirim</span>`
                ).join('');
                $('#adminPushDispatchLogs').html(`<div style="font-weight:600;margin-bottom:4px;color:var(--text-primary);">Riwayat Auto-Kirim Terakhir:</div>${items}`);
            } else {
                $('#adminPushDispatchLogs').html('<span style="color:var(--text-secondary);">Belum ada riwayat auto-kirim terjadwal.</span>');
            }
        });
    },

    savePushSettings() {
        const btn = document.getElementById('btnSavePushSettings');
        EModal.btnLoading(btn, true);
        const data = {
            push_absen_enabled: $('#setPushAbsenEnabled').is(':checked') ? '1' : '0',
            push_absen_jam_masuk: $('#setPushJamMasuk').val() || '06:00',
            push_absen_jam_istirahat: $('#setPushJamIstirahat').val() || '10:00',
            push_absen_jam_pulang: $('#setPushJamPulang').val() || '12:45',
            push_absen_jam_pulang_siswa: $('#setPushJamPulangSiswa').val() || '14:45'
        };
        App.api('api/push.php?action=save_settings', { method: 'POST', data })
            .done(res => {
                if (res.success) {
                    EModal.toast({ type: 'success', title: 'Tersimpan', message: res.message || 'Jadwal push disimpan.' });
                }
            })
            .fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan pengaturan push.' }))
            .always(() => EModal.btnLoading(btn, false));
    },

    broadcastPushReminder() {
        const btn = document.getElementById('btnBroadcastPush');
        EModal.btnLoading(btn, true);
        const data = {
            portal: $('#pushBroadcastPortal').val() || 'all',
            sesi: $('#pushBroadcastSesi').val() || 'masuk',
            body: $('#pushBroadcastBody').val().trim()
        };
        App.api('api/push.php?action=broadcast_reminder', { method: 'POST', data })
            .done(res => {
                EModal.info({ type: 'success', title: 'Broadcast Push', message: res.message || 'Pengingat dikirim.' });
                this.loadPushStats();
            })
            .fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mengirim broadcast.' }))
            .always(() => EModal.btnLoading(btn, false));
    },

    // ==================== PUSAT NOTIFIKASI SECTION ====================
    _notifCenter: {
        loaded: false,
        tupoksiList: [],
        gurus: [],
        kelasList: [],
        students: [],
        counts: { guru: 0, siswa: 0, total: 0, push_guru_users: 0, push_siswa_users: 0 },
        targetGroup: 'all',     // 'all' | 'guru' | 'siswa'
        targetMode: 'all',      // 'all' | 'tupoksi' | 'kelas' | 'individual'
        selectedTupoksi: new Set(),
        selectedGuruIds: new Set(),
        selectedKelas: new Set(),
        selectedStudentIds: new Set(),
        guruQuery: '',
        studentQuery: '',
        studentKelasFilter: ''
    },

    renderNotificationCenter() {
        const nc = this._notifCenter;
        nc.targetGroup = 'all';
        nc.targetMode = 'all';
        nc.selectedTupoksi = new Set();
        nc.selectedGuruIds = new Set();
        nc.selectedKelas = new Set();
        nc.selectedStudentIds = new Set();
        nc.guruQuery = '';
        nc.studentQuery = '';
        nc.studentKelasFilter = '';

        $('#adminContent').html(`
            <div class="admin-card" style="margin-bottom:24px;">
                <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <div>
                        <h3 class="card-title">📢 Pusat Notifikasi (Popup Modal &amp; Push Background)</h3>
                        <p class="text-muted" style="font-size:0.86rem;margin-top:2px;">Kirim pemberitahuan berupa Popup Modal di dalam portal dan/atau Push Notifikasi perangkat beserta tautan tujuan.</p>
                    </div>
                    <div id="notifPushBadgeSummary" style="font-size:12px;color:var(--text-secondary);background:var(--bg-secondary,#f8fafc);border:1px solid var(--border-color);padding:6px 12px;border-radius:999px;">
                        Memuat statistik penerima...
                    </div>
                </div>
                <div class="card-body">
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px;align-items:start;">
                        <!-- KOLOM KIRI: KONTEN & JENIS NOTIFIKASI -->
                        <div>
                            <div class="form-group">
                                <label class="form-label">1. Pilih Jenis Notifikasi</label>
                                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                                    <label style="display:flex;align-items:flex-start;gap:10px;padding:12px;border:1.5px solid var(--border-color);border-radius:12px;cursor:pointer;background:var(--bg-secondary,#f8fafc);">
                                        <input type="checkbox" id="notifSendModal" checked style="width:18px;height:18px;margin-top:2px;flex-shrink:0;">
                                        <span>
                                            <strong style="display:block;font-size:13.5px;color:var(--text-primary);">Popup Modal</strong>
                                            <small style="color:var(--text-secondary);font-size:11.5px;line-height:1.35;display:block;">Muncul langsung di layar saat penerima membuka portal.</small>
                                        </span>
                                    </label>
                                    <label style="display:flex;align-items:flex-start;gap:10px;padding:12px;border:1.5px solid var(--border-color);border-radius:12px;cursor:pointer;background:var(--bg-secondary,#f8fafc);">
                                        <input type="checkbox" id="notifSendPush" checked style="width:18px;height:18px;margin-top:2px;flex-shrink:0;">
                                        <span>
                                            <strong style="display:block;font-size:13.5px;color:var(--text-primary);">Push Notifikasi</strong>
                                            <small style="color:var(--text-secondary);font-size:11.5px;line-height:1.35;display:block;">Muncul walau app ditutup (nada default perangkat).</small>
                                        </span>
                                    </label>
                                </div>
                            </div>

                            <div class="form-group">
                                <label class="form-label">2. Judul Notifikasi <span style="color:var(--danger)">*</span></label>
                                <input type="text" class="form-input" id="notifTitle" maxlength="200" placeholder="Contoh: Undangan Rapat Dinas / Pengumuman Ujian">
                            </div>

                            <div class="form-group">
                                <label class="form-label">3. Keterangan / Isi Pesan <span style="color:var(--danger)">*</span></label>
                                <textarea class="form-input" id="notifMessage" rows="4" placeholder="Tulis keterangan lengkap notifikasi di sini..."></textarea>
                            </div>

                            <div style="display:grid;grid-template-columns:2fr 1fr;gap:12px;">
                                <div class="form-group">
                                    <label class="form-label">4. Masukkan Link (Opsional)</label>
                                    <input type="text" class="form-input" id="notifLinkUrl" placeholder="https://... atau /guru/#/jurnal">
                                </div>
                                <div class="form-group">
                                    <label class="form-label">Label Tombol</label>
                                    <input type="text" class="form-input" id="notifLinkLabel" maxlength="60" placeholder="Buka Tautan">
                                </div>
                            </div>
                        </div>

                        <!-- KOLOM KANAN: TARGET PENERIMA -->
                        <div>
                            <div class="form-group">
                                <label class="form-label">5. Target Penerima Notifikasi</label>
                                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;" id="notifTargetGroupTabs">
                                    <button type="button" class="btn btn-primary btn-sm" data-tgroup="all" onclick="Admin.setNotifTargetGroup('all')">Semua (Guru &amp; Siswa)</button>
                                    <button type="button" class="btn btn-outline btn-sm" data-tgroup="guru" onclick="Admin.setNotifTargetGroup('guru')">Guru / PTK</button>
                                    <button type="button" class="btn btn-outline btn-sm" data-tgroup="siswa" onclick="Admin.setNotifTargetGroup('siswa')">Siswa</button>
                                </div>

                                <div id="notifTargetSubModes" style="margin-bottom:12px;"></div>
                                <div id="notifTargetDetailBox" style="border:1px solid var(--border-color);border-radius:12px;padding:12px;background:var(--bg-secondary,#f8fafc);min-height:170px;">
                                    <div style="color:var(--text-secondary);font-size:13px;">Memuat data guru dan siswa...</div>
                                </div>
                            </div>

                            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:8px;">
                                <div id="notifTargetCountPreview" style="font-size:13px;font-weight:600;color:var(--text-primary);">Target: - penerima</div>
                                <button type="button" class="btn btn-primary" id="btnSendNotifCampaign" onclick="Admin.sendNotificationCampaign()">
                                    <span class="btn-text">🚀 Kirim Notifikasi Sekarang</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="admin-card" style="margin-bottom:24px;">
                <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
                    <div>
                        <h3 class="card-title">⚙️ Jenis Notifikasi Default (Otomatis &amp; Terjadwal WIB)</h3>
                        <p class="text-muted" style="font-size:0.86rem;margin-top:2px;">Centang jenis notifikasi yang ingin diaktifkan secara otomatis di seluruh modul, Portal Guru &amp; Portal Siswa.</p>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="Admin.loadDefaultNotifRules()">Muat Ulang</button>
                        <button type="button" class="btn btn-primary btn-sm" id="btnSaveDefaultNotifRules" onclick="Admin.saveDefaultNotifRules(false)">
                            <span class="btn-text">💾 Simpan Pengaturan</span>
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    <div id="defaultNotifRulesContainer"><div class="skeleton" style="height:140px;border-radius:10px;"></div></div>
                </div>
            </div>

            <div class="admin-card">
                <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;">
                    <h3 class="card-title">📋 Riwayat Pusat Notifikasi</h3>
                    <button type="button" class="btn btn-outline btn-sm" onclick="Admin.loadNotificationCampaigns()">Muat Ulang</button>
                </div>
                <div class="card-body">
                    <div id="notifCampaignHistory"><div class="skeleton" style="height:90px;border-radius:10px;"></div></div>
                </div>
            </div>
        `);

        this.loadDefaultNotifRules();
        this.loadNotificationCenterData();
        this.loadNotificationCampaigns();
    },

    _defaultNotifState: { rules: [], config: {} },

    loadDefaultNotifRules() {
        App.api('api/notifications.php?action=default_rules').done(res => {
            if (!res.success || !res.data) return;
            this._defaultNotifState = res.data;
            this.renderDefaultNotifRules();
        }).fail(() => {
            $('#defaultNotifRulesContainer').html('<div style="color:var(--danger);font-size:13px;">Gagal memuat konfigurasi jenis notifikasi default.</div>');
        });
    },

    renderDefaultNotifRules() {
        const st = this._defaultNotifState || {};
        const rules = st.rules || [];
        const cfg = st.config || {};
        const sholatToday = cfg.sholat_schedule_today || { dzuhur: '11:45', ashar: '15:05', dzuhur_label: 'Sholat Dzuhur' };
        const scheduled = rules.filter(r => r.category === 'scheduled');
        const workflow = rules.filter(r => r.category === 'workflow');

        const renderRuleCard = (r) => {
            const checked = r.enabled ? 'checked' : '';
            const statusPill = r.enabled
                ? '<span class="badge badge-success" style="font-size:10.5px;">Aktif</span>'
                : '<span class="badge badge-secondary" style="font-size:10.5px;">Nonaktif</span>';

            let extraControls = '';
            if (r.key === 'sholat_wib') {
                const isManual = cfg.sholat_mode === 'manual';
                extraControls = `
                    <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border-color);font-size:11.5px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;" onclick="event.stopPropagation()">
                        <select id="notifSholatMode" class="form-select" style="width:auto;height:30px;padding:2px 8px;font-size:11.5px;" onchange="$('#notifSholatManualTimes').toggle(this.value==='manual')">
                            <option value="auto" ${!isManual ? 'selected' : ''}>Otomatis WIB (${App.escapeHtml(sholatToday.dzuhur_label)}: ${App.escapeHtml(sholatToday.dzuhur)} • Ashar: ${App.escapeHtml(sholatToday.ashar)})</option>
                            <option value="manual" ${isManual ? 'selected' : ''}>Atur Jam Manual (WIB)</option>
                        </select>
                        <span id="notifSholatManualTimes" style="display:${isManual ? 'inline-flex' : 'none'};gap:6px;align-items:center;">
                            Dzuhur: <input type="time" id="notifSholatDzuhur" class="form-input" value="${App.escapeHtml(cfg.sholat_dzuhur || sholatToday.dzuhur)}" style="width:105px;height:28px;padding:2px 6px;font-size:11.5px;">
                            Ashar: <input type="time" id="notifSholatAshar" class="form-input" value="${App.escapeHtml(cfg.sholat_ashar || sholatToday.ashar)}" style="width:105px;height:28px;padding:2px 6px;font-size:11.5px;">
                        </span>
                    </div>
                `;
            } else if (r.key === 'eperformance') {
                extraControls = `
                    <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border-color);font-size:11.5px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;" onclick="event.stopPropagation()">
                        <span>Jam mulai pengingat harian:</span>
                        <input type="time" id="notifEperfJam" class="form-input" value="${App.escapeHtml(cfg.eperf_jam || '08:00')}" style="width:105px;height:28px;padding:2px 6px;font-size:11.5px;"> WIB
                    </div>
                `;
            }

            const runBtn = r.category === 'scheduled'
                ? `<button type="button" class="btn btn-outline btn-xs" onclick="event.preventDefault();event.stopPropagation();Admin.runScheduledNotifRule('${r.key}', this)" style="padding:3px 9px;font-size:11px;white-space:nowrap;" title="Jalankan pengingat ini sekarang">▶ Jalankan</button>`
                : '';

            return `
                <label style="display:flex;align-items:flex-start;gap:11px;padding:12px 14px;border:1.5px solid ${r.enabled ? '#bfdbfe' : 'var(--border-color)'};border-radius:12px;cursor:pointer;background:${r.enabled ? '#f8faff' : '#f8fafc'};transition:all .15s;">
                    <input type="checkbox" class="notif-default-rule-cb" data-rule-key="${r.key}" ${checked} onchange="Admin.onDefaultNotifRuleToggle()" style="width:18px;height:18px;margin-top:2px;flex-shrink:0;cursor:pointer;">
                    <div style="flex:1;min-width:0;">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:13px;color:var(--text-primary);">${App.escapeHtml(r.title)}</strong>
                            <div style="display:flex;align-items:center;gap:6px;">
                                <span class="badge badge-info" style="font-size:10px;">${App.escapeHtml(r.targets)}</span>
                                ${statusPill}
                                ${runBtn}
                            </div>
                        </div>
                        <small style="display:block;color:var(--text-secondary);font-size:11.5px;line-height:1.4;margin-top:3px;">${App.escapeHtml(r.description)}</small>
                        ${extraControls}
                    </div>
                </label>
            `;
        };

        $('#defaultNotifRulesContainer').html(`
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:18px;">
                <div>
                    <div style="font-size:12.5px;font-weight:800;color:var(--text-primary);margin-bottom:10px;">⏰ Pengingat Otomatis Terjadwal (Zona WIB)</div>
                    <div style="display:flex;flex-direction:column;gap:10px;">
                        ${scheduled.map(renderRuleCard).join('')}
                    </div>
                </div>
                <div>
                    <div style="font-size:12.5px;font-weight:800;color:var(--text-primary);margin-bottom:10px;">🔔 Notifikasi Proses &amp; Approval Modul (Real-Time)</div>
                    <div style="display:flex;flex-direction:column;gap:10px;">
                        ${workflow.map(renderRuleCard).join('')}
                    </div>
                </div>
            </div>
        `);
    },

    onDefaultNotifRuleToggle() {
        this.saveDefaultNotifRules(true);
    },

    saveDefaultNotifRules(silentToast = false) {
        const btn = document.getElementById('btnSaveDefaultNotifRules');
        if (btn && !silentToast) EModal.btnLoading(btn, true);

        const rules = {};
        $('.notif-default-rule-cb').each(function () {
            const key = $(this).data('rule-key');
            if (key) rules[key] = $(this).is(':checked') ? '1' : '0';
        });

        const payload = {
            rules,
            sholat_mode: $('#notifSholatMode').val() || 'auto',
            sholat_dzuhur: $('#notifSholatDzuhur').val() || '',
            sholat_ashar: $('#notifSholatAshar').val() || '',
            eperf_jam: $('#notifEperfJam').val() || '08:00'
        };

        App.api('api/notifications.php?action=save_default_rules', { method: 'POST', data: payload })
            .done(res => {
                if (res.success && res.data) {
                    this._defaultNotifState = res.data;
                    this.renderDefaultNotifRules();
                    EModal.toast({ type: 'success', title: 'Tersimpan', message: silentToast ? 'Status notifikasi default diperbarui.' : (res.message || 'Pengaturan disimpan.') });
                }
            })
            .fail(xhr => {
                EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan pengaturan.' });
            })
            .always(() => {
                if (btn && !silentToast) EModal.btnLoading(btn, false);
            });
    },

    runScheduledNotifRule(ruleKey, btnEl) {
        if (btnEl) EModal.btnLoading(btnEl, true);
        App.api('api/notifications.php?action=run_scheduled_rule', { method: 'POST', data: { rule_key: ruleKey } })
            .done(res => {
                EModal.info({ type: 'success', title: 'Pengingat Otomatis', message: res.message || 'Selesai dijalankan.' });
                this.loadNotificationCampaigns();
            })
            .fail(xhr => {
                EModal.toast({ type: 'warning', title: 'Perhatian', message: xhr.responseJSON?.message || 'Tidak dapat menjalankan pengingat.' });
            })
            .always(() => {
                if (btnEl) EModal.btnLoading(btnEl, false);
            });
    },

    loadNotificationCenterData() {
        App.api('api/notifications.php?action=targets').done(res => {
            if (!res.success || !res.data) return;
            const nc = this._notifCenter;
            nc.loaded = true;
            nc.tupoksiList = res.data.tupoksi_list || [];
            nc.gurus = res.data.gurus || [];
            nc.kelasList = res.data.kelas_list || [];
            nc.students = res.data.students || [];
            nc.counts = res.data.counts || { guru: 0, siswa: 0, total: 0, push_guru_users: 0, push_siswa_users: 0 };

            $('#notifPushBadgeSummary').html(
                `PTK: <b>${nc.counts.guru}</b> (Push aktif: <b>${nc.counts.push_guru_users}</b>) &bull; ` +
                `Siswa: <b>${nc.counts.siswa}</b> (Push aktif: <b>${nc.counts.push_siswa_users}</b>)`
            );
            this.renderNotifTargetSelector();
        }).fail(() => {
            $('#notifTargetDetailBox').html('<div style="color:var(--danger);font-size:13px;">Gagal memuat daftar guru &amp; siswa.</div>');
        });
    },

    setNotifTargetGroup(group) {
        const nc = this._notifCenter;
        nc.targetGroup = group;
        nc.targetMode = 'all';

        $('#notifTargetGroupTabs button').each(function () {
            const g = $(this).data('tgroup');
            $(this).toggleClass('btn-primary', g === group).toggleClass('btn-outline', g !== group);
        });
        this.renderNotifTargetSelector();
    },

    setNotifTargetMode(mode) {
        this._notifCenter.targetMode = mode;
        this.renderNotifTargetSelector();
    },

    renderNotifTargetSelector() {
        const nc = this._notifCenter;
        const subEl = $('#notifTargetSubModes');
        const boxEl = $('#notifTargetDetailBox');

        if (!nc.loaded) return;

        if (nc.targetGroup === 'all') {
            subEl.html('');
            boxEl.html(`
                <div style="padding:18px 10px;text-align:center;">
                    <div style="font-size:15px;font-weight:700;color:var(--text-primary);margin-bottom:4px;">Semua Guru/PTK &amp; Siswa Aktif</div>
                    <div style="font-size:13px;color:var(--text-secondary);">Notifikasi akan dikirim ke <b>${nc.counts.guru}</b> Guru/PTK dan <b>${nc.counts.siswa}</b> Siswa aktif (Total <b>${nc.counts.total}</b> penerima).</div>
                </div>
            `);
            this.updateNotifTargetCountPreview();
            return;
        }

        if (nc.targetGroup === 'guru') {
            subEl.html(`
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm ${nc.targetMode==='all'?'btn-primary':'btn-outline'}" onclick="Admin.setNotifTargetMode('all')">Semua Guru</button>
                    <button type="button" class="btn btn-sm ${nc.targetMode==='tupoksi'?'btn-primary':'btn-outline'}" onclick="Admin.setNotifTargetMode('tupoksi')">Per Tupoksi</button>
                    <button type="button" class="btn btn-sm ${nc.targetMode==='individual'?'btn-primary':'btn-outline'}" onclick="Admin.setNotifTargetMode('individual')">Per Orang</button>
                </div>
            `);

            if (nc.targetMode === 'all') {
                boxEl.html(`
                    <div style="padding:18px 10px;text-align:center;">
                        <div style="font-size:15px;font-weight:700;">Semua Guru / PTK Aktif</div>
                        <div style="font-size:13px;color:var(--text-secondary);">Target: <b>${nc.counts.guru}</b> Guru &amp; Tendik.</div>
                    </div>
                `);
            } else if (nc.targetMode === 'tupoksi') {
                const itemsHtml = nc.tupoksiList.map(t => {
                    const checked = nc.selectedTupoksi.has(t.tupoksi) ? 'checked' : '';
                    return `
                        <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border-color);border-radius:8px;background:#fff;cursor:pointer;font-size:12.5px;">
                            <span style="display:flex;align-items:center;gap:8px;">
                                <input type="checkbox" class="notif-tupoksi-cb" value="${App.escapeHtml(t.tupoksi)}" ${checked} onchange="Admin.toggleNotifSelection('tupoksi', this.value, this.checked)">
                                <span>${App.escapeHtml(t.tupoksi)}</span>
                            </span>
                            <span style="font-size:11px;font-weight:700;color:var(--text-secondary);background:#f1f5f9;padding:2px 7px;border-radius:999px;">${t.count}</span>
                        </label>
                    `;
                }).join('');

                boxEl.html(`
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-size:12px;font-weight:700;">Pilih Tupoksi Guru/PTK:</span>
                        <div style="display:flex;gap:6px;">
                            <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('tupoksi', true)">Pilih Semua</button>
                            <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('tupoksi', false)">Reset</button>
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:8px;max-height:220px;overflow-y:auto;">${itemsHtml}</div>
                `);
            } else {
                const q = (nc.guruQuery || '').toLowerCase();
                const filtered = nc.gurus.filter(g => !q || g.nama_lengkap.toLowerCase().includes(q) || g.tupoksi.toLowerCase().includes(q) || String(g.kode_guru || '').toLowerCase().includes(q));
                const listHtml = filtered.length ? filtered.map(g => {
                    const checked = nc.selectedGuruIds.has(Number(g.id)) ? 'checked' : '';
                    return `
                        <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-bottom:1px solid #f1f5f9;background:#fff;cursor:pointer;font-size:12.5px;">
                            <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                                <input type="checkbox" value="${Number(g.id)}" ${checked} onchange="Admin.toggleNotifSelection('guru', Number(this.value), this.checked)">
                                <span style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${App.escapeHtml(g.nama_lengkap)}</span>
                            </span>
                            <span style="font-size:11px;color:var(--text-secondary);white-space:nowrap;">${App.escapeHtml(g.tupoksi)}</span>
                        </label>
                    `;
                }).join('') : '<div style="padding:14px;text-align:center;font-size:12px;color:var(--text-secondary);">Guru tidak ditemukan.</div>';

                boxEl.html(`
                    <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                        <input type="text" class="form-input" id="notifGuruSearch" value="${App.escapeHtml(nc.guruQuery)}" placeholder="Cari nama / tupoksi guru..." oninput="Admin._notifCenter.guruQuery=this.value; Admin.renderNotifTargetSelector(); setTimeout(()=>{const el=document.getElementById('notifGuruSearch'); if(el){el.focus(); el.setSelectionRange(el.value.length, el.value.length);}}, 0);" style="flex:1;min-width:160px;padding:6px 10px;font-size:12.5px;">
                        <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('guru', true)">Pilih Terfilter</button>
                        <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('guru', false)">Reset</button>
                    </div>
                    <div style="border:1px solid var(--border-color);border-radius:8px;overflow-y:auto;max-height:210px;background:#fff;">${listHtml}</div>
                `);
            }
            this.updateNotifTargetCountPreview();
            return;
        }

        // targetGroup === 'siswa'
        subEl.html(`
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-sm ${nc.targetMode==='all'?'btn-primary':'btn-outline'}" onclick="Admin.setNotifTargetMode('all')">Semua Siswa</button>
                <button type="button" class="btn btn-sm ${nc.targetMode==='kelas'?'btn-primary':'btn-outline'}" onclick="Admin.setNotifTargetMode('kelas')">Per Kelas</button>
                <button type="button" class="btn btn-sm ${nc.targetMode==='individual'?'btn-primary':'btn-outline'}" onclick="Admin.setNotifTargetMode('individual')">Per Siswa</button>
            </div>
        `);

        if (nc.targetMode === 'all') {
            boxEl.html(`
                <div style="padding:18px 10px;text-align:center;">
                    <div style="font-size:15px;font-weight:700;">Semua Siswa Aktif</div>
                    <div style="font-size:13px;color:var(--text-secondary);">Target: <b>${nc.counts.siswa}</b> siswa aktif pada tahun ajaran aktif.</div>
                </div>
            `);
        } else if (nc.targetMode === 'kelas') {
            const kelasHtml = nc.kelasList.map(k => {
                const checked = nc.selectedKelas.has(k.kelas) ? 'checked' : '';
                return `
                    <label style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 10px;border:1px solid var(--border-color);border-radius:8px;background:#fff;cursor:pointer;font-size:12.5px;">
                        <span style="display:flex;align-items:center;gap:6px;">
                            <input type="checkbox" value="${App.escapeHtml(k.kelas)}" ${checked} onchange="Admin.toggleNotifSelection('kelas', this.value, this.checked)">
                            <strong>${App.escapeHtml(k.kelas)}</strong>
                        </span>
                        <span style="font-size:11px;color:var(--text-secondary);">${k.count}</span>
                    </label>
                `;
            }).join('');

            boxEl.html(`
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span style="font-size:12px;font-weight:700;">Pilih Kelas Siswa:</span>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('kelas', true)">Pilih Semua</button>
                        <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('kelas', false)">Reset</button>
                    </div>
                </div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:8px;max-height:220px;overflow-y:auto;">${kelasHtml}</div>
            `);
        } else {
            const q = (nc.studentQuery || '').toLowerCase();
            const kf = nc.studentKelasFilter || '';
            const filtered = nc.students.filter(s => {
                if (kf && s.kelas !== kf) return false;
                return !q || s.nama.toLowerCase().includes(q) || String(s.nis || '').toLowerCase().includes(q);
            });
            const capped = filtered.slice(0, 150);
            const kelasOpts = '<option value="">Semua Kelas</option>' + nc.kelasList.map(k =>
                `<option value="${App.escapeHtml(k.kelas)}" ${kf===k.kelas?'selected':''}>${App.escapeHtml(k.kelas)} (${k.count})</option>`
            ).join('');

            const listHtml = capped.length ? capped.map(s => {
                const checked = nc.selectedStudentIds.has(Number(s.id)) ? 'checked' : '';
                return `
                    <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-bottom:1px solid #f1f5f9;background:#fff;cursor:pointer;font-size:12.5px;">
                        <span style="display:flex;align-items:center;gap:8px;min-width:0;">
                            <input type="checkbox" value="${Number(s.id)}" ${checked} onchange="Admin.toggleNotifSelection('siswa', Number(this.value), this.checked)">
                            <span style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${App.escapeHtml(s.nama)}</span>
                        </span>
                        <span style="font-size:11px;color:var(--text-secondary);white-space:nowrap;">${App.escapeHtml(s.kelas)} &bull; ${App.escapeHtml(s.nis)}</span>
                    </label>
                `;
            }).join('') : '<div style="padding:14px;text-align:center;font-size:12px;color:var(--text-secondary);">Siswa tidak ditemukan.</div>';

            boxEl.html(`
                <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                    <select class="form-input" onchange="Admin._notifCenter.studentKelasFilter=this.value; Admin.renderNotifTargetSelector();" style="width:140px;padding:6px 8px;font-size:12.5px;">${kelasOpts}</select>
                    <input type="text" class="form-input" id="notifSiswaSearch" value="${App.escapeHtml(nc.studentQuery)}" placeholder="Cari nama / NIS siswa..." oninput="Admin._notifCenter.studentQuery=this.value; Admin.renderNotifTargetSelector(); setTimeout(()=>{const el=document.getElementById('notifSiswaSearch'); if(el){el.focus(); el.setSelectionRange(el.value.length, el.value.length);}}, 0);" style="flex:1;min-width:140px;padding:6px 10px;font-size:12.5px;">
                    <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('siswa', true)">Pilih Terfilter</button>
                    <button type="button" class="btn btn-ghost btn-sm" onclick="Admin.bulkSelectNotif('siswa', false)">Reset</button>
                </div>
                <div style="border:1px solid var(--border-color);border-radius:8px;overflow-y:auto;max-height:210px;background:#fff;">${listHtml}</div>
                ${filtered.length > 150 ? `<div style="font-size:11px;color:var(--text-secondary);margin-top:4px;">Menampilkan 150 dari ${filtered.length} siswa. Gunakan filter kelas / pencarian untuk mempersempit.</div>` : ''}
            `);
        }

        this.updateNotifTargetCountPreview();
    },

    toggleNotifSelection(kind, value, checked) {
        const nc = this._notifCenter;
        const targetSet = kind === 'tupoksi' ? nc.selectedTupoksi
            : (kind === 'guru' ? nc.selectedGuruIds
            : (kind === 'kelas' ? nc.selectedKelas : nc.selectedStudentIds));
        if (checked) targetSet.add(value);
        else targetSet.delete(value);
        this.updateNotifTargetCountPreview();
    },

    bulkSelectNotif(kind, selectAll) {
        const nc = this._notifCenter;
        if (kind === 'tupoksi') {
            nc.selectedTupoksi.clear();
            if (selectAll) nc.tupoksiList.forEach(t => nc.selectedTupoksi.add(t.tupoksi));
        } else if (kind === 'guru') {
            if (!selectAll) {
                nc.selectedGuruIds.clear();
            } else {
                const q = (nc.guruQuery || '').toLowerCase();
                nc.gurus.filter(g => !q || g.nama_lengkap.toLowerCase().includes(q) || g.tupoksi.toLowerCase().includes(q) || String(g.kode_guru || '').toLowerCase().includes(q))
                    .forEach(g => nc.selectedGuruIds.add(Number(g.id)));
            }
        } else if (kind === 'kelas') {
            nc.selectedKelas.clear();
            if (selectAll) nc.kelasList.forEach(k => nc.selectedKelas.add(k.kelas));
        } else if (kind === 'siswa') {
            if (!selectAll) {
                nc.selectedStudentIds.clear();
            } else {
                const q = (nc.studentQuery || '').toLowerCase();
                const kf = nc.studentKelasFilter || '';
                nc.students.filter(s => (!kf || s.kelas === kf) && (!q || s.nama.toLowerCase().includes(q) || String(s.nis || '').toLowerCase().includes(q)))
                    .forEach(s => nc.selectedStudentIds.add(Number(s.id)));
            }
        }
        this.renderNotifTargetSelector();
    },

    updateNotifTargetCountPreview() {
        const nc = this._notifCenter;
        let cnt = 0;
        if (nc.targetGroup === 'all') {
            cnt = nc.counts.total;
        } else if (nc.targetGroup === 'guru') {
            if (nc.targetMode === 'all') cnt = nc.counts.guru;
            else if (nc.targetMode === 'tupoksi') cnt = nc.gurus.filter(g => nc.selectedTupoksi.has(g.tupoksi)).length;
            else cnt = nc.selectedGuruIds.size;
        } else {
            if (nc.targetMode === 'all') cnt = nc.counts.siswa;
            else if (nc.targetMode === 'kelas') cnt = nc.students.filter(s => nc.selectedKelas.has(s.kelas)).length;
            else cnt = nc.selectedStudentIds.size;
        }
        $('#notifTargetCountPreview').html(`Estimasi Target: <span style="color:var(--primary);">${cnt}</span> penerima`);
        return cnt;
    },

    sendNotificationCampaign() {
        const sendModal = $('#notifSendModal').is(':checked') ? 1 : 0;
        const sendPush = $('#notifSendPush').is(':checked') ? 1 : 0;
        const title = ($('#notifTitle').val() || '').trim();
        const message = ($('#notifMessage').val() || '').trim();
        const linkUrl = ($('#notifLinkUrl').val() || '').trim();
        const linkLabel = ($('#notifLinkLabel').val() || '').trim();

        if (!sendModal && !sendPush) {
            EModal.toast({ type: 'warning', title: 'Periksa Pilihan', message: 'Pilih minimal 1 jenis notifikasi (Popup Modal atau Push Notifikasi).' });
            return;
        }
        if (!title || !message) {
            EModal.toast({ type: 'warning', title: 'Data Belum Lengkap', message: 'Judul dan keterangan notifikasi wajib diisi.' });
            return;
        }

        const nc = this._notifCenter;
        let targetValues = [];
        if (nc.targetGroup === 'guru') {
            if (nc.targetMode === 'tupoksi') targetValues = Array.from(nc.selectedTupoksi);
            else if (nc.targetMode === 'individual') targetValues = Array.from(nc.selectedGuruIds);
        } else if (nc.targetGroup === 'siswa') {
            if (nc.targetMode === 'kelas') targetValues = Array.from(nc.selectedKelas);
            else if (nc.targetMode === 'individual') targetValues = Array.from(nc.selectedStudentIds);
        }

        if (nc.targetGroup !== 'all' && nc.targetMode !== 'all' && targetValues.length === 0) {
            EModal.toast({ type: 'warning', title: 'Pilih Target', message: 'Silakan pilih minimal 1 penerima / tupoksi / kelas terlebih dahulu.' });
            return;
        }

        const btn = document.getElementById('btnSendNotifCampaign');
        EModal.btnLoading(btn, true);

        App.api('api/notifications.php?action=send', {
            method: 'POST',
            data: {
                title,
                message,
                link_url: linkUrl,
                link_label: linkLabel,
                send_modal: sendModal,
                send_push: sendPush,
                target_group: nc.targetGroup,
                target_mode: nc.targetMode,
                target_values: targetValues
            }
        }).done(res => {
            if (res.success) {
                EModal.info({ type: 'success', title: 'Notifikasi Terkirim!', message: res.message });
                $('#notifTitle').val('');
                $('#notifMessage').val('');
                $('#notifLinkUrl').val('');
                $('#notifLinkLabel').val('');
                this.loadNotificationCampaigns();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal Mengirim', message: xhr.responseJSON?.message || 'Terjadi kesalahan saat mengirim notifikasi.' });
        }).always(() => EModal.btnLoading(btn, false));
    },

    loadNotificationCampaigns() {
        App.api('api/notifications.php?action=campaigns').done(res => {
            if (!res.success || !res.data) return;
            const list = res.data.campaigns || [];
            if (!list.length) {
                $('#notifCampaignHistory').html('<div style="text-align:center;padding:24px;color:var(--text-secondary);font-size:13px;">Belum ada notifikasi yang dikirim dari Pusat Notifikasi.</div>');
                return;
            }

            const rowsHtml = list.map(c => {
                const badges = [];
                if (Number(c.send_modal) === 1) {
                    badges.push(`<span class="badge ${Number(c.is_active) === 1 ? 'badge-primary' : 'badge-secondary'}">Popup Modal${Number(c.is_active) === 1 ? '' : ' (Nonaktif)'}</span>`);
                }
                if (Number(c.send_push) === 1) {
                    badges.push(`<span class="badge badge-success">Push (${c.push_sent} terkirim)</span>`);
                }
                const linkBadge = c.link_url
                    ? `<div style="margin-top:4px;font-size:12px;word-break:break-all;">🔗 <a href="${App.escapeHtml(c.link_url)}" target="_blank" rel="noopener noreferrer" style="color:var(--primary);text-decoration:underline;">${App.escapeHtml(c.link_url)}</a></div>`
                    : '';

                return `
                    <div style="border:1px solid var(--border-color);border-radius:12px;padding:14px 16px;margin-bottom:10px;background:#fff;display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;">
                        <div style="flex:1;min-width:240px;">
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                                ${badges.join('')}
                                <span style="font-size:11.5px;color:var(--text-secondary);">${App.escapeHtml(c.created_at)}</span>
                            </div>
                            <div style="font-size:15px;font-weight:700;color:var(--text-primary);">${App.escapeHtml(c.title)}</div>
                            <div style="font-size:13px;color:var(--text-secondary);margin-top:3px;white-space:pre-line;">${App.escapeHtml(c.message)}</div>
                            ${linkBadge}
                            <div style="margin-top:8px;font-size:12px;color:var(--text-secondary);">
                                🎯 <strong>${App.escapeHtml(c.target_summary || '-')}</strong> &bull;
                                Dibaca: <strong>${c.read_count || 0}/${c.total_targets || 0}</strong>
                            </div>
                        </div>
                        <div style="display:flex;gap:6px;flex-shrink:0;">
                            ${Number(c.send_modal) === 1 ? `
                                <button type="button" class="btn btn-outline btn-sm" onclick="Admin.toggleNotifCampaignActive(${Number(c.id)}, ${Number(c.is_active) === 1 ? 0 : 1})">
                                    ${Number(c.is_active) === 1 ? 'Matikan Popup' : 'Aktifkan Popup'}
                                </button>` : ''}
                            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" onclick="Admin.deleteNotifCampaign(${Number(c.id)})">Hapus</button>
                        </div>
                    </div>
                `;
            }).join('');

            $('#notifCampaignHistory').html(rowsHtml);
        });
    },

    toggleNotifCampaignActive(campaignId, active) {
        App.api('api/notifications.php?action=toggle_active', {
            method: 'POST',
            data: { campaign_id: campaignId, is_active: active }
        }).done(res => {
            if (res.success) {
                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                this.loadNotificationCampaigns();
            }
        });
    },

    deleteNotifCampaign(campaignId) {
        EModal.confirm({
            title: 'Hapus Riwayat Notifikasi?',
            message: 'Popup modal yang terkait juga tidak akan muncul lagi bagi penerima.',
            confirmText: 'Hapus',
            confirmClass: 'btn-danger',
            onConfirm: () => {
                App.api('api/notifications.php?action=delete_campaign', {
                    method: 'POST',
                    data: { campaign_id: campaignId }
                }).done(res => {
                    if (res.success) {
                        EModal.toast({ type: 'success', title: 'Terhapus', message: res.message });
                        this.loadNotificationCampaigns();
                    }
                });
            }
        });
    },

    uploadSchoolIcon() {
        const file=$('#schoolIconFile')[0].files[0];
        if(!file)return;
        const fd=new FormData();fd.append('icon',file);
        const loader=EModal.loading('Mengupload icon...');
        $.ajax({url:App.baseUrl+'api/settings.php?action=upload-icon',method:'POST',data:fd,processData:false,contentType:false,headers:{'Authorization':'Bearer '+App.state.token}}).done(res=>{
            EModal.close(loader);
            if(res.success){
                const ver = res.data.version || Date.now();
                const bustedUrl = App.baseUrl + res.data.path + '?v=' + ver;
                $('#iconPreview').html(`<img src="${bustedUrl}">`);
                $('.sidebar-logo').html(`<img src="${bustedUrl}">`);
                $('#dynamicFavicon, #dynamicAppleIcon').attr('href', bustedUrl);
                $('link[rel="manifest"]').attr('href', App.baseUrl + 'manifest.php?v=' + ver);
                App.state.school.icon=res.data.path;
                localStorage.setItem('eportal_school',JSON.stringify(App.state.school));
                EModal.toast({type:'success',title:'Berhasil',message:'Icon berhasil diupload & otomatis diperbarui.'});
            }
        }).fail(()=>{EModal.close(loader);EModal.toast({type:'error',title:'Gagal',message:'Gagal upload icon.'});});
    },

    uploadKopSurat() {
        const file=$('#kopSuratFile')[0].files[0];
        if(!file)return;
        const fd=new FormData();fd.append('kop_surat',file);
        const loader=EModal.loading('Mengupload kop surat...');
        $.ajax({url:App.baseUrl+'api/settings.php?action=upload-kop-surat',method:'POST',data:fd,processData:false,contentType:false,headers:{'Authorization':'Bearer '+App.state.token}}).done(res=>{
            EModal.close(loader);
            if(res.success){
                $('#kopPreview').html(`<img src="${App.baseUrl}${res.data.path}">`);
                EModal.toast({type:'success',title:'Berhasil',message:'Kop surat berhasil diupload.'});
            }
        }).fail(xhr=>{EModal.close(loader);EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Gagal upload kop surat.'});});
    },

    uploadIconSiswa() {
        const file=$('#iconSiswaFile')[0].files[0];
        if(!file)return;
        const fd=new FormData();fd.append('icon',file);
        const loader=EModal.loading('Mengupload icon siswa...');
        $.ajax({url:App.baseUrl+'api/settings.php?action=upload-icon-siswa',method:'POST',data:fd,processData:false,contentType:false,headers:{'Authorization':'Bearer '+App.state.token}}).done(res=>{
            EModal.close(loader);
            if(res.success){
                const ver = res.data.version || Date.now();
                $('#iconPreviewSiswa').html(`<img src="${App.baseUrl}${res.data.path}?v=${ver}">`);
                EModal.toast({type:'success',title:'Berhasil',message:'Icon Siswa berhasil diperbarui & otomatis disinkronkan.'});
            }
        }).fail(()=>{EModal.close(loader);EModal.toast({type:'error',title:'Gagal',message:'Gagal upload icon siswa.'});});
    },

    uploadIconGuru() {
        const file=$('#iconGuruFile')[0].files[0];
        if(!file)return;
        const fd=new FormData();fd.append('icon',file);
        const loader=EModal.loading('Mengupload icon guru...');
        $.ajax({url:App.baseUrl+'api/settings.php?action=upload-icon-guru',method:'POST',data:fd,processData:false,contentType:false,headers:{'Authorization':'Bearer '+App.state.token}}).done(res=>{
            EModal.close(loader);
            if(res.success){
                const ver = res.data.version || Date.now();
                $('#iconPreviewGuru').html(`<img src="${App.baseUrl}${res.data.path}?v=${ver}">`);
                EModal.toast({type:'success',title:'Berhasil',message:'Icon Guru berhasil diperbarui & otomatis disinkronkan.'});
            }
        }).fail(()=>{EModal.close(loader);EModal.toast({type:'error',title:'Gagal',message:'Gagal upload icon guru.'});});
    },

    saveSettings() {
        const btn=document.getElementById('saveSettingsBtn');
        EModal.btnLoading(btn,true);
        const data={
            nama_sekolah:$('#setNamaSekolah').val().trim(),
            kepala_sekolah:$('#setKepalaSekolah').val().trim(),
            app_name_siswa:$('#setAppNameSiswa').val().trim(),
            app_name_guru:$('#setAppNameGuru').val().trim()
        };
        App.api('api/settings.php?action=update',{method:'POST',data}).done(res=>{
            if(res.success){App.state.school.nama=data.nama_sekolah;localStorage.setItem('eportal_school',JSON.stringify(App.state.school));EModal.info({type:'success',title:'Tersimpan!',message:'Pengaturan berhasil disimpan.'});}
        }).fail(xhr=>EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'})).always(()=>EModal.btnLoading(btn,false));
    },
    
    updateSuperadminPassword() {
        const oldPass = $('#setOldPassword').val();
        const newPass = $('#setNewPassword').val();
        
        if (!oldPass || !newPass) {
            EModal.toast({type: 'warning', message: 'Password lama dan baru harus diisi!'});
            return;
        }
        if (newPass.length < 5) {
            EModal.toast({type: 'warning', message: 'Password baru minimal 5 karakter!'});
            return;
        }
        
        const btn = document.getElementById('btnUpdateSuperadminPassword');
        EModal.btnLoading(btn, true);
        
        App.api('api/users.php?action=update-superadmin-password', {
            method: 'POST',
            data: { old_password: oldPass, new_password: newPass }
        }).done(res => {
            if (res.success) {
                EModal.info({type: 'success', title: 'Berhasil', message: 'Password superadmin berhasil diperbarui!'});
                $('#setOldPassword, #setNewPassword').val('');
            }
        }).fail(xhr => {
            EModal.toast({type: 'error', message: xhr.responseJSON?.message || 'Gagal update password'});
        }).always(() => {
            EModal.btnLoading(btn, false);
        });
    },

    // ==================== RESET DATA SECTION ====================
    renderResetData() {
        $('#adminContent').html(`
            <div class="admin-card reset-card">
                <div class="reset-hero">
                    <div class="reset-hero-main">
                        <div class="reset-hero-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="m12 7v5l4 2"/></svg>
                        </div>
                        <div>
                            <h3>Reset Data Sistem</h3>
                            <p>Bersihkan data dari kategori tertentu secara permanen. Tindakan ini tidak dapat dibatalkan.</p>
                        </div>
                    </div>
                </div>
                <div class="admin-card-body">
                    <div class="reset-options-grid">
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="students">
                                <div class="reset-opt-info">
                                    <strong>Data Siswa & Akun</strong>
                                    <span>Siswa, Nilai Kelulusan, Surat, Akun Login Siswa, Peserta Ujian.</span>
                                </div>
                            </label>
                        </div>
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="teachers">
                                <div class="reset-opt-info">
                                    <strong>Data Guru & Akses</strong>
                                    <span>Data Guru, Akses Modul Guru (Kelulusan, Ujian, Sarpras). *Akun Superadmin Aman.</span>
                                </div>
                            </label>
                        </div>
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="academic">
                                <div class="reset-opt-info">
                                    <strong>Tahun Ajaran</strong>
                                    <span>Menghapus daftar tahun ajaran. (Hanya jika data siswa kosong).</span>
                                </div>
                            </label>
                        </div>
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="sarpras">
                                <div class="reset-opt-info">
                                    <strong>Sarpras (Inventaris)</strong>
                                    <span>Tanah, Bangunan, Ruang, Barang, Peminjaman, Riwayat Perbaikan.</span>
                                </div>
                            </label>
                        </div>
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="schedule">
                                <div class="reset-opt-info">
                                    <strong>Jadwal (E-Schedule)</strong>
                                    <span>Jam Belajar, Mapel, Kelas, Distribusi Jam, Jadwal Pelajaran.</span>
                                </div>
                            </label>
                        </div>
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="exam">
                                <div class="reset-opt-info">
                                    <strong>Kartu Ujian (E-Xam Card)</strong>
                                    <span>Daftar Ujian, Peserta, Kelas Ujian, Pengaturan Kartu.</span>
                                </div>
                            </label>
                        </div>
                        <div class="reset-opt">
                            <label class="reset-opt-label">
                                <input type="checkbox" name="resetCat" value="graduation">
                                <div class="reset-opt-info">
                                    <strong>Kelulusan (E-Graduation)</strong>
                                    <span>Mapel Lulus, Grup Mapel, Pengaturan Surat, Nilai Lulus Siswa.</span>
                                </div>
                            </label>
                        </div>
                    </div>

                    <div class="reset-warning">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 9 2 2-2 2-2-2 2-2Z"/><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8Z"/><path d="M12 7v6"/><path d="M12 17h.01"/></svg>
                        <div>
                            <strong>Peringatan!</strong>
                            <p>Data yang telah dihapus tidak dapat dikembalikan. Pastikan Anda telah melakukan Backup Database jika diperlukan.</p>
                        </div>
                    </div>
                </div>
                <div class="admin-card-footer" style="text-align:right">
                    <button class="btn btn-danger" id="resetDataBtn" onclick="Admin.doResetData()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                        Reset Data Terpilih
                    </button>
                </div>
            </div>
        `);
    },

    doResetData() {
        const checked = $('input[name="resetCat"]:checked');
        if (checked.length === 0) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih minimal satu kategori data.' });
            return;
        }

        const categories = checked.map(function() { return $(this).val(); }).get();
        const labels = checked.map(function() { return $(this).closest('label').find('strong').text(); }).get();

        EModal.confirm({
            title: 'Konfirmasi Reset Data',
            message: `<p>Anda akan menghapus kategori berikut secara permanen:</p><ul style="margin-top:8px;padding-left:20px">${labels.map(l => `<li>${l}</li>`).join('')}</ul><p style="margin-top:12px;color:var(--danger);font-weight:600;">Ketik "RESET" untuk mengonfirmasi:</p><input type="text" id="confirmResetText" class="form-input mt-sm" placeholder="RESET">`,
            type: 'danger',
            confirmText: 'Ya, Reset Sekarang',
            onConfirm: () => {
                const confirmVal = $('#confirmResetText').val();
                if (confirmVal !== 'RESET') {
                    EModal.toast({ type: 'error', title: 'Gagal', message: 'Konfirmasi tidak sesuai. Harap ketik RESET.' });
                    return false;
                }

                const btn = document.getElementById('resetDataBtn');
                EModal.btnLoading(btn, true);
                const loader = EModal.loading('Sedang mereset data...');

                App.api('api/reset.php?action=reset', {
                    method: 'POST',
                    data: { categories: categories }
                }).done(res => {
                    EModal.close(loader);
                    EModal.info({ type: 'success', title: 'Reset Berhasil', message: res.message });
                    // Refresh current section if needed, or go to dashboard
                    this.goTo('dashboard');
                    setTimeout(() => window.location.reload(), 1500);
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan server.' });
                }).always(() => EModal.btnLoading(btn, false));
            }
        });
    },

    // ==================== REFERENSI SECTION ====================
    refCategory: 'jabatan',
    refSearch: '',
    refCategories: {
        jabatan: 'Jabatan',
        tupoksi: 'Tupoksi',
        status_guru: 'Kepegawaian (GTT/GTY/PTT/PTY)',
        ijazah: 'Pendidikan Terakhir',
        kelas: 'Data Kelas',
        ekskur: 'Ekskur / Pengembangan Diri'
    },
    refCategoryDescriptions: {
        jabatan: 'Pilihan jabatan yang muncul pada form Data Guru/PTK.',
        tupoksi: 'Daftar tupoksi Pendidik (Guru) & Tenaga Kependidikan (TU, IT-Support, Pustakawan, Tukang Kebun, Satpam, Tenaga Kebersihan).',
        status_guru: 'Jenis kepegawaian PTK (GTT, GTY, PTT, PTY, dll).',
        ijazah: 'Daftar pendidikan terakhir PTK (SMP, SMA, DI, DII, DIII, DIV, S1, S2).',
        kelas: 'Kelola referensi data kelas dan tingkat.',
        ekskur: 'Daftar nama Ekskur / Pengembangan Diri yang digunakan di E-Academic, WebApp Guru, dan WebApp Murid.'
    },

    renderReferensi() {
        const categoryButtons = Object.entries(this.refCategories).map(([key, label]) => `
            <button class="ref-category-btn ${this.refCategory === key ? 'active' : ''}" onclick="Admin.setRefCategory('${key}')">
                <span>${label}</span>
                <small class="ref-tab-count" data-cat="${key}">0</small>
            </button>
        `).join('');
        const label = this.refCategories[this.refCategory] || 'Referensi';
        const description = this.refCategoryDescriptions[this.refCategory] || 'Kelola data referensi yang digunakan sistem.';

        $('#adminContent').html(`
            <div class="admin-card ref-card">
                <div class="ref-hero">
                    <div class="ref-hero-main">
                        <div class="ref-hero-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/><circle cx="12" cy="12" r="10" opacity="0.35"/></svg>
                        </div>
                        <div>
                            <h3>Data Referensi Guru</h3>
                            <p>Kelola pilihan dropdown untuk Data Guru agar input jabatan, tupoksi, dan status tetap konsisten.</p>
                            <span class="active-year-pill" id="refActiveLabel">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6 9 17l-5-5"/></svg>
                                ${label}
                            </span>
                        </div>
                    </div>
                    <div class="ref-hero-actions">
                        <button class="btn btn-primary btn-sm" onclick="Admin.showRefForm()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah ${label}
                        </button>
                    </div>
                </div>
                <div class="ref-toolbar">
                    <div class="ref-category-group" aria-label="Kategori referensi">
                        ${categoryButtons}
                    </div>
                    <div class="ref-toolbar-right">
                        <div class="search-box ref-search">
                            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="text" id="refSearch" placeholder="Cari ${label.toLowerCase()}..." value="${App.escapeHtml(this.refSearch)}">
                        </div>
                        <span class="ref-count" id="refCount">0 data</span>
                    </div>
                </div>
                <div class="ref-context">
                    <strong>${label}</strong>
                    <span>${description}</span>
                </div>
                <div class="admin-card-body" id="refTableWrapper"><div class="skeleton" style="height:260px;border-radius:8px"></div></div>
            </div>`);
        $('#refSearch').on('input', App.debounce(e => {
            this.refSearch = e.target.value;
            this.loadRefTable();
        }, 300));
        this.loadRefSummary();
        this.loadRefTable();
    },

    setRefCategory(category) {
        if (!this.refCategories[category]) return;
        this.refCategory = category;
        this.refSearch = '';
        this.renderReferensi();
    },

    loadRefSummary() {
        App.api('api/referensi.php?action=list').done(res => {
            if (!res.success) return;
            const counts = {};
            (res.data || []).forEach(r => {
                counts[r.kategori] = (counts[r.kategori] || 0) + 1;
            });
            Object.keys(this.refCategories).forEach(key => {
                if (key !== 'kelas') $(`.ref-tab-count[data-cat="${key}"]`).text(counts[key] || 0);
            });
        });
        App.api('api/ref_kelas.php?action=list').done(res => {
            if (res.success) {
                $(`.ref-tab-count[data-cat="kelas"]`).text(res.data.length);
            }
        });
    },

    loadRefTable() {
        if (this.refCategory === 'kelas') return this.loadKelasTable();
        const label = this.refCategories[this.refCategory] || 'Referensi';
        const query = (this.refSearch || '').trim().toLowerCase();
        App.api(`api/referensi.php?action=list&kategori=${this.refCategory}`).done(res => {
            if (!res.success) return;
            const allRows = res.data || [];
            const filteredRows = query
                ? allRows.filter(r => (`${r.nama || ''} ${r.keterangan || ''}`).toLowerCase().includes(query))
                : allRows;
            $('#refCount').text(query ? `${filteredRows.length} dari ${allRows.length} data` : `${allRows.length} data`);

            if (!filteredRows.length) {
                const emptyTitle = query ? 'Data Tidak Ditemukan' : `Belum Ada ${label}`;
                const emptyText = query ? 'Coba gunakan kata kunci lain atau kosongkan pencarian.' : `Tambahkan referensi ${label.toLowerCase()} untuk pilihan dropdown Data Guru.`;
                $('#refTableWrapper').html(`
                    <div class="reference-empty">
                        <div class="reference-empty-illustration">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/><path d="m21 19-1.5-1.5"/></svg>
                        </div>
                        <h3>${emptyTitle}</h3>
                        <p>${emptyText}</p>
                        ${query ? `<button class="btn btn-ghost btn-sm" onclick="Admin.refSearch='';Admin.renderReferensi()">Reset Pencarian</button>` : `<button class="btn btn-primary btn-sm" onclick="Admin.showRefForm()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Tambah ${label}</button>`}
                    </div>`);
                return;
            }

            const rows = filteredRows.map((r, i) => `
                <tr>
                    <td>
                        <div class="reference-name">
                            <span class="reference-number">${i + 1}</span>
                            <div>
                                <strong>${App.escapeHtml(r.nama)}</strong>
                                <small>Dropdown ${label}</small>
                            </div>
                        </div>
                    </td>
                    <td><span class="badge badge-info">${label}</span></td>
                    <td class="reference-note">${App.escapeHtml(r.keterangan || '-')}</td>
                    <td style="text-align:right">
                        <div class="actions" style="justify-content:flex-end">
                            <button class="btn-icon" title="Edit" onclick="Admin.showRefForm(${r.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="btn-icon danger" title="Hapus" onclick="Admin.deleteRef(${r.id},'${App.escapeHtml(r.nama)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>`).join('');
            $('#refTableWrapper').html(`
                <table class="data-table reference-table">
                    <thead><tr><th>Nama Referensi</th><th>Kategori</th><th>Keterangan</th><th style="text-align:right">Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        });
    },

    showRefForm(id=null) {
        if (this.refCategory === 'kelas') return this.showKelasForm(id);
        const isEdit=id!==null;
        const label = this.refCategories[this.refCategory] || 'Referensi';
        const modal=`
        <div class="admin-form-modal show" id="refFormModal" onclick="if(event.target===this)Admin.closeFormModal('refFormModal')">
            <div class="admin-form-panel">
                <div class="panel-header"><h3>${isEdit?'Edit':'Tambah'} Data Referensi</h3><button class="panel-close" onclick="Admin.closeFormModal('refFormModal')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
                <div class="panel-body">
                    <input type="hidden" id="refKategori" value="${this.refCategory}">
                    <div class="form-group"><label class="form-label">Nama Referensi (${label})</label><input class="form-input" id="refNama" placeholder="Nama ${label.toLowerCase()}"></div>
                    <div class="form-group"><label class="form-label">Keterangan (Opsional)</label><input class="form-input" id="refKet" placeholder="Keterangan singkat"></div>
                </div>
                <div class="panel-footer"><button class="btn btn-ghost" onclick="Admin.closeFormModal('refFormModal')">Batal</button><button class="btn btn-primary" id="saveRefBtn" onclick="Admin.saveRef(${id||'null'})"><span class="btn-text">Simpan</span></button></div>
            </div>
        </div>`;
        $('body').append(modal);
        if(isEdit){App.api(`api/referensi.php?action=get&id=${id}`).done(res=>{if(res.success){$('#refNama').val(res.data.nama);$('#refKet').val(res.data.keterangan);}});}
    },

    saveRef(id) {
        const btn=document.getElementById('saveRefBtn');
        const data={kategori:$('#refKategori').val().trim(),nama:$('#refNama').val().trim(),keterangan:$('#refKet').val().trim()};
        if(id)data.id=id;
        if(!data.nama){EModal.toast({type:'warning',title:'Perhatian',message:'Nama wajib diisi.'});return;}
        EModal.btnLoading(btn,true);
        App.api(`api/referensi.php?action=${id?'update':'create'}`,{method:'POST',data}).done(res=>{
            if(res.success){this.closeFormModal('refFormModal');EModal.info({type:'success',title:'Berhasil!',message:res.message});this.loadRefSummary();this.loadRefTable();}
        }).fail(xhr=>EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'})).always(()=>EModal.btnLoading(btn,false));
    },

    deleteRef(id,name) {
        EModal.confirm({title:'Hapus Referensi',message:`Yakin hapus referensi <strong>${name}</strong>?`,type:'danger',confirmText:'Ya, Hapus',
            onConfirm:()=>{const l=EModal.loading('Menghapus...');App.api('api/referensi.php?action=delete',{method:'POST',data:{id}}).done(res=>{EModal.close(l);if(res.success){EModal.info({type:'success',title:'Dihapus!',message:res.message});this.loadRefSummary();this.loadRefTable();}}).fail(xhr=>{EModal.close(l);EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'});});}
        });
    },
    loadKelasTable() {
        const query = (this.refSearch || '').trim().toLowerCase();
        App.api(`api/ref_kelas.php?action=list`).done(res => {
            if (!res.success) return;
            const allRows = res.data || [];
            const filteredRows = query
                ? allRows.filter(r => (`${r.tingkat || ''} ${r.nama_kelas || ''} ${r.keterangan || ''}`).toLowerCase().includes(query))
                : allRows;
            $('#refCount').text(query ? `${filteredRows.length} dari ${allRows.length} data` : `${allRows.length} data`);

            if (!filteredRows.length) {
                const emptyTitle = query ? 'Data Tidak Ditemukan' : 'Belum Ada Data Kelas';
                const emptyText = query ? 'Coba gunakan kata kunci lain.' : 'Tambahkan data kelas baru.';
                $('#refTableWrapper').html(`
                    <div class="reference-empty">
                        <div class="reference-empty-illustration">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/><path d="m21 19-1.5-1.5"/></svg>
                        </div>
                        <h3>${emptyTitle}</h3>
                        <p>${emptyText}</p>
                        ${query ? `<button class="btn btn-ghost btn-sm" onclick="Admin.refSearch='';Admin.renderReferensi()">Reset Pencarian</button>` : `<button class="btn btn-primary btn-sm" onclick="Admin.showKelasForm()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Tambah Data Kelas</button>`}
                    </div>`);
                return;
            }

            const rows = filteredRows.map((r, i) => `
                <tr>
                    <td>
                        <div class="reference-name">
                            <span class="reference-number">${i + 1}</span>
                            <div>
                                <strong>${App.escapeHtml(r.tingkat)}</strong>
                            </div>
                        </div>
                    </td>
                    <td><strong>${App.escapeHtml(r.nama_kelas)}</strong></td>
                    <td><span class="badge ${r.wali_kelas_nama ? 'badge-primary' : 'badge-danger'}">${App.escapeHtml(r.wali_kelas_nama || 'Belum Ditentukan')}</span></td>
                    <td class="reference-note">${App.escapeHtml(r.keterangan || '-')}</td>
                    <td style="text-align:right">
                        <div class="actions" style="justify-content:flex-end">
                            <button class="btn-icon" title="Edit" onclick="Admin.showKelasForm(${r.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="btn-icon danger" title="Hapus" onclick="Admin.deleteKelas(${r.id},'${App.escapeHtml(r.nama_kelas)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>`).join('');
            $('#refTableWrapper').html(`
                <table class="data-table reference-table">
                    <thead><tr><th>Tingkat</th><th>Nama Kelas</th><th>Wali Kelas</th><th>Keterangan</th><th style="text-align:right">Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        });
    },

    showKelasForm(id=null) {
        const isEdit=id!==null;
        const loader = EModal.loading('Memuat data guru...');
        App.api('api/ref_kelas.php?action=list_teachers').done(res => {
            EModal.close(loader);
            const teachers = res.data || [];

            const modal=`
            <div class="admin-form-modal show" id="refFormModal" onclick="if(event.target===this){Admin.closeFormModal('refFormModal');$(document).off('click.waliDropdown');}">
                <div class="admin-form-panel">
                    <div class="panel-header"><h3>${isEdit?'Edit':'Tambah'} Data Kelas</h3><button class="panel-close" onclick="Admin.closeFormModal('refFormModal');$(document).off('click.waliDropdown');"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>
                    <div class="panel-body">
                        <style>
                            #waliSelectBtn:hover { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
                            #waliSelectBtn.active { border-color: #3b82f6; }
                            .wali-opt:hover { background: #f1f5f9; }
                        </style>
                        <div class="form-group"><label class="form-label">Tingkat</label><input class="form-input" id="refTingkat" placeholder="Misal: X, XI, XII atau 7, 8, 9"></div>
                        <div class="form-group"><label class="form-label">Nama Kelas</label><input class="form-input" id="refNamaKelas" placeholder="Misal: MIPA 1"></div>
                        
                        <div class="form-group">
                            <label class="form-label">Wali Kelas</label>
                            <div class="sp-cs-container" id="waliSelectContainer" style="position:relative; user-select:none; margin-bottom:15px;">
                                <div class="sp-cs-btn" id="waliSelectBtn" style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:10px 15px; height:44px; transition:all 0.2s;">
                                    <span id="waliSelectedText" style="color:#64748b; font-size:0.95rem;">-- Pilih Wali Kelas --</span>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                </div>
                                <div class="sp-cs-dropdown" id="waliSelectDropdown" style="display:none; position:absolute; top:calc(100% + 5px); left:0; right:0; background:#fff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:9999; overflow:hidden;">
                                    <div style="padding:10px; border-bottom:1px solid #e2e8f0; background:#f8fafc;">
                                        <input type="text" id="waliSearchInput" class="form-input" placeholder="Cari nama guru..." style="width:100%; padding:8px 12px; height:38px; border-radius:6px; border:1px solid #cbd5e1; outline:none;" autocomplete="off">
                                    </div>
                                    <div id="waliOptionsList" style="max-height:200px; overflow-y:auto; padding:5px 0;">
                                        <div class="sp-cs-option wali-opt" data-id="" data-nama="-- Pilih Wali Kelas --" style="padding:10px 15px; cursor:pointer; border-bottom:1px solid #f1f5f9; font-style:italic; color:#94a3b8;">
                                            -- Tanpa Wali Kelas --
                                        </div>
                                        ${teachers.map(t => `
                                            <div class="sp-cs-option wali-opt" data-id="${t.id}" data-nama="${App.escapeHtml(t.nama_lengkap)}" style="padding:10px 15px; cursor:pointer; border-bottom:1px solid #f1f5f9; transition:background 0.2s;">
                                                <div class="cs-opt-m" style="font-weight:600; color:#1e293b; font-size:0.95rem;">${App.escapeHtml(t.nama_lengkap)}</div>
                                                <div class="cs-opt-k" style="font-size:0.8rem; color:#64748b; margin-top:2px;">Username: ${App.escapeHtml(t.username)}</div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                            </div>
                            <input type="hidden" id="refWaliKelas" value="">
                        </div>

                        <div class="form-group"><label class="form-label">Keterangan (Opsional)</label><input class="form-input" id="refKet" placeholder="Keterangan singkat"></div>
                    </div>
                    <div class="panel-footer"><button class="btn btn-ghost" onclick="Admin.closeFormModal('refFormModal');$(document).off('click.waliDropdown');">Batal</button><button class="btn btn-primary" id="saveRefBtn" onclick="Admin.saveKelas(${id||'null'})"><span class="btn-text">Simpan</span></button></div>
                </div>
            </div>`;
            $('body').append(modal);

            // Bind dropdown click
            $('#waliSelectBtn').on('click', function(e) {
                e.stopPropagation();
                $(this).toggleClass('active');
                $('#waliSelectDropdown').toggle();
                if ($('#waliSelectDropdown').is(':visible')) {
                    $('#waliSearchInput').val('').trigger('input').focus();
                }
            });

            // Click outside handler
            $(document).on('click.waliDropdown', function(e) {
                if (!$(e.target).closest('#waliSelectContainer').length) {
                    $('#waliSelectDropdown').hide();
                    $('#waliSelectBtn').removeClass('active');
                }
            });

            // Filter options
            $('#waliSearchInput').on('input', function() {
                const term = $(this).val().toLowerCase();
                $('.wali-opt').each(function() {
                    const text = $(this).text().toLowerCase();
                    $(this).toggle(text.includes(term));
                });
            });

            // Option selection
            $('#waliOptionsList').on('click', '.wali-opt', function() {
                const optId = $(this).attr('data-id');
                const optNama = $(this).attr('data-nama');
                
                $('#refWaliKelas').val(optId);
                $('#waliSelectedText').text(optNama).css('color', optId ? '#1e293b' : '#64748b');
                
                $('#waliSelectDropdown').hide();
                $('#waliSelectBtn').removeClass('active');
            });

            if(isEdit){
                App.api(`api/ref_kelas.php?action=get&id=${id}`).done(res=>{
                    if(res.success){
                        $('#refTingkat').val(res.data.tingkat);
                        $('#refNamaKelas').val(res.data.nama_kelas);
                        $('#refKet').val(res.data.keterangan);
                        
                        if(res.data.wali_kelas_id) {
                            const matched = teachers.find(t => String(t.id) === String(res.data.wali_kelas_id));
                            if(matched) {
                                $('#refWaliKelas').val(res.data.wali_kelas_id);
                                $('#waliSelectedText').text(matched.nama_lengkap).css('color', '#1e293b');
                            }
                        }
                    }
                });
            }
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({type:'error',title:'Gagal',message:'Gagal memuat data guru.'});
        });
    },

    saveKelas(id) {
        const btn=document.getElementById('saveRefBtn');
        const data={
            tingkat:$('#refTingkat').val().trim(),
            nama_kelas:$('#refNamaKelas').val().trim(),
            wali_kelas_id:$('#refWaliKelas').val() || null,
            keterangan:$('#refKet').val().trim()
        };
        if(id)data.id=id;
        if(!data.tingkat || !data.nama_kelas){EModal.toast({type:'warning',title:'Perhatian',message:'Tingkat dan Nama Kelas wajib diisi.'});return;}
        EModal.btnLoading(btn,true);
        App.api(`api/ref_kelas.php?action=${id?'update':'create'}`,{method:'POST',data}).done(res=>{
            if(res.success){this.closeFormModal('refFormModal');$(document).off('click.waliDropdown');EModal.info({type:'success',title:'Berhasil!',message:res.message});this.loadRefSummary();this.loadRefTable();}
        }).fail(xhr=>EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'})).always(()=>EModal.btnLoading(btn,false));
    },

    deleteKelas(id,name) {
        EModal.confirm({title:'Hapus Data Kelas',message:`Yakin hapus kelas <strong>${name}</strong>?`,type:'danger',confirmText:'Ya, Hapus',
            onConfirm:()=>{const l=EModal.loading('Menghapus...');App.api('api/ref_kelas.php?action=delete',{method:'POST',data:{id}}).done(res=>{EModal.close(l);if(res.success){EModal.info({type:'success',title:'Dihapus!',message:res.message});this.loadRefSummary();this.loadRefTable();}}).fail(xhr=>{EModal.close(l);EModal.toast({type:'error',title:'Gagal',message:xhr.responseJSON?.message||'Error'});});}
        });
    },

    // ==================== FOTO SISWA ====================
    photoItems: [],

    renderFotoSiswa() {
        const active = App.state.academicYear;
        $('#adminContent').html(`
            <div class="admin-card">
                <div class="admin-card-header">
                    <div>
                        <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg> Foto Siswa</h3>
                        <p class="admin-subtitle">Upload foto siswa berdasarkan NIS. Nama file harus sesuai NIS (contoh: <strong>10001.jpg</strong>). Tahun aktif: <strong>${active?.tahun_ajaran ? App.escapeHtml(active.tahun_ajaran) + ' Semester ' + App.escapeHtml(active.semester || '-') : 'Belum diatur'}</strong></p>
                    </div>
                    <div style="display:flex;gap:10px;align-items:center;">
                        <span class="active-year-pill" id="photoStats" style="white-space:nowrap;">Memuat...</span>
                    </div>
                </div>
                <div class="admin-card-body">
                    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px;align-items:center;">
                        <button class="btn btn-primary btn-sm" id="btnUploadPhoto" style="display:inline-flex;align-items:center;gap:6px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Upload Foto
                        </button>
                        <button class="btn btn-accent btn-sm" id="btnUploadZip" style="display:inline-flex;align-items:center;gap:6px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Upload ZIP (Batch)
                        </button>
                    </div>
                    <div id="photoUploadProgress" style="display:none;margin-bottom:16px;">
                        <div style="background:#e2e8f0;border-radius:8px;overflow:hidden;height:8px;">
                            <div id="photoProgressBar" style="width:0%;height:100%;background:linear-gradient(90deg,#1565C0,#0F766E);transition:width 0.3s;"></div>
                        </div>
                        <p class="text-muted" style="margin-top:6px;font-size:13px;" id="photoProgressText">Mengupload...</p>
                    </div>
                    <div id="photoZipResult" style="display:none;margin-bottom:16px;"></div>
                    <input type="file" id="photoFileInput" accept=".jpg,.jpeg,.png" style="display:none">
                    <input type="file" id="photoZipInput" accept=".zip" style="display:none">
                    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px;">
                        <div class="search-box" style="min-width:280px;flex:1;">
                            <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="text" id="photoSearchInput" placeholder="Cari nama atau NIS...">
                        </div>
                        <select id="photoFilterClass" class="form-select" style="width:170px;flex:0 0 170px;">
                            <option value="">Semua Kelas</option>
                        </select>
                        <select id="photoFilterStatus" class="form-select" style="width:170px;flex:0 0 170px;">
                            <option value="all">Semua</option>
                            <option value="has_photo">Sudah ada foto</option>
                            <option value="no_photo">Belum ada foto</option>
                        </select>
                    </div>
                    <div id="photoGallery" class="admin-photo-grid">
                        <div style="grid-column:1/-1;text-align:center;padding:40px;color:#94a3b8;">Memuat data...</div>
                    </div>
                </div>
            </div>
        `);

        $('#btnUploadPhoto').on('click', () => $('#photoFileInput').click());
        $('#btnUploadZip').on('click', () => $('#photoZipInput').click());
        $('#photoFileInput').on('change', (e) => this.handlePhotoUpload(e));
        $('#photoZipInput').on('change', (e) => this.handleZipUpload(e));
        $('#photoSearchInput').on('input', App.debounce(() => this.filterPhotoGallery(), 300));
        $('#photoFilterStatus').on('change', () => this.filterPhotoGallery());
        $('#photoFilterClass').on('change', () => this.loadPhotoGallery());

        this.loadPhotoGallery();
    },

    loadPhotoGallery() {
        const kelas = encodeURIComponent($('#photoFilterClass').val() || '');
        App.api(`api/photos.php?action=list&kelas=${kelas}`).done(res => {
            this.photoItems = res.data.items || [];
            const total = res.data.total_all || res.data.total || 0;
            const withPhoto = res.data.total_with_photo || 0;
            $('#photoStats').html(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg> ${withPhoto} / ${total} foto`);

            // Fill class filter
            const classes = res.data.classes || [];
            const currentClass = $('#photoFilterClass').val();
            let classOptions = '<option value="">Semua Kelas</option>';
            classes.forEach(k => { classOptions += `<option value="${App.escapeHtml(k)}">${App.escapeHtml(k)}</option>`; });
            $('#photoFilterClass').html(classOptions).val(currentClass);

            this.renderPhotoGrid();
        }).fail(xhr => {
            $('#photoGallery').html(`<div style="grid-column:1/-1;text-align:center;padding:40px;color:#ef4444;">Gagal memuat: ${xhr.responseJSON?.message || 'Error'}</div>`);
        });
    },

    renderPhotoGrid() {
        const items = this.photoItems || [];
        if (!items.length) {
            $('#photoGallery').html('<div style="grid-column:1/-1;text-align:center;padding:40px;color:#94a3b8;">Tidak ada data siswa untuk filter ini.</div>');
            return;
        }

        const html = items.map(s => {
            const photoHtml = s.has_photo
                ? `<img src="${s.foto_url}?t=${Date.now()}" alt="${App.escapeHtml(s.nama)}" loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='<div class=\\'admin-photo-placeholder\\'><svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'1.5\\' style=\\'width:40px;height:40px;color:#cbd5e1\\'><path d=\\'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2\\'/><circle cx=\\'12\\' cy=\\'7\\' r=\\'4\\'/></svg></div>';">`
                : `<div class="admin-photo-placeholder"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:40px;height:40px;color:#cbd5e1"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div>`;
            const deleteBtn = s.has_photo
                ? `<button class="admin-photo-del" data-id="${s.id}" title="Hapus foto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>`
                : '';
            return `
                <div class="admin-photo-card" data-nis="${App.escapeHtml(s.nis)}" data-nama="${App.escapeHtml(s.nama)}" data-has-photo="${s.has_photo ? '1' : '0'}">
                    <div class="admin-photo-img">${photoHtml}${deleteBtn}</div>
                    <div class="admin-photo-info">
                        <div class="admin-photo-name">${App.escapeHtml(s.nama)}</div>
                        <div class="admin-photo-nis">NIS: ${App.escapeHtml(s.nis)} • ${App.escapeHtml(s.kelas)}</div>
                    </div>
                </div>`;
        }).join('');

        $('#photoGallery').html(html);
        this.filterPhotoGallery();

        // Delete button handler
        $('#photoGallery').off('click', '.admin-photo-del').on('click', '.admin-photo-del', (e) => {
            e.stopPropagation();
            const id = $(e.currentTarget).data('id');
            const card = $(e.currentTarget).closest('.admin-photo-card');
            const nama = card.data('nama');
            EModal.confirm({
                title: 'Hapus Foto',
                message: `Yakin ingin menghapus foto <strong>${App.escapeHtml(nama)}</strong>?`,
                type: 'danger',
                confirmText: 'Ya, Hapus',
                onConfirm: () => {
                    App.api('api/photos.php?action=delete', {
                        method: 'POST',
                        data: { student_id: id }
                    }).done(res => {
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        this.loadPhotoGallery();
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error' });
                    });
                }
            });
        });
    },

    filterPhotoGallery() {
        const search = ($('#photoSearchInput').val() || '').toLowerCase();
        const filter = $('#photoFilterStatus').val();
        $('#photoGallery .admin-photo-card').each(function() {
            const nama = ($(this).data('nama') || '').toString().toLowerCase();
            const nis = ($(this).data('nis') || '').toString().toLowerCase();
            const hasPhoto = $(this).data('has-photo') === '1' || $(this).data('has-photo') === 1;
            let show = true;
            if (search && !nama.includes(search) && !nis.includes(search)) show = false;
            if (filter === 'has_photo' && !hasPhoto) show = false;
            if (filter === 'no_photo' && hasPhoto) show = false;
            $(this).toggle(show);
        });
    },

    handlePhotoUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('photo', file);

        $('#photoUploadProgress').show();
        $('#photoProgressBar').css('width', '50%');
        $('#photoProgressText').text('Mengupload foto...');

        $.ajax({
            url: App.baseUrl + 'api/photos.php?action=upload',
            method: 'POST',
            headers: { Authorization: 'Bearer ' + App.state.token },
            data: fd,
            processData: false,
            contentType: false
        }).done(res => {
            $('#photoProgressBar').css('width', '100%');
            $('#photoProgressText').text(res.message);
            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
            setTimeout(() => {
                $('#photoUploadProgress').hide();
                this.loadPhotoGallery();
            }, 1200);
        }).fail(xhr => {
            $('#photoUploadProgress').hide();
            EModal.toast({ type: 'error', title: 'Gagal Upload', message: xhr.responseJSON?.message || 'Terjadi kesalahan.' });
        }).always(() => {
            $('#photoFileInput').val('');
        });
    },

    handleZipUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('zipfile', file);

        $('#photoUploadProgress').show();
        $('#photoZipResult').hide();
        $('#photoProgressBar').css('width', '30%');
        $('#photoProgressText').text('Mengekstrak dan memproses file ZIP...');

        $.ajax({
            url: App.baseUrl + 'api/photos.php?action=upload-zip',
            method: 'POST',
            headers: { Authorization: 'Bearer ' + App.state.token },
            data: fd,
            processData: false,
            contentType: false
        }).done(res => {
            $('#photoProgressBar').css('width', '100%');
            $('#photoProgressText').text('Selesai!');

            const details = (res.data.details || []).map(d => `<div style="padding:4px 0;font-size:13px;">${App.escapeHtml(d)}</div>`).join('');
            $('#photoZipResult').show().html(`
                <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:16px;">
                    <strong style="color:#166534;">${res.message}</strong>
                    <div style="margin-top:8px;max-height:180px;overflow-y:auto;">${details}</div>
                </div>
            `);

            setTimeout(() => $('#photoUploadProgress').hide(), 1500);
            this.loadPhotoGallery();
        }).fail(xhr => {
            $('#photoUploadProgress').hide();
            EModal.toast({ type: 'error', title: 'Gagal Upload ZIP', message: xhr.responseJSON?.message || 'Terjadi kesalahan.' });
        }).always(() => {
            $('#photoZipInput').val('');
        });
    },

    // ==================== AKSES MODUL & ROLE MANAGEMENT ====================
    roleActiveTab: 'accounts',
    accountsCache: [],
    rolesDefCache: [],
    permsDefCache: null,

    renderRoles() {
        if (!App.hasPermission('roles_manage')) {
            $('#adminContent').html(`
                <div class="admin-card">
                    <div class="admin-card-body" style="text-align:center; padding:50px 20px;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:48px; height:48px; color:#ef4444; margin-bottom:12px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                        <h3 style="margin-bottom:6px;">Akses Ditolak</h3>
                        <p style="color:var(--text-muted);">Anda tidak memiliki izin untuk mengelola Akses Modul & Role.</p>
                    </div>
                </div>
            `);
            return;
        }

        $('#adminContent').html(`
            <div class="admin-card">
                <div class="admin-card-header" style="border-bottom:none; padding-bottom:0;">
                    <div>
                        <h3 style="display:flex; align-items:center; gap:8px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:20px; height:20px; color:#1565C0;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                            Akses Modul & Role Pengguna
                        </h3>
                        <p class="admin-subtitle">Kelola pembagian hak akses aplikasi modul E-Portal dan menu administrasi untuk setiap akun pengguna.</p>
                    </div>
                </div>

                <!-- TAB NAVIGATION -->
                <div style="display:flex; gap:0; border-bottom:2px solid var(--border-color, #e2e8f0); padding: 0 24px;">
                    <button class="role-tab-btn ${this.roleActiveTab === 'accounts' ? 'active' : ''}" id="tabBtnAccounts" onclick="Admin.switchRoleTab('accounts')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px; margin-right:6px; vertical-align:text-bottom;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        Manajemen Akun
                    </button>
                    <button class="role-tab-btn ${this.roleActiveTab === 'roles' ? 'active' : ''}" id="tabBtnRoles" onclick="Admin.switchRoleTab('roles')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px; margin-right:6px; vertical-align:text-bottom;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                        Role & Izin
                    </button>
                </div>

                <div class="admin-card-body" style="padding-top:20px;">
                    <!-- TAB 1: MANAJEMEN AKUN -->
                    <div id="roleTabAccounts" style="${this.roleActiveTab === 'accounts' ? '' : 'display:none;'}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap; margin-bottom:16px;">
                            <div id="accountsSummary" style="font-size:0.85rem; color:var(--text-muted);">
                                Memuat data akun...
                            </div>
                            <div style="min-width:280px; flex:1; max-width:420px;" class="search-box">
                                <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                <input type="text" id="roleAccountsSearch" placeholder="Cari username, nama, atau role...">
                            </div>
                        </div>

                        <div id="roleAccountsTableWrapper">
                            <div style="text-align:center; padding:40px; color:#94a3b8;">Memuat data akun...</div>
                        </div>
                    </div>

                    <!-- TAB 2: ROLE & IZIN -->
                    <div id="roleTabRoles" style="${this.roleActiveTab === 'roles' ? '' : 'display:none;'}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap; margin-bottom:16px;">
                            <div>
                                <h4 style="margin:0 0 4px 0; font-size:1rem; font-weight:700;">Daftar Role & Akses Modul</h4>
                                <p style="margin:0; font-size:0.82rem; color:var(--text-muted);">Tentukan role baru dan centang modul aplikasi serta menu admin yang dapat diakses.</p>
                            </div>
                            <button class="btn btn-primary btn-sm" onclick="Admin.showRoleForm()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px; margin-right:4px;"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                + Tambah Role
                            </button>
                        </div>

                        <div id="rolesDefTableWrapper">
                            <div style="text-align:center; padding:40px; color:#94a3b8;">Memuat data role...</div>
                        </div>
                    </div>
                </div>
            </div>
        `);

        // Search event listener
        $('#roleAccountsSearch').on('input', App.debounce((e) => {
            this.renderPortalAccountsTable($(e.target).val());
        }, 200));

        this.loadPortalAccounts();
        this.loadPortalRoles();
    },

    switchRoleTab(tab) {
        this.roleActiveTab = tab;
        $('.role-tab-btn').removeClass('active');
        if (tab === 'accounts') {
            $('#tabBtnAccounts').addClass('active');
            $('#roleTabAccounts').show();
            $('#roleTabRoles').hide();
        } else {
            $('#tabBtnRoles').addClass('active');
            $('#roleTabAccounts').hide();
            $('#roleTabRoles').show();
        }
    },

    loadPortalAccounts() {
        App.api('api/roles.php?action=accounts_list').done(res => {
            if (!res.success) {
                $('#roleAccountsTableWrapper').html('<div style="text-align:center; padding:40px; color:#ef4444;">Gagal memuat akun.</div>');
                return;
            }
            this.accountsCache = res.data || [];
            this.renderPortalAccountsTable($('#roleAccountsSearch').val() || '');
        }).fail(xhr => {
            $('#roleAccountsTableWrapper').html(`<div style="text-align:center; padding:40px; color:#ef4444;">Gagal memuat: ${xhr.responseJSON?.message || 'Error'}</div>`);
        });
    },

    renderPortalAccountsTable(query = '') {
        const data = Array.isArray(this.accountsCache) ? this.accountsCache : [];
        const keyword = String(query || '').trim().toLowerCase();
        const filtered = !keyword ? data : data.filter(u => {
            const haystack = [
                u.username,
                u.nama_lengkap,
                u.nik,
                u.email,
                u.system_role,
                u.portal_role_nama
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(keyword);
        });

        const withAccess = data.filter(u => parseInt(u.portal_role_id || 0) > 0 || u.system_role === 'superadmin').length;
        $('#accountsSummary').html(
            `Menampilkan <strong>${filtered.length}</strong> dari <strong>${data.length}</strong> akun aktif. ` +
            `Akun dengan role/akses: <strong>${withAccess}</strong> pengguna.`
        );

        if (!filtered.length) {
            $('#roleAccountsTableWrapper').html('<div style="text-align:center; padding:40px; color:#94a3b8;">Tidak ada data akun yang sesuai pencarian.</div>');
            return;
        }

        const rows = filtered.map(u => {
            const isSuper = u.system_role === 'superadmin';
            const hasPortalRole = parseInt(u.portal_role_id || 0) > 0;
            
            let roleBadge = '';
            if (isSuper) {
                roleBadge = '<span class="badge" style="background:#e0e7ff; color:#3730a3; font-weight:700;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;margin-right:4px;"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> Super Administrator</span>';
            } else if (hasPortalRole) {
                roleBadge = `<span class="badge badge-primary" style="font-weight:700;">${App.escapeHtml(u.portal_role_nama)}</span> <small style="color:#64748b; font-size:11px;">(${u.perms_count || 0} izin)</small>`;
            } else {
                roleBadge = '<span class="badge" style="background:#f1f5f9; color:#64748b;">Standar / Belum Diatur</span>';
            }

            const safeName = (u.nama_lengkap || '').replace(/'/g, "\\'");
            const safeUsername = App.escapeHtml(u.username || '-');

            let actionBtns = '';
            if (isSuper) {
                actionBtns = '<span style="font-size:11px; color:#94a3b8; font-style:italic;">Akses Penuh (Sistem)</span>';
            } else {
                actionBtns = `
                    <button class="btn btn-sm btn-ghost" style="border:1px solid var(--border-color, #cbd5e1);" onclick="Admin.showAssignAccountModal(${u.id}, '${safeName}', ${u.portal_role_id || 0})">
                        ${hasPortalRole ? 'Ubah Akses' : 'Atur Akses'}
                    </button>
                    ${hasPortalRole ? `<button class="btn btn-sm btn-danger" onclick="Admin.revokeAccountAccess(${u.id}, '${safeName}')">Cabut</button>` : ''}
                `;
            }

            return `
                <tr>
                    <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div class="sidebar-user-avatar" style="width:34px; height:34px; font-size:12px;">${App.getInitials(u.nama_lengkap)}</div>
                            <div>
                                <strong style="color:var(--text-primary); font-size:13px;">${App.escapeHtml(u.nama_lengkap || '-')}</strong>
                                <div style="font-size:11px; color:#64748b;">@${safeUsername} ${u.email ? '• ' + App.escapeHtml(u.email) : ''}</div>
                            </div>
                        </div>
                    </td>
                    <td>
                        <span class="badge" style="background:#f8fafc; border:1px solid #e2e8f0; color:#475569; text-transform:capitalize;">${App.escapeHtml(u.system_role || 'user')}</span>
                    </td>
                    <td>${roleBadge}</td>
                    <td style="text-align:right;">
                        <div style="display:flex; gap:6px; justify-content:flex-end; align-items:center;">
                            ${actionBtns}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        $('#roleAccountsTableWrapper').html(`
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Akun Pengguna</th>
                        <th>Role Sistem</th>
                        <th>Role & Hak Akses</th>
                        <th style="text-align:right;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    loadPortalRoles() {
        App.api('api/roles.php?action=list_roles').done(res => {
            if (!res.success) {
                $('#rolesDefTableWrapper').html('<div style="text-align:center; padding:40px; color:#ef4444;">Gagal memuat role.</div>');
                return;
            }
            this.rolesDefCache = res.data || [];
            this.renderRolesDefTable();
        }).fail(xhr => {
            $('#rolesDefTableWrapper').html(`<div style="text-align:center; padding:40px; color:#ef4444;">Gagal memuat: ${xhr.responseJSON?.message || 'Error'}</div>`);
        });
    },

    renderRolesDefTable() {
        const roles = this.rolesDefCache || [];
        if (!roles.length) {
            $('#rolesDefTableWrapper').html('<div style="text-align:center; padding:40px; color:#94a3b8;">Belum ada role yang dibuat.</div>');
            return;
        }

        const rows = roles.map(r => {
            const perms = (r.permissions || '').split(',').filter(Boolean);
            const isLocked = parseInt(r.is_locked || 0) === 1;
            const safeName = (r.nama || '').replace(/'/g, "\\'");

            let badgeList = '';
            if (perms.includes('*')) {
                badgeList = '<span class="badge" style="background:#dbeafe; color:#1e40af; font-weight:700;">★ Semua Akses Modul & Admin Panel</span>';
            } else {
                const maxShow = 6;
                const shown = perms.slice(0, maxShow);
                const remaining = perms.length - maxShow;

                badgeList = shown.map(p => {
                    const isMod = p.startsWith('module_');
                    const clean = isMod ? '📱 ' + p.replace('module_', '') : '⚙️ ' + p;
                    const bg = isMod ? '#f0fdf4' : '#f8fafc';
                    const col = isMod ? '#15803d' : '#334155';
                    const brd = isMod ? '#bbf7d0' : '#e2e8f0';
                    return `<span class="badge" style="background:${bg}; color:${col}; border:1px solid ${brd}; font-size:11px; margin:2px;">${clean}</span>`;
                }).join('');

                if (remaining > 0) {
                    badgeList += `<span class="badge" style="background:#f1f5f9; color:#64748b; font-size:10px; margin:2px;">+${remaining} izin lainnya</span>`;
                }
            }

            const delBtn = isLocked
                ? ''
                : `<button class="btn-icon danger" onclick="Admin.deleteRole(${r.id}, '${safeName}')" title="Hapus Role"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>`;

            return `
                <tr>
                    <td style="min-width:180px;">
                        <div style="display:flex; align-items:center; gap:8px;">
                            <strong>${App.escapeHtml(r.nama)}</strong>
                            ${isLocked ? '<span title="Role Sistem Terlindungi" style="font-size:13px;">🔒</span>' : ''}
                        </div>
                        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">${App.escapeHtml(r.deskripsi || '-')}</div>
                    </td>
                    <td>
                        <div style="display:flex; flex-wrap:wrap; gap:4px; max-width:550px;">
                            ${badgeList || '<span style="color:#94a3b8; font-style:italic; font-size:12px;">Tanpa Izin</span>'}
                        </div>
                    </td>
                    <td style="text-align:center; width:100px;">
                        <span class="badge ${parseInt(r.user_count || 0) > 0 ? 'badge-primary' : ''}" style="font-weight:700;">${r.user_count || 0} akun</span>
                    </td>
                    <td style="text-align:right; width:100px;">
                        <div class="actions" style="justify-content:flex-end;">
                            <button class="btn-icon" onclick="Admin.showRoleForm(${r.id})" title="Edit Role & Akses"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            ${delBtn}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        $('#rolesDefTableWrapper').html(`
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Role</th>
                        <th>Izin & Modul Yang Dapat Diakses</th>
                        <th style="text-align:center;">Total Akun</th>
                        <th style="text-align:right;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    showRoleForm(roleId = null) {
        const isEdit = roleId !== null && roleId !== undefined;
        const loader = EModal.loading('Memuat konfigurasi izin...');

        App.api('api/roles.php?action=get_permissions_def').done(res => {
            EModal.close(loader);
            if (!res.success) {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal memuat definisi izin.' });
                return;
            }

            const defs = res.data || { modules: [], admin: [] };
            this.permsDefCache = defs;

            // Generate module checkboxes with CRUD options
            const modChecksHtml = (defs.modules || []).map(m => `
                <div class="role-perm-item" style="display:flex; flex-direction:column; gap:8px;">
                    <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer;">
                        <input type="checkbox" id="perm_${m.key}" class="role-perm-chk" value="${m.key}">
                        <div class="perm-text" style="flex:1;">
                            <div class="perm-title" style="display:flex; align-items:center; gap:6px; font-weight:700;">
                                <span style="width:10px; height:10px; border-radius:50%; background:${m.color || '#1565C0'}; display:inline-block;"></span>
                                ${App.escapeHtml(m.label)}
                            </div>
                            <div class="perm-desc" style="font-size:12px; color:var(--text-muted); margin-top:2px;">Modul URL: /${App.escapeHtml(m.slug)}</div>
                        </div>
                    </label>
                    <div style="padding-left:26px; display:flex; gap:12px; flex-wrap:wrap; margin-top:2px;">
                        <label style="display:flex; align-items:center; gap:4px; font-size:12px; cursor:pointer; color:#475569;">
                            <input type="checkbox" class="role-perm-chk" value="${m.key}_add"> Tambah
                        </label>
                        <label style="display:flex; align-items:center; gap:4px; font-size:12px; cursor:pointer; color:#475569;">
                            <input type="checkbox" class="role-perm-chk" value="${m.key}_edit"> Edit/Update
                        </label>
                        <label style="display:flex; align-items:center; gap:4px; font-size:12px; cursor:pointer; color:#475569;">
                            <input type="checkbox" class="role-perm-chk" value="${m.key}_delete"> Hapus
                        </label>
                    </div>
                </div>
            `).join('');

            // Generate admin feature checkboxes
            const adminChecksHtml = (defs.admin || []).map(a => `
                <label class="role-perm-item" for="perm_${a.key}">
                    <input type="checkbox" id="perm_${a.key}" class="role-perm-chk" value="${a.key}">
                    <div class="perm-text">
                        <div class="perm-title">${App.escapeHtml(a.label)}</div>
                        <div class="perm-desc">${App.escapeHtml(a.desc || '')}</div>
                    </div>
                </label>
            `).join('');

            const modalHtml = `
            <div class="admin-form-modal show" id="roleFormModal" onclick="if(event.target===this) Admin.closeFormModal('roleFormModal');">
                <div class="admin-form-panel" style="max-width:840px;">
                    <div class="panel-header">
                        <h3>${isEdit ? 'Edit Role & Hak Akses' : 'Tambah Role Baru'}</h3>
                        <button class="panel-close" onclick="Admin.closeFormModal('roleFormModal');">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div class="panel-body" style="max-height: calc(85vh - 130px); overflow-y:auto; padding:20px 24px;">
                        <div class="form-group">
                            <label class="form-label">Nama Role <span style="color:#ef4444;">*</span></label>
                            <input class="form-input" id="roleFormNama" placeholder="Contoh: Operator Sarpras, Guru Pengajar, Staff Ujian">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Deskripsi Role</label>
                            <input class="form-input" id="roleFormDesc" placeholder="Keterangan singkat tugas atau batasan wewenang role ini">
                        </div>

                        <div style="display:flex; justify-content:space-between; align-items:center; margin: 24px 0 12px 0;">
                            <div>
                                <h4 style="margin:0; font-size:15px; font-weight:700; color:var(--text-primary);">Centang Hak Akses Modul & Menu</h4>
                                <span style="font-size:12px; color:var(--text-muted);">Pilih fitur apa saja yang dapat dibuka oleh pengguna dengan role ini.</span>
                            </div>
                            <div style="display:flex; gap:8px;">
                                <button type="button" class="btn btn-sm btn-ghost" onclick="Admin.toggleAllRolePerms(true)" style="border:1px solid #cbd5e1; font-size:12px;">Pilih Semua</button>
                                <button type="button" class="btn btn-sm btn-ghost" onclick="Admin.toggleAllRolePerms(false)" style="border:1px solid #cbd5e1; font-size:12px;">Batalkan Semua</button>
                            </div>
                        </div>

                        <!-- SECTION 1: MODUL-MODUL APLIKASI -->
                        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px; margin-bottom:16px;">
                            <div style="display:flex; align-items:center; gap:6px; margin-bottom:12px;">
                                <span style="font-size:16px;">📱</span>
                                <strong style="font-size:14px; color:#1e293b;">Modul-Modul Aplikasi E-Portal</strong>
                                <span style="font-size:11px; color:#64748b;">(Tampil pada layar Dashboard portal)</span>
                            </div>
                            <div class="role-perm-grid">
                                ${modChecksHtml}
                            </div>
                        </div>

                        <!-- SECTION 2: FITUR & MENU ADMIN PANEL -->
                        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px;">
                            <div style="display:flex; align-items:center; gap:6px; margin-bottom:12px;">
                                <span style="font-size:16px;">⚙️</span>
                                <strong style="font-size:14px; color:#1e293b;">Menu & Administrasi E-Portal</strong>
                                <span style="font-size:11px; color:#64748b;">(Akses masuk dan wewenang kelola di Admin Panel)</span>
                            </div>
                            <div class="role-perm-grid">
                                ${adminChecksHtml}
                            </div>
                        </div>
                    </div>
                    <div class="panel-footer" style="padding:16px 24px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:10px;">
                        <button class="btn btn-ghost" onclick="Admin.closeFormModal('roleFormModal');">Batal</button>
                        <button class="btn btn-primary" id="btnSavePortalRole" onclick="Admin.savePortalRole(${roleId || 'null'})">
                            <span class="btn-text">Simpan Role</span>
                        </button>
                    </div>
                </div>
            </div>`;

            $('body').append(modalHtml);

            if (isEdit) {
                const loadRoleDetail = EModal.loading('Memuat data role...');
                App.api(`api/roles.php?action=get_role&id=${roleId}`).done(rRes => {
                    EModal.close(loadRoleDetail);
                    if (rRes.success && rRes.data) {
                        const r = rRes.data;
                        $('#roleFormNama').val(r.nama || '');
                        $('#roleFormDesc').val(r.deskripsi || '');
                        if (parseInt(r.is_locked || 0) === 1) {
                            $('#roleFormNama').prop('readonly', true).css('background', '#f1f5f9');
                        }

                        const perms = r.permissions || [];
                        if (perms.includes('*')) {
                            $('.role-perm-chk').prop('checked', true);
                        } else {
                            $('.role-perm-chk').each(function() {
                                if (perms.includes($(this).val())) {
                                    $(this).prop('checked', true);
                                }
                            });
                        }
                    }
                }).fail(() => EModal.close(loadRoleDetail));
            }
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal menghubungi server.' });
        });
    },

    toggleAllRolePerms(selectAll) {
        $('.role-perm-chk').prop('checked', selectAll);
    },

    savePortalRole(roleId = null) {
        const isEdit = roleId !== null && roleId !== undefined;
        const btn = document.getElementById('btnSavePortalRole');
        const nama = ($('#roleFormNama').val() || '').trim();
        const deskripsi = ($('#roleFormDesc').val() || '').trim();

        if (!nama) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Nama role wajib diisi.' });
            return;
        }

        const perms = [];
        $('.role-perm-chk:checked').each(function() {
            perms.push($(this).val());
        });

        EModal.btnLoading(btn, true);

        const data = {
            id: isEdit ? roleId : 0,
            nama,
            deskripsi,
            permissions: perms
        };

        App.api('api/roles.php?action=save_role', {
            method: 'POST',
            data: data
        }).done(res => {
            if (res.success) {
                this.closeFormModal('roleFormModal');
                EModal.info({ type: 'success', title: 'Berhasil!', message: res.message });
                this.loadPortalRoles();
                this.loadPortalAccounts();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan role.' });
        }).always(() => {
            EModal.btnLoading(btn, false);
        });
    },

    deleteRole(roleId, roleName) {
        EModal.confirm({
            title: 'Hapus Role',
            message: `Apakah Anda yakin ingin menghapus role <strong>${App.escapeHtml(roleName)}</strong>?<br><small style="color:var(--text-muted)">Pengguna yang memiliki role ini akan kembali ke pengaturan default.</small>`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus role...');
                App.api('api/roles.php?action=delete_role', {
                    method: 'POST',
                    data: { id: roleId }
                }).done(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.info({ type: 'success', title: 'Dihapus!', message: res.message });
                        this.loadPortalRoles();
                        this.loadPortalAccounts();
                    }
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus role.' });
                });
            }
        });
    },

    showAssignAccountModal(userId, userName, currentRoleId = 0) {
        const loader = EModal.loading('Memuat daftar role...');
        App.api('api/roles.php?action=list_roles').done(res => {
            EModal.close(loader);
            if (!res.success) {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
                return;
            }

            const roles = res.data || [];
            const roleOpts = roles.map(r => `
                <option value="${r.id}" ${parseInt(r.id) === parseInt(currentRoleId) ? 'selected' : ''}>
                    ${App.escapeHtml(r.nama)} ${parseInt(r.is_locked || 0) === 1 ? '(Sistem)' : ''}
                </option>
            `).join('');

            const modalHtml = `
            <div class="admin-form-modal show" id="assignAccountModal" onclick="if(event.target===this) Admin.closeFormModal('assignAccountModal');">
                <div class="admin-form-panel" style="max-width:520px;">
                    <div class="panel-header">
                        <h3>Atur Akses Pengguna</h3>
                        <button class="panel-close" onclick="Admin.closeFormModal('assignAccountModal');">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div class="panel-body" style="padding:20px 24px;">
                        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px; margin-bottom:18px; display:flex; align-items:center; gap:12px;">
                            <div class="sidebar-user-avatar" style="width:40px; height:40px; font-size:14px;">${App.getInitials(userName)}</div>
                            <div>
                                <strong style="display:block; font-size:14px; color:#1e293b;">${App.escapeHtml(userName)}</strong>
                                <span style="font-size:12px; color:#64748b;">Pilih role hak akses yang akan diterapkan untuk pengguna ini.</span>
                            </div>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Pilih Role Hak Akses <span style="color:#ef4444;">*</span></label>
                            <select class="form-select" id="assignSelectRole">
                                <option value="0">-- Tanpa Role Khusus (Standar) --</option>
                                ${roleOpts}
                            </select>
                        </div>

                        <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:12px; font-size:12px; color:#1e40af; line-height:1.5;">
                            <strong>💡 Catatan:</strong> Pengguna akan otomatis hanya dapat melihat modul aplikasi dan menu administrasi E-Portal sesuai centang izin pada role yang dipilih.
                        </div>
                    </div>
                    <div class="panel-footer" style="padding:14px 24px; border-top:1px solid #e2e8f0; display:flex; justify-content:flex-end; gap:10px;">
                        <button class="btn btn-ghost" onclick="Admin.closeFormModal('assignAccountModal');">Batal</button>
                        <button class="btn btn-primary" id="btnSaveAssignAccount" onclick="Admin.saveAssignAccount(${userId})">
                            <span class="btn-text">Simpan Akses</span>
                        </button>
                    </div>
                </div>
            </div>`;

            $('body').append(modalHtml);
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat role.' });
        });
    },

    saveAssignAccount(userId) {
        const btn = document.getElementById('btnSaveAssignAccount');
        const roleId = parseInt($('#assignSelectRole').val() || 0);

        EModal.btnLoading(btn, true);

        App.api('api/roles.php?action=assign_account', {
            method: 'POST',
            data: {
                user_id: userId,
                role_id: roleId
            }
        }).done(res => {
            if (res.success) {
                this.closeFormModal('assignAccountModal');
                EModal.info({ type: 'success', title: 'Berhasil!', message: res.message });
                this.loadPortalAccounts();
                this.loadPortalRoles();
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan akses.' });
        }).always(() => {
            EModal.btnLoading(btn, false);
        });
    },

    revokeAccountAccess(userId, userName) {
        EModal.confirm({
            title: 'Cabut Akses Pengguna',
            message: `Apakah Anda yakin ingin mencabut role hak akses untuk <strong>${App.escapeHtml(userName)}</strong>?<br><small style="color:var(--text-muted)">Pengguna akan kembali ke hak akses default sistem.</small>`,
            type: 'danger',
            confirmText: 'Ya, Cabut Akses',
            onConfirm: () => {
                const loader = EModal.loading('Mencabut akses...');
                App.api('api/roles.php?action=assign_account', {
                    method: 'POST',
                    data: {
                        user_id: userId,
                        role_id: 0
                    }
                }).done(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.info({ type: 'success', title: 'Akses Dicabut', message: res.message });
                        this.loadPortalAccounts();
                        this.loadPortalRoles();
                    }
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mencabut akses.' });
                });
            }
        });
    }
};
