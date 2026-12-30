// The „Essen“ tab: what is there, for which meal, and three dishes.
import { notEaten } from '../diet.js';
import { getRecord, putRecord } from '../db.js';
import { newId } from '../days.js';
import { setUse } from '../dishes.js';
import { addItems, fridgeDay, fridgeItems, removeItem, splitTerms, toggleMustGo } from '../fridge.js';
import { preparedPart, suggestionPart } from '../nav.js';
import { sums } from '../nutrition.js';
import { slotOf, SLOTS } from '../portions.js';
import { excluded, reasonFor, suggestions } from '../suggest.js';
import { h, svg, toast } from './dom.js';
import { askFridge, askIdeas, canAsk, dropJob, resetTime, retryJob, jobStatus } from './estimate.js';
import { context, fitted, SLOT_NAMES } from './fit.js';
import { whole } from './number.js';
import { chevron, group, growing, row, segmented, switchRow } from './parts.js';
import { MAX_PICTURES, pickPictures, shrink } from './photos.js';
import { leftText } from './stock.js';
import { micButton, record, voiceRow } from './voice.js';
import { joinWav } from '../wav.js';

/** @typedef {import('../types.js').App} App */

const SHOWN = 3;
const MAX_INPUT = 500;

// Kept over renders: what was chosen, what is typed, and what is on screen.
let chosen = null; // the slot, or null: by the time of day
let prep = false;
let draft = '';
let preparing = false; // pictures of the fridge are being made small
// The cards stay where they are while the tab is open, as a finger may be on its way: only another slot, fridge,
// profile or page changes them, ideas that were asked for, and a card that may not be shown any more. `stock`: all
// dishes there were; `asked`: whether new ideas were being fetched by the button.
const fresh = () => ({ key: '', ids: [], seen: new Set(), stock: '', asked: false });
let shown = fresh();

/** For a reload of the app: what is typed into „Was ist da?“, and back again. */
export const keptDraft = () => draft;
export function restoreDraft(text) {
  draft = text;
}

/** The dishes on the cards. */
export const shownIds = () => shown.ids;

/** Called while another tab is shown: the next visit sorts anew and goes by the time again. */
export function leaveIdeas() {
  chosen = null;
  shown = fresh();
}

const items = (app) => fridgeItems(app.state.fridge, new Date());

function setItems(app, list) {
  app.put('fridge', fridgeDay(list, new Date()));
  app.render();
}

function typed(app, field) {
  const names = splitTerms(field.value);
  draft = '';
  field.value = '';
  field.parentNode.setAttribute('data-text', ' ');
  if (names.length) setItems(app, addItems(items(app), names));
  else field.focus();
}

// Pictures and a recording that still wait to be read go along with the new ones, in one record.
async function read(app, added, spoken = null) {
  const waiting = app.state.jobs.fridge;
  const earlier = waiting ? await getRecord('photos', waiting.photo).catch(() => null) : null;
  // Read meanwhile: nothing of it is left to send.
  const job = app.state.jobs.fridge;
  const still = job && job.photo === waiting?.photo ? earlier : null;
  const images = [...(still?.images ?? []), ...added];
  const audio = joinWav(still?.audio, spoken);
  if (images.length > MAX_PICTURES) toast(`Es passen nur ${MAX_PICTURES} Bilder zusammen. Die letzten fehlen.`);
  dropJob(app, 'fridge');
  const photo = newId('f');
  // Kept until the answer is there, so that it survives closing the app.
  await app.write(putRecord('photos', {
    id: photo, at: Date.now(), images: images.slice(0, MAX_PICTURES), ...(audio && { audio }),
  }));
  preparing = false;
  askFridge(photo, job?.removed);
}

function spoken(app, audio) {
  if (!canAsk(app.state)) return;
  const field = document.querySelector('textarea[data-voice="ideas:"]');
  if (field?.value.trim()) typed(app, field);
  read(app, [], audio);
}

async function pictures(app, files, field) {
  // Said at once: making large pictures small takes a while.
  preparing = true;
  app.render();
  const shrunk = await Promise.all(files.slice(0, MAX_PICTURES).map((file) => shrink(file).catch(() => null)));
  const images = shrunk.filter(Boolean);
  if (!images.length) {
    preparing = false;
    app.render();
    toast('Das Bild konnte nicht gelesen werden.');
    return;
  }
  if (field.isConnected && field.value.trim()) typed(app, field);
  if (!canAsk(app.state)) {
    preparing = false;
    app.render();
    return;
  }
  if (files.length > MAX_PICTURES) toast(`Es passen nur ${MAX_PICTURES} Bilder zusammen. Die letzten fehlen.`);
  try {
    await read(app, images);
  } finally {
    preparing = false;
  }
}

const icon = (path, kind = '') => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: `icon ${kind}` },
  svg('path', { d: path }));
const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z';
const CLOCK = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2';
const THUMB = 'M3.5 10.5H7v9.5H3.5zM7 11l4-7.5c1.6 0 2.6 1.200 2.3 2.800L12.700 9.5H18.500c1.300 0 2.200 1.100 2 2.400l-1.200 6.300c-.2 1.100-1.100 1.800-2.200 1.800H7';

// What became of reading the pictures and the recording. While all is well it is a line as high as a row of the
// list, below the list: what comes of it takes its place.
function reading(app) {
  const phase = preparing ? 'estimating' : jobStatus(app, 'fridge');
  if (!phase) return null;
  if (phase === 'estimating') {
    return h('p', { class: 'muted reading', role: 'status', 'data-key': 'reading' }, 'Wird gelesen …');
  }
  const texts = {
    retry: 'Google hat nicht geantwortet. Gleich geht es von selbst weiter.',
    offline: 'Wartet auf Netz.',
    quota: `Heute sind keine Anfragen mehr frei. Ab ${resetTime()} wird gelesen, was du geschickt hast.`,
    blocked: app.state.aiError?.message,
    failed: 'Das Lesen hat nicht geklappt.',
  };
  return h('div', { class: 'card notice', 'data-key': 'reading' },
    h('p', { role: 'status' }, texts[phase]),
    h('div', { class: 'notice-actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: () => { dropJob(app, 'fridge'); app.render(); } }, 'Verwerfen'),
      (phase === 'failed' || phase === 'blocked')
        && h('button', { type: 'button', class: 'btn', onclick: () => retryJob('fridge') }, 'Nochmal versuchen')));
}

function fridge(app) {
  const list = items(app);
  const busy = preparing || jobStatus(app, 'fridge') === 'estimating';
  const field = (e) => e.currentTarget.closest('.composer').querySelector('textarea');
  const mic = canAsk(app.state) && micButton(() => record('ideas:', (audio) => spoken(app, audio)), busy);
  return h('section', { class: 'composer', 'data-key': 'fridge', 'aria-label': 'Was ist da?' },
    h('div', { class: 'card', 'data-key': 'field' },
      growing({
        value: draft, 'aria-label': 'Was ist da?', placeholder: 'Was ist da? z. B. Eier, Feta', maxlength: String(MAX_INPUT),
        enterkeyhint: 'done', 'data-voice': 'ideas:',
        oninput: (e) => { draft = e.target.value; },
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
          e.preventDefault();
          typed(app, e.currentTarget);
        },
      }),
      voiceRow('ideas:') ?? h('div', { class: mic ? 'composer-actions spoken' : 'composer-actions', 'data-key': 'actions' },
        canAsk(app.state) ? h('button', {
          type: 'button', class: 'btn with-icon', disabled: busy,
          onclick: (e) => {
            const text = field(e);
            pickPictures((files) => pictures(app, files, text));
          },
        }, icon(CAMERA), 'Foto') : h('span'),
        mic,
        h('button', { type: 'button', class: 'btn primary', onclick: (e) => typed(app, field(e)) }, 'Dazu'))),
    !canAsk(app.state) && h('p', { class: 'muted hint', 'data-key': 'no-ai' },
      'Ohne KI tippst du ein, was da ist. Fotos und neue Ideen gibt es mit KI (einschalten unter „Mehr“).'),
    list.length > 0 && h('ul', { class: 'tags', 'data-key': 'tags', 'aria-label': 'Das ist da' }, list.map((item) => h('li', {
      class: item.mustGo ? 'tag urgent' : 'tag', 'data-key': item.name,
    },
    h('button', {
      type: 'button', class: 'tag-name', 'aria-label': `${item.name} entfernen`,
      onclick: () => {
        const job = app.state.jobs.fridge;
        // Taken out stays out, also when the pictures show it.
        if (job) app.put('jobs', { ...app.state.jobs, fridge: { ...job, removed: [...job.removed, item.name] } });
        setItems(app, removeItem(items(app), item.name));
      },
    }, h('span', null, item.name, item.mustGo && h('small', null, 'muss weg')), h('span', { class: 'cross', 'aria-hidden': 'true' }, '✕')),
    h('button', {
      type: 'button', class: 'tag-go', 'aria-label': `${item.name} muss weg`, 'aria-pressed': String(!!item.mustGo),
      onclick: () => setItems(app, toggleMustGo(items(app), item.name)),
    }, icon(CLOCK))))),
    list.length > 0 && h('div', { class: 'tags-note muted', 'data-key': 'note' },
      h('span', null, icon(CLOCK), ' heißt „muss weg“'),
      h('button', {
        type: 'button', class: 'btn quiet',
        onclick: () => {
          const before = app.state.fridge;
          dropJob(app, 'fridge');
          setItems(app, []);
          toast('Liste geleert', { label: 'Rückgängig', run: () => { app.put('fridge', before); app.render(); } });
        },
      }, 'Liste leeren')),
    reading(app));
}

function rate(app, dish, rating) {
  const use = app.state.profile.dishes[dish.id];
  app.put('profile', setUse(app.state.profile, dish.id, { ...use, rating: use?.rating === rating ? 0 : rating }));
  app.render();
}

function card(app, dish, ctx, mode) {
  const { dish: portion } = fitted(app, dish, ctx);
  const sum = sums(portion.items);
  const rating = app.state.profile.dishes[dish.id]?.rating ?? 0;
  const thumb = (value, label, kind) => h('button', {
    type: 'button', class: `btn thumb ${kind}`, 'aria-label': `${dish.name}: ${label}`, 'aria-pressed': String(rating === value),
    onclick: () => rate(app, dish, value),
  }, icon(THUMB));
  return h('article', { class: `card suggestion${rating === -1 ? ' off' : ''}`, 'data-key': dish.id, 'aria-label': dish.name },
    h('button', {
      type: 'button', class: 'stock-open suggestion-open',
      onclick: () => app.nav.open({ detail: suggestionPart(dish.id, mode) }),
    },
    h('span', { class: 'row-label' },
      h('strong', null, dish.name),
      h('span', { class: 'muted' }, [dish.minutes > 0 && `${dish.minutes} Min.`, `${whole(sum.kcal)} kcal`,
        `${whole(sum.protein)} g Eiweiß`, mode.prep && 'je Portion'].filter(Boolean).join(' · ')))),
    h('div', { class: 'suggestion-foot' },
      h('p', null, rating === -1 ? 'Wird nicht mehr vorgeschlagen.' : reasonFor(portion, ctx)),
      thumb(1, 'mag ich', 'up'), thumb(-1, 'mag ich nicht', 'down')));
}

// What was cooked ahead is named first, the oldest on top.
function stocked(app) {
  const entries = [...app.state.prepared].sort((a, b) => a.cookedAt.localeCompare(b.cookedAt));
  if (!entries.length) return null;
  return group('stock', 'Vorgekocht', entries.map((entry) => h('button', {
    type: 'button', class: 'nav-row meal-row', 'data-key': entry.id,
    onclick: () => app.nav.open({ detail: preparedPart(entry.id) }),
  }, h('span', { class: 'row-label' },
    h('span', { class: 'meal-name' }, entry.name || 'Ohne Namen'),
    h('small', { class: 'muted' }, leftText(entry))), chevron())));
}

// The button that fetches new ideas, and what became of the last tap on it. Main button while there is room,
// else a quiet one; `under`: it stands below „Andere zeigen“.
function more(app, mode, short, under) {
  const phase = jobStatus(app, 'ideas');
  if (!phase) {
    const kind = short ? 'primary wide' : `quiet wide${under ? '' : ' alone'}`;
    return canAsk(app.state) && h('button', {
      type: 'button', class: `btn ${kind}`, 'data-key': 'ideas', onclick: () => askIdeas(mode),
    }, 'Neue Ideen holen');
  }
  const texts = {
    estimating: 'Neue Ideen werden geholt …',
    retry: 'Google hat nicht geantwortet. Gleich geht es von selbst weiter.',
    offline: 'Neue Ideen warten auf Netz.',
    quota: `Heute sind keine Anfragen mehr frei. Ab ${resetTime()} geht es weiter.`,
    blocked: app.state.aiError?.message,
    failed: 'Ideen holen hat nicht geklappt.',
  };
  return h('div', { class: 'card notice', 'data-key': 'ideas-status' },
    h('p', { role: 'status' }, texts[phase]),
    (phase === 'failed' || phase === 'blocked') && h('div', { class: 'notice-actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => retryJob('ideas') }, 'Nochmal versuchen')));
}

/** @param {App} app */
export function renderIdeas(app) {
  const now = new Date();
  const mode = { slot: chosen ?? (prep ? 'lunch' : slotOf(now)), prep };
  const ctx = context(app, mode, now);
  // What is in the stock is named above and not suggested again. For cooking ahead everything counts.
  const cooked = new Set(mode.prep ? [] : app.state.prepared.map((entry) => entry.dishId));
  const dishes = app.allDishes().filter((dish) => (!mode.prep || dish.reheats) && !cooked.has(dish.id));
  const { profile } = app.state;
  const key = JSON.stringify([mode, ctx.fridge, ctx.mustGo, Math.round(ctx.slotKcal ?? -1), ctx.direction, notEaten(profile), profile.pantry]);
  const pick = (without) => suggestions(dishes.filter((dish) => !without.has(dish.id)), ctx).map((dish) => dish.id);
  const stock = dishes.map((dish) => dish.id).join();
  const terms = notEaten(profile);
  const gone = shown.ids.some((id) => {
    const dish = dishes.find((d) => d.id === id);
    return !dish || excluded(dish, terms);
  });
  const asking = !!app.state.jobs.ideas;
  // Fewer than three leave room: whatever is new may fill it.
  const room = stock !== shown.stock && (shown.ids.length < SHOWN || (shown.asked && !asking));
  if (key !== shown.key || gone || room) shown = { ...fresh(), key, ids: pick(new Set()) };
  Object.assign(shown, { stock, asked: asking });

  const all = pick(new Set());
  const cards = shown.ids.map((id) => dishes.find((dish) => dish.id === id)).filter(Boolean);
  const further = shown.seen.size > 0 || pick(new Set(shown.ids)).length > 0;
  const other = () => {
    for (const id of shown.ids) shown.seen.add(id);
    shown.ids = pick(shown.seen);
    // All were shown: from the start again.
    if (!shown.ids.length) {
      shown.seen.clear();
      shown.ids = pick(shown.seen);
    }
    app.render();
  };
  return [
    h('h1', { 'data-key': 'title' }, 'Essen'),
    fridge(app),
    h('div', { class: 'slot', 'data-key': 'slot' },
      segmented('slot', 'Mahlzeit', SLOTS.map((slot) => [slot, SLOT_NAMES[slot]]), mode.slot, (slot) => {
        chosen = slot;
        app.render();
      })),
    h('div', { class: 'rows prep', 'data-key': 'prep' }, switchRow('Zum Vorkochen', prep, (on) => {
      prep = on;
      chosen = null;
      app.render();
    })),
    !mode.prep && stocked(app),
    ...cards.map((dish) => card(app, dish, ctx, mode)),
    !cards.length && h('p', { class: 'muted empty-note', 'data-key': 'none' }, 'Dazu passt gerade keins deiner Gerichte.'),
    further && cards.length > 0 && h('button', { type: 'button', class: 'btn wide', 'data-key': 'other', onclick: other },
      'Andere zeigen'),
    more(app, mode, all.length < SHOWN, further && cards.length > 0),
    h('div', { class: 'rows mine', 'data-key': 'mine' },
      row('Meine Gerichte', () => app.nav.open({ detail: 'dishes' }), { leads: true })),
  ].filter(Boolean);
}
