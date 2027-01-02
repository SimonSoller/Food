// How large a portion should be („Mein Ziel“, plan.md chapter 5). Only suggestions and cooking use this.
import { addDays, dayKey } from './days.js';
import { sums } from './nutrition.js';
import { MAX_COUNT } from './units.js';

export const SLOTS = ['breakfast', 'lunch', 'dinner'];
export const DEFAULT_SHARES = { breakfast: 25, lunch: 35, dinner: 40 };

// Minutes of the day up to which it is still breakfast (10:30) and lunch (16:00).
const BREAKFAST_UNTIL = 630;
const LUNCH_UNTIL = 960;

const LEARN_AFTER_DAYS = 14;
const LEARN_WINDOW_DAYS = 28;
const LEARN_MIN_LOGGED = 10;
const LEARN_MIN_PRESENCE = 0.2;

// Allowed size of the whole portion, as a factor of its normal kcal.
const LIMITS = { lose: [0.75, 1], keep: [0.75, 1.25], gain: [1, 1.25] };
const ITEM_MIN = 0.5;
const ITEM_MAX = 1.5;

// For ingredients that are not in the food table.
const PROTEIN_MIN_ENERGY_SHARE = 0.2;
const PROTEIN_MIN_GRAMS100 = 10;
const VEG_MAX_KCAL100 = 60;
const KCAL_PER_PROTEIN_GRAM = 4;

// Amounts are rounded to 5 g, below 20 g to 1 g, below 5 g to 0.1 g.
const SMALL_BELOW = 5;
const SMALL_STEP = 0.1;
const FINE_BELOW = 20;
const COARSE_STEP = 5;
const EPSILON = 1e-9;

/** The meal of the day that a time belongs to. @param {Date | string} date */
export function slotOf(date) {
  const d = new Date(date);
  const minutes = d.getHours() * 60 + d.getMinutes();
  if (minutes <= BREAKFAST_UNTIL) return 'breakfast';
  return minutes <= LUNCH_UNTIL ? 'lunch' : 'dinner';
}

// Whole percents that add up to 100: the largest remainders are rounded up.
function percents(parts) {
  const total = parts.reduce((sum, part) => sum + part, 0);
  const exact = parts.map((part) => part / total * 100);
  const whole = exact.map(Math.floor);
  const missing = 100 - whole.reduce((sum, value) => sum + value, 0);
  exact.map((value, i) => i)
    .sort((a, b) => (exact[b] - whole[b]) - (exact[a] - whole[a]))
    .slice(0, missing)
    .forEach((i) => { whole[i] += 1; });
  return whole;
}

/**
 * The user's usual distribution of kcal over the slots in the last four weeks before today, or null while there
 * is too little to go by.
 */
export function learnedShares(meals, now) {
  const today = dayKey(now);
  const eaten = meals.filter((meal) => meal.state !== 'waiting' && meal.items.length);
  if (!eaten.some((meal) => dayKey(meal.at) <= addDays(today, -LEARN_AFTER_DAYS))) return null;

  const from = addDays(today, -LEARN_WINDOW_DAYS);
  const logged = new Set();
  const present = Object.fromEntries(SLOTS.map((slot) => [slot, new Set()]));
  const kcal = Object.fromEntries(SLOTS.map((slot) => [slot, 0]));
  for (const meal of eaten) {
    const day = dayKey(meal.at);
    if (day < from || day >= today) continue;
    const slot = slotOf(meal.at);
    logged.add(day);
    present[slot].add(day);
    kcal[slot] += sums(meal.items, meal.portion).kcal;
  }
  if (logged.size < LEARN_MIN_LOGGED) return null;

  const parts = SLOTS.map((slot) => (present[slot].size >= logged.size * LEARN_MIN_PRESENCE ? kcal[slot] : 0));
  if (!parts.some((part) => part > 0)) return null;
  const shares = percents(parts);
  return Object.fromEntries(SLOTS.map((slot, i) => [slot, shares[i]]));
}

/** What is left of the daily goal for this slot, or null without a goal or a share. Also for protein. */
export function slotTarget({ goalKcal, eatenKcal, slot, shares = DEFAULT_SHARES }) {
  if (!(goalKcal > 0) || !(shares[slot] > 0)) return null;
  const coming = SLOTS.slice(SLOTS.indexOf(slot)).reduce((sum, name) => sum + shares[name], 0);
  return Math.max(0, goalKcal - eatenKcal) * shares[slot] / coming;
}

/** The size of one cooked portion: it is eaten on some other day, so the whole goal counts. */
export function prepTarget({ goalKcal, slot = 'lunch', shares = DEFAULT_SHARES }) {
  if (!(goalKcal > 0) || !(shares[slot] > 0)) return null;
  return goalKcal * shares[slot] / SLOTS.reduce((sum, name) => sum + shares[name], 0);
}

/** 'protein', 'veg' or 'side': from the food table, else from the values. */
export function groupOf(item, foods) {
  const group = foods.group(item.name);
  if (group) return group;
  const { kcal100, protein100 } = item;
  if (protein100 >= PROTEIN_MIN_GRAMS100 && protein100 * KCAL_PER_PROTEIN_GRAM >= kcal100 * PROTEIN_MIN_ENERGY_SHARE) {
    return 'protein';
  }
  return kcal100 !== null && kcal100 < VEG_MAX_KCAL100 ? 'veg' : 'side';
}

const step = (grams) => (grams < SMALL_BELOW ? SMALL_STEP : grams < FINE_BELOW ? 1 : COARSE_STEP);
// To a whole number of steps, without a tail like 1.2000000000000002.
const stepped = (grams, round, ease = 0) => Math.round(round(grams / step(grams) + ease) * step(grams) * 10) / 10;
const roundGrams = (grams) => stepped(grams, Math.round);
const floorGrams = (grams) => stepped(grams, Math.floor, EPSILON);
const ceilGrams = (grams) => stepped(grams, Math.ceil, -EPSILON);
const nudged = (grams) => (grams < SMALL_BELOW ? SMALL_STEP / 2 : 0.5);
const nextUp = (grams) => ceilGrams(grams + nudged(grams));
const nextDown = (grams) => floorGrams(grams - nudged(grams));

// The rounded amount of one ingredient: never against the direction and never outside ½ to 1½.
function scaled(grams, factor) {
  const [low, high] = factor > 1 ? [grams, grams * ITEM_MAX] : [grams * ITEM_MIN, grams];
  let value = roundGrams(grams * factor);
  if (value < low) value = ceilGrams(low);
  if (value > high) value = floorGrams(high);
  return value >= low - EPSILON && value <= high + EPSILON ? { value, low, high } : { value: grams, low, high };
}

// An ingredient with other grams: an amount in units would not be true any more. A small one („2 Prisen“) keeps its
// unit, counted anew.
function weighing(item, grams) {
  if (item.grams === grams) return { ...item };
  const { count, unit, weighed, seen, ...rest } = item;
  const scaledCount = count && unit && item.grams < SMALL_BELOW ? Math.round(count * grams / item.grams * 100) / 100 : 0;
  return { ...rest, grams, ...(scaledCount > 0 && scaledCount <= MAX_COUNT && { count: scaledCount, unit }) };
}

/**
 * Fits one portion to `target` kcal: only side dishes change, all by the same factor, within the limits of
 * the direction.
 * @param {{ target: number | null, direction: 'lose' | 'keep' | 'gain', foods: { group: (name: string) => string | null } }} options
 * @returns {{ items: object[], factor: number, changed: boolean }} `factor` is kcal after / kcal before
 */
export function adaptPortion(items, { target, direction, foods }) {
  const base = sums(items).kcal;
  const same = { items, factor: 1, changed: false };
  if (target === null || !(base > 0)) return same;

  const [min, max] = LIMITS[direction];
  const sides = items.map((item) => item.kcal100 > 0 && groupOf(item, foods) === 'side');
  const sideKcal = sums(items.filter((_, i) => sides[i])).kcal;
  const wanted = Math.min(base * max, Math.max(base * min, target));
  if (!sideKcal) return same;
  const factor = Math.min(ITEM_MAX, Math.max(ITEM_MIN, (wanted - (base - sideKcal)) / sideKcal));
  if (Math.abs(factor - 1) < EPSILON) return same;

  const parts = items.map((item, i) => (sides[i] ? scaled(item.grams, factor) : null));
  const grams = items.map((item, i) => parts[i]?.value ?? item.grams);
  const kcal = () => grams.reduce((sum, value, i) => sum + value * (items[i].kcal100 ?? 0) / 100, 0);

  // Rounding may have pushed the portion over a limit: move single ingredients one step back, the one that
  // was rounded furthest first.
  const nudge = (next, sign) => {
    let best = -1;
    parts.forEach((part, i) => {
      if (!part) return;
      const value = next(grams[i]);
      if (value < part.low - EPSILON || value > part.high + EPSILON) return;
      const error = (i2) => sign * (items[i2].grams * factor - grams[i2]) * items[i2].kcal100;
      if (best < 0 || error(i) > error(best)) best = i;
    });
    if (best >= 0) grams[best] = next(grams[best]);
    return best >= 0;
  };
  while (kcal() > base * max + EPSILON && nudge(nextDown, -1));
  while (kcal() < base * min - EPSILON && nudge(nextUp, 1));

  if (items.every((item, i) => item.grams === grams[i])) return same;
  return {
    items: items.map((item, i) => (item.grams === grams[i] ? item : weighing(item, grams[i]))),
    factor: kcal() / base,
    changed: true,
  };
}

/** How many normal portions a fitted one is, to the nearest eighth: 1 where kcal are unknown. */
export function portionFactor(items, fittedItems) {
  const base = sums(items).kcal;
  return base > 0 ? Math.round(sums(fittedItems).kcal / base * 8) / 8 : 1;
}

/** The ingredients for `count` portions. */
export function scaleItems(items, count) {
  return items.map((item) => weighing(item, count === 1 ? item.grams : roundGrams(item.grams * count) || item.grams * count));
}

/**
 * The pot: `mine` of one's own fitted portion and `others` normal ones of the dish. `items` and `normal` are the same
 * ingredients in the same order; only the sum is rounded.
 */
export function mixPortions(items, normal, mine, others) {
  if (!others) return scaleItems(items, mine);
  return items.map((item, i) => {
    const sum = mine * item.grams + others * normal[i].grams;
    return weighing(item, roundGrams(sum) || sum);
  });
}
