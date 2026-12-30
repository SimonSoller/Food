// „Teilen“ (plan.md, chapter 7): handing a meal or cooked food to somebody else, and the sheet that shows what arrived
// from them.
import { dayKey } from '../days.js';
import { excluded, notEaten } from '../diet.js';
import { sums } from '../nutrition.js';
import { cook, portionsText } from '../prepared.js';
import { shareName, writeShared } from '../sharing.js';
import { h, openSheet, toast } from './dom.js';
import { plain, whole } from './number.js';
import { cookedWhen, group } from './parts.js';
import { shareText } from './share.js';
import { amountStepper, stepper } from './stepper.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAME = 80;
const MAX_GIVEN = 12;

/** One portion of a meal; inside the tap. */
export const shareMeal = (meal) => shareText(writeShared({ name: shareName(meal), items: meal.items }));

// A counter of portions in a sheet, with its eighths.
function counter(sheet, state, label, max) {
  return stepper({
    key: 'count', label, count: state.count, min: 1 / 8, max, open: state.open,
    toggle: () => { state.open = !state.open; sheet.redraw(); },
    change: (count) => { state.count = count; sheet.redraw(); },
  });
}

/** Asks how many portions of what was cooked ahead somebody gets, and shares them. */
export function giveSheet(entry) {
  const state = { count: entry.others ?? 1, open: false };
  openSheet('Teilen', (sheet) => [
    h('p', { class: 'muted', 'data-key': 'what' }, `${entry.name || 'Vorgekocht'}, gekocht ${cookedWhen(entry.cookedAt)}`),
    counter(sheet, state, 'Portionen', Math.max(MAX_GIVEN, entry.others ?? 1)),
    h('div', { class: 'dialog-actions', 'data-key': 'actions' },
      h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen'),
      h('button', {
        type: 'button', class: 'btn primary',
        onclick: () => {
          shareText(writeShared({ ...entry, portions: state.count }));
          sheet.close();
        },
      }, 'Teilen')),
  ]);
}

// What of it the person does not eat, by name; the name of the dish if no ingredient says it.
function notFor(profile, { name, items }) {
  const terms = notEaten(profile);
  if (!excluded({ name, items }, terms)) return null;
  const found = items.filter((item) => excluded({ name: item.name, items: [] }, terms)).map((item) => item.name);
  return found.join(', ') || name;
}

/**
 * What arrived, before any of it is stored. `enter(fields)` makes the meal; `stored` runs once it went to the stock.
 * @param {App} app
 * @param {{ name: string, portions: number, cookedAt: string | null, items: object[] }} shared
 * @param {(fields: object) => void} enter
 * @param {() => void} stored
 */
export function receiveSheet(app, shared, enter, stored) {
  const name = shared.name.slice(0, MAX_NAME);
  const { items, cookedAt } = shared;
  let portion = 1;
  const stock = { count: shared.portions, open: false };

  const keep = () => {
    const today = dayKey(new Date());
    const day = cookedAt > today ? today : cookedAt;
    const entry = {
      ...cook({ id: '', name, items }, { portions: stock.count, now: new Date(`${day}T12:00`) }), given: true,
    };
    app.savePrepared(entry);
    stored();
    toast(`${portionsText(entry.portions)} im Vorrat`, { label: 'Rückgängig', run: () => app.removePrepared(entry.id) });
  };

  openSheet(name, (sheet) => {
    const sum = sums(items, portion);
    const avoided = notFor(app.state.profile, shared);
    return [
      h('div', { class: 'card totals', 'data-key': 'totals' },
        h('p', { class: 'total-kcal' }, h('strong', null, whole(sum.kcal)), ' kcal'),
        h('p', null, `${whole(sum.protein)} g Eiweiß`),
        items.some((item) => item.unsure) && h('p', { class: 'muted', 'data-key': 'unsure' }, 'Unsicher: Bei einer Zutat fehlen Werte.'),
        h('p', { class: 'muted', 'data-key': 'origin' }, cookedAt
          ? `Von jemandem geteilt, gekocht ${cookedWhen(cookedAt)}.` : 'Von jemandem geteilt.'),
        h('div', { class: 'portion', 'data-key': 'portion' },
          h('span', { 'aria-hidden': 'true' }, 'Deine Portion'),
          amountStepper({ value: portion, change: (next) => { portion = next; sheet.redraw(); } }))),
      avoided && h('p', { class: 'card', 'data-key': 'avoided' }, `Darin ist etwas, das du nicht isst: ${avoided}.`),
      group('items', 'Zutaten für 1 Portion', items.map((item, i) => h('div', { class: 'line-row', 'data-key': String(i) },
        h('span', { class: 'row-label' }, item.name),
        h('span', null, `${plain(item.grams)} g`)))),
      cookedAt && counter(sheet, stock, 'Für den Vorrat', Math.max(MAX_GIVEN, shared.portions)),
      cookedAt && h('button', {
        type: 'button', class: 'btn wide', 'data-key': 'stock', onclick: () => { sheet.close(); keep(); },
      }, 'In den Vorrat'),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen'),
        h('button', {
          type: 'button', class: 'btn primary', onclick: () => { sheet.close(); enter({ name, items, portion }); },
        }, 'Eintragen')),
    ];
  });
}
