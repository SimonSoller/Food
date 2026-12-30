// Motion that CSS cannot do by itself. It only follows: state, data and focus have changed already.
// Element.animate() ignores the reduced-motion rule of style.css, so every animation starts here.

const EASE = 'cubic-bezier(.32, .72, 0, 1)';

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function cancel(el, id) {
  for (const animation of el.getAnimations?.() ?? []) if (animation.id === id) animation.cancel();
}

/** Null without motion. An `id` replaces the animation of the same name on this element. */
export function animate(el, frames, options) {
  if (!el?.animate || reducedMotion()) return null;
  try {
    if (options.id) cancel(el, options.id);
    return el.animate(frames, { easing: EASE, ...options });
  } catch {
    return null; // motion must never block anything
  }
}

const FROM = { open: 'translateX(24px)', back: 'translateX(-24px)' };

/**
 * For every change of screen. `kind` is unset where nothing may move (system back, same screen). A change of
 * tab ('tab') is shown by the marker of the tab bar alone.
 */
export function enterScreen(main, kind) {
  // Never from nothing: an empty frame would flash black in the dark look.
  if (FROM[kind]) animate(main, [{ opacity: .5, transform: FROM[kind] }, { opacity: 1, transform: 'none' }], { duration: 200, id: 'screen' });
}

/** A soft mark that goes again, on the ::after of `el` (style.css). */
export const highlight = (el) => animate(el, [{ opacity: .24 }, { opacity: .24, offset: .7 }, { opacity: 0 }],
  { duration: 900, easing: 'ease-out', id: 'fresh', pseudoElement: '::after' });

const MOVE_MS = 200;
// Further than this, things appear at their place: travelling would be anything but calm.
const FAR = 320;
// What may move on its own besides the children of `main`: what is inside these.
const INSIDE = 'section, .card, .rows, .shots, .tags';
const TYPING = 'textarea, input:not([type="radio"]):not([type="checkbox"])';
let following = false;

// Parents first. `visit` returns false to leave out what is inside.
function walk(parent, visit, above = null) {
  for (const el of parent.children) {
    if (visit(el, above) !== false && el.matches(INSIDE)) walk(el, visit, el);
  }
}

/**
 * Call before the screen on show is drawn again: once the caller is done, what has moved slides to its new place and
 * what is new fades in. Places are compared on the screen, so scrolling and scroll anchoring cancel out. Nothing
 * moves while somebody types.
 */
export function follow(main) {
  if (following || reducedMotion() || document.visibilityState === 'hidden') return;
  const focused = document.activeElement;
  if (main.contains(focused) && focused.matches(TYPING)) return;
  following = true;
  // With the transforms of what is still under way: a second change starts from where things are.
  const before = new Map();
  walk(main, (el) => { before.set(el, el.getBoundingClientRect()); });
  queueMicrotask(() => {
    following = false;
    slide(main, before);
  });
}

function slide(main, before) {
  // All cancelled first, then measured.
  walk(main, (el) => cancel(el, 'slide'));
  const boxes = new Map();
  walk(main, (el) => {
    if (!before.has(el)) return false;
    boxes.set(el, el.getBoundingClientRect());
    return true;
  });
  const near = ({ top, bottom, height }) => height > 0 && bottom > -innerHeight / 2 && top < innerHeight * 1.5;
  const moved = new Map(); // element -> how far it is from where it was, which what is inside goes along with
  const sliding = [];
  const coming = [];
  const still = { x: 0, y: 0 };
  walk(main, (el, above) => {
    const now = boxes.get(el);
    const base = moved.get(above) ?? still;
    if (!now) {
      coming.push([el, base]);
      return false;
    }
    const was = before.get(el);
    const own = { x: was.left - now.left, y: was.top - now.top };
    moved.set(el, own);
    if (!was.height || (!near(was) && !near(now))) return true;
    const [dx, dy] = [own.x - base.x, own.y - base.y];
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return true;
    if (Math.abs(dy) > FAR) {
      moved.set(el, base);
      animate(el, [{ opacity: .4 }, { opacity: 1 }], { duration: MOVE_MS, id: 'appear' });
    } else sliding.push([el, dx, dy]);
    return true;
  });
  const shift = (x, y) => `translate(${x}px, ${y}px)`;
  for (const [el, dx, dy] of sliding) animate(el, [{ transform: shift(dx, dy) }, { transform: 'none' }], { duration: MOVE_MS, id: 'slide' });
  // What is new comes once the others are mostly out of its way, and at its place also inside something that slides.
  const delay = sliding.some(([, dx, dy]) => Math.abs(dx) + Math.abs(dy) > 24) ? 80 : 0;
  for (const [el, base] of coming) {
    animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: MOVE_MS - delay / 2, delay, fill: 'backwards', id: 'appear' });
    if (base.x || base.y) {
      animate(el, [{ transform: shift(-base.x, -base.y) }, { transform: 'none' }], { duration: MOVE_MS, id: 'slide' });
    }
  }
}

/** Ends at once what style.css would fade in. */
export function arrive(...elements) {
  for (const el of elements) for (const transition of el?.getAnimations?.() ?? []) transition.finish();
}
