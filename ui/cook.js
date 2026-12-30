// „Koche ich“: the ingredients for as many portions as are cooked, and the steps, in a size to read from the stove.
import { countUse, setUse } from '../dishes.js';
import { isSpent, stepsKey } from '../estimate.js';
import { goalOf } from '../goal.js';
import { mixPortions, SLOTS } from '../portions.js';
import { cook, eat, portionsText } from '../prepared.js';
import { h, toast } from './dom.js';
import { askSteps, canAsk, resetTime, stepsStatus } from './estimate.js';
import {
  counters, forget, isFitted, plan, portionNote, portionTitle, setFitted, setSlot, SLOT_NAMES,
} from './fit.js';
import { plain } from './number.js';
import { backBar, group, row, segmented, switchRow } from './parts.js';

/** @typedef {import('../types.js').App} App */

/** Counts the dish and returns how to take that back. */
function counted(app, id) {
  const before = app.state.profile.dishes[id];
  app.put('profile', countUse(app.state.profile, id, new Date()));
  return () => app.put('profile', setUse(app.state.profile, id, before));
}

// One portion, eaten now. Nothing goes to the stock.
function eatNow(app, dish, items, key) {
  const uncount = counted(app, dish.id);
  forget(key);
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

// Only one's own portions are kept; `shared`: the pot held more than these.
function toStock(app, dish, items, portions, shared, key) {
  const uncount = counted(app, dish.id);
  const entry = cook(dish, { items, portions, shared, now: new Date() });
  app.savePrepared(entry);
  forget(key);
  app.nav.back();
  toast(`${portionsText(portions)} aufgehoben`, {
    label: 'Rückgängig',
    run: () => {
      uncount();
      app.removePrepared(entry.id);
    },
  });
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

/** @param {App} app @param {object} dish @param {string} up @param {import('./fit.js').Mode} [mode] of a suggestion */
export function renderCook(app, dish, up, mode) {
  const planned = plan(app, dish, mode);
  const { key, mine, others, slot, portion, changed } = planned;
  const items = isFitted(key) ? portion.items : dish.items;
  const pot = mixPortions(items, dish.items, mine, others);
  const steps = dish.steps.filter((step) => step.trim());
  const empty = !dish.items.length;
  // „Gegessen“ is one portion of one's own; with more than that, keeping them comes first.
  const first = mine === 1;
  const keep = h('button', {
    type: 'button', class: `btn wide${first ? '' : ' primary'}`, disabled: empty, 'data-key': 'keep',
    onclick: () => toStock(app, dish, items, mine, others > 0, key),
  }, 'Aufheben für später');
  const eaten = h('button', {
    type: 'button', class: `btn wide${first ? ' primary' : ''}`, disabled: empty, 'data-key': 'eat',
    onclick: () => eatNow(app, dish, items, key),
  }, 'Gegessen');
  return [
    backBar(app, up, dish.name || 'Gericht'),
    h('h1', { 'data-key': 'title' }, dish.name || 'Gericht'),
    dish.minutes > 0 && h('p', { class: 'muted input-line', 'data-key': 'minutes' }, `${dish.minutes} Minuten`),
    ...counters(app, planned),
    mine > 1 && goalOf(app.state.profile, new Date()).kcal > 0 && h('div', { class: 'slot', 'data-key': 'slot' },
      segmented('cook-slot', 'Mahlzeit', SLOTS.map((name) => [name, SLOT_NAMES[name]]), slot, (name) => {
        setSlot(key, name);
        app.render();
      })),
    changed && h('div', { class: 'rows prep', 'data-key': 'fit' }, switchRow('An mein Ziel anpassen', isFitted(key), (on) => {
      setFitted(key, on);
      app.render();
    })),
    h('section', { class: 'group', 'data-key': 'items' },
      h('h2', { class: 'group-title' }, portionTitle(planned, dish.items, items)),
      // Without the fitting, and for an own dish that stayed as it is, the line is only about the others.
      !empty && (others > 0 || (isFitted(key) && (mode || changed))) && portionNote(planned, dish.items, items),
      empty
        ? h('p', { class: 'muted empty-note' }, 'Noch keine Zutaten.')
        : h('ul', { class: 'rows recipe' }, pot.map((item, i) => h('li', { 'data-key': String(i) },
          h('span', null, item.name), h('strong', null, `${plain(item.grams)} g`))))),
    steps.length > 0 && h('section', { class: 'group', 'data-key': 'steps' },
      h('h2', { class: 'group-title' }, 'Schritte'),
      h('ol', { class: 'card recipe-steps' }, steps.map((step, i) => h('li', { 'data-key': String(i) }, step)))),
    !steps.length && suggestion(app, dish),
    h('div', { class: 'cook-actions', 'data-key': 'done' }, first ? [eaten, keep] : [keep, eaten]),
  ].filter(Boolean);
}
