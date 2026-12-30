// The goal adjusted after the entries (stats.js: fitOffer): the offer in „Auswertung“, and where the goal is
// explained, since when it counts and the way back to the formula. Nothing changes without a tap.
import { countedMeals } from '../complete.js';
import { dayKey } from '../days.js';
import { DIRECTION_NAMES, goalOf, withGoalFit } from '../goal.js';
import { balance, fitOffer } from '../stats.js';
import { h, toast } from './dom.js';
import { whole } from './number.js';
import { group, row } from './parts.js';

/** @typedef {import('../types.js').App} App */

export const signedKcal = (value) => {
  const n = Math.round(value);
  return `${n > 0 ? '+' : n < 0 ? '−' : '±'}\u00a0${whole(Math.abs(n))}\u00a0kcal`;
};

const dayText = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('de-DE', {
  day: 'numeric', month: 'long', ...(day.slice(0, 4) !== dayKey(new Date()).slice(0, 4) && { year: 'numeric' }),
}).replace(' ', '\u00a0');

/** Stores the adjustment on the newest profile, says so, and can take it back while it still is the one stored. */
function change(app, fit, message) {
  const before = app.state.profile.goalFit;
  app.put('profile', withGoalFit(app.state.profile, fit));
  app.render();
  toast(message(goalOf(app.state.profile, new Date()).kcal), {
    label: 'Rückgängig',
    run: async () => {
      await app.catchUp();
      const now = app.state.profile.goalFit;
      if (now?.kcal !== fit?.kcal || now?.day !== fit?.day) return;
      app.put('profile', withGoalFit(app.state.profile, before));
      app.render();
    },
  });
}

async function accept(app, shown) {
  await app.catchUp();
  const now = new Date();
  const { meals, profile } = app.state;
  const offer = fitOffer(balance({ meals: countedMeals(meals, profile, now), weights: profile.weights }, now), profile, now);
  // Something changed meanwhile: what counts now is shown first.
  if (offer?.to !== shown.to || offer.from !== shown.from) {
    app.render();
    return;
  }
  change(app, offer.fit, (kcal) => `Tagesziel jetzt ${whole(kcal)}\u00a0kcal`);
}

/** Below the estimate in „Auswertung“. @param {App} app @param {ReturnType<typeof fitOffer>} offer */
export function fitBlock(app, offer) {
  if (!offer) return null;
  if (offer.why === 'far') {
    return h('p', { class: 'note muted', 'data-key': 'fit-far' }, 'Die Schätzung liegt sehr weit von der Formel weg. Meist fehlt '
      + 'dann etwas in den Einträgen oder beim Gewicht. Darum lässt sich dein Tagesziel damit nicht anpassen.');
  }
  const { direction } = app.state.profile.goal;
  return h('div', { class: 'fit-offer', 'data-key': 'fit' },
    h('p', null, `Dein Bedarf liegt eher bei ${whole(offer.estimate)} als bei ${whole(offer.need)}\u00a0kcal. Tagesziel anpassen?`),
    h('p', null, h('strong', null, `Tagesziel: ${whole(offer.from)} → ${whole(offer.to)}\u00a0kcal`),
      direction !== 'keep' && h('span', { class: 'muted' }, ` (${DIRECTION_NAMES[direction]})`)),
    h('p', { class: 'muted' }, 'Das passt nur, wenn du fast alles eingetragen hast.'),
    h('button', { type: 'button', class: 'btn primary', onclick: () => accept(app, offer) }, 'Anpassen'));
}

// Only while the adjustment counts: not beside a number typed by hand or with the calculation off.
function counting(app) {
  const { profile } = app.state;
  const { steps } = goalOf(profile, new Date());
  return profile.goalFit && steps?.kcal && !(profile.goal.kcal > 0) ? steps.fit : null;
}

/** Since when the goal is adjusted, and the way back, as rows of a group; empty without an adjustment. */
export function fitRows(app) {
  const fit = counting(app);
  if (fit === null) return [];
  return [
    h('div', { class: 'fit-line', 'data-key': 'fit-line' },
      h('p', null, `Angepasst nach deinen Einträgen am ${dayText(app.state.profile.goalFit.day)}: ${signedKcal(fit)}`)),
    row('Zurück zur Formel', async () => {
      await app.catchUp();
      change(app, null, (kcal) => `Tagesziel wieder nach der Formel: ${whole(kcal)}\u00a0kcal`);
    }, { action: true, key: 'fit-back' }),
  ];
}

/** The same on „Meine Angaben“, where a change of work or sport may make it no longer fit. */
export function fitGroup(app) {
  const rows = fitRows(app);
  return rows.length > 0 && group('fit', 'Anpassung', rows, 'Sie bleibt, auch wenn du Alltag oder Sport änderst.');
}
