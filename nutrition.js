// What a meal contains. The AI only names ingredients; every sum is computed here (plan.md, chapter 4).
import { normalize } from './foods.js';
import { byName, hasValues } from './mine.js';
import { measure } from './units.js';

/** The quick choices of a portion; by steps it goes in eighths up to `MAX_PORTION`. */
export const PORTIONS = [0.5, 1, 1.5, 2];
export const MAX_PORTION = 4;
const PARTS = 8;

const MAX_KCAL100 = 900;
const MAX_MACRO100 = 100;
const KCAL_PER_PROTEIN_GRAM = 4;
// Rounded label values may put the protein slightly above the calories.
const PROTEIN_ROUNDING_KCAL = 5;
const VALUES = ['kcal100', 'protein100', 'carbs100', 'fat100'];

const within = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
const copies = (items) => items.map((item) => ({ ...item }));
const newestFirst = (meals) => [...meals].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

/** Unrounded sums of `portion` portions; unknown values count 0. */
export function sums(items, portion = 1) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const item of items) {
    const factor = item.grams * portion / 100;
    total.kcal += (item.kcal100 ?? 0) * factor;
    total.protein += (item.protein100 ?? 0) * factor;
    total.carbs += (item.carbs100 ?? 0) * factor;
    total.fat += (item.fat100 ?? 0) * factor;
  }
  return total;
}

/** Whether values per 100 g can be true. */
export function plausible({ kcal100, protein100 }) {
  return within(kcal100, MAX_KCAL100) && within(protein100, MAX_MACRO100)
    && protein100 * KCAL_PER_PROTEIN_GRAM <= kcal100 + PROTEIN_ROUNDING_KCAL;
}

const pick = (source) => Object.fromEntries(VALUES.map((key) => [key, source[key] ?? null]));

/**
 * An ingredient from the AI's answer or from a simple entry: the grams from its amount in units (measure()), the
 * values from the person's own food, else those read from a pack in a picture (`raw.label`), their own correction,
 * the food table, then a plausible AI value.
 * @param {{ foods: { find: (name: string, kcalHint?: number) => object | null }, own: Map<string, object>,
 *   mine?: Map<string, object> }} sources `mine`: byName() of the own foods
 */
export function resolveItem(raw, { foods, own, mine }) {
  const key = normalize(raw.name);
  const personal = mine?.get(key);
  // The same entry gives the values and the weights of the units.
  // Under the name of an own food (ownNames()), the table may still know the AI's name.
  const hint = Number.isFinite(raw.kcal100) ? raw.kcal100 : undefined;
  const food = foods.find(raw.name, hint) ?? (raw.said ? foods.find(raw.said, hint) : null);
  const item = { name: raw.name, ...measure({ ...raw, grams: within(raw.grams, Infinity) ? raw.grams : 0 }, personal, food) };
  if (hasValues(personal)) return { ...item, ...pick(personal), from: 'mine' };
  const macro = (value) => (within(value, MAX_MACRO100) ? value : null);
  const given = () => ({
    kcal100: raw.kcal100, protein100: raw.protein100, carbs100: macro(raw.carbs100), fat100: macro(raw.fat100),
  });
  // The pack that was photographed for this meal is closer than an older correction or the table.
  if (raw.label && plausible(raw)) return { ...item, ...given(), from: 'label' };
  const corrected = own.get(key);
  if (corrected) return { ...item, ...corrected, from: 'hand' };
  if (food) return { ...item, ...pick(food), from: 'table' };
  if (!plausible(raw)) return { ...item, ...pick({}), from: 'ai', unsure: true };
  return { ...item, ...given(), from: 'ai' };
}

/** What resolveItem() looks things up in, from what is stored. */
export const sourcesOf = ({ foods, meals, profile }) => ({ foods, own: ownValues(meals), mine: byName(profile.foods) });

/** The values the user entered by hand, by normalized name; the newest meal wins. */
export function ownValues(meals) {
  const own = new Map();
  for (const meal of newestFirst(meals)) {
    for (const item of meal.items) {
      const name = normalize(item.name);
      if (item.from === 'hand' && Number.isFinite(item.kcal100) && !own.has(name)) own.set(name, pick(item));
    }
  }
  return own;
}

/** The last meal with this input that the user changed or the check confirmed, or null. */
export function rememberedMeal(meals, input) {
  const wanted = normalize(input);
  if (!wanted) return null;
  const meal = newestFirst(meals).find((m) => (m.byHand || m.state === 'checked') && m.state !== 'waiting'
    && m.items.length && normalize(m.input) === wanted);
  if (!meal) return null;
  // The values keep where they come from: what was checked stays so, and what was adjusted by hand still wins.
  return {
    name: meal.name, items: copies(meal.items), assumption: meal.assumption,
    ...(meal.state === 'checked' && { state: 'checked' }),
    ...(meal.byHand && { byHand: true, ...(meal.nameOnly && { nameOnly: true }) }),
  };
}

// Every change by hand goes through here: it wins over the AI from now on.
function changed(meal, change) {
  const { review, nameOnly, ...rest } = meal;
  return { ...rest, items: copies(meal.items), ...change, byHand: true, state: meal.state === 'waiting' ? 'estimated' : meal.state };
}

function edited(item, change) {
  const next = { ...item, ...change };
  if (VALUES.some((key) => key in change && change[key] !== item[key])) {
    next.from = 'hand';
    delete next.unsure;
  }
  return next;
}

const ITEM_FIELDS = ['name', 'grams', 'kcal100', 'protein100', 'carbs100', 'fat100'];

/** Whether `current` is still the ingredient that `opened` was: what is known by its index may have been replaced. */
export const sameItem = (current, opened) => !!current && ITEM_FIELDS.every((field) => current[field] === opened[field]);

/** Changes ingredient `index`; a changed value per 100 g makes it the user's own. */
export function setItem(meal, index, change) {
  return changed(meal, { items: meal.items.map((item, i) => (i === index ? edited(item, change) : { ...item })) });
}

export function setPortion(meal, portion) {
  return changed(meal, { portion });
}

/**
 * The next eighth below (`direction` -1) or above (1) a portion, within ⅛ and `max`. A value or a `max` that is no
 * eighth can be left and, as `max`, reached.
 */
export function stepPortion(value, direction, max = MAX_PORTION) {
  const parts = value * PARTS;
  const next = (direction > 0 ? Math.floor(parts + 1e-6) + 1 : Math.ceil(parts - 1e-6) - 1) / PARTS;
  return direction > 0 ? Math.max(value, Math.min(max, next)) : Math.max(Math.min(1 / PARTS, max), next);
}

export function addItem(meal, item) {
  return changed(meal, { items: [...copies(meal.items), { from: 'hand', ...item }] });
}

export function removeItem(meal, index) {
  return changed(meal, { items: copies(meal.items.filter((_, i) => i !== index)) });
}
