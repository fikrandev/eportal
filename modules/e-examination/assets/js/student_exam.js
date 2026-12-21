/**
 * E-Examination — Student Exam Core Logic
 */

const ExamApp = {
    sessionId: null,
    soalList: [],
    currentIndex: 0,
    remainingSeconds: 0,
    timerInterval: null,
    saveTimer: null,
    isSubmitting: false,
    violations: 0,
    isTabActive: true,
    mediaRecorder: null,
    audioChunks: [],
    recordingSoalId: null,
    _lastViolationReportTime: 0,
    _fsExitTimeout: null,
    _blurTimeout: null,
    _visibilityTimeout: null,
    activeAudioSoalId: null,
    activeAudioLimit: 0,
    isAudioPlaying: false,
    _audioLastValidTime: 0,
    _allowProgrammaticAudioPause: false,
    _allowProgrammaticAudioReset: false,
    _audioInterruptedNotice: false,
    _audioToastLastShown: 0,
    _isRequestingMicPermission: false,
    _micGraceUntil: 0,

    isInMicPermissionGrace() {
        return Boolean(this._isRequestingMicPermission || (this._micGraceUntil && Date.now() < this._micGraceUntil));
    },

    init() {
        if (typeof EXAM_SESSION_ID === 'undefined' || !EXAM_SESSION_ID) {
            window.location.href = 'dashboard.php';
            return;
        }
        this.sessionId = EXAM_SESSION_ID;

        $('<style>').text(`
            .recording-active { background: #dc2626 !important; border-color: #dc2626 !important; color: white !important; }
            .pulse { animation: recordPulse 1s infinite alternate; }
            @keyframes recordPulse { from { opacity: 1; transform: scale(1); } to { opacity: 0.4; transform: scale(1.2); } }
            .exam-audio-nav-locked { opacity: 0.45 !important; pointer-events: none !important; cursor: not-allowed !important; }
            .exam-audio-btn-playing { background: #16a34a !important; cursor: not-allowed !important; box-shadow: 0 0 0 4px rgba(22, 163, 74, 0.2) !important; }
            .audio-wave-pulse { animation: audioWavePulse 1.1s ease-in-out infinite; }
            @keyframes audioWavePulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
        `).appendTo('head');

        this.setupAntiCheat();
        this.fetchSoal();
    },

    setupAntiCheat() {
        // ===== 1. MULTI-TAB PREVENTION via localStorage =====
        const lockKey = `exam_lock_${this.sessionId}`;
        const lockValue = Date.now().toString();
        
        // Check if another tab already has this exam open
        const existingLock = localStorage.getItem(lockKey);
        if (existingLock && (Date.now() - parseInt(existingLock)) < 5000) {
            document.body.innerHTML = `
                <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#0f172a;color:white;text-align:center;font-family:Inter,sans-serif;">
                    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="#ef4444" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                    <h2 style="margin-top:24px;color:#ef4444;">Ujian Sudah Dibuka di Tab Lain</h2>
                    <p style="color:#94a3b8;max-width:400px;">Anda tidak dapat membuka ujian di lebih dari satu tab atau jendela. Tutup halaman ini dan kembali ke tab ujian sebelumnya.</p>
                    <a href="dashboard.php" style="margin-top:24px;padding:12px 24px;background:#2563EB;color:white;border-radius:8px;text-decoration:none;font-weight:600;">Kembali ke Dashboard</a>
                </div>`;
            return false;
        }
        
        // Set lock and refresh it periodically
        localStorage.setItem(lockKey, lockValue);
        this._lockInterval = setInterval(() => {
            localStorage.setItem(lockKey, Date.now().toString());
        }, 2000);
        
        // Listen for lock changes from other tabs
        window.addEventListener('storage', (e) => {
            if (e.key === lockKey && e.newValue !== null && e.newValue !== lockValue) {
                // Another tab took the lock — this shouldn't happen normally
                this.reportCheating('multi_tab');
            }
        });

        // Release lock and send lock signal on page unload if not submitted
        window.addEventListener('beforeunload', () => {
            this.forceStopAllAudio({ countAttempt: false });
            clearInterval(this._lockInterval);
            if (this._heartbeatInterval) clearInterval(this._heartbeatInterval);
            localStorage.removeItem(lockKey);

            if (!this.isSubmitting) {
                const payload = JSON.stringify({ reason: 'Keluar / reload dari halaman ujian' });
                if (navigator.sendBeacon) {
                    const blob = new Blob([payload], { type: 'application/json' });
                    navigator.sendBeacon('../api/pengerjaan.php?action=lock_student', blob);
                }
            }
        });

        // Stop any playing audio immediately when page is hidden / backgrounded (iOS Safari, Android, PWA)
        window.addEventListener('pagehide', () => {
            this.handleAppLeaveAudio();
        });
        document.addEventListener('freeze', () => {
            this.handleAppLeaveAudio();
        });

        // Heartbeat interval (every 10 seconds)
        this._heartbeatInterval = setInterval(() => {
            if (!this.isSubmitting && this.sessionId) {
                $.ajax({
                    url: '../api/pengerjaan.php?action=heartbeat',
                    method: 'POST',
                    data: JSON.stringify({ session_id: this.sessionId, remaining_seconds: this.remainingSeconds }),
                    contentType: 'application/json',
                    success: (r) => {
                        if (r && r.success && r.data) {
                            if (r.data.session_status === 'selesai') {
                                this._examStopped = true;
                                this.forceStopAllAudio({ countAttempt: false });
                                window.location.href = 'dashboard.php';
                                return;
                            }
                            if (r.data.is_locked == 1) {
                                this.forceStopAllAudio({ countAttempt: false });
                                window.location.reload();
                                return;
                            }
                            if (typeof r.data.remaining_seconds === 'number' && Math.abs(this.remainingSeconds - r.data.remaining_seconds) > 5) {
                                this.remainingSeconds = r.data.remaining_seconds;
                            }
                        }
                    }
                });
            }
        }, 10000);

        // ===== 2. FULLSCREEN ENFORCEMENT =====
        const getFullscreenElement = () => {
            return document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement || null;
        };

        const handleFsChange = () => {
            if (!getFullscreenElement()) {
                if (this.isInMicPermissionGrace()) {
                    // Dialog izin mikrofon OS/browser dapat memicu keluar fullscreen sementara — jangan hitung pelanggaran
                    if (this._fsExitTimeout) {
                        clearTimeout(this._fsExitTimeout);
                        this._fsExitTimeout = null;
                    }
                    return;
                }
                if (this._hasEnteredFullscreen) {
                    $('#fullscreenOverlay').css('display', 'flex');
                    // Toleransi jeda 2.5 detik sebelum mencatat pelanggaran
                    if (this._fsExitTimeout) clearTimeout(this._fsExitTimeout);
                    this._fsExitTimeout = setTimeout(() => {
                        if (!getFullscreenElement() && !this._examStopped && !this.isSubmitting && !this.isInMicPermissionGrace()) {
                            this.reportCheating('exit_fullscreen');
                        }
                    }, 2500);
                }
            } else {
                if (this._fsExitTimeout) {
                    clearTimeout(this._fsExitTimeout);
                    this._fsExitTimeout = null;
                }
                this._hasEnteredFullscreen = true;
                $('#fullscreenOverlay').hide();
            }
        };

        ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(evt => {
            document.addEventListener(evt, handleFsChange);
        });

        if (!getFullscreenElement()) {
            $('#fullscreenOverlay').css('display', 'flex');
        }

        $(document).on('click', '#btnEnterFullscreen, #fullscreenOverlay button', () => {
            this.enterFullscreen();
        });

        // Track last interaction to distinguish auto-sleep vs manual tab-switch
        this.lastInteraction = Date.now();
        ['touchstart', 'mousedown', 'keydown', 'scroll', 'wheel'].forEach(evt => {
            document.addEventListener(evt, () => {
                this.lastInteraction = Date.now();
            }, { passive: true });
        });

        // Request WakeLock to prevent auto-sleep
        const requestWakeLock = async () => {
            if ('wakeLock' in navigator) {
                try {
                    this.wakeLock = await navigator.wakeLock.request('screen');
                } catch (err) {}
            }
        };
        requestWakeLock();

        // ===== 3. VISIBILITY CHANGE (Switch tab / buka aplikasi lain) =====
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.isTabActive = false;
                // Jika sedang muncul dialog izin mikrofon browser/OS, abaikan pelanggaran & jangan hentikan proses rekam
                if (this.isInMicPermissionGrace()) {
                    if (this._visibilityTimeout) {
                        clearTimeout(this._visibilityTimeout);
                        this._visibilityTimeout = null;
                    }
                    return;
                }
                // Segera hentikan semua audio agar tidak terus berputar saat buka aplikasi lain / pindah tab
                this.handleAppLeaveAudio();

                // Jika tidak ada interaksi selama > 30 detik, kemungkinan layar redup/auto-sleep (abaikan)
                if (Date.now() - this.lastInteraction >= 30000) {
                    return;
                }
                // Berikan jeda toleransi 2.5 detik agar perpindahan tidak disengaja/notifikasi tidak langsung dihukum
                if (this._visibilityTimeout) clearTimeout(this._visibilityTimeout);
                this._visibilityTimeout = setTimeout(() => {
                    if (document.hidden && !this._examStopped && !this.isSubmitting && !this.isInMicPermissionGrace()) {
                        this.reportCheating('tab_switch');
                    }
                }, 2500);
            } else {
                if (this._visibilityTimeout) {
                    clearTimeout(this._visibilityTimeout);
                    this._visibilityTimeout = null;
                }
                this.isTabActive = true;
                if (this._audioInterruptedNotice) {
                    this._audioInterruptedNotice = false;
                    if (window.EModal && typeof EModal.toast === 'function') {
                        EModal.toast({
                            type: 'warning',
                            title: 'Audio Dihentikan',
                            message: 'Pemutaran audio dihentikan otomatis karena Anda meninggalkan halaman ujian.',
                            duration: 3200
                        });
                    }
                }
                requestWakeLock();
            }
        });

        // ===== 4. WINDOW BLUR (Unfocus / Alt-Tab) =====
        window.addEventListener('blur', () => {
            if (this.isInMicPermissionGrace()) {
                if (this._blurTimeout) {
                    clearTimeout(this._blurTimeout);
                    this._blurTimeout = null;
                }
                return;
            }
            const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
            if (isMobile) return; // Abaikan di perangkat mobile (keyboard popup, status bar, dll)
            if (document.hidden) return; // Jika tab sedang hidden, visibilitychange yang menangani

            // Di desktop, jika siswa membuka aplikasi lain (Alt-Tab / klik jendela lain), segera hentikan audio
            this.handleAppLeaveAudio();

            if (this._blurTimeout) clearTimeout(this._blurTimeout);
            // Berikan jeda toleransi 3 detik untuk klik tak sengaja di luar area browser atau notifikasi
            this._blurTimeout = setTimeout(() => {
                if (!document.hasFocus() && !document.hidden && !this._examStopped && !this.isSubmitting && !this.isInMicPermissionGrace()) {
                    this.reportCheating('window_blur');
                }
            }, 3000);
        });
        window.addEventListener('focus', () => {
            if (this._blurTimeout) {
                clearTimeout(this._blurTimeout);
                this._blurTimeout = null;
            }
            this.isTabActive = true;
        });

        // ===== 5. CONTEXT MENU BLOCK =====
        document.addEventListener('contextmenu', e => e.preventDefault());

        // ===== 6. COPY / PASTE / CUT EVENT BLOCK =====
        ['copy', 'cut', 'paste'].forEach(evt => {
            document.addEventListener(evt, e => {
                // Allow paste only inside answer input fields
                if (evt === 'paste' && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) {
                    return; // let students paste into answer fields
                }
                e.preventDefault();
            });
        });

        // ===== 7. KEYBOARD SHORTCUT BLOCK =====
        document.addEventListener('keydown', e => {
            const key = e.key.toLowerCase();

            // Block: F12, Ctrl+Shift+I/J/C (DevTools), Ctrl+C/V/U/S/P, Alt+Tab, PrintScreen
            if (key === 'f12' || key === 'printscreen' ||
               (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
               (e.ctrlKey && ['c', 'v', 'u', 's', 'p'].includes(key)) ||
               (e.altKey && key === 'tab')) {
                e.preventDefault();
                e.stopPropagation();

                if (key === 'printscreen') {
                    // Blank clipboard to prevent screenshot capture
                    navigator.clipboard.writeText('').catch(() => {});
                    this.reportCheating('screenshot');
                }
                return false;
            }

            // Block: Windows Key, Meta Key
            if (e.metaKey) {
                e.preventDefault();
            }
        });

        // ===== 8. PRINT SCREEN CAPTURE BLOCK =====
        // When PrintScreen is pressed, overwrite clipboard with blank
        document.addEventListener('keyup', e => {
            if (e.key === 'PrintScreen') {
                navigator.clipboard.writeText('').catch(() => {});
                this.reportCheating('screenshot');
            }
        });

        // ===== 9. DEVTOOLS BLOCK =====
        // Shortcut F12, Ctrl+Shift+I/J/C, dan klik kanan Inspect sudah diblokir total di atas.
        // Deteksi outer/inner size dinonaktifkan untuk mencegah false positive pada Windows scaling (125%/150%), browser zoom, dan sidebar Edge/Opera.

        // ===== 10. DRAG PREVENTION =====
        document.addEventListener('dragstart', e => e.preventDefault());

        // ===== 11. PRINT BLOCK =====
        window.addEventListener('beforeprint', e => {
            e.preventDefault();
            this.reportCheating('print_attempt');
        });
    },

    enterFullscreen() {
        if (this._fsExitTimeout) {
            clearTimeout(this._fsExitTimeout);
            this._fsExitTimeout = null;
        }
        this._hasEnteredFullscreen = true;
        $('#fullscreenOverlay').hide();

        const docElm = document.documentElement;
        const req = docElm.requestFullscreen || docElm.webkitRequestFullScreen || docElm.webkitRequestFullscreen || docElm.mozRequestFullScreen || docElm.msRequestFullscreen;
        
        if (req) {
            try {
                const res = req.call(docElm);
                if (res && typeof res.catch === 'function') {
                    res.catch(err => {
                        console.warn('Fullscreen request dismissed or not allowed:', err);
                        $('#fullscreenOverlay').hide();
                    });
                }
            } catch(e) {
                console.warn('Fullscreen exception:', e);
                $('#fullscreenOverlay').hide();
            }
        }
    },

    reportCheating(type) {
        if (this.isSubmitting) return;
        // Don't report if exam is already stopped
        if (this._examStopped) return;
        // Abaikan false-positive dari dialog izin mikrofon browser/OS saat siswa klik Record Voice
        if (this.isInMicPermissionGrace() && ['exit_fullscreen', 'tab_switch', 'window_blur'].includes(type)) {
            return;
        }

        // Rate limit: Debounce pemanggilan pelanggaran di sisi klien minimal 8 detik agar tidak beruntun
        const now = Date.now();
        if (this._lastViolationReportTime && (now - this._lastViolationReportTime) < 8000) {
            console.warn('Violation throttled (client debounce):', type);
            return;
        }
        this._lastViolationReportTime = now;
        
        // Show big red violation overlay immediately
        this.showViolationOverlay(type);

        $.ajax({
            url: '../api/pengerjaan.php?action=report_cheat',
            method: 'POST',
            data: JSON.stringify({ session_id: this.sessionId, type: type }),
            contentType: 'application/json',
            success: (r) => {
                if (r.success) {
                    if (r.data.action === 'already_stopped') {
                        // Session already ended, redirect to dashboard
                        $('#violationOverlay').remove();
                        this._examStopped = true;
                        this.forceStopAllAudio({ countAttempt: false });
                        window.location.href = 'dashboard.php';
                        return;
                    }

                    if (r.data.action === 'ignore') {
                        // Diabaikan oleh server karena dalam jeda toleransi
                        return;
                    }

                    this.violations = r.data.violations;
                    if (r.data.action === 'stop') {
                        // Fatal — exam terminated
                        this._examStopped = true;
                        this.forceStopAllAudio({ countAttempt: false });
                        $('#violationOverlay').remove();
                        EModal.info({
                            title: 'UJIAN DIHENTIKAN',
                            message: `<div style="text-align:center;">
                                <svg viewBox="0 0 24 24" width="64" height="64" fill="none" stroke="#ef4444" stroke-width="2" style="margin:0 auto 16px;">
                                    <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
                                </svg>
                                <p style="font-size:16px;color:#0f172a;font-weight:600;">Ujian Anda dihentikan karena mencapai batas toleransi <strong>${this.violations} kali pelanggaran</strong>.</p>
                                <p style="color:#64748b;">Silakan hubungi proktor/pengawas ujian.</p>
                            </div>`,
                            type: 'error',
                            onClose: () => { window.location.href = 'dashboard.php'; }
                        });
                    } else {
                        // Update the overlay counter
                        this.updateViolationOverlay();
                    }
                }
            }
        });
    },

    showViolationOverlay(type) {
        const typeLabels = {
            'exit_fullscreen': 'Keluar dari mode layar penuh',
            'tab_switch': 'Berpindah tab / aplikasi',
            'window_blur': 'Meninggalkan jendela ujian',
            'multi_tab': 'Membuka ujian di tab lain',
            'screenshot': 'Mencoba mengambil screenshot',
            'devtools': 'Membuka Developer Tools',
            'print_attempt': 'Mencoba mencetak halaman',
            'copy': 'Mencoba menyalin konten'
        };
        const label = typeLabels[type] || type;

        // Remove existing overlay if any
        $('#violationOverlay').remove();

        const overlay = $(`
            <div id="violationOverlay" style="
                position:fixed; top:0; left:0; right:0; bottom:0;
                background:rgba(127,29,29,0.97); color:white;
                display:flex; flex-direction:column; align-items:center; justify-content:center;
                z-index:99999; text-align:center; font-family:Inter,sans-serif;
                animation: violationFadeIn 0.3s ease;
            ">
                <style>
                    @keyframes violationFadeIn { from { opacity:0; transform:scale(1.05); } to { opacity:1; transform:scale(1); } }
                    @keyframes violationPulse { 0%,100% { transform:scale(1); } 50% { transform:scale(1.1); } }
                </style>
                <div style="animation:violationPulse 1s infinite;">
                    <svg viewBox="0 0 24 24" width="80" height="80" fill="none" stroke="#fca5a5" stroke-width="1.5">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                        <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                    </svg>
                </div>
                <h1 style="font-size:28px; margin:24px 0 8px; color:#fca5a5;">⚠ PELANGGARAN TERDETEKSI</h1>
                <p style="font-size:18px; color:#fecaca; margin-bottom:8px; font-weight:600;">${label}</p>
                <p id="violationCounter" style="
                    font-size:15px; color:#fca5a5; margin-bottom:32px;
                    background:rgba(0,0,0,0.3); padding:8px 20px; border-radius:8px;
                ">Pelanggaran ke-${Math.min(this.violations + 1, 5)} dari 5 (maks)</p>
                <button onclick="$('#violationOverlay').fadeOut(300, function(){ $(this).remove(); }); ExamApp.enterFullscreen();" style="
                    background:white; color:#991b1b; border:none; padding:14px 32px;
                    border-radius:10px; font-weight:700; font-size:16px; cursor:pointer;
                    box-shadow:0 4px 14px rgba(0,0,0,0.3);
                ">Kembali ke Ujian</button>
            </div>
        `);

        $('body').append(overlay);
    },

    updateViolationOverlay() {
        $('#violationCounter').text(`Pelanggaran ke-${Math.min(this.violations, 5)} dari 5 (maks)`);
    },

    fetchSoal() {
        $.ajax({
            url: `../api/pengerjaan.php?action=get_soal&session_id=${this.sessionId}`,
            method: 'GET',
            success: (r) => {
                if (r.success) {
                    this.soalList = r.data.soal_list;
                    this.remainingSeconds = r.data.remaining_seconds;
                    this.violations = r.data.violations || 0;
                    $('#uiUjianJudul').text(r.data.ujian_judul);
                    
                    this.startTimer();
                    this.buildNavGrid();
                    
                    $('#uiLoading').hide();
                    $('#uiQuestionContainer, #uiActionBar').show();
                    
                    this.renderSoal(0);
                } else {
                    EModal.alert('Error', r.message, () => window.location.href='dashboard.php');
                }
            },
            error: (xhr) => {
                let msg = 'Gagal memuat soal';
                try { msg = xhr.responseJSON.message || msg; } catch(e){}
                EModal.alert('Error', msg, () => window.location.href='dashboard.php');
            }
        });
    },

    startTimer() {
        if (this.timerInterval) clearInterval(this.timerInterval);
        this.updateTimerUI();
        
        this.timerInterval = setInterval(() => {
            this.remainingSeconds--;
            if (this.remainingSeconds <= 0) {
                clearInterval(this.timerInterval);
                this.remainingSeconds = 0;
                this.updateTimerUI();
                this.autoSubmit();
            } else {
                this.updateTimerUI();
            }
        }, 1000);
    },

    updateTimerUI() {
        let s = this.remainingSeconds;
        let h = Math.floor(s / 3600);
        let m = Math.floor((s % 3600) / 60);
        let sc = s % 60;
        
        let formatted = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sc.toString().padStart(2, '0')}`;
        $('#uiTimer').text(formatted);

        // Warning color if < 5 minutes
        if (s < 300) {
            $('#uiTimer').css({'background': '#b91c1c', 'color': 'white'});
        }
    },

    buildNavGrid() {
        const $grid = $('#uiNavGrid');
        $grid.empty();
        
        this.soalList.forEach((s, i) => {
            let classes = ['nav-btn'];
            if (this.hasQuestionAnswer(s)) classes.push('answered');
            if (s.ragu_ragu) classes.push('doubt');
            
            $grid.append(`<button class="${classes.join(' ')}" id="navBtn_${i}" onclick="ExamApp.renderSoal(${i})">${i + 1}</button>`);
        });
    },

    updateNavGridStatus(index) {
        const s = this.soalList[index];
        const $btn = $(`#navBtn_${index}`);
        
        $btn.removeClass('answered doubt active');
        if (this.hasQuestionAnswer(s)) $btn.addClass('answered');
        if (s.ragu_ragu) $btn.addClass('doubt');
        if (this.currentIndex === index) $btn.addClass('active');
    },

    hasQuestionAnswer(item) {
        if (!item) return false;
        return this.hasAnswer(item.jawaban) || Boolean(item.jawaban_voice && String(item.jawaban_voice).trim() !== '');
    },

    hasAnswer(ans) {
        if (ans === null || ans === undefined || ans === '') return false;
        if (Array.isArray(ans) && ans.length === 0) return false;
        if (typeof ans === 'object' && Object.keys(ans).length === 0) return false;
        if (typeof ans === 'string') {
            try {
                let parsed = JSON.parse(ans);
                if (Array.isArray(parsed) && parsed.length === 0) return false;
                if (parsed && typeof parsed === 'object' && Object.keys(parsed).length === 0) return false;
            } catch(e) {}
        }
        return true;
    },

    renderSoal(index) {
        // Save current answer before switching (handled instantly on input, but good to ensure state)
        if (index < 0 || index >= this.soalList.length) return;

        // Blokir perpindahan halaman/soal selama audio listening masih diputar
        if (this.isAudioLocked() && index !== this.currentIndex) {
            this.notifyAudioLocked();
            return;
        }
        
        // Remove active class from old
        $(`#navBtn_${this.currentIndex}`).removeClass('active');
        
        this.currentIndex = index;
        const currentData = this.soalList[index];
        const s = currentData.soal;

        // Auto-close mobile sidebar if open
        if (typeof closeSidebarMobile === 'function') {
            closeSidebarMobile();
        }

        // Update Nav
        $(`#navBtn_${this.currentIndex}`).addClass('active');
        
        // Header
        $('#uiSoalNo').text(`Soal No. ${currentData.urutan}`);
        
        let tNames = {
            'pilihan_satu': 'Pilihan Ganda',
            'pilihan_banyak': 'Pilihan Ganda Kompleks',
            'benar_salah': 'Benar / Salah',
            'benar_salah_tabel': 'Benar / Salah (Tabel Pernyataan)',
            'menjodohkan': 'Menjodohkan',
            'jawaban_singkat': 'Jawaban Singkat',
            'esai': 'Esai',
            'essai': 'Esai',
            'jawaban_suara': 'Voice Answer'
        };
        $('#uiSoalTipe').text(tNames[s.tipe_soal] || 'Soal');

        // Doubt Button status
        if (currentData.ragu_ragu) {
            $('#btnDoubt').addClass('active');
            $('#cbDoubt').prop('checked', true);
        } else {
            $('#btnDoubt').removeClass('active');
            $('#cbDoubt').prop('checked', false);
        }

        // Action bar buttons
        $('#btnPrev').prop('disabled', index === 0).css('opacity', index === 0 ? '0.5' : '1');
        if (index === this.soalList.length - 1) {
            $('#btnNext').hide();
            $('#btnFinish').show();
        } else {
            $('#btnNext').show().prop('disabled', false).css('opacity', '1');
            $('#btnFinish').hide();
        }
        // Media & Audio Play Limits
        if (!this.audioPlayCount && this.sessionId) {
            try {
                const storedCounts = localStorage.getItem('exam_audio_counts_' + this.sessionId);
                this.audioPlayCount = storedCounts ? JSON.parse(storedCounts) : {};
            } catch (e) {
                this.audioPlayCount = {};
            }
        }
        this.audioPlayCount = this.audioPlayCount || {};
        let mediaHtml = '';
        if (s.gambar) mediaHtml += `<img src="${this.formatImageUrl(s.gambar)}" onerror="this.style.display='none'" style="max-width:100%; border-radius:8px; margin-bottom:12px;">`;
        if (s.audio) {
            const limit = typeof s.audio_play_limit !== 'undefined' ? parseInt(s.audio_play_limit, 10) : 0;
            const playedCount = this.audioPlayCount[s.id] || 0;
            const audioUrl = this.formatAudioUrl(s.audio);
            const mimeType = this.getAudioMimeType(audioUrl);

            if (limit > 0 && playedCount >= limit) {
                mediaHtml += `
                    <div class="exam-audio-player-box" style="background:#fee2e2; border:1.5px solid #fca5a5; color:#991b1b; padding:14px 18px; border-radius:12px; font-weight:600; text-align:center; margin-bottom:16px; display:flex; align-items:center; justify-content:center; gap:10px;">
                        <span style="font-size:22px;">🔇</span>
                        <div>Audio listening telah diputar ${limit}x (Batas maksimal pemutaran telah tercapai).</div>
                    </div>
                `;
            } else {
                const remainingText = limit > 0
                    ? `Sisa pemutaran: <strong id="audio_remaining_${s.id}">${limit - playedCount}</strong> dari ${limit} kali`
                    : `Sisa pemutaran: <strong id="audio_remaining_${s.id}" style="color:#059669;">Bebas (Tanpa batas)</strong>`;

                mediaHtml += `
                    <div class="exam-audio-player-box" id="audio_wrapper_${s.id}" style="margin-bottom:18px; background:linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); padding:14px 16px; border-radius:14px; border:1.5px solid #cbd5e1; box-shadow:0 2px 8px rgba(0,0,0,0.04);">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
                            <div style="display:flex; align-items:center; gap:8px; font-weight:700; color:#1e293b; font-size:14px;">
                                <span style="display:inline-flex; align-items:center; justify-content:center; width:28px; height:28px; background:#e0e7ff; color:#4338ca; border-radius:50%; font-size:14px;">🎧</span>
                                <span>Audio Listening</span>
                            </div>
                            <span style="font-size:12px; background:#ede9fe; color:#6d28d9; padding:4px 10px; border-radius:10px; font-weight:600; border:1px solid #ddd6fe;">
                                ${remainingText}
                            </span>
                        </div>

                        <!-- Custom Player Bar (Tanpa jeda, tanpa percepat/geser durasi, tanpa ulang di tengah putar) -->
                        <div style="display:flex; align-items:center; gap:12px; background:#ffffff; padding:10px 14px; border-radius:10px; border:1px solid #e2e8f0;">
                            <button type="button" id="btn_custom_play_${s.id}" onclick="ExamApp.startAudioPlayback(${s.id})" title="Putar Audio" style="width:44px; height:44px; border-radius:50%; background:#2563eb; color:white; border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0; transition:all 0.15s; box-shadow:0 2px 6px rgba(37,99,235,0.3);">
                                <svg id="icon_play_${s.id}" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                                <svg id="icon_playing_${s.id}" class="audio-wave-pulse" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:none;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
                            </button>

                            <div style="flex:1; display:flex; flex-direction:column; gap:6px; min-width:0;">
                                <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; font-family:monospace; font-weight:600;">
                                    <span id="audio_time_curr_${s.id}">00:00</span>
                                    <span id="audio_time_dur_${s.id}">--:--</span>
                                </div>
                                <div class="exam-audio-track-locked" id="audio_track_${s.id}" style="position:relative; width:100%; height:8px; background:#e2e8f0; border-radius:4px; cursor:default; overflow:hidden; pointer-events:none;">
                                    <div id="audio_progress_${s.id}" style="width:0%; height:100%; background:linear-gradient(90deg,#2563eb,#3b82f6); border-radius:4px; transition:width 0.15s linear;"></div>
                                </div>
                            </div>
                        </div>

                        <div id="audio_lock_notice_${s.id}" style="display:none !important;"></div>

                        <!-- Hidden Audio Element (No native controls so student cannot pause, scrub, or change speed) -->
                        <audio id="audio_player_${s.id}" preload="auto" playsinline style="display:none !important;">
                            <source src="${audioUrl}" type="${mimeType}">
                            Browser Anda tidak mendukung pemutar audio.
                        </audio>

                        <!-- Error Box -->
                        <div id="audio_error_${s.id}" style="display:none; margin-top:8px; padding:8px 12px; background:#fee2e2; border-radius:8px; color:#b91c1c; font-size:12px; align-items:center; justify-content:space-between;">
                            <span>⚠️ Audio gagal dimuat dari server.</span>
                            <button type="button" onclick="ExamApp.retryLoadAudio(${s.id})" style="background:#b91c1c; color:white; border:none; border-radius:6px; padding:4px 8px; font-size:11px; cursor:pointer;">Coba Lagi</button>
                        </div>
                    </div>
                `;
            }
        }
        $('#uiSoalMedia').html(mediaHtml);

        // Setup audio player events
        const audioLimit = typeof s.audio_play_limit !== 'undefined' ? parseInt(s.audio_play_limit, 10) : 0;
        if (s.audio && (audioLimit === 0 || (this.audioPlayCount[s.id] || 0) < audioLimit)) {
            setTimeout(() => {
                const player = document.getElementById(`audio_player_${s.id}`);
                if (player) {
                    this.bindLockedAudioElement(player, s.id, audioLimit);
                }
            }, 50);
        }

        // Text
        $('#uiSoalText').html(s.pertanyaan);

        // Ensure any embedded audio inside question text uses locked custom controls (no pause/seek/speed)
        $('#uiSoalText audio').each(function(embIdx) {
            const embKey = `emb_${s.id}_${embIdx}`;
            let aSrc = $(this).attr('src') || $(this).find('source').attr('src');
            if (aSrc) {
                const fixedUrl = ExamApp.formatAudioUrl(aSrc);
                $(this).attr('src', fixedUrl);
                $(this).find('source').attr('src', fixedUrl);
            }
            $(this).removeAttr('controls').attr({
                'id': `audio_player_${embKey}`,
                'preload': 'auto',
                'playsinline': ''
            }).css({ 'display': 'none' });

            const lockedBar = `
                <div class="exam-audio-player-box" id="audio_wrapper_${embKey}" style="margin:10px 0; background:#f8fafc; padding:10px 12px; border-radius:10px; border:1px solid #cbd5e1;">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <button type="button" id="btn_custom_play_${embKey}" onclick="ExamApp.startAudioPlayback('${embKey}')" title="Putar Audio" style="width:38px; height:38px; border-radius:50%; background:#2563eb; color:white; border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">
                            <svg id="icon_play_${embKey}" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                            <svg id="icon_playing_${embKey}" class="audio-wave-pulse" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" style="display:none;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
                        </button>
                        <div style="flex:1; display:flex; flex-direction:column; gap:5px; min-width:0;">
                            <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; font-family:monospace; font-weight:600;">
                                <span id="audio_time_curr_${embKey}">00:00</span>
                                <span id="audio_time_dur_${embKey}">--:--</span>
                            </div>
                            <div class="exam-audio-track-locked" id="audio_track_${embKey}" style="width:100%; height:7px; background:#e2e8f0; border-radius:4px; overflow:hidden; pointer-events:none;">
                                <div id="audio_progress_${embKey}" style="width:0%; height:100%; background:#2563eb; border-radius:4px; transition:width 0.15s linear;"></div>
                            </div>
                        </div>
                    </div>
                    <div id="audio_lock_notice_${embKey}" style="display:none !important;"></div>
                    <div id="audio_error_${embKey}" style="display:none; margin-top:8px; padding:6px 10px; background:#fee2e2; border-radius:6px; color:#b91c1c; font-size:11.5px; align-items:center; justify-content:space-between;">
                        <span>⚠️ Audio gagal dimuat.</span>
                        <button type="button" onclick="ExamApp.retryLoadAudio('${embKey}')" style="background:#b91c1c; color:white; border:none; border-radius:6px; padding:3px 8px; font-size:11px; cursor:pointer;">Coba Lagi</button>
                    </div>
                </div>
            `;
            $(this).after(lockedBar);
            ExamApp.bindLockedAudioElement(this, embKey, 0);
        });

        // Options
        this.renderOptions(currentData);

        // Render Math equations if KaTeX is loaded
        if (window.renderMathInElement) {
            renderMathInElement(document.getElementById('uiQuestionContainer'), {
                delimiters: [
                    {left: "$$", right: "$$", display: true},
                    {left: "$", right: "$", display: false},
                    {left: "\\(", right: "\\)", display: false},
                    {left: "\\[", right: "\\]", display: true}
                ]
            });
        }
        
        // Scroll to top
        $('.exam-main').scrollTop(0);
    },

    renderOptions(data) {
        const s = data.soal;
        const $opts = $('#uiSoalOpsi');
        $opts.empty();

        let currentAns = data.jawaban;
        // Parse if JSON string (for arrays)
        if (typeof currentAns === 'string' && (currentAns.startsWith('[') || currentAns.startsWith('{'))) {
            try { currentAns = JSON.parse(currentAns); } catch(e){}
        }

        let opsiList = s.opsi;
        if (typeof opsiList === 'string') {
            try { opsiList = JSON.parse(opsiList); } catch(e){ opsiList = []; }
        }

        if (s.tipe_soal === 'pilihan_satu' || s.tipe_soal === 'benar_salah') {
            if (Array.isArray(opsiList)) {
                opsiList.forEach((o, i) => {
                    const optLabel = (typeof o === 'object' && o !== null) ? (o.label || String.fromCharCode(65 + i)) : String.fromCharCode(65 + i);
                    const optText = (typeof o === 'object' && o !== null) ? (o.text ?? o.teks ?? o.isi ?? o.label ?? '') : (o || '');
                    const isChecked = currentAns === optLabel ? 'checked' : '';
                    const selectedClass = isChecked ? 'selected' : '';
                    const uid = `opt_${s.id}_${i}`;
                    
                    $opts.append(`
                        <label class="option-item ${selectedClass}" for="${uid}">
                            <input type="radio" name="ans_${s.id}" id="${uid}" value="${this.esc(optLabel)}" ${isChecked} onchange="ExamApp.handleInput()">
                            <div class="option-label">${optText}</div>
                        </label>
                    `);
                });
            }
        } 
        else if (s.tipe_soal === 'pilihan_banyak') {
            let ansArr = Array.isArray(currentAns) ? currentAns : [];
            if (Array.isArray(opsiList)) {
                opsiList.forEach((o, i) => {
                    const optLabel = (typeof o === 'object' && o !== null) ? (o.label || String.fromCharCode(65 + i)) : String.fromCharCode(65 + i);
                    const optText = (typeof o === 'object' && o !== null) ? (o.text ?? o.teks ?? o.isi ?? o.label ?? '') : (o || '');
                    const isChecked = ansArr.includes(optLabel) ? 'checked' : '';
                    const selectedClass = isChecked ? 'selected' : '';
                    const uid = `opt_${s.id}_${i}`;
                    
                    $opts.append(`
                        <label class="option-item ${selectedClass}" for="${uid}">
                            <input type="checkbox" name="ans_${s.id}[]" id="${uid}" value="${this.esc(optLabel)}" ${isChecked} onchange="ExamApp.handleInput()">
                            <div class="option-label">${optText}</div>
                        </label>
                    `);
                });
            }
        }
        else if (s.tipe_soal === 'benar_salah_tabel') {
            const opsiObj = (opsiList && typeof opsiList === 'object' && !Array.isArray(opsiList)) ? opsiList : {};
            const stmtHeader = opsiObj.statement_header || 'Pernyataan';
            const kolom = (Array.isArray(opsiObj.kolom) && opsiObj.kolom.length >= 2) ? opsiObj.kolom : ['Benar', 'Salah'];
            const stmts = Array.isArray(opsiObj.pernyataan) ? opsiObj.pernyataan : [];
            const ansObj = (currentAns && typeof currentAns === 'object' && !Array.isArray(currentAns)) ? currentAns : {};

            let rowsHtml = '';
            stmts.forEach((st, idx) => {
                const stId = String(st.id !== undefined ? st.id : (idx + 1));
                const stText = st.text || st.teks || '';
                const selectedVal = ansObj[stId] !== undefined ? String(ansObj[stId]) : '';
                let cellsHtml = '';
                kolom.forEach((colLabel, cIdx) => {
                    const checked = (selectedVal.toLowerCase() === String(colLabel).toLowerCase()) ? 'checked' : '';
                    const uid = `mat_${s.id}_${idx}_${cIdx}`;
                    cellsHtml += `
                        <td style="padding:12px 10px; text-align:center; vertical-align:middle;">
                            <label for="${uid}" style="display:inline-flex; align-items:center; justify-content:center; width:36px; height:36px; border-radius:50%; cursor:pointer; transition:background 0.15s;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='transparent'">
                                <input type="radio" class="ex-student-matrix-radio" name="ans_${s.id}_row_${this.esc(stId)}" id="${uid}" data-stmt-id="${this.esc(stId)}" value="${this.esc(colLabel)}" ${checked} onchange="ExamApp.handleInput()" style="width:18px; height:18px; accent-color:var(--primary, #2563eb); cursor:pointer;">
                            </label>
                        </td>
                    `;
                });

                rowsHtml += `
                    <tr class="ex-matrix-ans-row" style="border-bottom:1px solid #e2e8f0; background:#fff;">
                        <td style="padding:14px 12px; color:#1e293b; font-size:15px; line-height:1.5;">
                            <span style="font-weight:600; margin-right:6px;">${idx + 1}.</span>${this.renderSafeRichHtml(stText)}
                        </td>
                        ${cellsHtml}
                    </tr>
                `;
            });

            $opts.html(`
                <div style="width:100%; overflow-x:auto; border:1px solid #e2e8f0; border-radius:10px; background:#fff;">
                    <table style="width:100%; border-collapse:collapse; text-align:left;">
                        <thead>
                            <tr style="border-bottom:2px solid #cbd5e1; background:#f8fafc;">
                                <th style="padding:14px 12px; font-weight:700; color:#0f172a; font-size:14.5px;">${this.esc(stmtHeader)}</th>
                                ${kolom.map(k => `<th style="padding:14px 12px; text-align:center; font-weight:700; color:#0f172a; font-size:14.5px; width:100px; white-space:nowrap;">${this.esc(k)}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                        </tbody>
                    </table>
                </div>
            `);
        }
        else if (s.tipe_soal === 'menjodohkan') {
            // Options contain "kiri" and "kanan" arrays or list of pairs
            let kiri = [];
            let kanan = [];
            if (opsiList && typeof opsiList === 'object' && !Array.isArray(opsiList)) {
                kiri = opsiList.kiri || opsiList.left || [];
                kanan = opsiList.kanan || opsiList.right || [];
            } else if (Array.isArray(opsiList)) {
                opsiList.forEach(p => {
                    if (p.left || p.kiri) kiri.push(p.left || p.kiri);
                    if (p.right || p.kanan) kanan.push(p.right || p.kanan);
                });
            }
            let ansObj = (currentAns && typeof currentAns === 'object') ? currentAns : {};

            let html = '<div style="display:flex; flex-direction:column; gap:16px;">';
            let rightImageRefs = [];
            kanan.forEach((knItem, rIdx) => {
                if (typeof knItem === 'string' && /<img\s/i.test(knItem)) {
                    const labelNum = String.fromCharCode(65 + rIdx);
                    rightImageRefs.push({ label: labelNum, raw: knItem });
                }
            });
            kiri.forEach((kItem, i) => {
                const plainKiri = String(kItem || '').replace(/<[^>]*>/g, '').trim() || `Item ${i + 1}`;
                let selHtml = `<select class="form-input" style="width:auto;min-width:54px;max-width:100%;" name="ans_${s.id}_${i}" data-kiri="${this.esc(kItem)}" aria-label="Pilih pasangan untuk ${this.esc(plainKiri)}" onchange="ExamApp.handleInput()">`;
                selHtml += `<option value=""></option>`;
                kanan.forEach((knItem, rIdx) => {
                    let sel = (ansObj[kItem] === knItem) ? 'selected' : '';
                    let optDisplay = String(knItem || '').replace(/<img[^>]*>/gi, '').trim();
                    if (!optDisplay) optDisplay = `Gambar ${String.fromCharCode(65 + rIdx)}`;
                    else if (/<img\s/i.test(knItem)) optDisplay = `[${String.fromCharCode(65 + rIdx)}] ${optDisplay}`;
                    selHtml += `<option value="${this.esc(knItem)}" ${sel}>${this.esc(optDisplay)}</option>`;
                });
                selHtml += `</select>`;

                html += `
                    <div style="display:flex; gap:12px; align-items:center; justify-content:space-between; background:#f8fafc; padding:12px; border-radius:8px; border:1px solid var(--border-color);">
                        <div style="flex:1; font-weight:500;">${this.renderSafeRichHtml(kItem)}</div>
                        <div style="flex:0 1 48%; display:flex; justify-content:flex-end; min-width:54px;">${selHtml}</div>
                    </div>
                `;
            });
            if (rightImageRefs.length > 0) {
                html += `<div style="padding:10px 12px;background:#f1f5f9;border-radius:8px;border:1px solid #e2e8f0;"><div style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">Referensi Gambar Pilihan Kanan:</div><div style="display:flex;flex-wrap:wrap;gap:10px;">` +
                    rightImageRefs.map(rf => `<div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px;text-align:center;max-width:160px;"><div style="font-size:11px;font-weight:700;color:#1d4ed8;margin-bottom:4px;">${rf.label}</div>${this.renderSafeRichHtml(rf.raw)}</div>`).join('') +
                    `</div></div>`;
            }
            html += '</div>';
            $opts.html(html);
        }
        else if (s.tipe_soal === 'jawaban_singkat' || s.tipe_soal === 'esai' || s.tipe_soal === 'essai' || s.tipe_soal === 'jawaban_suara') {
            const allowVoiceOpt = (opsiList && !Array.isArray(opsiList) && typeof opsiList === 'object' && opsiList.allow_voice === true);
            const showVoiceRecorder = (s.tipe_soal === 'jawaban_suara') || allowVoiceOpt || Boolean(data.jawaban_voice);
            const voiceHtml = showVoiceRecorder ? this.buildVoiceRecorderHtml(s.id, data.jawaban_voice) : '';

            if (s.tipe_soal === 'jawaban_suara') {
                $opts.html(voiceHtml);
            } else if (s.tipe_soal === 'jawaban_singkat') {
                $opts.html(`
                    <input type="text" class="input-short" id="ans_${s.id}" placeholder="Ketik jawaban singkat Anda..." value="${this.esc(currentAns || '')}" oninput="ExamApp.handleDebouncedInput()">
                    ${voiceHtml}
                `);
            } else {
                $opts.html(`
                    <textarea class="input-essay" id="ans_${s.id}" placeholder="Ketik jawaban Anda dengan jelas dan lengkap...">${this.esc(currentAns || '')}</textarea>
                    ${voiceHtml}
                `);
                $(`#ans_${s.id}`).on('input', () => this.handleDebouncedInput());
            }
        }
    },

    handleInput() {
        this.saveCurrentAnswer();
    },

    handleDebouncedInput() {
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
            this.saveCurrentAnswer();
        }, 1000); // 1 second debounce for text typing
    },

    saveCurrentAnswer() {
        const currentData = this.soalList[this.currentIndex];
        const s = currentData.soal;
        let newAns = null;

        if (s.tipe_soal === 'pilihan_satu' || s.tipe_soal === 'benar_salah') {
            newAns = $(`input[name="ans_${s.id}"]:checked`).val() || null;
            // Update UI class
            $(`input[name="ans_${s.id}"]`).closest('.option-item').removeClass('selected');
            $(`input[name="ans_${s.id}"]:checked`).closest('.option-item').addClass('selected');
        } 
        else if (s.tipe_soal === 'pilihan_banyak') {
            newAns = [];
            $(`input[name="ans_${s.id}[]"]:checked`).each(function() {
                newAns.push($(this).val());
            });
            // Update UI class
            $(`input[name="ans_${s.id}[]"]`).closest('.option-item').removeClass('selected');
            $(`input[name="ans_${s.id}[]"]:checked`).closest('.option-item').addClass('selected');
        }
        else if (s.tipe_soal === 'benar_salah_tabel') {
            const ansMap = {};
            $(`input.ex-student-matrix-radio[name^="ans_${s.id}_row_"]:checked`).each(function() {
                const stId = String($(this).data('stmt-id'));
                ansMap[stId] = $(this).val();
            });
            newAns = Object.keys(ansMap).length > 0 ? ansMap : null;
        }
        else if (s.tipe_soal === 'menjodohkan') {
            newAns = {};
            $(`select[name^="ans_${s.id}_"]`).each(function() {
                let k = $(this).data('kiri');
                let v = $(this).val();
                if (v) newAns[k] = v;
            });
        }
        else if (s.tipe_soal === 'jawaban_singkat' || s.tipe_soal === 'esai' || s.tipe_soal === 'essai') {
            newAns = $(`#ans_${s.id}`).val().trim();
        }

        currentData.jawaban = newAns;
        this.updateNavGridStatus(this.currentIndex);
        this.syncToServer();
    },

    toggleDoubt() {
        const currentData = this.soalList[this.currentIndex];
        currentData.ragu_ragu = !currentData.ragu_ragu;
        
        if (currentData.ragu_ragu) {
            $('#btnDoubt').addClass('active');
            $('#cbDoubt').prop('checked', true);
        } else {
            $('#btnDoubt').removeClass('active');
            $('#cbDoubt').prop('checked', false);
        }

        this.updateNavGridStatus(this.currentIndex);
        this.syncToServer();
    },

    syncToServer() {
        const currentData = this.soalList[this.currentIndex];
        const payload = {
            session_id: this.sessionId,
            jawaban_id: currentData.jawaban_id,
            jawaban: currentData.jawaban,
            ragu_ragu: currentData.ragu_ragu ? 1 : 0
        };

        const req = $.ajax({
            url: '../api/pengerjaan.php?action=save_jawaban',
            method: 'POST',
            data: JSON.stringify(payload),
            contentType: 'application/json',
            // Silently fail, user doesn't need constant toasts
        });
        this._pendingSavePromise = req;
        return req;
    },

    prevSoal() {
        if (this.isAudioLocked()) {
            this.notifyAudioLocked();
            return;
        }
        if (this.currentIndex > 0) this.renderSoal(this.currentIndex - 1);
    },

    nextSoal() {
        if (this.isAudioLocked()) {
            this.notifyAudioLocked();
            return;
        }
        if (this.currentIndex < this.soalList.length - 1) this.renderSoal(this.currentIndex + 1);
    },

    finishExam() {
        if (this.isAudioLocked()) {
            this.notifyAudioLocked();
            return;
        }
        // Flush pending debounced text save on active question before validating
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = null;
            this.saveCurrentAnswer();
        }

        // Validations: cannot finish if any question is unanswered or still marked Ragu-ragu
        const unansweredNums = [];
        const doubtNums = [];
        let firstBlockedIdx = -1;

        this.soalList.forEach((s, idx) => {
            const no = idx + 1;
            const isAnswered = this.hasQuestionAnswer(s);
            const isDoubt = Boolean(s.ragu_ragu);
            if (!isAnswered) {
                unansweredNums.push(no);
                if (firstBlockedIdx === -1) firstBlockedIdx = idx;
            }
            if (isDoubt) {
                doubtNums.push(no);
                if (firstBlockedIdx === -1) firstBlockedIdx = idx;
            }
        });

        if (unansweredNums.length > 0 || doubtNums.length > 0) {
            const parts = [];
            if (unansweredNums.length > 0) {
                parts.push(`<div style="color:#b91c1c;margin-bottom:6px;">• Terdapat <strong>${unansweredNums.length} soal</strong> yang belum dijawab (No. ${unansweredNums.join(', ')}).</div>`);
            }
            if (doubtNums.length > 0) {
                parts.push(`<div style="color:#b45309;margin-bottom:6px;">• Terdapat <strong>${doubtNums.length} soal</strong> yang masih ditandai Ragu-ragu (No. ${doubtNums.join(', ')}).</div>`);
            }
            const msg = `Ujian belum dapat diselesaikan:<br><br>${parts.join('')}<br>Silakan lengkapi semua jawaban dan hapus centang <strong>Ragu-ragu</strong> terlebih dahulu.`;

            EModal.alert('Belum Bisa Diselesaikan', msg, 'warning', () => {
                if (firstBlockedIdx >= 0 && firstBlockedIdx !== this.currentIndex) {
                    this.renderSoal(firstBlockedIdx);
                }
            });
            return;
        }

        EModal.confirm({
            title: 'Selesai Ujian',
            message: 'Apakah Anda yakin ingin menyelesaikan ujian ini? Setelah selesai, Anda tidak bisa lagi mengubah jawaban.',
            type: 'primary',
            confirmText: 'Ya, Selesai',
            onConfirm: () => {
                this.doSubmit(false);
            }
        });
    },

    autoSubmit() {
        this.forceStopAllAudio({ countAttempt: false });
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = null;
            this.saveCurrentAnswer();
        }
        EModal.info({
            title: 'Waktu Habis',
            message: 'Waktu pengerjaan ujian telah habis. Jawaban Anda akan disimpan secara otomatis.',
            type: 'warning',
            duration: 2000,
            onClose: () => {
                this.doSubmit(true);
            }
        });
    },

    doSubmit(isAutoSubmit = false) {
        if (this._examStopped) {
            window.location.href = 'dashboard.php';
            return;
        }
        this.isSubmitting = true;
        const loader = EModal.loading('Menyimpan hasil ujian...');

        const sendSubmit = () => {
            $.ajax({
                url: '../api/pengerjaan.php?action=submit',
                method: 'POST',
                data: JSON.stringify({ session_id: this.sessionId, auto_submit: isAutoSubmit ? 1 : 0 }),
                contentType: 'application/json',
                success: (r) => {
                    EModal.close(loader);
                    if (r.success) {
                        this._examStopped = true;
                        // Clean up anti-cheat intervals
                        if (this._lockInterval) clearInterval(this._lockInterval);
                        if (this._heartbeatInterval) clearInterval(this._heartbeatInterval);
                        if (this._devtoolsCheckInterval) clearInterval(this._devtoolsCheckInterval);
                        if (this.timerInterval) clearInterval(this.timerInterval);
                        try { localStorage.removeItem('exam_audio_counts_' + this.sessionId); } catch(e) {}
                        window.location.href = 'dashboard.php';
                    } else {
                        EModal.alert('Belum Bisa Diselesaikan', r.message || 'Gagal menyelesaikan ujian', 'warning');
                        this.isSubmitting = false;
                    }
                },
                error: (xhr) => {
                    EModal.close(loader);
                    let errMsg = 'Gagal terhubung ke server';
                    try {
                        if (xhr && xhr.responseJSON && xhr.responseJSON.message) {
                            errMsg = xhr.responseJSON.message;
                        }
                    } catch (e) {}
                    EModal.alert(xhr && xhr.status === 400 ? 'Belum Bisa Diselesaikan' : 'Error', errMsg, xhr && xhr.status === 400 ? 'warning' : 'error');
                    this.isSubmitting = false;
                }
            });
        };

        Promise.resolve(this._pendingSavePromise).then(sendSubmit, sendSubmit);
    },

    esc(str) {
        if (!str) return '';
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    },

    buildVoiceRecorderHtml(soalId, voicePath) {
        const hasVoice = Boolean(voicePath && String(voicePath).trim() !== '');
        const voiceUrl = hasVoice ? this.formatAudioUrl(voicePath) : '';
        return `
            <div class="voice-recorder-wrapper" style="margin-top:16px;padding:16px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;gap:8px;">
                    <span style="font-size:13px;font-weight:600;color:#334155;display:flex;align-items:center;gap:6px;">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>
                        Voice Answer
                    </span>
                    <span id="voice_status_${soalId}" style="font-size:12px;color:${hasVoice ? '#059669' : '#2563eb'};font-weight:600;white-space:nowrap;">
                        ${hasVoice ? 'Recorded' : 'Ready to record'}
                    </span>
                </div>
                <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
                    <button type="button" class="btn btn-outline" id="btn_record_${soalId}" onclick="ExamApp.toggleRecord(${soalId})" style="border-radius:24px;padding:8px 16px;font-size:13px;display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">
                        <span class="record-dot" style="width:10px;height:10px;background:currentColor;border-radius:50%;display:inline-block;"></span>
                        Record Voice
                    </button>
                    <div id="voice_preview_${soalId}" style="flex:1;min-width:200px;display:${hasVoice ? 'block' : 'none'};">
                        <audio id="audio_voice_preview_${soalId}" preload="metadata" controls playsinline style="width:100%;height:36px;border-radius:18px;"${voiceUrl ? ` src="${this.esc(voiceUrl)}"` : ''}></audio>
                    </div>
                </div>
            </div>
        `;
    },

    getPreferredVoiceMimeType() {
        if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
            return '';
        }
        const ua = navigator.userAgent || '';
        const isApple = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || /^((?!chrome|android).)*safari/i.test(ua);
        const candidates = isApple
            ? ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm']
            : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
        for (const c of candidates) {
            try {
                if (MediaRecorder.isTypeSupported(c)) return c;
            } catch (e) {}
        }
        return '';
    },

    getVoiceExtensionForMime(mimeType) {
        const clean = String(mimeType || '').split(';')[0].trim().toLowerCase();
        if (clean === 'audio/mp4' || clean === 'video/mp4' || clean === 'audio/m4a' || clean === 'audio/x-m4a') return 'm4a';
        if (clean === 'audio/aac' || clean === 'audio/x-aac') return 'aac';
        if (clean === 'audio/ogg' || clean === 'application/ogg' || clean === 'audio/opus') return 'ogg';
        if (clean === 'audio/wav' || clean === 'audio/x-wav') return 'wav';
        if (clean === 'audio/mpeg' || clean === 'audio/mp3') return 'mp3';
        return 'webm';
    },

    toggleRecord(soalId) {
        const $btn = $(`#btn_record_${soalId}`);
        const $status = $(`#voice_status_${soalId}`);
        
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            // Stop recording
            this.mediaRecorder.stop();
            $btn.html('<span class="record-dot" style="width:10px;height:10px;background:currentColor;border-radius:50%;display:inline-block;"></span> Record Voice').removeClass('recording-active');
            $status.text('Uploading...').css('color', '#2563eb');
            return;
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
            EModal.alert('Unsupported Device', 'Your browser or device does not support audio recording.');
            return;
        }

        // Aktifkan masa tenggang izin mikrofon agar popup izin OS/browser (blur / visibility / keluar fullscreen)
        // tidak terhitung sebagai pelanggaran kecurangan
        this._isRequestingMicPermission = true;
        this._micGraceUntil = Date.now() + 20000;
        this.lastInteraction = Date.now();
        if (this._fsExitTimeout) { clearTimeout(this._fsExitTimeout); this._fsExitTimeout = null; }
        if (this._visibilityTimeout) { clearTimeout(this._visibilityTimeout); this._visibilityTimeout = null; }
        if (this._blurTimeout) { clearTimeout(this._blurTimeout); this._blurTimeout = null; }

        const finishMicPermissionPrompt = () => {
            this._isRequestingMicPermission = false;
            this._micGraceUntil = Date.now() + 5000;
            this.lastInteraction = Date.now();
            if (this._fsExitTimeout) { clearTimeout(this._fsExitTimeout); this._fsExitTimeout = null; }
            if (this._visibilityTimeout) { clearTimeout(this._visibilityTimeout); this._visibilityTimeout = null; }
            if (this._blurTimeout) { clearTimeout(this._blurTimeout); this._blurTimeout = null; }
            $('#fullscreenOverlay').hide();
        };

        navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
            finishMicPermissionPrompt();
            this.audioChunks = [];
            this.recordingSoalId = soalId;
            const preferredMime = this.getPreferredVoiceMimeType();
            try {
                this.mediaRecorder = preferredMime ? new MediaRecorder(stream, { mimeType: preferredMime }) : new MediaRecorder(stream);
            } catch (e) {
                this.mediaRecorder = new MediaRecorder(stream);
            }

            this.mediaRecorder.ondataavailable = event => {
                if (event.data && event.data.size > 0) {
                    this.audioChunks.push(event.data);
                }
            };

            this.mediaRecorder.onerror = () => {
                try { stream.getTracks().forEach(track => track.stop()); } catch (e) {}
                $btn.html('<span class="record-dot" style="width:10px;height:10px;background:currentColor;border-radius:50%;display:inline-block;"></span> Record Voice').removeClass('recording-active');
                $status.text('Recording failed').css('color', '#dc2626');
                EModal.alert('Recording Failed', 'An error occurred while recording audio. Please try again.');
            };

            this.mediaRecorder.onstop = () => {
                // Stop tracks immediately to release mic
                try { stream.getTracks().forEach(track => track.stop()); } catch (e) {}

                const firstChunkMime = (this.audioChunks[0] && this.audioChunks[0].type) ? this.audioChunks[0].type : '';
                const rawMime = (this.mediaRecorder && this.mediaRecorder.mimeType) || firstChunkMime || preferredMime || 'audio/webm';
                const cleanMime = rawMime.split(';')[0].trim().toLowerCase() || 'audio/webm';
                const audioBlob = new Blob(this.audioChunks, { type: cleanMime });

                if (!audioBlob || audioBlob.size <= 0) {
                    $status.text('Empty recording').css('color', '#dc2626');
                    EModal.alert('Empty Recording', 'The recording is too short or no audio was captured. Please record again.');
                    return;
                }

                const ext = this.getVoiceExtensionForMime(cleanMime);
                this.uploadVoiceBlob(soalId, audioBlob, ext);
            };

            // Use 250ms timeslice so mobile browsers flush audio frames reliably before stop()
            try {
                this.mediaRecorder.start(250);
            } catch (e) {
                this.mediaRecorder.start();
            }
            $btn.html('<span class="record-dot pulse" style="width:10px;height:10px;background:red;border-radius:50%;display:inline-block;"></span> Stop Recording').addClass('recording-active');
            $status.text('Recording...').css('color', '#dc2626');
        }).catch(() => {
            finishMicPermissionPrompt();
            EModal.alert('Microphone Error', 'Please allow microphone access to record your voice answer.');
        });
    },

    uploadVoiceBlob(soalId, blob, ext) {
        let targetIdx = this.soalList.findIndex(item => item && item.soal && String(item.soal.id) === String(soalId));
        if (targetIdx < 0) targetIdx = this.currentIndex;
        const targetData = this.soalList[targetIdx];
        if (!targetData) return;

        const fileExt = ext || this.getVoiceExtensionForMime(blob.type);
        const formData = new FormData();
        formData.append('voice', blob, `voice_${targetData.jawaban_id}.${fileExt}`);
        formData.append('session_id', this.sessionId);
        formData.append('jawaban_id', targetData.jawaban_id);

        $.ajax({
            url: '../api/pengerjaan.php?action=upload_voice',
            method: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: (r) => {
                if (r && r.success && r.data && r.data.path) {
                    targetData.jawaban_voice = r.data.path;
                    $(`#voice_status_${soalId}`).text('Recorded').css('color', '#059669');
                    
                    // Refresh preview audio player cleanly across desktop & iOS Safari
                    $(`#voice_preview_${soalId}`).show();
                    const player = document.getElementById(`audio_voice_preview_${soalId}`);
                    if (player) {
                        const baseAudioUrl = this.formatAudioUrl(r.data.path);
                        const cacheBusted = baseAudioUrl + (baseAudioUrl.includes('?') ? '&' : '?') + 't=' + Date.now();
                        player.innerHTML = '';
                        player.src = cacheBusted;
                        player.load();
                    }

                    // Update nav status
                    this.updateNavGridStatus(targetIdx);
                } else {
                    $(`#voice_status_${soalId}`).text('Upload failed').css('color', '#dc2626');
                    EModal.alert('Upload Failed', (r && r.message) ? r.message : 'Failed to save voice recording.');
                }
            },
            error: (xhr) => {
                $(`#voice_status_${soalId}`).text('Upload failed').css('color', '#dc2626');
                let msg = 'Failed to upload audio';
                try {
                    if (xhr && xhr.responseJSON && xhr.responseJSON.message) {
                        msg = xhr.responseJSON.message;
                    } else if (xhr && xhr.responseText) {
                        const parsed = JSON.parse(xhr.responseText);
                        if (parsed && parsed.message) msg = parsed.message;
                    }
                } catch (e) {}
                EModal.alert('Error', msg);
            }
        });
    },

    // ==========================================
    // AUDIO UTILITIES & CONTROLS
    // ==========================================
    formatImageUrl(rawPath) {
        if (!rawPath) return '';
        rawPath = String(rawPath).trim();
        if (rawPath.startsWith('http://') || rawPath.startsWith('https://') || rawPath.startsWith('blob:') || rawPath.startsWith('data:')) {
            return rawPath;
        }
        if (rawPath.startsWith('/')) {
            return rawPath;
        }
        while (rawPath.startsWith('../') || rawPath.startsWith('./')) {
            rawPath = rawPath.replace(/^(\.\.\/|\.\/)/, '');
        }
        if (rawPath.startsWith('modules/e-examination/')) {
            rawPath = rawPath.replace('modules/e-examination/', '');
        }
        return '../' + rawPath;
    },

    formatAudioUrl(rawPath) {
        if (!rawPath) return '';
        rawPath = String(rawPath).trim();
        if (rawPath.startsWith('http://') || rawPath.startsWith('https://') || rawPath.startsWith('blob:') || rawPath.startsWith('data:')) {
            return rawPath;
        }
        if (rawPath.startsWith('/')) {
            return rawPath;
        }
        while (rawPath.startsWith('../') || rawPath.startsWith('./')) {
            rawPath = rawPath.replace(/^(\.\.\/|\.\/)/, '');
        }
        if (rawPath.startsWith('modules/e-examination/')) {
            rawPath = rawPath.replace('modules/e-examination/', '');
        }
        return '../' + rawPath;
    },

    getAudioMimeType(url) {
        if (!url) return 'audio/mpeg';
        const clean = url.split('?')[0].split('#')[0].toLowerCase();
        if (clean.endsWith('.mp3')) return 'audio/mpeg';
        if (clean.endsWith('.ogg') || clean.endsWith('.oga')) return 'audio/ogg';
        if (clean.endsWith('.wav')) return 'audio/wav';
        if (clean.endsWith('.webm')) return 'audio/webm';
        if (clean.endsWith('.m4a') || clean.endsWith('.aac') || clean.endsWith('.mp4')) return 'audio/mp4';
        if (clean.endsWith('.flac')) return 'audio/flac';
        if (clean.endsWith('.opus')) return 'audio/opus';
        if (clean.endsWith('.3gp')) return 'audio/3gpp';
        return 'audio/mpeg';
    },

    formatTime(sec) {
        if (isNaN(sec) || !isFinite(sec) || sec < 0) return '00:00';
        sec = Math.floor(sec);
        const m = Math.floor(sec / 60).toString().padStart(2, '0');
        const s = (sec % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
    },

    renderSafeRichHtml(raw) {
        const str = String(raw || '');
        if (!/<img\s/i.test(str)) return this.esc(str);
        const tokens = [];
        const replaced = str.replace(/<img\b[^>]*>/gi, (tag) => {
            const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
            if (!srcMatch) return '';
            const safeSrc = srcMatch[1].trim();
            if (!/^(https?:|\/|\.{1,2}\/|uploads\/|data:image\/)/i.test(safeSrc)) return '';
            const idx = tokens.length;
            tokens.push(`<img src="${this.esc(safeSrc)}" style="max-height:140px;max-width:100%;border-radius:6px;display:block;margin-top:4px;" alt="gambar">`);
            return `%%IMG_TOK_${idx}%%`;
        });
        let safe = this.esc(replaced);
        tokens.forEach((html, idx) => {
            safe = safe.replace(`%%IMG_TOK_${idx}%%`, html);
        });
        return safe;
    },

    isAudioLocked() {
        return Boolean(this.isAudioPlaying && this.activeAudioSoalId !== null);
    },

    notifyAudioLocked() {
        const now = Date.now();
        if (now - this._audioToastLastShown < 1500) return;
        this._audioToastLastShown = now;
        if (window.EModal && typeof EModal.toast === 'function') {
            EModal.toast({
                type: 'warning',
                title: 'Audio Aktif',
                message: 'Silakan dengarkan audio hingga selesai.',
                duration: 2500
            });
        }
    },

    setAudioNavigationLock(locked) {
        const $navButtons = $('#uiNavGrid .nav-btn');
        const $prev = $('#btnPrev');
        const $next = $('#btnNext');
        const $finish = $('#btnFinish');
        const $mobToggle = $('#btnToggleNavMobile');

        if (locked) {
            if (typeof closeSidebarMobile === 'function') {
                closeSidebarMobile();
            }
            $navButtons.addClass('exam-audio-nav-locked').prop('disabled', true);
            $prev.addClass('exam-audio-nav-locked').prop('disabled', true);
            $next.addClass('exam-audio-nav-locked').prop('disabled', true);
            $finish.addClass('exam-audio-nav-locked').prop('disabled', true);
            $mobToggle.addClass('exam-audio-nav-locked').prop('disabled', true);
        } else {
            $navButtons.removeClass('exam-audio-nav-locked').prop('disabled', false);
            $prev.removeClass('exam-audio-nav-locked')
                .prop('disabled', this.currentIndex === 0)
                .css('opacity', this.currentIndex === 0 ? '0.5' : '1');
            $next.removeClass('exam-audio-nav-locked').prop('disabled', false).css('opacity', '1');
            $finish.removeClass('exam-audio-nav-locked').prop('disabled', false).css('opacity', '1');
            $mobToggle.removeClass('exam-audio-nav-locked').prop('disabled', false);
        }
    },

    lockMediaSession() {
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            const blockedActions = ['pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'];
            blockedActions.forEach(action => {
                try {
                    navigator.mediaSession.setActionHandler(action, () => {});
                } catch (e) {}
            });
        }
    },

    clearMediaSession() {
        if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
            try { navigator.mediaSession.playbackState = 'none'; } catch (e) {}
            const blockedActions = ['play', 'pause', 'stop', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack'];
            blockedActions.forEach(action => {
                try { navigator.mediaSession.setActionHandler(action, null); } catch (e) {}
            });
        }
    },

    consumeAudioPlayCount(soalKey, audioLimit) {
        if (!audioLimit || audioLimit <= 0) return;
        this.audioPlayCount = this.audioPlayCount || {};
        this.audioPlayCount[soalKey] = (this.audioPlayCount[soalKey] || 0) + 1;
        const newCount = this.audioPlayCount[soalKey];
        if (this.sessionId) {
            try {
                localStorage.setItem('exam_audio_counts_' + this.sessionId, JSON.stringify(this.audioPlayCount));
            } catch (e) {}
        }
        if (newCount >= audioLimit) {
            $(`#audio_wrapper_${soalKey}`).html(`
                <div style="background:#fee2e2; border:1.5px solid #fca5a5; color:#991b1b; padding:14px 18px; border-radius:12px; font-weight:600; text-align:center; display:flex; align-items:center; justify-content:center; gap:10px;">
                    <span style="font-size:22px;">🔇</span>
                    <div>Audio listening telah diputar ${audioLimit}x (Batas maksimal pemutaran telah tercapai).</div>
                </div>
            `);
        } else {
            $(`#audio_remaining_${soalKey}`).text(audioLimit - newCount);
        }
    },

    resetAudioPlayerVisual(soalKey, isFinished = false) {
        $(`#icon_play_${soalKey}`).show();
        $(`#icon_playing_${soalKey}`).hide();
        $(`#btn_custom_play_${soalKey}`)
            .removeClass('exam-audio-btn-playing')
            .prop('disabled', false)
            .attr('aria-disabled', 'false')
            .attr('title', 'Putar Audio')
            .css({ 'background': '#2563eb', 'cursor': 'pointer' });
        $(`#audio_lock_notice_${soalKey}`).hide();
        if (isFinished) {
            $(`#audio_progress_${soalKey}`).css('width', '100%');
        } else {
            $(`#audio_progress_${soalKey}`).css('width', '0%');
            $(`#audio_time_curr_${soalKey}`).text('00:00');
        }
    },

    bindLockedAudioElement(player, soalKey, audioLimit) {
        if (!player || player.dataset.examAudioBound === '1') return;
        player.dataset.examAudioBound = '1';
        player.dataset.examAudioLimit = String(audioLimit || 0);
        player.playbackRate = 1;
        player.defaultPlaybackRate = 1;
        try { player.load(); } catch (e) {}

        player.addEventListener('loadedmetadata', () => {
            if (player.duration && isFinite(player.duration)) {
                $(`#audio_time_dur_${soalKey}`).text(this.formatTime(player.duration));
            }
        });

        player.addEventListener('ratechange', () => {
            if (player.playbackRate !== 1) {
                player.playbackRate = 1;
            }
        });

        player.addEventListener('seeking', () => {
            if (this.isAudioPlaying && String(this.activeAudioSoalId) === String(soalKey) && !this._allowProgrammaticAudioReset) {
                if (Math.abs(player.currentTime - this._audioLastValidTime) > 0.75) {
                    this._allowProgrammaticAudioReset = true;
                    try { player.currentTime = this._audioLastValidTime; } catch (e) {}
                    setTimeout(() => { this._allowProgrammaticAudioReset = false; }, 60);
                }
            }
        });

        player.addEventListener('timeupdate', () => {
            if (this.isAudioPlaying && String(this.activeAudioSoalId) === String(soalKey)) {
                this.lastInteraction = Date.now();
                if (!player.seeking && !this._allowProgrammaticAudioReset) {
                    const delta = player.currentTime - this._audioLastValidTime;
                    if (delta >= 0 && delta < 2.5) {
                        this._audioLastValidTime = player.currentTime;
                    } else if (Math.abs(delta) >= 2.5) {
                        this._allowProgrammaticAudioReset = true;
                        try { player.currentTime = this._audioLastValidTime; } catch (e) {}
                        setTimeout(() => { this._allowProgrammaticAudioReset = false; }, 60);
                        return;
                    }
                }
            }

            $(`#audio_time_curr_${soalKey}`).text(this.formatTime(player.currentTime));
            if (player.duration && isFinite(player.duration)) {
                const pct = Math.min(100, Math.max(0, (player.currentTime / player.duration) * 100));
                $(`#audio_progress_${soalKey}`).css('width', pct + '%');
                $(`#audio_time_dur_${soalKey}`).text(this.formatTime(player.duration));
            }
        });

        player.addEventListener('play', () => {
            // Jika tab sedang di background (misal dipicu dari lockscreen), hentikan segera
            if (document.hidden || this._examStopped) {
                this._allowProgrammaticAudioPause = true;
                try {
                    player.muted = true;
                    player.pause();
                } catch (e) {}
                setTimeout(() => { this._allowProgrammaticAudioPause = false; }, 60);
                return;
            }
            player.muted = false;
            player.playbackRate = 1;
            this.isAudioPlaying = true;
            this.activeAudioSoalId = soalKey;
            this.activeAudioLimit = audioLimit || 0;
            this._audioLastValidTime = player.currentTime || 0;
            this.lastInteraction = Date.now();
            this.setAudioNavigationLock(true);
            this.lockMediaSession();

            $(`#icon_play_${soalKey}`).hide();
            $(`#icon_playing_${soalKey}`).show();
            $(`#btn_custom_play_${soalKey}`)
                .addClass('exam-audio-btn-playing')
                .prop('disabled', true)
                .attr('aria-disabled', 'true')
                .attr('title', 'Memutar audio');
        });

        player.addEventListener('pause', () => {
            // Cegah penghentian/jeda manual selama halaman ujian aktif dan audio belum selesai
            // Tunda singkat (80ms) agar tidak bertabrakan dengan transisi app-switch OS (iOS/Android)
            if (
                this.isAudioPlaying &&
                String(this.activeAudioSoalId) === String(soalKey) &&
                !player.ended &&
                !this._allowProgrammaticAudioPause &&
                !document.hidden &&
                !this._examStopped
            ) {
                setTimeout(() => {
                    if (
                        this.isAudioPlaying &&
                        String(this.activeAudioSoalId) === String(soalKey) &&
                        !player.ended &&
                        !this._allowProgrammaticAudioPause &&
                        !document.hidden &&
                        !this._examStopped
                    ) {
                        player.play().catch(() => {});
                    }
                }, 80);
            }
        });

        player.addEventListener('error', () => {
            if (String(this.activeAudioSoalId) === String(soalKey)) {
                this.isAudioPlaying = false;
                this.activeAudioSoalId = null;
                this._audioLastValidTime = 0;
                this.setAudioNavigationLock(false);
                this.clearMediaSession();
            }
            this.resetAudioPlayerVisual(soalKey, false);
            $(`#audio_error_${soalKey}`).css('display', 'flex');
        });

        player.addEventListener('ended', () => {
            this.isAudioPlaying = false;
            this.activeAudioSoalId = null;
            this._audioLastValidTime = 0;
            this.setAudioNavigationLock(false);
            this.clearMediaSession();
            this.resetAudioPlayerVisual(soalKey, true);
            this.consumeAudioPlayCount(soalKey, audioLimit);
        });
    },

    startAudioPlayback(soalKey) {
        const player = document.getElementById(`audio_player_${soalKey}`);
        if (!player) return;

        // Jika audio ini atau audio lain sedang diputar, tidak bisa dijeda atau diulang
        if (this.isAudioLocked()) {
            this.notifyAudioLocked();
            return;
        }

        const audioLimit = parseInt(player.dataset.examAudioLimit || '0', 10) || 0;
        const playedCount = (this.audioPlayCount && this.audioPlayCount[soalKey]) ? this.audioPlayCount[soalKey] : 0;
        if (audioLimit > 0 && playedCount >= audioLimit) {
            return;
        }

        $(`#audio_error_${soalKey}`).hide();
        this._allowProgrammaticAudioReset = true;
        try {
            player.muted = false;
            player.playbackRate = 1;
            player.currentTime = 0;
        } catch (e) {}
        this._audioLastValidTime = 0;
        setTimeout(() => { this._allowProgrammaticAudioReset = false; }, 60);

        const playPromise = player.play();
        if (playPromise !== undefined) {
            playPromise.catch(err => {
                console.warn('Playback error, retrying with reload:', err);
                try { player.load(); } catch (e) {}
                player.muted = false;
                player.playbackRate = 1;
                player.play().catch(() => {
                    this.isAudioPlaying = false;
                    this.activeAudioSoalId = null;
                    this.setAudioNavigationLock(false);
                    this.resetAudioPlayerVisual(soalKey, false);
                    $(`#audio_error_${soalKey}`).css('display', 'flex');
                });
            });
        }
    },

    togglePlayAudio(soalKey) {
        // Alias backward-compatible: hanya memulai pemutaran, tidak pernah menjeda
        this.startAudioPlayback(soalKey);
    },

    seekAudio() {
        // Dinonaktifkan: audio listening tidak boleh dipercepat atau digeser durasinya
        return false;
    },

    restartAudio() {
        // Dinonaktifkan: audio listening tidak boleh dihentikan atau diulang di tengah pemutaran
        return false;
    },

    handleAppLeaveAudio() {
        const hasAnyPlaying = this.isAudioLocked() || Array.from(document.querySelectorAll('audio')).some(el => !el.paused && !el.ended);
        if (!hasAnyPlaying) return;
        this._audioInterruptedNotice = true;
        this.forceStopAllAudio({ countAttempt: true });
    },

    forceStopAllAudio(opts = {}) {
        const countAttempt = Boolean(opts && opts.countAttempt);
        this._allowProgrammaticAudioPause = true;
        this._allowProgrammaticAudioReset = true;

        const lockedSoalKey = this.activeAudioSoalId;
        const lockedLimit = this.activeAudioLimit || 0;
        let hadPlayed = false;

        if (lockedSoalKey !== null) {
            const activePlayer = document.getElementById(`audio_player_${lockedSoalKey}`);
            if (activePlayer) {
                hadPlayed = (activePlayer.currentTime > 0.5);
                try {
                    activePlayer.muted = true;
                    activePlayer.pause();
                    activePlayer.currentTime = 0;
                } catch (e) {}
            }
            this.isAudioPlaying = false;
            this.activeAudioSoalId = null;
            this.activeAudioLimit = 0;
            this._audioLastValidTime = 0;
            this.setAudioNavigationLock(false);
            this.resetAudioPlayerVisual(lockedSoalKey, false);
            if (countAttempt && hadPlayed && lockedLimit > 0) {
                this.consumeAudioPlayCount(lockedSoalKey, lockedLimit);
            }
        }

        // Hentikan seluruh elemen <audio> lainnya (termasuk preview rekaman suara) agar tidak berbunyi di latar belakang
        const pausedOthers = [];
        document.querySelectorAll('audio').forEach(el => {
            try {
                if (!el.paused) {
                    const wasMuted = el.muted;
                    el.muted = true;
                    el.pause();
                    if (!wasMuted) pausedOthers.push(el);
                }
            } catch (e) {}
        });

        this.clearMediaSession();

        setTimeout(() => {
            pausedOthers.forEach(el => {
                try {
                    if (el.paused) el.muted = false;
                } catch (e) {}
            });
            this._allowProgrammaticAudioPause = false;
            this._allowProgrammaticAudioReset = false;
        }, 120);
    },

    retryLoadAudio(soalKey) {
        if (this.isAudioLocked()) return;
        const player = document.getElementById(`audio_player_${soalKey}`);
        if (!player) return;
        $(`#audio_error_${soalKey}`).hide();
        const sourceEl = player.querySelector('source');
        const currentSrc = player.getAttribute('src') || (sourceEl ? sourceEl.getAttribute('src') : '') || '';
        if (currentSrc) {
            const cleanSrc = currentSrc.replace(/([?&])t=\d+(&|$)/, '$1').replace(/[?&]$/, '');
            const buster = cleanSrc + (cleanSrc.includes('?') ? '&' : '?') + 't=' + Date.now();
            player.src = buster;
            if (sourceEl) sourceEl.src = buster;
        }
        try { player.load(); } catch (e) {}
        this.startAudioPlayback(soalKey);
    }
};

window.ExamApp = ExamApp;

$(document).ready(() => ExamApp.init());
