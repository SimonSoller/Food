// The daily goal: calculated from what somebody says about themself, unless a number was typed by hand.
// Everybody reads the goal through goalOf(), so that both count the same everywhere.

/** @typedef {import('./types.js').Profile} Profile */

// Times the basal rate: what a day is like, plus sport (sessions of 30 to 60 minutes a week).
export const WORK = { sit: 1.45, mixed: 1.65, stand: 1.85, heavy: 2.2 };
// About 0.07 a session (the DGE gives 0.3 for 4 to 5); 'more' is three or more.
export const SPORT = { none: 0, one: 0.07, two: 0.13, more: 0.25 };
// Protein in g per kg by sport; without sport more from 65 years on.
const PER_KG = { none: 0.8, one: 1, two: 1.2, more: 1.6 };
const PER_KG_OLD = 1;
const OLD = 65;
const ADULT = 18;
const BMI = 25; // the protein values are meant for normal weight
// The constant of Mifflin-St Jeor; 'x' („keine Angabe“) is the middle.
export const SEX = { f: -161, m: 5, x: -78 };
export const BODY_LIMITS = { born: [1900, 2100], height: [100, 250], weight: [30, 300] };
export const WEIGHTS_KEPT = 2000;
// How the choices are called on the screen and in what is shared.
export const BODY_CHOICES = {
  sex: [['f', 'Frau'], ['m', 'Mann'], ['x', 'Keine Angabe']],
  work: [['sit', 'Fast nur sitzen'], ['mixed', 'Sitzen, etwas gehen und stehen'], ['stand', 'Viel gehen und stehen'],
    ['heavy', 'Körperlich schwer']],
  sport: [['none', 'Keinen'], ['one', '1 Mal'], ['two', '2 Mal'], ['more', '3 Mal oder öfter']],
};
export const DIRECTION_NAMES = { lose: 'Abnehmen', keep: 'Halten', gain: 'Zunehmen' };

export const UNDER_HINT = 'Unter 18, in der Schwangerschaft und in der Stillzeit passt diese Rechnung nicht. '
  + 'Trag dein Ziel dann selbst ein.';
export const BODY_NAMES = {
  sex: 'Geschlecht', born: 'Geburtsjahr', height: 'Größe', weight: 'Gewicht', work: 'Alltag', sport: 'Sport',
};

const NEEDED = { kcal: ['sex', 'born', 'height', 'weight', 'work', 'sport'], protein: ['born', 'height', 'weight', 'sport'] };

// Against what the binary fractions are off by, so that a half is rounded up.
const rounded = (value, step) => Math.round(Number((value / step).toFixed(6))) * step;

const there = (body, name) => {
  const value = body[name];
  if (name === 'sex') return Object.hasOwn(SEX, value);
  if (name === 'work') return Object.hasOwn(WORK, value);
  if (name === 'sport') return Object.hasOwn(SPORT, value);
  const [min, max] = BODY_LIMITS[name];
  return Number.isFinite(value) && value >= min && value <= max;
};

export const isWeight = (kg) => Number.isFinite(kg) && kg >= BODY_LIMITS.weight[0] && kg <= BODY_LIMITS.weight[1];

/** The history of the weight: one entry a day, the last one of a day counts, by day, the newest kept. */
export const tidyWeights = (entries) => [...new Map(entries.map(({ day, kg }) => [day, kg]))]
  .sort(([a], [b]) => a.localeCompare(b))
  .slice(-WEIGHTS_KEPT)
  .map(([day, kg]) => ({ day, kg }));

/**
 * The profile with this weight: what the goal is calculated from and the entry of `day`, always both. An
 * implausible number changes nothing.
 * @param {Profile} profile
 */
export function withWeight(profile, kg, day) {
  if (!isWeight(kg)) return profile;
  return { ...profile, body: { ...profile.body, weight: kg }, weights: tidyWeights([...profile.weights, { day, kg }]) };
}

/** Every step of the calculation; a value for which something is missing is null, never guessed. */
function calculate(body, direction, now) {
  const age = there(body, 'born') ? now.getFullYear() - body.born : null;
  const steps = {
    age, underAge: age !== null && age < ADULT, missing: NEEDED.kcal.filter((name) => !there(body, name)),
    basal: null, factor: null, daily: null, target: null, kcal: null, perKg: null, weight: null, capped: false,
    protein: null,
  };
  if (steps.underAge) return steps;
  const has = (value) => NEEDED[value].every((name) => there(body, name));
  if (has('kcal')) {
    const basal = 10 * body.weight + 6.25 * body.height - 5 * age + SEX[body.sex];
    const factor = Number((WORK[body.work] + SPORT[body.sport]).toFixed(2));
    const daily = basal * factor;
    let target = daily;
    if (direction === 'lose') target = Math.max(daily - Math.min(daily * 0.2, 500), basal);
    if (direction === 'gain') target = daily * 1.1;
    let kcal = rounded(target, 50);
    // Rounding down must not take it below the basal rate either.
    if (direction === 'lose' && kcal < basal) kcal = Math.ceil(basal / 50) * 50;
    Object.assign(steps, { basal, factor, daily, target, kcal });
  }
  if (has('protein')) {
    const perKg = body.sport === 'none' && age >= OLD ? PER_KG_OLD : PER_KG[body.sport];
    const most = BMI * (body.height / 100) ** 2;
    const weight = Math.min(body.weight, most);
    Object.assign(steps, { perKg, weight, capped: body.weight > most, protein: rounded(weight * perKg, 5) });
  }
  return steps;
}

/**
 * The daily goal as it counts: a number typed by hand wins for its field, else the calculated one.
 * `steps` is how it was calculated, null with the calculation switched off.
 * @param {Profile} profile @param {Date} now
 */
export function goalOf({ goal, body }, now) {
  const { direction } = goal;
  const steps = goal.auto ? calculate(body, direction, now) : null;
  const pick = (name) => (goal[name] > 0 ? goal[name] : steps?.[name] ?? null);
  return { kcal: pick('kcal'), protein: pick('protein'), direction, steps };
}
