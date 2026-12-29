// The decisions about quick estimates (plan.md, chapter 8, "Fehlerfälle"): which meal is asked next, when again, and
// whether an answer may still be taken. A job is what is remembered about asking for one meal:
// { tries, at, error, redo? }. `redo`: a meal that has values is estimated anew.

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

/** The earliest time at which something is due, or null if nothing waits for a time. */
export function wakeAt(meals, jobs) {
  const times = pending(meals, jobs).filter((meal) => !isSpent(jobs[meal.id])).map((meal) => dueAt(jobs[meal.id]));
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
