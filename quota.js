// The requests of one day, counted on the device (plan.md, chapter 8, "Kontingent"), and which models a quick request
// goes to. Google's day is Pacific time.

export const LIMITS = { flashLite: 18, helium: 12, hydrogen: 12 };
export const MODELS = { flashLite: 'gemini-3.5-flash-lite', helium: 'gemini-helium', hydrogen: 'gemini-4-hydrogen' };

/* Quick requests (somebody waits). Which models and how long: all here, measured values in messungen.md. */

/** Who is asked, one after the other; the first usable answer wins. */
export const QUICK_ORDER = ['flashLite', 'hydrogen', 'flashLite'];
/** So long without an answer, and the next one is asked as well. Media take a while to upload. */
export const HEDGE_MS = { text: 5000, picture: 12_000, audio: 12_000 };
/** Hydrogen is often slow: asked alone, it gets this long. Below the minute after which a job may be asked again. */
export const ALONE_TIMEOUT_MS = 55_000;

const HOUR_MS = 3_600_000;
// Midnight in Los Angeles is 07:00 UTC in summer and 08:00 UTC in winter; the clocks change at 2:00, never at midnight.
const SUMMER_OFFSET_MS = 7 * HOUR_MS;

const pacific = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
});

/** The day 'YYYY-MM-DD' in Los Angeles. @param {number} ms */
export function pacificDay(ms) {
  const parts = Object.fromEntries(pacific.formatToParts(ms).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** The next midnight in Los Angeles, when the counters start again. @param {number} ms */
export function nextReset(ms) {
  const next = new Date(Date.parse(`${pacificDay(ms)}T00:00:00Z`) + 24 * HOUR_MS);
  const day = next.toISOString().slice(0, 10);
  const summer = next.getTime() + SUMMER_OFFSET_MS;
  return pacificDay(summer) === day ? summer : summer + HOUR_MS;
}

/** The counter of today: the given one, or a fresh one. `empty` lists the models Google said are used up. */
export function current(counter, now) {
  const day = pacificDay(now);
  return counter?.day === day ? counter : { day, flashLite: 0, helium: 0, hydrogen: 0, empty: [] };
}

/** @param {keyof typeof LIMITS} kind */
export function allowed(counter, kind, now) {
  const today = current(counter, now);
  return !today.empty.includes(kind) && today[kind] < LIMITS[kind];
}

/** Counts one request. */
export function count(counter, kind, now) {
  const today = current(counter, now);
  return { ...today, [kind]: today[kind] + 1 };
}

/** Gives back a request counted on `day` that certainly never reached Google. */
export function uncount(counter, kind, day) {
  return counter?.day === day ? { ...counter, [kind]: Math.max(0, counter[kind] - 1) } : counter;
}

/** After a 429: no further request for this model until the reset. */
export function exhaust(counter, kind, now) {
  const today = current(counter, now);
  return today.empty.includes(kind) ? today : { ...today, empty: [...today.empty, kind] };
}

/** What a task sends along. @returns {'text' | 'picture' | 'audio'} */
export const inputOf = ({ images, audio }) => (audio ? 'audio' : images?.length ? 'picture' : 'text');

/**
 * The requests one try of a quick job may send, in their order: QUICK_ORDER without what is used up. With one model
 * left it is asked once; none if both are used up.
 */
export function quickModels(counter, now) {
  const left = QUICK_ORDER.filter((kind) => allowed(counter, kind, now));
  return new Set(left).size > 1 ? left : left.slice(0, 1);
}
