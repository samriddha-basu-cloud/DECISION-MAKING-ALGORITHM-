// CToaster.qml look (white pill, red bold text for errors), with optional action button.
let el = null;
let timer = null;

export function toast(text, duration = 3000, kind = 'error', action = null) {
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  el.replaceChildren();
  const span = document.createElement('span');
  span.textContent = text;
  el.append(span);
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-action';
    b.textContent = action.label;
    b.addEventListener('click', () => { hide(); action.fn(); });
    el.append(b);
  }
  el.dataset.kind = kind;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(hide, Math.max(duration, 600) - 300);
}

export function hide() {
  clearTimeout(timer);
  el?.classList.remove('show');
}
