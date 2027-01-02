// Views and their history entries, for the back swipe (iOS) and back button (Android). The URL never changes.
// A view is { tab, detail }: detail is null for the start of a tab, else the id of what is shown below it. An
// entry also knows the view of the entry before it, and the screen that was opened from there on another tab,
// whose back button leads there again.

/** @typedef {import('./types.js').View} View */
const APP = 'food';
// A double tap on „‹ Zurück“ must not open what appears under the finger.
const SETTLE_MS = 350;
const TABS = ['today', 'ideas', 'history', 'stats', 'settings'];

const isView = (v) => !!v && TABS.includes(v.tab) && (v.detail === null || typeof v.detail === 'string');
const compact = ({ tab, detail }) => ({ tab, detail });

/** @param {View} a @param {View} b */
export const sameView = (a, b) => a.tab === b.tab && a.detail === b.detail;

// A detail is a path: what was opened from a detail is appended to it, and one level up drops the last part.
// '2027-01-05' is a day, 'dishes' the list of dishes, 'd:<id>' a dish, 's:<slot>:<id>' a dish as suggested for a
// slot ('v:<slot>:<id>' for cooking ahead), 'cook' the cooking view of the dish before it, 'p:<id>' something cooked
// ahead, 'r:<start>:<day>:<n>' the recipe of a planned meal (week.js), 'foods' the own foods, 'profile', 'pantry' and
// 'body' the pages of the settings; anything else is the id of a meal.
const DAY = /^\d{4}-\d\d-\d\d$/;

export const dishPart = (id) => `d:${encodeURIComponent(id)}`;
export const preparedPart = (id) => `p:${encodeURIComponent(id)}`;
const idOf = (part) => decodeURIComponent(part.slice(2));

const RECIPE = /^r:(\d{4}-\d\d-\d\d):(\d{4}-\d\d-\d\d):(\d{1,2})$/;
export const recipePart = (week, { day, n }) => `r:${week}:${day}:${n}`;

const SUGGESTED = /^([sv]):(breakfast|lunch|dinner):(.*)$/;
export const suggestionPart = (id, { slot, prep }) => `${prep ? 'v' : 's'}:${slot}:${encodeURIComponent(id)}`;

function suggested(part) {
  const found = SUGGESTED.exec(part);
  return found && { id: decodeURIComponent(found[3]), mode: { slot: found[2], prep: found[1] === 'v' } };
}

/**
 * What a detail shows: { day }, { meal }, { dishes }, { foods }, { dish }, { cook }, { prepared }, { suggestion },
 * { recipe } or { page }. The values are ids; `mode` {slot, prep} goes with a suggestion and with cooking one; `recipe`
 * is {week, day, n}.
 */
export function detailOf(detail) {
  const parts = detail.split('/');
  const last = parts.at(-1);
  if (DAY.test(last)) return { day: last };
  const recipe = RECIPE.exec(last);
  if (recipe) return { recipe: { week: recipe[1], day: recipe[2], n: Number(recipe[3]) } };
  if (last === 'dishes') return { dishes: true };
  if (last === 'foods') return { foods: true };
  if (last === 'profile' || last === 'pantry' || last === 'body') return { page: last };
  if (last === 'cook' && parts.at(-2)?.startsWith('d:')) return { cook: idOf(parts.at(-2)) };
  const dish = suggested(last === 'cook' ? parts.at(-2) ?? '' : last);
  if (dish) return { [last === 'cook' ? 'cook' : 'suggestion']: dish.id, mode: dish.mode };
  if (last.startsWith('d:')) return { dish: idOf(last) };
  if (last.startsWith('p:')) return { prepared: idOf(last) };
  return { meal: last };
}

/** One level up, or the view itself if it is the start of its tab. */
export function parentView(view) {
  if (view.detail === null) return view;
  const cut = view.detail.lastIndexOf('/');
  return { tab: view.tab, detail: cut < 0 ? null : view.detail.slice(0, cut) };
}

export const showsList = (view, tab) => !!view && view.tab === tab && view.detail === null;

/**
 * The view to go back to from `view`, if that screen was opened from another tab and it still exists,
 * which `known` tells. Null where back means one level up.
 */
export function originOf(entry, view, known) {
  const { opened, prev } = entry ?? {};
  return opened && prev && prev.tab !== view.tab && sameView(opened, view) && sameView(known(prev), prev)
    ? prev : null;
}

// `pos` counts the entries, which tells how far the history moved.
export const makeEntry = (view, prev, scroll = 0, pos = 0, opened = null) =>
  ({ app: APP, view: compact(view), prev: prev && compact(prev), scroll, pos, ...(opened && { opened: compact(opened) }) });

/** Null for a missing or foreign history state. */
export function readEntry(data) {
  if (data?.app !== APP || !isView(data.view)) return null;
  return makeEntry(data.view, isView(data.prev) ? data.prev : null, data.scroll > 0 ? data.scroll : 0,
    data.pos > 0 ? data.pos : 0, isView(data.opened) ? data.opened : null);
}

/**
 * get() returns the current view, set(view) shows it in the state, scroll() is the position of the page, which
 * each tab gets back on returning to it, render(scroll, kind) draws it (scroll null keeps the position; kind is
 * 'tab', 'open' or 'back' for another screen reached within the app, 'top' for the open tab tapped again, and unset otherwise, as after the system's
 * back gesture, which the system animates itself), known(view) drops ids that no longer exist, dismiss() answers
 * the back gesture for an open dialog and returns whether there was one, now() is the clock of event times.
 */
export function createNav({ history, get, set, known, scroll, render, dismiss = () => false, now = () => performance.now() }) {
  let movedAt = -Infinity; // when another screen last appeared under the finger
  let leaving = null; // the view history.back() is on its way to; it is asynchronous
  let leavingByTab = false; // whether the tab bar asked for that
  let pos = 0; // of the current entry
  let staying = false; // on the way back to the entry that was left while a dialog was open
  const places = new Map(); // tab -> where it was left: { view, top }
  const current = () => readEntry(history.state);
  const prev = () => current()?.prev ?? null;
  const origin = () => originOf(current(), get(), known);
  const replace = (view, before = prev(), top = 0, opened = current()?.opened) =>
    history.replaceState(makeEntry(view, before, top, pos, opened), '');
  // The tab bar lies outside the page: a double tap there cannot hit the new view, so it starts no pause.
  const show = (view, { byTab = false } = {}) => {
    leaving = null;
    places.set(get().tab, { view: get(), top: scroll() });
    if (!byTab && !sameView(get(), view)) movedAt = now();
    set(view);
  };

  // Goes to `target`, the current view or one level above it: back through the history where its entries are known.
  function goUp(target, byTab = false) {
    if (leaving) return;
    const from = get();
    if (sameView(target, from)) {
      show(target);
      // The open tab was tapped: the way to the top can be seen.
      render(0, byTab ? 'top' : undefined);
      return;
    }
    const before = prev();
    if (before && sameView(before, target)) {
      leaving = target;
      leavingByTab = byTab;
      history.back();
    } else {
      show(target, { byTab });
      replace(target);
      render(0, 'back');
    }
  }

  return {
    /** Whether a tap at this time follows a change of screen too closely to be meant for the new one. */
    justMoved: (time) => time - movedAt < SETTLE_MS,

    /** Whether back() leads to the screen of another tab. */
    returns: () => !!origin(),

    /** The tab of that screen, or null. */
    from: () => origin()?.tab ?? null,

    /** For the back button: to where this screen was opened from, else one level up. */
    back() {
      const target = origin();
      if (!target) goUp(parentView(get()));
      else if (!leaving) {
        leaving = target;
        leavingByTab = false;
        history.back();
      }
    },

    start() {
      pos = readEntry(history.state)?.pos ?? 0; // kept over a reload
      replace(get(), null);
    },

    /** Opens a detail, given as the parts of the view that change. */
    open(change) {
      const from = get();
      const view = { ...from, ...change };
      if (sameView(view, from)) return;
      replace(from, prev(), scroll());
      show(view);
      history.pushState(makeEntry(view, from, 0, ++pos, view.tab !== from.tab ? view : null), '');
      render(0, 'open');
    },

    /** The open tab leads to its start; another one comes back as it was left. */
    tab(tab) {
      if (tab === get().tab) {
        goUp({ tab, detail: null }, true);
        return;
      }
      const place = places.get(tab);
      const view = known(place?.view ?? { tab, detail: null });
      show(view, { byTab: true });
      replace(view);
      // The position is only good while the tab still shows the same.
      render(place && sameView(place.view, view) ? place.top : 0, 'tab');
    },

    /** For popstate, with the state of the entry now current. */
    pop(data) {
      const entry = readEntry(data);
      if (staying) {
        staying = false;
        return;
      }
      // A dialog takes the back gesture for itself: the view stays, and so does the history.
      if (!leaving && dismiss()) {
        staying = true;
        const steps = entry ? pos - entry.pos : 0;
        if (steps) history.go(steps);
        else history.forward(); // go(0) would reload
        return;
      }
      if (entry) pos = entry.pos;
      let view = entry ? entry.view : get();
      let top = entry ? entry.scroll : null;
      const target = leaving;
      // The entry behind can differ from what was remembered (after going forward again).
      if (target) {
        view = target;
        top = entry && sameView(entry.view, target) ? entry.scroll : 0;
      }
      view = known(view);
      const byTab = !!target && leavingByTab;
      show(view, { byTab });
      replace(view, entry?.prev ?? null, top ?? 0, entry?.opened ?? null);
      render(top, target ? 'back' : undefined);
    },
  };
}
