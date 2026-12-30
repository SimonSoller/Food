// Windows and messages: how dialogs, the toast, the error banner and the photo viewer come, stay and go.
import assert from 'node:assert/strict';
import { onBoth, storedMeal, until } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const done = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Calls a function of ui/dom.js in the page. */
const dom = (app, body) => app.page.evaluate(`import(new URL('ui/dom.js', location.href).href).then((dom) => { ${body} })`);
const rounded = (el) => el.evaluate((node) => {
  const { top, left, width, height } = node.getBoundingClientRect();
  return [top, left, width, height].map(Math.round);
});
const settled = (page) => page.waitForFunction(() => !document.querySelector('dialog.leaving')
  && document.getAnimations().every((animation) => animation.playState !== 'running'));

// Closes by `how` and reads, before anything has moved, what is left on the screen.
const closing = (app, how) => app.page.evaluate((selector) => {
  const el = document.querySelector('dialog[open]');
  const rect = (node) => {
    const { top, left, width, height } = node.getBoundingClientRect();
    return [top, left, width, height].map(Math.round);
  };
  const stood = { rect: rect(el), scroll: el.scrollTop };
  [...el.querySelectorAll('button')].find((button) => (button.getAttribute('aria-label') ?? button.textContent) === selector).click();
  for (const animation of el.getAnimations()) { animation.pause(); animation.currentTime = 0; }
  const left = { rect: rect(el), scroll: el.scrollTop };
  for (const animation of el.getAnimations()) animation.play();
  return { stood, left, leaving: el.classList.contains('leaving') };
}, how);

onBoth('a form leaves from where it stands, also scrolled and in a low window; the shade goes with it', { clock: NOON }, async (app) => {
  const { page } = app;
  for (const height of [700, 380]) {
    await page.setViewportSize({ width: 390, height });
    await app.button('Von Hand').click();
    await settled(page);
    assert.equal(await page.locator('.shade').count(), 1);
    await page.locator('dialog[open]').evaluate((el) => { el.scrollTop = 60; });
    const seen = await closing(app, 'Abbrechen');
    assert.ok(seen.leaving);
    assert.deepEqual(seen.left, seen.stood, `at ${height}`);
    await page.locator('.shade').waitFor({ state: 'detached' });
    await settled(page);
    await app.settle();
  }
});

const shots = (page, count) => page.evaluate((n) => Array.from({ length: n }, (_, i) => {
  const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 800 });
  const context = canvas.getContext('2d');
  context.fillStyle = `hsl(${i * 120 + 40} 70% 70%)`;
  context.fillRect(0, 0, 600, 800);
  return canvas.toDataURL('image/jpeg').split(',')[1];
}), count);

onBoth('the viewer fades as a whole, and the next photo is there before the old one goes', async (app) => {
  const { page } = app;
  await app.db('putRecord', 'photos', { id: 'pz', at: Date.now(), images: await shots(page, 2) });
  await app.db('putRecord', 'meals', storedMeal('a', 'Testteller', [['Testzutat', 100, 200]],
    { at: new Date().toISOString(), source: 'photo', photo: 'pz' }));
  await app.reload();
  await app.meal('Testteller').click();
  await app.settle();
  await app.button('Foto 1 ansehen').click();
  await page.waitForFunction(() => document.querySelector('.zoom img')?.style.getPropertyValue('--w'));
  const turned = await page.evaluate(() => {
    const source = document.querySelector('.zoom img').src;
    document.querySelector('.zoom [aria-label="Nächstes Foto"]').click();
    const images = document.querySelectorAll('.zoom img');
    return { count: images.length, same: images[0].src === source };
  });
  assert.deepEqual(turned, { count: 1, same: true }, 'the old one stays until the new one is decoded');
  await page.getByText('2 von 2').waitFor();
  assert.ok(await page.locator('.zoom img').evaluate((img) => img.complete && img.naturalWidth === 600));
  await page.locator('.zoom canvas').waitFor({ state: 'detached' });
  await settled(page);
  const seen = await closing(app, 'Schließen');
  assert.deepEqual(seen.left.rect, seen.stood.rect, 'not collapsed to a strip');
});

onBoth('an error stands with the buttons, in sight at once', { clock: NOON }, async (app) => {
  const { page } = app;
  const inSight = () => page.locator('dialog[open] .field-error').evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return el.getAttribute('role') === 'alert' && el.parentElement.matches('.dialog-actions')
      && el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  await page.setViewportSize({ width: 390, height: 380 });
  await app.button('Von Hand').click();
  await app.button('Eintragen').last().click();
  assert.ok(await inSight(), '„Von Hand“');
  await app.button('Abbrechen').click();
  await page.setViewportSize({ width: 390, height: 700 });
  await app.tab('Mehr');
  await page.getByRole('button', { name: /^Meine Lebensmittel/ }).click();
  await app.settle();
  await app.button('Hinzufügen').click();
  await app.button('Speichern').click();
  assert.ok(await inSight(), '„Neues Lebensmittel“');
});

onBoth('toast and error banner show above a dialog, can be tapped, and stay when it goes', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.button('Von Hand').click();
  await settled(page);
  await dom(app, `dom.toast('Testmeldung', { label: 'Testknopf', run: () => { window.__run = (window.__run || 0) + 1; } });
    dom.showError('Testfehler');`);
  const reached = (selector) => page.locator(selector).evaluate((el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });
  await settled(page);
  assert.deepEqual([await reached('#toast span'), await reached('#error button')], [true, true]);
  await page.locator('#toast').getByRole('button', { name: 'Testknopf' }).click();
  assert.equal(await page.evaluate(() => window.__run), 1);
  assert.equal(await page.locator('dialog[open]').count(), 1, 'the dialog stays open');
  await dom(app, "dom.toast('Noch eine');");
  await page.keyboard.press('Escape');
  await page.locator('#bottom > #toast').getByText('Noch eine').waitFor();
  await page.locator('body > #error').getByText('Testfehler').waitFor();
});

onBoth('the toast takes every tap on it, and its buttons only once it has been seen', { clock: NOON }, async (app) => {
  const { page } = app;
  const early = await page.evaluate(async () => {
    const dom = await import(new URL('ui/dom.js', location.href).href);
    dom.toast('Testmeldung', { label: 'Testknopf', run: () => { window.__run = true; } });
    document.querySelector('#toast button').click();
    return !!window.__run;
  });
  assert.equal(early, false);
  await settled(page);
  assert.ok(await page.locator('#toast').evaluate((el) => {
    const { left, top, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(left + 20, top + height / 2));
  }), 'a tap on its text stays with it');
  await done(400);
  await page.locator('#toast').getByRole('button', { name: 'Testknopf' }).click();
  assert.equal(await page.evaluate(() => window.__run), true);
});

onBoth('two buttons of the toast stay side by side', { clock: NOON }, async (app) => {
  const { page } = app;
  for (const [width, size] of [[390, '100%'], [320, '100%'], [320, '150%']]) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate((value) => { document.documentElement.style.fontSize = value; }, size);
    await dom(app, "dom.toast('3 Portionen aufgehoben', { label: 'Rückgängig', run() {} }, { label: 'Teilen', run() {} });");
    await settled(page);
    const [a, b] = await page.locator('#toast button').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
    assert.equal(a, b, `${width} ${size}`);
  }
});

onBoth('at 320 px with large text the toast keeps its words whole and the other names show their hint', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  await dom(app, "dom.toast('Eingetragen', { label: 'Rückgängig', run() {} });");
  await settled(page);
  assert.equal(await page.locator('#toast span').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects().length;
  }), 1);
  await app.tabButton('Mehr').dispatchEvent('click');
  await page.getByRole('button', { name: /^Meine Lebensmittel/ }).dispatchEvent('click');
  await app.button('Hinzufügen').dispatchEvent('click');
  assert.ok(await page.getByRole('textbox', { name: 'Auch genannt' }).evaluate((el) => {
    const style = getComputedStyle(el);
    const context = document.createElement('canvas').getContext('2d');
    context.font = `${style.fontSize} ${style.fontFamily}`;
    return context.measureText(el.placeholder).width <= el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  }), 'the hint is whole');
});

onBoth('„Von Hand“ keeps its buttons where they are while typing', { clock: NOON }, async (app) => {
  const { page } = app;
  for (const height of [760, 380]) {
    await page.setViewportSize({ width: 390, height });
    await app.button('Von Hand').click();
    await settled(page);
    const at = () => rounded(page.locator('dialog[open]').getByRole('button', { name: 'Eintragen', exact: true }));
    const first = await at();
    const name = page.getByRole('textbox', { name: 'Lebensmittel' });
    for (const text of ['R', 'Re', 'Reis', 'Reisxq', 'Ei', '']) {
      await name.fill(text);
      assert.deepEqual(await at(), first, `${height}: „${text}“`);
    }
    await app.button('Abbrechen').click();
    await settled(page);
    await app.settle();
  }
});

onBoth('a form stays within what the keyboard leaves to see (simulated)', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.button('Von Hand').click();
  await settled(page);
  const keyboard = (height) => page.evaluate((value) => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => value ?? window.innerHeight });
    window.visualViewport.dispatchEvent(new Event('resize'));
  }, height);
  const ok = page.locator('dialog[open]').getByRole('button', { name: 'Eintragen', exact: true });
  const bottom = async () => { const box = await ok.boundingBox(); return box.y + box.height; };
  await keyboard(400);
  assert.ok(await bottom() <= 400, `${await bottom()}`);
  await keyboard(null);
  assert.equal(await page.locator('dialog.keyboard').count(), 0);
});

onBoth('a sheet slides to its new height, keeps its title, and gives way to the next one at once', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putRecord', 'prepared', { id: 'p1', dishId: 'd-test', name: 'Testeintopf', cookedAt: '2027-01-04', portions: 3,
    left: 2, items: storedMeal('x', 'x', [['Testzutat', 100, 200]]).items, potGrams: null });
  for (let i = 0; i < 20; i += 1) {
    await app.db('putRecord', 'meals', storedMeal(`m${i}`, `Testessen ${i}`, [['Testzutat', 100, 200]], { favorite: true }));
  }
  await app.reload();
  await page.getByRole('button', { name: 'Favoriten' }).click();
  await settled(page);
  const title = page.locator('dialog[open] h2');
  const before = await rounded(title);
  await page.locator('dialog[open]').evaluate((el) => { el.scrollTop = 300; });
  assert.deepEqual(await rounded(title), before, 'the title stays');
  const gone = await page.evaluate(async () => {
    const dom = await import(new URL('ui/dom.js', location.href).href);
    document.querySelector('dialog[open]').close();
    dom.dialog({ title: 'Testfrage' });
    return [document.querySelectorAll('dialog').length, document.querySelectorAll('.shade').length];
  });
  assert.deepEqual(gone, [1, 1]);
  await app.button('Abbrechen').click();
  await settled(page);
  await app.settle();

  await page.getByRole('region', { name: 'Testeintopf' }).locator('.stock-open').click();
  await app.settle();
  await app.button('Teilen').click();
  await settled(page);
  const sheet = page.locator('dialog[open]');
  const slid = await sheet.evaluate((el) => {
    const height = el.offsetHeight;
    el.querySelector('.stepper .value').click();
    return [el.offsetHeight !== height, el.getAnimations().some((animation) => animation.id === 'grow')];
  });
  assert.deepEqual(slid, [true, true]);
  await until(async () => (await sheet.evaluate((el) => el.getAnimations().length)) === 0, 'the slide');
});
