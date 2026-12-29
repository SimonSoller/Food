// The dishes: the own ones, the starter dishes that come with the app, and how often they were cooked (plan.md,
// chapters 6 and 7). A starter is not stored until it is changed; the stored copy keeps its id and stands in for it.
import { dayKey, newId } from './days.js';
import { normalize } from './foods.js';
import { resolveItem } from './nutrition.js';

/** The starter dishes of data/dishes.json, which name only ingredient and grams, with their values. */
export function starterDishes(list, sources) {
  return list.map((dish) => ({ ...dish, items: dish.items.map((item) => resolveItem(item, sources)) }));
}

export function withStarters(stored, starters) {
  const own = new Set(stored.map((dish) => dish.id));
  return [...stored, ...starters.filter((dish) => !own.has(dish.id))];
}

/** Cooked, eaten or rated. @param {{ count?: number, rating?: number } | undefined} use profile.dishes[id] */
export const isUsed = (use) => (use?.count ?? 0) > 0 || !!use?.rating;

/** The dishes of „Meine Gerichte“: the own ones and the others that were used, by name. */
export function myDishes(dishes, usage) {
  return dishes
    .filter((dish) => dish.origin === 'own' || isUsed(usage[dish.id]))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export const newDish = (fields) => ({
  id: newId('d'), name: '', minutes: 0, reheats: false, items: [], steps: [], origin: 'own', ...fields,
});

/** One portion of the dish is what the meal holds for portion 1. */
export const dishFromMeal = (meal) => newDish({ name: meal.name, items: meal.items.map((item) => ({ ...item })) });

const signature = ({ items }) => JSON.stringify(items.map((i) => [normalize(i.name), i.grams]));

/** The dish that already holds what this meal does, or null. Its name may have been changed since. */
export const dishLike = (dishes, meal) => dishes.find((dish) => signature(dish) === signature(meal)) ?? null;

/** A change by hand: from now on it is the person's own dish. */
export const editDish = (dish, change) => ({ ...dish, ...change, origin: 'own' });

/** The profile with dish `id` cooked or eaten once more. */
export function countUse(profile, id, now) {
  const use = profile.dishes[id];
  return setUse(profile, id, { ...use, count: (use?.count ?? 0) + 1, last: dayKey(now) });
}

/** The profile with this entry for dish `id`; without one the entry is removed. */
export function setUse(profile, id, use) {
  const { [id]: gone, ...others } = profile.dishes;
  return { ...profile, dishes: use ? { ...others, [id]: use } : others };
}
