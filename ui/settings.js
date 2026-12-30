// The „Einstellungen“ tab: AI and key, daily goal, look, backup, deleting, notes and version.
import { checkKey, isKey } from '../gemini.js';
import { current, LIMITS, MODELS } from '../quota.js';
import { createBackup, restoreBackup } from './backup.js';
import { dialog, h, toast } from './dom.js';
import { allowAsking, pump } from './estimate.js';
import { parseNumber, plain } from './number.js';
import { fieldRow, group, row, segmented, switchRow } from './parts.js';
import { BUILD } from '../version.js';

/** @typedef {import('../types.js').App} App */

const KEY_PAGE = 'https://aistudio.google.com/apikey';
const LICENSE = 'https://creativecommons.org/licenses/by/4.0/deed.de';
const SOURCE = 'Auszug aus: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – '
  + 'Deutsche Nährstoffdatenbank, Karlsruhe. DOI 10.25826/Data20251217-134202-0';
const MAX_GOAL = 100_000;
// „Mein Ziel“: how large a suggested portion may be.
const DIRECTIONS = [
  ['lose', 'Abnehmen', 'Vorgeschlagene Portionen dürfen kleiner ausfallen, bis ¾.'],
  ['keep', 'Halten', 'Vorgeschlagene Portionen dürfen etwas kleiner oder größer ausfallen (¾ bis 1¼).'],
  ['gain', 'Zunehmen', 'Vorgeschlagene Portionen dürfen größer ausfallen, bis 1¼.'],
];

const outside = (href, text, attrs) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...attrs }, text);

// The key as typed, while it cannot be one; and what the last test of it brought: { key, busy, ok, text }.
let typed = null;
let test = null;

async function testKey(app) {
  const { key } = app.state.ai;
  test = { key, busy: true };
  app.render();
  let outcome;
  try {
    await checkKey(key);
    outcome = { ok: true, text: 'Der Schlüssel funktioniert.' };
  } catch (error) {
    outcome = { ok: false, text: error.message };
  }
  if (test?.key !== key || app.state.ai.key !== key) return;
  test = { key, ...outcome };
  if (outcome.ok) {
    allowAsking();
    pump();
  }
  app.render();
}

function keyRow(app) {
  const bad = typed !== null && typed.trim() !== '' && !isKey(typed.trim());
  return h('div', { class: 'key-row', 'data-key': 'key' },
    h('label', null,
      h('span', null, 'Schlüssel'),
      h('input', {
        type: 'password', 'aria-label': 'Schlüssel', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off',
        spellcheck: 'false', enterkeyhint: 'done', placeholder: 'hier einfügen', 'aria-invalid': bad && 'true',
        value: typed ?? app.state.ai.key,
        // Saved as typed; asking waits until the field is left.
        oninput: (e) => {
          typed = e.target.value;
          const key = typed.trim();
          if (key === '' || isKey(key)) app.saveAi({ ...app.state.ai, key });
          else app.render();
        },
        onchange: () => pump(),
        onblur: (e) => {
          if (typed !== null && typed.trim() && !isKey(typed.trim())) return;
          typed = null;
          e.target.value = app.state.ai.key;
        },
      })),
    bad && h('p', { class: 'field-error' }, 'Das kann kein Schlüssel sein. Kopier ihn noch einmal.'));
}

function aiGroup(app) {
  const { on, key } = app.state.ai;
  const result = test && test.key === key ? test : null;
  const used = current(app.state.counter, Date.now());
  const problem = app.state.aiError?.message;
  const rows = [
    switchRow('Schätzen mit KI', on, (value) => {
      typed = null;
      test = null;
      app.saveAi({ ...app.state.ai, on: value });
    }),
    on && keyRow(app),
    on && row(result?.busy ? 'Wird geprüft …' : 'Schlüssel prüfen', () => testKey(app),
      { action: true, disabled: !key || !!result?.busy, key: 'check' }),
    on && h('p', { class: 'test-result', role: 'status', 'data-key': 'result' },
      (result && !result.busy ? result.text : problem) ?? ''),
    on && outside(KEY_PAGE, 'Schlüssel bei Google holen', { class: 'nav-row action', 'data-key': 'page' }),
  ];
  const notes = on ? [
    'An Google gehen dein Text, deine Fotos und Sprachaufnahmen von Mahlzeiten und vom Kühlschrank, für Kochschritte die Zutaten des Gerichts und die Liste „nicht verwenden“, für neue Ideen: was da ist, Vorräte, was du magst, eine Liste „nicht verwenden“, Namen von Gerichten und wie groß eine Portion sein soll. Kein Name und kein Gewicht. Google nutzt das in der EU nicht zum Trainieren, protokolliert es aber eine begrenzte Zeit gegen Missbrauch.',
    'Später prüft ein großes Modell die Schätzungen nach: Dafür gehen Text, Zutaten und Fotos der Mahlzeiten noch einmal an Google. Neue Ideen holt die App auch von selbst, mit deinem kurzen Profil. Solche Anfragen speichert Google bis zu einem Tag.',
    'Der Schlüssel bleibt auf diesem Gerät und kommt in keine Sicherung. Fotografiere keine Personen.',
    `Heute verbraucht: ${used.flashLite} von ${LIMITS.flashLite} schnellen Anfragen.`,
    `Heute im Hintergrund: Helium ${used.helium} von ${LIMITS.helium}, Hydrogen ${used.hydrogen} von ${LIMITS.hydrogen}.`,
    ...Object.entries({ helium: 'Helium', hydrogen: 'Hydrogen' })
      .filter(([kind]) => app.state.background.gone?.includes(MODELS[kind]))
      .map(([, name]) => `Das Modell ${name} gibt es bei Google nicht mehr.`),
  ] : ['Eine KI von Google schätzt aus Text, Foto oder Sprache, was du gegessen hast. Kostenlos mit eigenem Schlüssel. Ohne sie trägst du von Hand ein.'];
  return group('ai', 'KI', rows, ...notes);
}

function goalGroup(app) {
  const { goal } = app.state.profile;
  const field = (label, unit, name) => fieldRow(label, unit, {
    inputmode: 'numeric', value: plain(goal[name]), placeholder: 'kein Ziel',
    oninput: (e) => {
      const text = e.target.value.trim();
      const value = text ? Math.round(parseNumber(text)) : null;
      if (value !== null && !(value > 0 && value <= MAX_GOAL)) return;
      app.put('profile', { ...app.state.profile, goal: { ...app.state.profile.goal, [name]: value } });
      app.render();
    },
  });
  const direction = h('div', { 'data-key': 'direction' },
    h('p', { class: 'row-title' }, 'Mein Ziel'),
    segmented('direction', 'Mein Ziel', DIRECTIONS.map(([value, text]) => [value, text]), goal.direction, (value) => {
      app.put('profile', { ...app.state.profile, goal: { ...app.state.profile.goal, direction: value } });
      app.render();
    }));
  return group('goal', 'Tagesziel', [field('Kalorien', 'kcal', 'kcal'), field('Eiweiß', 'g', 'protein'), direction],
    `${DIRECTIONS.find(([value]) => value === goal.direction)[2]}${goal.kcal ? '' : ' Wirkt erst mit einem Kalorienziel.'}`,
    'Du legst das Ziel selbst fest. Die App rechnet keins aus und bewertet nichts.');
}

// Real radios, so that the arrow keys work. theme.js applies the choice; nothing needs to be drawn again.
const choices = (kind, label, attrs, face) => h('div', { ...attrs, role: 'radiogroup', 'aria-label': label },
  window.appearance.options(kind).map(([value, name]) => h('label', null,
    h('input', {
      type: 'radio', name: kind, value, checked: window.appearance.get(kind) === value,
      onchange: () => window.appearance.set(kind, value),
    }),
    face(value, name))));

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

async function deleteAll(app) {
  const yes = await dialog({
    title: 'Alles löschen?',
    text: 'Alle Mahlzeiten, Gerichte, der Vorrat, Fotos, Aufnahmen, dein Tagesziel, das Essensprofil und der Schlüssel werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.',
    ok: 'Alles löschen',
    danger: true,
  });
  if (yes && await app.deleteAll()) {
    typed = null;
    test = null;
    toast('Alles gelöscht');
  }
}

/** @param {App} app */
export function renderSettings(app) {
  const { lastBackup } = app.state;
  return [
    h('h1', { 'data-key': 'title' }, 'Einstellungen'),
    app.state.updateWaiting && group('update', 'Update verfügbar',
      h('button', { type: 'button', class: 'nav-row action', onclick: app.installUpdate }, 'Update installieren')),
    aiGroup(app),
    goalGroup(app),
    group('dishes', null, [
      row('Essensprofil', () => app.nav.open({ detail: 'profile' }), { leads: true, key: 'profile' }),
      row('Vorräte', () => app.nav.open({ detail: 'pantry' }), { leads: true, key: 'pantry' }),
      row('Meine Gerichte', () => app.nav.open({ detail: 'dishes' }), { leads: true, key: 'dishes' }),
    ]),
    group('look', 'Darstellung', [
      h('div', null, choices('look', 'Erscheinungsbild', { class: 'segmented' }, (_, name) => h('span', null, name))),
      h('div', null, choices('color', 'Farbe', { class: 'swatches' }, (value, name) =>
        h('span', { vars: { '--swatch': `var(--${value})` } }, h('b', { class: 'sr-only' }, name)))),
    ]),
    group('backup', 'Sicherung', [
      row('Sicherung erstellen', () => createBackup(app), { leads: true }),
      row('Sicherung wiederherstellen', () => restoreBackup(app), { leads: true }),
    ], lastBackup ? `Letzte Sicherung: ${dateFormat.format(lastBackup)}` : 'Noch keine Sicherung.',
    'Die Sicherung enthält deine Einträge, Gerichte, den Vorrat, dein Ziel und das Essensprofil, keine Fotos oder Aufnahmen und nicht den Schlüssel.'),
    group('delete', null, row('Alles löschen', () => deleteAll(app), { danger: true })),
    h('div', { class: 'muted group-note', 'data-key': 'note' },
      h('p', null, 'Alle Werte sind Schätzungen und keine medizinische Beratung. Alle Daten liegen nur auf diesem Gerät.'),
      h('p', null, `Nährwerttabelle: ${SOURCE}. Lizenz: `, outside(LICENSE, 'CC BY 4.0'), '.')),
    h('p', { class: 'muted version', 'data-key': 'version' }, `Version ${BUILD}`),
  ].filter(Boolean);
}
