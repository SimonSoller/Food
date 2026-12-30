// Small DOM helpers: element builder, in-place patching, dialogs, the toast and the error banner.
import { animate, reducedMotion } from './motion.js';
import { parseNumber } from './number.js';

const EVENTS = ['click', 'input', 'change', 'focus', 'blur', 'pointerdown', 'pointermove', 'toggle', 'keydown', 'paste'];

export const h = (tag, ...rest) => build(document.createElement(tag), ...rest);
export const svg = (tag, ...rest) => build(document.createElementNS('http://www.w3.org/2000/svg', tag), ...rest);

function build(el, props, ...children) {
  for (const [key, val] of Object.entries(props || {})) {
    if (val === null || val === undefined || val === false) continue;
    if (key.startsWith('on')) el[key] = val;
    else if (key === 'value') { el.value = val; el._value = String(val); }
    // Custom properties for style.css. The security policy blocks the style attribute, not setProperty.
    else if (key === 'vars') for (const [name, v] of Object.entries(val)) el.style.setProperty(name, v);
    else el.setAttribute(key, val === true ? '' : val);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

// Makes `parent`'s children look like `nodes` while keeping existing elements,
// so focus, caret and scroll position survive a re-render.
export function patch(parent, nodes) {
  const old = [...parent.childNodes];
  const keyed = new Map();
  for (const node of old) {
    const key = node.dataset?.key;
    if (key) keyed.set(key, node);
  }
  const used = new Set();
  const result = nodes.map((next, i) => {
    const key = next.dataset?.key;
    const prev = key ? keyed.get(key) : old[i];
    if (prev && !used.has(prev) && prev.nodeName === next.nodeName && (prev.dataset?.key || '') === (key || '')) {
      used.add(prev);
      morph(prev, next);
      return prev;
    }
    return next;
  });
  for (const node of old) if (!used.has(node)) node.remove();
  result.forEach((node, i) => {
    if (parent.childNodes[i] !== node) parent.insertBefore(node, parent.childNodes[i] || null);
  });
}

function morph(prev, next) {
  if (prev.nodeType === Node.TEXT_NODE) {
    if (prev.data !== next.data) prev.data = next.data;
    return;
  }
  for (const { name } of [...prev.attributes]) if (name !== 'style' && !next.hasAttribute(name)) prev.removeAttribute(name);
  for (const { name, value } of [...next.attributes]) {
    if (name !== 'style' && prev.getAttribute(name) !== value) prev.setAttribute(name, value);
  }
  if (prev.hasAttribute('style') || next.hasAttribute('style')) morphStyle(prev.style, next.style);
  for (const ev of EVENTS) prev[`on${ev}`] = next[`on${ev}`];
  // Once tapped, the attribute says nothing.
  if (prev.type === 'radio' || prev.type === 'checkbox') prev.checked = next.hasAttribute('checked');
  if (prev.tagName === 'TEXTAREA' || prev.tagName === 'INPUT') {
    if (next._value !== undefined) syncValue(prev, next);
  } else {
    patch(prev, [...next.childNodes]);
  }
}

// Property by property: copying the style attribute would break the security policy.
function morphStyle(prev, next) {
  for (const name of [...prev]) if (!next.getPropertyValue(name)) prev.removeProperty(name);
  for (const name of [...next]) prev.setProperty(name, next.getPropertyValue(name));
}

function syncValue(prev, next) {
  const value = next._value;
  const changed = prev._value !== value;
  prev._value = value;
  if (prev.value === value) return;
  if (document.activeElement !== prev) { prev.value = value; return; }
  // The focused field keeps what the user typed unless the stored value moved away from it.
  if (!changed) return;
  if (prev.inputMode && parseNumber(prev.value) === parseNumber(value)) return;
  prev.value = value;
}

/** Shows a modal dialog, at the lower edge as a `sheet`. Once closed it leaves the page by itself. */
function present(el, sheet) {
  if (sheet) el.classList.add('sheet');
  let beside = false;
  // The backdrop belongs to the dialog: only the place tells a tap beside it apart.
  const outside = ({ clientX, clientY }) => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return clientX < left || clientX > right || clientY < top || clientY > bottom;
  };
  el.addEventListener('pointerdown', (e) => { beside = e.target === el && outside(e); });
  el.addEventListener('click', (e) => {
    if (beside && sheet && e.target === el && outside(e)) el.close();
    beside = false;
  });
  el.close = () => {
    if (!el.open) return;
    HTMLDialogElement.prototype.close.call(el);
    leave(el);
  };
  el.addEventListener('close', () => leave(el)); // the Escape key closes without close()
  document.body.append(el);
  el.showModal();
}

/** Shows a modal dialog that fills the screen and closes only by its button, Escape or back. */
export const showFull = (el) => present(el, false);

// The dialog is closed at once. For the animation it stays as a picture that nothing can find or touch.
function leave(el) {
  if (!el.isConnected || el.classList.contains('leaving')) return;
  if (reducedMotion()) {
    el.remove();
    return;
  }
  el.classList.add('leaving');
  el.setAttribute('inert', '');
  el.setAttribute('aria-hidden', 'true');
  el.removeAttribute('aria-labelledby');
  for (const node of el.querySelectorAll('[id]')) node.removeAttribute('id'); // the next dialog uses them
  if (el.contains(document.activeElement)) document.activeElement.blur();
  const animation = animate(el, [
    { transform: 'none', opacity: 1 },
    { transform: el.classList.contains('sheet') ? 'translateY(calc(100% + 8px))' : 'translateY(12px)', opacity: 0 },
  ], { duration: 180, easing: 'ease-in', fill: 'forwards' });
  const gone = () => el.remove();
  if (!animation) {
    gone();
    return;
  }
  animation.onfinish = gone;
  animation.oncancel = gone;
  setTimeout(gone, 500); // in case it never finishes
}

/**
 * A question or a short message.
 * @param {{ title: string, text?: string, items?: string[], ok?: string | null, cancel?: string,
 *   danger?: boolean }} options `ok: null` leaves only `cancel`
 * @returns {Promise<boolean>} whether `ok` was tapped
 */
export function dialog({ title, text, items, ok = 'OK', cancel = 'Abbrechen', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const confirm = ok && h('button', {
      type: 'button',
      class: `btn ${danger ? 'danger' : 'primary'}`,
      disabled: danger,
      onclick: () => { result = true; el.close(); },
    }, ok);
    const el = h('dialog', { 'aria-labelledby': 'dialog-title' },
      h('h2', { id: 'dialog-title' }, title),
      text && h('p', null, text),
      items && h('ul', null, items.map((item) => h('li', null, item))),
      h('div', { class: 'dialog-actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: () => el.close() }, cancel),
        confirm));
    el.addEventListener('close', () => resolve(result));
    present(el, true);
    // The second tap of a double tap on the button that opened this dialog must not confirm it.
    if (danger) setTimeout(() => { confirm.disabled = false; }, 700);
  });
}

/**
 * A dialog whose content changes while it is open. `draw(sheet)` returns its nodes, which are patched in on every
 * `sheet.redraw()`.
 * @param {string} title
 * @param {(sheet: { redraw: () => void, close: () => void }) => Node[]} draw
 * @param {{ fields?: boolean, closed?: () => void }} [options] with fields it stands at the top, where the keyboard
 *   does not cover it; `closed`: once it is closed, however
 */
export function openSheet(title, draw, { fields = false, closed } = {}) {
  const body = h('div', { class: 'sheet-body' });
  const el = h('dialog', { 'aria-labelledby': 'dialog-title', class: fields ? 'form' : '' },
    h('h2', { id: 'dialog-title', tabindex: '-1', autofocus: true }, title),
    body);
  const sheet = {
    redraw: () => patch(body, draw(sheet).filter(Boolean)),
    close: () => el.close(),
  };
  sheet.redraw();
  if (closed) el.addEventListener('close', closed);
  present(el, !fields);
  return sheet;
}

/** For the back gesture: closes the topmost dialog. False without one. */
export function dismissDialog() {
  const open = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (!open) return false;
  open.close();
  return true;
}

export function showError(message, error) {
  if (error) console.error(message, error);
  const box = document.getElementById('error');
  const detail = error?.message ? ` (${error.message})` : '';
  box.querySelector('span').textContent = message + detail;
  box.hidden = false;
}

export function hideError() {
  document.getElementById('error').hidden = true;
}

let toastTimer;

function hideToast() {
  clearTimeout(toastTimer);
  const box = document.getElementById('toast');
  box.classList.remove('visible', 'actionable', 'two');
  box.textContent = '';
}

/**
 * Says `message` for a moment. An `action` {label, run(hadFocus)} stays a little longer; with a second one longer still.
 * @param {string} message
 * @param {...{ label: string, run: (hadFocus: boolean) => void }} actions
 */
export function toast(message, ...actions) {
  hideToast();
  const box = document.getElementById('toast');
  box.append(h('span', null, message));
  for (const action of actions) {
    box.append(h('button', {
      type: 'button',
      class: 'btn quiet',
      onclick: (e) => {
        const hadFocus = e.currentTarget === document.activeElement;
        hideToast();
        action.run(hadFocus);
      },
    }, action.label));
  }
  box.classList.add('visible');
  box.classList.toggle('actionable', actions.length > 0);
  box.classList.toggle('two', actions.length > 1);
  toastTimer = setTimeout(hideToast, [3000, 6000, 10_000][actions.length]);
}

/** Takes away a toast whose action no longer fits what has happened since. */
export function dropToastAction() {
  if (document.getElementById('toast').classList.contains('actionable')) hideToast();
}
