// Sheets for ingredients: a new one by hand, with suggestions from the food table, and changing one.
import { ownValues, sums } from '../nutrition.js';
import { normalize } from '../foods.js';
import { h, openSheet } from './dom.js';
import { parseNumber, plain, whole } from './number.js';
import { fieldRow } from './parts.js';

/** @typedef {import('../types.js').App} App */

const MAX_GRAMS = 5000;
const MAX_KCAL100 = 900;
const MAX_PROTEIN100 = 100;
const MAX_NAME = 80;
const SUGGESTIONS = 5;

const SOURCES = { table: 'Nährwerttabelle', ai: 'Schätzung der KI', hand: 'von dir' };

export const validGrams = (grams) => grams > 0 && grams <= MAX_GRAMS;
const decimal = (label, unit, value, oninput) => fieldRow(label, unit, { inputmode: 'decimal', value, oninput });

/** The values per 100 g of the two fields, or a text that says what is wrong. */
function values(form) {
  const kcal100 = parseNumber(form.kcal);
  const protein100 = form.protein.trim() ? parseNumber(form.protein) : null;
  if (!(kcal100 >= 0 && kcal100 <= MAX_KCAL100)) return `Trag die kcal je 100 g ein (0 bis ${MAX_KCAL100}).`;
  if (protein100 !== null && !(protein100 >= 0 && protein100 <= MAX_PROTEIN100)) return 'Eiweiß je 100 g geht von 0 bis 100 g.';
  return { kcal100, protein100 };
}

const actions = (...buttons) => h('div', { class: 'dialog-actions', 'data-key': 'actions' }, buttons);
const button = (label, onclick, kind = '') => h('button', { type: 'button', class: `btn ${kind}`, 'data-key': label, onclick }, label);
const problem = (text) => h('p', { class: 'field-error', role: 'alert', 'data-key': 'error' }, text);

const empty = () => ({ name: '', grams: '', kcal: '', protein: '', picked: null });

/**
 * Asks for ingredients. `done(items)` gets one, or with `several` all that were added.
 * @param {App} app
 */
export function manualSheet(app, { title, ok, several = false, done }) {
  let form = empty();
  let error = null;
  const items = [];
  const own = ownValues(app.state.meals);

  const fill = (name, found, from) => {
    form = {
      ...form, name, kcal: plain(found.kcal100), protein: plain(found.protein100),
      picked: { from, ...found },
    };
  };

  // Typed values count as typed; else the own correction or the food of the table with this name.
  function ingredient() {
    const name = form.name.trim();
    const grams = parseNumber(form.grams);
    if (!name) return 'Was war es?';
    if (!validGrams(grams)) return 'Wie viel Gramm waren es?';
    const { picked } = form;
    if (picked && form.kcal === plain(picked.kcal100) && form.protein === plain(picked.protein100)) {
      return { name, grams, ...pick(picked), from: picked.from };
    }
    if (!form.kcal.trim() && !form.protein.trim()) {
      const corrected = own.get(normalize(name));
      if (corrected) return { name, grams, ...corrected, from: 'hand' };
      const food = app.state.foods.find(name);
      if (food) return { name, grams, ...pick(food), from: 'table' };
    }
    const typed = values(form);
    return typeof typed === 'string' ? typed : { name, grams, ...typed, carbs100: null, fat100: null, from: 'hand' };
  }

  function add(sheet) {
    const next = ingredient();
    if (typeof next === 'string') {
      error = next;
    } else {
      items.push(next);
      form = empty();
      error = null;
    }
    sheet.redraw();
    if (typeof next !== 'string') document.querySelector('dialog[open] input')?.focus();
  }

  function confirm(sheet) {
    const untouched = items.length && !form.name.trim() && !form.grams.trim();
    if (!untouched) {
      const next = ingredient();
      if (typeof next === 'string') {
        error = next;
        sheet.redraw();
        return;
      }
      items.push(next);
    }
    sheet.close();
    done(items);
  }

  openSheet(title, (sheet) => {
    const { name, picked } = form;
    const suggestions = !picked && name.trim() ? app.state.foods.search(name, SUGGESTIONS) : [];
    return [
      items.length > 0 && h('ul', { class: 'rows added', 'data-key': 'added' }, items.map((item, i) => h('li', { 'data-key': String(i) },
        h('span', { class: 'row-label' }, item.name,
          h('small', { class: 'muted' }, `${plain(item.grams)} g · ${whole(sums([item]).kcal)} kcal`)),
        h('button', {
          type: 'button', class: 'btn quiet', 'aria-label': `${item.name} entfernen`,
          onclick: () => { items.splice(i, 1); sheet.redraw(); },
        }, 'Entfernen')))),
      h('label', { class: 'name-field', 'data-key': 'name' },
        h('input', {
          type: 'text', 'aria-label': 'Lebensmittel', placeholder: 'Lebensmittel', autocomplete: 'off',
          maxlength: String(MAX_NAME), value: name,
          oninput: (e) => {
            // Values taken over from a suggestion belong to the old name.
            form = { ...form, name: e.target.value, ...(form.picked && { kcal: '', protein: '', picked: null }) };
            error = null;
            sheet.redraw();
          },
        })),
      suggestions.length > 0 && h('div', { class: 'rows suggestions', 'data-key': 'suggestions', 'aria-label': 'Vorschläge aus der Tabelle' },
        suggestions.map((food) => h('button', {
          type: 'button', class: 'nav-row', 'data-key': food.name,
          onclick: () => {
            const corrected = own.get(normalize(food.name));
            fill(food.name, corrected ?? pick(food), corrected ? 'hand' : 'table');
            sheet.redraw();
            document.querySelector('dialog[open] input[aria-label="Menge"]')?.focus();
          },
        }, h('span', { class: 'row-label' }, food.name), h('small', { class: 'muted' }, `${whole(food.kcal100)} kcal`)))),
      h('div', { class: 'rows', 'data-key': 'amounts' },
        decimal('Menge', 'g', form.grams, (e) => { form.grams = e.target.value; }),
        decimal('kcal je 100 g', 'kcal', form.kcal, (e) => { form.kcal = e.target.value; }),
        decimal('Eiweiß je 100 g', 'g', form.protein, (e) => { form.protein = e.target.value; })),
      h('p', { class: 'muted hint', 'data-key': 'hint' }, picked
        ? `Werte: ${SOURCES[picked.from]}.`
        : 'Die Werte je 100 g stehen auf der Packung. Bei Lebensmitteln aus der Liste kannst du sie weglassen.'),
      error && problem(error),
      several && button('Weitere Zutat', () => add(sheet), 'quiet add'),
      actions(button('Abbrechen', sheet.close, 'cancel'), button(ok, () => confirm(sheet), 'primary')),
    ];
  }, { fields: true });
}

const pick = ({ kcal100, protein100, carbs100, fat100 }) => ({
  kcal100, protein100, carbs100: carbs100 ?? null, fat100: fat100 ?? null,
});

/**
 * Changes one ingredient. `change(fields)` gets only what differs; `remove()` takes it out.
 * @param {object} item
 */
export function itemSheet(item, { change, remove }) {
  const before = { grams: plain(item.grams), kcal: plain(item.kcal100), protein: plain(item.protein100) };
  const form = { ...before };
  let error = null;

  function confirm(sheet) {
    const changes = {};
    const grams = parseNumber(form.grams);
    if (!validGrams(grams)) error = 'Wie viel Gramm waren es?';
    else if (form.grams !== before.grams) changes.grams = grams;
    if (!error && (form.kcal !== before.kcal || form.protein !== before.protein)) {
      const typed = values(form);
      if (typeof typed === 'string') error = typed;
      else Object.assign(changes, typed);
    }
    if (error) {
      sheet.redraw();
      return;
    }
    sheet.close();
    if (Object.keys(changes).length) change(changes);
  }

  const set = (name) => (e) => { form[name] = e.target.value; error = null; };
  openSheet(item.name, (sheet) => [
    h('div', { class: 'rows', 'data-key': 'fields' },
      decimal('Menge', 'g', form.grams, set('grams')),
      decimal('kcal je 100 g', 'kcal', form.kcal, set('kcal')),
      decimal('Eiweiß je 100 g', 'g', form.protein, set('protein'))),
    h('p', { class: 'muted hint', 'data-key': 'hint' }, item.unsure
      ? 'Für diese Zutat fehlen verlässliche Werte. Trag sie ein, wenn du sie kennst.'
      : `Werte: ${SOURCES[item.from]}.`),
    error && problem(error),
    button('Zutat löschen', () => { sheet.close(); remove(); }, 'quiet danger-quiet'),
    actions(button('Abbrechen', sheet.close, 'cancel'), button('Übernehmen', () => confirm(sheet), 'primary')),
  ], { fields: true });
}
