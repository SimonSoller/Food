// The shapes of the data, as JSDoc typedefs for readers and editors. Nothing imports this file at runtime.
// Use them as `/** @typedef {import('./types.js').State} State */`.

/** @typedef {'today' | 'ideas' | 'history' | 'settings'} Tab */
/** @typedef {{ tab: Tab, detail: string | null }} View `detail` is the id of what is shown below a tab. */

/**
 * @typedef {object} State
 * @property {{ id: string }[]} meals
 * @property {{ id: string }[]} dishes
 * @property {{ id: string }[]} prepared
 * @property {Tab} tab
 * @property {string | null} detail
 * @property {ServiceWorker | null} updateWaiting a new version, ready to take over
 */

/**
 * @typedef {object} App What the views get.
 * @property {State} state
 * @property {ReturnType<typeof import('./nav.js').createNav>} nav
 * @property {() => void} render
 * @property {(promise: Promise<unknown>) => Promise<boolean>} write shows a failure; false if it failed
 * @property {() => void} installUpdate
 */
