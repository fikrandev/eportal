/**
 * Shared Per-Module RBAC Runtime & Matrix Settings UI
 * Used across all E-Portal modules (E-Academic, E-Absen, E-Examination, E-Graduation,
 * E-Performance, E-Sarpras, E-Schedule, E-Xam Card).
 */
window.ModuleRBAC = {
    moduleKey: '',
    baseUrl: '',
    token: '',
    data: null,
    _matrixState: null,
    _viewOnlyObserver: null,
    _viewOnlyTimer: null,

    init(options) {
        this.moduleKey = options.moduleKey || '';
        this.baseUrl = options.baseUrl || '/';
        this.token = options.token || '';
        this.data = options.rbac || null;
        this._injectStyles();
    },

    isSuperadmin() {
        return !!(this.data && this.data.is_superadmin);
    },

    canView(menuKey) {
        if (!this.data) return true;
        if (this.data.is_superadmin) return true;
        const m = this.data.menus && this.data.menus[menuKey];
        return !!(m && m.view);
    },

    canEdit(menuKey) {
        if (!this.data) return true;
        if (this.data.is_superadmin) return true;
        const m = this.data.menus && this.data.menus[menuKey];
        return !!(m && m.edit);
    },

    getScope(menuKey) {
        if (!this.data || this.data.is_superadmin) return 'all';
        const m = this.data.menus && this.data.menus[menuKey];
        return (m && m.scope) ? m.scope : 'all';
    },

    canManageAccess() {
        if (!this.data) return false;
        return !!(this.data.is_superadmin || this.data.can_manage_rbac);
    },

    isHomeroom() {
        return !!(this.data && this.data.is_homeroom);
    },

    homeroomClasses() {
        return (this.data && Array.isArray(this.data.homeroom_classes)) ? this.data.homeroom_classes : [];
    },

    /**
     * Enforce visual View-Only banner & hide mutation buttons inside a module view when user only has View permission.
     */
    applyViewOnlyGuard($container, menuKey) {
        if (!$container || !$container.length) return;
        if (this._viewOnlyObserver) {
            try { this._viewOnlyObserver.disconnect(); } catch (e) {}
            this._viewOnlyObserver = null;
        }
        if (this._viewOnlyTimer) {
            clearTimeout(this._viewOnlyTimer);
            this._viewOnlyTimer = null;
        }

        const canEdit = this.canEdit(menuKey);
        const scope = this.getScope(menuKey);

        $container.find('.mrbac-readonly-banner').remove();
        if (!canEdit && this.canView(menuKey)) {
            let scopeNote = '';
            if (scope === 'self') scopeNote = ' • Cakupan: <strong>Data Diri Sendiri</strong>';
            if (scope === 'homeroom') {
                const cls = this.homeroomClasses().join(', ');
                scopeNote = ` • Cakupan: <strong>Khusus Wali Kelas (${this._esc(cls || '-')})</strong>`;
            }
            $container.prepend(`
                <div class="mrbac-readonly-banner">
                    <span>👁️ <strong>Mode Lihat Saja (View Only)</strong> — Anda dapat melihat data pada halaman ini namun tidak dapat menambah, mengubah, atau menghapus data.${scopeNote}</span>
                </div>
            `);
            $container.addClass('mrbac-view-only');

            const mutatorTextRe = /(tambah|buat baru|simpan|hapus|delete|edit|ubah|import|impor|tarik|sinkron|\bsync\b|upload|unggah|reset|generate|terbitkan|aktifkan|nonaktifkan|setuju|approve|tolak|selesai|kunci|unlock|verifikasi|kirim|mutasi|pulihkan|restore|tetapkan|plotting|salin jadwal|pengaturan|setting|set semua)/i;
            const mutatorActionRe = /(import|bulkdelete|delete|hapus|create|save|simpan|update|sync|tarik|upload|reset|generate|approve|reject|verify|publish)/i;
            const readOnlySafeRe = /(export|ekspor|cetak|print|download|unduh|pdf|excel|filter|cari|search|tampilkan|lihat|detail|preview|refresh|muat ulang|tutup|close|batal|cancel|kembali|back|salin link)/i;

            // Hide obvious mutation buttons & bulk selection checkboxes while keeping view/filter/export/print controls intact
            const hideMutators = () => {
                $container.find('button, a.btn, input[type="submit"]').each(function() {
                    const $el = $(this);
                    if ($el.closest('.mrbac-keep, .mrbac-readonly-banner, .mrbac-tabs, .sp-pagination, .pagination').length) return;
                    const txt = ($el.text() || $el.val() || '').trim().toLowerCase();
                    const title = ($el.attr('title') || '').trim().toLowerCase();
                    const aria = ($el.attr('aria-label') || '').trim().toLowerCase();
                    const onclick = ($el.attr('onclick') || '').trim().toLowerCase();
                    const id = ($el.attr('id') || '').trim().toLowerCase();
                    const combined = txt + ' ' + title + ' ' + aria;
                    const isReadOnlySafe = readOnlySafeRe.test(combined);
                    const isMutator = mutatorTextRe.test(combined) || mutatorActionRe.test(onclick + ' ' + id);
                    if (isMutator && !isReadOnlySafe) {
                        $el.attr('data-mrbac-hidden', '1').hide();
                    }
                });

                // Hide bulk-action checkboxes in View Only tables
                $container.find('input[type="checkbox"][onchange*="BulkDelete"], input[type="checkbox"][id^="selectAll"], .sch-kelas-checkbox, .kelas-checkbox, .sch-guru-checkbox, .ks-guru-cb, .bulk-checkbox').each(function() {
                    const $cb = $(this);
                    if ($cb.closest('.mrbac-keep, .mrbac-readonly-banner').length) return;
                    $cb.attr('data-mrbac-hidden', '1').hide();
                    const $cell = $cb.closest('th, td');
                    if ($cell.length && $cell.text().trim() === '' && $cell.children().length === 1) {
                        $cell.attr('data-mrbac-hidden', '1').hide();
                    }
                });
            };

            hideMutators();
            setTimeout(hideMutators, 350);
            setTimeout(hideMutators, 900);

            if (typeof MutationObserver !== 'undefined' && $container[0]) {
                const self = this;
                this._viewOnlyObserver = new MutationObserver(() => {
                    if (self._viewOnlyTimer) clearTimeout(self._viewOnlyTimer);
                    self._viewOnlyTimer = setTimeout(hideMutators, 60);
                });
                this._viewOnlyObserver.observe($container[0], { childList: true, subtree: true });
            }
        } else {
            $container.removeClass('mrbac-view-only');
            $container.find('[data-mrbac-hidden="1"]').removeAttr('data-mrbac-hidden').show();
        }
    },

    _api(action, opts = {}) {
        const url = `${this.baseUrl}api/module_rbac_api.php?module=${encodeURIComponent(this.moduleKey)}&action=${encodeURIComponent(action)}`;
        const ajaxOpts = {
            url,
            method: opts.method || 'GET',
            headers: { 'Authorization': 'Bearer ' + this.token },
            dataType: 'json'
        };
        if (opts.data) {
            ajaxOpts.contentType = 'application/json';
            ajaxOpts.data = JSON.stringify(opts.data);
        }
        return $.ajax(ajaxOpts);
    },

    _toast(type, title, message) {
        if (window.EModal && typeof EModal.toast === 'function') {
            EModal.toast({ type, title, message });
        } else {
            alert((title ? title + ': ' : '') + message);
        }
    },

    _esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    /**
     * Render full Per-Module Akses Role Matrix & User Role Assignment page inside any module container.
     */
    renderAccessPage($container, options = {}) {
        const self = this;
        const extraTabHtml = options.extraTabHtml || '';
        const extraTabLabel = options.extraTabLabel || '';
        const onExtraTabOpen = options.onExtraTabOpen || null;

        if (!this.canManageAccess()) {
            $container.html(`
                <div class="mrbac-card" style="padding:36px; text-align:center;">
                    <h3 style="margin:0 0 8px; color:#991b1b;">Akses Ditolak</h3>
                    <p style="margin:0; color:#64748b;">Hanya Superadmin atau Admin yang diberi hak akses yang dapat mengubah pengaturan Akses Role modul ini.</p>
                </div>
            `);
            return;
        }

        $container.html(`
            <div class="mrbac-card">
                <div class="mrbac-header">
                    <div>
                        <h3 style="margin:0; font-size:1.15rem; font-weight:800; color:#0f172a;">Akses Role — <span id="mrbacModName">${this._esc(this.moduleKey)}</span></h3>
                        <p style="margin:4px 0 0; font-size:0.84rem; color:#64748b;">Atur hak akses <strong>View</strong>, <strong>Edit</strong>, serta perlakuan khusus (<strong>Semua Data</strong> / <strong>Diri Sendiri</strong> / <strong>Khusus Wali Kelas</strong>) untuk tiap role pada modul ini.</p>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" class="mrbac-btn mrbac-btn-outline" id="mrbacBtnAddRole">+ Tambah Role Kustom</button>
                        <button type="button" class="mrbac-btn mrbac-btn-primary" id="mrbacBtnSaveMatrix">💾 Simpan Matriks Akses</button>
                    </div>
                </div>
                <div class="mrbac-tabs">
                    <button type="button" class="mrbac-tab active" data-tab="matrix">Matriks Hak Akses Role</button>
                    <button type="button" class="mrbac-tab" data-tab="users">Penetapan Role Akun (PTK)</button>
                    <button type="button" class="mrbac-tab" data-tab="students" id="mrbacTabStudents" style="display:none;">Akses Murid <span id="mrbacStuCountBadge" style="background:#dbeafe; color:#1d4ed8; font-size:0.72rem; padding:1px 7px; border-radius:999px; margin-left:4px;">0</span></button>
                    ${extraTabLabel ? `<button type="button" class="mrbac-tab" data-tab="extra">${this._esc(extraTabLabel)}</button>` : ''}
                </div>
                <div class="mrbac-body">
                    <div id="mrbacPaneMatrix"><div style="padding:32px; text-align:center; color:#64748b;">Memuat matriks hak akses...</div></div>
                    <div id="mrbacPaneUsers" style="display:none;"></div>
                    <div id="mrbacPaneStudents" style="display:none;"></div>
                    ${extraTabLabel ? `<div id="mrbacPaneExtra" style="display:none;">${extraTabHtml}</div>` : ''}
                </div>
            </div>
        `);

        $container.find('.mrbac-tab').on('click', function() {
            const tab = $(this).data('tab');
            $container.find('.mrbac-tab').removeClass('active');
            $(this).addClass('active');
            $('#mrbacPaneMatrix').toggle(tab === 'matrix');
            $('#mrbacPaneUsers').toggle(tab === 'users');
            $('#mrbacPaneStudents').toggle(tab === 'students');
            $('#mrbacPaneExtra').toggle(tab === 'extra');
            $('#mrbacBtnSaveMatrix').toggle(tab === 'matrix');
            if (tab === 'extra' && typeof onExtraTabOpen === 'function') {
                onExtraTabOpen($('#mrbacPaneExtra'));
            }
        });

        $('#mrbacBtnAddRole').on('click', () => self._openRoleFormModal(null, () => self._loadMatrix()));
        $('#mrbacBtnSaveMatrix').on('click', () => self._saveMatrix());

        this._loadMatrix();
    },

    _loadMatrix() {
        const self = this;
        this._api('matrix').done(res => {
            if (!res.success) {
                self._toast('danger', 'Gagal', res.message || 'Gagal memuat matriks.');
                return;
            }
            self._matrixState = res.data;
            $('#mrbacModName').text(res.data.module_name || self.moduleKey);
            self._renderMatrixTable();
            self._renderUsersTable();
            if (res.data.supports_students) {
                $('#mrbacTabStudents').show();
                $('#mrbacStuCountBadge').text((res.data.students_assigned || []).length);
                self._renderStudentsPane();
            } else {
                $('#mrbacTabStudents').hide();
            }
        }).fail(xhr => {
            const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal memuat data akses role.';
            $('#mrbacPaneMatrix').html(`<div style="padding:24px; color:#b91c1c;">${self._esc(msg)}</div>`);
        });
    },

    _renderMatrixTable() {
        const self = this;
        const st = this._matrixState;
        if (!st) return;
        const menus = st.menus || [];
        const roles = st.roles || [];

        const scopeLabels = {
            all: 'Semua Data',
            self: 'Diri Sendiri',
            homeroom: 'Khusus Wali Kelas'
        };

        // Header Row 1: Menu + each Role (colspan 3: View, Edit, Cakupan)
        const roleHeaders1 = roles.map(r => {
            const lockBadge = r.is_locked ? '' : `
                <button type="button" class="mrbac-role-mini-btn" title="Edit Role" onclick="ModuleRBAC._editRoleById(${r.id})">✏️</button>
                <button type="button" class="mrbac-role-mini-btn danger" title="Hapus Role" onclick="ModuleRBAC._deleteRoleById(${r.id}, '${self._esc(r.nama)}')">🗑️</button>
            `;
            return `<th colspan="3" class="mrbac-role-th">
                <div style="display:flex; align-items:center; justify-content:center; gap:6px;">
                    <span>${self._esc(r.nama)}</span>
                    ${lockBadge}
                </div>
            </th>`;
        }).join('');

        const roleHeaders2 = roles.map(() => `
            <th class="mrbac-sub-th">View</th>
            <th class="mrbac-sub-th">Edit</th>
            <th class="mrbac-sub-th">Cakupan / Keterangan</th>
        `).join('');

        const bodyRows = menus.map(m => {
            const allowedScopes = m.scopes || ['all'];
            const cells = roles.map(r => {
                const p = (r.permissions && r.permissions[m.key]) ? r.permissions[m.key] : { can_view: 0, can_edit: 0, data_scope: 'all' };
                const checkedView = p.can_view ? 'checked' : '';
                const checkedEdit = p.can_edit ? 'checked' : '';
                const curScope = allowedScopes.includes(p.data_scope) ? p.data_scope : allowedScopes[0];

                let scopeControl = '<span class="mrbac-scope-fixed">Semua</span>';
                if (allowedScopes.length > 1) {
                    const opts = allowedScopes.map(sc => `<option value="${sc}" ${curScope === sc ? 'selected' : ''}>${scopeLabels[sc] || sc}</option>`).join('');
                    scopeControl = `<select class="mrbac-scope-select" data-role="${r.id}" data-menu="${m.key}">${opts}</select>`;
                }

                return `
                    <td class="mrbac-chk-td">
                        <input type="checkbox" class="mrbac-chk mrbac-chk-view" data-role="${r.id}" data-menu="${m.key}" ${checkedView}>
                    </td>
                    <td class="mrbac-chk-td">
                        <input type="checkbox" class="mrbac-chk mrbac-chk-edit" data-role="${r.id}" data-menu="${m.key}" ${checkedEdit}>
                    </td>
                    <td class="mrbac-scope-td">${scopeControl}</td>
                `;
            }).join('');

            const hintHtml = m.hint ? `<div class="mrbac-menu-hint">${self._esc(m.hint)}</div>` : '';
            return `
                <tr>
                    <td class="mrbac-menu-td">
                        <div class="mrbac-menu-name">${self._esc(m.label)}</div>
                        <div class="mrbac-menu-group">${self._esc(m.group || '')}</div>
                        ${hintHtml}
                    </td>
                    ${cells}
                </tr>
            `;
        }).join('');

        $('#mrbacPaneMatrix').html(`
            <div class="mrbac-info-strip">
                <strong>Catatan Perlakuan Khusus:</strong>
                <span><strong>Edit</strong> otomatis mengaktifkan <strong>View</strong>.</span> •
                <span><strong>Diri Sendiri</strong> membatasi data hanya milik guru tersebut.</span> •
                <span><strong>Khusus Wali Kelas</strong> hanya menampilkan menu &amp; data kelas yang diampu jika guru tersebut tercatat sebagai Wali Kelas di Data Kelas.</span> •
                <span><strong>Super Admin</strong> selalu memiliki akses penuh ke semua menu.</span>
            </div>
            <div class="mrbac-table-wrap">
                <table class="mrbac-table">
                    <thead>
                        <tr>
                            <th rowspan="2" class="mrbac-menu-th">Menu</th>
                            ${roleHeaders1}
                        </tr>
                        <tr>
                            ${roleHeaders2}
                        </tr>
                    </thead>
                    <tbody>
                        ${bodyRows}
                    </tbody>
                </table>
            </div>
        `);

        // Checkbox coupling: checking Edit auto-checks View; unchecking View auto-unchecks Edit
        $('#mrbacPaneMatrix').off('change.mrbac').on('change.mrbac', '.mrbac-chk-edit', function() {
            const roleId = $(this).data('role');
            const menuKey = $(this).data('menu');
            if (this.checked) {
                $(`.mrbac-chk-view[data-role="${roleId}"][data-menu="${menuKey}"]`).prop('checked', true);
            }
        }).on('change.mrbac', '.mrbac-chk-view', function() {
            const roleId = $(this).data('role');
            const menuKey = $(this).data('menu');
            if (!this.checked) {
                $(`.mrbac-chk-edit[data-role="${roleId}"][data-menu="${menuKey}"]`).prop('checked', false);
            }
        });
    },

    _saveMatrix() {
        const self = this;
        const st = this._matrixState;
        if (!st) return;

        const matrix = {};
        (st.roles || []).forEach(r => {
            matrix[r.id] = {};
            (st.menus || []).forEach(m => {
                const $v = $(`.mrbac-chk-view[data-role="${r.id}"][data-menu="${m.key}"]`);
                const $e = $(`.mrbac-chk-edit[data-role="${r.id}"][data-menu="${m.key}"]`);
                const $s = $(`.mrbac-scope-select[data-role="${r.id}"][data-menu="${m.key}"]`);
                const canEdit = $e.is(':checked') ? 1 : 0;
                const canView = (canEdit || $v.is(':checked')) ? 1 : 0;
                const scope = $s.length ? $s.val() : ((m.scopes && m.scopes[0]) || 'all');
                matrix[r.id][m.key] = { can_view: canView, can_edit: canEdit, data_scope: scope };
            });
        });

        const $btn = $('#mrbacBtnSaveMatrix');
        $btn.prop('disabled', true).text('Menyimpan...');
        this._api('save_matrix', { method: 'POST', data: { matrix } }).done(res => {
            self._toast('success', 'Tersimpan', res.message || 'Matriks hak akses berhasil disimpan.');
            self._loadMatrix();
        }).fail(xhr => {
            const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal menyimpan matriks.';
            self._toast('danger', 'Gagal', msg);
        }).always(() => {
            $btn.prop('disabled', false).text('💾 Simpan Matriks Akses');
        });
    },

    _renderUsersTable() {
        const self = this;
        const st = this._matrixState;
        if (!st) return;
        const roles = st.roles || [];
        const users = st.users || [];

        const roleOpts = (selectedId) => {
            return `<option value="0" ${!selectedId ? 'selected' : ''}>-- Default (Otomatis sesuai Role Portal) --</option>` +
                roles.map(r => `<option value="${r.id}" ${Number(selectedId) === Number(r.id) ? 'selected' : ''}>${self._esc(r.nama)}</option>`).join('');
        };

        const rows = users.map((u, idx) => {
            const isSuper = u.portal_role === 'superadmin';
            const homeroomBadges = (u.homeroom_classes || []).length
                ? u.homeroom_classes.map(c => `<span class="mrbac-pill-wali">Wali ${self._esc(c)}</span>`).join(' ')
                : '<span style="color:#94a3b8; font-size:0.78rem;">-</span>';
            const roleControl = isSuper
                ? '<span class="mrbac-pill-super">Super Admin (Full)</span>'
                : `<select class="mrbac-user-role-sel" data-uid="${u.id}">${roleOpts(u.assigned_role_id)}</select>`;
            return `
                <tr data-search="${self._esc((u.nama_lengkap + ' ' + u.username + ' ' + (u.jabatan || '')).toLowerCase())}">
                    <td>${idx + 1}</td>
                    <td>
                        <strong>${self._esc(u.nama_lengkap)}</strong>
                        <div style="font-size:0.78rem; color:#64748b;">${self._esc(u.username)} • ${self._esc(u.jabatan || u.portal_role || '-')}</div>
                    </td>
                    <td>${homeroomBadges}</td>
                    <td>${roleControl}</td>
                </tr>
            `;
        }).join('');

        $('#mrbacPaneUsers').html(`
            <div style="margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <input type="text" id="mrbacUserSearch" class="mrbac-search-input" placeholder="Cari nama guru / staf / username...">
                <div style="font-size:0.82rem; color:#64748b;">Total PTK aktif: <strong>${users.length}</strong></div>
            </div>
            <div class="mrbac-table-wrap">
                <table class="mrbac-table">
                    <thead>
                        <tr>
                            <th style="width:48px;">No</th>
                            <th>Nama &amp; Jabatan</th>
                            <th style="width:180px;">Status Wali Kelas</th>
                            <th style="width:280px;">Role pada Modul Ini</th>
                        </tr>
                    </thead>
                    <tbody id="mrbacUsersTbody">${rows}</tbody>
                </table>
            </div>
        `);

        $('#mrbacUserSearch').on('input', function() {
            const q = ($(this).val() || '').trim().toLowerCase();
            $('#mrbacUsersTbody tr').each(function() {
                $(this).toggle(!q || String($(this).data('search') || '').includes(q));
            });
        });

        $('#mrbacUsersTbody').off('change.mrbacUser').on('change.mrbacUser', '.mrbac-user-role-sel', function() {
            const $sel = $(this);
            const uid = Number($sel.data('uid'));
            const roleId = Number($sel.val());
            $sel.prop('disabled', true);
            self._api('assign_user', { method: 'POST', data: { user_id: uid, role_id: roleId } }).done(res => {
                self._toast('success', 'Berhasil', res.message || 'Role pengguna diperbarui.');
            }).fail(xhr => {
                const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal mengubah role pengguna.';
                self._toast('danger', 'Gagal', msg);
                self._loadMatrix();
            }).always(() => {
                $sel.prop('disabled', false);
            });
        });
    },

    _renderStudentsPane() {
        const self = this;
        const st = this._matrixState;
        if (!st) return;
        const roles = st.roles || [];
        const assigned = st.students_assigned || [];
        const defaultMuridRole = roles.find(r => r.slug === 'murid') || roles.find(r => !r.is_admin_role) || roles[0];
        const defaultRoleId = defaultMuridRole ? defaultMuridRole.id : 0;

        const roleOpts = (selectedId) => roles.map(r =>
            `<option value="${r.id}" ${Number(selectedId) === Number(r.id) ? 'selected' : ''}>${self._esc(r.nama)}</option>`
        ).join('');

        const assignedRows = assigned.length ? assigned.map((s, idx) => `
            <tr>
                <td>${idx + 1}</td>
                <td>
                    <strong>${self._esc(s.nama)}</strong>
                    <div style="font-size:0.78rem; color:#64748b;">NIS: ${self._esc(s.nis)}</div>
                </td>
                <td><span class="mrbac-pill-wali" style="background:#dbeafe; color:#1e40af;">${self._esc(s.kelas || '-')}</span></td>
                <td>
                    <select class="mrbac-user-role-sel mrbac-stu-role-sel" data-sid="${s.student_id}" data-nis="${self._esc(s.nis)}">
                        ${roleOpts(s.assigned_role_id)}
                    </select>
                </td>
                <td style="text-align:center;">
                    <button type="button" class="mrbac-btn mrbac-btn-outline mrbac-stu-revoke" data-sid="${s.student_id}" data-nis="${self._esc(s.nis)}" data-nama="${self._esc(s.nama)}" style="padding:5px 10px; font-size:0.78rem; color:#dc2626; border-color:#fecaca;">Cabut Akses</button>
                </td>
            </tr>
        `).join('') : `<tr><td colspan="5" style="text-align:center; padding:22px; color:#64748b;">Belum ada murid yang diberi akses modul ini. Cari nama murid di atas untuk menambahkan (misalnya Ketua Kelas).</td></tr>`;

        $('#mrbacPaneStudents').html(`
            <div class="mrbac-info-strip">
                <strong>Akses Murid (Siswa):</strong> Tambahkan murid tertentu (misalnya <em>Ketua Kelas</em> / <em>Pengurus OSIS</em>) agar dapat mengakses modul ini melalui <strong>Portal Murid</strong>. Hak <strong>View</strong> dan <strong>Edit</strong> mengikuti pengaturan role yang dipilih pada tab <em>Matriks Hak Akses Role</em> (bisa memakai role <strong>Murid</strong> atau role kustom baru).
            </div>

            <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:14px; margin-bottom:18px;">
                <div style="font-weight:700; color:#0f172a; font-size:0.9rem; margin-bottom:10px;">+ Tambah Akses Murid</div>
                <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
                    <input type="text" id="mrbacStuSearchInp" class="mrbac-search-input" style="flex:1; min-width:220px;" placeholder="Ketik Nama Murid, NIS, atau Kelas (contoh: X-1)...">
                    <select id="mrbacStuDefaultRole" class="mrbac-scope-select" style="width:220px; padding:8px 10px;">
                        ${roleOpts(defaultRoleId)}
                    </select>
                    <button type="button" class="mrbac-btn mrbac-btn-primary" id="mrbacStuSearchBtn" style="background:#2563eb; border-color:#1d4ed8;">Cari Murid</button>
                </div>
                <div id="mrbacStuSearchResults" style="display:none; max-height:240px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px; background:#fff;"></div>
            </div>

            <div style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
                <div style="font-weight:700; color:#0f172a; font-size:0.92rem;">Daftar Murid yang Memiliki Akses (${assigned.length})</div>
            </div>
            <div class="mrbac-table-wrap">
                <table class="mrbac-table">
                    <thead>
                        <tr>
                            <th style="width:48px;">No</th>
                            <th>Nama Murid &amp; NIS</th>
                            <th style="width:140px;">Kelas</th>
                            <th style="width:250px;">Role pada Modul Ini</th>
                            <th style="width:130px; text-align:center;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="mrbacStudentsTbody">${assignedRows}</tbody>
                </table>
            </div>
        `);

        const doSearchStudents = () => {
            const q = ($('#mrbacStuSearchInp').val() || '').trim();
            $('#mrbacStuSearchResults').show().html('<div style="padding:12px; text-align:center; color:#64748b; font-size:0.84rem;">Mencari data murid...</div>');
            const url = `${self.baseUrl}api/module_rbac_api.php?module=${encodeURIComponent(self.moduleKey)}&action=search_students&q=${encodeURIComponent(q)}`;
            $.ajax({
                url,
                method: 'GET',
                headers: { 'Authorization': 'Bearer ' + self.token },
                dataType: 'json'
            }).done(res => {
                const list = (res && res.data) ? res.data : [];
                if (!list.length) {
                    $('#mrbacStuSearchResults').html('<div style="padding:12px; text-align:center; color:#64748b; font-size:0.84rem;">Murid tidak ditemukan.</div>');
                    return;
                }
                const html = list.map(s => `
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 12px; border-bottom:1px solid #f1f5f9;">
                        <div>
                            <div style="font-weight:700; color:#0f172a; font-size:0.86rem;">${self._esc(s.nama)} <span style="font-weight:600; color:#2563eb; font-size:0.78rem;">(${self._esc(s.kelas || '-')})</span></div>
                            <div style="font-size:0.76rem; color:#64748b;">NIS: ${self._esc(s.nis)}${s.assigned_role_name ? ` • <strong style="color:#15803d;">Aktif: ${self._esc(s.assigned_role_name)}</strong>` : ''}</div>
                        </div>
                        <button type="button" class="mrbac-btn mrbac-btn-primary mrbac-stu-add-btn" data-sid="${s.student_id}" data-nis="${self._esc(s.nis)}" style="padding:5px 12px; font-size:0.78rem; white-space:nowrap;">${s.assigned_role_id ? 'Update Role' : '+ Beri Akses'}</button>
                    </div>
                `).join('');
                $('#mrbacStuSearchResults').html(html);
            }).fail(() => {
                $('#mrbacStuSearchResults').html('<div style="padding:12px; text-align:center; color:#dc2626; font-size:0.84rem;">Gagal mencari data murid.</div>');
            });
        };

        let stuSearchTimer;
        $('#mrbacStuSearchBtn').on('click', doSearchStudents);
        $('#mrbacStuSearchInp').on('input', function() {
            clearTimeout(stuSearchTimer);
            const val = ($(this).val() || '').trim();
            if (val.length >= 2) {
                stuSearchTimer = setTimeout(doSearchStudents, 300);
            }
        }).on('keydown', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                doSearchStudents();
            }
        });

        $('#mrbacStuSearchResults').on('click', '.mrbac-stu-add-btn', function() {
            const $btn = $(this);
            const sid = Number($btn.data('sid'));
            const nis = String($btn.data('nis') || '');
            const roleId = Number($('#mrbacStuDefaultRole').val() || 0);
            if (!roleId) {
                self._toast('warning', 'Pilih Role', 'Silakan pilih role terlebih dahulu.');
                return;
            }
            $btn.prop('disabled', true).text('Menyimpan...');
            self._api('assign_student', { method: 'POST', data: { student_id: sid, nis, role_id: roleId } }).done(res => {
                self._toast('success', 'Berhasil', res.message || 'Akses murid berhasil ditambahkan.');
                self._loadMatrix();
            }).fail(xhr => {
                const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal menambah akses murid.';
                self._toast('danger', 'Gagal', msg);
                $btn.prop('disabled', false).text('+ Beri Akses');
            });
        });

        $('#mrbacStudentsTbody').off('change.mrbacStu').on('change.mrbacStu', '.mrbac-stu-role-sel', function() {
            const $sel = $(this);
            const sid = Number($sel.data('sid'));
            const nis = String($sel.data('nis') || '');
            const roleId = Number($sel.val());
            $sel.prop('disabled', true);
            self._api('assign_student', { method: 'POST', data: { student_id: sid, nis, role_id: roleId } }).done(res => {
                self._toast('success', 'Berhasil', res.message || 'Role murid diperbarui.');
                self._loadMatrix();
            }).fail(xhr => {
                const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal mengubah role murid.';
                self._toast('danger', 'Gagal', msg);
                self._loadMatrix();
            }).always(() => {
                $sel.prop('disabled', false);
            });
        });

        $('#mrbacStudentsTbody').off('click.mrbacStuRevoke').on('click.mrbacStuRevoke', '.mrbac-stu-revoke', function() {
            const sid = Number($(this).data('sid'));
            const nis = String($(this).data('nis') || '');
            const nama = String($(this).data('nama') || 'murid ini');
            const doRevoke = () => {
                self._api('assign_student', { method: 'POST', data: { student_id: sid, nis, role_id: 0 } }).done(res => {
                    self._toast('success', 'Dicabut', res.message || 'Akses murid dicabut.');
                    self._loadMatrix();
                }).fail(xhr => {
                    const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal mencabut akses murid.';
                    self._toast('danger', 'Gagal', msg);
                });
            };
            if (window.EModal && typeof EModal.confirm === 'function') {
                EModal.confirm({
                    title: 'Cabut Akses Murid',
                    message: `Yakin mencabut akses modul E-Sarpras dari <strong>${self._esc(nama)}</strong>?`,
                    type: 'danger',
                    confirmText: 'Ya, Cabut',
                    onConfirm: doRevoke
                });
            } else if (confirm(`Cabut akses ${nama}?`)) {
                doRevoke();
            }
        });
    },

    _editRoleById(roleId) {
        const role = (this._matrixState && this._matrixState.roles || []).find(r => Number(r.id) === Number(roleId));
        if (role) this._openRoleFormModal(role, () => this._loadMatrix());
    },

    _deleteRoleById(roleId, nama) {
        const self = this;
        const doDel = () => {
            self._api('delete_role', { method: 'POST', data: { id: roleId } }).done(res => {
                self._toast('success', 'Dihapus', res.message || 'Role dihapus.');
                self._loadMatrix();
            }).fail(xhr => {
                const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal menghapus role.';
                self._toast('danger', 'Gagal', msg);
            });
        };
        if (window.EModal && typeof EModal.confirm === 'function') {
            EModal.confirm({
                title: 'Hapus Role Kustom',
                message: `Yakin menghapus role <strong>${this._esc(nama)}</strong>? Akun yang memakai role ini akan dikembalikan ke default.`,
                type: 'danger',
                confirmText: 'Ya, Hapus',
                onConfirm: doDel
            });
        } else if (confirm('Hapus role ' + nama + '?')) {
            doDel();
        }
    },

    _openRoleFormModal(role, onDone) {
        const self = this;
        const isEdit = !!role;
        const formHtml = `
            <div class="form-group" style="margin-bottom:12px;">
                <label class="form-label" style="display:block; font-weight:600; margin-bottom:5px;">Nama Role</label>
                <input type="text" id="mrbacRoleNama" class="form-input" style="width:100%;" value="${this._esc(role ? role.nama : '')}" placeholder="Contoh: Guru Piket, Waka Kurikulum, Staf TU">
            </div>
            <div class="form-group" style="margin-bottom:12px;">
                <label class="form-label" style="display:block; font-weight:600; margin-bottom:5px;">Deskripsi</label>
                <input type="text" id="mrbacRoleDesc" class="form-input" style="width:100%;" value="${this._esc(role ? (role.deskripsi || '') : '')}" placeholder="Keterangan singkat kewenangan role">
            </div>
            <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:0.88rem;">
                <input type="checkbox" id="mrbacRoleIsAdmin" ${role && role.is_admin_role ? 'checked' : ''}>
                <span>Tandai sebagai Role Admin Modul (dapat melihat semua kelas bila scope = Semua)</span>
            </label>
        `;

        const submitFn = () => {
            const nama = ($('#mrbacRoleNama').val() || '').trim();
            if (!nama) {
                self._toast('warning', 'Perhatian', 'Nama role wajib diisi.');
                return false;
            }
            self._api('save_role', {
                method: 'POST',
                data: {
                    id: role ? role.id : 0,
                    nama,
                    deskripsi: ($('#mrbacRoleDesc').val() || '').trim(),
                    is_admin_role: $('#mrbacRoleIsAdmin').is(':checked') ? 1 : 0
                }
            }).done(res => {
                if (window.EModal && EModal.closeAll) EModal.closeAll();
                self._toast('success', 'Berhasil', res.message || 'Role disimpan.');
                if (typeof onDone === 'function') onDone();
            }).fail(xhr => {
                const msg = (xhr.responseJSON && xhr.responseJSON.message) ? xhr.responseJSON.message : 'Gagal menyimpan role.';
                self._toast('danger', 'Gagal', msg);
            });
            return false;
        };

        if (window.EModal && typeof EModal.form === 'function') {
            EModal.form({
                title: isEdit ? 'Edit Role Modul' : 'Tambah Role Kustom',
                size: 'sm',
                form: formHtml,
                confirmText: 'Simpan Role',
                onConfirm: submitFn
            });
        } else {
            const nama = prompt('Nama Role Baru:', role ? role.nama : '');
            if (nama && nama.trim()) {
                self._api('save_role', { method: 'POST', data: { id: role ? role.id : 0, nama: nama.trim() } }).done(() => {
                    if (typeof onDone === 'function') onDone();
                });
            }
        }
    },

    _injectStyles() {
        if (document.getElementById('mrbacSharedStyles')) return;
        const style = document.createElement('style');
        style.id = 'mrbacSharedStyles';
        style.textContent = `
            .mrbac-card { background:#fff; border:1px solid #e2e8f0; border-radius:14px; overflow:hidden; box-shadow:0 2px 10px rgba(15,23,42,.04); }
            .mrbac-header { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:18px 22px; border-bottom:1px solid #e2e8f0; background:#f8fafc; }
            .mrbac-tabs { display:flex; gap:4px; padding:0 18px; border-bottom:1px solid #e2e8f0; background:#fff; flex-wrap:wrap; }
            .mrbac-tab { border:none; background:none; padding:12px 16px; font-weight:600; font-size:0.88rem; color:#64748b; cursor:pointer; border-bottom:2.5px solid transparent; transition:all .15s; }
            .mrbac-tab.active { color:#2563eb; border-bottom-color:#2563eb; }
            .mrbac-body { padding:18px 22px; }
            .mrbac-btn { padding:9px 15px; border-radius:9px; font-weight:600; font-size:0.85rem; cursor:pointer; border:1px solid transparent; transition:all .15s; }
            .mrbac-btn-primary { background:#16a34a; color:#fff; border-color:#15803d; }
            .mrbac-btn-primary:hover { background:#15803d; }
            .mrbac-btn-outline { background:#fff; color:#334155; border-color:#cbd5e1; }
            .mrbac-btn-outline:hover { background:#f1f5f9; }
            .mrbac-info-strip { background:#eff6ff; border:1px solid #bfdbfe; color:#1e40af; padding:10px 14px; border-radius:10px; font-size:0.82rem; line-height:1.5; margin-bottom:14px; }
            .mrbac-table-wrap { overflow-x:auto; border:1px solid #e2e8f0; border-radius:10px; }
            .mrbac-table { width:100%; border-collapse:collapse; font-size:0.85rem; min-width:680px; }
            .mrbac-table th, .mrbac-table td { border:1px solid #e2e8f0; padding:8px 10px; vertical-align:middle; }
            .mrbac-menu-th { background:#f8fafc; text-align:left; min-width:210px; color:#0f172a; font-weight:700; }
            .mrbac-role-th { background:#f1f5f9; text-align:center; color:#0f172a; font-weight:800; }
            .mrbac-sub-th { background:#f8fafc; text-align:center; font-size:0.76rem; color:#475569; font-weight:700; white-space:nowrap; }
            .mrbac-menu-td { background:#fff; }
            .mrbac-menu-name { font-weight:700; color:#0f172a; }
            .mrbac-menu-group { font-size:0.72rem; color:#64748b; text-transform:uppercase; letter-spacing:0.4px; }
            .mrbac-menu-hint { font-size:0.74rem; color:#b45309; margin-top:3px; line-height:1.35; }
            .mrbac-chk-td { text-align:center; width:52px; }
            .mrbac-chk { width:18px; height:18px; accent-color:#16a34a; cursor:pointer; }
            .mrbac-scope-td { text-align:center; min-width:155px; }
            .mrbac-scope-fixed { font-size:0.76rem; color:#64748b; }
            .mrbac-scope-select, .mrbac-user-role-sel { width:100%; padding:5px 8px; border:1px solid #cbd5e1; border-radius:7px; font-size:0.8rem; background:#fff; color:#0f172a; }
            .mrbac-search-input { padding:8px 12px; border:1px solid #cbd5e1; border-radius:8px; width:280px; max-width:100%; font-size:0.85rem; }
            .mrbac-pill-wali { display:inline-block; background:#fef3c7; color:#92400e; font-size:0.74rem; font-weight:700; padding:2px 8px; border-radius:999px; margin:1px; }
            .mrbac-pill-super { display:inline-block; background:#ede9fe; color:#6d28d9; font-size:0.76rem; font-weight:700; padding:4px 10px; border-radius:999px; }
            .mrbac-role-mini-btn { border:none; background:none; cursor:pointer; font-size:0.8rem; padding:2px 4px; border-radius:4px; }
            .mrbac-role-mini-btn:hover { background:#e2e8f0; }
            .mrbac-readonly-banner { background:#eff6ff; border:1px solid #93c5fd; color:#1d4ed8; padding:10px 14px; border-radius:10px; font-size:0.84rem; margin-bottom:14px; display:flex; align-items:center; gap:8px; }
            .mrbac-view-only [data-mrbac-hidden="1"] { display:none !important; }
        `;
        document.head.appendChild(style);
    }
};
