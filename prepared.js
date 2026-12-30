// What was cooked ahead and is still there (plan.md, chapter 7).
import { addDays, dayKey, isoLocal, newId } from './days.js';

const DEFAULT_PORTIONS = 3;
// Days after cooking on which it has to be eaten up: the third day.
const LAST_DAY = 2;
// Less than this is a scraping, not a portion; it also absorbs the rounding of fractions.
const EMPTY_BELOW = 0.05;

const copies = (items) => items.map((item) => ({ ...item }));

/** A new entry of the stock. `items` are those of one portion; `shared`: others ate from the same pot, `others`
 * portions of it. */
export function cook(dish, { items = dish.items, portions = DEFAULT_PORTIONS, now, potGrams = null, shared = false, others = 0 }) {
  return {
    id: newId('p'), dishId: dish.id, name: dish.name, cookedAt: dayKey(now), portions, left: portions,
    items: copies(items), potGrams,
    ...(shared && { shared: true }),
    ...(others > 0 && { others }),
  };
}

const rounded = (portions) => Math.round(portions * 1000) / 1000;

/** Eats `wanted` portions, or what is left if that is less: the rest of the stock and the meal for the list. */
export function eat(prepared, wanted, now = new Date()) {
  const portion = Math.min(wanted, prepared.left);
  const left = prepared.left - portion;
  return {
    prepared: { ...prepared, left: left < EMPTY_BELOW ? 0 : rounded(left) },
    meal: {
      id: newId('m'), at: isoLocal(now), source: prepared.given ? 'shared' : 'prepared', input: '', name: prepared.name, portion,
      items: copies(prepared.items), assumption: '', state: 'checked', byHand: false, favorite: false, photo: null,
    },
  };
}

/**
 * Takes back eating `portion` of what was `before`: into what is there now, or as the entry that was used up.
 * @param {object | undefined} current
 */
export function giveBack(current, before, portion) {
  return current ? { ...current, left: rounded(current.left + portion) } : { ...before, left: rounded(portion) };
}

/**
 * The portions left, corrected by hand. More than were cooked means that more were cooked; one portion weighs
 * what it did.
 */
export function setLeft(prepared, left) {
  const portions = Math.max(prepared.portions, left);
  const potGrams = prepared.potGrams && prepared.potGrams * portions / prepared.portions;
  return { ...prepared, left, portions, potGrams };
}

// `potGrams` is what all cooked portions weigh, so that a pot weighed later still gives the right share.
/** The pot holds `grams` now; null forgets the weight. */
export function weighPot(prepared, grams) {
  return { ...prepared, potGrams: grams > 0 && prepared.left > 0 ? grams * prepared.portions / prepared.left : null };
}

/** What the pot holds now, or null if it was not weighed. */
export function potNow(prepared) {
  return prepared.potGrams > 0 ? prepared.potGrams * prepared.left / prepared.portions : null;
}

const FRACTIONS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
const SPOKEN = ['', 'ein Achtel', 'ein Viertel', 'drei Achtel', 'ein Halb', 'fünf Achtel', 'drei Viertel', 'sieben Achtel'];

// The whole portions and the eighths beside them, or null for a number that is no number of eighths.
function inEighths(n) {
  const eighths = Math.round(n * 8);
  return Math.abs(n * 8 - eighths) < 1e-6 ? [Math.floor(eighths / 8), eighths % 8] : null;
}

/** „1⅜“; what is no eighth stays a decimal with a comma. */
export function countText(n) {
  const parts = inEighths(n);
  if (!parts) return String(Math.round(n * 10) / 10).replace('.', ',');
  const [whole, rest] = parts;
  return `${whole || !rest ? whole : ''}${FRACTIONS[rest]}`;
}

const unit = (n) => (n === 1 || (n < 1 && inEighths(n)) ? 'Portion' : 'Portionen');

/** „1½ Portionen“ */
export const portionsText = (portions) => `${countText(portions)} ${unit(portions)}`;

/** The same for a screen reader: „1 und drei Achtel Portionen“. */
export function spokenPortions(portions) {
  const [whole, rest] = inEighths(portions) ?? [0, 0];
  if (!rest) return portionsText(portions);
  return `${whole ? `${whole} und ` : ''}${SPOKEN[rest]} ${unit(portions)}`;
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
