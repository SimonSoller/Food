// The backup file (plan.md, chapter 9) and the profile. Everything read is checked and rebuilt from the known fields,
// so that nothing else (a key, photos, jobs) gets in or out.
import { ANSWERS_KEPT, tidyAnswers } from './complete.js';
import { DIETS } from './diet.js';
import { dayKey, isoLocal } from './days.js';
import { normalize } from './foods.js';
import { BODY_LIMITS, FIT_MOST, GOALS_KEPT, isWeight, SEX, SPORT, tidyGoalLog, tidyWeights, WEIGHTS_KEPT, WORK } from './goal.js';
import { MAX_ALIASES } from './mine.js';
import { MAX_COUNT as MAX_UNITS, MAX_GRAMS as MAX_EACH, UNITS } from './units.js';

const APP = 'food';
const VERSION = 1;
const MAX_ERRORS = 5;
const MAX_FILE_CHARS = 50_000_000;
const MAX_MEALS = 100_000;
const MAX_LIST = 5_000;
const MAX_PARTS = 200;
const MAX_ID = 100;
const MAX_NAME = 300;
const MAX_TEXT = 5_000;
const MAX_GRAMS = 100_000;
const MAX_PER_100G = 10_000;
const MAX_PORTIONS = 1_000;
const MAX_MINUTES = 10_000;
const MAX_GOAL = 100_000;
const MAX_COUNT = 1_000_000;
const ISO = /^(\d{4}-\d\d-\d\d)T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/;

export const DEFAULT_PROFILE = {
  goal: { kcal: null, protein: null, direction: 'keep', auto: true },
  body: { sex: null, born: null, height: null, weight: null, work: null, sport: null },
  weights: [], goalLog: [],
  diet: 'all', likes: [], dislikes: [], intolerances: [], pantry: [],
  dishes: {}, portions: {}, foods: [],
  shares: { breakfast: 25, lunch: 35, dinner: 40 },
};

// A check is (value, path, fail) → clean value. On a wrong value it calls fail(path) and still returns something usable:
// reading a backup refuses the file then, while writing one and loading the profile carry on with it.

const ignore = () => {};
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
// Keys like __proto__ or constructor would reach into the object itself.
const isSafeKey = (key) => key !== '' && key.length <= MAX_NAME && !(key in Object.prototype) && key !== 'prototype';

const bad = (fail, path, fallback) => {
  fail(path);
  return fallback;
};

const text = (max) => (value, path, fail) => {
  if (typeof value !== 'string') return bad(fail, path, '');
  return value.length > max ? bad(fail, path, value.slice(0, max)) : value;
};

const number = (min, max, fallback = min) => (value, path, fail) => {
  if (!Number.isFinite(value)) return bad(fail, path, fallback);
  return value < min || value > max ? bad(fail, path, Math.min(Math.max(value, min), max)) : value;
};

// null and missing both mean unknown.
const nullable = (min, max) => (value, path, fail) => {
  if (value === null || value === undefined) return null;
  return Number.isFinite(value) && value >= min && value <= max ? value : bad(fail, path, null);
};

const boolean = (value, path, fail) => (typeof value === 'boolean' ? value : bad(fail, path, false));

const oneOf = (values, fallback = values[0]) => (value, path, fail) => (values.includes(value) ? value : bad(fail, path, fallback));

// One of these, or null for not said.
const choice = (values) => (value, path, fail) => {
  if (value === null || value === undefined) return null;
  return values.includes(value) ? value : bad(fail, path, null);
};

// Sport as version 2 stored it: 'some' was 1 to 3 sessions, 'much' 4 or more.
const SPORT_BEFORE = { some: 'two', much: 'more' };
const sportChoice = (value, path, fail) => choice(Object.keys(SPORT))(
  Object.hasOwn(SPORT_BEFORE, value) ? SPORT_BEFORE[value] : value, path, fail);

const isDay = (value) => /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value))
  && new Date(value).toISOString().startsWith(value);

const day = (value, path, fail) => (typeof value === 'string' && isDay(value) ? value : bad(fail, path, '1970-01-01'));

const moment = (value, path, fail) => {
  const match = typeof value === 'string' && value.length <= 40 && ISO.exec(value);
  return match && isDay(match[1]) && !Number.isNaN(Date.parse(value)) ? value : bad(fail, path, '1970-01-01T00:00:00Z');
};

const id = (value, path, fail) => (typeof value === 'string' && value.length <= MAX_ID && isSafeKey(value) ? value : bad(fail, path, ''));

const list = (check, max) => (value, path, fail) => {
  if (!Array.isArray(value)) return bad(fail, path, []);
  if (value.length > max) fail(path);
  return value.slice(0, max).map((entry, i) => check(entry, `${path}[${i + 1}]`, fail));
};

// May be left out, then `fallback()` stands in; undefined leaves the field out.
const optional = (check, fallback = () => undefined) => (value, path, fail) => (value === undefined ? fallback() : check(value, path, fail));

const record = (fields) => (value, path, fail) => {
  // One report for something that is no object at all, not one more for each of its fields.
  const report = isRecord(value) ? fail : ignore;
  if (!isRecord(value)) fail(path);
  const source = isRecord(value) ? value : {};
  const clean = {};
  for (const [key, check] of Object.entries(fields)) {
    const result = check(Object.hasOwn(source, key) ? source[key] : undefined, path ? `${path}.${key}` : key, report);
    if (result !== undefined) clean[key] = result;
  }
  return clean;
};

// An object used as a map; entries that do not pass `keep` are left out.
const map = (check, keep = () => true) => (value, path, fail) => {
  if (!isRecord(value)) return bad(fail, path, {});
  const entries = Object.entries(value);
  if (entries.length > MAX_LIST) fail(path);
  return Object.fromEntries(entries.slice(0, MAX_LIST)
    .filter(([key]) => isSafeKey(key))
    .map(([key, entry]) => [key, check(entry, `${path}.${key.slice(0, 40)}`, fail)])
    .filter(([, entry]) => keep(entry)));
};

// Only `true` is stored for these marks.
const mark = (value, path, fail) => (boolean(value ?? false, path, fail) || undefined);

// May be left out or null, and then is not there.
const maybe = (check) => (value, path, fail) => (value === null || value === undefined ? undefined : check(value, path, fail));
// Above nothing and at most `max`.
const above = (max) => (value, path, fail) => (Number.isFinite(value) && value > 0 && value <= max
  ? value : bad(fail, path, undefined));

const item = record({
  name: text(MAX_NAME),
  grams: number(0, MAX_GRAMS),
  kcal100: nullable(0, MAX_PER_100G),
  protein100: nullable(0, MAX_PER_100G),
  carbs100: nullable(0, MAX_PER_100G),
  fat100: nullable(0, MAX_PER_100G),
  from: oneOf(['hand', 'table', 'ai', 'mine', 'label', 'shared']),
  unsure: mark,
  assumed: maybe((value, path, fail) => (typeof value === 'boolean' ? value : bad(fail, path, undefined))),
  usual: mark,
  weighed: mark,
  seen: mark,
  count: maybe(above(MAX_UNITS)),
  unit: maybe((value, path, fail) => (UNITS.includes(value) ? value : bad(fail, path, undefined))),
});
const items = list(item, MAX_PARTS);

/** One ingredient from outside, rebuilt from the known fields; null if anything in it is wrong. */
export function readItem(raw) {
  let ok = true;
  const clean = item(raw, '', () => { ok = false; });
  return ok ? clean : null;
}
const portion = number(0, MAX_PORTIONS, 1);

const mealRecord = record({
  id,
  at: moment,
  source: oneOf(['photo', 'text', 'voice', 'hand', 'prepared', 'shared'], 'hand'),
  input: text(MAX_TEXT),
  name: text(MAX_NAME),
  portion,
  items,
  assumption: text(MAX_TEXT),
  state: oneOf(['waiting', 'estimated', 'checked'], 'estimated'),
  byHand: boolean,
  named: mark,
  nameOnly: mark,
  typed: mark,
  again: mark,
  favorite: boolean,
  photo: () => null,
  exact: mark,
  review: optional(record({
    before: record({ name: text(MAX_NAME), items, portion, assumption: optional(text(MAX_TEXT)) }),
    reason: text(MAX_TEXT),
  })),
});

const meal = (value, path, fail) => {
  const clean = mealRecord(value, path, fail);
  // Without its picture or recording, which are not in a backup, it alone can never be estimated.
  if (clean.state === 'waiting' && ['photo', 'voice'].includes(clean.source) && !clean.input.trim()) return { ...clean, state: 'estimated', items: [] };
  return clean;
};

const dish = record({
  id,
  name: text(MAX_NAME),
  minutes: number(0, MAX_MINUTES),
  reheats: boolean,
  items,
  steps: list(text(MAX_TEXT), MAX_PARTS),
  origin: oneOf(['starter', 'own', 'idea'], 'own'),
  why: optional(text(MAX_TEXT)),
  createdAt: optional(number(0, Number.MAX_SAFE_INTEGER)),
});

const preparedDish = record({
  id,
  dishId: text(MAX_ID),
  name: optional(text(MAX_NAME), () => ''),
  cookedAt: day,
  portions: number(0, MAX_PORTIONS),
  left: number(0, MAX_PORTIONS),
  items,
  potGrams: nullable(0, MAX_GRAMS),
  askedAt: optional(day),
  shared: mark,
  others: maybe(above(MAX_PORTIONS)),
  given: mark,
});

const words = (value, path, fail) => list(text(MAX_NAME), MAX_LIST)(value, path, fail).filter((word) => word.trim());

const share = (name) => optional(number(0, 100, DEFAULT_PROFILE.shares[name]), () => DEFAULT_PROFILE.shares[name]);
const goalFields = record({
  kcal: nullable(0, MAX_GOAL),
  protein: nullable(0, MAX_GOAL),
  direction: optional(oneOf(['lose', 'keep', 'gain'], 'keep'), () => 'keep'),
  auto: optional(oneOf([true, false]), () => true),
});
const bodyFields = record({
  sex: choice(Object.keys(SEX)),
  born: nullable(...BODY_LIMITS.born),
  height: nullable(...BODY_LIMITS.height),
  weight: nullable(...BODY_LIMITS.weight),
  work: choice(Object.keys(WORK)),
  sport: sportChoice,
});
const shareFields = record({ breakfast: share('breakfast'), lunch: share('lunch'), dinner: share('dinner') });
const dishUse = record({
  count: optional(number(0, MAX_COUNT), () => 0),
  last: optional(day),
  rating: optional(oneOf([-1, 0, 1], 0)),
});

// Entries that are no day with a plausible weight are left out.
const weights = (value, path, fail) => {
  if (!Array.isArray(value)) return bad(fail, path, []);
  if (value.length > WEIGHTS_KEPT) fail(path);
  return tidyWeights(value.filter((entry, i) => {
    const ok = isRecord(entry) && typeof entry.day === 'string' && isDay(entry.day) && isWeight(entry.kg);
    if (!ok) fail(`${path}[${i + 1}]`);
    return ok;
  }));
};

// The history of the goal; a day without a goal is one with two nulls.
const goalEntry = record({ day, kcal: nullable(0, MAX_GOAL), protein: nullable(0, MAX_GOAL) });
const goalLog = (value, path, fail) => {
  if (!Array.isArray(value)) return bad(fail, path, []);
  if (value.length > GOALS_KEPT) fail(path);
  return tidyGoalLog(value.map((entry, i) => goalEntry(entry, `${path}[${i + 1}]`, fail))
    .filter((entry) => entry.day !== '1970-01-01'));
};

// The adjustment of the goal after the entries. A wrong one is dropped, never a reason to refuse the file.
const goalFit = (value) => (isRecord(value) && Number.isInteger(value.kcal) && Math.abs(value.kcal) <= FIT_MOST
  && typeof value.day === 'string' && isDay(value.day) ? { kcal: value.kcal, day: value.day } : undefined);

// What was said of days that look incomplete (complete.js).
const dayAnswers = (value, path, fail) => {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return bad(fail, path, undefined);
  const entries = Object.entries(value);
  const good = entries.filter(([key, said]) => isDay(key) && typeof said === 'boolean');
  if (good.length < entries.length || entries.length > ANSWERS_KEPT) fail(path);
  return good.length ? tidyAnswers(Object.fromEntries(good)) : undefined;
};

const weightFields = record(Object.fromEntries(UNITS.map((unit) => [unit, maybe(above(MAX_EACH))])));
const ownFood = record({
  id,
  name: text(MAX_NAME),
  aliases: maybe(list(text(MAX_NAME), MAX_ALIASES)),
  kcal100: maybe(number(0, 900)),
  protein100: maybe(number(0, 100)),
  carbs100: maybe(number(0, 100)),
  fat100: maybe(number(0, 100)),
  units: maybe(weightFields),
});
// Without a name a food would never be found.
const ownFoods = (value, path, fail) => list(ownFood, MAX_LIST)(value, path, fail).filter((food) => normalize(food.name));

const emptyList = () => [];
const profileRecord = record({
  goal: optional(goalFields, () => ({ ...DEFAULT_PROFILE.goal })),
  body: optional(bodyFields, () => ({ ...DEFAULT_PROFILE.body })),
  weights: optional(weights, emptyList),
  goalLog: optional(goalLog, emptyList),
  // Left out unless the goal was adjusted.
  goalFit,
  // Left out until a day was answered.
  days: dayAnswers,
  likes: optional(words, emptyList),
  diet: optional(oneOf(DIETS.map(([key]) => key), 'all'), () => 'all'),
  dislikes: optional(words, emptyList),
  intolerances: optional(words, emptyList),
  pantry: optional(words, emptyList),
  dishes: optional(map(dishUse), () => ({})),
  portions: optional(map(nullable(0, MAX_GRAMS), (grams) => grams > 0), () => ({})),
  shares: optional(shareFields, () => ({ ...DEFAULT_PROFILE.shares })),
  foods: optional(ownFoods, emptyList),
  // Left out until a product was put off.
  noPack: optional(words),
});

/** A complete profile from whatever is stored; what is missing or wrong gets its default. */
export function cleanProfile(raw) {
  return profileRecord(isRecord(raw) ? raw : {}, '', ignore);
}

/** What goes into the backup file: never photos, recordings, the key, jobs or the counter. */
export function makeBackup({ meals, dishes, prepared, profile }, now) {
  return {
    app: APP,
    version: VERSION,
    createdAt: isoLocal(now),
    meals: list(meal, MAX_MEALS)(meals, '', ignore),
    dishes: list(dish, MAX_LIST)(dishes, '', ignore),
    prepared: list(preparedDish, MAX_LIST)(prepared, '', ignore),
    profile: cleanProfile(profile),
  };
}

const SECTIONS = [
  ['meals', 'Mahlzeit', meal, MAX_MEALS],
  ['dishes', 'Gericht', dish, MAX_LIST],
  ['prepared', 'Vorgekochtes', preparedDish, MAX_LIST],
];

const refuse = (error) => ({ errors: [error] });

/**
 * Reads a backup file. Errors name the place, never the content.
 * @param {string} fileText
 * @returns {{ data: { meals: object[], dishes: object[], prepared: object[], profile: object } } | { errors: string[] }}
 */
export function readBackup(fileText) {
  if (typeof fileText !== 'string' || fileText.length > MAX_FILE_CHARS) return refuse('Die Datei ist zu groß.');
  let file;
  try {
    file = JSON.parse(fileText);
  } catch {
    return refuse('Die Datei ist keine lesbare Sicherung.');
  }
  if (!isRecord(file) || file.app !== APP) return refuse('Das ist keine Sicherung von Food.');
  if (Number.isInteger(file.version) && file.version > VERSION) {
    return refuse('Diese Sicherung stammt aus einer neueren Version. Aktualisiere zuerst die App.');
  }
  if (file.version !== VERSION) return refuse('Die Version der Sicherung ist unbekannt.');

  const errors = [];
  const add = (error) => {
    if (errors.length < MAX_ERRORS) errors.push(error);
  };
  const data = {};
  for (const [key, label, check, max] of SECTIONS) {
    const entries = file[key];
    if (!Array.isArray(entries) || entries.length > max) {
      add(`${label}: Die Liste fehlt oder ist zu lang.`);
      continue;
    }
    const ids = new Set();
    data[key] = entries.map((entry, i) => {
      const clean = check(entry, '', (path) => add(`${label} ${i + 1}: ${path ? `„${path}“ ist ungültig.` : 'ungültiger Eintrag.'}`));
      if (clean.id && ids.has(clean.id)) add(`${label} ${i + 1}: doppelte Kennung.`);
      ids.add(clean.id);
      return clean;
    });
  }
  data.profile = profileRecord(file.profile, '', (path) => add(path ? `Profil: „${path}“ ist ungültig.` : 'Das Profil fehlt.'));
  return errors.length ? { errors } : { data };
}

/** The file name, with the local day. */
export function backupName(now) {
  return `food-sicherung-${dayKey(now)}.json`;
}
