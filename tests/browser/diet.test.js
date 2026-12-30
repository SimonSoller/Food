// Vegetarian and vegan as a choice, and the folded lists of the food profile.
import assert from 'node:assert/strict';
import { cutOff, mealAnswer, onBoth, visibility } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const profile = (app) => app.db('getValue', 'profile');
const radio = (page, name) => page.getByRole('radio', { name, exact: true });
const summary = (page, title) => page.getByRole('button', { name: new RegExp(`^${title}: `) });
const cards = (page) => page.locator('.suggestion-open');

async function openProfile(app) {
  await app.tab('Einstellungen');
  await app.button('Essensprofil').click();
  await app.settle();
}

onBoth('diet and lists in the first visit; only vegan dishes are offered then', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.tab('Vorschläge');
  assert.equal(await summary(page, 'Was verträgst du nicht\\?').getAttribute('aria-expanded'), 'false');
  assert.equal(await summary(page, 'Mag ich nicht').getAttribute('aria-expanded'), 'false');
  assert.equal(await page.getByRole('textbox').count(), 0);
  await radio(page, 'Vegan').click();
  await app.button('Weiter').click();
  assert.equal(await page.locator('.chips .chip').count(), 12);
  await app.button('Fertig').click();
  await cards(page).first().waitFor();
  assert.equal((await profile(app)).diet, 'vegan');
});

onBoth('folded lists show what is chosen, keep a half typed word and start folded again', { clock: NOON }, async (app) => {
  const { page } = app;
  await openProfile(app);
  const own = summary(page, 'Unverträglichkeiten');
  assert.match(await own.innerText(), /Nichts ausgewählt/);
  await own.click();
  assert.equal(await own.getAttribute('aria-expanded'), 'true');
  assert.ok(await own.evaluate((el) => el === document.activeElement));
  for (const name of ['Laktose', 'Gluten', 'Nüsse', 'Ei', 'Soja']) await app.button(name).click();
  await page.getByRole('textbox', { name: 'Unverträglichkeiten ergänzen' }).fill('Rosin');
  await own.click();
  assert.equal((await own.locator('.row-label').innerText()).trim(), 'Laktose, Gluten, Nüsse und 2 weitere');
  await page.getByText('Bei einer echten Allergie schau selbst auf die Packung.').waitFor();
  await own.click();
  assert.equal(await page.getByRole('textbox', { name: 'Unverträglichkeiten ergänzen' }).inputValue(), 'Rosin');
  await app.tab('Heute');
  await app.tabButton('Einstellungen').click();
  await own.and(page.locator('[aria-expanded="false"]')).waitFor();
  await app.reload();
  await openProfile(app);
  assert.equal(await own.getAttribute('aria-expanded'), 'false');

  await app.unfold('Mag ich nicht');
  await app.button('Oliven').click();
  assert.deepEqual((await profile(app)).dislikes, ['Oliven']);
});

onBoth('a change of diet takes effect on the suggestions at once', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'intro', 'done');
  await app.reload();
  const other = await app.context.newPage();
  await other.goto(app.server.url);
  await openProfile(app);
  await radio(page, 'Vegan').click();
  await app.tabButton('Vorschläge').click();
  await cards(page).first().waitFor();
  const { excluded } = await import('../../diet.js');
  for (const name of await page.locator('.suggestion-open').allInnerTexts()) {
    assert.ok(!excluded({ name: name.split('\n')[0], items: [] }, ['vegan']), name);
  }
  await visibility(other, 'hidden');
  await other.getByRole('button', { name: 'Einstellungen' }).click();
  await other.getByRole('button', { name: 'Essensprofil' }).click();
  await other.getByRole('radio', { name: 'Vegan' }).and(other.locator(':checked')).waitFor();
  await other.close();
});

const dish = (name, part) => ({ ...mealAnswer(name, [[part, 200, 100, 10]]), minutes: 20, reheats: false, why: 'Passt.', steps: ['Koche alles.'] });

onBoth('an idea with something from an animal is neither shown nor stored', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [{ dishes: [dish('Zauberpfanne', 'Zaubergemüse'), dish('Zauberauflauf', 'Gouda')] }];
  await app.db('putValue', 'profile', { diet: 'vegan' });
  await app.db('putValue', 'intro', 'done');
  await app.db('putValue', 'fridge', { day: '2027-01-05', items: [{ name: 'Zaubergemüse' }] });
  await app.reload();
  await app.tab('Vorschläge');
  await page.getByRole('button', { name: /Neue Ideen/ }).click();
  await page.getByText('Zauberpfanne').first().waitFor();
  assert.equal(await page.getByText('Zauberauflauf').count(), 0);
  assert.deepEqual((await app.db('getAll', 'dishes')).map((d) => d.name), ['Zauberpfanne']);
  const sent = JSON.stringify(google.requests[0].body);
  assert.match(sent, /Ernährung: vegan/);
  assert.doesNotMatch(sent, /Nicht verwenden/);
});

onBoth('profile and first visit are not cut at 320 px with large text, light and dark', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.db('putValue', 'profile', { intolerances: ['Laktose', 'Nüsse', 'Meeresfrüchte', 'Sellerie', 'Senf'] });
  await app.reload();
  const check = async (what) => {
    for (const look of ['light', 'dark']) {
      await page.evaluate((value) => { document.documentElement.dataset.look = value; }, look);
      assert.deepEqual(await cutOff(page), [], `${what} ${look}`);
    }
  };
  const large = () => page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  await large();
  await app.tab('Vorschläge');
  await check('intro');
  await app.button('Weiter').click();
  await check('likes');
  await openProfile(app);
  await check('folded');
  await app.unfold('Unverträglichkeiten');
  await app.unfold('Mag ich nicht');
  await check('unfolded');
});
