<?php
/**
 * Guru API for E-Schedule
 */
require_once __DIR__ . '/auth_helper.php';
require_once __DIR__ . '/../../../api/migration_helper.php';

function sch_guru_ensure_singkatan_column(PDO $pdo): void {
    static $checked = false;
    if ($checked) return;
    $checked = true;
    try {
        $st = $pdo->query("SHOW COLUMNS FROM sch_guru LIKE 'singkatan'");
        if ($st && !$st->fetch()) {
            $pdo->exec("ALTER TABLE sch_guru ADD COLUMN singkatan VARCHAR(20) NULL DEFAULT NULL AFTER kode_guru");
        }
    } catch (Throwable $e) {}
}

function sch_guru_is_bk(?string $tupoksi, ?string $jabatan): bool {
    $haystack = strtolower(trim((string)$tupoksi . ' ' . (string)$jabatan));
    if ($haystack === '') return false;
    return (bool)preg_match('/(^|[^a-z])bk([^a-z]|$)|bimbingan\s*(dan\s*)?konseling/i', $haystack);
}

function sch_guru_is_allowed_pendidik(array $u): bool {
    $tupoksi = (string)($u['tupoksi'] ?? '');
    $jabatan = (string)($u['jabatan'] ?? '');
    $kat = (string)($u['kategori_ptk'] ?? '');
    if (sch_guru_is_bk($tupoksi, $jabatan)) {
        return true;
    }
    if (function_exists('ptk_classify_kategori')) {
        $resolved = ptk_classify_kategori($kat !== '' ? $kat : null, $tupoksi, $jabatan);
        return $resolved === 'Pendidik';
    }
    return true;
}

function sch_guru_trigger_perf_sync(PDO $pdo): void {
    try {
        $helperPath = __DIR__ . '/../../e-performance/api/scoring_helper.php';
        if (file_exists($helperPath)) {
            require_once $helperPath;
            if (function_exists('perfSyncAllDownstreamFromPortalMaster')) {
                perfSyncAllDownstreamFromPortalMaster($pdo);
            }
        }
    } catch (Throwable $e) {
        // ignore optional sync error
    }
}

$user = acad_auth();
sch_guru_ensure_singkatan_column(db());
$action = isset($_GET['action']) ? $_GET['action'] : 'list';

function generateKodeGuru($nama) {
    // Hilangkan huruf vokal dan spasi, ambil maksimal 4 karakter pertama
    $consonants = preg_replace('/[AEIOUaeiou\s]/', '', strtoupper(trim($nama)));
    $kode = substr($consonants, 0, 4);
    return empty($kode) ? substr(strtoupper(trim($nama)), 0, 4) : $kode;
}

switch ($action) {
    case 'list':
        module_rbac_require_view($user['rbac'], 'sch_guru');
        $stmt = db()->query("
            SELECT g.*, u.tupoksi, u.jabatan, u.kategori_ptk
            FROM sch_guru g
            LEFT JOIN users u ON (
                g.kode_guru COLLATE utf8mb4_unicode_ci = u.username COLLATE utf8mb4_unicode_ci
                OR (g.singkatan IS NOT NULL AND g.singkatan <> '' AND u.kode_guru IS NOT NULL AND u.kode_guru <> '' AND g.singkatan COLLATE utf8mb4_unicode_ci = u.kode_guru COLLATE utf8mb4_unicode_ci)
            )
            WHERE (u.id IS NULL OR u.status = 1)
              AND NOT EXISTS (
                  SELECT 1 FROM users ux
                  WHERE ux.status = 0
                    AND (ux.username COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci
                         OR (ux.kode_guru IS NOT NULL AND ux.kode_guru <> '' AND ux.kode_guru COLLATE utf8mb4_unicode_ci = g.kode_guru COLLATE utf8mb4_unicode_ci))
              )
            GROUP BY g.id
            ORDER BY g.nama_guru ASC
        ");
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$r) {
            $isBk = sch_guru_is_bk($r['tupoksi'] ?? '', $r['jabatan'] ?? '');
            $r['is_bk'] = $isBk;
            $r['kategori_resolved'] = function_exists('ptk_classify_kategori')
                ? ptk_classify_kategori($r['kategori_ptk'] ?? null, $r['tupoksi'] ?? '', $r['jabatan'] ?? '')
                : ($r['kategori_ptk'] ?? '');
        }
        unset($r);
        json_response(200, true, 'Sukses', $rows);
        break;

    case 'list_tupoksi_guru':
        module_rbac_require_view($user['rbac'], 'sch_guru');
        $stmt = db()->query("
            SELECT tupoksi, jabatan, kategori_ptk
            FROM users
            WHERE role = 'guru' AND status = 1 AND tupoksi IS NOT NULL AND TRIM(tupoksi) != ''
        ");
        $tupoksiSet = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $u) {
            if (!sch_guru_is_allowed_pendidik($u)) continue;
            $tp = trim((string)$u['tupoksi']);
            if ($tp !== '') $tupoksiSet[$tp] = true;
        }
        $list = array_keys($tupoksiSet);
        sort($list, SORT_NATURAL | SORT_FLAG_CASE);
        json_response(200, true, 'Sukses', $list);
        break;

    case 'create':
        module_rbac_require_edit($user['rbac'], 'sch_guru');
        $input = get_input();
        try {
            $kode = trim((string)($input['kode_guru'] ?? ''));
            $nama = trim((string)($input['nama_guru'] ?? ''));
            $singkatan = trim((string)($input['singkatan'] ?? ''));
            if ($singkatan === '') $singkatan = generateKodeGuru($nama);
            $stmt = db()->prepare("INSERT INTO sch_guru (kode_guru, singkatan, nama_guru) VALUES (?, ?, ?)");
            $stmt->execute([$kode, $singkatan, $nama]);
            $newId = db()->lastInsertId();
            sch_guru_trigger_perf_sync(db());
            json_response(200, true, 'Data guru berhasil ditambahkan', ['id' => $newId]);
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'update':
        module_rbac_require_edit($user['rbac'], 'sch_guru');
        $input = get_input();
        try {
            $kode = strtoupper(trim((string)($input['kode_guru'] ?? '')));
            $nama = trim((string)($input['nama_guru'] ?? ''));
            $singkatan = trim((string)($input['singkatan'] ?? ''));
            if ($singkatan === '') $singkatan = generateKodeGuru($nama);
            $stmt = db()->prepare("UPDATE sch_guru SET kode_guru=?, singkatan=?, nama_guru=? WHERE id=?");
            $stmt->execute([$kode, $singkatan, $nama, $input['id']]);
            sch_guru_trigger_perf_sync(db());
            json_response(200, true, 'Data guru berhasil diupdate');
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;



    case 'delete':
        module_rbac_require_edit($user['rbac'], 'sch_guru');
        $input = get_input();
        try {
            if (isset($input['ids']) && is_array($input['ids'])) {
                $ids = array_map('intval', $input['ids']);
                $ids = array_filter($ids, function($val) { return $val > 0; });
                if (empty($ids)) json_response(400, false, 'ID tidak valid.');
                $inQuery = implode(',', array_fill(0, count($ids), '?'));
                $stmt = db()->prepare("DELETE FROM sch_guru WHERE id IN ($inQuery)");
                $stmt->execute($ids);
                json_response(200, true, count($ids) . ' guru berhasil dihapus.');
            } else {
                $stmt = db()->prepare("DELETE FROM sch_guru WHERE id=?");
                $stmt->execute([$input['id']]);
                json_response(200, true, 'Data guru berhasil dihapus');
            }
        } catch (PDOException $e) {
            json_response(500, false, 'Gagal: ' . $e->getMessage());
        }
        break;

    case 'import':
        module_rbac_require_edit($user['rbac'], 'sch_guru');
        $input = get_input();
        $data = $input['data'] ?? [];
        if (!is_array($data) || empty($data)) json_response(400, false, 'Data kosong');
        
        try {
            db()->beginTransaction();
            // Menghapus data sebelumnya sesuai aturan: "Setiap dilakukan import, akan menghapus data yang telah ada sebelumnya"
            db()->query("DELETE FROM sch_guru");
            // Reset AUTO_INCREMENT (optional but good for clean imports)
            db()->query("ALTER TABLE sch_guru AUTO_INCREMENT = 1");

            $stmt = db()->prepare("INSERT INTO sch_guru (kode_guru, nama_guru) VALUES (?, ?)");
            foreach ($data as $row) {
                // Asumsi kolom: Kode Guru, Nama Guru
                if(!empty($row['Kode Guru']) && !empty($row['Nama Guru'])){
                    $stmt->execute([$row['Kode Guru'], $row['Nama Guru']]);
                }
            }
            db()->commit();
            sch_guru_trigger_perf_sync(db());
            json_response(200, true, 'Import data guru berhasil. Data sebelumnya telah dihapus.');
        } catch(PDOException $e) {
            db()->rollBack();
            json_response(500, false, 'Gagal import: ' . $e->getMessage());
        }
        break;
    case 'import_portal':
        module_rbac_require_edit($user['rbac'], 'sch_guru');
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            json_response(405, false, 'Method not allowed.');
        }

        try {
            // Get existing kode_guru to avoid duplicates
            $stmtExist = db()->query("SELECT kode_guru FROM sch_guru");
            $existing = $stmtExist->fetchAll(PDO::FETCH_COLUMN);
            $existingLower = array_map('strtolower', $existing);

            $tupoksi = $_GET['tupoksi'] ?? '';
            $whereTupoksi = "";
            $params = [];
            if ($tupoksi) {
                $tupoksiArray = explode(',', $tupoksi);
                $placeholders = implode(',', array_fill(0, count($tupoksiArray), '?'));
                $whereTupoksi = " AND tupoksi IN ($placeholders)";
                $params = $tupoksiArray;
            }

            // Fetch active PTK users and filter strictly to Guru / Pendidik (+ Guru BK)
            $stmtPortal = db()->prepare("SELECT username, kode_guru AS singkatan, nama_lengkap, tupoksi, jabatan, kategori_ptk FROM users WHERE role = 'guru' AND status = 1 $whereTupoksi");
            $stmtPortal->execute($params);
            $portalGurusAll = $stmtPortal->fetchAll(PDO::FETCH_ASSOC);
            $portalGurus = [];
            $excludedUsernames = [];
            foreach ($portalGurusAll as $pg) {
                if (sch_guru_is_allowed_pendidik($pg)) {
                    $portalGurus[] = $pg;
                } else {
                    $excludedUsernames[] = $pg['username'];
                }
            }

            $insertedCount = 0;
            $updatedCount = 0;
            $removedNonGuru = 0;

            $stmtInsert = db()->prepare("
                INSERT INTO sch_guru (kode_guru, singkatan, nama_guru) 
                VALUES (?, ?, ?) 
                ON DUPLICATE KEY UPDATE singkatan = VALUES(singkatan), nama_guru = VALUES(nama_guru)
            ");

            foreach ($portalGurus as $g) {
                $singkatan = $g['singkatan'];
                if (empty($singkatan)) {
                    $singkatan = generateKodeGuru($g['nama_lengkap']);
                }

                $isNew = !in_array(strtolower($g['username']), $existingLower);

                $stmtInsert->execute([$g['username'], $singkatan, $g['nama_lengkap']]);

                if ($isNew) $insertedCount++;
                else $updatedCount++;
            }

            // Safely remove unused non-Pendidik rows (Tendik / Pembina Ekskur) only if not linked to distribusi/jadwal
            if (!empty($excludedUsernames)) {
                $phEx = implode(',', array_fill(0, count($excludedUsernames), '?'));
                $stClean = db()->prepare("
                    DELETE g FROM sch_guru g
                    WHERE g.kode_guru IN ($phEx)
                      AND NOT EXISTS (SELECT 1 FROM sch_distribusi d WHERE d.guru_id = g.id)
                ");
                $stClean->execute($excludedUsernames);
                $removedNonGuru = (int)$stClean->rowCount();
            }

            if ($insertedCount > 0 || $updatedCount > 0 || $removedNonGuru > 0) {
                sch_guru_trigger_perf_sync(db());
                $msg = "Sinkronisasi selesai (khusus Guru/Pendidik & Guru BK). {$insertedCount} baru ditambahkan, {$updatedCount} diperbarui.";
                if ($removedNonGuru > 0) $msg .= " {$removedNonGuru} data non-Guru yang tidak terpakai dibersihkan.";
                json_response(200, true, $msg);
            } else {
                json_response(200, true, 'Tidak ada data guru (Pendidik/BK) untuk disinkronkan.');
            }
        } catch (PDOException $e) {
            json_response(500, false, 'Server error: ' . $e->getMessage());
        }
        break;

    default:
        json_response(400, false, 'Invalid action');
}
