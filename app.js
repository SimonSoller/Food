// State, persistence, navigation and service worker updates.
import * as db from './db.js';
import { createNav } from './nav.js';
import { patch, showError, hideError } from './ui/dom.js';
import { enterScreen } from './ui/motion.js';
import { showBarTitle } from './ui/parts.js';
import { renderToday } from './ui/today.js';
import { renderIdeas } from './ui/ideas.js';
import { renderHistory } from './ui/history.js';
import { renderSettings } from './ui/settings.js';

/** @typedef {import('./types.js').App} App */
/** @typedef {import('./types.js').State} State */
/** @typedef {import('./types.js').View} View */

const VIEWS = { today: renderToday, ideas: renderIdeas, history: renderHistory, settings: renderSettings };
const main = document.getElementById('main');

/** @type {State} */
const state = {
  meals: [],
  dishes: [],
  prepared: [],
  tab: 'today',
  detail: null,
  updateWaiting: null,
};

async function load() {
  const [meals, dishes, prepared] = await Promise.all(['meals', 'dishes', 'prepared'].map(db.getAll));
  Object.assign(state, { meals, dishes, prepared });
}

const nav = createNav({
  history: window.history,
  get: () => ({ tab: state.tab, detail: state.detail }),
  set: (view) => Object.assign(state, view),
  // There are no detail views yet, so no id is known.
  known: ({ tab }) => ({ tab, detail: null }),
  scroll: () => main.scrollTop,
  render(scroll, kind) {
    app.render();
    if (scroll !== null) main.scrollTop = scroll;
    enterScreen(main, kind);
  },
});

/** @type {App} */
const app = {
  state,
  nav,

  render() {
    const screen = VIEWS[state.tab](app);
    for (const node of screen) node.dataset.key = `${state.tab}:${node.dataset.key}`;
    patch(main, screen);
    document.getElementById('tabs').dataset.tab = state.tab; // where style.css puts the marker
    for (const tab of document.querySelectorAll('#tabs button')) {
      if (tab.dataset.tab === state.tab) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    showBarTitle(main);
  },

  // Every write goes through here so that a failure is always visible.
  write(promise) {
    return promise.then(
      () => { hideError(); return true; },
      (error) => { showError('Speichern fehlgeschlagen. Die letzte Änderung ist nicht gesichert.', error); return false; },
    );
  },

  installUpdate() {
    if (!state.updateWaiting) return;
    updateRequested = true;
    state.updateWaiting.postMessage({ type: 'SKIP_WAITING' });
  },
};

let updateRequested = false;

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updateRequested || reloading) return;
    reloading = true;
    location.reload();
  });
  try {
    const registration = await navigator.serviceWorker.register('sw.js');
    const found = (worker) => {
      // Without a controller this is the first installation, not an update.
      if (!worker || !navigator.serviceWorker.controller) return;
      state.updateWaiting = worker;
      app.render();
    };
    found(registration.waiting);
    const watch = (worker) => worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') found(worker);
    });
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {});
    });
  } catch (error) {
    console.warn('Service worker registration failed', error);
  }
}

async function start() {
  document.querySelector('#error button').onclick = hideError;
  window.addEventListener('unhandledrejection', (e) => showError('Unerwarteter Fehler.', e.reason));
  window.addEventListener('error', (e) => showError('Unerwarteter Fehler.', e.error));
  try {
    await load();
  } catch (error) {
    showError('Die gespeicherten Daten konnten nicht geladen werden. Bitte die App neu öffnen.', error);
    return;
  }
  for (const tab of document.querySelectorAll('#tabs button')) {
    tab.onclick = () => nav.tab(tab.dataset.tab);
  }
  // Taps only: scrolling stays free, and the tabs are outside main. Scripts cannot double tap.
  const settle = (e) => {
    if (!e.isTrusted || !nav.justMoved(e.timeStamp)) return;
    e.stopPropagation();
    e.preventDefault(); // no link, no unfolding, no focus and keyboard
  };
  for (const type of ['pointerdown', 'mousedown', 'click']) main.addEventListener(type, settle, true);
  main.addEventListener('scroll', () => showBarTitle(main), { passive: true });
  // iOS Safari shows :active, the pressed look of buttons, only with a touch listener on the page.
  document.addEventListener('touchstart', () => {}, { passive: true });
  // No zooming: where iOS overlooks touch-action, this stops its own event for two fingers.
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  nav.start();
  window.addEventListener('popstate', (e) => nav.pop(e.state));
  app.render();
  db.requestPersistence();
  registerServiceWorker();
}

start();
