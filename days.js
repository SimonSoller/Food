// Days and weeks of the meal list. A day is a key 'YYYY-MM-DD' in local time.
import { normalize } from './foods.js';
import { sums } from './nutrition.js';

const REPEATABLE_LIMIT = 20;
const DAY_MS = 86_400_000;

const two = (n) => String(n).padStart(2, '0');
const time = (meal) => Date.parse(meal.at);
const byTime = (a, b) => time(a) - time(b);
const newestFirst = (meals) => [...meals].sort((a, b) => time(b) - time(a));

/** The local day of a Date or an ISO text. @param {Date | string} date */
export function dayKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** @param {string} key @param {number} n may be negative */
export function addDays(key, n) {
  // Counted in UTC, where every day has 24 hours.
  return new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** ISO text with the local offset. @param {Date} date */
export function isoLocal(date) {
  const offset = -date.getTimezoneOffset();
  const size = Math.abs(offset);
  return `${dayKey(date)}T${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`
    + `${offset < 0 ? '-' : '+'}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

/** A new id. @param {string} prefix */
export function newId(prefix) {
  // randomUUID exists only in secure contexts, not on a plain http address in the home network.
  const unique = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${unique}`;
}

/** The meals of one day, earliest first. */
export function mealsOf(meals, key) {
  return meals.filter((meal) => dayKey(meal.at) === key).sort(byTime);
}

// How far back a day without any meal is looked for.
const EMPTY_DAY_REACH = 7;

/** The day somebody most likely forgot: the newest before today with nothing entered, else yesterday. */
export function emptyDay(meals, now) {
  const today = dayKey(now);
  const used = new Set(meals.map((meal) => dayKey(meal.at)));
  for (let back = 1; back <= EMPTY_DAY_REACH; back += 1) {
    const day = addDays(today, -back);
    if (!used.has(day)) return day;
  }
  return addDays(today, -1);
}

function byDay(meals) {
  const days = new Map();
  for (const meal of [...meals].sort(byTime)) {
    const key = dayKey(meal.at);
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(meal);
  }
  return days;
}

function totals(meals) {
  let kcal = 0;
  let protein = 0;
  for (const meal of meals) {
    if (meal.state === 'waiting') continue;
    const sum = sums(meal.items, meal.portion);
    kcal += sum.kcal;
    protein += sum.protein;
  }
  return { kcal, protein };
}

/** Days with meals, newest first; `waiting` counts the meals that are not estimated yet. */
export function dayList(meals) {
  return [...byDay(meals)].sort(([a], [b]) => b.localeCompare(a)).map(([day, list]) => ({
    day, meals: list, ...totals(list), waiting: list.filter((meal) => meal.state === 'waiting').length,
  }));
}

export const monday = (key) => addDays(key, -((new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7));

// A meal without ingredients (a photo that got lost) says nothing about what was eaten.
export const isLogged = (meal) => meal.state !== 'waiting' && meal.items.length > 0;

/**
 * Averages over the logged days of each week (Monday to Sunday), newest first. Today is unfinished and left out,
 * unless it is the only logged day of its week: that entry has `partial: true`.
 */
export function weekAverages(meals, now) {
  const today = dayKey(now);
  const weeks = new Map();
  for (const [day, list] of byDay(meals)) {
    if (!list.some(isLogged)) continue;
    const from = monday(day);
    if (!weeks.has(from)) weeks.set(from, []);
    weeks.get(from).push({ day, ...totals(list) });
  }
  return [...weeks].sort(([a], [b]) => b.localeCompare(a)).map(([from, all]) => {
    const finished = all.filter(({ day }) => day !== today);
    const used = finished.length ? finished : all;
    const average = (name) => used.reduce((sum, day) => sum + day[name], 0) / used.length;
    return {
      from, to: addDays(from, 6), days: used.length, kcal: average('kcal'), protein: average('protein'),
      ...(!finished.length && { partial: true }),
    };
  });
}

// The same name with the same ingredients, in any order.
function sameness(meal) {
  const items = meal.items.map((item) => JSON.stringify([normalize(item.name), item.grams, item.kcal100, item.protein100]));
  return JSON.stringify([normalize(meal.name), ...items.sort()]);
}

function distinct(meals) {
  const found = new Map();
  for (const meal of newestFirst(meals.filter(isLogged))) {
    const key = sameness(meal);
    if (!found.has(key)) found.set(key, meal);
  }
  return [...found.values()];
}

/** Earlier meals for „nochmal wie …“, each only once, newest first. */
export function repeatables(meals, limit = REPEATABLE_LIMIT) {
  return distinct(meals).slice(0, limit);
}

/** The favorite meals, each only once, newest first. */
export function favorites(meals) {
  return distinct(meals.filter((meal) => meal.favorite));
}

/**
 * The same meal again, eaten `now`. It is no favorite itself, so that the favorites stay distinct; `again` marks the
 * copy, which says nothing new about what is eaten often (tablereport.js).
 */
export function repeat(meal, now) {
  // A copy is no longer the planned meal: it must not count as that one.
  const { review, planned, ...rest } = meal;
  return {
    ...rest, id: newId('m'), at: isoLocal(now), items: meal.items.map((item) => ({ ...item })),
    state: meal.state === 'waiting' ? 'estimated' : meal.state, favorite: false, photo: null, again: true,
  };
}
