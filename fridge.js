// What is there (plan.md, chapter 5) and lists of words typed by hand. Stored: {day, items}, each item
// {name, mustGo?, added?}; `added` is the day it came, without it `day` (as version 11 stored it). Typed words need no AI.
import { addDays, dayKey } from './days.js';
import { normalize } from './foods.js';

const MAX_NAME = 60;
export const MAX_ITEMS = 60;
/** An item stays this many days, the day it was added included. */
export const KEEP_DAYS = 4;

// What one rarely uses up in one dish, on the normalized name: it stays in the list after cooking.
const LASTS = /^(ei|eier)\b|milch|butter|kaese|feta|gouda|mozzarella|parmesan|joghurt|sahne|schmand|fraiche|\boel\b|oel$|essig|senf|sosse|sauce|mark\b|ketchup|mayonnaise|pesto|honig|marmelade|salz|pfeffer|gewuerz|pulver|bruehe|zucker|mehl|reis\b|nudel|spaghetti|hafer|zwiebel|knoblauch|kartoffel/;
// Another food than the fresh one of the same name.
const KEPT_FORM = /dose|tiefgekuehlt|getrocknet/;

/** „Eier, Feta und Paprika“ → the three of them. */
export const splitTerms = (text) => String(text).split(/[,;\n]|\s+und\s+/i)
  .map((part) => part.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim())
  .filter(Boolean);

const has = (names, name) => names.some((other) => normalize(other) === normalize(name));

/** `list` with those of `terms` it lacks. */
export function addTerms(list, terms) {
  const all = [...list];
  for (const term of terms) if (all.length < MAX_ITEMS && !has(all, term)) all.push(term);
  return all;
}

export const withoutTerm = (list, term) => list.filter((other) => normalize(other) !== normalize(term));

/** What was added in the last days, each with its day. */
export function fridgeItems(fridge, now) {
  if (!fridge) return [];
  const from = addDays(dayKey(now), 1 - KEEP_DAYS);
  return fridge.items.map((item) => (item.added ? item : { ...item, added: fridge.day })).filter((item) => item.added >= from);
}

/** For storing: what is new gets today. */
export function fridgeDay(items, now) {
  const day = dayKey(now);
  return { day, items: items.map((item) => (item.added ? item : { ...item, added: day })) };
}

/** Days since the newest of the items was added, 0 for none. */
export function fridgeAge(items, now) {
  const today = dayKey(now);
  const newest = items.reduce((latest, item) => (item.added > latest ? item.added : latest), '');
  let age = 0;
  while (newest && addDays(today, -age) > newest) age += 1;
  return age;
}

// Seen or named again: it counts from today.
const renewed = ({ added, ...item }) => item;

/** The items with those names, what is there already as of today; `not`: names that were taken out meanwhile. */
export function addItems(items, names, not = []) {
  const wanted = names.filter((name) => !has(not, name));
  const all = addTerms(items.map((item) => item.name), wanted);
  return [
    ...items.map((item) => (has(wanted, item.name) ? renewed(item) : item)),
    ...all.slice(items.length).map((name) => ({ name })),
  ];
}

/** After a photo, which shows all there is: of earlier days only what was seen again stays. */
export function photographed(items, names, not, now) {
  const today = dayKey(now);
  return addItems(items.filter((item) => item.added >= today || has(names, item.name)), names, not);
}

/**
 * What cooking with these ingredients leaves: `uses(ingredient, name)` says whether an item is that ingredient.
 * @returns {{ items: object[], gone: object[] }}
 */
export function useUp(items, ingredients, uses) {
  const gone = items.filter((item) => !LASTS.test(normalize(item.name)) && ingredients.some((ingredient) => uses(ingredient, item.name)
    && (!KEPT_FORM.test(normalize(ingredient.name)) || KEPT_FORM.test(normalize(item.name)))));
  return { items: items.filter((item) => !gone.includes(item)), gone };
}

/** Taken back: what is gone comes again, unless it is there meanwhile. */
export const putBack = (items, gone) => [...items, ...gone.filter((item) => !has(items.map((other) => other.name), item.name))]
  .slice(0, MAX_ITEMS);

export const removeItem = (items, name) => items.filter((item) => item.name !== name);

export const toggleMustGo = (items, name) => items.map((item) => {
  if (item.name !== name) return item;
  const { mustGo, ...rest } = item;
  return mustGo ? rest : { ...rest, mustGo: true };
});

/** The names as suggest.js and tasks.js take them: what has to go apart from the rest. */
export const sorted = (items) => ({
  fridge: items.filter((item) => !item.mustGo).map((item) => item.name),
  mustGo: items.filter((item) => item.mustGo).map((item) => item.name),
});
