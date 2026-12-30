// What a suggestion is made for: the slot, what is left of the goal for it, and the portion fitted to that
// (plan.md, chapter 5). The list, the dish and cooking it all take their amounts from here.
import { dayKey, mealsOf } from '../days.js';
import { fridgeItems, sorted } from '../fridge.js';
import { goalOf } from '../goal.js';
import { sums } from '../nutrition.js';
import { adaptPortion, learnedShares, prepTarget, slotTarget } from '../portions.js';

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
