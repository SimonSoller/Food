// What the later check changed visibly (plan.md, chapter 4, "Nachprüfen"): on „Heute“ and in the meal.
import { confirmReview, undoReview } from '../check.js';
import { dayKey } from '../days.js';
import { sums } from '../nutrition.js';
import { h } from './dom.js';
import { whole } from './number.js';
import { chevron, dayName } from './parts.js';

/** @typedef {import('../types.js').App} App */

// „620 → 780 kcal. Mehr Öl angenommen.“, with the day if it was not today.
function line(meal) {
  const { before, reason } = meal.review;
  const day = dayKey(meal.at);
  const values = `${whole(sums(before.items, before.portion).kcal)} → ${whole(sums(meal.items, meal.portion).kcal)} kcal.`;
  const why = reason && `${reason[0].toUpperCase()}${reason.slice(1)}${/[.!?…]$/.test(reason) ? '' : '.'}`;
  return [day !== dayKey(new Date()) && `${dayName(day)}:`, values, why].filter(Boolean).join(' ');
}

function actions(app, meal, named) {
  const button = (text, kind, change, said) => h('button', {
    type: 'button', class: `btn ${kind}`, 'aria-label': named && `${meal.name}: ${text}`,
    onclick: () => {
      const current = app.state.meals.find((m) => m.id === meal.id);
      if (!current?.review) return;
      app.saveMeal(change(current));
      app.announce(said);
    },
  }, text);
  return h('div', { class: 'notice-actions' },
    button('Rückgängig', 'quiet', undoReview, 'Die alten Werte gelten wieder.'),
    button('Passt', '', confirmReview, 'Übernommen.'));
}

/** One card for all, newest first; a tap on a name opens the meal. @param {App} app */
export function reviewCard(app) {
  const meals = app.state.meals.filter((meal) => meal.review).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  if (!meals.length) return null;
  const many = meals.length > 1;
  return h('section', { class: 'card review', 'data-key': 'reviews', 'aria-label': 'Nachgeprüft' },
    many && h('h2', null, 'Nachgeprüft'),
    meals.map((meal) => h('div', { class: 'review-row', 'data-key': meal.id },
      // Name and values are one target, which keeps several of them low.
      h('button', { type: 'button', class: 'stock-open review-open', onclick: () => app.nav.open({ detail: meal.id }) },
        h('span', { class: 'row-label' },
          h('span', { class: many ? 'meal-name' : 'meal-name review-title' },
            many ? meal.name : `Nachgeprüft: ${meal.name}`),
          h('span', { class: 'review-line' }, line(meal))),
        chevron()),
      actions(app, meal, many))));
}

/** The same hint inside the meal. */
export const reviewHint = (app, meal) => meal.review && h('section', {
  class: 'card review', 'data-key': 'review', 'aria-label': 'Nachgeprüft',
}, h('h2', null, 'Nachgeprüft'), h('p', null, line(meal)), actions(app, meal, false));
