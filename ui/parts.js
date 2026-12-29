// Building blocks that several views share.
import { h } from './dom.js';

/**
 * Call after a render and on scrolling: once the heading has gone under the bar at the top, the bar shows it.
 */
export function showBarTitle(main) {
  const top = document.getElementById('top-bar');
  const heading = main.querySelector('h1');
  const gone = !!heading && heading.getBoundingClientRect().bottom <= top.getBoundingClientRect().bottom;
  top.classList.toggle('titled', gone);
  if (heading) top.firstElementChild.dataset.title = heading.textContent;
}

// Groups: a title, one card of rows and a note below, as in the settings of the phone.
export const group = (key, title, rows, ...notes) => h('section', { class: 'group', 'data-key': key },
  title && h('h2', { class: 'group-title' }, title),
  h('div', { class: 'rows' }, rows),
  notes.some(Boolean) && h('div', { class: 'group-note muted' }, notes.map((note) => note && h('p', null, note))));

/** A screen with nothing to show yet: its heading and a card that says so. */
export const emptyScreen = (title, text, hint) => [
  h('h1', { 'data-key': 'title' }, title),
  h('div', { class: 'card', 'data-key': 'empty' }, h('p', null, text), h('p', { class: 'muted' }, hint)),
];
