/**
 * E-Sarpras Module — Single Page Application (SPA)
 * Elite Royal Blue — Premium School Infrastructure Management
 */

const Sarpras = {
    state: {
        currentRoute: 'dashboard',
        params: {},
        user: window.SARPRAS_CONFIG.user,
        school: window.SARPRAS_CONFIG.school,
        token: window.SARPRAS_CONFIG.token,
        baseUrl: window.SARPRAS_CONFIG.baseUrl,
        apiUrl: window.SARPRAS_CONFIG.baseUrl + 'modules/e-sarpras/api/'
    },

    escapeHtml(value) {
        const div = document.createElement('div');
        div.textContent = value == null ? '' : String(value);
        return div.innerHTML;
    },

    getPhotoUrl(path) {
        if (!path) return '';
        if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('//')) {
            return path;
        }
        const base = this.state.baseUrl || '/';
        const cleanBase = base.endsWith('/') ? base : base + '/';
        const cleanPath = path.replace(/^[\\\/]+/, '');
        return cleanBase + cleanPath;
    },

    renderPhotoThumb(fotoPath, name = 'Foto') {
        const url = this.getPhotoUrl(fotoPath);
        if (!url) {
            return `<div class="sp-table-thumb-placeholder" title="Tidak ada foto">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            </div>`;
        }
        const escapedUrl = this.escapeHtml(url);
        const escapedName = this.escapeHtml(name || 'Foto');
        const quoteSafeUrl = url.replace(/'/g, "\\'");
        const quoteSafeName = (name || 'Foto').replace(/'/g, "\\'");
        return `<div class="sp-table-thumb-wrap" title="Klik untuk melihat foto" onclick="Sarpras.previewImage('${quoteSafeUrl}', '${quoteSafeName}')">
            <img src="${escapedUrl}" alt="${escapedName}" style="width:100%;height:100%;object-fit:cover;" onerror="this.onerror=null;this.parentElement.outerHTML='<div class=\\'sp-table-thumb-placeholder\\' title=\\'Foto tidak ditemukan\\'><svg viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'1.8\\' width=\\'18\\' height=\\'18\\'><rect x=\\'3\\' y=\\'3\\' width=\\'18\\' height=\\'18\\' rx=\\'2\\' ry=\\'2\\'/><circle cx=\\'8.5\\' cy=\\'8.5\\' r=\\'1.5\\'/><polyline points=\\'21 15 16 10 5 21\\'/></svg></div>';" />
        </div>`;
    },

    previewImage(url, title = 'Foto Barang') {
        if (!url) return;
        const safeUrl = this.escapeHtml(url);
        const safeTitle = this.escapeHtml(title || 'Foto Barang');
        const modalId = `emodal-img-${Date.now()}`;
        const html = `
        <div class="emodal-overlay show" id="${modalId}" style="z-index:999999;" onclick="EModal.close(this)">
            <div class="emodal-card emodal-md" style="max-width:560px; padding:20px; text-align:center; position:relative; background:#ffffff; border-radius:16px;" onclick="event.stopPropagation()">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <h4 style="margin:0; font-size:1rem; font-weight:600; color:#1e293b;">${safeTitle}</h4>
                    <button type="button" style="border:none; background:transparent; cursor:pointer; font-size:1.4rem; line-height:1; color:#64748b;" onclick="EModal.close(this.closest('.emodal-overlay'))">&times;</button>
                </div>
                <div style="background:#f8fafc; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0; display:flex; align-items:center; justify-content:center; min-height:220px;">
                    <img src="${safeUrl}" alt="${safeTitle}" style="max-width:100%; max-height:70vh; object-fit:contain; display:block; margin:0 auto;">
                </div>
                <div style="margin-top:14px; display:flex; justify-content:flex-end; gap:8px;">
                    <a href="${safeUrl}" target="_blank" class="btn btn-outline btn-sm" style="display:inline-flex; align-items:center; gap:4px; font-size:0.8rem; padding:6px 14px; border-radius:8px; text-decoration:none;">
                        Buka Tab Baru
                    </a>
                    <button type="button" class="btn btn-primary btn-sm" style="font-size:0.8rem; padding:6px 18px; border-radius:8px;" onclick="EModal.close(this.closest('.emodal-overlay'))">
                        Tutup
                    </button>
                </div>
            </div>
        </div>`;
        const container = document.getElementById('modalContainer') || document.body;
        container.insertAdjacentHTML('beforeend', html);
    },

    filterTable(input, tableId) {
        const query = input.value.toLowerCase();
        $(`#${tableId} tbody tr`).filter(function() {
            $(this).toggle($(this).text().toLowerCase().indexOf(query) > -1);
        });
    },

    permissionAliases: {
        dashboard_view: ['dashboard_view'],
        tanah_manage: ['tanah_manage'],
        bangunan_manage: ['bangunan_manage'],
        ruang_manage: ['ruang_manage'],
        sarpras_manage: ['sarpras_manage', 'sarana_manage', 'ahp_manage'],
        peminjaman_manage: ['peminjaman_manage'],
        perbaikan_manage: ['perbaikan_manage'],
        penghapusan_manage: ['penghapusan_manage'],
        sop_view: ['sop_view', 'sop_manage'],
        sop_manage: ['sop_manage'],
        pengadaan_view: ['pengadaan_view', 'pengadaan_manage'],
        pengadaan_manage: ['pengadaan_manage'],
        report_view: ['report_view', 'laporan_view'],
        referensi_manage: ['referensi_manage'],
        roles_manage: ['roles_manage'],
        settings_manage: ['settings_manage']
    },

    getPermissions() {
        return Array.isArray(this.state.user.permissions) ? this.state.user.permissions : [];
    },

    hasPermission(permission) {
        const permissions = this.getPermissions();
        const candidates = this.permissionAliases[permission] || [permission];
        return candidates.some((key) => permissions.includes(key));
    },

    hasAnyPermission(permissions) {
        return permissions.some((permission) => this.hasPermission(permission));
    },

    getRoleLabel() {
        return this.state.user.custom_role_name || (this.state.user.sarpras_role || 'viewer_sarpras').replace(/_/g, ' ');
    },

    canAccessRoute(route) {
        const routePermissions = {
            dashboard: ['dashboard_view'],
            tanah: ['tanah_manage'],
            bangunan: ['bangunan_manage'],
            ruang: ['ruang_manage'],
            sarpras: ['sarpras_manage'],
            'master-sarpras': ['sarpras_manage'],
            'ahp-bhp': ['sarpras_manage'],
            angkutan: ['sarpras_manage'],
            buku: ['sarpras_manage'],
            'sarpras-detail': ['sarpras_manage'],
            perbaikan: ['perbaikan_manage'],
            periodik: ['sarpras_manage'],
            penyusutan: ['report_view'],
            barcode: ['sarpras_manage'],
            laporan: ['report_view'],
            referensi: ['referensi_manage'],
            roles: ['roles_manage'],
            penghapusan: ['penghapusan_manage', 'perbaikan_manage'],
            peminjaman: ['peminjaman_manage'],
            sop: ['sop_view', 'sop_manage', 'dashboard_view'],
            pengadaan: ['pengadaan_view', 'pengadaan_manage', 'dashboard_view'],
            'laporan-pengadaan': ['pengadaan_view', 'pengadaan_manage', 'report_view', 'dashboard_view'],
            'settings-surat': ['settings_manage']
        };

        const isPJ = this.state.user.custom_role_name === 'Penanggung Jawab Ruangan' || (this.state.user.scoped_ruang_ids && this.state.user.scoped_ruang_ids.length > 0);
        const required = routePermissions[route];
        if (!required) return true;
        if (['sarpras', 'barcode', 'sarpras-detail'].includes(route) && isPJ) return true;
        return this.hasAnyPermission(required);
    },

    /**
     * Initialization
     */
    init() {
        if (window.ModuleRBAC) {
            ModuleRBAC.init({
                moduleKey: 'e-sarpras',
                baseUrl: this.state.baseUrl,
                token: this.state.token,
                rbac: window.SARPRAS_CONFIG ? window.SARPRAS_CONFIG.rbac : null
            });
        }
        this.bindEvents();
        this.renderSidebar();
        this.loadMyRooms(); // Load assigned rooms for PJ
        this.loadRouteFromHash();
        
        // Hide global loader
        setTimeout(() => {
            $('#globalLoader').addClass('hide');
            setTimeout(() => $('#globalLoader').remove(), 500);
        }, 800);
    },

    bindEvents() {
        window.addEventListener('hashchange', () => this.loadRouteFromHash());
        $('#menuToggle').on('click', () => this.toggleSidebar());
        $('#sidebarOverlay').on('click', () => this.toggleSidebar(false));

        // Global: Format Rupiah on input for all .sp-rupiah-input fields
        $(document).on('input', '.sp-rupiah-input', function() {
            let val = this.value.replace(/\./g, '').replace(/[^0-9]/g, '');
            if (val) {
                this.value = new Intl.NumberFormat('id-ID').format(parseInt(val, 10));
            }
        });

        // Global: Auto-calculate Luas for all .sp-calc-luas fields
        $(document).on('input', '.sp-calc-luas', function() {
            const $modal = $(this).closest('.emodal-body, .emodal-form-overlay');
            const p = parseFloat($modal.find('[id$="P"]').val()) || 0;
            const l = parseFloat($modal.find('[id$="L"]').val()) || 0;
            $modal.find('[id$="Luas"]').val((p * l).toFixed(2));
        });
    },

    /**
     * Sidebar Management
     */
    renderSidebar() {
        const u = this.state.user;
        const myRooms = this.state.myRooms || [];
        const hasRbac = !!(window.ModuleRBAC && ModuleRBAC.data);
        const canV = (k, fb) => hasRbac ? ModuleRBAC.canView(k) : fb;
        const canTanah = canV('tanah', this.hasPermission('tanah_manage'));
        const canBangunan = canV('bangunan', this.hasPermission('bangunan_manage'));
        const canRuang = canV('ruang', this.hasPermission('ruang_manage'));
        const canSarpras = canV('master-sarpras', this.hasPermission('sarpras_manage'));
        const canPeminjaman = canV('peminjaman', this.hasPermission('peminjaman_manage'));
        const canPerbaikan = canV('perbaikan', this.hasPermission('perbaikan_manage'));
        const canPenghapusan = canV('penghapusan', this.hasAnyPermission(['penghapusan_manage', 'perbaikan_manage']));
        const canSop = canV('sop', true);
        const canPengadaan = canV('pengadaan', true);
        const canLaporanPengadaan = canV('laporan-pengadaan', true);
        const canReport = canV('laporan', this.hasPermission('report_view'));
        const canReferensi = canV('referensi', this.hasPermission('referensi_manage'));
        const canRoles = hasRbac ? ModuleRBAC.canManageAccess() : this.hasPermission('roles_manage');
        const canSettings = canV('settings-surat', this.hasPermission('settings_manage'));
        const isPJ = u.custom_role_name === 'Penanggung Jawab Ruangan' || (u.scoped_ruang_ids && u.scoped_ruang_ids.length > 0);
        const hasAssetSection = (canTanah || canBangunan || canRuang || canSarpras) && !isPJ;

        let navHtml = '';

        // Tanggung Jawab Saya (For PJ)
        if (myRooms.length > 0) {
            navHtml += `
                <div class="sp-nav-group">
                    <div class="sp-nav-label">Tanggung Jawab Saya</div>
                    ${myRooms.map(r => `
                        <button class="sp-nav-item" data-route="sarpras" data-params='{"ruang_id":${r.id}}'>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                            ${r.nama}
                        </button>
                    `).join('')}
                </div>
            `;
        }

        // Menu Utama (Standard for everyone)
        navHtml += `
            <div class="sp-nav-group">
                <div class="sp-nav-label">Menu Utama</div>
                <button class="sp-nav-item" data-route="dashboard">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                    Dashboard
                </button>
                ${hasAssetSection || isPJ ? `
                <div class="sp-nav-dropdown">
                    <button class="sp-nav-item dropdown-toggle" id="btnAsetDropdown" type="button">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="16"/><line x1="10" y1="14" x2="14" y2="14"/></svg>
                        Data Aset
                        <svg class="dd-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-left:auto; width:16px; height:16px; transition:transform 0.2s"><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                    <div class="sp-nav-dropdown-menu" id="menuAsetDropdown" style="display:none; padding-left:35px; background: rgba(0,0,0,0.05); padding-top:4px; padding-bottom:4px; border-radius: 4px;">
                        ${canTanah ? `<button class="sp-nav-item" data-route="tanah" style="font-size:0.9rem; padding:8px 15px; min-height:36px; margin-bottom:2px;">Aset Tanah</button>` : ''}
                        ${canBangunan ? `<button class="sp-nav-item" data-route="bangunan" style="font-size:0.9rem; padding:8px 15px; min-height:36px; margin-bottom:2px;">Aset Bangunan</button>` : ''}
                        ${canRuang || isPJ ? `<button class="sp-nav-item" data-route="ruang" style="font-size:0.9rem; padding:8px 15px; min-height:36px;">Aset Ruangan</button>` : ''}
                    </div>
                </div>
                ` : ''}
                ${canSarpras ? `
                <button class="sp-nav-item" data-route="master-sarpras">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                    Data Sarpras
                </button>
                ` : ''}
            </div>
        `;
        navHtml += `
            <div class="sp-nav-group">
                <div class="sp-nav-label">Grup Aset Pintasan</div>
                <button class="sp-nav-item" data-route="ahp-bhp">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 7h-9m0 0l-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/></svg>
                    Alat
                </button>
                <button class="sp-nav-item" data-route="angkutan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polyline points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
                    Angkutan
                </button>
                <button class="sp-nav-item" data-route="buku">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                    Buku
                </button>
            </div>
        `;
        navHtml += `
            ${(canPeminjaman || canPerbaikan || canPenghapusan || canSarpras) ? `
            <div class="sp-nav-group">
                <div class="sp-nav-label">Operasional</div>
                ${canPeminjaman ? `
                <button class="sp-nav-item" data-route="peminjaman">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M9 14h6"/><path d="M9 10h6"/><path d="M9 18h6"/></svg>
                    Peminjaman Barang
                </button>
                ` : ''}
                ${canPerbaikan ? `
                <button class="sp-nav-item" data-route="perbaikan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
                    Data Perbaikan
                </button>
                ` : ''}
                ${canPenghapusan && !isPJ ? `
                <button class="sp-nav-item" data-route="penghapusan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                    Data Penghapusan
                </button>
                ` : ''}
                ${(canSarpras || isPJ) ? `
                <button class="sp-nav-item" data-route="barcode">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/></svg>
                    Label Barcode
                </button>
                ` : ''}
            </div>
            ` : ''}
        `;
        if (canSop || canPengadaan || canLaporanPengadaan) {
            navHtml += `
                <div class="sp-nav-group">
                    <div class="sp-nav-label">S.O.P &amp; Pengadaan</div>
                    ${canSop ? `
                    <button class="sp-nav-item" data-route="sop">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                        S.O.P Sarpras
                    </button>
                    ` : ''}
                    ${canPengadaan ? `
                    <button class="sp-nav-item" data-route="pengadaan">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
                        Pengadaan Barang
                    </button>
                    ` : ''}
                    ${canLaporanPengadaan ? `
                    <button class="sp-nav-item" data-route="laporan-pengadaan">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                        Rekap Pengadaan
                    </button>
                    ` : ''}
                </div>
            `;
        }
        navHtml += `
            ${(canReport || isPJ) ? `
            <div class="sp-nav-group">
                <div class="sp-nav-label">Analisis & Laporan</div>
                ${canReport ? `
                <button class="sp-nav-item" data-route="penyusutan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></svg>
                    Penyusutan
                </button>
                ` : ''}
                    <button class="sp-nav-item" data-route="laporan">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                        Laporan
                    </button>
                </div>
            ` : ''}
            `;

        if ((canReferensi || canRoles || canSettings) && !isPJ) {
            navHtml += `
                <div class="sp-nav-group">
                    <div class="sp-nav-label">Pengaturan</div>
                    ${canReferensi ? `
                    <button class="sp-nav-item" data-route="referensi">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                        Data Referensi
                    </button>
                    ` : ''}
                    ${canRoles ? `
                    <button class="sp-nav-item" data-route="roles">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        Akses Modul
                    </button>
                    ` : ''}
                    ${canSettings ? `
                    <button class="sp-nav-item" data-route="settings-surat">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        Pengaturan Surat
                    </button>
                    ` : ''}
                </div>
            `;
        }

        $('#sidebarNav').html(navHtml);
        
        // Bind dropdown
        $('#btnAsetDropdown').on('click', function(e) {
            e.stopPropagation();
            const menu = $('#menuAsetDropdown');
            menu.slideToggle(200);
            $(this).find('.dd-icon').css('transform', menu.is(':visible') ? 'rotate(180deg)' : 'rotate(0deg)');
        });

        // Bind sidebar clicks
        $('.sp-nav-item:not(.dropdown-toggle)').on('click', (e) => {
            const $btn = $(e.currentTarget);
            const route = $btn.data('route');
            const params = $btn.data('params');
            this.navigate(route, params);
        });

        // Highlight parent if child is active
        const routeGroup = this.state.currentRoute.split('/')[0];
        if (['tanah', 'bangunan', 'ruang'].includes(routeGroup)) {
            $('#menuAsetDropdown').show();
            $('#btnAsetDropdown .dd-icon').css('transform', 'rotate(180deg)');
        }


        // Update user info
        $('#sidebarAvatar').text(this.getInitials(u.nama_lengkap));
        $('#sidebarUserName').text(u.nama_lengkap);
        $('#sidebarUserRole').text(this.getRoleLabel());
    },

    toggleSidebar(show = null) {
        if (show === null) {
            $('#spSidebar').toggleClass('show');
            $('#sidebarOverlay').toggleClass('show');
        } else if (show) {
            $('#spSidebar').addClass('show');
            $('#sidebarOverlay').addClass('show');
        } else {
            $('#spSidebar').removeClass('show');
            $('#sidebarOverlay').removeClass('show');
        }
    },

    loadMyRooms() {
        if (this.state.user.scoped_ruang_ids && this.state.user.scoped_ruang_ids.length > 0) {
            this.api('pj.php?action=my_rooms').done(res => {
                if (res.success) {
                    this.state.myRooms = res.data;
                    this.renderSidebar(); // Re-render to show rooms
                    
                    // If we are on dashboard, maybe re-render it too
                    if (this.state.currentRoute === 'dashboard') {
                        this.renderDashboard($('#mainContent'));
                    }
                }
            });
        }
    },

    doLogout() {
        if (this.state.user && this.state.user.is_student) {
            window.location.href = this.state.baseUrl + 'siswa/';
            return;
        }
        EModal.confirm({
            title: 'Logout',
            message: 'Yakin ingin keluar dari E-Sarpras?',
            type: 'danger',
            confirmText: 'Ya, Logout',
            onConfirm: () => {
                const loader = EModal.loading('Logging out...');
                // Call server to invalidate the session token in database
                $.ajax({
                    url: this.state.baseUrl + 'api/auth.php?action=logout',
                    method: 'POST',
                    headers: { 'Authorization': 'Bearer ' + this.state.token },
                    complete: () => {
                        // Remember to redirect back to sarpras after re-login
                        if (window.localStorage) {
                            localStorage.removeItem('eportal_token');
                            localStorage.removeItem('eportal_user');
                            localStorage.removeItem('eportal_school');
                            localStorage.removeItem('eportal_academic_year');
                        }
                        EModal.close(loader);
                        window.location.href = this.state.baseUrl + '#/login';
                    }
                });
            }
        });
    },

    /**
     * Routing System
     */
    navigate(route, params = {}) {
        window.location.hash = `#/${route}` + (Object.keys(params).length ? `?${$.param(params)}` : '');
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
        $('.sp-nav-item').removeClass('active');
        $(`.sp-nav-item[data-route="${route.split('/')[0]}"]`).addClass('active');

        this.toggleSidebar(false);
        this.renderPage(route, params);
    },

    renderPage(route, params) {
        const $content = $('#mainContent');
        const $title = $('#pageTitle');
        const $breadcrumb = $('#breadcrumb');

        // Reset breadcrumb
        $breadcrumb.empty();

        if (!this.canAccessRoute(route)) {
            $title.text('Akses Ditolak');
            this.setBreadcrumbs([{ label: 'Akses Ditolak' }]);
            $content.html('<div class="sp-empty"><h3>Akses Ditolak</h3><p>Role Anda belum memiliki izin untuk membuka halaman ini.</p></div>');
            return;
        }

        switch (route) {
            case 'dashboard':
                $title.text('Dashboard');
                this.setBreadcrumbs([]);
                this.renderDashboard($content);
                break;
            case 'tanah':
                $title.text('Data Tanah');
                this.setBreadcrumbs([{ label: 'Tanah' }]);
                this.renderTanah($content);
                break;
            case 'bangunan':
                $title.text('Data Bangunan');
                if (params.tanah_id) {
                    this.api(`tanah.php?action=get&id=${params.tanah_id}`).done(res => {
                        this.setBreadcrumbs([{ label: 'Tanah', route: 'tanah' }, { label: res.data.nama }]);
                    });
                } else {
                    this.setBreadcrumbs([{ label: 'Bangunan' }]);
                }
                this.renderBangunan($content, params.tanah_id);
                break;
            case 'pj':
                // Redirection for legacy #/pj route to the new 3-level structure
                if (params.bangunan_id) {
                    this.navigate('ruang', { bangunan_id: params.bangunan_id });
                } else {
                    this.navigate('tanah');
                }
                break;
            case 'ruang':
                $title.text('Data Ruang');
                if (params.bangunan_id) {
                    this.api(`bangunan.php?action=get&id=${params.bangunan_id}`).done(res => {
                        this.setBreadcrumbs([
                            { label: 'Tanah', route: 'tanah' },
                            { label: res.data.tanah_nama, route: 'bangunan', params: { tanah_id: res.data.tanah_id } },
                            { label: res.data.nama }
                        ]);
                    });
                } else {
                    this.setBreadcrumbs([{ label: 'Ruang' }]);
                }
                this.renderRuang($content, params.bangunan_id);
                break;
            case 'sarpras':
                $title.text('Data Aset');
                if (params.ruang_id) {
                    this.api(`ruang.php?action=get&id=${params.ruang_id}`).done(res => {
                        this.setBreadcrumbs([
                            { label: 'Tanah', route: 'tanah' },
                            { label: res.data.tanah_nama, route: 'bangunan', params: { tanah_id: res.data.t_id } },
                            { label: res.data.bangunan_nama, route: 'ruang', params: { bangunan_id: res.data.bangunan_id } },
                            { label: res.data.nama }
                        ]);
                    });
                } else {
                    this.setBreadcrumbs([{ label: 'Data Aset' }]);
                }
                this.renderSarpras($content, params.ruang_id);
                break;
            case 'master-sarpras':
                $title.text('Data Sarpras (Katalog)');
                this.setBreadcrumbs([{ label: 'Data Sarpras' }]);
                this.renderMasterSarpras($content);
                break;
            case 'ahp-bhp':
                $title.text('Manajemen Alat');
                this.setBreadcrumbs([{ label: 'Grup Aset' }, { label: 'Alat' }]);
                this.renderAssetGroup($content, 'ahp-bhp');
                break;
            case 'angkutan':
                $title.text('Manajemen Angkutan');
                this.setBreadcrumbs([{ label: 'Grup Aset' }, { label: 'Angkutan' }]);
                this.renderAssetGroup($content, 'angkutan');
                break;
            case 'buku':
                $title.text('Manajemen Buku');
                this.setBreadcrumbs([{ label: 'Grup Aset' }, { label: 'Buku' }]);
                this.renderAssetGroup($content, 'buku');
                break;
            case 'sarpras-detail':
                $title.text('Detail Sarpras');
                this.setBreadcrumbs([{ label: 'Sarpras', route: 'sarpras' }, { label: 'Detail' }]);
                this.renderSarprasDetail($content, params.id);
                break;
            case 'perbaikan':
                $title.text('Data Perbaikan');
                this.setBreadcrumbs([{ label: 'Perbaikan' }]);
                this.renderPerbaikan($content);
                break;
            case 'periodik':
                $title.text('Update Periodik');
                this.setBreadcrumbs([{ label: 'Periodik' }]);
                this.renderPeriodik($content);
                break;
            case 'penyusutan':
                $title.text('Penyusutan Aset');
                this.setBreadcrumbs([{ label: 'Penyusutan' }]);
                this.renderPenyusutan($content);
                break;
            case 'barcode':
                $title.text('Label Barcode');
                this.setBreadcrumbs([{ label: 'Barcode' }]);
                this.renderBarcodeManager($content);
                break;
            case 'laporan':
                $title.text('Laporan Sarpras');
                this.setBreadcrumbs([{ label: 'Laporan' }]);
                this.renderLaporan($content);
                break;
            case 'kategori':
                // Retro-compatibility redirect
                this.navigate('referensi', { tab: 'kategori' });
                return;
            case 'referensi':
                $title.text('Data Referensi');
                this.setBreadcrumbs([{ label: 'Referensi' }]);
                this.renderReferensi($content);
                break;
            case 'roles':
                $title.text('Akses Modul');
                this.setBreadcrumbs([{ label: 'Roles' }]);
                if (window.ModuleRBAC && ModuleRBAC.data) {
                    ModuleRBAC.renderAccessPage($content, {
                        extraTabLabel: 'Akses PJ Ruangan / Legacy',
                        onExtraTabOpen: ($el) => this.renderRoles($el)
                    });
                } else {
                    this.renderRoles($content);
                }
                break;
            case 'penghapusan':
                $title.text('Data Penghapusan Sarpras');
                this.setBreadcrumbs([{ label: 'Penghapusan' }]);
                this.renderPenghapusan($content);
                break;
            case 'peminjaman':
                $title.text('Data Peminjaman Barang');
                this.setBreadcrumbs([{ label: 'Peminjaman' }]);
                this.renderPeminjaman($content);
                break;
            case 'sop':
                $title.text('S.O.P Sarpras');
                this.setBreadcrumbs([{ label: 'S.O.P Sarpras' }]);
                SarprasPengadaan.renderSop($content, params.tab || 'pengadaan');
                break;
            case 'pengadaan':
                $title.text('Pengadaan Barang');
                this.setBreadcrumbs([{ label: 'Pengadaan Barang' }]);
                SarprasPengadaan.renderPengadaan($content, params.tab || 'fpb');
                break;
            case 'laporan-pengadaan':
                $title.text('Laporan & Rekapitulasi Pengadaan');
                this.setBreadcrumbs([{ label: 'Rekap Pengadaan' }]);
                SarprasPengadaan.renderPengadaan($content, 'laporan');
                break;
            case 'settings-surat':
                $title.text('Pengaturan Surat');
                this.setBreadcrumbs([{ label: 'Pengaturan Surat' }]);
                this.renderSettingsSurat($content);
                break;
            default:
                $content.html('<div class="sp-empty"><h3>Halaman Tidak Ditemukan</h3></div>');
        }
        if (window.ModuleRBAC && ModuleRBAC.data && route !== 'roles') {
            ModuleRBAC.applyViewOnlyGuard($content, route);
        }
    },

    setBreadcrumbs(items) {
        const $breadcrumb = $('#breadcrumb');
        $breadcrumb.empty();
        
        // Home icon/Dashboard link as root
        $breadcrumb.append(`<a href="#/dashboard"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:4px; vertical-align:text-bottom"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg></a>`);
        
        items.forEach((item, index) => {
            $breadcrumb.append('<span class="sp-sep">/</span>');
            if (item.route) {
                const query = item.params ? `?${$.param(item.params)}` : '';
                $breadcrumb.append(`<a href="#/${item.route}${query}">${item.label}</a>`);
            } else {
                $breadcrumb.append(`<span class="${index === items.length - 1 ? 'active' : ''}">${item.label}</span>`);
            }
        });
    },

    /**
     * PAGE: DASHBOARD
     */
    renderDashboard($container) {
        const u = this.state.user;
        const myRooms = this.state.myRooms || [];
        let welcomeHtml = '';

        if (myRooms.length > 0) {
            welcomeHtml = `
                <div class="sp-card sp-slide-up" style="background: linear-gradient(135deg, #1565C0, #1E88E5); color: white; border: none; margin-bottom: 24px;">
                    <div class="sp-card-body" style="display: flex; align-items: center; gap: 20px;">
                        <div style="width: 52px; height: 52px; background: rgba(255,255,255,0.2); border-radius: 12px; display: flex; align-items: center; justify-content: center; flex-shrink:0;">
                             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="28" height="28"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                        </div>
                        <div style="flex:1">
                            <h2 style="font-size: 1.1rem; font-weight: 800; margin-bottom: 2px;">Selamat Datang, ${u.nama_lengkap}!</h2>
                            <p style="opacity: 0.9; font-size: 0.8rem;">Anda bertanggung jawab atas <strong>${myRooms.length} Ruangan</strong> (${myRooms.map(r => r.nama).join(', ')}).</p>
                        </div>
                        <div>
                            <button class="btn btn-sm" style="background:white; color:var(--primary); font-weight:700; border:none; padding:8px 16px;" onclick="Sarpras.navigate('sarpras', {ruang_id: ${myRooms[0].id}})">Buka Ruangan</button>
                        </div>
                    </div>
                </div>
            `;
        }

        $container.html(welcomeHtml + `
            <div class="sp-stats-grid">
                <div class="sp-stat-card skeleton-stat"></div>
                <div class="sp-stat-card skeleton-stat"></div>
                <div class="sp-stat-card skeleton-stat"></div>
                <div class="sp-stat-card skeleton-stat"></div>
            </div>
            <div class="sp-dashboard-grid">
                <div class="sp-card full">
                    <div class="sp-card-header">
                        <h3>Kondisi Seluruh Sarpras</h3>
                        <div class="sp-toolbar"><span class="badge badge-info" id="totalAssetCounter">0 Unit</span></div>
                    </div>
                    <div class="sp-card-body" id="kondisiOverview">
                        <div class="skeleton" style="height:140px"></div>
                    </div>
                </div>
                <div class="sp-card">
                    <div class="sp-card-header">
                        <h3>Total Nilai Perolehan</h3>
                        <div style="font-size:0.75rem; color:var(--text-muted)">Berdasarkan Kategori</div>
                    </div>
                    <div class="sp-card-body" id="valueByCategory"><div class="skeleton" style="height:200px"></div></div>
                </div>
                <div class="sp-card">
                    <div class="sp-card-header"><h3>Perbaikan Terbaru</h3></div>
                    <div class="sp-card-body" id="recentRepairs"><div class="skeleton" style="height:200px"></div></div>
                </div>
                <div class="sp-card">
                    <div class="sp-card-header"><h3>Aset Habis Masa Manfaat</h3></div>
                    <div class="sp-card-body" id="expiredAssets"><div class="skeleton" style="height:200px"></div></div>
                </div>
            </div>
        `);

        this.api('dashboard.php?action=stats').done(res => {
            if (!res.success) return;
            const s = res.data;

            // Stats Cards
            $container.find('.sp-stats-grid').html(`
                <div class="sp-stat-card sp-fade-in">
                    <div class="sp-stat-icon" style="background:#E3F2FD; color:#1565C0">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>
                    </div>
                    <div class="sp-stat-info">
                        <h4>${s.tanah.total}</h4>
                        <p>Total Tanah</p>
                    </div>
                </div>
                <div class="sp-stat-card sp-fade-in" style="animation-delay:0.1s">
                    <div class="sp-stat-icon" style="background:#E8F5E9; color:#2E7D32">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h1"/><path d="M9 13h1"/></svg>
                    </div>
                    <div class="sp-stat-info">
                        <h4>${s.bangunan.total}</h4>
                        <p>Total Gedung</p>
                    </div>
                </div>
                <div class="sp-stat-card sp-fade-in" style="animation-delay:0.2s">
                    <div class="sp-stat-icon" style="background:#FFF3E0; color:#EF6C00">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                    </div>
                    <div class="sp-stat-info">
                        <h4>${s.ruang.total}</h4>
                        <p>Total Ruangan</p>
                    </div>
                </div>
                <div class="sp-stat-card sp-fade-in" style="animation-delay:0.3s">
                    <div class="sp-stat-icon" style="background:#F3E5F5; color:#7B1FA2">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20"/><circle cx="12" cy="12" r="10"/></svg>
                    </div>
                    <div class="sp-stat-info">
                        <h4 style="font-size:1.1rem">Rp ${this.formatCompact(s.sarpras.total_nilai)}</h4>
                        <p>Nilai Aset</p>
                    </div>
                </div>
            `);

            const baik = Number(s.sarpras.baik) || 0;
            const rusakRingan = Number(s.sarpras.rusak_ringan) || 0;
            const rusakBerat = Number(s.sarpras.rusak_berat) || 0;
            const penghapusan = Number(s.sarpras.penghapusan) || 0;
            const penghapusanItem = Number(s.sarpras.penghapusan_item) || 0;
            const totalAktif = Number(s.sarpras.total_unit) || 0;
            const totalSemua = baik + rusakRingan + rusakBerat + penghapusan;
            const denom = totalSemua > 0 ? totalSemua : 1;

            $('#totalAssetCounter').text(`${this.formatNumber(totalAktif)} Unit Aktif${penghapusan > 0 ? ` • ${this.formatNumber(penghapusan)} Dihapus` : ''}`);

            // Conditions Donut (4 segments: Baik, Rusak Ringan, Rusak Berat, Penghapusan)
            const total = totalAktif || 1;
            const pb = (baik / denom) * 100;
            const prr = (rusakRingan / denom) * 100;
            const prb = (rusakBerat / denom) * 100;
            const ph = (penghapusan / denom) * 100;
            const fmtPct = (v) => (totalSemua > 0 ? (Math.round(v * 10) / 10) : 0) + '%';

            $('#kondisiOverview').html(`
                <div class="sp-kondisi-chart" style="align-items:center; gap:24px; flex-wrap:wrap;">
                    <div class="sp-chart-main" style="flex-shrink:0;">
                        <div class="sp-donut">
                            <svg viewBox="0 0 36 36" style="transform:rotate(-90deg);">
                              <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#E2E8F0" stroke-width="4"></circle>
                              ${pb > 0 ? `<circle cx="18" cy="18" r="15.9155" fill="none" stroke="#10B981" stroke-width="4" stroke-dasharray="${pb} ${100 - pb}" stroke-dashoffset="0"></circle>` : ''}
                              ${prr > 0 ? `<circle cx="18" cy="18" r="15.9155" fill="none" stroke="#F59E0B" stroke-width="4" stroke-dasharray="${prr} ${100 - prr}" stroke-dashoffset="${-pb}"></circle>` : ''}
                              ${prb > 0 ? `<circle cx="18" cy="18" r="15.9155" fill="none" stroke="#EF4444" stroke-width="4" stroke-dasharray="${prb} ${100 - prb}" stroke-dashoffset="${-(pb + prr)}"></circle>` : ''}
                              ${ph > 0 ? `<circle cx="18" cy="18" r="15.9155" fill="none" stroke="#64748B" stroke-width="4" stroke-dasharray="${ph} ${100 - ph}" stroke-dashoffset="${-(pb + prr + prb)}"></circle>` : ''}
                            </svg>
                            <div class="sp-donut-center">
                                <strong>${totalSemua > 0 ? Math.round(pb) : 0}%</strong>
                                <small>Kondisi Baik</small>
                            </div>
                        </div>
                    </div>
                    <div style="flex:1; min-width:260px; display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px;">
                        <div style="background:#ECFDF5; border:1px solid #A7F3D0; border-radius:12px; padding:14px 16px;">
                            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px;">
                                <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.78rem; font-weight:700; color:#065F46;">
                                    <span style="width:9px; height:9px; border-radius:50%; background:#10B981; display:inline-block;"></span>Baik
                                </span>
                                <span style="font-size:0.74rem; font-weight:700; color:#059669;">${fmtPct(pb)}</span>
                            </div>
                            <div style="font-size:1.55rem; font-weight:800; color:#047857; line-height:1.15;">${this.formatNumber(baik)}</div>
                            <div style="font-size:0.74rem; color:#065F46; opacity:0.8; margin-top:2px;">Unit</div>
                        </div>
                        <div style="background:#FFFBEB; border:1px solid #FDE68A; border-radius:12px; padding:14px 16px;">
                            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px;">
                                <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.78rem; font-weight:700; color:#92400E;">
                                    <span style="width:9px; height:9px; border-radius:50%; background:#F59E0B; display:inline-block;"></span>Rusak Ringan
                                </span>
                                <span style="font-size:0.74rem; font-weight:700; color:#D97706;">${fmtPct(prr)}</span>
                            </div>
                            <div style="font-size:1.55rem; font-weight:800; color:#B45309; line-height:1.15;">${this.formatNumber(rusakRingan)}</div>
                            <div style="font-size:0.74rem; color:#92400E; opacity:0.8; margin-top:2px;">Unit</div>
                        </div>
                        <div style="background:#FEF2F2; border:1px solid #FECACA; border-radius:12px; padding:14px 16px;">
                            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px;">
                                <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.78rem; font-weight:700; color:#991B1B;">
                                    <span style="width:9px; height:9px; border-radius:50%; background:#EF4444; display:inline-block;"></span>Rusak Berat
                                </span>
                                <span style="font-size:0.74rem; font-weight:700; color:#DC2626;">${fmtPct(prb)}</span>
                            </div>
                            <div style="font-size:1.55rem; font-weight:800; color:#B91C1C; line-height:1.15;">${this.formatNumber(rusakBerat)}</div>
                            <div style="font-size:0.74rem; color:#991B1B; opacity:0.8; margin-top:2px;">Unit</div>
                        </div>
                        <div style="background:#F8FAFC; border:1px solid #CBD5E1; border-radius:12px; padding:14px 16px; ${this.canAccessRoute('penghapusan') ? 'cursor:pointer;' : ''}" ${this.canAccessRoute('penghapusan') ? `onclick="Sarpras.navigate('penghapusan')" title="Buka Data Penghapusan"` : ''}>
                            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px;">
                                <span style="display:inline-flex; align-items:center; gap:6px; font-size:0.78rem; font-weight:700; color:#334155;">
                                    <span style="width:9px; height:9px; border-radius:50%; background:#64748B; display:inline-block;"></span>Penghapusan
                                </span>
                                <span style="font-size:0.74rem; font-weight:700; color:#475569;">${fmtPct(ph)}</span>
                            </div>
                            <div style="font-size:1.55rem; font-weight:800; color:#334155; line-height:1.15;">${this.formatNumber(penghapusan)}</div>
                            <div style="font-size:0.74rem; color:#64748B; margin-top:2px;">Unit${penghapusanItem > 0 ? ` (${this.formatNumber(penghapusanItem)} data)` : ''}</div>
                        </div>
                    </div>
                </div>
            `);

            // Value by Category
            if (s.per_kategori.length) {
                let catHtml = s.per_kategori.map(c => {
                    const pct = (c.jumlah_unit / total) * 100;
                    return `
                        <div class="sp-cat-bar-item">
                            <div class="sp-cat-info">
                                <span>${c.kategori}</span>
                                <span>${c.jumlah_unit} Unit</span>
                            </div>
                            <div class="sp-progress-bg"><div class="sp-progress-bar" style="width:${pct}%"></div></div>
                        </div>
                    `;
                }).join('');
                $('#valueByCategory').html(catHtml);
            } else {
                $('#valueByCategory').html('<div class="sp-empty">Belum ada data kategori.</div>');
            }

            // Recent Repairs
            if (s.perbaikan_terbaru.length) {
                let repairHtml = s.perbaikan_terbaru.map(p => `
                    <div class="sp-legend-item">
                        <div class="sp-legend-label">
                            <div style="font-weight:600">${p.nama_sarpras}</div>
                            <div style="font-size:0.7rem; color:var(--text-muted); margin-top:2px">${p.status} &bull; ${this.formatDate(p.tanggal)}</div>
                        </div>
                        <div class="sp-nilai sm">Rp ${this.formatNumber(p.biaya)}</div>
                    </div>
                `).join('');
                $('#recentRepairs').html(repairHtml);
            } else {
                $('#recentRepairs').html('<div class="sp-empty" style="padding:20px">Tidak ada perbaikan.</div>');
            }

            // Expired Assets
            if (s.aset_habis_manfaat.length) {
                let assetsHtml = s.aset_habis_manfaat.map(a => `
                    <div class="sp-legend-item">
                        <div class="sp-legend-label">
                            <div style="flex:1">
                                <div style="font-weight:600">${a.nama}</div>
                                <div style="font-size:0.7rem; color:var(--text-muted); margin-top:2px">${a.ruang_nama || 'Tanpa Ruangan'} &bull; Perolehan ${a.tahun_perolehan || '-'}</div>
                            </div>
                        </div>
                        <div class="badge badge-danger">${parseInt(a.tahun_perolehan || 0) + parseInt(a.masa_manfaat_tahun || 0)}</div>
                    </div>
                `).join('');
                $('#expiredAssets').html(assetsHtml);
            } else {
                $('#expiredAssets').html('<div class="sp-empty" style="padding:20px">Semua aset masih dalam masa manfaat.</div>');
            }
        });
    },

    /**
     * PAGE: DATA ASET (Accordion Hierarchy)
     * Tanah → Bangunan → PJ → Ruang
     */
    renderTanah($container) {
        const canEditTanah = this.hasPermission('tanah_manage');
        const canAddBangunan = this.hasPermission('bangunan_manage');
        const canDeleteTanah = this.hasPermission('tanah_manage');

        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header">
                    <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><line x1="12" y1="12" x2="12" y2="16"/><line x1="10" y1="14" x2="14" y2="14"/></svg> Data Aset Sekolah</h3>
                    <div class="sp-toolbar">
                        ${canEditTanah ? `<button class="btn btn-primary btn-sm" onclick="Sarpras.formTanah()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Tanah
                        </button>` : ''}
                    </div>
                </div>
                <div class="sp-card-body" style="padding:16px">
                    <div id="tanahAccordion"><div class="sp-acc-loading"><div class="spinner"></div> Memuat data...</div></div>
                </div>
            </div>
        `);

        this.api('tanah.php?action=list&per_page=50').done(res => {
            if (!res.success) return;
            if (!res.data.data.length) {
                $('#tanahAccordion').html('<div class="sp-acc-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg><p>Belum ada data tanah. Klik "Tambah Tanah" untuk mulai.</p></div>');
                return;
            }

            const html = res.data.data.map(t => `
                <div class="sp-acc-item level-tanah" id="acc-tanah-${t.id}">
                    <div class="sp-acc-header" onclick="Sarpras.toggleAccordion('tanah', ${t.id})">
                        <div class="sp-acc-icon tanah">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>
                        </div>
                        <div class="sp-acc-info">
                            <div class="sp-acc-title">${t.nama}</div>
                            <div class="sp-acc-subtitle">
                                <span>📍 ${t.lokasi || '-'}</span>
                                <span class="dot"></span>
                                <span>${t.luas_m2} m²</span>
                                <span class="dot"></span>
                                <span>Rp ${this.formatNumber(t.harga_perolehan)}</span>
                            </div>
                        </div>
                        <div class="sp-acc-badges">
                            <span class="badge badge-info">${t.jumlah_bangunan} Bangunan</span>
                        </div>
                        <div class="sp-acc-chevron">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                    </div>
                    <div class="sp-acc-body" id="acc-tanah-body-${t.id}">
                        <div class="sp-acc-profile">
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Kode</div><div class="sp-acc-profile-value">${t.kode_tanah || '-'}</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Ukuran</div><div class="sp-acc-profile-value">${t.panjang_m || '?'} x ${t.lebar_m || '?'} m</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Kepemilikan</div><div class="sp-acc-profile-value">${t.status_kepemilikan || '-'}</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Sertifikat</div><div class="sp-acc-profile-value">${t.no_sertifikat || '-'}</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Thn Perolehan</div><div class="sp-acc-profile-value">${t.tahun_perolehan || '-'}</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Nilai</div><div class="sp-acc-profile-value" style="color:var(--primary)">Rp ${this.formatNumber(t.harga_perolehan)}</div></div>
                        </div>
                        <div class="sp-acc-actions">
                            <div class="sp-acc-actions-left">
                                ${canAddBangunan ? `<button class="sp-acc-btn primary" onclick="event.stopPropagation();Sarpras.formBangunan(null, ${t.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                    <span class="btn-label">Tambah Bangunan</span>
                                </button>` : ''}
                            </div>
                            <div class="sp-acc-actions-right">
                                ${canEditTanah ? `<button class="sp-acc-btn edit" onclick="event.stopPropagation();Sarpras.formTanah(${t.id})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>` : ''}
                                ${canDeleteTanah ? `<button class="sp-acc-btn danger" onclick="event.stopPropagation();Sarpras.delTanah(${t.id}, '${t.nama}')" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>` : ''}
                            </div>
                        </div>
                        <div class="sp-acc-children" id="acc-tanah-children-${t.id}">
                            <div class="sp-acc-loading"><div class="spinner"></div> Memuat bangunan...</div>
                        </div>
                    </div>
                </div>
            `).join('');

            $('#tanahAccordion').html(html);
        });
    },

    /**
     * Toggle any accordion level
     */
    toggleAccordion(level, id) {
        const $item = $(`#acc-${level}-${id}`);
        const wasOpen = $item.hasClass('open');

        if (wasOpen) {
            $item.removeClass('open');
            return;
        }

        // Open this one
        $item.addClass('open');

        // Lazy-load children if not loaded yet
        const $children = $(`#acc-${level}-children-${id}`);
        if ($children.data('loaded')) return;

        switch (level) {
            case 'tanah':
                this.loadBangunanAccordion(id, $children);
                break;
            case 'bangunan':
                this.loadRuangCards(id, $children);
                break;
        }
    },

    /**
     * Load Bangunan accordion inside Tanah
     */
    loadBangunanAccordion(tanahId, $container) {
        const canEditBangunan = this.hasPermission('bangunan_manage');
        const canAddRuang = this.hasPermission('ruang_manage');
        const canDeleteBangunan = this.hasPermission('bangunan_manage');

        this.api(`bangunan.php?action=list&tanah_id=${tanahId}`).done(res => {
            $container.data('loaded', true);
            if (!res.data.length) {
                $container.html('<div class="sp-acc-empty"><p>Belum ada bangunan di tanah ini.</p></div>');
                return;
            }

            const html = res.data.map(b => `
                <div class="sp-acc-item level-bangunan" id="acc-bangunan-${b.id}">
                    <div class="sp-acc-header" onclick="Sarpras.toggleAccordion('bangunan', ${b.id})">
                        <div class="sp-acc-icon bangunan">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h1"/><path d="M9 13h1"/></svg>
                        </div>
                        <div class="sp-acc-info">
                            <div class="sp-acc-title">${b.nama}</div>
                            <div class="sp-acc-subtitle">
                                <span>${b.luas_m2} m²</span>
                                <span class="dot"></span>
                                <span>${b.jumlah_lantai} Lantai</span>
                                <span class="dot"></span>
                                <span class="sp-kondisi"><div class="sp-kondisi-dot ${b.kondisi === 'Baik' ? 'baik' : (b.kondisi === 'Rusak Ringan' ? 'rr' : 'rb')}"></div> ${b.kondisi}</span>
                            </div>
                        </div>
                        <div class="sp-acc-badges">
                            <span class="badge badge-info">${b.jumlah_ruang} Ruang</span>
                        </div>
                        <div class="sp-acc-chevron">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                    </div>
                    <div class="sp-acc-body" id="acc-bangunan-body-${b.id}">
                        <div class="sp-acc-profile">
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Kode</div><div class="sp-acc-profile-value">${b.kode_bangunan || '-'}</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Ukuran</div><div class="sp-acc-profile-value">${b.panjang_m || '?'} x ${b.lebar_m || '?'} m</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Thn Dibangun</div><div class="sp-acc-profile-value">${b.tahun_dibangun || '-'}</div></div>
                            <div class="sp-acc-profile-item"><div class="sp-acc-profile-label">Nilai</div><div class="sp-acc-profile-value" style="color:var(--primary)">Rp ${this.formatNumber(b.harga_perolehan)}</div></div>
                        </div>
                        <div class="sp-acc-actions">
                            <div class="sp-acc-actions-left">
                                ${canAddRuang ? `<button class="sp-acc-btn primary" onclick="event.stopPropagation();Sarpras.formRuang(null, ${b.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                    <span class="btn-label">Tambah Ruang</span>
                                </button>` : ''}
                            </div>
                            <div class="sp-acc-actions-right">
                                ${canEditBangunan ? `<button class="sp-acc-btn edit" onclick="event.stopPropagation();Sarpras.formBangunan(${b.id}, ${tanahId})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>` : ''}
                                ${canDeleteBangunan ? `<button class="sp-acc-btn danger" onclick="event.stopPropagation();Sarpras.delBangunan(${b.id}, '${b.nama}', ${tanahId})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>` : ''}
                            </div>
                        </div>
                        <div class="sp-acc-children" id="acc-bangunan-children-${b.id}">
                            <div class="sp-acc-loading"><div class="spinner"></div> Memuat ruang...</div>
                        </div>
                    </div>
                </div>
            `).join('');

            $container.html(html);
        });
    },



    /**
     * Load Ruang cards inside Bangunan (final level — not accordion)
     */
    loadRuangCards(bangunanId, $container) {
        const canManageRuang = this.hasPermission('ruang_manage');

        this.api(`ruang.php?action=list&bangunan_id=${bangunanId}`).done(res => {
            $container.data('loaded', true);
            if (!res.data.length) {
                $container.html('<div class="sp-acc-empty"><p>Belum ada ruang di bangunan ini.</p></div>');
                return;
            }

            const html = res.data.map(r => {
                const luas = (parseFloat(r.panjang_m || 0) * parseFloat(r.lebar_m || 0)).toFixed(1);
                const kondisiClass = r.kondisi === 'Baik' ? 'baik' : (r.kondisi === 'Rusak Ringan' ? 'rr' : 'rb');
                const pjLabel = r.pj_nama ? `<span>👤 ${r.pj_nama}</span><span>•</span>` : '';
                return `
                    <div class="sp-ruang-card">
                        <div class="sp-ruang-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                        </div>
                        <div class="sp-ruang-info" onclick="Sarpras.navigate('sarpras', {ruang_id: ${r.id}})" style="cursor:pointer">
                            <div class="sp-ruang-name">${r.nama}</div>
                            <div class="sp-ruang-meta">
                                ${pjLabel}
                                <span>${r.kode_ruang}</span>
                                <span>•</span>
                                <span>${r.jenis_ruang}</span>
                                <span>•</span>
                                <span>${luas} m²</span>
                                <span>•</span>
                                <span class="sp-kondisi"><div class="sp-kondisi-dot ${kondisiClass}"></div> ${r.kondisi}</span>
                                <span>•</span>
                                <span>${r.total_unit || 0} Aset</span>
                            </div>
                        </div>
                        <div class="sp-ruang-actions" onclick="event.stopPropagation()">
                            <button class="sp-acc-btn edit" onclick="Sarpras.navigate('sarpras', {ruang_id: ${r.id}})" title="Lihat Aset">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="3"/></svg>
                            </button>
                            <button class="sp-acc-btn edit primary" onclick="Sarpras.printReport('detail-per-ruang', {ruang_id: ${r.id}})" title="Cetak Laporan">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                            </button>
                            ${canManageRuang ? `<button class="sp-acc-btn edit" onclick="Sarpras.formRuang(${r.id}, ${bangunanId})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>` : ''}
                            ${canManageRuang ? `<button class="sp-acc-btn danger" onclick="Sarpras.delRuang(${r.id}, '${r.nama}', ${bangunanId})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            $container.html(html);
        });
    },

    /**
     * Refresh accordion children after CRUD operations
     */
    refreshAccordionLevel(level, parentId) {
        const $children = $(`#acc-${level}-children-${parentId}`);
        $children.removeData('loaded');
        $children.html(`<div class="sp-acc-loading"><div class="spinner"></div> Memuat...</div>`);
        
        switch (level) {
            case 'tanah':
                this.loadBangunanAccordion(parentId, $children);
                break;
            case 'bangunan':
                this.loadRuangCards(parentId, $children);
                break;
        }
    },

    /**
     * FORM: TANAH
     */
    formTanah(id = null) {
        const isEdit = id !== null;
        EModal.form({
            title: isEdit ? 'Edit Data Tanah' : 'Tambah Tanah Baru',
            form: `
                <input type="hidden" name="id" id="f_tnId" value="${id || ''}">
                <div class="sp-form-row">
                    <div class="form-group"><label>Nama Tanah</label><input class="form-input" id="f_tnNama" required placeholder="Contoh: Tanah Kampus A"></div>
                    <div class="form-group"><label>Kode Tanah (Auto)</label><input class="form-input" id="f_tnKode" placeholder="Otomatis jika kosong"></div>
                </div>
                <div class="form-group"><label>Lokasi / Alamat</label><textarea class="form-input" id="f_tnLokasi" required rows="2"></textarea></div>
                <div class="form-group">
                    <label style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                        Titik Koordinat Tanah
                        <button type="button" class="btn btn-sm btn-ghost" onclick="Sarpras.openMapPicker()" style="padding:2px 8px; font-size:11px; color:var(--primary); border:1px solid currentColor;">
                            📍 Buka Peta Koordinat
                        </button>
                    </label>
                    <div class="sp-form-row" style="gap:10px; margin-bottom:0">
                        <input class="form-input" id="f_tnLintang" placeholder="Lintang (Contoh: -0.8988604)">
                        <input class="form-input" id="f_tnBujur" placeholder="Bujur (Contoh: 119.876790)">
                    </div>
                </div>
                <div class="sp-form-row three">
                    <div class="form-group"><label>Panjang (m)</label><input type="number" class="form-input sp-calc-luas" id="f_tnP"></div>
                    <div class="form-group"><label>Lebar (m)</label><input type="number" class="form-input sp-calc-luas" id="f_tnL"></div>
                    <div class="form-group"><label>Luas (m²)</label><input type="number" class="form-input" id="f_tnLuas" required readonly style="background:#f8f9fa"></div>
                </div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Status Kepemilikan</label><select class="form-select" id="f_tnStat"><option>Milik Sendiri</option><option>Sewa</option><option>Pinjam Pakai</option></select></div>
                    <div class="form-group"><label>No. Sertifikat</label><input class="form-input" id="f_tnSert"></div>
                </div>
                <div class="sp-form-row three">
                    <div class="form-group"><label>Thn Perolehan</label><input type="number" class="form-input" id="f_tnThn" value="${new Date().getFullYear()}"></div>
                    <div class="form-group"><label>Harga (Rp)</label><input type="text" class="form-input sp-rupiah-input" id="f_tnHarga" placeholder="0"></div>
                    <div class="form-group"><label>Asal Dana</label><select class="form-select" id="f_tnAsal"><option value="">-- Pilih --</option></select></div>
                </div>
                <div class="form-group"><label>Keterangan</label><textarea class="form-input" id="f_tnKet" rows="2"></textarea></div>
                ${isEdit ? `
                    <div class="form-group">
                        <label>Foto Tanah (Max 5)</label>
                        <div id="tnFotoList" class="sp-foto-grid"></div>
                    </div>
                ` : ''}
            `,
            onOpen: () => {
                // Fetch Asal Dana
                this.api('referensi.php?action=list&kategori=asal_dana').done(res => {
                    res.data.forEach(r => $('#f_tnAsal').append(`<option value="${r.nama}">${r.nama}</option>`));
                    if (isEdit) $('#f_tnAsal').val(this._tempAsal);
                });

                if (isEdit) {
                    this.api(`tanah.php?action=get&id=${id}`).done(res => {
                        const d = res.data;
                        $('#f_tnNama').val(d.nama); $('#f_tnKode').val(d.kode_tanah); $('#f_tnLokasi').val(d.lokasi);
                        $('#f_tnLuas').val(d.luas_m2); $('#f_tnP').val(d.panjang_m); $('#f_tnL').val(d.lebar_m);
                        $('#f_tnHarga').val(this.formatNumber(d.harga_perolehan)); this._tempAsal = d.asal_anggaran;
                        $('#f_tnThn').val(d.tahun_perolehan); $('#f_tnStat').val(d.status_kepemilikan);
                        $('#f_tnSert').val(d.no_sertifikat); $('#f_tnKet').val(d.keterangan);
                        $('#f_tnLintang').val(d.lintang); $('#f_tnBujur').val(d.bujur);
                        this.renderTanahFotos(d.fotos, id);
                    });
                }
            },
            onConfirm: () => {
                const data = {
                    id: $('#f_tnId').val(), nama: $('#f_tnNama').val(), kode_tanah: $('#f_tnKode').val(), lokasi: $('#f_tnLokasi').val(),
                    luas_m2: $('#f_tnLuas').val(), panjang_m: $('#f_tnP').val(), lebar_m: $('#f_tnL').val(),
                    harga_perolehan: this.unformatNumber($('#f_tnHarga').val()), asal_anggaran: $('#f_tnAsal').val(),
                    tahun_perolehan: $('#f_tnThn').val(), status_kepemilikan: $('#f_tnStat').val(),
                    no_sertifikat: $('#f_tnSert').val(), keterangan: $('#f_tnKet').val(),
                    lintang: $('#f_tnLintang').val(), bujur: $('#f_tnBujur').val()
                };
                if (!data.nama || !data.luas_m2) return false;
                
                const act = isEdit ? 'update' : 'create';
                this.api(`tanah.php?action=${act}`, { method: 'POST', data }).done(res => {
                    if (res.success) {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        this.renderTanah($('#mainContent'));
                    }
                }).fail(xhr => { EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message }); });
                return false;
            }
        });
    },

    renderTanahFotos(fotos, tanahId) {
        let html = fotos.map(f => `
            <div class="sp-foto-item">
                <img src="${this.state.baseUrl}${String(f.foto_path || '').replace(/^[\\\/]+/, '')}" onerror="this.style.opacity='0.4'; this.title='Gambar tidak ditemukan';">
                <button class="sp-foto-delete" onclick="Sarpras.delTanahFoto(${f.id}, ${tanahId})">&times;</button>
            </div>
        `).join('');
        
        if (fotos.length < 5) {
            html += `<div class="sp-foto-upload" onclick="$('#tnFileInp').click()">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
                <span>Upload</span>
            </div>
            <input type="file" id="tnFileInp" style="display:none" accept="image/*" onchange="Sarpras.doTanahUpload(${tanahId}, this)">`;
        }
        $('#tnFotoList').html(html);
    },

    doTanahUpload(tanahId, input) {
        if (!input.files[0]) return;
        const fd = new FormData();
        fd.append('tanah_id', tanahId);
        fd.append('foto', input.files[0]);
        
        const loader = EModal.loading('Mengupload foto...');
        this.api('tanah.php?action=upload-foto', { method: 'POST', data: fd }).done(res => {
            EModal.close(loader);
            if (res.success) {
                this.api(`tanah.php?action=get-foto&id=${tanahId}`).done(res2 => this.renderTanahFotos(res2.data, tanahId));
            }
        }).fail(() => EModal.close(loader));
    },

    delTanahFoto(fotoId, tanahId) {
        EModal.confirm({
            title: 'Hapus Foto',
            message: 'Yakin hapus foto ini?',
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus foto...');
                this.api('tanah.php?action=delete-foto', { method: 'POST', data: { foto_id: fotoId } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || 'Foto tanah berhasil dihapus.' });
                    this.api(`tanah.php?action=get-foto&id=${tanahId}`).done(res => this.renderTanahFotos(res.data, tanahId));
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus foto tanah.' });
                });
            }
        });
    },

    delTanah(id, name) {
        EModal.confirm({
            title: 'Hapus Data Tanah',
            message: `Yakin ingin menghapus <strong>${name}</strong>? Seluruh data bangunan dan ruang di dalamnya akan ikut terhapus.`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus data tanah...');
                this.api('tanah.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Data tanah "${name}" berhasil dihapus.` });
                    this.renderTanah($('#mainContent'));
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus data tanah.' });
                });
            }
        });
    },

    /**
     * LEAFLET MAP PICKER
     */
    openMapPicker() {
        if (!window.L) {
            const loader = EModal.loading('Memuat Peta Koordinat...');
            $('head').append('<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />');
            $.getScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', () => {
                EModal.close(loader);
                this.showMapModal();
            });
        } else {
            this.showMapModal();
        }
    },

    showMapModal() {
        const currentLat = $('#f_tnLintang').val() || -0.8988604;
        const currentLng = $('#f_tnBujur').val() || 119.8767931;

        EModal.form({
            title: 'Pilih Titik Koordinat Tanah',
            confirmText: 'Simpan Titik Ini',
            form: `
                <div style="padding:15px; text-align:center;">
                    <p style="margin-bottom:10px; font-size:13px; color:var(--text-muted)">Geser peta atau klik pada lokasi untuk menentukan titik koordinat yang tepat.</p>
                    <div id="sarprasMap" style="height: 400px; width: 100%; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); border:1px solid var(--border-color); z-index:1;"></div>
                    <div style="margin-top:15px; display:flex; gap:10px; justify-content:center; align-items:center;">
                        <div>
                            <div style="font-size:11px; color:var(--text-muted)">Lintang</div>
                            <input type="text" id="mapLatDisplay" class="form-input" readonly value="${currentLat}" style="width:120px; text-align:center; background:#f8f9fa;">
                        </div>
                        <div>
                            <div style="font-size:11px; color:var(--text-muted)">Bujur</div>
                            <input type="text" id="mapLngDisplay" class="form-input" readonly value="${currentLng}" style="width:120px; text-align:center; background:#f8f9fa;">
                        </div>
                    </div>
                </div>
            `,
            onOpen: () => {
                setTimeout(() => {
                    const map = L.map('sarprasMap').setView([currentLat, currentLng], 15);
                    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                        attribution: '&copy; OpenStreetMap'
                    }).addTo(map);

                    const marker = L.marker([currentLat, currentLng], {draggable: true}).addTo(map);

                    function updateDisplay(latlng) {
                        $('#mapLatDisplay').val(latlng.lat.toFixed(7));
                        $('#mapLngDisplay').val(latlng.lng.toFixed(7));
                    }

                    marker.on('dragend', function(e) { updateDisplay(marker.getLatLng()); });
                    map.on('click', function(e) { marker.setLatLng(e.latlng); updateDisplay(e.latlng); });

                    if (!$('#f_tnLintang').val() && navigator.geolocation) {
                        navigator.geolocation.getCurrentPosition((pos) => {
                            const latlng = [pos.coords.latitude, pos.coords.longitude];
                            map.setView(latlng, 17);
                            marker.setLatLng(latlng);
                            updateDisplay({lat: pos.coords.latitude, lng: pos.coords.longitude});
                        }, () => {}, {timeout: 5000});
                    }
                    
                    // Invalidate size to ensure map renders within EModal perfectly 
                    map.invalidateSize();
                }, 300);
            },
            onConfirm: () => {
                $('#f_tnLintang').val($('#mapLatDisplay').val());
                $('#f_tnBujur').val($('#mapLngDisplay').val());
                // Returning explicit true/undefined allows EModal to close the topmost overlay automatically
            }
        });
    },



    /**
     * HELPERS
     */
    api(endpoint, options = {}) {
        return $.ajax({
            url: this.state.apiUrl + endpoint,
            method: options.method || 'GET',
            data: options.data,
            processData: !(options.data instanceof FormData),
            contentType: options.data instanceof FormData ? false : 'application/x-www-form-urlencoded; charset=UTF-8',
            headers: { 'Authorization': 'Bearer ' + this.state.token }
        }).fail(xhr => {
            if (xhr.status === 401) {
                EModal.info({ type: 'error', title: 'Sesi Berakhir', message: 'Silakan masuk kembali.', onClose: () => window.location.href = this.state.baseUrl + '#/login' });
            }
        });
    },

    getToken() {
        return this.state.token;
    },

    formatNumber(n) { return new Intl.NumberFormat('id-ID').format(n || 0); },
    unformatNumber(s) { return parseFloat(s.toString().replace(/\./g, '').replace(/,/g, '.')) || 0; },
    formatCompact(num) { return new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(num || 0); },
    formatDate(dateStr) { if (!dateStr) return '-'; const d = new Date(dateStr); return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); },
    getInitials(name) { return name ? name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) : '?'; },

    /**
     * PAGE: BANGUNAN
     */
    renderBangunan($container, tanahId) {
        $container.html('<div class="skeleton" style="height:300px"></div>');
        
        const renderView = (judul) => {
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header">
                        <h3>${judul}</h3>
                        <div class="sp-toolbar">
                            <button class="btn btn-primary btn-sm" onclick="Sarpras.formBangunan(null, ${tanahId || 'null'})">Tambah Bangunan</button>
                        </div>
                    </div>
                    <div class="sp-card-body">
                        <div class="sp-table-wrapper" id="bangunanTable"></div>
                    </div>
                </div>
            `);

            this.api(`bangunan.php?action=list` + (tanahId ? `&tanah_id=${tanahId}` : '')).done(res => {
                if (!res.data.length) { $('#bangunanTable').html('<div class="sp-empty">Belum ada bangunan.</div>'); return; }
                const rows = res.data.map(b => `
                    <tr>
                        <td><strong>${b.nama}</strong><br><small>${b.tanah_nama}</small></td>
                        <td>${b.luas_m2} m²<br><small>${b.jumlah_lantai} Lantai</small></td>
                        <td><code class="sp-code">${b.kode_bangunan || '-'}</code></td>
                        <td><span class="sp-kondisi"><div class="sp-kondisi-dot ${b.kondisi === 'Baik' ? 'baik' : (b.kondisi === 'Rusak Ringan' ? 'rr' : 'rb')}"></div> ${b.kondisi}</span></td>
                        <td>Rp ${this.formatNumber(b.harga_perolehan)}</td>
                        <td><span class="badge badge-info">${b.jumlah_ruang} Ruang</span></td>
                        <td>
                            <div class="sp-actions">
                                <button class="sp-btn-icon" title="Lihat Ruang" onclick="Sarpras.navigate('ruang', {bangunan_id: ${b.id}})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Lihat Penanggung Jawab" onclick="Sarpras.navigate('pj', {bangunan_id: ${b.id}})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 8v8M8 12h8"/></svg>
                                </button>
                                <button class="sp-btn-icon" onclick="Sarpras.formBangunan(${b.id}, ${b.tanah_id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                <button class="sp-btn-icon danger" onclick="Sarpras.delBangunan(${b.id}, '${b.nama}', ${b.tanah_id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                            </div>
                        </td>
                    </tr>
                `).join('');
                $('#bangunanTable').html(`<table class="sp-table"><thead><tr><th>Bangunan (Tanah)</th><th>Spesifikasi</th><th>Kode</th><th>Kondisi</th><th>Nilai</th><th>Fasilitas</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
            });
        };

        if (tanahId) {
            this.api(`tanah.php?action=get&id=${tanahId}`).done(resTanah => {
                const t = resTanah.data;
                $('#breadcrumb').html(`<a href="#/tanah">Tanah</a> <span class="sep">/</span> <span class="current">${t.nama}</span>`);
                renderView(`Daftar Bangunan di ${t.nama}`);
            });
        } else {
            $('#breadcrumb').html(`<span class="current">Semua Bangunan</span>`);
            renderView('Semua Daftar Bangunan');
        }
    },

    formBangunan(id, tanahId) {
        const isEdit = id !== null && id !== undefined;
        EModal.form({
            title: isEdit ? 'Edit Bangunan' : 'Tambah Bangunan',
            form: `
                <div class="form-group">
                    <label>Tanah / Lahan <span style="color:var(--danger)">*</span></label>
                    <select class="form-select" id="f_bgTanahId" required>
                        <option value="">-- Pilih Tanah --</option>
                    </select>
                </div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Nama Bangunan</label><input class="form-input" id="f_bgNama" required placeholder="Contoh: Gedung Rektorat"></div>
                    <div class="form-group"><label>Kode Bangunan (Auto)</label><input class="form-input" id="f_bgKode" placeholder="Otomatis jika kosong"></div>
                </div>
                <div class="sp-form-row three">
                    <div class="form-group"><label>Panjang (m)</label><input type="number" class="form-input sp-calc-luas" id="f_bgP"></div>
                    <div class="form-group"><label>Lebar (m)</label><input type="number" class="form-input sp-calc-luas" id="f_bgL"></div>
                    <div class="form-group"><label>Luas (m²)</label><input type="number" class="form-input" id="f_bgLuas" required readonly style="background:#f8f9fa"></div>
                </div>
                <div class="sp-form-row three">
                    <div class="form-group"><label>Jumlah Lantai</label><input type="number" class="form-input" id="f_bgLantai" value="1"></div>
                    <div class="form-group"><label>Kapasitas (Orang)</label><input type="number" class="form-input" id="f_bgKap" placeholder="0"></div>
                    <div class="form-group"><label>Thn Dibangun</label><input type="number" class="form-input" id="f_bgThn" value="${new Date().getFullYear()}"></div>
                </div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Kondisi</label><select class="form-select" id="f_bgKon"><option>Baik</option><option>Rusak Ringan</option><option>Rusak Berat</option></select></div>
                    <div class="form-group"><label>Asal Dana</label><select class="form-select" id="f_bgAsal"><option value="">-- Pilih --</option></select></div>
                </div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Harga Perolehan (Rp)</label><input type="text" class="form-input sp-rupiah-input" id="f_bgHarga" placeholder="0"></div>
                    <div class="form-group"><label>Keterangan</label><textarea class="form-input" id="f_bgKet" rows="2"></textarea></div>
                </div>
                <div class="form-group">
                    <label>Foto Bangunan <small style="color:var(--text-muted);font-weight:400">(Maks. 5 foto, otomatis dikompres ke 500KB)</small></label>
                    <div id="bgFotoList" class="sp-foto-grid"></div>
                    <div class="sp-foto-add" id="bgFotoAdd" onclick="Sarpras._pickBgFoto(${id || 0}, ${tanahId})">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        <span>Upload Foto</span>
                    </div>
                </div>
            `,
            onOpen: () => {
                // Fetch Tanah list
                this.api('tanah.php?action=list&per_page=500').done(res => {
                    const $sel = $('#f_bgTanahId');
                    if (res.data && res.data.data) {
                        res.data.data.forEach(t => $sel.append(`<option value="${t.id}">${t.nama}</option>`));
                    }
                    if (tanahId) $sel.val(tanahId);
                });
                // Fetch Asal Dana
                this.api('referensi.php?action=list&kategori=asal_dana').done(res => {
                    res.data.forEach(r => $('#f_bgAsal').append(`<option value="${r.nama}">${r.nama}</option>`));
                    if (isEdit) $('#f_bgAsal').val(this._tempBgAsal);
                });
                if (isEdit) {
                    this.api(`bangunan.php?action=get&id=${id}`).done(res => {
                        const d = res.data;
                        $('#f_bgNama').val(d.nama); $('#f_bgKode').val(d.kode_bangunan); $('#f_bgLantai').val(d.jumlah_lantai);
                        $('#f_bgP').val(d.panjang_m); $('#f_bgL').val(d.lebar_m); $('#f_bgLuas').val(d.luas_m2);
                        $('#f_bgKap').val(d.kapasitas || ''); $('#f_bgThn').val(d.tahun_dibangun);
                        $('#f_bgKon').val(d.kondisi); $('#f_bgHarga').val(this.formatNumber(d.harga_perolehan));
                        this._tempBgAsal = d.asal_anggaran; $('#f_bgKet').val(d.keterangan);
                        // Load existing photos
                        this._renderBgFotos(d.fotos || [], id, tanahId);
                    });
                }
            },
            onConfirm: () => {
                const data = {
                    id, tanah_id: $('#f_bgTanahId').val(), nama: $('#f_bgNama').val(),
                    kode_bangunan: $('#f_bgKode').val(),
                    luas_m2: $('#f_bgLuas').val(), jumlah_lantai: $('#f_bgLantai').val(),
                    kapasitas: $('#f_bgKap').val(),
                    panjang_m: $('#f_bgP').val(), lebar_m: $('#f_bgL').val(),
                    tahun_dibangun: $('#f_bgThn').val(), kondisi: $('#f_bgKon').val(),
                    harga_perolehan: this.unformatNumber($('#f_bgHarga').val()),
                    asal_anggaran: $('#f_bgAsal').val(), keterangan: $('#f_bgKet').val()
                };
                if (!data.nama || !data.luas_m2) { EModal.toast({type:'error',title:'Wajib diisi',message:'Nama dan Luas harus diisi!'}); return false; }
                this.api(`bangunan.php?action=${isEdit?'update':'create'}`, { method: 'POST', data }).done(() => {
                    EModal.closeAll();
                    if (this.state.currentRoute === 'tanah') {
                        this.refreshAccordionLevel('tanah', tanahId);
                    } else {
                        this.renderBangunan($('#mainContent'), tanahId);
                    }
                });
                return false;
            }
        });
    },

    _renderBgFotos(fotos, bgId, tanahId) {
        let html = '';
        if (fotos && fotos.length) {
            html = fotos.map(f => `
                <div class="sp-foto-item">
                    <img src="${this.state.baseUrl}${String(f.foto_path || '').replace(/^[\\\/]+/, '')}" onclick="window.open(this.src,'_blank')" onerror="this.style.opacity='0.4'; this.title='Gambar tidak ditemukan';">
                    <button class="btn-del" onclick="Sarpras._delBgFoto(${f.id}, ${bgId}, ${tanahId})">&times;</button>
                </div>
            `).join('');
        }
        $('#bgFotoList').html(html);
        // Show/hide upload button based on count
        if (fotos && fotos.length >= 5) {
            $('#bgFotoAdd').hide();
        } else {
            $('#bgFotoAdd').show().attr('onclick', `Sarpras._pickBgFoto(${bgId}, ${tanahId})`);
        }
    },

    _pickBgFoto(bgId, tanahId) {
        if (!bgId || bgId === 0) {
            EModal.toast({type:'info', title:'Info', message:'Simpan data bangunan terlebih dahulu sebelum upload foto.'});
            return;
        }
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const formData = new FormData();
            formData.append('foto', file);
            formData.append('bangunan_id', bgId);
            formData.append('keterangan', 'Foto Bangunan');
            const loader = EModal.loading('Mengupload foto...');
            this.api('bangunan.php?action=upload-foto', { method: 'POST', data: formData }).done(res => {
                EModal.close(loader);
                EModal.toast({title:'Foto Berhasil Diupload'});
                // Reload fotos
                this.api(`bangunan.php?action=get&id=${bgId}`).done(r => this._renderBgFotos(r.data.fotos || [], bgId, tanahId));
            }).fail(xhr => {
                EModal.close(loader);
                EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message || 'Upload gagal'});
            });
        };
        input.click();
    },

    _delBgFoto(fotoId, bgId, tanahId) {
        EModal.confirm({
            title: 'Hapus Foto',
            message: 'Yakin hapus foto ini?',
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus foto...');
                this.api('bangunan.php?action=delete-foto', { method: 'POST', data: { foto_id: fotoId } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || 'Foto bangunan berhasil dihapus.' });
                    this.api(`bangunan.php?action=get&id=${bgId}`).done(r => this._renderBgFotos(r.data.fotos || [], bgId, tanahId));
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus foto bangunan.' });
                });
            }
        });
    },

    delBangunan(id, name, tanahId) {
        EModal.confirm({
            title: 'Hapus Bangunan',
            message: `Yakin hapus <strong>${name}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus bangunan...');
                this.api('bangunan.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Bangunan "${name}" berhasil dihapus.` });
                    if (this.state.currentRoute === 'tanah') {
                        this.refreshAccordionLevel('tanah', tanahId);
                    } else {
                        this.renderBangunan($('#mainContent'), tanahId);
                    }
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus bangunan.' });
                });
            }
        });
    },

    delRuang(id, name, bangunanId) {
        EModal.confirm({
            title: 'Hapus Ruang',
            message: `Yakin hapus <strong>${name}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus ruang...');
                this.api('ruang.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Ruang "${name}" berhasil dihapus.` });
                    if (this.state.currentRoute === 'tanah') {
                        this.refreshAccordionLevel('bangunan', bangunanId);
                    } else {
                        this.renderRuang($('#mainContent'), bangunanId);
                    }
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus ruang.' });
                });
            }
        });
    },

    renderRuang($container, bangunanId) {
        $container.html('<div class="skeleton" style="height:300px"></div>');
        
        const renderView = (judul) => {
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header">
                        <h3>${judul}</h3>
                        <div class="sp-toolbar">
                            <input type="text" class="form-input form-input-sm" style="width:200px; padding: 6px 12px; height: 32px;" placeholder="Cari ruang..." onkeyup="Sarpras.filterTable(this, 'ruangTableData')">
                            <button class="btn btn-primary btn-sm" onclick="Sarpras.formRuang(null, ${bangunanId || 'null'})">Tambah Ruang</button>
                        </div>
                    </div>
                    <div class="sp-card-body">
                        <div class="sp-table-wrapper" id="ruangTable"></div>
                    </div>
                </div>
            `);
            
            this.api(`ruang.php?action=list` + (bangunanId ? `&bangunan_id=${bangunanId}` : '')).done(res => {
                if (!res.data.length) { $('#ruangTable').html('<div class="sp-empty">Belum ada ruang.</div>'); return; }
                let totalLuasRuang = 0;
                res.data.forEach(r => { totalLuasRuang += parseFloat(r.panjang_m || 0) * parseFloat(r.lebar_m || 0); });
                const rows = res.data.map(r => `
                    <tr>
                        <td><strong>${r.nama}</strong><br><small>Kode: ${r.kode_ruang}</small><br><small style="color:var(--primary)">${r.bangunan_nama} &bull; ${r.tanah_nama}</small></td>
                        <td>${r.jenis_ruang}<br><small>Lantai ${r.lantai}</small></td>
                        <td>${r.pj_nama ? `<strong>${r.pj_nama}</strong>` : '<span style="color:#94a3b8; font-style:italic">Tanpa PJ</span>'}</td>
                        <td>${(parseFloat(r.panjang_m||0)*parseFloat(r.lebar_m||0)).toFixed(1)} m²</td>
                        <td><span class="sp-kondisi"><div class="sp-kondisi-dot ${r.kondisi === 'Baik' ? 'baik' : (r.kondisi === 'Rusak Ringan' ? 'rr' : 'rb')}"></div> ${r.kondisi}</span></td>
                        <td>
                            <div class="sp-actions">
                                <button class="sp-btn-icon primary" title="Cetak Laporan" onclick="Sarpras.printReport('detail-per-ruang', {ruang_id: ${r.id}})">
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Lihat Aset" onclick="Sarpras.navigate('sarpras', {ruang_id: ${r.id}})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="3"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Edit" onclick="Sarpras.formRuang(${r.id}, ${r.bangunan_id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                <button class="sp-btn-icon danger" title="Hapus" onclick="Sarpras.delRuang(${r.id}, '${r.nama}', ${r.bangunan_id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                            </div>
                        </td>
                    </tr>
                `).join('');
                $('#ruangTable').html(`
                    <table class="sp-table" id="ruangTableData">
                        <thead>
                            <tr>
                                <th>Ruang (Bangunan & Tanah)</th>
                                <th>Tipe</th>
                                <th>Penanggung Jawab</th>
                                <th>Luas</th>
                                <th>Kondisi</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                    <div class="sp-luas-summary">Total Luas Ruangan: <strong>${totalLuasRuang.toFixed(1)} m²</strong></div>
                `);
            });
        };

        if (bangunanId) {
            this.api(`bangunan.php?action=get&id=${bangunanId}`).done(resB => {
                const b = resB.data;
                this.setBreadcrumbs([
                    { label: 'Tanah', route: 'tanah' },
                    { label: b.tanah_nama, route: 'bangunan', params: { tanah_id: b.tanah_id } },
                    { label: b.nama }
                ]);
                renderView(`Daftar Ruang di ${b.nama}`);
            });
        } else {
            this.setBreadcrumbs([{ label: 'Semua Ruang' }]);
            renderView('Semua Daftar Ruang');
        }
    },

    formRuang(id, bangunanId) {
        const isEdit = id !== null && id !== undefined;
        EModal.form({
            title: isEdit ? 'Edit Ruang' : 'Tambah Ruang',
            form: `
                <style>
                    .sp-pj-cs { position:relative; user-select:none; margin-bottom:4px; }
                    .sp-pj-cs-btn { cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:10px 15px; height:44px; transition:all 0.2s; }
                    .sp-pj-cs-btn:hover { border-color:#3b82f6; box-shadow:0 0 0 3px rgba(59,130,246,0.1); }
                    .sp-pj-cs-btn.active { border-color:#3b82f6; }
                    .sp-pj-cs-dd { display:none; position:absolute; top:calc(100% + 4px); left:0; right:0; background:#fff; border:1px solid #cbd5e1; border-radius:10px; box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:9999; overflow:hidden; max-height:240px; }
                    .sp-pj-cs-search { padding:10px 12px; border-bottom:1px solid #f1f5f9; }
                    .sp-pj-cs-search input { width:100%; padding:8px 10px; border:1px solid #e2e8f0; border-radius:8px; font-size:0.85rem; outline:none; }
                    .sp-pj-cs-search input:focus { border-color:#3b82f6; }
                    .sp-pj-cs-list { max-height:180px; overflow-y:auto; }
                    .sp-pj-cs-opt { padding:10px 14px; cursor:pointer; border-bottom:1px solid #f1f5f9; transition:background 0.15s; }
                    .sp-pj-cs-opt:hover { background:#f1f5f9; }
                    .sp-pj-cs-opt .pj-n { font-weight:600; color:#1e293b; font-size:0.9rem; }
                    .sp-pj-cs-opt .pj-j { font-size:0.75rem; color:#64748b; margin-top:1px; }
                    .sp-pj-cs-opt.none { color:#94a3b8; font-style:italic; font-size:0.85rem; }
                </style>
                <div class="form-group">
                    <label>Bangunan / Gedung <span style="color:var(--danger)">*</span></label>
                    <select class="form-select" id="f_rgBgId" required>
                        <option value="">-- Pilih Bangunan --</option>
                    </select>
                </div>
                <input type="hidden" id="f_rgPjId" value="">
                <input type="hidden" id="f_rgPjJabatan" value="">
                
                <div class="form-group"><label>Nama Ruang</label><input class="form-input" id="f_rgNama" required placeholder="Contoh: Ruang Kelas XII IPA 1"></div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Kode Ruang</label><input class="form-input" id="f_rgKode" placeholder="Contoh: R01-LT1"></div>
                    <div class="form-group"><label>Tipe Ruang</label><select class="form-select" id="f_rgTipe"><option value="">-- Pilih --</option></select></div>
                </div>
                <div class="sp-form-row three">
                    <div class="form-group"><label>Lantai</label><input type="number" class="form-input" id="f_rgLantai" value="1"></div>
                    <div class="form-group"><label>Panjang (m)</label><input type="number" class="form-input sp-calc-luas" id="f_rgP"></div>
                    <div class="form-group"><label>Lebar (m)</label><input type="number" class="form-input sp-calc-luas" id="f_rgL"></div>
                </div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Luas (m²)</label><input type="number" class="form-input" id="f_rgLuas" readonly style="background:#f8f9fa"></div>
                </div>
                <div class="sp-form-row">
                    <div class="form-group"><label>Kapasitas (Orang)</label><input type="number" class="form-input" id="f_rgKap" value="0"></div>
                    <div class="form-group"><label>Kondisi</label><select class="form-select" id="f_rgKon"><option>Baik</option><option>Rusak Ringan</option><option>Rusak Berat</option></select></div>
                </div>
                <div class="form-group"><label>Keterangan</label><textarea class="form-input" id="f_rgKet" rows="2"></textarea></div>
            `,
            onOpen: () => {
                // Fetch Bangunan list
                this.api('bangunan.php?action=list&per_page=1000').done(res => {
                    const $sel = $('#f_rgBgId');
                    if (res.data) {
                        res.data.forEach(b => $sel.append(`<option value="${b.id}">${b.nama} (${b.tanah_nama})</option>`));
                    }
                    if (bangunanId) $sel.val(bangunanId);
                });
                // Fetch Tipe Ruang
                this.api('referensi.php?action=list&kategori=jenis_ruang').done(res => {
                    $('#f_rgTipe').html('<option value="">-- Pilih --</option>');
                    res.data.forEach(r => $('#f_rgTipe').append(`<option value="${r.nama}">${r.nama}</option>`));
                    if (isEdit && this._tempRgTipe) $('#f_rgTipe').val(this._tempRgTipe);
                });

                const checkLuas = () => {
                    const p = parseFloat($('#f_rgP').val()) || 0;
                    const l = parseFloat($('#f_rgL').val()) || 0;
                    $('#f_rgLuas').val((p * l).toFixed(2));
                };
                $(document).on('input.ruangLuas', '#f_rgP, #f_rgL', checkLuas);

                if (isEdit) {
                    this.api(`ruang.php?action=get&id=${id}`).done(res => {
                        const d = res.data;
                        this._tempRgPjId = d.pj_id;
                        $('#f_rgPjId').val(d.pj_id || '');
                        $('#f_rgBgId').val(d.bangunan_id || bangunanId);
                        $('#f_rgNama').val(d.nama); $('#f_rgKode').val(d.kode_ruang);
                        this._tempRgTipe = d.jenis_ruang;
                        $('#f_rgTipe').val(d.jenis_ruang);
                        $('#f_rgLantai').val(d.lantai); $('#f_rgP').val(d.panjang_m); $('#f_rgL').val(d.lebar_m);
                        $('#f_rgLuas').val((parseFloat(d.panjang_m||0)*parseFloat(d.lebar_m||0)).toFixed(2));
                        $('#f_rgKap').val(d.kapasitas); $('#f_rgKon').val(d.kondisi); $('#f_rgKet').val(d.keterangan);
                    });
                }
            },
            onConfirm: () => {
                $(document).off('input.ruangLuas');
                const pjid = $('#f_rgPjId').val() || null;
                const bgId = $('#f_rgBgId').val();
                const data = {
                    id, bangunan_id: bgId, pj_id: pjid, nama: $('#f_rgNama').val(), kode_ruang: $('#f_rgKode').val(),
                    jenis_ruang: $('#f_rgTipe').val(), lantai: $('#f_rgLantai').val(), panjang_m: $('#f_rgP').val(),
                    lebar_m: $('#f_rgL').val(), kapasitas: $('#f_rgKap').val(), kondisi: $('#f_rgKon').val(),
                    keterangan: $('#f_rgKet').val()
                };
                if (!data.nama) { EModal.toast({type:'error',title:'Perhatian',message:'Nama Ruang wajib diisi!'}); return false; }
                this.api(`ruang.php?action=${isEdit?'update':'create'}`, { method: 'POST', data }).done(() => {
                    EModal.closeAll();
                    if (this.state.currentRoute === 'tanah') {
                        this.refreshAccordionLevel('bangunan', bgId);
                    } else {
                        // Keep current filtering state if any
                        this.renderRuang($('#mainContent'), this.state.params.bangunan_id || null);
                    }
                }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message:xhr.responseJSON?.message}));
                return false;
            }
        });
    },

    /**
     * PAGE: SARPRAS (INVENTARIS)
     */
    renderSarpras($container, ruangId) {
        if (!ruangId) return this.navigate('tanah');
        $container.html('<div class="skeleton" style="height:300px"></div>');
        this.api(`ruang.php?action=get&id=${ruangId}`).done(resRuang => {
            const r = resRuang.data;
            const pjHtml = r.pj_nama ? `<div style="font-size:0.8rem; font-weight:normal; color:var(--text-light); margin-top:4px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="vertical-align:text-bottom; margin-right:4px"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg> PJ: <strong>${r.pj_nama}</strong> ${r.pj_nip ? `(${r.pj_nip})` : ''}</div>` : '';
            const ruangType = String(r.jenis_ruang || '').trim();
            const ruangName = String(r.nama || '').trim();
            const canImportBuku = /perpustak/i.test(ruangType) || /perpustak/i.test(ruangName);
            
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header">
                        <div>
                            <h3>Inventaris di ${r.nama}</h3>
                            ${pjHtml}
                        </div>
                        <div class="sp-toolbar" style="flex-wrap:wrap; gap:6px;">
                            <input type="text" id="ruangAssetLiveSearch" class="form-input form-input-sm" style="width:185px; padding: 6px 12px; height: 32px;" placeholder="Cari barang...">
                            ${canImportBuku ? `<button class="btn btn-secondary btn-sm" onclick="Sarpras.formImportBuku(${ruangId})">Import Buku</button>` : ''}
                            <button class="btn btn-secondary btn-sm" onclick="Sarpras.formCopySarpras(${ruangId})">Salin Aset</button>
                            
                            <button class="btn btn-primary btn-sm" onclick="Sarpras.formSarpras(null, ${ruangId})">+ Tambah Barang</button>
                            <button class="btn btn-secondary btn-sm" onclick="Sarpras.formSarpras(null, ${ruangId}, 'ahp-bhp')">+ Alat</button>
                            <button class="btn btn-secondary btn-sm" onclick="Sarpras.formSarpras(null, ${ruangId}, 'angkutan')">+ Angkutan</button>
                            <button class="btn btn-secondary btn-sm" onclick="Sarpras.formSarpras(null, ${ruangId}, 'buku')">+ Buku</button>
                        </div>
                    </div>
                    <div class="sp-card-body">
                        <div class="sp-table-wrapper" id="sarprasTable"><div class="skeleton" style="height:200px"></div></div>
                    </div>
                </div>
            `);
            
            let searchTimer;
            $('#ruangAssetLiveSearch').on('input', (e) => {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => {
                    this._loadRuangSarprasTable(ruangId, 1, $(e.target).val());
                }, 350);
            });
            
            this._loadRuangSarprasTable(ruangId, 1, '');
        });
    },

    _renderServerPagination($container, opts) {
        const page = Math.max(1, parseInt(opts.page || 1, 10));
        const perPage = Math.max(1, parseInt(opts.perPage || 50, 10));
        const total = Math.max(0, parseInt(opts.total || 0, 10));
        const totalPages = Math.max(1, parseInt(opts.totalPages || Math.ceil(total / perPage) || 1, 10));
        if (total === 0) return;

        const startIdx = (page - 1) * perPage + 1;
        const endIdx = Math.min(page * perPage, total);

        let pageButtonsHtml = '';
        const maxVisible = 5;
        let startP = Math.max(1, page - 2);
        let endP = Math.min(totalPages, startP + maxVisible - 1);
        if (endP - startP < maxVisible - 1) startP = Math.max(1, endP - maxVisible + 1);

        if (startP > 1) {
            pageButtonsHtml += `<button type="button" class="table-page-number-btn" data-page="1">1</button>`;
            if (startP > 2) pageButtonsHtml += `<span class="table-page-ellipsis">&hellip;</span>`;
        }
        for (let p = startP; p <= endP; p++) {
            pageButtonsHtml += `<button type="button" class="table-page-number-btn ${p === page ? 'active' : ''}" data-page="${p}">${p}</button>`;
        }
        if (endP < totalPages) {
            if (endP < totalPages - 1) pageButtonsHtml += `<span class="table-page-ellipsis">&hellip;</span>`;
            pageButtonsHtml += `<button type="button" class="table-page-number-btn" data-page="${totalPages}">${totalPages}</button>`;
        }

        const $pg = $(`
            <div class="table-pagination-wrapper sp-server-pagination">
                <div class="table-pagination-left">
                    <span>Tampilkan</span>
                    <select class="table-page-size-select" aria-label="Jumlah baris per halaman">
                        <option value="10" ${perPage === 10 ? 'selected' : ''}>10</option>
                        <option value="25" ${perPage === 25 ? 'selected' : ''}>25</option>
                        <option value="50" ${perPage === 50 ? 'selected' : ''}>50</option>
                        <option value="100" ${perPage === 100 ? 'selected' : ''}>100</option>
                        <option value="5000" ${perPage >= 500 ? 'selected' : ''}>Semua</option>
                    </select>
                    <span>baris &bull; Menampilkan <strong>${startIdx}</strong>&ndash;<strong>${endIdx}</strong> dari <strong>${total}</strong> data</span>
                </div>
                <div class="table-pagination-right">
                    <button type="button" class="table-page-btn btn-prev" ${page <= 1 ? 'disabled' : ''}>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:middle;margin-right:4px;"><polyline points="15 18 9 12 15 6"></polyline></svg>Sebelumnya
                    </button>
                    <div class="table-page-numbers">${pageButtonsHtml}</div>
                    <button type="button" class="table-page-btn btn-next" ${page >= totalPages ? 'disabled' : ''}>
                        Berikutnya<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:middle;margin-left:4px;"><polyline points="9 18 15 12 9 6"></polyline></svg>
                    </button>
                </div>
            </div>
        `);

        $pg.find('.table-page-size-select').on('change', function() {
            const newSize = parseInt($(this).val(), 10) || 50;
            if (typeof opts.onChange === 'function') opts.onChange(1, newSize);
        });
        $pg.find('.btn-prev').on('click', function() {
            if (page > 1 && typeof opts.onChange === 'function') opts.onChange(page - 1, perPage);
        });
        $pg.find('.btn-next').on('click', function() {
            if (page < totalPages && typeof opts.onChange === 'function') opts.onChange(page + 1, perPage);
        });
        $pg.find('.table-page-number-btn').on('click', function() {
            const targetP = parseInt($(this).attr('data-page'), 10);
            if (targetP && targetP !== page && typeof opts.onChange === 'function') opts.onChange(targetP, perPage);
        });

        $container.append($pg);
    },

    _loadRuangSarprasTable(ruangId, page, searchKeyword = '', customPerPage = null) {
        $('#sarprasTable').html('<div class="skeleton" style="height:200px"></div>');
        if (customPerPage !== null) this.state.ruangPerPage = parseInt(customPerPage, 10) || 100;
        const perPage = this.state.ruangPerPage || 100;
        let apiEndpoint = `sarpras.php?action=list&ruang_id=${ruangId}&per_page=${perPage}&page=${page}`;
        if (searchKeyword) {
            apiEndpoint += `&search=${encodeURIComponent(searchKeyword.trim())}`;
        }

        this.api(apiEndpoint).done(res => {
            if (!res.data.data || !res.data.data.length) { 
                $('#sarprasTable').html('<div class="sp-empty">Belum ada barang di ruang ini.</div>'); 
                return; 
            }
            const rows = res.data.data.map(s => {
                const groupBadge = this.getAssetGroupBadge(s.grup_pintasan);
                return `
                <tr>
                    <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                            ${this.renderPhotoThumb(s.foto_utama, s.nama)}
                            <div>
                                <strong>${s.nama}</strong><br><small style="color:var(--text-muted)">${s.kode_inventaris}</small>
                            </div>
                        </div>
                    </td>
                    <td>${s.kategori_nama}${groupBadge}</td>
                    <td>${s.jumlah} Unit</td>
                    <td>
                        <div style="font-size:0.7rem">
                            <span style="color:var(--success)">B: ${s.kondisi_baik}</span> | 
                            <span style="color:var(--warning)">RR: ${s.kondisi_rusak_ringan}</span> | 
                            <span style="color:var(--danger)">RB: ${s.kondisi_rusak_berat}</span>
                        </div>
                    </td>
                    <td>
                        <div class="sp-actions">
                            <button class="sp-btn-icon" title="Detail" onclick="Sarpras.navigate('sarpras-detail', {id: ${s.id}})">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                            </button>
                            <button class="sp-btn-icon" onclick="Sarpras.formSarpras(${s.id}, ${ruangId})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="sp-btn-icon danger" onclick="Sarpras.delSarpras(${s.id}, '${s.nama.replace(/'/g, "\\'")}', ${ruangId})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>
            `;
            }).join('');
            
            $('#sarprasTable').html(`<table class="sp-table no-pagination" data-no-paginate="true" id="sarprasTableData"><thead><tr><th>Nama / Kode</th><th>Kategori</th><th>Jml</th><th>Kondisi</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
            
            this._renderServerPagination($('#sarprasTable'), {
                page: res.data.page,
                perPage: perPage,
                total: res.data.total,
                totalPages: res.data.total_pages,
                onChange: (newPage, newSize) => {
                    this._loadRuangSarprasTable(ruangId, newPage, $('#ruangAssetLiveSearch').val() || '', newSize);
                }
            });
        });
    },

    /**
     * Helper: Get asset group badge HTML based on grup_pintasan
     */
    getAssetGroupBadge(grupKode) {
        if (grupKode === 'ahp-bhp') return '<div style="margin-top:3px"><span style="display:inline-block;font-size:0.65rem;padding:2px 8px;border-radius:20px;background:#FEF3C7;color:#92400E;font-weight:600;">Alat</span></div>';
        if (grupKode === 'angkutan') return '<div style="margin-top:3px"><span style="display:inline-block;font-size:0.65rem;padding:2px 8px;border-radius:20px;background:#DBEAFE;color:#1E40AF;font-weight:600;">Angkutan</span></div>';
        if (grupKode === 'buku') return '<div style="margin-top:3px"><span style="display:inline-block;font-size:0.65rem;padding:2px 8px;border-radius:20px;background:#D1FAE5;color:#065F46;font-weight:600;">Buku</span></div>';
        return '';
    },

    renderAssetGroup($container, group, page = 1) {
        let route = this.state.currentRoute;
        let title = '';
        if (route === 'ahp-bhp') { title = 'Alat'; }
        else if (route === 'angkutan') { title = 'Angkutan'; }
        else if (route === 'buku') { title = 'Buku'; }

        const isAngkutan = route === 'angkutan';
        let needsLayout = $container.find('#groupTable').length === 0 || $container.find('.sp-card-header h3').text() !== title;

        if (needsLayout) {
            let addBtnAction = `Sarpras.formSarpras(null, null, '${route}')`;
            let addBtnLabel = '+ Tambah Barang';
            let extraBtn = '';

            if (route === 'ahp-bhp') {
                extraBtn = `<button class="btn btn-secondary btn-sm" onclick="Sarpras.modalLaporanBarangMasuk('ahp-bhp')" style="display:inline-flex; align-items:center; gap:6px;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                    Laporan Barang Masuk
                </button>`;
            } else if (isAngkutan) {
                addBtnAction = 'Sarpras.formAngkutan()';
                addBtnLabel = '+ Tambah Kendaraan';
            } else if (route === 'buku') {
                addBtnAction = 'Sarpras.formBuku()';
                addBtnLabel = '+ Tambah Buku';
                extraBtn = '<button class="btn btn-secondary btn-sm" onclick="Sarpras.formImportBuku(null)">Import (CSV)</button>';
            }

            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                        <h3 style="margin:0">${title}</h3>
                        <div class="sp-toolbar" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                            <div class="sp-search-box" style="position:relative;">
                                <input type="text" id="assetLiveSearch" placeholder="Cari nama / kode / merk..." style="padding:6px 12px 6px 30px; border-radius:20px; border:1px solid #cbd5e1; font-size:13px; width:220px; outline:none; transition: border-color 0.2s;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position:absolute; left:10px; top:8px; width:14px; height:14px; color:#94a3b8;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            </div>
                            ${extraBtn}
                            <button class="btn btn-primary btn-sm" onclick="${addBtnAction}">${addBtnLabel}</button>
                        </div>
                    </div>
                    <div class="sp-card-body">
                        <div class="sp-table-wrapper" id="groupTable"><div class="skeleton" style="height:200px"></div></div>
                    </div>
                </div>
            `);

            let searchTimer;
            $('#assetLiveSearch').on('input', (e) => {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => {
                    this._loadAssetGroupData(route, 1, $(e.target).val());
                }, 350);
            });
        }

        this._loadAssetGroupData(route, page, $('#assetLiveSearch').val() || '');
    },

    _loadAssetGroupData(route, page, searchKeyword, customPerPage = null) {
        const isAngkutan = route === 'angkutan';
        const isBuku = route === 'buku';
        if (customPerPage !== null) this.state.groupPerPage = parseInt(customPerPage, 10) || 50;
        const perPage = this.state.groupPerPage || 50;

        $('#groupTable').html('<div class="skeleton" style="height:200px"></div>');
        
        let apiEndpoint = `sarpras.php?action=list&ruang_id=0&grup=${encodeURIComponent(route)}&per_page=${perPage}&page=${page}`;
        if (searchKeyword) {
            apiEndpoint += `&search=${encodeURIComponent(searchKeyword.trim())}`;
        }

        this.api(apiEndpoint).done(res => {
            const items = res.data.data || [];
            if (!items.length) { 
                $('#groupTable').html('<div class="sp-empty">Belum ada data di grup ini. Silakan tambah barang baru.</div>'); 
                return; 
            }

            if (isAngkutan) {
                // === ANGKUTAN TABLE ===
                const rows = items.map(s => `
                    <tr>
                        <td>
                            <div style="display:flex; align-items:center; gap:10px;">
                                ${this.renderPhotoThumb(s.foto_utama, s.nama)}
                                <div>
                                    <strong>${this.escapeHtml(s.nama)}</strong><br>
                                    <small style="color:var(--text-muted)">${this.escapeHtml(s.kode_inventaris)}</small>
                                    ${(parseInt(s.jumlah_penerimaan || 0, 10) > 1) ? `<div><a href="javascript:void(0)" onclick="Sarpras.navigate('sarpras-detail', {id: ${s.id}})" style="display:inline-block;margin-top:3px;font-size:0.68rem;font-weight:700;padding:1px 7px;border-radius:999px;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;text-decoration:none;">${s.jumlah_penerimaan} penerimaan${(Array.isArray(s.tahun_penerimaan) && s.tahun_penerimaan.length) ? ' (' + s.tahun_penerimaan.join(', ') + ')' : ''}</a></div>` : ''}
                                </div>
                            </div>
                        </td>
                        <td>${s.jenis_sarana || s.kategori_nama || '-'}</td>
                        <td>${s.merk || '-'}</td>
                        <td style="text-align:center">
                            <span style="font-weight:700; color:var(--primary); background:#eff6ff; padding:3px 10px; border-radius:6px; font-size:0.85rem;">${s.no_polisi || '-'}</span>
                        </td>
                        <td style="text-align:center"><strong>${s.total_batch || s.jumlah}</strong></td>
                        <td style="text-align:center; color:var(--primary)">${s.terpakai_batch || 0}</td>
                        <td style="text-align:center; color:var(--warning)"><strong>${s.jumlah}</strong></td>
                        <td>
                            <div class="sp-actions">
                                <button class="sp-btn-icon" style="color:#059669; background:rgba(5,150,105,0.08); border-radius:6px;" title="Beli Lagi / Tambah Unit Gudang" onclick="Sarpras.formRestock(${s.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Detail" onclick="Sarpras.navigate('sarpras-detail', {id: ${s.id}})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Edit" onclick="Sarpras.formAngkutan(${s.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                </button>
                                <button class="sp-btn-icon danger" title="Hapus" onclick="Sarpras.delSarprasGroup(${s.id}, '${s.nama.replace(/'/g, "\\'")}', ${s.terpakai_batch || 0})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('');
                $('#groupTable').html(`<table class="sp-table no-pagination" data-no-paginate="true"><thead><tr><th>Nama / Kode</th><th>Jenis</th><th>Merk</th><th style="text-align:center">No. Polisi</th><th style="text-align:center">Total (Gudang+Ruang)</th><th style="text-align:center">Didistribusi</th><th style="text-align:center">Sisa Gudang</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
            } else if (isBuku) {
                // === BUKU TABLE ===
                const rows = items.map(s => `
                    <tr>
                        <td>
                            <div style="display:flex; align-items:center; gap:10px;">
                                ${this.renderPhotoThumb(s.foto_utama, s.judul_buku || s.nama)}
                                <div>
                                    <strong>${s.judul_buku || s.nama}</strong><br>
                                    <small style="color:var(--text-muted)">${s.kode_inventaris}</small>
                                </div>
                            </div>
                        </td>
                        <td>${s.pengarang || '-'}</td>
                        <td>${s.penerbit || '-'}</td>
                        <td style="text-align:center"><strong>${s.total_batch || s.jumlah}</strong></td>
                        <td style="text-align:center; color:var(--primary)">${s.terpakai_batch || 0}</td>
                        <td style="text-align:center; color:var(--warning)"><strong>${s.jumlah}</strong></td>
                        <td>
                            <div class="sp-actions">
                                <button class="sp-btn-icon" style="color:#059669; background:rgba(5,150,105,0.08); border-radius:6px;" title="Beli Lagi / Tambah Eksemplar Buku" onclick="Sarpras.formRestock(${s.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Detail" onclick="Sarpras.navigate('sarpras-detail', {id: ${s.id}})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Edit" onclick="Sarpras.formBuku(${s.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                </button>
                                <button class="sp-btn-icon danger" title="Hapus" onclick="Sarpras.delSarprasGroup(${s.id}, '${(s.judul_buku || s.nama).replace(/'/g, "\\'")}', ${s.terpakai_batch || 0})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('');
                $('#groupTable').html(`<table class="sp-table no-pagination" data-no-paginate="true"><thead><tr><th>Judul / Kode</th><th>Pengarang</th><th>Penerbit</th><th style="text-align:center">Total (Gudang+Ruang)</th><th style="text-align:center">Didistribusi</th><th style="text-align:center">Sisa Gudang</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
            } else {
                // === AHP/BHP TABLE ===
                const rows = items.map(s => `
                    <tr>
                        <td>
                            <div style="display:flex; align-items:center; gap:10px;">
                                ${this.renderPhotoThumb(s.foto_utama, s.nama)}
                                <div>
                                    <strong>${this.escapeHtml(s.nama)}</strong><br>
                                    <small style="color:var(--text-muted)">${this.escapeHtml(s.kode_inventaris)}</small>
                                    ${(parseInt(s.jumlah_penerimaan || 0, 10) > 1) ? `<div><a href="javascript:void(0)" onclick="Sarpras.navigate('sarpras-detail', {id: ${s.id}})" style="display:inline-block;margin-top:3px;font-size:0.68rem;font-weight:700;padding:1px 7px;border-radius:999px;background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;text-decoration:none;">${s.jumlah_penerimaan} penerimaan${(Array.isArray(s.tahun_penerimaan) && s.tahun_penerimaan.length) ? ' (' + s.tahun_penerimaan.join(', ') + ')' : ''}</a></div>` : ''}
                                </div>
                            </div>
                        </td>
                        <td>${s.kategori_nama}</td>
                        <td>${s.merk || '-'}</td>
                        <td style="text-align:center"><strong>${s.total_batch || s.jumlah}</strong></td>
                        <td style="text-align:center; color:var(--primary)">${s.terpakai_batch || 0}</td>
                        <td style="text-align:center; color:var(--warning)"><strong>${s.jumlah}</strong></td>
                        <td>
                            <div class="sp-actions">
                                <button class="sp-btn-icon" style="color:#059669; background:rgba(5,150,105,0.08); border-radius:6px;" title="Beli Lagi / Tambah Stok Gudang" onclick="Sarpras.formRestock(${s.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                </button>
                                <button class="sp-btn-icon" style="color:#2563eb; background:rgba(37,99,235,0.08); border-radius:6px;" title="Catat Penggunaan / Distribusi" onclick="Sarpras.formPenggunaanAhp(${s.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Detail" onclick="Sarpras.navigate('sarpras-detail', {id: ${s.id}})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                </button>
                                <button class="sp-btn-icon" title="Edit" onclick="Sarpras.formSarpras(${s.id}, null, '${route}')">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                </button>
                                <button class="sp-btn-icon danger" title="Hapus" onclick="Sarpras.delSarprasGroup(${s.id}, '${s.nama.replace(/'/g, "\\'")}', ${s.terpakai_batch || 0})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                </button>
                            </div>
                        </td>
                    </tr>
                `).join('');
                $('#groupTable').html(`<table class="sp-table no-pagination" data-no-paginate="true"><thead><tr><th>Barang / Kode</th><th>Kategori</th><th>Merk</th><th style="text-align:center">Total (Gudang+Ruang)</th><th style="text-align:center">Didistribusi</th><th style="text-align:center">Sisa Gudang</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
            }

            this._renderServerPagination($('#groupTable'), {
                page: res.data.page,
                perPage: perPage,
                total: res.data.total,
                totalPages: res.data.total_pages,
                onChange: (newPage, newSize) => {
                    this._loadAssetGroupData(route, newPage, $('#assetLiveSearch').val() || '', newSize);
                }
            });
        });
    },

    /**
     * FORM: CATAT PENGGUNAAN / DISTRIBUSI AHP & BHP
     * Mencegah penggunaan melebihi stok (jangan mines) dengan notifikasi jelas.
     */
    formPenggunaanAhp(id) {
        const loader = EModal.loading('Memuat data stok barang...');
        $.when(
            this.api(`sarpras.php?action=get&id=${id}`),
            this.api('ruang.php?action=all')
        ).done((resItem, resRuang) => {
            EModal.close(loader);
            const item = resItem[0]?.data;
            const rooms = resRuang[0]?.data || [];
            if (!item) {
                EModal.toast({ type: 'error', title: 'Error', message: 'Data barang tidak ditemukan.' });
                return;
            }

            const stokGudang = parseInt(item.jumlah || 0);
            if (stokGudang <= 0) {
                EModal.toast({ 
                    type: 'warning', 
                    title: 'Stok Gudang Habis', 
                    message: `Stok "${item.nama}" di gudang sudah 0 (habis). Tidak dapat melakukan penggunaan lagi.` 
                });
                return;
            }

            const roomOpts = rooms.map(r => `<option value="${r.id}">${this.escapeHtml(r.tanah_nama)} - ${this.escapeHtml(r.bangunan_nama)} - ${this.escapeHtml(r.nama)}</option>`).join('');

            EModal.form({
                title: 'Catat Penggunaan / Distribusi AHP & BHP',
                size: 'md',
                form: `
                    <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:12px 16px; margin-bottom:16px;">
                        <div style="font-weight:700; color:#1e3a8a; font-size:1rem;">${this.escapeHtml(item.nama)}</div>
                        <div style="font-size:0.8rem; color:#3b82f6; margin-top:2px;">Kode: <strong>${this.escapeHtml(item.kode_inventaris)}</strong> | Kategori: ${this.escapeHtml(item.kategori_nama || '-')}</div>
                        <div style="display:flex; align-items:center; justify-content:space-between; margin-top:10px; padding-top:8px; border-top:1px dashed #bfdbfe;">
                            <span style="font-size:0.85rem; color:#1e3a8a; font-weight:600;">Sisa Stok Gudang Tersedia:</span>
                            <span style="font-size:1.1rem; font-weight:800; color:#2563eb; background:#fff; padding:2px 12px; border-radius:20px; border:1px solid #93c5fd;">${stokGudang} Unit</span>
                        </div>
                    </div>

                    <div class="form-group">
                        <label>Tujuan Distribusi / Penggunaan <span style="color:var(--danger)">*</span></label>
                        <select class="form-select" id="f_useRuangId">
                            <option value="">-- Habis Pakai Langsung (Tanpa Ruangan) --</option>
                            ${roomOpts}
                        </select>
                        <small style="color:var(--text-muted); display:block; margin-top:3px;">Pilih ruangan jika didistribusikan ke kelas/ruangan, atau pilih 'Habis Pakai Langsung' jika barang langsung dikonsumsi.</small>
                    </div>

                    <div class="form-group">
                        <label>Jumlah Digunakan <span style="color:var(--danger)">*</span> <small style="color:var(--primary); font-weight:600;">(Maksimal: ${stokGudang})</small></label>
                        <input type="number" class="form-input" id="f_useJumlah" value="1" min="1" max="${stokGudang}" style="font-size:1.1rem; font-weight:700;">
                        <div id="useStockAlert" style="display:none; color:#dc2626; background:#fee2e2; border:1px solid #fecaca; border-radius:6px; padding:6px 10px; font-size:0.8rem; font-weight:600; margin-top:6px;">
                            ⚠️ Penggunaan melebihi stok yang tersedia! Stok tidak boleh minus.
                        </div>
                    </div>

                    <div class="form-group">
                        <label>Keperluan / Catatan Penggunaan</label>
                        <input type="text" class="form-input" id="f_useKeterangan" placeholder="Cth: Pembagian spidol kelas, Kertas ujian semester, dll">
                    </div>
                `,
                onOpen: () => {
                    const checkLiveStock = () => {
                        const val = parseInt($('#f_useJumlah').val() || 0);
                        if (val > stokGudang || val <= 0) {
                            $('#useStockAlert').show();
                            if (val > stokGudang) {
                                $('#useStockAlert').text(`⚠️ Jumlah (${val}) melebihi stok gudang (${stokGudang})! Stok tidak boleh minus.`);
                            } else {
                                $('#useStockAlert').text('⚠️ Jumlah penggunaan minimal 1!');
                            }
                        } else {
                            $('#useStockAlert').hide();
                        }
                    };
                    $('#f_useJumlah').on('input change keyup', checkLiveStock);
                },
                onConfirm: () => {
                    const jml = parseInt($('#f_useJumlah').val() || 0);
                    if (jml <= 0) {
                        EModal.toast({ type: 'error', title: 'Input Tidak Valid', message: 'Jumlah penggunaan minimal 1.' });
                        return false;
                    }
                    if (jml > stokGudang) {
                        EModal.toast({ 
                            type: 'error', 
                            title: 'Stok Tidak Mencukupi', 
                            message: `Penggunaan (${jml}) melebihi stok gudang (${stokGudang})! Stok tidak boleh minus.` 
                        });
                        return false;
                    }

                    const postData = {
                        sarpras_id: id,
                        ruang_id: $('#f_useRuangId').val() || '',
                        jumlah: jml,
                        keterangan: ($('#f_useKeterangan').val() || '').trim()
                    };

                    const savingLoader = EModal.loading('Menyimpan penggunaan barang...');
                    this.api('sarpras.php?action=distribusi-ahp', { method: 'POST', data: postData }).done(res => {
                        EModal.close(savingLoader);
                        EModal.closeAll();
                        EModal.toast({ 
                            type: 'success', 
                            title: 'Berhasil', 
                            message: res.message || 'Penggunaan barang berhasil dicatat.' 
                        });
                        this._loadAssetGroupData('ahp-bhp', 1, $('#assetLiveSearch').val() || '');
                    }).fail(xhr => {
                        EModal.close(savingLoader);
                        EModal.toast({ 
                            type: 'error', 
                            title: 'Gagal Mencatat', 
                            message: xhr.responseJSON?.message || 'Terjadi kesalahan saat mencatat penggunaan barang.' 
                        });
                    });
                    return false;
                }
            });
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal memuat data barang.' });
        });
    },

    /**
     * FORM: BELI LAGI / TAMBAH STOK GUDANG (RESTOCK)
     * Menambahkan pembelian baru dari barang yang sudah ada ke gudang (stok gudang bertambah),
     * mempertahankan kode inventaris yang sama sehingga Total, Distribusi, dan Sisa Gudang terkonsolidasi.
     */
    formRestock(id) {
        const loader = EModal.loading('Memuat data barang...');
        this.api(`sarpras.php?action=get&id=${id}`).done(res => {
            EModal.close(loader);
            const item = res.data;
            if (!item) {
                EModal.toast({ type: 'error', title: 'Error', message: 'Data barang tidak ditemukan.' });
                return;
            }

            const stokGudang = parseInt(item.jumlah || 0);

            EModal.form({
                title: 'Beli Lagi / Tambah Stok Gudang',
                size: 'md',
                form: `
                    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:14px 16px; margin-bottom:18px;">
                        <div style="font-weight:700; color:#166534; font-size:1.05rem;">${this.escapeHtml(item.nama)}</div>
                        <div style="font-size:0.8rem; color:#15803d; margin-top:3px;">
                            Kode: <strong style="font-family:monospace;">${this.escapeHtml(item.kode_inventaris)}</strong> | Kategori: ${this.escapeHtml(item.kategori_nama || '-')}
                        </div>
                        <div style="display:flex; align-items:center; justify-content:space-between; margin-top:10px; padding-top:8px; border-top:1px dashed #bbf7d0;">
                            <span style="font-size:0.85rem; color:#166534; font-weight:600;">Sisa Stok di Gudang Saat Ini:</span>
                            <span style="font-size:1.15rem; font-weight:800; color:#15803d; background:#fff; padding:2px 14px; border-radius:20px; border:1px solid #86efac;">${stokGudang} Unit</span>
                        </div>
                    </div>

                    <div class="sp-form-row">
                        <div class="form-group">
                            <label>Jumlah Beli Baru (Unit) <span style="color:var(--danger)">*</span></label>
                            <input type="number" class="form-input" id="f_rsJml" value="1" min="1" style="font-size:1.1rem; font-weight:700;">
                        </div>
                        <div class="form-group">
                            <label>Harga Satuan Beli (Rp)</label>
                            <input type="text" class="form-input sp-rupiah-input" id="f_rsHarga" value="${this.formatNumber(item.harga_perolehan || 0)}">
                        </div>
                    </div>

                    <div class="sp-form-row">
                        <div class="form-group">
                            <label>Tanggal Perolehan / Pembelian</label>
                            <input type="date" class="form-input" id="f_rsTgl" value="${new Date().toISOString().split('T')[0]}">
                        </div>
                        <div class="form-group">
                            <label>Status Kondisi Baik</label>
                            <input type="number" class="form-input" id="f_rsBaik" value="1" min="0">
                        </div>
                    </div>

                    <div class="sp-form-row">
                        <div class="form-group">
                            <label>Merk / Model (Batch Ini)</label>
                            <input type="text" class="form-input" id="f_rsMerk" value="${this.escapeHtml(item.merk || '')}" placeholder="Cth: Samsung, BenQ, dll">
                        </div>
                        <div class="form-group">
                            <label>Asal Dana (Batch Ini)</label>
                            <input type="text" class="form-input" id="f_rsAsal" value="${this.escapeHtml(item.asal_perolehan || 'Dana BOS')}" placeholder="Cth: Dana BOS, APBD, Hibah">
                        </div>
                    </div>

                    <div class="form-group">
                        <label>Spesifikasi (Batch Ini)</label>
                        <textarea class="form-input" id="f_rsSpek" rows="2" placeholder="Spesifikasi penerimaan ini (boleh berbeda dari penerimaan sebelumnya)...">${this.escapeHtml(item.spesifikasi || '')}</textarea>
                    </div>

                    <div class="form-group">
                        <label>Catatan / Keterangan Pembelian</label>
                        <input type="text" class="form-input" id="f_rsKet" placeholder="Cth: Pengadaan baru, Pembelian tambahan BOS, dll">
                    </div>
                `,
                onOpen: () => {
                    $('#f_rsJml').on('input change keyup', function() {
                        const val = parseInt($(this).val() || 0);
                        if (val > 0) {
                            $('#f_rsBaik').val(val);
                        }
                    });
                },
                onConfirm: () => {
                    const jml = parseInt($('#f_rsJml').val() || 0);
                    if (jml <= 0) {
                        EModal.toast({ type: 'error', title: 'Input Tidak Valid', message: 'Jumlah pembelian baru minimal 1.' });
                        return false;
                    }

                    const cleanedHarga = ($('#f_rsHarga').val() || '0').replace(/\./g, '');
                    const postData = {
                        source_id: item.id,
                        ruang_id: '',
                        kategori_id: item.kategori_id,
                        nama: item.nama,
                        kode_inventaris: item.kode_inventaris,
                        merk: ($('#f_rsMerk').val() || '').trim(),
                        spesifikasi: ($('#f_rsSpek').val() || '').trim(),
                        asal_perolehan: ($('#f_rsAsal').val() || '').trim(),
                        jumlah: jml,
                        kondisi_baik: parseInt($('#f_rsBaik').val() || jml),
                        kondisi_rusak_ringan: 0,
                        kondisi_rusak_berat: 0,
                        tanggal_perolehan: $('#f_rsTgl').val() || new Date().toISOString().split('T')[0],
                        harga_perolehan: cleanedHarga,
                        keterangan: ($('#f_rsKet').val() || '').trim(),
                        grup_pintasan: item.grup_pintasan || ''
                    };

                    const savingLoader = EModal.loading('Menambahkan stok barang ke gudang...');
                    this.api('sarpras.php?action=create', { method: 'POST', data: postData }).done(res => {
                        EModal.close(savingLoader);
                        if (!res || res.success === false) {
                            EModal.toast({
                                type: 'error',
                                title: 'Gagal Menambah Stok',
                                message: (res && res.message) ? res.message : 'Gagal menyimpan penambahan stok.'
                            });
                            return;
                        }
                        EModal.closeAll();
                        EModal.toast({ 
                            type: 'success', 
                            title: 'Berhasil Beli / Tambah Stok', 
                            message: res.message || `Stok "${item.nama}" berhasil ditambahkan ke gudang.`,
                            duration: 4000
                        });
                        this.loadRouteFromHash();
                    }).fail(xhr => {
                        EModal.close(savingLoader);
                        EModal.toast({ 
                            type: 'error', 
                            title: 'Gagal Menambah Stok', 
                            message: xhr.responseJSON?.message || 'Terjadi kesalahan saat menambah stok.' 
                        });
                    });
                    return false;
                }
            });
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal memuat data barang.' });
        });
    },

    /**
     * Delete aset dari halaman Grup Aset Pintasan, lalu refresh tabel grup
     */
    delSarprasGroup(id, name, terpakaiBatch = 0) {
        if (parseInt(terpakaiBatch || 0, 10) > 0) {
            EModal.alert({
                title: 'Barang Sudah Terdistribusi',
                type: 'warning',
                message: `Data <strong>${this.escapeHtml(name)}</strong> sudah terdistribusi ke ruangan sebanyak <strong>${terpakaiBatch} unit</strong>.<br><br>Jika ingin menghapus barang yang sudah terdistribusi, silakan klik tombol <strong>Detail (ikon mata)</strong> untuk melihat lokasinya lalu hapus terlebih dahulu di masing-masing lokasi / ruangan.`
            });
            return;
        }
        EModal.confirm({
            title: 'Hapus Barang',
            message: `Yakin hapus <strong>${this.escapeHtml(name)}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus data barang...');
                this.api('sarpras.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Barang "${name}" berhasil dihapus.` });
                    this.loadRouteFromHash(); // Refresh current group page
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.alert({ title: 'Tidak Dapat Dihapus', type: 'warning', message: xhr.responseJSON?.message || 'Gagal menghapus data barang.' });
                });
            }
        });
    },

    /**
     * FORM: ANGKUTAN (Dedicated Vehicle Form)
     */
    formAngkutan(id = null) {
        const isEdit = id !== null && id !== undefined;

        $.when(
            this.api('manage.php?entity=kategori&action=list'),
            this.api('referensi.php?action=list&kategori=asal_dana')
        ).done((resKat, resAsal) => {
            const kData = (resKat && resKat[0] && resKat[0].data) ? resKat[0].data : [];
            const asalData = (resAsal && resAsal[0] && resAsal[0].data) ? resAsal[0].data : [];
            const jenisOptions = [
                'Bis Sekolah',
                'Mobil Bak Terbuka',
                'Mobil Dinas',
                'Mobil Truk',
                'Motor',
                'Perahu',
                'Sepeda'
            ];
            const jenisDropdown = jenisOptions.map(j => `<option value="${j}">${j}</option>`).join('');
            const katOptions = kData.map(k => `<option value="${k.id}">${k.nama}</option>`).join('');

            const asalList = asalData.length ? asalData.map(a => a.nama) : ['Dana BOS', 'APBD', 'Dana Yayasan', 'Hibah / Donasi', 'Lainnya'];
            const asalOptions = asalList.map(a => `<option value="${this.escapeHtml(a)}">${this.escapeHtml(a)}</option>`).join('');

            EModal.form({
                title: isEdit ? 'Edit Data Kendaraan' : 'Tambah Kendaraan Baru',
                size: 'lg',
                form: `
                    <style>
                        .sp-angkutan-form .sp-form-section { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px dashed #e2e8f0; }
                        .sp-angkutan-form .sp-form-section:last-child { border-bottom: none; }
                        .sp-angkutan-form .sp-form-section-title { 
                            font-family: var(--font-heading); font-size: 0.9rem; font-weight: 700; 
                            color: var(--primary); margin-bottom: 16px; display: flex; align-items: center; gap: 8px;
                            text-transform: uppercase; letter-spacing: 0.5px;
                        }
                        .sp-angkutan-form .sp-form-section-title svg { width: 16px; height: 16px; }
                        .sp-angkutan-form .sp-form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
                        @media (max-width: 768px) { .sp-angkutan-form .sp-form-grid-2 { grid-template-columns: 1fr !important; } }
                    </style>
                    <div class="sp-angkutan-form">
                        <input type="hidden" id="f_agId" value="${id || ''}">

                        <!-- SECTION 1: IDENTITAS KENDARAAN -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polyline points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
                                Identitas Kendaraan
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group">
                                    <label>Jenis Sarana <span style="color:var(--danger)">*</span></label>
                                    <select class="form-select" id="f_agJenisSarana" required>
                                        <option value="">-- Pilih Jenis Sarana --</option>
                                        ${jenisDropdown}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>Kategori Inventaris <span style="color:var(--danger)">*</span></label>
                                    <select class="form-select" id="f_agKategori" required>
                                        <option value="">-- Pilih Kategori --</option>
                                        ${katOptions}
                                    </select>
                                </div>
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Nama Kendaraan <span style="color:var(--danger)">*</span></label><input class="form-input" id="f_agNama" required placeholder="Contoh: Toyota Avanza, Honda Beat"></div>
                                <div class="form-group"><label>Merk / Model</label><input class="form-input" id="f_agMerk" placeholder="Contoh: Toyota, Honda, Suzuki"></div>
                            </div>
                            <div class="form-group"><label>Spesifikasi</label><textarea class="form-input" id="f_agSpek" rows="2" placeholder="Warna, tahun produksi, kapasitas, tipe mesin, dll."></textarea></div>
                        </div>

                        <!-- SECTION 2: DATA DOKUMEN KENDARAAN -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title" style="color:#15803d;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                Data Dokumen & Perolehan
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>No. Polisi</label><input class="form-input" id="f_agNoPolisi" placeholder="Contoh: DN 1234 AB" style="text-transform:uppercase;"></div>
                                <div class="form-group"><label>No. BPKB</label><input class="form-input" id="f_agNoBPKB" placeholder="Nomor BPKB"></div>
                            </div>
                            <div class="form-group"><label>Alamat (sesuai STNK/BPKB)</label><input class="form-input" id="f_agAlamat" placeholder="Alamat sesuai dokumen kendaraan"></div>
                            
                            <div class="sp-form-grid-2">
                                <div class="form-group">
                                    <label>Status Kepemilikan</label>
                                    <select class="form-select" id="f_agKepemilikan">
                                        <option value="Milik">Milik</option>
                                        <option value="Sewa">Sewa</option>
                                    </select>
                                </div>
                                <div class="form-group"><label>Tanggal Perolehan</label><input type="date" class="form-input" id="f_agTglPerolehan" value="${new Date().toISOString().split('T')[0]}"></div>
                            </div>

                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Jumlah (Unit)</label><input type="number" class="form-input" id="f_agJml" value="1" min="1"></div>
                                <div class="form-group"><label>Harga (Satuan)</label><input type="text" class="form-input sp-rupiah-input" id="f_agHarga" value="0"></div>
                            </div>

                            <div class="form-group">
                                <label>Asal Perolehan (Dana)</label>
                                <select class="form-select" id="f_agAsal">
                                    ${asalOptions}
                                </select>
                            </div>
                        </div>

                        <!-- SECTION 3: MEDIA -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                Media Kendaraan
                            </div>
                            <div id="ag_photo_preview" style="display:none; margin-bottom:15px; width:150px; height:100px; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                                <img src="" style="width:100%; height:100%; object-fit:cover;">
                            </div>
                            <div class="form-group">
                                <label>Upload Foto Kendaraan</label>
                                <input type="file" class="form-input" id="f_agFoto" accept="image/*">
                                <small style="display:block; margin-top:5px; color:var(--text-muted)">Foto ini akan muncul saat barcode kendaraan di-scan.</small>
                            </div>
                        </div>
                    </div>
                `,
                onOpen: () => {
                    if (isEdit) {
                        this.api(`sarpras.php?action=get&id=${id}`).done(res => {
                            const d = res.data;
                            $('#f_agJenisSarana').val(d.jenis_sarana || '');
                            $('#f_agKategori').val(d.kategori_id);
                            $('#f_agNama').val(d.nama);
                            $('#f_agMerk').val(d.merk);
                            $('#f_agSpek').val(d.spesifikasi);
                            $('#f_agNoPolisi').val(d.no_polisi);
                            $('#f_agNoBPKB').val(d.no_bpkb);
                            $('#f_agAlamat').val(d.alamat);
                            $('#f_agKepemilikan').val(d.kepemilikan || 'Milik');
                            $('#f_agAsal').val(d.asal_perolehan || 'APBD');
                            $('#f_agTglPerolehan').val(d.tanggal_perolehan || new Date().toISOString().split('T')[0]);
                            $('#f_agJml').val(d.jumlah || 1);
                            $('#f_agHarga').val(Sarpras.formatNumber(d.harga_perolehan || 0));

                            if (d.fotos && d.fotos.length > 0) {
                                $('#ag_photo_preview img').attr('src', Sarpras.getPhotoUrl(d.fotos[0].foto_path));
                                $('#ag_photo_preview').show();
                            }
                        });
                    }
                    $('#f_agFoto').on('change', function() {
                        if (this.files && this.files[0]) {
                            const reader = new FileReader();
                            reader.onload = function(e) {
                                $('#ag_photo_preview img').attr('src', e.target.result);
                                $('#ag_photo_preview').show();
                            };
                            reader.readAsDataURL(this.files[0]);
                        }
                    });
                },
                onConfirm: () => {
                    const jenisSarana = $('#f_agJenisSarana').val();
                    const nama = $('#f_agNama').val().trim();

                    if (!jenisSarana) { EModal.toast({type:'error', title:'Error', message:'Pilih Jenis Sarana'}); return false; }
                    if (!nama) { EModal.toast({type:'error', title:'Error', message:'Nama kendaraan wajib diisi'}); return false; }

                    const fd = new FormData();
                    if (isEdit) fd.append('id', id);
                    fd.append('kategori_id', $('#f_agKategori').val());
                    fd.append('asal_perolehan', $('#f_agAsal').val());
                    fd.append('jenis_sarana', jenisSarana);
                    fd.append('nama', nama);
                    fd.append('merk', $('#f_agMerk').val());
                    fd.append('spesifikasi', $('#f_agSpek').val());
                    fd.append('no_polisi', $('#f_agNoPolisi').val());
                    fd.append('no_bpkb', $('#f_agNoBPKB').val());
                    fd.append('alamat', $('#f_agAlamat').val());
                    fd.append('kepemilikan', $('#f_agKepemilikan').val());
                    fd.append('grup_pintasan', 'angkutan');
                    
                    const jml = parseInt($('#f_agJml').val() || 1);
                    fd.append('jumlah', jml);
                    fd.append('kondisi_baik', jml); // Default all units as Good
                    fd.append('kondisi_rusak_ringan', 0);
                    fd.append('kondisi_rusak_berat', 0);
                    
                    fd.append('kode_inventaris', 'Otomatis');
                    fd.append('tanggal_perolehan', $('#f_agTglPerolehan').val());
                    
                    const cleanedHarga = ($('#f_agHarga').val() || '0').replace(/\./g, '');
                    fd.append('harga_perolehan', cleanedHarga);
                    fd.append('masa_manfaat_tahun', 5);

                    const fileInput = document.getElementById('f_agFoto');
                    if (fileInput.files.length > 0) fd.append('foto', fileInput.files[0]);

                    const action = isEdit ? 'update' : 'create';
                    this.api(`sarpras.php?action=${action}`, { method: 'POST', data: fd }).done(() => {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: isEdit ? 'Data kendaraan diperbarui' : 'Kendaraan berhasil ditambahkan' });
                        this.loadRouteFromHash();
                    }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}));
                    return false;
                }
            });
        });
    },

    /**
     * FORM: BUKU (Dedicated Book Form)
     */
    formBuku(id = null, isAddMore = false) {
        const isEdit = id !== null && id !== undefined && !isAddMore;
        const isTemplate = isAddMore && id !== null;

        $.when(
            this.api('referensi.php?action=list&kategori=klasifikasi_buku'),
            this.api('referensi.php?action=list&kategori=asal_dana')
        ).done((resKat, resAsal) => {
            const kData = (resKat && resKat[0] && resKat[0].data) ? resKat[0].data : [];
            const asalData = (resAsal && resAsal[0] && resAsal[0].data) ? resAsal[0].data : [];
            const katOptions = kData.map(k => `<option value="${k.nama}">${k.nama}</option>`).join('');
            const asalList = asalData.length ? asalData.map(a => a.nama) : ['Dana BOS', 'APBD', 'Dana Yayasan', 'Hibah / Donasi', 'Lainnya'];
            const asalOptions = asalList.map(a => `<option value="${this.escapeHtml(a)}">${this.escapeHtml(a)}</option>`).join('');

            EModal.form({
                title: isEdit ? 'Edit Data Koleksi Buku' : (isAddMore ? 'Tambah Batch Buku' : 'Tambah Koleksi Buku Baru'),
                size: 'lg',
                form: `
                    <style>
                        .sp-buku-form .sp-form-section { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px dashed #e2e8f0; }
                        .sp-buku-form .sp-form-section:last-child { border-bottom: none; }
                        .sp-buku-form .sp-form-section-title { 
                            font-family: var(--font-heading); font-size: 0.9rem; font-weight: 700; 
                            color: var(--primary); margin-bottom: 16px; display: flex; align-items: center; gap: 8px;
                            text-transform: uppercase; letter-spacing: 0.5px;
                        }
                        .sp-buku-form .sp-form-section-title svg { width: 16px; height: 16px; }
                        .sp-buku-form .sp-form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
                        @media (max-width: 768px) { .sp-buku-form .sp-form-grid-2 { grid-template-columns: 1fr !important; } }
                    </style>
                    <div class="sp-buku-form">
                        <input type="hidden" id="f_bkId" value="${isEdit ? id : ''}">

                        <!-- SECTION 1: IDENTITAS BUKU -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                Identitas Buku
                            </div>
                            <div class="form-group">
                                <label>Judul Buku <span style="color:var(--danger)">*</span></label>
                                <input class="form-input" id="f_bkJudul" required placeholder="Judul lengkap buku">
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Pengarang</label><input class="form-input" id="f_bkPengarang" placeholder="Nama penulis / pengarang"></div>
                                <div class="form-group"><label>Penerbit</label><input class="form-input" id="f_bkPenerbit" placeholder="Nama penerbit"></div>
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Tahun Terbit</label><input type="number" class="form-input" id="f_bkTahun" placeholder="Contoh: 2023"></div>
                                <div class="form-group">
                                    <label>Klasifikasi Buku <span style="color:var(--danger)">*</span></label>
                                    <select class="form-select" id="f_bkKategori" required>
                                        <option value="">-- Pilih Klasifikasi --</option>
                                        ${katOptions}
                                    </select>
                                </div>
                            </div>
                        </div>

                        <!-- SECTION 2: DATA PEROLEHAN BUKU -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title" style="color:#15803d;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                Data Perolehan
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Jumlah (Eksemplar)</label><input type="number" class="form-input" id="f_bkJml" value="1" min="1"></div>
                                <div class="form-group">
                                    <label>Asal Dana (Sumber)</label>
                                    <select class="form-select" id="f_bkAsal">
                                        ${asalOptions}
                                    </select>
                                </div>
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Tanggal Perolehan</label><input type="date" class="form-input" id="f_bkTglPerolehan" value="${new Date().toISOString().split('T')[0]}"></div>
                                <div class="form-group"><label>Harga (Satuan / Rp)</label><input type="text" class="form-input sp-rupiah-input" id="f_bkHarga" value="0"></div>
                            </div>
                        </div>

                        <!-- SECTION 3: MEDIA -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                Media & Cover Buku
                            </div>
                            <div id="bk_photo_preview" style="display:none; margin-bottom:15px; width:100px; height:140px; border-radius:10px; overflow:hidden; border:1px solid #e2e8f0;">
                                <img src="" style="width:100%; height:100%; object-fit:cover;">
                            </div>
                            <div class="form-group">
                                <label>Upload Foto Cover Buku</label>
                                <input type="file" class="form-input" id="f_bkFoto" accept="image/*">
                            </div>
                        </div>
                    </div>
                `,
                onOpen: () => {
                    if (isEdit || isTemplate) {
                        this.api(`sarpras.php?action=get&id=${id}`).done(res => {
                            const d = res.data;
                            $('#f_bkJudul').val(d.nama);
                            $('#f_bkPengarang').val(d.pengarang);
                            $('#f_bkPenerbit').val(d.penerbit);
                            $('#f_bkTahun').val(d.spesifikasi); // Using spesifikasi for year in book context
                            $('#f_bkKategori').val(d.jenis_sarana);
                            $('#f_bkAsal').val(d.asal_perolehan || 'BOS');
                            
                            if (!isAddMore) {
                                $('#f_bkTglPerolehan').val(d.tanggal_perolehan || new Date().toISOString().split('T')[0]);
                                $('#f_bkJml').val(d.jumlah || 1);
                                $('#f_bkHarga').val(Sarpras.formatNumber(d.harga_perolehan || 0));
                            } else {
                                $('#f_bkTglPerolehan').val(new Date().toISOString().split('T')[0]);
                                $('#f_bkJml').val(1);
                                $('#f_bkHarga').val(Sarpras.formatNumber(d.harga_perolehan || 0));
                            }

                            if (d.fotos && d.fotos.length > 0 && !isAddMore) {
                                $('#bk_photo_preview img').attr('src', Sarpras.getPhotoUrl(d.fotos[0].foto_path));
                                $('#bk_photo_preview').show();
                            }
                        });
                    }
                    $('#f_bkFoto').on('change', function() {
                        if (this.files && this.files[0]) {
                            const reader = new FileReader();
                            reader.onload = function(e) {
                                $('#bk_photo_preview img').attr('src', e.target.result);
                                $('#bk_photo_preview').show();
                            };
                            reader.readAsDataURL(this.files[0]);
                        }
                    });
                },
                onConfirm: () => {
                    const judul = $('#f_bkJudul').val().trim();
                    const klasifikasi = $('#f_bkKategori').val();

                    if (!judul) { EModal.toast({type:'error', title:'Error', message:'Judul Buku wajib diisi'}); return false; }
                    if (!klasifikasi) { EModal.toast({type:'error', title:'Error', message:'Pilih Klasifikasi Buku'}); return false; }

                    const fd = new FormData();
                    if (isEdit) fd.append('id', id);
                    fd.append('nama', judul); // Nama is used for Title in DB
                    fd.append('judul_buku', judul);
                    fd.append('pengarang', $('#f_bkPengarang').val());
                    fd.append('penerbit', $('#f_bkPenerbit').val());
                    fd.append('spesifikasi', $('#f_bkTahun').val()); // Using spesifikasi for year
                    fd.append('jenis_sarana', klasifikasi);
                    fd.append('kategori_id', '0'); // Backend automatically handles 'buku'
                    fd.append('asal_perolehan', $('#f_bkAsal').val());
                    fd.append('tanggal_perolehan', $('#f_bkTglPerolehan').val());
                    fd.append('grup_pintasan', 'buku');
                    
                    const jml = parseInt($('#f_bkJml').val() || 1);
                    fd.append('jumlah', jml);
                    fd.append('kondisi_baik', jml);
                    fd.append('kondisi_rusak_ringan', 0);
                    fd.append('kondisi_rusak_berat', 0);
                    
                    fd.append('kode_inventaris', 'Otomatis');
                    
                    const cleanedHarga = ($('#f_bkHarga').val() || '0').replace(/\./g, '');
                    fd.append('harga_perolehan', cleanedHarga);
                    fd.append('masa_manfaat_tahun', 5);

                    const fileInput = document.getElementById('f_bkFoto');
                    if (fileInput.files.length > 0) fd.append('foto', fileInput.files[0]);

                    const action = isEdit ? 'update' : 'create';
                    this.api(`sarpras.php?action=${action}`, { method: 'POST', data: fd }).done(() => {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: isEdit ? 'Data buku diperbarui' : 'Koleksi buku berhasil ditambahkan' });
                        this.loadRouteFromHash();
                    }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}));
                    return false;
                }
            });
        });
    },

    formImportBuku(ruangId) {
        if (ruangId) {
            this.api('sarpras.php?action=list&grup=buku&per_page=500').done(res => {
                const bukuItems = (res.data?.data || []).filter(item => Number(item.jumlah || 0) > 0);

                EModal.form({
                    title: 'Import Buku dari Koleksi Buku',
                    size: 'lg',
                    confirmText: 'Import Buku',
                    form: `
                        <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:14px 16px; margin-bottom:16px; color:#1e3a8a; font-size:13px; line-height:1.6;">
                            Pilih buku dari fitur <strong>Koleksi Buku</strong> yang ingin dipindahkan ke ruang perpustakaan ini.
                        </div>
                        <div class="form-group">
                            <label>Pilih Buku</label>
                            <div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                                <label style="display:flex; align-items:center; gap:8px; font-weight:600; cursor:pointer;">
                                    <input type="checkbox" id="f_importBooksSelectAll" ${bukuItems.length ? 'checked' : ''}>
                                    Pilih Semua
                                </label>
                                <input type="text" class="form-input" id="f_importBooksSearch" placeholder="Cari judul, kode, pengarang..." style="max-width:260px;">
                            </div>
                            <div id="f_importBooksContainer" style="border:1px solid #cbd5e1; border-radius:8px; max-height:340px; overflow-y:auto; padding:12px; background:#f8fafc;">
                                ${bukuItems.length ? bukuItems.map(item => `
                                    <label class="sp-import-book-item" style="display:flex; align-items:flex-start; gap:10px; padding:10px 8px; border-bottom:1px solid #e2e8f0; cursor:pointer;">
                                        <input type="checkbox" name="import_books[]" value="${item.id}" checked style="margin-top:4px;">
                                        <div style="min-width:0;">
                                            <div style="font-weight:700; color:#0f172a;">${this.escapeHtml(item.nama)}</div>
                                            <div style="font-size:12px; color:#64748b; line-height:1.5;">
                                                ${this.escapeHtml(item.kode_inventaris || '-')} • ${this.escapeHtml(item.pengarang || 'Pengarang tidak diisi')} • Stok: ${item.jumlah || 0}
                                            </div>
                                        </div>
                                    </label>
                                `).join('') : `<div class="sp-empty" style="padding:18px;">Belum ada data pada fitur Koleksi Buku yang siap diimport.</div>`}
                            </div>
                        </div>
                    `,
                    onOpen: () => {
                        const syncSelectAll = () => {
                            const $items = $('input[name="import_books[]"]:visible');
                            const total = $items.length;
                            const checked = $items.filter(':checked').length;
                            $('#f_importBooksSelectAll').prop('checked', total > 0 && total === checked);
                        };

                        $('#f_importBooksSelectAll').on('change', function() {
                            const checked = $(this).is(':checked');
                            $('input[name="import_books[]"]:visible').prop('checked', checked);
                        });

                        $(document).on('change.importBooks', 'input[name="import_books[]"]', syncSelectAll);

                        $('#f_importBooksSearch').on('input', function() {
                            const keyword = $(this).val().toLowerCase();
                            $('#f_importBooksContainer .sp-import-book-item').each(function() {
                                const match = $(this).text().toLowerCase().includes(keyword);
                                $(this).toggle(match);
                            });
                            syncSelectAll();
                        });
                    },
                    onConfirm: () => {
                        const selected = $('input[name="import_books[]"]:checked').map(function() {
                            return $(this).val();
                        }).get();

                        if (!selected.length) {
                            EModal.toast({type:'warning', title:'Pilih Buku', message:'Pilih minimal satu buku untuk diimport.'});
                            return false;
                        }

                        this.api('sarpras.php?action=import_koleksi_buku', {
                            method: 'POST',
                            data: { ruang_id: ruangId, item_ids: selected }
                        }).done(res2 => {
                            $(document).off('change.importBooks');
                            EModal.toast({title:'Import Berhasil', message: res2.message});
                            EModal.closeAll();
                            this.renderSarpras($('#mainContent'), ruangId);
                        }).fail(xhr => EModal.toast({type:'error', title:'Import Gagal', message: xhr.responseJSON?.message || 'Gagal mengimport buku.'}));
                        return false;
                    },
                    onCancel: () => {
                        $(document).off('change.importBooks');
                    }
                });
            }).fail(() => {
                EModal.toast({type:'error', title:'Gagal', message:'Gagal memuat data koleksi buku.'});
            });
            return;
        }

        EModal.form({
            title: 'Import Data Buku (CSV)',
            form: `
                <style>
                    .sp-drag-drop {
                        border: 2px dashed #94a3b8; border-radius: 12px; padding: 40px 20px;
                        text-align: center; cursor: pointer; transition: all 0.2s ease;
                        background: #f8fafc;
                    }
                    .sp-drag-drop:hover, .sp-drag-drop.dragover {
                        border-color: #3b82f6; background: #eff6ff;
                    }
                    .sp-drag-drop svg { width: 48px; height: 48px; color: #64748b; margin-bottom: 10px; }
                    .sp-drag-drop.dragover svg { color: #3b82f6; }
                </style>
                <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:15px; margin-bottom:15px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:10px;">
                        <h4 style="margin:0; color:#0369a1; font-weight:700; font-size:14px; display:flex; align-items:center; gap:6px;">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                            Panduan Format CSV
                        </h4>
                        <a href="api/sarpras.php?action=template_buku" class="btn btn-outline btn-sm" style="white-space:nowrap; text-decoration:none; display:inline-flex; align-items:center; gap:6px; background:#fff;">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Download Template
                        </a>
                    </div>
                    <div style="color:#334155; font-size:13px; line-height:1.6;">
                        <ul style="margin:0; padding-left:20px; list-style-type:disc;">
                            <li>Baris pertama pada file CSV dianggap <b>header</b> dan akan diabaikan.</li>
                            <li>Pastikan urutan kolom sesuai urutan berikut:</li>
                        </ul>
                        <div style="margin-top:8px; padding:8px; background:#ffffff; border:1px solid #e2e8f0; border-radius:6px; font-family:monospace; font-size:12px; overflow-x:auto; white-space:nowrap; color:#0f172a;">
                            <b>Judul Buku, Pengarang, Penerbit, Tahun Perolehan, Klasifikasi Buku, Jumlah, Sumber Dana, Harga</b>
                        </div>
                    </div>
                </div>
                <div class="form-group" style="margin-top:15px;">
                    <div class="sp-drag-drop" id="bukuDropZone" onclick="document.getElementById('f_importBuku').click()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <h4 style="margin:0 0 5px 0; color:#334155;">Drag & Drop file CSV di sini</h4>
                        <p style="margin:0; font-size:13px; color:#64748b;">atau klik untuk memilih file</p>
                        <div id="bukuFileName" style="margin-top:10px; font-weight:bold; color:#0f172a;"></div>
                    </div>
                    <input type="file" id="f_importBuku" class="form-input" accept=".csv" required style="display:none;">
                </div>
            `,
            onOpen: () => {
                const dropZone = document.getElementById('bukuDropZone');
                const fileInput = document.getElementById('f_importBuku');
                const fileNameDisplay = document.getElementById('bukuFileName');

                dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
                dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
                dropZone.addEventListener('drop', (e) => {
                    e.preventDefault(); dropZone.classList.remove('dragover');
                    if (e.dataTransfer.files.length) {
                        fileInput.files = e.dataTransfer.files;
                        fileNameDisplay.textContent = e.dataTransfer.files[0].name;
                    }
                });
                
                fileInput.addEventListener('change', () => {
                    if (fileInput.files.length) fileNameDisplay.textContent = fileInput.files[0].name;
                });
            },
            onConfirm: () => {
                const fileInput = document.getElementById('f_importBuku');
                if (!fileInput.files.length) { EModal.toast({type:'error', title:'Perhatian', message:'Silakan pilih file CSV terlebih dahulu'}); return false; }
                
                const fd = new FormData();
                fd.append('file', fileInput.files[0]);
                fd.append('ruang_id', ruangId);
                
                this.api('sarpras.php?action=import_buku', { method: 'POST', data: fd }).done(res => {
                    EModal.toast({title: 'Import Berhasil', message: res.message});
                    EModal.closeAll();
                    this.renderSarpras($('#mainContent'), ruangId);
                }).fail(xhr => EModal.toast({type:'error', title:'Import Gagal', message: xhr.responseJSON?.message}));
                return false;
            }
        });
    },

    formCopySarpras(ruangId) {
        this.api('ruang.php?action=all').done(res => {
            const ruangOptions = res.data.filter(r => r.id != ruangId).map(r => `<option value="${r.id}">${r.tanah_nama} - ${r.bangunan_nama} - ${r.nama}</option>`).join('');
            
            EModal.form({
                title: 'Salin Aset dari Ruang Lain',
                form: `
                    <div class="form-group">
                        <label>Pilih Ruang Sumber</label>
                        <select class="form-select" id="f_copySrcRuang">
                            <option value="">-- Pilih Ruang --</option>
                            ${ruangOptions}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Pilih Aset yang Akan Disalin</label>
                        <div id="f_copyItemsContainer" style="border:1px solid #cbd5e1; border-radius:6px; max-height:250px; overflow-y:auto; padding:10px; background:#f8fafc;">
                            <div class="sp-empty" style="padding:15px;">Silakan pilih ruang sumber terlebih dahulu</div>
                        </div>
                    </div>
                `,
                onOpen: () => {
                    $('#f_copySrcRuang').on('change', function() {
                        const srcId = $(this).val();
                        if (!srcId) {
                            $('#f_copyItemsContainer').html('<div class="sp-empty" style="padding:15px;">Silakan pilih ruang sumber terlebih dahulu</div>');
                            return;
                        }
                        $('#f_copyItemsContainer').html('<div class="sp-empty" style="padding:15px;">Memuat data...</div>');
                        Sarpras.api(`sarpras.php?action=list&ruang_id=${srcId}&per_page=100`).done(r2 => {
                            if (!r2.data.data.length) {
                                $('#f_copyItemsContainer').html('<div class="sp-empty" style="padding:15px;">Ruang ini tidak memiliki aset / barang.</div>');
                                return;
                            }
                            const itemsHtml = r2.data.data.map(item => `
                                <label style="display:flex; align-items:flex-start; margin-bottom:10px; cursor:pointer;">
                                    <input type="checkbox" name="copy_items[]" value="${item.id}" checked style="margin-top:3px; margin-right:8px;">
                                    <div>
                                        <strong>${item.nama}</strong> <small style="color:#64748b">(${item.kategori_nama})</small><br>
                                        <small>${item.jumlah} Unit | Merk: ${item.merk||'-'}</small>
                                    </div>
                                </label>
                            `).join('');
                            $('#f_copyItemsContainer').html(`<div style="margin-bottom:10px;"><label><input type="checkbox" id="f_copySelectAll" checked> Pilih Semua</label></div>${itemsHtml}`);
                            
                            $('#f_copySelectAll').on('change', function() {
                                $('input[name="copy_items[]"]').prop('checked', $(this).prop('checked'));
                            });
                        });
                    });
                },
                onConfirm: () => {
                    const srcId = $('#f_copySrcRuang').val();
                    const itemIds = [];
                    $('input[name="copy_items[]"]:checked').each(function() { itemIds.push($(this).val()); });
                    
                    if (!srcId) { EModal.toast({type:'error', title:'Error', message:'Pilih ruang sumber'}); return false; }
                    if (!itemIds.length) { EModal.toast({type:'error', title:'Error', message:'Pilih minimal 1 aset untuk disalin'}); return false; }
                    
                    this.api('sarpras.php?action=copy_to_ruang', { method: 'POST', data: { source_ruang_id: srcId, target_ruang_id: ruangId, item_ids: itemIds } }).done(r => {
                        EModal.toast({title: 'Berhasil', message: r.message});
                        EModal.closeAll();
                        this.renderSarpras($('#mainContent'), ruangId);
                    }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}));
                    return false;
                }
            });
        });
    },

    formSarpras(id, ruangId, groupFilter = null, isAddMore = false) {
        const isEdit = id !== null && id !== undefined && !isAddMore;
        const isTemplate = isAddMore && id !== null;

        // Fetch categories, master catalog, rooms, warehouse items (filtered by group), and asal_dana references
        const reqs = [
            this.api('manage.php?entity=kategori&action=list'),
            this.api('master_sarpras.php?action=list' + (groupFilter && !isEdit ? `&grup=${encodeURIComponent(groupFilter)}` : '')),
            this.api('ruang.php?action=list'),
            this.api('sarpras.php?action=list&ruang_id=0&per_page=5000' + (groupFilter ? `&grup=${encodeURIComponent(groupFilter)}` : '')),
            this.api('referensi.php?action=list&kategori=asal_dana')
        ];

        $.when(...reqs).done((resKat, resCatalog, resRuang, resWarehouse, resAsal) => {
            const kData = (resKat && resKat[0] && resKat[0].data) ? resKat[0].data : [];
            const rData = (resRuang && resRuang[0] && resRuang[0].data) ? resRuang[0].data : [];
            const mData = (resCatalog && resCatalog[0] && resCatalog[0].data) ? resCatalog[0].data : [];
            const wData = (resWarehouse && resWarehouse[0] && resWarehouse[0].data) ? (resWarehouse[0].data.data || resWarehouse[0].data || []) : [];
            const asalData = (resAsal && resAsal[0] && resAsal[0].data) ? resAsal[0].data : [];
            const asalList = asalData.length ? asalData.map(a => a.nama) : ['Dana BOS', 'APBD', 'Dana Yayasan', 'Hibah / Donasi', 'Lainnya'];
            
            const katOptions = kData.map(k => `<option value="${k.id}">${this.escapeHtml(k.nama)}</option>`).join('');
            const ruangOptions = rData.map(r => `<option value="${r.id}">${this.escapeHtml(r.nama)} (${this.escapeHtml(r.bangunan_nama || '')})</option>`).join('');
            const asalOptions = asalList.map(a => `<option value="${this.escapeHtml(a)}">${this.escapeHtml(a)}</option>`).join('');
            
            let customSelectOptions = '';
            if (wData.length > 0) {
                const whSectionTitle = ruangId
                    ? 'STOK GUDANG (DISTRIBUSI KE RUANGAN)'
                    : 'STOK GUDANG YANG SUDAH ADA (TAMBAH STOK / RESTOCK)';
                customSelectOptions += `<div style="font-size:0.75rem; font-weight:700; color:#1d4ed8; padding:8px 12px; background:#eff6ff; border-bottom:1px solid #bfdbfe; letter-spacing:0.5px;">${whSectionTitle}</div>`;
                customSelectOptions += wData.map(w => `
                    <div class="sp-cs-option" data-id="${w.id}" data-nama="${this.escapeHtml(w.nama)}" data-source-id="${w.id}" data-kat="${w.kategori_id}" data-kode="${this.escapeHtml(w.kode_inventaris || '')}" data-merk="${this.escapeHtml(w.merk||'')}" data-manfaat="${w.masa_manfaat_tahun||5}" data-harga="${w.harga_perolehan||0}" data-tgl="${w.tanggal_perolehan||''}" data-asal="${this.escapeHtml(w.asal_perolehan||'')}" data-available="${w.jumlah}">
                        <div class="cs-opt-m">${this.escapeHtml(w.nama)}</div>
                        <div class="cs-opt-k">${this.escapeHtml(w.kode_inventaris || '')} | ${this.escapeHtml(w.kategori_nama || '')} — <span style="color:#1d4ed8; font-weight:600;">Stok Gudang: ${w.jumlah}</span></div>
                    </div>
                `).join('');
            }
            if (mData.length > 0) {
                if (wData.length > 0) {
                    customSelectOptions += `<div style="font-size:0.75rem; font-weight:700; color:#047857; padding:8px 12px; background:#ecfdf5; border-bottom:1px solid #a7f3d0; margin-top:6px; letter-spacing:0.5px;">KATALOG MASTER (PENGADAAN / BARANG BARU)</div>`;
                }
                customSelectOptions += mData.map(m => `
                    <div class="sp-cs-option" data-id="${m.id}" data-nama="${this.escapeHtml(m.nama)}" data-kat="${m.kategori_id}" data-kode="${this.escapeHtml(m.kode||'')}" data-merk="${this.escapeHtml(m.merk_default||'')}" data-manfaat="${m.masa_manfaat_default||5}" data-harga="${m.harga_perolehan||0}" data-tgl="${m.tanggal_perolehan||''}">
                        <div class="cs-opt-m">${this.escapeHtml(m.nama)}</div>
                        <div class="cs-opt-k">${this.escapeHtml(m.kategori_nama || '')} — <span style="color:#059669; font-weight:600;">Katalog Master</span></div>
                    </div>
                `).join('');
            }
            
            const csFallback = (customSelectOptions ? customSelectOptions : `<div style="padding:15px; text-align:center; color:var(--text-muted); font-size:0.85rem;">Katalog belum ada. Ketik nama di atas untuk input barang baru.</div>`) +
                `<div class="sp-cs-option" id="csCustomOption" style="display:none; background:#f8fafc; border-top:2px dashed #cbd5e1; color:var(--primary); font-weight:600; padding:12px 15px; cursor:pointer;">+ Gunakan "<span class="custom-name"></span>" sebagai barang baru manual</div>`;

            let formTitle = isEdit ? 'Edit Barang' : (isAddMore ? 'Tambah Batch Baru' : 'Tambah Barang Baru');
            if (groupFilter === 'ahp-bhp') formTitle = isEdit ? 'Edit Alat' : 'Tambah Alat';
            else if (groupFilter === 'angkutan') formTitle = isEdit ? 'Edit Angkutan' : 'Tambah Angkutan';
            else if (groupFilter === 'buku') formTitle = isEdit ? 'Edit Buku' : 'Tambah Buku';

            EModal.form({
                title: formTitle,
                    size: 'lg',
                    form: `
                        <style>
                            .sp-form-section { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px dashed #e2e8f0; }
                            .sp-form-section:last-child { border-bottom: none; }
                            .sp-form-section-title { 
                                font-family: var(--font-heading); font-size: 0.9rem; font-weight: 700; 
                                color: var(--primary); margin-bottom: 16px; display: flex; align-items: center; gap: 8px;
                                text-transform: uppercase; letter-spacing: 0.5px;
                            }
                            .sp-form-section-title svg { width: 16px; height: 16px; }

                            .sp-cs-container { position:relative; user-select:none; margin-bottom: 20px; }
                            .sp-cs-btn { 
                                cursor:pointer; display:flex; justify-content:space-between; align-items:center; 
                                background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:10px 15px;
                                height:48px; transition: all 0.2s;
                            }
                            .sp-cs-btn:hover { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
                            .sp-cs-btn.active { border-color: #3b82f6; }
                            
                            .sp-cs-dropdown { 
                                display:none; position:absolute; top:calc(100% + 5px); left:0; right:0; 
                                background:#fff; border:1px solid #cbd5e1; border-radius:10px; 
                                box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:9999; overflow:hidden;
                            }
                            .sp-cs-option { padding: 12px 15px; cursor: pointer; border-bottom: 1px solid #f1f5f9; transition: background 0.2s; }
                            .sp-cs-option:hover { background: #f1f5f9; }
                            .cs-opt-m { font-weight: 600; color: #1e293b; font-size: 0.95rem; }
                            .cs-opt-k { font-size: 0.8rem; color: #64748b; margin-top: 2px; }
                            
                            .sp-form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
                            .sp-form-grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; }
                            
                            @media (max-width: 768px) {
                                .sp-form-grid-2, .sp-form-grid-3 { grid-template-columns: 1fr !important; }
                            }
                        </style>
                        <input type="hidden" id="f_sRuangId" value="${ruangId || ''}">
                        <input type="hidden" id="f_sNamaHidden" value="">
                        <input type="hidden" id="f_sMaster" value="">
                        <input type="hidden" id="f_sSourceId" value="">
                        <input type="hidden" id="f_sSourceNama" value="">
                        <input type="hidden" id="f_sSourceKode" value="">
                        <input type="hidden" id="f_sAvailable" value="">
                        
                        <!-- SECTION 1: IDENTITAS BARANG -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
                                Identitas & Katalog Barang
                            </div>
                            
                            <div class="form-group">
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                                    <label style="margin:0;">Pilih dari Stok Gudang / Katalog Master <small style="color:#64748b; font-weight:400;">(Opsional — atau langsung ketik Nama Barang di bawah)</small></label>
                                    <button type="button" id="btnResetPicker" style="display:none; border:none; background:#fee2e2; color:#b91c1c; font-size:0.75rem; font-weight:600; padding:3px 10px; border-radius:6px; cursor:pointer;">Reset / Barang Baru</button>
                                </div>
                                <div class="sp-cs-container" id="customSelectContainer" style="margin-bottom:12px;">
                                    <div class="sp-cs-btn" id="customSelectBtn">
                                        <span id="csSelectedText" style="color:#64748b; font-size:0.95rem;">-- Opsional: Cari dari Stok Gudang / Katalog --</span>
                                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                    </div>
                                    <div class="sp-cs-dropdown" id="customSelectDropdown">
                                        <div style="padding:12px; border-bottom:1px solid #e2e8f0; background:#f8fafc;">
                                            <input type="text" id="csSearchInput" class="form-input" placeholder="Cari katalog/gudang atau ketik nama baru..." style="width:100%; padding:10px 14px; height:42px; border-radius:8px; border:1px solid #cbd5e1; outline:none;" autocomplete="off">
                                        </div>
                                        <div id="csOptionsList" style="max-height:250px; overflow-y:auto; padding:5px 0;">
                                            ${csFallback}
                                        </div>
                                    </div>
                                </div>
                                <div id="csStockLabel" style="display:none; margin-top: 4px; margin-bottom: 12px; font-size: 0.8rem; color: var(--primary); font-weight: 600; background: #eff6ff; padding: 8px 12px; border-radius: 8px; border: 1px solid #bfdbfe; align-items: center; gap: 6px;">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                    Stok Gudang Tersedia: <span id="csStockValue">0</span>
                                </div>
                            </div>

                            <div class="form-group">
                                <label>Nama Barang <span style="color:var(--danger)">*</span></label>
                                <input type="text" class="form-input" id="f_sNama" placeholder="Ketik langsung nama barang, misal: Kursi Murid - Biologi" autocomplete="off" required>
                                <small id="f_sNamaHint" style="color:#64748b; font-size:0.76rem; display:block; margin-top:4px;">Jika menambah barang baru, cukup ketik langsung di sini. Mengubah nama akan otomatis membuat barang baru (bukan menambah stok barang lama).</small>
                            </div>

                            <div class="sp-form-grid-2">
                                ${ruangId ? `<div class="form-group"><label>Lokasi / Ruangan</label><select class="form-select" id="f_sRuangIdSelect" disabled>${ruangOptions}</select></div>` : ((!['ahp-bhp', 'angkutan', 'buku'].includes(this.state.currentRoute)) ? `<div class="form-group"><label>Lokasi / Ruangan</label><select class="form-select" id="f_sRuangIdSelect"><option value="">-- Pilih Ruang (Opsional) --</option>${ruangOptions}</select></div>` : '')}
                                <div class="form-group" style="${(!ruangId && ['ahp-bhp', 'angkutan', 'buku'].includes(this.state.currentRoute)) ? 'grid-column: span 2;' : ''}"><label>Kategori <span style="color:var(--danger)">*</span></label><select class="form-select" id="f_sKat"><option value="">-- Pilih Kategori --</option>${katOptions}</select></div>
                            </div>
                        </div>

                        <!-- ANGKUTAN KHUSUS (CONDITIONAL) -->
                        <div class="sp-layout-angkutan" style="display:none; background:#f0fdf4; padding:20px; border-radius:12px; margin-bottom:24px; border:1px solid #bbf7d0;">
                            <div class="sp-form-section-title" style="color:#15803d;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><polyline points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
                                Data Kendaraan / Angkutan
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>No. Polisi</label><input class="form-input" id="f_sNoPolisi" placeholder="Contoh: DN 1234 AB"></div>
                                <div class="form-group"><label>No. BPKB</label><input class="form-input" id="f_sNoBPKB" placeholder="Nomor BPKB"></div>
                            </div>
                            <div class="form-group"><label>Alamat Pemilik (STNK/BPKB)</label><input class="form-input" id="f_sAlamat" placeholder="Alamat sesuai dokumen"></div>
                            <div class="form-group">
                                <label>Status Kepemilikan</label>
                                <select class="form-select" id="f_sKepemilikan">
                                    <option value="Milik Sendiri">Milik Sendiri</option>
                                    <option value="Pinjam Pakai">Pinjam Pakai</option>
                                    <option value="Sewa">Sewa</option>
                                    <option value="Hibah">Hibah</option>
                                </select>
                            </div>
                        </div>

                        <!-- BUKU KHUSUS (CONDITIONAL) -->
                        <div class="sp-layout-buku" style="display:none; background:#f0f9ff; padding:20px; border-radius:12px; margin-bottom:24px; border:1px solid #bae6fd;">
                            <div class="sp-form-section-title" style="color:#0369a1;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                Data Buku
                            </div>
                            <div class="form-group"><label>Judul Buku</label><input class="form-input" id="f_sJudulBuku" placeholder="Judul Buku Lengkap"></div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Pengarang</label><input class="form-input" id="f_sPengarang"></div>
                                <div class="form-group"><label>Penerbit</label><input class="form-input" id="f_sPenerbit"></div>
                            </div>
                        </div>

                        <!-- SECTION 2: DETAIL PEROLEHAN -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                Detail & Perolehan
                            </div>
                            <div class="sp-form-grid-2">
                                <div class="form-group"><label>Kode Inventaris</label><input class="form-input" id="f_sKode" placeholder="Otomatis dari sistem" style="background:#f8f9fa;"></div>
                                <div class="form-group"><label>Merk / Model</label><input class="form-input" id="f_sMerk" placeholder="Contoh: Olympic, Honda, Sharp"></div>
                            </div>
                            <div class="sp-form-grid-3">
                                <div class="form-group">
                                    <label>Asal Dana <span style="color:var(--danger)">*</span></label>
                                    <select class="form-select" id="f_sAsal" required>
                                        <option value="">-- Pilih Asal Dana --</option>
                                        ${asalOptions}
                                    </select>
                                </div>
                                <div class="form-group"><label>Tanggal Perolehan</label><input type="date" class="form-input" id="f_sTglPerolehan" value="${new Date().toISOString().split('T')[0]}"></div>
                                <div class="form-group"><label>Masa Manfaat (Tahun)</label><input type="number" class="form-input" id="f_sManfaat" value="5"></div>
                            </div>
                            <div class="form-group"><label>Spesifikasi (Ukuran, Bahan, Warna, dll)</label><textarea class="form-input" id="f_sSpek" rows="2" placeholder="Detail fisik barang..."></textarea></div>
                        </div>

                        <!-- SECTION 3: KUANTITAS & KONDISI -->
                        <div class="sp-form-section">
                            <div>
                                <div class="sp-form-section-title">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                                    Kuantitas & Harga
                                </div>
                                <div class="sp-form-grid-2">
                                    <div class="form-group"><label>Jumlah (Unit/Eksemplar) <span style="color:var(--danger)">*</span></label><input type="number" class="form-input" id="f_sJml" value="1" min="1" required></div>
                                    <div class="form-group"><label>Harga (Satuan)</label><input type="text" class="form-input sp-rupiah-input" id="f_sHarga" value="0"></div>
                                </div>
                            </div>
                            
                            <div class="sp-form-section-title" style="margin-top:10px; font-size:0.8rem; opacity:0.85;">Status Kondisi</div>
                            <div class="sp-form-grid-3">
                                <div class="form-group"><label style="color:var(--success)">Kondisi Baik <span style="color:var(--danger)">*</span></label><input type="number" class="form-input" id="f_sBaik" value="1" min="${isEdit ? 0 : 1}" required></div>
                                <div class="form-group"><label style="color:var(--warning)">Rusak Ringan</label><input type="number" class="form-input" id="f_sRR" value="0" min="0" disabled style="background:#f1f5f9; cursor:not-allowed;" title="Hanya dapat berubah otomatis melalui menu Perbaikan / Penghapusan"></div>
                                <div class="form-group"><label style="color:var(--danger)">Rusak Berat</label><input type="number" class="form-input" id="f_sRB" value="0" min="0" disabled style="background:#f1f5f9; cursor:not-allowed;" title="Hanya dapat berubah otomatis melalui menu Perbaikan / Penghapusan"></div>
                            </div>
                            <div style="font-size:0.78rem; color:#64748b; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:8px 12px; margin-top:4px;">
                                <strong>Catatan:</strong> Kondisi <em>Rusak Ringan</em> &amp; <em>Rusak Berat</em> dikunci pada input/edit dan hanya diperbarui secara otomatis melalui pengajuan <strong>Perbaikan</strong> atau <strong>Penghapusan</strong>.
                            </div>
                        </div>

                        <!-- SECTION 4: LAMPIRAN -->
                        <div class="sp-form-section">
                            <div class="sp-form-section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                Media & Catatan
                            </div>
                            <div class="sp-form-grid-2" style="grid-template-columns: 2fr 3fr;">
                                <div class="form-group">
                                    <label>Upload Foto Utama</label>
                                    <div id="s_photo_preview" style="display:none; margin-bottom:8px; width:70px; height:70px; border-radius:8px; overflow:hidden; border:1px solid #e2e8f0;">
                                        <img src="" style="width:100%; height:100%; object-fit:cover;">
                                    </div>
                                    <input type="file" class="form-input" id="f_sFoto" accept="image/*">
                                </div>
                                <div class="form-group"><label>Keterangan Tambahan</label><textarea class="form-input" id="f_sKet" rows="2" placeholder="Catatan opsional..."></textarea></div>
                            </div>
                        </div>
                    `,
                    onOpen: () => {
                        const toggleSpecialLayouts = () => {
                            const katText = $('#f_sKat option:selected').text().toLowerCase();
                            const isBuku = katText.includes('buku');
                            const isAngkutan = katText.includes('angkutan') || katText.includes('kendaraan') || this.state.currentRoute === 'angkutan';
                            
                            const isPickingMaster = !!groupFilter;

                            $('.sp-layout-buku').toggle(isBuku && !isPickingMaster);
                            $('.sp-layout-angkutan').toggle(isAngkutan && !isPickingMaster);
                            
                            if (isBuku && !$('#f_sMerk').val()) { $('#f_sMerk').val('-'); }
                        };
                        $('#f_sKat').on('change', toggleSpecialLayouts);

                        const setAsalValue = (val) => {
                            if (!val) return;
                            if ($('#f_sAsal option[value="' + val.replace(/"/g, '\\"') + '"]').length === 0) {
                                $('#f_sAsal').append(`<option value="${Sarpras.escapeHtml(val)}">${Sarpras.escapeHtml(val)}</option>`);
                            }
                            $('#f_sAsal').val(val);
                        };
                        
                        const resetWarehouseLink = (keepTypedName = true) => {
                            const prevKode = ($('#f_sSourceKode').val() || '').trim();
                            $('#f_sSourceId').val('');
                            $('#f_sSourceNama').val('');
                            $('#f_sSourceKode').val('');
                            $('#f_sAvailable').val('');
                            $('#f_sMaster').val('custom');
                            $('#csStockLabel').hide();
                            $('#sJmlStockWarning').hide();
                            $('#btnResetPicker').hide();
                            if (!isEdit && (prevKode && ($('#f_sKode').val() || '').trim() === prevKode)) {
                                $('#f_sKode').val('Otomatis');
                            }
                            if (!keepTypedName) {
                                $('#f_sNama').val('');
                                $('#f_sNamaHidden').val('');
                                $('#csSelectedText').html('<span style="color:#64748b; font-size:0.95rem;">-- Opsional: Cari dari Stok Gudang / Katalog --</span>');
                            } else {
                                const typed = ($('#f_sNama').val() || '').trim();
                                $('#f_sNamaHidden').val(typed);
                                if (typed) {
                                    $('#csSelectedText').html(`<div style="font-weight:600; font-size:0.9rem; color:#1e293b;">${Sarpras.escapeHtml(typed)}</div><div style="font-size:0.75rem; color:#059669;">(Barang Baru)</div>`);
                                } else {
                                    $('#csSelectedText').html('<span style="color:#64748b; font-size:0.95rem;">-- Opsional: Cari dari Stok Gudang / Katalog --</span>');
                                }
                            }
                        };

                        $('#btnResetPicker').on('click', () => {
                            resetWarehouseLink(false);
                            $('#f_sKode').val('Otomatis');
                            $('#f_sNama').focus();
                        });

                        // Direct typing in Nama Barang input: always authoritative & automatically unlinks old warehouse source if name changed
                        $('#f_sNama').on('input', function() {
                            const val = $(this).val();
                            const trimmed = val.trim();
                            $('#f_sNamaHidden').val(trimmed);
                            const linkedName = ($('#f_sSourceNama').val() || '').trim().toLowerCase();
                            if ($('#f_sSourceId').val() && trimmed.toLowerCase() !== linkedName) {
                                resetWarehouseLink(true);
                            } else if (!$('#f_sSourceId').val()) {
                                $('#f_sMaster').val('custom');
                                if (!isEdit && (!$('#f_sKode').val() || $('#f_sKode').val() === 'Pilih katalog dlu')) {
                                    $('#f_sKode').val('Otomatis');
                                }
                                if (trimmed) {
                                    $('#csSelectedText').html(`<div style="font-weight:600; font-size:0.9rem; color:#1e293b;">${Sarpras.escapeHtml(trimmed)}</div><div style="font-size:0.75rem; color:#059669;">(Barang Baru)</div>`);
                                } else {
                                    $('#csSelectedText').html('<span style="color:#64748b; font-size:0.95rem;">-- Opsional: Cari dari Stok Gudang / Katalog --</span>');
                                }
                            }
                        });

                        // Custom dropdown logic
                        $('#customSelectBtn').on('click', function(e) {
                            e.stopPropagation();
                            $(this).toggleClass('active');
                            $('#customSelectDropdown').toggle();
                            if ($('#customSelectDropdown').is(':visible')) {
                                $('#csSearchInput').val('').trigger('input').focus();
                            }
                        });

                        $(document).on('click.csDropdown', function(e) {
                            if (!$(e.target).closest('#customSelectContainer').length) {
                                $('#customSelectDropdown').hide();
                                $('#customSelectBtn').removeClass('active');
                            }
                        });

                        $('#csSearchInput').on('input', function() {
                            const term = $(this).val().trim();
                            const termLower = term.toLowerCase();
                            $('.sp-cs-option:not(#csCustomOption)').each(function() {
                                const text = $(this).text().toLowerCase();
                                $(this).toggle(text.includes(termLower));
                            });
                            if (term.length > 0) {
                                $('#csCustomOption').show().find('.custom-name').text(term);
                            } else {
                                $('#csCustomOption').hide();
                            }
                        });

                        $('#csSearchInput').on('keydown', function(e) {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                const typed = $(this).val().trim();
                                const typedLower = typed.toLowerCase();
                                const exactOpt = $('.sp-cs-option:visible:not(#csCustomOption)').filter(function() {
                                    return String($(this).data('nama') || '').trim().toLowerCase() === typedLower;
                                });
                                if (exactOpt.length === 1) {
                                    exactOpt.first().trigger('click');
                                } else if (typed) {
                                    $('#csCustomOption').trigger('click');
                                }
                            }
                        });

                        $('#csOptionsList').on('click', '.sp-cs-option:not(#csCustomOption)', function() {
                            const d = $(this).data();
                            const pickedNama = String(d.nama || '').trim();
                            $('#f_sNama').val(pickedNama);
                            $('#f_sNamaHidden').val(pickedNama);
                            $('#f_sMaster').val(d.id);
                            
                            if (d.sourceId) {
                                $('#f_sSourceId').val(d.sourceId);
                                $('#f_sSourceNama').val(pickedNama);
                                $('#f_sSourceKode').val(d.kode || '');
                                $('#f_sKode').val(d.kode); // Use existing code for distribution / restock
                                $('#btnResetPicker').show();
                            } else {
                                $('#f_sSourceId').val('');
                                $('#f_sSourceNama').val('');
                                $('#f_sSourceKode').val('');
                                $('#f_sKode').val('Otomatis'); // Let backend generate new code for new item
                                $('#btnResetPicker').show();
                            }

                            if (d.available !== undefined) {
                                $('#f_sAvailable').val(d.available);
                                $('#csStockValue').text(d.available);
                                const currentTgtRuang = ruangId || $('#f_sRuangIdSelect').val() || $('#f_sRuangId').val() || '';
                                if (!currentTgtRuang) {
                                    $('#csStockLabel').html(`
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                        <span>Mode Tambah Stok Gudang untuk <strong>${Sarpras.escapeHtml(pickedNama)}</strong> (Stok saat ini: <strong>${d.available}</strong> unit). Ubah <em>Nama Barang</em> di bawah jika ingin membuat barang baru.</span>
                                    `).css({'display': 'flex', 'background': '#eff6ff', 'color': '#1d4ed8', 'border-color': '#bfdbfe'}).show();
                                } else {
                                    $('#csStockLabel').html(`
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                        <span>Stok Gudang Tersedia: <strong id="csStockValue">${d.available}</strong> unit</span>
                                    `).css({'display': 'flex', 'background': '#eff6ff', 'color': '#1d4ed8', 'border-color': '#bfdbfe'}).show();
                                }
                            } else {
                                $('#csStockLabel').hide();
                            }
                            
                            if (d.merk) $('#f_sMerk').val(d.merk);
                            if (d.manfaat) $('#f_sManfaat').val(d.manfaat);
                            if (d.harga) $('#f_sHarga').val(Sarpras.formatNumber(d.harga));
                            if (d.tgl && String(d.tgl) !== '0000-00-00') $('#f_sTglPerolehan').val(d.tgl);
                            if (d.asal) setAsalValue(String(d.asal));
                            
                            if (d.kat) {
                                $('#f_sKat').val(d.kat).trigger('change');
                            }

                            const currentJml = parseInt($('#f_sJml').val() || 1, 10);
                            const currentRR = parseInt($('#f_sRR').val() || 0, 10);
                            const currentRB = parseInt($('#f_sRB').val() || 0, 10);
                            $('#f_sBaik').val(Math.max(0, currentJml - currentRR - currentRB));

                            $('#csSelectedText').html(`<div style="font-weight:600; font-size:0.9rem; color:#1e293b;">${Sarpras.escapeHtml(pickedNama)}</div><div style="font-size:0.75rem; color:#64748b;">${Sarpras.escapeHtml(d.kode || '')}</div>`);
                            $('#customSelectDropdown').hide();
                            $('#customSelectBtn').removeClass('active');
                        });

                        $('#csOptionsList').on('click', '#csCustomOption', function() {
                            const term = $('#csSearchInput').val().trim();
                            if (!term) return;
                            $('#f_sNama').val(term);
                            $('#f_sNamaHidden').val(term);
                            $('#f_sMaster').val('custom');
                            $('#f_sSourceId').val('');
                            $('#f_sSourceNama').val('');
                            $('#f_sSourceKode').val('');
                            $('#f_sAvailable').val('');
                            $('#f_sKode').val('Otomatis');
                            $('#csStockLabel').hide();
                            $('#btnResetPicker').hide();

                            const currentJml = parseInt($('#f_sJml').val() || 1, 10);
                            const currentRR = parseInt($('#f_sRR').val() || 0, 10);
                            const currentRB = parseInt($('#f_sRB').val() || 0, 10);
                            $('#f_sBaik').val(Math.max(0, currentJml - currentRR - currentRB));

                            $('#csSelectedText').html(`<div style="font-weight:600; font-size:0.9rem; color:#1e293b;">${Sarpras.escapeHtml(term)}</div><div style="font-size:0.75rem; color:#059669;">(Barang Baru)</div>`);
                            $('#customSelectDropdown').hide();
                            $('#customSelectBtn').removeClass('active');
                        });

                        // Live sync: quantity <-> kondisi baik (RR & RB always locked)
                        $('#f_sJml').on('input change', function() {
                            const jml = parseInt($(this).val() || 0, 10);
                            const rr = parseInt($('#f_sRR').val() || 0, 10);
                            const rb = parseInt($('#f_sRB').val() || 0, 10);
                            $('#f_sBaik').val(Math.max(0, jml - rr - rb));

                            const sourceId = $('#f_sSourceId').val();
                            const available = parseInt($('#f_sAvailable').val() || 0, 10);
                            const currentTgtRuang = ruangId || $('#f_sRuangIdSelect').val() || $('#f_sRuangId').val() || '';
                            if (sourceId && currentTgtRuang && jml > available) {
                                if ($('#sJmlStockWarning').length === 0) {
                                    $('#f_sJml').after(`<div id="sJmlStockWarning" style="color:#dc2626; font-size:0.8rem; font-weight:600; margin-top:4px;">⚠️ Jumlah (${jml}) melebihi sisa stok gudang (${available})! Stok tidak boleh minus.</div>`);
                                } else {
                                    $('#sJmlStockWarning').text(`⚠️ Jumlah (${jml}) melebihi sisa stok gudang (${available})! Stok tidak boleh minus.`).show();
                                }
                            } else {
                                $('#sJmlStockWarning').hide();
                            }
                        });

                        $('#f_sBaik').on('input change', function() {
                            const baik = parseInt($(this).val() || 0, 10);
                            const rr = parseInt($('#f_sRR').val() || 0, 10);
                            const rb = parseInt($('#f_sRB').val() || 0, 10);
                            if (baik >= 0) {
                                const newJml = baik + rr + rb;
                                if (newJml > 0) $('#f_sJml').val(newJml);
                            }
                            $('#f_sRR, #f_sRB').prop('disabled', true);
                        });
                        
                        if (ruangId) {
                            $('#f_sRuangIdSelect').val(ruangId);
                        }

                        if (isEdit || isTemplate) {
                            this.api(`sarpras.php?action=get&id=${id}`).done(res => {
                                const d = res.data;
                                $('#f_sRuangIdSelect').val(d.ruang_id);
                                const matchedOpt = mData.find(m => m.nama === d.nama);
                                if (matchedOpt) {
                                    $('#f_sMaster').val(matchedOpt.id);
                                    $('#csSelectedText').html(`<div style="font-weight:600; font-size:0.9rem; color:#1e293b;">${Sarpras.escapeHtml(d.nama)}</div><div style="font-size:0.75rem; color:#64748b;">${Sarpras.escapeHtml(d.kode_inventaris || '')}</div>`);
                                } else {
                                    $('#csSelectedText').text(d.judul_buku || d.nama).css('color', '#1e293b');
                                    $('#f_sMaster').val('custom');
                                }
                                
                                $('#f_sKat').val(d.kategori_id).trigger('change');
                                $('#f_sNama').val(d.nama || d.judul_buku || '');
                                $('#f_sNamaHidden').val(d.nama || d.judul_buku || ''); 
                                $('#f_sKode').val(d.kode_inventaris);
                                $('#f_sJudulBuku').val(d.judul_buku);
                                $('#f_sPengarang').val(d.pengarang);
                                $('#f_sPenerbit').val(d.penerbit);
                                $('#f_sMerk').val(d.merk);
                                if (d.asal_perolehan) setAsalValue(d.asal_perolehan);
                                
                                if (!isAddMore) {
                                    $('#f_sJml').val(d.jumlah); 
                                    $('#f_sBaik').val(d.kondisi_baik);
                                    $('#f_sRR').val(d.kondisi_rusak_ringan).prop('disabled', true); 
                                    $('#f_sRB').val(d.kondisi_rusak_berat).prop('disabled', true);
                                    $('#f_sTglPerolehan').val((d.tanggal_perolehan && d.tanggal_perolehan !== '0000-00-00') ? d.tanggal_perolehan : new Date().toISOString().split('T')[0]);
                                    $('#f_sHarga').val(this.formatNumber(d.harga_perolehan));
                                } else {
                                    $('#f_sJml').val(1);
                                    $('#f_sBaik').val(1);
                                    $('#f_sRR').val(0).prop('disabled', true);
                                    $('#f_sRB').val(0).prop('disabled', true);
                                    $('#f_sTglPerolehan').val(new Date().toISOString().split('T')[0]);
                                    $('#f_sHarga').val(this.formatNumber(d.harga_perolehan));
                                }
                                
                                $('#f_sManfaat').val(d.masa_manfaat_tahun);
                                $('#f_sSpek').val(d.spesifikasi);
                                $('#f_sKet').val(d.keterangan);

                                // Load Vehicle fields
                                $('#f_sNoPolisi').val(d.no_polisi);
                                $('#f_sNoBPKB').val(d.no_bpkb);
                                $('#f_sAlamat').val(d.alamat);
                                $('#f_sKepemilikan').val(d.kepemilikan || 'Milik Sendiri');

                                if (d.fotos && d.fotos.length > 0 && !isAddMore) {
                                    $('#s_photo_preview img').attr('src', Sarpras.getPhotoUrl(d.fotos[0].foto_path));
                                    $('#s_photo_preview').show();
                                }
                            });
                        }
                        $('#f_sFoto').on('change', function() {
                            if (this.files && this.files[0]) {
                                const reader = new FileReader();
                                reader.onload = function(e) {
                                    $('#s_photo_preview img').attr('src', e.target.result);
                                    $('#s_photo_preview').show();
                                };
                                reader.readAsDataURL(this.files[0]);
                            }
                        });
                    },
                    onConfirm: () => {
                        let finalNama = ($('#f_sNama').val() || '').trim();
                        if (!finalNama) finalNama = ($('#f_sNamaHidden').val() || '').trim();
                        if (!finalNama && $('#csSearchInput').val()) {
                            finalNama = $('#csSearchInput').val().trim();
                        }
                        if ($('#f_sKat option:selected').text().toLowerCase().includes('buku')) {
                            finalNama = ($('#f_sJudulBuku').val() || '').trim() || finalNama;
                        }

                        if (!finalNama) {
                            EModal.toast({type:'error', title:'Error', message:'Nama barang wajib diisi'});
                            $('#f_sNama').focus();
                            return false;
                        }

                        // Ensure source_id is cleared if finalNama differs from linked warehouse item
                        const linkedSourceNama = ($('#f_sSourceNama').val() || '').trim().toLowerCase();
                        let sourceId = $('#f_sSourceId').val();
                        if (sourceId && linkedSourceNama && finalNama.toLowerCase() !== linkedSourceNama) {
                            sourceId = '';
                        }

                        const asalDana = ($('#f_sAsal').val() || '').trim();
                        if (!asalDana) {
                            EModal.toast({type:'error', title:'Error', message:'Asal Dana wajib dipilih'});
                            return false;
                        }
                        
                        let targetRuangId = '';
                        if (ruangId) {
                            targetRuangId = ruangId;
                        } else if (!['ahp-bhp', 'angkutan', 'buku'].includes(this.state.currentRoute)) {
                            targetRuangId = $('#f_sRuangIdSelect').val() || $('#f_sRuangId').val() || '';
                        }

                        const available = parseInt($('#f_sAvailable').val() || 0, 10);
                        const jml = parseInt($('#f_sJml').val() || 0, 10);
                        const rawBaik = ($('#f_sBaik').val() || '').toString().trim();
                        const baik = rawBaik === '' ? NaN : parseInt(rawBaik, 10);
                        const rr = parseInt($('#f_sRR').val() || 0, 10);
                        const rb = parseInt($('#f_sRB').val() || 0, 10);

                        if (jml <= 0) {
                            EModal.toast({type:'error', title:'Error', message:'Jumlah barang minimal 1'});
                            return false;
                        }

                        if (Number.isNaN(baik) || (!isEdit && baik < 1) || (isEdit && baik < 0)) {
                            EModal.toast({type:'error', title:'Error', message:'Kondisi Baik wajib diisi'});
                            return false;
                        }

                        if (sourceId && targetRuangId && jml > available) {
                            EModal.toast({
                                type: 'error', 
                                title: 'Stok Tidak Mencukupi', 
                                message: `Jumlah penggunaan (${jml}) melebihi stok gudang yang tersedia (${available})! Stok tidak boleh minus.`
                            });
                            return false;
                        }

                        if ((baik + rr + rb) !== jml) {
                            EModal.toast({type:'error', title:'Error', message:`Total kondisi (${baik}+${rr}+${rb}) harus sama dengan Jumlah (${jml})`});
                            return false;
                        }

                        let katId = $('#f_sKat').val();
                        if (!katId && !['buku'].includes(this.state.currentRoute)) {
                            EModal.toast({type:'error', title:'Error', message:'Kategori wajib dipilih'});
                            return false;
                        }

                        const fd = new FormData();
                        if (isEdit) fd.append('id', id);
                        fd.append('ruang_id', targetRuangId);
                        if (sourceId) fd.append('source_id', sourceId);
                        fd.append('kategori_id', katId);
                        fd.append('nama', finalNama);
                        fd.append('judul_buku', $('#f_sJudulBuku').val() || '');
                        fd.append('pengarang', $('#f_sPengarang').val() || '');
                        fd.append('penerbit', $('#f_sPenerbit').val() || '');
                        fd.append('kode_inventaris', $('#f_sKode').val() || 'Otomatis');
                        fd.append('merk', $('#f_sMerk').val() || '');
                        fd.append('spesifikasi', $('#f_sSpek').val() || '');
                        fd.append('asal_perolehan', asalDana);
                        fd.append('jumlah', jml);
                        fd.append('kondisi_baik', baik);
                        fd.append('kondisi_rusak_ringan', isEdit ? rr : 0);
                        fd.append('kondisi_rusak_berat', isEdit ? rb : 0);
                        fd.append('tanggal_perolehan', $('#f_sTglPerolehan').val() || new Date().toISOString().split('T')[0]);
                        const cleanedHarga = ($('#f_sHarga').val() || '0').replace(/\./g, '');
                        fd.append('harga_perolehan', cleanedHarga);
                        fd.append('masa_manfaat_tahun', $('#f_sManfaat').val() || 5);
                        fd.append('keterangan', $('#f_sKet').val() || '');
                        
                        // Append Vehicle fields
                        fd.append('no_polisi', $('#f_sNoPolisi').val() || '');
                        fd.append('no_bpkb', $('#f_sNoBPKB').val() || '');
                        fd.append('alamat', $('#f_sAlamat').val() || '');
                        fd.append('kepemilikan', $('#f_sKepemilikan').val() || 'Milik Sendiri');
                        
                        if (['ahp-bhp', 'angkutan', 'buku'].includes(this.state.currentRoute)) {
                            fd.append('grup_pintasan', this.state.currentRoute);
                        } else if (groupFilter) {
                            fd.append('grup_pintasan', groupFilter);
                        }

                        const fileInput = document.getElementById('f_sFoto');
                        if (fileInput && fileInput.files && fileInput.files.length > 0) fd.append('foto', fileInput.files[0]);

                        const loader = EModal.loading(isEdit ? 'Memperbarui data...' : 'Menambahkan data sarpras...');
                        this.api(`sarpras.php?action=${isEdit?'update':'create'}`, { method: 'POST', data: fd }).done((res) => {
                            EModal.close(loader);
                            if (!res || res.success === false) {
                                EModal.toast({ type: 'error', title: 'Gagal', message: (res && res.message) ? res.message : 'Gagal menyimpan data barang.' });
                                return;
                            }
                            EModal.closeAll();
                            EModal.toast({
                                type: 'success',
                                title: 'Berhasil',
                                message: res.message || (isEdit ? 'Data berhasil diperbarui' : 'Barang berhasil ditambahkan'),
                                duration: 4000
                            });
                            if (!isEdit) {
                                $('#assetLiveSearch').val('');
                                $('#ruangAssetLiveSearch').val('');
                            }
                            if (ruangId) {
                                this.renderSarpras($('#mainContent'), ruangId);
                            } else if (['ahp-bhp', 'angkutan', 'buku'].includes(this.state.currentRoute)) {
                                this._loadAssetGroupData(this.state.currentRoute, 1, '');
                            } else {
                                this.loadRouteFromHash(); // Refresh current global view
                            }
                            $(document).off('click.csDropdown');
                        }).fail(xhr => {
                            EModal.close(loader);
                            EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan data.'});
                        });
                        return false;
                    },
                    onClose: () => {
                        $(document).off('click.csDropdown');
                    }
                });
            }).fail(() => {
                EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat data formulir dari server.' });
            });
    },

    delSarpras(id, name, ruangId) {
        EModal.confirm({
            title: 'Hapus Barang',
            message: `Yakin hapus <strong>${name}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus data barang...');
                this.api('sarpras.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Barang "${name}" berhasil dihapus.` });
                    this.renderSarpras($('#mainContent'), ruangId);
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus data barang.' });
                });
            }
        });
    },

    // Placeholder for remaining detail renderers
    /**
     * PAGE: MASTER SARPRAS (Katalog Aset)
     */
    renderMasterSarpras($container) {
        $container.html('<div class="skeleton" style="height:300px"></div>');
        this.api('manage.php?entity=kategori&action=list').done(resKat => {
            const katOptions = resKat.data.map(k => `<option value="${k.id}">${k.nama}</option>`).join('');
            
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header" style="display: flex; justify-content: space-between; align-items: center; padding: 15px 20px; flex-wrap: wrap; gap: 10px;">
                        <h3 style="margin: 0; white-space: nowrap;">Katalog Jenis Aset (Master Sarpras)</h3>
                        <div class="sp-toolbar" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; flex: 1; justify-content: flex-end;">
                            <div class="sp-search-box" style="position: relative; min-width: 200px; flex: 1; max-width: 300px;">
                                <input type="text" id="f_searchMS" class="form-input" placeholder="Cari nama barang..." style="padding-left: 35px; width: 100%; height: 38px; margin:0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position: absolute; left: 10px; top: 50%; transform: translateY(-50%); width: 16px; height: 16px; color: #94a3b8;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            </div>
                            <select class="form-select" id="f_filterKat" style="min-width: 180px; width: auto; height: 38px; margin:0; flex-shrink: 0;">
                                <option value="">-- Semua Kategori --</option>
                                ${katOptions}
                            </select>
                            <button class="btn btn-secondary" onclick="Sarpras.formImportMasterSarpras()" style="white-space: nowrap; height: 38px; display: flex; align-items: center; gap: 8px; padding: 0 15px; flex-shrink: 0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                                <span>Import</span>
                            </button>
                            <button class="btn btn-primary" onclick="Sarpras.formMasterSarpras(null)" style="white-space: nowrap; height: 38px; display: flex; align-items: center; gap: 8px; padding: 0 15px; flex-shrink: 0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                <span>Tambah Baru</span>
                            </button>
                        </div>
                    </div>
                    <div class="sp-card-body">
                        <div class="sp-table-wrapper" id="masterTable"></div>
                    </div>
                </div>
            `);

            let searchTimer;
            const loadMaster = () => {
                const katId = $('#f_filterKat').val();
                const search = $('#f_searchMS').val();
                let url = `master_sarpras.php?action=list`;
                if (katId) url += `&kategori_id=${katId}`;
                if (search) url += `&search=${encodeURIComponent(search)}`;

                this.api(url).done(res => {
                    if (!res.data.length) { 
                        $('#masterTable').html('<div class="sp-empty">Tidak ada data yang ditemukan.</div>'); 
                        return; 
                    }
                    const rows = res.data.map(m => `
                        <tr>
                            <td><strong>${m.nama}</strong><br><small class="text-muted">${m.kategori_nama}</small></td>
                            <td><code class="sp-code">${m.kode || '-'}</code></td>
                            <td>${m.masa_manfaat_default} Tahun</td>
                            <td>
                                <div class="sp-actions">
                                    <button class="sp-btn-icon" title="Edit" onclick="Sarpras.formMasterSarpras(${m.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                    <button class="sp-btn-icon danger" title="Hapus" onclick="Sarpras.delMasterSarpras(${m.id}, '${m.nama.replace(/'/g, "\\'")}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                                </div>
                            </td>
                        </tr>
                    `).join('');
                    $('#masterTable').html(`<table class="sp-table"><thead><tr><th>Nama / Kategori</th><th>Kode Barang</th><th>Masa Manfaat</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
                });
            };
            
            $('#f_filterKat').on('change', loadMaster);
            $('#f_searchMS').on('input', function() {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(loadMaster, 300);
            });
            loadMaster();
        });
    },

    formImportMasterSarpras() {
        const templateUrl = `api/master_sarpras.php?action=template-csv&token=${this.getToken()}`;
        this._masterImportFile = null;

        EModal.form({
            title: 'Import Master Sarpras',
            size: 'xl',
            confirmText: 'Import Data',
            form: `
                <style>
                    .sp-import-shell {
                        display:grid;
                        grid-template-columns:minmax(0, 1.08fr) minmax(320px, 0.92fr);
                        gap:24px;
                        align-items:start;
                    }
                    .sp-import-card {
                        position:relative;
                        border:1px solid #dbe3ef;
                        border-radius:24px;
                        background:linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
                        padding:24px;
                        box-shadow:0 18px 50px rgba(15, 23, 42, 0.06);
                        overflow:hidden;
                    }
                    .sp-import-card::before {
                        content:'';
                        position:absolute;
                        inset:0 0 auto 0;
                        height:1px;
                        background:linear-gradient(90deg, rgba(59,130,246,0.12), rgba(255,255,255,0));
                    }
                    .sp-import-card--upload {
                        background:
                            radial-gradient(circle at top left, rgba(59,130,246,0.12), transparent 34%),
                            linear-gradient(180deg, #ffffff 0%, #f7fbff 100%);
                    }
                    .sp-import-card--guide {
                        background:
                            radial-gradient(circle at top right, rgba(14,165,233,0.10), transparent 34%),
                            linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
                    }
                    .sp-import-section-title {
                        margin:0 0 18px;
                        display:flex;
                        align-items:center;
                        gap:10px;
                        font-family:var(--font-heading);
                        font-size:0.78rem;
                        font-weight:800;
                        letter-spacing:0.12em;
                        text-transform:uppercase;
                        color:#1d4ed8;
                    }
                    .sp-import-section-title svg {
                        width:18px;
                        height:18px;
                        flex-shrink:0;
                    }
                    .sp-import-hero {
                        margin-bottom:18px;
                    }
                    .sp-import-hero-badge {
                        display:inline-flex;
                        align-items:center;
                        gap:8px;
                        padding:8px 12px;
                        border-radius:999px;
                        background:#dbeafe;
                        color:#1d4ed8;
                        font-size:0.74rem;
                        font-weight:800;
                        letter-spacing:0.08em;
                        text-transform:uppercase;
                        margin-bottom:12px;
                    }
                    .sp-import-hero h4,
                    .sp-import-preview-head h4 {
                        margin:0 0 8px;
                        color:#0f172a;
                        font-size:1.25rem;
                        line-height:1.25;
                    }
                    .sp-import-hero p,
                    .sp-import-preview-head p {
                        margin:0;
                        color:#475569;
                        font-size:0.93rem;
                        line-height:1.65;
                    }
                    .sp-import-dropzone {
                        border:2px dashed #93c5fd;
                        border-radius:24px;
                        background:linear-gradient(180deg, rgba(239,246,255,0.96) 0%, rgba(248,250,252,0.98) 100%);
                        padding:28px 24px;
                        min-height:264px;
                        display:flex;
                        flex-direction:column;
                        align-items:center;
                        justify-content:center;
                        text-align:center;
                        cursor:pointer;
                        transition:all 0.22s ease;
                    }
                    .sp-import-dropzone:hover,
                    .sp-import-dropzone.dragover {
                        border-color:#2563eb;
                        background:linear-gradient(180deg, #dbeafe 0%, #eff6ff 100%);
                        box-shadow:0 0 0 5px rgba(37, 99, 235, 0.08);
                        transform:translateY(-1px);
                    }
                    .sp-import-dropzone.file-ready {
                        border-color:#2563eb;
                        background:linear-gradient(180deg, #dbeafe 0%, #f8fbff 100%);
                    }
                    .sp-import-dropzone-icon {
                        width:78px;
                        height:78px;
                        border-radius:24px;
                        display:flex;
                        align-items:center;
                        justify-content:center;
                        background:linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
                        color:#fff;
                        box-shadow:0 18px 32px rgba(37, 99, 235, 0.2);
                        margin-bottom:18px;
                    }
                    .sp-import-dropzone-icon svg {
                        width:34px;
                        height:34px;
                        margin:0;
                        color:currentColor;
                    }
                    .sp-import-dropzone h4 {
                        margin:0 0 10px;
                        color:#0f172a;
                        font-size:1.08rem;
                    }
                    .sp-import-dropzone p {
                        margin:0;
                        max-width:420px;
                        color:#475569;
                        font-size:0.92rem;
                        line-height:1.65;
                    }
                    .sp-import-dropzone-meta {
                        display:flex;
                        gap:10px;
                        flex-wrap:wrap;
                        justify-content:center;
                        margin-top:16px;
                    }
                    .sp-import-dropzone-meta span {
                        display:inline-flex;
                        align-items:center;
                        padding:7px 12px;
                        border-radius:999px;
                        background:rgba(255,255,255,0.9);
                        border:1px solid rgba(148,163,184,0.32);
                        color:#334155;
                        font-size:0.76rem;
                        font-weight:700;
                    }
                    .sp-import-file-chip {
                        display:none;
                        margin-top:16px;
                        padding:14px 16px;
                        border-radius:18px;
                        border:1px solid #bfdbfe;
                        background:#ffffff;
                        color:#0f172a;
                        text-align:left;
                        gap:12px;
                        align-items:flex-start;
                    }
                    .sp-import-file-chip-icon {
                        width:38px;
                        height:38px;
                        border-radius:12px;
                        background:#dbeafe;
                        color:#1d4ed8;
                        display:flex;
                        align-items:center;
                        justify-content:center;
                        flex-shrink:0;
                    }
                    .sp-import-file-chip-icon svg {
                        width:18px;
                        height:18px;
                    }
                    .sp-import-file-chip strong {
                        display:block;
                        margin-bottom:2px;
                        font-size:0.92rem;
                    }
                    .sp-import-file-chip span {
                        display:block;
                        color:#64748b;
                        font-size:0.8rem;
                        line-height:1.5;
                    }
                    .sp-import-actions {
                        display:flex;
                        gap:10px;
                        flex-wrap:wrap;
                        margin-top:18px;
                    }
                    .sp-import-quicklist {
                        display:grid;
                        gap:10px;
                        margin-top:18px;
                    }
                    .sp-import-quickitem {
                        display:flex;
                        gap:12px;
                        align-items:flex-start;
                        padding:12px 14px;
                        border-radius:16px;
                        background:rgba(255,255,255,0.92);
                        border:1px solid #e2e8f0;
                    }
                    .sp-import-quickitem-badge {
                        width:28px;
                        height:28px;
                        border-radius:999px;
                        background:#dbeafe;
                        color:#1d4ed8;
                        display:flex;
                        align-items:center;
                        justify-content:center;
                        font-size:0.8rem;
                        font-weight:800;
                        flex-shrink:0;
                    }
                    .sp-import-quickitem strong {
                        display:block;
                        margin-bottom:3px;
                        color:#0f172a;
                        font-size:0.88rem;
                    }
                    .sp-import-quickitem span {
                        color:#475569;
                        font-size:0.84rem;
                        line-height:1.5;
                    }
                    .sp-import-note {
                        margin-top:18px;
                        padding:15px 16px;
                        border-radius:18px;
                        background:linear-gradient(180deg, #fff7ed 0%, #fffbeb 100%);
                        border:1px solid #fed7aa;
                        color:#9a3412;
                        font-size:0.86rem;
                        line-height:1.65;
                    }
                    .sp-import-note strong { color:#7c2d12; }
                    .sp-import-note code,
                    .sp-import-mini-item code {
                        display:inline-block;
                        padding:2px 7px;
                        border-radius:8px;
                        background:rgba(255,255,255,0.9);
                        border:1px solid rgba(251,146,60,0.25);
                        color:#9a3412;
                        font-size:0.78rem;
                        font-weight:700;
                    }
                    .sp-import-preview-head {
                        display:flex;
                        align-items:flex-start;
                        justify-content:space-between;
                        gap:16px;
                        margin-bottom:16px;
                    }
                    .sp-import-pill {
                        display:inline-flex;
                        align-items:center;
                        padding:8px 12px;
                        border-radius:999px;
                        background:#e0f2fe;
                        color:#0369a1;
                        font-size:0.75rem;
                        font-weight:800;
                        letter-spacing:0.05em;
                        text-transform:uppercase;
                        white-space:nowrap;
                    }
                    .sp-import-template-wrap {
                        border:1px solid #dbe3ef;
                        border-radius:18px;
                        overflow:hidden;
                        background:#fff;
                        box-shadow:inset 0 1px 0 rgba(255,255,255,0.7);
                    }
                    .sp-import-template {
                        width:100%;
                        border-collapse:collapse;
                        font-size:0.85rem;
                    }
                    .sp-import-template th,
                    .sp-import-template td {
                        border:1px solid #dbe3ef;
                        padding:12px 14px;
                        vertical-align:top;
                    }
                    .sp-import-template th {
                        background:#eff6ff;
                        color:#1e3a8a;
                        font-weight:700;
                        white-space:nowrap;
                    }
                    .sp-import-template td {
                        color:#334155;
                        background:#fff;
                    }
                    .sp-import-mini {
                        display:grid;
                        gap:12px;
                        grid-template-columns:repeat(3, minmax(0, 1fr));
                    }
                    .sp-import-mini-item {
                        border:1px solid #e2e8f0;
                        border-radius:16px;
                        padding:16px;
                        background:#fff;
                    }
                    .sp-import-mini-item h5 {
                        margin:0 0 8px;
                        color:#0f172a;
                        font-size:0.92rem;
                    }
                    .sp-import-mini-item p {
                        margin:0;
                        color:#475569;
                        font-size:0.84rem;
                        line-height:1.6;
                    }
                    @media (max-width: 980px) {
                        .sp-import-shell { grid-template-columns: 1fr; }
                        .sp-import-mini { grid-template-columns:1fr; }
                    }
                    @media (max-width: 640px) {
                        .sp-import-card { padding:18px; border-radius:20px; }
                        .sp-import-dropzone { min-height:220px; padding:24px 18px; border-radius:20px; }
                        .sp-import-dropzone-icon { width:64px; height:64px; border-radius:20px; }
                        .sp-import-dropzone-icon svg { width:28px; height:28px; }
                        .sp-import-preview-head { flex-direction:column; }
                        .sp-import-template-wrap { overflow-x:auto; }
                    }
                </style>
                <div class="sp-import-shell">
                    <div class="sp-import-card sp-import-card--upload">
                        <div class="sp-import-section-title">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            Area Upload
                        </div>
                        <div class="sp-import-hero">
                            <div class="sp-import-hero-badge">CSV Master Data</div>
                            <h4>Import banyak item lebih cepat</h4>
                            <p>Upload satu file CSV untuk menambahkan katalog master sarpras tanpa input manual satu per satu.</p>
                        </div>
                        <input type="file" id="masterImportFile" accept=".csv,text/csv" style="display:none">
                        <div class="sp-import-dropzone" id="masterImportDropzone">
                            <div class="sp-import-dropzone-icon">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                            </div>
                            <h4>Tarik file CSV atau klik untuk memilih</h4>
                            <p>Format yang didukung: <strong>CSV UTF-8</strong>. Pastikan kolom mengikuti struktur template agar proses import berjalan mulus.</p>
                            <div class="sp-import-dropzone-meta">
                                <span>1 file</span>
                                <span>UTF-8</span>
                                <span>Tanpa ZIP</span>
                            </div>
                        </div>
                        <div class="sp-import-file-chip" id="masterImportFileInfo"></div>
                        <div class="sp-import-actions">
                            <a href="${templateUrl}" class="btn btn-outline btn-sm" style="text-decoration:none; display:inline-flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                Download Template CSV
                            </a>
                        </div>
                        <div class="sp-import-quicklist">
                            <div class="sp-import-quickitem">
                                <div class="sp-import-quickitem-badge">1</div>
                                <div>
                                    <strong>Unduh template resmi</strong>
                                    <span>Gunakan template agar urutan dan nama kolom sesuai dengan yang dibaca sistem.</span>
                                </div>
                            </div>
                            <div class="sp-import-quickitem">
                                <div class="sp-import-quickitem-badge">2</div>
                                <div>
                                    <strong>Simpan sebagai CSV UTF-8</strong>
                                    <span>Encoding yang tepat membantu menghindari karakter aneh saat nama barang diimport.</span>
                                </div>
                            </div>
                        </div>
                        <div class="sp-import-note">
                            <strong>Field template mengikuti form manual Data Sarpras:</strong><br>
                            <code>nama</code>, <code>kategori_kode</code>, <code>kode</code>, dan <code>masa_manfaat_tahun</code>.<br>
                            Kolom <code>kode</code> boleh dikosongkan, nanti sistem akan membuat kode otomatis berdasarkan kategori.
                        </div>
                    </div>
                    <div class="sp-import-card sp-import-card--guide">
                        <div class="sp-import-section-title">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18v18H3z"/><path d="M8 8h8"/><path d="M8 12h8"/><path d="M8 16h5"/></svg>
                            Panduan Template
                        </div>
                        <div class="sp-import-preview-head">
                            <div>
                                <h4>Contoh struktur file</h4>
                                <p>Template di bawah menunjukkan kolom minimum yang perlu ada agar import master sarpras berhasil.</p>
                            </div>
                            <div class="sp-import-pill">4 Kolom Inti</div>
                        </div>
                        <div class="sp-import-template-wrap">
                            <table class="sp-import-template">
                                <thead>
                                    <tr>
                                        <th>nama</th>
                                        <th>kategori_kode</th>
                                        <th>kode</th>
                                        <th>masa_manfaat_tahun</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td>Kursi Guru</td>
                                        <td>MEB</td>
                                        <td>MEB.1</td>
                                        <td>5</td>
                                    </tr>
                                    <tr>
                                        <td>LCD Proyektor</td>
                                        <td>ELK</td>
                                        <td></td>
                                        <td>4</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        <div class="sp-import-mini" style="margin-top:16px;">
                            <div class="sp-import-mini-item">
                                <h5>kategori_kode</h5>
                                <p>Isi dengan kode kategori yang sudah ada di referensi kategori Sarpras, misalnya <strong>MEB</strong> atau <strong>ELK</strong>.</p>
                            </div>
                            <div class="sp-import-mini-item">
                                <h5>kode</h5>
                                <p>Boleh diisi manual. Jika dikosongkan, sistem membuat kode otomatis dengan format <code>&lt;kategori_kode&gt;.&lt;nomor&gt;</code>.</p>
                            </div>
                            <div class="sp-import-mini-item">
                                <h5>masa_manfaat_tahun</h5>
                                <p>Isi angka tahun. Jika kosong, sistem memakai nilai default <strong>5</strong>.</p>
                            </div>
                        </div>
                    </div>
                </div>
            `,
            onOpen: () => {
                const $dropzone = $('#masterImportDropzone');
                const $fileInput = $('#masterImportFile');
                const $fileInfo = $('#masterImportFileInfo');

                const setFile = (file) => {
                    this._masterImportFile = file || null;
                    if (!file) {
                        $dropzone.removeClass('file-ready');
                        $fileInfo.hide().text('');
                        return;
                    }
                    $dropzone.addClass('file-ready');
                    $fileInfo
                        .html(`
                            <div class="sp-import-file-chip-icon">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                                    <polyline points="14 2 14 8 20 8"></polyline>
                                    <line x1="8" y1="13" x2="16" y2="13"></line>
                                    <line x1="8" y1="17" x2="13" y2="17"></line>
                                </svg>
                            </div>
                            <div>
                                <strong>${this.escapeHtml(file.name)}</strong>
                                <span>Ukuran file: ${(file.size / 1024).toFixed(1)} KB</span>
                                <span>Siap diimport ke katalog master sarpras.</span>
                            </div>
                        `)
                        .css('display', 'flex');
                };

                $dropzone.on('click', () => $fileInput.trigger('click'));
                $fileInput.on('change', (e) => setFile(e.target.files[0]));

                $dropzone.on('dragenter dragover', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    $dropzone.addClass('dragover');
                });

                $dropzone.on('dragleave dragend drop', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    $dropzone.removeClass('dragover');
                });

                $dropzone.on('drop', (e) => {
                    const file = e.originalEvent.dataTransfer?.files?.[0];
                    if (file) setFile(file);
                });
            },
            onConfirm: () => {
                const file = this._masterImportFile;
                if (!file) {
                    EModal.toast({ type: 'warning', title: 'File Belum Dipilih', message: 'Silakan pilih atau drag file CSV terlebih dahulu.' });
                    return false;
                }

                const fd = new FormData();
                fd.append('file', file);

                const loader = EModal.loading('Mengimport master sarpras...');
                this.api('master_sarpras.php?action=import-csv', { method: 'POST', data: fd }).done((res) => {
                    EModal.close(loader);
                    EModal.closeAll();
                    const errors = res.data?.errors || [];
                    const message = errors.length
                        ? `${res.message}. Catatan: ${errors.slice(0, 2).join(' | ')}`
                        : res.message;
                    EModal.toast({ title: 'Import Berhasil', message, duration: 6000 });
                    this.renderMasterSarpras($('#mainContent'));
                }).fail((xhr) => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Import Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan saat import.' });
                });
                return false;
            },
            onCancel: () => {
                this._masterImportFile = null;
            }
        });
    },

    formMasterSarpras(id) {
        const isEdit = id !== null && id !== undefined;
        // Fetch kategori from the proper kategori table (foreign key constraint) and satuan from referensi
        $.when(
            this.api('manage.php?entity=kategori&action=list'),
            this.api('referensi.php?action=list&kategori=satuan_sarpras')
        ).done((resKat, resSat) => {
            // Because we use $.when, the response is usually an array [data, textStatus, jqXHR]
            // We only need the response data from index 0
            const kData = (resKat && resKat[0] && resKat[0].data) ? resKat[0].data : (resKat && resKat.data ? resKat.data : []);
            const sData = (resSat && resSat[0] && resSat[0].data) ? resSat[0].data : (resSat && resSat.data ? resSat.data : []);
            
            const katOptions = kData.map(k => `<option value="${k.id}">${k.nama}</option>`).join('');
            const defaultSatuan = ['Unit', 'Buah', 'Set', 'Pcs', 'Lembar', 'Paket', 'Eks'];
            const satOptions = (sData && sData.length > 0)
                ? sData.map(s => `<option value="${s.nama}">${s.nama}</option>`).join('')
                : defaultSatuan.map(s => `<option value="${s}">${s}</option>`).join('');

            EModal.form({
                title: isEdit ? 'Edit Sarpras' : 'Tambah Sarpras',
                form: `
                    <div class="sp-form-row">
                        <div class="form-group"><label>Nama Barang (cth: Kursi Guru)</label><input class="form-input" id="f_msNama" required></div>
                        <div class="form-group"><label>Kategori</label><select class="form-select" id="f_msKat"><option value="">-- Pilih Kategori --</option>${katOptions}</select></div>
                    </div>
                    <div class="sp-form-row">
                        <div class="form-group"><label>Kode Barang (Otomatis)</label><input class="form-input" id="f_msKode" placeholder="Pilih kategori dlu"></div>
                        <div class="form-group"><label>Satuan</label><select class="form-select" id="f_msSatuan">${satOptions}</select></div>
                    </div>
                    <div class="sp-form-row">
                        <div class="form-group"><label>Masa Manfaat (Tahun)</label><input type="number" class="form-input" id="f_msManfaat" value="5" required></div>
                    </div>
                    <div style="font-size:0.75rem; color:var(--text-muted); background:#f8fafc; padding:10px; border-radius:8px; border:1px solid #e2e8f0; margin-top:10px;">
                        <strong>Catatan:</strong> Detail seperti Merk, Spesifikasi, dan Tanggal Perolehan diisi saat penginputan inventaris (Form AHP-BHP, Kendaraan, atau Buku).
                    </div>
                `,
                onOpen: () => {
                    // Auto-generation logic for Kode Barang
                    $('#f_msKat').on('change', function() {
                        const katId = $(this).val();
                        if (!katId) { $('#f_msKode').val(''); return; }
                        
                        const selectedKat = kData.find(k => k.id == katId);
                        if (selectedKat && selectedKat.kode) {
                            // Fetch existing items for this category to determine next number
                            Sarpras.api(`master_sarpras.php?action=list&kategori_id=${katId}`).done(res => {
                                let maxSeq = 0;
                                (res.data || []).forEach(item => {
                                    if (item.kode && item.kode.startsWith(selectedKat.kode + '.')) {
                                        const part = parseInt(item.kode.replace(selectedKat.kode + '.', ''), 10);
                                        if (!isNaN(part) && part > maxSeq) maxSeq = part;
                                    }
                                });
                                const nextNum = maxSeq > 0 ? (maxSeq + 1) : (res.data ? res.data.length + 1 : 1);
                                $('#f_msKode').val(`${selectedKat.kode}.${nextNum}`);
                            });
                        }
                    });

                    if (isEdit) {
                        this.api('master_sarpras.php?action=list').done(res => {
                            const d = res.data.find(x => x.id == id);
                            if (d) {
                                $('#f_msNama').val(d.nama);
                                $('#f_msKode').val(d.kode); 
                                $('#f_msKat').val(d.kategori_id);
                                if (d.satuan) $('#f_msSatuan').val(d.satuan);
                                $('#f_msManfaat').val(d.masa_manfaat_default);
                            }
                        });
                    }
                },
                onConfirm: () => {
                    const data = {
                        id,
                        nama: $('#f_msNama').val() ? $('#f_msNama').val().trim() : '',
                        kode: $('#f_msKode').val() ? $('#f_msKode').val().trim() : '', 
                        satuan: $('#f_msSatuan').val() || 'Unit',
                        kategori_id: $('#f_msKat').val(),
                        masa_manfaat_default: $('#f_msManfaat').val() || 5
                    };
                    if (!data.nama || !data.kategori_id) {
                        EModal.toast({type:'error', title:'Error', message:'Nama dan Kategori wajib diisi'});
                        return false;
                    }

                    const loader = EModal.loading(isEdit ? 'Memperbarui sarpras...' : 'Menambahkan sarpras...');
                    this.api(`master_sarpras.php?action=${isEdit?'update':'create'}`, { method: 'POST', data }).done(() => {
                        EModal.close(loader);
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: isEdit ? 'Data sarpras berhasil diperbarui' : 'Data sarpras berhasil ditambahkan' });
                        this.renderMasterSarpras($('#mainContent'));
                    }).fail(xhr => {
                        EModal.close(loader);
                        EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan data.'});
                    });
                    return false;
                }
            });
        }).fail(() => {
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat kategori atau satuan sarpras.' });
        });
    },

    delMasterSarpras(id, name) {
        EModal.confirm({
            title: 'Hapus Jenis Aset',
            message: `Yakin hapus <strong>${name}</strong> dari katalog?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus data katalog...');
                this.api('master_sarpras.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Data sarpras "${name}" berhasil dihapus dari katalog.` });
                    this.renderMasterSarpras($('#mainContent'));
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus data dari katalog.' });
                });
            }
        });
    },

    /**
     * PAGE: SARPRAS DETAIL
     */
    renderSarprasDetail($container, id) {
        if (!id) return this.navigate('tanah');
        $container.html('<div class="skeleton" style="height:400px"></div>');
        
        const canSarpras = this.hasPermission('sarpras_manage');
        const u = this.state.user || {};
        const isPJ = u.custom_role_name === 'Penanggung Jawab Ruangan' || (u.scoped_ruang_ids && u.scoped_ruang_ids.length > 0);

        this.api(`sarpras.php?action=get&id=${id}`).done(res => {
            const s = res.data;
            if (!s) {
                $container.html('<div class="sp-empty">Data sarpras tidak ditemukan.</div>');
                return;
            }

            const bc = [{ label: 'Tanah', route: 'tanah' }];
            if (s.ruang_id && s.ruang_nama) {
                bc.push({ label: s.ruang_nama, route: 'sarpras', params: { ruang_id: s.ruang_id } });
            }
            bc.push({ label: s.nama || 'Detail' });
            this.setBreadcrumbs(bc);

            const distribusi = Array.isArray(s.distribusi) ? s.distribusi : [];
            const riwayatMasuk = Array.isArray(s.riwayat_masuk) ? s.riwayat_masuk : [];
            const totalMasukUnit = riwayatMasuk.reduce((acc, rm) => acc + parseInt(rm.jumlah || 0, 10), 0);
            const tahunList = Array.from(new Set(riwayatMasuk.map(rm => {
                const t = String(rm.tanggal || '');
                return (t.length >= 4 && t !== '0000-00-00') ? t.substring(0, 4) : '';
            }).filter(Boolean))).sort();
            const sisaGudang = s.sisa_gudang !== undefined ? s.sisa_gudang : (s.ruang_id ? 0 : (s.jumlah || 0));
            const totalDist = s.total_terdistribusi !== undefined ? s.total_terdistribusi : distribusi.reduce((acc, d) => acc + parseInt(d.jumlah || 0, 10), 0);
            const grupBadge = this.getAssetGroupBadge(s.grup_pintasan) || '<span class="badge" style="background:#f1f5f9; color:#475569;">Umum / Tanpa Grup</span>';
            const editRuangArg = s.ruang_id ? s.ruang_id : 'null';
            const editGrupArg = s.grup_pintasan ? `'${String(s.grup_pintasan).replace(/'/g, "\\'")}'` : 'null';

            const riwayatMasukRows = riwayatMasuk.length ? riwayatMasuk.map((rm, idx) => {
                const tglStr = (rm.tanggal && rm.tanggal !== '0000-00-00') ? this.formatDate(rm.tanggal) : '-';
                const thnStr = (rm.tanggal && rm.tanggal !== '0000-00-00') ? String(rm.tanggal).substring(0, 4) : '-';
                const isRestock = rm.jenis_transaksi === 'restock';
                const jenisBadge = isRestock
                    ? '<span class="badge" style="background:#eef2ff;color:#4338ca;border:1px solid #c7d2fe;font-size:0.72rem;">Penerimaan Tambahan</span>'
                    : '<span class="badge badge-success" style="font-size:0.72rem;">Pengadaan Awal</span>';
                const merkSpek = [rm.merk ? `<strong>${this.escapeHtml(rm.merk)}</strong>` : '', rm.spesifikasi ? this.escapeHtml(rm.spesifikasi) : ''].filter(Boolean).join(' &bull; ') || '-';
                return `
                    <tr>
                        <td style="text-align:center;">${idx + 1}</td>
                        <td>
                            <span style="display:inline-block;background:#eff6ff;color:#1d4ed8;font-weight:700;font-size:0.72rem;padding:1px 7px;border-radius:6px;margin-right:4px;">${this.escapeHtml(thnStr)}</span>
                            <span>${this.escapeHtml(tglStr)}</span>
                        </td>
                        <td>${jenisBadge}</td>
                        <td style="text-align:center;"><strong>${parseInt(rm.jumlah || 0, 10)}</strong> unit</td>
                        <td style="max-width:260px;">${merkSpek}</td>
                        <td style="text-align:right;white-space:nowrap;">Rp ${this.formatNumber(rm.harga_satuan || 0)}<br><small style="color:var(--text-muted);">Total: Rp ${this.formatNumber(rm.total_harga || 0)}</small></td>
                        <td>${this.escapeHtml(rm.asal_perolehan || '-')}</td>
                        <td>${this.escapeHtml(rm.keterangan || '-')}</td>
                    </tr>
                `;
            }).join('') : '';

            const perolehanSummaryHtml = riwayatMasuk.length > 1
                ? `<strong>${riwayatMasuk.length} Penerimaan</strong>${tahunList.length ? ` (${tahunList.join(', ')})` : ''} &bull; Total ${totalMasukUnit} unit <small style="color:#1d4ed8;">(lihat rincian di bawah)</small>`
                : `${s.tanggal_perolehan && s.tanggal_perolehan !== '0000-00-00' ? this.formatDate(s.tanggal_perolehan) : '-'} &bull; Rp ${this.formatNumber(s.harga_perolehan)} (${this.escapeHtml(s.asal_perolehan || '-')})`;

            const distRows = distribusi.length ? distribusi.map((d, idx) => `
                <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td><strong>${this.escapeHtml(d.ruang_nama || '-')}</strong></td>
                    <td>${this.escapeHtml(d.bangunan_nama || '-')}</td>
                    <td style="text-align:center;"><strong>${d.jumlah || 0}</strong> unit</td>
                    <td style="text-align:center;">
                        <span class="badge badge-success" style="font-size:0.75rem;">B: ${d.kondisi_baik || 0}</span>
                        <span class="badge badge-warning" style="font-size:0.75rem;">RR: ${d.kondisi_rusak_ringan || 0}</span>
                        <span class="badge badge-danger" style="font-size:0.75rem;">RB: ${d.kondisi_rusak_berat || 0}</span>
                    </td>
                    <td>
                        <div class="sp-actions">
                            <button class="btn btn-outline btn-sm" onclick="Sarpras.navigate('sarpras', {ruang_id: ${d.ruang_id}})">Buka Ruangan</button>
                            ${d.id != s.id ? `<button class="btn btn-secondary btn-sm" onclick="Sarpras.navigate('sarpras-detail', {id: ${d.id}})">Detail</button>` : ''}
                        </div>
                    </td>
                </tr>
            `).join('') : '';
            
            $container.html(`
                <div class="sp-dashboard-grid">
                    <div class="sp-card" style="grid-column: 1 / -1">
                        <div class="sp-card-header">
                            <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg> ${this.escapeHtml(s.nama || '')}</h3>
                            ${(canSarpras || isPJ) ? `
                            <div class="sp-toolbar">
                                <button class="btn btn-outline btn-sm" id="btnUbahGrupSarpras">Ubah Grup / Kategori</button>
                                <button class="btn btn-primary btn-sm" onclick="Sarpras.formSarpras(${s.id}, ${editRuangArg}, ${editGrupArg})">Edit Data</button>
                                <button class="btn btn-secondary btn-sm" onclick="Sarpras.printDetail(${s.id})">Cetak Label</button>
                            </div>` : ''}
                        </div>
                        <div class="sp-card-body">
                            <div class="sp-form-row">
                                <div class="sp-info-group">
                                    <div class="sp-foto-grid" id="sFotos">${this.renderSarprasFotosHtml(s.fotos, s.id)}</div>
                                </div>
                                <div class="sp-info-details">
                                    <div class="sp-row"><span class="sp-label">Kode Inventaris</span><span class="sp-value">${this.escapeHtml(s.kode_inventaris || '-')}</span></div>
                                    <div class="sp-row"><span class="sp-label">Grup Aset</span><span class="sp-value" style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">${grupBadge}</span></div>
                                    <div class="sp-row"><span class="sp-label">Kategori</span><span class="sp-value">${this.escapeHtml(s.kategori_nama || '-')} (${this.escapeHtml(s.kategori_kode || '-')})</span></div>
                                    <div class="sp-row"><span class="sp-label">Merk / Spek</span><span class="sp-value">${this.escapeHtml(s.merk || '-')} / ${this.escapeHtml(s.spesifikasi || '-')}</span></div>
                                    <div class="sp-row"><span class="sp-label">Lokasi</span><span class="sp-value">${s.ruang_id ? `${this.escapeHtml(s.ruang_nama || '-')} &bull; ${this.escapeHtml(s.bangunan_nama || '-')} &bull; ${this.escapeHtml(s.tanah_nama || '-')}` : 'Gudang / Induk Inventaris'}</span></div>
                                    <div class="sp-row"><span class="sp-label">Perolehan</span><span class="sp-value">${perolehanSummaryHtml}</span></div>
                                    <div class="sp-row"><span class="sp-label">Masa Manfaat</span><span class="sp-value">${s.masa_manfaat_tahun || 0} Tahun</span></div>
                                    
                                    <div class="kondisi-grid" style="margin-top:20px">
                                        <div class="kondisi-item baik"><div class="num">${s.kondisi_baik || 0}</div><div class="lbl">BAIK</div></div>
                                        <div class="kondisi-item rr"><div class="num">${s.kondisi_rusak_ringan || 0}</div><div class="lbl">R. RINGAN</div></div>
                                        <div class="kondisi-item rb"><div class="num">${s.kondisi_rusak_berat || 0}</div><div class="lbl">R. BERAT</div></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="sp-card" style="grid-column: 1 / -1">
                        <div class="sp-card-header" style="flex-wrap:wrap; gap:10px;">
                            <h3>Riwayat Penerimaan / Batch Perolehan</h3>
                            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; font-size:0.82rem;">
                                <span class="badge" style="background:#eef2ff; color:#4338ca; border:1px solid #c7d2fe;"><strong>${riwayatMasuk.length}</strong> Penerimaan</span>
                                <span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;">Total Diterima: <strong>${totalMasukUnit}</strong> unit</span>
                                ${(canSarpras && !s.ruang_id) ? `<button class="btn btn-primary btn-sm" onclick="Sarpras.formRestock(${s.id})">+ Tambah Penerimaan</button>` : ''}
                            </div>
                        </div>
                        <div class="sp-card-body">
                            <div class="sp-table-wrapper">
                                ${riwayatMasuk.length ? `
                                    <table class="sp-table no-pagination" data-no-paginate="true">
                                        <thead>
                                            <tr>
                                                <th style="width:45px; text-align:center;">No</th>
                                                <th>Tahun / Tanggal</th>
                                                <th>Jenis</th>
                                                <th style="text-align:center;">Jumlah</th>
                                                <th>Merk / Spesifikasi</th>
                                                <th style="text-align:right;">Harga Satuan / Total</th>
                                                <th>Asal Dana</th>
                                                <th>Keterangan</th>
                                            </tr>
                                        </thead>
                                        <tbody>${riwayatMasukRows}</tbody>
                                    </table>
                                ` : '<div class="sp-empty">Belum ada riwayat penerimaan barang.</div>'}
                            </div>
                        </div>
                    </div>

                    <div class="sp-card" style="grid-column: 1 / -1">
                        <div class="sp-card-header" style="flex-wrap:wrap; gap:10px;">
                            <h3>Distribusi Barang ke Ruangan</h3>
                            <div style="display:flex; gap:8px; flex-wrap:wrap; font-size:0.82rem;">
                                <span class="badge" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;">Sisa Gudang: <strong>${sisaGudang}</strong> unit</span>
                                <span class="badge" style="background:#ecfdf5; color:#047857; border:1px solid #a7f3d0;">Terdistribusi: <strong>${totalDist}</strong> unit (${distribusi.length} ruang)</span>
                            </div>
                        </div>
                        <div class="sp-card-body">
                            <div class="sp-table-wrapper">
                                ${distribusi.length ? `
                                    <table class="sp-table">
                                        <thead>
                                            <tr>
                                                <th style="width:45px; text-align:center;">No</th>
                                                <th>Nama Ruangan</th>
                                                <th>Bangunan / Gedung</th>
                                                <th style="text-align:center;">Jumlah</th>
                                                <th style="text-align:center;">Kondisi</th>
                                                <th>Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody>${distRows}</tbody>
                                    </table>
                                ` : '<div class="sp-empty">Barang ini belum terdistribusi ke ruangan mana pun (masih tersimpan di gudang).</div>'}
                            </div>
                        </div>
                    </div>
                    
                    <div class="sp-card">
                        <div class="sp-card-header"><h3>Riwayat Perbaikan</h3><button class="btn btn-sm" onclick="Sarpras.formRepair(${s.id})">+ Catat</button></div>
                        <div class="sp-card-body"><div class="sp-table-wrapper">${this.renderRepairTable(s.perbaikan)}</div></div>
                    </div>
                    
                    <div class="sp-card">
                        <div class="sp-card-header"><h3>Riwayat Periodik</h3></div>
                        <div class="sp-card-body"><div class="sp-table-wrapper">${this.renderPeriodikTable(s.periodik)}</div></div>
                    </div>
                </div>
            `);

            $('#btnUbahGrupSarpras').on('click', () => this.formUbahGrupSarpras(s));
        }).fail(xhr => {
            $container.html(`
                <div class="sp-empty" style="padding:40px;text-align:center;">
                    <div style="font-size:1.1rem;font-weight:600;color:var(--text-danger,#ef4444);margin-bottom:8px;">Gagal Memuat Detail Sarpras</div>
                    <div style="color:var(--text-muted);margin-bottom:16px;">${xhr.responseJSON?.message || 'Terjadi kesalahan saat mengambil data.'}</div>
                    <button class="btn btn-secondary btn-sm" onclick="window.history.back()">Kembali</button>
                </div>
            `);
        });
    },

    formUbahGrupSarpras(s) {
        this.api('manage.php?entity=kategori&action=list').done(resKat => {
            const kData = resKat.data || [];
            const katOpts = kData.map(k => `<option value="${k.id}" ${k.id == s.kategori_id ? 'selected' : ''}>${this.escapeHtml(k.nama)}</option>`).join('');
            const curGrup = s.grup_pintasan || '';

            EModal.form({
                title: 'Ubah Grup & Kategori Aset',
                size: 'md',
                form: `
                    <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px; margin-bottom:16px;">
                        <div style="font-weight:700; color:#0f172a;">${this.escapeHtml(s.nama || '')}</div>
                        <div style="font-size:0.8rem; color:#64748b;">Kode: ${this.escapeHtml(s.kode_inventaris || '-')}</div>
                    </div>
                    <div class="form-group">
                        <label>Grup Pintasan Aset</label>
                        <select class="form-select" id="f_ugGrup">
                            <option value="ahp-bhp" ${curGrup === 'ahp-bhp' ? 'selected' : ''}>Alat</option>
                            <option value="angkutan" ${curGrup === 'angkutan' ? 'selected' : ''}>Angkutan</option>
                            <option value="buku" ${curGrup === 'buku' ? 'selected' : ''}>Buku</option>
                            <option value="" ${curGrup === '' ? 'selected' : ''}>Umum (Tanpa Label Grup)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Kategori Inventaris</label>
                        <select class="form-select" id="f_ugKat">
                            ${katOpts}
                        </select>
                    </div>
                    <div class="form-group" style="margin-top:12px;">
                        <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:500;">
                            <input type="checkbox" id="f_ugSyncBatch" checked>
                            <span>Terapkan perubahan ke seluruh lokasi/ruangan dengan kode inventaris yang sama</span>
                        </label>
                    </div>
                `,
                onConfirm: () => {
                    const payload = {
                        id: s.id,
                        grup_pintasan: $('#f_ugGrup').val(),
                        kategori_id: $('#f_ugKat').val(),
                        sync_batch: $('#f_ugSyncBatch').is(':checked') ? 1 : 0
                    };
                    const loader = EModal.loading('Memperbarui grup & kategori...');
                    this.api('sarpras.php?action=update-grup', { method: 'POST', data: payload }).done(res => {
                        EModal.close(loader);
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Grup dan kategori berhasil diperbarui' });
                        this.renderSarprasDetail($('#mainContent'), s.id);
                    }).fail(xhr => {
                        EModal.close(loader);
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal memperbarui grup.' });
                    });
                    return false;
                }
            });
        }).fail(() => {
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat daftar kategori.' });
        });
    },

    renderSarprasFotosHtml(fotos, sarprasId) {
        fotos = Array.isArray(fotos) ? fotos : [];
        let html = fotos.map(f => `
            <div class="sp-foto-item">
                <img src="${this.state.baseUrl}${String(f.foto_path || '').replace(/^[\\\/]+/, '')}" onerror="this.style.opacity='0.4'; this.title='Gambar tidak ditemukan';">
                <button class="sp-foto-delete" onclick="Sarpras.delSarprasFoto(${f.id}, ${sarprasId})">&times;</button>
            </div>
        `).join('');
        if (fotos.length < 5) html += `<div class="sp-foto-upload" onclick="Sarpras.triggerSarprasUpload()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg><span>Upload</span><input type="file" id="sFileInp" style="display:none" accept="image/*" onchange="Sarpras.doSarprasUpload(${sarprasId}, this)"></div>`;
        return html;
    },

    triggerSarprasUpload() { $('#sFileInp').click(); },
    
    doSarprasUpload(id, input) {
        if (!input.files[0]) return;
        const fd = new FormData(); fd.append('sarpras_id', id); fd.append('foto', input.files[0]);
        const loader = EModal.loading('Uploading...');
        this.api('sarpras.php?action=upload-foto', { method: 'POST', data: fd }).done(() => {
            EModal.close(loader); this.api(`sarpras.php?action=get&id=${id}`).done(res => $('#sFotos').html(this.renderSarprasFotosHtml(res.data.fotos, id)));
        }).fail(() => EModal.close(loader));
    },

    delSarprasFoto(fid, sid) {
        EModal.confirm({
            title: 'Hapus Foto',
            message: 'Yakin hapus foto ini?',
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus foto...');
                this.api('sarpras.php?action=delete-foto', { method: 'POST', data: { foto_id: fid } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || 'Foto barang berhasil dihapus.' });
                    this.api(`sarpras.php?action=get&id=${sid}`).done(res2 => $('#sFotos').html(this.renderSarprasFotosHtml(res2.data.fotos, sid)));
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus foto.' });
                });
            }
        });
    },

    renderRepairTable(repairs) {
        repairs = Array.isArray(repairs) ? repairs : [];
        if (!repairs.length) return '<div class="sp-empty">Belum ada perbaikan.</div>';
        return `<table class="sp-table"><thead><tr><th>Tgl</th><th>Deskripsi</th><th>Status</th></tr></thead><tbody>${repairs.map(r => `<tr><td>${this.formatDate(r.tanggal)}</td><td>${this.escapeHtml(r.deskripsi || '-')}</td><td><span class="badge badge-${r.status === 'Selesai' ? 'success' : 'warning'}">${this.escapeHtml(r.status || '-')}</span></td></tr>`).join('')}</tbody></table>`;
    },

    renderPeriodikTable(periodics) {
        periodics = Array.isArray(periodics) ? periodics : [];
        if (!periodics.length) return '<div class="sp-empty">Belum ada data periodik.</div>';
        return `<table class="sp-table"><thead><tr><th>Periode</th><th>Tahun</th><th>B / RR / RB</th><th>Updater</th></tr></thead><tbody>${periodics.map(p => `<tr><td>${this.escapeHtml(p.periode || '-')}</td><td>${this.escapeHtml(p.tahun || '-')}</td><td>${p.kondisi_baik || 0} / ${p.kondisi_rusak_ringan || 0} / ${p.kondisi_rusak_berat || 0}</td><td>${this.escapeHtml(p.updated_by_name || '-')}</td></tr>`).join('')}</tbody></table>`;
    },

    /**
     * PAGE: PERBAIKAN
     */
    renderPerbaikan($container) {
        $container.html('<div class="skeleton" style="height:300px"></div>');
        this.api('manage.php?entity=perbaikan&action=list').done(res => {
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header" style="display:flex; justify-content:space-between; align-items:center;">
                        <h3>Data Perbaikan Aset</h3>
                        <div class="sp-actions" style="display:flex;gap:8px;flex-wrap:wrap;">
                            <button class="btn btn-secondary btn-sm" onclick="Sarpras.navigate('sop',{tab:'perbaikan'})">
                                📖 S.O.P Perbaikan
                            </button>
                            <button class="btn btn-secondary btn-sm" onclick="Sarpras.openRepairLogModal()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px; height:14px;"><path d="M6 9l6 6 6-6"/></svg>
                                Cetak Log Perbaikan
                            </button>
                        </div>
                    </div>
                    <div class="sp-card-body"><div class="sp-table-wrapper" id="repairListTable"></div></div>
                </div>
            `);
            if (!res.data.length) { $('#repairListTable').html('<div class="sp-empty">Tidak ada riwayat perbaikan.</div>'); return; }
            const rows = res.data.map(r => `
                <tr>
                    <td>
                        <strong>${r.sarpras_nama}</strong><br>
                        <small style="color:var(--text-muted)">${r.kode_inventaris}</small>
                    </td>
                    <td>${this.formatDate(r.tanggal)}</td>
                    <td>${r.deskripsi}</td>
                    <td><span class="badge badge-info">${r.ruang_nama || '<span style="color:var(--warning)">Gudang</span>'}</span></td>
                    <td><span class="badge badge-${r.status==='Selesai'?'success':(r.status==='Proses'?'warning':(r.status==='Penghapusan'?'danger':'info'))}">${r.status}</span></td>
                    <td>
                        <div class="sp-actions">
                            <button class="btn btn-primary btn-sm" onclick="Sarpras.formRepair(${r.sarpras_id}, ${r.id})">Update Progress</button>
                        </div>
                    </td>
                </tr>
            `).join('');
            $('#repairListTable').html(`<table class="sp-table"><thead><tr><th>Barang</th><th>Tanggal</th><th>Deskripsi</th><th>Lokasi</th><th>Status</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
        });
    },

    openRepairLogModal() {
        EModal.form({
            title: 'Cetak Log Perbaikan',
            form: `
                <div class="form-group"><label>Dari Tanggal</label><input type="date" class="form-input" id="rep_start" value="${new Date().toISOString().split('T')[0]}"></div>
                <div class="form-group"><label>Sampai Tanggal</label><input type="date" class="form-input" id="rep_end" value="${new Date().toISOString().split('T')[0]}"></div>
            `,
            onConfirm: () => {
                const start = $('#rep_start').val();
                const end = $('#rep_end').val();
                window.open(`api/manage.php?entity=laporan&action=print&type=perbaikan-log&start=${start}&end=${end}&token=${this.getToken()}`, '_blank');
                return true;
            }
        });
    },

    formRepair(sarprasId, id = null) {
        const isEdit = id !== null;
        EModal.form({
            title: isEdit ? 'Update Perbaikan / Penghapusan' : 'Catat Perbaikan Baru',
            size: 'md',
            form: `
                <div id="repairFormContainer">
                    <input type="hidden" id="f_rpId" value="${id || ''}">
                    <input type="hidden" id="f_rpSid" value="${sarprasId}">

                    <div id="rpItemSummary" style="display:none; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; margin-bottom:14px; font-size:0.84rem;"></div>
                    
                    <div class="sp-form-row" style="display:grid; grid-template-columns:1fr 1fr 110px; gap:12px; margin-bottom:15px;">
                        <div class="form-group">
                            <label>Tanggal</label>
                            <input type="date" class="form-input" id="f_rpTgl" value="${new Date().toISOString().split('T')[0]}">
                        </div>
                        <div class="form-group">
                            <label>Status</label>
                            <select class="form-select" id="f_rpStat">
                                <option value="Diajukan">Diajukan</option>
                                <option value="Proses">Dalam Proses</option>
                                <option value="Selesai">Selesai</option>
                                <option value="Batal">Dibatalkan</option>
                                <option value="Penghapusan">Penghapusan Barang</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>Jumlah Unit</label>
                            <input type="number" class="form-input" id="f_rpJumlah" value="1" min="1">
                        </div>
                    </div>

                    <div style="padding:9px 12px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; color:#1e40af; font-size:0.78rem; margin-bottom:14px; line-height:1.45;">
                        <strong>Sinkronisasi Kondisi Otomatis:</strong>
                        <em>Diajukan / Proses</em> &rarr; kondisi berubah ke <strong>Rusak Ringan</strong>;
                        <em>Selesai / Dibatalkan</em> &rarr; kembali ke <strong>Baik</strong>;
                        <em>Penghapusan</em> &rarr; barang dihapus dari ruangan tersebut.
                    </div>

                    <div class="form-group" style="margin-bottom:15px;">
                        <label>Deskripsi / Keluhan</label>
                        <textarea class="form-input" id="f_rpDesc" rows="3"></textarea>
                    </div>

                    <div id="row_selesai" style="display:none">
                        <div class="sp-form-row" style="display:grid; grid-template-columns:1fr 1fr; gap:15px; margin-bottom:15px;">
                            <div class="form-group">
                                <label>Biaya Perbaikan</label>
                                <input type="text" class="form-input sp-rupiah-input" id="f_rpHarga" value="0">
                                <input type="hidden" id="f_rpBiayaReal" value="0">
                            </div>
                            <div class="form-group">
                                <label>Bukti Bayar (PDF/IMG)</label>
                                <input type="file" class="form-input" id="f_rpBukti" accept=".pdf,.jpg,.jpeg,.png">
                            </div>
                        </div>
                    </div>

                    <div id="row_batal" style="display:none">
                        <div class="form-group" style="margin-bottom:15px;">
                            <label>Alasan Pembatalan</label>
                            <input class="form-input" id="f_rpBatal">
                        </div>
                    </div>

                    <div class="form-group">
                        <label>Catatan Tambahan</label>
                        <input class="form-input" id="f_rpCat">
                    </div>

                    <div id="warn_hapus" style="display:none; padding:10px; background:#fff1f2; border:1px solid #fda4af; border-radius:6px; color:#991b1b; font-size:0.85rem; margin-top:15px;">
                        <strong>Peringatan Penghapusan:</strong> Barang ini akan dipindahkan ke kategori "Dihapus" dan otomatis hilang dari ruangan tersebut setelah disimpan.
                    </div>

                    <!-- RIWAYAT LOG -->
                    <div id="repairLogSection" style="margin-top:25px; display:none;">
                        <div style="font-weight:700; font-size:0.8rem; color:var(--text-muted); text-transform:uppercase; margin-bottom:10px; border-bottom:1px solid #e2e8f0; padding-bottom:5px;">Riwayat Proses</div>
                        <div id="repairLogList" style="max-height:200px; overflow-y:auto; padding-right:5px;"></div>
                    </div>
                </div>
            `,
            onOpen: () => {
                const toggleFields = () => {
                    const status = $('#f_rpStat').val();
                    $('#row_selesai').toggle(status === 'Selesai');
                    $('#row_batal').toggle(status === 'Batal');
                    $('#warn_hapus').toggle(status === 'Penghapusan');
                };
                
                $('#f_rpStat').on('change', toggleFields);
                $('#f_rpHarga').on('input', function() {
                    const val = $(this).val().replace(/\./g, '');
                    $('#f_rpBiayaReal').val(val);
                });

                if (sarprasId) {
                    this.api(`sarpras.php?action=get&id=${sarprasId}`).done(resItem => {
                        const it = resItem.data;
                        if (it) {
                            const maxUnit = Math.max(1, parseInt(it.jumlah || 1, 10));
                            $('#f_rpJumlah').attr('max', maxUnit);
                            $('#rpItemSummary').html(
                                `<strong>${this.escapeHtml(it.nama)}</strong> <span style="color:#64748b;">(${this.escapeHtml(it.ruang_nama || 'Gudang')})</span><br>` +
                                `<span style="color:#475569;">Total: <strong>${it.jumlah}</strong> | Baik: <strong>${it.kondisi_baik}</strong> | RR: <strong>${it.kondisi_rusak_ringan}</strong> | RB: <strong>${it.kondisi_rusak_berat}</strong></span>`
                            ).show();
                        }
                    });
                }
                
                if (isEdit) {
                    this.api(`manage.php?entity=perbaikan&action=list`).done(res => {
                        const d = res.data.find(x => x.id == id);
                        if (d) { 
                            $('#f_rpTgl').val(d.tanggal); 
                            $('#f_rpStat').val(d.status === 'Dibatalkan' ? 'Batal' : d.status); 
                            $('#f_rpJumlah').val(d.jumlah || 1);
                            $('#f_rpDesc').val(d.deskripsi); 
                            $('#f_rpBatal').val(d.alasan_batal);
                            $('#f_rpHarga').val(Sarpras.formatNumber(d.biaya || 0));
                            $('#f_rpBiayaReal').val(d.biaya || 0);
                            $('#f_rpCat').val(d.catatan); 
                            toggleFields();
                        }
                    });

                    // Fetch Log
                    this.api(`manage.php?entity=perbaikan&action=log&id=${id}`).done(res => {
                        const logs = res.data || [];
                        if (logs.length > 0) {
                            const html = logs.map(l => `
                                <div style="margin-bottom:12px; padding:8px; background:#f8fafc; border-radius:8px; border-left:3px solid var(--primary);">
                                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                                        <span class="badge badge-info" style="font-size:0.7rem">${l.status}</span>
                                        <small style="color:var(--text-muted); font-size:0.7rem;">${this.formatDate(l.tanggal)}</small>
                                    </div>
                                    <div style="font-size:0.85rem; color:#1e293b;">${l.catatan || '-'}</div>
                                    <div style="font-size:0.7rem; color:var(--text-muted); margin-top:4px;">Oleh: ${l.updated_by_name || 'Sistem'}</div>
                                </div>
                            `).join('');
                            $('#repairLogList').html(html);
                            $('#repairLogSection').show();
                        }
                    });
                } else {
                    toggleFields();
                }
            },
            onConfirm: () => {
                const formData = new FormData();
                formData.append('id', $('#f_rpId').val());
                formData.append('sarpras_id', $('#f_rpSid').val());
                formData.append('tanggal', $('#f_rpTgl').val());
                formData.append('status', $('#f_rpStat').val());
                formData.append('jumlah', Math.max(1, parseInt($('#f_rpJumlah').val() || 1, 10)));
                formData.append('deskripsi', $('#f_rpDesc').val());
                formData.append('biaya', $('#f_rpBiayaReal').val());
                formData.append('alasan_batal', $('#f_rpBatal').val());
                formData.append('catatan', $('#f_rpCat').val());
                
                const fileInput = $('#f_rpBukti')[0];
                if (fileInput && fileInput.files[0]) {
                    formData.append('bukti_bayar', fileInput.files[0]);
                }
                
                $.ajax({
                    url: `api/manage.php?entity=perbaikan&action=${isEdit?'update':'create'}&token=${this.getToken()}`,
                    type: 'POST',
                    data: formData,
                    processData: false,
                    contentType: false,
                    success: (res) => {
                        EModal.closeAll(); EModal.toast({type:'success', title:'Berhasil disimpan'}); this.loadRouteFromHash();
                    },
                    error: (xhr) => {
                        const msg = xhr.responseJSON?.message || 'Terjadi kesalahan sistem';
                        EModal.toast({type:'error', title:'Gagal Simpan', message: msg});
                    }
                });
                return false;
            }
        });
    },

    /**
     * PAGE: PERIODIK
     */
    renderPeriodik($container) {
        const curYear = new Date().getFullYear();
        const curMonth = new Date().getMonth();
        const curQ = curMonth < 3 ? 'Q1' : (curMonth < 6 ? 'Q2' : (curMonth < 9 ? 'Q3' : 'Q4'));
        
        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header">
                    <h3>Update Data Periodik</h3>
                    <div class="sp-filter-bar">
                        <select class="form-select" id="p_qSel"><option value="Q1">Q1 (Jan-Mar)</option><option value="Q2">Q2 (Apr-Jun)</option><option value="Q3">Q3 (Jul-Sep)</option><option value="Q4">Q4 (Okt-Des)</option></select>
                        <input type="number" class="form-input" id="p_ySel" value="${curYear}">
                        <button class="btn btn-secondary btn-sm" onclick="Sarpras.loadPeriodik()">Filter</button>
                        <button class="btn btn-sm" onclick="Sarpras.copyPeriodik()">Salin dari Periode Lalu</button>
                    </div>
                </div>
                <div class="sp-card-body">
                    <div class="sp-table-wrapper" id="periodikTable"><div class="sp-empty">Pilih periode dan klik filter.</div></div>
                </div>
                <div class="sp-card-footer">
                    <button class="btn btn-primary" id="savePeriodikBtn" style="display:none" onclick="Sarpras.savePeriodik()">Simpan Perubahan</button>
                </div>
            </div>
        `);
        $('#p_qSel').val(curQ);
        this.loadPeriodik();
    },

    loadPeriodik() {
        const q = $('#p_qSel').val(), y = $('#p_ySel').val();
        $('#periodikTable').html('<div class="skeleton" style="height:300px"></div>');
        this.api(`manage.php?entity=periodik&action=list&periode=${q}&tahun=${y}`).done(res => {
            if (!res.data.length) { $('#periodikTable').html('<div class="sp-empty">Tidak ada data sarpras.</div>'); $('#savePeriodikBtn').hide(); return; }
            $('#savePeriodikBtn').show();
            const rows = res.data.map(s => `
                <tr data-sid="${s.id}">
                    <td><strong>${s.nama}</strong><br><small>${s.ruang_nama}</small></td>
                    <td>${s.jumlah}</td>
                    <td><input type="number" class="form-input p-baik" value="${s.p_baik !== null ? s.p_baik : s.kondisi_baik}" max="${s.jumlah}"></td>
                    <td><input type="number" class="form-input p-rr" value="${s.p_rr !== null ? s.p_rr : s.kondisi_rusak_ringan}"></td>
                    <td><input type="number" class="form-input p-rb" value="${s.p_rb !== null ? s.p_rb : s.kondisi_rusak_berat}"></td>
                    <td><input type="text" class="form-input p-cat" value="${s.p_catatan || ''}"></td>
                </tr>
            `).join('');
            $('#periodikTable').html(`
                <table class="sp-table sp-periodik-table">
                    <thead><tr><th>Sarpras / Ruang</th><th>Total Unit</th><th>Baik</th><th>R. Ringan</th><th>R. Berat</th><th>Catatan</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        });
    },

    savePeriodik() {
        const items = [];
        $('#periodikTable tbody tr').each((i, el) => {
            const $row = $(el);
            items.push({
                sarpras_id: $row.data('sid'),
                kondisi_baik: $row.find('.p-baik').val(),
                kondisi_rusak_ringan: $row.find('.p-rr').val(),
                kondisi_rusak_berat: $row.find('.p-rb').val(),
                catatan: $row.find('.p-cat').val()
            });
        });
        const q = $('#p_qSel').val(), y = $('#p_ySel').val();
        this.api('manage.php?entity=periodik&action=save', { method: 'POST', data: { periode: q, tahun: y, items } }).done(res => {
            EModal.toast({title:'Berhasil', message: res.message});
            this.loadPeriodik();
        });
    },

    copyPeriodik() {
        const q = $('#p_qSel').val(), y = $('#p_ySel').val();
        EModal.confirm({
            title: 'Salin Data', message: `Salin data kondisi dari periode sebelumnya ke ${q} ${y}?`,
            onConfirm: () => {
                this.api('manage.php?entity=periodik&action=copy-previous', { method: 'POST', data: { target_periode: q, target_tahun: y } }).done(res => {
                    EModal.toast({title:'Berhasil', message: res.message}); this.loadPeriodik();
                }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}));
            }
        });
    },

    /**
     * PAGE: BARCODE MANAGER
     */
    renderBarcodeManager($container) {
        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div>
                        <h3 style="margin:0">Cetak Label Barcode</h3>
                        <small style="color:var(--text-muted); display:block; margin-top:2px;">Label barcode inventaris sarpras sekolah (format siap cetak)</small>
                    </div>
                    <div class="sp-toolbar" style="display:flex; align-items:center; gap:8px;">
                        <span id="bcCountBadge" class="badge badge-info" style="display:none; font-size:0.8rem; padding:6px 12px;"></span>
                        <button id="btnPrintBarcode" class="btn btn-primary" onclick="window.print()" disabled>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;margin-right:6px;vertical-align:text-bottom"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                            Cetak Halaman Ini
                        </button>
                    </div>
                </div>
                <div class="sp-card-body">
                    <div class="sp-filter-bar no-print" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:20px;">
                        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; position:relative;">
                            <label style="font-weight:600; font-size:0.875rem; color:var(--text-secondary); margin:0;">Filter Ruangan:</label>
                            <div class="bc-searchable-dropdown" style="position:relative; width:300px;">
                                <input type="hidden" id="bc_rSel" value="">
                                <div id="bc_rSel_display" style="width:100%; cursor:pointer; background:#fff; border:1px solid #cbd5e1; border-radius:6px; padding:8px 12px; font-size:14px; display:flex; justify-content:space-between; align-items:center;" onclick="const d = document.getElementById('bc_rSel_dropdown'); d.style.display = d.style.display==='block'?'none':'block'; if(d.style.display==='block') { document.getElementById('bc_rSel_search').focus(); } event.stopPropagation();">
                                    <span id="bc_rSel_text">Semua Ruang</span>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                </div>
                                <div id="bc_rSel_dropdown" style="display:none; position:absolute; top:calc(100% + 4px); left:0; width:100%; background:#fff; border:1px solid #cbd5e1; border-radius:8px; z-index:999; box-shadow:0 10px 15px -3px rgba(0,0,0,0.1);">
                                    <div style="padding:8px; border-bottom:1px solid #f1f5f9;">
                                        <input type="text" id="bc_rSel_search" class="form-input" placeholder="Cari ruang..." style="width:100%; padding:6px 10px; font-size:13px;" onkeyup="Sarpras.filterBcRuangan(this.value)" onclick="event.stopPropagation();">
                                    </div>
                                    <div id="bc_rSel_options" style="max-height:220px; overflow-y:auto; padding:4px 0;">
                                        <div class="bc-r-opt" data-val="" data-text="Semua Ruang" style="padding:8px 12px; cursor:pointer; font-size:14px;" onclick="Sarpras.selectBcRuangan('', 'Semua Ruang')">Semua Ruang</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div id="bcLoadingStatus" style="display:none; align-items:center; gap:8px; font-size:0.85rem; color:var(--text-muted); background:var(--bg-light, #f8fafc); padding:6px 14px; border-radius:20px; border:1px solid var(--border-color, #e2e8f0);">
                            <div class="spinner" style="width:14px; height:14px; border:2px solid #cbd5e1; border-top-color:var(--primary, #2563eb); border-radius:50%; animation:rotate 0.8s linear infinite;"></div>
                            <span id="bcLoadingText">Memuat label barcode...</span>
                        </div>
                    </div>
                    <div class="sp-barcode-container" id="barcodeContainer">
                        <div class="sp-barcode-grid" id="barcodeGrid"></div>
                    </div>
                </div>
            </div>
        `);
        
        // Hide dropdown when clicking outside
        $(document).on('click.bcDropdown', function() {
            const dropdown = document.getElementById('bc_rSel_dropdown');
            if (dropdown && dropdown.style.display === 'block') {
                dropdown.style.display = 'none';
            }
        });

        this.api('ruang.php?action=all').done(res => {
            if (res && res.data) {
                this._bcRuanganData = res.data;
                res.data.forEach(r => {
                    const txt = `${r.tanah_nama} - ${r.bangunan_nama} - ${r.nama}`;
                    $('#bc_rSel_options').append(`<div class="bc-r-opt" data-val="${r.id}" data-text="${txt}" style="padding:8px 12px; cursor:pointer; font-size:14px; border-bottom:1px solid #f8fafc;" onclick="Sarpras.selectBcRuangan('${r.id}', '${txt.replace(/'/g, "\\'")}')">${txt}</div>`);
                });
                
                // Add hover effect
                $('.bc-r-opt').on('mouseenter', function(){ $(this).css('background', '#f1f5f9'); }).on('mouseleave', function(){ $(this).css('background', 'transparent'); });
            }
        });
        this.loadBarcodes();
    },

    filterBcRuangan(term) {
        term = term.toLowerCase();
        $('.bc-r-opt').each(function() {
            const text = $(this).attr('data-text').toLowerCase();
            if (text.includes(term)) $(this).show();
            else $(this).hide();
        });
    },

    selectBcRuangan(val, text) {
        $('#bc_rSel').val(val);
        $('#bc_rSel_text').text(text);
        $('#bc_rSel_dropdown').hide();
        $('#bc_rSel_search').val('');
        this.filterBcRuangan('');
        this.loadBarcodes();
    },

    loadBarcodes() {
        const rid = $('#bc_rSel').val();
        this._bcLoadToken = (this._bcLoadToken || 0) + 1;
        const currentToken = this._bcLoadToken;
        
        // 1. UI Loading indicator
        $('#bc_rSel').prop('disabled', true);
        $('#btnPrintBarcode').prop('disabled', true);
        $('#bcCountBadge').hide();
        $('#bcLoadingStatus').css('display', 'inline-flex');
        $('#bcLoadingText').text('Mengambil data barcode...');

        // 2. Insert or update the loading overlay in #barcodeContainer
        $('#barcodeContainer').find('#bcOverlay').remove();
        const overlayHtml = `
            <div class="sp-barcode-overlay" id="bcOverlay">
                <div class="sp-spinner"></div>
                <div class="sp-barcode-loading-text" id="bcOverlayTitle">Memuat Label Barcode...</div>
                <div class="sp-barcode-loading-sub" id="bcOverlaySub">Sedang mengambil data inventaris...</div>
                <div class="sp-barcode-progress-wrap">
                    <div class="sp-barcode-progress-bar" id="bcProgressBar"></div>
                </div>
                <div id="bcProgressCount" style="font-size: 0.75rem; color: #64748b; margin-top: 6px; font-weight: 600;">0%</div>
            </div>
        `;
        $('#barcodeContainer').append(overlayHtml);

        // Put initial skeleton cards into #barcodeContainer
        const skeletonCards = `
            <div class="sp-barcode-grid" id="barcodeGridSkeleton">
                ${Array(8).fill(0).map(() => `
                    <div class="sp-barcode-item sp-barcode-skeleton">
                        <div class="skeleton" style="width:80px; height:80px; border-radius:8px; margin: 0 auto 10px;"></div>
                        <div class="skeleton" style="width:120px; height:14px; border-radius:4px; margin: 0 auto 6px;"></div>
                        <div class="skeleton" style="width:100px; height:10px; border-radius:4px; margin: 0 auto 4px;"></div>
                        <div class="skeleton" style="width:70px; height:8px; border-radius:4px; margin: 0 auto;"></div>
                    </div>
                `).join('')}
            </div>
        `;
        $('#barcodeContainer').find('.sp-barcode-room-section, .sp-barcode-grid, .sp-empty').remove();
        $('#barcodeContainer').append(skeletonCards);

        this.api(`sarpras.php?action=barcode-data&ruang_id=${rid}`).done(res => {
            if (this._bcLoadToken !== currentToken) return;

            if (!res || !res.data || !res.data.length) {
                $('#bcOverlay').fadeOut(200, function() { $(this).remove(); });
                $('#barcodeContainer').find('.sp-barcode-room-section, .sp-barcode-grid, .sp-empty').remove();
                $('#barcodeContainer').append(`
                    <div class="sp-empty" style="width:100%; padding:48px 20px; text-align:center;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:48px;height:48px;margin:0 auto 12px;opacity:0.35;display:block;"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h10M7 12h10M7 17h10"/></svg>
                        <strong style="color:#1e293b; font-size:1rem;">Tidak Ada Data Barang</strong>
                        <p style="color:#64748b; font-size:0.85rem; margin-top:4px;">Tidak ada sarpras yang terdaftar pada ruangan yang dipilih.</p>
                    </div>
                `);
                $('#btnPrintBarcode').prop('disabled', true);
                $('#bc_rSel').prop('disabled', false);
                $('#bcLoadingStatus').hide();
                return;
            }

            const items = res.data;
            const total = items.length;

            // Group items per room
            const groups = {};
            items.forEach(s => {
                const key = s.ruang_id || '0';
                if (!groups[key]) {
                    groups[key] = {
                        ruang_id: s.ruang_id,
                        ruang_nama: s.ruang_nama || 'Gudang Utama',
                        kode_ruang: s.kode_ruang || '-',
                        bangunan_nama: s.bangunan_nama || '',
                        tanah_nama: s.tanah_nama || '',
                        items: []
                    };
                }
                groups[key].items.push(s);
            });
            const groupKeys = Object.keys(groups);

            $('#bcOverlayTitle').text('Membuat QR Code...');
            $('#bcOverlaySub').text(`Menyiapkan 0 dari ${total} QR Code (${groupKeys.length} Ruangan)...`);
            $('#bcLoadingText').text(`Membuat ${total} QR Code...`);

            // Render barcode items structured per room
            let sectionsHtml = '';
            groupKeys.forEach(key => {
                const g = groups[key];
                const locSub = [g.bangunan_nama, g.tanah_nama].filter(Boolean).join(' • ');
                sectionsHtml += `
                    <div class="sp-barcode-room-section" data-ruang-id="${g.ruang_id || ''}">
                        <div class="sp-barcode-room-header">
                            <div class="sp-bc-room-info">
                                <div class="sp-bc-room-title">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px;vertical-align:text-bottom;margin-right:6px;"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/></svg>
                                    <strong>${this.escapeHtml(g.ruang_nama)}</strong>
                                    ${g.kode_ruang && g.kode_ruang !== '-' ? `<span class="sp-bc-room-code">${this.escapeHtml(g.kode_ruang)}</span>` : ''}
                                </div>
                                ${locSub ? `<div class="sp-bc-room-sub">${this.escapeHtml(locSub)}</div>` : ''}
                            </div>
                            <div class="sp-bc-room-count">${g.items.length} Label</div>
                        </div>
                        <div class="sp-barcode-grid">
                            ${g.items.map(s => `
                                <div class="sp-barcode-item">
                                    <div class="sp-bc-wrap" data-id="${s.id}" data-code="${this.escapeHtml(s.kode_inventaris)}"></div>
                                    <div class="sp-barcode-label">${this.escapeHtml(s.kode_inventaris)}</div>
                                    <div class="sp-barcode-sub" title="${this.escapeHtml(s.nama)}">${this.escapeHtml(s.nama)}</div>
                                    <div class="sp-barcode-sub" style="font-size:0.5rem; opacity:0.6">${this.escapeHtml(s.ruang_nama || 'Gudang')}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `;
            });

            $('#barcodeContainer').find('.sp-barcode-room-section, .sp-barcode-grid, .sp-empty').remove();
            $('#barcodeContainer').append(sectionsHtml);

            // Generate QR codes with completion verification (using sarpras_id so room is never mixed up!)
            const wraps = $('#barcodeContainer .sp-bc-wrap').toArray();
            let completed = 0;

            const generateQr = (el) => {
                return new Promise(resolve => {
                    const id = $(el).data('id');
                    const code = $(el).data('code');
                    const url = `${window.location.origin}${this.state.baseUrl}modules/e-sarpras/scan.php?sarpras_id=${id}&kode=${encodeURIComponent(code)}`;
                    try {
                        new QRCode(el, {
                            text: url,
                            width: 80,
                            height: 80,
                            correctLevel: QRCode.CorrectLevel.M
                        });
                    } catch (e) {
                        console.error('Gagal membuat QR Code:', e);
                        resolve();
                        return;
                    }

                    // Poll until canvas or image has appeared inside the element
                    let attempts = 0;
                    const checkInterval = setInterval(() => {
                        attempts++;
                        const img = el.querySelector('img');
                        const canvas = el.querySelector('canvas');

                        const isImgReady = img && img.src && (img.complete || img.naturalWidth > 0);
                        const isCanvasReady = canvas && canvas.width > 0 && canvas.style.display !== 'none';

                        if (isImgReady || isCanvasReady || attempts >= 40) {
                            clearInterval(checkInterval);
                            resolve();
                        }
                    }, 25);
                });
            };

            let idx = 0;
            const chunkSize = 4;

            const processNextBatch = () => {
                if (this._bcLoadToken !== currentToken) return;

                if (idx >= wraps.length) {
                    // All QR codes are verified as rendered!
                    $('#bcProgressBar').css('width', '100%');
                    $('#bcProgressCount').text(`${total} / ${total} Selesai (100%)`);
                    $('#bcOverlayTitle').text('QR Code Siap!');
                    $('#bcOverlaySub').text('Menampilkan label barcode...');

                    setTimeout(() => {
                        if (this._bcLoadToken !== currentToken) return;
                        $('#bcOverlay').fadeOut(280, function() { $(this).remove(); });
                        $('#bcCountBadge').text(`${total} Label (${groupKeys.length} Ruangan)`).fadeIn();
                        $('#btnPrintBarcode').prop('disabled', false);
                        $('#bc_rSel').prop('disabled', false);
                        $('#bcLoadingStatus').hide();
                    }, 200);
                    return;
                }

                const currentChunk = wraps.slice(idx, idx + chunkSize);
                idx += chunkSize;

                Promise.all(currentChunk.map(el => generateQr(el))).then(() => {
                    if (this._bcLoadToken !== currentToken) return;
                    completed += currentChunk.length;
                    if (completed > total) completed = total;

                    const pct = Math.round((completed / total) * 100);
                    $('#bcProgressBar').css('width', pct + '%');
                    $('#bcProgressCount').text(`${completed} / ${total} (${pct}%)`);
                    $('#bcOverlaySub').text(`Menghasilkan ${completed} dari ${total} QR Code...`);

                    requestAnimationFrame(processNextBatch);
                });
            };

            requestAnimationFrame(processNextBatch);

        }).fail(xhr => {
            if (this._bcLoadToken !== currentToken) return;
            $('#bcOverlay').fadeOut(200, function() { $(this).remove(); });
            $('#barcodeContainer').find('.sp-barcode-room-section, .sp-barcode-grid, .sp-empty').remove();
            $('#barcodeContainer').append(`
                <div class="sp-empty" style="width:100%; padding:48px 20px; text-align:center; color:var(--danger, #dc2626);">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width:48px;height:48px;margin:0 auto 12px;opacity:0.6;display:block;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                    <strong>Gagal Memuat Data Barcode</strong>
                    <p style="font-size:0.85rem; margin-top:4px; color:#64748b;">${this.escapeHtml(xhr.responseJSON?.message || 'Terjadi kesalahan saat memuat data. Silakan coba lagi.')}</p>
                    <button class="btn btn-sm btn-secondary" onclick="Sarpras.loadBarcodes()" style="margin-top:12px;">Coba Lagi</button>
                </div>
            `);
            $('#btnPrintBarcode').prop('disabled', true);
            $('#bc_rSel').prop('disabled', false);
            $('#bcLoadingStatus').hide();
            EModal.toast({ type: 'error', title: 'Gagal Memuat', message: xhr.responseJSON?.message || 'Gagal memuat label barcode' });
        });
    },

    printDetail(id) {
        const url = `${window.location.origin}${this.state.baseUrl}modules/e-sarpras/scan.php?sarpras_id=${id}`;
        window.open(url, '_blank');
    },

    /**
     * PAGE: PENYUSUTAN
     */
    renderPenyusutan($container) {
        const d = new Date();
        const currentBulan = d.getMonth() + 1;
        const currentTahun = d.getFullYear();

        let monthOpts = '';
        const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
        months.forEach((m, i) => {
            monthOpts += `<option value="${i+1}" ${currentBulan === i+1 ? 'selected' : ''}>${m}</option>`;
        });

        let yearOpts = '';
        for (let y = currentTahun - 10; y <= currentTahun + 5; y++) {
            yearOpts += `<option value="${y}" ${currentTahun === y ? 'selected' : ''}>${y}</option>`;
        }

        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header">
                    <h3>Data Penyusutan Bulanan Berjalan</h3>
                    <div class="sp-toolbar">
                        <select id="filterPenyusutanBulan" class="sp-input" style="width:130px">${monthOpts}</select>
                        <select id="filterPenyusutanTahun" class="sp-input" style="width:100px">${yearOpts}</select>
                        <button class="btn btn-sm btn-primary" onclick="Sarpras.loadPenyusutanData()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:4px;vertical-align:middle"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                            Hitung / Tampilkan
                        </button>
                    </div>
                </div>
                <div class="sp-card-body">
                    <div class="sp-toolbar" style="margin-bottom: 12px;">
                        <button class="btn btn-sm btn-info" style="background:#0ea5e9; color:white; border:none; margin-right:auto;" onclick="Sarpras.showPenyusutanFormula()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:4px;vertical-align:middle"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                            Lihat Rumus
                        </button>
                        <button class="btn btn-sm" style="background:#e11d48; color:white; border:none;" onclick="Sarpras.exportPenyusutan('pdf')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:4px;vertical-align:middle"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                            Cetak PDF
                        </button>
                        <button class="btn btn-sm" style="background:#16a34a; color:white; border:none; margin-left:8px;" onclick="Sarpras.exportPenyusutan('excel')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="margin-right:4px;vertical-align:middle"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                            Export Excel
                        </button>
                    </div>
                    <div class="sp-table-wrapper" id="penyusutanTable">
                        <div class="skeleton" style="height:300px"></div>
                    </div>
                </div>
            </div>
        `);
        
        this.loadPenyusutanData();
    },

    loadPenyusutanData() {
        const bln = $('#filterPenyusutanBulan').val() || new Date().getMonth() + 1;
        const thn = $('#filterPenyusutanTahun').val() || new Date().getFullYear();
        $('#penyusutanTable').html('<div class="skeleton" style="height:300px"></div>');
        
        this.api(`manage.php?entity=penyusutan&action=list&bulan=${bln}&tahun=${thn}`).done(res => {
            const sum = res.data.summary;
            let rows = res.data.items.map((p, index) => `
                <tr>
                    <td><div style="font-weight:600; color:#1e293b">${p.sarpras_nama}</div><div style="font-size:11px; color:#64748b">${p.kode_inventaris}</div></td>
                    <td align="center">${p.tahun_perolehan}</td>
                    <td align="center">${p.masa_manfaat_tahun}</td>
                    <td align="right">Rp ${this.formatNumber(p.nilai_perolehan)}</td>
                    <td align="right">Rp ${this.formatNumber(p.beban_penyusutan)}</td>
                    <td align="right">Rp ${this.formatNumber(p.akumulasi_penyusutan)}</td>
                    <td align="right"><span class="sp-nilai sm" style="display:inline-block">Rp ${this.formatNumber(p.nilai_buku)}</span></td>
                </tr>
            `).join('');
            
            // Append summary row
            rows += `
                <tr style="background:#f1f5f9; font-weight:700;">
                    <td colspan="3" align="center" style="color:#0f172a">TOTAL KESELURUHAN</td>
                    <td align="right" style="color:#0f172a">Rp ${this.formatNumber(sum.total_perolehan)}</td>
                    <td align="right" style="color:#0f172a">Rp ${this.formatNumber(sum.total_beban)}</td>
                    <td align="right" style="color:#0f172a">Rp ${this.formatNumber(sum.total_akumulasi)}</td>
                    <td align="right" style="color:#0f172a">Rp ${this.formatNumber(sum.total_nilai_buku)}</td>
                </tr>
            `;

            $('#penyusutanTable').html(`<table class="sp-table">
                <thead>
                    <tr>
                        <th>Identitas Barang</th>
                        <th style="min-width:60px">Thn Beli</th>
                        <th style="min-width:60px">Umur</th>
                        <th style="text-align:right">Perolehan</th>
                        <th style="text-align:right">Beban Bulanan</th>
                        <th style="text-align:right">Akumulasi</th>
                        <th style="text-align:right">Nilai Buku</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>`);
        }).fail(() => {
            $('#penyusutanTable').html('<div class="sp-empty">Gagal memuat kalkulasi</div>');
        });
    },

    exportPenyusutan(type) {
        const bln = $('#filterPenyusutanBulan').val() || new Date().getMonth() + 1;
        const thn = $('#filterPenyusutanTahun').val() || new Date().getFullYear();
        window.open(`${this.state.apiUrl}manage.php?entity=penyusutan&action=${type}&bulan=${bln}&tahun=${thn}&token=${this.state.token}`, '_blank');
    },

    showPenyusutanFormula() {
        EModal.form({
            title: 'Metode & Rumus Perhitungan Penyusutan',
            size: 'md',
            form: `
                <div style="line-height: 1.6; color: #334155; padding: 5px;">
                    <p>Sistem ini menggunakan <strong>Metode Garis Lurus (Straight Line Method)</strong> untuk menghitung penyusutan aset secara merata setiap bulannya.</p>
                    
                    <div style="background: #f8fafc; padding: 12px; border-radius: 8px; border-left: 4px solid #0ea5e9; margin: 12px 0;">
                        <h4 style="margin:0 0 5px 0; color:#0ea5e9; font-size:14px;">1. Nilai Perolehan</h4>
                        <code style="background:#e0f2fe; padding:2px 6px; border-radius:4px; font-weight:600;">Total Perolehan = Harga Satuan x Jumlah Unit</code>
                    </div>

                    <div style="background: #f8fafc; padding: 12px; border-radius: 8px; border-left: 4px solid #0ea5e9; margin: 12px 0;">
                        <h4 style="margin:0 0 5px 0; color:#0ea5e9; font-size:14px;">2. Beban Penyusutan Bulanan</h4>
                        <p style="margin:0 0 5px 0; font-size:13px;">Dihitung dengan membagi nilai perolehan dengan masa manfaat dalam satuan bulan.</p>
                        <code style="background:#e0f2fe; padding:2px 6px; border-radius:4px; font-weight:600;">Beban Bulanan = Total Perolehan / (Masa Manfaat Tahun x 12)</code>
                    </div>

                    <div style="background: #f8fafc; padding: 12px; border-radius: 8px; border-left: 4px solid #0ea5e9; margin: 12px 0;">
                        <h4 style="margin:0 0 5px 0; color:#0ea5e9; font-size:14px;">3. Akumulasi Penyusutan</h4>
                        <p style="margin:0 0 5px 0; font-size:13px;">Total penyusutan yang telah terjadi sejak tanggal perolehan hingga bulan laporan.</p>
                        <code style="background:#e0f2fe; padding:2px 6px; border-radius:4px; font-weight:600;">Akumulasi = Beban Bulanan x Jumlah Bulan Berjalan</code>
                    </div>

                    <div style="background: #f8fafc; padding: 12px; border-radius: 8px; border-left: 4px solid #0ea5e9; margin: 12px 0;">
                        <h4 style="margin:0 0 5px 0; color:#0ea5e9; font-size:14px;">4. Nilai Buku (Net Book Value)</h4>
                        <p style="margin:0 0 5px 0; font-size:13px;">Nilai sisa aset setelah dikurangi akumulasi penyusutan.</p>
                        <code style="background:#e0f2fe; padding:2px 6px; border-radius:4px; font-weight:600;">Nilai Buku = Total Perolehan - Akumulasi Penyusutan</code>
                    </div>

                    <p style="font-size: 0.8rem; color: #64748b; margin-top: 15px; background: #fffbeb; padding: 8px; border-radius: 6px; border: 1px solid #fde68a;">
                        <strong>Catatan:</strong> Jika umur aset sudah melebihi masa manfaatnya, maka nilai buku akan menjadi Rp 0 dan penyusutan bulanan tidak lagi dihitung.
                    </p>
                </div>
            `,
            hideFooter: true
        });
    },

    /**
     * PAGE: LAPORAN
     */
    renderLaporan($container) {
        $container.html(`
            <div class="sp-dashboard-grid">
                <div class="sp-card">
                    <div class="sp-card-header"><h3>Laporan Rekapitulasi</h3></div>
                    <div class="sp-card-body">
                        <div class="sp-laporan-item" onclick="Sarpras.printReport('rekap-kondisi')">
                            <div class="sp-lap-icon" style="background: #ffe4e6; color: #e11d48;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg></div>
                            <div class="sp-lap-text"><h4>Rekap Kondisi Barang</h4><p>Laporan jumlah barang berdasarkan kondisi (Baik, RR, RB)</p></div>
                        </div>
                        <div class="sp-laporan-item" onclick="Sarpras.printReport('rekap-nilai')">
                            <div class="sp-lap-icon" style="background: #dcfce7; color: #16a34a;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div>
                            <div class="sp-lap-text"><h4>Rekap Nilai Aset</h4><p>Laporan total nilai perolehan dan nilai buku aset</p></div>
                        </div>
                    </div>
                </div>
                <div class="sp-card">
                    <div class="sp-card-header"><h3>Laporan Detail</h3></div>
                    <div class="sp-card-body">
                        <div class="sp-laporan-item" onclick="Sarpras.modalLaporanBarangMasuk('ahp-bhp')">
                            <div class="sp-lap-icon" style="background: #fef3c7; color: #d97706;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></div>
                            <div class="sp-lap-text"><h4>Laporan Barang Masuk (AHP-BHP)</h4><p>Laporan penambahan & pengadaan barang per tanggal atau durasi tanggal</p></div>
                        </div>
                        <div class="sp-laporan-item" onclick="Sarpras.printReport('detail-per-ruang')">
                            <div class="sp-lap-icon" style="background: #e0e7ff; color: #4f46e5;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg></div>
                            <div class="sp-lap-text"><h4>Daftar Barang per Ruang</h4><p>Daftar inventaris lengkap per ruangan</p></div>
                        </div>
                    </div>
                </div>
            </div>
        `);
    },

    printReport(type, params = {}) {
        let url = `${this.state.apiUrl}manage.php?entity=laporan&action=print&type=${type}&token=${this.state.token}`;
        for (const [key, value] of Object.entries(params)) {
            url += `&${key}=${encodeURIComponent(value)}`;
        }
        window.open(url, '_blank');
    },

    /**
     * MODAL: CETAK LAPORAN BARANG MASUK / TAMBAH BARANG (PER TANGGAL / DURASI TANGGAL)
     */
    modalLaporanBarangMasuk(defaultGrup = 'ahp-bhp') {
        const today = new Date().toISOString().split('T')[0];
        const firstDayOfMonth = today.substring(0, 8) + '01';

        EModal.form({
            title: 'Cetak Laporan Barang Masuk / Tambah Barang',
            size: 'md',
            form: `
                <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 16px; margin-bottom:16px;">
                    <div style="font-weight:700; color:#1e293b; font-size:0.95rem;">Filter Periode Penambahan Barang</div>
                    <div style="font-size:0.8rem; color:#64748b; margin-top:2px;">
                        Pilih pencetakan per tanggal tertentu atau rentang durasi tanggal untuk barang masuk / pengadaan.
                    </div>
                </div>

                <div class="form-group" style="margin-bottom:14px;">
                    <label style="font-weight:600; display:block; margin-bottom:6px;">Metode Filter Tanggal</label>
                    <div style="display:flex; gap:18px;">
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-weight:500; font-size:14px;">
                            <input type="radio" name="bm_mode" value="single" id="bm_mode_single">
                            <span>Per Tanggal Tertentu</span>
                        </label>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-weight:500; font-size:14px;">
                            <input type="radio" name="bm_mode" value="range" id="bm_mode_range" checked>
                            <span>Durasi / Rentang Tanggal</span>
                        </label>
                    </div>
                </div>

                <div id="bm_single_section" style="display:none; margin-bottom:14px;">
                    <div class="form-group">
                        <label style="font-weight:600;">Tanggal Masuk / Perolehan</label>
                        <input type="date" class="form-input" id="bm_single_date" value="${today}">
                    </div>
                </div>

                <div id="bm_range_section" class="sp-form-row" style="margin-bottom:14px; display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
                    <div class="form-group">
                        <label style="font-weight:600;">Dari Tanggal</label>
                        <input type="date" class="form-input" id="bm_start_date" value="${firstDayOfMonth}">
                    </div>
                    <div class="form-group">
                        <label style="font-weight:600;">Sampai Tanggal</label>
                        <input type="date" class="form-input" id="bm_end_date" value="${today}">
                    </div>
                </div>

                <div class="form-group" style="margin-bottom:18px;">
                    <label style="font-weight:600;">Grup Barang</label>
                    <select class="form-input" id="bm_grup">
                        <option value="ahp-bhp" ${defaultGrup === 'ahp-bhp' ? 'selected' : ''}>Alat & Bahan Habis Pakai (AHP-BHP)</option>
                        <option value="all" ${defaultGrup === 'all' ? 'selected' : ''}>Semua Grup Sarpras & Inventaris</option>
                        <option value="angkutan" ${defaultGrup === 'angkutan' ? 'selected' : ''}>Alat Angkutan / Kendaraan</option>
                        <option value="buku" ${defaultGrup === 'buku' ? 'selected' : ''}>Koleksi Buku</option>
                    </select>
                </div>

                <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px; border-top:1px solid #e2e8f0; padding-top:14px;">
                    <button type="button" class="btn btn-secondary btn-sm" onclick="EModal.closeAll()">Batal</button>
                    <button type="button" class="btn btn-outline btn-sm" id="btnExportExcelBm" style="color:#16a34a; border-color:#86efac; display:inline-flex; align-items:center; gap:6px;">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        Export Excel (.xls)
                    </button>
                    <button type="button" class="btn btn-primary btn-sm" id="btnPrintReportBm" style="display:inline-flex; align-items:center; gap:6px;">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                        🖨️ Cetak Laporan
                    </button>
                </div>
            `,
            hideFooter: true,
            onOpen: () => {
                $('input[name="bm_mode"]').on('change', function() {
                    if ($(this).val() === 'single') {
                        $('#bm_single_section').show();
                        $('#bm_range_section').hide();
                    } else {
                        $('#bm_single_section').hide();
                        $('#bm_range_section').show();
                    }
                });

                const getReportParams = (format = 'html') => {
                    const mode = $('input[name="bm_mode"]:checked').val();
                    const date = $('#bm_single_date').val() || today;
                    const start = $('#bm_start_date').val() || firstDayOfMonth;
                    const end = $('#bm_end_date').val() || today;
                    const grup = $('#bm_grup').val() || 'ahp-bhp';
                    
                    let params = {
                        mode: mode,
                        grup: grup
                    };
                    if (format === 'excel') params.format = 'excel';
                    if (mode === 'single') {
                        params.tanggal = date;
                    } else {
                        params.start_date = start;
                        params.end_date = end;
                    }
                    return params;
                };

                $('#btnExportExcelBm').on('click', () => {
                    this.printReport('barang-masuk', getReportParams('excel'));
                });

                $('#btnPrintReportBm').on('click', () => {
                    this.printReport('barang-masuk', getReportParams('html'));
                    EModal.closeAll();
                });
            }
        });
    },

    /**
     * PAGE: KATEGORI
     */
    formKategori(id = null) {
        const isEdit = id !== null;
        EModal.form({
            title: isEdit ? 'Edit Kategori' : 'Tambah Kategori',
            form: `<div class="form-group"><label>Nama Kategori</label><input class="form-input" id="f_ktNama" required></div><div class="form-group"><label>Kode</label><input class="form-input" id="f_ktKode" required></div>`,
            onOpen: () => { if (isEdit) this.api('manage.php?entity=kategori&action=list').done(res => { const d = res.data.find(x => x.id == id); $('#f_ktNama').val(d.nama); $('#f_ktKode').val(d.kode); }); },
            onConfirm: () => {
                const data = { id, nama: $('#f_ktNama').val(), kode: $('#f_ktKode').val() };
                this.api(`manage.php?entity=kategori&action=${isEdit?'update':'create'}`, { method: 'POST', data }).done(() => { EModal.closeAll(); this.loadReferensiData('kategori'); });
                return false;
            }
        });
    },

    delKategori(id, name) {
        EModal.confirm({
            title: 'Hapus Kategori', message: `Yakin hapus kategori <strong>${name}</strong>? <br><small class="text-danger">Kategori hanya bisa dihapus jika tidak ada barang di dalamnya.</small>`, type: 'danger',
            onConfirm: () => this.api('manage.php?entity=kategori&action=delete', { method: 'POST', data: { id } }).done(() => {
                EModal.toast({title: 'Berhasil', message: 'Kategori dihapus'});
                this.loadReferensiData('kategori');
            }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}))
        });
    },

    /**
     * PAGE: AKSES MODUL (RBAC)
     */
    renderRoles($container) {
        $container.html(`
            <div class="sp-tab-container">
                <div class="sp-tab-header" style="display:flex;gap:0;border-bottom:2px solid var(--border-color);margin-bottom:20px">
                    <button class="sp-tab-btn active" data-tab="accounts" style="padding:10px 20px;border:none;background:none;font-weight:600;cursor:pointer;border-bottom:2px solid var(--primary);margin-bottom:-2px;color:var(--primary)">
                        Manajemen Akun
                    </button>
                    <button class="sp-tab-btn" data-tab="roles" style="padding:10px 20px;border:none;background:none;font-weight:600;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-2px;color:var(--text-muted)">
                        Role &amp; Izin
                    </button>
                </div>
                <div class="sp-tab-content" id="tab-accounts">
                    <div class="sp-card">
                        <div class="sp-card-header">
                            <div>
                                <h3>Pengaturan Akses Pengguna</h3>
                                <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px">
                                    Semua akun aktif dari Admin E-Portal ditampilkan di sini. Tinggal pilih siapa yang boleh mengakses modul Sarpras.
                                </div>
                            </div>
                            <div class="sp-toolbar">
                                <!-- Generate button removed as requested -->
                            </div>
                        </div>
                        <div class="sp-card-body">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px">
                                <div id="accountsSummary" style="font-size:0.84rem;color:var(--text-muted)">Memuat data akun...</div>
                                <div style="min-width:280px;flex:1;max-width:420px">
                                    <input type="text" class="form-input" id="accountsSearchInput" placeholder="Cari username, nama, role portal, atau role Sarpras...">
                                </div>
                            </div>
                            <div id="accountsTable"><div class="sp-acc-loading"><div class="spinner"></div> Memuat...</div></div>
                        </div>
                    </div>
                </div>
                <div class="sp-tab-content" id="tab-roles" style="display:none">
                    <div class="sp-card">
                        <div class="sp-card-header">
                            <h3>Konfigurasi Role &amp; Hak Akses</h3>
                            <div class="sp-toolbar">
                                <button class="btn btn-primary btn-sm" onclick="Sarpras.formRole()">+ Tambah Role</button>
                            </div>
                        </div>
                        <div class="sp-card-body"><div id="rolesDefTable"></div></div>
                    </div>
                </div>
            </div>
        `);

        // Tab switcher
        $container.find('.sp-tab-btn').click(function() {
            $container.find('.sp-tab-btn').css({borderBottomColor:'transparent',color:'var(--text-muted)'});
            $(this).css({borderBottomColor:'var(--primary)',color:'var(--primary)'});
            $container.find('.sp-tab-content').hide();
            $container.find('#tab-'+$(this).data('tab')).show();
        });

        this._loadAccounts();
        this._loadRolesDef();

        $container.find('#accountsSearchInput').on('input', (e) => {
            this._renderAccountsTable($(e.currentTarget).val());
        });
    },

    _loadAccounts() {
        this.api('manage.php?entity=roles&action=accounts_list').done(res => {
            if (!res.success) { $('#accountsTable').html('<div class="sp-empty">Gagal memuat data.</div>'); return; }
            this._accountsCache = Array.isArray(res.data) ? res.data : [];
            this._renderAccountsTable($('#accountsSearchInput').val() || '');
        });
    },

    _renderAccountsTable(query = '') {
        const data = Array.isArray(this._accountsCache) ? this._accountsCache : [];
        const keyword = String(query || '').trim().toLowerCase();
        const filtered = !keyword ? data : data.filter(u => {
            const haystack = [
                u.username,
                u.nama_lengkap,
                u.nik,
                u.custom_role_nama
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(keyword);
        });

        const withAccess = data.filter(u => parseInt(u.custom_role_id || 0) > 0).length;
        $('#accountsSummary').html(
            `<strong>${filtered.length}</strong> akun tampil dari <strong>${data.length}</strong> akun portal aktif.
            Akses Sarpras aktif: <strong>${withAccess}</strong> akun.`
        );

        if (!filtered.length) {
            $('#accountsTable').html('<div class="sp-empty">Tidak ada akun yang cocok dengan pencarian.</div>');
            return;
        }

        const rows = filtered.map(u => {
            const hasAccess = parseInt(u.custom_role_id || 0) > 0;
            const roleBadge = hasAccess
                ? '<span class="badge badge-info">'+this.escapeHtml(u.custom_role_nama)+'</span>'
                : '<span class="badge" style="background:#f1f5f9;color:#64748b">Tanpa Akses</span>';
            const scopeInfo = u.pj_name
                ? '<span style="color:#2E7D32;font-weight:600">&#x1F3E0; '+this.escapeHtml(u.pj_name)+'</span>'
                : '<span style="color:#94a3b8">Belum terhubung ke PJ</span>';
            const safeName = (u.nama_lengkap || '').replace(/'/g, "\\'");
            const safeUsername = this.escapeHtml(u.username || '-');
            const safePortalRole = this.escapeHtml(u.portal_role || '-');
            const actionBtns = [
                '<button class="btn btn-sm btn-ghost" style="border:1px solid var(--border-color)" onclick="Sarpras.formAssignAccount('+u.id+',\''+safeName+'\','+(u.custom_role_id || 0)+')">'+(hasAccess ? 'Ubah Akses' : 'Atur Akses')+'</button>'
            ];
            if (hasAccess) {
                actionBtns.push('<button class="btn btn-sm btn-danger" onclick="Sarpras.revokeAccountAccess('+u.id+',\''+safeName+'\')">Cabut</button>');
            }
            return '<tr>'
                +'<td><div style="font-weight:700">@'+safeUsername+'</div></td>'
                +'<td>'+this.escapeHtml(u.nama_lengkap || '-')+'</td>'
                +'<td>'+this.escapeHtml(u.nik || '-')+'</td>'
                +'<td>'+roleBadge+'</td>'
                +'<td><div style="display:flex;gap:8px;flex-wrap:wrap">'+actionBtns.join('')+'</div></td>'
                +'</tr>';
        }).join('');

        $('#accountsTable').html('<table class="sp-table"><thead><tr><th>Username Portal</th><th>Nama</th><th>NIK</th><th>Akses Sarpras</th><th>Aksi</th></tr></thead><tbody>'+rows+'</tbody></table>');
    },

    _loadRolesDef() {
        this.api('manage.php?entity=roles&action=list_roles').done(res => {
            if (!res.success) { $('#rolesDefTable').html('<div class="sp-empty">Gagal memuat.</div>'); return; }
            const rows = res.data.map(r => {
                const perms = (r.permissions||'').split(',').filter(Boolean);
                const badges = perms.map(p => '<span class="badge badge-outline" style="font-size:9px;margin:1px">'+p+'</span>').join('');
                const safeName = (r.nama||'').replace(/'/g,"\\'");
                const lockIcon = parseInt(r.is_locked) ? ' &#x1F512;' : '';
                const delBtn = parseInt(r.is_locked) ? '' : '<button class="sp-btn-icon danger" onclick="Sarpras.delRole('+r.id+',\''+safeName+'\')" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>';
                return '<tr>'
                    +'<td><strong>'+r.nama+lockIcon+'</strong><div style="font-size:0.75rem;color:var(--text-muted)">'+(r.deskripsi||'-')+'</div></td>'
                    +'<td style="max-width:300px"><div style="display:flex;flex-wrap:wrap;gap:2px">'+badges+'</div></td>'
                    +'<td><button class="sp-btn-icon" onclick="Sarpras.formRole('+r.id+')" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>'+delBtn+'</td>'
                    +'</tr>';
            }).join('');
            $('#rolesDefTable').html('<table class="sp-table"><thead><tr><th>Role</th><th>Izin (Permissions)</th><th>Aksi</th></tr></thead><tbody>'+rows+'</tbody></table>');
        });
    },

    formRole(id) {
        const isEdit = id !== undefined && id !== null;
        const allPerms = [
            {key:'dashboard_view',label:'Lihat Dashboard'},
            {key:'tanah_manage',label:'Kelola Tanah'},
            {key:'bangunan_manage',label:'Kelola Bangunan'},
            {key:'ruang_manage',label:'Kelola Ruangan'},
            {key:'sarpras_manage',label:'Kelola Sarana/Prasarana'},
            {key:'perbaikan_manage',label:'Kelola Perbaikan'},
            {key:'penghapusan_manage',label:'Kelola Penghapusan'},
            {key:'peminjaman_manage',label:'Kelola Peminjaman'},
            {key:'referensi_manage',label:'Kelola Referensi'},
            {key:'report_view',label:'Lihat/Cetak Laporan'},
            {key:'roles_manage',label:'Kelola Role & Akses'},
            {key:'settings_manage',label:'Ubah Pengaturan Surat'}
        ];
        const checksHtml = allPerms.map(p =>
            '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:normal">'
            +'<input type="checkbox" class="rp-chk" value="'+p.key+'"> '+p.label+'</label>'
        ).join('');

        EModal.form({
            title: isEdit ? 'Edit Role & Izin' : 'Tambah Role Baru',
            form: '<div class="form-group"><label>Nama Role</label><input class="form-input" id="f_rlNama" required></div>'
                +'<div class="form-group"><label>Deskripsi</label><input class="form-input" id="f_rlDesc"></div>'
                +'<div class="form-group"><label>Hak Akses</label>'
                +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;border:1px solid var(--border-color);border-radius:8px;background:#f9fafb">'
                +checksHtml+'</div></div>',
            onOpen: () => {
                if (isEdit) {
                    this.api('manage.php?entity=roles&action=list_roles').done(res => {
                        const r = res.data.find(x => x.id == id);
                        if (!r) return;
                        $('#f_rlNama').val(r.nama);
                        $('#f_rlDesc').val(r.deskripsi);
                        if (parseInt(r.is_locked)) $('#f_rlNama').prop('readonly',true);
                        const pp = (r.permissions||'').split(',');
                        $('.rp-chk').each(function(){ if(pp.includes($(this).val())) $(this).prop('checked',true); });
                    });
                }
            },
            onConfirm: () => {
                const perms = []; $('.rp-chk:checked').each(function(){ perms.push($(this).val()); });
                const data = {id:id||0, nama:$('#f_rlNama').val(), deskripsi:$('#f_rlDesc').val(), 'permissions[]': perms};
                if (!data.nama) { EModal.toast({type:'error',title:'Nama role wajib diisi'}); return false; }
                this.api('manage.php?entity=roles&action=save_role', {method:'POST',data}).done(res => {
                    if (res.success) { EModal.closeAll(); this._loadRolesDef(); EModal.toast({type:'success',title:'Role Tersimpan'}); }
                });
                return false;
            }
        });
    },

    delRole(id, nama) {
        EModal.confirm({
            title:'Hapus Role', message:'Yakin hapus role <strong>'+nama+'</strong>?', type:'danger',
            onConfirm: () => {
                this.api('manage.php?entity=roles&action=delete_role',{method:'POST',data:{id}}).done(res => {
                    if (res.success) { this._loadRolesDef(); EModal.toast({type:'success',title:'Role Dihapus'}); }
                });
            }
        });
    },

    formAssignAccount(userId, userName, currentRoleId = 0) {
        this.api('manage.php?entity=roles&action=list_roles').done(res => {
            const opts = res.data.map(r => '<option value="'+r.id+'">'+r.nama+'</option>').join('');
            EModal.form({
                title: 'Atur Akses: '+userName,
                form: '<div class="form-group"><label>Pilih Role Sarpras</label>'
                    +'<select class="form-select" id="f_assignRl"><option value="0">-- Tanpa Akses --</option>'+opts+'</select></div>'
                    +'<div style="font-size:12px;color:var(--text-muted);background:#f3f4f6;padding:10px;border-radius:6px">'
                    +'<strong>Info:</strong> Akun ini akan mendapatkan hak akses sesuai izin pada role yang dipilih.</div>',
                onOpen: () => {
                    $('#f_assignRl').val(String(currentRoleId || 0));
                },
                onConfirm: () => {
                    const data = {user_id:userId, role_id:$('#f_assignRl').val()};
                    this.api('manage.php?entity=roles&action=assign_account', {method:'POST',data}).done(res => {
                        if (res.success) { EModal.closeAll(); this._loadAccounts(); EModal.toast({type:'success',title:'Akses Diperbarui'}); }
                    });
                    return false;
                }
            });
        });
    },

    revokeAccountAccess(userId, userName) {
        EModal.confirm({
            title: 'Cabut Akses Sarpras',
            message: 'Yakin ingin mencabut akses modul Sarpras untuk <strong>'+userName+'</strong>?',
            type: 'danger',
            onConfirm: () => {
                this.api('manage.php?entity=roles&action=assign_account', {method:'POST',data:{user_id:userId, role_id:0}}).done(res => {
                    if (res.success) {
                        this._loadAccounts();
                        EModal.toast({type:'success', title:'Akses Dicabut', message:res.message || 'Akses berhasil dicabut.'});
                    }
                });
            }
        });
    },

    doGeneratePjAccounts() {
        EModal.confirm({
            title:'Generate Akun PJ Otomatis',
            message:'Sistem akan membuatkan akun untuk semua Penanggung Jawab yang belum memiliki akun.<br>Password default: <strong>12345678</strong><br><br>Lanjutkan?',
            onConfirm: () => {
                const loader = EModal.loading('Memproses...');
                this.api('manage.php?entity=roles&action=generate_pj_accounts').done(res => {
                    EModal.close(loader);
                    if (res.success) {
                        this._loadAccounts();
                        const logLines = (res.data||[]).join('<br>');
                        const logBox = logLines ? '<div style="max-height:200px;overflow-y:auto;font-family:monospace;font-size:11px;background:#1a1a2e;color:#0f0;padding:10px;border-radius:6px;margin-top:10px">'+logLines+'</div>' : '';
                        EModal.info({title:'Selesai', message:res.message+logBox});
                    }
                }).fail(() => EModal.close(loader));
            }
        });
    },

    renderSarprasFotosHtml(fotos, sarprasId) {
        let html = '';
        if (fotos && fotos.length) {
            html = fotos.map(f => `
                <div class="sp-foto-item">
                    <img src="${this.state.baseUrl}${String(f.foto_path || '').replace(/^[\\\/]+/, '')}" onclick="window.open(this.src)" onerror="this.style.opacity='0.4'; this.title='Gambar tidak ditemukan';">
                    <button class="btn-del" onclick="Sarpras.deleteSarprasFoto(${f.id}, ${sarprasId})">&times;</button>
                </div>
            `).join('');
        }
        if (!fotos || fotos.length < 5) {
            html += `
                <div class="sp-foto-add" onclick="Sarpras.uploadSarprasFoto(${sarprasId})">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    <span>Upload Foto</span>
                </div>
            `;
        }
        return html;
    },

    uploadSarprasFoto(sarprasId) {
        const input = $('<input type="file" accept="image/*">');
        input.on('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const formData = new FormData();
            formData.append('foto', file);
            formData.append('sarpras_id', sarprasId);
            formData.append('keterangan', 'Foto Aset');
            this.api('sarpras.php?action=upload-foto', { method: 'POST', data: formData }).done(() => {
                EModal.toast({title:'Berhasil Upload'});
                this.renderPage(this.state.currentRoute, this.state.params);
            });
        });
        input.click();
    },

    deleteSarprasFoto(fotoId, sarprasId) {
        EModal.confirm({
            title: 'Hapus Foto',
            message: 'Yakin hapus foto ini?',
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus foto...');
                this.api('sarpras.php?action=delete-foto', { method: 'POST', data: { foto_id: fotoId } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || 'Foto barang berhasil dihapus.' });
                    this.renderPage(this.state.currentRoute, this.state.params);
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus foto.' });
                });
            }
        });
    },

    /**
     * PAGE: REFERENSI
     */
    renderReferensi($container) {
        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <h3 style="margin:0;">Data Referensi E-Sarpras</h3>
                    <div class="sp-toolbar" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                        <div class="sp-search-box" style="position:relative;">
                            <input type="text" id="referensiSearch" placeholder="Cari data..." autocomplete="off" style="padding:6px 30px 6px 32px; border-radius:20px; border:1px solid #cbd5e1; font-size:13px; width:260px; max-width:100%; outline:none; transition:border-color 0.2s;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position:absolute; left:10px; top:50%; transform:translateY(-50%); width:14px; height:14px; color:#94a3b8; pointer-events:none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <button type="button" id="referensiSearchClear" title="Hapus pencarian" style="display:none; position:absolute; right:8px; top:50%; transform:translateY(-50%); border:none; background:none; color:#94a3b8; cursor:pointer; font-size:16px; line-height:1; padding:0;">&times;</button>
                        </div>
                        <button class="btn btn-primary btn-sm" onclick="Sarpras.formActiveTab()">+ Tambah</button>
                    </div>
                </div>
                <div class="sp-card-body" style="padding-top:0;">
                    <div class="sp-tabs" id="referensiTabs">
                        <button class="sp-tab" data-tab="kategori">Kategori Sarpras</button>
                        <button class="sp-tab" data-tab="penanggung_jawab">Penanggung Jawab</button>
                        <button class="sp-tab" data-tab="asal_dana">Asal Dana</button>
                        <button class="sp-tab" data-tab="klasifikasi_buku">Klasifikasi Buku</button>
                        <button class="sp-tab" data-tab="jenis_ruang">Tipe Ruangan</button>
                    </div>
                    <div class="sp-table-wrapper" id="referensiTable"><div class="skeleton" style="height:200px"></div></div>
                </div>
            </div>
        `);
        
        $('#referensiSearch').on('input', (e) => {
            this.filterReferensiTable($(e.target).val());
        });

        $('#referensiSearchClear').on('click', () => {
            $('#referensiSearch').val('').trigger('input').focus();
        });

        $('.sp-tab').on('click', function() {
            $('.sp-tab').removeClass('active');
            $(this).addClass('active');
            const tab = $(this).data('tab');
            const placeholders = {
                penanggung_jawab: 'Cari nama, NIP, jabatan, atau ruangan...',
                kategori: 'Cari nama atau kode kategori...',
                asal_dana: 'Cari asal dana...',
                klasifikasi_buku: 'Cari kode atau klasifikasi buku...',
                jenis_ruang: 'Cari tipe ruangan...'
            };
            $('#referensiSearch').val('').attr('placeholder', placeholders[tab] || 'Cari data...');
            $('#referensiSearchClear').hide();
            Sarpras.loadReferensiData(tab);
        });

        // Set default based on route params or fallback to kategori
        const defaultTab = this.state.params.tab || 'kategori';
        $(`.sp-tab[data-tab="${defaultTab}"]`).click();
    },

    filterReferensiTable(query = '') {
        const raw = String(query || '').trim();
        const q = raw.toLowerCase();
        $('#referensiSearchClear').toggle(q.length > 0);
        const $table = $('#referensiTable table.sp-table');
        if (!$table.length) return;
        const $tbody = $table.find('tbody');
        $tbody.find('tr.ref-empty-search').remove();
        const $rows = $tbody.find('> tr');
        let visibleCount = 0;

        $rows.each(function() {
            const text = $(this).text().toLowerCase();
            const match = !q || text.includes(q);
            if (match) {
                $(this).removeAttr('data-search-hidden').show();
                visibleCount++;
            } else {
                $(this).attr('data-search-hidden', 'true').hide();
            }
        });

        $table.attr('data-current-page', 1);
        if (visibleCount === 0 && q) {
            const tableId = $table.attr('id');
            if (tableId) {
                $table.parent().children(`.table-pagination-wrapper[data-for="${tableId}"]`).remove();
            }
            $table.next('.table-pagination-wrapper').remove();
            $table.removeAttr('data-paginated').attr('data-row-count', 0);
            const colCount = $table.find('thead th').length || 1;
            $tbody.append(`<tr class="ref-empty-search no-paginate"><td colspan="${colCount}" style="text-align:center; padding:24px; color:var(--text-muted);">Tidak ada data yang cocok dengan "<strong>${this.escapeHtml(raw)}</strong>".</td></tr>`);
        } else if (typeof window.applyTablePagination === 'function') {
            window.applyTablePagination($table[0]);
        }
    },

    loadReferensiData(tab) {
        this.state.activeRefTab = tab;
        $('#referensiTable').html('<div class="skeleton" style="height:200px"></div>');
        
        if (tab === 'kategori') {
            this.api('manage.php?entity=kategori&action=list').done(res => {
                if (!res.data.length) { $('#referensiTable').html('<div class="sp-empty">Belum ada Kategori.</div>'); return; }
                const rows = res.data.map(k => `<tr>
                    <td><strong>${k.nama}</strong></td>
                    <td>${k.kode}</td>
                    <td>${k.total_barang || k.jumlah_sarpras || 0} Barang</td>
                    <td>
                        <div class="sp-actions">
                            <button class="sp-btn-icon" onclick="Sarpras.formKategori(${k.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="sp-btn-icon danger" onclick="Sarpras.delKategori(${k.id}, '${k.nama}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>`).join('');
                $('#referensiTable').html(`<table class="sp-table"><thead><tr><th>Nama Kategori</th><th>Kode</th><th>Jumlah Aset</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
                this.filterReferensiTable($('#referensiSearch').val() || '');
            });
        } else if (tab === 'penanggung_jawab') {
            this.api('pj.php?action=list').done(res => {
                if (!res.data.length) { $('#referensiTable').html('<div class="sp-empty">Belum ada data Penanggung Jawab. Klik "+ Tambah" untuk menambahkan.</div>'); return; }
                const rows = res.data.map(r => `<tr>
                    <td><strong>${this.escapeHtml(r.nama)}</strong>${r.nip ? `<br><small style="color:var(--text-muted)">NIP: ${this.escapeHtml(r.nip)}</small>` : ''}</td>
                    <td>${this.escapeHtml(r.keterangan || '-')}</td>
                    <td>
                        <span class="badge badge-info">${r.jumlah_ruang || 0} Ruang</span>
                        ${r.ruang_names ? `<div style="font-size:0.78rem; color:#475569; margin-top:4px; max-width:300px;">${this.escapeHtml(r.ruang_names)}</div>` : ''}
                    </td>
                    <td>
                        <div class="sp-actions">
                            <button class="sp-btn-icon" onclick="Sarpras.formPjRef(${r.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="sp-btn-icon danger" onclick="Sarpras.deletePjRef(${r.id}, '${String(r.nama || '').replace(/'/g, "\\'")}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>`).join('');
                $('#referensiTable').html(`<table class="sp-table"><thead><tr><th>Nama / NIP</th><th>Jabatan</th><th>Ruang Tanggung Jawab</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
                this.filterReferensiTable($('#referensiSearch').val() || '');
            });
        } else {
            this.api(`referensi.php?action=list&kategori=${tab}`).done(res => {
                if (!res.data.length) { $('#referensiTable').html('<div class="sp-empty">Belum ada data referensi.</div>'); return; }
                
                const isKlasifikasi = tab === 'klasifikasi_buku';
                const isAsalDana = tab === 'asal_dana';
                const isJenisRuang = tab === 'jenis_ruang';

                const col1 = isKlasifikasi ? 'Kode' : 'Identitas / Nilai';
                const col2 = isKlasifikasi ? 'Klasifikasi' : (isJenisRuang ? 'Kategori' : 'Kelompok Tab');
                const col3 = isKlasifikasi ? 'Keterangan' : 'Deskripsi Lanjutan';

                const headerHtml = `<tr>
                    <th>${col1}</th>
                    ${!isAsalDana ? `<th>${col2}</th>` : ''}
                    <th>${col3}</th>
                    <th style="width:120px">Aksi</th>
                </tr>`;

                const rows = res.data.map(r => {
                    const isLocked = isJenisRuang && (r.nama === 'Ruang Kelas' || r.nama === 'Perpustakaan');
                    return `<tr>
                        <td><strong>${isKlasifikasi ? (r.kode || '-') : r.nama}</strong></td>
                        ${!isAsalDana ? `<td><span style="background:#f1f5f9; padding:4px 8px; border-radius:4px; font-size:0.8rem; font-weight:600;">${isKlasifikasi ? r.nama : r.kategori.replace('_', ' ').toUpperCase()}</span></td>` : ''}
                        <td>${r.keterangan || '-'}</td>
                        <td>
                            <div class="sp-actions">
                                ${isLocked ? `<span style="font-size:0.75rem; color:#94a3b8; font-style:italic;">Dikunci Sistem</span>` : `
                                    <button class="sp-btn-icon" onclick="Sarpras.formReferensi(${r.id}, '${tab}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                    <button class="sp-btn-icon danger" onclick="Sarpras.deleteReferensi(${r.id}, '${tab}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                                `}
                            </div>
                        </td>
                    </tr>`;
                }).join('');
                $('#referensiTable').html(`<table class="sp-table"><thead>${headerHtml}</thead><tbody>${rows}</tbody></table>`);
                this.filterReferensiTable($('#referensiSearch').val() || '');
            });
        }
    },

    formActiveTab() {
        if (this.state.activeRefTab === 'kategori') this.formKategori();
        else if (this.state.activeRefTab === 'penanggung_jawab') this.formPjRef();
        else this.formReferensi(null, this.state.activeRefTab);
    },

    formReferensi(id = null, tabCat = 'asal_dana') {
        const isEdit = id !== null;
        const isPJ = tabCat === 'penanggung_jawab';
        const isKlasifikasi = tabCat === 'klasifikasi_buku';
        const catName = isPJ ? 'Penanggung Jawab' : (isKlasifikasi ? 'Klasifikasi Buku' : tabCat.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase()));
        const namaLabel = isPJ ? 'Nama Lengkap PJ' : (isKlasifikasi ? 'Nama Klasifikasi' : 'Nama / Nilai');
        const kodeLabel = isKlasifikasi ? 'Kode Klasifikasi' : 'Kode (Opsional)';
        const ketLabel = isPJ ? 'Jabatan (Contoh: Wali Kelas XII IPA 1)' : 'Keterangan';
        EModal.form({
            title: isEdit ? `Edit ${catName}` : `Tambah ${catName}`,
            form: `
                <input type="hidden" id="f_rfCat" value="${tabCat}">
                <div class="form-group"><label>${kodeLabel}</label><input class="form-input" id="f_rfKode" placeholder="${isKlasifikasi ? 'Contoh: 000, 100, 200...' : ''}"></div>
                <div class="form-group"><label>${namaLabel}</label><input class="form-input" id="f_rfNama" required placeholder="${isPJ ? 'Contoh: Budi Santoso, S.Pd' : (isKlasifikasi ? 'Contoh: Karya Umum, Filsafat...' : '')}"></div>
                <div class="form-group"><label>${ketLabel}</label><input class="form-input" id="f_rfKet" placeholder="${isPJ ? 'Contoh: Wali Kelas XII IPA 1 / Kepala Lab' : ''}"></div>
            `,
            onOpen: () => {
                if (isEdit) this.api('referensi.php?action=list').done(res => {
                    const d = res.data.find(x => x.id == id);
                    if (d) { $('#f_rfCat').val(d.kategori); $('#f_rfNama').val(d.nama); $('#f_rfKode').val(d.kode); $('#f_rfKet').val(d.keterangan); }
                });
            },
            onConfirm: () => {
                const data = { id, kategori: $('#f_rfCat').val(), nama: $('#f_rfNama').val(), kode: $('#f_rfKode').val(), keterangan: $('#f_rfKet').val() };
                this.api(`referensi.php?action=${isEdit?'update':'create'}`, { method: 'POST', data }).done(() => { 
                    EModal.closeAll(); 
                    this.loadReferensiData(this.state.activeRefTab); 
                });
                return false;
            }
        });
    },

    deleteReferensi(id, tabCat) {
        EModal.confirm({
            title: 'Hapus Referensi',
            message: 'Yakin hapus data ini?',
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus referensi...');
                this.api('referensi.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || 'Data referensi berhasil dihapus.' });
                    this.loadReferensiData(tabCat);
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus data referensi.' });
                });
            }
        });
    },

    /**
     * PJ Management via Referensi page (uses pj.php API)
     * Mendukung jabatan referensi (termasuk Wali Kelas) dan penugasan multi-ruangan
     * sehingga guru yang menjadi Wali Kelas tetap bisa menjadi PJ di ruangan lain.
     */
    formPjRef(id = null) {
        const isEdit = id !== null;
        EModal.form({
            title: isEdit ? 'Edit Penanggung Jawab' : 'Tambah Penanggung Jawab',
            form: `
                <style>
                    .sp-ruang-cs { position:relative; user-select:none; margin-bottom:4px; }
                    .sp-ruang-cs-btn { cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:10px 15px; height:44px; transition:all 0.2s; }
                    .sp-ruang-cs-btn:hover { border-color:#3b82f6; box-shadow:0 0 0 3px rgba(59,130,246,0.1); }
                    .sp-ruang-cs-btn.active { border-color:#3b82f6; }
                    .sp-ruang-cs-dd { display:none; position:absolute; top:calc(100% + 4px); left:0; right:0; background:#fff; border:1px solid #cbd5e1; border-radius:10px; box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:10000; overflow:hidden; max-height:240px; }
                    .sp-ruang-cs-search { padding:10px 12px; border-bottom:1px solid #f1f5f9; }
                    .sp-ruang-cs-search input { width:100%; padding:8px 10px; border:1px solid #e2e8f0; border-radius:8px; font-size:0.85rem; outline:none; }
                    .sp-ruang-cs-search input:focus { border-color:#3b82f6; }
                    .sp-ruang-cs-list { max-height:180px; overflow-y:auto; }
                    .sp-ruang-cs-opt { padding:10px 14px; cursor:pointer; border-bottom:1px solid #f1f5f9; transition:background 0.15s; }
                    .sp-ruang-cs-opt:hover { background:#f1f5f9; }
                    .sp-ruang-cs-opt .r-n { font-weight:600; color:#1e293b; font-size:0.9rem; }
                    .sp-ruang-cs-opt .r-b { font-size:0.75rem; color:#64748b; margin-top:1px; }
                    .sp-pj-chips { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px; }
                    .sp-pj-chip { display:inline-flex; align-items:center; gap:6px; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; border-radius:999px; padding:3px 10px; font-size:0.78rem; font-weight:600; }
                    .sp-pj-chip button { border:none; background:none; color:#1d4ed8; cursor:pointer; font-size:0.95rem; line-height:1; padding:0; }
                    .sp-pj-room-box { border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; background:#fff; }
                    .sp-pj-room-list { max-height:190px; overflow-y:auto; }
                    .sp-pj-room-item { display:flex; align-items:flex-start; gap:10px; padding:8px 12px; border-bottom:1px solid #f1f5f9; cursor:pointer; margin:0; }
                    .sp-pj-room-item:hover { background:#f8fafc; }
                    .sp-pj-room-item input[type="checkbox"] { margin-top:3px; flex-shrink:0; }
                </style>
                <div class="form-group">
                    <label>Pilih Data Guru (Dari Portal)</label>
                    <div class="sp-ruang-cs" id="guruSelectContainer">
                        <div class="sp-ruang-cs-btn" id="guruSelectBtn" style="height:44px; padding:10px 15px;">
                            <span id="guruSelectedText" style="color:#94a3b8;">-- Cari &amp; Pilih Nama Guru --</span>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                        <div class="sp-ruang-cs-dd" id="guruDropdown">
                            <div class="sp-ruang-cs-search"><input type="text" id="guruSearchInput" placeholder="Ketik nama untuk mencari..."></div>
                            <div class="sp-ruang-cs-list" id="guruOptionsList"></div>
                        </div>
                    </div>
                    <input type="hidden" id="f_pjrNama" value="">
                    <input type="hidden" id="f_pjrUserId" value="">
                </div>

                <div class="form-group">
                    <label>NIP / User</label>
                    <input class="form-input" id="f_pjrNip" placeholder="Otomatis terisi" readonly style="background:#f8fafc;">
                </div>
                
                <div class="form-group">
                    <label>Jabatan</label>
                    <select class="form-select" id="f_pjrKet">
                        <option value="">-- Pilih Jabatan --</option>
                    </select>
                </div>
                
                <div class="form-group" id="ruangSelectWrapper">
                    <label id="ruangSelectLabel">Pilih Ruangan <small style="color:#64748b; font-weight:400;">(Bisa pilih lebih dari 1 ruangan, termasuk Ruang Kelas &amp; Ruang Lainnya)</small></label>
                    <div class="sp-pj-chips" id="pjSelectedChips"></div>
                    <div class="sp-pj-room-box">
                        <div class="sp-ruang-cs-search" style="background:#f8fafc;">
                            <input type="text" id="ruangSearchInput" placeholder="Cari ruangan (Ruang Kelas, Lab, Perpus, dll)...">
                        </div>
                        <div class="sp-pj-room-list" id="ruangOptionsList">
                            <div style="padding:12px; color:#94a3b8; font-size:0.85rem;">Memuat daftar ruangan...</div>
                        </div>
                    </div>
                    <small style="color:#64748b; font-size:0.76rem; display:block; margin-top:5px;">Guru yang menjadi <strong>Wali Kelas</strong> tetap bisa ditugaskan sebagai PJ di ruangan lain (pilih langsung beberapa ruangan di atas, atau tambahkan penugasan baru dengan jabatan berbeda).</small>
                </div>
            `,
            onOpen: () => {
                const selectedRoomIds = new Set();
                let allRooms = [];

                const ensureJabatanOption = (val) => {
                    const clean = String(val || '').trim();
                    if (!clean) return;
                    const exists = $('#f_pjrKet option').toArray().some(o => String(o.value).trim().toLowerCase() === clean.toLowerCase());
                    if (!exists) {
                        $('#f_pjrKet').append(`<option value="${Sarpras.escapeHtml(clean)}">${Sarpras.escapeHtml(clean)}</option>`);
                    }
                };

                const selectJabatanValue = (val) => {
                    const clean = String(val || '').trim();
                    if (!clean) {
                        $('#f_pjrKet').val('');
                        return;
                    }
                    ensureJabatanOption(clean);
                    const matched = $('#f_pjrKet option').toArray().find(o => String(o.value).trim().toLowerCase() === clean.toLowerCase());
                    if (matched) $('#f_pjrKet').val(matched.value);
                };

                const renderChips = () => {
                    const ids = Array.from(selectedRoomIds);
                    if (!ids.length) {
                        $('#pjSelectedChips').html('<span style="font-size:0.78rem; color:#94a3b8; font-style:italic;">Belum ada ruangan dipilih</span>');
                        return;
                    }
                    const html = ids.map(rid => {
                        const r = allRooms.find(x => parseInt(x.id, 10) === rid);
                        const lbl = r ? r.nama : (`Ruang #${rid}`);
                        return `<span class="sp-pj-chip">${Sarpras.escapeHtml(lbl)} <button type="button" data-remove-rid="${rid}" title="Hapus">&times;</button></span>`;
                    }).join('');
                    $('#pjSelectedChips').html(html);
                };

                const renderRoomList = () => {
                    const jab = ($('#f_pjrKet').val() || '').toLowerCase();
                    const isWali = jab.includes('wali kelas');
                    const q = ($('#ruangSearchInput').val() || '').trim().toLowerCase();

                    // Sort matching category to the top for convenience, WITHOUT hiding any other rooms
                    const sorted = [...allRooms].sort((a, b) => {
                        const aRK = (a.jenis_ruang || '').toLowerCase() === 'ruang kelas' ? 0 : 1;
                        const bRK = (b.jenis_ruang || '').toLowerCase() === 'ruang kelas' ? 0 : 1;
                        if (isWali && aRK !== bRK) return aRK - bRK;
                        return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
                    });

                    const visible = sorted.filter(r => {
                        if (!q) return true;
                        const hay = `${r.nama || ''} ${r.jenis_ruang || ''} ${r.bangunan_nama || ''} ${r.tanah_nama || ''}`.toLowerCase();
                        return hay.includes(q);
                    });

                    if (!visible.length) {
                        $('#ruangOptionsList').html('<div style="padding:12px; color:#94a3b8; font-size:0.85rem;">Ruangan tidak ditemukan.</div>');
                        return;
                    }

                    const optHtml = visible.map(r => {
                        const rid = parseInt(r.id, 10);
                        const checked = selectedRoomIds.has(rid) ? 'checked' : '';
                        const otherPj = (r.pj_id && parseInt(r.pj_id, 10) !== parseInt(id || 0, 10) && r.pj_nama)
                            ? `<span style="color:#d97706;"> • PJ saat ini: ${Sarpras.escapeHtml(r.pj_nama)}</span>`
                            : '';
                        return `<label class="sp-pj-room-item">
                            <input type="checkbox" class="pj-room-cb" value="${rid}" ${checked}>
                            <div style="min-width:0; flex:1;">
                                <div class="r-n" style="font-weight:600; font-size:0.88rem; color:#1e293b;">${Sarpras.escapeHtml(r.nama)} <span style="font-size:0.72rem; font-weight:600; color:#475569; background:#f1f5f9; padding:1px 6px; border-radius:4px; margin-left:4px;">${Sarpras.escapeHtml(r.jenis_ruang || 'Umum')}</span></div>
                                <div class="r-b" style="font-size:0.75rem; color:#64748b;">${Sarpras.escapeHtml(r.bangunan_nama || '-')} - ${Sarpras.escapeHtml(r.tanah_nama || '-')}${otherPj}</div>
                            </div>
                        </label>`;
                    }).join('');
                    $('#ruangOptionsList').html(optHtml);
                };

                $('#ruangOptionsList').on('change', '.pj-room-cb', function() {
                    const rid = parseInt($(this).val(), 10);
                    if ($(this).is(':checked')) selectedRoomIds.add(rid);
                    else selectedRoomIds.delete(rid);
                    renderChips();
                });

                $('#pjSelectedChips').on('click', 'button[data-remove-rid]', function() {
                    const rid = parseInt($(this).data('remove-rid'), 10);
                    selectedRoomIds.delete(rid);
                    $(`.pj-room-cb[value="${rid}"]`).prop('checked', false);
                    renderChips();
                });

                $('#ruangSearchInput').on('input', renderRoomList);
                $('#f_pjrKet').on('change', renderRoomList);

                // Load Guru from Portal
                this.api('pj.php?action=guru_list').done(res => {
                    const gList = res.data || [];
                    let gHtml = '';
                    gList.forEach(g => {
                        const nipText = g.nip ? g.nip : '-';
                        gHtml += `<div class="sp-ruang-cs-opt sg-opt" data-id="${g.id}" data-nama="${Sarpras.escapeHtml(g.nama_lengkap)}" data-nip="${Sarpras.escapeHtml(g.nip || '')}" data-jabatan="${Sarpras.escapeHtml(g.jabatan || '')}">
                            <div class="r-n">${Sarpras.escapeHtml(g.nama_lengkap)}</div>
                            <div class="r-b">NIP/User: ${Sarpras.escapeHtml(nipText)} ${g.jabatan ? '— ' + Sarpras.escapeHtml(g.jabatan) : ''}</div>
                        </div>`;
                    });
                    $('#guruOptionsList').html(gHtml);

                    $('#guruOptionsList .sg-opt').off('click').on('click', function(e) {
                        e.stopPropagation();
                        const nama = String($(this).data('nama') || '');
                        const nip = String($(this).data('nip') || '');
                        const jabatan = String($(this).data('jabatan') || '');

                        if (nama) {
                            $('#f_pjrNama').val(nama);
                            $('#f_pjrUserId').val($(this).data('id'));
                            $('#f_pjrNip').val(nip && nip.toLowerCase() !== 'admin' ? nip : '');
                            $('#guruSelectedText').text(nama).css('color', '#1e293b');
                            if (jabatan) {
                                selectJabatanValue(jabatan);
                                $('#f_pjrKet').trigger('change');
                            }
                        } else {
                            $('#f_pjrNama').val('');
                            $('#f_pjrUserId').val('');
                            $('#f_pjrNip').val('');
                            $('#f_pjrKet').val('').trigger('change');
                            $('#guruSelectedText').text('-- Cari & Pilih Nama Guru --').css('color', '#94a3b8');
                        }
                        $('#guruDropdown').hide();
                        $('#guruSelectBtn').removeClass('active');
                    });
                });

                // Guru dropdown handlers
                $('#guruSelectBtn').on('click', function(e) {
                    e.stopPropagation();
                    const dd = $('#guruDropdown');
                    const isOpen = dd.is(':visible');
                    dd.toggle(!isOpen);
                    $(this).toggleClass('active', !isOpen);
                    if (!isOpen) { $('#guruSearchInput').val('').focus(); $('#guruOptionsList .sg-opt').show(); }
                });

                $('#guruSearchInput').on('input', function() {
                    const q = $(this).val().toLowerCase();
                    $('#guruOptionsList .sg-opt').each(function() {
                        const nama = ($(this).data('nama') || '').toString().toLowerCase();
                        $(this).toggle(nama.includes(q));
                    });
                });

                $(document).off('click.closeGuru').on('click.closeGuru', function(e) {
                    if (!$(e.target).closest('#guruSelectContainer').length) {
                        $('#guruDropdown').hide();
                        $('#guruSelectBtn').removeClass('active');
                    }
                });

                // Fetch Jabatan using authenticated E-Sarpras API + ensure essential defaults (including Wali Kelas)
                const reqJab = this.api('referensi.php?action=list&kategori=jabatan');
                const reqTup = this.api('referensi.php?action=list&kategori=tupoksi');
                const reqRooms = this.api('ruang.php?action=list');

                $.when(reqJab, reqTup, reqRooms).always((resJabArg, resTupArg, resRoomsArg) => {
                    const jabRows = (resJabArg && resJabArg[0] && resJabArg[0].data) ? resJabArg[0].data : [];
                    const tupRows = (resTupArg && resTupArg[0] && resTupArg[0].data) ? resTupArg[0].data : [];
                    allRooms = (resRoomsArg && resRoomsArg[0] && resRoomsArg[0].data) ? resRoomsArg[0].data : [];

                    // Ensure Wali Kelas & common PJ roles are always selectable even if missing from referensi
                    ['Wali Kelas', 'Kepala Laboratorium', 'Kepala Perpustakaan', 'Penanggung Jawab Ruangan'].forEach(ensureJabatanOption);
                    jabRows.forEach(r => ensureJabatanOption(r.nama));
                    tupRows.forEach(r => ensureJabatanOption(r.nama));

                    if (isEdit) {
                        this.api(`pj.php?action=get&id=${id}`).done(res => {
                            if (res.success && res.data) {
                                $('#f_pjrNama').val(res.data.nama || '');
                                $('#f_pjrUserId').val(res.data.user_id || '');
                                $('#f_pjrNip').val(res.data.nip || '');
                                $('#guruSelectedText').text(res.data.nama || '-- Cari & Pilih Nama Guru --').css('color', '#1e293b');
                                selectJabatanValue(res.data.keterangan || '');

                                const rIds = Array.isArray(res.data.ruang_ids) && res.data.ruang_ids.length
                                    ? res.data.ruang_ids
                                    : (res.data.ruang_id ? [parseInt(res.data.ruang_id, 10)] : []);
                                rIds.forEach(rid => { if (rid > 0) selectedRoomIds.add(parseInt(rid, 10)); });
                            }
                            renderChips();
                            renderRoomList();
                        });
                    } else {
                        renderChips();
                        renderRoomList();
                    }
                });
            },
            onConfirm: () => {
                const ruangIds = [];
                $('#ruangOptionsList .pj-room-cb:checked').each(function() {
                    const v = parseInt($(this).val(), 10);
                    if (v > 0) ruangIds.push(v);
                });
                // Also capture checked rooms currently filtered out by search via chips
                $('#pjSelectedChips button[data-remove-rid]').each(function() {
                    const v = parseInt($(this).data('remove-rid'), 10);
                    if (v > 0 && !ruangIds.includes(v)) ruangIds.push(v);
                });

                const data = {
                    id,
                    bangunan_id: 0,
                    nama: ($('#f_pjrNama').val() || '').trim(),
                    user_id: $('#f_pjrUserId').val() || '',
                    nip: $('#f_pjrNip').val() || '',
                    keterangan: $('#f_pjrKet').val() || '',
                    ruang_ids: JSON.stringify(ruangIds),
                    ruang_id: ruangIds[0] || ''
                };
                if (!data.nama) {
                    EModal.toast({type:'error', title:'Error', message:'Silakan pilih nama guru terlebih dahulu'});
                    return false;
                }
                if (!data.keterangan) {
                    EModal.toast({type:'error', title:'Error', message:'Silakan pilih jabatan terlebih dahulu'});
                    return false;
                }
                this.api(`pj.php?action=${isEdit ? 'update' : 'create'}`, { method: 'POST', data }).done(() => {
                    $(document).off('click.closeGuru');
                    EModal.closeAll();
                    EModal.toast({type:'success', title:'Berhasil', message: isEdit ? 'Penanggung Jawab berhasil diperbarui' : 'Penanggung Jawab berhasil ditambahkan'});
                    this.loadReferensiData('penanggung_jawab');
                }).fail(err => {
                    const msg = err.responseJSON && err.responseJSON.message ? err.responseJSON.message : 'Terjadi kesalahan sistem';
                    EModal.toast({type:'error', title:'Gagal Disimpan', message: msg, duration: 5000});
                });
                return false;
            },
            onClose: () => {
                $(document).off('click.closeGuru');
            }
        });
    },

    deletePjRef(id, name) {
        EModal.confirm({
            title: 'Hapus Penanggung Jawab',
            message: `Yakin hapus <strong>${name}</strong>? Ruangan yang memiliki PJ ini akan kehilangan data PJ-nya.`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading('Menghapus penanggung jawab...');
                this.api('pj.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dihapus', message: res.message || `Penanggung Jawab "${name}" berhasil dihapus.` });
                    this.loadReferensiData('penanggung_jawab');
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Menghapus', message: xhr.responseJSON?.message || 'Gagal menghapus penanggung jawab.' });
                });
            }
        });
    },

    // ==================== PENGATURAN SURAT ====================
    renderSettingsSurat($container) {
        $container.html('<div class="skeleton" style="height:300px"></div>');
        this.api('manage.php?entity=settings&action=get').done(res => {
            const d = res.data;
            const kopPreview = d.kop_surat 
                ? `<img src="${this.state.baseUrl}${String(d.kop_surat || '').replace(/^[\\\/]+/, '')}" onerror="this.style.display='none'" style="max-width:100%; max-height:120px; border:1px solid #ddd; border-radius:8px; padding:5px; margin-bottom:10px;">` 
                : '<div style="padding:20px; background:#f8fafc; border:2px dashed #cbd5e1; border-radius:8px; text-align:center; color:#94a3b8; margin-bottom:10px;">Belum ada kop surat di Pengaturan E-Portal.</div>';
            
            $container.html(`
                <div class="sp-card">
                    <div class="sp-card-header"><h3>Pengaturan Berita Acara</h3></div>
                    <div class="sp-card-body">
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:30px;">
                            <div>
                                <h4 style="margin-bottom:15px; color:var(--primary)">Kop Surat</h4>
                                <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:10px;">Kop surat diambil otomatis dari Pengaturan E-Portal admin dan dipakai lintas modul.</p>
                                ${kopPreview}
                                <div style="padding:12px 14px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; color:#1d4ed8; font-size:0.9rem;">
                                    Untuk mengubah kop surat, buka Pengaturan di E-Portal admin.
                                </div>
                            </div>
                            <div>
                                <h4 style="margin-bottom:15px; color:var(--primary)">Tanda Tangan</h4>
                                <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:10px;">Nama kepala sekolah selalu mengikuti Pengaturan E-Portal admin.</p>
                                <div class="form-group" style="margin-bottom:15px;">
                                    <label>Nama Kepala Sekolah</label>
                                    <div style="padding:12px 14px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; color:#0f172a; min-height:46px; display:flex; align-items:center;">
                                        ${this.escapeHtml(d.kepala_sekolah || 'Belum diatur di E-Portal')}
                                    </div>
                                </div>
                                <div class="form-group" style="margin-bottom:15px;">
                                    <label>Nama Waka Sarpras</label>
                                    <input class="form-input" id="f_waka" value="${d.waka_sarpras || ''}" placeholder="Contoh: Shobahul Hoir, S.Pd., M.Pd.">
                                </div>
                                <div class="form-group" style="margin-bottom:15px;">
                                    <label>Kota (Untuk TTD Surat / Laporan)</label>
                                    <input class="form-input" id="f_kota" value="${d.kota || 'Surabaya'}" placeholder="Contoh: Surabaya">
                                </div>
                            </div>
                        </div>
                        <div style="margin-top:20px; text-align:right;">
                            <button class="btn btn-primary" onclick="Sarpras.saveSettingsSurat()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px; vertical-align:middle; margin-right:5px"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                                Simpan Pengaturan
                            </button>
                        </div>
                    </div>
                </div>
            `);
        });
    },

    saveSettingsSurat() {
        const formData = new FormData();
        formData.append('waka_sarpras', $('#f_waka').val());
        formData.append('kota', $('#f_kota').val());
        
        $.ajax({
            url: `api/manage.php?entity=settings&action=save&token=${this.getToken()}`,
            type: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: () => {
                EModal.toast({type:'success', title:'Pengaturan Tersimpan'});
                this.loadRouteFromHash();
            },
            error: (xhr) => {
                EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message || 'Error'});
            }
        });
    },

    // ==================== PENGHAPUSAN ====================
    renderPenghapusan($container) {
        $container.html('<div class="sp-loading-container"><div class="sp-spinner"></div><p>Memuat data penghapusan...</p></div>');
        
        this.api('manage.php?entity=penghapusan&action=list').done(res => {
            const items = res.data.items;
            const countPending = res.data.count_pending;
            
            let html = `
                <div class="sp-header-actions" style="margin-bottom:20px; display:flex; justify-content:space-between; align-items:center;">
                    <div><h2 style="font-size:1.2rem; display:inline-block; margin:0">Log Penghapusan Barang</h2></div>
                    ${countPending > 0 ? `
                        <button class="btn btn-primary" onclick="Sarpras.openGenerateBAModal()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px; margin-right:5px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
                            Generate BA untuk ${countPending} Barang Baru
                        </button>
                    ` : ''}
                </div>
                
                <div class="sp-card">
                    <div class="sp-table-responsive">
                        <table class="sp-table">
                            <thead>
                                <tr>
                                    <th style="width:50px">No</th>
                                    <th>Nama Barang</th>
                                    <th>Kode Inventaris</th>
                                    <th style="width:120px">Tgl Hapus</th>
                                    <th>Alasan</th>
                                    <th style="width:180px">No. Berita Acara</th>
                                    <th style="width:100px; text-align:center">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
            `;
            
            if (items.length === 0) {
                html += '<tr><td colspan="7" class="sp-empty-table">Belum ada data penghapusan.</td></tr>';
            } else {
                // Process rowspans
                const groups = {};
                items.forEach((item, idx) => {
                    const key = item.ba_id || `pending_${idx}`;
                    if (!groups[key]) groups[key] = [];
                    groups[key].push(item);
                });

                let globalIdx = 1;
                Object.keys(groups).forEach(key => {
                    const groupItems = groups[key];
                    const isGrouped = !key.startsWith('pending_');

                    groupItems.forEach((item, innerIdx) => {
                        html += `<tr ${!item.ba_id ? 'style="background-color:#fffbeb"' : ''}>
                            <td>${globalIdx++}</td>
                            <td><div style="font-weight:600">${item.sarpras_nama}</div></td>
                            <td><code>${item.kode_inventaris}</code></td>
                            <td>${item.tanggal}</td>
                            <td><div style="font-size:0.85rem">${item.deskripsi || '-'}</div></td>
                        `;

                        if (innerIdx === 0) {
                            if (isGrouped) {
                                html += `
                                    <td rowspan="${groupItems.length}" style="background:#f8fafc; border-left:1px solid #e2e8f0; font-weight:600">
                                        <div style="color:var(--primary)">${item.nomor_ba}</div>
                                        <div style="font-size:0.75rem; color:var(--text-muted)">BA tgl: ${item.tanggal_ba}</div>
                                    </td>
                                    <td rowspan="${groupItems.length}" style="text-align:center; background:#f8fafc; border-left:1px solid #e2e8f0">
                                        <div class="sp-actions" style="justify-content:center">
                                            <a href="api/manage.php?entity=laporan&action=print&type=berita-acara&ba_id=${item.ba_id}&token=${this.getToken()}" target="_blank" class="sp-btn-icon primary" title="Cetak BA">
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px; height:18px"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                                            </a>
                                            <button class="sp-btn-icon" onclick="Sarpras.cancelBA(${item.ba_id})" title="Batalkan BA (Lepas barang dari BA)">
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px; height:18px"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                            </button>
                                            <button class="sp-btn-icon danger" onclick="Sarpras.deletePenghapusan(${item.ba_id}, true)" title="Hapus Permanen & Kembalikan ke Inventaris">
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px; height:18px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                            </button>
                                        </div>
                                    </td>
                                `;
                            } else {
                                html += `
                                    <td style="color:#9a3412; font-size:0.8rem; font-style:italic">Belum ada BA</td>
                                    <td style="text-align:center">
                                        <div class="sp-actions" style="justify-content:center">
                                            <button class="sp-btn-icon danger" onclick="Sarpras.deletePenghapusan(${item.id}, false)" title="Hapus Permanen & Kembalikan ke Inventaris">
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px; height:18px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                            </button>
                                        </div>
                                    </td>
                                `;
                            }
                        }
                        
                        html += `</tr>`;
                    });
                });
            }
            
            html += `
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            
            $container.html(html);
        });
    },

    openGenerateBAModal() {
        this.api('manage.php?entity=penghapusan&action=list').done(res => {
            const pendingItems = res.data.items.filter(i => !i.ba_id);
            const itemListHtml = pendingItems.map(i => `<li><b>${i.sarpras_nama}</b> (${i.kode_inventaris})</li>`).join('');
            
            EModal.confirm({
                title: 'Generate Berita Acara',
                message: `
                    <div style="padding:10px;">
                        <div style="background:#fffbeb; border:1px solid #fef3c7; border-radius:8px; padding:15px; margin-bottom:20px; display:flex; gap:15px; align-items:flex-start;">
                            <div style="background:#f59e0b; color:white; border-radius:50%; width:32px; height:32px; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-weight:bold; font-size:1.2rem;">!</div>
                            <div>
                                <h4 style="color:#92400e; margin-bottom:5px">Konfirmasi Pembuatan BA</h4>
                                <p style="font-size:0.85rem; color:#b45309">Barang-barang berikut akan digabungkan ke dalam satu Berita Acara:</p>
                                <ul style="font-size:0.85rem; margin-top:10px; margin-left:20px; color:#92400e">
                                    ${itemListHtml}
                                </ul>
                            </div>
                        </div>
                        <div class="form-group" style="margin-bottom:15px">
                            <label>Nomor Berita Acara (Manual)</label>
                            <input class="form-input" id="f_baNomor" placeholder="Contoh: 001/BA-HPS/2026">
                        </div>
                        <div class="form-group">
                            <label>Tanggal Berita Acara</label>
                            <input type="date" class="form-input" id="f_baTanggal" value="${new Date().toISOString().split('T')[0]}">
                        </div>
                    </div>
                `,
                confirmLabel: 'Ya, Buat Berita Acara',
                onConfirm: () => {
                    const data = {
                        nomor_ba: $('#f_baNomor').val(),
                        tanggal_ba: $('#f_baTanggal').val()
                    };
                    if(!data.nomor_ba) { EModal.toast({type:'error', title:'Error', message:'Nomor BA wajib diisi'}); return false; }
                    
                    this.api('manage.php?entity=penghapusan&action=generate-ba', { method: 'POST', data }).done(() => {
                        this.loadRouteFromHash();
                    });
                }
            });
        });
    },

    cancelBA(id) {
        EModal.confirm({
            title: 'Batalkan BA',
            message: 'Yakin ingin membatalkan Berita Acara ini? Barang-barang di dalamnya akan kembali berstatus "Belum ada BA".',
            type: 'danger',
            confirmText: 'Ya, Batalkan',
            onConfirm: () => {
                const loader = EModal.loading('Membatalkan Berita Acara...');
                this.api(`manage.php?entity=penghapusan&action=delete-ba&id=${id}`).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Berhasil Dibatalkan', message: res.message || 'Berita Acara berhasil dibatalkan.' });
                    this.loadRouteFromHash();
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal Membatalkan', message: xhr.responseJSON?.message || 'Gagal membatalkan Berita Acara.' });
                });
            }
        });
    },

    deletePenghapusan(id, isBa) {
        const title = isBa ? 'Hapus BA & Riwayat' : 'Hapus Riwayat Penghapusan';
        const msg = isBa 
            ? 'Yakin ingin menghapus Berita Acara ini beserta seluruh riwayat penghapusan barang di dalamnya? Barang akan dikembalikan ke daftar inventaris aktif.'
            : 'Yakin ingin menghapus riwayat penghapusan barang ini? Barang akan dikembalikan ke daftar inventaris aktif.';
            
        EModal.confirm({
            title: title,
            message: msg,
            type: 'danger',
            onConfirm: () => {
                const param = isBa ? `ba_id=${id}` : `id=${id}`;
                this.api(`manage.php?entity=penghapusan&action=delete-history&${param}`).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    this.loadRouteFromHash();
                });
            }
        });
    },

    // ==================== PEMINJAMAN ====================
    renderPeminjaman($container) {
        $container.html(`
            <div class="sp-card">
                <div class="sp-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <h3 style="margin:0">Data Peminjaman Barang</h3>
                    <div class="sp-toolbar">
                        <div class="sp-search-wrapper" style="position:relative; width: 250px;">
                            <svg style="position:absolute; left:10px; top:50%; transform:translateY(-50%); width:16px; height:16px; color:#64748b;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="text" id="searchPeminjaman" class="form-input" placeholder="Cari peminjam / barang..." style="padding-left:35px; width:100%;">
                        </div>
                        <select id="filterStatusPeminjaman" class="form-input" style="width: auto; padding: 6px 12px; border-top-right-radius: 0; border-bottom-right-radius: 0; border-right: 0;">
                            <option value="">Semua Status</option>
                            <option value="Dipinjam" selected>Sedang Dipinjam</option>
                            <option value="Dikembalikan">Sudah Dikembalikan</option>
                        </select>
                        <button class="btn btn-primary btn-sm" onclick="Sarpras.formPeminjaman()" style="border-top-left-radius: 0; border-bottom-left-radius: 0;">+ Peminjaman Baru</button>
                    </div>
                </div>
                <div class="sp-card-body">
                    <div class="sp-table-wrapper" id="peminjamanTable"><div class="skeleton" style="height:200px"></div></div>
                </div>
            </div>
        `);
        
        let searchTimer;
        $('#searchPeminjaman').on('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => this.fetchPeminjaman(), 300);
        });
        $('#filterStatusPeminjaman').on('change', () => this.fetchPeminjaman());
        this.fetchPeminjaman();
    },

    fetchPeminjaman() {
        const s = $('#filterStatusPeminjaman').val();
        const search = $('#searchPeminjaman').val() || '';
        this.api(`manage.php?entity=peminjaman&action=list&status=${s}&search=${encodeURIComponent(search)}`).done(res => {
            const data = res.data || [];
            if(!data.length) {
                $('#peminjamanTable').html('<div class="sp-empty">Belum ada data peminjaman di status ini.</div>');
                return;
            }
            const rows = data.map(d => {
                const batchCount = parseInt(d.batch_count || 1, 10);
                const batchBadge = d.kode_peminjaman
                    ? `<div style="margin-top:3px;"><span style="font-size:0.7rem; font-family:monospace; background:#eff6ff; color:#1d4ed8; padding:1px 6px; border-radius:4px; border:1px solid #bfdbfe;">${this.escapeHtml(d.kode_peminjaman)}</span>${batchCount > 1 ? ` <span class="badge badge-info" style="font-size:0.68rem;">${batchCount} barang</span>` : ''}</div>`
                    : '';
                return `
                <tr>
                    <td>
                        <strong>${this.escapeHtml(d.nama_peminjam)}</strong><br>
                        <small style="color:var(--text-muted)">${this.escapeHtml(d.jabatan || '-')}</small>
                        ${batchBadge}
                    </td>
                    <td>
                        <strong>${this.escapeHtml(d.sarpras_nama)}</strong><br>
                        <small style="color:var(--text-muted)">${this.escapeHtml(d.kode_inventaris || '-')} &bull; ${this.escapeHtml(d.ruang_nama || 'Gudang')}</small>
                    </td>
                    <td style="text-align:center">
                        <div style="font-size:0.85em; background:#f1f5f9; padding:2px 6px; border-radius:4px; display:inline-block;">Pinjam: ${this.formatDate(d.tanggal_pinjam)}</div><br>
                        ${d.status === 'Dikembalikan'
                            ? `<div style="font-size:0.85em; background:#dcfce7; padding:2px 6px; border-radius:4px; display:inline-block; margin-top:4px; color:#166534">Kembali: ${this.formatDate(d.tanggal_kembali_aktual)}</div>`
                            : `<div style="font-size:0.85em; background:#fef3c7; padding:2px 6px; border-radius:4px; display:inline-block; margin-top:4px; color:#92400e">Rencana: ${d.tanggal_kembali_rencana ? this.formatDate(d.tanggal_kembali_rencana) : '-'}</div>`
                        }
                    </td>
                    <td style="text-align:center; font-weight:bold;">${d.jumlah}</td>
                    <td style="text-align:center">
                        ${d.status === 'Dipinjam' ? '<span class="badge badge-warning">Dipinjam</span>' : '<span class="badge badge-success">Dikembalikan</span>'}
                    </td>
                    <td>
                        <div class="sp-actions">
                            <button class="sp-btn-icon" title="Cetak Surat" onclick="window.open('${this.state.apiUrl}manage.php?entity=peminjaman&action=print&id=${d.id}&token=${this.state.token}', '_blank')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                            </button>
                            ${d.status === 'Dipinjam' ? `
                                <button class="sp-btn-icon" title="Pengembalian" onclick="Sarpras.formPengembalian(${d.id}, ${batchCount})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>
                                </button>
                            ` : ''}
                            ${this.hasPermission('peminjaman_manage') ? `
                            <button class="sp-btn-icon danger" title="Hapus" onclick="Sarpras.delPeminjaman(${d.id})">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
            }).join('');
            
            $('#peminjamanTable').html(`
                <table class="sp-table">
                    <thead><tr><th>Peminjam</th><th>Aset Dipinjam</th><th style="text-align:center">Tanggal</th><th style="text-align:center">Qty</th><th style="text-align:center">Status</th><th>Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        });
    },

    formPeminjaman() {
        const today = new Date().toISOString().split('T')[0];
        const loadingId = EModal.loading('Memuat data referensi...');

        $.when(
            this.api('ruang.php?action=list'),
            this.api('pj.php?action=guru_list')
        ).done((resRuang, resGuru) => {
            EModal.close(loadingId);
            
            const ruangList = (resRuang[0].data || []);
            const guruList = (resGuru[0].data || []);
            const ruangMap = { '0': 'Gudang / Tanpa Ruang' };
            ruangList.forEach(r => { ruangMap[String(r.id)] = `${r.nama}${r.bangunan_nama ? ' (' + r.bangunan_nama + ')' : ''}`; });

            const ruangOpts = ruangList.map(r => `<option value="${r.id}">${this.escapeHtml(r.nama)} (${this.escapeHtml(r.bangunan_nama || '')})</option>`).join('');

            const guruCustomOpts = guruList.map(g => `
                <div class="sp-cs-option" data-id="${g.id}" data-nama="${this.escapeHtml(g.nama_lengkap)}" data-jabatan="${this.escapeHtml(g.jabatan || '')}">
                    <div class="cs-opt-m">${this.escapeHtml(g.nama_lengkap)}</div>
                    <div class="cs-opt-k">${this.escapeHtml(g.jabatan || 'Guru/Pegawai')}</div>
                </div>
            `).join('');

            let pjCart = [];
            let currentRoomItems = [];

            EModal.form({
                title: 'Peminjaman Barang (Multi-Barang & Multi-Lokasi)',
                size: 'lg',
                form: `
                    <style>
                        .sp-pinjam-form .sp-form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
                        @media (max-width: 768px) { .sp-pinjam-form .sp-form-grid-2 { grid-template-columns: 1fr !important; } }
                        .sp-pj-box { background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:14px; margin-bottom:16px; }
                        .sp-pj-room-list { max-height:220px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#fff; }
                        .sp-pj-room-row { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 10px; border-bottom:1px solid #f1f5f9; }
                        .sp-pj-room-row:last-child { border-bottom:none; }
                        .sp-pj-room-row:hover { background:#f8fafc; }
                        .sp-pj-cart-table { width:100%; border-collapse:collapse; font-size:0.84rem; background:#fff; border-radius:8px; overflow:hidden; border:1px solid #e2e8f0; }
                        .sp-pj-cart-table th, .sp-pj-cart-table td { padding:7px 8px; border-bottom:1px solid #f1f5f9; text-align:left; vertical-align:middle; }
                        .sp-pj-cart-table th { background:#eff6ff; color:#1e3a8a; font-weight:700; font-size:0.78rem; }
                        /* Custom Searchable Select Styling */
                        .sp-cs-container { position:relative; user-select:none; margin-bottom: 5px; }
                        .sp-cs-btn { 
                            cursor:pointer; display:flex; justify-content:space-between; align-items:center; 
                            background:#fff; border:1px solid #cbd5e1; border-radius:10px; padding:10px 15px;
                            height:46px; transition: all 0.2s;
                        }
                        .sp-cs-btn:hover { border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
                        .sp-cs-btn.active { border-color: #3b82f6; }
                        .sp-cs-dropdown { 
                            display:none; position:absolute; top:calc(100% + 5px); left:0; right:0; 
                            background:#fff; border:1px solid #cbd5e1; border-radius:10px; 
                            box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:9999; overflow:hidden;
                        }
                        .sp-cs-option { padding: 10px 14px; cursor: pointer; border-bottom: 1px solid #f1f5f9; transition: background 0.2s; }
                        .sp-cs-option:hover { background: #f1f5f9; }
                        .cs-opt-m { font-weight: 600; color: #1e293b; font-size: 0.9rem; line-height: 1.2; }
                        .cs-opt-k { font-size: 0.75rem; color: #64748b; margin-top: 3px; }
                        .cs-search-box { padding:10px; border-bottom:1px solid #e2e8f0; background:#f8fafc; }
                        .cs-search-box input { width:100%; padding:8px 12px; border-radius:8px; border:1px solid #cbd5e1; outline:none; font-size:13px; }
                        .cs-options-list { max-height:220px; overflow-y:auto; }
                    </style>
                    <div class="sp-pinjam-form">
                        <input type="hidden" id="f_pjGuruId" value="">

                        <!-- STEP 1: PILIH LOKASI & MULTI-BARANG -->
                        <div class="sp-pj-box" id="pjPickerSection">
                            <div style="font-weight:700; color:#1e3a8a; font-size:0.88rem; margin-bottom:10px;">
                                1. Pilih Lokasi & Centang Barang yang Akan Dipinjam
                            </div>
                            <div class="form-group" style="margin-bottom:10px;">
                                <label>Ruangan / Lokasi Barang <span style="color:var(--danger)">*</span></label>
                                <select class="form-select" id="f_pjRuangId">
                                    <option value="">-- Pilih Ruangan --</option>
                                    <option value="0">Gudang / Tanpa Ruang</option>
                                    ${ruangOpts}
                                </select>
                            </div>

                            <div id="pjRoomItemsPanel" style="display:none;">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                                    <input type="text" id="pjRoomItemSearch" class="form-input" placeholder="Cari barang di ruangan ini..." style="flex:1; min-width:180px; height:36px; margin:0;">
                                    <button type="button" class="btn btn-primary btn-sm" id="btnAddPjItems">+ Tambahkan ke Daftar Pinjam</button>
                                </div>
                                <div class="sp-pj-room-list" id="pjRoomItemList"></div>
                                <small style="color:#64748b; display:block; margin-top:6px;">Centang satu atau beberapa barang di ruangan ini lalu klik <strong>+ Tambahkan ke Daftar Pinjam</strong>. Untuk meminjam dari lokasi lain, cukup ganti pilihan ruangan di atas dan tambahkan lagi.</small>
                            </div>
                        </div>

                        <!-- STEP 2: DAFTAR BARANG YANG DIPINJAM (CART) -->
                        <div class="sp-pj-box" style="background:#eff6ff; border-color:#bfdbfe;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
                                <div style="font-weight:700; color:#1e3a8a; font-size:0.88rem;">
                                    2. Daftar Barang Dipinjam (<span id="pjCartCount">0</span> item)
                                </div>
                                <button type="button" class="btn btn-outline btn-sm" id="btnPjAddOtherLoc" style="background:#fff;">+ Tambah Pinjam dari Lokasi Lain</button>
                            </div>
                            <div id="pjCartContainer">
                                <div style="text-align:center; padding:14px; color:#64748b; font-size:0.85rem; background:#fff; border-radius:8px; border:1px dashed #93c5fd;">
                                    Belum ada barang dipilih. Pilih ruangan di atas lalu centang barang untuk ditambahkan.
                                </div>
                            </div>
                        </div>

                        <!-- STEP 3: DATA PEMINJAM & JADWAL -->
                        ${this.state.user && this.state.user.is_student ? '' : `
                        <div class="form-group">
                            <label>Peminjam (Pilih dari Data Guru/Pegawai)</label>
                            <div class="sp-cs-container" id="csPjGuruContainer">
                                <div class="sp-cs-btn" id="csPjGuruBtn">
                                    <span id="csPjGuruText" style="color:#64748b;">-- Cari nama guru/pegawai --</span>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                </div>
                                <div class="sp-cs-dropdown" id="csPjGuruDropdown">
                                    <div class="cs-search-box"><input type="text" id="csPjGuruSearch" placeholder="Ketik nama guru..." autocomplete="off"></div>
                                    <div class="cs-options-list">
                                        <div class="sp-cs-option" data-id="" data-nama="" data-jabatan="">
                                            <div class="cs-opt-m">-- Input Manual --</div>
                                            <div class="cs-opt-k">Gunakan jika peminjam tidak ada di daftar</div>
                                        </div>
                                        ${guruCustomOpts}
                                    </div>
                                </div>
                            </div>
                        </div>
                        `}

                        <div class="sp-form-grid-2">
                            <div class="form-group"><label>Nama Lengkap <span style="color:var(--danger)">*</span></label><input class="form-input" id="f_pjNama" required placeholder="Nama peminjam" value="${this.state.user && this.state.user.is_student ? this.escapeHtml(this.state.user.nama_lengkap || '') : ''}"></div>
                            <div class="form-group"><label>Jabatan</label><input class="form-input" id="f_pjJabatan" placeholder="Jabatan peminjam" value="${this.state.user && this.state.user.is_student ? 'Siswa' : ''}"></div>
                        </div>
                        <div class="sp-form-grid-2">
                            <div class="form-group"><label>No. HP / WA</label><input class="form-input" id="f_pjHp" placeholder="08xxx"></div>
                            <div class="form-group"><label>Asal Unit / Bagian</label><input class="form-input" id="f_pjUnit" placeholder="Cth: Kurikulum" value="${this.state.user && this.state.user.is_student ? this.escapeHtml(this.state.user.kelas ? ('Kelas ' + this.state.user.kelas) : 'Siswa') : ''}"></div>
                        </div>
                        <div class="sp-form-grid-2">
                            <div class="form-group"><label>Tanggal Pinjam <span style="color:var(--danger)">*</span></label><input type="date" class="form-input" id="f_pjTglPinjam" value="${today}" required></div>
                            <div class="form-group"><label>Rencana Kembali</label><input type="date" class="form-input" id="f_pjTglKembali"></div>
                        </div>
                        <div class="sp-form-grid-2">
                            <div class="form-group"><label>Keperluan / Nama Kegiatan</label><input class="form-input" id="f_pjKegiatan" placeholder="Cth: Rapat OSIS"></div>
                            <div class="form-group"><label>Catatan Kondisi Umum (Default)</label><input class="form-input" id="f_pjKondisi" placeholder="Cth: Kondisi baik, lengkap"></div>
                        </div>
                    </div>
                `,
                onOpen: () => {
                    const renderCart = () => {
                        $('#pjCartCount').text(pjCart.length);
                        if (!pjCart.length) {
                            $('#pjCartContainer').html('<div style="text-align:center; padding:14px; color:#64748b; font-size:0.85rem; background:#fff; border-radius:8px; border:1px dashed #93c5fd;">Belum ada barang dipilih. Pilih ruangan di atas lalu centang barang untuk ditambahkan.</div>');
                            return;
                        }
                        const rows = pjCart.map((it, idx) => `
                            <tr>
                                <td style="text-align:center; width:32px;">${idx + 1}</td>
                                <td><strong>${Sarpras.escapeHtml(it.nama)}</strong><br><small style="color:#64748b;">${Sarpras.escapeHtml(it.kode || '-')}</small></td>
                                <td><span style="font-size:0.8rem; color:#334155;">${Sarpras.escapeHtml(it.ruang_nama)}</span></td>
                                <td style="width:76px;">
                                    <input type="number" class="form-input pj-cart-qty" data-idx="${idx}" value="${it.jumlah}" min="1" max="${it.stok}" style="height:32px; padding:4px 6px; margin:0; text-align:center;">
                                    <div style="font-size:0.68rem; color:#64748b; text-align:center;">maks ${it.stok}</div>
                                </td>
                                <td style="width:140px;">
                                    <input type="text" class="form-input pj-cart-kond" data-idx="${idx}" value="${Sarpras.escapeHtml(it.kondisi_sebelum)}" placeholder="Baik" style="height:32px; padding:4px 8px; margin:0; font-size:0.8rem;">
                                </td>
                                <td style="width:36px; text-align:center;">
                                    <button type="button" class="sp-btn-icon danger pj-cart-del" data-idx="${idx}" title="Hapus dari daftar">&times;</button>
                                </td>
                            </tr>
                        `).join('');
                        $('#pjCartContainer').html(`
                            <table class="sp-pj-cart-table">
                                <thead><tr><th style="text-align:center;">No</th><th>Barang</th><th>Lokasi / Ruang</th><th style="text-align:center;">Qty</th><th>Kondisi Awal</th><th></th></tr></thead>
                                <tbody>${rows}</tbody>
                            </table>
                        `);
                    };

                    const renderRoomItems = (filterTerm = '') => {
                        const term = filterTerm.trim().toLowerCase();
                        const filtered = currentRoomItems.filter(s => !term || (`${s.nama} ${s.kode_inventaris || ''}`).toLowerCase().includes(term));
                        if (!filtered.length) {
                            $('#pjRoomItemList').html('<div style="padding:14px; text-align:center; color:#64748b; font-size:0.85rem;">Tidak ada barang yang cocok di ruangan ini.</div>');
                            return;
                        }
                        const html = filtered.map(s => {
                            const stok = parseInt(s.jumlah || 0, 10);
                            const disabled = stok <= 0 ? 'disabled' : '';
                            const inCart = pjCart.find(c => String(c.sarpras_id) === String(s.id));
                            return `
                                <div class="sp-pj-room-row">
                                    <label style="display:flex; align-items:center; gap:10px; flex:1; cursor:${stok > 0 ? 'pointer' : 'not-allowed'}; margin:0;">
                                        <input type="checkbox" class="pj-room-chk" value="${s.id}" ${disabled}>
                                        <div>
                                            <div style="font-weight:600; color:#1e293b; font-size:0.88rem;">${Sarpras.escapeHtml(s.nama)} ${inCart ? `<span class="badge badge-info" style="font-size:0.68rem;">Di daftar: ${inCart.jumlah}</span>` : ''}</div>
                                            <div style="font-size:0.75rem; color:#64748b;">${Sarpras.escapeHtml(s.kode_inventaris || '-')} &bull; Tersedia: <strong>${stok}</strong></div>
                                        </div>
                                    </label>
                                    <div style="display:flex; align-items:center; gap:6px;">
                                        <span style="font-size:0.75rem; color:#64748b;">Qty:</span>
                                        <input type="number" class="form-input pj-room-qty" data-sid="${s.id}" value="1" min="1" max="${Math.max(1, stok)}" ${disabled} style="width:66px; height:32px; padding:4px 6px; margin:0; text-align:center;">
                                    </div>
                                </div>
                            `;
                        }).join('');
                        $('#pjRoomItemList').html(html);
                    };

                    $('#f_pjRuangId').on('change', () => {
                        const rid = $('#f_pjRuangId').val();
                        if (rid === '') {
                            $('#pjRoomItemsPanel').hide();
                            currentRoomItems = [];
                            return;
                        }
                        $('#pjRoomItemsPanel').show();
                        $('#pjRoomItemList').html('<div style="padding:14px; text-align:center; color:#64748b;">Memuat daftar barang...</div>');
                        this.api(`sarpras.php?action=list&ruang_id=${rid}&exclude_grup=buku&per_page=500`).done(res => {
                            currentRoomItems = res.data?.data || [];
                            $('#pjRoomItemSearch').val('');
                            renderRoomItems('');
                        });
                    });

                    $('#pjRoomItemSearch').on('input', function() {
                        renderRoomItems($(this).val());
                    });

                    $('#btnAddPjItems').on('click', () => {
                        const rid = $('#f_pjRuangId').val();
                        const ruangNama = ruangMap[String(rid)] || $('#f_pjRuangId option:selected').text();
                        const checked = $('.pj-room-chk:checked');
                        if (!checked.length) {
                            EModal.toast({ type: 'warning', title: 'Pilih Barang', message: 'Centang minimal 1 barang terlebih dahulu.' });
                            return;
                        }
                        let addedCount = 0;
                        checked.each(function() {
                            const sid = $(this).val();
                            const itemObj = currentRoomItems.find(x => String(x.id) === String(sid));
                            if (!itemObj) return;
                            const stok = parseInt(itemObj.jumlah || 0, 10);
                            const qty = Math.max(1, parseInt($(`.pj-room-qty[data-sid="${sid}"]`).val() || 1, 10));
                            if (qty > stok) {
                                EModal.toast({ type: 'error', title: 'Melebihi Stok', message: `Jumlah "${itemObj.nama}" (${qty}) melebihi stok tersedia (${stok}).` });
                                return;
                            }
                            const existing = pjCart.find(c => String(c.sarpras_id) === String(sid));
                            if (existing) {
                                existing.jumlah = Math.min(stok, qty);
                            } else {
                                pjCart.push({
                                    sarpras_id: parseInt(itemObj.id, 10),
                                    nama: itemObj.nama,
                                    kode: itemObj.kode_inventaris || '',
                                    ruang_nama: ruangNama,
                                    stok: stok,
                                    jumlah: qty,
                                    kondisi_sebelum: ($('#f_pjKondisi').val() || 'Baik').trim()
                                });
                            }
                            addedCount++;
                        });
                        if (addedCount > 0) {
                            renderCart();
                            renderRoomItems($('#pjRoomItemSearch').val());
                            EModal.toast({ type: 'success', title: 'Ditambahkan', message: `${addedCount} barang masuk ke daftar pinjam.` });
                        }
                    });

                    $('#btnPjAddOtherLoc').on('click', () => {
                        $('#f_pjRuangId').val('').trigger('change').focus();
                        const el = document.getElementById('pjPickerSection');
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    });

                    $('#pjCartContainer').on('change input', '.pj-cart-qty', function() {
                        const idx = parseInt($(this).data('idx'), 10);
                        if (!pjCart[idx]) return;
                        let v = parseInt($(this).val() || 1, 10);
                        if (v < 1) v = 1;
                        if (v > pjCart[idx].stok) {
                            v = pjCart[idx].stok;
                            $(this).val(v);
                            EModal.toast({ type: 'warning', title: 'Batas Stok', message: `Maksimal stok tersedia: ${v}` });
                        }
                        pjCart[idx].jumlah = v;
                    });

                    $('#pjCartContainer').on('input', '.pj-cart-kond', function() {
                        const idx = parseInt($(this).data('idx'), 10);
                        if (pjCart[idx]) pjCart[idx].kondisi_sebelum = $(this).val();
                    });

                    $('#pjCartContainer').on('click', '.pj-cart-del', function() {
                        const idx = parseInt($(this).data('idx'), 10);
                        pjCart.splice(idx, 1);
                        renderCart();
                        if (currentRoomItems.length) renderRoomItems($('#pjRoomItemSearch').val());
                    });

                    // Logic for Guru Dropdown
                    $('#csPjGuruBtn').on('click', function(e) {
                        e.stopPropagation();
                        $(this).toggleClass('active');
                        $('#csPjGuruDropdown').toggle();
                        if ($('#csPjGuruDropdown').is(':visible')) $('#csPjGuruSearch').val('').trigger('input').focus();
                    });

                    $('#csPjGuruSearch').on('input', function() {
                        const term = $(this).val().toLowerCase();
                        $('#csPjGuruDropdown .sp-cs-option').each(function() {
                            $(this).toggle($(this).text().toLowerCase().includes(term));
                        });
                    });

                    $('#csPjGuruDropdown').on('click', '.sp-cs-option', function() {
                        const d = $(this).data();
                        $('#f_pjGuruId').val(d.id);
                        if (d.id) {
                            $('#f_pjNama').val(d.nama).prop('readonly', true);
                            $('#f_pjJabatan').val(d.jabatan);
                            $('#csPjGuruText').html(`<div style="font-weight:600; color:#1e293b;">${Sarpras.escapeHtml(d.nama)}</div><div style="font-size:0.7rem; color:#64748b;">${Sarpras.escapeHtml(d.jabatan || 'Guru/Pegawai')}</div>`);
                        } else {
                            $('#f_pjNama').val('').prop('readonly', false);
                            $('#f_pjJabatan').val('');
                            $('#csPjGuruText').text('-- Pilih dari daftar atau input manual --').css('color', '#64748b');
                        }
                        $('#csPjGuruDropdown').hide();
                        $('#csPjGuruBtn').removeClass('active');
                    });

                    $(document).on('click.csPjDropdown', function(e) {
                        if (!$(e.target).closest('.sp-cs-container').length) {
                            $('.sp-cs-dropdown').hide();
                            $('.sp-cs-btn').removeClass('active');
                        }
                    });
                },
                onConfirm: () => {
                    const nama = $('#f_pjNama').val().trim();
                    if (!pjCart.length) {
                        EModal.toast({ type: 'error', title: 'Error', message: 'Tambahkan minimal 1 barang ke daftar pinjam terlebih dahulu' });
                        return false;
                    }
                    if (!nama) {
                        EModal.toast({ type: 'error', title: 'Error', message: 'Nama peminjam wajib diisi' });
                        return false;
                    }

                    const defaultKond = ($('#f_pjKondisi').val() || 'Baik').trim();
                    const payload = {
                        user_id: $('#f_pjGuruId').val() || null,
                        nama_peminjam: nama,
                        jabatan: $('#f_pjJabatan').val(),
                        no_hp: $('#f_pjHp').val(),
                        asal_unit: $('#f_pjUnit').val(),
                        nama_kegiatan: $('#f_pjKegiatan').val(),
                        kondisi_sebelum: defaultKond,
                        tanggal_pinjam: $('#f_pjTglPinjam').val() || today,
                        tanggal_kembali_rencana: $('#f_pjTglKembali').val() || null,
                        items: pjCart.map(it => ({
                            sarpras_id: it.sarpras_id,
                            jumlah: it.jumlah,
                            kondisi_sebelum: (it.kondisi_sebelum || defaultKond).trim()
                        }))
                    };

                    this.api('manage.php?entity=peminjaman&action=create', { method: 'POST', data: payload }).done(res => {
                        EModal.closeAll();
                        $(document).off('click.csPjDropdown');
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Data peminjaman berhasil dicatat' });
                        this.fetchPeminjaman();
                        window.open(`${this.state.apiUrl}manage.php?entity=peminjaman&action=print&id=${res.data.id}&token=${this.state.token}`, '_blank');
                    }).fail(xhr => EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan data.' }));
                    return false;
                },
                onClose: () => {
                    $(document).off('click.csPjDropdown');
                }
            });
        }).fail(() => {
            EModal.close(loadingId);
            EModal.toast({type:'error', title:'Error', message:'Gagal mengambil data dari server.'});
        });
    },

    formPengembalian(id, batchCount = 1) {
        const today = new Date().toISOString().split('T')[0];
        EModal.form({
            title: 'Proses Pengembalian Barang',
            form: `
                <div class="form-group">
                    <label>Tanggal Dikembalikan <span style="color:var(--danger)">*</span></label>
                    <input type="date" class="form-input" id="f_retTgl" value="${today}" required>
                </div>
                <div class="form-group">
                    <label>Kondisi Saat Dikembalikan</label>
                    <textarea class="form-input" id="f_retKondisi" rows="2" placeholder="Cth: Kondisi baik, lensa bersih..."></textarea>
                </div>
                <div class="form-group">
                    <label>Catatan Tambahan (Opsional)</label>
                    <textarea class="form-input" id="f_retCatatan" rows="1"></textarea>
                </div>
                ${batchCount > 1 ? `
                <div class="form-group" style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:10px 12px; margin-top:10px;">
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; margin:0; font-weight:600; color:#1e3a8a;">
                        <input type="checkbox" id="f_retBatch" checked>
                        <span>Kembalikan seluruh ${batchCount} barang dalam transaksi peminjaman ini sekaligus</span>
                    </label>
                </div>` : ''}
            `,
            onConfirm: () => {
                const payload = {
                    id: id,
                    tanggal_kembali_aktual: $('#f_retTgl').val() || today,
                    kondisi_sesudah: $('#f_retKondisi').val(),
                    catatan: $('#f_retCatatan').val(),
                    return_batch: $('#f_retBatch').is(':checked') ? 1 : 0
                };
                this.api('manage.php?entity=peminjaman&action=update', { method: 'POST', data: payload }).done(() => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Berhasil', message: 'Barang telah dikembalikan' });
                    this.fetchPeminjaman();
                    window.open(`${this.state.apiUrl}manage.php?entity=peminjaman&action=print&id=${id}&token=${this.state.token}`, '_blank');
                }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}));
                return false;
            }
        });
    },

    delPeminjaman(id) {
        EModal.confirm({
            title: 'Hapus Data Riwayat',
            message: 'Yakin menghapus riwayat peminjaman ini secara permanen? Aksi ini tidak dapat dibatalkan.',
            type: 'danger',
            onConfirm: () => {
                this.api('manage.php?entity=peminjaman&action=delete', { method: 'POST', data: { id } }).done(() => {
                    EModal.toast({ type: 'info', title: 'Dihapus', message: 'Riwayat peminjaman berhasil dihapus' });
                    this.fetchPeminjaman();
                }).fail(xhr => EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message}));
            }
        });
    },
};


// Initialize on Load
$(() => {
    Sarpras.init();
});
