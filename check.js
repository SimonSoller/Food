// The later check of quick estimates by a large model (plan.md, chapter 4, "Nachprüfen"): which meals, when, and how
// the answer is taken over. `now` is in ms. The job itself is in jobs.js.
import { dayKey } from './days.js';
import { sums } from './nutrition.js';
import { pacificDay } from './quota.js';

export const EVENING_HOUR = 19;
export const QUIET_MS = 10 * 60_000; // nothing changed this long: the evening's entries are complete
const CHECKS_PER_DAY = 2;
const MAX_AGE_MS = 7 * 86_400_000; // the pictures are deleted by then
const MAX_MEALS = 15; // per check, so that the answer stays manageable
const VISIBLE_PERCENT = 15;
// Google takes 20 MB with pictures; the text and the frame around them need room too.
const MAX_IMAGE_CHARS = 14_000_000;
const FLOAT_SLACK = 1e-6; // exactly 15 % must not slip below by the rounding of the sums
const UNCHECKABLE = ['hand', 'prepared'];

/** Whether this meal is an estimate that a check could still improve. */
export function needsCheck(meal, now) {
  return meal.state === 'estimated' && !meal.byHand && !meal.exact && !UNCHECKABLE.includes(meal.source)
    && (meal.items.length > 0 || !!meal.photo) && now - Date.parse(meal.at) <= MAX_AGE_MS;
}

/**
 * The meals to check now, newest first, or null. From 19:00 everything unchecked, once nothing changed for 10 minutes
 * or the app is left; before that, once a day, what is left of earlier days.
 * @param {object} state
 * @param {object[]} state.meals
 * @param {number} state.now
 * @param {number[]} state.checks when earlier checks were started (their first request); the last two are enough
 * @param {object | null} state.job the check job under way
 * @param {number | null} state.lastChange when a meal was last added or changed
 * @param {boolean} [state.leaving] the app is being left: only meals without picture fit into a keepalive request
 */
export function checkDue({ meals, now, checks, job, lastChange, leaving = false }) {
  if (job || checks.filter((at) => pacificDay(at) === pacificDay(now)).length >= CHECKS_PER_DAY) return null;
  const today = dayKey(new Date(now));
  let due = meals.filter((meal) => needsCheck(meal, now));
  if (new Date(now).getHours() >= EVENING_HOUR) {
    if (!leaving && lastChange && now - lastChange < QUIET_MS) return null;
  } else {
    if (checks.some((at) => dayKey(new Date(at)) === today)) return null;
    due = due.filter((meal) => dayKey(meal.at) < today);
  }
  if (leaving) due = due.filter((meal) => !meal.photo);
  due.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return due.length ? due.slice(0, MAX_MEALS) : null;
}

// Tells a changed meal from the one sent, without keeping it twice.
function print({ name, input, items, portion }) {
  const text = JSON.stringify([name, input, portion, items.map((item) =>
    [item.name, item.grams, item.kcal100, item.protein100, item.carbs100, item.fat100])]);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return `${text.length}.${hash}`;
}

/**
 * Those of the meals whose pictures fit into one request together, in their order; the others wait for the next check.
 * @param {{ images: string[] }[]} meals pictures as base64
 */
export function fitting(meals) {
  let size = 0;
  return meals.filter(({ images }) => {
    const own = images.reduce((sum, image) => sum + image.length, 0);
    if (size + own > MAX_IMAGE_CHARS) return false;
    size += own;
    return true;
  });
}

/** What the job remembers of the meals sent. The ref of a meal in the request is its index here plus 1. */
export function snapshot(meals) {
  return meals.map((meal) => ({ id: meal.id, print: print(meal) }));
}

/**
 * Takes the answer over. Meals deleted, changed (by hand or otherwise) or already checked since they were sent are
 * skipped. So is an answer with an unusable ingredient: the meal stays 'estimated', because a 'checked' one counts as
 * confirmed and is remembered for the same input; a later check may try again.
 * @param {object[]} meals
 * @param {{ id: string, print: string }[]} sent from snapshot()
 * @param {{ ref: number, items: object[], reason: string }[]} checks from readChecks()
 * @param {(raw: object) => object} resolve a raw ingredient to an Item (resolveItem)
 * @returns {{ updates: object[], silent: number, visible: number }}
 */
export function applyChecks(meals, sent, checks, resolve) {
  const result = { updates: [], silent: 0, visible: 0 };
  for (const { ref, items: raw, reason } of checks) {
    const was = sent[ref - 1];
    const meal = was && meals.find((m) => m.id === was.id);
    if (!meal || meal.byHand || meal.state !== 'estimated' || print(meal) !== was.print) continue;
    const items = raw.map(resolve);
    if (!items.length || items.some((item) => item.unsure)) continue;
    const before = sums(meal.items).kcal;
    const change = Math.abs(sums(items).kcal - before);
    const silent = change === 0 || change * 100 < before * VISIBLE_PERCENT - FLOAT_SLACK;
    const { review, ...rest } = meal;
    result.updates.push({
      ...rest, items, state: 'checked',
      // After a visible change the old assumption no longer holds; „Rückgängig“ brings it back.
      ...(!silent && {
        assumption: reason,
        review: { before: { name: meal.name, items: meal.items, portion: meal.portion, assumption: meal.assumption }, reason },
      }),
    });
    result[silent ? 'silent' : 'visible'] += 1;
  }
  return result;
}

/** „Rückgängig“: the values from before the check, from now on the user's own. */
export function undoReview(meal) {
  if (!meal.review) return meal;
  const { review, ...rest } = meal;
  return { ...rest, ...review.before, byHand: true };
}

/** The visible change is seen and kept. */
export function confirmReview(meal) {
  const { review, ...rest } = meal;
  return rest;
}
