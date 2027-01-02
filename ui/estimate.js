// Runs the quick requests, for estimates of meals, the steps of a dish, the pictures of the fridge and new ideas:
// one at a time, counted before it is sent. What waits is stored first and asked about afterwards; what is remembered about asking is in state.jobs,
// stored too, so that nothing is asked twice after the app was closed. The decisions are in estimate.js.
import { deleteRecord, getRecord, updateRecord } from '../db.js';
import { notEaten } from '../diet.js';
import { editDish, foreignTerms, namesForAi, newIdeas, stepsAllowed } from '../dishes.js';
import { accepts, acceptsSteps, failed, nextList, nextSteps, nextUp, phaseOf, sending, stepsKey, wakeAt } from '../estimate.js';
import { addItems, fridgeDay, fridgeItems, photographed } from '../fridge.js';
import { generate, GeminiError, race } from '../gemini.js';
import { withUsual } from '../habits.js';
import { namedIn, ownNames } from '../mine.js';
import { resolveItem, sourcesOf, sums } from '../nutrition.js';
import {
  ALONE_TIMEOUT_MS, allowed, count, current, exhaust, HEDGE_MS, inputOf, MODELS, nextReset, quickModels, uncount,
} from '../quota.js';
import {
  dishesTask, fridgeTask, fryingOil, joinSaid, labelTask, mealTask, readDishes, readFridge, readLabel, readMeal, readSteps,
  stepsTask,
} from '../tasks.js';
import { showError, toast } from './dom.js';
import { context } from './fit.js';
import { whole } from './number.js';
import { toSend } from './photos.js';

/** @typedef {import('../types.js').App} App */

const LONGEST_SLEEP = 3_600_000;
const IDEAS_ASKED = 3;

/** @type {App} */
let app;
let running = null; // { id, controller }; `id` is the key of the job
// The table of values somebody has photographed: { images, done }. Kept here only, never stored.
let label = null;
let timer;

export const canAsk = ({ ai }) => ai.on && ai.key !== '';
/** Whether no model is left for quick requests until the reset. */
export const quotaUsed = (state, now = Date.now()) => !quickModels(state.counter, now).length;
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

/** Google has taken this key: the settings fold its part away. Written once. */
export function proven(key) {
  const { ai } = app.state;
  if (ai.key !== key || ai.tested) return;
  app.put('ai', { ...ai, tested: true });
  app.render();
}

/** Google refused the key, the country or the model: nothing more is asked, and the settings say why. */
export function refuse(key, { kind, message }) {
  const { ai } = app.state;
  // A key that was changed meanwhile has not been refused.
  if (ai.key !== key) return;
  app.put('aiError', { kind, message });
  if (ai.tested && kind !== 'model') app.put('ai', { ...ai, tested: false });
}

/** Google may be asked again: the key was changed or has passed its test. */
export function allowAsking() {
  app.put('aiError', null);
  dueAtOnce('fatal');
}

/** The request for this meal is not wanted any more: its text is another now. */
export function stopAsking(id) {
  if (running?.id !== id) return;
  running.controller.abort();
  running = null;
}

/** Takes back what is under way. The answer, should it still come, goes nowhere. */
export function dropEstimates() {
  running?.controller.abort();
  running = null;
  label = null;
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

/** The same for reading the fridge ('fridge') and for new ideas ('ideas'). */
export const jobStatus = (app, key) => (app.state.jobs[key] ? statusOf(app, { id: key, state: 'waiting', items: [] }) : null);

function queue(key, fields) {
  setJob(key, { ...fields, tries: 0, at: 0, error: null });
  app.put('aiError', null);
  app.render();
  pump();
}

/** Has the pictures and the recording stored under `photo` read; `removed`: what was taken out of the list and stays out. */
export const askFridge = (photo, removed = []) => queue('fridge', { photo, removed });

/** New dishes for this slot, also „Nochmal versuchen“. @param {import('./fit.js').Mode} mode */
export const askIdeas = ({ slot, prep }) => queue('ideas', { slot, prep });

/** Has a photographed table of values read; `done(found)` gets what readLabel() made of it. */
export function askLabel(images, done) {
  label = { images, done };
  queue('label', {});
}

/** The form is closed: nothing of it is wanted any more. */
export function dropLabel(app) {
  label = null;
  dropJob(app, 'label');
}

/** „Nochmal versuchen“. */
export function retryJob(key) {
  const job = app.state.jobs[key];
  if (job) queue(key, job);
}

const forget = (app, job) => job?.photo && app.write(deleteRecord('photos', job.photo));

/** Gives up a request and whatever was kept for it. A late answer goes nowhere. */
export function dropJob(app, key) {
  const job = app.state.jobs[key];
  if (!job) return;
  if (running?.id === key) {
    running.controller.abort();
    running = null;
  }
  forget(app, job);
  setJob(key, null);
  pump();
}

/** Asks what is due next, if anything may be asked now; else wakes up when something is. */
export function pump() {
  clearTimeout(timer);
  const { state } = app;
  // Only the tab that is looked at asks, with what is stored now: no job is sent by two.
  if (document.visibilityState === 'hidden') return;
  if (app.behind()) {
    app.catchUp().then(pump);
    return;
  }
  if (running || !canAsk(state) || state.aiError || !navigator.onLine) return;
  const now = Date.now();
  const dishes = app.allDishes();
  // A table of values is read by the tab that holds its picture.
  const jobs = label ? state.jobs : { ...state.jobs, label: undefined };
  const next = () => wakeAt(state.meals, jobs, dishes);
  if (quotaUsed(state, now)) {
    if (next() !== null) sleep(nextReset(now) - now);
    return;
  }
  // Steps first: somebody is standing in the kitchen.
  const dish = nextSteps(dishes, jobs, now);
  const list = !dish && nextList(jobs, now);
  const meal = !dish && !list && nextUp(state.meals, jobs, now);
  if (!dish && !list && !meal) {
    const at = next();
    if (at !== null) sleep(at - now);
    return;
  }
  const own = { id: dish ? stepsKey(dish.id) : list || meal.id, controller: new AbortController() };
  running = own;
  const work = () => {
    if (dish) return askForSteps(dish, own);
    if (list) return { label: askForLabel, fridge: askForFound, ideas: askForIdeas }[list](own);
    return ask(meal, own);
  };
  work()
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
 * The counted requests for `task`, on behalf of the job of `own`: more than one if a model is slow or fails
 * (quickModels()). Resolves with what came back, { value } or { failure }, or with null if nothing is to be done with
 * it: not sent, refused, offline or dropped. The failure is then already noted in the job.
 */
async function request(task, own) {
  const { key } = app.state.ai;
  const models = quickModels(app.state.counter, Date.now());
  const timeout = models.join() === 'hydrogen' ? ALONE_TIMEOUT_MS : undefined;
  const gone = new Set(); // models Google does not offer: not asked a second time
  const { winner, ended } = await race(
    models,
    {
      after: HEDGE_MS[inputOf(task)],
      signal: own.controller.signal,
      // Without a network or with a refused key the next one brings nothing either.
      instead: ({ error }) => !error || error.kind === 'model',
    },
    async (kind, signal, index) => {
      if (gone.has(kind)) return null;
      const outcome = await send(kind, task, own, key, { signal, timeout }, index === 0);
      if (outcome?.error?.kind === 'model') gone.add(kind);
      return outcome;
    },
  );
  await app.catchUp();
  if (running !== own) return null;
  if (winner) {
    proven(key);
    return winner;
  }

  const job = app.state.jobs[own.id];
  if (!job || !ended.length) return null;
  const errors = ended.filter(([, { error }]) => error && error.kind !== 'aborted');
  // A model that Google does not offer any more stops everything only if it is Flash-Lite.
  const fatal = errors.find(([kind, { error }]) => error.kind === 'key' || error.kind === 'region'
    || (error.kind === 'model' && kind === 'flashLite'))?.[1].error;
  if (fatal) {
    setJob(own.id, failed(job, 'fatal'));
    refuse(key, fatal);
    return null;
  }
  if (errors.some(([, { error }]) => error.kind === 'offline')) {
    setJob(own.id, failed(job, 'offline'));
    return null;
  }
  // „Used up“ only where no model said anything else.
  const failures = ended.map(([, outcome]) => outcome.failure ?? (outcome.error?.kind === 'model' && { kind: 'busy' }))
    .filter(Boolean);
  const failure = failures.find(({ kind }) => kind !== 'quota') ?? failures[0];
  return failure ? { failure } : null;
}

// One request to one model, see race(). The first of a job notes the try.
async function send(kind, task, own, key, { signal, timeout }, first) {
  if (!first) {
    // Only the tab that is looked at asks.
    if (document.visibilityState === 'hidden') return null;
    await app.catchUp();
    if (running !== own || !app.state.jobs[own.id] || !allowed(app.state.counter, kind, Date.now())) return null;
  }
  const now = Date.now();
  const counter = count(app.state.counter, kind, now);
  const writes = [app.put('counter', counter)];
  if (first) writes.push(setJob(own.id, sending(app.state.jobs[own.id], now)));
  const stored = await Promise.all(writes);
  app.render();
  const giveBack = () => app.put('counter', uncount(app.state.counter, kind, counter.day));
  const countMore = (requests) => {
    for (let i = 1; i < requests; i += 1) app.put('counter', count(app.state.counter, kind, Date.now()));
  };
  // Without the count on record nothing is sent.
  if (stored.includes(false) || running !== own || signal.aborted) {
    giveBack();
    return null;
  }

  try {
    const result = await generate(key, { model: MODELS[kind], ...task }, { signal, ...(timeout && { timeout }) });
    // Before the answer is written into what another tab may have changed meanwhile.
    await app.catchUp();
    countMore(result.requests);
    if (result.failure?.kind === 'quota') app.put('counter', exhaust(app.state.counter, kind, Date.now()));
    return result;
  } catch (error) {
    if (!(error instanceof GeminiError)) throw error;
    await app.catchUp();
    if (!error.requests) giveBack();
    countMore(error.requests);
    return { error };
  }
}

async function ask(sent, own) {
  const record = sent.photo ? await getRecord('photos', sent.photo) : null;
  const images = record?.images ?? [];
  const audio = record?.audio ?? null;
  if (running !== own) return;
  const meal = app.state.meals.find((m) => m.id === sent.id);
  if (meal !== sent) return; // changed meanwhile: look again
  // A text that was corrected waits in the job until there are values for it.
  const job = app.state.jobs[sent.id];
  const text = job?.input ?? sent.input;
  // A picture or recording that is gone leaves nothing to ask about.
  if (!images.length && !audio && !text.trim()) {
    setJob(sent.id, null);
    if (!job?.redo) app.saveMeal({ ...sent, state: 'estimated' });
    return;
  }
  // Own products named in the text, under the words of the text.
  const products = namedIn(app.state.profile.foods, text).map(({ said }) => said);
  const result = await request(mealTask({ text, images: toSend(images), audio, products }), own);
  if (result) apply(sent, result, { heard: !!audio, pictured: images.length > 0 });
}

const avoided = () => notEaten(app.state.profile);

async function askForSteps(sent, own) {
  const result = await request(stepsTask(sent, foreignTerms(sent, avoided())), own);
  if (!result) return;
  const dish = app.allDishes().find((d) => d.id === sent.id);
  const job = app.state.jobs[own.id];
  // Deleted, dropped or changed meanwhile: the answer is not wanted.
  if (!acceptsSteps(dish, sent, job)) {
    if (job) setJob(own.id, null);
    return;
  }
  const steps = result.value && readSteps(result.value);
  // A step with something that is not eaten makes the whole answer unusable: left out, the recipe would be wrong.
  if (!steps?.length || !stepsAllowed(steps, dish, avoided())) {
    setJob(own.id, failed(job, result.failure?.kind ?? 'busy'));
    return;
  }
  setJob(own.id, null);
  app.saveDish(editDish(dish, { steps }));
  app.announce(`Schritte für ${dish.name || 'das Gericht'} sind da.`);
}

async function askForFound(own) {
  const { photo } = app.state.jobs.fridge;
  const { images = [], audio = null } = (await getRecord('photos', photo)) ?? {};
  if (running !== own) return;
  if (!images.length && !audio) {
    setJob('fridge', null);
    return;
  }
  const result = await request(fridgeTask({ images, audio }), own);
  const job = app.state.jobs.fridge;
  // Dropped or replaced by other pictures meanwhile.
  if (!result || job?.photo !== photo) return;
  const found = result.value && readFridge(result.value);
  if (!found) {
    setJob('fridge', failed(job, result.failure?.kind ?? 'busy'));
    return;
  }
  // Pictures and recording are not kept after the answer.
  forget(app, job);
  setJob('fridge', null);
  if (!found.length) {
    toast(`${audio ? 'Darin' : 'Darauf'} habe ich keine Lebensmittel erkannt.`);
    return;
  }
  const now = new Date();
  // A photo shows all there is; words only add.
  const there = fridgeItems(app.state.fridge, now);
  const next = images.length ? photographed(there, found, job.removed, now) : addItems(there, found, job.removed);
  app.put('fridge', fridgeDay(next, now));
  app.announce('Die Zutaten sind erkannt.');
}

async function askForLabel(own) {
  const asked = label;
  const result = await request(labelTask({ images: asked.images }), own);
  const job = app.state.jobs.label;
  // The form was closed, or another picture taken, meanwhile.
  if (!result || !job || label !== asked) return;
  const found = result.value && readLabel(result.value);
  if (!found) {
    setJob('label', failed(job, result.failure?.kind ?? 'busy'));
    return;
  }
  label = null;
  setJob('label', null);
  asked.done(found);
}

// What goes to Google, from what is there now.
function ideasTask(mode) {
  const { profile } = app.state;
  const dishes = app.allDishes();
  const avoid = avoided();
  const ctx = context(app, mode);
  const { fridge, mustGo, pantry, slotKcal, restProtein } = ctx;
  return dishesTask({
    count: IDEAS_ASKED, fridge, mustGo, pantry, avoid,
    likes: profile.likes,
    ...namesForAi(dishes, profile.dishes, avoid),
    kcal: slotKcal, protein: restProtein, reheats: mode.prep,
  });
}

async function askForIdeas(own) {
  const result = await request(ideasTask(app.state.jobs.ideas), own);
  const job = app.state.jobs.ideas;
  if (!result || !job) return;
  const answer = result.value && readDishes(result.value);
  if (!answer) {
    setJob('ideas', failed(job, result.failure?.kind ?? 'busy'));
    return;
  }
  setJob('ideas', null);
  // Checked here, before anything is stored or shown.
  const found = newIdeas(answer, {
    dishes: app.allDishes(),
    terms: avoided(),
    sources: sourcesOf(app.state),
    now: Date.now(),
  });
  if (found.length) app.addIdeas(found);
  if (found.length) app.announce('Neue Ideen sind da.');
  else toast('Darunter war nichts Neues, das passt.');
}

function apply(sent, { value, failure }, { heard, pictured }) {
  const meal = app.state.meals.find((m) => m.id === sent.id);
  const job = app.state.jobs[sent.id];
  // Deleted, dropped or changed meanwhile: the answer is not wanted.
  if (!accepts(meal, sent, job)) {
    if (meal && job) setJob(sent.id, null);
    return;
  }
  const answer = value && readMeal(value, { pictured });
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
  const sources = sourcesOf(app.state);
  // Spoken words are known only now.
  const text = heard ? joinSaid(meal.input, answer.said) : job.input ?? meal.input;
  const resolved = fryingOil(answer.items, text).map(ownNames(app.state.profile.foods, text, app.state.foods))
    .map((item) => resolveItem(item, sources));
  // Named without an amount: as much as the person usually has.
  const others = app.state.meals.filter((other) => other.id !== meal.id);
  const { items, assumption } = withUsual({ items: resolved, text, assumption: answer.assumption }, others, sources);
  // A name given by hand stays. Other changes by hand are gone with the old values.
  const retext = job.input !== undefined;
  const renamed = meal.name !== sent.name || !!sent.named;
  const { exact, review, nameOnly, ...rest } = meal;
  // With another text the name follows it, unless somebody gave it.
  const name = renamed || (sent.byHand && !retext) ? meal.name : answer.name;
  const next = {
    ...rest, name, items, assumption, state: 'estimated', byHand: renamed,
    ...(renamed && { nameOnly: true }),
    ...(retext && { input: job.input, ...(meal.source === 'voice' && { typed: true }) }),
  };
  const writes = [];
  // From here on a spoken meal is like a typed one; the recording is not kept. Pictures stay for the check.
  if (heard) {
    Object.assign(next, { input: joinSaid(meal.input, answer.said), ...(!pictured && { photo: null }) });
    writes.push(app.write(pictured
      ? updateRecord('photos', meal.photo, (record) => record && { id: record.id, at: record.at, images: record.images })
      : deleteRecord('photos', meal.photo)));
  }
  writes.push(app.saveMeal(next));
  // The check reads only what is stored.
  Promise.all(writes).then((done) => { if (!done.includes(false)) app.checkNow(); });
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
  app.put('counter', current(app.state.counter, Date.now()));
  // Its picture is gone with the start of the app.
  if (app.state.jobs.label) setJob('label', null);
  pump();
}
