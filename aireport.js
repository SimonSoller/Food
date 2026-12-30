// „Für KI teilen“: one text with a finished question and the data, for an AI the person picks. Never in it: the key,
// pictures, recordings, ids or the year of birth.
import { addDays, dayKey, mealsOf, monday, weekAverages } from './days.js';
import { DIETS } from './diet.js';
import { BODY_CHOICES, BODY_NAMES, DIRECTION_NAMES, goalOf, SEX, SPORT, WORK } from './goal.js';
import { sums } from './nutrition.js';

/** @typedef {import('./types.js').Meal} Meal */
/** @typedef {import('./types.js').Profile} Profile */

const DAYS = 91;
const WEEKS = 13;
const MEAL_DAYS = 28;
const KCAL_PER_KG = 7700;
// What the rough balance needs at least.
// Four weeks: over less, a menstrual cycle looks like a change of weight.
export const NEEDS = { span: 28, weights: 4, logged: 10, share: 0.6 };

const DAY_MS = 86_400_000;
const SOURCES = { photo: 'Foto', text: 'Text', voice: 'Sprache', hand: 'von Hand', prepared: 'vorgekocht' };

export const aiReportFilename = (now) => `essen-fuer-ki-${dayKey(now)}.txt`;

// Free text stays on its line and cannot open or close a code block.
const clean = (text) => text.replace(/\s+/g, ' ').replace(/`{3,}/g, "'''").trim();
const number = (n, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });
const whole = (n) => number(Math.round(n));
const two = (n) => String(n).padStart(2, '0');
const date = (day) => day.split('-').reverse().join('.');
const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const between = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / list.length;

const isLogged = (meal) => meal.state !== 'waiting' && meal.items.length > 0;

function totals(meals) {
  const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const meal of meals.filter(isLogged)) {
    const sum = sums(meal.items, meal.portion);
    for (const name of Object.keys(total)) total[name] += sum[name];
  }
  return total;
}

/**
 * The daily need as the entries of the last three months suggest it: what was eaten on average, less the change of
 * the weight (the slope of a straight line through the weights). Today is not over and is no logged day.
 * @param {{ meals: Meal[], weights: { day: string, kg: number }[] }} data @param {Date} now
 * @returns {{ missing: string[] } | { from: string, to: string, days: number, total: number, weights: number,
 *   kcal: number, perWeek: number, need: number }}
 */
export function balance({ meals, weights }, now) {
  const today = dayKey(now);
  const used = weights.filter(({ day }) => day >= addDays(today, 1 - DAYS) && day <= today);
  const from = used[0]?.day;
  const to = used.at(-1)?.day;
  const span = used.length ? between(from, to) : 0;
  const end = to === today ? addDays(today, -1) : to;
  const total = used.length ? between(from, end) + 1 : 0;
  const days = [...new Set(meals.filter(isLogged).map((meal) => dayKey(meal.at)))]
    .filter((day) => day >= from && day <= end);
  const missing = [
    used.length < NEEDS.weights && `${NEEDS.weights} Gewichte (bisher ${used.length})`,
    span < NEEDS.span && `${NEEDS.span} Tage zwischen erstem und letztem Gewicht (bisher ${span})`,
    days.length < NEEDS.logged && `${NEEDS.logged} Tage mit Einträgen in dieser Zeit (bisher ${days.length})`,
    days.length < NEEDS.share * total
      && `Einträge an ${NEEDS.share * 100} % der Tage (bisher ${days.length} von ${total})`,
  ].filter(Boolean);
  if (missing.length) return { missing };
  const x = used.map(({ day }) => between(from, day));
  const [meanX, meanY] = [mean(x), mean(used.map(({ kg }) => kg))];
  const slope = used.reduce((sum, { kg }, i) => sum + (x[i] - meanX) * (kg - meanY), 0)
    / x.reduce((sum, value) => sum + (value - meanX) ** 2, 0);
  const kcal = mean(days.map((day) => totals(mealsOf(meals, day)).kcal));
  return {
    from, to, days: days.length, total, weights: used.length, kcal, perWeek: slope * 7, need: kcal - slope * KCAL_PER_KG,
  };
}

const TASK = 'Du bist eine erfahrene Ernährungsfachkraft. Prüfe anhand meiner Daten: Passt mein berechnetes Tagesziel '
  + 'zu dem, was ich wirklich gegessen habe, und dazu, wie sich mein Gewicht entwickelt hat? Wie hoch ist mein '
  + 'wahrscheinlicher echter Bedarf? Wie steht es um das Eiweiß und die Regelmäßigkeit, und was fällt sonst auf? '
  + 'Schlag höchstens fünf konkrete Änderungen vor, jeweils mit Grund. Frag nach, wenn dir etwas Wichtiges fehlt. '
  + 'Sag, wie sicher deine Aussage ist und ob die Daten dafür reichen. Stell keine medizinische Diagnose und bewerte '
  + 'mich nicht. Antworte auf Deutsch.';

const READING = [
  'Alle Nährwerte sind Schätzungen: von einer KI aus Text, Foto oder Sprache, aus einer Nährwerttabelle oder von Hand. '
    + 'Bei Mengen aus Fotos sind 20 bis 30 % Abweichung üblich.',
  'Ein Tag ohne Einträge fehlt hier. Er heißt nicht, dass nichts gegessen wurde.',
  'Auch ein Tag mit Einträgen kann unvollständig sein. Heute läuft noch.',
  'Gewichte sind Werte einzelner Tage und schwanken von Tag zu Tag um etwa 1 bis 2 kg.',
  'Gewicht schwankt durch Wasser, bei Frauen auch mit dem Zyklus; deshalb zählt nur der Verlauf über mindestens '
    + 'vier Wochen.',
  'Die Angaben je Mahlzeit sind für die gegessene Menge gerechnet.',
];

const chosen = (name, value) => BODY_CHOICES[name].find(([key]) => key === value)?.[1];

function details(profile, now) {
  const { body, goal } = profile;
  const line = (name, text) => `- ${name}: ${text ?? 'nicht angegeben'}`;
  return [
    line(BODY_NAMES.sex, chosen('sex', body.sex)),
    line('Alter', body.born === null ? null : `${now.getFullYear() - body.born} Jahre`),
    line(BODY_NAMES.height, body.height === null ? null : `${number(body.height, 1)} cm`),
    line(BODY_NAMES.weight, body.weight === null ? null : `${number(body.weight, 1)} kg`),
    line(BODY_NAMES.work, chosen('work', body.work)),
    line('Sport pro Woche (30 bis 60 Minuten)', chosen('sport', body.sport)),
    line('Mein Ziel', DIRECTION_NAMES[goal.direction]),
  ];
}

const HOW = {
  lose: '−20 %, höchstens −500 kcal, nie unter den Grundumsatz', keep: 'unverändert', gain: '+10 %',
};

function calculation(profile, now) {
  const { body, goal } = profile;
  const { kcal, protein, direction, steps } = goalOf(profile, now);
  const counts = [kcal && `${whole(kcal)} kcal`, protein && `${whole(protein)} g Eiweiß`].filter(Boolean);
  const lines = [`- Tagesziel: ${counts.join(', ') || 'keines'}`];
  if (goal.kcal > 0) lines.push(`- Kalorien von Hand eingetragen: ${whole(goal.kcal)} kcal. Sie gelten statt der Rechnung.`);
  if (goal.protein > 0) lines.push(`- Eiweiß von Hand eingetragen: ${whole(goal.protein)} g. Es gilt statt der Rechnung.`);
  if (!steps) return [...lines, '- Die automatische Berechnung ist ausgeschaltet.'];
  if (steps.underAge) return [...lines, '- Unter 18 rechnet die App nichts.'];
  if (steps.kcal === null) {
    lines.push(`- Für die Kalorienrechnung fehlt: ${steps.missing.map((name) => BODY_NAMES[name]).join(', ')}.`);
  } else {
    const sex = SEX[body.sex];
    lines.push(
      `- Grundumsatz nach Mifflin-St Jeor: 10 × ${number(body.weight, 1)} + 6,25 × ${number(body.height, 1)} `
        + `− 5 × ${steps.age} ${sex < 0 ? '−' : '+'} ${Math.abs(sex)} = ${whole(steps.basal)} kcal`,
      `- Mal Aktivität ${number(steps.factor, 2)} (Alltag ${number(WORK[body.work], 2)} + Sport `
        + `${number(SPORT[body.sport], 2)}): ${whole(steps.daily)} kcal`,
      `- Mein Ziel „${DIRECTION_NAMES[direction]}“ (${HOW[direction]}): ${whole(steps.target)} kcal`,
      `- Auf 50 kcal gerundet: ${whole(steps.kcal)} kcal`);
  }
  if (steps.protein !== null) {
    lines.push(`- Eiweiß: ${number(steps.perKg, 1)} g × ${number(steps.weight, 1)} kg, auf 5 g gerundet: `
      + `${whole(steps.protein)} g${steps.capped ? ' (gerechnet mit dem Gewicht bei BMI 25)' : ''}`);
  }
  return lines;
}

function weightLines(weights, today) {
  const recent = weights.filter(({ day }) => day >= addDays(today, 1 - DAYS) && day <= today);
  if (!recent.length) return ['Keine Gewichte in den letzten 3 Monaten.'];
  const weeks = new Map();
  for (const { day, kg } of recent) weeks.set(monday(day), [...weeks.get(monday(day)) ?? [], kg]);
  return [
    ...recent.map(({ day, kg }) => `- ${date(day)}: ${number(kg, 1)} kg`),
    '',
    'Mittel je Woche (ab Montag):',
    ...[...weeks].map(([from, list]) => `- ab ${date(from)}: ${number(mean(list), 1)} kg `
      + `(${counted(list.length, 'Wert', 'Werte')})`),
  ];
}

function weekLines(meals, now) {
  const current = monday(dayKey(now));
  const oldest = addDays(current, -7 * (WEEKS - 1));
  const weeks = weekAverages(meals, now).filter(({ from }) => from >= oldest && from <= current);
  if (!weeks.length) return ['Keine Einträge.'];
  const byStart = new Map(weeks.map((week) => [week.from, week]));
  const lines = [];
  // Weeks without an entry are named too, back to the first with one.
  for (let from = current; from >= weeks.at(-1).from; from = addDays(from, -7)) {
    const week = byStart.get(from);
    lines.push(`- ${date(from)} bis ${date(addDays(from, 6))}: ${week
      ? `${counted(week.days, 'Tag', 'Tage')} mit Einträgen, Ø ${whole(week.kcal)} kcal, ${whole(week.protein)} g Eiweiß`
        + (week.partial ? ' (nur heute, der Tag läuft noch)' : '')
      : 'keine Einträge'}`);
  }
  return lines;
}

function balanceLines(data, now) {
  const found = balance(data, now);
  if (found.missing) return [`Noch nicht möglich. Es braucht mindestens: ${found.missing.join('; ')}.`];
  return [
    `Zeitraum ${date(found.from)} bis ${date(found.to)}: ${found.weights} Gewichte, Einträge an ${found.days} `
      + `von ${found.total} Tagen.`,
    `- Im Mittel gegessen: ${whole(found.kcal)} kcal je Tag mit Einträgen`,
    `- Gewicht laut Ausgleichsgerade: ${found.perWeek > 0 ? '+' : ''}${number(found.perWeek, 2)} kg je Woche`,
    `- Grob geschätzter Bedarf (Gegessenes minus Änderung × 7.700 kcal je kg): ${whole(found.need)} kcal`,
    'Das ist eine grobe Rechnung. Wurde etwas nicht eingetragen, fällt sie zu niedrig aus.',
  ];
}

function dayLines(meals, today) {
  const from = addDays(today, 1 - DAYS);
  const days = [...new Set(meals.map((meal) => dayKey(meal.at)).filter((day) => day >= from && day <= today))]
    .sort().reverse();
  if (!days.length) return ['Keine Einträge.'];
  return days.map((day) => {
    const list = mealsOf(meals, day);
    const logged = list.filter(isLogged);
    if (!logged.length) return `- ${date(day)}: noch keine Werte`;
    const { kcal, protein, carbs, fat } = totals(logged);
    const open = list.length - logged.length;
    return `- ${date(day)}: ${whole(kcal)} kcal, ${whole(protein)} g Eiweiß, ${whole(carbs)} g Kohlenhydrate, `
      + `${whole(fat)} g Fett${open ? ` (${counted(open, 'Mahlzeit', 'Mahlzeiten')} ohne Werte)` : ''}`;
  });
}

function values(meal) {
  if (meal.state === 'waiting') return ['wird noch geschätzt, ohne Werte'];
  if (!meal.items.length) return ['ohne Werte'];
  const sum = sums(meal.items, meal.portion);
  return [
    `${whole(sum.kcal)} kcal, ${whole(sum.protein)} g Eiweiß`,
    meal.items.map((item) => `${clean(item.name)} ${whole(item.grams * meal.portion)} g`).join(', '),
  ];
}

function mealLine(meal) {
  const at = new Date(meal.at);
  return `- ${[
    `${date(dayKey(at))} ${two(at.getHours())}:${two(at.getMinutes())}`,
    clean(meal.name) || 'Ohne Namen',
    ...values(meal),
    SOURCES[meal.source],
    meal.state === 'checked' && 'nachgeprüft',
    meal.byHand && 'von Hand korrigiert',
  ].filter(Boolean).join(' · ')}`;
}

function mealLines(meals, today) {
  const from = addDays(today, 1 - MEAL_DAYS);
  const recent = meals.filter((meal) => dayKey(meal.at) >= from && dayKey(meal.at) <= today)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return recent.length ? recent.map(mealLine) : ['Keine Einträge.'];
}

const words = (name, list) => `- ${name}: ${list.map(clean).filter(Boolean).join('; ') || 'nichts eingetragen'}`;

/** @param {{ meals: Meal[], profile: Profile }} data @param {Date} now */
export function aiReport({ meals, profile }, now) {
  const today = dayKey(now);
  const section = (title, lines) => ['', `## ${title}`, ...lines];
  return [
    TASK,
    '',
    `Stand: ${date(today)}`,
    ...section('So sind die Daten zu lesen', READING.map((line) => `- ${line}`)),
    ...section('Meine Angaben', details(profile, now)),
    ...section('Tagesziel und Rechenweg', calculation(profile, now)),
    ...section('Gewicht (letzte 3 Monate)', weightLines(profile.weights, today)),
    ...section('Wochen (letzte 13)', weekLines(meals, now)),
    ...section('Grobe Bilanz der App', balanceLines({ meals, weights: profile.weights }, now)),
    ...section('Tage (letzte 3 Monate)', dayLines(meals, today)),
    ...section('Mahlzeiten der letzten 4 Wochen, neueste zuerst', mealLines(meals, today)),
    ...section('Essensprofil', [
      `- Ernährung: ${DIETS.find(([key]) => key === profile.diet)?.[1] ?? DIETS[0][1]}`,
      words('Mag ich', profile.likes), words('Mag ich nicht', profile.dislikes), words('Vertrage ich nicht', profile.intolerances),
    ]),
    '',
  ].join('\n');
}
