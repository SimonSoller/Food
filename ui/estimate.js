// Runs the quick requests, for estimates of meals and for the steps of a dish: one at a time, counted before it is
// sent. What waits is stored first and asked about afterwards; what is remembered about asking is in state.jobs,
// stored too, so that nothing is asked twice after the app was closed. The decisions are in estimate.js.
import { getRecord } from '../db.js';
import { editDish } from '../dishes.js';
import { accepts, acceptsSteps, failed, nextSteps, nextUp, phaseOf, sending, stepsKey, wakeAt } from '../estimate.js';
import { generate, GeminiError } from '../gemini.js';
import { ownValues, resolveItem, sums } from '../nutrition.js';
import { allowed, count, current, exhaust, MODELS, nextReset, uncount } from '../quota.js';
import { mealTask, readMeal, readSteps, stepsTask } from '../tasks.js';
import { showError, toast } from './dom.js';
import { whole } from './number.js';

/** @typedef {import('../types.js').App} App */

const KIND = 'flashLite';
const LONGEST_SLEEP = 3_600_000;

/** @type {App} */
let app;
let running = null; // { id, controller }; `id` is the key of the job
let timer;

export const canAsk = ({ ai }) => ai.on && ai.key !== '';
/** Why nothing is asked any more until the reset, or null. */
export const quotaUsed = (state, now = Date.now()) => !allowed(state.counter, KIND, now);
/** „9 Uhr“: when Google's day starts again, in local time. */
export function resetTime(now = Date.now()) {
  const at = new Date(nextReset(now));
  return `${at.getHours()}${at.getMinutes() ? `:${String(at.getMinutes()).padStart(2, '0')}` : ''} Uhr`;
}

/** See phaseOf() in estimate.js. */
export const statusOf = ({ state }, meal) => phaseOf(meal, state.jobs[meal.id], {
  canAsk: canAsk(state),
  online: navigator.onLine,
  free: !quotaUsed(state),
  blocked: !!state.aiError,
  running: running?.id === meal.id,
});

// Jobs with this error need not wait any more.
function dueAtOnce(error) {
  app.put('jobs', Object.fromEntries(Object.entries(app.state.jobs)
    .map(([id, job]) => [id, job.error === error ? { ...job, at: 0 } : job])));
}

/** Google may be asked again: the key was changed or has passed its test. */
export function allowAsking() {
  app.put('aiError', null);
  dueAtOnce('fatal');
}

/** Takes back what is under way. The answer, should it still come, goes nowhere. */
export function dropEstimates() {
  running?.controller.abort();
  running = null;
  clearTimeout(timer);
}

/** See phaseOf() in estimate.js: what became of asking for the steps of this dish, or null if nobody asked. */
export function stepsStatus(app, dish) {
  const key = stepsKey(dish.id);
  if (!app.state.jobs[key]) return null;
  return statusOf(app, { id: key, state: 'waiting', items: dish.items });
}

/** Asks for steps, as soon as nothing else is being asked. Also „Nochmal versuchen“. */
export function askSteps(dishId) {
  setJob(stepsKey(dishId), { tries: 0, at: 0, error: null });
  app.put('aiError', null);
  app.render();
  pump();
}

/** Asks what is due next, if anything may be asked now; else wakes up when something is. */
export function pump() {
  clearTimeout(timer);
  const { state } = app;
  if (running || !canAsk(state) || state.aiError || !navigator.onLine) return;
  const now = Date.now();
  const dishes = app.allDishes();
  const next = () => wakeAt(state.meals, state.jobs, dishes);
  if (quotaUsed(state, now)) {
    if (next() !== null) sleep(nextReset(now) - now);
    return;
  }
  // Steps first: somebody is standing in the kitchen.
  const dish = nextSteps(dishes, state.jobs, now);
  const meal = !dish && nextUp(state.meals, state.jobs, now);
  if (!dish && !meal) {
    const at = next();
    if (at !== null) sleep(at - now);
    return;
  }
  const own = { id: dish ? stepsKey(dish.id) : meal.id, controller: new AbortController() };
  running = own;
  (dish ? askForSteps(dish, own) : ask(meal, own))
    .catch((error) => showError('Die Anfrage ist gescheitert.', error))
    .finally(() => {
      if (running !== own) return;
      running = null;
      app.render();
      pump();
    });
}

function sleep(ms) {
  timer = setTimeout(() => {
    app.render();
    pump();
  }, Math.min(Math.max(ms, 0) + 50, LONGEST_SLEEP));
}

const setJob = (id, job) => {
  const jobs = { ...app.state.jobs };
  if (job) jobs[id] = job;
  else delete jobs[id];
  return app.put('jobs', jobs);
};

/**
 * One counted request for `task`, on behalf of the job of `own`. Resolves with what came back, { value } or
 * { failure }, or with null if nothing is to be done with it: not sent, refused, offline or dropped. The failure is
 * then already noted in the job.
 */
async function request(task, own) {
  const { key } = app.state.ai;
  const now = Date.now();
  const counter = count(app.state.counter, KIND, now);
  const stored = await Promise.all([
    app.put('counter', counter),
    setJob(own.id, sending(app.state.jobs[own.id], now)),
  ]);
  app.render();
  const giveBack = () => app.put('counter', uncount(app.state.counter, KIND, counter.day));
  // Without the count on record nothing is sent.
  if (stored.includes(false) || running !== own) {
    giveBack();
    return null;
  }

  let result;
  try {
    result = await generate(key, { model: MODELS.flashLite, ...task }, { signal: own.controller.signal });
  } catch (error) {
    if (!(error instanceof GeminiError)) throw error;
    if (!error.requests) giveBack();
    for (let i = 1; i < error.requests; i += 1) app.put('counter', count(app.state.counter, KIND, Date.now()));
    if (running !== own || error.kind === 'aborted') return null;
    const job = app.state.jobs[own.id];
    if (!job) return null;
    if (error.kind === 'offline') {
      setJob(own.id, failed(job, 'offline'));
      return null;
    }
    setJob(own.id, failed(job, 'fatal'));
    // A key that was changed meanwhile has not been refused.
    if (app.state.ai.key === key) app.put('aiError', { kind: error.kind, message: error.message });
    return null;
  }
  for (let i = 1; i < result.requests; i += 1) app.put('counter', count(app.state.counter, KIND, Date.now()));
  if (result.failure?.kind === 'quota') app.put('counter', exhaust(app.state.counter, KIND, Date.now()));
  return running === own ? result : null;
}

async function ask(sent, own) {
  const images = sent.photo ? (await getRecord('photos', sent.photo))?.images ?? [] : [];
  if (running !== own) return;
  const meal = app.state.meals.find((m) => m.id === sent.id);
  if (meal !== sent) return; // changed meanwhile: look again
  // A picture that is gone leaves nothing to ask about.
  if (!images.length && !sent.input.trim()) {
    setJob(sent.id, null);
    app.saveMeal({ ...sent, state: 'estimated' });
    return;
  }
  const result = await request(mealTask({ text: sent.input, images }), own);
  if (result) apply(sent, result);
}

async function askForSteps(sent, own) {
  const result = await request(stepsTask(sent), own);
  if (!result) return;
  const dish = app.allDishes().find((d) => d.id === sent.id);
  const job = app.state.jobs[own.id];
  // Deleted, dropped or changed meanwhile: the answer is not wanted.
  if (!acceptsSteps(dish, sent, job)) {
    if (job) setJob(own.id, null);
    return;
  }
  const steps = result.value && readSteps(result.value);
  if (!steps?.length) {
    setJob(own.id, failed(job, result.failure?.kind ?? 'busy'));
    return;
  }
  setJob(own.id, null);
  app.saveDish(editDish(dish, { steps }));
  app.announce(`Schritte für ${dish.name || 'das Gericht'} sind da.`);
}

function apply(sent, { value, failure }) {
  const meal = app.state.meals.find((m) => m.id === sent.id);
  const job = app.state.jobs[sent.id];
  // Deleted, dropped or changed meanwhile: the answer is not wanted.
  if (!accepts(meal, sent, job)) {
    if (meal && job) setJob(sent.id, null);
    return;
  }
  const answer = value && readMeal(value);
  if (!answer) {
    setJob(sent.id, failed(job, failure?.kind ?? 'busy'));
    return;
  }
  setJob(sent.id, null);
  if (!answer.items.length) {
    toast('Darin habe ich kein Essen erkannt.');
    if (!job.redo) app.saveMeal({ ...meal, state: 'estimated' });
    return;
  }
  const sources = { foods: app.state.foods, own: ownValues(app.state.meals) };
  const items = answer.items.map((item) => resolveItem(item, sources));
  // A name given by hand stays.
  const renamed = meal.name !== sent.name || sent.byHand;
  const { exact, review, ...rest } = meal;
  const name = renamed ? meal.name : answer.name;
  app.saveMeal({ ...rest, name, items, assumption: answer.assumption, state: 'estimated', byHand: renamed });
  app.announce(`${name}: ${whole(sums(items, meal.portion).kcal)} kcal`);
}

/** Once, after loading. */
export function startEstimates(given) {
  app = given;
  const wake = () => {
    app.render();
    pump();
  };
  window.addEventListener('online', () => {
    dueAtOnce('offline'); // what never left the phone need not wait a minute
    wake();
  });
  window.addEventListener('offline', () => app.render());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
  });
  app.put('counter', current(app.state.counter, Date.now()));
  pump();
}
