// A new version: offered first on „Heute“ and in the settings, installed on a tap, and nothing typed is lost.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onBoth, ROOT, visibility } from './helpers.js';

const source = (file) => readFileSync(join(ROOT, file), 'utf8');
const OLD = Number(source('version.js').match(/BUILD = (\d+)/)[1]);

const offer = (page) => page.getByRole('button', { name: 'Jetzt installieren' });
const hidden = (app) => visibility(app.page, 'hidden');
const back = (app) => visibility(app.page, 'visible');

// The next release: another service worker file and a raised version number. Found when the app comes back.
async function release(app, reload = true) {
  // Only a page that a worker already serves can be updated; the first one is not.
  if (reload) await app.reload();
  app.server.overrides.set('sw.js', `${source('sw.js').replace(/(const VERSION = ')[^']*(';)/, '$1next$2')}\n// next\n`);
  app.server.overrides.set('version.js', source('version.js').replace(/BUILD = \d+/, `BUILD = ${OLD + 1}`));
  await hidden(app);
  await back(app);
  await offer(app.page).waitFor();
}

async function installed(app) {
  await app.ready();
  await app.tab('Mehr');
  assert.equal(await app.page.getByText(`Version ${OLD + 1}`).count(), 1);
  assert.equal(await offer(app.page).count(), 0);
}

const field = (page) => page.getByRole('textbox', { name: 'Was hast du gegessen?' });

onBoth('offered on „Heute“ without a reload; after the tap the new version runs and typed text is still there',
  { serviceWorker: true, clock: '2027-01-05T12:00:00+01:00' }, async (app) => {
    const { page } = app;
    // The first installation is no update.
    assert.equal(await offer(page).count(), 0);
    await app.reload();
    assert.equal(await offer(page).count(), 0);
    await page.evaluate(() => { window.__same = true; });
    await field(page).fill('Zauberbrei');
    await app.tab('Verlauf');
    await page.getByLabel('Anderen Tag nachtragen').fill('2027-01-03');
    await app.button('Tag öffnen').click();
    await app.settle();
    await field(page).fill('Zauberkuchen');
    await app.tab('Heute');
    await release(app, false);
    assert.equal(await page.evaluate(() => window.__same), true);
    // Right under the title, above everything else.
    assert.equal(await page.locator('main > :nth-child(2)').getByRole('button', { name: 'Jetzt installieren' }).count(), 1);
    await page.getByText('Eine neue Version der App liegt bereit.').waitFor();
    await app.tab('Essen');
    await app.button('Überspringen').click();
    await page.getByRole('textbox', { name: 'Was ist da?' }).fill('Eier und');
    await app.tab('Mehr');
    await offer(page).waitFor();
    await app.tab('Heute');
    const loaded = page.waitForEvent('load');
    await offer(page).click();
    await loaded;
    await app.ready();
    assert.equal(await field(page).inputValue(), 'Zauberbrei');
    await app.tab('Essen');
    assert.equal(await page.getByRole('textbox', { name: 'Was ist da?' }).inputValue(), 'Eier und');
    assert.equal(await page.evaluate(() => sessionStorage.getItem('food-drafts')), null);
    await app.tab('Verlauf');
    await page.getByLabel('Anderen Tag nachtragen').fill('2027-01-03');
    await app.button('Tag öffnen').click();
    await app.settle();
    assert.equal(await field(page).inputValue(), 'Zauberkuchen');
    await installed(app);
    assert.deepEqual(await page.evaluate(() => caches.keys()), ['food-next']);
  });

