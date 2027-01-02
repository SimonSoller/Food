// What is often eaten at this time of day, to be entered again with one tap („Wie immer?“). Read from the stored meals
// alone: nothing is asked and nothing is stored. „The same“ is looser than for „nochmal wie …“ (days.js): the same set
// of ingredients, whatever the name, the grams and the values, as those vary from day to day. Copies made with
// „nochmal“ count, as eating it again is the habit here.
import { addDays, dayKey, isLogged } from './days.js';
import { normalize } from './foods.js';

/** How far back a habit is looked for, without today. */
export const WINDOW_DAYS = 28;
/** It was eaten on at least this many days … */
export const MIN_DAYS = 4;
/** … and on this share of the days with entries, of all of them or of those like today (weekday or weekend). */
export const MIN_SHARE = 1 / 3;
/** How far from the present time of day, either way. */
export const NEAR_MINUTES = 120;
/** After an entry that is no habit of its time, what was due has most likely been eaten. */
export const QUIET_MINUTES = 90;
export const MAX_OFFERS = 2;

// Their stock has a card of its own. A meal from food that was given counts as 'shared', like any shared meal.
const OWN_CARD = new Set(['prepared', 'shared']);
const DAY_MINUTES = 24 * 60;

const minuteOfDay = (date) => date.getHours() * 60 + date.getMinutes();
const isWeekend = (key) => [0, 6].includes(new Date(`${key}T00:00:00Z`).getUTCDay());

/**
 * The day whose present time of day a meal belongs to, or null if it is too far from that time. Past midnight it is
 * the neighbouring day: 23:50 belongs to the 00:10 that follows it.
 */
function occurrence(at, nowMinute) {
  const date = new Date(at);
  let apart = minuteOfDay(date) - nowMinute;
  let shift = 0;
  if (apart > DAY_MINUTES / 2) [apart, shift] = [apart - DAY_MINUTES, 1];
  else if (apart < -DAY_MINUTES / 2) [apart, shift] = [apart + DAY_MINUTES, -1];
  return Math.abs(apart) <= NEAR_MINUTES ? addDays(dayKey(date), shift) : null;
}

const contentOf = (meal) => JSON.stringify([...new Set(meal.items.map((item) => normalize(item.name)))].sort());

// What is eaten often enough at the time of day of `now`, by content.
function habitsAt(meals, now) {
  const today = dayKey(now);
  const first = addDays(today, -WINDOW_DAYS);
  const nowMinute = minuteOfDay(now);
  const within = (day) => day >= first && day < today;

  const logged = new Set();
  const habits = new Map();
  for (const meal of meals) {
    if (!isLogged(meal)) continue;
    const day = dayKey(meal.at);
    if (within(day)) logged.add(day);
    const due = occurrence(meal.at, nowMinute);
    if (OWN_CARD.has(meal.source) || due === null || !within(due)) continue;
    const key = contentOf(meal);
    const habit = habits.get(key) ?? { days: new Set(), meal };
    habit.days.add(due);
    if (Date.parse(meal.at) > Date.parse(habit.meal.at)) habit.meal = meal;
    habits.set(key, habit);
  }

  const alike = (days) => [...days].filter((day) => isWeekend(day) === isWeekend(today));
  const often = (days, of) => days >= MIN_DAYS && days >= MIN_SHARE * of;
  const loggedAlike = alike(logged).length;
  return new Map([...habits].filter(([, { days }]) =>
    often(days.size, logged.size) || often(alike(days).length, loggedAlike)));
}

/**
 * At most MAX_OFFERS habits for `now`, the most usual first, each as its newest meal.
 * @param {import('./types.js').Meal[]} meals
 * @param {Date} now
 * @param {string[]} [hidden] ids of meals that are not to be offered today, nor anything the same as them
 * @param {string[]} [offered] names that are offered elsewhere today (the week plan), not offered here
 * @returns {{ meal: import('./types.js').Meal, days: number }[]}
 */
export function usualMeals(meals, now, hidden = [], offered = []) {
  const quiet = QUIET_MINUTES * 60_000;
  // Coffee after the usual breakfast says nothing against it; anything else that was just entered does.
  const usual = (meal) => isLogged(meal) && habitsAt(meals, new Date(meal.at)).has(contentOf(meal));
  if (meals.some((meal) => Math.abs(now - Date.parse(meal.at)) < quiet && !usual(meal))) return [];

  const today = dayKey(now);
  const nowMinute = minuteOfDay(now);
  const skip = new Set(meals
    .filter((meal) => hidden.includes(meal.id) || dayKey(meal.at) === today || occurrence(meal.at, nowMinute) === today)
    .map(contentOf));
  const names = new Set(offered.map(normalize));
  return [...habitsAt(meals, now)]
    .filter(([key, { meal }]) => !skip.has(key) && !names.has(normalize(meal.name)))
    .map(([, { meal, days }]) => ({ meal, days: days.size }))
    .sort((a, b) => b.days - a.days || Date.parse(b.meal.at) - Date.parse(a.meal.at))
    .slice(0, MAX_OFFERS);
}
