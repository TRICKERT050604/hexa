'use strict';
/* ============================================================
   Barcode scanner (camera or photo → Open Food Facts lookup)
   Nutrition-label scanner (photo → on-device OCR → label fields)
   Libraries load only when a scanner is opened.
   ============================================================ */
const SCAN = { active: false, qr: null };
const LIBS = {
  qr: 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
  ocr: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
};
const loaded = {};
function loadScript(src) {
  return loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load scanner library — are you online?')); }; document.head.appendChild(s);
  }));
}
const scanStatus = (msg, cls = '') => { const el = document.getElementById('scan-status'); if (el) { el.textContent = msg; el.className = 'scan-status ' + cls; } };

function scanShell(title, body) {
  return `<div class="overlay"><div class="modal scan" data-stop="1"><div class="card-h"><h3>${title}</h3><button class="x" data-act="closeScan" aria-label="Close">×</button></div>${body}</div></div>`;
}
async function closeScanner() {
  if (SCAN.qr) { try { await SCAN.qr.stop(); } catch (e) { /* not running */ } try { SCAN.qr.clear(); } catch (e) { } SCAN.qr = null; }
  SCAN.active = false; document.getElementById('modal').innerHTML = ''; render();
}
A.closeScan = () => closeScanner();

/* ---------- barcode ---------- */
A.scanBarcode = async () => {
  SCAN.active = true;
  document.getElementById('modal').innerHTML = scanShell('Scan barcode', `
    <div id="scan-reader" class="scan-reader"></div><div id="scan-file-tmp" hidden></div>
    <p id="scan-status" class="scan-status">Starting camera…</p>
    <div class="add-row"><input id="scan-code" inputmode="numeric" placeholder="…or type the barcode digits" data-enter="lookupCode"><button class="btn" data-act="lookupCode">Look up</button></div>
    <label class="btn ghost full">Scan from a photo instead<input type="file" accept="image/*" data-ch="scanPhoto" hidden></label>
    <p class="muted small">Looks the product up in Open Food Facts (only the barcode number is sent). Foods you've saved with a barcode work offline.</p>`);
  try {
    await loadScript(LIBS.qr);
    const F = Html5QrcodeSupportedFormats;
    SCAN.qr = new Html5Qrcode('scan-reader', { formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128], experimentalFeatures: { useBarCodeDetectorIfSupported: true }, verbose: false });
    await SCAN.qr.start({ facingMode: 'environment' }, { fps: 12, qrbox: (w, h) => ({ width: Math.floor(Math.min(w * 0.85, 320)), height: Math.floor(Math.min(h * 0.5, 150)) }) },
      code => { if (!SCAN.busy) { SCAN.busy = true; lookupBarcode(code).finally(() => { SCAN.busy = false; }); } }, () => {});
    scanStatus('Point the camera at the barcode.');
  } catch (e) {
    scanStatus(`Camera unavailable (${e.message || e}). Type the digits or use a photo — on iPhone the camera needs the HTTPS version of the app.`, 'warn');
  }
};
A.lookupCode = () => { const v = (document.getElementById('scan-code').value || '').replace(/\D/g, ''); if (v.length < 6) { scanStatus('That doesn’t look like a barcode.', 'warn'); return; } lookupBarcode(v); };
C.scanPhoto = async el => {
  const f = el.files[0]; if (!f) return; scanStatus('Reading barcode from photo…');
  try { await loadScript(LIBS.qr); const q = new Html5Qrcode('scan-file-tmp'); const code = await q.scanFile(f, false); q.clear(); lookupBarcode(code); }
  catch (e) { scanStatus('No barcode found in that photo. Try closer and straight-on.', 'warn'); }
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
