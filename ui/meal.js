// One meal: name, time, pictures, sums, ingredients, and everything that can be corrected.
import { dayKey, isoLocal } from '../days.js';
import { dishFromMeal, dishLike } from '../dishes.js';
import { dishPart } from '../nav.js';
import { addItem, PORTIONS, removeItem, setItem, setPortion, sums } from '../nutrition.js';
import { dialog, h, svg, toast } from './dom.js';
import { canAsk, resetTime, statusOf } from './estimate.js';
import { itemRow } from './items.js';
import { manualSheet } from './manual.js';
import { whole } from './number.js';
import { backBar, group, growing, row, segmented } from './parts.js';
import { picturesOf } from './photos.js';
import { reviewHint } from './review.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAME = 80;
const CHANGED = 'Die Mahlzeit hat sich inzwischen geändert.';
const PORTION_NAMES = { 0.5: '½', 1: '1', 1.5: '1½', 2: '2' };
const STAR = 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.9z';

const two = (n) => String(n).padStart(2, '0');

// Always the meal as it is now: an answer may have come since the screen was drawn.
const now = (app, id) => app.state.meals.find((meal) => meal.id === id);

/** A change that offers to be taken back, as long as nothing else has happened to the meal. */
function undoable(app, meal, next, message) {
  app.saveMeal(next);
  toast(message, {
    label: 'Rückgängig',
    run: () => {
      if (now(app, meal.id) === next) app.saveMeal(meal);
      else toast(CHANGED);
    },
  });
}

const addByHand = (app, id) => manualSheet(app, {
  title: 'Zutat hinzufügen', ok: 'Hinzufügen',
  done: ([item]) => {
    const meal = now(app, id);
    if (meal) app.saveMeal(addItem(meal, item));
  },
});

async function estimateAgain(app, id) {
  if (now(app, id).byHand && now(app, id).items.length) {
    const yes = await dialog({
      title: 'Neu schätzen?',
      text: 'Die neue Schätzung ersetzt die Zutaten, auch deine Änderungen.',
      ok: 'Neu schätzen',
    });
    if (!yes) return;
  }
  app.estimateAgain(id);
}

// What the meal is waiting for, and what can be done about it.
function status(app, meal) {
  const phase = statusOf(app, meal);
  if (!phase || phase === 'unsure') return null;
  const job = app.state.jobs[meal.id];
  const askable = canAsk(app.state) && (meal.input.trim() || meal.photo);
  const retry = () => row('Nochmal versuchen', () => app.estimateAgain(meal.id), { action: true, key: 'retry' });
  const byHand = () => row('Von Hand eintragen', () => addByHand(app, meal.id), { action: true, key: 'hand' });
  const texts = {
    estimating: 'Wird geschätzt …',
    retry: 'Google hat nicht geantwortet. Gleich geht es von selbst weiter.',
    offline: 'Wartet auf Netz. Es geht weiter, sobald du wieder Empfang hast.',
    quota: `Heute sind keine Schätzungen mehr frei. Ab ${resetTime()} geht es weiter.`,
    blocked: app.state.aiError?.message,
    failed: 'Schätzen hat nicht geklappt.',
    missing: 'Werte fehlen.',
  };
  const actions = {
    failed: [retry(), byHand()],
    blocked: [retry(), byHand()],
    quota: [byHand()],
    offline: [byHand()],
    retry: [byHand()],
    missing: [byHand(), askable && row('Jetzt schätzen', () => app.estimateAgain(meal.id), { action: true, key: 'ask' })],
  }[phase] ?? [];
  if (phase === 'estimating' && meal.state === 'waiting') actions.push(byHand());
  if (job?.redo && phase !== 'estimating') {
    actions.push(row('Alte Werte behalten', () => app.keepValues(meal.id), { key: 'keep' }));
  }
  return group('status', null, [
    h('p', { class: 'status', role: 'status', 'data-key': 'text' }, texts[phase]),
    ...actions,
  ]);
}

function pictures(app, meal) {
  const images = meal.photo ? picturesOf(app, meal.photo) : [];
  return images.length > 0 && h('div', { class: 'pictures', 'data-key': 'pictures' }, images.map((data, i) => h('img', {
    src: `data:image/jpeg;base64,${data}`, 'data-key': String(i), alt: images.length > 1 ? `Foto ${i + 1}` : 'Foto der Mahlzeit',
  })));
}

function totals(app, meal) {
  const sum = sums(meal.items, meal.portion);
  const unsure = meal.items.some((item) => item.unsure);
  return h('section', { class: 'card totals', 'data-key': 'totals', 'aria-label': 'Summe' },
    h('p', { class: 'total-kcal' }, h('strong', null, whole(sum.kcal)), ' kcal'),
    h('p', null, `${whole(sum.protein)} g Eiweiß`),
    unsure && h('p', { class: 'muted', 'data-key': 'unsure' }, 'Unsicher: Bei einer Zutat fehlen Werte. Tippe sie an.'),
    // After a visible change it is the reason, which the card above already says.
    meal.assumption && !meal.review && h('p', { class: 'muted', 'data-key': 'assumption' }, `Angenommen: ${meal.assumption}`),
    h('div', { class: 'portion', 'data-key': 'portion' },
      h('span', { 'aria-hidden': 'true' }, 'Portion'),
      segmented('portion', 'Portion', PORTIONS.map((p) => [p, PORTION_NAMES[p]]), meal.portion,
        (portion) => app.saveMeal(setPortion(now(app, meal.id), portion)))));
}

function ingredients(app, meal) {
  if (meal.state === 'waiting' && !meal.items.length) return null;
  return group('items', 'Zutaten', [
    ...meal.items.map((item, i) => itemRow(item, i, {
      portion: meal.portion,
      items: () => now(app, meal.id)?.items,
      stale: CHANGED,
      change: (change) => app.saveMeal(setItem(now(app, meal.id), i, change)),
      remove: () => {
        const current = now(app, meal.id);
        undoable(app, current, removeItem(current, i), `${item.name} gelöscht`);
      },
    })),
    row('Zutat hinzufügen', () => addByHand(app, meal.id), { action: true, key: 'add' }),
  ], meal.portion !== 1 && 'Die Gramm gelten für eine Portion, die Kalorien für deine.');
}

// „Als Gericht merken“, or the way to the dish it already is.
function remember(app, meal) {
  if (!meal.items.length) return null;
  const open = (id) => app.nav.open({ detail: `${app.state.detail}/${dishPart(id)}` });
  const dish = dishLike(app.allDishes(), meal);
  if (dish) return row('Zum Gericht', () => open(dish.id), { leads: true, key: 'dish' });
  return row('Als Gericht merken', () => {
    const made = dishFromMeal(now(app, meal.id));
    app.saveDish(made);
    toast('Als Gericht gemerkt', { label: 'Ansehen', run: () => open(made.id) });
  }, { action: true, key: 'remember' });
}

function when(app, meal) {
  const at = new Date(meal.at);
  const day = dayKey(at);
  const time = `${two(at.getHours())}:${two(at.getMinutes())}`;
  const move = (d, t) => {
    const next = new Date(`${d}T${t}`);
    if (d && t && !Number.isNaN(next.getTime())) app.saveMeal({ ...now(app, meal.id), at: isoLocal(next) });
  };
  const field = (label, type, value, onchange) => h('label', { class: 'field-row date-row', 'data-key': label },
    h('span', null, label),
    h('input', { type, 'aria-label': label, value, onchange }));
  return group('when', null, [
    field('Tag', 'date', day, (e) => move(e.target.value, time)),
    field('Uhrzeit', 'time', time, (e) => move(day, e.target.value)),
  ]);
}

/** @param {App} app @param {object} meal @param {string} up the name of the screen behind */
export function renderMeal(app, meal, up) {
  const askable = canAsk(app.state) && (meal.input.trim() || meal.photo) && meal.state !== 'waiting' && meal.items.length
    && !app.state.jobs[meal.id]?.redo;
  const star = h('button', {
    type: 'button', class: 'btn star', 'aria-label': 'Favorit', 'aria-pressed': String(meal.favorite),
    onclick: () => {
      const current = now(app, meal.id);
      app.saveMeal({ ...current, favorite: !current.favorite });
      toast(current.favorite ? 'Kein Favorit mehr' : 'Als Favorit gemerkt');
    },
  }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: STAR })));
  return [
    backBar(app, up, meal.name, star),
    h('h1', { class: 'sr-only', 'data-key': 'title' }, meal.name || 'Mahlzeit'),
    growing({
      'data-key': 'name',
      value: meal.name,
      'aria-label': 'Name',
      maxlength: String(MAX_NAME),
      enterkeyhint: 'done',
      oninput: (e) => {
        const name = e.target.value.replace(/\s+/g, ' ').trim();
        if (!name) return;
        const current = now(app, meal.id);
        const { review } = current;
        // A name given by hand stays, also when the check is taken back.
        app.saveMeal({
          ...current, name, named: true, byHand: true, ...(review && { review: { ...review, before: { ...review.before, name } } }),
        });
      },
      onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      },
    }),
    meal.input && meal.input !== meal.name && h('p', { class: 'muted input-line', 'data-key': 'input' }, `${meal.source === 'voice' && !meal.photo ? 'Verstanden' : 'Eingegeben'}: ${meal.input}`),
    pictures(app, meal),
    status(app, meal),
    reviewHint(app, meal),
    meal.items.length > 0 && totals(app, meal),
    ingredients(app, meal),
    when(app, meal),
    group('actions', null, [
      remember(app, meal),
      askable && row('Neu schätzen', () => estimateAgain(app, meal.id), { action: true, key: 'again' }),
      row('Löschen', () => {
        app.deleteMeal(meal.id);
        app.nav.back();
      }, { danger: true, key: 'delete' }),
    ]),
  ].filter(Boolean);
}
