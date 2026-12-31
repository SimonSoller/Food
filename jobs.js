// The life of one background job (plan.md, chapters 8 and 9): which model is asked when, when its answer is looked
// for, and when the job is given up. The caller does storage, network and timers: it asks nextStep() what to do,
// does it, records the outcome with a transition and asks again. `now` is in ms. A request is named by its model, as
// no model is asked again while one of its requests runs.
//
// Job { kind: 'check' | 'ideas', at, snapshot?, requests: [{ model, at, id, result, ended?, looked? }] }
// `result`: null while running, 'ok', a failure kind of gemini.js, or the kind of a fatal GeminiError.
import { allowed, count, current, exhaust, MODELS, pacificDay } from './quota.js';

// Per kind of job: the first is asked, the second stands in. Only Helium is good enough to check an estimate.
const ASKED = { check: ['helium'], ideas: ['helium', 'hydrogen'] };
const ALL = ASKED.ideas; // also for a request the version before has sent for a check
const MAX_REQUESTS = 3; // per job, over both models: the free quota counts failed ones too
const RETRY_AFTER = [60_000, 180_000]; // after the first and the second failure of a model that may pass
const MAY_PASS = ['overloaded', 'lost'];
const FATAL = ['key', 'region']; // no model can help; 'model' (404) ends only the one asked
const STAND_IN_AFTER = 180_000; // without an answer of the first model this long, the second is asked as well
const LOOK = { soon: 5000, later: 15_000, until: 120_000 };
const MAX_AGE_MS = 86_400_000; // after a day Google has nothing left of it

const quotaKind = (model) => ALL.find((kind) => MODELS[kind] === model);
const running = (request) => request.result === null;
const change = (job, model, fields) => ({
  ...job, requests: job.requests.map((r) => (r.model === model && running(r) ? { ...r, ...fields } : r)),
});

/**
 * @param {'check' | 'ideas'} kind
 * @param {object[]} [snapshot] of the meals to check, from check.js
 * @param {boolean} [once] a single request without retries: the job before found Google overloaded
 */
export function newJob(kind, now, snapshot, once = false) {
  return { kind, at: now, ...(snapshot && { snapshot }), ...(once && { once }), requests: [] };
}

// When this model is to be asked next; Infinity: never.
function askAt(job, counter, kind, now) {
  if (job.requests.length >= (job.once ? 1 : MAX_REQUESTS) || !allowed(counter, kind, now)) return Infinity;
  const own = job.requests.filter((r) => r.model === MODELS[kind]);
  const last = own[own.length - 1];
  if (last) return MAY_PASS.includes(last.result) ? last.ended + RETRY_AFTER[own.length - 1] : Infinity;
  const lead = ASKED[job.kind][0];
  if (kind === lead || !allowed(counter, lead, now)) return now;
  const first = job.requests.filter((r) => r.model === MODELS[lead]);
  if (!first.length) return Infinity; // the first model goes first
  return first.some((r) => !running(r)) ? now : first[0].at + STAND_IN_AFTER;
}

const lookAt = (r, now) => (r.looked === undefined ? now : r.looked + (now - r.at < LOOK.until ? LOOK.soon : LOOK.later));

/**
 * What to do now.
 * - { do: 'ask', model }: call started(), store, then start the request.
 * - { do: 'look', models }: call check() for these requests, then looked() for those still waiting.
 * - { do: 'wait', until }: `until` null means until something happens (network, a start that returns).
 * - { do: 'giveUp', why }: drop what drops() lists and remove the job. why: 'expired', 'key', 'region', 'model'
 *   (Google offers neither any more), 'quota' (no model left for today), 'failed', or 'done' (already answered).
 * @param {object} job
 * @param {object | null} counter of quota.js
 * @param {number} now
 * @param {{ online: boolean }} network
 */
export function nextStep(job, counter, now, { online }) {
  const giveUp = (why) => ({ do: 'giveUp', why });
  if (job.requests.some((r) => r.result === 'ok')) return giveUp('done');
  const fatal = job.requests.find((r) => FATAL.includes(r.result));
  if (fatal) return giveUp(fatal.result);
  if (now - job.at > MAX_AGE_MS) return giveUp('expired');

  const busy = job.requests.filter(running);
  const asks = ASKED[job.kind].filter((kind) => !busy.some((r) => r.model === MODELS[kind]))
    .map((kind) => ({ model: MODELS[kind], at: askAt(job, counter, kind, now) }))
    .filter(({ at }) => at < Infinity);
  if (!busy.length && !asks.length) {
    const offered = ASKED[job.kind].filter((kind) => !job.requests.some((r) => r.model === MODELS[kind] && r.result === 'model'));
    if (!offered.length) return giveUp('model');
    return giveUp(offered.some((kind) => allowed(counter, kind, now)) ? 'failed' : 'quota');
  }
  if (!online) return { do: 'wait', until: null };

  const looks = busy.filter((r) => r.id).map((r) => ({ model: r.model, at: lookAt(r, now) }));
  const due = looks.filter(({ at }) => at <= now);
  if (due.length) return { do: 'look', models: due.map(({ model }) => model) };
  const ask = asks.find(({ at }) => at <= now);
  if (ask) return { do: 'ask', model: ask.model };
  const times = [...looks, ...asks].map(({ at }) => at);
  return { do: 'wait', until: times.length ? Math.min(...times) : null };
}

/** A request is about to be sent. It counts from now on, so that it does even if the app is closed meanwhile. */
export function started(job, counter, model, now) {
  return {
    job: { ...job, requests: [...job.requests, { model, at: now, id: null, result: null }] },
    counter: count(counter, quotaKind(model), now),
  };
}

/** It never reached Google (GeminiError with `requests` 0, e.g. offline): it does not count. */
export function unsent(job, counter, model, now) {
  const request = job.requests.find((r) => r.model === model && running(r));
  const kind = quotaKind(model);
  const today = current(counter, now);
  return {
    job: { ...job, requests: job.requests.filter((r) => r !== request) },
    counter: pacificDay(request.at) === today.day ? { ...today, [kind]: today[kind] - 1 } : today,
  };
}

/** Google took the request and gave it a number. */
export function gotId(job, model, id, now) {
  return change(job, model, { id, looked: now });
}

/** Looked, and they are still waiting. */
export function looked(job, models, now) {
  return models.reduce((next, model) => change(next, model, { looked: now }), job);
}

/**
 * A request brought nothing.
 * @param {string} kind `failure.kind` of gemini.js, or `kind` of a thrown GeminiError 'key', 'region' or 'model'
 */
export function failed(job, counter, model, kind, now) {
  const request = job.requests.find((r) => r.model === model && running(r));
  // A 429 that is fetched late may belong to the quota of the day before.
  const spent = kind === 'quota' && pacificDay(request.at) === pacificDay(now);
  return {
    job: change(job, model, { result: kind, ended: now }),
    counter: spent ? exhaust(counter, quotaKind(model), now) : current(counter, now),
  };
}

/** The first usable answer wins; then drop everything drops() lists and remove the job. */
export function answered(job, model, now) {
  return change(job, model, { result: 'ok', ended: now });
}

/**
 * What is to be taken off Google when the job ends, for whatever reason. A start that returns a number after that
 * is to be dropped as running.
 * @returns {{ id: string, running: boolean }[]}
 */
export function drops(job) {
  return job.requests.filter((r) => r.id).map((r) => ({ id: r.id, running: running(r) }));
}

/**
 * A stored job, once after the start of the app (not while its requests are being sent): a request without number
 * is lost, though it may have reached Google and so stays counted. The others are looked at at once.
 */
export function reload(job, now) {
  return {
    ...job,
    requests: job.requests.map(({ looked: _, ...r }) => (running(r) && !r.id ? { ...r, result: 'lost', ended: now } : r)),
  };
}

/**
 * Whether to start a job that fills the stock of ideas: once a day (of the quota) at most.
 * @param {{ needed: boolean, lastIdeas: number | null, counter: object | null, now: number, job: object | null }} state
 *   `needed` from needIdeas(); `lastIdeas` when the last ideas job sent its first request; `job` the one under way
 */
export function ideasDue({ needed, lastIdeas, counter, now, job }) {
  return needed && !job && (!lastIdeas || pacificDay(lastIdeas) !== pacificDay(now))
    && ASKED.ideas.some((kind) => allowed(counter, kind, now));
}
