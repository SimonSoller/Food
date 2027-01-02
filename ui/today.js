// The „Heute“ tab: eaten and goal, entering, and the meals of the day.
import { dayKey, mealsOf } from '../days.js';
import { normalize } from '../foods.js';
import { frequentProduct } from '../tablereport.js';
import { backupDue } from '../upkeep.js';
import { composer } from './add.js';
import { createBackup } from './backup.js';
import { yesterdayCard } from './complete.js';
import { h } from './dom.js';
import { reducedMotion } from './motion.js';
import { canAsk, quotaUsed, resetTime } from './estimate.js';
import { foodSheet, redrawFoodForm } from './foodform.js';
import { packCard } from './packs.js';
import { plannedGroup } from './planned.js';
import { group, mealRow } from './parts.js';
import { reviewCard } from './review.js';
import { stockCards } from './stock.js';
import { eaten } from './summary.js';
import { updateOffer } from './update.js';
import { usualGroup } from './usual.js';
import { weightRow } from './weight.js';

/** @typedef {import('../types.js').App} App */

// What stands in the way of estimating, in one quiet card.
function trouble(app, meals) {
  if (!canAsk(app.state) || !meals.length) return null;
  const { aiError } = app.state;
  if (aiError) {
    return h('div', { class: 'card notice', 'data-key': 'trouble' },
      h('p', null, aiError.message),
      h('button', { type: 'button', class: 'btn quiet', onclick: () => app.nav.tab('settings') }, 'Zu „Mehr“'));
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

// Never ask again for this one, on top of what another tab may have stored meanwhile.
async function dismiss(app, name) {
  await app.catchUp();
  const { profile } = app.state;
  await app.put('profile', { ...profile, noPack: [...profile.noPack ?? [], normalize(name)] });
  app.render();
}

// At most one: a product that comes up often and whose values are only guessed.
function productCard(app) {
  const { ai, meals, jobs, foods, profile } = app.state;
  if (!canAsk({ ai })) return null;
  const name = frequentProduct(meals, { foods, mine: profile.foods, dismissed: profile.noPack, pending: Object.keys(jobs) });
  return name && h('section', { class: 'card product', 'data-key': 'product', 'aria-label': 'Packung fotografieren' },
    h('p', null, `„${name}“ kommt öfter vor. Fotografiere einmal die Packung, dann stimmen die Werte.`),
    h('div', { class: 'notice-actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: () => dismiss(app, name) }, 'Nicht mehr fragen'),
      // The camera opens inside the tap: nothing is awaited before.
      h('button', { type: 'button', class: 'btn', onclick: () => foodSheet(app, null, { name, picture: true }) },
        'Packung fotografieren')));
}

// To the card that says why meals wait.
const toTrouble = () => document.querySelector('#main [data-key$=":trouble"]')
  ?.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });

/** @param {App} app */
export function renderToday(app) {
  redrawFoodForm();
  const meals = mealsOf(app.state.meals, dayKey(new Date()));
  const open = (meal) => app.nav.open({ detail: meal.id });
  const stands = trouble(app, app.state.meals.filter((meal) => meal.state === 'waiting'));
  return [
    h('h1', { 'data-key': 'title' }, 'Heute'),
    updateOffer(app),
    ...stockCards(app),
    reviewCard(app),
    // One question at a time; the next comes once this one is answered.
    packCard(app) || yesterdayCard(app) || productCard(app),
    eaten(app, meals, { below: weightRow(app), why: stands && toTrouble }),
    plannedGroup(app),
    composer(app, null),
    // Below the field: it never pushes that down.
    usualGroup(app),
    stands,
    meals.length > 0 && group('meals', null, meals.map((meal) => mealRow(app, meal, open))),
    reminder(app),
    h('p', { class: 'muted footnote', 'data-key': 'note' }, 'Alle Werte sind Schätzungen.'),
  ].filter(Boolean);
}
