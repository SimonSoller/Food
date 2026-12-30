// The weight on „Heute“: always in sight, and changed in a sheet. The goal follows every change (goal.js).
import { dayKey } from '../days.js';
import { goalOf, isWeight, withWeight } from '../goal.js';
import { h, openSheet, toast } from './dom.js';
import { parseNumber, whole } from './number.js';
import { chevron } from './parts.js';

/** @typedef {import('../types.js').App} App */

const kgText = (kg) => kg.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });
const tenths = (kg) => Math.round(kg * 10) / 10;

// Both are days without a time, so that a change of the clocks counts for nothing.
function ago(day, today) {
  const days = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (days <= 0) return 'heute';
  return days === 1 ? 'gestern' : `vor ${days} Tagen`;
}

// At most one decimal; null for what is no weight.
function read(text) {
  const kg = parseNumber(text);
  return isWeight(kg) && Math.abs(kg * 10 - Math.round(kg * 10)) < 1e-6 ? tenths(kg) : null;
}

// What the toast says: the goal as it counts now, if any of it is calculated.
function outcome(profile) {
  const { kcal, protein, steps } = goalOf(profile, new Date());
  const calculated = ['kcal', 'protein'].some((name) => steps?.[name] && !(profile.goal[name] > 0));
  if (!calculated) return 'Gewicht gespeichert';
  return `Ziel jetzt ${[kcal && `${whole(kcal)} kcal`, protein && `${whole(protein)} g Eiweiß`].filter(Boolean).join(' und ')}`;
}

async function store(app, kg) {
  // Another tab may have stored something while the sheet was open.
  await app.catchUp();
  const before = app.state.profile;
  const next = withWeight(before, kg, dayKey(new Date()));
  app.put('profile', next);
  app.render();
  toast(outcome(next), {
    label: 'Rückgängig',
    run: () => {
      const now = app.state.profile;
      app.put('profile', { ...now, body: { ...now.body, weight: before.body.weight }, weights: before.weights });
      app.render();
    },
  });
}

/** Nothing changes before „Speichern“. */
function weightSheet(app) {
  const start = app.state.profile.body.weight;
  let text = start === null ? '' : kgText(start);
  let wrong = false;

  const step = (sign, by, label, sheet) => h('button', {
    type: 'button', class: 'btn step', 'data-key': label, 'aria-label': label,
    onclick: () => {
      const kg = read(text);
      if (kg === null || !isWeight(tenths(kg + by))) return;
      text = kgText(tenths(kg + by));
      wrong = false;
      sheet.redraw();
    },
  }, sign);

  function save(sheet) {
    const kg = read(text);
    if (kg === null) {
      wrong = true;
      sheet.redraw();
      return;
    }
    sheet.close();
    store(app, kg);
  }

  openSheet('Gewicht', (sheet) => [
    h('div', { class: 'weigh', 'data-key': 'field' },
      step('−', -0.1, '0,1 kg weniger', sheet),
      h('input', {
        type: 'text', inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Gewicht in kg',
        'aria-invalid': wrong && 'true', value: text,
        oninput: (e) => {
          text = e.target.value;
          wrong = false;
          sheet.redraw();
        },
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          save(sheet);
        },
      }),
      h('span', { class: 'muted', 'aria-hidden': 'true' }, 'kg'),
      step('+', 0.1, '0,1 kg mehr', sheet)),
    wrong && h('p', { class: 'field-error', role: 'alert', 'data-key': 'error' },
      '30 bis 300 kg, höchstens eine Stelle nach dem Komma.'),
    app.state.profile.goal.kcal > 0 && h('p', { class: 'muted hint', 'data-key': 'hint' },
      'Für die Kalorien gilt deine eigene Zahl.'),
    h('div', { class: 'dialog-actions', 'data-key': 'actions' },
      h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => save(sheet) }, 'Speichern')),
  ], { fields: true });
}

/** The row at the foot of the summary. @param {App} app */
export function weightRow(app) {
  const { body: { weight }, weights } = app.state.profile;
  const last = weights.at(-1);
  // A day is only named for the entry that says the same: none is invented.
  const when = weight !== null && last?.kg === weight ? ago(last.day, dayKey(new Date())) : null;
  return h('button', {
    type: 'button', class: 'weight-row', 'data-key': 'weight', 'aria-haspopup': 'dialog', onclick: () => weightSheet(app),
  },
  h('span', { class: 'row-label' }, weight === null ? 'Gewicht eintragen' : 'Gewicht'),
  weight !== null && h('span', { class: 'weight-value' },
    h('strong', null, `${kgText(weight)} kg`),
    when && h('small', { class: 'muted' }, ` ${when}`)),
  chevron());
}
