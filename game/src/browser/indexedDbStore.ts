import { parseSave } from '../state.ts';
import type { SaveStore } from '../store.ts';

const STORE = 'saves';
const KEY = 'current';

export function indexedDbStore(factory: IDBFactory = indexedDB, name = 'nouron'): SaveStore {
  async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = factory.open(name, 1);
      open.onupgradeneeded = () => open.result.createObjectStore(STORE);
      open.onsuccess = () => {
        resolve(open.result);
      };
      open.onerror = () => {
        reject(open.error ?? new Error('indexedDB open failed'));
      };
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = work(tx.objectStore(STORE));
        // Resolve on commit, not on request success: a full disk fails the commit.
        tx.oncomplete = () => {
          resolve(request.result);
        };
        tx.onabort = () => {
          reject(tx.error ?? new Error('indexedDB transaction aborted'));
        };
      });
    } finally {
      db.close();
    }
  }

  return {
    async load() {
      const raw: unknown = await run('readonly', (s) => s.get(KEY));
      return raw === undefined ? null : parseSave(raw);
    },
    async save(state) {
      await run('readwrite', (s) => s.put(state, KEY));
    },
    async clear() {
      await run('readwrite', (s) => s.delete(KEY));
    },
  };
}
