import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { buildTable, formatTable, numberOf, openZip, HEADER } from '../scripts/build-foods.js';

// A ZIP as far as the builder reads it: local headers, central directory, end record; no checksums.
function zip(files) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    central.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const HEADINGS = [
  'BLS Code', 'Lebensmittelbezeichnung', 'ENERCC Energie (Kilokalorien) [kcal/100g]', 'ENERCC Datenherkunft',
  'PROT625 Protein (Nx6,25) [g/100g]', 'FAT Fett [g/100g]', 'CHO Kohlenhydrate, verfügbar [g/100g]',
];

// Invented rows. Text cells go to the shared strings, numbers stay in the sheet.
function xlsx(rows, headings = HEADINGS) {
  const strings = [];
  const cell = (value, column, row) => {
    const ref = `${'ABCDEFG'[column]}${row}`;
    if (value === null) return `<c r="${ref}" s="1"/>`;
    if (typeof value === 'number') return `<c r="${ref}"><v>${value}</v></c>`;
    strings.push(value.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
    return `<c r="${ref}" t="s"><v>${strings.length - 1}</v></c>`;
  };
  const sheet = [headings, ...rows]
    .map((row, i) => `<row r="${i + 1}">${row.map((value, column) => cell(value, column, i + 1)).join('')}</row>`)
    .join('');
  return zip({
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${sheet}</sheetData></worksheet>`,
    'xl/sharedStrings.xml': `<sst>${strings.map((text) => `<si><t>${text}</t></si>`).join('')}</sst>`,
  });
}

const ROWS = [
  ['X000001', 'Erfundener Brei <roh> & fein', 101.5, 'egal', 3.25, 'TR', 12.04],
  ['X000002', 'Erfundene Frucht', 50, 'egal', '<LOD', '<LOD or <LOQ', 11],
  ['X000003', 'Ohne Wert', 80, 'egal', '-', 1, 1],
];
const LIST = [
  ['X000002', 'Frucht', ['Obstding'], 'side'],
  ['X000001', 'Brei', [], 'side'],
];

test('the ZIP reader returns the files and fails on a missing one', () => {
  const read = openZip(zip({ 'a.txt': 'hallo' }));
  assert.equal(read('a.txt').toString(), 'hallo');
  assert.throws(() => read('b.txt'), /Missing/);
  assert.throws(() => openZip(Buffer.from('no zip at all, just some text')), /ZIP/);
});

test('builds rounded foods in list order, columns found by their heading', () => {
  const table = buildTable(xlsx(ROWS), LIST);
  assert.equal(table.source, HEADER.source);
  assert.deepEqual(table.foods, [
    { name: 'Frucht', aliases: ['Obstding'], group: 'side', kcal100: 50, protein100: 0, carbs100: 11, fat100: 0 },
    { name: 'Brei', aliases: [], group: 'side', kcal100: 102, protein100: 3.3, carbs100: 12, fat100: 0 },
  ]);
});

test('fails loudly: unknown code, duplicate name, missing value, missing column', () => {
  const file = xlsx(ROWS);
  assert.throws(() => buildTable(file, [['X999999', 'Nichts', [], 'side']]), /Unknown BLS code X999999/);
  assert.throws(() => buildTable(file, [...LIST, ['X000001', 'brei', [], 'side']]), /Duplicate name/);
  assert.throws(() => buildTable(file, [['X000003', 'Lücke', [], 'side']]), /protein100: Not a value/);
  assert.throws(() => buildTable(xlsx(ROWS, HEADINGS.map((h) => h.replace('PROT625', 'PROT'))), LIST), /protein100 not found/);
});

test('only trace and below-detection texts count as zero', () => {
  for (const text of ['TR', '<LOD', '<LOQ', '<LOD or <LOQ']) assert.equal(numberOf(text), 0);
  for (const text of ['', '-', 'n.a.', '-1', '1,5']) assert.throws(() => numberOf(text), text);
});

test('the file has one food per line and reads back the same', () => {
  const table = buildTable(xlsx(ROWS), LIST);
  const text = formatTable(table);
  assert.deepEqual(JSON.parse(text), table);
  assert.equal(text.split('\n').filter((line) => line.startsWith('    {')).length, 2);
});

test('weights are taken over where there are any, own typical values follow and are marked', () => {
  const list = [['X000002', 'Frucht', [], 'side', { Stück: 80, Portion: 80 }], ['X000001', 'Brei', [], 'side', {}]];
  const own = [['Erfundenes Pulver', ['Pülverchen'], 'protein', { EL: 10 }, 380, 75, 8, 5]];
  const { foods } = buildTable(xlsx(ROWS), list, own);
  assert.deepEqual(foods[0].units, { Stück: 80, Portion: 80 });
  assert.equal('units' in foods[1], false);
  assert.deepEqual(foods[2], {
    name: 'Erfundenes Pulver', aliases: ['Pülverchen'], group: 'protein', kcal100: 380, protein100: 75, carbs100: 8,
    fat100: 5, units: { EL: 10 }, typical: true,
  });
  assert.throws(() => buildTable(xlsx(ROWS), list, [['frucht', [], 'side', {}, 1, 0, 0, 0]]), /Duplicate name/);
});
