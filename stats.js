// What „Auswertung“ shows and „Für KI teilen“ says, computed here so that both always say the same: daily values,
// averages of the last 30 days, the change of the weight, the estimated need and the patterns of eating.
// Today is not over: it never counts for what was eaten, but today's weight does.
import { addDays, dayKey } from './days.js';
import { FIT_SHARE, goalOf, withGoalFit } from './goal.js';
import { sums } from './nutrition.js';
import { SLOTS, slotOf } from './portions.js';

/** @typedef {import('./types.js').Meal} Meal */
/** @typedef {import('./types.js').Profile} Profile */
/** @typedef {{ day: string, kg: number }} Weight */
/** @typedef {{ kcal: number, protein: number, carbs: number | null, fat: number | null }} Day */
/** @typedef {'food' | 'weight'} Kind */

/** Every average is over these calendar days, so that the swings of a menstrual cycle mostly cancel out. */
export const WINDOW = 30;
/** What an average over the window needs: logged days; weights, with these days between the first and the last. */
export const MINIMUM = { food: 10, weights: 4, weightSpan: 14 };
/** Days between the middles of two windows from which a change per week is said. */
export const CHANGE_APART = 14;
/** Logged days from which the weekdays and the times of day are told. */
export const PATTERN_DAYS = 14;
/** The last three months, as far as the need and the report look back. */
export const DAYS = 91;
/** What the estimate of the need takes at least. Four weeks: over less, a cycle looks like a change of weight. */
export const NEEDS = { span: 28, weights: 4, logged: 10, share: 0.6 };
/** The range of the estimate is never narrower than these kcal, nor than WIDTH divided by the days it covers. */
const SPREAD_MIN = 150;
const WIDTH = 12_000;
const KCAL_PER_KG = 7700;
// Of the calories of a day, the share whose ingredients name carbohydrates and fat.
const MACRO_COVER = 0.9;
// Below this, what was entered cannot be everything.
const NEED_FROM = 800;
export const MACRO_KCAL = { protein: 4, carbs: 4, fat: 9 };

const DAY_MS = 86_400_000;
const dayNumber = (day) => Date.parse(day) / DAY_MS;
export const between = (from, to) => Math.round(dayNumber(to) - dayNumber(from));
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;

const isLogged = (meal) => meal.state !== 'waiting' && meal.items.length > 0;

/**
 * What was eaten on each logged day before `today`. Meals that wait or have no ingredients count for nothing, nor
 * does a day without any calories. `carbs` and `fat` are null where too much of the day does not name them.
 * @param {Meal[]} meals @param {string} today
 * @returns {Map<string, Day>} oldest first
 */
export function dayTotals(meals, today) {
  const found = new Map();
  for (const meal of meals) {
    if (!isLogged(meal)) continue;
    const day = dayKey(meal.at);
    if (day >= today) continue;
    let total = found.get(day);
    if (!total) found.set(day, total = { kcal: 0, protein: 0, carbs: 0, fat: 0, named: 0 });
    const sum = sums(meal.items, meal.portion);
    for (const name of ['kcal', 'protein', 'carbs', 'fat']) total[name] += sum[name];
    total.named += sums(meal.items.filter((item) => Number.isFinite(item.carbs100) && Number.isFinite(item.fat100)),
      meal.portion).kcal;
  }
  return new Map([...found].filter(([, total]) => total.kcal > 0).sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, { named, ...total }]) => [day, named >= MACRO_COVER * total.kcal
      ? total : { ...total, carbs: null, fat: null }]));
}

/** One value of the days, as a map by day; days that do not know it are left out. */
export const valuesOf = (totals, name) => new Map([...totals]
  .filter(([, total]) => total[name] !== null).map(([day, total]) => [day, total[name]]));

/** The weights by day, none of a day after today. @param {Weight[]} weights */
export const weightMap = (weights, today) => new Map(weights.filter(({ day }) => day <= today).map(({ day, kg }) => [day, kg]));

// [day, value] of those of these days that have one, or null if they are too few.
function enough(values, days, kind) {
  const got = [];
  for (const day of days) {
    const value = values.get(day);
    if (value !== undefined) got.push([day, value]);
  }
  if (kind === 'food') return got.length >= MINIMUM.food ? got : null;
  return got.length >= MINIMUM.weights && between(got[0][0], got.at(-1)[0]) >= MINIMUM.weightSpan ? got : null;
}

/** The window of each of `days`, which follow one another: the values of the calendar days [day − 29, day]. */
function windows(values, days, kind) {
  if (!days.length) return [];
  const all = [...daysFrom(addDays(days[0], 1 - WINDOW), addDays(days[0], -1)), ...days];
  return days.map((_, i) => enough(values, all.slice(i, i + WINDOW), kind));
}

/** The values of the calendar days [day − 29, day] as [day, value], or null if they are too few. */
export const windowOf = (values, day, kind) => windows(values, [day], kind)[0];

const average = (window) => mean(window.map(([, value]) => value));

/** The average of the last 30 days on each of `days` (one after the other), null where there are too few values. */
export const rolling = (values, days, kind) => windows(values, days, kind).map((window) => window && average(window));

/**
 * The number that stands for a value: the average of the 30 days up to `end`, else of everything up to then
 * („Schnitt seit dem Start“). Null without any value.
 * @returns {{ value: number, rolling: boolean } | null}
 */
export function headline(values, end, kind) {
  const window = windowOf(values, end, kind);
  if (window) return { value: average(window), rolling: true };
  const all = [...values].filter(([day]) => day <= end).map(([, value]) => value);
  return all.length ? { value: mean(all), rolling: false } : null;
}

/**
 * The change of the weight over `days`, the last average against the first: both lag alike, so the lag cancels.
 * Per week counts from the middle of the days weighed in one window to that of the other.
 * @returns {{ from: string, delta: number, perWeek: number } | null}
 */
export function weightChange(values, days) {
  const known = windows(values, days, 'weight');
  const start = known.findIndex(Boolean);
  if (start < 0) return null;
  let end = known.length - 1;
  while (!known[end]) end -= 1;
  const middle = (window) => mean(window.map(([day]) => dayNumber(day)));
  const apart = middle(known[end]) - middle(known[start]);
  if (apart < CHANGE_APART) return null;
  const delta = average(known[end]) - average(known[start]);
  return { from: days[start], delta, perWeek: delta / apart * 7 };
}

const up50 = (value) => Math.ceil(value / 50 - 1e-9) * 50;

/**
 * The daily need as the entries of the last three months suggest it: what was eaten on average, less the change of
 * the weight (the slope of a straight line through the weights), with the range in which it may well lie.
 * @param {{ meals: Meal[], weights: Weight[] }} data @param {Date} now
 * @returns {{ missing: string[], have: { weights: number, span: number, logged: number, total: number } } |
 *   { from: string, to: string, days: number, total: number, weights: number, kcal: number, perWeek: number,
 *     need: number, estimate: number, spread: number, usable: boolean }}
 */
export function balance({ meals, weights }, now, totals) {
  const today = dayKey(now);
  const used = weights.filter(({ day }) => day >= addDays(today, 1 - DAYS) && day <= today);
  const from = used[0]?.day;
  const to = used.at(-1)?.day;
  const span = used.length ? between(from, to) : 0;
  const end = to === today ? addDays(today, -1) : to;
  const total = used.length ? between(from, end) + 1 : 0;
  const eaten = totals ?? dayTotals(meals, today);
  const logged = [...eaten.keys()].filter((day) => used.length && day >= from && day <= end);
  const missing = [
    used.length < NEEDS.weights && `${NEEDS.weights} Gewichte (bisher ${used.length})`,
    span < NEEDS.span && `${NEEDS.span} Tage zwischen erstem und letztem Gewicht (bisher ${span})`,
    logged.length < NEEDS.logged && `${NEEDS.logged} Tage mit Einträgen in dieser Zeit (bisher ${logged.length})`,
    logged.length < NEEDS.share * total
      && `Einträge an ${NEEDS.share * 100} % der Tage (bisher ${logged.length} von ${total})`,
  ].filter(Boolean);
  if (missing.length) return { missing, have: { weights: used.length, span, logged: logged.length, total } };
  const x = used.map(({ day }) => between(from, day));
  const [meanX, meanY] = [mean(x), mean(used.map(({ kg }) => kg))];
  const sxx = x.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
  const slope = used.reduce((sum, { kg }, i) => sum + (x[i] - meanX) * (kg - meanY), 0) / sxx;
  const rest = used.reduce((sum, { kg }, i) => sum + (kg - meanY - slope * (x[i] - meanX)) ** 2, 0);
  // Twice the standard error of the slope. It looks small with many weights close together: hence the floor by span.
  const error = Math.sqrt(rest / (used.length - 2) / sxx) * KCAL_PER_KG;
  const kcal = mean(logged.map((day) => eaten.get(day).kcal));
  const need = kcal - slope * KCAL_PER_KG;
  return {
    from, to, last: [...eaten.keys()].at(-1), days: logged.length, total, weights: used.length, kcal, perWeek: slope * 7, need,
    estimate: Math.round(need / 50) * 50,
    spread: up50(Math.max(SPREAD_MIN, 2 * error, WIDTH / span)),
    usable: need >= NEED_FROM,
  };
}

/**
 * What the formula of the goal gives for keeping the weight (not the goal, which may be above or below), or why it
 * gives nothing: 'off' (not calculated), 'age', 'missing' (details).
 * @param {Profile} profile @param {Date} now
 * @returns {{ value: number } | { why: 'off' | 'age' | 'missing' }}
 */
export function formulaOf(profile, now) {
  const { steps } = goalOf(profile, now);
  if (!steps) return { why: 'off' };
  if (steps.underAge) return { why: 'age' };
  return steps.daily === null ? { why: 'missing' } : { value: Math.round(steps.daily / 50) * 50 };
}

/** Days after which an adjustment of the goal is offered to be replaced by a new one. */
export const FIT_APART = 28;
/** A smaller difference is not worth an offer, however narrow the range. */
const FIT_LEAST = 100;
/** How old the last counted day and the last weight may be for an offer. */
export const FIT_FRESH = 14;

/**
 * Whether to offer the estimate of balance() as the base of the daily goal. Null: nothing to say. `{ why: 'far' }`:
 * the estimate is too far from the formula, or below the basal rate, to be trusted. Else the offer: the adjustment to
 * store, the need for keeping the weight as it counts now (`need`) and as estimated, and the daily goal before and
 * after. The adjustment is measured against the plain formula, so it replaces the last one and never adds to it.
 * @param {ReturnType<typeof balance>} found @param {Profile} profile @param {Date} now
 */
export function fitOffer(found, profile, now) {
  if (found.missing || !found.usable) return null;
  const today = dayKey(now);
  if ([found.last, found.to].some((day) => between(day, today) > FIT_FRESH)) return null;
  const { kcal: from, steps } = goalOf(profile, now);
  if (!steps || profile.goal.kcal > 0 || steps.daily === null) return null;
  const since = profile.goalFit ? between(profile.goalFit.day, today) : null;
  // A day after today can only come from a wrong clock, and holds nothing back.
  if (since !== null && since >= 0 && since < FIT_APART) return null;
  const formula = Math.round(steps.daily / 50) * 50;
  const need = Math.round(steps.need / 50) * 50;
  const apart = Math.abs(found.estimate - need);
  if (apart <= found.spread || apart < FIT_LEAST) return null;
  const kcal = found.estimate - formula;
  if (Math.abs(kcal) > steps.daily * FIT_SHARE || found.estimate < steps.basal) return { why: 'far' };
  const fit = { kcal, day: today };
  const to = goalOf(withGoalFit(profile, fit), now).kcal;
  // With „Abnehmen“ the basal rate may hold the goal where it is.
  return from === to ? null : { fit, need, estimate: found.estimate, from, to };
}

const thousands = (n) => n.toLocaleString('de-DE', { maximumFractionDigits: 0 });
/** From this range on the estimate is so rough that it is said to get better. */
const WIDE = 300;

/** The formula beside the estimate, in one or two neutral sentences. */
export function comparison({ estimate, spread }, formula) {
  const wider = spread >= WIDE ? ' Mit mehr Wochen wird die Spanne enger.' : '';
  if (formula.value === undefined) {
    return `${{
      off: 'Die Formel rechnet nicht, weil „Automatisch berechnen“ aus ist.',
      age: 'Unter 18 passt die Formel nicht.',
      missing: 'Für die Formel fehlen noch Angaben in „Meine Angaben“.',
    }[formula.why]}${wider}`;
  }
  const difference = formula.value - estimate;
  if (Math.abs(difference) <= spread) return `Die Formel liegt innerhalb der Spanne. Genauer geben es die Daten nicht her.${wider}`;
  const side = difference > 0 ? 'höher' : 'tiefer';
  return `Die Formel liegt ${thousands(Math.abs(difference))} kcal ${side}. Das ist mehr als die Unschärfe deiner Daten.${wider}`;
}

/** Mean calories of the logged days per weekday, Monday first; null for a weekday without one. */
export function weekdayMeans(totals, from) {
  const lists = Array.from({ length: 7 }, () => []);
  for (const [day, { kcal }] of totals) {
    if (day >= from) lists[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7].push(kcal);
  }
  return lists.map((list) => (list.length ? mean(list) : null));
}

/**
 * The share of the calories from `from` until yesterday eaten at breakfast, lunch and dinner, or null without any.
 * @returns {number[] | null}
 */
export function daytimeShares(meals, from, today) {
  const kcal = SLOTS.map(() => 0);
  for (const meal of meals) {
    if (!isLogged(meal)) continue;
    const day = dayKey(meal.at);
    if (day >= from && day < today) kcal[SLOTS.indexOf(slotOf(meal.at))] += sums(meal.items, meal.portion).kcal;
  }
  const all = kcal[0] + kcal[1] + kcal[2];
  return all > 0 ? kcal.map((value) => value / all) : null;
}

/**
 * Where the energy came from, over the days from `from` on that name all three; null with fewer than a window needs.
 * @returns {{ protein: number, carbs: number, fat: number } | null}
 */
export function energyShares(totals, from) {
  const days = [...totals].filter(([day, total]) => day >= from && total.carbs !== null).map(([, total]) => total);
  if (days.length < MINIMUM.food) return null;
  const energy = Object.fromEntries(Object.entries(MACRO_KCAL)
    .map(([name, kcal]) => [name, days.reduce((sum, day) => sum + day[name], 0) * kcal]));
  const all = energy.protein + energy.carbs + energy.fat;
  return all > 0 ? { protein: energy.protein / all, carbs: energy.carbs / all, fat: energy.fat / all } : null;
}

/** The first day of which there is anything to show: a meal with values or a weight. Null without either. */
export function firstDay(totals, weights) {
  const days = [totals.keys().next().value, weights.keys().next().value].filter(Boolean).sort();
  return days[0] ?? null;
}

/** Every day from `from` to `to`, both included. */
export function daysFrom(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
