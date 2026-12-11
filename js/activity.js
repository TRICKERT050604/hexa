'use strict';
/* ============================================================
   Activity: overview (hexagon + wireframe), builder, log, lifts
   ============================================================ */
const ACT_TABS = [['log', 'Log'], ['builder', 'Builder']];      // Workouts tab
const STAT_TABS = [['overview', 'Overview'], ['lifts', 'Lifts']]; // Stats tab
const itemName = it => it.type === 'strength' ? (EX[it.exId]?.name || it.exId) : (ACT[it.actId]?.name || it.actId);

PAGES.activity = () => {
  const sub = ACT_TABS.some(([k]) => k === S.ui.actTab) ? S.ui.actTab : 'log';
  if (sub === 'log' && isLive() && !S.ui.liveMin) return liveScreen();
  const body = { builder: actBuilder, log: actLog }[sub]();
  return `<div class="page cyber-page">
    <div class="page-head"><div><p class="eyebrow">// workouts</p><h1>${{ builder: 'Workout builder', log: S.draft && !S.draft.live ? 'Logging: ' + esc(S.draft.name) : 'Workouts' }[sub]}</h1></div>
      <div class="seg cy">${ACT_TABS.map(([k, l]) => `<button class="${sub === k ? 'on' : ''}" data-act="actTab" data-k="${k}">${l}${k === 'log' && S.draft ? (S.draft.live ? ' ● live' : ' •') : ''}</button>`).join('')}</div></div>
    ${body}</div>`;
};
A.actTab = el => { S.ui.actTab = el.dataset.k; if (el.dataset.k === 'log') S.ui.liveMin = false; save(); render(); };
PAGES.stats = () => {
  const sub = STAT_TABS.some(([k]) => k === S.ui.statTab) ? S.ui.statTab : 'overview';
  return `<div class="page cyber-page">
    <div class="page-head"><div><p class="eyebrow">// stats</p><h1>${sub === 'lifts' ? 'Lift tracker' : 'Stat spread'}</h1></div>
      <div class="seg cy">${STAT_TABS.map(([k, l]) => `<button class="${sub === k ? 'on' : ''}" data-act="statTab" data-k="${k}">${l}</button>`).join('')}</div></div>
    ${sub === 'lifts' ? actLifts() : actOverview()}</div>`;
};
A.statTab = el => { S.ui.statTab = el.dataset.k; save(); render(); };
// weekly hard sets per muscle group vs the 10–20 set range
function weeklySetsCard(t) {
  const wk = startOfWeek(t), week = setsByGroup(wk, addDays(wk, 6)), last7 = setsByGroup(addDays(t, -6), t);
  const groups = [...GROUPS, ...PERIPHERAL.filter(g => week[g] || last7[g])];
  const maxW = Math.max(24, ...groups.map(g => week[g]));
  const tag = n => n >= WEEKLY_SETS.high ? '<span class="tag over">high</span>' : n >= WEEKLY_SETS.low ? '<span class="tag ok">in range</span>' : n ? '<span class="tag under">low</span>' : '';
  return `<div class="fb-row hd"><span></span><span>Last 7d</span><span>This week (Mon–Sun) <em class="muted">· ticks at ${WEEKLY_SETS.low} &amp; ${WEEKLY_SETS.high}</em></span><span>Week</span></div>
    ${groups.map(g => `<div class="fb-row ${last7[g] ? 'hit' : ''}"><span>${GROUP_LABEL[g]} ${tag(week[g])}</span><b class="fb-day">${last7[g] || '—'}</b>
      <div class="fb-bar"><i class="${week[g] >= WEEKLY_SETS.low ? 'ok' : ''}" style="width:${week[g] / maxW * 100}%"></i><em style="left:${WEEKLY_SETS.low / maxW * 100}%"></em><em style="left:${WEEKLY_SETS.high / maxW * 100}%"></em></div><b class="fb-wk">${week[g]}</b></div>`).join('')}
    <p class="muted small">Aim for ${WEEKLY_SETS.low}–${WEEKLY_SETS.high} hard sets per muscle group per week. Under ${WEEKLY_SETS.low} tends to stall growth; well over ${WEEKLY_SETS.high} mostly adds fatigue.</p>`;
}

/* ---------------- Overview ---------------- */
function actOverview() {
  const t = today(); const sc = groupScores(t), prev = groupScores(addDays(t, -28));
  const hasPrev = GROUPS.some(g => prev[g].sc > 0);
  const per = PERIPHERAL.map(g => `<div class="pbar"><span>${GROUP_LABEL[g]}</span><div class="bar cy"><i style="width:${clamp(sc[g].sc / 2, 0, 1) * 100}%"></i><b style="left:50%"></b></div><em>${sc[g].sc ? Math.round(sc[g].sc * 100) + '%' : '—'}</em></div>`).join('');
  const best = GROUPS.map(g => `<tr><td>${GROUP_LABEL[g]}</td><td>${sc[g].ex ? esc(EX[sc[g].ex].name) : '<span class="muted">no lifts yet</span>'}</td><td class="num">${sc[g].sc ? Math.round(sc[g].sc * 100) + '%' : '—'}</td></tr>`).join('');
  const wk = startOfWeek(t); const weekLogs = S.logs.filter(l => l.date >= wk && l.date <= t);
  const kcal = weekLogs.reduce((a, l) => a + (l.kcal || 0), 0);
  const sets = weekLogs.reduce((a, l) => a + l.items.filter(i => i.type === 'strength').reduce((b, i) => b + (i.sets?.length || 0), 0), 0);
  const recent = S.logs.slice().sort((a, b) => a.date === b.date ? b.t - a.t : a.date < b.date ? 1 : -1).slice(0, 6);
  const sex = S.profile.sex === 'female' ? 'Women' : 'Men'; const br = ageBracket(S.profile.age || 25);
  return `<div class="grid act-grid">
    ${card('Strength hexagon', `<div class="hex-wrap">${hexSVG(sc, hasPrev ? prev : null)}</div>
      <div class="hex-key"><span><i class="k-you"></i>You (best est. 1RM, last 60 days)</span>${hasPrev ? '<span><i class="k-prev"></i>4 weeks ago</span>' : ''}<span><i class="k-avg"></i>Trained lifter · ${sex}, ${br}, ${fmtN(baselineBW(), 0)} lb</span><span><i class="k-out"></i>2× that</span></div>`, { cls: 'c-hex' })}
    ${card('Peripheral', `<div class="pbars">${per}</div><p class="muted small">Center tick = a typical trained lifter your age and weight.</p>`, { cls: 'c-per' })}
    ${card('Driving lifts', `<table class="tbl cy"><tbody>${best}</tbody></table>`, { cls: 'c-best' })}
    ${card('Coach', tipsHTML(workoutInsights()), { cls: 'span-all c-coach' })}
    ${card('Sets per muscle group', weeklySetsCard(t), { cls: 'span-all c-wsets' })}
    ${card('This week', `<div class="stats cy"><div><span>Sessions</span><b>${weekLogs.length}</b></div><div><span>Burned</span><b>${fmtN(kcal)} <small>kcal</small></b></div><div><span>Working sets</span><b>${sets}</b></div></div>
      <div class="recent">${recent.map(l => `<div class="rec-row"><span>${fmtDate(l.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span><b>${esc(l.name)}</b><em>${fmtN(l.kcal)} kcal</em></div>`).join('') || '<p class="muted">No sessions logged yet.</p>'}</div>`, { cls: 'c-week' })}
  </div>`;
}

/* ---------------- Builder ---------------- */
function curWorkout() { return S.workouts.find(w => w.id === S.ui.editWorkout) || null; }
function itemEditor(it, i, n, scope) {
  const ctl = `<div class="it-ctl"><button data-act="moveItem" data-scope="${scope}" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button data-act="moveItem" data-scope="${scope}" data-i="${i}" data-d="1" ${i === n - 1 ? 'disabled' : ''}>↓</button><button data-act="delItem" data-scope="${scope}" data-i="${i}">×</button></div>`;
  const f = (lab, key, val, attrs = '', unit = '') => `<label class="fld xs"><span>${lab}</span><span class="nf-in"><input type="number" min="0" step="any" value="${val ?? ''}" data-in="itemF" data-scope="${scope}" data-i="${i}" data-f="${key}" ${attrs}>${unit ? `<em>${unit}</em>` : ''}</span></label>`;
  if (it.type === 'strength') {
    const ex = EX[it.exId]; const st = exSet(it.exId);
    return `<div class="it"><div class="it-h"><b>${esc(ex?.name || it.exId)}</b><span class="tag cy">${GROUP_LABEL[ex?.group] || ''} · ${EQUIP[ex?.equip] || ''}</span>${ctl}</div>
      <div class="it-f">${f('Sets', 'sets', it.sets)}${f('Reps min', 'repMin', it.repMin)}${f('Reps max', 'repMax', it.repMax)}
      <label class="fld xs"><span>Weight step</span><span class="nf-in"><input type="number" min="0" step="any" value="${st.inc}" data-in="exInc" data-ex="${it.exId}"><em>lb</em></span></label></div></div>`;
  }
  const a = ACT[it.actId];
  return `<div class="it"><div class="it-h"><b>${esc(a?.name || it.actId)}</b><span class="tag cy">${it.type === 'sport' ? 'Sport' : 'Cardio'}</span>${ctl}</div>
    <div class="it-f">${f('Minutes', 'minutes', it.minutes)}${a?.dist ? f('Miles (opt.)', 'miles', it.miles) : ''}${a?.incline ? f('Incline (opt.)', 'incline', it.incline, '', '%') : ''}</div></div>`;
}
function newItem(id, type) {
  if (type === 'strength') { const st = exSet(id); return { type, exId: id, sets: 3, repMin: st.repMin, repMax: st.repMax }; }
  return { type, actId: id, minutes: type === 'sport' ? 60 : 30, miles: null, incline: null };
}
function actBuilder() {
  const w = curWorkout();
  const list = S.workouts.map(x => { const e = estimateWorkout(x); return `<button class="wk ${w && w.id === x.id ? 'on' : ''}" data-act="editWorkout" data-id="${x.id}"><b>${esc(x.name)}</b><span>${x.items.length} items · ~${e.minutes} min · ~${fmtN(e.kcal)} kcal</span></button>`; }).join('');
  let editor = `<div class="empty"><div class="big-ico cy">⬡</div><b>Pick or create a workout</b></div>`;
  if (w) {
    const e = estimateWorkout(w);
    const scheds = S.schedule.filter(s => s.workoutId === w.id);
    editor = `<div class="w-edit">
      <label class="fld"><span>Workout name</span><input class="w-name" value="${esc(w.name)}" data-in="wName"></label>
      <div class="items">${w.items.map((it, i) => itemEditor(it, i, w.items.length, 'w')).join('') || '<p class="muted">Add exercises, cardio or sports below.</p>'}</div>
      ${searchBox({ src: 'catalog', pick: 'addItem', ph: 'Search exercises, cardio, sports… (e.g. "incline db", "pickleball")', cls: 'cy' })}
      <div class="w-est" id="w-est">Estimated: ~${e.minutes} min · ~${fmtN(e.kcal)} kcal</div>
      <div class="sched-box"><h4>Schedule</h4>
        <div class="row2"><label class="fld"><span>Date</span><input type="date" id="sch-date" value="${today()}"></label>
        <label class="fld"><span>Repeat</span><select id="sch-rep"><option value="none">Once</option><option value="weekly">Weekly</option></select></label>
        <button class="btn primary" data-act="scheduleW">Add to calendar</button></div>
        ${scheds.length ? `<div class="sched-list">${scheds.map(s => `<div class="sched-row"><span>${s.repeat === 'weekly' ? `Every ${DOW_FULL[dow(s.date)]} from ${fmtDate(s.date)}` : fmtDate(s.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span><button class="x" data-act="unschedule" data-id="${s.id}">×</button></div>`).join('')}</div>` : ''}</div>
      <div class="row-end"><button class="btn ghost danger" data-act="delWorkout">Delete workout</button><button class="btn" data-act="startDraft" data-id="${w.id}">Log a past session</button><button class="btn primary" data-act="startLive" data-id="${w.id}">▶ Start workout</button></div></div>`;
  }
  return `<div class="grid builder-grid">${card('Workouts', `<div class="wk-list">${list}</div><button class="btn primary full" data-act="newWorkout">+ New workout</button>`, { cls: 'c-wlist' })}${card(w ? 'Edit workout' : '', editor, { cls: 'c-wedit' })}</div>`;
}
A.newWorkout = () => { const w = { id: uid(), name: `Workout ${S.workouts.length + 1}`, items: [] }; S.workouts.push(w); S.ui.editWorkout = w.id; save(); render(); setTimeout(() => { const n = document.querySelector('.w-name'); n?.focus(); n?.select(); }, 0); };
A.editWorkout = el => { S.ui.editWorkout = el.dataset.id; save(); render(); };
A.delWorkout = () => { const w = curWorkout(); if (!w || !confirm(`Delete "${w.name}" and its calendar entries? Logged sessions are kept.`)) return; S.workouts = S.workouts.filter(x => x.id !== w.id); S.schedule = S.schedule.filter(s => s.workoutId !== w.id); S.ui.editWorkout = null; save(); render(); };
I.wName = el => { const w = curWorkout(); if (w) { w.name = el.value; save(); } };
const scopeItems = scope => scope === 'd' ? S.draft?.items : curWorkout()?.items;
I.itemF = el => {
  const items = scopeItems(el.dataset.scope); const it = items?.[+el.dataset.i]; if (!it) return;
  const v = num(el.value); it[el.dataset.f] = el.dataset.f === 'sets' ? Math.max(0, Math.round(v || 0)) : v;
  save(); updateEstimates();
};
I.exInc = el => { const id = el.dataset.ex; S.exSettings[id] = { ...exSet(id), ...(S.exSettings[id] || {}), inc: num(el.value) ?? 5 }; save(); };
function updateEstimates() {
  const w = curWorkout(), e1 = document.getElementById('w-est'); if (w && e1) { const e = estimateWorkout(w); e1.textContent = `Estimated: ~${e.minutes} min · ~${fmtN(e.kcal)} kcal`; }
  const e2 = document.getElementById('d-est'); if (S.draft && e2) { const c = sessionCalc(S.draft.items, num(S.draft.duration)); e2.innerHTML = `~${fmtN(c.kcal)} <small>kcal</small>`; }
}
A.moveItem = el => { const items = scopeItems(el.dataset.scope); const i = +el.dataset.i, j = i + +el.dataset.d; if (!items || j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; save(); render(); };
A.delItem = el => { const items = scopeItems(el.dataset.scope); items?.splice(+el.dataset.i, 1); save(); render(); };
A.scheduleW = () => {
  const w = curWorkout(); const date = document.getElementById('sch-date').value; const repeat = document.getElementById('sch-rep').value;
  if (!w || !date) return; S.schedule.push({ id: uid(), workoutId: w.id, date, repeat, skip: [] }); save(); render();
  toast(repeat === 'weekly' ? `Scheduled every ${DOW_FULL[dow(date)]}` : `Scheduled for ${fmtDate(date)}`);
};
A.unschedule = el => { S.schedule = S.schedule.filter(s => s.id !== el.dataset.id); save(); render(); };
A.skipOcc = el => { const s = S.schedule.find(x => x.id === el.dataset.sched); if (s) { s.skip = [...(s.skip || []), el.dataset.date]; save(); render(); } };

/* ---------------- Logging ---------------- */
function draftFrom(w, schedId, date) {
  return {
    workoutId: w?.id || null, schedId: schedId || null, date: date || today(), name: w?.name || 'Session', duration: null,
    items: (w?.items || []).map(it => {
      if (it.type !== 'strength') return { ...it };
      const ex = EX[it.exId]; const rec = recommend(it.exId); const n = Math.max(1, it.sets || 3);
      const wt = rec.w != null ? rec.w : (ex?.bwFrac ? 0 : '');
      const reps = exerciseHistory(it.exId).length ? rec.r : (it.repMin ?? exSet(it.exId).repMin);
      return { type: 'strength', exId: it.exId, repMin: it.repMin, repMax: it.repMax, sets: Array.from({ length: n }, () => ({ w: wt, r: reps })) };
    }),
  };
}
function commitLog(d) {
  const items = d.items.map(it => it.type === 'strength'
    ? { ...it, sets: it.sets.filter(s => num(s.r) > 0).map(s => ({ w: num(s.w), r: num(s.r) })) }
    : { ...it, minutes: num(it.minutes) || 0, miles: num(it.miles), incline: num(it.incline) });
  const c = sessionCalc(items, num(d.duration));
  const log = { id: uid(), date: d.date, workoutId: d.workoutId, schedId: d.schedId, name: d.name, items, duration: num(d.duration) || c.minutes, kcal: c.kcal, t: Date.now() };
  S.logs.push(log); return log;
}
A.quickLog = el => {
  const sc = S.schedule.find(s => s.id === el.dataset.sched); const w = sc && S.workouts.find(x => x.id === sc.workoutId); if (!w) return;
  const d = draftFrom(w, sc.id, el.dataset.date);
  const missing = d.items.filter(i => i.type === 'strength' && i.sets.some(s => s.w === '' || s.w == null)).length;
  const log = commitLog(d); S.ui.feedback = log.id; save(); render();
  toast(`✓ ${w.name} logged · ${fmtN(log.kcal)} kcal${missing ? ` — ${missing} lift${missing > 1 ? 's' : ''} had no weight yet` : ''}`);
};
A.unlogOcc = el => {
  const l = S.logs.find(x => x.schedId === el.dataset.sched && x.date === el.dataset.date); if (!l) return;
  if (!confirm(`Remove the logged "${l.name}" session from ${fmtDate(l.date)}?`)) return;
  S.logs = S.logs.filter(x => x !== l); save(); render();
};
A.startDraft = el => {
  if (S.draft && !confirm('Discard the session you were logging?')) return;
  const w = S.workouts.find(x => x.id === el.dataset.id); S.draft = draftFrom(w, el.dataset.sched || null, el.dataset.date || today());
  S.ui.actTab = 'log'; S.ui.tab = 'activity'; S.ui.liveMin = false; save(); render(); window.scrollTo(0, 0);
};
A.blankDraft = () => { S.draft = draftFrom(null, null, today()); S.draft.name = 'Freestyle session'; save(); render(); };
A.cancelDraft = () => { if (!confirm('Discard this session?')) return; S.draft = null; save(); render(); };
A.finishDraft = () => {
  const d = S.draft; if (!d) return; if (!d.items.length) { toast('Add at least one exercise'); return; }
  const log = commitLog(d); S.draft = null; S.ui.feedback = log.id; save(); render();
};
I.draftMeta = el => { if (!S.draft) return; S.draft[el.dataset.f] = el.value; save(); if (el.dataset.f === 'duration') updateEstimates(); };
I.setF = el => { const it = S.draft?.items[+el.dataset.i]; const s = it?.sets[+el.dataset.s]; if (!s) return; s[el.dataset.f] = el.value; save(); };
A.addSet = el => { const it = S.draft?.items[+el.dataset.i]; if (!it) return; const { w = '', r = '' } = it.sets[it.sets.length - 1] || {}; it.sets.push({ w, r, done: false }); save(); render(); };
A.delSet = el => { const it = S.draft?.items[+el.dataset.i]; if (!it) return; it.sets.splice(+el.dataset.s, 1); if (isLive()) touchRest(); save(); render(); };

function draftEditor() {
  const d = S.draft; const c = sessionCalc(d.items, num(d.duration));
  const items = d.items.map((it, i) => {
    if (it.type !== 'strength') return itemEditor(it, i, d.items.length, 'd');
    const ex = EX[it.exId]; const rec = recommend(it.exId);
    return `<div class="it"><div class="it-h"><b>${esc(ex?.name || it.exId)}</b><span class="tag cy">${it.repMin ?? '?'}–${it.repMax ?? '?'} reps${ex?.bwFrac ? ' · +added lb' : ''}</span>
      <div class="it-ctl"><button data-act="delItem" data-scope="d" data-i="${i}">×</button></div></div>
      <div class="rec-note ${rec.up ? 'up' : ''}">${rec.up ? '▲ ' : ''}${esc(rec.note)}</div>
      <div class="sets"><div class="set hd"><span>Set</span><span>Weight (lb)</span><span>Reps</span><span></span></div>
      ${it.sets.map((s, k) => `<div class="set"><span>${k + 1}</span><input type="number" step="any" inputmode="decimal" value="${s.w ?? ''}" data-in="setF" data-i="${i}" data-s="${k}" data-f="w"><input type="number" step="1" inputmode="numeric" value="${s.r ?? ''}" data-in="setF" data-i="${i}" data-s="${k}" data-f="r"><button class="x" data-act="delSet" data-i="${i}" data-s="${k}">×</button></div>`).join('')}
      <button class="btn sm ghost" data-act="addSet" data-i="${i}">+ Set</button></div></div>`;
  }).join('');
  return `<div class="grid log-grid">${card('', `<div class="draft-head">
      <label class="fld grow"><span>Session</span><input value="${esc(d.name)}" data-in="draftMeta" data-f="name"></label>
      <label class="fld"><span>Date</span><input type="date" value="${d.date}" data-in="draftMeta" data-f="date"></label>
      <label class="fld sm"><span>Total min (opt.)</span><input type="number" min="0" value="${d.duration ?? ''}" data-in="draftMeta" data-f="duration"></label>
      <div class="d-kcal"><span>Est. burn</span><b id="d-est">~${fmtN(c.kcal)} <small>kcal</small></b></div></div>
    <div class="items">${items || '<p class="muted">Empty session — add something below.</p>'}</div>
    ${searchBox({ src: 'catalog', pick: 'addDraftItem', ph: 'Add exercise, cardio or sport…', cls: 'cy' })}
    <div class="row-end"><button class="btn ghost" data-act="cancelDraft">Discard</button><button class="btn primary big" data-act="finishDraft">✓ Finish &amp; log</button></div>
    <p class="muted small">Progress autosaves — you can leave this page and come back.</p>`, { cls: 'span-all' })}</div>`;
}
function actLog() {
  if (S.draft) return draftEditor();
  const t = today(); const occ = occurrences(t, t);
  const todays = occ.map(o => `<div class="wk static"><div><b>${esc(o.workout.name)}</b><span>${o.log ? `Logged · ${fmtN(o.log.kcal)} kcal` : `${o.workout.items.length} items · scheduled today`}</span></div>
    ${o.log ? '<span class="pill ok">✓ Done</span>' : `<div class="btns"><button class="btn sm primary" data-act="quickLog" data-sched="${o.sched.id}" data-date="${t}">✓ One-click complete</button><button class="btn sm" data-act="startLive" data-id="${o.workout.id}" data-sched="${o.sched.id}">▶ Start</button></div>`}</div>`).join('');
  const all = S.workouts.map(w => `<div class="wk static"><div><b>${esc(w.name)}</b><span>${w.items.length} items</span></div><div class="btns"><button class="btn sm ghost" data-act="startDraft" data-id="${w.id}">Log past</button><button class="btn sm primary" data-act="startLive" data-id="${w.id}">▶ Start</button></div></div>`).join('');
  const qa = S.ui.quickAct ? ACT[S.ui.quickAct] : null;
  const recent = S.logs.slice().sort((a, b) => a.date === b.date ? b.t - a.t : a.date < b.date ? 1 : -1).slice(0, 15);
  return `<div class="grid log-grid">
    ${card('Scheduled today', todays || '<p class="muted">Nothing scheduled today.</p>', { cls: '' })}
    ${card('Start a session', `${all || '<p class="muted">No workouts yet — build one in Builder.</p>'}${isLive() ? `<button class="btn primary full" data-act="resumeLive">● Resume ${esc(S.draft.name)}</button>` : `<button class="btn ghost full" data-act="startLive">▶ Start an empty workout</button>`}<button class="btn ghost full" data-act="blankDraft">+ Log a past freestyle session</button>`, { cls: '' })}
    ${card('Quick cardio / sport', `${searchBox({ src: 'acts', pick: 'quickAct', ph: qa ? qa.name : 'Walking, pickleball, cycling…', cls: 'cy' })}
      ${qa ? `<div class="qa"><b>${esc(qa.name)}</b><div class="it-f">
        <label class="fld xs"><span>Minutes</span><input type="number" min="0" id="qa-min" value="${qa.type === 'sport' ? 60 : 30}"></label>
        ${qa.dist ? '<label class="fld xs"><span>Miles (opt.)</span><input type="number" min="0" step="any" id="qa-mi"></label>' : ''}
        ${qa.incline ? '<label class="fld xs"><span>Incline % (opt.)</span><input type="number" min="0" step="any" id="qa-inc"></label>' : ''}
        <label class="fld"><span>Date</span><input type="date" id="qa-date" value="${t}"></label></div>
        <button class="btn primary" data-act="logQuick">Log ${esc(qa.name)}</button></div>` : '<p class="muted small">Pick an activity to log it on its own.</p>'}`, { cls: '' })}
    ${card('Recent sessions', recent.length ? `<table class="tbl cy"><tbody>${recent.map(l => `<tr><td>${fmtDate(l.date, { weekday: 'short', month: 'short', day: 'numeric' })}</td><td><button class="link strong" data-act="openFeedback" data-id="${l.id}">${esc(l.name)}</button>${l.rpe ? ` <span class="tag cy">RPE ${l.rpe}</span>` : ''}<div class="muted small">${l.items.map(itemName).slice(0, 4).map(esc).join(', ')}${l.items.length > 4 ? '…' : ''}</div></td><td class="num">${fmtN(l.kcal)} kcal</td><td><button class="x" data-act="delLog" data-id="${l.id}">×</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nothing logged yet.</p>', { cls: 'span-all' })}
  </div>`;
}
A.logQuick = () => {
  const a = ACT[S.ui.quickAct]; if (!a) return;
  const it = { type: a.type, actId: a.id, minutes: num(document.getElementById('qa-min').value) || 0, miles: num(document.getElementById('qa-mi')?.value), incline: num(document.getElementById('qa-inc')?.value) };
  if (!it.minutes) { toast('Enter minutes'); return; }
  const log = commitLog({ date: document.getElementById('qa-date').value || today(), name: a.name, items: [it], workoutId: null, schedId: null, duration: it.minutes });
  S.ui.quickAct = null; S.ui.feedback = log.id; save(); render(); toast(`✓ ${a.name} · ${fmtN(log.kcal)} kcal`);
};
A.delLog = el => { const l = S.logs.find(x => x.id === el.dataset.id); if (!l || !confirm(`Delete "${l.name}" from ${fmtDate(l.date)}?`)) return; S.logs = S.logs.filter(x => x !== l); save(); render(); };

/* ---------------- Lifts ---------------- */
function liftsWithHistory() {
  const ids = new Set(); for (const L of S.logs) for (const it of L.items) if (it.type === 'strength' && it.sets?.length) ids.add(it.exId);
  return [...ids].filter(id => EX[id] && exerciseHistory(id).length);
}
function actLifts() {
  const sel = S.ui.liftSel && EX[S.ui.liftSel] ? S.ui.liftSel : null;
  const search = searchBox({ src: 'strength', pick: 'lift', ph: 'Search your lifts… (e.g. "bench", "row", "curl")', cls: 'cy big' });
  if (!sel) {
    const ids = liftsWithHistory();
    const tiles = ids.map(id => { const h = exerciseHistory(id); const last = h[h.length - 1], first = h[0]; const ch = last.e1rm - first.e1rm;
      return `<button class="lift-tile" data-act="pickLift" data-id="${id}"><b>${esc(EX[id].name)}</b><span>${fmtN(last.topW, 1)} × ${last.repsAtTop}</span><em class="${ch > 0 ? 'up' : ch < 0 ? 'down' : ''}">${ch > 0 ? '▲' : ch < 0 ? '▼' : '■'} ${fmtN(Math.abs(ch), 0)} lb e1RM</em></button>`; }).join('');
    return `<div class="grid">${card('', search + `<div class="lift-tiles">${tiles || '<p class="muted">Log a workout and your lifts will show up here.</p>'}</div>`, { cls: 'span-all' })}</div>`;
  }
  const ex = EX[sel]; const st = exSet(sel); const h = exerciseHistory(sel); const rec = recommend(sel);
  const goal = S.goals.find(g => g.metric === 'lift:' + sel);
  const chart = lineChart({ series: [{ name: 'Est. 1RM', points: h.map(x => ({ date: x.date, value: r1(x.e1rm) })), color: 'var(--neon)' }, { name: 'Top set weight', points: h.map(x => ({ date: x.date, value: x.topW })), color: 'var(--s2)' }],
    goals: goal ? [{ value: num(goal.target), label: `Goal ${fmtN(goal.target)} lb` }] : [], height: 240, empty: 'No sessions yet for this lift.' });
  return `<div class="grid lifts-grid">
    ${card('', search + `<div class="lift-head"><button class="link" data-act="pickLift" data-id="">← All lifts</button><h2>${esc(ex.name)}</h2><span class="tag cy">${GROUP_LABEL[ex.group]} · ${EQUIP[ex.equip]}</span></div>`, { cls: 'span-all' })}
    ${card('Next session', `<div class="next ${rec.up ? 'up' : ''}"><div class="next-big">${rec.w != null ? `${fmtN(rec.w, 1)} <small>lb</small> × ${rec.r}` : `? × ${rec.r}`}</div><p>${rec.up ? '▲ Weight increase earned. ' : ''}${esc(rec.note)}</p></div>
      <div class="it-f"><label class="fld xs"><span>Weight step</span><span class="nf-in"><input type="number" min="0" step="any" value="${st.inc}" data-ch="liftSet" data-f="inc"><em>lb</em></span></label>
      <label class="fld xs"><span>Default reps min</span><input type="number" min="1" value="${st.repMin}" data-ch="liftSet" data-f="repMin"></label>
      <label class="fld xs"><span>Default reps max</span><input type="number" min="1" value="${st.repMax}" data-ch="liftSet" data-f="repMax"></label></div>
      <p class="muted small">Rule: if reps at your top weight exceed the top of the rep range, add one weight step. Set the step to match the machine or dumbbell jumps.</p>`, { cls: 'c-next' })}
    ${card('Trend', chart, { cls: 'c-trend' })}
    ${card('History', h.length ? `<table class="tbl cy"><thead><tr><th>Date</th><th>Sets</th><th>Range</th><th>e1RM</th><th>Volume</th></tr></thead><tbody>${h.slice().reverse().map(x => `<tr><td>${fmtDate(x.date, { month: 'short', day: 'numeric', year: '2-digit' })}</td><td>${x.sets.map(s => `${fmtN(s.w, 1)}×${s.r}`).join(', ')}</td><td>${x.repMin ?? ''}–${x.repMax ?? ''}</td><td class="num">${fmtN(x.e1rm)}</td><td class="num">${fmtN(x.volume)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No history yet.</p>', { cls: 'span-all' })}
  </div>`;
}
A.pickLift = el => { S.ui.liftSel = el.dataset.id || null; save(); render(); };
C.liftSet = el => { const id = S.ui.liftSel; S.exSettings[id] = { ...exSet(id), [el.dataset.f]: num(el.value) ?? exSet(id)[el.dataset.f] }; save(); render(); };

/* ---------------- search pick handlers ---------------- */
const PICK = {
  addItem: (id, type) => { const w = curWorkout(); if (!w) return; w.items.push(newItem(id, type)); save(); render(); focusSearch(); },
  addDraftItem: (id, type) => {
    if (!S.draft) return; const it = newItem(id, type);
    if (type === 'strength') { const tmp = draftFrom({ items: [it] }).items[0]; S.draft.items.push(tmp); } else S.draft.items.push(it);
    save(); render(); focusSearch();
  },
  quickAct: id => { S.ui.quickAct = id; save(); render(); },
  lift: id => { S.ui.liftSel = id; save(); render(); },
  food: id => { const f = S.foodLibrary.find(x => x.id === id); if (!f) return; S.ui.foodDraft = { name: f.name, serving: f.serving, servings: 1, code: f.code, ...f.n }; save(); render(); },
};
function focusSearch() { setTimeout(() => document.querySelector('.search input')?.focus(), 0); }

/* ---------------- Post-workout feedback ---------------- */
const RPE_LABEL = { 1: 'Very easy', 2: 'Easy', 3: 'Easy', 4: 'Moderate', 5: 'Moderate', 6: 'Somewhat hard', 7: 'Hard', 8: 'Very hard', 9: 'Near max', 10: 'All-out' };
function feedbackModal() {
  const L = S.logs.find(l => l.id === S.ui.feedback); if (!L) return '';
  const wk = startOfWeek(L.date); const day = setsByGroup(L.date, L.date), week = setsByGroup(wk, addDays(wk, 6));
  const groups = [...GROUPS, ...PERIPHERAL.filter(g => week[g] || day[g])];
  const maxW = Math.max(24, ...groups.map(g => week[g]));
  const sets = L.items.filter(i => i.type === 'strength').reduce((a, i) => a + (i.sets?.length || 0), 0);
  const cardio = L.items.filter(i => i.type !== 'strength');
  const rows = groups.map(g => `<div class="fb-row ${day[g] ? 'hit' : ''}"><span>${GROUP_LABEL[g]}</span><b class="fb-day">${day[g] || '—'}</b>
    <div class="fb-bar"><i class="${week[g] >= WEEKLY_SETS.low ? 'ok' : ''}" style="width:${week[g] / maxW * 100}%"></i><em style="left:${WEEKLY_SETS.low / maxW * 100}%"></em><em style="left:${WEEKLY_SETS.high / maxW * 100}%"></em></div><b class="fb-wk">${week[g]}</b></div>`).join('');
  const r = L.rpe;
  return `<div class="overlay"><div class="modal fb" data-stop="1">
    <div class="fb-head"><div><p class="eyebrow">// session complete</p><h2>✓ ${esc(L.name)}</h2>
      <p class="muted small">${fmtDate(L.date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${sets} sets${cardio.length ? ` · ${cardio.map(c => `${esc(ACT[c.actId]?.name || '')} ${c.minutes} min`).join(', ')}` : ''} · ${L.duration || '—'} min · <b class="neon">${fmtN(L.kcal)} kcal</b></p></div>
      <button class="x" data-act="closeFeedback" aria-label="Close">×</button></div>
    <h4 class="fb-h">Sets per muscle group</h4>
    <div class="fb-row hd"><span></span><span>Today</span><span>This week (Mon–Sun) <em class="muted">· ticks at ${WEEKLY_SETS.low} &amp; ${WEEKLY_SETS.high}</em></span><span>Week</span></div>
    ${rows}
    <h4 class="fb-h">How hard was it?</h4>
    <div class="rpe">${Array.from({ length: 10 }, (_, i) => i + 1).map(v => `<button class="rpe-b ${r === v ? 'on' : ''} lv${Math.ceil(v / 2.5)}" data-act="rateWorkout" data-v="${v}">${v}</button>`).join('')}</div>
    <div class="rpe-lbl">${r ? `<b>${r}/10 · ${RPE_LABEL[r]}</b>` : '<span class="muted">1 = very easy · 10 = all-out. Feeds your training suggestions.</span>'}</div>
    <label class="fld"><span>Notes (optional)</span><input value="${esc(L.note || '')}" placeholder="Felt strong, left shoulder tight…" data-ch="logNote"></label>
    <div class="row-end"><button class="btn primary" data-act="closeFeedback">Done</button></div>
  </div></div>`;
}
A.rateWorkout = el => { const L = S.logs.find(l => l.id === S.ui.feedback); if (!L) return; L.rpe = +el.dataset.v; save(); render(); };
C.logNote = el => { const L = S.logs.find(l => l.id === S.ui.feedback); if (L) { L.note = el.value.trim(); save(); } };
A.closeFeedback = (el, e) => { if (e && e.target.closest('[data-stop]') && !e.target.closest('[data-act=closeFeedback]')) return; S.ui.feedback = null; save(); render(); };
A.openFeedback = el => { S.ui.feedback = el.dataset.id; save(); render(); };
