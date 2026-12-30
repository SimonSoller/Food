// Words to keep in a list, as chips: a tap removes one, the field below adds more.
import { addTerms, splitTerms, withoutTerm } from '../fridge.js';
import { h } from './dom.js';

// What is typed and not added yet survives renders.
const drafts = new Map();

/** A chip that is on or off. */
export const toggleChip = (label, on, onclick, key = label) => h('button', {
  type: 'button', class: 'btn chip', 'data-key': key, 'aria-pressed': String(on), onclick,
}, label);

/** A field with its button; `add(terms)` gets what was typed. */
function adder(id, label, placeholder, add) {
  const commit = (field) => {
    const terms = splitTerms(field.value);
    drafts.delete(id);
    field.value = '';
    if (terms.length) add(terms);
  };
  return h('div', { class: 'adder', 'data-key': 'adder' },
    h('input', {
      type: 'text', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': label, placeholder, value: drafts.get(id) ?? '',
      oninput: (e) => drafts.set(id, e.target.value),
      onkeydown: (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        commit(e.currentTarget);
      },
    }),
    h('button', { type: 'button', class: 'btn', onclick: (e) => commit(e.currentTarget.previousSibling) }, 'Dazu'));
}

/**
 * The list `terms` as a group. `quick`: words offered to be tapped on and off.
 * @param {{ id: string, title: string, terms: string[], change: (terms: string[]) => void, quick?: string[],
 *   placeholder: string, note?: string, toggles?: boolean }} options
 */
export function termGroup({ id, title, terms, change, quick = [], placeholder, note }) {
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const own = terms.filter((term) => !quick.some((word) => same(word, term)));
  const chip = (word) => {
    const on = terms.some((term) => same(term, word));
    return toggleChip(word, on, () => change(on ? withoutTerm(terms, word) : addTerms(terms, [word])));
  };
  return h('section', { class: 'group', 'data-key': id, 'aria-label': title },
    h('h2', { class: 'group-title' }, title),
    h('div', { class: 'card terms' },
      (quick.length > 0 || own.length > 0) && h('div', { class: 'chips', 'data-key': 'chips' },
        quick.map(chip),
        own.map((term) => h('button', {
          type: 'button', class: 'btn chip', 'data-key': `own-${term}`, 'aria-label': `${term} entfernen`,
          onclick: () => change(withoutTerm(terms, term)),
        }, term, h('span', { class: 'cross', 'aria-hidden': 'true' }, '✕')))),
      adder(id, `${title} ergänzen`, placeholder, (words) => change(addTerms(terms, words)))),
    note && h('div', { class: 'group-note muted' }, h('p', null, note)));
}
