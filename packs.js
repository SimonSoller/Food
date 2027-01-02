// Products read from a photographed pack that could become own foods, so that the pack need not be photographed again.
// „Nein“ goes to profile.noPack: the pack of that product is not asked for again, neither here nor by the other card.
// A generic name, one of the food table („Reis, roh“), never becomes an own food by itself, or all rice would get the
// values of one pack: the person gives it a name. What is answered to it holds for that meal only (meal.noPack), since
// the next pack of that name may be another product.
import { addDays } from './days.js';
import { normalize } from './foods.js';
import { findMine, hasValues, MAX_ALIASES, namedIn, putFood, rememberFood, removeFood } from './mine.js';
import { plausible } from './nutrition.js';
import { tenth, unitName, UNITS } from './units.js';

// Somebody else's or something repeated was not photographed here.
const OTHERS = ['shared', 'prepared', 'planned'];
const VALUES = ['kcal100', 'protein100', 'carbs100', 'fat100'];
// Never part of a short name: amounts, and words that name nothing by themselves.
const AMOUNTS = new Set([...UNITS.flatMap((unit) => [unit, unitName(unit, 2)]), 'Gramm', 'Liter'].map(normalize));
const FILLERS = new Set(['und', 'mit', 'ohne', 'aus', 'von', 'vom', 'der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'einen',
  'einem', 'einer', 'zum', 'zur', 'bei', 'auf', 'für'].map(normalize));
const MIN_LETTERS = 3;

const wordsOf = (text) => String(text).normalize('NFC').match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
const counts = (word) => word.length >= MIN_LETTERS && !/^\p{N}/u.test(word) && !AMOUNTS.has(word);

/**
 * What `text` calls the product `name` where it does not say the whole name: the longest run of its words that are
 * all words of the name, spelled as the name spells them. Null without one.
 */
export function shortName(text, name) {
  if (namedIn([{ name, kcal100: 0 }], text).length) return null;
  const spelled = new Map(wordsOf(name).map((word) => [normalize(word), word]));
  let best = [];
  let run = [];
  // The empty word ends the last run.
  for (const word of [...wordsOf(text).map(normalize), '']) {
    if (spelled.has(word) && counts(word)) {
      run.push(word);
      continue;
    }
    while (run.length && FILLERS.has(run[0])) run.shift();
    while (run.length && FILLERS.has(run.at(-1))) run.pop();
    if (run.length > best.length || (run.length === best.length && run.join('').length > best.join('').length)) best = run;
    run = [];
  }
  return best.length ? best.map((word) => spelled.get(word)).join(' ') : null;
}

// Adds to each pack the short name that can safely stand for it, if the text of the meal used one.
function withShortNames(meal, mine, foods, packs) {
  // Every pack of the meal, also one that is not offered: a name that fits two says which of neither.
  const read = new Map(meal.items.filter((item) => item.from === 'label').map((item) => [normalize(item.name), item.name]));
  const others = meal.items.filter((item) => item.from !== 'label').map((item) => normalize(item.name));
  const shorts = new Map([...read].map(([key, name]) => [key, normalize(shortName(meal.input ?? '', name) ?? '')]));
  return packs.map((pack) => {
    // The person names this one.
    if (pack.generic) return pack;
    const short = shortName(meal.input ?? '', pack.name);
    const alias = normalize(short ?? '');
    const taken = !alias || findMine(mine, short) || others.includes(alias)
      || [...read].some(([key]) => key !== pack.key && (key === alias || shorts.get(key) === alias))
      || (findMine(mine, pack.name)?.aliases?.length ?? 0) >= MAX_ALIASES;
    // A name of the table is not claimed without a tap.
    return taken ? pack : { ...pack, short, ...(foods?.has(short) && { shortOff: true }) };
  });
}

/**
 * The ingredients of this meal to offer, each product once; their values, and the weight of one unit only where it was
 * read from the pack (`units`). `short` is what the
 * meal's text called it (shortName()), to be taken as another name only if the person agrees; `shortOff`: not unless
 * they tick it. `generic`: the table knows the name, so the person has to give one.
 * @param {object} meal
 * @param {{ mine?: object[], dismissed?: string[], foods?: { has(name: string): boolean } }} options `mine`: the own
 *   foods; `dismissed`: profile.noPack; `foods`: the food table
 * @returns {{ key: string, name: string, kcal100: number, protein100: number, short?: string, shortOff?: true,
 *   units?: object, generic?: true }[]}
 */
export function packsOf(meal, { mine = [], dismissed = [], foods }) {
  // Without a picture of its own it is a copy.
  if (!meal.photo || meal.again || meal.state === 'waiting' || OTHERS.includes(meal.source)) return [];
  const found = new Map();
  for (const item of meal.items) {
    const key = normalize(item.name);
    // An own food that only knows a weight still lacks the values.
    if (item.from !== 'label' || !plausible(item) || !key || found.has(key) || meal.noPack?.includes(key)
      || hasValues(findMine(mine, item.name))) continue;
    const generic = !!foods?.has(item.name);
    if (!generic && dismissed.includes(key)) continue;
    found.set(key, {
      key, name: item.name, ...Object.fromEntries(VALUES.map((value) => [value, item[value] ?? null])),
      ...(item.weighed && item.unit && item.count > 0 && { units: { [item.unit]: tenth(item.grams / item.count) } }),
      ...(generic && { generic }),
    });
  }
  return withShortNames(meal, mine, foods, [...found.values()]);
}

/**
 * The newest meal of today or yesterday with something to offer, for „Heute“; null without one.
 * @param {object[]} meals
 * @param {{ mine?: object[], dismissed?: string[], foods?: object, pending?: string[], today: string }} options
 *   `pending`: ids of meals something is being asked about
 */
export function newestPacks(meals, { pending = [], today, ...options }) {
  const since = addDays(today, -1);
  const recent = meals.filter((meal) => meal.at.slice(0, 10) >= since && !pending.includes(meal.id))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  for (const meal of recent) {
    const packs = packsOf(meal, options);
    if (packs.length) return { meal, packs };
  }
  return null;
}

/**
 * The own foods with these packs, each with its `short` name as another name if it has one. `undo` is for
 * forgetPacks().
 * @returns {{ list: object[], undo: { before: object | null, made: object }[] }}
 */
export function rememberPacks(list, packs) {
  let next = list;
  const undo = packs.map(({ key, short, shortOff, generic, ...fields }) => {
    const before = findMine(next, fields.name);
    // A weight the person has already wins over the one of the pack.
    next = rememberFood(next, fields.units ? { ...fields, units: { ...fields.units, ...before?.units } } : fields);
    if (short) {
      const food = findMine(next, fields.name);
      next = putFood(next, { ...food, aliases: [...food.aliases ?? [], short] });
    }
    return { before, made: findMine(next, fields.name) };
  });
  return { list: next, undo };
}

/**
 * Whether the person may give a pack this name: '' if there is none yet, else what speaks against it, else null. A name
 * of the table is fine when it is typed; one of an own food with values would overwrite it.
 * @param {object[]} mine
 * @param {string} name
 * @param {string[]} [others] the names given to the other packs of the same card
 */
export function nameProblem(mine, name, others = []) {
  const key = normalize(name);
  if (!key) return '';
  return hasValues(findMine(mine, name)) || others.some((other) => normalize(other) === key)
    ? 'Diesen Namen gibt es schon.' : null;
}

/** „Rückgängig“: the foods as they were; one that was changed since stays. */
export function forgetPacks(list, undo) {
  return undo.reduce((next, { before, made }) => {
    const now = next.find((food) => food.id === made.id);
    if (!now || JSON.stringify(now) !== JSON.stringify(made)) return next;
    return before ? next.map((food) => (food === now ? before : food)) : removeFood(next, made.id);
  }, list);
}
