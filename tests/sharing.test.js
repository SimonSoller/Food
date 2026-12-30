// The message of „Teilen“: what is written is read back, also after a messenger has had it, and nothing foreign gets in.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeBackup, readBackup } from '../backup.js';
import { needsCheck, originOf } from '../check.js';
import { cook, eat } from '../prepared.js';
import { readShared, shareName, writeShared } from '../sharing.js';

const item = (name, grams, kcal100, protein100, carbs100, fat100) => ({ name, grams, kcal100, protein100, carbs100, fat100 });
const stew = {
  name: 'Testeintopf',
  portions: 2,
  cookedAt: '2027-01-03',
  items: [item('Nudeln, gekocht', 200, 146, 5, 29, 0.6), item('Soße (Sorte 2): mild, 30 %', 37.5, 99.9, 3.5, 4, 1.25),
    item('Wunderpulver', 5, null, null, null, null)],
};
const text = writeShared(stew);
const expected = {
  name: 'Testeintopf', portions: 2, cookedAt: '2027-01-03',
  items: [
    { ...stew.items[0], from: 'shared' },
    { ...stew.items[1], kcal100: 99.9, fat100: 1.3, from: 'shared' },
    { ...stew.items[2], from: 'shared', unsure: true },
  ],
};

test('the message is readable text with a fixed first and last line', () => {
  assert.equal(writeShared({ name: 'Testeintopf', items: [stew.items[0]], portions: 2, cookedAt: '2027-01-03' }), [
    'Essen aus Food: Testeintopf',
    '1 Portion: 292 kcal, 10 g Eiweiß',
    '2 Portionen, gekocht am 03.01.2027',
    '1 Zutat für 1 Portion (in Klammern je 100 g: kcal, Eiweiß, Kohlenhydrate, Fett):',
    '• Nudeln, gekocht: 200 g (146 | 5 | 29 | 0,6)',
    'Zum Eintragen ganz kopieren und in Food bei „Was hast du gegessen?“ einfügen.',
  ].join('\n'));
  // A meal: one portion and no day; unknown sums are said so.
  assert.doesNotMatch(writeShared({ name: 'Brot', items: [stew.items[0]] }), /gekocht am|Portionen/);
  assert.match(text, /1 Portion: \? kcal, \? g Eiweiß/);
});

test('what was written is read back', () => {
  assert.deepEqual(readShared(text), { shared: expected });
  for (const portions of [0.125, 1, 1.5, 3.875, 1.3]) {
    const read = readShared(writeShared({ ...stew, portions })).shared;
    assert.equal(read.portions, portions);
  }
  const meal = readShared(writeShared({ name: 'Brot: 2 Scheiben (dunkel), 1 Portion', items: [item('1,5 % Milch', 100, 47, 3.4, 4.9, 1.5)] }));
  assert.equal(meal.shared.name, 'Brot: 2 Scheiben (dunkel), 1 Portion');
  assert.equal(meal.shared.items[0].name, '1,5 % Milch');
  assert.deepEqual([meal.shared.portions, meal.shared.cookedAt], [1, null]);
});

test('it survives what a messenger does to it', () => {
  const variants = {
    'no line breaks': text.replace(/\n/g, ' '),
    'no line breaks and no bullets': text.replace(/•/g, '').replace(/\n/g, ' '),
    'other bullets and spaces': text.replace(/•/g, '-').replace(/ /g, '\u00a0 '),
    'asterisks and Windows breaks': text.replace(/•/g, '*').replace(/\n/g, '\r\n'),
    'a prefix and text around it': `[03.01.27, 12:00] Alex: ${text}\nGuten Hunger!`,
    'text before it': `Hier das Rezept:\n\n${text}`,
    'quoted': text.split('\n').map((line) => `> ${line}`).join('\n'),
    'other quotes': text.replace('„', '"').replace('“', '"'),
    'unseen characters': text.replace(/:/g, ':\u200b'),
  };
  for (const [name, variant] of Object.entries(variants)) assert.deepEqual(readShared(variant), { shared: expected }, name);
});

test('what is no shared message is none', () => {
  for (const other of ['', '2 Eier und ein Brot', 'Essen aus Food', 'Zutaten: 200 g Mehl', undefined, null]) {
    assert.equal(readShared(other), null);
  }
});

test('a damaged message is refused as a whole', () => {
  const lines = text.split('\n');
  const damaged = {
    'the end is missing': lines.slice(0, -1).join('\n'),
    'cut in the middle': text.slice(0, 250),
    'the start is missing': lines.slice(2).join('\n'),
    'a line is missing': lines.filter((_, i) => i !== 5).join('\n'),
    'a line is damaged': text.replace('200 g (146 |', '200 (146 |'),
    'a line without its bracket': text.replace('| 0,6)', ''),
    'a foreign line': text.replace('Zum Eintragen', 'und Salz\nZum Eintragen'),
    'too many grams': text.replace('200 g', '200000 g'),
    'a value out of range': text.replace('(146 |', '(99999 |'),
    'a negative value': text.replace('(146 |', '(-5 |'),
    'no number': text.replace('200 g', '2.0.0 g'),
    'no day': text.replace('03.01.2027', '31.02.2027'),
    'no portions': text.replace('2 Portionen', '0 Portionen'),
    'no name': text.replace('Essen aus Food: Testeintopf', 'Essen aus Food:'),
    'a name too long': text.replace('Testeintopf', 'x'.repeat(400)),
    'too long': `${text}${' '.repeat(30_000)}`,
    'no ingredient': writeShared({ name: 'Leer', items: [] }),
    'too many ingredients': writeShared({ name: 'Viel', items: Array.from({ length: 201 }, () => stew.items[0]) }),
  };
  for (const [name, variant] of Object.entries(damaged)) assert.deepEqual(readShared(variant), { error: true }, name);
});

test('foreign text stays text, and nothing but the known fields comes out', () => {
  const read = readShared(writeShared({
    name: '<img src=x onerror=alert(1)> __proto__', items: [{ ...stew.items[0], name: 'a|b\nc', id: 'x', key: 'y' }],
  })).shared;
  assert.equal(read.name, '<img src=x onerror=alert(1)> __proto__');
  assert.equal(read.items[0].name, 'a/b c');
  assert.deepEqual(Object.keys(read.items[0]).sort(), ['carbs100', 'fat100', 'from', 'grams', 'kcal100', 'name', 'protein100']);
  assert.deepEqual(Object.keys(read).sort(), ['cookedAt', 'items', 'name', 'portions']);
});

test('a long run of the same characters is read fast', () => {
  const start = Date.now();
  readShared(`Essen aus Food: ${'1 Portion: '.repeat(1800)}`);
  readShared(`${text.slice(0, -80)}${':1 g ('.repeat(3000)}Zum Eintragen ganz kopieren`);
  readShared(`${'>'.repeat(19_000)}Essen aus Food:`);
  assert.ok(Date.now() - start < 2000);
});

test('a meal that is called by what was typed is named by its ingredients', () => {
  const items = [{ name: 'Brot' }, { name: 'Käse' }];
  assert.equal(shareName({ name: 'mein geheimer Satz', input: 'mein geheimer Satz', items }), 'Brot, Käse');
  assert.equal(shareName({ name: 'Foto', input: '', items }), 'Brot, Käse');
  assert.equal(shareName({ name: 'Brotzeit', input: 'mein geheimer Satz', items }), 'Brotzeit');
  assert.equal(shareName({ name: 'Foto', input: '', named: true, items }), 'Foto');
});

test('how much was cooked for others is kept, also in a backup', () => {
  const now = new Date('2027-01-05T12:00:00Z');
  const entry = cook({ id: 'd1', name: 'Testeintopf' }, { items: expected.items, portions: 3, shared: true, others: 2, now });
  assert.equal(entry.others, 2);
  const alone = cook({ id: 'd1', name: 'Testeintopf' }, { items: expected.items, now });
  assert.ok(!('others' in alone));
  const read = (prepared) => readBackup(JSON.stringify(makeBackup({ meals: [], dishes: [], prepared, profile: {} }, now))).data;
  assert.deepEqual(read([entry, alone]).prepared.map((one) => one.others), [2, undefined]);
});

test('what was shared is never checked, says where it is from and survives a backup', () => {
  const now = new Date('2027-01-05T12:00:00Z');
  const meal = {
    id: 'm1', at: now.toISOString(), source: 'shared', input: '', name: 'Testeintopf', portion: 1, items: expected.items,
    assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null,
  };
  assert.equal(needsCheck(meal, now.getTime()), false);
  assert.equal(originOf(meal), 'shared');
  assert.equal(originOf({ ...meal, byHand: true }), 'adjusted');
  const entry = { ...cook({ id: '', name: 'Testeintopf', items: expected.items }, { portions: 2, now }), given: true };
  assert.equal(eat(entry, 1, now).meal.source, 'shared');
  const backup = makeBackup({ meals: [meal], dishes: [], prepared: [entry], profile: {} }, now);
  const { data } = readBackup(JSON.stringify(backup));
  assert.equal(data.meals[0].source, 'shared');
  assert.equal(data.meals[0].items[0].from, 'shared');
  assert.equal(data.prepared[0].given, true);
});
