// One entry of the stock: what is left, when it was cooked, weighing the pot, throwing it away.
import { sums } from '../nutrition.js';
import { portionOfGrams, portionsText, potNow, setLeft, weighPot } from '../prepared.js';
import { h } from './dom.js';
import { parseNumber, whole } from './number.js';
import { giveSheet } from './sharing.js';
import { amounts, backBar, dayName, fieldRow, group, row } from './parts.js';
import { clearStock, eatFromStock, leftText, stockActions } from './stock.js';

/** @typedef {import('../types.js').App} App */

const MAX_LEFT = 50;
const MAX_POT = 30_000;

// What survives a render: the entries whose pot is being weighed, and the own portion typed for one.
const weighing = new Set();
const portions = new Map();

// Always the entry as it is now.
const now = (app, id) => app.state.prepared.find((entry) => entry.id === id);

// After the last portion there is nothing to show any more.
function leaveIfGone(app, id) {
  if (!now(app, id)) app.nav.back();
}

function pot(app, entry) {
  const { id } = entry;
  const held = potNow(entry);
  const mine = entry.shared && h('p', { class: 'muted share', 'data-key': 'mine' }, 'Wiege nur deinen Teil.');
  if (held === null && !weighing.has(id)) {
    return [row('Topf wiegen', () => { weighing.add(id); app.render(); }, { action: true, key: 'weigh' }), mine];
  }
  const grams = parseNumber(portions.get(id) ?? '');
  const share = grams > 0 ? portionOfGrams(entry, grams) : null;
  const fits = share !== null && share <= entry.left + 0.005;
  const eaten = Math.round(share * 100) / 100;
  return [
    mine,
    fieldRow('Inhalt jetzt', 'g', {
      inputmode: 'numeric', value: held === null ? '' : String(Math.round(held)), placeholder: 'ohne Topf',
      oninput: (e) => {
        const text = e.target.value.trim();
        const value = text ? parseNumber(text) : null;
        if (value !== null && !(value > 0 && value <= MAX_POT)) return;
        weighing.add(id);
        app.savePrepared(weighPot(now(app, id), value));
      },
    }),
    fieldRow('Meine Portion', 'g', {
      inputmode: 'numeric', value: portions.get(id) ?? '',
      oninput: (e) => { portions.set(id, e.target.value); app.render(); },
    }),
    share !== null && h('p', { class: 'muted share', 'data-key': 'share', role: 'status' }, fits
      ? `≈ ${portionsText(share)}, ${whole(sums(entry.items, share).kcal)} kcal`
      : 'So viel ist nicht mehr im Topf.'),
    fits && eaten > 0 && row('Diese Portion gegessen', () => {
      portions.delete(id);
      eatFromStock(app, id, eaten);
      leaveIfGone(app, id);
    }, { action: true, key: 'eat-grams' }),
  ];
}

/** @param {App} app @param {object} entry @param {string} up */
export function renderPrepared(app, entry, up) {
  const { id } = entry;
  return [
    backBar(app, up, entry.name),
    h('h1', { 'data-key': 'title' }, entry.name || 'Vorgekocht'),
    h('div', { class: 'card stock', 'data-key': 'stock' },
      h('p', null, leftText(entry)),
      h('p', { class: 'muted' }, `Gekocht: ${dayName(entry.cookedAt)}`),
      h('p', { class: 'muted' }, `${amounts(sums(entry.items))} je Portion`),
      // What empties the stock leads back.
      stockActions(app, entry, () => leaveIfGone(app, id))),
    group('amount', 'Aufgehoben', [
      // The room for a unit only beside the weights, which have one.
      fieldRow('Portionen übrig', potNow(entry) === null && !weighing.has(id) ? '' : '\u00a0', {
        inputmode: 'decimal', // Eighths have three places: none is rounded away.
        value: String(Math.round(entry.left * 1000) / 1000).replace('.', ','),
        oninput: (e) => {
          const left = parseNumber(e.target.value);
          if (left > 0 && left <= MAX_LEFT) app.savePrepared(setLeft(now(app, id), left));
        },
      }),
      ...pot(app, entry),
    ]),
    group('actions', null, [
      entry.items.length > 0 && row('Teilen', () => giveSheet(now(app, id)), { action: true, key: 'share' }),
      row('Wegwerfen', () => {
        clearStock(app, id, 'Weggeworfen');
        leaveIfGone(app, id);
      }, { danger: true, key: 'away' }),
    ]),
  ];
}
