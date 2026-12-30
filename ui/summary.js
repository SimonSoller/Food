// What was eaten on a day, of the goal if there is one.
import { dayKey } from '../days.js';
import { goalOf } from '../goal.js';
import { sums } from '../nutrition.js';
import { h } from './dom.js';
import { statusOf } from './estimate.js';
import { whole } from './number.js';

/** @typedef {import('../types.js').App} App */

/**
 * What was eaten, of the goal if there is one; meals without values are named, never counted as nothing. `below`
 * stands at the foot of the card. `why`, where a card says what stands in the way of estimating, leads there;
 * `day` is today unless said.
 */
export function eaten(app, meals, { below = null, why = null, day = dayKey(new Date()) } = {}) {
  const goal = goalOf(app.state.profile, new Date());
  // To where the goal can be entered.
  const enter = () => (goal.steps && !goal.steps.underAge
    ? app.nav.open({ tab: 'settings', detail: 'body' }) : app.nav.tab('settings'));
  const waiting = meals.filter((meal) => meal.state === 'waiting').length;
  const missing = meals.filter((meal) => meal.state !== 'waiting' && !meal.items.length).length;
  const total = { kcal: 0, protein: 0 };
  for (const meal of meals) {
    if (meal.state === 'waiting') continue;
    const sum = sums(meal.items, meal.portion);
    total.kcal += sum.kcal;
    total.protein += sum.protein;
  }
  // With meals of which nothing is known, a zero would claim too much.
  const unknown = meals.length > 0 && waiting + missing === meals.length;
  // A new node on another day: the bar only moves where the same day changes.
  const line = (key, unit, value, target, name) => h('div', { class: 'eaten', 'data-key': `${key}-${day}` },
    h('p', null,
      h('strong', null, unknown ? '–' : whole(value)),
      h('span', { class: 'muted' }, target ? ` von ${whole(target)} ${unit}${name}` : ` ${unit}${name}`)),
    target > 0 && h('i', { class: 'bar', 'aria-hidden': 'true', vars: { '--share': String(Math.min(1, value / target)) } }));
  // Only what is really being asked about is „geschätzt“.
  const phases = meals.filter((meal) => meal.state === 'waiting').map((meal) => statusOf(app, meal));
  const failed = phases.filter((phase) => phase === 'failed').length;
  const stuck = phases.filter((phase) => ['offline', 'quota', 'blocked'].includes(phase)).length;
  const coming = waiting - stuck - failed;
  const offline = phases.includes('offline') ? ' auf Netz' : '';
  const rest = [
    coming && `+ ${coming} ${coming === 1 ? 'wird' : 'werden'} geschätzt`,
    stuck && `+ ${stuck} ${stuck === 1 ? 'wartet' : 'warten'}${offline}`,
    failed + missing && `+ ${failed + missing} ohne Werte`,
  ].filter(Boolean).join(' · ');
  return h('div', { class: 'card summary', 'data-key': 'summary' },
    line('kcal', 'kcal', total.kcal, goal.kcal, ''),
    line('protein', 'g', total.protein, goal.protein, ' Eiweiß'),
    rest && (stuck && why
      ? h('button', { type: 'button', class: 'btn quiet rest rest-why', 'data-key': 'why', onclick: why },
        h('span', { class: 'muted' }, rest), ' · Warum?')
      : h('p', { class: 'muted rest', 'data-key': 'rest' }, rest)),
    !goal.kcal && !goal.protein && h('button', {
      type: 'button', class: 'btn quiet goal-link', 'data-key': 'goal', onclick: enter,
    }, 'Tagesziel festlegen'),
    below);
}
