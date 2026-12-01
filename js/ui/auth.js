// Sign in / Create account screen, Profile and Change-password dialogs.
import { session } from '../services/session.js';
import { checkName, checkInstitute, checkEmail, checkPassword, checkConfirm, passwordStrength, LIMITS } from '../shared/validate.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
let uid = 0;

/** A labelled field with inline validation. */
function field({ name, label, type = 'text', autocomplete, max, check, hint = '' }) {
  const id = `f-${name}-${++uid}`;
  const el = h(`<div class="field" data-name="${name}">
    <label for="${id}">${esc(label)}</label>
    <div class="field-box">
      <input id="${id}" name="${name}" type="${type}" ${autocomplete ? `autocomplete="${autocomplete}"` : ''} ${max ? `maxlength="${max}"` : ''}
        aria-describedby="${id}-msg" spellcheck="false" ${type === 'email' ? 'inputmode="email" autocapitalize="off"' : ''}>
      ${type === 'password' ? '<button type="button" class="reveal" aria-label="Show password" title="Show password"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.1 1.5 12c1.2 2.9 5 7 10.5 7s9.3-4.1 10.5-7C21.3 9.1 17.5 5 12 5zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/></svg></button>' : ''}
    </div>
    <div class="field-msg" id="${id}-msg" aria-live="polite">${esc(hint)}</div>
  </div>`);
  const input = el.querySelector('input');
  const msg = el.querySelector('.field-msg');
  let touched = false;
  const api = {
    el, input,
    get value() { return input.value; },
    set value(v) { input.value = v; },
    error(text) {
      el.classList.toggle('invalid', !!text);
      input.setAttribute('aria-invalid', text ? 'true' : 'false');
      msg.textContent = text || hint;
    },
    validate(force = false) {
      if (!force && !touched) return '';
      const e = check ? check(input.value) : '';
      api.error(e);
      return e;
    },
  };
  input.addEventListener('blur', () => { if (input.value !== '') touched = true; api.validate(); });
  input.addEventListener('input', () => { if (touched) api.validate(); });
  const reveal = el.querySelector('.reveal');
  if (reveal) reveal.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    reveal.classList.toggle('on', show);
    reveal.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    reveal.title = show ? 'Hide password' : 'Show password';
    input.focus();
  });
  api.touch = () => { touched = true; };
  return api;
}

function strengthMeter(input) {
  const el = h('<div class="strength" aria-hidden="true"><i></i><i></i><i></i><i></i><span></span></div>');
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const update = () => {
    const v = input.value;
    const s = v ? passwordStrength(v) : -1;
    el.dataset.level = String(s);
    el.querySelector('span').textContent = v ? labels[s] : '';
  };
  input.addEventListener('input', update);
  update();
  return el;
}

function busy(btn, on, text) {
  btn.disabled = on;
  btn.classList.toggle('busy', on);
  if (text) btn.querySelector('span').textContent = text;
}

/** Show the auth screen inside `host`. Resolves when the user is signed in. */
export function showAuth(host, { notice = '' } = {}) {
  return new Promise((resolve) => {
    const el = h(`<div class="auth">
      <div class="auth-card" role="region" aria-label="Sign in">
        <div class="auth-brand">
          <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="4" width="26" height="9" fill="#00ffff" stroke="#808080" stroke-width="2"/><rect x="3" y="16" width="12" height="12" fill="#fff" stroke="#000"/><rect x="17" y="16" width="12" height="12" fill="#fff" stroke="#000"/></svg>
          <div><h1>Decision Making Algorithms</h1><p>M-polar fuzzy ELECTRE-1 · TOPSIS · PROMETHEE</p></div>
        </div>
        <div class="tabs" role="tablist">
          <button role="tab" class="tab" data-tab="signin" aria-selected="true">Sign in</button>
          <button role="tab" class="tab" data-tab="signup" aria-selected="false">Create account</button>
        </div>
        <div class="alert" role="alert" hidden></div>
        <form class="pane" data-pane="signin" novalidate></form>
        <form class="pane" data-pane="signup" novalidate hidden></form>
      </div>
    </div>`);
    host.replaceChildren(el);
    const alertEl = el.querySelector('.alert');
    const showAlert = (text, kind = 'error') => { alertEl.textContent = text; alertEl.dataset.kind = kind; alertEl.hidden = !text; };
    if (notice) showAlert(notice, 'info');

    // --- sign in
    const si = el.querySelector('[data-pane=signin]');
    const siEmail = field({ name: 'email', label: 'Email', type: 'email', autocomplete: 'username', max: LIMITS.email, check: checkEmail });
    const siPass = field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'current-password', max: LIMITS.passwordMax, check: (v) => checkPassword(v, { forSignIn: true }) });
    const siRow = h(`<div class="auth-row"><label class="remember"><input type="checkbox" checked> Keep me signed in</label><button type="button" class="link forgot">Forgot password?</button></div>`);
    const siBtn = h('<button type="submit" class="primary"><span>Sign in</span></button>');
    si.append(siEmail.el, siPass.el, siRow, siBtn);

    // --- sign up
    const su = el.querySelector('[data-pane=signup]');
    const suName = field({ name: 'name', label: 'Full name', autocomplete: 'name', max: LIMITS.name, check: checkName });
    const suInst = field({ name: 'institute', label: 'Institute', autocomplete: 'organization', max: LIMITS.institute, check: checkInstitute });
    const suEmail = field({ name: 'email', label: 'Email', type: 'email', autocomplete: 'email', max: LIMITS.email, check: checkEmail });
    const suPass = field({ name: 'password', label: 'Password', type: 'password', autocomplete: 'new-password', max: LIMITS.passwordMax, check: (v) => checkPassword(v), hint: 'At least 8 characters, with a letter and a number.' });
    const suConf = field({ name: 'confirm', label: 'Confirm password', type: 'password', autocomplete: 'new-password', max: LIMITS.passwordMax, check: (v) => checkConfirm(suPass.value, v) });
    suPass.el.append(strengthMeter(suPass.input));
    suPass.input.addEventListener('input', () => { if (suConf.value) suConf.validate(); });
    const suRow = h('<div class="auth-row"><label class="remember"><input type="checkbox" checked> Keep me signed in</label></div>');
    const suBtn = h('<button type="submit" class="primary"><span>Create account</span></button>');
    su.append(suName.el, suInst.el, suEmail.el, suPass.el, suConf.el, suRow, suBtn);

    const tabs = el.querySelectorAll('.tab');
    const select = (name) => {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
      si.hidden = name !== 'signin';
      su.hidden = name !== 'signup';
      showAlert('');
      (name === 'signin' ? siEmail : suName).input.focus();
    };
    tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.tab)));
    siRow.querySelector('.forgot').addEventListener('click', () => showAlert('Please contact the administrator to reset your password. They will give you a temporary password.', 'info'));

    const fail = (e, fields) => {
      const f = e.field && fields[e.field];
      if (f) { f.touch(); f.error(e.message); f.input.focus(); showAlert(''); }
      else showAlert(e.message);
    };

    si.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const errs = [siEmail.validate(true), siPass.validate(true)];
      if (errs.some(Boolean)) { (errs[0] ? siEmail : siPass).input.focus(); return; }
      busy(siBtn, true, 'Signing in…');
      showAlert('');
      try {
        const user = await session.signIn(siEmail.value, siPass.value, siRow.querySelector('input').checked);
        resolve({ user, isNew: false });
      } catch (e) {
        fail(e, { email: siEmail, password: siPass });
        busy(siBtn, false, 'Sign in');
      }
    });

    su.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const list = [suName, suInst, suEmail, suPass, suConf];
      const results = list.map((f) => f.validate(true)); // flag every invalid field, not just the first
      const firstBad = list[results.findIndex(Boolean)];
      if (firstBad) { firstBad.input.focus(); showAlert('Please fix the highlighted fields.'); return; }
      busy(suBtn, true, 'Creating account…');
      showAlert('');
      try {
        const user = await session.signUp({ name: suName.value, institute: suInst.value, email: suEmail.value, password: suPass.value }, suRow.querySelector('input').checked);
        resolve({ user, isNew: true });
      } catch (e) {
        if (e.status === 409) { fail(e, { email: suEmail }); siEmail.value = suEmail.value; }
        else fail(e, { name: suName, institute: suInst, email: suEmail, password: suPass });
        busy(suBtn, false, 'Create account');
      }
    });

    siEmail.input.focus();
  });
}

/** Generic modal dialog. Returns { el, body, close }. */
export function dialog(title, { onClose } = {}) {
  const el = h(`<div class="modal-dim"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn close" aria-label="Close">✕</button></div>
    <div class="modal-body"></div></div></div>`);
  document.body.append(el);
  const prevFocus = document.activeElement;
  const close = () => { el.remove(); removeEventListener('keydown', key, true); onClose?.(); prevFocus?.focus?.(); };
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') { // keep focus inside the dialog
      const f = [...el.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled && x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  addEventListener('keydown', key, true);
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  el.querySelector('.close').addEventListener('click', close);
  return { el, body: el.querySelector('.modal-body'), close };
}

export function profileDialog(toast) {
  const u = session.user;
  const d = dialog('Your profile');
  const form = h('<form novalidate></form>');
  const name = field({ name: 'name', label: 'Full name', max: LIMITS.name, check: checkName });
  const inst = field({ name: 'institute', label: 'Institute', max: LIMITS.institute, check: checkInstitute });
  name.value = u?.name ?? '';
  inst.value = u?.institute ?? '';
  const info = h(`<p class="muted">Email: <b>${esc(u?.email)}</b><br>Member since ${u?.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}</p>`);
  const alertEl = h('<div class="alert" role="alert" hidden></div>');
  const btn = h('<button type="submit" class="primary"><span>Save changes</span></button>');
  form.append(info, alertEl, name.el, inst.el, btn);
  d.body.append(form);
  name.input.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fs = [name, inst];
    const bad = fs[fs.map((f) => f.validate(true)).findIndex(Boolean)];
    if (bad) { bad.input.focus(); return; }
    busy(btn, true, 'Saving…');
    try {
      await session.updateProfile(name.value, inst.value);
      d.close();
      toast('Profile saved.', 2500, 'info');
    } catch (err) {
      const f = { name, institute: inst }[err.field];
      if (f) { f.error(err.message); f.input.focus(); } else { alertEl.textContent = err.message; alertEl.hidden = false; }
      busy(btn, false, 'Save changes');
    }
  });
}

export function passwordDialog(toast) {
  const d = dialog('Change password');
  const form = h('<form novalidate></form>');
  const cur = field({ name: 'current', label: 'Current password', type: 'password', autocomplete: 'current-password', max: LIMITS.passwordMax, check: (v) => (v ? '' : 'Please enter your current password.') });
  const next = field({ name: 'next', label: 'New password', type: 'password', autocomplete: 'new-password', max: LIMITS.passwordMax, check: (v) => checkPassword(v), hint: 'At least 8 characters, with a letter and a number.' });
  const conf = field({ name: 'confirm', label: 'Confirm new password', type: 'password', autocomplete: 'new-password', max: LIMITS.passwordMax, check: (v) => checkConfirm(next.value, v) });
  next.el.append(strengthMeter(next.input));
  const alertEl = h('<div class="alert" role="alert" hidden></div>');
  const btn = h('<button type="submit" class="primary"><span>Change password</span></button>');
  form.append(alertEl, cur.el, next.el, conf.el, btn);
  d.body.append(form);
  cur.input.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fs = [cur, next, conf];
    const bad = fs[fs.map((f) => f.validate(true)).findIndex(Boolean)];
    if (bad) { bad.input.focus(); return; }
    busy(btn, true, 'Saving…');
    try {
      await session.changePassword(cur.value, next.value);
      d.close();
      toast('Password changed.', 2500, 'info');
    } catch (err) {
      const f = { current: cur, next }[err.field];
      if (f) { f.error(err.message); f.input.focus(); } else { alertEl.textContent = err.message; alertEl.hidden = false; }
      busy(btn, false, 'Change password');
    }
  });
}
