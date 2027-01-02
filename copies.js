// The copies kept on the device (plan.md, chapter 9): which to write and which to offer. A copy:
// {day, at, count, text, offered?}; `text` is a backup file, `count` what entries() said of it.

export const KEEP_COPIES = 3;
// Larger than this is not copied: three of them stay on the device.
export const MAX_COPY_CHARS = 20_000_000;

/** How much there is to lose. */
export const entries = ({ meals, dishes, prepared, profile, weeks = [] }) => meals.length + dishes.length + prepared.length
  + profile.weights.length + profile.foods.length + weeks.length;

// A copy of before everything was deleted or replaced on purpose.
const current = (copies, wiped) => copies.filter((copy) => copy.at > (wiped ?? 0));

/**
 * The copies to store with today's one, or null if nothing changes. At most one per day. Nothing is written over
 * good copies by a state that is empty or holds less than half as much as one of them; a copy that was offered and
 * declined no longer counts for that.
 * @param {object[]} copies
 * @param {{ day: string, at: number, count: number, text: string }} next
 * @param {number | null} wiped
 */
export function withCopy(copies, next, wiped) {
  const kept = current(copies, wiped);
  const most = Math.max(0, ...kept.filter((copy) => !copy.offered).map((copy) => copy.count));
  const write = next.count > 0 && next.text.length <= MAX_COPY_CHARS && next.count * 2 >= most
    && !kept.some((copy) => copy.day === next.day);
  if (!write) return kept.length === copies.length ? null : kept;
  return [...kept, next].sort((a, b) => b.day.localeCompare(a.day)).slice(0, KEEP_COPIES);
}

/** The copy to bring back when there is nothing: the newest that was not offered before, or null. */
export function copyToOffer(copies, wiped) {
  return current(copies, wiped).filter((copy) => !copy.offered)
    .sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
}
