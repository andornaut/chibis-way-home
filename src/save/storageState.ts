import type { SaveStorage } from "@andornaut/game-kit/runtime/save/storage";

// "unavailable" once progress, statistics or achievements could not be read, or while the last
// write of any of them failed: play goes on with the saves in memory. A store's next write that
// succeeds clears its failure. A failed read, or a failed backup of a corrupt record, lasts the
// session, since that store then writes nothing. A corrupt record that was backed up, and the
// writes a newer version's save blocks, leave it "available".
export type StorageState = "available" | "unavailable";

export interface WatchedStorage {
  state(): StorageState;
  readonly storage: SaveStorage;
  // Calls listener with the state: at once, then on each change, until the returned function is
  // called.
  watch(listener: (state: StorageState) => void): () => void;
}

// storage for the save stores, with each read and write they make noted, the writes by key.
export function watchedStorage(storage: SaveStorage): WatchedStorage {
  const watchers = new Set<(state: StorageState) => void>();
  let readFailed = false;
  const unwritten = new Set<string>();
  const state = (): StorageState =>
    readFailed || unwritten.size > 0 ? "unavailable" : "available";
  const note = (change: () => void) => {
    const before = state();
    change();
    const after = state();
    if (after !== before) {
      [...watchers].forEach((watcher) => watcher(after));
    }
  };
  const noted = async <T>(access: Promise<T>, failed: (value: boolean) => void): Promise<T> => {
    try {
      const value = await access;
      note(() => failed(false));
      return value;
    } catch (error) {
      note(() => failed(true));
      throw error;
    }
  };
  return {
    state,
    storage: {
      read: (key) => noted(storage.read(key), (value) => (readFailed ||= value)),
      write: (key, value) =>
        noted(storage.write(key, value), (failed) =>
          failed ? unwritten.add(key) : unwritten.delete(key),
        ),
    },
    watch: (listener) => {
      watchers.add(listener);
      listener(state());
      return () => {
        watchers.delete(listener);
      };
    },
  };
}
