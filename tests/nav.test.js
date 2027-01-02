import test from 'node:test';
import assert from 'node:assert/strict';
import { createNav, detailOf, dishPart, preparedPart, recipePart, suggestionPart, makeEntry, originOf, parentView, readEntry, showsList } from '../nav.js';

const view = (tab, detail = null) => ({ tab, detail });

// Like the browser: back() and forward() only take effect with arrive().
function setup(now) {
  const stack = [null];
  let index = 0;
  let target = null;
  const history = {
    get state() { return stack[index]; },
    replaceState(data) { stack[index] = structuredClone(data); },
    pushState(data) { stack.splice(++index, Infinity, structuredClone(data)); },
    back() { history.go(-1); },
    forward() { history.go(1); },
    go(n) { assert.equal(target, null, 'went twice'); assert.ok(n, 'would reload'); target = index + n; },
  };
  const app = { view: view('today'), scroll: 0, gone: new Set(), dialogs: 0, rendered: 0, kinds: [] };
  const nav = createNav({
    history,
    now,
    get: () => app.view,
    set: (next) => { app.view = next; },
    known: (v) => (app.gone.has(v.detail) ? { ...v, detail: null } : v),
    scroll: () => app.scroll,
    render: (scroll, kind) => { app.rendered += 1; app.kinds.push(kind); if (scroll !== null) app.scroll = scroll; },
    dismiss: () => app.dialogs > 0 && (app.dialogs -= 1) >= 0,
  });
  nav.start();
  const arrive = (to = target) => { index = to; target = null; nav.pop(stack[index]); };
  return { nav, app, arrive, history, size: () => stack.length, index: () => index, pending: () => target !== null };
}

test('one level up from a detail is the start of its tab', () => {
  assert.deepEqual(parentView(view('history', 'd')), view('history'));
  assert.deepEqual(parentView(view('history')), view('history'));
  assert.ok(showsList(view('history'), 'history'));
  assert.ok(!showsList(view('history', 'd'), 'history'));
  assert.ok(!showsList(null, 'history'));
});

test('missing and foreign history states are ignored', () => {
  const foreign = [null, undefined, 'x', {}, { view: view('ideas') }, { app: 'workout-tracker', view: view('history') },
    { app: 'food', view: { tab: 'nope', detail: null } }, { app: 'food', view: { tab: 'ideas', detail: 5 } }];
  for (const data of foreign) assert.equal(readEntry(data), null);
  assert.deepEqual(readEntry(makeEntry(view('ideas'), null, 5)), makeEntry(view('ideas'), null, 5));
});

test('switching tabs adds no history entry: back leaves the app', () => {
  const { nav, app, size } = setup();
  for (const tab of ['ideas', 'history', 'settings', 'today']) nav.tab(tab);
  assert.deepEqual([app.view, size()], [view('today'), 1]);
});

test('each tab gets its position and its open detail back', () => {
  const { nav, app, arrive } = setup();
  nav.tab('history');
  app.scroll = 300;
  nav.tab('today');
  assert.equal(app.scroll, 0, 'not seen before');
  app.scroll = 40;
  nav.tab('history');
  assert.equal(app.scroll, 300);
  nav.open({ detail: 'd' });
  app.scroll = 120;
  nav.tab('today');
  assert.equal(app.scroll, 40);
  nav.tab('history');
  assert.deepEqual([app.view, app.scroll], [view('history', 'd'), 120]);
  nav.tab('history'); // the open tab leads to its start
  assert.equal(app.view.detail, 'd', 'only once the browser has gone back');
  if (app.view.detail) nav.back(); // ignored while on the way
  assert.equal(app.view.detail, 'd');
  arrive(0);
  assert.deepEqual(app.view, view('history'));
});

test('leaving a detail goes back once and restores the scroll position', () => {
  const { nav, app, arrive, size, index } = setup();
  nav.tab('history');
  app.scroll = 300;
  nav.open({ detail: 'd' });
  assert.equal(app.scroll, 0);
  nav.back();
  nav.back(); // double tap
  arrive();
  assert.deepEqual([app.view, app.scroll], [view('history'), 300]);
  nav.tab('history'); // already at the start: to the top
  assert.deepEqual([app.scroll, size(), index()], [0, 2, 0]);
});

test('an id that no longer exists shows the start of the tab', () => {
  const { nav, app, arrive } = setup();
  nav.tab('history');
  nav.open({ detail: 'd' });
  app.scroll = 50;
  nav.tab('today');
  app.gone.add('d');
  nav.tab('history');
  assert.deepEqual([app.view, app.scroll], [view('history'), 0]);
  arrive(1);
  assert.deepEqual(app.view, view('history'));
  nav.pop({ foreign: true });
  assert.deepEqual(app.view, view('history'));
});

test('with another detail behind, the open tab replaces the entry instead of going back', () => {
  const { nav, app, pending } = setup();
  nav.tab('history');
  nav.open({ detail: 'a' });
  nav.open({ detail: 'b' });
  nav.tab('history');
  assert.ok(!pending());
  assert.deepEqual(app.view, view('history'));
});

function withDetail() {
  const s = setup();
  s.nav.tab('history');
  s.app.scroll = 10;
  s.nav.open({ detail: 'd' });
  return s;
}

test('back with an open dialog closes it and changes neither view nor history', () => {
  const { nav, app, arrive, size, index, pending } = withDetail();
  const open = app.view;
  app.dialogs = 2;
  const { rendered } = app;
  for (let i = 0; i < 2; i += 1) {
    arrive(0); // the back gesture
    assert.ok(pending());
    arrive(); // on the way to where it was
    assert.deepEqual([app.view, app.rendered, index(), size(), pending()], [open, rendered, 1, 2, false]);
  }
  nav.back();
  arrive();
  assert.deepEqual(app.view, view('history'));
});

test('a forward gesture or a foreign state with an open dialog also stays', () => {
  const { app, arrive, index } = withDetail();
  arrive(0);
  app.dialogs = 1;
  arrive(1); // forward
  arrive();
  assert.deepEqual([app.view, index()], [view('history'), 0]);
});

test('the position in the history survives a reload', () => {
  const { nav, history, app, arrive, index } = withDetail();
  nav.start();
  assert.equal(history.state.pos, 1);
  app.dialogs = 1;
  arrive(0);
  arrive();
  assert.equal(index(), 1);
});

test('after a change of screen a second tap counts as part of the first, except after the tab bar', () => {
  let time = 1000;
  const { nav, app, arrive } = setup(() => time);
  nav.tab('history');
  assert.ok(!nav.justMoved(time));
  nav.open({ detail: 'd' });
  assert.ok(nav.justMoved(1000));
  assert.ok(nav.justMoved(1349));
  assert.ok(!nav.justMoved(1350));
  time = 2000;
  nav.tab('history'); // the tab bar
  arrive(0);
  assert.deepEqual(app.view, view('history'));
  assert.ok(!nav.justMoved(time));
  nav.open({ detail: 'd' });
  time = 3000;
  nav.back(); // the view only changes once the browser has gone back
  assert.ok(!nav.justMoved(time));
  arrive(0);
  assert.ok(nav.justMoved(3200));
});

test('render learns which kind of change of screen it draws, none for the back gesture', () => {
  const { nav, app, arrive } = setup();
  const last = () => app.kinds.at(-1);
  nav.tab('history');
  assert.equal(last(), 'tab');
  nav.open({ detail: 'd' });
  assert.equal(last(), 'open');
  nav.back();
  arrive(0);
  assert.equal(last(), 'back');
  nav.open({ detail: 'd' });
  arrive(0); // the system's own
  assert.equal(last(), undefined);
});

test('back leads to another tab only from the screen opened there, while the origin exists', () => {
  const [from, to] = [view('today', 't'), view('history', 'd')];
  const entry = makeEntry(to, from, 0, 1, to);
  const all = (v) => v;
  assert.deepEqual(originOf(entry, to, all), from);
  assert.deepEqual(originOf(readEntry(entry), to, all), from, 'kept by the history');
  assert.equal(originOf(entry, view('history', 'x'), all), null, 'another screen');
  assert.equal(originOf(entry, to, (v) => ({ ...v, detail: null })), null, 'the origin is gone');
  assert.equal(originOf(makeEntry(to, from), to, all), null, 'not opened from there');
  assert.equal(originOf(null, to, all), null);
});

test('back returns to the tab a detail was opened from, with its scroll position', () => {
  const { nav, app, arrive } = setup();
  app.scroll = 200;
  nav.open({ tab: 'history', detail: 'd' });
  assert.ok(nav.returns());
  nav.tab('settings');
  assert.ok(!nav.returns());
  nav.tab('history');
  assert.ok(nav.returns(), 'the screen is back');
  nav.back();
  nav.back(); // double tap
  arrive(0);
  assert.deepEqual([app.view, app.scroll], [view('today'), 200]);
});

test('after a reload back goes one level up', () => {
  const { nav, app } = setup();
  nav.open({ tab: 'history', detail: 'd' });
  nav.start();
  assert.ok(!nav.returns());
  nav.back();
  assert.deepEqual(app.view, view('history'));
});

test('a meal below a day of the history goes up to that day', () => {
  assert.deepEqual(parentView(view('history', '2027-01-05/m-1')), view('history', '2027-01-05'));
  assert.deepEqual(parentView(view('history', '2027-01-05')), view('history'));
  assert.deepEqual(detailOf('2027-01-05'), { day: '2027-01-05' });
  assert.deepEqual(detailOf('2027-01-05/m-1'), { meal: 'm-1' });
  assert.deepEqual(detailOf('m-1'), { meal: 'm-1' });
});

test('dishes, cooking and the stock are paths, one level up at a time', () => {
  const cook = `dishes/${dishPart('d-1')}/cook`;
  assert.deepEqual(detailOf(cook), { cook: 'd-1' });
  assert.deepEqual(parentView(view('settings', cook)), view('settings', 'dishes/d:d-1'));
  assert.deepEqual(detailOf('dishes/d:d-1'), { dish: 'd-1' });
  assert.deepEqual(parentView(view('settings', 'dishes/d:d-1')), view('settings', 'dishes'));
  assert.deepEqual(detailOf('dishes'), { dishes: true });
  assert.deepEqual(parentView(view('history', '2027-01-05/m-1/d:d-1')), view('history', '2027-01-05/m-1'));
  assert.deepEqual(detailOf(dishPart('a/b')), { dish: 'a/b' });
  assert.deepEqual(detailOf(preparedPart('p-1')), { prepared: 'p-1' });
});

test('a suggestion keeps what it was made for, also when it is cooked', () => {
  const part = suggestionPart('d 1:x', { slot: 'dinner', prep: false });
  assert.deepEqual(detailOf(part), { suggestion: 'd 1:x', mode: { slot: 'dinner', prep: false } });
  const ahead = suggestionPart('d', { slot: 'lunch', prep: true });
  assert.deepEqual(detailOf(`${ahead}/cook`), { cook: 'd', mode: { slot: 'lunch', prep: true } });
  assert.deepEqual(detailOf('profile'), { page: 'profile' });
});

test('the open tab tapped again asks for the way to the top to be shown', () => {
  const { nav, app } = setup();
  nav.tab('today');
  assert.equal(app.kinds.at(-1), 'top');
});

test('a planned meal’s recipe is a detail of its own', () => {
  const part = recipePart('2027-02-01', { day: '2027-02-02', n: 3 });
  assert.deepEqual(detailOf(part), { recipe: { week: '2027-02-01', day: '2027-02-02', n: 3 } });
  assert.deepEqual(parentView(view('ideas', part)), view('ideas'));
});
