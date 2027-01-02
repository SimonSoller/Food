// Building blocks that several views share.
import { originOf } from '../check.js';
import { h } from './dom.js';
import { sums } from '../nutrition.js';
import { whole } from './number.js';
import { statusOf } from './estimate.js';
import { dayKey, addDays } from '../days.js';

/** @typedef {import('../types.js').App} App */

/**
 * Call after a render and on scrolling: once the heading has gone under the bar at the top, the bar shows it. A
 * detail view has its back bar, a tab the #top-bar beside main.
 */
export function showBarTitle(main) {
  const back = main.querySelector('.back-bar');
  const top = document.getElementById('top-bar');
  const heading = main.querySelector('h1');
  const gone = !!heading && heading.getBoundingClientRect().bottom <= (back ?? top).getBoundingClientRect().bottom;
  // Both classes are outside what patch() compares.
  main.classList.toggle('titled', !!back && gone);
  top.classList.toggle('titled', !back && gone);
  if (heading && !back) top.firstElementChild.dataset.title = heading.textContent;
}

/** The bar of a detail view with its back button. `up` names the level above; `end` stands at the right. */
export const backBar = (app, up, title, end) => h('div', { class: 'back-bar', 'data-key': 'back' },
  // Only an arrow, drawn by style.css.
  h('button', { type: 'button', class: 'btn back', 'aria-label': up, onclick: () => app.nav.back() }),
  // Drawn by style.css, and hidden from screen readers: the heading is there for them.
  h('span', { class: 'back-title', 'data-title': title, 'aria-hidden': 'true' }),
  end);

// Groups: a title, one card of rows and a note below, as in the settings of the phone.
export const group = (key, title, rows, ...notes) => h('section', { class: 'group', 'data-key': key },
  title && h('h2', { class: 'group-title' }, title),
  h('div', { class: 'rows' }, rows),
  notes.some(Boolean) && h('div', { class: 'group-note muted' }, notes.map((note) => note && h('p', null, note))));

/** At the end of a row that leads on. */
export const chevron = () => h('span', { class: 'chevron', 'aria-hidden': 'true' }, '›');

/** A row that is a button. */
export const row = (label, onclick, { leads = false, danger = false, action = false, disabled = false, key } = {}) => h('button', {
  type: 'button', class: `nav-row${danger ? ' danger' : ''}${action ? ' action' : ''}`, onclick, disabled, 'data-key': key,
}, h('span', { class: 'row-label' }, label), leads && chevron());

/** A row holding one short value: the label left, the field and its unit right. A tap anywhere focuses it. */
export const fieldRow = (label, unit, props) => h('label', { class: 'field-row', 'data-key': label },
  h('span', null, label),
  h('span', { class: 'field-value' },
    h('input', { type: 'text', autocomplete: 'off', 'aria-label': label, ...props }),
    unit && h('span', { class: 'muted', 'aria-hidden': 'true' }, unit)));

/** A row with a switch at its end; a tap anywhere turns it. The real checkbox lies unseen over the row. */
export const switchRow = (label, on, change) => h('label', { class: 'nav-row switch-row', 'data-key': label },
  h('span', { class: 'row-label' }, label),
  h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: (e) => change(e.target.checked) }),
  h('span', { class: 'switch', 'aria-hidden': 'true' }));

/** One of a few side by side: real radios, so that the arrow keys work. */
export const segmented = (name, label, options, current, pick) => h('div',
  { class: 'segmented', role: 'radiogroup', 'aria-label': label },
  options.map(([value, text]) => h('label', { 'data-key': String(value) },
    h('input', { type: 'radio', name, checked: value === current, onchange: () => pick(value) }),
    h('span', null, text))));

/**
 * A textarea as high as its text: style.css draws `data-text` invisibly behind it, and that gives the height.
 */
export function growing({ value, oninput, 'data-key': key, ...attrs }) {
  // The space lets an empty last line count. An empty field is as high as its placeholder, which wraps with large text.
  const fit = (el) => el.parentNode.setAttribute('data-text', `${el.value || el.placeholder} `);
  return h('div', { class: 'grow', 'data-key': key, 'data-text': `${value || (attrs.placeholder ?? '')} ` },
    h('textarea', { ...attrs, rows: '1', value, oninput: (e) => { oninput(e); fit(e.target); } }));
}

// Where the values come from, in a list.
const ORIGINS = {
  quick: 'schnell geschätzt', checked: 'nachgeprüft', adjusted: 'von dir angepasst', hand: 'von Hand',
  prepared: 'vorgekocht', shared: 'geteilt', planned: 'aus dem Wochenplan', table: 'nach Tabelle',
};

const PHASES = {
  missing: 'Werte fehlen',
  unsure: 'unsicher',
  estimating: 'wird geschätzt …',
  retry: 'wird geschätzt …',
  offline: 'wartet auf Netz',
  quota: 'wartet bis morgen früh',
  blocked: 'wartet, siehe „Mehr“',
  failed: 'Schätzen hat nicht geklappt',
};

const clock = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
export const timeOf = (at) => clock.format(new Date(at));

const dayFormat = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
/** „Heute“, „Gestern“ or „Mo., 4.1.“ for a day key. */
export function dayName(key, now = new Date()) {
  const today = dayKey(now);
  if (key === today) return 'Heute';
  if (key === addDays(today, -1)) return 'Gestern';
  return dayFormat.format(new Date(`${key}T12:00`));
}

const longDay = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' });
/** For inside a sentence: „heute“, „gestern“ or „am 3. Januar“. */
export function cookedWhen(key, now = new Date()) {
  const name = dayName(key, now);
  return name === 'Heute' || name === 'Gestern' ? name.toLowerCase() : `am ${longDay.format(new Date(`${key}T12:00`))}`;
}

export const amounts = ({ kcal, protein }) => `${whole(kcal)} kcal · ${whole(protein)} g Eiweiß`;

/** A meal in a list; a tap opens it. Without ingredients it never says „0 kcal“. */
export function mealRow(app, meal, open) {
  const phase = statusOf(app, meal);
  const sum = sums(meal.items, meal.portion);
  const said = phase ? PHASES[phase] : ORIGINS[originOf(meal)];
  return h('button', { type: 'button', class: 'nav-row meal-row', 'data-key': meal.id, onclick: () => open(meal) },
    h('span', { class: 'row-label' },
      h('span', { class: 'meal-name' }, meal.name || 'Ohne Namen'),
      h('small', { class: 'muted' }, timeOf(meal.at), said && ` · ${said}`)),
    meal.items.length > 0 && h('span', { class: 'meal-sum' },
      h('strong', null, `${whole(sum.kcal)} kcal`),
      h('small', { class: 'muted' }, `${whole(sum.protein)} g Eiweiß`)),
    chevron());
}

/** A screen with nothing to show yet: its heading and a card that says so. */
export const emptyScreen = (title, text, hint) => [
  h('h1', { 'data-key': 'title' }, title),
  h('div', { class: 'card', 'data-key': 'empty' }, h('p', null, text), h('p', { class: 'muted' }, hint)),
];

/** One of `options` [value, text], as rows with a tick. */
export function choiceGroup({ key, name, title, options, current, change, note }) {
  return h('section', { class: 'group', 'data-key': key },
    h('h2', { class: 'group-title' }, title),
    h('div', { class: 'rows', role: 'radiogroup', 'aria-label': title }, options.map(([value, text]) =>
      h('label', { class: 'nav-row choice-row', 'data-key': value },
        h('input', { type: 'radio', name, checked: current === value, onchange: () => change(value) }),
        h('span', { class: 'row-label' }, text),
        h('span', { class: 'tick', 'aria-hidden': 'true' }, '✓')))),
    note && h('div', { class: 'group-note muted' }, h('p', null, note)));
}

/** The row that folds something away, and back. `attrs` are further attributes of the button. */
export const foldRow = ({ open, toggle, label, small = null, ...attrs }) => h('button', {
  type: 'button', class: 'nav-row fold', 'data-key': 'fold', 'aria-expanded': String(open), onclick: toggle, ...attrs,
}, h('span', { class: 'row-label' }, h('span', null, label), small && h('small', { class: 'muted' }, small)), chevron());
