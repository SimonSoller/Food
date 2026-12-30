// „Meine Lebensmittel“: the list; the form of one food is in foodform.js.
import { UNITS } from '../units.js';
import { h } from './dom.js';
import { foodSheet, redrawFoodForm } from './foodform.js';
import { plain, whole } from './number.js';
import { backBar, chevron, group, row } from './parts.js';

/** @typedef {import('../types.js').App} App */

const summary = (food) => [
  Number.isFinite(food.kcal100) && `${whole(food.kcal100)} kcal je 100 g`,
  ...UNITS.filter((unit) => food.units?.[unit]).map((unit) => `${unit} ${plain(food.units[unit])} g`),
].filter(Boolean).join(' · ');

/** @param {App} app @param {string} up */
export function renderMyFoods(app, up) {
  redrawFoodForm();
  const foods = [...app.state.profile.foods].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return [
    backBar(app, up, 'Meine Lebensmittel'),
    h('h1', { 'data-key': 'title' }, 'Meine Lebensmittel'),
    foods.length
      ? group('list', null, foods.map((food) => h('button', {
        type: 'button', class: 'nav-row meal-row', 'data-key': food.id, onclick: () => foodSheet(app, food),
      }, h('span', { class: 'row-label' },
        h('span', { class: 'meal-name' }, food.name),
        h('small', { class: 'muted' }, summary(food))), chevron())))
      : h('p', { class: 'muted empty-note', 'data-key': 'empty' },
        'Noch keine. Sie entstehen, wenn du bei einer Mahlzeit das Gewicht änderst, oder du fügst sie selbst hinzu.'),
    group('new', null, row('Hinzufügen', () => foodSheet(app, null), { action: true }),
      'Deine Werte und Gewichte gehen vor der Nährwerttabelle. Sie bleiben auf diesem Gerät.'),
  ];
}
