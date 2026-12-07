<?php
/**
 * Guru App — Absensi API
 * Fetch attendance data for teachers (aligned with E-Absen & E-Academic time windows)
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../modules/e-absen/api/absen_helper.php';
$user = guru_auth();

$action = isset($_GET['action']) ? $_GET['action'] : '';

switch ($action) {
    case 'rekap_bulanan':
        getRekapBulanan($user);
        break;
    default:
        json_response(400, false, 'Action tidak valid.');
}

/**
 * Get monthly attendance recap for the logged-in teacher
 */
function getRekapBulanan($user) {
    $bulan = isset($_GET['bulan']) ? trim($_GET['bulan']) : date('Y-m'); // Format YYYY-MM
    
    if (!preg_match('/^\d{4}-\d{2}$/', $bulan)) {
        json_response(400, false, 'Format bulan tidak valid. Gunakan YYYY-MM.');
    }

    try {
        // Find mapped mesin_pin for this user
        $stmtMap = db()->prepare("SELECT mesin_pin FROM absen_user_map WHERE user_id = ? LIMIT 1");
        $stmtMap->execute([$user['user_id']]);
        $pin = $stmtMap->fetchColumn();
        $cleanPin = $pin ? ltrim(trim((string)$pin), '0') : '';

        $startDateOnly = $bulan . '-01';
        $endDateOnly = date('Y-m-t', strtotime($startDateOnly));

        $guruCfg = eabsen_get_guru_time_settings();
        $waktuTerlambatShort = substr($guruCfg['waktu_terlambat'], 0, 5);

        $byDate = [];

        if ($cleanPin !== '') {
            $rangeLogs = eabsen_partition_range_logs(
                $startDateOnly,
                $endDateOnly,
                $guruCfg['waktu_istirahat_mulai'],
                $guruCfg['waktu_pulang_mulai'],
                'guru',
                [$cleanPin]
            );
            $userDailyLogs = $rangeLogs[$cleanPin] ?? [];

            foreach ($userDailyLogs as $tgl => $row) {
                $jamMasukRaw = !empty($row['jam_masuk']) ? $row['jam_masuk'] : null;
                $jamPulangRaw = !empty($row['jam_pulang']) ? $row['jam_pulang'] : null;
                $jamIstirahatRaw = !empty($row['jam_istirahat']) ? $row['jam_istirahat'] : null;

                $masuk = $jamMasukRaw ? substr($jamMasukRaw, 0, 5) : '-';
                $pulang = $jamPulangRaw ? substr($jamPulangRaw, 0, 5) : '-';
                $istirahat = $jamIstirahatRaw ? substr($jamIstirahatRaw, 0, 5) : '-';

                $status = 'H';
                if ($jamMasukRaw !== null && substr($jamMasukRaw, 0, 5) > $waktuTerlambatShort) {
                    $status = 'T';
                }

                $byDate[$tgl] = [
                    'tanggal' => $tgl,
                    'jam_masuk' => $masuk,
                    'jam_istirahat' => $istirahat,
                    'jam_pulang' => $pulang,
                    'status' => $status
                ];
            }
        }

        // Also merge manual PTK attendance from acad_absensi_guru (real columns: guru_id, sesi)
        try {
            $stmtManual = db()->prepare("
                SELECT tanggal, sesi, status, keterangan
                FROM acad_absensi_guru
                WHERE guru_id = ? AND tanggal BETWEEN ? AND ?
                ORDER BY tanggal DESC, id DESC
            ");
            $stmtManual->execute([$user['user_id'], $startDateOnly, $endDateOnly]);
            foreach ($stmtManual->fetchAll(PDO::FETCH_ASSOC) as $m) {
                $ketRaw = trim((string)($m['keterangan'] ?? ''));
                // Abaikan snapshot pasif "Fingerprint: ..." agar tidak memunculkan kehadiran palsu atau jam lama
                if (eabsen_is_passive_machine_override($ketRaw)) {
                    continue;
                }
                $tgl = $m['tanggal'];
                $sesi = strtolower(trim((string)($m['sesi'] ?? 'masuk')));
                $st = strtoupper(trim((string)($m['status'] ?? 'H')));
                if ($st === 'D') $st = 'DNS';

                if (!isset($byDate[$tgl])) {
                    $byDate[$tgl] = [
                        'tanggal' => $tgl,
                        'jam_masuk' => '-',
                        'jam_istirahat' => '-',
                        'jam_pulang' => '-',
                        'status' => $st
                    ];
                }

                $labelMap = [
                    'H' => 'Hadir (Manual)',
                    'T' => 'Terlambat',
                    'S' => 'Sakit',
                    'I' => 'Izin',
                    'A' => 'Alpha',
                    'TA' => 'TA',
                    'DNS' => 'Dinas Luar'
                ];
                $label = $ketRaw !== '' ? $ketRaw : ($labelMap[$st] ?? $st);

                if ($sesi === 'masuk') {
                    // Jika tidak ada jam masuk fingerprint, tampilkan status manual;
                    // jika ada jam masuk fingerprint, jangan biarkan Alpha kosong menimpa kehadiran mesin
                    if ($byDate[$tgl]['jam_masuk'] === '-') {
                        $byDate[$tgl]['jam_masuk'] = $label;
                        $byDate[$tgl]['status'] = $st;
                    } elseif (in_array($st, ['S', 'I', 'TA', 'DNS'], true) || ($st === 'A' && $ketRaw !== '')) {
                        $byDate[$tgl]['status'] = $st;
                    }
                } elseif ($sesi === 'istirahat' && $byDate[$tgl]['jam_istirahat'] === '-') {
                    $byDate[$tgl]['jam_istirahat'] = $label;
                } elseif ($sesi === 'pulang' && $byDate[$tgl]['jam_pulang'] === '-') {
                    $byDate[$tgl]['jam_pulang'] = $label;
                }
            }
        } catch (Exception $e) {}

        if (!$pin && empty($byDate)) {
            json_response(200, true, 'Rekapitulasi Absensi', [
                'mapped' => false,
                'logs' => [],
                'stats' => ['hadir' => 0]
            ]);
            return;
        }

        krsort($byDate);
        $logs = array_values($byDate);
        $totalHadir = 0;
        foreach ($logs as $item) {
            if (in_array($item['status'] ?? '', ['H', 'T', 'DNS', 'D'], true)) {
                $totalHadir++;
            }
        }

        json_response(200, true, 'Rekapitulasi Absensi', [
            'mapped' => (bool)$pin || !empty($logs),
            'pin' => $pin ?: '-',
            'logs' => $logs,
            'stats' => ['hadir' => $totalHadir]
        ]);

    } catch (PDOException $e) {
        json_response(500, false, 'Server error: ' . $e->getMessage());
    }
}
