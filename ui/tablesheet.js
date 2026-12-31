// „Tabelle verbessern“: what would be sent, to be read and thinned out first, then copied or shared.
import { reportText, tableReport } from '../tablereport.js';
import { h, openSheet, toast } from './dom.js';

/** @typedef {import('../types.js').App} App */

/** @param {App} app */
export function tableSheet(app) {
  const { meals, corrections, foods, profile } = app.state;
  // Made once: nothing moves while the lines are read.
  const groups = tableReport({ meals, corrections, foods, mine: profile.foods });
  const out = new Set();
  let error = null;

  openSheet('Tabelle verbessern', (sheet) => {
    const text = reportText(groups, out);
    const sent = (message) => () => {
      sheet.close();
      if (message) toast(message);
    };
    const failed = (said) => (reason) => {
      if (reason?.name === 'AbortError') return;
      error = said;
      sheet.redraw();
    };
    // Both directly inside the tap, or iOS refuses them.
    const copy = () => (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(sent('Kopiert'),
      failed('Kopieren hat nicht geklappt.'));
    const share = () => navigator.share({ text }).then(sent(), failed('Teilen hat nicht geklappt.'));
    return [
      ...groups.map(({ title, lines }) => {
        const left = lines.filter(({ key }) => !out.has(key));
        return left.length > 0 && h('section', { 'data-key': title },
          h('h3', { class: 'group-title' }, title),
          h('ul', { class: 'rows report' }, left.map(({ key, name, detail }) => h('li', { 'data-key': key },
            h('span', null, name,
            // The unit stays with its number.
            h('small', { class: 'muted' }, detail.replace(/(\d) (?=(kcal|g)\b)/g, '$1\u00a0').replaceAll('/100 g', '/100\u00a0g'))),
            h('button', {
              type: 'button', class: 'btn remove', 'aria-label': `${name} herausnehmen`,
              onclick: () => { out.add(key); sheet.redraw(); },
            }, '✕')))));
      }),
      !text && h('p', { class: 'muted empty-note', 'data-key': 'empty' }, 'Noch nichts zu melden.'),
      error && h('p', { class: 'field-error', role: 'alert', 'data-key': 'error' }, error),
      h('div', { class: 'dialog-actions', 'data-key': 'actions' },
        h('button', { type: 'button', class: 'btn cancel', onclick: sheet.close }, 'Schließen'),
        !!text && !!navigator.share && h('button', { type: 'button', class: 'btn', onclick: share }, 'Teilen'),
        !!text && h('button', { type: 'button', class: 'btn primary', onclick: copy }, 'Kopieren')),
    ];
  });
}
