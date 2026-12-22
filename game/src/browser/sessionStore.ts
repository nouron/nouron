import type { SessionStore } from '../api/session.ts';

const DB = 'nouron';
const TABLE = 'session';
const KEY = 'current';

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed'));
    };
  });

function open(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(TABLE);
  };
  return done(request);
}

export function indexedDbSessionStore(): SessionStore {
  let db: Promise<IDBDatabase> | null = null;
  const connect = () => (db ??= open());
  // Web Locks need a secure context; without them only reloading before each call protects the save.
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  return {
    ...(locks && { exclusive: <T>(work: () => Promise<T>) => locks.request(`${DB}-${TABLE}`, work) as Promise<T> }),
    async load() {
      const value: unknown = await done((await connect()).transaction(TABLE).objectStore(TABLE).get(KEY));
      return typeof value === 'string' ? value : null;
    },
    async save(json) {
      const tx = (await connect()).transaction(TABLE, 'readwrite');
      // Saved means committed: a request can succeed and its transaction still abort (quota).
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => {
          resolve();
        };
        tx.onabort = tx.onerror = () => {
          reject(tx.error ?? new Error('IndexedDB transaction failed'));
        };
        tx.objectStore(TABLE).put(json, KEY);
      });
    },
  };
}
