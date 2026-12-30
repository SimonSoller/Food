// A photo full screen: fitted at first, then zoomed by double tap, two fingers and keys, and closed again.
import assert from 'node:assert/strict';
import { cutOff, mealAnswer, onBoth, storedMeal, until } from './helpers.js';

/** Drawn pictures of 768 x 1024 with lines like a table, in different colours. */
const drawn = (page, count) => page.evaluate((n) => Array.from({ length: n }, (_, i) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 768, height: 1024 });
  const context = canvas.getContext('2d');
  context.fillStyle = `hsl(${i * 120 + 40} 70% 85%)`;
  context.fillRect(0, 0, 768, 1024);
  context.fillStyle = 'black';
  context.font = '34px sans-serif';
  for (let row = 0; row < 14; row += 1) context.fillText(`Testwert ${i + 1}.${row + 1}   ${row * 7 + 3} g`, 40, 80 + row * 68);
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}), count);

/** A stored meal with pictures, opened. */
async function openMeal(app, count) {
  const images = await drawn(app.page, count);
  await app.db('putRecord', 'photos', { id: 'pz', at: Date.now(), images });
  const at = new Date().toISOString();
  await app.db('putRecord', 'meals', storedMeal('a', 'Testteller', [['Testzutat', 100, 200]], { at, source: 'photo', photo: 'pz' }));
  await app.reload();
  await app.meal('Testteller').click();
  await app.button('Foto 1 ansehen').waitFor();
  await app.settle();
}

const viewer = (app) => app.page.locator('dialog.zoom[open]');
const picture = (app) => viewer(app).locator('img');
async function open(app, number = 1) {
  await app.button(`Foto ${number} ansehen`).click();
  await viewer(app).waitFor();
  await app.page.waitForFunction(() => document.querySelector('.zoom img')?.style.getPropertyValue('--w'));
}
const closed = (app) => app.page.locator('dialog.zoom').waitFor({ state: 'detached' });

/** The view as set, and the stage and the fitted picture in pixels. */
const state = (app) => app.page.evaluate(() => {
  const image = document.querySelector('dialog.zoom[open] img');
  const stage = image.parentElement;
  const value = (name) => parseFloat(image.style.getPropertyValue(name));
  return {
    s: value('--s'), x: value('--x'), y: value('--y'), w: value('--w'), h: value('--h'),
    width: stage.clientWidth, height: stage.clientHeight,
  };
});

/** Pointer events on the stage, as [type, id, dx, dy] from its middle. */
const pointers = (app, events) => app.page.evaluate((list) => {
  const stage = document.querySelector('dialog.zoom[open] .zoom-stage');
  const box = stage.getBoundingClientRect();
  for (const [type, id, dx, dy] of list) {
    stage.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'touch', bubbles: true, cancelable: true,
      clientX: box.left + box.width / 2 + dx, clientY: box.top + box.height / 2 + dy,
    }));
  }
}, events);
const drag = (app, from, to) => pointers(app, [
  ['pointerdown', 1, ...from], ['pointermove', 1, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2],
  ['pointermove', 1, ...to], ['pointerup', 1, ...to],
]);
const tap = (app, dx, dy) => pointers(app, [['pointerdown', 1, dx, dy], ['pointerup', 1, dx, dy]]);
const doubleTap = async (app, dx = 0, dy = 0) => { await tap(app, dx, dy); await tap(app, dx, dy); };
const focused = (page) => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1, `${what}: ${a} is not ${b}`);

onBoth('fitted at first; double tap, two fingers and dragging; closing gives the focus back', async (app) => {
  const { page } = app;
  await openMeal(app, 1);
  await open(app);
  let now = await state(app);
  assert.deepEqual([now.s, now.x, now.y], [1, 0, 0]);
  assert.ok(now.w <= now.width + 0.5 && now.h <= now.height + 0.5 && (now.width - now.w < 1 || now.height - now.h < 1), 'fitted');
  assert.equal(await viewer(app).getByRole('button').count(), 1, 'one picture: nothing to page through');
  const box = await app.button('Schließen').boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44);

  // A tap, beside the picture too, does nothing.
  await tap(app, 0, -now.height / 2 + 2);
  await new Promise((done) => setTimeout(done, 350));
  assert.equal((await state(app)).s, 1);

  await doubleTap(app, 60, 40);
  now = await state(app);
  near(now.s, 2.5, 'scale');
  near(now.x, -90, 'the point stays: x');
  await doubleTap(app);
  assert.equal((await state(app)).s, 1);

  // Two fingers apart by twice as much, beside the middle.
  await pointers(app, [['pointerdown', 1, 0, 0], ['pointerdown', 2, 60, 0], ['pointermove', 1, -30, 0], ['pointermove', 2, 90, 0]]);
  now = await state(app);
  near(now.s, 2, 'pinch scale');
  near(now.x, -30, 'pinch x');
  // One finger goes, the other drags on without a jump.
  await pointers(app, [['pointerup', 2, 90, 0], ['pointermove', 1, -20, 0], ['pointerup', 1, -20, 0]]);
  near((await state(app)).x, -20, 'x after lifting one finger');

  await drag(app, [0, 0], [2000, 2000]);
  now = await state(app);
  near(now.x, (now.w * now.s - now.width) / 2, 'left edge');
  near(now.y, Math.max(0, (now.h * now.s - now.height) / 2), 'top edge');
  await drag(app, [0, 0], [-4000, -4000]);
  near((await state(app)).x, -(now.w * now.s - now.width) / 2, 'right edge');
  assert.equal(await viewer(app).count(), 1);

  await page.keyboard.press('0');
  assert.equal((await state(app)).s, 1);
  await page.keyboard.press('+');
  near((await state(app)).s, 1.25, 'key +');
  await page.keyboard.press('-');
  near((await state(app)).s, 1, 'key -');
  const middle = await viewer(app).locator('.zoom-stage').boundingBox();
  await page.mouse.move(middle.x + middle.width / 2, middle.y + middle.height / 2);
  for (let i = 0; i < 8; i += 1) await page.mouse.wheel(0, -600);
  await until(async () => (await state(app)).s === 5, 'the wheel');
  await page.keyboard.press('ArrowLeft');
  assert.ok((await state(app)).x > 0, 'the arrow moves');

  // Upright or on its side, the picture stays inside.
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.height, height: size.width });
  await until(async () => {
    const turned = await state(app);
    return Math.abs(turned.x) <= Math.max(0, (turned.w * turned.s - turned.width) / 2) + 1 && turned.width > turned.height;
  }, 'the turned stage');
  await page.setViewportSize(size);

  await app.button('Schließen').click();
  await closed(app);
  assert.equal(await focused(page), 'Foto 1 ansehen');

  await open(app);
  assert.equal((await state(app)).s, 1, 'fitted again');
  await page.keyboard.press('Escape');
  await closed(app);
  await until(async () => (await focused(page)) === 'Foto 1 ansehen', 'the focus');

  await open(app);
  await page.goBack();
  await closed(app);
  assert.ok(await app.button('Foto 1 ansehen').isVisible(), 'the meal is still there');
});

onBoth('several pictures: buttons, arrows and swiping, but not while zoomed', async (app) => {
  await openMeal(app, 3);
  await open(app, 2);
  const shows = async (n) => {
    await viewer(app).getByText(`${n} von 3`, { exact: true }).waitFor();
    assert.equal(await picture(app).getAttribute('alt'), `Foto ${n} von 3`);
  };
  await shows(2);
  await app.button('Nächstes Foto').click();
  await shows(3);
  await app.button('Nächstes Foto').click({ force: true });
  await shows(3);
  await app.button('Vorheriges Foto').click();
  await app.button('Vorheriges Foto').click();
  await shows(1);
  await app.page.keyboard.press('ArrowRight');
  await shows(2);
  await drag(app, [100, 0], [-60, 10]);
  await shows(3);
  await drag(app, [100, 0], [-60, 10]);
  await shows(3);
  await drag(app, [-100, 0], [60, 0]);
  await shows(2);
  await drag(app, [0, 0], [30, 0]);
  await shows(2);
  assert.equal((await state(app)).x, 0, 'back in the middle');
  await doubleTap(app);
  await drag(app, [100, 0], [-100, 0]);
  await shows(2);
  near((await state(app)).s, 2.5, 'still zoomed');
  await app.button('Nächstes Foto').click();
  await shows(3);
  assert.equal((await state(app)).s, 1, 'the next one fitted');
});

onBoth('in the composer the picture opens and the cross only removes', async (app) => {
  const { page } = app;
  const images = await drawn(page, 2);
  const files = images.map((data, i) => ({ name: `${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') }));
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles(files);
  await app.button('Foto 2 ansehen').waitFor();
  const thumb = await app.button('Foto 1 ansehen').boundingBox();
  assert.deepEqual([thumb.width, thumb.height], [72, 72]);
  await open(app, 2);
  await viewer(app).getByText('2 von 2').waitFor();
  await app.button('Schließen').click();
  await closed(app);
  assert.equal(await focused(page), 'Foto 2 ansehen');
  await app.button('Foto 2 entfernen').click();
  await app.button('Foto 2 ansehen').waitFor({ state: 'detached' });
  assert.equal(await page.locator('dialog.zoom').count(), 0);
  assert.equal(await focused(page), 'Foto 1 entfernen');
});

onBoth('an estimate that comes in behind the viewer leaves it as it is', { ai: true }, async (app) => {
  const { page, google } = app;
  const gate = google.gate();
  google.answers = [{ value: mealAnswer('Testeintopf', [['Testzutat', 300, 100, 5]]), after: gate.after }];
  const [data] = await drawn(page, 1);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') }]);
  await app.button('Foto 1 ansehen').waitFor();
  await app.button('Eintragen').click();
  await app.meal('Foto').click();
  await app.button('Foto 1 ansehen').waitFor();
  await app.settle();
  await open(app);
  await doubleTap(app, 40, 40);
  const before = await state(app);
  await viewer(app).locator('img').evaluate((el) => { window.__shown = el; });
  gate.open();
  await page.locator('main h1', { hasText: 'Testeintopf' }).or(page.locator('main input[value="Testeintopf"]')).first()
    .waitFor({ state: 'attached' });
  assert.deepEqual(await state(app), before);
  assert.ok(await page.evaluate(() => window.__shown.isConnected));
});

onBoth('at 320 px with large text nothing is cut, upright and on its side', async (app) => {
  const { page } = app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMeal(app, 2);
  await page.evaluate(() => document.documentElement.style.setProperty('font-size', '150%'));
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await open(app);
    assert.deepEqual(await cutOff(page), [], `${width} x ${height}`);
    const now = await state(app);
    assert.ok(now.h > 0 && now.h <= now.height + 0.5 && now.w <= now.width + 0.5, 'fitted');
    assert.ok(now.height > height / 2, 'room for the picture');
    for (const name of ['Schließen', 'Vorheriges Foto', 'Nächstes Foto']) {
      const box = await app.button(name).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height, name);
    }
    await app.button('Schließen').click();
    await closed(app);
  }
});
