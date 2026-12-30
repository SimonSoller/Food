// The files that leave the app: the backup, which can be restored, and what is shared for an AI.
import { aiReport, aiReportFilename } from '../aireport.js';
import { backupName, makeBackup, readBackup } from '../backup.js';
import { dialog, showError, toast } from './dom.js';
import { pick } from './photos.js';
import { shareFile } from './share.js';

/** @typedef {import('../types.js').App} App */

/** Call directly inside the tap: the share sheet of the phone allows nothing to be awaited first. */
export function createBackup(app) {
  const now = new Date();
  const { meals, dishes, prepared, profile } = app.state;
  const content = JSON.stringify(makeBackup({ meals, dishes, prepared, profile }, now));
  shareFile(backupName(now), content, 'application/json').then((result) => {
    if (result === 'cancelled') return;
    app.put('lastBackup', now.getTime());
    app.render();
    if (result === 'downloaded') toast('Sicherung heruntergeladen');
  }, (error) => showError('Die Sicherung ist fehlgeschlagen.', error));
}

/** Like the backup, shared without awaiting anything first. It does not count as one. */
export function shareForAi(app) {
  const now = new Date();
  const { meals, profile } = app.state;
  shareFile(aiReportFilename(now), aiReport({ meals, profile }, now), 'text/plain').then((result) => {
    if (result === 'downloaded') toast('Datei heruntergeladen');
  }, (error) => showError('Teilen fehlgeschlagen.', error));
}

export function restoreBackup(app) {
  pick({ id: 'backup-input', accept: '.json,application/json' }, async ([file]) => {
    const result = readBackup(await file.text().catch(() => ''));
    if (result.errors) {
      await dialog({ title: 'Nicht wiederhergestellt', items: result.errors, ok: null, cancel: 'Schließen' });
      return;
    }
    const count = result.data.meals.length;
    const dishes = result.data.dishes.length;
    const also = dishes ? ` und ${dishes === 1 ? 'ein Gericht' : `${dishes} Gerichte`}` : '';
    const yes = await dialog({
      title: 'Sicherung wiederherstellen?',
      text: `Die Sicherung enthält ${count === 1 ? 'eine Mahlzeit' : `${count} Mahlzeiten`}${also}. Alle Einträge auf diesem Gerät werden überschrieben.`,
      ok: 'Überschreiben',
      danger: true,
    });
    if (yes && await app.replaceAll(result.data)) toast('Sicherung wiederhergestellt');
  });
}
