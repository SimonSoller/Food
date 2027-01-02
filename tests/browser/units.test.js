// Amounts in units: entries without the AI, grams computed from units, learned weights, „Meine Lebensmittel“ and the
// photographed table of values. The foods with units are invented and added to the table of the test server.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkAnswer, checkUnderWay, cutOff, EVENING, mealAnswer, onBoth, ROOT, seed, storedMeal, until } from './helpers.js';

const SHOTS = process.env.SHOTS;

const food = (name, units, kcal100 = 250) => ({
  name, aliases: [], group: 'side', kcal100, protein100: 8, carbs100: 40, fat100: 3, units,
});

/** Serves the table with some invented foods and loads it. */
async function withFoods(app) {
  const table = JSON.parse(await readFile(`${ROOT}/data/foods.json`, 'utf8'));
  table.foods.push(food('Testbrot', { Scheibe: 45, Portion: 45 }), food('Testobst', { Stück: 120 }, 90),
    food('Testmilch', { Glas: 250, Tasse: 150, Portion: 200 }, 60));
  app.server.overrides.set('data/foods.json', JSON.stringify(table));
  await app.reload();
}

const mine = async (app) => (await app.db('getValue', 'profile'))?.foods ?? [];
const meals = (app) => app.db('getAll', 'meals');
const toast = (app) => app.page.locator('#toast');
const sheet = (app) => app.page.getByRole('dialog');
const open = async (app, name) => {
  await app.meal(name).first().click();
  await app.settle();
};
const openMine = async (app) => {
  await app.tabButton('Mehr').click();
  await app.settle();
  // The tab comes back as it was left.
  if (await app.heading('Mehr').count()) await app.page.getByRole('button', { name: /^Meine Lebensmittel/ }).click();
  await app.heading('Meine Lebensmittel').waitFor();
  await app.settle();
};
async function shot(app, name) {
  if (!SHOTS || !app.device.startsWith('iPhone')) return;
  for (const look of ['dark', 'light']) {
    await app.page.evaluate((value) => window.appearance.set('look', value), look);
    await app.settle(); // colours change softly
    await app.page.screenshot({ path: `${SHOTS}/${name}-${look}.png` });
  }
  await app.page.evaluate(() => window.appearance.set('look', 'dark'));
}

onBoth('a simple entry with units is computed without asking, and says so', { ai: true }, async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.enter('2 Scheiben Testbrot, ein Glas Testmilch und 1 Testobst');
  await app.meal('Testbrot, Testmilch, Testobst').getByText(/nach Tabelle/).waitFor();
  assert.equal(app.google.requests.length, 0);
  await open(app, 'Testbrot, Testmilch, Testobst');
  await page.getByText('Aus der Nährwerttabelle, mit üblichen Gewichten.').waitFor();
  const rows = await page.locator('.item-open small').allInnerTexts();
  assert.match(rows[0], /^2 Scheiben · 225 kcal · 7 g Eiweiß$/);
  assert.match(rows[1], /^1 Glas · 150 kcal/);
  assert.match(rows[2], /^1 Stück · 108 kcal/);
  assert.equal(await page.getByRole('textbox', { name: 'Testbrot, Gramm' }).inputValue(), '90');
  await shot(app, 'meal-units');
  await app.button('Neu schätzen').waitFor();

  await app.button('Heute').first().click();
  await app.settle();
  await app.enter('etwas Testbrot');
  await until(() => app.google.requests.length === 1, 'the AI takes what is not certain');
});

onBoth('a changed weight is learned once the field is left, and „Nur diesmal“ takes back only the memory', async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.enter('2 Scheiben Testbrot');
  await open(app, 'Testbrot');
  const grams = page.getByRole('textbox', { name: 'Testbrot, Gramm' });
  await grams.fill('1');
  await grams.fill('120');
  assert.deepEqual(await mine(app), [], 'not with every key');
  await grams.blur();
  await toast(app).getByText('Gemerkt: 1 Scheibe Testbrot = 60 g').waitFor();
  await shot(app, 'toast');
  await until(async () => (await mine(app))[0]?.units.Scheibe === 60, 'stored');
  await toast(app).getByRole('button', { name: 'Nur diesmal' }).click();
  await until(async () => (await mine(app)).length === 0, 'forgotten');
  assert.equal(await grams.inputValue(), '120');
  const [meal] = await meals(app);
  assert.deepEqual([meal.items[0].grams, meal.items[0].count, meal.items[0].unit], [120, 2, 'Scheibe']);

  await grams.fill('123');
  await grams.blur();
  assert.deepEqual(await mine(app), [], 'less than 5 %');
  await grams.fill('130');
  await grams.blur();
  await until(async () => (await mine(app))[0]?.units.Scheibe === 65, 'learned');

  await app.button('Heute').first().click();
  await app.settle();
  await app.enter('1 Scheibe Testbrot');
  await until(async () => (await meals(app)).length === 2, 'entered');
  assert.equal((await meals(app)).find((m) => m.input === '1 Scheibe Testbrot').items[0].grams, 65);
});

onBoth('the sheet of an ingredient learns too and keeps it as an own food; what was cooked ahead learns nothing', async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.enter('1 Testobst');
  await open(app, 'Testobst');
  await page.locator('.item-open').click();
  await sheet(app).getByRole('textbox', { name: 'Menge' }).fill('200');
  await sheet(app).getByRole('button', { name: 'Übernehmen' }).click();
  await toast(app).getByText('Gemerkt: 1 Stück Testobst = 200 g').waitFor();
  await page.locator('.item-open').click();
  await sheet(app).getByRole('textbox', { name: 'kcal je 100 g' }).fill('77');
  await sheet(app).getByRole('button', { name: 'Als eigenes Lebensmittel merken' }).click();
  await toast(app).getByText('unter „Meine Lebensmittel“ gemerkt').waitFor();
  await until(async () => (await mine(app))[0]?.kcal100 === 77, 'stored');
  const [own] = await mine(app);
  assert.deepEqual([own.name, own.protein100, own.units], ['Testobst', 8, { Stück: 200 }]);

  const [meal] = await meals(app);
  await app.db('putRecord', 'meals', { ...meal, id: 'm-pre', name: 'Vorrat', source: 'prepared' });
  await app.db('putValue', 'profile', { ...(await app.db('getValue', 'profile')), foods: [] });
  await app.reload();
  await app.button('Heute').first().click();
  await app.settle();
  await open(app, 'Vorrat');
  const grams = page.getByRole('textbox', { name: 'Testobst, Gramm' });
  await grams.fill('300');
  await grams.blur();
  await app.settle();
  assert.deepEqual(await mine(app), []);
});

const counted = (name, parts) => ({
  ...mealAnswer(name, parts.map(([item, grams]) => [item, grams, 250, 8])),
  items: parts.map(([item, grams, count, unit]) => ({ name: item, grams, kcal100: 250, protein100: 8, carbs100: 40, fat100: 3, count, unit })),
});

onBoth('the grams of an AI answer come from the table and the own weights, in the check too', { clock: EVENING, ai: true }, async (app) => {
  const { google, page } = app;
  await withFoods(app);
  google.answers = [counted('Brotzeit', [['Testbrot', 70, 2, 'Scheibe'], ['Zauberwurst', 33, 3, 'Scheibe'], ['Zauberbrei', 210, 210, 'g']])];
  google.background = [{ value: { checks: [{ ref: 1, name: 'Brotzeit', reason: 'anders', items: counted('', [
    ['Testbrot', 30, 2, 'Scheibe'], ['Zauberwurst', 90, 3, 'Scheibe'], ['Zauberbrei', 210, 210, 'g']]).items }] } }];
  await app.enter('zwei Scheiben Testbrot mit Zauberwurst und Brei, etwa');
  await until(async () => (await meals(app))[0]?.state === 'estimated', 'estimated');
  await checkUnderWay(app);
  await app.reload();
  await until(async () => (await meals(app))[0]?.state === 'checked', 'checked');
  const [meal] = await meals(app);
  assert.deepEqual(meal.items.map((item) => [item.grams, item.count, item.unit]),
    [[90, 2, 'Scheibe'], [33, 3, 'Scheibe'], [210, undefined, undefined]]);
  assert.ok(!meal.review, 'another guess of a slice is no change');
  const request = google.requests[0].body;
  assert.match(request.contents[0].parts[0].text, /Anzahl und Einheit je Zutat/);
  assert.equal(request.generationConfig.responseSchema.properties.items.items.properties.unit.type, 'STRING');
  assert.ok(!JSON.stringify(google.starts.map((start) => start.body)).includes('foods'));
  await open(app, 'Brotzeit');
  assert.match((await page.locator('.item-open small').allInnerTexts())[1], /^3 Scheiben · 83 kcal/);
});

onBoth('„Meine Lebensmittel“: add, change, delete and take back; its values win over the table', async (app) => {
  const { page } = app;
  await withFoods(app);
  await openMine(app);
  await app.button('Hinzufügen').click();
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await sheet(app).getByRole('alert').getByText('Wie heißt das Lebensmittel?').waitFor();
  await sheet(app).getByRole('textbox', { name: 'Name' }).fill('Testbrot');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await sheet(app).getByRole('alert').getByText(/oder ein Gewicht/).waitFor();
  await sheet(app).getByRole('textbox', { name: 'kcal je 100 g' }).fill('200');
  await sheet(app).getByRole('textbox', { name: 'Eiweiß je 100 g' }).fill('12,5');
  await sheet(app).getByRole('combobox', { name: 'Gewicht hinzufügen' }).selectOption('Scheibe');
  await sheet(app).getByRole('textbox', { name: '1 Scheibe' }).fill('50');
  await sheet(app).getByRole('combobox', { name: 'Gewicht hinzufügen' }).selectOption('Packung');
  await sheet(app).getByRole('button', { name: '1 Packung entfernen' }).click();
  await shot(app, 'myfoods-form');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await page.getByText('200 kcal je 100 g · Scheibe 50 g').waitFor();
  await page.locator('dialog').waitFor({ state: 'detached' });
  await shot(app, 'myfoods-list');

  await app.tab('Heute');
  await app.settle();
  await app.enter('2 Scheiben Testbrot');
  await until(async () => (await meals(app)).length === 1, 'entered');
  const [meal] = await meals(app);
  assert.deepEqual([meal.items[0].grams, meal.items[0].kcal100, meal.items[0].from], [100, 200, 'mine']);

  await openMine(app);
  await page.locator('.meal-row').click();
  await sheet(app).getByRole('textbox', { name: '1 Scheibe' }).fill('55');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await page.getByText('200 kcal je 100 g · Scheibe 55 g').waitFor();
  await page.locator('.meal-row').click();
  await sheet(app).getByRole('button', { name: 'Löschen' }).click();
  await page.getByText(/^Noch keine\./).waitFor();
  await toast(app).getByRole('button', { name: 'Rückgängig' }).click();
  await page.getByText('200 kcal je 100 g · Scheibe 55 g').waitFor();
  assert.deepEqual((await mine(app))[0].units, { Scheibe: 55 });
});

onBoth('„Von Hand“ offers the usual amounts of the table and of the own food', async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.db('putValue', 'profile', { foods: [
    { id: 'f1', name: 'Testmilch', units: { Glas: 300 } },
    { id: 'f2', name: 'Testriegel', kcal100: 400, units: { Stück: 45 } },
  ] });
  await app.reload();
  await app.button('Von Hand').click();
  const name = sheet(app).getByRole('textbox', { name: 'Lebensmittel' });
  await name.fill('Testmil');
  await sheet(app).getByRole('button', { name: /^Testmilch/ }).click();
  await sheet(app).getByRole('button', { name: '1 Glas 300 g' }).click();
  await sheet(app).getByRole('button', { name: '1 Portion 200 g' }).waitFor();
  assert.equal(await sheet(app).getByRole('textbox', { name: 'Menge' }).inputValue(), '300');
  await shot(app, 'manual');
  await sheet(app).getByRole('button', { name: 'Weitere Zutat' }).click();
  await name.fill('testr');
  await sheet(app).getByRole('button', { name: /^Testriegel/ }).click();
  await sheet(app).getByRole('button', { name: '1 Stück 45 g' }).click();
  await sheet(app).getByRole('textbox', { name: 'Menge' }).fill('40');
  await sheet(app).getByRole('button', { name: 'Eintragen', exact: true }).click();
  await until(async () => (await meals(app)).length === 1, 'entered');
  const [meal] = await meals(app);
  assert.deepEqual(meal.items.map((item) => [item.name, item.grams, item.unit, item.from]),
    [['Testmilch', 300, 'Glas', 'table'], ['Testriegel', 40, undefined, 'mine']]);
  assert.equal(await page.getByRole('dialog').count(), 0);
});

/** A picture made in the page, wider than any that is sent. */
async function chooseLabel(app) {
  const data = await app.page.evaluate(() => Object.assign(document.createElement('canvas'), { width: 2000, height: 1000 })
    .toDataURL('image/jpeg').split(',')[1]);
  const chooser = app.page.waitForEvent('filechooser');
  await sheet(app).getByRole('button', { name: 'Nährwerttabelle fotografieren' }).click();
  await (await chooser).setFiles({ name: 'label.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') });
}

onBoth('a photographed table of values only fills the form; the picture is not kept', { ai: true }, async (app) => {
  const { google, page } = app;
  google.answers = [500, 500, 500, { name: 'Testriegel', kcal100: 412, protein100: 31, carbs100: null, fat100: 14, portionGrams: 45, packGrams: null }];
  await openMine(app);
  await app.button('Hinzufügen').click();
  await chooseLabel(app);
  await until(() => google.requests.length >= 1, 'asked');
  await sheet(app).getByText(/Google hat nicht geantwortet/).waitFor();
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await until(async () => !(await app.db('getValue', 'estimates'))?.label, 'dropped with the form');

  await app.button('Hinzufügen').click();
  await chooseLabel(app);
  await page.waitForFunction(() => document.querySelector('dialog input[aria-label="kcal je 100 g"]')?.value === '412');
  assert.equal(await sheet(app).getByRole('textbox', { name: 'Name' }).inputValue(), 'Testriegel');
  assert.equal(await sheet(app).getByRole('textbox', { name: 'Kohlenhydrate je 100 g' }).inputValue(), '');
  assert.equal(await sheet(app).getByRole('textbox', { name: '1 Portion' }).inputValue(), '45');
  assert.equal(google.requests.length, 4);
  assert.equal(google.requests[3].body.contents[0].parts[1].inlineData.mimeType, 'image/jpeg');
  // Small print: a table of values goes with 1600 px on its long edge.
  const width = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${data}`;
    await image.decode();
    return image.naturalWidth;
  }, google.requests[3].body.contents[0].parts[1].inlineData.data);
  assert.equal(width, 1600);
  assert.deepEqual(await mine(app), [], 'the person saves');
  assert.deepEqual(await app.db('getAll', 'photos'), []);
  assert.equal((await app.db('getValue', 'counter')).flashLite, 3);
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await until(async () => (await mine(app))[0]?.units?.Portion === 45, 'stored');
});

onBoth('without the AI the photo of a table says how to get it, and sends nothing', async (app) => {
  await openMine(app);
  await app.button('Hinzufügen').click();
  await sheet(app).getByRole('button', { name: 'Nährwerttabelle fotografieren' }).click();
  await toast(app).getByText(/Das geht mit KI/).waitFor();
  assert.equal(app.google.requests.length, 0);
});

onBoth('two tabs keep each other\'s foods', async (app) => {
  const { page } = app;
  const other = await app.context.newPage();
  await other.goto(app.server.url);
  await other.getByRole('heading', { level: 1 }).waitFor();
  const add = async (target, name) => {
    await target.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Mehr', exact: true }).click();
    await target.getByRole('button', { name: /^Meine Lebensmittel/ }).click();
    await app.settle();
    await target.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await target.getByRole('textbox', { name: 'Name' }).fill(name);
    await target.getByRole('textbox', { name: 'kcal je 100 g' }).fill('100');
    await target.getByRole('button', { name: 'Speichern' }).click();
  };
  await add(other, 'Testmus eins');
  await until(async () => (await mine(app)).length === 1, 'stored');
  await add(page, 'Testmus zwei');
  await until(async () => (await mine(app)).length === 2, 'both');
  await other.getByText('Testmus zwei', { exact: true }).waitFor();
});

onBoth('own foods are in the backup, gone with „Alles löschen“ and back with the restore', async (app) => {
  const { page } = app;
  const foods = [{ id: 'f1', name: 'Testriegel', kcal100: 400, units: { Stück: 45 } }];
  await app.db('putValue', 'profile', { foods });
  await app.reload();
  await page.evaluate(() => { navigator.canShare = () => false; });
  await app.tab('Mehr');
  const download = page.waitForEvent('download');
  await app.button('Sicherung erstellen').click();
  const file = await readFile(await (await download).path(), 'utf8');
  assert.deepEqual(JSON.parse(file).profile.foods, foods);
  await app.button('Alles löschen').click();
  await sheet(app).getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.deepEqual(await mine(app), []);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await sheet(app).getByRole('button', { name: 'Überschreiben' }).click();
  await page.getByText('Sicherung wiederhergestellt').waitFor();
  assert.deepEqual(await mine(app), foods);
  await page.getByRole('button', { name: /^Meine Lebensmittel/ }).getByText('1', { exact: true }).waitFor();
});

onBoth('at 320 px with large text nothing is cut: meal, list, form, sheets and toast', async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.db('putRecord', 'meals', storedMeal('m1', 'Lange Brotzeit', [['Testbrot', 90, 250]], { at: new Date().toISOString() }));
  const [stored] = await meals(app);
  await app.db('putRecord', 'meals', { ...stored, items: [{ ...stored.items[0], count: 2, unit: 'Scheibe' }] });
  await app.db('putValue', 'profile', { foods: [{ id: 'f1', name: 'Donaudampfschifffahrtsmüsliriegelmischung', kcal100: 400,
    units: { Stück: 45, Schüssel: 300, Handvoll: 30, Packung: 500, Portion: 60 } }] });
  await app.reload();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  const fine = async (where) => assert.deepEqual([where, await cutOff(page)], [where, []]);
  await open(app, 'Lange Brotzeit');
  await fine('meal');
  const grams = page.getByRole('textbox', { name: 'Testbrot, Gramm' });
  await grams.fill('140');
  await grams.blur();
  await toast(app).getByText(/Gemerkt/).waitFor();
  await fine('toast');
  await page.locator('.item-open').click();
  await fine('ingredient');
  await sheet(app).getByRole('button', { name: 'Abbrechen' }).click();
  await openMine(app);
  await fine('list');
  await page.locator('.meal-row').filter({ hasText: 'Donau' }).click();
  await fine('form');
  await sheet(app).getByRole('button', { name: 'Abbrechen' }).click();
  // The meal that was left there, then the start of the tab.
  await app.tabButton('Heute').click();
  await app.tabButton('Heute').click();
  await app.heading('Heute').waitFor();
  await app.settle();
  await app.button('Von Hand').click();
  await sheet(app).getByRole('textbox', { name: 'Lebensmittel' }).fill('Testmilch');
  await sheet(app).getByRole('button', { name: '1 Tasse 150 g' }).waitFor();
  await fine('manual');
  await shot(app, 'small');
});

onBoth('a meal of own foods only says that its values are one\'s own', async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.db('putValue', 'profile', {
    ...(await app.db('getValue', 'profile')),
    foods: [{ id: 'f1', name: 'Testriegel', kcal100: 400, protein100: 20, units: { Stück: 45 } }],
  });
  await app.reload();
  await app.enter('2 Testriegel');
  await open(app, 'Testriegel');
  await page.getByText('Mit deinen eigenen Werten.').waitFor();

  await app.button('Heute').first().click();
  await app.settle();
  await app.enter('1 Testriegel, 1 Testobst');
  await open(app, 'Testriegel, Testobst');
  await page.getByText('Aus der Nährwerttabelle, mit üblichen Gewichten.').waitFor();
});

onBoth('a weight is learned once when the screen is left while its field still has the focus', async (app) => {
  const { page } = app;
  await withFoods(app);
  await app.enter('2 Scheiben Testbrot');
  await open(app, 'Testbrot');
  // As on iOS: a field that is taken out of the page tells nothing (Chromium would).
  await page.evaluate(() => {
    window.changes = 0;
    let removing = false;
    const { remove } = Element.prototype;
    Element.prototype.remove = function removeQuietly() {
      removing = true;
      try { remove.call(this); } finally { removing = false; }
    };
    window.addEventListener('change', (event) => {
      if (removing) event.stopImmediatePropagation();
      else window.changes += 1;
    }, true);
  });
  const grams = page.getByRole('textbox', { name: 'Testbrot, Gramm' });
  await grams.fill('120');
  await page.goBack(); // as a swipe does: nothing else takes the focus
  await toast(app).getByText('Gemerkt: 1 Scheibe Testbrot = 60 g').waitFor();
  await until(async () => (await mine(app))[0]?.units.Scheibe === 60, 'stored');
  assert.equal(await page.evaluate(() => window.changes), 1);
  await toast(app).getByRole('button', { name: 'Nur diesmal' }).click();
  await until(async () => (await mine(app)).length === 0, 'learned only once, so taken back whole');
});

onBoth('a weight of one’s own for a spray of oil, then typed without asking, whole at 320 px', { ai: true }, async (app) => {
  const { page } = app;
  await openMine(app);
  await app.button('Hinzufügen').click();
  await sheet(app).getByRole('textbox', { name: 'Name' }).fill('Olivenöl');
  await sheet(app).getByRole('textbox', { name: 'Auch genannt' }).fill('Öl');
  await sheet(app).getByRole('combobox', { name: 'Gewicht hinzufügen' }).selectOption('Sprühstoß');
  await sheet(app).getByRole('textbox', { name: '1 Sprühstoß' }).fill('0,3');
  await page.setViewportSize({ width: 320, height: 640 });
  await app.settle();
  assert.deepEqual(await cutOff(page), []);
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await page.getByText('Sprühstoß 0,3 g').waitFor();
  await page.locator('dialog').waitFor({ state: 'detached' });

  await app.tab('Heute');
  await app.settle();
  await app.enter('2 Sprüher Öl');
  await app.meal('Olivenöl').getByText(/nach Tabelle/).waitFor();
  assert.equal(app.google.requests.length, 0);
  await open(app, 'Olivenöl');
  assert.match(await page.locator('.item-open small').innerText(), /^2 Sprühstöße · 5 kcal/);
  const grams = page.getByRole('textbox', { name: 'Olivenöl, Gramm' });
  assert.equal(await grams.inputValue(), '0,6');
  assert.deepEqual(await cutOff(page), []);

  // A lighter weight than other units can have is learned too.
  await grams.fill('0,4');
  await grams.blur();
  await toast(app).getByText('Gemerkt: 1 Sprühstoß Olivenöl = 0,2 g').waitFor();
});
