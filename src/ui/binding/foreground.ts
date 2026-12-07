import {
  bindForegroundInput,
  type ForegroundInputBinding,
} from "@andornaut/game-kit/runtime/web/input/dom/foregroundInput";

const owners = new WeakMap<Document, ForegroundInputBinding>();
const escapes = new WeakMap<Document, () => (() => void) | undefined>();

export function hasForegroundInput(document: Document): boolean {
  return owners.has(document);
}

// Installed by the first-paint crash adapter, shared across game retirement and recovery.
export function foregroundInput(document: Document): ForegroundInputBinding {
  let owner = owners.get(document);
  if (owner === undefined) {
    owner = bindForegroundInput({ gameEscape: () => escapes.get(document)?.() }, document);
    owners.set(document, owner);
  }
  return owner;
}

export function refreshForegroundInput(document: Document | undefined): void {
  if (document !== undefined) {
    owners.get(document)?.refresh();
  }
}

export function foregroundGameEscape(
  document: Document,
  resolve: () => (() => void) | undefined,
): () => void {
  foregroundInput(document);
  escapes.set(document, resolve);
  return () => {
    if (escapes.get(document) === resolve) {
      escapes.delete(document);
    }
  };
}
