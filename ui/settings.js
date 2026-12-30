// The „Mehr“ tab: the settings: AI and key, daily goal, look, backup, deleting, notes and version.
import { photosRow } from './album.js';
import { checkKey, isKey } from '../gemini.js';
import { BODY_NAMES, goalOf, SEX, UNDER_HINT } from '../goal.js';
import { current, LIMITS, MODELS } from '../quota.js';
import { createBackup, restoreBackup, shareForAi } from './backup.js';
import { updateOffer } from './update.js';
import { dialog, h, toast } from './dom.js';
import { highlight } from './motion.js';
import { tableSheet } from './tablesheet.js';
import { fitRows, signedKcal } from './goalfit.js';
import { allowAsking, proven, pump } from './estimate.js';
import { parseNumber, plain, whole } from './number.js';
import { chevron, fieldRow, group, row, segmented, switchRow, foldRow } from './parts.js';
import { BUILD } from '../version.js';

/** @typedef {import('../types.js').App} App */

const KEY_PAGE = 'https://aistudio.google.com/apikey';
const LICENSE = 'https://creativecommons.org/licenses/by/4.0/deed.de';
const SOURCE = 'Auszug aus: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – '
  + 'Deutsche Nährstoffdatenbank, Karlsruhe. DOI 10.25826/Data20251217-134202-0';
const MAX_GOAL = 100_000;
// „Mein Ziel“: how large a suggested portion may be.
const DIRECTIONS = [
  ['lose', 'Abnehmen', 'Die Portion für heute darf kleiner ausfallen, bis ¾.'],
  ['keep', 'Halten', 'Die Portion für heute darf etwas kleiner oder größer ausfallen (¾ bis 1¼).'],
  ['gain', 'Zunehmen', 'Die Portion für heute darf größer ausfallen, bis 1¼.'],
];

const outside = (href, text, attrs) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...attrs }, text);

// The key as typed, while it cannot be one; and what the last test of it brought: { key, busy, ok, text }.
let typed = null;
let test = null;
// The part of a key that works, opened by hand; folded again at each start.
let unfoldedKey = false;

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
    if (['key', 'region'].includes(error.kind) && app.state.ai.key === key) app.saveAi({ ...app.state.ai, tested: false });
  }
  if (test?.key !== key || app.state.ai.key !== key) return;
  test = { key, ...outcome };
  if (!outcome.ok) {
    app.render();
    return;
  }
  unfoldedKey = false;
  // Said on the folded row for a moment.
  const outcomeShown = test;
  test.fresh = true;
  setTimeout(() => { outcomeShown.fresh = false; app.render(); }, 6000);
  allowAsking();
  proven(key);
  app.render();
  const fold = document.querySelector('.fold');
  if (fold) highlight(fold);
  // The button that was tapped is folded away: the focus goes to the row that brings it back.
  const at = document.activeElement;
  if (!at || at === document.body || !at.isConnected || at.disabled) {
    document.querySelector('.fold')?.focus({ preventScroll: true });
  }
  pump();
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

// „Schlüssel und Hinweise“: the row that folds a key that works away, and back.
const keyFold = (app, open, tested, fresh) => foldRow({
  open, label: 'Schlüssel und Hinweise', small: tested && (fresh ? '✓ Gerade geprüft, der Schlüssel geht' : 'Schlüssel funktioniert'),
  disabled: !tested,
  toggle: () => { unfoldedKey = !open; app.render(); },
});

function aiGroup(app) {
  const { on, key, tested } = app.state.ai;
  const result = test && test.key === key ? test : null;
  const used = current(app.state.counter, Date.now());
  const problem = app.state.aiError?.message;
  // Nothing folds away under somebody who is typing, nor what needs a look.
  const typing = !!document.activeElement?.closest('.key-row');
  const works = on && !!tested && isKey(key) && !problem && !(result && result.ok === false)
    && !(typed?.trim() && !isKey(typed.trim()));
  const folded = works && !unfoldedKey && !typing;
  const open = on && !folded;
  const gone = Object.entries({ helium: 'Helium', hydrogen: 'Hydrogen' })
    .filter(([kind]) => app.state.background.gone?.includes(MODELS[kind]))
    .map(([, name]) => `Das Modell ${name} gibt es bei Google nicht mehr.`);
  const rows = [
    switchRow('Schätzen mit KI', on, (value) => {
      typed = null;
      test = null;
      unfoldedKey = false;
      app.saveAi({ ...app.state.ai, on: value });
    }),
    // Once opened it stays, so that nothing moves while the key is changed.
    on && (unfoldedKey || (works && !typing)) && keyFold(app, open, works, folded && result?.fresh),
    open && keyRow(app),
    open && row(result?.busy ? 'Wird geprüft …' : 'Schlüssel prüfen', () => testKey(app),
      { action: true, disabled: !key || !!result?.busy, key: 'check' }),
    // Stays when folded, unseen, so that the outcome of the test is still read out.
    on && h('p', { class: `test-result${folded ? ' unseen' : ''}`, role: 'status', 'data-key': 'result' },
      (result && !result.busy ? result.text : problem) ?? ''),
    open && outside(KEY_PAGE, 'Schlüssel bei Google holen', { class: 'nav-row action', 'data-key': 'page' }),
  ];
  if (folded) {
    return group('ai', 'KI', rows, `Heute genutzt: ${used.flashLite} von ${LIMITS.flashLite} schnellen Anfragen, `
      + `${used.helium + used.hydrogen} von ${LIMITS.helium + LIMITS.hydrogen} im Hintergrund.`, ...gone);
  }
  const notes = on ? [
    'An Google gehen dein Text, deine Fotos und Sprachaufnahmen von Mahlzeiten und vom Kühlschrank, Fotos von Nährwerttabellen, für Kochschritte die Zutaten des Gerichts, deine Ernährungsweise und die Liste „nicht verwenden“, für neue Ideen: was da ist, Vorräte, was du magst, deine Ernährungsweise, eine Liste „nicht verwenden“, Namen von Gerichten und wie groß eine Portion sein soll. Kein Name, kein Gewicht und keine anderen Angaben zu dir. Google nutzt das in der EU nicht zum Trainieren, protokolliert es aber eine begrenzte Zeit gegen Missbrauch.',
    'Später prüft ein großes Modell die Schätzungen nach: Dafür gehen Text, Zutaten und Fotos der Mahlzeiten noch einmal an Google. Neue Ideen holt die App auch von selbst, mit deinem kurzen Profil. Solche Anfragen speichert Google bis zu einem Tag.',
    'Der Schlüssel bleibt auf diesem Gerät und kommt in keine Sicherung. Fotografiere keine Personen.',
    `Heute verbraucht: ${used.flashLite} von ${LIMITS.flashLite} schnellen Anfragen.`,
    `Heute im Hintergrund: Helium ${used.helium} von ${LIMITS.helium}, Hydrogen ${used.hydrogen} von ${LIMITS.hydrogen}.`,
    ...gone,
  ] : ['Eine KI von Google schätzt aus Text, Foto oder Sprache, was du gegessen hast. Kostenlos mit eigenem Schlüssel. Ohne sie trägst du von Hand ein.'];
  return group('ai', 'KI', rows, ...notes);
}

// „So wird gerechnet“ stays open over renders.
let unfolded = false;

const signed = (value) => `${value < 0 ? '−' : '+'} ${whole(Math.abs(value))}`;

// The numbers of this person, step by step.
function calculation(app, goal) {
  const { body, goal: own } = app.state.profile;
  const { steps, direction } = goal;
  const step = (label, value, how) => h('li', null,
    h('p', null, h('span', null, label), h('strong', null, value)),
    how && h('small', { class: 'muted' }, how));
  const change = { lose: 'Abnehmen', keep: 'Halten', gain: 'Zunehmen' }[direction];
  const how = () => {
    if (steps.underAge) return [h('p', null, UNDER_HINT)];
    return [
      steps.kcal === null && h('p', null, `Für die Kalorien fehlt noch: ${steps.missing.map((name) => BODY_NAMES[name]).join(', ')}.`),
      steps.kcal !== null && h('ol', null,
        step('Grundumsatz', `${whole(steps.basal)} kcal`, `10 × ${plain(body.weight)} kg + 6,25 × ${plain(body.height)} cm `
          + `− 5 × ${steps.age} Jahre ${signed(SEX[body.sex])}`),
        step('Mal Alltag und Sport', `${whole(steps.daily)} kcal`, `× ${String(steps.factor).replace('.', ',')}`),
        steps.fit !== 0 && step('Nach deinen Einträgen', `${whole(steps.need)} kcal`, signedKcal(steps.fit)),
        step(`Mein Ziel: ${change}`, `${whole(steps.target)} kcal`, {
          lose: '20 % weniger, höchstens 500 kcal, nie unter dem Grundumsatz',
          keep: 'bleibt gleich',
          gain: '10 % mehr',
        }[direction]),
        step('Gerundet', `${whole(steps.kcal)} kcal`, 'auf 50 kcal')),
      steps.protein !== null && h('ol', null,
        step('Eiweiß', `${whole(steps.protein)} g`, `${plain(steps.perKg)} g × ${plain(steps.weight)} kg, auf 5 g gerundet`
          + (steps.capped ? '. Mehr Gewicht zählt bei deiner Größe nicht (BMI 25).' : ''))),
      (own.kcal > 0 || own.protein > 0) && h('p', null, 'Wo du selbst etwas eingetragen hast, gilt deine Zahl.'),
    ];
  };
  return h('details', {
    class: 'how', 'data-key': 'how', open: unfolded, ontoggle: (e) => { unfolded = e.target.open; },
  },
  h('summary', null, 'So wird gerechnet'),
  how(),
  h('p', { class: 'muted' }, 'Das ist ein Startwert. Er kann ein paar hundert kcal daneben liegen.'),
  h('p', { class: 'muted' }, 'Quellen: Formel von Mifflin und St Jeor (1990). Werte für die Aktivität nach der '
    + 'Deutschen Gesellschaft für Ernährung (DGE).'));
}

function goalGroup(app) {
  const { goal } = app.state.profile;
  const { kcal, protein, direction, steps } = goalOf(app.state.profile, new Date());
  const save = (change) => {
    app.put('profile', { ...app.state.profile, goal: { ...app.state.profile.goal, ...change } });
    app.render();
  };
  const field = (label, unit, name) => {
    const calculated = steps?.[name];
    const node = fieldRow(label, unit, {
      inputmode: 'numeric', value: plain(goal[name]),
      placeholder: calculated ? `${whole(calculated)} automatisch` : 'kein Ziel',
      oninput: (e) => {
        const text = e.target.value.trim();
        const value = text ? Math.round(parseNumber(text)) : null;
        if (value !== null && !(value > 0 && value <= MAX_GOAL)) return;
        save({ [name]: value });
      },
    });
    node.classList.add('goal-field');
    return node;
  };
  const choice = h('div', { 'data-key': 'direction' },
    h('p', { class: 'row-title' }, 'Mein Ziel'),
    segmented('direction', 'Mein Ziel', DIRECTIONS.map(([value, text]) => [value, text]), direction,
      (value) => save({ direction: value })));
  const rows = [
    switchRow('Automatisch berechnen', goal.auto, (auto) => save({ auto })),
    goal.auto && row('Meine Angaben', () => app.nav.open({ detail: 'body' }), { leads: true, key: 'body' }),
    ...fitRows(app),
    field('Kalorien', 'kcal', 'kcal'),
    field('Eiweiß', 'g', 'protein'),
    choice,
    steps && calculation(app, { steps, direction }),
  ];
  const lacking = steps && !steps.underAge && (kcal === null || protein === null);
  return group('goal', 'Tagesziel', rows,
    steps?.underAge && UNDER_HINT,
    lacking && 'Zum Berechnen fehlt noch etwas in „Meine Angaben“.',
    `${DIRECTIONS.find(([value]) => value === direction)[2]}${kcal ? '' : ' Wirkt erst mit einem Kalorienziel.'}`,
    goal.auto ? 'Eine eigene Zahl gilt immer. Leerst du das Feld, rechnet die App wieder.'
      : 'Du legst das Ziel selbst fest.',
    'Die App bewertet nichts.');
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
    text: 'Alle Mahlzeiten, Gerichte, Vorgekochtes, Fotos, Aufnahmen, dein Tagesziel, deine Angaben, dein Gewichtsverlauf, das Essensprofil, deine Lebensmittel und der Schlüssel werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.',
    ok: 'Alles löschen',
    danger: true,
  });
  if (yes && await app.deleteAll()) {
    typed = null;
    test = null;
    unfoldedKey = false;
    toast('Alles gelöscht');
  }
}

const myFoodsRow = (app) => h('button', {
  type: 'button', class: 'nav-row', 'data-key': 'foods', onclick: () => app.nav.open({ detail: 'foods' }),
}, h('span', { class: 'row-label' }, 'Meine Lebensmittel'),
  h('span', { class: 'muted' }, String(app.state.profile.foods.length)), chevron());

/** @param {App} app */
export function renderSettings(app) {
  const { lastBackup } = app.state;
  return [
    h('h1', { 'data-key': 'title' }, 'Mehr'),
    updateOffer(app),
    aiGroup(app),
    goalGroup(app),
    group('dishes', null, [
      row('Essensprofil', () => app.nav.open({ detail: 'profile' }), { leads: true, key: 'profile' }),
      row('Vorräte', () => app.nav.open({ detail: 'pantry' }), { leads: true, key: 'pantry' }),
      row('Meine Gerichte', () => app.nav.open({ detail: 'dishes' }), { leads: true, key: 'dishes' }),
      myFoodsRow(app),
    ]),
    group('look', 'Darstellung', [
      h('div', null, choices('look', 'Erscheinungsbild', { class: 'segmented' }, (_, name) => h('span', null, name))),
      h('div', null, choices('color', 'Farbe', { class: 'swatches' }, (value, name) =>
        h('span', { vars: { '--swatch': `var(--${value})` } }, h('b', { class: 'sr-only' }, name)))),
    ]),
    group('backup', 'Sicherung', [
      row('Sicherung erstellen', () => createBackup(app), { leads: true }),
      row('Sicherung wiederherstellen', () => restoreBackup(app), { leads: true }),
      photosRow(app),
    ], lastBackup ? `Letzte Sicherung: ${dateFormat.format(lastBackup)}` : 'Noch keine Sicherung.',
    'Die Sicherung enthält deine Einträge, Gerichte, Vorgekochtes, dein Ziel, deine Angaben, dein Gewicht, das Essensprofil und deine Lebensmittel, keine Fotos oder Aufnahmen und nicht den Schlüssel.',
    'Die Fotos gibt es nur auf diesem Gerät: Geht es verloren, sind sie weg.'),
    group('share', 'Weitergeben', [
      row('Für KI teilen', () => shareForAi(app), { leads: true, disabled: !app.state.meals.length, key: 'ai-share' }),
      row('Tabelle verbessern', () => tableSheet(app), { leads: true, key: 'table' }),
    ],
    '„Für KI teilen“ schickt deine Mahlzeiten, dein Gewicht, deine Angaben und dein Essensprofil mit einer fertigen Frage an eine KI deiner Wahl, zum Beispiel Claude. Verschickt wird erst, wenn du eine App auswählst.',
    '„Tabelle verbessern“ listet, was der Nährwerttabelle fehlt oder berichtigt wurde, ohne Tage, Mahlzeiten und Angaben zu dir.'),
    group('delete', null, row('Alles löschen', () => deleteAll(app), { danger: true })),
    h('div', { class: 'muted group-note', 'data-key': 'note' },
      h('p', null, 'Alle Werte sind Schätzungen und keine medizinische Beratung. Gespeichert ist alles nur auf diesem Gerät, außer du teilst es selbst.'),
      h('p', null, `Nährwerttabelle: ${SOURCE}. Lizenz: `, outside(LICENSE, 'CC BY 4.0'),
        '. Übliche Gewichte und wenige Werte sind eigene Richtwerte.')),
    h('p', { class: 'muted version', 'data-key': 'version' }, `Version ${BUILD}`),
  ].filter(Boolean);
}
