// Loading the invented week of tests/week-sample.js, for the browser tests of the week plan.
import { sampleWeek } from '../week-sample.js';

export const MONDAY = '2027-02-01T12:00:00+01:00';
export const SUNDAY = '2027-01-31T17:00:00+01:00';

export const part = (page, name) => page.getByRole('radiogroup', { name: 'Essen' }).getByRole('radio', { name });

export async function openPart(app, name) {
  await app.tabButton('Essen').click();
  await app.heading('Essen').waitFor();
  await app.settle();
  await part(app.page, name).check();
}

export async function choose(page, content) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Woche laden' }).click();
  await (await chooser).setFiles({
    name: 'woche.json', mimeType: 'application/json',
    buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
  });
}

/** Loads the week as Anna (or `person`) and shows „Heute“. */
export async function load(app, { person = 'Anna', week = sampleWeek() } = {}) {
  const { page } = app;
  await openPart(app, 'Woche');
  await choose(page, week);
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('radio', { name: person }).check();
  await sheet.getByRole('button', { name: 'Laden', exact: true }).click();
  await page.getByText('Woche geladen', { exact: true }).waitFor();
}
