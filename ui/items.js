// An ingredient in a list, of a meal or of a dish: its amount to type into, a tap on it changes or deletes it. A changed
// weight of a counted ingredient of a meal is remembered as that of one unit.
import { learnWeight, rememberFood, unlearnWeight } from '../mine.js';
import { sameItem, sums } from '../nutrition.js';
import { amountText } from '../units.js';
import { h, toast } from './dom.js';
import { itemSheet, validGrams } from './manual.js';
import { parseNumber, plain, whole } from './number.js';

// What a focused field belongs to: what was there when it got the focus, or what it made of that itself.
const held = new WeakMap();
export const hold = (field, value) => held.set(field, value);
export const heldBy = (field, shown) => (held.has(field) ? held.get(field) : shown);
// The ingredient as it was before its grams are typed, for learning.
const before = new WeakMap();

// The profile with these foods, on top of what another tab may have stored meanwhile.
const keepFoods = async (app, change) => {
  await app.catchUp();
  const list = change(app.state.profile.foods);
  if (list !== app.state.profile.foods) await app.put('profile', { ...app.state.profile, foods: list });
  app.render();
};

/** Remembers what one unit weighs, after the person changed the grams of `item` to `grams`. */
function learn(app, item, grams, once) {
  const learned = learnWeight(app.state.profile.foods, item, grams);
  if (!learned) return;
  keepFoods(app, (list) => learnWeight(list, item, grams)?.list ?? list);
  toast(`Gemerkt: 1 ${item.unit} ${item.name} = ${plain(learned.each)} g`, {
    label: 'Nur diesmal',
    run: () => {
      once?.();
      keepFoods(app, (list) => unlearnWeight(list, item, learned));
    },
  });
}

/** „Als eigenes Lebensmittel merken“. */
function keepOwn(app, fields) {
  keepFoods(app, (list) => rememberFood(list, fields));
  toast(`„${fields.name}“ unter „Meine Lebensmittel“ gemerkt`);
}

/**
 * The row of ingredient `i`. `change(fields)` gets only what differs; `remove()` takes it out. Both only run while
 * `items()[i]`, what is stored now, is still the ingredient that was opened; else `stale` is said. `learns`: a changed
 * weight teaches what one unit weighs.
 * @param {object} item
 * @param {number} i
 * @param {{ app: import('../types.js').App, portion?: number, items: () => object[] | undefined, stale: string,
 *   change: (fields: object) => void, remove: () => void, learns?: boolean, once?: () => void }} options
 *   `once`: „Nur diesmal“ was said to a learned weight
 */
export function itemRow(item, i, { app, portion = 1, items, stale, change, remove, learns = false, once }) {
  const sum = sums([item], portion);
  const current = () => items()?.[i];
  const guarded = (run) => (...args) => {
    if (sameItem(current(), item)) run(...args);
    else toast(stale);
  };
  const amount = amountText(item);
  const changed = (fields) => {
    change(fields);
    if (learns && fields.grams !== undefined) learn(app, item, fields.grams, once);
  };
  return h('div', { class: 'item-row', 'data-key': `${i}-${item.name}` },
    h('button', {
      type: 'button', class: 'item-open',
      onclick: () => itemSheet(item, {
        change: guarded(changed), remove: guarded(remove), apply: guarded(change), keep: (fields) => keepOwn(app, fields),
      }),
    },
      h('span', null, item.name),
      h('small', { class: 'muted' }, [amount, item.unsure ? 'unsicher, ändern'
        : `${whole(sum.kcal)} kcal · ${whole(sum.protein)} g Eiweiß`].filter(Boolean).join(' · '))),
    h('label', { class: 'grams' },
      h('input', {
        type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': `${item.name}, Gramm`, value: plain(item.grams),
        onfocus: (e) => {
          hold(e.target, item);
          before.set(e.target, item);
        },
        // Once the field is left, not with every key.
        onchange: (e) => {
          const from = before.get(e.target);
          const to = current();
          if (!from || !to) return;
          before.set(e.target, to);
          if (learns && from.name === to.name && from.unit === to.unit && from.count === to.count
            && parseNumber(e.target.value) === to.grams) learn(app, from, to.grams, once);
        },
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
