import { type GameState, parseSave, SaveError } from './state.ts';

/** Where the save lives. A server can be put behind this later. */
export interface SaveStore {
  /** null without a save; rejects with SaveError on a broken one, leaving it untouched. */
  load(): Promise<GameState | null>;
  save(state: GameState): Promise<void>;
  clear(): Promise<void>;
}

function fromJson(data: string): GameState {
  let raw: unknown;
  try {
    raw = JSON.parse(data);
  } catch {
    throw new SaveError('invalid save: not JSON');
  }
  return parseSave(raw);
}

/** For tests and for browsers without storage. `initial` is raw JSON, as a file would be. */
export function memoryStore(initial: string | null = null): SaveStore {
  let data = initial;
  return {
    load: () =>
      new Promise((resolve) => {
        resolve(data === null ? null : fromJson(data));
      }),
    save: (state) => {
      data = JSON.stringify(state);
      return Promise.resolve();
    },
    clear: () => {
      data = null;
      return Promise.resolve();
    },
  };
}
