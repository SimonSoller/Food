// A photo full screen, to read what is small on it: pinch, drag, double tap, wheel and keys. The viewer keeps the
// pictures it was opened with, and renders of the app behind it do not reach it.
import { h, showFull, svg } from './dom.js';
import { animate, reducedMotion } from './motion.js';

export const MAX_SCALE = 5;
const DOUBLE_SCALE = 2.5;
const KEY_FACTOR = 1.25;
const KEY_PAN = 60;
const TAP_MS = 300; // a tap is short, and the second of a double tap follows soon
const TAP_SLOP = 12; // how far a finger may wander in a tap
const DOUBLE_SLOP = 40; // and how far apart the two taps may be
const SWIPE = 50;

// The arithmetic. A view is { scale, x, y }: the picture fitted into the stage, then enlarged around its middle, which
// lies (x, y) from the middle of the stage. Points are measured from the middle of the stage too.

export const FITTED = Object.freeze({ scale: 1, x: 0, y: 0 });

/** The size of a picture that just fits into the stage. */
export function fitSize(picture, stage) {
  const ratio = Math.min(stage.width / picture.width, stage.height / picture.height);
  return { width: picture.width * ratio, height: picture.height * ratio };
}

const within = (value, limit) => Math.min(limit, Math.max(-limit, value)) || 0;

/** The view with its scale in bounds, and no edge of the picture further in than it has to be. */
export function clampView(view, fitted, stage) {
  const scale = Math.min(MAX_SCALE, Math.max(1, view.scale));
  return {
    scale,
    x: within(view.x, Math.max(0, (fitted.width * scale - stage.width) / 2)),
    y: within(view.y, Math.max(0, (fitted.height * scale - stage.height) / 2)),
  };
}

/**
 * The view enlarged by `factor`, so that what was under the point `from` is under `to` afterwards (the middle between
 * two fingers, which may move too).
 */
export function zoomView(view, factor, from, to, fitted, stage) {
  const scale = Math.min(MAX_SCALE, Math.max(1, view.scale * factor));
  const ratio = scale / view.scale;
  return clampView({ scale, x: to.x - (from.x - view.x) * ratio, y: to.y - (from.y - view.y) * ratio }, fitted, stage);
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const icon = (path) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' }, svg('path', { d: path }));

/**
 * Opens the pictures (base64 JPEG), at `start`. Once closed, the focus goes back to `opener`.
 * @param {string[]} pictures @param {number} start @param {HTMLElement} [opener]
 */
export function openViewer(pictures, start, opener) {
  const images = [...pictures];
  const many = images.length > 1;
  let index = start;
  let view = FITTED;
  let swipe = 0; // how far a fitted picture is dragged sideways
  const pointers = new Map();
  let gesture = null; // { from, at, moved, pinched } of the fingers that are down
  let lastTap = null;

  let turns = 0;
  const picture = () => {
    const img = h('img', { draggable: 'false' });
    img.addEventListener('load', () => { if (img === image) place(); }); // without touching a motion under way
    return img;
  };
  let image = picture();
  const stage = h('div', { class: 'zoom-stage' }, image);
  const count = h('span', { class: 'zoom-count', 'aria-live': 'polite' });
  const arrow = (label, path, step) => h('button', {
    type: 'button', class: 'btn zoom-button', 'aria-label': label, onclick: () => turn(step),
  }, icon(path));
  const previous = arrow('Vorheriges Foto', 'M15 5l-7 7 7 7', -1);
  const next = arrow('Nächstes Foto', 'M9 5l7 7-7 7', 1);
  const el = h('dialog', { class: 'zoom', 'aria-label': 'Foto ansehen' },
    h('button', {
      type: 'button', class: 'btn zoom-button zoom-close', 'aria-label': 'Schließen', autofocus: true,
      onclick: () => el.close(),
    }, icon('M6 6l12 12M18 6L6 18')),
    stage,
    many && h('div', { class: 'zoom-pager' }, previous, count, next));

  const stageSize = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const fitted = () => fitSize({ width: image.naturalWidth || 1, height: image.naturalHeight || 1 }, stageSize());
  const point = (e) => {
    const box = stage.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2 };
  };
  const transform = () => `translate(-50%, -50%) translate(${view.x + swipe}px, ${view.y}px) scale(${view.scale})`;

  function place() {
    view = clampView(view, fitted(), stageSize());
    const size = fitted();
    for (const [name, value] of [['--w', `${size.width}px`], ['--h', `${size.height}px`], ['--x', `${view.x + swipe}px`],
      ['--y', `${view.y}px`], ['--s', String(view.scale)]]) image.style.setProperty(name, value);
  }

  function draw(smooth) {
    const before = smooth && getComputedStyle(image).transform;
    for (const animation of image.getAnimations?.() ?? []) animation.cancel();
    place();
    if (before) animate(image, [{ transform: before }, { transform: transform() }], { duration: 200, id: 'zoom' });
  }

  function change(wanted, smooth) {
    view = clampView(wanted, fitted(), stageSize());
    draw(smooth);
  }
  const zoom = (factor, from, to = from, smooth = false) => {
    view = zoomView(view, factor, from, to, fitted(), stageSize());
    draw(smooth);
  };
  const pan = (dx, dy, smooth) => change({ scale: view.scale, x: view.x + dx, y: view.y + dy }, smooth);

  const source = (at) => `data:image/jpeg;base64,${images[at]}`;
  const describe = () => {
    image.alt = many ? `Foto ${index + 1} von ${images.length}` : 'Foto';
    count.textContent = `${index + 1} von ${images.length}`;
  };
  const ends = () => {
    previous.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === images.length - 1));
  };

  // The old picture stays, where the finger let go of it, until the new one can be drawn: no black in between.
  function turn(step) {
    const to = index + step;
    if (to < 0 || to >= images.length) return;
    index = to;
    ends();
    const asked = ++turns;
    const fresh = picture();
    fresh.src = source(index);
    fresh.decode().catch(() => {}).then(() => {
      if (asked === turns && el.open) replace(fresh, step);
    });
  }

  function replace(fresh, step) {
    const width = stage.clientWidth;
    const dragged = swipe;
    const from = transform();
    const old = image;
    const copy = reducedMotion() ? null : snapshot(old);
    image = fresh;
    view = FITTED;
    swipe = 0;
    old.replaceWith(fresh);
    for (const left of stage.querySelectorAll('canvas')) left.remove();
    describe();
    place();
    animate(image, [{ transform: `translateX(${step * width + dragged}px) ${transform()}` }, { transform: transform() }],
      { duration: 220, id: 'zoom' });
    if (!copy) return;
    stage.append(copy);
    const out = animate(copy, [{ transform: from }, { transform: `translateX(${-step * width - dragged}px) ${from}` }],
      { duration: 220, fill: 'forwards' });
    if (!out) return copy.remove();
    out.onfinish = () => copy.remove();
    setTimeout(() => copy.remove(), 500);
  }

  // What leaves is only a drawing of the picture: the viewer has one img.
  function snapshot(img) {
    const canvas = h('canvas', { width: img.naturalWidth, height: img.naturalHeight, 'aria-hidden': 'true' });
    canvas.getContext('2d')?.drawImage(img, 0, 0);
    for (const name of ['--w', '--h', '--x', '--y', '--s']) canvas.style.setProperty(name, img.style.getPropertyValue(name));
    return canvas;
  }

  function doubleTap(at) {
    if (view.scale > 1) change(FITTED, true);
    else zoom(DOUBLE_SCALE, at, at, true);
  }

  stage.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault(); // the focus stays on the button it is on, and nothing is selected or dragged away
    try { stage.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    const at = point(e);
    pointers.set(e.pointerId, at);
    if (pointers.size === 1) gesture = { from: at, at: e.timeStamp, moved: false, pinched: false };
    else {
      gesture.pinched = true;
      if (swipe) { swipe = 0; draw(); }
    }
  });
  stage.addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId);
    if (!was) return;
    const at = point(e);
    if (pointers.size === 1) {
      gesture.moved ||= distance(at, gesture.from) > TAP_SLOP;
      pointers.set(e.pointerId, at);
      if (view.scale > 1) pan(at.x - was.x, at.y - was.y);
      else if (many && !gesture.pinched && gesture.moved) {
        swipe = at.x - gesture.from.x;
        draw();
      }
      return;
    }
    // Only the first two fingers count.
    const [a, b] = [...pointers.keys()];
    const before = [pointers.get(a), pointers.get(b)];
    pointers.set(e.pointerId, at);
    if (e.pointerId !== a && e.pointerId !== b) return;
    const after = [pointers.get(a), pointers.get(b)];
    const span = distance(...before);
    zoom(span ? distance(...after) / span : 1, middle(...before), middle(...after));
  });
  const lift = (e) => {
    if (!pointers.delete(e.pointerId) || pointers.size) return;
    const { from, at, moved, pinched } = gesture;
    const up = point(e);
    if (swipe) {
      const dragged = swipe;
      const step = e.type === 'pointerup' && Math.abs(dragged) > SWIPE && Math.abs(dragged) > Math.abs(up.y - from.y)
        ? -Math.sign(dragged) : 0;
      if (step && images[index + step] !== undefined) {
        turn(step);
      } else {
        swipe = 0;
        draw(true);
      }
    }
    if (e.type !== 'pointerup' || moved || pinched || e.timeStamp - at > TAP_MS) {
      lastTap = null;
    } else if (lastTap && e.timeStamp - lastTap.at < TAP_MS && distance(up, lastTap.point) < DOUBLE_SLOP) {
      lastTap = null;
      doubleTap(up);
    } else {
      lastTap = { at: e.timeStamp, point: up };
    }
  };
  stage.addEventListener('pointerup', lift);
  stage.addEventListener('pointercancel', lift);

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    // With ctrlKey it is two fingers on a trackpad, in small steps.
    zoom(Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.002)), point(e));
  }, { passive: false });
  // iOS Safari fires these besides the pointer events, and would zoom the page with them.
  for (const type of ['gesturestart', 'gesturechange']) el.addEventListener(type, (e) => e.preventDefault());

  el.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const centre = { x: 0, y: 0 };
    const arrows = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (e.key === '+' || e.key === '=') zoom(KEY_FACTOR, centre, centre, true);
    else if (e.key === '-') zoom(1 / KEY_FACTOR, centre, centre, true);
    else if (e.key === '0') change(FITTED, true);
    else if (arrows[e.key] && view.scale > 1) pan(arrows[e.key][0] * KEY_PAN, arrows[e.key][1] * KEY_PAN, true);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'ArrowRight') turn(1);
    else return;
    e.preventDefault();
  });

  // Turning the phone changes what fits.
  const resized = () => change(view);
  window.addEventListener('resize', resized);
  el.addEventListener('close', () => {
    window.removeEventListener('resize', resized);
    opener?.focus({ preventScroll: true });
  });

  showFull(el);
  image.src = source(index);
  describe();
  ends();
  draw();
  animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, id: 'open' });
}
