// Lookup in the food table (data/foods.json). A wrong match silently falsifies calories, while a missing one only
// falls back to the AI's value: so nothing here matches part of a name.

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
const ADJECTIVE = /^(roh|trocken|ungekocht|gekocht|gegart|hartgekocht|weichgekocht|gebraten|gebacken|gegrillt|geraeuchert|geroestet|getrocknet|geschmort|gesalzen|gesuesst|ungesuesst|frisch|rot|gruen|gelb|weiss|schwarz|braun|suess)(?:e|er|es|en|em)?$/;
const STATES = { trocken: 'roh', ungekocht: 'roh', gegart: 'gekocht', hartgekocht: 'gekocht', weichgekocht: 'gekocht' };
// Plurals that change more than the ending; also as the end of a compound (Walnüsse, Spiegeleier).
const PLURALS = [['eiern', 'ei'], ['eier', 'ei'], ['aepfel', 'apfel'], ['nuesse', 'nuss'], ['wuerste', 'wurst'], ['saefte', 'saft'], ['kloesse', 'kloss']];
// Words that add nothing when something else is left ("Joghurt natur", "Milch 1,5 % Fett").
const FILLERS = new Set(['natur', 'pur', 'fett']);
// In "Käse (Gouda)" the word outside the brackets only names the kind.
const CATEGORIES = ['Käse', 'Fisch', 'Fleisch', 'Wurst', 'Brot', 'Obst', 'Gemüse', 'Nüsse'];
// The state after the comma of a name ("Lachs, roh") also counts behind each alias ("Lachsfilet, roh").
const STATE = /, (roh|trocken|gekocht|gebraten|gebacken|geschmort|geräuchert|getrocknet|tiefgekühlt|Dose|Glas)$/;
// A match this far from the expected calories is another food or state (cocoa powder is not the drink): both limits
// must be passed, so that small values are not rejected for their ratio, nor large ones for their difference.
const MAX_KCAL_DIFFERENCE = 100;
const MAX_KCAL_FACTOR = 2;
const AMOUNT = /(\d+(?:,\d+)?)\s*(kg|g|ml)(?!\p{L})/giu;
const SEPARATORS = /(?:\s*(?:,|;|\+|&|\n|\bund\b))+\s*$/i;

/** Lower case, umlauts and ß folded, accents dropped, punctuation to single spaces. */
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[äöüß]/g, (letter) => UMLAUTS[letter])
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// One form for singular and plural and for inflected adjectives. It need not be a word, only be the same on both sides.
function stem(word) {
  const adjective = ADJECTIVE.exec(word);
  if (adjective) return STATES[adjective[1]] ?? adjective[1];
  for (const [plural, singular] of PLURALS) {
    if (word.endsWith(plural)) return word.slice(0, -plural.length) + singular;
  }
  const single = word.length > 3 && /[elr]n$/.test(word) ? word.slice(0, -1) : word;
  return single.length > 2 && single.endsWith('e') ? single.slice(0, -1) : single;
}

// Stemmed words in a fixed order, so that "gekochter Reis" equals "Reis, gekocht".
const keyOf = (words) => words.map(stem).sort().join(' ');
const wordsOf = (text) => normalize(text).split(' ').filter(Boolean);
const CATEGORY_KEYS = new Set(CATEGORIES.map((word) => keyOf(wordsOf(word))));

const isFar = (kcal, hint) => Math.abs(kcal - hint) > MAX_KCAL_DIFFERENCE
  && Math.max(kcal, hint) > MAX_KCAL_FACTOR * Math.min(kcal, hint);

/**
 * @param {import('./types.js').Food[]} entries
 * @returns {{ find(name: string, kcalHint?: number): object|null, group(name: string): string|null,
 *   search(text: string, limit?: number): object[] }}
 */
export function createFoods(entries) {
  const names = new Map();
  const aliases = new Map();
  for (const entry of entries) {
    names.set(keyOf(wordsOf(entry.name)), entry);
    const state = STATE.exec(entry.name)?.[1];
    for (const alias of entry.aliases) {
      for (const text of state ? [alias, `${alias} ${state}`] : [alias]) {
        const key = keyOf(wordsOf(text));
        const list = aliases.get(key) ?? [];
        if (!list.includes(entry)) aliases.set(key, [...list, entry]);
      }
    }
  }
  const searchable = entries.map((entry) => ({
    entry, name: normalize(entry.name), aliases: entry.aliases.map(normalize),
  }));

  // All entries a text may mean: the one with this name, else all that share this alias.
  function lookup(words) {
    const key = keyOf(words);
    const named = names.get(key);
    return named ? [named] : aliases.get(key) ?? [];
  }

  function candidates(text) {
    const words = wordsOf(text);
    let found = lookup(words);
    if (found.length) return found;
    const rest = words.filter((word) => !FILLERS.has(word));
    if (rest.length && rest.length < words.length) found = lookup(rest);
    if (found.length) return found;
    const brackets = /^([^()]*)\(([^()]*)\)([^()]*)$/.exec(String(text));
    if (!brackets) return [];
    const outside = `${brackets[1]} ${brackets[3]}`;
    if (CATEGORY_KEYS.has(keyOf(wordsOf(outside)))) return lookup(wordsOf(brackets[2]));
    if (CATEGORY_KEYS.has(keyOf(wordsOf(brackets[2])))) return lookup(wordsOf(outside));
    return [];
  }

  function find(name, kcalHint) {
    const found = candidates(name);
    if (!Number.isFinite(kcalHint)) return found.length === 1 ? found[0] : null;
    if (!found.length) return null;
    const off = (entry) => Math.abs(entry.kcal100 - kcalHint);
    const best = found.reduce((closest, entry) => (off(entry) < off(closest) ? entry : closest));
    return isFar(best.kcal100, kcalHint) ? null : best;
  }

  function group(name) {
    const groups = new Set(candidates(name).map((entry) => entry.group));
    return groups.size === 1 ? [...groups][0] : null;
  }

  function search(text, limit = 8) {
    const query = normalize(text);
    if (!query) return [];
    const rank = ({ name, aliases: others }) => {
      if (name.startsWith(query)) return 0;
      if (others.some((alias) => alias.startsWith(query))) return 1;
      return [name, ...others].some((value) => ` ${value}`.includes(` ${query}`)) ? 2 : null;
    };
    return searchable
      .map((item) => ({ item, rank: rank(item) }))
      .filter((hit) => hit.rank !== null)
      .sort((a, b) => a.rank - b.rank || a.item.name.length - b.item.name.length)
      .slice(0, limit)
      .map((hit) => hit.item.entry);
  }

  return { find, group, search };
}

/**
 * Reads exact amounts ("250 g Magerquark und 0,2 kg Reis, gekocht") without any AI.
 * @returns {{ entry: object, grams: number }[]|null} null unless every part has an amount and one certain food
 */
export function parseExact(text, foods) {
  const source = String(text ?? '').replace(/[\s.!]+$/, '');
  const amounts = [...source.matchAll(AMOUNT)];
  if (!amounts.length || source.slice(0, amounts[0].index).trim()) return null;
  const parts = amounts.map((amount, i) => {
    const next = amounts[i + 1];
    let name = source.slice(amount.index + amount[0].length, next?.index);
    if (next) name = name.replace(SEPARATORS, '');
    const grams = Number(amount[1].replace(',', '.')) * (amount[2].toLowerCase() === 'kg' ? 1000 : 1);
    const entry = foods.find(name);
    return entry && grams > 0 ? { entry, grams } : null;
  });
  return parts.every(Boolean) ? parts : null;
}
