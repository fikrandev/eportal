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
... [truncated for diff preview]