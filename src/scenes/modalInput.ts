import {
  createModalInputGate,
  type ModalInputGate,
  type ModalInputScope,
  type ModalScopeOptions,
} from "@andornaut/game-kit/runtime/input/modalInput";
import type { HoldActionsBinding } from "@andornaut/game-kit/runtime/web/input/dom/holdActions";
import type { Scene } from "phaser";

import { refreshForegroundInput } from "../ui/binding/index.ts";
import { requestFrame } from "./frameRequest.ts";

const gates = new WeakMap<object, ModalInputGate>();
const owners = new WeakMap<object, object>();
const inputs = new WeakMap<object, SceneInput>();
const readiness = new WeakMap<object, () => boolean>();
const menuRevisions = new WeakMap<object, number>();
const actionBindings = new WeakMap<SceneInput, Set<HoldActionsBinding>>();
const menuReadyCancels = new WeakMap<object, Set<() => void>>();

export function trackMenuActionBinding(
  scene: Scene,
  binding: HoldActionsBinding,
): HoldActionsBinding {
  let callbacks = menuReadyCancels.get(scene.game);
  if (callbacks === undefined) {
    callbacks = new Set();
    menuReadyCancels.set(scene.game, callbacks);
  }
  callbacks.add(binding.cancel);
  const registered = callbacks;
  const dispose = () => {
    registered.delete(binding.cancel);
    binding();
  };
  dispose.cancel = binding.cancel;
  return dispose;
}

export function trackActionBinding(
  input: SceneInput,
  binding: HoldActionsBinding,
): HoldActionsBinding {
  let bindings = actionBindings.get(input);
  if (bindings === undefined) {
    bindings = new Set();
    actionBindings.set(input, bindings);
    const registered = bindings;
    input.subscribe(() => registered.forEach((current) => current.cancel()));
  }
  bindings.add(binding);
  const registered = bindings;
  const dispose = () => {
    registered.delete(binding);
    binding();
  };
  dispose.cancel = binding.cancel;
  return dispose;
}

export interface SceneInput {
  accepts(event?: object): boolean;
  capture(): () => boolean;
  close(): void;
  invalidate(): void;
  // Opens the scene's scope; a pinned open keeps it the top scope, so later scopes open beneath it.
  open(options?: ModalScopeOptions): void;
  ready(value: boolean): void;
  // Calls clear at once and on each change of the modal stack, until the returned stop or the
  // scene's shutdown.
  subscribe(clear: () => void): () => void;
}

// The shared gate covers Phaser, forwarded keyboard, window and native-page input routes.
export function modalInput(scene: Scene): SceneInput {
  const found = inputs.get(scene);
  if (found) {
    return found;
  }
  let gate = gates.get(scene.game);
  if (!gate) {
    gate = createModalInputGate();
    gates.set(scene.game, gate);
    const gameGate = gate;
    const host = scene.game.canvas?.parentElement;
    const unsubscribe = gameGate.subscribe(() => {
      host?.toggleAttribute("data-modal-open", !gameGate.accepts());
      refreshForegroundInput(host?.ownerDocument);
      requestFrame(scene.game);
    });
    scene.game.events?.once("destroy", () => {
      unsubscribe();
      host?.removeAttribute("data-modal-open");
    });
  }
  const gameGate = gate;
  let scope: ModalInputScope | undefined;
  let pinned = false;
  let ready = true;
  const unsubscribers = new Set<() => void>();
  const accepts = () => ready && (scope ? scope.accepts() : gameGate.accepts());
  const input: SceneInput = {
    accepts(event) {
      if (!accepts() || (event && owners.has(event) && owners.get(event) !== scene)) {
        return false;
      }
      if (event && scope) {
        owners.set(event, scene);
      }
      return true;
    },
    capture() {
      const valid = scope ? scope.capture() : gameGate.capture();
      const revision = menuRevisions.get(scene.game);
      return () => accepts() && valid() && revision === menuRevisions.get(scene.game);
    },
    close() {
      scope?.close();
      scope = undefined;
      pinned = false;
    },
    invalidate() {
      scope?.close();
      scope = undefined;
      input.open();
    },
    open(options = {}) {
      // An open unpinned scope reopens pinned, on top.
      if (options.pinned === true && !pinned) {
        scope?.close();
        scope = undefined;
        pinned = true;
      }
      scope ??= pinned ? gameGate.open({ pinned }) : gameGate.open();
    },
    ready(value) {
      const changed = ready !== value;
      if (changed) {
        menuRevisions.set(scene.game, (menuRevisions.get(scene.game) ?? 0) + 1);
      }
      ready = value;
      if (changed) {
        actionBindings.get(input)?.forEach((binding) => binding.cancel());
        menuReadyCancels.get(scene.game)?.forEach((cancel) => cancel());
        refreshForegroundInput(scene.game.canvas?.ownerDocument);
        requestFrame(scene.game);
      }
    },
    subscribe(clear) {
      const stop = gameGate.subscribe(clear);
      unsubscribers.add(stop);
      return () => {
        if (unsubscribers.delete(stop)) {
          stop();
        }
      };
    },
  };
  inputs.set(scene, input);
  readiness.set(scene, () => ready);
  scene.events.once("shutdown", () => {
    actionBindings.get(input)?.forEach((binding) => binding());
    actionBindings.delete(input);
    unsubscribers.forEach((stop) => stop());
    unsubscribers.clear();
    input.close();
    inputs.delete(scene);
    readiness.delete(scene);
  });
  return input;
}

// The persistent menu entry shares the modal and source-readiness invalidation boundary.
export function globalMenuInput(
  scene: Scene,
  enabled: () => boolean,
): Pick<SceneInput, "accepts" | "capture"> {
  modalInput(scene);
  const gate = gates.get(scene.game)!;
  let revision = 0;
  const stop = gate.subscribe(() => {
    revision++;
  });
  scene.events.once("shutdown", stop);
  return {
    accepts(event) {
      if (!enabled()) {
        return false;
      }
      if (event) {
        owners.set(event, scene);
      }
      return true;
    },
    capture() {
      const captured = revision;
      const sourceRevision = menuRevisions.get(scene.game);
      return () =>
        enabled() && captured === revision && sourceRevision === menuRevisions.get(scene.game);
    },
  };
}

export function menuSourceReady(scene: object): boolean {
  return readiness.get(scene)?.() ?? true;
}
