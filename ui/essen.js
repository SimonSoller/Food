// The three parts of „Essen“ and the control that switches between them; the choice is remembered on the device.
import { h } from './dom.js';
import { segmented } from './parts.js';
import { showToday } from './planned.js';

/** @typedef {import('../types.js').App} App */

const KEY = 'food-essen-part';
const PARTS = [['suggest', 'Vorschläge'], ['week', 'Woche'], ['shopping', 'Einkauf']];
// Also without storage it lasts until the app is closed.
let remembered = null;

export function essenPart() {
  if (remembered === null) {
    try {
      remembered = localStorage.getItem(KEY);
    } catch {
      // No storage.
    }
  }
  return PARTS.some(([part]) => part === remembered) ? remembered : 'suggest';
}

export function showPart(part) {
  remembered = part;
  try {
    localStorage.setItem(KEY, part);
  } catch {
    // Kept in `remembered`.
  }
}

/** @param {App} app */
export const essenBar = (app, part) => h('div', { class: 'essen-bar', 'data-key': 'part' },
  segmented('essen', 'Essen', PARTS, part, (next) => {
    showPart(next);
    app.render();
    document.getElementById('main').scrollTop = 0;
    showToday();
  }));
