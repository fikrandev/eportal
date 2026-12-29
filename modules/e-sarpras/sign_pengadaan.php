<?php
/**
 * E-Sarpras — Halaman Tanda Tangan Mobile (HP / QR Code)
 * Dapat dibuka langsung dari HP tanpa harus login penuh menggunakan HMAC token bertanda tangan.
 * Saat Kepala Sekolah menyimpan TTD pada BAST, barang otomatis disinkron ke Data Sarpras!
 */

require_once __DIR__ . '/../../api/config.php';
require_once __DIR__ . '/api/auth_helper.php';
require_once __DIR__ . '/api/pengadaan_helper.php';

$pdo = db();
sp_pg_ensure_schema($pdo);

$token = trim((string) ($_GET['token'] ?? $_POST['token'] ?? ''));
$payload = $token !== '' ? sp_pg_verify_sign_token($token) : null;

if (!$payload) {
    echo '<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Link Tidak Valid</title></head><body style="font-family:Inter,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f1f5f9;margin:0;padding:20px;"><div style="background:#fff;border-radius:16px;padding:32px;max-width:420px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,0.08);"><h2 style="color:#dc2626;margin-top:0;">Link Tanda Tangan Tidak Valid</h2><p style="color:#475569;">Tautan QR ini tidak valid atau sudah kadaluarsa. Silakan minta QR baru dari modul E-Sarpras.</p></div></body></html>';
    exit;
}

$pgId = (int) $payload['pengadaan_id'];
$docType = $payload['doc_type'];
$signerRole = $payload['signer_role'];

$st = $pdo->prepare("SELECT * FROM sp_pengadaan WHERE id = ? LIMIT 1");
$st->execute([$pgId]);
$pg = $st->fetch(PDO::FETCH_ASSOC);
if (!$pg) {
    die('Data pengadaan tidak ditemukan.');
}

// Handle POST save signature
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $sigData = (string) ($_POST['signature_data'] ?? '');
    $path = sp_pg_save_signature_png($sigData, $pgId, $docType, $signerRole);
    if (!$path) {
        json_response(400, false, 'Goresan tanda tangan kosong atau format tidak valid.');
    }
    $col = "{$docType}_ttd_{$signerRole}";
    $colAt = "{$docType}_ttd_{$signerRole}_at";
    if (!empty($pg[$col])) {
        safe_unlink_in_dir((string) $pg[$col], 'uploads/sarpras/signatures');
    }
    $pdo->prepare("UPDATE sp_pengadaan SET `{$col}` = ?, `{$colAt}` = NOW() WHERE id = ?")->execute([$path, $pgId]);

    $st->execute([$pgId]);
    $pgFresh = $st->fetch(PDO::FETCH_ASSOC);
    $syncMsg = '';
    if ($docType === 'bast' && $signerRole === 'kepsek') {
        $syncRes = sp_pg_sync_bast_to_sarpras($pgId, null);
        if (!empty($syncRes['synced'])) $syncMsg = ' ' . $syncRes['message'];
    } else {
        $newStatus = sp_pg_compute_status($pgFresh);
        if ($newStatus !== $pgFresh['status']) {
            $pdo->prepare("UPDATE sp_pengadaan SET status = ? WHERE id = ?")->execute([$newStatus, $pgId]);
        }
    }
    json_response(200, true, 'Tanda tangan berhasil disimpan!' . $syncMsg, ['path' => $path]);
}

$docLabels = [
    'fpb' => 'Formulir Permintaan Barang (FPB)',
    'survei' => 'Dokumen Survei Harga',
    'spk' => 'Surat Perintah Kerja (SPK)',
    'bast' => 'Berita Acara Serah Terima (BAST)',
];
$roleLabels = [
    'pengusul' => ($docType === 'spk' || $docType === 'bast') ? 'Pengusul / Pelaksana' : 'Pengusul',
    'waka' => 'Waka. Sarana & Prasarana',
    'kepsek' => 'Kepala Sekolah',
];
$signerName = $signerRole === 'kepsek'
    ? ($pg['fpb_kepsek_nama'] ?: sp_pg_kepsek_nama())
    : ($signerRole === 'waka'
        ? ($pg['bast_penerima_nama'] ?: $pg['fpb_waka_nama'] ?: sp_pg_waka_nama())
        : (($docType === 'spk' && $pg['spk_pelaksana_nama']) ? $pg['spk_pelaksana_nama'] : (($docType === 'bast' && $pg['bast_pelaksana_nama']) ? $pg['bast_pelaksana_nama'] : $pg['pengusul_nama'])));

$existingSig = $pg["{$docType}_ttd_{$signerRole}"] ?? '';
$schoolName = get_setting('nama_sekolah', 'Sekolah');
?>
<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>Tanda Tangan Digital — <?php echo htmlspecialchars($docLabels[$docType]); ?></title>
    <style>
        * { box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #0f172a; margin: 0; padding: 16px; min-height: 100vh; display: flex; align-items: center; justify-content: center; }
        .card { background: #ffffff; border-radius: 20px; width: 100%; max-width: 500px; overflow: hidden; box-shadow: 0 25px 60px rgba(0,0,0,0.35); }
        .head { background: linear-gradient(135deg, #1d4ed8, #1e3a8a); color: #fff; padding: 20px; }
        .head h1 { margin: 0 0 4px; font-size: 1.12rem; }
        .head p { margin: 0; font-size: 0.82rem; opacity: 0.88; }
        .body { padding: 18px 20px 22px; }
        .info { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; font-size: 0.86rem; margin-bottom: 14px; line-height: 1.5; }
        .info b { color: #1e293b; }
        .pad-wrap { border: 2px dashed #94a3b8; border-radius: 14px; background: #ffffff; position: relative; touch-action: none; overflow: hidden; }
        canvas { display: block; width: 100%; height: 220px; cursor: crosshair; touch-action: none; }
        .pad-hint { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #94a3b8; font-size: 0.88rem; pointer-events: none; }
        .btns { display: flex; gap: 10px; margin-top: 14px; }
        button { flex: 1; padding: 13px; border: none; border-radius: 12px; font-size: 0.94rem; font-weight: 700; cursor: pointer; }
        .btn-clear { background: #f1f5f9; color: #334155; flex: 0.4; }
        .btn-save { background: #16a34a; color: #fff; }
        .btn-save:disabled { opacity: 0.6; cursor: not-allowed; }
        .msg { margin-top: 14px; padding: 12px 14px; border-radius: 12px; font-size: 0.88rem; display: none; }
        .msg.ok { display: block; background: #dcfce7; color: #166534; border: 1px solid #86efac; }
        .msg.err { display: block; background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; }
    </style>
</head>
<body>
<div class="card">
    <div class="head">
        <h1>Tanda Tangan Digital</h1>
        <p><?php echo htmlspecialchars($schoolName); ?> &bull; E-Sarpras</p>
    </div>
    <div class="body">
        <div class="info">
            <div><b>Dokumen:</b> <?php echo htmlspecialchars($docLabels[$docType]); ?></div>
            <div><b>No. Registrasi:</b> <?php echo htmlspecialchars($pg['kode_registrasi']); ?></div>
            <div><b>Lokasi / Unit:</b> <?php echo htmlspecialchars($pg['lokasi_penempatan']); ?></div>
            <div><b>Total Estimasi:</b> Rp <?php echo number_format((float) $pg['total_estimasi'], 0, ',', '.'); ?></div>
            <div><b>Penandatangan:</b> <?php echo htmlspecialchars($roleLabels[$signerRole] . ' — ' . $signerName); ?></div>
        </div>

        <?php if ($existingSig): ?>
        <div style="margin-bottom:12px;font-size:0.8rem;color:#15803d;background:#f0fdf4;border:1px solid #bbf7d0;padding:8px 12px;border-radius:10px;">
            Dokumen ini sudah memiliki tanda tangan sebelumnya. Gores ulang di bawah jika ingin menggantinya.
        </div>
        <?php endif; ?>

        <div class="pad-wrap">
            <canvas id="sigCanvas"></canvas>
            <div class="pad-hint" id="padHint">Gores tanda tangan di sini menggunakan jari</div>
        </div>

        <div class="btns">
            <button type="button" class="btn-clear" onclick="clearPad()">Ulangi</button>
            <button type="button" class="btn-save" id="btnSave" onclick="saveSig()">Simpan Tanda Tangan</button>
        </div>
        <div class="msg" id="msgBox"></div>
    </div>
</div>
<script>
const canvas = document.getElementById('sigCanvas');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('padHint');
let drawing = false;
let hasStroke = false;

function resizeCanvas() {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * ratio;
    canvas.height = rect.height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

function getPos(e) {
    const r = canvas.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    return { x: p.clientX - r.left, y: p.clientY - r.top };
}
function start(e) {
    e.preventDefault();
    drawing = true;
    hasStroke = true;
    hint.style.display = 'none';
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
}
function move(e) {
    if (!drawing) return;
    e.preventDefault();
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
}
function end() { drawing = false; }

canvas.addEventListener('mousedown', start);
canvas.addEventListener('mousemove', move);
window.addEventListener('mouseup', end);
canvas.addEventListener('touchstart', start, { passive: false });
canvas.addEventListener('touchmove', move, { passive: false });
window.addEventListener('touchend', end);

function clearPad() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasStroke = false;
    hint.style.display = 'flex';
    document.getElementById('msgBox').style.display = 'none';
}

async function saveSig() {
    const msg = document.getElementById('msgBox');
    if (!hasStroke) {
        msg.className = 'msg err';
        msg.textContent = 'Silakan gores tanda tangan terlebih dahulu.';
        return;
    }
    const btn = document.getElementById('btnSave');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    try {
        const form = new FormData();
        form.append('token', <?php echo json_encode($token); ?>);
        form.append('signature_data', canvas.toDataURL('image/png'));
        const res = await fetch(window.location.href, { method: 'POST', body: form });
        const json = await res.json();
        if (json.success) {
            msg.className = 'msg ok';
            msg.textContent = json.message + ' Anda boleh menutup halaman ini.';
        } else {
            msg.className = 'msg err';
            msg.textContent = json.message || 'Gagal menyimpan tanda tangan.';
            btn.disabled = false;
            btn.textContent = 'Simpan Tanda Tangan';
        }
    } catch (err) {
        msg.className = 'msg err';
        msg.textContent = 'Gagal menghubungi server.';
        btn.disabled = false;
        btn.textContent = 'Simpan Tanda Tangan';
    }
}
</script>
</body>
</html>
