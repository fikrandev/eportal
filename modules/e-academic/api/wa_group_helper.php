<?php
/**
 * Helper file for WhatsApp Group Teacher Attendance Broadcasts
 */

require_once __DIR__ . '/../../../api/config.php';
require_once __DIR__ . '/../../../api/wa_gateway_client.php';
require_once __DIR__ . '/../../e-absen/api/absen_helper.php';

/**
 * Roles/tupoksi that are required to attend every working day regardless of KBM schedule (sch_kesediaan).
 */
function wa_is_wajib_masuk_setiap_hari($tupoksi, $jabatan = '', $kategori = '')
{
    return eabsen_classify_ptk_report_role([
        'tupoksi' => $tupoksi,
        'jabatan' => $jabatan,
        'kategori_ptk' => $kategori,
    ]) === 'mandatory';
}

/**
 * Resolve teaching/attendance availability days per active PTK (users.id) from sch_kesediaan x sch_jam_belajar.
 * Returns [user_id => ['Senin' => true, ...]] for KBM teachers present in sch_kesediaan, or null for mandatory daily roles / unset.
 */
function wa_get_guru_kesediaan_days_map()
{
    $map = [];
    try {
        $users = db()->query("SELECT id, username, kode_guru, nama_lengkap, tupoksi, jabatan FROM users WHERE role = 'guru' AND status = 1")->fetchAll(PDO::FETCH_ASSOC);
        $schGurus = db()->query("SELECT id, kode_guru, singkatan, nama_guru FROM sch_guru")->fetchAll(PDO::FETCH_ASSOC);

        $byKode = [];
        $bySingkatan = [];
        $byNama = [];
        foreach ($schGurus as $sg) {
            $sgId = (int) $sg['id'];
            $k = strtolower(trim((string) ($sg['kode_guru'] ?? '')));
            $s = strtolower(trim((string) ($sg['singkatan'] ?? '')));
            $n = strtolower(trim((string) ($sg['nama_guru'] ?? '')));
            if ($k !== '')
                $byKode[$k] = $sgId;
            if ($s !== '')
                $bySingkatan[$s] = $sgId;
            if ($n !== '')
                $byNama[$n] = $sgId;
        }

        $kesediaanDays = [];
        $stmtK = db()->query("
            SELECT DISTINCT ks.guru_id, jb.hari
            FROM sch_kesediaan ks
            JOIN sch_jam_belajar jb ON ks.jam_belajar_id = jb.id
        ");
        while ($row = $stmtK->fetch(PDO::FETCH_ASSOC)) {
            $gid = (int) $row['guru_id'];
            $h = ucfirst(strtolower(trim((string) $row['hari'])));
            if ($gid > 0 && $h !== '') {
                $kesediaanDays[$gid][$h] = true;
            }
        }

        foreach ($users as $u) {
            $uid = (int) $u['id'];
            if (wa_is_wajib_masuk_setiap_hari($u['tupoksi'] ?? '', $u['jabatan'] ?? '')) {
                $map[$uid] = null;
                continue;
            }

            $uName = strtolower(trim((string) ($u['username'] ?? '')));
            $uKode = strtolower(trim((string) ($u['kode_guru'] ?? '')));
            $uNama = strtolower(trim((string) ($u['nama_lengkap'] ?? '')));

            $schGuruId = null;
            if ($uName !== '' && isset($byKode[$uName])) {
                $schGuruId = $byKode[$uName];
            } elseif ($uKode !== '' && isset($bySingkatan[$uKode])) {
                $schGuruId = $bySingkatan[$uKode];
            } elseif ($uKode !== '' && isset($byKode[$uKode])) {
                $schGuruId = $byKode[$uKode];
            } elseif ($uNama !== '' && isset($byNama[$uNama])) {
                $schGuruId = $byNama[$uNama];
            }

            if ($schGuruId !== null && !empty($kesediaanDays[$schGuruId])) {
                $map[$uid] = $kesediaanDays[$schGuruId];
            } else {
                $map[$uid] = null;
            }
        }
    } catch (Exception $e) {
        // Non-blocking fallback: include all active PTK if E-Jadwal tables are unavailable
    }
    return $map;
}

/**
 * Cek apakah tanggal merupakan hari libur di pengaturan E-Academic (acad_hari_libur).
 * Mengutamakan tahun ajaran aktif, lalu fallback ke tanggal mana pun di acad_hari_libur.
 *
 * @param string $tanggal YYYY-MM-DD
 * @return string|null Keterangan libur jika hari libur, null jika hari efektif
 */
if (!function_exists('wa_get_hari_libur_info')) {
    function wa_get_hari_libur_info($tanggal)
    {
        $tanggal = trim((string) $tanggal);
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $tanggal)) {
            return null;
        }

        try {
            $activeAyId = 0;
            try {
                $ayStmt = db()->query("SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1");
                if ($ayStmt) {
                    $activeAyId = (int) $ayStmt->fetchColumn();
                }
            } catch (Exception $eAy) {
                // Abaikan jika tabel academic_years belum tersedia
            }

            if ($activeAyId > 0) {
                $st = db()->prepare("SELECT keterangan FROM acad_hari_libur WHERE academic_year_id = ? AND tanggal = ? LIMIT 1");
                $st->execute([$activeAyId, $tanggal]);
                $row = $st->fetch(PDO::FETCH_ASSOC);
                if ($row !== false) {
                    $ket = trim((string) ($row['keterangan'] ?? ''));
                    return $ket !== '' ? $ket : 'Hari Libur';
                }
            }

            $stAny = db()->prepare("SELECT keterangan FROM acad_hari_libur WHERE tanggal = ? ORDER BY id DESC LIMIT 1");
            $stAny->execute([$tanggal]);
            $rowAny = $stAny->fetch(PDO::FETCH_ASSOC);
            if ($rowAny !== false) {
                $ket = trim((string) ($rowAny['keterangan'] ?? ''));
                return $ket !== '' ? $ket : 'Hari Libur';
            }
        } catch (Exception $e) {
            error_log('[WA Holiday Check Error] ' . $e->getMessage());
        }

        return null;
    }
}

/**
 * Direct function to generate & send Teacher Attendance Report to configured WA Group
 * @param string|null $tanggal       YYYY-MM-DD (default today)
 * @param string      $tipe          'masuk' | 'istirahat' | 'pulang'
 * @param string|null $maxScanTime   Optional HH:MM:SS upper bound for absen_logs (e.g. '06:31:59' for automatic morning cutoff)
 * @param bool        $allowDuplicate True for manual admin resend; false for automatic scheduled batch
 */
function sendWaGroupAbsensiGuruDirect($tanggal = null, $tipe = 'masuk', $maxScanTime = null, $allowDuplicate = true)
{
    if (!$tanggal)
        $tanggal = date('Y-m-d');

    $sendUrl = wa_gateway_endpoint_url('send');

    $groupId = get_setting('wa_group_guru_id');
    if (empty($groupId)) {
        return ['success' => false, 'message' => 'Grup WA Tujuan Notifikasi Guru belum dipilih/dikonfigurasi di menu WA Gateway.'];
    }

    // Skip broadcast on school holidays (acad_hari_libur)
    $liburKet = wa_get_hari_libur_info($tanggal);
    if ($liburKet !== null) {
        return [
            'success' => false,
            'skipped_holiday' => true,
            'not_attempted' => true,
            'message' => "Tanggal {$tanggal} merupakan hari libur ({$liburKet}), laporan WA grup tidak dikirim."
        ];
    }

    // Indonesian Day and Month Names
    $days = [
        'Sunday' => 'Minggu',
        'Monday' => 'Senin',
        'Tuesday' => 'Selasa',
        'Wednesday' => 'Rabu',
        'Thursday' => 'Kamis',
        'Friday' => 'Jumat',
        'Saturday' => 'Sabtu'
    ];
    $months = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember'
    ];

    $ts = strtotime($tanggal);
    $dayName = $days[date('l', $ts)] ?? date('l', $ts);
    $d = date('j', $ts);
    $m = (int) date('n', $ts);
    $y = date('Y', $ts);
    $dateFormatted = "{$dayName}, {$d} " . ($months[$m] ?? '') . " {$y}";
    $currentTime = date('H:i') . ' WIB';

    $namaSekolah = get_setting('nama_sekolah', 'SMAS Wachid Hasyim 1 Surabaya');
    $headerTitle = ($tipe === 'masuk') ? '📋 *LAPORAN ABSENSI PAGI GURU*' : (($tipe === 'istirahat') ? '📋 *LAPORAN ABSENSI ISTIRAHAT GURU*' : '📋 *LAPORAN ABSENSI PULANG GURU*');

    // Gunakan konfigurasi batas jam Guru yang konsisten dengan E-Academic & E-Absen
    $guruCfg = eabsen_get_guru_time_settings();
    $jamMulaiPulang = $guruCfg['waktu_pulang_mulai'];
    $waktuIstirahatMulai = $guruCfg['waktu_istirahat_mulai'];

    // Fetch teachers with mapped PINs ordered by PIN numerical value ASC
    $stmtG = db()->query("
        SELECT u.id, u.kode_guru, u.nama_lengkap as nama,
               COALESCE(u.tupoksi, '') as tupoksi,
               COALESCE(u.jabatan, '') as jabatan,
               COALESCE(u.kategori_ptk, '') as kategori_ptk,
               TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) as clean_pin,
               CAST(TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) AS UNSIGNED) as pin_num
        FROM users u
        LEFT JOIN absen_user_map m ON u.id = m.user_id
        WHERE u.role = 'guru' AND u.status = 1
        ORDER BY 
            CASE WHEN m.mesin_pin IS NULL OR m.mesin_pin = '' THEN 1 ELSE 0 END ASC,
            CAST(TRIM(LEADING '0' FROM TRIM(m.mesin_pin)) AS UNSIGNED) ASC,
            u.id ASC
    ");
    $teachers = $stmtG->fetchAll();

    // Filter out excluded roles (Pembina Ekskur, Kebersihan, Satpam)
    $teachers = array_values(array_filter($teachers, static function ($t) {
        return eabsen_classify_ptk_report_role($t) !== 'excluded';
    }));

    // Partisi log absen guru sesuai batas sesi (jam_masuk < istirahat, istirahat, pulang >= jamMulaiPulang),
    // menghormati peruntukan mesin & batas $maxScanTime (mis. 06:31:59 untuk siaran pagi otomatis).
    $eAbsenLogs = eabsen_partition_daily_logs(
        $tanggal,
        $waktuIstirahatMulai,
        $jamMulaiPulang,
        'guru',
        ($maxScanTime !== null && trim((string)$maxScanTime) !== '') ? trim((string)$maxScanTime) : null
    );

    // Manual overrides
    $stmtA = db()->prepare("SELECT guru_id, status, keterangan FROM acad_absensi_guru WHERE tanggal = ? AND sesi = ?");
    $stmtA->execute([$tanggal, $tipe]);
    $manualMap = [];
    while ($row = $stmtA->fetch()) {
        $manualMap[$row['guru_id']] = $row;
    }

    // Integrate approved acad_ketidakhadiran when no explicit manual override exists
    try {
        $stKet = db()->prepare("SELECT guru_id, jenis, catatan FROM acad_ketidakhadiran WHERE tanggal = ? AND status = 'Approved'");
        $stKet->execute([$tanggal]);
        while ($kr = $stKet->fetch(PDO::FETCH_ASSOC)) {
            $gid = (int)$kr['guru_id'];
            if (!isset($manualMap[$gid]) || eabsen_is_passive_machine_override($manualMap[$gid]['keterangan'] ?? '')) {
                $jLow = strtolower(trim((string)$kr['jenis']));
                $stCode = ($jLow === 'sakit') ? 'S' : (($jLow === 'tugas') ? 'DNS' : 'I');
                $manualMap[$gid] = [
                    'guru_id' => $gid,
                    'status' => $stCode,
                    'keterangan' => trim((string)($kr['jenis'] . ($kr['catatan'] ? ': ' . $kr['catatan'] : ''))),
                ];
            }
        }
    } catch (Exception $e) {}

    $kesediaanMap = wa_get_guru_kesediaan_days_map();
    $lines = [];
    $no = 1;
    $countHadir = 0;
    $countSakit = 0;
    $countIzin = 0;
    $countAlpha = 0;
    $countIstirahat = 0;
    $countPulang = 0;

    foreach ($teachers as $t) {
        $tid = (int) $t['id'];
        $nama = strtoupper(trim($t['nama']));
        $cleanPin = $t['clean_pin'];
        $displayNo = (!empty($cleanPin)) ? $cleanPin : $no;
        $numPadded = sprintf('%02d.', (int) $displayNo);

        $jamMasuk = ($cleanPin && isset($eAbsenLogs[$cleanPin]) && !empty($eAbsenLogs[$cleanPin]['jam_masuk'])) ? substr($eAbsenLogs[$cleanPin]['jam_masuk'], 0, 5) : null;
        $jamIstirahat = ($cleanPin && isset($eAbsenLogs[$cleanPin]) && !empty($eAbsenLogs[$cleanPin]['jam_istirahat'])) ? substr($eAbsenLogs[$cleanPin]['jam_istirahat'], 0, 5) : null;
        $jamPulang = ($cleanPin && isset($eAbsenLogs[$cleanPin]) && !empty($eAbsenLogs[$cleanPin]['jam_pulang'])) ? substr($eAbsenLogs[$cleanPin]['jam_pulang'], 0, 5) : null;

        $manualStatus = isset($manualMap[$tid]) ? $manualMap[$tid]['status'] : null;
        $manualKet = isset($manualMap[$tid]) ? trim((string)($manualMap[$tid]['keterangan'] ?? '')) : '';
        // Abaikan snapshot pasif "Fingerprint: ..." atau Alpha kosong bila ada tap mesin live
        if (eabsen_is_passive_machine_override($manualKet)) {
            $manualStatus = null;
            $manualKet = '';
        }
        $isPassiveEmptyAlpha = ($manualStatus === 'A' && $manualKet === '');

        // Filter berdasarkan kesediaan hadir pada hari ini:
        // Guru mapel yang tidak memiliki jam kesediaan pada hari ini tidak dimasukkan ke daftar laporan WA.
        $kesediaanDays = array_key_exists($tid, $kesediaanMap) ? $kesediaanMap[$tid] : null;
        $hasJamHariIni = ($kesediaanDays === null) ? true : isset($kesediaanDays[$dayName]);

        if ($tipe === 'masuk') {
            if (!$hasJamHariIni || $manualStatus === 'TA') {
                continue;
            }
        } else {
            if ((!$hasJamHariIni || $manualStatus === 'TA') && !$jamMasuk && !$jamIstirahat && !$jamPulang && $manualStatus !== 'S' && $manualStatus !== 'I' && $manualStatus !== 'DNS' && $manualStatus !== 'D') {
                continue;
            }
        }

        if ($tipe === 'masuk') {
            if ($jamMasuk && ($isPassiveEmptyAlpha || !in_array($manualStatus, ['A', 'S', 'I', 'DNS', 'D'], true))) {
                $countHadir++;
                $timeVal = strtotime($tanggal . ' ' . $jamMasuk);
                $t0500 = strtotime($tanggal . ' 05:00:00');
                $t0545 = strtotime($tanggal . ' 05:45:59');
                $t0600 = strtotime($tanggal . ' 06:00:59');
                $t0615 = strtotime($tanggal . ' 06:15:59');
                $t0620 = strtotime($tanggal . ' 06:20:59');
                $t0630 = strtotime($tanggal . ' 06:30:59');

                if ($timeVal >= $t0500 && $timeVal <= $t0545) {
                    $emoji = "❤️️❤️️❤️️❤️️❤️️";
                } elseif ($timeVal > $t0545 && $timeVal <= $t0600) {
                    $emoji = "💛💛💛💛";
                } elseif ($timeVal > $t0600 && $timeVal <= $t0615) {
                    $emoji = "💙💙💙";
                } elseif ($timeVal > $t0615 && $timeVal <= $t0620) {
                    $emoji = "💚💚";
                } elseif ($timeVal > $t0620 && $timeVal <= $t0630) {
                    $emoji = "🖤";
                } else {
                    $emoji = "🖤";
                }

                $lines[] = "*{$numPadded}* *{$nama}*\n      ⏰ *{$jamMasuk}* WIB  •  {$emoji}";
            } elseif ($manualStatus === 'S') {
                $countSakit++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏥 *SAKIT (S)*";
            } elseif ($manualStatus === 'I') {
                $countIzin++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      📝 *IZIN (I)*";
            } elseif ($manualStatus === 'DNS' || $manualStatus === 'D') {
                $countHadir++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏢 *DINAS LUAR (DNS)*";
            } else {
                $countAlpha++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      ❌ *NN / TH / TA / BA*";
            }
        } elseif ($tipe === 'istirahat') {
            if ($jamIstirahat && ($isPassiveEmptyAlpha || !in_array($manualStatus, ['A', 'S', 'I', 'DNS', 'D'], true))) {
                $countIstirahat++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      ☕ *{$jamIstirahat}* WIB  •  *HADIR ISTIRAHAT*";
            } elseif ($manualStatus === 'S') {
                $countSakit++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏥 *SAKIT (S)*";
            } elseif ($manualStatus === 'I') {
                $countIzin++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      📝 *IZIN (I)*";
            } elseif ($manualStatus === 'DNS' || $manualStatus === 'D') {
                $countHadir++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏢 *DINAS LUAR (DNS)*";
            } else {
                $countAlpha++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      ❌ *BELUM SCAN ISTIRAHAT*";
            }
        } else {
            // Tipe Pulang
            if ($jamPulang) {
                $countPulang++;
                $countHadir++;
                $inNote = $jamMasuk ? " (Masuk: {$jamMasuk})" : "";
                $earlyNote = !empty($eAbsenLogs[$cleanPin]['is_early_checkout']) ? " *(Pulang Awal)*" : "";
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏠 *{$jamPulang}* WIB{$inNote}{$earlyNote}";
            } elseif ($jamMasuk) {
                $countHadir++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      ⏳ *BELUM PULANG* (Masuk: {$jamMasuk})";
            } elseif ($manualStatus === 'S') {
                $countSakit++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏥 *SAKIT (S)*";
            } elseif ($manualStatus === 'I') {
                $countIzin++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      📝 *IZIN (I)*";
            } elseif ($manualStatus === 'DNS' || $manualStatus === 'D') {
                $countHadir++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      🏢 *DINAS LUAR (DNS)*";
            } else {
                $countAlpha++;
                $lines[] = "*{$numPadded}* *{$nama}*\n      ❌ *NN / TH / TA / BA*";
            }
        }

        $no++;
    }

    $header = "━━━━━━━━━━━━━━━━━━━━\n"
        . "{$headerTitle}\n"
        . "🏫 *{$namaSekolah}*\n"
        . "🗓️ *Tanggal:* {$dateFormatted}\n"
        . "⏰ *Waktu Update:* {$currentTime}\n"
        . "━━━━━━━━━━━━━━━━━━━━\n\n";

    $body = !empty($lines) ? implode("\n\n", $lines) : "_Tidak ada guru yang memiliki jam kesediaan hadir pada hari ini._";

    $totalGuru = count($lines);
    $footer = "\n\n━━━━━━━━━━━━━━━━━━━━\n";

    if ($tipe === 'masuk') {
        $footer .= "*📊 RINGKASAN KEHADIRAN:*\n";
        $footer .= "👥 *Total Guru* : {$totalGuru} Orang\n";
        $footer .= "✅ *Hadir* : {$countHadir} Orang\n";
        if ($countSakit > 0)
            $footer .= "🏥 *Sakit* : {$countSakit} Orang\n";
        if ($countIzin > 0)
            $footer .= "📝 *Izin* : {$countIzin} Orang\n";
        if ($countAlpha > 0)
            $footer .= "❌ *NN / TH / TA / BA* : {$countAlpha} Orang\n";
    } elseif ($tipe === 'istirahat') {
        $footer .= "*📊 RINGKASAN ISTIRAHAT:*\n";
        $footer .= "👥 *Total Guru* : {$totalGuru} Orang\n";
        $footer .= "☕ *Hadir Istirahat* : {$countIstirahat} Orang\n";
        $belumIstirahat = $totalGuru - $countIstirahat - $countSakit - $countIzin;
        if ($belumIstirahat > 0)
            $footer .= "⏳ *Belum Istirahat* : {$belumIstirahat} Orang\n";
        if ($countSakit > 0)
            $footer .= "🏥 *Sakit* : {$countSakit} Orang\n";
        if ($countIzin > 0)
            $footer .= "📝 *Izin* : {$countIzin} Orang\n";
    } else {
        $footer .= "*📊 RINGKASAN KEPULANGAN:*\n";
        $footer .= "👥 *Total Guru* : {$totalGuru} Orang\n";
        $footer .= "🏠 *Sudah Pulang* : {$countPulang} Orang\n";
        $belumPulang = $countHadir - $countPulang;
        if ($belumPulang > 0)
            $footer .= "⏳ *Belum Pulang* : {$belumPulang} Orang\n";
        if ($countSakit > 0)
            $footer .= "🏥 *Sakit* : {$countSakit} Orang\n";
        if ($countIzin > 0)
            $footer .= "📝 *Izin* : {$countIzin} Orang\n";
        if ($countAlpha > 0)
            $footer .= "❌ *NN / TH / TA / BA* : {$countAlpha} Orang\n";
    }
    $footer .= "━━━━━━━━━━━━━━━━━━━━\n";
    $footer .= "_⚡ Pesan otomatis E-Portal System_";

    $fullMessage = $header . $body . $footer;

    // Send via cURL to WA Gateway
    $payloadArr = [
        'number' => $groupId,
        'message' => $fullMessage
    ];
    if (!$allowDuplicate) {
        $payloadArr['dedup_key'] = "wa_guru_absensi_{$tipe}_{$tanggal}";
    }
    $postData = json_encode($payloadArr);

    $ch = curl_init($sendUrl);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, "POST");
    curl_setopt($ch, CURLOPT_POSTFIELDS, $postData);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, wa_gateway_headers($postData));
    curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
    curl_setopt($ch, CURLOPT_TIMEOUT, 75);
    $response = curl_exec($ch);
    $curlErrno = curl_errno($ch);
    $curlErr = curl_error($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    // Hanya dianggap "belum sempat dicoba kirim" jika gagal koneksi ke WA Gateway atau WA Client 503 belum tersambung.
    // Jika sudah masuk ke proses kirim (misal timeout 60s/75s saat menunggu ACK grup), JANGAN dianggap gagal kirim agar tidak double-send!
    $connectFailureErrnos = [5, 6, 7]; // CURLE_COULDNT_RESOLVE_PROXY, CURLE_COULDNT_RESOLVE_HOST, CURLE_COULDNT_CONNECT
    $preSendHttpCodes = [400, 401, 403, 503];

    if ($response) {
        $resData = json_decode($response, true);
        if ($resData && !empty($resData['success'])) {
            $labelSesi = ($tipe === 'masuk') ? 'Absen Pagi' : (($tipe === 'istirahat') ? 'Absen Istirahat' : 'Absen Pulang');
            return [
                'success' => true,
                'not_attempted' => false,
                'http_code' => $httpCode,
                'message' => "Laporan {$labelSesi} berhasil terkirim ke Grup WA!"
            ];
        } else {
            $msg = isset($resData['message']) ? $resData['message'] : 'Gagal mengirim ke WA Gateway.';
            $gatewayNotAttempted = is_array($resData) && !empty($resData['not_attempted']);
            return [
                'success' => false,
                'not_attempted' => $gatewayNotAttempted || in_array($httpCode, $preSendHttpCodes, true),
                'http_code' => $httpCode,
                'message' => $msg
            ];
        }
    } else {
        $errDetail = $curlErr ? (' (' . $curlErr . ')') : '';
        return [
            'success' => false,
            'not_attempted' => in_array($curlErrno, $connectFailureErrnos, true),
            'http_code' => $httpCode,
            'curl_errno' => $curlErrno,
            'message' => 'Server WA Gateway tidak merespon' . $errDetail . '.'
        ];
    }
}

/**
 * Normalize flexible time strings (e.g. "18:00", "18.00", "18.0", "6:30", "18:00:00") to HH:MM:SS.
 */
function wa_normalize_time_his($raw, $default = '17:00:00')
{
    $str = trim((string) $raw);
    if ($str === '') {
        return $default;
    }
    $str = str_replace('.', ':', $str);
    if (preg_match('/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/', $str, $m)) {
        $h = (int) $m[1];
        $i = (int) $m[2];
        $s = isset($m[3]) ? (int) $m[3] : 0;
        if ($h >= 0 && $h <= 23 && $i >= 0 && $i <= 59 && $s >= 0 && $s <= 59) {
            return sprintf('%02d:%02d:%02d', $h, $i, $s);
        }
    }
    return $default;
}

/**
 * Check if teacher attendance reports should be broadcasted to WA Group:
 * - Absen Masuk (Pagi)  : Broadcast once when cutoff time arrives (default: 06:30:00)
 * - Absen Pulang (Sore) : Broadcast once at evening cutoff time (default: 17:00:00) per day
 * Automatically retries (cooldown 120s) if WA Gateway fails transiently, and ONLY locks
 * wa_guru_last_sent_date_* after delivery succeeds.
 */
function checkAndSendWaGroupGuruAbsensiBatch($tanggal = null)
{
    if (!$tanggal)
        $tanggal = date('Y-m-d');

    $groupId = get_setting('wa_group_guru_id');
    if (empty($groupId))
        return false;

    // Batasi pengiriman otomatis HANYA untuk hari Senin (1) s/d Jumat (5)
    $dayOfWeek = (int) date('w', strtotime($tanggal)); // 0 = Minggu, 6 = Sabtu
    if ($dayOfWeek === 0 || $dayOfWeek === 6) {
        return false;
    }

    // Lewati pengiriman otomatis pada hari libur sekolah (acad_hari_libur)
    if (wa_get_hari_libur_info($tanggal) !== null) {
        return false;
    }

    $currentTime = date('H:i:s');

    $cutoffMasuk = wa_normalize_time_his(get_setting('wa_guru_cutoff_masuk', '06:30:00'), '06:30:00');
    $jamKirimPulang = wa_normalize_time_his(get_setting('wa_guru_cutoff_pulang', '17:00:00'), '17:00:00');

    $isPagi = ($currentTime < '12:00:00' && $currentTime >= $cutoffMasuk);
    $isSore = ($currentTime >= '12:00:00' && $currentTime >= $jamKirimPulang);

    if (!$isPagi && !$isSore) {
        return false;
    }

    $tipe = $isPagi ? 'masuk' : 'pulang';
    $dateKey = $isPagi ? 'wa_guru_last_sent_date_masuk' : 'wa_guru_last_sent_date_pulang';
    $timeKey = $isPagi ? 'wa_guru_last_sent_time_masuk' : 'wa_guru_last_sent_time_pulang';
    $attemptKey = $isPagi ? 'wa_guru_last_attempt_ts_masuk' : 'wa_guru_last_attempt_ts_pulang';
    $errorKey = $isPagi ? 'wa_guru_last_error_masuk' : 'wa_guru_last_error_pulang';
    $retryCooldownSec = 120; // Retry tiap 2 menit jika WA Gateway sempat gagal/timeout

    // 1. Fast Path: Cek flag terkirim hari ini & retry cooldown sebelum meminta lock database
    if (get_setting($dateKey) === $tanggal) {
        return false;
    }
    $lastAttemptTs = (int) get_setting($attemptKey, 0);
    if ($lastAttemptTs > 0 && (time() - $lastAttemptTs) < $retryCooldownSec) {
        return false;
    }

    // 2. Gunakan MySQL Named Lock (GET_LOCK) dengan timeout 0
    // Menjamin secara atomik hanya ada 1 proses broadcast yang berjalan pada satu waktu.
    $lockAcquired = false;
    try {
        $lockStmt = db()->query("SELECT GET_LOCK('wa_guru_broadcast_lock', 0)");
        $locked = $lockStmt ? (int) $lockStmt->fetchColumn() : 0;
        if ($locked !== 1) {
            return false; // Sedang ada proses broadcast lain yang berjalan
        }
        $lockAcquired = true;
    } catch (Exception $lockEx) {
        // Fallback jika database tidak mendukung GET_LOCK
    }

    // Jangan hentikan proses pengiriman jika client HTTP (mesin fingerprint / poller) menutup koneksi lebih awal
    if (function_exists('ignore_user_abort')) {
        @ignore_user_abort(true);
    }
    if (function_exists('set_time_limit')) {
        @set_time_limit(120);
    }

    try {
        $stmtFresh = db()->prepare("SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1");

        // Double-checked locking langsung ke DB (bukan cache in-memory)
        $stmtFresh->execute([$dateKey]);
        $freshSentDate = $stmtFresh->fetchColumn();
        if ($freshSentDate === $tanggal) {
            return false;
        }

        $stmtFresh->execute([$attemptKey]);
        $freshAttemptTs = (int) $stmtFresh->fetchColumn();
        if ($freshAttemptTs > 0 && (time() - $freshAttemptTs) < $retryCooldownSec) {
            return false;
        }

        // KUNCI TANGGAL SEGERA SEBELUM KIRIM: Menjamin maksimal 1x kirim per hari (tidak akan pernah spam berulang
        // walau WhatsApp Web lambat mengembalikan ACK setelah pesan sudah terkirim ke grup).
        upsert_setting($dateKey, $tanggal, 'text', "Tanggal terakhir WA absen {$tipe} guru dikirim");
        upsert_setting($timeKey, date('Y-m-d H:i:s'), 'text', "Waktu pengiriman WA absen {$tipe} guru");
        upsert_setting($attemptKey, (string) time(), 'number', "Timestamp percobaan terakhir WA absen {$tipe} guru");

        // Untuk laporan pagi otomatis, batasi log scan hanya sampai menit cutoff (misal 06:31 -> 06:31:59)
        $maxScanTime = $isPagi ? (substr($cutoffMasuk, 0, 5) . ':59') : null;

        // Kirim laporan WA absen (allowDuplicate = false agar gateway juga menolak duplikat sesi hari ini)
        $result = sendWaGroupAbsensiGuruDirect($tanggal, $tipe, $maxScanTime, false);

        if (!empty($result['success'])) {
            upsert_setting($errorKey, '', 'text', "Error terakhir WA absen {$tipe} guru");
            return true;
        }

        if (!empty($result['skipped_holiday'])) {
            upsert_setting($dateKey, '', 'text', "Tanggal terakhir WA absen {$tipe} guru dikirim");
            return false;
        }

        $errMsg = isset($result['message']) ? (string) $result['message'] : 'Gagal mengirim laporan WA grup.';
        upsert_setting($errorKey, date('Y-m-d H:i:s') . ' - ' . $errMsg, 'text', "Error terakhir WA absen {$tipe} guru");
        error_log("[WA Group Broadcast {$tipe}] Result for {$tanggal}: {$errMsg}");

        // HANYA buka kunci tanggal jika WA Gateway benar-benar tidak terjangkau / 503 belum terhubung
        // (pesan 100% pasti belum sempat dikirim ke WhatsApp).
        if (!empty($result['not_attempted'])) {
            upsert_setting($dateKey, '', 'text', "Tanggal terakhir WA absen {$tipe} guru dikirim");
        }
        return false;
    } finally {
        if ($lockAcquired) {
            try {
                db()->query("SELECT RELEASE_LOCK('wa_guru_broadcast_lock')");
            } catch (Exception $relEx) {
            }
        }
    }
}

