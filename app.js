// State, persistence, navigation and service worker updates.
import * as db from './db.js';
import { cleanProfile } from './backup.js';
import { createFoods } from './foods.js';
import { createNav, detailOf } from './nav.js';
import { current } from './quota.js';
import { stalePhotos } from './upkeep.js';
import { dismissDialog, dropToastAction, hideError, patch, showError, toast } from './ui/dom.js';
import { allowAsking, dropEstimates, pump, startEstimates } from './ui/estimate.js';
import { renderMeal } from './ui/meal.js';
import { enterScreen } from './ui/motion.js';
import { showBarTitle } from './ui/parts.js';
import { renderToday } from './ui/today.js';
import { renderIdeas } from './ui/ideas.js';
import { renderDay, renderHistory } from './ui/history.js';
import { renderSettings } from './ui/settings.js';

/** @typedef {import('./types.js').App} App */
/** @typedef {import('./types.js').State} State */
/** @typedef {import('./types.js').View} View */

const VIEWS = { today: renderToday, ideas: renderIdeas, history: renderHistory, settings: renderSettings };
const main = document.getElementById('main');

// The name of each value in the state -> its key in the database.
const VALUES = {
  profile: 'profile', ai: 'ai', counter: 'counter', jobs: 'estimates', aiError: 'aiError',
  lastBackup: 'lastBackup', snoozed: 'backupSnoozed', hinted: 'aiHinted',
};
const fresh = () => ({
  profile: cleanProfile(null), ai: { on: false, key: '' }, counter: current(null, Date.now()), jobs: {},
  aiError: null, lastBackup: null, snoozed: null, hinted: false,
});

/** @type {State} */
const state = {
  meals: [],
  dishes: [],
  prepared: [],
  ...fresh(),
  foods: createFoods([]),
  tab: 'today',
  detail: null,
  updateWaiting: null,
};

async function load() {
  const [meals, dishes, prepared] = await Promise.all(['meals', 'dishes', 'prepared'].map(db.getAll));
  const stored = await Promise.all(Object.entries(VALUES).map(async ([name, key]) => [name, await db.getValue(key)]));
  Object.assign(state, { meals, dishes, prepared });
  for (const [name, value] of stored) if (value !== null) state[name] = value;
  state.profile = cleanProfile(state.profile);
}

// The food table comes from our own origin, offline from the service worker.
async function loadFoods() {
  try {
    const response = await fetch('data/foods.json');
    if (!response.ok) throw new Error(String(response.status));
    state.foods = createFoods((await response.json()).foods);
  } catch (error) {
    showError('Die Nährwerttabelle fehlt. Bitte die App neu öffnen.', error);
  }
}

const mealOf = (id) => state.meals.find((meal) => meal.id === id);

// Only what is still there can be shown.
function known(view) {
  if (view.detail === null) return view;
  const { day, meal } = detailOf(view.detail);
  return (day && view.tab === 'history') || (meal && mealOf(meal)) ? view : { tab: view.tab, detail: null };
}

const nav = createNav({
  history: window.history,
  get: () => ({ tab: state.tab, detail: state.detail }),
  set: (view) => Object.assign(state, view),
  known,
  scroll: () => main.scrollTop,
  dismiss: dismissDialog,
  render(scroll, kind) {
    app.render();
    if (scroll !== null) main.scrollTop = scroll;
    showBarTitle(main);
    enterScreen(main, kind);
  },
});

function screenOf({ tab, detail }) {
  if (detail !== null && known({ tab, detail }).detail !== null) {
    const { day, meal } = detailOf(detail);
    if (day) return renderDay(app, day);
    const up = detail === meal ? (tab === 'today' ? 'Heute' : 'Verlauf') : 'Zurück';
    return renderMeal(app, mealOf(meal), up);
  }
  return VIEWS[tab](app);
}

const setJobs = (id, job) => {
  const jobs = { ...state.jobs };
  if (job) jobs[id] = job;
  else delete jobs[id];
  return app.put('jobs', jobs);
};

const contents = (meal) => JSON.stringify([meal.items, meal.portion]);

// Everything replaced at once; what is under way is dropped first, so that nothing of it comes back.
async function replace(records, values, next) {
  dropEstimates();
  dropToastAction();
  if (!await app.write(db.replaceAll(records, values))) {
    pump();
    return false;
  }
  Object.assign(state, next);
  app.render();
  pump();
  return true;
}

/** @type {App} */
const app = {
  state,
  nav,

  render() {
    const screen = screenOf(state);
    const scope = `${state.tab}:${state.detail ?? ''}`;
    for (const node of screen) node.dataset.key = `${scope}:${node.dataset.key}`;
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

  /** One of the values of VALUES, replaced and stored. */
  put(name, value) {
    state[name] = value;
    return app.write(db.putValue(VALUES[name], value));
  },

  saveMeal(meal) {
    const before = mealOf(meal.id);
    state.meals = before ? state.meals.map((m) => (m.id === meal.id ? meal : m)) : [...state.meals, meal];
    app.write(db.putRecord('meals', meal));
    const job = state.jobs[meal.id];
    // Nothing more to ask: filled in by hand, or changed by hand while waiting for a new estimate.
    if (job && (job.redo ? before && contents(before) !== contents(meal) : meal.state !== 'waiting')) setJobs(meal.id, null);
    app.render();
  },

  /** Without a way back. */
  removeMeal(id) {
    state.meals = state.meals.filter((meal) => meal.id !== id);
    app.write(db.deleteRecord('meals', id));
    if (state.jobs[id]) setJobs(id, null);
    app.render();
  },

  /** With „Rückgängig“; the picture goes and comes back with it. */
  deleteMeal(id) {
    const meal = mealOf(id);
    const job = state.jobs[id];
    const picture = meal.photo ? db.getRecord('photos', meal.photo).catch(() => null) : null;
    if (meal.photo) app.write(db.deleteRecord('photos', meal.photo));
    app.removeMeal(id);
    toast('Mahlzeit gelöscht', {
      label: 'Rückgängig',
      run: async () => {
        app.saveMeal(meal);
        if (job) setJobs(id, job);
        const record = await picture;
        if (record) app.write(db.putRecord('photos', record));
        pump();
      },
    });
  },

  estimateAgain(id) {
    const meal = mealOf(id);
    if (!meal) return;
    const redo = meal.state !== 'waiting' && meal.items.length > 0;
    // A meal without values waits again; one with values keeps them until the new ones are there.
    app.saveMeal({ ...meal, byHand: redo || meal.state !== 'waiting' ? false : meal.byHand, state: redo ? meal.state : 'waiting' });
    setJobs(id, { tries: 0, at: 0, error: null, ...(redo && { redo }) });
    app.put('aiError', null);
    app.render();
    pump();
  },

  keepValues(id) {
    setJobs(id, null);
    app.render();
  },

  saveAi(ai) {
    const before = state.ai;
    app.put('ai', ai);
    if (ai.key !== before.key) allowAsking();
    if (before.on && !ai.on) {
      dropEstimates();
      app.put('jobs', {});
      app.put('aiError', null);
      // What waited keeps its text and picture and is filled in by hand.
      for (const meal of state.meals.filter((m) => m.state === 'waiting')) app.saveMeal({ ...meal, state: 'estimated' });
    }
    app.render();
    if (!before.on && ai.on) pump();
  },

  replaceAll({ meals, dishes, prepared, profile }) {
    return replace({ meals, dishes, prepared, photos: [] }, { [VALUES.profile]: profile, [VALUES.jobs]: {}, [VALUES.snoozed]: null },
      { meals, dishes, prepared, profile, jobs: {}, snoozed: null });
  },

  // Everything but the count of today's requests: Google keeps counting too.
  deleteAll() {
    const gone = Object.entries(VALUES).filter(([name]) => name !== 'counter').map(([, key]) => [key, null]);
    const { counter, ...empty } = fresh();
    return replace({ meals: [], dishes: [], prepared: [], photos: [] }, Object.fromEntries(gone),
      { meals: [], dishes: [], prepared: [], ...empty });
  },

  announce(text) {
    document.getElementById('live').textContent = text;
  },

  installUpdate() {
    if (!state.updateWaiting) return;
    updateRequested = true;
    state.updateWaiting.postMessage({ type: 'SKIP_WAITING' });
  },
};

async function removeOldPictures() {
  try {
    for (const id of stalePhotos(await db.getAll('photos'), state.meals, Date.now())) await db.deleteRecord('photos', id);
  } catch (error) {
    console.warn('Removing old pictures failed', error);
  }
}

// „Heute“ is another day after midnight.
function followTheDay() {
  const next = new Date();
  next.setHours(24, 0, 1, 0);
  setTimeout(() => {
    app.render();
    followTheDay();
  }, next - Date.now());
}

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
    await Promise.all([load(), loadFoods()]);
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
  await removeOldPictures();
  startEstimates(app);
  followTheDay();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') app.render();
  });
  db.requestPersistence();
  registerServiceWorker();
}

start();
