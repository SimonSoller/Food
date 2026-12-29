// An ingredient in a list, of a meal or of a dish: its amount to type into, a tap on it changes or deletes it.
import { sums } from '../nutrition.js';
import { h } from './dom.js';
import { itemSheet, validGrams } from './manual.js';
import { parseNumber, plain, whole } from './number.js';

/**
 * The row of ingredient `i`. `change(fields)` gets only what differs; `remove()` takes it out.
 * @param {object} item
 * @param {number} i
 */
export function itemRow(item, i, { portion = 1, change, remove }) {
  const sum = sums([item], portion);
  return h('div', { class: 'item-row', 'data-key': `${i}-${item.name}` },
    h('button', { type: 'button', class: 'item-open', onclick: () => itemSheet(item, { change, remove }) },
      h('span', null, item.name),
      h('small', { class: 'muted' }, item.unsure ? 'unsicher, ändern'
        : `${whole(sum.kcal)} kcal · ${whole(sum.protein)} g Eiweiß`)),
    h('label', { class: 'grams' },
      h('input', {
        type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': `${item.name}, Gramm`, value: plain(item.grams),
        oninput: (e) => {
          const grams = parseNumber(e.target.value);
          if (validGrams(grams)) change({ grams });
        },
      }),
      h('span', { class: 'muted', 'aria-hidden': 'true' }, 'g')));
}
