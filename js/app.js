// App shell: account gate, start screen, toolbar actions, side panel, global error handling.
import { session } from './services/session.js';
import { api } from './services/api.js';
import { track, flush, setAuthLostHandler, clearQueue } from './services/tracker.js';
import { showAuth, dialog, profileDialog, passwordDialog } from './ui/auth.js';
import { MethodPage, METHODS } from './ui/page.js';
import { $, h, esc, download, pickFile } from './ui/dom.js';
import { toast } from './ui/toast.js';

const authEl = $('#auth');
const startEl = $('#start');
const appEl = $('#app');
const pageEl = $('#page');
const titleEl = $('#title');
const dim = $('#drawer-dim');
const drawer = $('#drawer');
const offlineEl = $('#offline');
let page = null;
let currentMethod = null;

/* ------------------------------------------------------------------ global fault handling */
let lastErrorAt = 0;
function reportError(message, stack) {
  const now = Date.now();
  if (now - lastErrorAt > 4000) toast('Something went wrong, but your work is safe. If it keeps happening, reload the page.', 4500);
  lastErrorAt = now;
  track('error', { method: currentMethod, summary: String(message).slice(0, 300), payload: { stack: String(stack || '').slice(0, 2000), url: location.pathname } });
}
addEventListener('error', (e) => {
  if (e.target && e.target !== window && (e.target.tagName === 'IMG' || e.target.tagName === 'LINK')) return; // asset errors
  reportError(e.message || 'Script error', e.error?.stack);
});
addEventListener('unhandledrejection', (e) => reportError(e.reason?.message || String(e.reason), e.reason?.stack));

const setOnline = () => { offlineEl.hidden = navigator.onLine !== false; };
addEventListener('online', () => { setOnline(); toast('You are back online.', 2000, 'info'); flush(); });
addEventListener('offline', setOnline);
setOnline();

setAuthLostHandler(() => {
  toast('Your session has expired. Please sign in again. Your work is saved on this device.', 6000);
  page?.saveDraftNow();
  signOut({ expired: true });
});

/* ------------------------------------------------------------------ screens */
function show(which) {
  authEl.hidden = which !== 'auth';
  startEl.hidden = which !== 'start';
  appEl.hidden = which !== 'app';
}

function userChip() {
  const u = session.user;
  const initials = (u?.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
  document.querySelectorAll('.user-btn').forEach((b) => {
    b.querySelector('.avatar').textContent = initials || '?';
    b.title = `${u?.name ?? ''} — ${u?.email ?? ''}`;
  });
  $('#welcome').textContent = u ? `Welcome, ${u.name.split(' ')[0]}` : '';
  $('#welcome-sub').textContent = u ? u.institute : '';
}

function openUserMenu(btn) {
  closeMenus();
  const u = session.user;
  const menu = h(`<div class="menu" role="menu">
    <div class="menu-head"><b>${esc(u?.name)}</b><span>${esc(u?.email)}</span><span>${esc(u?.institute)}</span></div>
    <button role="menuitem" data-a="profile">Edit profile</button>
    <button role="menuitem" data-a="password">Change password</button>
    <button role="menuitem" data-a="help">Help &amp; shortcuts</button>
    <button role="menuitem" data-a="signout">Sign out</button>
  </div>`);
  document.body.append(menu);
  const r = btn.getBoundingClientRect();
  menu.style.top = `${r.bottom + 6}px`;
  menu.style.right = `${Math.max(8, innerWidth - r.right)}px`;
  menu.querySelector('button').focus();
  menu.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    closeMenus();
    if (a === 'profile') profileDialog((t, d, k) => { toast(t, d, k); userChip(); });
    if (a === 'password') passwordDialog(toast);
    if (a === 'help') helpDialog();
    if (a === 'signout') signOut();
  });
  menu.addEventListener('keydown', (e) => {
    const items = [...menu.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    if (e.key === 'Escape') { closeMenus(); btn.focus(); }
  });
  setTimeout(() => addEventListener('pointerdown', outsideMenu, true));
}
function outsideMenu(e) { if (!e.target.closest('.menu')) closeMenus(); }
function closeMenus() { document.querySelectorAll('.menu').forEach((m) => m.remove()); removeEventListener('pointerdown', outsideMenu, true); }

async function signOut({ expired = false } = {}) {
  if (!expired) { track('signout'); await flush({ keepalive: true }).catch(() => {}); }
  page?.destroy();
  page = null;
  currentMethod = null;
  clearInterval(heartbeat);
  session.clear();
  clearQueue();
  gate(expired ? 'Your session has expired. Please sign in again.' : '');
}

/* ------------------------------------------------------------------ methods */
function loadMethod(method) {
  if (!METHODS[method]) return;
  currentMethod = method;
  titleEl.textContent = METHODS[method].title;
  document.title = `${METHODS[method].short} — DMA`;
  page?.destroy();
  page = new MethodPage(method, pageEl, { userId: session.user?.id ?? 'anon' });
  show('app');
  try { history.replaceState(null, '', `#${method}`); } catch { /* ignore */ }
}

startEl.querySelectorAll('[data-method]').forEach((b) => b.addEventListener('click', () => loadMethod(b.dataset.method)));

function layoutDrawer() {
  const s = Math.min(innerWidth, innerHeight) / 3 * 2;
  const w = s > 300 ? 300 : s;
  drawer.style.width = `${w}px`;
  const ih = w * 0.2 > 100 ? 100 : w * 0.2 < 40 ? 40 : w * 0.2;
  drawer.querySelectorAll('.drawer-item').forEach((it) => { it.style.height = `${ih}px`; it.style.fontSize = `${(w - ih) * 0.9 * 0.08}px`; it.classList.toggle('current', it.dataset.method === currentMethod); });
}
const openDrawer = () => { layoutDrawer(); dim.hidden = false; requestAnimationFrame(() => dim.classList.add('open')); drawer.querySelector('.drawer-item')?.focus(); };
const closeDrawer = () => { dim.classList.remove('open'); setTimeout(() => { dim.hidden = true; }, 200); };
$('#menu-btn').addEventListener('click', openDrawer);
dim.addEventListener('click', (e) => { if (e.target === dim) closeDrawer(); });
drawer.querySelectorAll('.drawer-item').forEach((b) => b.addEventListener('click', () => { closeDrawer(); if (b.dataset.method === 'home') { page?.destroy(); page = null; currentMethod = null; show('start'); document.title = 'DMA — Decision Making Algorithms'; } else loadMethod(b.dataset.method); }));
addEventListener('resize', () => { if (!dim.hidden) layoutDrawer(); });

document.querySelectorAll('.user-btn').forEach((b) => b.addEventListener('click', () => openUserMenu(b)));

/* ------------------------------------------------------------------ toolbar: save / open / history */
$('#save-btn').addEventListener('click', () => {
  if (!page) return;
  const s = page.getState();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  download(`dma-${s.method}-${stamp}.json`, JSON.stringify(s, null, 1), 'application/json');
  track('save_problem', { method: s.method });
  toast('Problem saved to a file. Use OPEN to load it again.', 3000, 'info');
});

async function openProblem() {
  let f;
  try { f = await pickFile('.json,application/json', 50 * 1024 * 1024); } catch (e) { toast(e.message, 4000); return; }
  if (!f) return;
  let s;
  try { s = JSON.parse(f.text); } catch { toast('That file is not a valid DMA problem file (it is not JSON).', 4500); return; }
  if (!s || s.app !== 'dma' || !METHODS[s.method]) { toast('That file is not a DMA problem file.', 4500); return; }
  if (s.method !== currentMethod) loadMethod(s.method);
  try {
    page.setState(s);
    track('open_problem', { method: s.method, summary: f.name });
    toast(`Opened ${f.name}.`, 2500, 'info');
  } catch (e) { toast(`Could not open the file: ${e.message}`, 4500); }
}
$('#open-btn').addEventListener('click', openProblem);
$('#start-open').addEventListener('click', openProblem);

async function historyDialog() {
  const d = dialog('History');
  const filter = h(`<div class="history-filter">
    <select aria-label="Method"><option value="">All methods</option>${Object.entries(METHODS).map(([k, m]) => `<option value="${k}" ${k === currentMethod ? 'selected' : ''}>${m.short}</option>`).join('')}</select>
    <span class="muted">Your last 40 successful calculations, on any device.</span></div>`);
  const list = h('<div class="history-list"><div class="muted">Loading…</div></div>');
  d.body.append(filter, list);
  const load = async () => {
    list.innerHTML = '<div class="muted">Loading…</div>';
    try {
      const m = filter.querySelector('select').value;
      const r = await api(`/api/track?action=history${m ? `&method=${m}` : ''}`, { token: session.token });
      if (!r.items.length) { list.innerHTML = '<div class="muted">No calculations yet. Run one and it will appear here.</div>'; return; }
      list.replaceChildren(...r.items.map((it) => {
        const p = it.payload || {};
        const row = h(`<div class="history-item">
          <div><b>${esc(METHODS[it.method]?.short ?? it.method)}</b> · ${esc(new Date(it.created_at).toLocaleString())}
          <div class="muted">${esc(p.alternatives ?? '?')} alternatives × ${esc(p.criteria ?? '?')} criteria · ${esc(it.summary || '')}</div></div>
          <button class="chip">${p.truncated ? 'Too large' : 'Restore'}</button></div>`);
        const b = row.querySelector('button');
        b.disabled = !!p.truncated;
        b.addEventListener('click', () => {
          if (it.method !== currentMethod) loadMethod(it.method);
          try { page.setState({ ...p, method: it.method }); d.close(); toast('Inputs restored from history.', 2500, 'info'); track('restore_history', { method: it.method }); }
          catch (e) { toast(`Could not restore: ${e.message}`, 4000); }
        });
        return row;
      }));
    } catch (e) {
      list.innerHTML = `<div class="alert" data-kind="error">${esc(e.message)}</div>`;
    }
  };
  filter.querySelector('select').addEventListener('change', load);
  load();
}
$('#history-btn').addEventListener('click', historyDialog);
$('#start-history').addEventListener('click', historyDialog);

function helpDialog() {
  const d = dialog('Help & shortcuts');
  d.body.append(h(`<div class="help">
    <h3>Getting started</h3>
    <p>Pick a method, set <b>Alternatives</b>, <b>Criteria</b>, <b>Sub Group</b> (and <b>Decision Maker</b>), type the weights and fill the table — or click <b>SEE EXAMPLE</b>. Then click <b>CALCULATE</b>.</p>
    <h3>Keyboard</h3>
    <ul><li><kbd>Ctrl</kbd>+<kbd>Enter</kbd> calculate</li><li><kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd>, <kbd>↑</kbd> <kbd>↓</kbd>, <kbd>Enter</kbd> move between cells</li>
    <li><kbd>Ctrl</kbd>+<kbd>V</kbd> paste a block copied from Excel at the current cell; <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd> pastes it transposed</li>
    <li><kbd>Ctrl</kbd>+<kbd>S</kbd> save the problem to a file, <kbd>Ctrl</kbd>+<kbd>O</kbd> open one</li><li><kbd>Esc</kbd> closes popups</li></ul>
    <h3>Good to know</h3>
    <ul><li>Your work is saved on this device automatically and restored when you come back.</li>
    <li><b>CLEAR</b> can be undone from the message that appears.</li>
    <li>Untick <b>Result Only</b> before calculating to see and save the calculation steps.</li>
    <li>Use the table corner buttons to maximize, copy, import a CSV file or download the table.</li></ul>
  </div>`));
}

/* ------------------------------------------------------------------ keyboard shortcuts */
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dim.hidden) { closeDrawer(); return; }
  if (appEl.hidden || document.querySelector('.modal-dim')) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === 'Enter') { e.preventDefault(); page?.calculate(); }
  else if (mod && (e.key === 's' || e.key === 'S') && !document.querySelector('.fdg:not([hidden])')) { e.preventDefault(); $('#save-btn').click(); }
  else if (mod && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); openProblem(); }
});

/* ------------------------------------------------------------------ boot */
async function gate(notice = '') {
  show('auth');
  const { isNew } = await showAuth(authEl, { notice });
  authEl.replaceChildren();
  enter(isNew);
}

function enter(isNew = false) {
  userChip();
  paintLive(session.live);
  startHeartbeat();
  track('session_start', { summary: navigator.userAgent.slice(0, 200) });
  const wanted = location.hash.slice(1);
  if (METHODS[wanted]) loadMethod(wanted);
  else show('start');
  if (isNew) toast(`Welcome, ${session.user.name.split(' ')[0]}! Your account is ready.`, 3500, 'info');
}
session.onChange(() => { if (session.user) userChip(); });

/* ------------------------------------------------------------------ live class session (attendance) */
function paintLive(live) {
  document.querySelectorAll('.live-chip').forEach((c) => {
    c.hidden = !live;
    if (!live) return;
    c.querySelector('.live-text').textContent = live.name;
    c.title = `Live session: ${live.name}. Your attendance is recorded and your activity is shared with the session host.`;
  });
}
session.onLive((live, { firstTime }) => {
  paintLive(live);
  if (live && firstTime) toast(`You are marked present in "${live.name}".`, 4000, 'info');
});

// While the app is open, check in every minute: keeps attendance current and notices sessions started later.
let heartbeat = null;
function startHeartbeat() {
  clearInterval(heartbeat);
  heartbeat = setInterval(ping, 60000);
}
let lastPing = 0;
async function ping() {
  if (!session.token || document.hidden || navigator.onLine === false || Date.now() - lastPing < 20000) return;
  lastPing = Date.now();
  const status = await session.verify();
  if (status === 'invalid') { page?.saveDraftNow(); signOut({ expired: true }); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && session.token && authEl.hidden) ping(); });

async function boot() {
  session.load();
  if (!session.token) return gate();
  const status = await session.verify();
  if (status === 'invalid') return gate('Please sign in again.');
  enter();
  if (status === 'offline') toast('Could not reach the server. You can keep working; your activity will sync when the connection is back.', 5000, 'warn');
}
boot().catch((e) => { reportError(e.message, e.stack); gate(); });
