// A dish or a meal handed to somebody who uses Food too, as a message for the share sheet (plan.md, chapter 7): German
// text that is read back where the meals are typed in. It holds the name, the ingredients of one portion, how many
// portions and the day of cooking, and nothing else. What is read is foreign text.
import { readItem } from './backup.js';
import { sums } from './nutrition.js';
import { portionsText } from './prepared.js';

const HEAD = 'Essen aus Food:';
const END = 'Zum Eintragen ganz kopieren';
const VALUES = ['kcal100', 'protein100', 'carbs100', 'fat100'];
const MAX_CHARS = 20_000;
const MAX_NAME = 300;
const MAX_ITEMS = 200;
const MAX_PORTIONS = 1_000;

// Characters a messenger may slip in unseen.
const UNSEEN = /[\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const BULLETS = /^[\s•·‣◦●○▪*>–—-]+/;

const RECOGNISED = /Essen aus Food:|\d+ Zutat(?:en)? für 1 Portion \(|Zum Eintragen ganz kopieren und in Food/;
const FIRST = /Essen aus Food: ?(.*?) ?1 Portion: (?:[\d.]+|\?) kcal, (?:[\d.]+|\?) g Eiweiß/;
const SECOND = /^ ?(?:([\d⅛¼⅜½⅝¾⅞,.]+) Portion(?:en)?(?:, gekocht am (\d\d)\.(\d\d)\.(\d{4}))? ?)?(\d{1,3}) Zutat(?:en)? für 1 Portion \([^)]*\) ?:/;
const VALUE = ' ?([\\d.,]+|\\?) ?';
const AMOUNT = `: ?([\\d.,]+) ?g ?\\(${[VALUE, VALUE, VALUE, VALUE].join('\\|')}\\)`;
const FRACTIONS = '⅛¼⅜½⅝¾⅞';

const clean = (name) => String(name).replace(UNSEEN, '').replace(/\s+/g, ' ').replace(/\|/g, '/').replace(BULLETS, '').trim()
  .slice(0, MAX_NAME);
const written = (n) => (Number.isFinite(n) ? String(Math.round(n * 10) / 10).replace('.', ',') : '?');
const date = (day) => day.split('-').reverse().join('.');

/**
 * The name a meal is shared under. Without a name of its own a meal is called by what was typed: then its ingredients
 * name it, so that nothing typed gets out.
 * @param {{ name: string, input: string, named?: true, items: { name: string }[] }} meal
 */
export function shareName({ name, input, named, items }) {
  const typed = !named && (!name || name === input || name === 'Foto' || name === 'Aufnahme');
  return typed ? items.map((item) => item.name).join(', ').slice(0, 80) : name;
}

/**
 * The message. `items` are those of one portion; `portions`: how many are given.
 * @param {{ name: string, items: object[], portions?: number, cookedAt?: string | null }} dish
 */
export function writeShared({ name, items, portions = 1, cookedAt = null }) {
  const sum = sums(items);
  const total = (key, value) => (items.every((item) => Number.isFinite(item[key])) ? String(Math.round(value)) : '?');
  const given = portions !== 1 || cookedAt;
  return [
    `${HEAD} ${clean(name) || 'Ohne Namen'}`,
    `1 Portion: ${total('kcal100', sum.kcal)} kcal, ${total('protein100', sum.protein)} g Eiweiß`,
    ...(given ? [`${portionsText(portions)}${cookedAt ? `, gekocht am ${date(cookedAt)}` : ''}`] : []),
    `${items.length} ${items.length === 1 ? 'Zutat' : 'Zutaten'} für 1 Portion (in Klammern je 100 g: kcal, Eiweiß, Kohlenhydrate, Fett):`,
    ...items.map((item) => `• ${clean(item.name) || 'Zutat'}: ${written(item.grams)} g (${VALUES.map((key) => written(item[key])).join(' | ')})`),
    `${END} und in Food bei „Was hast du gegessen?“ einfügen.`,
  ].join('\n');
}

const decimal = (text) => (/^\d+([.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN);

function portionsOf(text) {
  if (text === undefined) return 1;
  const eighths = FRACTIONS.indexOf(text.slice(-1)) + 1;
  if (!eighths) return decimal(text);
  const whole = text.slice(0, -1);
  return (whole ? decimal(whole) : 0) + eighths / 8;
}

const realDay = (day) => !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day);

function readItems(body) {
  const items = [];
  const amount = new RegExp(AMOUNT, 'g');
  let end = 0;
  for (let found = amount.exec(body); found; found = amount.exec(body)) {
    const [, grams, ...values] = found;
    const name = body.slice(end, found.index).replace(BULLETS, '').trim();
    end = amount.lastIndex;
    // A line that was damaged runs into the next name.
    if (!name || name.includes('|') || name.length > MAX_NAME || items.length >= MAX_ITEMS) return null;
    const numbers = Object.fromEntries(VALUES.map((key, i) => [key, values[i] === '?' ? null : decimal(values[i])]));
    const item = readItem({
      name, grams: decimal(grams), ...numbers, from: 'shared',
      ...((numbers.kcal100 === null || numbers.protein100 === null) && { unsure: true }),
    });
    if (!item) return null;
    items.push(item);
  }
  return body.slice(end).replace(BULLETS, '') ? null : items;
}

const unreadable = () => ({ error: true });

/**
 * Reads a pasted text. Null if it is no shared message; `error` if it is one that cannot be read as a whole.
 * @returns {null | { error: true } | { shared: { name: string, portions: number, cookedAt: string | null,
 *   items: object[] } }}
 */
export function readShared(text) {
  if (typeof text !== 'string') return null;
  // Quoted lines; all white space, also a lost line break, is one space.
  const flat = text.slice(0, MAX_CHARS).replace(UNSEEN, '').replace(/^[ \t>]+/gm, '').replace(/\s+/g, ' ');
  if (!RECOGNISED.test(flat)) return null;
  const first = FIRST.exec(flat);
  if (text.length > MAX_CHARS || !first) return unreadable();
  const rest = flat.slice(first.index + first[0].length);
  const second = SECOND.exec(rest);
  if (!second) return unreadable();
  const [head, amount, dd, mm, yyyy, count] = second;
  const end = rest.indexOf(END, head.length);
  if (end < 0) return unreadable();
  const name = first[1].replace(BULLETS, '').trim();
  const portions = portionsOf(amount);
  const cookedAt = yyyy ? `${yyyy}-${mm}-${dd}` : null;
  const items = readItems(rest.slice(head.length, end));
  if (!name || name.length > MAX_NAME || !(portions > 0 && portions <= MAX_PORTIONS)
    || (cookedAt && !realDay(cookedAt)) || !items?.length || items.length !== Number(count)) return unreadable();
  return { shared: { name, portions, cookedAt, items } };
}
