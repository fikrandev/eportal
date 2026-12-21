/**
 * Guru App — SPA JavaScript
 * Hash-based routing, Auth, Jadwal, Jurnal
 */
(function() {
    'use strict';

    const CONFIG = window.GURU_CONFIG || {};
    const BASE_URL = CONFIG.baseUrl || '/eportal/';
    const API_URL = CONFIG.moduleUrl || (BASE_URL + 'guru/');

    // =============================================
    // UTILITY HELPERS
    // =============================================
    window.$ = sel => document.querySelector(sel);
    window.$$ = sel => document.querySelectorAll(sel);
    const $ = window.$;
    const $$ = window.$$;

    const HARI_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const HARI_MAP = { 1: 'Senin', 2: 'Selasa', 3: 'Rabu', 4: 'Kamis', 5: 'Jumat', 6: 'Sabtu', 0: 'Minggu' };

    function getHariIni() {
        const d = new Date();
        const day = d.getDay(); // 0=Sunday
        return HARI_MAP[day] || 'Senin';
    }

    function getTanggalIni() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function formatTanggal(dateStr) {
        if (!dateStr) return '-';
        const d = new Date(dateStr + 'T00:00:00');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        return days[d.getDay()] + ', ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
    }
    const formatTanggalStr = formatTanggal;

    function getInitials(name) {
        if (!name) return '?';
        return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    }

    function escapeHtml(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // =============================================
    // AUTH MODULE
    // =============================================
    const Auth = {
        token: null,
        user: null,
        school: null,
        academicYear: null,

        init() {
            this.token = localStorage.getItem('guru_token');
            const userData = localStorage.getItem('guru_user');
            const schoolData = localStorage.getItem('guru_school');
            if (userData) this.user = JSON.parse(userData);
            if (schoolData) this.school = JSON.parse(schoolData);
        },

        save(data) {
            this.token = data.token;
            this.user = data.user;
            this.school = data.school || {};
            this.academicYear = data.academic_year || {};
            localStorage.setItem('guru_token', data.token);
            localStorage.setItem('guru_user', JSON.stringify(data.user));
            localStorage.setItem('guru_school', JSON.stringify(data.school || {}));
            localStorage.setItem('guru_academic_year', JSON.stringify(data.academic_year || {}));
            if (window.EPortalPush) {
                window.EPortalPush.syncSubscription(true);
            }
        },

        clear() {
            this.token = null;
            this.user = null;
            this.school = null;
            localStorage.removeItem('guru_token');
            localStorage.removeItem('guru_user');
            localStorage.removeItem('guru_school');
            localStorage.removeItem('guru_academic_year');
        },

        isLoggedIn() {
            return !!this.token;
        },

        async check() {
            if (!this.token) return false;
            try {
                const res = await API.get('api/auth.php?action=check');
                if (res.success) {
                    this.user = res.data.user;
                    this.school = res.data.school;
                    this.academicYear = res.data.academic_year;
                    localStorage.setItem('guru_user', JSON.stringify(res.data.user));
                    localStorage.setItem('guru_school', JSON.stringify(res.data.school));
                    if (window.EPortalPush) {
                        window.EPortalPush.syncSubscription(false);
                    }
                    return true;
                }
                this.clear();
                return false;
            } catch (e) {
                // If offline, still allow access with cached data
                return !!this.user;
            }
        },

        async login(username, password) {
            const res = await API.post('api/auth.php?action=login', { username, password });
            if (res.success) {
                this.save(res.data);
            }
            return res;
        },

        async logout() {
            try {
                await API.get('api/auth.php?action=logout');
            } catch(e) {}
            this.clear();
            Router.navigate('login');
        }
    };

    // =============================================
    // API MODULE
    // =============================================
    const API = {
        async request(method, endpoint, body = null) {
            const url = API_URL + endpoint;
            const opts = {
                method,
                headers: {
                    'Content-Type': 'application/json'
                }
            };
            if (Auth.token) {
                opts.headers['Authorization'] = 'Bearer ' + Auth.token;
            }
            if (body) {
                opts.body = JSON.stringify(body);
            }
            const res = await fetch(url, opts);
            if (res.status === 401) {
                Auth.clear();
                Router.navigate('login');
                throw new Error('Session expired');
            }
            const text = await res.text();
            try {
                return JSON.parse(text);
            } catch (e) {
                console.error('Non-JSON server response:', res.status, text);
                const plain = text ? text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 180) : 'Respon kosong';
                return { success: false, message: `Server error (${res.status}): ${plain}` };
            }
        },

        get(endpoint) { return this.request('GET', endpoint); },
        post(endpoint, body) { return this.request('POST', endpoint, body); },
        async upload(endpoint, formData) {
            const url = API_URL + endpoint;
            const opts = {
                method: 'POST',
                headers: {}
            };
            if (Auth.token) {
                opts.headers['Authorization'] = 'Bearer ' + Auth.token;
            }
            opts.body = formData;
            const res = await fetch(url, opts);
            if (res.status === 401) {
                Auth.clear();
                Router.navigate('login');
                throw new Error('Session expired');
            }
            const text = await res.text();
            try {
                return JSON.parse(text);
            } catch (e) {
                console.error('Non-JSON server response:', text);
                return { success: false, message: 'Respon server tidak valid: ' + (text ? text.substring(0, 120) : 'kosong') };
            }
        }
    };

    // =============================================
    // TOAST MODULE
    // =============================================
    const Toast = {
        show(message, type = 'info') {
            const container = $('#toastContainer');
            if (!container) return;

            const iconMap = {
                success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
                error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
                warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
                info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
            };

            const toast = document.createElement('div');
            toast.className = `toast ${type}`;
            toast.innerHTML = `
                <div class="toast-icon ${type}">${iconMap[type] || iconMap.info}</div>
                <div class="toast-body">${escapeHtml(message)}</div>
            `;
            let removed = false;
            const dismiss = () => {
                if (removed) return;
                removed = true;
                toast.classList.add('removing');
                setTimeout(() => toast.remove(), 300);
            };
            toast.addEventListener('click', dismiss);
            container.appendChild(toast);

            const duration = (type === 'error' || type === 'warning') ? 6500 : 3500;
            setTimeout(dismiss, duration);
            return toast;
        },
        loading(message = 'Memproses...') {
            const container = $('#toastContainer');
            if (!container) return null;
            const toast = document.createElement('div');
            toast.className = 'toast info';
            toast.innerHTML = `
                <div class="toast-icon info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
                <div class="toast-body">${escapeHtml(message)}</div>
            `;
            container.appendChild(toast);
            return toast;
        },
        close(toastEl) {
            if (!toastEl) return;
            try {
                toastEl.classList.add('removing');
                setTimeout(() => toastEl.remove(), 200);
            } catch (e) {}
        }
    };

    // =============================================
    // ROUTER MODULE
    // =============================================
    const Router = {
        currentPage: null,

        init() {
            window.addEventListener('hashchange', () => this.resolve());
            this.resolve();
        },

        navigate(page) {
            window.location.hash = '#/' + page;
        },

        resolve() {
            if (typeof Pages !== 'undefined') {
                if (Pages.closeHomeSholatSheet) Pages.closeHomeSholatSheet();
                if (Pages.closeHomeTilawahSheet) Pages.closeHomeTilawahSheet();
            }
            const hash = decodeURIComponent(window.location.hash).replace('#/', '') || '';
            const [page, ...params] = hash.split('/');

            if (!Auth.isLoggedIn() && page !== 'login') {
                this.navigate('login');
                return;
            }

            if (Auth.isLoggedIn() && page === 'login') {
                this.navigate('home');
                return;
            }

            this.currentPage = page || 'home';
            this.render(this.currentPage, params);
        },

        render(page, params = []) {
            const content = $('#appContent');
            if (!content) return;

            // Scroll to top on page navigation
            window.scrollTo(0, 0);

            // Header visibility: On home page, hide the top sticky header so there's no duplicate header
            const header = $('.app-header');
            if (header) {
                header.style.display = (page === 'home' || !page) ? 'none' : 'flex';
            }

            // Update bottom nav
            $$('.bottom-nav-item').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.page === page);
            });

            switch(page) {
                case 'login':
                    Pages.renderLogin();
                    break;
                case 'home':
                    Pages.renderHome();
                    break;
                case 'jadwal':
                    Pages.renderJadwal();
                    break;
                case 'dokumen':
                    Pages.renderDokumen();
                    break;
                case 'jurnal':
                    Pages.renderJurnal(params[0] || null);
                    break;
                case 'riwayat':
                    Pages.renderRiwayat();
                    break;
                case 'jurnal-kelas':
                    Pages.renderJurnalKelas();
                    break;
                case 'jurnal-guru-wali':
                    Pages.renderJurnalGuruWali();
                    break;
                case 'profil':
                    Pages.renderProfil();
                    break;
                case 'izin':
                    Pages.renderIzin();
                    break;
                case 'piket':
                    Pages.renderPiket();
                    break;
                case 'absen':
                    Pages.renderAbsen();
                    break;
                case 'ekskur':
                    Pages.renderEkskur();
                    break;
                case 'ibadah':
                    Pages.renderIbadah();
                    break;
                case 'karyaku':
                    if (window.GuruKaryakuAgenda) window.GuruKaryakuAgenda.renderKaryaku();
                    break;
                case 'agenda':
                    if (window.GuruKaryakuAgenda) window.GuruKaryakuAgenda.renderAgenda();
                    break;
                default:
                    Pages.renderHome();
            }
        }
    };

    // =============================================
    // PAGES MODULE
    // =============================================
    const Pages = {
        // --- LOGIN PAGE ---
        renderLogin() {
            const appShell = $('#appShell');
            const loginPage = $('#loginPage');
            if (appShell) appShell.style.display = 'none';
            if (loginPage) {
                loginPage.style.display = 'flex';
                // Set school logo
                if (Auth.school && Auth.school.icon) {
                    const logo = loginPage.querySelector('.login-logo');
                    if (logo) {
                        logo.innerHTML = `<img src="${BASE_URL}${Auth.school.icon}" alt="Logo" onerror="this.parentElement.innerHTML='<svg class=\\'login-logo-fallback\\' viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'currentColor\\' stroke-width=\\'1.5\\'><path d=\\'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20\\'/></svg>'">`;
                    }
                }
            }
        },

        async handleLogin(e) {
            e.preventDefault();
            const btn = $('#loginBtn');
            const errorEl = $('#loginError');
            const username = $('#loginUsername').value.trim();
            const password = $('#loginPassword').value;

            if (!username || !password) {
                errorEl.textContent = 'Username dan password harus diisi.';
                errorEl.classList.add('show');
                return;
            }

            btn.classList.add('loading');
            errorEl.classList.remove('show');

            try {
                const res = await Auth.login(username, password);
                if (res.success) {
                    Toast.show('Selamat datang, ' + (Auth.user?.nama_lengkap || 'Guru') + '!', 'success');
                    const loginPage = $('#loginPage');
                    const appShell = $('#appShell');
                    if (loginPage) loginPage.style.display = 'none';
                    if (appShell) appShell.style.display = 'flex';
                    App.updateHeader();
                    App.updateWaliNav();
                    Router.navigate('home');
                } else {
                    errorEl.textContent = res.message || 'Login gagal.';
                    errorEl.classList.add('show');
                }
            } catch(err) {
                errorEl.textContent = 'Tidak dapat terhubung ke server.';
                errorEl.classList.add('show');
            } finally {
                btn.classList.remove('loading');
            }
        },

        // --- HOME / DASHBOARD ---
        async renderHome() {
            const content = $('#appContent');
            const hariIni = getHariIni();
            const tanggalIni = getTanggalIni();
            const isWali = !!Auth.user?.wali_kelas;
            const isGuruWali = !!Auth.user?.is_guru_wali;
            const hasMapel = !!Auth.user?.has_mapel;

            let roleSubtitle = 'Tenaga Pendidik';
            if (isWali) {
                roleSubtitle = `Wali Kelas ${escapeHtml(Auth.user.wali_kelas.nama_kelas)}${!hasMapel ? ' (Non-KBM)' : ''}`;
            } else if (!hasMapel) {
                roleSubtitle = 'Tenaga Pendidik (Non-KBM)';
            }

            const menuItems = [
                hasMapel
                    ? { hash: '#/jadwal', label: 'Jadwal', bg: '#eff6ff', fg: '#2563eb', svg: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>' }
                    : { hash: '#/jurnal', label: 'Isi Jurnal', bg: '#eff6ff', fg: '#2563eb', svg: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>' },
                { hash: '#/riwayat', label: 'Riwayat', bg: '#ecfdf5', fg: '#059669', svg: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>' },
                { hash: '#/dokumen', label: 'Perangkat', bg: '#f5f3ff', fg: '#7c3aed', svg: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>' },
                { hash: '#/izin', label: 'Izin Guru', bg: '#fef2f2', fg: '#ef4444', svg: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/><line x1="12" y1="12" x2="12" y2="18"/>' },
                { hash: '#/piket', label: 'Piket', bg: '#fffbeb', fg: '#d97706', badgeId: 'homePiketMenuBadge', svg: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M9 14l2 2 4-4"/>' },
                { hash: '#/absen', label: 'Rekap Absen', bg: '#ecfeff', fg: '#0891b2', svg: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>' },
                { hash: '#/ekskur', label: 'Ekskur', bg: '#fffbeb', fg: '#d97706', badgeId: 'homeEkskurPendingBadge', svg: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>' },
                { hash: '#/karyaku', label: 'Karyaku', bg: '#eef2ff', fg: '#4f46e5', badgeId: 'homeKaryakuPendingBadge', svg: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>' },
                { hash: '#/agenda', label: 'Agenda', bg: '#f0f9ff', fg: '#0284c7', svg: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/>' },
            ];

            const compactMenuHtml = menuItems.map(m => `
                <button type="button" onclick="location.hash='${m.hash}'" style="background:transparent; border:none; padding:6px 2px; display:flex; flex-direction:column; align-items:center; gap:6px; cursor:pointer; position:relative;">
                    ${m.badgeId ? `<span id="${m.badgeId}" style="display:none; position:absolute; top:2px; right:8px; background:#ef4444; color:#fff; font-size:0.6rem; font-weight:800; padding:1px 5px; border-radius:99px; border:1.5px solid #fff; line-height:1.2;">0</span>` : ''}
                    <div style="width:44px; height:44px; border-radius:14px; background:${m.bg}; color:${m.fg}; display:flex; align-items:center; justify-content:center;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">${m.svg}</svg>
                    </div>
                    <span style="font-size:0.69rem; font-weight:700; color:#334155; line-height:1.15; text-align:center;">${m.label}</span>
                </button>
            `).join('');

            content.innerHTML = `
                <div class="page-enter">
                    <!-- Sleek Compact Header -->
                    <div class="welcome-header-block" style="background: var(--primary-gradient); color: white; padding: 20px 18px 22px; border-radius: 0 0 24px 24px; margin: -20px -16px 14px; box-shadow: 0 8px 20px -6px rgba(21, 101, 192, 0.25); position: relative; overflow: hidden;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
                            <div style="display:flex; align-items:center; gap:11px; min-width:0;">
                                <div class="welcome-avatar" style="width:44px; height:44px; border-radius:50%; border:2px solid rgba(255,255,255,0.85); background:#fff; color:var(--primary); display:flex; align-items:center; justify-content:center; font-family:var(--font-heading); font-size:1.05rem; font-weight:800; overflow:hidden; flex-shrink:0;">
                                    ${Auth.user?.avatar
                                        ? `<img src="${BASE_URL}${String(Auth.user.avatar).replace(/^[\\\/]+/, '').replace(/\\/g, '/')}" alt="Avatar" style="width:100%; height:100%; object-fit:cover;" onerror="this.parentElement.textContent='${getInitials(Auth.user?.nama_lengkap)}';">`
                                        : getInitials(Auth.user?.nama_lengkap)
                                    }
                                </div>
                                <div style="min-width:0;">
                                    <div style="font-size:0.68rem; opacity:0.85; font-weight:600;">Assalamualaikum • ${formatTanggal(tanggalIni)}</div>
                                    <div style="font-family:var(--font-heading); font-size:1.02rem; font-weight:800; line-height:1.25; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(Auth.user?.nama_lengkap || 'Guru')}</div>
                                    <div style="font-size:0.68rem; opacity:0.8; font-weight:600; margin-top:1px;">${roleSubtitle}</div>
                                </div>
                            </div>
                            <div class="welcome-icon-btn" id="notifBellBtn" onclick="GuruApp.toggleNotifPanel()" style="width:36px; height:36px; border-radius:50%; background:rgba(255,255,255,0.16); display:flex; align-items:center; justify-content:center; position:relative; cursor:pointer; flex-shrink:0;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                                <span id="notifBadge" style="position:absolute; top:4px; right:4px; min-width:16px; height:16px; background:#ef4444; border-radius:10px; border:1.5px solid white; font-size:0.6rem; font-weight:800; display:none; align-items:center; justify-content:center; color:white; padding:0 3px;"></span>
                            </div>
                        </div>

                        <!-- Notification Panel -->
                        <div id="notifPanel" style="display:none; background:white; border-radius:14px; margin-top:12px; padding:0; box-shadow:0 10px 30px rgba(0,0,0,0.15); max-height:340px; overflow-y:auto;">
                            <div style="padding:12px 16px; border-bottom:1px solid #f1f5f9; display:flex; justify-content:space-between; align-items:center;">
                                <div style="font-size:0.85rem; font-weight:800; color:#1e293b;">🔔 Notifikasi</div>
                                <div style="font-size:0.7rem; color:#94a3b8; cursor:pointer;" onclick="GuruApp.clearNotifs()">Tandai Dibaca</div>
                            </div>
                            <div id="guruNotifPushBar" style="padding:10px 16px; border-bottom:1px solid #f1f5f9; background:#f8fafc;"></div>
                            <div id="notifList" style="padding:4px 0;"></div>
                        </div>
                        <div class="welcome-hero-decoration" style="position: absolute; right: -24px; bottom: -34px; width: 110px; height: 110px; border-radius: 50%; background: rgba(255, 255, 255, 0.05); pointer-events: none;"></div>
                    </div>

                    <!-- Banner Jatah Piket Hari Ini (jika ada piket) -->
                    <div id="homePiketBanner"></div>

                    <!-- Pengingat Belum Isi E-Performance (jika ada) -->
                    <div id="homeEperfReminder"></div>

                    <!-- Inline Checklist Ibadah Harian Langsung di Dashboard -->
                    <div id="homeIbadahWidget" style="margin-bottom:14px;">
                        <div class="skeleton skeleton-card" style="height:102px; border-radius:18px;"></div>
                    </div>

                    <!-- Menu Cepat Ringkas (1 Card, 4 Kolom Ikon) -->
                    <div style="background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:12px 8px 10px; margin-bottom:16px; box-shadow:0 2px 10px rgba(15,23,42,0.04);">
                        <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:6px 2px;">
                            ${compactMenuHtml}
                        </div>
                    </div>

                    <!-- Ringkasan Absensi Kelas (Untuk Wali Kelas) -->
                    <div id="homeWaliAbsenSummary"></div>

                    <!-- Jadwal Mengajar / Jurnal Kegiatan Hari Ini -->
                    <div class="section-title" style="margin-bottom:10px;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        ${hasMapel ? 'Jadwal Hari Ini' : 'Jurnal Kegiatan Hari Ini'}
                    </div>
                    <div id="homeTodaySchedule" style="margin-bottom:16px;">
                        <div class="skeleton skeleton-card" style="height:56px; margin-bottom:8px;"></div>
                    </div>

                    <!-- Jurnal Terbaru -->
                    <div class="section-title" style="margin-bottom:10px;">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        Jurnal Terbaru
                    </div>
                    <div id="homeRecentJournals">
                        <div class="skeleton skeleton-card" style="height:64px; margin-bottom:8px;"></div>
                    </div>
                </div>
            `;

            // Immediately load inline Checklist Ibadah Hari Ini widget on Dashboard
            this.loadHomeIbadahWidget();

            try {
                const res = await API.get(`api/jurnal.php?action=dashboard_stats`);
                if (res.success) {
                    const schedules = res.data.schedules || [];
                    const piketToday = res.data.piket_today || [];
                    const wali = res.data.wali_stats;
                    const recents = res.data.recent_journals || [];
                    const eperfReminder = res.data.eperformance_reminder || null;
                    GuruApp._piketToday = piketToday;
                    const piketMenuBadge = $('#homePiketMenuBadge');
                    if (piketMenuBadge) {
                        if (piketToday && piketToday.length > 0) {
                            piketMenuBadge.textContent = String(piketToday.length);
                            piketMenuBadge.style.display = 'inline-block';
                        } else {
                            piketMenuBadge.style.display = 'none';
                        }
                    }
                    GuruApp._eperfReminder = eperfReminder;

                    // Render Prominent Jatah Piket Hari Ini Banner right at top of Guru Mobile Home
                    const piketBannerEl = $('#homePiketBanner');
                    if (piketBannerEl) {
                        if (piketToday && piketToday.length > 0) {
                            const itemsHtml = piketToday.map(p => {
                                const jamTxt = p.jam_ke ? `Jam ke-${escapeHtml(p.jam_ke)}` : 'Seharian / Umum';
                                const waktuTxt = p.jam_waktu ? ` (${escapeHtml(p.jam_waktu)})` : '';
                                const kelasRaw = p.nama_kelas || 'Semua Kelas';
                                const kelasLabel = kelasRaw === 'Semua Kelas' ? 'Semua Kelas' : `Kelas ${kelasRaw}`;
                                const kelasTxt = escapeHtml(kelasLabel);
                                const mapelTxt = p.mapel ? ` • ${escapeHtml(p.mapel)}` : '';
                                const gantiTxt = p.guru_diganti_nama ? `Menggantikan <strong>${escapeHtml(p.guru_diganti_nama)}</strong>` : 'Piket Mandiri / Umum';
                                const noteTxt = p.catatan ? `<div style="font-size:0.73rem;color:#78350f;margin-top:4px;background:rgba(255,255,255,0.7);padding:5px 8px;border-radius:8px;">📝 ${escapeHtml(p.catatan)}</div>` : '';
                                return `
                                    <div onclick="location.hash='#/piket'" style="background:#ffffff;border:1px solid #fde68a;border-radius:12px;padding:10px 12px;margin-top:8px;cursor:pointer;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;box-shadow:0 2px 6px rgba(180,83,9,0.06);">
                                        <div style="min-width:0;flex:1;">
                                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                                                <span style="background:#d97706;color:#fff;font-size:0.72rem;font-weight:800;padding:2px 8px;border-radius:8px;">🕒 ${jamTxt}${waktuTxt}</span>
                                                <span style="background:#eff6ff;color:#1d4ed8;font-size:0.74rem;font-weight:800;padding:2px 8px;border-radius:8px;">🏫 ${kelasTxt}</span>
                                            </div>
                                            <div style="font-size:0.76rem;color:#334155;margin-top:5px;">${gantiTxt}${mapelTxt}</div>
                                            ${noteTxt}
                                        </div>
                                        <span style="color:#d97706;font-size:0.78rem;font-weight:800;white-space:nowrap;align-self:center;">&rsaquo;</span>
                                    </div>
                                `;
                            }).join('');

                            piketBannerEl.innerHTML = `
                                <div style="margin-bottom:16px;background:linear-gradient(135deg,#fffbeb 0%,#fef3c7 100%);border:2px solid #f59e0b;border-radius:18px;padding:14px 15px;box-shadow:0 6px 18px rgba(245,158,11,0.18);">
                                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                                        <div style="display:flex;align-items:center;gap:10px;">
                                            <div style="width:38px;height:38px;border-radius:12px;background:#f59e0b;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0;">📌</div>
                                            <div>
                                                <div style="font-size:0.9rem;font-weight:900;color:#92400e;">Anda Mendapat Jatah Piket Hari Ini!</div>
                                                <div style="font-size:0.73rem;color:#b45309;font-weight:600;">${formatTanggal(tanggalIni)} • ${piketToday.length} Jadwal Piket</div>
                                            </div>
                                        </div>
                                        <a href="#/piket" style="background:#92400e;color:#fff;font-size:0.7rem;font-weight:800;padding:5px 10px;border-radius:99px;text-decoration:none;white-space:nowrap;">Buka Piket</a>
                                    </div>
                                    ${itemsHtml}
                                </div>
                            `;
                        } else {
                            piketBannerEl.innerHTML = '';
                        }
                    }

                    // Render E-Performance reminder card if teacher still has pending evaluations
                    const eperfContainer = $('#homeEperfReminder');
                    if (eperfContainer) {
                        if (eperfReminder && eperfReminder.has_pending) {
                            const labelsTxt = (Array.isArray(eperfReminder.pending_labels) && eperfReminder.pending_labels.length > 0)
                                ? eperfReminder.pending_labels.join(' &bull; ')
                                : `${eperfReminder.pending_targets} dari ${eperfReminder.total_targets} penilaian belum diisi`;
                            const deadlineTxt = eperfReminder.tgl_selesai ? `Batas: ${formatTanggal(eperfReminder.tgl_selesai)}` : 'Periode Aktif';
                            eperfContainer.innerHTML = `
                                <div onclick="GuruApp.openEPerformance()" style="margin-bottom:18px; background:linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%); border:1.5px solid #f59e0b; border-radius:16px; padding:14px 16px; box-shadow:0 4px 14px rgba(245,158,11,0.14); cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:12px;">
                                    <div style="display:flex; align-items:flex-start; gap:12px; min-width:0; flex:1;">
                                        <div style="width:40px; height:40px; border-radius:12px; background:#f59e0b; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:1.2rem;">📝</div>
                                        <div style="min-width:0;">
                                            <div style="font-size:0.86rem; font-weight:800; color:#92400e;">Belum Isi E-Performance (${eperfReminder.pending_targets} tersisa)</div>
                                            <div style="font-size:0.74rem; color:#78350f; margin-top:2px; line-height:1.4;">${escapeHtml(eperfReminder.periode_judul || 'Penilaian Kinerja')} &bull; ${labelsTxt}</div>
                                            <div style="font-size:0.68rem; font-weight:700; color:#b45309; margin-top:4px;">⏰ ${escapeHtml(deadlineTxt)}</div>
                                        </div>
                                    </div>
                                    <span style="background:#d97706; color:white; font-size:0.74rem; font-weight:700; padding:8px 12px; border-radius:10px; white-space:nowrap; flex-shrink:0;">Isi Sekarang</span>
                                </div>
                            `;
                        } else {
                            eperfContainer.innerHTML = '';
                        }
                    }

                    if (GuruApp._notifInitialized) {
                        GuruApp.checkAndPushNotifications();
                    }
                    GuruApp.renderNotifPanel();

                    // Load Ekskur pending badge silently
                    API.get('api/ekskur.php?action=list').then(ekRes => {
                        const badge = $('#homeEkskurPendingBadge');
                        if (badge && ekRes && ekRes.success && ekRes.data && ekRes.data.total_pending > 0) {
                            badge.textContent = ekRes.data.total_pending;
                            badge.style.display = 'inline-block';
                        }
                    }).catch(() => {});

                    // Load Karyaku pending bimbingan badge silently
                    API.get('api/karyaku.php?action=list').then(krRes => {
                        const krBadge = $('#homeKaryakuPendingBadge');
                        const pendingCnt = Number(krRes?.data?.summary?.pending_bimbingan || 0);
                        if (krBadge && krRes && krRes.success && pendingCnt > 0) {
                            krBadge.textContent = pendingCnt;
                            krBadge.style.display = 'inline-block';
                        }
                    }).catch(() => {});

                    // Render Wali Kelas stats if applicable
                    const waliContainer = $('#homeWaliAbsenSummary');
                    if (wali && waliContainer) {
                        let color = '#10b981';
                        if (wali.attendance_rate < 85) color = '#ef4444';
                        else if (wali.attendance_rate < 95) color = '#f59e0b';

                        waliContainer.innerHTML = `
                            <div class="section-title">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                                Ringkasan Absensi Kelas
                            </div>
                            <div class="attendance-summary-card" style="background:white; border-radius:16px; padding:16px; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9; display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; position:relative; overflow:hidden;">
                                <div style="flex:1; z-index:2;">
                                    <div style="font-size:0.75rem; font-weight:700; color:var(--text-secondary); margin-bottom:2px;">Kelas ${escapeHtml(wali.class_name)}</div>
                                    <div style="font-family:var(--font-heading); font-size:1.375rem; font-weight:800; color:var(--text-primary); margin-bottom:4px;">
                                        ${wali.present_students} <span style="font-size:0.875rem; font-weight:600; color:var(--text-secondary);">/ ${wali.total_students} Siswa Hadir</span>
                                    </div>
                                    <div class="student-rekap-bar-bg" style="margin-bottom:6px; height:6px;">
                                        <div class="student-rekap-bar-fill" style="width: ${wali.attendance_rate}%; background-color: ${color};"></div>
                                    </div>
                                    <div style="font-size:0.75rem; font-weight:700; color:${color};">${wali.attendance_rate}% Kehadiran</div>
                                </div>
                                <div style="font-size:2.5rem; opacity:0.85; margin-left:16px; z-index:2; filter:hue-rotate(200deg);">📋</div>
                            </div>
                        `;
                    }

                    // Render Schedule or Non-KBM Activity Box
                    const scheduleContainer = $('#homeTodaySchedule');
                    if (scheduleContainer) {
                        const isMapel = !!Auth.user?.is_guru_mapel || !!Auth.user?.has_mapel;
                        const hasSchedule = schedules && schedules.length > 0;
                        
                        let html = '';

                        // 1. Wali Kelas Button
                        if (isWali) {
                            html += `
                                <div style="margin-bottom:12px;">
                                    <button class="btn btn-sm" onclick="location.hash='#/jurnal-kelas'" style="width:100%; background:#eff6ff; color:#2563eb; border:1.5px dashed #93c5fd; border-radius:12px; padding:10px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:8px;">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                        <span>Buka Jurnal & Rekap Wali Kelas (${escapeHtml(Auth.user.wali_kelas.nama_kelas)})</span>
                                    </button>
                                </div>
                            `;
                        }

                        // 2. Guru Wali Button
                        if (isGuruWali) {
                            html += `
                                <div style="margin-bottom:12px;">
                                    <button class="btn btn-sm" onclick="location.hash='#/jurnal-guru-wali'" style="width:100%; background:#f0fdf4; color:#16a34a; border:1.5px dashed #86efac; border-radius:12px; padding:10px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:8px;">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                                        <span>Buka Jurnal & Rekap Guru Wali</span>
                                    </button>
                                </div>
                            `;
                        }

                        // 3. Tugas Piket Hari Ini (jika guru ditugaskan piket oleh kurikulum)
                        if (piketToday && piketToday.length > 0) {
                            html += `
                                <div class="piket-home-section" style="margin-bottom:16px;">
                                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                                        <span style="font-size:0.78rem;font-weight:800;color:#92400e;text-transform:uppercase;letter-spacing:0.4px;">📌 Tugas Piket Hari Ini (${piketToday.length})</span>
                                        <a href="#/jadwal" style="font-size:0.74rem;font-weight:700;color:var(--primary);">Lihat Semua &rarr;</a>
                                    </div>
                                    ${this.renderPiketCardsHtml(piketToday)}
                                </div>
                            `;
                        }

                        // 4. Non-KBM Activity Box (Jika bukan Guru Mapel)
                        if (!isMapel) {
                            html += `
                                <div class="non-kbm-card" style="margin-bottom:16px; background:white; border-radius:18px; padding:18px; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9;">
                                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
                                        <div>
                                            <div style="font-family:var(--font-heading); font-size:0.95rem; font-weight:800; color:var(--text-primary);">Kegiatan Hari Ini</div>
                                            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">Catat aktivitas / tugas Anda hari ini</div>
                                        </div>
                                        <span class="badge badge-primary" style="font-size:0.7rem;">Non-KBM</span>
                                    </div>
                                    <button class="btn btn-primary btn-block" onclick="GuruApp.openKegiatanModal('non_kbm')" style="display:flex; align-items:center; justify-content:center; gap:8px; border-radius:12px; padding:12px; font-weight:700;">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                        <span>+ Tulis Catatan Kegiatan</span>
                                    </button>
                                </div>
                            `;
                        }

                        // 4. KBM Schedule Slots (Jika Guru Mapel ATAU punya jadwal)
                        if (isMapel || hasSchedule) {
                            html += '<div id="homeScheduleSlotsWrap"></div>';
                        }

                        scheduleContainer.innerHTML = html;

                        // Render actual slots inside wrap if it exists
                        if (isMapel || hasSchedule) {
                            this.renderScheduleSlots('#homeScheduleSlotsWrap', schedules, true);
                        }
                    }

                    // Render Recent Journals
                    const recentContainer = $('#homeRecentJournals');
                    if (recentContainer) {
                        if (recents.length === 0) {
                            recentContainer.innerHTML = '<div class="text-center text-muted text-sm py-3" style="background:white; border-radius:16px; border:1.5px solid #f1f5f9; padding:20px;">Belum ada jurnal yang diisi.</div>';
                        } else {
                            recentContainer.innerHTML = recents.map(r => {
                                let cardTitle = escapeHtml(r.nama_mapel || 'Jurnal Kegiatan');
                                let cardBadge = `Jam ke-${escapeHtml(r.jam_ke || '-')}`;
                                let cardBadgeClass = 'badge-primary';
                                let cardSubtitle = `${formatTanggal(r.tanggal)} — Kelas ${escapeHtml(r.nama_kelas || '-')}`;
                                let noteSnippet = r.tujuan_pembelajaran ? `<strong>TP:</strong> ${escapeHtml(r.tujuan_pembelajaran)}` : (r.catatan ? escapeHtml(r.catatan) : '');

                                if (r.jenis_jurnal === 'non_kbm') {
                                    cardTitle = 'Jurnal Kegiatan Guru';
                                    cardBadge = 'Non-KBM';
                                    cardBadgeClass = 'badge-info';
                                    cardSubtitle = `${formatTanggal(r.tanggal)} — Tenaga Pendidik`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                } else if (r.jenis_jurnal === 'wali_kelas') {
                                    cardTitle = 'Jurnal Wali Kelas';
                                    cardBadge = 'Wali Kelas';
                                    cardBadgeClass = 'badge-warning';
                                    cardSubtitle = `${formatTanggal(r.tanggal)} — Kelas ${escapeHtml(r.nama_kelas || '')}`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                } else if (r.jenis_jurnal === 'guru_wali') {
                                    cardTitle = 'Jurnal Guru Wali';
                                    cardBadge = 'Guru Wali';
                                    cardBadgeClass = 'badge-warning';
                                    cardSubtitle = `${formatTanggal(r.tanggal)}${r.student_nama ? ' — ' + escapeHtml(r.student_nama) : ' — Bimbingan Umum'}`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                } else if (r.jenis_jurnal === 'bk') {
                                    cardTitle = 'Jurnal Guru BK';
                                    cardBadge = 'BK';
                                    cardBadgeClass = 'badge-info';
                                    cardSubtitle = `${formatTanggal(r.tanggal)}${r.student_nama ? ' — ' + escapeHtml(r.student_nama) : ' — Layanan Konseling'}`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                } else if (r.jenis_jurnal === 'kepsek') {
                                    cardTitle = 'Jurnal Kepala Sekolah';
                                    cardBadge = 'Kepsek';
                                    cardBadgeClass = 'badge-primary';
                                    cardSubtitle = `${formatTanggal(r.tanggal)} — Tugas Pimpinan`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                } else if (r.jenis_jurnal === 'tendik') {
                                    cardTitle = 'Jurnal Tenaga Kependidikan';
                                    cardBadge = 'Tendik';
                                    cardBadgeClass = 'badge-info';
                                    cardSubtitle = `${formatTanggal(r.tanggal)} — Tenaga Kependidikan`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                } else if (r.jenis_jurnal === 'waka') {
                                    cardTitle = 'Jurnal Waka';
                                    cardBadge = 'Waka';
                                    cardBadgeClass = 'badge-primary';
                                    cardSubtitle = `${formatTanggal(r.tanggal)} — Tugas Tambahan Waka`;
                                    noteSnippet = escapeHtml(r.catatan || 'Tidak ada catatan.');
                                }

                                return `
                                    <div class="recent-jurnal-card" onclick="GuruApp.viewJurnal(${r.id})" style="background:white; border-radius:16px; padding:14px 16px; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9; margin-bottom:10px; display:flex; flex-direction:column; gap:8px; cursor:pointer; position:relative; transition:all 0.2s ease;">
                                        <div style="display:flex; justify-content:space-between; align-items:start;">
                                            <div style="font-family:var(--font-heading); font-size:0.875rem; font-weight:800; color:var(--text-primary);">${cardTitle}</div>
                                            <span class="badge ${cardBadgeClass}">${cardBadge}</span>
                                        </div>
                                        <div style="font-size:0.75rem; color:var(--text-muted); font-weight:500; display:flex; align-items:center; gap:4px; margin-top:-4px;">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                            ${cardSubtitle}
                                        </div>
                                        ${noteSnippet ? `
                                            <div style="background:var(--bg-light); padding:8px 10px; border-radius:8px; font-size:0.75rem; color:var(--text-secondary); white-space:nowrap; text-overflow:ellipsis; overflow:hidden;">
                                                ${noteSnippet}
                                            </div>
                                        ` : ''}
                                    </div>
                                `;
                            }).join('');
                        }
                    }
                }
            } catch(e) {
                console.error(e);
                $('#homeTodaySchedule').innerHTML = '<div class="text-center text-danger text-sm py-3">Gagal memuat dashboard.</div>';
            }
        },

        renderPiketCardsHtml(piketList) {
            if (!piketList || !piketList.length) return '';
            return piketList.map(p => {
                const jamLabel = p.jam_ke ? String(p.jam_ke) : 'Semua';
                const slots = Array.isArray(p.jam_slots) ? p.jam_slots : [];
                const chipsHtml = slots.length > 1
                    ? `<div class="piket-jam-chips">${slots.map(s => `<span class="piket-jam-chip">Jam ${escapeHtml(s)}</span>`).join('')}</div>`
                    : '';
                return `
                    <div class="piket-slot-card" onclick="location.hash='#/jadwal'">
                        <div class="piket-slot-time">
                            <div class="piket-slot-jam">${escapeHtml(jamLabel)}</div>
                            <div class="piket-slot-label">${p.jam_ke ? 'Jam ke' : 'Piket'}</div>
                        </div>
                        <div class="piket-slot-info">
                            <div class="piket-slot-title">📌 Tugas Piket — ${escapeHtml(p.nama_kelas && p.nama_kelas !== 'Semua Kelas' ? 'Kelas ' + p.nama_kelas : 'Semua Kelas')}${p.mapel ? ` (${escapeHtml(p.mapel)})` : ''}</div>
                            <div class="piket-slot-meta">
                                ${p.guru_diganti_nama ? `Menggantikan: <strong>${escapeHtml(p.guru_diganti_nama)}</strong>` : 'Piket Mandiri / Umum'}
                                ${p.jam_waktu ? ` • 🕒 ${escapeHtml(p.jam_waktu)}` : ''}
                                ${p.tanggal ? ` • ${formatTanggal(p.tanggal)}` : ''}
                            </div>
                            ${chipsHtml}
                            ${p.catatan ? `<div class="piket-slot-note">📝 ${escapeHtml(p.catatan)}</div>` : ''}
                        </div>
                        <div class="schedule-slot-status">
                            <span class="badge badge-warning">Piket</span>
                        </div>
                    </div>
                `;
            }).join('');
        },

        renderScheduleSlots(containerSel, jadwal, showJurnalBtn = false) {
            const container = typeof containerSel === 'string' ? $(containerSel) : containerSel;
            if (!container) return;

            if (!jadwal || jadwal.length === 0) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        </div>
                        <div class="empty-state-title">Tidak Ada Jadwal</div>
                        <div class="empty-state-desc">Tidak ada jadwal mengajar untuk hari ini.</div>
                    </div>
                `;
                return;
            }

            container.innerHTML = jadwal.map(j => `
                <div class="schedule-slot ${j.jurnal_filled ? 'filled' : ''}" data-jadwal='${JSON.stringify(j).replace(/'/g, "&#39;")}' onclick="GuruApp.onScheduleSlotClick(this)">
                    <div class="schedule-slot-time">
                        <div class="schedule-slot-jam">${escapeHtml(String(j.jam_ke))}</div>
                        <div class="schedule-slot-label">Jam ke</div>
                    </div>
                    <div class="schedule-slot-info">
                        <div class="schedule-slot-mapel">${escapeHtml(j.nama_mapel)}</div>
                        <div class="schedule-slot-kelas">${escapeHtml(j.nama_kelas)}</div>
                    </div>
                    <div class="schedule-slot-status">
                        ${j.jurnal_filled
                            ? '<span class="badge badge-success"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg> Sudah</span>'
                            : '<span class="badge badge-warning"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg> Isi</span>'
                        }
                    </div>
                </div>
            `).join('');
        },

        // --- JADWAL (WEEKLY) ---
        async renderJadwal() {
            const content = $('#appContent');
            const hariIni = getHariIni();

            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Jadwal Mingguan</h2>
                                    <div class="subpage-hero-sub" id="jadwalTotalHariText">Memuat ringkasan jadwal...</div>
                                </div>
                            </div>
                            <div class="subpage-hero-actions">
                                <span style="background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.28);padding:5px 11px;border-radius:11px;font-size:0.76rem;font-weight:800;white-space:nowrap;">
                                    <span id="jadwalTotalJpText">...</span> JP
                                </span>
                            </div>
                        </div>
                    </div>

                    <!-- Day Tabs -->
                    <div class="schedule-day-tabs" id="dayTabs">
                        ${HARI_ORDER.map(h => `
                            <button class="day-tab ${h === hariIni ? 'today active' : ''}" data-hari="${h}" onclick="GuruApp.switchDay('${h}')">
                                ${h}
                            </button>
                        `).join('')}
                    </div>

                    <div id="weeklyScheduleContent" style="margin-top:6px;">
                        <div class="skeleton skeleton-card" style="height:76px; margin-bottom:10px; border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="height:76px; margin-bottom:10px; border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="height:76px; margin-bottom:10px; border-radius:18px;"></div>
                    </div>
                </div>
            `;

            try {
                const res = await API.get('api/jadwal.php?action=weekly');
                if (res.success) {
                    this._weeklyData = res.data.jadwal || {};
                    this._weeklyPiket = res.data.piket || {};
                    this._upcomingPiket = res.data.piket_upcoming || [];
                    const totalJp = res.data.total_jp || 0;
                    const totalHari = res.data.total_hari_mengajar || 0;

                    const totalJpEl = $('#jadwalTotalJpText');
                    const totalHariEl = $('#jadwalTotalHariText');
                    if (totalJpEl) totalJpEl.textContent = totalJp;
                    if (totalHariEl) {
                        const piketNote = this._upcomingPiket.length > 0 ? ` • 📌 ${this._upcomingPiket.length} Tugas Piket` : '';
                        totalHariEl.textContent = `Aktif ${totalHari} Hari Mengajar${piketNote}`;
                    }

                    $$('.day-tab').forEach(tab => {
                        const h = tab.dataset.hari;
                        const hasPiket = this._weeklyPiket[h] && this._weeklyPiket[h].length > 0;
                        tab.classList.toggle('has-piket', Boolean(hasPiket));
                    });

                    this.renderDaySchedule(hariIni);
                }
            } catch(e) {
                $('#weeklyScheduleContent').innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></div>
                        <div class="empty-state-title">Gagal Memuat</div>
                        <div class="empty-state-desc">Tidak dapat memuat jadwal.</div>
                    </div>
                `;
            }
        },

        renderDaySchedule(hari) {
            const data = this._weeklyData || {};
            const jadwal = data[hari] || [];
            const piketHari = (this._weeklyPiket && this._weeklyPiket[hari]) ? this._weeklyPiket[hari] : [];
            const upcomingAll = this._upcomingPiket || [];
            const container = $('#weeklyScheduleContent');
            const hariIni = getHariIni();

            // Update tab active state
            $$('.day-tab').forEach(tab => {
                tab.classList.toggle('active', tab.dataset.hari === hari);
            });

            // Calculate total JP for this day (use per-slot total_jp, not weekly d.jp)
            let totalJpHari = 0;
            jadwal.forEach(j => {
                totalJpHari += (parseInt(j.total_jp) || parseInt(j.jp) || 1);
            });

            let dayPiketHtml = '';
            if (piketHari.length > 0) {
                dayPiketHtml = `
                    <div style="margin-bottom:14px;">
                        <div style="font-size:0.78rem; font-weight:800; color:#92400e; text-transform:uppercase; letter-spacing:0.4px; margin-bottom:8px;">
                            📌 Tugas Piket Hari ${hari} (${piketHari.length})
                        </div>
                        ${this.renderPiketCardsHtml(piketHari)}
                    </div>
                `;
            }

            let upcomingHtml = '';
            if (upcomingAll.length > 0) {
                upcomingHtml = `
                    <div style="margin-top:16px;">
                        <div style="font-size:0.78rem; font-weight:800; color:var(--text-secondary); text-transform:uppercase; letter-spacing:0.4px; margin-bottom:8px;">
                            📋 Semua Daftar Jam Piket Mendatang (${upcomingAll.length})
                        </div>
                        ${this.renderPiketCardsHtml(upcomingAll)}
                    </div>
                `;
            }

            if (jadwal.length === 0) {
                const emptyKbm = `
                    <div class="empty-state" style="background:white; border-radius:18px; padding:32px 20px; text-align:center; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9;">
                        <div style="font-size:2.2rem; margin-bottom:10px;">${piketHari.length > 0 ? '📌' : '🌴'}</div>
                        <div class="empty-state-title" style="font-size:1rem; font-weight:700; color:var(--text-primary);">${piketHari.length > 0 ? `Tidak Ada Jam Mengajar Reguler` : `Tidak Ada Jadwal Mengajar`}</div>
                        <div class="empty-state-desc" style="font-size:0.82rem; color:var(--text-secondary); margin-top:4px;">
                            Hari <strong>${hari}</strong> Anda tidak memiliki jam mengajar${piketHari.length > 0 ? ', tetapi ada tugas piket di atas.' : '.'}
                        </div>
                    </div>
                `;
                container.innerHTML = dayPiketHtml + emptyKbm + upcomingHtml;
                return;
            }

            const headerHtml = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; padding:0 2px;">
                    <div style="font-size:0.82rem; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:6px;">
                        <span>Hari ${hari}</span>
                        ${hari === hariIni ? '<span class="badge badge-primary" style="font-size:0.65rem; padding:2px 6px;">Hari Ini</span>' : ''}
                    </div>
                    <div style="font-size:0.75rem; font-weight:700; color:var(--primary); background:#eff6ff; padding:3px 10px; border-radius:20px; border:1px solid #bfdbfe;">
                        ${jadwal.length} Pelajaran • ${totalJpHari} JP
                    </div>
                </div>
            `;

            const cardsHtml = jadwal.map(j => {
                const isToday = (hari === hariIni);
                return `
                    <div class="weekly-schedule-card">
                        <div class="weekly-time-badge">
                            <div style="font-size:0.62rem; font-weight:700; color:#2563eb; text-transform:uppercase; letter-spacing:0.5px;">Jam Ke</div>
                            <div style="font-family:var(--font-heading); font-size:1.15rem; font-weight:800; color:#1d4ed8; line-height:1.2; white-space:nowrap;">
                                ${escapeHtml(String(j.jam_ke))}
                            </div>
                            ${(j.total_jp || j.jp) ? `<div style="font-size:0.62rem; font-weight:700; color:#3b82f6; margin-top:2px;">${escapeHtml(String(j.total_jp || j.jp))} JP</div>` : ''}
                        </div>
                        <div style="flex:1; min-width:0;">
                            <div style="font-family:var(--font-heading); font-size:0.95rem; font-weight:700; color:var(--text-primary); line-height:1.35; margin-bottom:6px; word-break:break-word;">
                                ${escapeHtml(j.nama_mapel)}
                            </div>
                            <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
                                <span style="display:inline-flex; align-items:center; gap:4px; font-size:0.75rem; font-weight:600; color:#1e293b; background:#f1f5f9; padding:3px 8px; border-radius:6px;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                                    Kelas ${escapeHtml(j.nama_kelas)}
                                </span>
                                ${j.kode_mapel ? `
                                    <span style="font-size:0.7rem; font-weight:600; color:#64748b; background:#f8fafc; padding:2px 6px; border-radius:4px; border:1px solid #e2e8f0;">
                                        ${escapeHtml(j.kode_mapel)}
                                    </span>
                                ` : ''}
                            </div>
                        </div>
                        ${isToday ? `
                            <div style="flex-shrink:0;">
                                <button class="btn btn-sm" onclick="location.hash='#/jurnal'" style="background:#eff6ff; color:#2563eb; border:1px solid #bfdbfe; border-radius:10px; padding:6px 10px; font-size:0.72rem; font-weight:700; display:flex; align-items:center; gap:4px; white-space:nowrap;">
                                    <span>Isi</span>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="12" height="12"><polyline points="9 18 15 12 9 6"/></svg>
                                </button>
                            </div>
                        ` : ''}
                    </div>
                `;
            }).join('');

            container.innerHTML = dayPiketHtml + headerHtml + cardsHtml + upcomingHtml;
        },

        // --- JURNAL FORM ---
        async renderJurnal(editId = null) {
            const content = $('#appContent');
            const tanggalIni = getTanggalIni();
            
            // Show loading skeleton while fetching schedule
            content.innerHTML = '<div class="page-enter"><div class="skeleton skeleton-card" style="height:100px;"></div></div>';
            
            // Await schedules
            let schedules = [];
            try {
                const res = await API.get(`api/jadwal.php?action=today&tanggal=${tanggalIni}`);
                if (res.success) {
                    schedules = Array.isArray(res.data) ? res.data : (res.data?.jadwal || []);
                }
            } catch(e) {}

            const isMapel = !!Auth.user?.is_guru_mapel || !!Auth.user?.has_mapel;
            const isWali = !!Auth.user?.wali_kelas;
            const isGuruWali = !!Auth.user?.is_guru_wali;
            const isWaka = !!Auth.user?.is_waka;
            const hasSchedule = schedules.length > 0;

            const waliBanner = isWali ? `
                <div class="wali-journal-banner" onclick="GuruApp.openKegiatanModal('wali_kelas')" style="background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 1.5px solid #bfdbfe; border-radius: 16px; padding: 14px 16px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; cursor: pointer; box-shadow: var(--shadow-sm); transition:transform 0.2s ease;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width:38px; height:38px; border-radius:10px; background:#2563eb; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                        </div>
                        <div>
                            <div style="font-family:var(--font-heading); font-size:0.875rem; font-weight:800; color:#1e40af;">Jurnal Wali Kelas (${escapeHtml(Auth.user.wali_kelas?.nama_kelas || '')})</div>
                            <div style="font-size:0.75rem; color:#3b82f6; font-weight:600;">Klik untuk catat kegiatan & pembinaan kelas</div>
                        </div>
                    </div>
                    <span class="btn btn-sm btn-primary" style="pointer-events:none; font-size:0.75rem; padding:6px 12px; border-radius:8px;">+ Isi</span>
                </div>
            ` : '';

            const guruWaliBanner = isGuruWali ? `
                <div class="guru-wali-journal-banner" onclick="GuruApp.openKegiatanModal('guru_wali')" style="background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); border: 1.5px solid #bbf7d0; border-radius: 16px; padding: 14px 16px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; cursor: pointer; box-shadow: var(--shadow-sm); transition:transform 0.2s ease;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width:38px; height:38px; border-radius:10px; background:#16a34a; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                        </div>
                        <div>
                            <div style="font-family:var(--font-heading); font-size:0.875rem; font-weight:800; color:#166534;">Jurnal Guru Wali</div>
                            <div style="font-size:0.75rem; color:#22c55e; font-weight:600;">Klik untuk catat kegiatan Guru Wali</div>
                        </div>
                    </div>
                    <span class="btn btn-sm btn-primary" style="background:#16a34a; border:none; pointer-events:none; font-size:0.75rem; padding:6px 12px; border-radius:8px;">+ Isi</span>
                </div>
            ` : '';

            const wakaBanner = isWaka ? `
                <div class="waka-journal-banner" onclick="GuruApp.openKegiatanModal('waka')" style="background: linear-gradient(135deg, #fdf4ff 0%, #fae8ff 100%); border: 1.5px solid #f5d0fe; border-radius: 16px; padding: 14px 16px; margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; cursor: pointer; box-shadow: var(--shadow-sm); transition:transform 0.2s ease;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width:38px; height:38px; border-radius:10px; background:#c026d3; color:white; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                        </div>
                        <div>
                            <div style="font-family:var(--font-heading); font-size:0.875rem; font-weight:800; color:#86198f;">Jurnal Waka (${escapeHtml(Auth.user.jabatan_waka || 'Wakil Kepala Sekolah')})</div>
                            <div style="font-size:0.75rem; color:#d946ef; font-weight:600;">Klik untuk catat kegiatan Waka</div>
                        </div>
                    </div>
                    <span class="btn btn-sm btn-primary" style="background:#c026d3; border:none; pointer-events:none; font-size:0.75rem; padding:6px 12px; border-radius:8px;">+ Isi</span>
                </div>
            ` : '';

            let html = '<div class="page-enter">';
            html += waliBanner;
            html += guruWaliBanner;
            html += wakaBanner;

            // Non-KBM Section
            if (!isMapel) {
                html += `
                    <div class="section-title">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        Jurnal Kegiatan Harian
                    </div>
                    <p class="section-subtitle">Catat ringkasan aktivitas / tugas kerja Anda hari ini</p>

                    <div class="form-info-row mb-2">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        <span>Tanggal: <strong>${formatTanggal(tanggalIni)}</strong></span>
                        <input type="hidden" id="jurnalDate" value="${tanggalIni}">
                    </div>

                    <div class="guru-card mb-3" style="background:white; border-radius:18px; padding:18px; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9;">
                        <div class="form-group">
                            <label class="form-label" style="font-weight:700; color:var(--text-primary);">Catatan Kegiatan</label>
                            <textarea class="form-textarea" id="directKegiatanCatatan" placeholder="Tuliskan uraian atau catatan kegiatan kerja Anda hari ini..." style="min-height:120px;"></textarea>
                        </div>
                        <button class="btn btn-primary btn-block" id="directKegiatanSaveBtn" onclick="GuruApp.saveDirectKegiatan('non_kbm')" style="font-weight:700; padding:12px; border-radius:12px;">
                            <span class="btn-label">Simpan Kegiatan</span>
                        </button>
                    </div>

                    <div class="section-title mt-3">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        Kegiatan Hari Ini
                    </div>
                    <div id="directTodayKegiatanList">
                        <div class="skeleton skeleton-card" style="height:70px; margin-bottom:8px;"></div>
                    </div>
                `;
            }

            // KBM Schedule Section
            if (isMapel || hasSchedule) {
                html += `
                    <div class="section-title ${!isMapel ? 'mt-4' : ''}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        Jurnal Mengajar
                    </div>
                    <p class="section-subtitle">Pilih jadwal untuk mengisi jurnal hari ini</p>

                    ${isMapel ? `
                    <div class="form-info-row mb-2">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        <span>Jurnal Hari Ini: <strong>${formatTanggal(tanggalIni)}</strong></span>
                        <input type="hidden" id="jurnalDate" value="${tanggalIni}">
                    </div>
                    ` : ''}

                    <div id="jurnalScheduleListWrap"></div>
                `;
            }

            html += '</div>'; // close page-enter
            content.innerHTML = html;

            // Load data
            if (!isMapel) {
                this.loadDirectTodayKegiatan('non_kbm');
            }

            if (isMapel || hasSchedule) {
                this.renderScheduleSlots('#jurnalScheduleListWrap', schedules, false);
            }
        },

        async loadDirectTodayKegiatan(jenis = 'non_kbm') {
            const container = $('#directTodayKegiatanList');
            if (!container) return;
            const tanggalIni = getTanggalIni();

            try {
                const res = await API.get(`api/jurnal.php?action=list&tanggal=${tanggalIni}&jenis_jurnal=${jenis}`);
                if (res.success) {
                    const list = res.data || [];
                    if (list.length === 0) {
                        container.innerHTML = '<div class="text-center text-muted text-sm py-3" style="background:white; border-radius:16px; border:1.5px solid #f1f5f9; padding:20px;">Belum ada kegiatan yang dicatat hari ini.</div>';
                    } else {
                        container.innerHTML = list.map(item => `
                            <div class="jurnal-item" onclick="GuruApp.viewJurnal(${item.id})">
                                <div class="jurnal-item-header">
                                    <div class="jurnal-item-mapel">${item.jenis_jurnal === 'wali_kelas' ? 'Jurnal Wali Kelas' : (item.jenis_jurnal === 'guru_wali' ? 'Jurnal Guru Wali' : (item.jenis_jurnal === 'waka' ? 'Jurnal Waka' : 'Jurnal Kegiatan'))}</div>
                                    <span class="badge ${item.jenis_jurnal === 'wali_kelas' ? 'badge-warning' : (item.jenis_jurnal === 'guru_wali' ? 'badge-success' : (item.jenis_jurnal === 'waka' ? 'badge-primary' : 'badge-info'))}">${item.jenis_jurnal === 'wali_kelas' ? 'Wali Kelas' : (item.jenis_jurnal === 'guru_wali' ? 'Guru Wali' : (item.jenis_jurnal === 'waka' ? 'Waka' : 'Non-KBM'))}</span>
                                </div>
                                <div class="jurnal-item-tp" style="margin-top:6px; font-size:0.85rem; color:var(--text-primary); line-height:1.5;">${escapeHtml(item.catatan || '-')}</div>
                                <div class="jurnal-item-footer" style="margin-top:10px;">
                                    <div class="jurnal-item-date">${formatTanggal(item.tanggal)}</div>
                                    <div class="jurnal-item-actions">
                                        <button onclick="event.stopPropagation(); GuruApp.editJurnal(${item.id})" title="Edit">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                        </button>
                                        <button class="danger" onclick="event.stopPropagation(); GuruApp.deleteJurnal(${item.id})" title="Hapus">
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        `).join('');
                    }
                }
            } catch(e) {
                container.innerHTML = '<div class="text-center text-danger text-sm py-3">Gagal memuat catatan kegiatan.</div>';
            }
        },

        async saveDirectKegiatan(jenis = 'non_kbm') {
            const btn = $('#directKegiatanSaveBtn');
            const textarea = $('#directKegiatanCatatan');
            const catatan = textarea?.value?.trim() || '';

            if (!catatan) {
                Toast.show('Catatan kegiatan wajib diisi.', 'warning');
                if (textarea) textarea.focus();
                return;
            }

            if (btn) btn.classList.add('loading');

            try {
                const res = await API.post('api/jurnal.php?action=create', {
                    jenis_jurnal: jenis,
                    tanggal: getTanggalIni(),
                    catatan: catatan
                });

                if (res.success) {
                    Toast.show(res.message || 'Jurnal kegiatan berhasil disimpan!', 'success');
                    if (textarea) textarea.value = '';
                    this.loadDirectTodayKegiatan(jenis);
                } else {
                    Toast.show(res.message || 'Gagal menyimpan.', 'error');
                }
            } catch(e) {
                Toast.show('Tidak dapat terhubung ke server.', 'error');
            } finally {
                if (btn) btn.classList.remove('loading');
            }
        },

        // --- KEGIATAN / WALI KELAS MODAL FORM ---
        async openKegiatanModal(jenis = 'non_kbm', existingId = null) {
            let existing = null;
            if (existingId) {
                try {
                    const res = await API.get(`api/jurnal.php?action=get&id=${existingId}`);
                    if (res.success) existing = res.data;
                } catch(e) {}
            }

            const tanggal = getTanggalIni();
            const isWali = jenis === 'wali_kelas';
            const isGuruWali = jenis === 'guru_wali';
            const isWaka = jenis === 'waka';
            
            let title = 'Isi Jurnal Kegiatan';
            let placeholder = 'Tuliskan uraian kegiatan harian kerja Anda hari ini...';
            
            if (isWali) {
                title = existing ? 'Edit Jurnal Wali Kelas' : 'Isi Jurnal Wali Kelas';
                placeholder = 'Tuliskan catatan pembinaan kelas, koordinasi absensi, atau kejadian di kelas hari ini...';
            } else if (isGuruWali) {
                title = existing ? 'Edit Jurnal Guru Wali' : 'Isi Jurnal Guru Wali';
                placeholder = 'Tuliskan catatan pembinaan siswa perwalian atau penyelesaian masalah akademik siswa...';
            } else if (isWaka) {
                title = existing ? 'Edit Jurnal Waka' : 'Isi Jurnal Waka';
                placeholder = 'Tuliskan catatan kegiatan Wakil Kepala Sekolah hari ini (koordinasi, program, dll)...';
            } else if (existing) {
                title = 'Edit Jurnal Kegiatan';
            }

            let anakWaliList = [];
            let initialStudent = null;
            if (isGuruWali) {
                try {
                    const resS = await API.get('api/jurnal.php?action=guru_wali_students');
                    if (resS && resS.success && Array.isArray(resS.data)) {
                        anakWaliList = resS.data;
                    }
                } catch(e) {}

                if (existing && existing.student_id) {
                    initialStudent = anakWaliList.find(s => s.id == existing.student_id) || null;
                }
            }

            const overlay = document.createElement('div');
            overlay.className = 'guru-modal-overlay';
            overlay.id = 'kegiatanModal';
            overlay.innerHTML = `
                <div class="guru-modal" style="max-width:540px;">
                    <div class="guru-modal-header">
                        <h3>${title}</h3>
                        <button class="guru-modal-close" onclick="GuruApp.closeModal('kegiatanModal')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div class="guru-modal-body">
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            <span>Tanggal: <strong>${formatTanggal(tanggal)}</strong></span>
                        </div>
                        ${isWali && Auth.user?.wali_kelas ? `
                            <div class="form-info-row">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                                <span>Wali Kelas: <strong>${escapeHtml(Auth.user.wali_kelas.nama_kelas)}</strong></span>
                            </div>
                        ` : ''}
                        ${isWaka && Auth.user?.jabatan_waka ? `
                            <div class="form-info-row">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>
                                <span>Jabatan: <strong>${escapeHtml(Auth.user.jabatan_waka)}</strong></span>
                            </div>
                        ` : ''}

                        ${isGuruWali ? `
                            <!-- Android Material 3 Searchable Select -->
                            <div class="m3-select-wrapper" id="m3StudentSelectWrapper">
                                <div class="m3-select-label-row">
                                    <label class="m3-select-label">
                                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2">
                                            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                                            <circle cx="9" cy="7" r="4"></circle>
                                            <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                                            <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                                        </svg>
                                        Siswa Bimbingan Perwalian
                                    </label>
                                    <span class="m3-select-badge">${anakWaliList.length} Anak Wali</span>
                                </div>

                                <input type="hidden" id="kegiatanStudentId" value="${initialStudent ? initialStudent.id : ''}">

                                <div class="m3-select-trigger" id="m3SelectTrigger" tabindex="0" role="combobox" aria-haspopup="listbox" aria-expanded="false">
                                    <div class="m3-select-content">
                                        <div class="m3-avatar ${initialStudent ? '' : 'group'}" id="m3TriggerAvatar">
                                            ${initialStudent ? (initialStudent.nama ? initialStudent.nama.charAt(0).toUpperCase() : 'S') : '👥'}
                                        </div>
                                        <div class="m3-select-text">
                                            <span class="m3-select-hint">Sasaran Bimbingan</span>
                                            <span class="m3-select-title" id="m3TriggerTitle">
                                                ${initialStudent ? escapeHtml(initialStudent.nama) : 'Semua Siswa Perwalian'}
                                            </span>
                                            <div class="m3-select-subtitle" id="m3TriggerSubtitle">
                                                ${initialStudent ? `
                                                    <span class="m3-chip-sm">Kelas ${escapeHtml(initialStudent.kelas)}</span>
                                                    <span>NIS: ${escapeHtml(initialStudent.nis)}</span>
                                                ` : `
                                                    <span>Bimbingan Umum (${anakWaliList.length} Siswa)</span>
                                                `}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="m3-select-chevron">
                                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5">
                                            <polyline points="6 9 12 15 18 9"></polyline>
                                        </svg>
                                    </div>
                                </div>

                                <div class="m3-dropdown-menu" id="m3DropdownMenu" role="listbox">
                                    <div class="m3-search-bar">
                                        <span class="m3-search-icon">
                                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2">
                                                <circle cx="11" cy="11" r="8"></circle>
                                                <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                                            </svg>
                                        </span>
                                        <input type="text" id="m3StudentSearchInput" class="m3-search-input" placeholder="Cari nama, kelas, atau NIS..." autocomplete="off">
                                        <button type="button" class="m3-search-clear" id="m3SearchClearBtn" title="Hapus">×</button>
                                    </div>

                                    <div class="m3-options-list" id="m3StudentOptionsList">
                                        <div class="m3-option-item ${!initialStudent ? 'selected' : ''}" data-id="" data-nama="Semua Siswa Perwalian" data-kelas="" data-nis="" data-search="semua bimbingan umum perwalian">
                                            <div class="m3-option-item-left">
                                                <div class="m3-option-avatar" style="background:#dcfce7; color:#15803d;">👥</div>
                                                <div class="m3-option-details">
                                                    <div class="m3-option-name">Semua Siswa Perwalian</div>
                                                    <div class="m3-option-meta">Bimbingan Umum (Semua Anak Wali)</div>
                                                </div>
                                            </div>
                                            <div class="m3-check-icon">
                                                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#16a34a" stroke-width="3">
                                                    <polyline points="20 6 9 17 4 12"></polyline>
                                                </svg>
                                            </div>
                                        </div>

                                        ${anakWaliList.map(s => {
                                            const isSelected = initialStudent && initialStudent.id == s.id;
                                            const initial = s.nama ? s.nama.charAt(0).toUpperCase() : 'S';
                                            return `
                                                <div class="m3-option-item ${isSelected ? 'selected' : ''}" data-id="${s.id}" data-nama="${escapeHtml(s.nama)}" data-kelas="${escapeHtml(s.kelas)}" data-nis="${escapeHtml(s.nis)}" data-search="${escapeHtml((s.nama + ' ' + s.kelas + ' ' + s.nis).toLowerCase())}">
                                                    <div class="m3-option-item-left">
                                                        <div class="m3-option-avatar">${initial}</div>
                                                        <div class="m3-option-details">
                                                            <div class="m3-option-name">${escapeHtml(s.nama)}</div>
                                                            <div class="m3-option-meta">
                                                                <span class="m3-chip-sm">Kelas ${escapeHtml(s.kelas)}</span>
                                                                <span>NIS: ${escapeHtml(s.nis)}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div class="m3-check-icon">
                                                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#16a34a" stroke-width="3">
                                                            <polyline points="20 6 9 17 4 12"></polyline>
                                                        </svg>
                                                    </div>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>

                                    <div class="m3-empty-results" id="m3EmptyResults" style="display:none;">
                                        Tidak ada siswa yang sesuai pencarian
                                    </div>
                                </div>

                                <div class="m3-select-helper">
                                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#16a34a" stroke-width="2.5" style="margin-top:2px; flex-shrink:0;">
                                        <circle cx="12" cy="12" r="10"></circle>
                                        <line x1="12" y1="16" x2="12" y2="12"></line>
                                        <line x1="12" y1="8" x2="12.01" y2="8"></line>
                                    </svg>
                                    <span>Catatan dan foto otomatis tampil di <strong>Portal Siswa</strong> perwalian yang dipilih.</span>
                                </div>
                            </div>
                        ` : ''}

                        <div class="form-group mt-2">
                            <label class="form-label">Catatan Kegiatan</label>
                            <textarea class="form-textarea" id="kegiatanCatatanText" placeholder="${placeholder}" style="min-height:110px;">${escapeHtml(existing?.catatan || '')}</textarea>
                        </div>

                        ${isGuruWali ? `
                            <!-- Webcam Section for Guru Wali -->
                            <div class="form-group mt-3" style="border-top:1.5px dashed #e2e8f0; padding-top:14px;">
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                                    <label class="form-label" style="margin:0; font-weight:700; color:var(--text-primary); display:flex; align-items:center; gap:6px;">
                                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#16a34a" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                                        Foto Dokumentasi (Kamera Web Langsung)
                                    </label>
                                    <span id="webcamPhotoCounter" style="font-size:0.75rem; font-weight:700; color:#16a34a; background:#dcfce7; padding:2px 8px; border-radius:12px;">0/3 Foto</span>
                                </div>
                                
                                <div style="background:#f8fafc; border:1.5px solid #e2e8f0; border-radius:14px; padding:12px;">
                                    <!-- Live video stream viewport -->
                                    <div id="webcamVideoWrap" style="position:relative; width:100%; border-radius:10px; overflow:hidden; background:#0f172a; margin-bottom:10px;">
                                        <video id="webcamVideo" autoplay playsinline muted style="width:100%; height:200px; object-fit:cover; display:block;"></video>
                                        <div style="position:absolute; top:8px; left:8px; background:rgba(0,0,0,0.65); color:white; font-size:0.7rem; font-weight:600; padding:2px 8px; border-radius:10px; backdrop-filter:blur(2px);" id="webcamModeLabel">
                                            📷 Kamera Depan
                                        </div>
                                        <div style="position:absolute; bottom:8px; left:8px; right:8px; display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                            <button type="button" class="btn btn-sm" onclick="GuruApp.toggleWebcamFacing()" style="background:rgba(255,255,255,0.9); color:#1e293b; font-weight:600; font-size:0.75rem; padding:5px 10px; border:none; border-radius:8px; display:flex; align-items:center; gap:5px; backdrop-filter:blur(4px); box-shadow:0 1px 4px rgba(0,0,0,0.2);">
                                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><polyline points="23 20 23 14 17 14"/><path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"/></svg>
                                                Ganti Kamera (Depan/Belakang)
                                            </button>
                                            <button type="button" class="btn btn-sm btn-primary" id="btnCaptureWebcam" onclick="GuruApp.captureWebcamSnapshot()" style="font-size:0.75rem; padding:5px 12px; font-weight:700; background:#16a34a; border-color:#16a34a; display:flex; align-items:center; gap:5px; box-shadow:0 2px 6px rgba(22,163,74,0.4);">
                                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
                                                Ambil Foto
                                            </button>
                                        </div>
                                    </div>

                                    <div style="font-size:0.72rem; color:#64748b; line-height:1.4; margin-bottom:8px;">
                                        💡 <em>Input foto diambil dari <strong>kamera web</strong> (bisa ganti kamera depan/belakang, maksimal 3 foto). Setiap foto otomatis dikonversi &amp; dikompresi menjadi &le; 500 KB.</em>
                                    </div>

                                    <!-- Captured photos gallery -->
                                    <div id="webcamGalleryStrip">
                                        <div style="font-size:0.75rem; color:#94a3b8; font-style:italic;">Belum ada foto yang diambil (Maks 3 foto).</div>
                                    </div>
                                </div>
                            </div>
                        ` : ''}
                        <div class="guru-modal-error" id="kegiatanModalError" role="alert"></div>
                    </div>
                    <div class="guru-modal-footer">
                        <button class="btn btn-ghost" onclick="GuruApp.closeModal('kegiatanModal')">Batal</button>
                        <button class="btn btn-primary" id="kegiatanSaveBtn" onclick="GuruApp.saveKegiatanJurnal('${jenis}', ${existing ? existing.id : 0})">
                            <span class="btn-label">${existing ? 'Perbarui' : 'Simpan'}</span>
                        </button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) GuruApp.closeModal('kegiatanModal');
            });

            if (isGuruWali) {
                // Interactive Material 3 Select Bindings
                const wrapper = $('#m3StudentSelectWrapper');
                const trigger = $('#m3SelectTrigger');
                const searchInput = $('#m3StudentSearchInput');
                const clearBtn = $('#m3SearchClearBtn');
                const hiddenInput = $('#kegiatanStudentId');
                const avatarEl = $('#m3TriggerAvatar');
                const titleEl = $('#m3TriggerTitle');
                const subtitleEl = $('#m3TriggerSubtitle');
                const optionsList = $('#m3StudentOptionsList');
                const emptyEl = $('#m3EmptyResults');

                if (wrapper && trigger) {
                    trigger.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const isOpen = wrapper.classList.toggle('open');
                        trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
                        if (isOpen && searchInput) {
                            setTimeout(() => searchInput.focus(), 80);
                        }
                    });

                    // Search input live-filtering
                    if (searchInput && optionsList) {
                        searchInput.addEventListener('input', (e) => {
                            const q = e.target.value.toLowerCase().trim();
                            if (clearBtn) {
                                clearBtn.classList.toggle('visible', q.length > 0);
                            }
                            let matchCount = 0;
                            const items = optionsList.querySelectorAll('.m3-option-item');
                            items.forEach(item => {
                                const searchStr = (item.getAttribute('data-search') || '').toLowerCase();
                                const isMatch = searchStr.includes(q);
                                item.style.display = isMatch ? 'flex' : 'none';
                                if (isMatch) matchCount++;
                            });
                            if (emptyEl) {
                                emptyEl.style.display = matchCount === 0 ? 'block' : 'none';
                            }
                        });
                    }

                    // Clear search button
                    if (clearBtn && searchInput) {
                        clearBtn.addEventListener('click', (e) => {
                            e.stopPropagation();
                            searchInput.value = '';
                            searchInput.dispatchEvent(new Event('input'));
                            searchInput.focus();
                        });
                    }

                    // Selecting an option
                    if (optionsList) {
                        optionsList.addEventListener('click', (e) => {
                            const item = e.target.closest('.m3-option-item');
                            if (!item) return;
                            e.stopPropagation();

                            const id = item.getAttribute('data-id') || '';
                            const nama = item.getAttribute('data-nama') || '';
                            const kelas = item.getAttribute('data-kelas') || '';
                            const nis = item.getAttribute('data-nis') || '';

                            if (hiddenInput) hiddenInput.value = id;

                            optionsList.querySelectorAll('.m3-option-item').forEach(el => el.classList.remove('selected'));
                            item.classList.add('selected');

                            if (id) {
                                if (avatarEl) {
                                    avatarEl.className = 'm3-avatar';
                                    avatarEl.textContent = nama ? nama.charAt(0).toUpperCase() : 'S';
                                }
                                if (titleEl) titleEl.textContent = nama;
                                if (subtitleEl) {
                                    subtitleEl.innerHTML = `<span class="m3-chip-sm">Kelas ${escapeHtml(kelas)}</span> <span>NIS: ${escapeHtml(nis)}</span>`;
                                }
                            } else {
                                if (avatarEl) {
                                    avatarEl.className = 'm3-avatar group';
                                    avatarEl.textContent = '👥';
                                }
                                if (titleEl) titleEl.textContent = 'Semua Siswa Perwalian';
                                if (subtitleEl) {
                                    subtitleEl.innerHTML = `<span>Bimbingan Umum (${anakWaliList.length} Siswa)</span>`;
                                }
                            }

                            wrapper.classList.remove('open');
                            trigger.setAttribute('aria-expanded', 'false');
                        });
                    }

                    // Close dropdown when clicking outside
                    overlay.addEventListener('click', (e) => {
                        if (!wrapper.contains(e.target)) {
                            wrapper.classList.remove('open');
                            trigger.setAttribute('aria-expanded', 'false');
                        }
                    });
                }

                let existingPhotos = [];
                if (existing?.foto_kegiatan) {
                    try {
                        const parsed = JSON.parse(existing.foto_kegiatan);
                        existingPhotos = Array.isArray(parsed) ? parsed : [existing.foto_kegiatan];
                    } catch(e) {
                        existingPhotos = [existing.foto_kegiatan];
                    }
                }
                setTimeout(() => {
                    Pages.initWebcamSection(existingPhotos);
                }, 60);
            }
        },

        async saveKegiatanJurnal(jenis = 'non_kbm', existingId = 0) {
            const btn = $('#kegiatanSaveBtn');
            const textarea = $('#kegiatanCatatanText');
            const catatan = textarea?.value?.trim() || '';

            const errBox = $('#kegiatanModalError');
            const setModalErr = (msg) => {
                if (!errBox) return;
                if (msg) {
                    errBox.textContent = msg;
                    errBox.classList.add('show');
                    errBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                } else {
                    errBox.textContent = '';
                    errBox.classList.remove('show');
                }
            };
            setModalErr('');

            if (!catatan) {
                setModalErr('Catatan kegiatan wajib diisi.');
                Toast.show('Catatan kegiatan wajib diisi.', 'warning');
                if (textarea) textarea.focus();
                return;
            }

            if (btn) btn.classList.add('loading');

            const payload = {
                jenis_jurnal: jenis,
                tanggal: getTanggalIni(),
                catatan: catatan
            };
            if (existingId > 0) payload.id = existingId;

            if (jenis === 'guru_wali') {
                const studentSel = $('#kegiatanStudentId');
                if (studentSel && studentSel.value) {
                    payload.student_id = parseInt(studentSel.value, 10);
                } else {
                    payload.student_id = null;
                }
            }

            if (jenis === 'guru_wali' || Pages._capturedPhotos.length > 0) {
                payload.foto_kegiatan = Pages._capturedPhotos.map(p => p.dataUrl || p);
            }

            try {
                const action = existingId > 0 ? 'update' : 'create';
                const res = await API.post(`api/jurnal.php?action=${action}`, payload);

                if (res.success) {
                    Toast.show(res.message || 'Jurnal kegiatan berhasil disimpan!', 'success');
                    Pages.stopWebcam();
                    GuruApp.closeModal('kegiatanModal');
                    if (Router.currentPage === 'home') Pages.renderHome();
                    else if (Router.currentPage === 'jurnal') Pages.renderJurnal();
                    else if (Router.currentPage === 'riwayat') Pages.loadRiwayat();
                    else if (Router.currentPage === 'jurnal-kelas') Pages.loadWaliJurnal();
                    else if (Router.currentPage === 'jurnal-guru-wali') Pages.loadGuruWaliJurnal();
                } else {
                    const errMsg = res.message || 'Gagal menyimpan jurnal.';
                    setModalErr(errMsg);
                    Toast.show(errMsg, 'error');
                }
            } catch(e) {
                const errMsg = (e && e.message) ? `Gagal terhubung ke server (${e.message}).` : 'Tidak dapat terhubung ke server.';
                setModalErr(errMsg);
                Toast.show(errMsg, 'error');
            } finally {
                if (btn) btn.classList.remove('loading');
            }
        },

        // --- WEBCAM CAPTURE FOR JURNAL GURU WALI ---
        _capturedPhotos: [],
        _webcamStream: null,
        _webcamFacingMode: 'user',

        async stopWebcam() {
            if (this._webcamStream) {
                try {
                    this._webcamStream.getTracks().forEach(t => {
                        try { t.stop(); } catch(e) {}
                    });
                } catch(e) {}
                this._webcamStream = null;
            }
            const videoEl = $('#webcamVideo');
            if (videoEl) {
                videoEl.srcObject = null;
            }
        },

        async startWebcamStream(facing = null) {
            if (facing) {
                this._webcamFacingMode = facing;
            }
            const mode = this._webcamFacingMode || 'user';

            await this.stopWebcam();
            // Short hardware release pause
            await new Promise(r => setTimeout(r, 120));

            const videoEl = $('#webcamVideo');
            if (!videoEl) return;

            const label = $('#webcamModeLabel');
            if (label) {
                label.textContent = (mode === 'environment') ? '🔄 Kamera Belakang' : '📷 Kamera Depan';
            }

            try {
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    throw new Error('Kamera web tidak didukung pada browser ini atau browser belum memberi izin.');
                }

                let stream = null;
                const attempts = [
                    { audio: false, video: { facingMode: { exact: mode }, width: { ideal: 1280 }, height: { ideal: 720 } } },
                    { audio: false, video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } } },
                    { audio: false, video: { facingMode: mode } },
                    { audio: false, video: true }
                ];

                for (const c of attempts) {
                    try {
                        stream = await navigator.mediaDevices.getUserMedia(c);
                        if (stream) break;
                    } catch(err) {}
                }

                if (!stream) {
                    throw new Error('Tidak dapat mengaktifkan kamera web.');
                }

                this._webcamStream = stream;
                videoEl.srcObject = stream;
                try {
                    await videoEl.play();
                } catch(e) {}

                const captureBtn = $('#btnCaptureWebcam');
                if (captureBtn) {
                    captureBtn.disabled = this._capturedPhotos.length >= 3;
                }
            } catch(e) {
                Toast.show(e.message || 'Gagal mengakses kamera web. Pastikan izin kamera telah diizinkan.', 'error');
            }
        },

        toggleWebcamFacing() {
            this._webcamFacingMode = (this._webcamFacingMode === 'user') ? 'environment' : 'user';
            this.startWebcamStream(this._webcamFacingMode);
        },

        captureWebcamSnapshot() {
            if (this._capturedPhotos.length >= 3) {
                Toast.show('Maksimal 3 foto dokumentasi kegiatan.', 'warning');
                return;
            }

            const videoEl = $('#webcamVideo');
            if (!videoEl) {
                Toast.show('Elemen kamera tidak ditemukan.', 'warning');
                return;
            }

            const width = videoEl.videoWidth || videoEl.clientWidth || 640;
            const height = videoEl.videoHeight || videoEl.clientHeight || 480;
            if (!width || !height) {
                Toast.show('Kamera sedang dimuat, silakan tunggu sebentar...', 'warning');
                return;
            }

            const canvas = document.createElement('canvas');
            let w = width;
            let h = height;

            // Downscale maximum dimension to 1280px for optimal speed & quality
            const maxDim = 1280;
            if (w > maxDim || h > maxDim) {
                if (w > h) {
                    h = Math.round((h * maxDim) / w);
                    w = maxDim;
                } else {
                    w = Math.round((w * maxDim) / h);
                    h = maxDim;
                }
            }

            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            try {
                ctx.drawImage(videoEl, 0, 0, w, h);
            } catch(drawErr) {
                Toast.show('Gagal mengambil gambar dari kamera.', 'error');
                return;
            }

            // Compress to <= 500 KB JPEG
            let quality = 0.85;
            let dataUrl = canvas.toDataURL('image/jpeg', quality);
            let sizeKB = Math.round((dataUrl.length * 0.75) / 1024);

            while (sizeKB > 500 && quality > 0.15) {
                quality -= 0.12;
                dataUrl = canvas.toDataURL('image/jpeg', quality);
                sizeKB = Math.round((dataUrl.length * 0.75) / 1024);
            }

            this._capturedPhotos.push({
                dataUrl: dataUrl,
                sizeKB: sizeKB,
                isNew: true
            });

            this.renderWebcamGallery();
            Toast.show(`Foto berhasil diambil (${sizeKB} KB)`, 'success');
        },

        removeWebcamPhoto(idx) {
            this._capturedPhotos.splice(idx, 1);
            this.renderWebcamGallery();
        },

        renderWebcamGallery() {
            const counter = $('#webcamPhotoCounter');
            if (counter) {
                counter.textContent = `${this._capturedPhotos.length}/3 Foto`;
                counter.style.background = this._capturedPhotos.length >= 3 ? '#fee2e2' : '#dcfce7';
                counter.style.color = this._capturedPhotos.length >= 3 ? '#b91c1c' : '#16a34a';
            }

            const captureBtn = $('#btnCaptureWebcam');
            if (captureBtn) {
                captureBtn.disabled = this._capturedPhotos.length >= 3;
                if (this._capturedPhotos.length >= 3) {
                    captureBtn.style.opacity = '0.5';
                    captureBtn.style.cursor = 'not-allowed';
                } else {
                    captureBtn.style.opacity = '1';
                    captureBtn.style.cursor = 'pointer';
                }
            }

            const container = $('#webcamGalleryStrip');
            if (!container) return;

            if (this._capturedPhotos.length === 0) {
                container.innerHTML = '<div style="font-size:0.75rem; color:#94a3b8; font-style:italic;">Belum ada foto yang diambil (Maks 3 foto).</div>';
                return;
            }

            container.innerHTML = `
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    ${this._capturedPhotos.map((p, idx) => {
                        const src = typeof p === 'string' ? (p.startsWith('http') || p.startsWith('data:') ? p : ('../' + p.replace(/^\/+/, ''))) : p.dataUrl;
                        const sizeLabel = p.sizeKB ? `${p.sizeKB} KB` : '';
                        return `
                            <div style="position:relative; width:80px; height:80px; border-radius:8px; overflow:hidden; border:1.5px solid #cbd5e1; background:#0f172a; box-shadow:0 1px 4px rgba(0,0,0,0.1);">
                                <img src="${src}" style="width:100%; height:100%; object-fit:cover; cursor:pointer;" onclick="GuruApp.showImageLightbox('${src}')" alt="Foto">
                                ${sizeLabel ? `<span style="position:absolute; bottom:2px; left:2px; background:rgba(0,0,0,0.7); color:#fff; font-size:9px; padding:1px 4px; border-radius:4px; font-weight:600;">${sizeLabel}</span>` : ''}
                                <button type="button" onclick="GuruApp.removeWebcamPhoto(${idx})" style="position:absolute; top:2px; right:2px; background:#ef4444; color:white; border:none; border-radius:50%; width:20px; height:20px; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:12px; font-weight:bold; line-height:1; box-shadow:0 1px 3px rgba(0,0,0,0.3);">×</button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        },

        initWebcamSection(existingPhotos = []) {
            this._capturedPhotos = Array.isArray(existingPhotos) ? existingPhotos.map(p => (typeof p === 'string' ? { dataUrl: p } : p)) : [];
            this._webcamFacingMode = 'user';
            this.renderWebcamGallery();
            setTimeout(() => {
                this.startWebcamStream('user');
            }, 80);
        },

        showImageLightbox(src) {
            const old = document.getElementById('imageLightboxModal');
            if (old) old.remove();

            const modal = document.createElement('div');
            modal.id = 'imageLightboxModal';
            modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;cursor:zoom-out;animation:fadeIn 0.2s ease;';
            modal.innerHTML = `
                <div style="position:relative;max-width:92vw;max-height:92vh;display:flex;align-items:center;justify-content:center;" onclick="event.stopPropagation()">
                    <img src="${src}" style="max-width:100%;max-height:88vh;object-fit:contain;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,0.5);" alt="Preview">
                    <button type="button" onclick="document.getElementById('imageLightboxModal').remove()" style="position:absolute;top:-14px;right:-14px;background:#ef4444;color:white;border:none;border-radius:50%;width:32px;height:32px;font-size:16px;font-weight:bold;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.4);">✕</button>
                </div>
            `;
            modal.addEventListener('click', () => modal.remove());
            document.body.appendChild(modal);
        },

        async loadJurnalSchedule() {
            const tanggal = $('#jurnalDate')?.value || getTanggalIni();
            const container = $('#jurnalScheduleList');
            if (!container) return;

            // Determine the day of the week from the selected date
            const d = new Date(tanggal + 'T00:00:00');
            const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            const hari = dayNames[d.getDay()];

            container.innerHTML = `
                <div class="skeleton skeleton-card"></div>
                <div class="skeleton skeleton-card"></div>
            `;

            try {
                const res = await API.get(`api/jadwal.php?action=today&hari=${hari}&tanggal=${tanggal}`);
                if (res.success) {
                    this.renderScheduleSlots(container, res.data.jadwal || [], true);
                }
            } catch(e) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-title">Gagal Memuat</div>
                        <div class="empty-state-desc">Tidak dapat memuat jadwal.</div>
                    </div>
                `;
            }
        },

        // --- JURNAL FORM MODAL (KBM) ---
        async openJurnalForm(jadwalData, existingJurnalId = null) {
            let existing = null;

            // If editing, fetch existing data
            if (existingJurnalId) {
                try {
                    const res = await API.get(`api/jurnal.php?action=get&id=${existingJurnalId}`);
                    if (res.success) existing = res.data;
                } catch(e) {}
            }

            const tanggal = $('#jurnalDate')?.value || getTanggalIni();

            const overlay = document.createElement('div');
            overlay.className = 'guru-modal-overlay';
            overlay.id = 'jurnalModal';
            overlay.innerHTML = `
                <div class="guru-modal">
                    <div class="guru-modal-header">
                        <h3>${existing ? 'Edit Jurnal' : 'Isi Jurnal'}</h3>
                        <button class="guru-modal-close" onclick="GuruApp.closeModal('jurnalModal')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div class="guru-modal-body">
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            <span><strong>${formatTanggal(tanggal)}</strong></span>
                        </div>
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                            <span><strong>${escapeHtml(jadwalData.nama_mapel)}</strong> — ${escapeHtml(jadwalData.nama_kelas)} — Jam ke-${jadwalData.jam_ke}</span>
                        </div>

                        <div class="form-group mt-2">
                            <label class="form-label">Tujuan Pembelajaran</label>
                            <textarea class="form-textarea" id="jurnalTP" placeholder="Tuliskan tujuan pembelajaran...">${escapeHtml(existing?.tujuan_pembelajaran || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Indikator TP</label>
                            <textarea class="form-textarea" id="jurnalIPTP" placeholder="Tuliskan indikator tujuan pembelajaran..." style="min-height:80px;">${escapeHtml(existing?.indikator_tp || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label class="form-label">Catatan</label>
                            <textarea class="form-textarea" id="jurnalCatatan" placeholder="Catatan tambahan (opsional)..." style="min-height:70px;">${escapeHtml(existing?.catatan || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label class="form-label" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                                <span>Absensi Siswa</span>
                                <span class="text-xs text-muted" id="absentSummary" style="font-weight:700;">Semua Siswa Hadir</span>
                            </label>
                            <div class="student-abs-list" id="jurnalAbsensiSiswa">
                                <div class="skeleton skeleton-card" style="height:50px; margin-bottom:8px;"></div>
                                <div class="skeleton skeleton-card" style="height:50px; margin-bottom:8px;"></div>
                                <div class="skeleton skeleton-card" style="height:50px; margin-bottom:8px;"></div>
                            </div>
                        </div>
                        <div class="guru-modal-error" id="jurnalModalError" role="alert"></div>
                    </div>
                    <div class="guru-modal-footer">
                        <button class="btn btn-ghost" onclick="GuruApp.closeModal('jurnalModal')">Batal</button>
                        <button class="btn btn-primary" id="jurnalSaveBtn" onclick="GuruApp.saveJurnal(${existing ? existing.id : 0}, ${jadwalData.kelas_id}, ${jadwalData.mapel_id}, '${jadwalData.jam_ke}', '${tanggal}')">
                            <span class="btn-label">${existing ? 'Perbarui' : 'Simpan'}</span>
                        </button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            // Fetch students list
            try {
                const res = await API.get(`api/jurnal.php?action=students&kelas_id=${jadwalData.kelas_id}&tanggal=${encodeURIComponent(tanggal)}`);
                const listContainer = $('#jurnalAbsensiSiswa');
                if (res.success && listContainer) {
                    const students = res.data || [];
                    if (students.length === 0) {
                        listContainer.innerHTML = '<div class="text-center text-muted text-sm py-3">Tidak ada data siswa di kelas ini.</div>';
                    } else {
                        // Map existing absensi if editing
                        const existingAbsMap = {};
                        if (existing && existing.absensi) {
                            existing.absensi.forEach(a => {
                                existingAbsMap[a.student_id] = a.status;
                            });
                        }

                        listContainer.innerHTML = students.map(s => {
                            const curStatus = existingAbsMap[s.id] || s.default_status || 'H';
                            const activeClass = curStatus !== 'H' ? 'has-absent' : '';
                            return `
                                <div class="student-abs-row ${activeClass}" data-student-id="${s.id}" id="studRow_${s.id}">
                                    <div class="student-abs-info">
                                        <div class="student-abs-name">${escapeHtml(s.nama)}</div>
                                        <div class="student-abs-nis">NIS: ${escapeHtml(s.nis || '-')}</div>
                                    </div>
                                    <div class="abs-pills" data-student-id="${s.id}">
                                        <span class="abs-pill ${curStatus === 'H' ? 'active' : ''}" data-status="H">H</span>
                                        <span class="abs-pill ${curStatus === 'S' ? 'active' : ''}" data-status="S">S</span>
                                        <span class="abs-pill ${curStatus === 'I' ? 'active' : ''}" data-status="I">I</span>
                                        <span class="abs-pill ${curStatus === 'A' ? 'active' : ''}" data-status="A">A</span>
                                    </div>
                                </div>
                            `;
                        }).join('');

                        // Bind pill clicks
                        listContainer.querySelectorAll('.abs-pill').forEach(pill => {
                            pill.addEventListener('click', function() {
                                const parent = this.parentElement;
                                const studentId = parent.dataset.studentId;
                                const status = this.dataset.status;
                                
                                parent.querySelectorAll('.abs-pill').forEach(p => p.classList.remove('active'));
                                this.classList.add('active');
                                
                                const row = $(`#studRow_${studentId}`);
                                if (row) {
                                    row.classList.toggle('has-absent', status !== 'H');
                                }
                                
                                updateAbsentSummary();
                            });
                        });
                        
                        updateAbsentSummary();
                    }
                } else if (listContainer) {
                    listContainer.innerHTML = '<div class="text-center text-danger text-sm py-3">Gagal memuat siswa.</div>';
                }
            } catch(e) {
                const listContainer = $('#jurnalAbsensiSiswa');
                if (listContainer) listContainer.innerHTML = '<div class="text-center text-danger text-sm py-3">Gagal memuat siswa.</div>';
            }

            function updateAbsentSummary() {
                const rows = $$('.student-abs-row');
                let sakit = 0, izin = 0, alpa = 0;
                rows.forEach(r => {
                    const activePill = r.querySelector('.abs-pill.active');
                    if (activePill) {
                        const status = activePill.dataset.status;
                        if (status === 'S') sakit++;
                        else if (status === 'I') izin++;
                        else if (status === 'A') alpa++;
                    }
                });
                const summaryEl = $('#absentSummary');
                if (summaryEl) {
                    if (sakit === 0 && izin === 0 && alpa === 0) {
                        summaryEl.textContent = 'Semua Siswa Hadir';
                        summaryEl.style.color = '#10b981';
                    } else {
                        const parts = [];
                        if (sakit > 0) parts.push(`Sakit: ${sakit}`);
                        if (izin > 0) parts.push(`Izin: ${izin}`);
                        if (alpa > 0) parts.push(`Alpa: ${alpa}`);
                        summaryEl.textContent = parts.join(', ');
                        summaryEl.style.color = '#ef4444';
                    }
                }
            }

            // Clicking overlay closes modal
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) GuruApp.closeModal('jurnalModal');
            });
        },

        async saveJurnal(id, kelas_id, mapel_id, jam_ke, tanggal) {
            const btn = $('#jurnalSaveBtn');
            if (!btn) return;
            const errBox = $('#jurnalModalError');
            const setModalErr = (msg) => {
                if (!errBox) return;
                if (msg) {
                    errBox.textContent = msg;
                    errBox.classList.add('show');
                    errBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                } else {
                    errBox.textContent = '';
                    errBox.classList.remove('show');
                }
            };
            setModalErr('');
            btn.classList.add('loading');

            // Gather student attendance data
            const absensi = [];
            $$('.student-abs-row').forEach(row => {
                const studentId = parseInt(row.dataset.studentId);
                const activePill = row.querySelector('.abs-pill.active');
                if (studentId && activePill) {
                    absensi.push({
                        student_id: studentId,
                        status: activePill.dataset.status
                    });
                }
            });

            const payload = {
                jenis_jurnal: 'kbm',
                kelas_id,
                mapel_id,
                jam_ke: String(jam_ke),
                tanggal,
                tujuan_pembelajaran: $('#jurnalTP')?.value || '',
                indikator_tp: $('#jurnalIPTP')?.value || '',
                catatan: $('#jurnalCatatan')?.value || '',
                absensi: absensi
            };

            if (id > 0) payload.id = id;

            try {
                const action = id > 0 ? 'update' : 'create';
                const res = await API.post(`api/jurnal.php?action=${action}`, payload);

                if (res.success) {
                    Toast.show(res.message || 'Jurnal berhasil disimpan!', 'success');
                    GuruApp.closeModal('jurnalModal');
                    // Refresh current page
                    if (Router.currentPage === 'home') Pages.renderHome();
                    else if (Router.currentPage === 'jurnal') Pages.loadJurnalSchedule();
                    else if (Router.currentPage === 'riwayat') Pages.loadRiwayat();
                    else if (Router.currentPage === 'jurnal-kelas') Pages.loadWaliJurnal();
                    else if (Router.currentPage === 'jurnal-guru-wali') Pages.loadGuruWaliJurnal();
                } else {
                    const errMsg = res.message || 'Gagal menyimpan jurnal.';
                    setModalErr(errMsg);
                    Toast.show(errMsg, 'error');
                }
            } catch(e) {
                const errMsg = (e && e.message) ? `Tidak dapat terhubung ke server (${e.message}).` : 'Tidak dapat terhubung ke server.';
                setModalErr(errMsg);
                Toast.show(errMsg, 'error');
            } finally {
                btn.classList.remove('loading');
            }
        },

        // --- RIWAYAT ---
        async renderRiwayat() {
            const content = $('#appContent');
            const tanggalIni = getTanggalIni();

            // Get first day of current month
            const d = new Date();
            const firstDay = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';

            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Riwayat Jurnal</h2>
                                    <div class="subpage-hero-sub">Catatan mengajar &amp; kegiatan harian</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="smooth-card" style="padding:10px 12px; margin-bottom:14px;">
                        <div class="date-picker-row" style="margin-bottom:0;">
                            <input type="date" id="riwayatDateFrom" value="${firstDay}">
                            <span class="text-muted text-sm">s/d</span>
                            <input type="date" id="riwayatDateTo" value="${tanggalIni}">
                            <button class="btn btn-sm btn-primary" onclick="GuruApp.loadRiwayat()" style="border-radius:10px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            </button>
                        </div>
                    </div>

                    <div id="riwayatList">
                        <div class="skeleton skeleton-card" style="border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="border-radius:18px;"></div>
                    </div>
                </div>
            `;

            this.loadRiwayat();
        },

        async loadRiwayat() {
            const from = $('#riwayatDateFrom')?.value || getTanggalIni();
            const to = $('#riwayatDateTo')?.value || getTanggalIni();
            const container = $('#riwayatList');
            if (!container) return;

            container.innerHTML = `
                <div class="skeleton skeleton-card"></div>
                <div class="skeleton skeleton-card"></div>
            `;

            try {
                const res = await API.get(`api/jurnal.php?action=list&tanggal=${from}&tanggal_akhir=${to}`);
                if (res.success) {
                    const data = res.data || [];
                    if (data.length === 0) {
                        container.innerHTML = `
                            <div class="empty-state">
                                <div class="empty-state-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
                                <div class="empty-state-title">Belum Ada Jurnal</div>
                                <div class="empty-state-desc">Tidak ada jurnal pada rentang tanggal ini.</div>
                            </div>
                        `;
                        return;
                    }

                    container.innerHTML = `
                        <p class="text-sm text-muted mb-2">${data.length} jurnal ditemukan</p>
                        ${data.map(j => {
                            let title = escapeHtml(j.nama_mapel || 'Jurnal');
                            let badgeText = `Jam ke-${escapeHtml(j.jam_ke || '-')}`;
                            let badgeClass = 'badge-primary';
                            let subtitle = `Kelas ${escapeHtml(j.nama_kelas || '')}`;
                            let snippet = j.tujuan_pembelajaran ? `<strong>TP:</strong> ${escapeHtml(j.tujuan_pembelajaran)}` : (j.catatan ? escapeHtml(j.catatan) : '');

                            if (j.jenis_jurnal === 'non_kbm') {
                                title = 'Jurnal Kegiatan Guru';
                                badgeText = 'Non-KBM';
                                badgeClass = 'badge-info';
                                subtitle = 'Tenaga Pendidik / Non-Mapel';
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            } else if (j.jenis_jurnal === 'wali_kelas') {
                                title = 'Jurnal Wali Kelas';
                                badgeText = 'Wali Kelas';
                                badgeClass = 'badge-warning';
                                subtitle = `Kelas ${escapeHtml(j.nama_kelas || '')}`;
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            } else if (j.jenis_jurnal === 'guru_wali') {
                                title = 'Jurnal Guru Wali';
                                badgeText = 'Guru Wali';
                                badgeClass = 'badge-warning';
                                subtitle = j.student_nama ? `Siswa: ${escapeHtml(j.student_nama)}` : 'Bimbingan Akademik Umum';
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            } else if (j.jenis_jurnal === 'bk') {
                                title = 'Jurnal Guru BK';
                                badgeText = 'BK';
                                badgeClass = 'badge-info';
                                subtitle = j.student_nama ? `Siswa: ${escapeHtml(j.student_nama)}` : 'Layanan Bimbingan Konseling';
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            } else if (j.jenis_jurnal === 'kepsek') {
                                title = 'Jurnal Kepala Sekolah';
                                badgeText = 'Kepsek';
                                badgeClass = 'badge-primary';
                                subtitle = 'Tugas Manajerial / Pimpinan';
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            } else if (j.jenis_jurnal === 'tendik') {
                                title = 'Jurnal Tendik';
                                badgeText = 'Tendik';
                                badgeClass = 'badge-info';
                                subtitle = 'Tenaga Kependidikan';
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            } else if (j.jenis_jurnal === 'waka') {
                                title = 'Jurnal Waka';
                                badgeText = 'Waka';
                                badgeClass = 'badge-primary';
                                subtitle = 'Tugas Tambahan Waka';
                                snippet = escapeHtml(j.catatan || 'Tidak ada catatan.');
                            }

                            return `
                                <div class="jurnal-item" onclick="GuruApp.viewJurnal(${j.id})">
                                    <div class="jurnal-item-header">
                                        <div class="jurnal-item-mapel">${title}</div>
                                        <span class="badge ${badgeClass}" style="font-size:0.7rem;">${badgeText}</span>
                                    </div>
                                    <div class="jurnal-item-kelas" style="font-size:0.75rem; color:var(--text-secondary); margin-top:-2px;">${subtitle}</div>
                                    ${snippet ? `<div class="jurnal-item-tp" style="margin-top:6px; font-size:0.8rem; color:var(--text-primary); line-height:1.4;">${snippet}</div>` : ''}
                                    <div class="jurnal-item-footer" style="margin-top:10px;">
                                        <div class="jurnal-item-date">${formatTanggal(j.tanggal)}</div>
                                        <div class="jurnal-item-actions">
                                            ${j.tanggal === getTanggalIni() ? `
                                                <button onclick="event.stopPropagation(); GuruApp.editJurnal(${j.id})" title="Edit">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                                </button>
                                                <button class="danger" onclick="event.stopPropagation(); GuruApp.deleteJurnal(${j.id})" title="Hapus">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                                </button>
                                            ` : `
                                                <span class="badge badge-success">Selesai</span>
                                            `}
                                        </div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    `;
                }
            } catch(e) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-title">Gagal Memuat</div>
                        <div class="empty-state-desc">Tidak dapat memuat riwayat jurnal.</div>
                    </div>
                `;
            }
        },

        async loadGuruWaliJurnal() {
            const container = $('#guruWaliJurnalListContainer');
            const filter = $('#guruWaliJurnalFilter')?.value || 'month';
            if (!container) return;

            container.innerHTML = '<div class="text-center text-muted text-sm py-4">Memuat data...</div>';
            
            const range = getDateRange(filter);
            const from = range.from;
            const to = range.to;

            try {
                const res = await API.get(`api/jurnal.php?action=list&tanggal=${from}&tanggal_akhir=${to}&jenis_jurnal=guru_wali`);
                if (res.success) {
                    const data = res.data || [];
                    if (data.length === 0) {
                        container.innerHTML = `
                            <div class="empty-state">
                                <div class="empty-state-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg></div>
                                <div class="empty-state-title">Belum Ada Jurnal Guru Wali</div>
                                <div class="empty-state-desc">Tidak ada jurnal pada rentang tanggal ini.</div>
                            </div>
                        `;
                        return;
                    }

                    container.innerHTML = `
                        <p class="text-sm text-muted mb-2">${data.length} jurnal ditemukan</p>
                        ${data.map(j => {
                            return `
                                <div class="jurnal-item" onclick="GuruApp.viewJurnal(${j.id})">
                                    <div class="jurnal-item-header">
                                        <div class="jurnal-item-mapel">Jurnal Guru Wali</div>
                                        <span class="badge badge-success" style="font-size:0.7rem;">Guru Wali</span>
                                    </div>
                                    ${j.student_nama ? `
                                        <div style="margin:3px 0 6px; font-size:0.75rem; color:var(--primary); font-weight:600;">
                                            🎯 Siswa: <span style="background:#eff6ff; padding:2px 6px; border-radius:4px; border:1px solid #bfdbfe;">${escapeHtml(j.student_nama)} (${escapeHtml(j.student_kelas || '')})</span>
                                        </div>
                                    ` : `
                                        <div style="margin:3px 0 6px; font-size:0.75rem; color:#64748b;">
                                            👥 Siswa: <span style="background:#f1f5f9; padding:2px 6px; border-radius:4px;">Bimbingan Umum</span>
                                        </div>
                                    `}
                                    ${j.catatan ? `<div class="jurnal-item-tp" style="margin-top:6px; font-size:0.8rem; color:var(--text-primary); line-height:1.4;">${escapeHtml(j.catatan)}</div>` : ''}
                                    <div class="jurnal-item-footer" style="margin-top:10px;">
                                        <div class="jurnal-item-date">${formatTanggal(j.tanggal)}</div>
                                        <div class="jurnal-item-actions">
                                            ${j.tanggal === getTanggalIni() ? `
                                                <button onclick="event.stopPropagation(); GuruApp.editJurnal(${j.id})" title="Edit">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                                </button>
                                                <button class="danger" onclick="event.stopPropagation(); GuruApp.deleteJurnal(${j.id})" title="Hapus">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                                </button>
                                            ` : `
                                                <span class="badge badge-success">Selesai</span>
                                            `}
                                        </div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    `;
                }
            } catch(e) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-title">Gagal Memuat</div>
                        <div class="empty-state-desc">Tidak dapat memuat riwayat jurnal.</div>
                    </div>
                `;
            }
        },

        // --- PROFIL ---
        renderProfil() {
            const content = $('#appContent');
            const user = Auth.user || {};
            const school = Auth.school || {};

            content.innerHTML = `
                <div class="page-enter">
                    <div class="profile-card">
                        <div class="profile-avatar">
                            ${user.avatar
                                ? `<img src="${BASE_URL}${user.avatar}" alt="Avatar" onerror="this.parentElement.textContent='${getInitials(user.nama_lengkap)}';">`
                                : getInitials(user.nama_lengkap)
                            }
                        </div>
                        <div class="profile-name">${escapeHtml(user.nama_lengkap || '-')}</div>
                        <div class="profile-role">Guru</div>
                    </div>

                    <div class="guru-card">
                        <div class="guru-card-body">
                            <div class="profile-info-list">
                                <div class="profile-info-item">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                    <div>
                                        <div class="info-label">Username</div>
                                        <div class="info-value">${escapeHtml(user.username || '-')}</div>
                                    </div>
                                </div>
                                <div class="profile-info-item">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
                                    <div style="min-width:0;">
                                        <div class="info-label">Email Akun Belajar</div>
                                        <div class="info-value" style="word-break:break-all;">${escapeHtml(user.email_belajar || '-')}</div>
                                    </div>
                                </div>
                                <div class="profile-info-item">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                                    <div>
                                        <div class="info-label">Sekolah</div>
                                        <div class="info-value">${escapeHtml(school.nama || '-')}</div>
                                    </div>
                                </div>
                                <div class="profile-info-item" onclick="location.hash='#/dokumen'" style="cursor:pointer;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="#7c3aed" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                                    <div style="flex:1;">
                                        <div class="info-label">Berkas Guru</div>
                                        <div class="info-value" style="color:#7c3aed; font-weight:700;">Dokumen Perangkat Ajar &rarr;</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="guru-card" style="margin-top: 15px;">
                        <div class="guru-card-body">
                            <h3 style="font-size: 1rem; margin-bottom: 15px; color: var(--text-dark); display:flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                                Keamanan Akun
                            </h3>
                            <div class="form-group">
                                <label class="form-label">Password Lama</label>
                                <input type="password" class="form-input" id="setOldPasswordGuru" placeholder="Masukkan password saat ini">
                            </div>
                            <div class="form-group">
                                <label class="form-label">Password Baru</label>
                                <input type="password" class="form-input" id="setNewPasswordGuru" placeholder="Minimal 5 karakter">
                            </div>
                            <button class="btn btn-primary btn-block" id="btnUpdatePasswordGuru" onclick="GuruApp.updatePassword()">
                                <span class="btn-label">Ubah Password</span>
                            </button>
                        </div>
                    </div>

                    <div class="guru-card" style="margin-top: 15px;">
                        <div class="guru-card-body">
                            <h3 style="font-size: 1rem; margin-bottom: 10px; color: var(--text-dark); display:flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                                Notifikasi Push Background
                            </h3>
                            <div id="guruProfilePushBody" style="font-size: 0.84rem; color: var(--text-secondary);">Memuat status notifikasi...</div>
                        </div>
                    </div>

                    <div class="logout-section">
                        <button class="btn btn-danger btn-block" onclick="GuruApp.confirmLogout()">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                            <span class="btn-label">Keluar</span>
                        </button>
                    </div>
                </div>
            `;
            setTimeout(() => window.GuruApp?.refreshPushStatusUI?.(), 10);
        },

        // --- VIEW JURNAL DETAIL ---
        async viewJurnal(id) {
            try {
                const res = await API.get(`api/jurnal.php?action=get&id=${id}`);
                if (!res.success) {
                    Toast.show(res.message || 'Jurnal tidak ditemukan.', 'error');
                    return;
                }

                const j = res.data;
                const overlay = document.createElement('div');
                overlay.className = 'guru-modal-overlay';
                overlay.id = 'viewJurnalModal';

                let headerMetaHtml = '';
                let bodyContentHtml = '';
                let modalTitle = 'Detail Jurnal Mengajar';

                if (['non_kbm', 'waka', 'kepsek', 'tendik'].includes(j.jenis_jurnal)) {
                    const metaMap = {
                        non_kbm: { modal: 'Detail Jurnal Kegiatan', label: 'Jurnal Kegiatan Guru' },
                        waka: { modal: 'Detail Jurnal Waka', label: 'Jurnal Tugas Tambahan Waka' },
                        kepsek: { modal: 'Detail Jurnal Kepala Sekolah', label: 'Jurnal Kepala Sekolah' },
                        tendik: { modal: 'Detail Jurnal Tenaga Kependidikan', label: 'Jurnal Tenaga Kependidikan' }
                    };
                    const mm = metaMap[j.jenis_jurnal] || metaMap.non_kbm;
                    modalTitle = mm.modal;
                    headerMetaHtml = `
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            <span><strong>${formatTanggal(j.tanggal)}</strong> — ${mm.label}</span>
                        </div>
                    `;
                    bodyContentHtml = `
                        <div class="form-group mt-2">
                            <label class="form-label">Catatan Kegiatan</label>
                            <div style="padding:12px 14px;background:var(--bg-light);border-radius:var(--radius-md);font-size:0.875rem;line-height:1.6;white-space:pre-wrap;">${escapeHtml(j.catatan || '-')}</div>
                        </div>
                    `;
                } else if (j.jenis_jurnal === 'wali_kelas' || j.jenis_jurnal === 'guru_wali' || j.jenis_jurnal === 'bk') {
                    const isGw = j.jenis_jurnal === 'guru_wali';
                    const isBk = j.jenis_jurnal === 'bk';
                    modalTitle = isBk ? 'Detail Jurnal Guru BK' : (isGw ? 'Detail Jurnal Guru Wali' : 'Detail Jurnal Wali Kelas');
                    const labelTitle = isBk ? 'Jurnal Guru BK' : (isGw ? 'Jurnal Guru Wali' : 'Jurnal Wali Kelas');
                    headerMetaHtml = `
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            <span><strong>${formatTanggal(j.tanggal)}</strong> — ${labelTitle}</span>
                        </div>
                        ${j.nama_kelas ? `
                            <div class="form-info-row">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                                <span>Kelas: <strong>${escapeHtml(j.nama_kelas)}</strong></span>
                            </div>
                        ` : ''}
                        ${(isGw || isBk) ? `
                            <div class="form-info-row">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                <span>Siswa: <strong>${j.student_nama ? `${escapeHtml(j.student_nama)} (Kelas ${escapeHtml(j.student_kelas || '')} - NIS: ${escapeHtml(j.student_nis || '')})` : (isBk ? 'Layanan Konseling Umum' : 'Bimbingan Umum (Semua Siswa Perwalian)')}</strong></span>
                            </div>
                        ` : ''}
                    `;
                    bodyContentHtml = `
                        <div class="form-group mt-2">
                            <label class="form-label">Catatan Kegiatan ${labelTitle}</label>
                            <div style="padding:12px 14px;background:var(--bg-light);border-radius:var(--radius-md);font-size:0.875rem;line-height:1.6;white-space:pre-wrap;">${escapeHtml(j.catatan || '-')}</div>
                        </div>
                    `;
                } else {
                    headerMetaHtml = `
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                            <span><strong>${formatTanggal(j.tanggal)}</strong> — Jam ke-${escapeHtml(j.jam_ke || '-')}</span>
                        </div>
                        <div class="form-info-row">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                            <span><strong>${escapeHtml(j.nama_mapel || '')}</strong> — ${escapeHtml(j.nama_kelas || '')}</span>
                        </div>
                    `;
                    bodyContentHtml = `
                        ${j.tujuan_pembelajaran ? `
                            <div class="form-group mt-2">
                                <label class="form-label">Tujuan Pembelajaran</label>
                                <div style="padding:10px 14px;background:var(--bg-light);border-radius:var(--radius-md);font-size:0.875rem;line-height:1.6;">${escapeHtml(j.tujuan_pembelajaran)}</div>
                            </div>
                        ` : ''}

                        ${j.indikator_tp ? `
                            <div class="form-group">
                                <label class="form-label">Indikator TP</label>
                                <div style="padding:10px 14px;background:var(--bg-light);border-radius:var(--radius-md);font-size:0.875rem;line-height:1.6;">${escapeHtml(j.indikator_tp)}</div>
                            </div>
                        ` : ''}

                        ${j.catatan ? `
                            <div class="form-group">
                                <label class="form-label">Catatan</label>
                                <div style="padding:10px 14px;background:var(--bg-light);border-radius:var(--radius-md);font-size:0.875rem;line-height:1.6;">${escapeHtml(j.catatan)}</div>
                            </div>
                        ` : ''}

                        ${j.siswa_tidak_hadir ? `
                            <div class="form-group">
                                <label class="form-label">Siswa Tidak Hadir</label>
                                <div style="padding:10px 14px;background:var(--danger-light);border-radius:var(--radius-md);font-size:0.875rem;line-height:1.6;color:var(--danger);">${escapeHtml(j.siswa_tidak_hadir)}</div>
                            </div>
                        ` : ''}
                    `;
                }

                // Render photo gallery if available
                let fotos = [];
                if (j.foto_kegiatan) {
                    try {
                        const p = JSON.parse(j.foto_kegiatan);
                        fotos = Array.isArray(p) ? p : [j.foto_kegiatan];
                    } catch(e) {
                        fotos = [j.foto_kegiatan];
                    }
                }

                if (fotos.length > 0) {
                    bodyContentHtml += `
                        <div class="form-group mt-3">
                            <label class="form-label" style="font-weight:700;">Foto Dokumentasi Kegiatan (${fotos.length}/3)</label>
                            <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:6px;">
                                ${fotos.map(f => {
                                    const cleanSrc = f.startsWith('http') || f.startsWith('data:') ? f : ('../' + f.replace(/^\/+/, ''));
                                    return `
                                        <div style="position:relative; width:95px; height:95px; border-radius:10px; overflow:hidden; border:1.5px solid #e2e8f0; cursor:pointer; box-shadow:0 2px 6px rgba(0,0,0,0.08); background:#0f172a;" onclick="GuruApp.showImageLightbox('${cleanSrc}')">
                                            <img src="${cleanSrc}" style="width:100%; height:100%; object-fit:cover; display:block;" alt="Foto Kegiatan">
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    `;
                }

                overlay.innerHTML = `
                    <div class="guru-modal">
                        <div class="guru-modal-header">
                            <h3>${modalTitle}</h3>
                            <button class="guru-modal-close" onclick="GuruApp.closeModal('viewJurnalModal')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                            </button>
                        </div>
                        <div class="guru-modal-body">
                            ${headerMetaHtml}
                            ${bodyContentHtml}
                        </div>
                        <div class="guru-modal-footer">
                            <button class="btn btn-ghost" onclick="GuruApp.closeModal('viewJurnalModal')">Tutup</button>
                            ${j.tanggal === getTanggalIni() ? `
                                <button class="btn btn-primary" onclick="GuruApp.closeModal('viewJurnalModal'); GuruApp.editJurnal(${j.id})">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                    <span class="btn-label">Edit</span>
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;

                document.body.appendChild(overlay);
                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) GuruApp.closeModal('viewJurnalModal');
                });
            } catch(e) {
                Toast.show('Gagal memuat jurnal.', 'error');
            }
        },

        // --- WALI KELAS MONITORING ---
        async renderJurnalKelas() {
            if (!Auth.user || !Auth.user.wali_kelas) {
                Router.navigate('home');
                return;
            }

            const content = $('#appContent');
            const tanggalIni = getTanggalIni();

            // Get first day of current month
            const d = new Date();
            const firstDay = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';

            content.innerHTML = `
                <div class="page-enter">
                    <div class="section-title" style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                            Jurnal & Rekap Kelas (${escapeHtml(Auth.user.wali_kelas.nama_kelas)})
                        </div>
                        <button class="btn btn-sm btn-primary" onclick="GuruApp.openKegiatanModal('wali_kelas')" style="padding:4px 8px; font-size:0.75rem;">+ Tulis</button>
                    </div>

                    <div class="tabs-segment">
                        <button class="tab-segment-btn active" id="tabJurnalFeed" onclick="GuruApp.switchWaliTab('feed')">Jurnal Harian</button>
                        <button class="tab-segment-btn" id="tabAbsenRekap" onclick="GuruApp.switchWaliTab('rekap')">Rekap Absensi</button>
                    </div>

                    <!-- Tab 1: Jurnal Feed -->
                    <div id="waliFeedWrapper">
                        <div class="date-picker-row">
                            <input type="date" id="waliDateFrom" value="${firstDay}">
                            <span class="text-muted text-sm">s/d</span>
                            <input type="date" id="waliDateTo" value="${tanggalIni}">
                            <button class="btn btn-sm btn-primary" onclick="GuruApp.loadWaliJurnal()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            </button>
                        </div>
                        <div id="waliJurnalList">
                            <div class="skeleton skeleton-card" style="height:72px; margin-bottom:8px;"></div>
                            <div class="skeleton skeleton-card" style="height:72px; margin-bottom:8px;"></div>
                        </div>
                    </div>

                    <!-- Tab 2: Rekap Absensi -->
                    <div id="waliRekapWrapper" style="display:none;">
                        <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:16px;">
                            <div class="rekap-search-wrap" style="margin-bottom:0;">
                                <input type="text" class="rekap-search-input" id="rekapSearchInput" placeholder="Cari nama siswa..." oninput="GuruApp.filterWaliRekap(this.value)">
                                <svg class="rekap-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                                </svg>
                            </div>
                            
                            <div style="display:flex; gap:8px; align-items:center; background:white; padding:10px 12px; border-radius:12px; border:1px solid #f1f5f9; box-shadow:var(--shadow-sm);">
                                <input type="date" id="printAbsenTanggal" value="${tanggalIni}" style="border:1px solid #cbd5e1; border-radius:8px; padding:8px; font-size:0.8rem; width:135px; flex-shrink:0; font-family:inherit; outline:none;">
                                <button class="btn btn-sm btn-primary" onclick="GuruApp.printDailyAbsen()" style="padding:8px 14px; border-radius:8px; font-size:0.75rem; font-weight:700; display:flex; align-items:center; gap:6px; white-space:nowrap; flex:1; justify-content:center;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                                    Cetak Absensi Harian
                                </button>
                            </div>
                        </div>
                        <div id="waliRekapList">
                            <div class="skeleton skeleton-card" style="height:90px; margin-bottom:10px;"></div>
                            <div class="skeleton skeleton-card" style="height:90px; margin-bottom:10px;"></div>
                        </div>
                    </div>
                </div>
            `;

            this.loadWaliJurnal();
        },

        switchWaliTab(tab) {
            const btnFeed = $('#tabJurnalFeed');
            const btnRekap = $('#tabAbsenRekap');
            const wrapFeed = $('#waliFeedWrapper');
            const wrapRekap = $('#waliRekapWrapper');
            
            if (tab === 'feed') {
                btnFeed?.classList.add('active');
                btnRekap?.classList.remove('active');
                if (wrapFeed) wrapFeed.style.display = 'block';
                if (wrapRekap) wrapRekap.style.display = 'none';
                this.loadWaliJurnal();
            } else {
                btnFeed?.classList.remove('active');
                btnRekap?.classList.add('active');
                if (wrapFeed) wrapFeed.style.display = 'none';
                if (wrapRekap) wrapRekap.style.display = 'block';
                this.loadWaliRekap();
            }
        },

        async loadWaliJurnal() {
            const from = $('#waliDateFrom')?.value || getTanggalIni();
            const to = $('#waliDateTo')?.value || getTanggalIni();
            const container = $('#waliJurnalList');
            if (!container) return;

            container.innerHTML = `
                <div class="skeleton skeleton-card" style="height:72px; margin-bottom:8px;"></div>
                <div class="skeleton skeleton-card" style="height:72px; margin-bottom:8px;"></div>
            `;

            try {
                const res = await API.get(`api/jurnal.php?action=wali_kelas_list&tanggal=${from}&tanggal_akhir=${to}`);
                if (res.success) {
                    const journalsData = res.data.journals || [];
                    if (journalsData.length === 0) {
                        container.innerHTML = `
                            <div class="empty-state" style="padding:40px 20px;">
                                <div class="empty-state-title">Tidak Ada Jurnal</div>
                                <div class="empty-state-desc">Belum ada jurnal yang diisi di kelas Anda untuk periode ini.</div>
                            </div>
                        `;
                    } else {
                        container.innerHTML = journalsData.map(j => {
                            let absentHtml = '';
                            if (j.siswa_tidak_hadir && j.siswa_tidak_hadir !== 'Semua Hadir') {
                                const names = j.siswa_tidak_hadir.split('\n').filter(Boolean);
                                absentHtml = `
                                    <div class="wali-jurnal-absent">
                                        <div class="wali-jurnal-absent-title">Siswa Absen / Tidak Hadir:</div>
                                        <div>
                                            ${names.map(n => `<span class="badge badge-danger" style="margin-right:4px; margin-bottom:4px; display:inline-block;">${escapeHtml(n)}</span>`).join('')}
                                        </div>
                                    </div>
                                `;
                            } else {
                                absentHtml = `
                                    <div class="wali-jurnal-absent">
                                        <div class="wali-jurnal-absent-title">Kehadiran Siswa:</div>
                                        <div>
                                            <span class="badge badge-success">Semua Siswa Hadir ✅</span>
                                        </div>
                                    </div>
                                `;
                            }

                            return `
                                <div class="wali-jurnal-card page-enter" style="border-left-color: var(--primary);" onclick="GuruApp.viewJurnal(${j.id})">
                                    <div class="wali-jurnal-header">
                                        <div class="wali-jurnal-meta">
                                            <div class="wali-jurnal-mapel">${escapeHtml(j.nama_mapel)}</div>
                                            <div class="wali-jurnal-guru">Guru: <strong>${escapeHtml(j.nama_guru || 'Guru')}</strong></div>
                                        </div>
                                        <span class="badge badge-primary">Jam ke-${escapeHtml(j.jam_ke)}</span>
                                    </div>
                                    <div style="font-size:0.75rem; color:var(--text-muted); font-weight:600; display:flex; align-items:center; gap:4px; margin-top:-4px;">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                        ${formatTanggal(j.tanggal)}
                                    </div>
                                    ${j.tujuan_pembelajaran ? `
                                        <div class="wali-jurnal-content">
                                            <strong>TP:</strong> ${escapeHtml(j.tujuan_pembelajaran)}
                                        </div>
                                    ` : ''}
                                    ${absentHtml}
                                </div>
                            `;
                        }).join('');
                    }
                } else {
                    container.innerHTML = `
                        <div class="empty-state">
                            <div class="empty-state-title">Gagal Memuat</div>
                            <div class="empty-state-desc">${escapeHtml(res.message || 'Gagal memuat jurnal kelas.')}</div>
                        </div>
                    `;
                }
            } catch(e) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-title">Gagal Memuat</div>
                        <div class="empty-state-desc">Tidak dapat terhubung ke server.</div>
                    </div>
                `;
            }
        },

        async loadWaliRekap() {
            const container = $('#waliRekapList');
            if (!container) return;

            container.innerHTML = `
                <div class="skeleton skeleton-card" style="height:90px; margin-bottom:10px;"></div>
                <div class="skeleton skeleton-card" style="height:90px; margin-bottom:10px;"></div>
                <div class="skeleton skeleton-card" style="height:90px; margin-bottom:10px;"></div>
            `;

            try {
                const res = await API.get('api/jurnal.php?action=wali_kelas_rekap');
                if (res.success) {
                    const students = res.data.students || [];
                    this._rekapStudents = students;
                    this.renderWaliRekapList(students);
                } else {
                    container.innerHTML = `
                        <div class="empty-state">
                            <div class="empty-state-title">Gagal Memuat</div>
                            <div class="empty-state-desc">${escapeHtml(res.message || 'Gagal memuat rekap absensi.')}</div>
                        </div>
                    `;
                }
            } catch(e) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-title">Gagal Memuat</div>
                        <div class="empty-state-desc">Tidak dapat terhubung ke server.</div>
                    </div>
                `;
            }
        },

        renderWaliRekapList(students) {
            const container = $('#waliRekapList');
            if (!container) return;

            if (students.length === 0) {
                container.innerHTML = `
                    <div class="empty-state" style="padding:30px 20px;">
                        <div class="empty-state-title">Tidak Ada Siswa</div>
                        <div class="empty-state-desc">Tidak ada data siswa ditemukan untuk kelas ini.</div>
                    </div>
                `;
                return;
            }

            container.innerHTML = students.map(s => {
                const p = s.stats.persentase;
                let color = '#10b981'; // Green
                if (p < 85) color = '#ef4444'; // Red
                else if (p < 95) color = '#f59e0b'; // Orange

                return `
                    <div class="student-rekap-card page-enter">
                        <div class="student-rekap-info">
                            <div class="student-abs-info">
                                <span class="student-rekap-name">${escapeHtml(s.nama)}</span>
                                <span class="student-abs-nis">NIS: ${escapeHtml(s.nis || '-')}</span>
                            </div>
                            <span class="student-rekap-percent" style="color: ${color}">${p}%</span>
                        </div>
                        <div class="student-rekap-bar-bg">
                            <div class="student-rekap-bar-fill" style="width: ${p}%; background-color: ${color};"></div>
                        </div>
                        <div class="student-rekap-details">
                            <span>Hadir <strong>${s.stats.hadir}</strong></span>
                            <span>Sakit <strong style="color:#3b82f6;">${s.stats.sakit}</strong></span>
                            <span>Izin <strong style="color:#f59e0b;">${s.stats.izin}</strong></span>
                            <span>Alpa <strong style="color:#ef4444;">${s.stats.alpha}</strong></span>
                            <span>Total JP <strong>${s.stats.total}</strong></span>
                        </div>
                    </div>
                `;
            }).join('');
        },

        filterWaliRekap(query) {
            if (!this._rekapStudents) return;
            const filtered = this._rekapStudents.filter(s => 
                s.nama.toLowerCase().includes(query.toLowerCase()) || 
                (s.nis && s.nis.includes(query))
            );
            this.renderWaliRekapList(filtered);
        },

        async printDailyAbsen() {
            const tanggal = $('#printAbsenTanggal')?.value || getTanggalIni();
            const loader = Toast.show('Menyiapkan laporan...', 'info');
            
            try {
                const res = await API.get(`api/jurnal.php?action=wali_kelas_daily_absen&tanggal=${tanggal}`);
                Toast.close(loader);
                if (!res.success) {
                    Toast.show(res.message || 'Gagal memuat data.', 'error');
                    return;
                }
                
                const data = res.data;
                const formattedDate = formatTanggal(data.tanggal);
                
                const printWin = window.open('', '_blank');
                if (!printWin) {
                    Toast.show('Pop-up terblokir! Izinkan pop-up untuk mencetak.', 'error');
                    return;
                }
                
                let rowsHtml = '';
                data.students.forEach((s, idx) => {
                    let cellsHtml = '';
                    for (let j = 1; j <= 10; j++) {
                        const val = s.jams[j] || '-';
                        cellsHtml += `<td style="text-align:center; font-family:monospace; font-weight:bold; font-size:10pt;">${val}</td>`;
                    }
                    rowsHtml += `
                        <tr>
                            <td style="text-align:center; font-size:9.5pt;">${idx + 1}</td>
                            <td style="text-align:center; font-size:9.5pt;">${escapeHtml(s.nis || '-')}</td>
                            <td style="font-size:9.5pt;">${escapeHtml(s.nama)}</td>
                            ${cellsHtml}
                        </tr>
                    `;
                });
                
                const htmlContent = `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="UTF-8">
                        <title>Cetak Laporan Absensi - ${escapeHtml(data.kelas_name)}</title>
                        <style>
                            @page {
                                size: A4 landscape;
                                margin: 15mm;
                            }
                            body {
                                font-family: 'Inter', 'Segoe UI', Arial, sans-serif;
                                margin: 0;
                                padding: 0;
                                color: #1e293b;
                                font-size: 11pt;
                                line-height: 1.4;
                            }
                            .title-block {
                                text-align: center;
                                margin-bottom: 20px;
                            }
                            .title-main {
                                font-size: 14pt;
                                font-weight: 700;
                                letter-spacing: 0.5px;
                                margin-bottom: 4px;
                                text-transform: uppercase;
                            }
                            .title-sub {
                                font-size: 11pt;
                                color: #475569;
                            }
                            table {
                                width: 100%;
                                border-collapse: collapse;
                                margin-top: 15px;
                            }
                            th, td {
                                border: 1px solid #000;
                                padding: 8px 10px;
                                font-size: 9.5pt;
                            }
                            th {
                                background-color: #f1f5f9;
                                font-weight: 700;
                                text-transform: uppercase;
                                font-size: 9pt;
                            }
                            .jam-col {
                                width: 40px;
                            }
                            @media print {
                                button { display: none; }
                            }
                        </style>
                    </head>
                    <body>
                        <div class="title-block">
                            <div class="title-main">Daftar Hadir Siswa dalam Pembelajaran</div>
                            <div class="title-sub">Tanggal: <strong>${formattedDate}</strong> &nbsp;|&nbsp; Kelas: <strong>${escapeHtml(data.kelas_name)}</strong></div>
                        </div>
                        <table>
                            <thead>
                                <tr>
                                    <th rowspan="2" style="width:40px; text-align:center; vertical-align:middle;">No</th>
                                    <th rowspan="2" style="width:100px; text-align:center; vertical-align:middle;">NIS</th>
                                    <th rowspan="2" style="vertical-align:middle; text-align:left;">Nama Siswa</th>
                                    <th colspan="10" style="text-align:center;">Jam Ke-</th>
                                </tr>
                                <tr>
                                    <th class="jam-col" style="text-align:center;">1</th>
                                    <th class="jam-col" style="text-align:center;">2</th>
                                    <th class="jam-col" style="text-align:center;">3</th>
                                    <th class="jam-col" style="text-align:center;">4</th>
                                    <th class="jam-col" style="text-align:center;">5</th>
                                    <th class="jam-col" style="text-align:center;">6</th>
                                    <th class="jam-col" style="text-align:center;">7</th>
                                    <th class="jam-col" style="text-align:center;">8</th>
                                    <th class="jam-col" style="text-align:center;">9</th>
                                    <th class="jam-col" style="text-align:center;">10</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rowsHtml}
                            </tbody>
                        </table>
                        
                        <div style="margin-top:40px; display:flex; justify-content:flex-end;">
                            <div style="text-align:center; width:220px; font-size:10pt;">
                                <div>Mengetahui,</div>
                                <div style="font-weight:700; margin-top:5px;">Wali Kelas</div>
                                <div style="margin-top:55px; font-weight:700; text-decoration:underline;">${escapeHtml(Auth.user.nama_lengkap)}</div>
                                <div>NIP/Username: ${escapeHtml(Auth.user.username)}</div>
                            </div>
                        </div>
                        
                        <script>
                            window.onload = function() {
                                setTimeout(function() {
                                    window.print();
                                    window.close();
                                }, 500);
                            };
                        </script>
                    </body>
                    </html>
                `;
                
                printWin.document.open();
                printWin.document.write(htmlContent);
                printWin.document.close();
            } catch(e) {
                Toast.close(loader);
                Toast.show('Gagal menghubungi server.', 'error');
            }
        },

        // --- GURU WALI MONITORING ---
        async renderJurnalGuruWali() {
            if (!Auth.user || !Auth.user.is_guru_wali) {
                Router.navigate('home');
                return;
            }

            const content = $('#appContent');
            const tanggalIni = getTanggalIni();

            const d = new Date();
            const firstDay = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';

            content.innerHTML = `
                <div class="page-enter">
                    <div class="section-title" style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
                        <div>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                            Jurnal & Rekap Guru Wali
                        </div>
                        <button class="btn btn-sm btn-primary" onclick="GuruApp.openKegiatanModal('guru_wali')" style="background:#16a34a; border-color:#16a34a; padding:4px 8px; font-size:0.75rem;">+ Tulis</button>
                    </div>

                    <div class="tabs-segment">
                        <button class="tab-segment-btn active" id="tabJurnalFeedGw" onclick="GuruApp.switchGuruWaliTab('feed')">Jurnal Harian</button>
                        <button class="tab-segment-btn" id="tabAbsenRekapGw" onclick="GuruApp.switchGuruWaliTab('rekap')">Rekap Absensi</button>
                    </div>

                    <!-- Tab 1: Jurnal Feed -->
                    <div id="gwFeedWrapper">
                        <div class="date-picker-row">
                            <input type="date" id="gwDateFrom" value="${firstDay}">
                            <span class="text-muted text-sm">s/d</span>
                            <input type="date" id="gwDateTo" value="${tanggalIni}">
                            <button class="btn btn-sm btn-primary" onclick="GuruApp.loadGuruWaliJurnal()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            </button>
                        </div>
                        <div id="gwJurnalList">
                            <div class="skeleton skeleton-card"></div>
                        </div>
                    </div>

                    <!-- Tab 2: Rekap Absensi -->
                    <div id="gwRekapWrapper" style="display:none;">
                        <div class="date-picker-row" style="margin-bottom:16px;">
                            <input type="date" id="printGwAbsenTanggal" value="${tanggalIni}" style="flex:1;">
                            <button class="btn btn-sm" onclick="GuruApp.printDailyGuruWaliAbsen()" style="background:#eff6ff; color:#2563eb; border:1px solid #bfdbfe; display:flex; align-items:center; gap:6px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                                Cetak Absen
                            </button>
                        </div>
                        <div style="background:white; border-radius:16px; padding:16px; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9;">
                            <div class="rekap-search-wrap" style="margin-bottom:0;">
                                <input type="text" class="rekap-search-input" id="rekapGwSearchInput" placeholder="Cari nama anak wali..." oninput="GuruApp.filterGuruWaliRekap(this.value)">
                                <svg class="rekap-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                                </svg>
                            </div>
                        </div>
                        
                        <div style="margin:16px 0 8px 4px; font-size:0.85rem; font-weight:700; color:var(--text-secondary);">Daftar Anak Wali & Persentase Kehadiran (Semester Ini)</div>
                        <div id="gwRekapList">
                            <div class="skeleton skeleton-card"></div>
                            <div class="skeleton skeleton-card"></div>
                        </div>
                    </div>
                </div>
            `;
            
            Pages.loadGuruWaliJurnal();
        },

        switchGuruWaliTab(tab) {
            $('.tab-segment-btn').classList.remove('active');
            if (tab === 'feed') {
                $('#tabJurnalFeedGw').classList.add('active');
                $('#gwFeedWrapper').style.display = 'block';
                $('#gwRekapWrapper').style.display = 'none';
                if ($('#gwJurnalList').innerHTML.includes('skeleton')) {
                    Pages.loadGuruWaliJurnal();
                }
            } else {
                $('#tabAbsenRekapGw').classList.add('active');
                $('#gwFeedWrapper').style.display = 'none';
                $('#gwRekapWrapper').style.display = 'block';
                if ($('#gwRekapList').innerHTML.includes('skeleton')) {
                    Pages.loadGuruWaliRekap();
                }
            }
        },

        async loadGuruWaliJurnal() {
            const list = $('#gwJurnalList');
            if (!list) return;

            const from = $('#gwDateFrom')?.value || '';
            const to = $('#gwDateTo')?.value || '';

            list.innerHTML = '<div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div>';

            try {
                const res = await API.get(`api/jurnal.php?action=list&tanggal=${from}&tanggal_akhir=${to}&jenis_jurnal=guru_wali`);
                if (res.success) {
                    Pages.renderGuruWaliJurnalList(res.data);
                } else {
                    list.innerHTML = `<div class="empty-state">Gagal memuat jurnal: ${escapeHtml(res.message)}</div>`;
                }
            } catch (e) {
                list.innerHTML = `<div class="empty-state">Terjadi kesalahan koneksi</div>`;
            }
        },

        renderGuruWaliJurnalList(data) {
            const list = $('#gwJurnalList');
            if (!data || data.length === 0) {
                list.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div>
                        Belum ada catatan jurnal pada rentang tanggal ini.
                    </div>
                `;
                return;
            }

            let html = '';
            data.forEach(item => {
                let fotoHtml = '';
                if (item.foto_kegiatan) {
                    let fotos = [];
                    try {
                        const parsed = typeof item.foto_kegiatan === 'string' ? JSON.parse(item.foto_kegiatan) : item.foto_kegiatan;
                        fotos = Array.isArray(parsed) ? parsed : [item.foto_kegiatan];
                    } catch(e) {
                        fotos = [item.foto_kegiatan];
                    }
                    if (Array.isArray(fotos) && fotos.length > 0) {
                        fotoHtml = `
                            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
                                ${fotos.map(f => {
                                    const cleanSrc = f.startsWith('http') || f.startsWith('data:') ? f : ('../' + f.replace(/^\/+/, ''));
                                    return `
                                        <img src="${cleanSrc}" alt="Foto Jurnal"
                                             style="width:52px; height:52px; object-fit:cover; border-radius:6px; border:1px solid #cbd5e1; cursor:pointer;"
                                             onclick="event.stopPropagation(); GuruApp.showImageLightbox('${cleanSrc}')">
                                    `;
                                }).join('')}
                            </div>
                        `;
                    }
                }

                html += `
                    <div class="jurnal-item-card" onclick="GuruApp.viewJurnal(${item.id})">
                        <div class="jurnal-item-header">
                            <div>
                                <div class="jurnal-item-mapel">Jurnal Guru Wali</div>
                                <div class="jurnal-item-date">${formatTanggalStr(item.tanggal)}</div>
                            </div>
                            <span class="badge badge-success">Guru Wali</span>
                        </div>
                        ${item.student_nama ? `
                            <div style="margin: 4px 0 8px; font-size: 0.8rem; display: flex; align-items: center; gap: 6px; color: var(--primary); font-weight: 600;">
                                <span>🎯 Siswa:</span>
                                <span style="background: #eff6ff; padding: 2px 8px; border-radius: 6px; border: 1px solid #bfdbfe;">
                                    ${escapeHtml(item.student_nama)} (${escapeHtml(item.student_kelas || '')})
                                </span>
                            </div>
                        ` : `
                            <div style="margin: 4px 0 8px; font-size: 0.8rem; display: flex; align-items: center; gap: 6px; color: #64748b;">
                                <span>👥 Siswa:</span>
                                <span style="background: #f1f5f9; padding: 2px 8px; border-radius: 6px;">Bimbingan Umum (Semua Anak Wali)</span>
                            </div>
                        `}
                        <div class="jurnal-item-body">
                            <div class="jurnal-item-materi" style="margin-bottom:8px;">${escapeHtml(item.kegiatan || item.catatan || '-')}</div>
                            ${item.catatan && item.kegiatan ? `<div class="jurnal-item-catatan" style="font-size:0.8rem; background:#f8fafc; padding:8px; border-radius:6px; border-left:3px solid #2563eb; color:#475569;">${escapeHtml(item.catatan)}</div>` : ''}
                            ${fotoHtml}
                        </div>
                    </div>
                `;
            });
            list.innerHTML = html;
        },

        _gwRekapData: [],
        async loadGuruWaliRekap() {
            const list = $('#gwRekapList');
            if (!list) return;

            list.innerHTML = '<div class="skeleton skeleton-card"></div><div class="skeleton skeleton-card"></div>';

            try {
                const res = await API.get('api/jurnal.php?action=guru_wali_rekap');
                if (res.success) {
                    this._gwRekapData = res.data;
                    Pages.renderGuruWaliRekapList(this._gwRekapData);
                } else {
                    list.innerHTML = `<div class="empty-state">Gagal memuat rekap: ${escapeHtml(res.message)}</div>`;
                }
            } catch (e) {
                list.innerHTML = `<div class="empty-state">Terjadi kesalahan koneksi</div>`;
            }
        },

        renderGuruWaliRekapList(data) {
            const list = $('#gwRekapList');
            if (!data || data.length === 0) {
                list.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
                        Belum ada data siswa anak wali atau belum ada absensi.
                    </div>
                `;
                return;
            }

            let html = '';
            data.forEach(s => {
                let badgeColor = s.persentase >= 90 ? 'success' : (s.persentase >= 75 ? 'warning' : 'danger');
                html += `
                    <div style="background:white; border-radius:12px; padding:14px; margin-bottom:12px; box-shadow:var(--shadow-sm); border:1px solid #f1f5f9; display:flex; align-items:center; gap:14px;">
                        <div style="width:40px; height:40px; border-radius:50%; background:#f8fafc; color:#64748b; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:14px; border:1px solid #e2e8f0;">
                            ${escapeHtml(s.nama.charAt(0))}
                        </div>
                        <div style="flex:1; min-width:0;">
                            <div style="font-weight:700; color:var(--text-primary); font-size:0.9rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                                ${escapeHtml(s.nama)}
                            </div>
                            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
                                Kelas: ${escapeHtml(s.kelas)} &bull; NIS: ${escapeHtml(s.nis || '-')}
                            </div>
                            <div style="display:flex; gap:8px; margin-top:6px; font-size:0.7rem; font-weight:600;">
                                <span style="color:#16a34a;">H: ${s.hadir}</span>
                                <span style="color:#ca8a04;">S: ${s.sakit}</span>
                                <span style="color:#0284c7;">I: ${s.izin}</span>
                                <span style="color:#dc2626;">A: ${s.alpha}</span>
                            </div>
                        </div>
                        <div style="text-align:right;">
                            <span class="badge badge-${badgeColor}" style="font-size:0.8rem; padding:4px 8px;">${s.persentase}%</span>
                        </div>
                    </div>
                `;
            });
            list.innerHTML = html;
        },

        filterGuruWaliRekap(q) {
            if (!this._gwRekapData) return;
            const term = q.toLowerCase();
            const filtered = this._gwRekapData.filter(s => 
                s.nama.toLowerCase().includes(term) || 
                (s.nis && s.nis.toLowerCase().includes(term))
            );
            this.renderGuruWaliRekapList(filtered);
        },

        async printDailyGuruWaliAbsen() {
            const tanggal = $('#printGwAbsenTanggal')?.value || '';
            if (!tanggal) return Toast.show('Pilih tanggal dulu.', 'warning');

            const loader = Toast.loading('Menyiapkan dokumen...');
            try {
                const res = await API.get('api/jurnal.php?action=guru_wali_daily_absen&tanggal=' + tanggal);
                Toast.close(loader);
                if (!res.success) {
                    return Toast.show(res.message || 'Gagal memuat absen harian.', 'error');
                }

                const data = res.data;
                const htmlContent = `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <title>Laporan Absensi Guru Wali</title>
                        <style>
                            body { font-family: Arial, sans-serif; margin: 30px; color: #000; }
                            h2, h3, h4 { margin: 0 0 10px 0; text-align: center; }
                            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                            th, td { border: 1px solid #000; padding: 6px 8px; text-align: left; }
                            th { background-color: #f2f2f2; }
                            .header-info { margin-top: 20px; font-size: 11pt; }
                        </style>
                    </head>
                    <body>
                        <h2>LAPORAN ABSENSI HARIAN (ANAK WALI)</h2>
                        <h3>\${Auth.school?.nama_sekolah || 'SEKOLAH'}</h3>
                        
                        <div class="header-info">
                            <table style="border:none; width:auto; margin:0;">
                                <tr><td style="border:none; padding:2px 10px 2px 0;"><strong>Nama Guru Wali</strong></td><td style="border:none; padding:2px;">: ${escapeHtml(Auth.user.nama_lengkap)}</td></tr>
                                <tr><td style="border:none; padding:2px 10px 2px 0;"><strong>Tanggal</strong></td><td style="border:none; padding:2px;">: ${formatTanggalStr(data.tanggal)}</td></tr>
                            </table>
                        </div>

                        <table>
                            <thead>
                                <tr>
                                    <th rowspan="2" style="width:30px; text-align:center;">No</th>
                                    <th rowspan="2" style="width:70px; text-align:center;">NIS</th>
                                    <th rowspan="2">Nama Siswa</th>
                                    <th rowspan="2" style="width:70px; text-align:center;">Kelas</th>
                                    <th colspan="10" style="text-align:center;">Jam Ke-</th>
                                </tr>
                                <tr>
                                    <th style="width:25px; text-align:center;">1</th>
                                    <th style="width:25px; text-align:center;">2</th>
                                    <th style="width:25px; text-align:center;">3</th>
                                    <th style="width:25px; text-align:center;">4</th>
                                    <th style="width:25px; text-align:center;">5</th>
                                    <th style="width:25px; text-align:center;">6</th>
                                    <th style="width:25px; text-align:center;">7</th>
                                    <th style="width:25px; text-align:center;">8</th>
                                    <th style="width:25px; text-align:center;">9</th>
                                    <th style="width:25px; text-align:center;">10</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${data.students.map((s, idx) => `
                                    <tr>
                                        <td style="text-align:center; font-size:9.5pt;">${idx + 1}</td>
                                        <td style="text-align:center; font-size:9.5pt;">${escapeHtml(s.nis || '-')}</td>
                                        <td style="font-size:9.5pt;">${escapeHtml(s.nama)}</td>
                                        <td style="text-align:center; font-size:9.5pt;">${escapeHtml(s.kelas)}</td>
                                        ${[1,2,3,4,5,6,7,8,9,10].map(j => `<td style="text-align:center; font-family:monospace; font-weight:bold; font-size:10pt;">${s.jams[j] || '-'}</td>`).join('')}
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                        
                        <div style="margin-top:40px; display:flex; justify-content:flex-end;">
                            <div style="text-align:center; width:220px; font-size:10pt;">
                                <div>Mengetahui,</div>
                                <div style="font-weight:700; margin-top:5px;">Guru Wali</div>
                                <div style="margin-top:55px; font-weight:700; text-decoration:underline;">${escapeHtml(Auth.user.nama_lengkap)}</div>
                                <div>NIP/Username: ${escapeHtml(Auth.user.username)}</div>
                            </div>
                        </div>
                        
                        <script>
                            window.onload = function() {
                                setTimeout(function() {
                                    window.print();
                                    window.close();
                                }, 500);
                            };
                        </script>
                    </body>
                    </html>
                `;
                
                const printWin = window.open('', '_blank');
                if (!printWin) {
                    Toast.show('Pop-up terblokir! Izinkan pop-up untuk mencetak.', 'error');
                    return;
                }
                printWin.document.open();
                printWin.document.write(htmlContent);
                printWin.document.close();
            } catch(e) {
                Toast.close(loader);
                Toast.show('Gagal menghubungi server.', 'error');
            }
        },

        async editJurnal(id) {
            try {
                const res = await API.get(`api/jurnal.php?action=get&id=${id}`);
                if (res.success) {
                    const j = res.data;
                    if (j.jenis_jurnal === 'non_kbm' || j.jenis_jurnal === 'wali_kelas' || j.jenis_jurnal === 'guru_wali' || j.jenis_jurnal === 'waka') {
                        this.openKegiatanModal(j.jenis_jurnal, j.id);
                    } else {
                        this.openJurnalForm({
                            kelas_id: j.kelas_id,
                            mapel_id: j.mapel_id,
                            jam_ke: j.jam_ke,
                            nama_mapel: j.nama_mapel,
                            nama_kelas: j.nama_kelas
                        }, j.id);
                    }
                }
            } catch(e) {
                Toast.show('Gagal memuat data jurnal.', 'error');
            }
        },

        async renderIzin() {
            const content = $('#appContent');
            
            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Izin Guru</h2>
                                    <div class="subpage-hero-sub">Pengajuan sakit, cuti &amp; tugas dinas</div>
                                </div>
                            </div>
                            <div class="subpage-hero-actions">
                                <button type="button" class="subpage-glass-btn solid" onclick="GuruApp.openIzinModal()">+ Buat Izin</button>
                            </div>
                        </div>
                    </div>

                    <div id="izinSummaryWrap"></div>

                    <div id="izinList">
                        <div class="skeleton skeleton-card" style="height:92px;border-radius:18px;margin-bottom:10px;"></div>
                        <div class="skeleton skeleton-card" style="height:92px;border-radius:18px;"></div>
                    </div>
                </div>
            `;
            
            Pages.loadIzinList();
        },

        async loadIzinList() {
            const container = $('#izinList');
            const summaryWrap = $('#izinSummaryWrap');
            if (!container) return;
            
            try {
                const res = await API.get('api/jurnal.php?action=list_izin');
                if (!res.success) {
                    container.innerHTML = `<div class="smooth-empty"><div style="font-weight:800;color:#dc2626;">Gagal memuat data izin</div></div>`;
                    return;
                }
                
                const data = res.data || [];
                if (summaryWrap) {
                    const cntApproved = data.filter(x => x.status === 'Approved').length;
                    const cntPending = data.filter(x => x.status !== 'Approved' && x.status !== 'Rejected').length;
                    summaryWrap.innerHTML = `
                        <div class="smooth-stat-grid">
                            <div class="smooth-stat-box">
                                <div class="smooth-stat-num">${data.length}</div>
                                <div class="smooth-stat-lbl">Total Izin</div>
                            </div>
                            <div class="smooth-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                                <div class="smooth-stat-num" style="color:#15803d;">${cntApproved}</div>
                                <div class="smooth-stat-lbl" style="color:#15803d;">Disetujui</div>
                            </div>
                            <div class="smooth-stat-box" style="background:#fffbeb;border-color:#fde68a;">
                                <div class="smooth-stat-num" style="color:#d97706;">${cntPending}</div>
                                <div class="smooth-stat-lbl" style="color:#b45309;">Menunggu</div>
                            </div>
                        </div>
                    `;
                }

                if (data.length === 0) {
                    container.innerHTML = `
                        <div class="smooth-empty">
                            <div style="font-size:2rem; margin-bottom:6px;">📝</div>
                            <div style="font-weight:800; color:#1e293b; font-size:0.92rem;">Belum Ada Pengajuan Izin</div>
                            <div style="font-size:0.76rem; color:#64748b; margin-top:4px;">Ketuk tombol <strong>+ Buat Izin</strong> di atas untuk mengajukan izin baru.</div>
                        </div>
                    `;
                    return;
                }
                
                let html = '';
                data.forEach(item => {
                    let badgeColor = '#b45309';
                    let badgeBg = '#fffbeb';
                    let badgeLabel = '⏳ Menunggu';
                    let accent = '#f59e0b';
                    if (item.status === 'Approved') {
                        badgeColor = '#047857';
                        badgeBg = '#ecfdf5';
                        badgeLabel = '✓ Disetujui';
                        accent = '#10b981';
                    } else if (item.status === 'Rejected') {
                        badgeColor = '#dc2626';
                        badgeBg = '#fef2f2';
                        badgeLabel = '✕ Ditolak';
                        accent = '#ef4444';
                    }
                    
                    const jamScopeBadge = (item.izin_jam_mode === 'selected' && item.izin_jam_list)
                        ? `<span style="font-size:0.68rem;font-weight:800;color:#1d4ed8;background:#eff6ff;padding:2px 8px;border-radius:99px;">🕒 Jam ke-${escapeHtml(String(item.izin_jam_list).split(',').join(', '))}</span>`
                        : `<span style="font-size:0.68rem;font-weight:800;color:#475569;background:#f1f5f9;padding:2px 8px;border-radius:99px;">🕒 Seluruh Jam</span>`;

                    html += `
                        <div class="smooth-card" style="border-left:4px solid ${accent}; display:flex; flex-direction:column; gap:7px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                <span style="font-weight:800; font-family:var(--font-heading); color:#0f172a; font-size:0.95rem;">${escapeHtml(item.jenis)}</span>
                                <span style="font-size:0.69rem; font-weight:800; color:${badgeColor}; background:${badgeBg}; padding:3px 9px; border-radius:99px;">${badgeLabel}</span>
                            </div>
                            <div style="font-size:0.75rem; color:#64748b; display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
                                <span style="display:inline-flex;align-items:center;gap:6px;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                                    Tanggal: <strong style="color:#334155;">${formatTanggal(item.tanggal)}</strong>
                                </span>
                                ${jamScopeBadge}
                            </div>
                            ${item.catatan ? `
                                <div style="font-size:0.77rem; background:#f8fafc; border-radius:10px; padding:8px 10px; color:#334155; border:1px solid #f1f5f9; line-height:1.45;">
                                    ${escapeHtml(item.catatan)}
                                </div>
                            ` : ''}
                        </div>
                    `;
                });
                
                container.innerHTML = html;
            } catch(e) {
                container.innerHTML = `<div class="smooth-empty" style="color:#dc2626;">Gagal memuat data izin.</div>`;
            }
        },

        async renderPiket() {
            const content = $('#appContent');
            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero" style="background:linear-gradient(135deg,#b45309 0%,#d97706 60%,#f59e0b 100%);">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Tugas Piket Guru</h2>
                                    <div class="subpage-hero-sub">Penugasan piket harian &amp; riwayat jam piket</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div id="piketPageBody">
                        <div class="skeleton skeleton-card" style="height:110px;border-radius:18px;margin-bottom:10px;"></div>
                        <div class="skeleton skeleton-card" style="height:110px;border-radius:18px;"></div>
                    </div>
                </div>
            `;

            const body = $('#piketPageBody');
            try {
                const res = await API.get('api/jadwal.php?action=piket_list');
                if (!res || !res.success || !res.data) {
                    body.innerHTML = `<div class="smooth-empty"><div style="font-weight:800;color:#dc2626;">Gagal memuat data piket.</div></div>`;
                    return;
                }
                const d = res.data;
                const todayList = d.today || [];
                const upcoming = d.upcoming || [];
                const history = d.history || [];

                const renderCards = (arr, emptyMsg) => {
                    if (!arr.length) {
                        return `<div class="smooth-empty" style="padding:18px 14px;"><div style="font-size:0.8rem;color:#64748b;">${emptyMsg}</div></div>`;
                    }
                    return arr.map(p => {
                        const jamTxt = p.jam_ke ? `Jam ke-${escapeHtml(p.jam_ke)}` : 'Seluruh Jam';
                        const kelasTxt = p.nama_kelas && p.nama_kelas !== 'Semua Kelas' ? `Kelas ${escapeHtml(p.nama_kelas)}` : 'Semua Kelas';
                        const gantiTxt = p.guru_diganti_nama ? `Menggantikan <strong>${escapeHtml(p.guru_diganti_nama)}</strong>` : 'Piket Mandiri';
                        const mapelTxt = p.mapel ? ` • ${escapeHtml(p.mapel)}` : '';
                        return `
                            <div class="smooth-card" style="border-left:4px solid #f59e0b;margin-bottom:10px;">
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                                    <span style="background:#d97706;color:#fff;font-size:0.74rem;font-weight:800;padding:3px 9px;border-radius:8px;">🕒 ${jamTxt}${p.jam_waktu ? ' (' + escapeHtml(p.jam_waktu) + ')' : ''}</span>
                                    <span style="background:#eff6ff;color:#1d4ed8;font-size:0.74rem;font-weight:800;padding:3px 9px;border-radius:8px;">🏫 ${kelasTxt}</span>
                                </div>
                                <div style="font-size:0.82rem;color:#0f172a;font-weight:600;">${gantiTxt}${mapelTxt}</div>
                                <div style="font-size:0.73rem;color:#64748b;margin-top:4px;">📅 ${formatTanggal(p.tanggal)}</div>
                                ${p.catatan ? `<div style="margin-top:6px;font-size:0.76rem;color:#78350f;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:6px 9px;">📝 ${escapeHtml(p.catatan)}</div>` : ''}
                            </div>
                        `;
                    }).join('');
                };

                body.innerHTML = `
                    <div class="smooth-stat-grid" style="margin-bottom:14px;">
                        <div class="smooth-stat-box" style="background:#fffbeb;border-color:#fde68a;">
                            <div class="smooth-stat-num" style="color:#d97706;">${todayList.length}</div>
                            <div class="smooth-stat-lbl" style="color:#b45309;">Piket Hari Ini</div>
                        </div>
                        <div class="smooth-stat-box" style="background:#eff6ff;border-color:#bfdbfe;">
                            <div class="smooth-stat-num" style="color:#1d4ed8;">${upcoming.length}</div>
                            <div class="smooth-stat-lbl" style="color:#1e40af;">Mendatang</div>
                        </div>
                        <div class="smooth-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                            <div class="smooth-stat-num" style="color:#15803d;">${d.month_jp || 0}</div>
                            <div class="smooth-stat-lbl" style="color:#166534;">JP Bulan Ini</div>
                        </div>
                    </div>

                    <div style="font-size:0.82rem;font-weight:800;color:#92400e;margin:6px 0 8px;">📌 Tugas Piket Hari Ini (${formatTanggal(d.tanggal)})</div>
                    ${renderCards(todayList, 'Tidak ada tugas piket untuk Anda hari ini.')}

                    ${upcoming.length ? `<div style="font-size:0.82rem;font-weight:800;color:#1e40af;margin:16px 0 8px;">🗓️ Jadwal Piket Mendatang</div>${renderCards(upcoming, '')}` : ''}

                    <div style="font-size:0.82rem;font-weight:800;color:#475569;margin:16px 0 8px;">🕘 Riwayat Piket (60 Hari Terakhir)</div>
                    ${renderCards(history, 'Belum ada riwayat piket dalam 60 hari terakhir.')}
                `;
            } catch (e) {
                body.innerHTML = `<div class="smooth-empty" style="color:#dc2626;">Gagal memuat data piket.</div>`;
            }
        },

        openIzinModal() {
            const today = getTanggalIni();
            const existing = document.getElementById('izinModal');
            if (existing) existing.remove();
            
            const overlay = document.createElement('div');
            overlay.className = 'smooth-sheet-overlay';
            overlay.id = 'izinModal';
            overlay.addEventListener('click', (e) => { if (e.target === overlay) GuruApp.closeModal('izinModal'); });
            overlay.innerHTML = `
                <div class="smooth-sheet-card" style="max-height:92vh;overflow-y:auto;">
                    <div class="smooth-sheet-handle"></div>
                    <div class="smooth-sheet-head">
                        <div class="smooth-sheet-title">Pengajuan Izin Baru</div>
                        <button type="button" class="smooth-sheet-close" onclick="GuruApp.closeModal('izinModal')">✕</button>
                    </div>
                    <div class="smooth-sheet-body">
                        <form id="fIzinForm" onsubmit="return false;" style="display:grid; gap:12px;">
                            <div>
                                <label class="smooth-field-lbl">Tanggal Izin *</label>
                                <input type="date" class="smooth-input" id="fIzinTanggal" value="${today}" required onchange="GuruApp.loadIzinSchedulePreview(this.value)">
                            </div>

                            <div>
                                <label class="smooth-field-lbl">Pilihan Jam Belajar *</label>
                                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                                    <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:12px;cursor:pointer;font-size:0.82rem;font-weight:700;background:#f8fafc;">
                                        <input type="radio" name="fIzinJamMode" value="all" checked onchange="GuruApp.onIzinJamModeChange()">
                                        <span>Seluruh Jam</span>
                                    </label>
                                    <label style="display:flex;align-items:center;gap:8px;padding:10px 12px;border:1.5px solid #cbd5e1;border-radius:12px;cursor:pointer;font-size:0.82rem;font-weight:700;background:#f8fafc;">
                                        <input type="radio" name="fIzinJamMode" value="selected" onchange="GuruApp.onIzinJamModeChange()">
                                        <span>Pilih Jam</span>
                                    </label>
                                </div>
                            </div>

                            <div id="fIzinScheduleBox" style="background:#f0f9ff;border:1.5px solid #bae6fd;border-radius:14px;padding:12px;">
                                <div style="font-size:0.78rem;font-weight:800;color:#0369a1;margin-bottom:6px;">📚 Jam Belajar yang Akan Ditinggalkan</div>
                                <div id="fIzinScheduleList" style="font-size:0.78rem;color:#475569;">Memuat jadwal mengajar...</div>
                            </div>
                            
                            <div>
                                <label class="smooth-field-lbl">Jenis Izin *</label>
                                <select class="smooth-input" id="fIzinJenis" required>
                                    <option value="">-- Pilih Jenis Izin --</option>
                                    <option value="Sakit">🤒 Sakit</option>
                                    <option value="Cuti">🏖️ Cuti</option>
                                    <option value="Tugas">💼 Tugas / Dinas</option>
                                    <option value="Izin">📄 Izin (Lainnya)</option>
                                    <option value="Lainnya">📌 Lainnya</option>
                                </select>
                            </div>
                            
                            <div>
                                <label class="smooth-field-lbl">Keterangan / Alasan *</label>
                                <textarea class="smooth-input" id="fIzinCatatan" rows="3" placeholder="Masukkan alasan pengajuan izin secara jelas..." required></textarea>
                            </div>
                            
                            <button type="button" class="smooth-btn-primary" id="btnSaveIzin" onclick="GuruApp.saveIzin()" style="margin-top:4px;">
                                <span class="btn-label">Kirim Pengajuan</span>
                            </button>
                        </form>
                    </div>
                </div>
            `;
            
            document.body.appendChild(overlay);
            GuruApp._izinDateSlots = [];
            GuruApp.loadIzinSchedulePreview(today);
        },

        async loadIzinSchedulePreview(tanggal) {
            const listEl = $('#fIzinScheduleList');
            if (!listEl) return;
            listEl.innerHTML = '<span style="color:#64748b;">Memuat jadwal jam belajar...</span>';
            try {
                const res = await API.get(`api/jadwal.php?action=by_date&tanggal=${encodeURIComponent(tanggal)}`);
                const slots = (res && res.success && res.data && Array.isArray(res.data.slots)) ? res.data.slots : [];
                GuruApp._izinDateSlots = slots;
                GuruApp._izinDateHari = (res && res.data && res.data.hari) || '';
                GuruApp.renderIzinScheduleChoices();
            } catch (e) {
                GuruApp._izinDateSlots = [];
                listEl.innerHTML = '<span style="color:#dc2626;">Gagal memuat jadwal hari tersebut.</span>';
            }
        },

        onIzinJamModeChange() {
            GuruApp.renderIzinScheduleChoices();
        },

        renderIzinScheduleChoices() {
            const listEl = $('#fIzinScheduleList');
            if (!listEl) return;
            const mode = document.querySelector('input[name="fIzinJamMode"]:checked')?.value || 'all';
            const slots = GuruApp._izinDateSlots || [];
            const hari = GuruApp._izinDateHari || '';

            if (!slots.length) {
                if (mode === 'selected') {
                    // Fallback checkboxes Jam 1-10 if teacher has no schedule in sch_jadwal
                    listEl.innerHTML = `
                        <div style="font-size:0.74rem;color:#64748b;margin-bottom:8px;">Tidak ada jadwal mengajar tercatat pada hari ${escapeHtml(hari)}. Pilih jam manual jika diperlukan:</div>
                        <div style="display:flex;flex-wrap:wrap;gap:6px;">
                            ${[1,2,3,4,5,6,7,8,9,10].map(n => `
                                <label style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;font-size:0.76rem;font-weight:700;cursor:pointer;">
                                    <input type="checkbox" class="f-izin-jam-cb" value="${n}"> Jam ${n}
                                </label>
                            `).join('')}
                        </div>
                    `;
                } else {
                    listEl.innerHTML = `<span style="color:#64748b;">Tidak ada jam belajar terjadwal pada hari ${escapeHtml(hari)} (izin berlaku seluruh hari).</span>`;
                }
                return;
            }

            if (mode === 'all') {
                listEl.innerHTML = `
                    <div style="font-size:0.74rem;color:#0369a1;margin-bottom:6px;">Semua <strong>${slots.length} jam belajar</strong> hari ${escapeHtml(hari)} akan ditinggalkan:</div>
                    <div style="display:grid;gap:5px;">
                        ${slots.map(s => `
                            <div style="display:flex;align-items:center;justify-content:space-between;background:#fff;border:1px solid #bae6fd;border-radius:9px;padding:7px 10px;font-size:0.78rem;">
                                <span><strong style="color:#0369a1;">Jam ke-${s.jam_ke}</strong> • <strong>${escapeHtml(s.nama_kelas)}</strong></span>
                                <span style="color:#475569;font-size:0.73rem;">${escapeHtml(s.nama_mapel)}</span>
                            </div>
                        `).join('')}
                    </div>
                `;
            } else {
                listEl.innerHTML = `
                    <div style="font-size:0.74rem;color:#0369a1;margin-bottom:6px;">Centang jam belajar yang akan ditinggalkan pada hari ${escapeHtml(hari)}:</div>
                    <div style="display:grid;gap:6px;">
                        ${slots.map(s => `
                            <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff;border:1.5px solid #93c5fd;border-radius:10px;padding:8px 10px;font-size:0.79rem;cursor:pointer;">
                                <span style="display:inline-flex;align-items:center;gap:8px;">
                                    <input type="checkbox" class="f-izin-jam-cb" value="${s.jam_ke}" style="width:17px;height:17px;accent-color:#0284c7;">
                                    <span><strong style="color:#0369a1;">Jam ke-${s.jam_ke}</strong> • <strong>${escapeHtml(s.nama_kelas)}</strong></span>
                                </span>
                                <span style="color:#475569;font-size:0.72rem;">${escapeHtml(s.nama_mapel)}</span>
                            </label>
                        `).join('')}
                    </div>
                `;
            }
        },

        async saveIzin() {
            const tanggal = $('#fIzinTanggal').value;
            const jenis = $('#fIzinJenis').value;
            const catatan = $('#fIzinCatatan').value.trim();
            const jamMode = document.querySelector('input[name="fIzinJamMode"]:checked')?.value || 'all';
            const selectedJams = [];
            if (jamMode === 'selected') {
                document.querySelectorAll('.f-izin-jam-cb:checked').forEach(cb => {
                    const n = parseInt(cb.value, 10);
                    if (n > 0) selectedJams.push(n);
                });
            }
            const btn = $('#btnSaveIzin');
            
            if (!tanggal) { Toast.show('Pilih tanggal izin.', 'error'); return; }
            if (jamMode === 'selected' && !selectedJams.length) { Toast.show('Centang minimal satu Jam Belajar yang akan ditinggalkan.', 'error'); return; }
            if (!jenis) { Toast.show('Pilih jenis izin.', 'error'); return; }
            if (!catatan) { Toast.show('Masukkan keterangan / alasan.', 'error'); return; }
            
            btn.classList.add('loading');
            try {
                const res = await API.post('api/jurnal.php?action=create_izin', {
                    tanggal,
                    jenis,
                    catatan,
                    izin_jam_mode: jamMode,
                    izin_jam_list: selectedJams
                });
                
                if (res.success) {
                    Toast.show(res.message || 'Pengajuan izin berhasil dikirim.');
                    GuruApp.closeModal('izinModal');
                    Pages.loadIzinList();
                } else {
                    Toast.show(res.message || 'Gagal mengirim pengajuan.', 'error');
                }
            } catch(e) {
                Toast.show('Gagal terhubung ke server.', 'error');
            } finally {
                btn.classList.remove('loading');
            }
        },

        shiftAbsenMonth(bulan, delta) {
            const parts = String(bulan || '').split('-');
            if (parts.length !== 2) return;
            const d = new Date(Number(parts[0]), Number(parts[1]) - 1 + delta, 1);
            const next = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
            this.renderAbsen(next);
        },

        async renderAbsen(bulan = null) {
            const content = $('#appContent');
            if (!bulan) {
                const now = new Date();
                bulan = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
            }
            const nowYm = new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0');

            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Rekap Absen</h2>
                                    <div class="subpage-hero-sub">Riwayat kehadiran fingerprint &amp; harian</div>
                                </div>
                            </div>
                        </div>
                        <div class="subpage-hero-bar">
                            <div class="hero-month-picker">
                                <button type="button" class="hero-month-nav" onclick="Pages.shiftAbsenMonth('${bulan}', -1)" aria-label="Bulan sebelumnya">‹</button>
                                <input type="month" id="absenBulan" class="hero-month-input" value="${bulan}" max="${nowYm}" onchange="Pages.renderAbsen(this.value)">
                                <button type="button" class="hero-month-nav" onclick="Pages.shiftAbsenMonth('${bulan}', 1)" ${bulan >= nowYm ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''} aria-label="Bulan berikutnya">›</button>
                            </div>
                        </div>
                    </div>

                    <div id="absenContainer" style="min-height:200px;">
                        <div class="smooth-stat-grid">
                            <div class="skeleton" style="height:62px;border-radius:15px;"></div>
                            <div class="skeleton" style="height:62px;border-radius:15px;"></div>
                            <div class="skeleton" style="height:62px;border-radius:15px;"></div>
                        </div>
                        <div class="skeleton skeleton-card" style="height:74px;border-radius:18px;margin-bottom:10px;"></div>
                        <div class="skeleton skeleton-card" style="height:74px;border-radius:18px;margin-bottom:10px;"></div>
                        <div class="skeleton skeleton-card" style="height:74px;border-radius:18px;"></div>
                    </div>
                </div>
            `;

            try {
                const res = await API.get(`api/absen.php?action=rekap_bulanan&bulan=${bulan}`);
                const container = $('#absenContainer');
                if (!container) return;
                
                if (!res.success) {
                    container.innerHTML = `<div class="smooth-empty" style="color:#dc2626;">${escapeHtml(res.message || 'Gagal memuat absensi.')}</div>`;
                    return;
                }

                if (!res.data.mapped) {
                    container.innerHTML = `
                        <div class="smooth-empty">
                            <div style="width:52px; height:52px; border-radius:16px; background:#fef2f2; color:#ef4444; display:flex; align-items:center; justify-content:center; margin:0 auto 12px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="26"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                            </div>
                            <div style="font-weight:800; color:#1e293b; font-size:0.94rem; margin-bottom:4px;">Belum Terhubung dengan Mesin</div>
                            <div style="font-size:0.78rem; color:#64748b; line-height:1.45;">Hubungi admin untuk menghubungkan akun ini dengan ID Mesin Fingerprint Anda.</div>
                        </div>
                    `;
                    return;
                }

                const logs = res.data.logs || [];
                if (logs.length === 0) {
                    container.innerHTML = `
                        <div class="smooth-empty">
                            <div style="font-size:1.9rem; margin-bottom:6px;">🗓️</div>
                            <div style="font-weight:800; color:#1e293b; font-size:0.92rem;">Belum Ada Data Kehadiran</div>
                            <div style="font-size:0.76rem; color:#64748b; margin-top:4px;">Tidak ada riwayat absensi tercatat pada bulan ini.</div>
                        </div>
                    `;
                    return;
                }

                const cntHadir = Number(res.data.stats?.hadir ?? logs.filter(l => ['H', 'T', 'DNS', 'D'].includes(l.status)).length);
                const cntTerlambat = logs.filter(l => l.status === 'T').length;
                const cntLain = logs.filter(l => ['S', 'I', 'A', 'TA'].includes(l.status)).length;
                const cntTepat = Math.max(0, cntHadir - cntTerlambat);

                const statusMap = {
                    H:   { label: 'Tepat Waktu', bg: '#ecfdf5', fg: '#047857', accent: '#10b981' },
                    T:   { label: 'Terlambat',   bg: '#fffbeb', fg: '#b45309', accent: '#f59e0b' },
                    DNS: { label: 'Dinas Luar',  bg: '#eff6ff', fg: '#1d4ed8', accent: '#3b82f6' },
                    D:   { label: 'Dinas Luar',  bg: '#eff6ff', fg: '#1d4ed8', accent: '#3b82f6' },
                    I:   { label: 'Izin',        bg: '#f0f9ff', fg: '#0369a1', accent: '#0284c7' },
                    S:   { label: 'Sakit',       bg: '#f5f3ff', fg: '#6d28d9', accent: '#7c3aed' },
                    A:   { label: 'Alpha',       bg: '#fef2f2', fg: '#dc2626', accent: '#ef4444' },
                    TA:  { label: 'Tanpa Absen', bg: '#fef2f2', fg: '#dc2626', accent: '#ef4444' }
                };
                const hariSingkat = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

                let html = `
                    <div class="smooth-stat-grid">
                        <div class="smooth-stat-box" style="background:#f0fdf4;border-color:#bbf7d0;">
                            <div class="smooth-stat-num" style="color:#15803d;">${cntHadir}</div>
                            <div class="smooth-stat-lbl" style="color:#15803d;">Total Hadir</div>
                        </div>
                        <div class="smooth-stat-box" style="background:${cntTerlambat > 0 ? '#fffbeb' : '#fff'};border-color:${cntTerlambat > 0 ? '#fde68a' : '#e2e8f0'};">
                            <div class="smooth-stat-num" style="color:${cntTerlambat > 0 ? '#d97706' : '#0f172a'};">${cntTerlambat}</div>
                            <div class="smooth-stat-lbl" style="color:${cntTerlambat > 0 ? '#b45309' : '#475569'};">Terlambat</div>
                        </div>
                        <div class="smooth-stat-box" style="background:${cntLain > 0 ? '#fef2f2' : '#eff6ff'};border-color:${cntLain > 0 ? '#fecaca' : '#bfdbfe'};">
                            <div class="smooth-stat-num" style="color:${cntLain > 0 ? '#dc2626' : '#1d4ed8'};">${cntLain > 0 ? cntLain : cntTepat}</div>
                            <div class="smooth-stat-lbl" style="color:${cntLain > 0 ? '#dc2626' : '#1e40af'};">${cntLain > 0 ? 'Izin/S/A' : 'Tepat Waktu'}</div>
                        </div>
                    </div>
                `;

                logs.forEach(log => {
                    const st = statusMap[log.status] || statusMap.H;
                    const dtObj = new Date(log.tanggal + 'T00:00:00');
                    const dayNum = isNaN(dtObj.getTime()) ? '--' : String(dtObj.getDate()).padStart(2, '0');
                    const dayName = isNaN(dtObj.getTime()) ? '' : hariSingkat[dtObj.getDay()];
                    const hasIst = log.jam_istirahat && log.jam_istirahat !== '-';

                    html += `
                        <div class="smooth-card" style="padding:12px 13px; display:flex; align-items:center; gap:12px;">
                            <div style="width:46px; height:48px; border-radius:13px; background:${st.bg}; border:1px solid ${st.accent}33; display:flex; flex-direction:column; align-items:center; justify-content:center; flex-shrink:0;">
                                <span style="font-size:0.64rem; font-weight:800; color:${st.fg}; text-transform:uppercase; line-height:1;">${dayName}</span>
                                <span style="font-family:var(--font-heading); font-size:1.05rem; font-weight:900; color:${st.fg}; line-height:1.2;">${dayNum}</span>
                            </div>
                            <div style="flex:1; min-width:0;">
                                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px;">
                                    <div style="font-size:0.82rem; font-weight:800; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${formatTanggal(log.tanggal)}</div>
                                    <span style="font-size:0.66rem; font-weight:800; padding:2px 8px; border-radius:99px; background:${st.bg}; color:${st.fg}; white-space:nowrap; flex-shrink:0;">${st.label}</span>
                                </div>
                                <div style="display:flex; flex-wrap:wrap; gap:6px; font-size:0.72rem; font-weight:700;">
                                    <span style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:8px; background:#ecfdf5; color:#047857;">
                                        🟢 Masuk: <strong>${escapeHtml(log.jam_masuk || '-')}</strong>
                                    </span>
                                    ${hasIst ? `<span style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:8px; background:#f0f9ff; color:#0369a1;">☕ ${escapeHtml(log.jam_istirahat)}</span>` : ''}
                                    <span style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:8px; background:#fffbeb; color:#b45309;">
                                        🟠 Pulang: <strong>${escapeHtml(log.jam_pulang || '-')}</strong>
                                    </span>
                                </div>
                            </div>
                        </div>
                    `;
                });

                container.innerHTML = html;

            } catch(e) {
                const container = $('#absenContainer');
                if (container) container.innerHTML = `<div class="smooth-empty" style="color:#dc2626;">Gagal memuat riwayat kehadiran.</div>`;
            }
        },

        // =============================================
        // DOKUMEN PERANGKAT (RPP, MODUL AJAR, DLL)
        // =============================================
        _dokumenListCache: [],
        _dokumenTypesCache: [],
        _dokumenCurrentFilter: 'all',
        _dokumenCurrentTypeFilter: 'all',
        _dokumenSearchQuery: '',

        async renderDokumen() {
            const content = $('#appContent');
            if (!content) return;

            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Perangkat Ajar</h2>
                                    <div class="subpage-hero-sub">Upload RPP, Modul Ajar, Silabus &amp; Administrasi</div>
                                </div>
                            </div>
                            <div class="subpage-hero-actions">
                                <button type="button" class="subpage-glass-btn solid" onclick="GuruApp.openUploadDokumenModal()">+ Upload</button>
                            </div>
                        </div>
                    </div>

                    <!-- Counter Stats -->
                    <div class="dokumen-stat-grid" id="dokumenStatsContainer">
                        <div class="dokumen-stat-card">
                            <div class="dokumen-stat-icon" style="background:#eff6ff; color:#2563eb;">📁</div>
                            <div class="dokumen-stat-info">
                                <div class="dokumen-stat-num" id="dokStatTotal">0</div>
                                <div class="dokumen-stat-lbl">Total Dokumen</div>
                            </div>
                        </div>
                        <div class="dokumen-stat-card">
                            <div class="dokumen-stat-icon" style="background:#fffbeb; color:#d97706;">⏳</div>
                            <div class="dokumen-stat-info">
                                <div class="dokumen-stat-num" id="dokStatPending" style="color:#d97706;">0</div>
                                <div class="dokumen-stat-lbl">Menunggu</div>
                            </div>
                        </div>
                        <div class="dokumen-stat-card">
                            <div class="dokumen-stat-icon" style="background:#f0fdf4; color:#16a34a;">✅</div>
                            <div class="dokumen-stat-info">
                                <div class="dokumen-stat-num" id="dokStatApproved" style="color:#16a34a;">0</div>
                                <div class="dokumen-stat-lbl">Disetujui</div>
                            </div>
                        </div>
                        <div class="dokumen-stat-card">
                            <div class="dokumen-stat-icon" style="background:#fef2f2; color:#dc2626;">❌</div>
                            <div class="dokumen-stat-info">
                                <div class="dokumen-stat-num" id="dokStatRejected" style="color:#dc2626;">0</div>
                                <div class="dokumen-stat-lbl">Ditolak</div>
                            </div>
                        </div>
                    </div>

                    <!-- Search & Type Filter Bar -->
                    <div style="display:flex; gap:10px; margin-bottom:12px; flex-wrap:wrap;">
                        <div style="flex:1; min-width:180px;">
                            <select class="jurnal-form-input" id="dokumenTypeFilterSelect" onchange="GuruApp.filterDokumenByType(this.value)" style="width:100%; border:1.5px solid #cbd5e1; border-radius:12px; padding:9px 12px; font-size:0.8rem; background:white; font-family:inherit;">
                                <option value="all">Semua Jenis Perangkat</option>
                            </select>
                        </div>
                        <div style="flex:1; min-width:180px;">
                            <input type="text" class="jurnal-form-input" id="dokumenSearchInput" placeholder="🔍 Cari judul dokumen..." oninput="GuruApp.searchDokumen(this.value)" style="width:100%; border:1.5px solid #cbd5e1; border-radius:12px; padding:9px 12px; font-size:0.8rem; background:white; font-family:inherit;">
                        </div>
                    </div>

                    <!-- Filter Tabs -->
                    <div class="dokumen-filter-tabs" id="dokumenFilterTabs">
                        <button class="dokumen-filter-btn active" data-filter="all" onclick="GuruApp.filterDokumen('all')">
                            Semua (<span id="countFilterAll">0</span>)
                        </button>
                        <button class="dokumen-filter-btn" data-filter="pending" onclick="GuruApp.filterDokumen('pending')">
                            ⏳ Menunggu (<span id="countFilterPending">0</span>)
                        </button>
                        <button class="dokumen-filter-btn" data-filter="approved" onclick="GuruApp.filterDokumen('approved')">
                            ✅ Disetujui (<span id="countFilterApproved">0</span>)
                        </button>
                        <button class="dokumen-filter-btn" data-filter="rejected" onclick="GuruApp.filterDokumen('rejected')">
                            ❌ Ditolak (<span id="countFilterRejected">0</span>)
                        </button>
                    </div>

                    <!-- Document Cards List -->
                    <div id="dokumenCardsList">
                        <div class="skeleton skeleton-card" style="height:110px; margin-bottom:12px;"></div>
                        <div class="skeleton skeleton-card" style="height:110px; margin-bottom:12px;"></div>
                    </div>
                </div>
            `;

            this._dokumenCurrentFilter = 'all';
            this._dokumenCurrentTypeFilter = 'all';
            this._dokumenSearchQuery = '';
            this.loadDokumenTypes();
            this.loadDokumenList();
        },

        async loadDokumenTypes() {
            try {
                const res = await API.get('api/dokumen.php?action=types');
                if (res && res.success && Array.isArray(res.data)) {
                    this._dokumenTypesCache = res.data;
                    const select = $('#dokumenTypeFilterSelect');
                    if (select) {
                        let opts = '<option value="all">Semua Jenis Perangkat</option>';
                        res.data.forEach(t => {
                            opts += `<option value="${escapeHtml(t.nama_tipe)}">${escapeHtml(t.nama_tipe)}</option>`;
                        });
                        select.innerHTML = opts;
                        select.value = this._dokumenCurrentTypeFilter || 'all';
                    }
                }
            } catch (e) {
                console.warn('Gagal memuat jenis dokumen:', e);
            }
        },

        async loadDokumenList() {
            const container = $('#dokumenCardsList');
            if (!container) return;

            try {
                const res = await API.get('api/dokumen.php?action=list');
                if (res.success) {
                    this._dokumenListCache = res.data.documents || [];
                    const summary = res.data.summary || { total: 0, pending: 0, approved: 0, rejected: 0 };

                    // Update stats
                    const elTotal = $('#dokStatTotal');
                    const elPending = $('#dokStatPending');
                    const elApproved = $('#dokStatApproved');
                    const elRejected = $('#dokStatRejected');
                    if (elTotal) elTotal.textContent = summary.total;
                    if (elPending) elPending.textContent = summary.pending;
                    if (elApproved) elApproved.textContent = summary.approved;
                    if (elRejected) elRejected.textContent = summary.rejected;

                    // Update filter badges
                    const cAll = $('#countFilterAll');
                    const cPending = $('#countFilterPending');
                    const cApproved = $('#countFilterApproved');
                    const cRejected = $('#countFilterRejected');
                    if (cAll) cAll.textContent = summary.total;
                    if (cPending) cPending.textContent = summary.pending;
                    if (cApproved) cApproved.textContent = summary.approved;
                    if (cRejected) cRejected.textContent = summary.rejected;

                    this.renderDokumenCards();
                } else {
                    container.innerHTML = `
                        <div class="empty-state">
                            <div class="empty-state-title">Gagal Memuat</div>
                            <div class="empty-state-desc">${escapeHtml(res.message || 'Gagal mengambil daftar dokumen.')}</div>
                        </div>
                    `;
                }
            } catch (e) {
                container.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-state-title">Gagal Terhubung</div>
                        <div class="empty-state-desc">Tidak dapat terhubung ke server.</div>
                    </div>
                `;
            }
        },

        filterDokumen(status) {
            this._dokumenCurrentFilter = status;
            $$('.dokumen-filter-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.filter === status);
            });
            this.renderDokumenCards();
        },

        filterDokumenByType(type) {
            this._dokumenCurrentTypeFilter = type;
            this.renderDokumenCards();
        },

        searchDokumen(query) {
            this._dokumenSearchQuery = (query || '').toLowerCase().trim();
            this.renderDokumenCards();
        },

        renderDokumenCards() {
            const container = $('#dokumenCardsList');
            if (!container) return;

            const allDocs = this._dokumenListCache || [];
            const filter = this._dokumenCurrentFilter;
            const typeFilter = this._dokumenCurrentTypeFilter;
            const search = this._dokumenSearchQuery;

            const filteredDocs = allDocs.filter(d => {
                if (filter !== 'all' && d.status !== filter) return false;
                if (typeFilter !== 'all' && (d.tipe_dokumen || '').trim().toLowerCase() !== typeFilter.trim().toLowerCase()) return false;
                if (search) {
                    const haystack = [d.judul, d.tipe_dokumen].filter(Boolean).join(' ').toLowerCase();
                    if (!haystack.includes(search)) return false;
                }
                return true;
            });

            if (filteredDocs.length === 0) {
                let msg = 'Belum ada dokumen yang diunggah.';
                if (search || typeFilter !== 'all') msg = 'Tidak ada dokumen yang cocok dengan filter / pencarian.';
                else if (filter === 'pending') msg = 'Tidak ada dokumen yang menunggu persetujuan.';
                else if (filter === 'approved') msg = 'Belum ada dokumen yang disetujui.';
                else if (filter === 'rejected') msg = 'Tidak ada dokumen yang ditolak.';

                container.innerHTML = `
                    <div class="empty-state" style="background:white; border-radius:18px; padding:40px 20px; text-align:center; box-shadow:var(--shadow-sm); border:1.5px solid #f1f5f9;">
                        <div style="font-size:2.5rem; margin-bottom:12px;">📂</div>
                        <div class="empty-state-title" style="font-size:1rem; font-weight:700; color:var(--text-primary);">Belum Ada Dokumen</div>
                        <div class="empty-state-desc" style="font-size:0.8rem; color:var(--text-secondary); margin-top:4px;">${msg}</div>
                        ${filter === 'all' && typeFilter === 'all' && !search ? `
                            <button class="btn btn-sm btn-primary" onclick="GuruApp.openUploadDokumenModal()" style="margin-top:14px; border-radius:10px; font-weight:700; font-size:0.75rem;">
                                + Upload Dokumen Sekarang
                            </button>
                        ` : ''}
                    </div>
                `;
                return;
            }

            container.innerHTML = filteredDocs.map(d => {
                // File icon & background
                const ext = (d.file_ext || '').toLowerCase();
                let fileIcon = '📄', iconBg = '#f1f5f9', iconColor = '#475569';
                if (ext === 'pdf') { fileIcon = '📕'; iconBg = '#fee2e2'; iconColor = '#dc2626'; }
                else if (['doc', 'docx'].includes(ext)) { fileIcon = '📘'; iconBg = '#eff6ff'; iconColor = '#2563eb'; }
                else if (['xls', 'xlsx'].includes(ext)) { fileIcon = '📗'; iconBg = '#f0fdf4'; iconColor = '#16a34a'; }
                else if (['ppt', 'pptx'].includes(ext)) { fileIcon = '📙'; iconBg = '#fff7ed'; iconColor = '#ea580c'; }
                else if (['zip', 'rar'].includes(ext)) { fileIcon = '📦'; iconBg = '#f5f3ff'; iconColor = '#7c3aed'; }

                // Status configuration
                let statusCls = 'status-pending', statusIcon = '⏳', statusLabel = 'Menunggu';
                if (d.status === 'approved') {
                    statusCls = 'status-approved';
                    statusIcon = '✅';
                    statusLabel = 'Disetujui';
                } else if (d.status === 'rejected') {
                    statusCls = 'status-rejected';
                    statusIcon = '❌';
                    statusLabel = 'Ditolak';
                }

                // File size format
                let sizeStr = '';
                if (d.file_size) {
                    const kb = Math.round(d.file_size / 1024);
                    sizeStr = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
                }

                // Download URL
                const downloadUrl = BASE_URL + d.file_path;

                // Catatan admin rejection box
                const catatanBox = (d.status === 'rejected' && d.catatan_admin) ? `
                    <div class="dokumen-catatan-box">
                        <strong>📝 Catatan Kurikulum:</strong><br>
                        ${escapeHtml(d.catatan_admin)}
                    </div>
                ` : '';

                // Can delete only if not approved
                const canDelete = (d.status !== 'approved');

                return `
                    <div class="dokumen-card">
                        <div class="dokumen-card-header">
                            <div class="dokumen-file-icon" style="background:${iconBg}; color:${iconColor};">
                                ${fileIcon}
                            </div>
                            <div class="dokumen-card-main">
                                <div class="dokumen-card-title">${escapeHtml(d.judul)}</div>
                                <div class="dokumen-card-tags">
                                    <span class="dokumen-tag" style="background:#f1f5f9; color:#334155;">
                                        📋 ${escapeHtml(d.tipe_dokumen)}
                                    </span>
                                    <span class="dokumen-tag" style="background:#f8fafc; color:#64748b; border:1px solid #e2e8f0;">
                                        📅 ${formatTanggal(d.created_at ? d.created_at.split(' ')[0] : '')}
                                    </span>
                                    ${sizeStr ? `
                                        <span class="dokumen-tag" style="background:#f8fafc; color:#64748b;">
                                            ${sizeStr}
                                        </span>
                                    ` : ''}
                                </div>
                            </div>
                            <div class="dokumen-status-badge ${statusCls}">
                                <span>${statusIcon}</span>
                                <span>${statusLabel}</span>
                            </div>
                        </div>

                        ${catatanBox}

                        <div class="dokumen-card-footer">
                            <a href="${downloadUrl}" target="_blank" download class="btn btn-sm" style="background:#eff6ff; color:#2563eb; border:1px solid #bfdbfe; border-radius:10px; padding:6px 12px; font-weight:700; font-size:0.75rem; display:inline-flex; align-items:center; gap:6px; text-decoration:none;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                <span>Unduh Berkas</span>
                            </a>
                            ${canDelete ? `
                                <button class="btn btn-sm" onclick="GuruApp.confirmDeleteDokumen(${d.id}, '${escapeHtml(d.judul).replace(/'/g, "\\'")}')" style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; padding:6px 12px; font-weight:700; font-size:0.75rem; display:inline-flex; align-items:center; gap:6px;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                    <span>Hapus</span>
                                </button>
                            ` : `
                                <span style="font-size:0.72rem; color:#16a34a; font-weight:700; display:flex; align-items:center; gap:4px;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><polyline points="20 6 9 17 4 12"/></svg> Terverifikasi
                                </span>
                            `}
                        </div>
                    </div>
                `;
            }).join('');
        },

        async openUploadDokumenModal() {
            // Load types dynamically from backend API (acad_document_types)
            let types = this._dokumenTypesCache || [];
            if (!types.length) {
                try {
                    const res = await API.get('api/dokumen.php?action=types');
                    if (res && res.success && Array.isArray(res.data) && res.data.length > 0) {
                        types = res.data;
                        this._dokumenTypesCache = types;
                    }
                } catch(e) {
                    console.warn('Gagal memuat jenis dokumen:', e);
                }
            }

            if (!types.length) {
                types = [
                    { nama_tipe: 'RPP', deskripsi: 'Rencana Pelaksanaan Pembelajaran' },
                    { nama_tipe: 'Modul Ajar', deskripsi: 'Modul Ajar Kurikulum Merdeka' },
                    { nama_tipe: 'Silabus', deskripsi: 'Silabus Pembelajaran' },
                    { nama_tipe: 'Prota / Promes', deskripsi: 'Program Tahunan & Semester' },
                    { nama_tipe: 'ATP', deskripsi: 'Alur Tujuan Pembelajaran' },
                    { nama_tipe: 'CP', deskripsi: 'Capaian Pembelajaran' },
                    { nama_tipe: 'Bahan Ajar', deskripsi: 'Bahan Ajar / Materi Pembelajaran' },
                    { nama_tipe: 'Lainnya', deskripsi: 'Dokumen Lainnya' }
                ];
            }

            const typeOptions = types.map(t => {
                const desc = t.deskripsi ? ` (${escapeHtml(t.deskripsi)})` : '';
                return `<option value="${escapeHtml(t.nama_tipe)}">${escapeHtml(t.nama_tipe)}${desc}</option>`;
            }).join('');

            const overlay = document.createElement('div');
            overlay.className = 'guru-modal-overlay';
            overlay.id = 'uploadDokumenModal';
            overlay.innerHTML = `
                <div class="guru-modal" style="animation:slideUp 0.3s ease-out; max-width:480px;">
                    <div class="guru-modal-header">
                        <div>
                            <h4 style="margin:0; font-size:1.05rem; font-weight:800; font-family:var(--font-heading);">Upload Dokumen Perangkat</h4>
                            <p style="margin:2px 0 0; font-size:0.75rem; color:var(--text-secondary);">RPP, Modul Ajar, Silabus, dll</p>
                        </div>
                        <button class="guru-modal-close" onclick="GuruApp.closeModal('uploadDokumenModal')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" width="20" height="20"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                    <div class="guru-modal-body" style="padding:18px 20px;">
                        <form id="formUploadDokumen" onsubmit="GuruApp.submitUploadDokumen(event)">
                            <div class="jurnal-form-group" style="margin-bottom:14px;">
                                <label class="jurnal-form-label" style="font-weight:700; font-size:0.8rem; color:var(--text-primary); margin-bottom:6px; display:block;">
                                    Judul Dokumen <span style="color:#ef4444;">*</span>
                                </label>
                                <input type="text" class="jurnal-form-input" id="dokumenJudulInput" placeholder="Contoh: Modul Ajar Bhs. Indonesia Bab 1 Kelas 12" required style="width:100%; border:1.5px solid #cbd5e1; border-radius:12px; padding:10px 12px; font-size:0.85rem; font-family:inherit;">
                            </div>

                            <div class="jurnal-form-group" style="margin-bottom:14px;">
                                <label class="jurnal-form-label" style="font-weight:700; font-size:0.8rem; color:var(--text-primary); margin-bottom:6px; display:block;">
                                    Tipe / Jenis Perangkat <span style="color:#ef4444;">*</span>
                                </label>
                                <select class="jurnal-form-input" id="dokumenTipeSelect" required style="width:100%; border:1.5px solid #cbd5e1; border-radius:12px; padding:10px 12px; font-size:0.85rem; font-family:inherit; background:white;">
                                    <option value="">-- Pilih Jenis Perangkat --</option>
                                    ${typeOptions}
                                </select>
                            </div>

                            <div class="jurnal-form-group" style="margin-bottom:16px;">
                                <label class="jurnal-form-label" style="font-weight:700; font-size:0.8rem; color:var(--text-primary); margin-bottom:6px; display:block;">
                                    Pilih Berkas File <span style="color:#ef4444;">*</span>
                                </label>
                                <input type="file" id="dokumenFileInput" accept=".pdf,application/pdf" style="display:none;" onchange="GuruApp.onDokumenFileSelect(this)" required>
                                
                                <label class="dokumen-dropzone" id="dokumenDropzone" for="dokumenFileInput" style="cursor:pointer; display:flex;">
                                    <div style="font-size:2.2rem; line-height:1; pointer-events:none;">📤</div>
                                    <div style="font-weight:700; font-size:0.875rem; color:#1e293b; pointer-events:none;" id="dokumenFileLabel">
                                        Klik untuk memilih berkas PDF
                                    </div>
                                    <div style="font-size:0.72rem; color:#64748b; pointer-events:none;" id="dokumenFileSubLabel">
                                        Hanya format PDF (Maks 15MB)
                                    </div>
                                </label>
                            </div>

                            <div style="background:#eff6ff; border-radius:12px; padding:10px 12px; font-size:0.75rem; color:#1e40af; margin-bottom:18px; display:flex; align-items:center; gap:8px;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                                <span>Dokumen yang diunggah akan masuk ke modul Kurikulum untuk diverifikasi dan disetujui.</span>
                            </div>

                            <button type="submit" class="btn btn-primary btn-block" id="btnSubmitUploadDokumen" style="border-radius:12px; padding:12px; font-weight:700; font-size:0.875rem;">
                                <span class="btn-label">Unggah Dokumen</span>
                            </button>
                        </form>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);

            // Drag and drop event handling
            const dropzone = overlay.querySelector('#dokumenDropzone');
            const fileInput = overlay.querySelector('#dokumenFileInput');
            if (dropzone && fileInput) {
                ['dragenter', 'dragover'].forEach(eventName => {
                    dropzone.addEventListener(eventName, (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        dropzone.classList.add('dragover');
                    });
                });
                ['dragleave', 'drop'].forEach(eventName => {
                    dropzone.addEventListener(eventName, (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        dropzone.classList.remove('dragover');
                    });
                });
                dropzone.addEventListener('drop', (e) => {
                    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                        fileInput.files = e.dataTransfer.files;
                        Pages.onDokumenFileSelect(fileInput);
                    }
                });
            }
        },

        onDokumenFileSelect(input) {
            const file = input?.files?.[0];
            const labelEl = $('#dokumenFileLabel');
            const subLabelEl = $('#dokumenFileSubLabel');
            const dropzone = $('#dokumenDropzone');
            const resetSelection = () => {
                if (labelEl) labelEl.textContent = 'Klik untuk memilih berkas PDF';
                if (subLabelEl) subLabelEl.textContent = 'Hanya format PDF (Maks 15MB)';
                if (dropzone) dropzone.style.borderColor = '#93c5fd';
            };

            if (file) {
                if (!file.name.toLowerCase().endsWith('.pdf')) {
                    input.value = '';
                    resetSelection();
                    Toast.show('Hanya file PDF yang diperbolehkan untuk diunggah.', 'error');
                    return;
                }
                if (file.size > 15 * 1024 * 1024) {
                    input.value = '';
                    resetSelection();
                    Toast.show('Ukuran file terlalu besar. Maksimal ukuran file PDF adalah 15MB.', 'error');
                    return;
                }
                const kb = Math.round(file.size / 1024);
                const sizeText = kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
                if (labelEl) labelEl.innerHTML = `<span style="color:#2563eb;">📄 ${escapeHtml(file.name)}</span>`;
                if (subLabelEl) subLabelEl.textContent = `Ukuran: ${sizeText}`;
                if (dropzone) dropzone.style.borderColor = '#2563eb';
            } else {
                resetSelection();
            }
        },

        async submitUploadDokumen(e) {
            e.preventDefault();
            const judul = $('#dokumenJudulInput')?.value.trim();
            const tipe = $('#dokumenTipeSelect')?.value;
            const fileInput = $('#dokumenFileInput');
            const file = fileInput?.files[0];
            const btn = $('#btnSubmitUploadDokumen');

            if (!judul) { Toast.show('Judul dokumen wajib diisi.', 'error'); return; }
            if (!tipe) { Toast.show('Pilih tipe dokumen.', 'error'); return; }
            if (!file) { Toast.show('Silakan pilih berkas PDF yang ingin diunggah.', 'error'); return; }
            if (!file.name.toLowerCase().endsWith('.pdf')) {
                Toast.show('Hanya file PDF yang diperbolehkan untuk diunggah.', 'error');
                return;
            }
            if (file.size > 15 * 1024 * 1024) {
                Toast.show('Ukuran file terlalu besar. Maksimal ukuran file PDF adalah 15MB.', 'error');
                return;
            }

            const formData = new FormData();
            formData.append('judul', judul);
            formData.append('tipe_dokumen', tipe);
            formData.append('file', file);

            btn?.classList.add('loading');
            try {
                const res = await API.upload('api/dokumen.php?action=upload', formData);
                if (res.success) {
                    Toast.show(res.message || 'Dokumen berhasil diunggah!', 'success');
                    GuruApp.closeModal('uploadDokumenModal');
                    if (Router.currentPage === 'dokumen') {
                        Pages.loadDokumenList();
                    }
                } else {
                    Toast.show(res.message || 'Gagal mengunggah dokumen.', 'error');
                }
            } catch (err) {
                Toast.show('Terjadi kesalahan saat mengunggah file.', 'error');
            } finally {
                btn?.classList.remove('loading');
            }
        },

        confirmDeleteDokumen(id, title) {
            const overlay = document.createElement('div');
            overlay.className = 'confirm-dialog-overlay';
            overlay.id = 'confirmDeleteDokumen';
            overlay.innerHTML = `
                <div class="confirm-dialog">
                    <div class="confirm-dialog-icon danger">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </div>
                    <h4>Hapus Dokumen?</h4>
                    <p style="font-size:0.8rem; margin:6px 0 16px; color:#64748b;">Apakah Anda yakin ingin menghapus dokumen <strong>"${escapeHtml(title)}"</strong>?</p>
                    <div class="confirm-dialog-buttons">
                        <button class="btn btn-ghost" onclick="GuruApp.closeModal('confirmDeleteDokumen')">Batal</button>
                        <button class="btn btn-danger" id="btnDoDeleteDokumen" onclick="GuruApp.doDeleteDokumen(${id})">
                            <span class="btn-label">Hapus</span>
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
        },

        async doDeleteDokumen(id) {
            const btn = $('#btnDoDeleteDokumen');
            btn?.classList.add('loading');
            try {
                const res = await API.post('api/dokumen.php?action=delete', { id });
                if (res.success) {
                    Toast.show('Dokumen berhasil dihapus.', 'success');
                    GuruApp.closeModal('confirmDeleteDokumen');
                    Pages.loadDokumenList();
                } else {
                    Toast.show(res.message || 'Gagal menghapus dokumen.', 'error');
                }
            } catch (err) {
                Toast.show('Gagal terhubung ke server.', 'error');
            } finally {
                btn?.classList.remove('loading');
            }
        },

        // --- EKSKUR / PENGEMBANGAN DIRI PAGE ---
        _ekskurState: {
            items: [],
            selectedId: 0,
            subTab: 'approval',
            membersData: null,
            journalsData: null,
            rekapData: null
        },

        async renderEkskur() {
            const content = $('#appContent');
            if (!content) return;
            content.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Ekskur</h2>
                                    <div class="subpage-hero-sub">Pengembangan Diri, Jurnal &amp; Nilai Semester</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div id="guruEkskurContainer">
                        <div class="skeleton skeleton-card" style="height:110px; margin-bottom:12px; border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="height:160px; border-radius:18px;"></div>
                    </div>
                </div>
            `;
            await this.loadGuruEkskurList();
        },

        async loadGuruEkskurList() {
            const box = $('#guruEkskurContainer');
            if (!box) return;
            try {
                const res = await API.get('api/ekskur.php?action=list');
                if (!res.success) {
                    box.innerHTML = `<div style="background:#fff;border-radius:16px;padding:24px;text-align:center;color:#ef4444;">${escapeHtml(res.message || 'Gagal memuat data ekskur.')}</div>`;
                    return;
                }
                const items = (res.data && res.data.items) ? res.data.items : [];
                this._ekskurState.items = items;

                if (!items.length) {
                    box.innerHTML = `
                        <div style="background:#fff; border-radius:18px; padding:32px 20px; text-align:center; border:1px solid #e2e8f0;">
                            <div style="font-size:2.4rem; margin-bottom:8px;">⭐</div>
                            <div style="font-weight:800; font-size:1rem; color:#0f172a; margin-bottom:6px;">Belum Ada Ekskur yang Dibina</div>
                            <div style="font-size:0.82rem; color:#64748b; line-height:1.5;">Anda belum ditetapkan sebagai pembina ekskur pada tahun ajaran aktif. Hubungi Admin E-Academic untuk penetapan pembina ekskur.</div>
                        </div>
                    `;
                    return;
                }

                if (!this._ekskurState.selectedId || !items.some(i => i.id === this._ekskurState.selectedId)) {
                    this._ekskurState.selectedId = items[0].id;
                }

                this._renderGuruEkskurWorkspace();
            } catch (e) {
                box.innerHTML = `<div style="background:#fff;border-radius:16px;padding:24px;text-align:center;color:#ef4444;">Tidak dapat terhubung ke server.</div>`;
            }
        },

        _renderGuruEkskurWorkspace() {
            const box = $('#guruEkskurContainer');
            if (!box) return;
            const st = this._ekskurState;
            const items = st.items || [];
            const active = items.find(i => i.id === st.selectedId) || items[0];

            const selectorCards = items.map(it => {
                const isSel = it.id === active.id;
                const pct = it.kuota > 0 ? Math.min(100, Math.round((it.terpakai / it.kuota) * 100)) : 0;
                return `
                    <div onclick="Pages.selectGuruEkskur(${it.id})" style="min-width:210px; flex:1; background:${isSel ? 'linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%)' : '#fff'}; color:${isSel ? '#fff' : '#0f172a'}; border-radius:16px; padding:14px; border:1.5px solid ${isSel ? '#1e3a8a' : '#e2e8f0'}; cursor:pointer; box-shadow:var(--shadow-sm); position:relative;">
                        ${it.pending_count > 0 ? `<span style="position:absolute; top:10px; right:10px; background:#ef4444; color:#fff; font-size:0.65rem; font-weight:800; padding:2px 7px; border-radius:99px;">${it.pending_count} Pending</span>` : ''}
                        <div style="font-weight:800; font-size:0.95rem; padding-right:55px; margin-bottom:4px;">${escapeHtml(it.nama_ekskur)}</div>
                        <div style="font-size:0.74rem; opacity:0.85; margin-bottom:8px;">Peserta: <strong>${it.terpakai}/${it.kuota}</strong> (Sisa ${it.sisa}) &bull; ${it.total_kegiatan} kegiatan</div>
                        <div style="height:5px; background:${isSel ? 'rgba(255,255,255,0.2)' : '#e2e8f0'}; border-radius:99px; overflow:hidden;">
                            <div style="height:100%; width:${pct}%; background:${pct >= 100 ? '#f87171' : '#34d399'};"></div>
                        </div>
                    </div>
                `;
            }).join('');

            const tabBtnStyle = (tab) => st.subTab === tab
                ? 'flex:1; padding:10px 8px; border:none; border-radius:12px; background:var(--primary); color:#fff; font-weight:700; font-size:0.78rem; cursor:pointer;'
                : 'flex:1; padding:10px 8px; border:none; border-radius:12px; background:transparent; color:#475569; font-weight:700; font-size:0.78rem; cursor:pointer;';

            box.innerHTML = `
                <div style="display:flex; gap:10px; overflow-x:auto; padding-bottom:4px; margin-bottom:14px;">
                    ${selectorCards}
                </div>

                <div style="display:grid; grid-template-columns:repeat(4,1fr); gap:4px; background:#f1f5f9; padding:5px; border-radius:14px; margin-bottom:14px;">
                    <button type="button" style="${tabBtnStyle('approval')}" onclick="Pages.switchGuruEkskurTab('approval')">
                        Approval ${active.pending_count > 0 ? `(${active.pending_count})` : ''}
                    </button>
                    <button type="button" style="${tabBtnStyle('jurnal')}" onclick="Pages.switchGuruEkskurTab('jurnal')">
                        Jurnal
                    </button>
                    <button type="button" style="${tabBtnStyle('nilai')}" onclick="Pages.switchGuruEkskurTab('nilai')">
                        Nilai
                    </button>
                    <button type="button" style="${tabBtnStyle('rekap')}" onclick="Pages.switchGuruEkskurTab('rekap')">
                        Rekap
                    </button>
                </div>

                <div id="guruEkskurSubBody">
                    <div class="skeleton skeleton-card" style="height:160px;"></div>
                </div>
            `;

            this._loadGuruEkskurSubTab();
        },

        selectGuruEkskur(id) {
            this._ekskurState.selectedId = Number(id);
            this._renderGuruEkskurWorkspace();
        },

        switchGuruEkskurTab(tab) {
            this._ekskurState.subTab = tab;
            this._renderGuruEkskurWorkspace();
        },

        async _loadGuruEkskurSubTab() {
            const sub = $('#guruEkskurSubBody');
            if (!sub) return;
            const eid = this._ekskurState.selectedId;
            const tab = this._ekskurState.subTab;

            if (tab === 'approval') {
                const res = await API.get(`api/ekskur.php?action=members&ekskur_id=${eid}`);
                if (!res.success) {
                    sub.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;color:#ef4444;">${escapeHtml(res.message || 'Gagal memuat anggota.')}</div>`;
                    return;
                }
                this._ekskurState.membersData = res.data;
                const d = res.data;
                const pending = d.pending || [];
                const approved = d.approved || [];
                const rejected = d.rejected || [];

                const pendingHtml = pending.length ? pending.map(m => `
                    <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:14px; padding:12px 14px; margin-bottom:10px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                            <div>
                                <div style="font-weight:800; font-size:0.9rem; color:#0f172a;">${escapeHtml(m.nama)}</div>
                                <div style="font-size:0.75rem; color:#64748b;">NIS: ${escapeHtml(m.nis || '-')} &bull; Kelas ${escapeHtml(m.kelas || '-')}</div>
                                ${m.catatan_daftar ? `<div style="font-size:0.76rem; color:#92400e; margin-top:4px; font-style:italic;">"${escapeHtml(m.catatan_daftar)}"</div>` : ''}
                            </div>
                            <span style="background:#f59e0b; color:#fff; font-size:0.65rem; font-weight:800; padding:3px 8px; border-radius:99px;">Menunggu</span>
                        </div>
                        <div style="display:flex; gap:8px; margin-top:10px;">
                            <button type="button" onclick="Pages.handleEkskurMemberAction(${m.id}, 'approve')" style="flex:1; background:#10b981; color:#fff; border:none; border-radius:10px; padding:8px; font-weight:700; font-size:0.78rem; cursor:pointer;">✓ Setujui</button>
                            <button type="button" onclick="Pages.handleEkskurMemberAction(${m.id}, 'reject')" style="flex:1; background:#fee2e2; color:#dc2626; border:1px solid #fecaca; border-radius:10px; padding:8px; font-weight:700; font-size:0.78rem; cursor:pointer;">✕ Tolak</button>
                        </div>
                    </div>
                `).join('') : `<div style="background:#f8fafc; border-radius:12px; padding:16px; text-align:center; font-size:0.8rem; color:#64748b; margin-bottom:14px;">Tidak ada permintaan join yang menunggu approval.</div>`;

                const approvedHtml = approved.length ? approved.map((m, idx) => `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 0; border-bottom:1px solid #f1f5f9;">
                        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                            <div style="width:28px; height:28px; border-radius:8px; background:#e0f2fe; color:#0284c7; font-size:0.75rem; font-weight:800; display:flex; align-items:center; justify-content:center; flex-shrink:0;">${idx + 1}</div>
                            <div style="min-width:0;">
                                <div style="font-weight:700; font-size:0.86rem; color:#0f172a; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(m.nama)}</div>
                                <div style="font-size:0.72rem; color:#64748b;">NIS ${escapeHtml(m.nis || '-')} &bull; Kelas ${escapeHtml(m.kelas || '-')}</div>
                            </div>
                        </div>
                        <button type="button" onclick="Pages.handleEkskurMemberAction(${m.id}, 'remove')" style="background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:8px; padding:5px 9px; font-size:0.72rem; font-weight:700; cursor:pointer; flex-shrink:0;">Keluarkan</button>
                    </div>
                `).join('') : `<div style="padding:18px; text-align:center; font-size:0.8rem; color:#64748b;">Belum ada peserta yang disetujui.</div>`;

                sub.innerHTML = `
                    <div style="background:#fff; border-radius:16px; padding:14px; border:1px solid #e2e8f0; margin-bottom:14px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                            <div style="font-weight:800; font-size:0.9rem; color:#0f172a;">🔔 Permintaan Join (${pending.length})</div>
                            <div style="font-size:0.74rem; color:#475569; font-weight:700;">Kuota: ${d.ekskur.terpakai}/${d.ekskur.kuota}</div>
                        </div>
                        ${pendingHtml}
                    </div>

                    <div style="background:#fff; border-radius:16px; padding:14px; border:1px solid #e2e8f0;">
                        <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:6px;">✅ Peserta Aktif Disetujui (${approved.length})</div>
                        ${approvedHtml}
                        ${rejected.length ? `<div style="margin-top:12px; font-size:0.74rem; color:#94a3b8;">Ditolak: ${rejected.length} siswa</div>` : ''}
                    </div>
                `;
            } else if (tab === 'jurnal') {
                const res = await API.get(`api/ekskur.php?action=journals&ekskur_id=${eid}`);
                if (!res.success) {
                    sub.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;color:#ef4444;">${escapeHtml(res.message || 'Gagal memuat jurnal.')}</div>`;
                    return;
                }
                this._ekskurState.journalsData = res.data;
                const journals = res.data.journals || [];
                const members = res.data.members || [];

                const listHtml = journals.length ? journals.map(j => {
                    const cleanFoto = j.foto_path ? String(j.foto_path).replace(/^\/+/, '') : '';
                    return `
                    <div style="background:#fff; border-radius:16px; padding:14px; border:1px solid #e2e8f0; margin-bottom:10px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
                            <div>
                                <div style="font-size:0.74rem; font-weight:700; color:var(--primary);">📅 ${formatTanggal(j.tanggal)}</div>
                                <div style="font-weight:800; font-size:0.95rem; color:#0f172a; margin-top:2px;">${escapeHtml(j.judul_kegiatan)}</div>
                            </div>
                            <div style="display:flex; gap:6px; flex-shrink:0; flex-wrap:wrap; justify-content:flex-end;">
                                <button type="button" onclick="Pages.printEkskurJournal(${j.id})" style="background:#f0fdf4; color:#15803d; border:none; border-radius:8px; padding:5px 9px; font-size:0.72rem; font-weight:700; cursor:pointer;">🖨️ Cetak</button>
                                <button type="button" onclick="Pages.openEkskurJournalModal(${j.id})" style="background:#eff6ff; color:#2563eb; border:none; border-radius:8px; padding:5px 9px; font-size:0.72rem; font-weight:700; cursor:pointer;">Edit</button>
                                <button type="button" onclick="Pages.deleteEkskurJournal(${j.id})" style="background:#fef2f2; color:#dc2626; border:none; border-radius:8px; padding:5px 9px; font-size:0.72rem; font-weight:700; cursor:pointer;">Hapus</button>
                            </div>
                        </div>
                        ${j.catatan ? `<div style="font-size:0.82rem; color:#334155; background:#f8fafc; padding:8px 10px; border-radius:10px; margin-bottom:8px; white-space:pre-wrap;">${escapeHtml(j.catatan)}</div>` : ''}
                        ${cleanFoto ? `
                        <div style="margin-bottom:8px;">
                            <a href="../${escapeHtml(cleanFoto)}" target="_blank" rel="noopener">
                                <img src="../${escapeHtml(cleanFoto)}" alt="Foto Kegiatan" style="width:100%; max-height:210px; object-fit:cover; border-radius:12px; border:1px solid #e2e8f0; display:block;">
                            </a>
                        </div>
                        ` : ''}
                        <div style="display:flex; gap:6px; flex-wrap:wrap; font-size:0.72rem; font-weight:700;">
                            <span style="background:#dcfce7; color:#15803d; padding:3px 8px; border-radius:8px;">Hadir: ${j.hadir}</span>
                            <span style="background:#fef3c7; color:#b45309; padding:3px 8px; border-radius:8px;">Izin: ${j.izin}</span>
                            <span style="background:#e0f2fe; color:#0369a1; padding:3px 8px; border-radius:8px;">Sakit: ${j.sakit}</span>
                            <span style="background:#fee2e2; color:#b91c1c; padding:3px 8px; border-radius:8px;">Alpha: ${j.alpha}</span>
                        </div>
                    </div>
                `;
                }).join('') : `
                    <div style="background:#fff; border-radius:16px; padding:26px 16px; text-align:center; color:#64748b; border:1px dashed #cbd5e1;">
                        Belum ada jurnal kegiatan ekskur. Klik tombol di atas untuk mencatat daftar hadir &amp; catatan kegiatan.
                    </div>
                `;

                sub.innerHTML = `
                    <button type="button" onclick="Pages.openEkskurJournalModal(0)" style="width:100%; background:linear-gradient(135deg,#0f172a 0%,#1e40af 100%); color:#fff; border:none; border-radius:14px; padding:13px 16px; font-weight:800; font-size:0.88rem; cursor:pointer; margin-bottom:14px; box-shadow:var(--shadow-sm);">
                        + Catat Jurnal Kegiatan &amp; Daftar Hadir (${members.length} Peserta)
                    </button>
                    ${listHtml}
                `;
            } else if (tab === 'rekap') {
                const res = await API.get(`api/ekskur.php?action=rekap&ekskur_id=${eid}`);
                if (!res.success) {
                    sub.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;color:#ef4444;">${escapeHtml(res.message || 'Gagal memuat rekap.')}</div>`;
                    return;
                }
                const d = res.data;
                this._ekskurState.rekapData = d;
                const sm = d.summary || {};
                const members = d.members || [];
                const journals = d.journals || [];

                const memberRows = members.length ? members.map((m, idx) => `
                    <tr>
                        <td style="padding:8px 6px; border-bottom:1px solid #f1f5f9; font-size:0.78rem;">${idx + 1}</td>
                        <td style="padding:8px 6px; border-bottom:1px solid #f1f5f9; font-size:0.78rem;">
                            <div style="font-weight:700; color:#0f172a;">${escapeHtml(m.nama)}</div>
                            <div style="font-size:0.68rem; color:#64748b;">${escapeHtml(m.kelas || '-')}</div>
                        </td>
                        <td style="padding:8px 4px; border-bottom:1px solid #f1f5f9; text-align:center; font-weight:700; color:#15803d; font-size:0.78rem;">${m.hadir}</td>
                        <td style="padding:8px 4px; border-bottom:1px solid #f1f5f9; text-align:center; font-weight:700; color:#b45309; font-size:0.78rem;">${m.izin}</td>
                        <td style="padding:8px 4px; border-bottom:1px solid #f1f5f9; text-align:center; font-weight:700; color:#0369a1; font-size:0.78rem;">${m.sakit}</td>
                        <td style="padding:8px 4px; border-bottom:1px solid #f1f5f9; text-align:center; font-weight:700; color:#dc2626; font-size:0.78rem;">${m.alpha}</td>
                        <td style="padding:8px 6px; border-bottom:1px solid #f1f5f9; text-align:right; font-weight:800; font-size:0.78rem;">${m.persentase}%</td>
                    </tr>
                `).join('') : `<tr><td colspan="7" style="padding:18px;text-align:center;color:#64748b;font-size:0.8rem;">Belum ada peserta disetujui.</td></tr>`;

                sub.innerHTML = `
                    <div style="background:#fff; border-radius:16px; padding:14px; border:1px solid #e2e8f0; margin-bottom:12px;">
                        <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px; text-align:center;">
                            <div style="background:#f8fafc; padding:10px 6px; border-radius:12px;">
                                <div style="font-size:1.2rem; font-weight:800; color:#0f172a;">${sm.total_peserta || 0}</div>
                                <div style="font-size:0.7rem; color:#64748b; font-weight:600;">Peserta</div>
                            </div>
                            <div style="background:#f8fafc; padding:10px 6px; border-radius:12px;">
                                <div style="font-size:1.2rem; font-weight:800; color:#2563eb;">${sm.total_kegiatan || 0}</div>
                                <div style="font-size:0.7rem; color:#64748b; font-weight:600;">Pertemuan</div>
                            </div>
                            <div style="background:#f8fafc; padding:10px 6px; border-radius:12px;">
                                <div style="font-size:1.2rem; font-weight:800; color:#059669;">${sm.rata_kehadiran || 0}%</div>
                                <div style="font-size:0.7rem; color:#64748b; font-weight:600;">Rata Hadir</div>
                            </div>
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                            <button type="button" onclick="Pages.printGuruEkskurRekap()" style="width:100%; background:#2563eb; color:#fff; border:none; border-radius:12px; padding:11px; font-weight:800; font-size:0.82rem; cursor:pointer;">
                                🖨️ Cetak Rekap + Foto
                            </button>
                            <button type="button" onclick="Pages.downloadGuruEkskurExcel()" style="width:100%; background:#10b981; color:#fff; border:none; border-radius:12px; padding:11px; font-weight:800; font-size:0.82rem; cursor:pointer;">
                                📥 Download Excel
                            </button>
                        </div>
                    </div>

                    <div style="background:#fff; border-radius:16px; padding:14px; border:1px solid #e2e8f0; margin-bottom:12px; overflow-x:auto;">
                        <div style="font-weight:800; font-size:0.88rem; color:#0f172a; margin-bottom:8px;">📋 Rekap Daftar Hadir Peserta</div>
                        <table style="width:100%; border-collapse:collapse;">
                            <thead>
                                <tr style="background:#f8fafc; font-size:0.72rem; color:#475569;">
                                    <th style="padding:7px 6px; text-align:left;">No</th>
                                    <th style="padding:7px 6px; text-align:left;">Nama</th>
                                    <th style="padding:7px 4px; text-align:center;">H</th>
                                    <th style="padding:7px 4px; text-align:center;">I</th>
                                    <th style="padding:7px 4px; text-align:center;">S</th>
                                    <th style="padding:7px 4px; text-align:center;">A</th>
                                    <th style="padding:7px 6px; text-align:right;">%</th>
                                </tr>
                            </thead>
                            <tbody>${memberRows}</tbody>
                        </table>
                    </div>

                    <div style="background:#fff; border-radius:16px; padding:14px; border:1px solid #e2e8f0;">
                        <div style="font-weight:800; font-size:0.88rem; color:#0f172a; margin-bottom:8px;">📝 Ringkasan Catatan Kegiatan (${journals.length})</div>
                        ${journals.length ? journals.map(j => {
                            const cleanFoto = j.foto_path ? String(j.foto_path).replace(/^\/+/, '') : '';
                            return `
                            <div style="padding:10px 0; border-bottom:1px solid #f1f5f9;">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                                    <div style="font-size:0.74rem; font-weight:700; color:var(--primary);">${formatTanggal(j.tanggal)}</div>
                                    <button type="button" onclick="Pages.printEkskurJournal(${j.id})" style="background:#f0fdf4; color:#15803d; border:none; border-radius:8px; padding:3px 8px; font-size:0.7rem; font-weight:700; cursor:pointer;">🖨️ Cetak</button>
                                </div>
                                <div style="font-weight:700; font-size:0.85rem; color:#0f172a;">${escapeHtml(j.judul_kegiatan)}</div>
                                ${j.catatan ? `<div style="font-size:0.78rem; color:#475569; margin-top:3px; white-space:pre-wrap;">${escapeHtml(j.catatan)}</div>` : ''}
                                ${cleanFoto ? `<div style="margin-top:8px;"><a href="../${escapeHtml(cleanFoto)}" target="_blank" rel="noopener"><img src="../${escapeHtml(cleanFoto)}" alt="Foto Kegiatan" style="width:100%; max-height:180px; object-fit:cover; border-radius:10px; border:1px solid #e2e8f0; display:block;"></a></div>` : ''}
                            </div>
                        `;
                        }).join('') : '<div style="font-size:0.8rem; color:#64748b; text-align:center; padding:14px;">Belum ada catatan kegiatan.</div>'}
                    </div>
                `;
            } else if (tab === 'nilai') {
                await this._loadGuruEkskurNilaiTab();
            }
        },

        async _loadGuruEkskurNilaiTab() {
            const sub = $('#guruEkskurSubBody');
            if (!sub) return;
            const eid = this._ekskurState.selectedId;
            const sem = this._ekskurState.nilaiSemester || '';
            const nilaiMode = this._ekskurState.nilaiMode || 'input'; // 'input' | 'deskripsi' | 'laporan'
            sub.innerHTML = '<div class="skeleton skeleton-card" style="height:180px;"></div>';

            const qs = sem ? `&semester=${encodeURIComponent(sem)}` : '';
            const res = await API.get(`api/ekskur.php?action=grades&ekskur_id=${eid}${qs}`);
            if (!res || !res.success || !res.data) {
                sub.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;color:#ef4444;">${escapeHtml(res?.message || 'Gagal memuat data nilai ekskur.')}</div>`;
                return;
            }
            this._ekskurState.gradesData = res.data;
            this._ekskurState.nilaiSemester = res.data.semester || 'Ganjil';
            this._ekskurState.nilaiMode = nilaiMode;
            this._renderGuruEkskurNilaiView();
        },

        switchGuruEkskurNilaiSemester(sem) {
            this._ekskurState.nilaiSemester = sem;
            this._loadGuruEkskurNilaiTab();
        },

        switchGuruEkskurNilaiMode(mode) {
            this._ekskurState.nilaiMode = mode;
            this._renderGuruEkskurNilaiView();
        },

        _renderGuruEkskurNilaiView() {
            const sub = $('#guruEkskurSubBody');
            const d = this._ekskurState.gradesData;
            if (!sub || !d) return;

            const sem = d.semester || 'Ganjil';
            const mode = this._ekskurState.nilaiMode || 'input';
            const scales = Array.isArray(d.scales) ? d.scales : [];
            const rows = Array.isArray(d.rows) ? d.rows : [];
            const sum = d.summary || {};

            const pillStyle = (active) => active
                ? 'flex:1; padding:8px 6px; border:none; border-radius:10px; background:#0f172a; color:#fff; font-weight:800; font-size:0.74rem; cursor:pointer;'
                : 'flex:1; padding:8px 6px; border:1px solid #e2e8f0; border-radius:10px; background:#fff; color:#475569; font-weight:700; font-size:0.74rem; cursor:pointer;';

            let contentHtml = '';

            if (mode === 'deskripsi') {
                const scaleRowsHtml = scales.map((sc, idx) => `
                    <div class="g-ek-scale-row" style="display:grid; grid-template-columns:76px 1fr 36px; gap:8px; align-items:center; margin-bottom:8px;">
                        <input type="text" class="g-ek-sc-skor" value="${escapeHtml(sc.skor)}" placeholder="Skor" maxlength="20" style="width:100%; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:10px; font-weight:800; text-align:center; font-size:0.86rem;">
                        <input type="text" class="g-ek-sc-desk" value="${escapeHtml(sc.deskripsi)}" placeholder="Deskripsi nilai..." maxlength="255" style="width:100%; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:10px; font-size:0.84rem;">
                        <button type="button" onclick="this.closest('.g-ek-scale-row').remove()" title="Hapus" style="width:34px; height:36px; border:none; border-radius:10px; background:#fee2e2; color:#dc2626; font-weight:800; cursor:pointer;">✕</button>
                    </div>
                `).join('');

                contentHtml = `
                    <div style="background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:14px;">
                        <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:4px;">⚙️ Input Deskripsi Skor Nilai</div>
                        <div style="font-size:0.75rem; color:#64748b; margin-bottom:12px;">Atur daftar skor dan deskripsi otomatis (Anda dapat menambah, mengubah, atau menghapus skor sesuai kebutuhan).</div>
                        <div style="display:grid; grid-template-columns:76px 1fr 36px; gap:8px; font-size:0.72rem; font-weight:800; color:#64748b; margin-bottom:6px; padding:0 2px;">
                            <div style="text-align:center;">SKOR</div>
                            <div>DESKRIPSI</div>
                            <div></div>
                        </div>
                        <div id="gEkScaleList">${scaleRowsHtml}</div>
                        <div style="display:flex; gap:8px; margin-top:12px;">
                            <button type="button" onclick="Pages.addGuruEkskurScaleRow()" style="flex:1; padding:10px; border:1.5px dashed #3b82f6; background:#eff6ff; color:#1d4ed8; border-radius:12px; font-weight:800; font-size:0.8rem; cursor:pointer;">+ Tambah Skor</button>
                            <button type="button" onclick="Pages.saveGuruEkskurScales()" style="flex:1; padding:10px; border:none; background:#059669; color:#fff; border-radius:12px; font-weight:800; font-size:0.8rem; cursor:pointer;">💾 Simpan Deskripsi</button>
                        </div>
                    </div>
                `;
            } else if (mode === 'laporan') {
                const tableRows = rows.length ? rows.map((r, i) => `
                    <tr style="border-bottom:1px solid #f1f5f9;">
                        <td style="padding:7px 6px; font-size:0.78rem; text-align:center;">${i + 1}</td>
                        <td style="padding:7px 6px; font-size:0.76rem; color:#475569;">${escapeHtml(r.nis || '-')}</td>
                        <td style="padding:7px 6px; font-size:0.8rem; font-weight:700; color:#0f172a;">${escapeHtml(r.nama)}</td>
                        <td style="padding:7px 4px; font-size:0.78rem; text-align:center;">${escapeHtml(r.jenis_kelamin || '-')}</td>
                        <td style="padding:7px 6px; font-size:0.78rem; text-align:center;">${escapeHtml(r.kelas || '-')}</td>
                        <td style="padding:7px 6px; font-size:0.82rem; text-align:center; font-weight:900; color:#1d4ed8;">${escapeHtml(r.skor || '-')}</td>
                        <td style="padding:7px 6px; font-size:0.78rem; color:#334155;">${escapeHtml(r.deskripsi || '-')}</td>
                    </tr>
                `).join('') : `<tr><td colspan="7" style="text-align:center; padding:22px; color:#64748b; font-size:0.82rem;">Belum ada anggota ekskur yang disetujui.</td></tr>`;

                contentHtml = `
                    <div style="background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:14px; margin-bottom:12px;">
                        <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:4px;">📊 Laporan Nilai Ekskur — Semester ${escapeHtml(sem)}</div>
                        <div style="font-size:0.75rem; color:#64748b; margin-bottom:12px;">${escapeHtml(d.ekskur.nama_ekskur)} &bull; ${escapeHtml(d.academic_year_label || '')}</div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:14px;">
                            <button type="button" onclick="Pages.printGuruEkskurGrades()" style="padding:10px; border:none; border-radius:12px; background:#2563eb; color:#fff; font-weight:800; font-size:0.8rem; cursor:pointer;">🖨️ Cetak Laporan</button>
                            <button type="button" onclick="Pages.downloadGuruEkskurGradesExcel()" style="padding:10px; border:none; border-radius:12px; background:#059669; color:#fff; font-weight:800; font-size:0.8rem; cursor:pointer;">📥 Download Excel</button>
                        </div>
                        <div style="overflow-x:auto;">
                            <table style="width:100%; border-collapse:collapse; min-width:460px;">
                                <thead>
                                    <tr style="background:#f8fafc; font-size:0.72rem; color:#475569; border-bottom:1.5px solid #e2e8f0;">
                                        <th style="padding:7px 6px; text-align:center;">No</th>
                                        <th style="padding:7px 6px; text-align:left;">NIS</th>
                                        <th style="padding:7px 6px; text-align:left;">Nama</th>
                                        <th style="padding:7px 4px; text-align:center;">L/P</th>
                                        <th style="padding:7px 6px; text-align:center;">Kelas</th>
                                        <th style="padding:7px 6px; text-align:center;">Nilai</th>
                                        <th style="padding:7px 6px; text-align:left;">Deskripsi</th>
                                    </tr>
                                </thead>
                                <tbody>${tableRows}</tbody>
                            </table>
                        </div>
                    </div>
                `;
            } else {
                // Input Nilai Mode
                const scaleOpts = (selected) => {
                    let h = `<option value="">-- Nilai --</option>`;
                    scales.forEach(sc => {
                        h += `<option value="${escapeHtml(sc.skor)}" ${String(selected || '') === String(sc.skor) ? 'selected' : ''}>${escapeHtml(sc.skor)}</option>`;
                    });
                    return h;
                };

                const cardsHtml = rows.length ? rows.map((r, idx) => `
                    <div class="g-ek-grade-card" data-sid="${r.student_id}" style="background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:12px; margin-bottom:10px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:8px;">
                            <div>
                                <div style="font-weight:800; font-size:0.88rem; color:#0f172a;">${idx + 1}. ${escapeHtml(r.nama)}</div>
                                <div style="font-size:0.73rem; color:#64748b;">NIS: ${escapeHtml(r.nis || '-')} &bull; ${escapeHtml(r.jenis_kelamin || '-')} &bull; Kelas ${escapeHtml(r.kelas || '-')}</div>
                            </div>
                            <span class="g-ek-grade-badge" style="background:${r.skor ? '#dbeafe' : '#f1f5f9'}; color:${r.skor ? '#1d4ed8' : '#64748b'}; font-weight:900; font-size:0.78rem; padding:3px 10px; border-radius:99px;">${r.skor ? escapeHtml(r.skor) : 'Belum'}</span>
                        </div>
                        <div style="display:grid; grid-template-columns:130px 1fr; gap:8px;">
                            <select class="g-ek-grade-skor" onchange="Pages.onGuruEkskurSkorChange(this)" style="width:100%; padding:8px; border:1.5px solid #cbd5e1; border-radius:10px; font-weight:700; font-size:0.82rem; background:#fff;">
                                ${scaleOpts(r.skor)}
                            </select>
                            <input type="text" class="g-ek-grade-desk" value="${escapeHtml(r.deskripsi || '')}" placeholder="Deskripsi otomatis muncul..." style="width:100%; padding:8px 10px; border:1.5px solid #e2e8f0; border-radius:10px; font-size:0.8rem; background:#f8fafc;">
                        </div>
                    </div>
                `).join('') : `<div style="background:#fff; border:1px dashed #cbd5e1; border-radius:14px; padding:24px; text-align:center; color:#64748b; font-size:0.82rem;">Belum ada siswa yang disetujui di ekskur ini. Silakan setujui permintaan join di tab Approval terlebih dahulu.</div>`;

                contentHtml = `
                    <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:12px;">
                        <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:10px; text-align:center;"><div style="font-size:1.15rem; font-weight:900;">${sum.total_siswa || 0}</div><div style="font-size:0.68rem; color:#64748b; font-weight:700;">PESERTA</div></div>
                        <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:12px; padding:10px; text-align:center;"><div style="font-size:1.15rem; font-weight:900; color:#15803d;">${sum.sudah_dinilai || 0}</div><div style="font-size:0.68rem; color:#15803d; font-weight:700;">DINILAI</div></div>
                        <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:12px; padding:10px; text-align:center;"><div style="font-size:1.15rem; font-weight:900; color:#b45309;">${sum.belum_dinilai || 0}</div><div style="font-size:0.68rem; color:#b45309; font-weight:700;">BELUM</div></div>
                    </div>
                    ${cardsHtml}
                    ${rows.length ? `
                        <button type="button" id="btnSaveGuruEkskurGrades" onclick="Pages.saveGuruEkskurGrades()" style="width:100%; padding:13px; border:none; border-radius:14px; background:linear-gradient(135deg,#059669 0%,#047857 100%); color:#fff; font-weight:800; font-size:0.9rem; cursor:pointer; box-shadow:0 6px 16px rgba(5,150,105,0.22); margin-top:4px;">
                            💾 Simpan Nilai Semester ${escapeHtml(sem)}
                        </button>
                    ` : ''}
                `;
            }

            sub.innerHTML = `
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:14px; padding:10px 12px; margin-bottom:10px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                    <div style="font-size:0.78rem; font-weight:800; color:#334155;">📅 Semester Penilaian:</div>
                    <div style="display:flex; gap:6px;">
                        <button type="button" onclick="Pages.switchGuruEkskurNilaiSemester('Ganjil')" style="padding:6px 12px; border-radius:99px; border:none; font-size:0.76rem; font-weight:800; cursor:pointer; background:${sem === 'Ganjil' ? '#2563eb' : '#f1f5f9'}; color:${sem === 'Ganjil' ? '#fff' : '#475569'};">Semester Ganjil</button>
                        <button type="button" onclick="Pages.switchGuruEkskurNilaiSemester('Genap')" style="padding:6px 12px; border-radius:99px; border:none; font-size:0.76rem; font-weight:800; cursor:pointer; background:${sem === 'Genap' ? '#2563eb' : '#f1f5f9'}; color:${sem === 'Genap' ? '#fff' : '#475569'};">Semester Genap</button>
                    </div>
                </div>
                <div style="display:flex; gap:6px; margin-bottom:12px;">
                    <button type="button" style="${pillStyle(mode === 'input')}" onclick="Pages.switchGuruEkskurNilaiMode('input')">📝 Input Nilai</button>
                    <button type="button" style="${pillStyle(mode === 'deskripsi')}" onclick="Pages.switchGuruEkskurNilaiMode('deskripsi')">⚙️ Deskripsi</button>
                    <button type="button" style="${pillStyle(mode === 'laporan')}" onclick="Pages.switchGuruEkskurNilaiMode('laporan')">📊 Laporan</button>
                </div>
                ${contentHtml}
            `;
        },

        onGuruEkskurSkorChange(selEl) {
            const card = selEl.closest('.g-ek-grade-card');
            if (!card) return;
            const skor = selEl.value;
            const scales = (this._ekskurState.gradesData && this._ekskurState.gradesData.scales) || [];
            const match = scales.find(s => String(s.skor).toLowerCase() === String(skor).toLowerCase());
            const deskInput = card.querySelector('.g-ek-grade-desk');
            const badge = card.querySelector('.g-ek-grade-badge');
            if (deskInput) {
                deskInput.value = match ? match.deskripsi : (skor ? deskInput.value : '');
            }
            if (badge) {
                badge.textContent = skor || 'Belum';
                badge.style.background = skor ? '#dbeafe' : '#f1f5f9';
                badge.style.color = skor ? '#1d4ed8' : '#64748b';
            }
        },

        addGuruEkskurScaleRow() {
            const list = document.getElementById('gEkScaleList');
            if (!list) return;
            const row = document.createElement('div');
            row.className = 'g-ek-scale-row';
            row.style.cssText = 'display:grid; grid-template-columns:76px 1fr 36px; gap:8px; align-items:center; margin-bottom:8px;';
            row.innerHTML = `
                <input type="text" class="g-ek-sc-skor" value="" placeholder="Skor" maxlength="20" style="width:100%; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:10px; font-weight:800; text-align:center; font-size:0.86rem;">
                <input type="text" class="g-ek-sc-desk" value="" placeholder="Deskripsi nilai..." maxlength="255" style="width:100%; padding:9px 10px; border:1.5px solid #cbd5e1; border-radius:10px; font-size:0.84rem;">
                <button type="button" onclick="this.closest('.g-ek-scale-row').remove()" title="Hapus" style="width:34px; height:36px; border:none; border-radius:10px; background:#fee2e2; color:#dc2626; font-weight:800; cursor:pointer;">✕</button>
            `;
            list.appendChild(row);
            row.querySelector('.g-ek-sc-skor').focus();
        },

        async saveGuruEkskurScales() {
            const eid = this._ekskurState.selectedId;
            const scales = [];
            document.querySelectorAll('#gEkScaleList .g-ek-scale-row').forEach(r => {
                const skor = (r.querySelector('.g-ek-sc-skor')?.value || '').trim();
                const deskripsi = (r.querySelector('.g-ek-sc-desk')?.value || '').trim();
                if (skor && deskripsi) scales.push({ skor, deskripsi });
            });
            if (!scales.length) {
                Toast.show('Isi minimal 1 skor dan deskripsi.', 'warning');
                return;
            }
            try {
                const res = await API.post('api/ekskur.php?action=save_scales', { ekskur_id: eid, scales });
                if (res && res.success) {
                    Toast.show(res.message || 'Deskripsi nilai tersimpan.', 'success');
                    await this._loadGuruEkskurNilaiTab();
                } else {
                    Toast.show(res?.message || 'Gagal menyimpan deskripsi.', 'error');
                }
            } catch (e) {
                Toast.show('Gagal terhubung ke server.', 'error');
            }
        },

        async saveGuruEkskurGrades() {
            const eid = this._ekskurState.selectedId;
            const sem = this._ekskurState.nilaiSemester || 'Ganjil';
            const grades = [];
            document.querySelectorAll('.g-ek-grade-card').forEach(c => {
                const sid = Number(c.getAttribute('data-sid') || 0);
                const skor = (c.querySelector('.g-ek-grade-skor')?.value || '').trim();
                const deskripsi = (c.querySelector('.g-ek-grade-desk')?.value || '').trim();
                if (sid > 0) grades.push({ student_id: sid, skor, deskripsi });
            });
            const btn = document.getElementById('btnSaveGuruEkskurGrades');
            if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
            try {
                const res = await API.post('api/ekskur.php?action=save_grades', {
                    ekskur_id: eid,
                    semester: sem,
                    grades
                });
                if (res && res.success) {
                    Toast.show(res.message || 'Nilai berhasil disimpan.', 'success');
                    await this._loadGuruEkskurNilaiTab();
                } else {
                    Toast.show(res?.message || 'Gagal menyimpan nilai.', 'error');
                    if (btn) { btn.disabled = false; btn.textContent = `💾 Simpan Nilai Semester ${sem}`; }
                }
            } catch (e) {
                Toast.show('Gagal terhubung ke server.', 'error');
                if (btn) { btn.disabled = false; btn.textContent = `💾 Simpan Nilai Semester ${sem}`; }
            }
        },

        downloadGuruEkskurGradesExcel() {
            const eid = this._ekskurState.selectedId;
            const sem = this._ekskurState.nilaiSemester || 'Ganjil';
            if (!eid) return;
            const tok = Auth.token || localStorage.getItem('guru_token') || '';
            window.open(`api/ekskur.php?action=export_grades&ekskur_id=${eid}&semester=${encodeURIComponent(sem)}&token=${encodeURIComponent(tok)}`, '_blank');
        },

        printGuruEkskurGrades() {
            const d = this._ekskurState.gradesData;
            if (!d) return;
            const ek = d.ekskur || {};
            const rows = d.rows || [];
            const sem = d.semester || 'Ganjil';
            const school = d.school_name || 'Sekolah';
            const city = d.school_city || 'Surabaya';
            const trs = rows.length ? rows.map((r, i) => `
                <tr>
                    <td style="text-align:center;">${i + 1}</td>
                    <td style="text-align:center;">${escapeHtml(r.nis || '-')}</td>
                    <td><strong>${escapeHtml(r.nama)}</strong></td>
                    <td style="text-align:center;">${escapeHtml(r.jenis_kelamin || '-')}</td>
                    <td style="text-align:center;">${escapeHtml(r.kelas || '-')}</td>
                    <td style="text-align:center;font-weight:800;">${escapeHtml(r.skor || '-')}</td>
                    <td>${escapeHtml(r.deskripsi || '-')}</td>
                </tr>
            `).join('') : `<tr><td colspan="7" style="text-align:center;padding:18px;">Belum ada data peserta.</td></tr>`;

            const tglStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
            const win = window.open('', '_blank');
            win.document.write(`
                <!DOCTYPE html><html><head><meta charset="UTF-8"><title>Laporan Nilai Ekskur - ${escapeHtml(ek.nama_ekskur || '')}</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 24px; color: #000; }
                    h2, h3 { text-align: center; margin: 2px 0; }
                    p.sub { text-align: center; margin: 4px 0 18px; font-size: 13px; color: #333; }
                    .meta { margin-bottom: 14px; font-size: 13px; line-height: 1.6; }
                    table { width: 100%; border-collapse: collapse; font-size: 12px; }
                    th, td { border: 1px solid #000; padding: 6px 8px; }
                    th { background: #f3f4f6; text-align: center; }
                    .sig { margin-top: 32px; display: flex; justify-content: flex-end; }
                    .sig-box { width: 240px; font-size: 13px; line-height: 1.6; }
                </style></head><body>
                <h2>LAPORAN NILAI EKSTRAKURIKULER</h2>
                <h3>${escapeHtml(school)}</h3>
                <p class="sub">Tahun Pelajaran: ${escapeHtml(d.academic_year_label || '-')} &bull; Semester: ${escapeHtml(sem)}</p>
                <div class="meta">
                    <div><strong>Ekstrakurikuler:</strong> ${escapeHtml(ek.nama_ekskur || '-')}</div>
                    <div><strong>Guru / Pembina:</strong> ${escapeHtml(ek.pembina_nama || '-')}</div>
                </div>
                <table>
                    <thead><tr><th style="width:36px;">No</th><th style="width:85px;">NIS</th><th>Nama</th><th style="width:44px;">L/P</th><th style="width:85px;">Kelas</th><th style="width:65px;">Nilai</th><th>Deskripsi</th></tr></thead>
                    <tbody>${trs}</tbody>
                </table>
                <div class="sig"><div class="sig-box">
                    ${escapeHtml(city)}, ${escapeHtml(tglStr)}<br>
                    Pembina Ekstrakurikuler<br><br><br><br>
                    <u><strong>${escapeHtml(ek.pembina_nama || '')}</strong></u>
                </div></div>
                <script>window.onload=function(){window.print();};<\/script>
                </body></html>
            `);
            win.document.close();
        },

        async handleEkskurMemberAction(memberId, mode) {
            const actionMap = {
                approve: 'approve_member',
                reject: 'reject_member',
                remove: 'remove_member'
            };
            if (mode === 'remove' && !confirm('Keluarkan siswa ini dari daftar peserta ekskur?')) return;
            try {
                const res = await API.post(`api/ekskur.php?action=${actionMap[mode]}`, { member_id: memberId });
                if (res.success) {
                    Toast.show(res.message || 'Berhasil diperbarui.', 'success');
                    await this.loadGuruEkskurList();
                } else {
                    Toast.show(res.message || 'Gagal memproses permintaan.', 'error');
                }
            } catch (e) {
                Toast.show('Gagal terhubung ke server.', 'error');
            }
        },

        openEkskurJournalModal(journalId = 0) {
            const data = this._ekskurState.journalsData || { members: [], journals: [] };
            const members = data.members || [];
            const existing = journalId ? (data.journals || []).find(j => Number(j.id) === Number(journalId)) : null;

            const attMap = {};
            if (existing && Array.isArray(existing.attendances)) {
                existing.attendances.forEach(a => { attMap[Number(a.student_id)] = a; });
            }

            const existingModal = document.getElementById('ekskurJournalModal');
            if (existingModal) existingModal.remove();

            const studentRows = members.length ? members.map((m, idx) => {
                const prev = attMap[Number(m.student_id)] || { status: 'H', catatan_pembina: '' };
                const st = prev.status || 'H';
                return `
                    <div class="ek-att-row" data-sid="${m.student_id}" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px; margin-bottom:8px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
                            <div>
                                <div style="font-weight:700; font-size:0.84rem; color:#0f172a;">${idx + 1}. ${escapeHtml(m.nama)}</div>
                                <div style="font-size:0.7rem; color:#64748b;">Kelas ${escapeHtml(m.kelas || '-')}</div>
                            </div>
                            <div style="display:flex; gap:4px;">
                                ${['H', 'I', 'S', 'A'].map(code => `
                                    <label style="cursor:pointer;">
                                        <input type="radio" name="ek_att_${m.student_id}" value="${code}" ${st === code ? 'checked' : ''} style="display:none;" onchange="Pages._syncEkskurAttPill(this)">
                                        <span class="ek-att-pill" data-code="${code}" style="display:inline-flex; align-items:center; justify-content:center; width:30px; height:30px; border-radius:8px; font-size:0.75rem; font-weight:800; border:1.5px solid #cbd5e1; background:${st === code ? (code === 'H' ? '#10b981' : code === 'I' ? '#f59e0b' : code === 'S' ? '#0ea5e9' : '#ef4444') : '#fff'}; color:${st === code ? '#fff' : '#475569'};">${code}</span>
                                    </label>
                                `).join('')}
                            </div>
                        </div>
                        <input type="text" class="ek-att-note" placeholder="Catatan pembina untuk siswa ini (opsional)..." value="${escapeHtml(prev.catatan_pembina || '')}" style="width:100%; border:1px solid #cbd5e1; border-radius:8px; padding:7px 10px; font-size:0.78rem; box-sizing:border-box;">
                    </div>
                `;
            }).join('') : `<div style="padding:14px; text-align:center; font-size:0.8rem; color:#64748b; background:#f8fafc; border-radius:10px;">Belum ada peserta yang disetujui. Jurnal tetap dapat disimpan.</div>`;

            const overlay = document.createElement('div');
            overlay.id = 'ekskurJournalModal';
            overlay.className = 'confirm-dialog-overlay';
            overlay.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.55); z-index:9999; display:flex; align-items:flex-end; justify-content:center; padding:0;';
            overlay.innerHTML = `
                <div style="background:#fff; width:100%; max-width:520px; max-height:92vh; border-radius:22px 22px 0 0; display:flex; flex-direction:column; overflow:hidden;">
                    <div style="padding:16px 18px; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center;">
                        <div style="font-weight:800; font-size:1rem; color:#0f172a;">${existing ? 'Edit Jurnal Kegiatan Ekskur' : 'Catat Jurnal Kegiatan Ekskur'}</div>
                        <button type="button" onclick="GuruApp.closeModal('ekskurJournalModal')" style="background:#f1f5f9; border:none; width:32px; height:32px; border-radius:10px; font-size:1rem; cursor:pointer;">✕</button>
                    </div>
                    <div style="padding:16px 18px; overflow-y:auto; flex:1;">
                        <div style="margin-bottom:12px;">
                            <label style="display:block; font-size:0.78rem; font-weight:700; color:#334155; margin-bottom:4px;">Tanggal Kegiatan *</label>
                            <input type="date" id="ekJournalDate" value="${existing ? existing.tanggal : getTanggalIni()}" style="width:100%; border:1px solid #cbd5e1; border-radius:10px; padding:10px 12px; font-size:0.88rem; box-sizing:border-box;">
                        </div>
                        <div style="margin-bottom:12px;">
                            <label style="display:block; font-size:0.78rem; font-weight:700; color:#334155; margin-bottom:4px;">Judul / Materi Kegiatan *</label>
                            <input type="text" id="ekJournalTitle" value="${escapeHtml(existing?.judul_kegiatan || '')}" placeholder="Contoh: Latihan Baris Berbaris / Uji Teknik Dasar" style="width:100%; border:1px solid #cbd5e1; border-radius:10px; padding:10px 12px; font-size:0.88rem; box-sizing:border-box;">
                        </div>
                        <div style="margin-bottom:14px;">
                            <label style="display:block; font-size:0.78rem; font-weight:700; color:#334155; margin-bottom:4px;">Catatan Kegiatan &amp; Evaluasi Pembina</label>
                            <textarea id="ekJournalNote" rows="3" placeholder="Tuliskan uraian kegiatan, capaian, atau catatan umum pembina..." style="width:100%; border:1px solid #cbd5e1; border-radius:10px; padding:10px 12px; font-size:0.85rem; box-sizing:border-box;">${escapeHtml(existing?.catatan || '')}</textarea>
                        </div>
                        <div style="margin-bottom:14px;">
                            <label style="display:block; font-size:0.78rem; font-weight:700; color:#334155; margin-bottom:6px;">Foto Dokumentasi Kegiatan (Opsional)</label>
                            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                                <label style="flex:1; min-width:130px; display:inline-flex; align-items:center; justify-content:center; gap:6px; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; border-radius:10px; padding:9px 12px; font-size:0.8rem; font-weight:700; cursor:pointer;">
                                    📷 Ambil Foto
                                    <input type="file" id="ekJournalPhotoCam" accept="image/*" capture="environment" style="display:none;" onchange="Pages._handleEkskurPhotoSelect(this)">
                                </label>
                                <label style="flex:1; min-width:130px; display:inline-flex; align-items:center; justify-content:center; gap:6px; background:#f8fafc; color:#334155; border:1px solid #cbd5e1; border-radius:10px; padding:9px 12px; font-size:0.8rem; font-weight:700; cursor:pointer;">
                                    🖼️ Pilih Galeri (Maks 6)
                                    <input type="file" id="ekJournalPhotoFile" accept="image/*" multiple style="display:none;" onchange="Pages._handleEkskurPhotoSelect(this)">
                                </label>
                            </div>
                            <div id="ekJournalPhotoPreviewWrap" style="display:none;"></div>
                        </div>
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                            <div style="font-weight:800; font-size:0.86rem; color:#0f172a;">Daftar Hadir &amp; Catatan Peserta (${members.length})</div>
                            ${members.length ? `<button type="button" onclick="Pages._setAllEkskurHadir()" style="background:#dcfce7; color:#15803d; border:none; border-radius:8px; padding:4px 10px; font-size:0.72rem; font-weight:700; cursor:pointer;">Semua Hadir</button>` : ''}
                        </div>
                        <div id="ekJournalAttList">${studentRows}</div>
                    </div>
                    <div style="padding:12px 18px; border-top:1px solid #e2e8f0; display:flex; gap:10px; background:#fff;">
                        <button type="button" onclick="GuruApp.closeModal('ekskurJournalModal')" style="flex:1; background:#f1f5f9; color:#334155; border:none; border-radius:12px; padding:12px; font-weight:700; cursor:pointer;">Batal</button>
                        <button type="button" id="btnSaveEkskurJournal" onclick="Pages.saveEkskurJournal(${existing ? existing.id : 0})" style="flex:2; background:var(--primary); color:#fff; border:none; border-radius:12px; padding:12px; font-weight:800; cursor:pointer;">💾 Simpan Jurnal</button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
            this._ekskurPhotosList = [];
            if (existing) {
                if (Array.isArray(existing.foto_paths) && existing.foto_paths.length) {
                    this._ekskurPhotosList = existing.foto_paths.slice();
                } else if (existing.foto_path) {
                    this._ekskurPhotosList = [String(existing.foto_path)];
                }
            }
            this._ekskurPhotoBase64 = '';
            this._ekskurRemovePhoto = false;
            this._renderEkskurPhotoPreviews();
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) GuruApp.closeModal('ekskurJournalModal');
            });
        },

        _renderEkskurPhotoPreviews() {
            const wrap = document.getElementById('ekJournalPhotoPreviewWrap');
            if (!wrap) return;
            const list = this._ekskurPhotosList || [];
            if (!list.length) {
                wrap.style.display = 'none';
                wrap.innerHTML = '';
                return;
            }
            wrap.style.display = 'block';
            wrap.innerHTML = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px;">` + list.map((p, i) => {
                const src = String(p).startsWith('data:') || /^https?:\/\//i.test(p) ? p : '../' + String(p).replace(/^\/+/, '');
                return `<div style="position:relative;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;background:#f8fafc;">
                    <img src="${src}" style="width:100%;height:78px;object-fit:cover;display:block;">
                    <button type="button" onclick="Pages._removeEkskurPhotoAt(${i})" style="position:absolute;top:4px;right:4px;background:rgba(15,23,42,0.8);color:#fff;border:none;border-radius:50%;width:20px;height:20px;font-size:11px;cursor:pointer;line-height:1;">×</button>
                </div>`;
            }).join('') + `</div>`;
        },

        _removeEkskurPhotoAt(idx) {
            if (!Array.isArray(this._ekskurPhotosList)) this._ekskurPhotosList = [];
            this._ekskurPhotosList.splice(idx, 1);
            this._ekskurRemovePhoto = this._ekskurPhotosList.length === 0;
            this._renderEkskurPhotoPreviews();
        },

        _handleEkskurPhotoSelect(input) {
            const files = Array.from((input && input.files) || []);
            if (!files.length) return;
            if (!Array.isArray(this._ekskurPhotosList)) this._ekskurPhotosList = [];
            const remaining = Math.max(0, 6 - this._ekskurPhotosList.length);
            if (remaining <= 0) {
                Toast.show('Maksimal 6 foto per kegiatan.', 'warning');
                input.value = '';
                return;
            }
            files.slice(0, remaining).forEach(file => {
                const reader = new FileReader();
                reader.onload = (ev) => {
                    const img = new Image();
                    img.onload = () => {
                        const maxDim = 1280;
                        let w = img.width;
                        let h = img.height;
                        if (w > maxDim || h > maxDim) {
                            if (w >= h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
                            else { w = Math.round(w * (maxDim / h)); h = maxDim; }
                        }
                        const canvas = document.createElement('canvas');
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, w, h);
                        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
                        this._ekskurPhotosList.push(dataUrl);
                        this._ekskurPhotoBase64 = dataUrl;
                        this._ekskurRemovePhoto = false;
                        this._renderEkskurPhotoPreviews();
                    };
                    img.src = ev.target.result;
                };
                reader.readAsDataURL(file);
            });
            input.value = '';
        },

        _clearEkskurPhoto() {
            this._ekskurPhotosList = [];
            this._ekskurPhotoBase64 = '';
            this._ekskurRemovePhoto = true;
            this._renderEkskurPhotoPreviews();
        },

        _syncEkskurAttPill(radio) {
            const row = radio.closest('.ek-att-row');
            if (!row) return;
            const colors = { H: '#10b981', I: '#f59e0b', S: '#0ea5e9', A: '#ef4444' };
            row.querySelectorAll('input[type="radio"]').forEach(inp => {
                const pill = inp.nextElementSibling;
                if (!pill) return;
                if (inp.checked) {
                    pill.style.background = colors[inp.value] || '#10b981';
                    pill.style.color = '#fff';
                    pill.style.borderColor = colors[inp.value] || '#10b981';
                } else {
                    pill.style.background = '#fff';
                    pill.style.color = '#475569';
                    pill.style.borderColor = '#cbd5e1';
                }
            });
        },

        _setAllEkskurHadir() {
            document.querySelectorAll('#ekJournalAttList .ek-att-row input[type="radio"][value="H"]').forEach(inp => {
                inp.checked = true;
                this._syncEkskurAttPill(inp);
            });
        },

        async saveEkskurJournal(journalId = 0) {
            const tanggal = ($('#ekJournalDate')?.value || '').trim();
            const judul = ($('#ekJournalTitle')?.value || '').trim();
            const catatan = ($('#ekJournalNote')?.value || '').trim();

            if (!tanggal || !judul) {
                Toast.show('Tanggal dan Judul kegiatan wajib diisi.', 'warning');
                return;
            }

            const attendance = [];
            document.querySelectorAll('#ekJournalAttList .ek-att-row').forEach(row => {
                const sid = Number(row.dataset.sid || 0);
                const checked = row.querySelector('input[type="radio"]:checked');
                const noteInp = row.querySelector('.ek-att-note');
                if (sid > 0) {
                    attendance.push({
                        student_id: sid,
                        status: checked ? checked.value : 'H',
                        catatan_pembina: (noteInp?.value || '').trim()
                    });
                }
            });

            const btn = $('#btnSaveEkskurJournal');
            if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }
            try {
                const res = await API.post('api/ekskur.php?action=save_journal', {
                    id: journalId || 0,
                    ekskur_id: this._ekskurState.selectedId,
                    tanggal,
                    judul_kegiatan: judul,
                    catatan,
                    foto_base64: this._ekskurPhotoBase64 || '',
                    fotos_base64: Array.isArray(this._ekskurPhotosList) ? this._ekskurPhotosList : [],
                    remove_foto: !!this._ekskurRemovePhoto,
                    attendance
                });
                if (res.success) {
                    Toast.show(res.message || 'Jurnal kegiatan berhasil disimpan.', 'success');
                    GuruApp.closeModal('ekskurJournalModal');
                    await this.loadGuruEkskurList();
                } else {
                    Toast.show(res.message || 'Gagal menyimpan jurnal.', 'error');
                }
            } catch (e) {
                Toast.show('Gagal terhubung ke server.', 'error');
            } finally {
                if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Jurnal'; }
            }
        },

        async deleteEkskurJournal(journalId) {
            if (!confirm('Hapus jurnal kegiatan dan daftar hadir pertemuan ini?')) return;
            try {
                const res = await API.post('api/ekskur.php?action=delete_journal', { id: journalId });
                if (res.success) {
                    Toast.show(res.message || 'Jurnal berhasil dihapus.', 'success');
                    await this.loadGuruEkskurList();
                } else {
                    Toast.show(res.message || 'Gagal menghapus jurnal.', 'error');
                }
            } catch (e) {
                Toast.show('Gagal terhubung ke server.', 'error');
            }
        },

        downloadGuruEkskurExcel() {
            const eid = this._ekskurState.selectedId;
            if (!eid) return;
            const tok = Auth.token || localStorage.getItem('guru_token') || '';
            window.open(`api/ekskur.php?action=export&ekskur_id=${eid}&token=${encodeURIComponent(tok)}`, '_blank');
        },

        printEkskurJournal(journalId) {
            const src = this._ekskurState.journalsData || this._ekskurState.rekapData || {};
            const journals = src.journals || [];
            const ek = src.ekskur || (this._ekskurState.items || []).find(i => Number(i.id) === Number(this._ekskurState.selectedId)) || {};
            const j = journals.find(item => Number(item.id) === Number(journalId));
            if (!j) {
                Toast.show('Data catatan kegiatan tidak ditemukan.', 'warning');
                return;
            }
            const cleanFoto = j.foto_path ? String(j.foto_path).replace(/^\/+/, '') : '';
            const fotoUrl = cleanFoto ? new URL('../' + cleanFoto, window.location.href).href : '';
            const attList = Array.isArray(j.attendances) ? j.attendances : [];
            const stLabel = { H: 'Hadir', I: 'Izin', S: 'Sakit', A: 'Alpha' };
            const attRows = attList.length ? attList.map((a, idx) => `
                <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td>${escapeHtml(a.nis || '-')}</td>
                    <td><strong>${escapeHtml(a.nama || '-')}</strong></td>
                    <td style="text-align:center;">${escapeHtml(a.kelas || '-')}</td>
                    <td style="text-align:center;font-weight:700;">${escapeHtml(stLabel[a.status] || a.status || '-')}</td>
                    <td>${escapeHtml(a.catatan_pembina || '-')}</td>
                </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:14px;">Belum ada daftar hadir tercatat.</td></tr>';

            const w = window.open('', '_blank', 'width=900,height=720');
            if (!w) { Toast.show('Izinkan pop-up browser untuk mencetak.', 'warning'); return; }
            w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Catatan Kegiatan Ekskur — ${escapeHtml(j.judul_kegiatan)}</title><style>
                body{font-family:Arial,sans-serif;padding:24px;color:#0f172a;font-size:13px;line-height:1.5;}
                h2{margin:0 0 2px;font-size:18px;}
                .sub{color:#475569;font-size:12px;margin-bottom:16px;}
                .meta{border-collapse:collapse;margin-bottom:16px;}
                .meta td{padding:3px 8px 3px 0;vertical-align:top;}
                .box{border:1px solid #cbd5e1;border-radius:8px;padding:12px 14px;margin-bottom:16px;background:#f8fafc;white-space:pre-wrap;}
                .photo-wrap{margin-bottom:18px;text-align:center;}
                .photo-wrap img{max-width:100%;max-height:340px;border-radius:10px;border:1px solid #cbd5e1;object-fit:contain;}
                table.tbl{width:100%;border-collapse:collapse;font-size:12px;}
                table.tbl th,table.tbl td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;}
                table.tbl th{background:#f1f5f9;}
                .sign{margin-top:32px;display:flex;justify-content:flex-end;}
                .sign-box{text-align:center;min-width:200px;}
                @media print{body{padding:10px;}}
            </style></head><body>
                <h2>CATATAN KEGIATAN EKSKUR</h2>
                <div class="sub">Pengembangan Diri dan Kemampuan</div>
                <table class="meta">
                    <tr><td><strong>Nama Ekskur</strong></td><td>: ${escapeHtml(ek.nama_ekskur || '-')}</td></tr>
                    <tr><td><strong>Pembina</strong></td><td>: ${escapeHtml(ek.pembina_nama || Auth.user?.nama_lengkap || '-')}</td></tr>
                    <tr><td><strong>Tanggal Kegiatan</strong></td><td>: ${escapeHtml(formatTanggal(j.tanggal))}</td></tr>
                    <tr><td><strong>Judul / Materi</strong></td><td>: ${escapeHtml(j.judul_kegiatan || '-')}</td></tr>
                    <tr><td><strong>Rekap Hadir</strong></td><td>: Hadir ${j.hadir || 0} • Izin ${j.izin || 0} • Sakit ${j.sakit || 0} • Alpha ${j.alpha || 0}</td></tr>
                </table>
                <div style="font-weight:700;margin-bottom:6px;">Uraian / Catatan Kegiatan:</div>
                <div class="box">${escapeHtml(j.catatan || '-')}</div>
                ${fotoUrl ? `<div style="font-weight:700;margin-bottom:6px;">Foto Dokumentasi Kegiatan:</div><div class="photo-wrap"><img src="${escapeHtml(fotoUrl)}" alt="Foto Kegiatan"></div>` : ''}
                <div style="font-weight:700;margin-bottom:6px;">Daftar Hadir &amp; Catatan Peserta:</div>
                <table class="tbl">
                    <thead><tr><th style="text-align:center;width:36px;">No</th><th>NIS</th><th>Nama Peserta</th><th style="text-align:center;">Kelas</th><th style="text-align:center;">Status</th><th>Catatan Pembina</th></tr></thead>
                    <tbody>${attRows}</tbody>
                </table>
                <div class="sign"><div class="sign-box">Pembina Ekskur,<br><br><br><br><strong>${escapeHtml(ek.pembina_nama || Auth.user?.nama_lengkap || '')}</strong></div></div>
                <script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script>
            </body></html>`);
            w.document.close();
        },

        printGuruEkskurRekap() {
            const d = this._ekskurState.rekapData;
            if (!d) { Toast.show('Data rekap belum dimuat.', 'warning'); return; }
            const ek = d.ekskur || {};
            const sm = d.summary || {};
            const members = d.members || [];
            const journals = d.journals || [];

            const memRows = members.length ? members.map((m, idx) => `
                <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td>${escapeHtml(m.nis || '-')}</td>
                    <td><strong>${escapeHtml(m.nama || '-')}</strong></td>
                    <td style="text-align:center;">${escapeHtml(m.kelas || '-')}</td>
                    <td style="text-align:center;">${m.hadir}</td>
                    <td style="text-align:center;">${m.izin}</td>
                    <td style="text-align:center;">${m.sakit}</td>
                    <td style="text-align:center;">${m.alpha}</td>
                    <td style="text-align:center;font-weight:700;">${m.persentase}%</td>
                    <td>${escapeHtml(m.catatan_terbaru || '-')}</td>
                </tr>
            `).join('') : '<tr><td colspan="10" style="text-align:center;color:#64748b;padding:12px;">Belum ada peserta.</td></tr>';

            const jRows = journals.length ? journals.map((j, idx) => {
                const cleanFoto = j.foto_path ? String(j.foto_path).replace(/^\/+/, '') : '';
                const fotoUrl = cleanFoto ? new URL('../' + cleanFoto, window.location.href).href : '';
                return `
                <tr>
                    <td style="text-align:center;">${idx + 1}</td>
                    <td style="white-space:nowrap;">${escapeHtml(formatTanggal(j.tanggal))}</td>
                    <td><strong>${escapeHtml(j.judul_kegiatan || '-')}</strong></td>
                    <td style="white-space:pre-wrap;">${escapeHtml(j.catatan || '-')}</td>
                    <td style="text-align:center;">${fotoUrl ? `<img src="${escapeHtml(fotoUrl)}" style="width:140px;height:100px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;">` : '-'}</td>
                    <td style="text-align:center;white-space:nowrap;">H:${j.hadir} I:${j.izin} S:${j.sakit} A:${j.alpha}</td>
                </tr>`;
            }).join('') : '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:12px;">Belum ada catatan kegiatan.</td></tr>';

            const w = window.open('', '_blank', 'width=960,height=740');
            if (!w) { Toast.show('Izinkan pop-up browser untuk mencetak.', 'warning'); return; }
            w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Rekap Ekskur — ${escapeHtml(ek.nama_ekskur || '')}</title><style>
                body{font-family:Arial,sans-serif;padding:22px;color:#0f172a;font-size:12px;line-height:1.45;}
                h2{margin:0 0 2px;font-size:17px;}
                .sub{color:#475569;margin-bottom:14px;}
                .meta{border-collapse:collapse;margin-bottom:14px;}
                .meta td{padding:2px 8px 2px 0;}
                h3{margin:16px 0 6px;font-size:13px;}
                table.tbl{width:100%;border-collapse:collapse;margin-bottom:14px;}
                table.tbl th,table.tbl td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;}
                table.tbl th{background:#f1f5f9;}
                @media print{body{padding:8px;}}
            </style></head><body>
                <h2>REKAPITULASI KEGIATAN EKSKUR</h2>
                <div class="sub">Pengembangan Diri dan Kemampuan</div>
                <table class="meta">
                    <tr><td><strong>Nama Ekskur</strong></td><td>: ${escapeHtml(ek.nama_ekskur || '-')}</td></tr>
                    <tr><td><strong>Pembina</strong></td><td>: ${escapeHtml(ek.pembina_nama || Auth.user?.nama_lengkap || '-')}</td></tr>
                    <tr><td><strong>Total Peserta / Pertemuan</strong></td><td>: ${sm.total_peserta || 0} peserta • ${sm.total_kegiatan || 0} pertemuan (Rata-rata Hadir ${sm.rata_kehadiran || 0}%)</td></tr>
                </table>
                <h3>A. Daftar Peserta &amp; Kehadiran</h3>
                <table class="tbl">
                    <thead><tr><th style="text-align:center;">No</th><th>NIS</th><th>Nama</th><th style="text-align:center;">Kelas</th><th style="text-align:center;">H</th><th style="text-align:center;">I</th><th style="text-align:center;">S</th><th style="text-align:center;">A</th><th style="text-align:center;">%</th><th>Catatan Pembina</th></tr></thead>
                    <tbody>${memRows}</tbody>
                </table>
                <h3>B. Catatan Kegiatan &amp; Foto Dokumentasi</h3>
                <table class="tbl">
                    <thead><tr><th style="text-align:center;">No</th><th>Tanggal</th><th>Judul / Materi</th><th>Catatan Kegiatan</th><th style="text-align:center;">Foto</th><th style="text-align:center;">Hadir</th></tr></thead>
                    <tbody>${jRows}</tbody>
                </table>
                <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
            </body></html>`);
            w.document.close();
        },

        // --- INLINE CHECKLIST IBADAH WIDGET ON DASHBOARD ---
        _homeIbadahOpen: false,
        _homeIbadahData: null,
        _homeIbadahForm: null,
        _homeIbadahSeq: 0,
        _homeIbadahStatus: 'idle',

        async loadHomeIbadahWidget() {
            const box = $('#homeIbadahWidget');
            if (!box) return;
            try {
                const res = await API.get('api/ibadah.php?action=get&tanggal=' + encodeURIComponent(getTanggalIni()));
                if (!res || !res.success || !res.data) {
                    box.innerHTML = '';
                    return;
                }
                this._homeIbadahData = res.data;
                const e = res.data.entry || {};
                const defLoc = res.data.default_location || 'masjid';
                this._homeIbadahForm = {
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
                this._homeIbadahStatus = 'idle';
                this._paintHomeIbadahWidget();
            } catch (e) {
                box.innerHTML = '';
            }
        },

        _ibadahLocMeta(loc) {
            if (loc === 'gsg') return { key: 'gsg', label: 'GSG', text: 'Di GSG', icon: '🏛️', color: '#7c3aed', bg: '#f5f3ff' };
            if (loc === 'rumah') return { key: 'rumah', label: 'Rumah', text: 'Di Rumah', icon: '🏠', color: '#0284c7', bg: '#f0f9ff' };
            return { key: 'masjid', label: 'Masjid', text: 'Di Masjid', icon: '🕌', color: '#059669', bg: '#ecfdf5' };
        },

        _paintHomeIbadahWidget() {
            const box = $('#homeIbadahWidget');
            const d = this._homeIbadahData;
            const f = this._homeIbadahForm;
            if (!box || !d || !f) return;

            const prayers = [
                { key: 'subuh', label: 'Subuh', icon: '🌅' },
                { key: 'dzuhur', label: 'Dzuhur', icon: '☀️' },
                { key: 'ashar', label: 'Ashar', icon: '🌤️' },
                { key: 'maghrib', label: 'Maghrib', icon: '🌇' },
                { key: 'isya', label: 'Isya', icon: '🌙' }
            ];
            const sholatDone = prayers.reduce((acc, p) => acc + (f[p.key] ? 1 : 0), 0);
            const totalDone = sholatDone + (f.tilawah ? 1 : 0) + (f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0);
            const pct = Math.round((totalDone / 8) * 100);

            const sholatBg = sholatDone === 5 ? '#ecfdf5' : (sholatDone > 0 ? '#fffbeb' : '#f8fafc');
            const sholatBd = sholatDone === 5 ? '#10b981' : (sholatDone > 0 ? '#f59e0b' : '#e2e8f0');
            const sholatFg = sholatDone === 5 ? '#047857' : (sholatDone > 0 ? '#b45309' : '#475569');

            const tilOn = !!f.tilawah;
            const tilSurahShort = (f.tilawah_surah || '').trim();
            const tilBadgeTxt = tilOn
                ? (tilSurahShort ? (tilSurahShort.length > 9 ? tilSurahShort.slice(0, 9) + '…' : tilSurahShort) : '✓ Sudah')
                : 'Belum';

            const amalanTile = (key, icon, label, activeBg, activeBd, activeFg) => {
                const on = !!f[key];
                return `
                    <button type="button" onclick="Pages.toggleHomeIbadahAmalan('${key}')" style="border:1.5px solid ${on ? activeBd : '#e2e8f0'}; background:${on ? activeBg : '#f8fafc'}; border-radius:14px; padding:10px 4px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:4px; position:relative; transition:all 0.15s ease;">
                        <span style="font-size:1.15rem; line-height:1;">${icon}</span>
                        <span style="font-size:0.68rem; font-weight:800; color:${on ? activeFg : '#475569'};">${label}</span>
                        <span style="font-size:0.62rem; font-weight:800; padding:1px 7px; border-radius:99px; background:${on ? activeFg : '#e2e8f0'}; color:${on ? '#fff' : '#64748b'};">${on ? '✓ Sudah' : 'Belum'}</span>
                    </button>
                `;
            };

            const statusTxt = this._homeIbadahStatus === 'saving'
                ? '<span style="color:#2563eb;">⏳ Menyimpan...</span>'
                : (this._homeIbadahStatus === 'saved'
                    ? '<span style="color:#059669;">✓ Tersimpan</span>'
                    : (this._homeIbadahStatus === 'error' ? '<span style="color:#dc2626;">⚠️ Gagal</span>' : ''));

            box.innerHTML = `
                <div style="background:#fff; border:1px solid #d1fae5; border-radius:18px; padding:13px 13px 12px; box-shadow:0 3px 12px rgba(5,150,105,0.08);">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
                        <div style="display:flex; align-items:center; gap:7px;">
                            <span style="font-size:0.84rem; font-weight:800; color:#064e3b;">🕌 Ibadah Hari Ini</span>
                            <span style="font-size:0.68rem; font-weight:800; padding:2px 8px; border-radius:99px; background:${totalDone >= 8 ? '#059669' : '#ecfdf5'}; color:${totalDone >= 8 ? '#fff' : '#047857'};">${totalDone}/8</span>
                            <span style="font-size:0.66rem; font-weight:700;">${statusTxt}</span>
                        </div>
                        <a href="#/ibadah" style="font-size:0.71rem; font-weight:700; color:#059669; text-decoration:none; white-space:nowrap;">Riwayat &rsaquo;</a>
                    </div>
                    <div style="height:5px; background:#ecfdf5; border-radius:99px; overflow:hidden; margin-bottom:10px;">
                        <div style="height:100%; width:${pct}%; background:linear-gradient(90deg,#10b981,#059669); border-radius:99px; transition:width 0.25s ease;"></div>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:7px;">
                        <button type="button" onclick="Pages.openHomeSholatSheet()" style="border:1.5px solid ${sholatBd}; background:${sholatBg}; border-radius:14px; padding:10px 4px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:4px; transition:all 0.15s ease;">
                            <span style="font-size:1.15rem; line-height:1;">🕌</span>
                            <span style="font-size:0.68rem; font-weight:800; color:${sholatFg};">Sholat</span>
                            <span style="font-size:0.64rem; font-weight:900; padding:1px 8px; border-radius:99px; background:${sholatDone === 5 ? '#059669' : (sholatDone > 0 ? '#f59e0b' : '#e2e8f0')}; color:${sholatDone > 0 ? '#fff' : '#64748b'};">${sholatDone}/5</span>
                        </button>
                        <button type="button" onclick="Pages.openHomeTilawahSheet()" style="border:1.5px solid ${tilOn ? '#10b981' : '#e2e8f0'}; background:${tilOn ? '#ecfdf5' : '#f8fafc'}; border-radius:14px; padding:10px 4px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:4px; transition:all 0.15s ease; min-width:0;">
                            <span style="font-size:1.15rem; line-height:1;">📖</span>
                            <span style="font-size:0.68rem; font-weight:800; color:${tilOn ? '#047857' : '#475569'};">Tilawah</span>
                            <span style="font-size:0.6rem; font-weight:800; padding:1px 6px; border-radius:99px; background:${tilOn ? '#047857' : '#e2e8f0'}; color:${tilOn ? '#fff' : '#64748b'}; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(tilBadgeTxt)}</span>
                        </button>
                        ${amalanTile('dzikir', '📿', 'Dzikir', '#f0f9ff', '#0284c7', '#0369a1')}
                        ${amalanTile('tadabbur', '🌿', 'Tadabbur', '#f5f3ff', '#7c3aed', '#6d28d9')}
                    </div>
                </div>
            `;

            if (this._homeIbadahOpen) {
                this._paintHomeSholatSheet();
            }
            if (this._homeTilawahOpen && !(document.activeElement && document.activeElement.id === 'homeTilawahSurahInput')) {
                this._paintHomeTilawahSheet();
            }
        },

        openHomeSholatSheet() {
            if (!this._homeIbadahData || !this._homeIbadahForm) return;
            this.closeHomeTilawahSheet();
            this._homeIbadahOpen = true;
            if (!document.getElementById('guruSholatSheetStyle')) {
                const st = document.createElement('style');
                st.id = 'guruSholatSheetStyle';
                st.textContent = '@keyframes guruSholatFade{from{opacity:0}to{opacity:1}}@keyframes guruSholatSlide{from{transform:translateY(100%)}to{transform:translateY(0)}}';
                document.head.appendChild(st);
            }
            let ov = document.getElementById('guruHomeSholatOverlay');
            if (!ov) {
                ov = document.createElement('div');
                ov.id = 'guruHomeSholatOverlay';
                ov.style.cssText = 'position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,0.5);backdrop-filter:blur(2px);display:flex;align-items:flex-end;justify-content:center;animation:guruSholatFade 0.18s ease;';
                ov.addEventListener('click', (ev) => {
                    if (ev.target === ov) Pages.closeHomeSholatSheet();
                });
                ov.innerHTML = '<div id="guruHomeSholatCard" style="width:100%;max-width:480px;background:#fff;border-radius:24px 24px 0 0;padding:10px 16px calc(18px + env(safe-area-inset-bottom, 0px));box-shadow:0 -12px 36px rgba(15,23,42,0.22);animation:guruSholatSlide 0.24s cubic-bezier(0.22,1,0.36,1);max-height:86vh;overflow-y:auto;"></div>';
                document.body.appendChild(ov);
            }
            document.body.style.overflow = 'hidden';
            this._paintHomeSholatSheet();
        },

        closeHomeSholatSheet() {
            this._homeIbadahOpen = false;
            const ov = document.getElementById('guruHomeSholatOverlay');
            if (ov) ov.remove();
            if (!this._homeTilawahOpen) document.body.style.overflow = '';
        },

        _paintHomeSholatSheet() {
            const card = document.getElementById('guruHomeSholatCard');
            const d = this._homeIbadahData;
            const f = this._homeIbadahForm;
            if (!card || !d || !f) return;

            const prayers = [
                { key: 'subuh',   label: 'Sholat Subuh',   icon: '🌅', hint: 'Fajar' },
                { key: 'dzuhur',  label: 'Sholat Dzuhur',  icon: '☀️', hint: 'Siang' },
                { key: 'ashar',   label: 'Sholat Ashar',   icon: '🌤️', hint: 'Sore' },
                { key: 'maghrib', label: 'Sholat Maghrib', icon: '🌇', hint: 'Petang' },
                { key: 'isya',    label: 'Sholat Isya',    icon: '🌙', hint: 'Malam' }
            ];
            const isFemale = d.jenis_kelamin === 'P';
            const defLoc = d.default_location || (isFemale ? 'rumah' : 'masjid');
            const sholatDone = prayers.reduce((acc, p) => acc + (f[p.key] ? 1 : 0), 0);

            const statusPill = this._homeIbadahStatus === 'saving'
                ? '<span style="color:#2563eb;font-weight:700;">⏳ Menyimpan otomatis...</span>'
                : (this._homeIbadahStatus === 'error'
                    ? '<span onclick="Pages._saveHomeIbadahAuto()" style="color:#dc2626;font-weight:700;cursor:pointer;">⚠️ Gagal simpan — ketuk coba lagi</span>'
                    : '<span style="color:#059669;font-weight:700;">✓ Tersimpan otomatis saat dicentang</span>');

            card.innerHTML = `
                <div style="width:42px;height:4px;border-radius:99px;background:#cbd5e1;margin:0 auto 12px;"></div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">
                    <div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <span style="font-size:1.02rem;font-weight:900;color:#0f172a;">🕌 Sholat 5 Waktu</span>
                            <span style="font-size:0.74rem;font-weight:900;padding:2px 9px;border-radius:99px;background:${sholatDone === 5 ? '#059669' : (sholatDone > 0 ? '#f59e0b' : '#e2e8f0')};color:${sholatDone > 0 ? '#fff' : '#475569'};">${sholatDone}/5</span>
                        </div>
                        <div style="font-size:0.71rem;color:#64748b;margin-top:2px;">${isFemale ? '👩 Default Rumah' : '👨 Default Masjid'} • Pilih Masjid / GSG / Rumah</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:6px;">
                        <button type="button" onclick="Pages.checkAllHomeSholat()" style="border:1px solid #a7f3d0;background:#ecfdf5;color:#047857;border-radius:10px;padding:6px 10px;font-size:0.72rem;font-weight:800;cursor:pointer;">✓ Semua</button>
                        <button type="button" onclick="Pages.closeHomeSholatSheet()" style="border:none;background:#f1f5f9;color:#475569;width:32px;height:32px;border-radius:50%;font-size:0.9rem;font-weight:800;cursor:pointer;">✕</button>
                    </div>
                </div>

                <div style="display:flex;flex-direction:column;gap:9px;margin-bottom:12px;">
                    ${prayers.map(p => {
                        const on = !!f[p.key];
                        const loc = f[p.key + '_loc'] || defLoc;
                        const lm = this._ibadahLocMeta(loc);
                        return `
                            <div style="padding:10px 12px;border-radius:15px;border:1.5px solid ${on ? '#10b981' : '#e2e8f0'};background:${on ? '#f0fdf4' : '#f8fafc'};transition:all 0.15s ease;">
                                <div onclick="Pages.toggleHomeSholat('${p.key}')" style="display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;margin-bottom:8px;">
                                    <div style="display:flex;align-items:center;gap:10px;">
                                        <span style="width:24px;height:24px;border-radius:8px;border:2px solid ${on ? '#059669' : '#cbd5e1'};background:${on ? '#059669' : '#fff'};color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:0.8rem;font-weight:900;flex-shrink:0;">${on ? '✓' : ''}</span>
                                        <span style="font-size:0.88rem;font-weight:800;color:#0f172a;">${p.icon} ${p.label}</span>
                                    </div>
                                    <span style="font-size:0.69rem;font-weight:800;color:${on ? lm.color : '#94a3b8'};">${on ? (lm.icon + ' ' + lm.text) : 'Belum'}</span>
                                </div>
                                <div style="display:grid;grid-template-columns:repeat(3,1fr);background:#e2e8f0;border-radius:10px;padding:3px;gap:3px;${on ? '' : 'opacity:0.6;'}">
                                    <button type="button" onclick="Pages.setHomeSholatLoc('${p.key}','masjid')" style="border:none;border-radius:8px;padding:6px 4px;font-size:0.71rem;font-weight:800;cursor:pointer;background:${on && loc === 'masjid' ? '#059669' : 'transparent'};color:${on && loc === 'masjid' ? '#fff' : '#475569'};">🕌 Masjid</button>
                                    <button type="button" onclick="Pages.setHomeSholatLoc('${p.key}','gsg')" style="border:none;border-radius:8px;padding:6px 4px;font-size:0.71rem;font-weight:800;cursor:pointer;background:${on && loc === 'gsg' ? '#7c3aed' : 'transparent'};color:${on && loc === 'gsg' ? '#fff' : '#475569'};">🏛️ GSG</button>
                                    <button type="button" onclick="Pages.setHomeSholatLoc('${p.key}','rumah')" style="border:none;border-radius:8px;padding:6px 4px;font-size:0.71rem;font-weight:800;cursor:pointer;background:${on && loc === 'rumah' ? '#0284c7' : 'transparent'};color:${on && loc === 'rumah' ? '#fff' : '#475569'};">🏠 Rumah</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>

                <div style="text-align:center;font-size:0.73rem;margin-bottom:10px;">${statusPill}</div>
                <button type="button" onclick="Pages.closeHomeSholatSheet()" style="width:100%;padding:12px;border:none;border-radius:14px;background:#0f172a;color:#fff;font-weight:800;font-size:0.88rem;cursor:pointer;">Selesai</button>
            `;
        },

        _homeTilawahOpen: false,
        _homeTilawahTimer: null,

        openHomeTilawahSheet() {
            if (!this._homeIbadahData || !this._homeIbadahForm) return;
            this.closeHomeSholatSheet();
            this._homeTilawahOpen = true;
            if (!document.getElementById('guruSholatSheetStyle')) {
                const st = document.createElement('style');
                st.id = 'guruSholatSheetStyle';
                st.textContent = '@keyframes guruSholatFade{from{opacity:0}to{opacity:1}}@keyframes guruSholatSlide{from{transform:translateY(100%)}to{transform:translateY(0)}}';
                document.head.appendChild(st);
            }
            let ov = document.getElementById('guruHomeTilawahOverlay');
            if (!ov) {
                ov = document.createElement('div');
                ov.id = 'guruHomeTilawahOverlay';
                ov.style.cssText = 'position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,0.5);backdrop-filter:blur(2px);display:flex;align-items:flex-end;justify-content:center;animation:guruSholatFade 0.18s ease;';
                ov.addEventListener('click', (ev) => {
                    if (ev.target === ov) Pages.closeHomeTilawahSheet();
                });
                ov.innerHTML = '<div id="guruHomeTilawahCard" style="width:100%;max-width:480px;background:#fff;border-radius:24px 24px 0 0;padding:10px 16px calc(18px + env(safe-area-inset-bottom, 0px));box-shadow:0 -12px 36px rgba(15,23,42,0.22);animation:guruSholatSlide 0.24s cubic-bezier(0.22,1,0.36,1);max-height:85vh;overflow-y:auto;"></div>';
                document.body.appendChild(ov);
            }
            document.body.style.overflow = 'hidden';
            this._paintHomeTilawahSheet();
        },

        closeHomeTilawahSheet() {
            if (this._homeTilawahTimer) {
                clearTimeout(this._homeTilawahTimer);
                this._homeTilawahTimer = null;
                this._saveHomeIbadahAuto();
            }
            this._homeTilawahOpen = false;
            const ov = document.getElementById('guruHomeTilawahOverlay');
            if (ov) ov.remove();
            if (!this._homeIbadahOpen) document.body.style.overflow = '';
        },

        _paintHomeTilawahSheet() {
            const card = document.getElementById('guruHomeTilawahCard');
            const f = this._homeIbadahForm;
            if (!card || !f) return;
            const on = !!f.tilawah;
            const quickSurahs = ['QS. Al-Baqarah', 'QS. Al-Kahfi', 'QS. Yasin', 'QS. Ar-Rahman', "QS. Al-Waqi'ah", 'QS. Al-Mulk', 'Juz Amma'];
            const statusPill = this._homeIbadahStatus === 'saving'
                ? '<span style="color:#2563eb;font-weight:700;">⏳ Menyimpan otomatis...</span>'
                : (this._homeIbadahStatus === 'error'
                    ? '<span onclick="Pages._saveHomeIbadahAuto()" style="color:#dc2626;font-weight:700;cursor:pointer;">⚠️ Gagal simpan — ketuk coba lagi</span>'
                    : '<span style="color:#059669;font-weight:700;">✓ Tersimpan otomatis</span>');

            card.innerHTML = `
                <div style="width:42px;height:4px;border-radius:99px;background:#cbd5e1;margin:0 auto 12px;"></div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">
                    <div>
                        <div style="font-size:1.02rem;font-weight:900;color:#0f172a;">📖 Tilawah Al-Qur'an</div>
                        <div style="font-size:0.72rem;color:#64748b;margin-top:2px;">Centang &amp; catat QS / Surah yang dibaca hari ini</div>
                    </div>
                    <button type="button" onclick="Pages.closeHomeTilawahSheet()" style="border:none;background:#f1f5f9;color:#475569;width:32px;height:32px;border-radius:50%;font-size:0.9rem;font-weight:800;cursor:pointer;">✕</button>
                </div>

                <div onclick="Pages.toggleHomeTilawahCheck()" style="cursor:pointer;padding:12px 14px;border-radius:15px;border:1.5px solid ${on ? '#10b981' : '#e2e8f0'};background:${on ? '#ecfdf5' : '#f8fafc'};display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;">
                    <div style="display:flex;align-items:center;gap:10px;">
                        <span style="width:26px;height:26px;border-radius:8px;border:2px solid ${on ? '#059669' : '#cbd5e1'};background:${on ? '#059669' : '#fff'};color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:0.84rem;font-weight:900;">${on ? '✓' : ''}</span>
                        <div>
                            <div style="font-size:0.88rem;font-weight:800;color:#0f172a;">Sudah Tilawah Hari Ini</div>
                            <div style="font-size:0.71rem;color:${on ? '#047857' : '#64748b'};">${on ? 'Alhamdulillah, tercatat sudah tilawah' : 'Ketuk untuk menandai sudah tilawah'}</div>
                        </div>
                    </div>
                    <span style="font-size:0.7rem;font-weight:800;padding:3px 9px;border-radius:99px;background:${on ? '#059669' : '#e2e8f0'};color:${on ? '#fff' : '#64748b'};">${on ? 'Sudah' : 'Belum'}</span>
                </div>

                <div style="margin-bottom:10px;">
                    <label class="smooth-field-lbl">QS / Surah &amp; Ayat (Opsional)</label>
                    <input type="text" id="homeTilawahSurahInput" class="smooth-input" value="${escapeHtml(f.tilawah_surah || '')}" oninput="Pages.onHomeTilawahSurahInput(this.value)" placeholder="Contoh: QS. Al-Kahfi ayat 1-20" maxlength="160">
                </div>

                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
                    ${quickSurahs.map(s => `<button type="button" onclick="Pages.pickHomeTilawahSurah('${s.replace(/'/g, "\\'")}')" style="border:1px solid #d1fae5;background:#f0fdf4;color:#047857;border-radius:99px;padding:5px 10px;font-size:0.71rem;font-weight:700;cursor:pointer;">${escapeHtml(s)}</button>`).join('')}
                </div>

                <div id="homeTilawahStatusTxt" style="text-align:center;font-size:0.73rem;margin-bottom:10px;">${statusPill}</div>
                <button type="button" onclick="Pages.closeHomeTilawahSheet()" style="width:100%;padding:12px;border:none;border-radius:14px;background:#059669;color:#fff;font-weight:800;font-size:0.88rem;cursor:pointer;">Selesai</button>
            `;
        },

        toggleHomeTilawahCheck() {
            if (!this._homeIbadahForm) return;
            const next = this._homeIbadahForm.tilawah ? 0 : 1;
            this._homeIbadahForm.tilawah = next;
            if (next === 0) this._homeIbadahForm.tilawah_surah = '';
            this._homeIbadahStatus = 'saving';
            this._paintHomeIbadahWidget();
            this._paintHomeTilawahSheet();
            this._saveHomeIbadahAuto();
        },

        pickHomeTilawahSurah(surah) {
            if (!this._homeIbadahForm) return;
            this._homeIbadahForm.tilawah = 1;
            this._homeIbadahForm.tilawah_surah = surah + ' ';
            this._homeIbadahStatus = 'saving';
            this._paintHomeIbadahWidget();
            this._paintHomeTilawahSheet();
            const inp = document.getElementById('homeTilawahSurahInput');
            if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
            this._saveHomeIbadahAuto();
        },

        onHomeTilawahSurahInput(val) {
            if (!this._homeIbadahForm) return;
            this._homeIbadahForm.tilawah_surah = val;
            if (val.trim() !== '') this._homeIbadahForm.tilawah = 1;
            this._homeIbadahStatus = 'saving';
            const stEl = document.getElementById('homeTilawahStatusTxt');
            if (stEl) stEl.innerHTML = '<span style="color:#2563eb;font-weight:700;">⏳ Menyimpan otomatis...</span>';
            if (this._homeTilawahTimer) clearTimeout(this._homeTilawahTimer);
            this._homeTilawahTimer = setTimeout(() => {
                this._homeTilawahTimer = null;
                this._saveHomeIbadahAuto();
            }, 550);
        },

        toggleHomeSholatDrawer() {
            if (this._homeIbadahOpen) this.closeHomeSholatSheet();
            else this.openHomeSholatSheet();
        },

        toggleHomeSholat(key) {
            if (!this._homeIbadahForm || !this._homeIbadahData) return;
            const next = this._homeIbadahForm[key] ? 0 : 1;
            this._homeIbadahForm[key] = next;
            if (next === 1 && !this._homeIbadahForm[key + '_loc']) {
                this._homeIbadahForm[key + '_loc'] = this._homeIbadahData.default_location || 'masjid';
            }
            this._homeIbadahStatus = 'saving';
            this._paintHomeIbadahWidget();
            this._saveHomeIbadahAuto();
        },

        setHomeSholatLoc(key, loc) {
            if (!this._homeIbadahForm) return;
            this._homeIbadahForm[key] = 1;
            this._homeIbadahForm[key + '_loc'] = ['masjid', 'gsg', 'rumah'].includes(loc) ? loc : 'masjid';
            this._homeIbadahStatus = 'saving';
            this._paintHomeIbadahWidget();
            this._saveHomeIbadahAuto();
        },

        checkAllHomeSholat() {
            if (!this._homeIbadahForm || !this._homeIbadahData) return;
            const defLoc = this._homeIbadahData.default_location || 'masjid';
            ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].forEach(k => {
                if (!this._homeIbadahForm[k]) {
                    this._homeIbadahForm[k] = 1;
                    this._homeIbadahForm[k + '_loc'] = defLoc;
                }
            });
            this._homeIbadahStatus = 'saving';
            this._paintHomeIbadahWidget();
            this._saveHomeIbadahAuto();
        },

        toggleHomeIbadahAmalan(key) {
            if (!this._homeIbadahForm) return;
            this._homeIbadahForm[key] = this._homeIbadahForm[key] ? 0 : 1;
            this._homeIbadahStatus = 'saving';
            this._paintHomeIbadahWidget();
            this._saveHomeIbadahAuto();
        },

        async _saveHomeIbadahAuto() {
            if (!this._homeIbadahForm) return;
            const seq = ++this._homeIbadahSeq;
            const payload = Object.assign({}, this._homeIbadahForm);
            try {
                const res = await API.post('api/ibadah.php?action=save', payload);
                if (seq !== this._homeIbadahSeq) return;
                if (res && res.success && res.data) {
                    this._homeIbadahData = res.data;
                    this._homeIbadahStatus = 'saved';
                    const stEl = document.getElementById('homeTilawahStatusTxt');
                    if (stEl) stEl.innerHTML = '<span style="color:#059669;font-weight:700;">✓ Tersimpan otomatis</span>';
                    this._paintHomeIbadahWidget();
                } else {
                    this._homeIbadahStatus = 'error';
                    const stEl = document.getElementById('homeTilawahStatusTxt');
                    if (stEl) stEl.innerHTML = '<span onclick="Pages._saveHomeIbadahAuto()" style="color:#dc2626;font-weight:700;cursor:pointer;">⚠️ Gagal simpan — ketuk coba lagi</span>';
                    this._paintHomeIbadahWidget();
                    Toast.show(res?.message || 'Gagal menyimpan checklist ibadah.', 'error');
                }
            } catch (e) {
                if (seq !== this._homeIbadahSeq) return;
                this._homeIbadahStatus = 'error';
                this._paintHomeIbadahWidget();
                Toast.show('Gagal terhubung ke server.', 'error');
            }
        },

        // --- CHECKLIST IBADAH HARIAN PTK ---
        _ibadahData: null,
        _ibadahForm: null,
        _ibadahSaveSeq: 0,
        _ibadahSaveStatus: 'idle',
        _ibadahNoteTimer: null,

        async renderIbadah(selectedDate) {
            const targetDate = selectedDate || (this._ibadahData && this._ibadahData.tanggal) || getTanggalIni();
            const main = $('#appContent');
            if (!main) return;
            main.innerHTML = `
                <div class="page-enter">
                    <div class="subpage-hero">
                        <div class="subpage-hero-row">
                            <div class="subpage-hero-left">
                                <button type="button" class="subpage-back-btn" onclick="location.hash='#/home'" aria-label="Kembali">
                                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                                </button>
                                <div style="min-width:0;">
                                    <h2 class="subpage-hero-title">Checklist Ibadah</h2>
                                    <div class="subpage-hero-sub">Sholat 5 Waktu, Tilawah, Dzikir &amp; Tadabbur</div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div id="guruIbadahContainer">
                        <div class="skeleton skeleton-card" style="height:120px; margin-bottom:12px; border-radius:18px;"></div>
                        <div class="skeleton skeleton-card" style="height:260px; border-radius:18px;"></div>
                    </div>
                </div>
            `;

            try {
                const res = await API.get(`api/ibadah.php?action=get&tanggal=${encodeURIComponent(targetDate)}`);
                if (!res || !res.success || !res.data) {
                    $('#guruIbadahContainer').innerHTML = `<div class="empty-state"><p>${escapeHtml(res?.message || 'Gagal memuat checklist ibadah.')}</p></div>`;
                    return;
                }
                this._ibadahData = res.data;
                const e = res.data.entry;
                const defLoc = res.data.default_location || 'masjid';
                this._ibadahForm = {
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
                this._paintIbadahUI();
            } catch (err) {
                $('#guruIbadahContainer').innerHTML = `<div class="empty-state"><p>Terjadi kesalahan saat memuat data ibadah.</p></div>`;
            }
        },

        _paintIbadahUI() {
            const wrap = $('#guruIbadahContainer');
            if (!wrap || !this._ibadahData || !this._ibadahForm) return;

            const d = this._ibadahData;
            const f = this._ibadahForm;
            const isFemale = d.jenis_kelamin === 'P';
            const defLoc = d.default_location || (isFemale ? 'rumah' : 'masjid');
            const today = d.today || getTanggalIni();

            const prayers = [
                { key: 'subuh',   label: 'Sholat Subuh',   icon: '🌅', hint: 'Fajar' },
                { key: 'dzuhur',  label: 'Sholat Dzuhur',  icon: '☀️', hint: 'Siang' },
                { key: 'ashar',   label: 'Sholat Ashar',   icon: '🌤️', hint: 'Sore' },
                { key: 'maghrib', label: 'Sholat Maghrib', icon: '🌇', hint: 'Petang' },
                { key: 'isya',    label: 'Sholat Isya',    icon: '🌙', hint: 'Malam' }
            ];
            const amalans = [
                { key: 'tilawah',  label: 'Tilawah Al-Qur\'an', desc: 'Membaca Al-Qur\'an hari ini', icon: '📖', color: '#059669', bg: '#ecfdf5', bd: '#a7f3d0' },
                { key: 'dzikir',   label: 'Dzikir',             desc: 'Dzikir pagi / petang / ba\'da sholat', icon: '📿', color: '#0284c7', bg: '#f0f9ff', bd: '#bae6fd' },
                { key: 'tadabbur', label: 'Tadabbur',           desc: 'Merenungi makna ayat / kajian', icon: '🌿', color: '#7c3aed', bg: '#f5f3ff', bd: '#ddd6fe' }
            ];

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
            let amalanDone = (f.tilawah ? 1 : 0) + (f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0);
            const isHaid = isFemale && !!f.is_haid;
            if (isHaid) {
                sholatDone = 0;
                amalanDone = (f.dzikir ? 1 : 0) + (f.tadabbur ? 1 : 0);
            }
            const maxScore = isHaid ? 2 : 8;
            const totalDone = sholatDone + amalanDone;
            const pct = Math.round((totalDone / maxScore) * 100);
            const sm = d.summary || {};
            const history = d.history || [];

            wrap.innerHTML = `
                ${isFemale ? `
                <!-- Mode Annisa' (Khusus Perempuan) -->
                <div style="background:${isHaid ? '#fdf2f8' : '#fff'}; border:1.5px solid ${isHaid ? '#ec4899' : '#fbcfe8'}; border-radius:16px; padding:12px 14px; margin-bottom:12px;">
                    <div onclick="Pages.toggleIbadahHaid()" style="display:flex; align-items:center; justify-content:space-between; gap:10px; cursor:pointer;">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div style="width:36px; height:36px; border-radius:10px; background:${isHaid ? '#ec4899' : '#fce7f3'}; color:${isHaid ? '#fff' : '#be185d'}; display:flex; align-items:center; justify-content:center; font-size:1.15rem; flex-shrink:0;">🌸</div>
                            <div>
                                <div style="font-weight:800; font-size:0.86rem; color:#9d174d;">Mode Annisa' (Haid / Uzur Syar'i)</div>
                                <div style="font-size:0.7rem; color:#be185d;">${isHaid ? 'Aktif — Sholat & Tilawah diliburkan, fokus Dzikir & Tadabbur (skor /2)' : 'Ketuk jika sedang berhalangan (haid / uzur syar\'i)'}</div>
                            </div>
                        </div>
                        <div style="width:44px; height:24px; border-radius:99px; background:${isHaid ? '#ec4899' : '#e2e8f0'}; position:relative; transition:all 0.2s; flex-shrink:0;">
                            <div style="width:20px; height:20px; border-radius:50%; background:#fff; position:absolute; top:2px; left:${isHaid ? '22px' : '2px'}; transition:all 0.2s; box-shadow:0 1px 3px rgba(0,0,0,0.2);"></div>
                        </div>
                    </div>
                    ${isHaid ? `
                        <div style="margin-top:10px; padding-top:8px; border-top:1px dashed #f9a8d4;">
                            <input type="text" id="guruAnnisaCatatan" value="${escapeHtml(f.annisa_catatan || '')}" oninput="Pages.onAnnisaCatatanInput(this.value)" onblur="Pages.saveIbadah(true, true)" placeholder="Catatan opsional (mis. hari ke-3)..." maxlength="255" style="width:100%; padding:8px 10px; border:1px solid #f472b6; border-radius:9px; font-size:0.8rem; background:#fff; box-sizing:border-box;">
                        </div>
                    ` : ''}
                </div>
                ` : ''}

                <!-- Date & Gender Default Banner -->
                <div style="background:${isHaid ? 'linear-gradient(135deg,#9d174d 0%,#db2777 60%,#ec4899 100%)' : 'linear-gradient(135deg,#065f46 0%,#059669 60%,#10b981 100%)'}; color:#fff; border-radius:18px; padding:16px; margin-bottom:14px; box-shadow:0 8px 22px rgba(5,150,105,0.22);">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
                        <div style="display:flex; align-items:center; gap:6px;">
                            <button type="button" onclick="Pages.shiftIbadahDate(-1)" style="width:32px; height:32px; border-radius:10px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#fff; font-weight:800; cursor:pointer;">‹</button>
                            <input type="date" id="guruIbadahDate" value="${escapeHtml(f.tanggal)}" max="${escapeHtml(today)}" onchange="Pages.renderIbadah(this.value)" style="background:rgba(255,255,255,0.16); color:#fff; border:1px solid rgba(255,255,255,0.3); border-radius:10px; padding:6px 10px; font-weight:700; font-size:0.82rem; outline:none;">
                            <button type="button" onclick="Pages.shiftIbadahDate(1)" ${f.tanggal >= today ? 'disabled style="opacity:0.4; width:32px; height:32px; border-radius:10px; border:1px solid rgba(255,255,255,0.2); background:rgba(255,255,255,0.08); color:#fff; font-weight:800;"' : 'style="width:32px; height:32px; border-radius:10px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#fff; font-weight:800; cursor:pointer;"'}>›</button>
                        </div>
                        <span style="font-size:0.7rem; font-weight:700; padding:4px 10px; border-radius:99px; background:rgba(255,255,255,0.18); border:1px solid rgba(255,255,255,0.25);">
                            ${isHaid ? '🌸 Mode Annisa\'' : (isFemale ? '👩 Default Rumah' : '👨 Default Masjid')}
                        </span>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                        <div>
                            <div style="font-size:0.74rem; opacity:0.88;">Capaian Ibadah • ${escapeHtml(formatTanggal(f.tanggal))}</div>
                            <div style="font-size:1.35rem; font-weight:900; line-height:1.15; margin-top:2px;">${totalDone}/${maxScore} ${isHaid ? 'Amalan' : 'Ibadah'} <span style="font-size:0.85rem; font-weight:700; opacity:0.9;">(${pct}%)</span></div>
                        </div>
                        ${isHaid ? `<div style="font-size:0.71rem;opacity:0.95;">Uzur Syar'i • Sholat diliburkan</div>` : `<div style="font-size:0.71rem; text-align:right; opacity:0.95;">🕌 <strong>${masjidDone}</strong> • 🏛️ GSG: <strong>${gsgDone}</strong> • 🏠 <strong>${rumahDone}</strong></div>`}
                    </div>
                    <div style="height:8px; border-radius:99px; background:rgba(255,255,255,0.22); overflow:hidden;">
                        <div style="height:100%; width:${pct}%; background:#fde68a; border-radius:99px; transition:width 0.3s ease;"></div>
                    </div>
                </div>

                <!-- Sholat 5 Waktu -->
                <div style="${isHaid ? 'display:none;' : ''}background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:16px; margin-bottom:14px; box-shadow:var(--shadow-sm);">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px;">
                        <div>
                            <div style="font-weight:800; font-size:0.95rem; color:#0f172a;">🕌 Sholat Lima Waktu</div>
                            <div style="font-size:0.72rem; color:#64748b;">Centang sholat &amp; pilih lokasi (Masjid / GSG / Rumah)</div>
                        </div>
                        <button type="button" onclick="Pages.checkAllIbadahSholat()" style="padding:6px 10px; border-radius:9px; border:1px solid #a7f3d0; background:#ecfdf5; color:#047857; font-size:0.72rem; font-weight:700; cursor:pointer;">✓ Semua</button>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        ${prayers.map(p => {
                            const checked = !!f[p.key];
                            const loc = f[p.key + '_loc'] || defLoc;
                            const lm = this._ibadahLocMeta(loc);
                            return `
                                <div style="border:1.5px solid ${checked ? '#10b981' : '#e2e8f0'}; background:${checked ? '#f0fdf4' : '#f8fafc'}; border-radius:14px; padding:11px 12px; transition:all 0.15s ease;">
                                    <div onclick="Pages.toggleIbadahSholat('${p.key}')" style="display:flex; align-items:center; justify-content:space-between; gap:10px; cursor:pointer; margin-bottom:8px;">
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
                                        <button type="button" onclick="Pages.setIbadahLoc('${p.key}','masjid')" style="border:none; border-radius:8px; padding:6px 4px; font-size:0.72rem; font-weight:800; cursor:pointer; background:${checked && loc === 'masjid' ? '#059669' : 'transparent'}; color:${checked && loc === 'masjid' ? '#fff' : '#475569'};">🕌 Masjid</button>
                                        <button type="button" onclick="Pages.setIbadahLoc('${p.key}','gsg')" style="border:none; border-radius:8px; padding:6px 4px; font-size:0.72rem; font-weight:800; cursor:pointer; background:${checked && loc === 'gsg' ? '#7c3aed' : 'transparent'}; color:${checked && loc === 'gsg' ? '#fff' : '#475569'};">🏛️ GSG</button>
                                        <button type="button" onclick="Pages.setIbadahLoc('${p.key}','rumah')" style="border:none; border-radius:8px; padding:6px 4px; font-size:0.72rem; font-weight:800; cursor:pointer; background:${checked && loc === 'rumah' ? '#0284c7' : 'transparent'}; color:${checked && loc === 'rumah' ? '#fff' : '#475569'};">🏠 Rumah</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Amalan Harian -->
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:16px; margin-bottom:14px; box-shadow:var(--shadow-sm);">
                    <div style="font-weight:800; font-size:0.95rem; color:#0f172a; margin-bottom:4px;">✨ Amalan Harian</div>
                    <div style="font-size:0.72rem; color:#64748b; margin-bottom:12px;">Centang amalan harian &amp; isi QS/Surah untuk Tilawah</div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        ${amalans.filter(a => !(isHaid && a.key === 'tilawah')).map(a => {
                            const checked = !!f[a.key];
                            const isTilawah = a.key === 'tilawah';
                            return `
                                <div style="border:1.5px solid ${checked ? a.color : '#e2e8f0'}; background:${checked ? a.bg : '#f8fafc'}; border-radius:14px; padding:12px 14px; transition:all 0.15s ease;">
                                    <div onclick="Pages.toggleIbadahAmalan('${a.key}')" style="cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:12px;">
                                        <div style="display:flex; align-items:center; gap:12px;">
                                            <div style="width:38px; height:38px; border-radius:12px; background:${checked ? '#fff' : '#f1f5f9'}; border:1px solid ${checked ? a.bd : '#e2e8f0'}; display:flex; align-items:center; justify-content:center; font-size:1.15rem; flex-shrink:0;">${a.icon}</div>
                                            <div>
                                                <div style="font-weight:800; font-size:0.9rem; color:#0f172a;">${a.label}</div>
                                                <div style="font-size:0.72rem; color:#64748b;">${isTilawah && f.tilawah_surah ? escapeHtml(f.tilawah_surah) : a.desc}</div>
                                            </div>
                                        </div>
                                        <div style="width:26px; height:26px; border-radius:8px; border:2px solid ${checked ? a.color : '#cbd5e1'}; background:${checked ? a.color : '#fff'}; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:0.85rem; flex-shrink:0;">
                                            ${checked ? '✓' : ''}
                                        </div>
                                    </div>
                                    ${isTilawah ? `
                                        <div style="margin-top:10px; padding-top:10px; border-top:1px dashed ${checked ? '#a7f3d0' : '#e2e8f0'};">
                                            <label style="display:block; font-size:0.72rem; font-weight:700; color:#047857; margin-bottom:5px;">📖 QS / Surah &amp; Ayat</label>
                                            <input type="text" id="guruIbadahTilawahSurah" value="${escapeHtml(f.tilawah_surah || '')}" oninput="Pages.onIbadahTilawahSurahInput(this.value)" onblur="Pages.flushIbadahNoteSave()" placeholder="Contoh: QS. Al-Kahfi ayat 1-20" maxlength="160" style="width:100%; padding:9px 11px; border:1.5px solid ${checked ? '#6ee7b7' : '#cbd5e1'}; background:#fff; border-radius:10px; font-size:0.82rem; outline:none; box-sizing:border-box;">
                                        </div>
                                    ` : ''}
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <div style="margin-top:14px;">
                        <label style="display:block; font-size:0.76rem; font-weight:700; color:#475569; margin-bottom:6px;">Catatan Singkat (Opsional)</label>
                        <input type="text" id="guruIbadahCatatan" value="${escapeHtml(f.catatan || '')}" oninput="Pages.onIbadahCatatanInput(this.value)" onblur="Pages.flushIbadahNoteSave()" placeholder="Catatan tambahan ibadah hari ini..." maxlength="255" style="width:100%; padding:10px 12px; border:1.5px solid #cbd5e1; border-radius:12px; font-size:0.84rem; outline:none; box-sizing:border-box;">
                    </div>

                    <div id="guruIbadahSaveStatus" style="margin-top:10px; font-size:0.75rem; font-weight:700; display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 12px; border-radius:10px; ${this._ibadahSaveStatus === 'saving' ? 'background:#eff6ff; color:#1d4ed8;' : (this._ibadahSaveStatus === 'error' ? 'background:#fef2f2; color:#dc2626; cursor:pointer;' : 'background:#f0fdf4; color:#15803d;')}" ${this._ibadahSaveStatus === 'error' ? 'onclick="Pages.saveIbadah(true)"' : ''}>
                        <span>${this._ibadahSaveStatus === 'saving' ? '⏳ Menyimpan otomatis...' : (this._ibadahSaveStatus === 'error' ? '⚠️ Gagal menyimpan — ketuk untuk coba lagi' : (this._ibadahSaveStatus === 'saved' ? '✓ Tersimpan otomatis' : '✓ Otomatis tersimpan saat dicentang'))}</span>
                    </div>
                </div>

                <!-- Ringkasan Bulan Ini -->
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:16px; margin-bottom:14px; box-shadow:var(--shadow-sm);">
                    <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:10px;">📊 Ringkasan Bulan Ini (${escapeHtml(sm.bulan || '')})</div>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; text-align:center;">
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
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:16px; margin-bottom:24px; box-shadow:var(--shadow-sm);">
                    <div style="font-weight:800; font-size:0.9rem; color:#0f172a; margin-bottom:10px;">🗓️ Riwayat Ibadah Terakhir</div>
                    ${history.length === 0 ? `
                        <div style="text-align:center; padding:18px; color:#94a3b8; font-size:0.82rem;">Belum ada riwayat checklist ibadah tersimpan.</div>
                    ` : history.map(h => `
                        <div onclick="Pages.renderIbadah('${escapeHtml(h.tanggal)}')" style="cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:12px; border:1px solid ${h.tanggal === f.tanggal ? '#10b981' : '#f1f5f9'}; background:${h.tanggal === f.tanggal ? '#f0fdf4' : '#f8fafc'}; margin-bottom:8px;">
                            <div>
                                <div style="font-weight:700; font-size:0.83rem; color:#0f172a;">${escapeHtml(formatTanggal(h.tanggal))}</div>
                                <div style="font-size:0.71rem; color:#64748b; margin-top:2px;">
                                    Sholat ${h.sholat_count}/5 (🕌${h.masjid_count} 🏛️${h.gsg_count || 0} 🏠${h.rumah_count})
                                    ${h.tilawah ? (' • 📖 ' + (h.tilawah_surah ? escapeHtml(h.tilawah_surah) : 'Tilawah')) : ''}${h.dzikir ? ' • 📿 Dzikir' : ''}${h.tadabbur ? ' • 🌿 Tadabbur' : ''}
                                </div>
                            </div>
                            <span style="padding:4px 9px; border-radius:99px; font-size:0.72rem; font-weight:800; background:${h.total_score >= 8 ? '#dcfce7' : (h.total_score >= 5 ? '#fef3c7' : '#fee2e2')}; color:${h.total_score >= 8 ? '#15803d' : (h.total_score >= 5 ? '#b45309' : '#dc2626')}; flex-shrink:0;">${h.total_score}/8</span>
                        </div>
                    `).join('')}
                </div>
            `;
        },

        shiftIbadahDate(deltaDays) {
            if (!this._ibadahForm) return;
            const d = new Date(this._ibadahForm.tanggal + 'T00:00:00');
            d.setDate(d.getDate() + deltaDays);
            const nextStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const today = (this._ibadahData && this._ibadahData.today) || getTanggalIni();
            if (nextStr > today) return;
            this.renderIbadah(nextStr);
        },

        toggleIbadahHaid() {
            if (!this._ibadahForm || !this._ibadahData) return;
            const next = this._ibadahForm.is_haid ? 0 : 1;
            this._ibadahForm.is_haid = next;
            if (next === 1) {
                ['subuh','dzuhur','ashar','maghrib','isya'].forEach(k => { this._ibadahForm[k] = 0; this._ibadahForm[k + '_loc'] = null; });
                this._ibadahForm.tilawah = 0;
                this._ibadahForm.tilawah_surah = '';
            }
            this._ibadahSaveStatus = 'saving';
            this._paintIbadahUI();
            this.saveIbadah(true);
        },

        onAnnisaCatatanInput(val) {
            if (!this._ibadahForm) return;
            this._ibadahForm.annisa_catatan = val;
        },

        toggleIbadahSholat(key) {
            if (!this._ibadahForm || !this._ibadahData) return;
            const next = this._ibadahForm[key] ? 0 : 1;
            this._ibadahForm[key] = next;
            if (next === 1 && !this._ibadahForm[key + '_loc']) {
                this._ibadahForm[key + '_loc'] = this._ibadahData.default_location || 'masjid';
            }
            this._ibadahSaveStatus = 'saving';
            this._paintIbadahUI();
            this.saveIbadah(true);
        },

        setIbadahLoc(key, loc) {
            if (!this._ibadahForm) return;
            this._ibadahForm[key] = 1;
            this._ibadahForm[key + '_loc'] = ['masjid', 'gsg', 'rumah'].includes(loc) ? loc : 'masjid';
            this._ibadahSaveStatus = 'saving';
            this._paintIbadahUI();
            this.saveIbadah(true);
        },

        checkAllIbadahSholat() {
            if (!this._ibadahForm || !this._ibadahData) return;
            const defLoc = this._ibadahData.default_location || 'masjid';
            ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'].forEach(k => {
                if (!this._ibadahForm[k]) {
                    this._ibadahForm[k] = 1;
                    this._ibadahForm[k + '_loc'] = defLoc;
                }
            });
            this._ibadahSaveStatus = 'saving';
            this._paintIbadahUI();
            this.saveIbadah(true);
        },

        toggleIbadahAmalan(key) {
            if (!this._ibadahForm) return;
            const next = this._ibadahForm[key] ? 0 : 1;
            this._ibadahForm[key] = next;
            if (key === 'tilawah' && next === 0) {
                this._ibadahForm.tilawah_surah = '';
            }
            this._ibadahSaveStatus = 'saving';
            this._paintIbadahUI();
            this.saveIbadah(true);
        },

        onIbadahTilawahSurahInput(val) {
            if (!this._ibadahForm) return;
            this._ibadahForm.tilawah_surah = val;
            if (val.trim() !== '') {
                this._ibadahForm.tilawah = 1;
            }
            this._updateGuruIbadahStatusEl('saving');
            if (this._ibadahNoteTimer) clearTimeout(this._ibadahNoteTimer);
            this._ibadahNoteTimer = setTimeout(() => {
                this._ibadahNoteTimer = null;
                this.saveIbadah(true, true);
            }, 600);
        },

        onIbadahCatatanInput(val) {
            if (!this._ibadahForm) return;
            this._ibadahForm.catatan = val;
            this._updateGuruIbadahStatusEl('saving');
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

        _updateGuruIbadahStatusEl(status) {
            this._ibadahSaveStatus = status;
            const el = $('#guruIbadahSaveStatus');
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
                el.onclick = () => Pages.saveIbadah(true);
                el.innerHTML = '<span>⚠️ Gagal menyimpan — ketuk untuk coba lagi</span>';
            } else {
                el.style.background = '#f0fdf4';
                el.style.color = '#15803d';
                el.style.cursor = 'default';
                el.onclick = null;
                el.innerHTML = '<span>✓ Tersimpan otomatis</span>';
            }
        },

        async saveIbadah(silent = true, preserveFocus = false) {
            if (!this._ibadahForm) return;
            const seq = ++this._ibadahSaveSeq;
            const payload = Object.assign({}, this._ibadahForm);
            this._updateGuruIbadahStatusEl('saving');
            try {
                const res = await API.post('api/ibadah.php?action=save', payload);
                if (seq !== this._ibadahSaveSeq) return; // superseded by newer tap
                if (res && res.success && res.data) {
                    this._ibadahData = res.data;
                    this._ibadahSaveStatus = 'saved';
                    const activeEl = document.activeElement;
                    const noteFocused = preserveFocus || (activeEl && (activeEl.id === 'guruIbadahCatatan' || activeEl.id === 'guruIbadahTilawahSurah'));
                    if (noteFocused) {
                        this._updateGuruIbadahStatusEl('saved');
                    } else {
                        this._paintIbadahUI();
                    }
                    if (!silent) Toast.show('Checklist ibadah tersimpan!', 'success');
                } else {
                    this._updateGuruIbadahStatusEl('error');
                    Toast.show(res?.message || 'Gagal menyimpan checklist ibadah.', 'error');
                }
            } catch (err) {
                if (seq !== this._ibadahSaveSeq) return;
                this._updateGuruIbadahStatusEl('error');
                Toast.show('Gagal terhubung ke server.', 'error');
            }
        }
    };

    // =============================================
    // APP CONTROLLER
    // =============================================
    const App = {
        async init() {
            Auth.init();

            if (Auth.isLoggedIn()) {
                const valid = await Auth.check();
                if (!valid) {
                    Auth.clear();
                }
            }

            // Hide loader
            const loader = $('#globalLoader');
            if (loader) loader.classList.add('hidden');

            // Show correct view
            if (Auth.isLoggedIn()) {
                const loginPage = $('#loginPage');
                const appShell = $('#appShell');
                if (loginPage) loginPage.style.display = 'none';
                if (appShell) appShell.style.display = 'flex';
                this.updateHeader();
                this.updateWaliNav();
            }

            // Bind login form
            const loginForm = $('#loginForm');
            if (loginForm) {
                loginForm.addEventListener('submit', (e) => Pages.handleLogin(e));
            }

            // Init router
            Router.init();

            // Register service worker & background Web Push client
            if (window.EPortalPush) {
                window.EPortalPush.init({
                    portal: 'guru',
                    apiBase: BASE_URL,
                    swPath: 'sw.js',
                    swScope: './',
                    getToken: () => Auth.token || localStorage.getItem('guru_token'),
                    onStateChange: () => {
                        if (window.GuruApp && window.GuruApp.refreshPushStatusUI) {
                            window.GuruApp.refreshPushStatusUI();
                        }
                    }
                });
            } else if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('sw.js', { scope: './' }).catch(err => {
                    console.warn('SW registration failed:', err);
                });
            }
        },

        updateHeader() {
            const nameEl = $('#headerName');
            const avatarEl = $('#headerAvatar');

            if (Auth.user) {
                if (nameEl) nameEl.textContent = Auth.user.nama_lengkap || 'Guru';
                if (avatarEl) {
                    if (Auth.user.avatar) {
                        avatarEl.innerHTML = `<img src="${BASE_URL}${Auth.user.avatar}" alt="Avatar" onerror="this.parentElement.textContent='${getInitials(Auth.user.nama_lengkap)}';">`;
                    } else {
                        avatarEl.textContent = getInitials(Auth.user.nama_lengkap);
                    }
                }
            }
        },

        updateWaliNav() {
            const nav = $('#navJurnalKelas');
            if (!nav) return;
            if (Auth.user && Auth.user.wali_kelas) {
                nav.style.display = 'flex';
            } else {
                nav.style.display = 'none';
            }
        },
    };

    // =============================================
    // GLOBAL EXPOSED FUNCTIONS
    // =============================================
    window.Pages = Pages;
    window.GuruApp = {
        switchDay(hari) {
            Pages.renderDaySchedule(hari);
        },

        loadJurnalSchedule() {
            Pages.loadJurnalSchedule();
        },

        loadRiwayat() {
            Pages.loadRiwayat();
        },

        onScheduleSlotClick(el) {
            try {
                const data = JSON.parse(el.dataset.jadwal);
                if (data.jurnal_filled && data.jurnal_id) {
                    Pages.editJurnal(data.jurnal_id);
                } else {
                    Pages.openJurnalForm(data);
                }
            } catch(e) {
                console.error('Error parsing jadwal data', e);
            }
        },

        closeModal(id) {
            if (id === 'kegiatanModal') {
                Pages.stopWebcam();
            }
            const modal = document.getElementById(id);
            if (modal) {
                modal.style.animation = 'fadeOut 0.2s ease forwards';
                setTimeout(() => modal.remove(), 200);
            }
        },

        showImageLightbox(src) {
            Pages.showImageLightbox(src);
        },

        toggleWebcamFacing() {
            Pages.toggleWebcamFacing();
        },

        captureWebcamSnapshot() {
            Pages.captureWebcamSnapshot();
        },

        removeWebcamPhoto(idx) {
            Pages.removeWebcamPhoto(idx);
        },

        async saveJurnal(id, kelas_id, mapel_id, jam_ke, tanggal) {
            await Pages.saveJurnal(id, kelas_id, mapel_id, jam_ke, tanggal);
        },

        async viewJurnal(id) {
            await Pages.viewJurnal(id);
        },

        async editJurnal(id) {
            await Pages.editJurnal(id);
        },

        async deleteJurnal(id) {
            // Show confirm dialog
            const overlay = document.createElement('div');
            overlay.className = 'confirm-dialog-overlay';
            overlay.id = 'confirmDelete';
            overlay.innerHTML = `
                <div class="confirm-dialog">
                    <div class="confirm-dialog-icon danger">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </div>
                    <h4>Hapus Jurnal?</h4>
                    <p>Data jurnal yang dihapus tidak dapat dikembalikan.</p>
                    <div class="confirm-dialog-buttons">
                        <button class="btn btn-ghost" onclick="GuruApp.closeModal('confirmDelete')">Batal</button>
                        <button class="btn btn-danger" id="confirmDeleteBtn" onclick="GuruApp.doDelete(${id})">
                            <span class="btn-label">Hapus</span>
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) GuruApp.closeModal('confirmDelete');
            });
        },

        async doDelete(id) {
            const btn = $('#confirmDeleteBtn');
            if (btn) btn.classList.add('loading');

            try {
                const res = await API.post('api/jurnal.php?action=delete', { id });
                if (res.success) {
                    Toast.show('Jurnal berhasil dihapus.', 'success');
                    GuruApp.closeModal('confirmDelete');
                    if (Router.currentPage === 'riwayat') Pages.loadRiwayat();
                    else if (Router.currentPage === 'home') Pages.renderHome();
                    else if (Router.currentPage === 'jurnal') Pages.loadJurnalSchedule();
                } else {
                    Toast.show(res.message || 'Gagal menghapus.', 'error');
                }
            } catch(e) {
                Toast.show('Gagal terhubung ke server.', 'error');
            } finally {
                if (btn) btn.classList.remove('loading');
            }
        },

        confirmLogout() {
            const overlay = document.createElement('div');
            overlay.className = 'confirm-dialog-overlay';
            overlay.id = 'confirmLogout';
            overlay.innerHTML = `
                <div class="confirm-dialog">
                    <div class="confirm-dialog-icon danger">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                    </div>
                    <h4>Keluar dari Aplikasi?</h4>
                    <p>Anda harus login kembali setelah keluar.</p>
                    <div class="confirm-dialog-buttons">
                        <button class="btn btn-ghost" onclick="GuruApp.closeModal('confirmLogout')">Batal</button>
                        <button class="btn btn-danger" onclick="GuruApp.closeModal('confirmLogout'); GuruApp.doLogout()">
                            <span class="btn-label">Keluar</span>
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) GuruApp.closeModal('confirmLogout');
            });
        },

        async doLogout() {
            await Auth.logout();
            const loginPage = $('#loginPage');
            const appShell = $('#appShell');
            if (appShell) appShell.style.display = 'none';
            if (loginPage) loginPage.style.display = 'flex';
            const nav = $('#navJurnalKelas');
            if (nav) nav.style.display = 'none';
        },

        loadWaliJurnal() {
            Pages.loadWaliJurnal();
        },

        switchWaliTab(tab) {
            Pages.switchWaliTab(tab);
        },

        openKegiatanModal(jenis, existingId) {
            Pages.openKegiatanModal(jenis, existingId);
        },

        async saveKegiatanJurnal(jenis, existingId) {
            await Pages.saveKegiatanJurnal(jenis, existingId);
        },

        async saveDirectKegiatan(jenis) {
            await Pages.saveDirectKegiatan(jenis);
        },

        filterWaliRekap(query) {
            Pages.filterWaliRekap(query);
        },

        loadGuruWaliJurnal() {
            Pages.loadGuruWaliJurnal();
        },

        switchGuruWaliTab(tab) {
            Pages.switchGuruWaliTab(tab);
        },

        filterGuruWaliRekap(query) {
            Pages.filterGuruWaliRekap(query);
        },

        async printDailyGuruWaliAbsen() {
            await Pages.printDailyGuruWaliAbsen();
        },

        openIzinModal() {
            Pages.openIzinModal();
        },

        loadIzinSchedulePreview(tanggal) {
            Pages.loadIzinSchedulePreview(tanggal);
        },

        onIzinJamModeChange() {
            Pages.onIzinJamModeChange();
        },

        renderIzinScheduleChoices() {
            Pages.renderIzinScheduleChoices();
        },

        async saveIzin() {
            await Pages.saveIzin();
        },

        async printDailyAbsen() {
            await Pages.printDailyAbsen();
        },

        openUploadDokumenModal() {
            Pages.openUploadDokumenModal();
        },

        submitUploadDokumen(e) {
            Pages.submitUploadDokumen(e);
        },

        filterDokumen(status) {
            Pages.filterDokumen(status);
        },

        filterDokumenByType(type) {
            Pages.filterDokumenByType(type);
        },

        searchDokumen(query) {
            Pages.searchDokumen(query);
        },

        confirmDeleteDokumen(id, title) {
            Pages.confirmDeleteDokumen(id, title);
        },

        doDeleteDokumen(id) {
            Pages.doDeleteDokumen(id);
        },

        onDokumenFileSelect(input) {
            Pages.onDokumenFileSelect(input);
        },

        loadDokumenList() {
            Pages.loadDokumenList();
        },

        updatePassword() {
            const oldPass = $('#setOldPasswordGuru').value;
            const newPass = $('#setNewPasswordGuru').value;
            const btn = $('#btnUpdatePasswordGuru');

            if (!oldPass || !newPass) {
                Toast.show('Semua kolom password wajib diisi!', 'warning');
                return;
            }

            if (newPass.length < 5) {
                Toast.show('Password baru minimal 5 karakter!', 'warning');
                return;
            }

            btn.disabled = true;
            btn.innerHTML = 'Memproses...';

            API.post('../api/users.php?action=update-guru-password', {
                old_password: oldPass,
                new_password: newPass
            }).then(res => {
                if (res.success) {
                    Toast.show('Password berhasil diperbarui.', 'success');
                    $('#setOldPasswordGuru').value = '';
                    $('#setNewPasswordGuru').value = '';
                } else {
                    Toast.show(res.message || 'Gagal memperbarui password.', 'error');
                }
            }).catch(err => {
                Toast.show('Terjadi kesalahan server.', 'error');
            }).finally(() => {
                btn.disabled = false;
                btn.innerHTML = '<span class="btn-label">Ubah Password</span>';
            });
        },

        // =============================================
        // NOTIFICATION SYSTEM
        // =============================================
        _notifDismissed: JSON.parse(localStorage.getItem('guru_notif_dismissed') || '{}'),
        _notifPanelOpen: false,
        _piketToday: [],

        toggleNotifPanel() {
            this._notifPanelOpen = !this._notifPanelOpen;
            const panel = $('#notifPanel');
            if (panel) {
                panel.style.display = this._notifPanelOpen ? 'block' : 'none';
            }
            if (this._notifPanelOpen) {
                if (window.EPortalPush && window.EPortalPush.fetchInbox) {
                    window.EPortalPush.fetchInbox(false);
                }
                this.renderNotifPanel();
            }
        },

        clearNotifs() {
            const today = getTanggalIni();
            const items = this._buildNotifItems();
            items.forEach(n => {
                this._notifDismissed[today + '_' + n.id] = true;
            });
            localStorage.setItem('guru_notif_dismissed', JSON.stringify(this._notifDismissed));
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

            // Pengingat Belum Isi E-Performance (muncul setiap hari selama periode aktif belum selesai)
            const eperf = this._eperfReminder;
            if (eperf && eperf.has_pending) {
                const detailLabels = (Array.isArray(eperf.pending_labels) && eperf.pending_labels.length > 0)
                    ? eperf.pending_labels.join(', ')
                    : `${eperf.pending_targets} dari ${eperf.total_targets} penilaian belum diisi`;
                items.push({
                    id: 'eperf_pending_' + (eperf.periode_id || 0),
                    icon: '📝',
                    title: `Belum Isi E-Performance (${eperf.pending_targets} tersisa)`,
                    message: `${eperf.periode_judul || 'Periode Aktif'}: ${detailLabels}. Ketuk untuk mengisi.`,
                    time: eperf.tgl_selesai ? `Batas ${eperf.tgl_selesai}` : 'Periode Aktif',
                    color: '#f59e0b',
                    action: 'eperf'
                });
            }

            // Skip Sunday for daily school attendance/journal reminders
            if (dayOfWeek === 0) return items;

            const pushCfg = window.EPortalPush?.getStatus?.()?.config || {};
            const masukStart = this._parseTimeToMin(pushCfg.jam_masuk, 360);      // 06:00
            const istirahatStart = this._parseTimeToMin(pushCfg.jam_istirahat, 600); // 10:00
            const pulangStart = this._parseTimeToMin(pushCfg.jam_pulang, 765);     // 12:45

            // Absen Masuk reminder (from jam_masuk to +150 min)
            if (currentMinutes >= masukStart && currentMinutes <= (masukStart + 150)) {
                items.push({
                    id: 'absen_masuk',
                    icon: '🟢',
                    title: 'Absen Pagi / Masuk',
                    message: 'Jangan lupa absen masuk hari ini sesuai jadwal!',
                    time: `${this._minToHi(masukStart)} - ${this._minToHi(masukStart + 150)}`,
                    color: '#10b981'
                });
            }

            // Absen Istirahat reminder (from jam_istirahat to +60 min)
            if (currentMinutes >= istirahatStart && currentMinutes <= (istirahatStart + 60)) {
                items.push({
                    id: 'absen_istirahat',
                    icon: '🟡',
                    title: 'Absen Istirahat',
                    message: 'Sudah memasuki jam istirahat, jangan lupa scan absen istirahat!',
                    time: `${this._minToHi(istirahatStart)} - ${this._minToHi(istirahatStart + 60)}`,
                    color: '#f59e0b'
                });
            }

            // Absen Pulang reminder (from jam_pulang to +180 min)
            if (currentMinutes >= pulangStart && currentMinutes <= (pulangStart + 180)) {
                items.push({
                    id: 'absen_pulang',
                    icon: '🔴',
                    title: 'Absen Pulang',
                    message: 'Pastikan absen pulang sebelum meninggalkan sekolah!',
                    time: `${this._minToHi(pulangStart)} - ${this._minToHi(pulangStart + 180)}`,
                    color: '#ef4444'
                });
            }

            // Isi Jurnal reminder (untuk PTK/Guru yang mengajar): show from 07:00 to 16:00
            const hasMapel = Auth.user?.mapel_diampu && Auth.user.mapel_diampu.length > 0;
            if (hasMapel && currentMinutes >= 420 && currentMinutes <= 960) {
                items.push({
                    id: 'isi_jurnal',
                    icon: '📝',
                    title: 'Isi Jurnal Mengajar',
                    message: 'Segera isi jurnal mengajar hari ini!',
                    time: '07:00 - 16:00',
                    color: '#6366f1'
                });
            }

            // Tugas Piket Hari Ini
            const piketToday = Array.isArray(this._piketToday) ? this._piketToday : [];
            if (piketToday.length > 0) {
                const jamSummary = piketToday.map(p => `${p.jam_display || 'Piket'} (${p.nama_kelas || 'Semua Kelas'})`).join(', ');
                items.push({
                    id: 'piket_hari_ini_' + piketToday.map(p => p.id).join('_'),
                    icon: '📌',
                    title: `Tugas Piket Hari Ini (${piketToday.length})`,
                    message: jamSummary,
                    time: 'Jadwal Piket',
                    color: '#f59e0b'
                });
            }

            return items;
        },

        renderNotifPanel() {
            const list = $('#notifList');
            if (!list) return;

            const today = getTanggalIni();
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
                    <div ${n.action === 'eperf' ? 'onclick="GuruApp.openEPerformance()"' : ''} style="display:flex; align-items:flex-start; gap:10px; padding:10px 16px; border-bottom:1px solid #f8fafc; transition:background 0.2s; ${n.action === 'eperf' ? 'cursor:pointer;' : ''}" onmouseover="this.style.background='#f8fafc'" onmouseout="this.style.background='transparent'">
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

        openEPerformance() {
            const token = Auth.token || localStorage.getItem('guru_token') || localStorage.getItem('eportal_token') || '';
            if (token) {
                window.location.href = '../modules/e-performance/index.php?token=' + encodeURIComponent(token);
            } else {
                window.location.href = '../modules/e-performance/';
            }
        },

        async enablePushNotification() {
            if (!window.EPortalPush) return;
            const res = await window.EPortalPush.enable();
            Toast.show(res.message, res.ok ? 'success' : 'warning');
            this.refreshPushStatusUI();
        },

        async testPushNotification() {
            if (!window.EPortalPush) return;
            Toast.show('Mengirim tes push notifikasi...', 'info');
            const res = await window.EPortalPush.sendTestSelf();
            Toast.show(res.message, res.ok ? 'success' : 'error');
            this.refreshPushStatusUI();
        },

        async disablePushNotification() {
            Toast.show('Notifikasi wajib aktif. Pengaturan izin notifikasi hanya melalui Setting HP.', 'info');
            this.refreshPushStatusUI();
        },

        refreshPushStatusUI() {
            const bar = document.getElementById('guruNotifPushBar');
            const prof = document.getElementById('guruProfilePushBody');
            if (!bar && !prof) return;
            if (!window.EPortalPush) return;

            const st = window.EPortalPush.getStatus();
            let barHtml = '';
            let profHtml = '';

            if (st.permission === 'denied') {
                const blockedMsg = 'Notifikasi diblokir pada pengaturan perangkat. Aktifkan kembali melalui Setting HP.';
                barHtml = `<div style="font-size:0.74rem; color:#dc2626;">🔕 ${blockedMsg}</div>`;
                profHtml = `<div style="font-size:0.82rem; color:#dc2626;">🔕 ${blockedMsg}</div>`;
            } else if (st.subscribed) {
                barHtml = `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                        <div style="font-size:0.73rem; color:#15803d; font-weight:700;">✅ Notifikasi wajib aktif</div>
                        <button type="button" onclick="GuruApp.testPushNotification()" style="border:none; background:#1d4ed8; color:#fff; font-size:0.7rem; font-weight:700; padding:5px 10px; border-radius:8px; cursor:pointer; white-space:nowrap;">Tes Push</button>
                    </div>`;
                profHtml = `
                    <div style="font-size:0.82rem; color:#15803d; font-weight:700; margin-bottom:6px;">✅ Notifikasi Wajib Aktif</div>
                    <div style="font-size:0.78rem; color:#64748b; line-height:1.45; margin-bottom:12px;">Notifikasi sistem wajib menyala dan hanya dapat dinonaktifkan melalui Setting HP.</div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" class="btn btn-primary btn-sm" onclick="GuruApp.testPushNotification()">Tes Kirim Push</button>
                    </div>`;
            } else {
                barHtml = `<div style="font-size:0.73rem; color:#475569;">🔔 Notifikasi wajib aktif (diatur melalui Setting HP)</div>`;
                profHtml = `<div style="font-size:0.8rem; color:#475569; line-height:1.45;">🔔 Notifikasi bersifat wajib aktif dan mengikuti izin perangkat pada Setting HP Anda.</div>`;
            }

            if (bar) bar.innerHTML = barHtml;
            if (prof) prof.innerHTML = profHtml;
        },

        _updateNotifBadge(count) {
            // Badge on welcome header
            const badge = $('#notifBadge');
            if (badge) {
                if (count > 0) {
                    badge.style.display = 'flex';
                    badge.textContent = count;
                } else {
                    badge.style.display = 'none';
                }
            }
            // Badge on app header
            const headerBadge = $('#headerNotifBadge');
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
            const today = getTanggalIni();
            const items = this._buildNotifItems();
            const activeItems = items.filter(n => !this._notifDismissed[today + '_' + n.id]);

            this._updateNotifBadge(activeItems.length);

            // Only fire fallback local notifications when background Web Push is not subscribed
            const bgPushSubscribed = Boolean(window.EPortalPush && window.EPortalPush.getStatus && window.EPortalPush.getStatus().subscribed);
            if (bgPushSubscribed) {
                return;
            }

            // Push notification for each active item (only once per item per day)
            const pushSentKey = 'guru_push_sent';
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
            const iconUrl = pushCfg.icon || (CONFIG.school?.icon ? BASE_URL + CONFIG.school.icon : BASE_URL + 'assets/icons/icon-192.png');
            const badgeUrl = pushCfg.badge || iconUrl;
            const opts = {
                body: body,
                icon: iconUrl,
                badge: badgeUrl,
                tag: 'guru-notif-' + title.replace(/\s+/g, '_'),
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

            // Clean old dismissed entries (older than today)
            const today = getTanggalIni();
            const cleaned = {};
            Object.keys(this._notifDismissed).forEach(k => {
                if (k.startsWith(today)) cleaned[k] = true;
            });
            this._notifDismissed = cleaned;
            localStorage.setItem('guru_notif_dismissed', JSON.stringify(cleaned));

            // Clean old push sent entries
            const pushSentKey = 'guru_push_sent';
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
                const todayStr = getTanggalIni();
                const localCnt = items.filter(n => !this._notifDismissed[todayStr + '_' + n.id]).length;
                const adminCnt = (window.EPortalPush && window.EPortalPush.getInboxUnreadCount)
                    ? window.EPortalPush.getInboxUnreadCount()
                    : 0;
                this._updateNotifBadge(localCnt + adminCnt);
                if (this._notifPanelOpen) this.renderNotifPanel();
            });

            // Close panel when clicking outside
            document.addEventListener('click', (e) => {
                const panel = $('#notifPanel');
                const bellBtn = $('#notifBellBtn');
                const headerBtn = $('#headerNotifBtn');
                if (panel && this._notifPanelOpen) {
                    if (!panel.contains(e.target) && 
                        (!bellBtn || !bellBtn.contains(e.target)) &&
                        (!headerBtn || !headerBtn.contains(e.target))) {
                        this._notifPanelOpen = false;
                        panel.style.display = 'none';
                    }
                }
            });
        }
    };

    // =============================================
    // BOOT
    // =============================================
    document.addEventListener('DOMContentLoaded', () => {
        App.init();
        // Start notification system after login check
        setTimeout(() => {
            if (Auth.isLoggedIn()) {
                window.GuruApp.initNotifications();
            }
        }, 2000);
    });
})();
