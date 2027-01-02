// The part „Einkauf“ of „Essen“: the list of a shopping day, with ticks that stay on this phone.
import { dayKey, newId } from '../days.js';
import { nextShopping, shoppingDays, shoppingGroups, shoppingRows, shoppingText } from '../shopping.js';
import { MAX_OWN } from '../week.js';
import { h, toast } from './dom.js';
import { segmented } from './parts.js';
import { changeWeek, shopWeek, shortDayName, weekHead } from './planned.js';
import { shareText } from './share.js';
import { emptyWeek } from './weekload.js';

/** @typedef {import('../types.js').App} App */

// Kept over renders: the shopping day chosen today by week, and what is typed.
const chosen = new Map();
let draft = '';

const tick = (app, start, row, on) => changeWeek(app, start, (week) => {
  if (row.own) return { ...week, own: week.own.map((one) => (one.id === row.key ? { ...one, done: on } : one)) };
  const { [row.key]: was, ...rest } = week.ticked;
  return { ...week, ticked: on ? { ...rest, [row.key]: true } : rest };
});

function add(app, start, field) {
  const name = field.value.replace(/\s+/g, ' ').trim();
  if (!name) {
    field.focus();
    return;
  }
  draft = '';
  field.value = '';
  changeWeek(app, start, (week) => (week.own.length >= MAX_OWN ? week
    : { ...week, own: [...week.own, { id: newId('o'), name, done: false }] }));
}

function remove(app, start, row) {
  const before = app.state.weeks.find((week) => week.plan.start === start)?.own.find((one) => one.id === row.key);
  if (!before) return;
  changeWeek(app, start, (week) => ({ ...week, own: week.own.filter((one) => one.id !== row.key) }));
  toast('Gelöscht', {
    label: 'Rückgängig',
    run: () => changeWeek(app, start, (week) => ({ ...week, own: [...week.own, before] })),
  });
}

function checkRow(app, start, row) {
  const box = h('label', { class: `check-row${row.done ? ' done' : ''}` },
    h('input', {
      type: 'checkbox', checked: row.done, onchange: (e) => tick(app, start, row, e.target.checked),
    }),
    h('span', { class: 'check-name' }, row.name),
    row.amount && h('span', { class: 'check-amount' }, row.amount));
  return h('div', { class: 'check-line', 'data-key': row.key }, box,
    row.own && h('button', {
      type: 'button', class: 'btn remove', 'aria-label': `${row.name} löschen`, onclick: () => remove(app, start, row),
    }, '✕'));
}

/** @param {App} app */
export function renderShopping(app) {
  const title = h('h1', { 'data-key': 'title' }, 'Essen');
  const week = shopWeek(app);
  if (!week) return [title, ...emptyWeek(app)];
  const { start } = week.plan;
  const days = shoppingDays(week.plan);
  const picked = chosen.get(start)?.on === dayKey(new Date()) ? chosen.get(start).day : null;
  const day = days.includes(picked) ? picked : nextShopping(week.plan, dayKey(new Date()));
  const rows = shoppingRows(week, day, app.state.profile.pantry);
  const done = rows.filter((row) => row.done).length;
  const share = () => {
    // Inside the tap: nothing is awaited before.
    const text = shoppingText(rows);
    if (text) shareText(`Einkauf ${shortDayName(day)}\n\n${text}`);
    else toast('Alles abgehakt.');
  };
  return [
    title,
    weekHead(app, week),
    days.length > 1 && h('div', { class: 'shop-days', 'data-key': 'days' },
      segmented('shopday', 'Einkaufstag', days.map((one) => [one, shortDayName(one)]), day, (next) => {
        chosen.set(start, { day: next, on: dayKey(new Date()) });
        app.render();
      })),
    h('p', { class: 'muted shop-count', 'data-key': 'count', role: 'status' },
      rows.length ? `${done} von ${rows.length} abgehakt` : 'Für diesen Tag steht nichts auf der Liste.'),
    ...shoppingGroups(rows).map(({ key, title: name, rows: list }) => h('section', { class: 'group', 'data-key': key, 'aria-label': name },
      h('h2', { class: 'group-title' }, name),
      h('div', { class: 'rows' }, list.map((row) => checkRow(app, start, row))))),
    h('div', { class: 'adder shop-add', 'data-key': 'add' },
      h('input', {
        type: 'text', 'aria-label': 'Eigene Sache', placeholder: 'Noch etwas, z. B. Kaffee', maxlength: '80', value: draft,
        enterkeyhint: 'done',
        oninput: (e) => { draft = e.target.value; },
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          add(app, start, e.currentTarget);
        },
      }),
      h('button', {
        type: 'button', class: 'btn', onclick: (e) => add(app, start, e.currentTarget.previousSibling),
      }, 'Dazu')),
    h('button', { type: 'button', class: 'btn wide', 'data-key': 'share', onclick: share }, 'Als Text teilen'),
    h('p', { class: 'muted footnote', 'data-key': 'note' }, 'Häkchen gelten nur auf diesem Handy.'),
  ].filter(Boolean);
}
