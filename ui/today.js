// The „Heute“ tab: eaten and goal, entering, and the meals of the day.
import { dayKey, mealsOf } from '../days.js';
import { backupDue } from '../upkeep.js';
import { composer } from './add.js';
import { createBackup } from './backup.js';
import { h } from './dom.js';
import { canAsk, quotaUsed, resetTime } from './estimate.js';
import { group, mealRow } from './parts.js';
import { reviewCard } from './review.js';
import { stockCards } from './stock.js';
import { eaten } from './summary.js';
import { updateOffer } from './update.js';
import { weightRow } from './weight.js';

/** @typedef {import('../types.js').App} App */

// What stands in the way of estimating, in one quiet card.
function trouble(app, meals) {
  if (!canAsk(app.state) || !meals.length) return null;
  const { aiError } = app.state;
  if (aiError) {
    return h('div', { class: 'card notice', 'data-key': 'trouble' },
      h('p', null, aiError.message),
      h('button', { type: 'button', class: 'btn quiet', onclick: () => app.nav.tab('settings') }, 'Zu den Einstellungen'));
  }
  if (!quotaUsed(app.state)) return null;
  return h('div', { class: 'card notice', 'data-key': 'trouble' },
    h('p', null, `Heute sind keine Schätzungen mehr frei. Ab ${resetTime()} geht es weiter. Von Hand eintragen geht immer.`));
}

function reminder(app) {
  const { meals, lastBackup, snoozed } = app.state;
  if (!backupDue(meals, lastBackup, snoozed, Date.now())) return null;
  return h('div', { class: 'card notice', 'data-key': 'reminder' },
    h('p', null, 'Sichere deine Einträge. Ohne Sicherung sind sie weg, wenn du die App löschst.'),
    h('div', { class: 'notice-actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: () => { app.put('snoozed', Date.now()); app.render(); } }, 'Später'),
      h('button', { type: 'button', class: 'btn', onclick: () => createBackup(app) }, 'Jetzt sichern')));
}

/** @param {App} app */
export function renderToday(app) {
  const meals = mealsOf(app.state.meals, dayKey(new Date()));
  const open = (meal) => app.nav.open({ detail: meal.id });
  return [
    h('h1', { 'data-key': 'title' }, 'Heute'),
    updateOffer(app),
    ...stockCards(app),
    reviewCard(app),
    eaten(app, meals, weightRow(app)),
    composer(app, null),
    trouble(app, app.state.meals.filter((meal) => meal.state === 'waiting')),
    meals.length > 0 && group('meals', null, meals.map((meal) => mealRow(app, meal, open))),
    reminder(app),
    h('p', { class: 'muted footnote', 'data-key': 'note' }, 'Alle Werte sind Schätzungen.'),
  ].filter(Boolean);
}
