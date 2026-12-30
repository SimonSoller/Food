// „Meine Gerichte“ and one dish with its ingredients for one portion, its time and its steps.
import { editDish, myDishes, newDish } from '../dishes.js';
import { dishPart } from '../nav.js';
import { addItem, removeItem, setItem, sums } from '../nutrition.js';
import { h, toast } from './dom.js';
import { heldBy, hold, itemRow } from './items.js';
import { manualSheet } from './manual.js';
import { parseNumber } from './number.js';
import { amounts, backBar, chevron, fieldRow, group, growing, row, switchRow } from './parts.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAME = 80;
const MAX_STEP = 400;
const MAX_MINUTES = 600;
const CHANGED = 'Das Gericht hat sich inzwischen geändert.';

// Always the dish as it is now.
const now = (app, id) => app.allDishes().find((dish) => dish.id === id);

/** A change of the dish that is there now; `change(dish)` gives the new fields. */
function edit(app, id, change) {
  const dish = now(app, id);
  if (dish) app.saveDish(editDish(dish, change(dish)));
}

/** A removal that can be taken back, as long as the dish has not changed since. */
function undoable(app, id, change, message) {
  const before = now(app, id);
  edit(app, id, change);
  const after = now(app, id);
  toast(message, {
    label: 'Rückgängig',
    run: () => {
      const current = now(app, id);
      if (JSON.stringify(current) === JSON.stringify(after)) app.saveDish(before);
      else toast(CHANGED);
    },
  });
}

const summary = (dish) => [
  dish.items.length ? amounts(sums(dish.items)) : 'Noch keine Zutaten',
  dish.minutes > 0 && `${dish.minutes} Min.`,
].filter(Boolean).join(' · ');

function create(app) {
  const dish = newDish();
  app.saveDish(dish);
  app.nav.open({ detail: `${app.state.detail}/${dishPart(dish.id)}` });
  // Inside the tap, so that the keyboard comes up.
  document.querySelector('main textarea[aria-label="Name"]')?.focus();
}

/** @param {App} app @param {string} up */
export function renderDishes(app, up) {
  const dishes = myDishes(app.allDishes(), app.state.profile.dishes);
  const open = (dish) => app.nav.open({ detail: `${app.state.detail}/${dishPart(dish.id)}` });
  return [
    backBar(app, up, 'Meine Gerichte'),
    h('h1', { 'data-key': 'title' }, 'Meine Gerichte'),
    dishes.length
      ? group('list', null, dishes.map((dish) => h('button', {
        type: 'button', class: 'nav-row meal-row', 'data-key': dish.id, onclick: () => open(dish),
      }, h('span', { class: 'row-label' },
        h('span', { class: 'meal-name' }, dish.name || 'Ohne Namen'),
        h('small', { class: 'muted' }, summary(dish))), chevron())))
      : h('p', { class: 'muted empty-note', 'data-key': 'empty' }, 'Noch keine Gerichte. Tippe in einer Mahlzeit auf „Als Gericht merken“.'),
    group('new', null, row('Neues Gericht', () => create(app), { action: true })),
  ];
}

function ingredients(app, dish) {
  const items = (change) => edit(app, dish.id, (current) => ({ items: change({ items: current.items }).items }));
  return group('items', 'Zutaten für 1 Portion', [
    ...dish.items.map((item, i) => itemRow(item, i, {
      items: () => now(app, dish.id)?.items,
      stale: CHANGED,
      change: (change) => items((current) => setItem(current, i, change)),
      app,
      remove: () => undoable(app, dish.id, (current) => ({ items: removeItem({ items: current.items }, i).items }),
        `${item.name} gelöscht`),
    })),
    row('Zutat hinzufügen', () => manualSheet(app, {
      title: 'Zutat hinzufügen', ok: 'Hinzufügen',
      done: ([item]) => items((current) => addItem(current, item)),
    }), { action: true, key: 'add' }),
  ]);
}

function facts(app, dish) {
  return group('facts', null, [
    fieldRow('Zeit', 'Min.', {
      inputmode: 'numeric', value: dish.minutes ? String(dish.minutes) : '', placeholder: 'offen',
      oninput: (e) => {
        const minutes = e.target.value.trim() ? Math.round(parseNumber(e.target.value)) : 0;
        if (minutes >= 0 && minutes <= MAX_MINUTES) edit(app, dish.id, () => ({ minutes }));
      },
    }),
    switchRow('Lässt sich gut aufwärmen', dish.reheats, (reheats) => edit(app, dish.id, () => ({ reheats }))),
  ]);
}

function steps(app, dish) {
  const add = () => {
    edit(app, dish.id, (current) => ({ steps: [...current.steps, ''] }));
    [...document.querySelectorAll('main .step-row textarea')].at(-1)?.focus();
  };
  return group('steps', 'Schritte', [
    ...dish.steps.map((step, i) => h('div', { class: 'step-row', 'data-key': String(i) },
      h('span', { class: 'muted', 'aria-hidden': 'true' }, `${i + 1}.`),
      growing({
        value: step, 'aria-label': `Schritt ${i + 1}`, maxlength: String(MAX_STEP),
        onfocus: (e) => hold(e.target, step),
        oninput: (e) => {
          const field = e.target;
          const stored = now(app, dish.id)?.steps[i];
          // The steps may have been replaced while the field was in use.
          if (stored !== heldBy(field, step)) {
            toast(CHANGED);
            field.value = stored ?? '';
            hold(field, stored);
            return;
          }
          hold(field, field.value);
          edit(app, dish.id, (current) => ({ steps: current.steps.map((old, j) => (j === i ? field.value : old)) }));
        },
      }),
      h('button', {
        type: 'button', class: 'btn remove', 'aria-label': `Schritt ${i + 1} entfernen`,
        onclick: () => undoable(app, dish.id,
          (current) => ({ steps: current.steps.filter((_, j) => j !== i) }), 'Schritt gelöscht'),
      }, '✕'))),
    row('Schritt hinzufügen', add, { action: true, key: 'add' }),
  ]);
}

/** @param {App} app @param {object} dish @param {string} up */
export function renderDish(app, dish, up) {
  const sum = sums(dish.items);
  return [
    backBar(app, up, dish.name || 'Gericht'),
    h('h1', { class: 'sr-only', 'data-key': 'title' }, dish.name || 'Gericht'),
    growing({
      'data-key': 'name',
      value: dish.name,
      'aria-label': 'Name',
      placeholder: 'Name des Gerichts',
      maxlength: String(MAX_NAME),
      enterkeyhint: 'done',
      oninput: (e) => {
        const name = e.target.value.replace(/\s+/g, ' ').trim();
        if (name) edit(app, dish.id, () => ({ name }));
      },
      onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      },
    }),
    dish.items.length > 0 && h('p', { class: 'muted input-line', 'data-key': 'sum' }, `${amounts(sum)} je Portion`),
    h('button', {
      type: 'button', class: 'btn primary wide', 'data-key': 'cook',
      onclick: () => app.nav.open({ detail: `${app.state.detail}/cook` }),
    }, 'Koche ich'),
    ingredients(app, dish),
    facts(app, dish),
    steps(app, dish),
    group('actions', null, row('Löschen', () => {
      app.deleteDish(dish.id);
      app.nav.back();
    }, { danger: true, key: 'delete' })),
  ].filter(Boolean);
}
