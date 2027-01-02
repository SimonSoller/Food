// Shared setup of the browser tests: static server, browser and pages that fail on any error.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, '');
const BASE = '/Food/';
export const TABS = ['Heute', 'Essen', 'Verlauf', 'Auswertung', 'Mehr'];

let playwright = null;
try {
  playwright = createRequire(import.meta.url)('playwright');
} catch {
  test('Browser tests', { skip: 'Playwright fehlt: npm install -g playwright && npx playwright install chromium' });
}

const DEVICES = ['iPhone 13', 'Pixel 7'];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/**
 * Serves the repository under BASE, as GitHub Pages does. `server.overrides` maps a path below BASE to
 * content served instead of the file, and `server.down` cuts every connection.
 */
async function startServer() {
  const state = { overrides: new Map(), down: false };
  const server = createServer(async (request, response) => {
    if (state.down) {
      request.socket.destroy();
      return;
    }
    const fail = (status) => response.writeHead(status, { 'content-type': 'text/plain' }).end(String(status));
    try {
      const path = decodeURIComponent(request.url.split('?')[0]);
      if (!path.startsWith(BASE)) return fail(404);
      const relative = path.slice(BASE.length) || 'index.html';
      let body = state.overrides.get(relative);
      if (body === undefined) {
        const file = resolve(ROOT, relative);
        if (!file.startsWith(ROOT + sep) || relative.split('/').some((part) => part.startsWith('.'))) return fail(403);
        body = await readFile(file);
      }
      response.writeHead(200, {
        'content-type': TYPES[extname(relative)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      }).end(body);
    } catch {
      fail(404);
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return Object.assign(state, {
    url: `http://127.0.0.1:${server.address().port}${BASE}`,
    close: () => {
      server.closeAllConnections();
      return new Promise((done) => server.close(done));
    },
  });
}

let shared = null; // one browser per test file
const extra = [];
/** For a file that records: a microphone that beeps, allowed without a question. Call it before the first test. */
export const fakeMicrophone = () => extra.push('--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream');
// Nothing but the test server resolves: no test can reach the real Google, whatever a route misses.
const browser = () => (shared ||= playwright.chromium.launch({
  args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...extra],
}));
if (playwright) after(async () => { if (shared) await (await shared).close(); });

export const GOOGLE = 'https://generativelanguage.googleapis.com/';
export const KEY = 'invented-test-key';

/** A meal as the AI answers it, from [name, grams, kcal100, protein100]. */
export const mealAnswer = (name, parts, assumption = '') => ({
  name,
  assumption,
  // Carbs that fit the calories: values that cannot be true are marked as unsure (nutrition.js).
  items: parts.map(([item, grams, kcal100, protein100]) => ({
    name: item, grams, kcal100, protein100, carbs100: Math.max(0, Math.round((kcal100 - 4 * protein100 - 45) / 4)), fat100: 5,
  })),
});

const generated = (value) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] }, finishReason: 'STOP' }],
});

/**
 * Stands in for Google. `answers` are used one per request for a meal, the last one again and again: a meal of
 * mealAnswer(), an HTTP status (400 = refused key), or { value, after } to answer only once `after` resolves.
 * `requests` holds what was asked.
 *
 * In the background: every start takes the next of `background`, the last one again and again: {} never gets done,
 * { value } is done at the first look (or once the test sets it on `starts[i].entry`), { status } refuses the start,
 * { failed: code } ends without an answer, { startAfter } holds the start back. `starts`, `looks` and `drops` hold what
 * was asked.
 */
async function fakeGoogle(context) {
  const google = {
    requests: [],
    answers: [mealAnswer('Testgericht', [['Testzutat', 100, 200, 10]])],
    background: [{}],
    starts: [],
    looks: [],
    drops: [],
    /** A promise and the function that fulfils it, for `after`. */
    gate() {
      let open;
      const after = new Promise((done) => { open = done; });
      return { after, open };
    },
  };
  await context.route(`${GOOGLE}**`, async (route) => {
    const request = route.request();
    const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    const reply = (status, body) => route.fulfill({ status, headers, body: JSON.stringify(body) }).catch(() => {});
    if (request.url().includes('/models?')) {
      google.requests.push({ check: true, key: request.headers()['x-goog-api-key'] });
      return reply(request.headers()['x-goog-api-key'] === KEY ? 200 : 400,
        request.headers()['x-goog-api-key'] === KEY ? { models: [] } : { error: { details: [{ reason: 'API_KEY_INVALID' }] } });
    }
    if (request.url().includes('/interactions')) return interaction(route, reply);
    google.requests.push({ url: request.url(), key: request.headers()['x-goog-api-key'], body: request.postDataJSON() });
    let answer = google.answers.length > 1 ? google.answers.shift() : google.answers[0];
    if (answer?.after) {
      await answer.after;
      answer = answer.value;
    }
    if (answer === 400) return reply(400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } });
    if (typeof answer === 'number') return reply(answer, { error: { code: answer, message: 'invented' } });
    return reply(200, generated(answer));
  });
  return google;

  async function interaction(route, reply) {
    const request = route.request();
    const key = request.headers()['x-goog-api-key'];
    const [, id, action] = request.url().match(/\/interactions(?:\/([^/?]+)(?:\/(cancel))?)?/);
    if (request.method() === 'POST' && !id) {
      const entry = { ...(google.background.length > 1 ? google.background.shift() : google.background[0]) };
      const body = request.postDataJSON();
      const made = { id: `i${google.starts.length + 1}`, model: body.model, body, key, url: request.url(), entry,
        headers: request.headers() };
      google.starts.push(made);
      if (entry.startAfter) await entry.startAfter;
      if (entry.status) return reply(entry.status, { error: { code: entry.status, message: 'invented' } });
      return reply(200, { id: made.id, status: 'in_progress' });
    }
    if (request.method() === 'DELETE' || action) {
      google.drops.push({ id, key, how: action ?? 'delete' });
      return reply(200, {});
    }
    google.looks.push({ id, key });
    const entry = google.starts.find((made) => made.id === id)?.entry;
    if (entry?.failed) return reply(200, { id, status: 'failed', errors: [{ code: entry.failed }] });
    if (!entry?.value) return reply(200, { id, status: 'in_progress' });
    const content = [{ type: 'text', text: JSON.stringify(entry.value) }];
    return reply(200, { id, status: 'completed', steps: [{ type: 'model_output', content }] });
  }
}

// Elements past the edge of the screen, and texts cut off inside their box.
export const cutOff = (page) => page.evaluate(() => {
  const root = document.querySelector('dialog[open]') ?? document.body;
  return [...root.querySelectorAll('*')].filter((el) => {
    if (el.closest('.sr-only, #top-bar, .back-title, dialog.leaving, svg') || !el.getClientRects().length) return false;
    const box = el.getBoundingClientRect();
    if (box.right > innerWidth + 0.5 || box.left < -0.5) return true;
    return el.matches('button, span, strong, small, label, p, h1, h2, a') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
  }).map((el) => `${el.tagName} ${el.className} ${el.textContent.slice(0, 30)}`);
});

/** A fresh profile with a server of its own and one page, which has loaded the app. */
async function openApp({ device, serviceWorker = false, clock, ai = false }) {
  const server = await startServer();
  const context = await (await browser()).newContext({
    ...playwright.devices[device],
    defaultBrowserType: undefined,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: serviceWorker ? 'allow' : 'block',
  });
  context.setDefaultTimeout(8000);
  const google = await fakeGoogle(context);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await context.newPage();
  if (clock) await page.clock.install({ time: new Date(clock) });
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    // The browser reports every refused or failed request itself; those to the fake Google are meant to fail.
    if (message.type() === 'error' && !message.location().url.startsWith(GOOGLE)) errors.push(`console: ${message.text()}`);
    if (message.text().includes(KEY)) errors.push('the key is in the console');
  });

  const app = {
    device,
    page,
    context,
    server,
    google,
    errors,
    heading: (name) => page.getByRole('heading', { name, level: 1, exact: true }),
    tabButton: (name) => page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name, exact: true }),
    async ready() {
      await page.getByRole('heading', { level: 1 }).waitFor();
    },
    async load() {
      await page.goto(server.url);
      await app.ready();
    },
    async reload() {
      // db.js works in order: once this is answered, what the last tap changed is stored.
      await app.db('getValue', 'counter');
      await page.reload();
      await app.ready();
    },
    async tab(name) {
      await app.tabButton(name).click();
      await app.heading(name).waitFor();
    },
  };
  /** Resolves once a tap counts again after a change of screen. */
  app.settle = () => new Promise((done) => setTimeout(done, 400));
  app.button = (name) => page.getByRole('button', { name, exact: true });
  /** The row of a meal in a list, by its name. */
  app.meal = (name) => page.locator('.meal-row').filter({ has: page.getByText(name, { exact: true }) });
  app.summary = () => page.locator('.summary').innerText();
  /** Opens what the settings fold away once the key works. */
  app.unfoldKey = () => page.getByRole('button', { name: /^Schlüssel und Hinweise/ }).click();
  /** Opens one of the folded lists of the food profile, by its title. */
  app.unfold = (title) => page.getByRole('button', { name: new RegExp(`^${title}: `) }).click();
  app.enter = async (text) => {
    await page.getByRole('textbox', { name: 'Was hast du gegessen?' }).fill(text);
    await app.button('Eintragen').click();
  };
  /** Switches the AI on with the invented key, as stored by the settings. */
  app.enableAi = async (key = KEY) => {
    await app.db('putValue', 'ai', { on: true, key });
    await app.reload();
  };
  /** Calls a function of db.js in the page. */
  app.db = (name, ...args) => page.evaluate(async ([method, values]) => {
    const db = await import(new URL('db.js', location.href).href);
    return db[method](...values);
  }, [name, args]);
  try {
    await app.load();
    if (ai) await app.enableAi();
    if (serviceWorker) await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  } catch (error) {
    // Left open, they would keep the test file running for ever.
    await context.close();
    await server.close();
    error.message += `\nErrors in the page:\n${errors.join('\n')}`;
    throw error;
  }
  return app;
}

/** A test on both device profiles, which fails on any error or CSP violation in the page. */
export function onBoth(name, options, fn) {
  if (typeof options === 'function') [options, fn] = [{}, options];
  if (!playwright) return;
  for (const device of DEVICES) {
    test(`${name} [${device}]`, { timeout: 45000 }, async () => {
      const app = await openApp({ ...options, device });
      try {
        await fn(app);
        const csp = await app.page.evaluate(() => window.__csp);
        assert.deepEqual([...app.errors, ...csp.map((v) => `CSP: ${v}`)], [], 'no errors in the page');
      } catch (error) {
        if (app.errors.length) error.message += `\nErrors in the page:\n${app.errors.join('\n')}`;
        throw error;
      } finally {
        await app.context.close();
        await app.server.close();
      }
    });
  }
}

/* Work in the background --------------------------------------------------------------------------------------- */

export const EVENING = '2027-01-05T19:30:00+01:00';

/** Resolves once `fn` is true; for what happens at Google or in the database. */
export async function until(fn, what = 'something') {
  for (let i = 0; i < 160; i += 1) {
    if (await fn()) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  assert.fail(`timed out waiting for ${what}`);
}

/**
 * Resolves once the check is on record at Google: sent and its number stored, or already answered. A reload
 * before that loses it, and a lost check is not sent again for an hour.
 */
export const checkUnderWay = (app) => until(async () => {
  const job = (await app.db('getValue', 'background'))?.check;
  return app.google.starts.length > 0 && (!job || job.requests.some((request) => request.id));
}, 'the check to be under way');

/** A stored estimate, from [name, grams, kcal100]; the names must not be in the food table. */
export const storedMeal = (id, name, parts, extra) => ({
  id, at: '2027-01-05T12:00:00+01:00', source: 'text', input: name.toLowerCase(), name, portion: 1,
  items: parts.map(([item, grams, kcal100]) => ({
    name: item, grams, kcal100, protein100: 10, carbs100: 10, fat100: 5, from: 'ai',
  })),
  assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null, ...extra,
});

/** The answer of a check, from [ref, parts, reason, name]. */
export const checkAnswer = (...checks) => ({
  checks: checks.map(([ref, parts, reason = '', name]) => ({ ref, items: mealAnswer('', parts).items, reason, ...(name && { name }) })),
});

/** Stores the meals and switches the AI on, so that the app starts anew with both. */
export async function seed(app, meals, stored = {}) {
  for (const meal of meals) await app.db('putRecord', 'meals', meal);
  for (const [key, value] of Object.entries(stored)) await app.db('putValue', key, value);
  await app.enableAi();
}

export const visibility = (page, state) => page.evaluate((value) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
}, state);
