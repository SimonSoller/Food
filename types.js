// The shapes of the data, as JSDoc typedefs for readers and editors. Nothing imports this file at runtime.
// Use them as `/** @typedef {import('./types.js').State} State */`.

/**
 * @typedef {{ name: string, grams: number, kcal100: number | null, protein100: number | null,
 *   carbs100: number | null, fat100: number | null, from: 'hand' | 'table' | 'ai' | 'mine' | 'label' | 'shared', unsure?: true,
 *   assumed?: boolean, usual?: true, weighed?: true, seen?: true, count?: number, unit?: string }} Item
 *   `grams` for one portion; `count`, `unit`: the amount as it was said, see units.js; `mine`: values of an own food;
 *   `shared`: from a message of somebody else (sharing.js);
 *   `assumed`: nobody gave the amount (false: said, seen or typed; older items have none); `usual`: taken from earlier meals
 *   (habits.js); `weighed`: the weight of one unit was read from a pack;
 *   `seen`: it was estimated from the picture of the food.
 */

/**
 * @typedef {{ id: string, at: string, source: 'photo' | 'text' | 'voice' | 'hand' | 'prepared' | 'shared' | 'planned', input: string,
 *   planned?: { week: string, day: string, slot: 'breakfast' | 'lunch' | 'snack' | 'dinner', n: number },
 *   name: string, portion: number, items: Item[], assumption: string, state: 'waiting' | 'estimated' | 'checked',
 *   byHand: boolean, named?: true, nameOnly?: true, typed?: true, again?: true, favorite: boolean, photo: string | null, exact?: true,
 *   review?: { before: { name: string, items: Item[], portion: number, assumption?: string }, reason: string },
 *   noPack?: string[] }} Meal
 *   `planned`: which meal of which week it is (week.js); that it is done is read from this; `byHand`: the AI must not overwrite it; `nameOnly`: only the name is the person's; `typed`: a spoken text that was
 *   corrected by typing; `again`: a copy made with „nochmal“ or from the favorites; `noPack`: generic names of this meal
 *   whose pack has been answered (packs.js); not in a backup, where no meal keeps its picture
 */

/** @typedef {{ id: string, at: number, images: string[], audio?: string }} Photo pictures (base64 JPEG) and, from
 *   „Sprechen“, a recording (base64 WAV); a meal or the fridge job names it in `photo`. A meal keeps its pictures for
 *   good, the recording only until it is read */

/**
 * @typedef {{ tries: number, at: number, error: string | null, redo?: boolean, photo?: string, removed?: string[],
 *   slot?: 'breakfast' | 'lunch' | 'dinner', prep?: boolean }} Job `photo`, `removed`: reading the fridge (the stored
 *   pictures and recording, what was taken out meanwhile); `slot`, `prep`: new ideas
 */

/** @typedef {{ kind: 'check' | 'ideas', at: number, snapshot?: { id: string, print: string }[],
 *   requests: { model: string, at: number, id: string | null, result: string | null, ended?: number,
 *   looked?: number }[] }} BackgroundJob see jobs.js; `snapshot`: the meals to check, see check.js */

/** @typedef {{ check: BackgroundJob | null, ideas: BackgroundJob | null, checks: number[], lastIdeas: number | null,
 *   lastChange: number | null, gone: string[], tried?: { id: string, print: string, at: number }[], overload?: number | null }} Background
 *   `checks`: when the checks of this quota day were started; `tried`: the meals sent in the last hour, not to be
 *   sent again as they were; `lastIdeas`: when the last ideas job was started; `lastChange`: when a meal was last added or changed; `gone`: models Google answered 404 for; `overload`: when a check last
 *   brought nothing as Google was overloaded */

/** @typedef {{ day: string, items: { name: string, mustGo?: boolean, added?: string }[] }} Fridge what is there; `day`: when it
 *   was stored, `added`: when the thing came (without it: on `day`) */

/** @typedef {{ id: string, name: string, minutes: number, reheats: boolean, items: Item[], steps: string[],
 *   origin: 'starter' | 'own' | 'idea', why?: string, createdAt?: number }} Dish
 *   `items` for one portion; `minutes` 0: unknown. */

/** @typedef {{ id: string, dishId: string, name: string, cookedAt: string, portions: number, left: number,
 *   items: Item[], potGrams: number | null, askedAt?: string, shared?: true, others?: number,
 *   given?: true }} Prepared
 *   `items` for one portion; `potGrams` is what all `portions` weigh; `shared`: the pot held food for others too, `others`
 *   portions of it;
 *   `given`: somebody else cooked it and shared it, eaten it counts as `source: 'shared'`. */

/** @typedef {{ name: string, aliases: string[], group: 'protein' | 'veg' | 'side', kcal100: number,
 *   protein100: number, carbs100: number, fat100: number }} Food */

/** @typedef {{ kind: 'hand' | 'check', ref: string, name: string, count?: number, unit?: string,
 *   before: { grams: number, kcal100: number | null, protein100: number | null } | null,
 *   after: { grams: number, kcal100: number | null, protein100: number | null } | null }} Correction
 *   a changed ingredient for „Tabelle verbessern“, see tablereport.js; `ref`: the id of the meal, never exported;
 *   null: it was not there before, or is gone */

/**
 * @typedef {{ app: 'food', kind: 'week', version: 1, name: string, start: string, people: { id: string, name: string }[],
 *   dishes: { id: string, name: string, minutes: number, steps: string[],
 *     portions: Record<string, { name?: string, items: Item[] }> }[],
 *   days: { day: string, notes: string[], meals: { slot: 'breakfast' | 'lunch' | 'snack' | 'dinner', dish: string, cook?: string }[] }[],
 *   shopping: string[], goods: { name: string, shelf: string, items?: string[], each?: number, factor?: number, unit?: 'ml',
 *     home?: true, first?: true }[],
 *   extras: { name: string, amount?: string, shelf: string, day?: string }[] }} WeekPlan the file, see plan.md, chapter 7a
 */

/** @typedef {{ plan: WeekPlan, me: string, ticked: Record<string, true>, own: { id: string, name: string, done: boolean }[],
 *   skipped: Record<string, true> }} Week a plan as stored: whose phone this is, and what was ticked and left out here */

/** @typedef {{ id: string, name: string, aliases?: string[], kcal100?: number, protein100?: number, carbs100?: number, fat100?: number,
 *   units?: Record<string, number> }} OwnFood values per 100 g and grams per unit, see mine.js */

/** @typedef {{ sex: 'f' | 'm' | 'x' | null, born: number | null, height: number | null, weight: number | null,
 *   work: 'sit' | 'mixed' | 'stand' | 'heavy' | null, sport: 'none' | 'one' | 'two' | 'more' | null }} Body
 *   what the goal is calculated from (goal.js); 'x': no answer; `born`: the year; cm and kg */

/** @typedef {{ goal: { kcal: number | null, protein: number | null, direction: 'lose' | 'keep' | 'gain', auto: boolean },
 *   body: Body, weights: { day: string, kg: number }[], goalLog: { day: string, kcal: number | null, protein: number | null }[],
 *   diet: 'all' | 'vegetarian' | 'vegan', likes: string[], dislikes: string[], intolerances: string[], pantry: string[], dishes: object,
 *   portions: object, shares: { breakfast: number, lunch: number, dinner: number }, foods: OwnFood[],
 *   noPack?: string[], goalFit?: { kcal: number, day: string },
 *   days?: Record<string, boolean> }} Profile
 *   `noPack`: normalized names of products whose pack is never asked for again
 *   `weights`: the history, see withWeight() in goal.js; `body.weight` is what counts
 *   `goal.kcal` and `goal.protein` are only what was typed by hand: the goal is goalOf() of goal.js;
 *   `goalLog`: from which day on which goal counted, written by app.js only (withGoalLog);
 *   `goalFit`: adjustment of the goal after the entries: measured need minus the formula's on `day`; see goalOf()
 *   `days`: whether everything was entered on a day, as the person said it; see complete.js */

/** @typedef {'today' | 'ideas' | 'history' | 'stats' | 'settings'} Tab */
/** @typedef {{ tab: Tab, detail: string | null }} View `detail` is the id of what is shown below a tab. */

/**
 * @typedef {object} State
 * @property {Meal[]} meals replaced, never changed, as are the meals in it
 * @property {Dish[]} dishes the stored ones: own, ideas and changed starters
 * @property {object[]} starters data/dishes.json as it is, names and grams only; never stored
 * @property {Prepared[]} prepared
 * @property {Week[]} weeks at most 8, by start
 * @property {Profile} profile
 * @property {{ on: boolean, key: string, tested?: boolean }} ai `tested`: Google has taken this key; not in the backup
 * @property {{ day: string, flashLite: number, helium: number, hydrogen: number, empty: string[] }} counter
 * @property {Record<string, Job>} jobs what is known of asking about a meal (by meal id), for
 *   steps (stepsKey()), to read the fridge ('fridge') and for new ideas ('ideas')
 * @property {Correction[]} corrections what was changed, for „Tabelle verbessern“; not in the backup
 * @property {Background} background the jobs of ui/jobs.js; not in the backup
 * @property {{ kind: string, message: string } | null} aiError Google refused: nothing is asked by itself any more
 * @property {number | null} lastBackup
 * @property {number | null} snoozed when the reminder of a backup was put off
 * @property {boolean} hinted whether it was said that the AI can be switched on
 * @property {number | null} wiped when everything was last deleted or replaced by a file: copies of before are not used
 * @property {Fridge | null} fridge not in the backup
 * @property {'likes' | 'done' | null} intro the step of the start of the profile; null: the first
 * @property {ReturnType<typeof import('./foods.js').createFoods>} foods the food table
 * @property {Tab} tab
 * @property {string | null} detail
 * @property {ServiceWorker | null} updateWaiting a new version, ready to take over
 * @property {boolean} installing it was asked for; the app reloads by itself
 */

/**
 * @typedef {object} App What the views get.
 * @property {State} state
 * @property {ReturnType<typeof import('./nav.js').createNav>} nav
 * @property {() => void} render
 * @property {() => boolean} behind whether another tab has stored something that is not here yet
 * @property {() => Promise<void>} catchUp takes that over
 * @property {(promise: Promise<unknown>) => Promise<boolean>} write shows a failure; false if it failed
 * @property {(name: string, value: unknown) => Promise<boolean>} put replaces and stores a value of the state
 * @property {(meal: Meal) => Promise<boolean>} saveMeal new or changed; resolves once it is stored
 * @property {() => void} checkNow starts the later check without waiting, after a quick estimate
 * @property {(id: string) => void} removeMeal
 * @property {(meals: Meal[]) => void} saveChecked what the later check changed
 * @property {(id: string, said?: string) => void} deleteMeal with „Rückgängig“; `said` is what the toast says
 * @property {(id: string) => void} estimateAgain
 * @property {(id: string) => void} keepValues gives up a new estimate
 * @property {() => Dish[]} allDishes the stored ones and the starters nobody has changed
 * @property {(dish: Dish) => void} saveDish new or changed
 * @property {(id: string) => void} deleteDish with „Rückgängig“
 * @property {(dishes: Dish[]) => void} addIdeas and drops the oldest unused ones beyond the limit
 * @property {(entry: Prepared) => void} savePrepared new or changed; with nothing left it goes
 * @property {(id: string) => void} removePrepared
 * @property {(ai: { on: boolean, key: string }) => void} saveAi
 * @property {(data: object, options?: { fromCopy?: boolean }) => Promise<boolean>} replaceAll restores a backup, or a copy
 *   kept on the device
 * @property {() => Promise<boolean>} deleteAll
 * @property {(text: string) => void} announce to screen readers
 * @property {() => void} installUpdate
 */
