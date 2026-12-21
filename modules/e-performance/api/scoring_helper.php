<?php
/**
 * E-Performance — Shared Scoring & Predikat Description Helpers
 * Conforms to Official Guideline E-Performance 2026
 */

if (!function_exists('normalizeTupoksiGroup')) {
    function normalizeTupoksiGroup($tupoksi) {
        $t = strtolower(trim((string)$tupoksi));
        if (strpos($t, 'guru') !== false || strpos($t, 'waka') !== false || strpos($t, 'wakil') !== false || strpos($t, 'kepala sekolah') !== false) {
            return 'Guru';
        } elseif (strpos($t, 'pustaka') !== false || strpos($t, 'perpus') !== false) {
            return 'Pustakawan';
        } elseif (strpos($t, 'it') !== false || strpos($t, 'teknisi') !== false || strpos($t, 'lab') !== false) {
            return 'IT-Support';
        } elseif (strpos($t, 'tu') !== false || strpos($t, 'administrasi') !== false || strpos($t, 'tata usaha') !== false) {
            return 'Tenaga Administrasi';
        }
        return 'Guru';
    }
}

if (!function_exists('getPredikatSkala100')) {
    function getPredikatSkala100($score) {
        $s = (float)$score;
        if ($s >= 91.0) return 'Sangat Baik (Istimewa)';
        if ($s >= 76.0) return 'Baik';
        if ($s >= 61.0) return 'Cukup';
        if ($s >= 51.0) return 'Kurang';
        return 'Sangat Kurang';
    }
}

if (!function_exists('getPredikatSkala5')) {
    function getPredikatSkala5($score) {
        $s = (float)$score;
        if ($s >= 4.51) return 'Sangat Baik (Istimewa)';
        if ($s >= 3.51) return 'Baik';
        if ($s >= 2.51) return 'Cukup';
        if ($s >= 1.51) return 'Kurang';
        return 'Sangat Kurang';
    }
}

if (!function_exists('getDeskripsiInfo')) {
    function getDeskripsiInfo($db, $tupoksi, $nilai) {
        $s = (float)$nilai;
        $group = normalizeTupoksiGroup($tupoksi);

        // If score is 0-5, query scale 1-5 or scale 100 appropriately
        if ($s > 0 && $s <= 5.0) {
            // Check direct scale 5 match in perf_deskripsi first
            $stmt = $db->prepare("SELECT predikat, deskripsi FROM perf_deskripsi WHERE (tupoksi = ? OR tupoksi = ?) AND min_nilai <= ? AND max_nilai >= ? AND max_nilai <= 5.0 LIMIT 1");
            $stmt->execute([$tupoksi, $group, $s, $s]);
            $res = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($res) return $res;

            // Otherwise, get deskripsi via getDeskripsiAngketLampiran
            $pred = getPredikatSkala5($s);
            $desc = getDeskripsiAngketLampiran($db, $tupoksi, $s);
            return ['predikat' => $pred, 'deskripsi' => $desc];
        } else {
            // Scale 100 query
            $stmt = $db->prepare("SELECT predikat, deskripsi FROM perf_deskripsi WHERE (tupoksi = ? OR tupoksi = ?) AND min_nilai <= ? AND max_nilai >= ? AND max_nilai > 5.0 LIMIT 1");
            $stmt->execute([$tupoksi, $group, $s, $s]);
            $res = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($res) return $res;

            $pred = getPredikatSkala100($s);
            $desc = getDeskripsiRaporUtama($db, $tupoksi, $s);
            return ['predikat' => $pred, 'deskripsi' => $desc];
        }
    }
}

if (!function_exists('getDeskripsiRaporUtama')) {
    function getDeskripsiRaporUtama($db, $tupoksi, $nilai100) {
        $s = (float)$nilai100;
        $group = normalizeTupoksiGroup($tupoksi);

        // Try querying perf_deskripsi first
        if ($db) {
            $stmt = $db->prepare("SELECT deskripsi FROM perf_deskripsi WHERE (tupoksi = ? OR tupoksi = ?) AND min_nilai <= ? AND max_nilai >= ? AND max_nilai > 5.0 LIMIT 1");
            $stmt->execute([$tupoksi, $group, $s, $s]);
            $d = $stmt->fetchColumn();
            if ($d) return $d;
        }

        // Official Guideline Fallback (Skala 100)
        if ($group === 'Tenaga Administrasi') {
            if ($s >= 91.0) return 'Kehadiran sangat sempurna dan ketelitian administrasi sangat tinggi; sangat kontributif dalam rapat dinas serta menjadi motor penggerak dalam setiap partisipasi kegiatan sekolah.';
            if ($s >= 76.0) return 'Disiplin hadir tepat waktu dan tertib dalam pengelolaan dokumen; aktif mengikuti rapat kedinasan dan menunjukkan kerja sama tim yang solid pada kegiatan sekolah.';
            if ($s >= 61.0) return 'Tugas administrasi rutin terlaksana dengan kehadiran yang cukup, namun perlu meningkatkan partisipasi aktif dalam agenda rapat dan kegiatan sekolah lainnya.';
            if ($s >= 51.0) return 'Sering terlambat hadir dan administrasi kantor sering terbengkalai; jarang memberikan masukan dalam rapat serta kurang terlibat dalam kegiatan besar sekolah.';
            return 'Gagal menjalankan fungsi administrasi dan sering mangkir kerja; tidak memiliki perangkat kerja yang jelas, abai terhadap instruksi dalam rapat, dan tidak berpartisipasi dalam agenda sekolah.';
        } elseif ($group === 'Pustakawan') {
            if ($s >= 91.0) return 'Disiplin kehadiran sangat tinggi dan administrasi perpustakaan sangat lengkap; sangat aktif memberikan ide dalam rapat dinas serta menunjukkan partisipasi luar biasa dalam kegiatan sekolah.';
            if ($s >= 76.0) return 'Hadir secara konsisten dan tertib dalam pengelolaan sirkulasi; selalu hadir dalam rapat kedinasan dan mendukung penuh setiap kegiatan sekolah dengan kompetensi sosial yang baik.';
            if ($s >= 61.0) return 'Kehadiran cukup baik namun pengelolaan administrasi perpustakaan perlu lebih teliti; partisipasi dalam rapat dan kegiatan sekolah masih bersifat pasif.';
            if ($s >= 51.0) return 'Sering meninggalkan tempat tugas dan administrasi perpustakaan tidak terurus; tidak aktif dalam rapat dinas dan kurang berpartisipasi dalam agenda sekolah.';
            return 'Perpustakaan terbengkalai dengan administrasi yang kacau; kehadiran sangat buruk, tidak mengikuti perkembangan kebijakan sekolah dalam rapat, serta menutup diri dari kegiatan sekolah';
        } elseif ($group === 'IT-Support') {
            if ($s >= 91.0) return 'Kehadiran sangat handal dan perangkat IT sekolah terawat sempurna; sangat solutif dalam rapat kedinasan serta menunjukkan dedikasi tinggi pada dokumentasi dan konten setiap kegiatan sekolah.';
            if ($s >= 76.0) return 'Disiplin dalam kehadiran dan pemeliharaan sistem; aktif berkoordinasi dalam rapat dinas serta selalu siap memberikan dukungan teknis pada seluruh kegiatan sekolah.';
            if ($s >= 61.0) return 'Kehadiran memenuhi syarat namun administrasi perawatan perangkat perlu lebih rapi; keikutsertaan dalam rapat dan kegiatan sekolah perlu ditingkatkan secara kualitas.';
            if ($s >= 51.0) return 'Kehadiran rendah dan sering terjadi gangguan teknis yang lama tertangani; jarang mengikuti rapat kedinasan dan kurang berpartisipasi dalam menyukseskan acara sekolah.';
            return 'Gagal menjaga infrastruktur IT sekolah dengan kehadiran yang sangat minim; tidak memiliki catatan pemeliharaan perangkat, abai terhadap kebutuhan digital sekolah dalam rapat, dan tidak berkontribusi pada dokumentasi kegiatan.';
        } else {
            // Guru (Mata Pelajaran, BK, Waka)
            if ($s >= 91.0) return 'Sangat istimewa dalam kehadiran dan kelengkapan perangkat mengajar; menunjukkan penguasaan pedagogik yang luar biasa serta sangat aktif dalam rapat dinas dan seluruh kegiatan sekolah.';
            if ($s >= 76.0) return 'Disiplin tinggi dalam kehadiran dan penyusunan administrasi mengajar; memiliki kompetensi sosial yang baik serta rutin berpartisipasi dalam rapat dan agenda sekolah.';
            if ($s >= 61.0) return 'Kehadiran dan perangkat mengajar memenuhi standar, namun perlu meningkatkan keaktifan dalam rapat kedinasan serta inisiatif dalam partisipasi kegiatan sekolah.';
            if ($s >= 51.0) return 'Kehadiran tidak konsisten dan perangkat mengajar tidak lengkap; kurang terlibat dalam koordinasi rapat serta memerlukan pembinaan dalam kompetensi mengajar.';
            return 'Sering mengabaikan tugas mengajar dan kelengkapan administrasi; tingkat kehadiran sangat rendah, tidak pernah aktif dalam rapat maupun kegiatan sekolah, serta menunjukkan kompetensi pedagogik yang sangat lemah.';
        }
    }
}

if (!function_exists('getDeskripsiAngketLampiran')) {
    function getDeskripsiAngketLampiran($db, $tupoksi, $nilai5) {
        $s = (float)$nilai5;
        $group = normalizeTupoksiGroup($tupoksi);

        if ($group === 'Tenaga Administrasi') {
            if ($s >= 4.51) return 'Menunjukkan kinerja yang luar biasa; administrasi sangat rapi, sangat mahir teknologi, dan memberikan pelayanan yang melebihi ekspektasi. Menjadi teladan bagi rekan sejawat dalam kedisiplinan dan integritas.';
            if ($s >= 3.51) return 'Menjalankan tugas administrasi dengan profesional dan tepat waktu. Memiliki komunikasi yang santun kepada murid dan orang tua, serta mampu bekerja sama dengan tim secara solid.';
            if ($s >= 2.51) return 'Memenuhi standar minimal pekerjaan administrasi. Namun, masih memerlukan peningkatan dalam hal ketelitian data, kecepatan pelayanan, atau inisiatif dalam penggunaan teknologi kantor.';
            if ($s >= 1.51) return 'Sering terjadi keterlambatan dalam penyelesaian dokumen atau ketidakakuratan data. Sering mendapat keluhan terkait keramahan layanan atau kedisiplinan waktu kehadiran.';
            return 'Tidak menunjukkan penguasaan teknis administrasi dan mengabaikan tanggung jawab pelayanan. Memerlukan evaluasi mendalam dan pembinaan khusus dari pimpinan.';
        } elseif ($group === 'Pustakawan') {
            if ($s >= 4.51) return 'Pengelolaan perpustakaan sangat modern, koleksi sangat terawat, dan berhasil menciptakan budaya literasi yang sangat kuat di sekolah.';
            if ($s >= 3.51) return 'Administrasi perpustakaan tertib, pelayanan ramah dan komunikatif, serta koleksi buku tertata rapi sesuai standar operasional.';
            if ($s >= 2.51) return 'Layanan perpustakaan berjalan normal, namun perlu peningkatan dalam penataan koleksi, inovasi program, dan kecepatan pelayanan digital.';
            if ($s >= 1.51) return 'Ruang perpustakaan kurang terawat, banyak buku tidak pada tempatnya, dan pelayanan sering tidak memuaskan pengunjung.';
            return 'Tidak ada sistem pendataan yang jelas, pelayanan buruk, dan banyak koleksi buku yang hilang atau rusak tanpa tanggung jawab.';
        } elseif ($group === 'IT-Support') {
            if ($s >= 4.51) return 'Infrastruktur digital sangat stabil, konten promosi kreatif, dan seluruh perangkat terawat dengan standar profesional tinggi.';
            if ($s >= 3.51) return 'Layanan IT berjalan lancar, respons cepat terhadap kendala, dan media informasi aktif diperbarui.';
            if ($s >= 2.51) return 'Tugas teknis harian terpenuhi, namun perlu peningkatan dalam inisiatif perawatan rutin dan inovasi konten.';
            if ($s >= 1.51) return 'Perawatan perangkat sering terlambat dan respons terhadap kendala teknis lambat; dokumentasi kegiatan kurang maksimal.';
            return 'Sering terjadi gangguan teknis yang lambat ditangani dan dokumentasi kegiatan tidak terorganisir.';
        } else {
            // Guru (Mata Pelajaran, BK, Waka)
            if ($s >= 4.51) return 'Guru menunjukkan kinerja yang luar biasa dan konsisten di atas standar dalam seluruh kompetensi. Menjadi teladan bagi rekan sejawat dan memberikan dampak positif yang signifikan bagi siswa serta lingkungan sekolah.';
            if ($s >= 3.51) return 'Guru menjalankan tugas dengan profesional dan memenuhi standar kompetensi dengan sangat baik. Menunjukkan inisiatif dalam pengembangan diri dan memiliki hubungan sosial yang harmonis dengan seluruh warga sekolah.';
            if ($s >= 2.51) return 'Guru telah memenuhi standar kompetensi dasar dalam mengajar, namun masih memerlukan bimbingan atau peningkatan pada beberapa aspek tertentu agar lebih optimal dalam pelayanan pendidikan.';
            if ($s >= 1.51) return 'Guru belum sepenuhnya memenuhi standar kompetensi yang ditetapkan. Terdapat kelemahan yang nyata dalam proses pembelajaran atau perilaku profesional yang memerlukan pembinaan intensif dari pimpinan.';
            return 'Guru menunjukkan kinerja yang berada di bawah standar minimal dan sering kali mengabaikan tugas serta tanggung jawabnya. Memerlukan evaluasi serius terkait status keprofesiannya.';
        }
    }
}

if (!function_exists('getDeskripsiTugasTambahan')) {
    function getDeskripsiTugasTambahan($nilai5) {
        $s = (float)$nilai5;
        if ($s >= 4.51) return 'Kinerja luar biasa, menjadi teladan, dan inovatif di semua aspek.';
        if ($s >= 3.51) return 'Kinerja di atas standar, sangat disiplin, kompeten, dan proaktif.';
        if ($s >= 2.51) return 'Kinerja memenuhi standar minimal; tugas pokok terlaksana dengan cukup.';
        if ($s >= 1.51) return 'Kinerja di bawah standar; memerlukan pembinaan dan pengawasan ketat.';
        return 'Tidak memenuhi syarat kerja; abai terhadap tugas dan kedisiplinan.';
    }
}

if (!function_exists('getDefaultDeskripsiText')) {
    function getDefaultDeskripsiText($tupoksi, $predikat) {
        $group = normalizeTupoksiGroup($tupoksi);
        $pLower = strtolower((string)$predikat);
        $score = 80; // default Baik
        if (strpos($pLower, 'sangat baik') !== false || strpos($pLower, 'istimewa') !== false) $score = 95;
        elseif (strpos($pLower, 'cukup') !== false) $score = 70;
        elseif (strpos($pLower, 'sangat kurang') !== false) $score = 40;
        elseif (strpos($pLower, 'kurang') !== false) $score = 55;
        return getDeskripsiRaporUtama(null, $group, $score);
    }
}

if (!function_exists('getDeskripsiPenilaian')) {
    function getDeskripsiPenilaian($db, $tupoksi, $nilai, $fallbackPredikat = '') {
        $info = getDeskripsiInfo($db, $tupoksi, $nilai);
        if ($info && !empty($info['deskripsi'])) {
            return $info['deskripsi'];
        }
        if ($fallbackPredikat) {
            return getDefaultDeskripsiText($tupoksi, $fallbackPredikat);
        }
        return '-';
    }
}

if (!function_exists('getPtkRoleFlags')) {
    /**
     * Resolve normalized PTK role flags and allowed Tugas Tambahan categories.
     */
    function getPtkRoleFlags($ptk) {
        $ptk_jenis = trim(!empty($ptk['jenis_ptk']) ? $ptk['jenis_ptk'] : (!empty($ptk['tupoksi']) ? $ptk['tupoksi'] : 'Guru'));
        $group_role = normalizeTupoksiGroup($ptk_jenis);
        $is_staff = ($group_role !== 'Guru');

        $jabatan_full = strtolower(trim(($ptk['jabatan'] ?? '') . ' ' . $ptk_jenis));
        $is_waka = (strpos($jabatan_full, 'waka') !== false || strpos($jabatan_full, 'wakil') !== false);
        $is_ka_tu = (strpos($jabatan_full, 'kepala tu') !== false || strpos($jabatan_full, 'ka. tu') !== false);
        $is_ka_perpus = (strpos($jabatan_full, 'kepala perpus') !== false || strpos($jabatan_full, 'ka. perpus') !== false);
        $is_ka_lab = (strpos($jabatan_full, 'kepala lab') !== false || strpos($jabatan_full, 'ka. lab') !== false);

        $allowed_tambahan = [];
        if ($is_waka) {
            $allowed_tambahan = ['Manajerial', 'Kepemimpinan', 'Teknis', 'Kewirausahaan'];
        } elseif ($is_ka_tu || $is_ka_perpus || $is_ka_lab) {
            $allowed_tambahan = ['Manajerial'];
        }

        return [
            'ptk_jenis' => $ptk_jenis,
            'group_role' => $group_role,
            'is_staff' => $is_staff,
            'is_waka' => $is_waka,
            'is_ka_tu' => $is_ka_tu,
            'is_ka_perpus' => $is_ka_perpus,
            'is_ka_lab' => $is_ka_lab,
            'allowed_tambahan' => $allowed_tambahan,
        ];
    }
}

if (!function_exists('normalizeAngketKategori')) {
    /**
     * Normalize competency category labels across raters (including Guru BK & typos)
     * so equivalent competencies aggregate cleanly under standard Guideline names.
     */
    function normalizeAngketKategori($kategori, $is_staff = false) {
        $clean = trim(str_replace(["\xc2\xa0", "\xC2\xA0"], ' ', (string)$kategori));
        $clean = trim(preg_replace('/\?+$/', '', $clean));
        $clean = preg_replace('/^Kompetensi\s+/i', '', $clean);
        $lower = strtolower($clean);

        if (!$is_staff) {
            if (in_array($lower, ['pedagogik', 'paedagogik', 'pelayanan', 'kreativitas'], true)) {
                return 'Pedagogik';
            }
            if ($lower === 'kepribadian') {
                return 'Kepribadian';
            }
            if ($lower === 'sosial') {
                return 'Sosial';
            }
            if (in_array($lower, ['profesional', 'professional', 'profesionalisme', 'kepercayaan'], true)) {
                return 'Profesional';
            }
        } else {
            if ($lower === 'kepribadian') return 'Kepribadian';
            if ($lower === 'sosial') return 'Sosial';
            if ($lower === 'teknis') return 'Teknis';
        }

        return $clean;
    }
}

if (!function_exists('perfNormalizeManualKategori')) {
    function perfNormalizeManualKategori(string $kategori): string {
        $kat = trim($kategori);
        $k_lower = strtolower($kat);
        // Check rapat/kedinasan BEFORE hadir because "Kehadiran rapat" contains both words
        if (strpos($k_lower, 'perangkat') !== false || strpos($k_lower, 'administrasi mengajar') !== false || strpos($k_lower, 'kelengkapan mengajar') !== false) {
            return 'Perangkat Mengajar';
        } elseif (strpos($k_lower, 'rapat') !== false || strpos($k_lower, 'kedinasan') !== false) {
            return 'Keikutsertaan dalam rapat/kedinasan';
        } elseif (strpos($k_lower, 'hadir') !== false) {
            return 'Kehadiran';
        } elseif (strpos($k_lower, 'partisipasi') !== false) {
            return 'Partisipasi kegiatan sekolah';
        }
        return $kat;
    }
}

if (!function_exists('perfGetManualInstrumenForPtk')) {
    /**
     * Resolve manual instruments for a target PTK with direct role match first
     * and base Guru/Guru Mata Pelajaran fallback (e.g. Perangkat Mengajar for Waka/Guru BK).
     */
    function perfGetManualInstrumenForPtk(array $allManualInstRaw, $ptkOrJenis, bool $requirePositiveBobot = true): array {
        $ptk = is_array($ptkOrJenis)
            ? $ptkOrJenis
            : ['jenis_ptk' => (string)$ptkOrJenis, 'jabatan' => '', 'mata_pelajaran' => ''];
        $flags = getPtkRoleFlags($ptk);
        $ptk_jenis = $flags['ptk_jenis'];
        $is_staff = $flags['is_staff'];
        $is_waka = $flags['is_waka'];
        $is_bk = perfIsBkRole($ptk_jenis, $ptk['jabatan'] ?? '', $ptk['mata_pelajaran'] ?? '');

        $directTargets = [$ptk_jenis];
        if ($is_bk && !in_array('Guru BK', $directTargets, true)) {
            $directTargets[] = 'Guru BK';
        }
        if ($is_waka && !in_array('Wakil Kepala Sekolah', $directTargets, true)) {
            $directTargets[] = 'Wakil Kepala Sekolah';
        }

        $matched = [];
        $matchedCats = [];
        foreach ($allManualInstRaw as $inst) {
            if ($requirePositiveBobot && isset($inst['bobot']) && (float)$inst['bobot'] <= 0) {
                continue;
            }
            $targetsStr = trim(!empty($inst['target_dinilai']) ? (string)$inst['target_dinilai'] : 'Semua');
            $hit = perfInCsv('Semua', $targetsStr);
            if (!$hit) {
                foreach ($directTargets as $dt) {
                    if (perfInCsv($dt, $targetsStr)) {
                        $hit = true;
                        break;
                    }
                }
            }
            if ($hit) {
                $clean_kat = perfNormalizeManualKategori((string)($inst['kategori'] ?? ''));
                $inst['_clean_kat'] = $clean_kat;
                $matched[(int)$inst['id']] = $inst;
                $matchedCats[$clean_kat] = true;
            }
        }

        $isKepsek = (!$is_waka && (stripos($ptk_jenis, 'kepala sekolah') !== false || stripos($ptk_jenis, 'kepsek') !== false));
        if (!$is_staff && !$isKepsek) {
            foreach (['Guru Mata Pelajaran', 'Guru'] as $fbRole) {
                $addedCats = [];
                foreach ($allManualInstRaw as $inst) {
                    $id = (int)$inst['id'];
                    if (isset($matched[$id])) continue;
                    if ($requirePositiveBobot && isset($inst['bobot']) && (float)$inst['bobot'] <= 0) {
                        continue;
                    }
                    $clean_kat = perfNormalizeManualKategori((string)($inst['kategori'] ?? ''));
                    if (isset($matchedCats[$clean_kat])) {
                        continue;
                    }
                    $targetsStr = trim(!empty($inst['target_dinilai']) ? (string)$inst['target_dinilai'] : 'Semua');
                    if (perfInCsv($fbRole, $targetsStr)) {
                        $inst['_clean_kat'] = $clean_kat;
                        $matched[$id] = $inst;
                        $addedCats[$clean_kat] = true;
                    }
                }
                foreach ($addedCats as $ck => $_) {
                    $matchedCats[$ck] = true;
                }
            }
        }

        return array_values($matched);
    }
}

if (!function_exists('calculateManualGroups')) {
    /**
     * Group, deduplicate (legacy vs active instrument batches), and score manual items.
     */
    function calculateManualGroups($allManualInstRaw, $manualData, $ptkOrJenis, $is_staff) {
        // Use positive-bobot rows if any exist per category, otherwise fall back cleanly to all matched rows
        // (since UI-created manual questions omit bobot and rely on Guideline $bobot_map weights).
        $resolvedInst = perfGetManualInstrumenForPtk($allManualInstRaw, $ptkOrJenis, false);
        $hasPositiveByCat = [];
        foreach ($resolvedInst as $inst) {
            if (isset($inst['bobot']) && (float)$inst['bobot'] > 0) {
                $ck = $inst['_clean_kat'] ?? perfNormalizeManualKategori((string)($inst['kategori'] ?? ''));
                $hasPositiveByCat[$ck] = true;
            }
        }
        $batches = [];
        foreach ($resolvedInst as $inst) {
            $clean_kat = $inst['_clean_kat'] ?? perfNormalizeManualKategori((string)($inst['kategori'] ?? ''));
            $hasSavedVal = is_array($manualData) && array_key_exists($inst['id'], $manualData);
            if (!empty($hasPositiveByCat[$clean_kat]) && isset($inst['bobot']) && (float)$inst['bobot'] <= 0 && !$hasSavedVal) {
                continue;
            }

            $urutan = isset($inst['urutan']) ? (int)$inst['urutan'] : 0;
            if (!isset($batches[$clean_kat][$urutan])) {
                $batches[$clean_kat][$urutan] = [
                    'achieved_score' => 0.0,
                    'max_score' => 0.0,
                    'entered_sum' => 0.0,
                    'entered_count' => 0,
                    'item_count' => 0,
                    'has_angka' => false,
                    'has_yatidak' => false,
                    'has_exceeded_skor_ya' => false,
                    'max_id' => 0,
                    'urutan' => $urutan,
                ];
            }

            $score = $hasSavedVal ? (float)$manualData[$inst['id']] : 0.0;
            $skor_ya = (float)($inst['skor_ya'] > 0 ? $inst['skor_ya'] : 100);
            $tipeJawaban = strtolower(trim((string)($inst['tipe_jawaban'] ?? 'angka')));

            $batches[$clean_kat][$urutan]['achieved_score'] += $score;
            $batches[$clean_kat][$urutan]['max_score'] += $skor_ya;
            $batches[$clean_kat][$urutan]['item_count']++;
            if ($hasSavedVal && $score > 0) {
                $batches[$clean_kat][$urutan]['entered_sum'] += $score;
                $batches[$clean_kat][$urutan]['entered_count']++;
            }
            if ($tipeJawaban === 'ya_tidak') {
                $batches[$clean_kat][$urutan]['has_yatidak'] = true;
            } else {
                $batches[$clean_kat][$urutan]['has_angka'] = true;
            }
            if ($hasSavedVal && $score > $skor_ya) {
                $batches[$clean_kat][$urutan]['has_exceeded_skor_ya'] = true;
            }
            if ((int)$inst['id'] > $batches[$clean_kat][$urutan]['max_id']) {
                $batches[$clean_kat][$urutan]['max_id'] = (int)$inst['id'];
            }
        }

        $has_perangkat = isset($batches['Perangkat Mengajar']);
        $bobot_map = [
            'Perangkat Mengajar' => 10,
            'Kehadiran' => 20,
            'Keikutsertaan dalam rapat/kedinasan' => ($is_staff && !$has_perangkat) ? 20 : 10,
            'Partisipasi kegiatan sekolah' => 30,
        ];

        $grouped_manual = [];
        foreach ($batches as $clean_kat => $urutanGroups) {
            // Pick the active batch (prefer filled non-zero scores, tie-break by newest id / urutan 0)
            usort($urutanGroups, function ($a, $b) {
                $aHas = $a['achieved_score'] > 0 ? 1 : 0;
                $bHas = $b['achieved_score'] > 0 ? 1 : 0;
                if ($aHas !== $bHas) return $bHas - $aHas;
                if ($a['achieved_score'] != $b['achieved_score']) return ($b['achieved_score'] > $a['achieved_score']) ? 1 : -1;
                return $b['max_id'] - $a['max_id'];
            });
            $chosen = $urutanGroups[0];
            $total_bobot = $bobot_map[$clean_kat] ?? 10;

            // Untuk soal angka (mis. Perangkat Mengajar skala 0-100) atau jika nilai melampaui skor_ya,
            // hitung rerata dari nilai yang masuk (bukan dijumlahkan terhadap skor_ya).
            // Untuk soal murni Ya/Tidak, gunakan rasio achieved_score / max_score * 100.
            $useEnteredAverage = (
                ($chosen['has_angka'] && !$chosen['has_yatidak'])
                || $chosen['has_exceeded_skor_ya']
                || ($clean_kat === 'Perangkat Mengajar' && $chosen['has_angka'])
            );

            if ($useEnteredAverage) {
                $avg_score = $chosen['entered_count'] > 0
                    ? ($chosen['entered_sum'] / $chosen['entered_count'])
                    : 0.0;
            } else {
                $avg_score = $chosen['max_score'] > 0
                    ? ($chosen['achieved_score'] / $chosen['max_score']) * 100
                    : 0.0;
            }
            $avg_score = min(100.0, max(0.0, $avg_score));
            $group_nilai = round($avg_score * ($total_bobot / 100), 0);

            $grouped_manual[$clean_kat] = [
                'total_bobot' => $total_bobot,
                'achieved_score' => $chosen['achieved_score'],
                'max_score' => $chosen['max_score'],
                'avg_score' => $avg_score,
                'group_nilai' => $group_nilai,
                'items' => [],
            ];
        }

        $stdOrderManual = $has_perangkat ? [
            'Perangkat Mengajar',
            'Kehadiran',
            'Keikutsertaan dalam rapat/kedinasan',
            'Partisipasi kegiatan sekolah',
        ] : [
            'Kehadiran',
            'Keikutsertaan dalam rapat/kedinasan',
            'Partisipasi kegiatan sekolah',
        ];

        $ordered_manual = [];
        foreach ($stdOrderManual as $stdKey) {
            if (isset($grouped_manual[$stdKey])) {
                $ordered_manual[$stdKey] = $grouped_manual[$stdKey];
            }
        }
        foreach ($grouped_manual as $k => $v) {
            if (!isset($ordered_manual[$k])) {
                $ordered_manual[$k] = $v;
            }
        }

        return $ordered_manual;
    }
}

if (!function_exists('perfSplitCsv')) {
    function perfSplitCsv($csv): array {
        $clean = str_replace(["\xc2\xa0", "\xC2\xA0"], ' ', (string)$csv);
        $parts = explode(',', $clean);
        $out = [];
        foreach ($parts as $p) {
            $t = trim($p);
            if ($t !== '') $out[] = $t;
        }
        return $out;
    }
}

if (!function_exists('perfInCsv')) {
    function perfInCsv(string $needle, $csv): bool {
        $n = strtolower(trim(str_replace(["\xc2\xa0", "\xC2\xA0"], ' ', $needle)));
        if ($n === '') return false;
        foreach (perfSplitCsv($csv) as $item) {
            if (strtolower($item) === $n) return true;
        }
        return false;
    }
}

if (!function_exists('perfLoadPeriodInstrumen')) {
    function perfLoadPeriodInstrumen($db, int $periode_id): array {
        $stmt = $db->prepare("
            SELECT id AS instrumen_id, kategori, target_jabatan, target_dinilai, pertanyaan, urutan
            FROM perf_instrumen
            WHERE periode_id = ? AND is_manual = 0
            ORDER BY urutan ASC, id ASC
        ");
        $stmt->execute([$periode_id]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}

if (!function_exists('perfGetInstrumenForTarget')) {
    /**
     * Resolve non-manual instruments for a target PTK & rater mode ('kepsek', 'self', 'peer', 'siswa').
     * Automatically inherits missing main Guru/Staff competencies (e.g. Kepala Sekolah menilai
     * Wakil Kepala Sekolah sebagai Guru: Pedagogik, Kepribadian, Sosial, Profesional) without duplicates.
     */
    function perfGetInstrumenForTarget($db, int $periode_id, string $rater_mode, $target_ptk, string $rater_tupoksi = '', ?array $allInstrumen = null): array {
        if ($allInstrumen === null) {
            $allInstrumen = perfLoadPeriodInstrumen($db, $periode_id);
        }
        if (empty($allInstrumen)) return [];

        if (!is_array($target_ptk)) {
            $target_ptk = ['jenis_ptk' => (string)$target_ptk, 'jabatan' => ''];
        }
        $flags = getPtkRoleFlags($target_ptk);
        $ptk_jenis = $flags['ptk_jenis'];
        $is_staff = $flags['is_staff'];
        $is_waka = $flags['is_waka'];
        $is_ka_tu = $flags['is_ka_tu'];
        $is_ka_perpus = $flags['is_ka_perpus'];
        $is_ka_lab = $flags['is_ka_lab'];
        $allowed_tambahan = $flags['allowed_tambahan'];

        $rater_tupoksi = trim($rater_tupoksi);
        $isGuruRater = (stripos($rater_tupoksi, 'guru') !== false || stripos($rater_tupoksi, 'wali kelas') !== false || stripos($rater_tupoksi, 'wakil') !== false || stripos($rater_tupoksi, 'waka') !== false);

        $matchesRoleAndTarget = function (array $row, array $targetRoles, array $extraRaterRoles = []) use ($rater_mode, $rater_tupoksi, $isGuruRater): bool {
            $tJab = $row['target_jabatan'] ?? '';
            $tDin = $row['target_dinilai'] ?? '';

            $targetHit = perfInCsv('Semua', $tDin);
            if (!$targetHit) {
                foreach ($targetRoles as $tr) {
                    if (perfInCsv($tr, $tDin)) {
                        $targetHit = true;
                        break;
                    }
                }
            }

            if ($rater_mode === 'kepsek') {
                $raterHit = perfInCsv('Kepala Sekolah', $tJab) || perfInCsv('Kepsek', $tJab) || perfInCsv('Plt. Kepala Sekolah', $tJab);
                return $raterHit && $targetHit;
            }

            if ($rater_mode === 'siswa') {
                $raterHit = perfInCsv('Siswa', $tJab) || perfInCsv('Murid', $tJab);
                return $raterHit && $targetHit;
            }

            $raterCandidates = array_filter(array_unique(array_merge(
                [$rater_tupoksi],
                $isGuruRater ? ['Guru'] : [],
                $extraRaterRoles
            )));

            $raterDirectHit = false;
            foreach ($raterCandidates as $rc) {
                if (perfInCsv($rc, $tJab)) {
                    $raterDirectHit = true;
                    break;
                }
            }

            if ($rater_mode === 'self') {
                if ($raterDirectHit && (perfInCsv('Diri Sendiri', $tDin) || $targetHit)) return true;
                if (perfInCsv('Diri Sendiri', $tJab) && (perfInCsv('Diri Sendiri', $tDin) || $targetHit)) return true;
                return false;
            }

            if ($rater_mode === 'peer') {
                if ($raterDirectHit && (perfInCsv('Teman Sejawat', $tDin) || $targetHit)) return true;
                if (perfInCsv('Teman Sejawat', $tJab) && (perfInCsv('Teman Sejawat', $tDin) || $targetHit)) return true;
                return false;
            }

            return false;
        };

        // 1. Direct target roles
        $directTargets = [$ptk_jenis];
        $isBkTarget = perfIsBkRole($ptk_jenis, $target_ptk['jabatan'] ?? '', $target_ptk['mata_pelajaran'] ?? '');
        if ($isBkTarget && !in_array('Guru BK', $directTargets, true)) $directTargets[] = 'Guru BK';
        if ($is_waka && !in_array('Wakil Kepala Sekolah', $directTargets, true)) $directTargets[] = 'Wakil Kepala Sekolah';
        if ($is_ka_tu && !in_array('Kepala TU', $directTargets, true)) $directTargets[] = 'Kepala TU';
        if ($is_ka_perpus && !in_array('Kepala Perpus', $directTargets, true)) $directTargets[] = 'Kepala Perpus';
        if ($is_ka_lab && !in_array('Kepala Lab', $directTargets, true)) $directTargets[] = 'Kepala Lab';

        $matched = [];
        foreach ($allInstrumen as $row) {
            $normKat = normalizeAngketKategori($row['kategori'] ?? '', $is_staff);
            $isTambahanKat = in_array($normKat, $allowed_tambahan, true);
            if ($isTambahanKat && $rater_mode !== 'kepsek') {
                continue;
            }
            if ($matchesRoleAndTarget($row, $directTargets)) {
                $row['norm_kategori'] = $normKat;
                $row['is_tambahan'] = $isTambahanKat;
                $matched[(int)$row['instrumen_id']] = $row;
            }
        }

        // 2. Base-role inheritance: Wakil Kepala Sekolah, Kepala TU, Kepala Perpus, Kepala Lab,
        // serta varian alias Guru/Staf (mis. 'guru', 'tu', 'it', 'pustakawan') mewarisi instrumen
        // kompetensi pokok ("Sebagai Guru" / "Sebagai Staf") apabila belum diset langsung
        $rawJenisLower = strtolower(trim($ptk_jenis));
        $isNonTeachingSupport = (
            strpos($rawJenisLower, 'kebersihan') !== false ||
            strpos($rawJenisLower, 'keamanan') !== false ||
            strpos($rawJenisLower, 'satpam') !== false ||
            strpos($rawJenisLower, 'kepala sekolah') !== false ||
            strpos($rawJenisLower, 'kepsek') !== false
        );
        $needsBaseInheritance = ($is_waka || $is_ka_tu || $is_ka_perpus || $is_ka_lab || !$isNonTeachingSupport);
        if ($needsBaseInheritance) {
            $reqMainKats = $is_staff
                ? ['Kepribadian', 'Sosial', 'Teknis']
                : ['Pedagogik', 'Kepribadian', 'Sosial', 'Profesional'];

            $presentMainKats = [];
            foreach ($matched as $m) {
                if (!$m['is_tambahan'] && in_array($m['norm_kategori'], $reqMainKats, true)) {
                    $presentMainKats[$m['norm_kategori']] = true;
                }
            }

            $missingMainKats = [];
            foreach ($reqMainKats as $rk) {
                if (empty($presentMainKats[$rk])) $missingMainKats[] = $rk;
            }

            if (!empty($missingMainKats)) {
                $fallbackTargets = [];
                if (!$is_staff) {
                    if ($isBkTarget) {
                        $fallbackTargets = ['Guru BK', 'Guru Mata Pelajaran', 'Guru'];
                    } else {
                        // Wakil Kepala Sekolah & Guru lainnya mewarisi instrumen Guru Mata Pelajaran / Guru
                        $fallbackTargets = ['Guru Mata Pelajaran', 'Guru'];
                    }
                } elseif ($flags['group_role'] === 'Tenaga Administrasi') {
                    $fallbackTargets = ['Tenaga Administrasi', 'TU', 'Tata Usaha'];
                } elseif ($flags['group_role'] === 'Pustakawan') {
                    $fallbackTargets = ['Pustakawan'];
                } elseif ($flags['group_role'] === 'IT-Support') {
                    $fallbackTargets = ['IT-Support'];
                }

                if (!empty($fallbackTargets)) {
                    // Populate one fallback role at a time so we don't mix Guru BK + Guru Mapel if Guru Mapel already has it
                    foreach ($fallbackTargets as $fbRole) {
                        $stillMissing = [];
                        foreach ($reqMainKats as $rk) {
                            if (empty($presentMainKats[$rk])) $stillMissing[] = $rk;
                        }
                        if (empty($stillMissing)) break;

                        $addedCatsInPass = [];
                        foreach ($allInstrumen as $row) {
                            $id = (int)$row['instrumen_id'];
                            if (isset($matched[$id])) continue;

                            $normKat = normalizeAngketKategori($row['kategori'] ?? '', $is_staff);
                            if (in_array($normKat, $allowed_tambahan, true)) continue;
                            if (!in_array($normKat, $stillMissing, true)) continue;

                            if ($matchesRoleAndTarget($row, [$fbRole], [$fbRole])) {
                                $row['norm_kategori'] = $normKat;
                                $row['is_tambahan'] = false;
                                $matched[$id] = $row;
                                $addedCatsInPass[$normKat] = true;
                            }
                        }
                        foreach ($addedCatsInPass as $ck => $_) {
                            $presentMainKats[$ck] = true;
                        }
                    }
                }
            }
        }

        // 3. Order cleanly: Main competencies in standard Guideline order first, Tugas Tambahan second
        $mainOrder = $is_staff
            ? ['Kepribadian' => 1, 'Sosial' => 2, 'Teknis' => 3]
            : ['Pedagogik' => 1, 'Kepribadian' => 2, 'Sosial' => 3, 'Profesional' => 4];
        $tambahanOrder = ['Manajerial' => 101, 'Kepemimpinan' => 102, 'Teknis' => 103, 'Kewirausahaan' => 104];

        $result = array_values($matched);
        usort($result, function ($a, $b) use ($mainOrder, $tambahanOrder) {
            $aTam = !empty($a['is_tambahan']) ? 1 : 0;
            $bTam = !empty($b['is_tambahan']) ? 1 : 0;
            if ($aTam !== $bTam) return $aTam - $bTam;

            $aRank = $aTam ? ($tambahanOrder[$a['norm_kategori']] ?? 199) : ($mainOrder[$a['norm_kategori']] ?? 99);
            $bRank = $bTam ? ($tambahanOrder[$b['norm_kategori']] ?? 199) : ($mainOrder[$b['norm_kategori']] ?? 99);
            if ($aRank !== $bRank) return $aRank - $bRank;

            $aUrut = (int)($a['urutan'] ?? 0);
            $bUrut = (int)($b['urutan'] ?? 0);
            if ($aUrut !== $bUrut) return $aUrut - $bUrut;

            return ((int)$a['instrumen_id']) - ((int)$b['instrumen_id']);
        });

        return $result;
    }
}

if (!function_exists('perfIsBkRole')) {
    function perfIsBkRole($jenisPtk, $jabatan = '', $mataPelajaran = ''): bool {
        $combined = strtolower(trim((string)$jenisPtk . ' ' . (string)$jabatan . ' ' . (string)$mataPelajaran));
        if ($combined === '') return false;
        return (
            preg_match('/\b(bk|bp)\b/i', $combined) === 1 ||
            strpos($combined, 'bimbingan') !== false ||
            strpos($combined, 'konseling') !== false ||
            strpos($combined, 'konselor') !== false
        );
    }
}

if (!function_exists('perfIsSiswaOpenStaffRole')) {
    /**
     * Returns true when PTK role is TU / Administrasi, IT-Support, Pustakawan, or Guru BK
     * (all students can evaluate these school-wide roles without class-schedule mapping).
     */
    function perfIsSiswaOpenStaffRole($jenisPtk, $jabatan = '', $mataPelajaran = ''): bool {
        $raw = strtolower(trim((string)$jenisPtk));
        if ($raw === '' || strpos($raw, 'kebersihan') !== false || strpos($raw, 'keamanan') !== false || strpos($raw, 'satpam') !== false) {
            return false;
        }
        if (perfIsBkRole($jenisPtk, $jabatan, $mataPelajaran)) {
            return true;
        }
        $group = normalizeTupoksiGroup($jenisPtk);
        return in_array($group, ['Tenaga Administrasi', 'IT-Support', 'Pustakawan'], true);
    }
}

if (!function_exists('perfIsSiswaOpenTarget')) {
    /**
     * Returns true when a PTK should be evaluated school-wide by all students:
     * all TU/IT/Pustakawan/Guru BK, plus Wakil Kepala Sekolah without class-schedule student mappings.
     */
    function perfIsSiswaOpenTarget(array $ptk, array $assignedPtkIdSet = []): bool {
        $jenis = (string)($ptk['jenis_ptk'] ?? '');
        $jab = (string)($ptk['jabatan'] ?? '');
        $mapel = (string)($ptk['mata_pelajaran'] ?? '');
        if (perfIsSiswaOpenStaffRole($jenis, $jab, $mapel)) {
            return true;
        }
        $flags = getPtkRoleFlags($ptk);
        $pid = (int)($ptk['id'] ?? 0);
        return !empty($flags['is_waka']) && ($pid <= 0 || empty($assignedPtkIdSet[$pid]));
    }
}

if (!function_exists('perfMapTupoksiToUserRole')) {
    function perfMapTupoksiToUserRole(string $jenisPtk, string $jabatan = ''): string {
        $t = strtolower(trim($jenisPtk));
        $j = strtolower(trim($jabatan));
        if (strpos($t, 'wakil') !== false || strpos($t, 'waka') !== false || strpos($j, 'wakil') !== false || strpos($j, 'waka') !== false) {
            return 'guru';
        }
        if (in_array($t, ['kepala sekolah', 'plt. kepala sekolah', 'plt kepala sekolah', 'kepsek'], true)) {
            return 'kepsek';
        }
        if (strpos($t, 'tu') !== false || strpos($t, 'tata') !== false || strpos($t, 'administrasi') !== false) {
            return 'tu';
        }
        if (strpos($t, 'it') !== false || strpos($t, 'teknologi') !== false) {
            return 'it';
        }
        if (strpos($t, 'pustaka') !== false || strpos($t, 'perpus') !== false) {
            return 'pustakawan';
        }
        return in_array($t, ['guru', 'tu', 'it', 'pustakawan', 'siswa'], true) ? $t : 'guru';
    }
}

if (!function_exists('perfNormalizePersonName')) {
    function perfNormalizePersonName($name): string {
        return strtolower(trim((string)preg_replace('/\s+/', ' ', (string)$name)));
    }
}

if (!function_exists('perfNormalizeAlnumName')) {
    function perfNormalizeAlnumName($name): string {
        return strtolower((string)preg_replace('/[^a-z0-9]/', '', (string)$name));
    }
}

if (!function_exists('perfEnsurePerfUserForPtk')) {
    function perfEnsurePerfUserForPtk($db, int $ptkId, string $niy, string $nama, string $jenisPtk, string $jabatan = '', array &$perfUserByUsername = []): void {
        $niy = trim($niy);
        if ($niy === '' || $ptkId <= 0) return;

        $uKey = strtolower($niy);
        $targetRole = perfMapTupoksiToUserRole($jenisPtk, $jabatan);

        if (isset($perfUserByUsername[$uKey])) {
            $pu = $perfUserByUsername[$uKey];
            $needUpd = ((int)$pu['perf_ptk_id'] !== $ptkId)
                || (trim((string)$pu['nama_lengkap']) !== trim($nama))
                || (trim((string)$pu['role']) !== $targetRole)
                || ((int)$pu['status'] !== 1);
            if ($needUpd) {
                $db->prepare("UPDATE perf_users SET perf_ptk_id = ?, nama_lengkap = ?, role = ?, status = 1 WHERE id = ?")
                   ->execute([$ptkId, $nama, $targetRole, (int)$pu['id']]);
                $perfUserByUsername[$uKey]['perf_ptk_id'] = $ptkId;
                $perfUserByUsername[$uKey]['nama_lengkap'] = $nama;
                $perfUserByUsername[$uKey]['role'] = $targetRole;
                $perfUserByUsername[$uKey]['status'] = 1;
            }
            return;
        }

        $hashedPw = password_hash($niy, PASSWORD_DEFAULT);
        $stmtInsPU = $db->prepare("INSERT IGNORE INTO perf_users (username, password, perf_ptk_id, nama_lengkap, role, status) VALUES (?, ?, ?, ?, ?, 1)");
        $stmtInsPU->execute([$niy, $hashedPw, $ptkId, $nama, $targetRole]);
        $perfUserByUsername[$uKey] = [
            'id' => (int)$db->lastInsertId(),
            'username' => $niy,
            'perf_ptk_id' => $ptkId,
            'nama_lengkap' => $nama,
            'role' => $targetRole,
            'status' => 1,
        ];
    }
}

if (!function_exists('perf_get_excluded_ptk_niys')) {
    function perf_get_excluded_ptk_niys(): array {
        if (!function_exists('get_setting')) return [];
        $raw = (string)get_setting('perf_excluded_ptk_niys', '[]');
        $arr = json_decode($raw, true);
        if (!is_array($arr)) return [];
        $out = [];
        foreach ($arr as $v) {
            $k = strtolower(trim((string)$v));
            if ($k !== '') $out[$k] = true;
        }
        return $out;
    }
}
if (!function_exists('perf_exclude_ptk_niy')) {
    function perf_exclude_ptk_niy($db, array $niys): void {
        $map = perf_get_excluded_ptk_niys();
        foreach ($niys as $n) {
            $k = strtolower(trim((string)$n));
            if ($k !== '') $map[$k] = true;
        }
        if (function_exists('upsert_setting')) {
            upsert_setting('perf_excluded_ptk_niys', json_encode(array_keys($map)), 'text', 'Daftar NIY PTK yang dihapus dari E-Performance agar tidak disinkronkan ulang otomatis');
        }
    }
}
if (!function_exists('perf_unexclude_ptk_niy')) {
    function perf_unexclude_ptk_niy($db, string $niy): void {
        $k = strtolower(trim($niy));
        if ($k === '') return;
        $map = perf_get_excluded_ptk_niys();
        if (!isset($map[$k])) return;
        unset($map[$k]);
        if (function_exists('upsert_setting')) {
            upsert_setting('perf_excluded_ptk_niys', json_encode(array_keys($map)), 'text', 'Daftar NIY PTK yang dihapus dari E-Performance agar tidak disinkronkan ulang otomatis');
        }
    }
}

if (!function_exists('perfSyncPtkFromPortalMaster')) {
    /**
     * Automatically keep perf_ptk and perf_users synchronized with portal Data Guru (users)
     * and active system-generated schedule teachers (sch_jadwal -> sch_guru).
     * Only performs DB writes when actual differences exist (idempotent & zero-write in steady state).
     */
    function perfSyncPtkFromPortalMaster($db, bool $force = false): array {
        static $syncedOnce = false;
        if ($syncedOnce && !$force) {
            return ['inserted' => 0, 'updated' => 0, 'deactivated' => 0];
        }
        $syncedOnce = true;

        $stats = ['inserted' => 0, 'updated' => 0, 'deactivated' => 0];

        try {
            $allPtk = $db->query("SELECT id, niy, nama, tmt, tempat_lahir, tgl_lahir, jabatan, mata_pelajaran, jenis_ptk, status FROM perf_ptk ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return $stats;
        }

        $ptkByNiy = [];
        $ptkByName = [];
        foreach ($allPtk as $p) {
            $niyKey = strtolower(trim((string)($p['niy'] ?? '')));
            if ($niyKey !== '' && !isset($ptkByNiy[$niyKey])) {
                $ptkByNiy[$niyKey] = $p;
            }
            $nameKey = perfNormalizePersonName($p['nama'] ?? '');
            if ($nameKey !== '' && !isset($ptkByName[$nameKey])) {
                $ptkByName[$nameKey] = $p;
            }
        }

        $perfUserByUsername = [];
        try {
            $stmtPU = $db->query("SELECT id, username, perf_ptk_id, nama_lengkap, role, status FROM perf_users");
            while ($pu = $stmtPU->fetch(PDO::FETCH_ASSOC)) {
                $uk = strtolower(trim((string)($pu['username'] ?? '')));
                if ($uk !== '' && !isset($perfUserByUsername[$uk])) {
                    $perfUserByUsername[$uk] = $pu;
                }
            }
        } catch (Exception $e) {
            // ignore
        }

        // Gather teachers currently teaching in sch_jadwal
        $scheduledSgRows = [];
        $scheduledKeys = [];
        try {
            $scheduledSgRows = $db->query("
                SELECT sg.id, sg.kode_guru, sg.singkatan, sg.nama_guru,
                       GROUP_CONCAT(DISTINCT sm.nama_mapel ORDER BY sm.nama_mapel SEPARATOR ', ') AS mapel_list
                FROM sch_jadwal sj
                JOIN sch_distribusi sd ON sj.distribusi_id = sd.id
                JOIN sch_guru sg ON sd.guru_id = sg.id
                LEFT JOIN users u ON (
                    LOWER(TRIM(u.username)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(sg.kode_guru)) COLLATE utf8mb4_unicode_ci
                    OR (u.kode_guru IS NOT NULL AND u.kode_guru <> '' AND LOWER(TRIM(u.kode_guru)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(sg.kode_guru)) COLLATE utf8mb4_unicode_ci)
                )
                LEFT JOIN sch_mapel sm ON sd.mapel_id = sm.id
                WHERE (u.id IS NULL OR u.status = 1)
                GROUP BY sg.id, sg.kode_guru, sg.singkatan, sg.nama_guru
            ")->fetchAll(PDO::FETCH_ASSOC);
            foreach ($scheduledSgRows as $sg) {
                foreach ([$sg['kode_guru'] ?? '', $sg['singkatan'] ?? ''] as $kVal) {
                    $k = strtolower(trim((string)$kVal));
                    if ($k !== '') $scheduledKeys[$k] = true;
                }
                $nk = perfNormalizePersonName($sg['nama_guru'] ?? '');
                if ($nk !== '') $scheduledKeys[$nk] = true;
            }
        } catch (Exception $e) {
            $scheduledSgRows = [];
        }

        // 1. Sync from portal users (role = 'guru')
        try {
            $portalUsers = $db->query("
                SELECT id, username, kode_guru, nama_lengkap, tupoksi, jabatan, mapel, tmt, tempat_lahir, tgl_lahir, status
                FROM users
                WHERE role = 'guru'
                ORDER BY id ASC
            ")->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            $portalUsers = [];
        }

        $portalByKode = [];
        $activePortalNiy = [];
        $excludedNiys = perf_get_excluded_ptk_niys();
        foreach ($portalUsers as $u) {
            $uStatus = (int)($u['status'] ?? 0);
            $niy = trim((string)($u['username'] ?? ''));
            $nama = trim((string)($u['nama_lengkap'] ?? ''));
            if ($niy === '' || $nama === '') continue;

            $niyKey = strtolower($niy);
            // Respect explicit manual deletion from E-Performance PTK list
            if (isset($excludedNiys[$niyKey])) {
                continue;
            }
            $kodeKey = strtolower(trim((string)($u['kode_guru'] ?? '')));
            $nameKey = perfNormalizePersonName($nama);
            if ($kodeKey !== '' && $uStatus === 1) {
                $portalByKode[$kodeKey] = $u;
            }

            $rawTupoksi = trim((string)($u['tupoksi'] ?? ''));
            $jenisPtk = ($rawTupoksi !== '' && $rawTupoksi !== '-') ? $rawTupoksi : 'Guru Mata Pelajaran';
            $jabatan = trim((string)($u['jabatan'] ?? ''));
            $mapel = trim((string)($u['mapel'] ?? ''));
            $tmt = !empty($u['tmt']) ? $u['tmt'] : null;
            $tempatLahir = trim((string)($u['tempat_lahir'] ?? ''));
            $tglLahir = !empty($u['tgl_lahir']) ? $u['tgl_lahir'] : null;

            $isScheduledUser = isset($scheduledKeys[$niyKey]) || ($kodeKey !== '' && isset($scheduledKeys[$kodeKey])) || isset($scheduledKeys[$nameKey]);
            $isSecurityOrCleaner = (
                stripos($jenisPtk, 'keamanan') !== false ||
                stripos($jenisPtk, 'satpam') !== false ||
                stripos($jenisPtk, 'kebersihan') !== false
            );

            $existing = $ptkByNiy[$niyKey] ?? ($ptkByName[$nameKey] ?? null);

            if ($uStatus !== 1) {
                // Selalu nonaktifkan perf_ptk bila guru dinonaktifkan di Portal Admin
                if ($existing && (int)$existing['status'] === 1) {
                    $db->prepare("UPDATE perf_ptk SET status = 0 WHERE id = ?")->execute([(int)$existing['id']]);
                    $db->prepare("DELETE FROM perf_siswa_guru WHERE perf_ptk_id = ?")->execute([(int)$existing['id']]);
                    $stats['deactivated']++;
                }
                continue;
            }

            $activePortalNiy[$niyKey] = true;

            if (!$existing) {
                if ($isSecurityOrCleaner && !$isScheduledUser) {
                    continue;
                }
                try {
                    $stmtIns = $db->prepare("
                        INSERT INTO perf_ptk (niy, nama, tmt, tempat_lahir, tgl_lahir, jabatan, mata_pelajaran, jenis_ptk, status)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
                    ");
                    $stmtIns->execute([
                        $niy,
                        $nama,
                        $tmt,
                        $tempatLahir,
                        $tglLahir,
                        $jabatan,
                        $mapel !== '' ? $mapel : null,
                        $jenisPtk
                    ]);
                    $newId = (int)$db->lastInsertId();
                    $newRow = [
                        'id' => $newId, 'niy' => $niy, 'nama' => $nama, 'tmt' => $tmt,
                        'tempat_lahir' => $tempatLahir, 'tgl_lahir' => $tglLahir, 'jabatan' => $jabatan,
                        'mata_pelajaran' => $mapel !== '' ? $mapel : null, 'jenis_ptk' => $jenisPtk, 'status' => 1
                    ];
                    $ptkByNiy[$niyKey] = $newRow;
                    $ptkByName[$nameKey] = $newRow;
                    perfEnsurePerfUserForPtk($db, $newId, $niy, $nama, $jenisPtk, $jabatan, $perfUserByUsername);
                    $stats['inserted']++;
                } catch (Exception $e) {
                    // ignore duplicate collisions
                }
            } else {
                $pid = (int)$existing['id'];
                $targetNiy = $niy;
                if (strtolower(trim((string)$existing['niy'])) !== $niyKey && isset($ptkByNiy[$niyKey])) {
                    $targetNiy = $existing['niy'];
                }
                $newMapel = $mapel !== '' ? $mapel : $existing['mata_pelajaran'];
                $newTmt = $tmt ?: $existing['tmt'];
                $newTempat = $tempatLahir !== '' ? $tempatLahir : (string)($existing['tempat_lahir'] ?? '');
                $newTgl = $tglLahir ?: $existing['tgl_lahir'];
                $newJabatan = $jabatan !== '' ? $jabatan : (string)($existing['jabatan'] ?? '');

                $needsUpdate = (trim((string)$existing['niy']) !== trim((string)$targetNiy))
                    || (trim((string)$existing['nama']) !== $nama)
                    || (trim((string)$existing['jenis_ptk']) !== $jenisPtk)
                    || (trim((string)($existing['jabatan'] ?? '')) !== $newJabatan)
                    || (trim((string)($existing['mata_pelajaran'] ?? '')) !== trim((string)($newMapel ?? '')))
                    || ((int)$existing['status'] !== 1);

                if ($needsUpdate) {
                    try {
                        $db->prepare("
                            UPDATE perf_ptk
                            SET niy = ?, nama = ?, tmt = ?, tempat_lahir = ?, tgl_lahir = ?, jabatan = ?, mata_pelajaran = ?, jenis_ptk = ?, status = 1
                            WHERE id = ?
                        ")->execute([$targetNiy, $nama, $newTmt, $newTempat, $newTgl, $newJabatan, $newMapel, $jenisPtk, $pid]);
                        $existing['niy'] = $targetNiy;
                        $existing['nama'] = $nama;
                        $existing['jenis_ptk'] = $jenisPtk;
                        $existing['jabatan'] = $newJabatan;
                        $existing['mata_pelajaran'] = $newMapel;
                        $existing['status'] = 1;
                        $ptkByNiy[strtolower(trim($targetNiy))] = $existing;
                        $ptkByName[perfNormalizePersonName($nama)] = $existing;
                        $stats['updated']++;
                    } catch (Exception $e) {
                        // ignore collision
                    }
                }
                perfEnsurePerfUserForPtk($db, $pid, $targetNiy, $nama, $jenisPtk, $newJabatan, $perfUserByUsername);
            }
        }

        // 2. Ensure every teacher currently scheduled in sch_jadwal exists & is active in perf_ptk
        foreach ($scheduledSgRows as $sg) {
            $kode = trim((string)($sg['kode_guru'] ?? ''));
            $singkatan = trim((string)($sg['singkatan'] ?? ''));
            $namaGuru = trim((string)($sg['nama_guru'] ?? ''));
            $mapelList = trim((string)($sg['mapel_list'] ?? ''));
            if ($namaGuru === '' && $kode === '' && $singkatan === '') continue;

            $kLow = strtolower($kode);
            $sLow = strtolower($singkatan);
            $nLow = perfNormalizePersonName($namaGuru);

            $matched = $ptkByNiy[$kLow]
                ?? ($sLow !== '' ? ($ptkByNiy[$sLow] ?? null) : null)
                ?? ($sLow !== '' && isset($portalByKode[$sLow]) ? ($ptkByNiy[strtolower(trim($portalByKode[$sLow]['username']))] ?? null) : null)
                ?? ($kLow !== '' && isset($portalByKode[$kLow]) ? ($ptkByNiy[strtolower(trim($portalByKode[$kLow]['username']))] ?? null) : null)
                ?? ($nLow !== '' ? ($ptkByName[$nLow] ?? null) : null);

            if (!$matched) {
                $newNiy = $kode !== '' ? $kode : $singkatan;
                if ($newNiy === '') $newNiy = 'SG_' . (int)$sg['id'];
                try {
                    $db->prepare("
                        INSERT INTO perf_ptk (niy, nama, mata_pelajaran, jenis_ptk, status)
                        VALUES (?, ?, ?, 'Guru Mata Pelajaran', 1)
                    ")->execute([$newNiy, $namaGuru ?: $newNiy, $mapelList !== '' ? $mapelList : null]);
                    $newId = (int)$db->lastInsertId();
                    $newRow = [
                        'id' => $newId, 'niy' => $newNiy, 'nama' => $namaGuru ?: $newNiy,
                        'mata_pelajaran' => $mapelList !== '' ? $mapelList : null,
                        'jenis_ptk' => 'Guru Mata Pelajaran', 'jabatan' => '', 'status' => 1
                    ];
                    $ptkByNiy[strtolower($newNiy)] = $newRow;
                    if ($nLow !== '') $ptkByName[$nLow] = $newRow;
                    perfEnsurePerfUserForPtk($db, $newId, $newNiy, $namaGuru ?: $newNiy, 'Guru Mata Pelajaran', '', $perfUserByUsername);
                    $stats['inserted']++;
                } catch (Exception $e) {
                    // ignore duplicate collisions
                }
            } else {
                $pid = (int)$matched['id'];
                $updFields = false;
                $newStatus = 1;
                $newMapel = trim((string)($matched['mata_pelajaran'] ?? ''));
                if ($newMapel === '' && $mapelList !== '') {
                    $newMapel = $mapelList;
                    $updFields = true;
                }
                if ((int)$matched['status'] !== 1) {
                    $updFields = true;
                }
                if ($updFields) {
                    $db->prepare("UPDATE perf_ptk SET status = ?, mata_pelajaran = ? WHERE id = ?")
                       ->execute([$newStatus, $newMapel !== '' ? $newMapel : null, $pid]);
                    $stats['updated']++;
                }
                perfEnsurePerfUserForPtk($db, $pid, $matched['niy'], $matched['nama'], $matched['jenis_ptk'] ?? 'Guru Mata Pelajaran', $matched['jabatan'] ?? '', $perfUserByUsername);
            }
        }

        return $stats;
    }
}

if (!function_exists('perfGetActiveAcademicYearId')) {
    function perfGetActiveAcademicYearId($db): int {
        try {
            $ayId = (int)$db->query("SELECT id FROM academic_years WHERE is_active = 1 ORDER BY id DESC LIMIT 1")->fetchColumn();
            if ($ayId > 0) return $ayId;
            return (int)$db->query("SELECT COALESCE(MAX(academic_year_id), 0) FROM students")->fetchColumn();
        } catch (Exception $e) {
            return 0;
        }
    }
}

if (!function_exists('perfSyncActiveSiswaFromPortal')) {
    /**
     * Keep perf_siswa and perf_users (role='siswa') synchronized with active portal students
     * in the current active academic year so newly promoted/added students match sch_jadwal classes.
     */
    function perfSyncActiveSiswaFromPortal($db, bool $force = false): array {
        static $syncedOnce = false;
        if ($syncedOnce && !$force) {
            return ['inserted' => 0, 'updated' => 0];
        }
        $syncedOnce = true;

        $stats = ['inserted' => 0, 'updated' => 0];
        $ayId = perfGetActiveAcademicYearId($db);
        if ($ayId <= 0) return $stats;

        try {
            $stmtSt = $db->prepare("
                SELECT nis, nama, kelas, tanggal_lahir
                FROM students
                WHERE academic_year_id = ? AND status = 1
                  AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')
                  AND TRIM(kelas) != ''
            ");
            $stmtSt->execute([$ayId]);
            $portalStudents = $stmtSt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return $stats;
        }
        if (empty($portalStudents)) return $stats;

        $existingByNis = [];
        $stmtPs = $db->query("SELECT id, username, nama_siswa, kelas, perf_user_id, status FROM perf_siswa");
        while ($r = $stmtPs->fetch(PDO::FETCH_ASSOC)) {
            $k = strtolower(trim((string)($r['username'] ?? '')));
            if ($k !== '' && !isset($existingByNis[$k])) $existingByNis[$k] = $r;
        }

        $puByUsername = [];
        $stmtPu = $db->query("SELECT id, username, nama_lengkap, status FROM perf_users WHERE role = 'siswa'");
        while ($r = $stmtPu->fetch(PDO::FETCH_ASSOC)) {
            $k = strtolower(trim((string)($r['username'] ?? '')));
            if ($k !== '' && !isset($puByUsername[$k])) $puByUsername[$k] = $r;
        }

        $activeNisSet = [];
        foreach ($portalStudents as $s) {
            $nis = trim((string)($s['nis'] ?? ''));
            $nama = trim((string)($s['nama'] ?? ''));
            $kelas = trim((string)($s['kelas'] ?? ''));
            if ($nis === '' || $nama === '' || $kelas === '') continue;

            $nKey = strtolower($nis);
            $activeNisSet[$nKey] = true;
            $rawPw = !empty($s['tanggal_lahir']) ? date('dmY', strtotime($s['tanggal_lahir'])) : $nis;

            if (isset($existingByNis[$nKey])) {
                $ex = $existingByNis[$nKey];
                $sid = (int)$ex['id'];
                $uid = (int)($ex['perf_user_id'] ?? 0);

                if ($uid <= 0 && isset($puByUsername[$nKey])) {
                    $uid = (int)$puByUsername[$nKey]['id'];
                }
                if ($uid <= 0) {
                    $db->prepare("INSERT IGNORE INTO perf_users (username, password, nama_lengkap, role, status) VALUES (?, ?, ?, 'siswa', 1)")
                       ->execute([$nis, password_hash($rawPw, PASSWORD_DEFAULT), $nama]);
                    $uid = (int)$db->lastInsertId();
                    if ($uid <= 0) {
                        $stmtLookup = $db->prepare("SELECT id FROM perf_users WHERE username = ? LIMIT 1");
                        $stmtLookup->execute([$nis]);
                        $uid = (int)$stmtLookup->fetchColumn();
                    }
                } elseif (isset($puByUsername[$nKey]) && (trim((string)$puByUsername[$nKey]['nama_lengkap']) !== $nama || (int)$puByUsername[$nKey]['status'] !== 1)) {
                    $db->prepare("UPDATE perf_users SET nama_lengkap = ?, status = 1 WHERE id = ?")->execute([$nama, $uid]);
                }

                $needUpd = (trim((string)$ex['nama_siswa']) !== $nama)
                    || (trim((string)$ex['kelas']) !== $kelas)
                    || ((int)$ex['status'] !== 1)
                    || ((int)$ex['perf_user_id'] !== $uid);
                if ($needUpd) {
                    $db->prepare("UPDATE perf_siswa SET nama_siswa = ?, kelas = ?, status = 1, perf_user_id = ? WHERE id = ?")
                       ->execute([$nama, $kelas, $uid ?: null, $sid]);
                    $stats['updated']++;
                }
            } else {
                $uid = isset($puByUsername[$nKey]) ? (int)$puByUsername[$nKey]['id'] : 0;
                if ($uid <= 0) {
                    $db->prepare("INSERT IGNORE INTO perf_users (username, password, nama_lengkap, role, status) VALUES (?, ?, ?, 'siswa', 1)")
                       ->execute([$nis, password_hash($rawPw, PASSWORD_DEFAULT), $nama]);
                    $uid = (int)$db->lastInsertId();
                }
                $db->prepare("INSERT INTO perf_siswa (nama_siswa, kelas, username, password_plain, perf_user_id, status) VALUES (?, ?, ?, ?, ?, 1)")
                   ->execute([$nama, $kelas, $nis, $rawPw, $uid ?: null]);
                $stats['inserted']++;
            }
        }

        // Nonaktifkan perf_siswa & perf_users yang tidak lagi aktif pada tahun ajaran berjalan di Portal Admin
        if (!empty($activeNisSet)) {
            $stmtDeactPs = $db->prepare("UPDATE perf_siswa SET status = 0 WHERE id = ?");
            $stmtDeactPu = $db->prepare("UPDATE perf_users SET status = 0 WHERE id = ? AND role = 'siswa'");
            foreach ($existingByNis as $k => $ex) {
                if (!isset($activeNisSet[$k]) && (int)$ex['status'] === 1) {
                    $stmtDeactPs->execute([(int)$ex['id']]);
                    if (!empty($ex['perf_user_id'])) {
                        $stmtDeactPu->execute([(int)$ex['perf_user_id']]);
                    }
                    $stats['deactivated'] = ($stats['deactivated'] ?? 0) + 1;
                }
            }
        }

        return $stats;
    }
}

if (!function_exists('perfBuildPtkResolverLookups')) {
    /**
     * Build in-memory lookup maps for active perf_ptk and portal users
     * to reliably match sch_guru records without collation mismatches.
     */
    function perfBuildPtkResolverLookups($db): array {
        $ptkByNiy = [];
        $ptkByName = [];
        $alnumCounts = [];
        $alnumFirstId = [];
        $ptkById = [];
        $stmtP = $db->query("SELECT id, niy, nama FROM perf_ptk WHERE status = 1");
        while ($p = $stmtP->fetch(PDO::FETCH_ASSOC)) {
            $pid = (int)$p['id'];
            $ptkById[$pid] = $p;
            $niyKey = strtolower(trim((string)($p['niy'] ?? '')));
            if ($niyKey !== '' && !isset($ptkByNiy[$niyKey])) {
                $ptkByNiy[$niyKey] = $pid;
            }
            $nameKey = perfNormalizePersonName($p['nama'] ?? '');
            if ($nameKey !== '' && !isset($ptkByName[$nameKey])) {
                $ptkByName[$nameKey] = $pid;
            }
            $alnumKey = perfNormalizeAlnumName($p['nama'] ?? '');
            if ($alnumKey !== '') {
                $alnumCounts[$alnumKey] = ($alnumCounts[$alnumKey] ?? 0) + 1;
                if (!isset($alnumFirstId[$alnumKey])) $alnumFirstId[$alnumKey] = $pid;
            }
        }
        $ptkByAlnum = [];
        foreach ($alnumCounts as $k => $cnt) {
            if ($cnt === 1) $ptkByAlnum[$k] = $alnumFirstId[$k];
        }

        $userByKode = [];
        $userByUsername = [];
        try {
            $stmtU = $db->query("SELECT username, kode_guru, nama_lengkap FROM users WHERE status = 1");
            while ($u = $stmtU->fetch(PDO::FETCH_ASSOC)) {
                $uKey = strtolower(trim((string)($u['username'] ?? '')));
                $kKey = strtolower(trim((string)($u['kode_guru'] ?? '')));
                if ($uKey !== '' && !isset($userByUsername[$uKey])) {
                    $userByUsername[$uKey] = $u;
                }
                if ($kKey !== '' && !isset($userByKode[$kKey])) {
                    $userByKode[$kKey] = $u;
                }
            }
        } catch (Exception $e) {
            // users table may not be available in isolated setups
        }

        return [
            'ptk_by_id' => $ptkById,
            'ptk_by_niy' => $ptkByNiy,
            'ptk_by_name' => $ptkByName,
            'ptk_by_alnum' => $ptkByAlnum,
            'user_by_kode' => $userByKode,
            'user_by_username' => $userByUsername,
        ];
    }
}

if (!function_exists('perfResolveJadwalPtkId')) {
    /**
     * Resolve a sch_guru row (kode_guru, singkatan, nama_guru) to active perf_ptk.id.
     */
    function perfResolveJadwalPtkId(array $sgRow, array $lookups): ?int {
        $ptkByNiy = $lookups['ptk_by_niy'] ?? [];
        $ptkByName = $lookups['ptk_by_name'] ?? [];
        $ptkByAlnum = $lookups['ptk_by_alnum'] ?? [];
        $userByKode = $lookups['user_by_kode'] ?? [];
        $userByUsername = $lookups['user_by_username'] ?? [];

        $kode = strtolower(trim((string)($sgRow['kode_guru'] ?? '')));
        $singkatan = strtolower(trim((string)($sgRow['singkatan'] ?? '')));
        $namaRaw = (string)($sgRow['nama_guru'] ?? '');
        $nama = perfNormalizePersonName($namaRaw);
        $alnum = perfNormalizeAlnumName($namaRaw);

        if ($kode !== '' && isset($ptkByNiy[$kode])) {
            return (int)$ptkByNiy[$kode];
        }
        if ($singkatan !== '' && isset($ptkByNiy[$singkatan])) {
            return (int)$ptkByNiy[$singkatan];
        }

        // Bridge via portal users table across both kode_guru and singkatan without array-key collision
        $userCandidates = [];
        if ($singkatan !== '' && isset($userByKode[$singkatan])) $userCandidates[] = $userByKode[$singkatan];
        if ($kode !== '' && isset($userByUsername[$kode])) $userCandidates[] = $userByUsername[$kode];
        if ($kode !== '' && isset($userByKode[$kode])) $userCandidates[] = $userByKode[$kode];
        if ($singkatan !== '' && isset($userByUsername[$singkatan])) $userCandidates[] = $userByUsername[$singkatan];

        foreach ($userCandidates as $u) {
            $uNiy = strtolower(trim((string)($u['username'] ?? '')));
            $uName = perfNormalizePersonName($u['nama_lengkap'] ?? '');
            $uAlnum = perfNormalizeAlnumName($u['nama_lengkap'] ?? '');
            if ($uNiy !== '' && isset($ptkByNiy[$uNiy])) {
                return (int)$ptkByNiy[$uNiy];
            }
            if ($uName !== '' && isset($ptkByName[$uName])) {
                return (int)$ptkByName[$uName];
            }
            if ($uAlnum !== '' && isset($ptkByAlnum[$uAlnum])) {
                return (int)$ptkByAlnum[$uAlnum];
            }
        }

        if ($nama !== '' && isset($ptkByName[$nama])) {
            return (int)$ptkByName[$nama];
        }
        if ($alnum !== '' && isset($ptkByAlnum[$alnum])) {
            return (int)$ptkByAlnum[$alnum];
        }
        return null;
    }
}

if (!function_exists('perfResolveSiswaKelas')) {
    function perfResolveSiswaKelas($db, int $siswaId, string $siswaKelas = ''): string {
        $kelas = trim($siswaKelas);
        if ($siswaId <= 0) {
            return $kelas;
        }
        $stmtK = $db->prepare("SELECT kelas, username FROM perf_siswa WHERE id = ? LIMIT 1");
        $stmtK->execute([$siswaId]);
        $row = $stmtK->fetch(PDO::FETCH_ASSOC);
        if (!$row) return $kelas;

        if ($kelas === '') {
            $kelas = trim((string)($row['kelas'] ?? ''));
        }
        if (!empty($row['username'])) {
            try {
                $activeYear = get_active_academic_year();
                $activeYearId = (int)($activeYear['id'] ?? 0);
                $sqlSt = "
                    SELECT st.kelas
                    FROM students st
                    WHERE st.nis = ? AND st.status = 1 AND TRIM(st.kelas) != ''
                      AND (st.status_siswa = 'Aktif' OR st.status_siswa IS NULL OR st.status_siswa = '')
                ";
                $paramsSt = [$row['username']];
                if ($activeYearId > 0) {
                    $sqlSt .= " AND st.academic_year_id = ?";
                    $paramsSt[] = $activeYearId;
                }
                $sqlSt .= " ORDER BY st.academic_year_id DESC, st.id DESC LIMIT 1";
                $stmtSt = $db->prepare($sqlSt);
                $stmtSt->execute($paramsSt);
                $portalKelas = trim((string)$stmtSt->fetchColumn());
                if ($portalKelas !== '' && $portalKelas !== trim((string)($row['kelas'] ?? ''))) {
                    $db->prepare("UPDATE perf_siswa SET kelas = ? WHERE id = ?")->execute([$portalKelas, $siswaId]);
                    return $portalKelas;
                } elseif ($portalKelas !== '') {
                    return $portalKelas;
                }
            } catch (Exception $e) {
                // ignore if portal students table unavailable
            }
        }
        return $kelas;
    }
}

if (!function_exists('perf_sync_ptk_siswa_from_jadwal')) {
    /**
     * Re-map all active students in classes taught by $ptkId in sch_jadwal
     * into perf_siswa_guru for active/draft evaluation periods (safe on PTK re-creation).
     */
    function perf_sync_ptk_siswa_from_jadwal($db, int $ptkId, ?int $periodeId = null): int {
        if ($ptkId <= 0) return 0;

        $lookups = perfBuildPtkResolverLookups($db);
        if (!isset($lookups['ptk_by_id'][$ptkId])) {
            return 0;
        }

        try {
            $sqlJ = "
                SELECT DISTINCT TRIM(sk.nama_kelas) AS nama_kelas, sg.kode_guru, sg.singkatan, sg.nama_guru
                FROM sch_jadwal sj
                JOIN sch_distribusi sd ON sj.distribusi_id = sd.id
                JOIN sch_kelas sk ON sj.kelas_id = sk.id
                JOIN sch_guru sg ON sd.guru_id = sg.id
                WHERE sk.nama_kelas != ''
            ";
            $stmtJ = $db->query($sqlJ);
            $matchedClasses = [];
            while ($row = $stmtJ->fetch(PDO::FETCH_ASSOC)) {
                if (perfResolveJadwalPtkId($row, $lookups) === $ptkId) {
                    $cls = trim((string)$row['nama_kelas']);
                    if ($cls !== '') {
                        $matchedClasses[$cls] = true;
                    }
                }
            }
        } catch (Exception $e) {
            return 0;
        }

        if (empty($matchedClasses)) {
            return 0;
        }

        $periodIds = [];
        if ($periodeId !== null && $periodeId > 0) {
            $stmtChk = $db->prepare("SELECT id FROM perf_periode WHERE id = ? AND status != 'selesai' LIMIT 1");
            $stmtChk->execute([$periodeId]);
            if ($stmtChk->fetchColumn()) {
                $periodIds[] = $periodeId;
            }
        } else {
            $stmtPer = $db->query("SELECT id FROM perf_periode WHERE status IN ('aktif', 'draft')");
            $periodIds = array_map('intval', $stmtPer->fetchAll(PDO::FETCH_COLUMN));
        }
        if (empty($periodIds)) {
            return 0;
        }

        $classList = array_keys($matchedClasses);
        $ph = implode(',', array_fill(0, count($classList), '?'));
        $stmtSiswa = $db->prepare("SELECT id FROM perf_siswa WHERE status = 1 AND TRIM(kelas) IN ($ph)");
        $stmtSiswa->execute($classList);
        $siswaIds = array_map('intval', $stmtSiswa->fetchAll(PDO::FETCH_COLUMN));
        if (empty($siswaIds)) {
            return 0;
        }

        $inserted = 0;
        $stmtIns = $db->prepare("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES (?, ?, ?)");
        foreach ($periodIds as $pid) {
            foreach ($siswaIds as $sid) {
                $stmtIns->execute([$pid, $sid, $ptkId]);
                $inserted += $stmtIns->rowCount();
            }
        }
        return $inserted;
    }
}

if (!function_exists('perfCollectScheduledPtksByClass')) {
    /**
     * Collect active perf_ptk IDs mapped by normalized class name from sch_jadwal,
     * plus the set of all PTK IDs participating in sch_jadwal.
     */
    function perfCollectScheduledPtksByClass($db): array {
        $lookups = perfBuildPtkResolverLookups($db);
        if (empty($lookups['ptk_by_id'])) {
            return ['ptks_by_class' => [], 'all_scheduled_ids' => []];
        }

        $ptksByClass = [];
        $allScheduledIds = [];
        try {
            $stmtJ = $db->query("
                SELECT DISTINCT TRIM(sk.nama_kelas) AS nama_kelas, sg.kode_guru, sg.singkatan, sg.nama_guru
                FROM sch_jadwal sj
                JOIN sch_distribusi sd ON sj.distribusi_id = sd.id
                JOIN sch_kelas sk ON sj.kelas_id = sk.id
                JOIN sch_guru sg ON sd.guru_id = sg.id
                WHERE sk.nama_kelas != ''
            ");
            while ($row = $stmtJ->fetch(PDO::FETCH_ASSOC)) {
                $resolvedId = perfResolveJadwalPtkId($row, $lookups);
                $cls = strtolower(trim((string)$row['nama_kelas']));
                if ($resolvedId && $cls !== '') {
                    $ptksByClass[$cls][$resolvedId] = true;
                    $allScheduledIds[$resolvedId] = true;
                }
            }
        } catch (Exception $e) {
            return ['ptks_by_class' => [], 'all_scheduled_ids' => []];
        }

        return [
            'ptks_by_class' => $ptksByClass,
            'all_scheduled_ids' => $allScheduledIds,
        ];
    }
}

if (!function_exists('perf_reconcile_all_jadwal_siswa')) {
    /**
     * Synchronize Data Guru + active Students + sch_jadwal into perf_siswa_guru
     * for one period or all active/draft periods, pruning stale unanswered schedule links.
     */
    function perf_reconcile_all_jadwal_siswa($db, ?int $periodeId = null, bool $pruneStaleJadwal = true, bool $forceMasterSync = false): int {
        perfSyncPtkFromPortalMaster($db, $forceMasterSync);
        perfSyncActiveSiswaFromPortal($db, $forceMasterSync);

        $periodIds = [];
        if ($periodeId !== null && $periodeId > 0) {
            try {
                $stmtChk = $db->prepare("SELECT id FROM perf_periode WHERE id = ? AND status != 'selesai' LIMIT 1");
                $stmtChk->execute([$periodeId]);
                if ($stmtChk->fetchColumn()) {
                    $periodIds[] = $periodeId;
                }
            } catch (Exception $e) {
                return 0;
            }
        } else {
            try {
                $periodIds = array_map('intval', $db->query("SELECT id FROM perf_periode WHERE status IN ('aktif', 'draft')")->fetchAll(PDO::FETCH_COLUMN));
            } catch (Exception $e) {
                return 0;
            }
        }
        if (empty($periodIds)) return 0;

        $schedMap = perfCollectScheduledPtksByClass($db);
        $ptksByClass = $schedMap['ptks_by_class'];
        $allScheduledIds = $schedMap['all_scheduled_ids'];
        if (empty($ptksByClass)) return 0;

        $stmtS = $db->query("SELECT id, perf_user_id, TRIM(kelas) AS kelas FROM perf_siswa WHERE status = 1 AND kelas != ''");
        $students = $stmtS->fetchAll(PDO::FETCH_ASSOC);
        if (empty($students)) return 0;

        $studentById = [];
        foreach ($students as $s) {
            $studentById[(int)$s['id']] = $s;
        }

        $totalChanges = 0;
        foreach ($periodIds as $pid) {
            $existing = [];
            $existingRowIds = [];
            $stmtEx = $db->prepare("SELECT id, perf_siswa_id, perf_ptk_id FROM perf_siswa_guru WHERE periode_id = ?");
            $stmtEx->execute([$pid]);
            while ($ex = $stmtEx->fetch(PDO::FETCH_ASSOC)) {
                $sid = (int)$ex['perf_siswa_id'];
                $gid = (int)$ex['perf_ptk_id'];
                $existing[$sid][$gid] = true;
                $existingRowIds[$sid . '_' . $gid] = (int)$ex['id'];
            }

            $missingValues = [];
            foreach ($students as $s) {
                $sid = (int)$s['id'];
                $clsKey = strtolower(trim((string)$s['kelas']));
                if (empty($ptksByClass[$clsKey])) continue;
                foreach (array_keys($ptksByClass[$clsKey]) as $gid) {
                    if (empty($existing[$sid][$gid])) {
                        $missingValues[] = "($pid, $sid, $gid)";
                    }
                }
            }

            if (!empty($missingValues)) {
                foreach (array_chunk($missingValues, 500) as $chunk) {
                    $totalChanges += (int)$db->exec("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES " . implode(',', $chunk));
                }
            }

            if ($pruneStaleJadwal && !empty($allScheduledIds)) {
                $answeredPairs = [];
                $stmtAns = $db->prepare("SELECT DISTINCT penilai_id, dinilai_ptk_id FROM perf_penilaian WHERE periode_id = ?");
                $stmtAns->execute([$pid]);
                while ($ar = $stmtAns->fetch(PDO::FETCH_ASSOC)) {
                    $answeredPairs[(int)$ar['penilai_id'] . '_' . (int)$ar['dinilai_ptk_id']] = true;
                }

                $staleIds = [];
                foreach ($existing as $sid => $gidMap) {
                    if (!isset($studentById[$sid])) continue;
                    $clsKey = strtolower(trim((string)$studentById[$sid]['kelas']));
                    if (empty($ptksByClass[$clsKey])) continue;
                    $puId = (int)($studentById[$sid]['perf_user_id'] ?? 0);

                    foreach (array_keys($gidMap) as $gid) {
                        // Prune only scheduled teachers who no longer teach this student's current class and have 0 answers
                        if (isset($allScheduledIds[$gid]) && empty($ptksByClass[$clsKey][$gid])) {
                            if ($puId <= 0 || empty($answeredPairs[$puId . '_' . $gid])) {
                                $rowId = $existingRowIds[$sid . '_' . $gid] ?? 0;
                                if ($rowId > 0) $staleIds[] = $rowId;
                            }
                        }
                    }
                }

                if (!empty($staleIds)) {
                    foreach (array_chunk($staleIds, 500) as $chunk) {
                        $inDel = implode(',', $chunk);
                        $totalChanges += (int)$db->exec("DELETE FROM perf_siswa_guru WHERE id IN ($inDel)");
                    }
                }
            }
        }

        return $totalChanges;
    }
}

if (!function_exists('perfSyncAllDownstreamFromPortalMaster')) {
    /**
     * Triggered after Data Guru (users) or Schedule Guru/Jadwal (sch_guru/sch_jadwal) changes:
     * syncs sch_guru labels from portal Data Guru, syncs perf_ptk/perf_users/perf_siswa,
     * and reconciles perf_siswa_guru across active/draft periods.
     */
    function perfSyncAllDownstreamFromPortalMaster($db): int {
        try {
            $stmtSyncSg = $db->query("
                SELECT sg.id, u.nama_lengkap, u.kode_guru AS u_singkatan, sg.singkatan AS sg_singkatan, sg.nama_guru AS sg_nama
                FROM sch_guru sg
                JOIN users u ON sg.kode_guru COLLATE utf8mb4_unicode_ci = u.username COLLATE utf8mb4_unicode_ci
                WHERE u.role = 'guru' AND u.status = 1
            ");
            $stmtUpdSg = $db->prepare("UPDATE sch_guru SET nama_guru = ?, singkatan = ? WHERE id = ?");
            while ($r = $stmtSyncSg->fetch(PDO::FETCH_ASSOC)) {
                $targetNama = trim((string)$r['nama_lengkap']);
                $targetSingk = trim((string)$r['u_singkatan']) !== '' ? trim((string)$r['u_singkatan']) : trim((string)$r['sg_singkatan']);
                if ($targetNama !== '' && ($targetNama !== trim((string)$r['sg_nama']) || $targetSingk !== trim((string)$r['sg_singkatan']))) {
                    $stmtUpdSg->execute([$targetNama, $targetSingk, (int)$r['id']]);
                }
            }
        } catch (Exception $e) {
            // ignore if sch_guru unavailable
        }

        return perf_reconcile_all_jadwal_siswa($db, null, true, true);
    }
}

if (!function_exists('perfGetSiswaTargets')) {
    /**
     * Resolve all active PTK targets that a student should evaluate in a period:
     * assigned class teachers (perf_siswa_guru always synced from Data Guru + sch_jadwal) + all active TU, IT-Support, Pustakawan, and Guru BK.
     */
    function perfGetSiswaTargets($db, int $siswaId, int $periodeId, string $siswaKelas = ''): array {
        $byId = [];

        // Keep perf_ptk up-to-date from portal Data Guru (users) and sch_jadwal
        perfSyncPtkFromPortalMaster($db, false);

        if ($siswaId > 0) {
            $siswaKelas = perfResolveSiswaKelas($db, $siswaId, $siswaKelas);

            $stmt = $db->prepare("
                SELECT p.id, p.nama, p.jenis_ptk, p.jabatan, p.mata_pelajaran
                FROM perf_ptk p
                WHERE p.status = 1
                  AND p.id IN (SELECT perf_ptk_id FROM perf_siswa_guru WHERE perf_siswa_id = ? AND periode_id = ?)
                ORDER BY p.jenis_ptk, p.nama ASC
            ");
            $stmt->execute([$siswaId, $periodeId]);
            $assignedPtks = $stmt->fetchAll(PDO::FETCH_ASSOC);

            if ($siswaKelas !== '') {
                $schedMap = perfCollectScheduledPtksByClass($db);
                $clsKey = strtolower(trim($siswaKelas));
                $classScheduledMap = $schedMap['ptks_by_class'][$clsKey] ?? [];
                $allScheduledIds = $schedMap['all_scheduled_ids'] ?? [];

                if (!empty($classScheduledMap)) {
                    $existingIds = [];
                    foreach ($assignedPtks as $ap) {
                        $existingIds[(int)$ap['id']] = true;
                    }

                    $changed = false;
                    $missingIds = array_diff(array_keys($classScheduledMap), array_keys($existingIds));
                    if (!empty($missingIds)) {
                        $stmtIns = $db->prepare("INSERT IGNORE INTO perf_siswa_guru (periode_id, perf_siswa_id, perf_ptk_id) VALUES (?, ?, ?)");
                        foreach ($missingIds as $gid) {
                            $stmtIns->execute([$periodeId, $siswaId, (int)$gid]);
                        }
                        $changed = true;
                    }

                    // Prune stale unanswered scheduled teachers (e.g., after schedule regeneration or student class change)
                    $staleScheduledIds = [];
                    foreach (array_keys($existingIds) as $gid) {
                        if (isset($allScheduledIds[$gid]) && empty($classScheduledMap[$gid])) {
                            $staleScheduledIds[] = (int)$gid;
                        }
                    }
                    if (!empty($staleScheduledIds)) {
                        $stmtPU = $db->prepare("SELECT perf_user_id FROM perf_siswa WHERE id = ? LIMIT 1");
                        $stmtPU->execute([$siswaId]);
                        $puId = (int)$stmtPU->fetchColumn();

                        $answeredSet = [];
                        if ($puId > 0) {
                            $ph = implode(',', array_fill(0, count($staleScheduledIds), '?'));
                            $stmtAns = $db->prepare("SELECT DISTINCT dinilai_ptk_id FROM perf_penilaian WHERE periode_id = ? AND penilai_id = ? AND dinilai_ptk_id IN ($ph)");
                            $stmtAns->execute(array_merge([$periodeId, $puId], $staleScheduledIds));
                            foreach ($stmtAns->fetchAll(PDO::FETCH_COLUMN) as $aid) {
                                $answeredSet[(int)$aid] = true;
                            }
                        }

                        $delIds = array_values(array_filter($staleScheduledIds, fn($gid) => empty($answeredSet[$gid])));
                        if (!empty($delIds)) {
                            $phDel = implode(',', array_fill(0, count($delIds), '?'));
                            $db->prepare("DELETE FROM perf_siswa_guru WHERE periode_id = ? AND perf_siswa_id = ? AND perf_ptk_id IN ($phDel)")
                               ->execute(array_merge([$periodeId, $siswaId], $delIds));
                            $changed = true;
                        }
                    }

                    if ($changed) {
                        $stmt->execute([$siswaId, $periodeId]);
                        $assignedPtks = $stmt->fetchAll(PDO::FETCH_ASSOC);
                    }
                }
            }

            foreach ($assignedPtks as $p) {
                $pid = (int)$p['id'];
                if (perfIsBkRole($p['jenis_ptk'] ?? '', $p['jabatan'] ?? '', $p['mata_pelajaran'] ?? '')) {
                    $p['target_type'] = 'Guru BK';
                } elseif (perfIsSiswaOpenStaffRole($p['jenis_ptk'] ?? '', $p['jabatan'] ?? '', $p['mata_pelajaran'] ?? '')) {
                    $p['target_type'] = 'Staf / Layanan';
                } else {
                    $p['target_type'] = 'Guru/Staf';
                }
                $byId[$pid] = $p;
            }
        }

        // Open rule: ALL students evaluate active TU, IT-Support, Pustakawan, Guru BK, and unscheduled Wakil Kepala Sekolah
        $assignedPtkIdSet = [];
        try {
            $stmtAssignedPtks = $db->prepare("SELECT DISTINCT perf_ptk_id FROM perf_siswa_guru WHERE periode_id = ?");
            $stmtAssignedPtks->execute([$periodeId]);
            foreach ($stmtAssignedPtks->fetchAll(PDO::FETCH_COLUMN) as $apid) {
                $assignedPtkIdSet[(int)$apid] = true;
            }
        } catch (Exception $e) {}

        $stmtAll = $db->query("SELECT id, nama, jenis_ptk, jabatan, mata_pelajaran FROM perf_ptk WHERE status = 1 ORDER BY jenis_ptk ASC, nama ASC");
        while ($row = $stmtAll->fetch(PDO::FETCH_ASSOC)) {
            if (!perfIsSiswaOpenTarget($row, $assignedPtkIdSet)) {
                continue;
            }
            $pid = (int)$row['id'];
            if (!isset($byId[$pid])) {
                if (perfIsBkRole($row['jenis_ptk'] ?? '', $row['jabatan'] ?? '', $row['mata_pelajaran'] ?? '')) {
                    $row['target_type'] = 'Guru BK';
                } elseif (perfIsSiswaOpenStaffRole($row['jenis_ptk'] ?? '', $row['jabatan'] ?? '', $row['mata_pelajaran'] ?? '')) {
                    $row['target_type'] = 'Staf / Layanan';
                } else {
                    $row['target_type'] = 'Wakil Kepala Sekolah';
                }
                $byId[$pid] = $row;
            }
        }

        return array_values($byId);
    }
}

if (!function_exists('calculateAngketScores')) {
    /**
     * Aggregate angket evaluations, separate main vs Tugas Tambahan, and convert to scale 100.
     */
    function calculateAngketScores($rawScores, $is_staff, $is_waka, $allowed_tambahan, $penilai_list) {
        $allKats = [];
        foreach ($rawScores as $r) {
            $k = normalizeAngketKategori($r['kategori'], $is_staff);
            if ($k && !in_array($k, $allKats, true)) {
                $allKats[] = $k;
            }
        }

        $kategori_list = [];
        $kategori_tambahan_list = [];
        foreach ($allKats as $k) {
            if (in_array($k, $allowed_tambahan, true)) {
                $kategori_tambahan_list[] = $k;
            } else {
                $kategori_list[] = $k;
            }
        }

        $stdOrder = $is_staff
            ? ['Kepribadian', 'Sosial', 'Teknis']
            : ['Pedagogik', 'Kepribadian', 'Sosial', 'Profesional'];
        $ordered_kats = $stdOrder;
        foreach ($kategori_list as $k) {
            if (!in_array($k, $ordered_kats, true)) {
                $ordered_kats[] = $k;
            }
        }
        $kategori_list = $ordered_kats;

        if ($is_waka) {
            $stdOrderWaka = ['Manajerial', 'Kepemimpinan', 'Teknis', 'Kewirausahaan'];
            $kategori_tambahan_list = array_values(array_intersect($stdOrderWaka, $kategori_tambahan_list));
        }

        $agg = [];
        $agg_tambahan = [];
        foreach ($rawScores as $row) {
            $ptype_raw = strtolower(trim((string)$row['penilai_type']));
            $rater_role = strtolower(trim((string)($row['rater_role'] ?? '')));
            $t_jab = trim((string)($row['target_jabatan'] ?? ''));

            $isWakaOrHeadStaffPtype = (
                strpos($ptype_raw, 'wakil') !== false ||
                strpos($ptype_raw, 'waka') !== false ||
                strpos($ptype_raw, 'kepala tu') !== false ||
                strpos($ptype_raw, 'ka. tu') !== false ||
                strpos($ptype_raw, 'kepala perpus') !== false ||
                strpos($ptype_raw, 'ka. perpus') !== false ||
                strpos($ptype_raw, 'kepala lab') !== false ||
                strpos($ptype_raw, 'ka. lab') !== false
            );

            if (strpos($ptype_raw, 'siswa') !== false || strpos($ptype_raw, 'murid') !== false || $rater_role === 'siswa') {
                $ptype = 'siswa';
            } elseif (
                !$isWakaOrHeadStaffPtype && (
                    $ptype_raw === 'kepala sekolah' ||
                    $ptype_raw === 'plt. kepala sekolah' ||
                    $ptype_raw === 'plt kepala sekolah' ||
                    strpos($ptype_raw, 'kepsek') !== false ||
                    strpos($ptype_raw, 'kepala sekolah') !== false ||
                    $rater_role === 'kepsek' ||
                    strcasecmp($t_jab, 'Kepala Sekolah') === 0
                )
            ) {
                $ptype = 'kepsek';
            } elseif ($row['rater_ptk_id'] != null && (int)$row['rater_ptk_id'] === (int)$row['dinilai_ptk_id']) {
                $ptype = 'sendiri';
            } else {
                $ptype = 'teman';
            }

            $k = normalizeAngketKategori($row['kategori'], $is_staff);
            if (in_array($k, $kategori_list, true)) {
                if (!isset($agg[$ptype][$k])) $agg[$ptype][$k] = ['sum' => 0.0, 'count' => 0];
                $agg[$ptype][$k]['sum'] += (float)$row['nilai'];
                $agg[$ptype][$k]['count']++;
            } elseif (in_array($k, $kategori_tambahan_list, true)) {
                if (!isset($agg_tambahan[$ptype][$k])) $agg_tambahan[$ptype][$k] = ['sum' => 0.0, 'count' => 0];
                $agg_tambahan[$ptype][$k]['sum'] += (float)$row['nilai'];
                $agg_tambahan[$ptype][$k]['count']++;
            }
        }

        $scores = [];
        $total_nilai_akhir = 0.0;
        foreach ($penilai_list as $key => $p) {
            $scores[$key] = ['total_avg' => 0.0, 'nilai' => 0.0, 'kategori' => []];
            $sum_kat = 0.0;
            $count_kat = 0;
            foreach ($kategori_list as $kat) {
                $val = 0.0;
                if (isset($agg[$key][$kat]) && $agg[$key][$kat]['count'] > 0) {
                    $val = $agg[$key][$kat]['sum'] / $agg[$key][$kat]['count'];
                }
                $scores[$key]['kategori'][$kat] = $val;
                if ($val > 0) {
                    $sum_kat += $val;
                    $count_kat++;
                }
            }
            $scores[$key]['total_avg'] = $count_kat > 0 ? ($sum_kat / $count_kat) : 0.0;
            $scores[$key]['nilai'] = $scores[$key]['total_avg'] * $p['bobot'];
            $total_nilai_akhir += round($scores[$key]['nilai'], 3);
        }

        $konversi = [];
        foreach ($kategori_list as $kat) {
            $sum_val = 0.0;
            $count_penilai = 0;
            foreach ($scores as $data) {
                if ($data['kategori'][$kat] > 0) {
                    $sum_val += $data['kategori'][$kat];
                    $count_penilai++;
                }
            }
            $max_skor = $count_penilai * 5;
            $konversi[$kat] = $max_skor > 0 ? ($sum_val / $max_skor) * 100 : 0.0;
        }

        $angket_score = count($konversi) > 0 ? (array_sum($konversi) / count($konversi)) : 0.0;
        $bobot_angket = 30;
        $rounded_nilai_angket = round($angket_score * ($bobot_angket / 100), 0);

        $tambahan_results = [];
        $tambahan_sum = 0.0;
        $tambahan_count = 0;
        foreach ($kategori_tambahan_list as $kat) {
            $score = 0.0;
            if (isset($agg_tambahan['kepsek'][$kat]) && $agg_tambahan['kepsek'][$kat]['count'] > 0) {
                $score = $agg_tambahan['kepsek'][$kat]['sum'] / $agg_tambahan['kepsek'][$kat]['count'];
            }
            $tambahan_results[] = [
                'kategori' => $kat,
                'score' => $score,
                'konversi' => ($score / 5) * 100,
            ];
            $tambahan_sum += $score;
            $tambahan_count++;
        }

        return [
            'kategori_list' => $kategori_list,
            'kategori_tambahan_list' => $kategori_tambahan_list,
            'scores' => $scores,
            'total_nilai_akhir' => $total_nilai_akhir,
            'konversi' => $konversi,
            'angket_score' => $angket_score,
            'bobot_angket' => $bobot_angket,
            'rounded_nilai_angket' => $rounded_nilai_angket,
            'has_tambahan' => count($kategori_tambahan_list) > 0,
            'tambahan_results' => $tambahan_results,
            'tambahan_sum' => $tambahan_sum,
            'tambahan_count' => $tambahan_count,
        ];
    }
}

if (!function_exists('formatPerfNumber')) {
    /**
     * Format numeric report values cleanly (omit .00 on whole integers; optionally trim trailing zeros).
     */
    function formatPerfNumber($val, int $decimals = 2, bool $trimTrailingZeros = false): string {
        $num = round((float)$val, $decimals);
        if (abs($num - round($num)) < (0.5 * pow(10, -$decimals))) {
            return number_format(round($num), 0, '.', '');
        }
        $formatted = number_format($num, $decimals, '.', '');
        if ($trimTrailingZeros) {
            $formatted = rtrim(rtrim($formatted, '0'), '.');
        }
        return $formatted;
    }
}

if (!function_exists('perfComputeEvaluatorProgressStats')) {
    /**
     * Compute exact (answered, total, percentage) for one evaluator in a period
     * using perfGetInstrumenForTarget() and distinct (dinilai_ptk_id, instrumen_id) answers.
     * Guarantees 0 <= answered <= total and 0 <= percentage <= 100.
     *
     * @param array<int, array{target_id:int, mode:string, jenis_ptk:string, jabatan?:string}> $targetSpecs
     * @param array<int, array<string, bool>> $ansSetByPenilai Map [penilai_user_id => ["targetId_instrumenId" => true]]
     */
    function perfComputeEvaluatorProgressStats(
        $db,
        int $periodeId,
        string $raterTupoksi,
        int $penilaiUserId,
        array $targetSpecs,
        array $ansSetByPenilai,
        array &$qIdCache,
        ?array $allPeriodInstrumen = null
    ): array {
        if ($allPeriodInstrumen === null) {
            $allPeriodInstrumen = perfLoadPeriodInstrumen($db, $periodeId);
        }

        $seenTargets = [];
        $totalExpected = 0;
        $answered = 0;
        $ansSet = $penilaiUserId > 0 ? ($ansSetByPenilai[$penilaiUserId] ?? []) : [];

        foreach ($targetSpecs as $spec) {
            $targetId = (int)($spec['target_id'] ?? 0);
            $mode = trim((string)($spec['mode'] ?? ''));
            if ($targetId <= 0 || $mode === '') {
                continue;
            }
            $dedupKey = $mode . '_' . $targetId;
            if (isset($seenTargets[$dedupKey])) {
                continue;
            }
            $seenTargets[$dedupKey] = true;

            $tJenis = trim((string)($spec['jenis_ptk'] ?? 'Guru')) ?: 'Guru';
            $tJab = trim((string)($spec['jabatan'] ?? ''));
            $cacheKey = $mode . '|' . strtolower($tJenis) . '|' . strtolower($tJab) . '|' . strtolower(trim($raterTupoksi));

            if (!isset($qIdCache[$cacheKey])) {
                $qs = perfGetInstrumenForTarget(
                    $db,
                    $periodeId,
                    $mode,
                    ['jenis_ptk' => $tJenis, 'jabatan' => $tJab],
                    $raterTupoksi,
                    $allPeriodInstrumen
                );
                $qIdCache[$cacheKey] = array_values(array_unique(array_map(fn($q) => (int)$q['instrumen_id'], $qs)));
            }

            $qIds = $qIdCache[$cacheKey];
            $totalExpected += count($qIds);

            if (!empty($ansSet)) {
                foreach ($qIds as $qId) {
                    if (isset($ansSet[$targetId . '_' . $qId])) {
                        $answered++;
                    }
                }
            }
        }

        if ($totalExpected <= 0) {
            return ['answered' => 0, 'total' => 0, 'percentage' => 0];
        }

        $answered = min($answered, $totalExpected);
        $pct = min(100, (int)round(($answered / $totalExpected) * 100));

        return [
            'answered' => $answered,
            'total' => $totalExpected,
            'percentage' => $pct,
        ];
    }
}

if (!function_exists('perf_get_active_open_periode')) {
    /**
     * Ambil periode E-Performance yang sedang berstatus 'aktif' dan sedang berada dalam rentang tanggal pengisian.
     */
    function perf_get_active_open_periode($db): ?array {
        try {
            $periode = $db->query("SELECT id, judul, tgl_mulai, tgl_selesai, status FROM perf_periode WHERE status = 'aktif' ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
            if (!$periode) {
                return null;
            }
            $today = date('Y-m-d');
            if (!empty($periode['tgl_mulai']) && $today < $periode['tgl_mulai']) {
                return null;
            }
            if (!empty($periode['tgl_selesai']) && $today > $periode['tgl_selesai']) {
                return null;
            }
            return $periode;
        } catch (Throwable $e) {
            return null;
        }
    }
}

if (!function_exists('perf_get_guru_pending_summary')) {
    /**
     * Hitung ringkasan target penilaian E-Performance yang belum diselesaikan oleh Guru/PTK pada periode aktif.
     */
    function perf_get_guru_pending_summary($db, array $guruUser, ?array $periode = null, ?array $allPeriodInstrumen = null): ?array {
        try {
            if ($periode === null) {
                $periode = perf_get_active_open_periode($db);
            }
            if (!$periode) {
                return null;
            }
            $periodeId = (int)$periode['id'];
            $username = trim((string)($guruUser['username'] ?? ''));
            $namaLengkap = trim((string)($guruUser['nama_lengkap'] ?? ''));
            $tupoksi = trim((string)($guruUser['tupoksi'] ?? ''));
            $jabatan = trim((string)($guruUser['jabatan'] ?? ''));

            // Resolve perf_ptk
            $ptk = null;
            if ($username !== '') {
                $stP = $db->prepare("SELECT id, nama, jenis_ptk, jabatan, mata_pelajaran FROM perf_ptk WHERE status = 1 AND LOWER(TRIM(niy)) = LOWER(?) LIMIT 1");
                $stP->execute([$username]);
                $ptk = $stP->fetch(PDO::FETCH_ASSOC) ?: null;
            }
            if (!$ptk && $namaLengkap !== '') {
                $stP2 = $db->prepare("SELECT id, nama, jenis_ptk, jabatan, mata_pelajaran FROM perf_ptk WHERE status = 1 AND LOWER(TRIM(nama)) = LOWER(?) LIMIT 1");
                $stP2->execute([$namaLengkap]);
                $ptk = $stP2->fetch(PDO::FETCH_ASSOC) ?: null;
            }
            if (!$ptk) {
                return null;
            }
            $ptkId = (int)$ptk['id'];
            $actualTupoksi = trim((string)($ptk['jenis_ptk'] ?? $tupoksi));
            $actualJabatan = trim((string)($ptk['jabatan'] ?? $jabatan));

            // Resolve perf_users.id
            $perfUserId = 0;
            $stPu = $db->prepare("SELECT id FROM perf_users WHERE perf_ptk_id = ? AND status = 1 LIMIT 1");
            $stPu->execute([$ptkId]);
            $perfUserId = (int)($stPu->fetchColumn() ?: 0);
            if ($perfUserId <= 0 && $username !== '') {
                $stPu2 = $db->prepare("SELECT id FROM perf_users WHERE LOWER(TRIM(username)) = LOWER(?) AND status = 1 LIMIT 1");
                $stPu2->execute([$username]);
                $perfUserId = (int)($stPu2->fetchColumn() ?: 0);
            }

            if ($allPeriodInstrumen === null) {
                $allPeriodInstrumen = perfLoadPeriodInstrumen($db, $periodeId);
            }

            // Cek jawaban yang sudah tersimpan oleh penilai ini
            $ansByTarget = [];
            if ($perfUserId > 0) {
                $stAns = $db->prepare("SELECT dinilai_ptk_id, instrumen_id FROM perf_penilaian WHERE periode_id = ? AND penilai_id = ?");
                $stAns->execute([$periodeId, $perfUserId]);
                while ($r = $stAns->fetch(PDO::FETCH_ASSOC)) {
                    $ansByTarget[(int)$r['dinilai_ptk_id']][(int)$r['instrumen_id']] = true;
                }
            }

            // Deteksi apakah penilai adalah Kepala Sekolah (bukan Waka)
            $combinedRole = strtolower($actualTupoksi . ' ' . $actualJabatan);
            $isKepsek = (strpos($combinedRole, 'kepala sekolah') !== false || strpos($combinedRole, 'kepsek') !== false)
                && strpos($combinedRole, 'wakil') === false
                && strpos($combinedRole, 'waka') === false;

            $totalTargets = 0;
            $completedTargets = 0;
            $pendingLabels = [];

            if ($isKepsek) {
                $stAll = $db->query("SELECT id, nama, jenis_ptk, jabatan, mata_pelajaran FROM perf_ptk WHERE status = 1 AND jenis_ptk != 'Kepala Sekolah'");
                $allPtks = $stAll->fetchAll(PDO::FETCH_ASSOC);
                foreach ($allPtks as $t) {
                    $qs = perfGetInstrumenForTarget(
                        $db,
                        $periodeId,
                        'kepsek',
                        ['jenis_ptk' => $t['jenis_ptk'], 'jabatan' => $t['jabatan'] ?? '', 'mata_pelajaran' => $t['mata_pelajaran'] ?? ''],
                        $actualTupoksi,
                        $allPeriodInstrumen
                    );
                    if (empty($qs)) continue;
                    $totalTargets++;
                    $tid = (int)$t['id'];
                    $done = 0;
                    foreach ($qs as $q) {
                        if (isset($ansByTarget[$tid][(int)$q['instrumen_id']])) $done++;
                    }
                    if ($done >= count($qs)) {
                        $completedTargets++;
                    }
                }
                if ($totalTargets > $completedTargets) {
                    $pendingLabels[] = 'Penilaian PTK (' . ($totalTargets - $completedTargets) . ' belum dinilai)';
                }
            } else {
                // 1) Penilaian Diri Sendiri
                $selfQs = perfGetInstrumenForTarget(
                    $db,
                    $periodeId,
                    'self',
                    ['jenis_ptk' => $ptk['jenis_ptk'], 'jabatan' => $ptk['jabatan'] ?? '', 'mata_pelajaran' => $ptk['mata_pelajaran'] ?? ''],
                    $actualTupoksi,
                    $allPeriodInstrumen
                );
                if (!empty($selfQs)) {
                    $totalTargets++;
                    $done = 0;
                    foreach ($selfQs as $q) {
                        if (isset($ansByTarget[$ptkId][(int)$q['instrumen_id']])) $done++;
                    }
                    if ($done >= count($selfQs)) {
                        $completedTargets++;
                    } else {
                        $pendingLabels[] = 'Penilaian Diri Sendiri';
                    }
                }

                // 2) Penilaian Teman Sejawat
                $stAss = $db->prepare("SELECT dinilai_ptk_id FROM perf_penugasan_sejawat WHERE periode_id = ? AND penilai_ptk_id = ? LIMIT 1");
                $stAss->execute([$periodeId, $ptkId]);
                $peerId = (int)($stAss->fetchColumn() ?: 0);

                if ($peerId > 0) {
                    $stPeer = $db->prepare("SELECT id, nama, jenis_ptk, jabatan, mata_pelajaran FROM perf_ptk WHERE id = ? AND status = 1 LIMIT 1");
                    $stPeer->execute([$peerId]);
                    $peer = $stPeer->fetch(PDO::FETCH_ASSOC);
                    if ($peer) {
                        $peerQs = perfGetInstrumenForTarget(
                            $db,
                            $periodeId,
                            'peer',
                            ['jenis_ptk' => $peer['jenis_ptk'], 'jabatan' => $peer['jabatan'] ?? '', 'mata_pelajaran' => $peer['mata_pelajaran'] ?? ''],
                            $actualTupoksi,
                            $allPeriodInstrumen
                        );
                        if (!empty($peerQs)) {
                            $totalTargets++;
                            $done = 0;
                            foreach ($peerQs as $q) {
                                if (isset($ansByTarget[$peerId][(int)$q['instrumen_id']])) $done++;
                            }
                            if ($done >= count($peerQs)) {
                                $completedTargets++;
                            } else {
                                $pendingLabels[] = 'Penilaian Teman Sejawat';
                            }
                        }
                    }
                } else {
                    // Belum pernah membuka halaman E-Performance sehingga penugasan sejawat belum di-generate:
                    // cek apakah ada aturan sejawat yang berlaku untuk jenis_ptk ini
                    $stAt = $db->prepare("SELECT dinilai_jenis FROM perf_aturan_sejawat WHERE periode_id = ? AND TRIM(penilai_jenis) = ?");
                    $stAt->execute([$periodeId, trim((string)$ptk['jenis_ptk'])]);
                    $aturanList = $stAt->fetchAll(PDO::FETCH_COLUMN);
                    if (!empty($aturanList)) {
                        $inPh = implode(',', array_fill(0, count($aturanList), '?'));
                        $stEl = $db->prepare("SELECT COUNT(*) FROM perf_ptk WHERE id != ? AND status = 1 AND jenis_ptk IN ($inPh)");
                        $stEl->execute(array_merge([$ptkId], array_values($aturanList)));
                        if ((int)$stEl->fetchColumn() > 0) {
                            $totalTargets++;
                            $pendingLabels[] = 'Penilaian Teman Sejawat';
                        }
                    }
                }
            }

            if ($totalTargets <= 0) {
                return null;
            }
            $pendingTargets = max(0, $totalTargets - $completedTargets);

            return [
                'has_pending' => ($pendingTargets > 0),
                'periode_id' => $periodeId,
                'periode_judul' => (string)$periode['judul'],
                'tgl_selesai' => (string)($periode['tgl_selesai'] ?? ''),
                'total_targets' => $totalTargets,
                'completed_targets' => $completedTargets,
                'pending_targets' => $pendingTargets,
                'pending_labels' => $pendingLabels
            ];
        } catch (Throwable $e) {
            return null;
        }
    }
}

if (!function_exists('perf_get_siswa_pending_summary')) {
    /**
     * Hitung ringkasan target penilaian guru E-Performance yang belum diselesaikan oleh seorang Siswa pada periode aktif.
     */
    function perf_get_siswa_pending_summary($db, array $siswaRow, ?array $periode = null, ?array $allPeriodInstrumen = null): ?array {
        try {
            if ($periode === null) {
                $periode = perf_get_active_open_periode($db);
            }
            if (!$periode) {
                return null;
            }
            $periodeId = (int)$periode['id'];
            $nis = trim((string)($siswaRow['nis'] ?? ''));
            $kelas = trim((string)($siswaRow['kelas'] ?? ''));
            if ($nis === '') {
                return null;
            }

            // Resolve perf_users.id & perf_siswa.id
            $perfUserId = 0;
            $stPu = $db->prepare("SELECT id FROM perf_users WHERE username = ? AND role = 'siswa' AND status = 1 LIMIT 1");
            $stPu->execute([$nis]);
            $perfUserId = (int)($stPu->fetchColumn() ?: 0);

            $perfSiswaId = 0;
            if ($perfUserId > 0) {
                $stPs = $db->prepare("SELECT id, kelas FROM perf_siswa WHERE perf_user_id = ? LIMIT 1");
                $stPs->execute([$perfUserId]);
                $psRow = $stPs->fetch(PDO::FETCH_ASSOC);
                if ($psRow) {
                    $perfSiswaId = (int)$psRow['id'];
                    if (!empty($psRow['kelas'])) $kelas = trim((string)$psRow['kelas']);
                }
            }
            if ($perfSiswaId <= 0) {
                $stPs2 = $db->prepare("SELECT id, kelas, perf_user_id FROM perf_siswa WHERE username = ? LIMIT 1");
                $stPs2->execute([$nis]);
                $psRow2 = $stPs2->fetch(PDO::FETCH_ASSOC);
                if ($psRow2) {
                    $perfSiswaId = (int)$psRow2['id'];
                    if (!empty($psRow2['kelas'])) $kelas = trim((string)$psRow2['kelas']);
                    if ($perfUserId <= 0 && !empty($psRow2['perf_user_id'])) $perfUserId = (int)$psRow2['perf_user_id'];
                }
            }

            $targets = perfGetSiswaTargets($db, $perfSiswaId, $periodeId, $kelas);
            if (empty($targets)) {
                return null;
            }

            if ($allPeriodInstrumen === null) {
                $allPeriodInstrumen = perfLoadPeriodInstrumen($db, $periodeId);
            }

            $ansByTarget = [];
            if ($perfUserId > 0) {
                $stAns = $db->prepare("SELECT dinilai_ptk_id, instrumen_id FROM perf_penilaian WHERE periode_id = ? AND penilai_id = ?");
                $stAns->execute([$periodeId, $perfUserId]);
                while ($r = $stAns->fetch(PDO::FETCH_ASSOC)) {
                    $ansByTarget[(int)$r['dinilai_ptk_id']][(int)$r['instrumen_id']] = true;
                }
            }

            $totalTargets = 0;
            $completedTargets = 0;
            foreach ($targets as $t) {
                $qs = perfGetInstrumenForTarget(
                    $db,
                    $periodeId,
                    'siswa',
                    ['jenis_ptk' => $t['jenis_ptk'], 'jabatan' => $t['jabatan'] ?? '', 'mata_pelajaran' => $t['mata_pelajaran'] ?? ''],
                    'Siswa',
                    $allPeriodInstrumen
                );
                if (empty($qs)) continue;
                $totalTargets++;
                $tid = (int)$t['id'];
                $done = 0;
                foreach ($qs as $q) {
                    if (isset($ansByTarget[$tid][(int)$q['instrumen_id']])) $done++;
                }
                if ($done >= count($qs)) {
                    $completedTargets++;
                }
            }

            if ($totalTargets <= 0) {
                return null;
            }
            $pendingTargets = max(0, $totalTargets - $completedTargets);

            return [
                'has_pending' => ($pendingTargets > 0),
                'periode_id' => $periodeId,
                'periode_judul' => (string)$periode['judul'],
                'tgl_selesai' => (string)($periode['tgl_selesai'] ?? ''),
                'total_targets' => $totalTargets,
                'completed_targets' => $completedTargets,
                'pending_targets' => $pendingTargets
            ];
        } catch (Throwable $e) {
            return null;
        }
    }
}

if (!function_exists('perf_collect_pending_siswa_ids_batch')) {
    /**
     * Kumpulkan daftar students.id aktif yang masih memiliki target penilaian guru E-Performance belum selesai
     * pada periode aktif (dioptimalkan batch untuk cron pengingat massal).
     */
    function perf_collect_pending_siswa_ids_batch($db, int $periodeId): array {
        try {
            perf_reconcile_all_jadwal_siswa($db, $periodeId);

            $allPeriodInstrumen = perfLoadPeriodInstrumen($db, $periodeId);
            $ptkRows = $db->query("
                SELECT pt.id, pt.nama, pt.jenis_ptk,
                       COALESCE(NULLIF(TRIM(pt.jabatan), ''), NULLIF(TRIM(u.jabatan), ''), '') as jabatan,
                       COALESCE(NULLIF(TRIM(pt.mata_pelajaran), ''), NULLIF(TRIM(u.mapel), ''), '') as mata_pelajaran
                FROM perf_ptk pt
                LEFT JOIN users u ON LOWER(TRIM(u.username)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(pt.niy)) COLLATE utf8mb4_unicode_ci AND u.status = 1
                WHERE pt.status = 1
            ")->fetchAll(PDO::FETCH_ASSOC);

            $ptkById = [];
            $reqCountByPtk = [];
            foreach ($ptkRows as $pr) {
                $pid = (int)$pr['id'];
                $ptkById[$pid] = $pr;
                $qs = perfGetInstrumenForTarget($db, $periodeId, 'siswa', $pr, 'Siswa', $allPeriodInstrumen);
                $reqCountByPtk[$pid] = count($qs);
            }

            $psgBySiswa = [];
            $assignedPtkSet = [];
            $stPsg = $db->prepare("SELECT perf_siswa_id, perf_ptk_id FROM perf_siswa_guru WHERE periode_id = ?");
            $stPsg->execute([$periodeId]);
            while ($r = $stPsg->fetch(PDO::FETCH_ASSOC)) {
                $sid = (int)$r['perf_siswa_id'];
                $pid = (int)$r['perf_ptk_id'];
                $psgBySiswa[$sid][$pid] = true;
                $assignedPtkSet[$pid] = true;
            }

            $openStaffIds = [];
            foreach ($ptkById as $pid => $pr) {
                if (($reqCountByPtk[$pid] ?? 0) > 0 && perfIsSiswaOpenTarget($pr, $assignedPtkSet)) {
                    $openStaffIds[$pid] = true;
                }
            }

            $perfSiswaByNis = [];
            foreach ($db->query("SELECT id, username, perf_user_id FROM perf_siswa WHERE status = 1")->fetchAll(PDO::FETCH_ASSOC) as $ps) {
                $u = strtolower(trim((string)($ps['username'] ?? '')));
                if ($u !== '') $perfSiswaByNis[$u] = $ps;
            }
            $perfUserByNis = [];
            foreach ($db->query("SELECT id, username FROM perf_users WHERE role = 'siswa' AND status = 1")->fetchAll(PDO::FETCH_ASSOC) as $pu) {
                $u = strtolower(trim((string)($pu['username'] ?? '')));
                if ($u !== '') $perfUserByNis[$u] = (int)$pu['id'];
            }

            // Count distinct answered instruments per (penilai_id, dinilai_ptk_id)
            $ansCountMap = [];
            $stA = $db->prepare("SELECT penilai_id, dinilai_ptk_id, COUNT(DISTINCT instrumen_id) as cnt FROM perf_penilaian WHERE periode_id = ? GROUP BY penilai_id, dinilai_ptk_id");
            $stA->execute([$periodeId]);
            while ($r = $stA->fetch(PDO::FETCH_ASSOC)) {
                $ansCountMap[(int)$r['penilai_id']][(int)$r['dinilai_ptk_id']] = (int)$r['cnt'];
            }

            $activeYear = function_exists('get_active_academic_year') ? get_active_academic_year() : null;
            $activeYearId = (int)($activeYear['id'] ?? 0);
            $sqlSt = "SELECT id, nis FROM students WHERE status = 1 AND (status_siswa = 'Aktif' OR status_siswa IS NULL OR status_siswa = '')";
            $paramsSt = [];
            if ($activeYearId > 0) {
                $sqlSt .= " AND academic_year_id = ?";
                $paramsSt[] = $activeYearId;
            }
            $stStudents = $db->prepare($sqlSt);
            $stStudents->execute($paramsSt);
            $students = $stStudents->fetchAll(PDO::FETCH_ASSOC);

            $pendingStudentIds = [];
            foreach ($students as $st) {
                $nisKey = strtolower(trim((string)($st['nis'] ?? '')));
                if ($nisKey === '') continue;
                $ps = $perfSiswaByNis[$nisKey] ?? null;
                $psId = $ps ? (int)$ps['id'] : 0;
                $puId = $perfUserByNis[$nisKey] ?? ($ps ? (int)($ps['perf_user_id'] ?? 0) : 0);

                $targetIds = $openStaffIds;
                if ($psId > 0 && !empty($psgBySiswa[$psId])) {
                    foreach ($psgBySiswa[$psId] as $pid => $_) {
                        if (($reqCountByPtk[$pid] ?? 0) > 0) {
                            $targetIds[$pid] = true;
                        }
                    }
                }
                if (empty($targetIds)) continue;

                $hasPending = false;
                foreach ($targetIds as $pid => $_) {
                    $needed = (int)($reqCountByPtk[$pid] ?? 0);
                    $done = ($puId > 0) ? (int)($ansCountMap[$puId][$pid] ?? 0) : 0;
                    if ($done < $needed) {
                        $hasPending = true;
                        break;
                    }
                }
                if ($hasPending) {
                    $pendingStudentIds[] = (int)$st['id'];
                }
            }

            return array_values(array_unique($pendingStudentIds));
        } catch (Throwable $e) {
            return [];
        }
    }
}

