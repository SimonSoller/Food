// IndexedDB persistence. All operations run one at a time in call order, so a late write can never
// overtake a later one.

// The origin is shared with other GitHub Pages projects: the name must stay our own.
const DB_NAME = 'food';
const DB_VERSION = 2;

let connection = null; // Promise<IDBDatabase>, null when it has to be (re)opened
let queue = Promise.resolve();

function open() {
  if (connection) return connection;
  const opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      switch (event.oldVersion) {
        case 0:
          db.createObjectStore('kv');
          for (const store of ['meals', 'dishes', 'prepared']) db.createObjectStore(store, { keyPath: 'id' });
        // falls through
        case 1:
          db.createObjectStore('photos', { keyPath: 'id' }); // { id, at, images: base64 JPEG[], audio?: base64 WAV, text? (drafts) }
        // future migrations: add cases below and fall through
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const forget = () => { if (connection === opening) connection = null; };
      db.onversionchange = () => { db.close(); forget(); };
      db.onclose = forget;
      resolve(db);
    };
    request.onerror = () => {
      if (connection === opening) connection = null;
      reject(request.error);
    };
  });
  connection = opening;
  return opening;
}

// One transaction on one store, or on a list of them (then `work` gets the transaction). `work` issues the request
// and may return a function that yields the result once the transaction has completed.
async function transact(store, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let result;
    tx.oncomplete = () => resolve(result?.());
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
    try {
      result = work(Array.isArray(store) ? tx : tx.objectStore(store));
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

/** Resolves once every operation asked for so far is done. */
export const settled = () => queue;

// iOS may kill the connection without notice: reopen and retry once.
// Every operation here is idempotent, so repeating it is safe.
function run(store, mode, work) {
  const task = queue.then(async () => {
    try {
      return await transact(store, mode, work);
    } catch (error) {
      if (error?.name !== 'InvalidStateError' && error?.name !== 'UnknownError') throw error;
      connection?.then((db) => db.close(), () => {});
      connection = null;
      return transact(store, mode, work);
    }
  });
  queue = task.catch(() => {});
  return task;
}

/** A single value, or null. */
export const getValue = (key) => run('kv', 'readonly', (store) => {
  const request = store.get(key);
  return () => request.result ?? null;
});

// Values are copied at call time; later changes by the caller are not written.
export async function putValue(key, value) {
  const copy = structuredClone(value);
  await run('kv', 'readwrite', (store) => { store.put(copy, key); });
}

/** A record of a store, or null. */
export const getRecord = (name, id) => run(name, 'readonly', (store) => {
  const request = store.get(id);
  return () => request.result ?? null;
});

/** The ids of a store, without its records. */
export const getKeys = (name) => run(name, 'readonly', (store) => {
  const request = store.getAllKeys();
  return () => request.result;
});

/** The records whose id begins with `prefix`. */
export const getPrefixed = (name, prefix) => run(name, 'readonly', (store) => {
  const request = store.getAll(IDBKeyRange.bound(prefix, `${prefix}\uffff`));
  return () => request.result;
});

/** All records of `meals`, `dishes` or `prepared`; `photos` is too large to be read at once. */
export const getAll = (name) => run(name, 'readonly', (store) => {
  const request = store.getAll();
  return () => request.result;
});

export async function putRecord(name, record) {
  const copy = structuredClone(record);
  await run(name, 'readwrite', (store) => { store.put(copy); });
}

export async function deleteRecord(name, id) {
  await run(name, 'readwrite', (store) => { store.delete(id); });
}

/** Many records of a store at once. */
export async function deleteRecords(name, ids) {
  await run(name, 'readwrite', (store) => { for (const id of ids) store.delete(id); });
}

/**
 * Reads a record and writes what `change` makes of it, in one step, so that another tab cannot come between.
 * `change(record | null)` returns the new record, or null for none; the one it was given, untouched, is not written
 * again. Resolves with what is stored afterwards.
 */
export const updateRecord = (name, id, change) => run(name, 'readwrite', (store) => {
  let next = null;
  const request = store.get(id);
  request.onsuccess = () => {
    next = change(request.result ?? null);
    if (!next) {
      if (request.result) store.delete(id);
    } else if (next !== request.result) store.put(next);
  };
  return () => next;
});

/**
 * Takes a record out and stores `to(record)` in its place, in one step: only one of two tabs gets it. Resolves with
 * what was stored, or null if there was nothing to take.
 */
export const moveRecord = (name, id, to) => run(name, 'readwrite', (store) => {
  let next = null;
  const request = store.get(id);
  request.onsuccess = () => {
    if (!request.result) return;
    next = to(request.result);
    store.delete(id);
    store.put(next);
  };
  return () => next;
});

/**
 * Replaces much at once, all or nothing: the stores named in `records` are emptied and filled; in kv each of
 * `values` is stored, or removed if null.
 */
export async function replaceAll(records, values) {
  const copy = structuredClone({ records, values });
  await run([...Object.keys(copy.records), 'kv'], 'readwrite', (tx) => {
    for (const [name, list] of Object.entries(copy.records)) {
      const store = tx.objectStore(name);
      store.clear();
      for (const record of list) store.put(record);
    }
    const kv = tx.objectStore('kv');
    for (const [key, value] of Object.entries(copy.values)) {
      if (value === null) kv.delete(key);
      else kv.put(value, key);
    }
  });
}

export async function requestPersistence() {
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}

/* Copies of the data, in a database of their own, so that it survives trouble with the other one ------------- */

const COPIES_DB = 'food-copies';

// Opened for each use and apart from the queue above: nothing else ever waits for it.
function openCopies() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(COPIES_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('days', { keyPath: 'day' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function onCopies(mode, work) {
  const db = await openCopies();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('days', mode);
      let result;
      tx.oncomplete = () => resolve(result?.());
      tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
      result = work(tx.objectStore('days'));
    });
  } finally {
    db.close();
  }
}

export const getCopies = () => onCopies('readonly', (store) => {
  const request = store.getAll();
  return () => request.result;
});

/** The days there are copies of, without reading them. */
export const getCopyDays = () => onCopies('readonly', (store) => {
  const request = store.getAllKeys();
  return () => request.result;
});

/** Replaces the copies by what `change(copies)` makes of them, in one step; null leaves them. */
export const changeCopies = (change) => onCopies('readwrite', (store) => {
  const request = store.getAll();
  request.onsuccess = () => {
    const next = change(request.result);
    if (!next) return;
    store.clear();
    for (const copy of next) store.put(copy);
  };
});

export const dropCopies = () => onCopies('readwrite', (store) => { store.clear(); });
