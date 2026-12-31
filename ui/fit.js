// What a suggestion is made for: the slot, what is left of the goal for it, and the portion fitted to that
// (plan.md, chapter 5), and how that is said. Cooked ahead a portion is the normal one of the dish. The list, the dish
// and cooking it all take their amounts from here.
import { countedMeals } from '../complete.js';
import { dayKey, mealsOf } from '../days.js';
import { fridgeAge, fridgeItems, sorted } from '../fridge.js';
import { goalOf } from '../goal.js';
import { sums } from '../nutrition.js';
import { adaptPortion, learnedShares, portionFactor, prepTarget, slotOf, slotTarget } from '../portions.js';
import { countText, portionsText } from '../prepared.js';
import { recentMains } from '../suggest.js';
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
  const shares = learnedShares(countedMeals(meals, profile, now), now) ?? profile.shares;
  const eaten = eatenToday(meals, now);
  // Cooked ahead it is eaten on another day: the whole goal counts.
  const slotKcal = prep
    ? prepTarget({ goalKcal: goal.kcal, slot, shares })
    : slotTarget({ goalKcal: goal.kcal, eatenKcal: eaten.kcal, slot, shares });
  // The protein of one portion: the slot's share, as for the kcal.
  const restProtein = prep
    ? prepTarget({ goalKcal: goal.protein, slot, shares })
    : slotTarget({ goalKcal: goal.protein, eatenKcal: eaten.protein, slot, shares });
  const there = fridgeItems(fridge, now);
  return {
    ...sorted(there), fridgeAge: fridgeAge(there, now), recentMains: recentMains(meals, now, app.state.foods),
    foods: app.state.foods, pantry, profile, now, prep, slotKcal, restProtein, direction: goal.direction,
  };
}

/**
 * The dish with one portion fitted to the context, and whether that changed anything. Not for cooking ahead: the
 * target there only chooses which dishes are suggested.
 * @param {App} app
 */
export function fitted(app, dish, ctx) {
  if (ctx.prep) return { dish, changed: false };
  const { items, changed } = adaptPortion(dish.items, {
    target: ctx.slotKcal, direction: ctx.direction, foods: app.state.foods,
  });
  return { dish: { ...dish, items }, changed };
}

// Where cooking something starts: one portion for today, several ahead and for an own dish.
const AHEAD = 3;
const MAX_COUNT = 12;
// From this many of one's own it is cooked ahead.
const SEVERAL = 2;

// What was chosen for something to cook, the same in the suggestion and while cooking it: the counts, and where the
// fitting was switched off.
const counts = new Map();
const unfitted = new Set();
// The counter whose eighths are unfolded.
let unfolded = null;

export const keyOf = (dish, mode) => (mode ? `${mode.prep}:${dish.id}` : dish.id);
export const isFitted = (key) => !unfitted.has(key);
export function setFitted(key, on) {
  if (on) unfitted.delete(key);
  else unfitted.add(key);
}
/** Another screen: the eighths are folded away. */
export function foldCounters() {
  unfolded = null;
}
export function forget(key) {
  counts.delete(key);
  unfitted.delete(key);
}

/**
 * What is to be cooked of a dish: `mine` portions of one's own and `others` normal ones. Less than two of one's own are
 * for today and fitted to what is left for that meal; from two on, and for a suggestion for cooking ahead, every
 * portion is the normal one (plan.md, chapter 5). The others never change the fitting.
 * @param {App} app @param {object} dish @param {Mode} [mode] of a suggestion
 */
export function plan(app, dish, mode) {
  const key = keyOf(dish, mode);
  const { mine, others } = { mine: mode && !mode.prep ? 1 : AHEAD, others: 0, ...counts.get(key) };
  const ahead = !!mode?.prep || mine >= SEVERAL;
  const slot = mode?.slot ?? slotOf(new Date());
  const ctx = context(app, { slot, prep: ahead });
  const { dish: portion, changed } = fitted(app, dish, ctx);
  return { key, mine, others, ahead, slot, ctx, portion, changed };
}

/** „Für mich“ and „Für andere“, each with its eighths behind the number. @param {App} app */
export function counters(app, { key, mine, others }) {
  const counter = (which, label, count, min) => stepper({
    key: which, label, count, min, max: MAX_COUNT, open: unfolded === `${key}:${which}`,
    toggle: () => {
      unfolded = unfolded === `${key}:${which}` ? null : `${key}:${which}`;
      app.render();
    },
    change: (next) => {
      counts.set(key, { mine, others, [which]: next });
      app.render();
    },
  });
  return [counter('mine', 'Für mich', mine, 1 / 8), counter('others', 'Für andere', others, 0)];
}

const FOR_SLOT = { breakfast: 'fürs Frühstück', lunch: 'für mittags', dinner: 'für abends' };

/**
 * The heading over the amounts. `items`: the dish as it is; `own`: one portion as it is cooked for oneself.
 * @param {ReturnType<typeof plan>} planned
 */
export function portionTitle({ mine, others, ahead, slot }, items, own) {
  if (!ahead && !others) return `Deine Portion ${FOR_SLOT[slot]}`;
  // The product need not be an eighth: the heading says the nearest one.
  const total = ahead ? mine + others : Math.round((mine * portionFactor(items, own) + others) * 8) / 8;
  return `Zutaten für ${portionsText(total)}`;
}

/**
 * How large one's own portion is beside the normal one of the dish, and what is cooked for others. Null where there is
 * nothing to add to the heading: cooking ahead for oneself.
 */
export function portionNote({ mine, others, ahead }, items, own) {
  if (ahead && !others) return null;
  const factor = ahead ? 1 : portionFactor(items, own);
  const kcal = whole(sums(own).kcal * mine);
  const normal = whole(sums(items).kcal);
  let text;
  if (mine === 1 && !others) {
    text = `Vorschlag: ${portionsText(factor)}${factor === 1 ? '' : ` (${kcal} statt ${normal} kcal)`}`;
  } else if (factor === 1) {
    text = [`${countText(mine)} für dich`, others && `${countText(others)} für andere`].filter(Boolean).join(' + ');
  } else {
    text = [
      `${mine === 1 ? '' : `${countText(mine)} × `}${countText(factor)} für dich (${kcal} kcal)`,
      others && `${countText(others)} normale (${others > 1 ? 'je ' : ''}${normal} kcal)`,
    ].filter(Boolean).join(' + ');
  }
  return h('p', { class: 'muted fit-note', 'data-key': 'fit-note' }, text);
}
