// Adding a meal: the field with camera and send button, favorites, „nochmal wie …“ and entering by hand. Used for
// today and, with a day, for forgotten meals.
import { putRecord } from '../db.js';
import { dayKey, favorites, isoLocal, newId, repeat, repeatables } from '../days.js';
import { parseExact } from '../foods.js';
import { ownValues, rememberedMeal, resolveItem, sums } from '../nutrition.js';
import { h, openSheet, svg, toast } from './dom.js';
import { canAsk, pump } from './estimate.js';
import { manualSheet } from './manual.js';
import { amounts, growing } from './parts.js';
import { MAX_PICTURES, pickPictures, shrink } from './photos.js';

/** @typedef {import('../types.js').App} App */

const MAX_INPUT = 2000;
// What is typed and not sent yet survives renders and changing tabs.
const drafts = new Map();

/** The time of a new meal: now, or noon on an earlier day. */
const moment = (day) => isoLocal(day && day !== dayKey(new Date()) ? new Date(`${day}T12:00`) : new Date());

const newMeal = (day, fields) => ({
  id: newId('m'), at: moment(day), source: 'text', input: '', name: '', portion: 1, items: [], assumption: '',
  state: 'estimated', byHand: false, favorite: false, photo: null, ...fields,
});

const detail = (day, meal) => (day ? `${day}/${meal.id}` : meal.id);

// Without the AI a meal is kept as it is and opened, to be filled in by hand.
function openByHand(app, day, meal) {
  app.nav.open({ detail: detail(day, meal) });
  if (!app.state.hinted) {
    app.put('hinted', true);
    toast('Schätzen mit KI kannst du in den Einstellungen einschalten.');
  }
}

/** What is known of a text without asking: the remembered meal, then exact amounts. Else null. */
function known({ meals, foods }, text) {
  const remembered = rememberedMeal(meals, text);
  if (remembered) return remembered;
  const exact = parseExact(text, foods);
  if (!exact) return null;
  const sources = { foods, own: ownValues(meals) };
  const items = exact.map(({ entry, grams }) => resolveItem({ name: entry.name, grams }, sources));
  return { name: items.map((item) => item.name).join(', '), items, exact: true };
}

function addText(app, day, field) {
  const text = field.value.trim();
  if (!text) {
    field.focus();
    return;
  }
  // Emptied at once, so that a second tap adds nothing.
  drafts.delete(day);
  field.value = '';
  field.parentNode.setAttribute('data-text', ' ');
  const found = known(app.state, text);
  const ask = !found && canAsk(app.state);
  const meal = newMeal(day, { input: text, name: text, state: ask ? 'waiting' : 'estimated', ...found });
  app.saveMeal(meal);
  if (ask) pump();
  if (!found && !ask) openByHand(app, day, meal);
  else field.focus();
}

async function addPictures(app, day, files, field) {
  if (files.length > MAX_PICTURES) toast(`Es zählen die ersten ${MAX_PICTURES} Bilder.`);
  const shrunk = await Promise.all(files.slice(0, MAX_PICTURES).map((file) => shrink(file).catch(() => null)));
  const images = shrunk.filter(Boolean);
  if (!images.length) {
    toast('Das Bild konnte nicht gelesen werden.');
    return;
  }
  const text = (drafts.get(day) ?? '').trim();
  drafts.delete(day);
  if (field.isConnected) {
    field.value = '';
    field.parentNode.setAttribute('data-text', ' ');
  }
  const photo = newId('p');
  app.write(putRecord('photos', { id: photo, at: Date.now(), images }));
  const ask = canAsk(app.state);
  const meal = newMeal(day, { source: 'photo', input: text, name: text || 'Foto', state: ask ? 'waiting' : 'estimated', photo });
  app.saveMeal(meal);
  if (ask) pump();
  else openByHand(app, day, meal);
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
    done: (items) => app.saveMeal(newMeal(day, {
      source: 'hand', name: items.map((item) => item.name).join(', '), items, byHand: true,
    })),
  });
}

const CAMERA = 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z';
const icon = (path) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' }, svg('path', { d: path }));

/** @param {App} app @param {string | null} day null for today */
export function composer(app, day) {
  const field = (e) => e.currentTarget.closest('.composer').querySelector('textarea');
  const chip = (label, onclick) => h('button', { type: 'button', class: 'btn chip', onclick }, label);
  return h('section', { class: 'composer', 'data-key': 'composer', 'aria-label': 'Eintragen' },
    h('div', { class: 'card' },
      growing({
        value: drafts.get(day) ?? '',
        'aria-label': 'Was hast du gegessen?',
        placeholder: 'Was hast du gegessen?',
        maxlength: String(MAX_INPUT),
        enterkeyhint: 'send',
        oninput: (e) => drafts.set(day, e.target.value),
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
          e.preventDefault();
          addText(app, day, e.currentTarget);
        },
      }),
      h('div', { class: 'composer-actions' },
        h('button', {
          type: 'button', class: 'btn with-icon',
          onclick: (e) => {
            const text = field(e);
            pickPictures((files) => addPictures(app, day, files, text));
          },
        }, icon(CAMERA), 'Foto'),
        h('button', { type: 'button', class: 'btn primary', onclick: (e) => addText(app, day, field(e)) }, 'Eintragen'))),
    h('div', { class: 'chips' },
      chip('Favoriten', () => chooseEarlier(app, day, 'Favoriten', favorites,
        'Noch keine Favoriten. Tippe in einer Mahlzeit oben auf den Stern.')),
      chip('Nochmal wie …', () => chooseEarlier(app, day, 'Nochmal wie …', repeatables,
        'Noch nichts, was du wiederholen kannst.')),
      chip('Von Hand', () => addByHand(app, day))));
}
