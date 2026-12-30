// „−  1  +“: portions to cook, or one portion eaten, both down to eighths.
import { MAX_PORTION, stepPortion } from '../nutrition.js';
import { countText, spokenPortions } from '../prepared.js';
import { h } from './dom.js';

// Minus, the value and plus. Not a <strong> between them: in the card of a meal that is the sum.
// `less` and `more`: the name, the value the tap leads to and whether there is none.
function controls(less, shown, more, change) {
  const button = ([name, next, disabled], sign) => h('button', {
    type: 'button', class: 'btn step', 'aria-label': name, disabled, onclick: () => change(next),
  }, sign);
  return [button(less, '−'), h('output', { 'aria-live': 'polite' }, shown), button(more, '+')];
}

// The part beside the whole portions, as two halves of four that stand in one row where there is room.
function eighths(key, label, count, min, max, change) {
  const part = count % 1;
  const choice = (i) => {
    const value = count - part + i / 8;
    return h('label', { 'data-key': String(i) },
      h('input', {
        type: 'radio', name: `eighths-${key}`, checked: i / 8 === part, disabled: value < min || value > max,
        onchange: () => change(value),
      }),
      h('span', null, countText(i / 8)));
  };
  return h('div', { class: 'segmented eighths', 'data-key': 'eighths', role: 'radiogroup', 'aria-label': `${label}: Achtel` },
    [0, 4].map((from) => h('div', { 'data-key': String(from) }, [0, 1, 2, 3].map((i) => choice(from + i)))));
}

/**
 * A counter of portions, as a card of its own: „−“ and „+“ go in whole ones, and a tap on the number unfolds the
 * eighths (`open`).
 */
export function stepper({ key, label, count, min, max, open, toggle, change }) {
  // Where none is allowed, „−“ goes down to none from half a portion too.
  const less = min === 0 ? Math.max(0, count - 1) : count - 1;
  const button = (name, sign, next, off) => h('button', {
    type: 'button', class: 'btn step', 'aria-label': `${label}: eine Portion ${name}`, disabled: off, onclick: () => change(next),
  }, sign);
  return h('div', { class: 'card stepper', 'data-key': key, role: 'group', 'aria-label': label },
    h('span', null, label),
    // The three stay together where the name needs the line.
    h('div', { class: 'stepper-controls', 'data-key': 'controls' },
      button('weniger', '−', less, less < min || less === count),
      h('button', {
        type: 'button', class: 'btn value', 'aria-expanded': String(open),
        'aria-label': `${label}: ${spokenPortions(count)}`, onclick: toggle,
      }, h('strong', { 'aria-live': 'polite' }, countText(count))),
      button('mehr', '+', count + 1, count + 1 > max)),
    open && eighths(key, label, count, min, max, change));
}

/** A portion in steps of an eighth, from ⅛ to `max`. */
export function amountStepper({ value, max = MAX_PORTION, change }) {
  const less = stepPortion(value, -1, max);
  const more = stepPortion(value, 1, max);
  return h('div', { class: 'amount', 'data-key': 'amount', role: 'group', 'aria-label': 'Portion in Achteln' },
    controls(
      ['Ein Achtel weniger', less, less >= value],
      [h('span', { 'aria-hidden': 'true' }, countText(value)), h('span', { class: 'sr-only' }, spokenPortions(value))],
      ['Ein Achtel mehr', more, more <= value], change));
}
