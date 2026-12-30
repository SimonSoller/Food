// „−  1  +“: whole portions to cook, or one portion in eighths.
import { MAX_PORTION, stepPortion } from '../nutrition.js';
import { countText, spokenPortions } from '../prepared.js';
import { h } from './dom.js';

// Minus, the value and plus. `less` and `more`: the name, the value the tap leads to and whether there is none.
function controls(less, shown, more, change, tag = 'strong') {
  const button = ([name, next, disabled], sign) => h('button', {
    type: 'button', class: 'btn step', 'aria-label': name, disabled, onclick: () => change(next),
  }, sign);
  return [button(less, '−'), h(tag, { 'aria-live': 'polite' }, shown), button(more, '+')];
}

/** How many whole portions, as a card of its own. */
export function stepper({ key, label, count, min, max, change }) {
  return h('div', { class: 'card stepper', 'data-key': key, role: 'group', 'aria-label': label },
    h('span', null, label),
    controls(
      [`${label}: eine Portion weniger`, count - 1, count - 1 < min], String(count),
      [`${label}: eine Portion mehr`, count + 1, count + 1 > max], change));
}

/** A portion in steps of an eighth, from ⅛ to `max`. */
export function amountStepper({ value, max = MAX_PORTION, change }) {
  const less = stepPortion(value, -1, max);
  const more = stepPortion(value, 1, max);
  return h('div', { class: 'amount', 'data-key': 'amount', role: 'group', 'aria-label': 'Portion in Achteln' },
    controls(
      ['Ein Achtel weniger', less, less >= value],
      [h('span', { 'aria-hidden': 'true' }, countText(value)), h('span', { class: 'sr-only' }, spokenPortions(value))],
      ['Ein Achtel mehr', more, more <= value], change, 'output'));
}
