import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createFoods, normalize } from '../foods.js';

const table = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url), 'utf8'));
const foods = createFoods(table.foods);
const nameOf = (query, hint) => foods.find(query, hint)?.name ?? null;

// Every alias that several entries share is meant to: the calorie hint decides, without it nothing is found.
const SHARED_ALIASES = [
  'Reis', 'weißer Reis', 'Basmatireis', 'Jasminreis', 'Langkornreis', 'Vollkornreis', 'Naturreis',
  'Nudeln', 'Spaghetti', 'Pasta', 'Penne', 'Hartweizennudeln', 'Vollkornnudeln', 'Vollkornspaghetti', 'Eiernudeln',
  'Gnocchi', 'Couscous', 'Bulgur', 'Quinoa', 'Kartoffeln', 'Kartoffel', 'Süßkartoffel', 'Kartoffelsalat', 'Erbsen',
  'Schweinefilet', 'Schweineschnitzel', 'Kotelett', 'Schweinenacken', 'Nackensteak', 'Schweinebauch', 'Schweinehack',
  'Rinderhack', 'Rinderfilet', 'Filetsteak', 'Steak', 'Rindersteak', 'Rumpsteak', 'Rindergulasch', 'Roastbeef',
  'Kalbsschnitzel', 'Hähnchenbrust', 'Hähnchenbrustfilet', 'Hühnerbrust', 'Hühnchenbrust', 'Hähnchenfilet',
  'Hähnchenschenkel', 'Putenbrust', 'Putenschnitzel', 'Schinken', 'Bratwurst', 'Lachs', 'Lachsfilet', 'Seelachs',
  'Seelachsfilet', 'Garnelen', 'Shrimps', 'Krabben', 'Ei', 'Eier', 'Hühnerei', 'Milch', 'Joghurt', 'Naturjoghurt',
  'Quark', 'Speisequark', 'Frischkäse', 'Porridge', 'Haferbrei', 'Linsen', 'rote Linsen', 'Kichererbsen', 'Pizza',
  'Döner', 'Döner Kebab', 'Wein', 'Pesto', 'Basmati', 'Rinderhackfleisch', 'Hirse',
];

test('normalize folds case, umlauts, accents and punctuation', () => {
  assert.equal(normalize('  Hähnchenbrust, (roh)! '), 'haehnchenbrust roh');
  assert.equal(normalize('Crème fraîche'), 'creme fraiche');
  assert.equal(normalize('Süßer Senf 3,5 %'), 'suesser senf 3 5');
});

test('raw and cooked: the hint decides, without it nothing is certain', () => {
  assert.equal(nameOf('Reis'), null);
  assert.equal(nameOf('Reis', 130), 'Reis, gekocht');
  assert.equal(nameOf('Reis', 350), 'Reis, roh');
  assert.equal(nameOf('Nudeln', 150), 'Nudeln, gekocht');
  assert.equal(nameOf('Hähnchenbrust'), null);
  assert.equal(nameOf('Hähnchenbrust', 110), 'Hähnchenbrust, roh');
  assert.equal(nameOf('Eier', 150), 'Ei, gekocht');
  assert.equal(nameOf('Linsen', 120), 'Linsen, gekocht');
});

test('a hint far from the best entry means another food', () => {
  const invented = createFoods([
    { name: 'Testbrei', aliases: [], group: 'side', kcal100: 100 },
    { name: 'Testmehl', aliases: [], group: 'side', kcal100: 300 },
    { name: 'Testkeks', aliases: [], group: 'side', kcal100: 400 },
    { name: 'Testsud', aliases: [], group: 'side', kcal100: 0 },
  ]);
  const found = (name, hint) => invented.find(name, hint) !== null;
  // Both limits must be passed: more than 100 kcal and more than a factor of 2.
  assert.ok(found('Testbrei', 200));
  assert.ok(!found('Testbrei', 201));
  assert.ok(found('Testbrei', 0));
  assert.ok(found('Testmehl', 150));
  assert.ok(!found('Testmehl', 149));
  assert.ok(found('Testkeks', 250));
  assert.ok(found('Testsud', 100));
  assert.ok(!found('Testsud', 101));
  assert.ok(found('Testkeks'));
});

test('cocoa powder does not become the drink', () => {
  assert.equal(nameOf('Kakao'), 'Kakao');
  assert.equal(nameOf('Kakao', 350), null);
  assert.equal(nameOf('Backkakao', 350), 'Kakaopulver');
});

test('a state in the name needs no hint, in any order and inflection', () => {
  for (const query of ['Reis, gekocht', 'gekochter Reis', 'Reis (gekocht)']) assert.equal(nameOf(query), 'Reis, gekocht', query);
  assert.equal(nameOf('Hähnchenbrust (roh)'), 'Hähnchenbrust, roh');
  assert.equal(nameOf('Hähnchenbrustfilet, gebraten'), 'Hähnchenbrust, gebraten');
  assert.equal(nameOf('Rinderhack, gebraten'), 'Rinderhackfleisch, gebraten');
  assert.equal(nameOf('trockene Spaghetti'), 'Nudeln, roh');
  assert.equal(nameOf('gemischtes Hackfleisch, roh'), 'Hackfleisch gemischt, roh');
});

test('AI names: plurals, brackets and fillers', () => {
  const cases = {
    Bananen: 'Banane', Äpfel: 'Apfel', Karotten: 'Karotte', Möhren: 'Karotte', Tomaten: 'Tomate', Spiegeleier: 'Spiegelei',
    'Käse (Gouda)': 'Gouda', 'Gouda (Käse)': 'Gouda', Weizenbrötchen: 'Weizenbrötchen', Brötchen: 'Weizenbrötchen',
    'Creme fraiche': 'Crème fraîche', 'Joghurt 1,5 % Fett': 'Joghurt 1,5 %', 'Tofu natur': 'Tofu', 'rote Paprika': 'Paprika, rot',
  };
  for (const [query, name] of Object.entries(cases)) assert.equal(nameOf(query), name, query);
});

test('names the model wrote: state words and parts', () => {
  const cases = [
    ['Käse, Schnittkäse', 350, 'Schnittkäse'], ['Pizza Salami, gebacken', 265, 'Pizza Salami'],
    ['Rote Paprika, roh', 43, 'Paprika, rot'], ['Paprika, rot, roh', 31, 'Paprika, rot'],
    ['Dosentomaten, ganze Tomaten', 25, 'Tomaten, Dose'], ['Öl, Pflanzenöl', 884, 'Rapsöl'],
    ['Feta, Schafskäse', 264, 'Feta'], ['Knoblauch, roh', 149, 'Knoblauch'], ['Zwiebel, gelb', 38, 'Zwiebel'],
    ['Hähnchenbrustfilet, roh', 110, 'Hähnchenbrust, roh'], ['Kartoffeln, festkochend', 75, 'Kartoffeln, gekocht'],
    ['Milch, 3,5 % Fett', 64, 'Milch 3,5 %'], ['Joghurt, natur', 66, 'Joghurt 3,5 %'],
    ['Vollkornbrot, Scheibe', 210, 'Vollkornbrot'], ['Butter, gesalzen', 741, 'Butter'],
    ['Lachsfilet, gebraten', 205, 'Lachs, gebraten'], ['Champignons, frisch', 22, 'Champignons'],
    ['Reis, Basmati, gekocht', 130, 'Reis, gekocht'], ['Nudeln (Penne), gekocht', 150, 'Nudeln, gekocht'],
    ['Rinderhackfleisch, 20 % Fett', 230, 'Rinderhackfleisch, roh'], ['Käse, Gouda', 360, 'Gouda'],
    ['Öl, Olivenöl', 884, 'Olivenöl'], ['Gemüse, Brokkoli', 34, 'Brokkoli'], ['Zucchini, frisch', 20, 'Zucchini'],
  ];
  for (const [query, hint, name] of cases) assert.equal(nameOf(query, hint), name, query);
});

test('a state or a part that changes the food is not dropped', () => {
  const nothing = [
    ['Reis, gebraten', 130], ['Reis, frisch', 130], ['Nudeln, frisch', 300], ['Zucchini, gebraten', 22],
    ['Champignons, getrocknet', 30], ['Gouda, geräuchert', 370], ['Ei, Nudeln', 150], ['Käse, Butter', 700],
    ['Käse, Schinken', 130], ['Brot, Butter', 700], ['Milch, Reis', 100], ['Butter, Milch', 60], ['Ei, Grießbrei', 100],
    ['Tomaten, Tomatenmark', 50], ['Gouda, 30 % Fett', 270], ['Butter, Zauberkraut', 700],
    // A cooked state is only dropped when the calories fit closely.
    ['Pizza Salami, gebacken', 320], ['Knoblauch, gebraten', 150],
  ];
  for (const [query, hint] of nothing) assert.equal(nameOf(query, hint), null, query);
  assert.equal(nameOf('Pizza Salami, gebacken'), null);
  assert.equal(nameOf('Knoblauch, roh'), 'Knoblauch');
});

test('no false friends and no partial matches', () => {
  assert.equal(nameOf('Reiswaffeln'), 'Reiswaffeln');
  assert.equal(nameOf('Milchreis'), 'Milchreis');
  assert.equal(nameOf('Kokosmilch'), 'Kokosmilch');
  assert.equal(nameOf('Eis'), 'Vanilleeis');
  assert.equal(nameOf('Eisbergsalat'), 'Eisbergsalat');
  assert.equal(nameOf('Ei', 135), 'Ei, roh');
  assert.equal(nameOf('Butter'), 'Butter');
  assert.equal(nameOf('Buttermilch'), 'Buttermilch');
  assert.equal(nameOf('Erdnussbutter'), 'Erdnussbutter');
  assert.equal(nameOf('Apfel'), 'Apfel');
  assert.equal(nameOf('Apfelsaft'), 'Apfelsaft');
  assert.equal(nameOf('Granatapfel'), 'Granatapfel');
  for (const query of ['Reisbrei', 'Kokos', 'Waffelreis', 'Apfel Banane', 'Hackfleisch, gebraten', 'Wurst (vegan)', '']) {
    assert.equal(nameOf(query, 300), null, query);
  }
});

test('the test meals of the plan are found', () => {
  const names = [
    'Weizenbrötchen', 'Butter', 'Gouda', 'Spaghetti, roh', 'Pesto', 'Parmesan', 'Magerquark', 'Banane', 'Haferflocken',
    'Hähnchenbrust, roh', 'Reis, gekocht', 'Olivenöl', 'Brötchen', 'Käse', 'Latte Macchiato', 'Döner mit Hähnchen',
    'Joghurtsoße', 'Spiegelei', 'Vollkornbrot', 'Mandeln', 'Apfel', 'Eier', 'Paprika, rot', 'Zucchini', 'Feta',
    'Hackfleisch', 'Karotten', 'Naturjoghurt', 'Gurke', 'Tomatenmark', 'Nudeln', 'Zwiebeln', 'Knoblauch', 'Öl',
    'Dosentomaten',
  ];
  // The group is set for a known name even where raw and cooked leave the entry open.
  for (const name of names) assert.ok(foods.group(name), name);
});

test('group is known even where raw or cooked is not', () => {
  assert.equal(foods.group('Reis'), 'side');
  assert.equal(foods.group('Hähnchenbrust'), 'protein');
  assert.equal(foods.group('Dosentomaten'), 'veg');
  assert.equal(foods.group('Unbekanntes'), null);
});

test('search: prefixes first, then word starts, limited', () => {
  const names = foods.search('reis').map((entry) => entry.name);
  assert.ok(names.includes('Reis, roh') && names.includes('Reiswaffeln'));
  assert.ok(!names.includes('Milchreis'));
  assert.equal(foods.search('ka', 3).length, 3);
  assert.equal(foods.search('macchiato')[0].name, 'Latte macchiato');
  assert.deepEqual(foods.search(' '), []);
});

test('the table names its source and licence and that it is an extract', () => {
  assert.match(table.source, /Max Rubner-Institut \(2025\): Bundeslebensmittelschlüssel \(BLS\), Version 4\.0.*10\.25826\/Data20251217-134202-0/);
  assert.match(table.license, /^CC BY 4\.0 .*creativecommons\.org\/licenses\/by\/4\.0\/deed\.de/);
  assert.match(table.note, /Auszug/);
});

test('every entry is complete and plausible', () => {
  assert.ok(table.foods.length >= 1300 && table.foods.length <= 1600);
  const keys = ['name', 'aliases', 'group', 'kcal100', 'protein100', 'carbs100', 'fat100'];
  for (const food of table.foods) {
    const extra = ['units', 'typical'].filter((key) => key in food);
    assert.deepEqual(Object.keys(food), [...keys, ...extra], food.name);
    if ('typical' in food) assert.equal(food.typical, true, food.name);
    assert.ok(['protein', 'veg', 'side'].includes(food.group), food.name);
    assert.ok(Number.isInteger(food.kcal100) && food.kcal100 >= 0 && food.kcal100 <= 900, food.name);
    for (const value of [food.protein100, food.carbs100, food.fat100]) assert.ok(value >= 0 && value <= 100, food.name);
    assert.ok(food.protein100 * 4 <= food.kcal100 * 1.05 + 3, food.name);
  }
});

test('names are unique, shared aliases are meant, and every name and alias finds its entry', () => {
  const names = new Map(table.foods.map((food) => [normalize(food.name), food]));
  assert.equal(names.size, table.foods.length);
  const owners = new Map();
  for (const food of table.foods) {
    assert.equal(foods.find(food.name), food, food.name);
    for (const alias of food.aliases) {
      const named = names.get(normalize(alias));
      assert.ok(!named || named === food, `${alias} is the name of another entry`);
      owners.set(alias, [...(owners.get(alias) ?? []), food]);
      assert.equal(foods.find(alias, food.kcal100)?.kcal100, food.kcal100, `${alias} of ${food.name}`);
    }
  }
  for (const [alias, list] of owners) {
    if (list.length > 1) assert.ok(SHARED_ALIASES.includes(alias), `${alias} is shared`);
  }
});

// The first 500 entries came first: stored meals and dishes rely on their names and values.
test('the first 500 entries keep their names and values', () => {
  const old = table.foods.slice(0, 500).map((food) => [food.name, food.kcal100, food.protein100, food.carbs100, food.fat100])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  assert.equal(createHash('sha256').update(JSON.stringify(old)).digest('hex'),
    'b08660401222e46cdca37c779c61cc942dddd9d299c5dade777469570e46c2ba');
});

// Where energy comes from something else than protein, carbohydrates and fat: alcohol, fibre, polyols, acids.
const OTHER_ENERGY = new Set([
  'Tomaten, getrocknet', 'Knoblauch', 'Chiasamen', 'Kakaopulver', 'Nori', 'Erdbeeren, getrocknet',
  'Himbeeren, getrocknet', 'Fruchtgummi zuckerfrei', 'Süßstofftabletten', 'Pfeffer', 'Basilikum, getrocknet', 'Xylit', 'Sorbit', 'Zuckerfreie Bonbons',
  'Pektin', 'Zitronensäure', 'Tomatenpulver',
  'Glukosesirup', 'Knoblauchpulver', 'Kaffeepulver, löslich',
]);
const ALCOHOLIC = new Set([
  'Bier', 'Helles', 'Weizenbier', 'Rotwein', 'Weißwein', 'Roséwein', 'Sekt', 'Weinschorle', 'Glühwein', 'Korn',
  'Wodka', 'Kristallweizen', 'Schwarzbier', 'Bockbier', 'Lagerbier', 'Berliner Weisse', 'Obstwein', 'Federweißer',
  'Lieblicher Weißwein', 'Süßer Weißwein', 'Kalte Ente', 'Sekt Orange', 'Sherry', 'Sherry süß', 'Wermut',
  'Sahnelikör', 'Klarer Kaffeelikör', 'Amaretto', 'Fruchtlikör', 'Bitterlikör', 'Weinbrand', 'Cognac', 'Calvados',
  'Wacholderschnaps', 'Anisschnaps', 'Aquavit', 'Tequila', 'Cachaça', 'Alkopop', 'Eierpunsch', 'Gin Tonic',
  'Cuba Libre', 'Caipirinha', 'Piña Colada', 'Bloody Mary', 'Tequila Sunrise', 'Kir Royal', 'Hugo', 'Campari Soda',
  'Altbier', 'Kölsch', 'Doppelbock', 'Beerenauslese', 'Weißwein halbtrocken', 'Perlwein', 'Portwein',
  'Wermut trocken', 'Triple Sec', 'Kräuterlikör', 'Gin', 'Whisky', 'Rum', 'Obstler', 'Campari Orange',
  'Alkoholfreier Cocktail',
  'Apfelwein', 'Punsch', 'Erdbeerbowle', 'Weinschorle süß', 'Eierlikör', 'Kaffeelikör', 'Apfelkorn',
]);

test('kcal agree with protein, carbohydrates and fat', () => {
  for (const food of table.foods) {
    const estimate = 4 * food.protein100 + 4 * food.carbs100 + 9 * food.fat100;
    const off = Math.abs(estimate - food.kcal100);
    if (food.typical) assert.ok(off <= Math.max(3, food.kcal100 * 0.1), food.name);
    else if (!OTHER_ENERGY.has(food.name) && !ALCOHOLIC.has(food.name)) {
      assert.ok(off <= Math.max(25, food.kcal100 * 0.15), `${food.name}: ${food.kcal100} kcal, ${Math.round(estimate)} from macros`);
    }
  }
  assert.ok(table.foods.filter((food) => food.typical).length <= 63);
});

// Grams that one of each unit can weigh.
const UNITS = {
  Stück: [1, 1500], Scheibe: [3, 400], Riegel: [10, 100], Kugel: [10, 150], Zehe: [2, 10], Blatt: [0.5, 50], Becher: [80, 600],
  Dose: [50, 850], Flasche: [20, 1000], Glas: [20, 900], Tasse: [30, 400], Teller: [100, 600], Schüssel: [30, 500],
  Handvoll: [5, 80], EL: [3, 45], TL: [1, 12], Sprühstoß: [0.1, 2], Packung: [5, 1500], Portion: [5, 700],
};
// Only used as an ingredient: no amount is meant when none is said.
const NO_PORTION = new Set([
  'Weizenmehl, Type 405', 'Weizenmehl, Type 1050', 'Weizenvollkornmehl', 'Dinkelmehl, Type 630', 'Maisstärke',
  'Paniermehl', 'Gemüsebrühe, Pulver', 'Buchweizenmehl', 'Kakaomasse', 'Fruchtzucker', 'Puderzucker', 'Salz',
  'Kräutersalz', 'Pfeffer', 'Hirschhornsalz', 'Gelatine', 'Pektin', 'Zitronensäure', 'Sahnesteif',
  'Puddingpulver Vanille', 'Puddingpulver Schoko', 'Tapioka', 'Kartoffelstärke', 'Weizenstärke', 'Tomatenpulver',
  'Sojalecithin', 'Süßstofftabletten', 'Sahnepulver',
  'Milchpulver', 'Sorbit', 'Glukosesirup', 'Backpulver', 'Knoblauchpulver', 'Zwiebelpulver', 'Kaffeepulver, löslich',
  'Trockenhefe', 'Frischhefe', 'Fleischbrühe, Pulver', 'Hühnerbrühe, Pulver', 'Basilikum, getrocknet',
]);

test('weights: known units in one order, plausible grams, a portion for every food', () => {
  const order = Object.keys(UNITS);
  for (const food of table.foods) {
    const units = food.units ?? {};
    assert.deepEqual(Object.keys(units), order.filter((unit) => unit in units), food.name);
    for (const [unit, grams] of Object.entries(units)) {
      assert.ok(grams >= UNITS[unit][0] && grams <= UNITS[unit][1], `${food.name}: ${unit} ${grams}`);
    }
    if (units.TL && units.EL) assert.ok(units.TL < units.EL, food.name);
    if (units.Stück && units.Packung) assert.ok(units.Stück <= units.Packung, food.name);
    if (NO_PORTION.has(food.name)) assert.equal(units.Portion, undefined, food.name);
    else {
      assert.ok(units.Portion, `${food.name} has no portion`);
      assert.ok((units.Portion * food.kcal100) / 100 <= 1200, food.name);
    }
  }
});

test('cooking and salad oils are weighed by the spray, nothing else is', () => {
  const oils = ['Rapsöl', 'Olivenöl', 'Sonnenblumenöl', 'Kokosöl', 'Sesamöl', 'Leinöl', 'Walnussöl', 'Erdnussöl',
    'Kürbiskernöl', 'Traubenkernöl'];
  assert.deepEqual(table.foods.filter((food) => food.units?.Sprühstoß).map((food) => food.name).sort(), oils.sort());
  for (const food of table.foods.filter((one) => oils.includes(one.name))) assert.equal(food.units.Sprühstoß, 0.5, food.name);
});

test('the weights the estimate takes for granted', () => {
  const anchors = [
    ['Weizenbrötchen', 'Stück', 60], ['Mischbrot', 'Scheibe', 45], ['Gouda', 'Scheibe', 25], ['Butter', 'Portion', 10],
    ['Ei, roh', 'Stück', 55], ['Banane', 'Stück', 120], ['Apfel', 'Stück', 150], ['Nudeln, roh', 'Portion', 100],
    ['Reis, roh', 'Portion', 70], ['Reis, gekocht', 'Portion', 180], ['Olivenöl', 'EL', 10],
  ];
  for (const [name, unit, grams] of anchors) {
    assert.equal(table.foods.find((food) => food.name === name)?.units[unit], grams, `${name}, ${unit}`);
  }
});

test('a tin weighs what is in it once drained, a tin of tomatoes or coconut milk all of it', async () => {
  const { parseSimple } = await import('../simple.js');
  const grams = (text) => parseSimple(text, { foods })?.map((item) => item.grams);
  const cases = {
    Thunfisch: 150, Tomaten: 400, 'gehackte Tomaten': 400, Mais: 285, Erbsen: 280, Kidneybohnen: 255, Kichererbsen: 265,
    Linsen: 265, Kokosmilch: 400,
  };
  for (const [name, weight] of Object.entries(cases)) assert.deepEqual(grams(`1 Dose ${name}`), [weight], name);
});

test('common foods and the words people use for them', () => {
  const cases = {
    Räuchertofu: 'Räuchertofu', 'geräucherter Tofu': 'Räuchertofu',
    'leichter Feta': 'Feta, fettreduziert', 'Feta light': 'Feta, fettreduziert', 'Feta leicht': 'Feta, fettreduziert',
    'fettarmer Feta': 'Feta, fettreduziert', Feta: 'Feta',
    'leichter Frischkäse': 'Frischkäse, fettreduziert', 'Frischkäse light': 'Frischkäse, fettreduziert',
    'fettarmer Frischkäse': 'Frischkäse, fettreduziert',
    Sushireis: 'Sushireis', 'Sushireis, gekocht': 'Sushireis', 'Sushireis, roh': 'Sushireis, roh',
    'roher Sushireis': 'Sushireis, roh',
    'Veggie-Hack': 'Veganes Hack', 'vegetarisches Hack': 'Veganes Hack', 'Veggie-Schnitzel': 'Veganes Schnitzel',
    'mageres Hack': 'Tatar, roh', 'mageres Rinderhack': 'Tatar, roh',
    'magerer Schinken': 'Kochschinken', 'fettarmer Schinken': 'Kochschinken', 'fettarmer Hüttenkäse': 'Hüttenkäse',
    Semmelknödel: 'Semmelknödel', Kirschtomaten: 'Tomate', Nori: 'Nori',
  };
  for (const [query, name] of Object.entries(cases)) assert.equal(foods.whole(query)?.name, name, query);
  // Raw or fried is not said: the calories decide, as for rice.
  assert.equal(nameOf('Lachsfilet', 205), 'Lachs, gebraten');
  assert.equal(nameOf('Putenschnitzel', 105), 'Putenbrust, roh');
});
