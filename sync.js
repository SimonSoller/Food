// What another open tab has stored, taken into the state of this one. A record or value that is the same stays the
// same object: a request under way and „Rückgängig“ tell by that whether something has changed.

const sorted = (value) => (value && typeof value === 'object' && !Array.isArray(value)
  ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
const same = (a, b) => JSON.stringify(a, (_, value) => sorted(value)) === JSON.stringify(b, (_, value) => sorted(value));

// Lists of records, each with its id; their order in the database is another than the one here.
function records(current, stored) {
  const known = new Map(current.map((record) => [record.id, record]));
  const merged = stored.map((record) => (same(known.get(record.id), record) ? known.get(record.id) : record));
  const kept = new Set(merged);
  return merged.length === current.length && current.every((record) => kept.has(record)) ? current : merged;
}

/**
 * What of `stored` differs from `current`; `lists` names the values that are lists of records.
 * @param {object} current
 * @param {object} stored
 * @param {string[]} lists
 * @returns {object} only what is to be taken over
 */
export function changes(current, stored, lists) {
  const found = Object.entries(stored).map(([name, value]) => {
    if (lists.includes(name)) return [name, records(current[name], value)];
    return [name, same(current[name], value) ? current[name] : value];
  });
  return Object.fromEntries(found.filter(([name, value]) => value !== current[name]));
}
