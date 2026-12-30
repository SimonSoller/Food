// The „Verlauf“ tab: the averages of the weeks, the days, and one day with its meals.
import { countedMeals, judgeDays } from '../complete.js';
import { dayKey, dayList, emptyDay, mealsOf, monday, weekAverages } from '../days.js';
import { composer } from './add.js';
import { dayQuestion, leftMark } from './complete.js';
import { h } from './dom.js';
import { whole } from './number.js';
import { amounts, backBar, chevron, dayName, emptyScreen, group, mealRow } from './parts.js';
import { eaten } from './summary.js';

/** @typedef {import('../types.js').App} App */

const short = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric' });
const shortDay = (key) => short.format(new Date(`${key}T12:00`));
const days = (n) => (n === 1 ? '1 Tag' : `${n} Tage`);
// Of the days of a week, those that do not count.
const without = (left, from) => {
  const n = left.filter((day) => monday(day) === from).length;
  return n ? ` · ${n} ${n === 1 ? 'zählt' : 'zählen'} nicht mit` : '';
};
const weekName = (week, now) => (week.from <= dayKey(now) && week.to >= dayKey(now)
  ? 'Diese Woche' : `${shortDay(week.from)} bis ${shortDay(week.to)}`);

function weeks(list, now, left) {
  const [latest, ...earlier] = list;
  if (!latest) return [];
  return [
    h('section', { class: 'card week', 'data-key': 'week' },
      h('h2', null, weekName(latest, now)),
      h('p', { class: 'week-kcal' }, h('span', { class: 'muted' }, 'Ø '), h('strong', null, whole(latest.kcal)), ' kcal'),
      h('p', null, `${whole(latest.protein)} g Eiweiß am Tag`),
      h('p', { class: 'muted' }, latest.partial ? 'Nur heute eingetragen, der Tag läuft noch.' : `${days(latest.days)} eingetragen${without(left, latest.from)}`)),
    earlier.length > 0 && group('weeks', 'Frühere Wochen', earlier.map((week) => h('div', { class: 'line-row', 'data-key': week.from },
      h('span', { class: 'row-label' }, weekName(week, now), h('small', { class: 'muted' }, `${days(week.days)} eingetragen${without(left, week.from)}`)),
      h('span', { class: 'meal-sum' }, h('strong', null, `Ø ${whole(week.kcal)} kcal`),
        h('small', { class: 'muted' }, `${whole(week.protein)} g Eiweiß`))))),
  ];
}

// The day in the field once it was touched, kept over renders until it is opened; null: the suggestion.
let picked = null;

/**
 * For a day on which nothing was entered at all. iOS puts today into a date field and says „change“ as soon as the
 * picker opens, and again with every turn of the wheel: nothing happens before „Tag öffnen“.
 */
function otherDay(app, now) {
  const today = dayKey(now);
  const value = picked ?? emptyDay(app.state.meals, now);
  const wrong = (day) => !day || day > today;
  const open = h('button', {
    type: 'button', class: 'nav-row action', 'data-key': 'open', disabled: wrong(value),
    onclick: () => {
      const day = picked ?? value;
      if (wrong(day)) return;
      picked = null;
      app.nav.open({ detail: day });
    },
  }, 'Tag öffnen');
  const remember = (e) => {
    picked = e.target.value;
    e.target.closest('.rows').querySelector('button').disabled = wrong(picked);
  };
  return group('other', null, [
    h('label', { class: 'field-row date-row other-day', 'data-key': 'day' },
      // Short, so that the date has room beside it; the button below says what happens.
      h('span', null, 'Anderer Tag'),
      h('input', {
        type: 'date', 'aria-label': 'Anderen Tag nachtragen', max: today, value,
        // The picker is open: a render must not move the value under it.
        onfocus: (e) => { picked ??= e.target.value; },
        oninput: remember,
        onchange: remember,
        onblur: () => {
          if (picked !== '') return;
          picked = null;
          setTimeout(() => app.render());
        },
      })),
    open,
  ]);
}

/** @param {App} app */
export function renderHistory(app) {
  const now = new Date();
  const list = dayList(app.state.meals);
  if (!list.length) {
    return [...emptyScreen('Verlauf', 'Noch keine Tage.',
      'Hier siehst du, was du an welchem Tag gegessen hast und den Durchschnitt der Woche.'), otherDay(app, now)];
  }
  const { meals: all, profile } = app.state;
  const judged = judgeDays(app.state, now);
  const left = [...judged].filter(([, found]) => found.left).map(([day]) => day);
  return [
    h('h1', { 'data-key': 'title' }, 'Verlauf'),
    ...weeks(weekAverages(countedMeals(all, profile, now), now), now, left),
    group('days', 'Tage', list.map(({ day, meals, ...sum }) => h('button', {
      type: 'button', class: 'nav-row', 'data-key': day, onclick: () => app.nav.open({ detail: day }),
    },
    h('span', { class: 'row-label' }, dayName(day, now),
      // A day without a single value never says „0 kcal“.
      h('small', { class: 'muted' }, meals.some((meal) => meal.state !== 'waiting' && meal.items.length)
        ? amounts(sum) : 'Werte fehlen', judged.get(day)?.left && ` · ${leftMark(judged.get(day))}`)),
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
    // Opened from another tab, back leads there again.
    backBar(app, { today: 'Heute', stats: 'Auswertung' }[app.nav.from()] ?? 'Verlauf', title),
    h('h1', { 'data-key': 'title' }, title),
    meals.length > 0 && eaten(app, meals, null, day),
    ...dayQuestion(app, day),
    meals.length > 0
      ? group('meals', null, meals.map((meal) => mealRow(app, meal, open)))
      : h('p', { class: 'muted empty-note', 'data-key': 'empty' }, 'An diesem Tag ist nichts eingetragen.'),
    h('h2', { class: 'group-title', 'data-key': 'add' }, 'Nachtragen'),
    composer(app, day),
  ].filter(Boolean);
}
