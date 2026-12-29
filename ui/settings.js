// The „Einstellungen“ tab: look, update and version.
import { h } from './dom.js';
import { group } from './parts.js';
import { BUILD } from '../version.js';

/** @typedef {import('../types.js').App} App */

// Real radios, so that the arrow keys work. theme.js applies the choice; nothing needs to be drawn again.
const choices = (kind, label, attrs, face) => h('div', { ...attrs, role: 'radiogroup', 'aria-label': label },
  window.appearance.options(kind).map(([value, name]) => h('label', null,
    h('input', {
      type: 'radio', name: kind, value, checked: window.appearance.get(kind) === value,
      onchange: () => window.appearance.set(kind, value),
    }),
    face(value, name))));

/** @param {App} app */
export function renderSettings(app) {
  return [
    h('h1', { 'data-key': 'title' }, 'Einstellungen'),
    app.state.updateWaiting && group('update', 'Update verfügbar',
      h('button', { type: 'button', class: 'nav-row action', onclick: app.installUpdate }, 'Update installieren')),
    group('look', 'Darstellung', [
      h('div', null, choices('look', 'Erscheinungsbild', { class: 'segmented' }, (_, name) => h('span', null, name))),
      h('div', null, choices('color', 'Farbe', { class: 'swatches' }, (value, name) =>
        h('span', { vars: { '--swatch': `var(--${value})` } }, h('b', { class: 'sr-only' }, name)))),
    ]),
    h('p', { class: 'muted group-note', 'data-key': 'note' }, 'Alle Daten liegen nur auf diesem Gerät.'),
    h('p', { class: 'muted version', 'data-key': 'version' }, `Version ${BUILD}`),
  ].filter(Boolean);
}
