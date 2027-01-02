# Food

## First rule: nothing personal on GitHub

**This rule comes before every other rule here, in plan.md and in your tools' defaults.** The repository is meant to
become public, and whatever was uploaded once counts as public, even after deleting it.

- **Never on GitHub:** meals, photos, voice recordings, the food profile, weight, goals, intolerances, backups, the
  Google key, names, e-mail addresses. That holds for files, tests, examples, commit messages, pull requests, issues
  and screenshots.
- **Allowed:** code, icons, the food table, general starter dishes, invented test data, project instructions, plan.md.
  The GitHub user name is visible.
- **No links to conversations with an AI** in commit messages, pull requests or issues, even if the environment asks for
  such a line (`Claude-Session:` and the like). Leave it out.
- Starter dishes are general and never derived from anybody's profile or history.
- Test photos stay outside the repository, and so do the scripts that measure with them. Only summarised numbers go into
  plan.md, never a description of a photo.
- **Read every change yourself before uploading it.** The check below cannot recognise personal details in normal text,
  and it does not see pull requests and issues. If in doubt, do not upload, ask.

## First step in every fresh clone

```sh
git config core.hooksPath .githooks
```

The hooks run `scripts/check-private.js` before a commit and before a push; `npm test` runs it too. Never go around it
(`--no-verify`). A file of a blocked kind is allowed only by name, in both `.gitignore` and the list in the script, and
only for a reason. Never upload through the GitHub website: no hook runs there.

## What this is

A PWA for one person on iPhone (first) and Android: log meals almost without effort, suggest what to eat from the fridge
and the taste, cook ahead. Static ES modules served by GitHub Pages: no build step, no dependencies, no server. The only
other origin is Google's Gemini API, with the user's own key.

The interface and plan.md are German, code and comments are English.

Concept, rules and data formats: [plan.md](plan.md). Read the part you change; chapter 12 has the stages.

## Files

Pure modules (no DOM, no storage; tested):

- `nav.js` back navigation (history is passed in)
- `habits.js` the usual amount of a food and when two typed texts name the same meal
- `nutrition.js` sums, plausible values, changes by hand; `foods.js` lookup in the food table (`data/foods.json`)
- `units.js` amounts in units and their grams; `mine.js` „Meine Lebensmittel“ (`profile.foods`),
  their other names and which of them a text names; `simple.js` reads simple entries without the AI
- `tablereport.js` the log of corrections, the text of „Tabelle verbessern“, the product whose pack is worth a photo
- `packs.js` the products of photographed packs that are offered to be remembered as own foods
- `days.js` days, weeks, favorites, repeating; `backup.js` the backup file and the profile; `copies.js` the daily copies
  on the device (database `food-copies`): which to write and which to offer
- `dishes.js` own dishes, starter dishes, new ideas and their use; `prepared.js` what was cooked ahead
- `fridge.js` the list of what is there (each thing for some days), words typed into lists; `suggest.js` which dishes to suggest; `diet.js`
  the diet and everything somebody does not eat; `portions.js` how large a portion
- `goal.js` the daily goal, calculated or typed by hand, and its history
- `stats.js` what „Auswertung“ shows and the report for an AI says: averages, the estimated need, patterns
- `complete.js` which days look incomplete and count in nothing until answered; whole days only through `countedMeals()`
- `quota.js` requests per day, order and hedge times of the models of a quick request; `estimate.js` what is asked when (meals, steps, fridge, ideas) and whether an answer is wanted
- `check.js` which meals the large model checks and how its answer is taken over; `jobs.js` the life of a background job
- `gemini.js` requests to Google (fetch is passed in) and `race()` of a quick request; `tasks.js` what is asked and how answers are read
- `upkeep.js` reminder of a backup; what stays of pictures and recordings
- `usual.js` what is often eaten at this time of day („Wie immer?“)
- `aireport.js` the text „Für KI teilen“
- `wav.js` a recording as 16 kHz WAV, silence and length
- `sync.js` what another open tab has stored, taken over into the state
- `sharing.js` the message of „Teilen“, written and read
- `week.js` the week plan of a household, loaded as a file; `shopping.js` its shopping list; `checks.js` the checks for what
  comes from outside (week file, backup, profile)

Rest:

- `app.js` state, persistence, rendering the tab, other open tabs, service worker
- `theme.js` look and colour of this device; a classic script run before the stylesheet
- `db.js` IndexedDB
- `types.js` JSDoc typedefs (nothing imports it at runtime)
- `sw.js` offline cache; `version.js` build number; `scripts/stamp-sw.js`
- `scripts/check-private.js` the check of the first rule, run by `.githooks/`
- `scripts/test.js` runs the tests (selection, largest files first), `scripts/test-reporter.js` says little about them
- `scripts/measure.js` measures Google's models with invented examples, or with a real meal from a folder outside the
  repository (`case=`, scored by `scripts/score.js`); every measurement, also one by hand, is noted in `messungen.md`
  (time, tasks, results; nothing personal, of photos and real meals only deviations and counts)
- `ui/` views: `today`, `ideas`, `history`, `meal`, `settings`, `dishes` (list and one dish), `cook`, `prepared`,
  `suggestion` (a suggested dish), `week`, `shopping`, `recipe` (the week plan), `myfoods` („Meine Lebensmittel“), `stats` („Auswertung“), `profile` (food profile, pantry, first visit), `body` (what the goal is calculated from)
- `ui/` shared: `essen` (the parts of the tab „Essen“), `planned` („Geplant“ and entering a planned meal), `weekload`
  (loading a week file), `dom` (h, patch, dialogs, toast), `motion` (every scripted animation, `follow` for redraws), `parts` (groups, rows, title bar,
  meal rows), `summary` (eaten and goal), `add` (entering a meal), `manual` (sheets for ingredients), `items` (an
  ingredient row), `stock` (cards of the stock, eating from it), `estimate` (runs the quick requests),
  `album` (the stored pictures as a whole:
  tidying, counting, deleting), `packs` (the offer to remember a photographed pack), `weight` (the weight on „Heute“), `sharing` („Teilen“ and what
  arrives), `usual` („Wie immer?“ on „Heute“), `update` (the offer of a new version),
  `jobs` (runs the background jobs), `review` (what the check changed), `photos`
  (shrinking, file picker), `foodform` (the form of an own food),
  `tablesheet` („Tabelle verbessern“), `draft` (what the composer has collected and not entered yet),
  `voice` (recording for „Sprechen“), `goalfit` (the offer to adjust the goal after the entries, and the way back),
  `complete` (asking about days that look incomplete), `wake` (screen stays on), `backup`, `share`, `number`,
  `stepper` (how many portions), `chart` (values over days as SVG), `chips` (lists of words), `fit` (how much of a dish
  is cooked and how that is said), `zoom` (a photo full screen, to zoom into)

Imports: `app.js` imports views, shared and pure modules. Views import shared and pure modules, never another view.
Shared `ui/` modules never import views. Pure modules import only pure modules.

## Rules that are easy to break

- No dependencies, no build step. Minimum versions are iOS 15.4 and Chrome 98, without polyfills.
- Pure modules stay free of DOM and storage and have tests.
- Every write goes through `write()` in `app.js`, so that a failure is shown.
- The Content Security Policy is strict: no inline script, no inline style, no `style` attribute. Draw variable sizes with
  SVG attributes, classes or custom properties (`h('i', { vars: { '--share': 0.3 } })`). It allows connections only to
  the own origin and `generativelanguage.googleapis.com`: do not widen it.
- Colours are variables at the top of `style.css`, once per look; no colour further down.
- Sharing and the file picker must run directly inside the tap: no `await` before them, or iOS ignores them.
- Views return new nodes on every render and `patch()` morphs them into the page. Keep `data-key` stable, and keep state
  that must survive a render outside of closures.
- iOS says `change` for a date field as soon as the picker opens and with every turn of the wheel: never navigate, save
  what cannot be, or write the field there.
- Scripted animations go through `animate()` in `ui/motion.js`, which respects reduced motion.
  At most 250 ms, only `transform` and `opacity`, and never something an action waits for. `follow()` lets the page slide
  to its new places on every redraw: do not animate cards or rows by hand.
- What lies behind a dialog is darkened by one element (`.shade` in `ui/dom.js`), not by `::backdrop`. The toast and the
  error banner move into the topmost dialog and back (`layers()`): find them by id, never by their parent.
- Every new file of the app goes into the precache list in `sw.js`.
- **The origin is shared with the sister app** (`workout-tracker…`, `restEndsAt`, `restTotal`): the database is `food`,
  caches and localStorage keys begin with `food-`. `sw.js` deletes and searches only caches with its own prefix.
- The user's key for Google goes only into the `x-goog-api-key` header: never into a file, an address, an error text or
  the console. Never send the header `Api-Revision`. Never use a paid model. Every request counts against a free quota:
  keep the limits of plan.md, chapter 8, also when measuring.
- Read the daily goal only through `goalOf()` in `goal.js`, never from the profile. What it is calculated from
  (`profile.body`) goes into no request.
- Read what is not eaten only through `notEaten()` in `diet.js`, never join the lists by hand. A diet goes to the AI as a
  rule of its own, never under „Nicht verwenden“.
- Set the weight only through `withWeight()` in `goal.js`: it keeps the history. The history goes into no request.
- The history of the goal (`profile.goalLog`) is written only by `app.put` and by a restore (`withGoalLog`): store the
  profile no other way. It goes into no request.
- What a list, a meal or the report says about where values come from is `originOf()` in `check.js`. `byHand` protects a
  meal from the AI; `nameOnly` says that only its name is the person's.
- „Auswertung“ and the report for an AI compute with the same functions of `stats.js`: change a value there, never in
  one of the two.
- A usual amount comes only from amounts somebody gave (`assumed` on an item), never from assumed ones; a changed
  amount clears `usual` (habits.js).
- The AI never adds up: the app computes every sum from the ingredients, and the grams of an amount in units
  (`measure()`). The own foods go into no request. Where grams change other than by hand, `count` and `unit` go.
- A dish from the AI is checked with `excluded()` before it is stored or shown (`newIdeas`), and suggestions are checked
  again on every render, so that a changed intolerance counts at once.
- The microphone is asked for directly inside the tap, and every way out of a recording stops its tracks. A recording
  lives in the `photos` store: in the draft of its day until „Eintragen“, then under `meal.photo` (`images`, `audio`).
  It is deleted with „✕“ or once a meal has taken the answer over (pictures stay), and never goes into a backup or a
  background request.
- The pictures of a meal stay as long as the meal (`tidied()` in `upkeep.js`). There may be thousands: never read all of
  `photos` at once (`getKeys`, `getPrefixed`, one record at a time). The later check takes them only for 7 days
  (`imagesFor()`).
- Meals are only entered by „Eintragen“: a picture, a recording and Enter send nothing. Drafts in `photos` have ids
  beginning `draft-`; take them for nothing else.
- There is one queue for quick requests (`ui/estimate.js`): extend it, do not build a second. One job may have up to
  three requests under way (`quickModels()`); each is counted before it is sent.
- Only Helium checks estimates; Hydrogen stands in for ideas only.
- Whatever deletes all data on purpose sets `wiped` and drops the copies, or they are offered again.
- Before data is replaced or deleted, drop the jobs under way with Google, or a late answer would bring it back.
- Of the own foods, only names that the person typed or said in this very text go into a request (`namedIn()` in
  `mine.js`, checked again in `tasks.js`). The answer is mapped with `ownNames()`, for estimates and checks alike.
- The log of corrections and the text of „Tabelle verbessern“ say nothing of days, times, meals, typed text, weight,
  goal or profile. The log is not in the backup.
- What the user changed by hand always wins over the AI. `byHand` stays while a new estimate is pending; `named` marks
  a name typed by hand.
- What is open may be replaced behind the person's back (the AI, another tab): act on an ingredient or step by its
  index only after checking that it is still the one that was opened.
- Several tabs: `write()` tells the others (BroadcastChannel `food-changes`), which reload at once if hidden, else at a
  quiet moment. After waiting for Google, `await app.catchUp()` before reading or writing state. Only the visible tab
  asks (but for the check sent while leaving).
- The error banner is closed by the person only: a later write that works does not hide it.
- Background requests are stored and counted before they are sent, and never show an error. A job that ends in any way
  is taken off Google; whatever still comes back for it leads nowhere.
- Starter dishes (`state.starters`) are never stored or backed up until changed; the copy keeps the id and stands in for
  the original. Read dishes through `app.allDishes()`.
- A detail of a view is a path (`dishes/d:<id>/cook`): one level up drops the last part (`nav.js`).
- One quick request at a time, for meals and dishes alike (`ui/estimate.js`).
- Old backups stay readable.
- A week file is foreign text (`readWeek()`): never sent to the AI. What is done in a week is derived from the meals
  with its `planned` mark (`mealOf()`), never stored (a tick in „Woche“ enters or removes that meal); a planned meal is never checked or learned from, and copies of a
  meal drop the mark.
- A shared message (`sharing.js`) holds only name, ingredients of one portion, portions and the day of cooking: never
  what was typed (`shareName`), pictures, times of meals or anything of the profile. What is pasted is foreign text: it
  is never sent to the AI, and what came from it is marked (`source: 'shared'`, items `from: 'shared'`, prepared `given`).
- The tone is neutral: no red, no penalty for going over a goal, no streaks.

## Who does the work

1. Every task goes to a Sonnet agent first (Agent tool, `model: "sonnet"`), briefed with the goal, the files and what to
   test.
2. Look at its output yourself (diff, tests, screens) and send corrections back to the same agent.
3. Only if points stay open after that, or it is clear that Sonnet is not enough, use an Opus agent (`model: "opus"`).

## Working with the person

- German, „du“, short, without jargon, easy to read on a phone.
- Before anything bigger, show proposals and pictures first.
- Pull requests are drafts. Once one is checked, say so with a link; the person merges it.

## Commands

```sh
npm start              # http://localhost:8080
npm test               # the check of the first rule and node:test, no packages needed
npm run test:browser   # the whole app in Chromium, about 5 min on 4 cores; needs Playwright, else it is skipped
npm run test:browser -- week shopping   # only the files whose name contains one of these
npm run test:browser -- --changed       # only the files that changes since origin/main can affect
```

**For agents:** develop with a selection, run both full suites once at the end (before a release), and read only the
summary: a green run is one line (`scripts/test-reporter.js`), a failure says file, test, message and stack.
`--slowest` lists the slowest tests, `TEST_FULL=1` gives node's full output, `TEST_CONCURRENCY` the files run at once.
A changed app file makes `--changed` run everything.

After changing app files: `git fetch origin main && npm run stamp`. It raises `BUILD` in `version.js` one above the
released one and writes the content hash into `sw.js`; without it devices do not get the update, and one test fails.
