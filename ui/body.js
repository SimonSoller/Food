// „Meine Angaben“: what the daily goal is calculated from (goal.js). It stays on this device and in the backup.
import { BODY_LIMITS, BODY_NAMES, goalOf, UNDER_HINT } from '../goal.js';
import { h } from './dom.js';
import { parseNumber, plain, whole } from './number.js';
import { backBar, fieldRow, group } from './parts.js';

/** @typedef {import('../types.js').App} App */

const CHOICES = {
  sex: [['f', 'Frau'], ['m', 'Mann'], ['x', 'Keine Angabe']],
  work: [['sit', 'Fast nur sitzen'], ['mixed', 'Sitzen, etwas gehen und stehen'], ['stand', 'Viel gehen und stehen'],
    ['heavy', 'Körperlich schwer']],
  sport: [['none', 'Keinen'], ['one', '1 Mal'], ['two', '2 Mal'], ['more', '3 Mal oder öfter']],
};

// What was typed in the number fields, and which of them was left since.
const typed = new Map();
const left = new Set();

function save(app, name, value) {
  app.put('profile', { ...app.state.profile, body: { ...app.state.profile.body, [name]: value } });
  app.render();
}

function choices(app, name, title, note) {
  const current = app.state.profile.body[name];
  return h('section', { class: 'group', 'data-key': name },
    h('h2', { class: 'group-title' }, title),
    h('div', { class: 'rows', role: 'radiogroup', 'aria-label': title }, CHOICES[name].map(([value, text]) =>
      h('label', { class: 'nav-row choice-row', 'data-key': value },
        h('input', { type: 'radio', name: `body-${name}`, checked: current === value, onchange: () => save(app, name, value) }),
        h('span', { class: 'row-label' }, text),
        h('span', { class: 'tick', 'aria-hidden': 'true' }, '✓')))),
    note && h('div', { class: 'group-note muted' }, h('p', null, note)));
}

// Saved as typed; what is no plausible value counts as not said.
function number(app, name, unit, { decimal = false, max = BODY_LIMITS[name][1] } = {}) {
  const [min] = BODY_LIMITS[name];
  const read = (text) => {
    const value = decimal ? Math.round(parseNumber(text) * 10) / 10 : parseNumber(text);
    return Number.isInteger(decimal ? value * 10 : value) && value >= min && value <= max ? value : null;
  };
  const stored = app.state.profile.body[name];
  const draft = typed.get(name);
  // Only while it still says what is stored: a restored backup or another tab wins.
  const text = draft !== undefined && read(draft) === stored ? draft : plain(stored);
  const wrong = left.has(name) && text.trim() !== '' && read(text) === null;
  return [
    fieldRow(BODY_NAMES[name], unit, {
      inputmode: decimal ? 'decimal' : 'numeric', enterkeyhint: 'done', value: text, 'aria-invalid': wrong && 'true',
      oninput: (e) => {
        typed.set(name, e.target.value);
        left.delete(name);
        save(app, name, read(e.target.value));
      },
      onchange: () => {
        left.add(name);
        app.render();
      },
    }),
    wrong && h('div', { 'data-key': `${name}-error` },
      h('p', { class: 'field-error' }, `${BODY_NAMES[name]}: ${min} bis ${max}.`)),
  ];
}

function outcome(app) {
  const { steps } = goalOf(app.state.profile, new Date());
  if (!steps) return '„Automatisch berechnen“ ist aus.';
  if (steps.underAge) return UNDER_HINT;
  if (steps.missing.length) return `Noch fehlt: ${steps.missing.map((name) => BODY_NAMES[name]).join(', ')}.`;
  return `Berechnet: ${whole(steps.kcal)} kcal und ${whole(steps.protein)} g Eiweiß am Tag.`;
}

/** @param {App} app @param {string} up */
export function renderBody(app, up) {
  const year = new Date().getFullYear();
  const underAge = goalOf(app.state.profile, new Date()).steps?.underAge;
  return [
    backBar(app, up, 'Meine Angaben'),
    h('h1', { 'data-key': 'title' }, 'Meine Angaben'),
    choices(app, 'sex', 'Geschlecht'),
    group('numbers', 'Körper', [
      number(app, 'born', ' ', { max: year }), // the blank unit keeps the fields in line
      number(app, 'height', 'cm'),
      number(app, 'weight', 'kg', { decimal: true }),
    ]),
    choices(app, 'work', 'Alltag'),
    choices(app, 'sport', 'Sport pro Woche', 'Gezählt wird Sport von 30 bis 60 Minuten.'),
    h('div', { class: 'group-note muted', 'data-key': 'outcome' },
      h('p', { role: 'status' }, outcome(app)),
      !underAge && h('p', null, UNDER_HINT),
      h('p', null, 'Deine Angaben bleiben auf diesem Gerät und in deiner Sicherung. An Google geht davon nur, '
        + 'wie groß eine Portion sein soll.')),
  ];
}
