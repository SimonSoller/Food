// Estimating with the faked Google: the answer, waiting for the network, overload, quota and a refused key.
import assert from 'node:assert/strict';
import { KEY, mealAnswer, onBoth, until } from './helpers.js';

const QUARK = mealAnswer('Quark mit Banane', [['Magerquark', 250, 67, 12], ['Zauberpulver', 10, 400, 20]], '1 kleine Portion');
const NOON = '2027-01-05T12:00:00+01:00';
const counted = async (app) => (await app.db('getValue', 'counter')).flashLite;
const stored = async (app) => (await app.db('getAll', 'meals'));

onBoth('a text is shown at once and gets its values from the answer', { ai: true }, async (app) => {
  const { google, page } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: QUARK }];
  await app.enter('Quark und Banane');
  await app.meal('Quark und Banane').getByText('wird geschätzt …').waitFor();
  assert.equal(await page.getByText('0 kcal').count(), 0);
  assert.match(await app.summary(), /^– kcal[^]*\+ 1 wird geschätzt/);
  gate.open();
  await app.meal('Quark mit Banane').getByText(/kcal/).waitFor();
  assert.equal(google.requests.length, 1);
  const [request] = google.requests;
  assert.equal(request.key, KEY);
  assert.ok(!request.url.includes(KEY) && request.url.endsWith('/models/gemini-3.5-flash-lite:generateContent'));
  assert.equal(await counted(app), 1);
  await app.tab('Mehr');
  await app.unfoldKey();
  await page.getByText('Heute verbraucht: Flash-Lite 1 von 18, Hydrogen 0 von 12, Helium 1 von 12.').waitFor();
});

onBoth('without a network the meal waits, and is asked about once when it is back', { ai: true }, async (app) => {
  await app.context.setOffline(true);
  await app.enter('Quark und Banane');
  await app.meal('Quark und Banane').getByText('wartet auf Netz').waitFor();
  assert.equal(app.google.requests.length, 0);
  assert.equal(await counted(app), 0);
  app.google.answers = [QUARK];
  await app.context.setOffline(false);
  await app.meal('Quark mit Banane').getByText(/kcal/).waitFor();
  assert.equal(app.google.requests.length, 1);
});

onBoth('after an overload it is asked again after a minute, three times at most', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [...Array(9).fill(503), QUARK];
  // Not waitForFunction(): it takes the promise of an async function for a yes.
  const asked = async (n) => {
    for (let i = 0; i < 200; i += 1) {
      const job = Object.values(await app.db('getValue', 'estimates') ?? {})[0];
      if (job?.tries === n && job.error) return;
      await new Promise((done) => { setTimeout(done, 25); });
    }
    assert.fail(`try ${n} did not end`);
  };
  await app.enter('Quark und Banane');
  await asked(1);
  await page.clock.fastForward('00:30');
  assert.equal(google.requests.length, 3);
  await page.clock.fastForward('00:31');
  await asked(2);
  await page.clock.fastForward('01:01');
  await asked(3);
  await page.clock.fastForward('10:00');
  await app.meal('Quark und Banane').getByText('Schätzen hat nicht geklappt').waitFor();
  assert.equal(google.requests.length, 9);
  assert.equal(await counted(app), 6);
  assert.equal((await app.db('getValue', 'counter')).hydrogen, 3);
  await app.meal('Quark und Banane').dispatchEvent('click');
  await app.button('Nochmal versuchen').dispatchEvent('click');
  await page.getByRole('region', { name: 'Summe' }).getByText('Angenommen: 1 kleine Portion').waitFor();
});

onBoth('after a 429 nothing is asked until Google\'s day begins again', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [429, 429, QUARK]; // Flash-Lite and Hydrogen
  await app.enter('Quark und Banane');
  await app.meal('Quark und Banane').getByText('wartet bis morgen früh').waitFor();
  await page.getByText('Ab 9 Uhr geht es weiter.').waitFor();
  await app.enter('Kuchen vom Fest');
  await app.meal('Kuchen vom Fest').getByText('wartet bis morgen früh').waitFor();
  await page.clock.fastForward('05:00:00');
  assert.equal(google.requests.length, 2);
  await page.clock.fastForward('16:00:00'); // 9:00 the next day, past midnight in Los Angeles
  await page.clock.runFor(5000);
  await app.tab('Verlauf');
  await page.getByRole('button', { name: /^Gestern/ }).dispatchEvent('click');
  await app.meal('Quark mit Banane').nth(1).waitFor();
});

onBoth('a refused key is said once and not tried again until it is right', { ai: true }, async (app) => {
  const { google, page } = app;
  google.answers = [400, QUARK];
  await app.enter('Quark und Banane');
  await page.getByText('Google lehnt den Schlüssel ab.').waitFor();
  await app.enter('Kuchen vom Fest');
  await app.meal('Kuchen vom Fest').getByText('wartet, siehe „Mehr“').waitFor();
  assert.equal(google.requests.length, 1);

  await app.tab('Mehr');
  const key = page.getByRole('textbox', { name: 'Schlüssel' }).or(page.locator('input[type="password"]'));
  assert.equal(await key.getAttribute('type'), 'password');
  await key.fill('wrong-key');
  await app.button('Schlüssel prüfen').click();
  await page.locator('.test-result').getByText('Google lehnt den Schlüssel ab.').waitFor();
  await key.fill(KEY);
  await app.button('Schlüssel prüfen').click();
  await page.getByText('Der Schlüssel funktioniert.').waitFor();
  await app.tab('Heute');
  await app.meal('Quark mit Banane').nth(1).waitFor();
  assert.ok(!(await page.locator('body').innerHTML()).includes(KEY));
});

const models = (app) => app.google.requests.map((made) => made.url.match(/models\/(.+):/)[1]);

onBoth('when Flash-Lite is overloaded, Hydrogen answers at once', { ai: true }, async (app) => {
  app.google.answers = [503, QUARK];
  await app.enter('Quark und Banane');
  await app.meal('Quark mit Banane').getByText(/kcal/).waitFor();
  assert.deepEqual(models(app), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  const { flashLite, hydrogen } = await app.db('getValue', 'counter');
  assert.deepEqual([flashLite, hydrogen], [1, 1]);
});

onBoth('without an answer two more are asked, one after the other, and the first answer wins', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    const never = { after: new Promise(() => {}) };
    google.answers = [never, never, QUARK];
    await app.enter('Quark und Banane');
    await until(() => google.requests.length === 1, 'the first');
    await page.clock.fastForward('00:06');
    await until(() => google.requests.length === 2, 'Hydrogen');
    await page.clock.fastForward('00:06');
    await app.meal('Quark mit Banane').getByText(/kcal/).waitFor();
    assert.deepEqual(models(app), ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
    const { flashLite, hydrogen } = await app.db('getValue', 'counter');
    assert.deepEqual([flashLite, hydrogen], [2, 1]);
    assert.equal((await stored(app)).length, 1);
  });

onBoth('assumed frying oil is one spray, whatever amount the answer says', { ai: true }, async (app) => {
  const { google, page } = app;
  const answer = mealAnswer('Pfannenei', [['Ei', 55, 137, 12], ['Bratöl', 5, 884, 0]]);
  Object.assign(answer.items[1], { count: 1, unit: 'EL', assumed: true });
  google.answers = [answer];
  await app.enter('Frühstück aus der Pfanne');
  await app.meal('Pfannenei').getByText(/kcal/).waitFor();
  await app.meal('Pfannenei').click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Pflanzenöl, Gramm' }).waitFor();
  await page.getByText('1 Sprühstoß').waitFor();
});
