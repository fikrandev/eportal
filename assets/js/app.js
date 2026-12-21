/**
 * E-Portal Core Application
 * SPA Router, Global State, Helper Functions
 */
const App = {
    // Global state
    state: {
        user: null,
        token: null,
        school: { nama: 'E-Portal Sekolah', icon: '' },
        academicYear: null,
        currentPage: null
    },

    // Base URL
    baseUrl: window.APP_CONFIG ? window.APP_CONFIG.baseUrl : '/',

    /**
     * Initialize Application
     */
    init() {
        // Initialize from server-injected settings
        if (window.SCHOOL_SETTINGS) {
            this.state.school = {
                nama: window.SCHOOL_SETTINGS.nama || 'E-Portal Sekolah',
                icon: window.SCHOOL_SETTINGS.icon || ''
            };
        }
        if (window.ACTIVE_ACADEMIC_YEAR) {
            this.state.academicYear = window.ACTIVE_ACADEMIC_YEAR;
        }

        // Load saved state (overwrites school if exists in localStorage)
        this.loadState();

        // Setup AJAX defaults
        this.setupAjax();

        // Initialize shared Web Push client
        if (window.EPortalPush) {
            window.EPortalPush.init({
                portal: 'eportal',
                apiBase: this.baseUrl,
                swPath: this.baseUrl + 'sw.js',
                swScope: this.baseUrl,
                getToken: () => this.state.token
            });
        }

        // Router listener
        window.addEventListener('hashchange', () => this.handleRoute());

        // If token exists, verify with server before routing
        if (this.state.token) {
            this.verifySession();
        } else {
            this.handleRoute();
            setTimeout(() => {
                document.getElementById('globalLoader').classList.add('hidden');
            }, 600);
        }
    },

    /**
     * Verify session token with server
     * Ensures token in localStorage is still valid on the backend
     * Only clears session on explicit HTTP 401 (never on transient network errors/timeouts)
     */
    verifySession() {
        const currentToken = this.state.token;
        $.ajax({
            url: this.baseUrl + 'api/auth.php?action=check',
            headers: { 'Authorization': 'Bearer ' + currentToken },
            dataType: 'json',
            timeout: 15000,
            global: false
        }).done((res) => {
            if (res.success && res.data) {
                // Refresh state with latest server data
                this.state.user = res.data.user;
                if (res.data.school) this.state.school = res.data.school;
                if (res.data.academic_year) this.state.academicYear = res.data.academic_year;
                localStorage.setItem('eportal_user', JSON.stringify(res.data.user));
                if (res.data.school) {
                    localStorage.setItem('eportal_school', JSON.stringify(res.data.school));
                    this.applySchoolIcons(res.data.school.icon);
                }
                if (res.data.academic_year) localStorage.setItem('eportal_academic_year', JSON.stringify(res.data.academic_year));
            }
            this.handleRoute();
        }).fail((xhr) => {
            if (xhr && xhr.status === 401) {
                // Truly expired/invalid token — clear and redirect to login
                this.clearState();
                this.handleRoute();
            } else {
                // Transient network/timeout/5xx error — keep existing session state
                console.warn('Session check skipped due to transient error:', xhr ? xhr.status : 'unknown');
                this.handleRoute();
            }
        }).always(() => {
            setTimeout(() => {
                const loader = document.getElementById('globalLoader');
                if (loader) loader.classList.add('hidden');
            }, 400);
        });
    },

    /**
     * Dynamically refresh favicon, apple-touch-icon & manifest URL when school logo changes
     */
    applySchoolIcons(iconPath) {
        if (!iconPath) return;
        const clean = String(iconPath).replace(/^[\\\/]+/, '').replace(/\\/g, '/');
        const busted = this.baseUrl + clean + '?v=' + encodeURIComponent(clean.split('/').pop() || Date.now());
        const fav = document.getElementById('dynamicFavicon');
        const apple = document.getElementById('dynamicAppleIcon');
        if (fav && fav.getAttribute('href') !== busted) fav.setAttribute('href', busted);
        if (apple && apple.getAttribute('href') !== busted) apple.setAttribute('href', busted);
        const manifest = document.querySelector('link[rel="manifest"]');
        if (manifest) {
            const newHref = this.baseUrl + 'manifest.php?v=' + encodeURIComponent(clean.split('/').pop() || '1');
            if (manifest.getAttribute('href') !== newHref) manifest.setAttribute('href', newHref);
        }
    },

    /**
     * Load state from localStorage
     */
    loadState() {
        try {
            const token = localStorage.getItem('eportal_token');
            const user = localStorage.getItem('eportal_user');
            const school = localStorage.getItem('eportal_school');
            const academicYear = localStorage.getItem('eportal_academic_year');

            if (token) this.state.token = token;
            if (user) this.state.user = JSON.parse(user);
            if (school) this.state.school = JSON.parse(school);
            if (academicYear) this.state.academicYear = JSON.parse(academicYear);
        } catch (e) {
            this.clearState();
        }
    },

    /**
     * Save state to localStorage
     */
    saveState(token, user, school, academicYear = null) {
        this.state.token = token;
        this.state.user = user;
        if (school) this.state.school = school;
        if (academicYear) this.state.academicYear = academicYear;

        localStorage.setItem('eportal_token', token);
        localStorage.setItem('eportal_user', JSON.stringify(user));
        if (school) localStorage.setItem('eportal_school', JSON.stringify(school));
        if (academicYear) localStorage.setItem('eportal_academic_year', JSON.stringify(academicYear));
    },

    /**
     * Clear all state
     */
    clearState() {
        this.state.token = null;
        this.state.user = null;
        this.state.academicYear = null;
        localStorage.removeItem('eportal_token');
        localStorage.removeItem('eportal_user');
        localStorage.removeItem('eportal_school');
        localStorage.removeItem('eportal_academic_year');
    },

    /**
     * Setup jQuery AJAX defaults
     */
    _handling401: false,
    setupAjax() {
        $.ajaxSetup({
            beforeSend: (xhr) => {
                if (this.state.token) {
                    xhr.setRequestHeader('Authorization', 'Bearer ' + this.state.token);
                }
            },
            error: (xhr) => {
                if (xhr && xhr.status === 401 && this.state.token && !this._handling401 && this.state.currentPage !== 'login') {
                    this._handling401 = true;
                    this.clearState();
                    this.navigate('login');
                    if (window.EModal) {
                        EModal.toast({ type: 'warning', title: 'Sesi Berakhir', message: 'Silakan login kembali.' });
                    }
                    setTimeout(() => { this._handling401 = false; }, 1500);
                }
            }
        });
    },

    /**
     * Navigate to a hash route
     */
    navigate(page) {
        window.location.hash = '#/' + page;
    },

    /**
     * Handle route changes
     */
    handleRoute() {
        const hash = window.location.hash.slice(2) || ''; // Remove #/
        const page = hash.split('/')[0] || 'dashboard';

        // Auth guard - protect admin route only (dashboard is public)
        if (page === 'admin' && !this.state.token) {
            this.navigate('login');
            return;
        }

        // If logged in and trying to access login, redirect to dashboard
        if (page === 'login' && this.state.token) {
            this.navigate('dashboard');
            return;
        }

        // Route to page
        this.state.currentPage = page;
        const app = document.getElementById('app');

        switch (page) {
            case 'login':
                Auth.renderLogin(app);
                break;
            case 'dashboard':
                Dashboard.render(app);
                break;
            case 'admin':
                const subPage = hash.split('/')[1] || 'dashboard';
                this.loadAdminScript(() => Admin.render(app, subPage));
                break;
            default:
                this.navigate('dashboard');
        }

        // Enforce mandatory password change for accounts flagged as default/reset
        if (this.state.token && this.state.user && this.state.user.must_change_password && window.Auth && typeof Auth.showForceChangePasswordModal === 'function') {
            Auth.showForceChangePasswordModal(() => {
                this.handleRoute();
            });
        }
    },

    /**
     * Dynamically load admin.js on demand
     */
    _adminLoading: false,
    _adminCallbacks: [],
    loadAdminScript(callback) {
        if (typeof window.Admin !== 'undefined' && window.Admin) {
            if (typeof callback === 'function') callback();
            return;
        }
        if (typeof callback === 'function') {
            this._adminCallbacks.push(callback);
        }
        if (this._adminLoading) return;
        this._adminLoading = true;

        const script = document.createElement('script');
        script.src = (window.APP_CONFIG && window.APP_CONFIG.adminJsUrl)
            ? window.APP_CONFIG.adminJsUrl
            : (this.baseUrl + 'assets/js/admin.js');
        script.onload = () => {
            this._adminLoading = false;
            const cbs = this._adminCallbacks.splice(0);
            cbs.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
        };
        script.onerror = () => {
            this._adminLoading = false;
            this._adminCallbacks = [];
            EModal.toast({ type: 'error', title: 'Gagal', message: 'Gagal memuat modul Admin Panel.' });
        };
        document.body.appendChild(script);
    },

    /**
     * API call helper
     */
    api(url, options = {}) {
        const defaults = {
            url: this.baseUrl + url,
            dataType: 'json',
            contentType: 'application/json',
            timeout: 30000
        };

        if (options.data && typeof options.data === 'object' && !(options.data instanceof FormData)) {
            options.data = JSON.stringify(options.data);
        }

        if (options.data instanceof FormData) {
            delete defaults.contentType;
            options.processData = false;
            options.contentType = false;
        }

        return $.ajax({ ...defaults, ...options });
    },

    /**
     * Check if current user has permission
     */
    hasPermission(permKey) {
        const user = this.state.user;
        if (!user) return false;
        if (user.role === 'superadmin') return true;
        const perms = user.permissions || [];
        return perms.includes('*') || perms.includes(permKey);
    },

    /**
     * Format date
     */
    formatDate(dateStr) {
        const d = new Date(dateStr);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
    },

    /**
     * Get day name in Indonesian
     */
    getDayName(date) {
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        return days[date.getDay()];
    },

    /**
     * Get user initials
     */
    getInitials(name) {
        return String(name || '')
            .split(' ')
            .filter(Boolean)
            .map(w => w[0])
            .join('')
            .substring(0, 2)
            .toUpperCase();
    },

    /**
     * Debounce function
     */
    debounce(func, wait = 300) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },

    /**
     * Escape HTML
     */
    escapeHtml(text) {
        if (window.EPortalUtils && typeof window.EPortalUtils.escapeHtml === 'function') {
            return window.EPortalUtils.escapeHtml(text);
        }
        if (text === null || text === undefined) return '';
        const div = document.createElement('div');
        div.textContent = String(text);
        return div.innerHTML;
    }
};

// ==========================================
// GLOBAL TABLE PAGINATION SYSTEM
// ==========================================
// If pagination.js is already included, applyTablePagination & initGlobalTablePagination
// are already defined globally. If not, they are defined here for safety.
if (typeof window.applyTablePagination === 'undefined') {
    window.applyTablePagination = function(table) {
        if (typeof scanAndPaginateAllTables === 'function') {
            scanAndPaginateAllTables();
        }
    };
}
if (typeof window.initGlobalTablePagination === 'undefined') {
    window.initGlobalTablePagination = function() {
        if (typeof scanAndPaginateAllTables === 'function') {
            scanAndPaginateAllTables();
        }
    };
}

// Initialize when DOM ready
$(document).ready(() => {
    App.init();
    if (typeof initGlobalTablePagination === 'function') {
        initGlobalTablePagination();
    }
});
