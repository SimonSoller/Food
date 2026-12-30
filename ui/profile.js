// The food profile (plan.md, chapter 6): what somebody does not eat, likes and always has. Its pages in the
// settings, and the short start on the first visit of „Vorschläge“.
import { setUse } from '../dishes.js';
import { excluded } from '../diet.js';
import { termGroup, toggleChip } from './chips.js';
import { h } from './dom.js';
import { backBar, row } from './parts.js';

/** @typedef {import('../types.js').App} App */

const COMMON = ['Laktose', 'Gluten', 'Nüsse', 'Erdnüsse', 'Ei', 'Soja', 'Fisch', 'Meeresfrüchte', 'Sesam', 'Sellerie', 'Senf'];
const STORE = ['Öl', 'Salz', 'Pfeffer', 'Gewürze', 'Zwiebeln', 'Knoblauch', 'Nudeln', 'Reis', 'Mehl', 'Dosentomaten'];
export const ALLERGY = 'Die App filtert nur nach Zutatennamen. Bei einer echten Allergie schau selbst auf die Packung.';

function save(app, change) {
  app.put('profile', { ...app.state.profile, ...change });
  app.render();
}

const list = (app, field, options) => termGroup({
  id: field, terms: app.state.profile[field], change: (terms) => save(app, { [field]: terms }), ...options,
});

const intolerances = (app, title) => list(app, 'intolerances', {
  title, quick: COMMON, placeholder: 'z. B. Rosinen', note: ALLERGY,
});

/** @param {App} app @param {'profile' | 'pantry'} page @param {string} up */
export function renderProfile(app, page, up) {
  const title = page === 'pantry' ? 'Vorräte' : 'Essensprofil';
  const content = page === 'pantry'
    ? [list(app, 'pantry', {
      title: 'Immer da', quick: STORE, placeholder: 'z. B. Haferflocken',
      note: 'Was immer im Haus ist, zählt bei Vorschlägen mit.',
    })]
    : [
      intolerances(app, 'Unverträglichkeiten'),
      list(app, 'dislikes', { title: 'Mag ich nicht', placeholder: 'z. B. Pilze', note: 'Kommt in keinem Vorschlag vor.' }),
      list(app, 'likes', { title: 'Mag ich', placeholder: 'z. B. würzig', note: 'Geht bei neuen Ideen an die KI mit.' }),
    ];
  return [
    backBar(app, up, title),
    h('h1', { 'data-key': 'title' }, title),
    ...content,
    page === 'profile' && h('section', { class: 'group', 'data-key': 'again' }, h('div', { class: 'rows' },
      row('Einrichtung wiederholen', () => {
        app.put('intro', null);
        app.nav.open({ tab: 'ideas', detail: null });
      }, { leads: true }))),
  ].filter(Boolean);
}

function step(app, next) {
  app.put('intro', next);
  app.render();
  document.getElementById('main').scrollTop = 0;
}

const button = (label, onclick, kind = 'primary wide') => h('button', {
  type: 'button', class: `btn ${kind}`, 'data-key': label, onclick,
}, label);

function like(app, dish, on) {
  const use = app.state.profile.dishes[dish.id];
  app.put('profile', setUse(app.state.profile, dish.id, { ...use, rating: on ? 1 : 0 }));
  app.render();
}

/** Two short steps, both of which may be left as they are. @param {App} app */
export function renderIntro(app) {
  const { intro, profile } = app.state;
  const title = h('h1', { 'data-key': 'title' }, 'Vorschläge');
  if (intro !== 'likes') {
    return [
      title,
      h('p', { class: 'muted input-line', 'data-key': 'lead' }, 'Zwei kurze Fragen, damit die Vorschläge passen.'),
      intolerances(app, 'Was verträgst du nicht?'),
      button('Weiter', () => step(app, 'likes')),
      button('Überspringen', () => step(app, 'done'), 'quiet wide'),
    ];
  }
  const terms = [...profile.dislikes, ...profile.intolerances];
  const starters = app.allDishes().filter((dish) => dish.id.startsWith('starter-') && !excluded(dish, terms));
  return [
    title,
    h('section', { class: 'group', 'data-key': 'likes', 'aria-label': 'Was magst du?' },
      h('h2', { class: 'group-title' }, 'Was magst du?'),
      h('div', { class: 'chips' }, starters.map((dish) => {
        const on = profile.dishes[dish.id]?.rating === 1;
        return toggleChip(dish.name, on, () => like(app, dish, !on), dish.id);
      }))),
    button('Fertig', () => step(app, 'done')),
    button('Zurück', () => step(app, null), 'quiet wide'),
  ];
}
