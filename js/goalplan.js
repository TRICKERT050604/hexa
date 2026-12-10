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
function maintenanceKcal() {
  const bmr = rmrPerMin() * 1440, from = addDays(today(), -28);
  const ex = S.logs.filter(l => l.date > from && l.date <= today()).reduce((a, l) => a + (l.kcal || 0), 0) / 28;
  return { bmr, exercise: ex, total: bmr * 1.3 + ex }; // 1.3 = daily life (NEAT + digestion); workouts added from your logs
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
function applyAutoTargets() {
  if (S.nutritionAuto === false) return false;
  const t = autoTargets(); if (!t) return false; const G = S.nutritionGoals; let ch = false;
  for (const k of ['calories', 'protein', 'carbs', 'fat']) if (G[k] !== t[k]) { G[k] = t[k]; ch = true; }
  return ch;
}
function autoTargetsCard() {
  const on = S.nutritionAuto !== false, t = autoTargets();
  const toggle = `<label class="check"><input type="checkbox" ${on ? 'checked' : ''} data-ch="nutAuto"> Update calories &amp; macros from my goal</label>`;
  if (!t) {
    const hasGoal = S.goals.some(g => g.metric === 'weight' || g.metric === 'bodyFat');
    return `<div class="auto-t">${toggle}<p class="muted small">${hasGoal && !measuredWeight() ? 'Log your weight on the Body tab and your targets will be set from your goal.' : hasGoal ? 'Your weight/body-fat goal is reached or needs more data (body fat needs weight, waist and neck).' : 'Set a weight or body-fat goal (with a deadline) on the Body tab and your calorie, protein, carb and fat targets will follow it automatically.'}</p>
      <button class="link" data-act="tab" data-tab="body">Go to goals →</button></div>`;
  }
  const g = t.goal, info = metricInfo(g.metric), dir = t.perWk < 0 ? 'lose' : 'gain';
  return `<div class="auto-t ${on ? '' : 'off'}">${toggle}
    <div class="auto-nums"><div><span>Calories</span><b>${fmtN(t.calories)}</b></div><div><span>Protein</span><b>${t.protein}g</b></div><div><span>Carbs</span><b>${t.carbs}g</b></div><div><span>Fat</span><b>${t.fat}g</b></div></div>
    <p class="small">Following <b>${esc(info.label)} → ${fmtN(g.target, 1)} ${info.unit}</b>${g.deadline ? ` by ${fmtDate(g.deadline, { month: 'short', day: 'numeric', year: 'numeric' })}` : ' (no deadline — steady pace)'} ${feasPill(goalFeasibility(g))}</p>
    <ul class="muted small auto-why">
      <li>Pace: ${dir} ${fmtN(Math.abs(t.perWk), 2)} lb/wk${t.capped ? ` — <span class="over-t">capped at the safe max; the deadline is too tight</span>` : ''} → ${t.perWk < 0 ? '−' : '+'}${fmtN(Math.abs(t.perWk * 500))} kcal/day</li>
      <li>Maintenance ≈ ${fmtN(t.maint.total)} kcal (resting ${fmtN(t.maint.bmr)} × 1.3 for daily life + ${fmtN(t.maint.exercise)} from your logged workouts)${t.floored ? ' — <span class="over-t">deficit limited to 30% of maintenance</span>' : ''}</li>
      <li>Protein: 0.8 g × ${fmtN(t.a.goalW, 1)} lb goal weight · fat ≥ 25% of calories · carbs fill the rest</li>
    </ul>
    ${on ? '<p class="muted small">Updates on its own as your weight, workouts and deadline change. Typing your own calorie or macro goal turns this off.</p>' : '<p class="muted small">Off — your own goals below are used.</p>'}</div>`;
}
C.nutAuto = el => { S.nutritionAuto = el.checked; applyAutoTargets(); save(); render(); toast(el.checked ? 'Targets now follow your goal' : 'Using your own targets'); };
