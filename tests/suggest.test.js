import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { excluded, inFridge, mainOf, needIdeas, rank, reasonFor, recentMains, score, suggestions } from '../suggest.js';

const item = (name, grams = 100, kcal100 = 100, protein100 = 5) => ({ name, grams, kcal100, protein100 });
const dish = (id, names, extra = {}) => ({
  id, name: id, minutes: 20, origin: 'starter', items: names.map((name) => item(name)), ...extra,
});
const profile = (extra) => ({ dislikes: [], intolerances: [], dishes: {}, ...extra });
const now = new Date(2027, 0, 20, 12);
const ctx = (extra = {}) => ({ profile: profile(), now, direction: 'keep', ...extra });
const gain = (a, b, context) => score(a, context) - score(b, context);
const ids = (list) => list.map((d) => d.id);

const hit = (term, ...names) => names.every((name) => excluded(dish('Gericht', [name]), [term]));
const miss = (term, ...names) => names.every((name) => !excluded(dish('Gericht', [name]), [term]));

test('exclusions find plurals, umlauts, compounds and groups', () => {
  assert.ok(hit('Nüsse', 'Walnüsse', 'Haselnusskerne', 'Erdnussbutter', 'Mandeln', 'Cashews'));
  assert.ok(hit('Nuss', 'Nüsse'));
  assert.ok(hit('Pilze', 'Champignonpilze', 'Champignons', 'Pfifferlinge', 'Steinpilz'));
  assert.ok(hit('Fisch', 'Lachsfilet', 'Thunfisch', 'Kabeljau'));
  assert.ok(hit('Meeresfrüchte', 'Garnelen', 'Miesmuscheln'));
  assert.ok(hit('Laktose', 'Gouda', 'Magerquark', 'Sahne', 'Butter', 'Joghurt'));
  assert.ok(hit('Gluten', 'Spaghetti', 'Vollkornbrot', 'Weizenmehl', 'Couscous'));
  assert.ok(hit('Ei', 'Eier', 'Spiegelei', 'Rührei', 'Eigelb', 'Eiernudeln'));
  assert.ok(hit('Eier', 'Ei'));
  assert.ok(hit('Soja', 'Tofu', 'Sojasoße'));
  assert.ok(hit('Schwein', 'Speck', 'Kochschinken'));
  assert.ok(hit('Fleisch', 'Hähnchenbrust', 'Hackfleisch', 'Salami'));
  assert.ok(hit('Huhn', 'Hähnchen'));
  assert.ok(hit('Rind', 'Rinderhack'));
  assert.ok(hit('Rosinen', 'Rosinenbrötchen'));
  assert.ok(hit('Tomaten', 'Tomatenmark'));
  assert.ok(hit('Sellerie', 'Knollensellerie'));
});

test('exclusions leave false friends alone', () => {
  assert.ok(miss('Ei', 'Reis', 'Eisbergsalat', 'Hackfleisch', 'Haferbrei', 'Salbei'));
  assert.ok(miss('Nuss', 'Muskatnuss', 'Butternusskürbis'));
  assert.ok(miss('Milch', 'Kokosmilch', 'Hafermilch'));
  assert.ok(miss('Laktose', 'Kokosmilch', 'Butternusskürbis'));
  assert.ok(miss('Lauch', 'Knoblauch'));
  assert.ok(miss('Reis', 'Preiselbeeren'));
  assert.ok(miss('Fleisch', 'Gehackte Tomaten', 'Polenta'));
  assert.ok(miss('Fisch', 'Fleisch'));
});

// Every food of the table that each term excludes, checked by hand: a new food in the table forces a decision.
const TABLE = {
  'Pilze': [
    'Champignons', 'Champignons, Dose', 'Pfifferlinge', 'Pizza Funghi', 'Champignoncremesuppe',
  ],
  'Fisch': [
    'Lachs, roh', 'Lachs, gebraten', 'Räucherlachs', 'Thunfisch im eigenen Saft', 'Kabeljau, roh', 'Seelachs, roh',
    'Seelachs, gebraten', 'Forelle, roh', 'Forelle, geräuchert', 'Makrele, geräuchert', 'Matjes',
    'Hering in Tomatensoße', 'Sardinen', 'Surimi', 'Fischstäbchen', 'Pizza Thunfisch', 'Sushi mit Lachs',
  ],
  'Meeresfrüchte': [
    'Garnelen, roh', 'Garnelen, gekocht', 'Surimi',
  ],
  'Nüsse': [
    'Müsli mit Früchten, ungesüßt', 'Knuspermüsli', 'Mandeldrink', 'Mandeln', 'Walnüsse', 'Haselnüsse', 'Cashewkerne',
    'Erdnüsse, geröstet', 'Erdnüsse, gesalzen', 'Pistazien', 'Paranüsse', 'Pinienkerne', 'Studentenfutter',
    'Erdnussbutter', 'Pesto verde', 'Pesto rosso', 'Nuss-Nougat-Creme', 'Nussschokolade', 'Pralinen', 'Marzipan',
    'Müsliriegel', 'Erdnussflips', 'Christstollen', 'Brownie',
  ],
  'Erdnuss': [
    'Erdnüsse, geröstet', 'Erdnüsse, gesalzen', 'Studentenfutter', 'Erdnussbutter', 'Erdnussflips',
  ],
  'Sesam': [
    'Körnerbrot', 'Mehrkornbrot', 'Mehrkornbrötchen', 'Fladenbrot', 'Falafel', 'Sesam', 'Tahin', 'Sesamöl', 'Hummus',
    'Döner mit Hähnchen', 'Döner mit Kalbfleisch', 'Hamburger', 'Cheeseburger', 'Sushi mit Lachs',
  ],
  'Sellerie': [
    'Kartoffelsalat mit Brühe', 'Staudensellerie', 'Knollensellerie', 'Bolognesesoße', 'Gemüsebrühe, Pulver', 'Lasagne',
    'Nudeln mit Bolognese', 'Risotto', 'Tomatensuppe', 'Kartoffelsuppe', 'Gemüsesuppe', 'Minestrone', 'Hühnersuppe',
    'Hühnernudelsuppe', 'Gulaschsuppe', 'Linseneintopf', 'Erbsensuppe', 'Kürbissuppe', 'Champignoncremesuppe',
  ],
  'Senf': [
    'Kartoffelsalat mit Mayonnaise', 'Kartoffelsalat mit Brühe', 'Fleischsalat', 'Frikadelle', 'Mayonnaise',
    'Remoulade', 'Senf', 'Süßer Senf', 'Barbecuesoße', 'Pommes mit Mayonnaise',
  ],
  'Soja': [
    'Eiweißbrot', 'Eiweißbrötchen', 'Sojajoghurt', 'Sojadrink', 'Tofu', 'Tofu, gebraten', 'Sojaschnetzel, trocken',
    'Vegetarische Würstchen', 'Veganes Schnitzel', 'Sojasoße', 'Frühlingsrolle', 'Sushi mit Lachs',
  ],
  'Milch': [
    'Kartoffelpüree', 'Semmelknödel', 'Kartoffelgratin', 'Croissant', 'Rosinenbrötchen', 'Zwieback',
    'Königsberger Klopse', 'Rührei', 'Omelett', 'Milch 3,5 %', 'Milch 1,5 %', 'Milch 0,1 %', 'Buttermilch', 'Kefir',
    'Ayran', 'Joghurt 3,5 %', 'Joghurt 1,5 %', 'Magerjoghurt', 'Sahnejoghurt', 'Fruchtjoghurt', 'Magerquark',
    'Speisequark 20 %', 'Speisequark 40 %', 'Kräuterquark', 'Skyr', 'Hüttenkäse', 'Frischkäse Doppelrahmstufe',
    'Frischkäse, fettreduziert', 'Kräuterfrischkäse', 'Mascarpone', 'Ricotta', 'Schlagsahne', 'Saure Sahne', 'Schmand',
    'Crème fraîche', 'Kaffeesahne', 'Kondensmilch', 'Milchreis', 'Grießbrei', 'Porridge mit Milch', 'Vanillepudding',
    'Schokoladenpudding', 'Mousse au chocolat', 'Schnittkäse', 'Gouda', 'Gouda 40 %', 'Edamer', 'Emmentaler',
    'Bergkäse', 'Cheddar', 'Butterkäse', 'Parmesan', 'Mozzarella', 'Mozzarella light', 'Brie', 'Camembert', 'Feta',
    'Hirtenkäse', 'Halloumi', 'Gorgonzola', 'Ziegenweichkäse', 'Harzer Käse', 'Schmelzkäse', 'Butter', 'Halbfettbutter',
    'Butterschmalz', 'Kräuterbutter', 'Pesto verde', 'Pesto rosso', 'Joghurtdressing', 'Béchamelsoße',
    'Nuss-Nougat-Creme', 'Vollmilchschokolade', 'Zartbitterschokolade', 'Weiße Schokolade', 'Nussschokolade',
    'Pralinen', 'Müsliriegel', 'Vanilleeis', 'Schokoladeneis', 'Butterkekse', 'Schokocookies', 'Christstollen',
    'Apfelkuchen', 'Käsekuchen', 'Streuselkuchen', 'Marmorkuchen', 'Schokoladenkuchen', 'Rührkuchen',
    'Schwarzwälder Kirschtorte', 'Schokomuffin', 'Blaubeermuffin', 'Brownie', 'Waffel', 'Donut', 'Berliner',
    'Zimtschnecke', 'Pfannkuchen', 'Pizza Margherita', 'Pizza Salami', 'Pizza Hawaii', 'Pizza Thunfisch',
    'Pizza Funghi', 'Flammkuchen', 'Döner mit Hähnchen', 'Döner mit Kalbfleisch', 'Cheeseburger', 'Lasagne',
    'Käsespätzle', 'Risotto', 'Griechischer Salat', 'Hähnchenwrap', 'Toast Hawaii', 'Kürbissuppe',
    'Champignoncremesuppe', 'Kaffee mit Milch', 'Cappuccino', 'Latte macchiato', 'Kakao',
  ],
  'Käse': [
    'Hüttenkäse', 'Frischkäse Doppelrahmstufe', 'Frischkäse, fettreduziert', 'Kräuterfrischkäse', 'Mascarpone',
    'Ricotta', 'Schnittkäse', 'Gouda', 'Gouda 40 %', 'Edamer', 'Emmentaler', 'Bergkäse', 'Cheddar', 'Butterkäse',
    'Parmesan', 'Mozzarella', 'Mozzarella light', 'Brie', 'Camembert', 'Feta', 'Hirtenkäse', 'Halloumi', 'Gorgonzola',
    'Ziegenweichkäse', 'Harzer Käse', 'Schmelzkäse', 'Pesto verde', 'Pesto rosso', 'Käsekuchen', 'Pizza Margherita',
    'Pizza Salami', 'Pizza Hawaii', 'Pizza Thunfisch', 'Pizza Funghi', 'Cheeseburger', 'Lasagne', 'Käsespätzle',
    'Risotto', 'Griechischer Salat', 'Toast Hawaii',
  ],
  'Gluten': [
    'Haferflocken', 'Müsli mit Früchten, ungesüßt', 'Knuspermüsli', 'Cornflakes', 'Nudeln, roh', 'Nudeln, gekocht',
    'Vollkornnudeln, roh', 'Vollkornnudeln, gekocht', 'Eiernudeln, roh', 'Eiernudeln, gekocht', 'Gnocchi, roh',
    'Gnocchi, gekocht', 'Couscous, roh', 'Couscous, gekocht', 'Bulgur, roh', 'Bulgur, gekocht', 'Weizenmehl, Type 405',
    'Weizenmehl, Type 1050', 'Weizenvollkornmehl', 'Dinkelmehl, Type 630', 'Hartweizengrieß', 'Kartoffelpuffer',
    'Kartoffelklöße', 'Semmelknödel', 'Mischbrot', 'Roggenmischbrot', 'Vollkornbrot', 'Roggenvollkornbrot',
    'Weizenvollkornbrot', 'Körnerbrot', 'Mehrkornbrot', 'Dinkelbrot', 'Weißbrot', 'Roggenbrot', 'Pumpernickel',
    'Toastbrot', 'Vollkorntoast', 'Eiweißbrot', 'Weizenbrötchen', 'Vollkornbrötchen', 'Roggenbrötchen',
    'Mehrkornbrötchen', 'Dinkelbrötchen', 'Eiweißbrötchen', 'Baguette', 'Fladenbrot', 'Weizentortilla', 'Laugenbrezel',
    'Knäckebrot', 'Paniermehl', 'Croissant', 'Rosinenbrötchen', 'Zwieback', 'Schweineschnitzel, paniert',
    'Wiener Schnitzel', 'Hähnchenschnitzel, paniert', 'Geflügel-Dönerfleisch', 'Frikadelle', 'Königsberger Klopse',
    'Surimi', 'Fischstäbchen', 'Haferdrink', 'Grießbrei', 'Porridge mit Milch', 'Porridge mit Wasser',
    'Vegetarische Würstchen', 'Veganes Schnitzel', 'Falafel', 'Sojasoße', 'Béchamelsoße', 'Bratensoße', 'Müsliriegel',
    'Butterkekse', 'Schokocookies', 'Salzstangen', 'Cracker', 'Christstollen', 'Apfelkuchen', 'Käsekuchen',
    'Streuselkuchen', 'Marmorkuchen', 'Schokoladenkuchen', 'Rührkuchen', 'Schwarzwälder Kirschtorte', 'Schokomuffin',
    'Blaubeermuffin', 'Brownie', 'Waffel', 'Donut', 'Berliner', 'Zimtschnecke', 'Pfannkuchen', 'Pizza Margherita',
    'Pizza Salami', 'Pizza Hawaii', 'Pizza Thunfisch', 'Pizza Funghi', 'Flammkuchen', 'Döner mit Hähnchen',
    'Döner mit Kalbfleisch', 'Hamburger', 'Cheeseburger', 'Lasagne', 'Nudeln mit Bolognese', 'Käsespätzle',
    'Maultaschen', 'Ravioli, Dose', 'Lahmacun', 'Rindfleischgulasch mit Soße', 'Frühlingsrolle', 'Hähnchenwrap',
    'Toast Hawaii', 'Minestrone', 'Hühnernudelsuppe', 'Gulaschsuppe', 'Champignoncremesuppe', 'Bier', 'Helles',
    'Weizenbier', 'Bier, alkoholfrei', 'Weizenbier, alkoholfrei', 'Radler',
  ],
  'Ei': [
    'Eiernudeln, roh', 'Eiernudeln, gekocht', 'Gnocchi, roh', 'Gnocchi, gekocht', 'Kartoffelpuffer', 'Kartoffelklöße',
    'Semmelknödel', 'Kartoffelsalat mit Mayonnaise', 'Eiweißbrot', 'Eiweißbrötchen', 'Zwieback',
    'Schweineschnitzel, paniert', 'Wiener Schnitzel', 'Hähnchenschnitzel, paniert', 'Fleischsalat', 'Frikadelle',
    'Königsberger Klopse', 'Surimi', 'Fischstäbchen', 'Ei, gekocht', 'Ei, roh', 'Spiegelei', 'Rührei', 'Omelett',
    'Eiklar', 'Eigelb', 'Mousse au chocolat', 'Vegetarische Würstchen', 'Mayonnaise', 'Remoulade', 'Vanilleeis',
    'Schokoladeneis', 'Butterkekse', 'Schokocookies', 'Christstollen', 'Apfelkuchen', 'Käsekuchen', 'Streuselkuchen',
    'Marmorkuchen', 'Schokoladenkuchen', 'Rührkuchen', 'Schwarzwälder Kirschtorte', 'Schokomuffin', 'Blaubeermuffin',
    'Brownie', 'Waffel', 'Donut', 'Berliner', 'Zimtschnecke', 'Pfannkuchen', 'Pommes mit Mayonnaise', 'Hamburger',
    'Cheeseburger', 'Käsespätzle', 'Maultaschen', 'Hühnernudelsuppe',
  ],
  'Honig': [
    'Honig',
  ],
  'Schwein': [
    'Schweinefilet, roh', 'Schweinefilet, gebraten', 'Schweineschnitzel, roh', 'Schweineschnitzel, gebraten',
    'Schweineschnitzel, paniert', 'Schweinekotelett, roh', 'Schweinekotelett, gebraten', 'Schweinenacken, roh',
    'Schweinenacken, gebraten', 'Schweinebauch, roh', 'Schweinebauch, gebraten', 'Schweinegulasch, roh',
    'Schweinehackfleisch, roh', 'Schweinehackfleisch, gebraten', 'Schweinebraten', 'Hackfleisch gemischt, roh',
    'Kochschinken', 'Schwarzwälder Schinken', 'Parmaschinken', 'Lachsschinken', 'Salami', 'Fleischwurst', 'Lyoner',
    'Mortadella', 'Bierschinken', 'Jagdwurst', 'Leberwurst', 'Teewurst', 'Mettwurst', 'Blutwurst', 'Leberkäse', 'Bacon',
    'Bacon, gebraten', 'Kasseler', 'Wiener Würstchen', 'Bockwurst', 'Bratwurst, roh', 'Bratwurst, gebraten',
    'Weißwurst', 'Cabanossi', 'Fleischsalat', 'Frikadelle', 'Königsberger Klopse', 'Bolognesesoße', 'Fruchtgummi',
    'Pizza Salami', 'Pizza Hawaii', 'Flammkuchen', 'Currywurst', 'Currywurst mit Pommes', 'Lasagne',
    'Nudeln mit Bolognese', 'Maultaschen', 'Ravioli, Dose', 'Gyros', 'Frühlingsrolle', 'Toast Hawaii', 'Erbsensuppe',
  ],
  'Rind': [
    'Wiener Schnitzel', 'Rinderhackfleisch, roh', 'Rinderhackfleisch, gebraten', 'Hackfleisch gemischt, roh',
    'Rinderfilet, roh', 'Rinderfilet, gebraten', 'Rindersteak, roh', 'Rindersteak, gebraten', 'Rindergulasch, roh',
    'Rindergulasch, geschmort', 'Roastbeef, roh', 'Roastbeef, gebraten', 'Kalbsschnitzel, roh',
    'Kalbsschnitzel, gebraten', 'Corned Beef', 'Frikadelle', 'Königsberger Klopse', 'Bolognesesoße', 'Bratensoße',
    'Döner mit Kalbfleisch', 'Hamburger', 'Cheeseburger', 'Lasagne', 'Nudeln mit Bolognese', 'Maultaschen',
    'Ravioli, Dose', 'Lahmacun', 'Chili con Carne', 'Rindfleischgulasch mit Soße', 'Gulaschsuppe',
  ],
  'Hähnchen': [
    'Hähnchenbrust, roh', 'Hähnchenbrust, gebraten', 'Hähnchenbrust, gekocht', 'Hähnchenschnitzel, paniert',
    'Hähnchenschenkel, roh', 'Hähnchenschenkel, gebraten', 'Hähnchenflügel, gebraten', 'Brathähnchen',
    'Geflügel-Dönerfleisch', 'Döner mit Hähnchen', 'Hähnchenwrap', 'Hühnersuppe', 'Hühnernudelsuppe',
  ],
  'Geflügel': [
    'Hähnchenbrust, roh', 'Hähnchenbrust, gebraten', 'Hähnchenbrust, gekocht', 'Hähnchenschnitzel, paniert',
    'Hähnchenschenkel, roh', 'Hähnchenschenkel, gebraten', 'Hähnchenflügel, gebraten', 'Brathähnchen',
    'Geflügel-Dönerfleisch', 'Putenbrust, roh', 'Putenbrust, gebraten', 'Entenbrust, gebraten',
    'Putenbrust, Aufschnitt', 'Döner mit Hähnchen', 'Hähnchenwrap', 'Hühnersuppe', 'Hühnernudelsuppe',
  ],
  'Fleisch': [
    'Schweinefilet, roh', 'Schweinefilet, gebraten', 'Schweineschnitzel, roh', 'Schweineschnitzel, gebraten',
    'Schweineschnitzel, paniert', 'Wiener Schnitzel', 'Schweinekotelett, roh', 'Schweinekotelett, gebraten',
    'Schweinenacken, roh', 'Schweinenacken, gebraten', 'Schweinebauch, roh', 'Schweinebauch, gebraten',
    'Schweinegulasch, roh', 'Schweinehackfleisch, roh', 'Schweinehackfleisch, gebraten', 'Schweinebraten',
    'Rinderhackfleisch, roh', 'Rinderhackfleisch, gebraten', 'Hackfleisch gemischt, roh', 'Rinderfilet, roh',
    'Rinderfilet, gebraten', 'Rindersteak, roh', 'Rindersteak, gebraten', 'Rindergulasch, roh',
    'Rindergulasch, geschmort', 'Roastbeef, roh', 'Roastbeef, gebraten', 'Kalbsschnitzel, roh',
    'Kalbsschnitzel, gebraten', 'Hähnchenbrust, roh', 'Hähnchenbrust, gebraten', 'Hähnchenbrust, gekocht',
    'Hähnchenschnitzel, paniert', 'Hähnchenschenkel, roh', 'Hähnchenschenkel, gebraten', 'Hähnchenflügel, gebraten',
    'Brathähnchen', 'Geflügel-Dönerfleisch', 'Putenbrust, roh', 'Putenbrust, gebraten', 'Entenbrust, gebraten',
    'Kochschinken', 'Schwarzwälder Schinken', 'Parmaschinken', 'Lachsschinken', 'Putenbrust, Aufschnitt', 'Salami',
    'Fleischwurst', 'Lyoner', 'Mortadella', 'Bierschinken', 'Jagdwurst', 'Leberwurst', 'Teewurst', 'Mettwurst',
    'Blutwurst', 'Leberkäse', 'Bacon', 'Bacon, gebraten', 'Kasseler', 'Corned Beef', 'Wiener Würstchen', 'Bockwurst',
    'Bratwurst, roh', 'Bratwurst, gebraten', 'Weißwurst', 'Cabanossi', 'Fleischsalat', 'Frikadelle',
    'Königsberger Klopse', 'Bolognesesoße', 'Bratensoße', 'Pizza Salami', 'Pizza Hawaii', 'Flammkuchen',
    'Döner mit Hähnchen', 'Döner mit Kalbfleisch', 'Currywurst', 'Currywurst mit Pommes', 'Hamburger', 'Cheeseburger',
    'Lasagne', 'Nudeln mit Bolognese', 'Maultaschen', 'Ravioli, Dose', 'Lahmacun', 'Chili con Carne',
    'Rindfleischgulasch mit Soße', 'Gyros', 'Frühlingsrolle', 'Hähnchenwrap', 'Toast Hawaii', 'Hühnersuppe',
    'Hühnernudelsuppe', 'Gulaschsuppe', 'Erbsensuppe',
  ],
};

// The lists below are those of the first 500 entries of the table; the later rows have theirs in diet-table.test.js.
const tableNames = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url), 'utf8')).foods.slice(0, 500).map((f) => f.name);
const excludedNames = (term) => tableNames.filter((name) => excluded({ name: '', items: [{ name }] }, [term]));

for (const [term, expected] of Object.entries(TABLE)) {
  test(`the food table: what „${term}“ excludes`, () => assert.deepEqual(excludedNames(term), expected));
}

const union = (...terms) => tableNames.filter((name) => terms.some((term) => [...TABLE[term] ?? [], term].includes(name)));

test('the food table: vegetarisch and vegan add up', () => {
  const vegetarian = ['Fleisch', 'Fisch', 'Meeresfrüchte', 'Fruchtgummi'];
  assert.deepEqual(excludedNames('vegetarisch'), union(...vegetarian));
  assert.deepEqual(excludedNames('vegan'), union(...vegetarian, 'Milch', 'Ei', 'Honig'));
});

test('other ways to type a term', () => {
  const same = {
    Milch: ['laktosefrei', 'laktoseintolerant', 'Laktose-Intoleranz', 'Milchallergie', 'Milchprodukte'],
    Gluten: ['glutenfrei', 'Glutenunverträglichkeit', 'Zöliakie', 'Zoeliakie', 'Weizen'],
    Nüsse: ['Nussallergie', 'Nuss', 'Nuesse', 'Schalenfrüchte', 'keine Nüsse'],
    Meeresfrüchte: ['Schalentiere', 'Krebstiere'],
    Ei: ['Eier', 'Eiallergie', 'Hühnereiweiß'],
    Hähnchen: ['Huhn'],
  };
  for (const [term, others] of Object.entries(same)) {
    for (const other of others) assert.deepEqual(excludedNames(other), excludedNames(term), other);
  }
});

test('foods that are not in the table', () => {
  assert.ok(hit('Ei', 'Spaghetti Carbonara', 'Sauce Hollandaise', 'Tiramisu'));
  assert.ok(hit('Gluten', 'Pitabrot', 'Blätterteig', 'Udon', 'Panko'));
  assert.ok(hit('Laktose', 'Pecorino', 'Paneer'));
  assert.ok(hit('Erdnuss', 'Satay-Spieße', 'Erdnusssoße'));
  assert.ok(miss('Fleisch', 'Tamarinde', 'Gemüselasagne', 'Vegetarische Bolognese'));
  assert.ok(miss('Nuss', 'Gemüsegenuss', 'Butternut-Kürbis'));
  assert.ok(miss('Sesam', 'Pfefferkörner', 'Senfkörner'));
});

test('the name of a dish counts too', () => {
  assert.ok(excluded(dish('x', ['Soße'], { name: 'Pilzpfanne' }), ['Pilze']));
  assert.ok(!excluded(dish('x', ['Soße']), []));
});

test('ingredients are matched with the fridge', () => {
  const has = (name, stored) => inFridge(item(name), [stored]);
  assert.ok(has('rote Paprika', 'Paprika'));
  assert.ok(has('Paprika', 'rote Paprika'));
  assert.ok(has('Ei', 'Eier'));
  assert.ok(has('Reis, gekocht', 'Reis'));
  assert.ok(has('Olivenöl', 'Öl'));
  assert.ok(has('Möhren', '3 Karotten'));
  assert.ok(has('Salz', 'Gewürze'));
  assert.ok(!has('Kokosmilch', 'Milch'));
  assert.ok(!has('Tomatenmark', 'Tomaten'));
  assert.ok(!has('Paprikapulver', 'Paprika'));
});

test('popularity: cooked and rated', () => {
  const [a, b] = [dish('a', ['x']), dish('b', ['x'])];
  const known = (entry) => ctx({ profile: profile({ dishes: { a: entry } }) });
  assert.ok(gain(a, b, known({ count: 2 })) > 0);
  assert.equal(gain(a, b, known({ count: 50 })), gain(a, b, known({ count: 5 })));
  assert.ok(gain(a, b, known({ rating: 1 })) > 0);
  assert.ok(gain(a, b, known({ rating: -1 })) < 0);
});

test('availability counts, and is neutral without a fridge', () => {
  const [a, b] = [dish('a', ['Karotte']), dish('b', ['Sellerie'])];
  assert.ok(gain(a, b, ctx({ fridge: ['Karotte'] })) > 0);
  assert.equal(gain(a, b, ctx({ pantry: ['Karotte'] })), 0);
});

test('what has to go counts on top', () => {
  const [a, b] = [dish('a', ['Karotte']), dish('b', ['Sellerie'])];
  assert.ok(gain(a, b, ctx({ fridge: ['Karotte', 'Sellerie'], mustGo: ['Karotte'] })) > 0);
});

test('kcal: over weighs more when losing, under when gaining', () => {
  const sized = (grams) => dish(`g${grams}`, [], { items: [item('x', grams, 100, 0)] });
  const at = (direction) => ({ context: ctx({ slotKcal: 600, direction }) });
  const [under, fit, over] = [sized(500), sized(600), sized(700)];
  assert.ok(gain(fit, over, at('keep').context) > 0);
  assert.ok(Math.abs(gain(under, over, at('keep').context)) < 1e-9);
  assert.ok(gain(under, over, at('lose').context) > 0);
  assert.ok(gain(over, under, at('gain').context) > 0);
});

test('the rest of the protein counts', () => {
  const more = dish('a', [], { items: [item('x', 100, 100, 30)] });
  const less = dish('b', [], { items: [item('x', 100, 100, 5)] });
  assert.ok(gain(more, less, ctx({ restProtein: 40 })) > 0);
  assert.equal(gain(more, less, ctx({ restProtein: 0 })), 0);
});

test('time counts', () => {
  const [quick, slow] = [dish('a', ['x'], { minutes: 25 }), dish('b', ['x'], { minutes: 45 })];
  assert.ok(gain(quick, slow, ctx()) > 0);
  assert.ok(gain(quick, slow, ctx({ maxMinutes: 30 })) > 10);
});

test('cooked in the last four days counts against', () => {
  const [a, b] = [dish('a', ['x']), dish('b', ['x'])];
  const lastAt = (last) => ctx({ profile: profile({ dishes: { a: { last }, b: {} } }) });
  assert.ok(gain(a, b, lastAt('2027-01-16')) < 0);
  assert.equal(gain(a, b, lastAt('2027-01-15')), 0);
});

test('excluded dishes are not ranked', () => {
  const context = ctx({ profile: profile({ dislikes: ['Pilze'], intolerances: ['Nüsse'] }) });
  assert.deepEqual(ids(rank([dish('a', ['Champignons']), dish('b', ['Walnüsse']), dish('c', ['x'])], context)), ['c']);
});

const known = (id, names = ['x']) => dish(id, names, { origin: 'own' });
const idea = (id, names = ['x']) => dish(id, names, { origin: 'idea' });

test('two known and one new', () => {
  const list = [known('k1'), known('k2'), known('k3'), dish('s', ['x']), idea('i')];
  assert.deepEqual(ids(suggestions(list, ctx())), ['k1', 'k2', 'i']);
});

test('a liked starter is known, another one is new', () => {
  const context = ctx({ profile: profile({ dishes: { liked: { rating: 1 }, cooked: { count: 1 } } }) });
  const list = [dish('other', ['x']), dish('liked', ['x']), dish('cooked', ['x'])];
  assert.deepEqual(ids(suggestions(list, context)), ['liked', 'cooked', 'other']);
});

test('a short side is filled up from the other', () => {
  assert.deepEqual(ids(suggestions([known('k'), idea('i1'), idea('i2'), idea('i3')], ctx())), ['k', 'i1', 'i2']);
  assert.deepEqual(ids(suggestions([known('k1'), known('k2'), known('k3'), known('k4')], ctx())), ['k1', 'k2', 'k3']);
  assert.deepEqual(ids(suggestions([known('k')], ctx())), ['k']);
});

test('nothing fitting gives nothing', () => {
  const context = ctx({ fridge: ['Gurke'], profile: profile({ dishes: { b: { rating: -1 } } }) });
  assert.deepEqual(suggestions([known('a', ['Lauch']), known('b', ['Gurke'])], context), []);
  assert.deepEqual(suggestions([], ctx()), []);
});

test('ideas are needed below five fitting ones', () => {
  const five = [1, 2, 3, 4, 5].map((n) => idea(`i${n}`));
  assert.equal(needIdeas(five, ctx()), false);
  assert.equal(needIdeas(five.slice(1), ctx()), true);
  assert.equal(needIdeas(five, ctx({ fridge: ['Gurke'] })), true);
  assert.equal(needIdeas(five, ctx({ profile: profile({ dishes: { i1: { count: 1 } } }) })), true);
});

test('the reason names what has to go first', () => {
  const chili = idea('Chili', ['Hackfleisch']);
  chili.why = 'Schön würzig.';
  assert.equal(reasonFor(chili, ctx({ mustGo: ['Hackfleisch'] })), 'Verbraucht, was weg muss: Hackfleisch.');
  assert.equal(reasonFor(chili, ctx()), 'Schön würzig.');
  const own = known('a', ['Karotte', 'Lauch']);
  assert.equal(reasonFor(own, ctx({ fridge: ['Karotte', 'Lauch'] })), 'Alles dafür ist da.');
  assert.equal(reasonFor(own, ctx({ fridge: ['Karotte'] })), 'Das meiste ist schon da.');
  const protein = known('p', []);
  protein.items = [item('x', 100, 200, 35)];
  assert.equal(reasonFor(protein, ctx({ restProtein: 40 })), 'Viel Eiweiß: etwa 35 g.');
  assert.equal(reasonFor(own, ctx()), 'In etwa 20 Minuten fertig.');
});

test('the example fridge and profile of the plan', () => {
  const of = (id, minutes, items, origin = 'starter') => ({ id, name: id, minutes, origin, items });
  const i = item;
  const dishes = [
    of('Shakshuka', 25, [i('Ei', 180, 140, 12), i('Dosentomaten', 300, 25, 1), i('Paprika', 100, 30, 1), i('Feta', 60, 260, 17), i('Zwiebel', 50, 30, 1)]),
    of('Spaghetti Bolognese', 30, [i('Spaghetti', 100, 360, 12), i('Hackfleisch', 150, 230, 19), i('Dosentomaten', 200, 25, 1), i('Karotten', 80, 35, 1)]),
    of('Hähnchen-Curry', 30, [i('Hähnchenbrust, roh', 150, 110, 23), i('Kokosmilch', 100, 190, 2), i('Reis, roh', 70, 350, 7)]),
    of('Reis-Bowl', 25, [i('Reis, roh', 70, 350, 7), i('Gurke', 100, 12, 1), i('Karotte', 80, 35, 1), i('Ei', 60, 140, 12)]),
    of('Pilzrisotto', 30, [i('Reis, roh', 80, 350, 7), i('Champignons', 200, 20, 3)]),
    of('Zucchini-Nudeln', 20, [i('Nudeln, roh', 100, 360, 12), i('Zucchini', 200, 20, 2), i('Feta', 50, 260, 17)], 'idea'),
  ];
  const context = ctx({
    fridge: ['Eier', 'rote Paprika', 'Zucchini', 'Feta', 'Hackfleisch', 'Karotten', 'Naturjoghurt', 'Gurke', 'Tomatenmark'],
    mustGo: ['Hackfleisch'],
    pantry: ['Nudeln', 'Reis', 'Zwiebeln', 'Knoblauch', 'Öl', 'Gewürze', 'Dosentomaten'],
    slotKcal: 650, restProtein: 50, maxMinutes: 30,
    profile: profile({
      dislikes: ['Pilze', 'Fisch', 'Rosinen'],
      dishes: Object.fromEntries(['Shakshuka', 'Spaghetti Bolognese', 'Hähnchen-Curry', 'Reis-Bowl'].map((id) => [id, { count: 5 }])),
    }),
  });
  const shown = ids(suggestions(dishes, context));
  assert.deepEqual(shown, ['Spaghetti Bolognese', 'Shakshuka', 'Zucchini-Nudeln']);
  assert.ok(!ids(rank(dishes, context)).includes('Pilzrisotto'));
});

const food = (name, grams, protein100, kcal100 = 100) => ({ name, grams, kcal100, protein100 });
const made = (id, items, extra) => ({ id, name: id, minutes: 20, origin: 'own', items, ...extra });
const salmon = () => [food('Lachs, roh', 140, 20), food('Kartoffeln, roh', 250, 2)];
const chicken = () => [food('Hähnchenbrust, roh', 150, 23), food('Reis, roh', 60, 8, 350)];

test('the main ingredient: the heaviest source of protein, else the filling side', () => {
  assert.equal(mainOf(salmon()), 'fisch');
  assert.equal(mainOf(chicken()), 'gefluegel');
  assert.equal(mainOf([food('Rote Linsen, trocken', 60, 23), food('Parmesan', 10, 35)]), 'linsen');
  assert.equal(mainOf([food('Tofu', 180, 15), food('Sojasoße', 15, 8)]), 'soja');
  // Too little protein to lead, and no false friends.
  assert.equal(mainOf([food('Nudeln, roh', 90, 4, 350), food('Ei, roh', 30, 13)]), 'nudeln');
  assert.equal(mainOf([food('Reis, roh', 70, 8, 350), food('Eiweißbrot', 100, 23, 220)]), 'reis');
  assert.equal(mainOf([food('Gurke', 100, 1)]), null);
  // The group of the food table decides what counts as protein.
  const side = { group: () => 'side' };
  assert.equal(mainOf([food('Lachssoße', 200, 20), food('Reis', 60, 8, 350)], side), 'reis');
});

test('recent mains: what was eaten today and on the two days before, not what waits', () => {
  const meal = (at, items, state = 'estimated') => ({ at: `${at}T12:00:00`, state, items });
  assert.deepEqual(recentMains([
    meal('2027-01-17', chicken()), meal('2027-01-18', salmon()), meal('2027-01-20', chicken(), 'waiting'),
  ], now), ['fisch']);
});

test('the same main ingredient counts less than the same dish, „muss weg“ and a full fridge', () => {
  const fish = made('fish', salmon());
  const lately = ctx({ recentMains: ['fisch'] });
  assert.equal(score(fish, lately) - score(fish, ctx()), -12);
  assert.equal(score(fish, { ...lately, prep: true }), score(fish, ctx({ prep: true })));
  const other = made('other', chicken());
  assert.ok(gain(fish, other, ctx({ recentMains: ['fisch'], mustGo: ['Lachs'] })) > 0);
  assert.ok(gain(fish, other, ctx({ recentMains: ['fisch'], fridge: ['Lachs', 'Kartoffeln'] })) > 0);
});

test('three of a kind: an equally good other one stands in, a much worse one does not', () => {
  const three = [made('a', salmon()), made('b', salmon()), made('c', salmon())];
  const near = made('d', chicken(), { minutes: 40 });
  const liked = profile({ dishes: { a: { rating: 1 }, b: { rating: 1 }, c: { rating: 1 } } });
  assert.deepEqual(ids(suggestions([...three, near], ctx())), ['a', 'b', 'd']);
  assert.deepEqual(ids(suggestions([...three, near], ctx({ profile: liked, maxMinutes: 30 }))), ['a', 'b', 'c']);
});

test('a list of earlier days orders, but hides nothing', () => {
  const fish = made('fish', salmon());
  const other = made('other', chicken());
  const fridge = ['Lachs', 'Kartoffeln'];
  assert.deepEqual(ids(suggestions([fish, other], ctx({ fridge }))), ['fish']);
  assert.deepEqual(ids(suggestions([fish, other], ctx({ fridge, fridgeAge: 1 }))), ['fish', 'other']);
  assert.ok(score(fish, ctx({ fridge })) > score(fish, ctx({ fridge, fridgeAge: 3 })));
});
