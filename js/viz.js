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

function ringsSVG(t, size = 220, date = today()) {
  const g = nutGoals(date); const sw = 17, gap = 4; const c = size / 2;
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
  const t = dayTotals(date); const g = nutGoals(date);
  const legend = RING_DEF.map(d => {
    const v = t[d.k] || 0, goal = num(g[d.k]); const diff = goal ? v - goal : null;
    const tag = goal == null ? '' : diff > goal * 0.05 ? `<span class="tag over">+${fmtN(diff)} over</span>` : diff < -goal * 0.05 ? `<span class="tag under">${fmtN(-diff)} left</span>` : `<span class="tag ok">on target</span>`;
    return `<div class="rl"><i class="dot r-${d.cls}"></i><div><b>${d.label}</b><span>${fmtN(v)} / ${goal ? fmtN(goal) : '—'} ${d.unit}</span></div>${tag}</div>`;
  }).join('');
  const blocked = !g._auto && S.nutritionAuto !== false && S.goals.some(x => x.metric === 'weight' || x.metric === 'bodyFat');
  const src = g._auto ? `<button class="link small ring-src" data-act="tab" data-tab="nutrition">◎ Targets set from your ${esc(metricInfo(autoNow().goal.metric).label.toLowerCase())} goal</button>`
    : blocked ? `<div class="ring-src warn small"><b>Not using your goal yet:</b> ${autoBlockers().join(' ')}</div>` : '';
  const exl = g._ex ? `<div class="ring-ex small">🔥 +${fmtN(g._ex)} kcal from ${date === today() ? 'today’s' : 'that day’s'} workout${S.logs.filter(l => l.date === date).length > 1 ? 's' : ''} added to your target</div>` : '';
  return `<div class="rings-wrap">${ringsSVG(t, size, date)}<div class="ring-legend">${legend}${exl}${src}</div></div>`;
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
