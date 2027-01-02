// The recipe of a planned meal: what is cooked in one go with both people's amounts, the steps, and entering it.
import { dayKey } from '../days.js';
import { sums } from '../nutrition.js';
import { countText, portionsText } from '../prepared.js';
import { unitName } from '../units.js';
import { batchOf, entryAt, entryKey, mealOf, nameFor, portionOf, recipeRows } from '../week.js';
import { h } from './dom.js';
import { amounts, backBar, group } from './parts.js';
import {
  enterPlanned, findWeek, longDayName, plannedAmount, rowOf, skipPlanned, SLOT_LABELS, tapped, unskipPlanned, weekdayName,
} from './planned.js';

/** @typedef {import('../types.js').App} App */

// In units where the file gives them: nobody weighs eggs or a spoon of oil.
function amount(part) {
  if (!part) return '–';
  if (part.unit) return `${countText(part.count)} ${unitName(part.unit, part.count)}`;
  return `${(Math.round(part.grams * 10) / 10).toLocaleString('de-DE')} g`;
}

// „Mo bis Mi“, or the days one by one.
function daysText(days) {
  const names = days.map(weekdayName);
  const inRow = days.every((day, i) => !i || Date.parse(day) - Date.parse(days[i - 1]) === 86_400_000);
  if (days.length > 2 && inRow) return `${names[0]} bis ${names.at(-1)}`;
  return names.join(' und ');
}

function table(week, batch) {
  const { people } = week.plan;
  const heading = `Für ${portionsText(batch.portions)}: ${daysText(batch.days)}`;
  return h('section', { class: 'group', 'data-key': 'items' },
    h('h2', { class: 'group-title', id: 'recipe-amounts' }, heading),
    h('div', { class: 'card table-card' }, h('table', { class: 'recipe-table', 'aria-labelledby': 'recipe-amounts' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col' }, 'Zutat'),
        h('th', { scope: 'col' }, 'Zusammen'),
        people.map((one) => h('th', { scope: 'col', 'data-key': one.id }, one.name, h('small', { class: 'muted' }, '1 Portion'))))),
      h('tbody', null, recipeRows(week.plan, batch).map((row) => h('tr', { 'data-key': row.key },
        h('th', { scope: 'row' }, row.name),
        h('td', { class: 'together' }, amount(row.total)),
        people.map((one) => h('td', { 'data-key': one.id }, amount(row.per[one.id])))))))));
}

// What is possible with the meal: entering it while it is open and not in the future.
function actions(app, week, entry) {
  if (!portionOf(entry, week.me)) return null;
  const { start } = week.plan;
  const done = mealOf(app.state.meals, week, entry);
  if (done) return h('p', { class: 'muted empty-note', 'data-key': 'done' }, '✓ Schon eingetragen.');
  if (entry.day > dayKey(new Date())) return null;
  const skipped = week.skipped[entryKey(entry)];
  const button = (label, onclick, kind) => h('button', { type: 'button', class: `btn ${kind}`, 'data-key': label, onclick }, label);
  return h('div', { class: 'cook-actions', 'data-key': 'eat' },
    skipped && h('p', { class: 'muted empty-note', 'data-key': 'skipped' }, 'Weggelassen.'),
    h('button', {
      type: 'button', class: 'btn primary wide', 'data-key': 'eaten',
      onclick: (e) => { if (tapped(e, rowOf(start, entry))) enterPlanned(app, start, entry); },
    }, 'Gegessen'),
    h('div', { class: 'stock-actions', 'data-key': 'more' },
      button('Menge', () => plannedAmount(app, start, entry), ''),
      skipped
        ? button('Doch anbieten', () => unskipPlanned(app, start, entry), '')
        : button(entry.day < dayKey(new Date()) ? 'Nicht gegessen' : 'Heute nicht', () => skipPlanned(app, start, entry), '')));
}

/** @param {App} app @param {{ week: string, day: string, n: number }} at @param {string} up */
export function renderRecipe(app, at, up) {
  const week = findWeek(app, at.week);
  const entry = entryAt(week.plan, at.day, at.n);
  const batch = batchOf(week.plan, entry);
  const mine = portionOf(entry, week.me);
  const name = nameFor(entry, week.me);
  const steps = entry.dish.steps;
  return [
    backBar(app, up, name),
    h('h1', { 'data-key': 'title' }, name),
    h('p', { class: 'muted input-line', 'data-key': 'when' },
      [SLOT_LABELS[entry.slot], longDayName(entry.day), entry.dish.minutes > 0 && `${entry.dish.minutes} Minuten`].filter(Boolean).join(' · ')),
    mine && h('p', { class: 'input-line', 'data-key': 'mine' }, `Deine Portion: ${amounts(sums(mine.items))}`),
    table(week, batch),
    steps.length > 0 && h('section', { class: 'group', 'data-key': 'steps' },
      h('h2', { class: 'group-title' }, 'Schritte'),
      h('ol', { class: 'card recipe-steps' }, steps.map((step, i) => h('li', { 'data-key': String(i) }, step)))),
    !steps.length && group('steps', 'Schritte', [h('p', { class: 'status', 'data-key': 'none' }, 'Im Plan stehen keine Schritte.')]),
    actions(app, week, entry),
  ].filter(Boolean);
}
