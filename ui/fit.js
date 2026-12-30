// What a suggestion is made for: the slot, what is left of the goal for it, and the portion fitted to that
// (plan.md, chapter 5), and how that is said. The list, the dish and cooking it all take their amounts from here.
import { dayKey, mealsOf } from '../days.js';
import { fridgeItems, sorted } from '../fridge.js';
import { goalOf } from '../goal.js';
import { sums } from '../nutrition.js';
import { adaptPortion, learnedShares, portionFactor, prepTarget, slotOf, slotTarget } from '../portions.js';
import { countText, portionsText } from '../prepared.js';
import { h } from './dom.js';
import { whole } from './number.js';
import { stepper } from './stepper.js';

/** @typedef {import('../types.js').App} App */
/** @typedef {{ slot: 'breakfast' | 'lunch' | 'dinner', prep: boolean }} Mode */

export const SLOT_NAMES = { breakfast: 'Frühstück', lunch: 'Mittag', dinner: 'Abend' };

function eatenToday(meals, now) {
  const total = { kcal: 0, protein: 0 };
  for (const meal of mealsOf(meals, dayKey(now))) {
    if (meal.state === 'waiting') continue;
    const sum = sums(meal.items, meal.portion);
    total.kcal += sum.kcal;
    total.protein += sum.protein;
  }
  return total;
}

/** The context for suggest.js. @param {App} app @param {Mode} mode */
export function context(app, { slot, prep }, now = new Date()) {
  const { meals, profile, fridge } = app.state;
  const { pantry } = profile;
  const goal = goalOf(profile, now);
  const shares = learnedShares(meals, now) ?? profile.shares;
  const eaten = eatenToday(meals, now);
  // Cooked ahead it is eaten on another day: the whole goal counts.
  const slotKcal = prep
    ? prepTarget({ goalKcal: goal.kcal, slot, shares })
    : slotTarget({ goalKcal: goal.kcal, eatenKcal: eaten.kcal, slot, shares });
  // The protein of one portion: the slot's share, as for the kcal.
  const restProtein = prep
    ? prepTarget({ goalKcal: goal.protein, slot, shares })
    : slotTarget({ goalKcal: goal.protein, eatenKcal: eaten.protein, slot, shares });
  return { ...sorted(fridgeItems(fridge, now)), pantry, profile, now, slotKcal, restProtein, direction: goal.direction };
}

/** The dish with one portion fitted to the context, and whether that changed anything. @param {App} app */
export function fitted(app, dish, ctx) {
  const { items, changed } = adaptPortion(dish.items, {
    target: ctx.slotKcal, direction: ctx.direction, foods: app.state.foods,
  });
  return { dish: { ...dish, items }, changed };
}

// Where cooking something starts: one portion for today, several ahead and for an own dish.
const AHEAD = 3;
const MAX_COUNT = 12;

// What was chosen for something to cook, the same in the suggestion and while cooking it: the counts, the meal for
// several portions, and where the fitting was switched off.
const counts = new Map();
const slots = new Map();
const unfitted = new Set();

export const keyOf = (dish, mode) => (mode ? `${mode.prep}:${dish.id}` : dish.id);
export const setSlot = (key, slot) => slots.set(key, slot);
export const isFitted = (key) => !unfitted.has(key);
export function setFitted(key, on) {
  if (on) unfitted.delete(key);
  else unfitted.add(key);
}
export function forget(key) {
  counts.delete(key);
  slots.delete(key);
  unfitted.delete(key);
}

/**
 * What is to be cooked of a dish: `mine` fitted portions and `others` normal ones. One portion of one's own is fitted
 * to what is left for its meal today, several to the size of a meal as such: lunch, unless chosen otherwise (plan.md,
 * chapter 5). The others never change the fitting.
 * @param {App} app @param {object} dish @param {Mode} [mode] of a suggestion
 */
export function plan(app, dish, mode) {
  const key = keyOf(dish, mode);
  const { mine, others } = { mine: mode && !mode.prep ? 1 : AHEAD, others: 0, ...counts.get(key) };
  const prep = !!mode?.prep || mine > 1;
  // A suggestion for cooking ahead was made for a meal already; one for tonight says nothing about other days.
  const slot = prep ? slots.get(key) ?? (mode?.prep ? mode.slot : 'lunch') : mode?.slot ?? slotOf(new Date());
  const ctx = context(app, { slot, prep });
  const { dish: portion, changed } = fitted(app, dish, ctx);
  return { key, mine, others, prep, slot, ctx, portion, changed };
}

/** „Für mich“ and „Für andere“. @param {App} app */
export function counters(app, { key, mine, others }) {
  const counter = (which, label, count, min) => stepper({
    key: which, label, count, min, max: MAX_COUNT,
    change: (next) => {
      counts.set(key, { mine, others, [which]: next });
      app.render();
    },
  });
  return [counter('mine', 'Für mich', mine, 1), counter('others', 'Für andere', others, 0)];
}

const FOR_SLOT = { breakfast: 'fürs Frühstück', lunch: 'für mittags', dinner: 'für abends' };

/**
 * The heading over the amounts. `items`: the dish as it is; `own`: one portion as it is cooked for oneself.
 * @param {ReturnType<typeof plan>} planned
 */
export function portionTitle({ mine, others, prep, slot }, items, own) {
  if (mine === 1 && !others) return prep ? 'Eine Portion zum Vorkochen' : `Deine Portion ${FOR_SLOT[slot]}`;
  return `Zutaten für ${portionsText(mine * portionFactor(items, own) + others)}`;
}

/** How large one's own portion is beside the normal one of the dish, and what is cooked for others. */
export function portionNote({ mine, others }, items, own) {
  const factor = portionFactor(items, own);
  const kcal = whole(sums(own).kcal);
  const normal = whole(sums(items).kcal);
  let text;
  if (mine === 1 && !others) {
    text = `Vorschlag: ${portionsText(factor)}${factor === 1 ? '' : ` (${kcal} statt ${normal} kcal)`}`;
  } else if (factor === 1) {
    text = [`${mine} für dich`, others && `${others} für andere`].filter(Boolean).join(' + ');
  } else {
    text = [
      `${mine > 1 ? `${mine} × ` : ''}${countText(factor)} für dich (${mine > 1 ? 'je ' : ''}${kcal} kcal)`,
      others && `${others} normale (${others > 1 ? 'je ' : ''}${normal} kcal)`,
    ].filter(Boolean).join(' + ');
  }
  return h('p', { class: 'muted fit-note', 'data-key': 'fit-note' }, text);
}
