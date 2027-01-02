// „Für KI teilen“: one text with a finished question and the data, for an AI the person picks. Never in it: the key,
// pictures, recordings, ids or the year of birth.
import { originOf } from './check.js';
import { countedMeals, judgeDays } from './complete.js';
import { addDays, dayKey, mealsOf } from './days.js';
import { DIETS } from './diet.js';
import { BODY_CHOICES, BODY_NAMES, DIRECTION_NAMES, goalOf, SEX, SPORT, WORK } from './goal.js';
import { sums } from './nutrition.js';
import {
  balance, comparison, DAYS, daytimeShares, dayTotals, energyShares, formulaOf, MINIMUM, PATTERN_DAYS, valuesOf,
  weekdayMeans, weightChange, weightMap, daysFrom, windowOf, WINDOW,
} from './stats.js';
import { portionsText } from './prepared.js';

/** @typedef {import('./types.js').Meal} Meal */
/** @typedef {import('./types.js').Profile} Profile */

const WEEKS = 13;
const MEAL_DAYS = 28;

// Where the values come from, besides what SOURCES says already.
const ORIGINS = {
  quick: 'schnell geschätzt', checked: 'nachgeprüft', adjusted: 'von mir angepasst', table: 'genaue Menge, nach Tabelle',
};
const SOURCES = { photo: 'Foto', text: 'Text', voice: 'Sprache', hand: 'von Hand', prepared: 'vorgekocht', shared: 'von jemandem geteilt', planned: 'aus dem Wochenplan' };

export const aiReportFilename = (now) => `essen-fuer-ki-${dayKey(now)}.txt`;

// Free text stays on its line and cannot open or close a code block.
const clean = (text) => text.replace(/\s+/g, ' ').replace(/`{3,}/g, "'''").trim();
const number = (n, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });
const whole = (n) => number(Math.round(n));
// Under a gram, as a few sprays of oil are, rounding would say 0 g.
const weight = (grams) => (grams < 1 ? number(grams, 1) : whole(grams));
const two = (n) => String(n).padStart(2, '0');
const date = (day) => day.split('-').reverse().join('.');
const counted = (n, one, many) => `${n} ${n === 1 ? one : many}`;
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
  'Tage mit dem Vermerk „unvollständig“ fehlen in allen Schnitten, im Bedarf und in den Mustern.',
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
      ...(steps.fit === 0 ? [] : [`- Angepasst nach meinen Einträgen am ${date(profile.goalFit.day)} (gemessener Bedarf minus `
        + `Formel): ${signed(Math.round(steps.fit), 0)} kcal, also ${whole(steps.need)} kcal zum Halten`]),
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
  return recent.map(({ day, kg }) => `- ${date(day)}: ${number(kg, 1)} kg`);
}

const signed = (n, digits) => `${n > 0 ? '+' : ''}${number(n, digits)}`;

// The averages of „Auswertung“, one line a week, newest first; what has too few values is left out.
function averageLines(meals, totals, weights, today) {
  const eaten = [['kcal', 'kcal'], ['protein', 'g Eiweiß'], ['carbs', 'g Kohlenhydrate'], ['fat', 'g Fett']]
    .map(([name, unit]) => [valuesOf(totals, name), unit]);
  const lines = [];
  for (let week = 0; week < WEEKS; week += 1) {
    // Weights up to the day, food up to the day before: today is not over.
    const day = addDays(today, -7 * week);
    const weighed = windowOf(weights, day, 'weight');
    const values = [
      weighed && `Gewicht ${number(mean(weighed.map(([, kg]) => kg)), 1)} kg`,
      ...eaten.map(([map, unit]) => {
        const window = windowOf(map, addDays(day, -1), 'food');
        return window && `${whole(mean(window.map(([, value]) => value)))} ${unit}`;
      }),
    ].filter(Boolean);
    const logged = [...totals.keys()].filter((key) => key >= addDays(day, -7) && key < day).length;
    if (values.length) lines.push(`- Stand ${date(day)}: ${values.join(', ')}; davor Einträge an ${logged} von 7 Tagen`);
  }
  const rule = `Schnitt der letzten ${WINDOW} Tage, ein Stand je Woche. Essen ab ${MINIMUM.food} eingetragenen Tagen, Gewicht ab `
    + `${MINIMUM.weights} Werten über ${MINIMUM.weightSpan} Tage; fehlende Tage zählen nicht mit, heute zählt beim Essen nicht.`;
  if (!lines.length) return [rule, 'Noch nicht genug Daten.'];
  const moved = weightChange(weights, daysFrom(addDays(today, 1 - DAYS), today));
  return [rule, ...lines, ...(moved
    ? [`- Gewicht seit ${date(moved.from)}: ${signed(moved.delta, 1)} kg, ${signed(moved.perWeek, 2)} kg je Woche `
      + '(erster gegen letzten Schnitt)'] : [])];
}

function balanceLines(data, profile, now) {
  const found = balance(data, now);
  if (found.missing) return [`Noch nicht möglich. Es braucht mindestens: ${found.missing.join('; ')}.`];
  const basis = `Zeitraum ${date(found.from)} bis ${date(found.to)}: ${found.weights} Gewichte, Einträge an ${found.days} `
    + `von ${found.total} Tagen.`;
  const rule = 'Im Mittel Gegessenes minus Änderung laut Ausgleichsgerade × 7.700 kcal je kg. Wurde etwas nicht '
    + 'eingetragen, fällt die Zahl zu niedrig aus.';
  if (!found.usable) return [basis, rule, 'Aus diesen Daten lässt sich nichts Sinnvolles schätzen.'];
  const formula = formulaOf(profile, now);
  return [
    basis,
    rule,
    `- Im Mittel gegessen: ${whole(found.kcal)} kcal je Tag mit Einträgen`,
    `- Gewicht laut Ausgleichsgerade: ${signed(found.perWeek, 2)} kg je Woche`,
    `- Grob geschätzter Bedarf zum Halten: etwa ${whole(found.estimate)} kcal (Spanne ${whole(found.estimate - found.spread)} `
      + `bis ${whole(found.estimate + found.spread)})`,
    ...(formula.value === undefined ? [] : [`- Formel zum Halten: ${whole(formula.value)} kcal`]),
    `- ${comparison(found, formula)}`,
  ];
}

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const percent = (share) => `${whole(share * 100)} %`;

function patternLines(meals, totals, today) {
  const from = addDays(today, 1 - DAYS);
  const logged = [...totals.keys()].filter((day) => day >= from).length;
  const energy = energyShares(totals, from);
  const lines = [
    `Anteil an der Energie (4, 4 und 9 kcal je g; ab ${MINIMUM.food} Tagen mit vollständigen Angaben):`,
    energy ? `- Eiweiß ${percent(energy.protein)}, Kohlenhydrate ${percent(energy.carbs)}, Fett ${percent(energy.fat)}`
      : '- Noch nicht genug Daten.',
    `Kalorien je Wochentag und Verteilung über den Tag (ab ${PATTERN_DAYS} Tagen mit Einträgen, heute zählt nicht):`,
  ];
  if (logged < PATTERN_DAYS) return [...lines, '- Noch nicht genug Daten.'];
  const means = weekdayMeans(totals, from);
  const shares = daytimeShares(meals, from, today);
  return [
    ...lines,
    `- Im Schnitt: ${means.map((value, i) => value !== null && `${WEEKDAYS[i]} ${whole(value)}`).filter(Boolean).join(', ')} kcal`,
    ...(shares ? [`- Frühstück (bis 10:30) ${percent(shares[0])}, Mittag (bis 16 Uhr) ${percent(shares[1])}, Abend ${percent(shares[2])}`] : []),
  ];
}

function dayLines(meals, judged, today) {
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
      + `${whole(fat)} g Fett${open ? ` (${counted(open, 'Mahlzeit', 'Mahlzeiten')} ohne Werte)` : ''}`
      + `${judged.get(day)?.left ? ' (unvollständig, nicht mitgerechnet)' : ''}`;
  });
}

function values(meal) {
  if (meal.state === 'waiting') return ['wird noch geschätzt, ohne Werte'];
  if (!meal.items.length) return ['ohne Werte'];
  const sum = sums(meal.items, meal.portion);
  return [
    `${whole(sum.kcal)} kcal, ${whole(sum.protein)} g Eiweiß${meal.portion === 1 ? '' : ` (${portionsText(meal.portion)})`}`,
    meal.items.map((item) => `${clean(item.name)} ${weight(item.grams * meal.portion)} g`).join(', '),
  ];
}

function mealLine(meal) {
  const at = new Date(meal.at);
  return `- ${[
    `${date(dayKey(at))} ${two(at.getHours())}:${two(at.getMinutes())}`,
    clean(meal.name) || 'Ohne Namen',
    ...values(meal),
    SOURCES[meal.source],
    ORIGINS[originOf(meal)],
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
  const used = countedMeals(meals, profile, now);
  const totals = dayTotals(used, today);
  return [
    TASK,
    '',
    `Stand: ${date(today)}`,
    ...section('So sind die Daten zu lesen', READING.map((line) => `- ${line}`)),
    ...section('Meine Angaben', details(profile, now)),
    ...section('Tagesziel und Rechenweg', calculation(profile, now)),
    ...section('Gewicht, Einzelwerte (letzte 3 Monate)', weightLines(profile.weights, today)),
    ...section('Verlauf in Schnitten (letzte 13 Wochen, neueste zuerst)',
      averageLines(used, totals, weightMap(profile.weights, today), today)),
    ...section('Geschätzter Bedarf (letzte 3 Monate)', balanceLines({ meals: used, weights: profile.weights }, profile, now)),
    ...section('Muster beim Essen (letzte 3 Monate)', patternLines(used, totals, today)),
    ...section('Tage (letzte 3 Monate)', dayLines(meals, judgeDays({ meals, profile }, now), today)),
    ...section('Mahlzeiten der letzten 4 Wochen, neueste zuerst', mealLines(meals, today)),
    ...section('Essensprofil', [
      `- Ernährung: ${DIETS.find(([key]) => key === profile.diet)?.[1] ?? DIETS[0][1]}`,
      words('Mag ich', profile.likes), words('Mag ich nicht', profile.dislikes), words('Vertrage ich nicht', profile.intolerances),
    ]),
    '',
  ].join('\n');
}
