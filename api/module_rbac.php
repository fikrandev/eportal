<?php
/**
 * Shared Per-Module RBAC Engine (View / Edit + Scope: all | self | homeroom)
 * Works uniformly across all 8 E-Portal modules while keeping settings inside each module.
 */

require_once __DIR__ . '/config.php';

/**
 * Full catalog of menus and default Admin / Guru presets for every module.
 */
function module_rbac_catalog($moduleKey = null)
{
    static $catalog = null;
    if ($catalog === null) {
        $catalog = [
            'e-academic' => [
                'name' => 'E-Academic',
                'access_menu' => 'users',
                'menus' => [
                    ['key' => 'dashboard',        'label' => 'Dashboard',          'group' => 'Utama',       'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'sch_jam',          'label' => 'Jam Belajar',        'group' => 'Penjadwalan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'sch_mapel',        'label' => 'Mata Pelajaran',     'group' => 'Penjadwalan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'sch_kelas',        'label' => 'Data Kelas',         'group' => 'Penjadwalan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'sch_guru',         'label' => 'Data Guru',          'group' => 'Penjadwalan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'sch_distribusi',   'label' => 'Distribusi Mengajar','group' => 'Penjadwalan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self'], 'hint' => 'Mode Diri Sendiri: guru hanya melihat distribusi mengajar dirinya sendiri.'],
                    ['key' => 'sch_kesediaan',    'label' => 'Kesediaan Guru',     'group' => 'Penjadwalan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self'], 'hint' => 'Mode Diri Sendiri: guru hanya melihat kesediaan dirinya sendiri.'],
                    ['key' => 'sch_jadwal',       'label' => 'Jadwal Pelajaran',   'group' => 'Penjadwalan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'jurnal',           'label' => 'Jurnal Mengajar',    'group' => 'Akademik',    'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'absensi',          'label' => 'Absensi Siswa',      'group' => 'Akademik',    'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom'], 'hint' => 'Mode Wali Kelas: hanya tampil & bisa melihat data pada kelas yang diampu sebagai wali kelas.'],
                    ['key' => 'foto_siswa',       'label' => 'Foto Siswa',         'group' => 'Akademik',    'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom'], 'hint' => 'Mode Wali Kelas: hanya melihat foto siswa kelas walinya.'],
                    ['key' => 'absensi_guru',     'label' => 'Absensi PTK',        'group' => 'Akademik',    'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'ketidakhadiran',   'label' => 'Ketidakhadiran',     'group' => 'Akademik',    'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'piket',            'label' => 'Piket Guru',         'group' => 'Akademik',    'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'buku_penghubung',  'label' => 'Buku Penghubung',    'group' => 'Akademik',    'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom'], 'hint' => 'Mode Wali Kelas: hanya tampil & bisa melihat data pada kelas yang diampu sebagai wali kelas.'],
                    ['key' => 'ekskur',           'label' => 'Ekskur',             'group' => 'Akademik',    'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'self'], 'hint' => 'Mode Diri Sendiri: ekskur yang dibinanya. Mode Wali Kelas: hanya melihat ekskur & rekap peserta sesuai kelas walinya.'],
                    ['key' => 'karyaku',          'label' => 'Karyaku (Portofolio)','group' => 'Akademik',   'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'self'], 'hint' => 'Mode Diri Sendiri: karya pribadi & bimbingan. Mode Wali Kelas: melihat karya murid kelas walinya.'],
                    ['key' => 'agenda_sekolah',   'label' => 'Agenda Sekolah',     'group' => 'Akademik',    'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all'], 'hint' => 'Mode Diri Sendiri: hanya agenda dimana guru menjadi Penanggung Jawab.'],
                    ['key' => 'dokumen',          'label' => 'Kelola Perangkat',   'group' => 'Dokumen',     'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'laporan',          'label' => 'Laporan',            'group' => 'Laporan',     'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'laporan_jurnal',   'label' => 'Laporan Jurnal',     'group' => 'Laporan',     'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'laporan_kehadiran','label' => 'Laporan Kehadiran',  'group' => 'Laporan',     'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'homeroom']],
                    ['key' => 'laporan_piket',    'label' => 'Rekapitulasi Piket', 'group' => 'Laporan',     'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'laporan_ibadah',   'label' => 'Laporan Ibadah',     'group' => 'Laporan',     'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom'], 'hint' => 'Mode Wali Kelas: melihat laporan ibadah murid kelas walinya. Mode Diri Sendiri: melihat ibadah dirinya sendiri.'],
                    ['key' => 'laporan_annisa',   'label' => "Laporan Annisa'",    'group' => 'Laporan',     'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom'], 'hint' => "Mode Wali Kelas: rekap Annisa' siswi kelas walinya."],
                    ['key' => 'pengaturan_modul', 'label' => 'Pengaturan Modul',   'group' => 'Sistem',      'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'users',            'label' => 'Akses Modul',        'group' => 'Sistem',      'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'e-absen' => [
                'name' => 'E-Absen',
                'access_menu' => 'akses_modul',
                'menus' => [
                    ['key' => 'dashboard',   'label' => 'Dashboard',          'group' => 'Utama',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'rekap',       'label' => 'Rekap Absensi',      'group' => 'Absensi',    'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom'], 'hint' => 'Mode Wali Kelas / Diri Sendiri membatasi data rekap.'],
                    ['key' => 'mesin',       'label' => 'Mesin Fingerprint',  'group' => 'Perangkat',  'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'mapping',     'label' => 'Mapping User',       'group' => 'Perangkat',  'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'log',         'label' => 'Log Kehadiran',      'group' => 'Absensi',    'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'self']],
                    ['key' => 'wagateway',   'label' => 'WA Gateway',         'group' => 'Pengaturan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'akses_modul', 'label' => 'Akses Modul',        'group' => 'Sistem',     'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'e-examination' => [
                'name' => 'E-Examination',
                'access_menu' => 'akses_modul',
                'menus' => [
                    ['key' => 'dashboard',   'label' => 'Dashboard',          'group' => 'Utama',   'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'mapel',       'label' => 'Mata Pelajaran',     'group' => 'Master',  'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'bank_soal',   'label' => 'Bank Soal',          'group' => 'Ujian',   'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'self'], 'hint' => 'Mode Diri Sendiri: guru hanya mengelola bank soal miliknya.'],
                    ['key' => 'ujian',       'label' => 'Jadwal & Sesi Ujian','group' => 'Ujian',   'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self']],
                    ['key' => 'proktor',     'label' => 'Ruang Proktor',      'group' => 'Ujian',   'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'laporan',     'label' => 'Laporan & Nilai',    'group' => 'Laporan', 'scopes' => ['all', 'self', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom']],
                    ['key' => 'akses_modul', 'label' => 'Akses Modul',        'group' => 'Sistem',  'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'e-graduation' => [
                'name' => 'E-Graduation',
                'access_menu' => 'access',
                'menus' => [
                    ['key' => 'dashboard',         'label' => 'Dashboard',           'group' => 'Utama',     'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom']],
                    ['key' => 'accounts',          'label' => 'Data Siswa',          'group' => 'Kelulusan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'subjects',          'label' => 'Input Mapel',         'group' => 'Kelulusan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'letters',           'label' => 'Input No Surat',      'group' => 'Kelulusan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'graduation-status', 'label' => 'Penetapan Kelulusan', 'group' => 'Kelulusan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'scores',            'label' => 'Input Nilai',         'group' => 'Penilaian', 'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'homeroom'], 'hint' => 'Mode Wali Kelas: hanya melihat & menginput nilai kelas walinya.'],
                    ['key' => 'reports',           'label' => 'Laporan & SKL',       'group' => 'Laporan',   'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom']],
                    ['key' => 'reset',             'label' => 'Reset Data',          'group' => 'Sistem',    'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'access',            'label' => 'Akses Modul',         'group' => 'Sistem',    'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'e-performance' => [
                'name' => 'E-Performance',
                'access_menu' => 'akses_modul',
                'menus' => [
                    ['key' => 'dashboard',    'label' => 'Dashboard',          'group' => 'Utama',     'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'ptk',          'label' => 'Data PTK',           'group' => 'Master',    'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'siswa',        'label' => 'Data Siswa',         'group' => 'Master',    'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'homeroom']],
                    ['key' => 'periode',      'label' => 'Periode Penilaian',  'group' => 'Pengaturan','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'instrumen',    'label' => 'Instrumen & Soal',   'group' => 'Pengaturan','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'acak_penilai', 'label' => 'Acak Penilai',       'group' => 'Pengaturan','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'deskripsi',    'label' => 'Deskripsi Predikat', 'group' => 'Pengaturan','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'progress',     'label' => 'Progress Penilaian', 'group' => 'Monitoring','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'penilaian',    'label' => 'Isi Penilaian',      'group' => 'Penilaian', 'scopes' => ['all', 'self'], 'admin' => [0, 0, 'self'], 'guru' => [1, 1, 'self']],
                    ['key' => 'hasil',        'label' => 'Hasil & Rekap Semua','group' => 'Laporan',   'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'hasil_saya',   'label' => 'Hasil Penilaian Saya','group'=> 'Laporan',   'scopes' => ['all', 'self'], 'admin' => [0, 0, 'self'], 'guru' => [1, 0, 'self']],
                    ['key' => 'akses_modul',  'label' => 'Akses Modul',        'group' => 'Sistem',    'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'e-sarpras' => [
                'name' => 'E-Sarpras',
                'access_menu' => 'roles',
                'supports_students' => true,
                'menus' => [
                    ['key' => 'dashboard',      'label' => 'Dashboard',          'group' => 'Utama',     'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all'], 'murid' => [1, 0, 'all']],
                    ['key' => 'tanah',          'label' => 'Aset Tanah',         'group' => 'Aset',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'bangunan',       'label' => 'Aset Bangunan',      'group' => 'Aset',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'ruang',          'label' => 'Aset Ruangan',       'group' => 'Aset',      'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self'], 'murid' => [0, 0, 'all'], 'hint' => 'Mode Diri Sendiri: hanya melihat ruangan yang menjadi tanggung jawab (PJ).'],
                    ['key' => 'master-sarpras', 'label' => 'Master Sarpras',     'group' => 'Inventaris','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'ahp-bhp',        'label' => 'Alat',               'group' => 'Inventaris','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'angkutan',       'label' => 'Angkutan',           'group' => 'Inventaris','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'buku',           'label' => 'Buku',               'group' => 'Inventaris','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'peminjaman',     'label' => 'Peminjaman',         'group' => 'Transaksi', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'self'], 'murid' => [1, 1, 'self'], 'hint' => 'Mode Diri Sendiri: hanya melihat & mengelola peminjaman yang diajukan akun ini.'],
                    ['key' => 'perbaikan',      'label' => 'Perbaikan',          'group' => 'Transaksi', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'self'], 'murid' => [0, 0, 'self']],
                    ['key' => 'penghapusan',    'label' => 'Penghapusan',        'group' => 'Transaksi', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'sop',            'label' => 'S.O.P Sarpras',      'group' => 'Pengadaan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all'], 'murid' => [1, 0, 'all']],
                    ['key' => 'pengadaan',      'label' => 'Pengadaan Barang',   'group' => 'Pengadaan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'self'], 'murid' => [0, 0, 'self'], 'hint' => 'Mode Diri Sendiri: pengusul melihat & mengisi pengadaan miliknya sendiri.'],
                    ['key' => 'laporan-pengadaan', 'label' => 'Laporan Pengadaan', 'group' => 'Pengadaan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self'], 'murid' => [0, 0, 'self']],
                    ['key' => 'barcode',        'label' => 'Barcode & Label',    'group' => 'Utilitas',  'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'penyusutan',     'label' => 'Penyusutan',         'group' => 'Laporan',   'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'laporan',        'label' => 'Laporan',            'group' => 'Laporan',   'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'referensi',      'label' => 'Referensi',          'group' => 'Pengaturan','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'settings-surat', 'label' => 'Pengaturan Surat',   'group' => 'Pengaturan','scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                    ['key' => 'roles',          'label' => 'Akses Modul',        'group' => 'Sistem',    'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all'], 'murid' => [0, 0, 'all']],
                ],
            ],
            'e-schedule' => [
                'name' => 'E-Schedule',
                'access_menu' => 'akses_modul',
                'menus' => [
                    ['key' => 'dashboard',   'label' => 'Dashboard',          'group' => 'Utama',       'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'jam',         'label' => 'Jam Belajar',        'group' => 'Master',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'mapel',       'label' => 'Mata Pelajaran',     'group' => 'Master',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'kelas',       'label' => 'Data Kelas',         'group' => 'Master',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'guru',        'label' => 'Data Guru',          'group' => 'Master',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'distribusi',  'label' => 'Distribusi Mengajar','group' => 'Penjadwalan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self'], 'hint' => 'Mode Diri Sendiri: guru hanya melihat distribusi dirinya sendiri.'],
                    ['key' => 'kesediaan',   'label' => 'Kesediaan Guru',     'group' => 'Penjadwalan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'self'], 'hint' => 'Mode Diri Sendiri: guru hanya melihat kesediaan dirinya sendiri.'],
                    ['key' => 'jadwal',      'label' => 'Jadwal Pelajaran',   'group' => 'Penjadwalan', 'scopes' => ['all', 'self'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'akses_modul', 'label' => 'Akses Modul',        'group' => 'Sistem',      'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'e-xam-card' => [
                'name' => 'E-Xam Card',
                'access_menu' => 'access',
                'menus' => [
                    ['key' => 'dashboard', 'label' => 'Dashboard',        'group' => 'Utama',      'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom']],
                    ['key' => 'exams',     'label' => 'Master Ujian',     'group' => 'Ujian',      'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'settings',  'label' => 'Pengaturan Ujian', 'group' => 'Pengaturan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'status',    'label' => 'Status Kartu',     'group' => 'Kartu',      'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'homeroom'], 'hint' => 'Mode Wali Kelas: hanya melihat & mengubah status kartu siswa di kelas walinya.'],
                    ['key' => 'reports',   'label' => 'Laporan & Cetak',  'group' => 'Laporan',    'scopes' => ['all', 'homeroom'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'homeroom']],
                    ['key' => 'access',    'label' => 'Akses Modul',      'group' => 'Sistem',     'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'presence-events' => [
                'name' => 'Presence Events',
                'access_menu' => 'access',
                'menus' => [
                    ['key' => 'dashboard', 'label' => 'Dashboard',              'group' => 'Utama',       'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'panitia',   'label' => 'Akun Panitia',           'group' => 'Pengguna',    'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'peserta',   'label' => 'Data Peserta',           'group' => 'Peserta',     'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'undangan',  'label' => 'Acara & Undangan QR',    'group' => 'Acara',       'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'scanner',   'label' => 'Pemindaian QR',          'group' => 'Presensi',    'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 1, 'all']],
                    ['key' => 'live',      'label' => 'Rekap Kehadiran Live',   'group' => 'Presensi',    'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'report',    'label' => 'Report & Download',      'group' => 'Laporan',     'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'access',    'label' => 'Akses Modul',            'group' => 'Sistem',      'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
            'the-alumni' => [
                'name' => 'The Alumni',
                'access_menu' => 'access',
                'menus' => [
                    ['key' => 'dashboard', 'label' => 'Dashboard',            'group' => 'Utama',   'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'alumni',    'label' => 'Data Alumni',          'group' => 'Alumni',  'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'salin',     'label' => 'Salin Data Kelulusan', 'group' => 'Alumni',  'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [0, 0, 'all']],
                    ['key' => 'rekap',     'label' => 'Rekapitulasi & Cetak', 'group' => 'Laporan', 'scopes' => ['all'], 'admin' => [1, 1, 'all'], 'guru' => [1, 0, 'all']],
                    ['key' => 'access',    'label' => 'Akses Modul',          'group' => 'Sistem',  'scopes' => ['all'], 'admin' => [0, 0, 'all'], 'guru' => [0, 0, 'all']],
                ],
            ],
        ];
    }

    if ($moduleKey !== null) {
        return $catalog[$moduleKey] ?? null;
    }
    return $catalog;
}

/**
 * Self-healing schema creation for shared per-module RBAC tables.
 */
function module_rbac_ensure_schema()
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    try {
        $pdo = db();
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `module_rbac_roles` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `module_key` VARCHAR(40) NOT NULL,
                `slug` VARCHAR(60) NOT NULL,
                `nama` VARCHAR(100) NOT NULL,
                `deskripsi` VARCHAR(255) NULL DEFAULT NULL,
                `is_admin_role` TINYINT(1) NOT NULL DEFAULT 0,
                `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
                `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_mrbac_mod_slug` (`module_key`, `slug`),
                INDEX `idx_mrbac_mod` (`module_key`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `module_rbac_permissions` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `role_id` INT(11) UNSIGNED NOT NULL,
                `menu_key` VARCHAR(60) NOT NULL,
                `can_view` TINYINT(1) NOT NULL DEFAULT 0,
                `can_edit` TINYINT(1) NOT NULL DEFAULT 0,
                `data_scope` ENUM('all','self','homeroom') NOT NULL DEFAULT 'all',
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_mrbac_role_menu` (`role_id`, `menu_key`),
                INDEX `idx_mrbac_role` (`role_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `module_rbac_user_roles` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `module_key` VARCHAR(40) NOT NULL,
                `user_id` INT(11) UNSIGNED NOT NULL,
                `role_id` INT(11) UNSIGNED NOT NULL,
                `updated_by` INT(11) UNSIGNED NULL DEFAULT NULL,
                `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_mrbac_mod_user` (`module_key`, `user_id`),
                INDEX `idx_mrbac_mod_role` (`module_key`, `role_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `module_rbac_student_roles` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `module_key` VARCHAR(40) NOT NULL,
                `student_id` INT(11) UNSIGNED NOT NULL,
                `nis` VARCHAR(50) NOT NULL,
                `role_id` INT(11) UNSIGNED NOT NULL,
                `updated_by` INT(11) UNSIGNED NULL DEFAULT NULL,
                `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_mrbac_mod_stu_nis` (`module_key`, `nis`),
                INDEX `idx_mrbac_mod_stu_id` (`module_key`, `student_id`),
                INDEX `idx_mrbac_mod_stu_role` (`module_key`, `role_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
    } catch (Exception $e) {
        error_log('module_rbac_ensure_schema error: ' . $e->getMessage());
    }
}

/**
 * Seed default Admin & Guru (plus Murid for modules supporting student access) roles and permissions if missing.
 */
function module_rbac_ensure_seeded($moduleKey)
{
    static $seeded = [];
    if (isset($seeded[$moduleKey])) {
        return;
    }
    $seeded[$moduleKey] = true;

    module_rbac_ensure_schema();
    $def = module_rbac_catalog($moduleKey);
    if (!$def) {
        return;
    }

    try {
        $pdo = db();
        $defaults = [
            'admin' => ['nama' => 'Admin', 'deskripsi' => 'Admin pengelola modul ' . $def['name'], 'is_admin_role' => 1],
            'guru'  => ['nama' => 'Guru',  'deskripsi' => 'Guru / PTK pada modul ' . $def['name'], 'is_admin_role' => 0],
        ];
        if (!empty($def['supports_students'])) {
            $defaults['murid'] = ['nama' => 'Murid', 'deskripsi' => 'Murid / Ketua Kelas pada modul ' . $def['name'], 'is_admin_role' => 0];
        }

        $insRole = $pdo->prepare("
            INSERT IGNORE INTO module_rbac_roles (module_key, slug, nama, deskripsi, is_admin_role, is_locked)
            VALUES (?, ?, ?, ?, ?, 1)
        ");
        $getRole = $pdo->prepare("SELECT id FROM module_rbac_roles WHERE module_key = ? AND slug = ? LIMIT 1");
        $insPerm = $pdo->prepare("
            INSERT IGNORE INTO module_rbac_permissions (role_id, menu_key, can_view, can_edit, data_scope)
            VALUES (?, ?, ?, ?, ?)
        ");

        foreach ($defaults as $slug => $meta) {
            $insRole->execute([$moduleKey, $slug, $meta['nama'], $meta['deskripsi'], $meta['is_admin_role']]);
            $getRole->execute([$moduleKey, $slug]);
            $roleId = (int) $getRole->fetchColumn();
            if ($roleId <= 0) {
                continue;
            }
            foreach ($def['menus'] as $menu) {
                $preset = $menu[$slug] ?? [0, 0, 'all'];
                $canView = !empty($preset[0]) || !empty($preset[1]) ? 1 : 0;
                $canEdit = !empty($preset[1]) ? 1 : 0;
                $scope = in_array($preset[2] ?? 'all', ['all', 'self', 'homeroom'], true) ? $preset[2] : 'all';
                $insPerm->execute([$roleId, $menu['key'], $canView, $canEdit, $scope]);
            }
        }
    } catch (Exception $e) {
        error_log("module_rbac_ensure_seeded({$moduleKey}) error: " . $e->getMessage());
    }
}

/**
 * Resolve homeroom (wali kelas) classes for a given user_id from central ref_kelas (plus academic/schedule sync).
 */
function module_rbac_get_homeroom_classes($userId)
{
    static $cache = [];
    $uid = (int) $userId;
    if ($uid <= 0) {
        return ['class_names' => [], 'ref_ids' => [], 'acad_ids' => [], 'sch_ids' => []];
    }
    if (isset($cache[$uid])) {
        return $cache[$uid];
    }

    $classNames = [];
    $refIds = [];
    $acadIds = [];
    $schIds = [];

    try {
        $pdo = db();
        // 1. Central ref_kelas
        $st = $pdo->prepare("SELECT id, nama_kelas FROM ref_kelas WHERE wali_kelas_id = ?");
        $st->execute([$uid]);
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $refIds[] = (int) $r['id'];
            $nm = trim((string) ($r['nama_kelas'] ?? ''));
            if ($nm !== '') {
                $classNames[strtolower($nm)] = $nm;
            }
        }
    } catch (Exception $e) {}

    try {
        $pdo = db();
        // 2. acad_kelas fallback/sync
        $st = $pdo->prepare("SELECT id, nama_kelas FROM acad_kelas WHERE wali_kelas_id = ?");
        $st->execute([$uid]);
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $acadIds[] = (int) $r['id'];
            $nm = trim((string) ($r['nama_kelas'] ?? ''));
            if ($nm !== '') {
                $classNames[strtolower($nm)] = $nm;
            }
        }
    } catch (Exception $e) {}

    try {
        $pdo = db();
        // 3. sch_kelas fallback/sync
        $st = $pdo->prepare("SELECT id, nama_kelas FROM sch_kelas WHERE wali_kelas_id = ?");
        $st->execute([$uid]);
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $schIds[] = (int) $r['id'];
            $nm = trim((string) ($r['nama_kelas'] ?? ''));
            if ($nm !== '') {
                $classNames[strtolower($nm)] = $nm;
            }
        }
    } catch (Exception $e) {}

    // Also match acad_kelas / sch_kelas IDs by class name if ref_kelas had wali_kelas_id
    if (!empty($classNames)) {
        $vals = array_values($classNames);
        $ph = implode(',', array_fill(0, count($vals), '?'));
        try {
            $stA = db()->prepare("SELECT id FROM acad_kelas WHERE nama_kelas IN ($ph)");
            $stA->execute($vals);
            foreach ($stA->fetchAll(PDO::FETCH_COLUMN) as $aid) {
                $acadIds[] = (int) $aid;
            }
        } catch (Exception $e) {}
        try {
            $stS = db()->prepare("SELECT id FROM sch_kelas WHERE nama_kelas IN ($ph)");
            $stS->execute($vals);
            foreach ($stS->fetchAll(PDO::FETCH_COLUMN) as $sid) {
                $schIds[] = (int) $sid;
            }
        } catch (Exception $e) {}
    }

    $result = [
        'class_names' => array_values($classNames),
        'ref_ids'     => array_values(array_unique($refIds)),
        'acad_ids'    => array_values(array_unique($acadIds)),
        'sch_ids'     => array_values(array_unique($schIds)),
    ];
    $cache[$uid] = $result;
    return $result;
}

/**
 * Resolve complete RBAC matrix for a user on a given module.
 */
function module_rbac_resolve($moduleKey, $user)
{
    $def = module_rbac_catalog($moduleKey);
    if (!$def || !$user) {
        return [
            'module_key'       => $moduleKey,
            'role_id'          => null,
            'role_slug'        => '',
            'role_name'        => '',
            'is_superadmin'    => false,
            'is_admin'         => false,
            'is_homeroom'      => false,
            'homeroom_classes' => [],
            'homeroom_acad_ids'=> [],
            'homeroom_sch_ids' => [],
            'can_manage_rbac'  => false,
            'menus'            => [],
        ];
    }

    module_rbac_ensure_seeded($moduleKey);

    $uid = (int) ($user['user_id'] ?? $user['id'] ?? 0);
    $portalRole = strtolower((string) ($user['role'] ?? ''));
    $isSuperadmin = ($portalRole === 'superadmin');
    $homeroom = module_rbac_get_homeroom_classes($uid);
    $isHomeroom = !empty($homeroom['class_names']);

    $menusOut = [];

    if ($isSuperadmin) {
        foreach ($def['menus'] as $m) {
            $menusOut[$m['key']] = [
                'view'      => true,
                'edit'      => true,
                'scope'     => 'all',
                'raw_view'  => true,
                'raw_edit'  => true,
            ];
        }
        return [
            'module_key'        => $moduleKey,
            'role_id'           => 0,
            'role_slug'         => 'superadmin',
            'role_name'         => 'Super Admin',
            'is_superadmin'     => true,
            'is_admin'          => true,
            'is_homeroom'       => $isHomeroom,
            'homeroom_classes'  => $homeroom['class_names'],
            'homeroom_acad_ids' => $homeroom['acad_ids'],
            'homeroom_sch_ids'  => $homeroom['sch_ids'],
            'can_manage_rbac'   => true,
            'menus'             => $menusOut,
        ];
    }

    $pdo = db();
    // 1. Check explicit module_rbac_user_roles assignment
    $st = $pdo->prepare("
        SELECT r.id, r.slug, r.nama, r.is_admin_role
        FROM module_rbac_user_roles ur
        JOIN module_rbac_roles r ON r.id = ur.role_id
        WHERE ur.module_key = ? AND ur.user_id = ?
        LIMIT 1
    ");
    $st->execute([$moduleKey, $uid]);
    $roleRow = $st->fetch(PDO::FETCH_ASSOC);

    // 2. Graceful fallback if user has no explicit assignment in module_rbac_user_roles yet
    if (!$roleRow) {
        $fallbackSlug = 'guru';
        $hasModulePortalPerm = portal_has_permission($user, 'module_' . $moduleKey) || portal_has_permission($user, '*');
        if ($portalRole !== 'guru' && $hasModulePortalPerm) {
            $fallbackSlug = 'admin';
        } elseif ($moduleKey === 'e-academic' && (($user['acad_role'] ?? '') === 'admin_kurikulum')) {
            $fallbackSlug = 'admin';
        } elseif ($moduleKey === 'e-graduation' && !empty($user['can_manage_graduation'])) {
            $fallbackSlug = 'admin';
        } elseif ($moduleKey === 'e-sarpras' && in_array(strtolower((string) ($user['sarpras_role'] ?? '')), ['admin', 'admin_sarpras'], true)) {
            $fallbackSlug = 'admin';
        } elseif ($moduleKey === 'e-xam-card' && !empty($user['is_admin'])) {
            $fallbackSlug = 'admin';
        } elseif ($moduleKey === 'e-performance' && in_array(strtolower((string) ($user['perf_role'] ?? '')), ['admin', 'superadmin'], true)) {
            $fallbackSlug = 'admin';
        } elseif ($moduleKey === 'e-examination' && in_array(strtolower((string) ($user['exam_role'] ?? '')), ['admin', 'superadmin'], true)) {
            $fallbackSlug = 'admin';
        }

        $stF = $pdo->prepare("SELECT id, slug, nama, is_admin_role FROM module_rbac_roles WHERE module_key = ? AND slug = ? LIMIT 1");
        $stF->execute([$moduleKey, $fallbackSlug]);
        $roleRow = $stF->fetch(PDO::FETCH_ASSOC);
    }

    $roleId = (int) ($roleRow['id'] ?? 0);
    $permMap = [];
    if ($roleId > 0) {
        $stP = $pdo->prepare("SELECT menu_key, can_view, can_edit, data_scope FROM module_rbac_permissions WHERE role_id = ?");
        $stP->execute([$roleId]);
        foreach ($stP->fetchAll(PDO::FETCH_ASSOC) as $pr) {
            $permMap[$pr['menu_key']] = $pr;
        }
    }

    foreach ($def['menus'] as $m) {
        $k = $m['key'];
        $pr = $permMap[$k] ?? ['can_view' => 0, 'can_edit' => 0, 'data_scope' => 'all'];
        $rawEdit = !empty($pr['can_edit']);
        $rawView = !empty($pr['can_view']) || $rawEdit;
        $scope = in_array($pr['data_scope'] ?? 'all', ['all', 'self', 'homeroom'], true) ? $pr['data_scope'] : 'all';

        // Special homeroom rule: if scope is 'homeroom', non-homeroom teachers get no access to that menu
        if ($scope === 'homeroom' && !$isHomeroom) {
            $effView = false;
            $effEdit = false;
        } else {
            $effView = $rawView;
            $effEdit = $rawEdit;
        }

        $menusOut[$k] = [
            'view'     => $effView,
            'edit'     => $effEdit,
            'scope'    => $scope,
            'raw_view' => $rawView,
            'raw_edit' => $rawEdit,
        ];
    }

    $accessMenuKey = $def['access_menu'] ?? 'akses_modul';
    $canManageRbac = !empty($menusOut[$accessMenuKey]['edit']);

    return [
        'module_key'        => $moduleKey,
        'role_id'           => $roleId,
        'role_slug'         => (string) ($roleRow['slug'] ?? 'guru'),
        'role_name'         => (string) ($roleRow['nama'] ?? 'Guru'),
        'is_superadmin'     => false,
        'is_admin'          => !empty($roleRow['is_admin_role']),
        'is_homeroom'       => $isHomeroom,
        'homeroom_classes'  => $homeroom['class_names'],
        'homeroom_acad_ids' => $homeroom['acad_ids'],
        'homeroom_sch_ids'  => $homeroom['sch_ids'],
        'can_manage_rbac'   => $canManageRbac,
        'menus'             => $menusOut,
    ];
}

function module_rbac_can_view($rbac, $menuKey)
{
    if (!empty($rbac['is_superadmin'])) return true;
    return !empty($rbac['menus'][$menuKey]['view']);
}

function module_rbac_can_edit($rbac, $menuKey)
{
    if (!empty($rbac['is_superadmin'])) return true;
    return !empty($rbac['menus'][$menuKey]['edit']);
}

function module_rbac_scope($rbac, $menuKey)
{
    if (!empty($rbac['is_superadmin'])) return 'all';
    return (string) ($rbac['menus'][$menuKey]['scope'] ?? 'all');
}

function module_rbac_require_view($rbac, $menuKey, $message = 'Akses ditolak. Anda tidak memiliki izin melihat menu ini.')
{
    if (!module_rbac_can_view($rbac, $menuKey)) {
        json_response(403, false, $message);
    }
}

function module_rbac_require_edit($rbac, $menuKey, $message = 'Akses ditolak. Anda hanya memiliki izin lihat (View Only) atau tidak berwenang mengubah data ini.')
{
    if (!module_rbac_can_edit($rbac, $menuKey)) {
        json_response(403, false, $message);
    }
}

/**
 * Resolve complete RBAC matrix for a student (murid) assigned to a module.
 * Returns null if the student has not been granted access to this module.
 */
function module_rbac_resolve_student($moduleKey, $student)
{
    $def = module_rbac_catalog($moduleKey);
    if (!$def || empty($def['supports_students']) || !$student) {
        return null;
    }

    module_rbac_ensure_seeded($moduleKey);

    $nis = trim((string)($student['nis'] ?? ''));
    $studentId = (int)($student['id'] ?? $student['student_id'] ?? 0);
    if ($nis === '' && $studentId <= 0) {
        return null;
    }

    $pdo = db();
    $st = $pdo->prepare("
        SELECT r.id, r.slug, r.nama, r.is_admin_role
        FROM module_rbac_student_roles sr
        JOIN module_rbac_roles r ON r.id = sr.role_id
        WHERE sr.module_key = ? AND (sr.nis = ? OR sr.student_id = ?)
        LIMIT 1
    ");
    $st->execute([$moduleKey, $nis, $studentId]);
    $roleRow = $st->fetch(PDO::FETCH_ASSOC);
    if (!$roleRow) {
        return null;
    }

    $roleId = (int)$roleRow['id'];
    $permMap = [];
    $stP = $pdo->prepare("SELECT menu_key, can_view, can_edit, data_scope FROM module_rbac_permissions WHERE role_id = ?");
    $stP->execute([$roleId]);
    foreach ($stP->fetchAll(PDO::FETCH_ASSOC) as $pr) {
        $permMap[$pr['menu_key']] = $pr;
    }

    $menusOut = [];
    foreach ($def['menus'] as $m) {
        $k = $m['key'];
        $pr = $permMap[$k] ?? ['can_view' => 0, 'can_edit' => 0, 'data_scope' => 'all'];
        $rawEdit = !empty($pr['can_edit']);
        $rawView = !empty($pr['can_view']) || $rawEdit;
        $scope = in_array($pr['data_scope'] ?? 'all', ['all', 'self', 'homeroom'], true) ? $pr['data_scope'] : 'all';

        // Students cannot be homeroom teachers
        if ($scope === 'homeroom') {
            $effView = false;
            $effEdit = false;
        } else {
            $effView = $rawView;
            $effEdit = $rawEdit;
        }

        $menusOut[$k] = [
            'view'     => $effView,
            'edit'     => $effEdit,
            'scope'    => $scope,
            'raw_view' => $rawView,
            'raw_edit' => $rawEdit,
        ];
    }

    return [
        'module_key'        => $moduleKey,
        'role_id'           => $roleId,
        'role_slug'         => (string)($roleRow['slug'] ?? 'murid'),
        'role_name'         => (string)($roleRow['nama'] ?? 'Murid'),
        'is_superadmin'     => false,
        'is_admin'          => !empty($roleRow['is_admin_role']),
        'is_student'        => true,
        'is_homeroom'       => false,
        'homeroom_classes'  => [],
        'homeroom_acad_ids' => [],
        'homeroom_sch_ids'  => [],
        'can_manage_rbac'   => false,
        'menus'             => $menusOut,
    ];
}

/**
 * Quick check whether a student has an active assignment in a module.
 */
function module_rbac_student_has_access($moduleKey, $student)
{
    return module_rbac_resolve_student($moduleKey, $student) !== null;
}
