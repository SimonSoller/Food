// Sheets for ingredients: a new one by hand, with suggestions from the own foods and the food table, and changing one.
import { byName, hasValues } from '../mine.js';
import { ownValues, sums } from '../nutrition.js';
import { normalize } from '../foods.js';
import { amountText, tenth, UNITS } from '../units.js';
import { h, openSheet } from './dom.js';
import { parseNumber, plain, whole } from './number.js';
import { fieldRow } from './parts.js';

/** @typedef {import('../types.js').App} App */

const MAX_GRAMS = 5000;
const MAX_KCAL100 = 900;
const MAX_PROTEIN100 = 100;
const MAX_NAME = 80;
const SUGGESTIONS = 5;

const SOURCES = { table: 'Nährwerttabelle', ai: 'Schätzung der KI', hand: 'von dir', mine: 'Meine Lebensmittel', label: 'von der Packung', shared: 'von jemandem geteilt' };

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

// `open`: the fields of the values are asked for, although the food may be known.
// `counted`: the unit that was tapped, and the grams it filled in.
const empty = () => ({ name: '', grams: '', kcal: '', protein: '', picked: null, open: false, counted: null });

/**
 * Asks for ingredients. `done(items)` gets one, or with `several` all that were added.
 * @param {App} app
 */
export function manualSheet(app, { title, ok, several = false, done }) {
  let form = empty();
  let error = null;
  const items = [];
  const own = ownValues(app.state.meals);
  const mine = byName(app.state.profile.foods);

  // What is known of a name: the own food with values, else the own correction, else the table.
  function lookup(name) {
    const personal = mine.get(normalize(name));
    if (hasValues(personal)) return { found: personal, from: 'mine' };
    const corrected = own.get(normalize(name));
    if (corrected) return { found: corrected, from: 'hand' };
    const food = app.state.foods.find(name);
    return food ? { found: food, from: 'table' } : null;
  }

  // What one of each unit weighs: the table, and what the person knows better.
  const weightsOf = (name) => ({ ...app.state.foods.find(name)?.units, ...mine.get(normalize(name))?.units });

  function suggest(text) {
    const query = normalize(text);
    const personal = [...new Set(mine.values())].filter((food) => [food.name, ...food.aliases ?? []]
      .some((text) => ` ${normalize(text)}`.includes(` ${query}`)));
    const named = new Set(personal.map((food) => normalize(food.name)));
    return [
      // Without values of its own and unknown to the table it says nothing.
      ...personal.filter((food) => lookup(food.name)),
      ...app.state.foods.search(text, SUGGESTIONS).filter((food) => !named.has(normalize(food.name))),
    ].slice(0, SUGGESTIONS);
  }

  const fill = (name, found, from) => {
    form = {
      ...form, name, kcal: plain(found.kcal100), protein: plain(found.protein100),
      picked: { from, ...found }, open: false,
    };
  };

  // Typed values count as typed; else the own correction or the food of the table with this name.
  function ingredient() {
    const name = form.name.trim();
    const grams = parseNumber(form.grams);
    if (!name) return 'Was war es?';
    if (!validGrams(grams)) return 'Wie viel Gramm waren es?';
    const { picked, counted } = form;
    // Still the grams of the unit that was tapped.
    const amount = counted && counted.grams === form.grams ? { count: 1, unit: counted.unit } : {};
    if (picked && form.kcal === plain(picked.kcal100) && form.protein === plain(picked.protein100)) {
      return { name, grams, ...amount, ...pick(picked), from: picked.from };
    }
    if (!form.kcal.trim() && !form.protein.trim()) {
      const known = lookup(name);
      if (known) return { name, grams, ...amount, ...pick(known.found), from: known.from };
    }
    const typed = values(form);
    if (typeof typed !== 'string') return { name, grams, ...amount, ...typed, carbs100: null, fat100: null, from: 'hand' };
    form.open = true; // what is asked for must be there
    return typed;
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
    const { name, picked, open } = form;
    const suggestions = !picked && name.trim() ? suggest(name) : [];
    // The values are only asked for where nothing is known of the food, and what was typed stays in sight.
    const unknown = !!name.trim() && !suggestions.length && !lookup(name.trim());
    const weights = name.trim() ? weightsOf(name.trim()) : {};
    const units = UNITS.filter((unit) => weights[unit] > 0);
    const fields = open || (!picked && (unknown || !!form.kcal || !!form.protein));
    return [
      items.length > 0 && h('ul', { class: 'rows added', 'data-key': 'added' }, items.map((item, i) => h('li', { 'data-key': String(i) },
        h('span', { class: 'row-label' }, item.name,
          h('small', { class: 'muted' }, [amountText(item), `${plain(item.grams)} g`, `${whole(sums([item]).kcal)} kcal`]
            .filter(Boolean).join(' · '))),
        h('button', {
          type: 'button', class: 'btn quiet danger-quiet', 'aria-label': `${item.name} entfernen`,
          onclick: () => { items.splice(i, 1); sheet.redraw(); },
        }, 'Entfernen')))),
      h('label', { class: 'name-field', 'data-key': 'name' },
        h('input', {
          type: 'text', 'aria-label': 'Lebensmittel', placeholder: 'Lebensmittel', autocomplete: 'off',
          maxlength: String(MAX_NAME), value: name,
          oninput: (e) => {
            // Values taken over from a suggestion belong to the old name.
            form = { ...form, name: e.target.value, ...(form.picked && { kcal: '', protein: '', picked: null, open: false }) };
            error = null;
            sheet.redraw();
          },
        })),
      suggestions.length > 0 && h('div', { class: 'rows suggestions', 'data-key': 'suggestions', 'aria-label': 'Vorschläge aus der Tabelle' },
        suggestions.map((food) => {
          const known = lookup(food.name) ?? { found: food, from: 'table' };
          return h('button', {
            type: 'button', class: 'nav-row', 'data-key': food.name,
            onclick: () => {
              fill(food.name, pick(known.found), known.from);
              sheet.redraw();
              document.querySelector('dialog[open] input[aria-label="Menge"]')?.focus();
            },
          }, h('span', { class: 'row-label' }, food.name),
          h('small', { class: 'muted' }, `${whole(known.found.kcal100)} kcal`));
        })),
      picked && !open && h('div', { class: 'chosen', 'data-key': 'chosen' },
        h('p', { class: 'muted' }, `${whole(picked.kcal100)} kcal · ${plain(picked.protein100) || '?'} g Eiweiß je 100 g, ${
          SOURCES[picked.from]}`),
        h('button', {
          type: 'button', class: 'btn quiet',
          onclick: () => { form.open = true; sheet.redraw(); },
        }, 'Werte ändern')),
      h('div', { class: 'rows', 'data-key': 'amounts' },
        decimal('Menge', 'g', form.grams, (e) => { form.grams = e.target.value; }),
        fields && decimal('kcal je 100 g', 'kcal', form.kcal, (e) => { form.kcal = e.target.value; }),
        fields && decimal('Eiweiß je 100 g', 'g', form.protein, (e) => { form.protein = e.target.value; })),
      units.length > 0 && h('div', { class: 'chips units', 'data-key': 'units', role: 'group', 'aria-label': 'Übliche Mengen' },
        units.map((unit) => h('button', {
          type: 'button', class: 'btn chip', 'data-key': unit,
          onclick: () => {
            form.grams = plain(weights[unit]);
            form.counted = { unit, grams: form.grams };
            error = null;
            sheet.redraw();
          },
        }, `1 ${unit} ${plain(weights[unit])} g`))),
      fields && !picked && h('p', { class: 'muted hint', 'data-key': 'hint' }, 'Die Werte je 100 g stehen auf der Packung.'),
      error && problem(error),
      several && button('Weitere Zutat', () => add(sheet), 'quiet add'),
      actions(button('Abbrechen', sheet.close, 'cancel'), button(ok, () => confirm(sheet), 'primary')),
    ];
    // Suggestions and fields come and go while typing: the buttons must not travel with them.
  }, { fields: true, steady: true });
}

const pick = ({ kcal100, protein100, carbs100, fat100 }) => ({
  kcal100, protein100, carbs100: carbs100 ?? null, fat100: fat100 ?? null,
});

/**
 * Changes one ingredient. `change(fields)` gets only what differs; `remove()` takes it out. `keep(food)` remembers it
 * as an own food, and `apply(fields)` is then the change, which teaches nothing by itself.
 * @param {object} item
 */
export function itemSheet(item, { change, remove, apply, keep }) {
  const before = { grams: plain(item.grams), kcal: plain(item.kcal100), protein: plain(item.protein100) };
  const form = { ...before };
  let error = null;

  // What differs, or null with `error` set.
  function changes() {
    const found = {};
    const grams = parseNumber(form.grams);
    if (!validGrams(grams)) error = 'Wie viel Gramm waren es?';
    else if (form.grams !== before.grams) found.grams = grams;
    if (!error && (form.kcal !== before.kcal || form.protein !== before.protein)) {
      const typed = values(form);
      if (typeof typed === 'string') error = typed;
      else Object.assign(found, typed);
    }
    return error ? null : found;
  }

  function confirm(sheet) {
    const found = changes();
    if (!found) {
      sheet.redraw();
      return;
    }
    sheet.close();
    if (Object.keys(found).length) change(found);
  }

  function remember(sheet) {
    const found = changes();
    const typed = found && values(form);
    if (typeof typed === 'string') error = typed;
    if (error) {
      sheet.redraw();
      return;
    }
    sheet.close();
    if (Object.keys(found).length) apply(found);
    const { name, count, unit, carbs100, fat100 } = item;
    const each = unit && tenth(parseNumber(form.grams) / count);
    keep({ name, ...typed, carbs100, fat100, ...(each > 0 && { units: { [unit]: each } }) });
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
    button('Als eigenes Lebensmittel merken', () => remember(sheet), 'quiet add'),
    button('Zutat löschen', () => { sheet.close(); remove(); }, 'quiet danger-quiet'),
    actions(button('Abbrechen', sheet.close, 'cancel'), button('Übernehmen', () => confirm(sheet), 'primary')),
  ], { fields: true });
}
