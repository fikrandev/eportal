/**
 * E-Examination Module — Single Page Application (SPA)
 * Royal Blue — Premium CBT System
 */

const Exam = {
    state: {
        currentRoute: 'dashboard',
        params: {},
        user: window.EXAM_CONFIG.user,
        school: window.EXAM_CONFIG.school,
        token: window.EXAM_CONFIG.token,
        baseUrl: window.EXAM_CONFIG.baseUrl,
        apiUrl: window.EXAM_CONFIG.baseUrl + 'modules/e-examination/api/',
        moduleUrl: window.EXAM_CONFIG.moduleUrl,
        mapelList: [],
        classList: [],
    },

    getInitials(name) {
        return name ? name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2) : '?';
    },

    formatImageUrl(raw) {
        if (!raw) return '';
        raw = String(raw).trim();
        if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('blob:') || raw.startsWith('data:')) {
            return raw;
        }
        const clean = raw.replace(/^(\.\.\/|\.\/|\/)+/, '');
        if (clean.startsWith('modules/e-examination/')) {
            return this.state.baseUrl + clean;
        }
        return this.state.moduleUrl + clean;
    },

    formatAudioUrl(raw) {
        return this.formatImageUrl(raw);
    },

    doLogout() {
        EModal.confirm({
            title: 'Logout',
            message: 'Yakin ingin keluar dari E-Examination?',
            type: 'danger',
            confirmText: 'Ya, Logout',
            onConfirm: () => {
                const loader = EModal.loading('Logging out...');
                const token = this.state.token || (window.localStorage ? localStorage.getItem('eportal_token') : null);
                $.ajax({
                    url: this.state.baseUrl + 'api/auth.php?action=logout',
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
                        window.location.href = this.state.baseUrl + '#/login';
                    }
                });
            }
        });
    },

    init() {
        console.log('E-Examination Script Loaded');
        try {
            if (window.ModuleRBAC) {
                ModuleRBAC.init({
                    moduleKey: 'e-examination',
                    baseUrl: this.state.baseUrl,
                    token: this.state.token,
                    rbac: window.EXAM_CONFIG ? window.EXAM_CONFIG.rbac : null
                });
            }
            this.bindEvents();
            this.renderSidebar();
            this.loadRouteFromHash();
            this.loadMasterData();

            setTimeout(() => {
                $('#globalLoader').addClass('hidden');
                setTimeout(() => $('#globalLoader').remove(), 500);
            }, 500);
        } catch(e) {
            console.error('Init failed', e);
            $('#globalLoader').remove();
        }
    },

    bindEvents() {
        window.addEventListener('hashchange', () => this.loadRouteFromHash());
        $('#menuToggle').on('click', () => this.toggleSidebar());
        $('#sidebarOverlay').on('click', () => this.toggleSidebar(false));
    },

    api(endpoint, options = {}) {
        let ct = options.contentType !== undefined
            ? options.contentType
            : (options.data instanceof FormData ? false : (options.method === 'POST' ? 'application/json; charset=UTF-8' : 'application/x-www-form-urlencoded'));
        let processData = !(options.data instanceof FormData);

        let url = this.state.apiUrl + endpoint;
        if (this.state.token && !url.includes('token=')) {
            const sep = url.includes('?') ? '&' : '?';
            url += sep + 'token=' + encodeURIComponent(this.state.token);
        }

        return $.ajax({
            url: url,
            method: options.method || 'GET',
            cache: false,
            headers: {
                'Authorization': 'Bearer ' + this.state.token
            },
            data: options.method === 'POST' ? (options.data instanceof FormData ? options.data : JSON.stringify(options.data)) : options.data,
            contentType: ct,
            processData: processData,
        });
    },

    extractAjaxError(xhr, fallback = 'Gagal koneksi ke server') {
        if (!xhr) return fallback;
        if (typeof xhr === 'string') return xhr;
        if (xhr.responseJSON && xhr.responseJSON.message) return xhr.responseJSON.message;
        if (xhr.responseText) {
            try {
                const parsed = JSON.parse(xhr.responseText);
                if (parsed && parsed.message) return parsed.message;
            } catch (e) {}
        }
        if (xhr.status === 413) return 'Ukuran file melebihi batas maksimal request server (HTTP 413).';
        if (xhr.status === 401 || xhr.status === 403) return 'Sesi login berakhir atau akses ditolak. Silakan muat ulang halaman.';
        return fallback;
    },

    uploadFile(file, type, onProgress) {
        const CHUNK_SIZE = 750 * 1024; // 750 KB per chunk (aman untuk Nginx 1MB & PHP 2MB)
        const mediaType = (type === 'audio') ? 'audio' : 'image';
        const maxBytes = mediaType === 'audio' ? (25 * 1024 * 1024) : (10 * 1024 * 1024);

        const promise = new Promise(async (resolve, reject) => {
            if (!file) {
                reject(new Error('File tidak ditemukan'));
                return;
            }
            if (file.size > maxBytes) {
                const maxMb = Math.round(maxBytes / (1024 * 1024));
                reject(new Error(`Ukuran file (${(file.size / (1024 * 1024)).toFixed(2)} MB) melebihi batas maksimal ${maxMb} MB.`));
                return;
            }

            const resolveExtFromFile = () => {
                const rawName = (file.name || '').trim();
                const dotPart = rawName.includes('.') ? rawName.split('.').pop().toLowerCase() : '';
                if (dotPart && dotPart !== 'blob') return dotPart;
                const mimeMap = {
                    'image/png': 'png', 'image/x-png': 'png',
                    'image/jpeg': 'jpg', 'image/pjpeg': 'jpg',
                    'image/gif': 'gif', 'image/webp': 'webp',
                    'image/bmp': 'bmp', 'image/avif': 'avif',
                    'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
                    'audio/wav': 'wav', 'audio/ogg': 'ogg',
                    'audio/webm': 'webm', 'audio/mp4': 'm4a'
                };
                const mime = (file.type || '').toLowerCase();
                if (mime && mimeMap[mime]) return mimeMap[mime];
                return mediaType === 'audio' ? 'mp3' : 'png';
            };

            const sendChunked = async () => {
                const ext = resolveExtFromFile();
                const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
                const uploadId = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 12);

                let lastResponse = null;
                for (let idx = 0; idx < totalChunks; idx++) {
                    const start = idx * CHUNK_SIZE;
                    const end = Math.min(file.size, start + CHUNK_SIZE);
                    const blob = file.slice(start, end);

                    const fd = new FormData();
                    fd.append('media_type', mediaType);
                    fd.append('upload_id', uploadId);
                    fd.append('chunk_index', String(idx));
                    fd.append('total_chunks', String(totalChunks));
                    fd.append('ext', ext);
                    fd.append('chunk', blob, `part_${idx}.${ext}`);

                    try {
                        lastResponse = await new Promise((res, rej) => {
                            this.api('upload.php?action=chunk', { method: 'POST', data: fd })
                                .done(r => {
                                    if (r && r.success) res(r);
                                    else rej(new Error((r && r.message) ? r.message : 'Gagal mengunggah bagian file'));
                                })
                                .fail(xhr => rej(new Error(this.extractAjaxError(xhr, `Gagal koneksi saat upload bagian ${idx + 1}/${totalChunks}`))));
                        });
                        if (typeof onProgress === 'function') {
                            onProgress(Math.round(((idx + 1) / totalChunks) * 100));
                        }
                    } catch (err) {
                        throw err;
                    }
                }
                return lastResponse;
            };

            try {
                if (file.size > CHUNK_SIZE) {
                    const res = await sendChunked();
                    resolve(res);
                } else {
                    const formData = new FormData();
                    formData.append('file', file);
                    this.api('upload.php?action=' + mediaType, { method: 'POST', data: formData })
                        .done(r => {
                            if (typeof onProgress === 'function') onProgress(100);
                            resolve(r);
                        })
                        .fail(async xhr => {
                            // Jika server membatasi upload < 750KB (misal 512KB), fallback ke chunk lebih kecil atau lempar pesan asli
                            reject(new Error(this.extractAjaxError(xhr, `Gagal mengupload ${mediaType === 'audio' ? 'audio' : 'gambar'}`)));
                        });
                }
            } catch (err) {
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        });

        promise.fail = function(fn) {
            return promise.catch(err => fn(err && err.message ? err.message : String(err)));
        };
        return promise;
    },

    loadMasterData() {
        this.api('bank_soal.php?action=list_mapel').then(r => {
            if (r.success) this.state.mapelList = r.data || [];
        }).catch(() => {});
        this.api('bank_soal.php?action=list_classes').then(r => {
            if (r.success) this.state.classList = r.data || [];
        }).catch(() => {});
    },

    // ==========================================
    // ROUTING
    // ==========================================
    navigate(route, params = {}) {
        this.state.params = params;
        let hash = '#/' + route;
        if (params.id) hash += '/' + params.id;
        if (window.location.hash === hash) {
            this.loadRouteFromHash();
        } else {
            window.location.hash = hash;
        }
    },

    loadRouteFromHash() {
        let hash = (window.location.hash || '#/dashboard').replace('#/', '');
        let parts = hash.split('/');
        let route = parts[0] || 'dashboard';
        this.state.params = {};
        if (parts[1]) this.state.params.id = parts[1];
        this.state.currentRoute = route;
        this.renderRoute(route);
    },

    renderRoute(route) {
        if (this._proktorInterval) {
            clearInterval(this._proktorInterval);
            this._proktorInterval = null;
        }

        const $c = $('#mainContent');
        $c.html('<div style="text-align:center;padding:60px;"><div class="loading-spinner"></div></div>');

        // Update sidebar active state
        $('.ex-nav-item').removeClass('active');
        $(`.ex-nav-item[data-route="${route}"]`).addClass('active');

        // Route labels
        const labels = {
            dashboard: 'Dashboard',
            mapel: 'Mata Pelajaran',
            bank_soal: 'Bank Soal',
            detail_bank: 'Detail Bank Soal',
            ujian: 'Kelola Ujian',
            proktor: 'Proktor & Monitoring CBT',
            laporan: 'Laporan & Hasil Ujian',
            akses_modul: 'Akses Modul & Hak Pengguna'
        };

        $('#pageTitle').text(labels[route] || 'E-Examination');
        $('#breadcrumbCurrent').text(labels[route] || route);

        switch(route) {
            case 'dashboard': this.renderDashboard($c); break;
            case 'mapel': this.renderMapel($c); break;
            case 'bank_soal': this.renderBankSoal($c); break;
            case 'detail_bank': this.renderDetailBank($c); break;
            case 'ujian': this.renderUjian($c); break;
            case 'proktor': this.renderProktor($c); break;
            case 'laporan':
                if (this.state.params && this.state.params.id) {
                    this.detailLaporan(this.state.params.id, this.state.params.judul || '', { skipNavigate: true });
                } else {
                    this.renderLaporan($c);
                }
                break;
            case 'akses_modul':
                if (window.ModuleRBAC) {
                    ModuleRBAC.renderAccessPage($c, {
                        extraTabLabel: 'Akses Proktor / Legacy',
                        onExtraTabOpen: ($el) => this.renderAksesModul($el)
                    });
                } else {
                    this.renderAksesModul($c);
                }
                break;
            default: this.renderDashboard($c);
        }
        if (window.ModuleRBAC && route !== 'akses_modul') {
            ModuleRBAC.applyViewOnlyGuard($c, route === 'detail_bank' ? 'bank_soal' : route);
        }
    },

    toggleSidebar(show) {
        const sidebar = $('.ex-sidebar');
        const overlay = $('.ex-sidebar-overlay');
        if (show === undefined) show = !sidebar.hasClass('show');
        sidebar.toggleClass('show', show);
        overlay.toggleClass('show', show);
    },

    // ==========================================
    // SIDEBAR
    // ==========================================
    renderSidebar() {
        const u = this.state.user;
        const examRole = u.exam_role || (u.role === 'superadmin' ? 'admin' : (u.role === 'guru' ? 'guru' : 'admin'));
        const hasRbac = !!(window.ModuleRBAC && ModuleRBAC.data);
        const canV = (k, fallback) => hasRbac ? ModuleRBAC.canView(k) : fallback;
        const canMgr = hasRbac ? ModuleRBAC.canManageAccess() : (examRole === 'admin');
        let navHtml = '';

        if (canV('dashboard', true)) {
            navHtml += `
                <div class="ex-nav-group">
                    <div class="ex-nav-label">Menu Utama</div>
                    <button class="ex-nav-item" data-route="dashboard">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                        Dashboard
                    </button>
                </div>`;
        }

        let bankHtml = '';
        if (canV('mapel', examRole === 'admin' || examRole === 'guru')) {
            bankHtml += `
                <button class="ex-nav-item" data-route="mapel">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                    Mata Pelajaran
                </button>`;
        }
        if (canV('bank_soal', examRole === 'admin' || examRole === 'guru')) {
            bankHtml += `
                <button class="ex-nav-item" data-route="bank_soal">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    Bank Soal
                </button>`;
        }
        if (bankHtml) {
            navHtml += `<div class="ex-nav-group"><div class="ex-nav-label">Bank Soal</div>${bankHtml}</div>`;
        }

        let examHtml = '';
        if (canV('ujian', true)) {
            examHtml += `
                <button class="ex-nav-item" data-route="ujian">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    Kelola Ujian
                </button>`;
        }
        if (canV('proktor', examRole === 'admin' || examRole === 'proktor')) {
            examHtml += `
                <button class="ex-nav-item" data-route="proktor">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>
                    Proktor &amp; Monitoring
                </button>`;
        }
        if (canV('laporan', true)) {
            examHtml += `
                <button class="ex-nav-item" data-route="laporan">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                    Laporan &amp; Hasil
                </button>`;
        }
        if (examHtml) {
            navHtml += `<div class="ex-nav-group"><div class="ex-nav-label">Ujian &amp; Monitoring</div>${examHtml}</div>`;
        }

        if (canMgr || examRole === 'admin') {
            navHtml += `
                <div class="ex-nav-group">
                    <div class="ex-nav-label">Pengaturan</div>
                    ${canMgr ? `
                    <button class="ex-nav-item" data-route="akses_modul">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
                        Akses Modul
                    </button>` : ''}
                    ${examRole === 'admin' ? `
                    <button class="ex-nav-item" onclick="Exam.settingGemini()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="7.5 4.21 12 6.81 16.5 4.21"/><polyline points="7.5 19.79 7.5 14.6 3 12"/><polyline points="21 12 16.5 14.6 16.5 19.79"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
                        Koreksi AI (Gemini)
                    </button>` : ''}
                </div>`;
        }

        $('#sidebarNav').html(navHtml);
        $('.ex-nav-item').on('click', (e) => {
            this.navigate($(e.currentTarget).data('route'));
            this.toggleSidebar(false);
        });

        $('#sidebarAvatar').text(this.getInitials(u.nama_lengkap));
        $('#sidebarUserName').text(u.nama_lengkap);
        const roleLabels = { admin: 'Administrator', proktor: 'Proktor Ujian', guru: 'Guru Pengajar' };
        $('#sidebarUserRole').text(roleLabels[examRole] || u.role);
    },

    // ==========================================
    // DASHBOARD
    // ==========================================
    renderDashboard($c) {
        this.api('bank_soal.php?action=stats').then(r => {
            if (!r.success) { $c.html('<p>Error loading stats</p>'); return; }
            const d = r.data;
            $c.html(`
                <div class="ex-stats-grid ex-slide-up">
                    <div class="ex-stat-card">
                        <div class="ex-stat-icon" style="background:rgba(59,130,246,0.1); color:#3B82F6;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                        </div>
                        <div class="ex-stat-info"><h4>${d.total_mapel}</h4><p>Mata Pelajaran</p></div>
                    </div>
                    <div class="ex-stat-card">
                        <div class="ex-stat-icon" style="background:rgba(139,92,246,0.1); color:#7C3AED;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        </div>
                        <div class="ex-stat-info"><h4>${d.total_bank_soal}</h4><p>Bank Soal</p></div>
                    </div>
                    <div class="ex-stat-card">
                        <div class="ex-stat-icon" style="background:rgba(16,185,129,0.1); color:#059669;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                        </div>
                        <div class="ex-stat-info"><h4>${d.total_soal}</h4><p>Total Soal</p></div>
                    </div>
                    <div class="ex-stat-card">
                        <div class="ex-stat-icon" style="background:rgba(245,158,11,0.1); color:#D97706;">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                        </div>
                        <div class="ex-stat-info"><h4>${d.ujian_aktif}</h4><p>Ujian Aktif</p></div>
                    </div>
                </div>
                <div class="ex-card ex-slide-up" style="animation-delay:0.1s">
                    <div class="ex-card-header">
                        <h3>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                            Selamat Datang di E-Examination
                        </h3>
                    </div>
                    <div class="ex-card-body">
                        <p style="color:var(--text-secondary);line-height:1.8;font-size:0.9rem;">
                            Modul ujian digital (Computer Based Test) untuk membuat dan mengelola berbagai jenis ujian.
                            Mulai dengan membuat <strong>Mata Pelajaran</strong>, lalu buat <strong>Bank Soal</strong> dan tambahkan soal-soalnya.
                        </p>
                    </div>
                </div>
            `);
        }).fail(() => {
            $c.html('<div class="ex-empty"><h3>Gagal memuat data</h3><p>Periksa koneksi ke server.</p></div>');
        });
    },

    // ==========================================
    // MATA PELAJARAN
    // ==========================================
    renderMapel($c) {
        this.api('bank_soal.php?action=list_mapel').then(r => {
            if (!r.success) { $c.html('<p>Error</p>'); return; }
            const data = r.data || [];
            this.state.mapelList = data;

            let rows = data.map((m, i) => `
                <tr>
                    <td>${i+1}</td>
                    <td><strong>${this.esc(m.nama_mapel)}</strong></td>
                    <td>${m.kode ? `<span class="ex-badge ex-badge-blue">${this.esc(m.kode)}</span>` : '-'}</td>
                    <td>
                        <div class="ex-actions">
                            <button class="ex-btn-icon" onclick="Exam.editMapel(${m.id}, '${this.esc(m.nama_mapel)}', '${this.esc(m.kode || '')}')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                            </button>
                            <button class="ex-btn-icon danger" onclick="Exam.deleteMapel(${m.id}, '${this.esc(m.nama_mapel)}')">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('');

            if (!rows) rows = '<tr><td colspan="4" style="text-align:center;padding:40px;color:var(--text-muted);">Belum ada mata pelajaran</td></tr>';

            $c.html(`
                <div class="ex-card ex-slide-up">
                    <div class="ex-card-header">
                        <h3>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                            Daftar Mata Pelajaran
                        </h3>
                        <div class="ex-toolbar">
                            <button class="btn btn-primary btn-sm" onclick="Exam.addMapel()">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Tambah Mapel
                            </button>
                        </div>
                    </div>
                    <div class="ex-card-body" style="padding:0;">
                        <div class="ex-table-wrapper">
                            <table class="ex-table">
                                <thead><tr><th style="width:50px">#</th><th>Nama Mata Pelajaran</th><th>Kode</th><th style="width:100px">Aksi</th></tr></thead>
                                <tbody>${rows}</tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `);
        });
    },

    addMapel() {
        EModal.form({
            title: 'Tambah Mata Pelajaran',
            form: `
                <div class="form-group"><label class="form-label">Nama Mapel *</label><input type="text" class="form-input" id="fMapelNama" placeholder="Contoh: Matematika"></div>
                <div class="form-group"><label class="form-label">Kode</label><input type="text" class="form-input" id="fMapelKode" placeholder="Contoh: MTK"></div>
            `,
            onConfirm: () => {
                const nama = $('#fMapelNama').val().trim();
                if (!nama) { EModal.toast({type:'error',title:'Nama mapel wajib diisi'}); return false; }
                this.api('bank_soal.php?action=create_mapel', { method:'POST', data:{ nama_mapel: nama, kode: $('#fMapelKode').val().trim() } }).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil',message:r.message}); this.navigate('mapel'); }
                    else EModal.toast({type:'error',title:'Gagal',message:r.message});
                });
            }
        });
    },

    editMapel(id, nama, kode) {
        EModal.form({
            title: 'Edit Mata Pelajaran',
            form: `
                <div class="form-group"><label class="form-label">Nama Mapel *</label><input type="text" class="form-input" id="fMapelNama" value="${this.esc(nama)}"></div>
                <div class="form-group"><label class="form-label">Kode</label><input type="text" class="form-input" id="fMapelKode" value="${this.esc(kode)}"></div>
            `,
            onConfirm: () => {
                const n = $('#fMapelNama').val().trim();
                if (!n) { EModal.toast({type:'error',title:'Nama mapel wajib diisi'}); return false; }
                this.api('bank_soal.php?action=update_mapel', { method:'POST', data:{ id, nama_mapel: n, kode: $('#fMapelKode').val().trim() } }).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('mapel'); }
                    else EModal.toast({type:'error',title:'Gagal',message:r.message});
                });
            }
        });
    },

    deleteMapel(id, nama) {
        EModal.confirm({
            title: 'Hapus Mata Pelajaran',
            message: `Yakin hapus <strong>${this.esc(nama)}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('bank_soal.php?action=delete_mapel', { method:'POST', data:{ id } }).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('mapel'); }
                    else EModal.alert('Gagal', r.message);
                });
            }
        });
    },

    // ==========================================
    // BANK SOAL
    // ==========================================
    renderBankSoal($c) {
        this.api('bank_soal.php?action=list_bank').then(r => {
            if (!r.success) { $c.html('<p>Error</p>'); return; }
            const data = r.data || [];

            let cards = data.map(b => {
                const jenisLabel = b.jenis === 'psikologi' ? '<span class="ex-badge ex-badge-purple">Psikologi</span>' : '<span class="ex-badge ex-badge-blue">Penilaian</span>';
                const katLabel = b.kategori_ujian ? `<span class="ex-badge ex-badge-gray">${this.esc(b.kategori_ujian)}</span>` : '';
                return `
                <div class="ex-soal-card" style="cursor:pointer" onclick="Exam.navigate('detail_bank', {id:${b.id}})">
                    <div class="ex-soal-actions">
                        <button class="ex-btn-icon" onclick="event.stopPropagation(); Exam.editBank(${b.id})">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="ex-btn-icon danger" onclick="event.stopPropagation(); Exam.deleteBank(${b.id}, '${this.esc(b.judul)}')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                    <h4 style="font-family:var(--font-heading);font-weight:700;margin-bottom:8px;padding-right:80px;">${this.esc(b.judul)}</h4>
                    <p style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:12px;">${this.esc(b.nama_mapel || '-')}</p>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                        ${jenisLabel} ${katLabel}
                        <span class="ex-badge ex-badge-green">${b.jumlah_soal || 0} soal</span>
                        ${b.tahun_ajaran ? '<span class="ex-badge ex-badge-gray">' + this.esc(b.tahun_ajaran) + ' / Smt ' + this.esc(b.semester) + '</span>' : ''}
                    </div>
                </div>`;
            }).join('');

            if (!cards) cards = `<div class="ex-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg><h3>Belum ada Bank Soal</h3><p>Buat bank soal baru untuk mulai menambahkan soal.</p></div>`;

            $c.html(`
                <div class="ex-card ex-slide-up">
                    <div class="ex-card-header">
                        <h3>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            Daftar Bank Soal
                        </h3>
                        <div class="ex-toolbar">
                            <button class="btn btn-primary btn-sm" onclick="Exam.addBank()">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Buat Bank Soal
                            </button>
                        </div>
                    </div>
                    <div class="ex-card-body">${cards}</div>
                </div>
            `);
        });
    },

    addBank() {
        const mapelOpts = this.state.mapelList.map(m => `<option value="${m.id}">${this.esc(m.nama_mapel)}</option>`).join('');
        
        EModal.form({
            title: 'Buat Bank Soal Baru',
            size: 'lg',
            form: `
                <div class="ex-form-row">
                    <div class="form-group"><label class="form-label">Mata Pelajaran *</label><select class="form-select" id="fBankMapel"><option value="">-- Pilih --</option>${mapelOpts}</select></div>
                    <div class="form-group"><label class="form-label">Jenis</label><select class="form-select" id="fBankJenis"><option value="penilaian">Tes Penilaian</option><option value="psikologi">Tes Psikologi</option></select></div>
                </div>
                <div class="form-group"><label class="form-label">Judul Bank Soal *</label><input type="text" class="form-input" id="fBankJudul" placeholder="Contoh: UHB Matematika Semester 1"></div>
                <div class="ex-form-row three">
                    <div class="form-group"><label class="form-label">Kategori Ujian</label><input type="text" class="form-input" id="fBankKategori" placeholder="UHB, STS, SAS, dll"></div>
                    <div class="form-group"><label class="form-label">Tahun Ajaran</label><input type="text" class="form-input" id="fBankTahun" placeholder="2025/2026"></div>
                    <div class="form-group"><label class="form-label">Semester</label><select class="form-select" id="fBankSemester"><option value="1">Semester 1</option><option value="2">Semester 2</option></select></div>
                </div>
            `,
            onConfirm: () => {
                const mapelId = $('#fBankMapel').val();
                const judul = $('#fBankJudul').val().trim();
                if (!mapelId || !judul) { EModal.toast({type:'error',title:'Mapel dan judul wajib diisi'}); return false; }
                this.api('bank_soal.php?action=create_bank', { method:'POST', data:{
                    mapel_id: mapelId, judul, jenis: $('#fBankJenis').val(),
                    kategori_ujian: $('#fBankKategori').val().trim(),
                    tahun_ajaran: $('#fBankTahun').val().trim(),
                    semester: $('#fBankSemester').val(),
                    kelas: ''
                }}).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil',message:r.message}); this.navigate('detail_bank', {id: r.data.id}); }
                    else EModal.toast({type:'error',title:'Gagal',message:r.message});
                });
            }
        });
    },

    editBank(id) {
        this.api('bank_soal.php?action=get_bank&id=' + id).then(r => {
            if (!r.success) { EModal.alert('Error', r.message); return; }
            const b = r.data;
            const mapelOpts = this.state.mapelList.map(m => `<option value="${m.id}" ${m.id == b.mapel_id ? 'selected':''}>${this.esc(m.nama_mapel)}</option>`).join('');

            EModal.form({
                title: 'Edit Bank Soal',
                size: 'lg',
                form: `
                    <div class="ex-form-row">
                        <div class="form-group"><label class="form-label">Mata Pelajaran *</label><select class="form-select" id="fBankMapel"><option value="">-- Pilih --</option>${mapelOpts}</select></div>
                        <div class="form-group"><label class="form-label">Jenis</label><select class="form-select" id="fBankJenis"><option value="penilaian" ${b.jenis==='penilaian'?'selected':''}>Tes Penilaian</option><option value="psikologi" ${b.jenis==='psikologi'?'selected':''}>Tes Psikologi</option></select></div>
                    </div>
                    <div class="form-group"><label class="form-label">Judul *</label><input type="text" class="form-input" id="fBankJudul" value="${this.esc(b.judul)}"></div>
                    <div class="ex-form-row three">
                        <div class="form-group"><label class="form-label">Kategori</label><input type="text" class="form-input" id="fBankKategori" value="${this.esc(b.kategori_ujian || '')}"></div>
                        <div class="form-group"><label class="form-label">Tahun Ajaran</label><input type="text" class="form-input" id="fBankTahun" value="${this.esc(b.tahun_ajaran || '')}"></div>
                        <div class="form-group"><label class="form-label">Semester</label><select class="form-select" id="fBankSemester"><option value="1" ${b.semester==='1'?'selected':''}>Semester 1</option><option value="2" ${b.semester==='2'?'selected':''}>Semester 2</option></select></div>
                    </div>
                `,
                onConfirm: () => {
                    this.api('bank_soal.php?action=update_bank', { method:'POST', data:{
                        id, mapel_id: $('#fBankMapel').val(), judul: $('#fBankJudul').val().trim(),
                        jenis: $('#fBankJenis').val(), kategori_ujian: $('#fBankKategori').val().trim(),
                        tahun_ajaran: $('#fBankTahun').val().trim(), semester: $('#fBankSemester').val(), kelas: ''
                    }}).then(r => {
                        if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('bank_soal'); }
                        else EModal.toast({type:'error',title:'Gagal',message:r.message});
                    });
                }
            });
        });
    },

    deleteBank(id, judul) {
        EModal.confirm({
            title: 'Hapus Bank Soal', message: `Yakin hapus <strong>${this.esc(judul)}</strong> beserta semua soalnya?`,
            type: 'danger', confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('bank_soal.php?action=delete_bank', { method:'POST', data:{id} }).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('bank_soal'); }
                    else EModal.alert('Gagal', r.message);
                });
            }
        });
    },

    // ==========================================
    // DETAIL BANK SOAL (List Soal)
    // ==========================================
    renderDetailBank($c) {
        const bankId = this.state.params.id;
        if (!bankId) { this.navigate('bank_soal'); return; }

        Promise.all([
            this.api('bank_soal.php?action=get_bank&id=' + bankId),
            this.api('bank_soal.php?action=list_soal&bank_soal_id=' + bankId)
        ]).then(([bankR, soalR]) => {
            if (!bankR.success) { $c.html('<p>Bank soal tidak ditemukan</p>'); return; }
            const bank = bankR.data;
            const soalList = soalR.data || [];

            this.state.currentBankJenis = bank.jenis;
            this.state.currentBankId = bank.id;

            let soalCards = soalList.map((s, i) => {
                const tipeBadge = this.tipeSoalBadge(s.tipe_soal);
                let opsiHtml = '';
                
                if (['pilihan_satu','pilihan_banyak','benar_salah'].includes(s.tipe_soal)) {
                    const opsi = typeof s.opsi === 'string' ? JSON.parse(s.opsi || '[]') : (s.opsi || []);
                    const kunci = typeof s.kunci_jawaban === 'string' ? JSON.parse(s.kunci_jawaban || '""') : (s.kunci_jawaban || '');
                    const kunciArr = Array.isArray(kunci) ? kunci : [kunci];
                    
                    opsiHtml = '<div class="ex-soal-opsi">' + opsi.map(o => {
                        const isCorrect = bank.jenis === 'psikologi' ? false : kunciArr.includes(o.label);
                        const scoreLabel = (bank.jenis === 'psikologi' && o.score !== undefined) ? ` <span style="color:#7C3AED; font-weight:600;">(Skor: ${o.score})</span>` : '';
                        return `<div class="ex-opsi-item ${isCorrect ? 'correct' : ''}">
                            <span class="ex-opsi-label">${this.esc(o.label)}</span>
                            <span>${this.esc(o.text || o.teks)} ${scoreLabel}</span>
                        </div>`;
                    }).join('') + '</div>';
                } else if (s.tipe_soal === 'benar_salah_tabel') {
                    let opsiObj = {};
                    try { opsiObj = typeof s.opsi === 'string' ? JSON.parse(s.opsi || '{}') : (s.opsi || {}); } catch(e) { opsiObj = {}; }
                    let kunciObj = {};
                    try { kunciObj = typeof s.kunci_jawaban === 'string' ? JSON.parse(s.kunci_jawaban || '{}') : (s.kunci_jawaban || {}); } catch(e) { kunciObj = {}; }
                    const stmtHeader = opsiObj.statement_header || 'Pernyataan';
                    const kolom = Array.isArray(opsiObj.kolom) && opsiObj.kolom.length >= 2 ? opsiObj.kolom : ['Benar', 'Salah'];
                    const stmts = Array.isArray(opsiObj.pernyataan) ? opsiObj.pernyataan : [];
                    if (stmts.length > 0) {
                        opsiHtml = `
                            <div class="ex-soal-opsi" style="padding-left:44px; overflow-x:auto;">
                                <table style="width:100%; border-collapse:collapse; font-size:13px; background:#fff; border:1px solid #e2e8f0; border-radius:8px; overflow:hidden;">
                                    <thead>
                                        <tr style="background:#f8fafc; border-bottom:1px solid #cbd5e1;">
                                            <th style="padding:8px 12px; text-align:left; font-weight:700; color:#334155;">${this.esc(stmtHeader)}</th>
                                            ${kolom.map(k => `<th style="padding:8px 14px; text-align:center; font-weight:700; color:#334155; width:95px;">${this.esc(k)}</th>`).join('')}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${stmts.map((st, idx) => {
                                            const stId = String(st.id || (idx + 1));
                                            const expected = String(st.kunci || (kunciObj && kunciObj[stId]) || '');
                                            return `
                                                <tr style="border-bottom:1px solid #f1f5f9;">
                                                    <td style="padding:8px 12px; color:#1e293b;">${idx + 1}. ${this.esc(st.text || st.teks || '')}</td>
                                                    ${kolom.map(k => {
                                                        const isKey = expected.toLowerCase() === String(k).toLowerCase();
                                                        return `<td style="padding:8px 14px; text-align:center;">${isKey ? '<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#dcfce7;color:#15803d;font-weight:800;font-size:12px;">✓</span>' : '<span style="display:inline-block;width:16px;height:16px;border-radius:50%;border:1.5px solid #cbd5e1;"></span>'}</td>`;
                                                    }).join('')}
                                                </tr>
                                            `;
                                        }).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `;
                    }
                }

                return `
                <div class="ex-soal-card ex-slide-up" style="animation-delay:${i*0.05}s">
                    <div class="ex-soal-actions">
                        <button class="ex-btn-icon" onclick="Exam.editSoal(${s.id}, ${bankId})">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        </button>
                        <button class="ex-btn-icon danger" onclick="Exam.deleteSoal(${s.id}, ${bankId})">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                    </div>
                    <div class="ex-soal-header">
                        <span class="ex-soal-number">${i+1}</span>
                        <div class="ex-soal-pertanyaan">${s.pertanyaan}</div>
                    </div>
                    ${s.gambar ? `
                    <div style="padding-left:44px;margin-bottom:12px;">
                        <div style="display:inline-flex;flex-direction:column;gap:6px;align-items:flex-start;background:#f8fafc;padding:8px;border-radius:8px;border:1px solid #e2e8f0;">
                            <img src="${this.formatImageUrl(s.gambar)}" onerror="this.style.display='none'" style="max-width:300px;max-height:220px;object-fit:contain;border-radius:6px;border:1px solid #e2e8f0;background:#fff;" alt="gambar soal">
                            <button type="button" class="btn btn-sm" style="color:#dc2626;border:1px solid #fca5a5;background:#fef2f2;padding:3px 8px;font-size:11px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;" onclick="Exam.deleteSoalMedia(${bankId}, ${s.id}, 'gambar')">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                Hapus Gambar
                            </button>
                        </div>
                    </div>` : ''}
                    ${s.audio ? `
                    <div style="padding-left:44px;margin-bottom:12px;">
                        <div style="display:inline-flex;align-items:center;gap:10px;background:#f8fafc;padding:8px 12px;border-radius:8px;border:1px solid #e2e8f0;flex-wrap:wrap;">
                            <audio controls preload="metadata" src="${this.formatAudioUrl(s.audio)}" style="max-width:300px;height:34px;"></audio>
                            <span style="font-size:11px;background:#f3e8ff;color:#7e22ce;padding:3px 8px;border-radius:6px;font-weight:600;border:1px solid #e9d5ff;">
                                🎧 ${parseInt(s.audio_play_limit) > 0 ? `Batas: ${s.audio_play_limit}x putar` : 'Bebas diputar'}
                            </span>
                            <button type="button" class="btn btn-sm" style="color:#dc2626;border:1px solid #fca5a5;background:#fef2f2;padding:4px 8px;font-size:11px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;" onclick="Exam.deleteSoalMedia(${bankId}, ${s.id}, 'audio')">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                Hapus Audio
                            </button>
                        </div>
                    </div>` : ''}
                    ${opsiHtml}
                    <div class="ex-soal-meta">
                        ${tipeBadge}
                        <span class="ex-badge ex-badge-gray">Bobot: ${s.bobot}</span>
                        ${(() => {
                            try {
                                const parsedOpsi = typeof s.opsi === 'string' ? JSON.parse(s.opsi || 'null') : s.opsi;
                                if (s.tipe_soal !== 'jawaban_suara' && parsedOpsi && !Array.isArray(parsedOpsi) && parsedOpsi.allow_voice) {
                                    return '<span class="ex-badge ex-badge-purple">🎙️ Opsi Rekam Suara Aktif</span>';
                                }
                            } catch (e) {}
                            return '';
                        })()}
                        ${s.audio ? `<span class="ex-badge ex-badge-purple">🔊 Audio (${parseInt(s.audio_play_limit) > 0 ? s.audio_play_limit + 'x putar' : 'Bebas'})</span>` : ''}
                    </div>
                </div>`;
            }).join('');

            if (!soalCards) soalCards = `<div class="ex-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><h3>Belum ada soal</h3><p>Tambahkan soal baru atau import dari file.</p></div>`;

            const psikologiBtn = bank.jenis === 'psikologi' ? `
                <button class="btn btn-outline btn-sm" onclick="Exam.managePsikologiHasil(${bankId})" style="border-color:#7C3AED;color:#7C3AED;display:inline-flex;align-items:center;gap:6px;">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>
                    Hasil Psikologi
                </button>
            ` : '';

            $c.html(`
                <div style="margin-bottom:20px;">
                    <button class="btn btn-ghost btn-sm" onclick="Exam.navigate('bank_soal')" style="display:inline-flex;align-items:center;gap:6px;">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
                        Kembali
                    </button>
                </div>
                <div class="ex-card ex-slide-up">
                    <div class="ex-card-header">
                        <h3>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                            ${this.esc(bank.judul)}
                            <span class="ex-badge ex-badge-green" style="margin-left:8px;">${soalList.length} soal</span>
                        </h3>
                        <div class="ex-toolbar">
                            ${psikologiBtn}
                            <button class="btn btn-outline btn-sm" onclick="Exam.importSoalModal(${bankId})">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                                Import
                            </button>
                            <button class="btn btn-primary btn-sm" onclick="Exam.addSoalModal(${bankId})">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Tambah Soal
                            </button>
                        </div>
                    </div>
                    <div class="ex-card-body">${soalCards}</div>
                </div>
            `);

            // Math auto-render using KaTeX
            if (window.renderMathInElement) {
                setTimeout(() => {
                    renderMathInElement(document.getElementById('mainContent'), {
                        delimiters: [
                            {left: "$$", right: "$$", display: true},
                            {left: "$", right: "$", display: false},
                            {left: "\\(", right: "\\)", display: false},
                            {left: "\\[", right: "\\]", display: true}
                        ]
                    });
                }, 100);
            }
        });
    },

    tipeSoalBadge(tipe) {
        const map = {
            benar_salah: ['Benar/Salah', 'blue'],
            benar_salah_tabel: ['Benar/Salah Tabel', 'purple'],
            menjodohkan: ['Menjodohkan', 'purple'],
            pilihan_satu: ['Pilihan Ganda', 'blue'],
            pilihan_banyak: ['Pilihan Banyak', 'purple'],
            jawaban_singkat: ['Jawaban Singkat', 'yellow'],
            esai: ['Esai', 'green'],
            jawaban_suara: ['Rekam Suara', 'purple']
        };
        const [label, color] = map[tipe] || [tipe, 'gray'];
        return `<span class="ex-badge ex-badge-${color}">${label}</span>`;
    },

    // ==========================================
    // ADD / EDIT SOAL
    // ==========================================
    addSoalModal(bankId) {
        this.showSoalForm(bankId, null);
    },

    duplicateSoalModal(bankId, snapshot) {
        this.showSoalForm(bankId, snapshot || null);
    },

    insertQuillImage(quill, savedRange, url) {
        if (!quill || !url) return;
        try { quill.focus(); } catch (e) {}
        const currentSel = quill.getSelection();
        let insertIndex = 0;
        if (currentSel && typeof currentSel.index === 'number') {
            insertIndex = currentSel.index;
        } else if (savedRange && typeof savedRange.index === 'number') {
            insertIndex = Math.min(savedRange.index, Math.max(0, quill.getLength() - 1));
        } else {
            insertIndex = Math.max(0, quill.getLength() - 1);
        }
        quill.insertEmbed(insertIndex, 'image', url, 'user');
        quill.setSelection(insertIndex + 1, 0);
    },

    showPostCreateSoalDialog(bankId, savedSnapshot) {
        const container = document.getElementById('modalContainer');
        if (!container) return;

        const html = `
        <div class="emodal-overlay" id="emodal-post-soal-${Date.now()}">
            <div class="emodal-card emodal-confirm" style="max-width:460px;">
                <div class="emodal-icon-wrapper">
                    <svg class="modal-status-icon success" viewBox="0 0 80 80">
                        <circle cx="40" cy="40" r="36" fill="none" stroke="#10B981" stroke-width="3" class="circle-anim"/>
                        <path d="M24 42 L35 53 L56 28" fill="none" stroke="#10B981" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" class="check-anim"/>
                    </svg>
                </div>
                <h3 class="emodal-title">Tambah soal lagi?</h3>
                <p class="emodal-message" style="margin-bottom:14px;">Soal berhasil disimpan ke bank soal.</p>
                <div style="text-align:left; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px 12px; font-size:12.5px; color:#475569; margin-bottom:18px; line-height:1.6;">
                    <div><strong>Ya</strong>: lembar kosong</div>
                    <div><strong>Tidak</strong>: kembali ke bank soal</div>
                    <div><strong>Duplikat</strong>: soal yang barusan diduplikat</div>
                </div>
                <div class="emodal-actions" style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                    <button type="button" class="btn btn-ghost" data-choice="tidak" style="min-width:95px;">Tidak</button>
                    <button type="button" class="btn btn-outline" data-choice="duplikat" style="min-width:110px; border-color:#7C3AED; color:#7C3AED; background:#F5F3FF; font-weight:600;">Duplikat</button>
                    <button type="button" class="btn btn-accent" data-choice="ya" style="min-width:95px;">Ya</button>
                </div>
            </div>
        </div>`;

        container.insertAdjacentHTML('beforeend', html);
        const overlay = container.lastElementChild;
        requestAnimationFrame(() => overlay.classList.add('show'));

        $(overlay).on('click', '[data-choice]', (e) => {
            const choice = $(e.currentTarget).data('choice');
            EModal.close(overlay);
            if (choice === 'ya') {
                this.addSoalModal(bankId);
            } else if (choice === 'duplikat') {
                this.duplicateSoalModal(bankId, savedSnapshot);
            }
        });
    },

    editSoal(soalId, bankId) {
        this.api('bank_soal.php?action=list_soal&bank_soal_id=' + bankId).then(r => {
            const soal = (r.data || []).find(s => s.id == soalId);
            if (soal) this.showSoalForm(bankId, soal);
            else EModal.alert('Error', 'Soal tidak ditemukan');
        });
    },

    showSoalForm(bankId, existing) {
        const isEdit = Boolean(existing && existing.id);
        const isDuplicate = Boolean(existing && !existing.id);
        const isPsikologi = (this.state.currentBankJenis === 'psikologi');
        
        const tipe = existing ? existing.tipe_soal : 'pilihan_satu';
        const pertanyaan = existing ? existing.pertanyaan : '';
        const pembahasan = existing ? (existing.pembahasan || '') : '';
        const bobot = existing ? existing.bobot : 1;
        let opsi = [];
        let kunci = '';
        if (existing) {
            opsi = typeof existing.opsi === 'string' ? JSON.parse(existing.opsi || '[]') : (existing.opsi || []);
            kunci = typeof existing.kunci_jawaban === 'string' ? JSON.parse(existing.kunci_jawaban || '""') : (existing.kunci_jawaban || '');
        }

        const tipeOptions = isPsikologi ? [
            ['pilihan_satu', 'Pilihan Ganda (Psikotes)']
        ] : [
            ['pilihan_satu', 'Pilihan Ganda (1 benar)'],
            ['pilihan_banyak', 'Pilihan Ganda (> 1 benar)'],
            ['benar_salah', 'Benar / Salah'],
            ['benar_salah_tabel', 'Benar / Salah (Tabel Pernyataan)'],
            ['jawaban_singkat', 'Jawaban Singkat'],
            ['esai', 'Esai'],
            ['jawaban_suara', 'Rekam Suara (Jawaban Audio)'],
            ['menjodohkan', 'Menjodohkan'],
        ];

        const tipeSelect = tipeOptions.map(([v,l]) => `<option value="${v}" ${v===tipe?'selected':''}>${l}</option>`).join('');

        const formOverlay = EModal.form({
            title: isEdit ? 'Edit Soal' : (isDuplicate ? 'Duplikat Soal Baru' : 'Tambah Soal'),
            size: 'lg',
            form: `
                <div class="ex-form-row">
                    <div class="form-group"><label class="form-label">Tipe Soal *</label><select class="form-select" id="fSoalTipe" ${isPsikologi ? 'disabled' : ''} onchange="Exam.toggleSoalForm()">${tipeSelect}</select></div>
                    <div class="form-group"><label class="form-label">Bobot</label><input type="number" class="form-input" id="fSoalBobot" value="${bobot}" min="0.1" step="0.1"></div>
                </div>
                <div class="form-group">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                        <label class="form-label" style="margin:0;">Pertanyaan * <span style="font-size:0.75rem; font-weight:normal; color:#64748b;">(Format Word: Tebal, Miring, Garis Bawah, Pangkat, Enter, Gambar, Rumus)</span></label>
                        <button type="button" class="btn btn-ghost btn-sm" style="font-size:11.5px;padding:3px 9px;border:1px solid #cbd5e1;background:#f8fafc;color:#1d4ed8;font-weight:600;" onclick="Exam.openMathHelper(this, '__quill__')" title="Buka editor rumus matematika visual">∑ Rumus Matematika</button>
                    </div>
                    <div id="fSoalPertanyaanEditor" style="background:#fff;"></div>
                </div>
                <div class="ex-form-row">
                    <div class="form-group">
                        <label class="form-label">Gambar Lampiran Utama (opsional)</label>
                        ${existing && existing.gambar ? `
                            <div id="fSoalGambarExisting" style="display:flex;align-items:center;gap:12px;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:8px;">
                                <img src="${this.formatImageUrl(existing.gambar)}" onerror="this.style.display='none'" style="width:52px;height:52px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1;" alt="lampiran">
                                <div style="flex:1;min-width:0;">
                                    <div style="font-size:12px;font-weight:600;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${existing.gambar.split('/').pop()}</div>
                                    <div id="fSoalGambarStatus" style="font-size:11px;color:#64748b;">Gambar saat ini terpasang</div>
                                </div>
                                <button type="button" id="btnToggleHapusGambar" class="btn btn-sm" onclick="Exam.toggleDeleteGambar()" style="color:#dc2626;border:1px solid #fca5a5;background:#fef2f2;padding:4px 10px;font-size:12px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                    <span>Hapus</span>
                                </button>
                            </div>
                        ` : ''}
                        <input type="file" class="form-input" id="fSoalGambarFile" accept="image/*" onchange="Exam.handleFileSelected('gambar', this)">
                        <div id="fSoalGambarNewPreview" style="display:none;margin-top:6px;padding:8px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;align-items:center;gap:10px;"></div>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Audio Listening (opsional)</label>
                        ${existing && existing.audio ? `
                            <div id="fSoalAudioExisting" style="display:flex;align-items:center;gap:12px;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;margin-bottom:8px;">
                                <div style="font-size:22px;">🔊</div>
                                <div style="flex:1;min-width:0;">
                                    <div style="font-size:12px;font-weight:600;color:#1e293b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${existing.audio.split('/').pop()}</div>
                                    <audio controls preload="metadata" src="${this.formatAudioUrl(existing.audio)}" style="width:100%;height:30px;margin-top:4px;"></audio>
                                    <div id="fSoalAudioStatus" style="font-size:11px;color:#64748b;margin-top:2px;">Audio saat ini terpasang</div>
                                </div>
                                <button type="button" id="btnToggleHapusAudio" class="btn btn-sm" onclick="Exam.toggleDeleteAudio()" style="color:#dc2626;border:1px solid #fca5a5;background:#fef2f2;padding:4px 10px;font-size:12px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                    <span>Hapus</span>
                                </button>
                            </div>
                        ` : ''}
                        <input type="file" class="form-input" id="fSoalAudioFile" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.opus,.webm,.mp4,.3gp,.amr" onchange="Exam.handleFileSelected('audio', this)">
                        <div id="fSoalAudioNewPreview" style="display:none;margin-top:6px;padding:8px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;align-items:center;gap:10px;"></div>
                        
                        <div style="margin-top:8px;padding:10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0;">
                            <label class="form-label" style="font-size:12px;margin-bottom:4px;font-weight:600;">Batas Pemutaran Audio Siswa:</label>
                            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                <input type="number" class="form-input" id="fSoalAudioLimit" value="${existing ? (existing.audio_play_limit ?? 0) : 0}" min="0" max="99" style="width:75px;text-align:center;font-weight:bold;padding:4px 8px;">
                                <span style="font-size:12px;color:#475569;">kali</span>
                                <div style="display:flex;gap:4px;">
                                    <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:11px;border:1px solid #cbd5e1;" onclick="$('#fSoalAudioLimit').val(0)">0 (Bebas)</button>
                                    <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:11px;border:1px solid #cbd5e1;" onclick="$('#fSoalAudioLimit').val(1)">1x</button>
                                    <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:11px;border:1px solid #cbd5e1;" onclick="$('#fSoalAudioLimit').val(2)">2x</button>
                                    <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:11px;border:1px solid #cbd5e1;" onclick="$('#fSoalAudioLimit').val(3)">3x</button>
                                </div>
                            </div>
                            <div style="font-size:11px;color:#64748b;margin-top:4px;">Isi <strong>0</strong> untuk putar tanpa batas (bebas), atau tentukan berapa kali audio boleh diputar siswa saat ujian.</div>
                        </div>
                    </div>
                </div>
                <div id="fSoalOpsiContainer" style="margin-top:16px;"></div>
                <div id="fSoalKunciContainer"></div>
                <div class="form-group"><label class="form-label">Pembahasan (opsional)</label><textarea class="form-input" id="fSoalPembahasan" rows="2" placeholder="Tulis pembahasan soal...">${this.esc(pembahasan)}</textarea></div>
            `,
            onOpen: () => {
                window._examSoalOpsi = opsi;
                window._examSoalKunci = kunci;
                window._examDeleteGambar = false;
                window._examDeleteAudio = false;
                
                // Initialize Quill Editor for Pertanyaan
                if (window.Quill) {
                    const toolbarOptions = [
                        [{ 'header': [1, 2, 3, false] }],
                        ['bold', 'italic', 'underline', 'strike'],
                        [{ 'script': 'sub'}, { 'script': 'super' }],
                        [{ 'color': [] }, { 'background': [] }],
                        [{ 'list': 'ordered'}, { 'list': 'bullet' }],
                        [{ 'align': [] }],
                        ['blockquote', 'code-block'],
                        ['link', 'image', 'formula'],
                        ['clean']
                    ];

                    const quill = new Quill('#fSoalPertanyaanEditor', {
                        theme: 'snow',
                        placeholder: 'Tulis pertanyaan lengkap di sini... (Mendukung format Word, Enter ganti baris, paste gambar, & rumus)',
                        modules: {
                            toolbar: {
                                container: toolbarOptions,
                                handlers: {
                                    image: function() {
                                        const savedRange = quill.getSelection() || { index: Math.max(0, quill.getLength() - 1) };
                                        const fileInput = document.createElement('input');
                                        fileInput.setAttribute('type', 'file');
                                        fileInput.setAttribute('accept', 'image/*');
                                        fileInput.style.display = 'none';
                                        document.body.appendChild(fileInput);
                                        fileInput.onchange = () => {
                                            const file = fileInput.files && fileInput.files[0];
                                            fileInput.remove();
                                            if (file) {
                                                const ldr = EModal.loading('Mengunggah gambar...');
                                                Exam.uploadFile(file, 'image').then(res => {
                                                    EModal.close(ldr);
                                                    if (res && res.success && res.data && (res.data.path || res.data.url)) {
                                                        const imgUrl = Exam.formatImageUrl(res.data.path || res.data.url);
                                                        Exam.insertQuillImage(quill, savedRange, imgUrl);
                                                    } else {
                                                        EModal.toast({ type: 'error', title: 'Gagal', message: (res && res.message) ? res.message : 'Gagal mengunggah gambar' });
                                                    }
                                                }).catch((err) => {
                                                    EModal.close(ldr);
                                                    const msg = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Gagal mengunggah gambar');
                                                    EModal.toast({ type: 'error', title: 'Gagal Upload Gambar', message: msg });
                                                });
                                            }
                                        };
                                        fileInput.click();
                                    }
                                }
                            }
                        }
                    });

                    // Set existing content if available
                    if (pertanyaan) {
                        quill.root.innerHTML = pertanyaan;
                    }

                    const handleInlineImageFile = (file, loadingMsg) => {
                        if (!file) return;
                        const savedRange = quill.getSelection() || { index: Math.max(0, quill.getLength() - 1) };
                        const ldr = EModal.loading(loadingMsg || 'Mengunggah gambar...');
                        Exam.uploadFile(file, 'image').then(res => {
                            EModal.close(ldr);
                            if (res && res.success && res.data && (res.data.path || res.data.url)) {
                                const imgUrl = Exam.formatImageUrl(res.data.path || res.data.url);
                                Exam.insertQuillImage(quill, savedRange, imgUrl);
                            } else {
                                EModal.toast({ type: 'error', title: 'Gagal', message: (res && res.message) ? res.message : 'Gagal mengunggah gambar' });
                            }
                        }).catch((err) => {
                            EModal.close(ldr);
                            const msg = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Gagal mengunggah gambar');
                            EModal.toast({ type: 'error', title: 'Gagal Upload Gambar', message: msg });
                        });
                    };

                    // Handle paste of image from clipboard
                    quill.root.addEventListener('paste', function(e) {
                        const items = (e.clipboardData || window.clipboardData)?.items;
                        if (items) {
                            for (let i = 0; i < items.length; i++) {
                                if (items[i].type && items[i].type.indexOf('image') !== -1) {
                                    const file = items[i].getAsFile();
                                    if (file) {
                                        e.preventDefault();
                                        handleInlineImageFile(file, 'Mengunggah gambar yang di-paste...');
                                        break;
                                    }
                                }
                            }
                        }
                    });

                    // Handle drag & drop of image into question editor
                    quill.root.addEventListener('drop', function(e) {
                        const files = e.dataTransfer?.files;
                        if (files && files.length > 0) {
                            const imgFile = Array.from(files).find(f => f.type && f.type.startsWith('image/'));
                            if (imgFile) {
                                e.preventDefault();
                                e.stopPropagation();
                                handleInlineImageFile(imgFile, 'Mengunggah gambar yang dijatuhkan...');
                            }
                        }
                    });

                    window._examQuillPertanyaan = quill;
                } else {
                    $('#fSoalPertanyaanEditor').replaceWith(`<textarea class="form-input" id="fSoalPertanyaan" rows="4">${this.esc(pertanyaan)}</textarea>`);
                }

                this.toggleSoalForm();
            },
            onConfirm: () => {
                const data = this.collectSoalFormData();
                if (!data) return false;
                data.bank_soal_id = bankId;
                if (isEdit) {
                    data.id = existing.id;
                    data.urutan = existing.urutan;
                    data.gambar = existing.gambar;
                    data.audio = existing.audio;
                } else if (existing) {
                    data.gambar = existing.gambar || null;
                    data.audio = existing.audio || null;
                }

                if (window._examDeleteGambar) {
                    data.delete_gambar = 1;
                    data.gambar = isEdit ? 'DELETE' : null;
                }
                if (window._examDeleteAudio) {
                    data.delete_audio = 1;
                    data.audio = isEdit ? 'DELETE' : null;
                }

                const imgFile = document.getElementById('fSoalGambarFile')?.files[0];
                const audFile = document.getElementById('fSoalAudioFile')?.files[0];

                const uploadPromises = [];
                const loader = EModal.loading(audFile ? 'Mengupload audio & menyimpan soal...' : 'Menyimpan Soal...');

                if (imgFile) {
                    uploadPromises.push(
                        this.uploadFile(imgFile, 'image').then(r => {
                            if (r && r.success) {
                                data.gambar = r.data.path;
                                delete data.delete_gambar;
                            } else {
                                throw new Error((r && r.message) ? r.message : 'Gagal upload gambar');
                            }
                        })
                    );
                }
                if (audFile) {
                    uploadPromises.push(
                        this.uploadFile(audFile, 'audio').then(r => {
                            if (r && r.success) {
                                data.audio = r.data.path;
                                delete data.delete_audio;
                            } else {
                                throw new Error((r && r.message) ? r.message : 'Gagal upload audio');
                            }
                        })
                    );
                }

                Promise.all(uploadPromises).then(() => {
                    const action = isEdit ? 'update_soal' : 'create_soal';
                    this.api('bank_soal.php?action=' + action, { method:'POST', data }).then(r => {
                        EModal.close(loader);
                        if (r.success) {
                            const savedSnapshot = !isEdit ? {
                                tipe_soal: data.tipe_soal,
                                pertanyaan: data.pertanyaan,
                                opsi: data.opsi ? JSON.parse(JSON.stringify(data.opsi)) : null,
                                kunci_jawaban: data.kunci_jawaban !== undefined && data.kunci_jawaban !== null
                                    ? JSON.parse(JSON.stringify(data.kunci_jawaban))
                                    : null,
                                pembahasan: data.pembahasan || '',
                                bobot: data.bobot,
                                gambar: (data.gambar && data.gambar !== 'DELETE') ? data.gambar : null,
                                audio: (data.audio && data.audio !== 'DELETE') ? data.audio : null,
                                audio_play_limit: data.audio_play_limit || 0
                            } : null;

                            EModal.toast({type:'success', title:'Berhasil', message: r.message || 'Soal berhasil disimpan'});
                            window._examQuillPertanyaan = null;
                            if (formOverlay && formOverlay.parentNode) formOverlay.remove();
                            this.navigate('detail_bank', {id: bankId});

                            if (!isEdit) {
                                this.showPostCreateSoalDialog(bankId, savedSnapshot);
                            }
                        } else {
                            EModal.toast({type:'error', title:'Gagal', message:r.message});
                        }
                    }).fail(xhr => {
                        EModal.close(loader);
                        EModal.toast({type:'error',title:'Gagal menyimpan soal', message: this.extractAjaxError(xhr, 'Gagal menyimpan soal')});
                    });
                }).catch((err) => {
                    EModal.close(loader);
                    const msg = (err && err.message) ? err.message : (typeof err === 'string' ? err : 'Gagal mengupload media');
                    EModal.toast({type:'error',title:'Gagal Upload Media', message: msg});
                });
                return false;
            }
        });
    },

    toggleSoalForm() {
        const tipe = $('#fSoalTipe').val();
        const opsi = window._examSoalOpsi || [];
        const kunci = window._examSoalKunci || '';
        const kunciArr = Array.isArray(kunci) ? kunci : [kunci];
        const isPsikologi = (this.state.currentBankJenis === 'psikologi');

        let opsiHtml = '';
        let kunciHtml = '';

        if (['pilihan_satu','pilihan_banyak'].includes(tipe)) {
            const labels = ['A','B','C','D','E'];
            const defaultOpsi = (Array.isArray(opsi) && opsi.length > 0) ? opsi : labels.map(l => ({label:l, text:'', score: 0}));
            opsiHtml = `<div class="form-group">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                    <label class="form-label" style="margin:0;">Pilihan Jawaban</label>
                    <span style="font-size:11px;color:#64748b;">Gunakan tombol <strong>📷</strong> untuk unggah gambar atau <strong>∑</strong> untuk rumus matematika di tiap opsi.</span>
                </div>`;
            defaultOpsi.forEach(o => {
                const scoreValue = o.score !== undefined ? o.score : (o.nilai !== undefined ? o.nilai : 0);
                opsiHtml += `<div class="ex-opsi-row" style="display:flex;gap:6px;align-items:center;margin-bottom:8px;flex-wrap:wrap;">
                    <span style="width:28px;height:28px;background:var(--bg-light);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;flex-shrink:0;">${o.label}</span>
                    <input type="text" class="form-input ex-opsi-input" data-label="${o.label}" value="${this.esc(o.text || o.teks || '')}" placeholder="Isi opsi ${o.label}" style="flex:1;min-width:160px;">
                    <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke opsi ${o.label}" onclick="Exam.uploadOptionImage(this, '.ex-opsi-input')" style="padding:5px 8px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                    <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus matematika ke opsi ${o.label}" onclick="Exam.openMathHelper(this, '.ex-opsi-input')" style="padding:5px 8px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
                    ${(isPsikologi || tipe === 'pilihan_banyak') ? `<input type="number" class="form-input ex-opsi-score" data-label="${o.label}" value="${scoreValue}" placeholder="Skor" style="width:74px;" step="0.1">` : ''}
                </div>`;
            });
            opsiHtml += '</div>';

            if (!isPsikologi) {
                if (tipe === 'pilihan_satu') {
                    kunciHtml = `<div class="form-group"><label class="form-label">Kunci Jawaban *</label><select class="form-select" id="fSoalKunci">
                        ${defaultOpsi.map(o => `<option value="${o.label}" ${kunciArr.includes(o.label)?'selected':''}>${o.label}</option>`).join('')}
                    </select></div>`;
                } else {
                    kunciHtml = `<div class="form-group"><label class="form-label">Kunci Jawaban (Otomatis dari input skor) </label><div>
                        <span class="text-muted" style="font-size:0.85rem;">Centang jawaban benar tidak diperlukan lagi karena penilaian berdasarkan Skor masing-masing opsi di atas.</span>
                    </div></div>`;
                    $('#fSoalBobot').prop('disabled', true).attr('title', 'Bobot dihitung otomatis dari total skor opsi');
                }
            }
        } else if (tipe === 'benar_salah') {
            opsiHtml = '';
            kunciHtml = `<div class="form-group"><label class="form-label">Kunci Jawaban *</label><select class="form-select" id="fSoalKunci">
                <option value="Benar" ${kunci==='Benar'?'selected':''}>Benar</option>
                <option value="Salah" ${kunci==='Salah'?'selected':''}>Salah</option>
                <option value="True" ${kunci==='True'?'selected':''}>True</option>
                <option value="False" ${kunci==='False'?'selected':''}>False</option>
            </select></div>`;
        } else if (tipe === 'jawaban_singkat' || tipe === 'esai') {
            const allowVoiceChecked = (opsi && !Array.isArray(opsi) && typeof opsi === 'object' && opsi.allow_voice === true);
            const voiceToggleHtml = `
                <div class="form-group" style="margin-top:8px;">
                    <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:0.86rem;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;padding:8px 12px;border-radius:8px;">
                        <input type="checkbox" id="fSoalAllowVoice" ${allowVoiceChecked ? 'checked' : ''} style="width:16px;height:16px;accent-color:#7c3aed;">
                        <span>🎙️ Izinkan siswa menjawab dengan Rekam Suara (Audio) selain teks</span>
                    </label>
                </div>
            `;
            if (tipe === 'jawaban_singkat') {
                kunciHtml = `<div class="form-group"><label class="form-label">Kunci Jawaban *</label><input type="text" class="form-input" id="fSoalKunci" value="${this.esc(typeof kunci === 'string' ? kunci : '')}" placeholder="Jawaban yang benar"></div>${voiceToggleHtml}`;
            } else {
                kunciHtml = `<div class="form-group"><label class="form-label">Kunci / Rubrik Jawaban (untuk referensi AI koreksi)</label><textarea class="form-input" id="fSoalKunci" rows="3" placeholder="Tulis poin-poin jawaban yang diharapkan...">${this.esc(typeof kunci === 'string' ? kunci : '')}</textarea></div>${voiceToggleHtml}`;
            }
        } else if (tipe === 'jawaban_suara') {
            opsiHtml = `
                <div class="form-group" style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:12px 14px;color:#5b21b6;font-size:0.85rem;">
                    <strong>🎙️ Soal Jawaban Audio (Rekam Suara):</strong> Siswa akan menjawab soal ini langsung dengan merekam suara menggunakan mikrofon perangkatnya.
                </div>
            `;
            kunciHtml = `<div class="form-group"><label class="form-label">Kunci / Rubrik Penilaian Suara (untuk referensi guru / AI koreksi)</label><textarea class="form-input" id="fSoalKunci" rows="3" placeholder="Tulis pelafalan, poin jawaban lisan, atau rubrik penilaian yang diharapkan...">${this.esc(typeof kunci === 'string' ? kunci : '')}</textarea></div>`;
        } else if (tipe === 'benar_salah_tabel') {
            const isMatrixObj = (opsi && !Array.isArray(opsi) && typeof opsi === 'object');
            const stmtHeader = (isMatrixObj && opsi.statement_header) ? opsi.statement_header : 'Statements';
            const cols = (isMatrixObj && Array.isArray(opsi.kolom) && opsi.kolom.length >= 2) ? opsi.kolom : ['True', 'False'];
            const stmts = (isMatrixObj && Array.isArray(opsi.pernyataan) && opsi.pernyataan.length > 0)
                ? opsi.pernyataan
                : [
                    { id: '1', text: '', kunci: cols[0], score: 1 },
                    { id: '2', text: '', kunci: cols[0], score: 1 },
                    { id: '3', text: '', kunci: cols[0], score: 1 },
                    { id: '4', text: '', kunci: cols[0], score: 1 }
                ];

            opsiHtml = `
                <div class="form-group" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
                        <label class="form-label" style="margin:0;">Tabel Pernyataan (Benar / Salah Kompleks)</label>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px; padding:3px 8px; border:1px solid #cbd5e1; background:#fff;" onclick="Exam.applyMatrixPreset('Statements','True','False')">Preset: True / False</button>
                            <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px; padding:3px 8px; border:1px solid #cbd5e1; background:#fff;" onclick="Exam.applyMatrixPreset('Pernyataan','Benar','Salah')">Preset: Benar / Salah</button>
                            <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px; padding:3px 8px; border:1px solid #cbd5e1; background:#fff;" onclick="Exam.applyMatrixPreset('Pernyataan','Sesuai','Tidak Sesuai')">Preset: Sesuai / Tidak</button>
                        </div>
                    </div>
                    <div style="display:grid; grid-template-columns:2fr 1fr 1fr; gap:8px; margin-bottom:14px;">
                        <div>
                            <label style="font-size:11px; color:#64748b; font-weight:600; display:block; margin-bottom:4px;">Judul Kolom Pernyataan</label>
                            <input type="text" class="form-input" id="fMatrixHeader" value="${this.esc(stmtHeader)}" placeholder="Statements / Pernyataan">
                        </div>
                        <div>
                            <label style="font-size:11px; color:#64748b; font-weight:600; display:block; margin-bottom:4px;">Label Pilihan 1</label>
                            <input type="text" class="form-input" id="fMatrixCol1" value="${this.esc(cols[0])}" placeholder="True / Benar" oninput="Exam.syncMatrixColSelects()">
                        </div>
                        <div>
                            <label style="font-size:11px; color:#64748b; font-weight:600; display:block; margin-bottom:4px;">Label Pilihan 2</label>
                            <input type="text" class="form-input" id="fMatrixCol2" value="${this.esc(cols[1])}" placeholder="False / Salah" oninput="Exam.syncMatrixColSelects()">
                        </div>
                    </div>
                    <div style="font-size:12px; font-weight:600; color:#475569; margin-bottom:6px; display:grid; grid-template-columns:28px 1fr 130px 76px 32px; gap:8px; align-items:center;">
                        <span>No</span>
                        <span>Pernyataan</span>
                        <span>Kunci</span>
                        <span>Skor</span>
                        <span></span>
                    </div>
                    <div id="fMatrixStatements">
                        ${stmts.map((st, idx) => {
                            const stId = String(st.id || (idx + 1));
                            const keyVal = st.kunci || (kunci && typeof kunci === 'object' ? (kunci[stId] || cols[0]) : cols[0]);
                            const scoreVal = st.score !== undefined ? st.score : 1;
                            return `
                                <div class="ex-matrix-row" style="display:grid; grid-template-columns:28px 1fr 125px 70px 30px; gap:6px; align-items:center; margin-bottom:8px;">
                                    <span class="ex-matrix-num" style="font-weight:700; color:#475569; text-align:center;">${idx + 1}.</span>
                                    <div style="display:flex;gap:4px;align-items:center;min-width:0;">
                                        <input type="text" class="form-input ex-matrix-text" value="${this.esc(st.text || st.teks || '')}" placeholder="Tulis pernyataan ke-${idx + 1}..." style="flex:1;min-width:0;">
                                        <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke pernyataan" onclick="Exam.uploadOptionImage(this, '.ex-matrix-text')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                                        <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus matematika" onclick="Exam.openMathHelper(this, '.ex-matrix-text')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
                                    </div>
                                    <select class="form-select ex-matrix-kunci">
                                        <option value="${this.esc(cols[0])}" ${String(keyVal).toLowerCase() === String(cols[0]).toLowerCase() ? 'selected' : ''}>${this.esc(cols[0])}</option>
                                        <option value="${this.esc(cols[1])}" ${String(keyVal).toLowerCase() === String(cols[1]).toLowerCase() ? 'selected' : ''}>${this.esc(cols[1])}</option>
                                    </select>
                                    <input type="number" class="form-input ex-matrix-score" value="${scoreVal}" min="0" step="0.1" oninput="Exam.updateMatrixTotalBobot()">
                                    <button type="button" class="ex-btn-icon danger" title="Hapus baris" onclick="$(this).closest('.ex-matrix-row').remove(); Exam.renumberMatrixRows(); Exam.updateMatrixTotalBobot();" style="width:30px;height:30px;">×</button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                    <button type="button" class="btn btn-ghost btn-sm" onclick="Exam.addMatrixStatementRow()" style="margin-top:4px;">+ Tambah Pernyataan</button>
                </div>
            `;
            kunciHtml = `<div class="form-group"><span class="text-muted" style="font-size:0.83rem;">Kunci jawaban tiap pernyataan dipilih langsung pada kolom <strong>Kunci</strong> di tabel di atas. Total bobot dihitung otomatis dari jumlah skor pernyataan.</span></div>`;
            const sumInit = stmts.reduce((acc, s) => acc + (parseFloat(s.score) || 0), 0);
            $('#fSoalBobot').val(sumInit > 0 ? sumInit : 1).prop('disabled', true).attr('title', 'Bobot dihitung otomatis dari total skor pernyataan');
        } else if (tipe === 'menjodohkan') {
            const pairs = (Array.isArray(opsi) && opsi.length > 0) ? opsi : [{left:'',right:'', score:0},{left:'',right:'', score:0},{left:'',right:'', score:0}];
            opsiHtml = `<div class="form-group">
                <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                    <label class="form-label" style="margin:0;">Pasangan (Kiri → Kanan)</label>
                    <span style="font-size:11px;color:#64748b;">Gunakan <strong>📷</strong> (gambar) atau <strong>∑</strong> (rumus) bila diperlukan.</span>
                </div><div id="fMenjodohkanPairs">`;
            pairs.forEach((p, i) => {
                const scoreValue = p.score !== undefined ? p.score : 0;
                opsiHtml += `<div style="display:flex;gap:6px;margin-bottom:8px;align-items:center;flex-wrap:wrap;" class="ex-pair-row">
                    <div style="display:flex;gap:3px;flex:1;min-width:150px;align-items:center;">
                        <input type="text" class="form-input ex-pair-left" value="${this.esc(p.left || '')}" placeholder="Pernyataan ${i+1}" style="flex:1;min-width:0;">
                        <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke pernyataan" onclick="Exam.uploadOptionImage(this, '.ex-pair-left')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                        <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus" onclick="Exam.openMathHelper(this, '.ex-pair-left')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
                    </div>
                    <span style="display:flex;align-items:center;font-weight:700;color:var(--text-muted);">→</span>
                    <div style="display:flex;gap:3px;flex:1;min-width:150px;align-items:center;">
                        <input type="text" class="form-input ex-pair-right" value="${this.esc(p.right || '')}" placeholder="Jawaban ${i+1}" style="flex:1;min-width:0;">
                        <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke jawaban" onclick="Exam.uploadOptionImage(this, '.ex-pair-right')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                        <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus" onclick="Exam.openMathHelper(this, '.ex-pair-right')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
                    </div>
                    <input type="number" class="form-input ex-pair-score" value="${scoreValue}" placeholder="Skor" style="width:72px;" step="0.1">
                </div>`;
            });
            opsiHtml += `</div><button type="button" class="btn btn-ghost btn-sm" onclick="Exam.addPairRow()">+ Tambah pasangan</button></div>`;
            $('#fSoalBobot').prop('disabled', true).attr('title', 'Bobot dihitung otomatis dari total skor pasangan');
        }

        if (!['pilihan_banyak', 'menjodohkan', 'benar_salah_tabel'].includes(tipe)) {
            $('#fSoalBobot').prop('disabled', false).removeAttr('title');
        }

        $('#fSoalOpsiContainer').html(opsiHtml);
        $('#fSoalKunciContainer').html(kunciHtml);
    },

    applyMatrixPreset(header, col1, col2) {
        $('#fMatrixHeader').val(header);
        $('#fMatrixCol1').val(col1);
        $('#fMatrixCol2').val(col2);
        this.syncMatrixColSelects();
    },

    syncMatrixColSelects() {
        const c1 = ($('#fMatrixCol1').val() || '').trim() || 'Benar';
        const c2 = ($('#fMatrixCol2').val() || '').trim() || 'Salah';
        $('#fMatrixStatements .ex-matrix-row').each(function() {
            const $sel = $(this).find('.ex-matrix-kunci');
            const prevIdx = $sel.prop('selectedIndex') === 1 ? 1 : 0;
            $sel.html(`<option value="${Exam.esc(c1)}">${Exam.esc(c1)}</option><option value="${Exam.esc(c2)}">${Exam.esc(c2)}</option>`);
            $sel.prop('selectedIndex', prevIdx);
        });
    },

    renumberMatrixRows() {
        $('#fMatrixStatements .ex-matrix-row').each(function(idx) {
            $(this).find('.ex-matrix-num').text((idx + 1) + '.');
        });
    },

    updateMatrixTotalBobot() {
        let total = 0;
        $('#fMatrixStatements .ex-matrix-score').each(function() {
            total += Math.max(0, parseFloat($(this).val()) || 0);
        });
        if (total > 0) {
            $('#fSoalBobot').val(Math.round(total * 100) / 100);
        }
    },

    addMatrixStatementRow() {
        const idx = $('#fMatrixStatements .ex-matrix-row').length + 1;
        const c1 = ($('#fMatrixCol1').val() || '').trim() || 'Benar';
        const c2 = ($('#fMatrixCol2').val() || '').trim() || 'Salah';
        $('#fMatrixStatements').append(`
            <div class="ex-matrix-row" style="display:grid; grid-template-columns:28px 1fr 125px 70px 30px; gap:6px; align-items:center; margin-bottom:8px;">
                <span class="ex-matrix-num" style="font-weight:700; color:#475569; text-align:center;">${idx}.</span>
                <div style="display:flex;gap:4px;align-items:center;min-width:0;">
                    <input type="text" class="form-input ex-matrix-text" placeholder="Tulis pernyataan ke-${idx}..." style="flex:1;min-width:0;">
                    <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke pernyataan" onclick="Exam.uploadOptionImage(this, '.ex-matrix-text')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                    <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus matematika" onclick="Exam.openMathHelper(this, '.ex-matrix-text')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
                </div>
                <select class="form-select ex-matrix-kunci">
                    <option value="${this.esc(c1)}">${this.esc(c1)}</option>
                    <option value="${this.esc(c2)}">${this.esc(c2)}</option>
                </select>
                <input type="number" class="form-input ex-matrix-score" value="1" min="0" step="0.1" oninput="Exam.updateMatrixTotalBobot()">
                <button type="button" class="ex-btn-icon danger" title="Hapus baris" onclick="$(this).closest('.ex-matrix-row').remove(); Exam.renumberMatrixRows(); Exam.updateMatrixTotalBobot();" style="width:30px;height:30px;">×</button>
            </div>
        `);
        this.updateMatrixTotalBobot();
    },

    addPairRow() {
        const idx = $('.ex-pair-row').length + 1;
        $('#fMenjodohkanPairs').append(`<div style="display:flex;gap:6px;margin-bottom:8px;align-items:center;flex-wrap:wrap;" class="ex-pair-row">
            <div style="display:flex;gap:3px;flex:1;min-width:150px;align-items:center;">
                <input type="text" class="form-input ex-pair-left" placeholder="Pernyataan ${idx}" style="flex:1;min-width:0;">
                <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke pernyataan" onclick="Exam.uploadOptionImage(this, '.ex-pair-left')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus" onclick="Exam.openMathHelper(this, '.ex-pair-left')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
            </div>
            <span style="display:flex;align-items:center;font-weight:700;color:var(--text-muted);">→</span>
            <div style="display:flex;gap:3px;flex:1;min-width:150px;align-items:center;">
                <input type="text" class="form-input ex-pair-right" placeholder="Jawaban ${idx}" style="flex:1;min-width:0;">
                <button type="button" class="btn btn-ghost btn-sm" title="Upload gambar ke jawaban" onclick="Exam.uploadOptionImage(this, '.ex-pair-right')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;flex-shrink:0;">📷</button>
                <button type="button" class="btn btn-ghost btn-sm" title="Sisipkan rumus" onclick="Exam.openMathHelper(this, '.ex-pair-right')" style="padding:4px 6px;border:1px solid #cbd5e1;background:#fff;color:#1d4ed8;font-weight:700;flex-shrink:0;">∑</button>
            </div>
            <input type="number" class="form-input ex-pair-score" value="0" placeholder="Skor" style="width:72px;" step="0.1">
        </div>`);
    },

    uploadOptionImage(btn, inputSelector) {
        const $row = $(btn).closest('.ex-opsi-row, .ex-matrix-row, .ex-pair-row');
        const $input = $row.find(inputSelector).first();
        if (!$input.length) return;

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.style.display = 'none';
        document.body.appendChild(fileInput);
        fileInput.onchange = () => {
            const file = fileInput.files && fileInput.files[0];
            fileInput.remove();
            if (!file) return;
            const ldr = EModal.loading('Mengunggah gambar opsi...');
            this.uploadFile(file, 'image').then(res => {
                EModal.close(ldr);
                if (res && res.success && res.data && (res.data.path || res.data.url)) {
                    const imgUrl = this.formatImageUrl(res.data.path || res.data.url);
                    const imgTag = `<img src="${imgUrl}" style="max-height:140px;max-width:100%;border-radius:6px;display:block;margin-top:4px;">`;
                    const prev = ($input.val() || '').trim();
                    $input.val(prev ? `${prev} ${imgTag}` : imgTag).trigger('change');
                    EModal.toast({ type: 'success', title: 'Gambar ditambahkan ke opsi' });
                } else {
                    EModal.toast({ type: 'error', title: 'Gagal', message: (res && res.message) ? res.message : 'Gagal mengunggah gambar' });
                }
            }).catch(err => {
                EModal.close(ldr);
                const msg = (err && err.message) ? err.message : 'Gagal mengunggah gambar';
                EModal.toast({ type: 'error', title: 'Gagal Upload', message: msg });
            });
        };
        fileInput.click();
    },

    openMathHelper(btn, inputSelector) {
        const isQuill = (inputSelector === '__quill__');
        let $targetInput = null;
        if (!isQuill) {
            const $row = $(btn).closest('.ex-opsi-row, .ex-matrix-row, .ex-pair-row');
            $targetInput = $row.find(inputSelector).first();
            if (!$targetInput.length) return;
        }

        const chips = [
            { label: 'a/b', tex: '\\frac{a}{b}' },
            { label: 'x²', tex: 'x^{2}' },
            { label: 'xₙ', tex: 'x_{n}' },
            { label: '√x', tex: '\\sqrt{x}' },
            { label: 'ⁿ√x', tex: '\\sqrt[n]{x}' },
            { label: '∫', tex: '\\int_{a}^{b}' },
            { label: '∑', tex: '\\sum_{i=1}^{n}' },
            { label: 'lim', tex: '\\lim_{x \\to 0}' },
            { label: 'π', tex: '\\pi' },
            { label: 'θ', tex: '\\theta' },
            { label: 'α', tex: '\\alpha' },
            { label: 'β', tex: '\\beta' },
            { label: '≤', tex: '\\leq' },
            { label: '≥', tex: '\\geq' },
            { label: '≠', tex: '\\neq' },
            { label: '±', tex: '\\pm' },
            { label: '×', tex: '\\times' },
            { label: '÷', tex: '\\div' },
            { label: '∞', tex: '\\infty' },
            { label: '°', tex: '^{\\circ}' }
        ];

        const chipsHtml = chips.map(c =>
            `<button type="button" class="btn btn-ghost btn-sm ex-math-chip" data-tex="${this.esc(c.tex)}" style="border:1px solid #cbd5e1;background:#f8fafc;padding:4px 9px;font-size:13px;font-weight:600;border-radius:6px;">${c.label}</button>`
        ).join('');

        const renderPreview = () => {
            const val = ($('#fMathLatexInput').val() || '').trim();
            const el = document.getElementById('fMathLatexPreview');
            if (!el) return;
            if (!val) { el.innerHTML = '<span style="color:#94a3b8;font-size:12px;">Preview rumus akan tampil di sini...</span>'; return; }
            if (window.katex && typeof window.katex.render === 'function') {
                try {
                    window.katex.render(val, el, { throwOnError: false, displayMode: false });
                } catch (e) {
                    el.textContent = '$' + val + '$';
                }
            } else {
                el.textContent = '$' + val + '$';
            }
        };

        EModal.form({
            title: '∑ Editor Rumus Matematika (LaTeX)',
            size: 'md',
            confirmText: 'Sisipkan Rumus',
            form: `
                <div style="margin-bottom:10px;">
                    <div style="font-size:11.5px;color:#475569;margin-bottom:6px;font-weight:600;">Klik simbol cepat:</div>
                    <div style="display:flex;flex-wrap:wrap;gap:5px;">${chipsHtml}</div>
                </div>
                <div class="form-group">
                    <label class="form-label">Ekspresi LaTeX</label>
                    <input type="text" class="form-input" id="fMathLatexInput" placeholder="Contoh: \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}" style="font-family:monospace;">
                </div>
                <div style="padding:12px;border:1px dashed #cbd5e1;border-radius:8px;background:#f8fafc;min-height:46px;display:flex;align-items:center;justify-content:center;" id="fMathLatexPreview">
                    <span style="color:#94a3b8;font-size:12px;">Preview rumus akan tampil di sini...</span>
                </div>
            `,
            onOpen: () => {
                $('#fMathLatexInput').on('input', renderPreview).focus();
                $('.ex-math-chip').on('click', function() {
                    const tex = $(this).data('tex');
                    const input = document.getElementById('fMathLatexInput');
                    if (!input) return;
                    const start = input.selectionStart ?? input.value.length;
                    const end = input.selectionEnd ?? input.value.length;
                    input.value = input.value.slice(0, start) + tex + input.value.slice(end);
                    input.focus();
                    const pos = start + tex.length;
                    try { input.setSelectionRange(pos, pos); } catch (e) {}
                    renderPreview();
                });
            },
            onConfirm: () => {
                const latex = ($('#fMathLatexInput').val() || '').trim();
                if (!latex) {
                    EModal.toast({ type: 'warning', title: 'Masukkan rumus terlebih dahulu' });
                    return false;
                }
                if (isQuill) {
                    const q = window._examQuillPertanyaan;
                    if (q) {
                        const range = q.getSelection(true) || { index: Math.max(0, q.getLength() - 1) };
                        if (window.katex) {
                            try {
                                q.insertEmbed(range.index, 'formula', latex, 'user');
                                q.setSelection(range.index + 1, 0);
                            } catch (e) {
                                q.insertText(range.index, ` $${latex}$ `, 'user');
                            }
                        } else {
                            q.insertText(range.index, ` $${latex}$ `, 'user');
                        }
                    } else {
                        const $ta = $('#fSoalPertanyaan');
                        $ta.val(($ta.val() || '') + ` $${latex}$ `);
                    }
                } else if ($targetInput && $targetInput.length) {
                    const el = $targetInput[0];
                    const token = `$${latex}$`;
                    const start = el.selectionStart ?? el.value.length;
                    const end = el.selectionEnd ?? el.value.length;
                    el.value = el.value.slice(0, start) + token + el.value.slice(end);
                    $(el).trigger('change');
                }
            }
        });
    },

    collectSoalFormData() {
        const tipe = $('#fSoalTipe').val();
        let pertanyaan = '';
        if (window._examQuillPertanyaan) {
            pertanyaan = window._examQuillPertanyaan.root.innerHTML.trim();
            const textOnly = window._examQuillPertanyaan.getText().trim();
            const hasImage = pertanyaan.includes('<img');
            if (!textOnly && !hasImage) {
                pertanyaan = '';
            }
        } else {
            pertanyaan = ($('#fSoalPertanyaan').val() || '').trim();
        }

        let bobot = parseFloat($('#fSoalBobot').val()) || 1;
        const pembahasan = $('#fSoalPembahasan').val().trim();
        const isPsikologi = (Exam.state.currentBankJenis === 'psikologi');

        if (!pertanyaan) { EModal.toast({type:'error',title:'Pertanyaan wajib diisi'}); return null; }

        let opsi = null;
        let kunci_jawaban = null;

        if (['pilihan_satu','pilihan_banyak'].includes(tipe)) {
            opsi = [];
            let totalScore = 0;
            $('.ex-opsi-input').each(function() {
                const label = $(this).data('label');
                const text = $(this).val().trim();
                if (text) {
                    if (isPsikologi || tipe === 'pilihan_banyak') {
                        const score = parseFloat($(`.ex-opsi-score[data-label="${label}"]`).val()) || 0;
                        opsi.push({label, text, score});
                        totalScore += score;
                    } else {
                        opsi.push({label, text});
                    }
                }
            });
            if (opsi.length < 2) { EModal.toast({type:'error',title:'Minimal 2 opsi jawaban'}); return null; }

            if (isPsikologi) {
                kunci_jawaban = null;
            } else {
                if (tipe === 'pilihan_satu') {
                    kunci_jawaban = $('#fSoalKunci').val();
                } else if (tipe === 'pilihan_banyak') {
                    // Kunci jawaban tidak lagi menggunakan checkbox karena berbasis skor masing-masing opsi
                    kunci_jawaban = [];
                    opsi.forEach(o => {
                        if (o.score > 0) kunci_jawaban.push(o.label); // Auto-assign kunci based on score > 0 (for legacy fallback if needed)
                    });
                    bobot = totalScore;
                }
            }
        } else if (tipe === 'benar_salah') {
            kunci_jawaban = $('#fSoalKunci').val();
            if (kunci_jawaban === 'Benar' || kunci_jawaban === 'Salah') {
                opsi = [{label:'Benar',text:'Benar'},{label:'Salah',text:'Salah'}];
            } else {
                opsi = [{label:'True',text:'True'},{label:'False',text:'False'}];
            }
        } else if (tipe === 'jawaban_singkat' || tipe === 'esai') {
            kunci_jawaban = $('#fSoalKunci').val().trim();
            opsi = $('#fSoalAllowVoice').is(':checked') ? { allow_voice: true } : [];
        } else if (tipe === 'jawaban_suara') {
            kunci_jawaban = $('#fSoalKunci').val().trim();
            opsi = { allow_voice: true, voice_only: true };
        } else if (tipe === 'benar_salah_tabel') {
            const stmtHeader = ($('#fMatrixHeader').val() || '').trim() || 'Pernyataan';
            const col1 = ($('#fMatrixCol1').val() || '').trim() || 'Benar';
            const col2 = ($('#fMatrixCol2').val() || '').trim() || 'Salah';
            if (col1.toLowerCase() === col2.toLowerCase()) {
                EModal.toast({type:'error', title:'Label Pilihan 1 dan Pilihan 2 tidak boleh sama'});
                return null;
            }
            const pernyataan = [];
            const kunciMap = {};
            let totalScore = 0;
            $('#fMatrixStatements .ex-matrix-row').each(function() {
                const text = $(this).find('.ex-matrix-text').val().trim();
                const selKunci = ($(this).find('.ex-matrix-kunci').val() || col1).trim();
                const score = Math.max(0, parseFloat($(this).find('.ex-matrix-score').val()) || 0);
                if (text) {
                    const rowId = String(pernyataan.length + 1);
                    pernyataan.push({ id: rowId, text, kunci: selKunci, score });
                    kunciMap[rowId] = selKunci;
                    totalScore += score;
                }
            });
            if (pernyataan.length < 1) {
                EModal.toast({type:'error', title:'Minimal 1 pernyataan harus diisi'});
                return null;
            }
            opsi = {
                statement_header: stmtHeader,
                kolom: [col1, col2],
                pernyataan
            };
            kunci_jawaban = kunciMap;
            bobot = totalScore > 0 ? totalScore : bobot;
        } else if (tipe === 'menjodohkan') {
            opsi = [];
            let totalScore = 0;
            $('.ex-pair-row').each(function() {
                const left = $(this).find('.ex-pair-left').val().trim();
                const right = $(this).find('.ex-pair-right').val().trim();
                const score = parseFloat($(this).find('.ex-pair-score').val()) || 0;
                if (left && right) {
                    opsi.push({left, right, score});
                    totalScore += score;
                }
            });
            if (opsi.length < 2) { EModal.toast({type:'error',title:'Minimal 2 pasangan'}); return null; }
            kunci_jawaban = opsi;
            bobot = totalScore;
        }

        const audio_play_limit = Math.max(0, parseInt($('#fSoalAudioLimit').val(), 10) || 0);
        return { tipe_soal: tipe, pertanyaan, opsi, kunci_jawaban, pembahasan, bobot, audio_play_limit };
    },

    deleteSoal(id, bankId) {
        EModal.confirm({
            title: 'Hapus Soal', message: 'Yakin ingin menghapus soal ini?',
            type: 'danger', confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('bank_soal.php?action=delete_soal', { method:'POST', data:{id} }).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('detail_bank', {id: bankId}); }
                    else EModal.alert('Gagal', r.message);
                });
            }
        });
    },

    toggleDeleteGambar() {
        window._examDeleteGambar = !window._examDeleteGambar;
        const $box = $('#fSoalGambarExisting');
        const $status = $('#fSoalGambarStatus');
        const $btn = $('#btnToggleHapusGambar');
        if (window._examDeleteGambar) {
            $box.css({ opacity: 0.5, background: '#fef2f2', 'border-color': '#fca5a5' });
            $status.html('<span style="color:#dc2626;font-weight:600;">(Akan dihapus saat disimpan)</span>');
            $btn.css({ color: '#475569', border: '1px solid #cbd5e1', background: '#f1f5f9' }).html('<span>Batal Hapus</span>');
        } else {
            $box.css({ opacity: 1, background: '#f8fafc', 'border-color': '#e2e8f0' });
            $status.html('Gambar saat ini terpasang');
            $btn.css({ color: '#dc2626', border: '1px solid #fca5a5', background: '#fef2f2' }).html('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> <span>Hapus</span>');
        }
    },

    toggleDeleteAudio() {
        window._examDeleteAudio = !window._examDeleteAudio;
        const $box = $('#fSoalAudioExisting');
        const $status = $('#fSoalAudioStatus');
        const $btn = $('#btnToggleHapusAudio');
        if (window._examDeleteAudio) {
            $box.css({ opacity: 0.5, background: '#fef2f2', 'border-color': '#fca5a5' });
            $status.html('<span style="color:#dc2626;font-weight:600;">(Akan dihapus saat disimpan)</span>');
            $btn.css({ color: '#475569', border: '1px solid #cbd5e1', background: '#f1f5f9' }).html('<span>Batal Hapus</span>');
        } else {
            $box.css({ opacity: 1, background: '#f8fafc', 'border-color': '#e2e8f0' });
            $status.html('Audio saat ini terpasang');
            $btn.css({ color: '#dc2626', border: '1px solid #fca5a5', background: '#fef2f2' }).html('<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> <span>Hapus</span>');
        }
    },

    handleFileSelected(type, input) {
        const file = input.files && input.files[0];
        if (type === 'gambar') {
            const $preview = $('#fSoalGambarNewPreview');
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    $preview.html(`
                        <img src="${e.target.result}" style="width:42px;height:42px;object-fit:cover;border-radius:4px;border:1px solid #86efac;">
                        <div style="flex:1;font-size:12px;color:#166534;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                            <strong>Akan diupload:</strong> ${this.esc(file.name)} (${(file.size / 1024).toFixed(1)} KB)
                        </div>
                        <button type="button" class="btn btn-ghost btn-sm" style="color:#ef4444;padding:2px 8px;font-size:12px;" onclick="Exam.clearSelectedFile('gambar')">✕ Batal</button>
                    `).css('display', 'flex');
                };
                reader.readAsDataURL(file);
            } else {
                $preview.hide().empty();
            }
        } else if (type === 'audio') {
            const $preview = $('#fSoalAudioNewPreview');
            if (file) {
                if (file.size > 25 * 1024 * 1024) {
                    EModal.toast({ type: 'error', title: 'Ukuran Terlalu Besar', message: 'Ukuran file audio maksimal 25 MB.' });
                    input.value = '';
                    $preview.hide().empty();
                    return;
                }
                const sizeLabel = file.size >= 1048576
                    ? (file.size / 1048576).toFixed(2) + ' MB'
                    : (file.size / 1024).toFixed(1) + ' KB';
                $preview.html(`
                    <span style="font-size:20px;">🎵</span>
                    <div style="flex:1;font-size:12px;color:#166534;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        <strong>Akan diupload:</strong> ${this.esc(file.name)} (${sizeLabel})
                    </div>
                    <button type="button" class="btn btn-ghost btn-sm" style="color:#ef4444;padding:2px 8px;font-size:12px;" onclick="Exam.clearSelectedFile('audio')">✕ Batal</button>
                `).css('display', 'flex');
            } else {
                $preview.hide().empty();
            }
        }
    },

    clearSelectedFile(type) {
        if (type === 'gambar') {
            const input = document.getElementById('fSoalGambarFile');
            if (input) input.value = '';
            $('#fSoalGambarNewPreview').hide().empty();
        } else if (type === 'audio') {
            const input = document.getElementById('fSoalAudioFile');
            if (input) input.value = '';
            $('#fSoalAudioNewPreview').hide().empty();
        }
    },

    deleteSoalMedia(bankId, soalId, type) {
        const label = type === 'gambar' ? 'Gambar' : 'Audio';
        EModal.confirm({
            title: `Hapus ${label} Soal`,
            message: `Apakah Anda yakin ingin menghapus ${label.toLowerCase()} dari soal ini? File di server akan dihapus secara permanen.`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                const loader = EModal.loading(`Menghapus ${label.toLowerCase()}...`);
                this.api('bank_soal.php?action=delete_media', {
                    method: 'POST',
                    data: { id: soalId, type: type }
                }).then(r => {
                    EModal.close(loader);
                    if (r.success) {
                        EModal.toast({ type: 'success', title: 'Berhasil', message: r.message });
                        this.navigate('detail_bank', { id: bankId });
                    } else {
                        EModal.toast({ type: 'error', title: 'Gagal', message: r.message });
                    }
                }).fail(() => {
                    EModal.close(loader);
                    EModal.toast({ type: 'error', title: 'Error', message: `Gagal menghapus ${label.toLowerCase()}` });
                });
            }
        });
    },

    importSoalModal(bankId) {
        EModal.form({
            title: 'Import Soal',
            form: `
                <div class="form-group">
                    <label class="form-label">Upload File (CSV atau JSON)</label>
                    <input type="file" class="form-input" id="fImportFile" accept=".csv,.json">
                </div>
                <div style="background:var(--bg-light);padding:16px;border-radius:10px;font-size:0.8rem;color:var(--text-secondary);line-height:1.7;">
                    <strong>Format CSV:</strong><br>
                    Header: tipe_soal, pertanyaan, opsi_a, opsi_b, opsi_c, opsi_d, opsi_e, kunci, pembahasan, bobot<br><br>
                    <strong>Format JSON:</strong> Array objek dengan field: tipe_soal, pertanyaan, opsi [{label,text}], kunci_jawaban, pembahasan, bobot
                </div>
            `,
            onConfirm: () => {
                const fileInput = document.getElementById('fImportFile');
                if (!fileInput.files.length) { EModal.toast({type:'error',title:'Pilih file terlebih dahulu'}); return false; }

                const formData = new FormData();
                formData.append('file', fileInput.files[0]);
                formData.append('bank_soal_id', bankId);

                const loader = EModal.loading('Mengimport soal...');
                this.api('bank_soal.php?action=import_soal', { method:'POST', data: formData }).then(r => {
                    EModal.close(loader);
                    if (r.success) { EModal.info({type:'success',title:'Import Berhasil',message:`${r.data.imported} soal berhasil diimport.`}); this.navigate('detail_bank', {id: bankId}); }
                    else EModal.alert('Import Gagal', r.message);
                }).fail(() => { EModal.close(loader); EModal.alert('Error', 'Gagal mengupload file'); });
            }
        });
    },

    // ==========================================
    // KELOLA UJIAN (placeholder for Phase 3)
    // ==========================================
    renderUjian($c) {
        this.api('ujian.php?action=list').then(r => {
            if (!r.success) { $c.html('<p>Error</p>'); return; }
            const data = r.data || [];

            let rows = data.map((u, i) => {
                let statusBadge = '';
                if (u.status === 'draft') statusBadge = '<span class="ex-badge ex-badge-gray">Draft</span>';
                else if (u.status === 'aktif') statusBadge = '<span class="ex-badge ex-badge-green">Aktif</span>';
                else if (u.status === 'selesai') statusBadge = '<span class="ex-badge ex-badge-blue">Selesai</span>';

                let tokenHtml = u.status === 'aktif' 
                    ? `<div style="font-family:monospace;font-weight:bold;color:var(--primary);font-size:1.1rem;display:flex;align-items:center;">
                        ${u.token}
                        <button class="ex-btn-icon" style="display:inline-flex;margin-left:8px;" onclick="Exam.refreshToken(${u.id})" title="Refresh Token">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                        </button>
                        <button class="ex-btn-icon" style="display:inline-flex;margin-left:4px;" onclick="Exam.shareUjian(${u.id}, '${u.token}', '${this.esc(u.judul)}')" title="Bagikan Tautan & QR">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                                              </div>` 
                    : '-';

                const loginBadge = (u.metode_login === 'examcard')
                    ? `<span class="badge" style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;font-size:11.5px;padding:3px 8px;border-radius:6px;font-weight:600;display:inline-flex;align-items:center;gap:3px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/></svg>Kartu Ujian</span>${u.xam_exam_name ? `<div style="font-size:10.5px;color:#1d4ed8;margin-top:3px;font-weight:500;">${this.esc(u.xam_exam_name)}</div>` : ''}`
                    : `<span class="badge" style="background:#f0fdf4;color:#15803d;border:1px solid #bbf7d0;font-size:11.5px;padding:3px 8px;border-radius:6px;font-weight:600;display:inline-flex;align-items:center;gap:3px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/></svg>NIS & Tgl Lahir</span>`;

                return `
                <tr>
                    <td>${i+1}</td>
                    <td>
                        <strong>${this.esc(u.judul)}</strong><br>
                        <span style="font-size:0.8rem;color:var(--text-secondary);">${this.esc(u.nama_bank_soal)}</span>
                    </td>
                    <td>${loginBadge}</td>
                    <td>${this.esc(u.kelas_peserta || '-')}</td>
                    <td>${u.durasi_menit} Menit</td>
                    <td>${statusBadge}</td>
                    <td>${tokenHtml}</td>
                    <td>${u.total_peserta || 0} Siswa</td>
                    <td>
                        <div class="ex-actions">
                            ${u.status === 'draft' ? `
                                <button class="ex-btn-icon" onclick="Exam.editUjian(${u.id})" title="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
                                <button class="ex-btn-icon success" onclick="Exam.setUjianStatus(${u.id}, 'aktif')" title="Aktifkan"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg></button>
                            ` : ''}
                            ${u.status === 'aktif' ? `
                                <button class="ex-btn-icon danger" onclick="Exam.setUjianStatus(${u.id}, 'selesai')" title="Selesaikan"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/></svg></button>
                            ` : ''}
                            <button class="ex-btn-icon danger" onclick="Exam.deleteUjian(${u.id}, '${this.esc(u.judul)}')" title="Hapus"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button>
                        </div>
                    </td>
                </tr>`;
            }).join('');

            if (!rows) rows = '<tr><td colspan="9" style="text-align:center;padding:40px;color:var(--text-muted);">Belum ada jadwal ujian</td></tr>';

            $c.html(`
                <div class="ex-card ex-slide-up">
                    <div class="ex-card-header">
                        <h3>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                            Kelola Jadwal Ujian
                        </h3>
                        <div class="ex-toolbar">
                            <button class="btn btn-primary btn-sm" onclick="Exam.addUjian()">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Buat Ujian
                            </button>
                        </div>
                    </div>
                    <div class="ex-card-body" style="padding:0;">
                        <div class="ex-table-wrapper">
                            <table class="ex-table">
                                <thead><tr><th style="width:40px">#</th><th>Judul & Bank Soal</th><th>Metode Login</th><th>Kelas Peserta</th><th>Durasi</th><th>Status</th><th>TOKEN</th><th>Peserta</th><th style="width:120px">Aksi</th></tr></thead>
                                <tbody>${rows}</tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `);
        });
    },

    addUjian() {
        Promise.all([
            this.api('ujian.php?action=options_bank'),
            this.api('ujian.php?action=options_examcard').catch(() => ({ data: [] }))
        ]).then(([r, rEc]) => {
            const bankList = r.data || [];
            const examCardList = (rEc && rEc.data) ? rEc.data : [];
            if(bankList.length === 0) { EModal.alert('Perhatian', 'Buat Bank Soal terlebih dahulu.'); return; }
            
            const bankOpts = bankList.map(b => `<option value="${b.id}">${this.esc(b.judul)} (${b.jenis})</option>`).join('');
            const examCardOpts = examCardList.map(ec => `<option value="${ec.id}">${this.esc(ec.exam_name)}${ec.exam_start_date ? ' (' + this.esc(ec.exam_start_date) + ')' : ''}</option>`).join('');
            const classOpts = this.state.classList.map(c => `<label style="display:inline-flex;align-items:center;gap:6px;width:120px;margin-bottom:8px;"><input type="checkbox" class="ex-ujian-kelas-cb" value="${this.esc(c.kelas)}"> ${this.esc(c.kelas)}</label>`).join('');

            EModal.form({
                title: 'Buat Jadwal Ujian',
                size: 'lg',
                form: `
                    <div class="form-group"><label class="form-label">Judul Ujian *</label><input type="text" class="form-input" id="fUjianJudul" placeholder="Contoh: Ujian STS Genap Matematika"></div>
                    <div class="ex-form-row">
                        <div class="form-group"><label class="form-label">Bank Soal *</label><select class="form-select" id="fUjianBank"><option value="">-- Pilih Bank Soal --</option>${bankOpts}</select></div>
                        <div class="form-group"><label class="form-label">Durasi (Menit) *</label><input type="number" class="form-input" id="fUjianDurasi" value="60" min="1"></div>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Metode Login Siswa *</label>
                        <select class="form-select" id="fUjianMetodeLogin">
                            <option value="nis_dob">NIS / NISN & Tanggal Lahir (DDMMYYYY)</option>
                            <option value="examcard">Kartu Ujian (E-xam Card: Username & Password)</option>
                        </select>
                        <small style="color:var(--text-muted);display:block;margin-top:4px;">Siswa otomatis langsung login sesuai metode ini tanpa harus memilih opsi login lagi.</small>
                    </div>
                    <div class="form-group" id="fUjianExamCardWrap" style="display:none;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:12px;">
                        <label class="form-label" style="color:#1d4ed8;">Pilih Kartu Ujian Aktif (E-Xam Card)</label>
                        <select class="form-select" id="fUjianExamCard">
                            <option value="">-- Semua Kartu Ujian Aktif --</option>
                            ${examCardOpts}
                        </select>
                        <small style="color:#1e40af;display:block;margin-top:4px;">Jika terdapat lebih dari 1 Kartu Ujian aktif, pilih kartu ujian mana yang boleh membuka soal ini.</small>
                    </div>
                    <div class="form-group"><label class="form-label">Kelas Peserta *</label><div>${classOpts}</div></div>
                    <div class="ex-form-row three" style="margin-top:16px;">
                        <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="fUjianAcakSoal" checked> Acak Urutan Soal</label>
                        <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="fUjianAcakOpsi" checked> Acak Opsi Jawaban</label>
                        <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="fUjianTampilNilai"> Tampilkan Nilai Siswa</label>
                    </div>
                `,
                onOpen: () => {
                    const toggleEc = () => {
                        $('#fUjianExamCardWrap').toggle($('#fUjianMetodeLogin').val() === 'examcard');
                    };
                    $('#fUjianMetodeLogin').on('change', toggleEc);
                    toggleEc();
                },
                onConfirm: () => {
                    const bank_soal_id = $('#fUjianBank').val();
                    const judul = $('#fUjianJudul').val().trim();
                    const durasi_menit = $('#fUjianDurasi').val();
                    const metode_login = $('#fUjianMetodeLogin').val() || 'nis_dob';
                    const xam_exam_id = (metode_login === 'examcard') ? ($('#fUjianExamCard').val() || '') : '';
                    let kelas = [];
                    $('.ex-ujian-kelas-cb:checked').each(function(){ kelas.push($(this).val()); });

                    if(!judul || !bank_soal_id || kelas.length === 0) {
                        EModal.toast({type:'error', title:'Judul, Bank Soal, dan Kelas wajib diisi'}); return false;
                    }

                    const data = {
                        judul, bank_soal_id, durasi_menit, metode_login, xam_exam_id, kelas,
                        acak_soal: $('#fUjianAcakSoal').is(':checked'),
                        acak_opsi: $('#fUjianAcakOpsi').is(':checked'),
                        tampil_nilai: $('#fUjianTampilNilai').is(':checked')
                    };

                    this.api('ujian.php?action=create', { method:'POST', data }).then(r => {
                        if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('ujian'); }
                        else EModal.alert('Gagal', r.message);
                    });
                }
            });
        });
    },

    editUjian(id) {
        Promise.all([
            this.api('ujian.php?action=get&id=' + id),
            this.api('ujian.php?action=options_bank'),
            this.api('ujian.php?action=options_examcard').catch(() => ({ data: [] }))
        ]).then(([rUjian, rBank, rEc]) => {
            if(!rUjian.success) { EModal.alert('Error', rUjian.message); return; }
            const u = rUjian.data;
            const bankList = rBank.data || [];
            const examCardList = (rEc && rEc.data) ? rEc.data : [];
            const selectedEc = String(u.xam_exam_id || '');
            const examCardOpts = examCardList.map(ec => `<option value="${ec.id}" ${String(ec.id) === selectedEc ? 'selected' : ''}>${this.esc(ec.exam_name)}${ec.exam_start_date ? ' (' + this.esc(ec.exam_start_date) + ')' : ''}</option>`).join('');
            
            // Note: Bank Soal cannot be changed after creation to maintain data integrity
            const classOpts = this.state.classList.map(c => {
                const checked = (u.kelas || []).includes(c.kelas) ? 'checked' : '';
                return `<label style="display:inline-flex;align-items:center;gap:6px;width:120px;margin-bottom:8px;"><input type="checkbox" class="ex-ujian-kelas-cb" value="${this.esc(c.kelas)}" ${checked}> ${this.esc(c.kelas)}</label>`;
            }).join('');

            EModal.form({
                title: 'Edit Ujian',
                size: 'lg',
                form: `
                    <div class="form-group"><label class="form-label">Judul Ujian *</label><input type="text" class="form-input" id="fUjianJudul" value="${this.esc(u.judul)}"></div>
                    <div class="ex-form-row">
                        <div class="form-group"><label class="form-label">Bank Soal (Readonly)</label><input type="text" class="form-input" value="${this.esc(u.nama_bank_soal)}" readonly style="background:#f1f5f9;"></div>
                        <div class="form-group"><label class="form-label">Durasi (Menit) *</label><input type="number" class="form-input" id="fUjianDurasi" value="${u.durasi_menit}" min="1"></div>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Metode Login Siswa *</label>
                        <select class="form-select" id="fUjianMetodeLogin">
                            <option value="nis_dob" ${u.metode_login === 'nis_dob' ? 'selected' : ''}>NIS / NISN & Tanggal Lahir (DDMMYYYY)</option>
                            <option value="examcard" ${u.metode_login === 'examcard' ? 'selected' : ''}>Kartu Ujian (E-xam Card: Username & Password)</option>
                        </select>
                        <small style="color:var(--text-muted);display:block;margin-top:4px;">Siswa otomatis langsung login sesuai metode ini tanpa harus memilih opsi login lagi.</small>
                    </div>
                    <div class="form-group" id="fUjianExamCardWrap" style="display:${u.metode_login === 'examcard' ? 'block' : 'none'};background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:12px;">
                        <label class="form-label" style="color:#1d4ed8;">Pilih Kartu Ujian Aktif (E-Xam Card)</label>
                        <select class="form-select" id="fUjianExamCard">
                            <option value="">-- Semua Kartu Ujian Aktif --</option>
                            ${examCardOpts}
                        </select>
                        <small style="color:#1e40af;display:block;margin-top:4px;">Jika terdapat lebih dari 1 Kartu Ujian aktif, pilih kartu ujian mana yang boleh membuka soal ini.</small>
                    </div>
                    <div class="form-group"><label class="form-label">Kelas Peserta *</label><div>${classOpts}</div></div>
                    <div class="ex-form-row three" style="margin-top:16px;">
                        <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="fUjianAcakSoal" ${u.acak_soal ? 'checked':''}> Acak Urutan Soal</label>
                        <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="fUjianAcakOpsi" ${u.acak_opsi ? 'checked':''}> Acak Opsi Jawaban</label>
                        <label style="display:flex;align-items:center;gap:6px;"><input type="checkbox" id="fUjianTampilNilai" ${u.tampil_nilai ? 'checked':''}> Tampilkan Nilai Siswa</label>
                    </div>
                `,
                onOpen: () => {
                    const toggleEc = () => {
                        $('#fUjianExamCardWrap').toggle($('#fUjianMetodeLogin').val() === 'examcard');
                    };
                    $('#fUjianMetodeLogin').on('change', toggleEc);
                    toggleEc();
                },
                onConfirm: () => {
                    const judul = $('#fUjianJudul').val().trim();
                    const durasi_menit = $('#fUjianDurasi').val();
                    const metode_login = $('#fUjianMetodeLogin').val() || 'nis_dob';
                    const xam_exam_id = (metode_login === 'examcard') ? ($('#fUjianExamCard').val() || '') : '';
                    let kelas = [];
                    $('.ex-ujian-kelas-cb:checked').each(function(){ kelas.push($(this).val()); });

                    if(!judul || kelas.length === 0) {
                        EModal.toast({type:'error', title:'Judul dan Kelas wajib diisi'}); return false;
                    }

                    const data = {
                        id, judul, durasi_menit, metode_login, xam_exam_id, kelas,
                        acak_soal: $('#fUjianAcakSoal').is(':checked'),
                        acak_opsi: $('#fUjianAcakOpsi').is(':checked'),
                        tampil_nilai: $('#fUjianTampilNilai').is(':checked')
                    };

                    this.api('ujian.php?action=update', { method:'POST', data }).then(r => {
                        if (r.success) { EModal.toast({type:'success',title:'Berhasil'}); this.navigate('ujian'); }
                        else EModal.alert('Gagal', r.message);
                    });
                }
            });
        });
    },

    setUjianStatus(id, status) {
        let msg = status === 'aktif' ? 'Yakin ingin <strong>mengaktifkan</strong> ujian ini? Token akan di-generate dan siswa dapat mulai mengerjakan.' : 'Yakin ingin <strong>menyelesaikan</strong> ujian ini? Siswa tidak bisa lagi masuk/mengerjakan.';
        
        EModal.confirm({
            title: status === 'aktif' ? 'Aktifkan Ujian' : 'Selesaikan Ujian',
            message: msg,
            type: status === 'aktif' ? 'primary' : 'danger',
            confirmText: 'Ya',
            onConfirm: () => {
                this.api('ujian.php?action=set_status', { method:'POST', data:{id, status} }).then(r => {
                    if (r.success) {
                        EModal.info({type:'success', title:'Berhasil', message: r.message});
                        this.navigate('ujian');
                    } else EModal.alert('Gagal', r.message);
                });
            }
        });
    },

    refreshToken(id) {
        EModal.confirm({
            title: 'Refresh Token',
            message: 'Yakin ingin me-refresh token ujian ini? Siswa yang belum masuk harus menggunakan token baru.',
            type: 'primary',
            confirmText: 'Ya, Refresh',
            onConfirm: () => {
                this.api('ujian.php?action=refresh_token', { method:'POST', data:{id} }).then(r => {
                    if (r.success) {
                        EModal.toast({type:'success', title:'Token Diperbarui'});
                        this.navigate('ujian');
                    } else EModal.alert('Gagal', r.message);
                });
            }
        });
    },

    deleteUjian(id, judul) {
        EModal.confirm({
            title: 'Hapus Ujian',
            message: `Yakin ingin menghapus jadwal <strong>${this.esc(judul)}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Hapus',
            onConfirm: () => {
                this.api('ujian.php?action=delete', { method:'POST', data:{id} }).then(r => {
                    if (r.success) { EModal.toast({type:'success',title:'Berhasil dihapus'}); this.navigate('ujian'); }
                    else EModal.alert('Gagal', r.message);
                });
            }
        });
    },

    shareUjian(id, token, judul) {
        let fullLink = '';
        try {
            fullLink = new URL(this.state.moduleUrl + `student/login.php?exam_id=${id}&token=${token}`, window.location.origin).href;
        } catch(e) {
            fullLink = window.location.origin + this.state.moduleUrl + `student/login.php?exam_id=${id}&token=${token}`;
        }
        
        EModal.form({
            title: 'Bagikan Tautan & QR Sesi Ujian',
            form: `
                <div style="text-align:center; padding: 10px 15px;">
                    <h3 style="margin-top:0; font-size:16px; font-weight:700; color:var(--text-main); margin-bottom:12px;">${this.esc(judul)}</h3>
                    
                    <div style="margin: 16px 0; display: flex; flex-direction:column; align-items: center; justify-content: center;">
                        <div id="examQrContainer" style="background: white; padding: 14px; border-radius: 12px; border: 1.5px solid #e2e8f0; display: inline-block; box-shadow: 0 4px 12px rgba(0,0,0,0.06); min-width:200px; min-height:200px; display:flex; align-items:center; justify-content:center;">
                            <div id="examQrTarget"></div>
                        </div>
                        <div style="margin-top:8px;">
                            <button type="button" class="btn btn-outline btn-sm" onclick="Exam.downloadQR('${this.esc(judul)}')" style="font-size:12px; padding:4px 12px; border-radius:6px; cursor:pointer;">
                                📥 Simpan Gambar QR
                            </button>
                        </div>
                    </div>

                    <p style="font-size:12px; color:var(--text-secondary); margin-bottom:8px;">Bagikan tautan ini ke siswa, token otomatis terisi pada sesi:</p>
                    <div style="display:flex; gap: 8px; align-items:center;">
                        <input type="text" id="fShareLink" class="form-input" value="${fullLink}" readonly style="background:#f8fafc; font-size: 13px; font-family:monospace; color:#1e40af; font-weight:500;">
                        <button type="button" class="ex-btn primary" onclick="Exam.copyLink()" style="white-space:nowrap; padding: 8px 16px;">Salin Link</button>
                    </div>
                </div>
            `,
            confirmText: 'Tutup',
            onConfirm: () => { return true; }
        });

        setTimeout(() => {
            const target = document.getElementById('examQrTarget');
            if (target && typeof QRCode !== 'undefined') {
                target.innerHTML = '';
                new QRCode(target, {
                    text: fullLink,
                    width: 190,
                    height: 190,
                    colorDark: "#0f172a",
                    colorLight: "#ffffff",
                    correctLevel: QRCode.CorrectLevel.M
                });
            } else if (target) {
                target.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(fullLink)}" alt="QR Code" style="width:190px;height:190px;object-fit:contain;">`;
            }
        }, 50);
    },

    downloadQR(title) {
        const canvas = document.querySelector('#examQrTarget canvas');
        const img = document.querySelector('#examQrTarget img');
        let dataUrl = '';
        if (canvas) {
            dataUrl = canvas.toDataURL('image/png');
        } else if (img && img.src) {
            dataUrl = img.src;
        }

        if (dataUrl) {
            const a = document.createElement('a');
            a.href = dataUrl;
            a.download = `QR_Ujian_${(title || 'CBT').replace(/[^a-zA-Z0-9]/g, '_')}.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            EModal.toast({ type: 'success', title: 'Gambar QR berhasil diunduh' });
        } else {
            EModal.toast({ type: 'error', title: 'Gagal mengambil gambar QR' });
        }
    },

    copyLink() {
        const input = document.getElementById('fShareLink');
        if (input) {
            input.select();
            if (navigator.clipboard) {
                navigator.clipboard.writeText(input.value);
            } else {
                document.execCommand('copy');
            }
            EModal.toast({type: 'success', title: 'Tautan disalin!'});
        }
    },

    // ==========================================
    // LAPORAN & HASIL UJIAN
    // ==========================================
    renderLaporan($c) {
        this.api('ujian.php?action=list').then(r => {
            if (!r.success) { $c.html('<p>Error</p>'); return; }
            const data = r.data || [];
            
            // Only show exams that are active or finished
            const filtered = data.filter(u => u.status !== 'draft');

            let rows = filtered.map((u, i) => {
                let statusBadge = u.status === 'aktif' ? '<span class="ex-badge ex-badge-green">Aktif</span>' : '<span class="ex-badge ex-badge-blue">Selesai</span>';
                
                return `
                <tr>
                    <td>${i+1}</td>
                    <td>
                        <strong>${this.esc(u.judul)}</strong><br>
                        <span style="font-size:0.8rem;color:var(--text-secondary);">${this.esc(u.nama_bank_soal)}</span>
                    </td>
                    <td>${this.esc(u.kelas_peserta || '-')}</td>
                    <td>${statusBadge}</td>
                    <td>
                        <button class="btn btn-primary btn-sm" onclick="Exam.detailLaporan(${u.id}, '${this.esc(u.judul)}')">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                            Lihat Hasil
                        </button>
                    </td>
                </tr>`;
            }).join('');

            if (!rows) rows = '<tr><td colspan="5" style="text-align:center;padding:40px;color:var(--text-muted);">Belum ada ujian yang berjalan/selesai</td></tr>';

            $c.html(`
                <div class="ex-card ex-slide-up">
                    <div class="ex-card-header">
                        <h3>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
                            Laporan Hasil Ujian
                        </h3>
                    </div>
                    <div class="ex-card-body" style="padding:0;">
                        <div class="ex-table-wrapper">
                            <table class="ex-table">
                                <thead><tr><th style="width:40px">#</th><th>Judul Ujian</th><th>Kelas</th><th>Status Ujian</th><th style="width:150px">Aksi</th></tr></thead>
                                <tbody>${rows}</tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `);
        });
    },

    detailLaporan(ujianId, judul, opts = {}) {
        const cleanId = parseInt(ujianId, 10) || ujianId;
        this.state.params = { id: cleanId, judul: judul || '' };
        this.state.currentRoute = 'laporan';
        $('.ex-nav-item').removeClass('active');
        $(`.ex-nav-item[data-route="laporan"]`).addClass('active');
        $('#pageTitle').text('Laporan & Hasil Ujian');
        $('#breadcrumbCurrent').text('Laporan & Hasil Ujian');
        if (!opts.skipNavigate && cleanId) {
            const targetHash = '#/laporan/' + cleanId;
            if (window.location.hash !== targetHash && window.history && typeof window.history.replaceState === 'function') {
                window.history.replaceState(null, '', targetHash);
            }
        }
        const $c = $('#mainContent');
        $c.html('<div style="text-align:center;padding:60px;"><div class="loading-spinner"></div></div>');
        
        this.api('laporan.php?action=hasil_ujian&ujian_id=' + ujianId).then(r => {
            if(!r.success) { $c.html('<p>Error memuat hasil: ' + this.esc(r.message || '') + '</p>'); return; }
            
            const rawData = r.data || {};
            const ujianInfo = rawData.ujian || {};
            const summary = rawData.summary || {};
            const res = Array.isArray(rawData) ? rawData : (rawData.results || []);
            const isPsikologi = (ujianInfo.jenis === 'psikologi');
            const hasUraian = (summary.count_uraian > 0);
            const displayJudul = judul || ujianInfo.judul || 'Hasil Ujian';
            
            this._currentLaporan = {
                ujianId: ujianId,
                judul: displayJudul,
                ujianInfo: ujianInfo,
                summary: summary,
                results: res,
                hasUraian: hasUraian,
                isPsikologi: isPsikologi,
                filterStatus: 'semua',
                searchKeyword: ''
            };

            const renderTable = () => {
                const state = this._currentLaporan;
                const kw = (state.searchKeyword || '').toLowerCase().trim();
                const filter = state.filterStatus;

                let filtered = state.results.filter(s => {
                    // Filter Keyword
                    if (kw) {
                        const matchName = (s.nama_siswa || '').toLowerCase().includes(kw);
                        const matchNis = (s.nis || '').toLowerCase().includes(kw);
                        const matchKelas = (s.kelas || '').toLowerCase().includes(kw);
                        if (!matchName && !matchNis && !matchKelas) return false;
                    }
                    // Filter Status
                    if (filter === 'perlu_koreksi') {
                        return (s.status === 'selesai' && state.hasUraian && s.status_koreksi !== 'sudah_dikoreksi');
                    } else if (filter === 'sudah_dikoreksi') {
                        return (s.status === 'selesai' && (!state.hasUraian || s.status_koreksi === 'sudah_dikoreksi'));
                    } else if (filter === 'belum_selesai') {
                        return (s.status !== 'selesai');
                    }
                    return true;
                });

                let rows = filtered.map((s, i) => {
                    let statusSesi = '';
                    if (s.status === 'mengerjakan' || s.status === 'berlangsung') {
                        statusSesi = '<span class="ex-badge ex-badge-gray">Sedang Ujian</span>';
                    } else if (s.status === 'dihentikan' || s.status === 'didiskualifikasi') {
                        statusSesi = '<span class="ex-badge ex-badge-red">Dihentikan (Curang)</span>';
                    } else if (s.status === 'selesai') {
                        statusSesi = '<span class="ex-badge ex-badge-green">Selesai</span>';
                    } else {
                        statusSesi = '<span class="ex-badge" style="background:#f1f5f9;color:#64748b;">Belum Mulai</span>';
                    }

                    let pelanggaranBadge = (s.pelanggaran > 0) 
                        ? `<span title="Pelanggaran Anti-Cheat" style="display:inline-flex;align-items:center;gap:2px;padding:2px 6px;border-radius:4px;background:#fee2e2;color:#991b1b;font-size:11px;font-weight:700;margin-left:6px;">⚠ ${s.pelanggaran}×</span>` 
                        : '';

                    // Status Koreksi Column
                    let statusKoreksiBadge = '-';
                    if (s.status === 'selesai') {
                        if (state.hasUraian) {
                            if (s.status_koreksi === 'sudah_dikoreksi') {
                                statusKoreksiBadge = `<span class="ex-badge ex-badge-green" style="font-weight:600;" title="Dikoreksi oleh: ${this.esc(s.nama_korektor || 'Guru')} pada ${this.esc(s.dikoreksi_pada || '')}">✓ Sudah Dikoreksi</span>`;
                            } else {
                                statusKoreksiBadge = `<span class="ex-badge ex-badge-yellow" style="font-weight:700;background:#fef3c7;color:#92400e;">⚠ Belum Skoring</span>`;
                            }
                        } else {
                            statusKoreksiBadge = `<span class="ex-badge ex-badge-blue">Otomatis (PG)</span>`;
                        }
                    }

                    // Score Column
                    let nilaiCol = '';
                    if (state.isPsikologi) {
                        if (s.psikologi_hasil) {
                            nilaiCol = `<span class="ex-badge" style="background:#f3e8ff;color:#6b21a8;font-weight:700;">${this.esc(s.psikologi_hasil)}</span><br><span style="font-size:11px;color:#64748b;">Skor: ${s.skor !== null ? Math.round(s.skor) : '-'}</span>`;
                        } else if (s.skor !== null) {
                            nilaiCol = `<strong>${Math.round(s.skor)}</strong>`;
                        } else {
                            nilaiCol = '<span style="color:#94a3b8">Belum Selesai</span>';
                        }
                    } else {
                        nilaiCol = s.skor !== null ? `<strong style="font-size:15px;color:#1e293b;">${Math.round(s.skor)}</strong>` : '<span style="color:#94a3b8">Belum Dinilai</span>';
                    }

                    // Action buttons
                    let aksiBtn = '-';
                    if (s.sesi_id && s.status === 'selesai') {
                        if (state.hasUraian) {
                            if (s.status_koreksi === 'sudah_dikoreksi') {
                                aksiBtn = `
                                    <button class="btn btn-outline btn-sm" onclick="Exam.showKoreksiModal(${s.sesi_id})" title="Koreksi ulang / edit nilai" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;font-size:12px;">
                                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                        Edit Nilai
                                    </button>`;
                            } else {
                                aksiBtn = `
                                    <button class="btn btn-primary btn-sm" onclick="Exam.showKoreksiModal(${s.sesi_id})" title="Koreksi jawaban uraian siswa" style="background:#f59e0b;border-color:#d97706;color:#ffffff;font-weight:700;display:inline-flex;align-items:center;gap:4px;padding:4px 10px;font-size:12px;">
                                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                                        📝 Koreksi
                                    </button>`;
                            }
                        } else {
                            aksiBtn = `
                                <button class="btn btn-outline btn-sm" onclick="Exam.showKoreksiModal(${s.sesi_id})" title="Lihat detail pengerjaan" style="display:inline-flex;align-items:center;gap:4px;padding:4px 8px;font-size:12px;">
                                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                                    Detail
                                </button>`;
                        }
                    }

                    return `
                    <tr>
                        <td>${i+1}</td>
                        <td>
                            <strong>${this.esc(s.nama_siswa)}</strong> ${pelanggaranBadge}<br>
                            <span style="font-size:12px;color:#64748b;">NIS: ${this.esc(s.nis)}</span>
                        </td>
                        <td>${this.esc(s.kelas)}</td>
                        <td>${statusSesi}</td>
                        <td>${statusKoreksiBadge}</td>
                        ${state.hasUraian ? `
                            <td style="font-size:12px;color:#475569;">${s.status === 'selesai' ? (Math.round((s.skor_pg || 0) * 10) / 10) : '-'}</td>
                            <td style="font-size:12px;color:#475569;">${s.status === 'selesai' ? (Math.round((s.skor_uraian || 0) * 10) / 10) : '-'}</td>
                        ` : ''}
                        <td>${nilaiCol}</td>
                        <td>${aksiBtn}</td>
                    </tr>`;
                }).join('');

                const colCount = state.hasUraian ? 9 : 7;
                if (!rows) {
                    rows = `<tr><td colspan="${colCount}" style="text-align:center;padding:40px;color:var(--text-muted);">Tidak ada data siswa yang cocok dengan filter.</td></tr>`;
                }

                $('#laporanTableBody').html(rows);
                $('#laporanCountShowing').text(filtered.length);
            };

            // Summary Badges Cards
            const statTotalPeserta = summary.total_peserta || 0;
            const statTotalSelesai = summary.total_selesai || 0;
            const statPerluKoreksi = summary.total_perlu_koreksi || 0;
            const statSudahDikoreksi = summary.total_sudah_dikoreksi || 0;
            const statRataRata = summary.rata_rata || 0;

            const scoreColHeader = isPsikologi ? 'Hasil Psikologi' : 'Nilai Akhir (0-100)';

            $c.html(`
                <button class="btn btn-primary btn-sm" style="margin-bottom:16px;" onclick="Exam.navigate('laporan')">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg>
                    Kembali ke Daftar Laporan
                </button>

                <!-- Statistik Ringkasan -->
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:14px; margin-bottom:18px;">
                    <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="font-size:11px; font-weight:600; color:#64748b; text-transform:uppercase;">Total Peserta</div>
                        <div style="font-size:22px; font-weight:800; color:#1e293b; margin-top:2px;">${statTotalPeserta}</div>
                    </div>
                    <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="font-size:11px; font-weight:600; color:#64748b; text-transform:uppercase;">Sudah Selesai</div>
                        <div style="font-size:22px; font-weight:800; color:#2563eb; margin-top:2px;">${statTotalSelesai}</div>
                    </div>
                    ${hasUraian ? `
                    <div style="background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:14px 18px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="font-size:11px; font-weight:700; color:#92400e; text-transform:uppercase; display:flex; align-items:center; gap:4px;">
                            ⚠ Perlu Koreksi Uraian
                        </div>
                        <div style="font-size:22px; font-weight:800; color:#b45309; margin-top:2px;">${statPerluKoreksi} <span style="font-size:12px; font-weight:normal; color:#92400e;">siswa</span></div>
                    </div>
                    <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:14px 18px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="font-size:11px; font-weight:700; color:#166534; text-transform:uppercase;">✓ Sudah Dikoreksi</div>
                        <div style="font-size:22px; font-weight:800; color:#15803d; margin-top:2px;">${statSudahDikoreksi} <span style="font-size:12px; font-weight:normal; color:#166534;">siswa</span></div>
                    </div>
                    ` : ''}
                    <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:14px 18px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="font-size:11px; font-weight:600; color:#64748b; text-transform:uppercase;">Rata-rata Nilai</div>
                        <div style="font-size:22px; font-weight:800; color:#0f172a; margin-top:2px;">${statRataRata}</div>
                    </div>
                </div>

                <div class="ex-card ex-slide-up">
                    <div class="ex-card-header" style="flex-wrap:wrap; gap:16px;">
                        <div>
                            <h3 style="margin:0 0 4px 0;">Hasil: ${this.esc(displayJudul)}</h3>
                            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                <span style="font-size:13px;color:var(--text-secondary);">${isPsikologi ? 'Tipe: Tes Psikologi' : 'Tipe: Tes Penilaian'}</span>
                                ${hasUraian ? `<span class="ex-badge ex-badge-purple" style="font-size:11px;">Terdapat Soal Uraian (${summary.count_uraian})</span>` : ''}
                            </div>
                        </div>
                        <div class="ex-toolbar">
                            <button class="btn btn-primary btn-sm" onclick="Exam.koreksiMasal(${ujianId})" style="background:#eab308;color:#854d0e;border:none;">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                                Auto Koreksi / AI Grading
                            </button>
                            <a href="${this.state.apiUrl}laporan.php?action=download_excel&ujian_id=${ujianId}&token=${this.state.token}" target="_blank" class="btn btn-primary btn-sm" style="background:#10b981;border:none;">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                Download Excel (CSV)
                            </a>
                            <a href="${this.state.apiUrl}laporan.php?action=cetak_laporan&ujian_id=${ujianId}&token=${this.state.token}" target="_blank" class="btn btn-primary btn-sm" style="background:#6366f1;border:none;">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                                Cetak / PDF
                            </a>
                        </div>
                    </div>

                    <!-- Filter & Pencarian Bar -->
                    <div style="padding:14px 20px; background:#f8fafc; border-bottom:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <span style="font-size:12px; font-weight:600; color:#64748b;">Filter Status:</span>
                            <div class="ex-filter-tabs" style="display:inline-flex; gap:4px; background:#e2e8f0; padding:2px; border-radius:6px;">
                                <button type="button" class="btn btn-sm btn-filter-tab active" data-filter="semua" style="border:none; padding:4px 10px; font-size:12px; border-radius:4px; background:#ffffff; font-weight:600; color:#1e293b; cursor:pointer;">Semua (${statTotalPeserta})</button>
                                ${hasUraian ? `
                                <button type="button" class="btn btn-sm btn-filter-tab" data-filter="perlu_koreksi" style="border:none; padding:4px 10px; font-size:12px; border-radius:4px; background:transparent; font-weight:600; color:#b45309; cursor:pointer;">⚠ Perlu Koreksi (${statPerluKoreksi})</button>
                                <button type="button" class="btn btn-sm btn-filter-tab" data-filter="sudah_dikoreksi" style="border:none; padding:4px 10px; font-size:12px; border-radius:4px; background:transparent; font-weight:600; color:#15803d; cursor:pointer;">✓ Sudah Dikoreksi (${statSudahDikoreksi})</button>
                                ` : ''}
                                <button type="button" class="btn btn-sm btn-filter-tab" data-filter="belum_selesai" style="border:none; padding:4px 10px; font-size:12px; border-radius:4px; background:transparent; font-weight:600; color:#64748b; cursor:pointer;">Belum Selesai</button>
                            </div>
                        </div>
                        <div style="position:relative; width:240px;">
                            <input type="text" id="laporanSearchInput" placeholder="Cari nama atau NIS siswa..." class="form-input" style="font-size:12px; padding:6px 12px; padding-left:30px; width:100%;">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#94a3b8" stroke-width="2" style="position:absolute; left:10px; top:50%; transform:translateY(-50%); pointer-events:none;"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        </div>
                    </div>

                    <div class="ex-card-body" style="padding:0;">
                        <div class="ex-table-wrapper">
                            <table class="ex-table">
                                <thead>
                                    <tr>
                                        <th style="width:40px">#</th>
                                        <th>Nama & NIS</th>
                                        <th style="width:90px">Kelas</th>
                                        <th style="width:110px">Status Ujian</th>
                                        <th style="width:130px">Status Koreksi</th>
                                        ${hasUraian ? `
                                            <th style="width:75px">Skor PG</th>
                                            <th style="width:85px">Skor Uraian</th>
                                        ` : ''}
                                        <th style="width:120px">${scoreColHeader}</th>
                                        <th style="width:110px">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody id="laporanTableBody"></tbody>
                            </table>
                        </div>
                    </div>
                </div>
            `);

            // Initial render
            renderTable();

            // Bind filter tabs click
            $('.btn-filter-tab').on('click', (e) => {
                const $btn = $(e.currentTarget);
                $('.btn-filter-tab').css({ background: 'transparent', color: '#64748b' });
                $btn.css({ background: '#ffffff', color: '#1e293b' });
                this._currentLaporan.filterStatus = $btn.data('filter');
                renderTable();
            });

            // Bind search input
            $('#laporanSearchInput').on('input', (e) => {
                this._currentLaporan.searchKeyword = $(e.currentTarget).val();
                renderTable();
            });
        });
    },

    showKoreksiModal(sesiId) {
        const loader = EModal.loading('Memuat data jawaban siswa...');
        this.api('koreksi.php?action=get_koreksi_siswa&sesi_id=' + sesiId).then(r => {
            EModal.close(loader);
            if (!r.success) {
                EModal.alert('Gagal', r.message || 'Tidak dapat memuat detail jawaban siswa');
                return;
            }

            const data = r.data || {};
            const sesi = data.sesi || {};
            const summary = data.summary || {};
            const soalUraian = data.soal_uraian || [];
            const soalPg = data.soal_pg || [];
            const isSudah = (sesi.status_koreksi === 'sudah_dikoreksi');

            // Render form HTML
            let uraianHtml = '';
            if (soalUraian.length === 0) {
                uraianHtml = '<div style="text-align:center;padding:30px;color:#64748b;">Tidak ada soal uraian/esai pada ujian ini.</div>';
            } else {
                uraianHtml = soalUraian.map((item, idx) => {
                    const voiceHtml = item.jawaban_voice ? `
                        <div style="background:#fefce8; border:1px solid #fef08a; padding:12px; border-radius:8px; margin:10px 0;">
                            <div style="font-weight:600; font-size:12px; color:#854d0e; margin-bottom:6px; display:flex; align-items:center; gap:6px;">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
                                Rekaman Jawaban Suara Siswa:
                            </div>
                            <audio controls preload="metadata" src="${this.formatAudioUrl(item.jawaban_voice)}" style="width:100%; height:38px;"></audio>
                        </div>` : '';

                    const aiFeedbackHtml = item.ai_feedback ? `
                        <div style="font-size:12px; color:#6b21a8; background:#faf5ff; border:1px solid #e9d5ff; padding:8px 12px; border-radius:6px; margin-bottom:10px;">
                            <strong>💡 Saran AI:</strong> ${this.esc(item.ai_feedback)}
                        </div>` : '';

                    const mediaHtml = item.gambar ? `
                        <div style="margin:8px 0;"><img src="${this.formatImageUrl(item.gambar)}" style="max-width:100%; max-height:220px; border-radius:6px; border:1px solid #e2e8f0;"></div>
                    ` : '';

                    const currentVal = item.skor !== null ? item.skor : '';

                    const tipeLabelText = item.tipe_soal === 'jawaban_suara'
                        ? 'Rekam Suara (Audio)'
                        : ((item.tipe_soal === 'esai' || item.tipe_soal === 'essai') ? 'Esai / Uraian' : 'Jawaban Singkat');
                    const textAnswerBlock = (item.tipe_soal === 'jawaban_suara' && !item.jawaban)
                        ? ''
                        : `
                        <!-- Jawaban Siswa -->
                        <div style="background:#eff6ff; border-left:3px solid #2563eb; padding:12px; border-radius:4px; margin-bottom:12px;">
                            <div style="font-weight:600; color:#1e40af; margin-bottom:4px; font-size:12px;">✏️ Jawaban Teks Siswa:</div>
                            <div style="color:#1e293b; font-size:14px; white-space:pre-wrap; word-break:break-word;">${item.jawaban ? this.esc(item.jawaban) : '<em style="color:#94a3b8;">(Siswa tidak mengisi jawaban teks)</em>'}</div>
                        </div>`;

                    return `
                    <div class="koreksi-item-card" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:18px; margin-bottom:20px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; border-bottom:1px solid #f1f5f9; padding-bottom:8px;">
                            <span style="font-weight:700; font-size:14px; color:#1e293b;">
                                Soal #${item.urutan || (idx+1)} <span class="ex-badge ex-badge-blue" style="font-size:11px; margin-left:6px;">${tipeLabelText}</span>
                            </span>
                            <span style="font-size:12px; font-weight:600; color:#475569; background:#f1f5f9; padding:3px 8px; border-radius:6px;">
                                Bobot Maks: <strong>${item.bobot}</strong>
                            </span>
                        </div>

                        <!-- Pertanyaan -->
                        <div style="font-size:14px; color:#0f172a; margin-bottom:12px; line-height:1.6;">
                            ${item.pertanyaan}
                            ${mediaHtml}
                        </div>

                        <!-- Kunci Jawaban / Panduan Rubrik -->
                        <div style="background:#f8fafc; border-left:3px solid #64748b; padding:10px 12px; border-radius:4px; margin-bottom:12px; font-size:13px;">
                            <div style="font-weight:600; color:#475569; margin-bottom:4px; font-size:12px;">🔑 Kunci / Panduan Penilaian:</div>
                            <div style="color:#334155;">${item.kunci_jawaban ? this.esc(item.kunci_jawaban) : '<em style="color:#94a3b8;">Tidak ada kunci/rubrik khusus</em>'}</div>
                        </div>

                        ${textAnswerBlock}

                        ${voiceHtml}
                        ${aiFeedbackHtml}

                        <!-- Form Input Nilai -->
                        <div class="koreksi-score-wrap" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; margin-top:10px;">
                            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
                                <div style="display:flex; align-items:center; gap:8px;">
                                    <label style="font-weight:700; font-size:13px; color:#1e293b;">Beri Skor:</label>
                                    <input type="number" min="0" max="${item.bobot}" step="any" 
                                           class="form-input koreksi-skor-field" 
                                           data-bobot="${item.bobot}" 
                                           data-jawaban-id="${item.jawaban_id}" 
                                           value="${currentVal}" 
                                           placeholder="0 - ${item.bobot}" 
                                           style="width:90px; font-weight:800; font-size:16px; text-align:center; padding:6px 8px; border:2px solid #cbd5e1; border-radius:6px;">
                                    <span style="font-size:13px; color:#64748b;">/ ${item.bobot}</span>
                                </div>
                                <div style="display:flex; gap:6px;">
                                    <button type="button" class="btn btn-sm btn-ghost btn-preset-score" data-pct="0" style="padding:4px 8px; font-size:11px;">0</button>
                                    <button type="button" class="btn btn-sm btn-ghost btn-preset-score" data-pct="0.5" style="padding:4px 8px; font-size:11px;">50%</button>
                                    <button type="button" class="btn btn-sm btn-ghost btn-preset-score" data-pct="1" style="padding:4px 8px; font-size:11px; background:#e0f2fe; color:#0369a1; font-weight:600;">Penuh</button>
                                </div>
                            </div>
                            <div style="margin-top:8px;">
                                <input type="text" class="form-input koreksi-catatan-field" data-jawaban-id="${item.jawaban_id}" value="${this.esc(item.catatan_guru || '')}" placeholder="Catatan/alasan penilaian guru untuk siswa (opsional)..." style="font-size:12px; padding:6px 10px;">
                            </div>
                        </div>
                    </div>`;
                }).join('');
            }

            // PG items preview collapsible
            let pgListHtml = '';
            if (soalPg.length > 0) {
                pgListHtml = `
                <details style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px 16px; margin-top:20px;">
                    <summary style="font-weight:600; cursor:pointer; color:#475569; font-size:13px;">
                        🔍 Lihat Jawaban Pilihan Ganda / Objektif (${soalPg.length} Soal) — Skor: ${summary.skor_pg}/${summary.max_skor_pg}
                    </summary>
                    <div style="margin-top:12px; font-size:12px;">
                        <table style="width:100%; border-collapse:collapse;">
                            <thead><tr style="border-bottom:1px solid #cbd5e1; text-align:left;"><th style="padding:4px 8px;">No</th><th style="padding:4px 8px;">Pertanyaan</th><th style="padding:4px 8px;">Kunci</th><th style="padding:4px 8px;">Jawaban Siswa</th><th style="padding:4px 8px;">Skor</th></tr></thead>
                            <tbody>
                                ${soalPg.map((p, pidx) => {
                                    const fmtVal = (raw) => {
                                        if (!raw) return '-';
                                        if (p.tipe_soal === 'benar_salah_tabel') {
                                            try {
                                                const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
                                                if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                                                    return Object.keys(obj).map(k => `${k}:${obj[k]}`).join(', ') || '-';
                                                }
                                            } catch(e) {}
                                        }
                                        return String(raw);
                                    };
                                    const plainQ = $('<div>').html(p.pertanyaan || '').text().trim();
                                    return `
                                    <tr style="border-bottom:1px solid #f1f5f9;">
                                        <td style="padding:6px 8px;">${p.urutan || (pidx+1)}</td>
                                        <td style="padding:6px 8px;">${this.esc(plainQ.substring(0, 60))}${plainQ.length > 60 ? '...' : ''}</td>
                                        <td style="padding:6px 8px;"><span class="ex-badge ex-badge-green" style="font-size:10px;">${this.esc(fmtVal(p.kunci_jawaban))}</span></td>
                                        <td style="padding:6px 8px;"><span class="ex-badge ${p.skor > 0 ? 'ex-badge-green' : 'ex-badge-red'}" style="font-size:10px;">${this.esc(fmtVal(p.jawaban))}</span></td>
                                        <td style="padding:6px 8px; font-weight:bold;">${p.skor}/${p.bobot}</td>
                                    </tr>`;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </details>`;
            }

            const statusKoreksiBadge = isSudah 
                ? `<span class="ex-badge ex-badge-green" style="font-size:12px; font-weight:700;">✓ Sudah Dikoreksi ${sesi.nama_korektor ? `(${this.esc(sesi.nama_korektor)})` : ''}</span>`
                : `<span class="ex-badge ex-badge-yellow" style="font-size:12px; font-weight:700; background:#fef3c7; color:#92400e;">⚠ Belum Skoring</span>`;

            const formContent = `
                <!-- Sticky Header Penilaian -->
                <div style="position:sticky; top:-32px; z-index:10; background:#ffffff; border-bottom:2px solid #e2e8f0; padding:12px 16px; margin:-32px -32px 20px -32px; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                    <div>
                        <div style="font-weight:700; font-size:15px; color:#0f172a;">${this.esc(sesi.nama_siswa)} (${this.esc(sesi.nis)})</div>
                        <div style="font-size:12px; color:#64748b;">Kelas: <strong>${this.esc(sesi.kelas)}</strong> | Ujian: <strong>${this.esc(sesi.judul_ujian)}</strong> | Status: ${statusKoreksiBadge}</div>
                    </div>
                    <div style="display:flex; align-items:center; gap:16px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:6px 14px;">
                        <div style="text-align:center;">
                            <div style="font-size:10px; color:#64748b; font-weight:600; text-transform:uppercase;">Skor PG</div>
                            <div style="font-size:14px; font-weight:700; color:#334155;">${summary.skor_pg} / ${summary.max_skor_pg}</div>
                        </div>
                        <div style="width:1px; height:24px; background:#cbd5e1;"></div>
                        <div style="text-align:center;">
                            <div style="font-size:10px; color:#64748b; font-weight:600; text-transform:uppercase;">Skor Uraian</div>
                            <div style="font-size:14px; font-weight:700; color:#2563eb;"><span id="koreksiLiveUraian">${summary.skor_uraian}</span> / ${summary.max_skor_uraian}</div>
                        </div>
                        <div style="width:1px; height:24px; background:#cbd5e1;"></div>
                        <div style="text-align:center;">
                            <div style="font-size:10px; color:#64748b; font-weight:600; text-transform:uppercase;">Nilai Akhir (0-100)</div>
                            <div style="font-size:18px; font-weight:900; color:#16a34a;"><span id="koreksiLiveTotal">${sesi.nilai_akhir !== null ? sesi.nilai_akhir : 0}</span></div>
                            <div style="font-size:10px; color:#64748b;">(${summary.skor_pg || 0} + Uraian) / ${summary.total_bobot || 0} × 100</div>
                        </div>
                    </div>
                </div>

                <div style="margin-bottom:14px; font-size:13px; color:#475569;">
                    Silakan periksa jawaban uraian siswa di bawah ini, dengarkan rekaman suara (jika ada), lalu masukkan skor pada kolom yang disediakan.
                </div>

                ${uraianHtml}
                ${pgListHtml}
            `;

            let modalOverlay = null;
            modalOverlay = EModal.form({
                title: 'Koreksi & Skoring Jawaban Siswa',
                size: 'xl',
                form: formContent,
                confirmText: '💾 Simpan Skoring Siswa',
                cancelText: 'Tutup',
                onOpen: (overlayEl) => {
                    const activeOverlay = overlayEl || modalOverlay || document.querySelector('.emodal-form-overlay:last-of-type');
                    const $overlay = $(activeOverlay);

                    // Live calculation function
                    const recalcScores = () => {
                        let sumUraian = 0;
                        $overlay.find('.koreksi-skor-field').each(function() {
                            const raw = String($(this).val() ?? '').trim().replace(',', '.');
                            const val = parseFloat(raw);
                            if (!isNaN(val)) sumUraian += val;
                        });
                        $overlay.find('#koreksiLiveUraian').text(Number.isInteger(sumUraian) ? sumUraian : sumUraian.toFixed(1));

                        const totalBobot = parseFloat(summary.total_bobot) || 0;
                        const totalRaw = parseFloat(summary.skor_pg || 0) + sumUraian;
                        let finalScore = 0;
                        if (totalBobot > 0) {
                            finalScore = Math.round((totalRaw / totalBobot) * 100);
                        }
                        $overlay.find('#koreksiLiveTotal').text(finalScore);
                    };

                    // Bind input change
                    $overlay.on('input change', '.koreksi-skor-field', function() {
                        const $inp = $(this);
                        const bobot = parseFloat($inp.data('bobot'));
                        const raw = String($inp.val() ?? '').trim().replace(',', '.');
                        let val = parseFloat(raw);
                        if (!isNaN(val)) {
                            if (!isNaN(bobot) && bobot > 0 && val > bobot) {
                                $inp.val(bobot);
                            } else if (val < 0) {
                                $inp.val(0);
                            }
                        }
                        $inp.removeClass('is-invalid').css('border-color', '#cbd5e1');
                        recalcScores();
                    });

                    // Preset buttons
                    $overlay.on('click', '.btn-preset-score', function(e) {
                        e.preventDefault();
                        const pct = parseFloat($(this).data('pct'));
                        const $card = $(this).closest('.koreksi-score-wrap');
                        const $field = $card.find('.koreksi-skor-field');
                        const bobot = parseFloat($field.data('bobot'));
                        const calcVal = Math.round(bobot * pct * 100) / 100;
                        $field.val(calcVal).trigger('input');
                    });

                    // Render KaTeX math
                    if (window.renderMathInElement && $overlay[0]) {
                        try {
                            renderMathInElement($overlay[0], {
                                delimiters: [
                                    {left: "$$", right: "$$", display: true},
                                    {left: "$", right: "$", display: false}
                                ]
                            });
                        } catch(e) {}
                    }
                },
                onConfirm: (overlayEl) => {
                    const activeOverlay = overlayEl || modalOverlay || document.querySelector('.emodal-form-overlay:last-of-type');
                    const $overlay = $(activeOverlay);
                    const $fields = $overlay.find('.koreksi-skor-field');
                    if ($fields.length === 0) {
                        if (activeOverlay) EModal.close(activeOverlay);
                        return false;
                    }
                    const scores = [];
                    let hasEmpty = false;

                    $fields.each(function() {
                        const $inp = $(this);
                        const jId = parseInt($inp.data('jawaban-id'), 10);
                        const rawStr = String($inp.val() ?? '').trim().replace(',', '.');
                        const parsed = parseFloat(rawStr);
                        if (rawStr === '' || isNaN(parsed)) {
                            hasEmpty = true;
                            $inp.focus().css('border-color', '#ef4444');
                            return false;
                        }
                        const bobot = parseFloat($inp.data('bobot'));
                        const scoreVal = (!isNaN(bobot) && bobot > 0) ? Math.max(0, Math.min(bobot, parsed)) : Math.max(0, parsed);
                        const catatanVal = $overlay.find(`.koreksi-catatan-field[data-jawaban-id="${jId}"]`).val() || '';
                        scores.push({
                            jawaban_id: jId,
                            skor: scoreVal,
                            catatan_guru: catatanVal
                        });
                    });

                    if (hasEmpty) {
                        EModal.alert('Nilai Belum Lengkap', 'Mohon isi semua skor untuk seluruh soal uraian sebelum menyimpan.');
                        return false;
                    }

                    const targetUjianId = sesi.ujian_id || this.state.params.id || (this._currentLaporan && this._currentLaporan.ujianId);
                    const targetJudul = this.state.params.judul || (this._currentLaporan && this._currentLaporan.judul) || sesi.judul_ujian || '';
                    const saveLoader = EModal.loading('Menyimpan skor...');
                    this.api('koreksi.php?action=simpan_koreksi_manual', {
                        method: 'POST',
                        data: {
                            sesi_id: sesiId,
                            scores: scores
                        }
                    }).then(res => {
                        EModal.close(saveLoader);
                        if (res && res.success) {
                            if (activeOverlay) EModal.close(activeOverlay);
                            EModal.toast({ type: 'success', title: 'Skoring Berhasil Disimpan', message: `Nilai akhir siswa: ${res.data.nilai_akhir}` });
                            if (targetUjianId) {
                                this.detailLaporan(targetUjianId, targetJudul, { skipNavigate: true });
                            }
                        } else {
                            EModal.alert('Gagal Menyimpan', (res && res.message) ? res.message : 'Terjadi kesalahan server');
                        }
                    }).catch(xhr => {
                        EModal.close(saveLoader);
                        EModal.alert('Gagal Menyimpan', this.extractAjaxError(xhr, 'Gagal menghubungi server'));
                    });

                    return false; // prevent premature close
                }
            });
        });
    },

    koreksiMasal(ujianId) {
        EModal.confirm({
            title: 'Koreksi Massal & AI Grading',
            message: 'Proses ini akan mengkoreksi seluruh jawaban siswa yang telah selesai ujian, termasuk memanggil Google Gemini API untuk jawaban esai/singkat. Lanjutkan?',
            type: 'primary',
            confirmText: 'Ya, Proses Sekarang',
            onConfirm: () => {
                const loader = EModal.loading('Memproses koreksi... Mohon tunggu (bisa memakan waktu)');
                this.api('koreksi.php?action=koreksi_masal', { method: 'POST', data: { ujian_id: ujianId } }).then(r => {
                    EModal.close(loader);
                    if (r.success) {
                        EModal.toast({type:'success', title:'Koreksi Selesai'});
                        this.detailLaporan(ujianId, this.state.params.judul || '');
                    } else {
                        EModal.alert('Gagal', r.message);
                    }
                }).catch(e => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Terjadi kesalahan pada server');
                });
            }
        });
    },

    settingGemini() {
        this.api('koreksi.php?action=get_settings').then(r => {
            const currentKey = (r.data && r.data.gemini_api_key) ? r.data.gemini_api_key : '';
            EModal.form({
                title: 'Pengaturan Google Gemini AI',
                form: `
                    <div style="background:#eff6ff; color:#1e40af; padding:12px; border-radius:8px; font-size:13px; margin-bottom:16px;">
                        API Key diperlukan untuk fitur <strong>AI Grading</strong> yang dapat menilai soal Esai dan Jawaban Singkat secara otomatis. <a href="https://aistudio.google.com/app/apikey" target="_blank" style="color:#2563EB;font-weight:bold;">Dapatkan API Key di sini</a>.
                    </div>
                    <div class="form-group">
                        <label class="form-label">API Key</label>
                        <input type="password" class="form-input" id="fGeminiKey" placeholder="Paste Gemini API Key Anda" value="${currentKey}">
                        <div style="font-size:12px; color:#64748b; margin-top:4px;">Kosongkan jika tidak ingin mengubah.</div>
                    </div>
                `,
                onConfirm: () => {
                    const key = $('#fGeminiKey').val().trim();
                    if(!key) return true; // nothing changed
                    
                    this.api('koreksi.php?action=save_settings', { method:'POST', data: { gemini_api_key: key } }).then(res => {
                        if (res.success) EModal.toast({type:'success', title:'Tersimpan'});
                        else EModal.alert('Gagal', res.message);
                    });
                }
            });
        });
    },

    // ==========================================
    // AKSES MODUL (MANAJEMEN PENGGUNA)
    // ==========================================
    renderAksesModul($c) {
        this._aksesContainer = ($c && $c.length) ? $c : (this._aksesContainer && this._aksesContainer.length ? this._aksesContainer : $('#mainContent'));
        const $target = this._aksesContainer;
        this.api('akses.php?action=list').then(r => {
            if (!r.success) {
                $target.html(`
                    <div class="ex-card">
                        <div class="ex-card-body" style="text-align:center;padding:40px;">
                            <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#ef4444" stroke-width="1.5" style="margin-bottom:12px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                            <h4 style="margin-bottom:8px;color:#991b1b;">Akses Gagal Dimuat</h4>
                            <p style="font-size:13px;color:#64748b;max-width:500px;margin:0 auto 16px;">${this.esc(r.message || 'Gagal memuat akses modul.')}</p>
                            <button class="btn btn-primary btn-sm" onclick="Exam.renderAksesModul()">Coba Lagi</button>
                        </div>
                    </div>
                `);
                return;
            }

            this.state.accessData = r.data || { accesses: [], portal_users: [] };
            const accesses = this.state.accessData.accesses || [];

            const totalAdmin = accesses.filter(a => a.exam_role === 'admin' && parseInt(a.access_status) === 1).length;
            const totalGuru = accesses.filter(a => a.exam_role === 'guru' && parseInt(a.access_status) === 1).length;
            const totalProktor = accesses.filter(a => a.exam_role === 'proktor' && parseInt(a.access_status) === 1).length;

            $target.html(`
                <div class="ex-card ex-slide-up" style="margin-bottom:24px;">
                    <div class="ex-card-header" style="flex-wrap:wrap; gap:16px;">
                        <div>
                            <h3 style="margin:0 0 4px 0; font-size:1.15rem;">Akses Modul E-Examination</h3>
                            <span style="font-size:13px; color:var(--text-secondary);">
                                Kelola hak akses pengguna (Admin, Guru, Proktor). Akun diambil langsung dari E-Portal Admin.
                            </span>
                        </div>
                        <div class="ex-toolbar">
                            <button class="btn btn-primary btn-sm" onclick="Exam.openAccessForm()">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Tambah Akses Pengguna
                            </button>
                        </div>
                    </div>
                    <div class="ex-card-body">
                        <!-- Stats Grid -->
                        <div class="ex-stats-grid" style="margin-bottom:20px;">
                            <div class="ex-stat-card" style="padding:14px;">
                                <div class="ex-stat-icon" style="background:#eff6ff; color:#2563EB;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                                </div>
                                <div class="ex-stat-info"><h4>${totalAdmin}</h4><p>Admin Examination</p></div>
                            </div>
                            <div class="ex-stat-card" style="padding:14px;">
                                <div class="ex-stat-icon" style="background:#fef3c7; color:#d97706;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                                </div>
                                <div class="ex-stat-info"><h4>${totalProktor}</h4><p>Proktor Ujian</p></div>
                            </div>
                            <div class="ex-stat-card" style="padding:14px;">
                                <div class="ex-stat-icon" style="background:#ecfdf5; color:#059669;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                                </div>
                                <div class="ex-stat-info"><h4>${totalGuru}</h4><p>Guru Pengajar</p></div>
                            </div>
                            <div class="ex-stat-card" style="padding:14px;">
                                <div class="ex-stat-icon" style="background:#f1f5f9; color:#475569;">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
                                </div>
                                <div class="ex-stat-info"><h4>${accesses.length}</h4><p>Total Diberi Akses</p></div>
                            </div>
                        </div>

                        <!-- Search Box -->
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:16px; flex-wrap:wrap;">
                            <input type="text" id="accessTableSearch" class="form-input" placeholder="Cari nama, NIK/username, atau tugas..." style="max-width:340px; font-size:13px;">
                            <div style="font-size:13px; color:var(--text-secondary);">
                                Menampilkan <strong>${accesses.length}</strong> pengguna
                            </div>
                        </div>

                        <!-- Table -->
                        <div class="ex-table-wrapper" id="accessTableContent">
                            ${this.renderAccessTableRows(accesses)}
                        </div>
                    </div>
                </div>
            `);

            $('#accessTableSearch').on('input', (e) => {
                const q = $(e.currentTarget).val().toLowerCase().trim();
                const filtered = accesses.filter(a => {
                    const str = `${a.nama_lengkap} ${a.username} ${a.nik || ''} ${a.jabatan || ''} ${a.exam_role}`.toLowerCase();
                    return str.includes(q);
                });
                $('#accessTableContent').html(this.renderAccessTableRows(filtered));
            });
        }).catch(err => {
            const msg = (err.responseJSON && err.responseJSON.message) ? err.responseJSON.message : (err.responseText || 'Terjadi kesalahan saat memuat data akses modul.');
            $target.html(`
                <div class="ex-card">
                    <div class="ex-card-body" style="text-align:center;padding:40px;">
                        <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#ef4444" stroke-width="1.5" style="margin-bottom:12px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                        <h4 style="margin-bottom:8px;color:#991b1b;">Terjadi Kesalahan Akses Modul</h4>
                        <p style="font-size:13px;color:#64748b;max-width:500px;margin:0 auto 16px;">${this.esc(msg)}</p>
                        <button class="btn btn-primary btn-sm" onclick="Exam.renderAksesModul()">Coba Lagi</button>
                    </div>
                </div>
            `);
        });
    },

    renderAccessTableRows(accesses) {
        if (!accesses || !accesses.length) {
            return `<div style="text-align:center;padding:40px;color:var(--text-secondary);">
                <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.4;margin-bottom:12px;"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                <p>Belum ada pengguna yang ditugaskan di modul E-Examination.<br>Klik tombol <strong>"Tambah Akses Pengguna"</strong> di atas.</p>
            </div>`;
        }

        const roleBadges = {
            admin: '<span class="badge badge-admin">🛡️ Admin</span>',
            proktor: '<span class="badge badge-proktor">⏱️ Proktor</span>',
            guru: '<span class="badge badge-guru">📖 Guru</span>'
        };

        const rows = accesses.map((a, i) => {
            const isSuperadmin = (a.portal_role === 'superadmin');
            const isActive = parseInt(a.access_status) === 1;
            const statusBadge = isActive 
                ? '<span class="badge badge-active">Aktif</span>' 
                : '<span class="badge badge-locked">Nonaktif</span>';

            return `
                <tr>
                    <td style="width:40px; text-align:center;">${i+1}</td>
                    <td>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <div class="ex-user-avatar-sm">${this.getInitials(a.nama_lengkap)}</div>
                            <div>
                                <div style="font-weight:600; color:#0f172a;">${this.esc(a.nama_lengkap)} ${isSuperadmin ? '<span style="font-size:11px;color:#2563eb;font-weight:700;">(Superadmin)</span>' : ''}</div>
                                <div style="font-size:12px; color:var(--text-secondary);">Username: <code style="font-family:monospace;background:#f1f5f9;padding:1px 4px;border-radius:4px;">${this.esc(a.username)}</code> ${a.nik ? `• NIK: ${this.esc(a.nik)}` : ''}</div>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div style="font-size:13px; color:#334155;">${this.esc(a.jabatan || a.tupoksi || 'Pegawai / Guru')}</div>
                        <div style="font-size:11px; color:#64748b;">Role Portal: ${this.esc(a.portal_role || 'user')}</div>
                    </td>
                    <td>${roleBadges[a.exam_role] || a.exam_role}</td>
                    <td>${statusBadge}</td>
                    <td>
                        <div class="ex-actions">
                            <button type="button" class="ex-btn-icon" title="Edit Akses" onclick="Exam.openAccessForm(${a.user_id})">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                            </button>
                            ${!isSuperadmin ? `
                            <button type="button" class="ex-btn-icon danger" title="Cabut Akses" onclick="Exam.deleteAccess(${a.user_id})" style="background:#fef2f2;color:#dc2626;">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                            </button>` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        return `
            <table class="ex-table">
                <thead>
                    <tr>
                        <th style="width:40px;text-align:center;">#</th>
                        <th>Nama Pengguna</th>
                        <th>Jabatan E-Portal</th>
                        <th>Peran di CBT</th>
                        <th>Status</th>
                        <th style="width:100px;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `;
    },

    openAccessForm(userId = null) {
        const accesses = (this.state.accessData && this.state.accessData.accesses) ? this.state.accessData.accesses : [];
        const portalUsers = (this.state.accessData && this.state.accessData.portal_users) ? this.state.accessData.portal_users : [];
        
        let existing = null;
        if (userId) {
            existing = accesses.find(a => parseInt(a.user_id) === parseInt(userId));
        }

        const selectedRole = existing ? existing.exam_role : 'guru';
        const selectedStatus = existing ? parseInt(existing.access_status) : 1;

        let userPreviewHtml = '';
        if (existing) {
            userPreviewHtml = `
                <div style="display:flex;align-items:center;gap:12px;background:#f8fafc;padding:12px 16px;border-radius:10px;border:1px solid #e2e8f0;">
                    <div class="ex-user-avatar-sm" style="width:40px;height:40px;font-size:0.9rem;">${this.getInitials(existing.nama_lengkap)}</div>
                    <div>
                        <div style="font-weight:700;color:#0f172a;">${this.esc(existing.nama_lengkap)}</div>
                        <div style="font-size:12px;color:#64748b;">Username: ${this.esc(existing.username)} • ${this.esc(existing.jabatan || 'Guru')}</div>
                    </div>
                </div>
            `;
        }

        EModal.form({
            title: existing ? 'Edit Akses Pengguna CBT' : 'Tambah Akses Pengguna Baru',
            form: `
                <input type="hidden" id="fAccessUserId" value="${userId || ''}">
                <input type="hidden" id="fAccessRole" value="${selectedRole}">

                ${!existing ? `
                <div class="form-group" style="position:relative;">
                    <label class="form-label" style="font-weight:600;">Cari Nama Pengguna (E-Portal Admin)</label>
                    <div class="ex-user-select-container">
                        <input type="text" id="fUserSearchInput" class="ex-user-search-input" placeholder="🔍 Ketik nama, username, atau NIK guru/pegawai..." autocomplete="off">
                        <div id="fUserDropdownList" class="ex-user-dropdown-list"></div>
                    </div>
                    <div id="fSelectedUserBox" style="margin-top:10px;"></div>
                </div>
                ` : `
                <div class="form-group">
                    <label class="form-label" style="font-weight:600;">Pengguna Terpilih</label>
                    ${userPreviewHtml}
                </div>
                `}

                <div class="form-group" style="margin-top:20px;">
                    <label class="form-label" style="font-weight:600;">Pilih Tugas / Peran di E-Examination</label>
                    <div class="ex-role-grid">
                        <div class="ex-role-card ${selectedRole === 'admin' ? 'active' : ''}" data-role="admin">
                            <div class="ex-role-card-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                            </div>
                            <div class="ex-role-card-title">Admin</div>
                            <div class="ex-role-card-desc">Akses penuh ke seluruh bank soal, jadwal ujian, proktor, hasil nilai, dan akses modul.</div>
                        </div>
                        <div class="ex-role-card ${selectedRole === 'guru' ? 'active' : ''}" data-role="guru">
                            <div class="ex-role-card-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
                            </div>
                            <div class="ex-role-card-title">Guru</div>
                            <div class="ex-role-card-desc">Membuat bank soal, kelola ujian miliknya, lihat hasil ujian siswa, dan koreksi nilai.</div>
                        </div>
                        <div class="ex-role-card ${selectedRole === 'proktor' ? 'active' : ''}" data-role="proktor">
                            <div class="ex-role-card-icon">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>
                            </div>
                            <div class="ex-role-card-title">Proktor</div>
                            <div class="ex-role-card-desc">Live monitoring pengerjaan, reset login siswa keluar/terkunci, dan generate link ujian.</div>
                        </div>
                    </div>
                </div>

                <div class="form-group" style="margin-top:16px;">
                    <label class="form-label" style="font-weight:600;">Status Akses</label>
                    <select class="form-select" id="fAccessStatus">
                        <option value="1" ${selectedStatus === 1 ? 'selected' : ''}>Aktif (Dapat Mengakses)</option>
                        <option value="0" ${selectedStatus === 0 ? 'selected' : ''}>Nonaktif (Diblokir)</option>
                    </select>
                </div>
            `,
            onOpen: () => {
                // Role card selector
                $('.ex-role-card').on('click', function() {
                    $('.ex-role-card').removeClass('active');
                    $(this).addClass('active');
                    $('#fAccessRole').val($(this).data('role'));
                });

                if (!existing) {
                    const $input = $('#fUserSearchInput');
                    const $list = $('#fUserDropdownList');
                    const $selectedBox = $('#fSelectedUserBox');

                    const renderDropdown = (query = '') => {
                        const q = query.toLowerCase().trim();
                        const matches = portalUsers.filter(u => {
                            const str = `${u.nama_lengkap} ${u.username} ${u.nik || ''} ${u.jabatan || ''}`.toLowerCase();
                            return !q || str.includes(q);
                        }).slice(0, 15);

                        if (!matches.length) {
                            $list.html('<div style="padding:12px;text-align:center;color:#64748b;font-size:13px;">Tidak ada pengguna yang cocok</div>').show();
                            return;
                        }

                        const items = matches.map(u => `
                            <div class="ex-user-dropdown-item" data-id="${u.id}" data-nama="${Exam.esc(u.nama_lengkap)}" data-user="${Exam.esc(u.username)}" data-jabatan="${Exam.esc(u.jabatan || u.tupoksi || '')}">
                                <div class="ex-user-avatar-sm">${Exam.getInitials(u.nama_lengkap)}</div>
                                <div style="flex:1;">
                                    <div style="font-weight:600;font-size:13px;color:#0f172a;">${Exam.esc(u.nama_lengkap)}</div>
                                    <div style="font-size:11px;color:#64748b;">${Exam.esc(u.username)} ${u.jabatan ? `• ${Exam.esc(u.jabatan)}` : ''}</div>
                                </div>
                                ${u.current_exam_role ? `<span class="badge badge-${u.current_exam_role}" style="font-size:10px;">${u.current_exam_role.toUpperCase()}</span>` : ''}
                            </div>
                        `).join('');

                        $list.html(items).show();
                    };

                    $input.on('focus input', () => renderDropdown($input.val()));

                    $(document).on('click.userSelect', (e) => {
                        if (!$(e.target).closest('.ex-user-select-container').length) {
                            $list.hide();
                        }
                    });

                    $list.on('click', '.ex-user-dropdown-item', function() {
                        const uid = $(this).data('id');
                        const nama = $(this).data('nama');
                        const username = $(this).data('user');
                        const jabatan = $(this).data('jabatan');

                        $('#fAccessUserId').val(uid);
                        $input.val(nama);
                        $list.hide();

                        $selectedBox.html(`
                            <div style="display:flex;align-items:center;gap:12px;background:#eff6ff;padding:10px 14px;border-radius:8px;border:1px solid #bfdbfe;">
                                <div class="ex-user-avatar-sm" style="background:#2563eb;color:white;">${Exam.getInitials(nama)}</div>
                                <div style="flex:1;">
                                    <div style="font-weight:700;color:#1e40af;font-size:13px;">${nama}</div>
                                    <div style="font-size:12px;color:#3b82f6;">Username: ${username} • ${jabatan || 'Guru/Pegawai'}</div>
                                </div>
                                <span style="font-size:11px;background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:6px;font-weight:700;">Terpilih</span>
                            </div>
                        `);
                    });
                }
            },
            onClose: () => {
                $(document).off('click.userSelect');
            },
            onConfirm: () => {
                const userId = $('#fAccessUserId').val();
                const role = $('#fAccessRole').val();
                const status = $('#fAccessStatus').val();

                if (!userId || parseInt(userId) <= 0) {
                    EModal.toast({ type: 'error', title: 'Pilih pengguna terlebih dahulu' });
                    return false;
                }

                const loader = EModal.loading('Menyimpan hak akses...');
                this.api('akses.php?action=save', {
                    method: 'POST',
                    data: { user_id: userId, role: role, status: status }
                }).then(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.toast({ type: 'success', title: res.message || 'Akses berhasil disimpan' });
                        this.renderAksesModul();
                    } else {
                        EModal.alert('Gagal', res.message);
                    }
                }).catch(err => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Gagal menghubungi server');
                });
            }
        });
    },

    deleteAccess(userId, userName) {
        if (!userName && this.state.accessData && Array.isArray(this.state.accessData.accesses)) {
            const found = this.state.accessData.accesses.find(a => parseInt(a.user_id) === parseInt(userId));
            userName = found ? found.nama_lengkap : `User #${userId}`;
        }
        EModal.confirm({
            title: 'Cabut Akses Modul',
            message: `Apakah Anda yakin ingin mencabut hak akses E-Examination untuk <strong>${this.esc(userName || '')}</strong>?`,
            type: 'danger',
            confirmText: 'Ya, Cabut Akses',
            onConfirm: () => {
                const loader = EModal.loading('Mencabut akses...');
                this.api('akses.php?action=delete', {
                    method: 'POST',
                    data: { user_id: userId }
                }).then(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.toast({ type: 'success', title: 'Akses berhasil dicabut' });
                        this.renderAksesModul();
                    } else {
                        EModal.alert('Gagal', res.message);
                    }
                }).catch(() => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Gagal memproses permintaan');
                });
            }
        });
    },

    // ==========================================
    // PROKTOR & LIVE MONITORING
    // ==========================================
    renderProktor($c) {
        $c.html(`
            <div class="ex-card ex-slide-up" style="margin-bottom:24px;">
                <div class="ex-card-header" style="flex-wrap:wrap; gap:16px;">
                    <div>
                        <div style="display:flex;align-items:center;gap:8px;">
                            <span class="ex-live-dot"></span>
                            <h3 style="margin:0; font-size:1.15rem;">Proktor & Live Monitoring CBT</h3>
                        </div>
                        <span style="font-size:13px; color:var(--text-secondary); margin-top:4px; display:block;">
                            Pantau pengerjaan siswa secara real-time, reset login siswa terkunci, dan generate link ujian.
                        </span>
                    </div>
                    <div class="ex-toolbar" style="display:flex;gap:8px;flex-wrap:wrap;">
                        <button class="btn btn-primary btn-sm" onclick="Exam.proktorGenerateLink()" style="background:#2563EB;">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                            Generate Link Ujian
                        </button>
                        <button class="btn btn-outline btn-sm" onclick="Exam.proktorResetAllLocked()" style="color:#b91c1c;border-color:#fca5a5;">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                            Reset Semua Terkunci
                        </button>
                        <button class="btn btn-outline btn-sm" onclick="Exam.loadProktorData()" title="Segarkan Data Sekarang">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
                            Refresh
                        </button>
                    </div>
                </div>

                <div class="ex-card-body">
                    <!-- Real-time Stat Counters -->
                    <div class="ex-stats-grid" style="margin-bottom:20px;">
                        <div class="ex-stat-card" style="padding:14px;border-left:4px solid #2563EB;">
                            <div class="ex-stat-icon" style="background:#eff6ff; color:#2563EB;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                            </div>
                            <div class="ex-stat-info"><h4 id="statMengerjakan">0</h4><p>Sedang Mengerjakan</p></div>
                        </div>
                        <div class="ex-stat-card" style="padding:14px;border-left:4px solid #10B981;">
                            <div class="ex-stat-icon" style="background:#ecfdf5; color:#10B981;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            </div>
                            <div class="ex-stat-info"><h4 id="statLogin">0</h4><p>Sedang Login</p></div>
                        </div>
                        <div class="ex-stat-card" style="padding:14px;border-left:4px solid #EF4444;">
                            <div class="ex-stat-icon" style="background:#fef2f2; color:#EF4444;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            </div>
                            <div class="ex-stat-info"><h4 id="statTerkunci" style="color:#b91c1c;">0</h4><p>Terkunci (Butuh Reset)</p></div>
                        </div>
                        <div class="ex-stat-card" style="padding:14px;border-left:4px solid #dc2626;">
                            <div class="ex-stat-icon" style="background:#fef2f2; color:#dc2626;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                            </div>
                            <div class="ex-stat-info"><h4 id="statTerminated" style="color:#dc2626;">0</h4><p>Dihentikan (Pelanggaran)</p></div>
                        </div>
                        <div class="ex-stat-card" style="padding:14px;border-left:4px solid #8B5CF6;">
                            <div class="ex-stat-icon" style="background:#f5f3ff; color:#8B5CF6;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                            </div>
                            <div class="ex-stat-info"><h4 id="statServerTime" style="font-size:1.05rem;">--:--:--</h4><p>Waktu Server</p></div>
                        </div>
                    </div>

                    <!-- Filter Toolbar -->
                    <div style="display:flex; gap:12px; margin-bottom:20px; flex-wrap:wrap;">
                        <div style="flex:1; min-width:200px;">
                            <select id="proktorFilterUjian" class="form-select" style="font-size:13px;">
                                <option value="0">-- Semua Ujian Aktif --</option>
                            </select>
                        </div>
                        <div style="min-width:160px;">
                            <select id="proktorFilterKelas" class="form-select" style="font-size:13px;">
                                <option value="">-- Semua Kelas --</option>
                            </select>
                        </div>
                        <div style="flex:1; min-width:200px;">
                            <input type="text" id="proktorFilterSearch" class="form-input" placeholder="🔍 Cari nama siswa atau NIS..." style="font-size:13px;">
                        </div>
                        <div style="display:flex; gap:8px;">
                            <button class="btn btn-outline" onclick="Exam.proktorResetAllLogin()" style="font-size:13px;white-space:nowrap;padding:8px 12px;color:#0369a1;border-color:#0369a1;" title="Reset semua akun siswa (aktif maupun terkunci) agar bisa login ulang">
                                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:4px;"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                                Reset Login (Semua)
                            </button>
                        </div>
                    </div>

                    <!-- Tabs Navigation -->
                    <div class="ex-tabs">
                        <button class="ex-tab-btn active" data-tab="tab-mengerjakan">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                            Sedang Mengerjakan
                            <span class="ex-tab-badge" id="tabBadgeMengerjakan">0</span>
                        </button>
                        <button class="ex-tab-btn" data-tab="tab-terkunci">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            Siswa Terkunci
                            <span class="ex-tab-badge" id="tabBadgeTerkunci" style="background:#fee2e2;color:#b91c1c;">0</span>
                        </button>
                        <button class="ex-tab-btn" data-tab="tab-terminated">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                            Dihentikan
                            <span class="ex-tab-badge" id="tabBadgeTerminated" style="background:#fee2e2;color:#dc2626;">0</span>
                        </button>
                        <button class="ex-tab-btn" data-tab="tab-login">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                            Status Login Siswa
                            <span class="ex-tab-badge" id="tabBadgeLogin">0</span>
                        </button>
                    </div>

                    <!-- Tab Contents -->
                    <div id="tab-mengerjakan" class="ex-tab-content" style="display:block;">
                        <div class="ex-table-wrapper" id="tableMengerjakanContainer"><div class="loading-spinner"></div></div>
                    </div>
                    <div id="tab-terkunci" class="ex-tab-content" style="display:none;">
                        <div class="ex-table-wrapper" id="tableTerkunciContainer"><div class="loading-spinner"></div></div>
                    </div>
                    <div id="tab-terminated" class="ex-tab-content" style="display:none;">
                        <div class="ex-table-wrapper" id="tableTerminatedContainer"><div class="loading-spinner"></div></div>
                    </div>
                    <div id="tab-login" class="ex-tab-content" style="display:none;">
                        <div class="ex-table-wrapper" id="tableLoginContainer"><div class="loading-spinner"></div></div>
                    </div>
                </div>
            </div>
        `);

        // Tab Switching
        $('.ex-tab-btn').on('click', function() {
            $('.ex-tab-btn').removeClass('active');
            $(this).addClass('active');
            $('.ex-tab-content').hide();
            $('#' + $(this).data('tab')).fadeIn(150);
        });

        // Filter events
        $('#proktorFilterUjian, #proktorFilterKelas').on('change', () => this.loadProktorData());
        $('#proktorFilterSearch').on('input', () => this.loadProktorData());

        this.loadProktorData(true);

        // Start auto refresh every 8 seconds while on proktor view
        this._proktorInterval = setInterval(() => {
            if (this.state.currentRoute === 'proktor') {
                this.loadProktorData(false);
            }
        }, 8000);
    },

    loadProktorData(initFilters = false) {
        const ujianId = $('#proktorFilterUjian').val() || 0;
        const kelas = $('#proktorFilterKelas').val() || '';
        const search = $('#proktorFilterSearch').val() || '';

        this.api(`proktor.php?action=monitoring&ujian_id=${ujianId}&kelas=${encodeURIComponent(kelas)}&search=${encodeURIComponent(search)}`).then(r => {
            if (!r.success) return;
            const d = r.data;

            // Populate filters on first load
            if (initFilters) {
                if (d.active_exams && d.active_exams.length) {
                    const examOpts = d.active_exams.map(e => `<option value="${e.id}">${this.esc(e.judul)} (Token: ${this.esc(e.token || '-')})</option>`).join('');
                    $('#proktorFilterUjian').append(examOpts);
                }
                if (d.classes && d.classes.length) {
                    const classOpts = d.classes.map(k => `<option value="${this.esc(k.kelas)}">${this.esc(k.kelas)}</option>`).join('');
                    $('#proktorFilterKelas').append(classOpts);
                }
            }

            // Update stats
            $('#statMengerjakan').text(d.stats.total_mengerjakan || 0);
            $('#statLogin').text(d.stats.total_login || 0);
            $('#statTerkunci').text(d.stats.total_terkunci || 0);
            $('#statTerminated').text(d.stats.total_terminated || 0);
            if (d.server_time) $('#statServerTime').text(d.server_time.split(' ')[1] || d.server_time);

            $('#tabBadgeMengerjakan').text(d.mengerjakan.length);
            $('#tabBadgeLogin').text(d.login.length);
            $('#tabBadgeTerkunci').text(d.terkunci.length);
            $('#tabBadgeTerminated').text((d.terminated && d.terminated.length) || 0);

            // 1. Render Table Mengerjakan
            this.renderTableMengerjakan(d.mengerjakan);

            // 2. Render Table Terkunci
            this.renderTableTerkunci(d.terkunci);
            
            // 3. Render Table Terminated
            this.renderTableTerminated(d.terminated);

            // 4. Render Table Login
            this.renderTableLogin(d.login);
        }).catch(() => {});
    },

    renderTableMengerjakan(list) {
        if (!list || !list.length) {
            $('#tableMengerjakanContainer').html(`
                <div style="text-align:center;padding:40px;color:var(--text-secondary);">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.4;margin-bottom:12px;"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                    <p>Tidak ada siswa yang sedang mengerjakan ujian saat ini.</p>
                </div>
            `);
            return;
        }

        const rows = list.map((m, i) => {
            const total = parseInt(m.total_soal) || 1;
            const answered = parseInt(m.total_terjawab) || 0;
            const pct = Math.round((answered / total) * 100);
            const isLocked = parseInt(m.is_locked) === 1;

            let remainingTimeHtml = `<span style="font-family:monospace;font-weight:700;color:#1e40af;">${m.sisa_menit}m</span>`;
            if (m.sisa_menit <= 5) {
                remainingTimeHtml = `<span style="font-family:monospace;font-weight:700;color:#dc2626;background:#fee2e2;padding:2px 6px;border-radius:4px;">⏱️ ${m.sisa_menit}m</span>`;
            }

            return `
                <tr>
                    <td style="width:40px;text-align:center;">${i+1}</td>
                    <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                            <div class="ex-user-avatar-sm">${this.getInitials(m.nama_siswa)}</div>
                            <div>
                                <div style="font-weight:600;color:#0f172a;">${this.esc(m.nama_siswa)}</div>
                                <div style="font-size:12px;color:var(--text-secondary);"><code style="font-family:monospace;background:#f1f5f9;padding:1px 4px;border-radius:4px;">${this.esc(m.nis)}</code> • Kelas ${this.esc(m.kelas)}</div>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div style="font-weight:600;font-size:13px;">${this.esc(m.nama_ujian)}</div>
                        <div style="font-size:11px;color:#64748b;">Token: <strong style="color:#2563eb;">${this.esc(m.token_ujian || '-')}</strong></div>
                    </td>
                    <td>${remainingTimeHtml}</td>
                    <td style="min-width:140px;">
                        <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:600;color:#475569;margin-bottom:2px;">
                            <span>${answered} / ${total} Soal</span>
                            <span>${pct}%</span>
                        </div>
                        <div class="ex-progress-bar">
                            <div class="ex-progress-fill" style="width:${pct}%;"></div>
                        </div>
                    </td>
                    <td>
                        ${parseInt(m.pelanggaran) > 0 
                            ? `<span class="badge badge-locked" style="font-weight:700;">⚠ ${m.pelanggaran} Pelanggaran</span>` 
                            : '<span class="badge" style="background:#f1f5f9;color:#64748b;">0</span>'}
                    </td>
                    <td>
                        ${isLocked 
                            ? '<span class="badge badge-locked">🔒 Terkunci (Keluar)</span>' 
                            : '<span class="badge badge-active">🟢 Aktif Mengerjakan</span>'}
                    </td>
                    <td>
                        <div class="ex-actions">
                            <button class="ex-action-btn" title="Reset Login Siswa" data-student-name="${this.esc(m.nama_siswa)}" onclick="Exam.proktorResetLogin(${m.student_id}, this.dataset.studentName)" style="color:#2563eb;background:#eff6ff;">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                            </button>
                            <button class="ex-action-btn danger" title="Selesaikan Paksa Sesi Ini" data-student-name="${this.esc(m.nama_siswa)}" onclick="Exam.proktorForceFinish(${m.sesi_id}, this.dataset.studentName)">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/></svg>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        $('#tableMengerjakanContainer').html(`
            <table class="ex-table">
                <thead>
                    <tr>
                        <th style="width:40px;text-align:center;">#</th>
                        <th>Siswa & NIS</th>
                        <th>Ujian</th>
                        <th>Sisa Waktu</th>
                        <th>Progres Jawaban</th>
                        <th>Pelanggaran</th>
                        <th>Status</th>
                        <th style="width:100px;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    renderTableTerkunci(list) {
        if (!list || !list.length) {
            $('#tableTerkunciContainer').html(`
                <div style="text-align:center;padding:40px;color:var(--text-secondary);">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#10b981" stroke-width="1.5" style="opacity:0.6;margin-bottom:12px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    <p style="color:#059669;font-weight:600;">Semua login normal! Tidak ada akun siswa yang sedang terkunci.</p>
                </div>
            `);
            return;
        }

        const rows = list.map((t, i) => `
            <tr style="background:#fff7ed;">
                <td style="width:40px;text-align:center;">${i+1}</td>
                <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                        <div class="ex-user-avatar-sm" style="background:#fee2e2;color:#991b1b;">${this.getInitials(t.nama_siswa)}</div>
                        <div>
                            <div style="font-weight:700;color:#0f172a;">${this.esc(t.nama_siswa)}</div>
                            <div style="font-size:12px;color:var(--text-secondary);"><code style="font-family:monospace;background:#fee2e2;padding:1px 4px;border-radius:4px;color:#991b1b;">${this.esc(t.nis)}</code> • Kelas ${this.esc(t.kelas)}</div>
                        </div>
                    </div>
                </td>
                <td><strong style="color:#334155;">${this.esc(t.nama_ujian || 'Ujian CBT')}</strong></td>
                <td>
                    <div style="color:#991b1b;font-weight:600;font-size:12px;">⚠ ${this.esc(t.lock_reason || 'Keluar dari aplikasi ujian')}</div>
                    <div style="font-size:11px;color:#64748b;">${t.waktu_terkunci ? t.waktu_terkunci : '-'}</div>
                </td>
                <td>
                    <button class="btn btn-primary btn-sm" data-student-name="${this.esc(t.nama_siswa)}" onclick="Exam.proktorResetLogin(${t.student_id}, this.dataset.studentName)" style="background:#2563EB;display:inline-flex;align-items:center;gap:6px;">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                        Reset Login
                    </button>
                </td>
            </tr>
        `).join('');

        $('#tableTerkunciContainer').html(`
            <table class="ex-table">
                <thead>
                    <tr>
                        <th style="width:40px;text-align:center;">#</th>
                        <th>Siswa & NIS</th>
                        <th>Ujian</th>
                        <th>Alasan & Waktu Terkunci</th>
                        <th style="width:140px;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    renderTableTerminated(list) {
        if (!list || !list.length) {
            $('#tableTerminatedContainer').html(`
                <div style="text-align:center;padding:40px;color:var(--text-secondary);">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#64748b" stroke-width="1.5" style="opacity:0.6;margin-bottom:12px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                    <p style="color:#475569;font-weight:600;">Tidak ada ujian siswa yang dihentikan karena pelanggaran.</p>
                </div>
            `);
            return;
        }

        const rows = list.map((t, i) => `
            <tr style="background:#fef2f2;">
                <td style="width:40px;text-align:center;">${i+1}</td>
                <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                        <div class="ex-user-avatar-sm" style="background:#fee2e2;color:#dc2626;">${this.getInitials(t.nama_siswa)}</div>
                        <div>
                            <div style="font-weight:700;color:#0f172a;">${this.esc(t.nama_siswa)}</div>
                            <div style="font-size:12px;color:var(--text-secondary);"><code style="font-family:monospace;background:#fee2e2;padding:1px 4px;border-radius:4px;color:#dc2626;">${this.esc(t.nis)}</code> • Kelas ${this.esc(t.kelas)}</div>
                        </div>
                    </div>
                </td>
                <td><strong style="color:#334155;">${this.esc(t.nama_ujian || 'Ujian CBT')}</strong></td>
                <td>
                    <div style="color:#dc2626;font-weight:600;font-size:12px;">⚠ ${t.pelanggaran} Pelanggaran Anti-Cheat</div>
                    <div style="font-size:11px;color:#64748b;">${t.waktu_selesai ? t.waktu_selesai : '-'}</div>
                </td>
                <td>
                    <button class="btn btn-outline btn-sm" data-student-name="${this.esc(t.nama_siswa)}" onclick="Exam.proktorResetLogin(${t.student_id}, this.dataset.studentName)" style="color:#dc2626; border-color:#fca5a5; display:inline-flex;align-items:center;gap:6px;">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
                        Reset & Buka Akses
                    </button>
                </td>
            </tr>
        `).join('');

        $('#tableTerminatedContainer').html(`
            <table class="ex-table">
                <thead>
                    <tr>
                        <th style="width:40px;text-align:center;">#</th>
                        <th>Siswa & NIS</th>
                        <th>Ujian</th>
                        <th>Pelanggaran & Waktu Dihentikan</th>
                        <th style="width:170px;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    renderTableLogin(list) {
        if (!list || !list.length) {
            $('#tableLoginContainer').html(`
                <div style="text-align:center;padding:40px;color:var(--text-secondary);">
                    <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.4;margin-bottom:12px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    <p>Tidak ada sesi login siswa yang aktif.</p>
                </div>
            `);
            return;
        }

        const rows = list.map((l, i) => {
            const isLocked = parseInt(l.is_locked) === 1;
            return `
                <tr>
                    <td style="width:40px;text-align:center;">${i+1}</td>
                    <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                            <div class="ex-user-avatar-sm">${this.getInitials(l.nama_siswa)}</div>
                            <div>
                                <div style="font-weight:600;color:#0f172a;">${this.esc(l.nama_siswa)}</div>
                                <div style="font-size:12px;color:var(--text-secondary);">${this.esc(l.nis)} • Kelas ${this.esc(l.kelas)}</div>
                            </div>
                        </div>
                    </td>
                    <td><code style="font-family:monospace;font-size:12px;">${this.esc(l.ip_address || '-')}</code></td>
                    <td><span style="font-size:12px;color:#475569;">${l.login_at || '-'}</span></td>
                    <td>
                        ${l.login_status === 'mengerjakan' 
                            ? '<span class="badge badge-active">Sedang Mengerjakan</span>' 
                            : '<span class="badge" style="background:#e0f2fe;color:#0369a1;">Dashboard CBT</span>'}
                    </td>
                    <td>
                        ${isLocked 
                            ? '<span class="badge badge-locked">🔒 Terkunci</span>' 
                            : '<span class="badge badge-active">✓ Normal</span>'}
                    </td>
                    <td>
                        <button class="btn btn-outline btn-sm" data-student-name="${this.esc(l.nama_siswa)}" onclick="Exam.proktorResetLogin(${l.student_id}, this.dataset.studentName)" style="font-size:12px;padding:4px 10px;">
                            Reset Login
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        $('#tableLoginContainer').html(`
            <table class="ex-table">
                <thead>
                    <tr>
                        <th style="width:40px;text-align:center;">#</th>
                        <th>Siswa & NIS</th>
                        <th>IP Address</th>
                        <th>Waktu Login</th>
                        <th>Status CBT</th>
                        <th>Status Lock</th>
                        <th style="width:120px;">Aksi</th>
                    </tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        `);
    },

    proktorResetLogin(studentId, studentName) {
        EModal.confirm({
            title: 'Reset Login Siswa',
            message: `Apakah Anda yakin ingin melakukan <strong>Reset Login</strong> untuk siswa <strong>${this.esc(studentName)}</strong>? Siswa akan dapat login kembali.`,
            type: 'primary',
            confirmText: 'Ya, Reset Login',
            onConfirm: () => {
                const loader = EModal.loading('Mereset status login...');
                this.api('proktor.php?action=reset_login', {
                    method: 'POST',
                    data: { student_id: studentId }
                }).then(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.toast({ type: 'success', title: res.message || 'Login berhasil di-reset' });
                        this.loadProktorData(false);
                    } else {
                        EModal.alert('Gagal', res.message);
                    }
                }).catch(() => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Gagal memproses permintaan');
                });
            }
        });
    },

    proktorResetAllLocked() {
        const ujianId = $('#proktorFilterUjian').val() || 0;
        const kelas = $('#proktorFilterKelas').val() || '';

        EModal.confirm({
            title: 'Reset Semua Akun Terkunci',
            message: `Yakin ingin mereset <strong>SEMUA</strong> akun siswa yang saat ini berstatus terkunci?`,
            type: 'danger',
            confirmText: 'Ya, Reset Semua',
            onConfirm: () => {
                const loader = EModal.loading('Mereset seluruh akun terkunci...');
                this.api('proktor.php?action=reset_all_locked', {
                    method: 'POST',
                    data: { ujian_id: ujianId, kelas: kelas }
                }).then(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.toast({ type: 'success', title: res.message || 'Reset massal selesai' });
                        this.loadProktorData(false);
                    } else {
                        EModal.alert('Gagal', res.message);
                    }
                }).catch(() => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Gagal memproses permintaan');
                });
            }
        });
    },

    proktorForceFinish(sesiId, studentName) {
        EModal.confirm({
            title: 'Selesaikan Paksa Ujian',
            message: `Yakin ingin memaksa selesai sesi ujian untuk <strong>${this.esc(studentName)}</strong>? Jawaban siswa saat ini akan langsung difinalisasi.`,
            type: 'danger',
            confirmText: 'Ya, Selesaikan',
            onConfirm: () => {
                const loader = EModal.loading('Memproses penyelesaian ujian...');
                this.api('proktor.php?action=force_finish', {
                    method: 'POST',
                    data: { sesi_id: sesiId }
                }).then(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.toast({ type: 'success', title: 'Sesi ujian berhasil diselesaikan' });
                        this.loadProktorData(false);
                    } else {
                        EModal.alert('Gagal', res.message);
                    }
                }).catch(() => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Gagal memproses permintaan');
                });
            }
        });
    },

    proktorResetAllLogin() {
        const ujianId = $('#proktorFilterUjian').val() || 0;
        const kelas = $('#proktorFilterKelas').val() || '';

        EModal.confirm({
            title: 'Reset Semua Status Login',
            message: `Yakin ingin mereset <strong>SEMUA</strong> akun siswa yang sedang online maupun terkunci? Mereka akan di-logout dan harus login ulang.`,
            type: 'warning',
            confirmText: 'Ya, Reset Semua',
            onConfirm: () => {
                const loader = EModal.loading('Mereset seluruh status login...');
                this.api('proktor.php?action=reset_all_login', {
                    method: 'POST',
                    data: { ujian_id: ujianId, kelas: kelas }
                }).then(res => {
                    EModal.close(loader);
                    if (res.success) {
                        EModal.toast({ type: 'success', title: res.message || 'Reset massal selesai' });
                        this.loadProktorData(false);
                    } else {
                        EModal.alert('Gagal', res.message);
                    }
                }).catch(() => {
                    EModal.close(loader);
                    EModal.alert('Error', 'Gagal memproses permintaan');
                });
            }
        });
    },

    proktorGenerateLink(ujianId = null) {
        if (!ujianId) {
            ujianId = $('#proktorFilterUjian').val() || 0;
        }

        const loader = EModal.loading('Mengambil link ujian...');
        this.api(`proktor.php?action=generate_link&ujian_id=${ujianId}`).then(r => {
            EModal.close(loader);
            if (!r.success) { EModal.alert('Gagal', r.message); return; }
            const d = r.data;

            EModal.form({
                title: '🔗 Link Pengerjaan Ujian CBT',
                form: `
                    <div class="form-group">
                        <label class="form-label" style="font-weight:600;">Link Login Siswa CBT</label>
                        <div style="display:flex;gap:8px;">
                            <input type="text" class="form-input" id="fDirectLink" value="${d.login_url}" readonly style="font-family:monospace;font-size:13px;background:#f8fafc;">
                            <button type="button" class="btn btn-primary btn-sm" onclick="navigator.clipboard.writeText($('#fDirectLink').val()); EModal.toast({type:'success',title:'Link Disalin!'});" style="white-space:nowrap;">
                                Salin Link
                            </button>
                        </div>
                    </div>

                    ${d.exam_info ? `
                    <div style="background:#eff6ff;padding:14px;border-radius:8px;border:1px solid #bfdbfe;margin-bottom:16px;">
                        <div style="font-weight:700;color:#1e40af;margin-bottom:4px;">${this.esc(d.exam_info.judul)}</div>
                        <div style="display:flex;gap:12px;font-size:13px;color:#3b82f6;">
                            <span>Token: <strong style="font-size:15px;color:#1e40af;letter-spacing:1px;">${this.esc(d.exam_info.token || '-')}</strong></span>
                            <span>Durasi: <strong>${d.exam_info.durasi_menit} Menit</strong></span>
                        </div>
                    </div>
                    ` : ''}

                    <div class="form-group">
                        <label class="form-label" style="font-weight:600;">Teks Siap Bagikan (WhatsApp / Broadcast)</label>
                        <textarea class="form-input" id="fShareText" rows="6" style="font-family:monospace;font-size:12px;resize:vertical;" readonly>${this.esc(d.share_text)}</textarea>
                    </div>
                `,
                confirmText: 'Salin Teks Lengkap',
                onConfirm: () => {
                    const text = $('#fShareText').val();
                    navigator.clipboard.writeText(text);
                    EModal.toast({ type: 'success', title: 'Teks Informasi Berhasil Disalin!' });
                }
            });
        }).catch(() => {
            EModal.close(loader);
            EModal.alert('Error', 'Gagal membuat link ujian');
        });
    },

    // ==========================================
    // UTILITY
    // ==========================================
    esc(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }
};

// Initialize when DOM ready
$(document).ready(() => Exam.init());
