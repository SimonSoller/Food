// After photographed packs: the offer to remember them, on „Heute“ and in the meal. Every food here is invented.
import assert from 'node:assert/strict';
import { cutOff, EVENING, mealAnswer, onBoth, seed, storedMeal, until } from './helpers.js';

const SHOTS = process.env.SHOTS;

const meals = (app) => app.db('getAll', 'meals');
const profile = async (app) => (await app.db('getValue', 'profile')) ?? {};
const card = (app) => app.page.locator('.card.pack');

const packed = (id, names, extra) => {
  const meal = storedMeal(id, 'Frühstück', names.map((name) => [name, 200, 62]),
    { source: 'photo', photo: `p-${id}`, state: 'checked', ...extra });
  return { ...meal, items: meal.items.map((item) => ({ ...item, from: 'label' })) };
};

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

// 320 px and text at 150 %: nothing cut off, and everything to tap large enough.
async function fits(app) {
  const size = app.page.viewportSize();
  await app.page.setViewportSize({ width: 320, height: 640 });
  await app.page.evaluate(() => document.documentElement.style.setProperty('font-size', '150%'));
  assert.deepEqual(await cutOff(app.page), []);
  for (const target of await card(app).locator('button, label').all()) {
    const box = await target.boundingBox();
    assert.ok(box.height >= 43.5 && box.width >= 43.5, `${await target.innerText()}: ${box.width}x${box.height}`);
  }
  await app.page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await app.page.setViewportSize(size);
}

onBoth('one pack: offered on „Heute“, remembered with one tap, and taken back', { clock: EVENING }, async (app) => {
  const before = packed('m1', ['Nordtal Skyr']);
  await seed(app, [before]);
  await card(app).getByText('„Nordtal Skyr“ merken? Dann brauchst du kein Foto mehr.').waitFor();
  await shot(app, 'today-one');
  await fits(app);
  await app.button('Merken').click();
  await until(async () => (await profile(app)).foods?.length === 1, 'remembered');
  const [food] = (await profile(app)).foods;
  assert.deepEqual([food.name, food.kcal100, food.protein100, food.carbs100, food.fat100, food.units, food.aliases],
    ['Nordtal Skyr', 62, 10, 10, 5, undefined, undefined]);
  await card(app).waitFor({ state: 'detached' });
  // The meal is as it was: not adjusted by hand.
  assert.deepEqual(await meals(app), [before]);
  await app.button('Rückgängig').click();
  await card(app).waitFor();
  assert.deepEqual((await profile(app)).foods, []);

  await app.button('Merken').click();
  await app.button('Bearbeiten').click();
  const sheet = app.page.getByRole('dialog');
  assert.equal(await sheet.getByRole('textbox', { name: 'Name' }).inputValue(), 'Nordtal Skyr');
  await sheet.getByRole('textbox', { name: 'Auch genannt' }).waitFor();
});

onBoth('two packs: one card with check marks, in the meal too; what is left out is not asked again',
  { clock: EVENING }, async (app) => {
    await seed(app, [packed('m1', ['Nordtal Skyr', 'Keksfein Hafer'])]);
    await card(app).waitFor();
    await shot(app, 'today-two');
    await app.meal('Frühstück').click();
    await app.heading('Frühstück').waitFor();
    await app.settle();
    await card(app).waitFor();
    await card(app).scrollIntoViewIfNeeded();
    await shot(app, 'meal-two');
    await fits(app);
    const skyr = card(app).getByRole('checkbox', { name: 'Nordtal Skyr' });
    const keks = card(app).getByRole('checkbox', { name: 'Keksfein Hafer' });
    assert.deepEqual([await skyr.isChecked(), await keks.isChecked()], [true, true]);
    await skyr.click();
    await keks.click();
    assert.equal(await app.button('Merken').isDisabled(), true);
    await keks.click();
    await app.button('Merken').click();
    await until(async () => (await profile(app)).foods?.length === 1, 'remembered');
    const stored = await profile(app);
    assert.deepEqual([stored.foods.map((food) => food.name), stored.noPack], [['Keksfein Hafer'], ['nordtal skyr']]);
    await card(app).waitFor({ state: 'detached' });
    await app.button('Rückgängig').click();
    await card(app).waitFor();
    assert.deepEqual([(await profile(app)).foods, (await profile(app)).noPack], [[], []]);
  });

onBoth('„Nein“ holds for the product, and copies, shared and old meals offer nothing', { clock: EVENING }, async (app) => {
  await seed(app, [
    packed('m1', ['Nordtal Skyr']),
    packed('m2', ['Kopiertes'], { again: true, photo: null }),
    packed('m3', ['Geteiltes'], { source: 'shared' }),
    packed('m4', ['Altes'], { at: '2027-01-01T12:00:00+01:00' }),
  ]);
  await card(app).getByText(/Nordtal Skyr/).waitFor();
  await app.button('Nein').click();
  await card(app).waitFor({ state: 'detached' });
  assert.deepEqual((await profile(app)).noPack, ['nordtal skyr']);
  await app.reload();
  assert.equal(await card(app).count(), 0);
  assert.equal((await profile(app)).foods?.length ?? 0, 0);
});

onBoth('offered when the estimate arrives, and the check after it keeps the values', { clock: EVENING, ai: true }, async (app) => {
  const { google, page } = app;
  const answer = mealAnswer('Frühstück', [['Nordtal Skyr', 200, 62, 11]]);
  answer.items[0].label = true;
  google.answers = [answer];
  // The check reads another number: what was remembered stays.
  google.background = [{ value: { checks: [{ ref: 1, name: 'Frühstück', reason: '',
    items: mealAnswer('', [['Nordtal Skyr', 200, 95, 11]]).items }] }, startAfter: null }];
  const gate = google.gate();
  google.background[0].startAfter = gate.after;
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') });
  await page.locator('.composer .shot img').waitFor();
  await app.button('Eintragen').click();
  await app.button('Merken').click();
  await until(async () => (await profile(app)).foods?.length === 1, 'remembered');
  gate.open();
  await app.reload();
  await until(async () => (await meals(app))[0]?.state === 'checked', 'checked');
  const [meal] = await meals(app);
  assert.deepEqual([meal.items[0].kcal100, meal.byHand], [62, false]);
  assert.equal(await card(app).count(), 0);
});

onBoth('the short name of the text is taken along, and finds the food next time', { clock: EVENING },
  async (app) => {
    await seed(app, [packed('m1', ['Nordtal Skyr Natur'], { input: 'Skyr 150 g' })]);
    const also = card(app).getByRole('checkbox', { name: 'Auch „Skyr“ genannt' });
    // A name of the food table: not without a tap.
    assert.equal(await also.isChecked(), false);
    await also.click();
    await shot(app, 'today-short');
    await fits(app);
    await app.button('Merken').click();
    await until(async () => (await profile(app)).foods?.length === 1, 'remembered');
    assert.deepEqual((await profile(app)).foods[0].aliases, ['Skyr']);
    await app.button('Rückgängig').click();
    await card(app).waitFor();
    assert.deepEqual((await profile(app)).foods, []);
    await also.click();
    await app.button('Merken').click();
    await card(app).waitFor({ state: 'detached' });

    // With the amount first or behind the name: a simple entry, without the AI.
    for (const [text, grams] of [['200 g Skyr', 200], ['Skyr 180 g', 180]]) {
      await app.enter(text);
      await until(async () => (await meals(app)).some((meal) => meal.input === text), 'entered');
      const made = (await meals(app)).find((meal) => meal.input === text);
      assert.deepEqual([made.items[0].name, made.items[0].grams, made.items[0].kcal100, made.items[0].from, made.exact],
        ['Nordtal Skyr Natur', grams, 62, 'mine', true]);
    }
    assert.equal(app.google.requests.filter((request) => request.body).length + app.google.starts.length, 0);

    // What is no simple entry goes to the AI, which is asked for that word, and the own values count.
    app.google.answers = [mealAnswer('Skyr', [['Skyr', 200, 99, 5]])];
    await app.enter('etwas Skyr');
    await until(async () => (await meals(app)).filter((meal) => meal.items.length).length === 4, 'estimated');
    const asked = (await meals(app)).find((meal) => meal.input === 'etwas Skyr');
    assert.deepEqual([asked.items[0].name, asked.items[0].kcal100, asked.items[0].from], ['Nordtal Skyr Natur', 62, 'mine']);
    assert.match(app.google.requests.at(-1).body.contents[0].parts[0].text, /mit genau diesem Namen: „Skyr“/);
  });

onBoth('two packs with short names: each under its pack, gone with it, and only what stays ticked is taken',
  { clock: EVENING }, async (app) => {
    await seed(app, [packed('m1', ['Nordtal Skyr Natur', 'Keksfein Hafer Taler'], { input: 'Skyr 200 g, 2 Taler' })]);
    const skyr = card(app).getByRole('checkbox', { name: 'Auch „Skyr“ genannt' });
    const taler = card(app).getByRole('checkbox', { name: 'Auch „Taler“ genannt' });
    await taler.waitFor();
    await shot(app, 'today-two-short');
    await fits(app);
    await card(app).getByRole('checkbox', { name: 'Keksfein Hafer Taler' }).click();
    await taler.waitFor({ state: 'detached' });
    await card(app).getByRole('checkbox', { name: 'Keksfein Hafer Taler' }).click();
    assert.deepEqual([await skyr.isChecked(), await taler.isChecked()], [false, true]);
    await app.button('Merken').click();
    await until(async () => (await profile(app)).foods?.length === 2, 'remembered');
    assert.deepEqual((await profile(app)).foods.map((food) => [food.name, food.aliases]),
      [['Nordtal Skyr Natur', undefined], ['Keksfein Hafer Taler', ['Taler']]]);
  });

const field = (app, name = 'Eigener Name') => card(app).getByRole('textbox', { name, exact: true });

onBoth('a generic name asks for an own one, keeps what is typed, and never takes all rice', { clock: EVENING },
  async (app) => {
    const before = packed('m1', ['Reis, roh'], { input: '100 g Reis' });
    const mine = [{ id: 'f1', name: 'Alpen Reis', kcal100: 350, protein100: 7 }];
    await seed(app, [before], { profile: { foods: mine } });
    await card(app).getByText('Packung zu „Reis, roh“ merken? Gib ihr einen eigenen Namen, zum Beispiel mit der Marke.')
      .waitFor();
    assert.equal(await card(app).getByRole('checkbox').count(), 0);
    assert.equal(await field(app).getAttribute('placeholder'), 'z. B. Nordtal Reis');
    assert.equal(await app.button('Merken').isDisabled(), true);
    await shot(app, 'generic-empty');
    await field(app).fill('alpen reis');
    await card(app).getByText('Diesen Namen gibt es schon.').waitFor();
    assert.equal(await app.button('Merken').isDisabled(), true);
    await field(app).fill('Nordtal Basmati');
    // Another tab stores something, and the screen is left and drawn anew: what was typed is still there.
    await app.tab('Verlauf');
    await app.tab('Heute');
    assert.equal(await field(app).inputValue(), 'Nordtal Basmati');
    await shot(app, 'generic-typed');
    await fits(app);
    await app.button('Merken').click();
    await until(async () => (await profile(app)).foods?.length === 2, 'remembered');
    const stored = await profile(app);
    assert.deepEqual([stored.foods[1].name, stored.foods[1].kcal100, stored.foods[1].aliases, stored.noPack],
      ['Nordtal Basmati', 62, undefined, undefined]);
    await card(app).waitFor({ state: 'detached' });
    assert.deepEqual(await meals(app), [{ ...before, noPack: ['reis roh'] }]);
    await app.button('Rückgängig').click();
    await card(app).waitFor();
    assert.deepEqual([(await profile(app)).foods.length, (await meals(app))[0].noPack], [1, []]);

    // Typed on purpose, the generic name is allowed.
    await field(app).fill('Reis');
    assert.equal(await app.button('Merken').isDisabled(), false);
  });

onBoth('„Nein“ to a generic name holds for that meal, not for the next pack of that name', { clock: EVENING },
  async (app) => {
    await seed(app, [packed('m1', ['Reis, roh'])]);
    await app.button('Nein').click();
    await card(app).waitFor({ state: 'detached' });
    assert.deepEqual([(await meals(app))[0].noPack, (await profile(app)).noPack], [['reis roh'], undefined]);
    await app.db('putRecord', 'meals', packed('m2', ['Reis, roh'], { at: '2027-01-05T13:00:00+01:00' }));
    await app.reload();
    await field(app).waitFor();
  });

onBoth('several packs, generic and not: a field under the generic one', { clock: EVENING }, async (app) => {
  await seed(app, [packed('m1', ['Reis, roh', 'Keksfein Hafer Taler', 'Quark'], { input: '2 Taler' })]);
  const rice = field(app, 'Eigener Name für „Reis, roh“');
  const quark = field(app, 'Eigener Name für „Quark“');
  await rice.fill('Nordtal Basmati');
  assert.equal(await app.button('Merken').isDisabled(), true);
  await quark.fill('nordtal basmati');
  await card(app).getByText('Diesen Namen gibt es schon.').first().waitFor();
  await card(app).getByRole('checkbox', { name: 'Quark', exact: true }).click();
  await quark.waitFor({ state: 'detached' });
  await shot(app, 'generic-several');
  await app.meal('Frühstück').click();
  await app.heading('Frühstück').waitFor();
  await app.settle();
  assert.equal(await rice.inputValue(), 'Nordtal Basmati');
  await card(app).scrollIntoViewIfNeeded();
  await shot(app, 'generic-meal');
  await fits(app);
  await app.button('Merken').click();
  await until(async () => (await profile(app)).foods?.length === 2, 'remembered');
  assert.deepEqual((await profile(app)).foods.map((food) => [food.name, food.aliases]),
    [['Nordtal Basmati', undefined], ['Keksfein Hafer Taler', ['Taler']]]);
  assert.deepEqual((await meals(app))[0].noPack, ['reis roh', 'quark']);
  assert.equal((await profile(app)).noPack, undefined);
  await card(app).waitFor({ state: 'detached' });
});
