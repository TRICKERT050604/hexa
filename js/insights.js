'use strict';
/* ============================================================
   Suggestions: training (Activity + Home), nutrition, sleep, to-do
   Every tip comes from your own logged data; nothing leaves the device.
   ============================================================ */
const WEEKLY_SETS = { low: 10, high: 20 }; // common hypertrophy guideline: ~10–20 hard sets per muscle per week

function setsByGroup(from, to) {
  const out = {}; [...GROUPS, ...PERIPHERAL].forEach(g => out[g] = 0);
  for (const L of S.logs) {
    if (L.date < from || L.date > to) continue;
    for (const it of L.items) if (it.type === 'strength') { const ex = EX[it.exId]; if (ex) out[ex.group] += (it.sets || []).length; }
  }
  return out;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function workoutInsights() {
  const out = []; const t = today();
  if (!S.logs.length) {
    out.push({ tone: 'info', icon: '⬡', title: 'Log your first session', text: 'Build a workout in Builder, schedule it, then hit ✓ Complete. Training suggestions show up once there’s data.', tab: 'activity' });
    return out;
  }
  const recent = S.logs.filter(l => l.date >= addDays(t, -27));
  const lifts = [...new Set(recent.flatMap(l => l.items.filter(i => i.type === 'strength' && i.sets?.length).map(i => i.exId)))].filter(id => EX[id]);
  // 1. progression earned
  const ready = lifts.map(id => ({ id, r: recommend(id) })).filter(x => x.r.up);
  if (ready.length) out.push({ tone: 'up', icon: '▲', title: `${plural(ready.length, 'lift')} ready to move up`,
    text: ready.slice(0, 2).map(x => `${EX[x.id].name} → ${fmtN(x.r.w, 1)} × ${x.r.r}`).join(' · ') + (ready.length > 2 ? ` +${ready.length - 2} more` : ''),
    list: ready.map(x => `<b>${esc(EX[x.id].name)}</b> → ${fmtN(x.r.w, 1)} lb × ${x.r.r}`) });
  // 2. stalled lifts
  const stalled = lifts.filter(id => {
    const h = exerciseHistory(id); if (h.length < 4) return false;
    const prevBest = Math.max(...h.slice(0, -3).map(x => x.e1rm));
    return Math.max(...h.slice(-3).map(x => x.e1rm)) <= prevBest * 1.005;
  });
  if (stalled.length) out.push({ tone: 'warn', icon: '■', title: `Stalled: ${stalled.slice(0, 3).map(id => EX[id].name).join(', ')}${stalled.length > 3 ? ` +${stalled.length - 3}` : ''}`, list: stalled.length > 3 ? [...stalled.map(id => `<b>${esc(EX[id].name)}</b>`), 'No est. 1RM gain in 3 sessions. Try a ~10% deload for a week, add a set, or switch the rep range.'] : null,
    text: 'No est. 1RM gain in 3 sessions. Try a ~10% deload for a week, add a set, or switch the rep range.' });
  // 3. rated difficulty trend
  const rated = S.logs.filter(l => l.rpe).sort((a, b) => a.date < b.date ? -1 : 1).slice(-3);
  if (rated.length === 3) {
    const avg = rated.reduce((a, l) => a + l.rpe, 0) / 3;
    if (avg >= 8.5) out.push({ tone: 'warn', icon: '◐', title: `Last 3 sessions rated ${fmtN(avg, 1)}/10`, text: 'That’s near-max effort every time. Plan a lighter day, prioritize sleep and protein, or deload next week.' });
    else if (avg <= 4.5) out.push({ tone: 'up', icon: '◑', title: `Last 3 sessions rated ${fmtN(avg, 1)}/10`, text: 'Feeling easy — there’s room to push: add reps, a set, or move weights up sooner.' });
  }
  // 4. weekly volume per muscle (rolling 7 days)
  const v = setsByGroup(addDays(t, -6), t);
  const trainedRecently = recent.some(l => l.items.some(i => i.type === 'strength'));
  if (trainedRecently) {
    const low = GROUPS.filter(g => v[g] < WEEKLY_SETS.low), high = GROUPS.filter(g => v[g] > 25);
    if (low.length) out.push({ tone: 'info', icon: '◆', title: `Under ${WEEKLY_SETS.low} sets in the last 7 days`,
      text: low.map(g => `${GROUP_LABEL[g]} ${v[g]}`).join(' · ') + ` — ~${WEEKLY_SETS.low}–${WEEKLY_SETS.high} hard sets per muscle per week is a common growth target.` });
    if (high.length) out.push({ tone: 'warn', icon: '◆', title: `Very high volume: ${high.map(g => GROUP_LABEL[g]).join(', ')}`, text: 'Over 25 sets in 7 days. If recovery or joints suffer, trim a few sets.' });
  }
  // 5. weakest hexagon axis
  const sc = groupScores(t); const scored = GROUPS.filter(g => sc[g].sc > 0);
  if (scored.length >= 4) {
    const weak = scored.reduce((a, b) => sc[a].sc <= sc[b].sc ? a : b), strong = scored.reduce((a, b) => sc[a].sc >= sc[b].sc ? a : b);
    if (sc[weak].sc < sc[strong].sc * 0.75) out.push({ tone: 'info', icon: '⬡', title: `${GROUP_LABEL[weak]} is your weakest axis`,
      text: `${Math.round(sc[weak].sc * 100)}% of a trained lifter vs ${GROUP_LABEL[strong]} at ${Math.round(sc[strong].sc * 100)}%. Train it first in the session or add 2–4 weekly sets.` });
  }
  const unscored = GROUPS.filter(g => !sc[g].sc);
  if (scored.length && unscored.length) out.push({ tone: 'info', icon: '○', title: `No recent lifts for ${unscored.map(g => GROUP_LABEL[g]).join(', ')}`, text: 'The hexagon can’t score a muscle group without a logged lift in the last 60 days.' });
  // 6. missed sessions
  const missed = occurrences(addDays(t, -7), addDays(t, -1)).filter(o => !o.log).length;
  if (missed) out.push({ tone: 'warn', icon: '✕', title: `${plural(missed, 'scheduled session')} missed this week`, text: 'Reschedule, or mark them Skip on the Tasks calendar so the plan stays honest.', tab: 'tasks' });
  // 7. cardio
  const cardio7 = S.logs.filter(l => l.date >= addDays(t, -6)).reduce((a, l) => a + l.items.filter(i => i.type !== 'strength').reduce((b, i) => b + (num(i.minutes) || 0), 0), 0);
  if (cardio7 < 60) out.push({ tone: 'info', icon: '♥', title: cardio7 ? `${cardio7} min of cardio/sport this week` : 'No cardio or sport in 7 days', text: '~150 min/week of moderate cardio (walks count) helps recovery, conditioning and heart health.' });
  return out;
}

function homeInsights() {
  const groups = { Nutrition: [], Sleep: [], Training: [], 'To-do': [] };
  const t = today(), g = nutGoals(), tot = dayTotals(t); const now = new Date(); const h = now.getHours() + now.getMinutes() / 60;
  const N = groups.Nutrition;
  if (isIncomplete(t)) N.push({ tone: 'info', icon: '◐', title: 'Today is marked incomplete', text: 'It won’t count toward your stats. Undo it on the Nutrition tab if you finish logging.', tab: 'nutrition' });
  else if (!tot.count) N.push({ tone: 'info', icon: '◔', title: 'No food logged today', text: h >= 11 ? 'Log what you’ve eaten so the rings stay accurate.' : 'Log breakfast to get the rings moving.', tab: 'nutrition' });
  else {
    if (g.protein) { const left = g.protein - tot.protein; if (left > 5) { const meals = h < 14 ? 3 : h < 19 ? 2 : 1;
      N.push({ tone: h >= 17 && left > g.protein * 0.4 ? 'warn' : 'info', icon: '◉', title: `${fmtN(left)} g protein to go`, text: `About ${fmtN(left / meals)} g per meal over your next ${plural(meals, 'meal')}.` }); }
      else N.push({ tone: 'up', icon: '✓', title: 'Protein goal hit', text: `${fmtN(tot.protein)} g today.` }); }
    if (g.calories) { const r = tot.calories / g.calories;
      if (r > 1.05) N.push({ tone: 'warn', icon: '▲', title: `${fmtN(tot.calories - g.calories)} kcal over`, text: 'Keep the rest of the day light and protein-forward; one day won’t move the weekly trend much.' });
      else if (h >= 19 && r < 0.8) N.push({ tone: 'info', icon: '▼', title: `${fmtN(g.calories - tot.calories)} kcal left`, text: 'Still well under goal this late — a protein-heavy snack helps recovery if you’re training tomorrow.' }); }
    for (const n of NUTRIENTS) { if (n.main || !num(g[n.key])) continue; if (tot[n.key] > g[n.key] * 1.05) N.push({ tone: 'warn', icon: '!', title: `${n.label} over goal`, text: `${fmtN(tot[n.key])} / ${fmtN(g[n.key])} ${n.unit}.` }); }
  }
  if (g.water) { const pace = clamp((h - 7) / 14, 0, 1) * g.water; if (tot.water < pace - 16) N.push({ tone: 'info', icon: '💧', title: 'Behind on water', text: `${fmtN(tot.water)} of ${fmtN(g.water)} oz — around ${fmtN(pace)} oz is on pace for this time of day.`, tab: 'nutrition' }); }

  const Sl = groups.Sleep; const goal = S.sleepGoal.hours || 8;
  const week = []; for (let i = 0; i < 7; i++) { const s = sleepFor(addDays(t, -i)); if (s) week.push(s); }
  if (!sleepFor(t)) Sl.push({ tone: 'info', icon: '☾', title: 'Log last night’s sleep', text: 'Bedtime and wake time — takes five seconds.', tab: 'sleep' });
  if (week.length >= 3) {
    const avg = week.reduce((a, s) => a + sleepHours(s.bed, s.wake), 0) / week.length;
    if (avg < goal - 0.4) Sl.push({ tone: 'warn', icon: '☾', title: `Averaging ${fmtHrs(avg)} (goal ${goal}h)`, text: `That’s ~${fmtHrs((goal - avg) * 7)} short over a week. Move bedtime earlier in 15–30 min steps.` });
    else Sl.push({ tone: 'up', icon: '☾', title: `Averaging ${fmtHrs(avg)} this week`, text: 'On track with your sleep goal.' });
    const toAbs = m => (m < 12 * 60 ? m + 1440 : m);
    const bedAvg = week.reduce((a, s) => a + toAbs(tmin(s.bed)), 0) / week.length, target = S.sleepGoal.bedtime ? toAbs(tmin(S.sleepGoal.bedtime)) : null;
    if (target != null && bedAvg - target > 30) Sl.push({ tone: 'info', icon: '◷', title: `Bedtimes ~${Math.round(bedAvg - target)} min past target`, text: `Target is ${fmtTime(S.sleepGoal.bedtime)}. Start winding down 30 min before.` });
    const wakeAvg = week.reduce((a, s) => a + tmin(s.wake), 0) / week.length; let bed = Math.round(wakeAvg - goal * 60); if (bed < 0) bed += 1440;
    if (h >= 16) Sl.push({ tone: 'info', icon: '◷', title: `Tonight: in bed by ${fmtTime(`${pad(Math.floor(bed / 60) % 24)}:${pad(bed % 60)}`)}`, text: `Gets you ${goal}h before your usual ${fmtTime(`${pad(Math.floor(wakeAvg / 60))}:${pad(Math.round(wakeAvg % 60))}`)} wake-up.` });
  }

  groups.Training = workoutInsights().slice(0, 3).map(x => x.tab ? x : { ...x, tab: 'stats' });

  const T = groups['To-do'];
  const overdue = S.tasks.filter(x => !x.done && x.due && x.due < t), dueToday = S.tasks.filter(x => !x.done && x.due === t);
  if (overdue.length) T.push({ tone: 'warn', icon: '!', title: `${plural(overdue.length, 'task')} overdue`, text: overdue.slice(0, 3).map(x => x.title).join(' · '), list: overdue.length > 3 ? overdue.map(x => esc(x.title)) : null, tab: 'tasks' });
  if (dueToday.length) T.push({ tone: 'info', icon: '•', title: `${plural(dueToday.length, 'task')} due today`, text: dueToday.slice(0, 3).map(x => x.title).join(' · '), list: dueToday.length > 3 ? dueToday.map(x => esc(x.title)) : null, tab: 'tasks' });
  const wi = weighInDue(t); if (wi) T.push({ tone: 'info', icon: '⚖', title: 'Weigh-in due', text: 'Weight, waist and neck — body fat calculates itself.', tab: 'body' });
  const occ = occurrences(t, t).filter(o => !o.log); if (occ.length) T.push({ tone: 'info', icon: '◆', title: `${occ.map(o => o.workout.name).join(', ')} today`, text: 'Hit ✓ Complete when you’re done.' });
  if (!T.length) T.push({ tone: 'up', icon: '✓', title: 'Nothing overdue', text: 'To-do list is under control.' });
  return groups;
}

function tipsHTML(list) {
  if (!list.length) return '<p class="muted small">Nothing to flag right now.</p>';
  const open = S.ui.openTips || [];
  return `<div class="tips">${list.map(x => { const k = esc(x.title), on = open.includes(x.title);
    return `<div class="tip t-${x.tone} ${on ? 'open' : ''}" data-act="tipToggle" data-k="${k}" role="button" aria-expanded="${on}"><i>${x.icon}</i><div>
      <b>${esc(x.title)}</b>${on && x.list?.length ? `<ul class="tip-list">${x.list.map(l => `<li>${l}</li>`).join('')}</ul>` : `<span class="tip-txt">${esc(x.text)}</span>`}
      ${x.tab ? `<button class="link" data-act="tab" data-tab="${x.tab}">Open →</button>` : ''}</div><em class="tip-chev">${on ? '▴' : '▾'}</em></div>`; }).join('')}</div>`;
}
A.tipToggle = el => { const k = el.dataset.k, a = S.ui.openTips = S.ui.openTips || []; const i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); save(); render(); };
function homeTipsHTML() {
  const g = homeInsights();
  return `<div class="tip-cols">${Object.entries(g).filter(([, l]) => l.length).map(([k, l]) => `<div class="tip-col"><h4>${k}</h4>${tipsHTML(l)}</div>`).join('')}</div>`;
}
