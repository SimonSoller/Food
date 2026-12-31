// „Meine Lebensmittel“ (profile.foods): the person's own values per 100 g and weights per unit. A name, or one of the
// other names of a food (`aliases`), counts as a whole only, compared with normalize(). Every change gives a new list.
import { newId } from './days.js';
import { normalize } from './foods.js';
import { MAX_GRAMS, tenth } from './units.js';

const LEARN_FROM = 0.05; // a smaller change of the grams teaches nothing
const MIN_EACH = 0.5;
const LIGHT_EACH = { Sprühstoß: 0.1 }; // units that weigh less than that
export const MAX_ALIASES = 5;
const FLOAT_SLACK = 1e-9;

const aliasesOf = (food) => food.aliases ?? [];
const wordsOf = (text) => normalize(text).split(' ').filter(Boolean);

/** The foods by normalized name and alias; names win over aliases, then the first. */
export function byName(list = []) {
  const found = new Map();
  const add = (text, food) => {
    const key = normalize(text);
    if (key && !found.has(key)) found.set(key, food);
  };
  for (const food of list) add(food.name, food);
  for (const food of list) for (const alias of aliasesOf(food)) add(alias, food);
  return found;
}

export const findMine = (list, name) => byName(list).get(normalize(name)) ?? null;

export const hasValues = (food) => Number.isFinite(food?.kcal100);

// More words first, then the longer text.
const longest = (a, b) => b.words.length - a.words.length || b.words.join('').length - a.words.join('').length;

/**
 * The own foods with values that a text names, as whole words next to each other; the longest first, none over another.
 * `said` is the piece of the text itself, so that whatever is sent of it was sent anyway.
 * @returns {{ food: object, said: string }[]}
 */
export function namedIn(list = [], text = '') {
  const source = String(text).normalize('NFC');
  const words = [...source.matchAll(/[\p{L}\p{N}\p{M}]+/gu)]
    .map((match) => ({ word: normalize(match[0]), from: match.index, to: match.index + match[0].length }))
    .filter(({ word }) => word);
  const hits = [];
  for (const food of list.filter(hasValues)) {
    [food.name, ...aliasesOf(food)].forEach((term, rank) => {
      const sought = wordsOf(term);
      for (let at = 0; sought.length && at + sought.length <= words.length; at += 1) {
        if (sought.every((word, i) => words[at + i].word === word)) hits.push({ food, words: sought, at, rank });
      }
    });
  }
  hits.sort((a, b) => longest(a, b) || Math.min(a.rank, 1) - Math.min(b.rank, 1) || a.at - b.at);
  const taken = new Set();
  const found = new Map();
  for (const { food, words: sought, at } of hits) {
    const places = sought.map((_, i) => at + i);
    if (places.some((place) => taken.has(place))) continue;
    for (const place of places) taken.add(place);
    const said = source.slice(words[at].from, words[at + sought.length - 1].to);
    found.set(said, { food, said });
  }
  return [...found.values()];
}

const PERCENTAGE = /[\s,]*\d+(?:[.,]\d+)?\s*%(?:\s*fett)?(?:\s*i\.?\s*tr\.?)?/gi;
const STATED = /, (roh|trocken|gekocht|gebraten|gebacken|geschmort)$/;
const KIND = /^(fettarm|entrahmt|laktosefrei|vegan|light|leicht|mager|vollfett|griechisch|pflanzlich)/;
// A percentage, or a decimal that is no amount.
const GRADE = /(\d+(?:[.,]\d+)?)\s*%|(\d[.,]\d+)(?![\d.,]|\s*(?:kg|g|ml|l|liter)(?!\p{L}))/giu;
const grades = (value) => [...String(value).matchAll(GRADE)].map((match) => Number((match[1] ?? match[2]).replace(',', '.')));

const ownGrades = (food) => [food.name, ...aliasesOf(food)].flatMap(grades);
// „Milch 3,5“: the words and the AI's name agree on a percentage that is not the own food's.
function otherGrade(text, name, food) {
  const [mine, said] = [ownGrades(food), grades(text)];
  return grades(name).some((grade) => said.includes(grade) && !mine.includes(grade));
}

// Whether the person's words name another kind than the own food: „Vollmilch“, „Milch 3,5“, „fettarme Milch“.
function otherKind(text, food, shared) {
  const own = [food.name, ...aliasesOf(food)];
  const ownWords = own.flatMap(wordsOf);
  const mine = ownGrades(food);
  if (grades(text).some((grade) => !mine.includes(grade))) return true;
  return wordsOf(text).some((word) => !ownWords.includes(word)
    && (KIND.test(word) || shared.some((term) => word.length > term.length && word.endsWith(term))));
}

// The one own food that has a name of the table entry the AI's name means („Milch“ for „Kuhmilch“ and „Milch 3,5 %“),
// with the name of that entry. Never where the table tells raw from cooked.
function sameEntry(list, name, text, foods) {
  let entries = foods.matches(name);
  if (!entries.length) entries = foods.matches(name.replace(PERCENTAGE, ''));
  const hits = new Map();
  for (const entry of entries) {
    if (STATED.test(entry.name)) continue;
    const terms = new Set([entry.name, entry.name.replace(PERCENTAGE, ''), ...entry.aliases].map(normalize));
    for (const food of list.filter(hasValues)) {
      const shared = [food.name, ...aliasesOf(food)].map(normalize).filter((term) => terms.has(term));
      if (shared.length && !hits.has(food)) hits.set(food, { food, said: entry.name, shared });
    }
  }
  // Two own foods would fit: then none is meant for certain.
  if (hits.size !== 1) return null;
  const [hit] = hits.values();
  return otherKind(text, hit.food, hit.shared) ? null : hit;
}

/**
 * Puts an ingredient of the AI's answer under the name of the own food it means: the one with this name or alias, else
 * one that `text` (typed or said) names and whose words the ingredient's name all has; the longest wins. Else, with
 * `foods`, one that is called like the table entry of that name (sameEntry()). `said` keeps a name for the weights of
 * the food table.
 * @returns {(item: { name: string }) => object}
 */
export function ownNames(list = [], text = '', foods = null) {
  const exact = byName(list);
  const terms = namedIn(list, text)
    .flatMap(({ food, said }) => [said, food.name, ...aliasesOf(food)].map((term) => ({ food, words: wordsOf(term) })))
    .sort(longest);
  return (item) => {
    const words = new Set(wordsOf(item.name));
    let food = exact.get(normalize(item.name))
      ?? terms.find((term) => term.words.length && term.words.every((word) => words.has(word))
        && !otherGrade(text, item.name, term.food))?.food;
    let said = item.name;
    // What was read from a pack is that pack, not the usual kind.
    if (!food && foods && !item.label) ({ food, said = item.name } = sameEntry(list, item.name, text, foods) ?? {});
    return food && normalize(food.name) !== normalize(item.name) ? { ...item, name: food.name, said } : item;
  };
}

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
  if (!(each >= (LIGHT_EACH[unit] ?? MIN_EACH) && each <= MAX_GRAMS)) return null;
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
