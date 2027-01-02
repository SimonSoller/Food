// The later check of quick estimates by a large model (plan.md, chapter 4, "Nachprüfen"): which meals, when, and how
// the answer is taken over. `now` is in ms. The job itself is in jobs.js.
import { normalize } from './foods.js';
import { weightNamed } from './habits.js';
import { sums } from './nutrition.js';
import { allowed, MODELS, nextReset, pacificDay } from './quota.js';
import { printable, tenth } from './units.js';

// Nothing changed this long: quick corrections and entries in a row go together. A quick estimate that has just
// arrived does not wait for it.
export const QUIET_MS = 5000;
export const RETRY_MS = 3_600_000; // a meal sent without a result is not sent again as it was for this long
const CHECKS_PER_DAY = 10; // of the quota day, so that single entries do not use everything up
export const OVERLOAD_PAUSE_MS = 2 * 3_600_000; // after a check that found Google overloaded
const WAITED_MS = 86_400_000; // a meal this old goes before all newer ones, so that none is left out for ever
const BIG_KCAL = 600; // from here on a meal is worth more to check
const EXPIRING_MS = 2 * 3_600_000; // this close to the reset, what is left may be used
const MAX_AGE_MS = 7 * 86_400_000; // what is older is not checked any more
const MAX_MEALS = 15; // per check, so that the answer stays manageable
const VISIBLE_PERCENT = 15;
// Google takes 20 MB with pictures; the text and the frame around them need room too.
const MAX_IMAGE_CHARS = 14_000_000;
const FLOAT_SLACK = 1e-6; // exactly 15 % must not slip below by the rounding of the sums
const UNCHECKABLE = ['hand', 'prepared', 'shared', 'planned'];

/**
 * The pictures of a stored record that go along with a check: only those that are not older than a meal that is checked,
 * although they are kept for longer.
 */
export const imagesFor = (record, now) => (record && now - record.at < MAX_AGE_MS ? record.images : []);

/** Whether this meal is an estimate that a check could still improve. */
export function needsCheck(meal, now) {
  return meal.state === 'estimated' && !meal.byHand && !meal.exact && !UNCHECKABLE.includes(meal.source)
    && (meal.items.length > 0 || (!!meal.photo && meal.source !== 'voice')) && now - Date.parse(meal.at) <= MAX_AGE_MS;
}

// Whether no further check may be started today.
function usedUp(checks, counter, now) {
  if (!allowed(counter, 'helium', now)) return true;
  return nextReset(now) - now > EXPIRING_MS
    && checks.filter((at) => pacificDay(at) === pacificDay(now)).length >= CHECKS_PER_DAY;
}

/**
 * Where the values of a meal come from, as the list, the meal and the report for an AI say it:
 * 'quick' (estimated once), 'checked' (by the larger model), 'adjusted' (by the person), or 'hand' (entered by hand),
 * 'prepared' (cooked ahead), 'shared' (from somebody else), 'planned' (from the week), 'table' (exact amounts, without
 * the AI). Null without values.
 * @returns {'quick' | 'checked' | 'adjusted' | 'hand' | 'prepared' | 'shared' | 'planned' | 'table' | null}
 */
export function originOf(meal) {
  if (meal.state === 'waiting' || !meal.items.length) return null;
  if (meal.source === 'hand') return 'hand';
  // A name typed by hand changes no value.
  if (meal.byHand && !meal.nameOnly) return 'adjusted';
  if (meal.source === 'prepared') return 'prepared';
  if (meal.source === 'shared') return 'shared';
  if (meal.source === 'planned') return 'planned';
  if (meal.exact) return 'table';
  return meal.state === 'checked' ? 'checked' : 'quick';
}

/**
 * What can be said about the check of a meal with ingredients that nothing else is being asked about, without promising
 * what will not happen:
 * 'checked'; 'changed' (checked, then changed by hand); 'hand' (changed by hand, so not checked); 'running' (asked
 * right now); 'due' (will be checked); 'later' (another day); 'quick' (an estimate that stays one as things are);
 * null where there is nothing to check.
 * @param {object} meal
 * @param {object} state
 * @param {number} state.now
 * @param {boolean} state.possible the AI is on and Google has not refused it
 * @param {{ check: object | null, checks: number[], gone?: string[] }} state.background
 * @param {object | null} [state.counter] of quota.js
 * @returns {'checked' | 'changed' | 'hand' | 'running' | 'due' | 'later' | 'quick' | null}
 */
export function checkState(meal, { now, possible, background, counter = null }) {
  if (meal.exact || UNCHECKABLE.includes(meal.source)) return null;
  const adjusted = meal.byHand && !meal.nameOnly;
  if (meal.state === 'checked') return adjusted ? 'changed' : 'checked';
  if (meal.state !== 'estimated') return null;
  if (adjusted) return 'hand';
  const gone = background.gone ?? [];
  if (!needsCheck(meal, now) || !possible || gone.includes(MODELS.helium)) {
    return 'quick';
  }
  const job = background.check;
  if (job?.requests.some((request) => request.result === null)
    && job.snapshot.some((was) => was.id === meal.id && was.print === print(meal))) return 'running';
  if (job || !usedUp(background.checks, counter, now)) return 'due';
  return needsCheck(meal, nextReset(now)) ? 'later' : 'quick';
}

// What a check is likely to gain: unsure ingredients before pictures before many calories.
const gain = (meal) => (!meal.items.length || meal.items.some((item) => item.unsure) ? 4 : 0)
  + (meal.photo ? 2 : 0) + (sums(meal.items, meal.portion).kcal >= BIG_KCAL ? 1 : 0);

/**
 * The order of checking: meals that have waited a day, the oldest first; then what gains most, newest first among
 * equals. As only MAX_MEALS go into one check, nothing is passed over for longer than a day this way.
 */
export function checkOrder(meals, now) {
  const age = (meal) => now - Date.parse(meal.at);
  const waited = (meal) => age(meal) >= WAITED_MS;
  return [...meals].sort((a, b) => waited(b) - waited(a)
    || (waited(a) ? age(b) - age(a) : gain(b) - gain(a) || age(a) - age(b)));
}

/**
 * The meals to check now, in the order of checkOrder(), or null: everything unchecked, as soon as possible, so that the answer is
 * there when the app is opened the next time.
 * @param {object} state
 * @param {object[]} state.meals
 * @param {number} state.now
 * @param {number[]} state.checks when the earlier checks of this quota day were started (their first request)
 * @param {{ id: string, print: string, at: number }[]} [state.tried] what was sent, from snapshot(), and when
 * @param {object | null} state.job the check job under way
 * @param {object | null} [state.counter] of quota.js
 * @param {number | null} state.lastChange when a meal was last added or changed
 * @param {number | null} [state.overload] when a check last brought nothing as Google was overloaded
 * @param {boolean} [state.opened] the app was just opened or is back online, or a quick estimate has just arrived: what
 *   is there does not wait
 * @param {boolean} [state.leaving] the app is being left: at once, and only meals without picture, which fit into a
 *   keepalive request
 */
export function checkDue({
  meals, now, checks, tried = [], job, counter = null, lastChange, overload = null, opened = false, leaving = false,
}) {
  if (job || usedUp(checks, counter, now)) return null;
  if (overload && now - overload < OVERLOAD_PAUSE_MS) return null;
  if (!opened && !leaving && lastChange && now - lastChange < QUIET_MS) return null;
  const recent = tried.filter(({ at }) => now - at < RETRY_MS);
  const sent = (meal) => recent.some((was) => was.id === meal.id && was.print === print(meal));
  const due = meals.filter((meal) => needsCheck(meal, now) && !(leaving && meal.photo) && !sent(meal));
  return due.length ? checkOrder(due, now).slice(0, MAX_MEALS) : null;
}

// Tells a changed meal from the one sent, without keeping it twice.
function print({ name, input, items, portion }) {
  const text = JSON.stringify([name, input, portion, items.map((item) =>
    [item.name, item.grams, item.kcal100, item.protein100, item.carbs100, item.fat100])]);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return `${text.length}.${hash}`;
}

/**
 * Those of the meals whose pictures fit into one request together, in their order; the others wait for the next check.
 * @param {{ images: string[] }[]} meals pictures as base64
 */
export function fitting(meals) {
  let size = 0;
  return meals.filter(({ images }) => {
    const own = images.reduce((sum, image) => sum + image.length, 0);
    if (size + own > MAX_IMAGE_CHARS) return false;
    size += own;
    return true;
  });
}

/** What the job remembers of the meals sent. The ref of a meal in the request is its index here plus 1. */
export function snapshot(meals) {
  return meals.map((meal) => ({ id: meal.id, print: print(meal) }));
}

const wordSet = (name) => new Set(normalize(name).split(' '));
const within = (words, others) => [...words].every((word) => others.has(word));

// The check may name a pack shorter or longer, mostly without or with its brand: the ingredient it then stands for gives
// its name back. Only where one name has all the words of the other, and only one pack and one answer fit each other.
function packNames(items, raw) {
  const answered = new Set(raw.map((entry) => normalize(entry.name)));
  const known = new Set(items.map((item) => normalize(item.name)));
  const packs = items.filter((item) => item.from === 'label' && !answered.has(normalize(item.name)));
  const fits = raw.map((entry) => (known.has(normalize(entry.name)) ? [] : packs.filter((pack) => {
    const [a, b] = [wordSet(entry.name), wordSet(pack.name)];
    return within(a, b) || within(b, a);
  })));
  return raw.map((entry, i) => {
    const [pack, more] = fits[i];
    return pack && !more && fits.filter((list) => list.includes(pack)).length === 1
      ? { ...entry, name: pack.name } : entry;
  });
}

const names = (items) => JSON.stringify(items.map((item) => item.name.toLowerCase()).sort());

/**
 * Takes the answer over. Meals deleted, changed (by hand or otherwise) or already checked since they were sent are
 * skipped. So is an answer with an unusable ingredient: the meal stays 'estimated', because a 'checked' one counts as
 * confirmed and is remembered for the same input; a later check may try again.
 * @param {object[]} meals
 * @param {{ id: string, print: string, seen?: boolean }[]} sent from snapshot(); `seen`: its pictures went along
 * @param {{ ref: number, name?: string, items: object[], reason: string }[]} checks from readChecks(); the name is taken
 *   over where ingredients were added or removed and nobody has named the meal
 * @param {(raw: object) => object} resolve a raw ingredient to an Item (resolveItem)
 * @param {object} [sources] of resolveItem(), to tell which ingredient a text means
 * @returns {{ updates: object[], silent: number, visible: number }}
 */
export function applyChecks(meals, sent, checks, resolve, sources = {}) {
  const result = { updates: [], silent: 0, visible: 0 };
  for (const { ref, name, items: raw, reason } of checks) {
    const was = sent[ref - 1];
    const meal = was && meals.find((m) => m.id === was.id);
    if (!meal || meal.byHand || meal.state !== 'estimated' || print(meal) !== was.print) continue;
    // The same amount of the same thing keeps its grams where no weight is known: another guess is no correction. Grams
    // estimated from the picture count, by this check or before it; so does a weight read from a pack, the one read now
    // or else the one read before. Grams or millilitres the person named stay.
    const said = weightNamed(meal.input, sources);
    const items = packNames(meal.items, raw).map(({ label, weighed, seen, ...entry }) => {
      const alike = (item) => normalize(item.name) === normalize(entry.name);
      // „Wie sonst“ is what this person has: the check does not guess over it.
      const usual = meal.items.find((item) => item.usual && alike(item));
      if (usual) entry = { ...entry, count: undefined, unit: undefined };
      const piece = usual ? -1 : said(entry);
      const named = piece < 0 ? undefined : meal.items.find((item) => said(item) === piece);
      if (named) entry = { ...entry, grams: named.grams, count: undefined, unit: undefined };
      const same = entry.unit && meal.items.find((item) => item.unit === entry.unit && item.count === entry.count
        && alike(item));
      // Only where pictures went along can anything have been seen or read from a pack.
      const read = !!(label && was.seen);
      const printed = !usual && !named && !!(weighed && was.seen) && printable(entry);
      const looked = !usual && !named && !!(seen && was.seen);
      const perUnit = (mark) => !usual && !printed && entry.unit
        && meal.items.find((item) => item[mark] && item.unit === entry.unit && alike(item));
      const packWeight = perUnit('weighed');
      const seenBefore = !looked && perUnit('seen');
      const scaled = (old) => tenth(old.grams / old.count * entry.count);
      let weight = (usual ?? same) && { grams: (usual ?? same).grams };
      if (printed) weight = { weighed: true };
      else if (packWeight) weight = { grams: scaled(packWeight), weighed: true };
      else if (looked) weight = { seen: true };
      else if (seenBefore) weight = { grams: scaled(seenBefore), seen: true };
      const resolved = resolve({ ...entry, ...weight, ...(read && { label }) });
      const item = usual ? { ...resolved, assumed: true, usual: true } : resolved;
      // What was read from a pack before stays, unless the check read it again.
      const packed = !read && item.from !== 'mine' && meal.items.find((old) => old.from === 'label' && alike(old));
      if (!packed) return item;
      const { unsure, ...rest } = item;
      const { kcal100, protein100, carbs100, fat100 } = packed;
      return { ...rest, kcal100, protein100, carbs100, fat100, from: 'label' };
    });
    if (!items.length || items.some((item) => item.unsure)) continue;
    const before = sums(meal.items).kcal;
    const change = Math.abs(sums(items).kcal - before);
    const silent = change === 0 || change * 100 < before * VISIBLE_PERCENT - FLOAT_SLACK;
    const { review, ...rest } = meal;
    result.updates.push({
      ...rest, items, state: 'checked',
      // Other ingredients may make the name wrong.
      ...(name && !meal.named && names(items) !== names(meal.items) && { name }),
      // After a visible change the old assumption no longer holds; „Rückgängig“ brings it back.
      ...(!silent && {
        assumption: reason,
        review: { before: { name: meal.name, items: meal.items, portion: meal.portion, assumption: meal.assumption }, reason },
      }),
    });
    result[silent ? 'silent' : 'visible'] += 1;
  }
  return result;
}

/** „Rückgängig“: the values from before the check, from now on the user's own. */
export function undoReview(meal) {
  if (!meal.review) return meal;
  const { review, ...rest } = meal;
  delete rest.nameOnly;
  return { ...rest, ...review.before, byHand: true };
}

/** The visible change is seen and kept. */
export function confirmReview(meal) {
  const { review, ...rest } = meal;
  return rest;
}
