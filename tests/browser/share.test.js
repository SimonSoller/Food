// „Für KI teilen“: one text file with a question and the data, handed over inside the tap.
import assert from 'node:assert/strict';
import { onBoth, storedMeal } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const button = (app) => app.page.getByRole('button', { name: 'Für KI teilen' });

async function prepared(app) {
  await app.db('putRecord', 'meals', storedMeal('m-geheim', 'Zauberbrei', [['Zauberzutat', 200, 150]]));
  await app.db('putValue', 'ai', { on: false, key: 'invented-test-key' });
  await app.db('putValue', 'profile', { diet: 'vegan', weights: [{ day: '2027-01-04', kg: 65 }] });
  await app.reload();
  await app.tab('Einstellungen');
}

onBoth('the file is shared inside the tap, with name, type and content', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.tab('Einstellungen');
  assert.ok(await button(app).isDisabled());
  await prepared(app);
  await page.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      window.__shared = { active: navigator.userActivation?.isActive ?? true, inTap: !!window.event, name: files[0].name,
        type: files[0].type, text: await files[0].text() };
    };
  });
  await button(app).click();
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);
  assert.deepEqual([shared.active, shared.inTap, shared.name, shared.type], [true, true, 'essen-fuer-ki-2027-01-05.txt', 'text/plain']);
  assert.match(shared.text, /Zauberzutat 200 g/);
  assert.match(shared.text, /04\.01\.2027: 65 kg/);
  assert.match(shared.text, /Ernährung: Vegan/);
  assert.doesNotMatch(shared.text, /invented-test-key|m-geheim/);
  // It is no backup.
  await page.getByText('Noch keine Sicherung.').waitFor();
});

onBoth('where sharing is not offered the file is downloaded', { clock: NOON }, async (app) => {
  const { page } = app;
  await prepared(app);
  await page.evaluate(() => { navigator.share = undefined; });
  const download = page.waitForEvent('download');
  await button(app).click();
  assert.equal((await download).suggestedFilename(), 'essen-fuer-ki-2027-01-05.txt');
  await page.getByText('Datei heruntergeladen').waitFor();
});
