// One meal: name, time, pictures, sums, ingredients, and everything that can be corrected.
import { checkState, originOf } from '../check.js';
import { dayKey, isoLocal } from '../days.js';
import { dishFromMeal, dishLike } from '../dishes.js';
import { dishPart } from '../nav.js';
import { addItem, PORTIONS, removeItem, setItem, setPortion, sums } from '../nutrition.js';
import { countText } from '../prepared.js';
import { readShared } from '../sharing.js';
import { forgetChange, noteChange } from '../tablereport.js';
import { known, MAX_INPUT } from './add.js';
import { dialog, h, openSheet, svg, toast } from './dom.js';
import { canAsk, resetTime, statusOf, stopAsking } from './estimate.js';
import { itemRow } from './items.js';
import { manualSheet } from './manual.js';
import { whole } from './number.js';
import { packHint } from './packs.js';
import { backBar, group, growing, row, segmented } from './parts.js';
import { amountStepper } from './stepper.js';
import { picturesOf } from './photos.js';
import { reviewHint } from './review.js';
import { shareMeal } from './sharing.js';
import { openViewer } from './zoom.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAME = 80;
const CHANGED = 'Die Mahlzeit hat sich inzwischen geändert.';

// Steps in eighths are stored once they pause, so that many taps are one change: one write, one „von dir angepasst“.
const PORTION_WAIT_MS = 800;
let stepped = null; // { app, id, portion, timer }

function dropSteps() {
  clearTimeout(stepped?.timer);
  stepped = null;
}

function storeSteps() {
  if (!stepped) return;
  const { app, id, portion } = stepped;
  dropSteps();
  const meal = app.state.meals.find((entry) => entry.id === id);
  if (meal && meal.portion !== portion) app.saveMeal(setPortion(meal, portion));
}

function stepTo(app, id, portion) {
  if (stepped && stepped.id !== id) storeSteps();
  dropSteps();
  stepped = { app, id, portion, timer: setTimeout(storeSteps, PORTION_WAIT_MS) };
  app.render();
}

// Anything else that is done, and leaving, stores them at once.
for (const type of ['click', 'input', 'change']) {
  document.addEventListener(type, (e) => { if (!e.target.closest?.('.portion')) storeSteps(); }, true);
}
window.addEventListener('pagehide', storeSteps);
window.addEventListener('popstate', storeSteps);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') storeSteps(); });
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

// Whether a new estimate would replace values the person adjusted.
const adjusted = (meal) => meal.byHand && !meal.nameOnly && meal.items.length > 0;
const REPLACES = 'Die neue Schätzung ersetzt die Zutaten, auch deine Änderungen.';

async function estimateAgain(app, id) {
  if (adjusted(now(app, id))) {
    const yes = await dialog({
      title: 'Neu schätzen?',
      text: REPLACES,
      ok: 'Neu schätzen',
    });
    if (!yes) return;
  }
  app.estimateAgain(id);
}

// The corrected text: taken from an earlier meal where it is known, as when entering, else asked.
function retype(app, id, text) {
  const meal = now(app, id);
  if (!meal) return;
  // Somebody else's message goes to nobody: it is taken where meals are entered.
  if (readShared(text)) {
    toast('Geteiltes Essen fügst du auf „Heute“ ein.');
    return;
  }
  // A picture says more than the text, which alone says nothing about it.
  const pictured = !!meal.photo && picturesOf(app, meal.photo).length > 0;
  const { meals, foods, profile } = app.state;
  const found = !pictured && known({ meals: meals.filter((other) => other.id !== id), foods, profile }, text);
  if (!found) {
    app.estimateAgain(id, text);
    return;
  }
  stopAsking(id);
  app.keepValues(id);
  const { exact, review, byHand, nameOnly, assumption, ...rest } = meal;
  const next = {
    ...rest, assumption: '', state: 'estimated', ...found, byHand: !!(found.byHand || meal.named),
    nameOnly: found.byHand ? found.nameOnly : meal.named,
    name: meal.named ? meal.name : found.name, input: text,
    ...(meal.source === 'voice' && { typed: true }),
  };
  if (!next.nameOnly) delete next.nameOnly;
  undoable(app, meal, next, 'Aus früheren Angaben übernommen');
}

const textSheet = (app, meal) => {
  const pictured = !!meal.photo && picturesOf(app, meal.photo).length > 0;
  const before = (app.state.jobs[meal.id]?.input ?? meal.input).trim();
  let text = before;
  openSheet('Text ändern', (sheet) => {
    const off = () => text.trim() === before || (!text.trim() && !pictured);
    const submit = h('button', {
      type: 'button', class: 'btn primary', disabled: off(),
      onclick: () => {
        sheet.close();
        retype(app, meal.id, text.trim());
      },
    }, 'Neu schätzen');
    const current = now(app, meal.id);
    return [
      h('div', { class: 'card', 'data-key': 'text' }, growing({
        value: text, 'aria-label': 'Text der Mahlzeit', maxlength: String(MAX_INPUT),
        oninput: (e) => {
          text = e.target.value;
          submit.disabled = off();
        },
      })),
      current && adjusted(current) && h('p', { class: 'muted', 'data-key': 'replaces' }, REPLACES),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen'),
        submit),
    ];
  }, { fields: true });
};

// What was typed or understood; with the AI it can be corrected there.
function inputLine(app, meal) {
  // A recording that is not heard yet has no text to correct.
  if (meal.source === 'voice' && meal.photo) return meal.input && meal.input !== meal.name ? plainInput(meal, meal.input) : null;
  const input = app.state.jobs[meal.id]?.input ?? meal.input;
  if (!canAsk(app.state)) return input && input !== meal.name ? plainInput(meal, input) : null;
  if (!input && !meal.photo) return null;
  const said = input ? `${labelOf(meal)}: ${input}` : 'Kein Text zum Foto';
  return h('div', { class: 'rows input-rows', 'data-key': 'input' },
    h('button', { type: 'button', class: 'nav-row input-row', onclick: () => textSheet(app, now(app, meal.id)) },
      h('span', { class: 'row-label' }, said),
      h('span', { class: 'input-change' }, input ? 'Ändern' : 'Ergänzen')));
}

const labelOf = (meal) => (meal.source === 'voice' && !meal.photo && !meal.typed ? 'Verstanden' : 'Eingegeben');
const plainInput = (meal, input) => h('p', { class: 'muted input-line', 'data-key': 'input' }, `${labelOf(meal)}: ${input}`);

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
  return images.length > 0 && h('div', { class: 'pictures', 'data-key': 'pictures' }, images.map((data, i) => h('button', {
    type: 'button', class: 'picture', 'data-key': String(i), 'aria-label': `Foto ${i + 1} ansehen`,
    onclick: (e) => openViewer(images, i, e.currentTarget),
  }, h('img', {
    src: `data:image/jpeg;base64,${data}`, alt: images.length > 1 ? `Foto ${i + 1}` : 'Foto der Mahlzeit',
  }))));
}

const CHECK_LINES = {
  checked: 'Nachgeprüft.',
  changed: 'Nachgeprüft, danach von dir angepasst.',
  hand: 'Von dir angepasst, wird nicht nachgeprüft.',
  running: 'Wird gerade nachgeprüft.',
  due: 'Schnelle Schätzung, wird noch nachgeprüft.',
  later: 'Schnelle Schätzung, wird später nachgeprüft.',
  quick: 'Schnelle Schätzung.',
};
const ORIGIN_LINES = {
  adjusted: 'Von dir angepasst.',
  hand: 'Von Hand eingetragen.',
  prepared: 'Vorgekocht.',
  shared: 'Von jemandem geteilt.',
  planned: 'Aus dem Wochenplan.',
  table: 'Aus der Nährwerttabelle, mit deinen Mengen.',
};
const WEIGHED = 'Aus der Nährwerttabelle, mit üblichen Gewichten.';
const OWN = 'Mit deinen eigenen Werten.';

// Where the values come from and whether they are looked at a second time. The review card and the status say it
// themselves.
function originLine(app, meal) {
  const origin = originOf(meal);
  if (!origin || meal.review || app.state.jobs[meal.id]) return null;
  const { background, counter, aiError } = app.state;
  const state = ['quick', 'checked', 'adjusted'].includes(origin)
    && checkState(meal, { now: Date.now(), possible: canAsk(app.state) && !aiError, background, counter });
  if (origin === 'table' && meal.items.every((item) => item.from === 'mine')) return OWN;
  if (origin === 'table' && meal.items.some((item) => item.unit)) return WEIGHED;
  return CHECK_LINES[state] ?? ORIGIN_LINES[origin];
}

function totals(app, meal) {
  const sum = sums(meal.items, meal.portion);
  const unsure = meal.items.some((item) => item.unsure);
  const origin = originLine(app, meal);
  return h('section', { class: 'card totals', 'data-key': 'totals', 'aria-label': 'Summe' },
    h('p', { class: 'total-kcal' }, h('strong', null, whole(sum.kcal)), ' kcal'),
    h('p', null, `${whole(sum.protein)} g Eiweiß`),
    unsure && h('p', { class: 'muted', 'data-key': 'unsure' }, 'Unsicher: Bei einer Zutat fehlen Werte. Tippe sie an.'),
    // After a visible change it is the reason, which the card above already says.
    meal.assumption && !meal.review && h('p', { class: 'muted', 'data-key': 'assumption' }, `Angenommen: ${meal.assumption}`),
    origin && h('p', { class: 'muted', 'data-key': 'origin' }, origin),
    h('div', { class: 'portion', 'data-key': 'portion' },
      h('span', { 'aria-hidden': 'true' }, 'Portion'),
      segmented('portion', 'Portion', PORTIONS.map((p) => [p, countText(p)]), meal.portion, (portion) => {
        dropSteps();
        const current = now(app, meal.id);
        if (current.portion === portion) app.render();
        else app.saveMeal(setPortion(current, portion));
      }),
      amountStepper({ value: meal.portion, change: (portion) => stepTo(app, meal.id, portion) })));
}

// What was changed is noted for „Tabelle verbessern“; what was cooked ahead or shared says nothing
// about it.
function correct(app, id, i, change) {
  const current = now(app, id);
  const next = setItem(current, i, change);
  app.saveMeal(next);
  if (['prepared', 'shared', 'planned'].includes(current.source)) return;
  const log = noteChange(app.state.corrections, id, current.items[i], next.items[i]);
  if (log !== app.state.corrections) app.put('corrections', log);
}

function ingredients(app, meal) {
  if (meal.state === 'waiting' && !meal.items.length) return null;
  return group('items', 'Zutaten', [
    ...meal.items.map((item, i) => itemRow(item, i, {
      portion: meal.portion,
      items: () => now(app, meal.id)?.items,
      stale: CHANGED,
      change: (change) => correct(app, meal.id, i, change),
      // „Nur diesmal“
      once: () => app.put('corrections', forgetChange(app.state.corrections, meal.id, item.name)),
      app,
      // What was cooked ahead says nothing about what a unit weighs.
      learns: !['prepared', 'shared', 'planned'].includes(meal.source),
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
  const today = dayKey(new Date());
  // iOS says „change“ with every turn of the wheel: whatever cannot be is passed over, and the field shows what is
  // stored once it is left.
  const move = (d, t) => {
    const next = new Date(`${d}T${t}`);
    if (!d || !t || d > today || d < '2000' || Number.isNaN(next.getTime())) return;
    app.saveMeal({ ...now(app, meal.id), at: isoLocal(next) });
  };
  const field = (label, type, value, onchange, more = {}) => h('label', { class: 'field-row date-row', 'data-key': label },
    h('span', null, label),
    h('input', { type, 'aria-label': label, value, onchange, onblur: () => setTimeout(() => app.render()), ...more }));
  return group('when', null, [
    field('Tag', 'date', day, (e) => move(e.target.value, time), { max: today }),
    field('Uhrzeit', 'time', time, (e) => move(day, e.target.value)),
  ]);
}

/** @param {App} app @param {object} meal @param {string} up the name of the screen behind */
export function renderMeal(app, stored, up) {
  // What was stepped to is shown before it is stored.
  const meal = stepped?.id === stored.id ? { ...stored, portion: stepped.portion } : stored;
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
          ...current, name, named: true, byHand: true, ...((!current.byHand || current.nameOnly) && { nameOnly: true }), ...(review && { review: { ...review, before: { ...review.before, name } } }),
        });
      },
      onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      },
    }),
    inputLine(app, meal),
    pictures(app, meal),
    status(app, meal),
    reviewHint(app, meal),
    meal.items.length > 0 && totals(app, meal),
    packHint(app, stored),
    ingredients(app, meal),
    when(app, meal),
    group('actions', null, [
      meal.items.length > 0 && row('Teilen', () => shareMeal(now(app, meal.id)), { action: true, key: 'share' }),
      remember(app, meal),
      askable && row('Neu schätzen', () => estimateAgain(app, meal.id), { action: true, key: 'again' }),
      row('Löschen', () => {
        app.deleteMeal(meal.id);
        app.nav.back();
      }, { danger: true, key: 'delete' }),
    ]),
  ].filter(Boolean);
}
