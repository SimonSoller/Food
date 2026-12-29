// IndexedDB persistence. All operations run one at a time in call order, so a late write can never
// overtake a later one.

// The origin is shared with other GitHub Pages projects: the name must stay our own.
const DB_NAME = 'food';
const DB_VERSION = 1;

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

// One transaction on one store. `work` issues the request and may return a function that yields the result
// once the transaction has completed.
async function transact(store, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let result;
    tx.oncomplete = () => resolve(result?.());
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
    try {
      result = work(tx.objectStore(store));
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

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

/** All records of `meals`, `dishes` or `prepared`. */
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

export async function requestPersistence() {
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
