// The dishes: the own ones, the starter dishes that come with the app, and how often they were cooked (plan.md,
// chapters 6 and 7). A starter is not stored until it is changed; the stored copy keeps its id and stands in for it.
import { dayKey, newId } from './days.js';
import { excluded, words } from './diet.js';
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

const MAX_NAMES = 20; // of dishes, that go to the AI at all (plan.md, chapter 6)
const MAX_UNUSED_IDEAS = 60;

/** The names of the dishes the user likes or has cooked, the most cooked first. */
export function likedNames(dishes, usage) {
  const count = (dish) => usage[dish.id]?.count ?? 0;
  return dishes
    .filter((dish) => usage[dish.id]?.rating !== -1 && (usage[dish.id]?.rating === 1 || count(dish) > 0))
    .sort((a, b) => count(b) - count(a))
    .slice(0, MAX_NAMES)
    .map((dish) => dish.name);
}

/**
 * The names of dishes that go to the AI, at most 20 together: `known`, what the user likes or cooks, and `notThese`,
 * filled up with rejected, then other ideas (the newest first) and starters. An own dish neither liked nor cooked is
 * never named. Nothing with any of `avoid` in it is named either.
 */
export function namesForAi(dishes, usage, avoid) {
  const allowed = dishes.filter((dish) => !excluded(dish, avoid));
  const known = likedNames(allowed, usage);
  const rank = (dish) => {
    if (usage[dish.id]?.rating === -1) return 0;
    return dish.origin === 'idea' ? 1 : 2;
  };
  const notThese = allowed
    .filter((dish) => dish.origin !== 'own' && !known.includes(dish.name))
    .sort((a, b) => rank(a) - rank(b) || (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .slice(0, MAX_NAMES - known.length)
    .map((dish) => dish.name);
  return { known, notThese };
}

/** The ids of the oldest ideas, neither cooked nor rated up, beyond the 60 that are kept; never one of `keep`. */
export function staleIdeas(dishes, usage, keep) {
  const unused = dishes.filter((dish) => dish.origin === 'idea'
    && !(usage[dish.id]?.count > 0) && usage[dish.id]?.rating !== 1);
  return unused
    .filter((dish) => !keep.has(dish.id))
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
    .slice(0, Math.max(0, unused.length - MAX_UNUSED_IDEAS))
    .map((dish) => dish.id);
}

const asDish = (text) => ({ name: text, items: [] });

/** The terms that the dish does not hold itself: what is in the person's own dish is no reason to refuse anything. */
export const foreignTerms = (dish, terms) => terms.filter((term) => !excluded(dish, [term]));

// Shorter words are too often the end of another food.
const MIN_REFERENCE = 5;

/**
 * Whether suggested steps name nothing of `terms` that the dish does not hold. A word that is the end of an
 * ingredient („Hackfleisch“ for „Rinderhackfleisch“) means that ingredient.
 */
export function stepsAllowed(steps, dish, terms) {
  const own = dish.items.flatMap((item) => words(item.name));
  const foreign = foreignTerms(dish, terms);
  return steps.every((step) => !excluded(asDish(words(step)
    .filter((word) => word.length < MIN_REFERENCE || !own.some((other) => other.endsWith(word))).join(' ')), foreign));
}

/**
 * The dishes of an answer (readDishes) that may go into the stock of ideas: with their values, nothing of `terms`
 * in them, their steps included, and no name that is there already.
 */
export function newIdeas(answer, { dishes, terms, sources, now }) {
  const names = new Set(dishes.map((dish) => normalize(dish.name)));
  const found = [];
  for (const raw of answer) {
    const name = normalize(raw.name);
    const items = raw.items.map((item) => resolveItem(item, sources));
    if (names.has(name) || [{ name: '', items }, ...[raw.name, ...raw.steps].map(asDish)].some((part) => excluded(part, terms))) {
      continue;
    }
    names.add(name);
    // A sentence about the dish may name what is not eaten although the dish is free of it: only the sentence goes.
    const why = raw.why && excluded(asDish(raw.why), terms) ? '' : raw.why;
    found.push(newDish({ ...raw, why, items, origin: 'idea', createdAt: now }));
  }
  return found;
}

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
