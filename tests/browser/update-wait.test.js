// Installing a new version when it takes longer: no word from the worker, or a recording under way.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fakeMicrophone, onBoth, ROOT, visibility } from './helpers.js';

fakeMicrophone();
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
  await app.tab('Einstellungen');
  assert.equal(await app.page.getByText(`Version ${OLD + 1}`).count(), 1);
  assert.equal(await offer(app.page).count(), 0);
}

onBoth('a version that another tab has already switched to still installs, after a wait',
  { serviceWorker: true }, async (app) => {
    const { page } = app;
    await release(app);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.waiting.postMessage({ type: 'SKIP_WAITING' })));
    const loaded = page.waitForEvent('load', { timeout: 15000 });
    await offer(page).click();
    await page.getByRole('button', { name: 'Wird installiert …' }).and(page.locator(':disabled')).waitFor();
    await loaded;
    await installed(app);
  });

onBoth('while a recording runs or is held, the button waits and says why', { serviceWorker: true, ai: true }, async (app) => {
  const { page } = app;
  await release(app);
  await app.button('Sprechen').click();
  await app.button('Fertig').waitFor();
  await page.getByText('Erst die Aufnahme mit „Fertig“ oder „Abbrechen“ abschließen.').waitFor();
  assert.ok(await offer(page).isDisabled());
  await app.button('Abbrechen').click();
  await page.getByText('Eine neue Version der App liegt bereit.').waitFor();
  assert.ok(await offer(page).isEnabled());
});
