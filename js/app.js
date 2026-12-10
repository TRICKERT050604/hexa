'use strict';
/* ============================================================
   Shell: routing, events, search, settings, backup, sample data
   ============================================================ */
const TABS = [['home', 'Home'], ['activity', 'Workouts'], ['stats', 'Stats'], ['body', 'Body'], ['sleep', 'Sleep'], ['nutrition', 'Nutrition'], ['tasks', 'Tasks']];
const APP_VERSION = (document.querySelector('script[src*="app.js"]')?.src.match(/v=(\d+)/) || [])[1] || '?';
let lastRenderDay = today();

function render() {
  if (applyAutoTargets()) save();
  const tab = PAGES[S.ui.tab] ? S.ui.tab : 'home';
  document.body.classList.toggle('cyber', tab === 'activity' || tab === 'stats' || tab === 'body'); applyTheme();
  const need = tabNeeds();
  document.getElementById('tabs').innerHTML = TABS.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-tab="${k}" ${need[k] ? `title="${esc(need[k])}" aria-label="${l} — ${esc(need[k])}"` : ''}>${l}${need[k] ? '<i class="tab-dot"></i>' : ''}</button>`).join('');
  CHARTS = [];
  try { document.getElementById('main').innerHTML = PAGES[tab](); }
  catch (e) { console.error(e); document.getElementById('main').innerHTML = `<div class="page"><div class="card"><h3>Something broke rendering this page</h3><pre class="small">${esc(e.stack || e)}</pre></div></div>`; }
  document.getElementById('livebar').innerHTML = liveBarHTML(); document.body.classList.toggle('is-live', isLive());
  if (!SCAN.active) document.getElementById('modal').innerHTML = S.ui.settings || !S.profile.set ? settingsModal() : S.ui.finishLive && isLive() ? finishModal() : S.ui.waterPop && S.ui.tab === 'nutrition' ? waterModal() : S.ui.goalOpen && S.goals.some(g => g.id === S.ui.goalOpen) ? goalModal() : S.ui.feedback ? feedbackModal() : '';
  hydrateCharts();
  lastRenderDay = today();
}
/* ---------- blue dots: something on this tab is due ---------- */
function tabNeeds() {
  const t = today(), h = new Date().getHours(), n = {};
  const occ = occurrences(t, t).filter(o => !o.log);
  if (isLive()) n.activity = 'Workout in progress';
  else if (occ.length) n.activity = `${occ.map(o => o.workout.name).join(', ')} scheduled today`;
  if (weighInDue(t)) n.body = 'Weigh-in due';
  if (!sleepFor(t) && h >= 5) n.sleep = 'Log last night’s sleep';
  if (!S.foods.some(f => f.date === t) && h >= 10 && !isIncomplete(t)) n.nutrition = 'Nothing logged today';
  const due = S.tasks.filter(x => !x.done && x.due && x.due <= t).length;
  if (due) n.tasks = `${due} task${due === 1 ? '' : 's'} due`;
  return n;
}
A.tab = el => { S.ui.tab = el.dataset.tab; save(); render(); window.scrollTo(0, 0); };

/* ---------- toast ---------- */
let toastT;
function toast(msg) { const el = document.getElementById('toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

/* ---------- search with suggestions ---------- */
function searchBox({ src, pick, ph, cls = '' }) {
  return `<div class="search ${cls}" data-src="${src}" data-pick="${pick}"><span class="s-ico">⌕</span><input type="search" placeholder="${esc(ph)}" data-in="suggest" autocomplete="off" spellcheck="false"><div class="sugg"></div></div>`;
}
const ALIAS = { db: 'dumbbell', bb: 'barbell', ohp: 'overhead press', rdl: 'romanian', dl: 'deadlift', bp: 'bench press', tri: 'tricep', bi: 'curl', pec: 'pec', lat: 'lat', sldl: 'romanian', ez: 'ez' };
function matchScore(hay, q) {
  hay = hay.toLowerCase(); const words = q.toLowerCase().split(/\s+/).filter(Boolean).map(w => ALIAS[w] || w); let sc = 0;
  for (const w of words) { const i = hay.indexOf(w); if (i < 0) return -1; sc += i === 0 ? 4 : /[\s(\-/]/.test(hay[i - 1]) ? 2 : 1; }
  return sc;
}
function searchSource(src) {
  if (src === 'catalog') return CATALOG;
  if (src === 'acts') return CATALOG.filter(c => c.type !== 'strength');
  if (src === 'strength') { const logged = new Set(liftsWithHistory()); return CATALOG.filter(c => c.type === 'strength').map(c => ({ ...c, boost: logged.has(c.id) ? 3 : 0, sub: c.sub + (logged.has(c.id) ? ' · logged' : '') })); }
  if (src === 'foods') return S.foodLibrary.map(f => ({ id: f.id, name: f.name, type: 'food', sub: `${f.custom ? 'Custom · ' : ''}${fmtN(f.n.calories || 0)} kcal · ${fmtN(f.n.protein || 0)}P ${fmtN(f.n.carbs || 0)}C ${fmtN(f.n.fat || 0)}F${f.serving ? ' · ' + f.serving : ''}` }));
  return [];
}
function suggestFor(box, q) {
  const src = searchSource(box.dataset.src); let res;
  if (!q.trim()) res = box.dataset.src === 'strength' ? src.filter(x => x.boost) : box.dataset.src === 'foods' ? src.slice(-8).reverse() : [];
  else res = src.map(x => ({ x, s: matchScore(x.name + ' ' + (x.sub || ''), q) * 2 + matchScore(x.name, q) + (x.boost || 0) })).filter(r => r.s >= 0).sort((a, b) => b.s - a.s || a.x.name.length - b.x.name.length).map(r => r.x);
  res = res.slice(0, 9);
  const el = box.querySelector('.sugg');
  el.innerHTML = res.length ? res.map((x, i) => `<button class="sg ${i === 0 ? 'hi' : ''}" data-act="pickSugg" data-id="${x.id}" data-type="${x.type}"><b>${esc(x.name)}</b><span>${esc(x.sub || '')}</span></button>`).join('')
    : (q.trim() ? `<div class="sg none">No matches for “${esc(q)}”</div>` : '');
  box.classList.toggle('open', !!el.innerHTML);
}
I.suggest = el => suggestFor(el.closest('.search'), el.value);
A.pickSugg = el => { const box = el.closest('.search'); const fn = PICK[box.dataset.pick]; box.classList.remove('open'); if (fn) fn(el.dataset.id, el.dataset.type, box); };

/* ---------- settings ---------- */
function settingsModal() {
  const p = S.profile; const first = !p.set;
  return `<div class="overlay" ${first ? '' : 'data-act="closeSettings"'}><div class="modal" data-stop="1">
    <div class="card-h"><h3>${first ? 'Welcome — set up your profile' : 'Settings'}</h3>${first ? '' : '<button class="x" data-act="closeSettings">×</button>'}</div>
    <p class="muted small">Weight comes from your weigh-ins on the Body tab. Profile is used for calorie burn (Mifflin-St Jeor + activity METs), body-fat estimates, the hexagon's demographic average and the wireframe body.</p>
    <div class="row3">
      <label class="fld"><span>Sex</span><select id="p-sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
      <label class="fld"><span>Age</span><input id="p-age" type="number" min="10" max="100" value="${p.age}"></label>
      <label class="fld"><span>Height</span><span class="hgt"><input id="p-ft" type="number" min="3" max="8" value="${Math.floor(p.heightIn / 12)}"><em>ft</em><input id="p-in" type="number" min="0" max="11.5" step="0.5" value="${r1(p.heightIn % 12)}"><em>in</em></span></label>
    </div>
    <div class="row-end"><button class="btn primary" data-act="saveProfile">${first ? 'Get started' : 'Save profile'}</button></div>
    ${syncSettingsHTML(first)}
    ${first ? '' : `<p class="muted small app-ver">Hexa version ${APP_VERSION}</p>`}
    ${first ? '' : `
    <hr><h4>Appearance</h4>
    <div class="theme-row"><div class="seg">${[['system', 'Match device'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button class="${(S.ui.theme || 'system') === k ? 'on' : ''}" data-act="setTheme" data-v="${k}">${l}</button>`).join('')}</div>
      <span class="muted small">Activity and Body keep their green-on-black look in every mode.</span></div>
    <hr><h4>Your data</h4>
    <p class="muted small">Everything autosaves on this device${syncCfg() ? ' and syncs to your private GitHub repository (which also keeps a history of every save)' : ''}. Export a backup file now and then as an extra safety net.</p>
    <div class="btn-row"><button class="btn" data-act="exportData">⇩ Export backup</button><label class="btn">⇧ Import backup<input type="file" accept="application/json,.json" data-ch="importData" hidden></label><button class="btn ghost danger" data-act="resetData">Erase everything</button></div>`}
  </div></div>`;
}
/* ---------- theme (per device; not synced) ---------- */
const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = S.ui.theme || 'system', dark = pref === 'dark' || (pref === 'system' && darkMQ.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const cyber = document.body.classList.contains('cyber');
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', cyber ? '#080c0b' : dark ? '#0f1517' : '#f3f6f7');
}
darkMQ.addEventListener?.('change', applyTheme);
A.setTheme = el => { S.ui.theme = el.dataset.v; save(); applyTheme(); render(); };
A.openSettings = () => { S.ui.settings = true; render(); };
A.closeSettings = (el, e) => { if (e && e.target.closest('[data-stop]') && !e.target.closest('.x')) return; S.ui.settings = false; render(); };
A.saveProfile = () => {
  const p = S.profile; p.sex = document.getElementById('p-sex').value; p.age = num(document.getElementById('p-age').value) || 25;
  p.heightIn = (num(document.getElementById('p-ft').value) || 5) * 12 + (num(document.getElementById('p-in').value) || 0);
  recalcAllBF();
  if (!p.set) { p.set = true; S.weighIn.since = today(); }
  S.ui.settings = false; save(); render(); toast('Profile saved');
};
A.exportData = () => {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `hexa-backup-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
C.importData = el => {
  const f = el.files[0]; if (!f) return; const rd = new FileReader();
  rd.onload = () => { try { const data = JSON.parse(rd.result); if (!data.version) throw new Error('Not a backup file'); if (!confirm('Replace all current data with this backup?')) return; S = mergeDefaults(defaultState(), data); S.ui.settings = false; save(); render(); toast('Backup restored'); } catch (e) { alert('Could not import: ' + e.message); } };
  rd.readAsText(f);
};
A.resetData = () => { if (!confirm(syncCfg() ? 'Erase ALL data? Sync is on, so this also erases it on your other devices. (GitHub keeps older versions in the hexa-data history.)' : 'Erase ALL data in this browser? This cannot be undone. (Export a backup first if unsure.)')) return; S = defaultState(); save(); render(); };

/* ---------- global events ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!e.target.closest('.search')) document.querySelectorAll('.search.open').forEach(b => b.classList.remove('open'));
  const pick = e.target.closest('.add-date input'); if (pick) { try { pick.showPicker(); } catch (_) {} }
  if (!el) return; const fn = A[el.dataset.act]; if (fn) { if (el.tagName === 'A') e.preventDefault(); fn(el, e); }
});
document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && I[el.dataset.in]) I[el.dataset.in](el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (el && C[el.dataset.ch]) C[el.dataset.ch](el, e); });
document.addEventListener('focusin', e => { const el = e.target.closest('.search input'); if (el) suggestFor(el.closest('.search'), el.value); });
document.addEventListener('keydown', e => {
  const t = e.target;
  if (t.closest && t.closest('.search') && t.tagName === 'INPUT') {
    const box = t.closest('.search'); const items = [...box.querySelectorAll('.sg[data-id]')]; let i = items.findIndex(x => x.classList.contains('hi'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; items[i]?.classList.remove('hi'); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[i].classList.add('hi'); items[i].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); (items[i] || items[0])?.click(); }
    else if (e.key === 'Escape') box.classList.remove('open');
    return;
  }
  if (e.key === 'Enter' && t.dataset && t.dataset.enter && A[t.dataset.enter]) { e.preventDefault(); A[t.dataset.enter](t, e); }
  if (e.key === 'Escape' && S.ui.settings) { S.ui.settings = false; render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastRenderDay) render(); });

/* ---------- boot ---------- */
// One-time cleanup: the first build shipped a "sample data" test drive. Clear it if it's still here.
(function clearSampleData() {
  const isSample = S.tasks.some(t => t.title === 'Refill creatine') && S.workouts.some(w => w.name === 'Legs A') && S.foodLibrary.some(f => f.name === 'Burrito bowl');
  if (isSample && confirm('The sample test-drive data is still saved here. Clear it and start fresh?')) { S = defaultState(); save(); }
})();
recalcAllBF(); // keeps body fat purely calculated (drops any hand-entered values)
render();
paintSyncStatus(); syncNow();
// Offline support + installable app (needs https or localhost)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(e => console.warn('SW registration failed', e));
  // a new version took over: reload once so every file is from the same version
  let reloaded = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded || isLive()) return; reloaded = true; location.reload(); });
}
