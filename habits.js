// What the person's own entries tell about a new one (plan.md, chapter 4): the amount they usually have of a food when
// they name none, and whether two texts name the same meal.
import { normalize } from './foods.js';

export const USUAL_DAYS = 90;
export const USUAL_LAST = 10; // the newest amounts that are looked at …
export const USUAL_MIN = 3; // … and how many it takes
const NEAR = 0.3; // two thirds of them lie this close to the median
const DAY_MS = 86_400_000;

const SEPARATORS = /^(und|mit|plus|dazu|sowie)$/;
// Words that change what another part means: such a text is only ever taken as it stands.
const UNSURE = /^(ohne|kein(e|en|em|er|es)?|nicht|statt|anstatt|oder|aber|nur|je|jeweils|davon|ausser)$/;
const ARTICLE = /^ein(e|en|em|er|es)?$/;
const NUMBER = /\d|[½¼¾]|^(ein(e|en|em|er|es|s)?|zwei|drei|vier|fuenf|sechs|sieben|acht|neun|zehn|elf|zwoelf|eineinhalb|anderthalb|halb(e|er|es|en|em)?|viertel)$/;
const UNIT = /^(g|gr|gramm|kg|ml|cl|l|liter|el|tl|essloeffel|teeloeffel|stk|st|stuecke?|scheiben?|becher|glas|glaeser|tassen?|teller|schuesseln?|portion(en)?|port|handvoll|hand|voll|dosen?|flaschen?|packung(en)?|pck|pkg|pack|riegel|kugeln?|zehen?|blatt|blaetter|spruehstoss|spruehstoesse|sprueher|prozent)$/;
const VAGUE = /^(klein|gross|mittel)(e|er|es|en|em)?$|^(etwas|wenig|viel|bisschen|paar|mehr|kaum|reichlich|ganz)$/;
// Words that alone name no food: a state belongs to the piece before or after it, and which one is open.
const STATE = /^(roh|trocken|gekocht|gebraten|gebacken|gegrillt|getrocknet|geraeuchert|frisch|warm|kalt|fett)(e|er|es|en|em)?$/;

// A number of grams or millilitres, as normalised words.
const WEIGHT = /(\d|komma\d+) ?(g|gr|gramm|kg|ml|cl|l|liter)( |$)/;

const isAmount = (word) => NUMBER.test(word) || UNIT.test(word) || VAGUE.test(word);

// The pieces of a text, each with its words as typed. Decimal commas part nothing (no lookbehind: iOS 15.4).
function piecesOf(text) {
  const held = String(text ?? '').normalize('NFC').replace(/(\d)[.,](?=\d)/g, '$1komma').replace(/%/g, ' prozent ');
  const pieces = [[]];
  for (const chunk of held.split(/([,;+&\n]|\.(?=\s|$))/)) {
    if (/^[,;+&\n.]$/.test(chunk)) pieces.push([]);
    else {
      for (const word of chunk.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean)) {
        if (SEPARATORS.test(normalize(word))) pieces.push([]);
        else pieces.at(-1).push({ word, plain: normalize(word) });
      }
    }
  }
  return pieces.filter((piece) => piece.length);
}

/**
 * The same for texts that name the same pieces with the same amounts in any order („Müsli mit Milch“, „Milch und
 * Müsli“; „ein Kaffee“, „Kaffee“); null where the order may matter.
 */
export function similarKey(text) {
  const keys = [];
  for (const piece of piecesOf(text)) {
    const words = piece.map(({ plain }) => plain);
    if (words.some((word) => UNSURE.test(word))) return null;
    if (ARTICLE.test(words[0])) words.shift();
    if (!words.some((word) => !isAmount(word) && !STATE.test(word))) return null;
    keys.push(words.join(' '));
  }
  return keys.length ? keys.sort().join('|') : null;
}

// Which food a name means: the person's own, else the entry of the table (raw and cooked are two), else the name.
function identity(name, kcal100, { foods, mine }) {
  const own = mine?.get(normalize(name));
  if (own) return `mine:${normalize(own.name)}`;
  const entry = foods?.find(name, kcal100 ?? undefined);
  return entry ? `table:${entry.name}` : `name:${normalize(name)}`;
}

// The names a text gives, each with whether an amount stands with it (`amount`), and a number (`digit`).
function namesIn(text) {
  const found = [];
  for (const piece of piecesOf(text)) {
    const name = piece.filter(({ plain }) => !isAmount(plain)).map(({ word }) => word).join(' ');
    const amount = piece.some(({ plain }) => isAmount(plain));
    const digit = piece.some(({ plain }) => /\d|[½¼¾]/.test(plain));
    const weight = WEIGHT.test(piece.map(({ plain }) => plain).join(' '));
    // „Reis, 200 g“: an amount on its own belongs to what stands before it.
    if (name) found.push({ name, amount, digit, weight });
    else if (found.length) {
      const last = found.at(-1);
      Object.assign(last, { amount: true, digit: last.digit || digit, weight: last.weight || weight });
    }
  }
  return found;
}

// The piece of the text that names this ingredient, or undefined: an ingredient of a dish has none.
function namedBy(names, item, sources) {
  const wanted = identity(item.name, item.kcal100, sources);
  const own = [item.name, item.name.split(/,(?!\d)/)[0]].map(normalize);
  return names.find(({ name }) => own.includes(normalize(name)) || identity(name, item.kcal100, sources) === wanted);
}

/**
 * The amount this person usually has of the food of `item` (grams as eaten, portion included), or null. Only amounts
 * count that somebody said, typed or changed: assumed ones would confirm themselves.
 */
export function usualGrams(item, meals, sources, now = Date.now()) {
  const wanted = identity(item.name, item.kcal100, sources);
  const amounts = [];
  const recent = meals.filter((meal) => meal.state !== 'waiting' && !['prepared', 'shared', 'planned'].includes(meal.source)
    && now - Date.parse(meal.at) <= USUAL_DAYS * DAY_MS).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  for (const meal of recent) {
    if (amounts.length >= USUAL_LAST) break;
    let names;
    const found = meal.items.find((other) => {
      if (other.assumed === true || identity(other.name, other.kcal100, sources) !== wanted) return false;
      // Without a flag only what is certain: entered by hand, or a number typed for it.
      if (other.assumed === false || meal.source === 'hand') return true;
      names ??= namesIn(meal.input);
      return !!namedBy(names, other, sources)?.digit;
    });
    if (found) amounts.push(found.grams * meal.portion);
  }
  if (amounts.length < USUAL_MIN) return null;
  amounts.sort((a, b) => a - b);
  const half = amounts.length / 2;
  const median = (amounts[Math.ceil(half) - 1] + amounts[Math.floor(half)]) / 2;
  const near = amounts.filter((grams) => Math.abs(grams - median) <= median * NEAR).length;
  if (near * 3 < amounts.length * 2) return null;
  return median < 10 ? Math.round(median * 10) / 10 : Math.round(median);
}

/**
 * Which piece of `text` gives the grams or millilitres of an ingredient: a function from an ingredient to a number that
 * is the same for ingredients the same piece names, or -1.
 * @returns {(item: { name: string, kcal100?: number | null }) => number}
 */
export function weightNamed(text, sources) {
  // „200 g gekochte Nudeln“ names the noodles.
  const pieces = namesIn(text).filter((piece) => piece.weight).map(({ name }) => ({
    name, bare: name.split(' ').filter((word) => !STATE.test(normalize(word))).join(' '),
  }));
  const bare = pieces.map((piece) => ({ name: piece.bare }));
  return (item) => {
    const found = namedBy(pieces, item, sources);
    if (found) return pieces.indexOf(found);
    const other = namedBy(bare, item, sources);
    return other ? bare.indexOf(other) : -1;
  };
}

// What the AI assumed, without what it said of the replaced foods, and then what the app took instead.
function note(assumption, replaced) {
  const base = (name) => name.split(/,(?!\d)/)[0];
  const gone = replaced.map(({ name }) => normalize(base(name)));
  const kept = String(assumption ?? '').replace(/(\d),(?=\d)/g, '$1\u0001').split(/[,;]/)
    .map((part) => part.replaceAll('\u0001', ',').replace(/\s*angenommen\.?/i, '').trim())
    .filter((part) => part && !gone.some((name) => ` ${normalize(part)} `.includes(` ${name} `)));
  const usual = replaced.map(({ name, grams }) => `${String(grams).replace('.', ',')} g ${base(name)}`);
  return [`${usual.join(', ')}, wie sonst`, kept.join(', ')].filter(Boolean).join('; ');
}

/**
 * The ingredients of a new meal with the usual amount where `text` names a food without one and the amount was only
 * assumed. `simple`: the entry was read without the AI, so every amount that the text does not give is assumed.
 * @returns {{ items: object[], assumption: string }}
 */
export function withUsual({ items, text, assumption = '', simple = false }, meals, sources, now = Date.now()) {
  const names = namesIn(text);
  const replaced = [];
  const next = items.map((item) => {
    const named = namedBy(names, item, sources);
    let { assumed } = item;
    if (named?.digit) assumed = false;
    else if (simple && named) assumed = !named.amount;
    const flagged = assumed === undefined ? item : { ...item, assumed };
    const grams = assumed === true && named && !named.amount && usualGrams(item, meals, sources, now);
    if (!grams) return flagged;
    const { count, unit, weighed, seen, ...rest } = flagged;
    replaced.push({ name: item.name, grams });
    return { ...rest, grams, assumed: true, usual: true };
  });
  return { items: next, assumption: replaced.length ? note(assumption, replaced) : assumption };
}
