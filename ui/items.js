// An ingredient in a list, of a meal or of a dish: its amount to type into, a tap on it changes or deletes it.
import { sameItem, sums } from '../nutrition.js';
import { h, toast } from './dom.js';
import { itemSheet, validGrams } from './manual.js';
import { parseNumber, plain, whole } from './number.js';

// What a focused field belongs to: what was there when it got the focus, or what it made of that itself.
const held = new WeakMap();
export const hold = (field, value) => held.set(field, value);
export const heldBy = (field, shown) => (held.has(field) ? held.get(field) : shown);

/**
 * The row of ingredient `i`. `change(fields)` gets only what differs; `remove()` takes it out. Both only run while
 * `items()[i]`, what is stored now, is still the ingredient that was opened; else `stale` is said.
 * @param {object} item
 * @param {number} i
 * @param {{ portion?: number, items: () => object[] | undefined, stale: string,
 *   change: (fields: object) => void, remove: () => void }} options
 */
export function itemRow(item, i, { portion = 1, items, stale, change, remove }) {
  const sum = sums([item], portion);
  const current = () => items()?.[i];
  const guarded = (run) => (...args) => {
    if (sameItem(current(), item)) run(...args);
    else toast(stale);
  };
  return h('div', { class: 'item-row', 'data-key': `${i}-${item.name}` },
    h('button', {
      type: 'button', class: 'item-open',
      onclick: () => itemSheet(item, { change: guarded(change), remove: guarded(remove) }),
    },
      h('span', null, item.name),
      h('small', { class: 'muted' }, item.unsure ? 'unsicher, ändern'
        : `${whole(sum.kcal)} kcal · ${whole(sum.protein)} g Eiweiß`)),
    h('label', { class: 'grams' },
      h('input', {
        type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': `${item.name}, Gramm`, value: plain(item.grams),
        onfocus: (e) => hold(e.target, item),
        oninput: (e) => {
          const field = e.target;
          if (!sameItem(current(), heldBy(field, item))) {
            toast(stale);
            if (current()) {
              field.value = plain(current().grams);
              hold(field, current());
            }
            return;
          }
          const grams = parseNumber(field.value);
          if (!validGrams(grams)) return;
          change({ grams });
          hold(field, current());
        },
      }),
      h('span', { class: 'muted', 'aria-hidden': 'true' }, 'g')));
}
