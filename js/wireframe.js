/* =========================================================
   Wireframe body — a rotatable 3D model.
   Every part (legs, torso, head, arms, hands) is a stack of
   horizontal elliptical cross-sections in inches: {u, x, z, rx, rz}
   (u = height in "head units" from the crown, x = left/right, z = front/back).
   Widths come from your tape measurements; depth from typical body ratios.
   Rendering: orthographic view rotated by S.ui.wfAngle about the vertical axis,
   parts painted back-to-front, muscle-definition lines live on the surface
   (so back muscles appear when you turn it around).
   ========================================================= */
const RAD = Math.PI / 180;

function wfStrength() {
  // how much muscle definition shows: leanness (body fat) matters most, muscle size adds
  const sex = S.profile.sex === 'female' ? 'female' : 'male'; const D = DEFAULT_BODY[sex];
  const bf = latestMeasure('bodyFat')?.value;
  const lean = bf != null ? clamp(((sex === 'female' ? 33 : 25) - bf) / 15, 0, 1) : 0.3;
  const base = k => k === 'shoulders' ? D.chest * (sex === 'female' ? 1.07 : 1.22) : D[k];
  const size = k => { const m = latestMeasure(k); return m ? clamp((m.value / base(k) - 0.92) / 0.25, 0, 1) : 0.25; };
  const g = { arms: size('biceps'), chest: size('chest'), shoulders: size('shoulders'), back: size('lats'), legs: size('thighs'), calves: size('calves'), traps: size('neck'), core: 0 };
  const k = sex === 'female' ? 0.85 : 1;
  const out = { lean };
  for (const [key, s] of Object.entries(g)) out[key] = clamp((lean * 0.75 + s * 0.35) * k, 0, 1);
  out.core = clamp(lean * k, 0, 1);
  return out;
}

function bodySVG() {
  const sex = S.profile.sex === 'female' ? 'female' : 'male', fem = sex === 'female', male = !fem; const D = DEFAULT_BODY[sex];
  const M = {}, measured = {};
  for (const k of Object.keys(D)) { const m = latestMeasure(k); M[k] = m ? m.value : D[k]; measured[k] = !!m; }
  const Hin = S.profile.heightIn || 70; const W = 440, top = 30, usable = 532, H = top + usable + 16;
  const ppi = usable / Hin, hu = Hin / 7.5, cx = W / 2, PI = Math.PI;
  const th = ((S.ui.wfAngle || 0) % 360) * RAD, cs = Math.cos(th), sn = Math.sin(th);
  const Y = u => top + u * hu * ppi, X = inch => inch * ppi;
  const lerp = (a, b, t) => a + (b - a) * t;
  const interp = (arr, u) => { for (let i = 0; i < arr.length - 1; i++) if (u <= arr[i + 1][0]) return lerp(arr[i][1], arr[i + 1][1], clamp((u - arr[i][0]) / (arr[i + 1][0] - arr[i][0]), 0, 1)); return arr[arr.length - 1][1]; };

  // ---- front-view widths (inches) from circumferences (same proportions as before) ----
  const neckW = M.neck / PI * (male ? 1.02 : 0.95), headW = M.head / PI * 0.86, chestW = M.chest / PI, waistW = M.waist / PI * (male ? 1.0 : 1.08), hipW = M.hips / PI * (male ? 1.05 : 1.13);
  const latsW = M.lats / PI * (male ? 1.1 : 1.04);
  const upper = Math.max(M.biceps, M.triceps), upperW = upper / PI * (male ? 1.0 : 0.95), deltW = upper / PI * (male ? 1.32 : 1.25);
  const foreW = M.forearm / PI * (male ? 1.04 : 1), wristW = M.wrist / PI * 1.1, thighW = M.thighs / PI * (male ? 1.0 : 0.95), calfW = M.calves / PI;
  const kneeW = calfW * 0.84, ankleW = wristW * 1.2, footW = fem ? 3.3 : 3.9, footL = Hin * 0.152;
  const shM = latestMeasure('shoulders'); measured.shoulders = !!shM;
  const shoulderW = shM ? clamp(shM.value / 2.6, hipW * 0.85, M.chest * 0.62) : Math.max(M.chest * (fem ? 0.41 : 0.48), hipW * 1.05), acro = shoulderW - deltW * (male ? 0.8 : 0.85);
  M.shoulders = shM ? shM.value : shoulderW * 2.6;
  const back = Math.max(chestW, latsW);
  // torso: [u, width, depth ratio, forward offset (× half-width)]
  const torsoT = male
    ? [[0.85, neckW, 0.95, 0], [1.1, neckW * 1.06, 0.9, -0.05], [1.22, lerp(neckW, acro, 0.45), 0.6, -0.12], [1.37, lerp(neckW, acro, 0.86), 0.5, -0.1], [1.47, acro, 0.5, -0.06],
       [1.75, Math.max(chestW * 1.14, acro * 0.95), 0.66, 0.06], [2.02, Math.max(chestW * 1.04, latsW), 0.7, 0.08], [2.45, lerp(back, waistW, 0.55), 0.72, 0.03], [3.05, waistW, 0.76, 0.02], [3.3, hipW * 0.97, 0.78, -0.04], [3.55, hipW, 0.72, -0.03]]
    : [[0.85, neckW, 0.95, 0], [1.12, neckW * 1.04, 0.9, -0.05], [1.3, lerp(neckW, acro, 0.55), 0.58, -0.1], [1.45, acro, 0.52, -0.05], [1.7, Math.max(chestW * 1.06, acro * 0.92), 0.72, 0.12],
       [2.05, Math.max(chestW, latsW * 0.97), 0.74, 0.14], [2.5, lerp(back, waistW, 0.45), 0.7, 0.03], [3.05, waistW, 0.7, 0.02], [3.3, hipW * 0.95, 0.78, -0.06], [3.55, hipW, 0.72, -0.04]];
  const torsoSecs = torsoT.map(([u, w, r, f]) => ({ u, x: 0, z: f * w / 2, rx: w / 2, rz: w / 2 * r }))
    // the hips become two side-by-side ovals ("twins") that are exactly the tops of the thighs
    .map(t => t.u === 3.3 ? { ...t, tw: t.rx * 0.25, rx: t.rx * 0.75 } : t.u === 3.55 ? { ...t, tw: t.rx / 2, rx: t.rx / 2 } : t);
  const torsoAt = u => secAt(torsoSecs, u);

  // legs
  // thighs hang from the hips: the outer edge lines up just inside the hip, so bigger thighs fill in toward the middle
  // (pressing together a little) and only push past the hips once they're really big; small thighs leave a gap
  // Thighs that would stick out past the hips are pressed together like real ones: narrower side to side, deeper front to back,
  // with the same circumference (rx + rz stays constant), so the measurement still shows but the outline stays inside the hips.
  const thighR0 = thighW * (male ? 1.03 : 1) / 2, maxR = hipW / 2 * 1.02 / 1.88;
  const thighK = thighR0 > maxR ? Math.max(maxR / thighR0, 0.72) : 1;
  const thighR = thighR0 * thighK, thighC = Math.max(hipW / 2 * 0.97 - thighR, thighR * 0.88), kneeC = Math.max(kneeW / 2 + 0.45, thighC * 0.72), calfC = Math.max(calfW / 2 + 0.45, kneeC), ankleC = Math.max(ankleW / 2 + 0.8, kneeC * 0.92);
  const legX = [[3.4, hipW / 4], [3.55, hipW / 4], [3.95, thighC], [4.6, lerp(thighC, kneeC, 0.55)], [5.45, kneeC], [5.9, calfC], [6.5, lerp(calfC, ankleC, 0.6)], [7.05, ankleC], [7.5, ankleC + 0.55]];
  // [u, width, depth ratio, z offset inches]
  const legT = male
    ? [[3.4, hipW / 2, 0.9, -0.3], [3.55, hipW / 2, 0.95, -0.3], [3.75, lerp(hipW / 2, thighW * 1.03, 0.5), 0.95, -0.15], [3.95, thighW * 1.03, 0.95, 0], [4.3, thighW * 0.97, 0.95, 0.1], [4.75, thighW * 0.82, 0.95, 0.15], [5.2, kneeW * 1.1, 0.88, 0.2], [5.45, kneeW, 0.9, 0.1],
       [5.75, calfW * 1.02, 0.95, -0.4], [6.0, calfW * 0.97, 0.95, -0.4], [6.45, calfW * 0.74, 0.9, -0.2], [6.9, ankleW * 1.05, 0.8, 0], [7.08, ankleW, 0.85, -0.1], [7.3, ankleW * 1.15, 1.6, 0.6]]
    : [[3.4, hipW / 2, 0.9, -0.4], [3.55, hipW / 2, 0.95, -0.4], [3.75, lerp(hipW / 2, thighW, 0.5), 0.95, -0.2], [3.95, thighW, 0.95, 0], [4.6, thighW * 0.83, 0.95, 0.1], [5.2, kneeW * 1.08, 0.88, 0.2], [5.45, kneeW, 0.9, 0.1],
       [5.9, calfW, 0.95, -0.35], [6.45, calfW * 0.76, 0.9, -0.2], [6.9, ankleW * 1.05, 0.8, 0], [7.08, ankleW, 0.85, -0.1], [7.3, ankleW * 1.15, 1.6, 0.6]];
  // squash factor fades out from the upper thigh to the knee
  const squash = (u, rx, rz) => { const k = lerp(thighK, 1, clamp((u - 3.95) / (5.2 - 3.95), 0, 1)); if (k === 1) return [rx, rz]; const nrx = rx * k; return [nrx, rz + (rx - nrx)]; };
  const legFold = s => { // hip-to-thigh blend
    const h = torsoAt(3.55), th = legT.find(r => r[0] === 3.95), [tRx, tRz] = squash(3.95, th[1] / 2, th[1] / 2 * th[2]);
    const f = lerp(h.z + h.rz, th[3] + tRz, 0.45), b = lerp(h.z - h.rz, th[3] - tRz, 0.45);
    return { u: 3.75, x: s * lerp(h.tw, interp(legX, 3.95), 0.6), z: (f + b) / 2, rx: lerp(h.rx, tRx, 0.6), rz: (f - b) / 2 };
  };
  const legSecs = s => {
    const T = torsoAt(3.55), top = { u: 3.55, x: s * T.tw, z: T.z, rx: T.rx, rz: T.rz };
    const rest = legT.filter(r => r[0] >= 3.95).map(([u, w, r, z]) => { const [rx, rz] = squash(u, w / 2, w / 2 * r); return { u, x: s * interp(legX, u), z, rx, rz }; });
    const feet = [{ u: 7.43, x: s * interp(legX, 7.43), z: footL * 0.5 - 1.6, rx: footW / 2, rz: footL / 2 }, { u: 7.5, x: s * interp(legX, 7.5), z: footL * 0.5 - 1.6, rx: footW * 0.49, rz: footL * 0.49 }];
    return [top, legFold(s), ...rest, ...feet];
  };
  // invisible guide sections so the torso's outline and the thigh's outline meet with the same curve
  const legGhost = s => { const H = torsoAt(3.3); return { u: 3.3, x: s * H.tw, z: H.z, rx: H.rx, rz: H.rz }; };
  const torsoGhost = (() => { const f = legFold(1); return { u: 3.75, x: 0, z: f.z, rx: f.rx, rz: f.rz, tw: Math.abs(f.x) }; })();

  // arms (hang in the frontal plane, slight forward swing at the hands)
  const x0 = shoulderW / 2 - deltW / 2;
  const needElbow = waistW / 2 + foreW / 2 + 0.5, needHand = hipW / 2 + wristW * 0.72 + 0.35;
  const slope = Math.max(0.3, (needElbow - x0) / (2.95 - 1.5), (needHand - x0) / (4.2 - 1.5));
  const armX = u => u <= 1.5 ? x0 : x0 + (u - 1.5) * slope;
  const armT = male
    ? [[1.38, deltW * 0.72, 1], [1.5, deltW, 0.9], [1.72, deltW * 0.95, 0.88], [1.95, upperW * 1.02, 0.95], [2.15, upperW * 1.05, 0.95], [2.5, upperW * 0.82, 0.95], [2.75, foreW * 0.84, 0.9], [2.98, foreW * 1.04, 0.85], [3.4, foreW * 0.78, 0.8], [3.78, wristW, 0.65]]
    : [[1.4, deltW * 0.7, 1], [1.52, deltW * 0.98, 0.9], [1.8, deltW * 0.92, 0.9], [2.1, upperW, 0.95], [2.5, upperW * 0.86, 0.95], [2.78, foreW * 0.82, 0.9], [3.05, foreW, 0.85], [3.45, foreW * 0.8, 0.8], [3.78, wristW, 0.65]];
  const handT = [[3.76, wristW, 0.65], [3.92, wristW * 1.28, 0.5], [4.15, wristW * 1.3, 0.5], [4.35, wristW * 1.18, 0.5], [4.55, wristW * 0.92, 0.45]];
  const armZ = u => u < 2.7 ? 0 : (u - 2.7) * 0.35;
  const armSecs = (s, T) => T.map(([u, w, r]) => ({ u, x: s * armX(u), z: armZ(u), rx: w / 2, rz: w / 2 * r }));

  // head: profile [u (0..1 of a head unit), half-width fraction, depth ratio]
  const hProf = male
    ? [[0, 0.3, 1.2], [0.14, 0.5, 1.2], [0.42, 0.5, 1.18], [0.62, 0.5, 1.1], [0.74, 0.47, 1.05], [0.84, 0.43, 1.0], [0.95, 0.34, 0.95]]
    : [[0, 0.28, 1.2], [0.15, 0.5, 1.2], [0.42, 0.5, 1.15], [0.6, 0.5, 1.08], [0.73, 0.42, 1.0], [0.84, 0.34, 0.98], [0.95, 0.25, 0.95]];
  const headZ = u => headW * lerp(-0.07, 0.08, clamp((u - 0.4) / 0.5, 0, 1));
  const headSecs = hProf.map(([u, f, r]) => ({ u, x: 0, z: headZ(u), rx: headW * f, rz: headW * f * r }));
  const headAt = u => secAt(headSecs, clamp(u, 0, 0.95));

  // ---- projection helpers ----
  const depthOf = (x, z) => -x * sn + z * cs;
  const proj = secs => secs.map(s => ({ x: cx + X(s.x * cs + s.z * sn), y: Y(s.u), w: 2 * X((s.tw || 0) * Math.abs(cs) + Math.hypot(s.rx * cs, s.rz * sn)) }));
  const surf = (secs, u, phiDeg, lift = 1) => {
    const s0 = secAt(secs, u), s = s0.tw ? { ...s0, rx: s0.rx + s0.tw } : s0, p = phiDeg * RAD, sp = Math.sin(p), cp = Math.cos(p);
    const lx = s.x + s.rx * lift * sp, lz = s.z + s.rz * lift * cp;
    const nx = sp / s.rx, nz = cp / s.rz, nl = Math.hypot(nx, nz) || 1;
    const vis = (-nx * sn + nz * cs) / nl;
    const dd = depthOf(lx, lz) - depthOf(s.x, s.z);
    return { x: cx + X(lx * cs + lz * sn), y: Y(u) + 0.24 * X(dd), vis };
  };
  // a curve on a part's surface: draws only the parts facing the viewer, fading toward the silhouette
  const curve = (secs, pts, op, cls = 'wf-def', lift = 1) => {
    if (op <= 0.02) return '';
    const P3 = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 4; k++) { const t = k / 4; P3.push([lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t), lerp(pts[i][2] || lift, pts[i + 1][2] || lift, t)]); }
    P3.push([pts[pts.length - 1][0], pts[pts.length - 1][1], pts[pts.length - 1][2] || lift]);
    let out = '', run = [], vs = 0;
    const flush = () => { if (run.length > 1) out += `<path d="${catmull(run)}" class="${cls}" style="opacity:${(op * clamp(vs / run.length * 2.2, 0, 1)).toFixed(2)}"/>`; run = []; vs = 0; };
    for (const [u, ph, l] of P3) { const p = surf(secs, u, ph, l); if (p.vis > 0.04) { run.push([p.x, p.y]); vs += p.vis; } else flush(); }
    flush(); return out;
  };
  const meridians = (secs, n, cls = 'wf-mer') => {
    const us = []; for (let i = 0; i < secs.length - 1; i++) for (let k = 0; k < 3; k++) us.push(lerp(secs[i].u, secs[i + 1].u, k / 3)); us.push(secs[secs.length - 1].u);
    let o = '';
    for (let k = 0; k < n; k++) {
      const ph = k * 360 / n + 180 / n; let run = [];
      const flush = () => { if (run.length > 1) o += `<path d="${catmull(run)}" class="${cls}"/>`; run = []; };
      for (const u of us) { const p = surf(secs, u, ph); if (p.vis > 0) run.push([p.x, p.y]); else flush(); }
      flush();
    }
    return o;
  };

  // ---- definition: lines get stronger as body fat drops and muscles grow ----
  const ST = wfStrength();
  const def = (grp, tier) => { const s = ST[grp] ?? 0; const need = [0, 0.3, 0.45, 0.6][tier]; if (s < need || (tier >= 2 && ST.lean < [0, 0, 0.55, 0.72][tier])) return 0; return clamp(0.3 + 0.65 * s - tier * 0.05, 0, 0.95); };
  const sym = (fn) => [-1, 1].map(fn).join('');

  // ---- assemble parts: { secs, top, bottom, crotch, step, mer, bias, extra(), after() } ----
  const parts = [];
  // legs
  [-1, 1].forEach(s => {
    const secs = legSecs(s);
    parts.push({ secs, ghostStart: legGhost(s), step: 12, mer: 8, bias: -1.5, openTop: true, extra: () => {
      let e = curve(secs, [[5.25, -20], [5.21, 0], [5.25, 20], [5.4, 18], [5.43, 0], [5.4, -18], [5.25, -20]], def('legs', 0)); // kneecap
      e += curve(secs, [[3.9, s * 35], [4.5, s * 18], [5.08, -s * 5]], def('legs', 1)); // quad (rectus / vastus lateralis)
      e += curve(secs, [[4.45, -s * 42], [4.85, -s * 45], [5.12, -s * 30], [5.12, -s * 6]], def('legs', 2)); // teardrop
      e += curve(secs, [[3.85, s * 62], [4.55, -s * 15], [5.15, -s * 60]], def('legs', 3), 'wf-def faint'); // sartorius
      e += curve(secs, [[3.95, s * 180], [4.95, s * 178]], def('legs', 2)); // hamstring split
      e += curve(secs, [[5.62, s * 140], [6.0, s * 158], [6.3, s * 180]], def('calves', 1)); // calf heads
      e += curve(secs, [[5.62, s * 220], [5.95, s * 200], [6.3, s * 180]], def('calves', 1));
      e += curve(secs, [[5.62, s * 180], [5.98, s * 180]], def('calves', 2), 'wf-def faint');
      e += curve(secs, [[5.62, s * 28], [6.45, s * 12]], def('calves', 1), 'wf-def faint'); // shin
      return e;
    } });
  });
  // torso + neck
  parts.push({ secs: torsoSecs, ghostEnd: torsoGhost, softBottom: true, bottom: 'v', crotch: X(hu * 0.2), mer: male ? 14 : 16, bias: 0, extra: () => {
    const T = torsoSecs; let e = '';
    e += curve(T, [[1.0, 180], [3.25, 180]], def('back', 0)); // spine
    e += sym(s => curve(T, [[1.27, s * 6], [1.33, s * 28], [1.38, s * 52]], def('traps', 0))); // clavicle
    e += sym(s => curve(T, [[0.98, s * 140], [1.25, s * 112], [1.45, s * 98]], def('traps', 1))); // upper trap edge (back)
    e += sym(s => curve(T, [[1.4, s * 128], [1.85, s * 152], [2.32, s * 180]], def('traps', 1))); // lower trap V
    e += sym(s => curve(T, [[1.05, s * 62], [1.22, s * 74], [1.38, s * 84]], def('traps', 2), 'wf-def faint')); // trap slope (front)
    e += sym(s => curve(T, [[1.6, s * 150], [1.88, s * 138], [2.12, s * 156]], def('back', 2))); // scapula
    e += sym(s => curve(T, [[1.88, s * 98], [2.2, s * 122], [2.6, s * 148], [2.95, s * 168]], def('back', 1))); // lat sweep
    e += sym(s => curve(T, [[2.5, s * 171], [3.15, s * 169]], def('back', 2), 'wf-def faint')); // erectors
    if (male) {
      e += sym(s => curve(T, [[1.72, s * 78], [1.98, s * 70], [2.2, s * 40], [2.14, s * 5]], def('chest', 0))); // pec
      e += sym(s => curve(T, [[1.42, s * 58], [1.6, s * 66], [1.76, s * 77]], def('chest', 1), 'wf-def faint')); // delto-pec groove
      e += curve(T, [[1.45, 0], [2.12, 0]], def('chest', 0)); // sternum
      e += sym(s => [2.16, 2.3, 2.44].map(y => curve(T, [[y, s * 74], [y + 0.06, s * 61]], def('core', 3), 'wf-def faint')).join('')); // serratus
    } else {
      e += sym(s => curve(T, [[1.75, s * 70], [2.02, s * 62], [2.12, s * 35], [2.08, s * 10]], def('chest', 0) * 0.6, 'wf-def faint')); // bust
    }
    e += curve(T, [[2.2, 0], [3.2, 0]], def('core', 2)); // linea alba
    e += sym(s => curve(T, [[2.2, s * 25], [2.6, s * 28], [3.0, s * 22], [3.28, s * 10]], def('core', 2))); // rectus edge
    e += sym(s => [2.42, 2.68, 2.94].map(y => curve(T, [[y, s * 2], [y - 0.04, s * 13], [y + 0.01, s * 26]], def('core', male ? 2 : 3))).join('')); // abs
    e += sym(s => curve(T, [[2.9, s * 46], [3.3, s * 32], [3.62, s * 8]], def('core', 2))); // V-line
    return e;
  } });
  // head (+ ears)
  const HD = headSecs; const hz = u => headAt(u).z;
  parts.push({ name: 'head', secs: HD, top: 'round', bottom: 'chin', step: 9, mer: 10, bias: 0.1 });
  [-1, 1].forEach(s => { // ears
    const ex = headAt(0.5).rx * 0.98, ez = hz(0.5) - headW * 0.04;
    const ear = [[0.4, 0.5], [0.45, 1], [0.56, 1], [0.63, 0.6]].map(([u, f]) => ({ u, x: s * ex, z: ez, rx: headW * 0.07 * f, rz: headW * 0.16 * f }));
    parts.push({ secs: ear, top: 'round', bottom: 'round', step: 99, mer: 0, bias: 0.11 });
  });
  // arms + hands
  [-1, 1].forEach(s => {
    const A = armSecs(s, armT), Hh = armSecs(s, handT);
    parts.push({ secs: A, top: 'round', step: 10, mer: 8, bias: 0.2, blendTop: true, extra: () => {
      let e = curve(A, [[1.55, s * 98], [1.92, s * 22]], def('shoulders', 0)); // delt insertion V
      e += curve(A, [[1.55, -s * 55], [1.92, s * 22]], def('shoulders', 0));
      e += curve(A, [[1.55, s * 138], [1.92, s * 165]], def('shoulders', 1)); // rear delt
      e += curve(A, [[1.98, -s * 34], [2.3, -s * 40], [2.62, -s * 14]], def('arms', 1)); // biceps
      e += curve(A, [[1.98, s * 36], [2.3, s * 42], [2.62, s * 16]], def('arms', 1));
      e += curve(A, [[2.71, -s * 38], [2.76, 0], [2.71, s * 38]], def('arms', 0)); // elbow crease
      e += curve(A, [[1.92, s * 140], [2.32, s * 155], [2.47, s * 180], [2.32, s * 205], [1.92, s * 220]], def('arms', 2)); // triceps horseshoe
      e += curve(A, [[2.8, s * 62], [3.1, s * 40], [3.42, s * 20]], def('arms', 2), 'wf-def faint'); // forearm
      return e;
    } });
    parts.push({ secs: Hh, bottom: 'round', step: 9, mer: 6, bias: 0.25, isHand: true });
  });

  // ---- paint back to front ----
  const items = parts.map((p, i) => {
    const d = p.secs.reduce((a, s) => a + depthOf(s.x, s.z), 0) / p.secs.length;
    return { p, key: d + p.bias + i * 1e-4 };
  });
  for (const it of items) if (it.p.rel) { const r = items.find(x => x.p.name === it.p.rel); if (r) it.key = r.key + it.p.relOff; }
  items.sort((a, b) => a.key - b.key);
  let o = `<svg class="wf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wireframe body, rotated ${Math.round(((S.ui.wfAngle || 0) % 360 + 360) % 360)} degrees">`;
  o += `<g class="wf-grid">`; for (let y = top; y <= top + usable; y += 27) o += `<line x1="0" x2="${W}" y1="${y}" y2="${y}"/>`; o += `</g>`;
  // floor shadow
  o += `<ellipse cx="${cx}" cy="${Y(7.5) + 4}" rx="${X(hipW * 0.95 + Math.abs(sn) * footL * 0.3)}" ry="${X(1.6)}" class="wf-floor"/>`;
  // the torso's silhouette: an arm's outline is hidden where it overlaps the torso near the shoulder, so the
  // deltoid flows into the trap/chest instead of showing as a separate ball, whichever way the body is turned
  const TP = parts.find(q => q.secs === torsoSecs), tSt = proj(torsoSecs);
  const torsoD = wfOutline(tSt, TP.top, TP.bottom, TP.crotch, TP.ghostStart ? proj([TP.ghostStart])[0] : null, TP.ghostEnd ? proj([TP.ghostEnd])[0] : null);
  const armsD = parts.filter(q => q.blendTop).map(q => wfOutline(proj(q.secs), q.top, q.bottom, q.crotch, null, null)).join(' ');
  o += `<defs><clipPath id="wf-in-torso"><path d="${torsoD}"/></clipPath>
    <clipPath id="wf-in-arms"><path d="${armsD}"/></clipPath>
    <clipPath id="wf-out-arms"><path clip-rule="evenodd" d="M-50,-50 H${W + 50} V${H + 50} H-50 Z ${armsD}"/></clipPath>
    <clipPath id="wf-out-torso"><path clip-rule="evenodd" d="M-50,-50 H${W + 50} V${H + 50} H-50 Z ${torsoD}"/></clipPath>
    <linearGradient id="wf-sh-fade" gradientUnits="userSpaceOnUse" x1="0" y1="${Y(1.5)}" x2="0" y2="${Y(2.05)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
    <mask id="wf-sh-mask" maskUnits="userSpaceOnUse" x="-50" y="-50" width="${W + 100}" height="${H + 100}"><rect x="-50" y="-50" width="${W + 100}" height="${H + 100}" fill="url(#wf-sh-fade)"/></mask></defs>`;
  let wid = 0; const projected = new Map();
  const drawPart = p => {
    let o = '';
    const st = proj(p.secs); projected.set(p, st);
    const id = `wfc${wid++}`; const g0 = p.ghostStart ? proj([p.ghostStart])[0] : null, g1 = p.ghostEnd ? proj([p.ghostEnd])[0] : null;
    const d = wfOutline(st, p.top, p.bottom, p.crotch, g0, g1);
    let rings = '';
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1]; const n = Math.max(1, Math.round((b.y - a.y) / (p.step || 11)));
      for (let k = 0; k < n; k++) {
        const t = k / n, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), w = lerp(a.w, b.w, t);
        const rx = w / 2 + 1, ry = Math.max(1.4, w * 0.12);
        rings += `<path d="M${(x - rx).toFixed(1)},${y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0 1 ${(x + rx).toFixed(1)},${y.toFixed(1)}" class="wf-back"/>`
              + `<path d="M${(x - rx).toFixed(1)},${y.toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0 0 ${(x + rx).toFixed(1)},${y.toFixed(1)}" class="wf-ring"/>`;
      }
    }
    if (p.mer) rings += meridians(p.secs, p.mer);
    o += `<g class="${p.cls ? 'wf-' + p.cls : ''}"><clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" class="wf-fill"/><g clip-path="url(#${id})">${rings}${p.extra ? p.extra() : ''}</g>${p.softBottom ? (e => `<g clip-path="url(#wf-out-arms)">${e}</g><g clip-path="url(#wf-in-arms)"><g mask="url(#wf-sh-mask)">${e}</g></g>`)(wfSoftEdge(st, d, p.top, g0, g1)) : p.blendTop ? `<path d="${d}" class="wf-edge" clip-path="url(#wf-out-torso)"/><g clip-path="url(#wf-in-torso)"><path d="${d}" class="wf-edge" mask="url(#wf-sh-mask)"/></g>` : `<path d="${p.openTop ? d.replace(/ Z$/, '') : d}" class="wf-edge"/>`}${p.after ? p.after() : ''}</g>`;
    return o;
  };
  // Arms beside the torso: instead of flipping in front of / behind the torso at one exact angle (which makes the
  // torso's side line pop on and off along the arm), the arm cross-fades over ~20° of rotation.
  const tItem = items.find(it => it.p === TP), XF_LO = -2.6, XF_HI = 0;
  const xf = items.filter(it => it.p.blendTop || it.p.isHand).map(it => ({ it, w: clamp((it.key - tItem.key - XF_LO) / (XF_HI - XF_LO), 0, 1) }));
  for (const f of xf) if (f.w < 1) f.it.key = Math.min(f.it.key, tItem.key - 1e-3); // fading arms start behind the torso
  items.sort((a, b) => a.key - b.key);
  for (const { p } of items) {
    o += drawPart(p);
    if (p === TP) for (const f of xf) if (f.w > 0 && f.w < 1) o += `<g opacity="${(f.w * f.w * (3 - 2 * f.w)).toFixed(3)}" clip-path="url(#wf-in-torso)">${drawPart(f.it.p)}</g>`;
  }

  // ---- callouts (follow the figure as it turns) ----
  const front = Math.cos(th) > -0.2; // label the side facing you
  const calls = [];
  const edge = (secs, u, side) => { const st = proj(secs); const y = Y(u); for (let i = 0; i < st.length - 1; i++) { const p = st[i], q = st[i + 1]; if (y >= p.y && y <= q.y) { const t = (y - p.y) / (q.y - p.y || 1); return { x: lerp(p.x, q.x, t) + side * lerp(p.w, q.w, t) / 2, y }; } } return { x: st[0].x, y }; };
  const call = (label, key, pt, side) => calls.push({ label, key, x: pt.x, y: pt.y, side });
  const armL = armSecs(-1, armT), armR = armSecs(1, armT), legL = legSecs(-1), legR = legSecs(1);
  call('HEAD', 'head', edge(HD, 0.45, 1), 1);
  call('NECK', 'neck', edge(torsoSecs, 1.02, -1), -1);
  call('SHOULDERS', 'shoulders', edge(armR, 1.5, 1), 1);
  call('CHEST', 'chest', front ? { x: surf(torsoSecs, 2.0, -45).x, y: Y(2.0) } : edge(torsoSecs, 1.85, -1), -1);
  call('LATS', 'lats', edge(torsoSecs, 1.92, 1), 1);
  call('TRICEPS', 'triceps', edge(armL, 2.5, -1), -1);
  call('WAIST', 'waist', edge(torsoSecs, 3.05, -1), -1); // belly-button height, where the Navy method measures
  call('HIPS', 'hips', edge(torsoSecs, 3.5, -1), -1);
  call('CALF', 'calves', edge(legL, 5.9, -1), -1);
  call('BICEPS', 'biceps', edge(armR, 2.25, 0), 1);
  call('FOREARM', 'forearm', edge(armR, 3.05, 1), 1);
  call('WRIST', 'wrist', edge(armR, 3.78, 1), 1);
  call('THIGH', 'thighs', edge(legR, 4.05, 1), 1);
  for (const side of [-1, 1]) {
    const list = calls.filter(c => c.side === side).sort((a, b) => a.y - b.y); let last = -1e9;
    for (const c of list) { c.ly = Math.max(c.y, last + 31); last = c.ly; }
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

function secAt(secs, u) {
  if (u <= secs[0].u) return secs[0]; const last = secs[secs.length - 1]; if (u >= last.u) return last;
  for (let i = 0; i < secs.length - 1; i++) {
    const a = secs[i], b = secs[i + 1];
    if (u <= b.u) { const t = (u - a.u) / (b.u - a.u || 1); return { u, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, rx: a.rx + (b.rx - a.rx) * t, rz: a.rz + (b.rz - a.rz) * t, tw: (a.tw || 0) + ((b.tw || 0) - (a.tw || 0)) * t }; }
  }
  return last;
}
// Catmull-Rom segments; pre/post are invisible guide points that only shape the end tangents
function segsG(pts, pre, post) {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pre || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || post || p2;
    d += ` C${P([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${P([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${P(p2)}`;
  }
  return d;
}
const gL = g => g && [g.x - g.w / 2, g.y], gR = g => g && [g.x + g.w / 2, g.y];
// sides drawn bright, the bottom (crotch / hip line) only faintly, so the torso blends into the legs
function wfSoftEdge(st, d, top, g0, g1) {
  const L = st.map(s => [s.x - s.w / 2, s.y]), R = st.map(s => [s.x + s.w / 2, s.y]), t = st[0];
  let sides = `M${P(L[L.length - 1])}` + segsG(L.slice().reverse(), gL(g1), gL(g0));
  sides += top === 'round' ? ` Q${P([t.x, t.y - t.w * 0.42])} ${P(R[0])}` : ` L${P(R[0])}`;
  sides += segsG(R, gR(g0), gR(g1));
  return `<path d="${d}" class="wf-edge soft"/><path d="${sides}" class="wf-edge"/>`;
}
function wfOutline(st, top, bottom, crotch, g0, g1) {
  const L = st.map(s => [s.x - s.w / 2, s.y]), R = st.map(s => [s.x + s.w / 2, s.y]).reverse();
  const b = st[st.length - 1], t = st[0];
  let d = `M${P(L[0])}` + segsG(L, gL(g0), gL(g1));
  if (bottom === 'round') d += ` Q${P([b.x, b.y + b.w * 0.8])} ${P(R[0])}`;
  else if (bottom === 'chin') d += ` Q${P([b.x, b.y + b.w * 0.32])} ${P(R[0])}`;
  else if (bottom === 'v') d += ` Q${P([b.x - b.w * 0.18, b.y + crotch * 0.7])} ${P([b.x, b.y + crotch])} Q${P([b.x + b.w * 0.18, b.y + crotch * 0.7])} ${P(R[0])}`;
  else d += ` L${P(R[0])}`;
  d += segsG(R, gR(g1), gR(g0));
  if (top === 'round') d += ` Q${P([t.x, t.y - t.w * 0.42])} ${P(L[0])}`;
  return d + ' Z';
}

/* ---------- controls: drag to rotate, snap views, spin ---------- */
function wfControls() {
  const a = (((S.ui.wfAngle || 0) % 360) + 360) % 360; const near = v => Math.min(Math.abs(a - v), 360 - Math.abs(a - v)) < 3;
  return `<div class="wf-ctl">
    <div class="seg sm">${[[0, 'Front'], [90, 'Side'], [180, 'Back']].map(([v, l]) => `<button class="${near(v) && !WF_SPIN ? 'on' : ''}" data-act="wfView" data-a="${v}">${l}</button>`).join('')}
      <button class="${WF_SPIN ? 'on' : ''}" data-act="wfSpin">${WF_SPIN ? '❚❚ Stop' : '⟳ Spin'}</button></div>
    <span class="muted small">Drag the body to rotate</span></div>`;
}
let WF_SPIN = false, WF_RAF = 0, WF_DRAG = null;
function wfRedraw() {
  const el = document.querySelector('.wf-wrap'); if (!el) return false;
  el.innerHTML = bodySVG();
  const c = document.querySelector('.wf-ctl-host'); if (c) c.innerHTML = wfControls();
  return true;
}
function wfQueue() { if (WF_RAF) return; WF_RAF = requestAnimationFrame(() => { WF_RAF = 0; wfRedraw(); }); }
function wfAnimateTo(target) {
  WF_SPIN = false; const from = S.ui.wfAngle || 0; let to = target; while (to - from > 180) to -= 360; while (to - from < -180) to += 360;
  const t0 = performance.now();
  const step = now => { const t = clamp((now - t0) / 450, 0, 1), e = 1 - Math.pow(1 - t, 3); S.ui.wfAngle = from + (to - from) * e; if (!wfRedraw()) return; if (t < 1 && !WF_SPIN && !WF_DRAG) requestAnimationFrame(step); else { S.ui.wfAngle = ((S.ui.wfAngle % 360) + 360) % 360; save(); } };
  requestAnimationFrame(step);
}
function wfSpinLoop() {
  let last = performance.now();
  const step = now => { if (!WF_SPIN) return; S.ui.wfAngle = ((S.ui.wfAngle || 0) + (now - last) * 0.036) % 360; last = now; if (!wfRedraw()) { WF_SPIN = false; return; } requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
A.wfView = el => wfAnimateTo(+el.dataset.a);
A.wfSpin = () => { WF_SPIN = !WF_SPIN; if (WF_SPIN) wfSpinLoop(); else save(); wfRedraw(); };
document.addEventListener('pointerdown', e => {
  const wrap = e.target.closest('.wf-wrap'); if (!wrap || e.button > 0) return;
  WF_SPIN = false; WF_DRAG = { x: e.clientX, a: S.ui.wfAngle || 0, id: e.pointerId, moved: false }; wrap.classList.add('dragging');
});
document.addEventListener('pointermove', e => {
  if (!WF_DRAG || e.pointerId !== WF_DRAG.id) return;
  if (e.pointerType === 'mouse' && e.buttons === 0) return wfEnd(e); // released outside the window
  const dx = e.clientX - WF_DRAG.x; if (Math.abs(dx) > 3) WF_DRAG.moved = true;
  S.ui.wfAngle = WF_DRAG.a - dx * 0.9; wfQueue();
});
function wfEnd(e) { if (!WF_DRAG || (e.pointerId != null && e.pointerId !== WF_DRAG.id)) return; WF_DRAG = null; document.querySelector('.wf-wrap')?.classList.remove('dragging'); S.ui.wfAngle = ((S.ui.wfAngle % 360) + 360) % 360; save(); wfRedraw(); }
document.addEventListener('pointerup', wfEnd); document.addEventListener('pointercancel', wfEnd);
