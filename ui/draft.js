// What is collected in the composer and not entered yet, by day (null: today): what is typed, pictures and one
// recording. Pictures and the recording are stored in `photos` under ids of their own, with the text, so that they
// survive a reload and iOS closing the app; text alone is only kept in memory. Every change reads and writes in one
// step, so that a second tab neither enters something twice nor brings back what was entered.
import { getPrefixed, moveRecord, updateRecord } from '../db.js';
import { DRAFT, tidied } from '../upkeep.js';
import { toast } from './dom.js';
import { MAX_PICTURES } from './photos.js';

/** @typedef {import('../types.js').App} App */

const texts = new Map(); // day -> what is typed
const stored = new Map(); // day -> { id, at, images, audio?, text } as far as known here
let cleared = 0;

const idOf = (day) => `${DRAFT}${day ?? 'today'}`;
const dayOf = (id) => (id === idOf(null) ? null : id.slice(DRAFT.length));
const remember = (day, record) => (record ? stored.set(day, record) : stored.delete(day));

export const textOf = (day) => texts.get(day) ?? '';
export const setText = (day, text) => (text ? texts.set(day, text) : texts.delete(day));
export const picturesFor = (day) => stored.get(day)?.images ?? [];
export const audioFor = (day) => stored.get(day)?.audio ?? null;

/** For a reload of the app: what is typed by day, and back again. */
export const keptDrafts = () => [...texts];
export function restoreDrafts(list) {
  for (const [day, text] of list) texts.set(day, text);
}

// `change` gets and returns { images, audio }. Without either there is nothing to keep.
function edit(app, day, change) {
  const make = (record) => {
    const { images, audio } = change({ images: record?.images ?? [], audio: record?.audio ?? null });
    return images.length || audio
      ? { id: idOf(day), at: Date.now(), images, ...(audio && { audio }), text: textOf(day) } : null;
  };
  // Shown at once; what is stored, with what another tab has added, follows.
  const before = stored.get(day);
  remember(day, make(stored.get(day)));
  app.render();
  app.write(updateRecord('photos', idOf(day), make).then((record) => {
    remember(day, record);
    app.render();
  })).then((written) => {
    if (written) return;
    // Nothing is shown as collected that is not: entering would go without it.
    remember(day, before);
    app.render();
    toast('Das ließ sich nicht speichern. Ist der Speicher voll?');
  });
}

export const addPictures = (app, day, added) => edit(app, day, ({ images, audio }) => (
  { images: [...images, ...added].slice(0, MAX_PICTURES), audio }));

export const removePicture = (app, day, image) => edit(app, day, ({ images, audio }) => {
  const at = images.indexOf(image);
  return { images: images.filter((_, i) => i !== at), audio };
});

export const addRecording = (app, day, audio) => edit(app, day, ({ images }) => ({ images, audio }));
export const removeRecording = (app, day) => edit(app, day, ({ images }) => ({ images, audio: null }));

/**
 * Makes pictures and recording of a day those of a meal, stored under `photo`. Resolves with { images, audio? }, with
 * null if another tab has taken them already, or with false if that failed.
 */
export async function takeDraft(app, day, photo) {
  stored.delete(day);
  let taken = null;
  const written = await app.write(moveRecord('photos', idOf(day), ({ images, audio }) => (
    { id: photo, at: Date.now(), images, ...(audio && { audio }) })).then((record) => {
    taken = record;
    stored.delete(day);
  }));
  if (written) return taken;
  await loadDrafts().catch(() => {});
  return false;
}

/** Stores what was typed since, where there is something to keep it with. */
export function keepTexts(app) {
  for (const [day, record] of stored) {
    const text = textOf(day);
    if (text === record.text) continue;
    stored.set(day, { ...record, text });
    app.write(updateRecord('photos', idOf(day), (now) => now && { ...now, at: Date.now(), text }));
  }
}

const picture = () => JSON.stringify([[...texts], [...stored].map(([day, { images, audio }]) => (
  [day, images.map((image) => image.length), audio?.length]))]);

/**
 * Takes over what is stored: at the start, and after another tab has written. What was typed here since stays.
 * Resolves with whether anything changed.
 */
export async function loadDrafts() {
  const records = (await getPrefixed('photos', DRAFT)).filter((record) => tidied(record, {}, Date.now()));
  const found = new Map(records.map((record) => [dayOf(record.id), record]));
  const before = picture();
  for (const [day, record] of stored) {
    if (found.has(day)) continue;
    // Entered or deleted elsewhere, with its text.
    if (textOf(day) === record.text) texts.delete(day);
    stored.delete(day);
  }
  for (const [day, record] of found) {
    if (textOf(day) === (stored.get(day)?.text ?? '')) setText(day, record.text);
    stored.set(day, record);
  }
  return picture() !== before;
}

/** Changes whenever everything is deleted or replaced: what is still under way then is dropped. */
export const era = () => cleared;
export const interruptDrafts = () => { cleared += 1; };
export function forgetDrafts() {
  texts.clear();
  stored.clear();
}
