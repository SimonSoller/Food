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
  let stood = null; // where it was when it was closed
  let unfollow = null;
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
  const gone = () => {
    unfollow?.();
    leave(el, stood);
  };
  el.close = () => {
    if (!el.open) return;
    stood = whereabouts(el);
    HTMLDialogElement.prototype.close.call(el);
    gone();
  };
  // The Escape key closes without close(). A file input inside fires `cancel` too.
  el.addEventListener('cancel', (e) => { if (e.target === el) stood = whereabouts(el); });
  el.addEventListener('close', gone);
  // What is still on its way out would show through the new one.
  for (const old of document.querySelectorAll('dialog.leaving')) old.remove();
  document.body.append(el);
  el.showModal();
  if (el.classList.contains('form')) unfollow = followKeyboard(el);
  layers();
}

// An iPhone's keyboard lies over the page without making it smaller: a form is then fitted into what is left to see.
function followKeyboard(el) {
  const view = window.visualViewport;
  if (!view) return null;
  const place = (e) => {
    const covered = window.innerHeight - view.height > 100;
    el.classList.toggle('keyboard', covered);
    if (!covered) return;
    el.style.setProperty('--visible', `${view.height}px`);
    el.style.setProperty('--offset', `${view.offsetTop}px`);
    const field = document.activeElement;
    if (e?.type === 'resize' && el.contains(field) && field.matches('input, textarea')) field.scrollIntoView({ block: 'nearest' });
  };
  view.addEventListener('resize', place);
  view.addEventListener('scroll', place);
  place();
  return () => {
    view.removeEventListener('resize', place);
    view.removeEventListener('scroll', place);
  };
}

const whereabouts = (el) => {
  const { top, left, width, height } = el.getBoundingClientRect();
  return { box: { top, left, width, height }, scroll: el.scrollTop, opacity: getComputedStyle(el).opacity };
};

// The shade behind the dialogs is one element of its own: it can fade, and several dialogs do not darken twice.
let shade = null;

function dim(on) {
  const leaving = shade?.classList.contains('out');
  if (on && shade?.isConnected && !leaving) return;
  if (!on && (!shade?.isConnected || leaving)) return;
  if (on && !shade?.isConnected) {
    shade = h('div', { class: 'shade', 'aria-hidden': 'true' });
    document.body.append(shade);
    animate(shade, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, id: 'shade' });
    return;
  }
  const el = shade;
  const from = getComputedStyle(el).opacity; // from where it is
  el.classList.toggle('out', !on);
  const animation = animate(el, [{ opacity: from }, { opacity: on ? 1 : 0 }], { duration: on ? 200 : 180, id: 'shade', fill: 'forwards' });
  if (on) return;
  const remove = () => { if (el.classList.contains('out')) el.remove(); };
  if (!animation) return remove();
  animation.onfinish = remove;
  setTimeout(remove, 500);
}

// Outside a modal dialog nothing is seen or tapped: the toast and the error banner go into the topmost one, and back.
function layers() {
  const open = [...document.querySelectorAll('dialog[open]')];
  const top = open.at(-1);
  for (const el of open) el.classList.toggle('under', el !== top);
  dim(!!top);
  const banner = document.getElementById('error');
  const box = document.getElementById('toast');
  host(banner, !banner.hidden && top, document.body);
  host(box, box.classList.contains('visible') && top, document.getElementById('bottom'));
  box.classList.toggle('low', !!top && !banner.hidden); // the banner has the top
}

function host(el, dialog, home) {
  const to = dialog || home;
  if (el.parentNode === to) return;
  if (dialog) dialog.append(el);
  else home.prepend(el);
}

/** Shows a modal dialog that fills the screen and closes only by its button, Escape or back. */
export const showFull = (el) => present(el, false);

// The dialog is closed at once. For the animation it stays as a picture, where it stood, that nothing can find or touch.
function leave(el, stood) {
  if (!el.isConnected || el.classList.contains('leaving')) return;
  layers(); // takes the toast and the banner out of it
  if (!stood || reducedMotion()) {
    el.remove();
    return;
  }
  for (const [name, value] of Object.entries(stood.box)) el.style.setProperty(`--${name}`, `${value}px`);
  el.classList.remove('keyboard');
  el.classList.add('leaving');
  el.scrollTop = stood.scroll;
  el.setAttribute('inert', '');
  el.setAttribute('aria-hidden', 'true');
  el.removeAttribute('aria-labelledby');
  for (const node of el.querySelectorAll('[id]')) node.removeAttribute('id'); // the next dialog uses them
  if (el.contains(document.activeElement)) document.activeElement.blur();
  // A sheet goes down, a form back up, the viewer only fades.
  const away = el.classList.contains('sheet') ? 'translateY(calc(100% + 8px))'
    : el.classList.contains('zoom') ? 'none' : 'translateY(-12px)';
  const animation = animate(el, [
    { transform: 'none', opacity: stood.opacity },
    { transform: away, opacity: 0 },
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
 * `sheet.redraw()`. An error among them is put with the buttons, which stay in sight.
 * @param {string} title
 * @param {(sheet: { redraw: () => void, close: () => void }) => Node[]} draw
 * @param {{ fields?: boolean, steady?: boolean, closed?: () => void }} [options] with fields it stands at the top,
 *   where the keyboard does not cover it; `steady`: with a height of its own, so that the buttons stay where they are
 *   while what is above them changes; `closed`: once it is closed, however
 */
export function openSheet(title, draw, { fields = false, steady = false, closed } = {}) {
  const body = h('div', { class: 'sheet-body' });
  const el = h('dialog', { 'aria-labelledby': 'dialog-title', class: [fields && 'form', steady && 'steady'].filter(Boolean).join(' ') },
    h('h2', { id: 'dialog-title', tabindex: '-1', autofocus: true }, title),
    body);
  const sheet = {
    redraw: () => {
      const slides = el.open && el.classList.contains('sheet');
      const before = slides && el.getBoundingClientRect().top;
      patch(body, withButtons(draw(sheet).filter(Boolean)));
      if (slides) slide(el, before);
    },
    close: () => el.close(),
  };
  sheet.redraw();
  if (closed) el.addEventListener('close', closed);
  present(el, !fields);
  return sheet;
}

function withButtons(nodes) {
  const actions = nodes.find((node) => node.classList.contains('dialog-actions'));
  if (!actions) return nodes;
  const errors = nodes.filter((node) => node.classList.contains('field-error'));
  actions.append(...errors); // last, so that the buttons keep their place among their siblings
  return nodes.filter((node) => !errors.includes(node));
}

// A sheet stands on the lower edge: when its height changes, its upper edge slides to the new place.
function slide(el, before) {
  for (const animation of el.getAnimations?.() ?? []) if (animation.id === 'grow') animation.cancel();
  const by = before - el.getBoundingClientRect().top;
  if (Math.abs(by) > 1) animate(el, [{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 200, id: 'grow' });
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
  layers();
}

export function hideError() {
  document.getElementById('error').hidden = true;
  layers();
}

const ARMED = 350; // until then a tap was meant for what was there before
let toastTimer;

function hideToast() {
  clearTimeout(toastTimer);
  const box = document.getElementById('toast');
  for (const animation of box.getAnimations?.() ?? []) animation.cancel();
  box.classList.remove('visible', 'actionable', 'two');
  box.textContent = '';
  layers();
}

// Its time is up: it goes down and fades.
function fadeToast() {
  const box = document.getElementById('toast');
  const animation = animate(box, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(8px)', opacity: 0 }],
    { duration: 160, easing: 'ease-in', fill: 'forwards', id: 'toast' });
  if (!animation) return hideToast();
  animation.onfinish = hideToast;
  toastTimer = setTimeout(hideToast, 500);
}

/**
 * Says `message` for a moment. An `action` {label, run(hadFocus)} stays a little longer; with a second one longer still.
 * @param {string} message
 * @param {...{ label: string, run: (hadFocus: boolean) => void }} actions
 */
export function toast(message, ...actions) {
  hideToast();
  const box = document.getElementById('toast');
  const buttons = actions.map((action) => h('button', {
    type: 'button',
    class: 'btn quiet',
    'aria-disabled': 'true',
    onclick: (e) => {
      if (e.currentTarget.hasAttribute('aria-disabled')) return;
      const hadFocus = e.currentTarget === document.activeElement;
      hideToast();
      action.run(hadFocus);
    },
  }, action.label));
  box.append(h('span', null, message));
  if (buttons.length) box.append(h('div', { class: 'toast-actions' }, buttons));
  setTimeout(() => { for (const button of buttons) button.removeAttribute('aria-disabled'); }, ARMED);
  box.classList.add('visible');
  box.classList.toggle('actionable', actions.length > 0);
  box.classList.toggle('two', actions.length > 1);
  layers();
  // The one that replaces another rises anew, so that the change is seen.
  animate(box, [{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, id: 'toast' });
  toastTimer = setTimeout(fadeToast, [3000, 6000, 10_000][actions.length]);
}

/** Takes away a toast whose action no longer fits what has happened since. */
export function dropToastAction() {
  if (document.getElementById('toast').classList.contains('actionable')) hideToast();
}
