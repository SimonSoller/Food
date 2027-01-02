// Days that look incomplete (plan.md, „Auswertung“). Such a day counts in no statistic or calculation until the
// person says that everything was entered; what they say always wins. Everything that computes with whole days
// takes its meals through countedMeals(). Weights, today and the meals themselves are not affected.
import { addDays, dayKey } from './days.js';
import { needOf } from './goal.js';
import { sums } from './nutrition.js';

/** @typedef {import('./types.js').Meal} Meal */
/** @typedef {import('./types.js').Profile} Profile */
/** @typedef {{ kcal: number, entries: number, looks: boolean, answer?: boolean, left: boolean }} Judged
 *   `looks`: it looks incomplete; `answer`: what the person said; `left`: it does not count */

/** Below this share of what keeping the weight takes, a day looks incomplete. */
export const LOW_SHARE = 0.6;
/** So does a day with one entry, or with fewer than this share of the usual number of entries. */
export const FEW_SHARE = 0.5;
/** What is usual is the middle of the logged days of these days before the day, from this many of them on. */
export const USUAL_WINDOW = 28;
export const USUAL_FROM = 7;
export const ANSWERS_KEPT = 4000;

const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

/**
 * Every finished day with at least one meal with values, oldest first. A day with a meal that still waits for its
 * values is not judged. What is usual comes from all days before it as they were entered, not only from those
 * that count, so that leaving one out never changes how another is judged; only what the person has said to be
 * incomplete says nothing about it.
 * @param {{ meals: Meal[], profile: Profile }} data @param {Date} now
 * @returns {Map<string, Judged>}
 */
export function judgeDays({ meals, profile }, now) {
  const today = dayKey(now);
  const found = new Map();
  const waiting = new Set();
  const planned = new Map(); // day -> the slots that were entered from the week plan
  for (const meal of meals) {
    const day = dayKey(meal.at);
    if (day >= today) continue;
    if (meal.planned && meal.items.length) planned.set(day, (planned.get(day) ?? new Set()).add(meal.planned.slot));
    if (meal.state === 'waiting') waiting.add(day);
    else if (meal.items.length) {
      const total = found.get(day) ?? { kcal: 0, entries: 0 };
      found.set(day, { kcal: total.kcal + sums(meal.items, meal.portion).kcal, entries: total.entries + 1 });
    }
  }
  const days = [...found].sort(([a], [b]) => (a < b ? -1 : 1));
  const need = needOf(profile, now);
  const answers = profile.days ?? {};
  let first = 0;
  return new Map(days.map(([day, total], at) => {
    while (days[first][0] < addDays(day, -USUAL_WINDOW)) first += 1;
    const before = days.slice(first, at).filter(([other]) => answers[other] !== false).map(([, value]) => value);
    const usual = before.length >= USUAL_FROM ? before : null;
    const reference = need ?? (usual && median(usual.map((value) => value.kcal)));
    const few = total.entries === 1 || (!!usual && total.entries < FEW_SHARE * median(usual.map((value) => value.entries)));
    // Breakfast, lunch and dinner from the plan: a light day was then meant to be one.
    const followed = ['breakfast', 'lunch', 'dinner'].every((slot) => planned.get(day)?.has(slot));
    const looks = !waiting.has(day) && !followed && (few || (reference !== null && total.kcal < LOW_SHARE * reference));
    const answer = answers[day];
    return [day, { ...total, looks, answer, left: !(answer ?? !looks) }];
  }));
}

/** The meals of the days that count, and those of today. @param {Meal[]} meals @param {Profile} profile */
export function countedMeals(meals, profile, now) {
  const judged = judgeDays({ meals, profile }, now);
  return meals.filter((meal) => !judged.get(dayKey(meal.at))?.left);
}

/** The newest answers. */
export const tidyAnswers = (answers) => Object.fromEntries(Object.entries(answers)
  .sort(([a], [b]) => a.localeCompare(b)).slice(-ANSWERS_KEPT));

/**
 * The profile with this answer for the day, or without one.
 * @param {Profile} profile @param {string} day @param {boolean} [answer]
 */
export function withAnswer({ days, ...profile }, day, answer) {
  const next = { ...days };
  delete next[day];
  if (answer !== undefined) next[day] = answer;
  return Object.keys(next).length ? { ...profile, days: tidyAnswers(next) } : profile;
}
