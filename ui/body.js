// „Meine Angaben“: what the daily goal is calculated from (goal.js). It stays on this device and in the backup.
import { dayKey } from '../days.js';
import { BODY_CHOICES, BODY_LIMITS, BODY_NAMES, goalOf, UNDER_HINT, withWeight } from '../goal.js';
import { h } from './dom.js';
import { fitGroup } from './goalfit.js';
import { parseNumber, plain, whole } from './number.js';
import { backBar, choiceGroup, fieldRow, group } from './parts.js';

/** @typedef {import('../types.js').App} App */

// What was typed in the number fields, and which of them was left since.
const typed = new Map();
const left = new Set();

function save(app, name, value) {
  app.put('profile', { ...app.state.profile, body: { ...app.state.profile.body, [name]: value } });
  app.render();
}

const choices = (app, name, title, note) => choiceGroup({
  key: name, name: `body-${name}`, title, note, options: BODY_CHOICES[name], current: app.state.profile.body[name],
  change: (value) => save(app, name, value),
});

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
        // Into the history only once the field is left: a half typed number is no entry.
        const kg = app.state.profile.body.weight;
        if (name === 'weight' && kg !== null) app.put('profile', withWeight(app.state.profile, kg, dayKey(new Date())));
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
    fitGroup(app),
    h('div', { class: 'group-note muted', 'data-key': 'outcome' },
      h('p', { role: 'status' }, outcome(app)),
      !underAge && h('p', null, UNDER_HINT),
      h('p', null, 'Deine Angaben bleiben auf diesem Gerät und in deiner Sicherung, außer du teilst sie selbst. '
        + 'An Google geht davon nur, wie groß eine Portion sein soll.')),
  ].filter(Boolean);
}
