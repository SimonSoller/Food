// What the app does about old things: reminding of a backup and removing pictures.
import { dayKey } from './days.js';

const DAY_MS = 86_400_000;
const DAYS_WORTH_SAVING = 7;
const BACKUP_EVERY_MS = 14 * DAY_MS;
const SNOOZE_MS = 7 * DAY_MS;
const PHOTO_KEPT_MS = 7 * DAY_MS;

/** Whether to remind of a backup. `last` and `snoozed` are times in ms or null. */
export function backupDue(meals, last, snoozed, now) {
  if (snoozed && now - snoozed < SNOOZE_MS) return false;
  if (last && now - last < BACKUP_EVERY_MS) return false;
  return new Set(meals.map((meal) => dayKey(meal.at))).size >= DAYS_WORTH_SAVING;
}

/**
 * The ids of pictures to remove: without a meal, of a checked meal, or older than 7 days. `waiting`: pictures of
 * something else that are still to be read.
 */
export function stalePhotos(photos, meals, now, waiting = []) {
  const wanted = new Set([...meals.filter((meal) => meal.state !== 'checked').map((meal) => meal.photo), ...waiting]);
  return photos.filter((photo) => !wanted.has(photo.id) || now - photo.at >= PHOTO_KEPT_MS).map((photo) => photo.id);
}
