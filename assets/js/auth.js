/**
 * E-Portal Authentication Module
 * Login page rendering and auth logic
 */
const Auth = {
    /**
     * Render Login Page
     */
    renderLogin(container) {
        const schoolName = App.state.school.nama || 'E-Portal Sekolah';
        const schoolIcon = App.state.school.icon ? String(App.state.school.icon).replace(/^[\\\/]+/, '').replace(/\\/g, '/') : '';
        const schoolLogoSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h20"/><path d="M5 20V8.5L12 4l7 4.5V20"/><path d="M9 20v-4h6v4"/><path d="M9 12h1"/><path d="M14 12h1"/></svg>`;

        const logoContent = schoolIcon 
            ? `<img src="${App.baseUrl}${App.escapeHtml(schoolIcon)}" alt="Logo" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='inline-flex';"><span style="display:none;align-items:center;justify-content:center;">${schoolLogoSvg}</span>`
            : schoolLogoSvg;

        container.innerHTML = `
        <div class="login-wrapper">
            <div class="login-bg-shapes">
                <div class="shape shape-1"></div>
                <div class="shape shape-2"></div>
                <div class="shape shape-3"></div>
                <div class="shape shape-4"></div>
                <div class="shape shape-5"></div>
            </div>
            <div class="login-card">
                <div class="login-logo">
                    <div class="logo-icon">${logoContent}</div>
                    <h1>E-Portal</h1>
                    <p class="school-name">${App.escapeHtml(schoolName)}</p>
                </div>
                <form class="login-form" id="loginForm" autocomplete="off">
                    <div class="form-group">
                        <div class="form-input-icon">
                            <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                            </svg>
                            <input type="text" class="form-input" id="loginUsername" placeholder="Username / NIS" required autocomplete="username">
                        </div>
                    </div>
                    <div class="form-group">
                        <div class="form-input-icon">
                            <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                            </svg>
                            <input type="password" class="form-input" id="loginPassword" placeholder="Password / Tgl Lahir" required autocomplete="current-password">
                            <button type="button" class="password-toggle" onclick="Auth.togglePassword()">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" id="eyeIcon">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                                </svg>
                            </button>
                        </div>
                    </div>
                    <button type="submit" class="login-btn" id="loginBtn">
                        <span class="btn-text">Masuk</span>
                    </button>
                </form>
                <div class="login-footer">
                    <p>© ${new Date().getFullYear()} E-Portal. All rights reserved.</p>
                    <span class="version">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
                        v1.0.0
                    </span>
                </div>
            </div>
        </div>`;

        this.bindLoginEvents();
    },

    /**
     * Bind login form events
     */
    bindLoginEvents() {
        $('#loginForm').on('submit', (e) => {
            e.preventDefault();
            this.doLogin();
        });

        // Enter key
        $('#loginPassword').on('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                this.doLogin();
            }
        });

        // Focus first input
        setTimeout(() => $('#loginUsername').focus(), 500);
    },

    /**
     * Perform login
     */
    doLogin() {
        const username = $('#loginUsername').val().trim();
        const password = $('#loginPassword').val();
        const btn = document.getElementById('loginBtn');

        if (!username || !password) {
            EModal.toast({ type: 'warning', title: 'Perhatian', message: 'Username dan password harus diisi.' });
            return;
        }

        // Button loading
        EModal.btnLoading(btn, true);

        const intendedModule = sessionStorage.getItem('eportal_intended_module');

        App.api('api/auth.php?action=login', {
            method: 'POST',
            data: { username, password, intended_module: intendedModule }
        })
        .done((res) => {
            if (res.success) {
                // Penanganan khusus untuk login Siswa (E-Xam Card atau E-Performance)
                if (res.data && res.data.is_student_perf) {
                    sessionStorage.removeItem('eportal_intended_module');
                    sessionStorage.removeItem('eportal_intended_slug');
                    EModal.info({
                        type: 'success',
                        title: 'Login Berhasil',
                        message: 'Anda akan dialihkan ke E-Performance.',
                        buttonText: 'Lanjutkan',
                        onClose: () => {
                            window.location.href = App.baseUrl + res.data.redirect_url;
                        }
                    });
                    return;
                }

                if (res.data && res.data.is_student) {
                    const exams = Array.isArray(res.data.exams) && res.data.exams.length > 0 ? res.data.exams : [res.data];
                    if (exams.length > 1) {
                        const listHtml = exams.map(ex => {
                            const ok = ex.status_ujian === 'OKE';
                            const badge = ok
                                ? '<span style="background:#dcfce7;color:#15803d;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">OKE</span>'
                                : '<span style="background:#fef2f2;color:#b91c1c;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;">DITANGGUHKAN</span>';
                            const btnHtml = ok
                                ? `<a href="${App.baseUrl}${App.escapeHtml(ex.redirect_url)}" style="background:#1565C0;color:#fff;padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;text-decoration:none;white-space:nowrap;">Buka Kartu</a>`
                                : `<span style="font-size:11px;color:#b91c1c;">Hubungi Wali Kelas</span>`;
                            return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:8px;text-align:left;background:#f8fafc;">
                                <div><div style="font-weight:700;color:#0f172a;font-size:13px;">${App.escapeHtml(ex.exam_name || 'Ujian')}</div><div style="margin-top:3px;">${badge}</div></div>
                                ${btnHtml}
                            </div>`;
                        }).join('');
                        EModal.info({
                            type: 'success',
                            title: `Pilih Kartu Ujian (${exams.length} Aktif)`,
                            message: `Halo <b>${App.escapeHtml(res.data.nama)}</b> (Kelas ${App.escapeHtml(res.data.kelas)})<br><br>${listHtml}`,
                            buttonText: 'Tutup',
                            duration: 0
                        });
                        return;
                    }
                    if (res.data.status_ujian === 'OKE') {
                        EModal.info({
                            type: 'success',
                            title: 'Status Kartu Ujian : OKE',
                            message: `Halo <b>${res.data.nama}</b><br>Kelas ${res.data.kelas}<br><br>Silakan klik tombol di bawah ini untuk melihat dan mengunduh kartu ujian`,
                            buttonText: 'OK',
                            duration: 0,
                            onClose: () => {
                                window.location.href = App.baseUrl + res.data.redirect_url;
                            }
                        });
                    } else {
                        EModal.info({
                            type: 'error',
                            title: 'Status Kartu Ujian : DITANGGUHKAN',
                            message: `Halo <b>${res.data.nama}</b><br>Kelas ${res.data.kelas}<br><br>Segera hubungi wali kelas atau waka. Kesiswaan untuk informasi lebih lanjut`,
                            buttonText: 'OK',
                            duration: 0
                        });
                    }
                    return;
                }

                // Normal Login (Admin/Guru)
                App.saveState(res.data.token, res.data.user, res.data.school, res.data.academic_year);
                if (window.EPortalPush) {
                    window.EPortalPush.syncSubscription(true);
                }

                const intendedModule = sessionStorage.getItem('eportal_intended_module');
                const proceedAfterLogin = () => {
                    if (intendedModule) {
                        sessionStorage.removeItem('eportal_intended_module');
                        sessionStorage.removeItem('eportal_intended_slug');
                        const url = App.baseUrl + intendedModule + '?token=' + App.state.token;
                        window.location.href = url; // Redirect langsung ke modul
                    } else {
                        App.navigate('dashboard');
                    }
                };

                if (res.data.user && res.data.user.must_change_password) {
                    this.showForceChangePasswordModal(proceedAfterLogin);
                    return;
                }

                EModal.info({
                    type: 'success',
                    title: 'Login Berhasil!',
                    message: `Selamat datang, ${res.data.user.nama_lengkap}`,
                    buttonText: intendedModule ? 'Buka Modul' : 'Masuk ke Portal',
                    onClose: proceedAfterLogin
                });
            }
        })
        .fail((xhr) => {
            const msg = xhr.responseJSON?.message || 'Terjadi kesalahan. Silakan coba lagi.';
            EModal.info({
                type: 'error',
                title: 'Login Gagal',
                message: msg
            });
        })
        .always(() => {
            EModal.btnLoading(btn, false);
        });
    },

    /**
     * Toggle password visibility
     */
    togglePassword() {
        const input = document.getElementById('loginPassword');
        const icon = document.getElementById('eyeIcon');
        
        if (input.type === 'password') {
            input.type = 'text';
            icon.innerHTML = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';
        } else {
            input.type = 'password';
            icon.innerHTML = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
        }
    },

    /**
     * Non-dismissible modal forcing users to change default/reset password
     */
    showForceChangePasswordModal(onComplete) {
        if (document.getElementById('forceChangePwdOverlay')) return;
        const userName = (App.state.user && App.state.user.nama_lengkap) ? App.escapeHtml(App.state.user.nama_lengkap) : 'Pengguna';

        const overlay = document.createElement('div');
        overlay.id = 'forceChangePwdOverlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:10090;background:rgba(15,23,42,0.72);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:18px;font-family:inherit;';
        overlay.innerHTML = `
            <div style="width:100%;max-width:420px;background:#ffffff;border-radius:18px;box-shadow:0 24px 60px rgba(15,23,42,0.32);overflow:hidden;border:1px solid #e2e8f0;">
                <div style="background:linear-gradient(135deg,#1565C0 0%,#1d4ed8 100%);color:#fff;padding:18px 22px;">
                    <div style="font-size:18px;font-weight:800;margin-bottom:4px;">🔒 Wajib Ganti Password</div>
                    <div style="font-size:12.5px;opacity:0.92;line-height:1.45;">Halo <b>${userName}</b>, demi keamanan akun Anda, silakan ganti password sebelum melanjutkan.</div>
                </div>
                <form id="forceChangePwdForm" style="padding:20px 22px;" autocomplete="off">
                    <div style="margin-bottom:14px;">
                        <label style="display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:6px;">Password Baru</label>
                        <input type="password" id="forceNewPassword" minlength="6" required placeholder="Minimal 6 karakter (selain 1234567)" style="width:100%;padding:11px 13px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:14px;outline:none;box-sizing:border-box;">
                    </div>
                    <div style="margin-bottom:14px;">
                        <label style="display:block;font-size:12.5px;font-weight:700;color:#334155;margin-bottom:6px;">Konfirmasi Password Baru</label>
                        <input type="password" id="forceConfirmPassword" minlength="6" required placeholder="Ulangi password baru" style="width:100%;padding:11px 13px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:14px;outline:none;box-sizing:border-box;">
                    </div>
                    <label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;color:#64748b;cursor:pointer;margin-bottom:14px;">
                        <input type="checkbox" id="forceTogglePwd"> Tampilkan password
                    </label>
                    <div id="forceChangePwdError" style="display:none;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;font-size:12.5px;padding:9px 12px;border-radius:10px;margin-bottom:14px;"></div>
                    <button type="submit" id="forceChangePwdBtn" style="width:100%;border:none;background:#1565C0;color:#fff;font-size:14px;font-weight:700;padding:12px 16px;border-radius:10px;cursor:pointer;">Simpan Password Baru</button>
                    <div style="text-align:center;margin-top:12px;">
                        <button type="button" id="forceChangePwdLogout" style="border:none;background:none;color:#64748b;font-size:12.5px;cursor:pointer;text-decoration:underline;">Keluar dari akun</button>
                    </div>
                </form>
            </div>
        `;
        document.body.appendChild(overlay);

        const toggle = document.getElementById('forceTogglePwd');
        const newInput = document.getElementById('forceNewPassword');
        const confirmInput = document.getElementById('forceConfirmPassword');
        const errBox = document.getElementById('forceChangePwdError');
        const submitBtn = document.getElementById('forceChangePwdBtn');

        toggle.onchange = () => {
            const t = toggle.checked ? 'text' : 'password';
            newInput.type = t;
            confirmInput.type = t;
        };

        const showErr = (msg) => {
            errBox.textContent = msg;
            errBox.style.display = 'block';
        };

        document.getElementById('forceChangePwdLogout').onclick = () => {
            App.api('api/auth.php?action=logout', { method: 'POST', global: false }).always(() => {
                overlay.remove();
                App.clearState();
                App.navigate('login');
            });
        };

        document.getElementById('forceChangePwdForm').onsubmit = (e) => {
            e.preventDefault();
            errBox.style.display = 'none';
            const np = newInput.value;
            const cp = confirmInput.value;
            if (np.length < 6) return showErr('Password baru minimal 6 karakter.');
            if (np === '1234567') return showErr('Password baru tidak boleh menggunakan password default (1234567).');
            if (np !== cp) return showErr('Konfirmasi password baru tidak cocok.');

            submitBtn.disabled = true;
            submitBtn.textContent = 'Menyimpan...';

            App.api('api/auth.php?action=force_change_password', {
                method: 'POST',
                data: { new_password: np, confirm_password: cp },
                global: false
            }).done((res) => {
                if (res.success && res.data && res.data.user) {
                    App.state.user = res.data.user;
                    localStorage.setItem('eportal_user', JSON.stringify(res.data.user));
                    overlay.remove();
                    if (window.EModal) {
                        EModal.toast({ type: 'success', title: 'Berhasil', message: res.message || 'Password berhasil diperbarui.' });
                    }
                    if (typeof onComplete === 'function') onComplete();
                } else {
                    showErr(res.message || 'Gagal memperbarui password.');
                }
            }).fail((xhr) => {
                showErr(xhr.responseJSON?.message || 'Gagal memperbarui password. Silakan coba lagi.');
            }).always(() => {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Simpan Password Baru';
            });
        };

        setTimeout(() => newInput.focus(), 120);
    },

    /**
     * Perform logout
     */
    logout() {
        EModal.confirm({
            title: 'Logout',
            message: 'Apakah Anda yakin ingin keluar?',
            confirmText: 'Ya, Logout',
            cancelText: 'Batal',
            type: 'warning',
            onConfirm: () => {
                const loader = EModal.loading('Logging out...');

                App.api('api/auth.php?action=logout', { method: 'POST' })
                .always(() => {
                    EModal.close(loader);
                    App.clearState();
                    App.navigate('dashboard');
                    EModal.toast({ type: 'success', title: 'Logout Berhasil', message: 'Sampai jumpa kembali!' });
                });
            }
        });
    }
};
