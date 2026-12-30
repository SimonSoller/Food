// What the app does about old things: reminding of a backup, and what stays of pictures and recordings.
import { needsCheck } from './check.js';
import { dayKey } from './days.js';

const DAY_MS = 86_400_000;
const DAYS_WORTH_SAVING = 7;
const BACKUP_EVERY_MS = 14 * DAY_MS;
const SNOOZE_MS = 7 * DAY_MS;
const UNREAD_KEPT_MS = 7 * DAY_MS;

/** How the ids in `photos` begin of what was collected in the composer and is not entered yet. No meal has such one. */
export const DRAFT = 'draft-';

/** Whether to remind of a backup. `last` and `snoozed` are times in ms or null. */
export function backupDue(meals, last, snoozed, now) {
  if (snoozed && now - snoozed < SNOOZE_MS) return false;
  if (last && now - last < BACKUP_EVERY_MS) return false;
  return new Set(meals.map((meal) => dayKey(meal.at))).size >= DAYS_WORTH_SAVING;
}

/**
 * What becomes of a record of `photos`: itself (it stays as it is), a copy without its recording, or null (it goes).
 * The pictures of a meal stay as long as the meal. Its recording goes once the meal is checked or after 7 days, as do
 * drafts and pictures of the fridge as a whole; a record without any of these goes at once.
 * @param {{ id: string, at: number, images: string[], audio?: string }} record
 * @param {{ meal?: { state: string } | null, waiting?: boolean }} owner `meal`: the one whose `photo` it is;
 *   `waiting`: something else still wants it read
 */
export function tidied(record, { meal = null, waiting = false }, now) {
  const old = now - record.at >= UNREAD_KEPT_MS;
  if (record.id.startsWith(DRAFT) || (!meal && waiting)) return old ? null : record;
  if (!meal) return null;
  if (!record.audio || !(old || meal.state === 'checked')) return record;
  const { audio, ...rest } = record;
  return rest.images.length ? rest : null;
}

/**
 * The ids in `photos` whose pictures may be deleted by hand: of every meal, but not where they are still to be read or
 * checked. `before`: only of meals eaten before this time.
 * @param {object[]} meals
 * @param {{ jobs: object, checking?: { id: string }[], ai: boolean, now: number, before?: number }} state `checking`:
 *   the meals of the check under way
 */
export function removable(meals, { jobs, checking = [], ai, now, before = Infinity }) {
  const busy = new Set(checking.map(({ id }) => id));
  return meals.filter((meal) => meal.photo && Date.parse(meal.at) < before && meal.state !== 'waiting' && !jobs[meal.id]
    && !busy.has(meal.id) && !(ai && needsCheck(meal, now))).map((meal) => meal.photo);
}

/** „1 Foto, etwa 200 KB“; `chars`: the length of the pictures as base64. */
export function picturesText(count, chars) {
  if (!count) return 'Keine Fotos';
  const bytes = chars * 3 / 4;
  let size = `${Math.max(1, Math.round(bytes / 1e3))} KB`;
  if (bytes >= 1e9) size = `${(bytes / 1e9).toFixed(1).replace('.', ',')} GB`;
  else if (bytes >= 1e6) size = `${Math.round(bytes / 1e6)} MB`;
  return `${count === 1 ? '1 Foto' : `${count} Fotos`}, etwa ${size}`;
}
