// What the food table could learn from this person (plan.md, chapter 4, "Tabelle verbessern"): the ingredients it does
// not know, the changes made by hand or by the check (a small log), and the text made of both. Nothing in the text says
// when something was eaten, in which meal, or what was typed about it. Also the product worth a photo of its pack.
import { normalize } from './foods.js';
import { findMine } from './mine.js';
import { packsOf } from './packs.js';
import { amountText, tenth } from './units.js';

export const MAX_LOG = 200;
const MAX_LINES = 40; // of the unknown ingredients
const OFTEN = 3; // meals
const NOTABLE = 0.05; // a smaller change by the check is another guess, not a correction
const LOGGED = ['ai', 'table', 'label'];

const values = ({ grams, kcal100, protein100 }) => ({ grams, kcal100: kcal100 ?? null, protein100: protein100 ?? null });
const same = (a, b) => a.grams === b.grams && a.kcal100 === b.kcal100 && a.protein100 === b.protein100;
const amount = ({ count, unit }) => (unit ? { count, unit } : {});
const entry = (kind, ref, item, before, after) => ({ kind, ref, name: item.name, ...amount(item), before, after });
const isOf = (change, kind, ref, name) => change.kind === kind && change.ref === ref
  && (name === undefined || normalize(change.name) === normalize(name));
const kept = (log) => log.slice(-MAX_LOG);

/**
 * A change by hand of one ingredient of the meal `ref`. Repeated changes are one entry, from the first values to the
 * last; changed back, there is none.
 */
export function noteChange(log, ref, before, after) {
  const known = log.find((change) => isOf(change, 'hand', ref, before.name));
  if (!known) {
    return LOGGED.includes(before.from) && !same(values(before), values(after))
      ? kept([...log, entry('hand', ref, before, values(before), values(after))]) : log;
  }
  if (same(known.before, values(after))) return log.filter((change) => change !== known);
  return log.map((change) => (change === known ? { ...known, after: values(after) } : change));
}

/** „Nur diesmal“: the change of this ingredient says nothing. */
export const forgetChange = (log, ref, name) => log.filter((change) => !isOf(change, 'hand', ref, name));

const far = (a, b) => Math.abs(a - b) > NOTABLE * Math.abs(a);

/** What the check changed visibly in this meal (`review.before` holds the old ingredients). */
export function noteCheck(log, meal) {
  const left = [...meal.items];
  const found = [];
  for (const before of meal.review.before.items) {
    const at = left.findIndex((item) => normalize(item.name) === normalize(before.name));
    const after = at < 0 ? null : left.splice(at, 1)[0];
    if (before.from === 'mine' || after?.from === 'mine') continue;
    if (after && !far(before.grams, after.grams) && !far(before.kcal100 ?? 0, after.kcal100 ?? 0)) continue;
    found.push(entry('check', meal.id, after ?? before, values(before), after && values(after)));
  }
  for (const item of left) if (item.from !== 'mine') found.push(entry('check', meal.id, item, null, values(item)));
  return found.length ? kept([...forgetCheck(log, meal.id), ...found]) : log;
}

/** „Rückgängig“ of the check. */
export const forgetCheck = (log, ref) => (log.some((change) => isOf(change, 'check', ref))
  ? log.filter((change) => !isOf(change, 'check', ref)) : log);

// Copies and portions of one pot say nothing new, and the food of somebody else nothing about this person's.
const counts = (meal) => !meal.again && !['prepared', 'shared', 'planned'].includes(meal.source) && meal.state !== 'waiting';

// The ingredients that neither the table nor the own foods know by their whole name, with the meals they are in.
function unknown(meals, foods, mine) {
  const found = new Map();
  const known = new Map();
  for (const meal of [...meals].filter(counts).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
    for (const item of meal.items) {
      const key = normalize(item.name);
      if (!key || item.from === 'mine') continue;
      if (!known.has(key)) known.set(key, foods.has(item.name) || !!findMine(mine, item.name));
      if (known.get(key)) continue;
      const seen = found.get(key) ?? { key, name: item.name, items: [], meals: new Set() };
      seen.name = item.name; // as it was written last
      seen.items.push(item);
      seen.meals.add(meal.id);
      found.set(key, seen);
    }
  }
  return [...found.values()];
}

/**
 * The one product worth a photo of its pack: in at least three meals, unknown, not put off for good, and not in a meal
 * that is being estimated. Null without one.
 * @param {object[]} meals
 * @param {{ foods: { has(name: string): boolean }, mine: object[], dismissed?: string[], pending?: string[] }} options
 *   `pending`: ids of meals something is being asked about
 */
export function frequentProduct(meals, { foods, mine, dismissed = [], pending = [] }) {
  const busy = meals.filter((meal) => meal.state === 'waiting' || pending.includes(meal.id))
    .map((meal) => ` ${[meal.input, ...meal.items.map((item) => item.name)].map(normalize).join(' , ')} `);
  // What can be remembered from a photo already taken is offered by its own card.
  const offered = new Set(meals.flatMap((meal) => packsOf(meal, { mine })).map(({ key }) => key));
  const often = unknown(meals, foods, mine).filter(({ key, meals: of }) => of.size >= OFTEN
    && !offered.has(key) && !dismissed.includes(key) && !busy.some((text) => text.includes(` ${key} `)));
  // The most frequent, then the one seen last.
  often.reverse().sort((a, b) => b.meals.size - a.meals.size);
  return often[0]?.name ?? null;
}

const number = (value) => String(tenth(value)).replace('.', ',');
const kcal = (value) => `${Math.round(value)} kcal/100 g`;

function median(list) {
  const sorted = [...list].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

// The usual weight of the unit it is mostly counted in, else of what is eaten at once.
function usual(items) {
  const units = new Map();
  for (const item of items) {
    if (item.unit && item.count > 0) units.set(item.unit, [...units.get(item.unit) ?? [], item.grams / item.count]);
  }
  const [unit, each] = [...units].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  return `${number(median(each ?? items.map((item) => item.grams)))} g je ${unit ?? 'Portion'}`;
}

// Where its values came from, the last time it had some.
function source(name, items, foods) {
  const pack = items.filter((item) => item.from === 'label' && Number.isFinite(item.kcal100)).map((item) => item.kcal100);
  if (pack.length) return `Packung: ${kcal(median(pack))}`;
  const ai = items.filter((item) => item.from === 'ai' && Number.isFinite(item.kcal100)).map((item) => item.kcal100);
  if (ai.length) return `KI: ${kcal(median(ai))}`;
  const last = [...items].reverse().find((item) => Number.isFinite(item.kcal100));
  if (!last) return 'ohne Werte';
  if (last.from !== 'table') return `von Hand: ${kcal(last.kcal100)}`;
  const taken = foods.find(name, last.kcal100);
  return `gerechnet als ${taken ? `„${taken.name}“` : 'ähnlicher Eintrag'} (${kcal(last.kcal100)})`;
}

const state = ({ grams, kcal100 }) => [`${number(grams)} g`, kcal100 !== null && kcal(kcal100)].filter(Boolean).join(', ');

// „90 g → 120 g, 250 → 200 kcal/100 g“: only what differs.
function difference({ before, after }) {
  if (!before) return `neu, ${state(after)}`;
  if (!after) return `entfernt, vorher ${state(before)}`;
  const told = (value) => (value === null ? '?' : number(value));
  return [
    before.grams !== after.grams && `${number(before.grams)} g → ${number(after.grams)} g`,
    before.kcal100 !== after.kcal100 && `${told(before.kcal100)} → ${told(after.kcal100)} kcal/100 g`,
    before.protein100 !== after.protein100 && `Eiweiß ${told(before.protein100)} → ${told(after.protein100)} g/100 g`,
  ].filter(Boolean).join(', ');
}

// Equal lines are one, with how often.
function changes(log, kind) {
  const found = new Map();
  for (const change of log.filter((one) => one.kind === kind)) {
    const counted = amountText(change);
    const name = counted ? `${change.name} (${counted})` : change.name;
    const detail = difference(change);
    const line = found.get(`${name}: ${detail}`) ?? { name, detail, times: 0 };
    found.set(`${name}: ${detail}`, { ...line, times: line.times + 1 });
  }
  return [...found.values()].map(({ name, detail, times }) => ({
    name, detail: times > 1 ? `${detail} (${times}×)` : detail,
  }));
}

/**
 * The lines of „Tabelle verbessern“ in three groups, each line with a key; groups without lines are left out.
 * @returns {{ title: string, lines: { key: string, name: string, detail: string }[] }[]}
 */
export function tableReport({ meals, corrections, foods, mine }) {
  const missing = unknown(meals, foods, mine)
    .sort((a, b) => b.meals.size - a.meals.size || a.name.localeCompare(b.name, 'de'))
    .slice(0, MAX_LINES)
    .map(({ name, items, meals: of }) => ({ name, detail: `${of.size}×, ${usual(items)}, ${source(name, items, foods)}` }));
  return [
    ['Fehlt in der Tabelle', missing],
    ['Von dir berichtigt', changes(corrections, 'hand')],
    ['Von der Nachprüfung geändert', changes(corrections, 'check')],
  ].filter(([, lines]) => lines.length).map(([title, lines], group) => ({
    title, lines: lines.map((line, i) => ({ key: `${group}-${i}`, ...line })),
  }));
}

/** The text to send, without the lines whose keys are in `without`; '' if none is left. */
export function reportText(groups, without = new Set()) {
  const parts = groups.map(({ title, lines }) => ({ title, lines: lines.filter(({ key }) => !without.has(key)) }))
    .filter(({ lines }) => lines.length)
    .map(({ title, lines }) => [title, ...lines.map(({ name, detail }) => `- ${name}: ${detail}`)].join('\n'));
  return parts.length ? ['Food: Tabelle verbessern', ...parts].join('\n\n') : '';
}
