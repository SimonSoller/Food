// The stored pictures as a whole: tidying at the start, and how many there are and deleting them in „Mehr“. There may
// be thousands: one record is read at a time, and what a meal's record holds is noted, so that it is read only once.
import * as db from '../db.js';
import { picturesText, removable, tidied } from '../upkeep.js';
import { dialog, h, openSheet, toast } from './dom.js';
import { chevron, row } from './parts.js';
import { forgetPictures } from './photos.js';

/** @typedef {import('../types.js').App} App */

const SIZES = 'photoSizes'; // id -> [pictures, their length], of records of meals that hold no recording
const MONTHS = 3;

// Looks at what is stored. `tidy`: applies the rules of upkeep.js on the way. Returns id -> [pictures, length] of the
// records of meals.
async function survey(app, { tidy = false } = {}) {
  const ids = await db.getKeys('photos');
  const known = (await db.getValue(SIZES)) ?? {};
  const owned = new Set(app.state.meals.map((meal) => meal.photo));
  const sizes = {};
  const noted = {};
  for (const id of ids) {
    const mine = owned.has(id);
    if (mine && known[id]) {
      sizes[id] = known[id];
      noted[id] = known[id];
      continue;
    }
    if (!mine && !tidy) continue;
    // What it belongs to is asked at the moment of the change: a meal may just have been entered.
    const record = await (tidy ? db.updateRecord('photos', id, (stored) => stored && tidied(stored, {
      meal: app.state.meals.find((meal) => meal.photo === id), waiting: app.state.jobs.fridge?.photo === id,
    }, Date.now())) : db.getRecord('photos', id));
    if (!record || !mine) continue;
    sizes[id] = [record.images.length, record.images.reduce((sum, image) => sum + image.length, 0)];
    if (!record.audio) noted[id] = sizes[id];
  }
  // Only a note: without it the records are read again.
  if (JSON.stringify(noted) !== JSON.stringify(known)) await db.putValue(SIZES, noted).catch(() => {});
  return sizes;
}

/** Once, after loading. */
export async function tidyPictures(app) {
  try {
    await survey(app, { tidy: true });
  } catch (error) {
    console.warn('Removing old pictures failed', error);
  }
}

const total = (sizes, ids = Object.keys(sizes)) => ids.reduce(([count, chars], id) => (
  [count + (sizes[id]?.[0] ?? 0), chars + (sizes[id]?.[1] ?? 0)]), [0, 0]);

let measured = null; // { meals, sizes: null while counting }, as long as the meals are the same
let sheet = null;

function measure(app) {
  if (measured?.meals === app.state.meals) return measured.sizes;
  const asked = { meals: app.state.meals, sizes: measured?.sizes ?? null };
  measured = asked;
  survey(app).then((sizes) => {
    if (measured !== asked) return;
    asked.sizes = sizes;
    app.render();
    sheet?.redraw();
  }, (error) => console.warn('Counting the pictures failed', error));
  return asked.sizes;
}

const monthsAgo = (now) => new Date(now).setMonth(new Date(now).getMonth() - MONTHS);

function deletable(app, before) {
  const { meals, jobs, background, ai } = app.state;
  return removable(meals, { jobs, checking: background.check?.snapshot, ai: ai.on, now: Date.now(), before });
}

async function remove(app, title, before) {
  const sizes = measured?.sizes ?? {};
  const [count] = total(sizes, deletable(app, before));
  const yes = await dialog({
    title,
    text: `${count === 1 ? '1 Foto wird' : `${count} Fotos werden`} gelöscht. Die Mahlzeiten und ihre Werte bleiben. `
      + 'Das lässt sich nicht rückgängig machen.',
    ok: 'Löschen',
    danger: true,
  });
  if (!yes) return;
  await app.catchUp();
  // As things are now.
  const ids = deletable(app, before);
  if (!await app.write(db.deleteRecords('photos', ids))) return;
  forgetPictures(ids);
  measured = null;
  toast('Fotos gelöscht');
  app.render();
  measure(app);
}

function photosSheet(app) {
  sheet = openSheet('Fotos', (open) => {
    const sizes = measured?.sizes ?? {};
    const action = (label, before, title) => row(label, () => {
      open.close();
      remove(app, title, before);
    }, { danger: true, key: label, disabled: !total(sizes, deletable(app, before))[0] });
    return [
      h('p', { class: 'muted', 'data-key': 'size' }, `${picturesText(...total(sizes))}. `
        + 'Fotos, die noch geschätzt oder geprüft werden, bleiben.'),
      h('div', { class: 'rows', 'data-key': 'rows' },
        action(`Fotos älter als ${MONTHS} Monate löschen`, monthsAgo(Date.now()), 'Alte Fotos löschen?'),
        action('Alle Fotos löschen', Infinity, 'Alle Fotos löschen?')),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: open.close }, 'Schließen')),
    ];
  }, { closed: () => { sheet = null; } });
}

/** The row in „Mehr“; the pictures are counted once it is shown. @param {App} app */
export function photosRow(app) {
  const sizes = measure(app);
  return h('button', { type: 'button', class: 'nav-row', 'data-key': 'photos', onclick: () => photosSheet(app) },
    h('span', { class: 'row-label' }, h('span', null, 'Fotos'),
      h('small', { class: 'muted' }, sizes ? picturesText(...total(sizes)) : 'Wird gezählt …')),
    chevron());
}
