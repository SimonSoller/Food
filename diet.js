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
// Dishes that exist with and without meat or fish: named together with a plant or cheese, the name of the dish says
// nothing. The other words still count, and so do the ingredients. Burger, döner and the like are in MEATLESS.
const PLANT = 'tofu|tempeh|seitan|soja|falafel|gemuse|bohnen|linsen|kichererbsen|pilz|spinat|ricotta|kurbis|susskartoffel|'
  + 'blumenkohl|sellerie|jackfruit|jackfrucht|halloumi|paneer';
const EITHER = 'burrito|\\btacos?\\b|\\bdurum\\b|thai curry|paella|moussaka|\\bpho\\b|\\bramen|cannelloni|gyoza|'
  + 'nasi goreng|bami goreng|tortell|gefullte paprika|kohlroulade|\\bpoke\\b|pad thai|sommerrolle|fruhlingsroll|'
  + 'bohnensuppe|bohneneintopf|karotteneintopf|bigos|borschtsch|zwiebelsuppe|chinasuppe|misosuppe|kimchi|hot ?dog|'
  + 'schaschlik|club ?sandwich|cordon bleu|saltimbocca|\\btatar\\b|bauernomelett|jagersosse|pfeffersosse|sushi ?bowl';
// Two cuts: „Gemüse-Paella“, and „Paella mit Gemüse“. No lookbehind: older iPhones do not know it.
const WITHOUT = `(${PLANT})\\w* ?(${EITHER})\\w*|(${EITHER})\\w*(?=.*(${PLANT}))`;
const NO_MEAT = /vegan|vegetarisch|veggie/;
const NO_ANIMAL = /vegan/;
const POULTRY = 'huhn|hahnchen|hendl|poulet|chicken|geflugel';

/**
 * `has` finds the kind in a name, `not` is cut out first, and a name matching `unless` is free of it.
 * @type {Record<string, { has: RegExp, not?: RegExp, unless?: RegExp }>}
 */
const KINDS = {
  mushroom: {
    has: any('pilz', 'champignon', 'pfifferling', 'shiitake', 'morchel', 'egerling', 'funghi', 'jagersosse',
      'jagerschnitzel'),
  },
  fish: {
    has: any('pollack', 'heilbutt', 'dorade', 'steinbutt', 'karpfen', 'seeteufel', 'fisch', 'lachs', 'kabeljau', 'forelle',
      'hering', 'sardine', 'sardelle', 'anchovi', 'makrele', 'dorsch', 'zander', 'scholle', 'pangasius', 'matjes', 'surimi',
      'barsch', '\\bwels', '\\baal', 'tonno', 'sushi', 'kaviar', 'worcester', 'labskaus', 'nizza', 'buckling',
      'sprotte', 'seehecht', 'seezunge', 'rollmops', 'schlemmerfilet', 'fish and chips', 'caesar', 'bouillabaisse',
      'lebertran', 'misosuppe', 'pizza (siciliana|napoli)', '\\bpoke\\b', 'pad thai', 'kimchi'),
    not: cut('lachsschinken', 'sushireis', 'sushi ingwer', WITHOUT),
    unless: NO_MEAT,
  },
  seafood: {
    has: any('prawn', 'oktopus', 'pulpo', 'sepia', 'meeresfrucht', 'garnele', 'shrimp', 'scampi', 'krabbe', 'krebs',
      'hummer', 'languste', 'muschel', 'tintenfisch', 'calamar', 'kalmar', 'auster(?!npilz)', 'surimi',
      'bouillabaisse', 'paella', 'frutti di mare', 'sommerrolle', 'fruhlingsroll\\w* mit fleisch'),
    not: cut(WITHOUT),
    unless: NO_MEAT,
  },
  nut: {
    has: any('krokant', 'nuss', 'mandel', 'cashew', 'pistazie', 'pekan', 'macadamia', 'pinienkern', 'marzipan', 'nougat',
      'nutella', 'schokoaufstrich', 'praline', 'pesto', 'studentenfutter', 'musli', 'granola', 'riegel', 'stollen',
      'brownie', 'satay', '\\bflips', '\\bsate', 'frischkorn', 'waldorf', 'puckler', 'tartufo', 'waffelschnitte',
      'schokocreme', 'waffelkeks', 'baumkuchen', 'florentiner', 'lebkuchen', 'kipferl', 'zimtstern', 'spritzgeback',
      'baklava', 'linzer', 'rublitorte', 'eierlikortorte', 'frankfurter kranz', 'mohrenkuchen', 'bienenstich'),
    not: cut('genuss\\w*', 'muskatnuss', 'butternuss\\w*'),
  },
  // What usually has these in it without saying so.
  chickpea: { has: any('kichererbs', 'hummus', 'falafel') },
  oats: { has: any('hafer', 'porridge', 'musli', 'granola', 'oatmeal', '\\boats\\b') },
  lentil: { has: any('lins', '\\b(dal|dhal|daal)\\b') },
  peanut: { has: any('erdnuss', 'studentenfutter', 'nussmischung', 'satay', '\\bflips', '\\bsate',
      'schoko karamell riegel', 'pad thai', 'nusse gemischt', 'gemischte nusse') },
  sesame: {
    has: any('gomasio', 'halva', 'sesam', 'tahin', 'hummus', 'falafel', 'kornerbrot', 'mit kornern', 'saatenbrot',
      'mehrkornbrot', 'fladenbrot', 'burger', 'doner(?!fleisch)', 'sushi'),
    not: cut('sushireis', 'sushi ingwer', 'limburger', 'gaisburger', 'burgersosse'),
  },
  celery: {
    has: any('sellerie', 'suppe', 'eintopf', 'bruh', 'minestrone', 'bolognese', 'hackfleischsosse', 'lasagne', 'risotto'),
  },
  mustard: {
    has: any('senf', 'mayo', 'majonase', 'remoulade', 'barbecue', 'bbq', 'grillsosse', 'kartoffelsalat', 'fleischsalat',
      'pommes weiss', PATTY.replace('|klopse', '')),
    not: cut('kniekuchle\\w*'),
  },
  soy: {
    has: any('teriyaki', 'soja', 'tofu', 'edamame', 'tempeh', '\\bmiso', 'eiweissbrot', 'proteinbrot', 'sushi',
      'fruhlingsroll', '(vegetarisch|vegan)\\w* (wurstchen|wiener|schnitzel)',
      'vegane\\w* (hack|burger|hahnchen|nugget)'),
    not: cut('sojasprossen', 'sushireis', 'sushi ingwer'),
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
      'toast hawaii', 'cremesuppe', 'champignonsuppe', 'cappuccino', '\\blatte', '^kakao$', 'schokocreme',
      'spinatmaultasche', 'hornchen', 'schokobrotchen', 'toasties', 'frischkorn', 'serviettenknodel', 'germknodel',
      'moussaka', 'auflauf', 'gefullte (tomaten|zucchini)', 'bauernsalat', 'schokonuss', 'schokofrucht', 'schokokuss',
      'schokolinse', 'schokostreusel', 'schokobrezel', 'geschnetzel', 'jagerschnitzel', 'cordon bleu', 'frikassee',
      'putenbraten', 'dillcreme', 'schlemmerfilet', 'mullerin', 'senfsosse', 'tilsiter', 'limburger', 'romadur',
      'roquefort', 'tsatsiki', 'kakaodrink', 'shake', 'eiskaffee', 'creme brulee', 'vanillecreme', 'haselnusscreme',
      'kaiserschmarr', 'crepe', 'arme ritter', 'dampfnudel', 'rohrnudel', 'zwetschgenknodel', 'parfait', 'kaffeeeis',
      'cremeeis', 'tartufo', 'kuvertur', 'malzgetrank', 'karamellbonbon', 'weinbrandkirsch', 'rumkugel',
      'buttergeback', 'mandelgeback', 'spritzgeback', 'weiss geback', 'heidesand', 'florentiner', 'dominostein',
      'spekulatius', 'kipferl', 'spitzbuben', 'mutzen', 'baklava', 'schweineohr', 'kniekuchle', 'plunder',
      'apfeltasche', 'buchtel', 'langos', 'eclair', 'windbeutel', 'apfelstrudel', 'donauwelle', 'eierschecke',
      'biskuitrolle', 'frankfurter kranz', 'gugelhupf', 'bienenstich', 'zopf', 'baumstamm', 'kalter hund',
      'amerikaner', 'apple pie', 'tarte\\b', 'grune sosse', 'caesar', 'bearnaise', 'vanillesosse', 'karamellsosse',
      'heller? sosse', 'champignonsosse', 'jagersosse', 'pfeffersosse', 'meerrettichsosse', 'streichzart',
      'schokoglasur', 'fladle', 'zwiebelsuppe', 'spargelsuppe', 'kartoffel lauch', 'pilzsuppe', 'borschtsch',
      'carbonara', 'cannelloni', 'pilaw', 'reiskrokette', 'burrito', 'blatterteigtasche', 'uberbacken', '\\bsandwich',
      'geflugelsalat', 'thunfischsalat', '\\bwhey', 'proteinshake', 'proteinmusli', 'flat white', 'bubble tea',
      'franzbrotchen', 'heisse liebe', 'tikka', '\\bnaan', 'cheese', '\\btaco', 'quesadilla', '\\bdurum\\b', 'pancake',
      'knoblauchbaguette', 'gemusereis mit kase'),
    not: cut('butternut\\w*', '(kokos|soja|hafer|mandel|reis|cashew) ?(milch|sahne|joghurt|drink|cream)\\w*', 'sojaghurt',
      'butternuss\\w*', 'butterbohne\\w*', 'butterpilz\\w*', 'erdnussbutter', 'kakaobutter', 'leberkase', 'fleischkase',
      'reiswaffel\\w*', 'reibekuchen', 'pizzatomaten', 'turkische pizza', 'maiswaffel\\w*', 'pizzateig', 'sahnesteif',
      'puddingpulver\\w*', 'zum braten', 'cashew ?kase', 'berliner weisse', 'hafer ?cappuccino',
      '(cappuccino|latte) mit (hafer|soja|mandel)\\w*', 'kurbissuppe mit kokos\\w*', 'durum ?weizen'),
    unless: NO_ANIMAL,
  },
  cheese: {
    has: any('pecorino', 'paneer', 'burrata', 'raclette', 'appenzeller', 'gruyere', 'kase', 'feta', 'mozzarella', 'parmesan',
      'parmigiano', 'grana padano', 'gouda', 'edamer', 'emmentaler', 'cheddar', 'chester', '\\bbrie\\b', 'camembert',
      'halloumi', 'gorgonzola', 'ricotta', 'mascarpone', 'cottage', 'harzer', 'pesto', 'pizza', 'lasagne', 'cheeseburger',
      'griechischer salat', 'toast hawaii', 'risotto', 'kasspatzle', 'tilsiter', 'limburger', 'romadur', 'roquefort',
      'bauernsalat', 'uberbacken', 'cheese'),
    not: cut('leberkase', 'fleischkase', 'pizzatomaten', 'turkische pizza', 'pizzateig', 'cashew ?kase'),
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
      '\\balster', 'kasegeback', 'hornchen', 'cerealien', 'fruhstuckskissen', 'frischkorn', 'mehrkorn', 'grunkern',
      'krokette', 'kasesosse', 'kasesauce', 'bratling', 'cordon bleu', 'backhendl', 'schlafrock', 'pinkel',
      '(vegetarisch|vegan)\\w* bratwurst', 'schlemmerfilet', 'backteig', 'fish and chips', 'mullerin', 'senfsosse',
      'kaiserschmarr', 'pfannkuchen', 'arme ritter', 'cremeschnitte', 'teigschnitte', 'buttergeback', 'mandelgeback',
      'spritzgeback', 'weiss geback', 'heidesand', 'dominostein', 'printen', 'pfeffernuss', 'spekulatius', 'kipferl',
      'spitzbuben', 'mutzen', 'quarkballchen', 'baklava', 'schweineohr', 'kniekuchle', 'plunder', 'apfeltasche',
      'buchtel', 'langos', 'eclair', 'windbeutel', 'donauwelle', 'eierschecke', 'frankfurter kranz', 'biskuitrolle',
      'joghurtrolle', 'gugelhupf', 'bienenstich', 'zopf', 'baumstamm', 'kalter hund', 'quarktasche', 'amerikaner',
      'apple pie', '\\bpie\\b', 'tarte\\b', 'kasestange', 'heller? sosse', 'meerrettichsosse', 'sahnesosse', 'fladle',
      'zwiebelsuppe', 'milchsuppe', 'cannelloni', 'bami', 'burrito', 'fleischpie', 'sandwich', 'im teig', 'hot ?dog',
      'beefsteak', 'hackbraten', 'klosschen', 'hackballchen', 'kolsch', 'nugget', 'samosa', 'gyoza', 'chicken strips',
      'zwiebelring', 'quesadilla', 'pancake', 'taboule'),
    not: cut('(kichererbsen|soja|guarkern|lein)mehl', '(reis|glas)nudel\\w*', '(reis|mais|mandel|kokos|kartoffel)mehl',
      'mehlig\\w*', 'buchweizen(?!pfannkuchen)\\w*', 'maistortilla\\w*', 'tortillachips', 'reiswaffel\\w*', 'johannisbrot\\w*',
      'pizzatomaten', 'bierschinken', 'zerbrosel\\w*', 'maisgriess\\w*', 'maiswaffel\\w*', 'bierwurst', 'limburger',
      'burgersosse'),
    unless: /glutenfrei/,
  },
  egg: {
    has: any('tiramisu', 'quiche', 'hollandaise', 'crepe', 'carbonara', 'biskuit', '\\bei\\b', '\\beier', '\\beigelb',
      '\\beiweiss', '\\beiklar', '\\beidotter', '\\beischnee', 'ei\\b', 'eier\\b', 'omelett', 'mayo', 'majonase',
      'remoulade', 'aioli', 'pommes weiss', 'puffer', 'gnocchi', 'klosse', 'knodel', 'panier(?!mehl)', 'proteinbrot',
      '\\bschnitzel', 'chickenschnitzel', 'fischstabchen', 'surimi', 'fleischsalat', PATTY, 'mousse', ICE, BAKED, 'zwieback',
      'spatzle', 'maultasche', 'burger', 'nudelsuppe', 'vegetarisch\\w* (wurstchen|wiener)', 'hornchen',
      'milchbrotchen', 'schokobrotchen', 'croissant mit', 'schupfnudel', 'krokette', 'bauernfruhstuck', 'labskaus',
      'bratling', 'auflauf', 'kohlroulade', 'waldorf', 'nizza', 'cordon bleu', 'backhendl', 'panade',
      '(vegetarisch|vegan)\\w* bratwurst', 'krabbencocktail', 'backfisch', 'backteig', 'fish and chips',
      'creme brulee', 'vanillecreme', 'kaiserschmarr', 'arme ritter', 'dampfnudel', 'rohrnudel', 'parfait',
      'kaffeeeis', 'cremeeis', 'eiskaffee', 'eisbecher', 'tartufo', 'cremeschnitte', 'schokokuss', 'buttergeback',
      'mandelgeback', 'spritzgeback', 'weiss geback', 'heidesand', 'russisch brot', 'baiser', 'makrone', 'zimtstern',
      'spitzbuben', 'mutzen', 'quarkballchen', 'plunder', 'buchtel', 'eclair', 'windbeutel', 'schokobrezel',
      'quarkstrudel', 'donauwelle', 'frankfurter kranz', 'rehrucken kuchen', 'joghurtrolle', 'gugelhupf',
      'bienenstich', 'zopf', 'baumstamm', 'quarktasche', 'amerikaner', 'salatcreme', 'tatarensosse', 'cocktailsosse',
      'grune sosse', 'caesar', 'bearnaise', 'vanillesosse', 'weinschaum', 'griessnockerl', 'fladle', 'gemusenudel',
      'schinkennudel', 'ravioli in tomaten', 'bami', 'reiskrokette', 'tarte\\b', 'sandwich', 'salami baguette',
      'kase baguette', 'im teig', 'wiener mit kartoffelsalat', 'beefsteak', 'hackbraten', 'klosschen', 'hackballchen',
      'nudelsalat', 'reissalat', 'geflugelsalat', 'matjessalat', 'thunfischsalat', 'thunfischaufstrich',
      'heisse liebe', 'ramen', 'pad thai', 'pancake'),
    not: cut('\\w*brei\\b', 'salbei', '\\w*frei\\w{0,2}\\b', 'allerlei', '\\b(bei|drei|zwei)\\b', 'reiswaffel\\w*',
      'flammkuchen', 'glasnudelsalat', 'maiswaffel\\w*', 'limburger', 'tofu burger', 'berliner weisse',
      'eiskaffee drink', 'eiskaffee mit milch'),
    unless: NO_ANIMAL,
  },
  honey: { has: any('honig', 'lebkuchen', 'baklava', 'florentiner', 'dominostein', 'sesamkrokant'), not: cut('honigmelone') },
  gelatine: { has: any('gelatine', 'fruchtgummi', 'gummibarchen', 'weingummi', 'marshmallow', 'gotterspeise',
      'panna cotta', 'sahnetorte', 'frischkasetorte', 'frischkase torte', 'erdbeertorte'), unless: NO_MEAT },
  pork: {
    has: any('carbonara', 'schwein', 'speck', 'schinken', 'bacon', 'salami', 'mett\\b', '\\bmett', 'kassler', 'kasseler',
      'wurst', '\\bwiener', 'mortadella', 'lyoner', 'cabanossi', 'kabanossi', 'krainer', 'chorizo', 'pancetta', 'prosciutto',
      'guanciale', 'gyros', 'kotelett', 'nackensteak', '\\bschnitzel', 'hackfleisch', '\\bhack\\b', PATTY, 'leberkase',
      'fleischkase', 'fleischsalat', 'schmalz', 'bolognesesosse', '^bolognese( sauce| sosse)?$', 'hackfleischsosse',
      'nudeln mit bolognese', 'lasagne', 'maultasche', 'ravioli', HAM_PIZZA, 'flammkuchen', 'erbsensuppe', 'erbseneintopf',
      'fruhlingsroll', 'gyoza', '\\btortell', 'bigos', 'bohnensuppe', 'karotteneintopf', 'grunkohleintopf', 'hot ?dog',
      'club ?sandwich', 'pizza spezial', 'nasi goreng', 'schaschlik', 'himmel und erde', 'bauernfruhstuck',
      'schwabischer zwiebelkuchen', 'eisbein', 'cordon bleu', 'landjager', 'knacker\\b', 'kasewiener', 'krakauer',
      'debrecziner', 'sulze', 'saumagen', '\\bpinkel\\b', 'schlachtplatte'),
    not: cut(MEATLESS, 'gehackt\\w*', 'hackfleisch vom rind', 'rinderhack\\w*', 'butterschmalz', 'palatschinken',
      'wiener schnitzel', 'tortell\\w* (mit )?(kase|ricotta|spinat)\\w*', 'schweineohr\\w*', 'kniekuchle\\w*',
      'ohne (speck|fleisch|schinken|wurst)\\w*', 'burgersosse', WITHOUT),
    unless: NO_MEAT,
  },
  beef: {
    has: any('ochsen', 'pastrami', 'rind', 'kalb', 'beef', 'turkische pizza', 'hackfleisch', 'hacksteak', 'hackbraten',
      '\\bhack\\b', 'rumpsteak', 'filetsteak', '\\bsteak', 'tafelspitz', 'wiener schnitzel', PATTY, 'bratensosse',
      'braune sosse', 'dunkle sosse', 'bolognese', 'lasagne', 'maultasche', 'ravioli', 'lahmacun', 'con carne', 'doner',
      'burger', 'gulasch', 'moussaka', 'labskaus', 'burrito', 'cannelloni', 'kohlroulade', 'gefullte paprika',
      'borschtsch', '\\btacos?\\b', '\\btatar\\b', 'hochrippe', 'ossobuco'),
    not: cut('tamarinde', '(kase|parmesan)rinde\\w*', MEATLESS, 'gehackt\\w*', '(zimt|brot)rinde\\w*', 'schweinehack\\w*',
      'schweinegulasch', 'doner mit hahnchen', '(geflugel )?(hahnchen ?)doner\\w*', 'geflugel donerfleisch',
      '(chicken|hahnchen) ?burger', 'limburger', 'burgersosse', 'kniekuchle\\w*',
      '(soja|tofu|gemuse|bohnen|linsen) burger', WITHOUT),
    unless: NO_MEAT,
  },
  chicken: { has: any(POULTRY, 'donerfleisch'), not: cut('huhnerei\\w*'), unless: NO_MEAT },
  poultry: {
    has: any(POULTRY, 'donerfleisch', '\\bpute', 'puten', 'truthahn', '\\bente', 'ente\\b', 'entenbrust', '\\bgans(?!eblum)'),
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
      HAM_PIZZA, 'flammkuchen', 'erbsensuppe', 'erbseneintopf', 'fruhlingsroll', 'bohnen suppe',
      'schwabischer zwiebelkuchen', '\\btatar\\b', 'hochrippe', 'tafelspitz', '\\bleber(?!tran)', 'kutteln', 'schmalz',
      'eisbein', 'cordon bleu', 'saltimbocca', 'ossobuco', 'irish stew', '\\bgans\\b', 'ganseschmalz', 'landjager',
      'knacker\\b', 'kasewiener', 'krakauer', 'debrecziner', 'sulze', 'saumagen', '\\bpinkel\\b', 'labskaus', 'nizza',
      'bauernfruhstuck', 'moussaka', 'himmel und erde', 'gefullte paprika', 'kohlroulade', 'bauernomelett',
      'jagersosse', 'pfeffersosse', 'griessnockerl', 'fladle', 'zwiebelsuppe', 'borschtsch', 'karotteneintopf',
      'bohneneintopf', 'bohnensuppe', 'bigos', 'weisskohleintopf', 'grunkohleintopf', 'linsen mit spatzle',
      'ochsenschwanz', 'cannelloni', 'paella', 'nasi goreng', 'bami goreng', 'burrito',
      'pizza (spezial|quattro stagioni)', 'pizzabaguette', 'club ?sandwich', 'chinasuppe', 'hot ?dog', 'schaschlik',
      'schlachtplatte', 'bayrisch kraut', 'tortell', '\\bramen', '\\bpho\\b', 'thai curry', 'gyoza', '\\btacos?\\b',
      '\\bdurum\\b'),
    not: cut('tamarinde', MEATLESS, 'fruchtfleisch', 'fleischtomate\\w*', 'gehackt\\w*', 'gebraten\\w*', 'huhnerei\\w*',
      'palatschinken', '(zimt|brot|kase)rinde\\w*', 'limburger', 'burgersosse', 'schweineohr\\w*', 'kniekuchle\\w*',
      'rehrucken kuchen', 'zum braten', 'ohne (speck|fleisch|schinken|wurst)\\w*', 'butterschmalz',
      '(soja|tofu|gemuse|bohnen|linsen) burger', 'sosse tatar', 'tatar sosse', 'durum ?weizen',
      'tortell\\w* (mit )?(kase|ricotta|spinat)\\w*', WITHOUT),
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
  ['kichererbse', ['chickpea']],
  ['hafer haferflocken', ['oats']],
  ['linse', ['lentil']],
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
