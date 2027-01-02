// What the week plan offers (week.js): the group „Geplant“ on „Heute“, entering a planned meal or leaving it out, and
// what the views of the week share.
import { dayKey } from '../days.js';
import { recipePart } from '../nav.js';
import { MAX_PORTION, PORTIONS, sums } from '../nutrition.js';
import { portionsText } from '../prepared.js';
import {
  dayDone, entryAt, entryKey, isOpen, mealOf, nameFor, planFor, plannedMeal, portionOf, shownWeek, withWeek,
} from '../week.js';
import { weekToShop } from '../shopping.js';
import { h, openSheet, toast } from './dom.js';
import { amounts, chevron } from './parts.js';
import { amountStepper } from './stepper.js';

/** @typedef {import('../types.js').App} App */

export const SLOT_LABELS = { breakfast: 'Frühstück', lunch: 'Mittag', snack: 'Snack', dinner: 'Abend' };

const at = (key) => new Date(`${key}T12:00`);
const long = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short' });
const fullWeekday = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });
const dayMonth = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });

/** „Montag, 1. Februar“; the day and its month stay together when the line wraps. */
export const longDayName = (key) => long.format(at(key)).replace('. ', '.\u00a0');
/** „Mo“ */
export const weekdayName = (key) => weekday.format(at(key)).replace('.', '');
/** „Mo 1.2.“ */
export const shortDayName = (key) => `${weekdayName(key)} ${at(key).getDate()}.${at(key).getMonth() + 1}.`;
/** „1.–7. Februar“ or „30. Januar bis 5. Februar“ */
export function rangeName(from, to) {
  if (from === to) return dayMonth.format(at(from));
  if (from.slice(0, 7) === to.slice(0, 7)) return `${at(from).getDate()}.–${dayMonth.format(at(to))}`;
  return `${dayMonth.format(at(from))} bis ${dayMonth.format(at(to))}`;
}

/* The week that is shown in „Essen“ ----------------------------------------------------------------------------- */

// A week chosen by hand, or just loaded, holds for the rest of that day.
let chosen = null; // { start, on }

export const chooseWeek = (start) => { chosen = { start, on: dayKey(new Date()) }; };
const chosenStart = () => (chosen?.on === dayKey(new Date()) ? chosen.start : null);
export const currentWeek = (app) => shownWeek(app.state.weeks, dayKey(new Date()), chosenStart());
export const shopWeek = (app) => weekToShop(app.state.weeks, dayKey(new Date()), chosenStart());
export const findWeek = (app, start) => app.state.weeks.find((week) => week.plan.start === start);

/** Its name and dates, with arrows where there are several. */
export function weekHead(app, week) {
  const starts = app.state.weeks.map((one) => one.plan.start).sort();
  const index = starts.indexOf(week.plan.start);
  const arrow = (label, sign, to) => starts.length > 1 && h('button', {
    type: 'button', class: 'btn step week-arrow', 'aria-label': label, disabled: to === undefined,
    onclick: () => {
      chooseWeek(to);
      app.render();
    },
  }, sign);
  return h('div', { class: 'week-head', 'data-key': 'head' },
    arrow('Frühere Woche', '‹', starts[index - 1]),
    h('div', { class: 'week-title' },
      h('h2', null, week.plan.name),
      h('p', { class: 'muted' }, rangeName(week.plan.start, week.plan.days.at(-1).day))),
    arrow('Spätere Woche', '›', starts[index + 1]));
}

/** Stores the week with this change of the newest one. */
export function changeWeek(app, start, change) {
  const week = findWeek(app, start);
  if (!week) return;
  app.put('weeks', withWeek(app.state.weeks, change(week)));
  app.render();
}

/* Entering and leaving out -------------------------------------------------------------------------------------- */

// A tap right after another one is not meant where it is the same row again (a double tap), or where rows have just
// moved under the finger. Another row of a list that stayed in place counts.
const DOUBLE_TAP_MS = 500;
const taps = new Map(); // row -> time of its last tap
let latest = -Infinity; // the tap accepted last
let movedBy = -Infinity; // the tap after which rows moved

/** Whether this tap on the row `what` counts. */
export function tapped(e, what) {
  if (e.timeStamp - movedBy < DOUBLE_TAP_MS || e.timeStamp - (taps.get(what) ?? -Infinity) < DOUBLE_TAP_MS) return false;
  taps.set(what, e.timeStamp);
  latest = e.timeStamp;
  return true;
}

/** Rows moved because of the last tap: a day folded or unfolded, or a row left „Geplant“. */
export const rowsMoved = () => { movedBy = latest; };

export const rowOf = (start, entry) => `${start}|${entryKey(entry)}`;

/** Enters a planned meal; „Rückgängig“ takes it out again, so that it is offered anew. */
export async function enterPlanned(app, start, { day, n }, portion = 1) {
  // Another tab may have entered it meanwhile, and of a double tap only the first finds it open.
  await app.catchUp();
  const week = findWeek(app, start);
  const entry = week && entryAt(week.plan, day, n);
  if (!entry || !portionOf(entry, week.me) || mealOf(app.state.meals, week, entry)) {
    app.render();
    return;
  }
  const now = new Date();
  const today = dayKey(now);
  const done = dayDone(app.state.meals, week, day);
  const meal = plannedMeal(week, entry, { portion, now });
  // Eaten after all: it is not left out any more.
  const key = entryKey(entry);
  const skipped = !!week.skipped[key];
  if (skipped) setSkipped(app, start, key, false);
  app.saveMeal(meal);
  // On „Heute“ the row leaves; in „Woche“ the day may fold.
  if (app.state.tab === 'today' || dayDone(app.state.meals, findWeek(app, start), day) !== done) rowsMoved();
  // A past day gets it; one to come was eaten early, today.
  const words = [portion !== 1 && portionsText(portion), day < today && `für ${fullWeekday.format(at(day))}`,
    day > today && 'für heute', 'eingetragen'].filter(Boolean).join(' ');
  toast(words[0].toUpperCase() + words.slice(1), {
    label: 'Rückgängig',
    run: () => {
      app.removeMeal(meal.id);
      if (skipped) setSkipped(app, start, key, true);
    },
  });
}

/** Takes the entered meal of a planned one out again; „Rückgängig“ brings back the very same record. */
export async function removePlanned(app, start, { day, n }) {
  await app.catchUp();
  const week = findWeek(app, start);
  const meal = week && mealOf(app.state.meals, week, { day, n });
  if (!meal) {
    app.render();
    return;
  }
  const done = dayDone(app.state.meals, week, day);
  app.deleteMeal(meal.id, 'Ausgetragen');
  if (dayDone(app.state.meals, week, day) !== done) rowsMoved();
}

/** Brings today of „Woche“ into view if it is not, below the top bar. Once on opening, never on a redraw. */
export function showToday() {
  const main = document.getElementById('main');
  const day = main.querySelector('.week-day.today');
  if (!day) return;
  const view = main.getBoundingClientRect();
  const box = day.getBoundingClientRect();
  if (box.bottom <= view.bottom - (parseFloat(getComputedStyle(main).paddingBottom) || 0)) return;
  main.scrollTop += box.top - view.top - document.getElementById('top-bar').offsetHeight - 8;
}

const setSkipped = (app, start, key, on) => changeWeek(app, start, (week) => {
  const { [key]: gone, ...rest } = week.skipped;
  return { ...week, skipped: on ? { ...rest, [key]: true } : rest };
});

/** „Heute nicht“, with „Rückgängig“. */
export async function skipPlanned(app, start, entry) {
  await app.catchUp();
  const week = findWeek(app, start);
  if (!week) return;
  const key = entryKey(entry);
  setSkipped(app, start, key, true);
  toast('Weggelassen', { label: 'Rückgängig', run: () => setSkipped(app, start, key, false) });
}

export const unskipPlanned = (app, start, entry) => setSkipped(app, start, entryKey(entry), false);

/** Another amount than one portion. */
export function plannedAmount(app, start, entry, done = () => {}) {
  let amount = 1;
  openSheet(nameFor(entry, findWeek(app, start).me), (sheet) => {
    const take = (portion) => {
      sheet.close();
      enterPlanned(app, start, entry, portion).then(done);
    };
    return [
      h('div', { class: 'rows', 'data-key': 'amounts' }, PORTIONS.map((portion) => h('button', {
        type: 'button', class: 'nav-row action', 'data-key': String(portion), onclick: () => take(portion),
      }, `${portionsText(portion)} gegessen`))),
      h('div', { class: 'portion', 'data-key': 'exact' },
        amountStepper({ value: amount, max: MAX_PORTION, change: (next) => { amount = next; sheet.redraw(); } }),
        h('button', { type: 'button', class: 'btn primary', onclick: () => take(amount) }, `${portionsText(amount)} eintragen`)),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen')),
    ];
  });
}

/* Rows ---------------------------------------------------------------------------------------------------------- */

export const openRecipe = (app, start, entry) => app.nav.open({ detail: recipePart(start, entry) });

/** Cooking ahead, on the day it is done. */
export function cookRow(app, week, batch) {
  const [first] = batch.entries;
  return h('button', {
    type: 'button', class: 'nav-row cook-row', 'data-key': `cook-${week.plan.start}-${batch.dish.id}`,
    onclick: () => openRecipe(app, week.plan.start, first),
  },
  h('span', { class: 'row-label' },
    h('span', { class: 'meal-name' }, `Vorkochen: ${batch.dish.name}`),
    h('small', { class: 'muted' }, portionsText(batch.portions))),
  chevron());
}

export const noteLine = (note, key) => h('p', { class: 'plan-note muted', 'data-key': `note-${key}` }, note);

/** The names today's plan offers, which „Wie immer?“ then leaves out. */
export const plannedNames = (app) => planFor(app.state.weeks, dayKey(new Date())).meals
  .map(({ week, entry }) => nameFor(entry, week.me));

function plannedRow(app, week, entry) {
  const portion = portionOf(entry, week.me);
  const name = nameFor(entry, week.me);
  return h('div', { class: 'plan-row', 'data-key': `${week.plan.start}|${entryKey(entry)}` },
    h('button', { type: 'button', class: 'plan-open', onclick: () => openRecipe(app, week.plan.start, entry) },
      h('span', { class: 'row-label' },
        h('small', { class: 'muted' }, SLOT_LABELS[entry.slot]),
        h('span', { class: 'meal-name' }, name),
        h('small', { class: 'muted' }, amounts(sums(portion.items))))),
    h('button', {
      type: 'button', class: 'btn primary plan-eat', 'aria-label': `${name} gegessen`,
      onclick: (e) => { if (tapped(e, rowOf(week.plan.start, entry))) enterPlanned(app, week.plan.start, entry); },
    }, 'Gegessen'));
}

/** „Geplant“ on „Heute“, or null if no week has anything for today. @param {App} app */
export function plannedGroup(app) {
  const { notes, cooking, meals } = planFor(app.state.weeks, dayKey(new Date()));
  const rows = [
    ...notes.map(({ note }, i) => noteLine(note, i)),
    ...cooking.map(({ week, batch }) => cookRow(app, week, batch)),
    ...meals.filter(({ week, entry }) => isOpen(app.state.meals, week, entry))
      .map(({ week, entry }) => plannedRow(app, week, entry)),
  ];
  if (!rows.length) return null;
  return h('section', { class: 'group', 'data-key': 'planned', 'aria-label': 'Geplant' },
    h('h2', { class: 'group-title' }, 'Geplant'),
    h('div', { class: 'rows' }, rows));
}
