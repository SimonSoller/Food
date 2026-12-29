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
  if (FROM[kind]) animate(main, [{ opacity: 0, transform: FROM[kind] }, { opacity: 1, transform: 'none' }], { duration: 200, id: 'screen' });
}
