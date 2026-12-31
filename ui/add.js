// Adding a meal: the field with camera, „Sprechen“ and „Eintragen“, favorites, „nochmal wie …“ and entering by hand. Used
// for today and, with a day, for forgotten meals. Pictures and a recording are collected first (ui/draft.js): only
// „Eintragen“ sends.
import { dayKey, favorites, isoLocal, newId, repeat, repeatables } from '../days.js';
import { withUsual } from '../habits.js';
import { byName } from '../mine.js';
import { rememberedMeal, resolveItem, sourcesOf, sums } from '../nutrition.js';
import { parseSimple } from '../simple.js';
import { readShared } from '../sharing.js';
import { wavSeconds } from '../wav.js';
import { dialog, h, openSheet, svg, toast } from './dom.js';
import {
  addPictures, addRecording, audioFor, era, picturesFor, removePicture, removeRecording, setText, takeDraft, textOf,
} from './draft.js';
import { canAsk, pump } from './estimate.js';
import { manualSheet } from './manual.js';
import { highlight, reducedMotion } from './motion.js';
import { amounts, growing } from './parts.js';
import { MAX_PICTURES, pickPictures, shrink } from './photos.js';
import { receiveSheet } from './sharing.js';
import { clock, micButton, record, voiceRow } from './voice.js';
import { openViewer } from './zoom.js';

/** @typedef {import('../types.js').App} App */

export const MAX_INPUT = 2000;
const NO_AI = 'Sprechen geht mit KI. Einschalten kannst du sie unter „Mehr“.';
const FULL = `Es passen nur ${MAX_PICTURES} Bilder zusammen.`;
// By day: pictures being made small ({ count, done }), and what is being entered.
const shrinking = new Map();
const sending = new Set();
let unreadable = 0;
let entering = Promise.resolve();
/** For a reload of the app: resolves once what was collected is a meal. */
export const enteringDone = () => entering;

/** The time of a new meal: now, or noon on an earlier day. */
const moment = (day) => isoLocal(day && day !== dayKey(new Date()) ? new Date(`${day}T12:00`) : new Date());

const newMeal = (day, fields) => ({
  id: newId('m'), at: moment(day), source: 'text', input: '', name: '', portion: 1, items: [], assumption: '',
  state: 'estimated', byHand: false, favorite: false, photo: null, ...fields,
});

const detail = (day, meal) => (day ? `${day}/${meal.id}` : meal.id);

// The row of a new meal may lie behind the bars: the page goes as far as needed to show it (style.css keeps the bars
// free), and marks it for a moment.
function show(meal) {
  const row = document.querySelector(`#main .meal-row[data-key="${meal.id}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  highlight(row);
}

// Once something is entered the keyboard goes, so that the new row can be seen. The next entry is a tap on the field.
const rest = (field) => { if (field && document.activeElement === field) field.blur(); };

// Without the AI a meal is kept as it is and opened, to be filled in by hand.
function openByHand(app, day, meal) {
  app.nav.open({ detail: detail(day, meal) });
  if (!app.state.hinted) {
    app.put('hinted', true);
    toast('Schätzen mit KI kannst du unter „Mehr“ einschalten.');
  }
}

/** What is known of a text without asking: the remembered meal, then a simple entry. Else null. */
export function known({ meals, foods, profile }, text) {
  const remembered = rememberedMeal(meals, text);
  if (remembered) return remembered;
  const parts = parseSimple(text, { foods, mine: byName(profile.foods) });
  if (!parts) return null;
  const sources = sourcesOf({ foods, meals, profile });
  const resolved = parts.map((part) => resolveItem(part, sources));
  const usual = withUsual({ items: resolved, text, simple: true }, meals, sources);
  return { name: resolved.map((item) => item.name).join(', '), ...usual, exact: true };
}

const fieldOf = (screen) => document.querySelector(`textarea[data-voice="${screen}"]`);

function emptied(day, field) {
  setText(day, '');
  if (!field) return;
  field.value = '';
  field.parentNode.setAttribute('data-text', ' ');
}

// What somebody else shared: shown first, and never sent to the AI. `done` runs once it is taken.
function receive(app, day, shared, done = () => {}) {
  receiveSheet(app, shared, (fields) => {
    done();
    const meal = newMeal(day, { source: 'shared', ...fields });
    app.saveMeal(meal);
    toast('Eingetragen', { label: 'Rückgängig', run: () => app.removeMeal(meal.id) });
  }, done);
}

// A clean message opens at once, so that the field with its limit never cuts it.
function pasted(app, day, e) {
  const read = readShared(e.clipboardData?.getData('text/plain'));
  if (!read?.shared) return;
  e.preventDefault();
  receive(app, day, read.shared);
}

function addText(app, day, field) {
  const text = field.value.trim();
  if (!text) {
    field.focus();
    return;
  }
  const read = readShared(text);
  if (read?.error) {
    dialog({
      title: 'Nicht lesbar',
      text: 'Die geteilte Nachricht ist nicht vollständig. Kopiere sie noch einmal ganz und füge sie neu ein. Nichts wurde eingetragen.',
      ok: null, cancel: 'OK',
    });
    return;
  }
  if (read) {
    receive(app, day, read.shared, () => emptied(day, fieldOf(field.dataset.voice) ?? field));
    return;
  }
  // Emptied at once, so that a second tap adds nothing.
  emptied(day, field);
  const found = known(app.state, text);
  const ask = !found && canAsk(app.state);
  const meal = newMeal(day, { input: text, name: text, state: ask ? 'waiting' : 'estimated', ...found });
  // Before the list grows: nothing slides while somebody types.
  rest(field);
  app.saveMeal(meal);
  if (ask) pump();
  if (!found && !ask) openByHand(app, day, meal);
  else show(meal);
}

// What is typed goes along with pictures and a recording, but no shared message: that goes to nobody.
function sayable(day) {
  const text = textOf(day).trim();
  return readShared(text) ? '' : text;
}

// Makes the picked pictures small and collects them, in the order of the picks.
function collect(app, day, files) {
  const before = shrinking.get(day) ?? { count: 0, done: Promise.resolve() };
  const room = Math.max(0, MAX_PICTURES - picturesFor(day).length - before.count);
  if (files.length > room) toast(room ? `${FULL} Die letzten fehlen.` : FULL);
  if (!room) return;
  const since = era();
  const made = files.slice(0, room).map((file) => shrink(file).catch(() => null));
  const entry = { count: before.count + made.length };
  shrinking.set(day, entry);
  // A place for each at once: making them small takes a while.
  app.render();
  entry.done = Promise.all([Promise.all(made), before.done]).then(([shrunk]) => {
    const images = shrunk.filter(Boolean);
    const now = shrinking.get(day);
    now.count -= made.length;
    if (!now.count) shrinking.delete(day);
    // Everything was deleted or replaced meanwhile.
    if (since !== era()) {
      app.render();
      return;
    }
    if (images.length < shrunk.length) {
      unreadable += 1;
      toast('Das Bild konnte nicht gelesen werden.');
    }
    if (images.length) addPictures(app, day, images);
    else app.render();
  });
}

// One meal of what was collected for this day, with what is typed.
async function enterCollected(app, day, screen) {
  const broken = unreadable;
  while (shrinking.has(day)) await shrinking.get(day).done;
  const audio = audioFor(day);
  // A picture that was just picked could not be read: nothing goes without it unseen.
  if (broken !== unreadable || !(picturesFor(day).length || audio)) return;
  // A recording cannot be kept as a meal to be filled in by hand.
  if (audio && !canAsk(app.state)) {
    toast(NO_AI);
    return;
  }
  const text = sayable(day);
  const photo = newId('p');
  const taking = takeDraft(app, day, photo);
  emptied(day, fieldOf(screen));
  app.render();
  const taken = await taking;
  if (!taken) {
    // Another tab was faster, or it could not be stored: what was typed stays.
    setText(day, text);
    if (taken === null) toast('Das ist schon eingetragen.');
    app.render();
    return;
  }
  const pictured = taken.images.length > 0;
  const ask = canAsk(app.state);
  const meal = newMeal(day, {
    source: pictured ? 'photo' : 'voice', input: text, name: text || (pictured ? 'Foto' : 'Aufnahme'),
    state: ask ? 'waiting' : 'estimated', photo,
  });
  app.saveMeal(meal);
  if (ask) {
    pump();
    show(meal);
  } else openByHand(app, day, meal);
}

// „Eintragen“: the only way anything from the field, the camera or the microphone becomes a meal.
function enter(app, day, field) {
  const collected = shrinking.has(day) || picturesFor(day).length > 0 || !!audioFor(day);
  // A shared message goes its own way; what was collected stays for the next tap.
  if (!collected || readShared(field.value.trim())) {
    addText(app, day, field);
    return;
  }
  if (sending.has(day)) return;
  sending.add(day);
  rest(field);
  entering = enterCollected(app, day, field.dataset.voice).finally(() => {
    sending.delete(day);
    app.render();
  });
  // While pictures are still being made small, the button says that the tap has counted.
  if (shrinking.has(day)) app.render();
}

function addAgain(app, day, earlier) {
  const meal = { ...repeat(earlier, new Date()), at: moment(day) };
  app.saveMeal(meal);
  toast('Eingetragen', { label: 'Rückgängig', run: () => app.removeMeal(meal.id) });
}

function chooseEarlier(app, day, title, list, empty) {
  openSheet(title, (sheet) => {
    const meals = list(app.state.meals);
    return [
      meals.length
        ? h('div', { class: 'rows' }, meals.map((meal) => h('button', {
          type: 'button', class: 'nav-row', 'data-key': meal.id,
          onclick: () => { sheet.close(); addAgain(app, day, meal); },
        }, h('span', { class: 'row-label' },
          h('span', { class: 'meal-name' }, meal.name),
          h('small', { class: 'muted' }, amounts(sums(meal.items, meal.portion)))))))
        : h('p', { class: 'muted' }, empty),
      h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Schließen')),
    ];
  });
}

function addByHand(app, day) {
  manualSheet(app, {
    title: 'Von Hand', ok: 'Eintragen', several: true,
    done: (items) => {
      const meal = newMeal(day, {
        source: 'hand', name: items.map((item) => item.name).join(', '), items, byHand: true,
      });
      app.saveMeal(meal);
      show(meal);
    },
  });
}

const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z';
const icon = (path) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' }, svg('path', { d: path }));

// Takes entry `index` out; the focus goes to the one in its place, the one before, or „Foto“.
function takeOut(index, remove) {
  remove();
  const left = document.querySelectorAll('.composer .shot-remove');
  (left[Math.min(index, left.length - 1)] ?? document.querySelector('.composer .camera'))?.focus();
}

// What was collected and is not entered yet.
function shots(app, day) {
  const pictures = picturesFor(day);
  const audio = audioFor(day);
  const coming = shrinking.get(day)?.count ?? 0;
  if (!pictures.length && !audio && !coming) return null;
  const cross = (label, index, remove) => h('button', {
    type: 'button', class: 'shot-remove', 'aria-label': label, onclick: () => takeOut(index, remove),
  }, h('span', { 'aria-hidden': 'true' }, '✕'));
  return h('ul', { class: 'shots', 'data-key': 'shots', 'aria-label': 'Noch nicht eingetragen' },
    pictures.map((image, i) => h('li', { class: 'shot', 'data-key': `shot-${i}` },
      h('button', {
        type: 'button', class: 'shot-view', 'aria-label': `Foto ${i + 1} ansehen`,
        onclick: (e) => openViewer(pictures, i, e.currentTarget),
      }, h('img', { src: `data:image/jpeg;base64,${image}`, alt: `Foto ${i + 1}` })),
      cross(`Foto ${i + 1} entfernen`, i, () => removePicture(app, day, image)))),
    // The same keys as the pictures that take their places.
    Array.from({ length: coming }, (_, i) => h('li', { class: 'shot coming', 'data-key': `shot-${pictures.length + i}` },
      h('span', { class: 'sr-only' }, 'Foto wird vorbereitet'))),
    audio && h('li', { class: 'shot recorded', 'data-key': 'recorded' },
      h('span', null, `Aufnahme ${clock(wavSeconds(audio) * 1000)}`),
      cross('Aufnahme entfernen', pictures.length, () => removeRecording(app, day))));
}

/** @param {App} app @param {string | null} day null for today */
export function composer(app, day) {
  const field = (e) => e.currentTarget.closest('.composer').querySelector('textarea');
  const chip = (label, onclick) => h('button', { type: 'button', class: 'btn chip', onclick }, label);
  const screen = `${app.state.tab}:${app.state.detail ?? ''}`;
  const speak = () => {
    if (!canAsk(app.state)) toast(NO_AI);
    else record(screen, (audio) => addRecording(app, day, audio));
  };
  // One recording at a time: it is taken out before another is made.
  const mic = micButton(speak, !!audioFor(day));
  const full = picturesFor(day).length + (shrinking.get(day)?.count ?? 0) >= MAX_PICTURES;
  const waiting = sending.has(day) && shrinking.has(day);
  return h('section', { class: 'composer', 'data-key': 'composer', 'aria-label': 'Eintragen' },
    h('div', { class: 'card' },
      growing({
        value: textOf(day),
        'aria-label': 'Was hast du gegessen?',
        placeholder: picturesFor(day).length ? 'Mengen dazu, z. B. 200 g' : 'Was hast du gegessen?',
        maxlength: String(MAX_INPUT),
        enterkeyhint: 'done',
        'data-voice': screen,
        // The field knows what it shows: another tab may have entered it, and it is emptied then.
        oninput: (e) => {
          e.target._value = e.target.value;
          setText(day, e.target.value);
        },
        onpaste: (e) => pasted(app, day, e),
        // Enter only closes the keyboard: pictures may still follow.
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
          e.preventDefault();
          e.currentTarget.blur();
        },
      }),
      shots(app, day),
      voiceRow(screen) ?? h('div', { class: mic ? 'composer-actions spoken' : 'composer-actions', 'data-key': 'actions' },
        h('button', {
          type: 'button', class: 'btn with-icon camera', 'aria-disabled': full ? 'true' : null,
          onclick: () => {
            if (full) toast(FULL);
            else pickPictures((files) => collect(app, day, files));
          },
        }, icon(CAMERA), 'Foto'),
        mic,
        h('button', { type: 'button', class: 'btn primary', 'aria-busy': waiting && 'true', onclick: (e) => enter(app, day, field(e)) },
          waiting ? 'Moment …' : 'Eintragen'))),
    h('div', { class: 'chips' },
      chip('Favoriten', () => chooseEarlier(app, day, 'Favoriten', favorites,
        'Noch keine Favoriten. Tippe in einer Mahlzeit oben auf den Stern.')),
      chip('Nochmal wie …', () => chooseEarlier(app, day, 'Nochmal wie …', repeatables,
        'Noch nichts, was du wiederholen kannst.')),
      chip('Von Hand', () => addByHand(app, day))));
}
