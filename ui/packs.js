// The offer to remember the products of photographed packs as own foods (packs.js): in the meal and on „Heute“.
import { dayKey } from '../days.js';
import { forgetPacks, newestPacks, packsOf, rememberPacks } from '../packs.js';
import { h, toast } from './dom.js';
import { foodSheet } from './foodform.js';

/** @typedef {import('../types.js').App} App */

// „meal id/key“, both survive renders.
const unticked = new Set();
const notAlso = new Set(); // the short name is not wanted

const options = ({ profile }) => ({ mine: profile.foods, dismissed: profile.noPack });

async function store(app, change) {
  await app.catchUp();
  await app.put('profile', change(app.state.profile));
  app.render();
}

// What is left out, and what „Nein“ was said to, is not asked for again.
const withNoPack = (profile, keys) => (keys.length
  ? { ...profile, noPack: [...new Set([...profile.noPack ?? [], ...keys])] } : profile);
const without = (profile, keys) => (profile.noPack
  ? { ...profile, noPack: profile.noPack.filter((key) => !keys.includes(key)) } : profile);

function said(app, message, { undo, keys, edit }) {
  toast(message, ...[edit, {
    label: 'Rückgängig',
    run: () => store(app, (profile) => without({ ...profile, foods: forgetPacks(profile.foods, undo) }, keys)),
  }].filter(Boolean));
}

/**
 * `shown`: the keys on the card; `wanted`: those to remember, the others are not asked for again; `also`: those with
 * their short name.
 */
async function answer(app, id, shown, wanted, also = []) {
  await app.catchUp();
  const meal = app.state.meals.find((entry) => entry.id === id);
  // Another tab may have answered or changed it meanwhile.
  const packs = meal ? packsOf(meal, options(app.state)).filter(({ key }) => shown.includes(key)) : [];
  if (!packs.length) {
    app.render();
    return;
  }
  const taken = packs.filter(({ key }) => wanted.includes(key))
    .map(({ short, ...pack }) => (short && also.includes(pack.key) ? { ...pack, short } : pack));
  const keys = packs.filter(({ key }) => !wanted.includes(key)).map(({ key }) => key)
    .filter((key) => !app.state.profile.noPack?.includes(key));
  let undo = [];
  await store(app, (profile) => {
    const made = rememberPacks(profile.foods, taken);
    undo = made.undo;
    return withNoPack({ ...profile, foods: made.list }, keys);
  });
  for (const key of shown) {
    unticked.delete(`${id}/${key}`);
    notAlso.delete(`${id}/${key}`);
  }
  if (!taken.length) {
    said(app, 'Nicht gemerkt', { undo, keys });
    return;
  }
  said(app, taken.length > 1 ? `${taken.length} Packungen gemerkt` : `„${taken[0].name}“ gemerkt`, {
    undo,
    keys,
    edit: taken.length > 1 ? {
      label: 'Ansehen',
      run: () => app.nav.open({ detail: app.state.detail ? `${app.state.detail}/foods` : 'foods' }),
    } : {
      label: 'Bearbeiten',
      run: () => {
        const food = app.state.profile.foods.find((entry) => entry.id === undo[0].made.id);
        if (food) foodSheet(app, food);
      },
    },
  });
}

// A check mark, on until it is taken away: `off` holds those that were.
function tick(app, off, id, label, more = {}) {
  return h('label', { class: `pack-row${more.short ? ' pack-also' : ''}`, 'data-key': `${more.short ? 'also' : 'pack'}-${id}` },
    h('input', {
      type: 'checkbox', checked: !off.has(id),
      onchange: (e) => {
        if (e.target.checked) off.delete(id);
        else off.add(id);
        app.render();
      },
    }),
    h('span', null, label));
}

function card(app, meal, packs) {
  const shown = packs.map(({ key }) => key);
  const ticked = shown.filter((key) => !unticked.has(`${meal.id}/${key}`));
  const also = shown.filter((key) => !notAlso.has(`${meal.id}/${key}`));
  const several = packs.length > 1;
  return h('section', { class: `card pack${several ? ' several' : ''}`, 'data-key': 'packs', 'aria-label': several ? 'Packungen merken' : 'Packung merken' },
    h('p', { 'data-key': 'text' }, several ? 'Packungen merken? Dann brauchst du kein Foto mehr.'
      : `„${packs[0].name}“ merken? Dann brauchst du kein Foto mehr.`),
    packs.map(({ key, name, short }) => [
      several && tick(app, unticked, `${meal.id}/${key}`, name),
      short && ticked.includes(key)
        && tick(app, notAlso, `${meal.id}/${key}`, `Auch „${short}“ genannt`, { short }),
    ]),
    h('div', { class: 'notice-actions', 'data-key': 'actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: () => answer(app, meal.id, shown, []) }, 'Nein'),
      h('button', {
        type: 'button', class: 'btn', disabled: !ticked.length,
        onclick: () => answer(app, meal.id, shown, ticked, also),
      }, 'Merken')));
}

/** Inside the meal. @param {App} app */
export function packHint(app, meal) {
  if (app.state.jobs[meal.id]) return null;
  const packs = packsOf(meal, options(app.state));
  return packs.length > 0 && card(app, meal, packs);
}

/** On „Heute“, for the newest meal only. @param {App} app */
export function packCard(app) {
  const { meals, jobs } = app.state;
  const found = newestPacks(meals, { ...options(app.state), pending: Object.keys(jobs), today: dayKey(new Date()) });
  return found && card(app, found.meal, found.packs);
}
