// What was cooked ahead: the cards on top of „Heute“, and eating from it, throwing it away and taking that back.
import { preparedPart } from '../nav.js';
import { MAX_PORTION, PORTIONS } from '../nutrition.js';
import { eat, giveBack, keep, portionsText, statusOf } from '../prepared.js';
import { h, openSheet, toast } from './dom.js';
import { chevron, dayName } from './parts.js';
import { amountStepper } from './stepper.js';

/** @typedef {import('../types.js').App} App */

// A second tap right after the first is a double tap, not a second portion.
const DOUBLE_TAP_MS = 500;
let tapped = { id: null, at: -Infinity };

const find = (app, id) => app.state.prepared.find((entry) => entry.id === id);

/** Eats from the stock and enters the meal; „Rückgängig“ takes back both. */
export function eatFromStock(app, id, wanted) {
  const before = find(app, id);
  if (!before) return;
  const { prepared, meal } = eat(before, wanted, new Date());
  app.saveMeal(meal);
  app.savePrepared(prepared);
  toast(`${portionsText(meal.portion)} eingetragen`, {
    label: 'Rückgängig',
    run: () => {
      app.removeMeal(meal.id);
      app.savePrepared(giveBack(find(app, id), before, meal.portion));
    },
  });
}

/** Takes it out of the stock without entering a meal. */
export function clearStock(app, id, message) {
  const before = find(app, id);
  if (!before) return;
  app.removePrepared(id);
  toast(message, { label: 'Rückgängig', run: () => app.savePrepared(before) });
}

// The quick choices, or any eighth; never more than is left.
function chooseAmount(app, id, done) {
  const { name, left } = find(app, id);
  let amount = Math.min(1, left);
  openSheet(name, (sheet) => {
    const most = Math.min(MAX_PORTION, find(app, id)?.left ?? left);
    amount = Math.min(amount, most);
    const take = (portion) => { sheet.close(); eatFromStock(app, id, portion); done(); };
    return [
      h('div', { class: 'rows', 'data-key': 'amounts' }, PORTIONS.filter((portion) => portion <= most).map((portion) => h('button', {
        type: 'button', class: 'nav-row action', 'data-key': String(portion), onclick: () => take(portion),
      }, `${portionsText(portion)} gegessen`))),
      h('div', { class: 'portion', 'data-key': 'exact' },
        amountStepper({ value: amount, max: most, change: (next) => { amount = next; sheet.redraw(); } }),
        h('button', { type: 'button', class: 'btn primary', onclick: () => take(amount) },
          `${portionsText(amount)} eintragen`)),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen')),
    ];
  });
}

/** „noch 2 Portionen“, on the third day with „heute aufessen“. */
export const leftText = (entry, now = new Date()) => `noch ${portionsText(entry.left)}${
  statusOf(entry, now) === 'last' ? ' · heute aufessen' : ''}`;

export const cookedText = (entry) => `gekocht: ${dayName(entry.cookedAt)}`;

/** The buttons of an entry: eating, or the question what became of it. `done` runs after the stock changed. */
export function stockActions(app, entry, done = () => {}) {
  const { id } = entry;
  const clear = (message) => { clearStock(app, id, message); done(); };
  const button = (label, onclick, kind = '', attrs = {}) => h('button', {
    type: 'button', class: `btn ${kind}`, 'data-key': label, onclick, ...attrs,
  }, label);
  if (statusOf(entry, new Date()) === 'ask') {
    return h('div', { class: 'ask', 'data-key': 'ask' },
      h('p', null, 'Noch da?'),
      h('div', { class: 'stock-actions' },
        button('Aufgegessen', () => clear('Nicht mehr aufgehoben. Nichts eingetragen.')),
        button('Weggeworfen', () => clear('Weggeworfen')),
        button('Noch da', () => app.savePrepared(keep(find(app, id), new Date())))));
  }
  return h('div', { class: 'stock-actions', 'data-key': 'eat' },
    button('Gegessen', (e) => {
      if (tapped.id === id && e.timeStamp - tapped.at < DOUBLE_TAP_MS) return;
      tapped = { id, at: e.timeStamp };
      eatFromStock(app, id, 1);
      done();
    }, 'primary'),
    button('Menge', () => chooseAmount(app, id, done), '',
      { 'aria-label': 'Andere Menge', 'aria-haspopup': 'dialog' }));
}

/** The cards on „Heute“, the oldest first. @param {App} app */
export function stockCards(app) {
  return [...app.state.prepared]
    .sort((a, b) => a.cookedAt.localeCompare(b.cookedAt))
    .map((entry) => {
      const asking = statusOf(entry, new Date()) === 'ask';
      return h('section', { class: 'card stock', 'data-key': `stock-${entry.id}`, 'aria-label': entry.name },
        h('button', {
          type: 'button', class: 'stock-open', 'data-key': 'open',
          onclick: () => app.nav.open({ detail: preparedPart(entry.id) }),
        },
        h('span', { class: 'row-label' },
          h('strong', null, entry.name || 'Ohne Namen'),
          h('span', { class: 'muted' }, leftText(entry), asking && ` · ${cookedText(entry)}`)),
        chevron()),
        stockActions(app, entry));
    });
}
