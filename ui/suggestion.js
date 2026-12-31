// A suggested dish, for today with the amounts fitted to its meal. Changing it is done in the dish itself.
import { dishPart } from '../nav.js';
import { sums } from '../nutrition.js';
import { mixPortions } from '../portions.js';
import { reasonFor } from '../suggest.js';
import { h } from './dom.js';
import { counters, plan, portionNote, portionTitle, SLOT_NAMES } from './fit.js';
import { plain } from './number.js';
import { amounts, backBar, group, row } from './parts.js';

/** @typedef {import('../types.js').App} App */

/** @param {App} app @param {object} dish @param {import('./fit.js').Mode} mode @param {string} up */
export function renderSuggestion(app, dish, mode, up) {
  const planned = plan(app, dish, mode);
  const { mine, others, ahead, ctx, portion, changed } = planned;
  const steps = dish.steps.filter((step) => step.trim());
  // Said from the start: the line must not grow, and move the counters, on the first tap.
  const per = others && !ahead ? ' je Portion für dich' : ' je Portion';
  const facts = [dish.minutes > 0 && `${dish.minutes} Min.`, `${amounts(sums(portion.items))}${per}`]
    .filter(Boolean).join(' · ');
  return [
    backBar(app, up, dish.name),
    h('h1', { 'data-key': 'title' }, dish.name),
    h('p', { class: 'muted input-line', 'data-key': 'facts' }, facts),
    h('p', { class: 'input-line', 'data-key': 'why' }, reasonFor(portion, ctx)),
    h('button', {
      type: 'button', class: 'btn primary wide', 'data-key': 'cook',
      onclick: () => app.nav.open({ detail: `${app.state.detail}/cook` }),
    }, 'Koche ich'),
    ...counters(app, planned),
    h('section', { class: 'group', 'data-key': 'items' },
      h('h2', { class: 'group-title' }, portionTitle(planned, dish.items, portion.items)),
      portionNote(planned, dish.items, portion.items),
      h('ul', { class: 'rows recipe' }, mixPortions(portion.items, dish.items, mine, others).map((item, i) => h('li', { 'data-key': String(i) },
        h('span', null, item.name), h('strong', null, `${plain(item.grams)} g`)))),
      changed && h('div', { class: 'group-note muted' }, h('p', null,
        `Beilagen und Öl sind an ${SLOT_NAMES[mode.slot]} und dein Ziel angepasst.`))),
    steps.length > 0 && h('section', { class: 'group', 'data-key': 'steps' },
      h('h2', { class: 'group-title' }, 'Schritte'),
      h('ol', { class: 'card recipe-steps' }, steps.map((step, i) => h('li', { 'data-key': String(i) }, step)))),
    group('edit', null, row('Gericht bearbeiten', () => app.nav.open({ detail: `${app.state.detail}/${dishPart(dish.id)}` }),
      { leads: true })),
  ].filter(Boolean);
}
