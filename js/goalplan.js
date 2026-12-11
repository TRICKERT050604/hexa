'use strict';
/* ============================================================
   Goal planning: feasibility / difficulty ratings, and nutrition
   targets that follow your weight or body-fat goal and its deadline.
   ============================================================ */
const FEAS_LABEL = ['Easy', 'Moderate', 'Challenging', 'Very hard', 'Unrealistic'];
// required pace, as % of body weight per week
const LOSS_STEPS = [0.5, 0.75, 1.0, 1.5], GAIN_STEPS = [0.25, 0.5, 0.75, 1.0];
// default pace when a goal has no deadline (sustainable)
const DEFAULT_LOSS = 0.75, DEFAULT_GAIN = 0.35;
// hard limits used for nutrition targets
const MAX_LOSS = 1.0, MAX_GAIN = 0.5;
const levelFor = (v, steps) => { let i = 0; while (i < steps.length && v > steps[i]) i++; return i; };

const measuredWeight = () => latestMeasure('weight')?.value || null;
const weeksLeft = g => g.deadline ? diffDays(g.deadline, today()) / 7 : null;

// A weight or body-fat goal expressed as a goal body weight
function goalAsWeight(g) {
  const w = measuredWeight(); if (!w) return null;
  if (g.metric === 'weight') return { cur: w, goalW: num(g.target) };
  if (g.metric === 'bodyFat') {
    const bf = latestMeasure('bodyFat')?.value; if (!bf || !(num(g.target) > 0) || num(g.target) >= 70) return null;
    const lean = w * (1 - bf / 100); // assume lean mass is kept
    return { cur: w, goalW: r1(lean / (1 - num(g.target) / 100)), bf, lean };
  }
  return null;
}

function goalFeasibility(g) {
  const wk = weeksLeft(g);
  if (g.metric === 'weight' || g.metric === 'bodyFat') {
    const a = goalAsWeight(g);
    if (!a) return { label: g.metric === 'bodyFat' ? 'Log weight, waist & neck to rate' : 'Log your weight to rate', cls: 'none' };
    const delta = a.goalW - a.cur, loss = delta < 0;
    if (Math.abs(delta) < 0.5) return { label: 'Basically there', cls: 'l0', level: 0 };
    const via = g.metric === 'bodyFat' ? ` (≈ ${fmtN(a.goalW, 1)} lb at your current lean mass)` : '';
    if (wk == null) {
      const pace = a.cur * (loss ? DEFAULT_LOSS : DEFAULT_GAIN) / 100, eta = addDays(today(), Math.ceil(Math.abs(delta) / pace * 7));
      return { label: 'No deadline', cls: 'none', note: `At a steady ${fmtN(pace, 1)} lb/wk you’d get there around ${fmtDate(eta, { month: 'short', day: 'numeric', year: 'numeric' })}${via}. Add a deadline for a difficulty rating.` };
    }
    if (wk <= 0) return { label: 'Deadline passed', cls: 'l4', level: 4, note: 'Move the deadline to get a new rating and targets.' };
    const perWk = delta / wk, pct = Math.abs(perWk) / a.cur * 100;
    const level = levelFor(pct, loss ? LOSS_STEPS : GAIN_STEPS);
    const why = loss
      ? ['well within a sustainable rate', 'a steady, sustainable cut', 'an aggressive cut — expect some hunger', 'very aggressive — muscle loss risk goes up', 'faster than is realistic or safe']
      : ['a slow, lean gain', 'a normal lean bulk', 'a fast bulk — more of it will be fat', 'very fast — mostly fat gain', 'faster than muscle can be built'];
    return { level, label: FEAS_LABEL[level], cls: 'l' + level, perWk, note: `Needs ${perWk > 0 ? '+' : ''}${fmtN(perWk, 2)} lb/wk (${fmtN(pct, 2)}% of body weight) — ${why[level]}${via}.` };
  }
  if (g.metric.startsWith('lift:')) {
    const ser = metricSeries(g.metric), cur = ser.at(-1)?.value; if (!cur) return { label: 'Log this lift to rate', cls: 'none' };
    if (wk == null) return { label: 'No deadline', cls: 'none', note: 'Add a deadline for a difficulty rating.' };
    if (wk <= 0) return { label: 'Deadline passed', cls: 'l4', level: 4 };
    const months = wk / 4.345, pm = (Math.pow(num(g.target) / cur, 1 / months) - 1) * 100;
    if (pm <= 0) return { label: 'Easy', cls: 'l0', level: 0 };
    const level = levelFor(pm, [1.5, 3, 5, 8]);
    return { level, label: FEAS_LABEL[level], cls: 'l' + level, note: `Needs about ${fmtN(pm, 1)}% stronger per month (est. 1RM ${fmtN(cur)} → ${fmtN(g.target)} lb).` };
  }
  return null;
}
const feasPill = f => f ? `<span class="feas ${f.cls}" ${f.note ? `title="${esc(f.note)}"` : ''}>${f.level != null ? '◆ ' : ''}${esc(f.label)}</span>` : '';

/* ---------- nutrition targets from the goal ---------- */
function planGoal() { // the weight / body-fat goal nutrition follows: earliest deadline first
  const c = S.goals.filter(g => (g.metric === 'weight' || g.metric === 'bodyFat') && goalAsWeight(g) && !projectGoal(g).reached);
  c.sort((a, b) => (a.deadline || '9999') < (b.deadline || '9999') ? -1 : (a.deadline || '9999') > (b.deadline || '9999') ? 1 : 0);
  return c[0] || null;
}
function maintenanceKcal() { // without exercise: workouts are added to each day's target as you log them
  const bmr = rmrPerMin() * 1440;
  return { bmr, total: bmr * 1.3 }; // 1.3 = daily life (walking around, digestion)
}
// calories a day's logged workouts earned back: what they burned beyond the resting calories you'd burn anyway
function exerciseEarned(date = today()) {
  if (S.exerciseEatBack === false) return 0;
  return Math.round(S.logs.filter(l => l.date === date).reduce((a, l) => a + Math.max(0, (l.kcal || 0) - rmrPerMin() * (num(l.duration) || 0)), 0));
}
function autoTargets() {
  const g = planGoal(); if (!g) return null;
  const a = goalAsWeight(g), wk = weeksLeft(g), delta = a.goalW - a.cur, loss = delta < 0;
  let perWk = wk != null && wk > 0 ? delta / wk : Math.sign(delta) * a.cur * (loss ? DEFAULT_LOSS : DEFAULT_GAIN) / 100;
  const cap = a.cur * (loss ? MAX_LOSS : MAX_GAIN) / 100; let capped = false;
  if (Math.abs(perWk) > cap) { perWk = Math.sign(perWk) * cap; capped = true; }
  const m = maintenanceKcal(); let kcal = m.total + perWk * 3500 / 7;
  // never more than a 30% deficit, never under 1,500 (men) / 1,200 (women)
  const floor = Math.max(m.total * 0.7, S.profile.sex === 'female' ? 1200 : 1500); let floored = false;
  if (kcal < floor) { kcal = floor; floored = true; capped = true; perWk = (kcal - m.total) * 7 / 3500; }
  kcal = Math.round(kcal / 10) * 10;
  const protein = Math.round(0.8 * a.goalW);
  const fat = Math.round(Math.max(0.3 * a.goalW, kcal * 0.25 / 9));
  const carbs = Math.max(50, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { goal: g, a, perWk, capped, floored, maint: m, calories: kcal, protein, fat, carbs };
}
// the targets every tracker uses: goal-based when auto is on, otherwise your own
let AUTO_MEMO;
const autoNow = () => AUTO_MEMO === undefined ? (AUTO_MEMO = autoTargets()) : AUTO_MEMO;
function nutGoals(date = today()) {
  const G = S.nutritionGoals, t = S.nutritionAuto !== false ? autoNow() : null;
  const base = t ? { ...G, calories: t.calories, protein: t.protein, carbs: t.carbs, fat: t.fat, _auto: true } : { ...G };
  const ex = num(base.calories) ? exerciseEarned(date) : 0;
  if (!ex) return { ...base, _base: base, _ex: 0 };
  // exercise calories raise the day's budget; the extra goes to carbs (training fuel)
  return { ...base, calories: num(base.calories) + ex, carbs: num(base.carbs) != null ? num(base.carbs) + Math.round(ex / 4) : base.carbs, _base: base, _ex: ex };
}
const eatBackToggle = () => `<label class="check"><input type="checkbox" ${S.exerciseEatBack !== false ? 'checked' : ''} data-ch="eatBack"> Add exercise calories to that day’s target</label>`;
C.eatBack = el => { S.exerciseEatBack = el.checked; save(); render(); toast(el.checked ? 'Workouts now add to your daily calories' : 'Workouts no longer change your daily calories'); };
function applyAutoTargets() {
  AUTO_MEMO = undefined;
  if (S.nutritionAuto === false) return false;
  const t = autoTargets(); if (!t) return false; const G = S.nutritionGoals; let ch = false;
  for (const k of ['calories', 'protein', 'carbs', 'fat']) if (G[k] !== t[k]) { G[k] = t[k]; ch = true; }
  return ch;
}
// plain-language reasons the targets can't follow a goal
function autoBlockers() {
  const body = S.goals.filter(g => g.metric === 'weight' || g.metric === 'bodyFat');
  if (!body.length) return ['Add a <b>weight</b> or <b>body fat</b> goal (ideally with a deadline) on the Body tab.'];
  const out = [], fem = S.profile.sex === 'female';
  if (!measuredWeight()) out.push('Log your <b>weight</b> — targets are built from your current weight.');
  if (body.some(g => g.metric === 'bodyFat') && !latestMeasure('bodyFat')) {
    const miss = ['waist', 'neck', ...(fem ? ['hips'] : [])].filter(k => !latestMeasure(k)).map(k => `<b>${k}</b>`);
    out.push(`Body fat can’t be calculated yet${miss.length ? ` — log your ${miss.join(' and ')} on the Body tab` : ''} (it uses waist, neck${fem ? ', hips' : ''} and height).`);
  }
  for (const g of body) { const p = projectGoal(g); if (p.reached) out.push(`Your ${metricInfo(g.metric).label.toLowerCase()} goal (${fmtN(g.target, 1)}) is already reached — current ${fmtN(p.current, 1)}.`); }
  if (g0bad()) out.push('A body fat goal must be between 3 and 60%.');
  return out.length ? out : ['Log a few more measurements.'];
}
const g0bad = () => S.goals.some(g => g.metric === 'bodyFat' && !(num(g.target) >= 3 && num(g.target) <= 60));
function autoTargetsCard() {
  const on = S.nutritionAuto !== false, t = autoTargets();
  const toggle = `<label class="check"><input type="checkbox" ${on ? 'checked' : ''} data-ch="nutAuto"> Update calories &amp; macros from my goal</label>`;
  if (!t) return `<div class="auto-t">${toggle}${eatBackToggle()}<p class="small"><b>Not following a goal yet:</b></p><ul class="muted small auto-why">${autoBlockers().map(x => `<li>${x}</li>`).join('')}</ul>
      <button class="link" data-act="tab" data-tab="body">Go to the Body tab →</button></div>`;
  const g = t.goal, info = metricInfo(g.metric), dir = t.perWk < 0 ? 'lose' : 'gain';
  return `<div class="auto-t ${on ? '' : 'off'}">${toggle}${eatBackToggle()}
    <div class="auto-nums"><div><span>Calories</span><b>${fmtN(t.calories)}</b></div><div><span>Protein</span><b>${t.protein}g</b></div><div><span>Carbs</span><b>${t.carbs}g</b></div><div><span>Fat</span><b>${t.fat}g</b></div></div>
    <p class="small">Following <b>${esc(info.label)} → ${fmtN(g.target, 1)} ${info.unit}</b>${g.deadline ? ` by ${fmtDate(g.deadline, { month: 'short', day: 'numeric', year: 'numeric' })}` : ' (no deadline — steady pace)'} ${feasPill(goalFeasibility(g))}</p>
    <ul class="muted small auto-why">
      <li>Pace: ${dir} ${fmtN(Math.abs(t.perWk), 2)} lb/wk${t.capped ? ` — <span class="over-t">capped at the safe max; the deadline is too tight</span>` : ''} → ${t.perWk < 0 ? '−' : '+'}${fmtN(Math.abs(t.perWk * 500))} kcal/day</li>
      <li>Maintenance ≈ ${fmtN(t.maint.total)} kcal before exercise (resting ${fmtN(t.maint.bmr)} × 1.3 for daily life)${t.floored ? ' — <span class="over-t">deficit limited to 30% of maintenance</span>' : ''}</li>
      <li>${S.exerciseEatBack !== false ? `Workouts add on top: whatever a logged workout burns beyond resting is added to that day’s calories (as carbs)${exerciseEarned() ? ` — <b>+${fmtN(exerciseEarned())} kcal today</b>` : ''}` : 'Workouts don’t change your daily calories (turned off)'}</li>
      <li>Protein: 0.8 g × ${fmtN(t.a.goalW, 1)} lb goal weight · fat ≥ 25% of calories · carbs fill the rest</li>
    </ul>
    ${on ? '<p class="muted small">Updates on its own as your weight, workouts and deadline change. Typing your own calorie or macro goal turns this off.</p>' : '<p class="muted small">Off — your own goals below are used.</p>'}</div>`;
}
C.nutAuto = el => { S.nutritionAuto = el.checked; applyAutoTargets(); save(); render(); toast(el.checked ? 'Targets now follow your goal' : 'Using your own targets'); };

/* ---------- trajectory: planned path vs actual ---------- */
function goalPlan(g) { // straight line from where you started to the target at the deadline
  const ser = metricSeries(g.metric); if (!ser.length) return null;
  const from = g.created && g.created <= ser.at(-1).date ? g.created : ser[0].date;
  const start = g.start ?? (ser.find(p => p.date >= from) || ser[0]).value, target = num(g.target);
  let end = g.deadline;
  if (!end && (g.metric === 'weight' || g.metric === 'bodyFat')) { // no deadline: steady default pace
    const a = goalAsWeight(g); if (a) { const pace = a.cur * (a.goalW < a.cur ? DEFAULT_LOSS : DEFAULT_GAIN) / 100; end = addDays(from, Math.ceil(Math.abs(a.goalW - (g.metric === 'weight' ? start : a.cur)) / pace * 7)); }
  }
  if (!end || end <= from) return { from, start, target, end: null, ser };
  const at = d => start + (target - start) * clamp(diffDays(d, from) / diffDays(end, from), 0, 1);
  return { from, start, target, end, at, ser };
}
function trajectoryChart(g, height = 240) {
  const info = metricInfo(g.metric), P = goalPlan(g), p = projectGoal(g);
  if (!P) return `<div class="empty-chart">Log ${esc(info.label.toLowerCase())} to see your trajectory.</div>`;
  const shown = P.ser.filter(x => x.date >= addDays(P.from, -14));
  const series = [{ name: 'Actual', points: shown.length ? shown : P.ser.slice(-1), color: 'var(--s1)' }];
  if (P.end) series.push({ name: g.deadline ? 'Plan to hit the deadline' : 'Steady-pace plan', points: [{ date: P.from, value: r1(P.start) }, { date: P.end, value: num(g.target) }], color: 'var(--muted)', dash: '6 5', dots: false });
  if (p.projected && !p.reached) series.push({ name: 'Current trend', points: [{ date: P.ser.at(-1).date, value: P.ser.at(-1).value }, { date: p.projected, value: num(g.target) }], color: 'var(--s2)', dash: '2 4', dots: false });
  return lineChart({ series, goals: [{ value: num(g.target), label: `Goal ${fmtN(g.target, 1)}` }], height, today: today(), xTo: P.end && P.end > today() ? P.end : today(), empty: 'No data yet' });
}
function planStatus(g) { // ahead / behind the planned line today
  const P = goalPlan(g), info = metricInfo(g.metric); if (!P?.at) return '';
  const cur = P.ser.at(-1), want = P.at(cur.date), diff = cur.value - want, down = num(g.target) < P.start;
  const good = down ? diff <= 0 : diff >= 0, amt = Math.abs(diff);
  if (amt < (info.unit === 'lb' ? 0.3 : 0.1)) return `<span class="ok-t">Right on plan</span>`;
  return `<span class="${good ? 'ok-t' : 'over-t'}">${fmtN(amt, 1)} ${info.unit} ${good ? 'ahead of' : 'behind'} plan</span> <span class="muted small">(plan says ${fmtN(want, 1)} on ${fmtDate(cur.date, { month: 'short', day: 'numeric' })})</span>`;
}

/* ---------- goal detail sheet ---------- */
function goalModal() {
  const g = S.goals.find(x => x.id === S.ui.goalOpen); if (!g) return '';
  const info = metricInfo(g.metric), p = projectGoal(g), f = goalFeasibility(g), P = goalPlan(g);
  let prog = 0; if (p.current != null && p.start != null && p.target !== p.start) prog = clamp((p.current - p.start) / (p.target - p.start), 0, 1); if (p.reached) prog = 1;
  const dl = g.deadline ? diffDays(g.deadline, today()) : null;
  const body = g.metric === 'weight' || g.metric === 'bodyFat', pg = planGoal();
  const proj = p.reached ? '<span class="ok-t">✓ Reached</span>' : p.projected ? `<span class="${g.deadline && p.projected > g.deadline ? 'over-t' : 'proj-t'}">Current trend hits it ${fmtDate(p.projected, { month: 'short', day: 'numeric', year: 'numeric' })}</span>` : p.wrongWay ? '<span class="under-t">Trend is moving away from the goal</span>' : '<span class="muted">Log a few more entries for a trend</span>';
  return `<div class="overlay" data-act="closeGoal"><div class="modal goal-modal" data-stop="1">
    <div class="card-h"><h3>${esc(info.label)}</h3>${p.reached ? '' : feasPill(f)}<button class="x" data-act="closeGoal" aria-label="Close">×</button></div>
    <div class="gm-stats"><div><span>Start</span><b>${P ? fmtN(P.start, 1) : '—'}</b></div><div><span>Now</span><b>${p.current != null ? fmtN(p.current, 1) : '—'}</b></div><div><span>Goal</span><b>${fmtN(g.target, 1)}</b></div><div><span>${dl == null ? 'Deadline' : dl < 0 ? 'Past due' : 'Days left'}</span><b>${dl == null ? '—' : Math.abs(dl)}</b></div></div>
    <div class="bar"><i class="ok" style="width:${prog * 100}%"></i></div>
    <p class="small gm-line">${planStatus(g) || proj}${planStatus(g) ? ` · ${proj}` : ''}${p.ratePerWeek ? ` · <span class="muted">${p.ratePerWeek > 0 ? '+' : ''}${p.ratePerWeek} ${info.unit}/wk lately</span>` : ''}</p>
    <h4 class="fb-h">Trajectory vs actual</h4>
    ${trajectoryChart(g)}
    ${!p.reached && f?.note ? `<h4 class="fb-h">Difficulty</h4><p class="small">${feasPill(f)} ${esc(f.note)}</p>` : ''}
    ${body ? `<h4 class="fb-h">Nutrition</h4>${pg?.id === g.id ? autoTargetsCard() : pg ? `<p class="muted small">Your targets currently follow your other goal (${esc(metricInfo(pg.metric).label)} → ${fmtN(pg.target, 1)}), which has the earlier deadline.</p>` : autoTargetsCard()}` : ''}
    <h4 class="fb-h">Edit goal</h4>
    <div class="row2"><label class="fld"><span>Target (${info.unit})</span><input type="number" step="any" inputmode="decimal" value="${g.target}" data-ch="goalEdit" data-f="target"></label>
      <label class="fld"><span>Deadline</span><input type="date" value="${g.deadline || ''}" data-ch="goalEdit" data-f="deadline"></label></div>
    <div class="row-end"><button class="btn ghost danger" data-act="delGoal" data-id="${g.id}">Delete goal</button><button class="btn primary" data-act="closeGoal">Done</button></div>
  </div></div>`;
}
A.openGoal = (el, e) => { if (e?.target.closest('.x')) return; S.ui.goalOpen = el.dataset.id; save(); render(); };
A.closeGoal = (el, e) => { if (e && e.target.closest('[data-stop]') && !e.target.closest('[data-act=closeGoal]')) return; S.ui.goalOpen = null; save(); render(); };
C.goalEdit = el => {
  const g = S.goals.find(x => x.id === S.ui.goalOpen); if (!g) return;
  if (el.dataset.f === 'target') { const v = num(el.value); if (v == null) return; g.target = v; } else g.deadline = el.value || null;
  save(); render(); const f = goalFeasibility(g); if (f?.level != null) toast(`Difficulty now: ${f.label}`);
};

/* ---------- Home: featured goal trajectory ---------- */
function homeTrajectory() {
  const open = S.goals.filter(g => !projectGoal(g).reached && metricSeries(g.metric).length); if (!open.length) return '';
  const pick = open.find(g => g.id === S.ui.homeGoal) || open.find(g => g.id === planGoal()?.id) || open[0];
  const info = metricInfo(pick.metric);
  return `<div class="hg-traj">
    ${open.length > 1 ? `<div class="chips wrap">${open.map(g => `<button class="chip sel ${g.id === pick.id ? 'on' : ''}" data-act="homeGoal" data-id="${g.id}">${esc(metricInfo(g.metric).label.replace(' (est. 1RM)', ' 1RM'))}</button>`).join('')}</div>` : ''}
    <div class="hg-traj-h"><b>${esc(info.label.replace(' (est. 1RM)', ' 1RM'))}: trajectory vs actual</b><button class="link" data-act="openGoal" data-id="${pick.id}">Details →</button></div>
    <p class="small hg-traj-s">${planStatus(pick) || '<span class="muted">Add a deadline to see a planned path.</span>'}</p>
    ${trajectoryChart(pick, 170)}
  </div>`;
}
A.homeGoal = el => { S.ui.homeGoal = el.dataset.id; save(); render(); };
