// The „Auswertung“ tab: weight, calories, the estimated need, the nutrients and when somebody eats. Everything is
// computed by stats.js, which „Für KI teilen“ uses as well.
import { countedMeals, judgeDays } from '../complete.js';
import { addDays, dayKey } from '../days.js';
import { goalAt, goalOf } from '../goal.js';
import {
  balance, between, comparison, daysFrom, daytimeShares, dayTotals, energyShares, firstDay, formulaOf, headline,
  fitOffer, MINIMUM, NEEDS, PATTERN_DAYS, rolling, valuesOf, weekdayMeans, weightChange, weightMap, WINDOW,
} from '../stats.js';
import { dayChart, dayMonth, MARKS } from './chart.js';
import { leftRow } from './complete.js';
import { h, svg } from './dom.js';
import { fitBlock } from './goalfit.js';
import { whole } from './number.js';
import { chevron, dayName, emptyScreen, segmented } from './parts.js';

/** @typedef {import('../types.js').App} App */

// While there is less than the shortest period, everything is shown and called so.
const YOUNG = 'seit dem Start';
const PERIODS = [['month', '4 Wochen'], ['quarter', '3\u00a0Monate'], ['year', '1 Jahr']];
const LENGTHS = { month: 28, quarter: 91, year: 365 };
const SPOKEN = { month: 'in 4 Wochen', quarter: 'in 3\u00a0Monaten', year: 'in 1 Jahr' };
const NUTRIENTS = [['protein', 'Eiweiß'], ['carbs', 'Kohlenhydrate'], ['fat', 'Fett']];
const AVERAGE = `Schnitt der letzten ${WINDOW} Tage`;
const SINCE = 'Schnitt seit dem Start';

// What was chosen; it stays while the person is elsewhere. `picked` is a day, `pickedIn` the card it was tapped in.
let period = 'quarter';
let nutrient = 'protein';
let picked = null;
let pickedIn = null;

const kg = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const signed = (n, digits) => {
  const text = Math.abs(n).toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${/[1-9]/.test(text) ? (n > 0 ? '+' : '−') : '±'}${text}`;
};
// Averages of calories are not exact to one.
const tens = (n) => whole(Math.round(n / 10) * 10);
const percent = (share) => `${whole(share * 100)} %`;

const card = (key, ...children) => h('section', { class: 'card stat', 'data-key': key }, children);
const head = (title, side) => h('div', { class: 'head', 'data-key': 'head' },
  h('h2', null, title), side && h('small', { class: 'muted' }, side));
const legend = (one, average, goal, faint) => h('ul', { class: 'legend', 'data-key': 'legend' },
  h('li', null, MARKS.value(), one),
  faint && h('li', null, MARKS.faint(), 'Zählt nicht mit'),
  average && h('li', null, MARKS.avg(), AVERAGE),
  goal && h('li', null, MARKS.goal(), 'Ziel'));
const note = (key, text, muted = true) => h('p', { class: `note${muted ? ' muted' : ''}`, 'data-key': key }, text);

// The number on top of a card: the average, or what counted on the chosen day. With `most`, the longest that a chosen
// day can say, the lines keep that height while one day after another is looked at: style.css draws it unseen.
const figure = (value, unit, lines, most) => h('div', { class: 'figure', 'data-key': 'figure' },
  h('p', { class: 'hero' }, h('strong', null, value), unit && h('span', { class: 'muted' }, `\u00a0${unit}`)),
  h('div', { class: 'lines', 'data-most': most?.join('\n') },
    h('div', null, lines.filter(Boolean).map((line, i) => h('p', { class: i ? 'sub muted' : 'sub' }, line)))));
// Weekday and date at their longest.
const LONG_DAY = 'Mo., 30.12.';

/** Picks a day, or none; the chart stays where it is on the screen although the cards above change their height. */
function choose(app, day, chart, key) {
  if (day === picked && (day === null || key === pickedIn)) return;
  const main = document.getElementById('main');
  const top = chart?.getBoundingClientRect().top;
  picked = day;
  pickedIn = day === null ? null : key;
  app.render();
  if (chart?.isConnected) main.scrollTop += chart.getBoundingClientRect().top - top;
}

const picker = (app, key) => (day, chart) => {
  choose(app, day, chart, key);
  const figureText = chart.parentNode.querySelector('.figure')?.innerText;
  if (day && figureText) app.announce(figureText.replace(/\s+/g, ' '));
};

// Below the chart of the card the day was tapped in: the way to its meals, and back to the averages.
function dayRows(app, key) {
  if (picked === null || pickedIn !== key) return null;
  const day = picked;
  return h('div', { class: 'day-rows', 'data-key': 'day' },
    h('button', { type: 'button', class: 'nav-row action', 'data-key': 'open', onclick: () => app.nav.open({ tab: 'history', detail: day }) },
      h('span', { class: 'row-label' }, `${dayName(day)} mit Mahlzeiten ansehen`), chevron()),
    h('button', {
      type: 'button', class: 'nav-row', 'data-key': 'clear',
      // The chart stays in place, as when choosing.
      onclick: (e) => choose(app, null, e.currentTarget.closest('.stat').querySelector('svg.chart[role="img"]'), key),
    }, h('span', { class: 'row-label muted' }, 'Auswahl aufheben')));
}

const NO_WEIGHT_AVERAGE = 'Für diesen Tag gibt es keinen Schnitt.';
const APART = 'Zählt nicht mit: Der Tag ist unvollständig.';

function weightCard(app, { weights, today, days, young }) {
  const all = [...days, today];
  const shown = all.filter((day) => weights.has(day)).length;
  const average = rolling(weights, all, 'weight');
  const now = headline(weights, today, 'weight');
  const moved = weightChange(weights, all);
  const change = moved ? `${signed(moved.delta, 1)} kg seit ${dayMonth(moved.from)} · ${signed(moved.perWeek, 2)} kg je Woche`
    : 'Eine Veränderung zeigt sich nach einigen Wochen.';
  const name = now.rolling ? AVERAGE : SINCE;
  const chosen = picked === null ? null : {
    value: weights.has(picked) ? kg(weights.get(picked)) : null,
    average: average[all.indexOf(picked)] ?? null,
  };
  return card('weight',
    head('Gewicht', shown === 1 ? '1 Wert' : `${shown} Werte`),
    chosen
      ? figure(chosen.value ?? 'nicht gewogen', chosen.value && 'kg', [dayName(picked),
        chosen.average === null ? NO_WEIGHT_AVERAGE : `${AVERAGE}: ${kg(chosen.average)} kg`],
      [LONG_DAY, [NO_WEIGHT_AVERAGE, `${AVERAGE}: 000,0 kg`].sort((a, b) => b.length - a.length)[0]])
      : figure(kg(now.value), 'kg', [name, change]),
    shown ? dayChart({
      name: 'weight', days: all, values: weights, average, picked, minSpan: 2, format: (tick) => tick.toLocaleString('de-DE'),
      label: `Gewicht, ${periodName(young)}: ${shown === 1 ? '1 Wert' : `${shown} Werte`}. ${name}: ${kg(now.value)} kg. ${change}`,
      onPick: picker(app, 'weight'),
    }) : note('none', 'In diesem Zeitraum hast du dich nicht gewogen.'),
    shown > 0 && legend('Einzelne Werte', average.some((value) => value !== null)),
    !now.rolling && note('wait', `Die Linie erscheint ab ${MINIMUM.weights} Gewichten, zwischen denen ${MINIMUM.weightSpan} Tage liegen.`),
    dayRows(app, 'weight'));
}

const periodName = (young) => (young ? YOUNG : PERIODS.find(([key]) => key === period)[1]);
const spoken = (young) => (young ? YOUNG : SPOKEN[period]);

// The card of one value of the days: calories or a nutrient.
function eatenChart(app, { key, values, faint, days, unit, format, goal, title, young }) {
  const average = rolling(values, days, 'food');
  const now = headline(values, days.at(-1), 'food');
  const name = now?.rolling ? AVERAGE : SINCE;
  const shown = days.filter((day) => values.has(day) || faint.has(day)).length;
  const goals = goal && days.map(goal);
  const at = picked === null ? -1 : days.indexOf(picked);
  const apart = faint.has(picked);
  const chosen = picked === null ? null : {
    value: values.has(picked) || apart ? whole(values.get(picked) ?? faint.get(picked)) : null,
    average: average[at] ?? null,
    goal: goal && at >= 0 ? goals[at] : null,
  };
  // The second line of a chosen day, and the longest it can be.
  const second = (mean, target) => [mean === null ? 'Kein Schnitt' : `${AVERAGE}: ${format(mean)}`,
    target !== null && `Ziel an dem Tag: ${whole(target)}`].filter(Boolean).join(' · ');
  const highest = (list) => (list.some((value) => value !== null) ? Math.max(...list.filter((value) => value !== null)) : null);
  const top = chosen
    ? figure(chosen.value ?? (picked < dayKey(new Date()) ? 'keine Angabe' : 'zählt noch nicht'), chosen.value && unit,
      [dayName(picked), second(chosen.average, chosen.goal), apart && APART],
      [LONG_DAY, second(highest(average), goals ? highest(goals) : null), days.some((day) => faint.has(day)) && APART].filter(Boolean))
    : now && figure(format(now.value), `${unit} am Tag`, [name]);
  if (!shown) return [top, note('none', 'Für diesen Zeitraum gibt es dazu keine Angaben.')];
  return [
    top,
    dayChart({
      name: key, days, values, average, goal: goals, picked, format: (tick) => whole(tick),
      height: key === 'kcal' ? 160 : 140,
      label: `${title}, ${periodName(young)}: ${now ? `${name} ${format(now.value)} ${unit} am Tag` : 'Kein Tag zählt'}.`,
      onPick: picker(app, key), faint,
    }),
    legend('Einzelne Tage', average.some((value) => value !== null), goals?.some((value) => value !== null),
      days.some((day) => faint.has(day))),
    now && !now.rolling && note('wait', `Die Linie erscheint ab ${MINIMUM.food} eingetragenen Tagen.`),
  ];
}

const goalHead = (value, unit) => (value ? `Ziel jetzt ${whole(value)}${unit}` : null);

function kcalCard(app, { totals, faint, days, log, goal, young }) {
  return card('kcal',
    head('Kalorien', goalHead(goal.kcal, '')),
    eatenChart(app, {
      key: 'kcal', title: 'Kalorien', young, values: valuesOf(totals, 'kcal'), faint: valuesOf(faint, 'kcal'), days, unit: 'kcal', format: tens,
      goal: (day) => goalAt(log, day)?.kcal ?? null,
    }),
    dayRows(app, 'kcal'));
}

function nutrientCard(app, { totals, faint, days, from, log, goal, young }) {
  const [, title] = NUTRIENTS.find(([key]) => key === nutrient);
  const shares = energyShares(totals, from);
  return card('nutrients',
    head('Nährwerte', nutrient === 'protein' ? goalHead(goal.protein, ' g') : null),
    h('div', { 'data-key': 'choice' }, segmented('nutrient', 'Nährwert', NUTRIENTS, nutrient, (value) => {
      nutrient = value;
      app.render();
    })),
    eatenChart(app, {
      key: nutrient, title, young, values: valuesOf(totals, nutrient), faint: valuesOf(faint, nutrient), days, unit: 'g', format: whole,
      goal: nutrient === 'protein' ? (day) => goalAt(log, day)?.protein ?? null : null,
    }),
    dayRows(app, nutrient),
    h('h3', { class: 'sub-title', 'data-key': 'energy-title' }, `Woher die Energie kommt, ${spoken(young)}`),
    shares ? shareList('energy', NUTRIENTS.map(([key, name]) => [name, shares[key]]))
      : note('energy-wait', `Erscheint ab ${MINIMUM.food} Tagen, an denen Kohlenhydrate und Fett bekannt sind.`));
}

const shareList = (key, rows) => h('ul', { class: 'shares', 'data-key': key }, rows.map(([name, share]) => h('li', null,
  h('span', null, name),
  h('i', { class: 'bar', 'aria-hidden': 'true', vars: { '--share': share.toFixed(3) } }),
  h('span', null, percent(share)))));

// The range of the estimate and the formula on one scale.
function scale({ estimate, spread }, formula) {
  const low = Math.min(estimate - spread, formula ?? estimate);
  const high = Math.max(estimate + spread, formula ?? estimate);
  const step = [100, 200, 500, 1000, 2000].find((size) => (high - low) / size <= 4) ?? 5000;
  const first = Math.floor((low - 1) / step) * step;
  const last = Math.ceil((high + 1) / step) * step;
  const x = (value) => 18 + ((value - first) / (last - first)) * 304;
  const ticks = Array.from({ length: (last - first) / step + 1 }, (_, i) => first + i * step);
  return svg('svg', { class: 'chart', viewBox: '0 0 340 46', 'aria-hidden': 'true', 'data-key': 'scale' },
    svg('rect', { class: 'track', x: 6, y: 12, width: 328, height: 4, rx: 2 }),
    svg('rect', { class: 'range', x: x(estimate - spread).toFixed(1), y: 6, width: (x(estimate + spread) - x(estimate - spread)).toFixed(1), height: 16, rx: 8 }),
    svg('circle', { class: 'mid', cx: x(estimate).toFixed(1), cy: 14, r: 7 }),
    svg('g', null, formula !== undefined && svg('line', { class: 'formula', x1: x(formula).toFixed(1), x2: x(formula).toFixed(1), y1: 2, y2: 26 })),
    svg('g', null, ticks.map((tick) => svg('text', { x: x(tick).toFixed(1), y: 42, 'text-anchor': 'middle' }, whole(tick)))));
}

function needCard(app, { meals, profileWeights, totals, profile, now }) {
  const found = balance({ meals, weights: profileWeights }, now, totals);
  const title = 'Dein Bedarf zum Halten';
  if (found.missing) {
    const { weights, span, logged, total } = found.have;
    const rows = [
      ['Gewichte', weights, NEEDS.weights],
      ['Tage zwischen erstem und letztem Gewicht', span, NEEDS.span],
      ['Tage mit Einträgen', logged, NEEDS.logged],
      // Only said once it is what is lacking.
      logged >= NEEDS.logged && logged < NEEDS.share * total && ['Tage mit Einträgen in dieser Zeit', logged, Math.ceil(NEEDS.share * total)],
    ].filter(Boolean);
    return card('need', head(title),
      h('p', { class: 'sub muted', 'data-key': 'lacks' }, 'Aus Essen und Gewicht geschätzt. Dafür fehlt noch etwas:'),
      h('ul', { class: 'needs', 'data-key': 'needs' }, rows.map(([name, have, want]) => h('li', null,
        h('span', null, name), h('span', { class: 'muted' }, `${Math.min(have, want)} von ${want}`)))));
  }
  const source = `Aus ${found.weights} Gewichten und ${found.days} von ${found.total} Tagen mit Einträgen. `
    + 'Fehlt Gegessenes, ist die Zahl zu niedrig. Von selbst ändert sich dein Ziel nicht.';
  if (!found.usable) {
    return card('need', head(title, 'letzte 3 Monate'),
      note('unusable', 'Aus diesen Daten lässt sich nichts Sinnvolles schätzen. Vermutlich fehlt Gegessenes.', false),
      note('source', source));
  }
  const formula = formulaOf(profile, now);
  const { estimate, spread } = found;
  return card('need',
    head(title, 'grob · letzte 3 Monate'),
    h('div', { class: 'pair', 'data-key': 'pair' },
      h('p', null, h('small', { class: 'muted' }, 'Aus deinen Daten'), h('strong', null, `≈\u00a0${whole(estimate)}`),
        h('small', { class: 'muted' }, `${whole(estimate - spread)} bis ${whole(estimate + spread)} kcal`)),
      formula.value !== undefined && h('p', null, h('small', { class: 'muted' }, 'Nach der Formel'),
        h('strong', null, whole(formula.value)), h('small', { class: 'muted' }, 'kcal am Tag'))),
    scale(found, formula.value),
    note('compare', comparison(found, formula), false),
    fitBlock(app, fitOffer(found, profile, now)),
    note('source', source));
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function weekdayChart(means) {
  const top = Math.max(...means.map((value) => value ?? 0));
  const round = (value) => whole(Math.round(value / 10) * 10);
  return svg('svg', {
    class: 'chart', viewBox: '0 0 340 112', role: 'img', 'data-key': 'weekdays',
    'aria-label': `Im Schnitt je Wochentag: ${WEEKDAYS.map((name, i) => `${name} ${means[i] === null ? 'keine Angabe' : `${round(means[i])} kcal`}`).join(', ')}.`,
  }, means.map((value, i) => {
    const height = value === null ? 0 : (value / top) * 72;
    const x = (i + 0.5) * (340 / 7);
    return svg('g', null,
      value !== null && svg('path', { class: 'col', d: `M${(x - 12).toFixed(1)} 92v${(4 - height).toFixed(1)}q0 -4 4 -4h16q4 0 4 4V92z` }),
      value !== null && svg('text', { class: 'num', x: x.toFixed(1), y: (87 - height).toFixed(1), 'text-anchor': 'middle' }, round(value)),
      svg('text', { x: x.toFixed(1), y: 108, 'text-anchor': 'middle' }, WEEKDAYS[i]));
  }));
}

function whenCard({ meals, totals, from, today, young }) {
  const logged = [...totals.keys()].filter((day) => day >= from).length;
  if (logged < PATTERN_DAYS) {
    return card('when', head('Wann du isst'), h('p', { class: 'sub muted', 'data-key': 'wait' },
      `Wochentage und Tageszeiten erscheinen ab ${PATTERN_DAYS} Tagen mit Einträgen (bisher ${logged}).`));
  }
  const shares = daytimeShares(meals, from, today);
  return card('when',
    head('Wann du isst'),
    h('h3', { class: 'sub-title', 'data-key': 'weekday-title' }, `Kalorien je Wochentag, ${spoken(young)}`),
    weekdayChart(weekdayMeans(totals, from)),
    h('h3', { class: 'sub-title', 'data-key': 'daytime-title' }, `Über den Tag verteilt, ${spoken(young)}`),
    shares && shareList('daytime', ['Frühstück', 'Mittag', 'Abend'].map((name, i) => [name, shares[i]])));
}

// Nothing to show yet: one card and the way to where it starts.
function nothing(app, text, hint) {
  return [
    ...emptyScreen('Auswertung', text, hint),
    h('button', { type: 'button', class: 'btn primary wide', 'data-key': 'go', onclick: () => app.nav.tab('today') }, 'Zu „Heute“'),
  ];
}

/** @param {App} app */
export function renderStats(app) {
  const now = new Date();
  const today = dayKey(now);
  const { profile } = app.state;
  // Only what counts is computed with; the days left out are still shown, as such.
  const meals = countedMeals(app.state.meals, profile, now);
  const totals = dayTotals(meals, today);
  const all = dayTotals(app.state.meals, today);
  const faint = new Map([...all].filter(([day]) => !totals.has(day)));
  const weights = weightMap(profile.weights, today);
  const first = firstDay(all, weights);
  if (first === null) {
    return nothing(app, 'Noch nichts zum Auswerten.',
      'Trag auf „Heute“ dein Gewicht und deine Mahlzeiten ein. Hier siehst du dann den Verlauf. Gegessenes zählt ab morgen.');
  }
  // Before there is more than the shortest period, there is nothing to choose.
  const young = between(first, today) <= LENGTHS.month;
  const length = LENGTHS[young ? 'month' : period];
  const start = [addDays(today, -length), first].sort()[1];
  const days = daysFrom(start, addDays(today, -1));
  // Only today's weight so far.
  if (!days.length) days.push(addDays(today, -1));
  const logged = days.filter((day) => all.has(day)).length;
  const weighed = [...days, today].filter((day) => weights.has(day)).length;
  // A day that is no longer shown, or has lost its values, is not chosen any more.
  if (picked !== null && !(picked >= days[0] && picked <= today && (all.has(picked) || weights.has(picked)))) {
    picked = null;
    pickedIn = null;
  }
  const data = {
    meals, profile, now, today, totals, faint, weights, days, young, from: start, profileWeights: profile.weights,
    log: profile.goalLog, goal: goalOf(profile, now),
  };
  const counted = `${logged} von ${days.length} ${days.length === 1 ? 'Tag' : 'Tagen'} eingetragen`;
  return [
    h('h1', { 'data-key': 'title' }, 'Auswertung'),
    !young && h('div', { class: 'period', 'data-key': 'period' }, segmented('period', 'Zeitraum', PERIODS, period, (value) => {
      period = value;
      app.render();
    })),
    h('p', { class: 'muted coverage', 'data-key': 'coverage' }, young
      ? `${counted} · ${weighed === 1 ? '1 Gewicht' : `${weighed} Gewichte`} · heute zählt beim Essen nicht`
      : `${counted} · heute zählt\u00a0nicht`),
    leftRow(app, judgeDays(app.state, now), days),
    weights.size > 0 && weightCard(app, data),
    all.size > 0 && kcalCard(app, data),
    all.size > 0 && weights.size > 0 && needCard(app, data),
    all.size > 0 && nutrientCard(app, data),
    all.size > 0 && whenCard(data),
    !all.size && h('div', { class: 'card', 'data-key': 'no-meals' },
      h('p', { class: 'muted' }, 'Kalorien und Nährwerte erscheinen, sobald du Mahlzeiten eingetragen hast. Sie zählen ab dem Tag danach.')),
    !weights.size && h('div', { class: 'card', 'data-key': 'no-weight' },
      h('p', { class: 'muted' }, 'Trag auf „Heute“ dein Gewicht ein, dann siehst du hier auch seinen Verlauf und deinen Bedarf.')),
    h('p', { class: 'muted footnote', 'data-key': 'note' }, 'Alle Werte sind Schätzungen.'),
  ].filter(Boolean);
}
