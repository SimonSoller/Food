// Measures how fast and how well the models answer, always with the same invented examples, and notes it in
// messungen.md. A „Fotofall“ measures a real meal instead; its folder stays outside the repository (see below).
// Only for a development environment whose network adds the credential for Google: no key is used here.
//   node scripts/measure.js "<note>" hydrogen:brot,kaffee flashLite:brot [label=<picture outside the repository>]
//   node scripts/measure.js "<note>" flashLite:fall/foto,fall/text helium:fall/foto case=<folder>
// The folder (its name, up to three letters or digits, is the case's letter) holds JPEGs and case.json:
//   { kcal, protein, text, parts: [{ match, grams }], label: [{ match, image, kcal100, protein100, carbs100, fat100 }],
//     inputs: { <name>: { images?: [<file>], text?: true } } }
// pruefen/<input> (e.g. helium:pruefen/foto) does what the app does when an estimate is checked later: it starts from the
// newest Flash-Lite answer for that input in answers.jsonl.
// messungen.md gets deviations and counts only; the full answers go into answers.jsonl in that folder.
// Each request counts against the free quota (plan.md, chapter 8): preferably shortly before the reset.
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { applyChecks, snapshot } from '../check.js';
import { createFoods } from '../foods.js';
import { resolveItem, sums } from '../nutrition.js';
import { MODELS } from '../quota.js';
import { checkTask, fryingOil, joinSaid, labelTask, mealTask, readChecks, readLabel, readMeal } from '../tasks.js';
import { score } from './score.js';

const URL_ = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const LOG = process.env.MEASURE_LOG || new URL('../messungen.md', import.meta.url); // elsewhere for a trial
const seconds_ = (model) => (model === 'helium' ? 170 : 60); // nobody waits longer
const AT_ONCE = (model) => (model === 'helium' ? 3 : 1);
const WITHIN = 0.15; // of the reference calories of a Fotofall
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

const [note, ...args] = process.argv.slice(2);
const pictures = Object.fromEntries(args.filter((arg) => arg.includes('=')).map((arg) => arg.split('=')));
const { foods } = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url)));
const sources = { foods: createFoods(foods), own: new Map() };
const running = new Set();
let requests = 0;

/** The case folder, refused inside a repository: nothing of it may ever be uploaded. */
function openCase(folder) {
  const path = realpathSync(folder);
  for (let up = path; ; up = dirname(up)) {
    if (existsSync(join(up, '.git'))) throw new Error('The case folder must be outside the repository.');
    if (up === dirname(up)) break;
  }
  if (!/^[a-z0-9]{1,3}$/i.test(basename(path))) {
    throw new Error('Name the case folder with up to three letters or digits: the name is logged.');
  }
  const reference = JSON.parse(readFileSync(join(path, 'case.json'), 'utf8'));
  return { path, letter: basename(path).toUpperCase(), reference };
}
const fall = pictures.case ? openCase(pictures.case) : null;
const dir = mkdtempSync(join(tmpdir(), 'food-measure-'));

/** What one input of the case sends. */
function caseInput(name) {
  const input = fall?.reference.inputs[name];
  if (!input) throw new Error(`No input „${name}“ in the case (case=<folder>).`);
  const files = input.images ?? [];
  return {
    text: input.text ? fall.reference.text : '',
    images: files.map((file) => readFileSync(join(fall.path, file)).toString('base64')),
    // Of the pack values, those whose picture is sent (`image`; without it, always).
    label: (fall.reference.label ?? []).filter(({ image }) => !image || files.includes(image)),
  };
}

const record = (entry) => appendFileSync(join(fall.path, 'answers.jsonl'), `${JSON.stringify(entry)}\n`);

/** The newest estimate of Flash-Lite for an input, as measured before. */
function estimateOf(name) {
  const file = join(fall.path, 'answers.jsonl');
  const found = (existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []).filter(Boolean).map((line) => JSON.parse(line))
    .findLast((entry) => !entry.kind && entry.model === 'flashLite' && entry.input === name && entry.items);
  if (!found) throw new Error(`No Flash-Lite estimate for „${name}“ in answers.jsonl: measure flashLite:fall/${name} first.`);
  return found;
}

function speak(text) {
  const file = join(dir, 'said.wav');
  execFileSync('espeak-ng', ['-v', 'de', '-s', '150', '-w', file, text]);
  return readFileSync(file).toString('base64');
}

function ask(model, task) {
  const file = join(dir, `${model}-${++requests}.json`);
  const limit = seconds_(model);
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
    const child = execFile('curl', ['-s', '-m', String(limit), '-H', 'content-type: application/json', '--data-binary', `@${file}`, URL_],
      { maxBuffer: 1e8 }, (error, out) => {
        running.delete(child);
        const seconds = (performance.now() - from) / 1000;
        if (error) return resolve({ seconds, failure: error.code === 28 ? `keine Antwort in ${limit} s` : 'Netzfehler' });
        try {
          const body = JSON.parse(out);
          const content = body.choices?.[0]?.message?.content;
          if (!content) return resolve({ seconds, failure: `Fehler ${(body[0] ?? body).error?.code ?? 'unbekannt'}` });
          return resolve({ seconds, value: JSON.parse(content) });
        } catch {
          return resolve({ seconds, failure: 'unlesbar' });
        }
      });
    running.add(child);
  });
}

const text = (n, digits = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: digits });

const percent = (share) => `${share < 0 ? '−' : '+'}${text(Math.abs(share) * 100)} %`;

const logged = (answer) => (answer.failure ? { failure: answer.failure } : { value: answer.value });
const full = (items) => items.map((item) => `${item.name} ${text(item.grams, 1)} g (${item.from})`).join('; ');
const within = (result) => result.kcalOff !== null && Math.abs(result.kcalOff) <= WITHIN;
const values = (items) => JSON.stringify(items.map((item) =>
  [item.name, item.grams, item.kcal100, item.protein100, item.carbs100, item.fat100]));

/** A score as numbers only; with `after`, each value before and after. */
function summary(before, after) {
  const change = (show) => (after ? `${show(before)} → ${show(after)}` : show(before));
  const either = (key) => before[key] !== null && (!after || after[key] !== null);
  return [
    either('kcalOff') && `Kalorien ${change((r) => percent(r.kcalOff))}`,
    either('proteinOff') && `Eiweiß ${change((r) => percent(r.proteinOff))}`,
    `${change((r) => r.found)} von ${before.parts} Zutaten`,
    `${change((r) => r.extra)} zu viel`,
    after ? (before.oil || after.oil) && `Öl dazu ${change((r) => (r.oil ? 'ja' : 'nein'))}` : before.oil && 'dazu Öl',
    either('gramsOff') && `Mengen im Mittel ${change((r) => `${text(r.gramsOff * 100)} %`)} daneben`,
    before.labelsOf > 0 && `Packungswerte ${change((r) => r.labels)} von ${before.labelsOf}`,
  ].filter(Boolean).join(', ');
}

async function measureCase(model, name) {
  const { label, ...sent } = caseInput(name);
  const answer = await ask(model, mealTask(sent));
  const meal = answer.value && readMeal(answer.value, { pictured: sent.images.length > 0 });
  const items = meal && fryingOil(meal.items, sent.text).map((item) => resolveItem(item, sources));
  const result = items && score(items, { ...fall.reference, label });
  record({
    at: new Date().toISOString(), model, input: name, seconds: answer.seconds,
    ...(meal ? { name: meal.name, assumption: meal.assumption, items, score: result, value: answer.value } : logged(answer)),
  });
  if (!result) return { ...answer, ok: false, said: answer.failure ?? 'unlesbar' };
  console.log(`${model} ${name}: ${text(result.kcal)} kcal, ${text(result.protein)} g Eiweiß: ${full(items)}. ${meal.assumption}`);
  return { ...answer, ok: within(result), said: summary(result) };
}

// As ui/jobs.js checks one meal (check.js): the answer only counts where the app would take it over.
async function measureCheck(model, name) {
  const { label, text: input, images } = caseInput(name);
  const estimate = estimates.get(name);
  const meal = {
    id: 'fall', name: estimate.name, input, items: estimate.items, assumption: estimate.assumption, state: 'estimated',
  };
  const answer = await ask(model, checkTask([{ ...meal, ref: 1, images, products: [] }]));
  const checks = answer.value && readChecks(answer.value, [1]);
  const sentAs = snapshot([meal]).map((was) => (images.length ? { ...was, seen: true } : was));
  const oiled = checks?.map((check) => ({ ...check, items: fryingOil(check.items, input, { had: meal.items }) }));
  const [checked] = oiled ? applyChecks([meal], sentAs, oiled, (raw) => resolveItem(raw, sources), sources).updates : [];
  const reference = { ...fall.reference, label };
  const before = score(meal.items, reference);
  const after = score((checked ?? meal).items, reference);
  record({
    at: new Date().toISOString(), kind: 'check', model, input: name, seconds: answer.seconds,
    ...(checks ? { name: (checked ?? meal).name, assumption: (checked ?? meal).assumption, items: (checked ?? meal).items,
      taken: !!checked, review: !!checked?.review, score: after, value: answer.value } : logged(answer)),
  });
  if (!checks) return { ...answer, ok: false, said: answer.failure ?? 'unlesbar' };
  console.log(`${model} ${name} geprüft: ${text(after.kcal)} kcal, ${text(after.protein)} g Eiweiß: ${full((checked ?? meal).items)}. ${checks[0].reason}`);
  const changed = checked && values(meal.items) !== values(checked.items);
  return { ...answer, ok: within(after), said: changed ? summary(before, after) : 'nichts geändert' };
}

async function measure(model, name) {
  if (name.startsWith('fall/')) return measureCase(model, name.slice(5));
  if (name.startsWith('pruefen/')) return measureCheck(model, name.slice(8));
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
  const items = fryingOil(meal.items, joinSaid(typed, meal.said)).map((item) => resolveItem(item, sources));
  const total = sums(items).kcal;
  return {
    ...answer, ok: total >= low && total <= high && also(items),
    said: `${text(total)} kcal (${low}–${high}): ${items.map(({ name: food, grams }) => `${food} ${text(grams, 1)} g`).join('; ')}`,
  };
}

const at = new Date();
const plans = new Map(); // model -> its tasks, in the order given
const tasks = [];
const estimates = new Map(); // input -> what a check starts from
for (const arg of args.filter((entry) => !entry.includes('='))) {
  const [model, names] = arg.split(':');
  for (const name of names.split(',')) {
    const [kind, input] = name.split('/');
    if (kind === 'fall' || kind === 'pruefen') caseInput(input); // fail before anything is asked
    if (kind === 'pruefen') estimates.set(input, estimateOf(input));
    const task = { model, name, row: null };
    tasks.push(task);
    plans.set(model, [...(plans.get(model) ?? []), task]);
  }
}

let written = false;
function writeLog() {
  const rows = tasks.map((task) => task.row).filter(Boolean);
  if (written || !rows.length) return;
  written = true;
  const when = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(at);
  writeFileSync(LOG, `${readFileSync(LOG, 'utf8').trimEnd()}

### ${when} Uhr
${note}

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
${rows.join('\n')}
`);
}

function finish() {
  for (const child of running) child.kill();
  writeLog();
  rmSync(dir, { recursive: true, force: true });
}
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
  process.on(signal, () => {
    finish();
    process.exit(code);
  });
}

async function run(model, queue) {
  let next = 0;
  let exhausted = false;
  const worker = async () => {
    while (!exhausted && next < queue.length) {
      const task = queue[next++];
      const { seconds, ok, said, failure } = await measure(model, task.name);
      const [kind, input] = task.name.split('/');
      const label = input ? `Fall ${fall.letter}, ${input}${kind === 'pruefen' ? ', nachgeprüft' : ''}` : task.name;
      task.row = `| ${model} | ${label} | ${text(seconds, 1)} s | ${ok ? 'ja' : 'nein'} | ${said.replaceAll('|', '/')} |`;
      console.log(task.row);
      if (failure === 'Fehler 429') exhausted = true;
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE(model) }, worker));
}

try {
  const results = await Promise.allSettled([...plans].map(([model, queue]) => run(model, queue)));
  const broken = results.find((result) => result.status === 'rejected');
  if (broken) throw broken.reason;
} finally {
  finish();
}
