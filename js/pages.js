'use strict';
/* ============================================================
   Pages: Home, Nutrition, Sleep, Body, Tasks (+ calendar)
   ============================================================ */
const PAGES = {}, A = {}, I = {}, C = {};

const card = (title, body, opts = {}) => `<section class="card ${opts.cls || ''}">${title ? `<div class="card-h"><h3>${title}</h3>${opts.right || ''}</div>` : ''}${body}</section>`;
const goLink = (tab, label) => `<button class="link" data-act="tab" data-tab="${tab}">${label} →</button>`;

/* ======================= HOME ======================= */
function greet() { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }

function itemSummary(w) {
  return (w.items || []).map(i => i.type === 'strength' ? (EX[i.exId]?.name || i.exId) : (ACT[i.actId]?.name || i.actId));
}
function forecast(t) {
  const occ = occurrences(t, t); const extra = S.logs.filter(l => l.date === t && !l.schedId);
  if (!occ.length && !extra.length) {
    const next = occurrences(addDays(t, 1), addDays(t, 21))[0];
    return `<div class="empty"><div class="big-ico">☾</div><b>Rest day</b><p class="muted">${next ? `Next up: <b>${esc(next.workout.name)}</b> · ${fmtDate(next.date, { weekday: 'short', month: 'short', day: 'numeric' })}` : 'Nothing scheduled. Build a workout in Activity.'}</p></div>`;
  }
  let o = '';
  for (const x of occ) {
    const est = estimateWorkout(x.workout); const names = itemSummary(x.workout);
    o += `<div class="fore ${x.log ? 'done' : ''}">
      <div class="fore-top"><div><b>${esc(x.workout.name)}</b><span class="muted small">${names.length} item${names.length === 1 ? '' : 's'} · ~${est.minutes} min · ~${fmtN(est.kcal)} kcal</span></div>
      ${x.log ? `<span class="pill ok">✓ Logged · ${fmtN(x.log.kcal)} kcal</span>` : `<div class="btns">${x.date === today() ? `<button class="btn sm primary" data-act="startLive" data-id="${x.workout.id}" data-sched="${x.sched.id}">▶ Start</button>` : ''}<button class="btn sm" data-act="quickLog" data-sched="${x.sched.id}" data-date="${x.date}">✓ Complete</button></div>`}</div>
      <div class="chips">${names.slice(0, 6).map(n => `<span class="chip">${esc(n)}</span>`).join('')}${names.length > 6 ? `<span class="chip">+${names.length - 6}</span>` : ''}</div></div>`;
  }
  for (const l of extra) o += `<div class="fore done"><div class="fore-top"><div><b>${esc(l.name)}</b><span class="muted small">${l.duration || ''}${l.duration ? ' min · ' : ''}${fmtN(l.kcal)} kcal</span></div><span class="pill ok">✓ Logged</span></div></div>`;
  return o;
}
function todoRow(x, compact) {
  if (x.auto === 'workout') return `<div class="todo auto"><button class="cb ${x.done ? 'on' : ''}" data-act="${x.done ? 'unlogOcc' : 'quickLog'}" data-sched="${x.occ.sched.id}" data-date="${x.occ.date}" aria-label="Complete"></button><div class="todo-t"><b>${esc(x.title)}</b><span>${x.sub}</span></div><span class="tag act">Workout</span></div>`;
  if (x.auto === 'weighin') return `<div class="todo auto"><button class="cb" data-act="tab" data-tab="body" aria-label="Go to weigh-in"></button><div class="todo-t"><b>${esc(x.title)}</b><span>${x.sub}</span></div><span class="tag body">Body</span></div>`;
  const subs = x.subs || []; const sd = subs.filter(s => s.done).length;
  return `<div class="todo"><button class="cb ${x.done ? 'on' : ''}" data-act="toggleTask" data-id="${x.id}" aria-label="Done"></button><div class="todo-t"><b>${esc(x.title)}</b><span>${x.due ? dueLabel(x.due) : '<span class="roll">↻ Rolling</span>'}${subs.length ? ` · ${sd}/${subs.length} subtasks` : ''}</span></div></div>`;
}
function dueLabel(d) { const n = diffDays(d, today()); return n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : n < 0 ? `<span class="late">Overdue · ${fmtDate(d)}</span>` : `Due ${fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}`; }
function top3() {
  const list = todoList().slice(0, 3);
  if (!list.length) return `<div class="empty"><div class="big-ico">✓</div><b>All clear</b><p class="muted">Nothing on the list.</p></div>`;
  return `<div class="todos">${list.map(x => todoRow(x)).join('')}</div>`;
}
function sleepMini(t) {
  const s = sleepFor(t); const goal = S.sleepGoal.hours;
  if (!s) return `<div class="empty"><div class="big-ico">☾</div><b>No sleep logged</b><p class="muted"><button class="link" data-act="tab" data-tab="sleep">Log last night →</button></p></div>`;
  const h = sleepHours(s.bed, s.wake); const pct = clamp(h / goal, 0, 1.2);
  return `<div class="sleep-mini"><div class="big-num">${Math.floor(h)}<small>h</small> ${pad(Math.round((h % 1) * 60))}<small>m</small></div>
    <div class="muted small">${fmtTime(s.bed)} → ${fmtTime(s.wake)} · goal ${goal}h</div>
    <div class="bar"><i style="width:${Math.min(pct, 1) * 100}%" class="${h >= goal ? 'ok' : 'low'}"></i></div>
    <div class="small ${h >= goal ? 'ok-t' : 'muted'}">${h >= goal ? 'Goal met' : `${fmtHrs(goal - h)} short of goal`}</div></div>`;
}
const BOX_TITLE = { met: 'met', miss: 'missed', none: 'no data', planned: 'planned', over: 'over goal', under: 'under goal', incomplete: 'incomplete — not counted' };
function weekStrip(t) {
  const mon = startOfWeek(t); let o = '<div class="week">';
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i); const sl = sleepStatus(d), nu = nutritionStatus(d), ac = activityStatus(d);
    o += `<button class="wday ${d === t ? 'today' : ''} ${d > t ? 'future' : ''}" data-act="calDay" data-date="${d}">
      <span class="wd">${DOW[dow(d)]}</span><span class="wn">${pd(d).getDate()}</span>
      <span class="boxes"><i class="box b-sleep s-${sl}" title="Sleep: ${BOX_TITLE[sl]}"></i><i class="box b-nut s-${nu}" title="Nutrition: ${BOX_TITLE[nu]}"></i><i class="box b-act s-${ac}" title="Activity: ${BOX_TITLE[ac]}"></i></span></button>`;
  }
  return o + `</div><div class="legend-mini"><span><i class="box b-sleep s-met"></i>Sleep</span><span><i class="box b-nut s-met"></i>Nutrition (±5%)</span><span><i class="box b-nut s-over"></i>Over</span><span><i class="box b-nut s-under"></i>Under</span><span><i class="box b-nut s-incomplete"></i>Incomplete</span><span><i class="box b-act s-met"></i>Activity</span></div>`;
}

function yesterdayIncomplete(t) {
  const y = addDays(t, -1), tot = dayTotals(y); if (!tot.count) return '';
  return isIncomplete(y)
    ? `<div class="inc-row on"><span><b>Yesterday marked incomplete</b><span class="muted small"> · ${fmtN(tot.calories)} kcal logged, left out of stats</span></span><button class="btn sm ghost" data-act="toggleIncomplete" data-date="${y}">Undo</button></div>`
    : `<div class="inc-row"><span class="muted small">Yesterday: ${fmtN(tot.calories)} kcal logged</span><button class="btn sm" data-act="toggleIncomplete" data-date="${y}">◐ Mark yesterday incomplete</button></div>`;
}
A.toggleIncomplete = el => { const d = el.dataset.date, on = !isIncomplete(d); setIncomplete(d, on); save(); render(); toast(on ? `${d === addDays(today(), -1) ? 'Yesterday' : fmtDate(d)} marked incomplete — food stays logged, but it’s left out of stats and graphs` : 'Counted again'); };

function goalsHome(t) {
  const goals = S.goals.map(g => {
    const info = metricInfo(g.metric), p = projectGoal(g);
    let prog = 0; if (p.current != null && p.start != null && p.target !== p.start) prog = clamp((p.current - p.start) / (p.target - p.start), 0, 1); if (p.reached) prog = 1;
    let st, cls;
    if (p.reached) { st = '✓ Reached'; cls = 'ok-t'; }
    else if (p.current == null) { st = 'No data yet'; cls = 'muted'; }
    else if (p.projected) { const late = g.deadline && p.projected > g.deadline; st = `${late ? 'Behind · ' : 'On pace · '}${fmtDate(p.projected, { month: 'short', day: 'numeric' })}`; cls = late ? 'over-t' : 'proj-t'; }
    else if (p.wrongWay) { st = 'Moving away'; cls = 'under-t'; }
    else { st = 'Need more data'; cls = 'muted'; }
    const dl = g.deadline ? diffDays(g.deadline, t) : null;
    return `<div class="hg clickable" data-act="openGoal" data-id="${g.id}" role="button"><div class="hg-top"><b>${esc(info.label.replace(' (est. 1RM)', ' 1RM'))}</b>${p.reached ? '' : feasPill(goalFeasibility(g))}<span class="small ${cls}">${st}</span></div>
      <div class="bar"><i class="ok" style="width:${prog * 100}%"></i></div>
      <div class="hg-meta"><span>${p.current != null ? fmtN(p.current, 1) : '—'} → <b>${fmtN(g.target, 1)}</b> ${info.unit}</span>${dl != null ? `<span class="deadline-t">${dl < 0 ? `${-dl}d past deadline` : dl === 0 ? 'Deadline today' : `${dl}d left`}</span>` : ''}</div></div>`;
  }).join('');
  // upcoming deadlines: goal deadlines + projected finishes + task due dates (overdue and next 21 days)
  const dls = [];
  for (const g of S.goals) { const lab = metricInfo(g.metric).label.replace(' (est. 1RM)', ' 1RM'); if (g.deadline && !projectGoal(g).reached) dls.push({ d: g.deadline, ic: '⚑', cls: 'ev-deadline', txt: `${lab} → ${fmtN(g.target, 1)}` }); }
  for (const x of S.tasks) if (!x.done && x.due && x.due <= addDays(t, 21)) dls.push({ d: x.due, ic: '•', cls: 'ev-task', txt: x.title, task: x.id });
  const wi = weighInDue(t) || nextWeighIn(t); if (S.weighIn.enabled && wi && wi <= addDays(t, 7)) dls.push({ d: wi, ic: '⚖', cls: 'ev-weigh', txt: 'Weigh-in' });
  dls.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const when = d => { const n = diffDays(d, t); return n < 0 ? `<span class="late">${-n}d overdue</span>` : n === 0 ? '<b>Today</b>' : n === 1 ? 'Tomorrow' : n < 7 ? fmtDate(d, { weekday: 'short' }) : fmtDate(d, { month: 'short', day: 'numeric' }); };
  const dlHTML = dls.slice(0, 7).map(x => `<div class="hd-row"><span class="hd-when">${when(x.d)}</span><span class="ev ${x.cls}">${x.ic}</span><span class="hd-txt">${esc(x.txt)}</span></div>`).join('');
  return `${homeTrajectory()}<div class="hg-wrap"><div><h4 class="hg-h">Goals</h4>${goals || `<p class="muted small">No goals yet. ${goLink('body', 'Set weight, body-fat, strength or endurance goals')}</p>`}</div>
    <div><h4 class="hg-h">Upcoming deadlines</h4>${dlHTML || '<p class="muted small">Nothing due in the next three weeks.</p>'}${dls.length > 7 ? `<p class="small">${goLink('tasks', `${dls.length - 7} more on the calendar`)}</p>` : ''}</div></div>`;
}

PAGES.home = () => {
  const t = today();
  return `<div class="page">
    <div class="page-head"><div><p class="eyebrow">${fmtDate(t, { weekday: 'long', month: 'long', day: 'numeric' })}</p><h1>${greet()}</h1></div></div>
    <div class="grid home-grid">
      ${card('Log food', `<div class="quick-food"><button class="btn" data-act="qFood" data-how="barcode"><b>▥</b>Scan barcode</button><button class="btn" data-act="qFood" data-how="label"><b>▤</b>Scan label</button><button class="btn" data-act="qFood" data-how="manual"><b>✎</b>Add manually</button></div>`, { cls: 'span-all c-qfood' })}
      ${card('Goals & deadlines', goalsHome(t), { cls: 'span-all c-goals', right: goLink('body', 'Edit goals') })}
      ${card('Nutrition', ringsBlock(t) + yesterdayIncomplete(t), { cls: 'c-rings', right: goLink('nutrition', 'Log food') })}
      ${card("Today's activity", forecast(t), { cls: 'c-fore', right: goLink('activity', 'Workouts') })}
      ${card('Up next', top3(), { cls: 'c-todo', right: goLink('tasks', 'All tasks') })}
      ${card('Hours slept', sleepMini(t), { cls: 'c-sleep', right: goLink('sleep', 'Sleep') })}
      ${card('This week', weekStrip(t), { cls: 'span-all' })}
      ${card('Suggestions', homeTipsHTML(), { cls: 'span-all c-tips' })}
    </div></div>`;
};

// home quick-add: always logs to today; results land in the Add food form on the Nutrition tab
A.qFood = el => {
  S.ui.nutDate = null;
  if (el.dataset.how === 'barcode') return A.scanBarcode();
  if (el.dataset.how === 'label') return A.scanLabel();
  S.ui.tab = 'nutrition'; save(); render();
  const c = document.querySelector('.c-add'); if (c) { c.scrollIntoView({ block: 'start' }); c.querySelector('input[name="name"]')?.focus({ preventScroll: true }); }
};

/* ======================= NUTRITION ======================= */
function nutDate() { return S.ui.nutDate || today(); }
function foodForm() {
  const d = S.ui.foodDraft || {};
  const v = k => esc(d[k] ?? '');
  const field = n => `<label class="nf ${n.sub ? 'sub' + n.sub : ''} ${n.main ? 'main' : ''}"><span>${n.label}</span><span class="nf-in"><input type="number" inputmode="decimal" min="0" step="any" name="${n.key}" value="${v(n.key)}" data-in="foodDraft" placeholder="0"><em>${n.unit}</em></span></label>`;
  return `<div class="food-form">
    <div class="scan-btns"><button class="btn" data-act="scanBarcode">▥ Scan barcode</button><button class="btn" data-act="scanLabel">▤ Scan nutrition label</button><button class="btn water-btn" data-act="openWater">💧 Add water</button></div>
    <div class="ff-top">${searchBox({ src: 'foods', pick: 'food', ph: 'Quick-fill from My Foods…' })}</div>
    <div class="row2"><label class="fld grow"><span>Food</span><input name="name" value="${v('name')}" data-in="foodDraft" placeholder="e.g. Greek yogurt"></label>
      <label class="fld"><span>Serving size</span><input name="serving" value="${v('serving')}" data-in="foodDraft" placeholder="1 cup (227g)"></label>
      <label class="fld sm"><span>Servings</span><input type="number" step="any" min="0" name="servings" value="${esc(d.servings ?? 1)}" data-in="foodDraft"></label></div>
    <div class="label-grid"><div class="nlabel"><div class="nl-h">Nutrition Facts <small>per serving</small></div>${NUTRIENTS.map(field).join('')}</div></div>
    <div class="ff-actions"><label class="check"><input type="checkbox" name="lib" ${d.lib === false ? '' : 'checked'} data-in="foodDraft"> Save to My Foods</label>
      <button class="btn ghost" data-act="clearFood">Clear</button><button class="btn primary" data-act="addFood">Add to ${nutDate() === today() ? 'today' : fmtDate(nutDate())}</button></div></div>`;
}
function waterBlock(date) {
  const oz = S.water[date] || 0, g = num(S.nutritionGoals.water) || 0;
  return `<div class="water"><div class="w-num"><b>${fmtN(oz)}</b> / ${fmtN(g)} oz water</div>
    <div class="bar water-bar"><i style="width:${g ? Math.min(oz / g, 1) * 100 : 0}%"></i></div>
    <div class="w-btns"><button class="btn sm" data-act="water" data-oz="-8">−8</button><button class="btn sm" data-act="water" data-oz="8">+8 oz</button><button class="btn sm" data-act="water" data-oz="16">+16 oz</button><button class="btn sm" data-act="water" data-oz="24">+24 oz</button><button class="btn sm" data-act="water" data-oz="33.8">+1 L</button></div></div>`;
}
function foodLogList(date) {
  const list = S.foods.filter(f => f.date === date).sort((a, b) => a.t - b.t);
  if (!list.length) return `<div class="empty slim"><p class="muted">Nothing logged ${date === today() ? 'today' : 'this day'} yet.</p></div>`;
  return `<table class="tbl food-tbl"><thead><tr><th>Food</th><th>Servings</th><th>kcal</th><th>P</th><th>C</th><th>F</th><th></th></tr></thead><tbody>${list.map(f => {
    const m = num(f.servings) || 1, g = k => fmtN((num(f.n[k]) || 0) * m, 1);
    return `<tr><td><b>${esc(f.name)}</b>${f.serving ? `<span class="muted small"> · ${esc(f.serving)}</span>` : ''}</td>
      <td><input class="mini" type="number" step="any" min="0" value="${esc(f.servings)}" data-ch="foodServ" data-id="${f.id}"></td>
      <td>${g('calories')}</td><td>${g('protein')}</td><td>${g('carbs')}</td><td>${g('fat')}</td>
      <td><button class="x" data-act="delFood" data-id="${f.id}" aria-label="Remove">×</button></td></tr>`;
  }).join('')}</tbody></table>`;
}
function nutrientTable(date) {
  const t = dayTotals(date), G = nutGoals(date), B = G._base;
  const row = (key, label, unit, val, sub) => {
    const goal = num(G[key]); const p = goal ? val / goal : 0;
    const cls = !goal ? '' : p > 1.05 ? 'over' : p >= 0.95 ? 'ok' : 'under';
    return `<tr class="${sub ? 'sub' : ''}"><td>${label}</td><td class="num">${fmtN(val, 1)} <span class="muted">${unit}</span></td>
      <td><input class="mini" type="number" min="0" step="any" placeholder="—" value="${B[key] ?? ''}" data-ch="nutGoal" data-k="${key}">${G._ex && (key === 'calories' || key === 'carbs') ? `<span class="ex-add" title="Added by today’s workouts">+${fmtN(key === 'calories' ? G._ex : Math.round(G._ex / 4))}</span>` : ''}</td>
      <td class="barcell">${goal ? `<div class="bar"><i class="${cls}" style="width:${Math.min(p, 1) * 100}%"></i></div><span class="small ${cls}-t">${Math.round(p * 100)}%</span>` : ''}</td></tr>`;
  };
  return `<table class="tbl nut-tbl"><thead><tr><th>Nutrient</th><th>Eaten</th><th>Goal</th><th></th></tr></thead><tbody>
    ${NUTRIENTS.map(n => row(n.key, n.label, n.unit, t[n.key], n.sub)).join('')}${row('water', 'Water', 'oz', t.water)}</tbody></table>`;
}
function calorieHistory(date) {
  const pts = []; for (let i = 20; i >= 0; i--) { const d = addDays(date, -i); const t = dayTotals(d); if (t.count && !isIncomplete(d)) { const st = nutritionStatus(d); pts.push({ date: d, value: Math.round(t.calories), color: st === 'over' ? 'var(--red)' : st === 'under' ? 'var(--under)' : 'var(--c-nut)' }); } }
  const g = num(nutGoals(date)._base.calories);
  return lineChart({ series: [{ name: 'Calories', points: pts }], goals: g ? [{ value: g, label: `Goal ${fmtN(g)}` }] : [], bars: true, zero: true, height: 220, xFrom: addDays(date, -20), xTo: date, empty: 'Log food to see your calorie history.', fmtL: v => fmtN(v) });
}
PAGES.nutrition = () => {
  const d = nutDate();
  return `<div class="page">
    <div class="page-head"><div><p class="eyebrow">Nutrition</p><h1>${d === today() ? 'Today' : fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}</h1></div>
      <div class="datenav"><button class="btn sm" data-act="nutShift" data-n="-1">‹</button><input type="date" value="${d}" data-ch="nutDate"><button class="btn sm" data-act="nutShift" data-n="1">›</button>${d !== today() ? '<button class="btn sm" data-act="nutToday">Today</button>' : ''}</div></div>
    <div class="grid nut-grid">
      ${dayTotals(d).count || isIncomplete(d) ? `<div class="span-all inc-banner ${isIncomplete(d) ? 'on' : ''}">${isIncomplete(d) ? `<span><b>◐ Incomplete day</b> — everything below stays logged, but this day is left out of the week boxes, calorie graph and stats.</span><button class="btn sm" data-act="toggleIncomplete" data-date="${d}">Count it again</button>` : `<span class="muted small">Didn’t log everything ${d === today() ? 'today' : 'this day'}?</span><button class="btn sm ghost" data-act="toggleIncomplete" data-date="${d}">◐ Mark incomplete</button>`}</div>` : ''}
      ${card('Rings', ringsBlock(d, 230) + waterBlock(d), { cls: 'c-rings' })}
      ${card('Add food', foodForm(), { cls: 'c-add' })}
      ${card('Food log', foodLogList(d), { cls: 'c-log' })}
      ${card('Label totals & goals', `${autoTargetsCard()}<p class="muted small">Set a goal for any label metric. Rings fill from the calorie, protein, carb and fat goals.</p>${nutrientTable(d)}`, { cls: 'c-tot' })}
      ${card('Custom foods', customFoodsCard(), { cls: 'span-all c-custom' })}
      ${card('Calories — last 3 weeks', calorieHistory(d), { cls: 'span-all' })}
    </div></div>`;
};
/* ---------- Custom foods (homemade / recipes) ---------- */
const QUICK_NUT = ['calories', 'protein', 'carbs', 'fat'];
function customFoodsCard() {
  const d = S.ui.customDraft || {}, batch = d.per === 'batch', editing = d.id && S.foodLibrary.some(f => f.id === d.id);
  const v = k => esc(d[k] ?? '');
  const nIn = n => `<label class="fld"><span>${n.key === 'calories' ? 'Calories' : n.label.replace('Total ', '')}</span><span class="nf-in"><input type="number" inputmode="decimal" min="0" step="any" name="${n.key}" value="${v(n.key)}" data-in="customDraft" placeholder="0"><em>${n.unit}</em></span></label>`;
  const extra = NUTRIENTS.filter(n => !QUICK_NUT.includes(n.key));
  const extraFilled = extra.some(n => d[n.key] !== undefined && d[n.key] !== '');
  const list = S.foodLibrary.filter(f => f.custom).sort((a, b) => a.name.localeCompare(b.name));
  const rows = list.map(f => `<div class="cf-row">
      <div class="cf-name"><b>${esc(f.name)}</b><span class="muted small">${f.serving ? esc(f.serving) : '1 serving'}${f.batchServings ? ` · batch makes ${fmtN(f.batchServings, 1)}` : ''}</span></div>
      <div class="cf-mac"><span><b>${fmtN(f.n.calories || 0)}</b> kcal</span><span>${fmtN(f.n.protein || 0, 1)}P</span><span>${fmtN(f.n.carbs || 0, 1)}C</span><span>${fmtN(f.n.fat || 0, 1)}F</span></div>
      <div class="cf-act"><button class="btn sm primary" data-act="logCustom" data-id="${f.id}">+ Log</button><button class="btn sm ghost" data-act="editCustom" data-id="${f.id}">Edit</button><button class="x" data-act="delCustom" data-id="${f.id}" aria-label="Delete ${esc(f.name)}">×</button></div></div>`).join('');
  return `<div class="cf-grid">
    <div class="cf-form">
      <h4>${editing ? 'Edit custom food' : 'New custom food'}</h4>
      <div class="row2"><label class="fld grow"><span>Name</span><input name="name" value="${v('name')}" data-in="customDraft" placeholder="e.g. Mom's chili"></label>
        <label class="fld"><span>Serving</span><input name="serving" value="${v('serving')}" data-in="customDraft" placeholder="1 bowl"></label></div>
      <div class="cf-per"><span class="muted small">Numbers are for</span><div class="seg"><button class="${batch ? '' : 'on'}" data-act="customPer" data-v="serving">One serving</button><button class="${batch ? 'on' : ''}" data-act="customPer" data-v="batch">Whole batch</button></div>
        ${batch ? `<label class="fld cf-bs"><span>Batch makes</span><span class="nf-in"><input type="number" inputmode="decimal" min="1" step="any" name="batchServings" value="${v('batchServings')}" data-in="customDraft" placeholder="6"><em>servings</em></span></label>` : ''}</div>
      <div class="cf-quick">${QUICK_NUT.map(k => nIn(NUT[k])).join('')}</div>
      <details class="cf-more" ${extraFilled ? 'open' : ''}><summary>Full nutrition label (optional)</summary><div class="cf-extra">${extra.map(nIn).join('')}</div></details>
      ${batch ? `<p class="muted small">Enter the totals for everything in the pot — Hexa divides by the number of servings.</p>` : ''}
      <div class="row-end">${editing || Object.keys(d).length ? '<button class="btn ghost" data-act="cancelCustom">' + (editing ? 'Cancel' : 'Clear') + '</button>' : ''}<button class="btn primary" data-act="saveCustom">${editing ? 'Save changes' : 'Save custom food'}</button></div>
    </div>
    <div class="cf-list"><h4>My custom foods <span class="muted">${list.length || ''}</span></h4>${rows || '<p class="muted small">Nothing saved yet. Homemade meals, recipes and anything without a barcode go here — they also show up in “Quick-fill from My Foods”.</p>'}</div>
  </div>`;
}
I.customDraft = el => { S.ui.customDraft = S.ui.customDraft || {}; S.ui.customDraft[el.name] = el.value; save(); };
A.customPer = el => { S.ui.customDraft = { ...(S.ui.customDraft || {}), per: el.dataset.v }; save(); render(); };
A.cancelCustom = () => { S.ui.customDraft = null; save(); render(); };
A.saveCustom = () => {
  const d = S.ui.customDraft || {}, name = (d.name || '').trim();
  if (!name) { toast('Give it a name first'); document.querySelector('[data-in=customDraft][name=name]')?.focus(); return; }
  const batch = d.per === 'batch', div = batch ? num(d.batchServings) : 1;
  if (batch && !(div > 0)) { toast('How many servings does the batch make?'); document.querySelector('[name=batchServings]')?.focus(); return; }
  const n = {}; NUTRIENTS.forEach(x => { const v = num(d[x.key]); if (v != null) n[x.key] = Math.round(v / div * 10) / 10; });
  if (n.calories == null && n.protein == null && n.carbs == null && n.fat == null) { toast('Add at least calories or one macro'); return; }
  const entry = { name, serving: (d.serving || '').trim(), n, custom: true, batchServings: batch ? div : null };
  const ex = (d.id && S.foodLibrary.find(f => f.id === d.id)) || S.foodLibrary.find(f => f.custom && f.name.toLowerCase() === name.toLowerCase());
  if (ex) Object.assign(ex, entry); else S.foodLibrary.push({ id: uid(), code: null, ...entry });
  S.ui.customDraft = null; save(); render(); toast(`${ex ? 'Updated' : 'Saved'} ${name}${batch ? ` · ${fmtN(n.calories || 0)} kcal per serving` : ''}`);
};
A.editCustom = el => {
  const f = S.foodLibrary.find(x => x.id === el.dataset.id); if (!f) return;
  S.ui.customDraft = { id: f.id, name: f.name, serving: f.serving, per: 'serving', ...Object.fromEntries(Object.entries(f.n).map(([k, v]) => [k, String(v)])) };
  save(); render(); document.querySelector('.c-custom')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};
A.delCustom = el => { const f = S.foodLibrary.find(x => x.id === el.dataset.id); if (!f || !confirm(`Delete “${f.name}” from your custom foods? Entries already in your food log stay.`)) return; S.foodLibrary = S.foodLibrary.filter(x => x.id !== f.id); if (S.ui.customDraft?.id === f.id) S.ui.customDraft = null; save(); render(); };
A.logCustom = el => {
  const f = S.foodLibrary.find(x => x.id === el.dataset.id); if (!f) return;
  S.foods.push({ id: uid(), date: nutDate(), name: f.name, serving: f.serving || '', servings: 1, n: { ...f.n }, t: Date.now() });
  save(); render(); toast(`Logged ${f.name} — change servings in the food log`);
};

A.nutShift = el => { S.ui.nutDate = addDays(nutDate(), +el.dataset.n); save(); render(); };
A.nutToday = () => { S.ui.nutDate = null; save(); render(); };
C.nutDate = el => { if (el.value) { S.ui.nutDate = el.value; save(); render(); } };
I.foodDraft = el => { S.ui.foodDraft = S.ui.foodDraft || {}; S.ui.foodDraft[el.name] = el.type === 'checkbox' ? el.checked : el.value; save(); };
A.clearFood = () => { S.ui.foodDraft = {}; save(); render(); };
A.addFood = () => {
  const d = S.ui.foodDraft || {}; const name = (d.name || '').trim();
  if (!name) { toast('Give the food a name first'); document.querySelector('[name=name]')?.focus(); return; }
  const n = {}; NUTRIENTS.forEach(x => { const v = num(d[x.key]); if (v != null) n[x.key] = v; });
  S.foods.push({ id: uid(), date: nutDate(), name, serving: d.serving || '', servings: num(d.servings) || 1, n, t: Date.now() });
  if (d.lib !== false) {
    const ex = S.foodLibrary.find(f => f.name.toLowerCase() === name.toLowerCase());
    if (ex) Object.assign(ex, { serving: d.serving || '', n, code: d.code || ex.code }); else S.foodLibrary.push({ id: uid(), name, serving: d.serving || '', n, code: d.code || null });
  }
  S.ui.foodDraft = {}; save(); render(); toast(`Added ${name}`);
};
A.delFood = el => { S.foods = S.foods.filter(f => f.id !== el.dataset.id); save(); render(); };
C.foodServ = el => { const f = S.foods.find(x => x.id === el.dataset.id); if (f) { f.servings = num(el.value) || 0; save(); render(); } };
C.nutGoal = el => {
  if (S.nutritionAuto !== false && autoTargets() && ['calories', 'protein', 'carbs', 'fat'].includes(el.dataset.k)) { S.nutritionAuto = false; toast('Auto targets turned off — you’re setting your own now'); }
  const v = num(el.value); if (v == null) delete S.nutritionGoals[el.dataset.k]; else S.nutritionGoals[el.dataset.k] = v; save(); render(); };
function waterModal() {
  const d = nutDate(), oz = S.water[d] || 0, g = num(S.nutritionGoals.water) || 0;
  return `<div class="overlay" data-act="closeWater"><div class="modal water-pop" data-stop="1">
    <div class="card-h"><h3>💧 Add water</h3><button class="x" data-act="closeWater" aria-label="Close">×</button></div>
    <p class="muted small">${d === today() ? 'Today' : fmtDate(d)}: <b>${fmtN(oz)}</b>${g ? ` / ${fmtN(g)}` : ''} oz so far</p>
    <label class="fld"><span>Ounces</span><span class="nf-in"><input id="water-oz" type="number" inputmode="decimal" min="0" step="any" placeholder="16" data-enter="addWaterPop"><em>oz</em></span></label>
    <div class="w-chips">${[8, 12, 16, 20, 24, 32].map(v => `<button class="btn sm" data-act="waterChip" data-oz="${v}">${v} oz</button>`).join('')}</div>
    <div class="row-end"><button class="btn ghost" data-act="closeWater">Cancel</button><button class="btn primary" data-act="addWaterPop">Add water</button></div>
  </div></div>`;
}
A.openWater = () => { S.ui.waterPop = true; render(); setTimeout(() => document.getElementById('water-oz')?.focus(), 50); };
A.closeWater = (el, e) => { if (e && e.target.closest('[data-stop]') && !e.target.closest('[data-act=closeWater]')) return; S.ui.waterPop = false; render(); };
A.waterChip = el => { const i = document.getElementById('water-oz'); if (i) { i.value = el.dataset.oz; i.focus(); } };
A.addWaterPop = () => {
  const v = num(document.getElementById('water-oz')?.value); if (!(v > 0)) { toast('Enter ounces'); return; }
  const d = nutDate(); S.water[d] = r1((S.water[d] || 0) + v); S.ui.waterPop = false; save(); render();
  toast(`💧 +${fmtN(v, 1)} oz · ${fmtN(S.water[d])} oz ${d === today() ? 'today' : 'on ' + fmtDate(d)}`);
};
A.water = el => { const d = nutDate(); S.water[d] = Math.max(0, r1((S.water[d] || 0) + +el.dataset.oz)); save(); render(); };

/* ======================= SLEEP ======================= */
PAGES.sleep = () => {
  const d = S.ui.sleepDate || today(); const ex = sleepFor(d); const prev = S.sleep.slice().sort((a, b) => a.date < b.date ? 1 : -1)[0];
  const bed = ex?.bed || prev?.bed || S.sleepGoal.bedtime || '22:30', wake = ex?.wake || prev?.wake || '06:30';
  const hrs = sleepHours(bed, wake); const goal = S.sleepGoal.hours;
  const last = n => { const v = []; for (let i = 0; i < n; i++) { const s = sleepFor(addDays(today(), -i)); if (s) v.push(sleepHours(s.bed, s.wake)); } return v; };
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const l7 = last(7), l30 = last(30), l14 = last(14);
  const hit = l14.length ? Math.round(l14.filter(h => h >= goal - 0.01).length / l14.length * 100) : null;
  const pts = [], bedPts = [];
  for (let i = 29; i >= 0; i--) { const dd = addDays(today(), -i); const s = sleepFor(dd); if (s) { pts.push({ date: dd, value: r1(sleepHours(s.bed, s.wake) * 100) / 100 }); let b = tmin(s.bed) / 60; if (b < 12) b += 24; bedPts.push({ date: dd, value: b }); } }
  let tb = tmin(S.sleepGoal.bedtime); tb = tb == null ? null : tb / 60 < 12 ? tb / 60 + 24 : tb / 60;
  const clock = v => { let h = Math.floor(v) % 24, m = Math.round((v % 1) * 60); if (m === 60) { h = (h + 1) % 24; m = 0; } return fmtTime(`${pad(h)}:${pad(m)}`); };
  const hist = S.sleep.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 14);
  return `<div class="page">
    <div class="page-head"><div><p class="eyebrow">Sleep</p><h1>${ex ? fmtHrs(sleepHours(ex.bed, ex.wake)) : 'Log last night'}</h1></div></div>
    <div class="grid sleep-grid">
      ${card('Last night', `<div class="sleep-form">
        <label class="fld"><span>Woke up on</span><input type="date" value="${d}" data-ch="sleepDate"></label>
        <label class="fld"><span>Bedtime</span><input type="time" value="${bed}" data-ch="sleepField" data-f="bed"></label>
        <label class="fld"><span>Wake time</span><input type="time" value="${wake}" data-ch="sleepField" data-f="wake"></label>
        <div class="sleep-calc"><b>${fmtHrs(hrs)}</b><span class="muted small">${ex ? 'saved' : 'not saved yet'}</span></div></div>
        <div class="row-end">${ex ? `<button class="btn ghost sm" data-act="delSleep" data-id="${ex.id}">Delete entry</button>` : `<button class="btn primary" data-act="saveSleep">Save ${fmtHrs(hrs)}</button>`}</div>
        <p class="muted small">Changing either time saves automatically.</p>`, { cls: 'c-sform' })}
      ${card('Sleep goal', `<div class="row2"><label class="fld"><span>Hours per night</span><input type="number" step="0.25" min="0" max="14" value="${goal}" data-ch="sleepGoal" data-f="hours"></label>
        <label class="fld"><span>Target bedtime</span><input type="time" value="${S.sleepGoal.bedtime || ''}" data-ch="sleepGoal" data-f="bedtime"></label></div>`, { cls: 'c-sgoal' })}
      ${card('Stats', `<div class="stats">
        <div><span>7-day avg</span><b>${fmtHrs(avg(l7))}</b></div><div><span>30-day avg</span><b>${fmtHrs(avg(l30))}</b></div>
        <div><span>Goal hit (14d)</span><b>${hit == null ? '—' : hit + '%'}</b></div><div><span>Avg bedtime (7d)</span><b>${bedPts.length ? clock(avg(bedPts.slice(-7).map(p => p.value))) : '—'}</b></div></div>`, { cls: 'c-sstat' })}
      ${card('Hours slept — 30 days', lineChart({ series: [{ name: 'Hours', points: pts, color: 'var(--c-sleep)' }], goals: [{ value: goal, label: `Goal ${goal}h` }], height: 220, empty: 'Log a few nights to see the trend.', fmtL: v => fmtN(v, 1) + 'h' }), { cls: 'span-all' })}
      ${card('Bedtime — 30 days', lineChart({ series: [{ name: 'Bedtime', points: bedPts, color: 'var(--s2)' }], goals: tb ? [{ value: tb, label: `Target ${fmtTime(S.sleepGoal.bedtime)}` }] : [], height: 200, empty: 'No bedtimes yet.', fmtL: clock }), { cls: 'span-all' })}
      ${card('History', hist.length ? `<table class="tbl"><thead><tr><th>Woke</th><th>Bed</th><th>Wake</th><th>Hours</th><th></th></tr></thead><tbody>${hist.map(s => { const h = sleepHours(s.bed, s.wake); return `<tr><td>${fmtDate(s.date, { weekday: 'short', month: 'short', day: 'numeric' })}</td><td>${fmtTime(s.bed)}</td><td>${fmtTime(s.wake)}</td><td class="${h >= goal ? 'ok-t' : 'under-t'}">${fmtHrs(h)}</td><td><button class="x" data-act="delSleep" data-id="${s.id}">×</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="muted">No entries yet.</p>', { cls: 'span-all' })}
    </div></div>`;
};
function upsertSleep(date, bed, wake) {
  const ex = sleepFor(date); if (ex) Object.assign(ex, { bed, wake }); else S.sleep.push({ id: uid(), date, bed, wake });
}
C.sleepDate = el => { if (el.value) { S.ui.sleepDate = el.value === today() ? null : el.value; save(); render(); } };
C.sleepField = el => {
  const form = el.closest('.card'); const bed = form.querySelector('[data-f=bed]').value, wake = form.querySelector('[data-f=wake]').value;
  if (bed && wake) { upsertSleep(S.ui.sleepDate || today(), bed, wake); save(); render(); }
};
A.saveSleep = el => { const form = el.closest('.card'); upsertSleep(S.ui.sleepDate || today(), form.querySelector('[data-f=bed]').value, form.querySelector('[data-f=wake]').value); save(); render(); toast('Sleep saved'); };
A.delSleep = el => { S.sleep = S.sleep.filter(s => s.id !== el.dataset.id); save(); render(); };
C.sleepGoal = el => { S.sleepGoal[el.dataset.f] = el.dataset.f === 'hours' ? (num(el.value) || 8) : el.value; save(); render(); };

/* ======================= BODY ======================= */
const MEASURE_FIELDS = ['weight', 'neck', 'shoulders', 'chest', 'lats', 'waist', 'hips', 'biceps', 'triceps', 'forearm', 'wrist', 'thighs', 'calves', 'head', 'sleeve', 'shoulderWidth', 'inseam'];
function mField(date, key, extra = '') {
  const m = S.measurements.find(x => x.date === date && x.key === key); const last = latestMeasure(key);
  return `<label class="fld m-fld ${extra}" ${BM[key].hint ? `title="${esc(BM[key].hint)}"` : ''}><span>${BM[key].label}${key === 'bodyFat' && m?.auto ? ' <em class="muted">(calc)</em>' : ''}</span><span class="nf-in"><input type="number" inputmode="decimal" step="any" min="0" value="${m ? m.value : ''}" placeholder="${last ? fmtN(last.value, 1) : ''}" data-ch="measure" data-date="${date}" data-k="${key}"><em>${BM[key].unit}</em></span></label>`;
}
function recalcBF(date) { // always calculated (U.S. Navy method), never entered by hand
  const asOf = k => latestMeasure(k, date)?.value;
  S.measurements = S.measurements.filter(m => !(m.date === date && m.key === 'bodyFat'));
  const bf = navyBodyFat(asOf('waist'), asOf('neck'), asOf('hips'));
  if (bf != null && bf > 2 && bf < 60) S.measurements.push({ id: uid(), date, key: 'bodyFat', value: bf, auto: true, t: Date.now() });
}
function recalcAllBF() {
  const dates = [...new Set(S.measurements.filter(m => ['waist', 'neck', 'hips', 'bodyFat'].includes(m.key)).map(m => m.date))];
  S.measurements = S.measurements.filter(m => m.key !== 'bodyFat');
  dates.forEach(recalcBF);
}
function metricOptions(selected) {
  const groups = [['Body', BODY_METRICS.map(m => [m.key, `${m.label} (${m.unit})`])]];
  for (const g of [...GROUPS, ...PERIPHERAL]) groups.push([`Strength — ${GROUP_LABEL[g]}`, EXERCISES.filter(e => e.group === g).map(e => [`lift:${e.id}`, `${e.name} (est. 1RM)`])]);
  groups.push(['Endurance — distance', CARDIO.filter(a => a.dist).map(a => [`dist:${a.id}`, `${a.name} distance (mi)`])]);
  groups.push(['Endurance — pace', CARDIO.filter(a => a.dist).map(a => [`pace:${a.id}`, `${a.name} pace (min/mi)`])]);
  return groups.map(([lab, opts]) => `<optgroup label="${lab}">${opts.map(([v, l]) => `<option value="${v}" ${v === selected ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('');
}
function goalRow(g) {
  const info = metricInfo(g.metric), p = projectGoal(g); const unit = info.unit;
  let prog = 0; if (p.current != null && p.start != null && p.target !== p.start) prog = clamp((p.current - p.start) / (p.target - p.start), 0, 1);
  if (p.reached) prog = 1;
  let proj;
  if (p.current == null) proj = '<span class="muted">No data yet</span>';
  else if (p.reached) proj = '<span class="ok-t">✓ Reached</span>';
  else if (p.projected) { const late = g.deadline && p.projected > g.deadline; proj = `<span class="${late ? 'over-t' : 'proj-t'}">On pace for ${fmtDate(p.projected, { month: 'short', day: 'numeric', year: 'numeric' })}</span>${late ? ' <span class="small over-t">(after deadline)</span>' : ''}`; }
  else if (p.wrongWay) proj = '<span class="under-t">Trend is moving away from goal</span>';
  else if (p.tooFar) proj = '<span class="muted">More than 10 years at current pace</span>';
  else proj = '<span class="muted">Need more data points</span>';
  const f = goalFeasibility(g);
  return `<div class="goal clickable" data-act="openGoal" data-id="${g.id}" role="button"><div class="goal-top"><b>${esc(info.label)}</b>${p.reached ? '' : feasPill(f)}<button class="x" data-act="delGoal" data-id="${g.id}">×</button></div>
    <div class="goal-nums">${fmtN(p.current, 1)} → <b>${fmtN(g.target, 1)}</b> ${unit}${p.ratePerWeek ? ` <span class="muted small">· ${p.ratePerWeek > 0 ? '+' : ''}${p.ratePerWeek} ${unit}/wk</span>` : ''}</div>
    <div class="bar"><i class="ok" style="width:${prog * 100}%"></i></div>
    <div class="goal-meta">${proj}${g.deadline ? `<span class="deadline-t">Deadline ${fmtDate(g.deadline, { month: 'short', day: 'numeric', year: 'numeric' })}</span>` : ''}</div>
    ${!p.reached && f?.note ? `<p class="muted small feas-note">${esc(f.note)}</p>` : ''}
    ${planGoal()?.id === g.id && S.nutritionAuto !== false ? `<p class="small feas-note">🍽 Your nutrition targets follow this goal: <b>${fmtN(S.nutritionGoals.calories)} kcal · ${fmtN(S.nutritionGoals.protein)} g protein</b> <button class="link" data-act="tab" data-tab="nutrition">See targets →</button></p>` : ''}</div>`;
}
function chartableMetrics() {
  const out = BODY_METRICS.map(m => m.key);
  const lifts = new Set(), dists = new Set();
  for (const L of S.logs) for (const it of L.items) { if (it.type === 'strength' && it.sets?.length) lifts.add(it.exId); else if (num(it.miles) > 0) dists.add(it.actId); }
  lifts.forEach(id => out.push('lift:' + id)); dists.forEach(id => { out.push('dist:' + id); out.push('pace:' + id); });
  for (const g of S.goals) if (!out.includes(g.metric)) out.push(g.metric);
  return out;
}
function bodyChart() {
  const sel = (S.ui.bodyChart || []).filter(k => metricInfo(k).kind !== '?');
  const chips = chartableMetrics().map(k => `<button class="chip sel ${sel.includes(k) ? 'on' : ''}" data-act="toggleChart" data-k="${k}">${esc(metricInfo(k).label.replace(' (est. 1RM)', ' 1RM'))}</button>`).join('');
  const leftUnit = sel.length ? metricInfo(sel[0]).unit : null;
  const series = sel.map((k, i) => { const inf = metricInfo(k); return { name: `${inf.label} (${inf.unit})`, axis: i === 0 || inf.unit === leftUnit ? 'left' : 'right', points: metricSeries(k) }; });
  const goals = []; S.goals.forEach(g => { const i = sel.indexOf(g.metric); if (i >= 0) goals.push({ value: num(g.target), axis: series[i].axis, label: `${metricInfo(g.metric).label.split(' (')[0]} goal` }); });
  return `<div class="chips wrap">${chips}</div>${sel.length ? lineChart({ series, goals, height: 260, empty: 'No data for that selection yet.' }) : '<div class="empty-chart">Pick one or more metrics above. Two with different units get side-by-side axes.</div>'}`;
}
PAGES.body = () => {
  const t = today(); const due = weighInDue(t); const wDate = S.ui.weighDate || due || t; const mDate = S.ui.measureDate || t;
  const fem = S.profile.sex === 'female';
  const bf = latestMeasure('bodyFat'), w = latestMeasure('weight');
  const latestRows = BODY_METRICS.map(m => { const ser = measureSeries(m.key); if (!ser.length) return ''; const cur = ser[ser.length - 1], prev = ser.length > 1 ? ser[ser.length - 2] : null; const dlt = prev ? cur.value - prev.value : null;
    return `<tr><td>${m.label}</td><td class="num"><b>${fmtN(cur.value, 1)}</b> ${m.unit}</td><td class="num ${dlt > 0 ? 'up' : dlt < 0 ? 'down' : ''}">${dlt == null ? '' : (dlt > 0 ? '+' : '') + fmtN(dlt, 1)}</td><td class="muted small">${fmtDate(cur.date)}</td></tr>`; }).join('');
  return `<div class="page">
    <div class="page-head"><div><p class="eyebrow">// body</p><h1>${w ? fmtN(w.value, 1) + ' lb' : 'Measurements'}${bf ? ` <span class="h-sub">· ${fmtN(bf.value, 1)}% body fat</span>` : ''}</h1></div></div>
    <div class="grid body-grid">
      ${card('Wireframe', `<div class="wf-ctl-host">${wfControls()}</div><div class="wf-wrap">${bodySVG()}</div><p class="muted small center">${fem ? 'Female' : 'Male'} · ${S.profile.age} · ${Math.floor(S.profile.heightIn / 12)}′${r1(S.profile.heightIn % 12)}″ · grey "est" values are defaults until you measure them. Muscle lines sharpen as body fat drops and measurements grow.</p>`, { cls: 'c-wf' })}
      ${card('Weekly weigh-in', `${due ? `<div class="notice">Weigh-in due ${due === t ? 'today' : 'since ' + fmtDate(due, { weekday: 'long', month: 'short', day: 'numeric' })} — it's on your to-do list.</div>` : `<div class="notice ok">Up to date. Next weigh-in: ${fmtDate(nextWeighIn(addDays(t, 1)), { weekday: 'long', month: 'short', day: 'numeric' })}.</div>`}
        <div class="row2"><label class="fld"><span>Date</span><input type="date" value="${wDate}" data-ch="weighDate"></label></div>
        <div class="row3">${mField(wDate, 'weight')}${mField(wDate, 'waist')}${mField(wDate, 'neck')}${fem ? mField(wDate, 'hips') : ''}</div>
        <p class="muted small">Body fat is calculated automatically (U.S. Navy method: waist, neck${fem ? ', hips' : ''}, height, sex) — no need to enter it. Values save as you type.</p>
        <p class="muted small">Waist: ${esc(BM.waist.hint.toLowerCase())}.</p>
        <div class="row2 sched"><label class="check"><input type="checkbox" ${S.weighIn.enabled ? 'checked' : ''} data-ch="weighEnabled"> Recurring weigh-in every</label>
          <select data-ch="weighDay">${DOW_FULL.map((n, i) => `<option value="${i}" ${S.weighIn.day === i ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`, { cls: 'c-weigh' })}
      ${card('Latest', latestRows ? `<table class="tbl"><tbody>${latestRows}</tbody></table>` : '<p class="muted">No measurements yet.</p>', { cls: 'c-latest' })}
      ${card('All measurements', `<div class="row2"><label class="fld"><span>Date</span><input type="date" value="${mDate}" data-ch="measureDate"></label></div>
        <div class="m-grid">${MEASURE_FIELDS.map(k => mField(mDate, k)).join('')}</div>
        <p class="muted small">Shoulders: ${esc(BM.shoulders.hint.toLowerCase())}. It’s one measurement around both shoulders, not each side.</p>
        <p class="muted small">Lats: ${esc(BM.lats.hint.toLowerCase())}.</p>
        <p class="muted small">Tailor’s measurements — sleeve: ${esc(BM.sleeve.hint.toLowerCase())}. Shoulder width: ${esc(BM.shoulderWidth.hint.toLowerCase())}. Inseam: ${esc(BM.inseam.hint.toLowerCase())}.</p>
        <p class="muted small">Submit any subset, any day. Placeholders show your latest value. Measurements feed the wireframe body.</p>`, { cls: 'span-all' })}
      ${card('Goals', `<div class="goals">${S.goals.map(goalRow).join('') || '<p class="muted">No goals yet.</p>'}</div>
        <div class="goal-add"><label class="fld grow"><span>Metric</span><select id="g-metric">${metricOptions('weight')}</select></label>
          <label class="fld sm"><span>Target</span><input id="g-target" type="number" step="any"></label>
          <label class="fld"><span>Deadline (optional)</span><input id="g-deadline" type="date"></label>
          <button class="btn primary" data-act="addGoal">Add goal</button></div>
        <p class="muted small">Projected dates use the linear trend of your last ~8 weeks of data. Deadlines and projections appear on the Tasks calendar.</p>`, { cls: 'span-all' })}
      ${card('Graph', bodyChart(), { cls: 'span-all' })}
      ${card('Clothing sizes', clothingSizes(), { cls: 'span-all c-sizes' })}
    </div></div>`;
};

/* ---------- clothing size recommendations (US sizing, from body measurements) ---------- */
function clothingSizes() {
  const fem = S.profile.sex === 'female', Hin = S.profile.heightIn || 70;
  const get = k => latestMeasure(k)?.value;
  const est = { sleeve: Math.round(Hin * 0.47), inseam: Math.round(Hin * (fem ? 0.44 : 0.45)) };
  const val = k => get(k) != null ? { v: get(k), est: false } : est[k] != null ? { v: est[k], est: true } : null;
  const basis = list => `<div class="sz-basis">${list.map(([lbl, k]) => { const x = val(k); return x ? `${lbl} ${fmtN(x.v, 1)}″${x.est ? ' <em>est</em>' : ''}` : ''; }).filter(Boolean).join(' · ')}</div>`;
  const need = keys => { const miss = keys.filter(k => get(k) == null); return miss.length ? `<p class="muted small">Add your ${miss.map(k => BM[k].label.toLowerCase()).join(' and ')} under All measurements.</p>` : ''; };
  const pick = (table, v) => { for (const [max, size] of table) if (v <= max) return size; return table[table.length - 1][1]; };
  const bubble = (title, size, lines, bas, missing) => `<div class="sz"><div class="sz-t">${title}</div>${missing || `<div class="sz-big">${size}</div>${lines.map(l => `<div class="sz-l">${l}</div>`).join('')}${bas}`}</div>`;
  const chest = get('chest'), waist = get('waist'), neck = get('neck'), hips = get('hips'), thighs = get('thighs');
  const length = Hin < 68 ? ['S', 'Short'] : Hin < 72 ? ['R', 'Regular'] : Hin < 76 ? ['L', 'Long'] : ['XL', 'Extra long'];
  let shirt, blazer, pants;
  if (!fem) {
    const drop = chest != null && waist != null ? chest - waist : null;
    const fit = drop == null ? '' : drop >= 8 ? 'Athletic or slim fit — you have a big chest-to-waist drop' : drop >= 5 ? 'Slim or tailored fit' : 'Classic or regular fit';
    const sl = val('sleeve');
    shirt = bubble('Shirt', chest != null ? pick([[37, 'S'], [40, 'M'], [43, 'L'], [46, 'XL'], [49, 'XXL'], [99, '3XL']], chest) : '', [
      neck != null ? `Dress shirt <b>${fmtN(Math.ceil((neck + 0.5) * 2) / 2, 1)} / ${Math.round(sl.v)}</b> <span class="muted">(neck / sleeve)</span>` : '', fit].filter(Boolean),
      basis([['chest', 'chest'], ['neck', 'neck'], ['sleeve', 'sleeve']]), need(['chest', 'neck']));
    const jsz = chest != null ? Math.round(chest / 2) * 2 : null;
    const sw = get('shoulderWidth');
    blazer = bubble('Blazer / suit jacket', jsz != null ? `${jsz}${length[0]}` : '', [
      `${length[1]} length for ${Math.floor(Hin / 12)}′${Math.round(Hin % 12)}″`,
      drop != null && drop >= 7 ? 'Look for an athletic cut (drop 7–8), or have the waist taken in' : '',
      sw != null ? `Shoulder seams should sit right at your ${fmtN(sw, 1)}″ shoulder width — the one thing a tailor can’t fix` : 'Shoulder fit matters most; a tailor can fix almost everything else'].filter(Boolean),
      basis([['chest', 'chest'], ['waist', 'waist'], ['shoulders', 'shoulderWidth']]), need(['chest']));
    const ins = val('inseam');
    const pw = waist != null ? Math.round(waist - 1) : null, pwSize = pw == null ? null : pw >= 36 && pw % 2 ? `${pw - 1}–${pw + 1}` : pw;
    const taper = thighs != null && waist != null && thighs / waist >= 0.72;
    pants = bubble('Pants', pw != null ? `${pwSize} × ${Math.round(ins.v)}` : '', [
      '<span class="muted">waist × inseam</span>',
      taper ? 'Athletic-taper cut — roomier thighs, narrower ankle' : 'Slim or straight cut',
      'Pants sit ~1″ below where you measure waist, so the size runs a touch smaller'],
      basis([['waist', 'waist'], ['inseam', 'inseam'], ['thighs', 'thighs']]), need(['waist']));
  } else {
    shirt = bubble('Top', chest != null ? pick([[33.5, 'XS'], [35.5, 'S'], [37.5, 'M'], [40, 'L'], [43, 'XL'], [99, 'XXL']], chest) : '', [], basis([['bust', 'chest']]), need(['chest']));
    const bz = chest != null ? pick([[33, '0'], [34, '2'], [35, '4'], [36, '6'], [37, '8'], [38, '10'], [39.5, '12'], [41, '14'], [42.5, '16'], [99, '18']], chest) : '';
    blazer = bubble('Blazer', bz, [Hin < 64 ? 'Petite' : Hin >= 69 ? 'Tall / long' : 'Regular length'], basis([['bust', 'chest'], ['waist', 'waist']]), need(['chest']));
    const wS = waist != null ? +pick([[25, 0], [26, 2], [27, 4], [28, 6], [29, 8], [30, 10], [31.5, 12], [33, 14], [34.5, 16], [99, 18]], waist) : null;
    const hS = hips != null ? +pick([[35, 0], [36, 2], [37, 4], [38, 6], [39, 8], [40, 10], [41.5, 12], [43, 14], [44.5, 16], [99, 18]], hips) : null;
    const ins = val('inseam');
    pants = bubble('Pants', wS != null || hS != null ? String(Math.max(wS ?? 0, hS ?? 0)) : '', [
      ins.v < 29 ? 'Petite inseam' : ins.v >= 33 ? 'Tall / long inseam' : 'Regular inseam', 'Sized to the larger of your waist and hips'],
      basis([['waist', 'waist'], ['hips', 'hips'], ['inseam', 'inseam']]), need(['waist', 'hips']));
  }
  return `<div class="sz-grid">${shirt}${blazer}${pants}</div>
    <p class="muted small">US sizing from your latest measurements — brands vary, so treat these as a starting point. "est" values are estimated from your height until you measure them.</p>`;
}
C.measure = el => {
  const date = el.dataset.date, key = el.dataset.k, v = num(el.value);
  S.measurements = S.measurements.filter(m => !(m.date === date && m.key === key));
  if (v != null && v > 0) S.measurements.push({ id: uid(), date, key, value: v, t: Date.now() });
  if (['waist', 'neck', 'hips'].includes(key)) recalcAllBF();
  save(); render();
};
C.weighDate = el => { S.ui.weighDate = el.value || null; save(); render(); };
C.measureDate = el => { S.ui.measureDate = el.value || null; save(); render(); };
C.weighEnabled = el => { S.weighIn.enabled = el.checked; save(); render(); };
C.weighDay = el => { S.weighIn.day = +el.value; save(); render(); };
A.addGoal = () => {
  const metric = document.getElementById('g-metric').value, target = num(document.getElementById('g-target').value), deadline = document.getElementById('g-deadline').value || null;
  if (target == null) { toast('Enter a target value'); return; }
  const ser = metricSeries(metric);
  S.goals.push({ id: uid(), metric, target, deadline, start: ser.length ? ser[ser.length - 1].value : null, created: today() });
  if (!S.ui.bodyChart.includes(metric)) S.ui.bodyChart.push(metric);
  save(); render(); const f = goalFeasibility(S.goals.at(-1)); toast(f?.level != null ? `Goal added · difficulty: ${f.label}` : 'Goal added');
};
A.delGoal = el => { if (!confirm('Delete this goal?')) return; S.goals = S.goals.filter(g => g.id !== el.dataset.id); if (S.ui.goalOpen === el.dataset.id) S.ui.goalOpen = null; save(); render(); };
A.toggleChart = el => { const k = el.dataset.k; const a = S.ui.bodyChart; const i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); save(); render(); };

/* ======================= TASKS + CALENDAR ======================= */
function calEvents(from, to) {
  const ev = {}; const push = (d, e) => (ev[d] = ev[d] || []).push(e);
  for (const o of occurrences(from, to)) push(o.date, { type: o.log ? 'done' : (o.date < today() ? 'missed' : 'workout'), label: o.workout.name, occ: o });
  for (const l of S.logs) if (!l.schedId && l.date >= from && l.date <= to) push(l.date, { type: 'done', label: l.name, log: l });
  for (const t of S.tasks) if (t.due && t.due >= from && t.due <= to) push(t.due, { type: 'task', label: t.title, task: t, done: t.done });
  if (S.weighIn.enabled) {
    const f0 = S.weighIn.since && S.weighIn.since > from ? S.weighIn.since : from;
    let d = addDays(f0, (S.weighIn.day - dow(f0) + 7) % 7);
    for (; d <= to; d = addDays(d, 7)) {
      const done = S.measurements.some(m => m.key === 'weight' && m.date >= d && m.date < addDays(d, 7));
      push(d, { type: 'weigh', label: 'Weigh-in', done });
    }
  }
  for (const g of S.goals) {
    const lab = metricInfo(g.metric).label.replace(' (est. 1RM)', ' 1RM');
    if (g.deadline && g.deadline >= from && g.deadline <= to) push(g.deadline, { type: 'deadline', label: `Deadline: ${lab} → ${fmtN(g.target, 1)}`, goal: g });
    const p = projectGoal(g); if (p.projected && p.projected >= from && p.projected <= to) push(p.projected, { type: 'projected', label: `Projected: ${lab} → ${fmtN(g.target, 1)}`, goal: g });
  }
  return ev;
}
const EV_ICON = { workout: '◆', done: '✓', missed: '✕', task: '•', weigh: '⚖', deadline: '⚑', projected: '◇' };
const pill = e => `<span class="ev ev-${e.type} ${e.done ? 'is-done' : ''}" title="${esc(e.label)}">${EV_ICON[e.type]} ${esc(e.label)}</span>`;
function calHeader() {
  const v = S.ui.calView, d = S.ui.calDate || today(); let title;
  if (v === 'day') title = fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  else if (v === 'week') { const m = startOfWeek(d); title = `${fmtDate(m)} – ${fmtDate(addDays(m, 6), { month: 'short', day: 'numeric', year: 'numeric' })}`; }
  else if (v === 'month') title = `${MONTHS[pd(d).getMonth()]} ${pd(d).getFullYear()}`;
  else title = String(pd(d).getFullYear());
  return `<div class="cal-head"><div class="seg">${['day', 'week', 'month', 'year'].map(x => `<button class="${v === x ? 'on' : ''}" data-act="calView" data-v="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
    <div class="cal-nav"><button class="btn sm" data-act="calShift" data-n="-1">‹</button><b>${title}</b><button class="btn sm" data-act="calShift" data-n="1">›</button><button class="btn sm" data-act="calToday">Today</button></div></div>`;
}
function calMonth(d) {
  const first = pd(d); first.setDate(1); const f = ds(first); const start = startOfWeek(f); const end = addDays(start, 41);
  const ev = calEvents(start, end); const m = first.getMonth(); const t = today();
  let o = `<div class="cal-month"><div class="cal-dows">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<span>${x}</span>`).join('')}</div><div class="cal-cells">`;
  for (let i = 0; i < 42; i++) {
    const dd = addDays(start, i); const e = ev[dd] || [];
    o += `<button class="cell ${pd(dd).getMonth() !== m ? 'out' : ''} ${dd === t ? 'today' : ''}" data-act="calDay" data-date="${dd}"><span class="cn">${pd(dd).getDate()}</span>${e.slice(0, 3).map(pill).join('')}${e.length > 3 ? `<span class="more">+${e.length - 3} more</span>` : ''}</button>`;
  }
  return o + '</div></div>';
}
function calWeek(d) {
  const s = startOfWeek(d); const ev = calEvents(s, addDays(s, 6)); const t = today(); let o = '<div class="cal-week">';
  for (let i = 0; i < 7; i++) { const dd = addDays(s, i); o += `<div class="wcol ${dd === t ? 'today' : ''}"><button class="wcol-h" data-act="calDay" data-date="${dd}"><span>${DOW[dow(dd)]}</span><b>${pd(dd).getDate()}</b></button>${(ev[dd] || []).map(pill).join('') || '<span class="muted small">—</span>'}</div>`; }
  return o + '</div>';
}
function calDayView(d) {
  const e = (calEvents(d, d)[d]) || [];
  const rows = e.map(x => {
    let act = '';
    if (x.occ && !x.occ.log) act = `<button class="btn sm primary" data-act="quickLog" data-sched="${x.occ.sched.id}" data-date="${d}">✓ Complete</button> ${x.occ.sched.repeat === 'weekly' ? `<button class="btn sm ghost" data-act="skipOcc" data-sched="${x.occ.sched.id}" data-date="${d}">Skip</button>` : `<button class="btn sm ghost" data-act="unschedule" data-id="${x.occ.sched.id}">Remove</button>`}`;
    else if (x.occ && x.occ.log) act = `<span class="muted small">${fmtN(x.occ.log.kcal)} kcal</span> <button class="btn sm ghost" data-act="unlogOcc" data-sched="${x.occ.sched.id}" data-date="${d}">Undo</button>`;
    else if (x.task) act = `<button class="cb ${x.task.done ? 'on' : ''}" data-act="toggleTask" data-id="${x.task.id}"></button>`;
    else if (x.type === 'weigh' && !x.done) act = `<button class="btn sm" data-act="tab" data-tab="body">Weigh in</button>`;
    return `<div class="day-ev">${pill(x)}<div class="day-act">${act}</div></div>`;
  }).join('');
  const t = dayTotals(d), sl = sleepFor(d);
  return `<div class="cal-day">${rows || '<p class="muted">Nothing on this day.</p>'}
    <div class="day-sum"><span>Calories <b>${t.count ? fmtN(t.calories) : '—'}</b>${t.count && isIncomplete(d) ? ' <span class="tag">incomplete</span>' : ''}</span><span>Protein <b>${t.count ? fmtN(t.protein) + 'g' : '—'}</b></span><span>Sleep <b>${sl ? fmtHrs(sleepHours(sl.bed, sl.wake)) : '—'}</b></span></div>
    <div class="add-row"><input id="day-task" placeholder="Add a task for this day…" data-enter="addDayTask"><button class="btn sm" data-act="addDayTask">Add</button></div></div>`;
}
function calYear(d) {
  const y = pd(d).getFullYear(); const ev = calEvents(`${y}-01-01`, `${y}-12-31`); const t = today(); const pri = ['deadline', 'projected', 'missed', 'workout', 'done', 'task', 'weigh'];
  let o = '<div class="cal-year">';
  for (let m = 0; m < 12; m++) {
    const f = `${y}-${pad(m + 1)}-01`; const s = startOfWeek(f);
    o += `<div class="ym"><button class="ym-h" data-act="calMonth" data-date="${f}">${MONTHS[m]}</button><div class="ym-g">`;
    for (let i = 0; i < 42; i++) {
      const dd = addDays(s, i); if (pd(dd).getMonth() !== m) { o += '<span></span>'; continue; }
      const e = ev[dd] || []; const top = pri.find(p => e.some(x => x.type === p));
      o += `<button class="yd ${dd === t ? 'today' : ''} ${top ? 'has y-' + top : ''}" data-act="calDay" data-date="${dd}" title="${e.map(x => esc(x.label)).join('\n')}">${pd(dd).getDate()}</button>`;
    }
    o += '</div></div>';
  }
  return o + '</div>';
}
function calendar() {
  const v = S.ui.calView, d = S.ui.calDate || today();
  const body = v === 'day' ? calDayView(d) : v === 'week' ? calWeek(d) : v === 'year' ? calYear(d) : calMonth(d);
  return calHeader() + body + `<div class="cal-legend">${['workout', 'done', 'missed', 'task', 'weigh', 'deadline', 'projected'].map(k => `<span class="ev ev-${k}">${EV_ICON[k]} ${{ workout: 'Scheduled', done: 'Completed', missed: 'Missed', task: 'Task', weigh: 'Weigh-in', deadline: 'Goal deadline', projected: 'Projected goal' }[k]}</span>`).join('')}</div>`;
}
function taskItem(t) {
  const open = S.ui.openTask === t.id; const subs = t.subs || [];
  return `<div class="task ${t.done ? 'done' : ''}">
    <div class="task-row"><button class="cb ${t.done ? 'on' : ''}" data-act="toggleTask" data-id="${t.id}"></button>
      <input class="task-title" value="${esc(t.title)}" data-ch="taskTitle" data-id="${t.id}">
      ${t.due || t.done ? `<input class="task-due" type="date" value="${t.due || ''}" data-ch="taskDue" data-id="${t.id}" title="Due date (clear it to make the task rolling)">`
        : `<label class="task-due add-date" title="Give this rolling task a date">+ Date<input type="date" value="" data-ch="taskDue" data-id="${t.id}" aria-label="Add a due date"></label>`}
      <button class="sub-tog ${open ? 'on' : ''}" data-act="openTask" data-id="${t.id}">${subs.length ? `${subs.filter(s => s.done).length}/${subs.length}` : '+'} <span>subtasks</span></button>
      <button class="x" data-act="delTask" data-id="${t.id}">×</button></div>
    ${open ? `<div class="subs">${subs.map(s => `<div class="sub"><button class="cb sm ${s.done ? 'on' : ''}" data-act="toggleSub" data-id="${t.id}" data-sid="${s.id}"></button><input value="${esc(s.title)}" data-ch="subTitle" data-id="${t.id}" data-sid="${s.id}"><button class="x" data-act="delSub" data-id="${t.id}" data-sid="${s.id}">×</button></div>`).join('')}
      <div class="add-row"><input placeholder="Add subtask…" data-enter="addSub" data-id="${t.id}"><button class="btn sm" data-act="addSub" data-id="${t.id}">Add</button></div></div>` : ''}</div>`;
}
PAGES.tasks = () => {
  const auto = autoTasks(today()); const open = S.tasks.filter(t => !t.done).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : a.t - b.t);
  const dated = open.filter(t => t.due), rolling = open.filter(t => !t.due);
  const done = S.tasks.filter(t => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  return `<div class="page">
    <div class="page-head"><div><p class="eyebrow">Tasks</p><h1>${open.length + auto.filter(a => !a.done).length} open</h1></div></div>
    <div class="grid tasks-grid">
      ${card('To-do', `<div class="add-row big"><input id="new-task" placeholder="Add a task…" data-enter="addTask"><input id="new-due" type="date" title="Due date — leave blank for a rolling task" aria-label="Due date (optional)"><button class="btn primary" data-act="addTask">Add</button></div>
        <p class="muted small add-hint">Leave the date blank for a <b>rolling</b> task — something that just needs doing. You can give it a date any time.</p>
        ${auto.length ? `<div class="t-sec"><h4>From your calendar · today</h4>${auto.map(a => todoRow(a)).join('')}</div>` : ''}
        ${dated.length ? `<div class="t-sec"><h4>Dated</h4>${dated.map(taskItem).join('')}</div>` : ''}
        ${rolling.length ? `<div class="t-sec"><h4>↻ Rolling · no date</h4>${rolling.map(taskItem).join('')}</div>` : ''}
        ${open.length ? '' : '<div class="t-sec"><p class="muted">No open tasks.</p></div>'}
        ${done.length ? `<details class="t-sec"><summary>Completed (${done.length})</summary>${done.slice(0, 30).map(taskItem).join('')}<button class="btn sm ghost" data-act="clearDone">Clear completed</button></details>` : ''}`, { cls: 'c-list' })}
      ${card('Calendar', calendar(), { cls: 'c-cal' })}
    </div></div>`;
};
function addTaskWith(title, due) { if (!title.trim()) return; S.tasks.push({ id: uid(), title: title.trim(), done: false, due: due || null, subs: [], t: Date.now() }); save(); render(); }
A.addTask = () => addTaskWith(document.getElementById('new-task').value, document.getElementById('new-due').value);
A.addDayTask = () => addTaskWith(document.getElementById('day-task').value, S.ui.calDate || today());
const findTask = id => S.tasks.find(t => t.id === id);
A.toggleTask = el => { const t = findTask(el.dataset.id); if (!t) return; t.done = !t.done; t.doneAt = t.done ? Date.now() : null; save(); render(); };
A.delTask = el => { S.tasks = S.tasks.filter(t => t.id !== el.dataset.id); save(); render(); };
A.openTask = el => { S.ui.openTask = S.ui.openTask === el.dataset.id ? null : el.dataset.id; save(); render(); };
A.clearDone = () => { S.tasks = S.tasks.filter(t => !t.done); save(); render(); };
C.taskTitle = el => { const t = findTask(el.dataset.id); if (t && el.value.trim()) { t.title = el.value.trim(); save(); } };
C.taskDue = el => { const t = findTask(el.dataset.id); if (t) { t.due = el.value || null; save(); render(); } };
A.addSub = el => { const t = findTask(el.dataset.id); const inp = el.closest('.add-row').querySelector('input'); if (t && inp.value.trim()) { t.subs.push({ id: uid(), title: inp.value.trim(), done: false }); save(); render(); document.querySelector(`.subs input[data-enter=addSub]`)?.focus(); } };
A.toggleSub = el => { const t = findTask(el.dataset.id); const s = t?.subs.find(x => x.id === el.dataset.sid); if (s) { s.done = !s.done; if (t.subs.length && t.subs.every(x => x.done) && !t.done) toast('All subtasks done — check off the task?'); save(); render(); } };
A.delSub = el => { const t = findTask(el.dataset.id); if (t) { t.subs = t.subs.filter(s => s.id !== el.dataset.sid); save(); render(); } };
C.subTitle = el => { const t = findTask(el.dataset.id); const s = t?.subs.find(x => x.id === el.dataset.sid); if (s && el.value.trim()) { s.title = el.value.trim(); save(); } };
A.calView = el => { S.ui.calView = el.dataset.v; save(); render(); };
A.calToday = () => { S.ui.calDate = null; save(); render(); };
A.calShift = el => {
  const n = +el.dataset.n, d = S.ui.calDate || today(), v = S.ui.calView;
  if (v === 'day') S.ui.calDate = addDays(d, n); else if (v === 'week') S.ui.calDate = addDays(d, 7 * n);
  else { const x = pd(d); x.setDate(1); if (v === 'month') x.setMonth(x.getMonth() + n); else x.setFullYear(x.getFullYear() + n); S.ui.calDate = ds(x); }
  save(); render();
};
A.calDay = el => { S.ui.calDate = el.dataset.date; S.ui.calView = 'day'; S.ui.tab = 'tasks'; save(); render(); };
A.calMonth = el => { S.ui.calDate = el.dataset.date; S.ui.calView = 'month'; save(); render(); };
