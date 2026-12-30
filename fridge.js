// What is there today (plan.md, chapter 5) and lists of words typed by hand. A day list: {day, items}, each item
// {name, mustGo?}. Typed words need no AI.
import { dayKey } from './days.js';
import { normalize } from './foods.js';

const MAX_NAME = 60;
export const MAX_ITEMS = 60;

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

/** What was there today; yesterday's list is gone. */
export const fridgeItems = (fridge, now) => (fridge?.day === dayKey(now) ? fridge.items : []);

export const fridgeDay = (items, now) => ({ day: dayKey(now), items });

/** The items with those names that are not there yet; `not`: names that were taken out meanwhile. */
export function addItems(items, names, not = []) {
  const wanted = names.filter((name) => !has(not, name));
  const all = addTerms(items.map((item) => item.name), wanted);
  return [...items, ...all.slice(items.length).map((name) => ({ name }))];
}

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
