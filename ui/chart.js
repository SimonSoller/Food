// A chart over days as SVG: single values as dots, the average as a line, the goal dashed. A tap, a sideways drag
// or the arrow keys pick a day; the finger still scrolls the page up and down.
import { svg } from './dom.js';

const W = 340;
const PAD = { top: 12, right: 6, bottom: 22, left: 44 };
const MONTHS = ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
// Sideways by this much, a touch is meant for the chart.
const DRAG = 8;

const at = (n) => n.toFixed(1);
export const dayMonth = (day) => `${Number(day.slice(8))}.${Number(day.slice(5, 7))}.`;

function ticksFor(low, high) {
  const rough = (high - low || 1) / 3;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * unit).find((size) => size >= rough);
  const ticks = [];
  for (let tick = Math.floor(low / step) * step; ; tick += step) {
    ticks.push(Math.round(tick * 1000) / 1000);
    if (tick >= high - 1e-9 && ticks.length > 1) return ticks;
  }
}

// Where values are missing, the line breaks. A value alone is a short stroke, so that it shows.
function line(points, x, y, steps) {
  let path = '';
  let before = null;
  points.forEach((value, i) => {
    if (value === null) {
      before = null;
      return;
    }
    if (before === null) {
      const alone = (points[i + 1] ?? null) === null;
      path += alone ? `M${at(x(i) - 3)} ${at(y(value))}H${at(x(i) + 3)}` : `M${at(x(i))} ${at(y(value))}`;
    } else if (steps && before !== value) {
      path += `H${at(x(i))}V${at(y(value))}`;
    } else {
      path += `L${at(x(i))} ${at(y(value))}`;
    }
    before = value;
  });
  return path;
}

function dayLabels(days, x, height) {
  const label = (i, anchor, text) => svg('text', { x: at(x(i)), y: height - 4, 'text-anchor': anchor }, text);
  const last = days.length - 1;
  if (days.length <= 31) {
    const places = last >= 20 ? [0, Math.round(last / 3), Math.round(2 * last / 3), last] : [...new Set([0, last])];
    return places.map((i) => label(i, last === 0 ? 'middle' : i === 0 ? 'start' : i === last ? 'end' : 'middle', dayMonth(days[i])));
  }
  const every = days.length > 200 ? 2 : 1;
  return days.map((day, i) => day.endsWith('-01') && (Number(day.slice(5, 7)) - 1) % every === 0 && x(i) < W - 22
    && label(i, 'start', MONTHS[Number(day.slice(5, 7)) - 1])).filter(Boolean);
}

// Where the finger went down; only one can be dragging.
let down = null;

/**
 * @param {{ name: string, days: string[], values: Map<string, number>, average: (number | null)[],
 *   goal?: (number | null)[] | null, height?: number, picked: string | null, label: string, minSpan?: number,
 *   format: (tick: number) => string, onPick: (day: string | null, chart: SVGElement) => void,
 *   faint?: Map<string, number> }} options `faint`: values that do not count, drawn as rings
 *   `days` follow one another; `average` and `goal` have one entry for each. `onPick(null)` drops the choice.
 */
export function dayChart({ name, days, values, average, goal = null, height = 160, picked, label, minSpan = 0, format, onPick, faint = new Map() }) {
  const own = days.map((day) => values.get(day) ?? faint.get(day)).filter((value) => value !== undefined);
  const all = [...own, ...[...average, ...goal ?? []].filter((value) => value !== null)];
  let [low, high] = [Math.min(...all), Math.max(...all)];
  // The axis never zooms in further than minSpan, or everyday swings would look like jumps.
  const spare = Math.max(0, minSpan - (high - low)) / 2;
  const ticks = ticksFor(low - spare, high + spare);
  [low, high] = [ticks[0], ticks.at(-1)];
  const x = (i) => PAD.left + 5 + (days.length === 1 ? 0.5 : i / (days.length - 1)) * (W - PAD.left - PAD.right - 10);
  const y = (value) => PAD.top + (1 - (value - low) / (high - low)) * (height - PAD.top - PAD.bottom);
  const radius = days.length <= 31 ? 3.5 : days.length <= 100 ? 2.4 : 1.4;
  const choosable = days.map((day, i) => (values.has(day) || faint.has(day) ? i : -1)).filter((i) => i >= 0);
  const chosen = picked === null ? -1 : days.indexOf(picked);

  const pick = (event) => {
    const chart = event.currentTarget;
    const box = chart.getBoundingClientRect();
    const place = ((event.clientX - box.left) / box.width) * W;
    let nearest = choosable[0];
    for (const i of choosable) if (Math.abs(x(i) - place) < Math.abs(x(nearest) - place)) nearest = i;
    if (nearest !== undefined) onPick(days[nearest], chart);
  };
  const keys = (event) => {
    const from = chosen < 0 ? days.length : chosen;
    const next = {
      ArrowLeft: choosable.filter((i) => i < from).at(-1),
      ArrowRight: choosable.find((i) => i > from),
      Home: choosable[0],
      End: choosable.at(-1),
    }[event.key];
    if (event.key === 'Escape') onPick(null, event.currentTarget);
    else if (next !== undefined) onPick(days[next], event.currentTarget);
    else return;
    event.preventDefault();
  };

  // The end of the line, and values of the average that stand alone.
  const lastAverage = average.reduce((found, value, i) => (value === null ? found : i), -1);
  const dot = (i, value, kind, r) => svg('circle', { class: kind, cx: at(x(i)), cy: at(y(value)), r });

  return svg('svg', {
    class: 'chart', viewBox: `0 0 ${W} ${height}`, role: 'img', tabindex: '0', 'aria-label': label, 'data-key': `chart-${name}`,
    onclick: pick,
    onkeydown: keys,
    onpointerdown: (event) => { down = { x: event.clientX, y: event.clientY }; },
    onpointermove: (event) => {
      if (!event.buttons || !down) return;
      const [dx, dy] = [Math.abs(event.clientX - down.x), Math.abs(event.clientY - down.y)];
      if (dx > DRAG && dx > dy) pick(event);
    },
  },
  svg('g', null, ticks.map((tick) => svg('line', { class: 'grid', x1: PAD.left, x2: W - PAD.right, y1: at(y(tick)), y2: at(y(tick)) }))),
  svg('g', null, ticks.map((tick) => svg('text', { x: PAD.left - 6, y: at(y(tick) + 4), 'text-anchor': 'end' }, format(tick)))),
  svg('g', null, dayLabels(days, x, height)),
  svg('g', null, chosen >= 0 && svg('line', { class: 'cursor', x1: at(x(chosen)), x2: at(x(chosen)), y1: PAD.top - 6, y2: height - PAD.bottom })),
  svg('g', null, choosable.map((i) => (values.has(days[i]) ? dot(i, values.get(days[i]), 'value', radius)
    : dot(i, faint.get(days[i]), 'value faint', radius)))),
  svg('path', { class: 'goal', d: goal ? line(goal, x, y, true) : '' }),
  svg('path', { class: 'avg', d: line(average, x, y, false) }),
  svg('g', null,
    chosen < 0 && lastAverage >= 0 && dot(lastAverage, average[lastAverage], 'avg-dot', 4.5),
    chosen >= 0 && average[chosen] !== null && dot(chosen, average[chosen], 'avg-dot', 4.5),
    chosen >= 0 && (values.has(picked) || faint.has(picked))
      && dot(chosen, values.get(picked) ?? faint.get(picked), 'picked', 4.5)));
}

const key = (kind, shape) => svg('svg', { class: 'key', viewBox: '0 0 18 10', 'aria-hidden': 'true' },
  svg(shape, shape === 'circle' ? { class: kind, cx: 9, cy: 5, r: 3.5 } : { class: kind, x1: 0, x2: 18, y1: 5, y2: 5 }));

/** The marks of the legend, each to stand before its name. */
export const MARKS = { faint: () => key('value faint', 'circle'), value: () => key('value', 'circle'), avg: () => key('avg', 'line'), goal: () => key('goal', 'line') };
