<?php
/**
 * Shared E-Absen helpers for student PIN matching, machine attendance sync,
 * and daily log partitioning (jam datang / masuk, istirahat, pulang).
 */
require_once __DIR__ . '/../../../api/config.php';

/**
 * Look up an active student matching the fingerprint PIN (trimmed of leading zeros).
 * Prioritizes active academic year and avoids matching empty PINs or Lulus/inactive rows.
 */
function eabsen_find_active_student_by_pin(string $pin, int $activeYearId = 0): ?array {
    $cleanPin = ltrim(trim($pin), '0');
    if ($cleanPin === '') {
        return null;
    }

    $sql = "
        SELECT id, nis, nama, no_hp_ortu, kelas, academic_year_id
        FROM students
        WHERE TRIM(LEADING '0' FROM nis) = ?
          AND nis IS NOT NULL
          AND TRIM(nis) <> ''
          AND status = 1
          AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
    ";
    $params = [$cleanPin];
    if ($activeYearId > 0) {
        $sql .= " ORDER BY (academic_year_id = ?) DESC, academic_year_id DESC, id DESC LIMIT 1";
        $params[] = $activeYearId;
    } else {
        $sql .= " ORDER BY academic_year_id DESC, id DESC LIMIT 1";
    }

    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    return $row ?: null;
}

/**
 * Register a student's morning fingerprint tap in acad_absensi (jam_ke = 0, sumber = 'mesin').
 * Never overwrites manual E-Curriculum records, while cleanly updating machine/jurnal collisions.
 */
function eabsen_record_student_machine_checkin(
    array $siswa,
    string $timestamp,
    int $yearId,
    string $waktuTerlambat,
    string $waktuIstirahatMulai
): void {
    if ($yearId <= 0 || empty($siswa['id'])) {
        return;
    }

    $stmtKelas = db()->prepare("SELECT id FROM sch_kelas WHERE TRIM(nama_kelas) = TRIM(?) LIMIT 1");
    $stmtKelas->execute([$siswa['kelas'] ?? '']);
    $kelasId = (int)($stmtKelas->fetchColumn() ?: 0);
    if ($kelasId <= 0) {
        return;
    }

    $tsAbsen = strtotime($timestamp);
    if (!$tsAbsen) return;

    $tanggalAbsen = date('Y-m-d', $tsAbsen);
    $jamFull = date('H:i:s', $tsAbsen);
    $jamShort = substr($jamFull, 0, 5);

    if ($jamFull < $waktuIstirahatMulai) {
        $autoStatus = ($jamShort <= substr($waktuTerlambat, 0, 5)) ? 'H' : 'T';
        $autoKet = ($autoStatus === 'T' ? 'Terlambat' : 'Hadir') . ' via Fingerprint';
        $stmtAbsensi = db()->prepare("
            INSERT INTO acad_absensi (student_id, kelas_id, academic_year_id, tanggal, jam_ke, status, keterangan, dicatat_oleh, sumber)
            VALUES (?, ?, ?, ?, 0, ?, ?, NULL, 'mesin')
            ON DUPLICATE KEY UPDATE
                status = IF(sumber = 'mesin' OR dicatat_oleh IS NULL, VALUES(status), status),
                keterangan = IF(sumber = 'mesin' OR dicatat_oleh IS NULL, VALUES(keterangan), keterangan),
                sumber = IF(sumber = 'mesin' OR dicatat_oleh IS NULL, 'mesin', sumber)
        ");
        $stmtAbsensi->execute([$siswa['id'], $kelasId, $yearId, $tanggalAbsen, $autoStatus, $autoKet]);
    }
}

/**
 * Partition all absen_logs on a date by trimmed PIN into jam_masuk, jam_istirahat, jam_pulang, and first_tap.
 */
function eabsen_partition_daily_logs(string $tanggal, string $waktuIstirahatMulai, string $waktuPulangMulai): array {
    $stmt = db()->prepare("
        SELECT TRIM(LEADING '0' FROM mesin_pin) COLLATE utf8mb4_unicode_ci AS clean_pin,
               MIN(TIME(waktu_absen)) AS first_tap,
               MAX(TIME(waktu_absen)) AS last_tap,
               COUNT(*) AS tap_count,
               MIN(CASE WHEN TIME(waktu_absen) < ? THEN TIME(waktu_absen) END) AS jam_masuk,
               MIN(CASE WHEN TIME(waktu_absen) >= ? AND TIME(waktu_absen) < ? THEN TIME(waktu_absen) END) AS jam_istirahat,
               MAX(CASE WHEN TIME(waktu_absen) >= ? THEN TIME(waktu_absen) END) AS jam_pulang
        FROM absen_logs
        WHERE DATE(waktu_absen) = ?
        GROUP BY clean_pin
    ");
    $stmt->execute([$waktuIstirahatMulai, $waktuIstirahatMulai, $waktuPulangMulai, $waktuPulangMulai, $tanggal]);

    $byPin = [];
    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        $pinKey = (string)$row['clean_pin'];
        if ($pinKey === '') continue;
        $byPin[$pinKey] = $row;
    }
    return $byPin;
}
