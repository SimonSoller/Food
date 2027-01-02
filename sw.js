// Offline cache. VERSION is a content hash of the precached files: `npm run stamp`.
const VERSION = '6638513ff25f';
const PREFIX = 'food-';
const CACHE = PREFIX + VERSION;
const PRECACHE = [
  './',
  'index.html',
  'theme.js',
  'style.css',
  'app.js',
  'version.js',
  'types.js',
  'nav.js',
  'db.js',
  'backup.js',
  'copies.js',
  'days.js',
  'dishes.js',
  'estimate.js',
  'foods.js',
  'units.js',
  'habits.js',
  'mine.js',
  'packs.js',
  'tablereport.js',
  'simple.js',
  'fridge.js',
  'gemini.js',
  'nutrition.js',
  'portions.js',
  'goal.js',
  'aireport.js',
  'stats.js',
  'prepared.js',
  'quota.js',
  'suggest.js',
  'tasks.js',
  'upkeep.js',
  'usual.js',
  'checks.js',
  'week.js',
  'shopping.js',
  'ui/essen.js',
  'ui/planned.js',
  'ui/week.js',
  'ui/weekload.js',
  'ui/shopping.js',
  'ui/recipe.js',
  'wav.js',
  'sync.js',
  'sharing.js',
  'data/foods.json',
  'check.js',
  'diet.js',
  'jobs.js',
  'data/dishes.json',
  'ui/dom.js',
  'ui/motion.js',
  'ui/parts.js',
  'ui/number.js',
  'ui/summary.js',
  'ui/usual.js',
  'ui/add.js',
  'ui/manual.js',
  'ui/meal.js',
  'ui/draft.js',
  'ui/zoom.js',
  'ui/photos.js',
  'ui/album.js',
  'ui/share.js',
  'ui/sharing.js',
  'ui/backup.js',
  'ui/estimate.js',
  'ui/jobs.js',
  'ui/review.js',
  'ui/today.js',
  'ui/ideas.js',
  'ui/fit.js',
  'ui/goalfit.js',
  'ui/complete.js',
  'complete.js',
  'ui/chips.js',
  'ui/profile.js',
  'ui/body.js',
  'ui/weight.js',
  'ui/update.js',
  'ui/suggestion.js',
  'ui/history.js',
  'ui/stats.js',
  'ui/stepper.js',
  'ui/chart.js',
  'ui/settings.js',
  'ui/wake.js',
  'ui/voice.js',
  'ui/items.js',
  'ui/stock.js',
  'ui/prepared.js',
  'ui/dishes.js',
  'ui/myfoods.js',
  'ui/foodform.js',
  'ui/packs.js',
  'ui/tablesheet.js',
  'ui/cook.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  // 'reload' bypasses the HTTP cache, so a new version never precaches stale files.
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  // The origin is shared with other GitHub Pages projects: delete only our caches.
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
    .map((key) => caches.delete(key)))));
});

// No automatic skipWaiting: the page decides when it is safe to switch versions.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(respond(request));
});

async function respond(request) {
  const cache = await caches.open(CACHE);
  const navigation = request.mode === 'navigate';
  const cached = await cache.match(request, { ignoreVary: true, ignoreSearch: navigation })
    ?? (navigation ? await cache.match('index.html', { ignoreVary: true }) : undefined);
  return cached ?? fetch(request);
}
