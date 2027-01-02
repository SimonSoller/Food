// Reads simple entries („250 g Magerquark, 2 Scheiben Mischbrot und eine Banane“) without any AI (plan.md, chapter 4).
// Nothing is guessed: a part that is not understood in full, has no weight for its unit or could mean two things
// makes the whole text unread, and the AI takes it.
import { normalize } from './foods.js';
import { hasValues } from './mine.js';
import { COUNTABLE, isCounted, MAX_GRAMS, tenth, weightOf } from './units.js';

const MAX_SEGMENTS = 30;
const FACTORS = { klein: 0.75, gross: 1.3 };
const SIZE = /^(klein|groß|gross)(?:e|er|es|en|em)?$/i;
const NUMBER_WORDS = {
  ein: 1, eine: 1, einen: 1, einem: 1, einer: 1, eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8,
  neun: 9, zehn: 10, elf: 11, zwölf: 12, eineinhalb: 1.5, anderthalb: 1.5,
};
const ARTICLE = /^ein(?:e|en|em|er|es)?$/i;
const HALF = /^halb(?:e|er|es|en|em)?$/i;
const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '1/2': 0.5, '1/4': 0.25, '3/4': 0.75 };
const GRAMS = { g: 1, gr: 1, gramm: 1, ml: 1, kg: 1000, l: 1000, liter: 1000 };
const UNIT_WORDS = {
  stück: 'Stück', stücke: 'Stück', stueck: 'Stück', stk: 'Stück', st: 'Stück', scheibe: 'Scheibe', scheiben: 'Scheibe',
  riegel: 'Riegel', kugel: 'Kugel', kugeln: 'Kugel', zehe: 'Zehe', zehen: 'Zehe', blatt: 'Blatt', blätter: 'Blatt',
  becher: 'Becher', dose: 'Dose', dosen: 'Dose', flasche: 'Flasche', flaschen: 'Flasche', fl: 'Flasche', glas: 'Glas',
  gläser: 'Glas', tasse: 'Tasse', tassen: 'Tasse', teller: 'Teller', schüssel: 'Schüssel', schüsseln: 'Schüssel',
  handvoll: 'Handvoll', el: 'EL', esslöffel: 'EL', essl: 'EL', tl: 'TL', teelöffel: 'TL', teel: 'TL', sprühstoß: 'Sprühstoß',
  sprühstöße: 'Sprühstoß', sprühstößen: 'Sprühstoß', sprühstoss: 'Sprühstoß', sprühstösse: 'Sprühstoß',
  sprühstössen: 'Sprühstoß', sprüher: 'Sprühstoß', sprühern: 'Sprühstoß', packung: 'Packung',
  packungen: 'Packung', pkg: 'Packung', pck: 'Packung', pack: 'Packung', portion: 'Portion', portionen: 'Portion',
  port: 'Portion',
};
// The decimal comma parts nothing. No lookbehind: Safari knows it only from 16.4.
const HELD = '\u0001';
const hold = (text) => text.replace(/(\d),(?=\d)/g, `$1${HELD}`);
const shown = (text) => text.replaceAll(HELD, ',');
// Commas and the like, „und“, and the space before the next amount in grams.
const SEPARATOR = /((?:\s*[,;+&\n]|\s+und(?=\s))+\s*|\s+(?=\d+(?:[\u0001.]\d+)?\s*(?:kg|g|ml)(?!\p{L})))/iu;

const number = (word) => {
  const lower = word.toLowerCase();
  if (Object.hasOwn(NUMBER_WORDS, lower)) return NUMBER_WORDS[lower];
  if (Object.hasOwn(FRACTIONS, lower)) return FRACTIONS[lower];
  const mixed = /^(\d+)([½¼¾])$/.exec(word);
  if (mixed) return Number(mixed[1]) + FRACTIONS[mixed[2]];
  return /^\d+(?:,\d+)?$/.test(word) ? Number(word.replace(',', '.')) : null;
};

// The number at the start of `words`, and how many of them it takes.
function leading(words) {
  const [first = '', second = ''] = words;
  if (HALF.test(first)) return { count: 0.5, used: 1 };
  if (ARTICLE.test(first) && HALF.test(second)) return { count: 0.5, used: 2 };
  const count = number(first);
  if (count === null) return { count: null, used: 0 };
  // „1 1/2“, „1 ½“
  if (/^\d+$/.test(first) && Object.hasOwn(FRACTIONS, second)) return { count: count + FRACTIONS[second], used: 2 };
  return { count, used: 1 };
}

const unitOf = (word) => {
  const lower = word.toLowerCase().replace(/\.$/, '');
  return Object.hasOwn(UNIT_WORDS, lower) ? UNIT_WORDS[lower] : null;
};

// The unit of an amount that names none.
function meant(units, counted) {
  if (!counted && units.Portion) return 'Portion';
  if (units.Stück) return 'Stück';
  if (!counted) return null;
  const others = COUNTABLE.filter((unit) => units[unit]);
  if (others.length) return others.length === 1 ? others[0] : null;
  // A dish or a drink: „2 Paella“ are two portions of it.
  return weightOf(units, 'Stück') ? 'Portion' : null;
}

/**
 * The parts of a text, or null unless every one of them is certain.
 * @param {string} text
 * @param {{ foods: { whole(name: string): object | null, find(name: string): object | null },
 *   mine?: Map<string, object> }} sources `mine`: byName() of the own foods
 * @returns {{ name: string, grams: number, count?: number, unit?: string }[] | null}
 */
export function parseSimple(text, { foods, mine = new Map() }) {
  // What a name means: the person's own food first, then the table.
  function lookup(name) {
    const personal = mine.get(normalize(name));
    if (personal) {
      const entry = foods.whole(personal.name);
      return hasValues(personal) || entry ? { name: personal.name, entry, own: personal } : null;
    }
    const entry = foods.whole(name);
    return entry && { name: entry.name, entry, own: mine.get(normalize(entry.name)) };
  }

  function inUnits(food, count, unit, factor) {
    const units = { ...food.entry?.units, ...food.own?.units };
    const chosen = unit ?? meant(units, count !== null);
    const amount = tenth((count ?? 1) * factor * 100) / 100;
    const each = chosen && weightOf(units, chosen);
    const grams = each ? tenth(amount * each) : 0;
    return grams > 0 && grams <= MAX_GRAMS && isCounted(amount, chosen)
      ? { name: food.name, grams, count: amount, unit: chosen } : null;
  }

  // „Skyr 200 g“, „Banane 1 Stück“: the amount behind the name, only with a unit, since a bare number there says too
  // little. A comma or the like between them may part two things: then nothing is certain.
  function behind(words) {
    const last = words.at(-1);
    const grams = Object.hasOwn(GRAMS, last.toLowerCase()) ? GRAMS[last.toLowerCase()] : null;
    const unit = grams ? null : unitOf(last);
    if (!grams && !unit) return null;
    // Two words are „1 1/2“.
    for (const length of [2, 1]) {
      const at = words.length - 1 - length;
      if (at < 1 || /[,;+&]$/.test(words[at - 1])) continue;
      const { count, used } = leading(words.slice(at, -1));
      const food = used === length && lookup(words.slice(0, at).join(' '));
      if (!food) continue;
      if (unit) return inUnits(food, count, unit, 1);
      const weight = tenth(count * grams);
      return weight > 0 && weight <= MAX_GRAMS ? { name: food.name, grams: weight } : null;
    }
    return null;
  }

  // „Dose Thunfisch“ may also be a name of the table („Thunfisch, Dose“), but in front of the food the word is the unit.
  function led(food, word) {
    const unit = unitOf(word ?? '');
    return unit && { ...food.entry?.units, ...food.own?.units }[unit] > 0 ? unit : null;
  }

  // One part: [number] [klein|groß] [unit] [klein|groß] name, or name number unit. At every step the rest as a whole
  // name comes first.
  function part(source) {
    const words = shown(source).trim().replace(/(\d)\s*(?=(?:kg|g|gr|ml|l|el|tl|stk)(?![\p{L}]))/giu, '$1 ').split(/\s+/);
    if (!words[0]) return null;
    const known = (from) => (from < words.length ? lookup(words.slice(from).join(' ')) : null);
    const alone = known(0);
    if (alone) return inUnits(alone, null, led(alone, words[0]), 1);
    const after = !source.includes('\n') && behind(words);
    if (after) return after;

    const { count, used } = leading(words);
    let at = used;
    const grams = GRAMS[(words[at] ?? '').toLowerCase()];
    if (grams) {
      const food = known(at + 1);
      const weight = tenth(count * grams);
      return food && count !== null && weight > 0 && weight <= MAX_GRAMS ? { name: food.name, grams: weight } : null;
    }
    let factor = null;
    let unit = null;
    let food = used ? known(at) : null;
    const size = () => {
      const found = factor === null && SIZE.exec(words[at] ?? '');
      if (!found) return false;
      factor = FACTORS[found[1].toLowerCase().replace('ß', 'ss')];
      at += 1;
      return true;
    };
    if (!food && size()) food = known(at);
    if (!food) {
      unit = unitOf(words[at] ?? '');
      if (unit) at += 1;
      else if (/^hand$/i.test(words[at] ?? '') && /^voll$/i.test(words[at + 1] ?? '')) {
        unit = 'Handvoll';
        at += 2;
      }
      if (unit) food = known(at);
      if (!food && size()) food = known(at);
    }
    return food ? inUnits(food, count, unit ?? led(food, words[at]), factor ?? 1) : null;
  }

  // „Käse, Gouda“ may be one food with its kind, or two: then nothing is certain.
  const readsAsOne = (first, second) => {
    const joined = `${first}, ${second}`;
    return !/^\s*[\d½¼¾]/.test(second) && !foods.whole(joined) && !!foods.find(joined);
  };

  const source = hold(String(text ?? '').trim()).replace(/[\s,;+&.!]+$/, '');
  // Segments at the even places, what parted them in between.
  const pieces = source.split(SEPARATOR);
  const count = (pieces.length + 1) / 2;
  if (!source || count > MAX_SEGMENTS) return null;
  const done = new Map();

  // The parts from segment `from` on; the longest first, so that a name with „und“ or a comma stays whole.
  function read(from, afterGrams) {
    if (from === count) return [];
    // A space alone parts two amounts only where both are in grams.
    const spaced = from > 0 && /^[^\S\n]+$/.test(pieces[from * 2 - 1]);
    if (spaced && !afterGrams) return null;
    const key = `${from}`;
    if (done.has(key)) return done.get(key);
    let result = null;
    for (let to = count - 1; to >= from && !result; to -= 1) {
      const span = pieces.slice(from * 2, to * 2 + 1).join('');
      const found = part(span);
      if (!found) continue;
      const next = pieces[to * 2 + 2];
      if (next !== undefined && pieces[to * 2 + 1].includes(',') && readsAsOne(found.name, shown(next))) continue;
      const rest = read(to + 1, !found.unit);
      if (rest) result = [found, ...rest];
    }
    done.set(key, result);
    return result;
  }
  return read(0, false);
}
