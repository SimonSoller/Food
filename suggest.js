// Which dishes to suggest, without AI (plan.md, chapters 5 and 6).
import { addDays, dayKey } from './days.js';
import { excluded, stem, stems } from './diet.js';
import { sums } from './nutrition.js';

// Points per criterion.
const PER_COOK = 2;
const MAX_COOKS = 5;
const RATING = 10;
const AVAILABLE = 30; // all ingredients are there
const MUST_GO = 20; // per thing that has to go
const KCAL_FIT = 20;
const PROTEIN_FIT = 15;
const TIME_FIT = 10;
const TOO_SLOW = -20;
const RECENT = -25;

const RECENT_DAYS = 4;
const SLOW_MINUTES = 60;
// How much more a deviation from the slot's kcal weighs against the user's direction.
const AGAINST_DIRECTION = 2;
const MIN_AVAILABLE = 0.5;
const KNOWN_SHOWN = 2;
const SHOWN = 3;
const IDEAS_WANTED = 5;
const MUCH_PROTEIN = 20;

export { excluded };

/* What is there ---------------------------------------------------------------------------------------------- */

// Words that describe a food without making it another one.
const QUALIFIERS = new Set(stems('roh gekocht trocken getrocknet frisch rot rote gelb gelbe grun grune weiss weisse halb halbe '
  + 'klein kleine gross grosse gemischt g kg ml l dose etwas zehe'));

const SYNONYMS = new Map(Object.entries({
  mohre: 'karotte', naturjoghurt: 'joghurt', magerquark: 'quark', salatgurke: 'gurke', rinderhack: 'hackfleisch',
  rinderhackfleisch: 'hackfleisch', hahnchenbrust: 'hahnchen', hahnchenbrustfilet: 'hahnchen', basmatireis: 'reis',
  spaghetti: 'nudel', penne: 'nudel', vollkornnudeln: 'nudel', olivenol: 'ol', rapsol: 'ol', sonnenblumenol: 'ol',
  knoblauchzehe: 'knoblauch', dosentomaten: 'tomate',
  salz: 'gewurze', pfeffer: 'gewurze', currypulver: 'gewurze', paprikapulver: 'gewurze', kreuzkummel: 'gewurze',
  oregano: 'gewurze', chilipulver: 'gewurze', chiliflocken: 'gewurze', muskatnuss: 'gewurze', zimt: 'gewurze',
}).map(([from, to]) => [stem(from), stem(to)]));

const food = (name) => stems(name)
  .filter((word) => !QUALIFIERS.has(word) && !/^\d/.test(word))
  .map((word) => SYNONYMS.get(word) ?? word);

const sameFood = (a, b) => {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length > 0 && short.every((word) => long.includes(word));
};

/** Whether an ingredient is among the recognised or stored `names`. */
export function inFridge(item, names) {
  const wanted = food(item.name);
  return names.some((name) => sameFood(wanted, food(name)));
}

// Share of the ingredients that are there, or null if nothing was said about the fridge.
function availability(dish, ctx) {
  const fresh = [...(ctx.fridge ?? []), ...(ctx.mustGo ?? [])];
  if (!fresh.length || !dish.items.length) return null;
  const names = [...fresh, ...(ctx.pantry ?? [])];
  return dish.items.filter((item) => inFridge(item, names)).length / dish.items.length;
}

const usedUp = (dish, ctx) => (ctx.mustGo ?? []).filter((name) => dish.items.some((item) => inFridge(item, [name])));

/* Order ------------------------------------------------------------------------------------------------------ */

const record = (dish, ctx) => ctx.profile.dishes[dish.id] ?? {};

function kcalPoints(kcal, { slotKcal, direction }) {
  if (!(slotKcal > 0)) return 0;
  const deviation = (kcal - slotKcal) / slotKcal;
  const against = (direction === 'lose' && deviation > 0) || (direction === 'gain' && deviation < 0);
  return KCAL_FIT * Math.max(-1, 1 - 2 * Math.abs(deviation) * (against ? AGAINST_DIRECTION : 1));
}

function timePoints(minutes, maxMinutes) {
  if (!Number.isFinite(minutes)) return 0;
  if (maxMinutes) return minutes <= maxMinutes ? TIME_FIT : TOO_SLOW;
  return TIME_FIT * Math.max(0, 1 - minutes / SLOW_MINUTES);
}

/** Points of one dish; higher is better. Exclusions are not part of it. */
export function score(dish, ctx) {
  const { count = 0, rating = 0, last } = record(dish, ctx);
  const { kcal, protein } = sums(dish.items);
  const recent = last >= addDays(dayKey(ctx.now), -RECENT_DAYS);
  return PER_COOK * Math.min(count, MAX_COOKS)
    + RATING * Math.sign(rating)
    + AVAILABLE * (availability(dish, ctx) ?? 0)
    + MUST_GO * usedUp(dish, ctx).length
    + kcalPoints(kcal, ctx)
    + (ctx.restProtein > 0 ? PROTEIN_FIT * Math.min(1, protein / ctx.restProtein) : 0)
    + timePoints(dish.minutes, ctx.maxMinutes)
    + (recent ? RECENT : 0);
}

const allowed = (dish, ctx) => !excluded(dish, [...ctx.profile.dislikes, ...ctx.profile.intolerances]);

/** The dishes without the excluded ones, best first. */
export function rank(dishes, ctx) {
  return dishes.filter((dish) => allowed(dish, ctx))
    .map((dish) => ({ dish, points: score(dish, ctx) }))
    .sort((a, b) => b.points - a.points)
    .map(({ dish }) => dish);
}

// Worth showing: it has a name and ingredients, is not rejected, and most of it is there if the fridge is known.
const fits = (dish, ctx) => !!dish.name.trim() && dish.items.length > 0 && record(dish, ctx).rating !== -1
  && (availability(dish, ctx) ?? 1) >= MIN_AVAILABLE;

const isKnown = (dish, ctx) => {
  const { count = 0, rating = 0 } = record(dish, ctx);
  return dish.origin === 'own' || rating === 1 || count > 0;
};

/** Up to three dishes: two the user knows and one new, filled up from the other side if one is short. */
export function suggestions(dishes, ctx) {
  const fitting = rank(dishes, ctx).filter((dish) => fits(dish, ctx));
  const known = fitting.filter((dish) => isKnown(dish, ctx));
  const unknown = fitting.filter((dish) => !isKnown(dish, ctx));
  // Ideas come before starters never cooked; the order within each stays.
  const fresh = [...unknown.filter((dish) => dish.origin === 'idea'), ...unknown.filter((dish) => dish.origin !== 'idea')];
  const fromKnown = Math.min(known.length, Math.max(KNOWN_SHOWN, SHOWN - fresh.length));
  return [...known.slice(0, fromKnown), ...fresh.slice(0, SHOWN - fromKnown)];
}

/** Whether the stock of ideas should be filled up. */
export function needIdeas(dishes, ctx) {
  const ideas = rank(dishes, ctx).filter((dish) => dish.origin === 'idea' && !isKnown(dish, ctx) && fits(dish, ctx));
  return ideas.length < IDEAS_WANTED;
}

/** One German sentence why this dish fits. */
export function reasonFor(dish, ctx) {
  const urgent = usedUp(dish, ctx);
  if (urgent.length) return `Verbraucht, was weg muss: ${urgent.join(', ')}.`;
  if (dish.origin === 'idea' && dish.why) return dish.why;
  const there = availability(dish, ctx);
  if (there === 1) return 'Alles dafür ist da.';
  if (there >= MIN_AVAILABLE) return 'Das meiste ist schon da.';
  const { protein } = sums(dish.items);
  if (ctx.restProtein > 0 && protein >= MUCH_PROTEIN) return `Viel Eiweiß: etwa ${Math.round(protein)} g.`;
  return Number.isFinite(dish.minutes) ? `In etwa ${dish.minutes} Minuten fertig.` : 'Mal wieder etwas davon.';
}
