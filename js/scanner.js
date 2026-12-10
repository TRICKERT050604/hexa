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
function offToNutrients(n) {
  const per = n['energy-kcal_serving'] != null || n['proteins_serving'] != null ? 'serving' : '100g';
  const g = k => { const v = n[`${k}_${per}`]; return v === '' || v == null || !isFinite(+v) ? null : +v; };
  const out = {}, put = (key, v, mult = 1, dec = 1) => { if (v != null) out[key] = Math.round(v * mult * 10 ** dec) / 10 ** dec; };
  put('calories', g('energy-kcal') ?? (g('energy') != null ? g('energy') / 4.184 : null), 1, 0);
  put('fat', g('fat')); put('satFat', g('saturated-fat')); put('transFat', g('trans-fat'));
  put('cholesterol', g('cholesterol'), 1000, 0); put('sodium', g('sodium'), 1000, 0);
  put('carbs', g('carbohydrates')); put('fiber', g('fiber')); put('sugar', g('sugars')); put('addedSugar', g('added-sugars'));
  put('protein', g('proteins')); put('vitD', g('vitamin-d'), 1e6); put('calcium', g('calcium'), 1000, 0); put('iron', g('iron'), 1000); put('potassium', g('potassium'), 1000, 0);
  return { n: out, per };
}
async function lookupBarcode(code) {
  code = String(code).replace(/\D/g, '');
  const lib = S.foodLibrary.find(f => f.code === code);
  if (lib) { fillFoodDraft({ name: lib.name, serving: lib.serving, code, ...lib.n }); await closeScanner(); toast(`Found in My Foods: ${lib.name}`); return; }
  scanStatus(`Barcode ${code} — looking it up…`);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,serving_size,nutriments`);
    const j = await r.json();
    if (j.status !== 1 || !j.product) { scanStatus(`Barcode ${code} isn’t in Open Food Facts. Try the label scanner, or enter it by hand.`, 'warn'); return; }
    const p = j.product; const { n, per } = offToNutrients(p.nutriments || {});
    const name = [p.brands?.split(',')[0]?.trim(), p.product_name].filter(Boolean).join(' ') || `Barcode ${code}`;
    fillFoodDraft({ name, serving: per === 'serving' ? (p.serving_size || '1 serving') : '100 g', code, ...n });
    await closeScanner();
    toast(`${name}${per === '100g' ? ' — values are per 100 g, adjust servings' : ''}. Check, then Add.`);
  } catch (e) { scanStatus('Lookup failed — check your connection.', 'warn'); }
}
function fillFoodDraft(vals) {
  S.ui.foodDraft = { servings: 1, lib: true, ...vals };
  S.ui.tab = 'nutrition'; save();
}

/* ---------- nutrition label OCR ---------- */
A.scanLabel = () => {
  SCAN.active = true;
  document.getElementById('modal').innerHTML = scanShell('Scan nutrition label', `
    <p class="muted small">Snap the Nutrition Facts panel straight-on, in good light, filling the frame. Text is read on your device.</p>
    <label class="btn primary full big">📷 Take or choose photo<input type="file" accept="image/*" capture="environment" data-ch="labelPhoto" hidden></label>
    <img id="label-preview" class="label-preview" alt="" hidden>
    <p id="scan-status" class="scan-status"></p><div id="label-found"></div>`);
};
C.labelPhoto = async el => {
  const f = el.files[0]; if (!f) return;
  const img = document.getElementById('label-preview'); img.src = URL.createObjectURL(f); img.hidden = false;
  scanStatus('Loading text reader (first time takes a few seconds)…');
  try {
    await loadScript(LIBS.ocr);
    const res = await Tesseract.recognize(f, 'eng', { logger: m => { if (m.status === 'recognizing text') scanStatus(`Reading label… ${Math.round(m.progress * 100)}%`); } });
    const vals = parseLabel(res.data.text);
    const keys = Object.keys(vals).filter(k => k !== 'serving');
    if (!keys.length) { scanStatus('Couldn’t read any values. Try a sharper, straighter photo.', 'warn'); return; }
    SCAN.labelVals = vals;
    scanStatus(`Read ${keys.length} values — double-check them, OCR can misread digits.`, 'ok');
    document.getElementById('label-found').innerHTML = `<table class="tbl"><tbody>${vals.serving ? `<tr><td>Serving size</td><td class="num">${esc(vals.serving)}</td></tr>` : ''}${NUTRIENTS.filter(n => vals[n.key] != null).map(n => `<tr><td>${n.label}</td><td class="num">${fmtN(vals[n.key], 1)} ${n.unit}</td></tr>`).join('')}</tbody></table>
      <div class="row-end"><button class="btn primary" data-act="useLabel">Use these values</button></div>`;
  } catch (e) { scanStatus(e.message || 'Reading failed.', 'warn'); }
};
A.useLabel = async () => {
  const keep = S.ui.foodDraft?.name ? { name: S.ui.foodDraft.name } : {};
  fillFoodDraft({ ...keep, ...SCAN.labelVals }); await closeScanner(); toast('Label values filled in — name it, check, then Add.');
};
function parseLabel(raw) {
  let t = raw.replace(/\r/g, '').replace(/[|]/g, 'l')
    .replace(/(\d)[oO]/g, '$10').replace(/\b[oO](?=\s?m?g\b)/g, '0').replace(/(\d)[lI](?=\d)/g, '$11').replace(/(\d),(\d)/g, '$1$2');
  const v = {}; const grab = (key, re) => { const m = t.match(re); if (m) { const n = parseFloat(m[1]); if (isFinite(n)) v[key] = n; } };
  const ss = t.match(/serving\s*size\s*[:.]?\s*([^\n]{2,40})/i); if (ss) v.serving = ss[1].trim();
  grab('calories', /calories[^\d\n]{0,12}(\d{1,4})/i);
  grab('fat', /total\s*fat\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('satFat', /sat(?:urated)?\.?\s*fat\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('transFat', /trans\s*fat\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('cholesterol', /cholest(?:erol)?\.?\s*(?:less\s*than\s*)?(\d+(?:\.\d+)?)\s*mg/i);
  grab('sodium', /sodium\s*(\d+(?:\.\d+)?)\s*mg/i);
  grab('carbs', /total\s*carb(?:ohydrate)?s?\.?\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('fiber', /(?:dietary\s*)?fiber\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('sugar', /total\s*sugars?\s*(\d+(?:\.\d+)?)\s*g/i); if (v.sugar == null) grab('sugar', /\bsugars?\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('addedSugar', /includes\s*(\d+(?:\.\d+)?)\s*g\s*added/i); if (v.addedSugar == null) grab('addedSugar', /added\s*sugars?\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('protein', /protein\s*(\d+(?:\.\d+)?)\s*g/i);
  grab('vitD', /vit(?:amin)?\.?\s*d\s*(\d+(?:\.\d+)?)\s*(?:mcg|µg|ug)/i);
  grab('calcium', /calcium\s*(\d+(?:\.\d+)?)\s*mg/i);
  grab('iron', /iron\s*(\d+(?:\.\d+)?)\s*mg/i);
  grab('potassium', /potas(?:sium)?\.?\s*(\d+(?:\.\d+)?)\s*mg/i);
  return v;
}
