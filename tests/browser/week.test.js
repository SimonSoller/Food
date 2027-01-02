// The week plan: loading a file, „Geplant“ on „Heute“, „Woche“ and the recipe.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sampleWeek } from '../week-sample.js';
import { cutOff, onBoth, until } from './helpers.js';
import { choose, load, MONDAY, openPart, part, SUNDAY } from './week-helpers.js';

const planned = (page) => page.getByRole('region', { name: 'Geplant' });
const meals = async (app) => (await app.db('getAll', 'meals'));
const count = (app, n) => until(async () => (await meals(app)).length === n, `${n} meals`);

onBoth('the file is loaded with the person chosen; „Heute“ shows the day', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await openPart(app, 'Woche');
  await page.getByText('Plant ihr die Woche zu zweit?').waitFor();
  await choose(page, sampleWeek());
  const sheet = page.getByRole('dialog', { name: 'Woche 1' });
  await sheet.getByText('1.–3. Februar · Für Anna und Ben').waitFor();
  assert.ok(await sheet.getByRole('button', { name: 'Laden', exact: true }).isDisabled());
  await sheet.getByRole('radio', { name: 'Anna' }).check();
  await sheet.getByRole('button', { name: 'Laden', exact: true }).click();
  await page.getByText('Woche geladen', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Montag, 1. Februar · heute' }).waitFor();
  await app.settle();
  await app.tab('Heute');
  const group = planned(page);
  await group.getByText('Abends Kartoffeln für morgen kochen').waitFor();
  assert.match(await group.innerText(), /Frühstück\s+Testbrei\s+313 kcal · 13 g Eiweiß/);
  // Anna has no snack.
  assert.equal(await group.getByText('Testsnack').count(), 0);
});

onBoth('„Gegessen“ enters one meal, „Rückgängig“ and deleting offer it again', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.tab('Heute');
  const eat = page.getByRole('button', { name: 'Testtopf gegessen' });
  await eat.evaluate((button) => { button.click(); button.click(); });
  await page.getByText('Eingetragen', { exact: true }).waitFor();
  await count(app, 1);
  assert.equal(await eat.count(), 0);
  const [meal] = await meals(app);
  assert.deepEqual([meal.source, meal.state, meal.planned.day], ['planned', 'checked', '2027-02-01']);
  await app.meal('Testtopf').getByText('aus dem Wochenplan').waitFor();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await count(app, 0);
  await eat.waitFor();
  await page.clock.fastForward('00:02');
  await eat.click();
  await count(app, 1);
  await app.meal('Testtopf').click();
  await app.settle();
  await app.button('Löschen').click();
  await count(app, 0);
  await eat.waitFor();
  // Never asked about.
  assert.equal(app.google.requests.length, 0);
});

onBoth('the recipe shows the batch with both amounts, takes another amount and „Heute nicht“', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.tab('Heute');
  await planned(page).getByRole('button', { name: /Testtopf/ }).first().click();
  await app.heading('Testtopf').waitFor();
  await page.getByRole('heading', { name: 'Für 6 Portionen: Mo bis Mi' }).waitFor();
  const table = page.getByRole('table', { name: 'Für 6 Portionen: Mo bis Mi' });
  assert.deepEqual(await table.getByRole('columnheader').allInnerTexts().then((t) => t.map((s) => s.split('\n')[0])),
    ['Zutat', 'Zusammen', 'Anna', 'Ben']);
  assert.match((await table.getByRole('row', { name: /Testkartoffel/ }).innerText()).replace(/\s+/g, ' '), /1\.800 g 250 g 350 g/);
  assert.match((await table.getByRole('row', { name: /Testschinken/ }).innerText()).replace(/\s+/g, ' '), /6 Scheiben 2 Scheiben –/);
  assert.match((await table.getByRole('row', { name: /Testgewürz/ }).innerText()).replace(/\s+/g, ' '), /9 g ½ TL 2 g/);
  await page.getByText('Alles kochen.').waitFor();
  await app.settle();
  await app.button('Menge').click();
  await page.getByRole('dialog').getByRole('button', { name: '½ Portion gegessen' }).click();
  await page.getByText('✓ Schon eingetragen.').waitFor();
  assert.equal((await meals(app))[0].portion, 0.5);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await app.button('Heute nicht').click();
  await page.getByText('Weggelassen.').waitFor();
  await app.button('Doch anbieten').waitFor();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await app.button('Heute nicht').waitFor();
  await page.clock.fastForward('00:02');
  await app.button('Heute nicht').click();
  await page.getByRole('button', { name: 'Heute' }).first().click();
  await app.settle();
  await app.tab('Heute');
  assert.equal(await page.getByRole('button', { name: 'Testtopf gegessen' }).count(), 0);
  await page.getByRole('button', { name: 'Testbrei gegessen' }).first().waitFor();
});

onBoth('cooking ahead stands on its day, also before the week', { clock: SUNDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await page.getByRole('heading', { name: 'Sonntag, 31. Januar · heute' }).waitFor();
  await app.settle();
  await app.tab('Heute');
  await planned(page).getByRole('button', { name: /Vorkochen: Testtopf/ }).click();
  await app.heading('Testtopf').waitFor();
  // Nothing of it is eaten today.
  assert.equal(await app.button('Gegessen').count(), 0);
});

onBoth('„Woche“: the other person, handing it on, deleting with „Rückgängig“', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  const day = page.getByRole('region', { name: 'Montag, 1. Februar · heute' });
  assert.equal(await day.getByText('Testsnack').count(), 0);
  await page.getByRole('radiogroup', { name: 'Deine Portion' }).getByRole('radio', { name: 'Ben' }).check();
  await page.getByRole('heading', { name: 'Deine Portion: Ben' }).waitFor();
  await day.getByText('Testsnack').waitFor();
  await day.getByText('Testtopf ohne Schinken').waitFor();
  await day.getByText('vorgekocht am So.').first().waitFor();

  const download = page.waitForEvent('download');
  await app.button('Woche weitergeben').click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'food-woche-2027-02-01.json');
  const text = await readFile(await file.path(), 'utf8');
  assert.deepEqual(JSON.parse(text).people, sampleWeek().people);
  assert.ok(!text.includes('ticked') && !text.includes('"me"'));

  await app.button('Woche löschen').click();
  await page.getByText('Plant ihr die Woche zu zweit?').waitFor();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.getByRole('heading', { name: 'Deine Portion: Ben' }).waitFor();
});

onBoth('a damaged file is refused with a message; loading the same week again asks first', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await openPart(app, 'Woche');
  await choose(page, '{"app":"food"');
  await page.getByRole('dialog').getByText('Die Datei ist kein lesbarer Wochenplan.').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  await choose(page, sampleWeek((w) => { w.days[0].meals[0].dish = 'fehlt'; }));
  await page.getByRole('dialog').getByText('Tag 1, Mahlzeit 1: unbekanntes Gericht.').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
  assert.equal(await app.db('getValue', 'weeks'), null);
  await page.getByRole('dialog').waitFor({ state: 'detached' });

  await load(app);
  await app.settle();
  await choose(page, sampleWeek());
  // The person is known by now.
  await page.getByRole('dialog').getByRole('button', { name: 'Laden', exact: true }).click();
  await page.getByRole('dialog', { name: 'Woche ersetzen?' }).getByRole('button', { name: 'Ersetzen' }).click();
  await page.getByText('Woche geladen', { exact: true }).waitFor();
  assert.equal((await app.db('getValue', 'weeks')).length, 1);
});

onBoth('what I do not eat is said before loading, and the part is remembered', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'profile', { intolerances: ['Testschinken'] });
  await app.reload();
  await openPart(app, 'Woche');
  await choose(page, sampleWeek());
  await page.getByRole('dialog').getByRole('radio', { name: 'Anna' }).check();
  await page.getByRole('dialog').getByText('Darin ist etwas, das du nicht isst: Testtopf (Testschinken).').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();
  await app.reload();
  await app.tab('Essen');
  assert.ok(await page.getByRole('radio', { name: 'Woche' }).isChecked());
  await part(page, 'Vorschläge').check();
  await page.getByText('Zwei kurze Schritte, damit die Vorschläge passen.').waitFor();
});

onBoth('the week goes into the backup and comes back', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  await app.tab('Mehr');
  const download = page.waitForEvent('download');
  await app.button('Sicherung erstellen').click();
  const file = await readFile(await (await download).path(), 'utf8');
  assert.equal(JSON.parse(file).weeks[0].me, 'a');
  await app.button('Alles löschen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.equal(await app.db('getValue', 'weeks'), null);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('dialog').getByRole('button', { name: 'Überschreiben' }).click();
  await page.getByText('Sicherung wiederhergestellt').waitFor();
  await app.tab('Heute');
  await planned(page).getByRole('button', { name: 'Testtopf gegessen' }).waitFor();
});

onBoth('week, recipe and „Heute“ cut nothing at 320 px', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(app, { week: sampleWeek((w) => { w.dishes[1].name = 'Vollkorn-Dinkelpfannkuchen mit Hüttenkäsefüllung und Schnittlauch'; }) });
  assert.deepEqual(await cutOff(page), [], 'Woche');
  await app.settle();
  await app.tab('Heute');
  assert.deepEqual(await cutOff(page), [], 'Heute');
  await planned(page).getByRole('button', { name: /Vollkorn/ }).first().click();
  await app.settle();
  assert.deepEqual(await cutOff(page), [], 'recipe');
});

// The week after: shopped for on Saturday and cooked ahead for on Sunday, while the first one runs until Sunday.
const firstWeek = () => sampleWeek((w) => {
  w.days.push({ day: '2027-02-07', notes: ['Sonntagsnotiz'], meals: [{ slot: 'dinner', dish: 'brei' }] });
  w.shopping = ['2027-01-30'];
});
const nextWeek = () => sampleWeek((w) => {
  w.name = 'Woche 2';
  w.start = '2027-02-08';
  w.days = [{ day: '2027-02-08', meals: [{ slot: 'lunch', dish: 'topf', cook: '2027-02-07' }] }];
  w.shopping = ['2027-02-06'];
  w.extras = [];
});

async function both(app) {
  await load(app, { week: firstWeek() });
  await app.settle();
  await choose(app.page, nextWeek());
  await app.page.getByRole('dialog').getByRole('button', { name: 'Laden', exact: true }).click();
  await app.page.getByRole('dialog').waitFor({ state: 'detached' });
  await app.settle();
}

onBoth('on the Sunday between two weeks „Heute“ has both', { clock: '2027-02-07T11:00:00+01:00' }, async (app) => {
  const { page } = app;
  await both(app);
  await app.tab('Heute');
  const group = planned(page);
  await group.getByText('Sonntagsnotiz').waitFor();
  await group.getByRole('button', { name: /Vorkochen: Testtopf/ }).waitFor();
  await group.getByRole('button', { name: 'Testbrei gegessen' }).waitFor();
});

onBoth('on Saturday „Einkauf“ is of the new week, „Woche“ of the running one', { clock: '2027-02-06T10:00:00+01:00' }, async (app) => {
  const { page } = app;
  await both(app);
  // Just loaded, the new week is the one shown; the next start goes by the day again.
  await app.reload();
  await openPart(app, 'Einkauf');
  await page.getByRole('heading', { name: 'Woche 2' }).waitFor();
  await openPart(app, 'Woche');
  await page.getByRole('heading', { name: 'Woche 1' }).waitFor();
  await page.getByRole('button', { name: 'Spätere Woche' }).click();
  await page.getByRole('button', { name: 'Frühere Woche' }).click();
  await openPart(app, 'Einkauf');
  await page.getByRole('heading', { name: 'Woche 1' }).waitFor();
});

onBoth('a past meal is entered on its day', { clock: '2027-02-02T12:00:00+01:00' }, async (app) => {
  const { page } = app;
  await load(app);
  await page.getByRole('region', { name: 'Montag, 1. Februar' }).getByRole('button', { name: /Abend/ }).click();
  await app.heading('Testbrei').waitFor();
  await app.button('Nicht gegessen').waitFor();
  assert.equal(await app.button('Heute nicht').count(), 0);
  await app.settle();
  await app.button('Gegessen').click();
  await page.getByText('Für Montag eingetragen', { exact: true }).waitFor();
  await count(app, 1);
  assert.match((await meals(app))[0].at, /^2027-02-01T19:00:00/);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await count(app, 0);
});

/* Ticking in „Woche“ ------------------------------------------------------------------------------------------- */

const WEDNESDAY = '2027-02-03T18:00:00+01:00';
const dayOf = (page, name) => page.getByRole('region', { name });
const box = (scope, name, i = 0) => scope.getByRole('checkbox', { name: `${name} gegessen`, exact: true }).nth(i);
const fold = (scope) => scope.getByRole('button', { name: /alles gegessen|erledigt/ });
// Longer than a double tap.
const tick = async (page, target) => {
  await page.waitForTimeout(600);
  await target.click();
};

onBoth('all days are listed on the last day, today in sight; coming back keeps the place', { clock: WEDNESDAY }, async (app) => {
  const { page } = app;
  await load(app);
  for (const name of ['Sonntag, 31. Januar', 'Montag, 1. Februar', 'Dienstag, 2. Februar', 'Mittwoch, 3. Februar · heute']) {
    await dayOf(page, name).waitFor({ state: 'attached' });
  }
  assert.equal(await page.getByText(/Vergangene Tage/).count(), 0);
  await app.settle();
  await app.tab('Heute');
  await app.tabButton('Essen').click();
  await app.settle();
  const top = () => page.locator('#main').evaluate((main) => main.scrollTop);
  assert.ok(await top() > 0);
  const heading = await page.getByRole('heading', { name: 'Mittwoch, 3. Februar · heute' }).boundingBox();
  const bar = await page.locator('#top-bar').boundingBox();
  assert.ok(heading.y >= bar.y + bar.height && heading.y < page.viewportSize().height / 2, `heading at ${heading.y}`);
  await page.locator('#main').evaluate((main) => { main.scrollTop = 60; });
  await dayOf(page, 'Montag, 1. Februar').getByRole('button', { name: /Mittag/ }).click();
  await app.heading('Testtopf').waitFor();
  await app.settle();
  await page.goBack();
  await app.heading('Essen').waitFor();
  await until(async () => await top() === 60 || await top() > 0, 'place');
  assert.equal(await top(), 60);
});

onBoth('a tick enters on the day of the meal; one to come was eaten early', { clock: '2027-02-02T12:00:00+01:00' }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  await tick(page, box(dayOf(page, 'Montag, 1. Februar'), 'Testtopf'));
  await page.getByText('Für Montag eingetragen', { exact: true }).waitFor();
  await count(app, 1);
  await tick(page, box(dayOf(page, 'Dienstag, 2. Februar · heute'), 'Testtopf'));
  await page.getByText('Eingetragen', { exact: true }).waitFor();
  await count(app, 2);
  await tick(page, box(dayOf(page, 'Mittwoch, 3. Februar'), 'Testbrei'));
  await page.getByText('Für heute eingetragen', { exact: true }).waitFor();
  await count(app, 3);
  const found = (await meals(app)).map((meal) => `${meal.planned.day} ${meal.at.slice(0, 16)}`).sort();
  assert.equal(found[0], '2027-02-01 2027-02-01T12:30');
  assert.match(found[1], /^2027-02-02 2027-02-02T12:0/);
  assert.match(found[2], /^2027-02-03 2027-02-02T12:0/);
  assert.ok(await box(dayOf(page, 'Mittwoch, 3. Februar'), 'Testbrei').isChecked());
});

onBoth('taking the tick away removes the meal; „Rückgängig“ brings back the same record', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  const today = () => dayOf(page, 'Montag, 1. Februar · heute');
  await tick(page, box(today(), 'Testtopf'));
  await count(app, 1);
  // Changed by hand meanwhile.
  const [meal] = await meals(app);
  const changed = { ...meal, name: 'Geändert', byHand: true, portion: 1.5 };
  await app.db('putRecord', 'meals', changed);
  await app.reload();
  await app.tabButton('Essen').click();
  await app.settle();
  await tick(page, box(today(), 'Testtopf'));
  await page.getByText('Ausgetragen', { exact: true }).waitFor();
  await count(app, 0);
  assert.ok(!await box(today(), 'Testtopf').isChecked());
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await count(app, 1);
  assert.deepEqual(await meals(app), [changed]);
  // The second of a double tap does nothing.
  await page.waitForTimeout(600);
  await box(today(), 'Testbrei').evaluate((input) => { input.click(); input.click(); });
  await count(app, 2);
  assert.ok(await box(today(), 'Testbrei').isChecked());
});

onBoth('a finished day folds and stays at its place, unfolds by hand, and opens with a tick taken away', { clock: '2027-02-02T12:00:00+01:00' }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  const monday = dayOf(page, 'Montag, 1. Februar');
  for (const [name, i] of [['Testbrei', 0], ['Testtopf', 0], ['Testbrei', 1]]) await tick(page, box(monday, name, i));
  const line = fold(monday);
  await line.waitFor();
  assert.equal(await line.getAttribute('aria-expanded'), 'false');
  assert.match(await line.innerText(), /Montag, 1\.\sFebruar[\s\S]*✓ alles gegessen · [\d.]+ kcal/);
  assert.equal(await monday.getByRole('checkbox').count(), 0);
  // Notes of a past day fold away.
  assert.equal(await monday.getByText('Abends Kartoffeln für morgen kochen').count(), 0);
  const order = await page.locator('.week-day').evaluateAll((days) => days.map((day) => day.getAttribute('aria-label')));
  assert.deepEqual(order.slice(1, 3), ['Montag, 1.\u00a0Februar', 'Dienstag, 2.\u00a0Februar · heute']);

  await app.reload();
  await app.tabButton('Essen').click();
  await app.settle();
  await tick(page, fold(monday));
  assert.equal(await fold(monday).getAttribute('aria-expanded'), 'true');
  assert.equal(await monday.getByRole('checkbox').count(), 3);
  await tick(page, fold(monday));
  assert.equal(await monday.getByRole('checkbox').count(), 0);
  await tick(page, fold(monday));
  await tick(page, box(monday, 'Testtopf'));
  await monday.getByRole('heading', { name: 'Montag, 1. Februar' }).waitFor();
  assert.equal(await fold(monday).count(), 0);
  // Finished again, it folds again.
  await tick(page, box(monday, 'Testtopf'));
  await fold(monday).waitFor();
  assert.equal(await fold(monday).getAttribute('aria-expanded'), 'false');
});

onBoth('today with a meal left out is „erledigt“ and keeps its notes in sight', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  const today = dayOf(page, 'Montag, 1. Februar · heute');
  await tick(page, box(today, 'Testbrei', 0));
  await tick(page, box(today, 'Testbrei', 1));
  await page.waitForTimeout(600);
  await today.getByRole('button', { name: /Mittag/ }).click();
  await app.settle();
  await app.button('Heute nicht').click();
  await app.settle();
  await page.goBack();
  await fold(today).waitFor();
  assert.match(await fold(today).innerText(), /✓ erledigt/);
  await today.getByText('Abends Kartoffeln für morgen kochen').waitFor();
});

const clickAll = (locators) => Promise.all(locators.map((one) => one.elementHandle()))
  .then((handles) => handles[0].evaluate((first, rest) => [first, ...rest].forEach((input) => input.click()), handles.slice(1)));

onBoth('two meals ticked at once are both entered; a double tap on a box enters once', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  const today = dayOf(page, 'Montag, 1. Februar · heute');
  await clickAll([box(today, 'Testbrei', 0), box(today, 'Testtopf')]);
  await count(app, 2);
  assert.ok(await box(today, 'Testbrei', 0).isChecked());
  assert.ok(await box(today, 'Testtopf').isChecked());
  await page.waitForTimeout(600);
  // The same box twice: once, and it stays ticked.
  await box(today, 'Testtopf').click();
  await count(app, 1);
  await page.waitForTimeout(600);
  const spot = await box(today, 'Testtopf').boundingBox();
  const at = [spot.x + spot.width / 2, spot.y + spot.height / 2];
  await page.mouse.click(...at);
  await page.mouse.click(...at);
  await count(app, 2);
  await page.waitForTimeout(700);
  assert.equal((await meals(app)).length, 2);
  assert.ok(await box(today, 'Testtopf').isChecked());
});

onBoth('a double tap on the last open box of a day neither unfolds nor unticks', { clock: MONDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  const today = dayOf(page, 'Montag, 1. Februar · heute');
  await tick(page, box(today, 'Testbrei', 0));
  await tick(page, box(today, 'Testtopf'));
  await page.waitForTimeout(600);
  const last = box(today, 'Testbrei', 1);
  await last.scrollIntoViewIfNeeded();
  const spot = await last.boundingBox();
  const at = [spot.x + spot.width / 2, spot.y + spot.height / 2];
  await page.mouse.click(...at);
  await page.mouse.click(...at);
  await count(app, 3);
  await fold(today).waitFor();
  await page.waitForTimeout(700);
  assert.equal((await meals(app)).length, 3);
  assert.equal(await fold(today).getAttribute('aria-expanded'), 'false');
});

onBoth('a week chosen by hand, and the one just loaded, hold only until midnight', { clock: '2027-02-05T23:58:00+01:00' }, async (app) => {
  const { page } = app;
  await both(app);
  const title = (name) => page.getByRole('heading', { name }).waitFor();
  // Just loaded: the new week in both parts.
  await title('Woche 2');
  await openPart(app, 'Einkauf');
  await title('Woche 2');
  await page.clock.fastForward('05:00');
  // Saturday: „Woche“ is of the running one again, „Einkauf“ of the one shopped for.
  await openPart(app, 'Woche');
  await title('Woche 1');
  await openPart(app, 'Einkauf');
  await title('Woche 2');
  await openPart(app, 'Woche');
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Spätere Woche' }).click();
  await title('Woche 2');
  await openPart(app, 'Einkauf');
  await openPart(app, 'Woche');
  await title('Woche 2');
  await page.clock.fastForward('24:00:00');
  await openPart(app, 'Einkauf');
  await openPart(app, 'Woche');
  await title('Woche 1');
});
