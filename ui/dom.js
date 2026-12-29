// Small DOM helpers: element builder, in-place patching, the toast and the error banner.

const EVENTS = ['click', 'input', 'change', 'focus', 'blur', 'pointerdown', 'pointermove', 'toggle'];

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
  // The focused field keeps what the user typed unless the stored value moved away from it.
  if (prev.value !== value && (changed || document.activeElement !== prev)) prev.value = value;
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
  box.classList.remove('visible', 'actionable');
  box.textContent = '';
}

/**
 * Says `message` for a moment. The one `action` {label, run(hadFocus)} stays a little longer.
 * @param {string} message
 * @param {{ label: string, run: (hadFocus: boolean) => void }} [action]
 */
export function toast(message, action) {
  hideToast();
  const box = document.getElementById('toast');
  box.append(h('span', null, message));
  if (action) {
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
  box.classList.toggle('actionable', !!action);
  toastTimer = setTimeout(hideToast, action ? 6000 : 3000);
}
