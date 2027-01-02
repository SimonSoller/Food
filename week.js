// A week of meals, planned outside the app and loaded as a file (plan.md, chapter 7a). Both people of a household
// load the same file; each phone knows who it belongs to (`me`). Pure: reading the file, what is done, batches.
import {
  above, boolean, day as dayCheck, filled, id, isRecord, item, list, map, mark, maybe, number, oneOf, optional, record,
  text,
} from './checks.js';
import { addDays, dayKey, isoLocal, newId } from './days.js';
import { normalize } from './foods.js';
import { isCounted } from './units.js';

const APP = 'food';
const KIND = 'week';
const VERSION = 1;
const MAX_ERRORS = 5;
const MAX_FILE_CHARS = 2_000_000;
export const MAX_DAYS = 14;
export const MAX_WEEKS = 8;
const MAX_NAME = 80;
const MAX_STEP = 1_000;
export const MAX_OWN = 200;
export const SLOTS = ['breakfast', 'lunch', 'snack', 'dinner'];
// When a meal of a past day is taken to have been eaten.
const SLOT_TIMES = { breakfast: '08:00', lunch: '12:30', snack: '16:00', dinner: '19:00' };
export const SHELVES = ['produce', 'chilled', 'frozen', 'bakery', 'dry', 'other'];

const emptyList = () => [];

const person = record({ id, name: filled(MAX_NAME) });
const portion = record({ name: maybe(filled(MAX_NAME)), items: list(item, 50) });
const dish = record({
  id,
  name: filled(MAX_NAME),
  minutes: optional(number(0, 10_000), () => 0),
  steps: optional(list(filled(MAX_STEP), 50), emptyList),
  portions: map(portion),
});
const planned = record({ slot: oneOf(SLOTS), dish: id, cook: maybe(dayCheck) });
const dayRecord = record({
  day: dayCheck,
  notes: optional(list(filled(300), 10), emptyList),
  meals: optional(list(planned, 12), emptyList),
});
const good = record({
  name: filled(MAX_NAME),
  shelf: oneOf(SHELVES),
  items: maybe(list(filled(MAX_NAME), 50)),
  each: maybe(above(100_000)),
  factor: maybe(above(20)),
  unit: maybe(oneOf(['ml'])),
  home: mark,
  first: mark,
});
const extra = record({
  name: filled(MAX_NAME), amount: maybe(text(MAX_NAME)), shelf: oneOf(SHELVES), day: maybe(dayCheck),
});

const fields = record({
  name: filled(MAX_NAME),
  start: dayCheck,
  people: list(person, 2),
  dishes: list(dish, 100),
  days: list(dayRecord, MAX_DAYS),
  shopping: optional(list(dayCheck, MAX_DAYS), emptyList),
  goods: optional(list(good, 500), emptyList),
  extras: optional(list(extra, 100), emptyList),
});

const LABELS = { people: 'Person', dishes: 'Gericht', days: 'Tag', shopping: 'Einkaufstag', goods: 'Einkaufsregel', extras: 'Extra' };

// „Gericht 2: „portions.a.items[1].grams“ ist ungültig.“ The content is never named.
function place(path) {
  const found = /^(\w+)\[(\d+)\]\.?(.*)$/.exec(path);
  if (!found || !LABELS[found[1]]) return path ? `„${path}“ ist ungültig.` : 'Ungültiger Aufbau.';
  const [, key, n, rest] = found;
  return `${LABELS[key]} ${n}: ${rest ? `„${rest}“ ist ungültig.` : 'ungültiger Eintrag.'}`;
}

// What the fields cannot see by themselves.
function references(plan, report) {
  const persons = new Set();
  plan.people.forEach((one, i) => {
    if (persons.has(one.id)) report(`Person ${i + 1}: doppelte Kennung.`);
    persons.add(one.id);
  });
  if (!plan.people.length) report('Person: Es fehlt mindestens eine Person.');
  const dishes = new Map();
  plan.dishes.forEach((entry, i) => {
    if (dishes.has(entry.id)) report(`Gericht ${i + 1}: doppelte Kennung.`);
    dishes.set(entry.id, entry);
    const portions = Object.entries(entry.portions);
    if (!portions.length) report(`Gericht ${i + 1}: keine Portion.`);
    for (const [who, one] of portions) {
      if (!persons.has(who)) report(`Gericht ${i + 1}: Portion für eine unbekannte Person.`);
      if (!one.items.length || one.items.some((item) => !normalize(item.name))) {
        report(`Gericht ${i + 1}: Eine Portion braucht Zutaten mit Namen.`);
      }
    }
  });
  const within = (day, from, to) => day >= from && day <= to;
  const days = new Set();
  plan.days.forEach((entry, i) => {
    if (!within(entry.day, plan.start, addDays(plan.start, MAX_DAYS - 1))) report(`Tag ${i + 1}: Der Tag liegt außerhalb der Woche.`);
    if (days.has(entry.day)) report(`Tag ${i + 1}: Der Tag kommt doppelt vor.`);
    days.add(entry.day);
    entry.meals.forEach((meal, n) => {
      const where = `Tag ${i + 1}, Mahlzeit ${n + 1}`;
      if (!dishes.has(meal.dish)) report(`${where}: unbekanntes Gericht.`);
      if (meal.cook && !within(meal.cook, addDays(entry.day, -7), entry.day)) report(`${where}: Kochtag passt nicht.`);
    });
  });
  if (!plan.days.length) report('Tag: Es fehlt mindestens ein Tag.');
  const shopping = new Set();
  plan.shopping.forEach((day, i) => {
    if (!within(day, addDays(plan.start, -MAX_DAYS), addDays(plan.start, MAX_DAYS - 1))) report(`Einkaufstag ${i + 1}: außerhalb der Woche.`);
    if (shopping.has(day)) report(`Einkaufstag ${i + 1}: doppelt.`);
    shopping.add(day);
  });
  const names = new Set();
  const bought = new Set();
  plan.goods.forEach((entry, i) => {
    const name = normalize(entry.name);
    if (names.has(name)) report(`Einkaufsregel ${i + 1}: Name doppelt.`);
    names.add(name);
    for (const item of new Set((entry.items ?? [entry.name]).map(normalize))) {
      if (bought.has(item)) report(`Einkaufsregel ${i + 1}: Eine Zutat steht in zwei Regeln.`);
      bought.add(item);
    }
  });
  plan.extras.forEach((entry, i) => {
    if (entry.day && !within(entry.day, addDays(plan.start, -MAX_DAYS), addDays(plan.start, MAX_DAYS - 1))) {
      report(`Extra ${i + 1}: Der Tag liegt außerhalb der Woche.`);
    }
  });
}

// The plan rebuilt from the known fields; every problem goes to report().
function checkPlan(raw, report) {
  if (!isRecord(raw)) {
    report('Ungültiger Aufbau.');
    return null;
  }
  let sound = true;
  const clean = fields(raw, '', (path) => { sound = false; report(place(path)); });
  // The cross checks need the shapes to be right.
  if (!sound) return null;
  clean.days.sort((a, b) => a.day.localeCompare(b.day));
  clean.shopping.sort();
  references(clean, report);
  return { app: APP, kind: KIND, version: VERSION, ...clean };
}

const refuse = (error) => ({ errors: [error] });

/**
 * Reads a week file. Errors name the place, never the content.
 * @param {string} fileText
 * @returns {{ data: object } | { errors: string[] }}
 */
export function readWeek(fileText) {
  if (typeof fileText !== 'string' || fileText.length > MAX_FILE_CHARS) return refuse('Die Datei ist zu groß.');
  let file;
  try {
    file = JSON.parse(fileText);
  } catch {
    return refuse('Die Datei ist kein lesbarer Wochenplan.');
  }
  if (!isRecord(file) || file.app !== APP || file.kind !== KIND) return refuse('Das ist kein Wochenplan für Food.');
  if (Number.isInteger(file.version) && file.version > VERSION) {
    return refuse('Dieser Wochenplan stammt aus einer neueren Version. Aktualisiere zuerst die App.');
  }
  if (file.version !== VERSION) return refuse('Die Version des Wochenplans ist unbekannt.');
  const errors = [];
  const data = checkPlan(file, (error) => {
    if (errors.length < MAX_ERRORS && !errors.includes(error)) errors.push(error);
  });
  return errors.length ? { errors } : { data };
}

/** The file that is handed on: the plan alone, never who this phone belongs to or what is ticked. */
export const writeWeek = (plan) => JSON.stringify(plan, null, 1);
export const weekFileName = (plan) => `food-woche-${plan.start}.json`;

/* What is stored ----------------------------------------------------------------------------------------------- */

const planCheck = (value, path, fail) => {
  let ok = true;
  const clean = checkPlan(value, () => { ok = false; });
  if (!ok || !clean) fail(path);
  return ok && clean ? clean : { start: '', people: [], dishes: [], days: [], shopping: [], goods: [], extras: [] };
};
const marks = map(boolean, (value) => value === true);
const ownThing = record({ id, name: filled(MAX_NAME), done: boolean });
const weekRecord = record({
  plan: planCheck,
  me: id,
  ticked: optional(marks, () => ({})),
  own: optional(list(ownThing, MAX_OWN), emptyList),
  skipped: optional(marks, () => ({})),
});

/** One week as it is stored and backed up: { plan, me, ticked, own, skipped }. A check as in checks.js. */
export function storedWeek(value, path, fail) {
  const clean = weekRecord(value, path, fail);
  if (clean.plan.start && !clean.plan.people.some((one) => one.id === clean.me)) fail(`${path}.me`);
  return clean;
}

/** What is stored, without what cannot be used. */
export function cleanWeeks(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    let ok = true;
    const clean = storedWeek(entry, '', () => { ok = false; });
    return ok ? [clean] : [];
  }).slice(-MAX_WEEKS);
}

/* The weeks --------------------------------------------------------------------------------------------------- */

const byStart = (a, b) => a.plan.start.localeCompare(b.plan.start);
export const lastDay = (plan) => plan.days.at(-1).day;
/** The first day that has something to do: cooking may lie before the week. */
export const firstDay = (plan) => plan.days.reduce((first, { meals }) => meals.reduce(
  (low, meal) => (meal.cook && meal.cook < low ? meal.cook : low), first), plan.start);
const holds = (plan, day) => firstDay(plan) <= day && day <= lastDay(plan);

/** The week that today belongs to, by its own days before cooking days before it; else null. */
export function weekForToday(weeks, today) {
  const sorted = [...weeks].sort(byStart);
  return sorted.find(({ plan }) => plan.start <= today && today <= lastDay(plan))
    ?? sorted.find(({ plan }) => holds(plan, today)) ?? null;
}

/** The week to show: the chosen one, else the one of today, else the next, else the last. */
export function shownWeek(weeks, today, chosen = null) {
  const sorted = [...weeks].sort(byStart);
  return sorted.find(({ plan }) => plan.start === chosen) ?? weekForToday(sorted, today)
    ?? sorted.find(({ plan }) => plan.start > today) ?? sorted.at(-1) ?? null;
}

/**
 * What the stored weeks have for `day`, in the order of the weeks: notes, cooking and this phone's meals. A new week
 * is cooked for while the old one still runs, so notes and cooking come from all of them; where two plan meals for
 * the day, those of the later start count.
 */
export function planFor(weeks, day) {
  const sorted = [...weeks].sort(byStart);
  const mine = (week) => entriesFor(week).filter((entry) => entry.day === day);
  const eating = sorted.filter((week) => mine(week).length).at(-1);
  return {
    notes: sorted.flatMap((week) => (week.plan.days.find((one) => one.day === day)?.notes ?? [])
      .map((note) => ({ week, note }))),
    cooking: sorted.flatMap((week) => cookingOn(week.plan, day).map((batch) => ({ week, batch }))),
    meals: eating ? mine(eating).map((entry) => ({ week: eating, entry })) : [],
  };
}

/** Who this phone most likely is in `plan`: the name in the week before it, or null. */
export function presetPerson(weeks, plan) {
  if (plan.people.length === 1) return plan.people[0].id;
  for (const week of [...weeks].sort(byStart).reverse()) {
    const name = week.plan.people.find((one) => one.id === week.me)?.name;
    const found = name && plan.people.find((one) => normalize(one.name) === normalize(name));
    if (found) return found.id;
  }
  return null;
}

/**
 * The weeks with this one. The one with the same start is replaced: what was ticked and added stays, what was
 * skipped only where the meal is still the same. The oldest go beyond MAX_WEEKS, never the new one.
 */
export function addWeek(weeks, plan, me) {
  const before = weeks.find((week) => week.plan.start === plan.start);
  const same = (key) => {
    const [day, slot, n] = key.split('|');
    const dishAt = (p) => p.days.find((one) => one.day === day)?.meals[n];
    const [was, is] = [dishAt(before.plan), dishAt(plan)];
    return !!is && is.slot === slot && is.dish === was?.dish;
  };
  const week = {
    plan, me,
    ticked: before?.ticked ?? {},
    own: before?.own ?? [],
    skipped: before ? Object.fromEntries(Object.entries(before.skipped).filter(([key]) => same(key))) : {},
  };
  const others = weeks.filter((one) => one.plan.start !== plan.start).sort(byStart);
  return [...others.slice(Math.max(0, others.length - (MAX_WEEKS - 1))), week].sort(byStart);
}

/** The weeks with `week` in place of the one with the same start. */
export const withWeek = (weeks, week) => weeks.map((one) => (one.plan.start === week.plan.start ? week : one));

/* The meals of a week ------------------------------------------------------------------------------------------ */

/** Every planned meal, by day and time of day. `n` is its place in the day of the file. */
export function entriesOf(plan) {
  const dishes = new Map(plan.dishes.map((one) => [one.id, one]));
  return plan.days.flatMap(({ day, meals }) => meals
    .map((meal, n) => ({ day, slot: meal.slot, n, dish: dishes.get(meal.dish), cook: meal.cook ?? day }))
    .sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot) || a.n - b.n));
}

export const entryAt = (plan, day, n) => entriesOf(plan).find((entry) => entry.day === day && entry.n === n) ?? null;
export const entryKey = ({ day, slot, n }) => `${day}|${slot}|${n}`;
export const portionOf = (entry, me) => entry.dish.portions[me] ?? null;
export const nameFor = (entry, me) => portionOf(entry, me)?.name ?? entry.dish.name;
/** The meals of this phone's person, those without a portion for them left out. */
export const entriesFor = (week) => entriesOf(week.plan).filter((entry) => portionOf(entry, week.me));

/** The entered meal of a planned one, or undefined: done is read from the meals, so that deleting offers it again. */
export const mealOf = (meals, week, { day, n }) => meals.find((meal) => meal.planned
  && meal.planned.week === week.plan.start && meal.planned.day === day && meal.planned.n === n);

/** Neither entered nor left out. */
export const isOpen = (meals, week, entry) => !week.skipped[entryKey(entry)] && !mealOf(meals, week, entry);

/** Whether every meal of this phone's person on `day` is eaten or left out, and there is one. */
export function dayDone(meals, week, day) {
  const entries = entriesFor(week).filter((entry) => entry.day === day);
  return entries.length > 0 && !entries.some((entry) => isOpen(meals, week, entry));
}

/**
 * A planned meal as it is entered: an ordinary meal with a copy of the person's ingredients, never asked about. One of
 * a past day is entered on that day, at the usual time of its slot.
 */
export function plannedMeal(week, entry, { portion = 1, now }) {
  const mine = portionOf(entry, week.me);
  const at = entry.day < dayKey(now) ? new Date(`${entry.day}T${SLOT_TIMES[entry.slot]}`) : now;
  return {
    id: newId('m'), at: isoLocal(at), source: 'planned', input: '', name: nameFor(entry, week.me), portion,
    // Values typed in by whoever wrote the file are not the person's own.
    items: mine.items.map((item) => ({ ...item, ...(item.from === 'hand' && { from: 'shared' }) })),
    assumption: '', state: 'checked', byHand: false, favorite: false, photo: null,
    planned: { week: week.plan.start, day: entry.day, slot: entry.slot, n: entry.n },
  };
}

/* Cooking ------------------------------------------------------------------------------------------------------ */

const portionsOf = (plan, entry) => plan.people.filter((one) => entry.dish.portions[one.id]).length;

/** What is cooked in one go: the same dish on the same cooking day. */
export function batchOf(plan, entry) {
  const entries = entriesOf(plan).filter((one) => one.dish.id === entry.dish.id && one.cook === entry.cook);
  return {
    dish: entry.dish, cook: entry.cook, entries,
    days: [...new Set(entries.map((one) => one.day))],
    portions: entries.reduce((sum, one) => sum + portionsOf(plan, one), 0),
  };
}

/** The batches cooked on `day` for a later day, in the order of the plan. */
export function cookingOn(plan, day) {
  const found = new Map();
  for (const entry of entriesOf(plan)) {
    if (entry.cook !== day || found.has(entry.dish.id)) continue;
    const batch = batchOf(plan, entry);
    if (batch.days.some((eaten) => eaten > day)) found.set(entry.dish.id, batch);
  }
  return [...found.values()];
}

// Two parts of one ingredient: the count stays while both are said in the same unit.
function plus(sum, { grams, count, unit }) {
  const counted = isCounted(count, unit);
  if (!sum) return { grams, ...(counted && { count, unit }) };
  const same = counted && sum.unit === unit;
  return { grams: sum.grams + grams, ...(same && { count: sum.count + count, unit }) };
}

/**
 * The ingredients of a batch, matched by name over the people: `total` is what is cooked, `per` one portion of each
 * person (null where it is not in theirs). Each is { grams, count?, unit? }.
 */
export function recipeRows(plan, batch) {
  const rows = new Map();
  const add = (item) => {
    const key = normalize(item.name);
    if (!rows.has(key)) rows.set(key, { key, name: item.name, total: null, per: {} });
    return rows.get(key);
  };
  for (const { id: who } of plan.people) {
    for (const item of batch.dish.portions[who]?.items ?? []) {
      const row = add(item);
      row.per[who] = plus(row.per[who], item);
    }
  }
  for (const entry of batch.entries) {
    for (const { id: who } of plan.people) {
      for (const item of entry.dish.portions[who]?.items ?? []) {
        const row = add(item);
        row.total = plus(row.total, item);
      }
    }
  }
  return [...rows.values()].map((row) => ({
    ...row, per: Object.fromEntries(plan.people.map(({ id: who }) => [who, row.per[who] ?? null])),
  }));
}
