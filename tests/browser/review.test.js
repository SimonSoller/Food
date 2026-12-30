// What an independent review found: the banner, a second fridge photo, suggested steps, what is in the stock, cooking
// fitted to the goal, a model that is gone and the size of a check.
import assert from 'node:assert/strict';
import { checkAnswer, cutOff, EVENING, KEY, onBoth, seed, storedMeal, until } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const item = (name, grams, kcal100, protein100) => ({
  name, grams, kcal100, protein100, carbs100: 10, fat100: 5, from: 'table',
});
const OWN = {
  id: 'd1', name: 'Testtopf', minutes: 30, reheats: true, origin: 'own', steps: [],
  items: [item('Rinderhackfleisch, roh', 125, 200, 20), item('Reis, roh', 60, 350, 7)],
};

async function openOwn(app, profile) {
  if (profile) await app.db('putValue', 'profile', profile);
  await app.db('putRecord', 'dishes', OWN);
  await app.reload();
  await app.tab('Einstellungen');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await app.page.getByRole('button', { name: /^Testtopf/ }).click();
  await app.settle();
}

onBoth('the banner stays when a later write works', async (app) => {
  const { page } = app;
  app.server.overrides.set('data/foods.json', 'no table');
  await app.reload();
  await page.getByText('Die Nährwerttabelle fehlt.').waitFor();
  await app.enter('Zauberbrei');
  await app.settle();
  assert.ok(await page.getByText('Die Nährwerttabelle fehlt.').isVisible());
  app.errors.length = 0; // the missing table is logged, as meant
});

onBoth('a second fridge photo takes the waiting one along', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [{ found: ['Eier'] }];
  await app.db('putValue', 'intro', 'done');
  await app.reload();
  await app.tab('Vorschläge');
  const photos = async (n) => {
    const chooser = page.waitForEvent('filechooser');
    await app.button('Foto').click();
    await (await chooser).setFiles(Array.from({ length: n }, (_, i) => ({ name: `${i}.png`, mimeType: 'image/png', buffer: PNG })));
  };
  const waiting = async () => (await app.db('getAll', 'photos')).map((record) => record.images.length);
  await app.context.setOffline(true);
  await photos(1);
  await page.getByText('Wartet auf Netz.').waitFor();
  await photos(2);
  await until(async () => String(await waiting()) === '3', 'three pictures in one record');
  await photos(2);
  await page.getByText('Es passen nur 4 Bilder zusammen.').waitFor();
  await until(async () => String(await waiting()) === '4', 'four');
  await app.context.setOffline(false);
  await app.button('Eier entfernen').waitFor();
  assert.equal(google.requests.length, 1);
  assert.equal(google.requests[0].body.contents[0].parts.filter((part) => part.inlineData).length, 4);
});

onBoth('suggested steps with something not eaten are not taken', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [{ steps: ['Anbraten.', 'Parmesan darüber reiben.'] }];
  await openOwn(app, { dislikes: ['Parmesan', 'Reis'] });
  await app.button('Koche ich').click();
  await app.settle();
  await app.button('Schritte vorschlagen').click();
  await page.getByText('Google hat nicht geantwortet.').waitFor();
  assert.deepEqual((await app.db('getRecord', 'dishes', 'd1')).steps, []);
  const sent = google.requests[0].body.contents[0].parts[0].text;
  assert.match(sent, /Nicht verwenden: Parmesan\n/); // the rice of the own dish is no reason
});

onBoth('what was cooked ahead is named first and not suggested again', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'intro', 'done');
  await app.db('putValue', 'profile', { dishes: { 'starter-chili': { rating: 1, count: 5 } } });
  await app.reload();
  await app.tab('Vorschläge');
  const card = page.getByRole('article', { name: 'Chili con Carne' });
  await card.waitFor();
  await app.db('putRecord', 'prepared', {
    id: 'p1', dishId: 'starter-chili', name: 'Chili con Carne', cookedAt: '2027-01-03', portions: 3, left: 2,
    items: [item('Testbrei', 300, 150, 10)], potGrams: null,
  });
  await app.reload();
  await app.tab('Vorschläge');
  const stock = page.locator('[data-key$="stock"]');
  await stock.getByText('noch 2 Portionen · heute aufessen').waitFor();
  assert.equal(await card.count(), 0);
  assert.equal(await page.locator('.suggestion').count(), 3);
  assert.ok((await stock.boundingBox()).y < (await page.locator('.suggestion').first().boundingBox()).y);
  await stock.getByRole('button', { name: /^Chili/ }).click();
  await app.settle();
  await app.heading('Chili con Carne').waitFor();
  await app.button('Vorschläge').first().click();
  await app.settle();
  await page.getByRole('switch', { name: 'Zum Vorkochen' }).check();
  assert.equal(await stock.count(), 0);
});

onBoth('„Neue Ideen holen“ is always there with the AI, quiet while there is enough', { ai: true, clock: NOON }, async (app) => {
  await app.db('putValue', 'intro', 'done');
  await app.reload();
  await app.tab('Vorschläge');
  assert.equal(await app.page.locator('.suggestion').count(), 3);
  assert.match(await app.button('Neue Ideen holen').getAttribute('class'), /\bquiet\b/);
  const other = await app.button('Andere zeigen').boundingBox();
  assert.ok((await app.button('Neue Ideen holen').boundingBox()).y >= other.y + other.height - 1);
});

onBoth('cooking an own dish is fitted: several portions for lunch or as chosen, and can be left as it is', {
  clock: '2027-01-05T19:00:00+01:00',
}, async (app) => {
  const { page } = app;
  await openOwn(app, { goal: { kcal: 2000, protein: 100, direction: 'keep' } });
  await app.button('Koche ich').click();
  await app.settle();
  const amounts = () => page.locator('.recipe strong').allTextContents();
  const radio = (name) => page.getByRole('radio', { name, exact: true });
  assert.ok(await radio('Mittag').isChecked());
  const fit = page.getByRole('switch', { name: 'An mein Ziel anpassen' });
  assert.ok(await fit.isChecked());
  // 2000 × 35 % for lunch: more rice than in the dish, the meat stays.
  const lunch = await amounts();
  assert.deepEqual([lunch[0], lunch[1] === '180 g'], ['375 g', false]);
  await radio('Frühstück').click();
  assert.notDeepEqual(await amounts(), lunch);
  await fit.uncheck();
  assert.deepEqual(await amounts(), ['375 g', '180 g']);
  assert.deepEqual(await cutOff(page), []);
  await fit.check();
  await radio('Abend').click();
  await app.button('Eine Portion weniger').click();
  await app.button('Eine Portion weniger').click();
  assert.equal(await radio('Mittag').count(), 0); // one portion: today's meal by the time
  await app.button('Eine Portion mehr').click();
  const shown = await amounts();
  await app.button('Gekocht, in den Vorrat').click();
  await page.getByText('2 Portionen im Vorrat').waitFor();
  const [entry] = await app.db('getAll', 'prepared');
  assert.deepEqual(entry.items.map((entry) => `${entry.grams * 2} g`), shown);
});

onBoth('without a goal cooking shows no choice and no switch', async (app) => {
  await openOwn(app);
  await app.button('Koche ich').click();
  await app.settle();
  assert.equal(await app.page.getByRole('radio').count(), 0);
  assert.equal(await app.page.getByRole('switch').count(), 0);
});

onBoth('„Heute“: the stock stands above what was checked', async (app) => {
  const { page } = app;
  await app.db('putRecord', 'prepared', {
    id: 'p1', dishId: 'd1', name: 'Testtopf', cookedAt: '2027-01-05', portions: 3, left: 2, items: OWN.items, potGrams: null,
  });
  const meal = storedMeal('m1', 'Brei', [['Zauberbrei', 300, 100]], { state: 'checked' });
  await app.db('putRecord', 'meals', { ...meal, review: { before: { name: 'Brei', items: meal.items, portion: 1 }, reason: 'x' } });
  await app.reload();
  const top = async (locator) => (await locator.boundingBox()).y;
  assert.ok(await top(page.getByRole('region', { name: 'Testtopf' })) < await top(page.getByRole('region', { name: 'Nachgeprüft' })));
});

onBoth('a model Google no longer has is named in the settings until the key changes', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  google.background = [{ status: 404 }, {}];
  await seed(app, [storedMeal('m1', 'Brei', [['Zauberbrei', 200, 100]])]);
  await until(() => google.starts.length === 2, 'the stand-in');
  await app.tab('Einstellungen');
  const line = page.getByText('Das Modell Helium gibt es bei Google nicht mehr.');
  await line.waitFor();
  assert.equal(await page.locator('#error').isVisible(), false);
  assert.equal(await page.getByText('Das Modell Hydrogen').count(), 0);
  await app.unfoldKey();
  await page.getByRole('textbox', { name: 'Schlüssel' }).or(page.locator('input[type="password"]')).fill(`${KEY}2`);
  await line.waitFor({ state: 'detached' });
});

onBoth('the pictures of one check stay under 14 MB; the rest waits for the next', { clock: EVENING }, async (app) => {
  const { google } = app;
  const meals = [1, 2, 3].map((n) => storedMeal(`m${n}`, `Brei ${n}`, [['Zauberbrei', 200, 100]], {
    at: `2027-01-05T1${n}:00:00+01:00`, photo: `f${n}`,
  }));
  for (const n of [1, 2, 3]) {
    await app.page.evaluate(async (i) => {
      const db = await import(new URL('db.js', location.href).href);
      await db.putRecord('photos', { id: `f${i}`, at: Date.now(), images: ['a'.repeat(6_000_000)] });
    }, n);
  }
  google.background = [{ value: checkAnswer([1, [['Zauberbrei', 300, 100, 5]], 'x']) }];
  await seed(app, meals);
  await until(() => google.starts.length === 1, 'start');
  const [made] = google.starts;
  assert.equal(made.body.input.filter((part) => part.type === 'image').length, 2);
  assert.match(made.body.input[0].text, /ref 1: Brei 3[^]*ref 2: Brei 2/);
  assert.doesNotMatch(made.body.input[0].text, /Brei 1/);
  const job = (await app.db('getValue', 'background')).check;
  assert.deepEqual(job.snapshot.map((was) => was.id), ['m3', 'm2']);
});
