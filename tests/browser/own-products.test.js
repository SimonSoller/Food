// Own products recognised in typed and spoken text, the card for a frequent product, the log of corrections and
// „Tabelle verbessern“. Every food here is invented.
import assert from 'node:assert/strict';
import { checkUnderWay, cutOff, EVENING, mealAnswer, onBoth, seed, storedMeal, until } from './helpers.js';
import { speak } from './voice-helpers.js';

const SHOTS = process.env.SHOTS;

const meals = (app) => app.db('getAll', 'meals');
const profile = async (app) => (await app.db('getValue', 'profile')) ?? {};
const log = async (app) => (await app.db('getValue', 'corrections')) ?? [];
const sheet = (app) => app.page.getByRole('dialog');
const prompt = (request) => request.body.contents[0].parts[0].text;

async function shot(app, name) {
  if (!SHOTS || !app.device.startsWith('iPhone')) return;
  await app.page.setViewportSize({ width: 390, height: 844 });
  for (const look of ['dark', 'light']) {
    await app.page.evaluate((value) => window.appearance.set('look', value), look);
    await app.settle();
    await app.page.screenshot({ path: `${SHOTS}/${name}-${look}.png` });
  }
  await app.page.evaluate(() => window.appearance.set('look', 'dark'));
}

const MINE = [
  { id: 'f1', name: 'Zauberskyr Himbeere', aliases: ['Beerenbecher'], kcal100: 77, protein100: 9, units: { Becher: 180 } },
  { id: 'f2', name: 'Geheimnudeln', aliases: ['Versteckname'], kcal100: 355, protein100: 12 },
];
const answer = (name, grams = 180) => ({ ...mealAnswer('Frühstück', [[name, grams, 150, 5]]) });

onBoth('an own product in the typed text is asked for by its words and takes its values', { ai: true }, async (app) => {
  const { google, page } = app;
  await app.db('putValue', 'profile', { foods: MINE });
  await app.reload();
  google.answers = [answer('Zauberskyr Himbeere mild'), answer('Beerenbecher')];
  await app.enter('etwas Zauberskyr Himbeere mit Zimtglasur');
  await until(async () => (await meals(app))[0]?.state === 'estimated', 'estimated');
  let [meal] = await meals(app);
  assert.deepEqual([meal.items[0].name, meal.items[0].kcal100, meal.items[0].from], ['Zauberskyr Himbeere', 77, 'mine']);
  assert.match(prompt(google.requests[0]), /mit genau diesem Namen: „Zauberskyr Himbeere“\./);
  assert.doesNotMatch(JSON.stringify(google.requests[0].body), /Beerenbecher|Geheim|Versteck/);

  // Under its other name.
  await app.enter('noch ein Beerenbecher am Abend');
  await until(async () => (await meals(app)).filter((m) => m.state === 'estimated').length === 2, 'estimated');
  meal = (await meals(app)).find((m) => m.input.startsWith('noch'));
  assert.deepEqual([meal.items[0].name, meal.items[0].kcal100], ['Zauberskyr Himbeere', 77]);
  assert.match(prompt(google.requests[1]), /mit genau diesem Namen: „Beerenbecher“\./);
  assert.doesNotMatch(JSON.stringify(google.requests[1].body), /Zauberskyr|Geheim|Versteck/);
  await page.getByText('Frühstück').first().waitFor();
});

onBoth('a spoken text names the product only in the answer, and the check keeps it', { clock: EVENING, ai: true }, async (app) => {
  const { google } = app;
  await app.db('putValue', 'profile', { foods: MINE });
  await app.reload();
  google.answers = [{ ...answer('Zauberskyr Himbeere Natur'), said: 'ein Zauberskyr Himbeere' }];
  google.background = [{ value: { checks: [{ ref: 1, name: 'Frühstück', reason: '',
    items: answer('Zauberskyr Himbeere Frucht').items }] } }];
  await speak(app);
  await app.button('Fertig').click();
  await app.button('Eintragen').click();
  await until(async () => ['estimated', 'checked'].includes((await meals(app))[0]?.state), 'heard');
  const [meal] = await meals(app);
  assert.deepEqual([meal.items[0].name, meal.items[0].kcal100], ['Zauberskyr Himbeere', 77]);
  assert.doesNotMatch(JSON.stringify(google.requests[0].body), /Zauberskyr|Geheim/);
  await checkUnderWay(app);
  await app.reload();
  await until(async () => (await meals(app))[0]?.state === 'checked', 'checked');
  const sent = JSON.stringify(google.starts[0].body);
  assert.match(sent, /Feste Produkte: „Zauberskyr Himbeere“/);
  assert.doesNotMatch(sent, /Geheim|Versteck|Beerenbecher/);
  assert.equal((await meals(app))[0].items[0].name, 'Zauberskyr Himbeere');
});

const often = () => ['m1', 'm2', 'm3'].map((id, i) => storedMeal(id, `Pause ${id}`, [['Wunderkeks Kakao', 40, 410]],
  // None yesterday: a day with one entry would be asked about first.
  { at: `2027-01-0${i + 1}T10:00:00+01:00`, state: 'checked' }));

onBoth('a product that comes up often: photograph the pack, and its old name finds it', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  google.answers = [{ name: 'Kakaotaler', kcal100: 480, protein100: 6, carbs100: 60, fat100: 20, portionGrams: 25, packGrams: null }];
  await seed(app, often());
  const card = page.getByText('„Wunderkeks Kakao“ kommt öfter vor. Fotografiere einmal die Packung, dann stimmen die Werte.');
  await card.waitFor();
  await shot(app, 'card');
  assert.deepEqual(await cutOff(page), []);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Packung fotografieren').click();
  assert.equal(await sheet(app).getByRole('textbox', { name: 'Name' }).inputValue(), 'Wunderkeks Kakao');
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]);
  await (await chooser).setFiles({ name: 'label.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') });
  await page.waitForFunction(() => document.querySelector('dialog input[aria-label="kcal je 100 g"]')?.value === '480');
  await sheet(app).getByRole('textbox', { name: 'Name' }).fill('Zaubertaler');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await until(async () => (await profile(app)).foods?.length === 1, 'stored');
  assert.deepEqual((await profile(app)).foods[0].aliases, ['Wunderkeks Kakao']);
  await card.waitFor({ state: 'detached' });

  await app.tab('Mehr');
  await page.getByRole('button', { name: /^Meine Lebensmittel/ }).click();
  await app.settle();
  await page.locator('.meal-row').click();
  const also = sheet(app).getByRole('textbox', { name: 'Auch genannt' });
  assert.equal(await also.inputValue(), 'Wunderkeks Kakao');
  await shot(app, 'form');
  await also.fill('a, b, c, d, e, f');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await sheet(app).getByRole('alert').getByText('Höchstens 5 Zweitnamen.').waitFor();
  await also.fill('Kakaoding, 1,5er');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await until(async () => (await profile(app)).foods[0].aliases.length === 2, 'saved');
  assert.deepEqual((await profile(app)).foods[0].aliases, ['Kakaoding', '1,5er']);
  await app.button('Hinzufügen').click();
  await sheet(app).getByRole('textbox', { name: 'Name' }).fill('kakaoding');
  await sheet(app).getByRole('textbox', { name: 'kcal je 100 g' }).fill('1');
  await sheet(app).getByRole('button', { name: 'Speichern' }).click();
  await sheet(app).getByRole('alert').getByText(/gibt es schon/).waitFor();
});

onBoth('„Nicht mehr fragen“ holds, and without the AI nothing is offered', { clock: EVENING }, async (app) => {
  const { page } = app;
  for (const meal of often()) await app.db('putRecord', 'meals', meal);
  await app.reload();
  assert.equal(await app.button('Packung fotografieren').count(), 0);
  await app.enableAi();
  await app.button('Nicht mehr fragen').click();
  await app.button('Packung fotografieren').waitFor({ state: 'detached' });
  await until(async () => (await profile(app)).noPack?.[0] === 'wunderkeks kakao', 'stored');
  await app.reload();
  assert.equal(await page.getByText(/kommt öfter vor/).count(), 0);
});

onBoth('changes are logged once, and „Tabelle verbessern“ shows them without anything private', { clock: EVENING }, async (app) => {
  const { page } = app;
  const stored = often().map((meal, i) => ({ ...meal, at: `2027-01-05T0${i + 7}:00:00+01:00`, input: 'GEHEIMTEXT' }));
  stored[0].items.push({ name: 'Testöl', grams: 10, kcal100: 880, protein100: 0, carbs100: 0, fat100: 100, from: 'ai', count: 1, unit: 'EL' });
  for (const meal of stored) await app.db('putRecord', 'meals', meal);
  await app.db('putValue', 'profile', { body: { weight: 77 }, dislikes: ['Geheimnis'] });
  await app.reload();
  await app.meal('Pause m1').click();
  await app.settle();
  const grams = page.getByRole('textbox', { name: 'Wunderkeks Kakao, Gramm' });
  await grams.fill('50');
  await grams.fill('60');
  await grams.blur();
  await until(async () => (await log(app))[0]?.after.grams === 60, 'one entry');
  assert.equal((await log(app)).length, 1);
  await grams.fill('40');
  await grams.blur();
  await until(async () => (await log(app)).length === 0, 'changed back');
  const oil = page.getByRole('textbox', { name: 'Testöl, Gramm' });
  await oil.fill('20');
  await oil.blur();
  await page.locator('#toast').getByRole('button', { name: 'Nur diesmal' }).click();
  await until(async () => (await log(app)).length === 0, 'only this time');
  await grams.fill('65');
  await grams.blur();
  await until(async () => (await log(app)).length === 1, 'logged');

  await app.tabButton('Mehr').click();
  await app.settle();
  await page.evaluate(() => {
    navigator.share = async (data) => { window.shared = data.text; };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copied = text; } } });
  });
  await app.button('Tabelle verbessern').click();
  await sheet(app).getByRole('heading', { name: 'Fehlt in der Tabelle' }).waitFor();
  await sheet(app).getByRole('heading', { name: 'Von dir berichtigt' }).waitFor();
  await app.settle();
  await shot(app, 'export');
  assert.deepEqual(await cutOff(page), []);
  await sheet(app).getByRole('button', { name: 'Testöl herausnehmen' }).click();
  await sheet(app).getByRole('button', { name: 'Kopieren' }).click();
  await page.getByText('Kopiert', { exact: true }).waitFor();
  const text = await page.evaluate(() => window.copied);
  assert.match(text, /^Food: Tabelle verbessern\n\nFehlt in der Tabelle\n- Wunderkeks Kakao: 3×, .+ g je Portion, /);
  assert.match(text, /Von dir berichtigt\n- Wunderkeks Kakao: 40 g → 65 g/);
  assert.doesNotMatch(text, /Testöl|Pause|GEHEIM|Geheimnis|2027|0\d:00|77|m1/);
  await app.button('Tabelle verbessern').click();
  await sheet(app).getByRole('button', { name: 'Teilen' }).click();
  await page.waitForFunction(() => window.shared?.includes('Testöl'));

  // Not in the backup, and gone with „Alles löschen“.
  await page.evaluate(() => { navigator.canShare = () => false; });
  const download = page.waitForEvent('download');
  await app.button('Sicherung erstellen').click();
  const file = await (await import('node:fs/promises')).readFile(await (await download).path(), 'utf8');
  assert.ok(!file.includes('corrections'));
  await app.button('Alles löschen').click();
  await sheet(app).getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.deepEqual(await log(app), []);
  await app.button('Tabelle verbessern').click();
  await sheet(app).getByText('Noch nichts zu melden.').waitFor();
});

onBoth('a visible check is logged, and „Rückgängig“ takes it out', { clock: EVENING }, async (app) => {
  const { google } = app;
  google.background = [{ value: { checks: [{ ref: 1, name: 'Pause', reason: 'mehr', items: mealAnswer('', [['Wunderkeks Kakao', 90, 410, 10]]).items }] } }];
  await seed(app, [storedMeal('m1', 'Pause', [['Wunderkeks Kakao', 40, 410]])]);
  await until(async () => (await log(app)).length === 1, 'logged');
  const [entry] = await log(app);
  assert.deepEqual([entry.kind, entry.before.grams, entry.after.grams], ['check', 40, 90]);
  await app.button('Rückgängig').click();
  await until(async () => (await log(app)).length === 0, 'taken out');
});
