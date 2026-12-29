// Runs the quick estimates: one request at a time, counted before it is sent. A meal that waits is stored first and
// asked about afterwards; what is remembered about asking is in state.jobs, stored too, so that nothing is asked
// twice after the app was closed. The decisions are in estimate.js.
import { getRecord } from '../db.js';
import { accepts, failed, nextUp, phaseOf, sending, wakeAt } from '../estimate.js';
import { generate, GeminiError } from '../gemini.js';
import { ownValues, resolveItem, sums } from '../nutrition.js';
import { allowed, count, current, exhaust, MODELS, nextReset, uncount } from '../quota.js';
import { mealTask, readMeal } from '../tasks.js';
import { showError, toast } from './dom.js';
import { whole } from './number.js';

/** @typedef {import('../types.js').App} App */

const KIND = 'flashLite';
const LONGEST_SLEEP = 3_600_000;

/** @type {App} */
let app;
let running = null; // { id, controller }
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

/** Asks about the next meal that is due, if anything may be asked now; else wakes up when something is. */
export function pump() {
  clearTimeout(timer);
  const { state } = app;
  if (running || !canAsk(state) || state.aiError || !navigator.onLine) return;
  const now = Date.now();
  if (quotaUsed(state, now)) {
    if (wakeAt(state.meals, state.jobs) !== null) sleep(nextReset(now) - now);
    return;
  }
  const meal = nextUp(state.meals, state.jobs, now);
  if (!meal) {
    const next = wakeAt(state.meals, state.jobs);
    if (next !== null) sleep(next - now);
    return;
  }
  const own = { id: meal.id, controller: new AbortController() };
  running = own;
  ask(meal, own)
    .catch((error) => showError('Das Schätzen ist gescheitert.', error))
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

  const { key } = app.state.ai;
  const now = Date.now();
  const counter = count(app.state.counter, KIND, now);
  const stored = await Promise.all([
    app.put('counter', counter),
    setJob(sent.id, sending(app.state.jobs[sent.id], now)),
  ]);
  app.render();
  const giveBack = () => app.put('counter', uncount(app.state.counter, KIND, counter.day));
  // Without the count on record nothing is sent.
  if (stored.includes(false) || running !== own) {
    giveBack();
    return;
  }

  let result;
  try {
    result = await generate(key, { model: MODELS.flashLite, ...mealTask({ text: sent.input, images }) },
      { signal: own.controller.signal });
  } catch (error) {
    if (!(error instanceof GeminiError)) throw error;
    if (!error.requests) giveBack();
    for (let i = 1; i < error.requests; i += 1) app.put('counter', count(app.state.counter, KIND, Date.now()));
    if (running !== own || error.kind === 'aborted') return;
    const job = app.state.jobs[sent.id];
    if (!job) return;
    if (error.kind === 'offline') {
      setJob(sent.id, failed(job, 'offline'));
      return;
    }
    setJob(sent.id, failed(job, 'fatal'));
    // A key that was changed meanwhile has not been refused.
    if (app.state.ai.key === key) app.put('aiError', { kind: error.kind, message: error.message });
    return;
  }
  for (let i = 1; i < result.requests; i += 1) app.put('counter', count(app.state.counter, KIND, Date.now()));
  if (result.failure?.kind === 'quota') app.put('counter', exhaust(app.state.counter, KIND, Date.now()));
  if (running !== own) return;
  apply(sent, result);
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
