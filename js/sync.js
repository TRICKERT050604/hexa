'use strict';
/* ============================================================
   Sync between devices through a private GitHub repository.
   Data lives in <repo>/data.json. Each device keeps a copy of the
   last synced state ("base") so merges are three-way:
     - records (anything with an id) are merged one by one,
     - a record deleted on one device is deleted everywhere,
     - if both devices changed the same thing, this device wins.
   The access key stays in this device's storage; it is never synced.
   ============================================================ */
const SYNC_KEY = 'hexa.sync', SYNC_BASE = 'hexa.syncbase', SYNC_FILE = 'data.json';
const SYNC_DEFAULT_REPO = 'TRICKERT050604/hexa-data';
const LOCAL_ONLY = ['ui', 'draft']; // never synced: screen state and in-progress log

/* ---------- pure merge (no browser APIs) ---------- */
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const same = (a, b) => stable(a) === stable(b);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const idList = v => Array.isArray(v) && v.length > 0 && v.every(x => isObj(x) && x.id != null);

function merge3(b, l, r, preferRemote) {
  if (same(l, r)) return l;
  if (b !== undefined) { if (same(l, b)) return r; if (same(r, b)) return l; }
  if ((idList(l) || (Array.isArray(l) && !l.length)) && (idList(r) || (Array.isArray(r) && !r.length)) && (idList(l) || idList(r))) return mergeRecords(Array.isArray(b) ? b : [], l, r, preferRemote);
  if (isObj(l) && isObj(r)) {
    const out = {}, bo = isObj(b) ? b : {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const inL = k in l, inR = k in r, inB = k in bo;
      if (inL && inR) out[k] = merge3(inB ? bo[k] : undefined, l[k], r[k], preferRemote);
      else if (inL) { if (!inB || !same(l[k], bo[k])) out[k] = l[k]; }      // added here, or removed remotely but edited here
      else { if (!inB || !same(r[k], bo[k])) out[k] = r[k]; }               // added remotely, or removed here but edited remotely
    }
    return out;
  }
  return preferRemote ? r : l;
}
function mergeRecords(b, l, r, preferRemote) {
  const B = new Map(b.filter(isObj).map(x => [String(x.id), x])), R = new Map(r.map(x => [String(x.id), x])), L = new Set(l.map(x => String(x.id)));
  const out = [];
  for (const x of l) {
    const id = String(x.id);
    if (R.has(id)) out.push(merge3(B.get(id), x, R.get(id), preferRemote));
    else if (!B.has(id) || !same(x, B.get(id))) out.push(x);               // new here, or deleted remotely after an edit here → keep
  }
  for (const x of r) {
    const id = String(x.id); if (L.has(id)) continue;
    if (!B.has(id) || !same(x, B.get(id))) out.push(x);                    // new remotely (deleted-here-unchanged is dropped)
  }
  return out;
}
function syncable(state) { const o = {}; for (const k of Object.keys(state)) if (!LOCAL_ONLY.includes(k)) o[k] = state[k]; return JSON.parse(JSON.stringify(o)); }

/* ---------- GitHub contents API ---------- */
const b64enc = s => { const by = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < by.length; i += 0x8000) bin += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000)); return btoa(bin); };
const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
function ghReq(cfg, path, opt = {}) {
  return fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
    ...opt, cache: 'no-store',
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: opt.accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
  });
}
async function ghError(res, what) {
  let msg = ''; try { msg = (await res.json()).message || ''; } catch (e) { }
  if (res.status === 401) return new Error('Access key was rejected — it may have expired. Make a new one.');
  if (res.status === 403 || res.status === 404) return new Error(`Can't ${what} — check the key has Contents: Read and write on ${res.url.split('/repos/')[1]?.split('/').slice(0, 2).join('/')}.`);
  return new Error(`GitHub ${res.status}${msg ? ': ' + msg : ''}`);
}
async function remoteGet(cfg, file = SYNC_FILE) {
  const res = await ghReq(cfg, `/contents/${file}`);
  if (res.status === 404) { const repo = await ghReq(cfg, ''); if (repo.ok) return { data: null, sha: null }; throw await ghError(repo, 'reach the data repository'); }
  if (!res.ok) throw await ghError(res, 'read sync data');
  const meta = await res.json(); let text;
  if (meta.content && meta.encoding === 'base64') text = b64dec(meta.content);
  else { const raw = await ghReq(cfg, `/contents/${file}`, { accept: 'application/vnd.github.raw+json' }); if (!raw.ok) throw await ghError(raw, 'read sync data'); text = await raw.text(); }
  return { data: text.trim() ? JSON.parse(text) : null, sha: meta.sha };
}
async function remotePut(cfg, data, sha, message, file = SYNC_FILE) {
  const res = await ghReq(cfg, `/contents/${file}`, { method: 'PUT', body: JSON.stringify({ message, content: b64enc(JSON.stringify(data, null, 1)), ...(sha ? { sha } : {}) }) });
  if (res.status === 409 || res.status === 422) return { conflict: true };
  if (!res.ok) throw await ghError(res, 'save sync data');
  return { sha: (await res.json()).content.sha };
}
/* one full round: pull → merge → push. Returns { merged, changedLocal, pushed } */
async function syncRound(cfg, local, base, device, file = SYNC_FILE) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: remote, sha } = await remoteGet(cfg, file);
    const merged = remote ? merge3(base ?? undefined, local, remote, base == null) : local;
    if (remote && same(merged, remote)) return { merged, changedLocal: !same(merged, local), pushed: false };
    const put = await remotePut(cfg, merged, sha, `sync from ${device}`, file);
    if (!put.conflict) return { merged, changedLocal: !same(merged, local), pushed: true };
  }
  throw new Error('Another device kept saving at the same moment — try again.');
}
if (typeof module !== 'undefined') module.exports = { merge3, syncRound, same };

/* ---------- browser side ---------- */
if (typeof window !== 'undefined') {
  var SYNC = { busy: false, again: false, timer: null, pendingRender: false, status: '' };
  const readJSON = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  var syncCfg = () => readJSON(SYNC_KEY);
  const setCfg = c => { if (c) localStorage.setItem(SYNC_KEY, JSON.stringify(c)); else localStorage.removeItem(SYNC_KEY); };
  const device = () => /iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'browser';
  const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== 'sync-token'; };

  var syncLabel = () => { const c = syncCfg(); if (!c) return 'Autosave on'; if (c.err) return 'Sync paused'; return navigator.onLine ? 'Synced' : 'Offline · saved'; };
  var syncSoon = (ms = 2500) => { if (!syncCfg()) return; clearTimeout(SYNC.timer); SYNC.timer = setTimeout(syncNow, ms); };
  var syncNow = async (manual) => {
    const cfg = syncCfg(); if (!cfg) return;
    if (SYNC.busy) { SYNC.again = true; return; }
    if (!navigator.onLine) { paintSyncStatus(); return; }
    SYNC.busy = true; paintSyncStatus('Syncing…');
    try {
      const keep = Object.fromEntries(LOCAL_ONLY.map(k => [k, S[k]]));
      const { merged, changedLocal } = await syncRound(cfg, syncable(S), readJSON(SYNC_BASE), device());
      if (changedLocal) {
        S = mergeDefaults(defaultState(), { ...JSON.parse(JSON.stringify(merged)), ...keep });
        localStorage.setItem(STORE_KEY, JSON.stringify(S));
        if (typing()) SYNC.pendingRender = true; else render();
      }
      localStorage.setItem(SYNC_BASE, JSON.stringify(merged));
      setCfg({ ...syncCfg(), last: Date.now(), err: null });
      if (manual) toast(changedLocal ? 'Synced — pulled in changes from your other device' : 'Synced — already up to date');
    } catch (e) {
      console.warn('Sync failed', e); const c = syncCfg(); if (c) setCfg({ ...c, err: e.message || String(e) });
      if (manual) toast('Sync failed: ' + (e.message || e));
    } finally {
      SYNC.busy = false; paintSyncStatus();
      if (SYNC.again) { SYNC.again = false; syncSoon(500); }
    }
  };
  var paintSyncStatus = (msg) => {
    const el = document.getElementById('saved'); if (el && !el.classList.contains('on')) el.textContent = msg || syncLabel();
    const box = document.getElementById('sync-state'); if (box) box.innerHTML = syncStateHTML(msg);
  };
  const ago = t => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };
  var syncStateHTML = (msg) => { const c = syncCfg(); if (!c) return ''; if (msg) return `<span class="sync-dot busy"></span>${esc(msg)}`;
    return c.err ? `<span class="sync-dot err"></span><span>${esc(c.err)}</span>` : `<span class="sync-dot ok"></span>Synced ${c.last ? ago(c.last) : '—'} · ${esc(c.repo)}`; };

  const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new';
  var syncSettingsHTML = (first) => {
    const c = syncCfg();
    if (c) return `<hr><h4>Sync between devices</h4>
      <div id="sync-state" class="sync-state">${syncStateHTML()}</div>
      <div class="btn-row"><button class="btn" data-act="syncManual">⟳ Sync now</button><button class="btn" data-act="syncCopyKey">Copy access key</button><button class="btn ghost danger" data-act="syncDisconnect">Disconnect this device</button></div>
      <p class="muted small">Setting up your other device? Tap <b>Copy access key</b> here, then paste it into Hexa's Settings there. If both devices use the same Apple ID, Universal Clipboard carries it straight across.</p>`;
    return `<hr><h4>${first ? 'Already use Hexa on another device?' : 'Sync between devices'}</h4>
      <p class="muted small">Connect to your private <b>hexa-data</b> GitHub repository and your phone and laptop stay in sync${first ? ' — your profile and history come over' : ''}.</p>
      <ol class="sync-steps small">
        <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Create an access key on GitHub ↗</a>. Under <b>Repository access</b> choose <b>Only select repositories → hexa-data</b>. Under <b>Permissions → Repository permissions</b> set <b>Contents</b> to <b>Read and write</b>. Pick the longest expiration offered, then <b>Generate token</b>.</li>
        <li>Paste the key below and tap Connect. Do the same once on your other device.</li>
      </ol>
      <div class="add-row"><input id="sync-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" data-enter="syncConnect"><button class="btn primary" data-act="syncConnect">Connect</button></div>
      <details class="small muted"><summary>Advanced</summary><label class="fld"><span>Data repository</span><input id="sync-repo" value="${SYNC_DEFAULT_REPO}" autocapitalize="off" spellcheck="false"></label></details>
      <div id="sync-state" class="sync-state"></div>`;
  };
  A.syncConnect = async () => {
    const pasted = document.getElementById('sync-token').value || ''; const token = (pasted.match(/(github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,})/) || [])[1] || pasted.trim(); const repo = (document.getElementById('sync-repo')?.value || SYNC_DEFAULT_REPO).trim();
    const box = document.getElementById('sync-state'); const say = (m, cls = '') => { if (box) box.innerHTML = `<span class="sync-dot ${cls}"></span>${esc(m)}`; };
    if (!/^(github_pat_|gh[pousr]_)[A-Za-z0-9_]{20,}$/.test(token)) { say(`That doesn’t look like a GitHub access key — it should start with ghp_ or github_pat_ (got ${token.length} characters${token ? ', starting “' + token.slice(0, 4) + '…”' : ''}).`, 'err'); return; }
    say('Checking key…', 'busy');
    try {
      const res = await ghReq({ token, repo }, '');
      if (!res.ok) throw await ghError(res, 'open ' + repo);
      const info = await res.json();
      if (!info.permissions?.push) throw new Error('Key can read but not write — set Contents to Read and write.');
      if (!info.private) throw new Error(`${repo} is public — sync only works with a private repository.`);
      localStorage.removeItem(SYNC_BASE); setCfg({ token, repo, last: null, err: null });
      await syncNow(); const c = syncCfg();
      if (c?.err) { say(c.err, 'err'); return; }
      toast('Sync connected'); render();
    } catch (e) { say(e instanceof TypeError ? 'Couldn’t reach GitHub — check your connection (or a content blocker) and try again.' : (e.message || String(e)), 'err'); }
  };
  A.syncManual = () => syncNow(true);
  A.syncCopyKey = async () => { try { await navigator.clipboard.writeText(syncCfg().token); toast('Access key copied — paste it on your other device'); } catch (e) { toast('Couldn’t copy — your browser blocked clipboard access'); } };
  A.syncDisconnect = () => { if (!confirm('Stop syncing on this device? Your data stays here; the key is removed from this device.')) return; setCfg(null); localStorage.removeItem(SYNC_BASE); render(); toast('Sync disconnected on this device'); };

  document.addEventListener('focusout', () => setTimeout(() => { if (SYNC.pendingRender && !typing()) { SYNC.pendingRender = false; render(); } }, 50));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(300); });
  window.addEventListener('online', () => syncSoon(300));
  window.addEventListener('focus', () => syncSoon(300));
  setInterval(() => { if (document.visibilityState === 'visible') syncSoon(0); }, 90 * 1000);
}
