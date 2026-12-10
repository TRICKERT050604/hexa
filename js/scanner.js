'use strict';
/* ============================================================
   Barcode scanner (camera or photo → Open Food Facts lookup)
   Nutrition-label scanner (photo → on-device OCR → label fields)
   Libraries load only when a scanner is opened.
   ============================================================ */
const SCAN = { active: false, stream: null, loop: 0 };
const LIBS = {
  bd: 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.5/dist/iife/ponyfill.js', // ZXing-C++ (WebAssembly) behind the BarcodeDetector API
  ocr: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
};
const FOOD_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
const loaded = {};
function loadScript(src) {
  return loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load scanner library — are you online?')); }; document.head.appendChild(s);
  }));
}
const scanStatus = (msg, cls = '') => { const el = document.getElementById('scan-status'); if (el) { el.textContent = msg; el.className = 'scan-status ' + cls; } };

let detectorP = null;
function getDetector() {
  return detectorP || (detectorP = (async () => {
    await loadScript(LIBS.bd); // ZXing in WebAssembly — same results on iPhone, Android and desktop (built-in detectors vary and can hang)
    return new BarcodeDetectionAPI.BarcodeDetector({ formats: FOOD_FORMATS });
  })().catch(e => { detectorP = null; throw e; }));
}

function scanShell(title, body) {
  return `<div class="overlay"><div class="modal scan" data-stop="1"><div class="card-h"><h3>${title}</h3><button class="x" data-act="closeScan" aria-label="Close">×</button></div>${body}</div></div>`;
}
function stopCamera() { SCAN.loop++; if (SCAN.stream) { SCAN.stream.getTracks().forEach(t => t.stop()); SCAN.stream = null; } }
async function closeScanner() { stopCamera(); SCAN.active = false; document.getElementById('modal').innerHTML = ''; render(); }
A.closeScan = () => closeScanner();
document.addEventListener('visibilitychange', () => { if (document.hidden && SCAN.stream) { stopCamera(); scanStatus('Camera paused — tap “Restart camera”.', 'warn'); } });

/* ---------- barcode ---------- */
A.scanBarcode = async () => {
  SCAN.active = true;
  document.getElementById('modal').innerHTML = scanShell('Scan barcode', `
    <div class="scan-reader" id="scan-reader"><video id="scan-video" playsinline muted autoplay></video><div class="scan-guide"><i></i></div></div>
    <p id="scan-status" class="scan-status">Starting camera…</p>
    <p class="muted small scan-tip">Fit the barcode inside the box, about 5–8 in away so it can focus. Tilt slightly if there’s glare.</p>
    <div class="add-row"><input id="scan-code" inputmode="numeric" placeholder="…or type the barcode digits" data-enter="lookupCode"><button class="btn" data-act="lookupCode">Look up</button></div>
    <div class="btn-row"><label class="btn ghost">Scan from a photo<input type="file" accept="image/*" data-ch="scanPhoto" hidden></label><button class="btn ghost" data-act="restartCam">Restart camera</button></div>
    <p class="muted small">Looks the product up in Open Food Facts (only the barcode number is sent). Foods you've saved with a barcode work offline.</p>`);
  startCamera();
};
A.restartCam = () => startCamera();
async function startCamera() {
  stopCamera(); const my = SCAN.loop;
  const video = document.getElementById('scan-video'); if (!video) return;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('this browser has no camera access');
    const want = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    let [det, stream] = await Promise.all([getDetector(), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...want } })]);
    // iPhone Pro models: the "Triple"/"Dual Wide" back camera switches to the macro lens up close, so barcodes stay sharp
    try {
      const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const best = cams.find(d => /back (triple|dual wide) camera/i.test(d.label)) || cams.find(d => /back dual camera/i.test(d.label));
      const cur = stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (best && best.deviceId !== cur) { stream.getTracks().forEach(t => t.stop()); stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: best.deviceId }, ...want } }); }
    } catch (e) { if (!stream.active) stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, ...want } }); }
    if (my !== SCAN.loop || !SCAN.active) { stream.getTracks().forEach(t => t.stop()); return; }
    SCAN.stream = stream; video.srcObject = stream; await video.play().catch(() => { });
    const track = stream.getVideoTracks()[0];
    try { const caps = track.getCapabilities?.() || {}; const adv = []; if (caps.focusMode?.includes('continuous')) adv.push({ focusMode: 'continuous' }); if (adv.length) await track.applyConstraints({ advanced: adv }); } catch (e) { }
    scanStatus('Point the camera at the barcode.');
    scanLoop(det, video, my);
  } catch (e) {
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    scanStatus(denied ? 'Camera access is blocked. On iPhone: Settings → Safari → Camera → Allow (or Ask), then reopen Hexa. You can still scan from a photo or type the digits.' : `Camera unavailable (${e.message || e}). Scan from a photo or type the digits.`, 'warn');
  }
}
// contrast boost around the mean brightness, in grayscale (rescues blurry / dim frames)
function boostContrast(img, k) {
  const d = img.data; let sum = 0, cnt = 0; for (let i = 0; i < d.length; i += 16) { sum += (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; cnt++; } const mean = sum / cnt;
  for (let i = 0; i < d.length; i += 4) { const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; const v = (y - mean) * k + 128; d[i] = d[i + 1] = d[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v; }
  return img;
}
// each pass tries a different crop/contrast; ~10 tries a second covers them all twice a second
const SCAN_PASSES = [{ band: true, k: 0 }, { band: true, k: 2.2 }, { band: true, k: 3 }, { band: true, k: 1.6 }, { band: false, k: 2.2 }];
async function scanLoop(det, video, my) {
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true }); let n = 0, last = '', hits = 0;
  while (my === SCAN.loop && SCAN.active) {
    if (video.readyState >= 2 && video.videoWidth) {
      const pass = SCAN_PASSES[n++ % SCAN_PASSES.length], W = video.videoWidth, H = video.videoHeight;
      const sw = pass.band ? Math.round(W * 0.8) : W, sh = pass.band ? Math.round(H * 0.45) : H, sx = (W - sw) / 2, sy = (H - sh) / 2;
      cv.width = sw; cv.height = sh; ctx.drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
      try {
        let img = ctx.getImageData(0, 0, sw, sh); if (pass.k) img = boostContrast(img, pass.k);
        const codes = await det.detect(img);
        const c = codes.find(x => FOOD_FORMATS.includes(x.format) && /^\d{6,14}$/.test(x.rawValue)) || codes[0];
        if (c) {
          hits = c.rawValue === last ? hits + 1 : 1; last = c.rawValue;
          const sure = /^ean_|^upc_/.test(c.format) || hits >= 2; // retail codes carry a checksum; others need two matching reads
          if (sure) { stopCamera(); if (navigator.vibrate) navigator.vibrate(60); scanStatus(`Got ${c.rawValue}`, 'ok'); await lookupBarcode(c.rawValue); return; }
        }
      } catch (e) { console.warn('detect failed', e); }
      if (n === 60 && my === SCAN.loop) scanStatus('Still looking… hold steady, move back a little so it can focus, and avoid glare.');
    }
    await new Promise(r => setTimeout(r, 40));
  }
}
A.lookupCode = () => { const v = (document.getElementById('scan-code').value || '').replace(/\D/g, ''); if (v.length < 6) { scanStatus('That doesn’t look like a barcode.', 'warn'); return; } stopCamera(); lookupBarcode(v); };
C.scanPhoto = async el => {
  const f = el.files[0]; if (!f) return; stopCamera(); scanStatus('Reading barcode from photo…');
  try {
    const det = await getDetector(); let codes = await det.detect(f);
    if (!codes.length) { // try contrast-boosted versions of the photo, scaled to ~1600px
      const bmp = await createImageBitmap(f); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)); const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, cv.width, cv.height);
      for (const k of [0, 2.2, 3, 1.6]) { let img = g.getImageData(0, 0, cv.width, cv.height); if (k) img = boostContrast(img, k); codes = await det.detect(img); if (codes.length) break; }
    }
    const c = codes.find(x => /^\d{6,14}$/.test(x.rawValue)) || codes[0];
    if (!c) throw new Error('none'); lookupBarcode(c.rawValue);
  } catch (e) { scanStatus('No barcode found in that photo. Get closer so the barcode fills most of the picture, straight-on and in focus.', 'warn'); }
};
/* ---------- Open Food Facts → label values, with sanity checks ---------- */
// Open Food Facts is crowd-edited. A common mistake: per-serving numbers typed into the "per 100 g/mL" boxes,
// which then get multiplied up by the serving size (e.g. a 150 kcal / 340 mL shake shown as 510 kcal).
function offBasis(n, suf) {
  const g = k => { const v = n[`${k}_${suf}`]; return v === '' || v == null || !isFinite(+v) ? null : +v; };
  const out = {}, put = (key, v, mult = 1, dec = 1) => { if (v != null) out[key] = Math.round(v * mult * 10 ** dec) / 10 ** dec; };
  put('calories', g('energy-kcal') ?? (g('energy') != null ? g('energy') / 4.184 : null), 1, 0);
  put('fat', g('fat')); put('satFat', g('saturated-fat')); put('transFat', g('trans-fat'));
  put('cholesterol', g('cholesterol'), 1000, 0); put('sodium', g('sodium'), 1000, 0);
  put('carbs', g('carbohydrates')); put('fiber', g('fiber')); put('sugar', g('sugars')); put('addedSugar', g('added-sugars'));
  put('protein', g('proteins')); put('vitD', g('vitamin-d'), 1e6); put('calcium', g('calcium'), 1000, 0); put('iron', g('iron'), 1000); put('potassium', g('potassium'), 1000, 0);
  return out;
}
const scaleN = (n, f) => Object.fromEntries(Object.entries(n).map(([k, v]) => [k, Math.round(v * f * (k === 'calories' || k === 'sodium' || k === 'cholesterol' || k === 'calcium' || k === 'potassium' ? 1 : 10)) / (k === 'calories' || k === 'sodium' || k === 'cholesterol' || k === 'calcium' || k === 'potassium' ? 1 : 10)]));
const atwater = n => (n.protein || 0) * 4 + (n.carbs || 0) * 4 + (n.fat || 0) * 9;
function macrosMismatch(n) { // calories that don't add up with protein/carbs/fat
  const a = atwater(n); if (n.calories == null || !a) return false;
  return Math.abs(n.calories - a) > Math.max(30, 0.35 * Math.max(n.calories, a));
}
function offCheck(p) {
  const n = p.nutriments || {}, per100 = offBasis(n, '100g'); let srv = offBasis(n, 'serving');
  const sq = +p.serving_quantity || +(String(p.serving_size || '').match(/(\d+(?:\.\d+)?)\s*(?:g|ml)\b/i) || [])[1] || 0;
  if (!Object.keys(srv).length && Object.keys(per100).length && sq) srv = scaleN(per100, sq / 100);
  const liquid = p.nutrition_data_per === '100ml' || /\bml\b|fl\.?\s*oz|\blit(?:re|er)|\bl\b/i.test(`${p.serving_size || ''} ${p.quantity || ''}`);
  const k = per100.calories || 0, pr = per100.protein || 0, c = per100.carbs || 0, f = per100.fat || 0;
  const reasons = [];
  if (liquid && (k > 160 || pr > 15 || c > 35)) reasons.push(`${fmtN(k)} kcal and ${fmtN(pr, 1)} g protein per 100 mL is far more than drinks have`);
  if (!liquid && (pr + c + f > 105 || k > 920)) reasons.push('the per-100 g numbers are physically impossible (more than 100 g of nutrients in 100 g)');
  if ((srv.calories || 0) > 1500) reasons.push(`${fmtN(srv.calories)} kcal for one serving is unusually high`);
  // swap only makes sense when the serving is bigger than 100 g/mL (that's what inflates it)
  const swap = reasons.length && sq > 100 ? per100 : null;
  return { per100, srv, sq, liquid, reasons, swap, mismatch: macrosMismatch(Object.keys(srv).length ? srv : per100) };
}
const macroLine = n => `<b>${fmtN(n.calories || 0)}</b> kcal · ${fmtN(n.protein || 0, 1)} g protein · ${fmtN(n.carbs || 0, 1)} g carbs · ${fmtN(n.fat || 0, 1)} g fat`;

async function lookupBarcode(code) {
  code = String(code).replace(/\D/g, '');
  const lib = S.foodLibrary.find(f => f.code === code);
  if (lib) { fillFoodDraft({ name: lib.name, serving: lib.serving, code, ...lib.n }); await closeScanner(); toast(`Found in My Foods: ${lib.name}`); return; }
  scanStatus(`Barcode ${code} — looking it up…`);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,serving_size,serving_quantity,quantity,nutrition_data_per,nutriments`);
    const j = await r.json();
    if (j.status !== 1 || !j.product) { scanStatus(`Barcode ${code} isn’t in Open Food Facts. Try the label scanner, or enter it by hand.`, 'warn'); return; }
    const p = j.product, chk = offCheck(p);
    const name = [p.brands?.split(',')[0]?.trim(), p.product_name].filter(Boolean).join(' ') || `Barcode ${code}`;
    const servingLabel = p.serving_size || '1 serving';
    if (!Object.keys(chk.srv).length && !Object.keys(chk.per100).length) { scanStatus(`Found “${name}” but it has no nutrition data. Try the label scanner.`, 'warn'); return; }
    if (chk.swap) { // ask which is right
      SCAN.offChoice = { name, code, serving: servingLabel, a: chk.swap, b: chk.srv };
      const aBad = macrosMismatch(chk.swap);
      document.querySelector('.modal.scan').innerHTML = `<div class="card-h"><h3>Check these numbers</h3><button class="x" data-act="closeScan" aria-label="Close">×</button></div>
        <p><b>${esc(name)}</b> <span class="muted small">· ${esc(servingLabel)}</span></p>
        <div class="notice">The product database looks wrong for this item: ${esc(chk.reasons.join('; '))}. It’s probably the per-serving label entered as “per 100${chk.liquid ? ' mL' : ' g'}”.</div>
        ${aBad ? '<div class="notice warn">Neither version adds up (calories don’t match protein, carbs and fat) — scanning the label is the safer bet.</div>' : ''}
        <div class="choice"><button class="choice-b ${aBad ? '' : 'rec'}" data-act="offPick" data-v="a">${aBad ? '<span class="tag">Per serving?</span>' : '<span class="tag ok">Likely correct</span>'}<span>${macroLine(chk.swap)}</span><small class="muted">per ${esc(servingLabel)} — matches a normal label</small></button>
          <button class="choice-b" data-act="offPick" data-v="b"><span class="tag">As listed</span><span>${macroLine(chk.srv)}</span><small class="muted">per ${esc(servingLabel)} — what the database calculates</small></button></div>
        <p class="muted small">Compare with the label on the package. When you add it, your pick is saved to My Foods with this barcode, so the next scan is instant and correct.</p>
        <div class="row-end"><button class="btn ${aBad ? 'primary' : 'ghost'}" data-act="scanLabel">Scan the label instead</button></div>`;
      return;
    }
    const useSrv = Object.keys(chk.srv).length > 0;
    fillFoodDraft({ name, serving: useSrv ? servingLabel : `100 ${chk.liquid ? 'mL' : 'g'}`, code, ...(useSrv ? chk.srv : chk.per100) });
    await closeScanner();
    toast(`${name}${useSrv ? '' : ' — values are per 100 g, adjust servings'}${chk.mismatch ? ' — calories don’t add up with the macros, compare with the label' : ''}. Check, then Add.`);
  } catch (e) { scanStatus('Lookup failed — check your connection.', 'warn'); }
}
A.offPick = async el => { const o = SCAN.offChoice; if (!o) return; fillFoodDraft({ name: o.name, serving: o.serving, code: o.code, ...(el.dataset.v === 'a' ? o.a : o.b) }); await closeScanner(); toast(`${o.name} filled in — check, then Add.`); };
function fillFoodDraft(vals) {
  S.ui.foodDraft = { servings: 1, lib: true, ...vals };
  S.ui.tab = 'nutrition'; save();
}

/* ---------- nutrition label OCR ---------- */
// FDA daily values (2016+ label) — used to cross-check amounts against the "% Daily Value" column
const LABEL_DV = { fat: 78, satFat: 20, cholesterol: 300, sodium: 2300, carbs: 275, fiber: 28, addedSugar: 50, protein: 50, vitD: 20, calcium: 1300, iron: 18, potassium: 4700 };
A.scanLabel = () => {
  stopCamera(); SCAN.active = true;
  document.getElementById('modal').innerHTML = scanShell('Scan nutrition label', `
    <p class="muted small">Photograph just the Nutrition Facts panel: straight-on, flat, in good light, filling the frame. Text is read on your device.</p>
    <label class="btn primary full big">📷 Take or choose photo<input type="file" accept="image/*" capture="environment" data-ch="labelPhoto" hidden></label>
    <img id="label-preview" class="label-preview" alt="" hidden>
    <p id="scan-status" class="scan-status"></p><div id="label-found"></div>`);
};
// photo → upscaled grayscale + contrast-stretched (and a black/white version) for the text reader
async function labelImages(file) {
  const bmp = await createImageBitmap(file);
  const long = Math.max(bmp.width, bmp.height), sc = long > 2400 ? 2400 / long : long < 1400 ? 1400 / long : 1;
  const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h); const img = g.getImageData(0, 0, w, h), d = img.data, hist = new Uint32Array(256), Y = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const y = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; Y[j] = y; hist[y]++; }
  let lo = 0, hi = 255, acc = 0; const cut = w * h * 0.01; for (; lo < 254 && (acc += hist[lo]) < cut; lo++); acc = 0; for (; hi > 1 && (acc += hist[hi]) < cut; hi--);
  const span = Math.max(20, hi - lo);
  for (let j = 0; j < Y.length; j++) Y[j] = Math.max(0, Math.min(255, (Y[j] - lo) * 255 / span));
  { // unsharp mask: crisps up soft-focus text before reading
    const r = Math.max(1, Math.round(w / 700)), S2 = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += Y[y * w + x]; S2[(y + 1) * (w + 1) + x + 1] = S2[y * (w + 1) + x + 1] + row; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      const m = (S2[y1 * (w + 1) + x1] - S2[y0 * (w + 1) + x1] - S2[y1 * (w + 1) + x0] + S2[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const v = Y[y * w + x] + 1.2 * (Y[y * w + x] - m), k = (y * w + x) * 4; d[k] = d[k + 1] = d[k + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  g.putImageData(img, 0, 0); const gray = document.createElement('canvas'); gray.width = w; gray.height = h; gray.getContext('2d').drawImage(cv, 0, 0);
  // adaptive threshold (local mean over a ~1/40-width window) copes with shadows and curved packages
  const R = Math.max(8, Math.round(w / 40)), ii = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += d[(y * w + x) * 4]; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    const sum = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0], mean = sum / ((x1 - x0) * (y1 - y0));
    const k = (y * w + x) * 4, v = d[k] < mean - 10 ? 0 : 255; d[k] = d[k + 1] = d[k + 2] = v;
  }
  g.putImageData(img, 0, 0);
  return { bw: cv, gray };
}
let ocrWorkerP = null;
async function ocrWorker(log) {
  await loadScript(LIBS.ocr);
  if (!ocrWorkerP) ocrWorkerP = Tesseract.createWorker('eng', 1, { logger: m => SCAN.ocrLog?.(m) }).catch(e => { ocrWorkerP = null; throw e; });
  SCAN.ocrLog = log; return ocrWorkerP;
}
const labelScore = v => ['calories', 'fat', 'carbs', 'protein', 'sodium', 'satFat', 'sugar', 'fiber', 'cholesterol'].filter(k => v[k] != null).length - Object.values(v._flags || {}).filter(f => f === 'check').length * 0.5;
C.labelPhoto = async el => {
  const f = el.files[0]; if (!f) return;
  const img = document.getElementById('label-preview'); img.src = URL.createObjectURL(f); img.hidden = false;
  document.getElementById('label-found').innerHTML = '';
  scanStatus('Loading text reader (first time takes a few seconds)…');
  try {
    const [{ bw, gray }, worker] = await Promise.all([labelImages(f), ocrWorker(m => { if (m.status === 'recognizing text') scanStatus(`Reading label… ${Math.round(m.progress * 100)}%`); })]);
    const best = await readLabelPasses(worker, bw, gray, (i, n) => scanStatus(`Reading label… pass ${i} of ${n}`));
    const keys = NUTRIENTS.filter(n => best[n.key] != null);
    if (!keys.length) { scanStatus('Couldn’t read the label. Retake it closer, flat and straight-on, without glare.', 'warn'); return; }
    SCAN.labelVals = best; showLabelResult(best);
  } catch (e) { scanStatus(e.message || 'Reading failed.', 'warn'); }
};
// several reading passes (different image prep + layout modes); each field is decided by vote across passes
const LABEL_PASSES = [['bw', '6'], ['gray', '6'], ['gray', '4'], ['bw', '4'], ['bw', '11']];
async function readLabelPasses(worker, bw, gray, progress) {
  const runs = [];
  for (let i = 0; i < LABEL_PASSES.length; i++) {
    const [im, psm] = LABEL_PASSES[i]; progress?.(i + 1, LABEL_PASSES.length);
    await worker.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
    const { data } = await worker.recognize(im === 'bw' ? bw : gray); runs.push(parseLabel(data.text));
    // two passes that agree on a full label → done early
    if (runs.length >= 2) { const [a, b] = runs.slice(-2), ks = NUTRIENTS.map(n => n.key).filter(k => a[k] != null); if (ks.length >= 11 && ks.every(k => a[k] === b[k])) break; }
  }
  const out = { _flags: {} };
  for (const n of [...NUTRIENTS.map(x => x.key), 'serving']) {
    const votes = new Map();
    runs.forEach((r, i) => { if (r[n] == null) return; const f = r._flags?.[n]; const w = (f === 'check' ? 0.4 : f === 'dv' || f === 'calc' ? 0.7 : 1) + (i === 0 ? 0.05 : 0); const k = String(r[n]); const e = votes.get(k) || { v: r[n], w: 0, f }; e.w += w; if (!e.f || f === undefined) e.f = f; votes.set(k, e); });
    if (!votes.size) continue;
    const top = [...votes.values()].sort((a, b) => b.w - a.w); out[n] = top[0].v;
    const split = top.length > 1 && top[1].w >= top[0].w * 0.75;
    if (n !== 'serving') { if (top[0].f) out._flags[n] = top[0].f; if (split || (top[0].w < 1 && runs.length > 2)) out._flags[n] = 'check'; }
  }
  return out;
}
function showLabelResult(v) {
  const fl = v._flags || {}, nChecks = Object.values(fl).filter(x => x === 'check').length;
  scanStatus(nChecks ? `Read ${NUTRIENTS.filter(n => v[n.key] != null).length} values — ${nChecks} marked to double-check against the label.` : 'Read the label — quick check against the package, then use it.', nChecks ? 'warn' : 'ok');
  const note = { fixed: 'corrected using % Daily Value', dv: 'from % Daily Value', check: 'check this one', calc: 'calculated from protein, carbs and fat' };
  document.getElementById('label-found').innerHTML = `<table class="tbl label-res"><tbody>
    <tr><td>Serving size</td><td colspan="2"><input name="serving" value="${esc(v.serving || '')}" data-in="labelEdit" placeholder="—"></td></tr>
    ${NUTRIENTS.map(n => `<tr class="${fl[n.key] === 'check' ? 'lr-check' : ''}"><td>${n.label}${fl[n.key] ? `<small class="lr-note">${note[fl[n.key]]}</small>` : ''}</td>
      <td class="num"><input type="number" inputmode="decimal" step="any" min="0" name="${n.key}" value="${v[n.key] ?? ''}" placeholder="—" data-in="labelEdit"></td><td class="muted small">${n.unit}</td></tr>`).join('')}
  </tbody></table>
  <div class="row-end"><button class="btn ghost" data-act="scanLabel">Retake</button><button class="btn primary" data-act="useLabel">Use these values</button></div>`;
}
I.labelEdit = el => { if (!SCAN.labelVals) return; const k = el.name; SCAN.labelVals[k] = k === 'serving' ? el.value : (el.value === '' ? undefined : +el.value); if (SCAN.labelVals._flags) delete SCAN.labelVals._flags[k]; el.closest('tr')?.classList.remove('lr-check'); };
A.useLabel = async () => {
  const keep = S.ui.foodDraft?.name ? { name: S.ui.foodDraft.name } : {};
  const vals = Object.fromEntries(Object.entries(SCAN.labelVals).filter(([k, x]) => k !== '_flags' && x !== undefined && x !== ''));
  fillFoodDraft({ ...keep, ...vals }); await closeScanner(); toast('Label values filled in — name it, check, then Add.');
};

// --- parser: tolerant of common OCR slips, cross-checked with %DV and calorie math ---
const LABEL_ROWS = [
  ['calories', /\bcal[o0]r[i1l]es\b/],
  ['satFat', /\bsat(?:urated)?\.?\s*fat/],
  ['transFat', /\btrans\.?\s*fat/],
  ['fat', /\btotal\s*fat|^\s*fat\b/],
  ['cholesterol', /\bchol[eo]st(?:erol|\.)?/],
  ['sodium', /\bsod[i1l]um/],
  ['fiber', /\b(?:dietary\s*)?fi(?:b|8)er/],
  ['addedSugar', /\badded\s*sugars?|\bincl(?:udes|\.)?\s*\S*\s*added/],
  ['sugar', /\b(?:total\s*)?sugars?\b/],
  ['carbs', /\b(?:total\s*)?carb(?:ohydrate|s|\.)?/],
  ['protein', /\bpr[o0]te[i1l]n/],
  ['vitD', /\bvit(?:amin|\.)?\s*d\b/],
  ['calcium', /\bcalc[i1l]um/],
  ['iron', /\b[i1lft]r[o0]n\b/],
  ['potassium', /\bpotas(?:sium|s\.?)?/],
];
const LABEL_UNIT = { calories: '', cholesterol: 'mg', sodium: 'mg', calcium: 'mg', iron: 'mg', potassium: 'mg', vitD: 'mcg' };
function cleanOCR(raw) {
  return raw.replace(/\r/g, '').split('\n').map(l => l.toLowerCase()
    .replace(/[|¦]/g, 'l').replace(/[‘’`´]/g, "'")
    .replace(/(\d)\s*[o](?=\d|\s*m?c?g\b|\s*%)/g, '$10').replace(/(^|\s)[o](?=\s*m?c?g\b)/g, '$10')                 // O → 0 next to numbers
    .replace(/(\d)[il](?=\d)/g, '$11').replace(/(^|\s)[il](?=\d)/g, '$11')                                             // l/I → 1 inside numbers
    .replace(/(\d)s(?=\d)/g, '$15').replace(/(\d),(\d{3})\b/g, '$1$2').replace(/(\d)\s?,\s?(\d)(?=\s*m?c?g)/g, '$1.$2') // S→5, 1,240 → 1240, 2,5g → 2.5g
    .replace(/\bm\s?g\b|\bmq\b|\brng\b/g, 'mg').replace(/(\d)\s?q\b/g, '$1g').replace(/\bmeg\b|\bµg\b|\bug\b/g, 'mcg'))
    .join('\n');
}
function parseLabel(raw) {
  const t = cleanOCR(raw);
  // split two-column labels: cut each line where another nutrient name starts
  const lines = [];
  for (const line of t.split('\n').map(x => x.trim()).filter(Boolean)) {
    const hits = [];
    for (const [, re] of LABEL_ROWS) { const g = new RegExp(re.source.replace(/^\^\\s\*/, '(?:^|\\s)'), 'g'); let m; while ((m = g.exec(line))) { hits.push([m.index, m.index + m[0].length]); if (!m[0].length) g.lastIndex++; } }
    hits.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const cuts = []; let end = -1; for (const [a, b] of hits) { if (a >= end) { cuts.push(a); end = b; } }
    const real = cuts.filter((c, i) => i === 0 || /\d|%/.test(line.slice(cuts[i - 1], c)));
    if (real.length < 2) { lines.push(line); continue; }
    if (real[0] > 0) lines.push(line.slice(0, real[0]).trim());
    real.forEach((c, i) => lines.push(line.slice(c, real[i + 1] ?? line.length).trim()));
  }
  const v = {}, flags = {}; v._flags = flags;
  const ss = t.match(/serving\s*size\s*[:.]?\s*([^\n]{2,40})/); if (ss) v.serving = ss[1].replace(/\s{2,}/g, ' ').trim();
  const used = new Set();
  for (const [key, re] of LABEL_ROWS) {
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      const L = lines[i], m = L.match(re); if (!m) continue;
      if (key === 'calories' && /from\s*fat|per\s*gram|2,?000\s*cal|diet/.test(L)) continue;
      if (key === 'fat' && /sat|trans/.test(L.slice(0, m.index + 12))) continue;
      if (key === 'sugar' && /added|alcohol/.test(L)) continue;
      if (key === 'carbs' && /per\s*gram/.test(L)) continue;
      let rest = L.slice(m.index + m[0].length);
      if (key === 'addedSugar') { const inc = L.match(/incl\S*\s*(\d+(?:\.\d+)?)\s*(?:g|9)?\s*added/); if (inc) rest = inc[1] + 'g ' + rest; }
      if (key === 'calories' && !/\d/.test(rest) && lines[i + 1] && /^\d{1,4}\b/.test(lines[i + 1])) rest = lines[i + 1]; // big calorie number on its own line
      const pct = (rest.match(/(\d{1,3})\s*%/) || [])[1]; const restNoPct = rest.replace(/\d{1,3}\s*%/g, ' ');
      const nm = restNoPct.match(/(?:less\s*than|<)?\s*(\d+(?:\.\d+)?)\s*(mcg|mg|g|9)?/);
      if (!nm && pct == null) continue;
      used.add(i);
      const unitWanted = LABEL_UNIT[key] ?? 'g';
      let val = nm ? parseFloat(nm[1]) : null; const unit = nm?.[2];
      // "8g" read as "89": a trailing 9 where a g belongs
      if (val != null && unitWanted === 'g' && !unit && /\d9$/.test(nm[1])) { val = parseFloat(nm[1].slice(0, -1)); flags[key] = 'fixed'; }
      else if (val != null && unitWanted === 'g' && unit === '9') { flags[key] = 'fixed'; }
      // cross-check with % Daily Value
      if (LABEL_DV[key] && pct != null) {
        const expect = +pct / 100 * LABEL_DV[key], ok = x => x != null && Math.abs(x - expect) <= Math.max(1.5, expect * 0.25) + LABEL_DV[key] * 0.01;
        if (!ok(val)) {
          const s = nm ? nm[1] : ''; const cands = [s.endsWith('9') ? parseFloat(s.slice(0, -1)) : null, s.length > 1 ? parseFloat(s.slice(0, -1) + '.' + s.slice(-1)) : null, val != null ? val / 10 : null].filter(x => x != null && isFinite(x));
          const hit = cands.find(ok);
          if (hit != null) { val = hit; flags[key] = 'fixed'; }
          else if (val == null || +pct > 0) { val = Math.round(expect * 10) / 10; flags[key] = val != null && nm ? 'check' : 'dv'; }
        }
      }
      if (val != null && isFinite(val)) v[key] = val;
      break;
    }
  }
  // plausibility: subcomponents can't exceed their parents
  if (v.satFat != null && v.fat != null && v.satFat > v.fat) flags.satFat = 'check';
  if (v.sugar != null && v.carbs != null && v.sugar > v.carbs) flags.sugar = 'check';
  if (v.fiber != null && v.carbs != null && v.fiber > v.carbs) flags.fiber = 'check';
  if (v.addedSugar != null && v.sugar != null && v.addedSugar > v.sugar) flags.addedSugar = 'check';
  // calories vs macros
  const a = atwater(v);
  if (a && (v.fat != null || v.carbs != null || v.protein != null)) {
    if (v.calories == null) { v.calories = Math.round(a / 5) * 5; flags.calories = 'calc'; }
    else if (macrosMismatch(v)) {
      const c = String(v.calories), alt = [c.length > 2 ? +c.slice(1) : null, c.length > 2 ? +c.slice(0, -1) : null].find(x => x && Math.abs(x - a) <= Math.max(30, 0.2 * a));
      if (alt) { v.calories = alt; flags.calories = 'fixed'; } else flags.calories = 'check';
    }
  }
  return v;
}
if (typeof module !== 'undefined') module.exports = { parseLabel, offCheck };
