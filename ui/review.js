// What the later check changed visibly (plan.md, chapter 4, "Nachprüfen"): on „Heute“ and in the meal.
import { confirmReview, undoReview } from '../check.js';
import { dayKey } from '../days.js';
import { forgetCheck } from '../tablereport.js';
import { sums } from '../nutrition.js';
import { h, toast } from './dom.js';
import { whole } from './number.js';
import { chevron, dayName } from './parts.js';

/** @typedef {import('../types.js').App} App */

const MAX_ROWS = 4; // more are folded away
const ROWS_FOLDED = 3;

let unfolded = false; // survives renders

const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

// „620 → 780 kcal“, with the day if it was not today.
function values(meal) {
  const { before } = meal.review;
  const day = dayKey(meal.at);
  const kcal = `${whole(sums(before.items, before.portion).kcal)} → ${whole(sums(meal.items, meal.portion).kcal)} kcal`;
  return day === dayKey(new Date()) ? kcal : `${dayName(day)}: ${kcal}`;
}

// The same with the reason: „620 → 780 kcal. Mehr Öl angenommen.“
function line(meal) {
  const { reason } = meal.review;
  return `${values(meal)}.${reason && ` ${capital(reason)}${/[.!?…]$/.test(reason) ? '' : '.'}`}`;
}

function actions(app, meal) {
  const button = (text, kind, change, said) => h('button', {
    type: 'button', class: `btn ${kind}`,
    onclick: () => {
      const current = app.state.meals.find((m) => m.id === meal.id);
      if (!current?.review) return;
      app.saveMeal(change(current));
      // What was taken back is nothing to learn from.
      if (change === undoReview) app.put('corrections', forgetCheck(app.state.corrections, current.id));
      app.announce(said);
    },
  }, text);
  return h('div', { class: 'notice-actions' },
    button('Rückgängig', 'quiet', undoReview, 'Die alten Werte gelten wieder.'),
    button('Passt', '', confirmReview, 'Übernommen.'));
}

/** Keeps all new values; „Rückgängig“ brings the hints back where nothing has happened since. */
function confirmAll(app, meals) {
  const confirmed = meals.map((meal) => [meal, confirmReview(meal)]);
  for (const [, next] of confirmed) app.saveMeal(next);
  toast('Alles übernommen', {
    label: 'Rückgängig',
    run: () => {
      for (const [meal, next] of confirmed) {
        if (app.state.meals.find((m) => m.id === meal.id) === next) app.saveMeal(meal);
      }
    },
  });
}

const opener = (app, meal, title, text) => h('button', {
  type: 'button', class: 'stock-open review-open', onclick: () => app.nav.open({ detail: meal.id }),
}, h('span', { class: 'row-label' }, title, text), chevron());

// One alone says everything and can be answered at once.
const one = (app, meal) => [
  h('div', { class: 'review-one', 'data-key': meal.id },
    opener(app, meal, h('span', { class: 'meal-name review-title' }, `Nachgeprüft: ${meal.name}`),
      h('span', { class: 'review-line' }, line(meal))),
    actions(app, meal)),
];

// Several stay low: a row each, the rest is in the meal.
function several(app, meals) {
  const shown = unfolded || meals.length <= MAX_ROWS ? meals : meals.slice(0, ROWS_FOLDED);
  return [
    h('h2', { 'data-key': 'title' }, 'Nachgeprüft'),
    ...shown.map((meal) => h('div', { class: 'review-row', 'data-key': meal.id },
      opener(app, meal, h('span', { class: 'meal-name' }, meal.name), h('small', { class: 'muted' }, values(meal))))),
    h('div', { class: 'review-foot', 'data-key': 'foot' },
      shown.length < meals.length ? h('button', {
        type: 'button', class: 'btn quiet', onclick: () => { unfolded = true; app.render(); },
      }, `und ${meals.length - shown.length} weitere`) : h('span'),
      h('button', { type: 'button', class: 'btn quiet', onclick: () => confirmAll(app, meals) }, 'Alles passt')),
  ];
}

/** One card for all, newest first; a tap on a meal opens it. @param {App} app */
export function reviewCard(app) {
  const meals = app.state.meals.filter((meal) => meal.review).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (meals.length <= MAX_ROWS) unfolded = false;
  if (!meals.length) return null;
  return h('section', { class: 'card review', 'data-key': 'reviews', 'aria-label': 'Nachgeprüft' },
    meals.length > 1 ? several(app, meals) : one(app, meals[0]));
}

/** The same hint inside the meal. */
export const reviewHint = (app, meal) => meal.review && h('section', {
  class: 'card review', 'data-key': 'review', 'aria-label': 'Nachgeprüft',
}, h('h2', null, 'Nachgeprüft'), h('p', null, line(meal)), actions(app, meal));
