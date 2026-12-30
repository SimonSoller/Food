// Asking about days that look incomplete (complete.js): the card on „Heute“, the question and the switch on a day,
// and the list in „Auswertung“.
import { judgeDays, withAnswer } from '../complete.js';
import { addDays, dayKey } from '../days.js';
import { h, openSheet, toast } from './dom.js';
import { whole } from './number.js';
import { dayName, group, row, switchRow } from './parts.js';

/** @typedef {import('../types.js').App} App */

// From this many open days they can be answered all at once.
const ALL_FROM = 3;

const said = ({ kcal, entries }) => `${whole(kcal)} kcal, ${entries === 1 ? '1 Eintrag' : `${entries} Einträge`}`;
const judged = (app) => judgeDays(app.state, new Date());

/** The small word beside a day that does not count. */
export const leftMark = (day) => (day.answer === false ? 'zählt nicht mit' : 'unvollständig?');

/** Stored on top of the newest profile. */
async function answer(app, day, value) {
  await app.catchUp();
  app.put('profile', withAnswer(app.state.profile, day, value));
  app.render();
}

const button = (label, onclick, kind = '') => h('button', { type: 'button', class: `btn ${kind}`, onclick }, label);

/** On „Heute“: only about yesterday, and only while it is open. @param {App} app */
export function yesterdayCard(app) {
  const day = addDays(dayKey(new Date()), -1);
  const found = judged(app).get(day);
  if (!found?.looks || found.answer !== undefined) return null;
  const yes = async () => {
    await answer(app, day, true);
    toast('Gestern zählt mit', {
      label: 'Rückgängig',
      // Only while it is still what was said here.
      run: async () => {
        await app.catchUp();
        if (app.state.profile.days?.[day] === true) answer(app, day, undefined);
      },
    });
  };
  return h('section', { class: 'card notice', 'data-key': 'yesterday', 'aria-label': 'Gestern' },
    h('p', null, `Gestern: ${said(found)}. Hast du alles eingetragen?`),
    h('div', { class: 'notice-actions' },
      button('Ja, alles', yes, 'quiet'),
      button('Nachtragen', () => app.nav.open({ tab: 'history', detail: day }))));
}

/** On a day in „Verlauf“: the question while it is open, and always the way to change the answer. */
export function dayQuestion(app, day) {
  const found = judged(app).get(day);
  if (!found) return [];
  const open = found.looks && found.answer === undefined;
  return [
    open && h('div', { class: 'card notice', 'data-key': 'complete' },
      h('p', null, `${said(found)}. Hast du alles eingetragen? Bis dahin zählt der Tag nicht mit.`),
      h('div', { class: 'notice-actions' },
        button('Nein', () => answer(app, day, false), 'quiet'),
        button('Ja, alles', () => answer(app, day, true)))),
    group('counts', null, [switchRow('Zählt in der Auswertung', !found.left, (on) => answer(app, day, on))]),
  ];
}

/** Every open day of the list at once, and back with „Rückgängig“: only what is still as said here. */
async function answerAll(app, days) {
  await app.catchUp();
  const found = judged(app);
  const open = days.filter((day) => found.get(day)?.looks && found.get(day).answer === undefined);
  if (!open.length) return;
  app.put('profile', open.reduce((profile, day) => withAnswer(profile, day, true), app.state.profile));
  app.render();
  toast(`${open.length} ${open.length === 1 ? 'Tag zählt' : 'Tage zählen'} mit`, {
    label: 'Rückgängig',
    run: async () => {
      await app.catchUp();
      app.put('profile', open.filter((day) => app.state.profile.days?.[day] === true)
        .reduce((profile, day) => withAnswer(profile, day), app.state.profile));
      app.render();
    },
  });
}

// The days are those that were left out when it was opened: an answered one stays, so that it can be changed.
function leftSheet(app, days) {
  openSheet('Unvollständige Tage', (sheet) => {
    const now = judged(app);
    const set = async (day, value) => {
      await answer(app, day, value);
      sheet.redraw();
    };
    return [
      h('p', { class: 'muted', 'data-key': 'lead' }, 'Hast du alles eingetragen? Nur dann zählt ein Tag mit.'),
      // For a history that waits all at once. The sheet closes, so that „Rückgängig“ can be reached.
      days.filter((day) => now.get(day)?.looks && now.get(day).answer === undefined).length >= ALL_FROM
        && h('button', {
          type: 'button', class: 'btn quiet add', 'data-key': 'all',
          onclick: () => { sheet.close(); answerAll(app, days); },
        }, 'Alle: alles eingetragen'),
      ...days.map((day) => {
        const found = now.get(day);
        if (!found) return null;
        const choice = (label, value) => h('button', {
          type: 'button', class: 'btn', 'aria-pressed': String(found.answer === value), onclick: () => set(day, value),
        }, label);
        return h('section', { class: 'left-day', 'data-key': day, 'aria-label': dayName(day) },
          h('p', null, h('strong', null, dayName(day)),
            h('small', { class: 'muted' }, `${said(found)} · ${found.left ? 'zählt nicht mit' : 'zählt mit'}`)),
          h('div', { class: 'left-actions' },
            choice('Ja, alles', true),
            choice('Nein', false),
            button('Öffnen', () => {
              sheet.close();
              app.nav.open({ tab: 'history', detail: day });
            }, 'quiet')));
      }),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' }, button('Schließen', sheet.close, 'cancel')),
    ];
  });
}

/** In „Auswertung“: how many of the shown days do not count, and the way to them. Null without any. */
export function leftRow(app, found, shown) {
  const days = shown.filter((day) => found.get(day)?.left).reverse();
  if (!days.length) return null;
  const many = days.length > 1;
  const looks = days.every((day) => found.get(day).answer === undefined);
  const text = `${days.length} ${many ? 'Tage' : 'Tag'} ${looks ? `${many ? 'sehen' : 'sieht'} unvollständig aus und ` : ''}`
    + `${many ? 'zählen' : 'zählt'} nicht mit`;
  return group('left-out', null, [row(text, () => leftSheet(app, days), { leads: true, key: 'left' })]);
}
