/**
 * Shared Notification Bell Widget across all E-Portal Modules & Web Dashboard.
 * Displays real-time user-scoped workflow notifications (approvals, submissions, assignments, releases)
 * synchronized with Portal Guru & Portal Siswa via api/notifications.php.
 */
(function (window, document) {
    'use strict';

    const MODULE_LABELS = {
        'e-absen': 'E-Absen',
        'e-academic': 'E-Academic',
        'e-examination': 'E-Examination',
        'e-graduation': 'E-Graduation',
        'e-performance': 'E-Performance',
        'e-sarpras': 'E-Sarpras',
        'e-schedule': 'E-Schedule',
        'e-xam-card': 'E-Xam Card',
        'guru': 'Portal Guru',
        'siswa': 'Portal Murid',
        'eportal': 'E-Portal'
    };

    const STATE = {
        initialized: false,
        baseUrl: '/',
        moduleSlug: '',
        items: [],
        unreadCount: 0,
        filterScope: 'all', // 'all' | 'module'
        panelOpen: false,
        knownIds: null,
        pollTimer: null,
        lastFetchAt: 0,
        boundDocClick: false
    };

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function detectContext() {
        const meta = window.EPORTAL_MODULE_META || {};
        const configs = [
            window.CURRICULUM_CONFIG,
            window.ACADEMIC_CONFIG,
            window.ABSEN_CONFIG,
            window.EXAM_CONFIG,
            window.GRADUATION_CONFIG,
            window.GRAD_CONFIG,
            window.PERF_CONFIG,
            window.SARPRAS_CONFIG,
            window.SCHEDULE_CONFIG,
            window.SCH_CONFIG,
            window.EXAMCARD_CONFIG,
            window.XAM_CONFIG
        ];

        let baseUrl = meta.baseUrl || (window.App && window.App.baseUrl) || '';
        let token = meta.token || '';
        for (let i = 0; i < configs.length; i++) {
            const c = configs[i];
            if (!c) continue;
            if (!baseUrl && c.baseUrl) baseUrl = c.baseUrl;
            if (!token && c.token) token = c.token;
        }
        if (!baseUrl) {
            const m = String(window.location.pathname || '').match(/^(.*?)\/modules\//);
            baseUrl = m ? (m[1] + '/') : '/';
        }
        if (!baseUrl.endsWith('/')) baseUrl += '/';

        let slug = meta.moduleSlug || '';
        if (!slug) {
            const sm = String(window.location.pathname || '').match(/\/modules\/([a-z0-9-]+)\//i);
            slug = sm ? sm[1].toLowerCase() : 'eportal';
        }

        return { baseUrl, slug, fallbackToken: token };
    }

    function getActiveToken() {
        const ctx = detectContext();
        try {
            const qs = new URLSearchParams(window.location.search || '');
            const qt = qs.get('token');
            if (qt) return qt;
        } catch (e) {}

        const meta = window.EPORTAL_MODULE_META || {};
        if (meta.token) return meta.token;
        if (window.PERF_CONFIG && window.PERF_CONFIG.token) return window.PERF_CONFIG.token;
        if (window.CURRICULUM_CONFIG && window.CURRICULUM_CONFIG.token) return window.CURRICULUM_CONFIG.token;
        if (window.ABSEN_CONFIG && window.ABSEN_CONFIG.token) return window.ABSEN_CONFIG.token;
        if (ctx.fallbackToken) return ctx.fallbackToken;
        try {
            return localStorage.getItem('eportal_token') || localStorage.getItem('perf_token') || '';
        } catch (e) {
            return '';
        }
    }

    function formatDate(dtStr) {
        if (!dtStr) return '';
        try {
            const d = new Date(String(dtStr).replace(' ', 'T'));
            if (!isNaN(d.getTime())) {
                return d.toLocaleString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }
        } catch (e) {}
        return String(dtStr);
    }

    function resolveLink(rawUrl) {
        const u = String(rawUrl || '').trim();
        if (!u || /^(javascript|data|vbscript):/i.test(u)) return '';
        if (/^https?:\/\//i.test(u) || u.startsWith('/') || u.startsWith('#')) return u;
        return STATE.baseUrl + u.replace(/^\.\//, '');
    }

    function ensureStyles() {
        if (document.getElementById('epModBellStyles')) return;
        const style = document.createElement('style');
        style.id = 'epModBellStyles';
        style.textContent = [
            '.ep-mod-bell-wrap{position:relative;display:inline-flex;align-items:center;}',
            '.ep-mod-bell-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:10px;border:1px solid #cbd5e1;background:#ffffff;color:#334155;cursor:pointer;transition:all .18s ease;padding:0;flex-shrink:0;}',
            '.ep-mod-bell-btn:hover{background:#f1f5f9;border-color:#94a3b8;color:#0f172a;}',
            '.ep-mod-bell-badge{position:absolute;top:-5px;right:-5px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:#ef4444;color:#ffffff;font-size:10.5px;font-weight:800;line-height:18px;text-align:center;border:2px solid #ffffff;display:none;box-sizing:border-box;}',
            '.ep-mod-bell-panel{position:fixed;top:64px;right:12px;width:360px;max-width:calc(100vw - 24px);background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;box-shadow:0 18px 45px rgba(15,23,42,.22);z-index:99999;display:none;overflow:hidden;text-align:left;}',
            '.ep-mod-bell-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid #f1f5f9;background:#f8fafc;}',
            '.ep-mod-bell-tabs{display:flex;gap:6px;padding:8px 14px;border-bottom:1px solid #f1f5f9;background:#ffffff;}',
            '.ep-mod-bell-tab{border:1px solid #e2e8f0;background:#f8fafc;color:#475569;font-size:11.5px;font-weight:600;padding:4px 10px;border-radius:999px;cursor:pointer;}',
            '.ep-mod-bell-tab.active{background:#1d4ed8;border-color:#1d4ed8;color:#ffffff;}',
            '.ep-mod-bell-list{max-height:360px;overflow-y:auto;}',
            '.ep-mod-bell-item{display:flex;align-items:flex-start;gap:10px;padding:11px 14px;border-bottom:1px solid #f1f5f9;transition:background .15s;cursor:pointer;}',
            '.ep-mod-bell-item:hover{background:#f8fafc;}',
            '.ep-mod-bell-item.unread{background:#eff6ff;}',
            '.ep-mod-bell-tag{display:inline-block;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#e0e7ff;color:#3730a3;margin-bottom:3px;}',
            '@media (max-width:640px){.ep-mod-bell-panel{position:fixed;top:64px;right:12px;left:12px;width:auto;max-width:none;}}'
        ].join('');
        document.head.appendChild(style);
    }

    function showToastAlert(item) {
        if (!item) return;
        const msg = (item.title ? item.title + ': ' : '') + (item.message || '');
        if (window.EModal && typeof window.EModal.toast === 'function') {
            window.EModal.toast({ type: 'info', title: 'Notifikasi Baru', message: item.title || msg });
            return;
        }
        let toast = document.getElementById('epModLiveToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'epModLiveToast';
            toast.style.cssText = 'position:fixed;bottom:18px;right:18px;max-width:340px;z-index:10060;background:#0f172a;color:#fff;padding:12px 15px;border-radius:12px;box-shadow:0 14px 36px rgba(15,23,42,.26);font-size:12.5px;line-height:1.45;cursor:pointer;';
            document.body.appendChild(toast);
        }
        toast.innerHTML = '<div style="font-weight:700;margin-bottom:2px;">🔔 ' + escapeHtml(item.title || 'Notifikasi Baru') + '</div><div style="opacity:.9;">' + escapeHtml(String(item.message || '').slice(0, 110)) + '</div>';
        toast.style.display = 'block';
        toast.onclick = () => {
            toast.style.display = 'none';
            togglePanel(true);
        };
        clearTimeout(toast._t);
        toast._t = setTimeout(() => { toast.style.display = 'none'; }, 5500);
    }

    function renderList() {
        const listEl = document.getElementById('epModBellList');
        const badgeEl = document.getElementById('epModBellBadge');
        if (badgeEl) {
            if (STATE.unreadCount > 0) {
                badgeEl.style.display = 'inline-block';
                badgeEl.textContent = STATE.unreadCount > 99 ? '99+' : String(STATE.unreadCount);
            } else {
                badgeEl.style.display = 'none';
            }
        }
        if (!listEl) return;

        const filtered = STATE.filterScope === 'module' && STATE.moduleSlug && STATE.moduleSlug !== 'eportal'
            ? STATE.items.filter(it => String(it.source_module || '') === STATE.moduleSlug)
            : STATE.items;

        if (!filtered.length) {
            listEl.innerHTML = '<div style="padding:28px 16px;text-align:center;color:#94a3b8;font-size:12.5px;">Belum ada notifikasi' + (STATE.filterScope === 'module' ? ' di modul ini.' : '.') + '</div>';
            return;
        }

        listEl.innerHTML = filtered.map(it => {
            const isUnread = parseInt(it.is_read, 10) === 0;
            const modKey = String(it.source_module || '').toLowerCase();
            const modLabel = MODULE_LABELS[modKey] || (modKey ? modKey : 'Sistem');
            const linkHref = resolveLink(it.link_url);
            const cid = parseInt(it.campaign_id, 10);
            return '<div class="ep-mod-bell-item ' + (isUnread ? 'unread' : '') + '" data-cid="' + cid + '" data-href="' + escapeHtml(linkHref) + '">' +
                '<div style="width:32px;height:32px;border-radius:9px;background:' + (isUnread ? '#dbeafe' : '#f1f5f9') + ';color:' + (isUnread ? '#1d4ed8' : '#64748b') + ';display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:15px;">🔔</div>' +
                '<div style="flex:1;min-width:0;">' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
                        '<span class="ep-mod-bell-tag">' + escapeHtml(modLabel) + '</span>' +
                        (isUnread ? '<span style="width:7px;height:7px;border-radius:50%;background:#2563eb;flex-shrink:0;"></span>' : '') +
                    '</div>' +
                    '<div style="font-size:12.5px;font-weight:700;color:#0f172a;line-height:1.35;">' + escapeHtml(it.title) + '</div>' +
                    '<div style="font-size:12px;color:#475569;margin-top:2px;line-height:1.4;white-space:pre-line;">' + escapeHtml(it.message) + '</div>' +
                    '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:5px;font-size:11px;color:#94a3b8;">' +
                        '<span>🕒 ' + escapeHtml(formatDate(it.created_at)) + '</span>' +
                        (linkHref ? '<span style="color:#1d4ed8;font-weight:700;">' + escapeHtml(it.link_label || 'Buka') + ' →</span>' : '') +
                    '</div>' +
                '</div>' +
            '</div>';
        }).join('');
    }

    async function markRead(campaignId, markAll) {
        const token = getActiveToken();
        if (!token) return;
        try {
            await fetch(STATE.baseUrl + 'api/notifications.php?action=mark_read', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + token
                },
                body: JSON.stringify(markAll ? { all: true } : { campaign_id: campaignId })
            });
            if (markAll) {
                STATE.items = STATE.items.map(it => Object.assign({}, it, { is_read: 1 }));
                STATE.unreadCount = 0;
            } else {
                STATE.items = STATE.items.map(it => parseInt(it.campaign_id, 10) === campaignId ? Object.assign({}, it, { is_read: 1 }) : it);
                STATE.unreadCount = STATE.items.filter(it => parseInt(it.is_read, 10) === 0).length;
            }
            renderList();
        } catch (e) {}
    }

    async function fetchInbox(force) {
        const token = getActiveToken();
        if (!token) return;
        const now = Date.now();
        if (!force && (now - STATE.lastFetchAt) < 8000) return;
        STATE.lastFetchAt = now;

        try {
            const res = await fetch(STATE.baseUrl + 'api/notifications.php?action=inbox', {
                headers: { 'Authorization': 'Bearer ' + token },
                cache: 'no-store'
            });
            const json = await res.json();
            if (!json || !json.success || !json.data) return;

            const items = Array.isArray(json.data.recent_items) ? json.data.recent_items : [];
            const prevKnown = STATE.knownIds;
            const nextKnown = {};
            let newestUnread = null;

            items.forEach(it => {
                const cid = String(it.campaign_id);
                nextKnown[cid] = true;
                if (prevKnown && !prevKnown[cid] && parseInt(it.is_read, 10) === 0 && !newestUnread) {
                    newestUnread = it;
                }
            });

            STATE.knownIds = nextKnown;
            STATE.items = items;
            STATE.unreadCount = parseInt(json.data.unread_count || 0, 10);
            renderList();

            if (newestUnread) {
                showToastAlert(newestUnread);
            }
        } catch (e) {}
    }

    function positionPanel() {
        const panel = document.getElementById('epModBellPanel');
        const btn = document.getElementById('epModBellBtn');
        if (!panel || !btn) return;
        const rect = btn.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
        const vh = window.innerHeight || document.documentElement.clientHeight || 768;

        if (vw <= 640) {
            panel.style.top = Math.max(12, Math.min(rect.bottom + 10, vh - 220)) + 'px';
            panel.style.left = '12px';
            panel.style.right = '12px';
            panel.style.width = 'auto';
            return;
        }

        const panelWidth = Math.min(360, vw - 24);
        const top = Math.max(12, Math.min(rect.bottom + 10, vh - 180));
        const left = Math.max(12, Math.min(rect.right - panelWidth, vw - panelWidth - 12));
        panel.style.width = panelWidth + 'px';
        panel.style.top = top + 'px';
        panel.style.left = left + 'px';
        panel.style.right = 'auto';
    }

    function togglePanel(forceOpen) {
        const panel = document.getElementById('epModBellPanel');
        if (!panel) return;
        STATE.panelOpen = typeof forceOpen === 'boolean' ? forceOpen : !STATE.panelOpen;
        panel.style.display = STATE.panelOpen ? 'block' : 'none';
        if (STATE.panelOpen) {
            positionPanel();
            fetchInbox(true);
            renderList();
        }
    }

    function mountInto(containerEl, prependMode) {
        if (!containerEl || document.getElementById('epModBellWrap')) return;
        ensureStyles();

        // Bersihkan panel lama jika SPA baru saja merender ulang halaman
        const oldPanel = document.getElementById('epModBellPanel');
        if (oldPanel && oldPanel.parentNode) {
            oldPanel.parentNode.removeChild(oldPanel);
        }
        STATE.panelOpen = false;

        const wrap = document.createElement('div');
        wrap.id = 'epModBellWrap';
        wrap.className = 'ep-mod-bell-wrap';
        const showModuleTab = STATE.moduleSlug && STATE.moduleSlug !== 'eportal';
        const modLabel = MODULE_LABELS[STATE.moduleSlug] || 'Modul Ini';

        wrap.innerHTML =
            '<button type="button" id="epModBellBtn" class="ep-mod-bell-btn" title="Notifikasi Proses">' +
                '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                    '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>' +
                    '<path d="M13.73 21a2 2 0 0 1-3.46 0"/>' +
                '</svg>' +
                '<span id="epModBellBadge" class="ep-mod-bell-badge">0</span>' +
            '</button>';

        // Pasang panel langsung ke document.body (position:fixed, z-index:99999) agar tidak pernah tertindih stacking context/card
        const panel = document.createElement('div');
        panel.id = 'epModBellPanel';
        panel.className = 'ep-mod-bell-panel';
        panel.innerHTML =
            '<div class="ep-mod-bell-head">' +
                '<div style="font-size:13px;font-weight:800;color:#0f172a;">🔔 Notifikasi Proses</div>' +
                '<button type="button" id="epModBellMarkAll" style="border:none;background:none;color:#1d4ed8;font-size:11.5px;font-weight:700;cursor:pointer;padding:2px 4px;">Tandai Dibaca</button>' +
            '</div>' +
            (showModuleTab
                ? '<div class="ep-mod-bell-tabs">' +
                    '<button type="button" class="ep-mod-bell-tab active" data-bell-scope="all">Semua</button>' +
                    '<button type="button" class="ep-mod-bell-tab" data-bell-scope="module">' + escapeHtml(modLabel) + '</button>' +
                  '</div>'
                : '') +
            '<div id="epModBellList" class="ep-mod-bell-list"><div style="padding:20px;text-align:center;color:#94a3b8;font-size:12px;">Memuat notifikasi...</div></div>';
        document.body.appendChild(panel);

        if (prependMode) {
            containerEl.insertBefore(wrap, containerEl.firstChild);
        } else {
            containerEl.appendChild(wrap);
        }

        const btn = document.getElementById('epModBellBtn');
        if (btn) {
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                togglePanel();
            });
        }

        const markAllBtn = document.getElementById('epModBellMarkAll');
        if (markAllBtn) {
            markAllBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                markRead(0, true);
            });
        }

        panel.querySelectorAll('[data-bell-scope]').forEach(tab => {
            tab.addEventListener('click', (ev) => {
                ev.stopPropagation();
                STATE.filterScope = tab.getAttribute('data-bell-scope') || 'all';
                panel.querySelectorAll('[data-bell-scope]').forEach(t => t.classList.toggle('active', t === tab));
                renderList();
            });
        });

        const listEl = document.getElementById('epModBellList');
        if (listEl) {
            listEl.addEventListener('click', (ev) => {
                const row = ev.target.closest('.ep-mod-bell-item');
                if (!row) return;
                const cid = parseInt(row.getAttribute('data-cid') || '0', 10);
                const href = row.getAttribute('data-href') || '';
                if (cid > 0) markRead(cid, false);
                if (href) {
                    togglePanel(false);
                    if (href.indexOf('#/') !== -1 && window.location.href.indexOf('/modules/' + STATE.moduleSlug + '/') !== -1 && href.indexOf('/modules/' + STATE.moduleSlug + '/') !== -1) {
                        const hashIdx = href.indexOf('#');
                        window.location.hash = href.slice(hashIdx);
                    } else if (/^#/.test(href)) {
                        window.location.hash = href;
                    } else {
                        const tok = getActiveToken();
                        let dest = href;
                        if (tok && dest.indexOf('/modules/') !== -1 && dest.indexOf('token=') === -1) {
                            const hashParts = dest.split('#');
                            const sep = hashParts[0].indexOf('?') === -1 ? '?' : '&';
                            dest = hashParts[0] + sep + 'token=' + encodeURIComponent(tok) + (hashParts[1] ? '#' + hashParts[1] : '');
                        }
                        window.location.href = dest;
                    }
                }
            });
        }

        if (!STATE.boundDocClick) {
            STATE.boundDocClick = true;
            document.addEventListener('click', (ev) => {
                const w = document.getElementById('epModBellWrap');
                const p = document.getElementById('epModBellPanel');
                const insideWrap = w && w.contains(ev.target);
                const insidePanel = p && p.contains(ev.target);
                if (STATE.panelOpen && !insideWrap && !insidePanel) {
                    togglePanel(false);
                }
            });
            window.addEventListener('resize', () => {
                if (STATE.panelOpen) positionPanel();
            });
            window.addEventListener('scroll', () => {
                if (STATE.panelOpen) positionPanel();
            }, true);
        }
        // Render badge & daftar notifikasi segera jika data sudah ada di STATE (misal saat perpindahan halaman SPA)
        renderList();
        fetchInbox(false);
    }

    function autoInit(customOpts) {
        const opts = customOpts || {};
        const ctx = detectContext();
        STATE.baseUrl = opts.baseUrl || ctx.baseUrl;
        STATE.moduleSlug = opts.moduleSlug || ctx.slug;

        const targetContainer = opts.container
            || document.querySelector('.admin-topbar-right, .ea-topbar-right, .acad-topbar-right, .ex-topbar-right, .sp-topbar-right, .pf-topbar-right, .sch-topbar-right');
        if (targetContainer) {
            targetContainer.style.display = 'inline-flex';
            targetContainer.style.alignItems = 'center';
            targetContainer.style.gap = '10px';
            mountInto(targetContainer, opts.prepend !== false);
        }

        if (!STATE.initialized) {
            STATE.initialized = true;
            setTimeout(() => fetchInbox(true), 250);
            window.addEventListener('focus', () => fetchInbox(false));
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') fetchInbox(false);
            });
            window.addEventListener('eportal:inbox-updated', (ev) => {
                if (ev && ev.detail && Array.isArray(ev.detail.recent_items)) {
                    STATE.items = ev.detail.recent_items;
                    STATE.unreadCount = parseInt(ev.detail.unread_count || 0, 10);
                    renderList();
                }
            });
            STATE.pollTimer = setInterval(() => {
                if (document.visibilityState === 'visible') fetchInbox(true);
            }, 25000);
        }
    }

    window.EPortalModuleBell = {
        init: autoInit,
        mountInto: mountInto,
        refresh: () => fetchInbox(true),
        toggle: togglePanel
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => autoInit());
    } else {
        autoInit();
    }
})(window, document);
