// Which dishes to suggest, without AI (plan.md, chapters 5 and 6).
import { addDays, dayKey } from './days.js';
import { normalize } from './foods.js';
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

/* Words ------------------------------------------------------------------------------------------------------ */

// Umlauts become the plain vowel, so that Nuss also finds Nüsse.
const words = (text) => normalize(String(text).toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u'))
  .split(' ').filter(Boolean);

// Cuts plural endings; what is left is still a part of the word.
function stem(word) {
  if (word === 'eier') return 'ei';
  let result = word;
  if (result.length > 4 && /(e|el|er)n$/.test(result)) result = result.slice(0, -1);
  if (result.length > 4 && result.endsWith('e')) result = result.slice(0, -1);
  return /[pw]s$/.test(result) ? result.slice(0, -1) : result;
}

const stems = (text) => words(text).map(stem);

/* Exclusions ------------------------------------------------------------------------------------------------- */

// Words that contain a term by chance.
const FALSE_FRIENDS = {
  nuss: /muskatnuss|butternuss/,
  reis: /preisel/,
  eis: /reis|preis/,
  lauch: /knoblauch/,
  wein: /schwein/,
  rind: /(zimt|brot|kase)rinde/,
  ei: /brei$|salbei$/,
};

const NOT_DAIRY = /^(kokos|soja|hafer|mandel|reis|cashew)(milch|sahne|joghurt|drink|cream)|butter(nuss|bohne|pilz)|(erdnuss|kakao)butter/;

const EGG = 'ei eigelb eiweiss eidotter eischnee mayonnaise majonase remoulade aioli';
const FISH = 'fisch lachs kabeljau forelle hering sardine sardelle anchovi makrele dorsch zander scholle pangasius '
  + 'matjes surimi barsch wels aal';
const NUTS = 'nuss mandel cashew pistazie pekan macadamia marzipan nougat pesto';
const DAIRY = 'milch laktose kase quark sahne joghurt butter skyr feta mozzarella parmesan gouda emmentaler ricotta '
  + 'mascarpone schmand fraiche kefir molke pesto';
const GLUTEN = 'weizen nudel spaghetti penne pasta lasagne gnocchi brot mehl couscous bulgur toast seitan dinkel roggen '
  + 'gerste griess semmel tortilla wrap sojasosse';
const PORK = 'schwein speck schinken salami bacon mett kassler wurst hackfleisch pancetta chorizo prosciutto guanciale '
  + 'gelatine';
const BEEF = 'rind hackfleisch rumpsteak roastbeef beef tafelspitz';
const CHICKEN = 'huhn hahnchen hendl poulet chicken geflugel';

// A term that names a kind of food stands for all of these.
const GROUPS = [
  { terms: 'pilz', members: 'pilz champignon pfifferling shiitake morchel egerling' },
  { terms: 'fisch', members: FISH },
  { terms: 'meeresfruchte', members: 'meeresfrucht garnele shrimp krabbe muschel tintenfisch calamari hummer krebs scampi' },
  { terms: 'nuss', members: NUTS },
  { terms: 'milch milchprodukte laktose', members: DAIRY, not: NOT_DAIRY },
  { terms: 'kase', members: 'kase feta mozzarella parmesan gouda emmentaler ricotta mascarpone' },
  { terms: 'gluten weizen', members: GLUTEN, not: /(reis|glas)nudel|(reis|mais|mandel|kokos|kartoffel)mehl|buchweizen|maistortilla|johannisbrot/ },
  { terms: 'ei', members: EGG },
  { terms: 'soja', members: 'soja tofu edamame tempeh miso' },
  { terms: 'schwein', members: PORK, not: /rinderhack|gehackt/ },
  { terms: 'rind', members: BEEF, not: /gehackt/ },
  { terms: 'fleisch', members: `fleisch lamm kalb steak gulasch ente pute hack ${PORK} ${BEEF} ${CHICKEN}`, not: /fruchtfleisch|gehackt|studenten|polenta/ },
  { terms: 'huhn hahnchen geflugel', members: CHICKEN },
].map(({ terms, members, not }) => ({ terms: stems(terms), members: [...new Set(stems(members))], not }));

// Short stems are only found at the start or the end of a word: „Ei“ is not in „Reis“ or „Fleisch“.
function contains(word, part) {
  if (FALSE_FRIENDS[part]?.test(word)) return false;
  if (part === 'ei') return /^(ei$|eier|eigelb|eiweiss|eidotter|eischnee)|(ei|eier)$/.test(word);
  if (part.length > 3) return word.includes(part);
  return new RegExp(`${part}(e|n|en|er|s)?$`).test(word);
}

function hits(nameWords, term) {
  const wanted = stems(term);
  if (!wanted.length) return false;
  const group = wanted.length === 1 ? GROUPS.find((g) => g.terms.includes(wanted[0])) : null;
  if (!group) return wanted.every((part) => nameWords.some((word) => contains(word, part)));
  return nameWords.some((word) => !group.not?.test(word)
    && [wanted[0], ...group.members].some((part) => contains(word, part)));
}

/** Whether a dish has something the user does not eat, by its name or an ingredient. */
export function excluded(dish, terms) {
  const names = [dish.name, ...dish.items.map((item) => item.name)].map(words);
  return terms.some((term) => names.some((name) => hits(name, term)));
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

// Worth showing: not rejected, and most of it is there if the fridge is known.
const fits = (dish, ctx) => record(dish, ctx).rating !== -1 && (availability(dish, ctx) ?? 1) >= MIN_AVAILABLE;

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
