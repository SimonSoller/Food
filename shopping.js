// The shopping list of a week (plan.md, chapter 7a): what to buy on which day, over both people and all meals.
import { normalize } from './foods.js';
import { inFridge } from './suggest.js';
import { entriesOf, SHELVES, shownWeek } from './week.js';

export const SHELF_NAMES = {
  produce: 'Obst und Gemüse', chilled: 'Kühlregal', frozen: 'Tiefkühl', bakery: 'Brot', dry: 'Vorrat', other: 'Sonstiges',
};
export const ASK_NAME = 'Habt ihr das noch?';
// Less than this is a pinch or a spoon.
const LITTLE = 5;

const number = (n, max) => n.toLocaleString('de-DE', { minimumFractionDigits: Math.min(1, max), maximumFractionDigits: max });

// „1,2 kg“ or „150 g“; `unit` 'ml' says a litre instead.
function weight(grams, unit, digits = 2) {
  const [small, large] = unit === 'ml' ? ['ml', 'l'] : ['g', 'kg'];
  return grams >= 1000 ? `${number(grams / 1000, digits)} ${large}` : `${grams} ${small}`;
}

/** What is to be bought of it: whole pieces, else a weight rounded up to 10, „etwas“ for a spoonful. */
export function amountOf(grams, { each, unit } = {}) {
  if (each > 0) {
    const pieces = Math.max(1, Math.ceil(grams / each - 1e-6));
    const total = Math.round(pieces * each);
    return `${pieces} Stück (${total >= 1000 ? weight(total, unit, 1) : weight(total, unit)})`;
  }
  return grams < LITTLE ? 'etwas' : weight(Math.ceil(grams / 10 - 1e-6) * 10, unit);
}

export const shoppingDays = (plan) => (plan.shopping.length ? plan.shopping : [plan.start]);

/** The next shopping day from `today` on, else the last one. */
export const nextShopping = (plan, today) => shoppingDays(plan).find((day) => day >= today) ?? shoppingDays(plan).at(-1);

// The latest shopping day on or before `day`, or strictly before it; where there is none, and for things that keep,
// the first.
const dayFor = (days, day, first, before = false) => (first ? days[0]
  : days.findLast((one) => (before ? one < day : one <= day)) ?? days[0]);

// Breakfast and lunch made on their own day are there before that day's shopping is done.
const early = ({ slot, cook, day }) => (slot === 'breakfast' || slot === 'lunch') && cook === day;

function goodsByItem(plan) {
  const found = new Map();
  for (const good of plan.goods) {
    for (const name of good.items ?? [good.name]) found.set(normalize(name), good);
  }
  // A thing of the same name as a good that lists others is that good too.
  for (const good of plan.goods) if (!found.has(normalize(good.name))) found.set(normalize(good.name), good);
  return found;
}

// Day -> name of the good -> { good, name, grams }.
function bought(plan) {
  const days = shoppingDays(plan);
  const goods = goodsByItem(plan);
  const lists = new Map(days.map((day) => [day, new Map()]));
  for (const entry of entriesOf(plan)) {
    for (const { id } of plan.people) {
      for (const item of entry.dish.portions[id]?.items ?? []) {
        const good = goods.get(normalize(item.name));
        const name = good?.name ?? item.name;
        const list = lists.get(dayFor(days, entry.cook, good?.first, early(entry)));
        const key = normalize(name);
        const line = list.get(key) ?? { good, name, grams: 0 };
        line.grams += item.grams * (good?.factor ?? 1);
        list.set(key, line);
      }
    }
  }
  return lists;
}

/**
 * The week whose list is shown: the chosen one, else the one with the earliest shopping day from today on (a new week
 * is shopped for while the old one still runs), else the one „Woche“ shows.
 */
export function weekToShop(weeks, today, chosen = null) {
  const picked = weeks.find((week) => week.plan.start === chosen);
  if (picked) return picked;
  const ahead = weeks.flatMap((week) => shoppingDays(week.plan).filter((day) => day >= today).map((day) => ({ week, day })));
  // Of two on the same day, the newer week.
  ahead.sort((a, b) => a.day.localeCompare(b.day) || b.week.plan.start.localeCompare(a.week.plan.start));
  return ahead[0]?.week ?? shownWeek(weeks, today);
}

/**
 * The rows of the list of one shopping day: goods, extras and own things. `ask`: usually there or in the person's
 * pantry. `key`: what a tick hangs on. Ticks of own things are in the thing itself.
 */
export function shoppingRows(week, day, pantry = []) {
  const { plan, ticked, own } = week;
  const days = shoppingDays(plan);
  const rows = [...bought(plan).get(day)?.entries() ?? []].map(([key, { good, name, grams }]) => ({
    key: `${day}|${key}`, name, amount: amountOf(grams, good), shelf: good?.shelf ?? 'other',
    ask: !!good?.home || inFridge({ name }, pantry),
  }));
  plan.extras.forEach((extra, i) => {
    if (dayFor(days, extra.day ?? days[0]) !== day) return;
    rows.push({
      key: `${day}|+${i}|${normalize(extra.name)}`, name: extra.name, amount: extra.amount ?? '', shelf: extra.shelf,
      ask: inFridge(extra, pantry),
    });
  });
  const mine = own.map((thing) => ({ key: thing.id, name: thing.name, amount: '', shelf: 'other', ask: false, own: true }));
  return [...rows, ...mine].map((row) => ({ ...row, done: row.own ? own.find((thing) => thing.id === row.key).done : !!ticked[row.key] }));
}

/** The rows by shelf, in the order of the shop, by name within; what to ask about last. Empty shelves are left out. */
export function shoppingGroups(rows) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'de');
  const groups = SHELVES.map((shelf) => ({
    key: shelf, title: SHELF_NAMES[shelf], rows: rows.filter((row) => !row.ask && row.shelf === shelf).sort(byName),
  }));
  groups.push({ key: 'ask', title: ASK_NAME, rows: rows.filter((row) => row.ask).sort(byName) });
  return groups.filter((group) => group.rows.length);
}

/** What is still open, as plain text by shelf; '' if nothing is. */
export function shoppingText(rows) {
  return shoppingGroups(rows.filter((row) => !row.done))
    .map(({ title, rows: open }) => [title, ...open.map((row) => `- ${row.name}${row.amount ? `: ${row.amount}` : ''}`)].join('\n'))
    .join('\n\n');
}
