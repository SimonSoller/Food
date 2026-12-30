// What the composer collects before „Eintragen“: pictures, one recording and the text. Nothing is sent by itself.
import assert from 'node:assert/strict';
import { cutOff, mealAnswer, onBoth, until, visibility } from './helpers.js';
import { assertWav, microphoneOff, speak, stored, watchMicrophone } from './voice-helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const BREAKFAST = mealAnswer('Skyr mit Müsli', [['Testskyr', 200, 60, 10], ['Testmüsli', 50, 380, 9]]);

const field = (app) => app.page.getByRole('textbox', { name: 'Was hast du gegessen?' });
const thumbs = (app) => app.page.locator('.composer .shot img');
const cross = (app, what) => app.button(`${what} entfernen`);
const drafts = async (app) => (await stored(app, 'photos')).filter((record) => record.id.startsWith('draft-'));
const collected = (app, images, audio = false) => until(async () => {
  const [draft] = await drafts(app);
  return draft ? draft.images.length === images && !!draft.audio === audio : !images && !audio;
}, `${images} pictures collected`);

/** Small pictures of different colours, made in the page. */
async function pictures(page, count) {
  const data = await page.evaluate((n) => Array.from({ length: n }, (_, i) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 40 + i, height: 40 });
    const context = canvas.getContext('2d');
    context.fillStyle = `hsl(${i * 50} 70% 50%)`;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  }), count);
  return data.map((base64, i) => ({ name: `${i}.png`, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }));
}

async function choose(app, files) {
  const chooser = app.page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles(files);
}
const pick = async (app, count = 1) => choose(app, await pictures(app.page, count));

async function record(app) {
  await speak(app);
  await app.button('Fertig').click();
  await app.page.getByText(/^Aufnahme 0:0\d$/).waitFor();
  await microphoneOff(app);
}

const images = (request) => request.body.contents[0].parts.filter((part) => part.inlineData?.mimeType === 'image/jpeg');

onBoth('several picks and a text go as one meal, only with „Eintragen“', { ai: true }, async (app) => {
  const { google, page } = app;
  google.answers = [BREAKFAST];
  await pick(app);
  await pick(app, 2);
  await collected(app, 3);
  assert.equal(await thumbs(app).count(), 3);
  assert.equal(await field(app).getAttribute('placeholder'), 'Mengen dazu, z. B. 200 g');
  await field(app).fill('Testskyr 200 g, Testmüsli 50 g');
  await field(app).press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY', 'the keyboard is closed');
  await app.settle();
  assert.deepEqual([google.requests.length, await stored(app, 'meals')], [0, []]);

  // Out with the second: the focus goes to the one in its place, after the last to the one before, then to „Foto“.
  const [before] = await drafts(app);
  await cross(app, 'Foto 2').click();
  await collected(app, 2);
  assert.deepEqual((await drafts(app))[0].images, [before.images[0], before.images[2]]);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Foto 2 entfernen');
  const box = await cross(app, 'Foto 1').boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44);
  await app.button('Eintragen').click();
  await app.meal('Skyr mit Müsli').getByText(/kcal/).waitFor();
  assert.equal(google.requests.length, 1);
  assert.equal(images(google.requests[0]).length, 2);
  assert.match(google.requests[0].body.contents[0].parts[0].text, /Testskyr 200 g, Testmüsli 50 g/);
  const [meal] = await stored(app, 'meals');
  assert.deepEqual([meal.source, meal.input], ['photo', 'Testskyr 200 g, Testmüsli 50 g']);
  assert.deepEqual((await stored(app, 'photos')).map((r) => [r.id, r.images.length]), [[meal.photo, 2]]);
  assert.equal(await thumbs(app).count(), 0);
  assert.equal(await field(app).inputValue(), '');
  await app.reload();
  assert.equal(await thumbs(app).count(), 0);
  assert.equal(await field(app).inputValue(), '');
});

for (const first of ['the recording', 'the picture']) {
  onBoth(`${first} first: one request with both, and only the recording goes`, { ai: true }, async (app) => {
    const { google } = app;
    await watchMicrophone(app);
    google.answers = [{ said: 'zweihundert Gramm Testskyr', ...BREAKFAST }];
    if (first === 'the recording') await record(app);
    await pick(app);
    await collected(app, 1, first === 'the recording');
    if (first === 'the picture') await record(app);
    await collected(app, 1, true);
    assert.ok(await app.button('Sprechen').isDisabled(), 'one recording at a time');
    await app.settle();
    assert.equal(google.requests.length, 0);
    await app.button('Eintragen').click();
    await app.meal('Skyr mit Müsli').getByText(/kcal/).waitFor();
    assert.equal(google.requests.length, 1);
    assert.equal(images(google.requests[0]).length, 1);
    assert.ok(assertWav(google.requests[0]) > 0.5);
    const [meal] = await stored(app, 'meals');
    assert.deepEqual([meal.source, meal.input, meal.state], ['photo', 'zweihundert Gramm Testskyr', 'estimated']);
    const [kept, ...others] = await stored(app, 'photos');
    assert.deepEqual([kept.id, kept.images.length, kept.audio, others], [meal.photo, 1, undefined, []]);
  });
}

onBoth('the cross deletes the recording at once; alone it is entered with one tap', { ai: true }, async (app) => {
  const { google } = app;
  await watchMicrophone(app);
  google.answers = [{ said: 'ein Testskyr', ...BREAKFAST }];
  await record(app);
  await collected(app, 0, true);
  await cross(app, 'Aufnahme').click();
  await until(async () => !(await stored(app, 'photos')).length, 'the recording to go');
  assert.ok(await app.button('Sprechen').isEnabled());
  await record(app);
  await app.button('Eintragen').click();
  await app.meal('Skyr mit Müsli').getByText(/kcal/).waitFor();
  assert.equal(google.requests.length, 1);
  assert.equal(images(google.requests[0]).length, 0);
  assertWav(google.requests[0]);
  const [meal] = await stored(app, 'meals');
  assert.deepEqual([meal.source, meal.input, meal.photo], ['voice', 'ein Testskyr', null]);
  assert.deepEqual(await stored(app, 'photos'), []);
});

onBoth('pictures, recording and text survive tabs and a reload', { ai: true }, async (app) => {
  const { google, page } = app;
  await watchMicrophone(app);
  await field(app).fill('dazu Kaffee');
  await pick(app, 2);
  await record(app);
  await field(app).fill('dazu Kaffee mit Milch');
  await app.tab('Verlauf');
  await app.tab('Heute');
  assert.equal(await thumbs(app).count(), 2);
  // The app goes to the background, where iOS may end it.
  await visibility(page, 'hidden');
  await until(async () => (await drafts(app))[0]?.text === 'dazu Kaffee mit Milch', 'the text');
  await app.load();
  assert.equal(await field(app).inputValue(), 'dazu Kaffee mit Milch');
  assert.equal(await thumbs(app).count(), 2);
  await page.getByText(/^Aufnahme 0:0\d$/).waitFor();
  assert.equal(google.requests.length, 0);
});

onBoth('an earlier day has its own; old ones and „Alles löschen“ take them away', { clock: NOON }, async (app) => {
  const { page } = app;
  const tap = (locator) => locator.dispatchEvent('click');
  await app.db('putRecord', 'meals', {
    id: 'm1', at: '2027-01-04T12:00:00+01:00', source: 'text', input: '', name: 'Testbrot', portion: 1, items: [],
    assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null,
  });
  await app.reload();
  await pick(app);
  await collected(app, 1);
  await app.tab('Verlauf');
  await tap(page.getByRole('button', { name: /^Gestern/ }));
  await field(app).waitFor();
  assert.equal(await thumbs(app).count(), 0);
  const chooser = page.waitForEvent('filechooser');
  await tap(app.button('Foto'));
  await (await chooser).setFiles(await pictures(page, 2));
  await until(async () => (await drafts(app)).length === 2, 'two days');
  assert.deepEqual((await drafts(app)).map((r) => [r.id, r.images.length]), [['draft-2027-01-04', 2], ['draft-today', 1]]);
  await tap(app.button('Eintragen'));
  await page.getByText('Werte fehlen.', { exact: true }).waitFor();
  const entered = (await stored(app, 'meals')).find((meal) => meal.name === 'Foto');
  assert.match(entered.at, /^2027-01-04T12:00/);
  assert.equal((await drafts(app)).length, 1);

  await app.tab('Heute');
  // Seven days on, what was never entered is gone.
  const [draft] = await drafts(app);
  await app.db('putRecord', 'photos', { ...draft, at: draft.at - 8 * 86_400_000 });
  await app.reload();
  assert.equal(await thumbs(app).count(), 0);
  assert.equal((await drafts(app)).length, 0);

  await pick(app);
  await collected(app, 1);
  await field(app).fill('noch nicht');
  await app.tab('Mehr');
  await app.button('Alles löschen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.deepEqual(await stored(app, 'photos'), []);
  await app.tab('Heute');
  assert.equal(await thumbs(app).count(), 0);
  assert.equal(await field(app).inputValue(), '');
});

onBoth('a double tap makes one meal, and a tap while pictures are made small waits for them', { ai: true }, async (app) => {
  const { google, page } = app;
  const files = await pictures(page, 2);
  // Making small takes a while.
  await page.evaluate(() => {
    const real = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function decode() {
      return new Promise((done) => setTimeout(done, 600)).then(() => real.call(this));
    };
  });
  await choose(app, files);
  await field(app).fill('200 g');
  await app.button('Eintragen').dblclick();
  await until(() => google.requests.length === 1, 'the request');
  await app.settle();
  assert.equal(images(google.requests[0]).length, 2);
  assert.equal((await stored(app, 'meals')).length, 1);
  assert.equal(google.requests.length, 1);
  assert.deepEqual(await drafts(app), []);
});

onBoth('six pictures at most; „Foto“ then says so', { ai: true }, async (app) => {
  const { page } = app;
  await pick(app, 4);
  await collected(app, 4);
  await pick(app, 3);
  await page.getByText('Es passen nur 6 Bilder zusammen. Die letzten fehlen.').waitFor();
  await collected(app, 6);
  assert.equal(await app.button('Foto').getAttribute('aria-disabled'), 'true');
  let asked = 0;
  page.on('filechooser', () => { asked += 1; });
  await app.button('Foto').click({ force: true });
  await page.getByText('Es passen nur 6 Bilder zusammen.', { exact: true }).waitFor();
  assert.equal(asked, 0);
  await cross(app, 'Foto 6').click();
  assert.equal(await app.button('Foto').getAttribute('aria-disabled'), null);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Foto 5 entfernen');
});

onBoth('a picture that cannot be read is said, and nothing is sent without it unseen', { ai: true }, async (app) => {
  const { google, page } = app;
  const broken = { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') };
  await choose(app, broken);
  await page.getByText('Das Bild konnte nicht gelesen werden.').waitFor();
  assert.deepEqual([await thumbs(app).count(), await stored(app, 'photos')], [0, []]);
  await choose(app, [broken, ...await pictures(page, 1)]);
  await collected(app, 1);
  assert.deepEqual([google.requests.length, await stored(app, 'meals')], [0, []]);
});

onBoth('without the AI the meal is stored and opened; the shortcuts do not apply with a picture', async (app) => {
  const { page, google } = app;
  await pick(app);
  await field(app).fill('2 Eier');
  await app.button('Eintragen').click();
  await page.getByText('Werte fehlen.', { exact: true }).waitFor();
  await page.getByRole('img', { name: 'Foto der Mahlzeit' }).waitFor();
  const [meal] = await stored(app, 'meals');
  assert.deepEqual([meal.source, meal.input, meal.items, meal.state], ['photo', '2 Eier', [], 'estimated']);
  assert.equal(google.requests.length, 0);
});

onBoth('entered in one tab, it is gone in the other and does not come back', { ai: true }, async (app) => {
  const { google, page } = app;
  google.answers = [BREAKFAST];
  await pick(app);
  await field(app).fill('200 g');
  await collected(app, 1);
  await visibility(page, 'hidden');
  await until(async () => (await drafts(app))[0].text === '200 g', 'the text');
  const other = await app.context.newPage();
  other.on('pageerror', (error) => app.errors.push(`pageerror: ${error.message}`));
  await other.goto(app.server.url);
  await other.getByRole('img', { name: 'Foto 1' }).waitFor();
  await other.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await until(async () => (await stored(app, 'meals')).length === 1, 'entered');
  // The first tab was in the background all along.
  await page.getByRole('img', { name: 'Foto 1' }).waitFor({ state: 'detached' });
  await visibility(page, 'visible');
  await visibility(page, 'hidden');
  await app.settle();
  assert.deepEqual(await drafts(app), []);
  assert.equal(await field(app).inputValue(), '');
  assert.equal((await stored(app, 'meals')).length, 1);
});

onBoth('the values read from a pack are taken, and said to be from it', { ai: true }, async (app) => {
  const { google, page } = app;
  const items = [
    { name: 'Magerquark', grams: 200, kcal100: 81, protein100: 14, carbs100: 3, fat100: 1, label: true },
    { name: 'Banane', grams: 120, kcal100: 95, protein100: 1, carbs100: 20, fat100: 0, label: false },
  ];
  google.answers = [{ name: 'Quark mit Banane', assumption: '', items }];
  await pick(app);
  await field(app).fill('Magerquark 200 g, eine Banane');
  await app.button('Eintragen').click();
  await app.meal('Quark mit Banane').getByText(/kcal/).waitFor();
  const [meal] = await stored(app, 'meals');
  assert.deepEqual(meal.items.map((item) => [item.name, item.from]), [['Magerquark', 'label'], ['Banane', 'table']]);
  assert.equal(meal.items[0].kcal100, 81);
  const schema = google.requests[0].body.generationConfig.responseSchema;
  assert.ok(JSON.stringify(schema).includes('label'));
  await app.meal('Quark mit Banane').click();
  await app.settle();
  await page.getByRole('button', { name: /^Magerquark/ }).first().click();
  await page.getByRole('dialog').getByText('Werte: von der Packung.').waitFor();
});

onBoth('thumbnails, recording and buttons fit at 320 and 390 px, with large text, light and dark', { ai: true }, async (app) => {
  const { page } = app;
  await watchMicrophone(app);
  await pick(app, 6);
  await collected(app, 6);
  await record(app);
  for (const [width, size, look] of [[320, '100%', 'dark'], [320, '150%', 'light'], [390, '100%', 'light'],
    [390, '150%', 'dark']]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(([font, theme]) => {
      document.documentElement.style.setProperty('font-size', font);
      document.documentElement.dataset.look = theme;
    }, [size, look]);
    assert.deepEqual(await cutOff(page), [], `${width} ${size}`);
    // The empty field holds its whole placeholder.
    assert.ok(await field(app).evaluate((el) => el.scrollHeight <= el.clientHeight + 1), `placeholder ${width} ${size}`);
  }
});
