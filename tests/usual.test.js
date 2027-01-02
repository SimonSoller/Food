import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, isoLocal, repeat } from '../days.js';
import { usualMeals } from '../usual.js';

// Summer time begins on 2027-03-28 and ends on 2027-10-31.
process.env.TZ = 'Europe/Berlin';

// A Wednesday.
const TODAY = '2027-03-10';
const at = (time, day = TODAY) => new Date(`${day}T${time}`);
const item = (name, grams = 200) => ({ name, grams, kcal100: 100, protein100: 10, carbs100: 5, fat100: 2, from: 'ai' });
let ids = 0;
const meal = (name, time, day, extra = {}) => ({
  id: `m${(ids += 1)}`, at: isoLocal(at(time, day)), source: 'text', input: name, name, portion: 1, items: [item(name)],
  assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null, ...extra,
});
/** One on each of the days `back` days before `today`. */
const on = (back, name, time = '08:00', extra, today = TODAY) => back.map((n) => meal(name, time, addDays(today, -n), extra));
const names = (meals, now = at('08:15'), hidden) => usualMeals(meals, now, hidden).map(({ meal: m }) => m.name);

test('four days at this time make a habit, three do not', () => {
  assert.deepEqual(names(on([1, 2, 3], 'Testquark')), []);
  assert.deepEqual(names(on([1, 2, 3, 4], 'Testquark')), ['Testquark']);
});

test('several on one day count once', () => {
  const list = [...on([1, 2, 3], 'Testquark'), ...on([1, 2, 3], 'Testquark', '09:00')];
  assert.deepEqual(names(list), []);
});

test('a third of the logged days, or of the days like today', () => {
  // 4 of 16 logged days, and of the weekdays 4 of 12.
  const others = on([5, 6, 9, 12, 13, 14, 15, 16], 'Testbrei', '20:00');
  const weekdays = on([1, 2, 7, 8], 'Testquark');
  assert.deepEqual(names([...weekdays, ...others]), ['Testquark']);
  const more = on([19, 20, 21, 22], 'Testbrei', '20:00');
  assert.deepEqual(names([...weekdays, ...others, ...more]), []);
});

test('a habit of the weekend is offered at the weekend only', () => {
  // 2027-03-13 is a Saturday.
  const saturday = '2027-03-13';
  const weekend = [6, 7, 13, 14].map((n) => meal('Testpfannkuchen', '09:00', addDays(saturday, -n)));
  const weekdays = [];
  for (let n = 1; n <= 28; n += 1) weekdays.push(meal('Testbrei', '20:00', addDays(saturday, -n)));
  const list = [...weekend, ...weekdays];
  assert.deepEqual(names(list, at('09:00', saturday)), ['Testpfannkuchen']);
  assert.deepEqual(names(list, at('09:00', '2027-03-12')), []);
});

test('only within two hours of the present time', () => {
  const list = on([1, 2, 3, 4], 'Testquark');
  assert.deepEqual(names(list, at('10:00')), ['Testquark']);
  assert.deepEqual(names(list, at('06:00')), ['Testquark']);
  assert.deepEqual(names(list, at('10:01')), []);
  assert.deepEqual(names(list, at('05:59')), []);
});

test('only the last 28 days', () => {
  assert.deepEqual(names(on([25, 26, 27, 28], 'Testquark')), ['Testquark']);
  assert.deepEqual(names(on([26, 27, 28, 29], 'Testquark')), []);
});

test('across midnight, both ways', () => {
  const late = [...on([2, 3], 'Testjoghurt', '23:40'), ...on([3, 4], 'Testjoghurt', '00:20')];
  assert.deepEqual(names(late, at('23:50')), ['Testjoghurt']);
  assert.deepEqual(names(late, at('00:30')), ['Testjoghurt']);
  // Yesterday's 23:40 and the 00:20 after it are one evening, not two.
  const pairs = [...on([2, 3], 'Testjoghurt', '23:40'), ...on([1, 2], 'Testjoghurt', '00:20')];
  assert.deepEqual(names(pairs, at('23:50')), []);
});

test('eaten shortly before midnight, it is not offered shortly after', () => {
  const list = [...on([2, 3, 4, 5], 'Testjoghurt', '23:50'), meal('Testjoghurt', '22:30', addDays(TODAY, -1))];
  assert.deepEqual(names(list, at('00:10')), []);
  assert.deepEqual(names(list.slice(0, -1), at('00:10')), ['Testjoghurt']);
});

test('the change to summer time and back does not move the time of day', () => {
  for (const today of ['2027-03-30', '2027-11-02']) {
    const list = on([1, 2, 3, 4, 5], 'Testquark', '08:00', {}, today);
    assert.deepEqual(names(list, at('10:00', today)), ['Testquark']);
    assert.deepEqual(names(list, at('06:00', today)), ['Testquark']);
    assert.deepEqual(names(list, at('10:01', today)), []);
    assert.deepEqual(names(list, at('05:59', today)), []);
  }
});

test('copies made with „nochmal“ count, and the newest gives the ingredients and the portion', () => {
  const [first] = on([4], 'Testquark');
  const copies = [3, 2, 1].map((n) => repeat(first, at('08:00', addDays(TODAY, -n))));
  copies[2].portion = 1.5;
  const [offer] = usualMeals([first, ...copies], at('08:15'));
  assert.equal(offer.meal.id, copies[2].id);
  assert.equal(offer.meal.portion, 1.5);
  assert.equal(offer.days, 4);
});

test('the same ingredients make a habit, whatever the name, grams, values, order or repeats', () => {
  const list = on([1, 2, 3, 4], 'Testquark', '08:00', { items: [item('Testquark'), item('Testbanane')] });
  list[0] = { ...list[0], name: 'Frühstück', items: [item('testbanane', 90), item('Testquark', 250)] };
  list[1] = { ...list[1], items: [{ ...item('Testquark'), kcal100: 70 }, item('Testbanane'), item('Testbanane', 40)] };
  const [offer] = usualMeals(list, at('08:15'));
  assert.equal(offer.days, 4);
  assert.equal(offer.meal.id, list[0].id);
});

test('one ingredient more or less is another meal', () => {
  const list = on([1, 2, 3, 4], 'Testquark');
  list[0] = { ...list[0], items: [item('Testquark'), item('Testbanane')] };
  assert.deepEqual(names(list), []);
  list[0] = { ...list[0], items: [item('Testbanane')] };
  assert.deepEqual(names(list), []);
});

test('entered today or hidden counts for the same ingredients in any amount', () => {
  const list = on([1, 2, 3, 4], 'Testquark', '12:00');
  const other = meal('Mittag', '07:00', TODAY, { items: [item('Testquark', 90)] });
  assert.deepEqual(names([...list, other], at('12:00')), []);
  const old = meal('Alt', '18:00', addDays(TODAY, -40), { items: [item('Testquark', 90)] });
  assert.deepEqual(names([...list, old], at('12:00'), [old.id]), []);
});

test('after a usual entry the other habit stays, after an unusual or waiting one nothing', () => {
  const history = [...on([1, 2, 3, 4], 'Testmüsli', '08:00'), ...on([1, 2, 3, 4], 'Testkaffee', '08:30')];
  const eaten = meal('Testmüsli', '08:00', TODAY, { items: [item('Testmüsli', 60)] });
  assert.deepEqual(names([...history, eaten], at('08:10')), ['Testkaffee']);
  assert.deepEqual(names([...history, eaten, meal('Testkuchen', '08:05', TODAY)], at('08:10')), []);
  for (const extra of [{ state: 'waiting', items: [] }, { state: 'waiting' }, { items: [] }]) {
    const recent = { ...eaten, ...extra };
    assert.deepEqual(names([...history, recent], at('08:10')), [], JSON.stringify(extra));
  }
});

test('a usual entry is judged by its own time of day', () => {
  // The early one is more than two hours before the present time.
  const history = [...on([1, 2, 3, 4], 'Testtee', '07:00'), ...on([1, 2, 3, 4], 'Testkaffee', '09:30')];
  assert.deepEqual(names([...history, meal('Testtee', '08:30', TODAY)], at('09:45')), ['Testkaffee']);
  assert.deepEqual(names([...history, meal('Testtee', '12:00', TODAY)], at('12:10')), []);
});

test('a deleted meal no longer counts', () => {
  assert.deepEqual(names(on([1, 2, 3, 4], 'Testquark').slice(1)), []);
});

test('waiting meals, those without ingredients, prepared and shared food do not count', () => {
  for (const extra of [{ state: 'waiting' }, { items: [] }, { source: 'prepared' }, { source: 'shared' }]) {
    assert.deepEqual(names(on([1, 2, 3, 4], 'Testeintopf', '08:00', extra)), []);
  }
});

test('not what is entered today already', () => {
  const list = on([1, 2, 3, 4], 'Testquark', '12:00');
  assert.deepEqual(names([...list, meal('Testquark', '07:00', TODAY)], at('12:00')), []);
  assert.deepEqual(names([...list, meal('Testbrei', '07:00', TODAY)], at('12:00')), ['Testquark']);
});

test('nothing for 90 minutes after another entry, a waiting one too', () => {
  const list = on([1, 2, 3, 4], 'Testquark');
  const coffee = meal('Testkaffee', '07:00', TODAY, { state: 'waiting', items: [] });
  assert.deepEqual(names([...list, coffee], at('08:29')), []);
  assert.deepEqual(names([...list, coffee], at('08:30')), ['Testquark']);
});

test('at most two, the most usual first, then the one eaten last', () => {
  const list = [
    ...on([1, 2, 3, 4], 'Testbrot'), ...on([1, 2, 3, 4, 5], 'Testquark'), ...on([2, 3, 4, 5], 'Testei'),
  ];
  assert.deepEqual(names(list), ['Testquark', 'Testbrot']);
});

test('what is hidden stays away with everything the same, and the next one moves up', () => {
  const quark = on([1, 2, 3, 4, 5], 'Testquark');
  const list = [...quark, ...on([1, 2, 3, 4], 'Testbrot'), ...on([2, 3, 4, 5], 'Testei')];
  assert.deepEqual(names(list, at('08:15'), [quark[3].id]), ['Testbrot', 'Testei']);
});

test('the meals are left as they are', () => {
  const list = on([1, 2, 3, 4], 'Testquark');
  const before = JSON.stringify(list);
  usualMeals(list, at('08:15'));
  assert.equal(JSON.stringify(list), before);
});

test('what today’s plan offers by the same name is not offered here', () => {
  const list = on([1, 2, 3, 4], 'Testquark');
  assert.deepEqual(usualMeals(list, at('08:15'), [], ['testquark']), []);
  assert.deepEqual(usualMeals(list, at('08:15'), [], ['Testbrot']).length, 1);
});
