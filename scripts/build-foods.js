// Writes data/foods.json from the BLS Excel file, which stays outside the repository (plan.md, chapter 11):
//   node scripts/build-foods.js <BLS_4_0_Daten_2025_DE.xlsx>
// An xlsx file is a ZIP with XML inside; both are read here without packages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { normalize } from '../foods.js';
import { FOODS, TYPICAL } from './foods-list.js';

export const HEADER = {
  source: 'Auszug aus: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank, Karlsruhe. DOI 10.25826/Data20251217-134202-0',
  license: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/deed.de)',
  note: 'Auszug aus dem BLS 4.0: ausgewählte Lebensmittel, Werte gerundet, eigene Namen. Einträge mit "typical": true stehen nicht im BLS, sie haben eigene typische Werte. Die Gewichte unter "units" (Gramm je Stück, Scheibe, Portion …) sind eigene übliche Werte, nicht aus dem BLS.',
};

const COLUMNS = {
  code: /^BLS Code$/,
  title: /^Lebensmittelbezeichnung$/,
  kcal100: /^ENERCC .*\[kcal\/100g\]$/,
  protein100: /^PROT625 .*\[g\/100g\]$/,
  carbs100: /^CHO .*\[g\/100g\]$/,
  fat100: /^FAT .*\[g\/100g\]$/,
};
// "Trace" and "below the limit of detection or quantification" mean next to nothing. Anything else is no number.
const NEXT_TO_NOTHING = /^(TR|<LOD|<LOQ|<LOD or <LOQ)$/;
const END_OF_DIRECTORY = 0x06054b50;

/** @returns {(name: string) => Buffer} reads one file of the ZIP archive */
export function openZip(zip) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== END_OF_DIRECTORY) end -= 1;
  if (end < 0) throw new Error('Not a ZIP file');
  const files = new Map();
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i += 1) {
    const nameLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    files.set(name, { method: zip.readUInt16LE(at + 10), size: zip.readUInt32LE(at + 20), local: zip.readUInt32LE(at + 42) });
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return (name) => {
    const file = files.get(name);
    if (!file) throw new Error(`Missing in the file: ${name}`);
    const start = file.local + 30 + zip.readUInt16LE(file.local + 26) + zip.readUInt16LE(file.local + 28);
    const data = zip.subarray(start, start + file.size);
    return file.method === 0 ? data : inflateRawSync(data);
  };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, entity) => {
  if (entity[0] !== '#') return ENTITIES[entity] ?? all;
  return String.fromCodePoint(Number(entity[1] === 'x' ? `0${entity.slice(1)}` : entity.slice(1)));
});
const textOf = (xml) => decode([...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((match) => match[1]).join(''));

// The sheet unpacks to about 100 MB, so it is turned into text one row at a time.
function* rowsOf(sheet, shared) {
  let from = sheet.indexOf('<row ');
  while (from >= 0) {
    const to = sheet.indexOf('</row>', from);
    if (to < 0) return;
    const cells = new Map();
    for (const [, attributes, body = ''] of sheet.toString('utf8', from, to).matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const column = /\br="([A-Z]+)/.exec(attributes)[1];
      const type = /\bt="(\w+)"/.exec(attributes)?.[1];
      const value = /<v>([^<]*)<\/v>/.exec(body)?.[1];
      if (type === 'inlineStr') cells.set(column, textOf(body));
      else if (value !== undefined) cells.set(column, type === 's' ? shared[Number(value)] : decode(value));
    }
    yield cells;
    from = sheet.indexOf('<row ', to);
  }
}

/** @returns {Map<string, object>} BLS code → the raw cell texts of the wanted codes */
export function readRows(xlsx, codes) {
  const read = openZip(xlsx);
  const shared = [...read('xl/sharedStrings.xml').toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((match) => textOf(match[1]));
  const rows = rowsOf(read('xl/worksheets/sheet1.xml'), shared);
  const header = [...(rows.next().value ?? [])];
  const columns = Object.entries(COLUMNS).map(([field, pattern]) => {
    const found = header.filter(([, text]) => pattern.test(text));
    if (found.length !== 1) throw new Error(`Column for ${field} not found`);
    return [field, found[0][0]];
  });
  const wanted = new Set(codes);
  const result = new Map();
  for (const cells of rows) {
    const row = Object.fromEntries(columns.map(([field, column]) => [field, cells.get(column) ?? '']));
    if (wanted.has(row.code)) result.set(row.code, row);
  }
  return result;
}

/** A cell as a number of at least 0; throws if it says something else. */
export function numberOf(text) {
  const trimmed = text.trim();
  if (NEXT_TO_NOTHING.test(trimmed)) return 0;
  const value = Number(trimmed);
  if (trimmed === '' || !Number.isFinite(value) || value < 0) throw new Error(`Not a value: "${text}"`);
  return value;
}

const oneDecimal = (value) => Math.round(value * 10) / 10;

/**
 * @param {Buffer} xlsx
 * @param {[string, string, string[], string, object?][]} list rows of foods-list.js
 * @param {[string, string[], string, object, number, number, number, number][]} typical foods the BLS does not have
 */
export function buildTable(xlsx, list, typical = []) {
  const rows = readRows(xlsx, list.map(([code]) => code));
  const names = new Set();
  const claim = (name) => {
    if (names.has(normalize(name))) throw new Error(`Duplicate name: ${name}`);
    names.add(normalize(name));
  };
  // A food without weights has no units at all.
  const withUnits = (food, units) => (units && Object.keys(units).length ? { ...food, units } : food);
  const fromBls = list.map(([code, name, aliases, group, units]) => {
    const row = rows.get(code);
    if (!row) throw new Error(`Unknown BLS code ${code} (${name})`);
    claim(name);
    const value = (field) => {
      try {
        return numberOf(row[field]);
      } catch (error) {
        throw new Error(`${code} (${name}), ${field}: ${error.message}`);
      }
    };
    return withUnits({
      name,
      aliases,
      group,
      kcal100: Math.round(value('kcal100')),
      protein100: oneDecimal(value('protein100')),
      carbs100: oneDecimal(value('carbs100')),
      fat100: oneDecimal(value('fat100')),
    }, units);
  });
  const own = typical.map(([name, aliases, group, units, kcal100, protein100, carbs100, fat100]) => {
    claim(name);
    return { ...withUnits({ name, aliases, group, kcal100, protein100, carbs100, fat100 }, units), typical: true };
  });
  return { ...HEADER, foods: [...fromBls, ...own] };
}

/** JSON with one food per line, so that changes read well in a diff. */
export function formatTable({ foods, ...header }) {
  const head = Object.entries(header).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  return `{\n${head.join('\n')}\n  "foods": [\n${foods.map((food) => `    ${JSON.stringify(food)}`).join(',\n')}\n  ]\n}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = process.argv[2];
  if (!source) {
    console.error('Usage: node scripts/build-foods.js <xlsx>');
    process.exit(1);
  }
  const table = buildTable(readFileSync(source), FOODS, TYPICAL);
  const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'foods.json');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, formatTable(table));
  console.log(`${table.foods.length} foods written to data/foods.json`);
}
