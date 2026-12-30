// New ideas and the start of the profile, with the faked Google: what may not be eaten never shows, and what
// becomes of a request without AI, quota or network, after an overload or when it comes late.
import assert from 'node:assert/strict';
import { cutOff, onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const dish = (name, parts) => ({
  name, why: 'Passt gut dazu.', minutes: 15, reheats: true, steps: ['Alles anbraten.'],
  items: parts.map((part) => ({ name: part, grams: 150, kcal100: 120, protein100: 8, carbs100: 10, fat100: 4 })),
});
const ANSWER = {
  dishes: [dish('Zauberpfanne', ['Zaubergemüse']), dish('Nusspfanne', ['Zaubergemüse', 'Walnüsse'])],
};

const cards = (app) => app.page.locator('.suggestion');
const card = (app, name) => app.page.getByRole('article', { name });
const stored = (app) => app.db('getAll', 'dishes');
const fetchButton = (app) => app.button('Neue Ideen holen');

// Nothing of the starter dishes fits this, so the stock of dishes cannot fill three.
async function openShort(app) {
  await app.db('putValue', 'intro', 'done');
  await app.db('putValue', 'fridge', { day: '2027-01-05', items: [{ name: 'Zaubergemüse' }] });
  await app.reload();
  await app.tab('Vorschläge');
}

onBoth('the first visit asks two things, can be left, and can be repeated', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.tab('Vorschläge');
  await app.unfold('Was verträgst du nicht\\?');
  await page.getByText('Bei einer echten Allergie schau selbst auf die Packung.').waitFor();
  await app.button('Fisch').click();
  await page.getByRole('textbox', { name: 'Was verträgst du nicht? ergänzen' }).fill('Rosinen');
  await app.button('Dazu').click();
  await app.button('Weiter').click();
  await app.reload();
  await app.tab('Vorschläge');
  assert.equal(await app.button('Nudeln mit Thunfisch und Tomatensoße').count(), 0);
  await app.button('Chili con Carne').click();
  await app.button('Fertig').click();
  await cards(app).first().waitFor();
  const profile = await app.db('getValue', 'profile');
  assert.deepEqual(profile.intolerances, ['Fisch', 'Rosinen']);
  assert.equal(profile.dishes['starter-chili'].rating, 1);
  await app.reload();
  await app.tab('Vorschläge');
  assert.equal(await cards(app).count(), 3);

  await app.tab('Einstellungen');
  await app.button('Essensprofil').click();
  await app.settle();
  await app.unfold('Unverträglichkeiten');
  await app.button('Rosinen entfernen').click();
  await app.button('Einrichtung wiederholen').click();
  await app.settle();
  await app.button('Überspringen').click();
  await cards(app).first().waitFor();
  assert.deepEqual((await app.db('getValue', 'profile')).intolerances, ['Fisch']);
});

onBoth('an AI answer that holds something not eaten never shows it, nor stores it', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    google.answers = [ANSWER];
    // Striking invented body data, from which a goal of 4500 kcal and 105 g is calculated.
    const body = { sex: 'm', born: 1953, height: 187, weight: 113.7, work: 'heavy', sport: 'two' };
    await app.db('putValue', 'profile', { intolerances: ['Nüsse'], dislikes: ['Pilze'], body,
      weights: [{ day: '2026-12-02', kg: 119.3 }] });
    await openShort(app);
    await fetchButton(app).click();
    await card(app, 'Zauberpfanne').waitFor();
    assert.equal(await page.getByText('Nusspfanne').count(), 0);
    assert.deepEqual((await stored(app)).map((d) => [d.name, d.origin]), [['Zauberpfanne', 'idea']]);
    const sent = JSON.stringify(google.requests[0].body);
    assert.match(sent, /Nicht verwenden: Pilze; Nüsse/);
    assert.match(sent, /Da sind: Zaubergemüse/);
    // Only the size of a meal goes: nothing about the person, nor the goal of the day.
    assert.match(sent, /etwa 2100 kcal/);
    assert.doesNotMatch(sent, /1953|187|113[.,]7|119[.,]3|2026-12-02|4\.?500|105 g|Gewicht|Geschlecht|Geburt|Jahre|heavy/);
    assert.equal(google.requests.length, 1);
  });

onBoth('an intolerance takes effect at once, also on an open and liked dish and on a late answer', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    const gate = google.gate();
    google.answers = [{ after: gate.after, value: ANSWER }];
    await openShort(app);
    await fetchButton(app).click();
    await page.getByText('Neue Ideen werden geholt …').waitFor();
    await app.tab('Einstellungen');
    await app.button('Essensprofil').click();
    await app.settle();
    await app.unfold('Unverträglichkeiten');
    await app.button('Nüsse').click();
    gate.open();
    await app.tab('Vorschläge');
    await card(app, 'Zauberpfanne').waitFor();
    assert.deepEqual((await stored(app)).map((d) => d.name), ['Zauberpfanne']);

    await app.button('Zauberpfanne: mag ich').click();
    await card(app, 'Zauberpfanne').locator('.suggestion-open').click();
    await app.settle();
    // The settings come back as they were left: on the profile.
    await app.tabButton('Einstellungen').click();
    await app.unfold('Unverträglichkeiten');
    await page.getByRole('textbox', { name: 'Unverträglichkeiten ergänzen' }).fill('Zaubergemüse');
    await page.getByRole('region', { name: 'Unverträglichkeiten' }).getByRole('button', { name: 'Dazu' }).click();
    await app.tabButton('Vorschläge').click();
    await app.heading('Vorschläge').waitFor();
    assert.equal(await card(app, 'Zauberpfanne').count(), 0);
  });

onBoth('without AI one line says so and there is no button', { clock: NOON }, async (app) => {
  const { page } = app;
  await openShort(app);
  await page.getByText('Fotos und neue Ideen gibt es mit KI (Einstellungen).').waitFor();
  assert.equal(await fetchButton(app).count(), 0);
  assert.equal(await app.button('Foto').count(), 0);
  assert.equal(app.google.requests.length, 0);
});

onBoth('after an overload again a minute later, also after a reload', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [503, ANSWER];
  await openShort(app);
  await fetchButton(app).click();
  await page.getByText('Google hat nicht geantwortet. Gleich geht es von selbst weiter.').waitFor();
  await app.reload();
  await app.tab('Vorschläge');
  assert.equal(google.requests.length, 1);
  await page.clock.fastForward('01:01');
  await card(app, 'Zauberpfanne').waitFor();
  assert.deepEqual([google.requests.length, (await app.db('getValue', 'counter')).flashLite], [2, 2]);
});

onBoth('without a network it waits; after a 429 it says when it goes on', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [429];
  await openShort(app);
  await app.context.setOffline(true);
  await fetchButton(app).click();
  await page.getByText('Neue Ideen warten auf Netz.').waitFor();
  assert.equal(google.requests.length, 0);
  await app.context.setOffline(false);
  await page.getByText('Heute sind keine Anfragen mehr frei. Ab 9 Uhr geht es weiter.').waitFor();
  assert.equal(google.requests.length, 1);
});

onBoth('an answer that comes after „Liste leeren“ or „Alles löschen“ brings nothing back', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    const gate = google.gate();
    google.answers = [{ after: gate.after, value: { found: ['Zauberwurzel'] } }];
    await openShort(app);
    const chooser = page.waitForEvent('filechooser');
    await app.button('Foto').click();
    await (await chooser).setFiles({
      name: 'k.svg', mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>'),
    });
    await page.getByText('Wird gelesen …').waitFor();
    await app.button('Liste leeren').click();
    gate.open();
    await app.settle();
    assert.equal(await page.locator('.tag').count(), 0);
    assert.deepEqual(await app.db('getAll', 'photos'), []);

    const late = google.gate();
    google.answers = [{ after: late.after, value: ANSWER }];
    await app.button('Rückgängig').click();
    await fetchButton(app).click();
    await app.tab('Einstellungen');
    await app.button('Alles löschen').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
    await page.getByText('Alles gelöscht').waitFor();
    late.open();
    await app.settle();
    assert.deepEqual(await stored(app), []);
    assert.equal(await app.db('getValue', 'fridge'), null);
  });

onBoth('the profile and pantry go into the backup and come back, the list of the day does not', { clock: NOON },
  async (app) => {
    const { page } = app;
    await openShort(app);
    await app.tab('Einstellungen');
    await app.button('Vorräte').click();
    await app.settle();
    await app.button('Reis').click();
    await app.tabButton('Einstellungen').click();
    await app.button('Essensprofil').click();
    await app.settle();
    await app.unfold('Mag ich nicht');
    await page.getByRole('textbox', { name: 'Mag ich nicht ergänzen' }).fill('Pilze und Oliven');
    await page.getByRole('region', { name: 'Mag ich nicht' }).getByRole('button', { name: 'Dazu' }).click();
    await app.tabButton('Einstellungen').click();
    await page.getByRole('radio', { name: 'Zunehmen' }).click();

    const download = page.waitForEvent('download');
    await app.button('Sicherung erstellen').click();
    const file = await (await download).createReadStream().then((stream) => stream.toArray()).then(Buffer.concat);
    assert.ok(!file.includes('Zaubergemüse'));
    await app.button('Alles löschen').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
    await page.getByText('Alles gelöscht').waitFor();
    const chooser = page.waitForEvent('filechooser');
    await app.button('Sicherung wiederherstellen').click();
    await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: file });
    await page.getByRole('dialog').getByRole('button', { name: 'Überschreiben' }).click();
    await page.getByText('Sicherung wiederhergestellt').waitFor();
    const profile = await app.db('getValue', 'profile');
    assert.deepEqual([profile.pantry, profile.dislikes, profile.goal.direction], [['Reis'], ['Pilze', 'Oliven'], 'gain']);
  });

onBoth('nothing of the new screens is cut at 320 px', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const fine = async (where) => assert.deepEqual(await cutOff(page), [], where);
  await app.tab('Vorschläge');
  await fine('intolerances');
  await app.button('Weiter').click();
  await fine('likes');
  await app.button('Fertig').click();
  await page.getByRole('textbox', { name: 'Was ist da?' }).fill('Vollkorn-Dinkelbrötchen mit Hüttenkäse und Tomaten, Eier');
  await app.button('Dazu').click();
  await app.button('Eier muss weg').click();
  for (const look of ['dark', 'light']) {
    await page.evaluate((value) => window.appearance.set('look', value), look);
    await fine(`${look} list`);
  }
  await page.getByRole('textbox', { name: 'Was ist da?' }).fill('');
  await app.button('Liste leeren').click();
  await cards(app).first().locator('.suggestion-open').click();
  await app.settle();
  await fine('suggestion');
  await app.button('Koche ich').click();
  await app.settle();
  await fine('cooking');
  await app.tab('Einstellungen');
  await fine('settings');
  await app.button('Essensprofil').click();
  await app.settle();
  await fine('profile');
});
