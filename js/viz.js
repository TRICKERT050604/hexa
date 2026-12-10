'use strict';
/* ============================================================
   Visuals: rings, hexagon, wireframe body, line charts
   ============================================================ */

const RING_DEF = [
  { k: 'calories', label: 'Calories', unit: 'kcal', cls: 'cal' },
  { k: 'protein', label: 'Protein', unit: 'g', cls: 'pro' },
  { k: 'carbs', label: 'Carbs', unit: 'g', cls: 'carb' },
  { k: 'fat', label: 'Fat', unit: 'g', cls: 'fat' },
];

function ringsSVG(t, size = 220) {
  const g = nutGoals(); const sw = 17, gap = 4; const c = size / 2;
  let out = `<svg class="rings" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Nutrition rings">`;
  RING_DEF.forEach((d, i) => {
    const r = c - sw / 2 - 2 - i * (sw + gap); const C = 2 * Math.PI * r;
    const goal = num(g[d.k]) || 0; const p = goal ? (t[d.k] || 0) / goal : 0;
    const a1 = Math.min(p, 1), a2 = p > 1 ? Math.min(p - 1, 1) : 0;
    out += `<circle cx="${c}" cy="${c}" r="${r}" class="ring-track r-${d.cls}" stroke-width="${sw}"/>`;
    if (a1 > 0) out += `<circle cx="${c}" cy="${c}" r="${r}" class="ring-arc r-${d.cls}" stroke-width="${sw}" stroke-dasharray="${C * a1} ${C}" transform="rotate(-90 ${c} ${c})"/>`;
    if (a2 > 0) out += `<circle cx="${c}" cy="${c}" r="${r}" class="ring-over" stroke-width="${sw - 7}" stroke-dasharray="${C * a2} ${C}" transform="rotate(-90 ${c} ${c})"/>`;
  });
  return out + '</svg>';
}

function ringsBlock(date, size = 210) {
  const t = dayTotals(date); const g = nutGoals();
  const legend = RING_DEF.map(d => {
    const v = t[d.k] || 0, goal = num(g[d.k]); const diff = goal ? v - goal : null;
    const tag = goal == null ? '' : diff > goal * 0.05 ? `<span class="tag over">+${fmtN(diff)} over</span>` : diff < -goal * 0.05 ? `<span class="tag under">${fmtN(-diff)} left</span>` : `<span class="tag ok">on target</span>`;
    return `<div class="rl"><i class="dot r-${d.cls}"></i><div><b>${d.label}</b><span>${fmtN(v)} / ${goal ? fmtN(goal) : '—'} ${d.unit}</span></div>${tag}</div>`;
  }).join('');
  const blocked = !g._auto && S.nutritionAuto !== false && S.goals.some(x => x.metric === 'weight' || x.metric === 'bodyFat');
  const src = g._auto ? `<button class="link small ring-src" data-act="tab" data-tab="nutrition">◎ Targets set from your ${esc(metricInfo(autoNow().goal.metric).label.toLowerCase())} goal</button>`
    : blocked ? `<div class="ring-src warn small"><b>Not using your goal yet:</b> ${autoBlockers().join(' ')}</div>` : '';
  return `<div class="rings-wrap">${ringsSVG(t, size)}<div class="ring-legend">${legend}${src}</div></div>`;
}

/* ---------- Hexagon stat spread ---------- */
function hexPoint(c, r, i) { const a = (-90 + i * 60) * Math.PI / 180; return [c + r * Math.cos(a), c + r * Math.sin(a)]; }
function hexSVG(scores, prev, size = 340) {
  const c = size / 2, R = size * 0.34; const poly = rs => rs.map((r, i) => hexPoint(c, r, i).map(v => v.toFixed(1)).join(',')).join(' ');
  const rad = sc => R / 2 * clamp(sc || 0, 0, 2);
  let o = `<svg class="hex" viewBox="0 0 ${size} ${size}" role="img" aria-label="Strength hexagon">
    <defs><filter id="hglow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
  for (const f of [0.25, 0.75]) o += `<polygon points="${poly(Array(6).fill(R * f))}" class="hx-minor"/>`;
  o += `<polygon points="${poly(Array(6).fill(R))}" class="hx-outer"/>`;
  o += `<polygon points="${poly(Array(6).fill(R / 2))}" class="hx-avg"/>`;
  for (let i = 0; i < 6; i++) { const [x, y] = hexPoint(c, R, i); o += `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" class="hx-spoke"/>`; }
  if (prev) o += `<polygon points="${poly(GROUPS.map(g => rad(prev[g].sc)))}" class="hx-prev"/>`;
  o += `<g filter="url(#hglow)"><polygon points="${poly(GROUPS.map(g => rad(scores[g].sc)))}" class="hx-you"/>`;
  GROUPS.forEach((g, i) => { const [x, y] = hexPoint(c, rad(scores[g].sc), i); o += `<circle cx="${x}" cy="${y}" r="3.5" class="hx-vtx"/>`; });
  o += `</g><circle cx="${c}" cy="${c}" r="4" class="hx-core"/>`;
  GROUPS.forEach((g, i) => {
    const [x, y] = hexPoint(c, R + 30, i); const sc = scores[g].sc;
    o += `<text x="${x}" y="${y - 4}" class="hx-lbl">${GROUP_LABEL[g].toUpperCase()}</text><text x="${x}" y="${y + 11}" class="hx-val">${sc ? Math.round(sc * 100) + '%' : '—'}</text>`;
  });
  const mid = r => { const a = -60 * Math.PI / 180, ap = r * 0.866; return [c + ap * Math.cos(a), c + ap * Math.sin(a)]; };
  const [ax, ay] = mid(R / 2); o += `<text x="${ax + 4}" y="${ay - 3}" class="hx-tag">AVG</text>`;
  const [ox, oy] = mid(R); o += `<text x="${ox + 4}" y="${oy - 3}" class="hx-tag">2×</text>`;
  return o + '</svg>';
}

/* ---------- Wireframe body ----------
   Figure built on classical proportions (~7.5 heads tall); widths come from the
   measured circumferences. Each part is a filled outline so overlapping parts
   (arms over torso, torso over hips) hide what's behind, with clipped contour rings. */
const P = p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
function curveSegs(pts) { // Catmull-Rom → cubic segments, continuing from pts[0]
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${P([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${P([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${P(p2)}`;
  }
  return d;
}
function catmull(pts) { return pts.length < 2 ? '' : `M${P(pts[0])}` + curveSegs(pts); }
function outlinePath(st, top, bottom, crotch) {
  const L = st.map(s => [s.x - s.w / 2, s.y]), R = st.map(s => [s.x + s.w / 2, s.y]).reverse();
  const b = st[st.length - 1], t = st[0];
  let d = `M${P(L[0])}` + curveSegs(L);
  if (bottom === 'round') d += ` Q${P([b.x, b.y + b.w * 0.8])} ${P(R[0])}`;
  else if (bottom === 'v') d += ` Q${P([b.x - b.w * 0.18, b.y + crotch * 0.7])} ${P([b.x, b.y + crotch])} Q${P([b.x + b.w * 0.18, b.y + crotch * 0.7])} ${P(R[0])}`;
  else d += ` L${P(R[0])}`;
  d += curveSegs(R);
  if (top === 'round') d += ` Q${P([t.x, t.y - t.w * 0.42])} ${P(L[0])}`;
  return d + ' Z';
}
let WF_ID = 0;
const ABS_VISIBLE_BF = 15; // body fat % below which ab definition lines appear
function wfPart(st, { top = 'flat', bottom = 'flat', crotch = 0, step = 11, mer = [-0.8, -0.45, 0, 0.45, 0.8], extra = '' } = {}) {
  const id = `wfc${WF_ID++}`; const d = outlinePath(st, top, bottom, crotch);
  let rings = '';
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1]; const n = Math.max(1, Math.round((b.y - a.y) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, w = a.w + (b.w - a.w) * t;
      const rx = w / 2 + 1, ry = Math.max(1.4, w * 0.12);
      rings += `<path d="M${(x - rx).toFixed(1)},${y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0 1 ${(x + rx).toFixed(1)},${y.toFixed(1)}" class="wf-back"/>`
            + `<path d="M${(x - rx).toFixed(1)},${y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0 0 ${(x + rx).toFixed(1)},${y.toFixed(1)}" class="wf-ring"/>`;
    }
  }
  const ext = [{ ...st[0], y: st[0].y - st[0].w }, ...st, { ...st[st.length - 1], y: st[st.length - 1].y + st[st.length - 1].w }];
  for (const s of mer) rings += `<path d="${catmull(ext.map(p => [p.x + p.w / 2 * s, p.y + p.w * 0.12 * Math.sqrt(1 - s * s)]))}" class="wf-mer"/>`;
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" class="wf-fill"/><g clip-path="url(#${id})">${rings}${extra}</g><path d="${d}" class="wf-edge"/>`;
}
function bodySVG() {
  WF_ID = 0;
  const sex = S.profile.sex === 'female' ? 'female' : 'male', fem = sex === 'female'; const D = DEFAULT_BODY[sex];
  const M = {}, measured = {};
  for (const k of Object.keys(D)) { const m = latestMeasure(k); M[k] = m ? m.value : D[k]; measured[k] = !!m; }
  const Hin = S.profile.heightIn || 70; const W = 440, top = 14, usable = 548, H = top + usable + 12;
  const ppi = usable / Hin, hu = Hin / 7.5, cx = W / 2;
  const Y = u => top + u * hu * ppi; const X = inch => inch * ppi; const PI = Math.PI;
  // front-view widths (inches) from circumferences
  const male = !fem;
  const neckW = M.neck / PI * (male ? 1.02 : 0.95), headW = M.head / PI * 0.86, chestW = M.chest / PI, waistW = M.waist / PI * (male ? 1.0 : 1.08), hipW = M.hips / PI * (male ? 1.05 : 1.13);
  const upper = Math.max(M.biceps, M.triceps), upperW = upper / PI * (male ? 1.0 : 0.95), deltW = upper / PI * (male ? 1.32 : 1.25);
  const foreW = M.forearm / PI * (male ? 1.04 : 1), wristW = M.wrist / PI * 1.1, thighW = M.thighs / PI * (male ? 1.0 : 0.95), calfW = M.calves / PI;
  const kneeW = calfW * 0.84, ankleW = wristW * 1.2, footW = fem ? 3.3 : 3.9;
  const shM = latestMeasure('shoulders'); measured.shoulders = !!shM;
  const shoulderW = shM ? clamp(shM.value / 2.6, hipW * 0.85, M.chest * 0.62) : Math.max(M.chest * (fem ? 0.41 : 0.48), hipW * 1.05), acro = shoulderW - deltW * (male ? 0.8 : 0.85);
  M.shoulders = shM ? shM.value : shoulderW * 2.6;
  const lerp = (a, b, t) => a + (b - a) * t;
  const interp = (arr, u) => { for (let i = 0; i < arr.length - 1; i++) if (u <= arr[i + 1][0]) return lerp(arr[i][1], arr[i + 1][1], clamp((u - arr[i][0]) / (arr[i + 1][0] - arr[i][0]), 0, 1)); return arr[arr.length - 1][1]; };
  const torsoSt = male
    ? [[0.85, neckW], [1.1, neckW * 1.06], [1.22, lerp(neckW, acro, 0.45)], [1.37, lerp(neckW, acro, 0.86)], [1.47, acro], [1.75, Math.max(chestW * 1.14, acro * 0.95)],
       [2.05, chestW * 1.04], [2.45, lerp(chestW, waistW, 0.55)], [2.95, waistW], [3.3, hipW * 0.97], [3.55, hipW]]
    : [[0.85, neckW], [1.12, neckW * 1.04], [1.3, lerp(neckW, acro, 0.55)], [1.45, acro], [1.7, Math.max(chestW * 1.06, acro * 0.92)],
       [2.05, chestW], [2.5, lerp(chestW, waistW, 0.45)], [2.95, waistW], [3.3, hipW * 0.95], [3.55, hipW]];
  const tx = inch => (cx + X(inch)).toFixed(1), ty = u => Y(u).toFixed(1);
  const torsoHalf = u => { for (let i = 0; i < torsoSt.length - 1; i++) { const [a, wa] = torsoSt[i], [b, wb] = torsoSt[i + 1]; if (u >= a && u <= b) return lerp(wa, wb, (u - a) / (b - a)) / 2; } return hipW / 2; };
  const tube = (arr, xf) => arr.map(([u, w]) => ({ x: cx + X(xf(u)), y: Y(u), w: X(w) }));

  let o = `<svg class="wf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wireframe body">`;
  o += `<g class="wf-grid">`; for (let y = top; y <= top + usable; y += 27) o += `<line x1="0" x2="${W}" y1="${y}" y2="${y}"/>`; o += `</g>`;
  // legs (drawn first; torso covers their tops)
  const thighC = Math.max(thighW / 2, hipW / 4), kneeC = Math.max(kneeW / 2 + 0.45, thighC * 0.72), calfC = Math.max(calfW / 2 + 0.45, kneeC), ankleC = Math.max(ankleW / 2 + 0.8, kneeC * 0.92);
  const legX = [[3.4, hipW / 4], [3.55, hipW / 4], [3.95, thighC], [4.6, lerp(thighC, kneeC, 0.55)], [5.45, kneeC], [5.9, calfC], [6.5, lerp(calfC, ankleC, 0.6)], [7.05, ankleC], [7.5, ankleC + 0.55]];
  const legXf = u => { for (let i = 0; i < legX.length - 1; i++) if (u <= legX[i + 1][0]) return lerp(legX[i][1], legX[i + 1][1], (u - legX[i][0]) / (legX[i + 1][0] - legX[i][0])); return legX[legX.length - 1][1]; };
  const legSt = male
    ? [[3.4, hipW / 2], [3.55, hipW / 2], [3.95, thighW * 1.03], [4.3, thighW * 0.97], [4.75, thighW * 0.82], [5.2, kneeW * 1.1], [5.45, kneeW], [5.75, calfW * 1.02], [6.0, calfW * 0.97], [6.45, calfW * 0.74], [6.9, ankleW * 1.05], [7.08, ankleW], [7.3, ankleW * 1.15], [7.43, footW], [7.5, footW * 0.98]]
    : [[3.4, hipW / 2], [3.55, hipW / 2], [3.95, thighW], [4.6, thighW * 0.83], [5.2, kneeW * 1.08], [5.45, kneeW], [5.9, calfW], [6.45, calfW * 0.76], [6.9, ankleW * 1.05], [7.08, ankleW], [7.3, ankleW * 1.15], [7.43, footW], [7.5, footW * 0.98]];
  const legs = [-1, 1].map(s => tube(legSt, u => s * legXf(u)));
  [-1, 1].forEach((s, i) => {
    let ex = '';
    if (male) { // quads, teardrop, kneecap
      const at = u => ({ x: cx + s * X(legXf(u)), w: X(interp(legSt, u)) });
      const a = at(3.95), b = at(4.5), c = at(5.08), k = at(5.32);
      ex += `<path d="M${(a.x + s * a.w * 0.12).toFixed(1)},${ty(3.9)} Q${(b.x + s * b.w * 0.02).toFixed(1)},${ty(4.5)} ${(c.x - s * c.w * 0.06).toFixed(1)},${ty(5.08)}" class="wf-def"/>`;
      ex += `<path d="M${(b.x - s * b.w * 0.47).toFixed(1)},${ty(4.45)} Q${(c.x - s * c.w * 0.4).toFixed(1)},${ty(5.12)} ${(c.x + s * c.w * 0.04).toFixed(1)},${ty(5.1)}" class="wf-def"/>`;
      ex += `<ellipse cx="${k.x.toFixed(1)}" cy="${ty(5.32)}" rx="${(k.w * 0.2).toFixed(1)}" ry="${(hu * ppi * 0.08).toFixed(1)}" class="wf-def"/>`;
      const cc = at(5.8); ex += `<path d="M${(cc.x - cc.w * 0.05).toFixed(1)},${ty(5.62)} Q${(cc.x - cc.w * 0.02).toFixed(1)},${ty(5.95)} ${(cc.x + s * cc.w * 0.12).toFixed(1)},${ty(6.25)}" class="wf-def"/>`;
    }
    o += wfPart(legs[i], { step: 12, extra: ex });
  });
  // torso + neck
  const torso = tube(torsoSt, () => 0);
  let tdef = '';
  const bfNow = latestMeasure('bodyFat')?.value; const showAbs = bfNow != null && bfNow < ABS_VISIBLE_BF;
  if (male) {
    for (const s of [-1, 1]) {
      tdef += `<path d="M${tx(s * neckW * 0.4)},${ty(1.27)} Q${tx(s * acro * 0.24)},${ty(1.33)} ${tx(s * acro * 0.46)},${ty(1.35)}" class="wf-def"/>`; // clavicle
      tdef += `<path d="M${tx(s * chestW * 0.53)},${ty(1.72)} C${tx(s * chestW * 0.52)},${ty(2.1)} ${tx(s * chestW * 0.3)},${ty(2.24)} ${tx(s * chestW * 0.04)},${ty(2.13)}" class="wf-def"/>`; // pec
      if (showAbs) tdef += `<path d="M${tx(s * chestW * 0.2)},${ty(2.2)} C${tx(s * waistW * 0.33)},${ty(2.5)} ${tx(s * waistW * 0.3)},${ty(2.95)} ${tx(s * waistW * 0.12)},${ty(3.28)}" class="wf-def"/>`; // rectus edge
      if (showAbs) for (const yy of [2.42, 2.68, 2.94]) tdef += `<path d="M${tx(s * waistW * 0.02)},${ty(yy)} Q${tx(s * waistW * 0.15)},${ty(yy - 0.05)} ${tx(s * waistW * 0.29)},${ty(yy + 0.01)}" class="wf-def"/>`; // abs
      if (showAbs) tdef += `<path d="M${tx(s * waistW * 0.42)},${ty(2.9)} Q${tx(s * hipW * 0.27)},${ty(3.32)} ${tx(s * hipW * 0.07)},${ty(3.66)}" class="wf-def"/>`; // V-line
      for (const yy of [2.2, 2.38]) tdef += `<path d="M${tx(s * chestW * 0.5)},${ty(yy)} L${tx(s * chestW * 0.4)},${ty(yy + 0.06)}" class="wf-def faint"/>`; // serratus
    }
    tdef += `<path d="M${tx(0)},${ty(1.45)} L${tx(0)},${ty(2.12)}" class="wf-def"/>`; // sternum
    if (showAbs) tdef += `<path d="M${tx(0)},${ty(2.2)} L${tx(0)},${ty(3.2)}" class="wf-def"/>`; // linea alba
  }
  o += wfPart(torso, { bottom: 'v', crotch: X(hu * 0.2), mer: male ? [-0.9, -0.62, 0.62, 0.9] : [-0.85, -0.55, -0.25, 0, 0.25, 0.55, 0.85], extra: tdef });
  // head
  const hh = hu * ppi, hw = X(headW), y0 = top; const hp = (fx, fy) => [cx + hw * fx, y0 + hh * fy];
  const half = male
    ? s => [hp(0.3 * s, 0), hp(0.5 * s, 0.14), hp(0.5 * s, 0.42), hp(0.5 * s, 0.62), hp(0.47 * s, 0.74), hp(0.43 * s, 0.84), hp(0.34 * s, 0.95), hp(0.18 * s, 1.0), hp(0, 1.0)]
    : s => [hp(0.28 * s, 0), hp(0.5 * s, 0.15), hp(0.5 * s, 0.42), hp(0.5 * s, 0.6), hp(0.42 * s, 0.73), hp(0.34 * s, 0.84), hp(0.25 * s, 0.94), hp(0.13 * s, 1.0), hp(0, 1.0)];
  const R = half(1), Lh = half(-1);
  const headD = `M${P(hp(0, 0))} C${P(R[0])} ${P(R[1])} ${P(R[2])} C${P(R[3])} ${P(R[4])} ${P(R[5])} C${P(R[6])} ${P(R[7])} ${P(R[8])} C${P(Lh[7])} ${P(Lh[6])} ${P(Lh[5])} C${P(Lh[4])} ${P(Lh[3])} ${P(Lh[2])} C${P(Lh[1])} ${P(Lh[0])} ${P(hp(0, 0))} Z`;
  let hr = ''; for (let f = 0.1; f < 1; f += 0.09) hr += `<ellipse cx="${cx}" cy="${y0 + hh * f}" rx="${hw / 2 + 1}" ry="${hw * 0.1}" class="wf-ring"/>`;
  for (const r of [0, 0.17, 0.34]) hr += r ? `<ellipse cx="${cx}" cy="${y0 + hh * 0.5}" rx="${hw * r}" ry="${hh * 0.6}" class="wf-mer"/>` : `<line x1="${cx}" x2="${cx}" y1="${y0}" y2="${y0 + hh}" class="wf-mer"/>`;
  o += `<clipPath id="wfhead"><path d="${headD}"/></clipPath><path d="${headD}" class="wf-fill"/><g clip-path="url(#wfhead)">${hr}</g><path d="${headD}" class="wf-edge"/>`;
  for (const s of [-1, 1]) o += `<path d="M${P(hp(0.49 * s, 0.4))} C${P(hp(0.6 * s, 0.38))} ${P(hp(0.6 * s, 0.6))} ${P(hp(0.47 * s, 0.6))}" class="wf-edge thin"/>`;
  // arms + hands (drawn last, over the torso)
  const x0 = shoulderW / 2 - deltW / 2;
  const needElbow = waistW / 2 + foreW / 2 + 0.5, needHand = hipW / 2 + wristW * 0.72 + 0.35;
  const slope = Math.max(0.3, (needElbow - x0) / (2.95 - 1.5), (needHand - x0) / (4.2 - 1.5));
  const armX = u => u <= 1.5 ? x0 : x0 + (u - 1.5) * slope;
  const armSt = male
    ? [[1.38, deltW * 0.72], [1.5, deltW], [1.72, deltW * 0.95], [1.95, upperW * 1.02], [2.15, upperW * 1.05], [2.5, upperW * 0.82], [2.75, foreW * 0.84], [2.98, foreW * 1.04], [3.4, foreW * 0.78], [3.78, wristW]]
    : [[1.4, deltW * 0.7], [1.52, deltW * 0.98], [1.8, deltW * 0.92], [2.1, upperW], [2.5, upperW * 0.86], [2.78, foreW * 0.82], [3.05, foreW], [3.45, foreW * 0.8], [3.78, wristW]];
  const handSt = [[3.76, wristW], [3.92, wristW * 1.28], [4.15, wristW * 1.3], [4.35, wristW * 1.18], [4.55, wristW * 0.92]];
  const arms = [-1, 1].map(s => tube(armSt, u => s * armX(u)));
  const hands = [-1, 1].map(s => tube(handSt, u => s * armX(u)));
  [0, 1].forEach(i => {
    let ex = '';
    if (male) { // deltoid cap, biceps, elbow crease
      const s = i ? 1 : -1, at = u => ({ x: cx + s * X(armX(u)), w: X(interp(armSt, u)) });
      const a = at(1.58), b = at(1.98), c = at(1.68);
      ex += `<path d="M${(a.x - s * a.w * 0.5).toFixed(1)},${ty(1.58)} Q${(b.x - s * b.w * 0.05).toFixed(1)},${ty(2.02)} ${(c.x + s * c.w * 0.5).toFixed(1)},${ty(1.72)}" class="wf-def"/>`;
      const d = at(2.2); ex += `<path d="M${(d.x - s * d.w * 0.15).toFixed(1)},${ty(1.98)} Q${(d.x + s * d.w * 0.12).toFixed(1)},${ty(2.25)} ${(d.x - s * d.w * 0.05).toFixed(1)},${ty(2.62)}" class="wf-def faint"/>`;
      const e = at(2.72); ex += `<path d="M${(e.x - e.w * 0.3).toFixed(1)},${ty(2.7)} Q${e.x.toFixed(1)},${ty(2.77)} ${(e.x + e.w * 0.3).toFixed(1)},${ty(2.7)}" class="wf-def"/>`;
    }
    o += wfPart(arms[i], { top: 'round', step: 10, extra: ex }); o += wfPart(hands[i], { bottom: 'round', step: 9, mer: [-0.6, -0.2, 0.2, 0.6] }); });
  // callouts (labels nudged apart so they never overlap)
  const calls = [];
  const call = (label, key, x, y, side) => calls.push({ label, key, x, y, side });
  const at = (st, u) => { const y = Y(u); for (let i = 0; i < st.length - 1; i++) { const p = st[i], q = st[i + 1]; if (y >= p.y && y <= q.y) { const t = (y - p.y) / (q.y - p.y || 1); return { x: lerp(p.x, q.x, t), y, w: lerp(p.w, q.w, t) }; } } return st[0]; };
  call('HEAD', 'head', cx + hw / 2, y0 + hh * 0.45, 1);
  call('NECK', 'neck', cx - X(neckW) / 2, Y(1.05), -1);
  call('SHOULDERS', 'shoulders', cx + X(shoulderW) / 2, Y(1.5), 1);
  call('CHEST', 'chest', cx - X(chestW) * 0.22, Y(2.0), -1);
  { const p = at(arms[0], 2.5); call('TRICEPS', 'triceps', p.x - p.w / 2, p.y, -1); }
  call('WAIST', 'waist', cx - X(waistW) / 2, Y(2.95), -1);
  call('HIPS', 'hips', cx - X(hipW) / 2, Y(3.5), -1);
  { const p = at(legs[0], 5.9); call('CALF', 'calves', p.x - p.w / 2, p.y, -1); }
  { const p = at(arms[1], 2.1); call('BICEPS', 'biceps', p.x, p.y, 1); }
  { const p = at(arms[1], 3.05); call('FOREARM', 'forearm', p.x + p.w / 2, p.y, 1); }
  { const p = at(arms[1], 3.78); call('WRIST', 'wrist', p.x + p.w / 2, p.y, 1); }
  { const p = at(legs[1], 3.95); call('THIGH', 'thighs', p.x + p.w / 2, p.y + 14, 1); }
  for (const side of [-1, 1]) {
    const list = calls.filter(c => c.side === side).sort((a, b) => a.y - b.y); let last = -1e9;
    for (const c of list) { c.ly = Math.max(c.y, last + 32); last = c.ly; }
  }
  for (const c of calls) {
    const lx = c.side < 0 ? 12 : W - 12, ex = c.side < 0 ? 86 : W - 86, anchor = c.side < 0 ? 'start' : 'end';
    o += `<path d="M${c.x.toFixed(1)},${c.y.toFixed(1)} L${(ex + c.side * -14).toFixed(1)},${c.ly.toFixed(1)} L${ex},${c.ly.toFixed(1)}" class="wf-lead"/>
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="2.4" class="wf-pin"/>
      <text x="${lx}" y="${c.ly - 3}" text-anchor="${anchor}" class="wf-lbl">${c.label}</text>
      <text x="${lx}" y="${c.ly + 10}" text-anchor="${anchor}" class="wf-num ${measured[c.key] ? '' : 'est'}">${fmtN(M[c.key], 1)}″${measured[c.key] ? '' : ' est'}</text>`;
  }
  return o + '</svg>';
}

/* ---------- Line chart ---------- */
function niceStep(range, n = 4) {
  const raw = range / n; const mag = Math.pow(10, Math.floor(Math.log10(raw))); const f = raw / mag;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
}
/* o: {series:[{name,color,axis,points:[{date,value}]}], goals:[{value,axis,label}], height, fmtL, fmtR, empty} */
let CHARTS = [];
function lineChart(o) {
  if (!(o.series || []).some(s => s.points.length)) return `<div class="empty-chart">${esc(o.empty || 'No data yet')}</div>`;
  const id = CHARTS.push(o) - 1; return `<div class="chart-wrap" data-chart="${id}" style="min-height:${o.height || 240}px"></div>`;
}
function hydrateCharts() {
  document.querySelectorAll('[data-chart]').forEach(el => { const o = CHARTS[+el.dataset.chart]; if (o) { el.innerHTML = drawChart({ ...o, width: Math.max(260, Math.floor(el.clientWidth)) }); el.style.minHeight = ''; } });
}
let chartResizeT; window.addEventListener('resize', () => { clearTimeout(chartResizeT); chartResizeT = setTimeout(hydrateCharts, 120); });
function drawChart(o) {
  const series = (o.series || []).filter(s => s.points.length);
  const W = o.width || 720, H = o.height || 240; const goals = o.goals || [];
  const hasR = series.some(s => s.axis === 'right'); const pl = 50, pr = hasR ? 50 : 18, pt = 14, pb = 28;
  const xOf = d => pd(d).getTime();
  let xs = series.flatMap(s => s.points.map(p => xOf(p.date))); if (o.xFrom) xs.push(xOf(o.xFrom)); if (o.xTo) xs.push(xOf(o.xTo));
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 3 * 864e5; x1 += 3 * 864e5; }
  const axes = {};
  for (const ax of ['left', 'right']) {
    const v = [...series.filter(s => (s.axis || 'left') === ax).flatMap(s => s.points.map(p => p.value)), ...goals.filter(g => (g.axis || 'left') === ax).map(g => g.value)];
    if (!v.length) continue;
    let a = Math.min(...v), b = Math.max(...v); if (o.zero) a = Math.min(a, 0);
    if (a === b) { a -= Math.abs(a) * 0.1 || 1; b += Math.abs(b) * 0.1 || 1; }
    const p = (b - a) * 0.08; a -= o.zero && a >= 0 ? 0 : p; b += p;
    const st = niceStep(b - a); a = Math.floor(a / st) * st; b = Math.ceil(b / st) * st;
    const ticks = []; for (let t = a; t <= b + st / 2; t += st) ticks.push(t);
    axes[ax] = { a, b, ticks };
  }
  const sx = x => pl + (x - x0) / (x1 - x0) * (W - pl - pr);
  const sy = (ax, y) => { const A = axes[ax] || axes.left || axes.right; return pt + (1 - (y - A.a) / (A.b - A.a)) * (H - pt - pb); };
  const fL = o.fmtL || (v => fmtN(v, 1)), fR = o.fmtR || (v => fmtN(v, 1));
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">`;
  const main = axes.left ? 'left' : 'right';
  for (const t of axes[main].ticks) { const y = sy(main, t); s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="c-grid"/>`; }
  if (axes.left) for (const t of axes.left.ticks) s += `<text x="${pl - 8}" y="${sy('left', t) + 4}" text-anchor="end" class="c-tick">${fL(t)}</text>`;
  if (axes.right) for (const t of axes.right.ticks) s += `<text x="${W - pr + 8}" y="${sy('right', t) + 4}" class="c-tick">${fR(t)}</text>`;
  const nT = Math.min(6, Math.max(2, Math.round((x1 - x0) / 864e5) + 1));
  for (let i = 0; i < nT; i++) { const x = x0 + (x1 - x0) * i / (nT - 1); const d = new Date(x);
    s += `<text x="${sx(x)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === nT - 1 ? 'end' : 'middle'}" class="c-tick">${d.getMonth() + 1}/${d.getDate()}</text>`; }
  if (o.today) { const tx = sx(xOf(o.today)); if (tx >= pl && tx <= W - pr) s += `<line x1="${tx}" x2="${tx}" y1="${pt}" y2="${H - pb}" class="c-today"/><text x="${tx + 4}" y="${pt + 10}" class="c-tick">today</text>`; }
  for (const g of goals) {
    const ax = g.axis || 'left'; if (!axes[ax]) continue; const y = sy(ax, g.value);
    s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="c-goal"/><text x="${ax === 'right' ? W - pr - 4 : pl + 4}" y="${y - 5}" text-anchor="${ax === 'right' ? 'end' : 'start'}" class="c-goal-t">${esc(g.label || 'Goal')}</text>`;
  }
  series.forEach((se, i) => {
    const ax = se.axis || 'left'; const pts = se.points.map(p => [sx(xOf(p.date)), sy(ax, p.value)]);
    const col = se.color || `var(--s${i + 1})`;
    if (o.bars) {
      const bw = Math.max(3, Math.min(26, (W - pl - pr) / (se.points.length * 1.6)));
      const base = sy(ax, Math.max(axes[ax].a, 0));
      se.points.forEach((p, k) => { const [x, y] = pts[k]; s += `<rect x="${x - bw / 2}" y="${Math.min(y, base)}" width="${bw}" height="${Math.abs(base - y)}" rx="3" fill="${p.color || col}" opacity=".85"><title>${p.date}: ${fmtN(p.value, 1)}</title></rect>`; });
    } else {
      s += `<path d="${pts.map((p, k) => (k ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" class="c-line" stroke="${col}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ''}/>`;
      if (se.dots === false) { /* plan / projection lines: no dots */ }
      else if (pts.length <= 90) pts.forEach((p, k) => s += `<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="${col}" class="c-dot"><title>${se.points[k].date}: ${fmtN(se.points[k].value, 2)}</title></circle>`);
    }
  });
  s += '</svg>';
  const legend = series.length > 1 || hasR ? `<div class="c-legend">${series.map((se, i) => `<span><i class="${se.dash ? 'dash' : ''}" style="${se.dash ? `border-color:${se.color || `var(--s${i + 1})`}` : `background:${se.color || `var(--s${i + 1})`}`}"></i>${esc(se.name)}${hasR ? ` <em>(${se.axis === 'right' ? 'right' : 'left'} axis)</em>` : ''}</span>`).join('')}${goals.length ? '<span><i class="goal-sw"></i>Goal</span>' : ''}</div>` : '';
  return s + legend;
}
