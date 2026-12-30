// „Koche ich“: the ingredients for as many portions as are cooked, and the steps, in a size to read from the stove.
import { countUse, setUse } from '../dishes.js';
import { isSpent, stepsKey } from '../estimate.js';
import { goalOf } from '../goal.js';
import { scaleItems, slotOf, SLOTS } from '../portions.js';
import { cook, eat, portionsText } from '../prepared.js';
import { h, toast } from './dom.js';
import { askSteps, canAsk, resetTime, stepsStatus } from './estimate.js';
import { context, fitted, SLOT_NAMES } from './fit.js';
import { plain } from './number.js';
import { backBar, group, row, segmented, switchRow } from './parts.js';

/** @typedef {import('../types.js').App} App */

const DEFAULT_COUNT = 3;
const MAX_COUNT = 12;

// How many portions are cooked of each dish, kept over renders. A suggestion starts with one, unless it is to be
// cooked ahead.
const counts = new Map();
// Likewise: the meal chosen for several portions, and where the fitting was switched off.
const slots = new Map();
const unfitted = new Set();

function forget(key) {
  counts.delete(key);
  slots.delete(key);
  unfitted.delete(key);
}

/** Counts the dish and returns how to take that back. */
function counted(app, id) {
  const before = app.state.profile.dishes[id];
  app.put('profile', countUse(app.state.profile, id, new Date()));
  return () => app.put('profile', setUse(app.state.profile, id, before));
}

// One portion, eaten now. Nothing goes to the stock.
function eatNow(app, dish, items) {
  const uncount = counted(app, dish.id);
  const { meal } = eat(cook(dish, { items, portions: 1, now: new Date() }), 1);
  app.saveMeal(meal);
  app.nav.back();
  toast('1 Portion eingetragen', {
    label: 'Rückgängig',
    run: () => {
      uncount();
      app.removeMeal(meal.id);
    },
  });
}

function toStock(app, dish, items, portions, key) {
  const uncount = counted(app, dish.id);
  const entry = cook(dish, { items, portions, now: new Date() });
  app.savePrepared(entry);
  forget(key);
  app.nav.back();
  toast(`${portionsText(portions)} im Vorrat`, {
    label: 'Rückgängig',
    run: () => {
      uncount();
      app.removePrepared(entry.id);
    },
  });
}

function stepper(app, id, count, label) {
  const button = (label, sign, next) => h('button', {
    type: 'button', class: 'btn step', 'aria-label': label, disabled: next < 1 || next > MAX_COUNT,
    onclick: () => { counts.set(id, next); app.render(); },
  }, sign);
  return h('div', { class: 'card stepper', 'data-key': 'count', role: 'group', 'aria-label': label },
    h('span', null, label),
    button('Eine Portion weniger', '−', count - 1),
    h('strong', { 'aria-live': 'polite' }, portionsText(count)),
    button('Eine Portion mehr', '+', count + 1));
}

// Without steps: a suggestion can be asked for, and what became of that.
function suggestion(app, dish) {
  if (!canAsk(app.state) || !dish.items.length) return null;
  const phase = stepsStatus(app, dish);
  const ask = (label) => row(label, () => askSteps(dish.id), { action: true, key: 'ask' });
  if (!phase) return group('suggest', null, ask('Schritte vorschlagen'));
  const texts = {
    estimating: 'Schritte werden vorgeschlagen …',
    retry: 'Google hat nicht geantwortet. Gleich geht es von selbst weiter.',
    offline: 'Wartet auf Netz.',
    quota: `Heute sind keine Anfragen mehr frei. Ab ${resetTime()} geht es weiter.`,
    blocked: app.state.aiError?.message,
    failed: 'Vorschlagen hat nicht geklappt.',
  };
  const again = phase === 'blocked' || (phase === 'failed' && isSpent(app.state.jobs[stepsKey(dish.id)]));
  return group('suggest', 'Schritte', [
    h('p', { class: 'status', role: 'status', 'data-key': 'text' }, texts[phase]),
    again && ask('Nochmal versuchen'),
  ]);
}

/**
 * One portion is fitted to what is left for its meal today, several to the size of a meal as such: lunch, unless
 * chosen otherwise (plan.md, chapter 5).
 * @param {App} app @param {object} dish @param {string} up @param {import('./fit.js').Mode} [mode] of a suggestion
 */
export function renderCook(app, dish, up, mode) {
  const key = mode ? `${mode.prep}:${dish.id}` : dish.id;
  const count = counts.get(key) ?? (mode && !mode.prep ? 1 : DEFAULT_COUNT);
  const prep = !!mode?.prep || count > 1;
  // A suggestion for cooking ahead was made for a meal already; one for tonight says nothing about other days.
  const slot = prep ? slots.get(key) ?? (mode?.prep ? mode.slot : 'lunch') : mode?.slot ?? slotOf(new Date());
  const { dish: portion, changed } = fitted(app, dish, context(app, { slot, prep }));
  const items = unfitted.has(key) ? dish.items : portion.items;
  const steps = dish.steps.filter((step) => step.trim());
  const empty = !dish.items.length;
  return [
    backBar(app, up, dish.name || 'Gericht'),
    h('h1', { 'data-key': 'title' }, dish.name || 'Gericht'),
    dish.minutes > 0 && h('p', { class: 'muted input-line', 'data-key': 'minutes' }, `${dish.minutes} Minuten`),
    stepper(app, key, count, mode && !mode.prep ? 'Menge' : 'Vorkochen'),
    count > 1 && goalOf(app.state.profile, new Date()).kcal > 0 && h('div', { class: 'slot', 'data-key': 'slot' },
      segmented('cook-slot', 'Mahlzeit', SLOTS.map((name) => [name, SLOT_NAMES[name]]), slot, (name) => {
        slots.set(key, name);
        app.render();
      })),
    changed && h('div', { class: 'rows prep', 'data-key': 'fit' }, switchRow('An mein Ziel anpassen', !unfitted.has(key), (on) => {
      if (on) unfitted.delete(key);
      else unfitted.add(key);
      app.render();
    })),
    h('section', { class: 'group', 'data-key': 'items' },
      h('h2', { class: 'group-title' }, `Zutaten für ${portionsText(count)}`),
      empty
        ? h('p', { class: 'muted empty-note' }, 'Noch keine Zutaten.')
        : h('ul', { class: 'rows recipe' }, scaleItems(items, count).map((item, i) => h('li', { 'data-key': String(i) },
          h('span', null, item.name), h('strong', null, `${plain(item.grams)} g`))))),
    steps.length > 0 && h('section', { class: 'group', 'data-key': 'steps' },
      h('h2', { class: 'group-title' }, 'Schritte'),
      h('ol', { class: 'card recipe-steps' }, steps.map((step, i) => h('li', { 'data-key': String(i) }, step)))),
    !steps.length && suggestion(app, dish),
    h('div', { class: 'cook-actions', 'data-key': 'done' },
      h('button', { type: 'button', class: 'btn primary wide', disabled: empty, onclick: () => toStock(app, dish, items, count, key) },
        'Gekocht, in den Vorrat'),
      h('button', { type: 'button', class: 'btn wide', disabled: empty, onclick: () => eatNow(app, dish, items) }, 'Gegessen')),
  ].filter(Boolean);
}
