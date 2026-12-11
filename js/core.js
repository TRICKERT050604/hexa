'use strict';
/* ============================================================
   State, persistence, utilities, calculations
   ============================================================ */
const STORE_KEY = 'hexa.v1';

function defaultState() {
  return {
    version: 1,
    profile: { set: false, sex: 'male', age: 22, heightIn: 74, weightLb: 180 },
    foods: [],            // {id,date,name,serving,servings,n:{...per serving},t}
    foodLibrary: [],      // {id,name,serving,n}
    water: {},            // date -> oz
    incompleteDays: {},   // date -> timestamp marked; food stays logged but the day is left out of stats and graphs
    nutritionGoals: { calories: 2500, protein: 180, carbs: 250, fat: 80, water: 100 },
    sleep: [],            // {id,date(wake date),bed,wake}
    sleepGoal: { hours: 8, bedtime: '22:30' },
    workouts: [],         // {id,name,items:[...]}
    schedule: [],         // {id,workoutId,date,repeat:'none'|'weekly'}
    logs: [],             // {id,date,workoutId,schedId,name,items,duration,kcal,t}
    exSettings: {},       // exId -> {inc,repMin,repMax}
    draft: null,          // in-progress workout log
    measurements: [],     // {id,date,key,value,t}
    weighIn: { enabled: true, day: 0, since: null },
    goals: [],            // {id,metric,target,deadline}
    tasks: [],            // {id,title,done,due,subs:[],t,doneAt}
    ui: { tab: 'home', actTab: 'log', statTab: 'overview', calView: 'month', calDate: null, nutDate: null,
          bodyChart: ['weight'], editWorkout: null, liftSel: null, openTask: null },
  };
}

function mergeDefaults(base, saved) {
  for (const k of Object.keys(saved)) {
    if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k]) && saved[k] && typeof saved[k] === 'object' && !Array.isArray(saved[k])) {
      mergeDefaults(base[k], saved[k]);
    } else base[k] = saved[k];
  }
  return base;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return mergeDefaults(defaultState(), JSON.parse(raw));
  } catch (e) { console.warn('Load failed', e); }
  return defaultState();
}

let S = loadState();
let saveFlashTimer = null;
function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
    const el = document.getElementById('saved');
    if (el) {
      el.classList.add('on'); el.textContent = 'Saved';
      clearTimeout(saveFlashTimer);
      saveFlashTimer = setTimeout(() => { el.classList.remove('on'); el.textContent = typeof syncLabel === 'function' ? syncLabel() : 'Autosave on'; }, 1200);
    }
    if (typeof syncSoon === 'function') syncSoon();
  } catch (e) { console.error('Save failed', e); alert('Could not save — browser storage may be full or blocked. Export a backup from Settings.'); }
}

/* ---------- utils ---------- */
const pad = n => String(n).padStart(2, '0');
const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ds(new Date());
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return ds(d); };
const diffDays = (a, b) => Math.round((pd(a) - pd(b)) / 864e5);
const dow = s => pd(s).getDay();
const startOfWeek = s => addDays(s, -((dow(s) + 6) % 7)); // Monday
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDate = (s, o) => pd(s).toLocaleDateString(undefined, o || { month: 'short', day: 'numeric' });
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { if (v === '' || v == null) return null; const n = parseFloat(v); return isFinite(n) ? n : null; };
const r1 = n => Math.round(n * 10) / 10;
const fmtN = (n, d = 0) => (n == null || !isFinite(n)) ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: 0 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const tmin = t => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmtTime = t => { if (!t) return '—'; let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(m)}${ap}`; };
const fmtHrs = h => h == null ? '—' : `${Math.floor(h)}h ${pad(Math.round((h % 1) * 60))}m`;
const ageBracket = a => a < 20 ? '<20' : a < 30 ? '20s' : a < 40 ? '30s' : a < 50 ? '40s' : a < 60 ? '50s' : '60+';

/* ---------- body ---------- */
function latestMeasure(key, upTo) {
  let best = null;
  for (const m of S.measurements) {
    if (m.key !== key || (upTo && m.date > upTo)) continue;
    if (!best || m.date > best.date || (m.date === best.date && m.t > best.t)) best = m;
  }
  return best;
}
function measureSeries(key) {
  const byDate = {};
  for (const m of S.measurements) if (m.key === key) { if (!byDate[m.date] || m.t > byDate[m.date].t) byDate[m.date] = m; }
  return Object.values(byDate).sort((a, b) => a.date < b.date ? -1 : 1).map(m => ({ date: m.date, value: m.value }));
}
const bodyWeight = () => latestMeasure('weight')?.value || S.profile.weightLb || 180;
function rmrPerMin() { // Mifflin-St Jeor, kcal/min
  const kg = bodyWeight() * 0.4536, cm = (S.profile.heightIn || 70) * 2.54, a = S.profile.age || 25;
  return (10 * kg + 6.25 * cm - 5 * a + (S.profile.sex === 'female' ? -161 : 5)) / 1440;
}
function navyBodyFat(waist, neck, hips) {
  const h = S.profile.heightIn;
  if (!waist || !neck || !h) return null;
  if (S.profile.sex === 'female') {
    if (!hips || waist + hips - neck <= 0) return null;
    return r1(163.205 * Math.log10(waist + hips - neck) - 97.684 * Math.log10(h) - 78.387);
  }
  if (waist - neck <= 0) return null;
  return r1(86.010 * Math.log10(waist - neck) - 70.041 * Math.log10(h) + 36.76);
}
function addMeasure(date, key, value) {
  S.measurements = S.measurements.filter(m => !(m.date === date && m.key === key));
  S.measurements.push({ id: uid(), date, key, value, t: Date.now() });
}

/* ---------- calories ---------- */
function cardioMET(act, minutes, miles, incline) {
  if (!act) return 4;
  if (act.kind && miles > 0 && minutes > 0) {
    const mph = miles / (minutes / 60);
    if (act.kind === 'cycle') {
      const met = mph < 10 ? 4.0 : mph < 12 ? 6.8 : mph < 14 ? 8.0 : mph < 16 ? 10.0 : mph < 20 ? 12.0 : 15.8;
      return act.floor ? Math.max(met, act.met) : met;
    }
    const mpm = mph * 26.8224, g = (incline || 0) / 100;
    const running = act.kind === 'run' ? mph >= 4 : mph >= 5;
    const vo2 = running ? 3.5 + 0.2 * mpm + 0.9 * mpm * g : 3.5 + 0.1 * mpm + 1.8 * mpm * g; // ACSM
    const met = vo2 / 3.5;
    return act.floor ? Math.max(met, act.met) : met;
  }
  if (act.kind === 'walk' && incline > 0) return act.met + incline * 0.35; // rough incline bump without speed
  return act.met;
}
const kcalFrom = (met, minutes) => met * rmrPerMin() * minutes;
const SET_MIN = 2.5; // est. minutes per working set incl. rest

function itemKcal(it, strengthScale = 1) {
  if (it.type === 'strength') {
    const ex = EX[it.exId]; const sets = (it.sets && Array.isArray(it.sets)) ? it.sets.length : (it.setCount || 0);
    return kcalFrom(ex && ex.compound ? 5.0 : 3.5, sets * SET_MIN * strengthScale);
  }
  const act = ACT[it.actId];
  return kcalFrom(cardioMET(act, num(it.minutes) || 0, num(it.miles), num(it.incline)), num(it.minutes) || 0);
}
function sessionCalc(items, duration) {
  const strSets = items.filter(i => i.type === 'strength').reduce((a, i) => a + (Array.isArray(i.sets) ? i.sets.length : (i.setCount || 0)), 0);
  const cardioMin = items.filter(i => i.type !== 'strength').reduce((a, i) => a + (num(i.minutes) || 0), 0);
  let strMin = strSets * SET_MIN, scale = 1;
  if (duration && duration > cardioMin && strMin > 0) { scale = (duration - cardioMin) / strMin; strMin = duration - cardioMin; }
  const kcal = items.reduce((a, i) => a + itemKcal(i, scale), 0);
  return { kcal: Math.round(kcal), minutes: Math.round(strMin + cardioMin) };
}
function estimateWorkout(w) {
  const items = (w.items || []).map(i => i.type === 'strength' ? { ...i, setCount: i.sets } : i).map(i => ({ ...i, sets: undefined }));
  return sessionCalc(items, null);
}

/* ---------- strength ---------- */
function exSet(exId) {
  const s = S.exSettings[exId] || {};
  return { inc: s.inc ?? 5, repMin: s.repMin ?? 8, repMax: s.repMax ?? 12 };
}
const e1rm = (w, r) => r <= 0 ? 0 : (r === 1 ? w : w * (1 + r / 30)); // Epley
function loadOf(ex, w) { return ex && ex.bwFrac ? ex.bwFrac * bodyWeight() + (w || 0) : (w || 0); }

function exerciseHistory(exId) {
  const ex = EX[exId]; const out = [];
  for (const L of S.logs) for (const it of L.items) {
    if (it.type !== 'strength' || it.exId !== exId || !it.sets?.length) continue;
    const valid = it.sets.filter(s => num(s.r) > 0 && num(s.w) != null);
    if (!valid.length) continue;
    const topW = Math.max(...valid.map(s => num(s.w)));
    const repsAtTop = Math.max(...valid.filter(s => num(s.w) === topW).map(s => num(s.r)));
    const best = Math.max(...valid.map(s => e1rm(loadOf(ex, num(s.w)), num(s.r))));
    out.push({ date: L.date, t: L.t, topW, repsAtTop, e1rm: best, sets: valid, repMin: it.repMin, repMax: it.repMax,
      volume: valid.reduce((a, s) => a + num(s.w) * num(s.r), 0) });
  }
  return out.sort((a, b) => a.date === b.date ? a.t - b.t : (a.date < b.date ? -1 : 1));
}

/* Interval algorithm: if reps logged at the top weight exceed the top of the rep range → +1 unit. */
function recommend(exId) {
  const st = exSet(exId); const h = exerciseHistory(exId);
  if (!h.length) return { w: null, r: st.repMin, note: 'No history yet — log a starting weight.' };
  const last = h[h.length - 1];
  const repMax = last.repMax ?? st.repMax, repMin = last.repMin ?? st.repMin;
  if (last.repsAtTop > repMax) return { w: r1(last.topW + st.inc), r: repMin, up: true,
    note: `Last: ${last.repsAtTop} reps @ ${fmtN(last.topW, 1)} — beat the top of ${repMin}–${repMax}. Move up ${st.inc}.` };
  return { w: last.topW, r: Math.min(last.repsAtTop + 1, repMax + 1), up: false,
    note: `Last: ${last.repsAtTop} reps @ ${fmtN(last.topW, 1)}. Hit ${repMax + 1}+ reps to earn +${st.inc}.` };
}

function demoAvgBW() { return DEMO_BW[S.profile.sex === 'female' ? 'female' : 'male'][ageBracket(S.profile.age || 25)]; }
/* Baseline = a typical TRAINED lifter of your sex and age at YOUR body weight.
   std is an ordinary gym-goer's 1RM at the demographic average weight; trained lifters run ~20% above that.
   Strength grows slower than body weight, so it scales by (your weight / average weight)^⅔. */
const TRAINED_FACTOR = 1.2;
function baselineBW(asOf) { const w = latestMeasure('weight', asOf)?.value ?? latestMeasure('weight')?.value ?? S.profile.weightLb; return w > 60 ? w : demoAvgBW(); }
function avg1RM(ex, asOf) {
  const sexF = S.profile.sex === 'female' ? (LOWER_GROUPS.has(ex.group) ? FEMALE_FACTOR.lower : FEMALE_FACTOR.upper) : 1;
  const ref = demoAvgBW();
  return ex.std * TRAINED_FACTOR * ref * Math.pow(baselineBW(asOf) / ref, 2 / 3) * AGE_FACTOR[ageBracket(S.profile.age || 25)] * sexF;
}
/* Score per muscle group: best (e1RM / demographic average) over a window. 1.0 = average. */
function groupScores(asOf = today(), windowDays = 60) {
  const from = addDays(asOf, -windowDays); const out = {}; const best = {};
  for (const L of S.logs) {
    if (L.date > asOf || L.date < from) continue;
    for (const it of L.items) {
      if (it.type !== 'strength') continue; const ex = EX[it.exId]; if (!ex) continue;
      for (const s of it.sets || []) {
        const w = num(s.w), r = num(s.r); if (w == null || !(r > 0)) continue;
        const sc = e1rm(loadOf(ex, w), r) / avg1RM(ex, asOf);
        if (!best[ex.group] || sc > best[ex.group].sc) best[ex.group] = { sc, ex: ex.id };
      }
    }
  }
  for (const g of [...GROUPS, ...PERIPHERAL]) out[g] = best[g] ? best[g] : { sc: 0, ex: null };
  return out;
}

/* ---------- schedule ---------- */
function occurrences(from, to) {
  const out = [];
  for (const sc of S.schedule) {
    const w = S.workouts.find(x => x.id === sc.workoutId); if (!w) continue;
    if (sc.repeat === 'weekly') {
      let d = sc.date;
      if (d < from) { const k = Math.ceil(diffDays(from, d) / 7); d = addDays(d, k * 7); }
      for (; d <= to; d = addDays(d, 7)) {
        if ((sc.skip || []).includes(d)) continue;
        out.push({ sched: sc, workout: w, date: d, log: S.logs.find(l => l.schedId === sc.id && l.date === d) || null });
      }
    } else if (sc.date >= from && sc.date <= to) {
      out.push({ sched: sc, workout: w, date: sc.date, log: S.logs.find(l => l.schedId === sc.id && l.date === sc.date) || null });
    }
  }
  return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}

/* ---------- nutrition ---------- */
function dayTotals(date) {
  const t = {}; NUTRIENTS.forEach(n => t[n.key] = 0);
  for (const f of S.foods) if (f.date === date) for (const n of NUTRIENTS) t[n.key] += (num(f.n[n.key]) || 0) * (num(f.servings) || 1);
  t.water = S.water[date] || 0;
  t.count = S.foods.filter(f => f.date === date).length;
  return t;
}
const isIncomplete = date => !!(S.incompleteDays && S.incompleteDays[date]);
function setIncomplete(date, on) { S.incompleteDays = S.incompleteDays || {}; if (on) S.incompleteDays[date] = Date.now(); else delete S.incompleteDays[date]; }
function nutritionStatus(date) {
  const t = dayTotals(date); const g = nutGoals(date).calories;
  if (t.count && isIncomplete(date)) return 'incomplete';
  if (!t.count || !g) return 'none';
  const r = t.calories / g;
  return r > 1.05 ? 'over' : r < 0.95 ? 'under' : 'met';
}

/* ---------- sleep ---------- */
const sleepHours = (bed, wake) => { const b = tmin(bed), w = tmin(wake); if (b == null || w == null) return null; let d = w - b; if (d <= 0) d += 1440; return d / 60; };
const sleepFor = date => S.sleep.find(s => s.date === date) || null;
function sleepStatus(date) {
  const s = sleepFor(date); if (!s) return 'none';
  return sleepHours(s.bed, s.wake) >= (S.sleepGoal.hours || 8) - 0.01 ? 'met' : 'miss';
}

function activityStatus(date) {
  if (S.logs.some(l => l.date === date)) return 'met';
  const occ = occurrences(date, date);
  if (occ.length) return date < today() ? 'miss' : 'planned';
  return 'none';
}

/* ---------- weigh-in ---------- */
function weighInDue(on = today()) {
  if (!S.weighIn.enabled) return null;
  if (!S.measurements.some(m => m.key === 'weight' && m.date <= on)) return S.weighIn.since && S.weighIn.since <= on ? S.weighIn.since : on; // starting weigh-in
  const back = (dow(on) - S.weighIn.day + 7) % 7;
  const due = addDays(on, -back);
  if (S.weighIn.since && due < S.weighIn.since) return null;
  const done = S.measurements.some(m => m.key === 'weight' && m.date >= due);
  return done ? null : due;
}
function nextWeighIn(from = today()) {
  const fwd = (S.weighIn.day - dow(from) + 7) % 7; return addDays(from, fwd);
}

/* ---------- metrics (body / lift / endurance) ---------- */
function metricInfo(key) {
  if (BM[key]) return { label: BM[key].label, unit: BM[key].unit, kind: 'body' };
  if (key.startsWith('lift:')) { const ex = EX[key.slice(5)]; return { label: `${ex ? ex.name : key} (est. 1RM)`, unit: 'lb', kind: 'lift' }; }
  if (key.startsWith('dist:')) { const a = ACT[key.slice(5)]; return { label: `${a ? a.name : key} distance`, unit: 'mi', kind: 'endurance' }; }
  if (key.startsWith('pace:')) { const a = ACT[key.slice(5)]; return { label: `${a ? a.name : key} pace`, unit: 'min/mi', kind: 'endurance', lowerBetter: true }; }
  return { label: key, unit: '', kind: '?' };
}
function metricSeries(key) {
  if (BM[key]) return measureSeries(key);
  if (key.startsWith('lift:')) {
    const byDate = {}; for (const h of exerciseHistory(key.slice(5))) byDate[h.date] = Math.max(byDate[h.date] || 0, h.e1rm);
    return Object.entries(byDate).sort().map(([date, value]) => ({ date, value: r1(value) }));
  }
  if (key.startsWith('dist:') || key.startsWith('pace:')) {
    const id = key.slice(5), pace = key.startsWith('pace:'); const byDate = {};
    for (const L of S.logs) for (const it of L.items) {
      if (it.actId !== id || !(num(it.miles) > 0)) continue;
      const v = pace ? (num(it.minutes) / num(it.miles)) : num(it.miles);
      if (pace && !(num(it.minutes) > 0)) continue;
      byDate[L.date] = byDate[L.date] == null ? v : (pace ? Math.min(byDate[L.date], v) : Math.max(byDate[L.date], v));
    }
    return Object.entries(byDate).sort().map(([date, value]) => ({ date, value: r1(value) }));
  }
  return [];
}
/* Linear-trend projection of when a goal will be hit. */
function projectGoal(goal) {
  const ser = metricSeries(goal.metric); if (!ser.length) return { current: null };
  const current = ser[ser.length - 1].value; const target = num(goal.target);
  const start = goal.start ?? ser[0].value;
  const info = metricInfo(goal.metric);
  const wantUp = target > start || (target === start && !info.lowerBetter);
  const reached = wantUp ? current >= target : current <= target;
  const res = { current, start, target, reached };
  if (reached || ser.length < 2) return res;
  const lastDate = ser[ser.length - 1].date;
  let pts = ser.filter(p => diffDays(lastDate, p.date) <= 56);
  if (pts.length < 3) pts = ser.slice(-6);
  if (pts.length < 2) return res;
  const xs = pts.map(p => diffDays(p.date, pts[0].date)), ys = pts.map(p => p.value);
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  if (!sxx) return res;
  const slope = sxy / sxx; res.ratePerWeek = Math.round(slope * 7 * 100) / 100;
  if ((wantUp && slope <= 0) || (!wantUp && slope >= 0)) { res.wrongWay = true; return res; }
  const intercept = my - slope * mx; const xT = (target - intercept) / slope;
  const days = Math.ceil(xT);
  if (days > 3650) { res.tooFar = true; return res; }
  res.projected = addDays(pts[0].date, Math.max(days, diffDays(today(), pts[0].date)));
  return res;
}

/* ---------- tasks ---------- */
function autoTasks(date = today()) {
  const out = [];
  for (const o of occurrences(date, date)) out.push({ id: `sched:${o.sched.id}:${o.date}`, auto: 'workout', title: o.workout.name, sub: 'Scheduled workout', done: !!o.log, occ: o });
  const due = weighInDue(date);
  if (due) out.push({ id: 'weighin', auto: 'weighin', title: 'Weekly weigh-in', sub: `Weight · waist · neck${due < date ? ` (due ${fmtDate(due)})` : ''}`, done: false });
  return out;
}
function todoList() {
  const t = today();
  const auto = autoTasks(t).filter(a => !a.done);
  const manual = S.tasks.filter(x => !x.done).sort((a, b) => {
    if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : a.t - b.t;
    if (a.due) return -1; if (b.due) return 1; return a.t - b.t;
  });
  return [...auto, ...manual];
}
