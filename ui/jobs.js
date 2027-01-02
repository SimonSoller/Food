// Runs the two background jobs, the later check of quick estimates and filling the stock of ideas: at most one of each,
// stored in state.background so that they survive closing the app. When what is asked is decided in jobs.js, which
// meals in check.js. Everything here is silent: nothing is said to the person but what the check found.
import { notEaten } from '../diet.js';
import { applyChecks, checkDue, fitting, imagesFor, QUIET_MS, RETRY_MS, snapshot } from '../check.js';
import { getRecord } from '../db.js';
import { namesForAi, newIdeas } from '../dishes.js';
import { check, drop, GeminiError, start } from '../gemini.js';
import { answered, drops, failed, gotId, ideasDue, looked, newJob, nextStep, reload, started, unsent } from '../jobs.js';
import { namedIn, ownNames } from '../mine.js';
import { resolveItem, sourcesOf } from '../nutrition.js';
import { slotOf, SLOTS } from '../portions.js';
import { pacificDay } from '../quota.js';
import { needIdeas } from '../suggest.js';
import { noteCheck } from '../tablereport.js';
import { checkTask, dishesTask, fryingOil, readChecks, readDishes } from '../tasks.js';
import { canAsk, proven, refuse } from './estimate.js';
import { context } from './fit.js';

/** @typedef {import('../types.js').App} App */
/** @typedef {'check' | 'ideas'} Kind */

const KINDS = ['check', 'ideas'];
const IDEAS_ASKED = 8;
const LONGEST_SLEEP = 3_600_000;
const PAUSE_MS = 60_000; // after what never left the phone, so that it is not tried again at once
const SETTLE_MS = 2000; // after a change, until the person is done with it
const KEEPALIVE_BYTES = 60_000; // browsers allow about 64 KB while the app is left
const FATAL = ['key', 'region'];
const OVERLOADED = ['overloaded', 'lost'];

/** @type {App} */
let app;
// A job that ends counts its epoch up: whatever was under way for it then leads nowhere.
const epoch = { check: 0, ideas: 0 };
const running = { check: false, ideas: false };
const paused = { check: 0, ideas: 0 };
const timers = {};
let quiet;
let settle;

const jobOf = (kind) => app.state.background[kind];
function set(fields) {
  const written = app.put('background', { ...app.state.background, ...fields });
  // A meal says whether it is being checked.
  if ('check' in fields) app.render();
  return written;
}
const mayRun = () => canAsk(app.state) && !app.state.aiError;
const store = (kind, { job, counter }) => Promise.all([app.put('counter', counter), set({ [kind]: job })]);

// Ends a job, for whatever reason, and takes it off Google. Failing that is ignored.
function end(kind, key = app.state.ai.key) {
  const job = jobOf(kind);
  if (!job) return;
  epoch[kind] += 1;
  running[kind] = false;
  clearTimeout(timers[kind]);
  set({ [kind]: null });
  for (const entry of drops(job)) drop(key, entry.id, entry.running).catch(() => {});
}

/** Before data is replaced or deleted, the AI is switched off or the key changed (`key`: the one in use until now). */
export function dropBackground(key) {
  if (!app) return;
  clearTimeout(settle);
  clearTimeout(quiet);
  for (const kind of KINDS) end(kind, key);
}

/** After a meal was removed: a check without any of its meals left has nothing to bring. */
export function forgetGone() {
  const job = app && jobOf('check');
  if (job && !job.snapshot.some(({ id }) => app.state.meals.some((meal) => meal.id === id))) {
    end('check');
    whenSettled();
  }
}

/* What is asked ---------------------------------------------------------------------------------------------- */

const bytes = (task) => new TextEncoder().encode(JSON.stringify([task.prompt, task.schema])).length;

// The meals of the job that are still what they were, with their pictures.
async function checkRequest(job) {
  const { meals, jobs } = app.state;
  const same = job.snapshot.map((was, i) => ({ ref: i + 1, was, meal: meals.find((meal) => meal.id === was.id) }))
    .filter(({ was, meal }) => meal && meal.state === 'estimated' && !meal.byHand && !jobs[meal.id]
      && snapshot([meal])[0].print === was.print);
  let asked = fitting((await Promise.all(same.map(async ({ ref, was, meal: { name, input, items, photo } }) => ({
    ref, was, name, input, items, images: photo ? imagesFor(await getRecord('photos', photo), Date.now()) : [],
  })))).filter((meal) => meal.items.length || meal.images.length));
  if (!asked.length) return null;
  // Before the first request the job keeps only what is sent, so that the rest is checked another time. Later requests
  // of the same job use the same numbers.
  const first = !job.requests.length;
  if (first) asked = asked.map((meal, i) => ({ ...meal, ref: i + 1 }));
  asked = asked.map((meal) => ({ ...meal, products: namedIn(app.state.profile.foods, meal.input).map(({ said }) => said) }));
  let task = checkTask(asked);
  // What gains least waits for the next check if they do not fit.
  while (document.visibilityState === 'hidden' && !task.images.length && asked.length > 1
    && bytes(task) > KEEPALIVE_BYTES) {
    asked.pop();
    task = checkTask(asked);
  }
  return { task, ...(first && { snapshot: asked.map(({ was, images }) => (images.length ? { ...was, seen: true } : was)) }) };
}

function ideasRequest() {
  const { profile } = app.state;
  const avoid = notEaten(profile);
  // For any day to come: the share of the whole goal, not what is left of today.
  const { pantry, slotKcal, restProtein } = context(app, { slot: 'dinner', prep: true });
  return dishesTask({
    kind: 'background', count: IDEAS_ASKED, pantry, avoid, likes: profile.likes,
    ...namesForAi(app.allDishes(), profile.dishes, avoid), kcal: slotKcal, protein: restProtein,
  });
}

// What was sent lately, with these added: checkDue() leaves it alone for a while.
function triedWith(entries, now) {
  const kept = (app.state.background.tried ?? []).filter(({ at }) => now - at < RETRY_MS);
  return [...kept, ...entries.map((was) => ({ ...was, at: now }))];
}

/* Asking and looking ----------------------------------------------------------------------------------------- */

// Google refused the key or the country: nothing more is asked, and the settings say why.
function refused(kind, key, error) {
  refuse(key, error);
  end(kind);
}

// The settings say which models Google does not have any more, until a request to one works again.
function offered(model, there) {
  const gone = app.state.background.gone ?? [];
  if (gone.includes(model) === !there) return;
  set({ gone: there ? gone.filter((name) => name !== model) : [...gone, model] });
}

// Ended here, or ended or replaced by another tab.
const over = (kind, mine, at) => epoch[kind] !== mine || jobOf(kind)?.at !== at;

async function ask(kind, model, mine) {
  const { at } = jobOf(kind);
  const built = kind === 'check' ? await checkRequest(jobOf(kind)) : { task: ideasRequest() };
  if (over(kind, mine, at)) return;
  if (!built) {
    // Nothing of it can be sent: not to be taken up again right away.
    if (kind === 'check') set({ tried: triedWith(jobOf(kind).snapshot, Date.now()) });
    end(kind);
    return;
  }
  const { task } = built;
  if (built.snapshot) set({ [kind]: { ...jobOf(kind), snapshot: built.snapshot } });
  const now = Date.now();
  const before = app.state.background;
  const next = started(jobOf(kind), app.state.counter, model, now);
  // When the job's first request goes out.
  const note = !before[kind].requests.length
    && (kind === 'check' ? {
      checks: [...before.checks.filter((at) => pacificDay(at) === pacificDay(now)), now],
      tried: triedWith(next.job.snapshot, now),
    } : { lastIdeas: now });
  const stored = await Promise.all([app.put('counter', next.counter), set({ [kind]: next.job, ...note })]);
  const notSent = () => {
    const back = unsent(next.job, app.state.counter, model, now);
    app.put('counter', back.counter);
    if (over(kind, mine, at)) return;
    paused[kind] = Date.now() + PAUSE_MS;
    const { checks, tried, lastIdeas } = before;
    set({ [kind]: back.job, ...(note && { checks, tried, lastIdeas }) });
  };
  // Without the count on record nothing is sent.
  if (stored.includes(false) || over(kind, mine, at)) {
    notSent();
    return;
  }

  const { key } = app.state.ai;
  let result;
  try {
    result = await start(key, { model, ...task },
      { keepalive: document.visibilityState === 'hidden' && !task.images.length });
  } catch (error) {
    if (!(error instanceof GeminiError)) throw error;
    await app.catchUp();
    if (!error.requests) notSent();
    if (over(kind, mine, at)) return;
    if (error.kind === 'model' && app.state.ai.key === key) offered(model, false);
    if (FATAL.includes(error.kind)) refused(kind, key, error);
    else if (error.requests) await store(kind, failed(jobOf(kind), app.state.counter, model, error.kind, Date.now()));
    return;
  }
  await app.catchUp();
  if (result.id) proven(key);
  if (over(kind, mine, at)) {
    // The job is gone meanwhile: what was just started is not wanted.
    if (result.id) drop(key, result.id, true).catch(() => {});
    return;
  }
  if (result.id) {
    offered(model, true);
    await set({ [kind]: gotId(jobOf(kind), model, result.id, Date.now()) });
  }
  else await store(kind, failed(jobOf(kind), app.state.counter, model, result.failure.kind, Date.now()));
}

// The meals as they are now take the answer over; what was changed meanwhile stays.
function takeChecks(job, checks) {
  const { meals, jobs } = app.state;
  const sources = sourcesOf(app.state);
  // Own products, as after a quick estimate.
  const named = checks.map((check) => {
    const { input, items: had = [] } = meals.find((meal) => meal.id === job.snapshot[check.ref - 1]?.id) ?? {};
    const items = fryingOil(check.items, input, { had });
    return { ...check, items: items.map(ownNames(app.state.profile.foods, input, app.state.foods)) };
  });
  const { updates } = applyChecks(meals, job.snapshot, named, (raw) => resolveItem(raw, sources), sources);
  // A new estimate that was asked for wins.
  const taken = updates.filter((meal) => !jobs[meal.id]);
  app.saveChecked(taken);
  const log = taken.filter((meal) => meal.review).reduce(noteCheck, app.state.corrections);
  if (log !== app.state.corrections) app.put('corrections', log);
}

function takeIdeas(answer) {
  const found = newIdeas(answer, {
    dishes: app.allDishes(),
    terms: notEaten(app.state.profile),
    sources: sourcesOf(app.state),
    now: Date.now(),
  });
  if (found.length) app.addIdeas(found);
}

async function look(kind, models, mine) {
  for (const model of models) {
    const job = jobOf(kind);
    const request = job.requests.find((r) => r.model === model && r.result === null);
    if (!request?.id) continue;
    const { key } = app.state.ai;
    let result;
    try {
      result = await check(key, request.id);
    } catch (error) {
      if (!(error instanceof GeminiError)) throw error;
      await app.catchUp();
      if (over(kind, mine, job.at)) return;
      if (FATAL.includes(error.kind)) {
        refused(kind, key, error);
        return;
      }
      // Without a network nothing is known: that is no failure of the request.
      result = error.kind === 'offline' ? { waiting: true } : { failure: { kind: 'busy' } };
    }
    await app.catchUp();
    if (result.value) proven(key);
    if (over(kind, mine, job.at)) return;
    const now = Date.now();
    const value = result.value && (kind === 'check'
      ? readChecks(result.value, job.snapshot.map((_, i) => i + 1)) : readDishes(result.value));
    if (result.waiting) await set({ [kind]: looked(jobOf(kind), [model], now) });
    else if (!value) {
      await store(kind, failed(jobOf(kind), app.state.counter, model, result.failure?.kind ?? 'busy', now));
    } else {
      // Taken over before the job goes: asked again after a crash, it changes nothing twice.
      if (kind === 'check') {
        takeChecks(job, value);
        if (app.state.background.overload) set({ overload: null });
      } else takeIdeas(value);
      await set({ [kind]: answered(jobOf(kind), model, now) });
      end(kind);
      return;
    }
    if (over(kind, mine, job.at)) return;
  }
}

const sleep = (kind, ms) => {
  timers[kind] = setTimeout(() => pump(kind), Math.min(Math.max(ms, 0) + 50, LONGEST_SLEEP));
};

// Only the tab that is looked at asks: two would send the same job. `leaving`: what goes out as the app is left.
const visible = () => document.visibilityState !== 'hidden';

/** Does what is due for the job of this kind. @param {Kind} kind */
async function pump(kind, leaving = false) {
  if (running[kind] || (!leaving && !visible())) return;
  clearTimeout(timers[kind]);
  const mine = epoch[kind];
  const had = !!jobOf(kind);
  running[kind] = true;
  try {
    await app.catchUp();
    while (epoch[kind] === mine && (leaving || visible()) && mayRun() && jobOf(kind)) {
      const now = Date.now();
      if (now < paused[kind]) {
        sleep(kind, paused[kind] - now);
        break;
      }
      const step = nextStep(jobOf(kind), app.state.counter, now, { online: navigator.onLine });
      if (step.do === 'giveUp') {
        // An overloaded Google must not use up the day: the next check waits, and asks once only.
        if (kind === 'check' && step.why === 'failed'
          && jobOf(kind).requests.some((r) => OVERLOADED.includes(r.result))) set({ overload: now });
        end(kind);
      }
      else if (step.do === 'ask') await ask(kind, step.model, mine);
      else if (step.do === 'look') await look(kind, step.models, mine);
      else {
        if (step.until !== null) sleep(kind, step.until - now);
        break;
      }
    }
  } catch (error) {
    console.warn('Background job failed', error);
  } finally {
    if (epoch[kind] === mine) running[kind] = false;
  }
  // The next check follows by the same rule.
  if (kind === 'check' && had && !jobOf(kind)) whenSettled();
}

const pumpAll = () => KINDS.forEach(pump);

/* When a job begins ------------------------------------------------------------------------------------------ */

function considerCheck({ opened = false, leaving = false }) {
  const { meals, jobs, background } = app.state;
  const now = Date.now();
  const due = checkDue({
    meals: meals.filter((meal) => !jobs[meal.id]), now, checks: background.checks, tried: background.tried,
    job: background.check, counter: app.state.counter, lastChange: background.lastChange,
    overload: background.overload, opened, leaving,
  });
  if (!due) return;
  const once = !!background.overload && pacificDay(background.overload) === pacificDay(now);
  set({ check: newJob('check', now, snapshot(due), once) });
  pump('check', leaving);
}

function considerIdeas() {
  const { background, counter, intro } = app.state;
  // Not before the profile start: what is not eaten is asked there.
  if (intro !== 'done' || background.ideas) return;
  const now = Date.now();
  const state = { lastIdeas: background.lastIdeas, counter, now, job: background.ideas };
  if (!ideasDue({ ...state, needed: true })) return;
  const dishes = app.allDishes();
  const coming = SLOTS.slice(SLOTS.indexOf(slotOf(new Date(now))));
  const needed = coming.some((slot) => needIdeas(dishes, context(app, { slot, prep: false })));
  if (!ideasDue({ ...state, needed })) return;
  set({ ideas: newJob('ideas', now) });
  pump('ideas');
}

function consider(opened) {
  if (!mayRun() || !navigator.onLine) return;
  considerCheck({ opened });
  considerIdeas();
}

// `opened`: see checkDue().
function wake(opened = false) {
  if (app.behind()) {
    app.catchUp().then(() => wake(opened));
    return;
  }
  if (visible()) consider(opened);
  pumpAll();
}

// Looks again once nothing has changed for a while.
function whenSettled() {
  clearTimeout(quiet);
  const left = (app.state.background.lastChange ?? 0) + QUIET_MS - Date.now();
  quiet = setTimeout(wake, Math.max(left, 0) + 50);
}

/**
 * A quick estimate has arrived and is stored: its check does not wait. If the app was left meanwhile, what has no
 * picture still gets out.
 */
export function checkAtOnce() {
  if (!app || !mayRun() || !navigator.onLine || app.behind()) return;
  considerCheck(visible() ? { opened: true } : { leaving: true });
}

/** The app is looked at again, with what is stored taken over. */
export function resumeBackground() {
  if (!app) return;
  for (const kind of KINDS) paused[kind] = 0;
  wake(true);
}

/** After a change of the profile, the dishes or what Google allows. */
export function reconsider() {
  if (!app) return;
  clearTimeout(settle);
  settle = setTimeout(wake, SETTLE_MS);
}

/** After a meal was added or changed: the check waits until nothing does, but see checkAtOnce(). */
export function mealChanged() {
  if (!app) return;
  set({ lastChange: Date.now() });
  reconsider();
  whenSettled();
}

/** Once, after loading: what was stored goes on. */
export function startBackground(given) {
  app = given;
  const now = Date.now();
  for (const kind of KINDS) {
    if (jobOf(kind)) set({ [kind]: reload(jobOf(kind), now) });
  }
  window.addEventListener('online', resumeBackground);
  document.addEventListener('visibilitychange', () => {
    // Left: what has no picture still gets out.
    if (!visible() && mayRun() && navigator.onLine) considerCheck({ leaving: true });
  });
  wake(true);
}
