// „Wie immer?“ on „Heute“: what is often eaten at this time of day, one tap to enter it (usual.js).
import { dayKey, repeat } from '../days.js';
import { sums } from '../nutrition.js';
import { usualMeals } from '../usual.js';
import { h, toast } from './dom.js';
import { whole } from './number.js';
import { amounts, group } from './parts.js';
import { plannedNames } from './planned.js';

/** @typedef {import('../types.js').App} App */

// What was hidden with „✕“: for this day and device only, so not in the database and in no backup. Only ids.
const HIDDEN = 'food-usual-hidden';
// Without storage it lasts until the app is closed.
let remembered = null;

function hiddenToday() {
  let stored = remembered;
  try {
    stored = JSON.parse(localStorage.getItem(HIDDEN)) ?? stored;
  } catch {
    // No storage, or nothing that can be read.
  }
  return stored?.day === dayKey(new Date()) ? stored.ids : [];
}

function hide(ids) {
  remembered = { day: dayKey(new Date()), ids };
  try {
    localStorage.setItem(HIDDEN, JSON.stringify(remembered));
  } catch {
    // Kept in `remembered`.
  }
}

const offers = (app) => usualMeals(app.state.meals, new Date(), hiddenToday(), plannedNames(app));
const idsOf = (list) => list.map(({ meal }) => meal.id).join();

// What comes and goes with the time: looked at every minute, drawn again only if something changed.
let drawn = '';
let watching = false;
function watch(app) {
  if (watching) return;
  watching = true;
  setInterval(() => {
    const { tab, detail } = app.state;
    if (tab !== 'today' || detail !== null || document.visibilityState !== 'visible') return;
    if (idsOf(offers(app)) !== drawn) app.render();
  }, 60_000);
}

// Another row moves under the finger once one is gone: a second tap right after must not hit it.
const DOUBLE_TAP_MS = 500;
let lastGone = -Infinity;
const doubled = (e) => e.timeStamp - lastGone < DOUBLE_TAP_MS;

async function enter(app, id) {
  // Another tab may have entered it meanwhile; and of a double tap only the first finds the offer.
  await app.catchUp();
  const offer = offers(app).find(({ meal }) => meal.id === id);
  if (!offer) {
    app.render();
    return;
  }
  const meal = repeat(offer.meal, new Date());
  app.saveMeal(meal);
  toast('Eingetragen', { label: 'Rückgängig', run: () => app.removeMeal(meal.id) });
}

function notToday(app, id) {
  const before = hiddenToday();
  hide([...before, id]);
  app.render();
  toast('Heute ausgeblendet', { label: 'Rückgängig', run: () => { hide(before); app.render(); } });
}

/** @param {App} app */
export function usualGroup(app) {
  watch(app);
  const list = offers(app);
  drawn = idsOf(list);
  if (!list.length) return null;
  const section = group('usual', 'Wie immer?', list.map(({ meal }) => {
    const sum = sums(meal.items, meal.portion);
    const name = meal.name || 'Ohne Namen';
    return h('div', { class: 'usual-row', 'data-key': meal.id },
      h('button', {
        type: 'button', class: 'usual-add',
        'aria-label': `${name} eintragen, ${whole(sum.kcal)} kcal, ${whole(sum.protein)} g Eiweiß`,
        onclick: (e) => {
          if (doubled(e)) return;
          lastGone = e.timeStamp;
          enter(app, meal.id);
        },
      },
      h('span', { class: 'usual-plus', 'aria-hidden': 'true' }, '+'),
      h('span', { class: 'row-label' },
        h('span', { class: 'meal-name' }, name),
        h('small', { class: 'muted' }, amounts(sum)))),
      h('button', {
        type: 'button', class: 'btn remove', 'aria-label': `${name} heute nicht vorschlagen`,
        onclick: (e) => {
          if (doubled(e)) return;
          lastGone = e.timeStamp;
          notToday(app, meal.id);
        },
      }, '✕'));
  }));
  // Named, so that screen readers can jump to it.
  section.setAttribute('aria-label', 'Wie immer?');
  return section;
}
