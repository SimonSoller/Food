// State, persistence, navigation and service worker updates.
import * as db from './db.js';
import { cleanProfile } from './backup.js';
import { withAnswer } from './complete.js';
import { dayKey } from './days.js';
import { setUse, staleIdeas, starterDishes, withStarters } from './dishes.js';
import { lacksSteps, stepsKey } from './estimate.js';
import { createFoods } from './foods.js';
import { createNav, detailOf, parentView } from './nav.js';
import { cleanWeeks, entryAt } from './week.js';
import { sourcesOf } from './nutrition.js';
import { current } from './quota.js';
import { excluded, notEaten } from './diet.js';
import { withGoalLog } from './goal.js';
import { changes } from './sync.js';
import { tidied } from './upkeep.js';
import { tidyPictures } from './ui/album.js';
import { dismissDialog, dropToastAction, hideError, patch, showError, toast } from './ui/dom.js';
import { allowAsking, dropEstimates, dropJob, pump, startEstimates, stopAsking } from './ui/estimate.js';
import { renderCook } from './ui/cook.js';
import {
  checkAtOnce, dropBackground, forgetGone, mealChanged, reconsider, resumeBackground, startBackground,
} from './ui/jobs.js';
import { foldCounters } from './ui/fit.js';
import { renderDish, renderDishes } from './ui/dishes.js';
import { renderBody } from './ui/body.js';
import { renderMyFoods } from './ui/myfoods.js';
import { renderMeal } from './ui/meal.js';
import { arrive, enterScreen, follow, reducedMotion } from './ui/motion.js';
import { showBarTitle } from './ui/parts.js';
import { keepCopy, offerCopy } from './ui/backup.js';
import { renderToday } from './ui/today.js';
import { essenBar, essenPart } from './ui/essen.js';
import { showToday } from './ui/planned.js';
import { renderRecipe } from './ui/recipe.js';
import { renderShopping } from './ui/shopping.js';
import { renderWeek } from './ui/week.js';
import { keptDraft, leaveIdeas, renderIdeas, restoreDraft, shownIds } from './ui/ideas.js';
import { enteringDone } from './ui/add.js';
import { forgetDrafts, interruptDrafts, keepTexts, keptDrafts, loadDrafts, restoreDrafts } from './ui/draft.js';
import { foldAll } from './ui/chips.js';
import { picturesDone } from './ui/photos.js';
import { renderIntro, renderProfile } from './ui/profile.js';
import { renderSuggestion } from './ui/suggestion.js';
import { renderDay, renderHistory } from './ui/history.js';
import { renderSettings } from './ui/settings.js';
import { renderStats } from './ui/stats.js';
import { renderPrepared } from './ui/prepared.js';
import { cancelVoice, listening, startVoice, voiceOnScreen, voicePending } from './ui/voice.js';
import { keepAwake } from './ui/wake.js';

/** @typedef {import('./types.js').App} App */
/** @typedef {import('./types.js').State} State */
/** @typedef {import('./types.js').View} View */

// The first visit of „Essen“ starts the food profile.
const suggestions = (app) => (app.state.intro === 'done' ? renderIdeas(app) : renderIntro(app));
// „Essen“: the control for its three parts stands below the heading of whichever is shown.
function ideas(app) {
  const part = essenPart();
  const screen = { suggest: suggestions, week: renderWeek, shopping: renderShopping }[part](app);
  return [screen[0], essenBar(app, part), ...screen.slice(1)];
}
const VIEWS = { today: renderToday, ideas, history: renderHistory, stats: renderStats, settings: renderSettings };
const TAB_NAMES = { today: 'Heute', ideas: 'Essen', history: 'Verlauf', stats: 'Auswertung', settings: 'Mehr' };
const main = document.getElementById('main');

// The name of each value in the state -> its key in the database.
const VALUES = {
  profile: 'profile', ai: 'ai', counter: 'counter', jobs: 'estimates', aiError: 'aiError',
  lastBackup: 'lastBackup', snoozed: 'backupSnoozed', hinted: 'aiHinted', fridge: 'fridge', intro: 'intro',
  background: 'background', corrections: 'corrections', wiped: 'wiped', weeks: 'weeks',
};
// No job, and nothing asked in the background yet.
const idle = () => ({ check: null, ideas: null, checks: [], tried: [], lastIdeas: null, lastChange: null, gone: [] });
const fresh = () => ({
  profile: cleanProfile(null), ai: { on: false, key: '' }, counter: current(null, Date.now()), jobs: {},
  aiError: null, lastBackup: null, snoozed: null, hinted: false, fridge: null, intro: null, background: idle(),
  corrections: [], wiped: null, weeks: [],
});

/** @type {State} */
const state = {
  meals: [],
  dishes: [],
  starters: [],
  prepared: [],
  ...fresh(),
  foods: createFoods([]),
  tab: 'today',
  detail: null,
  updateWaiting: null,
  installing: false,
};

const LISTS = ['meals', 'dishes', 'prepared'];

// Everything that is stored.
async function read() {
  const lists = await Promise.all(LISTS.map(async (name) => [name, await db.getAll(name)]));
  const stored = await Promise.all(Object.entries(VALUES).map(async ([name, key]) => [name, await db.getValue(key)]));
  const data = { ...fresh(), ...Object.fromEntries([...lists, ...stored.filter(([, value]) => value !== null)]) };
  return { ...data, profile: cleanProfile(data.profile), weeks: cleanWeeks(data.weeks) };
}

const load = async () => Object.assign(state, await read());

/* Another open tab -------------------------------------------------------------------------------------------- */

// The origin is shared with the sister app: the name must stay our own.
const tabs = new BroadcastChannel('food-changes');
let stale = false; // another tab has stored something that is not here yet
let writes = 0; // of this tab
let taking = null;
let later;

// Takes over what is stored, and reads again if something was written meanwhile, here or there.
function takeStored() {
  taking ??= (async () => {
    try {
      let stored;
      let before;
      do {
        stale = false;
        before = writes;
        stored = await read();
      } while (stale || writes !== before);
      const collected = await loadDrafts();
      const changed = changes(state, stored, LISTS);
      if (Object.keys(changed).length) {
        Object.assign(state, changed);
        dropToastAction(); // it would bring back what was there before
      } else if (!collected) return;
      app.render();
    } catch (error) {
      showError('Die gespeicherten Daten konnten nicht neu geladen werden. Bitte die App neu öffnen.', error);
    } finally {
      taking = null;
    }
  })();
  return taking;
}

const hidden = () => document.visibilityState === 'hidden';
const inUse = () => !!document.querySelector('dialog[open]')
  || !!document.activeElement?.matches('textarea, input:not([type="radio"]):not([type="checkbox"])');

// At once while nobody looks, else as soon as no dialog and no field is in use. `goOn`: the other tab is not looked
// at, so this one asks what is waiting.
function whenQuiet(goOn) {
  clearTimeout(later);
  if (!stale) return;
  if (!hidden() && inUse()) later = setTimeout(whenQuiet, 1000, goOn);
  else takeStored().then(() => goOn && resume());
}

tabs.onmessage = ({ data }) => {
  stale = true;
  whenQuiet(data.hidden);
};

// What was stored is taken over first, then it is asked for what waits.
function resume() {
  if (hidden()) return;
  app.render();
  pump();
  resumeBackground();
}

async function ownFile(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

// The food table and the starter dishes come from our own origin, offline from the service worker.
async function loadData() {
  try {
    const [foods, dishes] = await Promise.all([ownFile('data/foods.json'), ownFile('data/dishes.json')]);
    state.foods = createFoods(foods.foods);
    state.starters = dishes.dishes;
  } catch (error) {
    showError('Die Nährwerttabelle fehlt. Bitte die App neu öffnen.', error);
  }
}

const mealOf = (id) => state.meals.find((meal) => meal.id === id);
const dishOf = (id) => app.allDishes().find((dish) => dish.id === id);
const preparedOf = (id) => state.prepared.find((entry) => entry.id === id);

const plannedOf = ({ week, day, n }) => {
  const plan = state.weeks.find((one) => one.plan.start === week)?.plan;
  return !!plan && !!entryAt(plan, day, n);
};

// A suggestion is gone at once when something in it may not be eaten any more.
const mayEat = (dish) => !!dish && !excluded(dish, notEaten(state.profile));

// Only what is still there can be shown.
function known(view) {
  if (view.detail === null) return view;
  const { day, meal, dishes, foods, dish, cook, prepared, suggestion, mode, page, recipe } = detailOf(view.detail);
  const there = (day && view.tab === 'history') || dishes || foods || page || (meal && mealOf(meal))
    || (recipe && plannedOf(recipe))
    || (suggestion && mayEat(dishOf(suggestion))) || (cook && (mode ? mayEat(dishOf(cook)) : dishOf(cook)))
    || (dish && dishOf(dish)) || (prepared && preparedOf(prepared));
  return there ? view : { tab: view.tab, detail: null };
}

const nav = createNav({
  history: window.history,
  get: () => ({ tab: state.tab, detail: state.detail }),
  set: (view) => Object.assign(state, view),
  known,
  scroll: () => main.scrollTop,
  dismiss: dismissDialog,
  render(scroll, kind) {
    // A field left with its screen says so while it is still in the page: iOS tells nothing of one that is taken out.
    const field = document.activeElement;
    if (field?.matches('input, textarea') && main.contains(field)) field.blur();
    app.render();
    if (kind === 'top') main.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
    else if (scroll !== null) main.scrollTop = scroll;
    showBarTitle(main);
    // The title of a screen that was entered is there at once; it only fades while scrolling.
    if (kind !== 'top') arrive(document.getElementById('top-bar'), main.querySelector('.back-title'));
    enterScreen(main, kind);
    // „Woche“ opened from the tab bar; coming back keeps the place.
    if (kind === 'tab') showToday();
  },
});

// The name of the screen one level up, for the back button.
function upName(view) {
  const { detail } = parentView(view);
  if (detail === null) return TAB_NAMES[view.tab];
  return detail === 'dishes' ? 'Meine Gerichte' : 'Zurück';
}

// The dishes opened since the start: one may still be cooked, on a screen that was left for another tab.
const opened = new Set();

// What is shown below a tab, or null if the tab itself is shown.
const shown = (view) => (view.detail !== null && known(view).detail !== null ? detailOf(view.detail) : null);

function screenOf(view) {
  const what = shown(view);
  if (!what) return VIEWS[view.tab](app);
  if (what.day) return renderDay(app, what.day);
  const up = upName(view);
  if (what.recipe) return renderRecipe(app, what.recipe, up);
  const id = what.dish ?? what.cook ?? what.suggestion;
  if (id) opened.add(id);
  if (what.meal) return renderMeal(app, mealOf(what.meal), up);
  if (what.dishes) return renderDishes(app, up);
  if (what.foods) return renderMyFoods(app, up);
  if (what.dish) return renderDish(app, dishOf(what.dish), up);
  if (what.cook) return renderCook(app, dishOf(what.cook), up, what.mode);
  if (what.suggestion) return renderSuggestion(app, dishOf(what.suggestion), what.mode, up);
  if (what.page === 'body') return renderBody(app, up);
  if (what.page) return renderProfile(app, what.page, up);
  return renderPrepared(app, preparedOf(what.prepared), up);
}

const setJobs = (id, job) => {
  const jobs = { ...state.jobs };
  if (job) jobs[id] = job;
  else delete jobs[id];
  return app.put('jobs', jobs);
};

const contents = (meal) => JSON.stringify([meal.items, meal.portion]);

// The starter dishes with their values, which the person's own corrections change.
let resolved = null;
function starters() {
  const { starters: list, meals, profile } = state;
  if (resolved?.list !== list || resolved.meals !== meals || resolved.mine !== profile.foods) {
    resolved = { list, meals, mine: profile.foods, dishes: starterDishes(list, sourcesOf(state)) };
  }
  return resolved.dishes;
}

const without = (list, id) => list.filter((entry) => entry.id !== id);
const replaced = (list, record) => (list.some((entry) => entry.id === record.id)
  ? list.map((entry) => (entry.id === record.id ? record : entry))
  : [...list, record]);

// Everything replaced at once; what is under way is dropped first, so that nothing of it comes back.
async function replace(records, values, next) {
  dropEstimates();
  dropBackground();
  cancelVoice();
  interruptDrafts();
  // When something was last asked stays, like the count of requests, and what Google said of its models.
  const { checks, lastIdeas, gone } = state.background;
  const background = { ...idle(), checks, lastIdeas, gone };
  dropToastAction();
  if (next.profile) {
    // A restored profile: its history of the goal goes on from today.
    next.profile = withGoalLog(next.profile, new Date());
    if (values[VALUES.profile]) values[VALUES.profile] = next.profile;
  }
  if (!await app.write(db.replaceAll(records, { ...values, [VALUES.background]: background }))) {
    pump();
    return false;
  }
  Object.assign(state, next, { background });
  forgetDrafts();
  app.render();
  pump();
  return true;
}

let rendered = '';

/** @type {App} */
const app = {
  state,
  nav,

  behind: () => stale || !!taking,

  /** Takes over what another tab has stored, if it has. */
  catchUp: () => (stale || taking ? takeStored() : Promise.resolve()),

  render() {
    if (state.tab !== 'ideas') leaveIdeas();
    // Another page: folded lists start folded again.
    if (rendered !== `${state.tab}:${state.detail ?? ''}`) {
      foldAll();
      foldCounters();
    }
    rendered = `${state.tab}:${state.detail ?? ''}`;
    voiceOnScreen(`${state.tab}:${state.detail ?? ''}`);
    const screen = screenOf(state);
    const scope = `${state.tab}:${state.detail ?? ''}`;
    for (const node of screen) node.dataset.key = `${scope}:${node.dataset.key}`;
    // The same screen as drawn before: what moves or comes is seen to.
    if (main.firstElementChild?.dataset.key.startsWith(`${scope}:`)) follow(main);
    patch(main, screen);
    keepAwake(!!shown(state)?.cook || !!shown(state)?.recipe || listening());
    document.getElementById('tabs').dataset.tab = state.tab; // where style.css puts the marker
    for (const tab of document.querySelectorAll('#tabs button')) {
      if (tab.dataset.tab === state.tab) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    showBarTitle(main);
  },

  // Every write goes through here so that a failure is always visible. The banner stays until it is closed: a later
  // write that works says nothing about the data that was not saved. Other tabs are told.
  write(promise) {
    writes += 1;
    return promise.then(
      () => {
        tabs.postMessage({ hidden: hidden() });
        return true;
      },
      (error) => { showError('Speichern fehlgeschlagen. Die letzte Änderung ist nicht gesichert.', error); return false; },
    );
  },

  /** One of the values of VALUES, replaced and stored. */
  put(name, value) {
    // The one place that writes the history of the goal.
    state[name] = name === 'profile' ? withGoalLog(value, new Date()) : value;
    // What ideas are needed, and whether Google may be asked.
    if (name === 'profile' || name === 'intro' || name === 'aiError') reconsider();
    return app.write(db.putValue(VALUES[name], state[name]));
  },

  saveMeal(meal, { restored = false } = {}) {
    const before = mealOf(meal.id);
    // Something is added to a day that was said to be incomplete: it is judged anew.
    const day = dayKey(meal.at);
    if (!restored && (!before || dayKey(before.at) !== day) && state.profile.days?.[day] === false) {
      app.put('profile', withAnswer(state.profile, day));
    }
    state.meals = before ? state.meals.map((m) => (m.id === meal.id ? meal : m)) : [...state.meals, meal];
    const stored = app.write(db.putRecord('meals', meal));
    const job = state.jobs[meal.id];
    // Nothing more to ask: filled in by hand, or changed by hand while waiting for a new estimate.
    if (job && (job.redo ? before && contents(before) !== contents(meal) : meal.state !== 'waiting')) setJobs(meal.id, null);
    mealChanged();
    app.render();
    return stored;
  },

  checkNow: () => checkAtOnce(),

  /** What the later check changed; their recordings are not needed any more. */
  saveChecked(meals) {
    if (!meals.length) return;
    const checked = new Map(meals.map((meal) => [meal.id, meal]));
    state.meals = state.meals.map((meal) => checked.get(meal.id) ?? meal);
    for (const meal of meals) {
      app.write(db.putRecord('meals', meal));
      if (!meal.photo) continue;
      app.write(db.updateRecord('photos', meal.photo, (record) => record && tidied(record, { meal }, Date.now())));
    }
    app.render();
  },

  /** Without a way back. */
  removeMeal(id) {
    state.meals = state.meals.filter((meal) => meal.id !== id);
    app.write(db.deleteRecord('meals', id));
    if (state.jobs[id]) setJobs(id, null);
    forgetGone();
    app.render();
  },

  /** With „Rückgängig“; the picture goes and comes back with it. */
  deleteMeal(id, said = 'Mahlzeit gelöscht') {
    const meal = mealOf(id);
    const job = state.jobs[id];
    const picture = meal.photo ? db.getRecord('photos', meal.photo).catch(() => null) : null;
    if (meal.photo) app.write(db.deleteRecord('photos', meal.photo));
    app.removeMeal(id);
    toast(said, {
      label: 'Rückgängig',
      run: async () => {
        app.saveMeal(meal, { restored: true });
        if (job) setJobs(id, job);
        const record = await picture;
        if (record) app.write(db.putRecord('photos', record));
        pump();
      },
    });
  },

  allDishes: () => withStarters(state.dishes, starters()),

  saveDish(dish) {
    // Steps written by hand: nothing more to ask.
    const key = stepsKey(dish.id);
    if (state.jobs[key] && !lacksSteps(dish)) setJobs(key, null);
    state.dishes = replaced(state.dishes, dish);
    app.write(db.putRecord('dishes', dish));
    reconsider();
    app.render();
  },

  /** New ideas; the oldest unused ones beyond the limit make room, but none that is in use right now. */
  addIdeas(found) {
    // All at once: a render between them would sort the suggestions before the last is there.
    for (const dish of found) {
      state.dishes = replaced(state.dishes, dish);
      app.write(db.putRecord('dishes', dish));
    }
    const keep = new Set([...opened, ...shownIds(), ...state.prepared.map((entry) => entry.dishId)]);
    for (const id of staleIdeas(state.dishes, state.profile.dishes, keep)) {
      state.dishes = without(state.dishes, id);
      app.write(db.deleteRecord('dishes', id));
      if (state.jobs[stepsKey(id)]) setJobs(stepsKey(id), null);
      if (state.profile.dishes[id]) app.put('profile', setUse(state.profile, id));
    }
    app.render();
  },

  /** With „Rückgängig“: the stored dish and what is known of its use. */
  deleteDish(id) {
    const stored = state.dishes.find((dish) => dish.id === id);
    const use = state.profile.dishes[id];
    if (state.jobs[stepsKey(id)]) setJobs(stepsKey(id), null);
    state.dishes = without(state.dishes, id);
    app.write(db.deleteRecord('dishes', id));
    app.put('profile', setUse(state.profile, id));
    app.render();
    toast('Gericht gelöscht', {
      label: 'Rückgängig',
      run: () => {
        app.put('profile', setUse(state.profile, id, use));
        if (stored) app.saveDish(stored);
        else app.render();
      },
    });
  },

  savePrepared(entry) {
    state.prepared = replaced(state.prepared, entry);
    // Nothing left is nothing on stock.
    if (!(entry.left > 0)) state.prepared = without(state.prepared, entry.id);
    app.write(entry.left > 0 ? db.putRecord('prepared', entry) : db.deleteRecord('prepared', entry.id));
    app.render();
  },

  removePrepared(id) {
    app.savePrepared({ id, left: 0 });
  },

  /** `input`: the text was corrected, and is estimated instead of the old one. */
  estimateAgain(id, input) {
    const meal = mealOf(id);
    if (!meal) return;
    const redo = meal.state !== 'waiting' && meal.items.length > 0;
    // „Nochmal versuchen“ asks with the corrected text again.
    const text = input ?? state.jobs[id]?.input;
    stopAsking(id);
    // Old values stay with their old text until the new ones are there. Without values there is nothing to keep.
    const typed = !redo && text !== undefined && {
      input: text, ...(!meal.named && meal.name === meal.input && { name: text || meal.name }),
      ...(meal.source === 'voice' && { typed: true }),
    };
    // A meal without values waits again; one with values keeps them until the new ones are there.
    // What was changed by hand stays so until new values are there (ui/estimate.js).
    setJobs(id, { tries: 0, at: 0, error: null, ...(redo && { redo }), ...(text !== undefined && { input: text }) });
    app.saveMeal({ ...meal, state: redo ? meal.state : 'waiting', ...typed });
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
    // With the key in use until now, while there is still one to take them off Google with.
    if (before.on && (!ai.on || ai.key !== before.key)) dropBackground(before.key);
    // Only the key that was tested counts as tested.
    app.put('ai', { ...ai, tested: ai.key === before.key && ai.tested === true });
    if (ai.key !== before.key) {
      allowAsking();
      app.put('background', { ...state.background, gone: [], tried: [] });
    }
    if (before.on && !ai.on) {
      cancelVoice();
      dropJob(app, 'fridge');
      dropEstimates();
      app.put('jobs', {});
      app.put('aiError', null);
      // What waited keeps its text and picture and is filled in by hand.
      for (const meal of state.meals.filter((m) => m.state === 'waiting')) app.saveMeal({ ...meal, state: 'estimated' });
    }
    app.render();
    if (!before.on && ai.on) pump();
  },

  // Replacing by a file is on purpose: copies of before are not wanted any more. `fromCopy`: they stay.
  async replaceAll({ meals, dishes, prepared, profile, weeks }, { fromCopy = false } = {}) {
    const wiped = fromCopy ? state.wiped : Date.now();
    // A file from before there were weeks says nothing about them: they stay.
    const done = await replace({ meals, dishes, prepared, photos: [] },
      { [VALUES.profile]: profile, [VALUES.jobs]: {}, [VALUES.snoozed]: null, [VALUES.corrections]: null, [VALUES.wiped]: wiped,
        ...(weeks && { [VALUES.weeks]: weeks }) },
      { meals, dishes, prepared, profile, jobs: {}, snoozed: null, corrections: [], wiped, ...(weeks && { weeks }) });
    if (done && !fromCopy) await db.dropCopies().catch(() => {});
    return done;
  },

  // Everything but the count of today's requests: Google keeps counting too.
  async deleteAll() {
    const gone = Object.entries(VALUES).filter(([name]) => name !== 'counter' && name !== 'background').map(([, key]) => [key, null]);
    state.background = { ...state.background, gone: [] }; // the key goes
    const { counter, background, ...empty } = fresh();
    // Remembered, so that a copy which could not be removed is never offered.
    const wiped = Date.now();
    const done = await replace({ meals: [], dishes: [], prepared: [], photos: [] },
      { ...Object.fromEntries(gone), [VALUES.wiped]: wiped }, { meals: [], dishes: [], prepared: [], ...empty, wiped });
    if (done) await db.dropCopies().catch(() => {});
    return done;
  },

  announce(text) {
    document.getElementById('live').textContent = text;
  },

  installUpdate() {
    if (!state.updateWaiting || state.installing || voicePending()) return;
    state.installing = true;
    app.render();
    state.updateWaiting.postMessage({ type: 'SKIP_WAITING' });
    // The worker may be gone, or another tab has switched to it already: then nothing tells us.
    setTimeout(reload, UPDATE_WAIT_MS);
  },
};

// The goal can change without anybody touching it: a year older, or a new version that keeps its history.
function followGoal() {
  if (withGoalLog(state.profile, new Date()) !== state.profile) app.put('profile', state.profile);
}

// „Heute“ is another day after midnight.
function followTheDay() {
  const next = new Date();
  next.setHours(24, 0, 1, 0);
  setTimeout(() => {
    app.catchUp().then(followGoal);
    app.render();
    followTheDay();
  }, next - Date.now());
}

const UPDATE_WAIT_MS = 8000;
// The daily copy waits until the start is over.
const COPY_AFTER_MS = 4000;
let copying;
const copyLater = () => {
  clearTimeout(copying);
  copying = setTimeout(keepCopy, COPY_AFTER_MS, app);
};
// The sister app shares the origin.
const DRAFTS = 'food-drafts';
let reloading = false;

// For a new version, losing nothing: a recording is finished first, then what is being stored, and what is typed
// but not sent is kept for the next start.
async function reload() {
  if (reloading) return;
  reloading = true;
  await picturesDone();
  await enteringDone();
  keepTexts(app);
  await db.settled();
  if (voicePending()) {
    reloading = false;
    setTimeout(reload, 1000);
    return;
  }
  try {
    sessionStorage.setItem(DRAFTS, JSON.stringify({ days: keptDrafts(), fridge: keptDraft() }));
  } catch {
    // No room, or no storage: the reload goes on.
  }
  location.reload();
}

function takeDrafts() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(DRAFTS));
    sessionStorage.removeItem(DRAFTS);
    if (!kept) return;
    restoreDrafts(kept.days);
    restoreDraft(kept.fridge);
  } catch {
    // Nothing that can be read.
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (state.installing) reload();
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
    // At each opening, and each time the app comes back: iOS may keep it in the background for days.
    const look = () => {
      found(registration.waiting);
      registration.update().catch(() => {});
    };
    look();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') look();
    });
    window.addEventListener('pageshow', (e) => { if (e.persisted) look(); });
  } catch (error) {
    console.warn('Service worker registration failed', error);
  }
}

async function start() {
  document.querySelector('#error button').onclick = hideError;
  window.addEventListener('unhandledrejection', (e) => showError('Unerwarteter Fehler.', e.reason));
  window.addEventListener('error', (e) => showError('Unerwarteter Fehler.', e.error));
  try {
    await Promise.all([load(), loadData()]);
  } catch (error) {
    showError('Die gespeicherten Daten konnten nicht geladen werden. Bitte die App neu öffnen.', error);
    await loadData();
    startEstimates(app); // what a restore drops must be there; nothing is asked without data
    if (await offerCopy(app, { unreadable: true })) location.reload();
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
  takeDrafts();
  await loadDrafts().catch((error) => showError('Die angefangene Eingabe konnte nicht geladen werden.', error));
  nav.start();
  window.addEventListener('popstate', (e) => nav.pop(e.state));
  startVoice(() => app.render());
  followGoal();
  app.render();
  await tidyPictures(app);
  showToday();
  startEstimates(app);
  startBackground(app);
  followTheDay();
  offerCopy(app);
  copyLater();
  document.addEventListener('visibilitychange', () => {
    if (hidden()) {
      keepTexts(app);
      whenQuiet();
    } else takeStored().then(resume).then(copyLater);
  });
  window.addEventListener('pagehide', () => keepTexts(app));
  db.requestPersistence();
  registerServiceWorker();
}

start();
