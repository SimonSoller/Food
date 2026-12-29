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
export const TABS = ['Heute', 'Vorschläge', 'Verlauf', 'Einstellungen'];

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
const browser = () => (shared ||= playwright.chromium.launch());
if (playwright) after(async () => { if (shared) await (await shared).close(); });

/** A fresh profile with a server of its own and one page, which has loaded the app. */
async function openApp({ device, serviceWorker = false }) {
  const server = await startServer();
  const context = await (await browser()).newContext({
    ...playwright.devices[device],
    defaultBrowserType: undefined,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    serviceWorkers: serviceWorker ? 'allow' : 'block',
  });
  context.setDefaultTimeout(8000);
  await context.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  const app = {
    device,
    page,
    context,
    server,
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
      await page.reload();
      await app.ready();
    },
    async tab(name) {
      await app.tabButton(name).click();
      await app.heading(name).waitFor();
    },
  };
  await app.load();
  if (serviceWorker) await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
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
