// The offer to install a new version, first on „Heute“ and in the settings. app.js finds the version and installs it.
import { h } from './dom.js';
import { group } from './parts.js';
import { voicePending } from './voice.js';

/** @typedef {import('../types.js').App} App */

/** @param {App} app */
export function updateOffer(app) {
  const { updateWaiting, installing } = app.state;
  if (!updateWaiting) return null;
  // The reload would lose a recording that is running or held.
  const recording = voicePending();
  return group('update', 'Update verfügbar',
    h('button', {
      type: 'button', class: 'nav-row action', disabled: installing || recording, onclick: app.installUpdate,
    }, installing ? 'Wird installiert …' : 'Jetzt installieren'),
    recording ? 'Erst die Aufnahme mit „Fertig“ oder „Abbrechen“ abschließen.' : 'Eine neue Version der App liegt bereit.');
}
