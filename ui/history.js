// The „Verlauf“ tab: the averages of the weeks, the days, and one day with its meals.
import { dayKey, dayList, mealsOf, weekAverages } from '../days.js';
import { composer } from './add.js';
import { h } from './dom.js';
import { whole } from './number.js';
import { amounts, backBar, chevron, dayName, emptyScreen, group, mealRow } from './parts.js';
import { eaten } from './summary.js';

/** @typedef {import('../types.js').App} App */

const short = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric' });
const shortDay = (key) => short.format(new Date(`${key}T12:00`));
const days = (n) => (n === 1 ? '1 Tag' : `${n} Tage`);
const weekName = (week, now) => (week.from <= dayKey(now) && week.to >= dayKey(now)
  ? 'Diese Woche' : `${shortDay(week.from)} bis ${shortDay(week.to)}`);

function weeks(list, now) {
  const [latest, ...earlier] = list;
  if (!latest) return [];
  return [
    h('section', { class: 'card week', 'data-key': 'week' },
      h('h2', null, weekName(latest, now)),
      h('p', { class: 'week-kcal' }, h('span', { class: 'muted' }, 'Ø '), h('strong', null, whole(latest.kcal)), ' kcal'),
      h('p', null, `${whole(latest.protein)} g Eiweiß am Tag`),
      h('p', { class: 'muted' }, latest.partial ? 'Nur heute eingetragen, der Tag läuft noch.' : `${days(latest.days)} eingetragen`)),
    earlier.length > 0 && group('weeks', 'Frühere Wochen', earlier.map((week) => h('div', { class: 'line-row', 'data-key': week.from },
      h('span', { class: 'row-label' }, weekName(week, now), h('small', { class: 'muted' }, `${days(week.days)} eingetragen`)),
      h('span', { class: 'meal-sum' }, h('strong', null, `Ø ${whole(week.kcal)} kcal`),
        h('small', { class: 'muted' }, `${whole(week.protein)} g Eiweiß`))))),
  ];
}

// For a day on which nothing was entered at all.
const otherDay = (app, now) => group('other', null, h('label', { class: 'field-row date-row' },
  h('span', null, 'Anderen Tag nachtragen'),
  h('input', {
    type: 'date', 'aria-label': 'Anderen Tag nachtragen', max: dayKey(now), value: '',
    onchange: (e) => {
      const day = e.target.value;
      e.target.value = '';
      if (day && day <= dayKey(now)) app.nav.open({ detail: day });
    },
  })));

/** @param {App} app */
export function renderHistory(app) {
  const now = new Date();
  const list = dayList(app.state.meals);
  if (!list.length) {
    return [...emptyScreen('Verlauf', 'Noch keine Tage.',
      'Hier siehst du, was du an welchem Tag gegessen hast und den Durchschnitt der Woche.'), otherDay(app, now)];
  }
  return [
    h('h1', { 'data-key': 'title' }, 'Verlauf'),
    ...weeks(weekAverages(app.state.meals, now), now),
    group('days', 'Tage', list.map(({ day, meals, ...sum }) => h('button', {
      type: 'button', class: 'nav-row', 'data-key': day, onclick: () => app.nav.open({ detail: day }),
    },
    h('span', { class: 'row-label' }, dayName(day, now),
      // A day without a single value never says „0 kcal“.
      h('small', { class: 'muted' }, meals.some((meal) => meal.state !== 'waiting' && meal.items.length)
        ? amounts(sum) : 'Werte fehlen')),
    chevron()))),
    otherDay(app, now),
  ].filter(Boolean);
}

/** One day: its meals, and adding a forgotten one. @param {App} app @param {string} day */
export function renderDay(app, day) {
  const meals = mealsOf(app.state.meals, day);
  const open = (meal) => app.nav.open({ detail: `${day}/${meal.id}` });
  const title = dayName(day);
  return [
    // From „Auswertung“ back leads there again.
    backBar(app, app.nav.returns() ? 'Auswertung' : 'Verlauf', title),
    h('h1', { 'data-key': 'title' }, title),
    meals.length > 0 && eaten(app, meals),
    meals.length > 0
      ? group('meals', null, meals.map((meal) => mealRow(app, meal, open)))
      : h('p', { class: 'muted', 'data-key': 'empty' }, 'An diesem Tag ist nichts eingetragen.'),
    h('h2', { class: 'group-title', 'data-key': 'add' }, 'Nachtragen'),
    composer(app, day),
  ].filter(Boolean);
}
