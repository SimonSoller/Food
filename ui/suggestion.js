// A suggested dish with the amounts fitted to its meal. Changing it is done in the dish itself.
import { dishPart } from '../nav.js';
import { sums } from '../nutrition.js';
import { reasonFor } from '../suggest.js';
import { h } from './dom.js';
import { context, fitted, SLOT_NAMES } from './fit.js';
import { plain } from './number.js';
import { amounts, backBar, group, row } from './parts.js';

/** @typedef {import('../types.js').App} App */

/** @param {App} app @param {object} dish @param {import('./fit.js').Mode} mode @param {string} up */
export function renderSuggestion(app, dish, mode, up) {
  const ctx = context(app, mode);
  const { dish: portion, changed } = fitted(app, dish, ctx);
  const steps = dish.steps.filter((step) => step.trim());
  const facts = [dish.minutes > 0 && `${dish.minutes} Min.`, amounts(sums(portion.items))].filter(Boolean).join(' · ');
  return [
    backBar(app, up, dish.name),
    h('h1', { 'data-key': 'title' }, dish.name),
    h('p', { class: 'muted input-line', 'data-key': 'facts' }, facts),
    h('p', { class: 'input-line', 'data-key': 'why' }, reasonFor(portion, ctx)),
    h('button', {
      type: 'button', class: 'btn primary wide', 'data-key': 'cook',
      onclick: () => app.nav.open({ detail: `${app.state.detail}/cook` }),
    }, 'Koche ich'),
    h('section', { class: 'group', 'data-key': 'items' },
      h('h2', { class: 'group-title' }, 'Zutaten für 1 Portion'),
      h('ul', { class: 'rows recipe' }, portion.items.map((item, i) => h('li', { 'data-key': String(i) },
        h('span', null, item.name), h('strong', null, `${plain(item.grams)} g`)))),
      changed && h('div', { class: 'group-note muted' }, h('p', null,
        `Beilagen und Öl sind an ${mode.prep ? 'eine Mahlzeit' : SLOT_NAMES[mode.slot]} und dein Ziel angepasst.`))),
    steps.length > 0 && h('section', { class: 'group', 'data-key': 'steps' },
      h('h2', { class: 'group-title' }, 'Schritte'),
      h('ol', { class: 'card recipe-steps' }, steps.map((step, i) => h('li', { 'data-key': String(i) }, step)))),
    group('edit', null, row('Gericht bearbeiten', () => app.nav.open({ detail: `${app.state.detail}/${dishPart(dish.id)}` }),
      { leads: true })),
  ].filter(Boolean);
}
