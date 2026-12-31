// The form of one own food, also filled from a photo of its table of values. „Meine Lebensmittel“ and the card on
// „Heute“ open it.
import { newId } from '../days.js';
import { normalize } from '../foods.js';
import { MAX_ALIASES, putFood, removeFood } from '../mine.js';
import { MAX_GRAMS, UNITS } from '../units.js';
import { h, openSheet, toast } from './dom.js';
import { askLabel, canAsk, dropLabel, jobStatus, resetTime, retryJob } from './estimate.js';
import { parseNumber, plain } from './number.js';
import { fieldRow } from './parts.js';
import { LABEL_EDGE, pick, shrink } from './photos.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAME = 80;
const VALUES = [
  ['kcal100', 'kcal je 100 g', 'kcal', 900], ['protein100', 'Eiweiß je 100 g', 'g', 100],
  ['carbs100', 'Kohlenhydrate je 100 g', 'g', 100], ['fat100', 'Fett je 100 g', 'g', 100],
];
const NO_AI = 'Das geht mit KI. Einschalten kannst du sie unter „Mehr“.';

// The form that is open, drawn again with every render of the page: what became of its picture may have changed.
let open = null;

/** Draws the form that is open again, with every render of the screen behind it. */
export const redrawFoodForm = () => open?.redraw();

// The list is changed on top of what another tab may have stored meanwhile.
async function change(app, how) {
  await app.catchUp();
  await app.put('profile', { ...app.state.profile, foods: how(app.state.profile.foods) });
  app.render();
}

const formOf = (food, name) => ({
  name: food?.name ?? name,
  aliases: (food?.aliases ?? []).join(', '),
  ...Object.fromEntries(VALUES.map(([key]) => [key, plain(food?.[key])])),
  weights: UNITS.filter((unit) => food?.units?.[unit]).map((unit) => ({ unit, grams: plain(food.units[unit]) })),
});

// The names and other names of all other foods.
const takenBy = (foods, id) => new Set(foods.filter((food) => food.id !== id)
  .flatMap((food) => [food.name, ...food.aliases ?? []]).map(normalize));

// „a, b“, each once and none the name itself. A comma between digits is a decimal one.
function aliasesOf(text, name) {
  const found = new Map();
  for (const part of text.replace(/(\d),(?=\d)/g, '$1\u0001').split(',')) {
    const alias = part.replaceAll('\u0001', ',').trim();
    const key = normalize(alias);
    if (key && key !== normalize(name) && !found.has(key)) found.set(key, alias);
  }
  return [...found.values()];
}

// The name an ingredient had before its pack was photographed finds the food from now on.
function alsoCalled(food, original, foods) {
  const key = normalize(original ?? '');
  const names = [food.name, ...food.aliases ?? []].map(normalize);
  if (!key || names.includes(key) || takenBy(foods, food.id).has(key)) return food;
  return { ...food, aliases: [original, ...food.aliases ?? []].slice(0, MAX_ALIASES) };
}

/** The food of the form, or a text that says what is wrong. */
function read(form, id, foods) {
  const name = form.name.trim();
  if (!name || !normalize(name)) return 'Wie heißt das Lebensmittel?';
  const taken = takenBy(foods, id);
  if (taken.has(normalize(name))) return 'Ein Lebensmittel mit diesem Namen gibt es schon.';
  const aliases = aliasesOf(form.aliases, name);
  if (aliases.length > MAX_ALIASES) return `Höchstens ${MAX_ALIASES} Zweitnamen.`;
  const double = aliases.find((alias) => taken.has(normalize(alias)));
  if (double) return `„${double}“ heißt schon ein anderes Lebensmittel.`;
  const food = { id, name, ...(aliases.length && { aliases }) };
  for (const [key, label, , max] of VALUES) {
    if (!form[key].trim()) continue;
    const value = parseNumber(form[key]);
    if (!(value >= 0 && value <= max)) return `${label} geht von 0 bis ${max}.`;
    food[key] = value;
  }
  if (food.kcal100 === undefined && VALUES.some(([key]) => key in food)) return 'Trag auch die kcal je 100 g ein.';
  const units = {};
  for (const { unit, grams } of form.weights) {
    const value = parseNumber(grams);
    if (!(value > 0 && value <= MAX_GRAMS)) return `Wie viel Gramm hat 1 ${unit}?`;
    units[unit] = value;
  }
  if (form.weights.length) food.units = units;
  return food.kcal100 === undefined && !food.units ? 'Trag die kcal je 100 g oder ein Gewicht ein.' : food;
}

function remove(app, food) {
  change(app, (foods) => removeFood(foods, food.id));
  toast(`${food.name} gelöscht`, {
    label: 'Rückgängig',
    run: () => change(app, (foods) => (foods.some((other) => normalize(other.name) === normalize(food.name))
      ? foods : putFood(foods, food))),
  });
}

/**
 * @param {App} app
 * @param {object | null} food null for a new one
 * @param {{ name?: string, picture?: boolean }} [options] `name`: what an ingredient is called so far, filled in;
 *   `picture`: the camera opens at once, so call it directly inside the tap
 */
export function foodSheet(app, food, { name = '', picture = false } = {}) {
  const form = formOf(food, name);
  let error = null;
  let shrinking = false;
  let closed = false;

  function save(sheet) {
    const next = read(form, food?.id ?? newId('f'), app.state.profile.foods);
    if (typeof next === 'string') {
      error = next;
      sheet.redraw();
      return;
    }
    sheet.close();
    change(app, (foods) => putFood(foods, alsoCalled(next, name, foods)));
  }

  // What was read only fills the form: the person saves.
  function fill(found) {
    if (!form.name.trim()) form.name = found.name;
    for (const [key] of VALUES) if (found[key] !== null) form[key] = plain(found[key]);
    for (const [unit, grams] of [['Portion', found.portionGrams], ['Packung', found.packGrams]]) {
      if (grams) form.weights = [...form.weights.filter((weight) => weight.unit !== unit), { unit, grams: plain(grams) }];
    }
    if (VALUES.every(([key]) => found[key] === null)) error = 'Darauf habe ich keine Nährwerte erkannt.';
    open?.redraw();
  }

  async function take([file]) {
    shrinking = true;
    open?.redraw();
    const image = await shrink(file, { send: LABEL_EDGE, store: LABEL_EDGE }).catch(() => null);
    shrinking = false;
    if (closed) return;
    if (!image) error = 'Das Bild konnte nicht gelesen werden.';
    else askLabel([image], fill);
    open?.redraw();
  }

  function photo(sheet) {
    if (!canAsk(app.state)) {
      toast(NO_AI);
      return;
    }
    error = null;
    dropLabel(app);
    // Inside the tap, or iOS ignores it.
    pick({ id: 'label-input', accept: 'image/*' }, take);
    sheet.redraw();
  }

  function reading() {
    const phase = shrinking ? 'estimating' : jobStatus(app, 'label');
    if (!phase || phase === 'missing') return null;
    const texts = {
      estimating: 'Wird gelesen …',
      retry: 'Google hat nicht geantwortet. Gleich geht es von selbst weiter.',
      offline: 'Wartet auf Netz.',
      quota: `Heute sind keine Anfragen mehr frei. Ab ${resetTime()} geht es wieder.`,
      blocked: app.state.aiError?.message,
      failed: 'Lesen hat nicht geklappt.',
    };
    return h('div', { class: 'label-status', 'data-key': 'status' },
      h('p', { class: 'muted', role: 'status' }, texts[phase]),
      (phase === 'failed' || phase === 'blocked') && h('button', {
        type: 'button', class: 'btn', onclick: () => retryJob('label'),
      }, 'Nochmal versuchen'));
  }

  const set = (key) => (e) => { form[key] = e.target.value; error = null; };
  open = openSheet(food ? food.name : 'Neues Lebensmittel', (sheet) => {
    const free = UNITS.filter((unit) => !form.weights.some((weight) => weight.unit === unit));
    return [
      !food && h('button', {
        type: 'button', class: 'btn quiet add', 'data-key': 'photo', onclick: () => photo(sheet),
      }, 'Nährwerttabelle fotografieren'),
      !food && reading(),
      h('label', { class: 'name-field', 'data-key': 'name' },
        h('input', {
          type: 'text', 'aria-label': 'Name', placeholder: 'Name', autocomplete: 'off', maxlength: String(MAX_NAME),
          value: form.name, oninput: set('name'),
        })),
      h('h3', { class: 'group-title', 'data-key': 'aliases-title' }, 'Auch genannt'),
      h('label', { class: 'name-field', 'data-key': 'aliases' },
        h('input', {
          type: 'text', 'aria-label': 'Auch genannt', placeholder: 'mit Komma', autocomplete: 'off',
          value: form.aliases, oninput: set('aliases'),
        })),
      h('div', { class: 'rows', 'data-key': 'values' }, VALUES.map(([key, label, unit]) => fieldRow(label, unit, {
        inputmode: 'decimal', value: form[key], oninput: set(key),
      }))),
      h('h3', { class: 'group-title', 'data-key': 'weights-title' }, 'Gewichte'),
      h('div', { class: 'rows', 'data-key': 'weights' },
        form.weights.map((weight) => h('div', { class: 'weight-line', 'data-key': weight.unit },
          fieldRow(`1 ${weight.unit}`, 'g', {
            inputmode: 'decimal', value: weight.grams,
            oninput: (e) => { weight.grams = e.target.value; error = null; },
          }),
          h('button', {
            type: 'button', class: 'btn remove', 'aria-label': `1 ${weight.unit} entfernen`,
            onclick: () => {
              form.weights = form.weights.filter((other) => other !== weight);
              sheet.redraw();
            },
          }, '✕'))),
        free.length > 0 && h('label', { class: 'field-row', 'data-key': 'more' },
          h('select', {
            'aria-label': 'Gewicht hinzufügen', value: '',
            onchange: (e) => {
              const unit = e.target.value;
              if (!unit) return;
              e.target.value = '';
              form.weights = [...form.weights, { unit, grams: '' }];
              sheet.redraw();
              document.querySelector(`dialog[open] input[aria-label="1 ${unit}"]`)?.focus();
            },
          }, h('option', { value: '' }, 'Gewicht hinzufügen …'),
          free.map((unit) => h('option', { value: unit, 'data-key': unit }, `1 ${unit}`))))),
      error && h('p', { class: 'field-error', role: 'alert', 'data-key': 'error' }, error),
      food && h('button', {
        type: 'button', class: 'btn quiet danger-quiet', 'data-key': 'delete',
        onclick: () => { sheet.close(); remove(app, food); },
      }, 'Löschen'),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen'),
        h('button', { type: 'button', class: 'btn primary', onclick: () => save(sheet) }, 'Speichern')),
    ];
  }, {
    fields: true,
    closed: () => {
      closed = true;
      open = null;
      if (!food) dropLabel(app);
    },
  });
  if (picture) photo(open);
}
