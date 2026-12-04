<?php
/**
 * Siswa App - Kehadiran & Izin API
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
if (!defined('NOTIF_LIB_ONLY')) define('NOTIF_LIB_ONLY', true);
require_once __DIR__ . '/../../api/notifications.php';
$siswa = siswa_auth();

$action = isset($_GET['action']) ? trim($_GET['action']) : '';

if ($action === 'rekap') {
    // 1. Data Mesin Absen (Log harian) & Konfigurasi Jam E-Curriculum
    $today = date('Y-m-d');
    
    // Ambil setting jam absensi siswa dari sumber tunggal E-Absen
    $siswaCfg = eabsen_get_siswa_time_settings();
    $waktu_terlambat = $siswaCfg['waktu_terlambat'];
    $waktu_istirahat_mulai = $siswaCfg['waktu_istirahat_mulai'];
    $waktu_istirahat_selesai = $siswaCfg['waktu_istirahat_selesai'];
    $waktu_pulang_mulai = $siswaCfg['waktu_pulang_mulai'];
    $waktu_pulang = $siswaCfg['waktu_pulang'];

    // Convert NIS to clean machine PIN (tanpa leading zero) — tolak NIS kosong/0
    $rawNis = trim((string)($siswa['nis'] ?? ''));
    $pin = ltrim($rawNis, '0');
    $hasValidNis = ($pin !== '');
    
    $logs = [];
    $sesiSummary = [
        'masuk' => null,
        'istirahat' => null,
        'pulang' => null
    ];

    try {
        if ($hasValidNis) {
            $roleWhere = eabsen_role_mesin_where('siswa', 'm');
            $hasPeruntukan = eabsen_has_peruntukan_column();
            $sharedCond = $hasPeruntukan ? "(m.peruntukan IS NULL OR m.peruntukan = 'semua')" : "1=1";
            $stmtLogs = db()->prepare("
                SELECT l.waktu_absen as waktu, l.status_absen 
                FROM absen_logs l
                LEFT JOIN absen_mesin m ON l.mesin_id = m.id
                WHERE TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) = ?
                  AND DATE(l.waktu_absen) = ?
                  AND TIME(l.waktu_absen) > '00:00:00'{$roleWhere}
                  AND NOT (
                      {$sharedCond}
                      AND EXISTS (
                          SELECT 1
                          FROM absen_user_map um
                          JOIN users uu ON um.user_id = uu.id
                          WHERE uu.status = 1
                            AND TRIM(LEADING '0' FROM TRIM(um.mesin_pin)) COLLATE utf8mb4_unicode_ci
                              = TRIM(LEADING '0' FROM TRIM(l.mesin_pin)) COLLATE utf8mb4_unicode_ci
                      )
                  )
                ORDER BY l.waktu_absen ASC
            ");
            $stmtLogs->execute([$pin, $today]);
            $rawLogs = $stmtLogs->fetchAll(PDO::FETCH_ASSOC);
        } else {
            $rawLogs = [];
        }

        foreach ($rawLogs as $l) {
            $fullTime = date('H:i:s', strtotime($l['waktu']));
            $timeFormatted = date('H:i', strtotime($l['waktu']));

            // Klasifikasi berdasarkan batas jam yang diatur di E-Curriculum:
            if ($fullTime < $waktu_istirahat_mulai) {
                // Sesi 1: Datang / Masuk
                $sesiKey = 'masuk';
                $isTerlambat = ($fullTime > $waktu_terlambat);
                $statusLabel = $isTerlambat ? 'Terlambat' : 'Masuk';
                $badgeClass = $isTerlambat ? 'badge-danger' : 'badge-success';
                $sesiDesc = 'Absen Masuk (Batas: ' . substr($waktu_terlambat, 0, 5) . ')';

                if (!$sesiSummary['masuk']) {
                    $sesiSummary['masuk'] = [
                        'waktu' => $timeFormatted,
                        'status' => $isTerlambat ? 'Terlambat' : 'Tepat Waktu',
                        'is_terlambat' => $isTerlambat
                    ];
                }
            } elseif ($fullTime >= $waktu_istirahat_mulai && $fullTime < $waktu_pulang_mulai) {
                // Sesi 2: Istirahat
                $sesiKey = 'istirahat';
                $statusLabel = 'Istirahat';
                $badgeClass = 'badge-info';
                $sesiDesc = 'Absen Istirahat (' . substr($waktu_istirahat_mulai, 0, 5) . ' - ' . substr($waktu_pulang_mulai, 0, 5) . ')';

                if (!$sesiSummary['istirahat']) {
                    $sesiSummary['istirahat'] = [
                        'waktu' => $timeFormatted,
                        'status' => 'Istirahat',
                        'is_terlambat' => false
                    ];
                }
            } else {
                // Sesi 3: Pulang
                $sesiKey = 'pulang';
                $statusLabel = 'Pulang';
                $badgeClass = 'badge-warning';
                $sesiDesc = 'Absen Pulang (Mulai: ' . substr($waktu_pulang_mulai, 0, 5) . ')';

                // Ambil jam scan pulang terakhir
                $sesiSummary['pulang'] = [
                    'waktu' => $timeFormatted,
                    'status' => 'Pulang',
                    'is_terlambat' => false
                ];
            }

            $logs[] = [
                'waktu' => $timeFormatted,
                'status_absen' => $l['status_absen'],
                'sesi' => $sesiKey,
                'status_label' => $statusLabel,
                'badge_class' => $badgeClass,
                'keterangan_sesi' => $sesiDesc
            ];
        }
    } catch (Exception $e) {
        $logs = [];
    }

    // Cek record manual di acad_absensi (khusus manual non-jurnal & non-mesin; data mesin sudah diambil live dari absen_logs)
    try {
        $stuWhere = $hasValidNis
            ? "(student_id = ? OR student_id IN (SELECT id FROM students WHERE nis = ?))"
            : "student_id = ?";
        $stuParams = $hasValidNis ? [(int)$siswa['id'], $rawNis, $today] : [(int)$siswa['id'], $today];

        $stmtManual = db()->prepare("
            SELECT jam_ke, status, keterangan, dicatat_oleh, sumber
            FROM acad_absensi 
            WHERE {$stuWhere} AND tanggal = ? AND jam_ke IN (0, 1, 2, 3)
              AND (sumber IS NULL OR sumber = 'manual')
              AND dicatat_oleh IS NOT NULL
            ORDER BY jam_ke DESC, id DESC
        ");
        $stmtManual->execute($stuParams);
        while ($row = $stmtManual->fetch(PDO::FETCH_ASSOC)) {
            $jk = (int)$row['jam_ke'];
            $isT = ($row['status'] === 'T');
            $stLabel = ($row['status'] === 'H' ? 'Hadir' : ($isT ? 'Terlambat' : ($row['status'] === 'S' ? 'Sakit' : ($row['status'] === 'I' ? 'Izin' : 'Alpha'))));
            if ($jk === 0 || $jk === 1) {
                if (!$sesiSummary['masuk']) {
                    $sesiSummary['masuk'] = [
                        'waktu' => $row['keterangan'] ?: '-',
                        'status' => $stLabel,
                        'is_terlambat' => $isT,
                        'is_manual' => true
                    ];
                }
            } elseif ($jk === 2) {
                if (!$sesiSummary['istirahat']) {
                    $sesiSummary['istirahat'] = [
                        'waktu' => $row['keterangan'] ?: '-',
                        'status' => ($row['status'] === 'H') ? 'Istirahat' : $stLabel,
                        'is_terlambat' => false,
                        'is_manual' => true
                    ];
                }
            } elseif ($jk === 3) {
                if (!$sesiSummary['pulang']) {
                    $sesiSummary['pulang'] = [
                        'waktu' => $row['keterangan'] ?: '-',
                        'status' => ($row['status'] === 'H') ? 'Pulang' : $stLabel,
                        'is_terlambat' => false,
                        'is_manual' => true
                    ];
                }
            }
        }
    } catch (Exception $e) {}

    // 2. Data Absen Kelas (Dari Jurnal Guru Mapel saja — hindari duplikasi dari absen gerbang)
    $kelas = [];
    try {
        $stuWhereK = $hasValidNis
            ? "(student_id = ? OR student_id IN (SELECT id FROM students WHERE nis = ?))"
            : "student_id = ?";
        $stuParamsK = $hasValidNis ? [(int)$siswa['id'], $rawNis, $today] : [(int)$siswa['id'], $today];

        $stmtKelas = db()->prepare("
            SELECT jam_ke, status
            FROM acad_absensi
            WHERE {$stuWhereK} AND tanggal = ? AND jam_ke > 0 AND (sumber = 'jurnal' OR jam_ke >= 4)
            ORDER BY jam_ke ASC
        ");
        $stmtKelas->execute($stuParamsK);
        $kelas = $stmtKelas->fetchAll(PDO::FETCH_ASSOC);
    } catch (Exception $e) {
        $kelas = [];
    }

    json_response(200, true, 'Rekap kehadiran berhasil dimuat.', [
        'logs' => $logs,
        'kelas' => $kelas,
        'sesi' => $sesiSummary,
        'settings' => [
            'waktu_terlambat' => substr($waktu_terlambat, 0, 5),
            'waktu_istirahat_mulai' => substr($waktu_istirahat_mulai, 0, 5),
            'waktu_istirahat_selesai' => substr($waktu_istirahat_selesai, 0, 5),
            'waktu_pulang_mulai' => substr($waktu_pulang_mulai, 0, 5),
            'waktu_pulang' => substr($waktu_pulang, 0, 5)
        ]
    ]);
} else if ($action === 'list_izin') {
    try {
        $stmt = db()->prepare("
            SELECT * FROM acad_izin_siswa 
            WHERE student_id = ? OR student_id IN (SELECT id FROM students WHERE nis = ?)
            ORDER BY tanggal DESC, id DESC LIMIT 50
        ");
        $stmt->execute([(int)$siswa['id'], (string)$siswa['nis']]);
        $izinList = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Format tanggal indonesia & normalize status text
        foreach ($izinList as &$i) {
            $i['tanggal_indo'] = format_tanggal($i['tanggal']);
            if ($i['status'] === 'Approved') $i['status'] = 'Disetujui';
            if ($i['status'] === 'Rejected') $i['status'] = 'Ditolak';
        }

        json_response(200, true, 'Daftar izin berhasil dimuat.', $izinList);
    } catch (PDOException $e) {
        json_response(500, false, 'Gagal memuat izin: ' . $e->getMessage());
    }

} else if ($action === 'submit_izin' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $raw = file_get_contents('php://input');
    $input = json_decode($raw, true) ?: $_POST;
    
    $tanggal = isset($input['tanggal']) ? trim($input['tanggal']) : '';
    $jenis = isset($input['jenis']) ? trim($input['jenis']) : 'Izin';
    $keterangan = isset($input['keterangan']) ? trim($input['keterangan']) : '';

    if (empty($tanggal) || empty($jenis) || empty($keterangan)) {
        json_response(400, false, 'Semua kolom formulir wajib diisi.');
    }

    // Validasi format tanggal YYYY-MM-DD
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
        $ts = strtotime($tanggal);
        if ($ts) {
            $tanggal = date('Y-m-d', $ts);
        } else {
            json_response(400, false, 'Format tanggal tidak valid.');
        }
    }

    if (!in_array($jenis, ['Sakit', 'Izin', 'Lainnya'])) {
        $jenis = 'Izin';
    }

    $active_year = get_active_academic_year();
    $year_id = !empty($active_year['id']) ? (int)$active_year['id'] : null;

    // Check if already applied for this date
    try {
        $stmtCheck = db()->prepare("
            SELECT id FROM acad_izin_siswa 
            WHERE (student_id = ? OR student_id IN (SELECT id FROM students WHERE nis = ?)) AND tanggal = ? LIMIT 1
        ");
        $stmtCheck->execute([(int)$siswa['id'], (string)$siswa['nis'], $tanggal]);
        if ($stmtCheck->fetch()) {
            json_response(400, false, 'Anda sudah pernah mengajukan permohonan izin untuk tanggal tersebut.');
        }

        $stmt = db()->prepare("
            INSERT INTO acad_izin_siswa (student_id, academic_year_id, tanggal, jenis, keterangan, status) 
            VALUES (?, ?, ?, ?, ?, 'Pending')
        ");
        $stmt->execute([$siswa['id'], $year_id, $tanggal, $jenis, $keterangan]);
        $advisors = notif_resolve_student_advisors((int)$siswa['id']);
        $acadAdmins = notif_resolve_module_managers('e-academic');
        $targets = array_values(array_unique(array_merge($advisors, $acadAdmins)));
        if (!empty($targets)) {
            $siswaNama = $siswa['nama'] ?? 'Siswa';
            $siswaKelas = $siswa['kelas'] ?? '';
            notif_emit_safe([
                'title' => "📩 Pengajuan {$jenis} Siswa",
                'message' => "{$siswaNama}" . ($siswaKelas ? " ({$siswaKelas})" : '') . " mengajukan {$jenis} tanggal {$tanggal}.\nKeterangan: {$keterangan}",
                'link_url' => 'guru/#/wali-kelas',
                'link_label' => 'Cek Wali Kelas',
                'source_module' => 'siswa',
                'send_modal' => 1,
                'send_push' => 1,
                'push_portal' => 'guru'
            ], $targets, [], null);
        }
        json_response(200, true, 'Pengajuan permohonan izin berhasil dikirim.');
    } catch (PDOException $e) {
        json_response(500, false, 'Gagal menyimpan pengajuan izin: ' . $e->getMessage());
    }
} else {
    json_response(400, false, 'Aksi tidak valid.');
}
