/**
 * E-Curriculum Core Module (Extended)
 * SPA Routing, State Management, and Views
 * Features: Dashboard, Kelas, Mapel, Mengajar, Jurnal, Absensi,
 *           Ketidakhadiran, Piket, Buku Penghubung, Laporan
 */

const Curriculum = {
    // Global State
    state: {
        user: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.user : null,
        token: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.token : null,
        school: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.school : { nama: 'E-Portal', icon: '' },
        academicYear: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.academicYear : null,
        currentRoute: 'dashboard',
        params: {}
    },

    // Base URLs
    baseUrl: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.baseUrl : '/',
    moduleUrl: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.moduleUrl : 'modules/e-academic/',

    getLocalDateStr(offsetDays = 0) {
        const d = new Date();
        if (offsetDays) d.setDate(d.getDate() + offsetDays);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    },

    /**
     * Initialization
     */
    init() {
        if (window.ModuleRBAC) {
            ModuleRBAC.init({
                moduleKey: 'e-academic',
                baseUrl: this.baseUrl,
                token: this.state.token,
                rbac: window.CURRICULUM_CONFIG ? window.CURRICULUM_CONFIG.rbac : null
            });
        }
        this.bindEvents();
        this.renderSidebar();
        this.loadRouteFromHash();
        this.initRealtimeSync();

        // Update profile in sidebar
        if (this.state.user) {
            $('#sidebarAvatar').text(this.getInitials(this.state.user.nama_lengkap));
            $('#sidebarUserName').text(this.state.user.nama_lengkap);
            $('#sidebarUserRole').text(this.state.user.custom_role_nama || (this.state.user.role === 'superadmin' ? 'Super Admin' : (this.state.user.role === 'guru' ? 'Guru' : this.state.user.role)));
        }

        // Hide global loader
        setTimeout(() => {
            $('#globalLoader').addClass('hidden');
            setTimeout(() => $('#globalLoader').remove(), 600);
        }, 800);
    },

    bindEvents() {
        window.addEventListener('hashchange', () => this.loadRouteFromHash());
        $('#menuToggle').on('click', () => this.toggleSidebar());
        $('#sidebarOverlay').on('click', () => this.toggleSidebar(false));

        // Restore desktop sidebar collapse state
        const $app = $('.curriculum-app');
        if (window.innerWidth > 991) {
            const savedCollapsed = localStorage.getItem('acad_sidebar_collapsed');
            if (savedCollapsed === '1') {
                $app.addClass('sidebar-collapsed');
            }
        }

        // Responsive resize handler: clear mobile overlay & auto-hide when widening if preferred
        let lastWidth = window.innerWidth;
        window.addEventListener('resize', () => {
            const w = window.innerWidth;
            if (w > 991 && lastWidth <= 991) {
                $('#acadSidebar').removeClass('show');
                $('#sidebarOverlay').removeClass('show');
                if (localStorage.getItem('acad_sidebar_collapsed') === '1') {
                    $app.addClass('sidebar-collapsed');
                }
            }
            if (w <= 991 && lastWidth > 991) {
                $app.removeClass('sidebar-collapsed');
            }
            lastWidth = w;
        });
    },

    // ==================== REALTIME SYNC ENGINE ====================
    _realtimeTimer: null,
    _lastRealtimeSignatures: {},

    initRealtimeSync() {
        if (this._realtimeTimer) clearInterval(this._realtimeTimer);

        // Render visual badge in header
        this.renderRealtimeBadge();

        // Background polling every 4 seconds
        this._realtimeTimer = setInterval(() => {
            if (document.hidden) return; // Tab in background, skip
            // If user is currently editing or interacting with an open modal, don't interrupt
            if ($('.emodal-overlay:visible, .acad-modal:visible, .modal.show:visible').length > 0) return;
            if ($('input:focus, textarea:focus, select:focus').length > 0) return;

            this.syncCurrentRouteData(true);
        }, 4000);
    },

    renderRealtimeBadge() {
        // Realtime sync operates silently in background without topbar badge as requested
    },

    flashRealtimeSync() {
        // No-op (badge is hidden)
    },

    syncCurrentRouteData(silent = true) {
        if (!silent) {
            this.flashRealtimeSync();
            this.toast('Sinkronisasi', 'Memperbarui data terbaru...', 'info');
        }

        const route = this.state.currentRoute;
        switch (route) {
            case 'dokumen':
                this.syncRealtimeDokumen(silent);
                break;
            case 'dashboard':
                this.syncRealtimeDashboard(silent);
                break;
            case 'users':
                this.syncRealtimeUsers(silent);
                break;
            case 'kelas':
                this.syncRealtimeKelas(silent);
                break;
            case 'mapel':
                this.syncRealtimeMapel(silent);
                break;
            case 'sch_jam':
                this.syncRealtimeSchJam(silent);
                break;
            case 'sch_mapel':
                this.syncRealtimeSchMapel(silent);
                break;
            case 'sch_kelas':
                this.syncRealtimeSchKelas(silent);
                break;
            case 'sch_guru':
                this.syncRealtimeSchGuru(silent);
                break;
            case 'sch_distribusi':
                this.syncRealtimeSchDistribusi(silent);
                break;
            case 'sch_kesediaan':
                this.syncRealtimeSchKesediaan(silent);
                break;
            case 'sch_jadwal':
                this.syncRealtimeSchJadwal(silent);
                break;
            case 'mengajar':
                this.syncRealtimeMengajar(silent);
                break;
            case 'jurnal':
                this.syncRealtimeJurnal(silent);
                break;
            case 'absensi':
                this.syncRealtimeAbsensi(silent);
                break;
            case 'absensi_guru':
                this.syncRealtimeAbsensiGuru(silent);
                break;
            case 'ketidakhadiran':
                this.syncRealtimeKetidakhadiran(silent);
                break;
            case 'piket':
                this.syncRealtimePiket(silent);
                break;
            case 'buku_penghubung':
                this.syncRealtimeBukuPenghubung(silent);
                break;
        }
    },

    syncRealtimeDokumen(silent = true) {
        this.api('documents.php?action=list').done(res => {
            if (!res.success) return;
            const list = Array.isArray(res.data) ? res.data : [];
            const sig = JSON.stringify(list.map(d => `${d.id}_${d.status}_${d.updated_at || d.created_at}`));
            
            const prevSig = this._lastRealtimeSignatures['dokumen'];
            this._lastRealtimeSignatures['dokumen'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();

                // If admin view
                if (this._dokumenAdminCache !== undefined) {
                    const oldCache = this._dokumenAdminCache || [];
                    const oldIds = oldCache.map(d => d.id);
                    const newDocs = list.filter(d => !oldIds.includes(d.id));

                    if (newDocs.length > 0) {
                        const first = newDocs[0];
                        this.toast('Dokumen Baru Masuk! 🔔', `${first.nama_guru || 'Guru'} mengunggah: "${first.judul}"`, 'info');
                    }

                    this._dokumenAdminCache = list;
                    this._renderDokumenAdminTable();
                } else if (this._dokumenGuruCache !== undefined) {
                    const oldCache = this._dokumenGuruCache || [];
                    const oldMap = {};
                    oldCache.forEach(d => { oldMap[d.id] = d.status; });

                    list.forEach(d => {
                        if (oldMap[d.id] && oldMap[d.id] !== d.status) {
                            if (d.status === 'approved') {
                                this.toast('Disetujui! ✅', `Dokumen "${d.judul}" telah disetujui oleh Kurikulum.`, 'success');
                            } else if (d.status === 'rejected') {
                                this.toast('Ditolak / Revisi ⚠️', `Dokumen "${d.judul}" ditolak: ${d.catatan_admin || 'Silakan cek catatan.'}`, 'warning');
                            }
                        }
                    });

                    this._dokumenGuruCache = list;
                    this._renderDokumenGuruCards();
                }
            } else if (!prevSig) {
                if (this._dokumenAdminCache !== undefined) {
                    this._dokumenAdminCache = list;
                } else if (this._dokumenGuruCache !== undefined) {
                    this._dokumenGuruCache = list;
                }
            }
        });
    },

    syncRealtimeDashboard(silent = true) {
        this.api('dashboard.php?action=stats').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify(res.data);
            const prevSig = this._lastRealtimeSignatures['dashboard'];
            this._lastRealtimeSignatures['dashboard'] = sig;

            if (prevSig && prevSig !== sig && this.state.currentRoute === 'dashboard') {
                this.flashRealtimeSync();
                const $main = $('#mainContent');
                if ($main.length) {
                    this.renderDashboard($main, { silent: true, prefetchedRes: res });
                }
            }
        });
    },

    syncRealtimeUsers(silent = true) {
        if (!$('#rolesDefTable').length && !$('#accountsTable').length) return;
        this.api('users.php?action=list_roles').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(r => `${r.id}_${r.nama}_${r.permissions}`));
            const prevSig = this._lastRealtimeSignatures['users_roles'];
            this._lastRealtimeSignatures['users_roles'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this._loadRolesDef === 'function') this._loadRolesDef();
            }
        });
        this.api('users.php?action=accounts_list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(a => `${a.id}_${a.custom_role_id}`));
            const prevSig = this._lastRealtimeSignatures['users_accounts'];
            this._lastRealtimeSignatures['users_accounts'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this._loadAccounts === 'function') this._loadAccounts();
            }
        });
    },

    syncRealtimeKelas(silent = true) {
        if (!$('#kelasTableWrapper').length) return;
        this.api('kelas.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(k => `${k.id}_${k.nama_kelas}_${k.wali_id}`));
            const prevSig = this._lastRealtimeSignatures['kelas'];
            this._lastRealtimeSignatures['kelas'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadKelasTable === 'function') this.loadKelasTable();
            }
        });
    },

    syncRealtimeMapel(silent = true) {
        if (!$('#mapelTableWrapper').length) return;
        this.api('mapel.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(m => `${m.id}_${m.nama_mapel}`));
            const prevSig = this._lastRealtimeSignatures['mapel'];
            this._lastRealtimeSignatures['mapel'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadMapelTable === 'function') this.loadMapelTable();
            }
        });
    },

    syncRealtimeSchJam(silent = true) {
        if (!$('#jamTable').length) return;
        this.api('sch_jam.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(j => `${j.id}_${j.hari}_${j.jam_ke}_${j.nama_jam}`));
            const prevSig = this._lastRealtimeSignatures['sch_jam'];
            this._lastRealtimeSignatures['sch_jam'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadSchJamData === 'function') {
                    this.loadSchJamData();
                } else if (typeof this.renderSchJam === 'function') {
                    this.renderSchJam($('#mainContent'));
                }
            }
        });
    },

    syncRealtimeSchMapel(silent = true) {
        if (!$('#schMapelTable').length) return;
        this.api('sch_mapel.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(m => `${m.id}_${m.nama_mapel}`));
            const prevSig = this._lastRealtimeSignatures['sch_mapel'];
            this._lastRealtimeSignatures['sch_mapel'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadSchMapel === 'function') this.loadSchMapel();
            }
        });
    },

    syncRealtimeSchKelas(silent = true) {
        if (!$('#schKelasTable').length) return;
        this.api('sch_kelas.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(k => `${k.id}_${k.nama_kelas}`));
            const prevSig = this._lastRealtimeSignatures['sch_kelas'];
            this._lastRealtimeSignatures['sch_kelas'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadSchKelas === 'function') this.loadSchKelas();
            }
        });
    },

    syncRealtimeSchGuru(silent = true) {
        if (!$('#schGuruTable').length) return;
        this.api('sch_guru.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(g => `${g.id}_${g.nama_guru}`));
            const prevSig = this._lastRealtimeSignatures['sch_guru'];
            this._lastRealtimeSignatures['sch_guru'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadSchGuru === 'function') this.loadSchGuru();
            }
        });
    },

    syncRealtimeSchDistribusi(silent = true) {
        if (!$('#distTable').length) return;
        const kelasId = $('#distFilterKelas').val() || '';
        this.api(`sch_distribusi.php?action=list${kelasId ? `&kelas_id=${kelasId}` : ''}`).done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(d => `${d.id}_${d.guru_id}_${d.mapel_id}_${d.jp}`));
            const prevSig = this._lastRealtimeSignatures['sch_distribusi'];
            this._lastRealtimeSignatures['sch_distribusi'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadDistribusi === 'function') this.loadDistribusi();
            }
        });
    },

    syncRealtimeSchKesediaan(silent = true) {
        if (!$('#kesediaanTable').length) return;
        this.api('sch_kesediaan.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(k => `${k.guru_id}_${k.hari}_${k.status}`));
            const prevSig = this._lastRealtimeSignatures['sch_kesediaan'];
            this._lastRealtimeSignatures['sch_kesediaan'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadSchKesediaan === 'function') this.loadSchKesediaan();
            }
        });
    },

    syncRealtimeSchJadwal(silent = true) {
        if (!$('#jdwViewer').length) return;
        const kelasId = $('#jdwFilter').val() || '';
        this.api(`sch_jadwal.php?action=list${kelasId ? `&kelas_id=${kelasId}` : ''}`).done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(j => `${j.id}_${j.distribusi_id}_${j.hari}_${j.jam_ke}`));
            const prevSig = this._lastRealtimeSignatures['sch_jadwal'];
            this._lastRealtimeSignatures['sch_jadwal'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.viewJadwal === 'function') this.viewJadwal(kelasId);
            }
        });
    },

    syncRealtimeMengajar(silent = true) {
        if (!$('#mengajarTableWrapper').length) return;
        this.api('mengajar.php?action=list').done(res => {
            if (!res.success) return;
            const sig = JSON.stringify((res.data || []).map(m => `${m.id}_${m.updated_at || m.created_at || ''}`));
            const prevSig = this._lastRealtimeSignatures['mengajar'];
            this._lastRealtimeSignatures['mengajar'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadMengajarTable === 'function') this.loadMengajarTable();
            }
        });
    },

    syncRealtimeJurnal(silent = true) {
        const tanggal = $('#jurnalTanggal').val() || Curriculum.getLocalDateStr();
        this.api(`jurnal.php?action=list&tanggal=${tanggal}`).done(res => {
            if (!res.success) return;
            const data = res.data || [];
            const sig = JSON.stringify(data.map(j => `${j.id}_${j.updated_at || j.created_at || ''}`));
            const prevSig = this._lastRealtimeSignatures['jurnal'];
            this._lastRealtimeSignatures['jurnal'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadJurnalTable === 'function') this.loadJurnalTable();
            }
        });
    },

    syncRealtimeAbsensi(silent = true) {
        if (!$('#absensiTableWrapper').length) return;
        const tanggal = $('#absensiTanggal').val() || Curriculum.getLocalDateStr();
        const kelasId = $('#absensiKelas').val() || '';
        this.api(`absensi.php?action=list_by_date&tanggal=${tanggal}&kelas_id=${kelasId}`).done(res => {
            if (!res.success) return;
            const data = res.data || [];
            const sig = JSON.stringify(data.map(a => `${a.id}_${a.status}`));
            const prevSig = this._lastRealtimeSignatures['absensi'];
            this._lastRealtimeSignatures['absensi'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadAbsensiTable === 'function') this.loadAbsensiTable();
            }
        });
    },

    syncRealtimeAbsensiGuru(silent = true) {
        const tanggal = $('#absensiGuruTanggal').val() || Curriculum.getLocalDateStr();
        if (!$('#absensiGuruTableWrapper').length) return;

        this.api(`absensi_guru.php?action=list&tanggal=${tanggal}`).done(res => {
            if (!res.success) return;
            const list = res.data || [];
            const sig = JSON.stringify((list.teachers || list || []).map(a => `${a.guru_id || a.id}_${a.status}`));
            const prevSig = this._lastRealtimeSignatures['absensi_guru'];
            this._lastRealtimeSignatures['absensi_guru'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadAbsensiGuruTable === 'function') {
                    this.loadAbsensiGuruTable();
                }
            }
        });
    },

    syncRealtimeKetidakhadiran(silent = true) {
        if (!$('#ketidakhadiranTableWrapper').length) return;
        this.api('ketidakhadiran.php?action=list').done(res => {
            if (!res.success) return;
            const list = res.data || [];
            const sig = JSON.stringify(list.map(k => `${k.id}_${k.status}`));
            const prevSig = this._lastRealtimeSignatures['ketidakhadiran'];
            this._lastRealtimeSignatures['ketidakhadiran'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.renderKetidakhadiranTable === 'function') {
                    this.renderKetidakhadiranTable(list);
                } else if (typeof this.loadKetidakhadiranTable === 'function') {
                    this.loadKetidakhadiranTable();
                }
            }
        });
    },

    syncRealtimePiket(silent = true) {
        if (!$('#piketTableWrapper').length) return;
        const tanggal = $('#piketTanggal').val() || Curriculum.getLocalDateStr();
        this.api(`piket.php?action=list&tanggal=${tanggal}`).done(res => {
            if (!res.success) return;
            const list = res.data || [];
            const sig = JSON.stringify(list.map(p => `${p.id}_${p.status || ''}`));
            const prevSig = this._lastRealtimeSignatures['piket'];
            this._lastRealtimeSignatures['piket'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.renderPiketTable === 'function') {
                    this.renderPiketTable(list);
                } else if (typeof this.loadPiketTable === 'function') {
                    this.loadPiketTable();
                }
            }
        });
    },

    syncRealtimeBukuPenghubung(silent = true) {
        if (!$('#bukuTableWrapper').length && !$('#bukuPenghubungTableWrapper').length) return;
        this.api('buku_penghubung.php?action=list').done(res => {
            if (!res.success) return;
            const list = res.data || [];
            const sig = JSON.stringify(list.map(b => `${b.id}_${b.updated_at || b.created_at || ''}`));
            const prevSig = this._lastRealtimeSignatures['buku_penghubung'];
            this._lastRealtimeSignatures['buku_penghubung'] = sig;

            if (prevSig && prevSig !== sig) {
                this.flashRealtimeSync();
                if (typeof this.loadBukuTable === 'function') {
                    this.loadBukuTable();
                } else if (typeof this.loadBukuPenghubungTable === 'function') {
                    this.loadBukuPenghubungTable();
                }
            }
        });
    },

    can(permission) {
        const u = this.state.user;
        if (!u) return false;
        if (u.role === 'superadmin') return true;
        const perms = Array.isArray(u.permissions) ? u.permissions : [];
        return perms.includes(permission);
    },

    canAccessRoute(route) {
        const u = this.state.user || {};
        if (u.role === 'superadmin') return true;

        if (window.ModuleRBAC && ModuleRBAC.data) {
            const routeMap = {
                dashboard: 'dashboard',
                sch_jam: 'sch_jam',
                sch_mapel: 'sch_mapel',
                sch_kelas: 'sch_kelas',
                sch_guru: 'sch_guru',
                sch_distribusi: 'sch_distribusi',
                sch_kesediaan: 'sch_kesediaan',
                sch_jadwal: 'sch_jadwal',
                kelas: 'sch_kelas',
                mapel: 'sch_mapel',
                jurnal: 'jurnal',
                absensi: 'absensi',
                absensi_guru: 'absensi_guru',
                ketidakhadiran: 'ketidakhadiran',
                piket: 'piket',
                buku_penghubung: 'buku_penghubung',
                ekskur: 'ekskur',
                karyaku: 'karyaku',
                agenda_sekolah: 'agenda_sekolah',
                foto_siswa: 'foto_siswa',
                dokumen: 'dokumen',
                laporan_jurnal: 'laporan_jurnal',
                laporan_kehadiran: 'laporan_kehadiran',
                laporan_piket: 'laporan_piket',
                laporan_ibadah: 'laporan_ibadah',
                laporan_annisa: 'laporan_annisa',
                users: 'users',
                mengajar: 'sch_jadwal'
            };
            if (route === 'users') return ModuleRBAC.canManageAccess();
            const key = routeMap[route];
            if (key) return ModuleRBAC.canView(key);
        }

        const hasCustomPerms = Array.isArray(u.permissions) && u.permissions.length > 0;
        const isTeacher = u.role === 'guru';

        switch (route) {
            case 'dashboard':
                return this.can('dashboard_view') || (!hasCustomPerms && isTeacher);
            case 'sch_jam':
            case 'sch_mapel':
            case 'sch_kelas':
            case 'sch_guru':
            case 'sch_distribusi':
            case 'sch_kesediaan':
            case 'sch_jadwal':
            case 'kelas':
            case 'mapel':
                return this.can('jadwal_manage');
            case 'jurnal':
                return this.can('jurnal_manage');
            case 'absensi':
                return this.can('absensi_manage');
            case 'absensi_guru':
                return this.can('absensi_guru_manage');
            case 'ketidakhadiran':
                return this.can('ketidakhadiran_manage');
            case 'piket':
                return this.can('piket_manage');
            case 'buku_penghubung':
                return this.can('buku_penghubung_manage') || (!hasCustomPerms && isTeacher);
            case 'ekskur':
            case 'karyaku':
            case 'agenda_sekolah':
            case 'foto_siswa':
                return this.can('buku_penghubung_manage') || this.can('jurnal_manage') || (!hasCustomPerms && isTeacher);
            case 'laporan_jurnal':
            case 'laporan_kehadiran':
            case 'laporan_piket':
            case 'laporan_ibadah':
            case 'laporan_annisa':
                return this.can('laporan_view');
            case 'dokumen':
                return this.can('dokumen_manage') || (!hasCustomPerms && isTeacher);
            case 'users':
                return this.can('roles_manage');
            case 'mengajar':
                return !hasCustomPerms && isTeacher;
            default:
                return false;
        }
    },

    getDefaultRoute() {
        const u = this.state.user || {};
        if (u.role === 'superadmin') return 'dashboard';
        if (window.ModuleRBAC && ModuleRBAC.data) {
            const order = ['dashboard', 'sch_jam', 'sch_distribusi', 'sch_kesediaan', 'sch_jadwal', 'jurnal', 'absensi', 'absensi_guru', 'ketidakhadiran', 'piket', 'buku_penghubung', 'ekskur', 'karyaku', 'agenda_sekolah', 'foto_siswa', 'dokumen', 'laporan_kehadiran', 'laporan_ibadah', 'laporan_annisa', 'users'];
            for (const r of order) {
                if (this.canAccessRoute(r)) return r;
            }
            return 'dashboard';
        }
        
        if (this.can('dashboard_view')) return 'dashboard';
        if (this.can('buku_penghubung_manage')) return 'buku_penghubung';
        if (this.can('jurnal_manage')) return 'jurnal';
        if (this.can('absensi_manage')) return 'absensi';
        if (this.can('absensi_guru_manage')) return 'absensi_guru';
        if (this.can('piket_manage')) return 'piket';
        if (this.can('ketidakhadiran_manage')) return 'ketidakhadiran';
        if (this.can('jadwal_manage')) return 'sch_jadwal';
        if (this.can('laporan_view')) return 'laporan_jurnal';
        if (this.can('dokumen_manage')) return 'dokumen';
        if (this.can('roles_manage')) return 'users';
        
        const hasCustomPerms = Array.isArray(u.permissions) && u.permissions.length > 0;
        if (u.role === 'guru' && !hasCustomPerms) {
            return 'dashboard';
        }
        
        return 'dashboard';
    },

    /**
     * Sidebar Management
     */
    renderSidebar() {
        const canV = (r) => this.canAccessRoute(r);
        let navHtml = '';

        // 0. MENU UTAMA (Dashboard)
        if (canV('dashboard')) {
            navHtml += `
                <div class="acad-nav-group">
                    <div class="acad-nav-label">Menu Utama</div>
                    <button class="acad-nav-item" data-route="dashboard">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                        Dashboard
                    </button>
                </div>
            `;
        }

        // 1. DATA JADWAL (Per-Menu RBAC View/Edit/Scope)
        const schMenus = [
            { route: 'sch_jam', label: 'Jam Belajar', icon: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>' },
            { route: 'sch_mapel', label: 'Mata Pelajaran', icon: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>' },
            { route: 'sch_kelas', label: 'Data Kelas', icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>' },
            { route: 'sch_guru', label: 'Data Guru', icon: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>' },
            { route: 'sch_distribusi', label: 'Distribusi Mengajar', icon: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M9 14h6"/><path d="M9 10h6"/>' },
            { route: 'sch_kesediaan', label: 'Kesediaan Guru', icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>' },
            { route: 'sch_jadwal', label: 'Jadwal Pelajaran', icon: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>' }
        ].filter(item => canV(item.route));

        if (schMenus.length > 0) {
            navHtml += `<div class="acad-nav-group"><div class="acad-nav-label">Data Jadwal</div>` +
                schMenus.map(item => `
                    <button class="acad-nav-item" data-route="${item.route}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${item.icon}</svg>
                        ${item.label}
                    </button>
                `).join('') +
                `</div>`;
        }

        // 2. LAYANAN AKADEMIK & KURIKULUM
        const showJurnal = canV('jurnal');
        const showAbsenSiswa = canV('absensi');
        const showAbsenGuru = canV('absensi_guru');
        const showKetidakhadiran = canV('ketidakhadiran');
        const showPiket = canV('piket');
        const showBukuPenghubung = canV('buku_penghubung');
        const showEkskur = canV('ekskur');
        const showKaryaku = canV('karyaku');
        const showAgendaSekolah = canV('agenda_sekolah');
        const showFotoSiswa = canV('foto_siswa');
        const showDokumen = canV('dokumen');

        if (showJurnal || showAbsenSiswa || showAbsenGuru || showKetidakhadiran || showPiket || showBukuPenghubung || showEkskur || showKaryaku || showAgendaSekolah || showFotoSiswa || showDokumen) {
            navHtml += `<div class="acad-nav-group"><div class="acad-nav-label">Akademik &amp; Layanan</div>`;
            if (showJurnal) {
                navHtml += `
                    <button class="acad-nav-item" data-route="jurnal">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        Jurnal Mengajar
                    </button>
                `;
            }
            if (showAbsenSiswa) {
                navHtml += `
                    <button class="acad-nav-item" data-route="absensi">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                        Absensi Siswa
                    </button>
                `;
            }
            if (showAbsenGuru) {
                navHtml += `
                    <button class="acad-nav-item" data-route="absensi_guru">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        Absensi PTK
                    </button>
                `;
            }
            if (showKetidakhadiran) {
                navHtml += `
                    <button class="acad-nav-item" data-route="ketidakhadiran">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                        Ketidakhadiran
                    </button>
                `;
            }
            if (showPiket) {
                navHtml += `
                    <button class="acad-nav-item" data-route="piket">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        Piket Guru
                    </button>
                `;
            }
            if (showBukuPenghubung) {
                navHtml += `
                    <button class="acad-nav-item" data-route="buku_penghubung">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                        Buku Penghubung
                    </button>
                `;
            }
            if (showEkskur) {
                navHtml += `
                    <button class="acad-nav-item" data-route="ekskur">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                        Ekskur
                    </button>
                `;
            }
            if (showKaryaku) {
                navHtml += `
                    <button class="acad-nav-item" data-route="karyaku">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                        Karyaku (Portofolio)
                    </button>
                `;
            }
            if (showAgendaSekolah) {
                navHtml += `
                    <button class="acad-nav-item" data-route="agenda_sekolah">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/></svg>
                        Agenda Sekolah
                    </button>
                `;
            }
            if (showFotoSiswa) {
                navHtml += `
                    <button class="acad-nav-item" data-route="foto_siswa">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                        Foto Siswa
                    </button>
                `;
            }
            if (showDokumen) {
                navHtml += `
                    <button class="acad-nav-item" data-route="dokumen">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                        Kelola Perangkat
                    </button>
                `;
            }
            navHtml += `</div>`;
        }

        // 3. LAPORAN (Kehadiran, Ibadah & Annisa' — Laporan Jurnal & Piket sudah terintegrasi sebagai tab)
        const showLapKehadiran = canV('laporan_kehadiran');
        const showLapIbadah = canV('laporan_ibadah');
        const showLapAnnisa = canV('laporan_annisa');
        if (showLapKehadiran || showLapIbadah || showLapAnnisa) {
            navHtml += `<div class="acad-nav-group"><div class="acad-nav-label">Laporan</div>`;
            if (showLapKehadiran) {
                navHtml += `
                    <button class="acad-nav-item" data-route="laporan_kehadiran">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                        Laporan Kehadiran
                    </button>
                `;
            }
            if (showLapIbadah) {
                navHtml += `
                    <button class="acad-nav-item" data-route="laporan_ibadah">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/><path d="M9 12l2 2 4-4"/></svg>
                        Laporan Ibadah
                    </button>
                `;
            }
            if (showLapAnnisa) {
                navHtml += `
                    <button class="acad-nav-item" data-route="laporan_annisa">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="9" r="5"/><path d="M12 14v7"/><path d="M9 18h6"/></svg>
                        Laporan Annisa'
                    </button>
                `;
            }
            navHtml += `</div>`;
        }

        // 4. PENGATURAN MODUL (Role Access)
        if (canV('users')) {
            navHtml += `
                <div class="acad-nav-group">
                    <div class="acad-nav-label">Pengaturan Modul</div>
                    <button class="acad-nav-item" data-route="users">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        Akses Modul
                    </button>
                </div>
            `;
        }

        $('#sidebarNav').html(navHtml);

        // Click handler
        $('.acad-nav-item').on('click', function() {
            const route = $(this).data('route');
            Curriculum.navigate(route);
        });
    },

    toggleSidebar(show = null) {
        const $app = $('.curriculum-app');
        const $sidebar = $('#acadSidebar');
        const $overlay = $('#sidebarOverlay');

        // Desktop: toggle collapsible rail state & persist
        if (window.innerWidth > 991) {
            if (show === false) {
                // Route navigation on desktop should not force-collapse user's sidebar
                return;
            }
            const shouldCollapse = show === null ? !$app.hasClass('sidebar-collapsed') : !show;
            $app.toggleClass('sidebar-collapsed', shouldCollapse);
            localStorage.setItem('acad_sidebar_collapsed', shouldCollapse ? '1' : '0');
            return;
        }

        // Mobile: drawer overlay
        if (show === null) {
            $sidebar.toggleClass('show');
            $overlay.toggleClass('show');
        } else if (show) {
            $sidebar.addClass('show');
            $overlay.addClass('show');
        } else {
            $sidebar.removeClass('show');
            $overlay.removeClass('show');
        }
    },

    navigate(route, params = {}) {
        let hash = `#/${route}` + (Object.keys(params).length ? `?${$.param(params)}` : '');
        if (window.location.hash === hash) {
            this.loadRouteFromHash();
        } else {
            window.location.hash = hash;
        }
    },

    reloadCurrentPage() {
        this.loadRouteFromHash();
    },

    loadRouteFromHash() {
        const hash = window.location.hash || '';
        let route = 'dashboard';
        let params = {};
        
        if (hash) {
            const clean = hash.replace(/^#\/?/, '');
            const parts = clean.split('?');
            route = parts[0] || 'dashboard';
            const searchParams = new URLSearchParams(parts[1] || '');
            params = Object.fromEntries(searchParams.entries());
        }

        // Enforce route RBAC permission
        if (!this.canAccessRoute(route)) {
            const defaultRoute = this.getDefaultRoute();
            if (route !== defaultRoute) {
                this.navigate(defaultRoute);
                return;
            }
        }

        this.state.currentRoute = route;
        this.state.params = params;

        // Update active menu
        $('.acad-nav-item').removeClass('active');
        $(`.acad-nav-item[data-route="${route}"]`).addClass('active');

        this.toggleSidebar(false);
        this.renderPage(route, params);
    },

    renderPage(route, params) {
        const $content = $('#mainContent');
        const $title = $('#pageTitle');
        const $breadcrumb = $('#breadcrumb');

        $breadcrumb.empty();

        switch (route) {
            case 'dashboard':
                $title.text('Dashboard');
                this.setBreadcrumbs([]);
                this.renderDashboard($content);
                break;
            case 'dokumen':
                $title.text('Kelola Perangkat Pembelajaran');
                this.setBreadcrumbs([{ label: 'Akademik & Layanan' }, { label: 'Kelola Perangkat' }]);
                this.renderDokumen($content);
                break;
            case 'users':
                $title.text('Akses Modul');
                this.setBreadcrumbs([{ label: 'Pengaturan' }, { label: 'Akses Modul' }]);
                if (window.ModuleRBAC) {
                    ModuleRBAC.renderAccessPage($content);
                } else {
                    this.renderRoles($content);
                }
                break;
            case 'kelas':
                $title.text('Manajemen Kelas');
                this.setBreadcrumbs([{ label: 'Kelas' }]);
                this.renderKelas($content);
                break;
            case 'mapel':
                $title.text('Mata Pelajaran');
                this.setBreadcrumbs([{ label: 'Mata Pelajaran' }]);
                this.renderMapel($content);
                break;
            case 'sch_jam':
                $title.text('Data Jam Belajar (Sch)');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Jam Belajar' }]);
                this.renderSchJam($content);
                break;
            case 'sch_mapel':
                $title.text('Mata Pelajaran (Sch)');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Mata Pelajaran' }]);
                this.renderSchMapel($content);
                break;
            case 'sch_kelas':
                $title.text('Data Kelas (Sch)');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Data Kelas' }]);
                this.renderSchKelas($content);
                break;
            case 'sch_guru':
                $title.text('Data Guru (Sch)');
                this.setBreadcrumbs([{ label: 'Master' }, { label: 'Data Guru' }]);
                this.renderSchGuru($content);
                break;
            case 'sch_distribusi':
                $title.text('Distribusi Mengajar');
                this.setBreadcrumbs([{ label: 'Jadwal' }, { label: 'Distribusi Mengajar' }]);
                this.renderSchDistribusi($content);
                break;
            case 'sch_kesediaan':
                $title.text('Kesediaan Guru');
                this.setBreadcrumbs([{ label: 'Jadwal' }, { label: 'Kesediaan Guru' }]);
                this.renderSchKesediaan($content);
                break;
            case 'sch_jadwal':
                $title.text('Jadwal Pelajaran');
                this.setBreadcrumbs([{ label: 'Jadwal' }, { label: 'Generate Jadwal' }]);
                this.renderSchJadwal($content);
                break;
            case 'mengajar':
                $title.text(this.state.user.role === 'superadmin' ? 'Penugasan Mengajar' : 'Jadwal Mengajar Saya');
                this.setBreadcrumbs([{ label: 'Mengajar' }]);
                this.renderMengajar($content);
                break;
            case 'jurnal':
                $title.text('Jurnal Mengajar');
                this.setBreadcrumbs([{ label: 'Jurnal' }]);
                this.renderJurnal($content);
                break;
            case 'absensi':
                $title.text('Absensi Siswa');
                this.setBreadcrumbs([{ label: 'Absensi' }]);
                this.renderAbsensi($content);
                break;
            case 'absensi_guru':
                $title.text('Absensi PTK');
                this.setBreadcrumbs([{ label: 'Absensi PTK' }]);
                this.renderAbsensiGuru($content);
                break;
            case 'ketidakhadiran':
                $title.text('Ketidakhadiran Guru');
                this.setBreadcrumbs([{ label: 'Ketidakhadiran' }]);
                this.renderKetidakhadiran($content);
                break;
            case 'piket':
                $title.text('Piket Guru');
                this.setBreadcrumbs([{ label: 'Piket' }]);
                this.renderPiket($content);
                break;
            case 'buku_penghubung':
                $title.text('Buku Penghubung Siswa');
                this.setBreadcrumbs([{ label: 'Buku Penghubung' }]);
                this.renderBukuPenghubung($content);
                break;
            case 'ekskur':
                $title.text('Ekskur');
                this.setBreadcrumbs([{ label: 'Ekskur' }, { label: 'Pengembangan Diri dan Kemampuan' }]);
                this.renderEkskur($content);
                break;
            case 'karyaku':
                $title.text('Karyaku (Portofolio)');
                this.setBreadcrumbs([{ label: 'Akademik' }, { label: 'Karyaku' }]);
                this.renderKaryaku($content);
                break;
            case 'agenda_sekolah':
                $title.text('Agenda Sekolah');
                this.setBreadcrumbs([{ label: 'Akademik' }, { label: 'Agenda Sekolah' }]);
                this.renderAgendaSekolah($content);
                break;
            case 'foto_siswa':
                $title.text('Foto Siswa');
                this.setBreadcrumbs([{ label: 'Akademik & Layanan' }, { label: 'Foto Siswa' }]);
                this.renderFotoSiswa($content);
                break;
            case 'laporan_jurnal':
                $title.text('Jurnal Mengajar');
                this.setBreadcrumbs([{ label: 'Jurnal' }, { label: 'Laporan Jurnal' }]);
                this.state._jurnalInitialTab = 'laporan';
                this.renderJurnal($content);
                break;
            case 'laporan_kehadiran':
                $title.text('Laporan Kehadiran');
                this.setBreadcrumbs([{ label: 'Laporan Kehadiran' }]);
                this.renderLaporanKehadiran($content);
                break;
            case 'laporan_piket':
                $title.text('Piket Guru');
                this.setBreadcrumbs([{ label: 'Piket' }, { label: 'Rekapitulasi Piket' }]);
                this.state._piketInitialTab = 'rekap';
                this.renderPiket($content);
                break;
            case 'laporan_ibadah':
                $title.text('Laporan Ibadah');
                this.setBreadcrumbs([{ label: 'Laporan' }, { label: 'Laporan Ibadah' }]);
                this.renderLaporanIbadah($content);
                break;
            case 'laporan_annisa':
                $title.text("Laporan Annisa'");
                this.setBreadcrumbs([{ label: 'Laporan' }, { label: "Laporan Annisa'" }]);
                this.renderLaporanAnnisa($content);
                break;
            default:
                this.navigate(this.getDefaultRoute());
                return;
        }

        if (window.ModuleRBAC && route !== 'users') {
            ModuleRBAC.applyViewOnlyGuard($content, route);
        }
    },

    setBreadcrumbs(crumbs) {
        const $breadcrumb = $('#breadcrumb');
        const defaultRoute = this.getDefaultRoute();
        let html = `<a href="#/${defaultRoute}">E-Academic</a>`;
        
        crumbs.forEach(c => {
            html += ` <span class="sep">/</span> `;
            if (c.route) {
                const paramStr = c.params ? `?${$.param(c.params)}` : '';
                html += `<a href="#/${c.route}${paramStr}">${c.label}</a>`;
            } else {
                html += `<span class="current">${c.label}</span>`;
            }
        });

        $breadcrumb.html(html);
    },

    // ==================== DASHBOARD VIEW ====================
    _destroyDashChart(key) {
        if (this._dashCharts && this._dashCharts[key]) {
            try { this._dashCharts[key].destroy(); } catch (e) {}
            delete this._dashCharts[key];
        }
    },

    _renderDashBarList(rows, total, colorFn) {
        if (!rows || !rows.length) {
            return '<div style="text-align:center; padding:16px; color:#94a3b8; font-size:0.8rem;">Belum ada data tersedia.</div>';
        }
        const denom = Math.max(1, parseInt(total, 10) || 1);
        return rows.map(r => {
            const cnt = parseInt(r.total, 10) || 0;
            const pct = Math.round((cnt / denom) * 100);
            const barColor = typeof colorFn === 'function' ? colorFn(r) : '#4f46e5';
            const detailPtk = (r.pendidik !== undefined && r.tendik !== undefined)
                ? `<span style="color:#64748b; font-size:0.7rem;">(P:${r.pendidik} • TK:${r.tendik})</span>`
                : '';
            return `
                <div class="dash-bar-row">
                    <div class="dash-bar-meta">
                        <span style="font-weight:700; color:#1e293b;">${this.escapeHtml(r.label)} ${detailPtk}</span>
                        <span style="font-weight:700; color:#334155; white-space:nowrap;">${cnt} <span style="color:#94a3b8; font-weight:500;">(${pct}%)</span></span>
                    </div>
                    <div class="dash-bar-track">
                        <div class="dash-bar-fill" style="width:${pct}%; background:${barColor};"></div>
                    </div>
                </div>
            `;
        }).join('');
    },

    switchDashboardPtkTab(tabKey) {
        this._dashActivePtkTab = tabKey;
        $('.dash-ptk-tab').each((_, el) => {
            $(el).toggleClass('active', $(el).attr('data-ptk-tab') === tabKey);
        });
        $('.dash-ptk-panel').each((_, el) => {
            $(el).toggle($(el).attr('data-ptk-panel') === tabKey);
        });
        if (tabKey === 'overview' && this._lastPtkStats) {
            setTimeout(() => this._renderPtkKepegawaianChart(this._lastPtkStats), 40);
        } else if (tabKey === 'usia_tmt' && this._lastPtkStats) {
            setTimeout(() => this._renderPtkUmurChart(this._lastPtkStats), 40);
        }
    },

    _renderPtkKepegawaianChart(ptkStats) {
        const el = document.querySelector('#chartPtkKepegawaian');
        if (!window.ApexCharts || !el || !$(el).is(':visible')) return;
        this._destroyDashChart('ptkKep');
        const rows = (ptkStats?.per_kepegawaian || []).filter(r => r.total > 0 || ['GTT', 'GTY', 'PTT', 'PTY'].includes(r.label));
        if (!rows.length) return;
        const chart = new ApexCharts(el, {
            series: [
                { name: 'Pendidik (P)', data: rows.map(r => r.pendidik || 0) },
                { name: 'Tenaga Kependidikan (TK)', data: rows.map(r => r.tendik || 0) }
            ],
            chart: { type: 'bar', stacked: true, height: 220, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
            colors: ['#4f46e5', '#f59e0b'],
            plotOptions: { bar: { borderRadius: 5, columnWidth: '52%' } },
            dataLabels: { enabled: true, style: { fontSize: '11px' } },
            xaxis: { categories: rows.map(r => r.label) },
            yaxis: { labels: { formatter: v => Math.round(v) } },
            legend: { position: 'top', fontSize: '11px' }
        });
        this._dashCharts.ptkKep = chart;
        chart.render();
    },

    _renderPtkUmurChart(ptkStats) {
        const el = document.querySelector('#chartPtkUmur');
        if (!window.ApexCharts || !el || !$(el).is(':visible')) return;
        this._destroyDashChart('ptkUmur');
        const rows = ptkStats?.per_umur || [];
        if (!rows.length) return;
        const chart = new ApexCharts(el, {
            series: [{ name: 'Jumlah PTK', data: rows.map(r => r.total || 0) }],
            chart: { type: 'bar', height: 230, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
            colors: ['#0ea5e9'],
            plotOptions: { bar: { borderRadius: 5, columnWidth: '55%' } },
            dataLabels: { enabled: false },
            xaxis: { categories: rows.map(r => r.label.replace(' Tahun', ' th')), labels: { rotate: -25, style: { fontSize: '10px' } } },
            yaxis: { labels: { formatter: v => Math.round(v) } }
        });
        this._dashCharts.ptkUmur = chart;
        chart.render();
    },

    renderDashboard($container, opts = {}) {
        const todayStr = new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        this._dashCharts = this._dashCharts || {};

        if (!opts.silent && !opts.prefetchedRes) {
            $container.html(`
                <div class="dash-hero-banner skeleton-module" style="height: 160px; margin-bottom: 22px;"></div>
                <div class="dash-stats-grid">
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                    <div class="dash-stat-card skeleton-module" style="height: 120px;"></div>
                </div>
                <div class="dash-content-grid">
                    <div>
                        <div class="dash-card skeleton-module" style="height: 280px; margin-bottom: 20px;"></div>
                        <div class="dash-card skeleton-module" style="height: 280px;"></div>
                    </div>
                    <div>
                        <div class="dash-card skeleton-module" style="height: 240px; margin-bottom: 20px;"></div>
                        <div class="dash-card skeleton-module" style="height: 240px;"></div>
                    </div>
                </div>
            `);
        }

        const applyDashboardRes = res => {
            if (!res.success) {
                $container.html(`<div class="acad-empty" style="color:#ef4444;"><h3>Gagal Memuat Dashboard</h3><p>${this.escapeHtml(res.message || 'Terjadi kesalahan.')}</p></div>`);
                return;
            }

            const data = res.data;
            const summary = data.summary || {};
            const studentStats = data.student_stats || { total: 0, laki_laki: 0, perempuan: 0, belum_diisi_jk: 0, avg_umur: 0, per_kelas: [], per_umur: [] };
            const ptkStats = data.ptk_stats || { total_ptk: 0, total_pendidik: 0, total_tenaga_kependidikan: 0, total_belum_dipetakan: 0, per_jenis_kelamin: [], per_tupoksi: [], per_kepegawaian: [], per_sertifikasi: [], per_ijazah: [], per_umur: [], per_tmt_masa_kerja: [], per_tmt_tahun: [], pensiun: { tahun_berjalan: new Date().getFullYear(), tahun_berjalan_count: 0, h_min_6_count: 0, lewat_batas_count: 0, tanpa_tgl_lahir_count: 0, items: [] } };
            this._lastPtkStats = ptkStats;

            const recentJurnals = data.recent_jurnals || [];
            const recentBuku = data.recent_buku || [];
            const guruTidakHadir = data.guru_tidak_hadir || [];
            const piketToday = data.piket_today || [];
            const jadwalToday = data.jadwal_today || [];
            const isFallbackJadwal = data.is_fallback_jadwal || false;
            const topTeachers = data.top_teachers || [];
            const docByType = data.doc_by_type || [];
            const absensiGuru = summary.absensi_guru || { hadir: 0, sakit: 0, izin: 0, alpha: 0, terlambat: 0, total_recorded: 0 };
            const absensiSiswa = summary.absensi_siswa || { today: { hadir: 0, terlambat: 0, sakit: 0, izin: 0, alpha: 0, total: 0, rate: 100 }, month: { hadir: 0, terlambat: 0, total: 0, rate: 100 } };
            const docStats = summary.dokumen || { total: 0, pending: 0, approved: 0, rejected: 0 };
            const workload = summary.workload || { total_guru_mengajar: 0, total_all_jp: 0, avg_jp_per_guru: 0, max_jp: 0 };

            // Greeting based on time
            const hour = new Date().getHours();
            let greeting = 'Selamat Pagi';
            if (hour >= 11 && hour < 15) greeting = 'Selamat Siang';
            else if (hour >= 15 && hour < 18) greeting = 'Selamat Sore';
            else if (hour >= 18 || hour < 5) greeting = 'Selamat Malam';

            const userName = this.state.user ? this.state.user.nama_lengkap : 'Bapak/Ibu Guru';
            const schoolName = this.state.school ? this.state.school.nama : 'E-Portal';
            const activeYearText = data.academic_year?.tahun_ajaran 
                ? `${data.academic_year.tahun_ajaran} • Semester ${data.academic_year.semester}`
                : 'Tahun Ajaran Aktif';
            const currentDayTitle = isFallbackJadwal ? 'Jadwal Pembelajaran (Pratinjau)' : `Jadwal Pelajaran Hari Ini (${data.today_day_name || 'Aktif'})`;

            // 1. Jurnal Rows HTML
            let jurnalRowsHtml = '';
            if (recentJurnals.length > 0) {
                jurnalRowsHtml = recentJurnals.map(j => {
                    const initials = this.getInitials(j.guru_nama);
                    const jamText = j.jam_ke ? `Jam Ke-${this.escapeHtml(j.jam_ke)}` : 'Pagi';
                    const materiText = j.materi ? (j.materi.length > 70 ? j.materi.substring(0, 70) + '...' : j.materi) : '-';
                    return `
                        <div class="dash-feed-item">
                            <div class="dash-feed-avatar">${this.escapeHtml(initials)}</div>
                            <div class="dash-feed-content">
                                <div class="dash-feed-header">
                                    <div class="dash-feed-title">${this.escapeHtml(j.guru_nama)}</div>
                                    <span class="dash-feed-time">📅 ${this.escapeHtml(j.tanggal)}</span>
                                </div>
                                <div style="display:flex; gap:6px; align-items:center; margin-bottom:4px; flex-wrap:wrap;">
                                    <span class="badge badge-primary" style="font-size:0.75rem; padding:2px 8px;">${this.escapeHtml(j.nama_mapel)}</span>
                                    <span class="badge badge-info" style="font-size:0.75rem; padding:2px 8px;">Kelas ${this.escapeHtml(j.nama_kelas)}</span>
                                    <span class="badge badge-warning" style="font-size:0.75rem; padding:2px 8px;">${jamText}</span>
                                </div>
                                <div class="dash-feed-desc">📖 <strong>Materi:</strong> ${this.escapeHtml(materiText)}</div>
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                jurnalRowsHtml = `
                    <div style="text-align:center; padding:30px 16px; color:#94a3b8;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="40" height="40" style="opacity:0.4; margin-bottom:8px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        <p style="margin:0; font-size:0.88rem;">Belum ada jurnal mengajar yang dicatat hari ini.</p>
                        <button class="btn-acad btn-acad-sm btn-acad-primary" onclick="Curriculum.navigate('jurnal')" style="margin-top:12px;">+ Input Jurnal Baru</button>
                    </div>
                `;
            }

            // 2. Schedule List HTML
            let scheduleListHtml = '';
            if (jadwalToday.length > 0) {
                scheduleListHtml = `
                    <div class="dash-schedule-list">
                        ${jadwalToday.map(s => {
                            const jamLabel = s.nama_jam ? `Jam ${this.escapeHtml(s.nama_jam)}` : `Ke-${this.escapeHtml(s.jam_ke)}`;
                            return `
                                <div class="dash-schedule-item">
                                    <div class="dash-schedule-time">
                                        <span class="jam-pill">${jamLabel}</span>
                                        <span style="font-size:0.68rem; color:#94a3b8; margin-top:2px;">${this.escapeHtml(s.hari)}</span>
                                    </div>
                                    <div class="dash-schedule-body">
                                        <div class="dash-schedule-mapel">${this.escapeHtml(s.nama_mapel)}</div>
                                        <div class="dash-schedule-guru">
                                            <span>👨‍🏫</span> ${this.escapeHtml(s.guru_nama)}
                                        </div>
                                    </div>
                                    <div class="dash-schedule-kelas">
                                        <span class="badge badge-info" style="font-size:0.75rem; padding:4px 8px; font-weight:700;">
                                            ${this.escapeHtml(s.nama_kelas)}
                                        </span>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `;
            } else {
                scheduleListHtml = `
                    <div style="text-align:center; padding:30px 16px; color:#94a3b8;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="40" height="40" style="opacity:0.4; margin-bottom:8px;"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/></svg>
                        <p style="margin:0; font-size:0.88rem;">Tidak ada jadwal KBM yang aktif untuk hari ini.</p>
                        <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('sch_jadwal')" style="margin-top:10px;">Lihat Jadwal Keseluruhan</button>
                    </div>
                `;
            }

            // 3. Leaderboard Guru HTML
            let leaderboardHtml = '';
            if (topTeachers.length > 0) {
                const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
                const rankClasses = ['dash-rank-1', 'dash-rank-2', 'dash-rank-3', 'dash-rank-other', 'dash-rank-other'];
                leaderboardHtml = `
                    <div class="dash-leaderboard-list">
                        ${topTeachers.map((t, idx) => {
                            const medal = medals[idx] || (idx + 1);
                            const rankCls = rankClasses[idx] || 'dash-rank-other';
                            return `
                                <div class="dash-leaderboard-item">
                                    <div class="dash-rank-badge ${rankCls}">${medal}</div>
                                    <div class="dash-leader-info">
                                        <div class="dash-leader-name" title="${this.escapeHtml(t.nama_lengkap)}">${this.escapeHtml(t.nama_lengkap)}</div>
                                        <div class="dash-leader-meta">
                                            <span>📚 ${t.total_kelas_ajar || 0} Kelas</span>
                                            <span>•</span>
                                            <span>⏱️ ${t.total_jp || 0} JP</span>
                                        </div>
                                    </div>
                                    <div class="dash-leader-score">
                                        <strong>${t.total_jurnal || 0}</strong>
                                        <span>Jurnal</span>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `;
            } else {
                leaderboardHtml = `<div style="text-align:center; padding:20px; color:#94a3b8; font-size:0.85rem;">Belum ada data aktivitas guru.</div>`;
            }

            // 4. Perangkat By Type HTML
            let docMatrixHtml = '';
            if (docByType.length > 0) {
                docMatrixHtml = `
                    <div class="dash-doc-matrix">
                        ${docByType.map(d => {
                            const total = parseInt(d.total) || 1;
                            const approved = parseInt(d.approved) || 0;
                            const pending = parseInt(d.pending) || 0;
                            const rejected = parseInt(d.rejected) || 0;
                            const approvedPct = (approved / total) * 100;
                            const pendingPct = (pending / total) * 100;
                            const rejectedPct = (rejected / total) * 100;
                            return `
                                <div class="dash-doc-matrix-item">
                                    <div class="dash-doc-matrix-header">
                                        <div class="dash-doc-matrix-name">${this.escapeHtml(d.tipe_dokumen)}</div>
                                        <div class="dash-doc-matrix-count">${approved}/${total} Disetujui</div>
                                    </div>
                                    <div class="dash-doc-bar">
                                        <div class="dash-doc-bar-fill" style="width:${approvedPct}%; background:#22c55e;" title="Disetujui: ${approved}"></div>
                                        <div class="dash-doc-bar-fill" style="width:${pendingPct}%; background:#eab308;" title="Pending: ${pending}"></div>
                                        <div class="dash-doc-bar-fill" style="width:${rejectedPct}%; background:#ef4444;" title="Ditolak: ${rejected}"></div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `;
            } else {
                docMatrixHtml = `
                    <div style="background:#f8fafc; border-radius:10px; padding:14px; text-align:center; font-size:0.84rem; color:#64748b;">
                        Belum ada dokumen perangkat ajar terunggah.
                    </div>
                `;
            }

            // 5. Buku Penghubung Rows HTML
            let bukuRowsHtml = '';
            if (recentBuku.length > 0) {
                bukuRowsHtml = recentBuku.map(b => {
                    const badgeCls = b.warna_badge || 'badge-info';
                    const safeCatatan = b.catatan ? (b.catatan.length > 80 ? b.catatan.substring(0, 80) + '...' : b.catatan) : '-';
                    return `
                        <div class="dash-feed-item">
                            <div class="dash-feed-content">
                                <div class="dash-feed-header">
                                    <div style="display:flex; align-items:center; gap:6px;">
                                        <span class="badge ${badgeCls}" style="font-size:0.75rem; padding:3px 8px;">${this.escapeHtml(b.jenis)}</span>
                                        <strong style="font-size:0.88rem; color:#1e293b;">${this.escapeHtml(b.nama_siswa)}</strong>
                                        <span style="font-size:0.75rem; color:#64748b;">(${this.escapeHtml(b.nama_kelas || '-')})</span>
                                    </div>
                                    <span class="dash-feed-time">📅 ${this.escapeHtml(b.tanggal)}</span>
                                </div>
                                <div class="dash-feed-desc" style="margin-top:4px;">${this.escapeHtml(safeCatatan)}</div>
                                ${b.dicatat_nama ? `<div style="font-size:0.72rem; color:#94a3b8; margin-top:4px;">✍️ Dicatat oleh: <strong>${this.escapeHtml(b.dicatat_nama)}</strong></div>` : ''}
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                bukuRowsHtml = `
                    <div style="text-align:center; padding:30px 16px; color:#94a3b8;">
                        <p style="margin:0; font-size:0.88rem;">Belum ada catatan buku penghubung.</p>
                        <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('buku_penghubung')" style="margin-top:10px;">+ Buat Catatan Siswa</button>
                    </div>
                `;
            }

            // 6. Guru Tidak Hadir Status HTML
            let guruPresensiHtml = '';
            if (guruTidakHadir.length > 0) {
                const listTh = guruTidakHadir.map(g => {
                    const statusBadge = g.status === 'S' ? '<span class="badge badge-info">Sakit</span>' : (g.status === 'I' ? '<span class="badge badge-warning">Izin</span>' : '<span class="badge badge-danger">Alpha</span>');
                    return `
                        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 0; border-bottom:1px solid #f8fafc;">
                            <div>
                                <strong style="font-size:0.85rem; color:#1e293b;">${this.escapeHtml(g.guru_nama)}</strong>
                                ${g.keterangan ? `<div style="font-size:0.75rem; color:#64748b;">${this.escapeHtml(g.keterangan)}</div>` : ''}
                            </div>
                            <div>${statusBadge}</div>
                        </div>
                    `;
                }).join('');
                guruPresensiHtml = `
                    <div style="margin-top:10px;">
                        <div style="font-size:0.8rem; font-weight:700; color:#ef4444; margin-bottom:6px; display:flex; align-items:center; gap:4px;">
                            ⚠️ Guru Tidak Hadir Hari Ini (${guruTidakHadir.length}):
                        </div>
                        ${listTh}
                    </div>
                `;
            } else {
                guruPresensiHtml = `
                    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:12px; margin-top:12px; display:flex; align-items:center; gap:8px;">
                        <span style="font-size:1.2rem;">✅</span>
                        <div>
                            <div style="font-size:0.85rem; font-weight:700; color:#15803d;">Presensi Guru Terkendali</div>
                            <div style="font-size:0.75rem; color:#166534;">Tidak ada laporan ketidakhadiran guru hari ini.</div>
                        </div>
                    </div>
                `;
            }

            // 7. Piket Status HTML
            let piketSectionHtml = '';
            if (piketToday.length > 0) {
                const piketListHtml = piketToday.map(p => `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid #f8fafc; font-size:0.82rem;">
                        <div>
                            <strong>${this.escapeHtml(p.guru_piket_nama)}</strong>
                            <span style="color:#64748b;"> mengajar kelas ${this.escapeHtml(p.nama_kelas || '-')}</span>
                        </div>
                        ${p.guru_diganti_nama ? `<span style="color:#ef4444; font-size:0.75rem;">(Gantikan ${this.escapeHtml(p.guru_diganti_nama)})</span>` : ''}
                    </div>
                `).join('');
                piketSectionHtml = `
                    <div style="margin-top:14px; padding-top:12px; border-top:1px dashed #e2e8f0;">
                        <div style="font-size:0.8rem; font-weight:700; color:#6366f1; margin-bottom:6px;">
                            📅 Guru Piket Aktif Hari Ini:
                        </div>
                        ${piketListHtml}
                    </div>
                `;
            }

            // 8. Lateness HTML
            const latenessChartData = res.data.chart_terlambat || [];
            const latenessSiswa = res.data.siswa_terlambat_today || [];
            const latenessGuru = res.data.guru_terlambat_today || [];

            let latenessHtml = `
                <div class="dash-card fade-in">
                    <div class="dash-card-header">
                        <h3 class="dash-card-title">
                            <span style="font-size:1.1rem;">⏱️</span> Statistik Keterlambatan (7 Hari Terakhir)
                        </h3>
                    </div>
                    <div class="dash-card-body" style="padding:16px;">
                        <div id="chartKeterlambatan" style="height: 250px;"></div>
                        
                        <div style="margin-top:16px;">
                            <div style="font-weight:700; color:#475569; margin-bottom:10px; padding-bottom:6px; border-bottom:1px solid #e2e8f0;">Daftar Terlambat Hari Ini</div>
                            <div style="display:flex; gap:16px; flex-wrap:wrap;">
                                <div style="flex:1; min-width:200px; border:1px solid #f1f5f9; border-radius:10px; padding:12px; background:#f8fafc;">
                                    <div style="font-size:0.85rem; font-weight:700; color:#3b82f6; margin-bottom:8px;">👨‍🏫 Guru Terlambat (${latenessGuru.length})</div>
                                    ${latenessGuru.length ? latenessGuru.map(g => `
                                        <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px dashed #e2e8f0; font-size:0.8rem;">
                                            <span style="font-weight:600; color:#334155;">${this.escapeHtml(g.guru_nama)}</span>
                                            <span class="badge badge-warning" style="font-size:0.7rem;">${(g.waktu||'').split(' ')[1] || g.waktu}</span>
                                        </div>
                                    `).join('') : '<div style="font-size:0.8rem; color:#94a3b8;">Nihil</div>'}
                                </div>
                                <div style="flex:1; min-width:200px; border:1px solid #f1f5f9; border-radius:10px; padding:12px; background:#f8fafc;">
                                    <div style="font-size:0.85rem; font-weight:700; color:#10b981; margin-bottom:8px;">🎒 Siswa Terlambat (${latenessSiswa.length})</div>
                                    ${latenessSiswa.length ? latenessSiswa.map(s => `
                                        <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px dashed #e2e8f0; font-size:0.8rem;">
                                            <div><span style="font-weight:600; color:#334155;">${this.escapeHtml(s.nama_siswa)}</span> <span style="color:#64748b; font-size:0.75rem;">(${this.escapeHtml(s.nama_kelas)})</span></div>
                                            <span class="badge badge-warning" style="font-size:0.7rem;">${(s.waktu||'').split(' ')[1] || s.waktu}</span>
                                        </div>
                                    `).join('') : '<div style="font-size:0.8rem; color:#94a3b8;">Nihil</div>'}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            // 8.5. JUMLAH ROMBEL & SISWA PER TINGKAT (Sama dengan Dashboard Admin)
            const rombelData = data.rombel || { levels: [], summary: { total_rombel: 0, laki_laki: 0, perempuan: 0, belum_diisi_jk: 0, total: 0 } };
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
                                <td style="padding:6px 8px; font-weight:600; color:#1e293b;">${this.escapeHtml(c.nama_kelas)}</td>
                                <td style="padding:6px 8px; text-align:right; color:#1d4ed8; font-weight:600;">${c.laki_laki}</td>
                                <td style="padding:6px 8px; text-align:right; color:#be185d; font-weight:600;">${c.perempuan}</td>
                                <td style="padding:6px 8px; text-align:right; color:#0f172a; font-weight:700;">${c.total}</td>
                            </tr>
                        `).join('')
                        : `<tr><td colspan="4" style="padding:8px; text-align:center; color:#94a3b8; font-size:0.78rem;">Belum ada siswa di tingkat ini</td></tr>`;

                    return `
                        <div style="background:${pal.bg}; border:1px solid ${pal.border}; border-radius:12px; padding:16px 18px; display:flex; flex-direction:column; gap:12px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <strong style="font-size:1rem; color:#0f172a;">${this.escapeHtml(lvl.label)}</strong>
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
                                    <table class="no-pagination" data-no-paginate="true" style="width:100%; border-collapse:collapse; font-size:0.78rem;">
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

            const rombelSectionHtml = `
                <div class="dash-card fade-in" style="display:flex; flex-direction:column; gap:16px; padding:20px 24px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                        <h3 class="dash-card-title" style="margin:0; font-size:1.05rem; color:#0f172a; display:flex; align-items:center; gap:8px;">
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
            `;

            // 9. STATISTIK DATA MURID (Per Kelas + JK + Wali Kelas & Per Umur)
            const studentKelasRows = studentStats.per_kelas || [];
            const studentAgeRows = studentStats.per_umur || [];
            const studentKelasTableHtml = studentKelasRows.length ? `
                <div class="dash-table-scroll">
                    <table class="dash-clean-table">
                        <thead>
                            <tr>
                                <th>Kelas</th>
                                <th>Wali Kelas</th>
                                <th style="text-align:center;">L</th>
                                <th style="text-align:center;">P</th>
                                <th style="text-align:center;">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${studentKelasRows.map(k => `
                                <tr>
                                    <td><strong>${this.escapeHtml(k.nama_kelas)}</strong></td>
                                    <td style="color:${k.wali_kelas === 'Belum ditentukan' ? '#94a3b8' : '#1e293b'};">${this.escapeHtml(k.wali_kelas || 'Belum ditentukan')}</td>
                                    <td style="text-align:center;"><span class="badge badge-primary">${k.laki_laki || 0}</span></td>
                                    <td style="text-align:center;"><span class="badge badge-warning">${k.perempuan || 0}</span></td>
                                    <td style="text-align:center;"><strong>${k.total || 0}</strong>${k.belum_diisi > 0 ? `<div style="font-size:0.65rem;color:#ef4444;">(${k.belum_diisi} tanpa JK)</div>` : ''}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td colspan="2">Total (${studentKelasRows.length} Rombel)</td>
                                <td style="text-align:center;">${studentStats.laki_laki || 0}</td>
                                <td style="text-align:center;">${studentStats.perempuan || 0}</td>
                                <td style="text-align:center;">${studentStats.total || 0}</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            ` : '<div style="text-align:center; padding:24px; color:#94a3b8;">Belum ada data murid aktif.</div>';

            const studentAgeTableHtml = studentAgeRows.length ? `
                <div class="dash-table-scroll" style="max-height:190px; margin-top:10px;">
                    <table class="dash-clean-table">
                        <thead>
                            <tr>
                                <th>Umur</th>
                                <th style="text-align:center;">L</th>
                                <th style="text-align:center;">P</th>
                                <th style="text-align:center;">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${studentAgeRows.map(u => `
                                <tr>
                                    <td><strong>${this.escapeHtml(u.label)}</strong></td>
                                    <td style="text-align:center;">${u.laki_laki || 0}</td>
                                    <td style="text-align:center;">${u.perempuan || 0}</td>
                                    <td style="text-align:center;"><strong>${u.total || 0}</strong></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<div style="text-align:center; padding:16px; color:#94a3b8;">Belum ada data umur siswa.</div>';

            const studentStatsSectionHtml = `
                <div class="dash-card fade-in">
                    <div class="dash-card-header">
                        <h3 class="dash-card-title">
                            <span style="font-size:1.15rem;">🎓</span> Statistik Data Murid (Kelas, Wali Kelas, Jenis Kelamin &amp; Umur)
                        </h3>
                        <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('kelas')">
                            Kelola Kelas ➔
                        </button>
                    </div>
                    <div class="dash-card-body">
                        <div class="dash-mini-kpis">
                            <div class="dash-mini-kpi">
                                <div class="lbl">Total Murid Aktif</div>
                                <div class="val">${studentStats.total || 0}</div>
                                <div class="sub">${studentKelasRows.length} Kelas Terdata</div>
                            </div>
                            <div class="dash-mini-kpi" style="background:#eff6ff; border-color:#bfdbfe;">
                                <div class="lbl" style="color:#1d4ed8;">Laki-laki (L)</div>
                                <div class="val" style="color:#1d4ed8;">${studentStats.laki_laki || 0}</div>
                                <div class="sub">${studentStats.total > 0 ? Math.round((studentStats.laki_laki / studentStats.total) * 100) : 0}% dari murid</div>
                            </div>
                            <div class="dash-mini-kpi" style="background:#fdf2f8; border-color:#fbcfe8;">
                                <div class="lbl" style="color:#be185d;">Perempuan (P)</div>
                                <div class="val" style="color:#be185d;">${studentStats.perempuan || 0}</div>
                                <div class="sub">${studentStats.total > 0 ? Math.round((studentStats.perempuan / studentStats.total) * 100) : 0}% dari murid</div>
                            </div>
                            <div class="dash-mini-kpi">
                                <div class="lbl">Rata-rata Umur</div>
                                <div class="val">${studentStats.avg_umur || 0} <span style="font-size:0.85rem;font-weight:600;">Th</span></div>
                                <div class="sub">${studentStats.belum_diisi_jk > 0 ? `${studentStats.belum_diisi_jk} belum ada JK` : 'Data JK lengkap'}</div>
                            </div>
                        </div>
                        <div class="dash-split-2">
                            <div class="dash-subbox">
                                <div class="dash-subbox-title">
                                    <span>🏫 Jumlah Murid per Kelas &amp; Wali Kelas</span>
                                </div>
                                ${studentKelasTableHtml}
                            </div>
                            <div class="dash-subbox">
                                <div class="dash-subbox-title">
                                    <span>🎂 Sebaran Murid per Umur</span>
                                </div>
                                <div id="chartStudentAge" style="height:175px;"></div>
                                ${studentAgeTableHtml}
                            </div>
                        </div>
                    </div>
                </div>
            `;

            // 10. STATISTIK DATA GURU / PTK (Pendidik vs TK, JK, Tupoksi, Kepegawaian, Sertifikasi, Ijazah, Umur, TMT & Pensiun)
            const pensiunData = ptkStats.pensiun || { tahun_berjalan: new Date().getFullYear(), tahun_berjalan_count: 0, h_min_6_count: 0, lewat_batas_count: 0, tanpa_tgl_lahir_count: 0, items: [] };
            const pensiunItems = pensiunData.items || [];
            const activePtkTab = this._dashActivePtkTab || 'overview';
            const jkRows = ptkStats.per_jenis_kelamin || [];
            const jkL = jkRows.find(r => r.kode === 'L') || { total: 0, pendidik: 0, tendik: 0 };
            const jkP = jkRows.find(r => r.kode === 'P') || { total: 0, pendidik: 0, tendik: 0 };
            const pensiunBadgeCnt = (pensiunData.h_min_6_count || 0) + (pensiunData.tahun_berjalan_count || 0) + (pensiunData.lewat_batas_count || 0);

            const pensiunTableHtml = pensiunItems.length ? `
                <div class="dash-table-scroll">
                    <table class="dash-clean-table">
                        <thead>
                            <tr>
                                <th>Nama PTK</th>
                                <th>Kategori &amp; Tupoksi</th>
                                <th>Kepegawaian</th>
                                <th>Tgl Lahir (Usia)</th>
                                <th>Batas Pensiun</th>
                                <th>H-6 Bulan</th>
                                <th>Tgl Pensiun</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${pensiunItems.map(p => {
                                const badgeCls = p.status_kode === 'lewat_batas' ? 'badge-danger' : (p.status_kode === 'h_min_6' ? 'badge-warning' : (p.status_kode === 'tahun_berjalan' ? 'badge-primary' : 'badge-info'));
                                const katBadge = p.kategori_ptk === 'Pendidik' ? '<span class="badge badge-primary">P</span>' : (p.kategori_ptk === 'Tenaga Kependidikan' ? '<span class="badge badge-warning">TK</span>' : '<span class="badge badge-info">?</span>');
                                return `
                                    <tr>
                                        <td><strong>${this.escapeHtml(p.nama_lengkap)}</strong></td>
                                        <td>${katBadge} <span>${this.escapeHtml(p.tupoksi)}</span></td>
                                        <td><span class="badge badge-info">${this.escapeHtml(p.status_guru)}</span></td>
                                        <td>${this.escapeHtml(p.tgl_lahir)} <span style="color:#64748b;">(${p.usia_sekarang} th)</span></td>
                                        <td><strong>${p.batas_usia} th</strong><div style="font-size:0.68rem;color:#64748b;">${this.escapeHtml(p.aturan)}</div></td>
                                        <td>${this.escapeHtml(p.tgl_h_min_6)}</td>
                                        <td><strong>${this.escapeHtml(p.tgl_pensiun)}</strong></td>
                                        <td><span class="badge ${badgeCls}">${this.escapeHtml(p.status_label)}</span></td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            ` : `<div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:16px; text-align:center; color:#15803d; font-size:0.84rem;">✅ Tidak ada PTK yang memasuki masa pensiun pada tahun ${pensiunData.tahun_berjalan} maupun dalam rentang H-6 bulan saat ini.</div>`;

            const tupoksiTableHtml = (ptkStats.per_tupoksi || []).length ? `
                <div class="dash-table-scroll">
                    <table class="dash-clean-table">
                        <thead>
                            <tr>
                                <th>Tupoksi</th>
                                <th>Kategori PTK</th>
                                <th style="text-align:center;">L</th>
                                <th style="text-align:center;">P</th>
                                <th style="text-align:center;">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${(ptkStats.per_tupoksi || []).map(tp => {
                                const katCls = tp.kategori === 'Pendidik' ? 'badge-primary' : (tp.kategori === 'Tenaga Kependidikan' ? 'badge-warning' : 'badge-danger');
                                const katTxt = tp.kategori === 'Pendidik' ? 'P • Pendidik' : (tp.kategori === 'Tenaga Kependidikan' ? 'TK • Tendik' : 'Belum Dipetakan');
                                return `
                                    <tr>
                                        <td><strong>${this.escapeHtml(tp.label)}</strong></td>
                                        <td><span class="badge ${katCls}">${katTxt}</span></td>
                                        <td style="text-align:center;">${tp.laki_laki || 0}</td>
                                        <td style="text-align:center;">${tp.perempuan || 0}</td>
                                        <td style="text-align:center;"><strong>${tp.total || 0}</strong></td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<div style="text-align:center; padding:20px; color:#94a3b8;">Belum ada data tupoksi PTK.</div>';

            const ptkStatsSectionHtml = `
                <div class="dash-card fade-in" id="dashPtkSection">
                    <div class="dash-card-header">
                        <h3 class="dash-card-title">
                            <span style="font-size:1.15rem;">👨‍🏫</span> Statistik Data PTK (Pendidik &amp; Tenaga Kependidikan)
                        </h3>
                        <span class="badge ${pensiunData.h_min_6_count > 0 || pensiunData.lewat_batas_count > 0 ? 'badge-warning' : 'badge-primary'}" style="cursor:pointer;" onclick="Curriculum.switchDashboardPtkTab('pensiun')">
                            🔔 Pensiun ${pensiunData.tahun_berjalan}: ${pensiunData.tahun_berjalan_count || 0} • H-6 Bln: ${pensiunData.h_min_6_count || 0}
                        </span>
                    </div>
                    <div class="dash-card-body">
                        <div class="dash-mini-kpis">
                            <div class="dash-mini-kpi">
                                <div class="lbl">Total PTK Aktif</div>
                                <div class="val">${ptkStats.total_ptk || 0}</div>
                                <div class="sub">${ptkStats.total_belum_dipetakan > 0 ? `${ptkStats.total_belum_dipetakan} belum dipetakan` : 'Semua terpetakan P / TK'}</div>
                            </div>
                            <div class="dash-mini-kpi" style="background:#eef2ff; border-color:#c7d2fe;">
                                <div class="lbl" style="color:#4338ca;">P • Pendidik (Guru)</div>
                                <div class="val" style="color:#4338ca;">${ptkStats.total_pendidik || 0}</div>
                                <div class="sub">L: ${jkL.pendidik || 0} • P: ${jkP.pendidik || 0}</div>
                            </div>
                            <div class="dash-mini-kpi" style="background:#fffbeb; border-color:#fde68a;">
                                <div class="lbl" style="color:#b45309;">TK • Tenaga Kependidikan</div>
                                <div class="val" style="color:#b45309;">${ptkStats.total_tenaga_kependidikan || 0}</div>
                                <div class="sub">TU, IT, Pustakawan, Kebun, Satpam, Kebersihan</div>
                            </div>
                            <div class="dash-mini-kpi">
                                <div class="lbl">Jenis Kelamin PTK</div>
                                <div class="val" style="font-size:1.05rem;">L: ${jkL.total || 0} &nbsp;|&nbsp; P: ${jkP.total || 0}</div>
                                <div class="sub">${(jkRows.find(r => r.label === 'Belum Diisi')?.total || 0) > 0 ? `${jkRows.find(r => r.label === 'Belum Diisi').total} belum diisi JK` : 'Data JK lengkap'}</div>
                            </div>
                            <div class="dash-mini-kpi" style="background:${pensiunBadgeCnt > 0 ? '#fef2f2' : '#f0fdf4'}; border-color:${pensiunBadgeCnt > 0 ? '#fecaca' : '#bbf7d0'}; cursor:pointer;" onclick="Curriculum.switchDashboardPtkTab('pensiun')">
                                <div class="lbl" style="color:${pensiunBadgeCnt > 0 ? '#b91c1c' : '#15803d'};">Pensiun &amp; H-6 Bulan</div>
                                <div class="val" style="color:${pensiunBadgeCnt > 0 ? '#b91c1c' : '#15803d'};">${pensiunData.h_min_6_count || 0} <span style="font-size:0.8rem;font-weight:600;">H-6 Bln</span></div>
                                <div class="sub">Th ${pensiunData.tahun_berjalan}: ${pensiunData.tahun_berjalan_count || 0} • Lewat: ${pensiunData.lewat_batas_count || 0}</div>
                            </div>
                        </div>

                        <div class="dash-ptk-tabs">
                            <button type="button" class="dash-ptk-tab ${activePtkTab === 'overview' ? 'active' : ''}" data-ptk-tab="overview" onclick="Curriculum.switchDashboardPtkTab('overview')">📋 Kepegawaian, Sertifikasi &amp; Pendidikan</button>
                            <button type="button" class="dash-ptk-tab ${activePtkTab === 'tupoksi' ? 'active' : ''}" data-ptk-tab="tupoksi" onclick="Curriculum.switchDashboardPtkTab('tupoksi')">🧩 Tupoksi &amp; Gender (P / TK)</button>
                            <button type="button" class="dash-ptk-tab ${activePtkTab === 'usia_tmt' ? 'active' : ''}" data-ptk-tab="usia_tmt" onclick="Curriculum.switchDashboardPtkTab('usia_tmt')">⏳ Sebaran Umur &amp; TMT</button>
                            <button type="button" class="dash-ptk-tab ${activePtkTab === 'pensiun' ? 'active' : ''}" data-ptk-tab="pensiun" onclick="Curriculum.switchDashboardPtkTab('pensiun')">📅 Pensiun ${pensiunData.tahun_berjalan} &amp; H-6 Bulan ${pensiunBadgeCnt > 0 ? `<span class="badge badge-danger" style="padding:1px 6px;font-size:0.68rem;">${pensiunBadgeCnt}</span>` : ''}</button>
                        </div>

                        <!-- PANEL 1: KEPEGAWAIAN, SERTIFIKASI & IJAZAH -->
                        <div class="dash-ptk-panel" data-ptk-panel="overview" style="display:${activePtkTab === 'overview' ? 'block' : 'none'};">
                            <div class="dash-split-3">
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>🏷️ Jenis Kepegawaian (GTT/GTY/PTT/PTY)</span>
                                    </div>
                                    <div id="chartPtkKepegawaian" style="height:210px;"></div>
                                    <div style="margin-top:8px;">
                                        ${this._renderDashBarList(ptkStats.per_kepegawaian, ptkStats.total_ptk, r => (r.label === 'GTY' || r.label === 'GTT') ? '#4f46e5' : ((r.label === 'PTY' || r.label === 'PTT') ? '#d97706' : '#64748b'))}
                                    </div>
                                </div>
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>🏅 Status Sertifikasi</span>
                                    </div>
                                    ${this._renderDashBarList(ptkStats.per_sertifikasi, ptkStats.total_ptk, r => r.label.includes('Sudah') ? '#10b981' : '#f59e0b')}
                                    <hr style="border:none; border-top:1px dashed #cbd5e1; margin:14px 0;">
                                    <div class="dash-subbox-title">
                                        <span>⚤ Jenis Kelamin PTK</span>
                                    </div>
                                    ${this._renderDashBarList(ptkStats.per_jenis_kelamin, ptkStats.total_ptk, r => r.kode === 'L' ? '#2563eb' : (r.kode === 'P' ? '#ec4899' : '#94a3b8'))}
                                </div>
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>📜 Pendidikan Terakhir</span>
                                    </div>
                                    ${this._renderDashBarList(ptkStats.per_ijazah, ptkStats.total_ptk, () => '#7c3aed')}
                                </div>
                            </div>
                        </div>

                        <!-- PANEL 2: TUPOKSI & KATEGORI PTK -->
                        <div class="dash-ptk-panel" data-ptk-panel="tupoksi" style="display:${activePtkTab === 'tupoksi' ? 'block' : 'none'};">
                            <div class="dash-split-2">
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>🧩 Rincian PTK per Tupoksi (Pendidik vs Tenaga Kependidikan)</span>
                                    </div>
                                    ${tupoksiTableHtml}
                                </div>
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>📌 Pemetaan Kategori PTK</span>
                                    </div>
                                    ${this._renderDashBarList(ptkStats.per_kategori, ptkStats.total_ptk, r => r.kode === 'P' ? '#4f46e5' : (r.kode === 'TK' ? '#d97706' : '#ef4444'))}
                                    <div style="margin-top:14px; background:#ffffff; border:1px dashed #cbd5e1; border-radius:10px; padding:11px; font-size:0.76rem; color:#475569; line-height:1.5;">
                                        <strong>Acuan Pemetaan PTK:</strong><br>
                                        • <strong>P (Pendidik):</strong> Guru / Pengajar / Wali Kelas / Kepala Sekolah / Waka / Guru BK<br>
                                        • <strong>TK (Tenaga Kependidikan):</strong> TU, IT-Support, Pustakawan, Tukang Kebun, Satpam, Tenaga Kebersihan
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- PANEL 3: UMUR & TMT -->
                        <div class="dash-ptk-panel" data-ptk-panel="usia_tmt" style="display:${activePtkTab === 'usia_tmt' ? 'block' : 'none'};">
                            <div class="dash-split-2">
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>🎂 Sebaran Umur PTK</span>
                                    </div>
                                    <div id="chartPtkUmur" style="height:225px;"></div>
                                    <div style="margin-top:10px;">
                                        ${this._renderDashBarList((ptkStats.per_umur || []).filter(r => r.total > 0 || r.label === '58 - 59 Tahun' || r.label === '>= 60 Tahun'), ptkStats.total_ptk, () => '#0ea5e9')}
                                    </div>
                                </div>
                                <div class="dash-subbox">
                                    <div class="dash-subbox-title">
                                        <span>🗓️ Masa Kerja (TMT) &amp; Tahun Masuk TMT</span>
                                    </div>
                                    ${this._renderDashBarList(ptkStats.per_tmt_masa_kerja, ptkStats.total_ptk, () => '#059669')}
                                    <hr style="border:none; border-top:1px dashed #cbd5e1; margin:14px 0;">
                                    <div class="dash-subbox-title">
                                        <span>📆 Tahun TMT</span>
                                    </div>
                                    <div style="display:flex; flex-wrap:wrap; gap:6px;">
                                        ${(ptkStats.per_tmt_tahun || []).map(ty => `
                                            <span class="badge badge-info" style="font-size:0.75rem; padding:4px 9px;">${this.escapeHtml(ty.label)}: <strong>${ty.total}</strong></span>
                                        `).join('') || '<span style="font-size:0.8rem;color:#94a3b8;">Belum ada data TMT.</span>'}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- PANEL 4: MONITORING PENSIUN -->
                        <div class="dash-ptk-panel" data-ptk-panel="pensiun" style="display:${activePtkTab === 'pensiun' ? 'block' : 'none'};">
                            <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:11px 14px; margin-bottom:12px; font-size:0.78rem; color:#92400e; display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px;">
                                <span>⚖️ <strong>Ketentuan Batas Usia Pensiun:</strong> GTT / GTY = <strong>60 Tahun</strong> • PTT / PTY = <strong>58 Tahun</strong> (dihitung dari Tanggal Lahir, dipantau tahun berjalan ${pensiunData.tahun_berjalan} &amp; <strong>6 bulan sebelumnya</strong>).</span>
                                ${pensiunData.tanpa_tgl_lahir_count > 0 ? `<span style="color:#b91c1c;font-weight:700;">⚠️ ${pensiunData.tanpa_tgl_lahir_count} PTK belum mengisi Tgl Lahir</span>` : ''}
                            </div>
                            ${pensiunTableHtml}
                        </div>
                    </div>
                </div>
            `;

            // Main Dashboard HTML Assembly
            $container.html(`
                <!-- HERO BANNER -->
                <div class="dash-hero-banner fade-in">
                    <div class="dash-hero-top">
                        <div class="dash-hero-title">
                            <h2>${greeting}, ${this.escapeHtml(userName)}! 👋</h2>
                            <p>
                                <span>🏫 ${this.escapeHtml(schoolName)}</span>
                                <span>•</span>
                                <span>Pusat Manajemen Kurikulum &amp; Akademik</span>
                            </p>
                        </div>
                        <div class="dash-hero-badge">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            ${todayStr}
                        </div>
                    </div>
                    <div class="dash-hero-actions">
                        <button class="dash-action-pill" onclick="Curriculum.navigate('jurnal')">
                            ✍️ Input Jurnal Mengajar
                        </button>
                        <button class="dash-action-pill" onclick="Curriculum.navigate('absensi')">
                            📊 Rekap Absensi Siswa
                        </button>
                        <button class="dash-action-pill" onclick="Curriculum.navigate('buku_penghubung')">
                            📖 Catat Buku Penghubung
                        </button>
                        <button class="dash-action-pill" onclick="Curriculum.navigate('dokumen')">
                            📁 Verifikasi Perangkat (${docStats.pending || 0})
                        </button>
                    </div>
                </div>

                <!-- 8-CARD SUMMARY STATS KPI GRID -->
                <div class="dash-stats-grid">
                    <!-- 1. GURU / PTK -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.02s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#f5f3ff; color:#7c3aed;">👨‍🏫</div>
                            <span class="badge badge-primary" style="font-size:0.72rem;">Aktif</span>
                        </div>
                        <div class="dash-stat-num">${summary.total_ptk ?? summary.total_guru ?? 0}</div>
                        <div class="dash-stat-label">Total PTK Aktif</div>
                        <div class="dash-stat-footer">
                            <span>P (Guru): <strong>${summary.total_pendidik || 0}</strong> • TK (Tendik): <strong>${summary.total_tenaga_kependidikan || 0}</strong></span>
                        </div>
                    </div>

                    <!-- 2. KELAS / ROMBEL -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.05s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#eff6ff; color:#2563eb;">🏫</div>
                            <span class="badge badge-info" style="font-size:0.72rem;">Rombel</span>
                        </div>
                        <div class="dash-stat-num">${summary.total_kelas || 0}</div>
                        <div class="dash-stat-label">Rombongan Belajar</div>
                        <div class="dash-stat-footer">
                            <span>🎓 ${summary.total_siswa || 0} Siswa (L: ${studentStats.laki_laki || 0} • P: ${studentStats.perempuan || 0})</span>
                        </div>
                    </div>

                    <!-- 3. MATA PELAJARAN & BEBAN JAM -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.08s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#ecfdf5; color:#059669;">📚</div>
                            <span class="badge badge-success" style="font-size:0.72rem;">Kurikulum</span>
                        </div>
                        <div class="dash-stat-num">${summary.total_mapel || 0}</div>
                        <div class="dash-stat-label">Mata Pelajaran</div>
                        <div class="dash-stat-footer">
                            <span>⏱️ <strong>${summary.total_jp || 0} JP</strong> Alokasi Mingguan</span>
                        </div>
                    </div>

                    <!-- 4. JURNAL HARI INI -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.11s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#fdf2f8; color:#db2777;">📝</div>
                            <span class="badge badge-warning" style="font-size:0.72rem;">Hari Ini</span>
                        </div>
                        <div class="dash-stat-num" style="color:#db2777;">${summary.jurnal_today_count || 0}</div>
                        <div class="dash-stat-label">Jurnal Pembelajaran</div>
                        <div class="dash-stat-footer">
                            <span>📊 Kegiatan KBM tercatat</span>
                        </div>
                    </div>

                    <!-- 5. PRESENSI SISWA -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.14s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#f0fdf4; color:#16a34a;">🎒</div>
                            <span class="badge badge-success" style="font-size:0.72rem;">${absensiSiswa.month.rate}% Kehadiran</span>
                        </div>
                        <div class="dash-stat-num" style="color:#16a34a;">${(absensiSiswa.today.hadir || 0) + (absensiSiswa.today.terlambat || 0)}</div>
                        <div class="dash-stat-label">Siswa Masuk Hari Ini</div>
                        <div class="dash-stat-footer">
                            <span>H:${absensiSiswa.today.hadir} • T:${absensiSiswa.today.terlambat || 0} • S:${absensiSiswa.today.sakit} • I:${absensiSiswa.today.izin} • A:${absensiSiswa.today.alpha}</span>
                        </div>
                    </div>

                    <!-- 6. PRESENSI GURU / PTK -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.17s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#fef3c7; color:#d97706;">👔</div>
                            <span class="badge ${absensiGuru.sakit + absensiGuru.izin + absensiGuru.alpha > 0 ? 'badge-danger' : 'badge-success'}" style="font-size:0.72rem;">
                                ${absensiGuru.sakit + absensiGuru.izin + absensiGuru.alpha > 0 ? `${absensiGuru.sakit + absensiGuru.izin + absensiGuru.alpha} Berhalangan` : 'Terkendali'}
                            </span>
                        </div>
                        <div class="dash-stat-num">${(absensiGuru.hadir || 0) + (absensiGuru.terlambat || 0)}</div>
                        <div class="dash-stat-label">PTK Masuk Hari Ini</div>
                        <div class="dash-stat-footer">
                            <span>H:${absensiGuru.hadir || 0} • T:${absensiGuru.terlambat || 0} • S:${absensiGuru.sakit || 0} • I:${absensiGuru.izin || 0} • A:${absensiGuru.alpha || 0}</span>
                        </div>
                    </div>

                    <!-- 7. RATA-RATA BEBAN MENGAJAR -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.20s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#f0f9ff; color:#0284c7;">⚖️</div>
                            <span class="badge badge-info" style="font-size:0.72rem;">Rata-Rata</span>
                        </div>
                        <div class="dash-stat-num" style="color:#0284c7;">${workload.avg_jp_per_guru || 0} <span style="font-size:1rem; font-weight:600;">JP</span></div>
                        <div class="dash-stat-label">Rata Beban per Guru</div>
                        <div class="dash-stat-footer">
                            <span>Maks: ${workload.max_jp || 0} JP • ${workload.total_guru_mengajar || 0} Pengajar</span>
                        </div>
                    </div>

                    <!-- 8. PERANGKAT AJAR DOKUMEN -->
                    <div class="dash-stat-card fade-in" style="animation-delay:0.23s;">
                        <div class="dash-stat-header">
                            <div class="dash-stat-icon" style="background:#e0e7ff; color:#4f46e5;">📁</div>
                            <span class="badge ${docStats.pending > 0 ? 'badge-warning' : 'badge-success'}" style="font-size:0.72rem;">
                                ${docStats.pending > 0 ? `${docStats.pending} Menunggu` : 'Tersinkron'}
                            </span>
                        </div>
                        <div class="dash-stat-num">${docStats.total || 0}</div>
                        <div class="dash-stat-label">Dokumen Perangkat</div>
                        <div class="dash-stat-footer">
                            <span>✅ ${docStats.approved || 0} Disetujui (${docStats.total > 0 ? Math.round((docStats.approved / docStats.total) * 100) : 0}%)</span>
                        </div>
                    </div>
                </div>

                <!-- STATISTIK DEMOGRAFI MURID & PTK (PENDIDIK / TENAGA KEPENDIDIKAN) -->
                <div class="dash-section-stack">
                    ${rombelSectionHtml}
                    ${studentStatsSectionHtml}
                    ${ptkStatsSectionHtml}
                </div>

                <!-- MAIN TWO-COLUMN CONTENT GRID -->
                <div class="dash-content-grid">
                    <!-- LEFT COLUMN (PRIMARY FEEDS & SCHEDULE) -->
                    <div>
                        ${latenessHtml}
                        <!-- JADWAL KBM HARI INI -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">📅</span> ${this.escapeHtml(currentDayTitle)}
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('sch_jadwal')">
                                    Lihat Jadwal ➔
                                </button>
                            </div>
                            <div class="dash-card-body" style="padding:14px 20px;">
                                ${scheduleListHtml}
                            </div>
                        </div>

                        <!-- JURNAL MENGAJAR TERKINI -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">📝</span> Jurnal Pembelajaran Guru Terkini
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('jurnal')">
                                    Lihat Semua ➔
                                </button>
                            </div>
                            <div class="dash-card-body" style="padding:14px 20px;">
                                ${jurnalRowsHtml}
                            </div>
                        </div>

                        <!-- BUKU PENGHUBUNG & BK -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">📖</span> Catatan Buku Penghubung &amp; BK
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('buku_penghubung')">
                                    Buka Menu ➔
                                </button>
                            </div>
                            <div class="dash-card-body" style="padding:14px 20px;">
                                ${bukuRowsHtml}
                            </div>
                        </div>
                    </div>

                    <!-- RIGHT COLUMN (WIDGETS, LEADERBOARD & METRICS) -->
                    <div>
                        <!-- PINTASAN AKSES CEPAT -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">⚡</span> Pintasan Modul Kurikulum
                                </h3>
                            </div>
                            <div class="dash-card-body">
                                <div class="dash-nav-grid">
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('sch_jadwal')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                        Jadwal KBM
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('jurnal')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                                        Jurnal KBM
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('absensi')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                                        Absen Siswa
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('absensi_guru')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                                        Absen PTK
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('dokumen')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                                        Perangkat Ajar
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('buku_penghubung')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
                                        Penghubung
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('piket')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                                        Piket Guru
                                    </a>
                                    <a class="dash-nav-tile" onclick="Curriculum.navigate('laporan_jurnal')">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>
                                        Rekap Laporan
                                    </a>
                                </div>
                            </div>
                        </div>

                        <!-- TOP LEADERBOARD GURU KBM -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">🏆</span> Guru Teraktif Input Jurnal KBM
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('laporan_jurnal')">
                                    Rekap ➔
                                </button>
                            </div>
                            <div class="dash-card-body">
                                ${leaderboardHtml}
                            </div>
                        </div>

                        <!-- TINGKAT PRESENSI SISWA -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">🎒</span> Tingkat Presensi Siswa
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('absensi')">
                                    Absensi ➔
                                </button>
                            </div>
                            <div class="dash-card-body">
                                <div class="dash-attend-box">
                                    <div class="dash-attend-rate">${absensiSiswa.month.rate}%</div>
                                    <div class="dash-attend-label">Rata-rata Tingkat Kehadiran Siswa Bulan Ini</div>
                                </div>
                                <div class="dash-attend-pills">
                                    <div class="dash-attend-pill-item">
                                        <div class="val" style="color:#16a34a;">${absensiSiswa.today.hadir || 0}</div>
                                        <div class="lbl">Hadir</div>
                                    </div>
                                    <div class="dash-attend-pill-item">
                                        <div class="val" style="color:#2563eb;">${absensiSiswa.today.sakit || 0}</div>
                                        <div class="lbl">Sakit</div>
                                    </div>
                                    <div class="dash-attend-pill-item">
                                        <div class="val" style="color:#d97706;">${absensiSiswa.today.izin || 0}</div>
                                        <div class="lbl">Izin</div>
                                    </div>
                                    <div class="dash-attend-pill-item">
                                        <div class="val" style="color:#dc2626;">${absensiSiswa.today.alpha || 0}</div>
                                        <div class="lbl">Alpha</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- STATUS PRESENSI & PIKET GURU HARI INI -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">👔</span> Presensi &amp; Piket Hari Ini
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('absensi_guru')">
                                    Presensi ➔
                                </button>
                            </div>
                            <div class="dash-card-body">
                                <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; text-align:center;">
                                    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:10px 6px;">
                                        <div style="font-size:1.25rem; font-weight:800; color:#15803d;">${absensiGuru.hadir || 0}</div>
                                        <div style="font-size:0.72rem; color:#166534; font-weight:600;">Hadir</div>
                                    </div>
                                    <div style="background:#fff7ed; border:1px solid #fed7aa; border-radius:10px; padding:10px 6px;">
                                        <div style="font-size:1.25rem; font-weight:800; color:#c2410c;">${absensiGuru.terlambat || 0}</div>
                                        <div style="font-size:0.72rem; color:#9a3412; font-weight:600;">Terlambat</div>
                                    </div>
                                    <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:10px; padding:10px 6px;">
                                        <div style="font-size:1.25rem; font-weight:800; color:#1d4ed8;">${absensiGuru.sakit || 0}</div>
                                        <div style="font-size:0.72rem; color:#1e40af; font-weight:600;">Sakit</div>
                                    </div>
                                    <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px 6px;">
                                        <div style="font-size:1.25rem; font-weight:800; color:#b45309;">${(absensiGuru.izin || 0) + (absensiGuru.alpha || 0)}</div>
                                        <div style="font-size:0.72rem; color:#92400e; font-weight:600;">Izin / A</div>
                                    </div>
                                </div>
                                ${guruPresensiHtml}
                                ${piketSectionHtml}
                            </div>
                        </div>

                        <!-- MATRIKS KELENGKAPAN PERANGKAT AJAR GURU -->
                        <div class="dash-card fade-in">
                            <div class="dash-card-header">
                                <h3 class="dash-card-title">
                                    <span style="font-size:1.1rem;">📁</span> Kelengkapan Perangkat Ajar
                                </h3>
                                <button class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.navigate('dokumen')">
                                    Verifikasi ➔
                                </button>
                            </div>
                            <div class="dash-card-body">
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                                    <span style="font-size:0.85rem; color:#64748b;">Total Dokumen Masuk:</span>
                                    <strong style="font-size:1rem; color:#1e293b;">${docStats.total || 0} Berkas</strong>
                                </div>
                                <div style="height:10px; background:#f1f5f9; border-radius:6px; overflow:hidden; display:flex; margin-bottom:14px;">
                                    <div style="width:${docStats.total > 0 ? (docStats.approved / docStats.total * 100) : 0}%; background:#22c55e;" title="Disetujui: ${docStats.approved}"></div>
                                    <div style="width:${docStats.total > 0 ? (docStats.pending / docStats.total * 100) : 0}%; background:#eab308;" title="Menunggu: ${docStats.pending}"></div>
                                    <div style="width:${docStats.total > 0 ? (docStats.rejected / docStats.total * 100) : 0}%; background:#ef4444;" title="Ditolak: ${docStats.rejected}"></div>
                                </div>
                                <div style="display:flex; justify-content:space-between; font-size:0.78rem; margin-bottom:14px;">
                                    <span style="color:#15803d; font-weight:600;">🟢 ${docStats.approved || 0} Disetujui</span>
                                    <span style="color:#a16207; font-weight:600;">🟡 ${docStats.pending || 0} Menunggu</span>
                                    <span style="color:#b91c1c; font-weight:600;">🔴 ${docStats.rejected || 0} Ditolak</span>
                                </div>
                                ${docMatrixHtml}
                            </div>
                        </div>

                        <!-- INFORMASI TAHUN AJARAN -->
                        <div class="dash-card fade-in" style="background:#f8fafc; border:1px solid #e2e8f0;">
                            <div class="dash-card-body" style="padding:16px;">
                                <div style="display:flex; align-items:center; gap:10px;">
                                    <div style="width:36px; height:36px; border-radius:10px; background:#ede9fe; color:#7c3aed; display:flex; align-items:center; justify-content:center; font-size:1.1rem; flex-shrink:0;">
                                        🎓
                                    </div>
                                    <div>
                                        <div style="font-size:0.78rem; color:#64748b; font-weight:600;">PERIODE AKADEMIK AKTIF</div>
                                        <div style="font-size:0.92rem; font-weight:700; color:#1e293b;">${this.escapeHtml(activeYearText)}</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `);

            // Initialize ApexCharts
            setTimeout(() => {
                // 1. Grafik Sebaran Umur Murid
                const stuAgeEl = document.querySelector('#chartStudentAge');
                if (window.ApexCharts && stuAgeEl && studentAgeRows.length) {
                    this._destroyDashChart('stuAge');
                    const stuChart = new ApexCharts(stuAgeEl, {
                        series: [
                            { name: 'Laki-laki', data: studentAgeRows.map(u => u.laki_laki || 0) },
                            { name: 'Perempuan', data: studentAgeRows.map(u => u.perempuan || 0) }
                        ],
                        chart: { type: 'bar', stacked: true, height: 175, toolbar: { show: false }, fontFamily: 'Inter, sans-serif' },
                        colors: ['#2563eb', '#ec4899'],
                        plotOptions: { bar: { borderRadius: 4, columnWidth: '52%' } },
                        dataLabels: { enabled: false },
                        xaxis: { categories: studentAgeRows.map(u => u.umur !== null ? `${u.umur} th` : 'N/A'), style: { fontSize: '10px' } },
                        yaxis: { labels: { formatter: v => Math.round(v) } },
                        legend: { position: 'top', fontSize: '11px' }
                    });
                    this._dashCharts.stuAge = stuChart;
                    stuChart.render();
                }

                // 2. Grafik PTK aktif pada tab yang terbuka
                if (activePtkTab === 'overview') {
                    this._renderPtkKepegawaianChart(ptkStats);
                } else if (activePtkTab === 'usia_tmt') {
                    this._renderPtkUmurChart(ptkStats);
                }

                // 3. Grafik Keterlambatan 7 Hari Terakhir
                const chartEl = document.querySelector('#chartKeterlambatan');
                if (window.ApexCharts && chartEl) {
                    this._destroyDashChart('lateness');
                    const categories = latenessChartData.map(d => {
                        const parts = String(d.tanggal || '').split('-');
                        return parts.length === 3 ? (parseInt(parts[2], 10) + '/' + parseInt(parts[1], 10)) : d.tanggal;
                    });
                    const siswaData = latenessChartData.map(d => d.siswa);
                    const guruData = latenessChartData.map(d => d.guru);

                    const options = {
                        series: [{
                            name: 'Siswa Terlambat',
                            data: siswaData
                        }, {
                            name: 'Guru Terlambat',
                            data: guruData
                        }],
                        chart: {
                            type: 'bar',
                            height: 250,
                            toolbar: { show: false },
                            fontFamily: 'Inter, sans-serif'
                        },
                        colors: ['#10b981', '#3b82f6'],
                        plotOptions: {
                            bar: {
                                horizontal: false,
                                columnWidth: '55%',
                                endingShape: 'rounded',
                                borderRadius: 4
                            },
                        },
                        dataLabels: {
                            enabled: false
                        },
                        stroke: {
                            show: true,
                            width: 2,
                            colors: ['transparent']
                        },
                        xaxis: {
                            categories: categories,
                        },
                        yaxis: {
                            title: {
                                text: 'Jumlah Terlambat'
                            },
                            labels: { formatter: v => Math.round(v) }
                        },
                        fill: {
                            opacity: 1
                        },
                        tooltip: {
                            y: {
                                formatter: function (val) {
                                    return val + " orang";
                                }
                            }
                        }
                    };

                    const chart = new ApexCharts(chartEl, options);
                    this._dashCharts.lateness = chart;
                    chart.render();
                }
            }, 100);
        };

        if (opts.prefetchedRes) {
            applyDashboardRes(opts.prefetchedRes);
        } else {
            this.api('dashboard.php?action=stats').done(applyDashboardRes);
        }
    },

    // ==================== KELAS VIEW ====================
    renderKelas($container) {
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header">
                    <div>
                        <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg> Daftar Rombongan Belajar (Kelas)</h3>
                        <p class="acad-subtitle">Kelola pembagian kelas, tingkat pendidikan, beserta guru wali kelas.</p>
                    </div>
                    <div class="acad-toolbar">
                        <button class="btn-acad btn-acad-danger" id="btnBulkDeleteKelas" style="display: none; margin-right: 8px;" onclick="Curriculum.bulkDeleteKelas()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            Hapus Terpilih
                        </button>
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.importKelas()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Tarik Data Kelas
                        </button>
                    </div>
                </div>
                <div class="acad-card-body" id="kelasTableWrapper">
                    <div class="skeleton-module" style="height:250px;"></div>
                </div>
            </div>
        `);

        this.loadKelasTable();
    },

    loadKelasTable() {
        this.api('kelas.php?action=list').done(res => {
            if (!res.success || !res.data.length) {
                $('#kelasTableWrapper').html(`
                    <div class="acad-empty">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 8v8M8 12h8"/></svg>
                        <h3>Belum Ada Data Kelas</h3>
                        <p>Klik tombol Tarik Data Kelas untuk menyalin data kelas dari E-Portal Utama.</p>
                    </div>
                `);
                return;
            }

            const rows = res.data.map((k, idx) => `
                <tr class="fade-in" style="animation-delay:${idx*0.04}s">
                    <td style="width: 40px; text-align: center;"><input type="checkbox" class="kelas-checkbox" value="${k.id}" onchange="Curriculum.toggleBulkDeleteKelas()"></td>
                    <td><strong>${this.escapeHtml(k.nama_kelas)}</strong></td>
                    <td>Tingkat ${k.tingkat}</td>
                    <td>${k.wali_nama ? `<strong>${this.escapeHtml(k.wali_nama)}</strong>` : '<span style="color:var(--acad-text-muted)">Belum ditentukan</span>'}</td>
                    <td>
                        <div style="display:flex; gap:8px;">
                            <button class="btn-icon" title="Edit" onclick="Curriculum.showKelasForm(${k.id})">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                            </button>
                            <button class="btn-icon danger" title="Hapus" onclick="Curriculum.deleteKelas(${k.id}, '${this.escapeHtml(k.nama_kelas)}')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('');

            $('#kelasTableWrapper').html(`
                <div class="data-table-wrapper">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllKelas" onchange="$('.kelas-checkbox').prop('checked', this.checked); Curriculum.toggleBulkDeleteKelas();"></th>
                                <th>Nama Kelas</th>
                                <th>Tingkat</th>
                                <th>Wali Kelas</th>
                                <th style="width:100px;">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows}
                        </tbody>
                    </table>
                </div>
            `);
        });
    },

    importKelas() {
        EModal.confirm({
            title: 'Tarik Data Kelas',
            message: 'Tarik semua data kelas dari data Siswa E-Portal ke E-Academic? Kelas yang sudah ada tidak akan terhapus, hanya kelas baru yang ditambahkan.',
            type: 'info',
            confirmText: 'Ya, Tarik Data',
            onConfirm: () => {
                const l = EModal.loading('Menarik data kelas...');
                this.api('kelas.php?action=import', { method: 'POST' }).done(res => {
                    EModal.close(l);
                    EModal.toast({ title: 'Berhasil', message: res.message, type: 'success' });
                    this.loadKelasTable();
                }).fail(xhr => {
                    EModal.close(l);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error.' });
                });
            }
        });
    },

    showKelasForm(id = null) {
        const isEdit = id !== null;
        
        this.api('kelas.php?action=teachers').done(resTeachers => {
            if (!resTeachers.success) return;
            const teachers = resTeachers.data;
            
            if (isEdit) {
                this.api(`kelas.php?action=get&id=${id}`).done(res => {
                    if (!res.success) return;
                    this.renderKelasFormModal(res.data, teachers);
                });
            } else {
                this.renderKelasFormModal(null, teachers);
            }
        });
    },

    renderKelasFormModal(data, teachers) {
        const d = data || {};
        
        const teacherOptions = teachers.map(t => 
            `<option value="${t.id}" ${d.wali_id == t.id ? 'selected' : ''}>${this.escapeHtml(t.nama_lengkap)} (${this.escapeHtml(t.username)})</option>`
        ).join('');

        EModal.form({
            title: 'Set Wali Kelas',
            size: 'md',
            form: `
                <div class="form-group-acad">
                    <label class="form-label-acad">Nama Kelas / Rombel</label>
                    <input class="form-input-acad" id="formKelasNama" value="${this.escapeHtml(d.nama_kelas || '')}" disabled>
                </div>
                <div class="form-group-acad">
                    <label class="form-label-acad">Tingkat Pendidikan</label>
                    <select class="form-select-acad" id="formKelasTingkat" disabled>
                        <option value="">Pilih Tingkat...</option>
                        <option value="10" ${d.tingkat == 10 ? 'selected' : ''}>Tingkat 10</option>
                        <option value="11" ${d.tingkat == 11 ? 'selected' : ''}>Tingkat 11</option>
                        <option value="12" ${d.tingkat == 12 ? 'selected' : ''}>Tingkat 12</option>
                    </select>
                </div>
                <div class="form-group-acad">
                    <label class="form-label-acad">Guru Wali Kelas</label>
                    <select class="form-select-acad" id="formKelasWali">
                        <option value="">Tanpa Wali Kelas / Tentukan Nanti...</option>
                        ${teacherOptions}
                    </select>
                </div>
            `,
            confirmText: 'Simpan Perubahan',
            onConfirm: () => {
                const data = {
                    id: d.id,
                    nama_kelas: d.nama_kelas,
                    tingkat: parseInt(d.tingkat, 10),
                    wali_id: $('#formKelasWali').val() || null
                };

                this.api('kelas.php?action=update', {
                    method: 'POST',
                    data: data
                }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    this.loadKelasTable();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal memproses data.' });
                });

                return false;
            }
        });
    },

    deleteKelas(id, name) {
        EModal.confirm({
            title: 'Hapus Kelas',
            message: `Apakah Anda yakin ingin menghapus kelas <strong>${name}</strong>? Tindakan ini juga akan menghapus data penugasan mengajar yang terkait.`,
            type: 'danger',
            confirmText: 'Hapus',
            onConfirm: () => {
                this.api('kelas.php?action=delete', {
                    method: 'POST',
                    data: { id }
                }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message });
                    this.loadKelasTable();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus kelas.' });
                });
            }
        });
    },

    toggleBulkDeleteKelas() {
        const checked = $('.kelas-checkbox:checked').length;
        if (checked > 0) {
            $('#btnBulkDeleteKelas').show();
            $('#btnBulkDeleteKelas').html(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Hapus Terpilih (${checked})`);
        } else {
            $('#btnBulkDeleteKelas').hide();
        }
        
        const total = $('.kelas-checkbox').length;
        $('#selectAllKelas').prop('checked', total > 0 && checked === total);
    },

    bulkDeleteKelas() {
        const ids = [];
        $('.kelas-checkbox:checked').each(function() {
            ids.push($(this).val());
        });

        if (ids.length === 0) return;

        EModal.confirm({
            title: 'Hapus Kelas Massal',
            message: `Yakin ingin menghapus <strong>${ids.length}</strong> kelas yang dipilih? Semua data penugasan terkait juga akan terhapus.`,
            type: 'danger',
            confirmText: 'Ya, Hapus Semua',
            onConfirm: () => {
                const l = EModal.loading('Menghapus kelas...');
                this.api('kelas.php?action=delete', { method: 'POST', data: { ids } }).done(res => {
                    EModal.close(l);
                    EModal.toast({ title: 'Terhapus!', message: res.message, type: 'success' });
                    $('#btnBulkDeleteKelas').hide();
                    this.loadKelasTable();
                }).fail(xhr => {
                    EModal.close(l);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error.' });
                });
            }
        });
    },

    // ==================== MAPEL VIEW ====================
    renderMapel($container) {
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header">
                    <div>
                        <h3><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg> Mata Pelajaran Kurikulum</h3>
                        <p class="acad-subtitle">Kelola daftar mata pelajaran kurikulum sekolah.</p>
                    </div>
                    <div class="acad-toolbar">
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.showMapelForm()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Mapel
                        </button>
                    </div>
                </div>
                <div class="acad-card-body" id="mapelTableWrapper">
                    <div class="skeleton-module" style="height:250px;"></div>
                </div>
            </div>
        `);
        this.loadMapelTable();
    },

    loadMapelTable() {
        this.api('mapel.php?action=list').done(res => {
            if (!res.success || !res.data.length) {
                $('#mapelTableWrapper').html(`<div class="acad-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg><h3>Belum Ada Data Mata Pelajaran</h3><p>Tambahkan mata pelajaran baru.</p></div>`);
                return;
            }
            const rows = res.data.map((m, idx) => `
                <tr class="fade-in" style="animation-delay:${idx*0.04}s">
                    <td><code>${this.escapeHtml(m.kode_mapel)}</code></td>
                    <td><strong>${this.escapeHtml(m.nama_mapel)}</strong></td>
                    <td><span class="badge badge-info">${this.escapeHtml(m.kelompok)}</span></td>
                    <td><strong style="color:var(--acad-primary)">${m.kkm}</strong></td>
                    <td><span class="badge ${m.status == 1 ? 'badge-success' : 'badge-danger'}">${m.status == 1 ? 'Aktif' : 'Nonaktif'}</span></td>
                    <td>
                        <div style="display:flex; gap:8px;">
                            <button class="btn-icon" title="Edit" onclick="Curriculum.showMapelForm(${m.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="btn-icon danger" title="Hapus" onclick="Curriculum.deleteMapel(${m.id}, '${this.escapeHtml(m.nama_mapel)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>
            `).join('');
            $('#mapelTableWrapper').html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Kode</th><th>Nama Mapel</th><th>Kelompok</th><th>KKM</th><th>Status</th><th style="width:100px;">Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        });
    },

    showMapelForm(id = null) {
        const isEdit = id !== null;
        if (isEdit) {
            this.api(`mapel.php?action=get&id=${id}`).done(res => {
                if (!res.success) return;
                this.renderMapelFormModal(res.data);
            });
        } else {
            this.renderMapelFormModal(null);
        }
    },

    renderMapelFormModal(data) {
        const isEdit = data !== null;
        const d = data || {};
        EModal.form({
            title: isEdit ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran',
            size: 'md',
            form: `
                <div class="form-group-acad"><label class="form-label-acad">Kode Mapel</label><input class="form-input-acad" id="formMapelKode" value="${this.escapeHtml(d.kode_mapel || '')}" placeholder="contoh: BIN-10" ${isEdit ? 'readonly style="opacity:0.75;"' : ''}></div>
                <div class="form-group-acad"><label class="form-label-acad">Nama Mata Pelajaran</label><input class="form-input-acad" id="formMapelNama" value="${this.escapeHtml(d.nama_mapel || '')}" placeholder="contoh: Bahasa Indonesia"></div>
                <div class="form-group-acad"><label class="form-label-acad">Kelompok</label><select class="form-select-acad" id="formMapelKelompok"><option value="Kelompok A" ${d.kelompok === 'Kelompok A' ? 'selected' : ''}>Kelompok A (Wajib)</option><option value="Kelompok B" ${d.kelompok === 'Kelompok B' ? 'selected' : ''}>Kelompok B (Wajib)</option><option value="Kelompok C" ${d.kelompok === 'Kelompok C' ? 'selected' : ''}>Kelompok C (Peminatan)</option><option value="Pilihan" ${d.kelompok === 'Pilihan' ? 'selected' : ''}>Pilihan</option><option value="Muatan Lokal" ${d.kelompok === 'Muatan Lokal' ? 'selected' : ''}>Muatan Lokal</option></select></div>
                <div class="form-group-acad"><label class="form-label-acad">KKM</label><input type="number" class="form-input-acad" id="formMapelKkm" value="${d.kkm || 75}" min="0" max="100"></div>
                <div class="form-group-acad"><label class="form-label-acad">Status</label><select class="form-select-acad" id="formMapelStatus"><option value="1" ${d.status == 1 ? 'selected' : ''}>Aktif</option><option value="0" ${d.status == 0 ? 'selected' : ''}>Nonaktif</option></select></div>
            `,
            confirmText: 'Simpan Data',
            onConfirm: () => {
                const kode = ($('#formMapelKode').val() || '').trim();
                const nama = ($('#formMapelNama').val() || '').trim();
                const kelompok = $('#formMapelKelompok').val();
                const kkm = $('#formMapelKkm').val();
                const status = $('#formMapelStatus').val();
                if (!kode || !nama) { EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Kode dan nama wajib diisi.' }); return false; }
                const endpoint = isEdit ? 'mapel.php?action=update' : 'mapel.php?action=create';
                const postData = isEdit ? { id: d.id, kode_mapel: kode, nama_mapel: nama, kelompok, kkm: parseInt(kkm, 10), status: parseInt(status, 10) }
                    : { kode_mapel: kode, nama_mapel: nama, kelompok, kkm: parseInt(kkm, 10), status: parseInt(status, 10) };
                this.api(endpoint, { method: 'POST', data: postData }).done(res => {
                    EModal.closeAll(); EModal.toast({ type: 'success', title: 'Berhasil', message: res.message }); this.loadMapelTable();
                }).fail(xhr => { EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal.' }); });
                return false;
            }
        });
    },

    deleteMapel(id, name) {
        EModal.confirm({ title: 'Hapus Mapel', message: `Hapus <strong>${name}</strong>?`, type: 'danger', confirmText: 'Hapus',
            onConfirm: () => {
                this.api('mapel.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message }); this.loadMapelTable();
                }).fail(xhr => { EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal.' }); });
            }
        });
    },

    // ==================== MENGAJAR VIEW ====================
    renderMengajar($container) {
        const u = this.state.user;
        const isAdmin = u.role === 'superadmin';
        const activeYear = this.state.academicYear;
        const subTitle = activeYear?.tahun_ajaran 
            ? `Tahun Ajaran: <strong>${this.escapeHtml(activeYear.tahun_ajaran)} Semester ${activeYear.semester}</strong>`
            : '<span style="color:var(--danger)">Tahun Ajaran Belum Diatur</span>';

        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header">
                    <div><h3>Daftar Penugasan Mengajar</h3><p class="acad-subtitle">${subTitle}</p></div>
                    ${isAdmin ? `<div class="acad-toolbar"><button class="btn-acad btn-acad-primary" onclick="Curriculum.showMengajarForm()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Tambah</button></div>` : ''}
                </div>
                <div class="acad-card-body" id="mengajarTableWrapper"><div class="skeleton-module" style="height:250px;"></div></div>
            </div>
        `);
        this.loadMengajarTable();
    },

    loadMengajarTable() {
        this.api('mengajar.php?action=list').done(res => {
            const isAdmin = this.state.user.role === 'superadmin';
            let data = res.data || [];
            if (!isAdmin) data = data.filter(m => m.guru_id == this.state.user.id);
            if (!data.length) {
                $('#mengajarTableWrapper').html(`<div class="acad-empty"><h3>Belum Ada Penugasan</h3><p>${isAdmin ? 'Tambahkan penugasan baru.' : 'Anda belum ditugaskan.'}</p></div>`);
                return;
            }
            const rows = data.map((m, idx) => `
                <tr class="fade-in" style="animation-delay:${idx*0.04}s">
                    ${isAdmin ? `<td><strong>${this.escapeHtml(m.guru_nama)}</strong><br><span class="text-muted" style="font-size:0.75rem;">NIK: ${this.escapeHtml(m.guru_nik || '-')}</span></td>` : ''}
                    <td><strong>${this.escapeHtml(m.nama_mapel)}</strong> <span class="text-muted">(${this.escapeHtml(m.kode_mapel)})</span></td>
                    <td><span class="badge badge-info">${this.escapeHtml(m.nama_kelas)}</span></td>
                    <td>Sem ${m.semester} / ${this.escapeHtml(m.tahun_ajaran)}</td>
                    ${isAdmin ? `<td><button class="btn-icon danger" onclick="Curriculum.deleteMengajar(${m.id}, '${this.escapeHtml(m.guru_nama)}', '${this.escapeHtml(m.nama_mapel)}', '${this.escapeHtml(m.nama_kelas)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></td>` : ''}
                </tr>
            `).join('');
            $('#mengajarTableWrapper').html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr>${isAdmin ? '<th>Guru</th>' : ''}<th>Mapel</th><th>Kelas</th><th>TA</th>${isAdmin ? '<th style="width:80px;">Aksi</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`);
        });
    },

    showMengajarForm() {
        this.api('mengajar.php?action=meta').done(res => {
            if (!res.success) return;
            const meta = res.data;
            const tOpts = meta.teachers.map(t => `<option value="${t.id}">${this.escapeHtml(t.nama_lengkap)}</option>`).join('');
            const cOpts = meta.classes.map(c => `<option value="${c.id}">${this.escapeHtml(c.nama_kelas)}</option>`).join('');
            const sOpts = meta.subjects.map(s => `<option value="${s.id}">${this.escapeHtml(s.nama_mapel)} (${this.escapeHtml(s.kode_mapel)})</option>`).join('');
            EModal.form({
                title: 'Tambah Penugasan', size: 'md',
                form: `
                    <div class="form-group-acad"><label class="form-label-acad">Guru</label><select class="form-select-acad" id="formMengajarGuru"><option value="">Pilih...</option>${tOpts}</select></div>
                    <div class="form-group-acad"><label class="form-label-acad">Mapel</label><select class="form-select-acad" id="formMengajarMapel"><option value="">Pilih...</option>${sOpts}</select></div>
                    <div class="form-group-acad"><label class="form-label-acad">Kelas</label><select class="form-select-acad" id="formMengajarKelas"><option value="">Pilih...</option>${cOpts}</select></div>
                `,
                confirmText: 'Tambah',
                onConfirm: () => {
                    const guru = $('#formMengajarGuru').val(), mapel = $('#formMengajarMapel').val(), kelas = $('#formMengajarKelas').val();
                    if (!guru || !mapel || !kelas) { EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Semua wajib diisi.' }); return false; }
                    this.api('mengajar.php?action=create', { method: 'POST', data: { guru_id: +guru, mapel_id: +mapel, kelas_id: +kelas } }).done(res => {
                        EModal.closeAll(); EModal.toast({ type: 'success', title: 'Berhasil', message: res.message }); this.loadMengajarTable();
                    }).fail(xhr => { EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal.' }); });
                    return false;
                }
            });
        });
    },

    importSchKelas() {
        EModal.confirm({
            title: 'Tarik Data Kelas',
            message: 'Tarik data kelas dari data siswa di E-Portal Admin? Proses ini hanya akan menambahkan kelas yang belum ada.',
            type: 'info',
            confirmText: 'Ya, Tarik Data',
            onConfirm: () => {
                const l = EModal.loading('Menarik data kelas...');
                this.api('sch_kelas.php?action=import_portal', { method: 'POST' }).done(res => {
                    EModal.close(l);
                    EModal.toast({ title: 'Selesai!', message: res.message, type: 'success' });
                    this.loadSchKelas();
                }).fail(xhr => {
                    EModal.close(l);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menarik data.' });
                });
            }
        });
    },

    toggleBulkDeleteSchKelas() {
        const checked = $('.sch-kelas-checkbox:checked').length;
        if (checked > 0) {
            $('#btnBulkDeleteSchKelas').show();
            $('#btnBulkDeleteSchKelas').html(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Hapus Terpilih (${checked})`);
        } else {
            $('#btnBulkDeleteSchKelas').hide();
        }
        
        const total = $('.sch-kelas-checkbox').length;
        $('#selectAllSchKelas').prop('checked', total > 0 && checked === total);
    },

    bulkDeleteSchKelas() {
        const ids = [];
        $('.sch-kelas-checkbox:checked').each(function() {
            ids.push($(this).val());
        });

        if (ids.length === 0) return;

        EModal.confirm({
            title: 'Hapus Kelas Massal',
            message: `Yakin ingin menghapus <strong>${ids.length}</strong> kelas yang dipilih?`,
            type: 'danger',
            confirmText: 'Ya, Hapus Semua',
            onConfirm: () => {
                const l = EModal.loading('Menghapus kelas...');
                this.api('sch_kelas.php?action=delete', { method: 'POST', data: { ids } }).done(res => {
                    EModal.close(l);
                    EModal.toast({ title: 'Terhapus!', message: res.message, type: 'success' });
                    $('#btnBulkDeleteSchKelas').hide();
                    this.loadSchKelas();
                }).fail(xhr => {
                    EModal.close(l);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error.' });
                });
            }
        });
    },

    deleteMengajar(id, teacher, mapel, kelas) {
        EModal.confirm({ title: 'Hapus Penugasan', message: `Hapus penugasan <strong>${teacher}</strong> → ${mapel} di ${kelas}?`, type: 'danger', confirmText: 'Hapus',
            onConfirm: () => {
                this.api('mengajar.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message }); this.loadMengajarTable();
                }).fail(xhr => { EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal.' }); });
            }
        });
    },

    // ==================== JURNAL MENGAJAR VIEW ====================
    _jurnalJenisLabel(jenis) {
        const map = {
            kbm: { label: 'KBM / Mengajar', bg: '#dbeafe', color: '#1d4ed8' },
            kepsek: { label: 'Kepala Sekolah', bg: '#fef3c7', color: '#92400e' },
            waka: { label: 'Waka', bg: '#e0e7ff', color: '#4338ca' },
            tendik: { label: 'Tendik', bg: '#e2e8f0', color: '#334155' },
            bk: { label: 'Guru BK', bg: '#ede9fe', color: '#6d28d9' },
            guru_wali: { label: 'Guru Wali', bg: '#fce7f3', color: '#be185d' },
            wali_kelas: { label: 'Wali Kelas', bg: '#ffedd5', color: '#c2410c' },
            non_kbm: { label: 'Non-KBM', bg: '#f1f5f9', color: '#475569' }
        };
        return map[jenis] || map.kbm;
    },

    renderJurnal($container) {
        const today = Curriculum.getLocalDateStr();
        const initialTab = this.state._jurnalInitialTab || 'data';
        this.state._jurnalInitialTab = 'data';
        this.state._jurnalActiveTab = initialTab;
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header" style="flex-wrap:wrap;gap:10px;">
                    <div>
                        <h3>📝 Jurnal Mengajar &amp; Kegiatan</h3>
                        <p class="acad-subtitle">Kelola semua jenis jurnal (KBM, Kepsek, Waka, Tendik, BK, Guru Wali, Wali Kelas, Non-KBM) dan laporan dalam satu menu.</p>
                    </div>
                    <div class="acad-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                        <div style="display:inline-flex;background:#f1f5f9;border-radius:8px;padding:3px;border:1px solid #e2e8f0;">
                            <button type="button" id="btnJurnalTabData" onclick="Curriculum.switchJurnalTab('data')" style="border:none;border-radius:6px;padding:5px 12px;font-size:0.8rem;font-weight:700;cursor:pointer;background:${initialTab==='data'?'#fff':'transparent'};color:${initialTab==='data'?'#0f172a':'#64748b'};">📝 Data Jurnal</button>
                            <button type="button" id="btnJurnalTabLaporan" onclick="Curriculum.switchJurnalTab('laporan')" style="border:none;border-radius:6px;padding:5px 12px;font-size:0.8rem;font-weight:700;cursor:pointer;background:${initialTab==='laporan'?'#fff':'transparent'};color:${initialTab==='laporan'?'#0f172a':'#64748b'};">📊 Laporan Jurnal</button>
                        </div>
                        <button class="btn-acad btn-acad-primary" id="btnAddJurnalTop" onclick="Curriculum.showJurnalForm()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Jurnal
                        </button>
                    </div>
                </div>
                <div class="acad-card-body">
                    <div id="jurnalTabPaneData" style="${initialTab==='data'?'':'display:none;'}">
                        <div class="filter-bar">
                            <div class="filter-item">
                                <label>Tanggal</label>
                                <input type="date" class="form-input-acad" id="jurnalTanggal" value="${today}">
                            </div>
                            <div class="filter-item">
                                <label>Jenis Jurnal</label>
                                <select class="form-select-acad" id="jurnalFilterJenis">
                                    <option value="">Semua Jenis</option>
                                    <option value="kbm">KBM / Mengajar</option>
                                    <option value="kepsek">Kepala Sekolah</option>
                                    <option value="waka">Waka</option>
                                    <option value="tendik">Tendik</option>
                                    <option value="bk">Guru BK</option>
                                    <option value="guru_wali">Guru Wali</option>
                                    <option value="wali_kelas">Wali Kelas</option>
                                    <option value="non_kbm">Non-KBM</option>
                                </select>
                            </div>
                            <div class="filter-item">
                                <button class="btn-acad btn-acad-outline" onclick="Curriculum.loadJurnalTable()">🔍 Tampilkan</button>
                            </div>
                        </div>
                        <div id="jurnalTableWrapper"><div class="skeleton-module" style="height:200px;"></div></div>
                    </div>
                    <div id="jurnalTabPaneLaporan" style="${initialTab==='laporan'?'':'display:none;'}"></div>
                </div>
            </div>
        `);
        if (initialTab === 'laporan') {
            this.renderLaporanJurnal($('#jurnalTabPaneLaporan'), true);
        } else {
            this.loadJurnalTable();
        }
    },

    switchJurnalTab(tab) {
        this.state._jurnalActiveTab = tab;
        const isLap = tab === 'laporan';
        $('#btnJurnalTabData').css({ background: !isLap ? '#fff' : 'transparent', color: !isLap ? '#0f172a' : '#64748b' });
        $('#btnJurnalTabLaporan').css({ background: isLap ? '#fff' : 'transparent', color: isLap ? '#0f172a' : '#64748b' });
        $('#jurnalTabPaneData').toggle(!isLap);
        $('#jurnalTabPaneLaporan').toggle(isLap);
        $('#btnAddJurnalTop').toggle(!isLap);
        if (isLap) {
            if (!$('#lapJurnalDari').length) {
                this.renderLaporanJurnal($('#jurnalTabPaneLaporan'), true);
            }
        } else {
            this.loadJurnalTable();
        }
    },

    loadJurnalTable() {
        const tanggal = $('#jurnalTanggal').val() || Curriculum.getLocalDateStr();
        const jenis = $('#jurnalFilterJenis').val() || '';
        const url = `jurnal.php?action=list&tanggal=${encodeURIComponent(tanggal)}${jenis ? '&jenis_jurnal=' + encodeURIComponent(jenis) : ''}`;
        this.api(url).done(res => {
            const data = res.data || [];
            if (!data.length) {
                $('#jurnalTableWrapper').html(`<div class="acad-empty"><h3>Belum Ada Jurnal</h3><p>Belum ada jurnal untuk filter ini. Klik Tambah Jurnal untuk memulai.</p></div>`);
                return;
            }
            const rows = data.map((j, idx) => {
                const jj = j.jenis_jurnal || 'kbm';
                const jl = this._jurnalJenisLabel(jj);
                const createdDate = j.created_at ? j.created_at.split(' ')[0] : '';
                const classDate = j.tanggal;
                const isLate = createdDate && createdDate > classDate;
                const lateBadge = isLate ? `<span class="badge badge-danger" style="margin-left:6px; font-size:10px; background:#ef4444; color:white; padding:2px 6px; border-radius:4px;" title="Diisi terlambat pada ${createdDate}">Terlambat</span>` : '';
                const typeBadge = `<span style="display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:${jl.bg};color:${jl.color};">${jl.label}</span>`;
                const lokasi = jj === 'kbm'
                    ? `<strong>${this.escapeHtml(j.nama_kelas || '-')}</strong><br><small style="color:#64748b;">Jam ${this.escapeHtml(j.jam_ke || '-')}</small>`
                    : (j.student_nama ? `<strong>${this.escapeHtml(j.student_nama)}</strong><br><small style="color:#64748b;">${this.escapeHtml(j.student_kelas || '')}</small>` : (j.nama_kelas ? `<strong>${this.escapeHtml(j.nama_kelas)}</strong>` : '<span style="color:#94a3b8;">-</span>'));
                const subjek = jj === 'kbm'
                    ? `${this.escapeHtml(j.nama_mapel || '-')}${lateBadge}<br><small style="color:#64748b;">${this.escapeHtml(j.guru_nama || '')}</small>`
                    : `<strong>${this.escapeHtml(j.guru_nama || '-')}</strong>${lateBadge}`;
                const ringkasan = jj === 'kbm'
                    ? this.escapeHtml(j.tujuan_pembelajaran || j.catatan || '-')
                    : this.escapeHtml(j.catatan || '-');

                return `
                    <tr class="fade-in" style="animation-delay:${idx*0.03}s">
                        <td>${typeBadge}</td>
                        <td>${lokasi}</td>
                        <td>${subjek}</td>
                        <td style="max-width:260px;"><div class="text-truncate" title="${ringkasan}">${ringkasan}</div></td>
                        <td style="max-width:150px;"><div class="text-truncate">${this.escapeHtml(j.catatan || '-')}</div></td>
                        <td>
                            <div style="display:flex; gap:6px;">
                                <button class="btn-icon" title="Edit" onclick="Curriculum.showJurnalEditForm(${j.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                <button class="btn-icon danger" title="Hapus" onclick="Curriculum.deleteJurnal(${j.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
            $('#jurnalTableWrapper').html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Jenis</th><th>Kelas / Siswa</th><th>Mapel / Pengisi</th><th>TP / Ringkasan</th><th>Catatan</th><th style="width:100px;">Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        });
    },

    showJurnalForm() {
        const today = Curriculum.getLocalDateStr();
        
        // Fetch teachers list first
        this.api('jurnal.php?action=teachers').done(res => {
            if (!res.success) return;
            const teachers = res.data || [];
            
            const tOpts = teachers.map(t => `<option value="${t.id}">${this.escapeHtml(t.nama_lengkap)}</option>`).join('');
            
            this.loadSelect2(() => {
                EModal.form({
                    title: 'Tambah Jurnal Mengajar (Manual)', size: 'lg',
                    form: `
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <div class="form-group-acad">
                                <label class="form-label-acad">Pilih Guru</label>
                                <select class="form-select-acad" id="fJurnalGuru" style="width:100%;">
                                    <option value="">Pilih Guru...</option>
                                    ${tOpts}
                                </select>
                            </div>
                            <div class="form-group-acad">
                                <label class="form-label-acad">Tanggal</label>
                                <input type="date" class="form-input-acad" id="fJurnalTgl" value="${today}">
                            </div>
                        </div>
                        
                        <div id="lateWarningNotice" style="display:none; margin-top:8px; padding:10px 14px; background:#fffbeb; border:1px solid #fef3c7; border-radius:6px; color:#b45309; font-size:12.5px; font-weight:600;">
                            ⚠️ Pengisian jurnal ini melewati tanggal KBM (Terlambat Mengisi).
                        </div>
                        
                        <div class="form-group-acad" style="margin-top: 12px;">
                            <label class="form-label-acad">Pilih Jadwal Mengajar</label>
                            <select class="form-select-acad" id="fJurnalJadwalSelect" onchange="Curriculum.onJurnalJadwalChange()" disabled>
                                <option value="">Pilih guru dan tanggal terlebih dahulu...</option>
                            </select>
                        </div>
    
                        <div id="fJurnalFormFields" style="display:none; margin-top:16px;">
                            <div class="form-group-acad"><label class="form-label-acad">Tujuan Pembelajaran (TP)</label><textarea class="form-input-acad" id="fJurnalTP" rows="2" placeholder="Tulis singkat TP hari ini..."></textarea></div>
                            <div class="form-group-acad"><label class="form-label-acad">Indikator Pencapaian TP (IPTP)</label><textarea class="form-input-acad" id="fJurnalIPTP" rows="2" placeholder="Tulis singkat IPTP..."></textarea></div>
                            <div class="form-group-acad"><label class="form-label-acad">Catatan Pembelajaran</label><textarea class="form-input-acad" id="fJurnalCatatan" rows="2" placeholder="Catatan tambahan..."></textarea></div>
                            
                            <div class="form-group-acad" style="margin-top:16px;">
                                <label class="form-label-acad" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                                    <span>Absensi Siswa</span>
                                    <span class="badge badge-info" id="absSummary" style="font-weight:700;">Semua Hadir</span>
                                </label>
                                <div id="fJurnalAbsensiContainer" style="max-height: 250px; overflow-y: auto; border: 1px solid #e2e8f0; padding: 10px; border-radius: 6px; background: #f8fafc;">
                                    <div class="text-center text-muted text-sm py-3">Memuat data siswa...</div>
                                </div>
                            </div>
                        </div>
                    `,
                    confirmText: 'Simpan Jurnal',
                    onConfirm: () => {
                        const guruId = $('#fJurnalGuru').val();
                        const tanggal = $('#fJurnalTgl').val();
                        const scheduleSelect = $('#fJurnalJadwalSelect');
                        const selectedVal = scheduleSelect.val();
                        if (!guruId) { EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Silakan pilih guru.' }); return false; }
                        if (selectedVal === '' || selectedVal === null) { EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Silakan pilih jadwal mengajar.' }); return false; }
                        
                        const jadwal = this.state.currentTeacherSchedules[parseInt(selectedVal)];
                        if (!jadwal) { EModal.toast({ type: 'error', title: 'Error', message: 'Jadwal tidak ditemukan.' }); return false; }
                        
                        // Gather student absensi
                        const absensi = [];
                        $('.admin-student-abs-row').each(function() {
                            const studentId = parseInt($(this).attr('data-student-id'));
                            const activePill = $(this).find('.abs-pill.active');
                            if (studentId && activePill.length) {
                                absensi.push({
                                    student_id: studentId,
                                    status: activePill.attr('data-status')
                                });
                            }
                        });
                        
                        this.api('jurnal.php?action=create', {
                            method: 'POST',
                            data: {
                                guru_id: +guruId,
                                tanggal: tanggal,
                                kelas_id: +jadwal.kelas_id,
                                mapel_id: +jadwal.mapel_id,
                                jam_ke: jadwal.jam_ke,
                                tujuan_pembelajaran: $('#fJurnalTP').val(),
                                indikator_tp: $('#fJurnalIPTP').val(),
                                catatan: $('#fJurnalCatatan').val(),
                                absensi: absensi
                            }
                        }).done(res => {
                            EModal.closeAll();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                            this.loadJurnalTable();
                        }).fail(xhr => {
                            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan.' });
                        });
                        return false;
                    }
                });
                
                // Initialize Select2 dropdown search
                $('#fJurnalGuru').select2({
                    placeholder: 'Cari Guru...',
                    width: '100%'
                }).on('change', () => {
                    this.onJurnalGuruOrDateChange();
                });
                
                // Listen to Date changes programmatically to update late notice and refresh schedule list
                $('#fJurnalTgl').on('change', () => {
                    this.onJurnalGuruOrDateChange();
                });
            });
        });
    },
    
    onJurnalGuruOrDateChange() {
        const guruId = $('#fJurnalGuru').val();
        const tanggal = $('#fJurnalTgl').val();
        const scheduleSelect = $('#fJurnalJadwalSelect');
        const formFields = $('#fJurnalFormFields');
        const warningNotice = $('#lateWarningNotice');
        
        formFields.hide();
        scheduleSelect.val('');
        scheduleSelect.prop('disabled', true);
        scheduleSelect.html('<option value="">Memuat jadwal...</option>');
        this.state.currentTeacherSchedules = [];
        
        // Show/hide late warning notice dynamically
        const todayStr = Curriculum.getLocalDateStr();
        if (tanggal && tanggal < todayStr) {
            warningNotice.show();
        } else {
            warningNotice.hide();
        }
        
        if (!guruId || !tanggal) {
            scheduleSelect.html('<option value="">Pilih guru dan tanggal terlebih dahulu...</option>');
            return;
        }
        
        this.api(`jurnal.php?action=teacher_schedules&guru_id=${guruId}&tanggal=${tanggal}`).done(res => {
            if (!res.success) {
                scheduleSelect.html('<option value="">Gagal memuat jadwal</option>');
                return;
            }
            const schedules = res.data.jadwal || [];
            this.state.currentTeacherSchedules = schedules;
            if (schedules.length === 0) {
                scheduleSelect.html('<option value="">Tidak ada jadwal mengajar pada hari ini</option>');
                return;
            }
            
            let opts = '<option value="">Pilih Jadwal Mengajar...</option>';
            schedules.forEach((s, idx) => {
                const text = `${s.nama_jam} - ${s.nama_mapel} (Kelas ${s.nama_kelas})${s.jurnal_filled ? ' [SUDAH DIISI]' : ''}`;
                opts += `<option value="${idx}" ${s.jurnal_filled ? 'disabled' : ''}>${text}</option>`;
            });
            scheduleSelect.html(opts);
            scheduleSelect.prop('disabled', false);
        }).fail(() => {
            scheduleSelect.html('<option value="">Gagal memuat jadwal</option>');
        });
    },

    onJurnalJadwalChange() {
        const scheduleSelect = $('#fJurnalJadwalSelect');
        const formFields = $('#fJurnalFormFields');
        const absContainer = $('#fJurnalAbsensiContainer');
        const selectedVal = scheduleSelect.val();
        
        if (selectedVal === '' || selectedVal === null) {
            formFields.hide();
            return;
        }
        
        const jadwal = this.state.currentTeacherSchedules[parseInt(selectedVal)];
        if (!jadwal) return;
        
        formFields.show();
        absContainer.html('<div class="text-center text-muted text-sm py-3">Memuat data siswa...</div>');
        
        const tanggalJurnal = $('#fJurnalTgl').val() || '';
        this.api(`jurnal.php?action=students&kelas_id=${jadwal.kelas_id}${tanggalJurnal ? '&tanggal=' + encodeURIComponent(tanggalJurnal) : ''}`).done(res => {
            if (!res.success) {
                absContainer.html('<div class="text-center text-danger text-sm py-3">Gagal memuat data siswa.</div>');
                return;
            }
            const students = res.data || [];
            if (students.length === 0) {
                absContainer.html('<div class="text-center text-muted text-sm py-3">Tidak ada data siswa di kelas ini.</div>');
                return;
            }
            
            let studentRows = students.map(s => {
                const defSt = ['H', 'S', 'I', 'A'].includes(s.default_status) ? s.default_status : 'H';
                return `
                    <div class="admin-student-abs-row" data-student-id="${s.id}" style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #e2e8f0; ${defSt !== 'H' ? 'background-color:#fff5f5;' : ''}">
                        <div>
                            <div style="font-weight:600; font-size:13px; color:#1e293b;">${this.escapeHtml(s.nama)}</div>
                            <div style="font-size:11px; color:#64748b;">NIS: ${this.escapeHtml(s.nis || '-')}</div>
                        </div>
                        <div class="abs-pills" style="display:flex; gap:6px;">
                            <span class="abs-pill ${defSt === 'H' ? 'active' : ''}" data-status="H" onclick="Curriculum.setAbsPill(this, 'H')">H</span>
                            <span class="abs-pill ${defSt === 'S' ? 'active' : ''}" data-status="S" onclick="Curriculum.setAbsPill(this, 'S')">S</span>
                            <span class="abs-pill ${defSt === 'I' ? 'active' : ''}" data-status="I" onclick="Curriculum.setAbsPill(this, 'I')">I</span>
                            <span class="abs-pill ${defSt === 'A' ? 'active' : ''}" data-status="A" onclick="Curriculum.setAbsPill(this, 'A')">A</span>
                        </div>
                    </div>
                `;
            }).join('');
            absContainer.html(studentRows);
            this.updateAbsSummary();
        }).fail(() => {
            absContainer.html('<div class="text-center text-danger text-sm py-3">Gagal terhubung ke server.</div>');
        });
    },

    setAbsPill(el, status) {
        const $el = $(el);
        const row = $el.closest('.admin-student-abs-row');
        row.find('.abs-pill').removeClass('active');
        $el.addClass('active');
        
        if (status !== 'H') {
            row.css('background-color', '#fff5f5');
        } else {
            row.css('background-color', 'transparent');
        }
        this.updateAbsSummary();
    },

    updateAbsSummary() {
        let hCount = 0, sCount = 0, iCount = 0, aCount = 0;
        $('.admin-student-abs-row').each(function() {
            const activePill = $(this).find('.abs-pill.active');
            if (activePill.length) {
                const status = activePill.attr('data-status');
                if (status === 'H') hCount++;
                else if (status === 'S') sCount++;
                else if (status === 'I') iCount++;
                else if (status === 'A') aCount++;
            }
        });
        
        let summaryText = 'Semua Hadir';
        if (sCount > 0 || iCount > 0 || aCount > 0) {
            summaryText = `${hCount} Hadir`;
            if (sCount > 0) summaryText += `, ${sCount} Sakit`;
            if (iCount > 0) summaryText += `, ${iCount} Izin`;
            if (aCount > 0) summaryText += `, ${aCount} Alpa`;
        }
        $('#absSummary').text(summaryText);
    },

    showJurnalEditForm(id) {
        this.api(`jurnal.php?action=get&id=${id}`).done(res => {
            if (!res.success) return;
            const j = res.data;
            const jj = j.jenis_jurnal || 'kbm';
            const jl = this._jurnalJenisLabel(jj);

            // Non-KBM journal edit (no kelas_id / student attendance required)
            if (jj !== 'kbm' || !j.kelas_id) {
                EModal.form({
                    title: `Edit Jurnal (${jl.label}) — ${this.escapeHtml(j.guru_nama || '')}`,
                    size: 'md',
                    form: `
                        <div style="font-size:0.82rem;color:#475569;margin-bottom:10px;">
                            Tanggal: <strong>${this.escapeHtml(j.tanggal || '-')}</strong>
                            ${j.nama_kelas ? ` • Kelas: <strong>${this.escapeHtml(j.nama_kelas)}</strong>` : ''}
                            ${j.student_nama ? ` • Siswa: <strong>${this.escapeHtml(j.student_nama)}</strong>` : ''}
                        </div>
                        <div class="form-group-acad">
                            <label class="form-label-acad">Catatan Kegiatan</label>
                            <textarea class="form-input-acad" id="fJurnalCatatan" rows="5">${this.escapeHtml(j.catatan || '')}</textarea>
                        </div>
                    `,
                    confirmText: 'Simpan Perubahan',
                    onConfirm: () => {
                        this.api('jurnal.php?action=update', {
                            method: 'POST',
                            data: { id: j.id, catatan: $('#fJurnalCatatan').val() }
                        }).done(uRes => {
                            EModal.closeAll();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: uRes.message });
                            this.loadJurnalTable();
                        }).fail(xhr => {
                            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal.' });
                        });
                        return false;
                    }
                });
                return;
            }

            // Fetch students list for the class (KBM)
            this.api(`jurnal.php?action=students&kelas_id=${j.kelas_id}`).done(sRes => {
                const students = sRes.data || [];
                
                // Map existing absensi status
                const existingAbsMap = {};
                if (j.absensi) {
                    j.absensi.forEach(a => {
                        existingAbsMap[a.student_id] = a.status;
                    });
                }
                
                let studentRows = students.map(s => {
                    const curStatus = existingAbsMap[s.id] || 'H';
                    return `
                        <div class="admin-student-abs-row" data-student-id="${s.id}" style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #e2e8f0; ${curStatus !== 'H' ? 'background-color:#fff5f5;' : ''}">
                            <div>
                                <div style="font-weight:600; font-size:13px; color:#1e293b;">${this.escapeHtml(s.nama)}</div>
                                <div style="font-size:11px; color:#64748b;">NIS: ${this.escapeHtml(s.nis || '-')}</div>
                            </div>
                            <div class="abs-pills" style="display:flex; gap:6px;">
                                <span class="abs-pill ${curStatus === 'H' ? 'active' : ''}" data-status="H" onclick="Curriculum.setAbsPill(this, 'H')">H</span>
                                <span class="abs-pill ${curStatus === 'S' ? 'active' : ''}" data-status="S" onclick="Curriculum.setAbsPill(this, 'S')">S</span>
                                <span class="abs-pill ${curStatus === 'I' ? 'active' : ''}" data-status="I" onclick="Curriculum.setAbsPill(this, 'I')">I</span>
                                <span class="abs-pill ${curStatus === 'A' ? 'active' : ''}" data-status="A" onclick="Curriculum.setAbsPill(this, 'A')">A</span>
                            </div>
                        </div>
                    `;
                }).join('');
                
                if (students.length === 0) {
                    studentRows = '<div class="text-center text-muted text-sm py-3">Tidak ada data siswa di kelas ini.</div>';
                }
                
                EModal.form({
                    title: `Edit Jurnal — ${j.nama_kelas} / ${j.nama_mapel}`, size: 'lg',
                    form: `
                        <div class="form-group-acad"><label class="form-label-acad">Tujuan Pembelajaran (TP)</label><textarea class="form-input-acad" id="fJurnalTP" rows="3">${this.escapeHtml(j.tujuan_pembelajaran || '')}</textarea></div>
                        <div class="form-group-acad"><label class="form-label-acad">Indikator Pencapaian TP (IPTP)</label><textarea class="form-input-acad" id="fJurnalIPTP" rows="3">${this.escapeHtml(j.indikator_tp || '')}</textarea></div>
                        <div class="form-group-acad"><label class="form-label-acad">Catatan</label><textarea class="form-input-acad" id="fJurnalCatatan" rows="3">${this.escapeHtml(j.catatan || '')}</textarea></div>
                        
                        <div class="form-group-acad" style="margin-top:16px;">
                            <label class="form-label-acad" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                                <span>Absensi Siswa</span>
                                <span class="badge badge-info" id="absSummary" style="font-weight:700;">Semua Hadir</span>
                            </label>
                            <div id="fJurnalAbsensiContainer" style="max-height: 250px; overflow-y: auto; border: 1px solid #e2e8f0; padding: 10px; border-radius: 6px; background: #f8fafc;">
                                ${studentRows}
                            </div>
                        </div>
                    `,
                    confirmText: 'Simpan Perubahan',
                    onConfirm: () => {
                        const absensi = [];
                        $('.admin-student-abs-row').each(function() {
                            const studentId = parseInt($(this).attr('data-student-id'));
                            const activePill = $(this).find('.abs-pill.active');
                            if (studentId && activePill.length) {
                                absensi.push({
                                    student_id: studentId,
                                    status: activePill.attr('data-status')
                                });
                            }
                        });
                        
                        this.api('jurnal.php?action=update', { method: 'POST', data: {
                            id: j.id, 
                            tujuan_pembelajaran: $('#fJurnalTP').val(), 
                            indikator_tp: $('#fJurnalIPTP').val(), 
                            catatan: $('#fJurnalCatatan').val(),
                            absensi: absensi
                        }}).done(res => {
                            EModal.closeAll(); 
                            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message }); 
                            this.loadJurnalTable();
                        }).fail(xhr => { 
                            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal.' }); 
                        });
                        return false;
                    }
                });
                
                this.updateAbsSummary();
            });
        });
    },

    deleteJurnal(id) {
        EModal.confirm({ title: 'Hapus Jurnal', message: 'Hapus jurnal ini?', type: 'danger', confirmText: 'Hapus',
            onConfirm: () => {
                this.api('jurnal.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message }); this.loadJurnalTable();
                });
            }
        });
    },

    _filterHomeroomClasses(menuKey, kelasList) {
        const list = Array.isArray(kelasList) ? kelasList : [];
        if (!window.ModuleRBAC || ModuleRBAC.getScope(menuKey) !== 'homeroom') {
            return { isHomeroom: false, classes: list };
        }
        const allowed = new Set((ModuleRBAC.homeroomClasses() || []).map(c => String(c || '').trim().toLowerCase()).filter(Boolean));
        const filtered = list.filter(k => allowed.has(String(k.nama_kelas || '').trim().toLowerCase()));
        return { isHomeroom: true, classes: filtered };
    },

    // ==================== ABSENSI SISWA VIEW ====================
    renderAbsensi($container) {
        const today = Curriculum.getLocalDateStr();
        const firstDayOfMonth = today.substring(0, 8) + '01';
        this.state.absensiSesi = 1; // 1 = Masuk, 2 = Istirahat, 3 = Pulang
        const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('absensi');
        const isHomeroomScope = !!(window.ModuleRBAC && ModuleRBAC.getScope('absensi') === 'homeroom');

        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div>
                        <h3>✅ Absensi Siswa</h3>
                        <p class="acad-subtitle">Terintegrasi otomatis dengan mesin E-Absen & Rekapitulasi Kehadiran 3 Sesi (Masuk, Istirahat, Pulang).</p>
                    </div>
                    ${(canEdit && !isHomeroomScope) ? `
                    <div style="display:flex; gap:8px;">
                        <button class="btn-acad btn-acad-outline" onclick="Curriculum.showHariLiburModal()">
                            🏖️ Pengaturan Hari Libur
                        </button>
                        <button class="btn-acad btn-acad-outline" onclick="Curriculum.showSettingWaktuModal()">
                            ⚙️ Setting Jam Absensi Siswa
                        </button>
                    </div>
                    ` : ''}
                </div>
                <div class="acad-card-body">
                    <!-- Main Navigation Tabs -->
                    <div style="margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; display: flex; gap: 16px;">
                        <button class="absensi-tab-btn active" data-tab="harian" onclick="Curriculum.switchAbsensiTab('harian')" style="background: none; border: none; padding: 10px 16px; cursor: pointer; border-bottom: 2px solid #7C3AED; font-weight: 600; color: #7C3AED;">
                            📌 Absensi Harian
                        </button>
                        <button class="absensi-tab-btn" data-tab="rekap" onclick="Curriculum.switchAbsensiTab('rekap')" style="background: none; border: none; padding: 10px 16px; cursor: pointer; border-bottom: 2px solid transparent; color: #64748B;">
                            📊 Rekapitulasi Kehadiran
                        </button>
                    </div>

                    <!-- Tab 1: Absensi Harian (3 Sesi) -->
                    <div id="absensiTabHarian" class="absensi-tab-content">
                        <!-- 3 Sesi Sub-Tabs -->
                        <div class="absensi-sesi-nav" style="display:flex; gap:8px; margin-bottom:18px; flex-wrap:wrap;">
                            <button class="btn-acad absensi-sesi-btn active" data-sesi="1" onclick="Curriculum.switchAbsensiSesi(1)" style="padding:8px 18px; border-radius:20px; font-weight:600; font-size:0.875rem; background:#7C3AED; color:white; border:1px solid #7C3AED; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all 0.2s;">
                                🌅 <span>Absen Masuk</span>
                            </button>
                            <button class="btn-acad absensi-sesi-btn" data-sesi="2" onclick="Curriculum.switchAbsensiSesi(2)" style="padding:8px 18px; border-radius:20px; font-weight:600; font-size:0.875rem; background:#F1F5F9; color:#475569; border:1px solid #CBD5E1; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all 0.2s;">
                                ☕ <span>Absen Istirahat</span>
                            </button>
                            <button class="btn-acad absensi-sesi-btn" data-sesi="3" onclick="Curriculum.switchAbsensiSesi(3)" style="padding:8px 18px; border-radius:20px; font-weight:600; font-size:0.875rem; background:#F1F5F9; color:#475569; border:1px solid #CBD5E1; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all 0.2s;">
                                🏠 <span>Absen Pulang</span>
                            </button>
                        </div>

                        <div class="filter-bar">
                            <div class="filter-item"><label>Tanggal</label><input type="date" class="form-input-acad" id="absensiTanggal" value="${today}"></div>
                            <div class="filter-item"><label>Kelas</label><select class="form-select-acad" id="absensiKelas"><option value="">Pilih Kelas...</option></select></div>
                            <div class="filter-item" style="display:flex; flex-direction:row; align-items:flex-end;"><button class="btn-acad btn-acad-primary" onclick="Curriculum.loadAbsensiTable()">🔍 Tampilkan</button></div>
                        </div>

                        <div id="absensiInfoBanner" style="margin-bottom:16px; padding:12px 16px; background:#EFF6FF; border:1px solid #BFDBFE; border-radius:10px; color:#1E40AF; font-size:0.875rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                            <span id="absensiBannerText">📌 Sesi <strong>Absen Masuk</strong>: Menyelaraskan tap pagi E-Absen. <strong>Batas Terlambat: <span id="lblJamTerlambat">06:30</span></strong></span>
                        </div>
                        <div id="absensiTableWrapper"></div>
                    </div>

                    <!-- Tab 2: Rekapitulasi Absensi -->
                    <div id="absensiTabRekap" class="absensi-tab-content" style="display:none;">
                        <div class="filter-bar">
                            <div class="filter-item"><label>Kelas</label><select class="form-select-acad" id="rekapAbsensiKelas">${isHomeroomScope ? '' : '<option value="0">Semua Kelas</option>'}</select></div>
                            <div class="filter-item"><label>Tanggal Awal</label><input type="date" class="form-input-acad" id="rekapTglAwal" value="${firstDayOfMonth}"></div>
                            <div class="filter-item"><label>Tanggal Akhir</label><input type="date" class="form-input-acad" id="rekapTglAkhir" value="${today}"></div>
                            <div class="filter-item" style="display:flex; flex-direction:row; align-items:flex-end; gap:8px;">
                                <button class="btn-acad btn-acad-primary" onclick="Curriculum.loadAbsensiRekapTable()">🔍 Tampilkan Rekap</button>
                                <button class="btn-acad btn-acad-info" onclick="Curriculum.printAbsensiRekap()" style="background:#3B82F6; color:white; border:none;">🖨️ Cetak PDF</button>
                                <button class="btn-acad btn-acad-success" onclick="Curriculum.exportAbsensiExcel()" style="background:#10B981; color:white; border:none;">📥 Export Excel</button>
                            </div>
                        </div>
                        <div id="rekapAbsensiTableWrapper"></div>
                    </div>
                </div>
            </div>
        `);

        // Load kelas for dropdowns (strictly scoped to homeroom classes when scope = homeroom)
        this.api('sch_kelas.php?action=list').done(res => {
            if (!res.success) return;
            const { isHomeroom, classes } = this._filterHomeroomClasses('absensi', res.data);
            const opts = classes.map(c => `<option value="${c.id}">${this.escapeHtml(c.nama_kelas)}</option>`).join('');
            if (isHomeroom) {
                $('#absensiKelas').html(opts || '<option value="">Tidak ada kelas wali</option>');
                $('#rekapAbsensiKelas').html(opts || '<option value="">Tidak ada kelas wali</option>');
                if (classes.length > 0) {
                    const firstId = String(classes[0].id);
                    $('#absensiKelas').val(firstId);
                    $('#rekapAbsensiKelas').val(firstId);
                    this.loadAbsensiTable();
                }
            } else {
                $('#absensiKelas').append(opts);
                $('#rekapAbsensiKelas').append(opts);
            }
        });

        // Load current time settings
        this.api('absensi.php?action=get_settings').done(res => {
            if (res.data) {
                this.state.siswaSettings = res.data;
                this.updateAbsensiBannerText();
            }
        });
    },

    switchAbsensiTab(tab) {
        $('.absensi-tab-btn').css({ 'border-bottom': '2px solid transparent', 'color': '#64748B', 'font-weight': 'normal' });
        $(`.absensi-tab-btn[data-tab="${tab}"]`).css({ 'border-bottom': '2px solid #7C3AED', 'color': '#7C3AED', 'font-weight': '600' });

        $('.absensi-tab-content').hide();
        if (tab === 'harian') {
            $('#absensiTabHarian').fadeIn(200);
        } else {
            $('#absensiTabRekap').fadeIn(200);
            const curKelas = $('#absensiKelas').val();
            if (curKelas && $('#rekapAbsensiKelas').val() === '0') {
                $('#rekapAbsensiKelas').val(curKelas);
            }
            this.loadAbsensiRekapTable();
        }
    },

    switchAbsensiSesi(sesi) {
        this.state.absensiSesi = parseInt(sesi) || 1;
        $('.absensi-sesi-btn').each(function() {
            const btnSesi = parseInt($(this).data('sesi'));
            if (btnSesi === sesi) {
                $(this).addClass('active').css({ 'background': '#7C3AED', 'color': 'white', 'border-color': '#7C3AED' });
            } else {
                $(this).removeClass('active').css({ 'background': '#F1F5F9', 'color': '#475569', 'border-color': '#CBD5E1' });
            }
        });

        this.updateAbsensiBannerText();
        if ($('#absensiKelas').val()) {
            this.loadAbsensiTable();
        }
    },

    updateAbsensiBannerText() {
        const sesi = this.state.absensiSesi || 1;
        const cfg = this.state.siswaSettings || {};
        const jamMasuk = cfg.waktu_terlambat || '06:30';
        const jamIstMulai = cfg.waktu_istirahat_mulai || '09:30';
        const jamIstSelesai = cfg.waktu_istirahat_selesai || '10:15';
        const jamPulang = cfg.waktu_pulang || '15:30';

        let bannerHtml = '';
        if (sesi === 1) {
            bannerHtml = `<span>🌅 Sesi <strong>Absen Masuk Siswa</strong>: Menyelaraskan tap pagi E-Absen. <strong>Batas Masuk / Terlambat: <span id="lblJamTerlambat">${jamMasuk}</span></strong></span>`;
        } else if (sesi === 2) {
            bannerHtml = `<span>☕ Sesi <strong>Absen Istirahat Siswa</strong>: Menyelaraskan tap istirahat E-Absen. <strong>Waktu Istirahat: <span id="lblJamIstirahat">${jamIstMulai} - ${jamIstSelesai}</span></strong></span>`;
        } else if (sesi === 3) {
            bannerHtml = `<span>🏠 Sesi <strong>Absen Pulang Siswa</strong>: Menyelaraskan tap pulang E-Absen. <strong>Jam Batas Pulang: <span id="lblJamPulang">${jamPulang}</span></strong></span>`;
        }
        $('#absensiBannerText').html(bannerHtml);
    },

    setAllAbsensiStatus(status) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('absensi')) return;
        const sesi = this.state.absensiSesi || 1;
        $('#absensiDataTable tbody tr').each(function() {
            const badgeText = $(this).find('td:nth-child(4)').text() || '';
            const isLate = (sesi === 1 && badgeText.indexOf('Terlambat') !== -1);
            const targetVal = (status === 'H' && isLate) ? 'T' : status;

            const $radio = $(this).find(`input[type=radio][value="${targetVal}"]`);
            if ($radio.length) {
                $radio.prop('checked', true).trigger('change');
            }
        });
        EModal.toast({ type: 'info', message: status === 'H' ? 'Semua siswa di-set Hadir (siswa terlambat otomatis tetap Terlambat).' : `Semua siswa di-set ${status === 'A' ? 'Alpha' : status}.` });
    },

    loadAbsensiTable(resetToMachine = false) {
        const tanggal = $('#absensiTanggal').val();
        const kelas_id = $('#absensiKelas').val();
        const sesi = this.state.absensiSesi || 1;
        if (!kelas_id) { EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih kelas terlebih dahulu.' }); return; }

        const sesiLabels = { 1: 'Masuk', 2: 'Istirahat', 3: 'Pulang' };
        const labelSesi = sesiLabels[sesi] || 'Harian';

        $('#absensiTableWrapper').html('<div class="skeleton-module" style="height:200px;"></div>');

        const queryReset = resetToMachine ? '&reset_to_machine=1' : '';
        this.api(`absensi.php?action=list&tanggal=${tanggal}&kelas_id=${kelas_id}&jam_ke=${sesi}${queryReset}`).done(res => {
            const data = res.data ? res.data.students || [] : [];
            if (res.data) {
                this.state.siswaSettings = res.data;
                this.updateAbsensiBannerText();
            }

            if (!data.length) {
                $('#absensiTableWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Siswa</h3><p>Tidak ditemukan siswa aktif untuk kelas ini.</p></div>`);
                return;
            }

            const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('absensi');
            const roStyle = canEdit ? '' : ' style="pointer-events:none;cursor:default;"';
            const roAttr = canEdit ? '' : ' disabled';

            const rows = data.map((s, idx) => {
                const isScanLate = (sesi === 1 && s.scan_info && s.scan_info.indexOf('Terlambat') === 0);
                
                // Prioritaskan status Terlambat jika hasil scan sesi 1 menunjukkan terlambat
                // kecuali status manual yang dipilih memang izin khusus (Sakit, Izin, Alpha)
                let currentStatus = s.status;
                if (sesi === 1 && isScanLate && !['S', 'I', 'A', 'DNS', 'D', 'TA'].includes(currentStatus)) {
                    currentStatus = 'T';
                }

                let scanBadge = '';
                if (sesi === 1) {
                    if (s.jam_scan) {
                        scanBadge = `<span class="badge ${(currentStatus === 'T' || isScanLate) ? 'badge-warning' : 'badge-success'}" style="font-size:0.8rem; background:${(currentStatus === 'T' || isScanLate) ? '#FEF3C7; color:#92400E; border:1px solid #FCD34D' : '#DCFCE7; color:#166534; border:1px solid #86EFAC'};">${this.escapeHtml(s.scan_info)}</span>`;
                    } else {
                        scanBadge = `<span class="badge badge-secondary" style="font-size:0.8rem; background:#F1F5F9; color:#64748B; border:1px solid #CBD5E1;">Belum Scan Mesin</span>`;
                    }
                } else {
                    // Sesi 2 (Istirahat) & Sesi 3 (Pulang): Hanya tampilkan jam saja
                    if (s.jam_scan) {
                        const timeStr = s.scan_info || s.jam_scan.substring(0, 5);
                        scanBadge = `<span style="font-weight:600; font-size:0.85rem; color:#1E293B; background:#F8FAFC; padding:4px 10px; border-radius:6px; border:1px solid #CBD5E1; display:inline-flex; align-items:center; gap:4px;">🕒 ${this.escapeHtml(timeStr)}</span>`;
                    } else {
                        scanBadge = `<span style="font-size:0.8rem; color:#94A3B8; background:#F8FAFC; padding:4px 10px; border-radius:6px; border:1px dashed #CBD5E1;">Belum Scan</span>`;
                    }
                }

                const sumberBadge = s.sumber_info
                    ? `<div style="font-size:0.72rem; margin-top:4px; color:${s.is_manual ? '#9a3412' : '#475569'};">${s.is_manual ? '✏️ ' : '📡 '}${this.escapeHtml(s.sumber_info)}</div>`
                    : '';

                return `
                <tr class="fade-in">
                    <td style="text-align:center;">${idx + 1}</td>
                    <td>${this.escapeHtml(s.nis)}</td>
                    <td><strong>${this.escapeHtml(s.nama)}</strong></td>
                    <td>${scanBadge}${sumberBadge}</td>
                    <td>
                        <div class="absensi-radio-group"${roStyle}>
                            <label class="absensi-radio ${currentStatus === 'H' ? 'active-h' : ''}"${roStyle}><input type="radio" name="abs_${s.student_id}" value="H" ${currentStatus === 'H' ? 'checked' : ''}${roAttr}> Hadir</label>
                            <label class="absensi-radio ${currentStatus === 'T' ? 'active-t' : ''}"${roStyle}><input type="radio" name="abs_${s.student_id}" value="T" ${currentStatus === 'T' ? 'checked' : ''}${roAttr}> Terlambat</label>
                            <label class="absensi-radio ${currentStatus === 'S' ? 'active-s' : ''}"${roStyle}><input type="radio" name="abs_${s.student_id}" value="S" ${currentStatus === 'S' ? 'checked' : ''}${roAttr}> Sakit</label>
                            <label class="absensi-radio ${currentStatus === 'I' ? 'active-i' : ''}"${roStyle}><input type="radio" name="abs_${s.student_id}" value="I" ${currentStatus === 'I' ? 'checked' : ''}${roAttr}> Izin</label>
                            <label class="absensi-radio ${currentStatus === 'A' ? 'active-a' : ''}"${roStyle}><input type="radio" name="abs_${s.student_id}" value="A" ${currentStatus === 'A' ? 'checked' : ''}${roAttr}> Alpha</label>
                        </div>
                    </td>
                    <td>
                        ${canEdit
                            ? `<input type="text" class="form-input-acad abs-keterangan" data-studentid="${s.student_id}" value="${this.escapeHtml(s.keterangan || '')}" placeholder="Keterangan..." style="width:100%; font-size:0.85rem;">`
                            : `<span style="font-size:0.85rem; color:#475569;">${this.escapeHtml(s.keterangan || '-')}</span>`
                        }
                    </td>
                </tr>
            `;
            }).join('');

            $('#absensiTableWrapper').html(`
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        ${canEdit ? `
                        <button class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.setAllAbsensiStatus('H')" style="font-size:0.8rem; border-color:#10B981; color:#059669;">
                            ✅ Set Semua Hadir
                        </button>
                        <button class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.setAllAbsensiStatus('A')" style="font-size:0.8rem; border-color:#EF4444; color:#DC2626;">
                            ❌ Set Semua Alpha
                        </button>
                        <button class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.resetManualAbsensiToMachine()" style="font-size:0.8rem;">
                            🔄 Reset Sesuai Mesin
                        </button>
                        ` : ''}
                    </div>
                    <div style="font-size:0.85rem; color:#64748B;">Total: <strong>${data.length} Siswa</strong></div>
                </div>
                <div class="data-table-wrapper">
                    <table class="data-table" id="absensiDataTable" data-page-size="100">
                        <thead><tr><th width="45" style="text-align:center;">No</th><th>NIS</th><th>Nama Siswa</th><th>Log Mesin (${labelSesi})</th><th>Status Kehadiran</th><th>Keterangan</th></tr></thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
                ${canEdit ? `
                <div style="margin-top:16px; display:flex; justify-content:flex-end;">
                    <button class="btn-acad btn-acad-primary" id="btnSaveAbsensiMurid" onclick="Curriculum.saveAbsensi()">💾 Simpan Absensi ${labelSesi}</button>
                </div>
                ` : ''}
            `);

            // Radio change handler for visual feedback (only when editable)
            if (canEdit) {
                $('#absensiDataTable input[type=radio]').on('change', function() {
                    const $group = $(this).closest('.absensi-radio-group');
                    $group.find('.absensi-radio').removeClass('active-h active-s active-i active-a active-t');
                    const val = $(this).val();
                    $(this).parent().addClass(`active-${val.toLowerCase()}`);
                });
            }
        }).fail(xhr => {
            const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal memuat data absensi siswa.';
            $('#absensiTableWrapper').html(`
                <div class="acad-empty" style="color:#dc2626;">
                    <h3>Gagal Memuat Data</h3>
                    <p>${this.escapeHtml(msg)}</p>
                    <button class="btn-acad btn-acad-sm btn-acad-primary" style="margin-top:10px;" onclick="Curriculum.loadAbsensiTable()">🔄 Coba Lagi</button>
                </div>
            `);
        });
    },

    resetManualAbsensiToMachine() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('absensi')) return;
        const tanggal = $('#absensiTanggal').val();
        const kelas_id = $('#absensiKelas').val();
        const sesi = this.state.absensiSesi || 1;
        if (!kelas_id) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih kelas terlebih dahulu.' });
            return;
        }
        const sesiLabels = { 1: 'Masuk', 2: 'Istirahat', 3: 'Pulang' };
        const labelSesi = sesiLabels[sesi] || 'Harian';
        EModal.confirm({
            title: 'Reset Sesuai Data Mesin',
            message: `Hapus semua input manual absensi <strong>${labelSesi}</strong> pada tanggal <strong>${tanggal}</strong> untuk kelas ini agar 100% mengikuti data mesin fingerprint live?`,
            type: 'warning',
            confirmText: 'Ya, Reset ke Mesin',
            onConfirm: () => {
                this.api('absensi.php?action=reset_manual', {
                    method: 'POST',
                    data: { tanggal, kelas_id: parseInt(kelas_id), jam_ke: sesi }
                }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Data absensi direset mengikuti mesin.' });
                    this.loadAbsensiTable(false);
                    if ($('#rekapAbsensiTableWrapper').children().length) {
                        this.loadAbsensiRekapTable();
                    }
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mereset data manual.' });
                });
            }
        });
    },

    saveAbsensi() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('absensi')) return;
        const tanggal = $('#absensiTanggal').val();
        const kelas_id = $('#absensiKelas').val();
        const sesi = this.state.absensiSesi || 1;
        const absensi = [];

        $('#absensiDataTable tbody tr').each(function() {
            const $checked = $(this).find('input[type=radio]:checked');
            const $ketInput = $(this).find('.abs-keterangan');
            if ($checked.length) {
                const name = $checked.attr('name');
                const studentId = name.replace('abs_', '');
                absensi.push({
                    student_id: parseInt(studentId),
                    status: $checked.val(),
                    keterangan: $ketInput.val() || ''
                });
            }
        });

        if (!absensi.length) { EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tidak ada data absensi.' }); return; }

        const $btn = $('#btnSaveAbsensiMurid');
        const oldHtml = $btn.length ? $btn.html() : `💾 Simpan Absensi ${sesi}`;
        if ($btn.length) {
            $btn.prop('disabled', true).html('💾 Menyimpan... ⏳');
        }

        this.api('absensi.php?action=save', { method: 'POST', data: { tanggal, kelas_id: parseInt(kelas_id), jam_ke: sesi, absensi } }).done(res => {
            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
            if ($('#rekapAbsensiTableWrapper').children().length) {
                this.loadAbsensiRekapTable();
            }
        }).fail(xhr => { 
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan.' }); 
        }).always(() => {
            if ($btn.length) {
                $btn.prop('disabled', false).html(oldHtml);
            }
        });
    },

    loadAbsensiRekapTable() {
        const kelas_id = $('#rekapAbsensiKelas').val() || 0;
        const tgl_awal = $('#rekapTglAwal').val();
        const tgl_akhir = $('#rekapTglAkhir').val();

        $('#rekapAbsensiTableWrapper').html('<div class="skeleton-module" style="height:250px;"></div>');

        this.api(`absensi.php?action=rekap&kelas_id=${kelas_id}&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}`).done(res => {
            const meta = res.data || {};
            const data = meta.rekap || [];
            const effectiveDates = meta.effective_dates || [];
            this.state.rekapAbsensiData = data;
            this.state.rekapAbsensiMeta = meta;

            if (!data.length) {
                $('#rekapAbsensiTableWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data Rekap</h3><p>Tidak ada data absensi pada rentang tanggal ini.</p></div>`);
                return;
            }

            const valOrDash = (v) => (v && Number(v) > 0 ? v : '-');

            // Dynamic Date Headers
            const datesHeadersRow1 = effectiveDates.map(ed => `
                <th colspan="3" style="text-align:center; background:#ffedd5; color:#9a3412; font-weight:700; border:1px solid #fed7aa; padding:4px 2px;">${ed.day}</th>
            `).join('');

            const datesHeadersRow2 = effectiveDates.map(() => `
                <th style="background:#fff7ed; color:#9a3412; width:28px; text-align:center; font-size:11px; border:1px solid #fed7aa; padding:3px 1px;">A</th>
                <th style="background:#fff7ed; color:#9a3412; width:28px; text-align:center; font-size:11px; border:1px solid #fed7aa; padding:3px 1px;">B</th>
                <th style="background:#fff7ed; color:#9a3412; width:28px; text-align:center; font-size:11px; border:1px solid #fed7aa; padding:3px 1px;">C</th>
            `).join('');

            const rows = data.map((r, idx) => {
                const dailyCols = effectiveDates.map(ed => {
                    const d = (r.daily && r.daily[ed.date]) ? r.daily[ed.date] : {};
                    const valA = d.a || '';
                    const valB = d.b || '';
                    const valC = d.c || '';
                    return `
                        <td style="text-align:center; padding:4px 1px; font-weight:600; border:1px solid #fed7aa; background:#fffaf0; font-size:11px;">${this.escapeHtml(valA)}</td>
                        <td style="text-align:center; padding:4px 1px; font-weight:600; border:1px solid #fed7aa; background:#fffaf0; font-size:11px;">${this.escapeHtml(valB)}</td>
                        <td style="text-align:center; padding:4px 1px; font-weight:600; border:1px solid #fed7aa; background:#fffaf0; font-size:11px;">${this.escapeHtml(valC)}</td>
                    `;
                }).join('');

                return `
                    <tr style="border-bottom:1px solid #e2e8f0;">
                        <td style="text-align:center; padding:5px 4px; border:1px solid #cbd5e1;">${idx + 1}</td>
                        <td style="text-align:center; padding:5px 4px; font-family:monospace; border:1px solid #cbd5e1;">${this.escapeHtml(r.nis || '-')}</td>
                        <td style="text-align:center; padding:5px 4px; font-family:monospace; border:1px solid #cbd5e1;">${this.escapeHtml(r.nisn || '-')}</td>
                        <td style="text-align:left; padding:5px 8px; font-weight:600; color:#1e293b; border:1px solid #cbd5e1; white-space:nowrap;">${this.escapeHtml(r.nama)}</td>
                        <td style="text-align:center; padding:5px 4px; font-weight:600; color:#475569; border:1px solid #cbd5e1;">${this.escapeHtml(r.kelas || '-')}</td>
                        <td style="text-align:center; padding:5px 4px; font-weight:600; border:1px solid #cbd5e1;">${this.escapeHtml(r.jenis_kelamin || 'L')}</td>
                        ${dailyCols}
                        <!-- TOTAL A, B, C -->
                        <td style="text-align:center; padding:5px 3px; font-weight:600; background:#f0fdf4; border:1px solid #bbf7d0;">${r.tot_a ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; background:#f0fdf4; border:1px solid #bbf7d0;">${r.tot_b ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; background:#f0fdf4; border:1px solid #bbf7d0;">${r.tot_c ?? 0}</td>
                        <!-- KEHADIRAN WH, H, T, S, I, A, TH, % -->
                        <td style="text-align:center; padding:5px 3px; font-weight:700; background:#fffbeb; border:1px solid #fde047;">${r.wh ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:700; color:#10B981; background:#fffbeb; border:1px solid #fde047;">${r.hadir ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#F59E0B; background:#fffbeb; border:1px solid #fde047;">${valOrDash(r.terlambat)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#3B82F6; background:#fffbeb; border:1px solid #fde047;">${valOrDash(r.sakit)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#8B5CF6; background:#fffbeb; border:1px solid #fde047;">${valOrDash(r.izin)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#EF4444; background:#fffbeb; border:1px solid #fde047;">${valOrDash(r.alpha)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:700; color:#475569; background:#fffbeb; border:1px solid #fde047;">${r.th ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:800; color:#0f172a; background:#fef08a; border:1px solid #fde047;">${r.persentase ?? 0}</td>
                    </tr>
                `;
            }).join('');

            $('#rekapAbsensiTableWrapper').html(`
                <div class="data-table-wrapper" style="padding:18px 20px; background:white; border-radius:12px; border:1px solid #e2e8f0;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom:16px;">
                        <div>
                            <div style="font-size:1.15rem; font-weight:800; color:#1e293b; letter-spacing:0.3px;">REKAPITULASI KEHADIRAN MURID</div>
                            <div style="font-size:0.95rem; font-weight:700; color:#475569; margin-top:2px;">${this.escapeHtml(meta.nama_sekolah || 'SMA WACHID HASYIM 1 SURABAYA')}</div>
                            
                            <div style="display:grid; grid-template-columns:auto 1fr; column-gap:14px; row-gap:4px; margin-top:12px; font-size:0.875rem; color:#334155;">
                                <div><strong>Kelas</strong></div><div>: ${this.escapeHtml(meta.kelas || '-')}</div>
                                <div><strong>Nama Wali Kelas</strong></div><div>: ${this.escapeHtml(meta.wali_kelas || '-')}</div>
                                <div><strong>Bulan</strong></div><div>: ${this.escapeHtml(meta.bulan || '-')}</div>
                            </div>
                        </div>
                        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px; font-size:0.825rem; color:#334155;">
                            <div style="display:grid; grid-template-columns:20px 15px auto; row-gap:4px; font-weight:600;">
                                <div>A</div><div>:</div><div>Absen datang</div>
                                <div>B</div><div>:</div><div>Absen setelah istirahat</div>
                                <div>C</div><div>:</div><div>Absen pulang</div>
                            </div>
                        </div>
                    </div>

                    <div class="table-responsive" style="overflow-x:auto; width:100%;">
                    <table class="data-table" id="tableExportRekapAbsensi" style="border-collapse:collapse; width:100%; min-width:980px; font-size:0.85rem; border:1px solid #cbd5e1;">
                        <thead>
                            <tr style="background:#f8fafc;">
                                <th rowspan="2" style="vertical-align:middle; width:35px; text-align:center; border:1px solid #cbd5e1;">NO</th>
                                <th rowspan="2" style="vertical-align:middle; width:70px; text-align:center; border:1px solid #cbd5e1;">NIS</th>
                                <th rowspan="2" style="vertical-align:middle; width:90px; text-align:center; border:1px solid #cbd5e1;">NISN</th>
                                <th rowspan="2" style="vertical-align:middle; text-align:left; border:1px solid #cbd5e1; padding-left:10px; min-width:180px;">NAMA MURID</th>
                                <th rowspan="2" style="vertical-align:middle; width:80px; text-align:center; border:1px solid #cbd5e1;">KELAS</th>
                                <th rowspan="2" style="vertical-align:middle; width:40px; text-align:center; border:1px solid #cbd5e1;">L/P</th>
                                ${datesHeadersRow1}
                                <th colspan="3" style="background:#d1fae5; color:#065f46; font-weight:700; border:1px solid #86efac; text-align:center; padding:6px 2px;">TOTAL</th>
                                <th colspan="8" style="background:#fef08a; color:#854d0e; font-weight:700; border:1px solid #fde047; text-align:center; padding:6px 2px;">KEHADIRAN</th>
                            </tr>
                            <tr style="border:1px solid #cbd5e1;">
                                ${datesHeadersRow2}
                                <th style="background:#ecfdf5; color:#065f46; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">A</th>
                                <th style="background:#ecfdf5; color:#065f46; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">B</th>
                                <th style="background:#ecfdf5; color:#065f46; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">C</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">WH</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">H</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">T</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">S</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">I</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">A</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">TH</th>
                                <th style="background:#fffbeb; color:#854d0e; width:40px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">%</th>
                            </tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                    </div>

                    <div class="no-pagination-container" style="margin-top:20px; display:flex; justify-content:space-between; align-items:stretch; flex-wrap:wrap; gap:20px; font-size:0.825rem; color:#334155; line-height:1.55;">
                        <div style="flex:0 1 220px; min-width:200px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 16px;">
                            <div style="font-weight:700; margin-bottom:10px; color:#1e293b; font-size:0.85rem;">Keterangan Singkatan</div>
                            <table class="no-pagination" data-no-paginate="true" style="border:none; margin:0; font-size:0.8rem; color:#334155; width:100%; border-collapse:collapse;">
                                <tbody>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a; width:46px;">WH</td><td style="padding:3px 0;">WAJIB HADIR</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">H</td><td style="padding:3px 0;">HADIR</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">T</td><td style="padding:3px 0;">TERLAMBAT</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">S</td><td style="padding:3px 0;">SAKIT</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">I</td><td style="padding:3px 0;">IZIN</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">A</td><td style="padding:3px 0;">ALPHA</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">D</td><td style="padding:3px 0;">DNS</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">TOT</td><td style="padding:3px 0;">TOTAL</td></tr>
                                </tbody>
                            </table>
                        </div>

                        <div style="flex:1 1 420px; min-width:300px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px;">
                            <div style="font-weight:700; color:#1e293b; margin-bottom:10px; font-size:0.85rem;">Ketentuan Perhitungan</div>
                            <div style="display:flex; gap:14px; align-items:flex-start; flex-wrap:wrap; margin-bottom:14px; padding-bottom:12px; border-bottom:1px dashed #cbd5e1;">
                                <table class="no-pagination" data-no-paginate="true" style="border-collapse:collapse; font-size:0.74rem; text-align:center; background:#d9ead3; border:1px solid #6aa84f; flex-shrink:0; width:auto; margin:0;">
                                    <tbody>
                                        <tr><th colspan="3" style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">TOTAL</th></tr>
                                        <tr><th style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">A</th><th style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">B</th><th style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">C</th></tr>
                                    </tbody>
                                </table>
                                <div style="flex:1; min-width:220px; font-size:0.8rem; line-height:1.5; color:#334155;">
                                    Menghitung apakah absen datang, istirahat, dan pulang terisi.<br>
                                    Jika terisi dengan variabel apapun (H, S, I, A, T, DNS), maka akan terhitung.<br>
                                    Bagian ini berfungsi sebagai kontrol bahwa melakukan absensi 3x.
                                </div>
                            </div>
                            <div style="display:grid; grid-template-columns:52px 12px 1fr; row-gap:7px; align-items:center; font-size:0.8rem;">
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">WH</div><div style="text-align:center;">:</div><div>Semua hari efektif pada rentang/bulan tersebut (selama tidak ditentukan libur, maka terhitung wajib hadir).</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">H</div><div style="text-align:center;">:</div><div>Dihitung jika A dan C terisi T, H, atau d</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">T</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi T</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">S</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi S, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">I</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi I, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">A</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi A, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">TH</div><div style="text-align:center;">:</div><div>Total Tidak Hadir (S + I + A)</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">%</div><div style="text-align:center;">:</div><div>(Hadir / Wajib Hadir) &times; 100%</div>
                            </div>
                        </div>
                    </div>
                </div>
            `);
        }).fail(xhr => {
            let msg = 'Gagal memuat rekap absensi siswa.';
            try {
                const res = JSON.parse(xhr.responseText);
                if (res && res.message) msg = res.message;
            } catch (e) {
                if (xhr.statusText && xhr.statusText !== 'error') msg = xhr.statusText;
            }
            $('#rekapAbsensiTableWrapper').html(`
                <div style="color:#DC2626; padding:24px; text-align:center; background:#FEF2F2; border:1px solid #FCA5A5; border-radius:10px; margin:15px 0;">
                    <div style="font-size:1.1rem; font-weight:700; margin-bottom:6px;">⚠️ Gagal Memuat Rekap Siswa</div>
                    <div style="font-size:0.875rem; margin-bottom:14px; color:#475569;">${this.escapeHtml(msg)}</div>
                    <button class="btn-acad btn-acad-sm btn-acad-primary" onclick="Curriculum.loadAbsensiRekapTable()">🔄 Coba Lagi</button>
                </div>
            `);
        });
    },

    printAbsensiRekap() {
        const data = this.state.rekapAbsensiData || [];
        const meta = this.state.rekapAbsensiMeta || {};
        const effectiveDates = meta.effective_dates || [];
        if (!data.length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tampilkan rekap terlebih dahulu sebelum mencetak.' });
            return;
        }

        const valOrDash = (v) => (v && Number(v) > 0 ? v : '-');

        const datesThRow1 = effectiveDates.map(ed => `
            <th colspan="3" class="bg-date" style="text-align:center;">${ed.day}</th>
        `).join('');

        const datesThRow2 = effectiveDates.map(() => `
            <th class="bg-date" style="width:20px; text-align:center; font-size:9px;">A</th>
            <th class="bg-date" style="width:20px; text-align:center; font-size:9px;">B</th>
            <th class="bg-date" style="width:20px; text-align:center; font-size:9px;">C</th>
        `).join('');

        const rowsHtml = data.map((r, idx) => {
            const dailyCells = effectiveDates.map(ed => {
                const d = (r.daily && r.daily[ed.date]) ? r.daily[ed.date] : {};
                return `
                    <td style="text-align:center; padding:3px 1px; font-size:9px;">${this.escapeHtml(d.a || '')}</td>
                    <td style="text-align:center; padding:3px 1px; font-size:9px;">${this.escapeHtml(d.b || '')}</td>
                    <td style="text-align:center; padding:3px 1px; font-size:9px;">${this.escapeHtml(d.c || '')}</td>
                `;
            }).join('');

            return `
                <tr>
                    <td style="text-align:center; padding:3px 2px;">${idx + 1}</td>
                    <td style="text-align:center; padding:3px 2px; font-family:monospace;">${this.escapeHtml(r.nis || '')}</td>
                    <td style="text-align:center; padding:3px 2px; font-family:monospace;">${this.escapeHtml(r.nisn || '')}</td>
                    <td style="text-align:left; padding:3px 5px; font-weight:600; white-space:nowrap;">${this.escapeHtml(r.nama)}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:600;">${this.escapeHtml(r.kelas || '')}</td>
                    <td style="text-align:center; padding:3px 2px;">${this.escapeHtml(r.jenis_kelamin || 'L')}</td>
                    ${dailyCells}
                    <td style="text-align:center; padding:3px 2px;">${r.tot_a ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${r.tot_b ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${r.tot_c ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${r.wh ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${r.hadir ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(r.terlambat)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(r.sakit)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(r.izin)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(r.alpha)}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${r.th ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${r.persentase ?? 0}</td>
                </tr>
            `;
        }).join('');

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Rekapitulasi Kehadiran Murid - ${this.escapeHtml(meta.kelas || '')}</title>
                <style>
                    @page { size: landscape; margin: 8mm 10mm; }
                    body { font-family: Arial, sans-serif; font-size: 10px; color: #000; background: #fff; margin: 0; padding: 5px; }
                    .header-container { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
                    .header-title { font-size: 13px; font-weight: bold; text-transform: uppercase; margin-bottom: 2px; }
                    .header-school { font-size: 11px; font-weight: bold; text-transform: uppercase; margin-bottom: 6px; }
                    .meta-table { font-size: 10px; border-collapse: collapse; }
                    .meta-table td { padding: 1px 6px 1px 0; }
                    .legend-box { font-size: 9.5px; border: 1px solid #999; padding: 4px 8px; border-radius: 4px; }
                    table.rekap-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9.5px; }
                    table.rekap-table th, table.rekap-table td { border: 1px solid #000; }
                    table.rekap-table th { font-weight: bold; padding: 4px 1px; }
                    .bg-date { background-color: #ffedd5 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .bg-total { background-color: #d1fae5 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .bg-hadir { background-color: #fef08a !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .legend-footer { display: flex; justify-content: space-between; align-items: flex-start; font-size: 9.5px; line-height: 1.4; margin-top: 6px; }
                    .legend-table td { border: none; padding: 1px 4px 1px 0; }
                </style>
            </head>
            <body>
                <div class="header-container">
                    <div>
                        <div class="header-title">REKAPITULASI KEHADIRAN MURID</div>
                        <div class="header-school">${this.escapeHtml(meta.nama_sekolah || 'SMA WACHID HASYIM 1 SURABAYA')}</div>
                        <table class="meta-table">
                            <tr><td style="width:105px;">Kelas</td><td>: ${this.escapeHtml(meta.kelas || '-')}</td></tr>
                            <tr><td>Nama Wali Kelas</td><td>: ${this.escapeHtml(meta.wali_kelas || '-')}</td></tr>
                            <tr><td>Bulan</td><td>: ${this.escapeHtml(meta.bulan || '-')}</td></tr>
                        </table>
                    </div>
                    <div class="legend-box">
                        <table style="border:none; border-collapse:collapse;">
                            <tr><td style="font-weight:bold; width:16px;">A</td><td>:</td><td>Absen datang</td></tr>
                            <tr><td style="font-weight:bold;">B</td><td>:</td><td>Absen setelah istirahat</td></tr>
                            <tr><td style="font-weight:bold;">C</td><td>:</td><td>Absen pulang</td></tr>
                        </table>
                    </div>
                </div>

                <table class="rekap-table">
                    <thead>
                        <tr>
                            <th rowspan="2" style="width:24px; text-align:center;">NO</th>
                            <th rowspan="2" style="width:55px; text-align:center;">NIS</th>
                            <th rowspan="2" style="width:70px; text-align:center;">NISN</th>
                            <th rowspan="2" style="text-align:left; padding-left:6px;">NAMA MURID</th>
                            <th rowspan="2" style="width:50px; text-align:center;">KELAS</th>
                            <th rowspan="2" style="width:30px; text-align:center;">L/P</th>
                            ${datesThRow1}
                            <th colspan="3" class="bg-total" style="text-align:center;">TOTAL</th>
                            <th colspan="8" class="bg-hadir" style="text-align:center;">KEHADIRAN</th>
                        </tr>
                        <tr>
                            ${datesThRow2}
                            <th class="bg-total" style="width:24px; text-align:center;">A</th>
                            <th class="bg-total" style="width:24px; text-align:center;">B</th>
                            <th class="bg-total" style="width:24px; text-align:center;">C</th>
                            <th class="bg-hadir" style="width:26px; text-align:center;">WH</th>
                            <th class="bg-hadir" style="width:26px; text-align:center;">H</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">T</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">S</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">I</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">A</th>
                            <th class="bg-hadir" style="width:26px; text-align:center;">TH</th>
                            <th class="bg-hadir" style="width:30px; text-align:center;">%</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>

                <div class="legend-footer" style="gap:24px;">
                    <div style="min-width:150px;">
                        <strong>Keterangan Singkatan :</strong>
                        <table class="legend-table" style="margin-top:4px;">
                            <tr><td style="width:34px; font-weight:bold;">WH</td><td>WAJIB HADIR</td></tr>
                            <tr><td style="font-weight:bold;">H</td><td>HADIR</td></tr>
                            <tr><td style="font-weight:bold;">T</td><td>TERLAMBAT</td></tr>
                            <tr><td style="font-weight:bold;">S</td><td>SAKIT</td></tr>
                            <tr><td style="font-weight:bold;">I</td><td>IZIN</td></tr>
                            <tr><td style="font-weight:bold;">A</td><td>ALPHA</td></tr>
                            <tr><td style="font-weight:bold;">D</td><td>DNS</td></tr>
                            <tr><td style="font-weight:bold;">TOT</td><td>TOTAL</td></tr>
                        </table>
                    </div>
                    <div style="flex:1; font-size:9px; border-left:1px solid #ccc; padding-left:14px;">
                        <div style="font-weight:bold; margin-bottom:6px;">Ketentuan Perhitungan</div>
                        <div style="display:flex; gap:10px; align-items:flex-start; margin-bottom:6px;">
                            <table style="border-collapse:collapse; font-size:8px; text-align:center; background:#d9ead3; flex-shrink:0;">
                                <tr><th colspan="3" style="border:1px solid #333; padding:1px 6px;">TOTAL</th></tr>
                                <tr><th style="border:1px solid #333; padding:1px 6px;">A</th><th style="border:1px solid #333; padding:1px 6px;">B</th><th style="border:1px solid #333; padding:1px 6px;">C</th></tr>
                            </table>
                            <div>Menghitung apakah absen datang, istirahat, dan pulang terisi. Jika terisi dengan variabel apapun (H, S, I, A, T, DNS), maka akan terhitung. Bagian ini berfungsi sebagai kontrol bahwa melakukan absensi 3x.</div>
                        </div>
                        <table class="legend-table" style="font-size:9px;">
                            <tr><td style="width:42px; font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">WH</td><td style="width:10px; text-align:center;">:</td><td>Semua hari efektif pada bulan tersebut (selama tidak ditentukan libur, maka terhitung wajib hadir).</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">H</td><td style="text-align:center;">:</td><td>Dihitung jika A dan C terisi T, H, atau d</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">T</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi T</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">S</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi S, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">I</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi I, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">A</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi A, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">TH</td><td style="text-align:center;">:</td><td>Total Tidak Hadir (S + I + A)</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">%</td><td style="text-align:center;">:</td><td>(Hadir / Wajib Hadir) &times; 100%</td></tr>
                        </table>
                    </div>
                </div>

                <script>
                    window.onload = function() {
                        window.print();
                    };
                </script>
            </body>
            </html>
        `);
        printWin.document.close();
    },

    exportAbsensiExcel() {
        const kelas_id = $('#rekapAbsensiKelas').val() || 0;
        const tgl_awal = $('#rekapTglAwal').val() || '';
        const tgl_akhir = $('#rekapTglAkhir').val() || '';

        const meta = this.state.rekapAbsensiMeta || {};
        const curData = this.state.rekapAbsensiData || [];
        const matches = (meta.kelas_id == kelas_id && meta.tanggal_awal === tgl_awal && meta.tanggal_akhir === tgl_akhir && curData.length > 0);

        if (matches) {
            this._generateAndDownloadAbsensiExcel(curData, meta);
            return;
        }

        // Auto-fetch data jika belum klik "Tampilkan Rekap" atau jika filter diganti
        const loader = EModal.loading('Menyiapkan file Excel Rekap Kehadiran Siswa...');
        this.api(`absensi.php?action=rekap&kelas_id=${kelas_id}&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}`).done(res => {
            EModal.close(loader);
            const newMeta = res.data || {};
            const newData = newMeta.rekap || [];
            newMeta.kelas_id = kelas_id;
            this.state.rekapAbsensiData = newData;
            this.state.rekapAbsensiMeta = newMeta;

            if (!newData.length) {
                EModal.toast({ type: 'warning', title: 'Data Kosong', message: 'Tidak ada data siswa untuk diekspor pada filter yang dipilih.' });
                return;
            }
            this._generateAndDownloadAbsensiExcel(newData, newMeta);
        }).fail(() => {
            EModal.close(loader);
            const fallbackUrl = this.moduleUrl + `api/absensi.php?action=export_excel&kelas_id=${kelas_id}&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}&token=${encodeURIComponent(this.state.token || '')}`;
            window.location.href = fallbackUrl;
        });
    },

    _generateAndDownloadAbsensiExcel(data, meta) {
        const effectiveDates = meta.effective_dates || [];
        const kelasText = meta.kelas || $('#rekapAbsensiKelas option:selected').text() || 'Semua_Kelas';
        const waliKelas = meta.wali_kelas || '-';
        const bulanText = meta.bulan || '';
        const namaSekolah = meta.nama_sekolah || 'SMA WACHID HASYIM 1 SURABAYA';
        const cleanKelas = kelasText.replace(/[^a-zA-Z0-9_\-\.]/g, '_');
        const filename = `Rekap_Kehadiran_Murid_${cleanKelas}_${meta.tanggal_awal || ''}_sd_${meta.tanggal_akhir || ''}.xlsx`;
        const fallbackUrl = this.moduleUrl + `api/absensi.php?action=export_excel&kelas_id=${meta.kelas_id || 0}&tanggal_awal=${meta.tanggal_awal || ''}&tanggal_akhir=${meta.tanggal_akhir || ''}&token=${encodeURIComponent(this.state.token || '')}`;

        this.loadSheetJS(() => {
            try {
                const valOrDash = (v) => (v && Number(v) > 0 ? Number(v) : '-');

                // --- SHEET 1: REKAP DETAIL (SESUAI GAMBAR 2) ---
                const wsDataDetail = [
                    ['REKAPITULASI KEHADIRAN MURID'],
                    [namaSekolah.toUpperCase()],
                    [],
                    ['Kelas', `: ${kelasText}`, '', '', '', '', '', '', '', 'A', ':', 'Absen datang'],
                    ['Nama Wali Kelas', `: ${waliKelas}`, '', '', '', '', '', '', '', 'B', ':', 'Absen setelah istirahat'],
                    ['Bulan', `: ${bulanText}`, '', '', '', '', '', '', '', 'C', ':', 'Absen pulang'],
                    []
                ];

                const hRow1 = ['NO', 'NIS', 'NISN', 'NAMA MURID', 'KELAS', 'L/P'];
                effectiveDates.forEach(ed => {
                    hRow1.push(String(ed.day), '', '');
                });
                hRow1.push('TOTAL', '', '', 'KEHADIRAN', '', '', '', '', '', '', '');
                wsDataDetail.push(hRow1);

                const hRow2 = ['', '', '', '', '', ''];
                effectiveDates.forEach(() => {
                    hRow2.push('A', 'B', 'C');
                });
                hRow2.push('A', 'B', 'C', 'WH', 'H', 'T', 'S', 'I', 'A', 'TH', '%');
                wsDataDetail.push(hRow2);

                data.forEach((r, idx) => {
                    const row = [
                        idx + 1,
                        String(r.nis || ''),
                        String(r.nisn || ''),
                        r.nama || '',
                        r.kelas || '',
                        r.jenis_kelamin || 'L'
                    ];

                    effectiveDates.forEach(ed => {
                        const d = (r.daily && r.daily[ed.date]) ? r.daily[ed.date] : {};
                        row.push(d.a || '', d.b || '', d.c || '');
                    });

                    row.push(
                        Number(r.tot_a ?? 0),
                        Number(r.tot_b ?? 0),
                        Number(r.tot_c ?? 0),
                        Number(r.wh ?? 0),
                        Number(r.hadir ?? 0),
                        valOrDash(r.terlambat),
                        valOrDash(r.sakit),
                        valOrDash(r.izin),
                        valOrDash(r.alpha),
                        Number(r.th ?? 0),
                        Number(r.persentase ?? 0)
                    );
                    wsDataDetail.push(row);
                });

                wsDataDetail.push([]);
                wsDataDetail.push(['Keterangan Singkatan :', '', '', 'Ketentuan Perhitungan']);
                wsDataDetail.push(['WH', 'WAJIB HADIR', '', 'TOTAL (A, B, C)', 'Menghitung apakah absen datang, istirahat, dan pulang terisi (H, S, I, A, T, DNS)']);
                wsDataDetail.push(['H', 'HADIR', '', 'WH', 'Semua hari efektif pada bulan tersebut (selama tidak ditentukan libur, terhitung wajib hadir)']);
                wsDataDetail.push(['T', 'TERLAMBAT', '', 'H', 'Dihitung jika A dan C terisi T, H, atau d']);
                wsDataDetail.push(['S', 'SAKIT', '', 'T', 'Dihitung jika A terisi T']);
                wsDataDetail.push(['I', 'IZIN', '', 'S / I / A', 'Dihitung jika A terisi S / I / A, B dan C terisi otomatis sama']);
                wsDataDetail.push(['A', 'ALPHA', '', 'TH', 'Total Tidak Hadir (S + I + A)']);
                wsDataDetail.push(['D', 'DNS', '', '%', '(Hadir / Wajib Hadir) * 100%']);
                wsDataDetail.push(['TOT', 'TOTAL']);

                const wsDetail = XLSX.utils.aoa_to_sheet(wsDataDetail);

                const numDates = effectiveDates.length;
                const mergesDetail = [
                    { s: { r: 7, c: 0 }, e: { r: 8, c: 0 } },
                    { s: { r: 7, c: 1 }, e: { r: 8, c: 1 } },
                    { s: { r: 7, c: 2 }, e: { r: 8, c: 2 } },
                    { s: { r: 7, c: 3 }, e: { r: 8, c: 3 } },
                    { s: { r: 7, c: 4 }, e: { r: 8, c: 4 } },
                    { s: { r: 7, c: 5 }, e: { r: 8, c: 5 } }
                ];
                for (let i = 0; i < numDates; i++) {
                    const cStart = 6 + (i * 3);
                    mergesDetail.push({ s: { r: 7, c: cStart }, e: { r: 7, c: cStart + 2 } });
                }
                const cTot = 6 + (numDates * 3);
                mergesDetail.push({ s: { r: 7, c: cTot }, e: { r: 7, c: cTot + 2 } });
                const cKeh = cTot + 3;
                mergesDetail.push({ s: { r: 7, c: cKeh }, e: { r: 7, c: cKeh + 7 } });
                wsDetail['!merges'] = mergesDetail;

                const colsDetail = [
                    { wch: 5 },  // NO
                    { wch: 10 }, // NIS
                    { wch: 14 }, // NISN
                    { wch: 32 }, // NAMA MURID
                    { wch: 12 }, // KELAS
                    { wch: 6 }   // L/P
                ];
                for (let i = 0; i < numDates; i++) {
                    colsDetail.push({ wch: 4 }, { wch: 4 }, { wch: 4 });
                }
                colsDetail.push({ wch: 5 }, { wch: 5 }, { wch: 5 }); // TOTAL
                colsDetail.push({ wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 6 }); // KEHADIRAN
                wsDetail['!cols'] = colsDetail;

                // --- SHEET 2: REKAP RINGKASAN (SESUAI GAMBAR 1) ---
                const wsDataRingkasan = [
                    ['REKAPITULASI KEHADIRAN MURID'],
                    [namaSekolah.toUpperCase()],
                    [],
                    ['Kelas', `: ${kelasText}`],
                    ['Nama Wali Kelas', `: ${waliKelas}`],
                    ['Bulan', `: ${bulanText}`],
                    []
                ];

                wsDataRingkasan.push([
                    'NO', 'NIS', 'NISN', 'NAMA MURID', 'KELAS', 'L/P',
                    'TOTAL', '', '',
                    'KEHADIRAN', '', '', '', '', '', '', ''
                ]);

                wsDataRingkasan.push([
                    '', '', '', '', '', '',
                    'A', 'B', 'C',
                    'WH', 'H', 'T', 'S', 'I', 'A', 'TH', '%'
                ]);

                data.forEach((r, idx) => {
                    wsDataRingkasan.push([
                        idx + 1,
                        String(r.nis || ''),
                        String(r.nisn || ''),
                        r.nama || '',
                        r.kelas || '',
                        r.jenis_kelamin || 'L',
                        Number(r.tot_a ?? 0),
                        Number(r.tot_b ?? 0),
                        Number(r.tot_c ?? 0),
                        Number(r.wh ?? 0),
                        Number(r.hadir ?? 0),
                        valOrDash(r.terlambat),
                        valOrDash(r.sakit),
                        valOrDash(r.izin),
                        valOrDash(r.alpha),
                        Number(r.th ?? 0),
                        Number(r.persentase ?? 0)
                    ]);
                });

                wsDataRingkasan.push([]);
                wsDataRingkasan.push(['Keterangan Singkatan :']);
                wsDataRingkasan.push(['WH', 'WAJIB HADIR']);
                wsDataRingkasan.push(['H', 'HADIR']);
                wsDataRingkasan.push(['T', 'TERLAMBAT']);
                wsDataRingkasan.push(['S', 'SAKIT']);
                wsDataRingkasan.push(['I', 'IZIN']);
                wsDataRingkasan.push(['A', 'ALPHA']);
                wsDataRingkasan.push(['D', 'DNS']);
                wsDataRingkasan.push(['TOT', 'TOTAL']);

                const wsRingkasan = XLSX.utils.aoa_to_sheet(wsDataRingkasan);
                wsRingkasan['!merges'] = [
                    { s: { r: 7, c: 0 }, e: { r: 8, c: 0 } },
                    { s: { r: 7, c: 1 }, e: { r: 8, c: 1 } },
                    { s: { r: 7, c: 2 }, e: { r: 8, c: 2 } },
                    { s: { r: 7, c: 3 }, e: { r: 8, c: 3 } },
                    { s: { r: 7, c: 4 }, e: { r: 8, c: 4 } },
                    { s: { r: 7, c: 5 }, e: { r: 8, c: 5 } },
                    { s: { r: 7, c: 6 }, e: { r: 7, c: 8 } },
                    { s: { r: 7, c: 9 }, e: { r: 7, c: 16 } }
                ];
                wsRingkasan['!cols'] = [
                    { wch: 5 },  // NO
                    { wch: 10 }, // NIS
                    { wch: 14 }, // NISN
                    { wch: 32 }, // NAMA MURID
                    { wch: 12 }, // KELAS
                    { wch: 6 },  // L/P
                    { wch: 5 }, { wch: 5 }, { wch: 5 }, // TOTAL A, B, C
                    { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 6 } // KEHADIRAN
                ];

                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, wsDetail, "Rekap Detail");
                XLSX.utils.book_append_sheet(wb, wsRingkasan, "Rekap Ringkasan");

                this.downloadExcelWorkbook(wb, filename, fallbackUrl);
                EModal.toast({ type: 'success', title: 'Berhasil', message: 'File Excel rekap kehadiran murid berhasil diunduh (Sheet Detail & Ringkasan).' });
            } catch (err) {
                console.error('Export Excel error, redirecting to server...', err);
                window.location.href = fallbackUrl;
            }
        });
    },
    showSettingWaktuModal() {
        this.api('absensi.php?action=get_settings').done(res => {
            const data = res.data || {};
            const curMasuk = data.waktu_terlambat || '06:30';
            const curIstMulai = data.waktu_istirahat_mulai || '09:30';
            const curIstSelesai = data.waktu_istirahat_selesai || '10:15';
            const curPulang = data.waktu_pulang || '15:30';
            const curPulangMulai = data.waktu_pulang_mulai || '13:30';

            const idMasuk = 'settingMasukSiswa_' + Date.now();
            const idIstMulai = 'settingIstMulaiSiswa_' + Date.now();
            const idIstSelesai = 'settingIstSelesaiSiswa_' + Date.now();
            const idPulang = 'settingPulangSiswa_' + Date.now();
            const idPulangMulai = 'settingPulangMulaiSiswa_' + Date.now();

            EModal.form({
                title: '⚙️ Pengaturan Jam Absensi Siswa (3 Sesi)',
                size: 'md',
                form: `
                    <!-- Sesi 1: Masuk -->
                    <div style="background:#f8fafc; padding:12px 14px; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:14px;">
                        <h4 style="margin:0 0 8px 0; color:#1e293b; font-size:0.95rem;">🌅 Sesi Absen Masuk</h4>
                        <div class="form-group-acad" style="margin-bottom:0;">
                            <label class="form-label-acad">Batas Jam Masuk / Terlambat (Format HH:MM 24 Jam)</label>
                            <input type="text" class="form-input-acad" id="${idMasuk}" value="${curMasuk}" placeholder="06:30" maxlength="5">
                            <small class="text-muted" style="margin-top:4px; display:block;">Siswa tap setelah jam ini otomatis berstatus <strong>Terlambat</strong>.</small>
                        </div>
                    </div>

                    <!-- Sesi 2: Istirahat -->
                    <div style="background:#f8fafc; padding:12px 14px; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:14px;">
                        <h4 style="margin:0 0 8px 0; color:#1e293b; font-size:0.95rem;">☕ Sesi Absen Istirahat</h4>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Jam Mulai Istirahat</label>
                                <input type="text" class="form-input-acad" id="${idIstMulai}" value="${curIstMulai}" placeholder="09:30" maxlength="5">
                            </div>
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Jam Selesai Istirahat</label>
                                <input type="text" class="form-input-acad" id="${idIstSelesai}" value="${curIstSelesai}" placeholder="10:15" maxlength="5">
                            </div>
                        </div>
                        <small class="text-muted" style="margin-top:4px; display:block;">Tap mesin pada rentang ini ditampung sebagai <strong>Absen Istirahat</strong>.</small>
                    </div>

                    <!-- Sesi 3: Pulang -->
                    <div style="background:#f8fafc; padding:12px 14px; border:1px solid #e2e8f0; border-radius:8px;">
                        <h4 style="margin:0 0 8px 0; color:#1e293b; font-size:0.95rem;">🏠 Sesi Absen Pulang</h4>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Jam Batas Pulang Sekolah</label>
                                <input type="text" class="form-input-acad" id="${idPulang}" value="${curPulang}" placeholder="15:30" maxlength="5">
                            </div>
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Mulai Tap Mesin Pulang</label>
                                <input type="text" class="form-input-acad" id="${idPulangMulai}" value="${curPulangMulai}" placeholder="13:30" maxlength="5">
                            </div>
                        </div>
                        <small class="text-muted" style="margin-top:4px; display:block;">Tap mesin mulai jam ini ditampung sebagai <strong>Jam Pulang</strong> siswa.</small>
                    </div>
                `,
                confirmText: 'Simpan Semua Pengaturan',
                cancelText: 'Batal',
                onConfirm: () => {
                    const masuk = $('#' + idMasuk).val().trim();
                    const istMulai = $('#' + idIstMulai).val().trim();
                    const istSelesai = $('#' + idIstSelesai).val().trim();
                    const pulang = $('#' + idPulang).val().trim();
                    const pulangMulai = $('#' + idPulangMulai).val().trim();

                    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
                    if (!timeRegex.test(masuk) || !timeRegex.test(istMulai) || !timeRegex.test(istSelesai) || !timeRegex.test(pulang) || !timeRegex.test(pulangMulai)) {
                        EModal.toast({ type: 'error', title: 'Format Salah', message: 'Harap gunakan format 24 jam yang valid (HH:MM), contoh: 06:30 atau 15:30' });
                        return false;
                    }

                    const fd = new FormData();
                    fd.append('waktu_terlambat', masuk);
                    fd.append('waktu_istirahat_mulai', istMulai);
                    fd.append('waktu_istirahat_selesai', istSelesai);
                    fd.append('waktu_pulang', pulang);
                    fd.append('waktu_pulang_mulai', pulangMulai);

                    this.api('absensi.php?action=save_settings', { 
                        method: 'POST', 
                        data: fd,
                        contentType: false,
                        processData: false
                    }).done(res => {
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        this.state.siswaSettings = res.data;
                        this.updateAbsensiBannerText();
                        if ($('#absensiKelas').val()) {
                            this.loadAbsensiTable();
                        }
                        EModal.closeAll();
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan.' });
                    });
                    
                    return false;
                }
            });
        });
    },

    // ==================== ABSENSI GURU VIEW (3 SESI) ====================
    renderAbsensiGuru($container) {
        const today = Curriculum.getLocalDateStr();
        const firstDayOfMonth = today.substring(0, 8) + '01';
        this.state.absensiGuruSesi = 'masuk'; // 'masuk', 'istirahat', 'pulang'
        const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('absensi_guru');
        const isSelfScope = !!(window.ModuleRBAC && ModuleRBAC.getScope('absensi_guru') === 'self');

        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div>
                        <h3>📋 Absensi PTK</h3>
                        <p class="acad-subtitle">Terintegrasi otomatis dengan mesin E-Absen & Rekapitulasi Kehadiran 3 Sesi (Masuk, Istirahat, Pulang).</p>
                    </div>
                    ${(canEdit && !isSelfScope) ? `
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn-acad btn-acad-outline" onclick="Curriculum.showHariLiburModal()">
                            🏖️ Pengaturan Hari Libur
                        </button>
                        <button class="btn-acad btn-acad-outline" id="btnWaGroupGuru" onclick="Curriculum.sendWaGroupAbsenGuruActive()" style="border-color:#10B981; color:#059669;" title="Kirim Laporan WA ke Grup">
                            📲 <span id="lblBtnWaGuru">Kirim WA Masuk</span>
                        </button>
                        <button class="btn-acad btn-acad-outline" onclick="Curriculum.showSettingWaktuGuruModal()">
                            ⚙️ Setting Jam & WA PTK
                        </button>
                    </div>
                    ` : ''}
                </div>
                <div class="acad-card-body">
                    <!-- Main Navigation Tabs -->
                    <div style="margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; display: flex; gap: 16px;">
                        <button class="absensi-guru-tab-btn active" data-tab="harian" onclick="Curriculum.switchAbsensiGuruTab('harian')" style="background: none; border: none; padding: 10px 16px; cursor: pointer; border-bottom: 2px solid #7C3AED; font-weight: 600; color: #7C3AED;">
                            📌 Absensi Harian
                        </button>
                        <button class="absensi-guru-tab-btn" data-tab="rekap" onclick="Curriculum.switchAbsensiGuruTab('rekap')" style="background: none; border: none; padding: 10px 16px; cursor: pointer; border-bottom: 2px solid transparent; font-weight: 600; color: #64748b;">
                            📊 Rekapitulasi Kehadiran
                        </button>
                    </div>

                    <!-- Tab 1: Absensi Harian (3 Sesi) -->
                    <div id="absensiGuruTabHarian" class="absensi-guru-tab-content">
                        <!-- 3 Sesi Sub-Tabs -->
                        <div class="absensi-guru-sesi-nav" style="display:flex; gap:8px; margin-bottom:18px; flex-wrap:wrap;">
                            <button class="btn-acad absensi-guru-sesi-btn active" data-sesi="masuk" onclick="Curriculum.switchAbsensiGuruSesi('masuk')" style="padding:8px 18px; border-radius:20px; font-weight:600; font-size:0.875rem; background:#7C3AED; color:white; border:1px solid #7C3AED; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all 0.2s;">
                                🌅 <span>Absen Masuk</span>
                            </button>
                            <button class="btn-acad absensi-guru-sesi-btn" data-sesi="istirahat" onclick="Curriculum.switchAbsensiGuruSesi('istirahat')" style="padding:8px 18px; border-radius:20px; font-weight:600; font-size:0.875rem; background:#F1F5F9; color:#475569; border:1px solid #CBD5E1; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all 0.2s;">
                                ☕ <span>Absen Istirahat</span>
                            </button>
                            <button class="btn-acad absensi-guru-sesi-btn" data-sesi="pulang" onclick="Curriculum.switchAbsensiGuruSesi('pulang')" style="padding:8px 18px; border-radius:20px; font-weight:600; font-size:0.875rem; background:#F1F5F9; color:#475569; border:1px solid #CBD5E1; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all 0.2s;">
                                🏠 <span>Absen Pulang</span>
                            </button>
                        </div>

                        <div class="filter-bar">
                            <div class="filter-item"><label>Tanggal</label><input type="date" class="form-input-acad" id="absensiGuruTanggal" value="${today}"></div>
                            <div class="filter-item" style="display:flex; flex-direction:row; align-items:flex-end;"><button class="btn-acad btn-acad-primary" onclick="Curriculum.loadAbsensiGuruTable()">🔍 Tampilkan</button></div>
                        </div>

                        <div id="absensiGuruInfoBanner" style="margin-bottom:16px; padding:12px 16px; background:#EFF6FF; border:1px solid #BFDBFE; border-radius:10px; color:#1E40AF; font-size:0.875rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                            <span id="absensiGuruBannerText">📌 Sesi <strong>Absen Masuk Guru</strong>: Menyelaraskan tap pagi E-Absen. <strong>Batas Terlambat: <span id="lblJamTerlambatGuru">06:30</span></strong></span>
                        </div>
                        <div id="absensiGuruTableWrapper"></div>
                    </div>

                    <!-- Tab 2: Rekapitulasi Absensi -->
                    <div id="absensiGuruTabRekap" class="absensi-guru-tab-content" style="display:none;">
                        <div class="filter-bar">
                            <div class="filter-item"><label>Tanggal Awal</label><input type="date" class="form-input-acad" id="rekapGuruTglAwal" value="${firstDayOfMonth}"></div>
                            <div class="filter-item"><label>Tanggal Akhir</label><input type="date" class="form-input-acad" id="rekapGuruTglAkhir" value="${today}"></div>
                            <div class="filter-item" style="display:flex; flex-direction:row; align-items:flex-end; gap:8px;">
                                <button class="btn-acad btn-acad-primary" onclick="Curriculum.loadAbsensiGuruRekapTable()">🔍 Tampilkan Rekap</button>
                                <button class="btn-acad btn-acad-info" onclick="Curriculum.printAbsensiGuruRekap()" style="background:#3B82F6; color:white; border:none;">🖨️ Cetak PDF</button>
                                <button class="btn-acad btn-acad-success" onclick="Curriculum.exportAbsensiGuruExcel()" style="background:#10B981; color:white; border:none;">📥 Export Excel</button>
                            </div>
                        </div>
                        <div id="rekapAbsensiGuruTableWrapper"></div>
                    </div>
                </div>
            </div>
        `);

        // Load current late setting
        this.api('absensi_guru.php?action=get_settings').done(res => {
            if (res.data) {
                this.state.guruSettings = res.data;
                this.updateAbsensiGuruBannerText();
            }
        });

        // Initialize table
        this.loadAbsensiGuruTable();
    },

    switchAbsensiGuruTab(tabName) {
        $('.absensi-guru-tab-btn').removeClass('active').css({ 'border-bottom-color': 'transparent', 'color': '#64748b' });
        $(`.absensi-guru-tab-btn[data-tab="${tabName}"]`).addClass('active').css({ 'border-bottom-color': '#7C3AED', 'color': '#7C3AED' });
        $('.absensi-guru-tab-content').hide();
        
        if (tabName === 'harian') {
            $('#absensiGuruTabHarian').fadeIn();
        } else {
            $('#absensiGuruTabRekap').fadeIn();
            if (!$('#rekapAbsensiGuruTableWrapper').children().length) {
                this.loadAbsensiGuruRekapTable();
            }
        }
    },


    switchAbsensiGuruSesi(sesi) {
        this.state.absensiGuruSesi = sesi;
        $('.absensi-guru-sesi-btn').each(function() {
            const btnSesi = $(this).data('sesi');
            if (btnSesi === sesi) {
                $(this).addClass('active').css({ 'background': '#7C3AED', 'color': 'white', 'border-color': '#7C3AED' });
            } else {
                $(this).removeClass('active').css({ 'background': '#F1F5F9', 'color': '#475569', 'border-color': '#CBD5E1' });
            }
        });

        // Update WA button label
        const labels = { 'masuk': 'Kirim WA Masuk', 'istirahat': 'Kirim WA Istirahat', 'pulang': 'Kirim WA Pulang' };
        $('#lblBtnWaGuru').text(labels[sesi] || 'Kirim WA');

        this.updateAbsensiGuruBannerText();
        this.loadAbsensiGuruTable();
    },

    updateAbsensiGuruBannerText() {
        const sesi = this.state.absensiGuruSesi || 'masuk';
        const cfg = this.state.guruSettings || {};
        const jamMasuk = cfg.waktu_terlambat || '06:30';
        const jamIstMulai = cfg.waktu_istirahat_mulai || '12:00';
        const jamIstSelesai = cfg.waktu_istirahat_selesai || '13:00';
        const jamPulang = cfg.waktu_pulang || '15:30';

        let bannerHtml = '';
        if (sesi === 'masuk') {
            bannerHtml = `<span>🌅 Sesi <strong>Absen Masuk Guru</strong>: Menyelaraskan tap pagi E-Absen. <strong>Batas Masuk / Terlambat: <span id="lblJamTerlambatGuru">${jamMasuk}</span></strong></span>`;
        } else if (sesi === 'istirahat') {
            bannerHtml = `<span>☕ Sesi <strong>Absen Istirahat Guru</strong>: Menyelaraskan tap istirahat E-Absen. <strong>Waktu Istirahat: <span id="lblJamIstirahatGuru">${jamIstMulai} - ${jamIstSelesai}</span></strong></span>`;
        } else if (sesi === 'pulang') {
            bannerHtml = `<span>🏠 Sesi <strong>Absen Pulang Guru</strong>: Menyelaraskan tap pulang E-Absen. <strong>Jam Batas Pulang: <span id="lblJamPulangGuru">${jamPulang}</span></strong></span>`;
        }
        $('#absensiGuruBannerText').html(bannerHtml);
    },

    sendWaGroupAbsenGuruActive() {
        const sesi = this.state.absensiGuruSesi || 'masuk';
        this.sendWaGroupAbsenGuru(sesi);
    },

    sendWaGroupAbsenGuru(tipe = 'masuk') {
        const tanggal = $('#absensiGuruTanggal').val() || Curriculum.getLocalDateStr();
        const labelMap = { 'masuk': 'Absen Pagi', 'istirahat': 'Absen Istirahat', 'pulang': 'Absen Pulang' };
        const label = labelMap[tipe] || 'Absen';
        
        EModal.confirm({
            title: `Kirim ${label} ke Grup WA`,
            message: `Kirim laporan <strong>${label} Guru</strong> tanggal <strong>${tanggal}</strong> ke Grup WA yang dikonfigurasi?`,
            type: 'info',
            confirmText: 'Ya, Kirim Sekarang',
            onConfirm: () => {
                const loader = EModal.loading(`Mengirim laporan ${label} ke Grup WA...`);
                this.api('absensi_guru.php?action=send_wa_group', {
                    method: 'POST',
                    data: { tanggal, tipe }
                }).done(res => {
                    EModal.close(loader);
                    EModal.toast({ type: 'success', title: 'Terkirim', message: res.message });
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mengirim pesan.' });
                });
            }
        });
    },

    setAllAbsensiGuruStatus(status) {
        const sesi = this.state.absensiGuruSesi || 'masuk';
        $('.absensi-guru-radio-group').each(function() {
            const $group = $(this);
            const $row = $group.closest('tr');
            const scanText = $row.find('td:nth-child(3)').text() || '';
            const isLate = (sesi === 'masuk' && scanText.indexOf('Terlambat') !== -1);
            const isTA = (sesi === 'masuk' && (scanText.indexOf('Tidak Ada Jadwal') !== -1 || scanText.indexOf('TA') !== -1));
            
            let targetStatus = status;
            if (status === 'H') {
                if (isLate) targetStatus = 'T';
                else if (isTA) targetStatus = 'TA';
            }

            $group.find('.absensi-radio').removeClass('active-h active-s active-i active-a active-t active-ta active-dns');
            const $radio = $group.find(`input[value="${targetStatus}"]`);
            if ($radio.length) {
                $radio.prop('checked', true);
                $radio.parent().addClass(`active-${targetStatus.toLowerCase()}`);
            }
        });
        const labelMap = { 'H': 'Hadir', 'S': 'Sakit', 'I': 'Izin', 'A': 'Alpha', 'TA': 'TA', 'DNS': 'DNS' };
        EModal.toast({ type: 'info', message: status === 'H' ? 'Semua guru di-set Hadir (guru terlambat otomatis tetap Terlambat).' : `Semua guru di-set ${labelMap[status] || status}.` });
    },

    loadAbsensiGuruTable(resetToMachine = false) {
        const tanggal = $('#absensiGuruTanggal').val();
        const sesi = this.state.absensiGuruSesi || 'masuk';
        if (!tanggal) return;

        const sesiLabels = { 'masuk': 'Masuk', 'istirahat': 'Istirahat', 'pulang': 'Pulang' };
        const labelSesi = sesiLabels[sesi] || 'Harian';

        const $wrapper = $('#absensiGuruTableWrapper');
        $wrapper.html('<div style="padding:20px; text-align:center;">Memuat data absensi...</div>');

        const queryReset = resetToMachine ? '&reset_to_machine=1' : '';
        this.api(`absensi_guru.php?action=list&tanggal=${tanggal}&sesi=${sesi}${queryReset}`).done(res => {
            if (!res.success) {
                $wrapper.html(`<div style="color:red; padding:20px;">Error: ${res.message}</div>`);
                return;
            }

            if (res.data) {
                this.state.guruSettings = res.data;
                this.updateAbsensiGuruBannerText();
            }

            const data = res.data.teachers || [];
            if (data.length === 0) {
                $wrapper.html('<div style="padding:20px; text-align:center; color:gray;">Tidak ada data guru aktif.</div>');
                return;
            }

            const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('absensi_guru');
            const roStyle = canEdit ? '' : ' style="pointer-events:none;cursor:default;"';
            const roAttr = canEdit ? '' : ' disabled';

            let trs = '';
            data.forEach((t, i) => {
                const hasScan = t.jam_scan !== null;
                
                let scanBadge = '';
                if (sesi === 'masuk') {
                    if (hasScan) {
                        if (t.status === 'T' || (t.scan_info && t.scan_info.indexOf('Terlambat') === 0)) {
                            scanBadge = `<span style="font-size:0.75rem; padding:2px 8px; background:#fef3c7; color:#92400e; border:1px solid #fcd34d; border-radius:4px; font-weight:600;">${this.escapeHtml(t.scan_info)}</span>`;
                        } else {
                            scanBadge = `<span style="font-size:0.75rem; padding:2px 8px; background:#f0fdf4; color:#166534; border:1px solid #bbf7d0; border-radius:4px; font-weight:600;">${this.escapeHtml(t.scan_info)}</span>`;
                        }
                    } else if (t.status === 'TA') {
                        scanBadge = `<span style="font-size:0.75rem; padding:2px 8px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; border-radius:4px; font-weight:600;">Tidak Ada Jadwal (TA)</span>`;
                    } else {
                        scanBadge = `<span style="font-size:0.75rem; padding:2px 8px; background:#f8fafc; color:#64748b; border:1px solid #cbd5e1; border-radius:4px;">Belum Scan Mesin</span>`;
                    }
                } else {
                    // Sesi istirahat & pulang: Hanya tampilkan jam saja
                    if (hasScan) {
                        const timeStr = t.scan_info || t.jam_scan.substring(0, 5);
                        scanBadge = `<span style="font-size:0.8rem; font-weight:600; padding:2px 8px; background:#f8fafc; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; display:inline-flex; align-items:center; gap:4px;">🕒 ${this.escapeHtml(timeStr)}</span>`;
                    } else if (t.status === 'TA') {
                        scanBadge = `<span style="font-size:0.75rem; padding:2px 8px; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; border-radius:4px; font-weight:600;">TA</span>`;
                    } else {
                        scanBadge = `<span style="font-size:0.75rem; padding:2px 8px; background:#f8fafc; color:#94a3b8; border:1px dashed #cbd5e1; border-radius:4px;">Belum Scan</span>`;
                    }
                }

                const isScanLate = (sesi === 'masuk' && t.scan_info && t.scan_info.indexOf('Terlambat') === 0);
                let curStatus = t.status;
                if (sesi === 'masuk' && isScanLate && !['S', 'I', 'A', 'TA', 'DNS', 'D'].includes(curStatus)) {
                    curStatus = 'T';
                }

                const isH = (curStatus === 'H');
                const isT = (curStatus === 'T');
                const isS = (curStatus === 'S');
                const isI = (curStatus === 'I');
                const isA = (curStatus === 'A');
                const isTA = (curStatus === 'TA');
                const isDNS = (curStatus === 'DNS' || curStatus === 'D');

                trs += `
                    <tr>
                        <td style="text-align:center;">${i+1}</td>
                        <td>${this.escapeHtml(t.kode_guru)}</td>
                        <td>
                            <div style="font-weight:600; color:var(--acad-text-main);">${this.escapeHtml(t.nama)}</div>
                            ${t.tupoksi && t.tupoksi !== '-' ? `<div style="font-size:0.72rem; color:#64748b;">${this.escapeHtml(t.tupoksi)}</div>` : ''}
                            <div style="margin-top:4px;">${scanBadge}</div>
                            <input type="hidden" class="absensi-guru-id" value="${t.guru_id}">
                        </td>
                        <td>
                            <div class="absensi-radio-group absensi-guru-radio-group" data-guruid="${t.guru_id}"${roStyle}>
                                <label class="absensi-radio ${isH ? 'active-h' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="H" ${isH ? 'checked' : ''}${roAttr}> Hadir</label>
                                <label class="absensi-radio ${isT ? 'active-t' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="T" ${isT ? 'checked' : ''}${roAttr}> Terlambat</label>
                                <label class="absensi-radio ${isS ? 'active-s' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="S" ${isS ? 'checked' : ''}${roAttr}> Sakit</label>
                                <label class="absensi-radio ${isI ? 'active-i' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="I" ${isI ? 'checked' : ''}${roAttr}> Izin</label>
                                <label class="absensi-radio ${isA ? 'active-a' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="A" ${isA ? 'checked' : ''}${roAttr}> Alpha</label>
                                <label class="absensi-radio ${isTA ? 'active-ta' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="TA" ${isTA ? 'checked' : ''}${roAttr}> TA</label>
                                <label class="absensi-radio ${isDNS ? 'active-dns' : ''}"${roStyle}><input type="radio" name="abs_guru_${t.guru_id}" value="DNS" ${isDNS ? 'checked' : ''}${roAttr}> DNS</label>
                            </div>
                        </td>
                        <td>
                            ${canEdit
                                ? `<input type="text" class="form-input-acad absensi-guru-keterangan" value="${this.escapeHtml(t.keterangan || '')}" placeholder="Keterangan..." style="width:100%; font-size:0.85rem;">`
                                : `<span style="font-size:0.85rem; color:#475569;">${this.escapeHtml(t.keterangan || '-')}</span>`
                            }
                        </td>
                    </tr>
                `;
            });

            $wrapper.html(`
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        ${canEdit ? `
                        <button class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.setAllAbsensiGuruStatus('H')" style="font-size:0.8rem; border-color:#10B981; color:#059669;">
                            ✅ Set Semua Hadir
                        </button>
                        <button class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.setAllAbsensiGuruStatus('A')" style="font-size:0.8rem; border-color:#EF4444; color:#DC2626;">
                            ❌ Set Semua Alpha
                        </button>
                        <button class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.loadAbsensiGuruTable(true)" style="font-size:0.8rem;">
                            🔄 Reset Sesuai Mesin
                        </button>
                        ` : ''}
                    </div>
                    <div style="font-size:0.85rem; color:#64748B;">Total: <strong>${data.length} Guru</strong></div>
                </div>
                <div class="data-table-wrapper">
                    <table class="data-table" id="absensiGuruDataTable" data-page-size="100">
                        <thead>
                            <tr>
                                <th style="width:50px; text-align:center;">No</th>
                                <th style="width:110px;">Kode Guru</th>
                                <th>Nama Guru & Info Scan (${labelSesi})</th>
                                <th style="min-width:340px;">Pilihan Status Kehadiran</th>
                                <th>Keterangan</th>
                            </tr>
                        </thead>
                        <tbody>${trs}</tbody>
                    </table>
                </div>
                ${canEdit ? `
                <div style="margin-top:16px; text-align:right;">
                    <button class="btn-acad btn-acad-primary" id="btnSaveAbsensiGuru" onclick="Curriculum.saveAbsensiGuru()">💾 Simpan Data Absensi PTK ${labelSesi}</button>
                </div>
                ` : ''}
            `);

            // Radio change handler for PTK visual feedback (only when editable)
            if (canEdit) {
                $('#absensiGuruTableWrapper input[type=radio]').on('change', function() {
                    const $group = $(this).closest('.absensi-radio-group');
                    $group.find('.absensi-radio').removeClass('active-h active-s active-i active-a active-t active-ta active-dns');
                    const val = $(this).val();
                    $(this).parent().addClass(`active-${val.toLowerCase()}`);
                });
            }
        }).fail(xhr => {
            const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal memuat data absensi PTK.';
            $wrapper.html(`
                <div class="acad-empty" style="color:#dc2626;">
                    <h3>Gagal Memuat Data</h3>
                    <p>${this.escapeHtml(msg)}</p>
                    <button class="btn-acad btn-acad-sm btn-acad-primary" style="margin-top:10px;" onclick="Curriculum.loadAbsensiGuruTable()">🔄 Coba Lagi</button>
                </div>
            `);
        });
    },

    saveAbsensiGuru() {
        const tanggal = $('#absensiGuruTanggal').val();
        const sesi = this.state.absensiGuruSesi || 'masuk';
        if (!tanggal) {
            EModal.toast({ type: 'warning', message: 'Tanggal absensi tidak valid.' });
            return;
        }

        const absensi = [];
        $('#absensiGuruTableWrapper tbody tr').each(function() {
            const tr = $(this);
            const guru_id = tr.find('.absensi-guru-id').val();
            const status = tr.find('input[type=radio]:checked').val() || 'A';
            const keterangan = tr.find('.absensi-guru-keterangan').val() || '';
            if (guru_id) {
                absensi.push({
                    guru_id: guru_id,
                    status: status,
                    keterangan: keterangan
                });
            }
        });

        if (absensi.length === 0) return;

        const $btn = $('#btnSaveAbsensiGuru');
        const oldHtml = $btn.length ? $btn.html() : `💾 Simpan Data Absensi PTK ${sesi}`;
        if ($btn.length) {
            $btn.prop('disabled', true).html('💾 Menyimpan... ⏳');
        }

        this.api('absensi_guru.php?action=save', {
            method: 'POST',
            data: { tanggal, sesi, absensi }
        }).done(res => {
            if (res.success) {
                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
            } else {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message });
            }
        }).fail(xhr => {
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan absensi.' });
        }).always(() => {
            if ($btn.length) {
                $btn.prop('disabled', false).html(oldHtml);
            }
        });
    },

    loadAbsensiGuruRekapTable() {
        const tgl_awal = $('#rekapGuruTglAwal').val();
        const tgl_akhir = $('#rekapGuruTglAkhir').val();
        
        if (!tgl_awal || !tgl_akhir) {
            EModal.toast({ type: 'warning', message: 'Lengkapi tanggal awal dan akhir.' });
            return;
        }

        const $wrapper = $('#rekapAbsensiGuruTableWrapper');
        $wrapper.html('<div style="padding:40px; text-align:center; color:#64748B;"><div class="acad-spinner" style="margin:0 auto 12px; width:28px; height:28px; border:3px solid #E2E8F0; border-top-color:#7C3AED; border-radius:50%; animation:acadSpin 0.8s linear infinite;"></div>Menghitung rekapitulasi absensi guru...</div>');

        this.api(`absensi_guru.php?action=rekap&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}`).done(res => {
            if (!res.success) {
                $wrapper.html(`<div style="color:#DC2626; padding:20px; text-align:center; background:#FEF2F2; border:1px solid #FCA5A5; border-radius:8px; margin:15px 0;"><strong>Gagal memuat rekap:</strong> ${this.escapeHtml(res.message || 'Terjadi kesalahan.')}</div>`);
                return;
            }

            const meta = res.data || {};
            const data = meta.rekap || [];
            const effectiveDates = meta.effective_dates || [];
            this.state.rekapAbsensiGuruData = data;
            this.state.rekapAbsensiGuruMeta = meta;

            if (data.length === 0) {
                $wrapper.html('<div style="padding:40px; text-align:center; color:#94A3B8;">Tidak ada data rekap guru pada rentang tanggal ini.</div>');
                return;
            }

            const valOrDash = (v) => (v && Number(v) > 0 ? v : '-');

            // Dynamic Date Headers
            const datesHeadersRow1 = effectiveDates.map(ed => `
                <th colspan="3" style="text-align:center; background:#ffedd5; color:#9a3412; font-weight:700; border:1px solid #fed7aa; padding:4px 2px;">${ed.day}</th>
            `).join('');

            const datesHeadersRow2 = effectiveDates.map(() => `
                <th style="background:#fff7ed; color:#9a3412; width:28px; text-align:center; font-size:11px; border:1px solid #fed7aa; padding:3px 1px;">A</th>
                <th style="background:#fff7ed; color:#9a3412; width:28px; text-align:center; font-size:11px; border:1px solid #fed7aa; padding:3px 1px;">B</th>
                <th style="background:#fff7ed; color:#9a3412; width:28px; text-align:center; font-size:11px; border:1px solid #fed7aa; padding:3px 1px;">C</th>
            `).join('');

            let trs = '';
            data.forEach((t, i) => {
                const dailyCols = effectiveDates.map(ed => {
                    const d = (t.daily && t.daily[ed.date]) ? t.daily[ed.date] : {};
                    const valA = d.a || '';
                    const valB = d.b || '';
                    const valC = d.c || '';
                    return `
                        <td style="text-align:center; padding:4px 1px; font-weight:600; border:1px solid #fed7aa; background:#fffaf0; font-size:11px;">${this.escapeHtml(valA)}</td>
                        <td style="text-align:center; padding:4px 1px; font-weight:600; border:1px solid #fed7aa; background:#fffaf0; font-size:11px;">${this.escapeHtml(valB)}</td>
                        <td style="text-align:center; padding:4px 1px; font-weight:600; border:1px solid #fed7aa; background:#fffaf0; font-size:11px;">${this.escapeHtml(valC)}</td>
                    `;
                }).join('');

                trs += `
                    <tr style="border-bottom:1px solid #e2e8f0;">
                        <td style="text-align:center; padding:5px 4px; border:1px solid #cbd5e1;">${i+1}</td>
                        <td style="text-align:left; padding:5px 8px; font-weight:600; color:#1e293b; border:1px solid #cbd5e1; white-space:nowrap;">${this.escapeHtml(t.nama)}</td>
                        <td style="text-align:left; padding:5px 8px; color:#475569; border:1px solid #cbd5e1; white-space:nowrap;">${this.escapeHtml(t.tupoksi || '-')}</td>
                        ${dailyCols}
                        <!-- TOTAL A, B, C -->
                        <td style="text-align:center; padding:5px 3px; font-weight:600; background:#f0fdf4; border:1px solid #bbf7d0;">${t.tot_a ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; background:#f0fdf4; border:1px solid #bbf7d0;">${t.tot_b ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; background:#f0fdf4; border:1px solid #bbf7d0;">${t.tot_c ?? 0}</td>
                        <!-- KEHADIRAN TA, WH, H, T, S, I, A, DNS, TH, % -->
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#64748B; background:#fffbeb; border:1px solid #fde047;">${t.ta ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:700; background:#fffbeb; border:1px solid #fde047;">${t.wh ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:700; color:#10B981; background:#fffbeb; border:1px solid #fde047;">${t.hadir ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#F59E0B; background:#fffbeb; border:1px solid #fde047;">${valOrDash(t.terlambat)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#3B82F6; background:#fffbeb; border:1px solid #fde047;">${valOrDash(t.sakit)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#8B5CF6; background:#fffbeb; border:1px solid #fde047;">${valOrDash(t.izin)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#EF4444; background:#fffbeb; border:1px solid #fde047;">${valOrDash(t.alpha)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:600; color:#0EA5E9; background:#fffbeb; border:1px solid #fde047;">${valOrDash(t.dns)}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:700; color:#475569; background:#fffbeb; border:1px solid #fde047;">${t.th ?? 0}</td>
                        <td style="text-align:center; padding:5px 3px; font-weight:800; color:#0f172a; background:#fef08a; border:1px solid #fde047;">${t.persentase ?? 0}</td>
                    </tr>
                `;
            });

            $wrapper.html(`
                <div class="data-table-wrapper" style="padding:18px 20px; background:white; border-radius:12px; border:1px solid #e2e8f0;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:16px; margin-bottom:16px;">
                        <div>
                            <div style="font-size:1.1rem; font-weight:800; color:#1e293b; letter-spacing:0.3px;">REKAPITULASI KEHADIRAN PENDIDIK DAN TENAGA KEPENDIDIKAN</div>
                            <div style="font-size:0.95rem; font-weight:700; color:#475569; margin-top:2px;">${this.escapeHtml(meta.nama_sekolah || 'SMA WACHID HASYIM 1 SURABAYA')}</div>
                            
                            <div style="display:grid; grid-template-columns:auto 1fr; column-gap:14px; row-gap:4px; margin-top:10px; font-size:0.875rem; color:#334155;">
                                <div><strong>Bulan</strong></div><div>: ${this.escapeHtml(meta.bulan || '-')}</div>
                            </div>
                        </div>
                        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 14px; font-size:0.825rem; color:#334155;">
                            <div style="display:grid; grid-template-columns:20px 15px auto; row-gap:4px; font-weight:600;">
                                <div>A</div><div>:</div><div>Absen datang</div>
                                <div>B</div><div>:</div><div>Absen setelah istirahat</div>
                                <div>C</div><div>:</div><div>Absen pulang</div>
                            </div>
                        </div>
                    </div>

                    <div class="table-responsive" style="overflow-x:auto; width:100%;">
                    <table class="data-table" id="tableExportRekapAbsensiGuru" style="border-collapse:collapse; width:100%; min-width:980px; font-size:0.85rem; border:1px solid #cbd5e1;">
                        <thead>
                            <tr style="background:#f8fafc;">
                                <th rowspan="2" style="vertical-align:middle; width:35px; text-align:center; border:1px solid #cbd5e1;">NO</th>
                                <th rowspan="2" style="vertical-align:middle; text-align:left; border:1px solid #cbd5e1; padding-left:10px; min-width:190px;">NAMA PTK</th>
                                <th rowspan="2" style="vertical-align:middle; text-align:left; border:1px solid #cbd5e1; padding-left:10px; min-width:140px;">TUPOKSI</th>
                                ${datesHeadersRow1}
                                <th colspan="3" style="background:#d1fae5; color:#065f46; font-weight:700; border:1px solid #86efac; text-align:center; padding:6px 2px;">TOTAL</th>
                                <th colspan="10" style="background:#fef08a; color:#854d0e; font-weight:700; border:1px solid #fde047; text-align:center; padding:6px 2px;">KEHADIRAN</th>
                            </tr>
                            <tr style="border:1px solid #cbd5e1;">
                                ${datesHeadersRow2}
                                <th style="background:#ecfdf5; color:#065f46; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">A</th>
                                <th style="background:#ecfdf5; color:#065f46; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">B</th>
                                <th style="background:#ecfdf5; color:#065f46; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">C</th>
                                <th style="background:#fffbeb; color:#854d0e; width:32px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">TA</th>
                                <th style="background:#fffbeb; color:#854d0e; width:34px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">WH</th>
                                <th style="background:#fffbeb; color:#854d0e; width:32px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">H</th>
                                <th style="background:#fffbeb; color:#854d0e; width:30px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">T</th>
                                <th style="background:#fffbeb; color:#854d0e; width:30px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">S</th>
                                <th style="background:#fffbeb; color:#854d0e; width:30px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">I</th>
                                <th style="background:#fffbeb; color:#854d0e; width:30px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">A</th>
                                <th style="background:#fffbeb; color:#854d0e; width:38px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">DNS</th>
                                <th style="background:#fffbeb; color:#854d0e; width:32px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">TH</th>
                                <th style="background:#fffbeb; color:#854d0e; width:38px; text-align:center; font-size:11px; border:1px solid #cbd5e1;">%</th>
                            </tr>
                        </thead>
                        <tbody>${trs}</tbody>
                    </table>
                    </div>

                    <div class="no-pagination-container" style="margin-top:20px; display:flex; justify-content:space-between; align-items:stretch; flex-wrap:wrap; gap:20px; font-size:0.825rem; color:#334155; line-height:1.55;">
                        <div style="flex:0 1 220px; min-width:200px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 16px;">
                            <div style="font-weight:700; margin-bottom:10px; color:#1e293b; font-size:0.85rem;">Keterangan Singkatan</div>
                            <table class="no-pagination" data-no-paginate="true" style="border:none; margin:0; font-size:0.8rem; color:#334155; width:100%; border-collapse:collapse;">
                                <tbody>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a; width:46px;">WH</td><td style="padding:3px 0;">WAJIB HADIR</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">H</td><td style="padding:3px 0;">HADIR</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">T</td><td style="padding:3px 0;">TERLAMBAT</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">S</td><td style="padding:3px 0;">SAKIT</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">I</td><td style="padding:3px 0;">IZIN</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">A</td><td style="padding:3px 0;">ALPHA</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">D</td><td style="padding:3px 0;">DNS</td></tr>
                                    <tr><td style="padding:3px 10px 3px 0; font-weight:700; color:#0f172a;">TOT</td><td style="padding:3px 0;">TOTAL</td></tr>
                                </tbody>
                            </table>
                        </div>

                        <div style="flex:1 1 420px; min-width:300px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px;">
                            <div style="font-weight:700; color:#1e293b; margin-bottom:10px; font-size:0.85rem;">Ketentuan Perhitungan</div>
                            <div style="display:flex; gap:14px; align-items:flex-start; flex-wrap:wrap; margin-bottom:14px; padding-bottom:12px; border-bottom:1px dashed #cbd5e1;">
                                <table class="no-pagination" data-no-paginate="true" style="border-collapse:collapse; font-size:0.74rem; text-align:center; background:#d9ead3; border:1px solid #6aa84f; flex-shrink:0; width:auto; margin:0;">
                                    <tbody>
                                        <tr><th colspan="3" style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">TOTAL</th></tr>
                                        <tr><th style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">A</th><th style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">B</th><th style="padding:3px 10px; border:1px solid #6aa84f; color:#1e3a1e;">C</th></tr>
                                    </tbody>
                                </table>
                                <div style="flex:1; min-width:220px; font-size:0.8rem; line-height:1.5; color:#334155;">
                                    Menghitung apakah absen datang, istirahat, dan pulang terisi.<br>
                                    Jika terisi dengan variabel apapun (H, S, I, A, T, DNS), maka akan terhitung.<br>
                                    Bagian ini berfungsi sebagai kontrol bahwa melakukan absensi 3x.
                                </div>
                            </div>
                            <div style="display:grid; grid-template-columns:52px 12px 1fr; row-gap:7px; align-items:center; font-size:0.8rem;">
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">TA</div><div style="text-align:center;">:</div><div>Terisi otomatis sesuai dengan <strong>DISTRIBUSI</strong> yang telah di tentukan pada e-jadwal</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">WH</div><div style="text-align:center;">:</div><div>Semua hari efektif pada bulan tersebut dikurangi dengan yang ada status TA (selama tidak ditentukan libur, terhitung wajib hadir).</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">H</div><div style="text-align:center;">:</div><div>Dihitung jika A dan C terisi T, H, atau d</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">T</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi T</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">S</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi S, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">I</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi I, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">A</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi A, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">DNS</div><div style="text-align:center;">:</div><div>Dihitung jika A terisi D, B dan C terisi otomatis sama</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">TH</div><div style="text-align:center;">:</div><div>Total Tidak Hadir (S + I + A)</div>
                                <div style="background:#fff2cc; border:1px solid #bf9000; border-radius:4px; text-align:center; font-weight:700; padding:2px 4px; color:#713f12;">%</div><div style="text-align:center;">:</div><div>(Hadir / Wajib Hadir) &times; 100%</div>
                            </div>
                        </div>
                    </div>
                </div>
            `);
        }).fail(xhr => {
            let msg = 'Gagal memuat rekap absensi guru.';
            try {
                const res = JSON.parse(xhr.responseText);
                if (res && res.message) msg = res.message;
            } catch (e) {
                if (xhr.statusText && xhr.statusText !== 'error') msg = xhr.statusText;
            }
            $wrapper.html(`
                <div style="color:#DC2626; padding:24px; text-align:center; background:#FEF2F2; border:1px solid #FCA5A5; border-radius:10px; margin:15px 0;">
                    <div style="font-size:1.1rem; font-weight:700; margin-bottom:6px;">⚠️ Gagal Memuat Rekap Guru</div>
                    <div style="font-size:0.875rem; margin-bottom:14px; color:#475569;">${this.escapeHtml(msg)}</div>
                    <button class="btn-acad btn-acad-sm btn-acad-primary" onclick="Curriculum.loadAbsensiGuruRekapTable()">🔄 Coba Lagi</button>
                </div>
            `);
        });
    },

    printAbsensiGuruRekap() {
        const data = this.state.rekapAbsensiGuruData || [];
        const meta = this.state.rekapAbsensiGuruMeta || {};
        const effectiveDates = meta.effective_dates || [];
        if (!data.length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tampilkan rekap terlebih dahulu sebelum mencetak.' });
            return;
        }

        const valOrDash = (v) => (v && Number(v) > 0 ? v : '-');

        const datesThRow1 = effectiveDates.map(ed => `
            <th colspan="3" class="bg-date" style="text-align:center;">${ed.day}</th>
        `).join('');

        const datesThRow2 = effectiveDates.map(() => `
            <th class="bg-date" style="width:20px; text-align:center; font-size:9px;">A</th>
            <th class="bg-date" style="width:20px; text-align:center; font-size:9px;">B</th>
            <th class="bg-date" style="width:20px; text-align:center; font-size:9px;">C</th>
        `).join('');

        const rowsHtml = data.map((t, idx) => {
            const dailyCells = effectiveDates.map(ed => {
                const d = (t.daily && t.daily[ed.date]) ? t.daily[ed.date] : {};
                return `
                    <td style="text-align:center; padding:3px 1px; font-size:9px;">${this.escapeHtml(d.a || '')}</td>
                    <td style="text-align:center; padding:3px 1px; font-size:9px;">${this.escapeHtml(d.b || '')}</td>
                    <td style="text-align:center; padding:3px 1px; font-size:9px;">${this.escapeHtml(d.c || '')}</td>
                `;
            }).join('');

            return `
                <tr>
                    <td style="text-align:center; padding:3px 2px;">${idx + 1}</td>
                    <td style="text-align:left; padding:3px 5px; font-weight:600; white-space:nowrap;">${this.escapeHtml(t.nama)}</td>
                    <td style="text-align:left; padding:3px 5px; white-space:nowrap;">${this.escapeHtml(t.tupoksi || '-')}</td>
                    ${dailyCells}
                    <td style="text-align:center; padding:3px 2px;">${t.tot_a ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${t.tot_b ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${t.tot_c ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${t.ta ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${t.wh ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${t.hadir ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(t.terlambat)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(t.sakit)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(t.izin)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(t.alpha)}</td>
                    <td style="text-align:center; padding:3px 2px;">${valOrDash(t.dns)}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${t.th ?? 0}</td>
                    <td style="text-align:center; padding:3px 2px; font-weight:bold;">${t.persentase ?? 0}</td>
                </tr>
            `;
        }).join('');

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <!DOCTYPE html>
            <html>
            <head>
                <title>Rekapitulasi Kehadiran PTK - ${this.escapeHtml(meta.bulan || '')}</title>
                <style>
                    @page { size: landscape; margin: 8mm 10mm; }
                    body { font-family: Arial, sans-serif; font-size: 10px; color: #000; background: #fff; margin: 0; padding: 5px; }
                    .header-container { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; }
                    .header-title { font-size: 13px; font-weight: bold; text-transform: uppercase; margin-bottom: 2px; }
                    .header-school { font-size: 11px; font-weight: bold; text-transform: uppercase; margin-bottom: 6px; }
                    .meta-table { font-size: 10px; border-collapse: collapse; }
                    .meta-table td { padding: 1px 6px 1px 0; }
                    .legend-box { font-size: 9.5px; border: 1px solid #999; padding: 4px 8px; border-radius: 4px; }
                    table.rekap-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9.5px; }
                    table.rekap-table th, table.rekap-table td { border: 1px solid #000; }
                    table.rekap-table th { font-weight: bold; padding: 4px 1px; }
                    .bg-date { background-color: #ffedd5 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .bg-total { background-color: #d1fae5 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .bg-hadir { background-color: #fef08a !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                    .legend-footer { display: flex; justify-content: space-between; align-items: flex-start; font-size: 9.5px; line-height: 1.4; margin-top: 8px; }
                    .legend-table td { border: none; padding: 2px 6px 2px 0; }
                </style>
            </head>
            <body>
                <div class="header-container">
                    <div>
                        <div class="header-title">REKAPITULASI KEHADIRAN PENDIDIK DAN TENAGA KEPENDIDIKAN</div>
                        <div class="header-school">${this.escapeHtml(meta.nama_sekolah || 'SMA WACHID HASYIM 1 SURABAYA')}</div>
                        <table class="meta-table">
                            <tr><td style="width:70px;">Bulan</td><td>: ${this.escapeHtml(meta.bulan || '-')}</td></tr>
                        </table>
                    </div>
                    <div class="legend-box">
                        <table style="border:none; border-collapse:collapse;">
                            <tr><td style="font-weight:bold; width:16px;">A</td><td>:</td><td>Absen datang</td></tr>
                            <tr><td style="font-weight:bold;">B</td><td>:</td><td>Absen setelah istirahat</td></tr>
                            <tr><td style="font-weight:bold;">C</td><td>:</td><td>Absen pulang</td></tr>
                        </table>
                    </div>
                </div>

                <table class="rekap-table">
                    <thead>
                        <tr>
                            <th rowspan="2" style="width:24px; text-align:center;">NO</th>
                            <th rowspan="2" style="text-align:left; padding-left:6px;">NAMA PTK</th>
                            <th rowspan="2" style="text-align:left; padding-left:6px;">TUPOKSI</th>
                            ${datesThRow1}
                            <th colspan="3" class="bg-total" style="text-align:center;">TOTAL</th>
                            <th colspan="10" class="bg-hadir" style="text-align:center;">KEHADIRAN</th>
                        </tr>
                        <tr>
                            ${datesThRow2}
                            <th class="bg-total" style="width:24px; text-align:center;">A</th>
                            <th class="bg-total" style="width:24px; text-align:center;">B</th>
                            <th class="bg-total" style="width:24px; text-align:center;">C</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">TA</th>
                            <th class="bg-hadir" style="width:26px; text-align:center;">WH</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">H</th>
                            <th class="bg-hadir" style="width:22px; text-align:center;">T</th>
                            <th class="bg-hadir" style="width:22px; text-align:center;">S</th>
                            <th class="bg-hadir" style="width:22px; text-align:center;">I</th>
                            <th class="bg-hadir" style="width:22px; text-align:center;">A</th>
                            <th class="bg-hadir" style="width:28px; text-align:center;">DNS</th>
                            <th class="bg-hadir" style="width:24px; text-align:center;">TH</th>
                            <th class="bg-hadir" style="width:28px; text-align:center;">%</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>

                <div class="legend-footer" style="gap:24px;">
                    <div style="min-width:150px;">
                        <strong>Keterangan Singkatan :</strong>
                        <table class="legend-table" style="margin-top:4px;">
                            <tr><td style="width:34px; font-weight:bold;">WH</td><td>WAJIB HADIR</td></tr>
                            <tr><td style="font-weight:bold;">H</td><td>HADIR</td></tr>
                            <tr><td style="font-weight:bold;">T</td><td>TERLAMBAT</td></tr>
                            <tr><td style="font-weight:bold;">S</td><td>SAKIT</td></tr>
                            <tr><td style="font-weight:bold;">I</td><td>IZIN</td></tr>
                            <tr><td style="font-weight:bold;">A</td><td>ALPHA</td></tr>
                            <tr><td style="font-weight:bold;">D</td><td>DNS</td></tr>
                            <tr><td style="font-weight:bold;">TOT</td><td>TOTAL</td></tr>
                        </table>
                    </div>
                    <div style="flex:1; font-size:9px; border-left:1px solid #ccc; padding-left:14px;">
                        <div style="font-weight:bold; margin-bottom:6px;">Ketentuan Perhitungan</div>
                        <div style="display:flex; gap:10px; align-items:flex-start; margin-bottom:6px;">
                            <table style="border-collapse:collapse; font-size:8px; text-align:center; background:#d9ead3; flex-shrink:0;">
                                <tr><th colspan="3" style="border:1px solid #333; padding:1px 6px;">TOTAL</th></tr>
                                <tr><th style="border:1px solid #333; padding:1px 6px;">A</th><th style="border:1px solid #333; padding:1px 6px;">B</th><th style="border:1px solid #333; padding:1px 6px;">C</th></tr>
                            </table>
                            <div>Menghitung apakah absen datang, istirahat, dan pulang terisi. Jika terisi dengan variabel apapun (H, S, I, A, T, DNS), maka akan terhitung. Bagian ini berfungsi sebagai kontrol bahwa melakukan absensi 3x.</div>
                        </div>
                        <table class="legend-table" style="font-size:9px;">
                            <tr><td style="width:42px; font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">TA</td><td style="width:10px; text-align:center;">:</td><td>Terisi otomatis sesuai dengan <strong>DISTRIBUSI</strong> yang telah di tentukan pada e-jadwal</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">WH</td><td style="text-align:center;">:</td><td>Semua hari efektif pada bulan tersebut dikurangi dengan yang ada status TA (selama tidak ditentukan libur, terhitung wajib hadir).</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">H</td><td style="text-align:center;">:</td><td>Dihitung jika A dan C terisi T, H, atau d</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">T</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi T</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">S</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi S, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">I</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi I, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">A</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi A, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">DNS</td><td style="text-align:center;">:</td><td>Dihitung jika A terisi D, B dan C terisi otomatis sama</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">TH</td><td style="text-align:center;">:</td><td>Total Tidak Hadir (S + I + A)</td></tr>
                            <tr><td style="font-weight:bold; border:1px solid #666; background:#fff2cc; text-align:center;">%</td><td style="text-align:center;">:</td><td>(Hadir / Wajib Hadir) &times; 100%</td></tr>
                        </table>
                    </div>
                </div>

                <script>
                    window.onload = function() {
                        window.print();
                    };
                </script>
            </body>
            </html>
        `);
        printWin.document.close();
    },

    exportAbsensiGuruExcel() {
        const tgl_awal = $('#rekapGuruTglAwal').val() || '';
        const tgl_akhir = $('#rekapGuruTglAkhir').val() || '';

        const meta = this.state.rekapAbsensiGuruMeta || {};
        const curData = this.state.rekapAbsensiGuruData || [];
        const matches = (meta.tanggal_awal === tgl_awal && meta.tanggal_akhir === tgl_akhir && curData.length > 0);

        if (matches) {
            this._generateAndDownloadAbsensiGuruExcel(curData, meta);
            return;
        }

        // Auto-fetch data jika belum klik "Tampilkan Rekap" atau jika filter diganti
        const loader = EModal.loading('Menyiapkan file Excel Rekap Kehadiran Guru...');
        this.api(`absensi_guru.php?action=rekap&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}`).done(res => {
            EModal.close(loader);
            const newMeta = res.data || {};
            const newData = newMeta.rekap || [];
            this.state.rekapAbsensiGuruData = newData;
            this.state.rekapAbsensiGuruMeta = newMeta;

            if (!newData.length) {
                EModal.toast({ type: 'warning', title: 'Data Kosong', message: 'Tidak ada data guru untuk diekspor pada rentang tanggal ini.' });
                return;
            }
            this._generateAndDownloadAbsensiGuruExcel(newData, newMeta);
        }).fail(() => {
            EModal.close(loader);
            const fallbackUrl = this.moduleUrl + `api/absensi_guru.php?action=export_excel&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}&token=${encodeURIComponent(this.state.token || '')}`;
            window.location.href = fallbackUrl;
        });
    },

    _generateAndDownloadAbsensiGuruExcel(data, meta) {
        const effectiveDates = meta.effective_dates || [];
        const tgl_awal = meta.tanggal_awal || $('#rekapGuruTglAwal').val() || '';
        const tgl_akhir = meta.tanggal_akhir || $('#rekapGuruTglAkhir').val() || '';
        const bulanText = meta.bulan || '';
        const namaSekolah = meta.nama_sekolah || 'SMA WACHID HASYIM 1 SURABAYA';
        const filename = `Rekap_Kehadiran_Guru_${tgl_awal}_sd_${tgl_akhir}.xlsx`;
        const fallbackUrl = this.moduleUrl + `api/absensi_guru.php?action=export_excel&tanggal_awal=${tgl_awal}&tanggal_akhir=${tgl_akhir}&token=${encodeURIComponent(this.state.token || '')}`;

        this.loadSheetJS(() => {
            try {
                const valOrDash = (v) => (v && Number(v) > 0 ? Number(v) : '-');

                // --- SHEET 1: REKAP DETAIL PTK ---
                const wsDataDetail = [
                    ['REKAPITULASI KEHADIRAN PENDIDIK DAN TENAGA KEPENDIDIKAN'],
                    [namaSekolah.toUpperCase()],
                    [],
                    ['Bulan', `: ${bulanText}`, '', '', '', '', '', '', '', 'A', ':', 'Absen datang'],
                    ['', '', '', '', '', '', '', '', '', 'B', ':', 'Absen setelah istirahat'],
                    ['', '', '', '', '', '', '', '', '', 'C', ':', 'Absen pulang'],
                    []
                ];

                const hRow1 = ['NO', 'NAMA PTK', 'TUPOKSI'];
                effectiveDates.forEach(ed => {
                    hRow1.push(String(ed.day), '', '');
                });
                hRow1.push('TOTAL', '', '', 'KEHADIRAN', '', '', '', '', '', '', '', '', '');
                wsDataDetail.push(hRow1);

                const hRow2 = ['', '', ''];
                effectiveDates.forEach(() => {
                    hRow2.push('A', 'B', 'C');
                });
                hRow2.push('A', 'B', 'C', 'TA', 'WH', 'H', 'T', 'S', 'I', 'A', 'DNS', 'TH', '%');
                wsDataDetail.push(hRow2);

                data.forEach((t, idx) => {
                    const row = [
                        idx + 1,
                        t.nama || '',
                        t.tupoksi || '-'
                    ];

                    effectiveDates.forEach(ed => {
                        const d = (t.daily && t.daily[ed.date]) ? t.daily[ed.date] : {};
                        row.push(d.a || '', d.b || '', d.c || '');
                    });

                    row.push(
                        Number(t.tot_a ?? 0),
                        Number(t.tot_b ?? 0),
                        Number(t.tot_c ?? 0),
                        Number(t.ta ?? 0),
                        Number(t.wh ?? 0),
                        Number(t.hadir ?? 0),
                        valOrDash(t.terlambat),
                        valOrDash(t.sakit),
                        valOrDash(t.izin),
                        valOrDash(t.alpha),
                        valOrDash(t.dns),
                        Number(t.th ?? 0),
                        Number(t.persentase ?? 0)
                    );
                    wsDataDetail.push(row);
                });

                wsDataDetail.push([]);
                wsDataDetail.push(['Keterangan Singkatan :', '', '', 'Ketentuan Perhitungan']);
                wsDataDetail.push(['WH', 'WAJIB HADIR', '', 'TOTAL (A, B, C)', 'Menghitung apakah absen datang, istirahat, dan pulang terisi (H, S, I, A, T, DNS)']);
                wsDataDetail.push(['H', 'HADIR', '', 'TA', 'Terisi otomatis sesuai dengan DISTRIBUSI yang telah di tentukan pada e-jadwal']);
                wsDataDetail.push(['T', 'TERLAMBAT', '', 'WH', 'Semua hari efektif pada bulan tersebut dikurangi dengan yang ada status TA (selama tidak libur)']);
                wsDataDetail.push(['S', 'SAKIT', '', 'H', 'Dihitung jika A dan C terisi T, H, atau d']);
                wsDataDetail.push(['I', 'IZIN', '', 'T', 'Dihitung jika A terisi T']);
                wsDataDetail.push(['A', 'ALPHA', '', 'S / I / A / DNS', 'Dihitung jika A terisi S / I / A / D, B dan C terisi otomatis sama']);
                wsDataDetail.push(['D', 'DNS', '', 'TH', 'Total Tidak Hadir (S + I + A)']);
                wsDataDetail.push(['TOT', 'TOTAL', '', '%', '(Hadir / Wajib Hadir) * 100%']);

                const wsDetail = XLSX.utils.aoa_to_sheet(wsDataDetail);

                const numDates = effectiveDates.length;
                const mergesDetail = [
                    { s: { r: 7, c: 0 }, e: { r: 8, c: 0 } },
                    { s: { r: 7, c: 1 }, e: { r: 8, c: 1 } },
                    { s: { r: 7, c: 2 }, e: { r: 8, c: 2 } }
                ];
                for (let i = 0; i < numDates; i++) {
                    const cStart = 3 + (i * 3);
                    mergesDetail.push({ s: { r: 7, c: cStart }, e: { r: 7, c: cStart + 2 } });
                }
                const cTot = 3 + (numDates * 3);
                mergesDetail.push({ s: { r: 7, c: cTot }, e: { r: 7, c: cTot + 2 } });
                const cKeh = cTot + 3;
                mergesDetail.push({ s: { r: 7, c: cKeh }, e: { r: 7, c: cKeh + 9 } });
                wsDetail['!merges'] = mergesDetail;

                const colsDetail = [
                    { wch: 5 },  // NO
                    { wch: 34 }, // NAMA PTK
                    { wch: 24 }  // TUPOKSI
                ];
                for (let i = 0; i < numDates; i++) {
                    colsDetail.push({ wch: 4 }, { wch: 4 }, { wch: 4 });
                }
                colsDetail.push({ wch: 5 }, { wch: 5 }, { wch: 5 }); // TOTAL
                colsDetail.push({ wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 6 }, { wch: 5 }, { wch: 6 }); // KEHADIRAN
                wsDetail['!cols'] = colsDetail;

                // --- SHEET 2: REKAP RINGKASAN PTK ---
                const wsDataRingkasan = [
                    ['REKAPITULASI KEHADIRAN PENDIDIK DAN TENAGA KEPENDIDIKAN'],
                    [namaSekolah.toUpperCase()],
                    [],
                    ['Bulan', `: ${bulanText}`],
                    []
                ];

                wsDataRingkasan.push([
                    'NO', 'NAMA PTK', 'TUPOKSI',
                    'TOTAL', '', '',
                    'KEHADIRAN', '', '', '', '', '', '', '', '', ''
                ]);

                wsDataRingkasan.push([
                    '', '', '',
                    'A', 'B', 'C',
                    'TA', 'WH', 'H', 'T', 'S', 'I', 'A', 'DNS', 'TH', '%'
                ]);

                data.forEach((t, idx) => {
                    wsDataRingkasan.push([
                        idx + 1,
                        t.nama || '',
                        t.tupoksi || '-',
                        Number(t.tot_a ?? 0),
                        Number(t.tot_b ?? 0),
                        Number(t.tot_c ?? 0),
                        Number(t.ta ?? 0),
                        Number(t.wh ?? 0),
                        Number(t.hadir ?? 0),
                        valOrDash(t.terlambat),
                        valOrDash(t.sakit),
                        valOrDash(t.izin),
                        valOrDash(t.alpha),
                        valOrDash(t.dns),
                        Number(t.th ?? 0),
                        Number(t.persentase ?? 0)
                    ]);
                });

                wsDataRingkasan.push([]);
                wsDataRingkasan.push(['Keterangan Singkatan :']);
                wsDataRingkasan.push(['WH', 'WAJIB HADIR']);
                wsDataRingkasan.push(['H', 'HADIR']);
                wsDataRingkasan.push(['T', 'TERLAMBAT']);
                wsDataRingkasan.push(['S', 'SAKIT']);
                wsDataRingkasan.push(['I', 'IZIN']);
                wsDataRingkasan.push(['A', 'ALPHA']);
                wsDataRingkasan.push(['D', 'DNS']);
                wsDataRingkasan.push(['TOT', 'TOTAL']);

                const wsRingkasan = XLSX.utils.aoa_to_sheet(wsDataRingkasan);
                wsRingkasan['!merges'] = [
                    { s: { r: 5, c: 0 }, e: { r: 6, c: 0 } },
                    { s: { r: 5, c: 1 }, e: { r: 6, c: 1 } },
                    { s: { r: 5, c: 2 }, e: { r: 6, c: 2 } },
                    { s: { r: 5, c: 3 }, e: { r: 5, c: 5 } },
                    { s: { r: 5, c: 6 }, e: { r: 5, c: 15 } }
                ];
                wsRingkasan['!cols'] = [
                    { wch: 5 },  // NO
                    { wch: 34 }, // NAMA PTK
                    { wch: 24 }, // TUPOKSI
                    { wch: 5 }, { wch: 5 }, { wch: 5 }, // TOTAL A, B, C
                    { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 5 }, { wch: 6 }, { wch: 5 }, { wch: 6 } // KEHADIRAN
                ];

                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, wsDetail, "Rekap Detail");
                XLSX.utils.book_append_sheet(wb, wsRingkasan, "Rekap Ringkasan");

                this.downloadExcelWorkbook(wb, filename, fallbackUrl);
                EModal.toast({ type: 'success', title: 'Berhasil', message: 'File Excel rekap kehadiran guru berhasil diunduh (Sheet Detail & Ringkasan).' });
            } catch (err) {
                console.error('Export PTK Excel error, redirecting to server...', err);
                window.location.href = fallbackUrl;
            }
        });
    },
    showSettingWaktuGuruModal() {
        this.api('absensi_guru.php?action=get_settings').done(res => {
            const data = res.data || {};
            const curMasuk = data.waktu_terlambat || '06:30';
            const curIstMulai = data.waktu_istirahat_mulai || '12:00';
            const curIstSelesai = data.waktu_istirahat_selesai || '13:00';
            const curPulang = data.waktu_pulang || '15:30';
            const curMulPulang = data.wa_mulai_pulang || '13:00';
            const curCutMasuk = data.wa_cutoff_masuk || '06:30';
            const curCutPulang = data.wa_cutoff_pulang || '17:00';

            const uniqueId = 'settingJamGuru_' + Date.now();
            const idIstMulai = 'settingIstMulaiGuru_' + Date.now();
            const idIstSelesai = 'settingIstSelesaiGuru_' + Date.now();
            const idPulang = 'settingPulangGuru_' + Date.now();
            const idCutoffMasuk = 'settingCutoffMasuk_' + Date.now();
            const idCutoffPulang = 'settingCutoffPulang_' + Date.now();
            const idMulaiPulang = 'settingMulaiPulang_' + Date.now();

            EModal.form({
                title: '⚙️ Pengaturan Jam Absensi & Broadcast WA Guru (3 Sesi)',
                size: 'md',
                form: `
                    <!-- Sesi 1: Masuk -->
                    <div style="background:#f8fafc; padding:12px 14px; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:14px;">
                        <h4 style="margin:0 0 8px 0; color:#1e293b; font-size:0.95rem;">🌅 Sesi Absen Masuk Guru</h4>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Batas Jam Masuk / Terlambat</label>
                                <input type="text" class="form-input-acad" id="${uniqueId}" value="${curMasuk}" placeholder="06:30" maxlength="5">
                            </div>
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Batas Auto WA Pagi</label>
                                <input type="text" class="form-input-acad" id="${idCutoffMasuk}" value="${curCutMasuk}" placeholder="06:30" maxlength="5">
                            </div>
                        </div>
                        <small class="text-muted" style="margin-top:4px; display:block;">Guru tap setelah jam ini otomatis berstatus <strong>Terlambat</strong>.</small>
                    </div>

                    <!-- Sesi 2: Istirahat -->
                    <div style="background:#f8fafc; padding:12px 14px; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:14px;">
                        <h4 style="margin:0 0 8px 0; color:#1e293b; font-size:0.95rem;">☕ Sesi Absen Istirahat Guru</h4>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Jam Mulai Istirahat</label>
                                <input type="text" class="form-input-acad" id="${idIstMulai}" value="${curIstMulai}" placeholder="12:00" maxlength="5">
                            </div>
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Jam Selesai Istirahat</label>
                                <input type="text" class="form-input-acad" id="${idIstSelesai}" value="${curIstSelesai}" placeholder="13:00" maxlength="5">
                            </div>
                        </div>
                        <small class="text-muted" style="margin-top:4px; display:block;">Tap mesin pada rentang ini ditampung sebagai <strong>Absen Istirahat Guru</strong>.</small>
                    </div>

                    <!-- Sesi 3: Pulang -->
                    <div style="background:#f8fafc; padding:12px 14px; border:1px solid #e2e8f0; border-radius:8px;">
                        <h4 style="margin:0 0 8px 0; color:#1e293b; font-size:0.95rem;">🏠 Sesi Absen Pulang Guru</h4>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:10px;">
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Jam Pulang Guru</label>
                                <input type="text" class="form-input-acad" id="${idPulang}" value="${curPulang}" placeholder="15:30" maxlength="5">
                            </div>
                            <div class="form-group-acad" style="margin-bottom:0;">
                                <label class="form-label-acad">Mulai Tap Pulang Mesin</label>
                                <input type="text" class="form-input-acad" id="${idMulaiPulang}" value="${curMulPulang}" placeholder="13:00" maxlength="5">
                            </div>
                        </div>
                        <div class="form-group-acad" style="margin-bottom:0;">
                            <label class="form-label-acad">Waktu Auto Broadcast WA Pulang</label>
                            <input type="text" class="form-input-acad" id="${idCutoffPulang}" value="${curCutPulang}" placeholder="17:00" maxlength="5">
                            <small class="text-muted" style="margin-top:4px; display:block;">Laporan WA sore dikirim otomatis ke grup pada jam ini (disarankan: 16:00 - 16:30).</small>
                        </div>
                    </div>
                `,
                confirmText: 'Simpan Semua Pengaturan',
                cancelText: 'Batal',
                onConfirm: () => {
                    const waktu = $('#' + uniqueId).val().trim();
                    const istMulai = $('#' + idIstMulai).val().trim();
                    const istSelesai = $('#' + idIstSelesai).val().trim();
                    const pulang = $('#' + idPulang).val().trim();
                    const cutMasuk = $('#' + idCutoffMasuk).val().trim();
                    const cutPulang = $('#' + idCutoffPulang).val().trim();
                    const mulPulang = $('#' + idMulaiPulang).val().trim();

                    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
                    if (!timeRegex.test(waktu) || !timeRegex.test(istMulai) || !timeRegex.test(istSelesai) || !timeRegex.test(pulang)) {
                        EModal.toast({ type: 'error', title: 'Format Salah', message: 'Harap gunakan format 24 jam yang valid (HH:MM), contoh: 06:30 atau 15:30' });
                        return false;
                    }

                    const fd = new FormData();
                    fd.append('waktu_terlambat', waktu);
                    fd.append('waktu_istirahat_mulai', istMulai);
                    fd.append('waktu_istirahat_selesai', istSelesai);
                    fd.append('waktu_pulang', pulang);
                    if (cutMasuk) fd.append('wa_cutoff_masuk', cutMasuk);
                    if (cutPulang) fd.append('wa_cutoff_pulang', cutPulang);
                    if (mulPulang) fd.append('wa_mulai_pulang', mulPulang);

                    this.api('absensi_guru.php?action=save_settings', { 
                        method: 'POST', 
                        data: fd,
                        contentType: false,
                        processData: false
                    }).done(res => {
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        this.state.guruSettings = res.data;
                        this.updateAbsensiGuruBannerText();
                        this.loadAbsensiGuruTable();
                        if ($('#absensiGuruTabRekap').is(':visible')) {
                            this.loadAbsensiGuruRekapTable();
                        }
                        EModal.closeAll();
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan.' });
                    });
                    
                    return false;
                }
            });
        });
    },

    // ==================== KETIDAKHADIRAN GURU VIEW ====================
    renderKetidakhadiran($container) {
        const today = Curriculum.getLocalDateStr();
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header">
                    <div><h3>❌ Ketidakhadiran Guru</h3><p class="acad-subtitle">Catat ketidakhadiran guru (Izin/Sakit).</p></div>
                    <div class="acad-toolbar">
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.showKetidakhadiranForm()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Input Ketidakhadiran
                        </button>
                    </div>
                </div>
                <div class="acad-card-body">
                    <div class="filter-bar">
                        <div class="filter-item"><label>Tanggal</label><input type="date" class="form-input-acad" id="ketidakhadiranTgl" value="${today}"></div>
                        <div class="filter-item"><label>Sampai</label><input type="date" class="form-input-acad" id="ketidakhadiranTglEnd" value="${today}"></div>
                        <div class="filter-item" style="display:flex;gap:6px;flex-wrap:wrap;">
                            <button class="btn-acad btn-acad-primary" onclick="Curriculum.loadKetidakhadiranTable()">🔍 Tampilkan</button>
                            <button class="btn-acad btn-acad-outline" onclick="$('#ketidakhadiranTgl').val('${today}');$('#ketidakhadiranTglEnd').val('${today}');Curriculum.loadKetidakhadiranTable();">Hari Ini</button>
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.printRekapKetidakhadiran()">🖨️ Cetak Rekap</button>
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.exportRekapKetidakhadiranExcel()" style="color:#15803d;border-color:#86efac;">📥 Excel</button>
                        </div>
                    </div>
                    <div id="ketidakhadiranRekapWrap" style="margin-bottom:14px;"></div>
                    <div id="ketidakhadiranTableWrapper"><div class="skeleton-module" style="height:200px;"></div></div>
                </div>
            </div>
        `);
        this.loadKetidakhadiranTable();
    },

    loadKetidakhadiranTable() {
        const tgl = $('#ketidakhadiranTgl').val() || Curriculum.getLocalDateStr();
        const tglEnd = $('#ketidakhadiranTglEnd').val() || tgl;
        this.api(`ketidakhadiran.php?action=rekap&tanggal=${encodeURIComponent(tgl)}&tanggal_akhir=${encodeURIComponent(tglEnd)}`).done(rk => {
            const list = (rk && rk.data) || [];
            this.state.ketidakhadiranRekap = list;
            if (!list.length) {
                $('#ketidakhadiranRekapWrap').empty();
                return;
            }
            const tot = list.reduce((a, r) => ({
                izin: a.izin + (parseInt(r.izin, 10) || 0),
                sakit: a.sakit + (parseInt(r.sakit, 10) || 0),
                cuti: a.cuti + (parseInt(r.cuti, 10) || 0),
                tugas: a.tugas + (parseInt(r.tugas, 10) || 0),
                lainnya: a.lainnya + (parseInt(r.lainnya, 10) || 0),
                total: a.total + (parseInt(r.total, 10) || 0)
            }), { izin: 0, sakit: 0, cuti: 0, tugas: 0, lainnya: 0, total: 0 });
            $('#ketidakhadiranRekapWrap').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;">
                    <div style="background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:8px 12px;"><div style="font-size:10px;font-weight:700;color:#92400e;">IZIN</div><div style="font-size:18px;font-weight:800;color:#78350f;">${tot.izin}</div></div>
                    <div style="background:#fee2e2;border:1px solid #fecaca;border-radius:10px;padding:8px 12px;"><div style="font-size:10px;font-weight:700;color:#b91c1c;">SAKIT</div><div style="font-size:18px;font-weight:800;color:#7f1d1d;">${tot.sakit}</div></div>
                    <div style="background:#e0f2fe;border:1px solid #bae6fd;border-radius:10px;padding:8px 12px;"><div style="font-size:10px;font-weight:700;color:#0369a1;">CUTI</div><div style="font-size:18px;font-weight:800;color:#0c4a6e;">${tot.cuti}</div></div>
                    <div style="background:#ede9fe;border:1px solid #ddd6fe;border-radius:10px;padding:8px 12px;"><div style="font-size:10px;font-weight:700;color:#6d28d9;">TUGAS</div><div style="font-size:18px;font-weight:800;color:#4c1d95;">${tot.tugas}</div></div>
                    <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:10px;padding:8px 12px;"><div style="font-size:10px;font-weight:700;color:#475569;">LAINNYA</div><div style="font-size:18px;font-weight:800;color:#0f172a;">${tot.lainnya}</div></div>
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:8px 12px;"><div style="font-size:10px;font-weight:700;color:#15803d;">TOTAL AKTIF</div><div style="font-size:18px;font-weight:800;color:#14532d;">${tot.total}</div></div>
                </div>
            `);
        });
        this.api(`ketidakhadiran.php?action=list&tanggal=${tgl}&tanggal_akhir=${tglEnd}`).done(res => {
            const data = res.data || [];
            if (!data.length) {
                $('#ketidakhadiranTableWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3><p>Belum ada catatan ketidakhadiran pada tanggal ini.</p></div>`);
                return;
            }
            const rows = data.map((k, idx) => {
                const status = k.status || 'Pending';
                let statusBadge = '';
                if (status === 'Approved') {
                    statusBadge = '<span class="badge badge-success">Approved</span>';
                } else if (status === 'Rejected') {
                    statusBadge = '<span class="badge badge-danger">Rejected</span>';
                } else {
                    statusBadge = '<span class="badge badge-warning">Pending</span>';
                }

                let actionBtns = '';
                if (status === 'Pending') {
                    actionBtns = `
                        <button class="btn-icon success" title="Approve" onclick="Curriculum.updateKetidakhadiranStatus(${k.id}, 'Approved')" style="margin-right:4px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="16" height="16"><polyline points="20 6 9 17 4 12"/></svg>
                        </button>
                        <button class="btn-icon danger" title="Reject" onclick="Curriculum.updateKetidakhadiranStatus(${k.id}, 'Rejected')" style="margin-right:4px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="16" height="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>`;
                } else {
                    actionBtns = `
                        <button class="btn-icon" title="Reset ke Pending" onclick="Curriculum.updateKetidakhadiranStatus(${k.id}, 'Pending')" style="margin-right:4px; color:#6366f1;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                        </button>`;
                }
                actionBtns += `<button class="btn-icon danger" title="Hapus" onclick="Curriculum.deleteKetidakhadiran(${k.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>`;

                const jamBadge = (k.izin_jam_mode === 'selected' && k.izin_jam_list)
                    ? `<span class="badge badge-info">Jam ke-${this.escapeHtml(String(k.izin_jam_list).split(',').join(', '))}</span>`
                    : `<span class="badge" style="background:#f1f5f9;color:#475569;">Seluruh Jam</span>`;

                return `
                <tr class="fade-in" style="animation-delay:${idx*0.03}s">
                    <td>${this.escapeHtml(k.tanggal)}</td>
                    <td><strong>${this.escapeHtml(k.guru_nama)}</strong></td>
                    <td><span class="badge ${k.jenis === 'Sakit' ? 'badge-danger' : k.jenis === 'Cuti' ? 'badge-info' : 'badge-warning'}">${this.escapeHtml(k.jenis)}</span></td>
                    <td>${jamBadge}</td>
                    <td>${this.escapeHtml(k.catatan || '-')}</td>
                    <td>${statusBadge}</td>
                    <td style="white-space:nowrap;">${actionBtns}</td>
                </tr>`;
            }).join('');
            $('#ketidakhadiranTableWrapper').html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Tanggal</th><th>Guru</th><th>Jenis</th><th>Jam Belajar</th><th>Catatan</th><th>Status</th><th style="width:130px;">Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        });
    },

    printRekapKetidakhadiran() {
        const list = this.state.ketidakhadiranRekap || [];
        if (!list.length) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Belum ada data rekap ketidakhadiran untuk periode ini.' });
            return;
        }
        const tgl = $('#ketidakhadiranTgl').val() || Curriculum.getLocalDateStr();
        const tglEnd = $('#ketidakhadiranTglEnd').val() || tgl;
        const school = this.state.school || {};
        const kopImg = school.kop_surat ? `<img src="${this.baseUrl}${String(school.kop_surat).replace(/^\/+/, '')}" style="max-width:100%;max-height:105px;margin-bottom:6px;object-fit:contain;">` : '';
        const rowsHtml = list.map((r, i) => `
            <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td>${this.escapeHtml(r.guru_nama)}</td>
                <td style="text-align:center;">${this.escapeHtml(r.nik || '-')}</td>
                <td style="text-align:center;">${r.izin || 0}</td>
                <td style="text-align:center;">${r.sakit || 0}</td>
                <td style="text-align:center;">${r.cuti || 0}</td>
                <td style="text-align:center;">${r.tugas || 0}</td>
                <td style="text-align:center;">${r.lainnya || 0}</td>
                <td style="text-align:center;font-weight:bold;">${r.total || 0}</td>
            </tr>`).join('');
        const w = window.open('', '_blank');
        w.document.write(`<!DOCTYPE html><html><head><title>Rekap Ketidakhadiran Guru</title><style>
            @page { size: A4 portrait; margin: 14mm; }
            body { font-family: Arial, sans-serif; font-size: 11px; color: #0f172a; }
            .kop { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #334155; padding: 6px 7px; }
            th { background: #e2e8f0; }
            .sign { margin-top: 28px; display: flex; justify-content: flex-end; }
        </style></head><body>
            <div class="kop">${kopImg}<h2 style="margin:0;font-size:15px;text-transform:uppercase;">${this.escapeHtml(school.nama || 'E-Portal Sekolah')}</h2></div>
            <h3 style="text-align:center;margin:4px 0;">REKAPITULASI KETIDAKHADIRAN GURU / PTK</h3>
            <p style="text-align:center;margin:2px 0 10px;color:#475569;">Periode: ${this.escapeHtml(tgl)} s.d. ${this.escapeHtml(tglEnd)} (Tidak termasuk status Rejected)</p>
            <table>
                <thead><tr><th style="width:36px;">No</th><th>Nama Guru / PTK</th><th>NIP / Username</th><th>Izin</th><th>Sakit</th><th>Cuti</th><th>Tugas</th><th>Lainnya</th><th>Total</th></tr></thead>
                <tbody>${rowsHtml}</tbody>
            </table>
            <div class="sign"><div style="text-align:center;min-width:210px;">Mengetahui,<br>Kepala Sekolah<br><br><br><br><strong><u>${this.escapeHtml(school.kepala_sekolah || '_______________________')}</u></strong></div></div>
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
        w.document.close();
    },

    exportRekapKetidakhadiranExcel() {
        const list = this.state.ketidakhadiranRekap || [];
        if (!list.length) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Belum ada data rekap ketidakhadiran.' });
            return;
        }
        const tgl = $('#ketidakhadiranTgl').val() || Curriculum.getLocalDateStr();
        const tglEnd = $('#ketidakhadiranTglEnd').val() || tgl;
        const rowsHtml = list.map((r, i) => `<tr><td>${i+1}</td><td>${this.escapeHtml(r.guru_nama)}</td><td>${this.escapeHtml(r.nik||'-')}</td><td>${r.izin||0}</td><td>${r.sakit||0}</td><td>${r.cuti||0}</td><td>${r.tugas||0}</td><td>${r.lainnya||0}</td><td>${r.total||0}</td></tr>`).join('');
        const html = `\uFEFF<html><head><meta charset="UTF-8"></head><body><h3>Rekap Ketidakhadiran Guru (${this.escapeHtml(tgl)} s.d. ${this.escapeHtml(tglEnd)})</h3><table border="1"><thead><tr><th>No</th><th>Nama Guru</th><th>NIP/Username</th><th>Izin</th><th>Sakit</th><th>Cuti</th><th>Tugas</th><th>Lainnya</th><th>Total</th></tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`;
        const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Rekap_Ketidakhadiran_${tgl}_sd_${tglEnd}.xls`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    },

    showKetidakhadiranForm() {
        const today = Curriculum.getLocalDateStr();
        const loader = EModal.loading('Memuat data guru...');
        const self = this;

        this.api('ketidakhadiran.php?action=guru_list').done(res => {
            EModal.close(loader);
            const teachers = res.data || [];

            EModal.form({
                title: 'Input Ketidakhadiran Guru / PTK',
                size: 'md',
                form: `
                    <style>
                        .acad-cs-container { position: relative; width: 100%; }
                        .acad-cs-btn {
                            display: flex; align-items: center; justify-content: space-between;
                            width: 100%; padding: 9px 13px; background: #f8fafc; border: 1.5px solid #cbd5e1;
                            border-radius: 10px; cursor: pointer; transition: all 0.2s ease;
                        }
                        .acad-cs-btn:hover { border-color: #7c3aed; background: #ffffff; }
                        .acad-cs-btn.active { border-color: #7c3aed; background: #ffffff; box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.12); }
                        .acad-cs-btn.active svg { transform: rotate(180deg); }
                        .acad-cs-btn svg { transition: transform 0.2s ease; color: #64748b; flex-shrink: 0; }
                        .acad-cs-dropdown { 
                            display: none; position: absolute; top: calc(100% + 6px); left: 0; right: 0; 
                            background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 12px; 
                            box-shadow: 0 12px 30px rgba(0,0,0,0.18); z-index: 999999; overflow: hidden;
                        }
                        .acad-cs-search-wrap { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; background: #f8fafc; }
                        .acad-cs-search-input { 
                            width: 100%; padding: 8px 12px; height: 38px; border-radius: 8px; 
                            border: 1.5px solid #cbd5e1; font-size: 0.88rem; outline: none; background: #ffffff; 
                        }
                        .acad-cs-search-input:focus { border-color: #7c3aed; box-shadow: 0 0 0 2px rgba(124,58,237,0.12); }
                        .acad-cs-list { max-height: 220px; overflow-y: auto; padding: 4px 0; }
                        .acad-cs-option { padding: 9px 14px; cursor: pointer; border-bottom: 1px solid #f8fafc; transition: all 0.15s; }
                        .acad-cs-option:hover { background: #f5f3ff; }
                        .acad-cs-option.selected { background: #ede9fe; font-weight: 600; }
                        .acad-cs-opt-main { font-weight: 600; color: #1e293b; font-size: 0.9rem; }
                        .acad-cs-opt-sub { font-size: 0.76rem; color: #64748b; margin-top: 2px; }
                    </style>

                    <!-- Tanggal -->
                    <div class="form-group-acad" style="margin-bottom:16px;">
                        <label class="form-label-acad">Tanggal Ketidakhadiran <span style="color:#ef4444">*</span></label>
                        <input type="date" class="form-input-acad" id="fKetTgl" value="${today}">
                    </div>

                    <!-- Dropdown Guru Searchable -->
                    <div class="form-group-acad" style="margin-bottom:16px;">
                        <label class="form-label-acad">Pilih Guru / PTK <span style="color:#ef4444">*</span></label>
                        <div class="acad-cs-container" id="csKetGuruContainer">
                            <div class="acad-cs-btn" id="csKetGuruBtn">
                                <span class="acad-cs-btn-text" style="color:#64748b;">Pilih Guru / PTK...</span>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                            </div>
                            <div class="acad-cs-dropdown" id="csKetGuruDropdown">
                                <div class="acad-cs-search-wrap">
                                    <input type="text" class="acad-cs-search-input" id="csKetGuruSearch" placeholder="Cari nama guru atau NIP..." autocomplete="off">
                                </div>
                                <div class="acad-cs-list" id="csKetGuruList"></div>
                            </div>
                            <input type="hidden" id="fKetGuruId" value="">
                        </div>
                    </div>

                    <!-- Jenis Ketidakhadiran -->
                    <div class="form-group-acad" style="margin-bottom:16px;">
                        <label class="form-label-acad">Jenis Ketidakhadiran <span style="color:#ef4444">*</span></label>
                        <select class="form-select-acad" id="fKetJenis">
                            <option value="Izin">Izin</option>
                            <option value="Sakit">Sakit</option>
                            <option value="Cuti">Cuti</option>
                            <option value="Tugas">Tugas Dinas / Luar</option>
                            <option value="Lainnya">Lainnya</option>
                        </select>
                    </div>

                    <!-- Pilihan Jam Belajar -->
                    <div class="form-group-acad" style="margin-bottom:16px;">
                        <label class="form-label-acad">Pilihan Jam Belajar</label>
                        <div style="display:flex;gap:12px;margin-bottom:8px;">
                            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;font-weight:600;">
                                <input type="radio" name="fKetJamMode" value="all" checked onchange="$('#fKetJamListWrap').hide()"> Seluruh Jam
                            </label>
                            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:0.85rem;font-weight:600;">
                                <input type="radio" name="fKetJamMode" value="selected" onchange="$('#fKetJamListWrap').show()"> Pilih Jam
                            </label>
                        </div>
                        <div id="fKetJamListWrap" style="display:none;background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:10px;">
                            <div id="fKetJamHint" style="font-size:0.76rem;color:#64748b;margin-bottom:6px;">Centang jam belajar yang ditinggalkan:</div>
                            <div id="fKetJamCheckboxes" style="display:flex;flex-wrap:wrap;gap:6px;">
                                ${[1,2,3,4,5,6,7,8,9,10].map(n => `<label style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;background:#fff;border:1px solid #cbd5e1;border-radius:7px;font-size:0.8rem;font-weight:700;cursor:pointer;"><input type="checkbox" class="f-ket-jam-cb" value="${n}"> Jam ${n}</label>`).join('')}
                            </div>
                        </div>
                    </div>

                    <!-- Catatan / Keterangan -->
                    <div class="form-group-acad" style="margin-bottom:16px;">
                        <label class="form-label-acad">Catatan / Alasan</label>
                        <textarea class="form-input-acad" id="fKetCatatan" rows="3" placeholder="Contoh: Sakit demam / Mengikuti kegiatan dinas MGMP..."></textarea>
                    </div>
                `,
                confirmText: 'Simpan',
                onRender: () => {
                    const $body = $('#csKetGuruContainer').closest('.emodal-body');
                    if ($body.length) {
                        $body.css({ 'overflow': 'visible', 'position': 'relative' });
                    }

                    // Build list of teachers
                    let listHtml = '';
                    teachers.forEach(t => {
                        const nameEsc = self.escapeHtml(t.nama_lengkap);
                        const nipEsc = self.escapeHtml(t.username || '-');
                        listHtml += `
                            <div class="acad-cs-option" data-val="${t.id}" data-text="${nameEsc}">
                                <div class="acad-cs-opt-main">👤 ${nameEsc}</div>
                                <div class="acad-cs-opt-sub">NIP / ID: ${nipEsc}</div>
                            </div>
                        `;
                    });
                    if (!teachers.length) {
                        listHtml = `<div style="padding:16px; text-align:center; color:#94a3b8; font-size:0.85rem;">Tidak ada data guru ditemukan</div>`;
                    }
                    $('#csKetGuruList').html(listHtml);

                    // Pre-select current logged-in teacher if applicable
                    const loggedInUser = window.CURRICULUM_CONFIG?.user;
                    if (loggedInUser && loggedInUser.role === 'guru') {
                        const found = teachers.find(t => +t.id === +loggedInUser.id);
                        if (found) {
                            $('#fKetGuruId').val(found.id);
                            $('#csKetGuruBtn .acad-cs-btn-text').text(found.nama_lengkap).css('color', '#1e293b');
                            $(`#csKetGuruList .acad-cs-option[data-val="${found.id}"]`).addClass('selected');
                        }
                    }

                    // Dropdown click & toggle handler
                    $('#csKetGuruBtn').off('click').on('click', function(e) {
                        e.stopPropagation();
                        const $dropdown = $('#csKetGuruDropdown');
                        const isVisible = $dropdown.is(':visible');
                        $('.acad-cs-dropdown').hide();
                        $('.acad-cs-btn').removeClass('active');
                        if (!isVisible) {
                            $(this).addClass('active');
                            $dropdown.show();
                            $('#csKetGuruSearch').val('').trigger('input').focus();
                        }
                    });

                    // Search filtering
                    $('#csKetGuruSearch').off('input').on('input', function() {
                        const term = $(this).val().toLowerCase().trim();
                        $('#csKetGuruList .acad-cs-option').each(function() {
                            const text = $(this).text().toLowerCase();
                            $(this).toggle(text.includes(term));
                        });
                    });

                    const refreshKetJamSlots = () => {
                        const gid = $('#fKetGuruId').val();
                        const tgl = $('#fKetTgl').val();
                        if (!gid || !tgl) return;
                        $('#fKetJamHint').text('Memuat jadwal aktual guru...');
                        self.api(`ketidakhadiran.php?action=guru_schedule_by_date&guru_id=${encodeURIComponent(gid)}&tanggal=${encodeURIComponent(tgl)}`).done(sr => {
                            const d = (sr && sr.data) || {};
                            const tSlots = d.teacher_slots || [];
                            const allSlots = d.all_slots || [];
                            if (tSlots.length) {
                                $('#fKetJamHint').html(`Jadwal mengajar aktual hari <strong>${self.escapeHtml(d.hari || '')}</strong> (${tSlots.length} slot):`);
                                $('#fKetJamCheckboxes').html(tSlots.map(s => `<label style="display:inline-flex;align-items:center;gap:5px;padding:5px 9px;background:#fff;border:1px solid #93c5fd;border-radius:7px;font-size:0.78rem;font-weight:700;cursor:pointer;"><input type="checkbox" class="f-ket-jam-cb" value="${s.jam_ke}"> Jam ${s.jam_ke} <small style="font-weight:500;color:#475569;">(${self.escapeHtml(s.nama_kelas || '')}${s.nama_mapel ? ' - ' + self.escapeHtml(s.nama_mapel) : ''})</small></label>`).join(''));
                            } else if (allSlots.length) {
                                $('#fKetJamHint').html(`ℹ️ Guru belum memiliki jadwal KBM terplot pada hari <strong>${self.escapeHtml(d.hari || '')}</strong>. Menampilkan semua jam pembelajaran:`);
                                $('#fKetJamCheckboxes').html(allSlots.map(s => `<label style="display:inline-flex;align-items:center;gap:4px;padding:4px 9px;background:#fff;border:1px solid #cbd5e1;border-radius:7px;font-size:0.8rem;font-weight:700;cursor:pointer;"><input type="checkbox" class="f-ket-jam-cb" value="${s.jam_ke}"> Jam ${s.jam_ke}</label>`).join(''));
                            }
                        });
                    };

                    $('#fKetTgl').off('change.ketJam').on('change.ketJam', refreshKetJamSlots);
                    $('input[name="fKetJamMode"]').off('change.ketJam').on('change.ketJam', function() {
                        if ($(this).val() === 'selected') refreshKetJamSlots();
                    });

                    // Option click
                    $('#csKetGuruList').off('click', '.acad-cs-option').on('click', '.acad-cs-option', function() {
                        const val = $(this).data('val');
                        const text = $(this).data('text');
                        $('#fKetGuruId').val(val);
                        $('#csKetGuruBtn .acad-cs-btn-text').text(text).css('color', '#1e293b');
                        $('#csKetGuruList .acad-cs-option').removeClass('selected');
                        $(this).addClass('selected');
                        $('#csKetGuruDropdown').hide();
                        $('#csKetGuruBtn').removeClass('active');
                        refreshKetJamSlots();
                    });

                    // Click outside to close dropdown
                    $(document).off('click.ketGuruCs').on('click.ketGuruCs', function(e) {
                        if (!$(e.target).closest('#csKetGuruContainer').length) {
                            $('#csKetGuruDropdown').hide();
                            $('#csKetGuruBtn').removeClass('active');
                        }
                    });
                },
                onConfirm: () => {
                    const guruId = $('#fKetGuruId').val();
                    if (!guruId) {
                        EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Guru wajib dipilih.' });
                        return false;
                    }

                    const jamMode = $('input[name="fKetJamMode"]:checked').val() || 'all';
                    const jamList = [];
                    if (jamMode === 'selected') {
                        $('.f-ket-jam-cb:checked').each(function() { jamList.push(parseInt($(this).val(), 10)); });
                        if (!jamList.length) {
                            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih minimal satu Jam Belajar.' });
                            return false;
                        }
                    }

                    $(document).off('click.ketGuruCs');
                    this.api('ketidakhadiran.php?action=create', {
                        method: 'POST',
                        data: {
                            guru_id: +guruId,
                            tanggal: $('#fKetTgl').val(),
                            jenis: $('#fKetJenis').val(),
                            izin_jam_mode: jamMode,
                            izin_jam_list: jamList,
                            catatan: $('#fKetCatatan').val()
                        }
                    }).done(res => {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        this.loadKetidakhadiranTable();
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan ketidakhadiran.' });
                    });
                    return false;
                },
                onCancel: () => {
                    $(document).off('click.ketGuruCs');
                }
            });
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat data guru dari server.' });
        });
    },

    deleteKetidakhadiran(id) {
        EModal.confirm({ title: 'Hapus', message: 'Hapus catatan ketidakhadiran ini?', type: 'danger', confirmText: 'Hapus',
            onConfirm: () => {
                this.api('ketidakhadiran.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message }); this.loadKetidakhadiranTable();
                });
            }
        });
    },

    updateKetidakhadiranStatus(id, status) {
        const labels = { 'Approved': 'menyetujui', 'Rejected': 'menolak', 'Pending': 'mengembalikan ke pending' };
        const types = { 'Approved': 'success', 'Rejected': 'danger', 'Pending': 'warning' };
        EModal.confirm({
            title: status === 'Approved' ? 'Setujui Izin' : status === 'Rejected' ? 'Tolak Izin' : 'Reset Status',
            message: `Apakah Anda yakin ingin <strong>${labels[status]}</strong> pengajuan izin ini?`,
            type: types[status] || 'warning',
            confirmText: status === 'Approved' ? 'Ya, Setujui' : status === 'Rejected' ? 'Ya, Tolak' : 'Ya, Reset',
            onConfirm: () => {
                this.api('ketidakhadiran.php?action=update_status', { method: 'POST', data: { id, status } }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    this.loadKetidakhadiranTable();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mengubah status.' });
                });
                return false;
            }
        });
    },

    // ==================== PIKET GURU VIEW ====================
    renderPiket($container) {
        const today = Curriculum.getLocalDateStr();
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header">
                    <div><h3>📅 Piket Guru</h3><p class="acad-subtitle">Atur guru piket pengganti untuk guru yang tidak hadir.</p></div>
                    <div class="acad-toolbar">
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.showPiketForm()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Piket
                        </button>
                    </div>
                </div>
                <div class="acad-card-body">
                    <div class="filter-bar">
                        <div class="filter-item"><label>Tanggal</label><input type="date" class="form-input-acad" id="piketTgl" value="${today}"></div>
                        <div class="filter-item"><button class="btn-acad btn-acad-outline" onclick="Curriculum.loadPiketTable()">🔍 Tampilkan</button></div>
                    </div>
                    <div id="piketTableWrapper"><div class="skeleton-module" style="height:200px;"></div></div>
                </div>
            </div>
        `);
        this.loadPiketTable();
    },

    loadPiketTable() {
        const tgl = $('#piketTgl').val() || Curriculum.getLocalDateStr();
        this.api(`piket.php?action=list&tanggal=${tgl}`).done(res => {
            const data = res.data || [];
            this._piketRowsMap = {};
            if (!data.length) {
                $('#piketTableWrapper').html(`<div class="acad-empty"><h3>Belum Ada Piket</h3><p>Belum ada data piket untuk tanggal ini.</p></div>`);
                return;
            }
            const rows = data.map((p, idx) => {
                this._piketRowsMap[p.id] = p;
                const jamLabel = p.jam_ke ? `Jam ${this.escapeHtml(p.jam_ke)}` : '<span style="color:#64748b;">Seharian</span>';
                const catHtml = p.catatan ? `<div style="font-size:0.75rem;color:#64748b;margin-top:2px;">📝 ${this.escapeHtml(p.catatan)}</div>` : '';
                return `
                <tr class="fade-in" style="animation-delay:${idx*0.03}s">
                    <td>${this.escapeHtml(p.tanggal)}</td>
                    <td><strong>${this.escapeHtml(p.guru_piket_nama)}</strong>${catHtml}</td>
                    <td>${p.guru_diganti_nama ? this.escapeHtml(p.guru_diganti_nama) : '-'}</td>
                    <td>${p.nama_kelas ? this.escapeHtml(p.nama_kelas) : '<span style="color:#64748b;">Semua</span>'}</td>
                    <td><span class="acad-badge-jam" style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:8px;font-weight:700;font-size:0.78rem;">${jamLabel}</span></td>
                    <td>
                        <div style="display:flex;gap:6px;align-items:center;">
                            <button class="btn-icon" title="Kirim Ulang Notifikasi ke Portal Guru" onclick="Curriculum.notifyPiket(${p.id})" style="color:#2563eb;background:#eff6ff;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></button>
                            <button class="btn-icon" title="Edit Piket" onclick="Curriculum.editPiket(${p.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="btn-icon danger" title="Hapus Piket" onclick="Curriculum.deletePiket(${p.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>
            `;
            }).join('');
            $('#piketTableWrapper').html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Tanggal</th><th>Guru Piket</th><th>Menggantikan</th><th>Kelas</th><th>Jam</th><th style="width:130px;">Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        });
    },

    editPiket(id) {
        const row = this._piketRowsMap ? this._piketRowsMap[id] : null;
        if (!row) {
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Data piket tidak ditemukan.' });
            return;
        }
        this.showPiketForm(row);
    },

    notifyPiket(id) {
        const loader = EModal.loading('Mengirim notifikasi piket ke Portal Guru...');
        this.api('piket.php?action=notify', { method: 'POST', data: { id } }).done(res => {
            EModal.close(loader);
            EModal.toast({ type: 'success', title: 'Terkirim', message: res.message || 'Notifikasi piket terkirim!' });
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal mengirim notifikasi.' });
        });
    },

    showPiketForm(existing = null) {
        const isEdit = !!(existing && existing.id);
        const initDate = (existing && existing.tanggal) ? existing.tanggal : ($('#piketTgl').val() || Curriculum.getLocalDateStr());
        const loader = EModal.loading('Memuat data jadwal guru...');

        this.api(`piket.php?action=available_guru&tanggal=${initDate}`).done(res => {
            EModal.close(loader);
            if (!res.success) {
                EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal memuat data.' });
                return;
            }

            let piketData = res.data;

            const formHtml = `
                <style>
                    .emodal-card.emodal-md { max-width: 580px; width: 95%; }
                    .emodal-card.emodal-full .emodal-body { overflow: visible !important; padding: 22px 26px; }
                    .acad-cs-container { position: relative; user-select: none; width: 100%; margin-top: 4px; }
                    .acad-cs-btn { 
                        cursor: pointer; display: flex; justify-content: space-between; align-items: center; 
                        background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 10px; padding: 10px 14px; 
                        min-height: 44px; transition: all 0.2s; box-shadow: 0 1px 2px rgba(0,0,0,0.04);
                    }
                    .acad-cs-btn:hover { border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124,58,237,0.1); }
                    .acad-cs-btn.active { border-color: #7c3aed; box-shadow: 0 0 0 3px rgba(124,58,237,0.15); }
                    .acad-cs-btn.active svg { transform: rotate(180deg); }
                    .acad-cs-btn svg { transition: transform 0.2s ease; color: #64748b; flex-shrink: 0; }
                    .acad-cs-dropdown { 
                        display: none; position: absolute; top: calc(100% + 6px); left: 0; right: 0; 
                        background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 12px; 
                        box-shadow: 0 12px 30px rgba(0,0,0,0.18); z-index: 999999; overflow: hidden;
                    }
                    .acad-cs-search-wrap { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; background: #f8fafc; }
                    .acad-cs-search-input { 
                        width: 100%; padding: 8px 12px; height: 38px; border-radius: 8px; 
                        border: 1.5px solid #cbd5e1; font-size: 0.88rem; outline: none; background: #ffffff; 
                    }
                    .acad-cs-search-input:focus { border-color: #7c3aed; box-shadow: 0 0 0 2px rgba(124,58,237,0.12); }
                    .acad-cs-list { max-height: 220px; overflow-y: auto; padding: 4px 0; }
                    .acad-cs-option { padding: 9px 14px; cursor: pointer; border-bottom: 1px solid #f8fafc; transition: all 0.15s; }
                    .acad-cs-option:hover { background: #f5f3ff; }
                    .acad-cs-option.selected { background: #ede9fe; font-weight: 600; }
                    .acad-cs-opt-main { font-weight: 600; color: #1e293b; font-size: 0.9rem; }
                    .acad-cs-opt-sub { font-size: 0.76rem; color: #64748b; margin-top: 2px; }
                    .acad-cs-group { 
                        padding: 6px 12px; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; 
                        letter-spacing: 0.5px; border-top: 1px solid #f1f5f9; border-bottom: 1px solid #f1f5f9;
                    }
                </style>
                
                <div class="form-group-acad" style="margin-bottom:18px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                        <label class="form-label-acad" style="margin:0;">Tanggal Piket</label>
                        <span id="piketDayBadge" style="font-size:12px; background:#ede9fe; color:#6d28d9; padding:2px 10px; border-radius:12px; font-weight:700;">Hari: ${this.escapeHtml(piketData.hari || '')}</span>
                    </div>
                    <input type="date" class="form-input-acad" id="fPiketTgl" value="${this.escapeHtml(initDate)}">
                </div>

                <!-- 1. Guru Piket (Pengganti) -->
                <div class="form-group-acad" style="margin-bottom:18px;">
                    <label class="form-label-acad">Guru Piket (Pengganti) <span style="color:#ef4444">*</span></label>
                    <div class="acad-cs-container" id="csPiketGuruContainer">
                        <div class="acad-cs-btn" id="csPiketGuruBtn">
                            <span class="acad-cs-btn-text" style="color:${existing && existing.guru_piket_nama ? '#1e293b' : '#64748b'};">${existing && existing.guru_piket_nama ? this.escapeHtml(existing.guru_piket_nama) : 'Pilih Guru Piket...'}</span>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                        <div class="acad-cs-dropdown" id="csPiketGuruDropdown">
                            <div class="acad-cs-search-wrap">
                                <input type="text" class="acad-cs-search-input" id="csPiketGuruSearch" placeholder="Cari nama guru piket..." autocomplete="off">
                            </div>
                            <div class="acad-cs-list" id="csPiketGuruList"></div>
                        </div>
                        <input type="hidden" id="fPiketGuru" value="${existing && existing.guru_id ? existing.guru_id : ''}">
                    </div>
                </div>

                <!-- 2. Menggantikan Guru (opsional) -->
                <div class="form-group-acad" style="margin-bottom:18px;">
                    <label class="form-label-acad">Menggantikan Guru (opsional)</label>
                    <div class="acad-cs-container" id="csPiketDigantiContainer">
                        <div class="acad-cs-btn" id="csPiketDigantiBtn">
                            <span class="acad-cs-btn-text" style="color:#1e293b;">${existing && existing.guru_diganti_nama ? this.escapeHtml(existing.guru_diganti_nama) : '- Tidak ada (Piket Mandiri / Umum) -'}</span>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                        <div class="acad-cs-dropdown" id="csPiketDigantiDropdown">
                            <div class="acad-cs-search-wrap">
                                <input type="text" class="acad-cs-search-input" id="csPiketDigantiSearch" placeholder="Cari guru yang digantikan..." autocomplete="off">
                            </div>
                            <div class="acad-cs-list" id="csPiketDigantiList"></div>
                        </div>
                        <input type="hidden" id="fPiketDiganti" value="${existing && existing.guru_diganti_id ? existing.guru_diganti_id : ''}">
                    </div>
                </div>

                <!-- 3. Kelas (opsional) -->
                <div class="form-group-acad" style="margin-bottom:18px;">
                    <label class="form-label-acad">Kelas (opsional)</label>
                    <div class="acad-cs-container" id="csPiketKelasContainer">
                        <div class="acad-cs-btn" id="csPiketKelasBtn">
                            <span class="acad-cs-btn-text" style="color:#1e293b;">${existing && existing.nama_kelas ? this.escapeHtml(existing.nama_kelas) : '- Semua -'}</span>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
                        </div>
                        <div class="acad-cs-dropdown" id="csPiketKelasDropdown">
                            <div class="acad-cs-search-wrap">
                                <input type="text" class="acad-cs-search-input" id="csPiketKelasSearch" placeholder="Cari kelas..." autocomplete="off">
                            </div>
                            <div class="acad-cs-list" id="csPiketKelasList"></div>
                        </div>
                        <input type="hidden" id="fPiketKelas" value="${existing && existing.kelas_id ? existing.kelas_id : ''}">
                    </div>
                </div>

                <!-- 4. Jam Ke (opsional) -->
                <div class="form-group-acad" style="margin-bottom:14px;">
                    <label class="form-label-acad">Jam Ke (opsional)</label>
                    <input class="form-input-acad" id="fPiketJam" value="${existing && existing.jam_ke ? this.escapeHtml(existing.jam_ke) : ''}" placeholder="contoh: 1-2 atau 1, 3, 4">
                    <div style="font-size:11.5px;color:#64748b;margin-top:4px;">Daftar jam ini akan tampil langsung di Portal Guru yang ditugaskan. Kosongkan jika piket seharian.</div>
                </div>

                <!-- 5. Catatan (opsional) -->
                <div class="form-group-acad" style="margin-bottom:14px;">
                    <label class="form-label-acad">Catatan / Tugas Piket (opsional)</label>
                    <textarea class="form-input-acad" id="fPiketCatatan" rows="2" placeholder="Contoh: Berikan tugas LKS halaman 12 atau jaga gerbang pagi">${existing && existing.catatan ? this.escapeHtml(existing.catatan) : ''}</textarea>
                </div>

                <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;cursor:pointer;font-size:0.84rem;color:#1e40af;font-weight:600;">
                    <input type="checkbox" id="fPiketSendNotif" checked style="width:16px;height:16px;accent-color:#2563eb;">
                    <span>🔔 Kirim notifikasi &amp; push ke Portal Guru saat disimpan</span>
                </label>
            `;

            EModal.form({
                title: isEdit ? 'Edit Piket Guru' : 'Tambah Piket Guru',
                size: 'md',
                form: formHtml,
                confirmText: 'Simpan',
                onOpen: () => {
                    const self = this;

                    // Populate Dropdown 1: Guru Piket
                    function buildPiketGuruOptions() {
                        const candidates = piketData.piket_candidates || [];
                        const busy = piketData.busy_teachers || [];
                        let html = '';

                        if (candidates.length > 0) {
                            html += `<div class="acad-cs-group" style="background:#f0fdf4; color:#166534; display:flex; justify-content:space-between; align-items:center;"><span>🌟 Bebas Jadwal Hari Ini (${candidates.length})</span><span style="font-size:10px; background:#16a34a; color:#fff; padding:1px 6px; border-radius:10px;">Rekomendasi</span></div>`;
                            candidates.forEach(g => {
                                const kesTag = g.is_kesediaan_today
                                    ? '<span style="background:#dcfce7;color:#15803d;padding:1px 6px;border-radius:8px;font-size:10px;font-weight:700;margin-left:6px;">✓ Available (Kesediaan)</span>'
                                    : '';
                                const piketInfo = g.month_piket_jp > 0 ? ` • Piket bulan ini: ${g.month_piket_jp} JP` : '';
                                html += `
                                    <div class="acad-cs-option" data-val="${g.id}" data-text="${self.escapeHtml(g.nama_lengkap)}">
                                        <div class="acad-cs-opt-main">${self.escapeHtml(g.nama_lengkap)}${kesTag}</div>
                                        <div class="acad-cs-opt-sub" style="color:#16a34a; font-weight:600;">✓ Tidak ada jam mengajar hari ini${piketInfo}</div>
                                    </div>
                                `;
                            });
                        } else {
                            html += `<div class="acad-cs-group" style="background:#fef2f2; color:#991b1b;">Tidak ada guru bebas jadwal hari ini</div>`;
                        }

                        if (busy.length > 0) {
                            html += `<div class="acad-cs-group" style="background:#fffbeb; color:#92400e;">⚠️ Guru Lainnya (${busy.length} Ada Jam Mengajar)</div>`;
                            busy.forEach(g => {
                                html += `
                                    <div class="acad-cs-option" data-val="${g.id}" data-text="${self.escapeHtml(g.nama_lengkap)}">
                                        <div class="acad-cs-opt-main">${self.escapeHtml(g.nama_lengkap)}</div>
                                        <div class="acad-cs-opt-sub" style="color:#d97706;">Ada ${g.total_jp} JP jadwal mengajar hari ini</div>
                                    </div>
                                `;
                            });
                        }

                        $('#csPiketGuruList').html(html);
                    }

                    // Populate Dropdown 2: Menggantikan Guru
                    function buildPiketDigantiOptions() {
                        const absent = piketData.absent_teachers || [];
                        const busy = piketData.busy_teachers || [];
                        const candidates = piketData.piket_candidates || [];

                        let html = `
                            <div class="acad-cs-option selected" data-val="" data-text="- Tidak ada -">
                                <div class="acad-cs-opt-main" style="color:#64748b;">- Tidak ada (Piket Mandiri / Umum) -</div>
                            </div>
                        `;

                        if (absent.length > 0) {
                            html += `<div class="acad-cs-group" style="background:#fef2f2; color:#991b1b;">🚨 Guru Izin / Tidak Hadir (${absent.length})</div>`;
                            absent.forEach(g => {
                                html += `
                                    <div class="acad-cs-option" data-val="${g.id}" data-text="${self.escapeHtml(g.nama_lengkap)}">
                                        <div class="acad-cs-opt-main" style="color:#991b1b; font-weight:700;">${self.escapeHtml(g.nama_lengkap)}</div>
                                        <div class="acad-cs-opt-sub" style="color:#dc2626;">${self.escapeHtml(g.alasan_absen || 'Izin / Sakit')}${g.total_jp > 0 ? ' • Ada ' + g.total_jp + ' JP mengajar' : ''}</div>
                                    </div>
                                `;
                            });
                        }

                        if (busy.length > 0) {
                            html += `<div class="acad-cs-group" style="background:#eff6ff; color:#1e40af;">📅 Guru Mengajar Hari Ini (${busy.length})</div>`;
                            busy.forEach(g => {
                                const classList = (g.classes || []).map(c => c.nama_kelas).join(', ');
                                html += `
                                    <div class="acad-cs-option" data-val="${g.id}" data-text="${self.escapeHtml(g.nama_lengkap)}">
                                        <div class="acad-cs-opt-main">${self.escapeHtml(g.nama_lengkap)}</div>
                                        <div class="acad-cs-opt-sub" style="color:#2563eb;">Mengajar di: ${self.escapeHtml(classList || '-')} (${g.total_jp} JP)</div>
                                    </div>
                                `;
                            });
                        }

                        if (candidates.length > 0) {
                            html += `<div class="acad-cs-group" style="background:#f8fafc; color:#64748b;">Guru Lainnya (Bebas Jadwal)</div>`;
                            candidates.forEach(g => {
                                html += `
                                    <div class="acad-cs-option" data-val="${g.id}" data-text="${self.escapeHtml(g.nama_lengkap)}">
                                        <div class="acad-cs-opt-main">${self.escapeHtml(g.nama_lengkap)}</div>
                                        <div class="acad-cs-opt-sub" style="color:#64748b;">Tidak ada jadwal mengajar hari ini</div>
                                    </div>
                                `;
                            });
                        }

                        $('#csPiketDigantiList').html(html);
                    }

                    // Populate Dropdown 3: Kelas
                    function buildPiketKelasOptions(selectedGuruDigantiId, autoSelectFirst = true) {
                        const allK = piketData.all_classes || [];
                        const teacherClasses = (selectedGuruDigantiId && piketData.teacher_classes) ? (piketData.teacher_classes[selectedGuruDigantiId] || []) : [];
                        
                        let html = '';
                        if (teacherClasses.length > 0) {
                            html += `<div class="acad-cs-group" style="background:#faf5ff; color:#6b21a8; font-weight:700;">🎯 Kelas Guru Yang Digantikan (${teacherClasses.length} Kelas):</div>`;
                            teacherClasses.forEach(tc => {
                                html += `
                                    <div class="acad-cs-option" data-val="${tc.kelas_id}" data-jam="${self.escapeHtml(tc.jam_ke || '')}" data-text="${self.escapeHtml(tc.nama_kelas)}">
                                        <div class="acad-cs-opt-main" style="color:#6b21a8; font-weight:700;">${self.escapeHtml(tc.nama_kelas)}</div>
                                        <div class="acad-cs-opt-sub" style="color:#7c3aed; font-weight:600;">Jam ke: ${self.escapeHtml(tc.jam_ke || '-')} • ${self.escapeHtml(tc.mapel || '-')}</div>
                                    </div>
                                `;
                            });
                            html += `<div class="acad-cs-group" style="background:#f8fafc; color:#64748b;">Atau Pilih Semua / Kelas Lainnya:</div>`;
                        }

                        html += `
                            <div class="acad-cs-option" data-val="" data-jam="" data-text="- Semua -">
                                <div class="acad-cs-opt-main">- Semua -</div>
                            </div>
                        `;

                        allK.forEach(k => {
                            html += `
                                <div class="acad-cs-option" data-val="${k.id}" data-jam="" data-text="${self.escapeHtml(k.nama_kelas)}">
                                    <div class="acad-cs-opt-main">${self.escapeHtml(k.nama_kelas)}</div>
                                </div>
                            `;
                        });

                        $('#csPiketKelasList').html(html);

                        // If the replaced teacher has schedules today, automatically pre-select their first class
                        if (autoSelectFirst) {
                            if (teacherClasses.length > 0) {
                                const first = teacherClasses[0];
                                $('#fPiketKelas').val(first.kelas_id);
                                $('#csPiketKelasBtn .acad-cs-btn-text').text(first.nama_kelas).css('color', '#1e293b');
                                if (first.jam_ke) {
                                    $('#fPiketJam').val(first.jam_ke);
                                }
                            } else {
                                $('#fPiketKelas').val('');
                                $('#csPiketKelasBtn .acad-cs-btn-text').text('- Semua -').css('color', '#1e293b');
                            }
                        }
                    }

                    // Initial builds
                    buildPiketGuruOptions();
                    buildPiketDigantiOptions();
                    buildPiketKelasOptions(existing && existing.guru_diganti_id ? existing.guru_diganti_id : null, false);

                    // Dropdown click & toggle handler
                    $('.acad-cs-btn').off('click').on('click', function(e) {
                        e.stopPropagation();
                        const $dropdown = $(this).siblings('.acad-cs-dropdown');
                        const isVisible = $dropdown.is(':visible');
                        $('.acad-cs-dropdown').hide();
                        $('.acad-cs-btn').removeClass('active');
                        if (!isVisible) {
                            $(this).addClass('active');
                            $dropdown.show();
                            $dropdown.find('.acad-cs-search-input').val('').trigger('input').focus();
                        }
                    });

                    // Search inputs real-time filtering
                    $('.acad-cs-search-input').off('input').on('input', function() {
                        const term = $(this).val().toLowerCase().trim();
                        const $list = $(this).closest('.acad-cs-dropdown').find('.acad-cs-list');
                        $list.find('.acad-cs-option').each(function() {
                            const text = $(this).text().toLowerCase();
                            $(this).toggle(text.includes(term));
                        });
                        $list.find('.acad-cs-group').each(function() {
                            const $visibleOptions = $(this).nextUntil('.acad-cs-group', '.acad-cs-option:visible');
                            $(this).toggle($visibleOptions.length > 0 || !term);
                        });
                    });

                    // Select Option in Guru Piket
                    $('#csPiketGuruList').off('click', '.acad-cs-option').on('click', '.acad-cs-option', function() {
                        const val = $(this).data('val');
                        const text = $(this).data('text');
                        $('#fPiketGuru').val(val);
                        $('#csPiketGuruBtn .acad-cs-btn-text').text(text).css('color', '#1e293b');
                        $('#csPiketGuruDropdown').hide();
                        $('#csPiketGuruBtn').removeClass('active');
                    });

                    // Select Option in Menggantikan Guru
                    $('#csPiketDigantiList').off('click', '.acad-cs-option').on('click', '.acad-cs-option', function() {
                        const val = $(this).data('val');
                        const text = $(this).data('text');
                        $('#fPiketDiganti').val(val);
                        $('#csPiketDigantiBtn .acad-cs-btn-text').text(text).css('color', '#1e293b');
                        $('#csPiketDigantiDropdown').hide();
                        $('#csPiketDigantiBtn').removeClass('active');

                        // Rebuild Kelas options based on replaced teacher
                        buildPiketKelasOptions(val);
                    });

                    // Select Option in Kelas
                    $('#csPiketKelasList').off('click', '.acad-cs-option').on('click', '.acad-cs-option', function() {
                        const val = $(this).data('val');
                        const text = $(this).data('text');
                        const jam = $(this).data('jam');
                        $('#fPiketKelas').val(val);
                        $('#csPiketKelasBtn .acad-cs-btn-text').text(text).css('color', '#1e293b');
                        if (jam) {
                            $('#fPiketJam').val(jam);
                        }
                        $('#csPiketKelasDropdown').hide();
                        $('#csPiketKelasBtn').removeClass('active');
                    });

                    // Click outside to close dropdowns
                    $(document).off('click.piketCs').on('click.piketCs', function(e) {
                        if (!$(e.target).closest('.acad-cs-container').length) {
                            $('.acad-cs-dropdown').hide();
                            $('.acad-cs-btn').removeClass('active');
                        }
                    });

                    // Change Date Handler
                    $('#fPiketTgl').off('change').on('change', function() {
                        const newDate = $(this).val();
                        if (!newDate) return;
                        $('#piketDayBadge').text('Memuat...').css({ background: '#f1f5f9', color: '#64748b' });
                        self.api(`piket.php?action=available_guru&tanggal=${newDate}`).done(resNew => {
                            if (!resNew.success) return;
                            piketData = resNew.data;
                            $('#piketDayBadge').text(`Hari: ${piketData.hari || ''}`).css({ background: '#ede9fe', color: '#6d28d9' });

                            // Reset form selections
                            $('#fPiketGuru').val('');
                            $('#csPiketGuruBtn .acad-cs-btn-text').text('Pilih Guru Piket...').css('color', '#64748b');
                            $('#fPiketDiganti').val('');
                            $('#csPiketDigantiBtn .acad-cs-btn-text').text('- Tidak ada -').css('color', '#1e293b');
                            $('#fPiketKelas').val('');
                            $('#csPiketKelasBtn .acad-cs-btn-text').text('- Semua -').css('color', '#1e293b');
                            $('#fPiketJam').val('');

                            buildPiketGuruOptions();
                            buildPiketDigantiOptions();
                            buildPiketKelasOptions(null);
                        });
                    });
                },
                onConfirm: () => {
                    const guru = $('#fPiketGuru').val();
                    if (!guru) {
                        EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Guru piket wajib dipilih.' });
                        return false;
                    }

                    $(document).off('click.piketCs');
                    this.api('piket.php?action=save', {
                        method: 'POST',
                        data: {
                            id: isEdit ? existing.id : 0,
                            tanggal: $('#fPiketTgl').val(),
                            guru_id: +guru,
                            guru_diganti_id: $('#fPiketDiganti').val() || null,
                            kelas_id: $('#fPiketKelas').val() || null,
                            jam_ke: $('#fPiketJam').val(),
                            catatan: $('#fPiketCatatan').val() || '',
                            send_notif: $('#fPiketSendNotif').is(':checked') ? 1 : 0
                        }
                    }).done(res => {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        $('#piketTgl').val($('#fPiketTgl').val());
                        this.loadPiketTable();
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan data piket.' });
                    });
                    return false;
                },
                onCancel: () => {
                    $(document).off('click.piketCs');
                }
            });
        }).fail(() => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal menghubungi server untuk memuat data piket.' });
        });
    },

    deletePiket(id) {
        EModal.confirm({ title: 'Hapus Piket', message: 'Hapus data piket ini?', type: 'danger', confirmText: 'Hapus',
            onConfirm: () => {
                this.api('piket.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message }); this.loadPiketTable();
                });
            }
        });
    },

    // ==================== BUKU PENGHUBUNG VIEW ====================
    renderBukuPenghubung($container) {
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
                    <div>
                        <h3 style="margin:0;font-size:1.15rem;font-weight:700">📖 Buku Penghubung Siswa</h3>
                        <p class="acad-subtitle" style="margin-top:4px">Catatan perilaku, prestasi, kedisiplinan, dan konsultasi siswa (terhubung ke Portal Siswa).</p>
                    </div>
                    <div class="acad-toolbar" style="display:flex;gap:8px;flex-wrap:wrap">
                        <button class="btn-acad btn-acad-outline" onclick="Curriculum.openManageJenisCatatanModal()" style="display:flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;border-radius:6px;font-weight:600">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
                            Kelola Jenis Catatan
                        </button>
                        <button class="btn-acad btn-acad-success" onclick="Curriculum.exportBukuExcel()" style="display:flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;border-radius:6px;font-weight:600;background:#10B981;color:white;border:none;">
                            📥 Export Excel
                        </button>
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.exportBukuPDF()" style="display:flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;border-radius:6px;font-weight:600;background:#EF4444;color:white;border:none;">
                            🖨️ Cetak PDF
                        </button>
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.showBukuForm()" style="display:flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;border-radius:6px;font-weight:600">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Catatan
                        </button>
                    </div>
                </div>
                <div class="acad-card-body">
                    <div class="filter-bar" style="margin-bottom:16px">
                        <div class="filter-item"><label>Kelas</label><select class="form-select-acad" id="bukuKelas" onchange="Curriculum.loadBukuTable()"><option value="">Semua Kelas</option></select></div>
                        <div class="filter-item"><label>Jenis Catatan</label><select class="form-select-acad" id="bukuJenis" onchange="Curriculum.loadBukuTable()"><option value="">Semua Jenis Catatan</option></select></div>
                        <div class="filter-item"><button class="btn-acad btn-acad-outline" onclick="Curriculum.loadBukuTable()">🔍 Filter</button></div>
                    </div>
                    <div id="bukuTableWrapper"><div class="skeleton-module" style="height:200px;"></div></div>
                </div>
            </div>
        `);

        // Load classes (strictly scoped to homeroom classes when scope = homeroom)
        this.api('kelas.php?action=list').done(res => {
            const { isHomeroom, classes } = this._filterHomeroomClasses('buku_penghubung', res.data);
            const opts = classes.map(k => `<option value="${k.id}">${this.escapeHtml(k.nama_kelas)}</option>`).join('');
            if (isHomeroom) {
                $('#bukuKelas').html(opts || '<option value="">Tidak ada kelas wali</option>');
                if (classes.length > 0) {
                    $('#bukuKelas').val(String(classes[0].id));
                }
                this.loadBukuTable();
            } else {
                $('#bukuKelas').append(opts);
            }
        });

        // Load dynamic Jenis Catatan options
        this._populateBukuJenisFilter('#bukuJenis');

        if (!window.ModuleRBAC || ModuleRBAC.getScope('buku_penghubung') !== 'homeroom') {
            this.loadBukuTable();
        }
    },

    _populateBukuJenisFilter(selector, selectedVal = '') {
        this.api('buku_penghubung.php?action=list_types').done(res => {
            if (res && res.success && Array.isArray(res.data)) {
                const $select = $(selector);
                if (!$select.length) return;
                let opts = '<option value="">Semua Jenis Catatan</option>';
                res.data.forEach(t => {
                    const sel = (selectedVal && selectedVal === t.nama_jenis) ? 'selected' : '';
                    opts += `<option value="${this.escapeHtml(t.nama_jenis)}" ${sel}>${this.escapeHtml(t.nama_jenis)}</option>`;
                });
                $select.html(opts);
            }
        });
    },

    compressImage(fileOrData, maxKB = 500, maxDimension = 1600) {
        return new Promise((resolve, reject) => {
            const processImage = (img) => {
                let width = img.naturalWidth || img.width;
                let height = img.naturalHeight || img.height;

                if (width > maxDimension || height > maxDimension) {
                    if (width > height) {
                        height = Math.round((height * maxDimension) / width);
                        width = maxDimension;
                    } else {
                        width = Math.round((width * maxDimension) / height);
                        height = maxDimension;
                    }
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                let quality = 0.85;
                let dataUrl = canvas.toDataURL('image/jpeg', quality);

                while (dataUrl.length * 0.75 > maxKB * 1024 && quality > 0.15) {
                    quality -= 0.12;
                    dataUrl = canvas.toDataURL('image/jpeg', quality);
                }

                if (dataUrl.length * 0.75 > maxKB * 1024) {
                    const stepCanvas = document.createElement('canvas');
                    stepCanvas.width = Math.round(width * 0.75);
                    stepCanvas.height = Math.round(height * 0.75);
                    const stepCtx = stepCanvas.getContext('2d');
                    stepCtx.drawImage(canvas, 0, 0, stepCanvas.width, stepCanvas.height);
                    dataUrl = stepCanvas.toDataURL('image/jpeg', 0.75);
                }

                const finalKB = Math.round((dataUrl.length * 0.75) / 1024);
                resolve({ dataUrl, sizeKB: finalKB });
            };

            if (typeof fileOrData === 'string') {
                const img = new Image();
                img.onload = () => processImage(img);
                img.onerror = reject;
                img.src = fileOrData;
            } else if (fileOrData instanceof Blob || fileOrData instanceof File) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => processImage(img);
                    img.onerror = reject;
                    img.src = e.target.result;
                };
                reader.onerror = reject;
                reader.readAsDataURL(fileOrData);
            } else {
                reject(new Error('Invalid image source'));
            }
        });
    },

    previewImageModal(url) {
        if (!url) return;
        const cleanUrl = url.startsWith('http') || url.startsWith('data:') ? url : (url.startsWith('/') ? url : '/' + url);
        EModal.show({
            title: 'Pratinjau Foto Lampiran',
            size: 'md',
            content: `
                <div style="text-align:center; padding:10px;">
                    <img src="${cleanUrl}" style="max-width:100%; max-height:75vh; border-radius:12px; box-shadow:0 10px 25px rgba(0,0,0,0.15); display:block; margin:0 auto;" alt="Foto">
                    <div style="margin-top:14px;">
                        <a href="${cleanUrl}" target="_blank" download class="btn-acad btn-acad-sm btn-acad-primary" style="display:inline-flex; align-items:center; gap:6px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Unduh Foto
                        </a>
                    </div>
                </div>
            `
        });
    },

    loadBukuTable() {
        const kelas = $('#bukuKelas').val() || '';
        const jenis = $('#bukuJenis').val() || '';
        let url = 'buku_penghubung.php?action=list';
        if (kelas) url += `&kelas_id=${kelas}`;
        if (jenis) url += `&jenis=${encodeURIComponent(jenis)}`;

        this.api(url).done(res => {
            const data = res.data || [];
            this.state.bukuList = data;
            if (!data.length) {
                $('#bukuTableWrapper').html(`<div class="acad-empty"><h3>Belum Ada Catatan</h3><p>Tambahkan catatan baru untuk siswa.</p></div>`);
                return;
            }
            const rows = data.map((b, idx) => {
                const safeCatatan = this.escapeHtml(b.catatan).replace(/'/g, "\\'");
                const safeJenis = this.escapeHtml(b.jenis).replace(/'/g, "\\'");
                const safeFoto = (b.foto || '').replace(/'/g, "\\'");
                const fotos = Array.isArray(b.fotos_list) && b.fotos_list.length ? b.fotos_list : (b.foto ? [b.foto] : []);
                const badgeClass = b.warna_badge || 'badge-info';
                return `
                <tr class="fade-in" style="animation-delay:${idx*0.03}s">
                    <td>${this.escapeHtml(b.tanggal)}${b.tahun_ajaran ? `<div class="text-muted" style="font-size:0.72rem;margin-top:2px;">${this.escapeHtml(b.tahun_ajaran)}${b.semester ? ` • Sem ${this.escapeHtml(b.semester)}` : ''}</div>` : ''}</td>
                    <td><strong>${this.escapeHtml(b.nama_siswa)}</strong><br><span class="text-muted" style="font-size:0.75rem;">NIS: ${this.escapeHtml(b.nis || '-')}</span></td>
                    <td>${this.escapeHtml(b.nama_kelas || '-')}</td>
                    <td><span class="badge ${badgeClass}">${this.escapeHtml(b.jenis)}</span></td>
                    <td style="max-width:280px;">
                        <div style="white-space:pre-wrap;">${this.escapeHtml(b.catatan)}</div>
                        ${fotos.length ? `
                            <div class="no-print" style="margin-top:6px;display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
                                ${fotos.map((fp, fi) => `<button type="button" class="btn-acad btn-acad-xs btn-acad-outline" onclick="Curriculum.previewImageModal('${String(fp).replace(/'/g, "\\'")}')" style="font-size:0.72rem;padding:2px 7px;">🖼️ Foto ${fi + 1}</button>`).join('')}
                            </div>
                        ` : ''}
                        ${b.nama_ortu ? `<div class="text-muted" style="font-size:0.72rem; margin-top:3px;">👨‍👩‍👧 Ortu/Wali: <strong>${this.escapeHtml(b.nama_ortu)}</strong></div>` : ''}
                        ${b.dicatat_nama ? `<div class="text-muted" style="font-size:0.72rem; margin-top:2px;">✍️ Dicatat: <strong>${this.escapeHtml(b.dicatat_nama)}</strong></div>` : ''}
                    </td>
                    <td class="no-print">
                        <div style="display:flex; gap:5px;">
                            <button class="btn-icon" title="Cetak Satuan (2x2 Foto & TTD)" onclick="Curriculum.printBukuSingle(${b.id})">🖨️</button>
                            <button class="btn-icon" title="Edit" onclick="Curriculum.editBuku(${b.id}, '${safeCatatan}', '${safeJenis}', '${safeFoto}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="btn-icon danger" title="Hapus" onclick="Curriculum.deleteBuku(${b.id})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>
            `;
            }).join('');
            $('#bukuTableWrapper').html(`<div class="data-table-wrapper"><table class="data-table" id="tableExportBuku"><thead><tr><th>Tanggal</th><th>Siswa</th><th>Kelas</th><th>Jenis</th><th>Catatan</th><th style="width:125px;" class="no-print">Aksi</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        }).fail(xhr => {
            let errMsg = 'Gagal memuat catatan buku penghubung.';
            if (xhr.responseJSON && xhr.responseJSON.message) errMsg = xhr.responseJSON.message;
            $('#bukuTableWrapper').html(`<div class="acad-empty" style="color:#ef4444;"><h3>Gagal Memuat Data</h3><p>${this.escapeHtml(errMsg)}</p><button class="btn-acad btn-acad-outline" onclick="Curriculum.loadBukuTable()" style="margin-top:10px;">🔄 Coba Lagi</button></div>`);
        });
    },
    exportBukuExcel() {
        const table = document.getElementById('tableExportBuku');
        if (!table) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data untuk diekspor.' });
            return;
        }

        // Clone table and remove the Action column (last column)
        const clone = table.cloneNode(true);
        const trs = clone.querySelectorAll('tr');
        trs.forEach(tr => {
            if(tr.children.length > 0) tr.removeChild(tr.lastElementChild);
        });

        if (typeof XLSX === 'undefined') {
            // Fallback load script if somehow not available
            $.getScript('https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js', () => {
                const wb = XLSX.utils.table_to_book(clone, { sheet: "Buku Penghubung" });
                XLSX.writeFile(wb, `Buku_Penghubung_Siswa.xlsx`);
            });
        } else {
            const wb = XLSX.utils.table_to_book(clone, { sheet: "Buku Penghubung" });
            XLSX.writeFile(wb, `Buku_Penghubung_Siswa.xlsx`);
        }
    },

    printBukuSingle(id) {
        const b = (this.state.bukuList || []).find(x => Number(x.id) === Number(id));
        if (!b) return;
        const school = this.state.school || {};
        const kopImg = school.kop_surat ? `<img src="${this.baseUrl}${String(school.kop_surat).replace(/^\/+/, '')}" style="max-width:100%;max-height:110px;margin-bottom:6px;object-fit:contain;">` : '';
        const fotos = (Array.isArray(b.fotos_list) && b.fotos_list.length ? b.fotos_list : (b.foto ? [b.foto] : [])).slice(0, 4);
        const fotoUrl = (p) => /^https?:\/\//i.test(p) ? p : `${this.baseUrl}${String(p).replace(/^\/+/, '')}`;
        const gridHtml = fotos.length ? `
            <div style="margin-top:16px;">
                <div style="font-weight:700;margin-bottom:8px;font-size:12px;">Dokumentasi Kegiatan (${fotos.length} Foto):</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
                    ${fotos.map((fp, i) => `<div style="border:1px solid #cbd5e1;border-radius:6px;padding:6px;text-align:center;page-break-inside:avoid;">
                        <img src="${this.escapeHtml(fotoUrl(fp))}" style="width:100%;height:190px;object-fit:cover;border-radius:4px;">
                        <div style="font-size:10px;color:#475569;margin-top:4px;">Dokumentasi ${i + 1}</div>
                    </div>`).join('')}
                </div>
            </div>` : '';

        const w = window.open('', '_blank');
        w.document.write(`<!DOCTYPE html><html><head><title>Buku Penghubung - ${this.escapeHtml(b.nama_siswa)}</title><style>
            @page { size: A4 portrait; margin: 14mm; }
            body { font-family: Arial, sans-serif; font-size: 12px; color: #0f172a; }
            .kop { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
            .meta { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
            .meta td { padding: 4px 6px; vertical-align: top; }
            .box { border: 1px solid #334155; border-radius: 6px; padding: 12px; min-height: 85px; white-space: pre-wrap; line-height: 1.5; }
            .signs { margin-top: 32px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; text-align: center; page-break-inside: avoid; }
        </style></head><body>
            <div class="kop">${kopImg}<h2 style="margin:0;font-size:15px;text-transform:uppercase;">${this.escapeHtml(school.nama || 'E-Portal Sekolah')}</h2><div style="font-size:11px;font-weight:700;margin-top:2px;">BUKU PENGHUBUNG &amp; KONSELING SISWA</div></div>
            <table class="meta">
                <tr><td style="width:140px;font-weight:700;">Nama Siswa</td><td>: ${this.escapeHtml(b.nama_siswa)} (NIS: ${this.escapeHtml(b.nis || '-')})</td><td style="width:100px;font-weight:700;">Tanggal</td><td>: ${this.escapeHtml(b.tanggal)}</td></tr>
                <tr><td style="font-weight:700;">Kelas</td><td>: ${this.escapeHtml(b.nama_kelas || '-')}</td><td style="font-weight:700;">Jenis</td><td>: ${this.escapeHtml(b.jenis)}</td></tr>
                <tr><td style="font-weight:700;">Orang Tua / Wali</td><td colspan="3">: ${this.escapeHtml(b.nama_ortu || '..........................................')}</td></tr>
            </table>
            <div style="font-weight:700;margin-bottom:6px;">Uraian Catatan / Hasil Konseling:</div>
            <div class="box">${this.escapeHtml(b.catatan || '-')}</div>
            ${gridHtml}
            <div class="signs">
                <div>Orang Tua / Wali,<div style="height:64px;"></div><strong><u>${this.escapeHtml(b.nama_ortu || '(...........................)')}</u></strong></div>
                <div>Guru BK / Wali Kelas,<div style="height:64px;"></div><strong><u>${this.escapeHtml(b.dicatat_nama || '(...........................)')}</u></strong></div>
                <div>Mengetahui,<br>Kepala Sekolah<div style="height:50px;"></div><strong><u>${this.escapeHtml(school.kepala_sekolah || '(...........................)')}</u></strong></div>
            </div>
            <script>window.onload=function(){setTimeout(function(){window.print();},350);};<\/script>
        </body></html>`);
        w.document.close();
    },

    exportBukuPDF() {
        const table = document.getElementById('tableExportBuku');
        if (!table) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada data untuk dicetak.' });
            return;
        }
        const clone = table.cloneNode(true);
        // Strip action column, .no-print elements, and all button controls so "Lihat Foto" never prints!
        clone.querySelectorAll('.no-print, button').forEach(el => el.remove());

        const school = this.state.school || {};
        const kopImg = school.kop_surat ? `<img src="${this.baseUrl}${String(school.kop_surat).replace(/^\/+/, '')}" style="max-width:100%;max-height:105px;margin-bottom:6px;object-fit:contain;">` : '';
        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <html><head><title>Rekap Buku Penghubung & Konseling</title>
            <style>
                @page { size: landscape; margin: 12mm; }
                body { font-family: Arial, sans-serif; padding: 12px; font-size: 11px; color: #0f172a; }
                .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
                .title { font-size: 16px; font-weight: bold; margin: 4px 0 2px; text-transform: uppercase; }
                .subtitle { font-size: 11px; color: #475569; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { border: 1px solid #334155; padding: 6px 7px; text-align: left; vertical-align: top; }
                th { background-color: #e2e8f0; }
                .badge { font-weight: bold; }
                .text-muted { color: #64748b; font-size: 10px; }
            </style>
            </head><body>
            <div class="header">
                ${kopImg}
                <div class="title">Rekapitulasi Buku Penghubung &amp; Konseling Siswa</div>
                <div class="subtitle">${this.escapeHtml(school.nama || 'E-Portal Sekolah')} • Dicetak pada: ${new Date().toLocaleDateString('id-ID')}</div>
            </div>
            ${clone.outerHTML}
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>
        `);
        printWin.document.close();
    },

    showBukuForm() {
        const today = Curriculum.getLocalDateStr();
        Promise.all([
            this.api('kelas.php?action=list'),
            this.api('buku_penghubung.php?action=list_types')
        ]).then(([resK, resT]) => {
            const kelasList = resK.data || [];
            const typesList = resT.data || [];
            this._renderBukuModal(kelasList, typesList, today);
        }).catch(() => {
            this._renderBukuModal([], [], today);
        });
    },

    _renderBukuModal(kelasList, typesList, today) {
        let kelasOptionsHtml = '';
        if (kelasList && kelasList.length) {
            kelasOptionsHtml = kelasList.map(k => `
                <div class="acad-cs-option" data-id="${k.id}" data-nama="${this.escapeHtml(k.nama_kelas)}">
                    <div class="acad-cs-opt-main">${this.escapeHtml(k.nama_kelas)}</div>
                </div>
            `).join('');
            kelasOptionsHtml += '<div id="csKelasEmpty" class="acad-cs-empty" style="display:none;">Kelas tidak ditemukan</div>';
        } else {
            kelasOptionsHtml = '<div class="acad-cs-empty">Tidak ada data kelas</div>';
        }
        
        let typesOpts = '';
        if (typesList && typesList.length) {
            typesOpts = typesList.map(t => `<option value="${this.escapeHtml(t.nama_jenis)}">${this.escapeHtml(t.nama_jenis)}</option>`).join('');
        } else {
            typesOpts = `
                <option value="Keterlambatan">Keterlambatan</option>
                <option value="Pelanggaran">Pelanggaran</option>
                <option value="Prestasi">Prestasi</option>
                <option value="Screening">Screening</option>
                <option value="Konsultasi">Konsultasi / Bimbingan</option>
            `;
        }

        EModal.form({
            title: 'Tambah Catatan Buku Penghubung',
            size: 'md',
            form: `
                <!-- Field Kelas dengan Custom Search Dropdown -->
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Kelas <span class="text-danger">*</span></label>
                    <input type="hidden" id="fBukuKelas" value="">
                    <div class="acad-cs-container" id="csKelasContainer">
                        <div class="acad-cs-btn" id="csKelasBtn">
                            <span id="csKelasSelectedText" style="color:#64748b; font-size:0.9rem;">-- Cari / Pilih Kelas --</span>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                        </div>
                        <div class="acad-cs-dropdown" id="csKelasDropdown">
                            <div class="acad-cs-search-wrap">
                                <input type="text" id="csKelasSearchInput" class="acad-cs-search-input" placeholder="🔍 Cari kelas..." autocomplete="off">
                            </div>
                            <div class="acad-cs-list" id="csKelasList">
                                ${kelasOptionsHtml}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Field Siswa dengan Custom Search Dropdown -->
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Siswa <span class="text-danger">*</span></label>
                    <input type="hidden" id="fBukuSiswa" value="">
                    <div class="acad-cs-container" id="csSiswaContainer">
                        <div class="acad-cs-btn disabled" id="csSiswaBtn">
                            <span id="csSiswaSelectedText" style="color:#94a3b8; font-size:0.9rem;">Pilih kelas terlebih dahulu...</span>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                        </div>
                        <div class="acad-cs-dropdown" id="csSiswaDropdown">
                            <div class="acad-cs-search-wrap">
                                <input type="text" id="csSiswaSearchInput" class="acad-cs-search-input" placeholder="🔍 Cari nama atau NIS siswa..." autocomplete="off">
                            </div>
                            <div class="acad-cs-list" id="csSiswaList">
                                <div class="acad-cs-empty">Pilih kelas terlebih dahulu</div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Jenis Catatan <span class="text-danger">*</span></label>
                    <select class="form-select-acad" id="fBukuJenis">
                        ${typesOpts}
                    </select>
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Tanggal <span class="text-danger">*</span></label>
                    <input type="date" class="form-input-acad" id="fBukuTgl" value="${today}">
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Nama Orang Tua / Wali (Opsional)</label>
                    <input type="text" class="form-input-acad" id="fBukuNamaOrtu" placeholder="Contoh: Bpk. Ahmad / Ibu Siti">
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Catatan <span class="text-danger">*</span></label>
                    <textarea class="form-input-acad" id="fBukuCatatan" rows="3" placeholder="Tuliskan catatan kejadian, pelanggaran, prestasi, atau bimbingan..."></textarea>
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad" style="display:flex;justify-content:space-between;align-items:center;">
                        <span>Dokumentasi Foto (Opsional, 0 atau tepat 4 foto)</span>
                        <span id="fBukuFotosCountBadge" class="badge" style="background:#f1f5f9;color:#475569;">0 / 4 Foto</span>
                    </label>
                    <input type="file" id="fBukuFotoInput" accept="image/*" multiple style="display:none;">
                    <input type="hidden" id="fBukuFoto" value="">
                    
                    <div id="fBukuFotoDropzone" style="border: 2px dashed #cbd5e1; border-radius: 12px; padding: 14px; text-align: center; background: #f8fafc; cursor: pointer; transition: all 0.2s ease;">
                        <div id="fBukuFotoPlaceholder">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#64748b" stroke-width="1.8" style="margin-bottom: 4px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                            <div style="font-size: 0.85rem; font-weight: 600; color: #334155;">Pilih Foto Dokumentasi (0 atau tepat 4 foto untuk grid 2x2)</div>
                            <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">Format JPG, PNG, WEBP (Otomatis dikompres &le; 500 KB per foto)</div>
                        </div>
                        <div id="fBukuFotoCompressing" style="display:none; color:#2563eb; font-size:0.85rem; font-weight:600; padding:10px;">
                            <span class="acad-spinner-sm" style="display:inline-block; vertical-align:middle; margin-right:6px;"></span> Mengompresi gambar...
                        </div>
                        <div id="fBukuFotoPreviewWrap" style="display:none;">
                            <div id="fBukuFotosGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;"></div>
                            <div style="margin-top:8px;display:flex;justify-content:center;gap:8px;">
                                <button type="button" class="btn-acad btn-acad-xs btn-acad-danger" id="fBukuFotoRemoveBtn">Hapus Semua Foto</button>
                            </div>
                        </div>
                    </div>
                </div>
                <div style="font-size:12px;color:var(--text-muted,#94a3b8);background:#f8fafc;padding:10px;border-radius:6px;border:1px solid #e2e8f0">
                    <strong>ℹ️ Info:</strong> Catatan dan foto bukti ini akan otomatis masuk ke <strong>Portal Siswa</strong> yang bersangkutan.
                </div>
            `,
            confirmText: 'Simpan Catatan',
            onOpen: () => {
                // Dropdown Kelas toggle
                $('#csKelasBtn').on('click', function(e) {
                    e.stopPropagation();
                    $('#csSiswaDropdown').hide();
                    $('#csSiswaBtn').removeClass('active');
                    $(this).toggleClass('active');
                    $('#csKelasDropdown').toggle();
                    if ($('#csKelasDropdown').is(':visible')) {
                        $('#csKelasSearchInput').val('').trigger('input').focus();
                    }
                });

                // Filter Pencarian Kelas
                $('#csKelasSearchInput').on('input', function() {
                    const term = $(this).val().toLowerCase().trim();
                    let matchCount = 0;
                    $('#csKelasList .acad-cs-option').each(function() {
                        const text = $(this).text().toLowerCase();
                        const match = text.includes(term);
                        $(this).toggle(match);
                        if (match) matchCount++;
                    });
                    $('#csKelasEmpty').toggle(matchCount === 0);
                });

                // Pilih Option Kelas
                $('#csKelasList').on('click', '.acad-cs-option', (e) => {
                    const $opt = $(e.currentTarget);
                    const id = $opt.data('id');
                    const nama = $opt.data('nama');
                    
                    $('#fBukuKelas').val(id);
                    $('#csKelasSelectedText').html(`<span style="font-weight:600; color:#1e293b;">${this.escapeHtml(nama)}</span>`);
                    $('#csKelasList .acad-cs-option').removeClass('selected');
                    $opt.addClass('selected');
                    $('#csKelasDropdown').hide();
                    $('#csKelasBtn').removeClass('active');

                    // Reset & Load Siswa
                    $('#fBukuSiswa').val('');
                    $('#csSiswaBtn').removeClass('disabled');
                    $('#csSiswaSelectedText').html('<span style="color:#64748b; font-size:0.9rem;">-- Cari / Pilih Siswa --</span>');
                    $('#csSiswaList').html('<div class="acad-cs-empty"><span class="acad-spinner-sm"></span> Memuat data siswa...</div>');

                    this.api(`absensi.php?action=students&kelas_id=${id}`).done(res => {
                        const list = res.data || [];
                        if (!list.length) {
                            $('#csSiswaList').html('<div class="acad-cs-empty">Tidak ada siswa terdaftar di kelas ini</div>');
                            return;
                        }
                        let sHtml = '';
                        list.forEach(s => {
                            sHtml += `
                                <div class="acad-cs-option" data-id="${s.id}" data-nama="${this.escapeHtml(s.nama)}" data-nis="${this.escapeHtml(s.nis || '-')}">
                                    <div class="acad-cs-opt-main">${this.escapeHtml(s.nama)}</div>
                                    <div class="acad-cs-opt-sub">NIS: ${this.escapeHtml(s.nis || '-')}</div>
                                </div>
                            `;
                        });
                        sHtml += '<div id="csSiswaEmpty" class="acad-cs-empty" style="display:none;">Siswa tidak ditemukan</div>';
                        $('#csSiswaList').html(sHtml);
                    }).fail(() => {
                        $('#csSiswaList').html('<div class="acad-cs-empty" style="color:#ef4444;">Gagal memuat data siswa</div>');
                    });
                });

                // Dropdown Siswa toggle
                $('#csSiswaBtn').on('click', function(e) {
                    e.stopPropagation();
                    if ($(this).hasClass('disabled')) {
                        EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Silakan pilih Kelas terlebih dahulu.' });
                        return;
                    }
                    $('#csKelasDropdown').hide();
                    $('#csKelasBtn').removeClass('active');
                    $(this).toggleClass('active');
                    $('#csSiswaDropdown').toggle();
                    if ($('#csSiswaDropdown').is(':visible')) {
                        $('#csSiswaSearchInput').val('').trigger('input').focus();
                    }
                });

                // Filter Pencarian Siswa
                $('#csSiswaSearchInput').on('input', function() {
                    const term = $(this).val().toLowerCase().trim();
                    let matchCount = 0;
                    $('#csSiswaList .acad-cs-option').each(function() {
                        const text = $(this).text().toLowerCase();
                        const match = text.includes(term);
                        $(this).toggle(match);
                        if (match) matchCount++;
                    });
                    $('#csSiswaEmpty').toggle(matchCount === 0);
                });

                // Pilih Option Siswa
                $('#csSiswaList').on('click', '.acad-cs-option', (e) => {
                    const $opt = $(e.currentTarget);
                    const id = $opt.data('id');
                    const nama = $opt.data('nama');
                    const nis = $opt.data('nis');

                    $('#fBukuSiswa').val(id);
                    $('#csSiswaSelectedText').html(`
                        <div>
                            <div style="font-weight:600; font-size:0.9rem; color:#1e293b;">${this.escapeHtml(nama)}</div>
                            <div style="font-size:0.75rem; color:#64748b;">NIS: ${this.escapeHtml(nis)}</div>
                        </div>
                    `);
                    $('#csSiswaList .acad-cs-option').removeClass('selected');
                    $opt.addClass('selected');
                    $('#csSiswaDropdown').hide();
                    $('#csSiswaBtn').removeClass('active');
                });

                // Multi-photo (0 or exact 4) dropzone events
                this._bukuTempFotos = [];
                const renderTempFotos = () => {
                    const arr = this._bukuTempFotos || [];
                    const ok = arr.length === 0 || arr.length === 4;
                    $('#fBukuFotosCountBadge').text(`${arr.length} / 4 Foto`).css({
                        background: ok ? (arr.length === 4 ? '#dcfce7' : '#f1f5f9') : '#fee2e2',
                        color: ok ? (arr.length === 4 ? '#15803d' : '#475569') : '#b91c1c'
                    });
                    if (!arr.length) {
                        $('#fBukuFotoPreviewWrap').hide();
                        $('#fBukuFotoPlaceholder').show();
                        return;
                    }
                    $('#fBukuFotoPlaceholder').hide();
                    $('#fBukuFotosGrid').html(arr.map((d, i) => `
                        <div style="position:relative;border:1px solid #cbd5e1;border-radius:8px;overflow:hidden;background:#fff;">
                            <img src="${d}" style="width:100%;height:70px;object-fit:cover;display:block;">
                            <button type="button" class="f-buku-del-one" data-idx="${i}" style="position:absolute;top:2px;right:2px;border:none;background:rgba(220,38,38,.9);color:#fff;width:18px;height:18px;border-radius:50%;font-size:11px;line-height:1;cursor:pointer;">×</button>
                        </div>`).join(''));
                    $('#fBukuFotoPreviewWrap').show();
                };

                const handlePhotoFiles = async (fileList) => {
                    const files = Array.from(fileList || []).filter(f => f.type && f.type.startsWith('image/'));
                    if (!files.length) return;
                    const remaining = 4 - this._bukuTempFotos.length;
                    if (remaining <= 0) {
                        EModal.toast({ type: 'warning', title: 'Maksimal 4 Foto', message: 'Hapus salah satu foto untuk mengganti.' });
                        return;
                    }
                    $('#fBukuFotoPlaceholder').hide();
                    $('#fBukuFotoCompressing').show();
                    try {
                        for (const file of files.slice(0, remaining)) {
                            const r = await this.compressImage(file, 500);
                            this._bukuTempFotos.push(r.dataUrl);
                        }
                        $('#fBukuFoto').val(this._bukuTempFotos[0] || '');
                    } catch (e) {
                        EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memproses salah satu gambar.' });
                    }
                    $('#fBukuFotoCompressing').hide();
                    renderTempFotos();
                };

                $('#fBukuFotoDropzone').on('click', function(e) {
                    if ($(e.target).closest('#fBukuFotoRemoveBtn, .f-buku-del-one').length) return;
                    $('#fBukuFotoInput').click();
                });
                $('#fBukuFotosGrid').on('click', '.f-buku-del-one', (e) => {
                    e.stopPropagation();
                    const idx = parseInt($(e.currentTarget).data('idx'), 10);
                    this._bukuTempFotos.splice(idx, 1);
                    $('#fBukuFoto').val(this._bukuTempFotos[0] || '');
                    renderTempFotos();
                });
                $('#fBukuFotoDropzone').on('dragover', function(e) {
                    e.preventDefault();
                    $(this).css('border-color', '#2563eb').css('background', '#eff6ff');
                }).on('dragleave drop', function(e) {
                    e.preventDefault();
                    $(this).css('border-color', '#cbd5e1').css('background', '#f8fafc');
                });
                $('#fBukuFotoDropzone').on('drop', function(e) {
                    e.preventDefault();
                    handlePhotoFiles(e.originalEvent?.dataTransfer?.files);
                });
                $('#fBukuFotoInput').on('change', function(e) {
                    handlePhotoFiles(e.target.files);
                    $(this).val('');
                });
                $('#fBukuFotoRemoveBtn').on('click', (e) => {
                    e.stopPropagation();
                    this._bukuTempFotos = [];
                    $('#fBukuFotoInput').val('');
                    $('#fBukuFoto').val('');
                    renderTempFotos();
                });

                // Global outside-click listener
                $(document).off('click.acadCsModal').on('click.acadCsModal', function(e) {
                    if (!$(e.target).closest('#csKelasContainer').length) {
                        $('#csKelasDropdown').hide();
                        $('#csKelasBtn').removeClass('active');
                    }
                    if (!$(e.target).closest('#csSiswaContainer').length) {
                        $('#csSiswaDropdown').hide();
                        $('#csSiswaBtn').removeClass('active');
                    }
                });
            },
            onConfirm: () => {
                const student = $('#fBukuSiswa').val();
                const kelas = $('#fBukuKelas').val();
                const catatan = ($('#fBukuCatatan').val() || '').trim();
                const namaOrtu = ($('#fBukuNamaOrtu').val() || '').trim();
                const tgl = $('#fBukuTgl').val() || today;
                const jenis = $('#fBukuJenis').val() || 'Konsultasi';
                const fotos = Array.isArray(this._bukuTempFotos) ? this._bukuTempFotos : [];

                if (!kelas) {
                    EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Silakan cari & pilih Kelas terlebih dahulu.' });
                    return false;
                }
                if (!student) {
                    EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Silakan cari & pilih Siswa.' });
                    return false;
                }
                if (!catatan) {
                    EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Catatan tidak boleh kosong.' });
                    return false;
                }
                if (fotos.length > 0 && fotos.length !== 4) {
                    EModal.toast({ type: 'warning', title: 'Foto Dokumentasi', message: `Foto bersifat opsional, namun jika diisi harus tepat 4 foto (grid 2x2). Saat ini: ${fotos.length} foto.` });
                    return false;
                }

                this.api('buku_penghubung.php?action=create', {
                    method: 'POST',
                    data: {
                        student_id: +student,
                        kelas_id: +kelas,
                        jenis: jenis,
                        tanggal: tgl,
                        catatan: catatan,
                        nama_ortu: namaOrtu,
                        foto: fotos[0] || '',
                        fotos: fotos
                    }
                }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Catatan berhasil disimpan.' });
                    this.loadBukuTable();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan catatan.' });
                });
                return false;
            }
        });
    },

    editBuku(id, catatan, currentJenis, currentFoto = '') {
        this.api('buku_penghubung.php?action=list_types').done(resT => {
            const typesList = resT.data || [];
            let typesOpts = '';
            if (typesList.length) {
                typesOpts = typesList.map(t => `<option value="${this.escapeHtml(t.nama_jenis)}" ${currentJenis === t.nama_jenis ? 'selected' : ''}>${this.escapeHtml(t.nama_jenis)}</option>`).join('');
            } else {
                typesOpts = `
                    <option value="Keterlambatan" ${currentJenis==='Keterlambatan'?'selected':''}>Keterlambatan</option>
                    <option value="Pelanggaran" ${currentJenis==='Pelanggaran'?'selected':''}>Pelanggaran</option>
                    <option value="Prestasi" ${currentJenis==='Prestasi'?'selected':''}>Prestasi</option>
                    <option value="Screening" ${currentJenis==='Screening'?'selected':''}>Screening</option>
                    <option value="Konsultasi" ${currentJenis==='Konsultasi'?'selected':''}>Konsultasi</option>
                `;
            }

            const hasExistingFoto = !!currentFoto;
            const existingFotoUrl = currentFoto.startsWith('http') || currentFoto.startsWith('/') ? currentFoto : '/' + currentFoto;

            EModal.form({
                title: 'Edit Catatan Buku Penghubung', size: 'md',
                form: `
                    <div class="form-group-acad mb-3"><label class="form-label-acad">Jenis Catatan</label><select class="form-select-acad" id="fBukuEditJenis">${typesOpts}</select></div>
                    <div class="form-group-acad mb-3"><label class="form-label-acad">Isi Catatan</label><textarea class="form-input-acad" id="fBukuEditCatatan" rows="4">${catatan}</textarea></div>
                    
                    <div class="form-group-acad mb-3">
                        <label class="form-label-acad">Foto / Bukti Lampiran</label>
                        <input type="file" id="fBukuEditFotoInput" accept="image/*" style="display:none;">
                        <input type="hidden" id="fBukuEditFotoAction" value="keep">
                        <input type="hidden" id="fBukuEditFotoData" value="">
                        
                        <div id="fBukuEditFotoDropzone" style="border: 2px dashed #cbd5e1; border-radius: 12px; padding: 14px; text-align: center; background: #f8fafc; cursor: pointer; transition: all 0.2s ease;">
                            <div id="fBukuEditFotoPlaceholder" style="${hasExistingFoto ? 'display:none;' : ''}">
                                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#64748b" stroke-width="1.8" style="margin-bottom: 4px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                                <div style="font-size: 0.85rem; font-weight: 600; color: #334155;">Pilih atau Tarik Foto Baru</div>
                                <div style="font-size: 0.72rem; color: #94a3b8; margin-top: 2px;">Format JPG, PNG, WEBP (Otomatis &le; 500 KB)</div>
                            </div>
                            <div id="fBukuEditFotoCompressing" style="display:none; color:#2563eb; font-size:0.85rem; font-weight:600; padding:10px;">
                                <span class="acad-spinner-sm" style="display:inline-block; vertical-align:middle; margin-right:6px;"></span> Mengompresi gambar ke &le; 500 KB...
                            </div>
                            <div id="fBukuEditFotoPreviewWrap" style="${hasExistingFoto ? '' : 'display:none;'} text-align:center;">
                                <img id="fBukuEditFotoImg" src="${hasExistingFoto ? existingFotoUrl : ''}" style="max-height: 140px; max-width: 100%; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); object-fit: contain;">
                                <div style="margin-top: 8px; display:flex; justify-content:center; align-items:center; gap:8px;">
                                    <span id="fBukuEditFotoSizeBadge" class="badge badge-info" style="font-size:0.75rem;">${hasExistingFoto ? 'Foto Saat Ini' : ''}</span>
                                    <button type="button" class="btn-acad btn-acad-xs btn-acad-danger" id="fBukuEditFotoRemoveBtn">Hapus Foto</button>
                                </div>
                            </div>
                        </div>
                    </div>
                `,
                confirmText: 'Simpan Perubahan',
                onOpen: () => {
                    const handleEditPhotoFile = (file) => {
                        $('#fBukuEditFotoPlaceholder').hide();
                        $('#fBukuEditFotoPreviewWrap').hide();
                        $('#fBukuEditFotoCompressing').show();
                        this.compressImage(file, 500).then(res => {
                            $('#fBukuEditFotoCompressing').hide();
                            $('#fBukuEditFotoImg').attr('src', res.dataUrl);
                            $('#fBukuEditFotoSizeBadge').text(`Ukuran: ${res.sizeKB} KB (Maks 500 KB)`);
                            $('#fBukuEditFotoPreviewWrap').show();
                            $('#fBukuEditFotoAction').val('change');
                            $('#fBukuEditFotoData').val(res.dataUrl);
                        }).catch(() => {
                            $('#fBukuEditFotoCompressing').hide();
                            $('#fBukuEditFotoPlaceholder').show();
                            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memproses gambar.' });
                        });
                    };

                    $('#fBukuEditFotoDropzone').on('click', function(e) {
                        if ($(e.target).closest('#fBukuEditFotoRemoveBtn').length) return;
                        $('#fBukuEditFotoInput').click();
                    });

                    $('#fBukuEditFotoInput').on('change', function(e) {
                        const files = e.target.files;
                        if (files && files.length) handleEditPhotoFile(files[0]);
                    });

                    $('#fBukuEditFotoRemoveBtn').on('click', function(e) {
                        e.stopPropagation();
                        $('#fBukuEditFotoInput').val('');
                        $('#fBukuEditFotoAction').val('delete');
                        $('#fBukuEditFotoData').val('');
                        $('#fBukuEditFotoPreviewWrap').hide();
                        $('#fBukuEditFotoPlaceholder').show();
                    });
                },
                onConfirm: () => {
                    const updatedCatatan = ($('#fBukuEditCatatan').val() || '').trim();
                    const updatedJenis = $('#fBukuEditJenis').val();
                    const fotoAction = $('#fBukuEditFotoAction').val();
                    const fotoData = $('#fBukuEditFotoData').val();

                    if (!updatedCatatan) {
                        EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Catatan tidak boleh kosong.' });
                        return false;
                    }

                    const postData = { id, jenis: updatedJenis, catatan: updatedCatatan };
                    if (fotoAction === 'change') {
                        postData.foto = fotoData;
                    } else if (fotoAction === 'delete') {
                        postData.foto = 'delete';
                    }

                    this.api('buku_penghubung.php?action=update', {
                        method: 'POST',
                        data: postData
                    }).done(res => {
                        EModal.closeAll();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Catatan berhasil diperbarui.' });
                        this.loadBukuTable();
                    }).fail(xhr => {
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal memperbarui catatan.' });
                    });
                    return false;
                }
            });
        });
    },

    deleteBuku(id) {
        EModal.confirm({
            title: 'Hapus Catatan',
            message: 'Apakah Anda yakin ingin menghapus catatan buku penghubung ini?',
            type: 'danger',
            confirmText: 'Hapus',
            onConfirm: () => {
                this.api('buku_penghubung.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Terhapus', message: res.message || 'Catatan berhasil dihapus.' });
                    this.loadBukuTable();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus catatan.' });
                });
            }
        });
    },

    // ==========================================
    // MASTER JENIS CATATAN (CRUD MODAL)
    // ==========================================
    openManageJenisCatatanModal() {
        const modalHtml = `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:20px">
                <div style="font-size:13px;font-weight:700;color:var(--acad-text,#1e293b);margin-bottom:10px" id="lblFormJenisCatatan">
                    ➕ Tambah Jenis Catatan Baru
                </div>
                <input type="hidden" id="f_jenisBukuId" value="0">
                <div style="display:grid;grid-template-columns:1fr 1.2fr 1fr auto;gap:10px;align-items:center">
                    <input type="text" class="form-input-acad" id="f_jenisBukuNama" placeholder="Nama Jenis (contoh: Konseling Karir)" style="padding:8px 12px;font-size:13px">
                    <input type="text" class="form-input-acad" id="f_jenisBukuDesc" placeholder="Keterangan singkat..." style="padding:8px 12px;font-size:13px">
                    <select class="form-select-acad" id="f_jenisBukuWarna" style="padding:8px 12px;font-size:13px">
                        <option value="badge-primary">🟣 Primary (Ungu)</option>
                        <option value="badge-info">🔵 Info (Biru)</option>
                        <option value="badge-success">🟢 Success (Hijau)</option>
                        <option value="badge-warning">🟡 Warning (Kuning)</option>
                        <option value="badge-danger">🔴 Danger (Merah)</option>
                    </select>
                    <div style="display:flex;gap:6px">
                        <button type="button" class="btn-acad btn-acad-primary" id="btnSaveJenisCatatan" onclick="Curriculum.submitSaveJenisCatatan()" style="padding:8px 16px;font-size:13px;white-space:nowrap">
                            💾 Simpan
                        </button>
                        <button type="button" class="btn-acad btn-acad-outline" id="btnCancelEditJenisCatatan" onclick="Curriculum.resetJenisCatatanForm()" style="display:none;padding:8px 12px;font-size:13px">
                            Batal
                        </button>
                    </div>
                </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <div style="font-size:13px;font-weight:700;color:var(--acad-text,#1e293b)">
                    📋 Daftar Jenis Catatan Tersedia
                </div>
                <div id="jenisCatatanCountBadge" style="font-size:12px;color:var(--text-muted,#64748b)"></div>
            </div>
            <div id="jenisCatatanTableWrapper" style="max-height:300px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px">
                <div style="text-align:center;padding:30px;color:#94a3b8"><div class="spinner" style="margin:0 auto 8px"></div> Memuat daftar...</div>
            </div>
        `;

        EModal.form({
            title: 'Kelola Jenis Catatan Buku Penghubung',
            form: modalHtml,
            size: 'lg',
            confirmText: 'Tutup',
            cancelText: '',
            onOpen: () => {
                $('.emodal-card .emodal-footer .btn-ghost').hide();
                this._loadJenisCatatanList();
                $('#f_jenisBukuNama, #f_jenisBukuDesc').off('keydown').on('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.submitSaveJenisCatatan();
                    }
                });
            },
            onConfirm: () => {
                EModal.closeAll();
                return false;
            }
        });
    },

    _loadJenisCatatanList() {
        this.api('buku_penghubung.php?action=list_types').done(res => {
            if (!res.success) {
                $('#jenisCatatanTableWrapper').html('<div style="text-align:center;padding:24px;color:#dc2626">Gagal memuat jenis catatan.</div>');
                return;
            }
            const types = res.data || [];
            $('#jenisCatatanCountBadge').text(`${types.length} jenis terdaftar`);

            if (types.length === 0) {
                $('#jenisCatatanTableWrapper').html('<div style="text-align:center;padding:24px;color:#94a3b8">Belum ada jenis catatan. Silakan tambahkan di atas.</div>');
                return;
            }

            const rows = types.map((t, idx) => {
                const safeNama = (t.nama_jenis || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const safeDesc = (t.deskripsi || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const safeWarna = t.warna_badge || 'badge-info';
                return `
                    <tr style="border-bottom:1px solid #f1f5f9">
                        <td style="padding:10px 14px;font-size:13px;color:#64748b;width:40px">${idx + 1}</td>
                        <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#1e293b">
                            <span class="badge ${safeWarna}" style="margin-right:6px">${this.escapeHtml(t.nama_jenis)}</span>
                        </td>
                        <td style="padding:10px 14px;font-size:13px;color:#64748b">${this.escapeHtml(t.deskripsi || '-')}</td>
                        <td style="padding:10px 14px;text-align:right;width:140px;white-space:nowrap">
                            <button type="button" class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.editJenisCatatan(${t.id}, '${safeNama}', '${safeDesc}', '${safeWarna}')" style="padding:4px 10px;font-size:12px;margin-right:4px">
                                ✏️ Edit
                            </button>
                            <button type="button" class="btn-acad btn-acad-sm" onclick="Curriculum.deleteJenisCatatan(${t.id}, '${safeNama}')" style="padding:4px 10px;font-size:12px;background:#fee2e2;color:#dc2626;border:none">
                                🗑️ Hapus
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');

            $('#jenisCatatanTableWrapper').html(`
                <table style="width:100%;border-collapse:collapse">
                    <thead>
                        <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;text-align:left">
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;width:40px">NO</th>
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b">NAMA JENIS CATATAN</th>
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b">DESKRIPSI / KETERANGAN</th>
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;text-align:right;width:140px">AKSI</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        }).fail(() => {
            $('#jenisCatatanTableWrapper').html('<div style="text-align:center;padding:24px;color:#dc2626">Terjadi kesalahan saat memuat data.</div>');
        });
    },

    editJenisCatatan(id, nama, desc, warna) {
        $('#f_jenisBukuId').val(id);
        $('#f_jenisBukuNama').val(nama).focus();
        $('#f_jenisBukuDesc').val(desc);
        $('#f_jenisBukuWarna').val(warna || 'badge-info');
        $('#lblFormJenisCatatan').html(`✏️ Edit Jenis Catatan: <strong>${this.escapeHtml(nama)}</strong>`);
        $('#btnSaveJenisCatatan').text('💾 Update');
        $('#btnCancelEditJenisCatatan').show();
    },

    resetJenisCatatanForm() {
        $('#f_jenisBukuId').val('0');
        $('#f_jenisBukuNama').val('');
        $('#f_jenisBukuDesc').val('');
        $('#f_jenisBukuWarna').val('badge-info');
        $('#lblFormJenisCatatan').html('➕ Tambah Jenis Catatan Baru');
        $('#btnSaveJenisCatatan').text('💾 Simpan');
        $('#btnCancelEditJenisCatatan').hide();
    },

    submitSaveJenisCatatan() {
        const id = parseInt($('#f_jenisBukuId').val()) || 0;
        const nama_jenis = $('#f_jenisBukuNama').val().trim();
        const deskripsi = $('#f_jenisBukuDesc').val().trim();
        const warna_badge = $('#f_jenisBukuWarna').val() || 'badge-info';

        if (!nama_jenis) {
            this.toast('Gagal', 'Nama jenis catatan wajib diisi!', 'error');
            $('#f_jenisBukuNama').focus();
            return;
        }

        const $btn = $('#btnSaveJenisCatatan');
        const origText = id > 0 ? '💾 Update' : '💾 Simpan';
        $btn.prop('disabled', true).text('Menyimpan...');

        this.api('buku_penghubung.php?action=save_type', {
            method: 'POST',
            data: { id, nama_jenis, deskripsi, warna_badge }
        }).done(res => {
            if (res && res.success) {
                this.toast('Berhasil', res.message || 'Jenis catatan tersimpan', 'success');
                this.resetJenisCatatanForm();
                this._loadJenisCatatanList();
                this._populateBukuJenisFilter('#bukuJenis');
                this.loadBukuTable();
            } else {
                this.toast('Gagal', (res && res.message) || 'Gagal menyimpan jenis catatan', 'error');
            }
        }).fail(xhr => {
            let msg = 'Terjadi kesalahan saat menyimpan';
            try {
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                } else if (xhr.responseText) {
                    const parsed = JSON.parse(xhr.responseText);
                    if (parsed && parsed.message) msg = parsed.message;
                }
            } catch(e) {}
            this.toast('Gagal', msg, 'error');
        }).always(() => {
            $btn.prop('disabled', false).text(origText);
        });
    },

    deleteJenisCatatan(id, nama) {
        EModal.confirm({
            title: 'Hapus Jenis Catatan',
            message: `Apakah Anda yakin ingin menghapus jenis catatan <strong>${this.escapeHtml(nama)}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('buku_penghubung.php?action=delete_type', {
                    method: 'POST',
                    data: { id }
                }).done(res => {
                    if (res && res.success) {
                        this.toast('Berhasil', res.message || 'Jenis catatan dihapus', 'success');
                        this.resetJenisCatatanForm();
                        this._loadJenisCatatanList();
                        this._populateBukuJenisFilter('#bukuJenis');
                        this.loadBukuTable();
                    } else {
                        this.toast('Gagal', (res && res.message) || 'Gagal menghapus jenis catatan', 'error');
                    }
                }).fail(xhr => {
                    let msg = 'Gagal menghapus jenis catatan';
                    try {
                        if (xhr.responseJSON && xhr.responseJSON.message) msg = xhr.responseJSON.message;
                    } catch(e) {}
                    this.toast('Gagal', msg, 'error');
                });
            }
        });
    },

    // ==================== LAPORAN JURNAL VIEW (Tab inside Jurnal Mengajar) ====================
    renderLaporanJurnal($container, embedded = false) {
        const today = Curriculum.getLocalDateStr();
        const weekAgo = Curriculum.getLocalDateStr(-7);
        const inner = `
            <div class="filter-bar" style="flex-wrap:wrap;gap:10px;">
                <div class="filter-item"><label>Dari</label><input type="date" class="form-input-acad" id="lapJurnalDari" value="${weekAgo}"></div>
                <div class="filter-item"><label>Sampai</label><input type="date" class="form-input-acad" id="lapJurnalSampai" value="${today}"></div>
                <div class="filter-item">
                    <label>Jenis Jurnal</label>
                    <select class="form-select-acad" id="lapJurnalJenis">
                        <option value="">Semua Jenis</option>
                        <option value="kbm">KBM / Mengajar</option>
                        <option value="kepsek">Kepala Sekolah</option>
                        <option value="waka">Waka</option>
                        <option value="tendik">Tendik</option>
                        <option value="bk">Guru BK</option>
                        <option value="guru_wali">Guru Wali</option>
                        <option value="wali_kelas">Wali Kelas</option>
                        <option value="non_kbm">Non-KBM</option>
                    </select>
                </div>
                <div class="filter-item"><label>Kelas</label><select class="form-select-acad" id="lapJurnalKelas"><option value="">Semua Kelas</option></select></div>
                <div class="filter-item"><button class="btn-acad btn-acad-primary" onclick="Curriculum.loadLaporanJurnal()">📋 Tampilkan</button></div>
            </div>
            <div id="lapJurnalSummary" style="margin-bottom:12px;"></div>
            <div id="lapJurnalWrapper"></div>
        `;
        if (embedded) {
            $container.html(inner);
        } else {
            $container.html(`<div class="acad-card"><div class="acad-card-header"><div><h3>📊 Laporan Jurnal Mengajar</h3><p class="acad-subtitle">Laporan jurnal per kelas, jenis kegiatan, dan rentang tanggal.</p></div></div><div class="acad-card-body">${inner}</div></div>`);
        }
        this.api('kelas.php?action=list').done(res => {
            const { isHomeroom, classes } = this._filterHomeroomClasses('laporan_jurnal', res.data);
            const opts = classes.map(k => `<option value="${k.id}">${this.escapeHtml(k.nama_kelas)}</option>`).join('');
            if (isHomeroom) {
                $('#lapJurnalKelas').html(opts || '<option value="">Tidak ada kelas wali</option>');
                if (classes.length > 0) $('#lapJurnalKelas').val(String(classes[0].id));
            } else {
                $('#lapJurnalKelas').append(opts);
            }
        });
    },

    loadLaporanJurnal() {
        const dari = $('#lapJurnalDari').val(), sampai = $('#lapJurnalSampai').val(), kelas = $('#lapJurnalKelas').val(), jenis = $('#lapJurnalJenis').val() || '';
        let url = `jurnal.php?action=report&type=kelas&tanggal=${encodeURIComponent(dari)}&tanggal_akhir=${encodeURIComponent(sampai)}`;
        if (kelas) url += `&kelas_id=${encodeURIComponent(kelas)}`;
        if (jenis) url += `&jenis_jurnal=${encodeURIComponent(jenis)}`;

        this.api(url).done(res => {
            const data = res.data || [];
            const summary = res.summary || {};
            this.state.laporanJurnalData = data;
            this.state.laporanJurnalSummary = summary;

            if (!data.length) {
                $('#lapJurnalSummary').empty();
                $('#lapJurnalWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3><p>Belum ada jurnal dalam rentang tanggal ini.</p></div>`);
                return;
            }

            const abs = summary.absensi_total || { H: 0, S: 0, I: 0, A: 0 };
            const bkTotal = (summary.bk_count || 0) + (summary.guru_wali_count || 0);
            $('#lapJurnalSummary').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;">
                    <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:10px 12px;">
                        <div style="font-size:11px;font-weight:700;color:#0369a1;">TOTAL JURNAL</div>
                        <div style="font-size:20px;font-weight:800;color:#0c4a6e;">${summary.total || data.length}</div>
                    </div>
                    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:10px 12px;">
                        <div style="font-size:11px;font-weight:700;color:#15803d;">REKAP ABSENSI SISWA</div>
                        <div style="font-size:13px;font-weight:700;color:#166534;margin-top:4px;">H: ${abs.H || 0} &bull; S: ${abs.S || 0} &bull; I: ${abs.I || 0} &bull; A: ${abs.A || 0}</div>
                    </div>
                    <div style="background:#faf5ff;border:1px solid #ddd6fe;border-radius:10px;padding:10px 12px;">
                        <div style="font-size:11px;font-weight:700;color:#6d28d9;">BK &amp; GURU WALI</div>
                        <div style="font-size:13px;font-weight:700;color:#5b21b6;margin-top:4px;">${bkTotal} Entri &bull; ${summary.buku_penghubung_count || 0} Buku Penghubung</div>
                    </div>
                </div>
            `);

            const rows = data.map((j, idx) => {
                const jj = j.jenis_jurnal || 'kbm';
                const jl = this._jurnalJenisLabel(jj);
                const badge = `<span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;background:${jl.bg};color:${jl.color};">${jl.label}</span>`;
                const absCell = j.abs_rekap ? `<small style="font-weight:600;color:#334155;">H:${j.abs_rekap.H} S:${j.abs_rekap.S} I:${j.abs_rekap.I} A:${j.abs_rekap.A}</small>` : '-';
                return `
                    <tr class="fade-in" style="animation-delay:${idx*0.02}s">
                        <td>${this.escapeHtml(j.tanggal)}</td>
                        <td>${badge}</td>
                        <td>${this.escapeHtml(j.nama_kelas || j.student_nama || '-')}</td>
                        <td>${jj === 'kbm' ? 'Jam ' + this.escapeHtml(j.jam_ke || '-') : '-'}</td>
                        <td>${this.escapeHtml(j.nama_mapel || '-')}</td>
                        <td>${this.escapeHtml(j.guru_nama || '-')}</td>
                        <td style="max-width:200px;">${this.escapeHtml(j.tujuan_pembelajaran || j.catatan || '-')}</td>
                        <td>${absCell}</td>
                    </tr>
                `;
            }).join('');
            $('#lapJurnalWrapper').html(`
                <div style="margin-bottom:12px; text-align:right;"><button class="btn-acad btn-acad-outline" onclick="Curriculum.printJurnalReport()">🖨️ Cetak Laporan PDF</button></div>
                <div class="data-table-wrapper"><table class="data-table" id="lapJurnalTable"><thead><tr><th>Tanggal</th><th>Jenis</th><th>Kelas / Siswa</th><th>Jam</th><th>Mapel</th><th>Guru / Pengisi</th><th>TP / Catatan</th><th>Absensi</th></tr></thead><tbody>${rows}</tbody></table></div>
            `);
        });
    },

    printJurnalReport() {
        const data = this.state.laporanJurnalData;
        const summary = this.state.laporanJurnalSummary || {};
        const dari = $('#lapJurnalDari').val();
        const sampai = $('#lapJurnalSampai').val();
        if (!data || !data.length) return;

        const school = this.state.school || {};
        const kopImg = school.kop_surat ? `<img src="${this.baseUrl}${String(school.kop_surat).replace(/^\/+/, '')}" style="max-width:100%;max-height:110px;margin-bottom:8px;object-fit:contain;" alt="Kop Surat">` : '';

        const groups = {};
        data.forEach(j => {
            if (!groups[j.tanggal]) groups[j.tanggal] = [];
            groups[j.tanggal].push(j);
        });
        const dates = Object.keys(groups).sort();

        const uniqueTeachers = [...new Set(data.map(j => j.guru_nama))];
        const signerName = uniqueTeachers.length === 1 ? uniqueTeachers[0] : (this.state.user ? this.state.user.nama_lengkap : 'Guru / Petugas');
        const signerId = uniqueTeachers.length === 1 ? data[0].guru_id : (this.state.user ? this.state.user.id : 0);

        let contentHtml = '';
        dates.forEach(date => {
            const formattedDate = this._formatDateIndo ? this._formatDateIndo(date) : date;
            const entries = groups[date];
            let tableRows = entries.map((j, idx) => {
                const jj = j.jenis_jurnal || 'kbm';
                const jl = this._jurnalJenisLabel(jj);
                let absentText = jj === 'kbm' ? (j.siswa_tidak_hadir || 'Semua Hadir') : (j.student_nama ? `Siswa: ${j.student_nama}` : '-');
                absentText = this.escapeHtml(absentText).replace(/\n/g, '<br>');
                if (j.abs_rekap) {
                    absentText += `<div style="margin-top:3px;font-size:9px;color:#334155;">H:${j.abs_rekap.H} S:${j.abs_rekap.S} I:${j.abs_rekap.I} A:${j.abs_rekap.A}</div>`;
                }
                return `
                    <tr>
                        <td style="text-align:center;border:1px solid #1a202c;padding:5px;">${idx + 1}</td>
                        <td style="text-align:center;border:1px solid #1a202c;padding:5px;">${this.escapeHtml(jl.label)}</td>
                        <td style="text-align:center;border:1px solid #1a202c;padding:5px;">${this.escapeHtml(j.nama_kelas || j.student_kelas || '-')}</td>
                        <td style="text-align:center;border:1px solid #1a202c;padding:5px;">${this.escapeHtml(j.jam_ke || '-')}</td>
                        <td style="border:1px solid #1a202c;padding:5px;">${this.escapeHtml(j.nama_mapel || '-')}<br><small>${this.escapeHtml(j.guru_nama || '')}</small></td>
                        <td style="border:1px solid #1a202c;padding:5px;">${this.escapeHtml(j.tujuan_pembelajaran || '-')}</td>
                        <td style="border:1px solid #1a202c;padding:5px;">${this.escapeHtml(j.catatan || '-')}</td>
                        <td style="font-size:10px;color:#b91c1c;border:1px solid #1a202c;padding:5px;">${absentText}</td>
                    </tr>
                `;
            }).join('');

            contentHtml += `
                <div class="jurnal-group" style="page-break-inside:avoid;margin-bottom:20px;">
                    <div style="font-weight:bold;font-size:12.5px;margin-bottom:6px;">Tanggal: ${formattedDate}</div>
                    <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
                        <thead>
                            <tr style="background:#f1f5f9;">
                                <th style="width:32px;border:1px solid #1a202c;padding:6px;">No</th>
                                <th style="width:82px;border:1px solid #1a202c;padding:6px;">Jenis</th>
                                <th style="width:68px;border:1px solid #1a202c;padding:6px;">Kelas</th>
                                <th style="width:52px;border:1px solid #1a202c;padding:6px;">Jam</th>
                                <th style="width:140px;border:1px solid #1a202c;padding:6px;">Mapel / Guru</th>
                                <th style="border:1px solid #1a202c;padding:6px;">TP</th>
                                <th style="border:1px solid #1a202c;padding:6px;">Catatan</th>
                                <th style="width:130px;border:1px solid #1a202c;padding:6px;">Kehadiran / Siswa</th>
                            </tr>
                        </thead>
                        <tbody>${tableRows}</tbody>
                    </table>
                </div>
            `;
        });

        const abs = summary.absensi_total || { H: 0, S: 0, I: 0, A: 0 };
        const summaryHtml = `
            <div style="display:flex;gap:12px;margin-bottom:16px;font-size:11px;">
                <div style="flex:1;border:1px solid #94a3b8;padding:8px 10px;border-radius:4px;"><strong>Total Jurnal:</strong> ${summary.total || data.length} entri</div>
                <div style="flex:1;border:1px solid #94a3b8;padding:8px 10px;border-radius:4px;"><strong>Rekap Absensi Siswa:</strong> Hadir ${abs.H || 0} &bull; Sakit ${abs.S || 0} &bull; Izin ${abs.I || 0} &bull; Alpa ${abs.A || 0}</div>
                <div style="flex:1;border:1px solid #94a3b8;padding:8px 10px;border-radius:4px;"><strong>BK / Guru Wali / Penghubung:</strong> ${summary.bk_count || 0} / ${summary.guru_wali_count || 0} / ${summary.buku_penghubung_count || 0}</div>
            </div>
        `;

        const formattedEndDate = this.formatDate(sampai);
        const verifyLink = `${window.location.origin}${this.baseUrl}modules/e-academic/verify_jurnal.php?guru_id=${signerId}&dari=${dari}&sampai=${sampai}`;
        const qrUrl = `${window.location.origin}${this.baseUrl}modules/e-xam-card/api/qr.php?size=3&data=${encodeURIComponent(verifyLink)}`;

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <html>
            <head>
                <title>Laporan Jurnal</title>
                <style>
                    @page { size: landscape; margin: 12mm; }
                    body { font-family: Arial, sans-serif; color: #1a202c; margin: 0; }
                    .kop { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
                    .header-title { font-size: 16px; font-weight: bold; text-align: center; margin: 8px 0 4px; text-transform: uppercase; }
                    .header-sub { font-size: 11px; text-align: center; color: #475569; margin-bottom: 14px; }
                    .sign-row { margin-top: 28px; display: flex; justify-content: space-between; font-size: 11.5px; page-break-inside: avoid; }
                    .sign-box { width: 250px; text-align: center; }
                    .signature-name { font-weight: bold; text-decoration: underline; margin-top: 6px; }
                </style>
            </head>
            <body>
                <div class="kop">${kopImg}<h2 style="margin:0;font-size:15px;text-transform:uppercase;">${this.escapeHtml(school.nama || 'E-Portal Sekolah')}</h2></div>
                <div class="header-title">Laporan Jurnal Kegiatan &amp; Pembelajaran</div>
                <div class="header-sub">Periode: ${this.escapeHtml(dari)} s.d. ${this.escapeHtml(sampai)}</div>
                ${summaryHtml}
                ${contentHtml}
                <div class="sign-row">
                    <div class="sign-box">
                        <div>Mengetahui,</div>
                        <div>Kepala Sekolah</div>
                        <div style="height:68px;"></div>
                        <div class="signature-name">${this.escapeHtml(school.kepala_sekolah || '_______________________')}</div>
                    </div>
                    <div class="sign-box">
                        <div>${formattedEndDate}</div>
                        <div>Guru / Petugas,</div>
                        <div style="margin:6px auto;"><img src="${qrUrl}" alt="QR Verifikasi" style="width:70px;height:70px;border:1px solid #cbd5e1;padding:3px;background:#fff;" /></div>
                        <div class="signature-name">${this.escapeHtml(signerName)}</div>
                    </div>
                </div>
                <script>window.onload = function() { setTimeout(function(){ window.print(); }, 300); };<\/script>
            </body>
            </html>
        `);
        printWin.document.close();
    },

    // ==================== LAPORAN KEHADIRAN VIEW ====================
    renderLaporanKehadiran($container) {
        const today = Curriculum.getLocalDateStr();
        const monthAgo = Curriculum.getLocalDateStr(-30);
        $container.html(`
            <div class="acad-card">
                <div class="acad-card-header"><div><h3>📊 Laporan Kehadiran</h3><p class="acad-subtitle">Rekapitulasi kehadiran siswa dan ketidakhadiran guru.</p></div></div>
                <div class="acad-card-body">
                    <div class="filter-bar">
                        <div class="filter-item"><label>Dari</label><input type="date" class="form-input-acad" id="lapHadirDari" value="${monthAgo}"></div>
                        <div class="filter-item"><label>Sampai</label><input type="date" class="form-input-acad" id="lapHadirSampai" value="${today}"></div>
                        <div class="filter-item">
                            <label>Tipe</label>
                            <select class="form-select-acad" id="lapHadirTipe"><option value="guru">Ketidakhadiran Guru</option><option value="piket">Rekap Piket</option></select>
                        </div>
                        <div class="filter-item"><button class="btn-acad btn-acad-primary" onclick="Curriculum.loadLaporanKehadiran()">📋 Tampilkan</button></div>
                    </div>
                    <div id="lapHadirWrapper"></div>
                </div>
            </div>
        `);
    },

    loadLaporanKehadiran() {
        const dari = $('#lapHadirDari').val(), sampai = $('#lapHadirSampai').val(), tipe = $('#lapHadirTipe').val();

        if (tipe === 'guru') {
            this.api(`ketidakhadiran.php?action=rekap&tanggal=${dari}&tanggal_akhir=${sampai}`).done(res => {
                const data = res.data || [];
                if (!data.length) { $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3></div>`); return; }
                const rows = data.map((r, idx) => `
                    <tr class="fade-in" style="animation-delay:${idx*0.03}s">
                        <td>${idx+1}</td>
                        <td><strong>${this.escapeHtml(r.guru_nama)}</strong></td>
                        <td>${this.escapeHtml(r.nik || '-')}</td>
                        <td>${r.sakit}</td>
                        <td>${r.izin}</td>
                        <td><strong>${r.total}</strong></td>
                    </tr>
                `).join('');
                $('#lapHadirWrapper').html(`
                    <div style="margin-bottom:12px; text-align:right;"><button class="btn-acad btn-acad-outline" onclick="Curriculum.printTable('lapHadirTable')">🖨️ Cetak</button></div>
                    <div class="data-table-wrapper"><table class="data-table" id="lapHadirTable"><thead><tr><th>No</th><th>Guru</th><th>NIK</th><th>Sakit</th><th>Izin</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table></div>
                `);
            });
        } else {
            this.api(`piket.php?action=rekap&tanggal=${dari}&tanggal_akhir=${sampai}`).done(res => {
                const data = res.data || [];
                if (!data.length) { $('#lapHadirWrapper').html(`<div class="acad-empty"><h3>Tidak Ada Data</h3></div>`); return; }
                const rows = data.map((r, idx) => `
                    <tr class="fade-in" style="animation-delay:${idx*0.03}s">
                        <td>${idx+1}</td>
                        <td><strong>${this.escapeHtml(r.guru_nama)}</strong></td>
                        <td><strong>${r.total_piket}</strong></td>
                    </tr>
                `).join('');
                $('#lapHadirWrapper').html(`
                    <div style="margin-bottom:12px; text-align:right;"><button class="btn-acad btn-acad-outline" onclick="Curriculum.printTable('lapHadirTable')">🖨️ Cetak</button></div>
                    <div class="data-table-wrapper"><table class="data-table" id="lapHadirTable"><thead><tr><th>No</th><th>Guru Piket</th><th>Total Piket</th></tr></thead><tbody>${rows}</tbody></table></div>
                `);
            });
        }
    },

    // ==================== PRINT HELPER ====================
    printTable(tableId) {
        const table = document.getElementById(tableId);
        if (!table) return;
        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <html><head><title>Cetak Laporan</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                th, td { border: 1px solid #333; padding: 8px; text-align: left; font-size: 12px; }
                th { background: #f0f0f0; font-weight: bold; }
                h2 { text-align: center; margin-bottom: 5px; }
                .subtitle { text-align: center; color: #666; margin-bottom: 20px; }
            </style></head><body>
            <h2>${this.state.school.nama}</h2>
            <p class="subtitle">Dicetak: ${new Date().toLocaleDateString('id-ID')}</p>
            ${table.outerHTML}
            <script>window.print();<\/script>
            </body></html>
        `);
        printWin.document.close();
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
                    
                    table {
                        width: 100% !important;
                        border-collapse: collapse !important;
                        margin-bottom: 14px;
                        page-break-inside: auto;
                    }
                    thead {
                        display: table-header-group;
                    }
                    tr {
                        page-break-inside: avoid;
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
                    tr:first-child td[colspan] {
                        background: #1e293b !important;
                        color: #ffffff !important;
                        font-weight: 800 !important;
                        font-size: 9pt !important;
                        letter-spacing: 1px;
                        padding: 5px !important;
                        text-transform: uppercase;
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

    printDailyRekap(hari) {
        const curHari = hari || this.state.selectedRekapHari || 'Senin';
        const target = document.getElementById('schDailyRekapContainer');
        if (!target) return;

        const table = target.querySelector('table');
        if (!table) {
            EModal.toast({ type: 'warning', title: 'Kosong', message: 'Tidak ada tabel rekap untuk dicetak.' });
            return;
        }

        const cloneTable = table.cloneNode(true);
        const schoolName = this.state.school?.nama || 'E-Portal';
        const acad = this.state.academicYear;
        const thnAjaran = acad ? `Tahun Pelajaran ${acad.tahun_ajaran} (Semester ${acad.semester})` : '';

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <!DOCTYPE html>
            <html lang="id">
            <head>
                <meta charset="UTF-8">
                <title>Rekap Distribusi Harian ${curHari} - ${schoolName}</title>
                <style>
                    @page { size: portrait; margin: 10mm; }
                    body { font-family: Arial, sans-serif; font-size: 9pt; color: #1e293b; padding: 10px; }
                    .header { text-align: center; margin-bottom: 16px; border-bottom: 2px solid #334155; padding-bottom: 8px; }
                    .header h2 { margin: 0 0 4px; font-size: 14pt; font-weight: 800; }
                    .header h3 { margin: 0 0 4px; font-size: 11pt; }
                    .header p { margin: 0; font-size: 9pt; color: #475569; }
                    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 8.5pt; vertical-align: middle; }
                    th { background-color: #f1f5f9; font-weight: bold; text-align: left; }
                </style>
            </head>
            <body>
                <div class="header">
                    <h2>${schoolName.toUpperCase()}</h2>
                    <h3>REKAPITULASI DISTRIBUSI MENGAJAR HARIAN</h3>
                    <p>Hari: <strong>${curHari.toUpperCase()}</strong> | ${thnAjaran}</p>
                </div>
                ${cloneTable.outerHTML}
                <div style="margin-top:20px;display:flex;justify-content:flex-end;">
                    <div style="text-align:center;width:200px;font-size:9pt;">
                        <p>Surabaya, ${new Date().toLocaleDateString('id-ID', {day:'numeric',month:'long',year:'numeric'})}</p>
                        <p style="margin-top:50px;font-weight:bold;">Waka Kurikulum</p>
                    </div>
                </div>
                <script>
                    window.onload = function() { window.print(); window.close(); };
                </script>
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

                const todayStr = Curriculum.getLocalDateStr();
                XLSX.writeFile(wb, `Jadwal_Pelajaran_${cleanFilter}_${todayStr}.xlsx`);
                EModal.toast({ type: 'success', title: 'Berhasil', message: 'File Excel Jadwal Pelajaran berhasil diunduh.' });
            } catch (err) {
                console.error('Export Jadwal Excel error:', err);
                EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal membuat file Excel: ' + err.message });
            }

        });
    },

    // ==================== GLOBAL HELPERS ====================
    api(endpoint, options = {}) {
        let fullUrl = this.moduleUrl + 'api/' + endpoint;
        if (this.state.token && !fullUrl.includes('token=')) {
            fullUrl += (fullUrl.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(this.state.token);
        }
        const isWa = endpoint.includes('wa') || endpoint.includes('send_wa_group');
        const isLongTask = endpoint.includes('action=generate') || endpoint.includes('action=auto_fill_gaps');
        const defaults = {
            url: fullUrl,
            dataType: 'json',
            contentType: 'application/json',
            timeout: isLongTask ? 120000 : (isWa ? 75000 : 30000),
            headers: { 'Authorization': 'Bearer ' + this.state.token }
        };

        if (options.data && typeof options.data === 'object' && !(options.data instanceof FormData)) {
            options.data = JSON.stringify(options.data);
        }

        return $.ajax({ ...defaults, ...options });
    },

    doLogout() {
        EModal.confirm({
            title: 'Logout',
            message: 'Yakin ingin keluar dari E-Academic?',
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
        return name
            .split(' ')
            .map(w => w[0])
            .join('')
            .substring(0, 2)
            .toUpperCase();
    },

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    toast(title, message, type = 'info') {
        const toastType = (type === 'danger' || type === 'error') ? 'error' : (type === 'success' ? 'success' : (type === 'warning' ? 'warning' : 'info'));
        if (window.EModal && typeof EModal.toast === 'function') {
            EModal.toast({
                type: toastType,
                title: title || (toastType === 'success' ? 'Berhasil' : (toastType === 'error' ? 'Gagal' : 'Pemberitahuan')),
                message: message || '',
                duration: 3500
            });
        } else {
            console.log(`[Toast ${toastType}] ${title}: ${message}`);
        }
    },

    // --- E-SCHEDULE FUNCTIONS ---

    // ==============================================
    // DATA KELAS (SCH) WITH WALI_ID
    // ==============================================
    renderSchKelas($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Data Kelas</h3>
                    <div class="sch-toolbar">
                        <button class="btn-acad btn-acad-danger" id="btnBulkDeleteSchKelas" style="display: none; margin-right: 8px;" onclick="Curriculum.bulkDeleteSchKelas()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            Hapus Terpilih
                        </button>
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.importSchKelas()" style="margin-right: 8px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Tarik Data Kelas
                        </button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div class="sch-table-wrapper" id="schKelasTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat data...</h3></div></div>
                </div>
            </div>
        `);
        this.loadSchKelas();
    },

    loadSchKelas() {
        this.api('sch_kelas.php?action=list').done(res => {
            if (!res.data.length) {
                $('#schKelasTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada data</h3></div>');
                return;
            }
            this.state.sch_kelasData = res.data;

            const rows = res.data.map(d => `
                <tr>
                    <td style="width: 40px; text-align: center;"><input type="checkbox" class="sch-kelas-checkbox" value="${d.id}" onchange="Curriculum.toggleBulkDeleteSchKelas()"></td>
                    <td>Tingkat ${d.rombel}</td>
                    <td><strong>${d.nama_kelas}</strong></td>
                    <td>${d.wali_nama ? d.wali_nama : '<span style="color:var(--text-muted)">-</span>'}</td>
                    <td style="width:120px">
                        <div class="sch-actions">
                            <button class="sch-btn-icon" onclick="Curriculum.formSchKelas(${d.id}, '${d.rombel}', '${d.nama_kelas}', '${d.wali_id||''}')" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="sch-btn-icon danger" onclick="Curriculum.deleteSchMaster('sch_kelas', ${d.id})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                        </div>
                    </td>
                </tr>
            `).join('');

            $('#schKelasTable').html(`
                <table class="sch-table">
                    <thead><tr><th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllSchKelas" onchange="$('.sch-kelas-checkbox').prop('checked', this.checked); Curriculum.toggleBulkDeleteSchKelas();"></th><th>Tingkat/Rombel</th><th>Nama Kelas</th><th>Wali Kelas</th><th>Aksi</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        });
    },

    formSchKelas(id = null, rombel = '', nama_kelas = '', wali_id = '') {
        // Fetch users for wali kelas
        this.api('sch_guru.php?action=list').done(res => { // Wait, do we have teachers? Let's assume we can fetch teachers from somewhere, or just use a generic endpoint. Actually, I can just show the modal and then populate it.
            let opts = '<option value="">-- Pilih Wali Kelas (Opsional) --</option>';
            // Since we need teachers, maybe we call `sch_guru.php?action=list`? 
            if(res.success) {
                res.data.forEach(g => {
                    opts += `<option value="${g.id_user}" ${wali_id == g.id_user ? 'selected' : ''}>${g.nama_guru}</option>`;
                });
            }
            
            let rombelOpts = '';
            for(let i=1; i<=12; i++) rombelOpts += `<option value="${i}" ${rombel==i?'selected':''}>Tingkat ${i}</option>`;

            EModal.form({
                title: id ? 'Edit Data Kelas' : 'Tambah Kelas Baru',
                form: `
                    <input type="hidden" id="fmId" value="${id || ''}">
                    <div class="sch-form-row">
                        <div class="form-group"><label>Tingkat</label><select class="form-select" id="fmRombel">${rombelOpts}</select></div>
                        <div class="form-group"><label>Nama Kelas</label><input class="form-input" id="fmNamaKelas" required value="${nama_kelas}"></div>
                    </div>
                    <div class="form-group" style="margin-top:16px;">
                        <label>Wali Kelas</label>
                        <select class="form-select" id="fmWaliId">${opts}</select>
                    </div>
                `,
                onConfirm: () => {
                    const data = { 
                        id: $('#fmId').val(),
                        rombel: $('#fmRombel').val(),
                        nama_kelas: $('#fmNamaKelas').val(),
                        wali_id: $('#fmWaliId').val()
                    };
                    const action = id ? 'update' : 'create';
                    this.api('sch_kelas.php?action=' + action, { method: 'POST', data }).done(res => {
                        if (res.success) {
                            EModal.closeAll();
                            this.loadSchKelas();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                        }
                    });
                    return false;
                }
            });
        });
    },

    // ==============================================
    // DATA MAPEL (SCH)
    // ==============================================
    renderSchMapel($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Mata Pelajaran</h3>
                    <div class="sch-toolbar">
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.formSchMapel()">Tambah Baru</button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div class="sch-table-wrapper" id="schMapelTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat data...</h3></div></div>
                </div>
            </div>
        `);
        this.loadSchMapel();
    },

    loadSchMapel() {
        this.api('sch_mapel.php?action=list').done(res => {
            if (!res.data.length) {
                $('#schMapelTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada data</h3></div>');
                return;
            }
            const rows = res.data.map(d => `
                <tr>
                    <td>${d.kode_mapel || '-'}</td>
                    <td>${d.nama_mapel}</td>
                    <td style="width:120px">
                        <div class="sch-actions">
                            <button class="sch-btn-icon" onclick="Curriculum.formSchMapel(${d.id}, '${d.kode_mapel || ''}', '${d.nama_mapel}')" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                            <button class="sch-btn-icon danger" onclick="Curriculum.deleteSchMaster('sch_mapel', ${d.id})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                        </div>
                    </td>
                </tr>
            `).join('');
            $('#schMapelTable').html(`<table class="sch-table"><thead><tr><th>Kode Mapel</th><th>Nama Mapel</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
        });
    },

    formSchMapel(id = null, kode = '', nama = '') {
        EModal.form({
            title: id ? 'Edit Mapel' : 'Tambah Mapel',
            form: `
                <input type="hidden" id="fmId" value="${id || ''}">
                <div class="form-group"><label>Kode Mata Pelajaran</label><input class="form-input" id="fmKode" required value="${kode}"></div>
                <div class="form-group" style="margin-top:16px;"><label>Nama Mata Pelajaran</label><input class="form-input" id="fmNama" required value="${nama}"></div>
            `,
            onConfirm: () => {
                const data = { id: $('#fmId').val(), kode_mapel: $('#fmKode').val(), nama_mapel: $('#fmNama').val() };
                const action = id ? 'update' : 'create';
                this.api('sch_mapel.php?action=' + action, { method: 'POST', data }).done(res => {
                    if (res.success) {
                        EModal.closeAll();
                        this.loadSchMapel();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    }
                });
                return false;
            }
        });
    },

    // ==============================================
    // DATA GURU (SCH)
    // ==============================================
    renderSchGuru($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3 style="display:flex; align-items:center; gap:10px;">Data Guru <span id="totalGuruBadge" style="font-size:0.8rem; background:var(--primary); color:white; padding:2px 8px; border-radius:12px; font-weight:600; display:none;">0</span></h3>
                    <div class="sch-toolbar">
                        <button class="btn-acad btn-acad-danger" id="btnBulkDeleteSchGuru" style="display: none; margin-right: 8px;" onclick="Curriculum.bulkDeleteSchGuru()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            Hapus Terpilih
                        </button>
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.importSchGuru()" style="margin-right: 8px;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Tarik Data Guru
                        </button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div class="sch-table-wrapper" id="schGuruTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat data...</h3></div></div>
                </div>
            </div>
        `);
        this.loadSchGuru();
    },

    loadSchGuru() {
        this.api('sch_guru.php?action=list').done(res => {
            const list = res.data || [];
            $('#totalGuruBadge').text(list.length || 0).show();
            if (!list.length) {
                $('#schGuruTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada data</h3></div>');
                return;
            }
            const bkCount = list.filter(d => d.is_bk).length;
            const infoNote = `<div style="margin-bottom:10px;padding:8px 12px;border-radius:8px;background:#f0f9ff;border:1px solid #bae6fd;color:#0369a1;font-size:0.8rem;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;">
                <span>ℹ️ Hanya menampilkan <strong>Pendidik (Guru)</strong> &amp; <strong>Guru BK</strong> aktif dari Portal Admin. Tendik, Kepala Sekolah &amp; Pembina Ekskur tidak dimasukkan ke Data Guru.</span>
                <span><strong>${list.length - bkCount}</strong> Guru Mapel &bull; <strong>${bkCount}</strong> Guru BK</span>
            </div>`;
            const rows = list.map((d, idx) => `
                <tr>
                    <td style="width: 40px; text-align: center;"><input type="checkbox" class="sch-guru-checkbox" value="${d.id}" onchange="Curriculum.toggleBulkDeleteSchGuru()"></td>
                    <td style="width: 50px; text-align:center;">${idx + 1}</td>
                    <td>
                        <strong title="NIP/Username">${this.escapeHtml(d.kode_guru)}</strong><br>
                        <span class="badge" style="background:#e2e8f0; color:#475569; font-size:11px; padding:2px 6px; border-radius:4px;" title="Kode Singkat dari E-Portal">${this.escapeHtml(d.singkatan || '-')}</span>
                    </td>
                    <td>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <strong>${this.escapeHtml(d.nama_guru)}</strong>
                            ${d.is_bk ? '<span style="background:#ede9fe;color:#6d28d9;border:1px solid #ddd6fe;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;">Guru BK</span>' : '<span style="background:#dcfce7;color:#15803d;border:1px solid #bbf7d0;font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;">Pendidik</span>'}
                        </div>
                        <small style="color:var(--text-muted); font-size:0.8rem;">${this.escapeHtml(d.tupoksi || d.kategori_resolved || '-')}</small>
                    </td>
                    <td style="width:120px">
                        <div class="sch-actions">
                            <button class="sch-btn-icon danger" onclick="Curriculum.deleteSchMaster('sch_guru', ${d.id})" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                        </div>
                    </td>
                </tr>
            `).join('');
            $('#schGuruTable').html(`${infoNote}<table class="sch-table"><thead><tr><th style="width: 40px; text-align: center;"><input type="checkbox" id="selectAllSchGuru" onchange="$('.sch-guru-checkbox').prop('checked', this.checked); Curriculum.toggleBulkDeleteSchGuru();"></th><th style="width: 50px; text-align:center;">No.</th><th>NIP & Kode</th><th>Nama Guru &amp; Kategori</th><th>Aksi</th></tr></thead><tbody>${rows}</tbody></table>`);
        });
    },



    formSchGuru(id = null, kode = '', nama = '') {
        EModal.form({
            title: id ? 'Edit Guru' : 'Tambah Guru',
            form: `
                <input type="hidden" id="fmId" value="${id || ''}">
                <div class="sch-form-row">
                    <div class="form-group"><label>Kode Guru</label><input class="form-input" id="fmKode" required value="${kode}"></div>
                    <div class="form-group"><label>Nama Guru</label><input class="form-input" id="fmNama" required value="${nama}"></div>
                </div>
            `,
            onConfirm: () => {
                const data = { id: $('#fmId').val(), kode_guru: $('#fmKode').val(), nama_guru: $('#fmNama').val() };
                const action = id ? 'update' : 'create';
                this.api('sch_guru.php?action=' + action, { method: 'POST', data }).done(res => {
                    if (res.success) {
                        EModal.closeAll();
                        this.loadSchGuru();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                    }
                });
                return false;
            }
        });
    },

    importSchGuru() {
        const l = EModal.loading('Memuat data tupoksi...');
        this.api('sch_guru.php?action=list_tupoksi_guru').done(res => {
            EModal.close(l);
            let options = '';
            res.data.forEach(t => {
                options += `<label style="display:block; margin-bottom:8px; cursor:pointer;"><input type="checkbox" class="tupoksi-cb form-checkbox" value="${t}" style="margin-right:8px;"> ${t}</label>`;
            });

            EModal.confirm({
                title: 'Tarik Data Guru',
                message: `
                    <p style="margin-bottom:15px;color:var(--text-muted);font-size:0.9rem; text-align:left;">
                        Sumber otomatis disaring khusus <strong>Pendidik (Guru)</strong> &amp; <strong>Guru BK</strong> aktif dari Portal Admin. Centang tupoksi spesifik, atau biarkan kosong untuk menarik semuanya.
                    </p>
                    <div class="form-group" style="text-align:left; max-height:200px; overflow-y:auto; border:1px solid var(--border-color); padding:12px; border-radius:6px;">
                        ${options}
                    </div>
                `,
                type: 'info',
                confirmText: 'Tarik Data',
                onConfirm: () => {
                    let selected = [];
                    $('.tupoksi-cb:checked').each(function() {
                        selected.push($(this).val());
                    });
                    const tupoksi = selected.join(',');
                    const url = `sch_guru.php?action=import_portal${tupoksi ? '&tupoksi='+encodeURIComponent(tupoksi) : ''}`;
                    const l2 = EModal.loading('Menarik data guru...');
                    this.api(url, { method: 'POST' }).done(resImp => {
                        EModal.close(l2);
                        EModal.closeAll();
                        EModal.toast({ title: 'Selesai!', message: resImp.message, type: 'success' });
                        this.loadSchGuru();
                    }).fail(xhr => {
                        EModal.close(l2);
                        EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menarik data.' });
                    });
                    return false;
                }
            });
        }).fail(() => {
            EModal.close(l);
            EModal.toast({type:'error', message:'Gagal memuat daftar tupoksi'});
        });
    },

    toggleBulkDeleteSchGuru() {
        const checked = $('.sch-guru-checkbox:checked').length;
        if (checked > 0) {
            $('#btnBulkDeleteSchGuru').show();
            $('#btnBulkDeleteSchGuru').html(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Hapus Terpilih (${checked})`);
        } else {
            $('#btnBulkDeleteSchGuru').hide();
        }
        
        const total = $('.sch-guru-checkbox').length;
        $('#selectAllSchGuru').prop('checked', total > 0 && checked === total);
    },

    bulkDeleteSchGuru() {
        const ids = [];
        $('.sch-guru-checkbox:checked').each(function() {
            ids.push($(this).val());
        });

        if (ids.length === 0) return;

        EModal.confirm({
            title: 'Hapus Guru Massal',
            message: `Yakin ingin menghapus <strong>${ids.length}</strong> guru yang dipilih?`,
            type: 'danger',
            confirmText: 'Ya, Hapus Semua',
            onConfirm: () => {
                const l = EModal.loading('Menghapus guru...');
                this.api('sch_guru.php?action=delete', { method: 'POST', data: { ids } }).done(res => {
                    EModal.close(l);
                    EModal.toast({ title: 'Terhapus!', message: res.message, type: 'success' });
                    $('#btnBulkDeleteSchGuru').hide();
                    this.loadSchGuru();
                }).fail(xhr => {
                    EModal.close(l);
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error.' });
                });
            }
        });
    },

    formatDate(dateStr) {
        return this._formatDateIndo ? this._formatDateIndo(dateStr) : (dateStr || '-');
    },

    reloadCurrentPage() {
        if (typeof this.renderPage === 'function') {
            this.renderPage(this.state.currentRoute);
        } else {
            this.loadRouteFromHash();
        }
    },

    deleteMaster(type, id) {
        const map = { jam: 'sch_jam', kelas: 'sch_kelas', mapel: 'sch_mapel', guru: 'sch_guru' };
        return this.deleteSchMaster(map[type] || type, id);
    },

    deleteSchMaster(type, id) {
        EModal.confirm({
            title: 'Hapus Data',
            message: 'Yakin menghapus data ini?',
            type: 'danger',
            onConfirm: () => {
                this.api(type + '.php?action=delete', { method: 'POST', data: {id} }).done(res => {
                    if(type == 'sch_jam') this.renderSchJam($('#mainContent'));
                    if(type == 'sch_kelas') this.loadSchKelas();
                    if(type == 'sch_mapel') this.loadSchMapel();
                    if(type == 'sch_guru') this.loadSchGuru();
                    EModal.toast({ type: 'success', message: 'Dihapus' });
                });
            }
        });
    },


    renderSchJam($container) {
        this.state.jamViewMode = this.state.jamViewMode || 'compact';
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header" style="flex-wrap:wrap;gap:10px;">
                    <h3>Daftar Jam Belajar</h3>
                    <div class="sch-toolbar" style="flex-wrap:wrap;gap:6px;">
                        <div style="display:inline-flex;background:#f1f5f9;border-radius:8px;padding:2px;border:1px solid #e2e8f0;margin-right:4px;">
                            <button type="button" class="btn btn-sm" id="btnJamViewCompact" onclick="Curriculum.setJamViewMode('compact')" style="border-radius:6px;font-size:0.78rem;padding:4px 10px;border:none;cursor:pointer;font-weight:600;background:${this.state.jamViewMode==='compact'?'#fff':'transparent'};color:${this.state.jamViewMode==='compact'?'#0f172a':'#64748b'};">Tabel Ringkas</button>
                            <button type="button" class="btn btn-sm" id="btnJamViewDay" onclick="Curriculum.setJamViewMode('day')" style="border-radius:6px;font-size:0.78rem;padding:4px 10px;border:none;cursor:pointer;font-weight:600;background:${this.state.jamViewMode==='day'?'#fff':'transparent'};color:${this.state.jamViewMode==='day'?'#0f172a':'#64748b'};">Per Hari</button>
                        </div>
                        <button class="btn btn-outline btn-sm" onclick="Curriculum.exportData('jam')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Export</button>
                        <button class="btn btn-outline btn-sm" onclick="Curriculum.importData('jam')"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Import</button>
                        <button class="btn btn-outline btn-sm" id="btnCopyJam">Salin Data Hari</button>
                        <button class="btn btn-primary btn-sm" onclick="Curriculum.formJam()">+ Tambah Jam</button>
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
                    this.api('sch_jam.php?action=copy', {method:'POST', data}).done(() => {
                        EModal.closeAll();
                        this.loadSchJamData();
                        EModal.toast({ type: 'success', title: 'Berhasil', message: 'Data jam berhasil disalin.' });
                    });
                    return false;
                }
            });
        });

        this.loadSchJamData();
    },

    setJamViewMode(mode) {
        this.state.jamViewMode = mode;
        $('#btnJamViewCompact').css({ background: mode === 'compact' ? '#fff' : 'transparent', color: mode === 'compact' ? '#0f172a' : '#64748b' });
        $('#btnJamViewDay').css({ background: mode === 'day' ? '#fff' : 'transparent', color: mode === 'day' ? '#0f172a' : '#64748b' });
        this.renderSchJamView();
    },

    loadSchJamData() {
        this.api('sch_jam.php?action=list').done(res => {
            this.state.jamData = res.data || [];
            this.renderSchJamView();
        });
    },

    renderSchJamView() {
        const data = this.state.jamData || [];
        if (!data.length) {
            $('#jamTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Belum ada jam belajar</h3><p>Tambahkan jam belajar per hari untuk menyusun blok jadwal.</p></div>');
            return;
        }
        const hasSabtu = data.some(x => x.hari === 'Sabtu');
        const days = hasSabtu ? ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
        const mode = this.state.jamViewMode || 'compact';

        if (mode === 'day') {
            let cards = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;">';
            days.forEach(day => {
                const items = data.filter(x => x.hari === day).sort((a, b) => parseInt(a.jam_ke) - parseInt(b.jam_ke));
                cards += `<div style="border:1px solid var(--border-color);border-radius:10px;background:#fff;overflow:hidden;">
                    <div style="background:#f8fafc;padding:8px 12px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:0.86rem;">${day}</strong>
                        <span style="font-size:0.72rem;color:#64748b;">${items.length} slot</span>
                    </div>
                    <div style="padding:8px;display:flex;flex-direction:column;gap:5px;">
                        ${items.length ? items.map(cell => {
                            const isNon = cell.tipe !== 'Pembelajaran';
                            const timeLabel = (cell.jam_mulai && cell.jam_selesai) ? `${String(cell.jam_mulai).slice(0,5)}-${String(cell.jam_selesai).slice(0,5)}` : '';
                            return `<div class="jam-compact-cell ${isNon ? 'is-non-kbm' : ''}" style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                                <div style="min-width:0;">
                                    <div style="font-size:0.78rem;font-weight:700;color:${isNon ? '#9a3412' : '#0f172a'};"><span class="jam-tipe-dot"></span>${cell.jam_ke}. ${this.escapeHtml(cell.nama_jam)}</div>
                                    <div class="jam-compact-time">${this.escapeHtml(cell.tipe)}${timeLabel ? ' • ' + timeLabel : ''}</div>
                                </div>
                                <div style="display:flex;gap:3px;flex-shrink:0;">
                                    <button type="button" class="sch-btn-icon" style="width:24px;height:24px;" onclick="Curriculum.formJam(${cell.id})" title="Edit"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                    <button type="button" class="sch-btn-icon danger" style="width:24px;height:24px;" onclick="Curriculum.deleteMaster('jam', ${cell.id})" title="Hapus"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                                </div>
                            </div>`;
                        }).join('') : '<div style="font-size:0.78rem;color:#94a3b8;text-align:center;padding:10px;">Kosong</div>'}
                    </div>
                </div>`;
            });
            cards += '</div>';
            $('#jamTable').html(cards);
            return;
        }

        let maxJamKe = 0;
        data.forEach(d => { if (parseInt(d.jam_ke) > maxJamKe) maxJamKe = parseInt(d.jam_ke); });
        if (maxJamKe === 0) maxJamKe = 1;

        let html = `<div style="font-size:0.75rem;color:#64748b;margin-bottom:8px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;">
            <span><span class="jam-tipe-dot" style="background:#0ea5e9;"></span> Pembelajaran</span>
            <span><span class="jam-tipe-dot" style="background:#f97316;"></span> Non-Pembelajaran (Istirahat / Upacara / Pembiasaan)</span>
            <span style="margin-left:auto;">Arahkan kursor ke sel untuk edit / hapus</span>
        </div>`;
        html += `<div style="overflow-x:auto"><table class="jam-compact-table"><thead><tr><th style="width:46px;text-align:center;">Jam</th>`;
        days.forEach(day => { html += `<th>${day}</th>`; });
        html += '</tr></thead><tbody>';

        for (let i = 1; i <= maxJamKe; i++) {
            html += `<tr><td style="text-align:center;font-weight:700;color:#475569;background:#f8fafc;">${i}</td>`;
            days.forEach(day => {
                const cell = data.find(x => x.hari === day && parseInt(x.jam_ke) === i);
                if (cell) {
                    const isNon = cell.tipe !== 'Pembelajaran';
                    const timeLabel = (cell.jam_mulai && cell.jam_selesai) ? `${String(cell.jam_mulai).slice(0,5)}-${String(cell.jam_selesai).slice(0,5)}` : '';
                    html += `<td>
                        <div class="jam-compact-cell ${isNon ? 'is-non-kbm' : ''}">
                            <div style="font-weight:600;color:${isNon ? '#9a3412' : '#0f172a'};padding-right:40px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${this.escapeHtml(cell.nama_jam)} (${this.escapeHtml(cell.tipe)})">
                                <span class="jam-tipe-dot"></span>${this.escapeHtml(cell.nama_jam)}
                            </div>
                            <div class="jam-compact-time">${this.escapeHtml(cell.tipe)}${timeLabel ? ' • ' + timeLabel : ''}</div>
                            <div class="jam-compact-actions">
                                <button type="button" onclick="Curriculum.formJam(${cell.id})" title="Edit">✎</button>
                                <button type="button" class="del" onclick="Curriculum.deleteMaster('jam', ${cell.id})" title="Hapus">×</button>
                            </div>
                        </div>
                    </td>`;
                } else {
                    html += `<td style="text-align:center;color:#cbd5e1;font-size:0.72rem;background:#fafafa;">—</td>`;
                }
            });
            html += '</tr>';
        }
        html += '</tbody></table></div>';
        $('#jamTable').html(html);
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
                this.api('sch_jam.php?action=' + act, { method:'POST', data }).done(res => {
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
    renderSchDistribusi($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Penugasan / Distribusi Mengajar</h3>
                    <div class="sch-toolbar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                        <button class="btn btn-sm" id="btnBulkDeleteDist" style="display:none;background:#fee2e2;color:#dc2626;border:1px solid #fca5a5;font-weight:600;" onclick="Curriculum.bulkDeleteDistribusi()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:2px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg> Hapus Terpilih (<span id="bulkDistCount">0</span>)
                        </button>
                        <button class="btn btn-sm" style="background:#fef2f2;color:#ef4444;border:1px solid #fecaca;font-weight:600;" onclick="Curriculum.clearAllDistribusi()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:2px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Hapus Semua
                        </button>
                        <button class="btn btn-outline" onclick="Curriculum.exportData('distribusi')">Export</button>
                        <button class="btn btn-outline" onclick="Curriculum.importData('distribusi')">Import</button>
                        <button class="btn btn-primary" onclick="Curriculum.formDist()">Tambah Distribusi</button>
                    </div>
                </div>
                <div class="sch-card-body">
                    <div style="margin-bottom:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;justify-content:space-between;">
                        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                            <span style="font-size:0.85rem;font-weight:600;color:var(--text-muted);">Filter:</span>
                            <select id="distFilterKelas" class="form-select" style="width:190px"><option value="">Semua Kelas</option></select>
                            
                            <button type="button" class="btn btn-sm" id="btnBukaRekapModal" onclick="Curriculum.showRekapDistribusiModal()" style="display:inline-flex;align-items:center;gap:6px;background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;font-weight:600;padding:6px 13px;border-radius:8px;cursor:pointer;" title="Lihat Rekapitulasi Mengajar Semua Guru & Total JP">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                                Rekapitulasi Mengajar Guru
                            </button>

                            <div class="sch-view-switcher" style="display:inline-flex;background:#f1f5f9;border-radius:8px;padding:3px;border:1px solid #e2e8f0;flex-wrap:wrap;gap:2px;">
                                <button type="button" class="btn btn-sm btn-dist-view active" id="btnDistViewTable" onclick="Curriculum.setDistViewMode('table')" style="border-radius:6px;font-size:0.78rem;padding:4px 10px;font-weight:600;border:none;background:#fff;color:#0f172a;box-shadow:0 1px 2px rgba(0,0,0,0.05);cursor:pointer;">
                                    📋 Data Penugasan
                                </button>
                                <button type="button" class="btn btn-sm btn-dist-view" id="btnDistViewRekap" onclick="Curriculum.setDistViewMode('rekap')" style="border-radius:6px;font-size:0.78rem;padding:4px 10px;font-weight:600;border:none;background:transparent;color:#64748b;cursor:pointer;">
                                    📊 Rekap Kelas / JP
                                </button>
                                <button type="button" class="btn btn-sm btn-dist-view" id="btnDistViewHari" onclick="Curriculum.setDistViewMode('hari')" style="border-radius:6px;font-size:0.78rem;padding:4px 10px;font-weight:600;border:none;background:transparent;color:#64748b;cursor:pointer;">
                                    📅 Rekap Perhari
                                </button>
                            </div>
                            <button type="button" class="btn btn-outline btn-sm" id="btnDistPrintMatrix" style="display:none;padding:5px 10px;font-size:0.78rem;" onclick="Curriculum.printDistMatrix()">🖨️ Cetak Matriks</button>
                            <button type="button" class="btn btn-outline btn-sm" id="btnDistExcelMatrix" style="display:none;padding:5px 10px;font-size:0.78rem;" onclick="Curriculum.exportDistMatrixExcel()">📥 Excel</button>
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
        this.api('sch_kelas.php?action=list').done(res => {
            res.data.forEach(k => $('#distFilterKelas').append(`<option value="${k.id}">${k.nama_kelas}</option>`));
        });

        $('#distFilterKelas').on('change', (e) => this.renderDistribusiTable($(e.target).val()));
        this.loadDistribusi();
    },

    loadDistribusi(kelasId = '') {
        this.api('sch_distribusi.php?action=list').done(res => {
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
        const setTab = (sel, active) => $(sel).css({
            background: active ? '#fff' : 'transparent',
            color: active ? '#0f172a' : '#64748b',
            'box-shadow': active ? '0 1px 2px rgba(0,0,0,0.05)' : 'none'
        });
        setTab('#btnDistViewTable', mode === 'table');
        setTab('#btnDistViewRekap', mode === 'rekap');
        setTab('#btnDistViewHari', mode === 'hari');
        const showMatrixActions = mode === 'rekap' || mode === 'hari';
        $('#btnDistPrintMatrix, #btnDistExcelMatrix').toggle(showMatrixActions);
        $('#distFilterKelas').prop('disabled', showMatrixActions);

        if (showMatrixActions) {
            this.loadAndRenderDistMatrix(mode);
        } else {
            const kelasId = $('#distFilterKelas').val() || '';
            this.renderDistribusiTable(kelasId);
        }
    },

    loadAndRenderDistMatrix(mode) {
        $('#distTable').html('<div class="sch-empty"><h3>Memuat matriks rekap...</h3></div>');
        this.api('sch_distribusi.php?action=rekap_matrix').done(res => {
            if (!res.success || !res.data) {
                $('#distTable').html('<div class="sch-empty"><h3>Gagal memuat matriks rekap</h3></div>');
                return;
            }
            this.state.distMatrixData = res.data;
            this.renderDistMatrixTable(mode, res.data);
        }).fail(() => {
            $('#distTable').html('<div class="sch-empty"><h3>Gagal memuat data rekap dari server</h3></div>');
        });
    },

    buildDistMatrixHtml(mode, data) {
        const isHari = mode === 'hari';
        const cols = isHari ? (data.days || ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']) : (data.classes || []);
        const groups = data.groups || [];
        if (!groups.length) return '';

        const headerCols = isHari
            ? cols.map(d => `<th>${this.escapeHtml(d)}</th>`).join('')
            : cols.map(c => `<th>${this.escapeHtml(c.nama_kelas)}</th>`).join('');

        let tbody = '';
        groups.forEach((g, gIdx) => {
            const mapels = g.mapels || [];
            const rowspan = Math.max(1, mapels.length);
            mapels.forEach((m, mIdx) => {
                tbody += '<tr>';
                if (mIdx === 0) {
                    tbody += `<td rowspan="${rowspan}" style="text-align:center;vertical-align:top;font-weight:700;">${gIdx + 1}</td>`;
                    tbody += `<td rowspan="${rowspan}" style="vertical-align:top;"><strong>${this.escapeHtml(g.nama_guru)}</strong><br><small style="color:#64748b;">${this.escapeHtml(g.singkatan || g.kode_guru || '-')}</small></td>`;
                }
                tbody += `<td>${this.escapeHtml(m.nama_mapel)}</td>`;
                cols.forEach(col => {
                    const val = isHari ? ((m.by_day && m.by_day[col]) || 0) : ((m.by_class && m.by_class[col.id]) || 0);
                    tbody += `<td class="num" style="text-align:center;${val > 0 ? 'font-weight:700;color:#0f172a;background:#f0f9ff;' : 'color:#cbd5e1;'}">${val > 0 ? val : '-'}</td>`;
                });
                const rowTot = isHari ? (m.total_day_jp || 0) : (m.total_class_jp || 0);
                tbody += `<td class="num" style="text-align:center;font-weight:700;background:#fefce8;">${rowTot}</td>`;
                if (mIdx === 0) {
                    const gTot = isHari ? (g.total_day_jp || 0) : (g.total_class_jp || 0);
                    tbody += `<td rowspan="${rowspan}" style="text-align:center;vertical-align:middle;font-weight:800;color:#15803d;background:#f0fdf4;">${gTot}</td>`;
                }
                tbody += '</tr>';
            });
        });

        const totalCols = isHari
            ? cols.map(d => `<td class="num" style="text-align:center;font-weight:800;">${(data.day_totals && data.day_totals[d]) || 0}</td>`).join('')
            : cols.map(c => `<td class="num" style="text-align:center;font-weight:800;">${(data.class_totals && data.class_totals[c.id]) || 0}</td>`).join('');
        const grandTotal = isHari ? (data.grand_total_day_jp || 0) : (data.grand_total_class_jp || 0);

        return `<table class="dist-matrix-table">
            <thead>
                <tr>
                    <th rowspan="2" style="width:40px;">No</th>
                    <th rowspan="2" style="min-width:190px;text-align:left;">Nama Guru</th>
                    <th rowspan="2" style="min-width:160px;text-align:left;">Mata Pelajaran</th>
                    <th colspan="${cols.length}" style="text-align:center;">${isHari ? 'Distribusi Jam Mengajar Per Hari' : 'Distribusi Jam Mengajar Per Kelas (JP)'}</th>
                    <th rowspan="2" style="width:65px;">Sub<br>Mapel</th>
                    <th rowspan="2" style="width:70px;">Total<br>JP</th>
                </tr>
                <tr>${headerCols}</tr>
            </thead>
            <tbody>${tbody}</tbody>
            <tfoot>
                <tr>
                    <td colspan="3" style="text-align:right;font-weight:800;">TOTAL KESELURUHAN (${groups.length} Guru)</td>
                    ${totalCols}
                    <td style="text-align:center;font-weight:800;">${grandTotal}</td>
                    <td style="text-align:center;font-weight:800;color:#15803d;">${grandTotal}</td>
                </tr>
            </tfoot>
        </table>`;
    },

    renderDistMatrixTable(mode, data) {
        const html = this.buildDistMatrixHtml(mode, data);
        if (!html) {
            $('#distTable').html('<div class="sch-empty"><h3>Belum ada data distribusi</h3><p>Tambahkan penugasan mengajar terlebih dahulu.</p></div>');
            return;
        }
        const caption = mode === 'hari'
            ? 'Rekapitulasi Jam Guru Perhari diambil dari <strong>Jadwal Pelajaran</strong> aktif (Senin–Jumat).'
            : 'Rekapitulasi Distribusi Mengajar per <strong>Kelas / JP</strong> diambil dari penugasan mengajar aktif.';
        $('#distTable').html(`<div style="font-size:0.78rem;color:#475569;margin-bottom:8px;">ℹ️ ${caption}</div><div style="overflow-x:auto;">${html}</div>`);
        $('#btnBulkDeleteDist').hide();
    },

    printDistMatrix() {
        const mode = this.state.distViewMode === 'hari' ? 'hari' : 'rekap';
        const data = this.state.distMatrixData;
        if (!data || !(data.groups || []).length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Data matriks belum tersedia.' });
            return;
        }
        const school = this.state.school || {};
        const schoolName = school.nama || 'Sekolah';
        const title = mode === 'hari' ? 'REKAPITULASI JAM GURU PERHARI' : 'DISTRIBUSI MENGAJAR GURU PER KELAS (JP)';
        const tbl = this.buildDistMatrixHtml(mode, data);
        const w = window.open('', '_blank', 'width=1200,height=780');
        w.document.write(`<!DOCTYPE html><html><head><title>${title}</title><style>
            @page { size: landscape; margin: 10mm; }
            body { font-family: Arial, sans-serif; font-size: 10px; color: #0f172a; }
            .kop { border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 10px; text-align: center; }
            .kop h2 { margin: 0; font-size: 15px; text-transform: uppercase; }
            .kop .sub { font-size: 11px; color: #334155; margin-top: 2px; font-weight: 700; }
            .dist-matrix-table { width: 100%; border-collapse: collapse; font-size: 9.5px; }
            .dist-matrix-table th, .dist-matrix-table td { border: 1px solid #334155; padding: 4px 5px; }
            .dist-matrix-table th { background: #e2e8f0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .dist-matrix-table tfoot td { background: #f1f5f9 !important; font-weight: bold; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .sign { margin-top: 20px; display: flex; justify-content: flex-end; font-size: 10px; }
        </style></head><body>
            <div class="kop"><h2>${this.escapeHtml(schoolName)}</h2><div class="sub">${title}</div></div>
            ${tbl}
            <div class="sign"><div style="text-align:center;min-width:200px;">Mengetahui,<br>Kepala Sekolah<br><br><br><br><strong>${this.escapeHtml(school.kepala_sekolah || '_______________________')}</strong></div></div>
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
        w.document.close();
    },

    exportDistMatrixExcel() {
        const mode = this.state.distViewMode === 'hari' ? 'hari' : 'rekap';
        const data = this.state.distMatrixData;
        if (!data || !(data.groups || []).length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Data matriks belum tersedia.' });
            return;
        }
        const tbl = this.buildDistMatrixHtml(mode, data);
        const filename = mode === 'hari' ? 'Rekap_Jam_Guru_Perhari.xls' : 'Rekap_Distribusi_Kelas_JP.xls';
        const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body>${tbl}</body></html>`;
        const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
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
                $('#btnBulkDeleteDist').hide();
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
            $('#btnBulkDeleteDist').hide();
            return;
        }

        // Standard Table Mode
        let data = this.state.distData || [];
        if (kelasId) data = data.filter(d => d.kelas_id == kelasId);

        if (!data.length) {
            $('#distTable').html('<div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg><h3>Tidak ada distribusi</h3><p>Pilih kelas lain atau tambahkan penugasan baru.</p></div>');
            $('#btnBulkDeleteDist').hide();
            return;
        }

        let totalJp = 0;
        let html = '<table class="sch-table"><thead><tr>';
        html += '<th style="width:36px;text-align:center"><input type="checkbox" id="selectAllDist" onchange="Curriculum.toggleSelectAllDist(this.checked)" title="Pilih Semua"></th>';
        html += '<th>No</th><th>Guru</th><th>Kelas</th><th>Mata Pelajaran</th><th>JP</th><th>Aksi</th></tr></thead><tbody>';
        
        data.forEach((d, i) => {
            totalJp += parseInt(d.jp);
            const escapedName = this.escapeHtml(d.nama_guru);
            const escapedMapel = this.escapeHtml(d.nama_mapel);
            html += `<tr>
                <td style="text-align:center"><input type="checkbox" class="dist-cb" value="${d.id}" onchange="Curriculum.updateBulkDeleteDistState()"></td>
                <td>${i+1}</td>
                <td><strong>${escapedName}</strong><br><small style="color:var(--text-muted)">${this.escapeHtml(d.kode_guru)}</small></td>
                <td>${this.escapeHtml(d.nama_kelas)}</td>
                <td>${escapedMapel}</td>
                <td><span style="background:var(--primary-light);padding:2px 8px;border-radius:12px;font-weight:600">${d.jp}</span></td>
                <td>
                    <div class="sch-actions">
                        <button class="sch-btn-icon" onclick="Curriculum.formDist(${d.id})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                        <button class="sch-btn-icon danger" onclick="Curriculum.deleteSingleDistribusi(${d.id}, '${escapedName.replace(/'/g, "\\'")}', '${escapedMapel.replace(/'/g, "\\'")}')" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg></button>
                    </div>
                </td>
            </tr>`;
        });
        html += `</tbody><tfoot><tr><td colspan="5" style="text-align:right;font-weight:700">Total JP:</td><td colspan="2" style="font-weight:700;color:var(--primary-dark)">${totalJp} Jam</td></tr></tfoot></table>`;
        $('#distTable').html(html);
        this.updateBulkDeleteDistState();
    },

    showRekapDistribusiModal() {
        const rekapList = this.getRekapitulasiData('');
        if (!rekapList.length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Belum ada data penugasan mengajar untuk direkap.' });
            return;
        }

        const totalGuru = rekapList.length;
        const totalJp = rekapList.reduce((acc, g) => acc + g.total_jp, 0);
        const rataRataJp = (totalJp / (totalGuru || 1)).toFixed(1);
        const guruStandar = rekapList.filter(g => g.total_jp >= 24).length;

        const modalHtml = `
            <div style="margin-bottom:12px;">
                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;margin-bottom:16px;">
                    <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#0369a1;text-transform:uppercase;">Total Guru Mengajar</div>
                        <div style="font-size:22px;font-weight:700;color:#0284c7;margin-top:2px;">${totalGuru} <span style="font-size:13px;font-weight:normal;">Guru</span></div>
                    </div>
                    <div style="background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#92400e;text-transform:uppercase;">Total Jam Pelajaran</div>
                        <div style="font-size:22px;font-weight:700;color:#b45309;margin-top:2px;">${totalJp} <span style="font-size:13px;font-weight:normal;">JP</span></div>
                    </div>
                    <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#6d28d9;text-transform:uppercase;">Rata-rata Beban JP</div>
                        <div style="font-size:22px;font-weight:700;color:#7c3aed;margin-top:2px;">${rataRataJp} <span style="font-size:13px;font-weight:normal;">JP / Guru</span></div>
                    </div>
                    <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:12px;text-align:center;">
                        <div style="font-size:11px;font-weight:600;color:#047857;text-transform:uppercase;">Memenuhi &ge; 24 JP</div>
                        <div style="font-size:22px;font-weight:700;color:#059669;margin-top:2px;">${guruStandar} <span style="font-size:13px;font-weight:normal;">Guru</span></div>
                    </div>
                </div>

                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
                    <div style="position:relative;flex:1;max-width:320px;">
                        <input type="text" id="rekapModalSearchInput" class="form-input" placeholder="🔍 Cari guru, kelas, atau mapel..." oninput="Curriculum.filterRekapModalTable(this.value)" style="font-size:0.85rem;padding:7px 12px;">
                    </div>
                    <div style="display:flex;gap:8px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="Curriculum.printRekapDistribusi()" style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                            Cetak Rekapitulasi
                        </button>
                        <button type="button" class="btn btn-outline btn-sm" onclick="Curriculum.exportRekapDistribusi()" style="display:inline-flex;align-items:center;gap:6px;padding:6px 12px;">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Export Excel
                        </button>
                    </div>
                </div>

                <div style="max-height:52vh;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;" id="rekapModalTableWrapper">
                    ${this.buildRekapTableHtml(rekapList)}
                </div>
            </div>
        `;

        EModal.form({
            title: 'Rekapitulasi Penugasan / Distribusi Mengajar Guru',
            size: 'xl',
            form: modalHtml,
            confirmText: 'Tutup',
            cancelText: 'Batal',
            onOpen: () => {
                $('.emodal-footer .btn-ghost').hide();
            },
            onConfirm: () => {
                EModal.closeAll();
                return true;
            }
        });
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

    exportRekapDistribusi() {
        const rekap = this.getRekapitulasiData('');
        if (!rekap.length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tidak ada data untuk di-export.' });
            return;
        }

        this.loadSheetJS(() => {
            const rows = rekap.map((g, i) => {
                const rincian = g.assignments.map(a => `${a.nama_kelas} (${a.nama_mapel}: ${a.jp} JP)`).join(', ');
                const kelasList = Array.from(g.kelasSet).join(', ');
                const mapelList = Array.from(g.mapelSet).join(', ');
                return {
                    'No': i + 1,
                    'Nama Guru': g.nama_guru,
                    'NIP / Kode': g.kode_guru || '-',
                    'Mengajar di Mana Saja (Rincian)': rincian,
                    'Daftar Kelas': kelasList,
                    'Jumlah Kelas': g.kelasSet.size,
                    'Daftar Mapel': mapelList,
                    'Total JP': g.total_jp
                };
            });

            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Rekap Mengajar Guru");
            XLSX.writeFile(wb, "Rekapitulasi_Distribusi_Mengajar_Guru.xlsx");
            EModal.toast({ type: 'success', title: 'Berhasil', message: 'File Excel rekapitulasi berhasil diunduh.' });
        });
    },

    printRekapDistribusi() {
        const rekap = this.getRekapitulasiData('');
        if (!rekap.length) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Tidak ada data untuk dicetak.' });
            return;
        }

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
                    @media print {
                        @page { size: landscape; margin: 12mm; }
                    }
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
                <script>
                    window.onload = function() { window.print(); }
                <\/script>
            </body>
            </html>
        `);
        printWin.document.close();
    },

    toggleSelectAllDist(checked) {
        $('.dist-cb').prop('checked', checked);
        this.updateBulkDeleteDistState();
    },

    updateBulkDeleteDistState() {
        const selectedCount = $('.dist-cb:checked').length;
        const totalCount = $('.dist-cb').length;
        $('#selectAllDist').prop('checked', totalCount > 0 && selectedCount === totalCount);
        if (selectedCount > 0) {
            $('#bulkDistCount').text(selectedCount);
            $('#btnBulkDeleteDist').show();
        } else {
            $('#btnBulkDeleteDist').hide();
        }
    },

    deleteSingleDistribusi(id, namaGuru, namaMapel) {
        EModal.confirm({
            title: 'Hapus Penugasan Mengajar',
            message: `Yakin ingin menghapus penugasan <strong>${namaMapel}</strong> untuk <strong>${namaGuru}</strong>?`,
            onConfirm: () => {
                this.api('sch_distribusi.php?action=delete', { method: 'POST', data: { id: id } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Penugasan berhasil dihapus.' });
                    this.loadDistribusi($('#distFilterKelas').val());
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus penugasan.' });
                });
            }
        });
    },

    bulkDeleteDistribusi() {
        const selectedIds = [];
        $('.dist-cb:checked').each(function() {
            selectedIds.push(parseInt($(this).val()));
        });
        if (selectedIds.length === 0) return;

        EModal.confirm({
            title: 'Hapus Penugasan Terpilih',
            message: `Yakin ingin menghapus <strong>${selectedIds.length} data penugasan</strong> yang dicentang?`,
            onConfirm: () => {
                this.api('sch_distribusi.php?action=delete_bulk', { method: 'POST', data: { ids: selectedIds } }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Penugasan terpilih berhasil dihapus.' });
                    this.loadDistribusi($('#distFilterKelas').val());
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus penugasan terpilih.' });
                });
            }
        });
    },

    clearAllDistribusi() {
        EModal.confirm({
            title: 'Hapus Semua Distribusi Mengajar',
            message: '<strong>PERINGATAN!</strong> Yakin ingin menghapus SELURUH data penugasan/distribusi mengajar? Tindakan ini tidak dapat dibatalkan.',
            onConfirm: () => {
                this.api('sch_distribusi.php?action=clear_all', { method: 'POST' }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Semua data distribusi mengajar berhasil dihapus.' });
                    this.loadDistribusi($('#distFilterKelas').val());
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus semua data distribusi.' });
                });
            }
        });
    },

    formDist(id = null) {
        let listG = '', listM = '';
        
        let promiseG = this.api('sch_guru.php?action=list');
        let promiseK = this.api('sch_kelas.php?action=list');
        let promiseM = this.api('sch_mapel.php?action=list');

        Promise.all([promiseG, promiseK, promiseM]).then(results => {
            const guruData = results[0].data || [];
            const kelasData = results[1].data || [];
            const mapelData = results[2].data || [];

            guruData.forEach(x => {
                listG += `<div class="sp-cs-option" data-id="${x.id}" data-text="${x.kode_guru} - ${x.nama_guru}"><strong>${x.nama_guru}</strong> <br><small style="color:gray">${x.kode_guru}</small></div>`;
            });

            mapelData.forEach(x => {
                listM += `<div class="sp-cs-option" data-id="${x.id}" data-text="${x.nama_mapel}"><strong>${x.nama_mapel}</strong> <br><small style="color:gray">${x.kode_mapel}</small></div>`;
            });

            const renderKelasGridHTML = (blockId) => {
                let gridK = '<div class="class-checkbox-grid" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">';
                kelasData.forEach(x => {
                    gridK += `<input type="checkbox" id="ck_${blockId}_${x.id}" value="${x.id}" class="block-kelas-checkbox kIdCheckbox_${blockId}" style="display:none;">`;
                    gridK += `<label for="ck_${blockId}_${x.id}" style="display:inline-block; width:62px; text-align:center; padding:6px 0; background:var(--bg-color,#f8fafc); border:1px solid var(--border-color,#e2e8f0); border-radius:8px; cursor:pointer; font-size:0.82rem; font-weight:600; transition:all 0.2s; user-select:none;">${x.nama_kelas}</label>`;
                });
                gridK += '</div>';
                return gridK;
            };

            const style = `
            <style>
                .class-checkbox-grid input:checked + label { background:var(--primary-color,#3b82f6) !important; color:white !important; border-color:var(--primary-color,#3b82f6) !important; box-shadow:0 2px 6px rgba(59,130,246,0.3) !important; }
                .sp-cs-container { position:relative; user-select:none; }
                .sp-cs-btn { cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:10px 14px; height:42px; transition: all 0.2s; }
                .sp-cs-btn:hover { border-color: var(--primary); box-shadow: 0 0 0 3px rgba(59,130,246,0.1); }
                .sp-cs-btn.active { border-color: var(--primary); }
                .sp-cs-dropdown { display:none; position:absolute; top:calc(100% + 5px); left:0; right:0; background:#fff; border:1px solid #cbd5e1; border-radius:8px; box-shadow:0 10px 25px rgba(0,0,0,0.1); z-index:999999; overflow:hidden; }
                .sp-cs-option { padding: 10px 14px; cursor: pointer; border-bottom: 1px solid #f1f5f9; transition: background 0.2s; font-size: 0.9rem; line-height:1.2; }
                .sp-cs-option:hover { background: #f1f5f9; }
                .sp-cs-option.selected { background: #e0f2fe; color: #0369a1; font-weight: 600; position: relative; }
                .sp-cs-option.selected::after { content: '✓'; position: absolute; right: 14px; top: 50%; transform: translateY(-50%); font-size: 1.1rem; color: #0284c7; }
                .teacher-block-card { background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px; margin-bottom:14px; transition: all 0.2s; }
                .teacher-block-card:hover { border-color:#cbd5e1; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
                .emodal-content, .modal-dialog, .modal-content { max-width: 650px !important; }
            </style>`;

            EModal.form({
                title: id ? 'Edit Distribusi' : 'Tambah Distribusi Mengajar',
                width: '650px',
                form: `
                    ${style}
                    <input type="hidden" id="fId" value="${id || ''}">
                    
                    <div class="sch-form-row" style="display:grid; grid-template-columns: 1fr 160px; gap:14px; margin-bottom:15px; align-items:start;">
                        <div class="form-group" style="margin-bottom:0;">
                            <label style="font-weight:600; margin-bottom:6px; display:block;">Pilih Mata Pelajaran (Mapel)</label>
                            <input type="hidden" id="fM">
                            <div class="sp-cs-container" id="csContainerM">
                                <div class="sp-cs-btn" id="csBtnM">
                                    <span id="csTextM" style="color:#64748b;">-- Pilih Mapel --</span>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                </div>
                                <div class="sp-cs-dropdown" id="csDropM">
                                    <div style="padding:8px; border-bottom:1px solid #e2e8f0; background:#f8fafc;">
                                        <input type="text" id="csSearchM" class="form-input" placeholder="Cari mapel..." style="width:100%; padding:6px 10px; height:34px; border-radius:6px; outline:none; border:1px solid #cbd5e1;" autocomplete="off">
                                    </div>
                                    <div id="csListM" style="max-height:180px; overflow-y:auto; padding:0;">
                                        ${listM}
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label style="font-weight:600; white-space:nowrap; margin-bottom:6px; display:block;">Jumlah JP</label>
                            <select class="form-select" id="fJp" style="height:42px; width:100%; border-radius:8px; border:1px solid #cbd5e1; padding:0 30px 0 12px; font-weight:600; font-size:0.9rem; background-color:#fff; cursor:pointer;">
                                ${[1,2,3,4,5,6,7].map(j=>`<option value="${j}">${j} JP</option>`).join('')}
                            </select>
                        </div>
                    </div>

                    <div id="teacherBlockContainer"></div>

                    ${!id ? `
                    <button type="button" id="btnAddTeacherBlock" class="btn" style="width:100%; padding:10px; border:2px dashed var(--primary-color, #3b82f6); border-radius:8px; font-weight:600; color:var(--primary-color, #3b82f6); background:transparent; cursor:pointer; margin-bottom:10px; display:flex; align-items:center; justify-content:center; gap:8px;">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                        + Tambah Guru
                    </button>
                    ` : ''}
                `,
                onOpen: () => {
                    let blockCounter = 0;

                    const bindMapelSelect = () => {
                        $('#csBtnM').on('click', function(e) {
                            e.stopPropagation();
                            const isActive = $(this).hasClass('active');
                            $('.sp-cs-dropdown').hide();
                            $('.sp-cs-btn').removeClass('active');
                            if (!isActive) {
                                $(this).addClass('active');
                                $('#csDropM').show();
                                $('#csSearchM').val('').trigger('input').focus();
                            }
                        });

                        $('#csSearchM').on('input', function() {
                            const term = $(this).val().toLowerCase();
                            $('#csListM .sp-cs-option').each(function() {
                                const text = $(this).text().toLowerCase();
                                $(this).toggle(text.includes(term));
                            });
                        });

                        $('#csListM').on('click', '.sp-cs-option', function(e) {
                            e.stopPropagation();
                            $('#csListM .sp-cs-option').removeClass('selected');
                            $(this).addClass('selected');
                            const val = $(this).data('id');
                            const text = $(this).data('text');
                            $('#fM').val(val);
                            $('#csTextM').html(text).css('color', '#1e293b');
                            $('#csDropM').hide();
                            $('#csBtnM').removeClass('active');
                        });
                    };

                    const updateBlockHeaders = () => {
                        const blocks = $('.teacher-block-card');
                        blocks.each(function(index) {
                            $(this).find('.block-title').text(`Guru #${index + 1}`);
                            if (blocks.length > 1 && !id) {
                                $(this).find('.btn-remove-block').show();
                            } else {
                                $(this).find('.btn-remove-block').hide();
                            }
                        });
                    };

                    const updateDisabledClasses = () => {
                        const checkedIds = [];
                        $('.block-kelas-checkbox:checked').each(function() {
                            checkedIds.push($(this).val());
                        });

                        $('.block-kelas-checkbox').each(function() {
                            const val = $(this).val();
                            if (!$(this).is(':checked')) {
                                if (checkedIds.includes(val)) {
                                    $(this).prop('disabled', true);
                                    $(this).next('label').css({'opacity': '0.4', 'cursor': 'not-allowed'});
                                } else {
                                    $(this).prop('disabled', false);
                                    $(this).next('label').css({'opacity': '1', 'cursor': 'pointer'});
                                }
                            } else {
                                $(this).prop('disabled', false);
                                $(this).next('label').css({'opacity': '1', 'cursor': 'pointer'});
                            }
                        });
                    };

                    const addBlock = () => {
                        blockCounter++;
                        const bId = blockCounter;
                        const blockHtml = `
                            <div class="teacher-block-card" id="tBlock_${bId}">
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid #e2e8f0;">
                                    <span class="block-title" style="font-weight:700; color:#1e293b; font-size:0.9rem;">Guru</span>
                                    <button type="button" class="btn-remove-block" data-bid="${bId}" style="display:none; background:#fee2e2; color:#ef4444; border:none; padding:3px 10px; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:pointer;">&times; Hapus</button>
                                </div>

                                <div class="form-group" style="margin-bottom:12px;">
                                    <label style="font-weight:600; font-size:0.85rem; margin-bottom:4px; display:block;">Pilih Guru</label>
                                    <input type="hidden" class="block-guru-id" id="fG_${bId}">
                                    <div class="sp-cs-container" id="csContainerG_${bId}">
                                        <div class="sp-cs-btn" id="csBtnG_${bId}">
                                            <span id="csTextG_${bId}" style="color:#64748b;">-- Pilih Guru --</span>
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                        </div>
                                        <div class="sp-cs-dropdown" id="csDropG_${bId}">
                                            <div style="padding:8px; border-bottom:1px solid #e2e8f0; background:#f8fafc;">
                                                <input type="text" id="csSearchG_${bId}" class="form-input" placeholder="Cari guru..." style="width:100%; padding:6px 10px; height:34px; border-radius:6px; outline:none; border:1px solid #cbd5e1;" autocomplete="off">
                                            </div>
                                            <div id="csListG_${bId}" style="max-height:180px; overflow-y:auto; padding:0;">
                                                ${listG}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div class="form-group" style="margin-bottom:0;">
                                    <label style="font-weight:600; font-size:0.85rem; margin-bottom:4px; display:block;">Pilih Kelas</label>
                                    ${renderKelasGridHTML(bId)}
                                </div>
                            </div>
                        `;

                        $('#teacherBlockContainer').append(blockHtml);
                        updateBlockHeaders();
                        updateDisabledClasses();

                        // Bind Teacher Select for this block
                        $(`#csBtnG_${bId}`).on('click', function(e) {
                            e.stopPropagation();
                            const isActive = $(this).hasClass('active');
                            $('.sp-cs-dropdown').hide();
                            $('.sp-cs-btn').removeClass('active');
                            if (!isActive) {
                                $(this).addClass('active');
                                $(`#csDropG_${bId}`).show();
                                $(`#csSearchG_${bId}`).val('').trigger('input').focus();
                            }
                        });

                        $(`#csSearchG_${bId}`).on('input', function() {
                            const term = $(this).val().toLowerCase();
                            $(`#csListG_${bId} .sp-cs-option`).each(function() {
                                const text = $(this).text().toLowerCase();
                                $(this).toggle(text.includes(term));
                            });
                        });

                        $(`#csListG_${bId}`).on('click', '.sp-cs-option', function(e) {
                            e.stopPropagation();
                            $(`#csListG_${bId} .sp-cs-option`).removeClass('selected');
                            $(this).addClass('selected');
                            const val = $(this).data('id');
                            const text = $(this).data('text');
                            $(`#fG_${bId}`).val(val);
                            $(`#csTextG_${bId}`).html(text).css('color', '#1e293b');
                            $(`#csDropG_${bId}`).hide();
                            $(`#csBtnG_${bId}`).removeClass('active');
                        });
                    };

                    bindMapelSelect();
                    addBlock(); // Always create initial Block #1

                    $('#btnAddTeacherBlock').on('click', function() {
                        addBlock();
                    });

                    $('#teacherBlockContainer').on('click', '.btn-remove-block', function() {
                        $(this).closest('.teacher-block-card').remove();
                        updateBlockHeaders();
                        updateDisabledClasses();
                    });

                    $('#teacherBlockContainer').on('change', '.block-kelas-checkbox', function() {
                        updateDisabledClasses();
                    });

                    $(document).on('click.csDropdown', function(e) {
                        if (!$(e.target).closest('.sp-cs-container').length) {
                            $('.sp-cs-dropdown').hide();
                            $('.sp-cs-btn').removeClass('active');
                        }
                    });

                    // Edit existing record mode
                    if (id) {
                        const row = this.state.distData.find(x => x.id == id);
                        if (row) {
                            $('#fM').val(row.mapel_id);
                            const optM = $(`#csListM .sp-cs-option[data-id="${row.mapel_id}"]`);
                            if (optM.length) $('#csTextM').html(optM.data('text')).css('color', '#1e293b');

                            $('#fJp').val(row.jp);

                            // Block 1 data binding
                            const bId = 1;
                            $(`#fG_${bId}`).val(row.guru_id);
                            $(`#csListG_${bId} .sp-cs-option`).removeClass('selected');
                            const optG = $(`#csListG_${bId} .sp-cs-option[data-id="${row.guru_id}"]`);
                            if (optG.length) {
                                optG.addClass('selected');
                                $(`#csTextG_${bId}`).html(optG.data('text')).css('color', '#1e293b');
                            }

                            $(`#ck_${bId}_${row.kelas_id}`).prop('checked', true);

                            // Restrict to single class selection when editing an existing single record
                            $(`.kIdCheckbox_${bId}`).on('change', function() {
                                if ($(this).is(':checked')) {
                                    $(`.kIdCheckbox_${bId}`).not(this).prop('checked', false);
                                }
                            });
                        }
                    }
                },
                onConfirm: () => {
                    const mId = $('#fM').val();
                    const jp = $('#fJp').val();

                    if (!mId) {
                        EModal.toast({type: 'error', title: 'Perhatian', message: 'Silakan pilih Mata Pelajaran!'});
                        return false;
                    }

                    if (id) {
                        // Edit single record
                        const gId = $('#fG_1').val();
                        const kId = $('.block-kelas-checkbox:checked').val();
                        if (!gId || !kId) {
                            EModal.toast({type: 'error', title: 'Perhatian', message: 'Silakan pilih Guru dan Kelas!'});
                            return false;
                        }
                        let data = { id: id, guru_id: gId, kelas_id: kId, mapel_id: mId, jp: jp };
                        this.api('sch_distribusi.php?action=update', {method:'POST', data}).done(() => {
                            EModal.closeAll(); 
                            this.reloadCurrentPage();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: 'Distribusi diperbarui.' });
                        });
                    } else {
                        // Create grouped distributions
                        const assignments = [];
                        let isValid = true;
                        let errorMsg = '';

                        $('.teacher-block-card').each(function() {
                            const guruId = $(this).find('.block-guru-id').val();
                            const kelasIds = [];
                            $(this).find('.block-kelas-checkbox:checked').each(function() {
                                kelasIds.push($(this).val());
                            });

                            if (!guruId) {
                                isValid = false;
                                errorMsg = 'Ada blok guru yang belum memilih Guru!';
                                return false;
                            }
                            if (kelasIds.length === 0) {
                                isValid = false;
                                errorMsg = 'Ada blok guru yang belum memilih Kelas!';
                                return false;
                            }

                            assignments.push({ guru_id: guruId, kelas_ids: kelasIds });
                        });

                        if (!isValid) {
                            EModal.toast({type: 'error', title: 'Perhatian', message: errorMsg});
                            return false;
                        }

                        let data = { mapel_id: mId, jp: jp, assignments: assignments };
                        this.api('sch_distribusi.php?action=save_grouped', {method:'POST', data}).done(() => {
                            EModal.closeAll(); 
                            this.reloadCurrentPage();
                            EModal.toast({ type: 'success', title: 'Berhasil', message: 'Distribusi mengajar berhasil disimpan.' });
                        });
                    }
                    return false;
                }
            });
        });
    },

    // ==============================================
    // KESEDIAAN GURU
    // ==============================================
    renderSchKesediaan($container) {
        const canEdit = !window.ModuleRBAC || ModuleRBAC.canEdit('sch_kesediaan');
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header">
                    <h3>Matriks Ketersediaan Guru</h3>
                    <div class="sch-toolbar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                        ${canEdit ? `
                        <button class="btn btn-sm" id="btnBulkDeleteKesediaan" style="display:none;background:#fee2e2;color:#dc2626;border:1px solid #fca5a5;font-weight:600;" onclick="Curriculum.bulkDeleteKesediaan()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:2px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg> Hapus Terpilih (<span id="bulkKesediaanCount">0</span>)
                        </button>
                        <button class="btn btn-sm" style="background:#fef2f2;color:#ef4444;border:1px solid #fecaca;font-weight:600;" onclick="Curriculum.clearAllKesediaan()">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:2px"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Hapus Semua
                        </button>
                        ` : ''}
                        <button class="btn btn-outline" onclick="Curriculum.exportData('kesediaan')">Export</button>
                        ${canEdit ? `<button class="btn btn-outline" onclick="Curriculum.importData('kesediaan')">Import</button>` : ''}
                    </div>
                </div>
                <div class="sch-card-body">
                    <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:16px">${canEdit ? 'Pilih hari dimana guru <strong>siap</strong> untuk mengajar. Hari yang kosong dan tipe non-pembelajaran diabaikan. <span style="color:var(--success);font-weight:600;margin-left:8px">✓ Tersimpan Otomatis (Auto-Save)</span>' : 'Menampilkan jam ketersediaan mengajar yang sudah ditetapkan (mode lihat saja).'}</p>
                    <div class="matrix-container" id="kesediaanTable"><div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat matriks...</h3></div></div>
                </div>
            </div>
        `);

        // Fetch jam and guru kesediaan
        Promise.all([
            this.api('sch_jam.php?action=list'),
            this.api('sch_kesediaan.php?action=list')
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
                html += '<th style="width:40px;text-align:center"><input type="checkbox" id="selectAllKesediaanGuru" onchange="Curriculum.toggleSelectAllKesediaanGuru(this.checked)" title="Pilih Semua Guru"></th>';
            }
            html += '<th style="min-width:150px;text-align:left">Nama Guru</th>';
            if (canEdit) {
                html += '<th style="width:110px;text-align:center">Aksi</th>';
            }
            days.forEach(d => html += `<th>${d} <br><small style="font-weight:400">Jam: ${daysMap[d].map(j=>j.nama_jam).join(',')}</small></th>`);
            html += '</tr></thead><tbody>';

            data.forEach(g => {
                const escapedName = this.escapeHtml(g.nama_guru);
                html += `<tr data-gid="${g.id}">`;
                if (canEdit) {
                    html += `<td style="text-align:center"><input type="checkbox" class="ks-guru-cb" value="${g.id}" onchange="Curriculum.updateBulkDeleteKesediaanState()"></td>`;
                }
                html += `<td style="text-align:left"><strong>${escapedName}</strong><br><small>${this.escapeHtml(g.kode_guru)}</small></td>`;
                if (canEdit) {
                    html += `<td style="text-align:center">
                        <div style="display:flex;gap:4px;justify-content:center;align-items:center">
                            <button class="btn btn-sm btn-outline" onclick="Curriculum.checkAllRow(${g.id}, true)" title="Pilih Semua Jam">All</button>
                            <button class="btn btn-sm btn-outline" onclick="Curriculum.checkAllRow(${g.id}, false)" title="Kosongkan Jam">0</button>
                            <button class="btn btn-sm" style="background:#fee2e2;color:#dc2626;border:1px solid #fca5a5;padding:2px 6px;" onclick="Curriculum.deleteSingleKesediaan(${g.id}, '${escapedName.replace(/'/g, "\\'")}')" title="Hapus ketersediaan guru ini">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                        </div>
                    </td>`;
                }
                
                days.forEach(d => {
                    html += `<td>
                        ${canEdit ? `<div style="text-align:center; margin-bottom:6px;">
                            <span style="font-size:0.75rem; color:var(--primary-color,#3b82f6); cursor:pointer; font-weight:600; background:var(--bg-color,#f8fafc); padding:2px 8px; border-radius:12px; border:1px solid #e2e8f0; user-select:none" onclick="Curriculum.toggleDayCell(${g.id}, '${d}')">Pilih Semua</span>
                        </div>` : ''}
                        <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center">`;
                    daysMap[d].forEach(j => {
                        const isChecked = g.jam_ids.includes(j.id) ? 'checked' : '';
                        html += `
                        <label title="Jam ke-${j.jam_ke} (${j.nama_jam})" ${canEdit ? '' : 'style="pointer-events:none;cursor:default;"'}>
                            <input type="checkbox" ${canEdit ? `onchange="Curriculum.saveGuruKesediaan(${g.id})"` : 'disabled'} class="matrix-checkbox jcb-${g.id} jcb-${g.id}-${d}" style="display:none" value="${j.id}" ${isChecked}>
                            <div class="chk-btn" ${canEdit ? '' : 'style="cursor:default;"'}>${j.nama_jam}</div>
                        </label>`;
                    });
                    html += `</div></td>`;
                });
                html += '</tr>';
            });
            html += '</tbody></table>';

            $('#kesediaanTable').html(html);
            if (canEdit) this.updateBulkDeleteKesediaanState();
        });
    },

    toggleSelectAllKesediaanGuru(checked) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        $('.ks-guru-cb').prop('checked', checked);
        this.updateBulkDeleteKesediaanState();
    },

    updateBulkDeleteKesediaanState() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) {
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
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        EModal.confirm({
            title: 'Hapus Ketersediaan Guru',
            message: `Yakin ingin menghapus semua jam ketersediaan mengajar untuk <strong>${namaGuru}</strong>?`,
            onConfirm: () => {
                this.api('sch_kesediaan.php?action=delete_single', {
                    method: 'POST',
                    data: { guru_id: gid }
                }).done(res => {
                    $(`.jcb-${gid}`).prop('checked', false);
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Ketersediaan guru berhasil dihapus' });
                    this.navigate('sch_kesediaan');
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus ketersediaan guru' });
                });
            }
        });
    },

    bulkDeleteKesediaan() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        const selectedGids = [];
        $('.ks-guru-cb:checked').each(function() {
            selectedGids.push(parseInt($(this).val()));
        });
        if (selectedGids.length === 0) return;

        EModal.confirm({
            title: 'Hapus Ketersediaan Terpilih',
            message: `Yakin ingin menghapus ketersediaan mengajar untuk <strong>${selectedGids.length} guru</strong> yang dicentang?`,
            onConfirm: () => {
                this.api('sch_kesediaan.php?action=delete_bulk', {
                    method: 'POST',
                    data: { guru_ids: selectedGids }
                }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Ketersediaan guru terpilih berhasil dihapus' });
                    this.navigate('sch_kesediaan');
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus ketersediaan guru' });
                });
            }
        });
    },

    clearAllKesediaan() {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        EModal.confirm({
            title: 'Hapus Semua Ketersediaan',
            message: '<strong>PERINGATAN!</strong> Yakin ingin menghapus SELURUH data ketersediaan mengajar semua guru? Tindakan ini tidak dapat dibatalkan.',
            onConfirm: () => {
                this.api('sch_kesediaan.php?action=clear_all', {
                    method: 'POST'
                }).done(res => {
                    EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Semua ketersediaan mengajar berhasil dihapus' });
                    this.navigate('sch_kesediaan');
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menghapus semua ketersediaan' });
                });
            }
        });
    },

    checkAllRow(gid, state) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        $(`.jcb-${gid}`).prop('checked', state);
        this.saveGuruKesediaan(gid);
    },

    toggleDayCell(gid, day) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        const $chks = $(`.jcb-${gid}-${day}`);
        const allChecked = $chks.length === $chks.filter(':checked').length;
        $chks.prop('checked', !allChecked);
        this.saveGuruKesediaan(gid);
    },

    saveKesediaan(guruList) {
        // Obsolete: Kept for reference but not used since we have auto-save
    },

    saveGuruKesediaan(gid) {
        if (window.ModuleRBAC && !ModuleRBAC.canEdit('sch_kesediaan')) return;
        if (!this._saveTimers) this._saveTimers = {};
        clearTimeout(this._saveTimers[gid]);
        
        this._saveTimers[gid] = setTimeout(() => {
            let jids = [];
            $(`.jcb-${gid}:checked`).each(function() { jids.push(parseInt($(this).val())); });
            this.api('sch_kesediaan.php?action=save', { method:'POST', data: { guru_id: gid, jam_ids: jids }});
        }, 400); // 400ms debounce
    },

    // ==============================================
    // ENGINE JADWAL
    // ==============================================
    renderSchJadwal($container) {
        this._schContainer = $container;
        $container.html(`
            <div class="sch-card" id="schJadwalMainCard">
                <div class="sch-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <h3 style="margin:0;display:flex;align-items:center;gap:10px;">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            Manajemen Jadwal Pelajaran
                        </h3>
                    </div>
                    <div id="schLockStatusBadge" style="display:flex; align-items:center; gap:10px;">
                        <span class="badge" style="background:#f1f5f9; color:#64748b; padding:6px 12px; border-radius:20px; font-size:0.85rem;">Memeriksa status kunci...</span>
                    </div>
                </div>
                <div class="sch-card-body" id="schJadwalBody">
                    <div style="text-align:center;padding:40px 20px;color:var(--text-muted);">
                        <div class="spinner-border text-primary" role="status" style="width:2rem;height:2rem;margin-bottom:12px;"></div>
                        <div>Memuat konfigurasi dan status jadwal...</div>
                    </div>
                </div>
            </div>
        `);

        // Ambil status lock dan daftar kelas secara paralel
        Promise.all([
            this.api('sch_jadwal.php?action=get_lock_status'),
            this.api('sch_kelas.php?action=list')
        ]).then(([lockRes, kelasRes]) => {
            const lock = lockRes.data || { is_locked: false, can_unlock: false };
            this.state.schLock = lock;
            this.isJadwalLocked = !!lock.is_locked;
            this.lockMeta = lock;
            const kelasList = kelasRes.data || [];

            this.renderSchJadwalUI(lock, kelasList);
        }).fail(err => {
            $('#schJadwalBody').html(`
                <div class="alert alert-danger" style="margin:16px;">
                    Gagal memuat status jadwal: ${err.responseJSON?.message || 'Terjadi kesalahan sistem.'}
                </div>
            `);
        });
    },

    renderSchJadwalUI(lock, kelasList) {
        const isLocked = !!lock.is_locked;
        const canUnlock = !!lock.can_unlock;

        // Header Badge & Quick Action
        let badgeHtml = '';
        if (isLocked) {
            badgeHtml = `
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <span class="badge" style="background:#fee2e2;color:#991b1b;border:1px solid #f87171;padding:6px 14px;border-radius:20px;font-weight:700;font-size:0.85rem;display:inline-flex;align-items:center;gap:6px;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> TERKUNCI (LOCKED)
                    </span>
                    ${canUnlock ? `
                        <button class="btn btn-sm" onclick="Curriculum.unlockJadwal()" style="background:#ef4444;color:white;font-weight:700;padding:6px 14px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;" title="Buka kunci jadwal (Hanya Superadmin)">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg> Buka Kunci (UNLOCK)
                        </button>
                    ` : `
                        <span style="font-size:0.75rem;color:#64748b;font-weight:600;">(Hanya Superadmin yang dapat membuka kunci)</span>
                    `}
                </div>
            `;
        } else {
            badgeHtml = `
                <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                    <span class="badge" style="background:#dcfce7;color:#166534;border:1px solid #86efac;padding:6px 14px;border-radius:20px;font-weight:700;font-size:0.85rem;display:inline-flex;align-items:center;gap:6px;">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/></svg> DRAFT / TERBUKA
                    </span>
                    <button class="btn btn-sm" onclick="Curriculum.lockJadwal()" style="background:#16a34a;color:white;font-weight:700;padding:6px 14px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;box-shadow:0 2px 6px rgba(22,163,74,0.3);" title="Kunci jadwal agar tidak berubah">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Kunci Jadwal (LOCK)
                    </button>
                </div>
            `;
        }
        $('#schLockStatusBadge').html(badgeHtml);

        // Control Banner
        let controlBannerHtml = '';
        if (isLocked) {
            controlBannerHtml = `
                <div style="background:#fff1f2;border:1px solid #fecdd3;border-left:5px solid #e11d48;border-radius:12px;padding:16px 20px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;">
                    <div style="display:flex;align-items:center;gap:14px;">
                        <div style="width:42px;height:42px;border-radius:10px;background:#e11d48;color:white;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        </div>
                        <div>
                            <div style="font-size:1rem;font-weight:800;color:#881337;">JADWAL RESMI TELAH DIKUNCI (LOCKED)</div>
                            <div style="font-size:0.83rem;color:#9f1239;margin-top:2px;">
                                Dikunci pada <strong>${lock.locked_at || '-'}</strong> oleh <strong>${lock.locked_by || 'Super Administrator'}</strong>. Jadwal telah final dan dilindungi dari perubahan acakan maupun penggeseran slot.
                            </div>
                        </div>
                    </div>
                    <div>
                        ${canUnlock ? `
                            <button class="btn btn-sm" onclick="Curriculum.unlockJadwal()" style="background:#be123c;color:white;font-weight:700;padding:8px 16px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg> Buka Kunci (UNLOCK)
                            </button>
                        ` : `
                            <span style="font-size:0.8rem;background:#ffe4e6;color:#9f1239;padding:6px 12px;border-radius:6px;font-weight:700;">Hanya Superadmin yang dapat membuka kunci</span>
                        `}
                    </div>
                </div>
            `;
        } else {
            controlBannerHtml = `
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:5px solid #16a34a;border-radius:12px;padding:16px 20px;margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;">
                    <div>
                        <h4 style="margin:0 0 4px;font-size:1rem;color:#166534;font-weight:800;">Status Draf Pengacakan Jadwal</h4>
                        <p style="margin:0;font-size:0.83rem;color:#15803d;">Jadwal masih dapat digenerate ulang, dipadatkan, atau digeser. Setelah jadwal OKE, klik <strong>Kunci Jadwal (LOCK)</strong>.</p>
                    </div>
                    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                        <button class="btn-acad btn-acad-warning" onclick="Curriculum.autoFillGaps()" style="padding:9px 16px;font-size:0.88rem;display:flex;align-items:center;gap:8px;font-weight:700;" title="Otomatis isi slot kosong dan padatkan jadwal">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Padatkan & Isi Jam Kosong
                        </button>
                        <button class="btn-acad btn-acad-primary" onclick="Curriculum.generateJadwal()" style="padding:9px 18px;font-size:0.88rem;display:flex;align-items:center;gap:8px;font-weight:700;">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/></svg> Generate Ulang
                        </button>
                        <button class="btn btn-sm" onclick="Curriculum.lockJadwal()" style="background:#15803d;color:white;font-weight:700;padding:9px 18px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:8px;box-shadow:0 2px 6px rgba(21,128,61,0.3);">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Kunci Jadwal (LOCK)
                        </button>
                    </div>
                </div>
            `;
        }

        // Active tab: default to matriks so schedule is directly visible
        const activeTab = this._activeSchTab || 'matriks';

        const bodyHtml = `
            ${controlBannerHtml}

            <!-- TAB NAVIGASI -->
            <div style="display:flex;gap:8px;border-bottom:2px solid #e2e8f0;margin-bottom:20px;align-items:center;">
                <button id="tabBtnMatriks" class="sch-nav-tab ${activeTab === 'matriks' ? 'active' : ''}" onclick="Curriculum.switchSchTab('matriks')" style="padding:10px 18px;font-weight:700;font-size:0.9rem;border:none;background:transparent;cursor:pointer;border-bottom:3px solid ${activeTab === 'matriks' ? 'var(--primary)' : 'transparent'};color:${activeTab === 'matriks' ? 'var(--primary)' : '#64748b'};display:inline-flex;align-items:center;gap:8px;transition:all 0.2s;">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
                    Matriks Jadwal Pelajaran
                </button>
                <button id="tabBtnRekap" class="sch-nav-tab ${activeTab === 'rekap' ? 'active' : ''}" onclick="Curriculum.switchSchTab('rekap')" style="padding:10px 18px;font-weight:700;font-size:0.9rem;border:none;background:transparent;cursor:pointer;border-bottom:3px solid ${activeTab === 'rekap' ? 'var(--primary)' : 'transparent'};color:${activeTab === 'rekap' ? 'var(--primary)' : '#64748b'};display:inline-flex;align-items:center;gap:8px;transition:all 0.2s;">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                    Rekapitulasi Distribusi Harian
                    ${isLocked ? '<span style="font-size:0.7rem;background:#fee2e2;color:#991b1b;padding:2px 8px;border-radius:10px;font-weight:800;">LOCKED</span>' : ''}
                </button>
            </div>

            <!-- SECTION: MATRIKS JADWAL PELAJARAN -->
            <div id="schMatriksSection" style="display:${activeTab === 'matriks' ? 'block' : 'none'};">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
                    <div style="display:flex;align-items:center;gap:10px;flex-grow:1;max-width:400px;">
                        <label style="font-weight:700;font-size:0.85rem;color:#475569;white-space:nowrap;">Pilih Kelas:</label>
                        <select id="jdwFilter" class="form-select" style="max-width:300px">
                            <option value="">Semua Kelas (Master Jadwal)</option>
                        </select>
                    </div>
                    <div style="display:flex;gap:8px;align-items:center;">
                        <button class="btn-acad btn-acad-outline" id="btnCetakJadwal" onclick="Curriculum.printJadwal()" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                            Cetak PDF
                        </button>
                        <button class="btn-acad btn-acad-outline" id="btnExportExcelJadwal" onclick="Curriculum.exportJadwalExcel()" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;color:#166534;border-color:#86efac;background:#f0fdf4;">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            Export Excel
                        </button>
                    </div>
                </div>
                <div id="jdwViewer">
                    <div class="sch-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><h3>Memuat jadwal...</h3></div>
                </div>
            </div>

            <!-- SECTION: REKAPITULASI DISTRIBUSI HARIAN -->
            <div id="schDailyRekapSection" style="display:${activeTab === 'rekap' ? 'block' : 'none'};">
                <div id="schDailyRekapContainer">
                    <div style="text-align:center;padding:30px 20px;color:var(--text-muted);">
                        <div class="spinner-border spinner-border-sm text-primary" role="status"></div> Memuat rekap distribusi harian...
                    </div>
                </div>
            </div>
        `;

        $('#schJadwalBody').html(bodyHtml);

        // Isi dropdown kelas
        kelasList.forEach(k => {
            $('#jdwFilter').append(`<option value="${k.id}">Rombel ${k.rombel} - ${k.nama_kelas}</option>`);
        });
        $('#jdwFilter').on('change', (e) => this.viewJadwal($(e.target).val()));

        this.loadDailyRekap(this.state.selectedRekapHari);
        this.viewJadwal($('#jdwFilter').val() || '');
    },

    loadLockStatus() {
        return this.api('sch_jadwal.php?action=get_lock_status').done(res => {
            if (!res.success) return;
            const lock = res.data || { is_locked: false, can_unlock: false };
            this.state.schLock = lock;
            this.isJadwalLocked = !!lock.is_locked;
            this.lockMeta = lock;
            this.updateLockUI();
        });
    },

    updateLockUI() {
        const isLocked = this.isJadwalLocked;
        const meta = this.lockMeta || {};

        const $lockBadge = $('#schLockStatusBadge');
        if ($lockBadge.length) {
            const canUnlock = !!(this.state.schLock && this.state.schLock.can_unlock);
            let badgeHtml = '';
            if (isLocked) {
                badgeHtml = `
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <span class="badge" style="background:#fee2e2;color:#991b1b;border:1px solid #f87171;padding:6px 14px;border-radius:20px;font-weight:700;font-size:0.85rem;display:inline-flex;align-items:center;gap:6px;">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> TERKUNCI (LOCKED)
                        </span>
                        ${canUnlock ? `
                            <button class="btn btn-sm" onclick="Curriculum.unlockJadwal()" style="background:#ef4444;color:white;font-weight:700;padding:6px 14px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;" title="Buka kunci jadwal (Hanya Superadmin)">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg> Buka Kunci (UNLOCK)
                            </button>
                        ` : `
                            <span style="font-size:0.75rem;color:#64748b;font-weight:600;">(Hanya Superadmin yang dapat membuka kunci)</span>
                        `}
                    </div>
                `;
            } else {
                badgeHtml = `
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                        <span class="badge" style="background:#dcfce7;color:#166534;border:1px solid #86efac;padding:6px 14px;border-radius:20px;font-weight:700;font-size:0.85rem;display:inline-flex;align-items:center;gap:6px;">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/></svg> DRAFT / TERBUKA
                        </span>
                        <button class="btn btn-sm" onclick="Curriculum.lockJadwal()" style="background:#16a34a;color:white;font-weight:700;padding:6px 14px;border-radius:8px;border:none;cursor:pointer;display:inline-flex;align-items:center;gap:6px;box-shadow:0 2px 6px rgba(22,163,74,0.3);" title="Kunci jadwal agar tidak berubah">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg> Kunci Jadwal (LOCK)
                        </button>
                    </div>
                `;
            }
            $lockBadge.html(badgeHtml);
        }
    },

    toggleLockJadwal() {
        if (this.state.schLock && this.state.schLock.is_locked) {
            this.unlockJadwal();
        } else {
            this.lockJadwal();
        }
    },

    switchSchTab(tabName) {
        this._activeSchTab = tabName;
        if (tabName === 'rekap') {
            $('#tabBtnRekap').addClass('active').css({
                'border-bottom': '3px solid var(--primary)',
                'color': 'var(--primary)'
            });
            $('#tabBtnMatriks').removeClass('active').css({
                'border-bottom': '3px solid transparent',
                'color': '#64748b'
            });
            $('#schDailyRekapSection').show();
            $('#schMatriksSection').hide();
        } else {
            $('#tabBtnMatriks').addClass('active').css({
                'border-bottom': '3px solid var(--primary)',
                'color': 'var(--primary)'
            });
            $('#tabBtnRekap').removeClass('active').css({
                'border-bottom': '3px solid transparent',
                'color': '#64748b'
            });
            $('#schDailyRekapSection').hide();
            $('#schMatriksSection').show();
        }
    },
    loadDailyRekap(hari) {
        const $target = $('#schDailyRekapContainer');
        if (!$target.length) return;

        let targetHari = hari;
        if (!targetHari) {
            const indonesianDays = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const dayIdx = new Date().getDay();
            targetHari = indonesianDays[dayIdx];
            if (targetHari === 'Minggu' || targetHari === 'Sabtu') {
                targetHari = 'Senin';
            }
        }
        this.state.selectedRekapHari = targetHari;

        this.api(`sch_jadwal.php?action=daily_distribution&hari=${encodeURIComponent(targetHari)}`).done(res => {
            const data = res.data || {};
            const allHari = data.all_hari || ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
            const curHari = data.hari || targetHari;
            const teachers = data.teachers || [];
            const totalGuru = data.total_guru_mengajar || teachers.length;
            const totalJp = data.total_jp || 0;
            const totalKelas = data.total_kelas_aktif || 0;

            // Render Day Selector Pills
            let daysPillsHtml = '';
            allHari.forEach(h => {
                const isActive = (h.toLowerCase() === curHari.toLowerCase());
                daysPillsHtml += `
                    <button type="button" class="btn btn-sm" onclick="Curriculum.loadDailyRekap('${h}')" style="padding:6px 16px;border-radius:20px;font-weight:700;font-size:0.85rem;cursor:pointer;border:1px solid ${isActive ? 'var(--primary)' : '#cbd5e1'};background:${isActive ? 'var(--primary)' : '#fff'};color:${isActive ? '#fff' : '#475569'};transition:all 0.15s;">
                        ${h} ${isActive ? '✓' : ''}
                    </button>
                `;
            });

            // Summary Metric Cards
            const metricsHtml = `
                <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:16px;margin-bottom:20px;">
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;display:flex;align-items:center;gap:14px;">
                        <div style="width:44px;height:44px;border-radius:10px;background:#3b82f6;color:white;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                        </div>
                        <div>
                            <div style="font-size:0.75rem;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Guru Mengajar Hari Ini</div>
                            <div style="font-size:1.4rem;font-weight:800;color:#1e293b;line-height:1.2;">${totalGuru} <span style="font-size:0.85rem;font-weight:500;color:#64748b;">Guru</span></div>
                        </div>
                    </div>
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;display:flex;align-items:center;gap:14px;">
                        <div style="width:44px;height:44px;border-radius:10px;background:#10b981;color:white;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        </div>
                        <div>
                            <div style="font-size:0.75rem;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Total Jam Pelajaran</div>
                            <div style="font-size:1.4rem;font-weight:800;color:#1e293b;line-height:1.2;">${totalJp} <span style="font-size:0.85rem;font-weight:500;color:#64748b;">JP</span></div>
                        </div>
                    </div>
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;display:flex;align-items:center;gap:14px;">
                        <div style="width:44px;height:44px;border-radius:10px;background:#f59e0b;color:white;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg>
                        </div>
                        <div>
                            <div style="font-size:0.75rem;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">Total Rombel Aktif</div>
                            <div style="font-size:1.4rem;font-weight:800;color:#1e293b;line-height:1.2;">${totalKelas} <span style="font-size:0.85rem;font-weight:500;color:#64748b;">Kelas</span></div>
                        </div>
                    </div>
                </div>
            `;

            // Action Toolbar & Search
            const toolbarHtml = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:12px;">
                    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                        <span style="font-weight:700;font-size:0.85rem;color:#475569;margin-right:4px;">Pilih Hari:</span>
                        ${daysPillsHtml}
                    </div>
                    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                        <div style="position:relative;width:240px;">
                            <input type="text" id="rekapTeacherSearch" class="form-control form-control-sm" placeholder="Cari nama guru / mapel..." style="padding-left:32px;font-size:0.85rem;border-radius:8px;">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        </div>
                        <button class="btn btn-sm btn-acad-outline" onclick="Curriculum.printDailyRekap('${curHari}')" style="display:inline-flex;align-items:center;gap:6px;font-weight:700;padding:6px 14px;">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                            Cetak Rekap
                        </button>
                    </div>
                </div>
            `;

            // Teachers Table
            let tableRowsHtml = '';
            if (teachers.length === 0) {
                tableRowsHtml = `
                    <tr>
                        <td colspan="5" style="text-align:center;padding:30px;color:#94a3b8;">
                            Tidak ada guru yang terjadwal mengajar pada hari <strong>${curHari}</strong>.
                        </td>
                    </tr>
                `;
            } else {
                teachers.forEach((t, idx) => {
                    let classBadges = '';
                    (t.class_details || []).forEach(cd => {
                        classBadges += `
                            <div style="margin-bottom:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                <span style="font-weight:700;background:#e0e7ff;color:#3730a3;padding:2px 8px;border-radius:6px;font-size:0.75rem;">${cd.kelas}</span>
                                <span style="font-weight:700;color:#1e293b;font-size:0.8rem;">${cd.kode_mapel}</span>
                                <span style="color:#64748b;font-size:0.75rem;">(${cd.nama_mapel})</span>
                                <span style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;padding:2px 6px;border-radius:4px;font-size:0.72rem;font-weight:600;">⏱️ ${cd.jam_display}</span>
                                <span style="font-weight:700;color:#0284c7;font-size:0.75rem;">${cd.total_jp} JP</span>
                            </div>
                        `;
                    });

                    tableRowsHtml += `
                        <tr class="rekap-row" data-teacher-name="${(t.nama_guru + ' ' + (t.kode_guru || '') + ' ' + (t.singkatan || '')).toLowerCase()}">
                            <td style="text-align:center;font-weight:700;color:#64748b;width:40px;">${idx + 1}</td>
                            <td style="font-weight:700;color:#1e293b;min-width:200px;">
                                <div>${t.nama_guru}</div>
                                <div style="font-size:0.75rem;color:#64748b;font-weight:500;">Kode: <span style="font-family:monospace;font-weight:700;color:#0284c7;">${t.kode_guru}</span> | ${t.singkatan || '-'}</div>
                            </td>
                            <td>${classBadges}</td>
                            <td style="text-align:center;font-weight:800;color:#0f766e;font-size:0.95rem;width:80px;">${t.total_jp} JP</td>
                            <td style="text-align:center;width:110px;">
                                <span style="background:#dcfce7;color:#166534;padding:4px 10px;border-radius:12px;font-size:0.75rem;font-weight:700;display:inline-block;">Aktif Mengajar</span>
                            </td>
                        </tr>
                    `;
                });
            }

            const tableHtml = `
                <div style="overflow-x:auto;border:1px solid #e2e8f0;border-radius:10px;background:#fff;">
                    <table class="sch-table" style="width:100%;border-collapse:collapse;margin:0;">
                        <thead>
                            <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;">
                                <th style="width:40px;text-align:center;padding:12px 10px;color:#475569;font-weight:700;font-size:0.78rem;">NO</th>
                                <th style="padding:12px 14px;color:#475569;font-weight:700;font-size:0.78rem;">NAMA GURU</th>
                                <th style="padding:12px 14px;color:#475569;font-weight:700;font-size:0.78rem;">ROMBEL, MAPEL & JAM MENGAJAR</th>
                                <th style="text-align:center;width:90px;padding:12px 10px;color:#475569;font-weight:700;font-size:0.78rem;">TOTAL</th>
                                <th style="text-align:center;width:120px;padding:12px 10px;color:#475569;font-weight:700;font-size:0.78rem;">STATUS</th>
                            </tr>
                        </thead>
                        <tbody id="rekapTableBody">
                            ${tableRowsHtml}
                        </tbody>
                    </table>
                </div>
            `;

            $target.html(metricsHtml + toolbarHtml + tableHtml);

            // Bind filter pencarian guru
            $('#rekapTeacherSearch').on('keyup', function() {
                const query = $(this).val().toLowerCase().trim();
                if (!query) {
                    $('.rekap-row').show();
                } else {
                    $('.rekap-row').each(function() {
                        const rowText = $(this).text().toLowerCase();
                        $(this).toggle(rowText.includes(query));
                    });
                }
            });
        }).fail(xhr => {
            $target.html(`
                <div class="alert alert-danger" style="margin:16px;">
                    Gagal memuat rekapitulasi harian: ${xhr.responseJSON?.message || 'Terjadi kesalahan sistem.'}
                </div>
            `);
        });
    },

    lockJadwal() {
        EModal.confirm({
            title: 'Kunci Jadwal Pelajaran?',
            message: 'Apakah Anda yakin ingin <strong>MENGUNCI JADWAL</strong> ini?<br><br>Setelah dikunci, jadwal tidak dapat diacak ulang, dipadatkan, atau digeser. Hanya <strong>Superadmin</strong> yang dapat membuka kunci jadwal ini.',
            type: 'warning',
            confirmText: 'Ya, Kunci Jadwal',
            onConfirm: () => {
                const loader = EModal.loading('Mengunci jadwal pelajaran...');
                this.api('sch_jadwal.php?action=lock', { method: 'POST' }).done(res => {
                    EModal.close(loader);
                    EModal.toast({
                        type: 'success',
                        title: 'Jadwal Dikunci',
                        message: res.message || 'Jadwal pelajaran berhasil dikunci!'
                    });
                    this.renderSchJadwal(this._schContainer || $('#mainContent'));

                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({
                        type: 'error',
title: 'Gagal Mengunci',
                        message: xhr.responseJSON?.message || 'Gagal mengunci jadwal.'
                    });
                });
            }
        });
    },


    unlockJadwal() {
        EModal.confirm({
            title: 'Buka Kunci Jadwal?',
            message: 'Apakah Anda yakin ingin <strong>MEMBUKA KUNCI</strong> jadwal pelajaran ini?<br><br>Jadwal akan kembali ke status draf sehingga dapat digenerate ulang, dipadatkan, atau diedit.<br><small style="color:var(--text-muted)">*Tindakan ini hanya diizinkan untuk akun Superadmin.</small>',
            type: 'danger',
            confirmText: 'Ya, Buka Kunci',
            onConfirm: () => {
                const loader = EModal.loading('Membuka kunci jadwal pelajaran...');
                this.api('sch_jadwal.php?action=unlock', { method: 'POST' }).done(res => {
                    EModal.close(loader);
                    EModal.toast({
                        type: 'success',
                        title: 'Kunci Dibuka',
                        message: res.message || 'Jadwal pelajaran berhasil dibuka kuncinya!'
                    });
                    this.renderSchJadwal(this._schContainer || $('#mainContent'));
                }).fail(xhr => {
                    EModal.close(loader);
                    EModal.toast({
                        type: 'error',
                        title: 'Gagal Membuka Kunci',
                        message: xhr.responseJSON?.message || 'Gagal membuka kunci jadwal.'
                    });
                });
            }
        });
    },

    autoFillGaps() {
        if (this.state.schLock && this.state.schLock.is_locked) {
            EModal.toast({
                type: 'warning',
                title: 'Jadwal Terkunci',
                message: 'Jadwal saat ini dalam status TERKUNCI. Hanya Superadmin yang dapat membuka kunci sebelum jadwal dapat diubah.'
            });
            return;
        }

        const loader = EModal.loading('Memeriksa slot jam kosong dan memadatkan jadwal...');
        this.api('sch_jadwal.php?action=auto_fill_gaps', { method: 'POST' }).done(res => {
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
            this.loadDailyRekap(this.state.selectedRekapHari);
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
        if (this.state.schLock && this.state.schLock.is_locked) {
            EModal.toast({
                type: 'warning',
                title: 'Jadwal Terkunci',
                message: 'Jadwal saat ini dalam status TERKUNCI. Hanya Superadmin yang dapat membuka kunci sebelum jadwal dapat diubah.'

            });
            return;
        }

        EModal.confirm({
            title: 'Generate Baru?',
            message: 'Proses ini akan <strong>menghapus semua jadwal yang ada saat ini</strong> dan membuat ulang acakan. Lanjutkan?',
            onConfirm: () => {
                const $overlay = $(`
                    <div id="genProgressOverlay" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(15,23,42,0.9);backdrop-filter:blur(4px);z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;color:white;font-family:'Inter',sans-serif;">
                        <h2 style="margin-bottom:12px;font-size:24px;font-weight:700">Engine Algoritma Sedang Bekerja...</h2>
                        <p style="margin-bottom:30px;color:#94a3b8;font-size:16px" id="genProgressText">Mencari kombinasi jadwal terbaik 100% sesuai aturan (Estimasi: 15 - 30 detik)</p>
                        <div style="width:400px;background:#334155;border-radius:12px;height:16px;overflow:hidden;box-shadow:inset 0 2px 4px rgba(0,0,0,0.3)">
                            <div id="genProgressBar" style="width:0%;background:linear-gradient(90deg, #3b82f6, #60a5fa);height:100%;transition:width 0.4s ease;border-radius:12px"></div>
                        </div>
                        <div style="margin-top:16px;font-weight:bold;font-size:18px;color:#60a5fa" id="genProgressPct">0%</div>
                    </div>
                `);
                $('body').append($overlay);

                let pct = 0;
                const interval = setInterval(() => {
                    if (pct < 98) {
                        let add = (98 - pct) * 0.08;
                        if (add < 0.2) add = 0.2;
                        pct += add;
                        $('#genProgressBar').css('width', pct + '%');
                        $('#genProgressPct').text(Math.floor(pct) + '%');
                    }
                }, 400);

                this.api('sch_jadwal.php?action=generate', { method: 'POST' }).done(res => {
                    clearInterval(interval);
                    $('#genProgressBar').css('width', '100%');
                    $('#genProgressPct').text('100%');
                    
                    setTimeout(() => {
                        $('#genProgressOverlay').fadeOut(400, function() { $(this).remove(); });
                        EModal.info({ title: 'Selesai', message: res.message });
                        this.renderSchJadwal(this._schContainer || $('#mainContent'));
                    }, 600);
                }).fail(xhr => {
                    clearInterval(interval);
                    $('#genProgressOverlay').remove();
                    EModal.toast({type:'error', title:'Gagal', message: xhr.responseJSON?.message || 'Gagal memproses jadwal.'});
                });
            }
        });
    },

    viewJadwal(kelasId) {
        // Fetch structural jam to build the grid headers and ALL schedules to detect clashes globally
        Promise.all([
            this.api('sch_jadwal.php?action=list'),
            this.api('sch_jam.php?action=list')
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

            // Banner Status Tabrakan / Slot Kosong / Validitas / Locked
            const isLocked = !!(this.state.schLock && this.state.schLock.is_locked);

            if (isLocked) {
                html += `
                    <div style="background:#fff1f2; border:1px solid #fecdd3; border-left:5px solid #e11d48; border-radius:10px; padding:12px 18px; margin-bottom:18px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; box-shadow:0 2px 6px rgba(225,29,72,0.08);">
                        <div style="display:flex; align-items:center; gap:12px;">
                            <div style="width:36px; height:36px; border-radius:8px; background:#e11d48; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            </div>
                            <div>
                                <div style="font-weight:800; font-size:0.95rem; color:#881337;">Status Jadwal: TERKUNCI (READ-ONLY)</div>
                                <div style="font-size:0.8rem; color:#9f1239; margin-top:2px;">Jadwal telah final dan dikunci oleh <strong>${this.state.schLock.locked_by || 'Super Administrator'}</strong>. Drag & drop serta pemindahan jadwal dinonaktifkan. Hubungi <strong>Superadmin</strong> untuk membuka kunci.</div>
                            </div>
                        </div>
                        <div style="font-size:0.75rem; background:#fee2e2; color:#9f1239; padding:4px 10px; border-radius:6px; font-weight:700;">🔒 Read-Only</div>
                    </div>
                `;
            } else if (clashingIds.size > 0) {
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
                        <div style="font-size:0.75rem; background:#fef3c7; color:#92400e; padding:4px 10px; border-radius:6px; font-weight:700;">Drag & Drop Aktif</div>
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
                                title="${isLocked ? 'Slot Kosong (Terkunci)' : 'Slot Kosong (Lepaskan jadwal di sini untuk memindahkan)'}"
                                style="background:#fff; width:58px; min-width:54px; max-width:64px; border:1px dashed #cbd5e1; text-align:center; vertical-align:middle; padding:4px 2px; transition:all 0.15s;">
                                <div style="font-size:0.7rem; color:#94a3b8; font-weight:500; pointer-events:none;">(Kosong)</div>
                            </td>`;
                }
                
                const isClash = clashingIds.has(slotApp.id);
                let tooltip = '';
                if (isLocked) {
                    tooltip = `${slotApp.kode_mapel} - ${slotApp.nama_guru} (Jadwal Terkunci)`;
                } else if (isClash) {
                    tooltip = clashDetails[slotApp.id] || '⚠️ Jadwal Bertabrakan!';
                } else {
                    tooltip = 'Tahan & Geser (Drag & Drop) untuk menukar atau memindahkan jadwal';
                }

                let bgWarna = isClash ? '#fee2e2' : '#f8fafc';
                let borderWarna = isClash ? 'border: 2px solid #ef4444 !important;' : 'border: 1px solid #cbd5e1;';
                
                return `<td class="sch-cell-slot sch-cell-filled ${isClash ? 'sch-clash-cell' : ''}"
                            draggable="${isLocked ? 'false' : 'true'}"
                            data-jadwal-id="${slotApp.id}"
                            data-kelas-id="${slotApp.kelas_id || targetKelasId}"
                            data-jam-id="${cellJam.id}"
                            data-hari="${cellJam.hari}"
                            data-jam-ke="${cellJam.jam_ke}"
                            title="${tooltip}"
                            style="background-color:${bgWarna}; ${borderWarna} padding:4px 2px; width:58px; min-width:54px; max-width:64px; text-align:center; vertical-align:middle; cursor:${isLocked ? 'default' : 'grab'}; transition:all 0.15s;">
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
        if (this.state.schLock && this.state.schLock.is_locked) {
            return; // Drag and drop dinonaktifkan ketika jadwal terkunci
        }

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

            Curriculum.api('sch_jadwal.php?action=move_slot', {
                method: 'POST',
                data: {
                    source_id: sourceId,
                    target_jam_id: targetJamId,
                    target_kelas_id: targetKelasId
                }
            }).done(res => {
                EModal.close(loader);
                if (res.data?.has_clashes || res.data?.has_day_warning) {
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
                Curriculum.viewJadwal($('#jdwFilter').val());
                Curriculum.loadDailyRekap(Curriculum.state.selectedRekapHari);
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

    // ==============================================
    // SELECT2 LOADER
    // ==============================================
    loadSelect2(callback) {
        if (window.jQuery && window.jQuery.fn.select2) { callback(); return; }
        const loader = EModal.loading('Memuat komponen pencarian...');
        $('<link/>', {rel: 'stylesheet', type: 'text/css', href: 'https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css'}).appendTo('head');
        $.getScript('https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/js/select2.min.js')
            .done(() => { EModal.close(loader); callback(); })
            .fail(() => { EModal.close(loader); callback(); }); // Fallback
    },

    // ==============================================
    // ==============================================
    // SHEETJS IMPORT/EXPORT WRAPPERS
    // ==============================================
    downloadExcelWorkbook(wb, filename, fallbackUrl) {
        try {
            if (!window.XLSX) {
                if (fallbackUrl) { window.location.href = fallbackUrl; return; }
                throw new Error('Modul XLSX belum tersedia');
            }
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
        } catch (err) {
            console.warn('Blob Excel download error, attempting fallback...', err);
            if (fallbackUrl) {
                window.location.href = fallbackUrl;
            } else if (window.XLSX && typeof XLSX.writeFile === 'function') {
                XLSX.writeFile(wb, filename);
            }
        }
    },

    loadSheetJS(callback) {
        if (window.XLSX) { callback(); return; }
        const loader = EModal.loading('Memuat komponen Excel (SheetJS)...');
        const localVendor = (window.CURRICULUM_CONFIG?.baseUrl || '') + 'assets/vendor/xlsx.full.min.js';
        $.getScript(localVendor)
            .done(() => { EModal.close(loader); callback(); })
            .fail(() => {
                $.getScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js')
                    .done(() => { EModal.close(loader); callback(); })
                    .fail(() => {
                        $.getScript('https://cdn.jsdelivr.net/npm/xlsx/dist/xlsx.full.min.js')
                            .done(() => { EModal.close(loader); callback(); })
                            .fail(() => {
                                EModal.close(loader);
                                EModal.toast({ type: 'error', message: 'Gagal mengunduh modul SheetJS. Periksa koneksi internet Anda!' });
                            });
                    });
            });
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
                                this.api('sch_' + type + '.php?action=import', { method: 'POST', data: { data: excelRows } }).done(res => {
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
    },

    // ==========================================
    // AKSES MODUL (RBAC)
    // ==========================================
    renderRoles($content) {
        $content.html(`
            <div class="acad-tab-container">
                <div class="acad-tab-header" style="display:flex;gap:0;border-bottom:2px solid var(--border-color,#e2e8f0);margin-bottom:20px">
                    <button class="acad-tab-btn active" data-tab="accounts" style="padding:10px 24px;border:none;background:none;font-weight:600;cursor:pointer;border-bottom:2px solid var(--primary,#4f46e5);margin-bottom:-2px;color:var(--primary,#4f46e5);font-size:14px;transition:all .2s">
                        Manajemen Akun
                    </button>
                    <button class="acad-tab-btn" data-tab="roles" style="padding:10px 24px;border:none;background:none;font-weight:600;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-2px;color:var(--text-muted,#94a3b8);font-size:14px;transition:all .2s">
                        Role &amp; Izin
                    </button>
                </div>
                <div class="acad-tab-content" id="tab-accounts">
                    <div class="acad-card">
                        <div class="acad-card-header">
                            <div>
                                <h3 class="acad-card-title" style="margin:0">Pengaturan Akses Pengguna</h3>
                                <div style="font-size:0.82rem;color:var(--text-muted,#94a3b8);margin-top:4px">
                                    Semua akun aktif dari Admin E-Portal ditampilkan di sini. Tinggal pilih siapa yang boleh mengakses modul Kurikulum.
                                </div>
                            </div>
                        </div>
                        <div class="acad-card-body">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px">
                                <div id="accountsSummary" style="font-size:0.84rem;color:var(--text-muted,#94a3b8)">Memuat data akun...</div>
                                <div style="min-width:280px;flex:1;max-width:420px">
                                    <input type="text" class="form-input-acad" id="accountsSearchInput" placeholder="Cari username, nama, atau role Kurikulum...">
                                </div>
                            </div>
                            <div id="accountsTable"><div style="text-align:center;padding:40px;color:var(--text-muted,#94a3b8)"><div class="spinner" style="margin:0 auto 10px"></div> Memuat...</div></div>
                        </div>
                    </div>
                </div>
                <div class="acad-tab-content" id="tab-roles" style="display:none">
                    <div class="acad-card">
                        <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center">
                            <h3 class="acad-card-title" style="margin:0">Konfigurasi Role &amp; Hak Akses</h3>
                            <button class="btn-acad btn-acad-primary" onclick="Curriculum.formRole()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Tambah Role
                            </button>
                        </div>
                        <div class="acad-card-body"><div id="rolesDefTable"></div></div>
                    </div>
                </div>
            </div>
        `);

        // Tab switcher
        $content.find('.acad-tab-btn').click(function() {
            $content.find('.acad-tab-btn').css({borderBottomColor:'transparent',color:'var(--text-muted,#94a3b8)'});
            $(this).css({borderBottomColor:'var(--primary,#4f46e5)',color:'var(--primary,#4f46e5)'});
            $content.find('.acad-tab-content').hide();
            $content.find('#tab-'+$(this).data('tab')).show();
        });

        this._loadAccounts();
        this._loadRolesDef();

        $content.find('#accountsSearchInput').on('input', (e) => {
            this._renderAccountsTable($(e.currentTarget).val());
        });
    },

    // ---------- Tab 1: Manajemen Akun ----------
    _loadAccounts() {
        this.api('users.php?action=accounts_list').done(res => {
            if (!res.success) { $('#accountsTable').html('<div style="text-align:center;padding:30px;color:var(--text-muted)">Gagal memuat data.</div>'); return; }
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
                u.tupoksi,
                u.jabatan,
                u.mapel,
                u.custom_role_nama
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(keyword);
        });

        const withAccess = data.filter(u => parseInt(u.custom_role_id || 0) > 0).length;
        $('#accountsSummary').html(
            `<strong>${filtered.length}</strong> akun tampil dari <strong>${data.length}</strong> akun portal aktif. Akses Kurikulum aktif: <strong>${withAccess}</strong> akun.`
        );

        if (!filtered.length) {
            $('#accountsTable').html('<div style="text-align:center;padding:30px;color:var(--text-muted,#94a3b8)">Tidak ada akun yang cocok dengan pencarian.</div>');
            return;
        }

        const rows = filtered.map(u => {
            const hasAccess = parseInt(u.custom_role_id || 0) > 0;
            const roleBadge = hasAccess
                ? '<span class="badge badge-primary" style="font-weight:600">'+this.escapeHtml(u.custom_role_nama)+'</span>'
                : '<span class="badge" style="background:#f1f5f9;color:#64748b">Tanpa Akses</span>';
            
            const safeName = (u.nama_lengkap || '').replace(/'/g, "\\'");
            const safeUsername = this.escapeHtml(u.username || '-');
            const safeTupoksi = (u.tupoksi || '').replace(/'/g, "\\'");

            // Tupoksi & Jabatan formatting
            let tupoksiLabel = u.tupoksi ? this.escapeHtml(u.tupoksi) : (u.portal_role === 'guru' ? 'Guru' : (u.portal_role === 'superadmin' ? 'Super Admin' : u.portal_role || '-'));
            let tupoksiBadgeColor = '#eff6ff';
            let tupoksiTextColor = '#1d4ed8';
            let tupoksiBorder = '#bfdbfe';

            const lowTup = tupoksiLabel.toLowerCase();
            if (lowTup.includes('bk')) {
                tupoksiBadgeColor = '#fdf4ff';
                tupoksiTextColor = '#9333ea';
                tupoksiBorder = '#f0abfc';
            } else if (lowTup.includes('kepala') || lowTup.includes('waka')) {
                tupoksiBadgeColor = '#fff7ed';
                tupoksiTextColor = '#c2410c';
                tupoksiBorder = '#fed7aa';
            } else if (lowTup.includes('kebersihan') || lowTup.includes('tu') || lowTup.includes('tenaga') || lowTup.includes('satpam')) {
                tupoksiBadgeColor = '#f8fafc';
                tupoksiTextColor = '#475569';
                tupoksiBorder = '#cbd5e1';
            }

            let extraInfo = '';
            if (u.jabatan) {
                extraInfo += `<div style="font-size:11px;color:#475569;font-weight:500;margin-top:2px;">📌 ${this.escapeHtml(u.jabatan)}</div>`;
            }
            if (u.mapel) {
                extraInfo += `<div style="font-size:11px;color:#64748b;margin-top:1px;">📖 ${this.escapeHtml(u.mapel)}</div>`;
            }

            const tupoksiCell = `
                <div>
                    <span class="badge" style="background:${tupoksiBadgeColor};color:${tupoksiTextColor};border:1px solid ${tupoksiBorder};font-size:11.5px;font-weight:600;padding:3px 8px;border-radius:6px;display:inline-block">
                        ${tupoksiLabel}
                    </span>
                    ${extraInfo}
                </div>
            `;

            const actionBtns = [
                '<button class="btn-acad btn-acad-sm" style="border:1px solid var(--border-color,#e2e8f0);background:transparent;color:var(--text-color,#1e293b);font-weight:500" onclick="Curriculum.formAssignAccount('+u.id+',\''+safeName+'\','+(u.custom_role_id || 0)+',\''+safeTupoksi+'\')">'
                +(hasAccess ? 'Ubah Akses' : 'Atur Akses')+'</button>'
            ];
            if (hasAccess) {
                actionBtns.push('<button class="btn-acad btn-acad-sm" style="background:#fee2e2;color:#dc2626;border:none;font-weight:500" onclick="Curriculum.revokeAccountAccess('+u.id+',\''+safeName+'\')">❌ Cabut</button>');
            }

            return '<tr>'
                +'<td><div style="font-weight:700">@'+safeUsername+'</div></td>'
                +'<td><strong>'+this.escapeHtml(u.nama_lengkap || '-')+'</strong><div style="font-size:0.75rem;color:var(--text-muted,#94a3b8)">NIK: '+this.escapeHtml(u.nik || '-')+'</div></td>'
                +'<td>'+tupoksiCell+'</td>'
                +'<td>'+roleBadge+'</td>'
                +'<td><div style="display:flex;gap:8px;flex-wrap:wrap">'+actionBtns.join('')+'</div></td>'
                +'</tr>';
        }).join('');

        $('#accountsTable').html('<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Username</th><th>Nama Pegawai / Guru</th><th>Tupoksi &amp; Jabatan</th><th>Akses Kurikulum</th><th>Aksi</th></tr></thead><tbody>'+rows+'</tbody></table></div>');
    },

    // ---------- Tab 2: Role & Izin ----------
    _loadRolesDef() {
        const permLabels = {
            'dashboard_view': 'Dashboard',
            'jadwal_manage': 'Kelola Jadwal',
            'jurnal_manage': 'Jurnal Mengajar',
            'absensi_manage': 'Absensi Siswa',
            'absensi_guru_manage': 'Absensi Guru',
            'piket_manage': 'Piket Guru',
            'ketidakhadiran_manage': 'Ketidakhadiran',
            'buku_penghubung_manage': 'Buku Penghubung',
            'dokumen_manage': 'Dokumen Perangkat',
            'laporan_view': 'Laporan',
            'roles_manage': 'Kelola Role & Akses'
        };

        this.api('users.php?action=list_roles').done(res => {
            if (!res.success) { $('#rolesDefTable').html('<div style="text-align:center;padding:30px;color:var(--text-muted)">Gagal memuat.</div>'); return; }
            const rows = res.data.map(r => {
                const perms = (r.permissions||'').split(',').filter(Boolean);
                const badges = perms.map(p => {
                    const label = permLabels[p] || p;
                    return '<span class="badge" style="font-size:11px;margin:2px;background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;padding:3px 8px;border-radius:6px;font-weight:500;display:inline-block">'+label+'</span>';
                }).join('');
                const safeName = (r.nama||'').replace(/'/g,"\\'");
                const lockIcon = parseInt(r.is_locked) ? ' &#x1F512;' : '';
                const delBtn = parseInt(r.is_locked) ? '' : '<button class="btn-icon text-danger" onclick="Curriculum.delRole('+r.id+',\''+safeName+'\')" title="Hapus Role"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>';
                return '<tr>'
                    +'<td><strong>'+r.nama+lockIcon+'</strong><div style="font-size:0.75rem;color:var(--text-muted,#94a3b8)">'+(r.deskripsi||'-')+'</div></td>'
                    +'<td style="max-width:480px"><div style="display:flex;flex-wrap:wrap;gap:4px">'+badges+'</div></td>'
                    +'<td><div style="display:flex;gap:6px"><button class="btn-icon" onclick="Curriculum.formRole('+r.id+')" title="Edit Role & Izin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>'+delBtn+'</div></td>'
                    +'</tr>';
            }).join('');
            $('#rolesDefTable').html('<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>Role</th><th>Izin (Hak Akses Modul)</th><th>Aksi</th></tr></thead><tbody>'+rows+'</tbody></table></div>');
        });
    },

    formRole(id) {
        const isEdit = id !== undefined && id !== null;
        const allPerms = [
            {key:'dashboard_view',label:'Lihat Dashboard'},
            {key:'jadwal_manage',label:'Kelola Jadwal (Jam, Kelas, Mapel, Guru, Distribusi)'},
            {key:'jurnal_manage',label:'Kelola Jurnal Mengajar'},
            {key:'absensi_manage',label:'Kelola Absensi Siswa'},
            {key:'absensi_guru_manage',label:'Kelola Absensi Guru'},
            {key:'piket_manage',label:'Kelola Piket'},
            {key:'ketidakhadiran_manage',label:'Kelola Ketidakhadiran'},
            {key:'buku_penghubung_manage',label:'Kelola Buku Penghubung'},
            {key:'dokumen_manage',label:'Kelola Dokumen Perangkat'},
            {key:'laporan_view',label:'Lihat/Cetak Laporan'},
            {key:'roles_manage',label:'Kelola Role & Akses'}
        ];
        const checksHtml = allPerms.map(p =>
            '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:normal">'
            +'<input type="checkbox" class="rp-chk" value="'+p.key+'"> '+p.label+'</label>'
        ).join('');

        EModal.form({
            title: isEdit ? 'Edit Role & Izin' : 'Tambah Role Baru',
            form: '<div class="form-group-acad mb-3"><label class="form-label-acad">Nama Role</label><input class="form-input-acad" id="f_rlNama" required></div>'
                +'<div class="form-group-acad mb-3"><label class="form-label-acad">Deskripsi</label><input class="form-input-acad" id="f_rlDesc"></div>'
                +'<div class="form-group-acad mb-3"><label class="form-label-acad">Hak Akses</label>'
                +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:12px;border:1px solid var(--border-color,#e2e8f0);border-radius:8px;background:#f9fafb">'
                +checksHtml+'</div></div>',
            size: 'lg',
            confirmText: 'Simpan',
            cancelText: 'Batal',
            onOpen: () => {
                if (isEdit) {
                    this.api('users.php?action=list_roles').done(res => {
                        const r = (res.data || []).find(x => x.id == id);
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
                const payload = {id: id||0, nama: $('#f_rlNama').val(), deskripsi: $('#f_rlDesc').val(), permissions: perms};
                if (!payload.nama) { this.toast('Gagal', 'Nama role wajib diisi', 'error'); return false; }

                const $btn = $('.emodal-save-btn');
                const origText = $btn.html();
                $btn.prop('disabled', true).text('Menyimpan...');

                this.api('users.php?action=save_role', { method:'POST', data: payload })
                    .done(res => {
                        if (res.success) {
                            EModal.closeAll();
                            this._loadRolesDef();
                            this.toast('Berhasil', 'Role Berhasil Disimpan', 'success');
                        } else {
                            this.toast('Gagal', res.message || 'Gagal menyimpan role', 'error');
                            $btn.prop('disabled', false).html(origText);
                        }
                    })
                    .fail(xhr => {
                        const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Terjadi kesalahan saat menyimpan role';
                        this.toast('Gagal', msg, 'error');
                        $btn.prop('disabled', false).html(origText);
                    });
                return false;
            }
        });
    },

    delRole(id, nama) {
        EModal.confirm({
            title:'Hapus Role',
            message:'Yakin hapus role <strong>'+nama+'</strong>? Semua user dengan role ini akan kehilangan akses.',
            type:'danger',
            onConfirm: () => {
                this.api('users.php?action=delete_role', {method:'POST', data:{id}})
                    .done(res => {
                        if (res.success) {
                            this._loadRolesDef();
                            this._loadAccounts();
                            this.toast('Berhasil', 'Role Dihapus', 'success');
                        } else {
                            this.toast('Gagal', res.message || 'Gagal menghapus role', 'error');
                        }
                    })
                    .fail(xhr => {
                        const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal menghapus role';
                        this.toast('Gagal', msg, 'error');
                    });
            }
        });
    },

    formAssignAccount(userId, userName, currentRoleId = 0, userTupoksi = '') {
        this.api('users.php?action=list_roles').done(res => {
            const opts = (res.data || []).map(r => '<option value="'+r.id+'">'+r.nama+'</option>').join('');
            const tupoksiSubtitle = userTupoksi ? `<div style="font-size:12px;color:var(--text-muted,#64748b);margin-bottom:10px;padding:6px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px">Tupoksi: <strong>${this.escapeHtml(userTupoksi)}</strong></div>` : '';
            EModal.form({
                title: 'Atur Akses: '+userName,
                form: '<div class="form-group-acad mb-3">'
                    +tupoksiSubtitle
                    +'<label class="form-label-acad">Pilih Role Kurikulum</label>'
                    +'<select class="form-select-acad" id="f_assignRl"><option value="0">-- Tanpa Akses --</option>'+opts+'</select></div>'
                    +'<div style="font-size:12px;color:var(--text-muted,#94a3b8);background:#f3f4f6;padding:10px;border-radius:6px">'
                    +'<strong>Info:</strong> Akun ini akan mendapatkan hak akses sesuai izin pada role yang dipilih.</div>',
                size: 'md',
                confirmText: 'Simpan',
                cancelText: 'Batal',
                onOpen: () => {
                    $('#f_assignRl').val(String(currentRoleId || 0));
                },
                onConfirm: () => {
                    const data = {user_id:userId, role_id:$('#f_assignRl').val()};
                    const $btn = $('.emodal-save-btn');
                    const origText = $btn.html();
                    $btn.prop('disabled', true).text('Menyimpan...');

                    this.api('users.php?action=assign_account', {method:'POST', data})
                        .done(res => {
                            if (res.success) {
                                EModal.closeAll();
                                this._loadAccounts();
                                this.toast('Berhasil', 'Akses Diperbarui', 'success');
                            } else {
                                this.toast('Gagal', res.message || 'Gagal memperbarui akses', 'error');
                                $btn.prop('disabled', false).html(origText);
                            }
                        })
                        .fail(xhr => {
                            const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal memperbarui akses';
                            this.toast('Gagal', msg, 'error');
                            $btn.prop('disabled', false).html(origText);
                        });
                    return false;
                }
            });
        });
    },

    revokeAccountAccess(userId, userName) {
        EModal.confirm({
            title: 'Cabut Akses Kurikulum',
            message: 'Yakin ingin mencabut akses modul Kurikulum untuk <strong>'+userName+'</strong>?',
            type: 'danger',
            onConfirm: () => {
                this.api('users.php?action=assign_account', {method:'POST', data:{user_id:userId, role_id:0}})
                    .done(res => {
                        if (res.success) {
                            this._loadAccounts();
                            this.toast('Berhasil', 'Akses berhasil dicabut', 'success');
                        } else {
                            this.toast('Gagal', res.message || 'Gagal mencabut akses', 'error');
                        }
                    })
                    .fail(xhr => {
                        const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal mencabut akses';
                        this.toast('Gagal', msg, 'error');
                    });
            }
        });
    },

    // ==========================================
    // DOKUMEN PERANGKAT (RPP, MODUL AJAR)
    // ==========================================
    renderDokumen($content) {
        const isAdmin = this.state.user.role === 'superadmin' || this.can('dokumen_manage');
        const isTeacher = this.state.user.role === 'guru';
        
        if (isAdmin) {
            // ========== ADMIN VIEW: Table with approval workflow ==========
            $content.html(`
                <div class="acad-card">
                    <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
                        <div>
                            <h3 class="acad-card-title" style="margin:0;font-size:1.15rem;font-weight:700">Dokumen Perangkat Guru</h3>
                            <div class="acad-subtitle" style="margin-top:4px">Kelola dan verifikasi dokumen perangkat pembelajaran (RPP, Modul Ajar, Silabus) yang dikirim oleh guru.</div>
                        </div>
                        <div>
                            <button class="btn-acad btn-acad-outline" onclick="Curriculum.openManageJenisDokumenModal()" style="display:flex;align-items:center;gap:6px;padding:7px 14px;font-size:13px;border-radius:6px;font-weight:600">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
                                Kelola Jenis Perangkat
                            </button>
                        </div>
                    </div>
                    <div class="acad-card-body">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:16px;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
                            <div id="dokumenAdminSummary" style="font-size:0.85rem;color:var(--text-muted,#64748b)">Memuat ringkasan...</div>
                            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                                <div style="width:200px;min-width:160px">
                                    <select class="form-select-acad" id="dokFilterGuru" style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                                        <option value="">Semua Guru</option>
                                    </select>
                                </div>
                                <div style="width:185px;min-width:155px">
                                    <select class="form-select-acad" id="dokFilterTipe" style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                                        <option value="">Semua Jenis Perangkat</option>
                                    </select>
                                </div>
                                <div style="width:145px;min-width:125px">
                                    <select class="form-select-acad" id="dokFilterStatus" style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                                        <option value="">Semua Status</option>
                                        <option value="pending">⏳ Pending</option>
                                        <option value="approved">✅ Disetujui</option>
                                        <option value="rejected">❌ Ditolak</option>
                                    </select>
                                </div>
                                <div style="width:230px;min-width:180px">
                                    <input type="text" class="form-input-acad" id="dokSearchInput" placeholder="Cari nama guru / judul..." style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                                </div>
                                <button type="button" id="dokFilterResetBtn" class="btn-acad btn-acad-outline" style="display:none;padding:7px 12px;font-size:12.5px;height:38px;border-radius:6px" onclick="Curriculum.resetDokumenAdminFilters()">Reset</button>
                            </div>
                        </div>
                        <div id="dokumenAdminTable">
                            <div style="text-align:center;padding:40px;color:var(--text-muted,#94a3b8)"><div class="spinner" style="margin:0 auto 10px"></div> Memuat dokumen...</div>
                        </div>
                    </div>
                </div>
            `);
            this._loadDokumenAdmin();
            this._populateDokumenTypeFilter('#dokFilterTipe');
            $('#dokFilterGuru, #dokFilterTipe, #dokFilterStatus, #dokSearchInput').on('input change', () => this._renderDokumenAdminTable());
            $('#dokumenAdminTable').off('click.filterGuru').on('click.filterGuru', '.dok-filter-guru-link', function() {
                const name = $(this).attr('data-guru') || '';
                const $sel = $('#dokFilterGuru');
                $sel.val($sel.val() === name ? '' : name).trigger('change');
            });
        } else if (isTeacher) {
            // ========== GURU VIEW: Card-based with upload ==========
            $content.html(`
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:12px">
                    <div>
                        <h2 style="margin:0;font-size:1.3rem;font-weight:700;color:var(--text-color,#1e293b)">Dokumen Perangkat Saya</h2>
                        <p style="margin:4px 0 0;font-size:0.84rem;color:var(--text-muted,#94a3b8)">Upload RPP, Modul Ajar, Silabus, dan dokumen lainnya.</p>
                    </div>
                    <button class="btn-acad btn-acad-primary" onclick="Curriculum.openUploadDokumenModal()" style="display:flex;align-items:center;gap:6px">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        Upload Dokumen
                    </button>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:16px;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
                    <div id="dokumenGuruSummary" style="font-size:0.84rem;color:var(--text-muted,#64748b)">Memuat ringkasan...</div>
                    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
                        <div style="width:190px;min-width:160px">
                            <select class="form-select-acad" id="dokGuruFilterTipe" style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                                <option value="">Semua Jenis Perangkat</option>
                            </select>
                        </div>
                        <div style="width:150px;min-width:130px">
                            <select class="form-select-acad" id="dokGuruFilterStatus" style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                                <option value="">Semua Status</option>
                                <option value="pending">⏳ Pending</option>
                                <option value="approved">✅ Disetujui</option>
                                <option value="rejected">❌ Ditolak</option>
                            </select>
                        </div>
                        <div style="width:200px;min-width:160px">
                            <input type="text" class="form-input-acad" id="dokGuruSearchInput" placeholder="Cari judul dokumen..." style="padding:7px 12px;font-size:13px;height:38px;border-radius:6px">
                        </div>
                    </div>
                </div>
                <div id="dokumenGuruCards">
                    <div style="text-align:center;padding:60px 20px;color:var(--text-muted,#94a3b8)"><div class="spinner" style="margin:0 auto 10px"></div> Memuat dokumen...</div>
                </div>
            `);
            this._loadDokumenGuru();
            this._populateDokumenTypeFilter('#dokGuruFilterTipe');
            $('#dokGuruFilterTipe, #dokGuruFilterStatus, #dokGuruSearchInput').on('input change', () => this._renderDokumenGuruCards());
        } else {
            $content.html(`
                <div class="acad-card" style="text-align:center;padding:60px 20px;">
                    <div style="font-size:40px;margin-bottom:12px">&#128274;</div>
                    <h3 style="margin:0 0 8px;color:var(--text-color,#1e293b)">Akses Dibatasi</h3>
                    <p style="color:var(--text-muted,#94a3b8);font-size:14px;margin:0">Anda tidak memiliki izin untuk mengakses dokumen.</p>
                </div>
            `);
        }
    },

    _populateDokumenTypeFilter(selector) {
        this.api('documents.php?action=list_types').done(res => {
            if (res && res.success && Array.isArray(res.data)) {
                const $select = $(selector);
                if (!$select.length) return;
                const currentVal = $select.val() || '';
                let opts = '<option value="">Semua Jenis Perangkat</option>';
                res.data.forEach(t => {
                    const val = t.nama_tipe;
                    opts += `<option value="${this.escapeHtml(val)}">${this.escapeHtml(val)}</option>`;
                });
                $select.html(opts).val(currentVal);
            }
        });
    },

    // ========== GURU: Load & Render Cards ==========
    _loadDokumenGuru() {
        this.api('documents.php?action=list').done(res => {
            if (!res.success) { $('#dokumenGuruCards').html('<div style="text-align:center;padding:40px;color:#94a3b8">Gagal memuat data.</div>'); return; }
            this._dokumenGuruCache = Array.isArray(res.data) ? res.data : [];
            this._renderDokumenGuruCards();
        });
    },

    _renderDokumenGuruCards() {
        const data = this._dokumenGuruCache || [];
        const filterStatus = ($('#dokGuruFilterStatus').val() || '').toLowerCase();
        const filterTipe = ($('#dokGuruFilterTipe').val() || '').trim().toLowerCase();
        const searchQuery = ($('#dokGuruSearchInput').val() || '').trim().toLowerCase();
        
        const pendingCount = data.filter(d => d.status === 'pending').length;
        const approvedCount = data.filter(d => d.status === 'approved').length;
        const rejectedCount = data.filter(d => d.status === 'rejected').length;
        
        $('#dokumenGuruSummary').html(
            `Total: <strong>${data.length}</strong> dokumen &nbsp;|&nbsp; ` +
            `<span style="color:#f59e0b">⏳ Pending: <strong>${pendingCount}</strong></span> &nbsp;|&nbsp; ` +
            `<span style="color:#22c55e">✅ Disetujui: <strong>${approvedCount}</strong></span> &nbsp;|&nbsp; ` +
            `<span style="color:#ef4444">❌ Ditolak: <strong>${rejectedCount}</strong></span>`
        );

        const filtered = data.filter(d => {
            if (filterStatus && (d.status || '').toLowerCase() !== filterStatus) return false;
            if (filterTipe && (d.tipe_dokumen || '').trim().toLowerCase() !== filterTipe) return false;
            if (searchQuery) {
                const haystack = [d.judul, d.tipe_dokumen].filter(Boolean).join(' ').toLowerCase();
                if (!haystack.includes(searchQuery)) return false;
            }
            return true;
        });
        
        if (filtered.length === 0) {
            $('#dokumenGuruCards').html(`
                <div style="text-align:center;padding:60px 20px;border:2px dashed var(--border-color,#e2e8f0);border-radius:12px;background:#fafbfc">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="1.5" width="48" height="48" style="margin-bottom:12px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <h3 style="color:var(--text-muted,#64748b);margin:0 0 6px;font-size:1rem">${data.length === 0 ? 'Belum Ada Dokumen' : 'Tidak Ada Dokumen yang Cocok'}</h3>
                    <p style="color:#94a3b8;font-size:0.85rem;margin:0">${data.length === 0 ? 'Klik tombol <strong>Upload Dokumen</strong> untuk mulai mengunggah.' : 'Coba sesuaikan filter atau kata kunci pencarian Anda.'}</p>
                </div>
            `);
            return;
        }

        const cards = filtered.map(d => {
            // Status styling
            let statusColor, statusBg, statusIcon, statusText;
            switch(d.status) {
                case 'approved':
                    statusColor = '#16a34a'; statusBg = '#f0fdf4'; statusIcon = '✅'; statusText = 'Disetujui';
                    break;
                case 'rejected':
                    statusColor = '#dc2626'; statusBg = '#fef2f2'; statusIcon = '❌'; statusText = 'Ditolak';
                    break;
                default:
                    statusColor = '#d97706'; statusBg = '#fffbeb'; statusIcon = '⏳'; statusText = 'Menunggu Persetujuan';
            }

            // File icon by extension
            const ext = (d.file_path || '').split('.').pop().toLowerCase();
            let fileIcon = '📄', fileColor = '#64748b';
            if (['pdf'].includes(ext)) { fileIcon = '📕'; fileColor = '#dc2626'; }
            else if (['doc','docx'].includes(ext)) { fileIcon = '📘'; fileColor = '#2563eb'; }
            else if (['xls','xlsx'].includes(ext)) { fileIcon = '📗'; fileColor = '#16a34a'; }
            else if (['ppt','pptx'].includes(ext)) { fileIcon = '📙'; fileColor = '#ea580c'; }
            else if (['zip'].includes(ext)) { fileIcon = '📦'; fileColor = '#7c3aed'; }

            // Date formatting
            const dateStr = d.created_at ? d.created_at.split(' ')[0] : '-';
            
            // Rejection note
            const rejNote = (d.status === 'rejected' && d.catatan_admin) 
                ? `<div style="margin-top:10px;padding:8px 12px;background:#fef2f2;border:1px solid #fecaca;border-radius:6px;font-size:12px;color:#b91c1c">
                    <strong>📝 Catatan Admin:</strong> ${this.escapeHtml(d.catatan_admin)}
                   </div>` 
                : '';
            
            // Delete button (only for non-approved)
            const canDelete = d.status !== 'approved';
            const deleteBtn = canDelete 
                ? `<button onclick="Curriculum.deleteDokumen(${d.id})" style="padding:6px 12px;font-size:12px;background:#fee2e2;color:#dc2626;border:none;border-radius:6px;cursor:pointer;font-weight:500;transition:all .2s" onmouseover="this.style.background='#fecaca'" onmouseout="this.style.background='#fee2e2'">🗑️ Hapus</button>`
                : '';

            return `
                <div style="background:white;border:1px solid var(--border-color,#e2e8f0);border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.06);transition:all .2s" onmouseover="this.style.boxShadow='0 4px 12px rgba(0,0,0,0.1)';this.style.transform='translateY(-1px)'" onmouseout="this.style.boxShadow='0 1px 3px rgba(0,0,0,0.06)';this.style.transform='none'">
                    <div style="padding:16px 20px;display:flex;gap:14px;align-items:flex-start">
                        <div style="font-size:32px;line-height:1;flex-shrink:0;margin-top:2px">${fileIcon}</div>
                        <div style="flex:1;min-width:0">
                            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
                                <div style="flex:1;min-width:0">
                                    <h3 style="margin:0;font-size:0.95rem;font-weight:700;color:var(--text-color,#1e293b);line-height:1.3">${this.escapeHtml(d.judul)}</h3>
                                    <div style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
                                        <span style="font-size:12px;color:#64748b;display:flex;align-items:center;gap:3px">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                            ${dateStr}
                                        </span>
                                        <span style="font-size:11px;padding:2px 8px;background:#f1f5f9;border-radius:4px;color:#475569;font-weight:500">${this.escapeHtml(d.tipe_dokumen)}</span>
                                        <span style="font-size:11px;padding:2px 8px;background:${statusBg};border-radius:4px;color:${statusColor};font-weight:600">${statusIcon} ${statusText}</span>
                                    </div>
                                </div>
                            </div>
                            ${rejNote}
                        </div>
                    </div>
                    <div style="padding:0 20px 14px;display:flex;gap:8px;justify-content:flex-end;border-top:1px solid #f1f5f9;padding-top:12px;margin-top:0">
                        <a href="${this.baseUrl}${d.file_path}" target="_blank" style="padding:6px 12px;font-size:12px;background:#eff6ff;color:#2563eb;border:none;border-radius:6px;cursor:pointer;text-decoration:none;font-weight:500;display:inline-flex;align-items:center;gap:4px;transition:all .2s" onmouseover="this.style.background='#dbeafe'" onmouseout="this.style.background='#eff6ff'">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                            Buka File
                        </a>
                        ${deleteBtn}
                    </div>
                </div>
            `;
        }).join('');

        $('#dokumenGuruCards').html(`<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:16px">${cards}</div>`);
    },

    // ========== ADMIN: Load & Render Table ==========
    _loadDokumenAdmin() {
        this.api('documents.php?action=list').done(res => {
            if (!res.success) { $('#dokumenAdminTable').html('<div style="text-align:center;padding:40px;color:#94a3b8">Gagal memuat data.</div>'); return; }
            this._dokumenAdminCache = Array.isArray(res.data) ? res.data : [];
            this._populateDokumenGuruFilter();
            this._renderDokumenAdminTable();
        });
    },

    _populateDokumenGuruFilter() {
        const $sel = $('#dokFilterGuru');
        if (!$sel.length) return;
        const prev = $sel.val() || '';
        const names = Array.from(new Set(
            (this._dokumenAdminCache || [])
                .map(d => String(d.nama_guru || '').trim())
                .filter(Boolean)
        )).sort((a, b) => a.localeCompare(b, 'id'));
        let html = '<option value="">Semua Guru</option>';
        names.forEach(name => {
            html += `<option value="${this.escapeHtml(name)}">${this.escapeHtml(name)}</option>`;
        });
        $sel.html(html);
        if (prev && names.includes(prev)) {
            $sel.val(prev);
        }
    },

    resetDokumenAdminFilters() {
        $('#dokFilterGuru').val('');
        $('#dokFilterTipe').val('');
        $('#dokFilterStatus').val('');
        $('#dokSearchInput').val('');
        this._renderDokumenAdminTable();
    },

    _renderDokumenAdminTable() {
        const data = this._dokumenAdminCache || [];
        const filterGuru = ($('#dokFilterGuru').val() || '').trim().toLowerCase();
        const filterStatus = ($('#dokFilterStatus').val() || '').toLowerCase();
        const filterTipe = ($('#dokFilterTipe').val() || '').trim().toLowerCase();
        const searchQuery = ($('#dokSearchInput').val() || '').trim().toLowerCase();
        const searchTokens = searchQuery ? searchQuery.split(/\s+/).filter(Boolean) : [];

        $('#dokFilterResetBtn').toggle(Boolean(filterGuru || filterStatus || filterTipe || searchQuery));

        const filtered = data.filter(d => {
            if (filterGuru && String(d.nama_guru || '').trim().toLowerCase() !== filterGuru) return false;
            if (filterStatus && (d.status || '').toLowerCase() !== filterStatus) return false;
            if (filterTipe && (d.tipe_dokumen || '').trim().toLowerCase() !== filterTipe) return false;
            if (searchTokens.length > 0) {
                const haystack = [d.judul, d.nama_guru, d.tipe_dokumen].filter(Boolean).join(' ').toLowerCase();
                if (!searchTokens.every(tok => haystack.includes(tok))) return false;
            }
            return true;
        });

        const pendingCount = data.filter(d => d.status === 'pending').length;
        const totalCount = data.length;
        $('#dokumenAdminSummary').html(
            `<strong>${filtered.length}</strong> dokumen tampil dari <strong>${totalCount}</strong> total. ` +
            (pendingCount > 0 ? `<span style="color:#d97706;font-weight:600">⏳ ${pendingCount} menunggu persetujuan</span>` : '<span style="color:#16a34a">✅ Semua sudah diproses</span>')
        );

        if (!filtered.length) {
            $('#dokumenAdminTable').html('<div style="text-align:center;padding:40px;color:#94a3b8">Tidak ada dokumen yang cocok.</div>');
            return;
        }

        const rows = filtered.map((d, i) => {
            let statusBadge, statusText;
            switch(d.status) {
                case 'approved': statusBadge = 'badge-success'; statusText = '✅ Disetujui'; break;
                case 'rejected': statusBadge = 'badge-danger'; statusText = '❌ Ditolak'; break;
                default: statusBadge = 'badge-warning'; statusText = '⏳ Pending'; break;
            }

            const catatan = (d.status === 'rejected' && d.catatan_admin) 
                ? `<div style="font-size:11px;color:#dc2626;margin-top:3px">📝 ${this.escapeHtml(d.catatan_admin)}</div>` : '';

            let aksi = '';
            if (d.status === 'pending') {
                aksi = `
                    <button class="btn-icon text-success" title="Setujui" onclick="Curriculum.approveDokumen(${d.id})" style="margin-right:4px">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="16" height="16"><polyline points="20 6 9 17 4 12"/></svg>
                    </button>
                    <button class="btn-icon text-danger" title="Tolak" onclick="Curriculum.rejectDokumen(${d.id})">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    </button>
                `;
            }
            aksi += `
                <button class="btn-icon text-danger" title="Hapus" onclick="Curriculum.deleteDokumen(${d.id})" style="margin-left:4px">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
            `;

            return `<tr>
                <td>${i + 1}</td>
                <td>${(d.created_at||'').split(' ')[0]}${d.tahun_ajaran ? `<div style="font-size:10px;color:#64748b;margin-top:2px;">${this.escapeHtml(d.tahun_ajaran)}${d.semester ? ` • Sem ${this.escapeHtml(d.semester)}` : ''}</div>` : ''}</td>
                <td><a href="javascript:void(0)" class="dok-filter-guru-link" data-guru="${this.escapeHtml(d.nama_guru || '')}" title="Klik untuk filter dokumen guru ini" style="color:var(--text-color,#1e293b);font-weight:500;text-decoration:none;border-bottom:1px dashed #cbd5e1;">${this.escapeHtml(d.nama_guru || '-')}</a></td>
                <td><strong>${this.escapeHtml(d.judul)}</strong>${catatan}</td>
                <td>${this.escapeHtml(d.tipe_dokumen)}</td>
                <td><span class="badge ${statusBadge}">${statusText}</span></td>
                <td><a href="${this.baseUrl}${d.file_path}" target="_blank" class="text-primary" style="text-decoration:none;font-size:13px">📎 Buka</a></td>
                <td><div style="display:flex;align-items:center">${aksi}</div></td>
            </tr>`;
        }).join('');

        $('#dokumenAdminTable').html(`
            <div class="data-table-wrapper">
                <table class="data-table">
                    <thead><tr>
                        <th>NO</th><th>TANGGAL</th><th>NAMA GURU</th><th>JUDUL DOKUMEN</th><th>TIPE</th><th>STATUS</th><th>FILE</th><th>AKSI</th>
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `);
    },

    openUploadDokumenModal() {
        this.api('documents.php?action=list_types').done(res => {
            const types = (res.data && res.data.length > 0) ? res.data : [
                { nama_tipe: 'RPP', deskripsi: 'Rencana Pelaksanaan Pembelajaran' },
                { nama_tipe: 'Modul Ajar', deskripsi: 'Modul Ajar Kurikulum Merdeka' },
                { nama_tipe: 'Silabus', deskripsi: 'Silabus' },
                { nama_tipe: 'Prota / Promes', deskripsi: 'Program Tahunan & Semester' },
                { nama_tipe: 'ATP', deskripsi: 'Alur Tujuan Pembelajaran' },
                { nama_tipe: 'Lainnya', deskripsi: 'Dokumen Lainnya' }
            ];

            const typeOptions = types.map(t => {
                const desc = t.deskripsi ? ` (${this.escapeHtml(t.deskripsi)})` : '';
                return `<option value="${this.escapeHtml(t.nama_tipe)}">${this.escapeHtml(t.nama_tipe)}${desc}</option>`;
            }).join('');

            const modalHtml = `
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Judul Dokumen</label>
                    <input type="text" class="form-input-acad" id="dokumenJudul" placeholder="Contoh: RPP Matematika Kelas X">
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Jenis / Tipe Perangkat</label>
                    <select class="form-select-acad" id="dokumenTipe">
                        ${typeOptions}
                    </select>
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">File (Hanya PDF, maks 10MB)</label>
                    <input type="file" class="form-input-acad" id="dokumenFile" accept=".pdf,application/pdf">
                </div>
                <div style="font-size:12px;color:var(--text-muted,#94a3b8);background:#f8fafc;padding:10px;border-radius:6px;border:1px solid #e2e8f0">
                    <strong>ℹ️ Info:</strong> Dokumen yang diunggah akan menunggu persetujuan admin kurikulum sebelum dianggap valid.
                </div>
            `;

            EModal.form({
                title: 'Upload Dokumen Perangkat',
                form: modalHtml,
                size: 'md',
                confirmText: 'Upload',
                cancelText: 'Batal',
                onConfirm: () => this.uploadDokumen()
            });
        }).fail(() => {
            const defaultOptions = `
                <option value="RPP">RPP (Rencana Pelaksanaan Pembelajaran)</option>
                <option value="Modul Ajar">Modul Ajar</option>
                <option value="Silabus">Silabus</option>
                <option value="Prota/Promes">Prota/Promes</option>
                <option value="Lainnya">Lainnya</option>
            `;
            const modalHtml = `
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Judul Dokumen</label>
                    <input type="text" class="form-input-acad" id="dokumenJudul" placeholder="Contoh: RPP Matematika Kelas X">
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">Jenis / Tipe Perangkat</label>
                    <select class="form-select-acad" id="dokumenTipe">
                        ${defaultOptions}
                    </select>
                </div>
                <div class="form-group-acad mb-3">
                    <label class="form-label-acad">File (Hanya PDF, maks 10MB)</label>
                    <input type="file" class="form-input-acad" id="dokumenFile" accept=".pdf,application/pdf">
                </div>
                <div style="font-size:12px;color:var(--text-muted,#94a3b8);background:#f8fafc;padding:10px;border-radius:6px;border:1px solid #e2e8f0">
                    <strong>ℹ️ Info:</strong> Dokumen yang diunggah akan menunggu persetujuan admin kurikulum sebelum dianggap valid.
                </div>
            `;
            EModal.form({
                title: 'Upload Dokumen Perangkat',
                form: modalHtml,
                size: 'md',
                confirmText: 'Upload',
                cancelText: 'Batal',
                onConfirm: () => this.uploadDokumen()
            });
        });
    },

    uploadDokumen() {
        const judul = $('#dokumenJudul').val();
        const tipe = $('#dokumenTipe').val();
        const fileInput = document.getElementById('dokumenFile');
        
        if (!judul || !tipe || fileInput.files.length === 0) {
            this.toast('Gagal', 'Judul, Tipe, dan File PDF wajib diisi!', 'error');
            return;
        }
        const selectedFile = fileInput.files[0];
        if (!selectedFile.name.toLowerCase().endsWith('.pdf')) {
            fileInput.value = '';
            this.toast('Gagal', 'Hanya file PDF yang diperbolehkan untuk diunggah.', 'error');
            return;
        }
        if (selectedFile.size > 10 * 1024 * 1024) {
            fileInput.value = '';
            this.toast('Gagal', 'Ukuran file maksimal 10MB.', 'error');
            return;
        }

        const formData = new FormData();
        formData.append('judul', judul);
        formData.append('tipe', tipe);
        formData.append('file', fileInput.files[0]);

        const btn = $('.acad-modal-footer .btn-primary, .emodal-footer .btn-primary').addClass('btn-loading').prop('disabled', true);
        
        $.ajax({
            url: `${this.moduleUrl}api/documents.php?action=upload`,
            method: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            headers: {
                'Authorization': `Bearer ${this.state.token}`
            },
            success: (res) => {
                if (res.success) {
                    this.toast('Berhasil', res.message, 'success');
                    EModal.closeAll();
                    // Reload based on view
                    if (this._dokumenGuruCache !== undefined) {
                        this._loadDokumenGuru();
                    } else {
                        this._loadDokumenAdmin();
                    }
                } else {
                    this.toast('Gagal', res.message || 'Error uploading file', 'error');
                }
                btn.removeClass('btn-loading').prop('disabled', false);
            },
            error: (err) => {
                const res = err.responseJSON || {};
                this.toast('Gagal', res.message || 'Server error', 'error');
                btn.removeClass('btn-loading').prop('disabled', false);
            }
        });
    },

    approveDokumen(id) {
        EModal.confirm({
            title: 'Setujui Dokumen',
            message: 'Yakin ingin menyetujui dokumen ini?',
            type: 'success',
            confirmText: 'Ya, Setujui',
            onConfirm: () => {
                this.api('documents.php?action=approve', { method: 'POST', data: { id } }).done(res => {
                    if (res.success) {
                        this.toast('Berhasil', res.message, 'success');
                        this._loadDokumenAdmin();
                    } else {
                        this.toast('Gagal', res.message, 'error');
                    }
                });
            }
        });
    },

    rejectDokumen(id) {
        const modalHtml = `
            <div class="form-group-acad mb-3">
                <label class="form-label-acad">Alasan Penolakan / Revisi</label>
                <textarea class="form-input-acad" id="rejectCatatan" rows="3" placeholder="Masukkan catatan revisi untuk guru..."></textarea>
            </div>
        `;
        EModal.form({
            title: 'Tolak Dokumen',
            form: modalHtml,
            size: 'md',
            confirmText: 'Tolak',
            cancelText: 'Batal',
            onConfirm: () => {
                const catatan = $('#rejectCatatan').val();
                if (!catatan) {
                    this.toast('Gagal', 'Catatan wajib diisi!', 'error');
                    return;
                }
                this.api('documents.php?action=reject', { method: 'POST', data: { id, catatan } }).done(res => {
                    if (res.success) {
                        this.toast('Berhasil', res.message, 'success');
                        EModal.closeAll();
                        this._loadDokumenAdmin();
                    } else {
                        this.toast('Gagal', res.message, 'error');
                    }
                });
            }
        });
    },

    deleteDokumen(id) {
        EModal.confirm({
            title: 'Hapus Dokumen',
            message: 'Apakah Anda yakin ingin menghapus dokumen ini?',
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('documents.php?action=delete', { method: 'POST', data: { id } }).done(res => {
                    if (res.success) {
                        this.toast('Berhasil', res.message, 'success');
                        if (this._dokumenGuruCache !== undefined) {
                            this._loadDokumenGuru();
                        } else {
                            this._loadDokumenAdmin();
                        }
                    } else {
                        this.toast('Gagal', res.message, 'error');
                    }
                });
            }
        });
    },

    // ==========================================
    // MASTER JENIS PERANGKAT (CRUD MODAL)
    // ==========================================
    openManageJenisDokumenModal() {
        const modalHtml = `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin-bottom:20px">
                <div style="font-size:13px;font-weight:700;color:var(--acad-text,#1e293b);margin-bottom:10px" id="lblFormJenis">
                    ➕ Tambah Jenis Perangkat Baru
                </div>
                <input type="hidden" id="f_jenisId" value="0">
                <div style="display:grid;grid-template-columns:1fr 1.5fr auto;gap:10px;align-items:center">
                    <input type="text" class="form-input-acad" id="f_jenisNama" placeholder="Nama Jenis (contoh: Modul P5)" style="padding:8px 12px;font-size:13px">
                    <input type="text" class="form-input-acad" id="f_jenisDesc" placeholder="Keterangan (contoh: Projek Penguatan Profil Pelajar Pancasila)" style="padding:8px 12px;font-size:13px">
                    <div style="display:flex;gap:6px">
                        <button type="button" class="btn-acad btn-acad-primary" id="btnSaveJenis" onclick="Curriculum.submitSaveJenisDokumen()" style="padding:8px 16px;font-size:13px;white-space:nowrap">
                            💾 Simpan
                        </button>
                        <button type="button" class="btn-acad btn-acad-outline" id="btnCancelEditJenis" onclick="Curriculum.resetJenisDokumenForm()" style="display:none;padding:8px 12px;font-size:13px">
                            Batal
                        </button>
                    </div>
                </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <div style="font-size:13px;font-weight:700;color:var(--acad-text,#1e293b)">
                    📋 Daftar Jenis Perangkat Tersedia
                </div>
                <div id="jenisCountBadge" style="font-size:12px;color:var(--text-muted,#64748b)"></div>
            </div>
            <div id="jenisDokumenTableWrapper" style="max-height:300px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px">
                <div style="text-align:center;padding:30px;color:#94a3b8"><div class="spinner" style="margin:0 auto 8px"></div> Memuat daftar...</div>
            </div>
        `;

        EModal.form({
            title: 'Kelola Jenis Perangkat Pembelajaran',
            form: modalHtml,
            size: 'lg',
            confirmText: 'Tutup',
            cancelText: '',
            onOpen: () => {
                $('.emodal-card .emodal-footer .btn-ghost').hide();
                this._loadJenisDokumenList();
                $('#f_jenisNama, #f_jenisDesc').off('keydown').on('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.submitSaveJenisDokumen();
                    }
                });
            },
            onConfirm: () => {
                EModal.closeAll();
                return false;
            }
        });
    },

    _loadJenisDokumenList() {
        this.api('documents.php?action=list_types').done(res => {
            if (!res.success) {
                $('#jenisDokumenTableWrapper').html('<div style="text-align:center;padding:24px;color:#dc2626">Gagal memuat jenis perangkat.</div>');
                return;
            }
            const types = res.data || [];
            $('#jenisCountBadge').text(`${types.length} jenis terdaftar`);

            if (types.length === 0) {
                $('#jenisDokumenTableWrapper').html('<div style="text-align:center;padding:24px;color:#94a3b8">Belum ada jenis perangkat. Silakan tambahkan di atas.</div>');
                return;
            }

            const rows = types.map((t, idx) => {
                const safeNama = (t.nama_tipe || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                const safeDesc = (t.deskripsi || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
                return `
                    <tr style="border-bottom:1px solid #f1f5f9">
                        <td style="padding:10px 14px;font-size:13px;color:#64748b;width:40px">${idx + 1}</td>
                        <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#1e293b">${this.escapeHtml(t.nama_tipe)}</td>
                        <td style="padding:10px 14px;font-size:13px;color:#64748b">${this.escapeHtml(t.deskripsi || '-')}</td>
                        <td style="padding:10px 14px;text-align:right;width:140px;white-space:nowrap">
                            <button type="button" class="btn-acad btn-acad-sm btn-acad-outline" onclick="Curriculum.editJenisDokumen(${t.id}, '${safeNama}', '${safeDesc}')" style="padding:4px 10px;font-size:12px;margin-right:4px">
                                ✏️ Edit
                            </button>
                            <button type="button" class="btn-acad btn-acad-sm" onclick="Curriculum.deleteJenisDokumen(${t.id}, '${safeNama}')" style="padding:4px 10px;font-size:12px;background:#fee2e2;color:#dc2626;border:none">
                                🗑️ Hapus
                            </button>
                        </td>
                    </tr>
                `;
            }).join('');

            $('#jenisDokumenTableWrapper').html(`
                <table style="width:100%;border-collapse:collapse">
                    <thead>
                        <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;text-align:left">
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;width:40px">NO</th>
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b">NAMA JENIS PERANGKAT</th>
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b">DESKRIPSI / KETERANGAN</th>
                            <th style="padding:10px 14px;font-size:12px;font-weight:600;color:#64748b;text-align:right;width:140px">AKSI</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            `);
        }).fail(() => {
            $('#jenisDokumenTableWrapper').html('<div style="text-align:center;padding:24px;color:#dc2626">Terjadi kesalahan saat memuat data.</div>');
        });
    },

    editJenisDokumen(id, nama, desc) {
        $('#f_jenisId').val(id);
        $('#f_jenisNama').val(nama).focus();
        $('#f_jenisDesc').val(desc);
        $('#lblFormJenis').html(`✏️ Edit Jenis Perangkat: <strong>${this.escapeHtml(nama)}</strong>`);
        $('#btnSaveJenis').text('💾 Update');
        $('#btnCancelEditJenis').show();
    },

    resetJenisDokumenForm() {
        $('#f_jenisId').val('0');
        $('#f_jenisNama').val('');
        $('#f_jenisDesc').val('');
        $('#lblFormJenis').html('➕ Tambah Jenis Perangkat Baru');
        $('#btnSaveJenis').text('💾 Simpan');
        $('#btnCancelEditJenis').hide();
    },

    submitSaveJenisDokumen() {
        const id = parseInt($('#f_jenisId').val()) || 0;
        const nama_tipe = $('#f_jenisNama').val().trim();
        const deskripsi = $('#f_jenisDesc').val().trim();

        if (!nama_tipe) {
            this.toast('Gagal', 'Nama jenis perangkat wajib diisi!', 'error');
            $('#f_jenisNama').focus();
            return;
        }

        const $btn = $('#btnSaveJenis');
        const origText = id > 0 ? '💾 Update' : '💾 Simpan';
        $btn.prop('disabled', true).text('Menyimpan...');

        this.api('documents.php?action=save_type', {
            method: 'POST',
            data: { id, nama_tipe, deskripsi }
        }).done(res => {
            if (res && res.success) {
                this.toast('Berhasil', res.message || 'Jenis perangkat tersimpan', 'success');
                this.resetJenisDokumenForm();
                this._loadJenisDokumenList();
                this._populateDokumenTypeFilter('#dokFilterTipe');
                this._populateDokumenTypeFilter('#dokGuruFilterTipe');
            } else {
                this.toast('Gagal', (res && res.message) || 'Gagal menyimpan jenis perangkat', 'error');
            }
        }).fail(xhr => {
            let msg = 'Terjadi kesalahan saat menyimpan';
            try {
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    msg = xhr.responseJSON.message;
                } else if (xhr.responseText) {
                    const parsed = JSON.parse(xhr.responseText);
                    if (parsed && parsed.message) msg = parsed.message;
                }
            } catch(e) {}
            this.toast('Gagal', msg, 'error');
        }).always(() => {
            $btn.prop('disabled', false).text(origText);
        });
    },

    deleteJenisDokumen(id, nama) {
        EModal.confirm({
            title: 'Hapus Jenis Perangkat',
            message: `Apakah Anda yakin ingin menghapus jenis perangkat <strong>${this.escapeHtml(nama)}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('documents.php?action=delete_type', {
                    method: 'POST',
                    data: { id }
                }).done(res => {
                    if (res && res.success) {
                        this.toast('Berhasil', res.message || 'Jenis perangkat dihapus', 'success');
                        this.resetJenisDokumenForm();
                        this._loadJenisDokumenList();
                        this._populateDokumenTypeFilter('#dokFilterTipe');
                        this._populateDokumenTypeFilter('#dokGuruFilterTipe');
                    } else {
                        this.toast('Gagal', (res && res.message) || 'Gagal menghapus jenis perangkat', 'error');
                    }
                }).fail(xhr => {
                    let msg = 'Gagal menghapus jenis perangkat';
                    try {
                        if (xhr.responseJSON && xhr.responseJSON.message) msg = xhr.responseJSON.message;
                    } catch(e) {}
                    this.toast('Gagal', msg, 'error');
                });
            }
        });
    },

    // ==================== HARI LIBUR (KLIK 1 PER SATU VIA KALENDER) ====================
    showHariLiburModal() {
        const now = new Date();
        this._holidayCalYear = now.getFullYear();
        this._holidayCalMonth = now.getMonth();
        if (!this._selectedHolidayDates) this._selectedHolidayDates = new Set();
        this._selectedHolidayDates.clear();
        this._existingHolidaysList = [];
        this._existingHolidaysMap = {};

        EModal.form({
            title: '🏖️ Pengaturan Hari Libur (Non-Efektif)',
            size: 'lg',
            confirmText: 'Tutup',
            cancelText: '',
            form: `
                <style>
                    .holiday-modal-container {
                        display: grid;
                        grid-template-columns: 360px 1fr;
                        gap: 18px;
                        align-items: start;
                    }
                    @media (max-width: 820px) {
                        .holiday-modal-container {
                            grid-template-columns: 1fr;
                        }
                    }
                    .holiday-cal-wrap {
                        background: #FFFFFF;
                        border: 1px solid #E2E8F0;
                        border-radius: 12px;
                        padding: 14px;
                        box-shadow: 0 1px 4px rgba(0,0,0,0.03);
                    }
                    .holiday-cal-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        margin-bottom: 10px;
                        flex-wrap: wrap;
                        gap: 6px;
                    }
                    .holiday-cal-grid-head {
                        display: grid;
                        grid-template-columns: repeat(7, 1fr);
                        text-align: center;
                        font-weight: 700;
                        font-size: 0.75rem;
                        color: #64748B;
                        padding-bottom: 6px;
                        margin-bottom: 6px;
                        border-bottom: 1px solid #F1F5F9;
                    }
                    .holiday-cal-grid-days {
                        display: grid;
                        grid-template-columns: repeat(7, 1fr);
                        gap: 5px;
                    }
                    .holiday-day-cell {
                        height: 42px;
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        border-radius: 8px;
                        font-size: 0.88rem;
                        font-weight: 600;
                        color: #334155;
                        background: #F8FAFC;
                        border: 1px solid #E2E8F0;
                        cursor: pointer;
                        transition: all 0.15s ease-in-out;
                        position: relative;
                        user-select: none;
                        padding: 2px 0;
                    }
                    .holiday-day-cell:hover:not(.other-month) {
                        background: #F3E8FF;
                        border-color: #C4B5FD;
                        color: #6D28D9;
                        transform: translateY(-1px);
                    }
                    .holiday-day-cell.other-month {
                        opacity: 0.35;
                        background: #F8FAFC;
                    }
                    .holiday-day-cell.is-sunday {
                        color: #DC2626;
                    }
                    .holiday-day-cell.is-saturday {
                        color: #D97706;
                    }
                    .holiday-day-cell.is-today::before {
                        content: '';
                        position: absolute;
                        top: 3px;
                        left: 3px;
                        width: 5px;
                        height: 5px;
                        background: #3B82F6;
                        border-radius: 50%;
                    }
                    .holiday-day-cell.is-saved-holiday {
                        background: #FEF2F2 !important;
                        border-color: #FECACA !important;
                        color: #B91C1C !important;
                    }
                    .holiday-day-cell .holiday-indicator {
                        display: block;
                        font-size: 0.6rem;
                        font-weight: 700;
                        line-height: 1;
                        margin-top: 1px;
                    }
                    .holiday-day-cell.is-saved-holiday .holiday-indicator {
                        color: #DC2626;
                    }
                    .holiday-day-cell.is-selected {
                        background: #7C3AED !important;
                        border-color: #6D28D9 !important;
                        color: #FFFFFF !important;
                        box-shadow: 0 2px 6px rgba(124, 58, 237, 0.3);
                        transform: scale(1.02);
                    }
                    .holiday-day-cell.is-selected .holiday-indicator {
                        color: #DDD6FE !important;
                    }
                    .holiday-chip {
                        display: inline-flex;
                        align-items: center;
                        gap: 5px;
                        background: #EDE9FE;
                        color: #6D28D9;
                        border: 1px solid #DDD6FE;
                        border-radius: 20px;
                        padding: 3px 8px;
                        font-size: 0.75rem;
                        font-weight: 600;
                        transition: all 0.15s ease;
                    }
                    .holiday-chip button {
                        background: none;
                        border: none;
                        padding: 0;
                        cursor: pointer;
                        color: #6D28D9;
                        font-weight: 700;
                        font-size: 0.8rem;
                        line-height: 1;
                        display: flex;
                        align-items: center;
                    }
                    .holiday-chip button:hover {
                        color: #DC2626;
                    }
                    .btn-tag-shortcut {
                        background: #F1F5F9;
                        border: 1px solid #CBD5E1;
                        border-radius: 12px;
                        padding: 3px 8px;
                        font-size: 0.72rem;
                        color: #475569;
                        cursor: pointer;
                        transition: all 0.15s;
                    }
                    .btn-tag-shortcut:hover {
                        background: #E2E8F0;
                        color: #1E293B;
                        border-color: #94A3B8;
                    }
                </style>

                <div class="holiday-modal-container">
                    <!-- KOLOM KIRI: KALENDER -->
                    <div>
                        <!-- Panduan Singkat -->
                        <div style="background:#EFF6FF; border:1px solid #BFDBFE; border-radius:10px; padding:8px 12px; margin-bottom:12px; font-size:0.8rem; color:#1E40AF; display:flex; align-items:center; gap:8px;">
                            <span style="font-size:1.1rem; line-height:1;">💡</span>
                            <span><strong>Pilih Tanggal:</strong> Klik tanggal di kalender (bisa banyak sekaligus). Klik lagi untuk membatalkan.</span>
                        </div>

                        <!-- Calendar Card -->
                        <div class="holiday-cal-wrap">
                            <div class="holiday-cal-header">
                                <div style="display:flex; align-items:center; gap:6px;">
                                    <button type="button" class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.navHolidayCal(-1)" style="padding:4px 8px; font-weight:700;">◀</button>
                                    <h4 id="lblHolidayCalMonth" style="margin:0; font-size:1rem; font-weight:700; color:#1E293B; min-width:130px; text-align:center;">Maret 2026</h4>
                                    <button type="button" class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.navHolidayCal(1)" style="padding:4px 8px; font-weight:700;">▶</button>
                                    <button type="button" class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.jumpHolidayCalToday()" style="padding:3px 8px; font-size:0.72rem;">Hari Ini</button>
                                </div>
                                <div style="display:flex; align-items:center; gap:8px; font-size:0.72rem; color:#64748B;">
                                    <span style="display:inline-flex; align-items:center; gap:4px;">
                                        <span style="width:10px; height:10px; border-radius:3px; background:#7C3AED; display:inline-block;"></span> Dipilih
                                    </span>
                                    <span style="display:inline-flex; align-items:center; gap:4px;">
                                        <span style="width:10px; height:10px; border-radius:3px; background:#FEE2E2; border:1px solid #FCA5A5; display:inline-block;"></span> Sudah Libur
                                    </span>
                                </div>
                            </div>

                            <div class="holiday-cal-grid-head">
                                <div style="color:#EF4444;">Min</div>
                                <div>Sen</div>
                                <div>Sel</div>
                                <div>Rab</div>
                                <div>Kam</div>
                                <div>Jum</div>
                                <div style="color:#D97706;">Sab</div>
                            </div>

                            <div id="gridHolidayDays" class="holiday-cal-grid-days">
                                <!-- Rendered by _renderHolidayCalendarGrid -->
                            </div>
                        </div>
                    </div>

                    <!-- KOLOM KANAN: FORM & DAFTAR HARI LIBUR -->
                    <div>
                        <!-- Selected Dates & Form Box -->
                        <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:12px; margin-bottom:14px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                                <div style="font-weight:600; font-size:0.85rem; color:#1E293B; display:flex; align-items:center; gap:6px;">
                                    <span>📌 Tanggal Dipilih:</span>
                                    <span id="badgeSelectedCount" style="background:#7C3AED; color:white; border-radius:12px; padding:1px 7px; font-size:0.72rem; font-weight:700;">0 tanggal</span>
                                </div>
                                <button type="button" class="btn-acad btn-acad-outline btn-acad-sm" onclick="Curriculum.clearSelectedHolidayDates()" id="btnClearSelectedDates" style="display:none; padding:2px 8px; font-size:0.72rem; color:#EF4444; border-color:#FCA5A5;">
                                    Reset Pilihan
                                </button>
                            </div>

                            <div id="containerSelectedChips" style="display:flex; flex-wrap:wrap; gap:5px; min-height:28px; align-items:center; margin-bottom:10px; max-height:80px; overflow-y:auto;">
                                <span style="font-size:0.75rem; color:#94A3B8; font-style:italic;">💡 Klik tanggal pada kalender untuk menandai hari libur.</span>
                            </div>

                            <div style="padding-top:10px; border-top:1px dashed #CBD5E1;">
                                <div class="form-group" style="margin-bottom:8px;">
                                    <label style="font-weight:600; font-size:0.8rem; color:#334155;">Keterangan Hari Libur <span style="color:#EF4444;">*</span></label>
                                    <input type="text" id="fKetLibur" class="form-input" placeholder="Misal: Libur Nasional / Cuti Bersama" style="width:100%; font-size:0.85rem; padding:7px 10px;">
                                </div>

                                <div style="display:flex; flex-wrap:wrap; gap:4px; margin-bottom:10px; align-items:center;">
                                    <span style="font-size:0.72rem; color:#64748B;">Pilihan Cepat:</span>
                                    <button type="button" class="btn-tag-shortcut" onclick="Curriculum.setKetLiburQuick('Libur Nasional')">Libur Nasional</button>
                                    <button type="button" class="btn-tag-shortcut" onclick="Curriculum.setKetLiburQuick('Cuti Bersama')">Cuti Bersama</button>
                                    <button type="button" class="btn-tag-shortcut" onclick="Curriculum.setKetLiburQuick('Libur Semester')">Libur Semester</button>
                                    <button type="button" class="btn-tag-shortcut" onclick="Curriculum.setKetLiburQuick('Awal Ramadhan')">Awal Ramadhan</button>
                                    <button type="button" class="btn-tag-shortcut" onclick="Curriculum.setKetLiburQuick('Hari Raya Idul Fitri')">Idul Fitri</button>
                                    <button type="button" class="btn-tag-shortcut" onclick="Curriculum.setKetLiburQuick('Kegiatan Sekolah')">Kegiatan Sekolah</button>
                                </div>

                                <button type="button" class="btn-acad btn-acad-primary" id="btnSimpanLibur" onclick="Curriculum.saveHariLibur()" style="width:100%; padding:8px 12px; font-weight:600; font-size:0.88rem;">
                                    ➕ Simpan Hari Libur Terpilih
                                </button>
                            </div>
                        </div>

                        <!-- Table of Saved Holidays -->
                        <div>
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                                <h4 style="margin:0; font-size:0.88rem; font-weight:700; color:#1E293B;">📋 Daftar Hari Libur Terdaftar</h4>
                                <span id="totalHariLiburCount" style="font-size:0.75rem; color:#64748B; background:#F1F5F9; padding:2px 7px; border-radius:10px;">0 hari</span>
                            </div>
                            <div class="table-responsive" style="max-height:220px; overflow-y:auto; border:1px solid #E2E8F0; border-radius:8px;">
                                <table class="data-table" id="tableHariLibur" style="margin-bottom:0; font-size:0.82rem;">
                                    <thead>
                                        <tr>
                                            <th width="35" class="text-center">No</th>
                                            <th>Hari & Tanggal</th>
                                            <th>Keterangan</th>
                                            <th width="50" class="text-center">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr><td colspan="4" class="text-center" style="padding:16px;">Memuat data...</td></tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            `,
            onOpen: () => {
                this.loadHariLiburList();
                this._renderHolidayCalendarGrid();
                this._renderSelectedHolidayChips();
            },
            onConfirm: () => {
                return true;
            }
        });
    },

    _formatDateKey(y, m, d) {
        const mm = String(m + 1).padStart(2, '0');
        const dd = String(d).padStart(2, '0');
        return `${y}-${mm}-${dd}`;
    },

    _formatDateIndo(dateStr) {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length !== 3) return dateStr;
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10) - 1;
        const d = parseInt(parts[2], 10);
        const dt = new Date(y, m, d);
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${days[dt.getDay()]}, ${d} ${months[m]} ${y}`;
    },

    navHolidayCal(delta) {
        this._holidayCalMonth += delta;
        if (this._holidayCalMonth < 0) {
            this._holidayCalMonth = 11;
            this._holidayCalYear--;
        } else if (this._holidayCalMonth > 11) {
            this._holidayCalMonth = 0;
            this._holidayCalYear++;
        }
        this._renderHolidayCalendarGrid();
    },

    jumpHolidayCalToday() {
        const now = new Date();
        this._holidayCalYear = now.getFullYear();
        this._holidayCalMonth = now.getMonth();
        this._renderHolidayCalendarGrid();
    },

    toggleHolidayDate(dateKey) {
        if (!this._selectedHolidayDates) this._selectedHolidayDates = new Set();
        if (this._selectedHolidayDates.has(dateKey)) {
            this._selectedHolidayDates.delete(dateKey);
        } else {
            this._selectedHolidayDates.add(dateKey);
            if (this._existingHolidaysMap && this._existingHolidaysMap[dateKey]) {
                const cur = $('#fKetLibur').val().trim();
                if (!cur) {
                    $('#fKetLibur').val(this._existingHolidaysMap[dateKey].keterangan);
                }
            }
        }
        this._renderHolidayCalendarGrid();
        this._renderSelectedHolidayChips();
    },

    removeHolidayDate(dateKey) {
        if (this._selectedHolidayDates) {
            this._selectedHolidayDates.delete(dateKey);
        }
        this._renderHolidayCalendarGrid();
        this._renderSelectedHolidayChips();
    },

    clearSelectedHolidayDates() {
        if (this._selectedHolidayDates) {
            this._selectedHolidayDates.clear();
        }
        this._renderHolidayCalendarGrid();
        this._renderSelectedHolidayChips();
    },

    setKetLiburQuick(text) {
        $('#fKetLibur').val(text).focus();
    },

    _renderHolidayCalendarGrid() {
        const monthNames = [
            'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
        ];
        const year = this._holidayCalYear || (new Date()).getFullYear();
        const month = (this._holidayCalMonth !== undefined) ? this._holidayCalMonth : (new Date()).getMonth();

        $('#lblHolidayCalMonth').text(`${monthNames[month]} ${year}`);

        const todayObj = new Date();
        const todayStr = this._formatDateKey(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate());

        const firstDayIndex = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const prevMonthDays = new Date(year, month, 0).getDate();

        let cellsHtml = '';

        // Previous month days
        for (let i = firstDayIndex - 1; i >= 0; i--) {
            const d = prevMonthDays - i;
            const prevYear = (month === 0) ? year - 1 : year;
            const prevMonth = (month === 0) ? 11 : month - 1;
            const dateKey = this._formatDateKey(prevYear, prevMonth, d);
            const isSelected = this._selectedHolidayDates && this._selectedHolidayDates.has(dateKey);
            const isSaved = this._existingHolidaysMap && this._existingHolidaysMap[dateKey];

            cellsHtml += `
                <div class="holiday-day-cell other-month ${isSelected ? 'is-selected' : ''} ${isSaved ? 'is-saved-holiday' : ''}" 
                     onclick="Curriculum.toggleHolidayDate('${dateKey}')" 
                     title="${isSaved ? `Libur: ${this.escapeHtml(isSaved.keterangan)}` : dateKey}">
                    <span>${d}</span>
                    ${isSaved ? `<span class="holiday-indicator">${isSelected ? '✓' : 'Libur'}</span>` : (isSelected ? '<span class="holiday-indicator">✓</span>' : '')}
                </div>
            `;
        }

        // Current month days
        for (let d = 1; d <= daysInMonth; d++) {
            const dateKey = this._formatDateKey(year, month, d);
            const dayOfWeek = new Date(year, month, d).getDay();
            const isSunday = (dayOfWeek === 0);
            const isSaturday = (dayOfWeek === 6);
            const isToday = (dateKey === todayStr);
            const isSelected = this._selectedHolidayDates && this._selectedHolidayDates.has(dateKey);
            const isSaved = this._existingHolidaysMap && this._existingHolidaysMap[dateKey];

            let cellClasses = ['holiday-day-cell'];
            if (isSunday) cellClasses.push('is-sunday');
            if (isSaturday) cellClasses.push('is-saturday');
            if (isToday) cellClasses.push('is-today');
            if (isSaved) cellClasses.push('is-saved-holiday');
            if (isSelected) cellClasses.push('is-selected');

            const tooltip = isSaved ? `Sudah Libur: ${this.escapeHtml(isSaved.keterangan)}` : `${dateKey} (Klik untuk pilih)`;

            cellsHtml += `
                <div class="${cellClasses.join(' ')}" 
                     onclick="Curriculum.toggleHolidayDate('${dateKey}')" 
                     title="${tooltip}">
                    <span>${d}</span>
                    ${isSelected ? '<span class="holiday-indicator">✓</span>' : (isSaved ? '<span class="holiday-indicator">Libur</span>' : '')}
                </div>
            `;
        }

        // Next month days to complete 7-column grid
        const totalCellsSoFar = firstDayIndex + daysInMonth;
        const remainingCells = (totalCellsSoFar % 7 === 0) ? 0 : 7 - (totalCellsSoFar % 7);
        for (let nextD = 1; nextD <= remainingCells; nextD++) {
            const nextYear = (month === 11) ? year + 1 : year;
            const nextMonth = (month === 11) ? 0 : month + 1;
            const dateKey = this._formatDateKey(nextYear, nextMonth, nextD);
            const isSelected = this._selectedHolidayDates && this._selectedHolidayDates.has(dateKey);
            const isSaved = this._existingHolidaysMap && this._existingHolidaysMap[dateKey];

            cellsHtml += `
                <div class="holiday-day-cell other-month ${isSelected ? 'is-selected' : ''} ${isSaved ? 'is-saved-holiday' : ''}" 
                     onclick="Curriculum.toggleHolidayDate('${dateKey}')" 
                     title="${isSaved ? `Libur: ${this.escapeHtml(isSaved.keterangan)}` : dateKey}">
                    <span>${nextD}</span>
                    ${isSaved ? `<span class="holiday-indicator">${isSelected ? '✓' : 'Libur'}</span>` : (isSelected ? '<span class="holiday-indicator">✓</span>' : '')}
                </div>
            `;
        }

        $('#gridHolidayDays').html(cellsHtml);
    },

    _renderSelectedHolidayChips() {
        const dates = Array.from(this._selectedHolidayDates || []).sort();
        const count = dates.length;
        $('#badgeSelectedCount').text(`${count} tanggal`);

        if (count > 0) {
            $('#btnClearSelectedDates').show();
            let chipsHtml = '';
            dates.forEach(d => {
                const label = this._formatDateIndo(d);
                chipsHtml += `
                    <div class="holiday-chip">
                        <span>${label}</span>
                        <button type="button" onclick="Curriculum.removeHolidayDate('${d}')" title="Hapus dari pilihan">✕</button>
                    </div>
                `;
            });
            $('#containerSelectedChips').html(chipsHtml);
            $('#btnSimpanLibur').html(`<span>➕ Simpan ${count} Hari Libur Terpilih</span>`);
        } else {
            $('#btnClearSelectedDates').hide();
            $('#containerSelectedChips').html('<span style="font-size:0.8rem; color:#94A3B8; font-style:italic;">💡 Klik tanggal satu per satu pada kalender di atas untuk menandai hari libur.</span>');
            $('#btnSimpanLibur').html('<span>➕ Simpan Hari Libur Terpilih</span>');
        }
    },

    loadHariLiburList() {
        this.api('hari_libur.php?action=list').done(res => {
            if (!res.success) return;
            const data = res.data || [];
            this._existingHolidaysList = data;
            this._existingHolidaysMap = {};
            data.forEach(item => {
                this._existingHolidaysMap[item.tanggal] = {
                    id: item.id,
                    keterangan: item.keterangan
                };
            });

            this._renderHolidayCalendarGrid();

            let html = '';
            if (data.length === 0) {
                html = '<tr><td colspan="4" class="text-center" style="padding:20px; color:#64748B;">Belum ada data hari libur yang tersimpan.</td></tr>';
            } else {
                data.forEach((item, idx) => {
                    const tglIndo = this._formatDateIndo(item.tanggal);
                    html += `
                        <tr>
                            <td class="text-center" style="color:#64748B; font-size:0.85rem;">${idx + 1}</td>
                            <td style="font-weight:600; color:#1E293B;">
                                <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#EF4444; margin-right:6px;"></span>
                                ${tglIndo}
                            </td>
                            <td style="color:#475569;">${this.escapeHtml(item.keterangan)}</td>
                            <td class="text-center">
                                <button class="sch-btn-icon danger" onclick="Curriculum.deleteHariLibur(${item.id}, '${item.tanggal}')" title="Hapus hari libur ini">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px; height:16px;">
                                        <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
                                    </svg>
                                </button>
                            </td>
                        </tr>
                    `;
                });
            }
            $('#tableHariLibur tbody').html(html);
            $('#totalHariLiburCount').text(`${data.length} hari`);
        });
    },

    saveHariLibur() {
        const dates = Array.from(this._selectedHolidayDates || []);
        const keterangan = $('#fKetLibur').val().trim();

        if (dates.length === 0) {
            EModal.toast({
                type: 'warning', 
                title: 'Pilih Tanggal', 
                message: 'Silakan klik minimal satu tanggal pada kalender di atas.'
            });
            return;
        }

        if (!keterangan) {
            EModal.toast({
                type: 'warning', 
                title: 'Keterangan Kosong', 
                message: 'Harap masukkan keterangan untuk hari libur ini.'
            });
            $('#fKetLibur').focus();
            return;
        }

        const $btn = $('#btnSimpanLibur');
        $btn.prop('disabled', true).html('<span>⏳ Menyimpan...</span>');

        this.api('hari_libur.php?action=save', {
            method: 'POST',
            data: { dates, keterangan }
        }).done(res => {
            EModal.toast({type: 'success', title: 'Berhasil', message: res.message || 'Hari libur berhasil disimpan.'});
            if (this._selectedHolidayDates) this._selectedHolidayDates.clear();
            $('#fKetLibur').val('');
            this._renderSelectedHolidayChips();
            this.loadHariLiburList();
            this._reloadActiveAbsensiUI();
        }).fail(xhr => {
            let msg = 'Gagal menyimpan hari libur.';
            try {
                if (xhr.responseJSON && xhr.responseJSON.message) msg = xhr.responseJSON.message;
            } catch(e) {}
            EModal.toast({type: 'error', title: 'Gagal', message: msg});
        }).always(() => {
            $btn.prop('disabled', false).html(`<span>➕ Simpan Hari Libur Terpilih</span>`);
        });
    },

    deleteHariLibur(id, tanggal) {
        const tglInfo = tanggal ? `pada tanggal <strong>${this._formatDateIndo(tanggal)}</strong>` : '';
        EModal.confirm({
            title: 'Hapus Hari Libur',
            message: `Yakin ingin menghapus hari libur ${tglInfo}?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('hari_libur.php?action=delete', {
                    method: 'POST',
                    data: { id: id }
                }).done(res => {
                    EModal.toast({type: 'success', title: 'Berhasil', message: res.message || 'Hari libur berhasil dihapus.'});
                    if (tanggal && this._selectedHolidayDates) {
                        this._selectedHolidayDates.delete(tanggal);
                    }
                    this.loadHariLiburList();
                    this._renderSelectedHolidayChips();
                    this._reloadActiveAbsensiUI();
                });
            }
        });
    },

    _reloadActiveAbsensiUI() {
        if ($('#absensiTanggal').length && typeof this.loadAbsensiTable === 'function') {
            this.loadAbsensiTable();
            if ($('#absensiTabRekap').is(':visible') && typeof this.loadAbsensiRekapTable === 'function') {
                this.loadAbsensiRekapTable();
            }
        }
        if ($('#absensiGuruTanggal').length && typeof this.loadAbsensiGuruTable === 'function') {
            this.loadAbsensiGuruTable();
            if ($('#absensiGuruTabRekap').is(':visible') && typeof this.loadAbsensiGuruRekapTable === 'function') {
                this.loadAbsensiGuruRekapTable();
            }
        }
    },

    // ==================== EKSKUR / PENGEMBANGAN DIRI ====================
    _ekskurState: {
        tab: 'master',
        items: [],
        meta: { teachers: [], referensi: [] },
        canEdit: true,
        selectedRekapId: 0,
        rekapData: null,
        search: ''
    },

    renderEkskur($container) {
        this._ekskurState.tab = this._ekskurState.tab || 'master';
        $container.html(`
            <div class="acad-card" style="margin-bottom:16px;">
                <div class="acad-card-body ekskur-toolbar-wrap" style="padding:14px 18px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm ${this._ekskurState.tab === 'master' ? 'btn-primary' : 'btn-ghost'}" id="ekskurTabMasterBtn" onclick="Curriculum.switchEkskurTab('master')">
                            ⭐ Ekskur / Pengembangan Diri
                        </button>
                        <button type="button" class="btn btn-sm ${this._ekskurState.tab === 'rekap' ? 'btn-primary' : 'btn-ghost'}" id="ekskurTabRekapBtn" onclick="Curriculum.switchEkskurTab('rekap')">
                            📊 Rekapitulasi Kegiatan Ekskur
                        </button>
                        <button type="button" class="btn btn-sm ${this._ekskurState.tab === 'nilai' ? 'btn-primary' : 'btn-ghost'}" id="ekskurTabNilaiBtn" onclick="Curriculum.switchEkskurTab('nilai')">
                            🏆 Nilai Semester Ekskur
                        </button>
                    </div>
                    <div id="ekskurTopActions" style="display:flex; gap:8px; flex-wrap:wrap;"></div>
                </div>
            </div>
            <div id="ekskurBody">
                <div class="acad-card"><div class="acad-card-body"><div class="skeleton" style="height:220px;border-radius:10px;"></div></div></div>
            </div>
        `);

        $.when(
            this.api('ekskur.php?action=meta'),
            this.api('ekskur.php?action=list')
        ).done((metaRes, listRes) => {
            const mData = metaRes[0] && metaRes[0].success ? metaRes[0].data : { teachers: [], referensi: [] };
            const lData = listRes[0] && listRes[0].success ? listRes[0].data : { items: [], can_edit: true };
            this._ekskurState.meta = mData;
            this._ekskurState.items = lData.items || [];
            this._ekskurState.canEdit = lData.can_edit !== false;
            this._ekskurState.scope = lData.scope || 'all';
            this._ekskurState.homeroomClasses = Array.isArray(lData.homeroom_classes) ? lData.homeroom_classes : [];
            if (!this._ekskurState.selectedRekapId && this._ekskurState.items.length > 0) {
                this._ekskurState.selectedRekapId = this._ekskurState.items[0].id;
            }
            this._renderEkskurCurrentTab();
        }).fail(() => {
            $('#ekskurBody').html('<div class="acad-card"><div class="acad-card-body" style="color:#ef4444;text-align:center;padding:30px;">Gagal memuat data Ekskur.</div></div>');
        });
    },

    switchEkskurTab(tab) {
        this._ekskurState.tab = tab;
        $('#ekskurTabMasterBtn').toggleClass('btn-primary', tab === 'master').toggleClass('btn-ghost', tab !== 'master');
        $('#ekskurTabRekapBtn').toggleClass('btn-primary', tab === 'rekap').toggleClass('btn-ghost', tab !== 'rekap');
        $('#ekskurTabNilaiBtn').toggleClass('btn-primary', tab === 'nilai').toggleClass('btn-ghost', tab !== 'nilai');
        this._renderEkskurCurrentTab();
    },

    _reloadEkskurData(thenTab = null) {
        $.when(
            this.api('ekskur.php?action=meta'),
            this.api('ekskur.php?action=list')
        ).done((metaRes, listRes) => {
            if (metaRes[0] && metaRes[0].success) this._ekskurState.meta = metaRes[0].data;
            if (listRes[0] && listRes[0].success) {
                this._ekskurState.items = listRes[0].data.items || [];
                this._ekskurState.canEdit = listRes[0].data.can_edit !== false;
                this._ekskurState.scope = listRes[0].data.scope || 'all';
                this._ekskurState.homeroomClasses = Array.isArray(listRes[0].data.homeroom_classes) ? listRes[0].data.homeroom_classes : [];
            }
            if (thenTab) this._ekskurState.tab = thenTab;
            this._renderEkskurCurrentTab();
        });
    },

    _renderEkskurCurrentTab() {
        const st = this._ekskurState;
        const canEdit = st.canEdit && (!window.ModuleRBAC || ModuleRBAC.canEdit('ekskur'));
        if (st.tab === 'master') {
            $('#ekskurTopActions').html(canEdit ? `
                <button type="button" class="btn btn-sm btn-ghost" onclick="Curriculum.showQuickAddEkskurRef()">+ Referensi Ekskur</button>
                <button type="button" class="btn btn-sm btn-primary" onclick="Curriculum.showEkskurForm()">+ Tambah Ekskur</button>
            ` : '');
            this._renderEkskurMasterView(canEdit);
        } else if (st.tab === 'nilai') {
            $('#ekskurTopActions').html('');
            this._renderEkskurNilaiShell(canEdit);
        } else {
            $('#ekskurTopActions').html('');
            this._renderEkskurRekapShell();
        }
    },

    _renderEkskurMasterView(canEdit) {
        const items = this._ekskurState.items || [];
        const isHomeroomScope = this._ekskurState.scope === 'homeroom';
        const homeroomLabel = (this._ekskurState.homeroomClasses || []).join(', ');
        const q = (this._ekskurState.search || '').trim().toLowerCase();
        const filtered = q
            ? items.filter(it => (`${it.nama_ekskur || ''} ${it.pembina_nama || ''} ${it.hari || ''} ${it.lokasi || ''}`).toLowerCase().includes(q))
            : items;

        const totalKuota = items.reduce((a, b) => a + (Number(b.kuota) || 0), 0);
        const totalTerpakai = items.reduce((a, b) => a + (Number(b.terpakai) || 0), 0);
        const totalPending = items.reduce((a, b) => a + (Number(b.pending_count) || 0), 0);

        const rowsHtml = filtered.length ? filtered.map((it, idx) => {
            const totalUsedForBar = isHomeroomScope ? (Number(it.terpakai_total) || Number(it.terpakai) || 0) : (Number(it.terpakai) || 0);
            const pct = it.kuota > 0 ? Math.min(100, Math.round((totalUsedForBar / it.kuota) * 100)) : 0;
            const barColor = pct >= 100 ? '#ef4444' : (pct >= 80 ? '#f59e0b' : '#10b981');
            const jadwalMeta = [it.hari, it.jam, it.lokasi].filter(Boolean).join(' • ');
            return `
                <tr>
                    <td style="text-align:center;width:48px;">${idx + 1}</td>
                    <td>
                        <div style="font-weight:700;color:#0f172a;">${this.escapeHtml(it.nama_ekskur)}</div>
                        ${jadwalMeta || it.tahun_ajaran_label ? `<div style="font-size:0.78rem;color:#64748b;margin-top:2px;">${this.escapeHtml([it.tahun_ajaran_label, jadwalMeta].filter(Boolean).join(' • '))}</div>` : ''}
                    </td>
                    <td>
                        <div style="font-weight:600;color:#1e293b;">${this.escapeHtml(it.pembina_nama || '-')}</div>
                    </td>
                    <td style="min-width:170px;">
                        <div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:4px;">
                            <span>${isHomeroomScope ? `<strong>${it.terpakai}</strong> siswa kelas (${totalUsedForBar}/${it.kuota})` : `<strong>${it.terpakai}</strong> / ${it.kuota} terpakai`}</span>
                            <span style="color:${it.sisa > 0 ? '#059669' : '#dc2626'};font-weight:700;">Sisa ${it.sisa}</span>
                        </div>
                        <div style="height:6px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
                            <div style="height:100%;width:${pct}%;background:${barColor};border-radius:99px;"></div>
                        </div>
                    </td>
                    <td style="text-align:center;">
                        ${it.pending_count > 0
                            ? `<span class="badge badge-warning" style="background:#fef3c7;color:#b45309;font-weight:700;">${it.pending_count} Menunggu</span>`
                            : `<span style="font-size:0.78rem;color:#94a3b8;">0</span>`}
                    </td>
                    <td style="text-align:center;">
                        <span class="badge badge-info" style="font-weight:700;">${it.total_kegiatan} Pertemuan</span>
                    </td>
                    <td style="text-align:center;">
                        <span class="badge ${it.status ? 'badge-success' : 'badge-danger'}">${it.status ? 'Aktif' : 'Nonaktif'}</span>
                    </td>
                    <td style="text-align:right;white-space:nowrap;padding-right:18px;">
                        <div style="display:inline-flex;align-items:center;justify-content:flex-end;gap:6px;">
                            <button type="button" class="btn btn-xs btn-ghost" title="Lihat Rekap" onclick="Curriculum.openEkskurRekap(${it.id})">📊 Rekap</button>
                            ${canEdit ? `
                                <button type="button" class="btn btn-xs btn-ghost" title="Edit" onclick="Curriculum.showEkskurForm(${it.id})">✏️ Edit</button>
                                <button type="button" class="btn btn-xs btn-ghost" style="color:#ef4444;" title="Hapus" onclick="Curriculum.deleteEkskur(${it.id})">🗑️ Hapus</button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('') : `
            <tr>
                <td colspan="8" style="text-align:center;padding:36px 16px;color:#64748b;">
                    ${q ? 'Tidak ada ekskur yang cocok dengan pencarian.' : (isHomeroomScope ? `Belum ada siswa dari kelas wali <strong>${this.escapeHtml(homeroomLabel || '-')}</strong> yang terdaftar pada ekskur.` : 'Belum ada data Ekskur / Pengembangan Diri. Klik <strong>+ Tambah Ekskur</strong> untuk memulai.')}
                </td>
            </tr>
        `;

        const mobileCardsHtml = items.length ? items.map((it, idx) => {
            const totalUsedForBar = Number(it.terpakai_total ?? it.terpakai ?? 0);
            const pct = it.kuota > 0 ? Math.min(100, Math.round((totalUsedForBar / it.kuota) * 100)) : 0;
            const barColor = pct >= 100 ? '#ef4444' : (pct >= 80 ? '#f59e0b' : '#10b981');
            const jadwalMeta = [it.hari, it.jam, it.lokasi].filter(Boolean).join(' • ');
            return `
                <div class="ekskur-m-card">
                    <div class="ekskur-m-top">
                        <div style="min-width:0;flex:1;">
                            <div class="ekskur-m-title">${idx + 1}. ${this.escapeHtml(it.nama_ekskur)}</div>
                            ${jadwalMeta ? `<div class="ekskur-m-meta">${this.escapeHtml(jadwalMeta)}</div>` : ''}
                        </div>
                        <span class="badge ${it.status ? 'badge-success' : 'badge-danger'}" style="flex-shrink:0;">${it.status ? 'Aktif' : 'Nonaktif'}</span>
                    </div>
                    <div class="ekskur-m-pembina">
                        <span style="color:#64748b;">👨‍🏫</span>
                        <span>${this.escapeHtml(it.pembina_nama || '-')}</span>
                    </div>
                    <div>
                        <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:4px;">
                            <span>${isHomeroomScope ? `<strong>${it.terpakai}</strong> siswa kelas (${totalUsedForBar}/${it.kuota})` : `<strong>${it.terpakai}</strong> / ${it.kuota} terpakai`}</span>
                            <span style="color:${it.sisa > 0 ? '#059669' : '#dc2626'};font-weight:700;">Sisa ${it.sisa}</span>
                        </div>
                        <div style="height:6px;background:#e2e8f0;border-radius:99px;overflow:hidden;">
                            <div style="height:100%;width:${pct}%;background:${barColor};border-radius:99px;"></div>
                        </div>
                    </div>
                    <div class="ekskur-m-chips">
                        ${it.pending_count > 0
                            ? `<span class="badge badge-warning" style="background:#fef3c7;color:#b45309;font-weight:700;">⏳ ${it.pending_count} Menunggu</span>`
                            : `<span class="badge" style="background:#f1f5f9;color:#64748b;">0 Menunggu</span>`}
                        <span class="badge badge-info" style="font-weight:700;">📅 ${it.total_kegiatan} Pertemuan</span>
                    </div>
                    <div class="ekskur-m-actions">
                        <button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.openEkskurRekap(${it.id})">📊 Rekap</button>
                        ${canEdit ? `
                            <button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.showEkskurForm(${it.id})">✏️ Edit</button>
                            <button type="button" class="btn btn-xs btn-ghost" style="color:#ef4444;" onclick="Curriculum.deleteEkskur(${it.id})">🗑️ Hapus</button>
                        ` : ''}
                    </div>
                </div>
            `;
        }).join('') : `
            <div style="text-align:center;padding:30px 14px;color:#64748b;font-size:0.86rem;">
                ${q ? 'Tidak ada ekskur yang cocok dengan pencarian.' : (isHomeroomScope ? `Belum ada siswa dari kelas wali <strong>${this.escapeHtml(homeroomLabel || '-')}</strong> yang terdaftar pada ekskur.` : 'Belum ada data Ekskur / Pengembangan Diri. Klik <strong>+ Tambah Ekskur</strong> untuk memulai.')}
            </div>
        `;

        $('#ekskurBody').html(`
            <div class="ekskur-kpi-grid">
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.78rem;color:#64748b;font-weight:600;">${isHomeroomScope ? 'Ekskur Diikuti Kelas' : 'Total Ekskur'}</div>
                    <div style="font-size:1.55rem;font-weight:800;color:#0f172a;margin-top:4px;">${items.length}</div>
                </div>
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.78rem;color:#64748b;font-weight:600;">Total Kuota / Pagu</div>
                    <div style="font-size:1.55rem;font-weight:800;color:#2563eb;margin-top:4px;">${totalKuota}</div>
                </div>
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.78rem;color:#64748b;font-weight:600;">${isHomeroomScope ? `Peserta Kelas ${this.escapeHtml(homeroomLabel)}` : 'Peserta Disetujui'}</div>
                    <div style="font-size:1.55rem;font-weight:800;color:#059669;margin-top:4px;">${totalTerpakai}</div>
                </div>
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.78rem;color:#64748b;font-weight:600;">Menunggu Approval</div>
                    <div style="font-size:1.55rem;font-weight:800;color:#d97706;margin-top:4px;">${totalPending}</div>
                </div>
            </div>

            <div class="acad-card">
                <div class="acad-card-header" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #e2e8f0;">
                    <div style="min-width:0;flex:1 1 240px;">
                        <h3 style="margin:0;font-size:1rem;font-weight:800;color:#0f172a;">Daftar Ekskur / Pengembangan Diri${isHomeroomScope && homeroomLabel ? ` — Kelas ${this.escapeHtml(homeroomLabel)}` : ''}</h3>
                        <p style="margin:2px 0 0;font-size:0.8rem;color:#64748b;">${isHomeroomScope ? `Menampilkan ekskur yang diikuti siswa kelas wali Anda (${this.escapeHtml(homeroomLabel || '-')}).` : 'Nama ekskur diambil dari Referensi Portal Admin &amp; Pembina dari Data Guru Portal Admin.'}</p>
                    </div>
                    <input type="text" id="ekskurSearchInput" class="form-input ekskur-search-input" placeholder="Cari ekskur atau pembina..." value="${this.escapeHtml(this._ekskurState.search)}" style="max-width:260px;">
                </div>
                <div class="acad-card-body" style="padding:0;">
                    <div class="ekskur-desktop-table">
                        <table class="data-table" style="width:100%;border-collapse:collapse;min-width:860px;">
                            <thead>
                                <tr>
                                    <th style="text-align:center;width:54px;">No</th>
                                    <th style="text-align:left;">Nama Ekskur</th>
                                    <th style="text-align:left;">Guru / Pembina</th>
                                    <th style="text-align:left;min-width:190px;">Kuota / Pagu</th>
                                    <th style="text-align:center;width:120px;">Approval</th>
                                    <th style="text-align:center;width:125px;">Kegiatan</th>
                                    <th style="text-align:center;width:95px;">Status</th>
                                    <th style="text-align:right;width:210px;padding-right:18px;">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>${rowsHtml}</tbody>
                        </table>
                    </div>
                    <div class="ekskur-mobile-cards">${mobileCardsHtml}</div>
                </div>
            </div>
        `);

        $('#ekskurSearchInput').on('input', (e) => {
            this._ekskurState.search = e.target.value;
            this._renderEkskurMasterView(canEdit);
            const inp = document.getElementById('ekskurSearchInput');
            if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        });
    },

    showQuickAddEkskurRef(onDone = null) {
        EModal.show({
            title: 'Tambah Referensi Ekskur (Portal Admin)',
            size: 'sm',
            content: `
                <div class="form-group">
                    <label class="form-label">Nama Ekskur / Pengembangan Diri *</label>
                    <input type="text" id="quickRefEkskurNama" class="form-input" placeholder="Contoh: Pramuka, Paskibra, Futsal, Robotik">
                </div>
                <div class="form-group" style="margin-top:10px;">
                    <label class="form-label">Keterangan (Opsional)</label>
                    <input type="text" id="quickRefEkskurKet" class="form-input" placeholder="Bidang olahraga / seni / akademik">
                </div>
            `,
            buttons: [
                { text: 'Batal', class: 'btn-ghost', close: true },
                {
                    text: 'Simpan Referensi',
                    class: 'btn-primary',
                    onClick: ($modal) => {
                        const nama = ($('#quickRefEkskurNama').val() || '').trim();
                        const keterangan = ($('#quickRefEkskurKet').val() || '').trim();
                        if (!nama) {
                            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Nama referensi ekskur wajib diisi.' });
                            return;
                        }
                        this.api('ekskur.php?action=add_ref', {
                            method: 'POST',
                            data: { nama, keterangan }
                        }).done(res => {
                            if (res.success) {
                                EModal.close($modal);
                                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                if (res.data) {
                                    this._ekskurState.meta.referensi = this._ekskurState.meta.referensi || [];
                                    this._ekskurState.meta.referensi.push(res.data);
                                }
                                if (typeof onDone === 'function') onDone(res.data);
                            } else {
                                EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal menambah referensi.' });
                            }
                        }).fail(xhr => {
                            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Error server.' });
                        });
                    }
                }
            ]
        });
    },

    showEkskurForm(id = null) {
        const existing = id ? (this._ekskurState.items || []).find(x => Number(x.id) === Number(id)) : null;
        const teachers = this._ekskurState.meta.teachers || [];
        const refs = this._ekskurState.meta.referensi || [];

        const buildRefOptions = (selectedRefId, selectedName) => {
            let html = '<option value="">-- Pilih Nama Ekskur dari Referensi --</option>';
            let matched = false;
            refs.forEach(r => {
                const sel = (selectedRefId && Number(r.id) === Number(selectedRefId)) || (!selectedRefId && selectedName && r.nama.toLowerCase() === selectedName.toLowerCase());
                if (sel) matched = true;
                html += `<option value="${r.id}" data-nama="${this.escapeHtml(r.nama)}" ${sel ? 'selected' : ''}>${this.escapeHtml(r.nama)}</option>`;
            });
            if (selectedName && !matched) {
                html += `<option value="__custom__" data-nama="${this.escapeHtml(selectedName)}" selected>${this.escapeHtml(selectedName)} (Eksisting)</option>`;
            }
            return html;
        };

        const teacherOptions = ['<option value="">-- Pilih Guru / Pembina --</option>'].concat(
            teachers.map(t => {
                const sel = existing && Number(existing.pembina_user_id) === Number(t.id) ? 'selected' : '';
                const sub = t.jabatan ? ` — ${t.jabatan}` : (t.kode_guru ? ` (${t.kode_guru})` : '');
                return `<option value="${t.id}" ${sel}>${this.escapeHtml(t.nama_lengkap)}${this.escapeHtml(sub)}</option>`;
            })
        ).join('');

        EModal.show({
            title: existing ? 'Edit Ekskur / Pengembangan Diri' : 'Tambah Ekskur / Pengembangan Diri',
            size: 'md',
            content: `
                <div class="form-group">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                        <label class="form-label" style="margin:0;">Nama Ekskur (Referensi Portal Admin) *</label>
                        <button type="button" class="btn btn-xs btn-ghost" id="btnQuickAddRefInline" style="color:#2563eb;font-weight:700;">+ Tambah Referensi</button>
                    </div>
                    <select id="ekskurRefSelect" class="form-select">${buildRefOptions(existing?.ref_ekskur_id, existing?.nama_ekskur)}</select>
                    ${refs.length === 0 ? `<small style="color:#d97706;display:block;margin-top:4px;">Belum ada referensi Ekskur di Portal Admin. Klik "+ Tambah Referensi" di atas atau tambahkan lewat Portal Admin → Referensi.</small>` : ''}
                </div>
                <div class="form-group" style="margin-top:12px;">
                    <label class="form-label">Guru / Pembina (Portal Admin) *</label>
                    <select id="ekskurPembinaSelect" class="form-select">${teacherOptions}</select>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px;">
                    <div class="form-group">
                        <label class="form-label">Kuota / Pagu Peserta *</label>
                        <input type="number" id="ekskurKuota" class="form-input" min="1" max="500" value="${existing ? existing.kuota : 30}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Status</label>
                        <select id="ekskurStatus" class="form-select">
                            <option value="1" ${!existing || existing.status ? 'selected' : ''}>Aktif (Bisa Diikuti Murid)</option>
                            <option value="0" ${existing && !existing.status ? 'selected' : ''}>Nonaktif</option>
                        </select>
                    </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:12px;">
                    <div class="form-group">
                        <label class="form-label">Hari (Opsional)</label>
                        <input type="text" id="ekskurHari" class="form-input" placeholder="Sabtu" value="${this.escapeHtml(existing?.hari || '')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Jam (Opsional)</label>
                        <input type="text" id="ekskurJam" class="form-input" placeholder="14.00 - 16.00" value="${this.escapeHtml(existing?.jam || '')}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">Lokasi (Opsional)</label>
                        <input type="text" id="ekskurLokasi" class="form-input" placeholder="Lapangan / Lab" value="${this.escapeHtml(existing?.lokasi || '')}">
                    </div>
                </div>
                <div class="form-group" style="margin-top:12px;">
                    <label class="form-label">Deskripsi Singkat (Opsional)</label>
                    <textarea id="ekskurDeskripsi" class="form-input" rows="2" placeholder="Deskripsi kegiatan pengembangan diri...">${this.escapeHtml(existing?.deskripsi || '')}</textarea>
                </div>
            `,
            buttons: [
                { text: 'Batal', class: 'btn-ghost', close: true },
                {
                    text: existing ? 'Simpan Perubahan' : 'Simpan Ekskur',
                    class: 'btn-primary',
                    onClick: ($modal) => {
                        const $selOpt = $('#ekskurRefSelect option:selected');
                        const rawRefVal = $('#ekskurRefSelect').val();
                        const refId = (rawRefVal && rawRefVal !== '__custom__') ? Number(rawRefVal) : null;
                        const namaEkskur = ($selOpt.data('nama') || '').toString().trim();
                        const pembinaId = Number($('#ekskurPembinaSelect').val() || 0);
                        const kuota = Number($('#ekskurKuota').val() || 0);

                        if (!namaEkskur) {
                            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih Nama Ekskur dari Referensi terlebih dahulu.' });
                            return;
                        }
                        if (!pembinaId) {
                            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Pilih Guru / Pembina terlebih dahulu.' });
                            return;
                        }
                        if (kuota < 1) {
                            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Kuota / Pagu minimal 1 peserta.' });
                            return;
                        }

                        const payload = {
                            id: existing ? existing.id : undefined,
                            ref_ekskur_id: refId,
                            nama_ekskur: namaEkskur,
                            pembina_user_id: pembinaId,
                            kuota,
                            status: Number($('#ekskurStatus').val()),
                            hari: ($('#ekskurHari').val() || '').trim(),
                            jam: ($('#ekskurJam').val() || '').trim(),
                            lokasi: ($('#ekskurLokasi').val() || '').trim(),
                            deskripsi: ($('#ekskurDeskripsi').val() || '').trim()
                        };

                        this.api(`ekskur.php?action=${existing ? 'update' : 'create'}`, {
                            method: 'POST',
                            data: payload
                        }).done(res => {
                            if (res.success) {
                                EModal.close($modal);
                                EModal.toast({ type: 'success', title: 'Berhasil', message: res.message });
                                this._reloadEkskurData();
                            } else {
                                EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal menyimpan data.' });
                            }
                        }).fail(xhr => {
                            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan server.' });
                        });
                    }
                }
            ]
        });

        setTimeout(() => {
            $('#btnQuickAddRefInline').off('click').on('click', () => {
                this.showQuickAddEkskurRef((newRef) => {
                    if (newRef && newRef.id) {
                        $('#ekskurRefSelect').append(`<option value="${newRef.id}" data-nama="${this.escapeHtml(newRef.nama)}" selected>${this.escapeHtml(newRef.nama)}</option>`);
                        $('#ekskurRefSelect').val(String(newRef.id));
                    }
                });
            });
        }, 50);
    },

    deleteEkskur(id) {
        const item = (this._ekskurState.items || []).find(x => Number(x.id) === Number(id));
        const name = item ? item.nama_ekskur : 'Ekskur ini';
        EModal.confirm({
            title: 'Hapus Ekskur',
            message: `Yakin ingin menghapus <strong>${this.escapeHtml(name)}</strong>? Seluruh data keanggotaan, daftar hadir, dan catatan kegiatan ekskur ini juga akan dihapus.`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('ekskur.php?action=delete', {
                    method: 'POST',
                    data: { id }
                }).done(res => {
                    if (res.success) {
                        EModal.toast({ type: 'success', title: 'Dihapus', message: res.message });
                        this._reloadEkskurData();
                    } else {
                        EModal.toast({ type: 'error', title: 'Gagal', message: res.message || 'Gagal menghapus.' });
                    }
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Terjadi kesalahan server.' });
                });
            }
        });
    },

    openEkskurRekap(ekskurId) {
        this._ekskurState.selectedRekapId = Number(ekskurId);
        this.switchEkskurTab('rekap');
    },

    _renderEkskurRekapShell() {
        const items = this._ekskurState.items || [];
        if (!items.length) {
            $('#ekskurBody').html('<div class="acad-card"><div class="acad-card-body" style="text-align:center;padding:36px;color:#64748b;">Belum ada data ekskur untuk direkap.</div></div>');
            return;
        }
        const selectedId = this._ekskurState.selectedRekapId || items[0].id;
        this._ekskurState.selectedRekapId = selectedId;

        const opts = items.map(it => `<option value="${it.id}" ${Number(it.id) === Number(selectedId) ? 'selected' : ''}>${this.escapeHtml(it.nama_ekskur)} — ${this.escapeHtml(it.pembina_nama || '-')}</option>`).join('');

        $('#ekskurBody').html(`
            <div class="acad-card" style="margin-bottom:16px;">
                <div class="acad-card-body" style="padding:14px 18px;display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;">
                    <div style="flex:1;min-width:220px;">
                        <label class="form-label" style="font-size:0.78rem;">Pilih Ekskur</label>
                        <select id="rekapEkskurSelect" class="form-select">${opts}</select>
                    </div>
                    <div>
                        <label class="form-label" style="font-size:0.78rem;">Dari Tanggal</label>
                        <input type="date" id="rekapEkskurFrom" class="form-input">
                    </div>
                    <div>
                        <label class="form-label" style="font-size:0.78rem;">Sampai Tanggal</label>
                        <input type="date" id="rekapEkskurTo" class="form-input">
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="Curriculum.loadEkskurRekap()">🔍 Tampilkan</button>
                        <button type="button" class="btn btn-sm" style="background:#10b981;color:#fff;border:none;" onclick="Curriculum.downloadEkskurRekap()">📥 Download Excel</button>
                        <button type="button" class="btn btn-ghost btn-sm" onclick="Curriculum.printEkskurRekap()">🖨️ Cetak</button>
                    </div>
                </div>
            </div>
            <div id="ekskurRekapResult">
                <div class="acad-card"><div class="acad-card-body"><div class="skeleton" style="height:200px;border-radius:8px;"></div></div></div>
            </div>
        `);

        $('#rekapEkskurSelect').on('change', () => {
            this._ekskurState.selectedRekapId = Number($('#rekapEkskurSelect').val() || 0);
            this.loadEkskurRekap();
        });

        this.loadEkskurRekap();
    },

    loadEkskurRekap() {
        const ekskurId = Number($('#rekapEkskurSelect').val() || this._ekskurState.selectedRekapId || 0);
        if (!ekskurId) return;
        const from = ($('#rekapEkskurFrom').val() || '').trim();
        const to = ($('#rekapEkskurTo').val() || '').trim();

        const qs = new URLSearchParams({ action: 'rekap', ekskur_id: String(ekskurId) });
        if (from) qs.set('date_from', from);
        if (to) qs.set('date_to', to);

        $('#ekskurRekapResult').html('<div class="acad-card"><div class="acad-card-body"><div class="skeleton" style="height:180px;border-radius:8px;"></div></div></div>');
        this.api('ekskur.php?' + qs.toString()).done(res => {
            if (!res.success || !res.data) {
                $('#ekskurRekapResult').html(`<div class="acad-card"><div class="acad-card-body" style="color:#ef4444;text-align:center;padding:24px;">${this.escapeHtml(res.message || 'Gagal memuat rekap.')}</div></div>`);
                return;
            }
            this._ekskurState.rekapData = res.data;
            this._renderEkskurRekapDetail(res.data);
        }).fail(() => {
            $('#ekskurRekapResult').html('<div class="acad-card"><div class="acad-card-body" style="color:#ef4444;text-align:center;padding:24px;">Gagal memuat rekap kegiatan ekskur.</div></div>');
        });
    },

    _renderEkskurRekapDetail(data) {
        const ek = data.ekskur || {};
        const sm = data.summary || {};
        const members = data.members || [];
        const journals = data.journals || [];
        const kelasFilter = Array.isArray(data.kelas_filter) ? data.kelas_filter : [];
        const kelasLabel = kelasFilter.join(', ');

        const memberRows = members.length ? members.map((m, i) => `
            <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td>${this.escapeHtml(m.nis || '-')}</td>
                <td style="font-weight:700;color:#0f172a;">${this.escapeHtml(m.nama)}</td>
                <td style="text-align:center;">${this.escapeHtml(m.kelas || '-')}</td>
                <td style="text-align:center;font-weight:700;color:#059669;">${m.hadir}</td>
                <td style="text-align:center;font-weight:700;color:#d97706;">${m.izin}</td>
                <td style="text-align:center;font-weight:700;color:#0284c7;">${m.sakit}</td>
                <td style="text-align:center;font-weight:700;color:#dc2626;">${m.alpha}</td>
                <td style="text-align:center;font-weight:800;">${m.persentase}%</td>
                <td style="font-size:0.82rem;color:#475569;">${this.escapeHtml(m.catatan_terbaru || '-')}</td>
            </tr>
        `).join('') : '<tr><td colspan="10" style="text-align:center;padding:24px;color:#64748b;">Belum ada peserta yang disetujui pada ekskur ini.</td></tr>';

        const journalRows = journals.length ? journals.map((j, i) => {
            const fotoArr = (Array.isArray(j.foto_paths) && j.foto_paths.length)
                ? j.foto_paths
                : (j.foto_path ? [j.foto_path] : []);
            const fotoHtml = fotoArr.length
                ? `<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center;">` + fotoArr.map(fp => {
                    const clean = String(fp).replace(/^\/+/, '');
                    const url = /^https?:\/\//i.test(clean) ? clean : `${this.baseUrl}${clean}`;
                    return `<a href="${this.escapeHtml(url)}" target="_blank" rel="noopener"><img src="${this.escapeHtml(url)}" alt="Foto Kegiatan" style="width:52px;height:40px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;display:block;"></a>`;
                }).join('') + `</div>`
                : '<span style="color:#94a3b8;font-size:0.8rem;">-</span>';
            return `
            <tr>
                <td style="text-align:center;width:48px;">${i + 1}</td>
                <td style="white-space:nowrap;font-weight:600;">${this.escapeHtml(j.tanggal)}</td>
                <td style="font-weight:700;color:#0f172a;">${this.escapeHtml(j.judul_kegiatan)}</td>
                <td style="font-size:0.85rem;color:#334155;white-space:pre-wrap;">${this.escapeHtml(j.catatan || '-')}</td>
                <td style="text-align:center;width:140px;">${fotoHtml}</td>
                <td style="text-align:center;white-space:nowrap;">
                    <span class="badge badge-success" style="margin-right:2px;">H:${j.hadir}</span>
                    <span class="badge badge-warning" style="margin-right:2px;">I:${j.izin}</span>
                    <span class="badge badge-info" style="margin-right:2px;">S:${j.sakit}</span>
                    <span class="badge badge-danger">A:${j.alpha}</span>
                    <div style="margin-top:6px;" class="no-print"><button type="button" class="btn btn-xs btn-ghost" onclick="Curriculum.printSingleEkskurJournal(${j.id})">🖨️ Cetak</button></div>
                </td>
            </tr>
        `;
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Belum ada catatan kegiatan / jurnal yang diisi oleh pembina.</td></tr>';

        $('#ekskurRekapResult').html(`
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:16px;">
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.76rem;color:#64748b;font-weight:600;">${kelasLabel ? `Peserta Kelas ${this.escapeHtml(kelasLabel)}` : 'Peserta Aktif / Kuota'}</div>
                    <div style="font-size:1.4rem;font-weight:800;color:#0f172a;margin-top:4px;">${kelasLabel ? `${sm.total_peserta || 0} siswa` : `${ek.terpakai || 0} / ${ek.kuota || 0}`}</div>
                </div>
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.76rem;color:#64748b;font-weight:600;">Total Pertemuan</div>
                    <div style="font-size:1.4rem;font-weight:800;color:#2563eb;margin-top:4px;">${sm.total_kegiatan || 0}</div>
                </div>
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.76rem;color:#64748b;font-weight:600;">Rata-rata Kehadiran</div>
                    <div style="font-size:1.4rem;font-weight:800;color:#059669;margin-top:4px;">${sm.rata_kehadiran || 0}%</div>
                </div>
                <div class="acad-card" style="padding:14px 16px;">
                    <div style="font-size:0.76rem;color:#64748b;font-weight:600;">Total H / I / S / A</div>
                    <div style="font-size:1rem;font-weight:800;color:#334155;margin-top:8px;">
                        <span style="color:#059669;">${sm.total_hadir || 0}</span> /
                        <span style="color:#d97706;">${sm.total_izin || 0}</span> /
                        <span style="color:#0284c7;">${sm.total_sakit || 0}</span> /
                        <span style="color:#dc2626;">${sm.total_alpha || 0}</span>
                    </div>
                </div>
            </div>

            <div class="acad-card" style="margin-bottom:16px;">
                <div class="acad-card-header" style="padding:14px 18px;border-bottom:1px solid #e2e8f0;">
                    <h3 style="margin:0;font-size:0.98rem;font-weight:800;">Daftar Nama Peserta &amp; Rekap Daftar Hadir — ${this.escapeHtml(ek.nama_ekskur || '')}${kelasLabel ? ` (Kelas ${this.escapeHtml(kelasLabel)})` : ''}</h3>
                    <div style="font-size:0.8rem;color:#64748b;margin-top:2px;">Pembina: <strong>${this.escapeHtml(ek.pembina_nama || '-')}</strong></div>
                </div>
                <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                    <table class="data-table" style="width:100%;border-collapse:collapse;min-width:780px;">
                        <thead>
                            <tr>
                                <th style="text-align:center;width:50px;">No</th>
                                <th style="text-align:left;">NIS</th>
                                <th style="text-align:left;">Nama Peserta</th>
                                <th style="text-align:center;">Kelas</th>
                                <th style="text-align:center;">H</th>
                                <th style="text-align:center;">I</th>
                                <th style="text-align:center;">S</th>
                                <th style="text-align:center;">A</th>
                                <th style="text-align:center;">% Hadir</th>
                                <th style="text-align:left;">Catatan Pembina</th>
                            </tr>
                        </thead>
                        <tbody>${memberRows}</tbody>
                    </table>
                </div>
            </div>

            <div class="acad-card">
                <div class="acad-card-header" style="padding:14px 18px;border-bottom:1px solid #e2e8f0;">
                    <h3 style="margin:0;font-size:0.98rem;font-weight:800;">Catatan Kegiatan / Jurnal Ekskur</h3>
                </div>
                <div class="acad-card-body" style="padding:0;overflow-x:auto;">
                    <table class="data-table" style="width:100%;border-collapse:collapse;min-width:760px;">
                        <thead>
                            <tr>
                                <th style="text-align:center;width:50px;">No</th>
                                <th style="text-align:left;">Tanggal</th>
                                <th style="text-align:left;">Judul / Materi Kegiatan</th>
                                <th style="text-align:left;">Catatan Kegiatan</th>
                                <th style="text-align:center;">Foto Dokumentasi</th>
                                <th style="text-align:center;">Kehadiran</th>
                            </tr>
                        </thead>
                        <tbody>${journalRows}</tbody>
                    </table>
                </div>
            </div>
        `);
    },

    downloadEkskurRekap() {
        const ekskurId = Number($('#rekapEkskurSelect').val() || this._ekskurState.selectedRekapId || 0);
        if (!ekskurId) return;
        const from = ($('#rekapEkskurFrom').val() || '').trim();
        const to = ($('#rekapEkskurTo').val() || '').trim();
        const qs = new URLSearchParams({ action: 'export', ekskur_id: String(ekskurId), token: this.state.token || '' });
        if (from) qs.set('date_from', from);
        if (to) qs.set('date_to', to);
        window.open(`${this.baseUrl}${this.moduleUrl}api/ekskur.php?${qs.toString()}`, '_blank');
    },

    printEkskurRekap() {
        const html = $('#ekskurRekapResult').html();
        if (!html) return;
        const w = window.open('', '_blank', 'width=960,height=720');
        w.document.write(`<!DOCTYPE html><html><head><title>Rekap Kegiatan Ekskur — Pengembangan Diri dan Kemampuan</title><style>
            body{font-family:Arial,sans-serif;padding:20px;color:#0f172a;}
            table{width:100%;border-collapse:collapse;margin-bottom:18px;font-size:12px;}
            th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;}
            th{background:#f1f5f9;}
            img{max-width:160px;max-height:115px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;}
            .acad-card{border:1px solid #e2e8f0;border-radius:8px;margin-bottom:14px;overflow:hidden;}
            .acad-card-header{background:#f8fafc;padding:10px 14px;border-bottom:1px solid #e2e8f0;}
            .badge{display:inline-block;padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700;background:#e2e8f0;}
            .no-print{display:none !important;}
        </style></head><body><h2 style="margin:0 0 2px;">REKAPITULASI KEGIATAN EKSKUR</h2><div style="color:#475569;font-size:12px;margin-bottom:14px;">Pengembangan Diri dan Kemampuan</div>${html}<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script></body></html>`);
        w.document.close();
    },

    /* ==================== NILAI SEMESTER EKSKUR (E-ACADEMIC) ==================== */
    _renderEkskurNilaiShell(canEdit) {
        const items = this._ekskurState.items || [];
        if (!items.length) {
            $('#ekskurBody').html(`<div class="acad-card"><div class="acad-card-body"><div class="acad-empty"><h3>Belum Ada Ekskur</h3><p>Tambahkan data ekskur terlebih dahulu sebelum menginput nilai semester.</p></div></div></div>`);
            return;
        }
        const selId = this._ekskurState.selectedRekapId || items[0].id;
        const sem = this._ekskurState.nilaiSemester || '';
        const opts = items.map(it => `<option value="${it.id}" ${Number(it.id) === Number(selId) ? 'selected' : ''}>${this.escapeHtml(it.nama_ekskur)} (${this.escapeHtml(it.pembina_nama || '-')})</option>`).join('');

        $('#ekskurBody').html(`
            <div class="acad-card" style="margin-bottom:16px;">
                <div class="acad-card-body" style="padding:16px 18px;">
                    <div class="filter-bar" style="align-items:flex-end;gap:10px;flex-wrap:wrap;margin-bottom:0;">
                        <div class="filter-item" style="min-width:240px;">
                            <label>Pilih Ekskur</label>
                            <select class="form-select-acad" id="nilaiEkskurSelect" onchange="Curriculum.loadEkskurNilai()">${opts}</select>
                        </div>
                        <div class="filter-item">
                            <label>Semester</label>
                            <select class="form-select-acad" id="nilaiEkskurSemester" onchange="Curriculum.loadEkskurNilai()">
                                <option value="Ganjil" ${sem === 'Ganjil' ? 'selected' : ''}>Semester Ganjil</option>
                                <option value="Genap" ${sem === 'Genap' ? 'selected' : ''}>Semester Genap</option>
                            </select>
                        </div>
                        <div class="filter-item" style="display:flex;gap:8px;flex-wrap:wrap;">
                            <button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.loadEkskurNilai()">🔍 Tampilkan</button>
                            ${canEdit ? `<button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.openEkskurScaleModal()">⚙️ Atur Deskripsi Skor</button>` : ''}
                            <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.printEkskurGrades()">🖨️ Cetak Laporan</button>
                            <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.downloadEkskurGradesExcel()" style="color:#15803d;border-color:#86efac;">📥 Download Excel</button>
                        </div>
                    </div>
                </div>
            </div>
            <div id="ekskurNilaiBody"><div class="acad-card"><div class="acad-card-body"><div class="skeleton" style="height:200px;"></div></div></div></div>
        `);
        this.loadEkskurNilai(!sem);
    },

    loadEkskurNilai(useDefaultSemester = false) {
        const eid = Number($('#nilaiEkskurSelect').val() || this._ekskurState.selectedRekapId || 0);
        if (!eid) return;
        this._ekskurState.selectedRekapId = eid;
        const semParam = useDefaultSemester ? '' : ($('#nilaiEkskurSemester').val() || '');
        const qs = semParam ? `&semester=${encodeURIComponent(semParam)}` : '';

        $('#ekskurNilaiBody').html('<div class="acad-card"><div class="acad-card-body"><div class="skeleton" style="height:200px;"></div></div></div>');
        this.api(`ekskur.php?action=grades&ekskur_id=${eid}${qs}`).done(res => {
            if (!res || !res.success || !res.data) {
                $('#ekskurNilaiBody').html(`<div class="acad-card"><div class="acad-card-body" style="color:#ef4444;">${this.escapeHtml(res?.message || 'Gagal memuat nilai ekskur.')}</div></div>`);
                return;
            }
            const d = res.data;
            this._ekskurState.gradesData = d;
            this._ekskurState.nilaiSemester = d.semester || 'Ganjil';
            $('#nilaiEkskurSemester').val(this._ekskurState.nilaiSemester);
            this._renderEkskurNilaiContent(d);
        });
    },

    _renderEkskurNilaiContent(d) {
        const canEdit = d.can_edit !== false && (!window.ModuleRBAC || ModuleRBAC.canEdit('ekskur'));
        const scales = Array.isArray(d.scales) ? d.scales : [];
        const rows = Array.isArray(d.rows) ? d.rows : [];
        const sum = d.summary || {};

        const scaleBadges = scales.map(sc => `
            <span style="display:inline-flex;align-items:center;gap:5px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:99px;padding:4px 10px;font-size:0.76rem;">
                <strong style="color:#1d4ed8;">${this.escapeHtml(sc.skor)}</strong>
                <span style="color:#475569;">${this.escapeHtml(sc.deskripsi)}</span>
            </span>
        `).join('');

        const buildOpts = (sel) => {
            let h = `<option value="">-- Pilih Nilai --</option>`;
            scales.forEach(sc => {
                h += `<option value="${this.escapeHtml(sc.skor)}" ${String(sel || '') === String(sc.skor) ? 'selected' : ''}>${this.escapeHtml(sc.skor)}</option>`;
            });
            return h;
        };

        const trs = rows.length ? rows.map((r, i) => `
            <tr data-sid="${r.student_id}">
                <td style="text-align:center;">${i + 1}</td>
                <td>${this.escapeHtml(r.nis || '-')}</td>
                <td><strong>${this.escapeHtml(r.nama)}</strong></td>
                <td style="text-align:center;">${this.escapeHtml(r.jenis_kelamin || '-')}</td>
                <td style="text-align:center;">${this.escapeHtml(r.kelas || '-')}</td>
                <td style="min-width:155px;">
                    ${canEdit
                        ? `<select class="form-select-acad acad-ek-skor" onchange="Curriculum.onAcadEkskurSkorChange(this)" style="padding:6px 8px;font-size:0.82rem;font-weight:700;">${buildOpts(r.skor)}</select>`
                        : `<strong style="color:#1d4ed8;">${this.escapeHtml(r.skor || '-')}</strong>`}
                </td>
                <td style="min-width:240px;">
                    ${canEdit
                        ? `<input type="text" class="form-input-acad acad-ek-desk" value="${this.escapeHtml(r.deskripsi || '')}" placeholder="Otomatis terisi sesuai skor..." style="padding:6px 9px;font-size:0.82rem;">`
                        : `${this.escapeHtml(r.deskripsi || '-')}`}
                </td>
            </tr>
        `).join('') : `<tr><td colspan="7" style="text-align:center;padding:28px;color:#64748b;">Belum ada anggota ekskur yang disetujui.</td></tr>`;

        $('#ekskurNilaiBody').html(`
            <div class="acad-card">
                <div class="acad-card-header" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                    <div>
                        <h3 style="margin:0;">🏆 Nilai Ekskur — ${this.escapeHtml(d.ekskur.nama_ekskur)} (Semester ${this.escapeHtml(d.semester)})</h3>
                        <p class="acad-subtitle">Pembina: <strong>${this.escapeHtml(d.ekskur.pembina_nama)}</strong> &bull; Tahun Pelajaran: ${this.escapeHtml(d.academic_year_label || '-')} &bull; Dinilai: <strong>${sum.sudah_dinilai || 0}/${sum.total_siswa || 0}</strong> siswa</p>
                    </div>
                    ${canEdit && rows.length ? `<button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.saveAcadEkskurGrades()">💾 Simpan Semua Nilai</button>` : ''}
                </div>
                <div class="acad-card-body">
                    <div style="margin-bottom:14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <span style="font-size:0.78rem;font-weight:800;color:#475569;">Skala Deskripsi:</span>
                        ${scaleBadges}
                    </div>
                    <div class="data-table-wrapper">
                        <table class="data-table" id="acadEkskurNilaiTable">
                            <thead>
                                <tr>
                                    <th style="width:45px;text-align:center;">No</th>
                                    <th style="width:95px;">NIS</th>
                                    <th>Nama</th>
                                    <th style="width:55px;text-align:center;">L/P</th>
                                    <th style="width:95px;text-align:center;">Kelas</th>
                                    <th style="width:170px;">Nilai</th>
                                    <th>Deskripsi (Otomatis)</th>
                                </tr>
                            </thead>
                            <tbody>${trs}</tbody>
                        </table>
                    </div>
                </div>
            </div>
        `);
    },

    onAcadEkskurSkorChange(selEl) {
        const $tr = $(selEl).closest('tr');
        const skor = $(selEl).val();
        const scales = (this._ekskurState.gradesData && this._ekskurState.gradesData.scales) || [];
        const match = scales.find(s => String(s.skor).toLowerCase() === String(skor).toLowerCase());
        $tr.find('.acad-ek-desk').val(match ? match.deskripsi : '');
    },

    openEkskurScaleModal() {
        const d = this._ekskurState.gradesData;
        if (!d) return;
        const scales = Array.isArray(d.scales) ? d.scales : [];
        const rowsHtml = scales.map(sc => `
            <div class="acad-ek-scale-row" style="display:grid;grid-template-columns:90px 1fr 38px;gap:8px;margin-bottom:8px;align-items:center;">
                <input type="text" class="form-input-acad sc-skor" value="${this.escapeHtml(sc.skor)}" placeholder="Skor" maxlength="20" style="text-align:center;font-weight:800;">
                <input type="text" class="form-input-acad sc-desk" value="${this.escapeHtml(sc.deskripsi)}" placeholder="Deskripsi..." maxlength="255">
                <button type="button" class="btn-icon danger" onclick="$(this).closest('.acad-ek-scale-row').remove()" title="Hapus">✕</button>
            </div>
        `).join('');

        EModal.form({
            title: `⚙️ Atur Skor & Deskripsi — ${d.ekskur.nama_ekskur}`,
            size: 'md',
            confirmText: 'Simpan Deskripsi',
            form: `
                <p style="font-size:0.82rem;color:#64748b;margin:0 0 12px;">Tambah, ubah, atau hapus skor dan deskripsi otomatis untuk ekskur ini.</p>
                <div style="display:grid;grid-template-columns:90px 1fr 38px;gap:8px;font-size:0.74rem;font-weight:800;color:#64748b;margin-bottom:6px;">
                    <div style="text-align:center;">SKOR</div><div>DESKRIPSI</div><div></div>
                </div>
                <div id="acadEkScaleRows">${rowsHtml}</div>
                <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.addAcadEkskurScaleRow()" style="width:100%;margin-top:8px;">+ Tambah Skor &amp; Deskripsi</button>
            `,
            onConfirm: () => {
                const list = [];
                $('#acadEkScaleRows .acad-ek-scale-row').each(function () {
                    const skor = ($(this).find('.sc-skor').val() || '').trim();
                    const deskripsi = ($(this).find('.sc-desk').val() || '').trim();
                    if (skor && deskripsi) list.push({ skor, deskripsi });
                });
                if (!list.length) {
                    EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Minimal isi 1 skor dan deskripsi.' });
                    return false;
                }
                this.api('ekskur.php?action=save_scales', {
                    method: 'POST',
                    data: { ekskur_id: d.ekskur.id, scales: list }
                }).done(res => {
                    EModal.closeAll();
                    EModal.toast({ type: 'success', title: 'Tersimpan', message: res.message || 'Deskripsi nilai tersimpan.' });
                    this.loadEkskurNilai();
                }).fail(xhr => {
                    EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan deskripsi.' });
                });
                return false;
            }
        });
    },

    addAcadEkskurScaleRow() {
        $('#acadEkScaleRows').append(`
            <div class="acad-ek-scale-row" style="display:grid;grid-template-columns:90px 1fr 38px;gap:8px;margin-bottom:8px;align-items:center;">
                <input type="text" class="form-input-acad sc-skor" value="" placeholder="Skor" maxlength="20" style="text-align:center;font-weight:800;">
                <input type="text" class="form-input-acad sc-desk" value="" placeholder="Deskripsi..." maxlength="255">
                <button type="button" class="btn-icon danger" onclick="$(this).closest('.acad-ek-scale-row').remove()" title="Hapus">✕</button>
            </div>
        `);
    },

    saveAcadEkskurGrades() {
        const d = this._ekskurState.gradesData;
        if (!d) return;
        const grades = [];
        $('#acadEkskurNilaiTable tbody tr[data-sid]').each(function () {
            const sid = Number($(this).attr('data-sid') || 0);
            const skor = ($(this).find('.acad-ek-skor').val() || '').trim();
            const deskripsi = ($(this).find('.acad-ek-desk').val() || '').trim();
            if (sid > 0) grades.push({ student_id: sid, skor, deskripsi });
        });
        const loader = EModal.loading('Menyimpan nilai semester ekskur...');
        this.api('ekskur.php?action=save_grades', {
            method: 'POST',
            data: { ekskur_id: d.ekskur.id, semester: d.semester, grades }
        }).done(res => {
            EModal.close(loader);
            EModal.toast({ type: 'success', title: 'Tersimpan', message: res.message || 'Nilai tersimpan.' });
            this.loadEkskurNilai();
        }).fail(xhr => {
            EModal.close(loader);
            EModal.toast({ type: 'error', title: 'Gagal', message: xhr.responseJSON?.message || 'Gagal menyimpan nilai.' });
        });
    },

    downloadEkskurGradesExcel() {
        const d = this._ekskurState.gradesData;
        const eid = d ? d.ekskur.id : Number($('#nilaiEkskurSelect').val() || 0);
        const sem = d ? d.semester : ($('#nilaiEkskurSemester').val() || 'Ganjil');
        if (!eid) return;
        const qs = new URLSearchParams({ action: 'export_grades', ekskur_id: String(eid), semester: sem, token: this.state.token || '' });
        window.open(`${this.baseUrl}${this.moduleUrl}api/ekskur.php?${qs.toString()}`, '_blank');
    },

    printEkskurGrades() {
        const d = this._ekskurState.gradesData;
        if (!d) return;
        const ek = d.ekskur || {};
        const rows = d.rows || [];
        const sem = d.semester || 'Ganjil';
        const school = d.school_name || (this.state.school && this.state.school.nama) || 'Sekolah';
        const city = d.school_city || 'Surabaya';
        const trs = rows.length ? rows.map((r, i) => `
            <tr>
                <td style="text-align:center;">${i + 1}</td>
                <td style="text-align:center;">${this.escapeHtml(r.nis || '-')}</td>
                <td><strong>${this.escapeHtml(r.nama)}</strong></td>
                <td style="text-align:center;">${this.escapeHtml(r.jenis_kelamin || '-')}</td>
                <td style="text-align:center;">${this.escapeHtml(r.kelas || '-')}</td>
                <td style="text-align:center;font-weight:800;">${this.escapeHtml(r.skor || '-')}</td>
                <td>${this.escapeHtml(r.deskripsi || '-')}</td>
            </tr>
        `).join('') : `<tr><td colspan="7" style="text-align:center;padding:18px;">Belum ada data peserta.</td></tr>`;

        const tglStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
        const w = window.open('', '_blank', 'width=960,height=720');
        w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Laporan Nilai Ekskur - ${this.escapeHtml(ek.nama_ekskur || '')}</title>
            <style>
                body{font-family:Arial,sans-serif;padding:24px;color:#000;}
                h2,h3{text-align:center;margin:2px 0;}
                p.sub{text-align:center;margin:4px 0 18px;font-size:13px;color:#333;}
                .meta{margin-bottom:14px;font-size:13px;line-height:1.6;}
                table{width:100%;border-collapse:collapse;font-size:12px;}
                th,td{border:1px solid #000;padding:6px 8px;}
                th{background:#f3f4f6;text-align:center;}
                .sig{margin-top:32px;display:flex;justify-content:flex-end;}
                .sig-box{width:240px;font-size:13px;line-height:1.6;}
            </style></head><body>
            <h2>LAPORAN NILAI EKSTRAKURIKULER</h2>
            <h3>${this.escapeHtml(school)}</h3>
            <p class="sub">Tahun Pelajaran: ${this.escapeHtml(d.academic_year_label || '-')} &bull; Semester: ${this.escapeHtml(sem)}</p>
            <div class="meta">
                <div><strong>Ekstrakurikuler:</strong> ${this.escapeHtml(ek.nama_ekskur || '-')}</div>
                <div><strong>Guru / Pembina:</strong> ${this.escapeHtml(ek.pembina_nama || '-')}</div>
            </div>
            <table>
                <thead><tr><th style="width:36px;">No</th><th style="width:85px;">NIS</th><th>Nama</th><th style="width:44px;">L/P</th><th style="width:85px;">Kelas</th><th style="width:65px;">Nilai</th><th>Deskripsi</th></tr></thead>
                <tbody>${trs}</tbody>
            </table>
            <div class="sig"><div class="sig-box">
                ${this.escapeHtml(city)}, ${this.escapeHtml(tglStr)}<br>
                Pembina Ekstrakurikuler<br><br><br><br>
                <u><strong>${this.escapeHtml(ek.pembina_nama || '')}</strong></u>
            </div></div>
            <script>window.onload=function(){window.print();};<\/script>
            </body></html>`);
        w.document.close();
    },

    printSingleEkskurJournal(journalId) {
        const data = this._ekskurState.rekapData;
        if (!data) return;
        const ek = data.ekskur || {};
        const j = (data.journals || []).find(item => Number(item.id) === Number(journalId));
        if (!j) return;
        const fotoArr = (Array.isArray(j.foto_paths) && j.foto_paths.length)
            ? j.foto_paths
            : (j.foto_path ? [j.foto_path] : []);
        const fotosHtml = fotoArr.length
            ? `<div style="font-weight:700;margin-bottom:6px;">Foto Dokumentasi Kegiatan (${fotoArr.length} Foto):</div>
               <div style="display:grid;grid-template-columns:repeat(${fotoArr.length === 1 ? 1 : 2},1fr);gap:10px;margin-bottom:16px;">` +
               fotoArr.map((fp, fi) => {
                   const clean = String(fp).replace(/^\/+/, '');
                   const url = /^https?:\/\//i.test(clean) ? clean : new URL(`${this.baseUrl}${clean}`, window.location.origin).href;
                   return `<div style="border:1px solid #cbd5e1;border-radius:8px;padding:6px;text-align:center;page-break-inside:avoid;"><img src="${this.escapeHtml(url)}" alt="Foto ${fi+1}" style="width:100%;max-height:260px;object-fit:cover;border-radius:6px;"><div style="font-size:10px;color:#475569;margin-top:3px;">Foto ${fi+1}</div></div>`;
               }).join('') + `</div>`
            : '';
        const stLabel = { H: 'Hadir', I: 'Izin', S: 'Sakit', A: 'Alpha' };
        const attRows = (j.attendances || []).length ? j.attendances.map((a, idx) => `
            <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td>${this.escapeHtml(a.nis || '-')}</td>
                <td><strong>${this.escapeHtml(a.nama || '-')}</strong></td>
                <td style="text-align:center;">${this.escapeHtml(a.kelas || '-')}</td>
                <td style="text-align:center;font-weight:700;">${this.escapeHtml(stLabel[a.status] || a.status || '-')}</td>
                <td>${this.escapeHtml(a.catatan_pembina || '-')}</td>
            </tr>
        `).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:12px;">Belum ada daftar hadir tercatat.</td></tr>';

        const w = window.open('', '_blank', 'width=900,height=720');
        w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Catatan Kegiatan Ekskur — ${this.escapeHtml(j.judul_kegiatan || '')}</title><style>
            body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:13px;line-height:1.5;}
            h2{margin:0 0 2px;font-size:18px;}
            .sub{color:#475569;font-size:12px;margin-bottom:14px;}
            .meta{border-collapse:collapse;margin-bottom:14px;}
            .meta td{padding:3px 8px 3px 0;vertical-align:top;}
            .box{border:1px solid #cbd5e1;border-radius:8px;padding:12px 14px;margin-bottom:16px;background:#f8fafc;white-space:pre-wrap;}
            .photo-wrap{margin-bottom:18px;text-align:center;}
            .photo-wrap img{max-width:100%;max-height:360px;border-radius:10px;border:1px solid #cbd5e1;object-fit:contain;}
            table.tbl{width:100%;border-collapse:collapse;font-size:12px;}
            table.tbl th,table.tbl td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;}
            table.tbl th{background:#f1f5f9;}
            .sign{margin-top:32px;display:flex;justify-content:flex-end;}
            .sign-box{text-align:center;min-width:200px;}
        </style></head><body>
            <h2>CATATAN KEGIATAN EKSKUR</h2>
            <div class="sub">Pengembangan Diri dan Kemampuan</div>
            <table class="meta">
                <tr><td><strong>Nama Ekskur</strong></td><td>: ${this.escapeHtml(ek.nama_ekskur || '-')}</td></tr>
                <tr><td><strong>Pembina</strong></td><td>: ${this.escapeHtml(ek.pembina_nama || '-')}</td></tr>
                <tr><td><strong>Tanggal Kegiatan</strong></td><td>: ${this.escapeHtml(j.tanggal || '-')}</td></tr>
                <tr><td><strong>Judul / Materi</strong></td><td>: ${this.escapeHtml(j.judul_kegiatan || '-')}</td></tr>
                <tr><td><strong>Kehadiran</strong></td><td>: Hadir ${j.hadir || 0} • Izin ${j.izin || 0} • Sakit ${j.sakit || 0} • Alpha ${j.alpha || 0}</td></tr>
            </table>
            <div style="font-weight:700;margin-bottom:6px;">Uraian / Catatan Kegiatan:</div>
            <div class="box">${this.escapeHtml(j.catatan || '-')}</div>
            ${fotosHtml}
            <div style="font-weight:700;margin-bottom:6px;">Daftar Hadir &amp; Catatan Peserta:</div>
            <table class="tbl">
                <thead><tr><th style="text-align:center;width:36px;">No</th><th>NIS</th><th>Nama Peserta</th><th style="text-align:center;">Kelas</th><th style="text-align:center;">Status</th><th>Catatan Pembina</th></tr></thead>
                <tbody>${attRows}</tbody>
            </table>
            <div class="sign"><div class="sign-box">Pembina Ekskur,<br><br><br><br><strong>${this.escapeHtml(ek.pembina_nama || '')}</strong></div></div>
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
        w.document.close();
    },

    // =========================================================================
    // LAPORAN IBADAH (DATA IBADAH, REKAP, MATRIX + EXPORT PDF)
    // =========================================================================
    _ibadahReport: null,
    _ibadahActiveTab: 'data',

    renderLaporanIbadah($content) {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const todayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
        const firstDayStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
        const scope = (window.ModuleRBAC && ModuleRBAC.data) ? ModuleRBAC.getScope('laporan_ibadah') : 'all';

        const scopeBanner = scope === 'homeroom'
            ? `<div style="margin-bottom:12px; padding:10px 14px; border-radius:10px; background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; font-size:0.82rem; font-weight:600;">📌 Mode Wali Kelas: Menampilkan laporan ibadah murid pada kelas wali Anda.</div>`
            : (scope === 'self'
                ? `<div style="margin-bottom:12px; padding:10px 14px; border-radius:10px; background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; font-size:0.82rem; font-weight:600;">📌 Mode Diri Sendiri: Menampilkan laporan ibadah akun Anda.</div>`
                : '');

        $content.html(`
            <div class="acad-card" style="margin-bottom:16px;">
                <div class="acad-card-header" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div>
                        <h3 class="acad-card-title" style="margin:0;">🕌 Laporan Ibadah Harian (PTK &amp; Murid)</h3>
                        <div style="font-size:0.8rem; color:#64748b; margin-top:2px;">Monitoring Sholat 5 Waktu (Masjid / GSG / Rumah), Tilawah (QS/Surah), Dzikir, dan Tadabbur</div>
                    </div>
                    <button type="button" class="btn-acad" onclick="Curriculum.exportIbadahPDF()" style="background:#ef4444; color:#fff; border:none; padding:9px 16px; border-radius:9px; font-weight:700; display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
                        🖨️ Export PDF
                    </button>
                </div>
                <div class="acad-card-body">
                    ${scopeBanner}
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px; align-items:end;">
                        <div>
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Dari Tanggal</label>
                            <input type="date" id="ibTglAwal" class="form-control" value="${firstDayStr}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;">
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Sampai Tanggal</label>
                            <input type="date" id="ibTglAkhir" class="form-control" value="${todayStr}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;">
                        </div>
                        <div style="${scope === 'all' ? '' : 'display:none;'}">
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Kategori</label>
                            <select id="ibTipe" class="form-control" onchange="Curriculum.onIbadahTipeChange()" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;">
                                <option value="all">Semua (Murid &amp; PTK)</option>
                                <option value="student">Murid</option>
                                <option value="ptk">PTK / Guru</option>
                            </select>
                        </div>
                        <div id="ibKelasWrap" style="${scope === 'self' ? 'display:none;' : ''}">
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Kelas (Murid)</label>
                            <select id="ibKelas" class="form-control" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;">
                                <option value="">Semua Kelas</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block; font-size:0.75rem; font-weight:700; color:#475569; margin-bottom:4px;">Cari Nama / NIS</label>
                            <input type="text" id="ibSearchNama" class="form-control" placeholder="Ketik nama..." onkeydown="if(event.key==='Enter'){Curriculum.loadLaporanIbadah();}" style="width:100%; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;">
                        </div>
                        <div>
                            <button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.loadLaporanIbadah()" style="width:100%; padding:9px 14px; border-radius:8px; font-weight:700; cursor:pointer;">
                                🔍 Tampilkan
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- KPI Strip -->
            <div id="ibKpiStrip" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:12px; margin-bottom:16px;"></div>

            <!-- Tabs Card -->
            <div class="acad-card">
                <div style="display:flex; gap:6px; padding:12px 16px 0; border-bottom:1px solid #e2e8f0; flex-wrap:wrap;">
                    <button type="button" class="ib-tab-btn" data-tab="data" onclick="Curriculum.switchIbadahTab('data')" style="padding:10px 16px; border:none; border-bottom:3px solid transparent; background:none; font-weight:700; font-size:0.86rem; cursor:pointer; color:#64748b;">📋 Data Ibadah</button>
                    <button type="button" class="ib-tab-btn" data-tab="rekap" onclick="Curriculum.switchIbadahTab('rekap')" style="padding:10px 16px; border:none; border-bottom:3px solid transparent; background:none; font-weight:700; font-size:0.86rem; cursor:pointer; color:#64748b;">📊 Rekap Ibadah</button>
                    <button type="button" class="ib-tab-btn" data-tab="matrix" onclick="Curriculum.switchIbadahTab('matrix')" style="padding:10px 16px; border:none; border-bottom:3px solid transparent; background:none; font-weight:700; font-size:0.86rem; cursor:pointer; color:#64748b;">🗓️ Matrix Ibadah</button>
                </div>
                <div class="acad-card-body" id="ibTabBody">
                    <div style="text-align:center; padding:40px; color:#64748b;">Memuat laporan ibadah...</div>
                </div>
            </div>
        `);

        this._ibadahActiveTab = 'data';
        this.loadLaporanIbadah();
    },

    onIbadahTipeChange() {
        const tipe = $('#ibTipe').val();
        if (tipe === 'ptk') {
            $('#ibKelas').val('');
            $('#ibKelasWrap').hide();
        } else {
            $('#ibKelasWrap').show();
        }
    },

    switchIbadahTab(tab) {
        this._ibadahActiveTab = tab || 'data';
        $('.ib-tab-btn').each((_, el) => {
            const active = $(el).data('tab') === this._ibadahActiveTab;
            $(el).css({
                'border-bottom-color': active ? '#059669' : 'transparent',
                'color': active ? '#059669' : '#64748b'
            });
        });
        this._renderIbadahTabContent();
    },

    loadLaporanIbadah() {
        const tglAwal = $('#ibTglAwal').val() || '';
        const tglAkhir = $('#ibTglAkhir').val() || '';
        const tipe = $('#ibTipe').val() || 'all';
        const kelas = $('#ibKelas').val() || '';
        const q = ($('#ibSearchNama').val() || '').trim();

        $('#ibTabBody').html('<div style="text-align:center; padding:40px; color:#64748b;">Memuat data laporan ibadah...</div>');

        const qs = new URLSearchParams({
            action: 'report',
            tanggal_awal: tglAwal,
            tanggal_akhir: tglAkhir,
            tipe: tipe,
            kelas: kelas,
            q: q
        }).toString();

        this.api('ibadah.php?' + qs).done(res => {
            if (!res || !res.success || !res.data) {
                $('#ibTabBody').html(`<div style="text-align:center; padding:36px; color:#ef4444;">${this.escapeHtml(res?.message || 'Gagal memuat laporan ibadah.')}</div>`);
                return;
            }
            this._ibadahReport = res.data;

            // Populate class dropdown once/preserve selection
            const $kelas = $('#ibKelas');
            const curKelas = $kelas.val();
            const classes = Array.isArray(res.data.classes) ? res.data.classes : [];
            const opts = ['<option value="">Semua Kelas</option>'].concat(
                classes.map(c => `<option value="${this.escapeHtml(c)}" ${c === curKelas ? 'selected' : ''}>${this.escapeHtml(c)}</option>`)
            );
            $kelas.html(opts.join(''));

            // Render KPI Strip
            const s = res.data.summary || {};
            $('#ibKpiStrip').html(`
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:14px 16px;">
                    <div style="font-size:0.72rem; font-weight:700; color:#64748b; text-transform:uppercase;">Pengisi Aktif</div>
                    <div style="font-size:1.45rem; font-weight:900; color:#0f172a; margin-top:2px;">${s.pengisi_aktif || 0} <span style="font-size:0.82rem; font-weight:600; color:#64748b;">/ ${s.total_peserta || 0}</span></div>
                    <div style="font-size:0.72rem; color:#64748b;">${s.total_entri || 0} entri harian</div>
                </div>
                <div style="background:#fff; border:1px solid #bbf7d0; border-radius:14px; padding:14px 16px;">
                    <div style="font-size:0.72rem; font-weight:700; color:#15803d; text-transform:uppercase;">Sholat 5 Waktu</div>
                    <div style="font-size:1.45rem; font-weight:900; color:#059669; margin-top:2px;">${s.total_sholat || 0}</div>
                    <div style="font-size:0.72rem; color:#047857;">🕌 Masjid: <strong>${s.total_masjid || 0}</strong> • 🏛️ GSG: <strong>${s.total_gsg || 0}</strong> • 🏠 Rumah: <strong>${s.total_rumah || 0}</strong></div>
                </div>
                <div style="background:#fff; border:1px solid #a7f3d0; border-radius:14px; padding:14px 16px;">
                    <div style="font-size:0.72rem; font-weight:700; color:#047857; text-transform:uppercase;">Tilawah Al-Qur'an</div>
                    <div style="font-size:1.45rem; font-weight:900; color:#047857; margin-top:2px;">${s.total_tilawah || 0}</div>
                    <div style="font-size:0.72rem; color:#64748b;">Total hari tilawah</div>
                </div>
                <div style="background:#fff; border:1px solid #bfdbfe; border-radius:14px; padding:14px 16px;">
                    <div style="font-size:0.72rem; font-weight:700; color:#1d4ed8; text-transform:uppercase;">Dzikir &amp; Tadabbur</div>
                    <div style="font-size:1.45rem; font-weight:900; color:#2563eb; margin-top:2px;">${s.total_dzikir || 0} <span style="font-size:0.9rem; color:#7c3aed;">/ ${s.total_tadabbur || 0}</span></div>
                    <div style="font-size:0.72rem; color:#64748b;">📿 Dzikir • 🌿 Tadabbur</div>
                </div>
                <div style="background:#fff; border:1px solid #fde68a; border-radius:14px; padding:14px 16px;">
                    <div style="font-size:0.72rem; font-weight:700; color:#b45309; text-transform:uppercase;">Rata-rata Capaian</div>
                    <div style="font-size:1.45rem; font-weight:900; color:#d97706; margin-top:2px;">${s.rata_capaian_pct || 0}%</div>
                    <div style="font-size:0.72rem; color:#64748b;">Periode ${res.data.filters?.total_hari || 1} hari</div>
                </div>
            `);

            this.switchIbadahTab(this._ibadahActiveTab);
        }).fail(() => {
            $('#ibTabBody').html('<div style="text-align:center; padding:36px; color:#ef4444;">Gagal menghubungi server untuk memuat laporan ibadah.</div>');
        });
    },

    _ibadahSholatBadge(checked, loc) {
        if (!checked) return '<span style="color:#cbd5e1; font-weight:700;">—</span>';
        if (loc === 'gsg') {
            return '<span style="display:inline-block; padding:2px 7px; border-radius:99px; background:#ede9fe; color:#6d28d9; font-size:0.71rem; font-weight:700; white-space:nowrap;">🏛️ GSG</span>';
        }
        if (loc === 'rumah') {
            return '<span style="display:inline-block; padding:2px 7px; border-radius:99px; background:#e0f2fe; color:#0369a1; font-size:0.71rem; font-weight:700; white-space:nowrap;">🏠 Rumah</span>';
        }
        return '<span style="display:inline-block; padding:2px 7px; border-radius:99px; background:#dcfce7; color:#15803d; font-size:0.71rem; font-weight:700; white-space:nowrap;">🕌 Masjid</span>';
    },

    _renderIbadahTabContent() {
        const d = this._ibadahReport;
        const $body = $('#ibTabBody');
        if (!d) return;

        const tab = this._ibadahActiveTab;
        if (tab === 'data') {
            const rows = d.data || [];
            if (!rows.length) {
                $body.html('<div style="text-align:center; padding:42px; color:#94a3b8;">Belum ada data checklist ibadah pada rentang tanggal dan filter yang dipilih.</div>');
                return;
            }
            const tbody = rows.map((r, idx) => `
                <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td style="white-space:nowrap; font-weight:600;">${this.escapeHtml(r.tanggal)}</td>
                    <td>
                        <div style="font-weight:700; color:#0f172a;">${this.escapeHtml(r.nama)}</div>
                        <div style="font-size:0.72rem; color:#64748b;">${this.escapeHtml(r.identifier || '')}</div>
                    </td>
                    <td style="text-align:center;"><span style="padding:2px 8px; border-radius:99px; font-size:0.7rem; font-weight:700; background:${r.actor_type === 'ptk' ? '#ede9fe' : '#e0f2fe'}; color:${r.actor_type === 'ptk' ? '#6d28d9' : '#0369a1'};">${this.escapeHtml(r.actor_label)}</span></td>
                    <td style="text-align:center;">${this.escapeHtml(r.group_label || '-')}</td>
                    <td style="text-align:center; font-weight:700;">${this.escapeHtml(r.jenis_kelamin)}</td>
                    <td style="text-align:center;">${this._ibadahSholatBadge(r.subuh, r.subuh_loc)}</td>
                    <td style="text-align:center;">${this._ibadahSholatBadge(r.dzuhur, r.dzuhur_loc)}</td>
                    <td style="text-align:center;">${this._ibadahSholatBadge(r.ashar, r.ashar_loc)}</td>
                    <td style="text-align:center;">${this._ibadahSholatBadge(r.maghrib, r.maghrib_loc)}</td>
                    <td style="text-align:center;">${this._ibadahSholatBadge(r.isya, r.isya_loc)}</td>
                    <td style="text-align:center;">
                        ${r.tilawah ? `<div style="font-weight:800; color:#059669;">✓</div>${r.tilawah_surah ? `<div style="font-size:0.68rem; color:#047857; font-weight:600; max-width:130px; margin:2px auto 0; line-height:1.25;">${this.escapeHtml(r.tilawah_surah)}</div>` : ''}` : '<span style="font-weight:800; color:#cbd5e1;">—</span>'}
                    </td>
                    <td style="text-align:center; font-weight:800; color:${r.dzikir ? '#0284c7' : '#cbd5e1'};">${r.dzikir ? '✓' : '—'}</td>
                    <td style="text-align:center; font-weight:800; color:${r.tadabbur ? '#7c3aed' : '#cbd5e1'};">${r.tadabbur ? '✓' : '—'}</td>
                    <td style="text-align:center;"><span style="padding:3px 8px; border-radius:99px; font-size:0.74rem; font-weight:800; background:${r.is_haid ? '#fdf2f8' : (r.total_score >= 8 ? '#dcfce7' : (r.total_score >= 5 ? '#fef3c7' : '#fee2e2'))}; color:${r.is_haid ? '#be185d' : (r.total_score >= 8 ? '#15803d' : (r.total_score >= 5 ? '#b45309' : '#dc2626'))};">${r.is_haid ? '🌸 Haid ' : ''}${r.total_score}/${r.max_score || 8}</span></td>
                </tr>
            `).join('');

            $body.html(`
                <div class="data-table-wrapper" style="overflow-x:auto;">
                    <table class="data-table" style="min-width:1080px;">
                        <thead>
                            <tr>
                                <th style="width:42px; text-align:center;">No</th>
                                <th>Tanggal</th>
                                <th>Nama</th>
                                <th style="text-align:center;">Tipe</th>
                                <th style="text-align:center;">Kelas / Jabatan</th>
                                <th style="text-align:center;">JK</th>
                                <th style="text-align:center;">Subuh</th>
                                <th style="text-align:center;">Dzuhur</th>
                                <th style="text-align:center;">Ashar</th>
                                <th style="text-align:center;">Maghrib</th>
                                <th style="text-align:center;">Isya</th>
                                <th style="text-align:center;">Tilawah</th>
                                <th style="text-align:center;">Dzikir</th>
                                <th style="text-align:center;">Tadabbur</th>
                                <th style="text-align:center;">Skor</th>
                            </tr>
                        </thead>
                        <tbody>${tbody}</tbody>
                    </table>
                </div>
            `);
            return;
        }

        if (tab === 'rekap') {
            const rows = d.rekap || [];
            if (!rows.length) {
                $body.html('<div style="text-align:center; padding:42px; color:#94a3b8;">Tidak ada peserta yang sesuai dengan filter.</div>');
                return;
            }
            const totalHari = d.filters?.total_hari || 1;
            const tbody = rows.map((r, idx) => `
                <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td>
                        <div style="font-weight:700; color:#0f172a;">${this.escapeHtml(r.nama)}</div>
                        <div style="font-size:0.72rem; color:#64748b;">${this.escapeHtml(r.identifier || '')}</div>
                    </td>
                    <td style="text-align:center;"><span style="padding:2px 8px; border-radius:99px; font-size:0.7rem; font-weight:700; background:${r.actor_type === 'ptk' ? '#ede9fe' : '#e0f2fe'}; color:${r.actor_type === 'ptk' ? '#6d28d9' : '#0369a1'};">${this.escapeHtml(r.actor_label)}</span></td>
                    <td style="text-align:center;">${this.escapeHtml(r.group_label || '-')}</td>
                    <td style="text-align:center; font-weight:700;">${this.escapeHtml(r.jenis_kelamin)}</td>
                    <td style="text-align:center; font-weight:700;">${r.hari_mengisi}/${totalHari}</td>
                    <td style="text-align:center;">${r.sholat_subuh}</td>
                    <td style="text-align:center;">${r.sholat_dzuhur}</td>
                    <td style="text-align:center;">${r.sholat_ashar}</td>
                    <td style="text-align:center;">${r.sholat_maghrib}</td>
                    <td style="text-align:center;">${r.sholat_isya}</td>
                    <td style="text-align:center; font-weight:700; color:#15803d;">${r.total_masjid}</td>
                    <td style="text-align:center; font-weight:700; color:#6d28d9;">${r.total_gsg || 0}</td>
                    <td style="text-align:center; font-weight:700; color:#0369a1;">${r.total_rumah}</td>
                    <td style="text-align:center; font-weight:700; color:#047857;">${r.total_tilawah}</td>
                    <td style="text-align:center; font-weight:700; color:#1d4ed8;">${r.total_dzikir}</td>
                    <td style="text-align:center; font-weight:700; color:#6d28d9;">${r.total_tadabbur}</td>
                    <td style="text-align:center;">
                        <span style="padding:3px 9px; border-radius:99px; font-size:0.74rem; font-weight:800; background:${r.persentase >= 80 ? '#dcfce7' : (r.persentase >= 50 ? '#fef3c7' : '#fee2e2')}; color:${r.persentase >= 80 ? '#15803d' : (r.persentase >= 50 ? '#b45309' : '#dc2626')};">${r.persentase}%</span>
                    </td>
                </tr>
            `).join('');

            $body.html(`
                <div class="data-table-wrapper" style="overflow-x:auto;">
                    <table class="data-table" style="min-width:1120px;">
                        <thead>
                            <tr>
                                <th style="width:42px; text-align:center;">No</th>
                                <th>Nama</th>
                                <th style="text-align:center;">Tipe</th>
                                <th style="text-align:center;">Kelas / Jabatan</th>
                                <th style="text-align:center;">JK</th>
                                <th style="text-align:center;">Hari Isi</th>
                                <th style="text-align:center;">Subuh</th>
                                <th style="text-align:center;">Dzuhur</th>
                                <th style="text-align:center;">Ashar</th>
                                <th style="text-align:center;">Maghrib</th>
                                <th style="text-align:center;">Isya</th>
                                <th style="text-align:center;">🕌 Masjid</th>
                                <th style="text-align:center;">🏛️ GSG</th>
                                <th style="text-align:center;">🏠 Rumah</th>
                                <th style="text-align:center;">Tilawah</th>
                                <th style="text-align:center;">Dzikir</th>
                                <th style="text-align:center;">Tadabbur</th>
                                <th style="text-align:center;">Capaian</th>
                            </tr>
                        </thead>
                        <tbody>${tbody}</tbody>
                    </table>
                </div>
            `);
            return;
        }

        // TAB: MATRIX IBADAH
        const dates = d.dates || [];
        const rows = d.matrix || [];
        if (!rows.length) {
            $body.html('<div style="text-align:center; padding:42px; color:#94a3b8;">Tidak ada peserta yang sesuai dengan filter.</div>');
            return;
        }

        const dateHeaders = dates.map(dt => {
            const dayNum = dt.substring(8, 10);
            const monNum = dt.substring(5, 7);
            return `<th style="text-align:center; min-width:44px; padding:6px 3px; font-size:0.7rem;" title="${this.escapeHtml(dt)}">${dayNum}/${monNum}</th>`;
        }).join('');

        const tbody = rows.map((r, idx) => {
            const cellsHtml = dates.map(dt => {
                const c = (r.cells && r.cells[dt]) ? r.cells[dt] : null;
                if (!c) {
                    return `<td style="text-align:center; background:#f8fafc; color:#cbd5e1; font-size:0.7rem; padding:5px 2px;">·</td>`;
                }
                if (c.h) {
                    const tipH = `${dt} | Mode Annisa' (Haid / Uzur Syar'i) | Dzikir: ${c.d ? 'Ya' : 'Tidak'} | Tadabbur: ${c.b ? 'Ya' : 'Tidak'}`;
                    return `<td title="${this.escapeHtml(tipH)}" style="text-align:center; background:#fdf2f8; color:#be185d; padding:4px 2px; line-height:1.15; border-left:1px solid #f9a8d4;"><div style="font-size:0.8rem;">🌸</div><div style="font-size:0.58rem;font-weight:700;">${c.sc}/${c.mx||2}</div></td>`;
                }
                const bg = c.sc >= 8 ? '#bbf7d0' : (c.sc >= 5 ? '#dcfce7' : '#fef3c7');
                const fg = c.sc >= 5 ? '#166534' : '#92400e';
                const flags = `${c.t ? 'T' : ''}${c.d ? 'D' : ''}${c.b ? 'B' : ''}`;
                const tip = `${dt} | Sholat: ${c.s}/5 (Masjid ${c.m}, GSG ${c.g || 0}, Rumah ${c.r}) | Tilawah: ${c.t ? (c.ts ? c.ts : 'Ya') : 'Tidak'} | Dzikir: ${c.d ? 'Ya' : 'Tidak'} | Tadabbur: ${c.b ? 'Ya' : 'Tidak'}`;
                return `
                    <td title="${this.escapeHtml(tip)}" style="text-align:center; background:${bg}; color:${fg}; padding:4px 2px; line-height:1.15; border-left:1px solid #e2e8f0;">
                        <div style="font-size:0.72rem; font-weight:800;">${c.s}/5</div>
                        <div style="font-size:0.58rem; font-weight:700; opacity:0.85;">${flags || '—'}</div>
                    </td>
                `;
            }).join('');

            return `
                <tr>
                    <td style="text-align:center; position:sticky; left:0; background:#fff; z-index:2;">${idx + 1}</td>
                    <td style="position:sticky; left:36px; background:#fff; z-index:2; min-width:170px; box-shadow:2px 0 4px rgba(0,0,0,0.04);">
                        <div style="font-weight:700; font-size:0.8rem; color:#0f172a; white-space:nowrap;">${this.escapeHtml(r.nama)}</div>
                        <div style="font-size:0.68rem; color:#64748b;">${this.escapeHtml(r.group_label || '-')} • ${this.escapeHtml(r.actor_label)} (${this.escapeHtml(r.jenis_kelamin)})</div>
                    </td>
                    ${cellsHtml}
                    <td style="text-align:center; font-weight:700; background:#f0fdf4; color:#15803d; white-space:nowrap; font-size:0.74rem;">${r.total_masjid}/${r.total_gsg || 0}/${r.total_rumah}</td>
                    <td style="text-align:center; font-weight:800; background:#eff6ff; color:#1d4ed8; font-size:0.76rem;">${r.persentase}%</td>
                </tr>
            `;
        }).join('');

        $body.html(`
            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-bottom:10px; font-size:0.74rem; color:#475569;">
                <span style="font-weight:700;">Keterangan Matrix:</span>
                <span><span style="display:inline-block; width:12px; height:12px; border-radius:3px; background:#bbf7d0; border:1px solid #86efac; vertical-align:middle;"></span> 8/8 Lengkap</span>
                <span><span style="display:inline-block; width:12px; height:12px; border-radius:3px; background:#dcfce7; border:1px solid #bbf7d0; vertical-align:middle;"></span> 5–7/8 Baik</span>
                <span><span style="display:inline-block; width:12px; height:12px; border-radius:3px; background:#fef3c7; border:1px solid #fde68a; vertical-align:middle;"></span> 1–4/8 Sebagian</span>
                <span><span style="display:inline-block; width:12px; height:12px; border-radius:3px; background:#f8fafc; border:1px solid #e2e8f0; vertical-align:middle;"></span> Belum Isi</span>
                <span style="margin-left:auto; color:#64748b;">Kode: <strong>5/5</strong> = Sholat, <strong>T</strong> = Tilawah, <strong>D</strong> = Dzikir, <strong>B</strong> = Tadabbur, <strong>M/G/R</strong> = Masjid/GSG/Rumah</span>
            </div>
            <div class="data-table-wrapper" style="overflow-x:auto;">
                <table class="data-table" style="border-collapse:separate; border-spacing:0;">
                    <thead>
                        <tr>
                            <th style="width:36px; text-align:center; position:sticky; left:0; background:#f8fafc; z-index:3;">No</th>
                            <th style="min-width:170px; position:sticky; left:36px; background:#f8fafc; z-index:3; box-shadow:2px 0 4px rgba(0,0,0,0.04);">Nama / Kelas</th>
                            ${dateHeaders}
                            <th style="text-align:center; min-width:64px; background:#dcfce7; color:#15803d;">M/G/R</th>
                            <th style="text-align:center; min-width:54px; background:#dbeafe; color:#1e40af;">%</th>
                        </tr>
                    </thead>
                    <tbody>${tbody}</tbody>
                </table>
            </div>
        `);
    },

    exportIbadahPDF() {
        const d = this._ibadahReport;
        if (!d) {
            this.toast('Peringatan', 'Data laporan belum dimuat.', 'warning');
            return;
        }
        const schoolName = (window.CURRICULUM_CONFIG && window.CURRICULUM_CONFIG.school && window.CURRICULUM_CONFIG.school.nama) || 'E-Portal Sekolah';
        const f = d.filters || {};
        const s = d.summary || {};
        const tab = this._ibadahActiveTab || 'data';
        const tabLabel = tab === 'rekap' ? 'REKAPITULASI IBADAH' : (tab === 'matrix' ? 'MATRIX IBADAH HARIAN' : 'DATA CHECKLIST IBADAH');
        const tipeLabel = f.tipe === 'student' ? 'Murid' : (f.tipe === 'ptk' ? 'PTK / Guru' : 'Semua (Murid & PTK)');

        let tableHtml = '';
        if (tab === 'data') {
            const rows = d.data || [];
            const fmtS = (chk, loc) => !chk ? '-' : (loc === 'gsg' ? '<span class="b-g">GSG</span>' : (loc === 'rumah' ? '<span class="b-r">Rumah</span>' : '<span class="b-m">Masjid</span>'));
            tableHtml = `
                <table>
                    <thead>
                        <tr>
                            <th>No</th><th>Tanggal</th><th style="text-align:left;">Nama</th><th>Tipe</th><th>Kelas/Jabatan</th><th>JK</th>
                            <th>Subuh</th><th>Dzuhur</th><th>Ashar</th><th>Maghrib</th><th>Isya</th>
                            <th>Tilawah</th><th>Dzikir</th><th>Tadabbur</th><th>Skor</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.length ? rows.map((r, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td style="white-space:nowrap;">${this.escapeHtml(r.tanggal)}</td>
                                <td style="text-align:left; font-weight:700;">${this.escapeHtml(r.nama)}</td>
                                <td>${this.escapeHtml(r.actor_label)}</td>
                                <td>${this.escapeHtml(r.group_label || '-')}</td>
                                <td>${this.escapeHtml(r.jenis_kelamin)}</td>
                                <td>${fmtS(r.subuh, r.subuh_loc)}</td>
                                <td>${fmtS(r.dzuhur, r.dzuhur_loc)}</td>
                                <td>${fmtS(r.ashar, r.ashar_loc)}</td>
                                <td>${fmtS(r.maghrib, r.maghrib_loc)}</td>
                                <td>${fmtS(r.isya, r.isya_loc)}</td>
                                <td>${r.tilawah ? ('✓' + (r.tilawah_surah ? '<br><small>' + this.escapeHtml(r.tilawah_surah) + '</small>' : '')) : '-'}</td>
                                <td>${r.dzikir ? '✓' : '-'}</td>
                                <td>${r.tadabbur ? '✓' : '-'}</td>
                                <td><strong>${r.total_score}/8</strong></td>
                            </tr>
                        `).join('') : '<tr><td colspan="15" style="padding:18px; color:#64748b;">Tidak ada data ibadah pada periode ini.</td></tr>'}
                    </tbody>
                </table>
            `;
        } else if (tab === 'rekap') {
            const rows = d.rekap || [];
            const totalHari = f.total_hari || 1;
            tableHtml = `
                <table>
                    <thead>
                        <tr>
                            <th>No</th><th style="text-align:left;">Nama</th><th>Tipe</th><th>Kelas/Jabatan</th><th>JK</th>
                            <th>Hari Isi</th><th>Subuh</th><th>Dzuhur</th><th>Ashar</th><th>Maghrib</th><th>Isya</th>
                            <th>Masjid</th><th>GSG</th><th>Rumah</th><th>Tilawah</th><th>Dzikir</th><th>Tadabbur</th><th>Capaian</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.length ? rows.map((r, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td style="text-align:left; font-weight:700;">${this.escapeHtml(r.nama)}</td>
                                <td>${this.escapeHtml(r.actor_label)}</td>
                                <td>${this.escapeHtml(r.group_label || '-')}</td>
                                <td>${this.escapeHtml(r.jenis_kelamin)}</td>
                                <td>${r.hari_mengisi}/${totalHari}</td>
                                <td>${r.sholat_subuh}</td>
                                <td>${r.sholat_dzuhur}</td>
                                <td>${r.sholat_ashar}</td>
                                <td>${r.sholat_maghrib}</td>
                                <td>${r.sholat_isya}</td>
                                <td class="b-m">${r.total_masjid}</td>
                                <td class="b-g">${r.total_gsg || 0}</td>
                                <td class="b-r">${r.total_rumah}</td>
                                <td>${r.total_tilawah}</td>
                                <td>${r.total_dzikir}</td>
                                <td>${r.total_tadabbur}</td>
                                <td><strong>${r.persentase}%</strong></td>
                            </tr>
                        `).join('') : '<tr><td colspan="18" style="padding:18px; color:#64748b;">Tidak ada data rekap.</td></tr>'}
                    </tbody>
                </table>
            `;
        } else {
            const dates = d.dates || [];
            const rows = d.matrix || [];
            tableHtml = `
                <div style="font-size:9px; color:#475569; margin-bottom:6px;">Kode Sel: <strong>5/5</strong> = Jumlah Sholat, <strong>T</strong> = Tilawah, <strong>D</strong> = Dzikir, <strong>B</strong> = Tadabbur, <strong>M/G/R</strong> = Masjid/GSG/Rumah</div>
                <table class="matrix-tbl">
                    <thead>
                        <tr>
                            <th>No</th>
                            <th style="text-align:left; min-width:120px;">Nama</th>
                            <th>Kls/Jab</th>
                            ${dates.map(dt => `<th>${dt.substring(8, 10)}</th>`).join('')}
                            <th>M/G/R</th>
                            <th>%</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.length ? rows.map((r, i) => `
                            <tr>
                                <td>${i + 1}</td>
                                <td style="text-align:left; font-weight:700;">${this.escapeHtml(r.nama)}</td>
                                <td>${this.escapeHtml(r.group_label || '-')}</td>
                                ${dates.map(dt => {
                                    const c = (r.cells && r.cells[dt]) ? r.cells[dt] : null;
                                    if (!c) return '<td style="color:#cbd5e1;">·</td>';
                                    const cls = c.sc >= 8 ? 'c-full' : (c.sc >= 5 ? 'c-good' : 'c-part');
                                    const fl = `${c.t ? 'T' : ''}${c.d ? 'D' : ''}${c.b ? 'B' : ''}`;
                                    return `<td class="${cls}"><div>${c.s}/5</div><div style="font-size:7px;">${fl || '-'}</div></td>`;
                                }).join('')}
                                <td>${r.total_masjid}/${r.total_gsg || 0}/${r.total_rumah}</td>
                                <td><strong>${r.persentase}%</strong></td>
                            </tr>
                        `).join('') : `<tr><td colspan="${dates.length + 5}" style="padding:18px; color:#64748b;">Tidak ada data matrix.</td></tr>`}
                    </tbody>
                </table>
            `;
        }

        const w = window.open('', '_blank', 'width=1180,height=780');
        w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><title>${tabLabel} — ${this.escapeHtml(schoolName)}</title><style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 14px; }
            .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; display:flex; justify-content:space-between; align-items:flex-end; }
            .kop h2 { margin: 0; font-size: 16px; text-transform: uppercase; letter-spacing: 0.02em; }
            .kop .sub { font-size: 12px; font-weight: 700; color: #059669; margin-top: 2px; }
            .meta { font-size: 10.5px; color: #334155; margin-bottom: 10px; display:flex; flex-wrap:wrap; gap:14px; }
            .kpi { display:flex; gap:10px; margin-bottom:12px; }
            .kpi-item { flex:1; border:1px solid #cbd5e1; border-radius:6px; padding:6px 10px; background:#f8fafc; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
            .kpi-item .lbl { font-size:9px; text-transform:uppercase; color:#64748b; font-weight:700; }
            .kpi-item .val { font-size:13px; font-weight:800; color:#0f172a; margin-top:2px; }
            table { width: 100%; border-collapse: collapse; font-size: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 5px 5px; text-align: center; }
            th { background: #f1f5f9 !important; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .matrix-tbl th, .matrix-tbl td { padding: 3px 2px; font-size: 8.5px; }
            .b-m { background: #dcfce7 !important; color: #15803d; font-weight: 700; border-radius: 4px; padding: 1px 5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .b-g { background: #ede9fe !important; color: #6d28d9; font-weight: 700; border-radius: 4px; padding: 1px 5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .b-r { background: #e0f2fe !important; color: #0369a1; font-weight: 700; border-radius: 4px; padding: 1px 5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .c-full { background: #bbf7d0 !important; color: #166534; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .c-good { background: #dcfce7 !important; color: #166534; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .c-part { background: #fef3c7 !important; color: #92400e; font-weight: 700; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .footer-sign { margin-top: 22px; display:flex; justify-content:flex-end; font-size: 10.5px; }
        </style></head><body>
            <div class="kop">
                <div>
                    <h2>${this.escapeHtml(schoolName)}</h2>
                    <div class="sub">${tabLabel} — E-ACADEMIC</div>
                </div>
                <div style="text-align:right; font-size:10px; color:#475569;">
                    Dicetak: ${new Date().toLocaleString('id-ID')}
                </div>
            </div>
            <div class="meta">
                <span><strong>Periode:</strong> ${this.escapeHtml(f.tanggal_awal || '-')} s.d. ${this.escapeHtml(f.tanggal_akhir || '-')} (${f.total_hari || 1} hari)</span>
                <span><strong>Kategori:</strong> ${this.escapeHtml(tipeLabel)}</span>
                ${f.kelas ? `<span><strong>Kelas:</strong> ${this.escapeHtml(f.kelas)}</span>` : ''}
                ${f.q ? `<span><strong>Pencarian Nama:</strong> "${this.escapeHtml(f.q)}"</span>` : ''}
            </div>
            <div class="kpi">
                <div class="kpi-item"><div class="lbl">Pengisi Aktif</div><div class="val">${s.pengisi_aktif || 0} / ${s.total_peserta || 0} (${s.total_entri || 0} entri)</div></div>
                <div class="kpi-item"><div class="lbl">Sholat 5 Waktu</div><div class="val">${s.total_sholat || 0} (Masjid ${s.total_masjid || 0} • GSG ${s.total_gsg || 0} • Rumah ${s.total_rumah || 0})</div></div>
                <div class="kpi-item"><div class="lbl">Tilawah / Dzikir / Tadabbur</div><div class="val">${s.total_tilawah || 0} / ${s.total_dzikir || 0} / ${s.total_tadabbur || 0}</div></div>
                <div class="kpi-item"><div class="lbl">Rata-rata Capaian</div><div class="val">${s.rata_capaian_pct || 0}%</div></div>
            </div>
            ${tableHtml}
            <div class="footer-sign">
                <div style="text-align:center; min-width:200px;">Mengetahui,<br>Penanggung Jawab / Kurikulum<br><br><br><br><strong>_______________________</strong></div>
            </div>
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
        w.document.close();
    },

    // ==============================================
    // FOTO SISWA (READ-ONLY GALLERY)
    // ==============================================
    renderFotoSiswa($container) {
        $container.html(`
            <div class="sch-card">
                <div class="sch-card-header" style="flex-wrap:wrap;gap:10px;">
                    <div>
                        <h3 style="margin:0;">Galeri Foto Siswa</h3>
                        <small style="color:var(--text-muted);">Data foto disinkronkan langsung dari Portal Admin (hanya lihat).</small>
                    </div>
                    <div id="fotoSiswaKpi" style="display:flex;gap:8px;flex-wrap:wrap;font-size:0.8rem;"></div>
                </div>
                <div class="sch-card-body">
                    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">
                        <select id="fotoFilterKelas" class="form-select" style="width:170px;"><option value="">Semua Kelas</option></select>
                        <select id="fotoFilterStatus" class="form-select" style="width:170px;">
                            <option value="all">Semua Status Foto</option>
                            <option value="has_photo">Sudah Ada Foto</option>
                            <option value="no_photo">Belum Ada Foto</option>
                        </select>
                        <input type="text" id="fotoFilterSearch" class="form-input" placeholder="🔍 Cari nama, NIS, atau NISN..." style="flex:1;min-width:200px;max-width:340px;">
                    </div>
                    <div id="fotoSiswaGridWrap"><div class="sch-empty"><h3>Memuat foto siswa...</h3></div></div>
                </div>
            </div>
        `);

        let searchTimer = null;
        $('#fotoFilterKelas, #fotoFilterStatus').on('change', () => this.loadFotoSiswa());
        $('#fotoFilterSearch').on('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => this.loadFotoSiswa(), 280);
        });

        this.loadFotoSiswa(true);
    },

    loadFotoSiswa(populateClasses = false) {
        const kelas = $('#fotoFilterKelas').val() || '';
        const filter = $('#fotoFilterStatus').val() || 'all';
        const search = $('#fotoFilterSearch').val() || '';
        const qs = $.param({ action: 'list', kelas, filter, search });

        this.api(`foto_siswa.php?${qs}`).done(res => {
            if (!res.success) {
                $('#fotoSiswaGridWrap').html('<div class="sch-empty"><h3>Gagal memuat data foto</h3></div>');
                return;
            }
            const d = res.data || {};
            if (populateClasses && Array.isArray(d.classes)) {
                const cur = $('#fotoFilterKelas').val() || '';
                let opts = '<option value="">Semua Kelas</option>';
                d.classes.forEach(c => { opts += `<option value="${this.escapeHtml(c)}">${this.escapeHtml(c)}</option>`; });
                $('#fotoFilterKelas').html(opts).val(cur);
            }
            const totalAll = d.total_all || 0;
            const totalWith = d.total_with_photo || 0;
            const totalWithout = Math.max(0, totalAll - totalWith);
            $('#fotoSiswaKpi').html(`
                <span style="background:#f1f5f9;color:#0f172a;padding:4px 10px;border-radius:999px;font-weight:700;">Total: ${totalAll}</span>
                <span style="background:#dcfce7;color:#15803d;padding:4px 10px;border-radius:999px;font-weight:700;">Ada Foto: ${totalWith}</span>
                <span style="background:#fee2e2;color:#b91c1c;padding:4px 10px;border-radius:999px;font-weight:700;">Belum Ada: ${totalWithout}</span>
            `);

            const items = d.items || [];
            if (!items.length) {
                $('#fotoSiswaGridWrap').html('<div class="sch-empty"><h3>Tidak ada siswa yang sesuai filter</h3></div>');
                return;
            }

            const html = '<div class="acad-photo-grid">' + items.map(s => {
                const initials = this.getInitials(s.nama);
                const imgHtml = s.has_photo
                    ? `<img class="acad-photo-img" src="${this.escapeHtml(s.foto_url)}" alt="${this.escapeHtml(s.nama)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"><div class="acad-photo-placeholder" style="display:none;">${this.escapeHtml(initials)}</div>`
                    : `<div class="acad-photo-placeholder">${this.escapeHtml(initials)}<span style="font-size:0.65rem;font-weight:500;margin-top:4px;opacity:.7;">Belum ada foto</span></div>`;
                const meta = `${this.escapeHtml(s.kelas || '-')} • NIS: ${this.escapeHtml(s.nis || '-')}`;
                const clickAttr = s.has_photo ? `onclick="Curriculum.previewFotoSiswa('${this.escapeHtml(s.foto_url).replace(/'/g, "\\'")}', '${this.escapeHtml(s.nama).replace(/'/g, "\\'")}', '${meta.replace(/'/g, "\\'")}')"` : '';
                return `<div class="acad-photo-card" ${clickAttr} style="${s.has_photo ? 'cursor:pointer;' : ''}">
                    ${imgHtml}
                    <div class="acad-photo-info">
                        <div class="acad-photo-name" title="${this.escapeHtml(s.nama)}">${this.escapeHtml(s.nama)}</div>
                        <div class="acad-photo-meta">${meta}</div>
                    </div>
                </div>`;
            }).join('') + '</div>';
            $('#fotoSiswaGridWrap').html(html);
        }).fail(() => {
            $('#fotoSiswaGridWrap').html('<div class="sch-empty"><h3>Gagal menghubungi server</h3></div>');
        });
    },

    previewFotoSiswa(url, nama, meta) {
        EModal.info({
            title: nama,
            message: `<div style="text-align:center;">
                <img src="${url}" alt="${this.escapeHtml(nama)}" style="max-width:100%;max-height:70vh;border-radius:10px;border:1px solid #e2e8f0;object-fit:contain;">
                <div style="margin-top:8px;font-size:0.85rem;color:#475569;">${meta}</div>
            </div>`
        });
    },

    // ==============================================
    // LAPORAN ANNISA' (HAID / UZUR SYAR'I — KHUSUS PEREMPUAN)
    // ==============================================
    renderLaporanAnnisa($content) {
        const now = new Date();
        const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        const today = this.getLocalDateStr();
        this._annisaState = { tab: 'rekap', data: null };

        $content.html(`
            <div class="acad-card" style="margin-bottom:16px;">
                <div class="acad-card-header" style="flex-wrap:wrap;gap:10px;">
                    <div>
                        <h3 style="color:#9d174d;">🌸 Laporan Annisa' (Haid / Uzur Syar'i)</h3>
                        <p class="acad-subtitle">Monitoring siklus haid murid putri &amp; PTK putri (peringatan otomatis jika &gt;15 hari / indikasi istihadhah).</p>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.printLaporanAnnisa()">🖨️ Cetak PDF</button>
                        <button type="button" class="btn-acad btn-acad-outline" onclick="Curriculum.exportLaporanAnnisaExcel()" style="color:#15803d;border-color:#86efac;">📥 Excel</button>
                    </div>
                </div>
                <div class="acad-card-body">
                    <div class="filter-bar" style="flex-wrap:wrap;gap:10px;margin-bottom:14px;">
                        <div class="filter-item"><label>Dari</label><input type="date" id="annDari" class="form-input-acad" value="${firstDay}"></div>
                        <div class="filter-item"><label>Sampai</label><input type="date" id="annSampai" class="form-input-acad" value="${today}"></div>
                        <div class="filter-item"><label>Kategori</label>
                            <select id="annTipe" class="form-select-acad">
                                <option value="all">Semua (Murid &amp; PTK Putri)</option>
                                <option value="student">Murid Putri</option>
                                <option value="ptk">PTK Putri</option>
                            </select>
                        </div>
                        <div class="filter-item"><label>Kelas</label><select id="annKelas" class="form-select-acad"><option value="">Semua Kelas</option></select></div>
                        <div class="filter-item"><label>Cari Nama</label><input type="text" id="annSearch" class="form-input-acad" placeholder="Nama / NIS..."></div>
                        <div class="filter-item" style="align-self:flex-end;"><button type="button" class="btn-acad btn-acad-primary" onclick="Curriculum.loadLaporanAnnisa()">🔍 Tampilkan</button></div>
                    </div>
                    <div id="annKpiWrap" style="margin-bottom:14px;"></div>
                    <div style="display:inline-flex;background:#fdf2f8;border:1px solid #fbcfe8;border-radius:10px;padding:3px;gap:3px;margin-bottom:12px;">
                        <button type="button" id="annTabData" onclick="Curriculum.switchAnnisaTab('data')" style="border:none;border-radius:7px;padding:6px 14px;font-size:0.8rem;font-weight:700;cursor:pointer;background:transparent;color:#9d174d;">📋 Data Harian</button>
                        <button type="button" id="annTabRekap" onclick="Curriculum.switchAnnisaTab('rekap')" style="border:none;border-radius:7px;padding:6px 14px;font-size:0.8rem;font-weight:700;cursor:pointer;background:#fff;color:#831843;box-shadow:0 1px 2px rgba(0,0,0,0.06);">📊 Rekapitulasi</button>
                        <button type="button" id="annTabMatrix" onclick="Curriculum.switchAnnisaTab('matrix')" style="border:none;border-radius:7px;padding:6px 14px;font-size:0.8rem;font-weight:700;cursor:pointer;background:transparent;color:#9d174d;">🗓️ Matriks Harian</button>
                    </div>
                    <div id="annBodyWrap"><div class="skeleton-module" style="height:180px;"></div></div>
                </div>
            </div>
        `);
        this.loadLaporanAnnisa(true);
    },

    switchAnnisaTab(tab) {
        this._annisaState.tab = tab;
        const setBtn = (id, active) => $(id).css({ background: active ? '#fff' : 'transparent', 'box-shadow': active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none', color: active ? '#831843' : '#9d174d' });
        setBtn('#annTabData', tab === 'data');
        setBtn('#annTabRekap', tab === 'rekap');
        setBtn('#annTabMatrix', tab === 'matrix');
        this._renderLaporanAnnisaTab();
    },

    loadLaporanAnnisa(populateClasses = false) {
        const qs = $.param({
            action: 'annisa_report',
            tanggal_awal: $('#annDari').val() || '',
            tanggal_akhir: $('#annSampai').val() || '',
            tipe: $('#annTipe').val() || 'all',
            kelas: $('#annKelas').val() || '',
            q: ($('#annSearch').val() || '').trim()
        });
        $('#annBodyWrap').html('<div class="skeleton-module" style="height:180px;"></div>');
        this.api(`ibadah.php?${qs}`).done(res => {
            if (!res || !res.success || !res.data) {
                $('#annBodyWrap').html('<div class="acad-empty"><h3>Gagal memuat laporan Annisa\'</h3></div>');
                return;
            }
            const d = res.data;
            this._annisaState.data = d;
            if (populateClasses && Array.isArray(d.classes)) {
                const cur = $('#annKelas').val() || '';
                $('#annKelas').html('<option value="">Semua Kelas</option>' + d.classes.map(c => `<option value="${this.escapeHtml(c)}">${this.escapeHtml(c)}</option>`).join('')).val(cur);
            }
            const s = d.summary || {};
            $('#annKpiWrap').html(`
                <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;">
                    <div style="background:#fdf2f8;border:1px solid #fbcfe8;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#9d174d;">TOTAL PEREMPUAN</div><div style="font-size:20px;font-weight:800;color:#831843;">${s.total_perempuan || 0}</div></div>
                    <div style="background:#fce7f3;border:1px solid #f9a8d4;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#be185d;">MELAPOR HAID</div><div style="font-size:20px;font-weight:800;color:#9d174d;">${s.total_melapor || 0}</div></div>
                    <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:#6d28d9;">TOTAL HARI HAID</div><div style="font-size:20px;font-weight:800;color:#4c1d95;">${s.total_hari_haid || 0} hari</div></div>
                    <div style="background:${(s.total_istihadhah_flag || 0) > 0 ? '#fee2e2' : '#f0fdf4'};border:1px solid ${(s.total_istihadhah_flag || 0) > 0 ? '#fca5a5' : '#bbf7d0'};border-radius:10px;padding:10px 12px;"><div style="font-size:11px;font-weight:700;color:${(s.total_istihadhah_flag || 0) > 0 ? '#b91c1c' : '#15803d'};">PERINGATAN &gt;15 HARI</div><div style="font-size:20px;font-weight:800;color:${(s.total_istihadhah_flag || 0) > 0 ? '#7f1d1d' : '#14532d'};">${s.total_istihadhah_flag || 0}</div></div>
                </div>
            `);
            this._renderLaporanAnnisaTab();
        }).fail(() => {
            $('#annBodyWrap').html('<div class="acad-empty"><h3>Gagal menghubungi server</h3></div>');
        });
    },

    _renderLaporanAnnisaTab() {
        const d = this._annisaState && this._annisaState.data;
        const tab = (this._annisaState && this._annisaState.tab) || 'rekap';
        const $wrap = $('#annBodyWrap');
        if (!d) return;

        if (tab === 'data') {
            const rows = d.data || [];
            if (!rows.length) { $wrap.html('<div class="acad-empty"><h3>Belum ada catatan haid pada periode ini</h3></div>'); return; }
            const trs = rows.map((r, i) => `<tr>
                <td style="text-align:center;">${i + 1}</td>
                <td>${this.escapeHtml(r.tanggal)}</td>
                <td><strong>${this.escapeHtml(r.nama)}</strong><br><small style="color:#64748b;">${this.escapeHtml(r.identifier || '-')}</small></td>
                <td>${r.actor_type === 'ptk' ? 'PTK Putri' : 'Murid Putri'}</td>
                <td>${this.escapeHtml(r.group_label || '-')}</td>
                <td style="text-align:center;">${r.dzikir ? '✓' : '—'}</td>
                <td style="text-align:center;">${r.tadabbur ? '✓' : '—'}</td>
                <td>${this.escapeHtml(r.annisa_catatan || '-')}</td>
            </tr>`).join('');
            $wrap.html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>No</th><th>Tanggal</th><th>Nama</th><th>Kategori</th><th>Kelas/Jabatan</th><th>Dzikir</th><th>Tadabbur</th><th>Catatan</th></tr></thead><tbody>${trs}</tbody></table></div>`);
            return;
        }

        if (tab === 'matrix') {
            const dates = d.dates || [];
            const rows = d.matrix || [];
            if (!rows.length) { $wrap.html('<div class="acad-empty"><h3>Tidak ada data perempuan sesuai filter</h3></div>'); return; }
            const dHead = dates.map(dt => `<th style="min-width:34px;text-align:center;font-size:0.7rem;padding:4px 2px;">${dt.substring(8,10)}/${dt.substring(5,7)}</th>`).join('');
            const trs = rows.map((r, i) => {
                const cells = dates.map(dt => r.cells && r.cells[dt]
                    ? `<td style="text-align:center;background:#fdf2f8;color:#be185d;font-size:0.75rem;padding:3px;" title="${dt}: Haid">🌸</td>`
                    : `<td style="text-align:center;color:#cbd5e1;font-size:0.65rem;padding:3px;">·</td>`).join('');
                return `<tr><td style="text-align:center;">${i+1}</td><td style="white-space:nowrap;"><strong>${this.escapeHtml(r.nama)}</strong><br><small style="color:#64748b;">${this.escapeHtml(r.group_label||'-')}</small></td>${cells}<td style="text-align:center;font-weight:800;${r.flag_istihadhah?'color:#b91c1c;background:#fee2e2;':''}">${r.total_hari_haid}${r.flag_istihadhah?' ⚠️':''}</td></tr>`;
            }).join('');
            $wrap.html(`<div class="data-table-wrapper" style="overflow-x:auto;"><table class="data-table"><thead><tr><th>No</th><th>Nama</th>${dHead}<th>Total</th></tr></thead><tbody>${trs}</tbody></table></div>`);
            return;
        }

        // Default: Rekapitulasi
        const rows = d.rekap || [];
        if (!rows.length) { $wrap.html('<div class="acad-empty"><h3>Tidak ada data perempuan sesuai filter</h3></div>'); return; }
        const trs = rows.map((r, i) => `<tr>
            <td style="text-align:center;">${i + 1}</td>
            <td><strong>${this.escapeHtml(r.nama)}</strong><br><small style="color:#64748b;">${this.escapeHtml(r.identifier || '-')}</small></td>
            <td>${r.actor_type === 'ptk' ? 'PTK Putri' : 'Murid Putri'}</td>
            <td>${this.escapeHtml(r.group_label || '-')}</td>
            <td style="text-align:center;font-weight:800;">${r.total_hari_haid} hari</td>
            <td style="text-align:center;">${this.escapeHtml(r.tanggal_pertama || '-')}</td>
            <td style="text-align:center;">${this.escapeHtml(r.tanggal_terakhir || '-')}</td>
            <td style="text-align:center;">${r.flag_istihadhah ? '<span class="badge badge-danger">⚠️ &gt;15 Hari (Cek Istihadhah)</span>' : (r.total_hari_haid > 0 ? '<span class="badge badge-success">Normal</span>' : '<span style="color:#94a3b8;">-</span>')}</td>
        </tr>`).join('');
        $wrap.html(`<div class="data-table-wrapper"><table class="data-table"><thead><tr><th>No</th><th>Nama</th><th>Kategori</th><th>Kelas/Jabatan</th><th>Total Hari</th><th>Tgl Awal</th><th>Tgl Akhir</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table></div>`);
    },

    printLaporanAnnisa() {
        const d = this._annisaState && this._annisaState.data;
        if (!d) return;
        const school = this.state.school || {};
        const kopImg = school.kop_surat ? `<img src="${this.baseUrl}${String(school.kop_surat).replace(/^\/+/, '')}" style="max-width:100%;max-height:105px;margin-bottom:6px;object-fit:contain;">` : '';
        const rows = d.rekap || [];
        const trs = rows.map((r, i) => `<tr>
            <td style="text-align:center;">${i + 1}</td>
            <td>${this.escapeHtml(r.nama)}</td>
            <td style="text-align:center;">${r.actor_type === 'ptk' ? 'PTK Putri' : 'Murid Putri'}</td>
            <td style="text-align:center;">${this.escapeHtml(r.group_label || '-')}</td>
            <td style="text-align:center;font-weight:bold;">${r.total_hari_haid} hari</td>
            <td style="text-align:center;">${this.escapeHtml(r.tanggal_pertama || '-')}</td>
            <td style="text-align:center;">${this.escapeHtml(r.tanggal_terakhir || '-')}</td>
            <td style="text-align:center;${r.flag_istihadhah ? 'color:#b91c1c;font-weight:bold;' : ''}">${r.flag_istihadhah ? '>15 Hari (Cek Istihadhah)' : (r.total_hari_haid > 0 ? 'Normal' : '-')}</td>
        </tr>`).join('');
        const f = d.filters || {};
        const w = window.open('', '_blank');
        w.document.write(`<!DOCTYPE html><html><head><title>Laporan Annisa'</title><style>
            @page { size: A4 portrait; margin: 14mm; }
            body { font-family: Arial, sans-serif; font-size: 11px; color: #0f172a; }
            .kop { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #334155; padding: 6px; }
            th { background: #fce7f3; }
            .sign { margin-top: 28px; display: flex; justify-content: flex-end; }
        </style></head><body>
            <div class="kop">${kopImg}<h2 style="margin:0;font-size:15px;text-transform:uppercase;">${this.escapeHtml(school.nama || 'E-Portal Sekolah')}</h2></div>
            <h3 style="text-align:center;margin:4px 0;">LAPORAN ANNISA' (REKAPITULASI HAID / UZUR SYAR'I)</h3>
            <p style="text-align:center;color:#475569;">Periode: ${this.escapeHtml(f.tanggal_awal || '-')} s.d. ${this.escapeHtml(f.tanggal_akhir || '-')}</p>
            <table><thead><tr><th>No</th><th>Nama</th><th>Kategori</th><th>Kelas/Jabatan</th><th>Total Hari</th><th>Tgl Awal</th><th>Tgl Akhir</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table>
            <div class="sign"><div style="text-align:center;min-width:210px;">Mengetahui,<br>Kepala Sekolah<br><br><br><br><strong><u>${this.escapeHtml(school.kepala_sekolah || '_______________________')}</u></strong></div></div>
            <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
        w.document.close();
    },

    exportLaporanAnnisaExcel() {
        const d = this._annisaState && this._annisaState.data;
        if (!d) return;
        const rows = d.rekap || [];
        const f = d.filters || {};
        const trs = rows.map((r, i) => `<tr><td>${i+1}</td><td>${this.escapeHtml(r.nama)}</td><td>${r.actor_type==='ptk'?'PTK Putri':'Murid Putri'}</td><td>${this.escapeHtml(r.group_label||'-')}</td><td>${r.total_hari_haid}</td><td>${this.escapeHtml(r.tanggal_pertama||'-')}</td><td>${this.escapeHtml(r.tanggal_terakhir||'-')}</td><td>${r.flag_istihadhah?'>15 Hari (Cek Istihadhah)':(r.total_hari_haid>0?'Normal':'-')}</td></tr>`).join('');
        const html = `\uFEFF<html><head><meta charset="UTF-8"></head><body><h3>Laporan Annisa' (${this.escapeHtml(f.tanggal_awal||'-')} s.d. ${this.escapeHtml(f.tanggal_akhir||'-')})</h3><table border="1"><thead><tr><th>No</th><th>Nama</th><th>Kategori</th><th>Kelas/Jabatan</th><th>Total Hari Haid</th><th>Tgl Awal</th><th>Tgl Akhir</th><th>Status</th></tr></thead><tbody>${trs}</tbody></table></body></html>`;
        const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Laporan_Annisa_${f.tanggal_awal || 'awal'}_sd_${f.tanggal_akhir || 'akhir'}.xls`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }

};

// Bootstrap
document.addEventListener('DOMContentLoaded', () => {
    Curriculum.init();
});
