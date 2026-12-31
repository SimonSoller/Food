// „Koche ich“: the ingredients for as many portions as are cooked, and the steps, in a size to read from the stove.
import { dayKey } from '../days.js';
import { countUse, setUse } from '../dishes.js';
import { isSpent, stepsKey } from '../estimate.js';
import { fridgeDay, fridgeItems, putBack, useUp } from '../fridge.js';
import { mixPortions } from '../portions.js';
import { cook, eat, portionsText } from '../prepared.js';
import { writeShared } from '../sharing.js';
import { inFridge } from '../suggest.js';
import { h, toast } from './dom.js';
import { askSteps, canAsk, resetTime, stepsStatus } from './estimate.js';
import { counters, forget, isFitted, plan, portionNote, portionTitle, setFitted } from './fit.js';
import { plain } from './number.js';
import { backBar, group, row, switchRow } from './parts.js';
import { shareText } from './share.js';

/** @typedef {import('../types.js').App} App */

/** Counts the dish and returns how to take that back. */
function counted(app, id) {
  const before = app.state.profile.dishes[id];
  app.put('profile', countUse(app.state.profile, id, new Date()));
  return () => app.put('profile', setUse(app.state.profile, id, before));
}

// Takes the fresh things that were cooked with out of the fridge list and returns how to take that back.
function usedUp(app, ingredients) {
  const now = new Date();
  const { items, gone } = useUp(fridgeItems(app.state.fridge, now), ingredients, (item, name) => inFridge(item, [name]));
  if (!gone.length) return () => {};
  app.put('fridge', fridgeDay(items, now));
  return () => app.put('fridge', fridgeDay(putBack(fridgeItems(app.state.fridge, new Date()), gone), new Date()));
}

// The confirmation, and where somebody else gets some of the pot, sharing it: a normal portion each.
function confirm(message, dish, others, undo) {
  const give = () => shareText(writeShared({
    name: dish.name || 'Gericht', items: dish.items, portions: others, cookedAt: dayKey(new Date()),
  }));
  toast(message, { label: 'Rückgängig', run: undo }, ...(others > 0 ? [{ label: 'Teilen', run: give }] : []));
}

// Eaten now: nothing goes to the stock.
function eatNow(app, dish, items, portions, others, key) {
  const uncount = counted(app, dish.id);
  const restore = usedUp(app, items);
  forget(key);
  const { meal } = eat(cook(dish, { items, portions, now: new Date() }), portions);
  app.saveMeal(meal);
  app.nav.back();
  confirm(`${portionsText(portions)} eingetragen`, dish, others, () => {
    uncount();
    restore();
    app.removeMeal(meal.id);
  });
}

// Only one's own portions are kept; `others`: the pot held more than these.
function toStock(app, dish, items, portions, others, key) {
  const uncount = counted(app, dish.id);
  const restore = usedUp(app, items);
  const entry = cook(dish, { items, portions, shared: others > 0, others, now: new Date() });
  app.savePrepared(entry);
  forget(key);
  app.nav.back();
  confirm(`${portionsText(portions)} aufgehoben`, dish, others, () => {
    uncount();
    restore();
    app.removePrepared(entry.id);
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
  const { key, mine, others, ahead, portion, changed } = planned;
  const items = isFitted(key) ? portion.items : dish.items;
  const pot = mixPortions(items, dish.items, mine, others);
  const steps = dish.steps.filter((step) => step.trim());
  const empty = !dish.items.length;
  // Less than two of one's own are eaten at once; from two on keeping them comes first, and „Gegessen“ is one.
  const first = mine < 2;
  const now = first ? mine : 1;
  const keep = h('button', {
    type: 'button', class: `btn wide${first ? '' : ' primary'}`, disabled: empty, 'data-key': 'keep',
    onclick: () => toStock(app, dish, items, mine, others, key),
  }, 'Aufheben für später');
  const eaten = h('button', {
    type: 'button', class: `btn wide${first ? ' primary' : ''}`, disabled: empty, 'data-key': 'eat',
    onclick: () => eatNow(app, dish, items, now, others, key),
  }, now === 1 ? 'Gegessen' : `${portionsText(now)} gegessen`);
  return [
    backBar(app, up, dish.name || 'Gericht'),
    h('h1', { 'data-key': 'title' }, dish.name || 'Gericht'),
    dish.minutes > 0 && h('p', { class: 'muted input-line', 'data-key': 'minutes' }, `${dish.minutes} Minuten`),
    ...counters(app, planned),
    changed && h('div', { class: 'rows prep', 'data-key': 'fit' }, switchRow('An mein Ziel anpassen', isFitted(key), (on) => {
      setFitted(key, on);
      app.render();
    })),
    h('section', { class: 'group', 'data-key': 'items' },
      h('h2', { class: 'group-title' }, portionTitle(planned, dish.items, items)),
      // For an own dish that stayed one normal portion the line would say nothing.
      !empty && (others > 0 || (!ahead && (mine !== 1 || (isFitted(key) && (mode || changed))))) && portionNote(planned, dish.items, items),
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
