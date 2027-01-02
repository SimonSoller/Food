// The files that leave the app: the backup, which can be restored, and what is shared for an AI.
import { aiReport, aiReportFilename } from '../aireport.js';
import { backupName, makeBackup, readBackup } from '../backup.js';
import { copyToOffer, entries, withCopy } from '../copies.js';
import { dayKey } from '../days.js';
import { changeCopies, getCopies, getCopyDays, getValue } from '../db.js';
import { dialog, showError, toast } from './dom.js';
import { dayName } from './parts.js';
import { pick } from './photos.js';
import { shareFile } from './share.js';

/** @typedef {import('../types.js').App} App */

/** Call directly inside the tap: the share sheet of the phone allows nothing to be awaited first. */
export function createBackup(app) {
  const now = new Date();
  const { meals, dishes, prepared, profile, weeks } = app.state;
  const content = JSON.stringify(makeBackup({ meals, dishes, prepared, profile, weeks }, now));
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

/* The copies on the device. Quietly: without them the app is as before. -------------------------------------- */

/** Keeps a copy of today, once a day, of what a backup holds. */
export async function keepCopy(app) {
  try {
    const now = new Date();
    const day = dayKey(now);
    if ((await getCopyDays()).includes(day)) return;
    await app.catchUp();
    // With an error on show something may be wrong with what is here.
    if (app.behind() || !document.getElementById('error').hidden) return;
    const { meals, dishes, prepared, profile, weeks, wiped } = app.state;
    const at = now.getTime();
    const data = { meals, dishes, prepared, profile, weeks };
    const count = entries(data);
    const text = count ? JSON.stringify(makeBackup(data, now)) : '';
    await changeCopies((copies) => withCopy(copies, { day, at, count, text }, wiped));
  } catch (error) {
    console.warn('No copy kept', error);
  }
}

/**
 * For a start without any data: offers, once, to bring back the newest copy. `unreadable`: the data is there, but
 * could not be read. Resolves with whether it was restored.
 */
export async function offerCopy(app, { unreadable = false } = {}) {
  let copy;
  let result;
  try {
    // Nothing stored at all, not even a profile: not what deleting by hand leaves behind.
    if (!unreadable) {
      const { meals, dishes, prepared, weeks } = app.state;
      if (meals.length || dishes.length || prepared.length || weeks.length || await getValue('profile') !== null) return false;
    }
    copy = copyToOffer(await getCopies(), app.state.wiped);
    result = copy && readBackup(copy.text);
    if (!result?.data) return false;
    await changeCopies((copies) => copies.map((other) => (other.day === copy.day ? { ...other, offered: true } : other)));
  } catch (error) {
    console.warn('No copy offered', error);
    return false;
  }
  const count = result.data.meals.length;
  const yes = await dialog({
    title: 'Daten wiederherstellen?',
    text: `${unreadable ? 'Die Daten konnten nicht geladen werden' : 'Die App ist leer'}, aber auf diesem Gerät liegt eine Kopie von ${dayName(copy.day)} mit ${count === 1 ? 'einer Mahlzeit' : `${count} Mahlzeiten`}. Fotos und der Schlüssel fehlen darin.${unreadable ? ' Was danach dazukam, geht verloren. Öffne die App vorher noch einmal neu, vielleicht klappt es dann.' : ''}`,
    ok: 'Wiederherstellen',
    cancel: 'Nein',
    danger: unreadable,
  });
  return yes && app.replaceAll(result.data, { fromCopy: true });
}
