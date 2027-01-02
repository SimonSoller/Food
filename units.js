// Amounts in units („2 Scheiben“): their names, and how many grams they are (plan.md, chapter 4). The AI and the
// person say the amount, the app computes the grams.
import { countText } from './prepared.js';

/** The units a food may have a weight for, in this order; `Portion` is what is meant when no amount is said. */
export const UNITS = ['Stück', 'Scheibe', 'Riegel', 'Kugel', 'Zehe', 'Blatt', 'Becher', 'Dose', 'Flasche', 'Glas', 'Tasse',
  'Teller', 'Schüssel', 'Handvoll', 'EL', 'TL', 'Sprühstoß', 'Packung', 'Portion'];

const PLURALS = {
  Scheibe: 'Scheiben', Kugel: 'Kugeln', Zehe: 'Zehen', Blatt: 'Blätter', Dose: 'Dosen', Flasche: 'Flaschen', Glas: 'Gläser',
  Tasse: 'Tassen', Schüssel: 'Schüsseln', Sprühstoß: 'Sprühstöße', Packung: 'Packungen', Portion: 'Portionen',
};

export const MAX_COUNT = 100;
export const MAX_GRAMS = 5000;

/** Whether this is an amount in one of the units. */
export const isCounted = (count, unit) => Number.isFinite(count) && count > 0 && count <= MAX_COUNT && UNITS.includes(unit);

/** „Scheibe“ or „Scheiben“; up to one it is one. */
export const unitName = (unit, count) => (count > 1 ? PLURALS[unit] ?? unit : unit);

/** „2 Scheiben“, „¾ Portion“; '' for an ingredient that has no amount in units. */
export const amountText = ({ count, unit }) => (isCounted(count, unit) ? `${countText(count)} ${unitName(unit, count)}` : '');

export const tenth = (grams) => Math.round(grams * 10) / 10;

const MIN_PRINTED = 0.5; // grams of one piece

/** Whether a weight said to be read from a pack can be one: a counted amount of pieces that weigh something. */
export const printable = ({ grams, count, unit }) => isCounted(count, unit) && grams <= MAX_GRAMS
  && grams / count >= MIN_PRINTED;

// Where one unit can stand in for another.
const PIECES = ['Scheibe', 'Riegel', 'Kugel'];
/** The units of which one is one thing. */
export const COUNTABLE = [...PIECES, 'Zehe', 'Blatt'];
const VESSELS = { Becher: 250, Tasse: 200, Glas: 250 };
const PLATES = { Teller: 'Schüssel', Schüssel: 'Teller' };
const MEAL_SIZED = 100; // a portion this heavy without pieces is a dish or a drink
const APART = 2.5; // a stand-in this many times off the estimate is not believed

/**
 * The grams of one `unit` of a food with these weights, also where only a related one is known; else undefined.
 * @param {Record<string, number>} units
 */
export function weightOf(units, unit) {
  if (units[unit] > 0) return units[unit];
  if (unit === 'Stück') {
    const pieces = PIECES.filter((other) => units[other] > 0);
    if (pieces.length === 1) return units[pieces[0]];
    return !COUNTABLE.some((other) => units[other] > 0) && units.Portion >= MEAL_SIZED ? units.Portion : undefined;
  }
  if (Object.hasOwn(PLATES, unit)) return units[PLATES[unit]] || units.Portion || undefined;
  if (Object.hasOwn(VESSELS, unit) && Object.keys(VESSELS).some((other) => units[other] > 0)) return VESSELS[unit];
  return undefined;
}

/**
 * The grams of an ingredient: the own weight of this food and unit, else a weight read from a pack (`weighed`, then
 * `grams` is it, and the answer says so), else an estimate made from the picture (`seen`, likewise; never for a
 * spray), else the weight of the table (or of a unit that
 * stands in for it, weightOf()), else the estimate `grams` (which for the unit „g“ is the amount itself). Nonsense,
 * and a stand-in that is far from the estimate (a „Schüssel“ of milk that is a whole portion), fall back to the
 * estimate, without a unit.
 * @param {{ grams: number, count?: number, unit?: string, weighed?: boolean, seen?: boolean }} raw
 * @param {{ units?: object } | null | undefined} own the person's food of this name
 * @param {{ units?: object } | null | undefined} food the entry of the table
 * @returns {{ grams: number, count?: number, unit?: string, weighed?: true, seen?: true }}
 */
export function measure({ grams, count, unit, weighed: read, seen }, own, food) {
  if (!isCounted(count, unit)) return { grams };
  if (read === true && printable({ grams, count, unit }) && !(own?.units?.[unit] > 0)) {
    return { grams, count, unit, weighed: true };
  }
  if (seen === true && unit !== 'Sprühstoß' && printable({ grams, count, unit }) && !(own?.units?.[unit] > 0)) {
    return { grams, count, unit, seen: true };
  }
  const units = { ...food?.units, ...own?.units };
  const each = weightOf(units, unit);
  const weighed = each > 0 ? tenth(count * each) : grams;
  const doubted = !(units[unit] > 0) && grams > 0 && (weighed > grams * APART || grams > weighed * APART);
  if (doubted) return { grams };
  return weighed > 0 && weighed <= MAX_GRAMS ? { grams: weighed, count, unit } : { grams };
}
