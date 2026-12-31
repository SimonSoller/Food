// Which dishes to suggest, without AI (plan.md, chapters 5 and 6).
import { addDays, dayKey } from './days.js';
import { excluded, notEaten, stem, stems } from './diet.js';
import { normalize } from './foods.js';
import { KEEP_DAYS } from './fridge.js';
import { sums } from './nutrition.js';
import { groupOf } from './portions.js';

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
// The same main ingredient as eaten lately: less than „muss weg“ (20) and than a full fridge over a half one (15).
const SAME_MAIN = -12;
// Days before today whose meals count for that.
const MAIN_DAYS = 2;
// Less protein from one ingredient does not make it the main one (cheese sprinkled over, egg in a coating).
const MAIN_PROTEIN = 8;
// How many points another dish may lack to stand in for the third of the same kind.
const AS_GOOD = 10;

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

/* The main ingredient ---------------------------------------------------------------------------------------- */

// On the normalized name (no umlauts). The first that matches counts.
const PROTEINS = [
  ['soja', /tofu|soja(schnetzel|hack|geschnetzel)|tempeh|seitan|veg(an|etarisch)/],
  ['fisch', /fisch|lachs(?!schinken)|thun|kabeljau|forelle|garnele|makrele|hering|matjes|sardine|surimi|muschel/],
  ['gefluegel', /haehnchen|hahn|huhn|huehn|pute|gefluegel|chicken|entenbrust/],
  ['fleisch', /fleisch|hack|rind|schwein|gulasch|schnitzel|steak|kalb|lamm|wurst|schinken|speck|salami|kassler|kasseler|bacon/],
  ['linsen', /linse/],
  ['kichererbsen', /kichererbse|falafel|hummus/],
  ['bohnen', /bohne/],
  ['ei', /^(ei|eier)\b|ruehrei|spiegelei|omelett/],
  ['quark', /quark|skyr|huettenkaese|joghurt/],
  ['kaese', /kaese|feta|gouda|mozzarella|parmesan|halloumi|paneer|emmentaler|camembert/],
];
const SIDES = [
  ['nudeln', /nudel|spaghetti|penne|pasta|tortellini|spaetzle|gnocchi/],
  ['reis', /reis(?!ig)|risotto/],
  ['kartoffeln', /kartoffel|pommes/],
  ['getreide', /couscous|bulgur|quinoa/],
  ['brot', /brot|broetchen|tortilla|toast|wrap/],
  ['hafer', /hafer|muesli|porridge/],
];
const NO_FOODS = { group: () => null };

const kindOf = (kinds, name) => kinds.find(([, pattern]) => pattern.test(normalize(name)))?.[0];

/** What a dish or meal is mainly made of ('fisch', 'linsen', 'nudeln', …), or null. */
export function mainOf(items, foods = NO_FOODS) {
  const heaviest = (list, weight) => list.reduce((best, entry) => (!best || weight(entry) > weight(best) ? entry : best), null);
  const proteins = items
    .filter((item) => item.grams * (item.protein100 ?? 0) / 100 >= MAIN_PROTEIN && groupOf(item, foods) === 'protein')
    .map((item) => ({ item, kind: kindOf(PROTEINS, item.name) }))
    .filter(({ kind }) => kind);
  const protein = heaviest(proteins, ({ item }) => item.grams * item.protein100);
  if (protein) return protein.kind;
  const sides = items.map((item) => ({ item, kind: kindOf(SIDES, item.name) })).filter(({ kind }) => kind);
  return heaviest(sides, ({ item }) => item.grams * (item.kcal100 ?? 0))?.kind ?? null;
}

/** The main ingredients of what was eaten today and on the two days before. */
export function recentMains(meals, now, foods = NO_FOODS) {
  const from = addDays(dayKey(now), -MAIN_DAYS);
  const eaten = meals.filter((meal) => meal.state !== 'waiting' && dayKey(meal.at) >= from && dayKey(meal.at) <= dayKey(now));
  return [...new Set(eaten.map((meal) => mainOf(meal.items, foods)).filter(Boolean))];
}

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

// How much the fridge list is believed: the older its newest thing, the less.
const trust = (ctx) => Math.max(0, 1 - (ctx.fridgeAge ?? 0) / KEEP_DAYS);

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
  // Cooked ahead it is eaten on some later day: what was eaten lately says nothing then.
  const sameMain = !ctx.prep && ctx.recentMains?.includes(mainOf(dish.items, ctx.foods));
  return PER_COOK * Math.min(count, MAX_COOKS)
    + RATING * Math.sign(rating)
    + AVAILABLE * (availability(dish, ctx) ?? 0) * trust(ctx)
    + MUST_GO * usedUp(dish, ctx).length
    + kcalPoints(kcal, ctx)
    + (ctx.restProtein > 0 ? PROTEIN_FIT * Math.min(1, protein / ctx.restProtein) : 0)
    + timePoints(dish.minutes, ctx.maxMinutes)
    + (recent ? RECENT : 0)
    + (sameMain ? SAME_MAIN : 0);
}

const allowed = (dish, ctx) => !excluded(dish, notEaten(ctx.profile));

/** The dishes without the excluded ones, best first. */
export function rank(dishes, ctx) {
  return dishes.filter((dish) => allowed(dish, ctx))
    .map((dish) => ({ dish, points: score(dish, ctx) }))
    .sort((a, b) => b.points - a.points)
    .map(({ dish }) => dish);
}

// Worth showing: it has a name and ingredients, is not rejected, and most of it is there if the fridge is known. A
// list of earlier days only orders: it hides nothing.
const fits = (dish, ctx) => !!dish.name.trim() && dish.items.length > 0 && record(dish, ctx).rating !== -1
  && (trust(ctx) < 1 || (availability(dish, ctx) ?? 1) >= MIN_AVAILABLE);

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
  const chosen = [...known.slice(0, fromKnown), ...fresh.slice(0, SHOWN - fromKnown)];
  return varied(chosen, known, fresh, ctx);
}

// Three of the same main ingredient: one makes way for an equally good other one of its side, the last first.
function varied(chosen, known, fresh, ctx) {
  const main = (dish) => mainOf(dish.items, ctx.foods);
  const first = chosen.length === SHOWN ? main(chosen[0]) : null;
  if (!first || chosen.some((dish) => main(dish) !== first)) return chosen;
  for (let i = chosen.length - 1; i >= 0; i -= 1) {
    const least = score(chosen[i], ctx) - AS_GOOD;
    const other = (isKnown(chosen[i], ctx) ? known : fresh)
      .find((dish) => !chosen.includes(dish) && main(dish) !== first && score(dish, ctx) >= least);
    if (other) return chosen.map((dish, j) => (j === i ? other : dish));
  }
  return chosen;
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
