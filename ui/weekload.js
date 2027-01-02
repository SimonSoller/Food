// Loading a week file: the file picker, and the sheet that says what is in it before it is taken over. Also the empty
// state of „Woche“ and „Einkauf“. The file is foreign text: it is shown as text only and goes to no AI.
import { excluded, notEaten } from '../diet.js';
import { addWeek, presetPerson, readWeek } from '../week.js';
import { dialog, h, openSheet, toast } from './dom.js';
import { showPart } from './essen.js';
import { choiceGroup } from './parts.js';
import { pick } from './photos.js';
import { chooseWeek, rangeName, showToday } from './planned.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAMED = 6;

// What of the person's portions they do not eat: „Dish (ingredient)“.
function notFor(profile, plan, me) {
  const terms = notEaten(profile);
  return plan.dishes.flatMap((dish) => {
    const portion = dish.portions[me];
    const name = portion?.name ?? dish.name;
    if (!portion || !excluded({ name, items: portion.items }, terms)) return [];
    const found = portion.items.filter((item) => excluded({ name: item.name, items: [] }, terms)).map((item) => item.name);
    return [found.length ? `${name} (${found.join(', ')})` : name];
  });
}

async function take(app, plan, me) {
  await app.catchUp();
  if (app.state.weeks.some((week) => week.plan.start === plan.start)) {
    const yes = await dialog({
      title: 'Woche ersetzen?',
      text: `Für diesen Beginn ist schon eine Woche geladen. Sie wird ersetzt. Gegessene Mahlzeiten und Häkchen bleiben.`,
      ok: 'Ersetzen',
    });
    if (!yes) return;
    await app.catchUp();
  }
  app.put('weeks', addWeek(app.state.weeks, plan, me));
  chooseWeek(plan.start);
  showPart('week');
  app.render();
  document.getElementById('main').scrollTop = 0;
  showToday();
  toast('Woche geladen');
}

function review(app, plan) {
  let me = presetPerson(app.state.weeks, plan);
  const people = plan.people.map((one) => one.name).join(' und ');
  openSheet(plan.name, (sheet) => {
    const avoided = me ? notFor(app.state.profile, plan, me) : [];
    const more = avoided.length - MAX_NAMED;
    return [
      h('p', { class: 'muted sheet-lead', 'data-key': 'what' },
        `${rangeName(plan.start, plan.days.at(-1).day)} · Für ${people}`),
      plan.people.length > 1 && choiceGroup({
        key: 'me', name: 'week-me', title: 'Welche Portion ist deine?',
        options: plan.people.map((one) => [one.id, one.name]), current: me,
        change: (value) => {
          me = value;
          sheet.redraw();
        },
      }),
      avoided.length > 0 && h('p', { class: 'card', 'data-key': 'avoided' },
        `Darin ist etwas, das du nicht isst: ${avoided.slice(0, MAX_NAMED).join(', ')}${more > 0 ? ` und ${more} weitere` : ''}.`),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Abbrechen'),
        h('button', {
          type: 'button', class: 'btn primary', disabled: !me,
          onclick: () => {
            sheet.close();
            take(app, plan, me);
          },
        }, 'Laden')),
    ];
  });
}

/** Call inside the tap: the file picker opens only then. */
export function loadWeek(app) {
  pick({ id: 'week-input', accept: '.json,application/json' }, async ([file]) => {
    const result = readWeek(await file.text().catch(() => ''));
    if (result.errors) {
      await dialog({ title: 'Nicht geladen', items: result.errors, ok: null, cancel: 'Schließen' });
      return;
    }
    review(app, result.data);
  });
}

/** While no week is there. */
export const emptyWeek = (app) => [
  h('div', { class: 'card', 'data-key': 'empty' },
    h('p', null, 'Plant ihr die Woche zu zweit? Lade den Wochenplan als Datei: Er zeigt die Mahlzeiten, die Rezepte und die Einkaufsliste.'),
    h('p', { class: 'muted' }, 'Jede Person lädt dieselbe Datei auf ihr Handy.')),
  h('button', { type: 'button', class: 'btn primary wide', 'data-key': 'load', onclick: () => loadWeek(app) }, 'Woche laden'),
];
