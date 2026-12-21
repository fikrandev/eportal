<?php
/**
 * Database Auto-Migration Helper
 * Runs migrations automatically when root or config is loaded
 */
require_once __DIR__ . '/config.php';

if (!function_exists('mig_has_table')) {
function mig_has_table($pdo, $table) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?");
    $stmt->execute([$table]);
    return (int)$stmt->fetchColumn() > 0;
}
}

if (!function_exists('mig_has_column')) {
function mig_has_column($pdo, $table, $column) {
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?");
    $stmt->execute([$table, $column]);
    return (int)$stmt->fetchColumn() > 0;
}
}

if (!function_exists('mig_ensure_index')) {
function mig_ensure_index($pdo, $table, $indexName, $colsSql, $unique = false) {
    try {
        if (!mig_has_table($pdo, $table)) return;
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?");
        $stmt->execute([$table, $indexName]);
        if ((int)$stmt->fetchColumn() === 0) {
            $kw = $unique ? 'UNIQUE INDEX' : 'INDEX';
            $pdo->exec("ALTER TABLE `{$table}` ADD {$kw} `{$indexName}` ({$colsSql})");
        }
    } catch (Exception $e) {
        error_log("mig_ensure_index {$table}.{$indexName}: " . $e->getMessage());
    }
}
}

if (!function_exists('mig_drop_index')) {
function mig_drop_index($pdo, $table, $indexName) {
    try {
        if (!mig_has_table($pdo, $table)) return;
        $stmt = $pdo->prepare("SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?");
        $stmt->execute([$table, $indexName]);
        if ((int)$stmt->fetchColumn() > 0) {
            $pdo->exec("ALTER TABLE `{$table}` DROP INDEX `{$indexName}`");
        }
    } catch (Exception $e) {
        error_log("mig_drop_index {$table}.{$indexName}: " . $e->getMessage());
    }
}
}

if (!function_exists('mig_ensure_absensi_sumber')) {
function mig_ensure_absensi_sumber(PDO $pdo, bool $forceAddIfMissing = true): bool {
    $cols = $pdo->query("SHOW COLUMNS FROM `acad_absensi` LIKE 'sumber'")->fetchAll();
    if (empty($cols)) {
        if (!$forceAddIfMissing) {
            return false;
        }
        $pdo->exec("ALTER TABLE `acad_absensi` ADD COLUMN `sumber` ENUM('manual','mesin','jurnal') NOT NULL DEFAULT 'manual' AFTER `dicatat_oleh`");
    }
    $pdo->exec("UPDATE `acad_absensi` SET `sumber` = 'mesin' WHERE `dicatat_oleh` IS NULL");
    $pdo->exec("UPDATE `acad_absensi` SET `sumber` = 'jurnal' WHERE `jam_ke` >= 4 AND `dicatat_oleh` IS NOT NULL");
    $pdo->exec("
        UPDATE `acad_absensi` a
        JOIN `acad_jurnal` aj
          ON aj.guru_id = a.dicatat_oleh
         AND aj.kelas_id = a.kelas_id
         AND aj.tanggal = a.tanggal
         AND aj.jenis_jurnal = 'kbm'
        SET a.sumber = 'jurnal'
        WHERE a.jam_ke IN (1, 2, 3)
          AND a.dicatat_oleh IS NOT NULL
          AND a.status = 'H'
          AND COALESCE(a.keterangan, '') = ''
    ");
    $verify = $pdo->query("SHOW COLUMNS FROM `acad_absensi` LIKE 'sumber'")->fetchAll();
    return !empty($verify);
}
}

if (!function_exists('ptk_classify_kategori')) {
function ptk_classify_kategori(?string $explicitKategori = null, ?string $tupoksi = '', ?string $jabatan = ''): string {
    $exp = strtolower(trim((string)$explicitKategori));
    if ($exp === 'pembina ekstrakurikuler' || $exp === 'pembina ekskur' || $exp === 'ekskur' || $exp === 'pembina') return 'Pembina Ekstrakurikuler';
    if ($exp === 'pendidik' || $exp === 'p' || $exp === 'guru') return 'Pendidik';
    if ($exp === 'tenaga kependidikan' || $exp === 'tk' || $exp === 'tenaga_kependidikan' || $exp === 'tendik') return 'Tenaga Kependidikan';

    $classifyText = static function (string $text): string {
        $t = strtolower(trim($text));
        if ($t === '' || $t === '-') return '';
        if (preg_match('/\b(pembina\s+ekstra|pembina\s+ekskur|ekstrakurikuler|ekskur|pelatih)\b/i', $t) && strpos($t, 'guru') === false) {
            return 'Pembina Ekstrakurikuler';
        }
        if (preg_match('/\b(tenaga\s+kependidikan|tata\s+usaha|tu|it[\s\-_]*support|teknisi|pustakawan|perpustakaan|tukan[g]?\s*keb[ou]n|kebun|kebon|satpam|security|keamanan|penjaga|tenaga\s+kebersihan|kebersihan|cleaning|office\s+boy|ob|laboran|bendahara|administrasi|operator|staf|staff|sopir|driver)\b/i', $t) && strpos($t, 'guru') === false) {
            return 'Tenaga Kependidikan';
        }
        if (preg_match('/\b(guru|pendidik|pengajar|wali\s*kelas|kepala\s*sekolah|kepsek|wakil\s*kepala|waka|wakasek|konselor|dosen|ustad[z]?(?:ah)?)\b/i', $t) || strpos($t, 'guru') !== false) {
            return 'Pendidik';
        }
        return '';
    };

    $byTupoksi = $classifyText((string)$tupoksi);
    if ($byTupoksi !== '') return $byTupoksi;

    $byJabatan = $classifyText((string)$jabatan);
    if ($byJabatan !== '') return $byJabatan;

    return 'Belum Dipetakan';
}
}

if (!function_exists('mig_ensure_users_ptk_columns')) {
function mig_ensure_users_ptk_columns(PDO $pdo, bool $force = false): bool {
    static $done = false;
    if ($done && !$force) return true;
    if (!$force && function_exists('get_setting') && get_setting('users_ptk_v2_schema_ready', '') === '1') {
        $done = true;
        return true;
    }

    try {
        if (!mig_has_column($pdo, 'users', 'jenis_kelamin')) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `jenis_kelamin` ENUM('L','P') NULL DEFAULT NULL AFTER `nama_lengkap`");
        }
        if (!mig_has_column($pdo, 'users', 'kategori_ptk')) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `kategori_ptk` VARCHAR(60) NULL DEFAULT NULL AFTER `tupoksi`");
        } else {
            // Widen legacy ENUM('Pendidik','Tenaga Kependidikan') so 'Pembina Ekstrakurikuler' can be stored
            $colInfo = $pdo->query("SHOW COLUMNS FROM `users` LIKE 'kategori_ptk'")->fetch(PDO::FETCH_ASSOC);
            if ($colInfo && stripos((string)($colInfo['Type'] ?? ''), 'enum') !== false) {
                $pdo->exec("ALTER TABLE `users` MODIFY COLUMN `kategori_ptk` VARCHAR(60) NULL DEFAULT NULL");
            }
        }
        if (!mig_has_column($pdo, 'users', 'ijazah_terakhir')) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `ijazah_terakhir` VARCHAR(50) NULL DEFAULT NULL AFTER `status_guru`");
        }
        if (!mig_has_column($pdo, 'users', 'email_belajar')) {
            $pdo->exec("ALTER TABLE `users` ADD COLUMN `email_belajar` VARCHAR(191) NULL DEFAULT NULL AFTER `email`");
        }

        // Backfill kategori_ptk for existing guru/PTK rows whose kategori_ptk is still NULL
        $stmtUnmapped = $pdo->query("SELECT id, tupoksi, jabatan FROM `users` WHERE `role` = 'guru' AND (`kategori_ptk` IS NULL OR `kategori_ptk` = '')");
        if ($stmtUnmapped) {
            $upd = $pdo->prepare("UPDATE `users` SET `kategori_ptk` = ? WHERE `id` = ?");
            while ($r = $stmtUnmapped->fetch(PDO::FETCH_ASSOC)) {
                $kat = ptk_classify_kategori(null, $r['tupoksi'] ?? '', $r['jabatan'] ?? '');
                if (in_array($kat, ['Pendidik', 'Tenaga Kependidikan', 'Pembina Ekstrakurikuler'], true)) {
                    $upd->execute([$kat, (int)$r['id']]);
                }
            }
        }

        $ok = mig_has_column($pdo, 'users', 'jenis_kelamin')
            && mig_has_column($pdo, 'users', 'kategori_ptk')
            && mig_has_column($pdo, 'users', 'ijazah_terakhir')
            && mig_has_column($pdo, 'users', 'email_belajar');
        if ($ok && function_exists('upsert_setting')) {
            upsert_setting('users_ptk_schema_ready', '1', 'text', 'Flag kolom profil PTK pada tabel users');
            upsert_setting('users_ptk_v2_schema_ready', '1', 'text', 'Flag kolom PTK v2 (email_belajar & Pembina Ekskur) pada tabel users');
        }
        $done = $ok;
        return $ok;
    } catch (Exception $e) {
        error_log('mig_ensure_users_ptk_columns: ' . $e->getMessage());
        return false;
    }
}
}

if (!function_exists('mig_ensure_students_email_belajar')) {
function mig_ensure_students_email_belajar(PDO $pdo, bool $force = false): bool {
    static $done = false;
    if ($done && !$force) return true;
    if (!$force && function_exists('get_setting') && get_setting('students_email_belajar_ready', '') === '1') {
        $done = true;
        return true;
    }
    try {
        if (!mig_has_column($pdo, 'students', 'email_belajar')) {
            $pdo->exec("ALTER TABLE `students` ADD COLUMN `email_belajar` VARCHAR(191) NULL DEFAULT NULL AFTER `email`");
        }
        $ok = mig_has_column($pdo, 'students', 'email_belajar');
        if ($ok && function_exists('upsert_setting')) {
            upsert_setting('students_email_belajar_ready', '1', 'text', 'Flag kolom email_belajar pada tabel students');
        }
        $done = $ok;
        return $ok;
    } catch (Exception $e) {
        error_log('mig_ensure_students_email_belajar: ' . $e->getMessage());
        return false;
    }
}
}

if (!function_exists('mig_ensure_student_resignation_table')) {
function mig_ensure_student_resignation_table(PDO $pdo, bool $force = false): bool {
    static $done = false;
    if ($done && !$force) return true;
    if (!$force && function_exists('get_setting') && get_setting('student_resign_schema_ready', '') === '1') {
        $done = true;
        return true;
    }

    try {
        $pdo->exec("
            CREATE TABLE IF NOT EXISTS `student_pengunduran_diri` (
                `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                `student_id_asal` INT UNSIGNED NULL DEFAULT NULL,
                `academic_year_id` INT UNSIGNED NULL DEFAULT NULL,
                `tahun_ajaran` VARCHAR(60) NULL DEFAULT NULL,
                `nis` VARCHAR(50) NULL DEFAULT NULL,
                `nisn` VARCHAR(50) NULL DEFAULT NULL,
                `nama` VARCHAR(150) NOT NULL,
                `jenis_kelamin` VARCHAR(10) NULL DEFAULT NULL,
                `tempat_lahir` VARCHAR(100) NULL DEFAULT NULL,
                `tanggal_lahir` DATE NULL DEFAULT NULL,
                `kelas` VARCHAR(50) NULL DEFAULT NULL,
                `email` VARCHAR(150) NULL DEFAULT NULL,
                `no_hp_ortu` VARCHAR(40) NULL DEFAULT NULL,
                `no_hp_siswa` VARCHAR(40) NULL DEFAULT NULL,
                `guru_wali` VARCHAR(150) NULL DEFAULT NULL,
                `alasan` VARCHAR(60) NOT NULL,
                `keterangan` TEXT NULL DEFAULT NULL,
                `tanggal_keluar` DATE NULL DEFAULT NULL,
                `deleted_by` INT UNSIGNED NULL DEFAULT NULL,
                `deleted_by_name` VARCHAR(150) NULL DEFAULT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                KEY `idx_alasan` (`alasan`),
                KEY `idx_nis` (`nis`),
                KEY `idx_created_at` (`created_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");
        $ok = mig_has_table($pdo, 'student_pengunduran_diri');
        if ($ok && function_exists('upsert_setting')) {
            upsert_setting('student_resign_schema_ready', '1', 'text', 'Flag tabel arsip pengunduran diri & penghapusan murid');
        }
        $done = $ok;
        return $ok;
    } catch (Exception $e) {
        error_log('mig_ensure_student_resignation_table: ' . $e->getMessage());
        return false;
    }
}
}

if (!function_exists('mig_ensure_exam_matrix_enum')) {
function mig_ensure_exam_matrix_enum(PDO $pdo): bool {
    static $done = null;
    if ($done !== null) return $done;
    try {
        if (!mig_has_table($pdo, 'exam_soal')) {
            $done = false;
            return false;
        }
        $stmtCol = $pdo->query("SHOW COLUMNS FROM `exam_soal` LIKE 'tipe_soal'");
        $colInfo = $stmtCol ? $stmtCol->fetch(PDO::FETCH_ASSOC) : null;
        $colType = strtolower((string)($colInfo['Type'] ?? ''));
        if (strpos($colType, "'benar_salah_tabel'") === false || strpos($colType, "'jawaban_suara'") === false) {
            $pdo->exec("
                ALTER TABLE `exam_soal`
                MODIFY COLUMN `tipe_soal` ENUM('benar_salah','benar_salah_tabel','menjodohkan','pilihan_satu','pilihan_banyak','jawaban_singkat','esai','jawaban_suara') NOT NULL
            ");
        }
        $done = true;
        return true;
    } catch (Exception $e) {
        error_log('mig_ensure_exam_matrix_enum: ' . $e->getMessage());
        return false;
    }
}
}

if (!function_exists('run_auto_migrations')) {
function run_auto_migrations() {
    static $ran = false;
    if ($ran) return;
    $ran = true;

    $target_version = 39;
    
    // 1. Get current version (default to 0 if not set or if table settings doesn't exist yet)
    $current_version = 0;
    try {
        $current_version = (int)get_setting('db_migration_version', 0);
    } catch (Exception $e) {
        // If settings table doesn't exist, we keep version as 0 to trigger migration
    }

    if ($current_version >= $target_version) {
        return; // Already up to date
    }

    $pdo = db();
    $locked = false;
    try {
        $locked = (int)$pdo->query("SELECT GET_LOCK('eportal_migration_lock', 10)")->fetchColumn() === 1;
        // Re-check version inside lock in case another worker just migrated
        try {
            $stmtVer = $pdo->prepare("SELECT setting_value FROM settings WHERE setting_key = 'db_migration_version' LIMIT 1");
            $stmtVer->execute();
            $freshVer = (int)($stmtVer->fetchColumn() ?: 0);
            if ($freshVer >= $target_version) {
                return;
            }
            $current_version = $freshVer;
        } catch (Exception $e) {}

    // Version 1 migrations (from migrate.php)
    if ($current_version < 1) {
        $v1_migrations = [
            "Tabel exam_roles" => "
                CREATE TABLE IF NOT EXISTS `exam_roles` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `user_id` INT(11) UNSIGNED NOT NULL,
                    `role` ENUM('admin', 'guru', 'proktor') NOT NULL DEFAULT 'guru',
                    `status` TINYINT(1) NOT NULL DEFAULT 1,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_exam_user` (`user_id`),
                    CONSTRAINT `fk_exam_roles_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "Tabel exam_student_login" => "
                CREATE TABLE IF NOT EXISTS `exam_student_login` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `student_id` INT(11) UNSIGNED NOT NULL,
                    `status` ENUM('logged_in', 'mengerjakan', 'selesai', 'logged_out') NOT NULL DEFAULT 'logged_in',
                    `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
                    `lock_reason` VARCHAR(255) DEFAULT NULL,
                    `ujian_id` INT(11) UNSIGNED DEFAULT NULL,
                    `sesi_id` INT(11) UNSIGNED DEFAULT NULL,
                    `ip_address` VARCHAR(45) DEFAULT NULL,
                    `user_agent` TEXT DEFAULT NULL,
                    `last_heartbeat` DATETIME DEFAULT NULL,
                    `login_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_exam_student` (`student_id`),
                    KEY `idx_status_locked` (`status`, `is_locked`),
                    KEY `idx_ujian_login` (`ujian_id`),
                    CONSTRAINT `fk_exam_student_login_student` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            "
        ];

        foreach ($v1_migrations as $name => $sql) {
            try {
                $pdo->exec($sql);
            } catch (PDOException $e) {
                // Keep moving, log error or ignore if already ran
            }
        }

        // Alter exam_sesi status enum if table exists
        try {
            $pdo->exec("
                ALTER TABLE `exam_sesi` 
                MODIFY COLUMN `status` ENUM('mengerjakan','berlangsung','selesai','dihentikan','didiskualifikasi') NOT NULL DEFAULT 'mengerjakan';
            ");
        } catch (PDOException $e) {
            // Ignore if exam_sesi doesn't exist
        }

        // Seed initial roles for Superadmin and Teachers into exam_roles if empty
        try {
            $count = $pdo->query("SELECT COUNT(*) FROM exam_roles")->fetchColumn();
            if ($count == 0) {
                $superadmins = $pdo->query("SELECT id FROM users WHERE role = 'superadmin'")->fetchAll();
                $stmtIns = $pdo->prepare("INSERT IGNORE INTO exam_roles (user_id, role, status) VALUES (?, 'admin', 1)");
                foreach ($superadmins as $sa) {
                    $stmtIns->execute([$sa['id']]);
                }
            }
        } catch (Exception $e) {
            // Ignore seeding errors
        }
    }

    // Version 2 migrations (PWA settings and persistent session helpers)
    if ($current_version < 2) {
        // Ensure index for sessions.expired_at for faster cleanup
        mig_ensure_index($pdo, 'sessions', 'idx_expired', '`expired_at`');

        // Set or update default settings for Guru App PWA
        upsert_setting('guru_pwa_version', '1.0.0', 'text', 'Versi PWA Guru');
    }

    // Version 3 migrations (Add wali_kelas_id to ref_kelas)
    if ($current_version < 3) {
        try {
            $pdo->exec("ALTER TABLE `ref_kelas` ADD COLUMN `wali_kelas_id` INT(11) UNSIGNED NULL DEFAULT NULL AFTER `nama_kelas`");
        } catch (PDOException $e) {
            // Column may already exist
        }
        try {
            $pdo->exec("ALTER TABLE `ref_kelas` ADD CONSTRAINT `fk_ref_kelas_wali` FOREIGN KEY (`wali_kelas_id`) REFERENCES `users`(`id`) ON DELETE SET NULL");
        } catch (PDOException $e) {
            // Constraint may already exist
        }
    }

    // Version 4 migrations (Ensure acad_absensi exists)
    if ($current_version < 4) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_absensi` (
                  `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
                  `student_id` INT(11) UNSIGNED NOT NULL,
                  `kelas_id` INT(10) UNSIGNED NOT NULL,
                  `academic_year_id` INT(11) UNSIGNED NOT NULL,
                  `tanggal` DATE NOT NULL,
                  `jam_ke` INT(11) NOT NULL DEFAULT 0,
                  `status` ENUM('H','S','I','A') NOT NULL DEFAULT 'H',
                  `keterangan` VARCHAR(255) DEFAULT '',
                  `dicatat_oleh` INT(11) UNSIGNED DEFAULT NULL,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  UNIQUE KEY `uk_absensi` (`student_id`,`tanggal`,`jam_ke`),
                  KEY `idx_absensi_tanggal` (`tanggal`),
                  KEY `idx_absensi_kelas` (`kelas_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
        } catch (PDOException $e) {
            // Table may already exist
        }
    }

    // Version 5 migrations (Support Non-KBM Activity Journals and Homeroom Wali Kelas Journals)
    if ($current_version < 5) {
        // 1. Add jenis_jurnal column to acad_jurnal if not exists
        try {
            $colExists = false;
            $cols = $pdo->query("SHOW COLUMNS FROM `acad_jurnal` LIKE 'jenis_jurnal'")->fetchAll();
            if (count($cols) > 0) $colExists = true;

            if (!$colExists) {
                $pdo->exec("ALTER TABLE `acad_jurnal` ADD COLUMN `jenis_jurnal` VARCHAR(30) NOT NULL DEFAULT 'kbm' AFTER `academic_year_id`");
            }
        } catch (PDOException $e) {
            // Ignore error if column already exists
        }

        // 2. Modify kelas_id, mapel_id, jam_ke to allow NULL (for non-KBM activity journals)
        try {
            $pdo->exec("ALTER TABLE `acad_jurnal` MODIFY COLUMN `kelas_id` INT(10) UNSIGNED NULL DEFAULT NULL");
        } catch (PDOException $e) {}

        try {
            $pdo->exec("ALTER TABLE `acad_jurnal` MODIFY COLUMN `mapel_id` INT(10) UNSIGNED NULL DEFAULT NULL");
        } catch (PDOException $e) {}

        try {
            $pdo->exec("ALTER TABLE `acad_jurnal` MODIFY COLUMN `jam_ke` VARCHAR(20) NULL DEFAULT NULL");
        } catch (PDOException $e) {}

        // 3. Add index on (guru_id, jenis_jurnal, tanggal)
        try {
            $pdo->exec("ALTER TABLE `acad_jurnal` ADD INDEX `idx_jurnal_jenis` (`guru_id`, `jenis_jurnal`, `tanggal`)");
        } catch (PDOException $e) {}
    }

    // Version 6 migrations (Ketidakhadiran Guru / Izin)
    if ($current_version < 6) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_ketidakhadiran` (
                  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
                  `guru_id` int(11) unsigned NOT NULL COMMENT 'References users.id',
                  `tanggal` date NOT NULL,
                  `jenis` enum('Sakit','Cuti','Tugas','Izin','Lainnya') NOT NULL DEFAULT 'Izin',
                  `catatan` text DEFAULT NULL,
                  `status` enum('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
                  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
                  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
                  PRIMARY KEY (`id`),
                  UNIQUE KEY `uk_ketidakhadiran` (`guru_id`,`tanggal`),
                  KEY `idx_ketidakhadiran_tanggal` (`tanggal`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");
        } catch (PDOException $e) {
            // Ignore if table already exists
        }
    }

    // Version 7 migrations (Update existing acad_ketidakhadiran)
    if ($current_version < 7) {
        try {
            // Check if status column exists
            $columns = $pdo->query("SHOW COLUMNS FROM acad_ketidakhadiran")->fetchAll(PDO::FETCH_COLUMN);
            
            // 1. Modify jenis column
            $pdo->exec("ALTER TABLE acad_ketidakhadiran MODIFY COLUMN jenis ENUM('Sakit', 'Cuti', 'Tugas', 'Izin', 'Lainnya') NOT NULL DEFAULT 'Izin'");
            
            // 2. Add status column if it does not exist
            if (!in_array('status', $columns)) {
                $pdo->exec("ALTER TABLE acad_ketidakhadiran ADD COLUMN status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending' AFTER catatan");
            }
        } catch (Exception $e) {
            // Ignore errors if table doesn't exist yet
        }
    }

    // Version 8 migrations (Izin Siswa App)
    if ($current_version < 8) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_izin_siswa` (
                  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
                  `student_id` int(11) unsigned NOT NULL,
                  `academic_year_id` int(11) unsigned DEFAULT NULL,
                  `tanggal` date NOT NULL,
                  `jenis` enum('Sakit','Izin','Lainnya') NOT NULL DEFAULT 'Izin',
                  `keterangan` text DEFAULT NULL,
                  `lampiran` varchar(255) DEFAULT NULL,
                  `status` enum('Pending','Disetujui','Ditolak','Approved','Rejected') NOT NULL DEFAULT 'Pending',
                  `disetujui_oleh` int(11) unsigned DEFAULT NULL,
                  `alasan_tolak` text DEFAULT NULL,
                  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
                  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
                  PRIMARY KEY (`id`),
                  KEY `idx_izin_siswa_tanggal` (`tanggal`),
                  KEY `idx_izin_siswa_student` (`student_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");
            
            $cols = $pdo->query("SHOW COLUMNS FROM acad_izin_siswa")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('academic_year_id', $cols)) {
                $pdo->exec("ALTER TABLE `acad_izin_siswa` ADD COLUMN `academic_year_id` INT(11) UNSIGNED DEFAULT NULL AFTER `student_id`");
            }
            if (!in_array('lampiran', $cols)) {
                $pdo->exec("ALTER TABLE `acad_izin_siswa` ADD COLUMN `lampiran` VARCHAR(255) DEFAULT NULL AFTER `keterangan`");
            }
            if (!in_array('disetujui_oleh', $cols)) {
                $pdo->exec("ALTER TABLE `acad_izin_siswa` ADD COLUMN `disetujui_oleh` INT(11) UNSIGNED DEFAULT NULL AFTER `status`");
            }
            if (!in_array('alasan_tolak', $cols)) {
                $pdo->exec("ALTER TABLE `acad_izin_siswa` ADD COLUMN `alasan_tolak` TEXT DEFAULT NULL AFTER `disetujui_oleh`");
            }
            $pdo->exec("ALTER TABLE `acad_izin_siswa` MODIFY COLUMN `status` ENUM('Pending','Disetujui','Ditolak','Approved','Rejected') NOT NULL DEFAULT 'Pending'");
        } catch (PDOException $e) {
            // Ignore if table already exists
        }
    }

    // Version 9 migrations (Siswa Lulus / Status Siswa)
    if ($current_version < 9) {
        try {
            $columns = $pdo->query("SHOW COLUMNS FROM students")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('status_siswa', $columns)) {
                $pdo->exec("ALTER TABLE `students` ADD COLUMN `status_siswa` ENUM('Aktif','Lulus','Keluar','Mutasi') NOT NULL DEFAULT 'Aktif' AFTER `status`");
            }
            if (!in_array('academic_year_id_lulus', $columns)) {
                $pdo->exec("ALTER TABLE `students` ADD COLUMN `academic_year_id_lulus` INT(11) UNSIGNED DEFAULT NULL AFTER `status_siswa`");
            }
            if (!in_array('tanggal_lulus', $columns)) {
                $pdo->exec("ALTER TABLE `students` ADD COLUMN `tanggal_lulus` DATE DEFAULT NULL AFTER `academic_year_id_lulus`");
            }
        } catch (Exception $e) {
            // Ignore if error
        }
    }

    // Version 10 migrations (E-Curriculum RBAC, Document Management, Master Document Types & Absensi Guru)
    if ($current_version < 10) {
        // 1. Table acad_roles_def
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_roles_def` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `nama` VARCHAR(100) NOT NULL,
                    `deskripsi` VARCHAR(255) DEFAULT NULL,
                    `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
        } catch (PDOException $e) {}

        // 2. Table acad_role_permissions
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_role_permissions` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `role_id` INT(11) UNSIGNED NOT NULL,
                    `permission_key` VARCHAR(100) NOT NULL,
                    PRIMARY KEY (`id`),
                    KEY `idx_role_id` (`role_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
        } catch (PDOException $e) {}

        // 3. Table acad_roles (User to Custom Role mapping)
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_roles` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `user_id` INT(11) UNSIGNED NOT NULL,
                    `custom_role_id` INT(11) UNSIGNED DEFAULT NULL,
                    `role` ENUM('admin_kurikulum','operator_kurikulum') NOT NULL DEFAULT 'operator_kurikulum',
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_user_id` (`user_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
        } catch (PDOException $e) {}

        // 4. Seed default locked roles if not exist
        try {
            $checkRoles = $pdo->query("SELECT COUNT(*) FROM `acad_roles_def` WHERE `is_locked` = 1")->fetchColumn();
            if ((int)$checkRoles === 0) {
                // Admin Kurikulum
                $pdo->exec("INSERT INTO `acad_roles_def` (`nama`, `deskripsi`, `is_locked`) VALUES ('Admin Kurikulum', 'Akses penuh ke semua fitur E-Academic', 1)");
                $adminId = $pdo->lastInsertId();
                $allPerms = ['dashboard_view','jadwal_manage','jurnal_manage','absensi_manage','absensi_guru_manage','piket_manage','ketidakhadiran_manage','buku_penghubung_manage','dokumen_manage','laporan_view','roles_manage'];
                $stmtP = $pdo->prepare("INSERT INTO `acad_role_permissions` (`role_id`, `permission_key`) VALUES (?,?)");
                foreach ($allPerms as $p) { $stmtP->execute([$adminId, $p]); }

                // Operator Kurikulum
                $pdo->exec("INSERT INTO `acad_roles_def` (`nama`, `deskripsi`, `is_locked`) VALUES ('Operator Kurikulum', 'Akses terbatas untuk operasional harian', 1)");
                $opId = $pdo->lastInsertId();
                $opPerms = ['dashboard_view','jurnal_manage','absensi_manage','absensi_guru_manage','piket_manage','ketidakhadiran_manage','buku_penghubung_manage','laporan_view'];
                foreach ($opPerms as $p) { $stmtP->execute([$opId, $p]); }
            }
        } catch (Exception $e) {}

        // 5. Table acad_documents
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_documents` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `user_id` INT(11) UNSIGNED NOT NULL,
                    `academic_year_id` INT(11) UNSIGNED DEFAULT NULL,
                    `judul` VARCHAR(255) NOT NULL,
                    `tipe_dokumen` VARCHAR(100) NOT NULL DEFAULT 'RPP',
                    `file_path` VARCHAR(255) NOT NULL,
                    `status` ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
                    `catatan_admin` TEXT DEFAULT NULL,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_doc_user` (`user_id`),
                    KEY `idx_doc_academic_year` (`academic_year_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
        } catch (PDOException $e) {}

        // 6. Table acad_document_types (Master Jenis Perangkat)
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_document_types` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `nama_tipe` VARCHAR(100) NOT NULL,
                    `deskripsi` VARCHAR(255) DEFAULT NULL,
                    `urutan` INT(11) NOT NULL DEFAULT 0,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_nama_tipe` (`nama_tipe`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");

            $checkTypes = $pdo->query("SELECT COUNT(*) FROM `acad_document_types`")->fetchColumn();
            if ((int)$checkTypes === 0) {
                $defaultTypes = [
                    ['RPP', 'Rencana Pelaksanaan Pembelajaran', 1],
                    ['Modul Ajar', 'Modul Ajar Kurikulum Merdeka', 2],
                    ['Silabus', 'Silabus Mata Pelajaran', 3],
                    ['Prota / Promes', 'Program Tahunan & Semester', 4],
                    ['ATP', 'Alur Tujuan Pembelajaran', 5],
                    ['Lainnya', 'Dokumen Pendukung Lainnya', 6]
                ];
                $stmtDT = $pdo->prepare("INSERT IGNORE INTO `acad_document_types` (`nama_tipe`, `deskripsi`, `urutan`) VALUES (?,?,?)");
                foreach ($defaultTypes as $dt) {
                    $stmtDT->execute($dt);
                }
            }
        } catch (Exception $e) {}

        // 7. Table acad_absensi_guru
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_absensi_guru` (
                    `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `guru_id` INT(11) UNSIGNED NOT NULL,
                    `tanggal` DATE NOT NULL,
                    `status` ENUM('H','S','I','A') NOT NULL DEFAULT 'H',
                    `keterangan` VARCHAR(255) DEFAULT '',
                    `dicatat_oleh` INT(11) UNSIGNED DEFAULT NULL,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_guru_tanggal` (`guru_id`,`tanggal`),
                    KEY `idx_guru_tgl` (`tanggal`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
        } catch (PDOException $e) {}
    }

    // Version 11 migrations (Buku Penghubung Types & Penghubung Custom Schema)
    if ($current_version < 11) {
        // Table acad_buku_types
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_buku_types` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `nama_jenis` VARCHAR(100) NOT NULL,
                    `deskripsi` VARCHAR(255) DEFAULT NULL,
                    `warna_badge` VARCHAR(50) NOT NULL DEFAULT 'badge-info',
                    `urutan` INT(11) NOT NULL DEFAULT 0,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_nama_jenis` (`nama_jenis`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");

            $checkTypes = $pdo->query("SELECT COUNT(*) FROM `acad_buku_types`")->fetchColumn();
            if ((int)$checkTypes === 0) {
                $defaults = [
                    ['Keterlambatan', 'Catatan siswa terlambat masuk sekolah', 'badge-warning', 1],
                    ['Pelanggaran', 'Catatan pelanggaran tata tertib sekolah', 'badge-danger', 2],
                    ['Prestasi', 'Penghargaan / prestasi akademik & non-akademik', 'badge-success', 3],
                    ['Screening', 'Catatan screening kesehatan / perilaku siswa', 'badge-info', 4],
                    ['Konsultasi', 'Bimbingan dan konseling siswa', 'badge-primary', 5]
                ];
                $stmt = $pdo->prepare("INSERT IGNORE INTO `acad_buku_types` (`nama_jenis`, `deskripsi`, `warna_badge`, `urutan`) VALUES (?,?,?,?)");
                foreach ($defaults as $d) {
                    $stmt->execute($d);
                }
            }
        } catch (Exception $e) {}

        // Table acad_buku_penghubung
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `acad_buku_penghubung` (
                    `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `student_id` INT(11) UNSIGNED NOT NULL COMMENT 'References students.id',
                    `kelas_id` INT(10) UNSIGNED NOT NULL,
                    `academic_year_id` INT(11) UNSIGNED NOT NULL,
                    `jenis` VARCHAR(100) NOT NULL DEFAULT 'Konsultasi',
                    `tanggal` DATE NOT NULL,
                    `catatan` TEXT NOT NULL,
                    `dicatat_oleh` INT(11) UNSIGNED DEFAULT NULL COMMENT 'user_id guru',
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_buku_student` (`student_id`),
                    KEY `idx_buku_kelas` (`kelas_id`),
                    KEY `idx_buku_tanggal` (`tanggal`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");
            $pdo->exec("ALTER TABLE `acad_buku_penghubung` MODIFY COLUMN `jenis` VARCHAR(100) NOT NULL DEFAULT 'Konsultasi'");
        } catch (PDOException $e) {}
    }

    // Version 12 migrations (Complete E-Examination CBT schema & Rich Text support)
    if ($current_version < 12) {
        $v12_tables = [
            "exam_mapel" => "
                CREATE TABLE IF NOT EXISTS `exam_mapel` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `nama_mapel` VARCHAR(150) NOT NULL,
                  `kode` VARCHAR(20) DEFAULT NULL,
                  `status` TINYINT(1) NOT NULL DEFAULT 1,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_bank_soal" => "
                CREATE TABLE IF NOT EXISTS `exam_bank_soal` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `mapel_id` INT UNSIGNED NOT NULL,
                  `judul` VARCHAR(200) NOT NULL,
                  `jenis` ENUM('penilaian','psikologi') NOT NULL DEFAULT 'penilaian',
                  `kategori_ujian` VARCHAR(50) DEFAULT NULL,
                  `tahun_ajaran` VARCHAR(20) DEFAULT NULL,
                  `semester` ENUM('1','2') DEFAULT '1',
                  `kelas` VARCHAR(30) DEFAULT NULL,
                  `created_by` INT UNSIGNED DEFAULT NULL,
                  `status` TINYINT(1) NOT NULL DEFAULT 1,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  KEY `idx_mapel` (`mapel_id`),
                  KEY `idx_jenis` (`jenis`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_soal" => "
                CREATE TABLE IF NOT EXISTS `exam_soal` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `bank_soal_id` INT UNSIGNED NOT NULL,
                  `tipe_soal` ENUM('benar_salah','benar_salah_tabel','menjodohkan','pilihan_satu','pilihan_banyak','jawaban_singkat','esai','jawaban_suara') NOT NULL,
                  `pertanyaan` LONGTEXT NOT NULL,
                  `opsi` JSON DEFAULT NULL,
                  `kunci_jawaban` JSON DEFAULT NULL,
                  `pembahasan` LONGTEXT DEFAULT NULL,
                  `bobot` DECIMAL(5,2) NOT NULL DEFAULT 1.00,
                  `gambar` VARCHAR(255) DEFAULT NULL,
                  `audio` VARCHAR(255) DEFAULT NULL,
                  `urutan` INT NOT NULL DEFAULT 0,
                  `status` TINYINT(1) NOT NULL DEFAULT 1,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  KEY `idx_bank` (`bank_soal_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_psikologi_hasil" => "
                CREATE TABLE IF NOT EXISTS `exam_psikologi_hasil` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `bank_soal_id` INT UNSIGNED NOT NULL,
                  `kode_hasil` VARCHAR(50) NOT NULL,
                  `deskripsi` TEXT NOT NULL,
                  `rentang_min` DECIMAL(5,2) NOT NULL DEFAULT 0,
                  `rentang_max` DECIMAL(5,2) NOT NULL DEFAULT 100,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  KEY `idx_bank` (`bank_soal_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_ujian" => "
                CREATE TABLE IF NOT EXISTS `exam_ujian` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `judul` VARCHAR(200) NOT NULL,
                  `bank_soal_id` INT UNSIGNED NOT NULL,
                  `jenis` ENUM('penilaian','psikologi') NOT NULL DEFAULT 'penilaian',
                  `durasi_menit` INT NOT NULL DEFAULT 60,
                  `acak_soal` TINYINT(1) NOT NULL DEFAULT 0,
                  `acak_opsi` TINYINT(1) NOT NULL DEFAULT 0,
                  `tampil_nilai` TINYINT(1) NOT NULL DEFAULT 1,
                  `token` VARCHAR(10) DEFAULT NULL,
                  `tgl_mulai` DATETIME DEFAULT NULL,
                  `tgl_selesai` DATETIME DEFAULT NULL,
                  `status` ENUM('draft','aktif','selesai') NOT NULL DEFAULT 'draft',
                  `created_by` INT UNSIGNED DEFAULT NULL,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  KEY `idx_bank` (`bank_soal_id`),
                  KEY `idx_status` (`status`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_ujian_kelas" => "
                CREATE TABLE IF NOT EXISTS `exam_ujian_kelas` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `ujian_id` INT UNSIGNED NOT NULL,
                  `kelas` VARCHAR(30) NOT NULL,
                  PRIMARY KEY (`id`),
                  UNIQUE KEY `uk_ujian_kelas` (`ujian_id`, `kelas`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_sesi" => "
                CREATE TABLE IF NOT EXISTS `exam_sesi` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `ujian_id` INT UNSIGNED NOT NULL,
                  `student_id` INT UNSIGNED NOT NULL,
                  `waktu_mulai` DATETIME NOT NULL,
                  `waktu_selesai` DATETIME DEFAULT NULL,
                  `sisa_detik` INT DEFAULT NULL,
                  `status` ENUM('mengerjakan','berlangsung','selesai','dihentikan','didiskualifikasi') NOT NULL DEFAULT 'mengerjakan',
                  `ip_address` VARCHAR(45) DEFAULT NULL,
                  `user_agent` TEXT DEFAULT NULL,
                  `pelanggaran` INT NOT NULL DEFAULT 0,
                  `nilai_akhir` DECIMAL(5,2) DEFAULT NULL,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  UNIQUE KEY `uk_sesi` (`ujian_id`, `student_id`),
                  KEY `idx_ujian` (`ujian_id`),
                  KEY `idx_student` (`student_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_jawaban" => "
                CREATE TABLE IF NOT EXISTS `exam_jawaban` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `sesi_id` INT UNSIGNED NOT NULL,
                  `soal_id` INT UNSIGNED NOT NULL,
                  `urutan` INT NOT NULL DEFAULT 0,
                  `opsi_acak` TEXT DEFAULT NULL,
                  `jawaban` LONGTEXT DEFAULT NULL,
                  `jawaban_voice` VARCHAR(255) DEFAULT NULL,
                  `is_ragu` TINYINT(1) NOT NULL DEFAULT 0,
                  `skor` DECIMAL(5,2) DEFAULT NULL,
                  `ai_feedback` TEXT DEFAULT NULL,
                  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  UNIQUE KEY `uk_jawaban` (`sesi_id`, `soal_id`),
                  KEY `idx_sesi` (`sesi_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",
            "exam_cheat_log" => "
                CREATE TABLE IF NOT EXISTS `exam_cheat_log` (
                  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                  `sesi_id` INT UNSIGNED NOT NULL,
                  `jenis` VARCHAR(50) NOT NULL,
                  `detail` TEXT DEFAULT NULL,
                  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                  PRIMARY KEY (`id`),
                  KEY `idx_sesi` (`sesi_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            "
        ];

        foreach ($v12_tables as $tbl => $sql) {
            try {
                $pdo->exec($sql);
            } catch (PDOException $e) {}
        }

        // Ensure column types support long HTML & rich text
        try {
            $pdo->exec("ALTER TABLE `exam_soal` MODIFY COLUMN `pertanyaan` LONGTEXT NOT NULL");
        } catch (PDOException $e) {}
        try {
            $pdo->exec("ALTER TABLE `exam_soal` MODIFY COLUMN `pembahasan` LONGTEXT DEFAULT NULL");
        } catch (PDOException $e) {}
        try {
            $pdo->exec("ALTER TABLE `exam_jawaban` MODIFY COLUMN `jawaban` LONGTEXT DEFAULT NULL");
        } catch (PDOException $e) {}
    }

    // Version 13 migrations (3 Sesi Absensi: Masuk, Istirahat, Pulang untuk Siswa & Guru)
    if ($current_version < 13) {
        // 1. Update acad_absensi_guru to support sesi
        try {
            $cols = $pdo->query("SHOW COLUMNS FROM acad_absensi_guru")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('sesi', $cols)) {
                $pdo->exec("ALTER TABLE `acad_absensi_guru` ADD COLUMN `sesi` ENUM('masuk', 'istirahat', 'pulang') NOT NULL DEFAULT 'masuk' AFTER `tanggal`");
            }
        } catch (Exception $e) {}

        // Ensure status column has 'T' in acad_absensi_guru
        try {
            $pdo->exec("ALTER TABLE `acad_absensi_guru` MODIFY COLUMN `status` ENUM('H','S','I','A','T') NOT NULL DEFAULT 'H'");
        } catch (Exception $e) {}

        // Replace unique key in acad_absensi_guru to include sesi
        try {
            $indexes = $pdo->query("SHOW INDEX FROM acad_absensi_guru")->fetchAll();
            $indexNames = array_unique(array_column($indexes, 'Key_name'));
            if (in_array('uk_guru_tanggal', $indexNames)) {
                $pdo->exec("ALTER TABLE `acad_absensi_guru` DROP INDEX `uk_guru_tanggal`");
            }
            if (in_array('unique_guru_tanggal', $indexNames)) {
                $pdo->exec("ALTER TABLE `acad_absensi_guru` DROP INDEX `unique_guru_tanggal`");
            }
            if (in_array('guru_tanggal_unique', $indexNames)) {
                $pdo->exec("ALTER TABLE `acad_absensi_guru` DROP INDEX `guru_tanggal_unique`");
            }
            if (!in_array('uk_guru_tgl_sesi', $indexNames)) {
                $pdo->exec("ALTER TABLE `acad_absensi_guru` ADD UNIQUE KEY `uk_guru_tgl_sesi` (`guru_id`, `tanggal`, `sesi`)");
            }
            if (!in_array('idx_guru_tgl_sesi', $indexNames)) {
                $pdo->exec("ALTER TABLE `acad_absensi_guru` ADD INDEX `idx_guru_tgl_sesi` (`tanggal`, `sesi`)");
            }
        } catch (Exception $e) {}

        // Ensure acad_absensi has status 'T'
        try {
            $pdo->exec("ALTER TABLE `acad_absensi` MODIFY COLUMN `status` ENUM('H','S','I','A','T') NOT NULL DEFAULT 'H'");
        } catch (Exception $e) {}

        // Default settings for Siswa & Guru
        upsert_setting('waktu_terlambat_siswa', '06:30:00', 'text', 'Batas jam masuk / terlambat absensi siswa');
        upsert_setting('waktu_istirahat_siswa_mulai', '09:30:00', 'text', 'Jam mulai istirahat siswa');
        upsert_setting('waktu_istirahat_siswa_selesai', '10:15:00', 'text', 'Jam selesai istirahat siswa');
        upsert_setting('waktu_pulang_siswa', '15:30:00', 'text', 'Jam batas pulang siswa');
        upsert_setting('waktu_pulang_siswa_mulai', '13:30:00', 'text', 'Jam mulai tap mesin untuk absen pulang siswa');

        upsert_setting('waktu_terlambat_guru', '06:30:00', 'text', 'Batas jam masuk / terlambat absensi guru');
        upsert_setting('waktu_istirahat_guru_mulai', '12:00:00', 'text', 'Jam mulai istirahat guru');
        upsert_setting('waktu_istirahat_guru_selesai', '13:00:00', 'text', 'Jam selesai istirahat guru');
        upsert_setting('waktu_pulang_guru', '15:30:00', 'text', 'Jam pulang guru');
        upsert_setting('wa_guru_mulai_pulang', '13:00:00', 'text', 'Jam mulai tap mesin untuk absen pulang guru');
    }

    // Version 15 migrations (E-Examination metode_login in exam_ujian)
    if ($current_version < 15) {
        try {
            $checkTable = $pdo->query("SHOW TABLES LIKE 'exam_ujian'")->fetch();
            if ($checkTable) {
                $cols = $pdo->query("SHOW COLUMNS FROM `exam_ujian` LIKE 'metode_login'")->fetchAll();
                if (empty($cols)) {
                    $pdo->exec("ALTER TABLE `exam_ujian` ADD COLUMN `metode_login` ENUM('nis_dob','examcard') NOT NULL DEFAULT 'nis_dob' AFTER `jenis`");
                }
            }
        } catch (Exception $e) {}
    }

    // Version 16 migrations (E-Examination audio_play_limit in exam_soal)
    if ($current_version < 16) {
        try {
            $checkSoal = $pdo->query("SHOW TABLES LIKE 'exam_soal'")->fetch();
            if ($checkSoal) {
                $cols = $pdo->query("SHOW COLUMNS FROM `exam_soal` LIKE 'audio_play_limit'")->fetchAll();
                if (empty($cols)) {
                    $pdo->exec("ALTER TABLE `exam_soal` ADD COLUMN `audio_play_limit` INT NOT NULL DEFAULT 0 AFTER `audio`");
                }
            }
        } catch (Exception $e) {}
    }

    // Version 17 migrations (Portal Role & Module Access Permission System)
    if ($current_version < 17) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `portal_roles_def` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `nama` VARCHAR(100) NOT NULL,
                    `deskripsi` VARCHAR(255) DEFAULT NULL,
                    `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");

            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `portal_role_permissions` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `role_id` INT(11) UNSIGNED NOT NULL,
                    `permission_key` VARCHAR(100) NOT NULL,
                    PRIMARY KEY (`id`),
                    KEY `idx_portal_role_id` (`role_id`),
                    KEY `idx_portal_perm_key` (`permission_key`),
                    CONSTRAINT `fk_portal_role_perms` FOREIGN KEY (`role_id`) REFERENCES `portal_roles_def`(`id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");

            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `portal_user_roles` (
                    `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `user_id` INT(11) UNSIGNED NOT NULL,
                    `role_id` INT(11) UNSIGNED NOT NULL,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_portal_user` (`user_id`),
                    CONSTRAINT `fk_portal_user_roles_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
                    CONSTRAINT `fk_portal_user_roles_def` FOREIGN KEY (`role_id`) REFERENCES `portal_roles_def`(`id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ");

            // Seed default roles if empty
            $count = (int)$pdo->query("SELECT COUNT(*) FROM `portal_roles_def`")->fetchColumn();
            if ($count === 0) {
                // 1. Superadmin role
                $pdo->exec("
                    INSERT INTO `portal_roles_def` (`nama`, `deskripsi`, `is_locked`)
                    VALUES ('Super Administrator', 'Akses penuh ke semua modul dan administrasi sistem E-Portal', 1)
                ");
                $superadminRoleId = (int)$pdo->lastInsertId();

                $allPerms = [
                    '*',
                    'admin_panel', 'admin_dashboard', 'academic_years_manage', 'students_manage',
                    'siswa_lulus_manage', 'foto_siswa_manage', 'gurus_manage', 'referensi_manage',
                    'users_manage', 'modules_manage', 'roles_manage', 'settings_manage', 'reset_data_manage'
                ];
                $modules = $pdo->query("SELECT slug FROM `modules`")->fetchAll(PDO::FETCH_COLUMN);
                foreach ($modules as $slug) {
                    $allPerms[] = 'module_' . $slug;
                }

                $stmtP = $pdo->prepare("INSERT IGNORE INTO `portal_role_permissions` (`role_id`, `permission_key`) VALUES (?, ?)");
                foreach (array_unique($allPerms) as $pk) {
                    $stmtP->execute([$superadminRoleId, $pk]);
                }

                // 2. Operator Sarpras role
                $pdo->exec("
                    INSERT INTO `portal_roles_def` (`nama`, `deskripsi`, `is_locked`)
                    VALUES ('Operator Sarpras', 'Akses khusus modul E-Sarpras dan referensi terkait', 0)
                ");
                $sarprasRoleId = (int)$pdo->lastInsertId();
                $sarprasPerms = ['module_e-sarpras', 'admin_panel', 'admin_dashboard', 'referensi_manage'];
                foreach ($sarprasPerms as $pk) {
                    $stmtP->execute([$sarprasRoleId, $pk]);
                }

                // 3. Staff Kesiswaan & Ujian role
                $pdo->exec("
                    INSERT INTO `portal_roles_def` (`nama`, `deskripsi`, `is_locked`)
                    VALUES ('Staff Kesiswaan & Ujian', 'Akses modul E-Xam Card, E-Examination, dan data siswa', 0)
                ");
                $examRoleId = (int)$pdo->lastInsertId();
                $examPerms = ['module_e-xam-card', 'module_e-examination', 'admin_panel', 'admin_dashboard', 'students_manage', 'foto_siswa_manage'];
                foreach ($examPerms as $pk) {
                    $stmtP->execute([$examRoleId, $pk]);
                }

                // 4. Guru Pengajar role
                $pdo->exec("
                    INSERT INTO `portal_roles_def` (`nama`, `deskripsi`, `is_locked`)
                    VALUES ('Guru Pengajar', 'Akses modul pembelajaran, jadwal, dan kurikulum', 0)
                ");
                $guruRoleId = (int)$pdo->lastInsertId();
                $guruPerms = ['module_e-schedule', 'module_e-performance', 'module_e-academic', 'module_e-examination', 'module_landing-page'];
                foreach ($guruPerms as $pk) {
                    $stmtP->execute([$guruRoleId, $pk]);
                }

                // Auto assign superadmin users to Super Administrator role
                $saUsers = $pdo->query("SELECT id FROM users WHERE role = 'superadmin'")->fetchAll(PDO::FETCH_COLUMN);
                $stmtAssign = $pdo->prepare("INSERT IGNORE INTO `portal_user_roles` (`user_id`, `role_id`) VALUES (?, ?)");
                foreach ($saUsers as $uid) {
                    $stmtAssign->execute([$uid, $superadminRoleId]);
                }
            }
        } catch (Exception $e) {}
    }

    // Version 18 migrations (Ensure ref_kelas table exists and users table has kode_guru, no_hp)
    if ($current_version < 18) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `ref_kelas` (
                    `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
                    `tingkat` VARCHAR(50) NOT NULL,
                    `nama_kelas` VARCHAR(100) NOT NULL,
                    `wali_kelas_id` INT(11) UNSIGNED NULL DEFAULT NULL,
                    `keterangan` VARCHAR(255) NULL DEFAULT '',
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_tingkat` (`tingkat`),
                    KEY `idx_nama_kelas` (`nama_kelas`),
                    KEY `idx_wali_kelas` (`wali_kelas_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            ");
        } catch (Exception $e) {}

        try {
            $cols = $pdo->query("DESCRIBE users")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('kode_guru', $cols, true)) {
                $pdo->exec("ALTER TABLE users ADD COLUMN kode_guru VARCHAR(10) NULL AFTER username");
            }
            if (!in_array('no_hp', $cols, true)) {
                $pdo->exec("ALTER TABLE users ADD COLUMN no_hp VARCHAR(30) NULL AFTER email");
            }
        } catch (Exception $e) {}

        // Auto-seed classes into ref_kelas from students if ref_kelas is empty
        try {
            $refCount = (int)$pdo->query("SELECT COUNT(*) FROM ref_kelas")->fetchColumn();
            if ($refCount === 0) {
                $stmt = $pdo->query("SELECT DISTINCT kelas FROM students WHERE kelas IS NOT NULL AND kelas != ''");
                $studentClasses = $stmt->fetchAll(PDO::FETCH_COLUMN);
                $stmtInsert = $pdo->prepare("INSERT INTO ref_kelas (tingkat, nama_kelas, keterangan) VALUES (?, ?, ?)");
                foreach ($studentClasses as $rawKelas) {
                    $rawKelasTrimmed = trim($rawKelas);
                    if (!$rawKelasTrimmed) continue;
                    if (preg_match('/^([a-zA-Z0-9]+)[\s\.\-](.+)$/', $rawKelasTrimmed, $matches)) {
                        $tingkat = $matches[1];
                    } else {
                        $tingkat = $rawKelasTrimmed;
                    }
                    $stmtInsert->execute([$tingkat, $rawKelasTrimmed, 'Sinkronisasi Otomatis dari Data Siswa']);
                }
            }
        } catch (Exception $e) {}
    }

    // Version 19 migrations (Ensure perf tables match utf8mb4_unicode_ci collation & perf_siswa username index)
    if ($current_version < 19) {
        $perfTables = ['perf_siswa', 'perf_users', 'perf_ptk', 'perf_siswa_guru', 'perf_sampling', 'perf_roles', 'perf_penilaian', 'perf_progress', 'perf_sessions', 'perf_aturan_sejawat', 'perf_periode', 'perf_instrumen', 'perf_deskripsi'];
        foreach ($perfTables as $t) {
            try {
                $pdo->exec("ALTER TABLE `$t` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            } catch (Exception $e) {}
        }
        mig_ensure_index($pdo, 'perf_siswa', 'idx_perf_siswa_username', '`username`');
    }

    // Version 20 migrations (Ensure perf_deskripsi table exists and has predikat column)
    if ($current_version < 20) {
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `perf_deskripsi` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `tupoksi` VARCHAR(100) NOT NULL,
                `predikat` VARCHAR(50) DEFAULT NULL,
                `min_nilai` DECIMAL(5,2) NOT NULL,
                `max_nilai` DECIMAL(5,2) NOT NULL,
                `deskripsi` TEXT NOT NULL,
                PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

            $cols = $pdo->query("SHOW COLUMNS FROM `perf_deskripsi` LIKE 'predikat'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec("ALTER TABLE `perf_deskripsi` ADD COLUMN `predikat` VARCHAR(50) DEFAULT NULL AFTER `tupoksi`");
            }
        } catch (Exception $e) {}
    }

    // Version 21 migrations (Guaranteed check for perf_deskripsi table and predikat column)
    if ($current_version < 21) {
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `perf_deskripsi` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `tupoksi` VARCHAR(100) NOT NULL,
                `predikat` VARCHAR(50) DEFAULT NULL,
                `min_nilai` DECIMAL(5,2) NOT NULL,
                `max_nilai` DECIMAL(5,2) NOT NULL,
                `deskripsi` TEXT NOT NULL,
                PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

            $cols = $pdo->query("SHOW COLUMNS FROM `perf_deskripsi` LIKE 'predikat'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec("ALTER TABLE `perf_deskripsi` ADD COLUMN `predikat` VARCHAR(50) DEFAULT NULL AFTER `tupoksi`");
            }
        } catch (Exception $e) {}
    }

    // Version 22 migrations (E-Curriculum & Guru App: Foto Catatan BK, Jurnal Foto Kegiatan, Hari Libur & Buku Types)
    if ($current_version < 22) {
        // 1. Table acad_buku_types
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `acad_buku_types` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `nama_jenis` VARCHAR(100) NOT NULL,
                `deskripsi` VARCHAR(255) DEFAULT NULL,
                `warna_badge` VARCHAR(50) NOT NULL DEFAULT 'badge-info',
                `urutan` INT(11) NOT NULL DEFAULT 0,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_nama_jenis` (`nama_jenis`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            $checkBukuTypes = $pdo->query("SELECT COUNT(*) FROM `acad_buku_types`")->fetchColumn();
            if ((int)$checkBukuTypes === 0) {
                $defaultBukuTypes = [
                    ['Keterlambatan', 'Catatan siswa terlambat masuk sekolah', 'badge-warning', 1],
                    ['Pelanggaran', 'Catatan pelanggaran tata tertib sekolah', 'badge-danger', 2],
                    ['Prestasi', 'Penghargaan / prestasi akademik & non-akademik', 'badge-success', 3],
                    ['Screening', 'Catatan screening kesehatan / perilaku siswa', 'badge-info', 4],
                    ['Konsultasi', 'Bimbingan dan konseling siswa', 'badge-primary', 5]
                ];
                $stmtBT = $pdo->prepare("INSERT IGNORE INTO `acad_buku_types` (`nama_jenis`, `deskripsi`, `warna_badge`, `urutan`) VALUES (?,?,?,?)");
                foreach ($defaultBukuTypes as $dbt) {
                    $stmtBT->execute($dbt);
                }
            }
        } catch (Exception $e) {}

        // 2. Table acad_buku_penghubung & column foto
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `acad_buku_penghubung` (
                `id` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
                `student_id` INT(11) UNSIGNED NOT NULL,
                `kelas_id` INT(10) UNSIGNED NOT NULL,
                `academic_year_id` INT(11) UNSIGNED NOT NULL,
                `jenis` VARCHAR(100) NOT NULL DEFAULT 'Konsultasi',
                `tanggal` DATE NOT NULL,
                `catatan` TEXT NOT NULL,
                `foto` TEXT DEFAULT NULL,
                `dicatat_oleh` INT(11) UNSIGNED DEFAULT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                KEY `idx_student` (`student_id`),
                KEY `idx_kelas` (`kelas_id`),
                KEY `idx_tanggal` (`tanggal`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            $cols = $pdo->query("SHOW COLUMNS FROM `acad_buku_penghubung` LIKE 'foto'")->fetchAll();
            if (empty($cols)) {
                $pdo->exec("ALTER TABLE `acad_buku_penghubung` ADD COLUMN `foto` TEXT DEFAULT NULL AFTER `catatan`");
            }

            $pdo->exec("ALTER TABLE `acad_buku_penghubung` MODIFY COLUMN `jenis` VARCHAR(100) NOT NULL DEFAULT 'Konsultasi'");
        } catch (Exception $e) {}

        // 3. Table acad_jurnal column foto_kegiatan
        try {
            $checkJurnal = $pdo->query("SHOW TABLES LIKE 'acad_jurnal'")->fetch();
            if ($checkJurnal) {
                $colsJurnal = $pdo->query("SHOW COLUMNS FROM `acad_jurnal` LIKE 'foto_kegiatan'")->fetchAll();
                if (empty($colsJurnal)) {
                    $pdo->exec("ALTER TABLE `acad_jurnal` ADD COLUMN `foto_kegiatan` TEXT DEFAULT NULL AFTER `catatan`");
                }
            }
        } catch (Exception $e) {}

        // 4. Table acad_hari_libur
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `acad_hari_libur` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `academic_year_id` INT(11) UNSIGNED NOT NULL,
                `tanggal` DATE NOT NULL,
                `keterangan` VARCHAR(255) NOT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_year_tanggal` (`academic_year_id`, `tanggal`),
                KEY `idx_tanggal` (`tanggal`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");
        } catch (Exception $e) {}

        // 5. Table acad_documents & acad_document_types
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `acad_document_types` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `name` VARCHAR(100) NOT NULL,
                `code` VARCHAR(50) NOT NULL,
                `description` VARCHAR(255) DEFAULT NULL,
                `is_active` TINYINT(1) NOT NULL DEFAULT 1,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_code` (`code`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            $pdo->exec("CREATE TABLE IF NOT EXISTS `acad_documents` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `user_id` INT(11) UNSIGNED NOT NULL,
                `type_id` INT(11) UNSIGNED NOT NULL,
                `title` VARCHAR(255) NOT NULL,
                `file_path` VARCHAR(255) NOT NULL,
                `file_name` VARCHAR(255) NOT NULL,
                `file_size` INT(11) UNSIGNED NOT NULL DEFAULT 0,
                `file_ext` VARCHAR(10) NOT NULL,
                `status` ENUM('Pending', 'Verified', 'Rejected') NOT NULL DEFAULT 'Pending',
                `feedback` TEXT DEFAULT NULL,
                `verified_by` INT(11) UNSIGNED DEFAULT NULL,
                `verified_at` DATETIME DEFAULT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                KEY `idx_doc_user` (`user_id`),
                KEY `idx_doc_type` (`type_id`),
                KEY `idx_doc_status` (`status`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");
        } catch (Exception $e) {}
    }

    // Version 23 migrations (Jurnal Guru Wali: link individual student perwalian to journal)
    if ($current_version < 23) {
        try {
            $checkJurnal = $pdo->query("SHOW TABLES LIKE 'acad_jurnal'")->fetch();
            if ($checkJurnal) {
                $colsJurnal = $pdo->query("SHOW COLUMNS FROM `acad_jurnal` LIKE 'student_id'")->fetchAll();
                if (empty($colsJurnal)) {
                    $pdo->exec("ALTER TABLE `acad_jurnal` ADD COLUMN `student_id` INT(11) UNSIGNED DEFAULT NULL AFTER `guru_id`");
                    $pdo->exec("ALTER TABLE `acad_jurnal` ADD INDEX `idx_jurnal_student` (`student_id`)");
                }
            }
        } catch (Exception $e) {}
    }

    // Version 24 migrations (Collation utf8mb4_unicode_ci & Wali Kelas synchronization across tables)
    if ($current_version < 24) {
        try {
            $pdo->exec("ALTER TABLE `ref_kelas` MODIFY `nama_kelas` VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL");
            $pdo->exec("UPDATE sch_kelas sk JOIN ref_kelas rk ON sk.nama_kelas = rk.nama_kelas SET sk.wali_id = rk.wali_kelas_id WHERE rk.wali_kelas_id IS NOT NULL");
            $pdo->exec("UPDATE acad_kelas ak JOIN ref_kelas rk ON ak.nama_kelas = rk.nama_kelas SET ak.wali_id = rk.wali_kelas_id WHERE rk.wali_kelas_id IS NOT NULL");
        } catch (Exception $e) {}
    }

    // Version 25 migrations (E-Examination: Koreksi Manual Guru & Status Skoring)
    if ($current_version < 25) {
        try {
            $checkSesi = $pdo->query("SHOW TABLES LIKE 'exam_sesi'")->fetch();
            if ($checkSesi) {
                $colsSesi = $pdo->query("SHOW COLUMNS FROM `exam_sesi` LIKE 'status_koreksi'")->fetchAll();
                if (empty($colsSesi)) {
                    $pdo->exec("ALTER TABLE `exam_sesi` ADD COLUMN `status_koreksi` ENUM('belum_dikoreksi', 'sudah_dikoreksi') NOT NULL DEFAULT 'belum_dikoreksi' AFTER `nilai_akhir`");
                }
                $colsOleh = $pdo->query("SHOW COLUMNS FROM `exam_sesi` LIKE 'dikoreksi_oleh'")->fetchAll();
                if (empty($colsOleh)) {
                    $pdo->exec("ALTER TABLE `exam_sesi` ADD COLUMN `dikoreksi_oleh` INT(10) UNSIGNED DEFAULT NULL AFTER `status_koreksi`");
                }
                $colsPada = $pdo->query("SHOW COLUMNS FROM `exam_sesi` LIKE 'dikoreksi_pada'")->fetchAll();
                if (empty($colsPada)) {
                    $pdo->exec("ALTER TABLE `exam_sesi` ADD COLUMN `dikoreksi_pada` DATETIME DEFAULT NULL AFTER `dikoreksi_oleh`");
                }
            }

            $checkJawaban = $pdo->query("SHOW TABLES LIKE 'exam_jawaban'")->fetch();
            if ($checkJawaban) {
                $colsCatatan = $pdo->query("SHOW COLUMNS FROM `exam_jawaban` LIKE 'catatan_guru'")->fetchAll();
                if (empty($colsCatatan)) {
                    $pdo->exec("ALTER TABLE `exam_jawaban` ADD COLUMN `catatan_guru` TEXT DEFAULT NULL AFTER `ai_feedback`");
                }
                $colsManual = $pdo->query("SHOW COLUMNS FROM `exam_jawaban` LIKE 'is_koreksi_manual'")->fetchAll();
                if (empty($colsManual)) {
                    $pdo->exec("ALTER TABLE `exam_jawaban` ADD COLUMN `is_koreksi_manual` TINYINT(1) NOT NULL DEFAULT 0 AFTER `catatan_guru`");
                }
            }
        } catch (Exception $e) {}
    }

    // Version 26 migrations (Consolidate runtime DDL, security tables/tokens & composite performance indexes)
    if ($current_version < 26) {
        // 1. Server-side application secret key for HMAC signatures
        try {
            $existingSecret = get_setting('app_secret_key', '');
            if (strlen((string)$existingSecret) < 32) {
                upsert_setting('app_secret_key', bin2hex(random_bytes(32)), 'text', 'Server signing secret');
            }
        } catch (Exception $e) {}

        // 2. Revocable student sessions table for Siswa PWA
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `student_sessions` (
                `id` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
                `student_id` INT(11) UNSIGNED NOT NULL,
                `token` VARCHAR(128) NOT NULL,
                `expired_at` DATETIME NOT NULL,
                `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                UNIQUE KEY `uk_student_session_token` (`token`),
                KEY `idx_student_session_student` (`student_id`),
                KEY `idx_student_session_expired` (`expired_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        } catch (Exception $e) {}

        // 3. Consolidate schema columns that were previously ALTERed per-request
        try {
            if (mig_has_table($pdo, 'acad_absensi')) {
                $pdo->exec("ALTER TABLE `acad_absensi` MODIFY COLUMN `status` VARCHAR(10) NOT NULL DEFAULT 'H'");
            }
            if (mig_has_table($pdo, 'acad_absensi_guru')) {
                if (!mig_has_column($pdo, 'acad_absensi_guru', 'academic_year_id')) {
                    $pdo->exec("ALTER TABLE `acad_absensi_guru` ADD COLUMN `academic_year_id` BIGINT(20) UNSIGNED DEFAULT NULL AFTER `guru_id`");
                }
                if (!mig_has_column($pdo, 'acad_absensi_guru', 'year_id')) {
                    $pdo->exec("ALTER TABLE `acad_absensi_guru` ADD COLUMN `year_id` BIGINT(20) UNSIGNED NULL DEFAULT NULL AFTER `guru_id`");
                } else {
                    $pdo->exec("ALTER TABLE `acad_absensi_guru` MODIFY COLUMN `year_id` BIGINT(20) UNSIGNED NULL DEFAULT NULL");
                }
                if (!mig_has_column($pdo, 'acad_absensi_guru', 'sesi')) {
                    $pdo->exec("ALTER TABLE `acad_absensi_guru` ADD COLUMN `sesi` ENUM('masuk','istirahat','pulang') NOT NULL DEFAULT 'masuk' AFTER `tanggal`");
                }
                $pdo->exec("ALTER TABLE `acad_absensi_guru` MODIFY COLUMN `status` VARCHAR(10) NOT NULL DEFAULT 'H'");
                mig_drop_index($pdo, 'acad_absensi_guru', 'guru_tanggal_unique');
                mig_drop_index($pdo, 'acad_absensi_guru', 'uk_guru_tanggal');
                mig_drop_index($pdo, 'acad_absensi_guru', 'unique_guru_tanggal');
                mig_ensure_index($pdo, 'acad_absensi_guru', 'uk_guru_tgl_sesi', '`guru_id`, `tanggal`, `sesi`', true);
                mig_ensure_index($pdo, 'acad_absensi_guru', 'idx_guru_tgl_sesi', '`tanggal`, `sesi`');
            }
            if (mig_has_table($pdo, 'acad_buku_penghubung')) {
                if (!mig_has_column($pdo, 'acad_buku_penghubung', 'foto')) {
                    $pdo->exec("ALTER TABLE `acad_buku_penghubung` ADD COLUMN `foto` TEXT DEFAULT NULL AFTER `catatan`");
                }
                $pdo->exec("ALTER TABLE `acad_buku_penghubung` MODIFY COLUMN `jenis` VARCHAR(100) NOT NULL DEFAULT 'Konsultasi'");
            }
            if (mig_has_table($pdo, 'acad_izin_siswa')) {
                $pdo->exec("ALTER TABLE `acad_izin_siswa` MODIFY COLUMN `status` ENUM('Pending','Disetujui','Ditolak','Approved','Rejected') NOT NULL DEFAULT 'Pending'");
            }
            if (mig_has_table($pdo, 'exam_ujian') && !mig_has_column($pdo, 'exam_ujian', 'metode_login')) {
                $pdo->exec("ALTER TABLE `exam_ujian` ADD COLUMN `metode_login` ENUM('nis_dob','examcard') NOT NULL DEFAULT 'nis_dob' AFTER `jenis`");
            }
            if (mig_has_table($pdo, 'exam_soal') && !mig_has_column($pdo, 'exam_soal', 'audio_play_limit')) {
                $pdo->exec("ALTER TABLE `exam_soal` ADD COLUMN `audio_play_limit` INT NOT NULL DEFAULT 0 AFTER `audio`");
            }
            if (mig_has_table($pdo, 'exam_student_login') && !mig_has_column($pdo, 'exam_student_login', 'session_token')) {
                $pdo->exec("ALTER TABLE `exam_student_login` ADD COLUMN `session_token` VARCHAR(128) DEFAULT NULL AFTER `sesi_id`");
            }
            if (mig_has_table($pdo, 'perf_instrumen')) {
                if (!mig_has_column($pdo, 'perf_instrumen', 'tipe_jawaban')) {
                    $pdo->exec("ALTER TABLE `perf_instrumen` ADD COLUMN `tipe_jawaban` VARCHAR(20) DEFAULT 'angka'");
                }
                if (!mig_has_column($pdo, 'perf_instrumen', 'skor_ya')) {
                    $pdo->exec("ALTER TABLE `perf_instrumen` ADD COLUMN `skor_ya` DECIMAL(5,2) DEFAULT 100.00");
                }
                if (!mig_has_column($pdo, 'perf_instrumen', 'skor_tidak')) {
                    $pdo->exec("ALTER TABLE `perf_instrumen` ADD COLUMN `skor_tidak` DECIMAL(5,2) DEFAULT 0.00");
                }
            }
            if (mig_has_table($pdo, 'absen_mesin') && !mig_has_column($pdo, 'absen_mesin', 'force_sync')) {
                $pdo->exec("ALTER TABLE `absen_mesin` ADD COLUMN `force_sync` TINYINT(1) NOT NULL DEFAULT 0 AFTER `last_sync`");
            }
            if (mig_has_table($pdo, 'users') && !mig_has_column($pdo, 'users', 'no_hp')) {
                $pdo->exec("ALTER TABLE `users` ADD COLUMN `no_hp` VARCHAR(30) DEFAULT NULL AFTER `role`");
            }
        } catch (Exception $e) {
            error_log('Migration v26 schema error: ' . $e->getMessage());
        }

        // 4. Add composite performance indexes across high-traffic tables
        mig_ensure_index($pdo, 'absen_logs', 'idx_pin_waktu', '`mesin_pin`, `waktu_absen`');
        mig_ensure_index($pdo, 'acad_absensi', 'idx_year_tgl_kelas', '`academic_year_id`, `tanggal`, `kelas_id`');
        mig_ensure_index($pdo, 'perf_penilaian', 'idx_perf_lookup', '`periode_id`, `penilai_type`, `penilai_id`, `dinilai_ptk_id`');
        mig_ensure_index($pdo, 'exam_sesi', 'idx_ujian_status', '`ujian_id`, `status`');
        mig_ensure_index($pdo, 'students', 'idx_nis_status', '`nis`, `status`');
        mig_ensure_index($pdo, 'students', 'idx_year_status_kelas', '`academic_year_id`, `status`, `kelas`');
        mig_ensure_index($pdo, 'students', 'idx_year_lulus', '`academic_year_id_lulus`');
        mig_ensure_index($pdo, 'users', 'idx_role_status', '`role`, `status`');
        mig_ensure_index($pdo, 'modules', 'idx_status_urutan', '`status`, `urutan`');
        mig_ensure_index($pdo, 'sarpras_peminjaman', 'idx_peminjaman_sarpras', '`sarpras_id`, `status`');

        // 5. Drop duplicate indexes
        mig_drop_index($pdo, 'sessions', 'idx_expired_at');
        mig_drop_index($pdo, 'sarpras_pj', 'user_id_2');

        // 6. Seed default settings once instead of upserting in GET settings.php
        try {
            $defaultSettings = [
                ['nama_sekolah', 'E-Portal Sekolah', 'text', 'Nama Sekolah'],
                ['icon_sekolah', '', 'image', 'Icon / Favicon Sekolah'],
                ['banner_dashboard', '', 'image', 'Banner Dashboard Utama'],
                ['tahun_ajaran_aktif', '2025/2026', 'text', 'Tahun Ajaran Aktif'],
                ['semester_aktif', 'Ganjil', 'text', 'Semester Aktif'],
                ['alamat_sekolah', '', 'text', 'Alamat Sekolah'],
                ['onesignal_app_id', '', 'text', 'OneSignal App ID'],
                ['onesignal_rest_key', '', 'text', 'OneSignal REST API Key'],
            ];
            $stmtSet = $pdo->prepare("INSERT IGNORE INTO `settings` (`setting_key`, `setting_value`, `setting_type`, `keterangan`) VALUES (?, ?, ?, ?)");
            foreach ($defaultSettings as $ds) {
                $stmtSet->execute($ds);
            }
        } catch (Exception $e) {}
    }

    // Version 27: Perbaiki role perf_users pada Wakil Kepala Sekolah, Kepala TU, Kepala Perpus, Kepala Lab yang sebelumnya terpetakan ke 'kepsek'
    if ($current_version < 27) {
        try {
            if (mig_has_table($pdo, 'perf_users') && mig_has_table($pdo, 'perf_ptk')) {
                $rowsPu = $pdo->query("
                    SELECT pu.id, pu.role, pp.jenis_ptk, pp.jabatan
                    FROM perf_users pu
                    JOIN perf_ptk pp ON pu.perf_ptk_id = pp.id
                    WHERE pu.role = 'kepsek'
                ")->fetchAll(PDO::FETCH_ASSOC);

                $stmtFixRole = $pdo->prepare("UPDATE perf_users SET role = ? WHERE id = ?");
                foreach ($rowsPu as $r) {
                    $t = strtolower(trim((string)($r['jenis_ptk'] ?? '')));
                    $j = strtolower(trim((string)($r['jabatan'] ?? '')));
                    $isTrueKepsek = (
                        strpos($t, 'wakil') === false &&
                        strpos($t, 'waka') === false &&
                        strpos($j, 'wakil') === false &&
                        strpos($j, 'waka') === false &&
                        in_array($t, ['kepala sekolah', 'plt. kepala sekolah', 'plt kepala sekolah', 'kepsek'], true)
                    );
                    if (!$isTrueKepsek) {
                        $newRole = 'guru';
                        if (strpos($t, 'tu') !== false || strpos($t, 'tata') !== false || strpos($t, 'administrasi') !== false) {
                            $newRole = 'tu';
                        } elseif (strpos($t, 'it') !== false || strpos($t, 'teknologi') !== false) {
                            $newRole = 'it';
                        } elseif (strpos($t, 'pustaka') !== false || strpos($t, 'perpus') !== false) {
                            $newRole = 'pustakawan';
                        }
                        $stmtFixRole->execute([$newRole, (int)$r['id']]);
                    }
                }
            }
        } catch (Exception $e) {
            error_log('Migration v27 error: ' . $e->getMessage());
        }
    }

    // Version 28: Native Web Push Notification tables & default attendance reminder settings
    if ($current_version < 28) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `push_subscriptions` (
                    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                    `portal` ENUM('eportal','guru','siswa') NOT NULL DEFAULT 'eportal',
                    `user_id` INT UNSIGNED NULL DEFAULT NULL,
                    `student_id` INT UNSIGNED NULL DEFAULT NULL,
                    `subscriber_key` VARCHAR(100) NULL DEFAULT NULL,
                    `user_role` VARCHAR(50) NULL DEFAULT NULL,
                    `endpoint` TEXT NOT NULL,
                    `endpoint_hash` CHAR(64) NOT NULL,
                    `p256dh` VARCHAR(255) NOT NULL,
                    `auth_token` VARCHAR(255) NOT NULL,
                    `content_encoding` VARCHAR(30) NOT NULL DEFAULT 'aes128gcm',
                    `user_agent` VARCHAR(255) NULL DEFAULT NULL,
                    `last_seen_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_endpoint_hash` (`endpoint_hash`),
                    KEY `idx_portal_user` (`portal`, `user_id`),
                    KEY `idx_portal_student` (`portal`, `student_id`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");

            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `push_dispatch_logs` (
                    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                    `tanggal` DATE NOT NULL,
                    `reminder_key` VARCHAR(60) NOT NULL,
                    `portal` VARCHAR(20) NOT NULL,
                    `sent_count` INT NOT NULL DEFAULT 0,
                    `failed_count` INT NOT NULL DEFAULT 0,
                    `details` TEXT NULL,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uk_tgl_key_portal` (`tanggal`, `reminder_key`, `portal`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");

            $stmtSet = $pdo->prepare("INSERT IGNORE INTO `settings` (`setting_key`, `setting_value`, `setting_type`, `keterangan`) VALUES (?, ?, ?, ?)");
            $pushDefaults = [
                ['push_absen_enabled', '1', 'text', 'Aktifkan notifikasi push pengingat absen otomatis'],
                ['push_absen_jam_masuk', '06:00', 'text', 'Jam mulai pengingat push absen masuk'],
                ['push_absen_jam_istirahat', '10:00', 'text', 'Jam mulai pengingat push absen istirahat guru'],
                ['push_absen_jam_pulang', '12:45', 'text', 'Jam mulai pengingat push absen pulang guru'],
            ];
            foreach ($pushDefaults as $pd) {
                $stmtSet->execute($pd);
            }
        } catch (Exception $e) {
            error_log('Migration v28 error: ' . $e->getMessage());
        }
    }

    // Version 29: Admin Notification Center (Popup Modal & Push Campaigns)
    if ($current_version < 29) {
        try {
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `notification_campaigns` (
                    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                    `title` VARCHAR(200) NOT NULL,
                    `message` TEXT NOT NULL,
                    `link_url` VARCHAR(500) NULL DEFAULT NULL,
                    `link_label` VARCHAR(80) NULL DEFAULT NULL,
                    `send_modal` TINYINT(1) NOT NULL DEFAULT 1,
                    `send_push` TINYINT(1) NOT NULL DEFAULT 0,
                    `target_group` ENUM('all','guru','siswa') NOT NULL DEFAULT 'all',
                    `target_mode` ENUM('all','tupoksi','kelas','individual') NOT NULL DEFAULT 'all',
                    `target_summary` VARCHAR(255) NULL DEFAULT NULL,
                    `total_targets` INT UNSIGNED NOT NULL DEFAULT 0,
                    `push_sent` INT UNSIGNED NOT NULL DEFAULT 0,
                    `push_failed` INT UNSIGNED NOT NULL DEFAULT 0,
                    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
                    `created_by` INT UNSIGNED NULL DEFAULT NULL,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_created_at` (`created_at`),
                    KEY `idx_active` (`is_active`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");

            $pdo->exec("
                CREATE TABLE IF NOT EXISTS `notification_recipients` (
                    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                    `campaign_id` BIGINT UNSIGNED NOT NULL,
                    `recipient_type` ENUM('guru','siswa') NOT NULL,
                    `user_id` INT UNSIGNED NULL DEFAULT NULL,
                    `student_id` INT UNSIGNED NULL DEFAULT NULL,
                    `is_read` TINYINT(1) NOT NULL DEFAULT 0,
                    `read_at` DATETIME NULL DEFAULT NULL,
                    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    KEY `idx_campaign` (`campaign_id`),
                    KEY `idx_guru_unread` (`recipient_type`, `user_id`, `is_read`, `campaign_id`),
                    KEY `idx_siswa_unread` (`recipient_type`, `student_id`, `is_read`, `campaign_id`),
                    CONSTRAINT `fk_notif_rec_campaign` FOREIGN KEY (`campaign_id`) REFERENCES `notification_campaigns`(`id`) ON DELETE CASCADE
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
            ");
        } catch (Exception $e) {
            error_log('Migration v29 error: ' . $e->getMessage());
        }
    }

    // Version 30 & 31: Separate E-Curriculum gate attendance vs Portal Guru KBM journal attendance via acad_absensi.sumber
    $schemaReady = true;
    if ($current_version < 31) {
        try {
            $schemaReady = mig_ensure_absensi_sumber($pdo, true);
        } catch (Exception $e) {
            $schemaReady = false;
            error_log('Migration v30/v31 error: ' . $e->getMessage());
        }
    }

    // Version 32: Migrate E-Curriculum module metadata, path & RBAC permissions to E-Academic
    if ($current_version < 32) {
        try {
            $hasAcademicSlug = (int)$pdo->query("SELECT COUNT(*) FROM `modules` WHERE `slug` = 'e-academic'")->fetchColumn() > 0;
            if ($hasAcademicSlug) {
                $pdo->exec("DELETE FROM `modules` WHERE `slug` = 'e-curriculum'");
            } else {
                $pdo->exec("
                    UPDATE `modules`
                    SET `nama_modul` = CASE
                            WHEN LOWER(TRIM(`nama_modul`)) IN ('e-curriculum', 'e curriculum', '') THEN 'E-Academic'
                            ELSE `nama_modul`
                        END,
                        `slug` = 'e-academic',
                        `url_path` = CASE
                            WHEN `url_path` LIKE '%modules/e-curriculum%' THEN REPLACE(`url_path`, 'modules/e-curriculum', 'modules/e-academic')
                            ELSE 'modules/e-academic/'
                        END
                    WHERE `slug` = 'e-curriculum' OR `url_path` LIKE '%e-curriculum%'
                ");
            }
            $pdo->exec("UPDATE IGNORE `portal_role_permissions` SET `permission_key` = 'module_e-academic' WHERE `permission_key` = 'module_e-curriculum'");
            $pdo->exec("DELETE FROM `portal_role_permissions` WHERE `permission_key` = 'module_e-curriculum'");
            $pdo->exec("UPDATE `acad_roles_def` SET `deskripsi` = REPLACE(`deskripsi`, 'E-Curriculum', 'E-Academic') WHERE `deskripsi` LIKE '%E-Curriculum%'");
        } catch (Exception $e) {
            error_log('Migration v32 error: ' . $e->getMessage());
        }
    }

    // Version 33: Ensure PTK profile columns (jenis_kelamin, kategori_ptk, ijazah_terakhir) on users table
    if ($current_version < 33) {
        try {
            mig_ensure_users_ptk_columns($pdo, true);
        } catch (Exception $e) {
            error_log('Migration v33 error: ' . $e->getMessage());
        }
    }

    // Version 34: Ensure student_pengunduran_diri archive table
    if ($current_version < 34) {
        try {
            mig_ensure_student_resignation_table($pdo, true);
        } catch (Exception $e) {
            error_log('Migration v34 error: ' . $e->getMessage());
        }
    }

    // Version 35 & 36: Ensure exam_soal.tipe_soal supports benar_salah_tabel and jawaban_suara
    if ($current_version < 36) {
        try {
            mig_ensure_exam_matrix_enum($pdo);
        } catch (Exception $e) {
            error_log('Migration v36 error: ' . $e->getMessage());
        }
    }

    // Version 37: Add absen_mesin.peruntukan and repair student/teacher attendance anomalies
    if ($current_version < 37) {
        try {
            if (mig_has_table($pdo, 'absen_mesin') && !mig_has_column($pdo, 'absen_mesin', 'peruntukan')) {
                $pdo->exec("ALTER TABLE `absen_mesin` ADD COLUMN `peruntukan` ENUM('semua','guru','siswa') NOT NULL DEFAULT 'semua' AFTER `status`");
            }

            if (mig_has_table($pdo, 'acad_absensi')) {
                mig_ensure_absensi_sumber($pdo, true);

                // 1) Tag polluted KBM journal rows saved via E-Academic (where sumber defaulted to 'manual'
                //    even when saved by admin) as 'jurnal' whenever the student has NO fingerprint log that day.
                if (mig_has_table($pdo, 'acad_jurnal') && mig_has_table($pdo, 'students') && mig_has_table($pdo, 'absen_logs')) {
                    $pdo->exec("
                        UPDATE `acad_absensi` a
                        JOIN `students` s ON a.student_id = s.id
                        JOIN `acad_jurnal` aj
                          ON aj.kelas_id = a.kelas_id
                         AND aj.tanggal = a.tanggal
                         AND aj.jenis_jurnal = 'kbm'
                        LEFT JOIN `absen_logs` l
                          ON DATE(l.waktu_absen) = a.tanggal
                         AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                           = TRIM(LEADING '0' FROM TRIM(s.nis)) COLLATE utf8mb4_unicode_ci
                         AND TRIM(LEADING '0' FROM TRIM(s.nis)) <> ''
                        SET a.sumber = 'jurnal'
                        WHERE a.jam_ke IN (1, 2, 3)
                          AND a.sumber = 'manual'
                          AND a.status = 'H'
                          AND COALESCE(TRIM(a.keterangan), '') = ''
                          AND l.id IS NULL
                    ");

                    // 2) Remove orphaned auto-machine rows (sumber='mesin' / dicatat_oleh IS NULL)
                    //    that have no matching student fingerprint log on that date (e.g., empty NIS or teacher PIN collision).
                    $pdo->exec("
                        DELETE a FROM `acad_absensi` a
                        JOIN `students` s ON a.student_id = s.id
                        LEFT JOIN `absen_logs` l
                          ON DATE(l.waktu_absen) = a.tanggal
                         AND TIME(l.waktu_absen) > '00:00:00'
                         AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                           = TRIM(LEADING '0' FROM TRIM(s.nis)) COLLATE utf8mb4_unicode_ci
                         AND TRIM(LEADING '0' FROM TRIM(s.nis)) <> ''
                        WHERE (a.sumber = 'mesin' OR (a.jam_ke = 0 AND a.dicatat_oleh IS NULL))
                          AND l.id IS NULL
                    ");
                }
            }

            // 3) Repair stale absen_rekap teacher jam_masuk/jam_pulang using proper morning & pulang windows
            if (mig_has_table($pdo, 'absen_rekap') && mig_has_table($pdo, 'absen_logs') && mig_has_table($pdo, 'absen_user_map')) {
                $wTerlambat = trim((string)(get_setting('waktu_terlambat_guru', '06:30:00') ?: '06:30:00'));
                if (strlen($wTerlambat) === 5) $wTerlambat .= ':00';
                $wIstirahat = trim((string)(get_setting('waktu_istirahat_guru_mulai', '12:00:00') ?: '12:00:00'));
                if (strlen($wIstirahat) === 5) $wIstirahat .= ':00';
                $wPulangMulai = trim((string)(get_setting('wa_guru_mulai_pulang', '13:00:00') ?: '13:00:00'));
                if (strlen($wPulangMulai) === 5) $wPulangMulai .= ':00';
                if ($wIstirahat > $wPulangMulai) $wIstirahat = $wPulangMulai;

                $stmtFixRekap = $pdo->prepare("
                    UPDATE `absen_rekap` r
                    JOIN `absen_user_map` um ON r.user_id = um.user_id
                    JOIN (
                        SELECT TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci AS clean_pin,
                               DATE(l.waktu_absen) AS tgl,
                               MIN(CASE WHEN TIME(l.waktu_absen) < ? THEN TIME(l.waktu_absen) END) AS jam_masuk,
                               MAX(CASE WHEN TIME(l.waktu_absen) >= ? THEN TIME(l.waktu_absen) END) AS jam_pulang
                        FROM `absen_logs` l
                        WHERE TIME(l.waktu_absen) > '00:00:00'
                          AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) <> ''
                        GROUP BY clean_pin, tgl
                    ) agg
                      ON agg.clean_pin = TRIM(LEADING '0' FROM TRIM(um.mesin_pin)) COLLATE utf8mb4_unicode_ci
                     AND agg.tgl = r.tanggal
                    SET r.jam_masuk = agg.jam_masuk,
                        r.jam_pulang = agg.jam_pulang,
                        r.status = CASE
                            WHEN r.status IN ('Izin', 'Sakit') THEN r.status
                            WHEN agg.jam_masuk IS NULL THEN IF(agg.jam_pulang IS NOT NULL, 'Hadir', 'Alpha')
                            WHEN LEFT(agg.jam_masuk, 5) > LEFT(?, 5) THEN 'Terlambat'
                            ELSE 'Hadir'
                        END
                ");
                $stmtFixRekap->execute([$wIstirahat, $wPulangMulai, $wTerlambat]);
            }
        } catch (Exception $e) {
            error_log('Migration v37 error: ' . $e->getMessage());
        }
    }

    // Version 38: Add clock drift monitoring on absen_mesin, auto-classify peruntukan by machine name,
    // and clean stale false-present rows in absen_rekap / acad_absensi / acad_absensi_guru.
    if ($current_version < 38) {
        try {
            if (mig_has_table($pdo, 'absen_mesin')) {
                if (!mig_has_column($pdo, 'absen_mesin', 'clock_drift_sec')) {
                    $pdo->exec("ALTER TABLE `absen_mesin` ADD COLUMN `clock_drift_sec` INT DEFAULT NULL AFTER `last_sync`");
                }
                if (!mig_has_column($pdo, 'absen_mesin', 'clock_checked_at')) {
                    $pdo->exec("ALTER TABLE `absen_mesin` ADD COLUMN `clock_checked_at` DATETIME DEFAULT NULL AFTER `clock_drift_sec`");
                }
                if (mig_has_column($pdo, 'absen_mesin', 'peruntukan')) {
                    $pdo->exec("
                        UPDATE `absen_mesin`
                        SET `peruntukan` = 'guru'
                        WHERE `peruntukan` = 'semua'
                          AND LOWER(COALESCE(`nama_mesin`, '')) REGEXP '(^|[^a-z])(guru|ptk|pegawai|karyawan|staf|staff|pendidik)([^a-z]|$)'
                          AND NOT (LOWER(COALESCE(`nama_mesin`, '')) REGEXP '(^|[^a-z])(siswa|murid|pelajar|santri)([^a-z]|$)')
                    ");
                    $pdo->exec("
                        UPDATE `absen_mesin`
                        SET `peruntukan` = 'siswa'
                        WHERE `peruntukan` = 'semua'
                          AND LOWER(COALESCE(`nama_mesin`, '')) REGEXP '(^|[^a-z])(siswa|murid|pelajar|santri)([^a-z]|$)'
                          AND NOT (LOWER(COALESCE(`nama_mesin`, '')) REGEXP '(^|[^a-z])(guru|ptk|pegawai|karyawan|staf|staff|pendidik)([^a-z]|$)')
                    ");
                }
            }

            // Clean stale absen_rekap rows marked Hadir/Terlambat with no genuine matching guru machine log
            if (mig_has_table($pdo, 'absen_rekap') && mig_has_table($pdo, 'absen_logs') && mig_has_table($pdo, 'absen_user_map')) {
                $peruntukanCond = (mig_has_table($pdo, 'absen_mesin') && mig_has_column($pdo, 'absen_mesin', 'peruntukan'))
                    ? "AND (m.peruntukan IS NULL OR m.peruntukan IN ('semua', 'guru'))"
                    : "";
                $pdo->exec("
                    DELETE r
                    FROM `absen_rekap` r
                    LEFT JOIN `absen_user_map` um ON r.user_id = um.user_id
                    WHERE r.status IN ('Hadir', 'Terlambat')
                      AND NOT EXISTS (
                          SELECT 1
                          FROM `absen_logs` l
                          LEFT JOIN `absen_mesin` m ON l.mesin_id = m.id
                          WHERE um.mesin_pin IS NOT NULL
                            AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                              = TRIM(LEADING '0' FROM TRIM(um.mesin_pin)) COLLATE utf8mb4_unicode_ci
                            AND DATE(l.waktu_absen) = r.tanggal
                            AND TIME(l.waktu_absen) > '00:00:00'
                            {$peruntukanCond}
                      )
                ");
            }

            // Clean passively saved "Fingerprint: ..." rows in acad_absensi_guru that have no matching guru machine log
            if (mig_has_table($pdo, 'acad_absensi_guru') && mig_has_table($pdo, 'absen_logs') && mig_has_table($pdo, 'absen_user_map')) {
                $peruntukanCond = (mig_has_table($pdo, 'absen_mesin') && mig_has_column($pdo, 'absen_mesin', 'peruntukan'))
                    ? "AND (m.peruntukan IS NULL OR m.peruntukan IN ('semua', 'guru'))"
                    : "";
                $pdo->exec("
                    DELETE ag
                    FROM `acad_absensi_guru` ag
                    LEFT JOIN `absen_user_map` um ON ag.guru_id = um.user_id
                    WHERE ag.keterangan LIKE 'Fingerprint:%'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM `absen_logs` l
                          LEFT JOIN `absen_mesin` m ON l.mesin_id = m.id
                          WHERE um.mesin_pin IS NOT NULL
                            AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                              = TRIM(LEADING '0' FROM TRIM(um.mesin_pin)) COLLATE utf8mb4_unicode_ci
                            AND DATE(l.waktu_absen) = ag.tanggal
                            AND TIME(l.waktu_absen) > '00:00:00'
                            {$peruntukanCond}
                      )
                ");
            }

            // Clean passively saved "Fingerprint: ..." rows in acad_absensi that have no matching student machine log
            if (mig_has_table($pdo, 'acad_absensi') && mig_has_table($pdo, 'absen_logs') && mig_has_table($pdo, 'students')) {
                $peruntukanCond = (mig_has_table($pdo, 'absen_mesin') && mig_has_column($pdo, 'absen_mesin', 'peruntukan'))
                    ? "AND (m.peruntukan IS NULL OR m.peruntukan IN ('semua', 'siswa'))"
                    : "";
                $pdo->exec("
                    DELETE a
                    FROM `acad_absensi` a
                    JOIN `students` s ON a.student_id = s.id
                    WHERE a.keterangan LIKE 'Fingerprint:%'
                      AND NOT EXISTS (
                          SELECT 1
                          FROM `absen_logs` l
                          LEFT JOIN `absen_mesin` m ON l.mesin_id = m.id
                          WHERE s.nis IS NOT NULL
                            AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                              = TRIM(LEADING '0' FROM TRIM(s.nis)) COLLATE utf8mb4_unicode_ci
                            AND DATE(l.waktu_absen) = a.tanggal
                            AND TIME(l.waktu_absen) > '00:00:00'
                            {$peruntukanCond}
                      )
                ");
            }
        } catch (Exception $e) {
            error_log('Migration v38 error: ' . $e->getMessage());
        }
    }

    // Version 39: Re-classify machines with LIKE (handles MesinGuru/mesin_siswa),
    // clean orphaned jam_ke=0 manual Hadir twins, "via Fingerprint" passive rows,
    // and KBM-polluted manual Hadir rows without valid student machine logs.
    if ($current_version < 39) {
        try {
            if (mig_has_table($pdo, 'absen_mesin') && mig_has_column($pdo, 'absen_mesin', 'peruntukan')) {
                $guruLike = "(LOWER(COALESCE(`nama_mesin`, '')) LIKE '%guru%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%ptk%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%pegawai%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%karyawan%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%staf%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%pendidik%')";
                $siswaLike = "(LOWER(COALESCE(`nama_mesin`, '')) LIKE '%siswa%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%murid%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%pelajar%' OR LOWER(COALESCE(`nama_mesin`, '')) LIKE '%santri%')";
                $pdo->exec("UPDATE `absen_mesin` SET `peruntukan` = 'guru' WHERE `peruntukan` = 'semua' AND {$guruLike} AND NOT {$siswaLike}");
                $pdo->exec("UPDATE `absen_mesin` SET `peruntukan` = 'siswa' WHERE `peruntukan` = 'semua' AND {$siswaLike} AND NOT {$guruLike}");
            }

            if (mig_has_table($pdo, 'acad_absensi') && mig_has_table($pdo, 'students') && mig_has_table($pdo, 'absen_logs')) {
                $hasPeruntukan = mig_has_table($pdo, 'absen_mesin') && mig_has_column($pdo, 'absen_mesin', 'peruntukan');
                $peruntukanCond = $hasPeruntukan ? "AND (m.peruntukan IS NULL OR m.peruntukan IN ('semua', 'siswa'))" : "";
                $sharedCond = $hasPeruntukan ? "(m.peruntukan IS NULL OR m.peruntukan = 'semua')" : "1=1";
                $teacherExclude = mig_has_table($pdo, 'absen_user_map')
                    ? "AND NOT ({$sharedCond} AND EXISTS (SELECT 1 FROM `absen_user_map` um WHERE um.mesin_pin IS NOT NULL AND TRIM(LEADING '0' FROM TRIM(um.mesin_pin)) COLLATE utf8mb4_unicode_ci = TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci))"
                    : "";

                $validStudentLogExists = "
                    EXISTS (
                        SELECT 1
                        FROM `absen_logs` l
                        LEFT JOIN `absen_mesin` m ON l.mesin_id = m.id
                        WHERE s.nis IS NOT NULL
                          AND TRIM(LEADING '0' FROM TRIM(s.nis)) <> ''
                          AND TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                            = TRIM(LEADING '0' FROM TRIM(s.nis)) COLLATE utf8mb4_unicode_ci
                          AND DATE(l.waktu_absen) = a.tanggal
                          AND TIME(l.waktu_absen) > '00:00:00'
                          {$peruntukanCond}
                          {$teacherExclude}
                    )
                ";

                // 1) Remove passively saved machine rows ("Fingerprint:..." or "... via Fingerprint") with no valid student log
                $pdo->exec("
                    DELETE a
                    FROM `acad_absensi` a
                    JOIN `students` s ON a.student_id = s.id
                    WHERE (a.keterangan LIKE 'Fingerprint:%' OR a.keterangan LIKE '%via Fingerprint%' OR a.sumber = 'mesin' OR (a.jam_ke = 0 AND a.dicatat_oleh IS NULL))
                      AND NOT {$validStudentLogExists}
                ");

                // 2) Tag polluted KBM journal rows (including jam_ke = 0 twins!) where status='H', empty keterangan,
                //    KBM journal exists for that class/date, and student has NO valid student machine log
                if (mig_has_table($pdo, 'acad_jurnal')) {
                    $pdo->exec("
                        UPDATE `acad_absensi` a
                        JOIN `students` s ON a.student_id = s.id
                        JOIN `acad_jurnal` aj
                          ON aj.kelas_id = a.kelas_id
                         AND aj.tanggal = a.tanggal
                         AND aj.jenis_jurnal = 'kbm'
                        SET a.sumber = 'jurnal'
                        WHERE a.jam_ke IN (0, 1, 2, 3)
                          AND (a.sumber IS NULL OR a.sumber = 'manual')
                          AND a.status = 'H'
                          AND COALESCE(TRIM(a.keterangan), '') = ''
                          AND NOT {$validStudentLogExists}
                    ");
                }

                // 3) Delete orphan jam_ke = 0 manual 'H' rows whose jam_ke = 1 twin is already tagged 'jurnal'
                //    (left behind by v37 which only tagged jam_ke IN (1,2,3))
                $pdo->exec("
                    DELETE a
                    FROM `acad_absensi` a
                    JOIN `students` s ON a.student_id = s.id
                    JOIN `acad_absensi` a1
                      ON a1.student_id = a.student_id
                     AND a1.tanggal = a.tanggal
                     AND a1.jam_ke = 1
                     AND a1.sumber = 'jurnal'
                    WHERE a.jam_ke = 0
                      AND (a.sumber IS NULL OR a.sumber = 'manual')
                      AND a.status = 'H'
                      AND COALESCE(TRIM(a.keterangan), '') = ''
                      AND NOT {$validStudentLogExists}
                ");
            }
        } catch (Exception $e) {
            error_log('Migration v39 error: ' . $e->getMessage());
        }
    }

    // Update DB migration version to target_version only when critical schema checks pass
    if ($schemaReady) {
        try {
            upsert_setting('db_migration_version', (string)$target_version, 'number', 'Versi Migrasi Database E-Portal');
        } catch (Exception $e) {
            // Safe fallback
        }
    }
    } finally {
        if ($locked) {
            try { $pdo->query("SELECT RELEASE_LOCK('eportal_migration_lock')"); } catch (Exception $e) {}
        }
    }
}
}
