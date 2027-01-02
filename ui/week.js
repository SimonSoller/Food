// The part „Woche“ of „Essen“: the days of a week with their meals, and what can be done with the week.
import { dayKey } from '../days.js';
import { sums } from '../nutrition.js';
import { weekFileName, writeWeek, cookingOn, dayDone, entriesFor, entriesOf, entryKey, mealOf, nameFor, portionOf } from '../week.js';
import { h, toast } from './dom.js';
import { whole } from './number.js';
import { amounts, chevron, foldRow, row, segmented } from './parts.js';
import {
  changeWeek, cookRow, currentWeek, enterPlanned, longDayName, noteLine, openRecipe, removePlanned, rowOf, rowsMoved, SLOT_LABELS,
  tapped,
  weekdayName, weekHead,
} from './planned.js';
import { shareFile } from './share.js';
import { emptyWeek, loadWeek } from './weekload.js';

/** @typedef {import('../types.js').App} App */

// Finished days that were unfolded by hand; kept over redraws, not stored.
const unfolded = new Set();

function mealRow(app, week, entry) {
  const done = mealOf(app.state.meals, week, entry);
  const skipped = !done && week.skipped[entryKey(entry)];
  const sum = sums(portionOf(entry, week.me).items);
  const name = nameFor(entry, week.me);
  const cooked = entry.cook < entry.day && `vorgekocht am\u00a0${weekdayName(entry.cook)}.`;
  const tick = (e) => {
    // The second of a double tap: the box stays as the first left it.
    if (!tapped(e, rowOf(week.plan.start, entry))) e.target.checked = !e.target.checked;
    else if (e.target.checked) enterPlanned(app, week.plan.start, entry);
    else removePlanned(app, week.plan.start, entry);
  };
  return h('div', { class: 'week-line', 'data-key': entryKey(entry) },
    h('label', { class: 'week-tick' },
      h('input', { type: 'checkbox', 'aria-label': `${name} gegessen`, checked: !!done, onchange: tick })),
    h('button', {
      type: 'button', class: `nav-row meal-row week-row${done ? ' week-done' : ''}${skipped ? ' week-skipped' : ''}`,
      onclick: () => openRecipe(app, week.plan.start, entry),
    },
    h('span', { class: 'row-label' },
      h('small', { class: 'muted' }, [SLOT_LABELS[entry.slot], cooked, skipped && 'weggelassen'].filter(Boolean).join(' · ')),
      h('span', { class: 'meal-name' }, name)),
    h('span', { class: 'meal-sum' }, h('strong', null, `${whole(sum.kcal)} kcal`)),
    chevron()));
}

// A day whose meals are all eaten or left out folds to one row, which stays at its place.
function dayGroup(app, week, day, today) {
  const entries = entriesFor(week).filter((entry) => entry.day === day);
  const eaten = entries.map((entry) => mealOf(app.state.meals, week, entry)).filter(Boolean);
  const finished = dayDone(app.state.meals, week, day);
  const key = `${week.plan.start}|${day}`;
  if (!finished) unfolded.delete(key);
  const open = !finished || unfolded.has(key);
  const title = `${longDayName(day)}${day === today ? ' · heute' : ''}`;
  const kcal = eaten.reduce((sum, meal) => sum + sums(meal.items, meal.portion).kcal, 0);
  const fold = finished && foldRow({
    open,
    label: title,
    small: `✓ ${eaten.length === entries.length ? 'alles gegessen' : 'erledigt'} · ${whole(kcal)} kcal`,
    toggle: (e) => {
      // A double tap on the last box may land here once the day has folded.
      if (!tapped(e, `fold|${key}`)) return;
      rowsMoved();
      if (unfolded.has(key)) unfolded.delete(key);
      else unfolded.add(key);
      app.render();
    },
  });
  // What is to be cooked or remembered still matters from today on.
  const ahead = open || day >= today;
  const notes = week.plan.days.find((one) => one.day === day)?.notes ?? [];
  const total = sums(entries.flatMap((entry) => portionOf(entry, week.me).items));
  return h('section', {
    class: `group week-day${day === today ? ' today' : ''}${finished ? ' finished' : ''}`, 'data-key': day,
    'aria-label': title,
  },
  !finished && h('h2', { class: 'group-title', 'data-key': 'title' }, title),
  h('div', { class: 'rows', 'data-key': 'rows' },
    fold,
    ahead && notes.map(noteLine),
    ahead && cookingOn(week.plan, day).map((batch) => cookRow(app, week, batch)),
    open && entries.map((entry) => mealRow(app, week, entry))),
  open && entries.length > 0
    && h('div', { class: 'group-note muted', 'data-key': 'total' }, h('p', null, `Geplant: ${amounts(total)}`)));
}

// Directly inside the tap: nothing is awaited before.
function handOn(week) {
  shareFile(weekFileName(week.plan), writeWeek(week.plan), 'application/json').then((result) => {
    if (result === 'downloaded') toast('Datei heruntergeladen');
  });
}

async function remove(app, start) {
  await app.catchUp();
  const week = app.state.weeks.find((one) => one.plan.start === start);
  if (!week) return;
  app.put('weeks', app.state.weeks.filter((one) => one !== week));
  app.render();
  toast('Woche gelöscht', {
    label: 'Rückgängig',
    run: () => {
      if (app.state.weeks.some((one) => one.plan.start === start)) return;
      app.put('weeks', [...app.state.weeks, week].sort((a, b) => a.plan.start.localeCompare(b.plan.start)));
      app.render();
    },
  });
}

function person(app, week) {
  if (week.plan.people.length < 2) return null;
  const { name } = week.plan.people.find((one) => one.id === week.me);
  return h('section', { class: 'group', 'data-key': 'me' },
    h('h2', { class: 'group-title' }, `Deine Portion: ${name}`),
    segmented('week-person', 'Deine Portion', week.plan.people.map((one) => [one.id, one.name]), week.me,
      (me) => changeWeek(app, week.plan.start, (current) => ({ ...current, me }))));
}

/** @param {App} app */
export function renderWeek(app) {
  const title = h('h1', { 'data-key': 'title' }, 'Essen');
  const week = currentWeek(app);
  if (!week) return [title, ...emptyWeek(app)];
  const today = dayKey(new Date());
  // Cooking may lie before the first day.
  const days = [...new Set([...entriesOf(week.plan).map((entry) => entry.cook), ...week.plan.days.map((one) => one.day)])]
    .sort()
    .filter((day) => week.plan.days.some((one) => one.day === day) || cookingOn(week.plan, day).length);
  return [
    title,
    weekHead(app, week),
    ...days.map((day) => dayGroup(app, week, day, today)),
    person(app, week),
    h('section', { class: 'group', 'data-key': 'actions' }, h('div', { class: 'rows' },
      row('Woche laden', () => loadWeek(app), { action: true, key: 'load' }),
      row('Woche weitergeben', () => handOn(week), { action: true, key: 'share' }),
      row('Woche löschen', () => remove(app, week.plan.start), { danger: true, key: 'delete' }))),
  ].filter(Boolean);
}
