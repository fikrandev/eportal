/**
 * E-Portal Siswa App Logic
 * SPA Routing, Auth, Izin, Absensi, and BK Notes
 * Fully Optimized for Mobile & iOS PWA
 */

const App = {
    config: window.APP_CONFIG || { baseUrl: '/' },
    state: {
        student: null,
        token: null,
        currentRoute: 'dashboard'
    },

    init() {
        this.checkAuth();
        this.setupRouter();
        this.bindEvents();

        if (window.EPortalPush) {
            const root = (window.APP_CONFIG && window.APP_CONFIG.rootUrl)
                ? window.APP_CONFIG.rootUrl
                : (window.APP_CONFIG?.baseUrl || '/').replace(/siswa\/?$/, '');
            window.EPortalPush.init({
                portal: 'siswa',
                apiBase: root,
                swPath: './sw.js',
                swScope: './',
                getToken: () => this.state.token || localStorage.getItem('siswa_token') || this.getCookie('siswa_token'),
                onStateChange: () => this.refreshPushStatusUI()
            });
        }
    },

    getStudentPhotoUrl(student = null) {
        const s = student || this.state.student || {};
        if (s.foto_url) return s.foto_url;
        if (!s.foto_path) return '';
        if (s.foto_path.startsWith('http://') || s.foto_path.startsWith('https://') || s.foto_path.startsWith('//')) {
            return s.foto_path;
        }
        const root = (window.APP_CONFIG && window.APP_CONFIG.rootUrl) ? window.APP_CONFIG.rootUrl : (window.APP_CONFIG.baseUrl || '/').replace(/siswa\/?$/, '');
        const cleanRoot = root.endsWith('/') ? root : root + '/';
        const cleanPath = s.foto_path.replace(/^[\\\/]+/, '');
        return cleanRoot + cleanPath;
    },

    renderHeaderAvatar() {
        const avatarEl = document.getElementById('headerAvatar');
        const nameEl = document.getElementById('headerName');
        const student = this.state.student || {};
        
        if (nameEl) nameEl.textContent = student.nama || 'Siswa';
        if (!avatarEl) return;

        const initials = (student.nama || 'Siswa')
            .split(' ')
            .filter(Boolean)
            .map(w => w[0])
            .slice(0, 2)
            .join('')
            .toUpperCase() || 'S';

        const photoUrl = this.getStudentPhotoUrl(student);
        if (photoUrl) {
            avatarEl.innerHTML = `<img src="${photoUrl}" alt="Foto Profil" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block;" onerror="this.onerror=null;const p=this.parentElement;if(p){p.innerHTML='${initials}';p.style.background='';p.style.color='';}">`;
            avatarEl.style.background = 'transparent';
            avatarEl.style.color = 'transparent';
        } else {
            avatarEl.innerHTML = '';
            avatarEl.textContent = initials;
            avatarEl.style.background = '';
            avatarEl.style.color = '';
        }
    },

    checkAuth() {
        const token = localStorage.getItem('siswa_token') || this.getCookie('siswa_token');
        const storedStudent = localStorage.getItem('siswa_data');
        
        const loginPage = document.getElementById('loginPage');
        const appShell = document.getElementById('appShell');
        const loader = document.getElementById('globalLoader');

        if (token && storedStudent) {
            this.state.token = token;
            try {
                this.state.student = JSON.parse(storedStudent);
            } catch(e) {
                this.state.student = null;
            }
        }

        if (this.state.token && this.state.student) {
            // Synchronize cookie for persistent requests
            this.setCookie('siswa_token', this.state.token, 365);

            // Set header user info
            this.renderHeaderAvatar();

            if (loginPage) loginPage.style.display = 'none';
            if (appShell) appShell.style.display = 'flex';
            
            // Run initial routing
            let initialHash = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
            this.navigate(initialHash);
        } else {
            if (appShell) appShell.style.display = 'none';
            if (loginPage) loginPage.style.display = 'flex';
        }

        if (loader) {
            setTimeout(() => {
                loader.style.opacity = '0';
                setTimeout(() => loader.style.display = 'none', 300);
            }, 250);
        }
    },

    getCookie(name) {
        const value = `; ${document.cookie}`;
        const parts = value.split(`; ${name}=`);
        if (parts.length === 2) return parts.pop().split(';').shift();
        return null;
    },

    setCookie(name, value, days) {
        let expires = "";
        if (days) {
            const date = new Date();
            date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
            expires = "; expires=" + date.toUTCString();
        }
        document.cookie = name + "=" + (value || "") + expires + "; path=/; SameSite=Lax";
    },

    login(nis, tanggal_lahir) {
        const err = document.getElementById('loginError');
        const btn = document.getElementById('loginBtn');
        if (err) {
            err.style.display = 'none';
            err.innerText = '';
        }
        if (btn) btn.classList.add('loading');

        return fetch('api/auth.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ nis, tanggal_lahir })
        })
        .then(res => res.json())
        .then(data => {
            if (data.success && data.data) {
                this.state.token = data.data.token;
                this.state.student = data.data.student;
                localStorage.setItem('siswa_token', data.data.token);
                localStorage.setItem('siswa_data', JSON.stringify(data.data.student));
                this.setCookie('siswa_token', data.data.token, 365);
                if (window.EPortalPush) {
                    window.EPortalPush.syncSubscription(true);
                }
                this.showToast('Login berhasil. Selamat datang!', 'success');
                this.checkAuth();
            } else {
                const msg = data.message || 'Login gagal. Periksa NIS dan Tanggal Lahir.';
                if (err) {
                    err.innerText = msg;
                    err.style.display = 'block';
                }
                this.showToast(msg, 'error');
            }
        })
        .catch(error => {
            const msg = 'Koneksi ke server gagal. Pastikan terhubung internet.';
            if (err) {
                err.innerText = msg;
                err.style.display = 'block';
            }
            this.showToast(msg, 'error');
        })
        .finally(() => {
            if (btn) btn.classList.remove('loading');
        });
    },

    logout() {
        this.setCookie('siswa_token', '', -1);
        localStorage.removeItem('siswa_token');
        localStorage.removeItem('siswa_data');
        this.state.token = null;
        this.state.student = null;
        this.clearViewCache();
        this.showToast('Anda telah keluar.', 'info');
        this.checkAuth();
    },

    openExamCard() {
        // Arahkan ke modul E-Examination untuk melihat Kartu Ujian dan Ujian Aktif
        window.location.href = '../modules/e-examination/student/';
    },

    openEPerformance() {
        const tok = this.state.token || localStorage.getItem('siswa_token') || '';
        if (tok) {
            window.location.href = '../modules/e-performance/index.php?mode=siswa&siswa_token=' + encodeURIComponent(tok);
        } else {
            window.location.href = '../modules/e-performance/index.php?mode=siswa';
        }
    },

    setupRouter() {
        window.addEventListener('hashchange', () => {
            let hash = window.location.hash.replace(/^#\/?/, '');
            if (!hash) hash = 'dashboard';
            this.navigate(hash);
        });
    },

    // =========================================================================
    // SMOOTH NAVIGATION (instant cached view + skeleton + silent refresh)
    // =========================================================================
    _viewCache: {},
    _cacheableRoutes: ['dashboard', 'izin', 'kehadiran', 'bk', 'jadwal', 'konsultasi', 'ekskur'],
    _prefetchRoutes: ['kehadiran', 'izin', 'jadwal', 'ekskur', 'bk'],
    _prefetchStarted: false,

    navigate(route) {
        if (!this.state.student) return;

        const prevRoute = this.state.currentRoute;
        this.state.currentRoute = route;

        // Update Bottom Nav Active Indicator
        document.querySelectorAll('.bottom-nav-item').forEach(el => {
            el.classList.toggle('active', el.dataset.page === route);
        });

        const contentDiv = document.getElementById('appContent');
        if (!contentDiv) return;

        // Jump to top instantly (no long smooth-scroll animation between pages)
        if (prevRoute !== route) this.scrollTopInstant();

        const cached = this._cacheableRoutes.includes(route) ? this._viewCache[route] : null;
        contentDiv.classList.remove('no-enter-anim', 'is-soft-loading');
        contentDiv.dataset.route = route;
        contentDiv.dataset.view = '';
        if (cached) {
            // Show last known view immediately, then refresh silently in background
            contentDiv.innerHTML = cached;
            contentDiv.dataset.fromCache = '1';
        } else {
            contentDiv.innerHTML = this.skeletonFor(route);
            contentDiv.dataset.fromCache = '';
        }

        this.loadView(route);
    },

    scrollTopInstant() {
        const root = document.documentElement;
        const prev = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        window.scrollTo(0, 0);
        root.style.scrollBehavior = prev;
    },

    /**
     * Render a route view without flicker:
     * - Ignore responses for routes the user already left (store them in cache only)
     * - When a cached view is visible, swap silently (no re-animation) and skip if unchanged
     * - On refresh error while cached view is visible, keep cached data and show a soft toast
     */
    renderView(route, html) {
        const isError = typeof html === 'string' && html.indexOf('data-view-error') !== -1;
        const cacheable = this._cacheableRoutes.includes(route);
        const contentDiv = document.getElementById('appContent');

        if (!contentDiv || this.state.currentRoute !== route) {
            if (cacheable && !isError) this._viewCache[route] = html;
            return;
        }

        const showingCached = contentDiv.dataset.fromCache === '1' && contentDiv.dataset.route === route;

        if (isError && showingCached) {
            this.showToast('Gagal memperbarui data, menampilkan data terakhir.', 'warning');
            return;
        }

        if (showingCached) {
            if (this._viewCache[route] === html) return; // identical data, nothing to repaint
            contentDiv.classList.add('no-enter-anim');
        } else {
            contentDiv.classList.remove('no-enter-anim');
        }

        contentDiv.innerHTML = html;
        contentDiv.dataset.fromCache = '';
        if (cacheable && !isError) this._viewCache[route] = html;

        if (route === 'dashboard' && !this._prefetchStarted) {
            this._prefetchStarted = true;
            this.prefetchViews();
        }
    },

    /**
     * Warm the view cache for main tabs in the background so they open instantly.
     */
    prefetchViews() {
        const run = () => {
            const queue = this._prefetchRoutes.filter(r => !this._viewCache[r]);
            const next = () => {
                if (!this.state.student || queue.length === 0) return;
                const r = queue.shift();
                if (this.state.currentRoute === r || this._viewCache[r]) { next(); return; }
                try { this.loadView(r); } catch (e) {}
                setTimeout(next, 450);
            };
            next();
        };
        if ('requestIdleCallback' in window) {
            window.requestIdleCallback(run, { timeout: 2500 });
        } else {
            setTimeout(run, 1200);
        }
    },

    clearViewCache() {
        this._viewCache = {};
        this._prefetchStarted = false;
    },

    skeletonFor(route) {
        const bar = (w, h, mb = 8, r = 8) => `<div class="sk" style="width:${w};height:${h}px;margin-bottom:${mb}px;border-radius:${r}px;"></div>`;
        const card = (h = 76) => `<div class="sk sk-card" style="height:${h}px;"></div>`;
        const header = `<div style="margin-bottom:16px;">${bar('46%', 22, 8, 8)}${bar('30%', 12, 0, 6)}</div>`;

        if (route === 'dashboard') {
            return `
                <div class="sk-wrap">
                    <div class="sk sk-card" style="height:150px;border-radius:22px;"></div>
                    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
                        ${card(70)}${card(70)}${card(70)}${card(70)}
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
                        ${card(72)}${card(72)}
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                        ${card(72)}${card(72)}
                    </div>
                </div>`;
        }
        if (route === 'jadwal') {
            return `
                <div class="sk-wrap">
                    ${header}
                    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:14px;">
                        ${bar('100%', 40, 0, 12).repeat(5)}
                    </div>
                    ${card(68)}${card(68)}${card(68)}${card(68)}
                </div>`;
        }
        if (route === 'kehadiran') {
            return `
                <div class="sk-wrap">
                    ${header}
                    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:14px;">
                        ${card(64)}${card(64)}${card(64)}${card(64)}
                    </div>
                    ${card(84)}${card(84)}${card(84)}
                </div>`;
        }
        if (route === 'ibadah') {
            return `
                <div class="sk-wrap">
                    ${header}
                    <div class="sk sk-card" style="height:120px;border-radius:20px;"></div>
                    ${card(58)}${card(58)}${card(58)}${card(58)}${card(58)}
                </div>`;
        }
        return `
            <div class="sk-wrap">
                ${header}
                ${card(84)}${card(84)}${card(84)}${card(84)}
            </div>`;
    },

    loadView(route) {
        const contentDiv = document.getElementById('appContent');
        if (!contentDiv) return;
        
        switch(route) {
            case 'dashboard':
                this.apiGet('api/dashboard.php').then(res => {
                    if (res.success) {
                        if (res.data && res.data.student) {
                            App.state.student = { ...(App.state.student || {}), ...res.data.student };
                            try { localStorage.setItem('siswa_data', JSON.stringify(App.state.student)); } catch(e) {}
                            App.renderHeaderAvatar();
                        }
                        App.state.calendarData = res.data.calendar_data || {};
                        App.state.eperfReminder = res.data.eperformance_reminder || null;
                        this.renderView(route, this.views.dashboard(res.data || {}));
                        App.renderNotifPanel();
                    } else {
                        this.renderView(route, this.views.error('Gagal memuat ringkasan dashboard', () => this.loadView('dashboard')));
                    }
                });
                break;
            case 'izin':
                this.apiGet('api/kehadiran.php?action=list_izin').then(res => {
                    if (res.success) {
                        this.renderView(route, this.views.izin(res.data || []));
                    } else {
                        this.renderView(route, this.views.error('Gagal memuat daftar riwayat izin', () => this.loadView('izin')));
                    }
                });
                break;
            case 'kehadiran':
                this.apiGet('api/kehadiran.php?action=rekap').then(res => {
                    if (res.success) {
                        this.renderView(route, this.views.kehadiran(res.data || { logs: [], kelas: [] }));
                    } else {
                        this.renderView(route, this.views.error('Gagal memuat rekap kehadiran harian', () => this.loadView('kehadiran')));
                    }
                });
                break;
            case 'bk':
                this.apiGet('api/bk.php').then(res => {
                    if (res.success) {
                        this.renderView(route, this.views.bk(res.data || []));
                    } else {
                        this.renderView(route, this.views.error('Gagal memuat catatan guru BK', () => this.loadView('bk')));
                    }
                });
                break;
            case 'jadwal':
                this.apiGet('api/jadwal.php').then(res => {
                    if (res.success) {
                        this._jadwalData = res.data || {};
                        const todayIdx = new Date().getDay(); // 0=Min,1=Sen..6=Sab
                        const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
                        const todayName = dayNames[todayIdx] || 'Senin';
                        const hasSabtu = Array.isArray(this._jadwalData['Sabtu']) && this._jadwalData['Sabtu'].length > 0;
                        const validDays = hasSabtu ? ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
                        this._jadwalSelectedDay = validDays.includes(todayName) ? todayName : 'Senin';
                        this.renderView(route, this.views.jadwal(this._jadwalData, this._jadwalSelectedDay));
                    } else {
                        this.renderView(route, this.views.error('Gagal memuat jadwal pelajaran', () => this.loadView('jadwal')));
                    }
                });
                break;
            case 'konsultasi':
                this.apiGet('api/konsultasi.php').then(res => {
                    if (res.success) {
                        this.renderView(route, this.views.konsultasi(res.data || []));
                    } else {
                        this.renderView(route, this.views.error('Gagal memuat riwayat konsultasi', () => this.loadView('konsultasi')));
                    }
                });
                break;
            case 'ekskur':
                this.apiGet('api/ekskur.php?action=list').then(res => {
                    if (res.success) {
                        this.state.ekskurData = res.data || { my_ekskur: [], available: [] };
                        this.renderView(route, this.views.ekskur(this.state.ekskurData));
                    } else {
                        this.renderView(route, this.views.error(res.message || 'Gagal memuat data Ekskur', () => this.loadView('ekskur')));
                    }
                });
                break;
            case 'ibadah':
                this.loadIbadahDate();
                break;
            case 'karyaku':
                if (window.SiswaKaryakuAgenda) window.SiswaKaryakuAgenda.renderKaryaku();
                break;
            case 'agenda':
                if (window.SiswaKaryakuAgenda) window.SiswaKaryakuAgenda.renderAgenda();
                break;
            default:
                contentDiv.innerHTML = `
                    <div style="text-align:center; padding:50px 20px;">
                        <h3>Halaman tidak ditemukan</h3>
                        <button class="btn btn-primary mt-3" onclick="location.hash='#/dashboard'">Kembali ke Beranda</button>
                    </div>
                `;
        }
    },

    views: {
        error(msg, retryFn) {
            return `
                <div class="page-enter" data-view-error="1" style="text-align:center; padding:40px 20px; background:#fff; border-radius:18px; border:1px solid #e2e8f0; margin-top:20px;">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#ef4444" stroke-width="2" style="margin-bottom:12px;">
                        <circle cx="12" cy="12" r="10"/>
                        <line x1="12" y1="8" x2="12" y2="12"/>
                        <line x1="12" y1="16" x2="12.01" y2="16"/>
                    </svg>
                    <h3 style="font-size:1.1rem; margin-bottom:6px;">Terjadi Kendala</h3>
                    <p style="font-size:0.85rem; color:#64748b; margin-bottom:16px;">${msg}</p>
                    <button class="btn btn-primary btn-sm" onclick="App.navigate(App.state.currentRoute)">Coba Lagi</button>
                </div>
            `;
        },

        jadwal(data, selectedDay = 'Senin') {
            const hasSabtu = Array.isArray(data['Sabtu']) && data['Sabtu'].length > 0;
            const days = hasSabtu ? ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] : ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'];
            const activeDay = days.includes(selectedDay) ? selectedDay : 'Senin';
            const todayName = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][new Date().getDay()] || '';

            const tabsHtml = days.map(d => {
                const isActive = d === activeDay;
                const isToday = d === todayName;
                return `
                    <button type="button" onclick="App.selectJadwalDay('${d}')" style="border:1.5px solid ${isActive ? 'var(--primary)' : '#e2e8f0'}; background:${isActive ? 'var(--primary)' : '#fff'}; color:${isActive ? '#fff' : '#334155'}; border-radius:12px; padding:8px 4px; font-size:0.78rem; font-weight:${isActive ? '800' : '600'}; cursor:pointer; text-align:center; transition:all 0.15s; position:relative; box-shadow:${isActive ? '0 3px 10px rgba(29,78,216,0.22)' : 'none'};">
                        <div>${d}</div>
                        ${isToday ? `<span style="display:block; width:5px; height:5px; border-radius:50%; background:${isActive ? '#fde047' : 'var(--primary)'}; margin:3px auto 0;"></span>` : ''}
                    </button>
                `;
            }).join('');

            const dayItems = Array.isArray(data[activeDay]) ? data[activeDay] : [];
            let listHtml = '';
            if (Object.keys(data).length === 0) {
                listHtml = '<div class="card" style="text-align: center; padding: 40px 20px; color: var(--text-muted);">Belum ada jadwal pelajaran</div>';
            } else if (dayItems.length === 0) {
                listHtml = `<div class="card" style="text-align: center; padding: 36px 20px; color: var(--text-muted);">Tidak ada jadwal pelajaran pada hari <strong>${activeDay}</strong></div>`;
            } else {
                listHtml = '<div style="display:flex; flex-direction:column; gap:8px;">';
                dayItems.forEach(j => {
                    if (j.tipe && j.tipe !== 'Pembelajaran') {
                        const isIst = j.tipe === 'Istirahat';
                        listHtml += `
                            <div class="card" style="padding: 9px 14px; background: ${isIst ? '#fffbeb' : '#f1f5f9'}; border: 1px dashed ${isIst ? '#fcd34d' : '#cbd5e1'}; display: flex; align-items: center; justify-content: center; gap: 8px;">
                                <span style="font-size: 0.85rem;">${isIst ? '☕' : '🏫'}</span>
                                <span style="font-size: 0.78rem; font-weight: 700; letter-spacing: 0.5px; color: ${isIst ? '#b45309' : '#475569'}; text-transform: uppercase;">${j.nama_jam || j.nama_mapel}</span>
                            </div>
                        `;
                        return;
                    }
                    listHtml += `
                        <div class="card" style="padding: 12px 14px; border-left: 4px solid var(--primary);">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; gap: 8px;">
                                <div style="font-weight: 700; font-size: 0.95rem;">${j.nama_mapel}</div>
                                <div style="font-size: 0.78rem; background: #e0f2fe; color: #0284c7; padding: 2px 9px; border-radius: 12px; font-weight: 700; white-space: nowrap;">${j.nama_jam}${j.jp ? ' (' + j.jp + ' JP)' : ''}</div>
                            </div>
                            <div style="font-size: 0.85rem; color: var(--text-secondary); display: flex; align-items: center; gap: 6px;">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                ${j.nama_guru || 'Guru Belum Ditentukan'}
                            </div>
                        </div>
                    `;
                });
                listHtml += '</div>';
            }

            let html = '<div class="page-enter">';
            html += '<div style="margin-bottom: 14px;">';
            html += '<h2 style="margin: 0 0 2px; font-size: 1.35rem;">Jadwal Pelajaran</h2>';
            html += '<p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">Jadwal kelas ' + (App.state.student.kelas || '') + '</p>';
            html += '</div>';
            html += `<div style="display:grid; grid-template-columns:repeat(${days.length}, 1fr); gap:6px; margin-bottom:14px;">${tabsHtml}</div>`;
            html += `<div id="jadwalDayList">${listHtml}</div>`;
            html += '</div>';
            return html;
        },

        konsultasi(data) {
            let html = '<div class="page-enter">';
            html += '<div style="margin-bottom: 18px;">';
            html += '<h2 style="margin: 0 0 2px; font-size: 1.35rem;">Riwayat Konsultasi & Bimbingan</h2>';
            html += '<p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">Catatan pembinaan dan bimbingan dari Guru Wali</p>';
            html += '</div>';

            if (data.length === 0) {
                html += '<div class="card" style="text-align: center; padding: 40px 20px; color: var(--text-muted);">Belum ada riwayat bimbingan atau konsultasi dari Guru Wali</div>';
            } else {
                html += '<div style="display:flex; flex-direction:column; gap:12px;">';
                data.forEach(k => {
                    const fotos = Array.isArray(k.fotos) ? k.fotos : [];
                    let fotosHtml = '';
                    if (fotos.length > 0) {
                        fotosHtml = `
                            <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px;">
                                ${fotos.map(p => {
                                    const pUrl = p.startsWith('http') || p.startsWith('data:') ? p : ('../' + p.replace(/^\/+/, ''));
                                    return `
                                        <img src="${pUrl}" alt="Foto Kegiatan" style="width: 76px; height: 76px; border-radius: 8px; object-fit: cover; border: 1px solid #e2e8f0; cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,0.06);" onclick="App.showImageLightbox(this.src)" onerror="this.style.display='none'">
                                    `;
                                }).join('')}
                            </div>
                        `;
                    }
                    const badgeHtml = k.is_personal
                        ? '<span class="badge" style="background:#dcfce7; color:#15803d; font-size:0.7rem; font-weight:700; padding:2px 8px; border-radius:12px;">🎯 Personal</span>'
                        : '<span class="badge" style="background:#e0f2fe; color:#0369a1; font-size:0.7rem; font-weight:700; padding:2px 8px; border-radius:12px;">👥 Umum</span>';

                    html += `
                        <div class="card" style="padding: 14px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                                <div style="font-weight: 700; color: var(--primary); font-size: 0.88rem;">📅 ${k.tanggal_indo || k.tanggal}</div>
                                ${badgeHtml}
                            </div>
                            ${k.guru_nama ? `<div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:8px;">Oleh: <strong>${k.guru_nama}</strong> (Guru Wali)</div>` : ''}
                            <div style="font-size: 0.9rem; color: var(--text-primary); line-height: 1.5; white-space: pre-wrap;">${k.catatan}</div>
                            ${fotosHtml}
                        </div>
                    `;
                });
                html += '</div>';
            }
            html += '</div>';
            return html;
        },

        ekskur(data) {
            const esc = (v) => App._escHtml(v);
            const myEkskur = Array.isArray(data.my_ekskur) ? data.my_ekskur : [];
            const available = Array.isArray(data.available) ? data.available : [];

            const myHtml = myEkskur.length ? myEkskur.map(e => {
                const att = e.attendance_summary || { hadir: 0, izin: 0, sakit: 0, alpha: 0 };
                const meta = [e.hari, e.jam, e.lokasi].filter(Boolean).join(' • ');
                return `
                    <div class="card" onclick="App.openEkskurDetail(${e.id})" style="padding: 15px 16px; margin-bottom: 10px; border-left: 4px solid #10b981; cursor: pointer; transition: transform 0.15s;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                            <div>
                                <div style="font-weight: 800; font-size: 1rem; color: #0f172a;">${esc(e.nama_ekskur)}</div>
                                <div style="font-size: 0.8rem; color: #475569; margin-top: 2px;">👨‍🏫 Pembina: <strong>${esc(e.pembina_nama)}</strong></div>
                                ${meta ? `<div style="font-size: 0.74rem; color: #64748b; margin-top: 2px;">📍 ${esc(meta)}</div>` : ''}
                            </div>
                            <span style="background: #dcfce7; color: #15803d; font-size: 0.7rem; font-weight: 800; padding: 3px 9px; border-radius: 99px; white-space: nowrap;">✓ Aktif</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; padding-top:8px; border-top:1px solid #f1f5f9;">
                            <div style="display:flex; gap:6px; font-size:0.72rem; font-weight:700;">
                                <span style="background:#dcfce7; color:#15803d; padding:2px 7px; border-radius:6px;">H: ${att.hadir}</span>
                                <span style="background:#fef3c7; color:#b45309; padding:2px 7px; border-radius:6px;">I: ${att.izin}</span>
                                <span style="background:#e0f2fe; color:#0369a1; padding:2px 7px; border-radius:6px;">S: ${att.sakit}</span>
                                <span style="background:#fee2e2; color:#b91c1c; padding:2px 7px; border-radius:6px;">A: ${att.alpha}</span>
                            </div>
                            <span style="font-size:0.75rem; font-weight:700; color:var(--primary);">Lihat Keaktifan &rsaquo;</span>
                        </div>
                    </div>
                `;
            }).join('') : `
                <div class="card" style="padding: 20px; text-align: center; color: #64748b; border: 1px dashed #cbd5e1; background: #f8fafc; margin-bottom: 14px;">
                    <div style="font-size: 0.86rem; font-weight: 700; color: #334155; margin-bottom: 4px;">Belum Ada Ekskur yang Diikuti</div>
                    <div style="font-size: 0.76rem;">Pilih ekskur di bawah lalu ajukan join. Setelah disetujui pembina, ekskur akan muncul di sini.</div>
                </div>
            `;

            const availHtml = available.length ? available.map(e => {
                const pct = e.kuota > 0 ? Math.min(100, Math.round((e.terpakai / e.kuota) * 100)) : 0;
                const isFull = e.sisa <= 0;
                const meta = [e.hari, e.jam, e.lokasi].filter(Boolean).join(' • ');

                let actionBtn = '';
                if (e.join_status === 'approved') {
                    actionBtn = `<button type="button" onclick="App.openEkskurDetail(${e.id})" style="width:100%; background:#ecfdf5; color:#059669; border:1px solid #a7f3d0; border-radius:10px; padding:9px; font-weight:800; font-size:0.8rem; cursor:pointer;">✓ Sudah Disetujui — Lihat Keaktifan</button>`;
                } else if (e.join_status === 'pending') {
                    actionBtn = `
                        <div style="display:flex; gap:8px; align-items:center;">
                            <div style="flex:1; background:#fffbeb; color:#b45309; border:1px solid #fde68a; border-radius:10px; padding:8px 10px; font-size:0.76rem; font-weight:700; text-align:center;">⏳ Menunggu Approval Pembina</div>
                            <button type="button" onclick="App.cancelJoinEkskur(${e.id})" style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; padding:8px 12px; font-size:0.76rem; font-weight:700; cursor:pointer;">Batal</button>
                        </div>
                    `;
                } else if (isFull) {
                    actionBtn = `<button type="button" disabled style="width:100%; background:#f1f5f9; color:#94a3b8; border:none; border-radius:10px; padding:9px; font-weight:700; font-size:0.8rem; cursor:not-allowed;">Kuota Penuh</button>`;
                } else {
                    const labelBtn = e.join_status === 'rejected' ? 'Ajukan Join Ulang' : '+ Ajukan Join Ekskur';
                    actionBtn = `<button type="button" onclick="App.joinEkskur(${e.id}, '${esc(e.nama_ekskur).replace(/'/g, "\\'")}')" style="width:100%; background:var(--primary); color:#fff; border:none; border-radius:10px; padding:10px; font-weight:800; font-size:0.82rem; cursor:pointer;">${labelBtn}</button>`;
                }

                return `
                    <div class="card" style="padding: 15px 16px; margin-bottom: 12px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                            <div>
                                <div style="font-weight: 800; font-size: 0.98rem; color: #0f172a;">${esc(e.nama_ekskur)}</div>
                                <div style="font-size: 0.8rem; color: #475569; margin-top: 2px;">👨‍🏫 Pembina: <strong>${esc(e.pembina_nama)}</strong></div>
                                ${meta ? `<div style="font-size: 0.74rem; color: #64748b; margin-top: 2px;">📍 ${esc(meta)}</div>` : ''}
                            </div>
                            ${e.join_status === 'rejected' ? `<span style="background:#fee2e2; color:#dc2626; font-size:0.68rem; font-weight:800; padding:3px 8px; border-radius:99px;">Ditolak</span>` : ''}
                        </div>
                        ${e.deskripsi ? `<div style="font-size:0.78rem; color:#64748b; margin-bottom:10px; line-height:1.45;">${esc(e.deskripsi)}</div>` : ''}
                        <div style="background:#f8fafc; border-radius:10px; padding:9px 11px; margin-bottom:10px;">
                            <div style="display:flex; justify-content:space-between; font-size:0.76rem; margin-bottom:5px;">
                                <span style="color:#475569;">Kuota Terpakai: <strong>${e.terpakai} / ${e.kuota}</strong></span>
                                <span style="font-weight:800; color:${isFull ? '#dc2626' : '#059669'};">${isFull ? 'Penuh' : `Tersedia ${e.sisa}`}</span>
                            </div>
                            <div style="height:6px; background:#e2e8f0; border-radius:99px; overflow:hidden;">
                                <div style="height:100%; width:${pct}%; background:${isFull ? '#ef4444' : (pct >= 80 ? '#f59e0b' : '#10b981')};"></div>
                            </div>
                        </div>
                        ${actionBtn}
                    </div>
                `;
            }).join('') : `
                <div class="card" style="padding: 28px 16px; text-align: center; color: #64748b;">
                    Belum ada ekskur yang dibuka pada tahun ajaran aktif.
                </div>
            `;

            return `
                <div class="page-enter">
                    <div style="margin-bottom: 16px;">
                        <h2 style="margin: 0 0 2px; font-size: 1.35rem;">Ekskur</h2>
                        <p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">Pengembangan Diri dan Kemampuan</p>
                    </div>

                    <div style="margin-bottom: 18px;">
                        <h3 style="font-size: 0.98rem; font-weight: 800; color: #0f172a; margin: 0 0 10px;">⭐ Ekskur yang Saya Ikuti (${myEkskur.length})</h3>
                        ${myHtml}
                    </div>

                    <div>
                        <h3 style="font-size: 0.98rem; font-weight: 800; color: #0f172a; margin: 0 0 10px;">📋 Pilih Join Ekskur (${available.length})</h3>
                        ${availHtml}
                    </div>
                </div>
            `;
        },

        dashboard(data) {
            const student = App.state.student || {};
            const photoUrl = App.getStudentPhotoUrl(student);
            setTimeout(() => App.refreshPushStatusUI(), 30);
            return `
                <div class="page-enter">
                    <!-- Welcome Hero Header -->
                    <div style="background: var(--primary-gradient); color: white; padding: 22px 20px 26px; border-radius: 22px; margin-bottom: 20px; box-shadow: var(--shadow-primary); position: relative; overflow: hidden;">
                        <div style="position: absolute; right: -25px; bottom: -25px; width: 130px; height: 130px; border-radius: 50%; background: rgba(255, 255, 255, 0.05); pointer-events: none;"></div>
                        <div style="position: absolute; right: 40px; top: -30px; width: 80px; height: 80px; border-radius: 50%; background: rgba(255, 255, 255, 0.03); pointer-events: none;"></div>
                        ${photoUrl ? `
                        <div id="studentCardPhotoBox" style="position: absolute; right: 20px; top: 20px; width: 65px; height: 65px; border-radius: 12px; overflow: hidden; border: 2px solid rgba(255,255,255,0.3); box-shadow: 0 4px 10px rgba(0,0,0,0.1); background: rgba(255,255,255,0.1);">
                            <img src="${photoUrl}" alt="Foto" style="width: 100%; height: 100%; object-fit: cover; display: block;" onerror="this.onerror=null;const b=document.getElementById('studentCardPhotoBox');if(b)b.style.display='none';const t=document.getElementById('studentCardTitle');if(t)t.style.paddingRight='0';const n=document.getElementById('studentCardName');if(n)n.style.paddingRight='0';">
                        </div>
                        ` : ''}
                        
                        <div id="studentCardTitle" style="font-size: 0.8rem; text-transform: uppercase; letter-spacing: 1px; color: rgba(255,255,255,0.8); margin-bottom: 4px; font-weight: 600; padding-right: ${photoUrl ? '75px' : '0'};">Kartu Siswa Digital</div>
                        <h2 id="studentCardName" style="font-size: 1.45rem; margin-bottom: 4px; color: #ffffff; font-weight: 700; padding-right: ${photoUrl ? '75px' : '0'};">${student.nama || 'Siswa'}</h2>
                        <div style="display: flex; gap: 8px; flex-wrap: wrap; opacity: 0.9; font-size: 0.85rem; margin-bottom: 4px;">
                            <span>NIS: <strong>${student.nis || '-'}</strong></span>
                            <span>•</span>
                            <span>Kelas: <strong>${student.kelas || '-'}</strong></span>
                        </div>
                        <div style="display: flex; gap: 8px; flex-wrap: wrap; opacity: 0.9; font-size: 0.85rem; margin-bottom: 8px;">
                            <span>NISN: <strong>${student.nisn || '-'}</strong></span>
                        </div>
                        ${student.email_belajar ? `
                        <div style="display: flex; gap: 6px; align-items: center; opacity: 0.92; font-size: 0.8rem; margin-bottom: 8px; word-break: break-all;">
                            <span>📧 Belajar.id: <strong>${String(student.email_belajar).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}</strong></span>
                        </div>` : ''}
                        <div style="background: rgba(0,0,0,0.15); padding: 8px 12px; border-radius: 10px; font-size: 0.75rem; display: flex; flex-direction: column; gap: 4px;">
                            <div style="display: flex; justify-content: space-between;">
                                <span style="opacity: 0.8;">Wali Kelas:</span>
                                <strong style="color: #fff;">${data.wali_kelas || '-'}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between;">
                                <span style="opacity: 0.8;">Guru Wali:</span>
                                <strong style="color: #fff;">${data.guru_wali || '-'}</strong>
                            </div>
                        </div>
                        
                        <!-- Kehadiran Box -->
                        <button type="button" onclick="App.showCalendar()" style="width: 100%; text-align: left; cursor: pointer; background: rgba(255,255,255,0.12); border-radius: 16px; margin-top: 18px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; border: 1px solid rgba(255,255,255,0.18); transition: all 0.2s;">
                            <div>
                                <div style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.85; margin-bottom: 2px; font-weight: 500;">Kehadiran Bulan Ini</div>
                                <div style="font-size: 1.6rem; font-weight: 800; color:#fff;">${data.hadir || 0} <span style="font-size: 0.9rem; font-weight: 500; opacity: 0.85;">Hari</span></div>
                            </div>
                            <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(255,255,255,0.2); display: flex; align-items: center; justify-content: center; color: white;">
                                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                            </div>
                        </button>
                    </div>

                    <!-- Rekap Bulanan Grid -->
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                        <h3 style="font-size: 1.1rem; color: var(--text-primary); margin:0;">Rekap Bulan Ini</h3>
                        <span style="font-size: 0.8rem; color: var(--text-muted); font-weight:500;">${new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</span>
                    </div>

                    <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 22px;">
                        <button type="button" onclick="App.showAbsensiList('Izin', 'I')" style="background: white; border-radius: 14px; padding: 12px 6px; text-align: center; box-shadow: var(--shadow-sm); border: 1px solid #e2e8f0; cursor: pointer; transition: transform 0.1s;">
                            <div style="color: var(--warning); font-size: 1.4rem; font-weight: 800; line-height: 1.1; margin-bottom: 4px;">${data.izin || 0}</div>
                            <div style="font-size: 0.75rem; color: var(--text-secondary); font-weight: 600;">Izin</div>
                        </button>
                        <button type="button" onclick="App.showAbsensiList('Sakit', 'S')" style="background: white; border-radius: 14px; padding: 12px 6px; text-align: center; box-shadow: var(--shadow-sm); border: 1px solid #e2e8f0; cursor: pointer; transition: transform 0.1s;">
                            <div style="color: var(--info); font-size: 1.4rem; font-weight: 800; line-height: 1.1; margin-bottom: 4px;">${data.sakit || 0}</div>
                            <div style="font-size: 0.75rem; color: var(--text-secondary); font-weight: 600;">Sakit</div>
                        </button>
                        <button type="button" onclick="App.showAbsensiList('Alpha', 'A')" style="background: white; border-radius: 14px; padding: 12px 6px; text-align: center; box-shadow: var(--shadow-sm); border: 1px solid #e2e8f0; cursor: pointer; transition: transform 0.1s;">
                            <div style="color: var(--danger); font-size: 1.4rem; font-weight: 800; line-height: 1.1; margin-bottom: 4px;">${data.alfa || 0}</div>
                            <div style="font-size: 0.75rem; color: var(--text-secondary); font-weight: 600;">Alpha</div>
                        </button>
                        <button type="button" onclick="App.showAbsensiList('Terlambat', 'T')" style="background: white; border-radius: 14px; padding: 12px 6px; text-align: center; box-shadow: var(--shadow-sm); border: 1px solid #e2e8f0; cursor: pointer; transition: transform 0.1s;">
                            <div style="color: #f97316; font-size: 1.4rem; font-weight: 800; line-height: 1.1; margin-bottom: 4px;">${data.terlambat || 0}</div>
                            <div style="font-size: 0.75rem; color: var(--text-secondary); font-weight: 600;">Telat</div>
                        </button>
                    </div>

                    <!-- Background Web Push Status Card -->
                    <div id="siswaDashboardPushCard" style="margin-bottom: 12px;"></div>

                    <!-- Akses E-Sarpras (Khusus Murid yang Diberi Akses di Akses Modul E-Sarpras) -->
                    ${(data.sarpras_access && data.sarpras_access.enabled) ? `
                    <div class="card" onclick="window.open('../modules/e-sarpras/index.php?token=' + encodeURIComponent(App.state.token || ''), '_blank')" style="margin-bottom: 12px; background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #3b82f6; padding: 15px 16px; border-radius: 18px; cursor: pointer; box-shadow: 0 4px 14px rgba(59, 130, 246, 0.14);">
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
                            <div style="display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1;">
                                <div style="width: 42px; height: 42px; border-radius: 12px; background: #2563eb; color: #ffffff; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h1"/><path d="M9 13h1"/><path d="M9 17h1"/></svg>
                                </div>
                                <div style="min-width: 0;">
                                    <div style="font-weight: 800; font-size: 0.94rem; color: #1e3a8a;">E-Sarpras</div>
                                    <div style="font-size: 0.76rem; color: #1e40af; margin-top: 2px;">Akses Peminjaman &amp; Sarpras (${data.sarpras_access.role_name || 'Murid'})</div>
                                </div>
                            </div>
                            <button type="button" class="btn btn-sm" onclick="event.stopPropagation(); window.open('../modules/e-sarpras/index.php?token=' + encodeURIComponent(App.state.token || ''), '_blank')" style="background: #2563eb; color: #ffffff; font-weight: 700; border-radius: 10px; border: none; padding: 8px 14px; white-space: nowrap; flex-shrink: 0; cursor: pointer;">
                                Buka
                            </button>
                        </div>
                    </div>
                    ` : ''}

                    <!-- Pengingat Belum Isi E-Performance (Penilaian Guru) -->
                    ${(data.eperformance_reminder && data.eperformance_reminder.has_pending) ? `
                    <div class="card" onclick="App.openEPerformance()" style="margin-bottom: 12px; background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border: 1.5px solid #f59e0b; padding: 15px 16px; border-radius: 18px; cursor: pointer; box-shadow: 0 4px 14px rgba(245, 158, 11, 0.16);">
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
                            <div style="display: flex; align-items: flex-start; gap: 12px; min-width: 0; flex: 1;">
                                <div style="width: 42px; height: 42px; border-radius: 12px; background: #f59e0b; color: #ffffff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 1.25rem;">📝</div>
                                <div style="min-width: 0;">
                                    <div style="font-weight: 800; font-size: 0.92rem; color: #92400e;">Belum Isi E-Performance</div>
                                    <div style="font-size: 0.76rem; color: #78350f; margin-top: 2px; line-height: 1.4;">
                                        Tersisa <strong>${data.eperformance_reminder.pending_targets}</strong> dari ${data.eperformance_reminder.total_targets} guru yang belum dinilai (${data.eperformance_reminder.periode_judul || 'Periode Aktif'}).
                                    </div>
                                    ${data.eperformance_reminder.tgl_selesai ? `<div style="font-size: 0.7rem; font-weight: 700; color: #b45309; margin-top: 4px;">⏰ Batas: ${data.eperformance_reminder.tgl_selesai}</div>` : ''}
                                </div>
                            </div>
                            <button type="button" class="btn btn-sm" onclick="event.stopPropagation(); App.openEPerformance()" style="background: #d97706; color: #ffffff; font-weight: 700; border-radius: 10px; border: none; padding: 8px 12px; white-space: nowrap; flex-shrink: 0; cursor: pointer;">
                                Isi Nilai
                            </button>
                        </div>
                    </div>
                    ` : ''}

                    <!-- Kartu Ujian Banner -->
                    ${data.global_cbt_active ? `
                    <div class="card" style="margin-bottom: 12px; background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color: white; border: none; padding: 18px; border-radius: 18px; position: relative; overflow: hidden; box-shadow: 0 4px 15px rgba(15, 23, 42, 0.25);">
                        <div style="position: absolute; right: -20px; top: -20px; width: 100px; height: 100px; border-radius: 50%; background: rgba(255, 255, 255, 0.08); pointer-events: none;"></div>
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; position: relative; z-index: 1;">
                            <div style="display: flex; align-items: center; gap: 14px;">
                                <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(255,255,255,0.18); display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: #fff;">
                                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                                        <rect x="2" y="3" width="20" height="14" rx="2"/>
                                        <line x1="8" y1="21" x2="16" y2="21"/>
                                        <line x1="12" y1="17" x2="12" y2="21"/>
                                    </svg>
                                </div>
                                <div>
                                    <div style="font-weight: 800; font-size: 1.05rem; color: #fff; margin-bottom: 2px;">Kartu Ujian</div>
                                    <div style="font-size: 0.78rem; color: rgba(255,255,255,0.85);">Cek status, pratinjau & unduh PDF</div>
                                </div>
                            </div>
                            <button type="button" class="btn btn-sm" onclick="App.openExamCard()" style="background: #ffffff; color: #0f172a; font-weight: 700; border-radius: 10px; border: none; padding: 8px 14px; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,0.15); cursor: pointer;">
                                Buka Kartu
                            </button>
                        </div>
                    </div>
                    ` : `
                    <div class="card" style="margin-bottom: 12px; background: rgba(0,0,0,0.03); border: 1px dashed rgba(0,0,0,0.1); padding: 18px; border-radius: 18px;">
                        <div style="display: flex; align-items: center; gap: 14px;">
                            <div style="width: 44px; height: 44px; border-radius: 12px; background: rgba(0,0,0,0.05); display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: #64748b;">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">
                                    <rect x="2" y="3" width="20" height="14" rx="2"/>
                                    <line x1="8" y1="21" x2="16" y2="21"/>
                                    <line x1="12" y1="17" x2="12" y2="21"/>
                                </svg>
                            </div>
                            <div>
                                <div style="font-weight: 700; font-size: 1.05rem; color: #475569; margin-bottom: 2px;">Kartu Ujian</div>
                                <div style="font-size: 0.78rem; color: #64748b;">Belum ada kartu ujian Aktif</div>
                            </div>
                        </div>
                    </div>
                    `}

                    <!-- Shortcut Action Cards -->
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                        <button class="card" onclick="location.hash='#/izin'" style="text-align: left; padding: 16px; border-radius: 18px; cursor: pointer; border: 1px solid #e2e8f0; display: flex; align-items: center; gap: 12px; width: 100%;">
                            <div style="width: 40px; height: 40px; border-radius: 12px; background: var(--info-light); color: var(--info); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/></svg>
                            </div>
                            <div>
                                <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-primary);">Buat Izin</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Ajukan surat izin</div>
                            </div>
                        </button>
                        <button class="card" onclick="location.hash='#/bk'" style="text-align: left; padding: 16px; border-radius: 18px; cursor: pointer; border: 1px solid #e2e8f0; display: flex; align-items: center; gap: 12px; width: 100%;">
                            <div style="width: 40px; height: 40px; border-radius: 12px; background: var(--purple-light); color: var(--purple); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                            </div>
                            <div>
                                <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-primary);">Catatan BK</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Lihat buku BK</div>
                            </div>
                        </button>
                    </div>
                    
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px;">
                        <button class="card" onclick="location.hash='#/jadwal'" style="text-align: left; padding: 16px; border-radius: 18px; cursor: pointer; border: 1px solid #e2e8f0; display: flex; align-items: center; gap: 12px; width: 100%;">
                            <div style="width: 40px; height: 40px; border-radius: 12px; background: #e0f2fe; color: #0284c7; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                            </div>
                            <div>
                                <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-primary);">Jadwal</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Pelajaran</div>
                            </div>
                        </button>
                        <button class="card" onclick="location.hash='#/konsultasi'" style="text-align: left; padding: 16px; border-radius: 18px; cursor: pointer; border: 1px solid #e2e8f0; display: flex; align-items: center; gap: 12px; width: 100%;">
                            <div style="width: 40px; height: 40px; border-radius: 12px; background: #dcfce7; color: #16a34a; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                            </div>
                            <div>
                                <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-primary);">Konsultasi</div>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Guru Wali</div>
                            </div>
                        </button>
                    </div>

                    <div style="margin-top: 12px;">
                        <button class="card" onclick="location.hash='#/ekskur'" style="text-align: left; padding: 15px 16px; border-radius: 18px; cursor: pointer; border: 1px solid #fde68a; background: linear-gradient(135deg, #fffbeb 0%, #ffffff 100%); display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;">
                            <div style="display: flex; align-items: center; gap: 12px;">
                                <div style="width: 42px; height: 42px; border-radius: 12px; background: #fef3c7; color: #d97706; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                                </div>
                                <div>
                                    <div style="font-weight: 800; font-size: 0.96rem; color: #0f172a;">Ekskur</div>
                                    <div style="font-size: 0.76rem; color: #64748b;">Pengembangan Diri dan Kemampuan</div>
                                </div>
                            </div>
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#94a3b8" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                    </div>

                    <div style="margin-top: 12px;">
                        <button class="card" onclick="location.hash='#/ibadah'" style="text-align: left; padding: 15px 16px; border-radius: 18px; cursor: pointer; border: 1px solid #a7f3d0; background: linear-gradient(135deg, #ecfdf5 0%, #ffffff 100%); display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%;">
                            <div style="display: flex; align-items: center; gap: 12px;">
                                <div style="width: 42px; height: 42px; border-radius: 12px; background: #d1fae5; color: #059669; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                                    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/><path d="M9 12l2 2 4-4"/></svg>
                                </div>
                                <div>
                                    <div style="font-weight: 800; font-size: 0.96rem; color: #064e3b;">Checklist Ibadah</div>
                                    <div style="font-size: 0.76rem; color: #047857;">Sholat 5 Waktu, Tilawah, Dzikir &amp; Tadabbur</div>
                                </div>
                            </div>
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#059669" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                        </button>
                    </div>

                    <div style="margin-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
                        <button class="card" onclick="location.hash='#/karyaku'" style="text-align: left; padding: 14px; border-radius: 18px; cursor: pointer; border: 1px solid #c7d2fe; background: linear-gradient(135deg, #eef2ff 0%, #ffffff 100%); display: flex; flex-direction: column; gap: 8px; width: 100%;">
                            <div style="width: 40px; height: 40px; border-radius: 12px; background: #e0e7ff; color: #4f46e5; display: flex; align-items: center; justify-content: center;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                            </div>
                            <div>
                                <div style="font-weight: 800; font-size: 0.92rem; color: #312e81;">Karyaku</div>
                                <div style="font-size: 0.72rem; color: #4338ca;">My Portofolio &amp; Tim</div>
                            </div>
                        </button>
                        <button class="card" onclick="location.hash='#/agenda'" style="text-align: left; padding: 14px; border-radius: 18px; cursor: pointer; border: 1px solid #bfdbfe; background: linear-gradient(135deg, #eff6ff 0%, #ffffff 100%); display: flex; flex-direction: column; gap: 8px; width: 100%;">
                            <div style="width: 40px; height: 40px; border-radius: 12px; background: #dbeafe; color: #2563eb; display: flex; align-items: center; justify-content: center;">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            </div>
                            <div>
                                <div style="font-weight: 800; font-size: 0.92rem; color: #1e3a8a;">Agenda Sekolah</div>
                                <div style="font-size: 0.72rem; color: #1d4ed8;">Jadwal Per Bulan</div>
                            </div>
                        </button>
                    </div>

                    <!-- Ujian Aktif Section -->
                    <div style="margin-top: 24px;">
                        <h3 style="font-size: 1.1rem; color: var(--text-primary); margin:0 0 12px;">Ujian Aktif (CBT)</h3>
                        <div id="uiActiveExams">
                            ${(data.active_exams && data.active_exams.length > 0) ? data.active_exams.map(e => `
                                <div class="card" onclick="window.location.href='../modules/e-examination/student/login.php'" style="margin-bottom: 12px; padding: 16px; border-radius: 18px; border: 1px solid #e2e8f0; display:flex; flex-direction:column; gap:12px; background: white; cursor: pointer; transition: all 0.2s;">
                                    <div>
                                        <div style="font-weight:700; font-size:1.05rem; color:#0f172a; margin-bottom:4px;">${e.judul}</div>
                                        <div style="font-size:0.8rem; color:#64748b; margin-bottom: 8px;">${e.nama_bank_soal} • ${e.durasi_menit} Menit</div>
                                    </div>
                                    <button class="btn btn-primary" style="width:100%; border-radius:12px; font-weight:600; padding:10px; pointer-events: none;">
                                        Menuju CBT
                                    </button>
                                </div>
                            `).join('') : `
                                <div class="card" style="text-align:center; padding:24px; color:#94a3b8; border-radius:18px; border:1px dashed #cbd5e1; background:transparent;">
                                    <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" style="margin-bottom:8px; opacity:0.5; margin-left:auto; margin-right:auto; display:block;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                                    <div style="font-size:0.85rem;">Tidak ada ujian aktif saat ini.</div>
                                </div>
                            `}
                        </div>
                    </div>

                </div>
            `;
        },

        izin(data) {
            const list = Array.isArray(data) ? data : [];
            let listHTML = list.length ? list.map(i => {
                const isApproved = i.status === 'Disetujui' || i.status === 'Approved';
                const isRejected = i.status === 'Ditolak' || i.status === 'Rejected';
                const badgeClass = isApproved ? 'badge-success' : (isRejected ? 'badge-danger' : 'badge-warning');
                const statusText = isApproved ? 'Disetujui' : (isRejected ? 'Ditolak' : 'Menunggu');

                return `
                    <div class="card" style="margin-bottom: 12px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <div style="font-weight: 700; color: var(--text-primary); font-size: 0.95rem;">📅 ${i.tanggal_indo || i.tanggal}</div>
                            <span class="badge ${badgeClass}">${statusText}</span>
                        </div>
                        <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 4px;">
                            Kategori: <strong style="color: var(--text-primary);">${i.jenis}</strong>
                        </div>
                        <div style="font-size: 0.85rem; color: var(--text-secondary); line-height: 1.45; background: #f8fafc; padding: 8px 12px; border-radius: 10px; border: 1px solid #f1f5f9;">
                            ${i.keterangan || '-'}
                        </div>
                    </div>
                `;
            }).join('') : `
                <div class="card" style="text-align: center; padding: 40px 20px; color: var(--text-muted);">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity: 0.4; margin-bottom: 12px;">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                        <line x1="16" y1="2" x2="16" y2="6"/>
                        <line x1="8" y1="2" x2="8" y2="6"/>
                        <line x1="3" y1="10" x2="21" y2="10"/>
                    </svg>
                    <h4 style="margin: 0 0 4px; font-size: 1.05rem; color: var(--text-primary);">Belum Ada Riwayat Izin</h4>
                    <p style="margin: 0; font-size: 0.85rem; color: var(--text-muted);">Anda belum pernah mengajukan permohonan izin atau sakit.</p>
                </div>
            `;

            return `
                <div class="page-enter">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;">
                        <div>
                            <h2 style="margin: 0 0 2px; font-size: 1.35rem;">Pengajuan Izin</h2>
                            <p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">Riwayat dan permohonan tidak masuk sekolah</p>
                        </div>
                        <button class="btn btn-primary btn-sm" onclick="App.showIzinModal()" style="border-radius: 12px; box-shadow: var(--shadow-sm);">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Buat Izin
                        </button>
                    </div>
                    ${listHTML}
                </div>
            `;
        },

        kehadiran(data) {
            const logs = Array.isArray(data.logs) ? data.logs : [];
            const kelas = Array.isArray(data.kelas) ? data.kelas : [];
            const sesi = data.sesi || {};
            const settings = data.settings || {};

            // Format Datang
            const masukData = sesi.masuk;
            const masukWaktu = masukData ? (masukData.waktu + (masukData.waktu.includes(':') ? ' WIB' : '')) : '--:--';
            const masukBadge = masukData 
                ? `<span class="badge ${masukData.is_terlambat ? 'badge-danger' : 'badge-success'}">${masukData.status || (masukData.is_terlambat ? 'Terlambat' : 'Tepat Waktu')}</span>`
                : `<span class="badge" style="background: #f1f5f9; color: #64748b; border: 1px solid #e2e8f0;">Belum Tap</span>`;

            // Format Istirahat
            const istirahatData = sesi.istirahat;
            const istirahatWaktu = istirahatData ? (istirahatData.waktu + (istirahatData.waktu.includes(':') ? ' WIB' : '')) : '--:--';
            const istirahatBadge = istirahatData
                ? `<span class="badge badge-info">${istirahatData.status || 'Istirahat'}</span>`
                : `<span class="badge" style="background: #f1f5f9; color: #64748b; border: 1px solid #e2e8f0;">Belum Tap</span>`;

            // Format Pulang
            const pulangData = sesi.pulang;
            const pulangWaktu = pulangData ? (pulangData.waktu + (pulangData.waktu.includes(':') ? ' WIB' : '')) : '--:--';
            const pulangBadge = pulangData
                ? `<span class="badge badge-warning">${pulangData.status || 'Pulang'}</span>`
                : `<span class="badge" style="background: #f1f5f9; color: #64748b; border: 1px solid #e2e8f0;">Belum Tap</span>`;

            let logsHTML = logs.length ? logs.map(l => {
                const badgeCls = l.badge_class || (l.sesi === 'masuk' ? 'badge-success' : (l.sesi === 'istirahat' ? 'badge-info' : 'badge-warning'));
                const statusLbl = l.status_label || (l.sesi === 'masuk' ? 'Masuk' : (l.sesi === 'istirahat' ? 'Istirahat' : 'Pulang'));
                const desc = l.keterangan_sesi || 'Mesin Presensi Gerbang (Fingerprint/Face)';

                return `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px dashed #e2e8f0;">
                    <div>
                        <div style="font-weight: 700; color: var(--text-primary); font-size: 1.05rem;">${l.waktu} WIB</div>
                        <div style="font-size: 0.78rem; color: var(--text-muted);">${desc}</div>
                    </div>
                    <span class="badge ${badgeCls}">
                        ${statusLbl}
                    </span>
                </div>
            `;
            }).join('') : '<div style="text-align: center; font-size: 0.85rem; color: var(--text-muted); padding: 20px 0;">Belum ada tap mesin presensi hari ini</div>';

            let kelasHTML = kelas.length ? kelas.map(k => `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px dashed #e2e8f0;">
                    <div>
                        <div style="font-weight: 700; color: var(--text-primary); font-size: 0.95rem;">Jam Pelajaran ke-${k.jam_ke}</div>
                        <div style="font-size: 0.78rem; color: var(--text-muted);">Presensi oleh Guru Mata Pelajaran</div>
                    </div>
                    <div style="font-weight: 800; font-size: 1.15rem; color: ${k.status === 'H' ? 'var(--success)' : (k.status === 'I' ? 'var(--warning)' : (k.status === 'S' ? 'var(--info)' : 'var(--danger)'))};">
                        ${k.status}
                    </div>
                </div>
            `).join('') : '<div style="text-align: center; font-size: 0.85rem; color: var(--text-muted); padding: 20px 0;">Belum ada presensi kelas dari guru hari ini</div>';

            return `
                <div class="page-enter">
                    <div style="margin-bottom: 18px;">
                        <h2 style="margin: 0 0 2px; font-size: 1.35rem;">Kehadiran Hari Ini</h2>
                        <p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                    </div>

                    <!-- Ringkasan 3 Sesi Sesuai Aturan E-Academic -->
                    <div class="card" style="margin-bottom: 16px; padding: 16px;">
                        <div style="font-size: 0.85rem; font-weight: 700; color: var(--text-primary); margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                                <span>Status Sesi Hari Ini</span>
                            </div>
                            <span style="font-size: 0.72rem; color: var(--primary); font-weight: 600; background: rgba(59, 130, 246, 0.1); padding: 3px 8px; border-radius: 6px;">Jadwal E-Academic</span>
                        </div>
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; text-align: center;">
                            <!-- Sesi 1: Datang -->
                            <div style="background: var(--bg-surface, #f8fafc); border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 6px; display: flex; flex-direction: column; justify-content: space-between; min-height: 105px;">
                                <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; letter-spacing: 0.5px;">DATANG</div>
                                <div style="font-size: 1.05rem; font-weight: 800; color: var(--text-primary); margin: 4px 0;">${masukWaktu}</div>
                                <div>${masukBadge}</div>
                                <div style="font-size: 0.68rem; color: var(--text-muted); margin-top: 6px;">Batas ${settings.waktu_terlambat || '06:30'}</div>
                            </div>
                            <!-- Sesi 2: Istirahat -->
                            <div style="background: var(--bg-surface, #f8fafc); border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 6px; display: flex; flex-direction: column; justify-content: space-between; min-height: 105px;">
                                <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; letter-spacing: 0.5px;">ISTIRAHAT</div>
                                <div style="font-size: 1.05rem; font-weight: 800; color: var(--text-primary); margin: 4px 0;">${istirahatWaktu}</div>
                                <div>${istirahatBadge}</div>
                                <div style="font-size: 0.68rem; color: var(--text-muted); margin-top: 6px;">${settings.waktu_istirahat_mulai || '09:30'} - ${settings.waktu_istirahat_selesai || '10:15'}</div>
                            </div>
                            <!-- Sesi 3: Pulang -->
                            <div style="background: var(--bg-surface, #f8fafc); border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 6px; display: flex; flex-direction: column; justify-content: space-between; min-height: 105px;">
                                <div style="font-size: 0.72rem; color: var(--text-muted); font-weight: 700; letter-spacing: 0.5px;">PULANG</div>
                                <div style="font-size: 1.05rem; font-weight: 800; color: var(--text-primary); margin: 4px 0;">${pulangWaktu}</div>
                                <div>${pulangBadge}</div>
                                <div style="font-size: 0.68rem; color: var(--text-muted); margin-top: 6px;">Mulai ${settings.waktu_pulang_mulai || '13:30'}</div>
                            </div>
                        </div>
                    </div>
                    
                    <!-- Presensi Gerbang Card -->
                    <div class="card" style="margin-bottom: 16px;">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
                            <div style="width: 34px; height: 34px; border-radius: 10px; background: var(--info-light); color: var(--info); display: flex; align-items: center; justify-content: center;">
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                            </div>
                            <div>
                                <h3 style="margin: 0; font-size: 1.05rem; color: var(--text-primary);">Presensi Gerbang (E-Absen)</h3>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Data otomatis dari mesin sidik jari/wajah</div>
                            </div>
                        </div>
                        ${logsHTML}
                    </div>

                    <!-- Presensi Kelas Card -->
                    <div class="card">
                        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px;">
                            <div style="width: 34px; height: 34px; border-radius: 10px; background: var(--success-light); color: var(--success); display: flex; align-items: center; justify-content: center;">
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                            </div>
                            <div>
                                <h3 style="margin: 0; font-size: 1.05rem; color: var(--text-primary);">Presensi Kelas (Guru Mapel)</h3>
                                <div style="font-size: 0.75rem; color: var(--text-muted);">Data presensi di setiap jam pelajaran</div>
                            </div>
                        </div>
                        ${kelasHTML}
                    </div>
                </div>
            `;
        },

        bk(data) {
            const list = Array.isArray(data) ? data : [];
            const badgeClassMap = {
                'badge-warning': 'badge-warning',
                'badge-danger': 'badge-danger',
                'badge-success': 'badge-success',
                'badge-primary': 'badge-primary',
                'badge-info': 'badge-info'
            };

            let bkHTML = list.length ? list.map(b => {
                const badgeCls = badgeClassMap[b.warna_badge] || 'badge-info';
                let fotoUrl = '';
                if (b.foto) {
                    fotoUrl = b.foto.startsWith('http') || b.foto.startsWith('data:') ? b.foto : ('../' + b.foto.replace(/^\/+/, ''));
                }
                return `
                    <div class="card" style="margin-bottom: 14px; position: relative;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 8px;">
                            <span class="badge ${badgeCls}">
                                ${b.jenis || 'Konsultasi'}
                            </span>
                            <div style="font-size: 0.8rem; color: var(--text-muted); font-weight: 500;">📅 ${b.tanggal_indo || b.tanggal}</div>
                        </div>
                        <div style="font-size: 0.92rem; color: var(--text-primary); line-height: 1.6; margin-bottom: 10px; white-space: pre-wrap; background: #f8fafc; padding: 10px 14px; border-radius: 12px; border: 1px solid #f1f5f9;">${b.catatan}</div>
                        ${fotoUrl ? `
                            <div style="margin-bottom: 12px;">
                                <div style="font-size: 0.75rem; font-weight: 600; color: var(--text-secondary); margin-bottom: 6px;">📷 Lampiran Foto Bukti:</div>
                                <div style="position: relative; display: inline-block; max-width: 100%;">
                                    <img src="${fotoUrl}" alt="Lampiran Foto" style="max-height: 220px; max-width: 100%; border-radius: 10px; border: 1px solid #e2e8f0; object-fit: cover; cursor: pointer; display: block; box-shadow: 0 2px 6px rgba(0,0,0,0.06);" onclick="App.showImageLightbox(this.src)" onerror="this.parentElement.style.display='none'">
                                </div>
                            </div>
                        ` : ''}
                        ${b.dicatat_nama ? `
                            <div style="font-size: 0.78rem; color: var(--text-muted); display: flex; align-items: center; gap: 6px;">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                Dicatat oleh: <strong style="color: var(--text-secondary);">${b.dicatat_nama}</strong>
                            </div>
                        ` : ''}
                    </div>
                `;
            }).join('') : `
                <div class="card" style="text-align: center; padding: 40px 20px; color: var(--text-muted);">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity: 0.4; margin-bottom: 12px;">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                    </svg>
                    <h4 style="margin: 0 0 6px; font-size: 1.05rem; color: var(--text-primary);">Belum Ada Catatan</h4>
                    <p style="margin: 0; font-size: 0.85rem; color: var(--text-muted);">Buku penghubung & bimbingan konseling belum memiliki catatan untuk Anda.</p>
                </div>
            `;

            return `
                <div class="page-enter">
                    <div style="margin-bottom: 18px;">
                        <h2 style="margin: 0 0 2px; font-size: 1.35rem;">📖 Buku Penghubung & BK</h2>
                        <p style="margin: 0; font-size: 0.8rem; color: var(--text-muted);">Catatan prestasi, kedisiplinan, konsultasi, dan perkembangan siswa</p>
                    </div>
                    ${bkHTML}
                </div>
            `;
        }
    },

    showImageLightbox(src) {
        if (!src) return;
        const existing = document.getElementById('imageLightboxModal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id = 'imageLightboxModal';
        modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; align-items:center; justify-content:center; padding:16px; backdrop-filter:blur(4px);';
        modal.innerHTML = `
            <div style="position:relative; max-width:92%; max-height:92%; text-align:center;">
                <button type="button" style="position:absolute; top:-36px; right:0; background:rgba(255,255,255,0.25); border:none; color:white; width:32px; height:32px; border-radius:50%; cursor:pointer; display:flex; align-items:center; justify-content:center; font-size:18px; font-weight:bold;">✕</button>
                <img src="${src}" style="max-width:100%; max-height:80vh; border-radius:12px; box-shadow:0 10px 30px rgba(0,0,0,0.5); object-fit:contain; display:block; margin:0 auto;" alt="Pratinjau Foto">
            </div>
        `;
        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.tagName === 'BUTTON') modal.remove();
        });
        document.body.appendChild(modal);
    },

    showIzinModal() {
        // Use local date formatted as YYYY-MM-DD
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const defaultDate = `${year}-${month}-${day}`;

        const modalHtml = `
            <div id="izinModalOverlay" class="modal-overlay">
                <div class="modal-sheet" id="izinModalSheet">
                    <div class="modal-sheet-header">
                        <h3 class="modal-sheet-title">Formulir Izin Siswa</h3>
                        <button type="button" class="modal-sheet-close" id="btnCloseIzinModal" title="Tutup">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <form id="formIzinModal">
                        <div class="form-group">
                            <label class="form-label">Tanggal Izin / Sakit</label>
                            <input type="date" id="izinTanggal" class="form-control" required value="${defaultDate}">
                        </div>
                        <div class="form-group">
                            <label class="form-label">Jenis Permohonan</label>
                            <select id="izinJenis" class="form-control" required style="background:#fff;">
                                <option value="Sakit">Sakit</option>
                                <option value="Izin" selected>Izin</option>
                                <option value="Lainnya">Lainnya</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Keterangan / Alasan Lengkap</label>
                            <textarea id="izinKet" class="form-control" rows="3" required placeholder="Tuliskan keterangan izin atau sakit secara lengkap..." style="resize:vertical; min-height:80px;"></textarea>
                        </div>
                        <div class="flex gap-2 mt-4">
                            <button type="button" class="btn btn-secondary btn-block" id="btnBatalIzin">Batal</button>
                            <button type="submit" class="btn btn-primary btn-block" id="btnSubmitIzin">
                                <span class="btn-label">Kirim Pengajuan</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        const container = document.getElementById('modalContainer');
        if (!container) return;
        container.innerHTML = modalHtml;

        const overlay = document.getElementById('izinModalOverlay');
        const sheet = document.getElementById('izinModalSheet');
        const btnClose = document.getElementById('btnCloseIzinModal');
        const btnBatal = document.getElementById('btnBatalIzin');
        const form = document.getElementById('formIzinModal');

        const closeModal = () => {
            if (overlay) {
                overlay.style.opacity = '0';
                if (sheet) sheet.style.transform = 'translateY(100%)';
                setTimeout(() => { overlay.remove(); }, 250);
            }
        };

        if (btnClose) btnClose.addEventListener('click', closeModal);
        if (btnBatal) btnBatal.addEventListener('click', closeModal);
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) closeModal();
            });
        }

        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                App.submitIzin(closeModal);
            });
        }
    },

    submitIzin(onSuccessCallback) {
        const tglInput = document.getElementById('izinTanggal');
        const jenisInput = document.getElementById('izinJenis');
        const ketInput = document.getElementById('izinKet');
        const submitBtn = document.getElementById('btnSubmitIzin');

        if (!tglInput || !jenisInput || !ketInput) return;

        const payload = {
            tanggal: tglInput.value.trim(),
            jenis: jenisInput.value.trim(),
            keterangan: ketInput.value.trim()
        };

        if (!payload.tanggal || !payload.keterangan) {
            this.showToast('Harap lengkapi semua data formulir.', 'warning');
            return;
        }

        if (submitBtn) {
            submitBtn.classList.add('loading');
            submitBtn.disabled = true;
        }

        this.apiPost('api/kehadiran.php?action=submit_izin', payload)
            .then(res => {
                if (res.success) {
                    this.showToast('Pengajuan permohonan izin berhasil dikirim!', 'success');
                    if (typeof onSuccessCallback === 'function') {
                        onSuccessCallback();
                    } else {
                        const overlay = document.getElementById('izinModalOverlay');
                        if (overlay) overlay.remove();
                    }
                    // Refresh view
                    this.loadView('izin');
                } else {
                    this.showToast(res.message || 'Gagal mengirim pengajuan izin.', 'error');
                }
            })
            .catch(err => {
                this.showToast('Terjadi kesalahan jaringan saat mengirim izin.', 'error');
            })
            .finally(() => {
                if (submitBtn) {
                    submitBtn.classList.remove('loading');
                    submitBtn.disabled = false;
                }
            });
    },

    closeActiveModal() {
        const container = document.getElementById('modalContainer');
        if (container) {
            const overlay = container.querySelector('.modal-overlay');
            if (overlay) {
                overlay.classList.add('closing');
                setTimeout(() => { container.innerHTML = ''; }, 240);
            } else {
                container.innerHTML = '';
            }
        }
    },

    showCalendar() {
        const data = this.state.calendarData || {};
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        
        let html = `
            <div style="padding: 15px;">
                <h4 style="margin: 0 0 15px; text-align: center; color: var(--primary);">Kalender Kehadiran</h4>
                <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; text-align: center; margin-bottom: 10px; font-weight: 600; font-size: 0.8rem; color: var(--text-secondary);">
                    <div>M</div><div>S</div><div>S</div><div>R</div><div>K</div><div>J</div><div>S</div>
                </div>
                <div style="display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; text-align: center; font-size: 0.85rem;">
        `;
        
        let firstDay = new Date(year, month, 1).getDay();
        for (let i = 0; i < firstDay; i++) {
            html += `<div></div>`;
        }
        
        for (let i = 1; i <= daysInMonth; i++) {
            const dateStr = `${year}-${String(month+1).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
            const st = data[dateStr];
            let bg = '#f1f5f9';
            let color = '#64748b';
            let tooltip = '';
            
            if (st === 'H') { bg = '#dcfce7'; color = '#16a34a'; tooltip = 'Hadir Tepat Waktu'; }
            else if (st === 'T') { bg = '#ffedd5'; color = '#ea580c'; tooltip = 'Hadir Terlambat'; }
            else if (st === 'I') { bg = '#fef9c3'; color = '#ca8a04'; tooltip = 'Izin'; }
            else if (st === 'S') { bg = '#e0f2fe'; color = '#0284c7'; tooltip = 'Sakit'; }
            else if (st === 'A') { bg = '#fee2e2'; color = '#dc2626'; tooltip = 'Alpha'; }
            
            html += `<div title="${tooltip}" style="background: ${bg}; color: ${color}; border-radius: 8px; padding: 8px 0; font-weight: 600;">${i}</div>`;
        }
        
        html += `
                </div>
                <div style="margin-top: 20px; font-size: 0.75rem; display: flex; flex-wrap: wrap; gap: 10px; justify-content: center;">
                    <div style="display: flex; align-items: center; gap: 4px;"><span style="display:inline-block; width:12px; height:12px; background:#dcfce7; border-radius:3px;"></span> Hadir</div>
                    <div style="display: flex; align-items: center; gap: 4px;"><span style="display:inline-block; width:12px; height:12px; background:#ffedd5; border-radius:3px;"></span> Terlambat</div>
                    <div style="display: flex; align-items: center; gap: 4px;"><span style="display:inline-block; width:12px; height:12px; background:#fef9c3; border-radius:3px;"></span> Izin</div>
                    <div style="display: flex; align-items: center; gap: 4px;"><span style="display:inline-block; width:12px; height:12px; background:#e0f2fe; border-radius:3px;"></span> Sakit</div>
                    <div style="display: flex; align-items: center; gap: 4px;"><span style="display:inline-block; width:12px; height:12px; background:#fee2e2; border-radius:3px;"></span> Alpha</div>
                </div>
            </div>
        `;
        
        const c = document.getElementById('modalContainer');
        if (c) c.innerHTML = `
            <div class="modal-overlay active" id="calendarModalOverlay" onclick="App.closeActiveModal()">
                <div class="modal-sheet active" onclick="event.stopPropagation()">
                    <div class="modal-sheet-indicator"></div>
                    ${html}
                    <button class="btn btn-block" style="margin-top:15px; background: #f1f5f9; color: #475569;" onclick="App.closeActiveModal()">Tutup</button>
                </div>
            </div>
        `;
    },

    showAbsensiList(title, type) {
        const data = this.state.calendarData || {};
        const dates = Object.keys(data).filter(k => data[k] === type).sort().reverse();
        
        let html = `
            <div style="padding: 15px;">
                <h4 style="margin: 0 0 15px; text-align: center; color: var(--primary);">Riwayat ${title}</h4>
                ${dates.length === 0 ? '<div style="text-align:center; padding: 20px; color: var(--text-muted);">Tidak ada catatan</div>' : 
                '<div style="display:flex; flex-direction:column; gap:8px;">' + dates.map(d => `
                    <div style="padding: 12px 15px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0; font-weight: 600; font-size: 0.9rem; color: var(--text-primary);">
                        ${new Date(d).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </div>
                `).join('') + '</div>'}
            </div>
        `;
        
        const c = document.getElementById('modalContainer');
        if (c) c.innerHTML = `
            <div class="modal-overlay active" id="absensiModalOverlay" onclick="App.closeActiveModal()">
                <div class="modal-sheet active" onclick="event.stopPropagation()">
                    <div class="modal-sheet-indicator"></div>
                    ${html}
                    <button class="btn btn-block" style="margin-top:15px; background: #f1f5f9; color: #475569;" onclick="App.closeActiveModal()">Tutup</button>
                </div>
            </div>
        `;
    },

    openExamCard() {
        this.showToast('Memeriksa status kartu ujian...', 'info');
        this.apiGet('api/exam_card.php')
            .then(res => {
                if (!res || !res.success || !res.data) {
                    this.showToast(res.message || 'Gagal memuat status kartu ujian.', 'error');
                    return;
                }

                const d = res.data;
                if (!d.has_exam) {
                    this._showExamCardModalEmpty(d.message || 'Belum ada ujian aktif yang dijadwalkan.');
                    return;
                }

                const exams = Array.isArray(d.exams) && d.exams.length > 0 ? d.exams : [d];
                this._lastExamCards = exams;
                if (exams.length > 1) {
                    this._showExamCardModalList(exams);
                    return;
                }

                this._openSingleExamCardItem(exams[0]);
            })
            .catch(() => {
                this.showToast('Gagal terhubung ke server. Periksa koneksi Anda.', 'error');
            });
    },

    _openSingleExamCardItem(item) {
        if (!item) return;
        if (item.status === 'DITANGGUHKAN') {
            this._showExamCardModalSuspended(item);
        } else {
            this._showExamCardModalSuccess(item);
        }
    },

    _showExamCardModalList(exams) {
        const esc = (s) => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
        const listHtml = exams.map((ex, idx) => {
            const isOk = ex.status === 'OKE';
            const badgeStyle = isOk
                ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0;'
                : 'background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;';
            const dateText = (ex.exam_start_date && ex.exam_end_date)
                ? `${esc(ex.exam_start_date)} s/d ${esc(ex.exam_end_date)}`
                : (ex.exam_start_date ? esc(ex.exam_start_date) : '');
            return `
                <button type="button" onclick="App._openSingleExamCardItem(App._lastExamCards[${idx}])" style="width:100%;text-align:left;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:14px;padding:14px 16px;margin-bottom:10px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;">
                    <div style="min-width:0;flex:1;">
                        <div style="font-size:0.95rem;font-weight:800;color:#0f172a;margin-bottom:3px;">${esc(ex.exam_name)}</div>
                        ${dateText ? `<div style="font-size:0.75rem;color:#64748b;margin-bottom:6px;">📅 ${dateText}</div>` : ''}
                        <span style="display:inline-block;font-size:0.7rem;font-weight:700;padding:2px 9px;border-radius:999px;${badgeStyle}">${isOk ? 'OKE — Siap Unduh' : 'DITANGGUHKAN'}</span>
                    </div>
                    <span style="font-size:1.1rem;color:#64748b;flex-shrink:0;">&rarr;</span>
                </button>`;
        }).join('');

        const modalHtml = `
            <div class="modal-overlay" id="examCardModalOverlay">
                <div class="modal-sheet">
                    <div class="modal-sheet-header">
                        <h3 class="modal-sheet-title">Pilih Kartu Ujian (${exams.length} Aktif)</h3>
                        <button type="button" class="modal-sheet-close" onclick="App.closeActiveModal()" title="Tutup">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div style="padding: 8px 0 12px; max-height: 60vh; overflow-y: auto;">
                        <p style="font-size:0.82rem;color:#64748b;margin:0 0 12px;">Terdapat beberapa kartu ujian aktif untuk kelas Anda. Pilih kartu yang ingin dibuka:</p>
                        ${listHtml}
                    </div>
                    <button type="button" class="btn btn-secondary btn-block" onclick="App.closeActiveModal()">Tutup</button>
                </div>
            </div>
        `;
        const container = document.getElementById('modalContainer');
        if (container) {
            container.innerHTML = modalHtml;
            document.getElementById('examCardModalOverlay')?.addEventListener('click', (e) => {
                if (e.target.id === 'examCardModalOverlay') App.closeActiveModal();
            });
        }
    },

    _showExamCardModalEmpty(message) {
        const modalHtml = `
            <div class="modal-overlay" id="examCardModalOverlay">
                <div class="modal-sheet" style="text-align:center;">
                    <div class="modal-sheet-header">
                        <h3 class="modal-sheet-title">Kartu Ujian</h3>
                        <button type="button" class="modal-sheet-close" onclick="App.closeActiveModal()" title="Tutup">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div style="padding: 10px 0 20px;">
                        <div style="width: 56px; height: 56px; border-radius: 16px; background: var(--info-light); color: var(--info); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 14px;">
                            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                        </div>
                        <h4 style="font-size: 1.15rem; font-weight: 700; color: var(--text-primary); margin-bottom: 6px;">Belum Tersedia</h4>
                        <p style="font-size: 0.88rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 20px;">${message}</p>
                        <button type="button" class="btn btn-secondary btn-block" onclick="App.closeActiveModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
        const container = document.getElementById('modalContainer');
        if (container) {
            container.innerHTML = modalHtml;
            document.getElementById('examCardModalOverlay')?.addEventListener('click', (e) => {
                if (e.target.id === 'examCardModalOverlay') App.closeActiveModal();
            });
        }
    },

    _showExamCardModalSuspended(d) {
        const modalHtml = `
            <div class="modal-overlay" id="examCardModalOverlay">
                <div class="modal-sheet" style="text-align:center;">
                    <div class="modal-sheet-header">
                        <h3 class="modal-sheet-title">Status Kartu Ujian</h3>
                        <button type="button" class="modal-sheet-close" onclick="App.closeActiveModal()" title="Tutup">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div style="padding: 10px 0 10px;">
                        <div style="width: 58px; height: 58px; border-radius: 16px; background: var(--danger-light); color: var(--danger); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 12px; border: 1px solid var(--danger-border);">
                            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                        </div>
                        <div style="margin-bottom: 6px;">
                            <span class="badge badge-danger" style="font-size: 0.8rem; padding: 4px 12px;">STATUS: DITANGGUHKAN</span>
                        </div>
                        <h4 style="font-size: 1.18rem; font-weight: 800; color: #0f172a; margin-bottom: 2px;">${d.exam_name}</h4>
                        <div style="font-size: 0.8rem; color: #64748b; margin-bottom: 16px;">Tahun Pelajaran ${d.tahun_ajaran}</div>
                        
                        <div style="background: #fef2f2; border: 1.5px solid #fecaca; border-radius: 14px; padding: 14px 16px; margin-bottom: 16px; text-align: left;">
                            <div style="font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: #b91c1c; letter-spacing: 0.5px; margin-bottom: 4px;">Catatan Penangguhan:</div>
                            <div style="font-size: 0.92rem; color: #991b1b; line-height: 1.45; font-weight: 600;">${d.suspension_note || 'Silakan hubungi Wali Kelas / Waka. Kesiswaan'}</div>
                        </div>

                        <p style="font-size: 0.82rem; color: #64748b; line-height: 1.45; margin-bottom: 20px;">
                            Kartu ujian belum dapat diunduh karena masih berstatus ditangguhkan. Silakan hubungi Wali Kelas atau Waka. Kesiswaan untuk informasi lebih lanjut.
                        </p>

                        <button type="button" class="btn btn-secondary btn-block" onclick="App.closeActiveModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
        const container = document.getElementById('modalContainer');
        if (container) {
            container.innerHTML = modalHtml;
            document.getElementById('examCardModalOverlay')?.addEventListener('click', (e) => {
                if (e.target.id === 'examCardModalOverlay') App.closeActiveModal();
            });
        }
    },

    _showExamCardModalSuccess(d) {
        const modalHtml = `
            <div class="modal-overlay" id="examCardModalOverlay">
                <div class="modal-sheet" style="text-align:center;">
                    <div class="modal-sheet-header">
                        <h3 class="modal-sheet-title">Kartu Ujian Resmi</h3>
                        <button type="button" class="modal-sheet-close" onclick="App.closeActiveModal()" title="Tutup">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div style="padding: 6px 0 10px;">
                        <div style="margin-bottom: 8px;">
                            <span class="badge badge-success" style="font-size: 0.8rem; padding: 4px 12px;">✅ TERVERIFIKASI &bull; SIAP DIUNDUH</span>
                        </div>
                        <h4 style="font-size: 1.25rem; font-weight: 800; color: #0f172a; margin-bottom: 2px;">${d.exam_name}</h4>
                        <div style="font-size: 0.82rem; color: #64748b; margin-bottom: 16px;">Tahun Pelajaran ${d.tahun_ajaran}</div>
                        
                        <!-- Account Details Box -->
                        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; margin-bottom: 18px; text-align: left; font-size: 0.88rem;">
                            <div style="display:flex; justify-content:space-between; align-items:center; padding: 6px 0; border-bottom: 1px dashed #e2e8f0;">
                                <span style="color: #64748b;">Ruang Ujian:</span>
                                <strong style="color: #0f172a;">${d.ruang_ujian || '-'}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center; padding: 6px 0; border-bottom: 1px dashed #e2e8f0;">
                                <span style="color: #64748b;">Username Ujian:</span>
                                <strong style="color: #1e40af; font-family: monospace; font-size: 1rem; letter-spacing: 0.5px;">${d.exam_username || '-'}</strong>
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center; padding: 6px 0;">
                                <span style="color: #64748b;">Password Ujian:</span>
                                <strong style="color: #1e40af; font-family: monospace; font-size: 1rem; letter-spacing: 0.5px;">${d.exam_password || '-'}</strong>
                            </div>
                        </div>

                        <!-- Action Buttons -->
                        <div style="display: flex; flex-direction: column; gap: 10px;">
                            <button type="button" class="btn btn-primary btn-block" id="btnDownloadCardPortal" onclick="App.downloadExamCardPdf('${d.download_url}', '${encodeURIComponent(d.exam_name)}')" style="display:flex; align-items:center; justify-content:center; gap:8px; padding: 12px; font-weight: 700;">
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                <span class="btn-label">Unduh Kartu Ujian (PDF)</span>
                            </button>
                            <a href="${d.preview_url}" target="_blank" class="btn btn-secondary btn-block" style="text-decoration:none; display:flex; align-items:center; justify-content:center; gap:8px; padding: 12px; font-weight: 600;">
                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                <span>Lihat Pratinjau & Cetak</span>
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        `;
        const container = document.getElementById('modalContainer');
        if (container) {
            container.innerHTML = modalHtml;
            document.getElementById('examCardModalOverlay')?.addEventListener('click', (e) => {
                if (e.target.id === 'examCardModalOverlay') App.closeActiveModal();
            });
        }
    },

    downloadExamCardPdf(downloadUrl, examName) {
        const btn = document.getElementById('btnDownloadCardPortal');
        const origHtml = btn ? btn.innerHTML : '';
        if (btn) {
            btn.classList.add('loading');
            btn.disabled = true;
        }
        this.showToast('Menyiapkan file PDF kartu ujian...', 'info');

        fetch(downloadUrl)
            .then(res => {
                if (!res.ok) throw new Error('Gagal mengunduh kartu');
                return res.blob();
            })
            .then(blob => {
                const link = document.createElement('a');
                link.href = window.URL.createObjectURL(blob);
                const studentName = (this.state.student?.nama || 'Siswa').replace(/[^a-zA-Z0-9]/g, '_');
                link.download = `Kartu-Ujian-${studentName}.pdf`;
                document.body.appendChild(link);
                link.click();
                link.remove();
                this.showToast('Kartu ujian berhasil diunduh!', 'success');
            })
            .catch(err => {
                console.error(err);
                // Fallback: open directly in new window
                window.open(downloadUrl, '_blank');
            })
            .finally(() => {
                if (btn) {
                    btn.classList.remove('loading');
                    btn.disabled = false;
                    btn.innerHTML = origHtml;
                }
            });
    },

    apiGet(url) {
        const token = this.state.token || localStorage.getItem('siswa_token') || this.getCookie('siswa_token');
        return fetch(url, {
            headers: {
                'Authorization': 'Bearer ' + (token || ''),
                'Accept': 'application/json'
            },
            credentials: 'same-origin'
        })
        .then(res => {
            if (res.status === 401) {
                this.logout();
                throw new Error('Sesi telah berakhir');
            }
            return res.json();
        })
        .catch(err => {
            console.error('API GET Error:', err);
            return { success: false, message: err.message };
        });
    },

    apiPost(url, data) {
        const token = this.state.token || localStorage.getItem('siswa_token') || this.getCookie('siswa_token');
        return fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + (token || ''),
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify(data)
        })
        .then(res => {
            if (res.status === 401) {
                this.logout();
                throw new Error('Sesi telah berakhir');
            }
            return res.json();
        })
        .catch(err => {
            console.error('API POST Error:', err);
            return { success: false, message: err.message };
        });
    },

    showToast(msg, type = 'success') {
        const container = document.getElementById('toastContainer');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let iconSvg = '';
        if (type === 'success') {
            iconSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--success)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
        } else if (type === 'error') {
            iconSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--danger)" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
        } else {
            iconSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--warning)" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
        }

        toast.innerHTML = `${iconSvg} <span>${msg}</span>`;
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-10px)';
            toast.style.transition = 'all 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 3200);
    },

    // =============================================
    // NOTIFICATION SYSTEM (SISWA)
    // =============================================
    _notifDismissed: JSON.parse(localStorage.getItem('siswa_notif_dismissed') || '{}'),
    _notifPanelOpen: false,

    toggleNotifPanel() {
        this._notifPanelOpen = !this._notifPanelOpen;
        const panel = document.getElementById('notifPanelSiswa');
        if (panel) {
            panel.style.display = this._notifPanelOpen ? 'block' : 'none';
        }
        if (this._notifPanelOpen) {
            this.renderNotifPanel();
        }
    },

    clearNotifs() {
        // format YYYY-MM-DD
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;
        
        const items = this._buildNotifItems();
        items.forEach(n => {
            this._notifDismissed[today + '_' + n.id] = true;
        });
        localStorage.setItem('siswa_notif_dismissed', JSON.stringify(this._notifDismissed));
        if (window.EPortalPush && window.EPortalPush.markReadAll) {
            window.EPortalPush.markReadAll();
        }
        this.renderNotifPanel();
        this._updateNotifBadge(0);
    },

    _parseTimeToMin(hi, fallbackMin) {
        const p = String(hi || '').split(':');
        if (p.length >= 2) {
            const hh = parseInt(p[0], 10);
            const mm = parseInt(p[1], 10);
            if (!isNaN(hh) && !isNaN(mm)) return hh * 60 + mm;
        }
        return fallbackMin;
    },

    _minToHi(totalMin) {
        const h = Math.floor(totalMin / 60) % 24;
        const m = totalMin % 60;
        return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    },

    _buildNotifItems() {
        const now = new Date();
        const hour = now.getHours();
        const min = now.getMinutes();
        const currentMinutes = hour * 60 + min;
        const dayOfWeek = now.getDay(); // 0=Sunday
        const items = [];

        // Pengingat Belum Isi E-Performance (muncul selama periode aktif masih ada guru yang belum dinilai)
        const eperf = this.state && this.state.eperfReminder ? this.state.eperfReminder : null;
        if (eperf && eperf.has_pending) {
            items.push({
                id: 'eperf_pending_siswa_' + (eperf.periode_id || 0),
                icon: '📝',
                title: `Belum Isi E-Performance (${eperf.pending_targets} guru)`,
                message: `Tersisa ${eperf.pending_targets} dari ${eperf.total_targets} guru yang belum dinilai pada ${eperf.periode_judul || 'periode aktif'}. Ketuk untuk mengisi.`,
                time: eperf.tgl_selesai ? `Batas ${eperf.tgl_selesai}` : 'Periode Aktif',
                color: '#f59e0b',
                action: 'eperf'
            });
        }

        // Skip Sunday for daily attendance reminders
        if (dayOfWeek === 0) return items;

        const pushCfg = window.EPortalPush?.getStatus?.()?.config || {};
        const masukStart = this._parseTimeToMin(pushCfg.jam_masuk, 360);           // 06:00
        const istirahatStart = this._parseTimeToMin(pushCfg.jam_istirahat, 600);  // 10:00
        const pulangStart = this._parseTimeToMin(pushCfg.jam_pulang_siswa, 885);  // 14:45

        // Absen Masuk reminder
        if (currentMinutes >= masukStart && currentMinutes <= (masukStart + 120)) {
            items.push({
                id: 'absen_masuk_siswa',
                icon: '🟢',
                title: 'Presensi Pagi / Masuk',
                message: 'Jangan lupa tap kartu/sidik jari di gerbang hari ini!',
                time: `${this._minToHi(masukStart)} - ${this._minToHi(masukStart + 120)}`,
                color: '#10b981'
            });
        }

        // Istirahat info reminder
        if (currentMinutes >= istirahatStart && currentMinutes <= (istirahatStart + 60)) {
            items.push({
                id: 'absen_istirahat_siswa',
                icon: '🟡',
                title: 'Info Jam Istirahat',
                message: 'Sudah memasuki jam istirahat. Tetap tertib di lingkungan sekolah.',
                time: `${this._minToHi(istirahatStart)} - ${this._minToHi(istirahatStart + 60)}`,
                color: '#f59e0b'
            });
        }

        // Absen Pulang reminder
        if (currentMinutes >= pulangStart && currentMinutes <= (pulangStart + 150)) {
            items.push({
                id: 'absen_pulang_siswa',
                icon: '🔴',
                title: 'Presensi Pulang',
                message: 'Waktunya pulang! Jangan lupa presensi pulang sebelum keluar gerbang.',
                time: `${this._minToHi(pulangStart)} - ${this._minToHi(pulangStart + 150)}`,
                color: '#ef4444'
            });
        }

        return items;
    },

    renderNotifPanel() {
        const list = document.getElementById('notifListSiswa');
        if (!list) return;

        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;
        
        const items = this._buildNotifItems();
        const activeItems = items.filter(n => !this._notifDismissed[today + '_' + n.id]);
        const adminHtml = (window.EPortalPush && window.EPortalPush.renderInboxRowsHtml)
            ? window.EPortalPush.renderInboxRowsHtml()
            : '';
        const adminUnread = (window.EPortalPush && window.EPortalPush.getInboxUnreadCount)
            ? window.EPortalPush.getInboxUnreadCount()
            : 0;

        if (activeItems.length === 0 && !adminHtml) {
            list.innerHTML = `
                <div style="text-align:center; padding:24px 16px; color:#94a3b8;">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="32" height="32" style="opacity:0.4; margin-bottom:6px;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                    <div style="font-size:0.8rem; font-weight:600;">Tidak ada notifikasi</div>
                </div>
            `;
        } else {
            const localHtml = activeItems.map(n => `
                <div ${n.action === 'eperf' ? 'onclick="App.openEPerformance()"' : ''} style="display:flex; align-items:flex-start; gap:10px; padding:10px 16px; border-bottom:1px solid #f8fafc; transition:background 0.2s; ${n.action === 'eperf' ? 'cursor:pointer;' : ''}" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
                    <div style="width:32px; height:32px; border-radius:10px; background:${n.color}15; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:1rem;">${n.icon}</div>
                    <div style="flex:1; min-width:0;">
                        <div style="font-size:0.82rem; font-weight:700; color:#1e293b;">${n.title}</div>
                        <div style="font-size:0.72rem; color:#64748b; margin-top:1px;">${n.message}</div>
                        <div style="font-size:0.65rem; color:#94a3b8; margin-top:3px;">⏰ ${n.time}</div>
                    </div>
                </div>
            `).join('');
            list.innerHTML = adminHtml + localHtml;
        }

        this._updateNotifBadge(activeItems.length + adminUnread);
        this.refreshPushStatusUI();
    },

    async enablePushNotification() {
        if (!window.EPortalPush) return;
        const res = await window.EPortalPush.enable();
        this.showToast(res.message, res.ok ? 'success' : 'error');
        this.refreshPushStatusUI();
    },

    async testPushNotification() {
        if (!window.EPortalPush) return;
        this.showToast('Mengirim tes push notifikasi...', 'info');
        const res = await window.EPortalPush.sendTestSelf();
        this.showToast(res.message, res.ok ? 'success' : 'error');
        this.refreshPushStatusUI();
    },

    selectJadwalDay(hari) {
        this._jadwalSelectedDay = hari;
        const contentDiv = document.getElementById('appContent');
        if (contentDiv && this._jadwalData) {
            // Switch day tab in place: no page re-animation, only the lesson list fades in
            contentDiv.classList.add('no-enter-anim');
            contentDiv.innerHTML = this.views.jadwal(this._jadwalData, hari);
            const list = document.getElementById('jadwalDayList');
            if (list) {
                list.classList.remove('list-swap');
                void list.offsetWidth;
                list.classList.add('list-swap');
            }
        }
    },

    async disablePushNotification() {
        this.showToast('Notifikasi wajib aktif. Pengaturan izin notifikasi hanya melalui Setting HP.', 'info');
        this.refreshPushStatusUI();
    },

    refreshPushStatusUI() {
        const bar = document.getElementById('siswaNotifPushBar');
        const card = document.getElementById('siswaDashboardPushCard');
        if ((!bar && !card) || !window.EPortalPush) return;

        const st = window.EPortalPush.getStatus();
        let barHtml = '';
        let cardHtml = '';

        if (st.permission === 'denied') {
            const blockedMsg = 'Notifikasi diblokir pada pengaturan perangkat. Aktifkan kembali melalui Setting HP.';
            barHtml = `<div style="font-size:0.74rem; color:#dc2626;">🔕 ${blockedMsg}</div>`;
            cardHtml = '';
        } else if (st.subscribed) {
            barHtml = `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                    <div style="font-size:0.73rem; color:#15803d; font-weight:700;">✅ Notifikasi wajib aktif</div>
                    <button type="button" onclick="App.testPushNotification()" style="border:none; background:#1d4ed8; color:#fff; font-size:0.7rem; font-weight:700; padding:5px 10px; border-radius:8px; cursor:pointer;">Tes Push</button>
                </div>`;
            cardHtml = '';
        } else {
            barHtml = `<div style="font-size:0.73rem; color:#475569;">🔔 Notifikasi wajib aktif (diatur melalui Setting HP)</div>`;
            cardHtml = '';
        }

        if (bar) bar.innerHTML = barHtml;
        if (card) card.innerHTML = cardHtml;
    },

    _updateNotifBadge(count) {
        const headerBadge = document.getElementById('headerNotifBadgeSiswa');
        if (headerBadge) {
            if (count > 0) {
                headerBadge.style.display = 'flex';
                headerBadge.textContent = count;
            } else {
                headerBadge.style.display = 'none';
            }
        }
    },

    checkAndPushNotifications() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;
        
        const items = this._buildNotifItems();
        const activeItems = items.filter(n => !this._notifDismissed[today + '_' + n.id]);

        this._updateNotifBadge(activeItems.length);

        // Only fire fallback local notifications when background Web Push is not subscribed
        const bgPushSubscribed = Boolean(window.EPortalPush && window.EPortalPush.getStatus && window.EPortalPush.getStatus().subscribed);
        if (bgPushSubscribed) {
            return;
        }

        // Push notification for each active item (only once per item per day)
        const pushSentKey = 'siswa_push_sent';
        const pushSent = JSON.parse(localStorage.getItem(pushSentKey) || '{}');

        activeItems.forEach(n => {
            const pushKey = today + '_' + n.id;
            if (!pushSent[pushKey]) {
                this._showPushNotification(n.title, n.message);
                pushSent[pushKey] = true;
            }
        });

        localStorage.setItem(pushSentKey, JSON.stringify(pushSent));
    },

    _showPushNotification(title, body) {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        const pushCfg = window.EPortalPush?.getStatus?.()?.config || {};
        const fallbackIcon = (window.APP_CONFIG?.baseUrl ? window.APP_CONFIG.baseUrl + '../assets/icons/icon-192.png' : '/assets/icons/icon-192.png');
        const iconUrl = pushCfg.icon || fallbackIcon;
        const badgeUrl = pushCfg.badge || iconUrl;
        const opts = {
            body: body,
            icon: iconUrl,
            badge: badgeUrl,
            tag: 'siswa-notif-' + title.replace(/\s+/g, '_'),
            renotify: true,
            silent: false,
            vibrate: [150, 80, 150],
            requireInteraction: false
        };

        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
            navigator.serviceWorker.ready.then(reg => {
                return reg.showNotification(title, opts);
            }).catch(() => {
                try { new Notification(title, opts); } catch (e) {}
            });
        } else {
            try { new Notification(title, opts); } catch (e) {}
        }
    },

    initNotifications() {
        if (this._notifInitialized) return;
        this._notifInitialized = true;

        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const today = `${year}-${month}-${day}`;
        
        // Clean old dismissed entries (older than today)
        const cleaned = {};
        Object.keys(this._notifDismissed).forEach(k => {
            if (k.startsWith(today)) cleaned[k] = true;
        });
        this._notifDismissed = cleaned;
        localStorage.setItem('siswa_notif_dismissed', JSON.stringify(cleaned));

        // Clean old push sent entries
        const pushSentKey = 'siswa_push_sent';
        const pushSent = JSON.parse(localStorage.getItem(pushSentKey) || '{}');
        const cleanedPush = {};
        Object.keys(pushSent).forEach(k => {
            if (k.startsWith(today)) cleanedPush[k] = true;
        });
        localStorage.setItem(pushSentKey, JSON.stringify(cleanedPush));

        // Initial check
        this.checkAndPushNotifications();

        // Check every 5 minutes
        setInterval(() => {
            this.checkAndPushNotifications();
        }, 5 * 60 * 1000);

        window.addEventListener('eportal:inbox-updated', () => {
            const items = this._buildNotifItems();
            const nowDt = new Date();
            const td = `${nowDt.getFullYear()}-${String(nowDt.getMonth() + 1).padStart(2, '0')}-${String(nowDt.getDate()).padStart(2, '0')}`;
            const localCnt = items.filter(n => !this._notifDismissed[td + '_' + n.id]).length;
            const adminCnt = (window.EPortalPush && window.EPortalPush.getInboxUnreadCount)
                ? window.EPortalPush.getInboxUnreadCount()
                : 0;
            this._updateNotifBadge(localCnt + adminCnt);
            if (this._notifPanelOpen) this.renderNotifPanel();
        });

        // Close panel when clicking outside
        document.addEventListener('click', (e) => {
            const panel = document.getElementById('notifPanelSiswa');
            const headerBtn = document.getElementById('headerNotifBtnSiswa');
            if (panel && this._notifPanelOpen) {
                if (!panel.contains(e.target) && (!headerBtn || !headerBtn.contains(e.target))) {
                    this._notifPanelOpen = false;
                    panel.style.display = 'none';
                }
            }
        });
    },

    _escHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    joinEkskur(ekskurId, namaEkskur) {
        const container = document.getElementById('modalContainer');
        if (!container) return;
        const esc = (v) => this._escHtml(v);
        container.innerHTML = `
            <div id="ekskurJoinOverlay" style="position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;">
                <div style="background:#fff; width:100%; max-width:420px; border-radius:20px; padding:20px; box-shadow:0 20px 40px rgba(0,0,0,0.2);">
                    <h3 style="margin:0 0 6px; font-size:1.05rem; color:#0f172a;">Ajukan Join Ekskur</h3>
                    <p style="margin:0 0 12px; font-size:0.82rem; color:#64748b;">Kamu akan mendaftar ke ekskur <strong>${esc(namaEkskur)}</strong>. Pendaftaran memerlukan approval pembina agar aktif.</p>
                    <div style="margin-bottom:14px;">
                        <label style="display:block; font-size:0.78rem; font-weight:700; color:#334155; margin-bottom:4px;">Catatan / Alasan Bergabung (Opsional)</label>
                        <textarea id="ekskurJoinNote" rows="2" placeholder="Contoh: Berminat mengembangkan bakat..." style="width:100%; border:1px solid #cbd5e1; border-radius:10px; padding:9px 11px; font-size:0.84rem; box-sizing:border-box;"></textarea>
                    </div>
                    <div style="display:flex; gap:8px;">
                        <button type="button" onclick="document.getElementById('modalContainer').innerHTML=''" style="flex:1; background:#f1f5f9; color:#334155; border:none; border-radius:10px; padding:10px; font-weight:700; cursor:pointer;">Batal</button>
                        <button type="button" id="btnConfirmJoinEkskur" onclick="App.submitJoinEkskur(${ekskurId})" style="flex:1.4; background:var(--primary); color:#fff; border:none; border-radius:10px; padding:10px; font-weight:800; cursor:pointer;">Kirim Pengajuan</button>
                    </div>
                </div>
            </div>
        `;
    },

    submitJoinEkskur(ekskurId) {
        const noteEl = document.getElementById('ekskurJoinNote');
        const btn = document.getElementById('btnConfirmJoinEkskur');
        const catatan = noteEl ? noteEl.value.trim() : '';
        if (btn) { btn.disabled = true; btn.textContent = 'Mengirim...'; }

        this.apiPost('api/ekskur.php?action=join', { ekskur_id: ekskurId, catatan }).then(res => {
            if (res.success) {
                document.getElementById('modalContainer').innerHTML = '';
                this.showToast(res.message || 'Pengajuan berhasil dikirim!', 'success');
                this.loadView('ekskur');
            } else {
                this.showToast(res.message || 'Gagal mengajukan join.', 'error');
                if (btn) { btn.disabled = false; btn.textContent = 'Kirim Pengajuan'; }
            }
        }).catch(() => {
            this.showToast('Koneksi gagal.', 'error');
            if (btn) { btn.disabled = false; btn.textContent = 'Kirim Pengajuan'; }
        });
    },

    cancelJoinEkskur(ekskurId) {
        if (!confirm('Batalkan pengajuan join ekskur ini?')) return;
        this.apiPost('api/ekskur.php?action=cancel', { ekskur_id: ekskurId }).then(res => {
            if (res.success) {
                this.showToast(res.message || 'Pengajuan dibatalkan.', 'info');
                this.loadView('ekskur');
            } else {
                this.showToast(res.message || 'Gagal membatalkan.', 'error');
            }
        });
    },

    openEkskurDetail(ekskurId) {
        const container = document.getElementById('modalContainer');
        if (!container) return;
        container.innerHTML = `
            <div id="ekskurDetailOverlay" style="position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; display:flex; align-items:flex-end; justify-content:center;">
                <div style="background:#fff; width:100%; max-width:520px; max-height:90vh; border-radius:22px 22px 0 0; display:flex; flex-direction:column; overflow:hidden;">
                    <div style="padding:16px 18px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                        <div style="font-weight:800; font-size:1rem; color:#0f172a;">Keaktifan &amp; Catatan Pembina</div>
                        <button type="button" onclick="document.getElementById('modalContainer').innerHTML=''" style="background:#f1f5f9; border:none; width:32px; height:32px; border-radius:10px; font-size:1rem; cursor:pointer;">✕</button>
                    </div>
                    <div id="ekskurDetailBody" style="padding:18px; overflow-y:auto; flex:1;">
                        <div class="loader-spinner"></div>
                    </div>
                </div>
            </div>
        `;
        const overlay = document.getElementById('ekskurDetailOverlay');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) container.innerHTML = '';
            });
        }

        this.apiGet(`api/ekskur.php?action=detail&ekskur_id=${ekskurId}`).then(res => {
            const body = document.getElementById('ekskurDetailBody');
            if (!body) return;
            if (!res.success || !res.data) {
                body.innerHTML = `<div style="text-align:center; padding:24px; color:#ef4444;">${this._escHtml(res.message || 'Gagal memuat detail keaktifan.')}</div>`;
                return;
            }
            const esc = (v) => this._escHtml(v);
            const ek = res.data.ekskur || {};
            const sm = res.data.summary || {};
            const grades = Array.isArray(res.data.grades) ? res.data.grades : [];
            const acts = Array.isArray(res.data.activities) ? res.data.activities : [];

            const gradesHtml = grades.length ? `
                <div style="background:linear-gradient(135deg,#eff6ff 0%,#eef2ff 100%); border:1.5px solid #bfdbfe; border-radius:14px; padding:12px 14px; margin-bottom:14px;">
                    <div style="font-weight:800; font-size:0.84rem; color:#1e3a8a; margin-bottom:8px;">🏆 Nilai Ekskur Semester</div>
                    <div style="display:grid; gap:8px;">
                        ${grades.map(g => `
                            <div style="background:#fff; border:1px solid #dbeafe; border-radius:10px; padding:9px 12px; display:flex; align-items:center; justify-content:space-between; gap:10px;">
                                <div>
                                    <div style="font-size:0.74rem; font-weight:700; color:#64748b;">Semester ${esc(g.semester)}</div>
                                    <div style="font-size:0.82rem; font-weight:700; color:#0f172a; margin-top:2px;">${esc(g.deskripsi || '-')}</div>
                                </div>
                                <span style="background:#1d4ed8; color:#fff; font-weight:900; font-size:0.95rem; min-width:36px; height:36px; border-radius:10px; display:flex; align-items:center; justify-content:center; padding:0 8px;">${esc(g.skor || '-')}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : '';

            const statusBadge = (st) => {
                if (st === 'H') return '<span style="background:#dcfce7; color:#15803d; padding:3px 9px; border-radius:99px; font-size:0.72rem; font-weight:800;">✓ Hadir</span>';
                if (st === 'I') return '<span style="background:#fef3c7; color:#b45309; padding:3px 9px; border-radius:99px; font-size:0.72rem; font-weight:800;">Izin</span>';
                if (st === 'S') return '<span style="background:#e0f2fe; color:#0369a1; padding:3px 9px; border-radius:99px; font-size:0.72rem; font-weight:800;">Sakit</span>';
                if (st === 'A') return '<span style="background:#fee2e2; color:#dc2626; padding:3px 9px; border-radius:99px; font-size:0.72rem; font-weight:800;">Alpha</span>';
                return '<span style="background:#f1f5f9; color:#64748b; padding:3px 9px; border-radius:99px; font-size:0.72rem; font-weight:700;">Belum Dicatat</span>';
            };

            const actsHtml = acts.length ? acts.map(a => `
                <div style="border:1px solid #e2e8f0; border-radius:14px; padding:12px 14px; margin-bottom:10px; background:#fff;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                        <div>
                            <div style="font-size:0.74rem; font-weight:700; color:var(--primary);">📅 ${esc(a.tanggal)}</div>
                            <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-top:2px;">${esc(a.judul_kegiatan)}</div>
                        </div>
                        ${statusBadge(a.status_hadir)}
                    </div>
                    ${a.catatan_kegiatan ? `
                        <div style="font-size:0.8rem; color:#334155; background:#f8fafc; padding:8px 10px; border-radius:10px; margin-top:6px; white-space:pre-wrap;">
                            <div style="font-size:0.7rem; font-weight:700; color:#64748b; margin-bottom:2px;">Catatan Kegiatan:</div>
                            ${esc(a.catatan_kegiatan)}
                        </div>
                    ` : ''}
                    ${a.foto_path ? `
                        <div style="margin-top:8px;">
                            <a href="../${esc(String(a.foto_path).replace(/^\/+/, ''))}" target="_blank" rel="noopener">
                                <img src="../${esc(String(a.foto_path).replace(/^\/+/, ''))}" alt="Foto Kegiatan" style="width:100%; max-height:200px; object-fit:cover; border-radius:10px; border:1px solid #e2e8f0; display:block;">
                            </a>
                        </div>
                    ` : ''}
                    ${a.catatan_pembina ? `
                        <div style="font-size:0.8rem; color:#1e3a8a; background:#eff6ff; border:1px solid #bfdbfe; padding:8px 10px; border-radius:10px; margin-top:6px; white-space:pre-wrap;">
                            <div style="font-size:0.7rem; font-weight:800; color:#1d4ed8; margin-bottom:2px;">💬 Catatan Pembina untuk Kamu:</div>
                            ${esc(a.catatan_pembina)}
                        </div>
                    ` : ''}
                </div>
            `).join('') : `
                <div style="text-align:center; padding:26px 16px; color:#64748b; background:#f8fafc; border-radius:14px; border:1px dashed #cbd5e1;">
                    Belum ada kegiatan / kehadiran yang dicatat pembina untuk ekskur ini.
                </div>
            `;

            body.innerHTML = `
                <div style="background:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%); color:#fff; border-radius:16px; padding:15px 16px; margin-bottom:14px;">
                    <div style="font-weight:800; font-size:1.05rem;">${esc(ek.nama_ekskur)}</div>
                    <div style="font-size:0.8rem; opacity:0.9; margin-top:3px;">👨‍🏫 Pembina: <strong>${esc(ek.pembina_nama)}</strong></div>
                    ${[ek.hari, ek.jam, ek.lokasi].filter(Boolean).length ? `<div style="font-size:0.74rem; opacity:0.8; margin-top:3px;">📍 ${esc([ek.hari, ek.jam, ek.lokasi].filter(Boolean).join(' • '))}</div>` : ''}
                </div>

                ${gradesHtml}

                <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-bottom:14px; text-align:center;">
                    <div style="background:#dcfce7; border-radius:12px; padding:10px 4px;">
                        <div style="font-size:1.25rem; font-weight:800; color:#15803d;">${sm.hadir || 0}</div>
                        <div style="font-size:0.7rem; font-weight:700; color:#166534;">Hadir</div>
                    </div>
                    <div style="background:#fef3c7; border-radius:12px; padding:10px 4px;">
                        <div style="font-size:1.25rem; font-weight:800; color:#b45309;">${sm.izin || 0}</div>
                        <div style="font-size:0.7rem; font-weight:700; color:#92400e;">Izin</div>
                    </div>
                    <div style="background:#e0f2fe; border-radius:12px; padding:10px 4px;">
                        <div style="font-size:1.25rem; font-weight:800; color:#0369a1;">${sm.sakit || 0}</div>
                        <div style="font-size:0.7rem; font-weight:700; color:#075985;">Sakit</div>
                    </div>
                    <div style="background:#fee2e2; border-radius:12px; padding:10px 4px;">
                        <div style="font-size:1.25rem; font-weight:800; color:#dc2626;">${sm.alpha || 0}</div>
                        <div style="font-size:0.7rem; font-weight:700; color:#991b1b;">Alpha</div>
                    </div>
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <div style="font-weight:800; font-size:0.9rem; color:#0f172a;">Riwayat Kehadiran &amp; Catatan (${sm.total_kegiatan || 0})</div>
                    <span style="font-size:0.76rem; font-weight:800; color:#059669;">Keaktifan ${sm.persentase || 0}%</span>
                </div>
                ${actsHtml}
            `;
        });
    },

    // =========================================================================
    // CHECKLIST IBADAH HARIAN MURID
    // =========================================================================
    _ibadahEsc(s) {
        return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    _ibadahFormatDate(dateStr) {
        if (!dateStr) return '-';
        const d = new Date(dateStr + 'T00:00:00');
        if (isNaN(d.getTime())) return dateStr;
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    },

    loadIbadahDate(dateStr) {
        const contentDiv = document.getElementById('appContent');
        if (!contentDiv) return;
        const todayLocal = new Date();
        const defaultToday = `${todayLocal.getFullYear()}-${String(todayLocal.getMonth() + 1).padStart(2, '0')}-${String(todayLocal.getDate()).padStart(2, '0')}`;
        const target = dateStr || (this.state.ibadahData && this.state.ibadahData.tanggal) || defaultToday;

        // If the ibadah page is already on screen (date change), dim it softly instead of blanking it
        if (contentDiv.dataset.view === 'ibadah') {
            contentDiv.classList.add('is-soft-loading');
            this._fetchIbadahDate(target);
            return;
        }
        // Fresh navigation: router already shows the ibadah skeleton
        if (contentDiv.querySelector('.sk-wrap')) {
            this._fetchIbadahDate(target);
            return;
        }

        contentDiv.innerHTML = `
            <div class="page-enter">
                <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
                    <button onclick="location.hash='#/dashboard'" style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; width:38px; height:38px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:#334155;">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                    </button>
                    <div>
                        <h2 style="font-size:1.15rem; font-weight:800; color:var(--text-primary); margin:0;">Checklist Ibadah</h2>
                        <div style="font-size:0.76rem; color:var(--text-muted);">Sholat 5 Waktu, Tilawah, Dzikir &amp; Tadabbur</div>
                    </div>
                </div>
                <div class="card" style="padding:36px 20px; text-align:center; color:#64748b; border-radius:18px;">
                    Memuat checklist ibadah...
                </div>
            </div>
        `;

        this._fetchIbadahDate(target);
    },

    _fetchIbadahDate(target) {
        this.apiGet('api/ibadah.php?action=get&tanggal=' + encodeURIComponent(target)).then(res => {
            const contentDiv = document.getElementById('appContent');
            if (!contentDiv || this.state.currentRoute !== 'ibadah') return; // user already left the page
            if (res && res.success && res.data) {
                this.state.ibadahData = res.data;
                const e = res.data.entry || {};
                const defLoc = res.data.default_location || 'masjid';
                this.state.ibadahForm = {
                    tanggal: res.data.tanggal,
                    subuh: Number(e.subuh || 0),
                    subuh_loc: e.subuh_loc || defLoc,
                    dzuhur: Number(e.dzuhur || 0),
                    dzuhur_loc: e.dzuhur_loc || defLoc,
                    ashar: Number(e.ashar || 0),
                    ashar_loc: e.ashar_loc || defLoc,
                    maghrib: Number(e.maghrib || 0),
                    maghrib_loc: e.maghrib_loc || defLoc,
                    isya: Number(e.isya || 0),
                    isya_loc: e.isya_loc || defLoc,
                    tilawah: Number(e.tilawah || 0),
                    tilawah_surah: e.tilawah_surah || '',
                    dzikir: Number(e.dzikir || 0),
                    tadabbur: Number(e.tadabbur || 0),
                    catatan: e.catatan || ''
                };
                this.renderIbadahPage();
            } else if (contentDiv.dataset.view === 'ibadah') {
                contentDiv.classList.remove('is-soft-loading');
                this.showToast(res?.message || 'Gagal memuat Checklist Ibadah', 'error');
            } else {
                contentDiv.innerHTML = this.views.error(res?.message || 'Gagal memuat Checklist Ibadah', () => this.loadIbadahDate(target));
            }
        });
    },

    renderIbadahPage() {
        const contentDiv = document.getElementById('appContent');
        const d = this.state.ibadahData;
        const f = this.state.ibadahForm;
        if (!contentDiv || !d || !f) return;

        const esc = this._ibadahEsc.bind(this);
        const isFemale = d.jenis_kelamin === 'P';
        const defLoc = d.default_location || (isFemale ? 'rumah' : 'masjid');
        const today = d.today || f.tanggal;

        const prayers = [
            { key: 'subuh',   label: 'Sholat Subuh',   icon: '🌅' },
            { key: 'dzuhur',  label: 'Sholat Dzuhur',  icon: '☀️' },
            { key: 'ashar',   label: 'Sholat Ashar',   icon: '🌤️' },
            { key: 'maghrib', label: 'Sholat Maghrib', icon: '🌇' },
            { key: 'isya',    label: 'Sholat Isya',    icon: '🌙' }
        ];
        const amalans = [
            { key: 'tilawah',  label: "Tilawah Al-Qur'an", desc: "Membaca Al-Qur'an hari ini", icon: '📖', color: '#059669', bg: '#ecfdf5', bd: '#a7f3d0' },
            { key: 'dzikir',   label: 'Dzikir',             desc: "Dzikir pagi / petang / ba'da sholat", icon: '📿', color: '#0284c7', bg: '#f0f9ff', bd: '#bae6fd' },
            { key: 'tadabbur', label: 'Tadabbur',           desc: 'Merenungi makna ayat / kajian', icon: '🌿', color: '#7c3aed', bg: '#f5f3ff', bd: '#ddd6fe' }
        ];

        const locMeta = (loc) => {
            if (loc === 'gsg') return { text: 'Di GSG', icon: '🏛️', color: '#7c3aed' };
            if (loc === 'rumah') return { text: 'Di Rumah', icon: '🏠', color: '#0284c7' };
            return { text: 'Di Masjid', icon: '🕌', color: '#059669' };
        };

        let sholatDone = 0;
        let masjidDone = 0;
        let gsgDone = 0;
        let rumahDone = 0;
        prayers.forEach(p => {
            if (f[p.key]) {
                sholatDone++;
                const l = f[p.key + '_loc'] || defLoc;
                if (l === 'masjid') masjidDone++;
                else if (l === 'gsg') gsgDone++;
                else rumahDone++;
            }
        });
        const amalanDone = (f.tilawah ? 1 : 0) + (f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0);
        const totalDone = sholatDone + amalanDone;
        const pct = Math.round((totalDone / 8) * 100);
        const sm = d.summary || {};
        const history = d.history || [];

        // Repaint in place (checkbox / date change) without replaying the page-enter animation
        const isRepaint = contentDiv.dataset.view === 'ibadah';
        contentDiv.classList.toggle('no-enter-anim', isRepaint);

        contentDiv.innerHTML = `
            <div class="page-enter" style="padding-bottom:24px;">
                <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
                    <button onclick="location.hash='#/dashboard'" style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; width:38px; height:38px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:#334155;">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                    </button>
                    <div>
                        <h2 style="font-size:1.15rem; font-weight:800; color:var(--text-primary); margin:0;">Checklist Ibadah</h2>
                        <div style="font-size:0.76rem; color:var(--text-muted);">Sholat 5 Waktu, Tilawah, Dzikir &amp; Tadabbur</div>
                    </div>
                </div>

                ${isFemale ? `
                <!-- Mode Annisa' (Khusus Perempuan) -->
                <div style="background:${f.is_haid ? '#fdf2f8' : '#fff'}; border:1.5px solid ${f.is_haid ? '#ec4899' : '#fbcfe8'}; border-radius:16px; padding:12px 14px; margin-bottom:12px;">
                    <div onclick="App.toggleIbadahHaid()" style="display:flex; align-items:center; justify-content:space-between; gap:10px; cursor:pointer;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div style="width:36px; height:36px; border-radius:10px; background:${f.is_haid ? '#ec4899' : '#fce7f3'}; color:${f.is_haid ? '#fff' : '#be185d'}; display:flex; align-items:center; justify-content:center; font-size:1.15rem; flex-shrink:0;">🌸</div>
                            <div>
                                <div style="font-weight:800; font-size:0.86rem; color:#9d174d;">Mode Annisa' (Haid / Uzur Syar'i)</div>
                                <div style="font-size:0.7rem; color:#be185d;">${f.is_haid ? 'Aktif — Sholat & Tilawah diliburkan, fokus Dzikir & Tadabbur (skor /2)' : 'Ketuk jika sedang berhalangan (haid / uzur syar\'i)'}</div>
                            </div>
                        </div>
                        <div style="width:44px; height:24px; border-radius:99px; background:${f.is_haid ? '#ec4899' : '#e2e8f0'}; position:relative; transition:all 0.2s; flex-shrink:0;">
                            <div style="width:20px; height:20px; border-radius:50%; background:#fff; position:absolute; top:2px; left:${f.is_haid ? '22px' : '2px'}; transition:all 0.2s; box-shadow:0 1px 3px rgba(0,0,0,0.2);"></div>
                        </div>
                    </div>
                    ${f.is_haid ? `
                        <div style="margin-top:10px; padding-top:8px; border-top:1px dashed #f9a8d4;">
                            <input type="text" id="siswaAnnisaCatatan" value="${esc(f.annisa_catatan || '')}" oninput="App.onAnnisaCatatanInput(this.value)" onblur="App.saveIbadah(true, true)" placeholder="Catatan opsional (mis. hari ke-3)..." maxlength="255" style="width:100%; padding:8px 10px; border:1px solid #f472b6; border-radius:9px; font-size:0.8rem; background:#fff; box-sizing:border-box;">
                        </div>
                    ` : ''}
                </div>
                ` : ''}

                <!-- Header Progress Card -->
                <div style="background:${(isFemale && f.is_haid) ? 'linear-gradient(135deg,#9d174d 0%,#db2777 60%,#ec4899 100%)' : 'linear-gradient(135deg,#065f46 0%,#059669 60%,#10b981 100%)'}; color:#fff; border-radius:20px; padding:16px; margin-bottom:14px; box-shadow:0 10px 24px rgba(5,150,105,0.22);">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
                        <div style="display:flex; align-items:center; gap:6px;">
                            <button type="button" onclick="App.shiftIbadahDate(-1)" style="width:32px; height:32px; border-radius:10px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#fff; font-weight:800; cursor:pointer;">‹</button>
                            <input type="date" value="${esc(f.tanggal)}" max="${esc(today)}" onchange="App.loadIbadahDate(this.value)" style="background:rgba(255,255,255,0.16); color:#fff; border:1px solid rgba(255,255,255,0.3); border-radius:10px; padding:6px 10px; font-weight:700; font-size:0.82rem; outline:none;">
                            <button type="button" onclick="App.shiftIbadahDate(1)" ${f.tanggal >= today ? 'disabled style="opacity:0.4; width:32px; height:32px; border-radius:10px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.08); color:#fff; font-weight:800;"' : 'style="width:32px; height:32px; border-radius:10px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#fff; font-weight:800; cursor:pointer;"'}>›</button>
                        </div>
                        <span style="font-size:0.7rem; font-weight:700; padding:4px 10px; border-radius:99px; background:rgba(255,255,255,0.18); border:1px solid rgba(255,255,255,0.25);">
                            ${(isFemale && f.is_haid) ? '🌸 Mode Annisa\'' : (isFemale ? '👩 Default Rumah' : '👨 Default Masjid')}
                        </span>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                        <div>
                            <div style="font-size:0.74rem; opacity:0.88;">${esc(this._ibadahFormatDate(f.tanggal))}</div>
                            <div style="font-size:1.38rem; font-weight:900; line-height:1.15; margin-top:2px;">${(isFemale && f.is_haid) ? (((f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0)) + '/2 Amalan') : (totalDone + '/8 Ibadah')} <span style="font-size:0.85rem; font-weight:700; opacity:0.9;">(${(isFemale && f.is_haid) ? Math.round((((f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0)) / 2) * 100) : pct}%)</span></div>
                        </div>
                        ${(isFemale && f.is_haid) ? `<div style="font-size:0.71rem;opacity:0.95;">Uzur Syar'i • Sholat diliburkan</div>` : `<div style="font-size:0.71rem; text-align:right; opacity:0.95;">🕌 <strong>${masjidDone}</strong> • 🏛️ GSG: <strong>${gsgDone}</strong> • 🏠 <strong>${rumahDone}</strong></div>`}
                    </div>
                    <div style="height:8px; border-radius:99px; background:rgba(255,255,255,0.22); overflow:hidden;">
                        <div style="height:100%; width:${(isFemale && f.is_haid) ? Math.round((((f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0)) / 2) * 100) : pct}%; background:#fde68a; border-radius:99px; transition:width 0.3s ease;"></div>
                    </div>
                </div>

                <!-- Sholat 5 Waktu -->
                <div class="card" style="${(isFemale && f.is_haid) ? 'display:none;' : ''}padding:16px; border-radius:18px; border:1px solid #e2e8f0; margin-bottom:14px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px;">
                        <div>
                            <div style="font-weight:800; font-size:0.95rem; color:#0f172a;">🕌 Sholat Lima Waktu</div>
                            <div style="font-size:0.72rem; color:#64748b;">Centang sholat &amp; pilih lokasi (Masjid / GSG / Rumah)</div>
                        </div>
                        <button type="button" onclick="App.checkAllIbadahSholat()" style="padding:6px 10px; border-radius:9px; border:1px solid #a7f3d0; background:#ecfdf5; color:#047857; font-size:0.72rem; font-weight:700; cursor:pointer;">✓ Semua</button>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        ${prayers.map(p => {
                            const checked = !!f[p.key];
                            const loc = f[p.key + '_loc'] || defLoc;
                            const lm = locMeta(loc);
                            return `
                                <div style="border:1.5px solid ${checked ? '#10b981' : '#e2e8f0'}; background:${checked ? '#f0fdf4' : '#f8fafc'}; border-radius:14px; padding:11px 12px;">
                                    <div onclick="App.toggleIbadahSholat('${p.key}')" style="display:flex; align-items:center; justify-content:space-between; gap:10px; cursor:pointer; margin-bottom:8px;">
                                        <div style="display:flex; align-items:center; gap:10px;">
                                            <div style="width:24px; height:24px; border-radius:8px; border:2px solid ${checked ? '#059669' : '#cbd5e1'}; background:${checked ? '#059669' : '#fff'}; color:#fff; display:flex; align-items:center; justify-content:center; font-size:0.82rem; font-weight:900; flex-shrink:0;">
                                                ${checked ? '✓' : ''}
                                            </div>
                                            <div style="font-weight:800; font-size:0.88rem; color:#0f172a;">${p.icon} ${p.label}</div>
                                        </div>
                                        <div style="font-size:0.7rem; color:${checked ? lm.color : '#94a3b8'}; font-weight:700;">
                                            ${checked ? (lm.icon + ' ' + lm.text) : 'Belum dicentang'}
                                        </div>
                                    </div>
                                    <div style="display:grid; grid-template-columns:repeat(3,1fr); background:#e2e8f0; border-radius:10px; padding:3px; gap:3px; ${checked ? '' : 'opacity:0.6;'}">
                                        <button type="button" onclick="App.setIbadahLoc('${p.key}','masjid')" style="border:none; border-radius:8px; padding:6px 4px; font-size:0.72rem; font-weight:800; cursor:pointer; background:${checked && loc === 'masjid' ? '#059669' : 'transparent'}; color:${checked && loc === 'masjid' ? '#fff' : '#475569'};">🕌 Masjid</button>
                                        <button type="button" onclick="App.setIbadahLoc('${p.key}','gsg')" style="border:none; border-radius:8px; padding:6px 4px; font-size:0.72rem; font-weight:800; cursor:pointer; background:${checked && loc === 'gsg' ? '#7c3aed' : 'transparent'}; color:${checked && loc === 'gsg' ? '#fff' : '#475569'};">🏛️ GSG</button>
                                        <button type="button" onclick="App.setIbadahLoc('${p.key}','rumah')" style="border:none; border-radius:8px; padding:6px 4px; font-size:0.72rem; font-weight:800; cursor:pointer; background:${checked && loc === 'rumah' ? '#0284c7' : 'transparent'}; color:${checked && loc === 'rumah' ? '#fff' : '#475569'};">🏠 Rumah</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Amalan Harian -->
                <div class="card" style="padding:16px; border-radius:18px; border:1px solid #e2e8f0; margin-bottom:14px;">
                    <div style="font-weight:800; font-size:0.95rem; color:#0f172a; margin-bottom:4px;">✨ Amalan Harian</div>
                    <div style="font-size:0.72rem; color:#64748b; margin-bottom:12px;">Centang amalan harian &amp; isi QS/Surah untuk Tilawah</div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        ${amalans.filter(a => !(isFemale && f.is_haid && a.key === 'tilawah')).map(a => {
                            const checked = !!f[a.key];
                            const isTilawah = a.key === 'tilawah';
                            return `
                                <div style="border:1.5px solid ${checked ? a.color : '#e2e8f0'}; background:${checked ? a.bg : '#f8fafc'}; border-radius:14px; padding:12px 14px;">
                                    <div onclick="App.toggleIbadahAmalan('${a.key}')" style="cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:12px;">
                                        <div style="display:flex; align-items:center; gap:12px;">
                                            <div style="width:38px; height:38px; border-radius:12px; background:${checked ? '#fff' : '#f1f5f9'}; border:1px solid ${checked ? a.bd : '#e2e8f0'}; display:flex; align-items:center; justify-content:center; font-size:1.15rem; flex-shrink:0;">${a.icon}</div>
                                            <div>
                                                <div style="font-weight:800; font-size:0.9rem; color:#0f172a;">${a.label}</div>
                                                <div style="font-size:0.72rem; color:#64748b;">${isTilawah && f.tilawah_surah ? esc(f.tilawah_surah) : a.desc}</div>
                                            </div>
                                        </div>
                                        <div style="width:26px; height:26px; border-radius:8px; border:2px solid ${checked ? a.color : '#cbd5e1'}; background:${checked ? a.color : '#fff'}; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:0.85rem; flex-shrink:0;">
                                            ${checked ? '✓' : ''}
                                        </div>
                                    </div>
                                    ${isTilawah ? `
                                        <div style="margin-top:10px; padding-top:10px; border-top:1px dashed ${checked ? '#a7f3d0' : '#e2e8f0'};">
                                            <label style="display:block; font-size:0.72rem; font-weight:700; color:#047857; margin-bottom:5px;">📖 QS / Surah &amp; Ayat</label>
                                            <input type="text" id="siswaIbadahTilawahSurah" value="${esc(f.tilawah_surah || '')}" oninput="App.onIbadahTilawahSurahInput(this.value)" onblur="App.flushIbadahNoteSave()" placeholder="Contoh: QS. Al-Kahfi ayat 1-20" maxlength="160" style="width:100%; padding:9px 11px; border:1.5px solid ${checked ? '#6ee7b7' : '#cbd5e1'}; background:#fff; border-radius:10px; font-size:0.82rem; outline:none; box-sizing:border-box;">
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <div style="margin-top:14px;">
                        <label style="display:block; font-size:0.76rem; font-weight:700; color:#475569; margin-bottom:6px;">Catatan Singkat (Opsional)</label>
                        <input type="text" id="siswaIbadahCatatan" value="${esc(f.catatan || '')}" oninput="App.onIbadahCatatanInput(this.value)" onblur="App.flushIbadahNoteSave()" placeholder="Catatan tambahan ibadah hari ini..." maxlength="255" style="width:100%; padding:10px 12px; border:1.5px solid #cbd5e1; border-radius:12px; font-size:0.84rem; outline:none; box-sizing:border-box;">
                    </div>

                    <div id="siswaIbadahSaveStatus" style="margin-top:10px; font-size:0.75rem; font-weight:700; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; border-radius:10px; ${this._ibadahSaveStatus === 'saving' ? 'background:#eff6ff; color:#1d4ed8;' : (this._ibadahSaveStatus === 'error' ? 'background:#fef2f2; color:#dc2626; cursor:pointer;' : 'background:#f0fdf4; color:#15803d;')}" ${this._ibadahSaveStatus === 'error' ? 'onclick="App.saveIbadah(true)"' : ''}>
                        <span>${this._ibadahSaveStatus === 'saving' ? '⏳ Menyimpan otomatis...' : (this._ibadahSaveStatus === 'error' ? '⚠️ Gagal menyimpan — ketuk untuk coba lagi' : (this._ibadahSaveStatus === 'saved' ? '✓ Tersimpan otomatis' : '✓ Otomatis tersimpan saat dicentang'))}</span>
                    </div>
                </div>

                <!-- Ringkasan Bulan Ini -->
                <div class="card" style="padding:16px; border-radius:18px; border:1px solid #e2e8f0; margin-bottom:14px;">
                    <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:10px;">📊 Ringkasan Bulan Ini (${esc(sm.bulan || '')})</div>
                    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; text-align:center;">
                        <div style="background:#f0fdf4; border-radius:12px; padding:10px 6px; border:1px solid #bbf7d0;">
                            <div style="font-size:1.15rem; font-weight:900; color:#15803d;">${sm.total_masjid || 0}</div>
                            <div style="font-size:0.68rem; color:#166534; font-weight:600;">🕌 Masjid</div>
                        </div>
                        <div style="background:#f5f3ff; border-radius:12px; padding:10px 6px; border:1px solid #ddd6fe;">
                            <div style="font-size:1.15rem; font-weight:900; color:#6d28d9;">${sm.total_gsg || 0}</div>
                            <div style="font-size:0.68rem; color:#5b21b6; font-weight:600;">🏛️ GSG</div>
                        </div>
                        <div style="background:#f0f9ff; border-radius:12px; padding:10px 6px; border:1px solid #bae6fd;">
                            <div style="font-size:1.15rem; font-weight:900; color:#0369a1;">${sm.total_rumah || 0}</div>
                            <div style="font-size:0.68rem; color:#075985; font-weight:600;">🏠 Rumah</div>
                        </div>
                        <div style="background:#ecfdf5; border-radius:12px; padding:10px 6px; border:1px solid #a7f3d0;">
                            <div style="font-size:1.15rem; font-weight:900; color:#047857;">${sm.total_tilawah || 0}</div>
                            <div style="font-size:0.68rem; color:#065f46; font-weight:600;">📖 Tilawah</div>
                        </div>
                        <div style="background:#eff6ff; border-radius:12px; padding:10px 6px; border:1px solid #bfdbfe;">
                            <div style="font-size:1.15rem; font-weight:900; color:#1d4ed8;">${sm.total_dzikir || 0}</div>
                            <div style="font-size:0.68rem; color:#1e40af; font-weight:600;">📿 Dzikir</div>
                        </div>
                        <div style="background:#faf5ff; border-radius:12px; padding:10px 6px; border:1px solid #e9d5ff;">
                            <div style="font-size:1.15rem; font-weight:900; color:#7e22ce;">${sm.total_tadabbur || 0}</div>
                            <div style="font-size:0.68rem; color:#6b21a8; font-weight:600;">🌿 Tadabbur</div>
                        </div>
                    </div>
                </div>

                <!-- Riwayat Terakhir -->
                <div class="card" style="padding:16px; border-radius:18px; border:1px solid #e2e8f0;">
                    <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:10px;">🗓️ Riwayat Ibadah Terakhir</div>
                    ${history.length === 0 ? `
                        <div style="text-align:center; padding:18px; color:#94a3b8; font-size:0.82rem;">Belum ada riwayat checklist ibadah tersimpan.</div>
                    ` : history.map(h => `
                        <div onclick="App.loadIbadahDate('${esc(h.tanggal)}')" style="cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:12px; border:1px solid ${h.tanggal === f.tanggal ? '#10b981' : '#f1f5f9'}; background:${h.tanggal === f.tanggal ? '#f0fdf4' : '#f8fafc'}; margin-bottom:8px;">
                            <div>
                                <div style="font-weight:700; font-size:0.83rem; color:#0f172a;">${esc(this._ibadahFormatDate(h.tanggal))}</div>
                                <div style="font-size:0.71rem; color:#64748b; margin-top:2px;">
                                    Sholat ${h.sholat_count}/5 (🕌${h.masjid_count} 🏛️${h.gsg_count || 0} 🏠${h.rumah_count})
                                    ${h.tilawah ? (' • 📖 ' + (h.tilawah_surah ? esc(h.tilawah_surah) : 'Tilawah')) : ''}${h.dzikir ? ' • 📿 Dzikir' : ''}${h.tadabbur ? ' • 🌿 Tadabbur' : ''}
                                </div>
                            </div>
                            <span style="padding:4px 9px; border-radius:99px; font-size:0.72rem; font-weight:800; background:${h.total_score >= 8 ? '#dcfce7' : (h.total_score >= 5 ? '#fef3c7' : '#fee2e2')}; color:${h.total_score >= 8 ? '#15803d' : (h.total_score >= 5 ? '#b45309' : '#dc2626')}; flex-shrink:0;">${h.total_score}/8</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
        contentDiv.dataset.view = 'ibadah';
        contentDiv.dataset.fromCache = '';
        contentDiv.classList.remove('is-soft-loading');
    },

    shiftIbadahDate(deltaDays) {
        if (!this.state.ibadahForm) return;
        const d = new Date(this.state.ibadahForm.tanggal + 'T00:00:00');
        d.setDate(d.getDate() + deltaDays);
        const nextStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const today = (this.state.ibadahData && this.state.ibadahData.today) || nextStr;
        if (nextStr > today) return;
        this.loadIbadahDate(nextStr);
    },

    toggleIbadahHaid() {
        if (!this.state.ibadahForm || !this.state.ibadahData) return;
        const next = this.state.ibadahForm.is_haid ? 0 : 1;
        this.state.ibadahForm.is_haid = next;
        if (next === 1) {
            ['subuh','dzuhur','ashar','maghrib','isya'].forEach(k => { this.state.ibadahForm[k] = 0; this.state.ibadahForm[k + '_loc'] = null; });
            this.state.ibadahForm.tilawah = 0;
            this.state.ibadahForm.tilawah_surah = '';
        }
        this._ibadahSaveStatus = 'saving';
        this.renderIbadahPage();
        this.saveIbadah(true);
    },

    onAnnisaCatatanInput(val) {
        if (!this.state.ibadahForm) return;
        this.state.ibadahForm.annisa_catatan = val;
    },

    toggleIbadahSholat(key) {
        if (!this.state.ibadahForm || !this.state.ibadahData) return;
        const next = this.state.ibadahForm[key] ? 0 : 1;
        this.state.ibadahForm[key] = next;
        if (next === 1 && !this.state.ibadahForm[key + '_loc']) {
            this.state.ibadahForm[key + '_loc'] = this.state.ibadahData.default_location || 'masjid';
        }
        this._ibadahSaveStatus = 'saving';
        this.renderIbadahPage();
        this.saveIbadah(true);
    },

    setIbadahLoc(key, loc) {
        if (!this.state.ibadahForm) return;
        this.state.ibadahForm[key] = 1;
        this.state.ibadahForm[key + '_loc'] = ['masjid', 'gsg', 'rumah'].includes(loc) ? loc : 'masjid';
        this._ibadahSaveStatus = 'saving';
        this.renderIbadahPage();
        this.saveIbadah(true);
    },

    checkAllIbadahSholat() {
        if (!this.state.ibadahForm || !this.state.ibadahData) return;
        const defLoc = this.state.ibadahData.default_location || 'masjid';
        ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].forEach(k => {
            if (!this.state.ibadahForm[k]) {
                this.state.ibadahForm[k] = 1;
                this.state.ibadahForm[k + '_loc'] = defLoc;
            }
        });
        this._ibadahSaveStatus = 'saving';
        this.renderIbadahPage();
        this.saveIbadah(true);
    },

    toggleIbadahAmalan(key) {
        if (!this.state.ibadahForm) return;
        const next = this.state.ibadahForm[key] ? 0 : 1;
        this.state.ibadahForm[key] = next;
        if (key === 'tilawah' && next === 0) {
            this.state.ibadahForm.tilawah_surah = '';
        }
        this._ibadahSaveStatus = 'saving';
        this.renderIbadahPage();
        this.saveIbadah(true);
    },

    onIbadahTilawahSurahInput(val) {
        if (!this.state.ibadahForm) return;
        this.state.ibadahForm.tilawah_surah = val;
        if (val.trim() !== '') {
            this.state.ibadahForm.tilawah = 1;
        }
        this._updateSiswaIbadahStatusEl('saving');
        if (this._ibadahNoteTimer) clearTimeout(this._ibadahNoteTimer);
        this._ibadahNoteTimer = setTimeout(() => {
            this._ibadahNoteTimer = null;
            this.saveIbadah(true, true);
        }, 600);
    },

    onIbadahCatatanInput(val) {
        if (!this.state.ibadahForm) return;
        this.state.ibadahForm.catatan = val;
        this._updateSiswaIbadahStatusEl('saving');
        if (this._ibadahNoteTimer) clearTimeout(this._ibadahNoteTimer);
        this._ibadahNoteTimer = setTimeout(() => {
            this._ibadahNoteTimer = null;
            this.saveIbadah(true, true);
        }, 600);
    },

    flushIbadahNoteSave() {
        if (this._ibadahNoteTimer) {
            clearTimeout(this._ibadahNoteTimer);
            this._ibadahNoteTimer = null;
            this.saveIbadah(true, true);
        }
    },

    _updateSiswaIbadahStatusEl(status) {
        this._ibadahSaveStatus = status;
        const el = document.getElementById('siswaIbadahSaveStatus');
        if (!el) return;
        if (status === 'saving') {
            el.style.background = '#eff6ff';
            el.style.color = '#1d4ed8';
            el.style.cursor = 'default';
            el.onclick = null;
            el.innerHTML = '<span>⏳ Menyimpan otomatis...</span>';
        } else if (status === 'error') {
            el.style.background = '#fef2f2';
            el.style.color = '#dc2626';
            el.style.cursor = 'pointer';
            el.onclick = () => App.saveIbadah(true);
            el.innerHTML = '<span>⚠️ Gagal menyimpan — ketuk untuk coba lagi</span>';
        } else {
            el.style.background = '#f0fdf4';
            el.style.color = '#15803d';
            el.style.cursor = 'default';
            el.onclick = null;
            el.innerHTML = '<span>✓ Tersimpan otomatis</span>';
        }
    },

    saveIbadah(silent = true, preserveFocus = false) {
        if (!this.state.ibadahForm) return;
        this._ibadahSaveSeq = (this._ibadahSaveSeq || 0) + 1;
        const seq = this._ibadahSaveSeq;
        const payload = Object.assign({}, this.state.ibadahForm);
        this._updateSiswaIbadahStatusEl('saving');

        this.apiPost('api/ibadah.php?action=save', payload).then(res => {
            if (seq !== this._ibadahSaveSeq) return;
            if (res && res.success && res.data) {
                this.state.ibadahData = res.data;
                this._ibadahSaveStatus = 'saved';
                const activeEl = document.activeElement;
                const noteFocused = preserveFocus || (activeEl && (activeEl.id === 'siswaIbadahCatatan' || activeEl.id === 'siswaIbadahTilawahSurah'));
                if (noteFocused) {
                    this._updateSiswaIbadahStatusEl('saved');
                } else {
                    this.renderIbadahPage();
                }
                if (!silent) this.showToast('Checklist ibadah tersimpan!', 'success');
            } else {
                this._updateSiswaIbadahStatusEl('error');
                this.showToast(res?.message || 'Gagal menyimpan checklist ibadah.', 'error');
            }
        }).catch(() => {
            if (seq !== this._ibadahSaveSeq) return;
            this._updateSiswaIbadahStatusEl('error');
            this.showToast('Gagal terhubung ke server.', 'error');
        });
    },

    bindEvents() {
        // Bottom nav: tapping the active tab scrolls back to top smoothly (like native apps)
        document.querySelectorAll('.bottom-nav-item').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.page && btn.dataset.page === this.state.currentRoute) {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                }
            });
        });
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const nisInput = document.getElementById('loginUsername');
                const dobInput = document.getElementById('loginPassword');
                
                const nis = nisInput ? nisInput.value.trim() : '';
                const dob = dobInput ? dobInput.value.trim() : '';
                
                if (nis && dob) {
                    this.login(nis, dob);
                }
            });
        }
    }
};

// Auto initialize App on DOM ready
document.addEventListener('DOMContentLoaded', () => {
    App.init();
    setTimeout(() => {
        if (App.state.student) {
            App.initNotifications();
        }
    }, 2000);
});
