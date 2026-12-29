// What was cooked ahead and is still there (plan.md, chapter 7).
import { addDays, dayKey, isoLocal, newId } from './days.js';

const DEFAULT_PORTIONS = 3;
// Days after cooking on which it has to be eaten up: the third day.
const LAST_DAY = 2;
// Less than this is a scraping, not a portion; it also absorbs the rounding of fractions.
const EMPTY_BELOW = 0.05;

const copies = (items) => items.map((item) => ({ ...item }));

/** A new entry of the stock. `items` are those of one portion. */
export function cook(dish, { items = dish.items, portions = DEFAULT_PORTIONS, now, potGrams = null }) {
  return {
    id: newId('p'), dishId: dish.id, name: dish.name, cookedAt: dayKey(now), portions, left: portions,
    items: copies(items), potGrams,
  };
}

/** Eats `portion` portions: the rest of the stock and the meal for the list. */
export function eat(prepared, portion, now = new Date()) {
  const left = prepared.left - portion;
  return {
    prepared: { ...prepared, left: left < EMPTY_BELOW ? 0 : Math.round(left * 1000) / 1000 },
    meal: {
      id: newId('m'), at: isoLocal(now), source: 'prepared', input: '', name: prepared.name, portion,
      items: copies(prepared.items), assumption: '', state: 'checked', byHand: false, favorite: false, photo: null,
    },
  };
}

/** How many portions `grams` from the pot are, or null if the pot was not weighed. */
export function portionOfGrams(prepared, grams) {
  return prepared.potGrams > 0 ? grams / prepared.potGrams * prepared.portions : null;
}

/** 'fresh', 'last' (eat it up today) or 'ask' („Noch da?“, once a day). */
export function statusOf(prepared, now) {
  const today = dayKey(now);
  const last = addDays(prepared.cookedAt, LAST_DAY);
  if (today === last) return 'last';
  return today > last && !(prepared.askedAt >= today) ? 'ask' : 'fresh';
}

/** The answer „noch da“: no further question today. */
export function keep(prepared, now) {
  return { ...prepared, askedAt: dayKey(now) };
}
