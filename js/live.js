'use strict';
/* ============================================================
   Active workout mode: start from a template, log sets live with
   a pinned elapsed / rest timer, finish → intensity → logged.
   Lives in S.draft (local to this device) with live: true.
   ============================================================ */
const isLive = () => !!(S.draft && S.draft.live);
const onLiveScreen = () => isLive() && S.ui.tab === 'activity' && (S.ui.actTab || 'log') === 'log' && !S.ui.liveMin;

function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
}

/* ---------- starting ---------- */
function startLive(w, schedId) {
  if (S.draft) {
    if (S.draft.live && !confirm(`You already have "${S.draft.name}" in progress. Discard it and start a new workout?`)) return;
    if (!S.draft.live && !confirm('Discard the session you were logging?')) return;
  }
  const d = draftFrom(w, schedId || null, today());
  if (!w) d.name = 'Workout';
  d.items.forEach(it => { if (it.type === 'strength') it.sets.forEach(s => { s.done = false; }); else it.done = false; });
  Object.assign(d, { live: true, startedAt: Date.now(), lastSetAt: null, tplSnap: w ? JSON.stringify(tplItems(d.items)) : null });
  S.draft = d; S.ui.tab = 'activity'; S.ui.actTab = 'log'; S.ui.liveMin = false; S.ui.finishLive = null;
  save(); render(); window.scrollTo(0, 0); keepAwake();
}
A.startLive = el => {
  const w = el.dataset.id ? S.workouts.find(x => x.id === el.dataset.id) : null;
  if (el.dataset.id && !w) return;
  startLive(w, el.dataset.sched);
};
A.resumeLive = () => { S.ui.tab = 'activity'; S.ui.actTab = 'log'; S.ui.liveMin = false; save(); render(); window.scrollTo(0, 0); };
A.minimizeLive = () => { S.ui.liveMin = true; save(); render(); window.scrollTo(0, 0); };

/* ---------- screen wake lock (best effort; keeps the phone awake mid-workout) ---------- */
let wakeLock = null;
async function keepAwake() {
  if (!isLive() || wakeLock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } catch { wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

/* ---------- pinned timer bar (lives in the sticky header) ---------- */
function liveBarHTML() {
  if (!isLive()) return '';
  const d = S.draft, here = onLiveScreen();
  return `<div class="livebar ${here ? 'here' : ''}" ${here ? '' : 'data-act="resumeLive" role="button"'}>
    <div class="lb-in">
      <span class="lb-dot"></span>
      <div class="lb-name"><b>${esc(d.name)}</b><span class="muted">${here ? 'Workout in progress' : 'Tap to return to your workout'}</span></div>
      <div class="lb-clk"><span>Elapsed</span><b data-clock="total">${fmtClock(Date.now() - d.startedAt)}</b></div>
      <div class="lb-clk rest"><span>Since last set</span><b data-clock="rest">${d.lastSetAt ? fmtClock(Date.now() - d.lastSetAt) : '—'}</b></div>
      ${here ? '' : '<span class="lb-go">›</span>'}
    </div></div>`;
}
function tickClocks() {
  if (!isLive()) return; const d = S.draft, now = Date.now();
  document.querySelectorAll('[data-clock=total]').forEach(e => { e.textContent = fmtClock(now - d.startedAt); });
  document.querySelectorAll('[data-clock=rest]').forEach(e => {
    e.textContent = d.lastSetAt ? fmtClock(now - d.lastSetAt) : '—';
    e.closest('.lb-clk')?.classList.toggle('long', !!d.lastSetAt && now - d.lastSetAt > 180000);
  });
}
setInterval(tickClocks, 1000);

/* ---------- the workout screen ---------- */
function liveScreen() {
  const d = S.draft;
  const doneSets = d.items.reduce((a, it) => a + (it.type === 'strength' ? it.sets.filter(s => s.done).length : 0), 0);
  const allSets = d.items.reduce((a, it) => a + (it.type === 'strength' ? it.sets.length : 0), 0);
  const items = d.items.map((it, i) => it.type === 'strength' ? liveStrength(it, i, d.items.length) : liveCardio(it, i, d.items.length)).join('');
  return `<div class="page cyber-page live-page">
    <div class="live-head">
      <button class="btn sm ghost" data-act="minimizeLive">‹ Minimize</button>
      <input class="live-name" value="${esc(d.name)}" data-in="draftMeta" data-f="name" aria-label="Workout name">
      <p class="muted small">Started ${new Date(d.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ${doneSets}/${allSets} sets done</p>
    </div>
    <div class="live-items">${items || '<div class="empty"><div class="big-ico cy">⬡</div><b>Empty workout</b><p class="muted">Add an exercise or cardio below.</p></div>'}</div>
    <div class="live-add">${searchBox({ src: 'catalog', pick: 'addDraftItem', ph: '+ Add exercise, cardio or sport…', cls: 'cy' })}</div>
    <div class="live-foot">
      <button class="btn primary big full" data-act="finishLive">Finish workout</button>
      <button class="btn ghost danger full" data-act="discardLive">Discard workout</button>
    </div>
  </div>`;
}
function itCtl(i, n) {
  return `<div class="it-ctl"><button data-act="moveItem" data-scope="d" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button><button data-act="moveItem" data-scope="d" data-i="${i}" data-d="1" ${i === n - 1 ? 'disabled' : ''} aria-label="Move down">↓</button><button data-act="delLiveItem" data-i="${i}" aria-label="Remove exercise">×</button></div>`;
}
function liveStrength(it, i, n) {
  const ex = EX[it.exId], rec = recommend(it.exId), prev = exerciseHistory(it.exId).at(-1)?.sets || [];
  const done = it.sets.filter(s => s.done).length;
  const rows = it.sets.map((s, k) => {
    const p = prev[k] || prev[prev.length - 1];
    return `<div class="lset ${s.done ? 'done' : ''}">
      <span class="ls-n">${k + 1}</span>
      <span class="ls-prev">${p ? `${fmtN(p.w, 1)}×${p.r}` : '—'}</span>
      <input type="number" step="any" inputmode="decimal" value="${s.w ?? ''}" placeholder="${p ? fmtN(p.w, 1) : 'lb'}" data-in="setF" data-i="${i}" data-s="${k}" data-f="w" aria-label="Set ${k + 1} weight">
      <input type="number" step="1" inputmode="numeric" value="${s.r ?? ''}" placeholder="${p ? p.r : rec.r || 'reps'}" data-in="setF" data-i="${i}" data-s="${k}" data-f="r" aria-label="Set ${k + 1} reps">
      <button class="ls-ok ${s.done ? 'on' : ''}" data-act="toggleSet" data-i="${i}" data-s="${k}" aria-label="${s.done ? 'Mark set not done' : 'Complete set'}">✓</button>
      <button class="ls-x" data-act="delSet" data-i="${i}" data-s="${k}" aria-label="Remove set">×</button>
    </div>`;
  }).join('');
  return `<div class="it live-it ${done && done === it.sets.length ? 'all-done' : ''}">
    <div class="it-h"><b>${esc(ex?.name || it.exId)}</b><span class="tag cy">${GROUP_LABEL[ex?.group] || ''} · ${done}/${it.sets.length}</span>${itCtl(i, n)}</div>
    <div class="rec-note ${rec.up ? 'up' : ''}">${rec.up ? '▲ ' : ''}${esc(rec.note)}${it.repMin ? ` · target ${it.repMin}–${it.repMax} reps` : ''}</div>
    <div class="lset hd"><span>Set</span><span>Prev</span><span>${ex?.bwFrac ? '+lb' : 'lb'}</span><span>Reps</span><span></span><span></span></div>
    ${rows}
    <button class="btn sm ghost full" data-act="addSet" data-i="${i}">+ Add set</button>
  </div>`;
}
function liveCardio(it, i, n) {
  const a = ACT[it.actId];
  const f = (lab, key, val, unit = '') => `<label class="fld xs"><span>${lab}</span><span class="nf-in"><input type="number" min="0" step="any" inputmode="decimal" value="${val ?? ''}" data-in="itemF" data-scope="d" data-i="${i}" data-f="${key}">${unit ? `<em>${unit}</em>` : ''}</span></label>`;
  return `<div class="it live-it ${it.done ? 'all-done' : ''}">
    <div class="it-h"><b>${esc(a?.name || it.actId)}</b><span class="tag cy">${it.type === 'sport' ? 'Sport' : 'Cardio'}</span>${itCtl(i, n)}</div>
    <div class="live-cardio">${f('Minutes', 'minutes', it.minutes)}${a?.dist ? f('Miles', 'miles', it.miles) : ''}${a?.incline ? f('Incline', 'incline', it.incline, '%') : ''}
      <button class="ls-ok big ${it.done ? 'on' : ''}" data-act="toggleCardio" data-i="${i}" aria-label="${it.done ? 'Mark not done' : 'Mark done'}">✓</button></div>
  </div>`;
}

/* ---------- live editing ---------- */
function touchRest() { const d = S.draft; const t = d.items.flatMap(it => it.type === 'strength' ? it.sets.filter(s => s.done).map(s => s.doneAt || 0) : it.done ? [it.doneAt || 0] : []); d.lastSetAt = t.length ? Math.max(...t) : null; }
A.toggleSet = el => {
  const it = S.draft?.items[+el.dataset.i], s = it?.sets[+el.dataset.s]; if (!s) return;
  s.done = !s.done;
  if (s.done) {
    // fill blanks from the placeholders (last session / recommendation) so a quick tap logs a real set
    const row = el.closest('.lset'); const [wIn, rIn] = row ? row.querySelectorAll('input') : [];
    if ((s.w === '' || s.w == null) && wIn?.placeholder && !isNaN(+wIn.placeholder)) s.w = +wIn.placeholder;
    if ((s.r === '' || s.r == null) && rIn?.placeholder && !isNaN(+rIn.placeholder)) s.r = +rIn.placeholder;
    if (!(num(s.r) > 0)) { s.done = false; toast('Enter reps for this set first'); return; }
    s.doneAt = Date.now();
  } else delete s.doneAt;
  touchRest(); save(); render();
};
A.toggleCardio = el => {
  const it = S.draft?.items[+el.dataset.i]; if (!it) return;
  if (!it.done && !(num(it.minutes) > 0)) { toast('Enter minutes first'); return; }
  it.done = !it.done; if (it.done) it.doneAt = Date.now(); else delete it.doneAt;
  touchRest(); save(); render();
};
A.delLiveItem = el => {
  const items = S.draft?.items, it = items?.[+el.dataset.i]; if (!it) return;
  const logged = it.type === 'strength' ? it.sets.some(s => s.done) : it.done;
  if (logged && !confirm(`Remove ${itemName(it)} and its completed sets?`)) return;
  items.splice(+el.dataset.i, 1); touchRest(); save(); render();
};
A.discardLive = () => { if (!confirm('Discard this workout? Nothing will be logged.')) return; S.draft = null; S.ui.finishLive = null; S.ui.liveMin = false; save(); render(); wakeLock?.release?.(); };

/* ---------- finishing ---------- */
function tplItems(items) {
  return items.map(it => it.type === 'strength'
    ? { type: 'strength', exId: it.exId, sets: it.sets.length, repMin: it.repMin, repMax: it.repMax }
    : { type: it.type, actId: it.actId, minutes: num(it.minutes), miles: num(it.miles), incline: num(it.incline) });
}
// what gets logged: completed sets only — unless nothing was checked off, then every set with reps
function liveItemsToLog(d) {
  const any = d.items.some(it => it.type === 'strength' ? it.sets.some(s => s.done) : it.done);
  return d.items.map(it => {
    if (it.type === 'strength') return { ...it, sets: it.sets.filter(s => (any ? s.done : true) && num(s.r) > 0).map(({ w, r }) => ({ w, r })) };
    return any && !it.done ? null : { ...it };
  }).filter(it => it && (it.type === 'strength' ? it.sets.length : num(it.minutes) > 0));
}
A.finishLive = () => {
  const d = S.draft; if (!isLive()) return;
  if (!liveItemsToLog(d).length) { toast('Complete at least one set or cardio block first'); return; }
  S.ui.finishLive = { rpe: null, saveTpl: false }; save(); render();
};
function finishModal() {
  const d = S.draft, f = S.ui.finishLive; if (!isLive() || !f) return '';
  const items = liveItemsToLog(d), sets = items.reduce((a, it) => a + (it.sets?.length || 0), 0);
  const skipped = d.items.reduce((a, it) => a + (it.type === 'strength' ? it.sets.length : 1), 0) - sets - items.filter(it => it.type !== 'strength').length;
  const mins = Math.max(1, Math.round((Date.now() - d.startedAt) / 60000));
  const tpl = d.workoutId && S.workouts.find(w => w.id === d.workoutId);
  const changed = tpl && JSON.stringify(tplItems(d.items)) !== d.tplSnap;
  const r = f.rpe;
  return `<div class="overlay"><div class="modal fin" data-stop="1">
    <div class="card-h"><h3>Finish workout</h3><button class="x" data-act="cancelFinish" aria-label="Back to workout">×</button></div>
    <div class="fin-stats"><div><span>Time</span><b>${fmtClock(Date.now() - d.startedAt)}</b></div><div><span>Sets</span><b>${sets}</b></div><div><span>Exercises</span><b>${items.length}</b></div></div>
    ${skipped > 0 ? `<p class="muted small">${skipped} set${skipped === 1 ? '' : 's'} not checked off won’t be logged.</p>` : ''}
    <h4 class="fb-h">How intense was this workout?</h4>
    <div class="rpe">${Array.from({ length: 10 }, (_, i) => i + 1).map(v => `<button class="rpe-b ${r === v ? 'on' : ''} lv${Math.ceil(v / 2.5)}" data-act="finRpe" data-v="${v}">${v}</button>`).join('')}</div>
    <div class="rpe-lbl">${r ? `<b>${r}/10 · ${RPE_LABEL[r]}</b>` : '<span class="muted">1 = very easy · 10 = all-out</span>'}</div>
    ${changed ? `<label class="chk"><input type="checkbox" ${f.saveTpl ? 'checked' : ''} data-ch="finTpl"> Save exercise and set changes to “${esc(tpl.name)}”</label>` : ''}
    <div class="row-end"><button class="btn ghost" data-act="cancelFinish">Keep going</button><button class="btn primary" data-act="logLive" ${r ? '' : 'disabled'}>Log workout · ${mins} min</button></div>
  </div></div>`;
}
A.finRpe = el => { if (!S.ui.finishLive) return; S.ui.finishLive.rpe = +el.dataset.v; save(); render(); };
C.finTpl = el => { if (S.ui.finishLive) { S.ui.finishLive.saveTpl = el.checked; save(); } };
A.cancelFinish = () => { S.ui.finishLive = null; save(); render(); };
A.logLive = () => {
  const d = S.draft, f = S.ui.finishLive; if (!isLive() || !f?.rpe) return;
  const mins = Math.max(1, Math.round((Date.now() - d.startedAt) / 60000));
  if (f.saveTpl) { const w = S.workouts.find(x => x.id === d.workoutId); if (w) w.items = tplItems(d.items).map(it => it.type === 'strength' ? it : { ...it, minutes: it.minutes || 30 }); }
  const log = commitLog({ ...d, items: liveItemsToLog(d), duration: mins });
  log.rpe = f.rpe; log.startedAt = d.startedAt;
  S.draft = null; S.ui.finishLive = null; S.ui.liveMin = false; S.ui.feedback = log.id;
  save(); render(); window.scrollTo(0, 0); wakeLock?.release?.();
  toast(`✓ ${log.name} logged · ${mins} min · ${fmtN(log.kcal)} kcal`);
};
