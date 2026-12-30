// The offer to remember the products of photographed packs as own foods (packs.js): in the meal and on „Heute“.
import { dayKey } from '../days.js';
import { forgetPacks, nameProblem, newestPacks, packsOf, rememberPacks } from '../packs.js';
import { h, toast } from './dom.js';
import { foodSheet } from './foodform.js';

/** @typedef {import('../types.js').App} App */

const MAX_NAME = 80;

// By „meal id/key“; all survive renders.
const unticked = new Set();
const alsoChoice = new Map(); // whether the short name is wanted, where it was tapped
const typed = new Map(); // the own name for a generic one

const options = ({ profile, foods }) => ({ mine: profile.foods, dismissed: profile.noPack, foods });

const wantsShort = (id, pack) => alsoChoice.get(id) ?? !pack.shortOff;

// What is left out, and what „Nein“ was said to, is not asked for again.
const withNoPack = (record, keys) => (keys.length
  ? { ...record, noPack: [...new Set([...record.noPack ?? [], ...keys])] } : record);
const without = (record, keys) => (record.noPack
  ? { ...record, noPack: record.noPack.filter((key) => !keys.includes(key)) } : record);

async function store(app, change) {
  await app.catchUp();
  await app.put('profile', change(app.state.profile));
  app.render();
}

// The same on the meal, for generic names.
function storeMeal(app, id, change) {
  const meal = app.state.meals.find((entry) => entry.id === id);
  if (meal) app.saveMeal(change(meal));
}

function said(app, message, { id, undo, keys, mealKeys, edit }) {
  toast(message, ...[edit, {
    label: 'Rückgängig',
    run: async () => {
      await store(app, (profile) => without({ ...profile, foods: forgetPacks(profile.foods, undo) }, keys));
      if (mealKeys.length) storeMeal(app, id, (meal) => without(meal, mealKeys));
    },
  }].filter(Boolean));
}

// The name each of these packs would be remembered under.
const nameOf = (id, pack) => (pack.generic ? (typed.get(`${id}/${pack.key}`) ?? '').trim() : pack.name);

function problemOf(mine, id, pack, taken) {
  if (!pack.generic) return null;
  const others = taken.filter((other) => other !== pack).map((other) => nameOf(id, other));
  return nameProblem(mine, nameOf(id, pack), others);
}

/** `shown`: the keys on the card; `wanted`: those to remember, the others are not asked for again. */
async function answer(app, id, shown, wanted) {
  await app.catchUp();
  const meal = app.state.meals.find((entry) => entry.id === id);
  // Another tab may have answered or changed it meanwhile.
  const packs = meal ? packsOf(meal, options(app.state)).filter(({ key }) => shown.includes(key)) : [];
  const chosen = packs.filter(({ key }) => wanted.includes(key));
  if (!packs.length || chosen.some((pack) => problemOf(app.state.profile.foods, id, pack, chosen) !== null)) {
    app.render();
    return;
  }
  const taken = chosen.map((pack) => {
    const { short, ...rest } = pack;
    return { ...rest, name: nameOf(id, pack), ...(short && wantsShort(`${id}/${pack.key}`, pack) && { short }) };
  });
  const keys = packs.filter(({ key, generic }) => !generic && !wanted.includes(key)).map(({ key }) => key)
    .filter((key) => !app.state.profile.noPack?.includes(key));
  const mealKeys = packs.filter(({ generic }) => generic).map(({ key }) => key);
  let undo = [];
  await store(app, (profile) => {
    const made = rememberPacks(profile.foods, taken);
    undo = made.undo;
    return withNoPack({ ...profile, foods: made.list }, keys);
  });
  if (mealKeys.length) storeMeal(app, id, (current) => withNoPack(current, mealKeys));
  for (const key of shown) {
    unticked.delete(`${id}/${key}`);
    alsoChoice.delete(`${id}/${key}`);
    typed.delete(`${id}/${key}`);
  }
  const then = { id, undo, keys, mealKeys };
  if (!taken.length) {
    said(app, 'Nicht gemerkt', then);
    return;
  }
  said(app, taken.length > 1 ? `${taken.length} Packungen gemerkt` : `„${taken[0].name}“ gemerkt`, {
    ...then,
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

function tick(app, { key, label, on, change, also = false }) {
  return h('label', { class: `pack-row${also ? ' pack-also' : ''}`, 'data-key': key },
    h('input', {
      type: 'checkbox', checked: on,
      onchange: (e) => {
        change(e.target.checked);
        app.render();
      },
    }),
    h('span', null, label));
}

function nameField(app, id, pack, several) {
  return h('label', { class: 'pack-name', 'data-key': `name-${id}` },
    h('span', null, 'Eigener Name'),
    h('input', {
      type: 'text', autocomplete: 'off', enterkeyhint: 'done', maxlength: String(MAX_NAME),
      'aria-label': several ? `Eigener Name für „${pack.name}“` : 'Eigener Name',
      placeholder: `z. B. Nordtal ${pack.name.split(',')[0]}`,
      value: typed.get(id) ?? '',
      oninput: (e) => {
        typed.set(id, e.target.value);
        app.render();
      },
      onkeydown: (e) => { if (e.key === 'Enter') e.currentTarget.blur(); },
    }));
}

function card(app, meal, packs) {
  const shown = packs.map(({ key }) => key);
  const chosen = packs.filter(({ key }) => !unticked.has(`${meal.id}/${key}`));
  const ticked = chosen.map(({ key }) => key);
  const several = packs.length > 1;
  const problems = chosen.map((pack) => problemOf(app.state.profile.foods, meal.id, pack, chosen));
  const [first] = packs;
  let text = `„${first.name}“ merken? Dann brauchst du kein Foto mehr.`;
  if (several) text = 'Packungen merken? Dann brauchst du kein Foto mehr.';
  else if (first.generic) {
    text = `Packung zu „${first.name}“ merken? Gib ihr einen eigenen Namen, zum Beispiel mit der Marke.`;
  }
  return h('section', { class: `card pack${several ? ' several' : ''}`, 'data-key': 'packs', 'aria-label': several ? 'Packungen merken' : 'Packung merken' },
    h('p', { 'data-key': 'text' }, text),
    several && packs.some(({ generic }) => generic)
      && h('p', { class: 'muted', 'data-key': 'own' }, 'Allgemeine Namen brauchen einen eigenen, zum Beispiel mit der Marke.'),
    packs.map((pack) => {
      const { key, name, short, generic } = pack;
      const id = `${meal.id}/${key}`;
      const on = ticked.includes(key);
      const problem = on && problems[chosen.indexOf(pack)];
      return [
        several && tick(app, {
          key: `pack-${id}`, label: name, on,
          change: (checked) => { if (checked) unticked.delete(id); else unticked.add(id); },
        }),
        generic && on && nameField(app, id, pack, several),
        problem && h('p', { class: 'field-error', role: 'alert', 'data-key': `taken-${id}` }, problem),
        short && on && tick(app, {
          key: `also-${id}`, label: `Auch „${short}“ genannt`, on: wantsShort(id, pack), also: true,
          change: (checked) => alsoChoice.set(id, checked),
        }),
      ];
    }),
    h('div', { class: 'notice-actions', 'data-key': 'actions' },
      h('button', { type: 'button', class: 'btn quiet', onclick: () => answer(app, meal.id, shown, []) }, 'Nein'),
      h('button', {
        type: 'button', class: 'btn', disabled: !ticked.length || problems.some((problem) => problem !== null),
        onclick: () => answer(app, meal.id, shown, ticked),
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
