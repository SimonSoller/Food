// Pictures: made small and drawn anew before they are sent, so that nothing about place or camera goes along.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth } from './helpers.js';

const MARK = 'INVENTED-PLACE';

/** A 1600 × 1200 JPEG made in the page, with an EXIF block that says „turn me by 90°“ and carries MARK. */
async function photo(page) {
  const base64 = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 });
    const context = canvas.getContext('2d');
    context.fillStyle = 'darkorange';
    context.fillRect(0, 0, 800, 1200);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  const jpeg = Buffer.from(base64, 'base64');
  const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from('Exif\0\0'), tiff, Buffer.from(MARK)]);
  const header = Buffer.from([0xff, 0xe1, 0, body.length + 2]);
  return { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([jpeg.subarray(0, 2), header, body, jpeg.subarray(2)]) };
}

async function takePhoto(app) {
  const chooser = app.page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles(await photo(app.page));
}

async function enterPhoto(app) {
  await takePhoto(app);
  await app.button('Eintragen').click();
}

onBoth('a photo is sent small, upright and without metadata, with the typed hint', { ai: true }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Nudelteller', [['Nudeln, gekocht', 250, 150, 5]])];
  await page.getByRole('textbox', { name: 'Was hast du gegessen?' }).fill('mit etwas Öl');
  await enterPhoto(app);
  await app.meal('Nudelteller').getByText(/kcal/).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Was hast du gegessen?' }).inputValue(), '');

  const parts = google.requests[0].body.contents[0].parts;
  assert.match(parts[0].text, /mit etwas Öl/);
  assert.equal(parts[1].inlineData.mimeType, 'image/jpeg');
  const sent = Buffer.from(parts[1].inlineData.data, 'base64');
  assert.deepEqual([...sent.subarray(0, 2)], [0xff, 0xd8]);
  assert.ok(!sent.includes('Exif') && !sent.includes(MARK));
  const size = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/jpeg;base64,${data}`;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  }, parts[1].inlineData.data);
  assert.deepEqual(size, [768, 1024]);

  await app.meal('Nudelteller').click();
  await page.getByRole('img', { name: 'Foto der Mahlzeit' }).waitFor();
  await app.settle();
  await app.button('Löschen').click();
  await app.heading('Heute').waitFor();
  assert.deepEqual(await app.db('getAll', 'photos'), []);
  await app.button('Rückgängig').click();
  await app.meal('Nudelteller').waitFor();
  assert.equal((await app.db('getAll', 'photos')).length, 1);
});

onBoth('without the AI a photo is kept and filled in by hand; old pictures stay at the start', async (app) => {
  const { page } = app;
  await enterPhoto(app);
  await page.getByText('Werte fehlen.', { exact: true }).waitFor();
  await page.getByRole('img', { name: 'Foto der Mahlzeit' }).waitFor();
  const [stored] = await app.db('getAll', 'photos');
  await app.db('putRecord', 'photos', { ...stored, at: Date.now() - 8 * 86_400_000 });
  await app.reload();
  await app.meal('Foto').getByText('Werte fehlen').waitFor();
  assert.equal((await app.db('getAll', 'photos')).length, 1);
  assert.equal(app.google.requests.length, 0);
});
