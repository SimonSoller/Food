// Measures how fast and how well the models answer, always with the same invented examples, and notes it in
// messungen.md. Only for a development environment whose network adds the credential for Google: no key is used here.
//   node scripts/measure.js "<note>" hydrogen:brot,kaffee flashLite:brot [label=<picture outside the repository>]
// Each request counts against the free quota (plan.md, chapter 8): preferably shortly before the reset.
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFoods } from '../foods.js';
import { resolveItem, sums } from '../nutrition.js';
import { MODELS } from '../quota.js';
import { labelTask, mealTask, readLabel, readMeal } from '../tasks.js';

const URL_ = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const LOG = new URL('../messungen.md', import.meta.url);
const SECONDS = 60; // nobody waits longer
const has = (items, name) => items.filter((item) => item.name.toLowerCase().includes(name));

// What is said, the kcal to expect as [from, to], and what else must be true of the ingredients.
const MEALS = {
  brot: { text: 'zwei Scheiben Vollkornbrot mit Käse und ein Apfel', kcal: [350, 580] },
  kaffee: { text: 'ein Kaffee mit Milch', kcal: [8, 50], also: (items) => has(items, 'milch').every(({ grams }) => grams <= 80) },
  sprueher: {
    text: 'Pfanne mit Zucchini und zwei Sprühern Öl', kcal: [25, 100],
    also: (items) => has(items, 'öl').length === 1 && has(items, 'öl')[0].grams <= 1.5,
  },
  nudeln: { text: '125 g trockene Spaghetti mit 50 g Pesto aus dem Glas und 20 g Parmesan', kcal: [720, 800] },
  shake: { text: 'Proteinshake Vanille Kirschkuchen', kcal: [90, 280], also: (items) => has(items, 'kuchen').length <= 1 && items.length <= 2 },
  hafer: { text: 'eine Schüssel Haferflocken mit Milch und einer Banane', kcal: [320, 600] },
  ton: {
    spoken: 'Ich hatte zwei Spiegeleier, nein, drei Spiegeleier, und eine Scheibe Toast.', kcal: [270, 520],
    also: (items) => has(items, 'ei').some(({ grams }) => grams >= 140),
  },
};
const LABEL = { kcal100: 443, protein100: 8.9, carbs100: 63.5, fat100: 15.8 }; // what the drawn table says

const dir = mkdtempSync(join(tmpdir(), 'food-measure-'));
const [note, ...args] = process.argv.slice(2);
const pictures = Object.fromEntries(args.filter((arg) => arg.includes('=')).map((arg) => arg.split('=')));
const { foods } = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url)));
const sources = { foods: createFoods(foods), own: new Map() };

function speak(text) {
  const file = join(dir, 'said.wav');
  execFileSync('espeak-ng', ['-v', 'de', '-s', '150', '-w', file, text]);
  return readFileSync(file).toString('base64');
}

function ask(model, task) {
  const file = join(dir, `${model}-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify({
    model: MODELS[model], reasoning_effort: 'low',
    messages: [{ role: 'user', content: [
      { type: 'text', text: task.prompt },
      ...(task.images ?? []).map((data) => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${data}` } })),
      ...(task.audio ? [{ type: 'input_audio', input_audio: { data: task.audio, format: 'wav' } }] : []),
    ] }],
    response_format: { type: 'json_schema', json_schema: { name: 'answer', schema: task.schema } },
  }));
  const from = performance.now();
  return new Promise((resolve) => {
    execFile('curl', ['-s', '-m', String(SECONDS), '-H', 'content-type: application/json', '--data-binary', `@${file}`, URL_],
      { maxBuffer: 1e8 }, (error, out) => {
        const seconds = (performance.now() - from) / 1000;
        if (error) return resolve({ seconds, failure: error.code === 28 ? `keine Antwort in ${SECONDS} s` : 'Netzfehler' });
        try {
          const body = JSON.parse(out);
          const content = body.choices?.[0]?.message?.content;
          if (!content) return resolve({ seconds, failure: `Fehler ${(body[0] ?? body).error?.code ?? 'unbekannt'}` });
          return resolve({ seconds, value: JSON.parse(content) });
        } catch {
          return resolve({ seconds, failure: 'unlesbar' });
        }
      });
  });
}

const text = (n, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });

async function measure(model, name) {
  if (name.startsWith('label')) {
    const answer = await ask(model, labelTask({ images: [readFileSync(pictures[name]).toString('base64')] }));
    const found = answer.value && readLabel(answer.value);
    const right = found && Object.entries(LABEL).filter(([key, value]) => found[key] === value).length;
    return { ...answer, ok: right === 4, said: found ? `${right} von 4 Werten richtig` : answer.failure ?? 'unlesbar' };
  }
  const { text: typed = '', spoken, kcal: [low, high], also = () => true } = MEALS[name];
  const answer = await ask(model, mealTask({ text: typed, audio: spoken ? speak(spoken) : null }));
  const meal = answer.value && readMeal(answer.value);
  if (!meal) return { ...answer, ok: false, said: answer.failure ?? 'unlesbar' };
  const items = meal.items.map((item) => resolveItem(item, sources));
  const total = sums(items).kcal;
  return {
    ...answer, ok: total >= low && total <= high && also(items),
    said: `${text(total)} kcal (${low}–${high}): ${items.map(({ name: food, grams }) => `${food} ${text(grams, 1)} g`).join('; ')}`,
  };
}

const at = new Date();
const plans = args.filter((arg) => !arg.includes('=')).map((arg) => arg.split(':'));
const rows = (await Promise.all(plans.map(async ([model, names]) => {
  const done = [];
  for (const name of names.split(',')) { // one after another, as in the app
    const { seconds, ok, said, failure } = await measure(model, name);
    done.push(`| ${model} | ${name} | ${text(seconds, 1)} s | ${ok ? 'ja' : 'nein'} | ${said.replaceAll('|', '/')} |`);
    console.log(done.at(-1));
    if (failure === 'Fehler 429') break;
  }
  return done;
}))).flat();
const when = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(at);
writeFileSync(LOG, `${readFileSync(LOG, 'utf8').trimEnd()}

### ${when} Uhr
${note}

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
${rows.join('\n')}
`);
rmSync(dir, { recursive: true });
