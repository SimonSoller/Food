// Lookup in the food table (data/foods.json). A wrong match silently falsifies calories, while a missing one only
// falls back to the AI's value: so nothing here matches part of a name.

const UMLAUTS = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
const ADJECTIVE = /^(roh|trocken|ungekocht|gekocht|gegart|hartgekocht|weichgekocht|gebraten|gebacken|gegrillt|geraeuchert|geroestet|getrocknet|geschmort|gesalzen|gesuesst|ungesuesst|frisch|rot|gruen|gelb|weiss|schwarz|braun|suess)(?:e|er|es|en|em)?$/;
const STATES = { trocken: 'roh', ungekocht: 'roh', gegart: 'gekocht', hartgekocht: 'gekocht', weichgekocht: 'gekocht' };
// Plurals that change more than the ending; also as the end of a compound (Walnüsse, Spiegeleier).
const PLURALS = [['eiern', 'ei'], ['eier', 'ei'], ['aepfel', 'apfel'], ['nuesse', 'nuss'], ['wuerste', 'wurst'], ['saefte', 'saft'], ['kloesse', 'kloss']];
// Stems of words that add nothing when something else is left ("Joghurt natur", "Vollkornbrot, Scheibe").
const FILLERS = new Set(['natur', 'pur', 'fett', 'ganz', 'scheib', 'stueck', 'festkochend', 'mehligkochend']);
// States that may be dropped where the table does not tell them apart. Any other state (dried, smoked, roasted …)
// is another food. Raw ones leave the values as they are; cooked ones need expected calories that fit closely.
const RAW_STATES = new Set(['roh', 'frisch']);
const COOKED_STATES = new Set(['gekocht', 'gebraten', 'gebacken', 'gegrillt', 'geschmort']);
const NEUTRAL_STATES = new Set(['gesalzen']);
const OTHER_STATES = new Set(['geraeuchert', 'geroestet', 'getrocknet', 'gesuesst', 'ungesuesst']);
const isState = (word) => [RAW_STATES, COOKED_STATES, NEUTRAL_STATES, OTHER_STATES].some((set) => set.has(word));
const CLOSE_KCAL_DEVIATION = 0.15;
// How far apart the values of one name may be to count as alike: the highest kcal in percent of the lowest, protein in g per 100 g.
const ALIKE_KCAL_PERCENT = 115;
const ALIKE_PROTEIN = 3;
const PERCENT = /^\s*\d+(?:[.,]\d+)?\s*%(?:\s*fett)?(?:\s*i\.?\s*tr\.?)?\s*$/i;
// Commas except the decimal one, and brackets. No lookbehind: Safari knows it only from 16.4.
const DECIMAL_COMMA = /(\d),(?=\d)/g;
const HELD = '\u0001';
const parted = (name) => name.replace(DECIMAL_COMMA, `$1${HELD}`).split(/[,()]/).map((part) => part.replaceAll(HELD, ','));
// A part that only names the kind ("Käse, Gouda"), with what the other part then has to be.
const CHEESE = /käse|gouda|edamer|emmentaler|gruyère|cheddar|tilsiter|parmesan|mozzarella|brie|camembert|feta|halloumi|gorgonzola|mascarpone|ricotta/i;
const HEADINGS = {
  Käse: (entry) => CHEESE.test(entry.name),
  Fisch: (entry) => entry.group === 'protein' && !CHEESE.test(entry.name),
  Fleisch: (entry) => entry.group === 'protein' && !CHEESE.test(entry.name),
  Wurst: (entry) => entry.group === 'protein' && !CHEESE.test(entry.name),
  Obst: (entry) => entry.group === 'side',
  Gemüse: (entry) => entry.group === 'veg',
  Nüsse: (entry) => entry.group === 'side',
};
// Shortest head noun, and least that a compound adds to it ("Dosentomaten" is a kind of "Tomaten").
const MIN_HEAD = 3;
// The state after the comma of a name ("Lachs, roh") also counts behind each alias ("Lachsfilet, roh").
const STATE = /, (roh|trocken|gekocht|gebraten|gebacken|geschmort|geräuchert|getrocknet|tiefgekühlt|Dose|Glas)$/;
// A match this far from the expected calories is another food or state (cocoa powder is not the drink): both limits
// must be passed, so that small values are not rejected for their ratio, nor large ones for their difference.
const MAX_KCAL_DIFFERENCE = 100;
const MAX_KCAL_FACTOR = 2;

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
const HEADING_KEYS = new Map(Object.entries(HEADINGS).map(([word, fits]) => [keyOf(wordsOf(word)), fits]));
const stemsOf = (text) => wordsOf(text).map(stem);
// The food itself: a name without state, filler and figures.
const baseOf = (stems) => stems.filter((word) => !isState(word) && !FILLERS.has(word) && !/^\d+$/.test(word));
const statesOf = (entry) => stemsOf(entry.name).filter(isState);
const isKindOf = (words, head) => words.some((word) => head.some((end) => end.length >= MIN_HEAD
  && word.length >= end.length + MIN_HEAD && word.endsWith(end)));

const isFar = (kcal, hint) => Math.abs(kcal - hint) > MAX_KCAL_DIFFERENCE
  && Math.max(kcal, hint) > MAX_KCAL_FACTOR * Math.min(kcal, hint);

/**
 * @param {import('./types.js').Food[]} entries
 * @returns {{ find(name: string, kcalHint?: number): object|null, whole(name: string): object|null,
 *   has(name: string): boolean, group(name: string): string|null, search(text: string, limit?: number): object[] }}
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

  // Foods that the table tells apart by a state or by a percentage.
  const stated = new Set();
  const graded = new Set();
  for (const entry of entries) {
    const keys = [entry.name, ...entry.aliases].map((text) => keyOf(baseOf(stemsOf(text))));
    if (statesOf(entry).length) keys.forEach((key) => stated.add(key));
    if (entry.name.includes('%')) keys.forEach((key) => graded.add(key));
  }

  // All entries some words may mean: the one with this name, else all that share this alias.
  function lookup(words) {
    const key = keyOf(words);
    const named = names.get(key);
    return named ? [named] : aliases.get(key) ?? [];
  }

  function exact(words) {
    const found = lookup(words);
    if (found.length) return found;
    const rest = words.filter((word) => !FILLERS.has(stem(word)));
    return rest.length && rest.length < words.length ? lookup(rest) : [];
  }

  // Which of `found` is still meant with these states; `close`: only if the expected calories fit closely.
  function inState(found, bases, states) {
    let left = found;
    let close = false;
    for (const state of states) {
      const same = left.filter((entry) => statesOf(entry).includes(state));
      if (same.length) {
        left = same;
      } else if (RAW_STATES.has(state)) {
        left = left.filter((entry) => !statesOf(entry).length);
      } else {
        const toldApart = bases.some((key) => stated.has(key)) || left.some((entry) => statesOf(entry).length);
        if (toldApart || OTHER_STATES.has(state)) left = [];
        else close ||= COOKED_STATES.has(state);
      }
    }
    return { found: left, close };
  }

  // "Öl, Pflanzenöl", "Käse (Gouda)", "Nudeln (Penne), gekocht": every part has to name the same food.
  function fromParts(text) {
    const parts = [];
    const states = [];
    let percent = false;
    for (const part of parted(text)) {
      if (PERCENT.test(part)) {
        percent = true;
        continue;
      }
      const words = wordsOf(part);
      let found = exact(words);
      let stems = words.map(stem);
      if (!found.length) {
        const core = words.filter((word) => !isState(stem(word)) && !FILLERS.has(stem(word)));
        states.push(...stems.filter(isState));
        if (!core.length) continue;
        found = exact(core);
        stems = core.map(stem);
        if (!found.length && !HEADING_KEYS.has(keyOf(core))) return { found: [] };
      }
      parts.push({ found, stems, key: keyOf(baseOf(stems)) });
    }
    if (!parts.length) return { found: [] };

    const headings = parts.filter((part) => HEADING_KEYS.has(part.key));
    const others = parts.filter((part) => !HEADING_KEYS.has(part.key));
    let [first, ...rest] = others.length ? others : parts;
    let { found } = first;
    if (others.length) found = found.filter((entry) => headings.every((part) => HEADING_KEYS.get(part.key)(entry)));
    for (const part of rest) {
      const shared = found.filter((entry) => part.found.includes(entry));
      if (shared.length) found = shared;
      else if (part.found.length === 1 && isKindOf(part.stems, first.stems)) [first, found] = [part, part.found];
      else if (!(found.length === 1 && isKindOf(first.stems, part.stems))) return { found: [] };
    }
    const bases = parts.map((part) => part.key);
    const result = inState(found, bases, states);
    if (percent) {
      if (bases.some((key) => graded.has(key))) return { found: [] };
      result.close = true;
    }
    return result;
  }

  // The exact name first, then without its states, then part by part.
  function candidates(name) {
    const text = String(name);
    const words = wordsOf(text);
    const found = exact(words);
    if (found.length) return { found };
    const core = words.filter((word) => !isState(stem(word)));
    if (core.length < words.length) {
      const bare = exact(core);
      if (bare.length) return inState(bare, [keyOf(baseOf(core.map(stem)))], words.map(stem).filter(isState));
    }
    return fromParts(text);
  }

  // Variants of one name (an egg raw or boiled) whose values hardly differ, so that it makes no difference which is taken.
  function alike(found) {
    const kcal = found.map((entry) => entry.kcal100);
    const protein = found.map((entry) => entry.protein100);
    return Math.max(...kcal) * 100 <= Math.min(...kcal) * ALIKE_KCAL_PERCENT
      && Math.round((Math.max(...protein) - Math.min(...protein)) * 10) <= ALIKE_PROTEIN * 10;
  }

  // Whole names only, for entries without the AI: nothing is read part by part. Of several foods the first of the table
  // is taken where they are alike, else none.
  function whole(name) {
    const words = wordsOf(name);
    let found = lookup(words);
    if (!found.length) {
      // „Brot, Scheibe“ is an amount, not a name: those two are not passed over here.
      const rest = words.filter((word) => !FILLERS.has(stem(word)) || ['scheib', 'stueck'].includes(stem(word)));
      if (rest.length && rest.length < words.length) found = lookup(rest);
    }
    let close = false;
    if (!found.length) {
      const core = words.filter((word) => !isState(stem(word)));
      if (core.length < words.length) {
        ({ found, close } = inState(lookup(core), [keyOf(baseOf(core.map(stem)))], words.map(stem).filter(isState)));
      }
    }
    return found.length && !close && alike(found) ? found[0] : null;
  }

  function find(name, kcalHint) {
    const { found, close } = candidates(name);
    if (!Number.isFinite(kcalHint)) return found.length === 1 && !close ? found[0] : null;
    if (!found.length) return null;
    const off = (entry) => Math.abs(entry.kcal100 - kcalHint);
    const best = found.reduce((closest, entry) => (off(entry) < off(closest) ? entry : closest));
    if (close && off(best) > CLOSE_KCAL_DEVIATION * best.kcal100) return null;
    return isFar(best.kcal100, kcalHint) ? null : best;
  }

  function group(name) {
    const groups = new Set(candidates(name).found.map((entry) => entry.group));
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

  // Whether some entry has this whole name or alias, even if several do.
  const has = (name) => exact(wordsOf(name)).length > 0 || !!whole(name);

  /** Every entry a name may mean. */
  const matches = (name) => candidates(name).found;

  return { find, whole, has, group, search, matches };
}
