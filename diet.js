// What somebody does not eat, found by the names of a dish and its ingredients (plan.md, chapter 6). It errs on
// the side of excluding: a dish that usually contains something counts as containing it.
import { normalize } from './foods.js';

/** The words of a text; umlauts become the plain vowel, so that Nuss also finds Nüsse. */
export const words = (text) => normalize(String(text).toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u'))
  .split(' ').filter(Boolean);

/** Cuts plural endings; what is left is still a part of the word. */
export function stem(word) {
  if (word === 'eier') return 'ei';
  let result = word;
  if (result.length > 4 && /(e|el|er)n$/.test(result)) result = result.slice(0, -1);
  if (result.length > 4 && result.endsWith('e')) result = result.slice(0, -1);
  return /[pw]s$/.test(result) ? result.slice(0, -1) : result;
}

export const stems = (text) => words(text).map(stem);

/* Kinds of food ---------------------------------------------------------------------------------------------- */

// All patterns see names as `words` leaves them: „Hähnchen“ is „hahnchen“, „Soße“ is „sosse“.
const any = (...parts) => new RegExp(parts.join('|'));
// Cut out of a name before it is searched.
const cut = (...parts) => new RegExp(parts.join('|'), 'g');

const ICE = '(vanille|schoko|schokoladen|erdbeer|joghurt|sahne|milch|speise|frucht|nuss|stracciatella)eis\\b|eiscreme|\\beis\\b';
const BAKED = 'keks|platzchen|cookie|kuchen|torte|stollen|muffin|brownie|waffel|donut|doughnut|berliner|krapfen|schnecke|'
  + 'palatschinken';
const PATTY = 'frikadelle|bulette|pflanzerl|kuchle|hacksteak|klopse';
const HAM_PIZZA = 'pizza (salami|hawaii|speciale|prosciutto|schinken)|toast hawaii';
// Meatless dishes that carry the name of a meat dish.
const MEATLESS = '(gemuse|tofu|soja|bohnen|linsen|sellerie|blumenkohl|kartoffel|kurbis|pilz|spinat|kase)'
  + '(burger|steak|schnitzel|gulasch|bolognese|lasagne|ravioli|maultasche\\w*|wurst\\w*)'
  // With a hyphen, which `words` turns into a space. Only for the sauce: „Käse-Wurst-Salat“ has sausage.
  + '|(linsen|soja|tofu|gemuse) bolognese';
const NO_MEAT = /vegan|vegetarisch|veggie/;
const NO_ANIMAL = /vegan/;
const POULTRY = 'huhn|hahnchen|hendl|poulet|chicken|geflugel';

/**
 * `has` finds the kind in a name, `not` is cut out first, and a name matching `unless` is free of it.
 * @type {Record<string, { has: RegExp, not?: RegExp, unless?: RegExp }>}
 */
const KINDS = {
  mushroom: { has: any('pilz', 'champignon', 'pfifferling', 'shiitake', 'morchel', 'egerling', 'funghi') },
  fish: {
    has: any('pollack', 'heilbutt', 'dorade', 'steinbutt', 'karpfen', 'seeteufel', 'fisch', 'lachs', 'kabeljau', 'forelle',
      'hering', 'sardine', 'sardelle', 'anchovi', 'makrele', 'dorsch', 'zander', 'scholle', 'pangasius', 'matjes', 'surimi',
      'barsch', '\\bwels', '\\baal', 'tonno', 'sushi', 'kaviar', 'worcester'),
    not: cut('lachsschinken'),
    unless: NO_MEAT,
  },
  seafood: {
    has: any('prawn', 'oktopus', 'pulpo', 'sepia', 'meeresfrucht', 'garnele', 'shrimp', 'scampi', 'krabbe', 'krebs',
      'hummer', 'languste', 'muschel', 'tintenfisch', 'calamar', 'kalmar', 'auster(?!npilz)', 'surimi'),
    unless: NO_MEAT,
  },
  nut: {
    has: any('krokant', 'nuss', 'mandel', 'cashew', 'pistazie', 'pekan', 'macadamia', 'pinienkern', 'marzipan', 'nougat',
      'nutella', 'schokoaufstrich', 'praline', 'pesto', 'studentenfutter', 'musli', 'granola', 'riegel', 'stollen',
      'brownie', 'satay', '\\bflips', '\\bsate'),
    not: cut('genuss\\w*', 'muskatnuss', 'butternuss\\w*'),
  },
  peanut: { has: any('erdnuss', 'studentenfutter', 'nussmischung', 'satay', '\\bflips', '\\bsate') },
  sesame: {
    has: any('gomasio', 'halva', 'sesam', 'tahin', 'hummus', 'falafel', 'kornerbrot', 'mit kornern', 'saatenbrot',
      'mehrkornbrot', 'fladenbrot', 'burger', 'doner(?!fleisch)', 'sushi'),
  },
  celery: {
    has: any('sellerie', 'suppe', 'eintopf', 'bruh', 'minestrone', 'bolognese', 'hackfleischsosse', 'lasagne', 'risotto'),
  },
  mustard: {
    has: any('senf', 'mayo', 'majonase', 'remoulade', 'barbecue', 'bbq', 'grillsosse', 'kartoffelsalat', 'fleischsalat',
      'pommes weiss', PATTY.replace('|klopse', '')),
  },
  soy: {
    has: any('teriyaki', 'soja', 'tofu', 'edamame', 'tempeh', '\\bmiso', 'eiweissbrot', 'proteinbrot', 'sushi',
      'fruhlingsroll', '(vegetarisch|vegan)\\w* (wurstchen|wiener|schnitzel)'),
    not: cut('sojasprossen'),
  },
  milk: {
    has: any('pecorino', 'paneer', 'burrata', 'raclette', 'appenzeller', 'gruyere', 'tiramisu', 'quiche', 'hollandaise',
      'panna cotta', 'milch', 'laktose', 'kase', 'sahne', 'quark', 'joghurt', 'jogurt', 'skyr', 'butter', 'feta',
      'mozzarella', 'parmesan', 'parmigiano', 'grana padano', 'gouda', 'edamer', 'emmentaler', 'cheddar', 'chester',
      '\\bbrie\\b', 'camembert', 'halloumi', 'gorgonzola', 'ricotta', 'mascarpone', 'cottage', 'harzer', 'schmand',
      'sauerrahm', '\\brahm', 'fraiche', 'kefir', 'ayran', 'molke', 'pesto', 'tzatziki', 'pudding', 'mousse',
      'kartoffelpuree', 'kartoffelbrei', 'kartoffelstampf', 'gratin', 'semmelknodel', 'croissant', 'gipfel',
      'rosinenbrotchen', 'zwieback', 'klopse', 'ruhrei', 'omelett', 'griessbrei', 'bechamel', 'nougat', 'nutella',
      'schokoaufstrich', 'schokolade', 'praline', 'riegel', ICE, BAKED, 'pizza', 'flammkuchen', 'doner(?!fleisch)',
      'kurbissuppe', 'kasspatzle', 'cheeseburger', 'lasagne', 'spatzle', 'risotto', 'griechischer salat', 'wrap',
      'toast hawaii', 'cremesuppe', 'champignonsuppe', 'cappuccino', '\\blatte', '^kakao$'),
    not: cut('butternut\\w*', '(kokos|soja|hafer|mandel|reis|cashew) ?(milch|sahne|joghurt|drink|cream)\\w*', 'sojaghurt',
      'butternuss\\w*', 'butterbohne\\w*', 'butterpilz\\w*', 'erdnussbutter', 'kakaobutter', 'leberkase', 'fleischkase',
      'reiswaffel\\w*', 'reibekuchen', 'pizzatomaten', 'turkische pizza'),
    unless: NO_ANIMAL,
  },
  cheese: {
    has: any('pecorino', 'paneer', 'burrata', 'raclette', 'appenzeller', 'gruyere', 'kase', 'feta', 'mozzarella', 'parmesan',
      'parmigiano', 'grana padano', 'gouda', 'edamer', 'emmentaler', 'cheddar', 'chester', '\\bbrie\\b', 'camembert',
      'halloumi', 'gorgonzola', 'ricotta', 'mascarpone', 'cottage', 'harzer', 'pesto', 'pizza', 'lasagne', 'cheeseburger',
      'griechischer salat', 'toast hawaii', 'risotto', 'kasspatzle'),
    not: cut('leberkase', 'fleischkase', 'pizzatomaten', 'turkische pizza'),
    unless: NO_ANIMAL,
  },
  gluten: {
    has: any('panko', 'bagel', '\\bnaan', '\\bpita', 'durum', 'yufka', 'blatterteig', 'strudel', 'udon', 'ramen', 'ciabatta',
      'focaccia', 'crepe', 'quiche', 'tiramisu', 'biskuit', 'teriyaki', 'hafer', 'porridge', 'musli', 'granola',
      'cornflakes', 'weizen', 'dinkel', 'roggen', 'gerste', '\\bmalz', 'griess', 'mehl', 'semmel', 'nudel', 'spaghetti',
      'spagetti', 'penne', '\\bpasta', 'tortell', 'lasagne', 'gnocchi', 'couscous', 'bulgur', 'seitan', 'brot', 'brosel',
      'baguette', 'breze', 'laugen', 'croissant', 'gipfel', 'zwieback', 'tortilla', 'wrap', 'toast', 'schrippe', '\\bwecken',
      'pumpernickel', 'panier', '\\bschnitzel', 'chickenschnitzel', 'fischstabchen', 'surimi', PATTY, 'knodel', 'klosse',
      'puffer', 'doner', '(vegetarisch|vegan)\\w* (wurstchen|wiener)', 'falafel', 'sojasosse', 'sojasauce', 'bechamel',
      'bratensosse', 'braune sosse', 'dunkle sosse', 'riegel', 'salzstange', 'salzgeback', 'cracker', BAKED, 'pizza',
      'lahmacun', 'maultasche', 'ravioli', 'spatzle', 'burger', '^gulasch$', 'gulasch mit sosse', 'gulaschsuppe',
      'fruhlingsroll', 'minestrone', 'nudelsuppe', 'champignon(creme)?suppe', 'bier', '\\bpils', 'helles', 'radler',
      '\\balster'),
    not: cut('(kichererbsen|soja|guarkern|lein)mehl', '(reis|glas)nudel\\w*', '(reis|mais|mandel|kokos|kartoffel)mehl',
      'mehlig\\w*', 'buchweizen\\w*', 'maistortilla\\w*', 'tortillachips', 'reiswaffel\\w*', 'johannisbrot\\w*',
      'pizzatomaten', 'bierschinken', 'zerbrosel\\w*'),
  },
  egg: {
    has: any('tiramisu', 'quiche', 'hollandaise', 'crepe', 'carbonara', 'biskuit', '\\bei\\b', '\\beier', '\\beigelb',
      '\\beiweiss', '\\beiklar', '\\beidotter', '\\beischnee', 'ei\\b', 'eier\\b', 'omelett', 'mayo', 'majonase',
      'remoulade', 'aioli', 'pommes weiss', 'puffer', 'gnocchi', 'klosse', 'knodel', 'panier(?!mehl)', 'proteinbrot',
      '\\bschnitzel', 'chickenschnitzel', 'fischstabchen', 'surimi', 'fleischsalat', PATTY, 'mousse', ICE, BAKED, 'zwieback',
      'spatzle', 'maultasche', 'burger', 'nudelsuppe', 'vegetarisch\\w* (wurstchen|wiener)'),
    not: cut('\\w*brei\\b', 'salbei', '\\w*frei\\w{0,2}\\b', 'allerlei', '\\b(bei|drei|zwei)\\b', 'reiswaffel\\w*',
      'flammkuchen'),
    unless: NO_ANIMAL,
  },
  honey: { has: /honig/, not: cut('honigmelone') },
  gelatine: { has: any('gelatine', 'fruchtgummi', 'gummibarchen', 'weingummi', 'marshmallow'), unless: NO_MEAT },
  pork: {
    has: any('carbonara', 'schwein', 'speck', 'schinken', 'bacon', 'salami', 'mett\\b', '\\bmett', 'kassler', 'kasseler',
      'wurst', '\\bwiener', 'mortadella', 'lyoner', 'cabanossi', 'kabanossi', 'krainer', 'chorizo', 'pancetta', 'prosciutto',
      'guanciale', 'gyros', 'kotelett', 'nackensteak', '\\bschnitzel', 'hackfleisch', '\\bhack\\b', PATTY, 'leberkase',
      'fleischkase', 'fleischsalat', 'schmalz', 'bolognesesosse', '^bolognese( sauce| sosse)?$', 'hackfleischsosse',
      'nudeln mit bolognese', 'lasagne', 'maultasche', 'ravioli', HAM_PIZZA, 'flammkuchen', 'erbsensuppe', 'erbseneintopf',
      'fruhlingsroll'),
    not: cut(MEATLESS, 'gehackt\\w*', 'hackfleisch vom rind', 'rinderhack\\w*', 'butterschmalz', 'palatschinken',
      'wiener schnitzel'),
    unless: NO_MEAT,
  },
  beef: {
    has: any('ochsen', 'pastrami', 'rind', 'kalb', 'beef', 'turkische pizza', 'hackfleisch', 'hacksteak', 'hackbraten',
      '\\bhack\\b', 'rumpsteak', 'filetsteak', '\\bsteak', 'tafelspitz', 'wiener schnitzel', PATTY, 'bratensosse',
      'braune sosse', 'dunkle sosse', 'bolognese', 'lasagne', 'maultasche', 'ravioli', 'lahmacun', 'con carne', 'doner',
      'burger', 'gulasch'),
    not: cut('tamarinde', '(kase|parmesan)rinde\\w*', MEATLESS, 'gehackt\\w*', '(zimt|brot)rinde\\w*', 'schweinehack\\w*',
      'schweinegulasch', 'doner mit hahnchen', '(geflugel )?(hahnchen ?)doner\\w*', 'geflugel donerfleisch',
      '(chicken|hahnchen) ?burger'),
    unless: NO_MEAT,
  },
  chicken: { has: any(POULTRY, 'donerfleisch'), not: cut('huhnerei\\w*'), unless: NO_MEAT },
  poultry: {
    has: any(POULTRY, 'donerfleisch', '\\bpute', 'puten', 'truthahn', '\\bente', 'ente\\b', 'entenbrust', '\\bgans'),
    not: cut('huhnerei\\w*'),
    unless: NO_MEAT,
  },
  meat: {
    has: any('carbonara', 'hirsch', 'kaninchen', 'rehrucken', 'pastrami', POULTRY, 'fleisch', 'schwein', 'rind', 'kalb',
      '\\blamm', 'hack', 'mett\\b', '\\bmett', 'steak', 'gulasch', 'schnitzel', 'geschnetzel', 'kotelett', 'braten',
      'schinken', 'speck', 'bacon', 'salami', 'wurst', '\\bwiener', 'mortadella', 'lyoner', 'kassler', 'kasseler', 'beef',
      'donerfleisch', 'braune sosse', 'dunkle sosse', 'turkische pizza', 'cabanossi', 'kabanossi', 'krainer', 'chorizo',
      'pancetta', 'prosciutto', 'guanciale', 'aufschnitt', PATTY, 'leberkase', '\\bpute', 'puten', '\\bente', 'ente\\b',
      'entenbrust', 'gyros', 'doner', 'burger', 'lasagne', 'bolognese', 'maultasche', 'ravioli', 'lahmacun', 'con carne',
      HAM_PIZZA, 'flammkuchen', 'erbsensuppe', 'erbseneintopf', 'fruhlingsroll'),
    not: cut('tamarinde', MEATLESS, 'fruchtfleisch', 'fleischtomate\\w*', 'gehackt\\w*', 'gebraten\\w*', 'huhnerei\\w*',
      'palatschinken', '(zimt|brot|kase)rinde\\w*'),
    unless: NO_MEAT,
  },
};

/* What people type ------------------------------------------------------------------------------------------- */

const VEGETARIAN = ['meat', 'fish', 'seafood', 'gelatine'];
const VEGAN = [...VEGETARIAN, 'milk', 'egg', 'honey'];

// Each line: the terms, then the kinds they exclude.
const TERMS = new Map([
  ['pilz', ['mushroom']],
  ['fisch', ['fish']],
  ['meeresfruchte schalentiere krebstiere krustentiere weichtiere', ['seafood']],
  ['nuss nusse schalenfruchte baumnusse', ['nut']],
  ['erdnuss', ['peanut']],
  ['sesam', ['sesame']],
  ['sellerie', ['celery']],
  ['senf', ['mustard']],
  ['soja sojabohnen', ['soy']],
  ['milch milchprodukte kuhmilch milcheiweiss laktose kasein', ['milk']],
  ['kase', ['cheese']],
  ['gluten weizen zoliakie', ['gluten']],
  ['ei eier huhnerei huhnereiweiss', ['egg']],
  ['honig', ['honey']],
  ['gelatine', ['gelatine']],
  ['schwein schweinefleisch', ['pork', 'gelatine']],
  ['rind rindfleisch', ['beef']],
  ['huhn hahnchen huhnchen huhnerfleisch', ['chicken']],
  ['geflugel geflugelfleisch', ['poultry']],
  ['fleisch', ['meat']],
  ['vegetarisch vegetarier vegetarierin', VEGETARIAN],
  ['vegan veganer veganerin', VEGAN],
].flatMap(([terms, kinds]) => terms.split(' ').map((term) => [plain(term), kinds])));

// „Nuss“, „Nüsse“, „Nuesse“ and „Nussallergie“ are the same term.
function plain(word) {
  return stem(word.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u'));
}

// Words around a term that say why it is excluded.
const REASONS = /(allergie|intoleranz|unvertraglichkeit|intolerant|freie?)$/;
const FILLERS = /^(gegen|kein|keine|keinen|nichts|mit)$/;

const termWords = (term) => words(term).map((word) => word.replace(REASONS, '')).filter((word) => word && !FILLERS.test(word));

/* Any other term: its words have to be in a name ------------------------------------------------------------- */

// Words that contain a term by chance.
const FALSE_FRIENDS = { oliv: /olivenol/, leber: /leberkase/, reis: /preisel/, eis: /reis|preis/, lauch: /knoblauch/, wein: /schwein/, lachs: /lachsschinken/ };

// Short stems are only found at the end of a word: „Öl“ is in „Olivenöl“, not in „Cola light“.
function contains(word, part) {
  if (FALSE_FRIENDS[part]?.test(word)) return false;
  if (part.length > 3) return word.includes(part);
  return new RegExp(`${part}(e|n|en|er|s)?$`).test(word);
}

const ofKind = (name, { has, not, unless }) => !unless?.test(name) && has.test(not ? name.replace(not, ' ') : name);

const kindsOf = (term) => {
  const wanted = termWords(term);
  return wanted.length === 1 ? TERMS.get(plain(wanted[0])) : null;
};

/* The diet --------------------------------------------------------------------------------------------------- */

export const DIETS = [['all', 'Alles'], ['vegetarian', 'Vegetarisch'], ['vegan', 'Vegan']];
const DIET_TERMS = { vegetarian: 'vegetarisch', vegan: 'vegan' };
// What makes a diet, as words of their own.
const DIET_WORDS = {
  vegetarian: ['Fleisch', 'Fisch', 'Meeresfrüchte', 'Gelatine'],
  vegan: ['Fleisch', 'Fisch', 'Meeresfrüchte', 'Gelatine', 'Milch', 'Ei', 'Honig'],
};
// Disliked, it is the vegetable only; not tolerated, also what usually has it in it.
const VEGETABLE = ' (Gemüse)';

/** 'vegan' or 'vegetarian' if the term names a diet, else null. */
export function dietOf(term) {
  const kinds = kindsOf(term);
  if (kinds === VEGAN) return 'vegan';
  return kinds === VEGETARIAN ? 'vegetarian' : null;
}

/** Every term for what is not eaten: the diet, then what is disliked and what is not tolerated. */
export function notEaten({ diet, dislikes, intolerances }) {
  const disliked = dislikes.map((term) => (words(term).join(' ') === 'sellerie' ? `${term}${VEGETABLE}` : term));
  return [DIET_TERMS[diet], ...disliked, ...intolerances].filter(Boolean);
}

/**
 * The terms that the dish does not hold itself: what is in a dish of one's own is no reason to refuse anything. Of a
 * diet the dish breaks, what it does not hold still counts.
 */
export const foreignTerms = (dish, terms) => terms
  .flatMap((term) => (dietOf(term) && excluded(dish, [term]) ? DIET_WORDS[dietOf(term)] : [term]))
  .filter((term) => !excluded(dish, [term]));

function matcher(term) {
  const vegetable = String(term).endsWith(VEGETABLE);
  const wanted = termWords(vegetable ? term.slice(0, -VEGETABLE.length) : term);
  const kinds = vegetable ? null : kindsOf(term);
  if (kinds) return (name) => kinds.some((kind) => ofKind(name.join(' '), KINDS[kind]));
  const parts = wanted.map(stem);
  return (name) => parts.length > 0 && parts.every((part) => name.some((word) => contains(word, part)));
}

/** Whether a dish has something the user does not eat, by its name or an ingredient. */
export function excluded(dish, terms) {
  const names = [dish.name, ...dish.items.map((item) => item.name)].map(words);
  return terms.map(matcher).some((matches) => names.some(matches));
}
