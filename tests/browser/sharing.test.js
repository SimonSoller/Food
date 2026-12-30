// „Teilen“: the message from a meal, from the stock and after cooking ahead, and what arrives when it is pasted.
// Nothing of it goes to Google.
import assert from 'node:assert/strict';
import { writeShared } from '../../sharing.js';
import { cutOff, onBoth, storedMeal } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const rice = { name: 'Reis, roh', grams: 60, kcal100: 350, protein100: 7, carbs100: 78, fat100: 1, from: 'table' };
const mince = { name: 'Rinderhackfleisch, roh', grams: 125, kcal100: 200, protein100: 20, carbs100: 0, fat100: 14, from: 'table' };
const dish = { id: 'd-test', name: 'Testeintopf', minutes: 40, reheats: true, items: [mince, rice], steps: [], origin: 'own' };
const message = writeShared({ name: 'Testeintopf', items: [mince, rice], portions: 2, cookedAt: '2027-01-04' });
const plain = writeShared({ name: 'Testbrot mit Speck', items: [
  { name: 'Testbrot', grams: 100, kcal100: 240, protein100: 8, carbs100: 40, fat100: 3 },
  { name: 'Speck', grams: 30, kcal100: 400, protein100: 12, carbs100: 0, fat100: 39 },
] });

const meals = (app) => app.db('getAll', 'meals');
const stock = (app) => app.db('getAll', 'prepared');
const field = (app) => app.page.getByRole('textbox', { name: 'Was hast du gegessen?' });
const sheet = (app) => app.page.locator('dialog[open]');
const inSheet = (app, name) => sheet(app).getByRole('button', { name, exact: true });

// The share sheet of the phone: what it got, and whether that was inside the tap.
const fakeShare = (app) => app.page.evaluate(() => {
  window.__shared = [];
  navigator.share = async (data) => {
    window.__shared.push({ ...data, inTap: !!window.event, active: navigator.userActivation?.isActive ?? true });
  };
});
const shared = async (app) => {
  await app.page.waitForFunction(() => window.__shared.length);
  const all = await app.page.evaluate(() => window.__shared.splice(0));
  assert.equal(all.length, 1);
  assert.deepEqual([all[0].inTap, all[0].active, Object.keys(all[0]).sort()], [true, true, ['active', 'inTap', 'text']]);
  return all[0].text;
};

// A paste as the phone does it, with the field's own handling.
const paste = (app, text) => field(app).evaluate((el, value) => {
  const data = new DataTransfer();
  data.setData('text/plain', value);
  const event = new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true });
  if (el.dispatchEvent(event)) {
    el.value += value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}, text);

const openMeal = async (app, name) => {
  await app.meal(name).click();
  await app.settle();
};

const noRequest = (app) => {
  assert.deepEqual([app.google.requests.filter((request) => !request.check).length, app.google.starts.length], [0, 0]);
};

onBoth('a meal is shared inside the tap, with nothing but name and ingredients', { clock: NOON }, async (app) => {
  await app.db('putRecord', 'meals', storedMeal('m-geheim', 'Zauberbrei', [['Zauberzutat', 200, 150]], {
    source: 'photo', input: 'mein geheimer Satz', assumption: 'eine geheime Annahme', portion: 1.5, photo: 'p-weg',
  }));
  // Called by what was typed.
  await app.db('putRecord', 'meals', storedMeal('m-getippt', 'Zweiter', [['Testzutat', 50, 100]], {
    input: 'Zweiter', source: 'hand', byHand: true,
  }));
  await app.db('putValue', 'profile', { dislikes: ['Geheimnis'], weights: [{ day: '2027-01-04', kg: 65 }] });
  await app.reload();
  await fakeShare(app);
  await openMeal(app, 'Zauberbrei');
  await app.button('Teilen').click();
  const text = await shared(app);
  assert.equal(text, [
    'Essen aus Food: Zauberbrei',
    '1 Portion: 300 kcal, 20 g Eiweiß',
    '1 Zutat für 1 Portion (in Klammern je 100 g: kcal, Eiweiß, Kohlenhydrate, Fett):',
    '• Zauberzutat: 200 g (150 | 10 | 10 | 5)',
    'Zum Eintragen ganz kopieren und in Food bei „Was hast du gegessen?“ einfügen.',
  ].join('\n'));
  await app.page.goBack();
  await app.settle();
  await openMeal(app, 'Zweiter');
  await app.button('Teilen').click();
  assert.match(await shared(app), /^Essen aus Food: Testzutat\n/);
});

onBoth('without a share sheet the message is copied', { clock: NOON }, async (app) => {
  await app.db('putRecord', 'meals', storedMeal('m1', 'Zauberbrei', [['Zauberzutat', 200, 150]]));
  await app.reload();
  await app.page.evaluate(() => {
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.__copied = text; } } });
  });
  await openMeal(app, 'Zauberbrei');
  await app.button('Teilen').click();
  await app.page.getByText('Kopiert. Füge es in eine Nachricht ein.').waitFor();
  assert.match(await app.page.evaluate(() => window.__copied), /^Essen aus Food: Zauberbrei\n/);
});

onBoth('cooked food is shared with as many portions as chosen', { clock: NOON }, async (app) => {
  await app.db('putRecord', 'prepared', {
    id: 'p1', dishId: 'd-test', name: 'Testeintopf', cookedAt: '2027-01-04', portions: 3, left: 2, items: [mince, rice], potGrams: null,
  });
  await app.reload();
  await fakeShare(app);
  await app.page.getByRole('region', { name: 'Testeintopf' }).locator('.stock-open').click();
  await app.settle();
  await app.button('Teilen').click();
  await sheet(app).getByText('Testeintopf, gekocht gestern').waitFor();
  await inSheet(app, 'Portionen: eine Portion mehr').click();
  await inSheet(app, 'Teilen').click();
  const text = await shared(app);
  assert.equal(text, message);
  await sheet(app).waitFor({ state: 'detached' });
});

onBoth('after cooking for others their portions are offered with the confirmation', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
  await fakeShare(app);
  await app.tab('Mehr');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await page.getByRole('button', { name: /^Testeintopf/ }).click();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
  await app.button('Für andere: eine Portion mehr').click();
  await app.button('Für andere: eine Portion mehr').click();
  await app.button('Aufheben für später').click();
  await page.locator('#toast').getByText('3 Portionen aufgehoben').waitFor();
  await page.locator('#toast').getByRole('button', { name: 'Rückgängig' }).waitFor();
  await page.locator('#toast').getByRole('button', { name: 'Teilen' }).click();
  assert.equal(await shared(app), writeShared({ name: 'Testeintopf', items: [mince, rice], portions: 2, cookedAt: '2027-01-05' }));
  // Later the sheet of the stock starts with what was cooked for them.
  assert.equal((await stock(app))[0].others, 2);
  await app.tab('Heute');
  await app.settle();
  await page.getByRole('region', { name: 'Testeintopf' }).locator('.stock-open').click();
  await app.settle();
  await app.button('Teilen').click();
  await inSheet(app, 'Teilen').click();
  assert.match(await shared(app), /\n2 Portionen, gekocht am 05\.01\.2027\n/);
});

onBoth('the toast with two buttons fits at 320 px, also with large text', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
  // A scripted click counts at once after a change of screen.
  const go = (locator) => locator.dispatchEvent('click');
  for (const size of ['100%', '150%']) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value; }, size);
    await go(app.tabButton('Mehr'));
    await go(app.button('Meine Gerichte'));
    await go(page.getByRole('button', { name: /^Testeintopf/ }));
    await go(app.button('Koche ich'));
    await go(app.button('Für andere: eine Portion mehr'));
    await go(app.button('Aufheben für später'));
    await page.locator('#toast').getByRole('button', { name: 'Teilen' }).waitFor();
    for (const look of ['dark', 'light']) {
      await page.evaluate((value) => window.appearance.set('look', value), look);
      assert.deepEqual(await cutOff(page), [], `${size} ${look}`);
      const found = await page.evaluate(() => {
        const box = document.getElementById('toast').getBoundingClientRect();
        const tabs = document.getElementById('tabs').getBoundingClientRect();
        // What a finger in the middle of a button meets.
        const reached = [...document.querySelectorAll('#toast button')].map((button) => {
          const { left, top, width, height } = button.getBoundingClientRect();
          return button.contains(document.elementFromPoint(left + width / 2, top + height / 2)) && height >= 44;
        });
        return { reached, above: box.bottom <= tabs.top, inside: box.top >= 0 };
      });
      assert.deepEqual(found, { reached: [true, true], above: true, inside: true }, `${size} ${look}`);
    }
    await go(app.tabButton('Heute'));
    await app.heading('Heute').waitFor();
  }
});

onBoth('a pasted message is shown, then entered', { clock: NOON, ai: true }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'profile', { diet: 'vegetarian' });
  await app.reload();
  await paste(app, plain);
  await sheet(app).getByRole('heading', { name: 'Testbrot mit Speck' }).waitFor();
  await sheet(app).getByText('Darin ist etwas, das du nicht isst: Speck.').waitFor();
  await sheet(app).getByText('360', { exact: true }).waitFor();
  assert.equal(await sheet(app).getByRole('button', { name: 'In den Vorrat' }).count(), 0);
  assert.equal(await field(app).inputValue(), '');
  await inSheet(app, 'Ein Achtel weniger').click();
  await inSheet(app, 'Eintragen').click();
  await app.meal('Testbrot mit Speck').getByText('geteilt').waitFor();
  const [meal] = await meals(app);
  assert.deepEqual([meal.source, meal.input, meal.portion, meal.state, meal.items[0].from], ['shared', '', 0.875, 'estimated', 'shared']);
  await openMeal(app, 'Testbrot mit Speck');
  await page.getByText('Von jemandem geteilt.').waitFor();
  await page.waitForTimeout(6500); // longer than the check waits
  assert.equal(await page.getByText(/geschätzt|nachgeprüft/i).count(), 0);
  noRequest(app);
});

onBoth('typed in and sent off, and cooked food goes to the stock', { clock: NOON, ai: true }, async (app) => {
  const { page } = app;
  // As a messenger may leave it: in one line.
  await app.enter(`Alex: ${message.replace(/\n/g, ' ')}`);
  await sheet(app).getByText('Von jemandem geteilt, gekocht gestern.').waitFor();
  await inSheet(app, 'Abbrechen').click();
  await sheet(app).waitFor({ state: 'detached' });
  assert.ok(await field(app).inputValue(), 'what was not taken stays in the field');
  await app.button('Eintragen').click();
  await inSheet(app, 'Für den Vorrat: eine Portion mehr').click();
  await inSheet(app, 'In den Vorrat').click();
  await page.getByRole('region', { name: 'Testeintopf' }).getByText('noch 3 Portionen').waitFor();
  assert.equal(await field(app).inputValue(), '');
  const [entry] = await stock(app);
  assert.deepEqual([entry.cookedAt, entry.portions, entry.given, entry.dishId], ['2027-01-04', 3, true, '']);
  assert.equal((await meals(app)).length, 0);
  await page.getByRole('region', { name: 'Testeintopf' }).getByRole('button', { name: 'Gegessen', exact: true }).click();
  await app.meal('Testeintopf').getByText('geteilt').waitFor();
  await app.reload();
  await app.meal('Testeintopf').getByText('geteilt').waitFor();
  noRequest(app);
});

onBoth('a forgotten day takes it too', { clock: NOON }, async (app) => {
  await app.db('putRecord', 'meals', storedMeal('m1', 'Zauberbrei', [['Zauberzutat', 200, 150]], { at: '2027-01-03T12:00:00+01:00' }));
  await app.reload();
  await app.tab('Verlauf');
  await app.page.getByRole('button', { name: /3\.1\./ }).click();
  await app.settle();
  await paste(app, plain);
  await inSheet(app, 'Eintragen').click();
  await app.meal('Testbrot mit Speck').waitFor();
  assert.ok((await meals(app)).some((meal) => meal.source === 'shared' && meal.at.startsWith('2027-01-03')));
});

onBoth('a damaged message is said to be so, and nothing happens', { clock: NOON, ai: true }, async (app) => {
  const cut = message.slice(0, 200);
  await paste(app, cut);
  await app.button('Eintragen').click();
  await sheet(app).getByText(/nicht vollständig/).waitFor();
  await inSheet(app, 'OK').click();
  await app.page.waitForTimeout(500);
  assert.equal(await field(app).inputValue(), cut);
  assert.equal((await meals(app)).length, 0);
  noRequest(app);
});

onBoth('a shared message in „Ändern“ of a meal changes nothing and goes to nobody', { clock: NOON, ai: true }, async (app) => {
  const meal = storedMeal('m1', 'Zauberbrei', [['Zauberzutat', 200, 150]], { state: 'checked' });
  await app.db('putRecord', 'meals', meal);
  await app.reload();
  await openMeal(app, 'Zauberbrei');
  await app.page.getByRole('button', { name: /^Eingegeben: zauberbrei/ }).click();
  await sheet(app).getByRole('textbox', { name: 'Text der Mahlzeit' }).fill(message.slice(0, 400));
  await inSheet(app, 'Neu schätzen').click();
  await app.page.getByText('Geteiltes Essen fügst du auf „Heute“ ein.').waitFor();
  await app.page.waitForTimeout(500);
  assert.deepEqual(await meals(app), [meal]);
  noRequest(app);
});
