// The decisions about quick estimates (plan.md, chapter 8, "Fehlerfälle"): which meal is asked next, when again, and
// whether an answer may still be taken. A job is what is remembered about asking for one meal:
// { tries, at, error, redo? }. `redo`: a meal that has values is estimated anew. Steps that were asked for a dish
// have a job of the same kind, under stepsKey().

export const MAX_TRIES = 3; // by the app itself; after that the user decides
export const RETRY_AFTER_MS = 60_000;
// These say nothing about the meal and do not use up one of its tries.
const NOT_THE_MEAL = ['quota', 'offline', 'fatal'];

export const isSpent = (job) => (job?.tries ?? 0) >= MAX_TRIES;
/** When this job may be asked again. */
export const dueAt = (job) => (job?.at ? job.at + RETRY_AFTER_MS : 0);

/** The meals that are to be asked about, earliest first. */
export const pending = (meals, jobs) => meals
  .filter((meal) => meal.state === 'waiting' || jobs[meal.id]?.redo)
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

/** The meal to ask about now, or null. */
export const nextUp = (meals, jobs, now) => pending(meals, jobs)
  .find((meal) => !isSpent(jobs[meal.id]) && dueAt(jobs[meal.id]) <= now) ?? null;

export const stepsKey = (dishId) => `steps:${dishId}`;

// The other requests somebody waits for, under their own keys: reading a table of values (somebody has its form
// open), the fridge and new ideas.
export const LIST_KEYS = ['label', 'fridge', 'ideas'];
const listed = (jobs) => LIST_KEYS.filter((key) => jobs[key]);

/** Which of them to ask now, or null. */
export const nextList = (jobs, now) => listed(jobs)
  .find((key) => !isSpent(jobs[key]) && dueAt(jobs[key]) <= now) ?? null;

/** Whether there is not one step to read. */
export const lacksSteps = (dish) => !dish.steps.some((step) => step.trim());

/** The dishes whose steps were asked for and are not there yet. */
export const pendingSteps = (dishes, jobs) => dishes.filter((dish) => jobs[stepsKey(dish.id)] && lacksSteps(dish));

/** The dish to ask about now, or null. */
export const nextSteps = (dishes, jobs, now) => pendingSteps(dishes, jobs)
  .find((dish) => !isSpent(jobs[stepsKey(dish.id)]) && dueAt(jobs[stepsKey(dish.id)]) <= now) ?? null;

/** The earliest time at which something is due, or null if nothing waits for a time. */
export function wakeAt(meals, jobs, dishes = []) {
  const keys = [...pending(meals, jobs).map((meal) => meal.id), ...pendingSteps(dishes, jobs).map((dish) => stepsKey(dish.id)),
    ...listed(jobs)];
  const times = keys.filter((key) => !isSpent(jobs[key])).map((key) => dueAt(jobs[key]));
  return times.length ? Math.min(...times) : null;
}

/** The job as it is stored before the request goes out. */
export const sending = (job, now) => ({ ...job, tries: (job?.tries ?? 0) + 1, at: now, error: null });

/** The job after a request brought nothing. */
export const failed = (job, error) => ({
  ...job, error, tries: NOT_THE_MEAL.includes(error) ? Math.max(0, job.tries - 1) : job.tries,
});

const contents = (meal) => JSON.stringify([meal.input, meal.photo, meal.portion, meal.items]);

/**
 * Whether the answer to what `sent` was may go into `current`: not if it was deleted, changed by hand or has been
 * estimated meanwhile. Name, time and favorite may have changed.
 */
export function accepts(current, sent, job) {
  return !!current && !!job && (current.state === 'waiting' || !!job.redo) && contents(current) === contents(sent);
}

/**
 * What a list says about a meal: null, or 'missing' (no values), 'unsure', 'estimating', 'retry', 'offline', 'quota',
 * 'blocked' (key, country or model), 'failed'.
 * @param {{ canAsk: boolean, online: boolean, free: boolean, blocked: boolean, running: boolean }} now
 */
export function phaseOf(meal, job, { canAsk, online, free, blocked, running }) {
  if (meal.state !== 'waiting' && !job?.redo) {
    if (!meal.items.length) return 'missing';
    return meal.items.some((item) => item.unsure) ? 'unsure' : null;
  }
  if (!canAsk) return 'missing';
  if (running) return 'estimating';
  if (blocked) return 'blocked';
  if (isSpent(job)) return 'failed';
  if (!free) return 'quota';
  if (!online || job?.error === 'offline') return 'offline';
  return job?.error ? 'retry' : 'estimating';
}

const recipe = (dish) => JSON.stringify([dish.name, dish.items, dish.steps]);

/** Whether steps for what `sent` was may go into `current`: not if it was deleted or changed meanwhile. */
export function acceptsSteps(current, sent, job) {
  return !!current && !!job && recipe(current) === recipe(sent);
}
