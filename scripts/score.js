// How close an estimated meal comes to a reference (a „Fotofall“ of measure.js). Pure; the result holds numbers only.
import { sums } from '../nutrition.js';

const VALUES = ['kcal100', 'protein100', 'carbs100', 'fat100'];
// Not counted as too much: water, salt and spices. Cooking oil is told apart from the other extras.
const SEASONING = /^(?:(?:leitungs|mineral|trink)?wasser|(?:speise|meer|jod)?salz|(?:schwarzer |weißer )?pfeffer|salz (?:und|&) pfeffer|kräuter|paprikapulver|curry(?:pulver)?|oregano|basilikum|zimt)(?!\p{L})|gewürz(?!gurke)/iu;
const OIL = /öl(?!\p{L})|bratfett/iu;

const off = (value, wanted) => (wanted > 0 ? (value - wanted) / wanted : null);
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  if (!sorted.length) return null;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** One item per entry that matches it, each item at most once: [entry, item or undefined]. */
function pair(entries, items) {
  const left = [...items];
  return entries.map((entry) => {
    const wanted = new RegExp(entry.match, 'iu');
    const at = left.findIndex((item) => wanted.test(item.name));
    return [entry, at < 0 ? undefined : left.splice(at, 1)[0]];
  });
}

/**
 * @param {object[]} items resolved ingredients
 * @param {{ kcal: number, protein: number, parts: { match: string, grams: number }[], label?: object[] }} reference
 */
export function score(items, reference) {
  const total = sums(items);
  const found = pair(reference.parts, items).filter(([, item]) => item);
  const patterns = reference.parts.map((part) => new RegExp(part.match, 'iu'));
  const others = items.filter((item) => !patterns.some((pattern) => pattern.test(item.name))
    && !SEASONING.test(item.name));
  const packs = reference.label ?? [];
  return {
    kcal: total.kcal, protein: total.protein,
    kcalOff: off(total.kcal, reference.kcal), proteinOff: off(total.protein, reference.protein),
    found: found.length, parts: reference.parts.length,
    extra: others.filter((item) => !OIL.test(item.name)).length,
    oil: others.some((item) => OIL.test(item.name)),
    gramsOff: median(found.map(([part, item]) => Math.abs(off(item.grams, part.grams)))),
    labels: pair(packs, items).reduce((sum, [pack, item]) => sum
      + (item ? VALUES.filter((key) => item[key] === pack[key]).length : 0), 0),
    labelsOf: VALUES.length * packs.length,
  };
}
