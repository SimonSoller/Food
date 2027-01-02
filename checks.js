// Checks for what comes from outside: the backup file, the profile and a week file. Everything read is rebuilt from
// the known fields, so that nothing else gets in or out.
// A check is (value, path, fail) → clean value. On a wrong value it calls fail(path) and still returns something
// usable: reading a file refuses it then, while writing one and loading what is stored carry on with it.
import { normalize } from './foods.js';
import { MAX_COUNT as MAX_UNITS, UNITS } from './units.js';

export const MAX_LIST = 5_000;
export const MAX_PARTS = 200;
export const MAX_ID = 100;
export const MAX_NAME = 300;
export const MAX_TEXT = 5_000;
export const MAX_GRAMS = 100_000;
export const MAX_PER_100G = 10_000;

export const ignore = () => {};
export const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
// Keys like __proto__ or constructor would reach into the object itself.
export const isSafeKey = (key) => key !== '' && key.length <= MAX_NAME && !(key in Object.prototype) && key !== 'prototype';

export const bad = (fail, path, fallback) => {
  fail(path);
  return fallback;
};

export const text = (max) => (value, path, fail) => {
  if (typeof value !== 'string') return bad(fail, path, '');
  return value.length > max ? bad(fail, path, value.slice(0, max)) : value;
};

// A text that says something.
export const filled = (max) => (value, path, fail) => {
  const clean = text(max)(value, path, fail);
  return normalize(clean) ? clean : bad(fail, path, '');
};

export const number = (min, max, fallback = min) => (value, path, fail) => {
  if (!Number.isFinite(value)) return bad(fail, path, fallback);
  return value < min || value > max ? bad(fail, path, Math.min(Math.max(value, min), max)) : value;
};

// null and missing both mean unknown.
export const nullable = (min, max) => (value, path, fail) => {
  if (value === null || value === undefined) return null;
  return Number.isFinite(value) && value >= min && value <= max ? value : bad(fail, path, null);
};

export const boolean = (value, path, fail) => (typeof value === 'boolean' ? value : bad(fail, path, false));

export const oneOf = (values, fallback = values[0]) => (value, path, fail) => (values.includes(value) ? value : bad(fail, path, fallback));

export const isDay = (value) => /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value))
  && new Date(value).toISOString().startsWith(value);

export const day = (value, path, fail) => (typeof value === 'string' && isDay(value) ? value : bad(fail, path, '1970-01-01'));

export const id = (value, path, fail) => (typeof value === 'string' && value.length <= MAX_ID && isSafeKey(value) ? value : bad(fail, path, ''));

export const list = (check, max) => (value, path, fail) => {
  if (!Array.isArray(value)) return bad(fail, path, []);
  if (value.length > max) fail(path);
  return value.slice(0, max).map((entry, i) => check(entry, `${path}[${i + 1}]`, fail));
};

// May be left out, then `fallback()` stands in; undefined leaves the field out.
export const optional = (check, fallback = () => undefined) => (value, path, fail) => (value === undefined ? fallback() : check(value, path, fail));

export const record = (fields) => (value, path, fail) => {
  // One report for something that is no object at all, not one more for each of its fields.
  const report = isRecord(value) ? fail : ignore;
  if (!isRecord(value)) fail(path);
  const source = isRecord(value) ? value : {};
  const clean = {};
  for (const [key, check] of Object.entries(fields)) {
    const result = check(Object.hasOwn(source, key) ? source[key] : undefined, path ? `${path}.${key}` : key, report);
    if (result !== undefined) clean[key] = result;
  }
  return clean;
};

// An object used as a map; entries that do not pass `keep` are left out.
export const map = (check, keep = () => true) => (value, path, fail) => {
  if (!isRecord(value)) return bad(fail, path, {});
  const entries = Object.entries(value);
  if (entries.length > MAX_LIST) fail(path);
  return Object.fromEntries(entries.slice(0, MAX_LIST)
    .filter(([key]) => isSafeKey(key))
    .map(([key, entry]) => [key, check(entry, `${path}.${key.slice(0, 40)}`, fail)])
    .filter(([, entry]) => keep(entry)));
};

// Only `true` is stored for these marks.
export const mark = (value, path, fail) => (boolean(value ?? false, path, fail) || undefined);

// May be left out or null, and then is not there.
export const maybe = (check) => (value, path, fail) => (value === null || value === undefined ? undefined : check(value, path, fail));
// Above nothing and at most `max`.
export const above = (max) => (value, path, fail) => (Number.isFinite(value) && value > 0 && value <= max
  ? value : bad(fail, path, undefined));

export const item = record({
  name: text(MAX_NAME),
  grams: number(0, MAX_GRAMS),
  kcal100: nullable(0, MAX_PER_100G),
  protein100: nullable(0, MAX_PER_100G),
  carbs100: nullable(0, MAX_PER_100G),
  fat100: nullable(0, MAX_PER_100G),
  from: oneOf(['hand', 'table', 'ai', 'mine', 'label', 'shared']),
  unsure: mark,
  assumed: maybe((value, path, fail) => (typeof value === 'boolean' ? value : bad(fail, path, undefined))),
  usual: mark,
  weighed: mark,
  seen: mark,
  count: maybe(above(MAX_UNITS)),
  unit: maybe((value, path, fail) => (UNITS.includes(value) ? value : bad(fail, path, undefined))),
});
export const items = list(item, MAX_PARTS);

/** One ingredient from outside, rebuilt from the known fields; null if anything in it is wrong. */
export function readItem(raw) {
  let ok = true;
  const clean = item(raw, '', () => { ok = false; });
  return ok ? clean : null;
}
