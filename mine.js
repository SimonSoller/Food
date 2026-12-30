// „Meine Lebensmittel“ (profile.foods): the person's own values per 100 g and weights per unit. A name counts as a
// whole only, compared with normalize(). Every change gives a new list.
import { newId } from './days.js';
import { normalize } from './foods.js';
import { MAX_GRAMS, tenth } from './units.js';

const LEARN_FROM = 0.05; // a smaller change of the grams teaches nothing
const MIN_EACH = 0.5;
const FLOAT_SLACK = 1e-9;

/** The foods by normalized name; the first of a name wins. */
export function byName(list = []) {
  const found = new Map();
  for (const food of list) {
    const key = normalize(food.name);
    if (key && !found.has(key)) found.set(key, food);
  }
  return found;
}

export const findMine = (list, name) => byName(list).get(normalize(name)) ?? null;

export const hasValues = (food) => Number.isFinite(food?.kcal100);

const withUnits = ({ units, ...food }, next) => (Object.keys(next).length ? { ...food, units: next } : food);

/**
 * Stores `fields` under its name: values replace those there were, weights are added to them.
 * @param {object[]} list
 * @param {{ name: string, kcal100?: number, protein100?: number | null, carbs100?: number | null,
 *   fat100?: number | null, units?: object }} fields
 */
export function rememberFood(list, { name, units = {}, ...values }) {
  const before = findMine(list, name);
  const known = Object.fromEntries(Object.entries(values).filter(([, value]) => Number.isFinite(value)));
  const { kcal100, protein100, carbs100, fat100, ...rest } = before ?? { id: newId('f'), name };
  const old = { kcal100, protein100, carbs100, fat100 };
  const food = withUnits({
    ...rest,
    ...(hasValues(known) ? known : Object.fromEntries(Object.entries(old).filter(([, value]) => value !== undefined))),
  }, { ...before?.units, ...units });
  return before ? list.map((entry) => (entry === before ? food : entry)) : [...list, food];
}

/** Replaces the food with this id, or adds it. */
export const putFood = (list, food) => (list.some((entry) => entry.id === food.id)
  ? list.map((entry) => (entry.id === food.id ? food : entry))
  : [...list, food]);

export const removeFood = (list, id) => list.filter((food) => food.id !== id);

/**
 * What the person's change of the grams of a counted ingredient teaches: the weight of one unit.
 * @param {object[]} list
 * @param {{ name: string, grams: number, count?: number, unit?: string }} item as it was before the change
 * @param {number} grams what it is now
 * @returns {{ list: object[], each: number, before: number | undefined } | null} null if there is nothing to learn
 */
export function learnWeight(list, item, grams) {
  const { name, count, unit } = item;
  if (!unit || !(count > 0) || !(item.grams > 0)) return null;
  if (Math.abs(grams - item.grams) / item.grams < LEARN_FROM - FLOAT_SLACK) return null;
  const each = tenth(grams / count);
  if (!(each >= MIN_EACH && each <= MAX_GRAMS)) return null;
  const before = findMine(list, name)?.units?.[unit];
  return each === before ? null : { list: rememberFood(list, { name, units: { [unit]: each } }), each, before };
}

/** „Nur diesmal“: the weight as it was, unless it was changed again meanwhile. */
export function unlearnWeight(list, { name, unit }, { each, before }) {
  const food = findMine(list, name);
  if (food?.units?.[unit] !== each) return list;
  const { [unit]: gone, ...others } = food.units;
  const next = withUnits(food, before === undefined ? others : { ...others, [unit]: before });
  // Nothing left of it: it was only made for this weight.
  return !hasValues(next) && !next.units ? removeFood(list, food.id) : list.map((entry) => (entry === food ? next : entry));
}
