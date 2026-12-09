import { admitsShortcutKey } from "@andornaut/game-kit/runtime/input/shortcutKeys";
import { foregroundDirection, foregroundKeyAction } from "@andornaut/game-kit/runtime/ui/focusKeys";
import { focusDefault } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import type { Scene } from "phaser";

import {
  foregroundAction,
  foregroundInput,
  foregroundSkip,
  foregroundTargets,
  isDefaultAction,
} from "../ui/binding/index.ts";
import { NAVIGATION_SHORTCUT_KEYS } from "../ui/index.ts";
import { globalMenuInput, menuSourceReady, modalInput } from "./modalInput.ts";

const PAGE_DEFAULTS = new Set(["start", "map", "opening", "celebration"]);

export function registerSceneForeground(scene: Scene, root: HTMLElement): () => void {
  const key = scene.sys.settings.key;
  if (["zone", "zoneBark", "achievementNotice"].includes(key)) {
    return () => {};
  }
  const input = modalInput(scene);
  const ready = () => menuSourceReady(scene) && input.accepts();
  const surfaceRoot = root.closest<HTMLElement>(".ui-layer") ?? root;
  const menu = () => surfaceRoot.querySelector<HTMLElement>(".pause-button");
  const stop = foregroundInput(root.ownerDocument).register({
    active: () => scene.scene.isActive() && root.isConnected && !root.hidden,
    dismiss: () => {
      if (key === "start") {
        return null;
      }
      const close = root.querySelector<HTMLElement>(
        key === "room"
          ? '[data-control="leave"]'
          : key === "map"
            ? '[data-control="home"]'
            : '[data-control="exit"]',
      );
      return close === null ? null : foregroundAction(close);
    },
    ...(key === "start" ? { escape: "pass-through" as const } : {}),
    guard: { gate: input },
    preserveKey: (event) =>
      key === "map" &&
      mapDirectionalKey(event) &&
      ready() &&
      scene.input.enabled &&
      root.closest("[inert]") === null,
    ready,
    resolve: (target) =>
      target instanceof Node && (root.contains(target) || menu()?.contains(target))
        ? foregroundAction(target)
        : null,
    root: surfaceRoot,
    skip: () => foregroundSkip(root),
    tabTargets: () => {
      const entry = menu();
      return [
        ...foregroundTargets(root),
        ...(entry !== null && foregroundAction(entry) !== null ? [entry] : []),
      ];
    },
    targets: () => foregroundTargets(root),
  });
  const focusPageDefault = () => {
    if (
      !PAGE_DEFAULTS.has(key) ||
      !scene.scene.isActive() ||
      !root.isConnected ||
      !ready() ||
      root.closest("[hidden],[inert],[data-ui-unready]") !== null
    ) {
      return;
    }
    const active = root.ownerDocument.activeElement;
    if (active === root.ownerDocument.body || active === root.ownerDocument.documentElement) {
      // The declared default action, or else the first available control.
      const available = foregroundTargets(root).filter(
        (target) =>
          foregroundAction(target) !== null &&
          !target.hidden &&
          target.closest("[hidden],[inert]") === null,
      );
      const target = available.find(isDefaultAction) ?? available[0];
      if (target !== undefined) {
        focusDefault(target);
      }
    }
  };
  scene.events.on("postupdate", focusPageDefault);
  return () => {
    scene.events.off("postupdate", focusPageDefault);
    stop();
  };
}

// The world owns bare keys; an actual focused HUD control owns discrete UI aliases.
export function preserveGameplayKey(root: HTMLElement, event: KeyboardEvent): boolean {
  const document = root.ownerDocument;
  const host = document.getElementById("game");
  return (
    event.key !== "Escape" &&
    [document.body, document.documentElement, host, host?.querySelector("canvas")].includes(
      event.target as HTMLElement,
    )
  );
}

export function registerGameplayForeground(scene: Scene, root: HTMLElement): () => void {
  return foregroundInput(root.ownerDocument).register({
    active: () => scene.scene.isActive("zone") && root.isConnected,
    escape: "pass-through",
    guard: {
      gate: globalMenuInput(
        scene,
        () => scene.scene.isActive("zone") && menuSourceReady(scene.scene.get("zone")),
      ),
    },
    preserveKey: (event) => preserveGameplayKey(root, event),
    ready: () => menuSourceReady(scene.scene.get("zone")),
    resolve: foregroundAction,
    root,
    targets: () => foregroundTargets(root),
  });
}

// The map's destination steps: the kit's left and right keys.
export function mapDirectionalKey(event: KeyboardEvent): boolean {
  const direction = foregroundDirection(event.code);
  return (
    (direction === "left" || direction === "right") &&
    admitsShortcutKey({ ...NAVIGATION_SHORTCUT_KEYS, shift: "reject" }, event)
  );
}

export function defaultForeground(
  input: ReturnType<typeof modalInput>,
  close: () => void,
  root: HTMLElement,
) {
  return {
    guard: { gate: input },
    resolve: (target: EventTarget) =>
      target === root
        ? { activate: close, available: () => input.accepts(), element: root, identity: root }
        : foregroundAction(target),
  };
}

export function stageNavigationKey(event: KeyboardEvent): boolean {
  const action = foregroundKeyAction(event.key, event.shiftKey);
  return (
    admitsShortcutKey({ ...NAVIGATION_SHORTCUT_KEYS, shift: "tab" }, event) &&
    (action === "next" || action === "previous")
  );
}
