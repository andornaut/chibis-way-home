import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import type {
  LaunchProgress,
  UpdateOffer,
} from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import type {
  BrowserLaunchPreparation,
  createLaunch,
  LaunchOptions,
} from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PHASER_BUILD } from "../build/phaserBuild.ts";
import { SOUND_FORMAT, SOUNDS } from "./cachePolicy.ts";

const kit = vi.hoisted(() => {
  const launch = {
    bootProgress: vi.fn(),
    dispose: vi.fn(),
    requestUpdateCheck: vi.fn(),
    requireNewer: vi.fn(),
    run: vi.fn<ReturnType<typeof createLaunch>["run"]>(async () => "play"),
  };
  return {
    context: {} as unknown,
    create: vi.fn((context: unknown, options: LaunchOptions): ReturnType<typeof createLaunch> => {
      void context;
      void options;
      return launch;
    }),
    launch,
    prepare: vi.fn(),
  };
});
const feedback = vi.hoisted(() => ({ reportFailure: vi.fn() }));
const loading = vi.hoisted(() => {
  const failure = vi.fn();
  return {
    bind: vi.fn(),
    failure,
    onFailure: vi.fn(() => failure),
    report: vi.fn(),
  };
});
vi.mock("../loading/required.ts", () => ({ installationFailure: feedback }));
vi.mock("../loading/launch.ts", () => ({ launchLoading: loading }));
vi.mock("@andornaut/game-kit/runtime/web/pwa/dom/launch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@andornaut/game-kit/runtime/web/pwa/dom/launch")>()),
  createLaunch: kit.create,
  prepareBrowserLaunch: kit.prepare,
}));
vi.mock("@andornaut/game-kit/runtime/web/pwa/dom/installFlow", () => ({
  pageRunsAsApp: () => false,
}));
vi.mock("@andornaut/game-kit/runtime/web/pwa/storagePersistence", () => ({
  requestPersistentStorage: vi.fn(),
}));
vi.mock("@andornaut/game-kit/runtime/web/pwa/dom/wakeLock", () => ({
  createScreenWakeLock: vi.fn(),
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("PROD", true);
  const navigator = { maxTouchPoints: 0, userAgent: "" };
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      history: { length: 1 },
      matchMedia: () => ({ matches: false }),
      navigator,
    }),
  );
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("document", {});
  kit.context = {};
  kit.prepare.mockReturnValue({ context: kit.context, kind: "supported" });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const preparation: BrowserLaunchPreparation = {
  onUnsupported: () => undefined,
  parent: {} as HTMLElement,
};
const beforeLaunch = vi.fn();

class CloseWatcher extends EventTarget {
  readonly destroy = vi.fn();
}

function installedWindow() {
  const watchers: CloseWatcher[] = [];
  const close = vi.fn();
  Object.assign(window, {
    CloseWatcher: class extends CloseWatcher {
      constructor() {
        super();
        watchers.push(this);
      }
    },
    close,
    closed: false,
    matchMedia: () => ({ matches: true }),
    navigator: { maxTouchPoints: 5, userAgent: "Android Chrome/142.0" },
  });
  return { close, watchers };
}

function transition(type: "pagehide" | "pageshow", persisted: boolean): void {
  window.dispatchEvent(Object.assign(new Event(type), { persisted }));
}

it("routes the shared guard, retains it after a failed close and restores it after a persisted return", async () => {
  const { close, watchers } = installedWindow();
  const { currentPageBackNavigation, interceptPageBack } =
    await import("@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation");
  const pwa = await import("./index.ts");
  expect(pwa.canLeavePlatformBack()).toBe(false);
  expect(await pwa.leavePlatformBack()).toBe(false);
  pwa.setupPhoneApp(preparation, beforeLaunch);
  const owner = currentPageBackNavigation(window);
  expect(owner?.guarded).toBe(true);
  expect(pwa.exitShown()).toBe(true);
  expect(watchers).toHaveLength(1);

  const back = vi.fn();
  window.addEventListener(PAGE_BACK_EVENT, back);
  const intercept = interceptPageBack(window, () => true);
  watchers[0]!.dispatchEvent(new Event("close"));
  expect(back).not.toHaveBeenCalled();
  intercept();
  watchers[1]!.dispatchEvent(new Event("close"));
  expect(back).toHaveBeenCalledOnce();

  expect(pwa.canLeavePlatformBack()).toBe(true);
  expect(await pwa.leavePlatformBack()).toBe(false);
  expect(close).toHaveBeenCalledOnce();
  expect(pwa.canLeavePlatformBack()).toBe(true);
  expect(watchers).toHaveLength(4);

  close.mockImplementationOnce(() => Object.assign(window, { closed: true }));
  expect(await pwa.leavePlatformBack()).toBe(true);
  expect(watchers[3]!.destroy).toHaveBeenCalledOnce();
  expect(pwa.canLeavePlatformBack()).toBe(false);
  Object.assign(window, { closed: false });
  transition("pagehide", true);
  transition("pageshow", false);
  expect(watchers).toHaveLength(4);
  transition("pageshow", true);
  expect(watchers).toHaveLength(5);
  expect(currentPageBackNavigation(window)).toBe(owner);
  expect(pwa.canLeavePlatformBack()).toBe(true);

  transition("pagehide", false);
  transition("pageshow", true);
  expect(currentPageBackNavigation(window)).toBeUndefined();
  expect(pwa.canLeavePlatformBack()).toBe(false);
  expect(await pwa.leavePlatformBack()).toBe(false);
  expect(pwa.exitShown()).toBe(true);
  expect(watchers).toHaveLength(5);
  expect(watchers[4]!.destroy).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledTimes(2);
});

it("replaces its own guard on setup and never confirms departure through a foreign owner", async () => {
  const { close, watchers } = installedWindow();
  const { createPageBackNavigation, currentPageBackNavigation } =
    await import("@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation");
  const pwa = await import("./index.ts");
  const foreign = createPageBackNavigation({ stateKey: "foreign" }, window);
  expect(foreign.canLeave()).toBe(true);
  expect(pwa.canLeavePlatformBack()).toBe(false);
  expect(await pwa.leavePlatformBack()).toBe(false);
  foreign.dispose();

  pwa.setupPhoneApp(preparation, beforeLaunch);
  const first = currentPageBackNavigation(window);
  pwa.setupPhoneApp(preparation, beforeLaunch);
  const current = currentPageBackNavigation(window);
  expect(current).toBeDefined();
  expect(current).not.toBe(first);
  expect(watchers[1]!.destroy).toHaveBeenCalledOnce();
  expect(pwa.canLeavePlatformBack()).toBe(true);

  const later = createPageBackNavigation({ stateKey: "foreign" }, window);
  const foreignLeave = vi.spyOn(later, "leave");
  expect(later.canLeave()).toBe(true);
  expect(pwa.canLeavePlatformBack()).toBe(true);
  expect(await pwa.leavePlatformBack()).toBe(false);
  expect(close).toHaveBeenCalledOnce();
  expect(foreignLeave).not.toHaveBeenCalled();

  current!.dispose();
  expect(currentPageBackNavigation(window)).toBe(later);
  expect(pwa.canLeavePlatformBack()).toBe(false);
  expect(await pwa.leavePlatformBack()).toBe(false);
  expect(foreignLeave).not.toHaveBeenCalled();
  later.dispose();
});

// The options setupPhoneApp gave the kit's launch.
const launchOptions = () => kit.create.mock.calls[0]![1];

it.each(["play", "reloading"] as const)(
  "runs the launch once, registering the router, and returns its result %s",
  async (result) => {
    kit.launch.run.mockResolvedValueOnce(result);
    const pwa = await import("./index.ts");
    expect(await pwa.setupPhoneApp(preparation, beforeLaunch)).toBe(result);
    expect(kit.create).toHaveBeenCalledOnce();
    expect(kit.create.mock.calls[0]![0]).toBe(kit.context);
    expect(launchOptions().serviceWorkerUrl).toBe("/sw.js");
    // The game has no sound, so the launch installs every listed file: no format is chosen.
    expect(Object.keys(launchOptions())).toContain("soundFormat");
    expect(launchOptions().soundFormat).toBe(SOUND_FORMAT);
    expect([SOUND_FORMAT, SOUNDS, PHASER_BUILD.flags.FEATURE_SOUND]).toEqual([
      undefined,
      {},
      false,
    ]);
    expect(kit.launch.run).toHaveBeenCalledOnce();
    expect(kit.launch.requestUpdateCheck).not.toHaveBeenCalled();
    expect(loading.bind).toHaveBeenCalledExactlyOnceWith(kit.launch.bootProgress);
  },
);

it("plays from the development server without checking browser capabilities", async () => {
  vi.stubEnv("PROD", false);
  const pwa = await import("./index.ts");
  expect(await pwa.setupPhoneApp(preparation, beforeLaunch)).toBe("play");
  expect(kit.prepare).not.toHaveBeenCalled();
  expect(kit.create).not.toHaveBeenCalled();
  pwa.requestUpdateCheck();
  expect(kit.launch.requestUpdateCheck).not.toHaveBeenCalled();
  const states: string[] = [];
  pwa.requiredUpdate.subscribe((state) => states.push(state));
  pwa.requireNewer();
  expect(states).toEqual(["unavailable"]);
});

it("returns the terminal Kit view before installing or creating the launch", async () => {
  const pwa = await import("./index.ts");
  const failure = { failure: {}, kind: "unsupported" };
  kit.prepare.mockReturnValueOnce(failure);
  expect(pwa.setupPhoneApp(preparation, beforeLaunch)).toBe(failure);
  expect(kit.prepare).toHaveBeenCalledWith(preparation, expect.any(Object));
  expect(beforeLaunch).not.toHaveBeenCalled();
  expect(kit.create).not.toHaveBeenCalled();
});

it("shows first-install progress on the bar, and a failure as Loading failed whose Retry resumes", async () => {
  const pwa = await import("./index.ts");
  void pwa.setupPhoneApp(preparation, beforeLaunch);
  const progress: LaunchProgress = {
    phase: "installing",
    receivedBytes: 5,
    totalBytes: 10,
    value: 0.5,
  };
  launchOptions().onProgress(progress);
  expect(loading.report).toHaveBeenCalledExactlyOnceWith(progress);
  // The bar's failure wrapper (loading/launch.test.ts) reports to Loading failed.
  expect(loading.onFailure).toHaveBeenCalledExactlyOnceWith(feedback.reportFailure);
  expect(launchOptions().onFailure).toBe(loading.failure);
});

it("plays from the network where the device cannot install, arming its notice once", async () => {
  kit.launch.run.mockImplementationOnce(async () => {
    launchOptions().onNetworkPlay({ reason: "quota" });
    launchOptions().onNetworkPlay({ reason: "unsupported" });
    return "play";
  });
  const pwa = await import("./index.ts");
  expect(await pwa.setupPhoneApp(preparation, beforeLaunch)).toBe("play");
  expect([pwa.networkPlay.take(), pwa.networkPlay.take()]).toEqual([
    { reason: "quota" },
    undefined,
  ]);
  expect(loading.failure).not.toHaveBeenCalled();
  expect(feedback.reportFailure).not.toHaveBeenCalled();
  // Loading failed has no unsupported or quota path: those reasons reach only onNetworkPlay.
  // @ts-expect-error onFailure receives only "network" or "verification"
  launchOptions().onFailure({ reason: "quota", retry: vi.fn() });
  // @ts-expect-error onFailure receives only "network" or "verification"
  launchOptions().onFailure({ reason: "unsupported", retry: vi.fn() });
});

it("keeps background update states off the bar and Loading failed", async () => {
  const pwa = await import("./index.ts");
  void pwa.setupPhoneApp(preparation, beforeLaunch);
  for (const state of [
    { phase: "staging", value: 0.5, version: "b" },
    { phase: "failed", version: "b" },
    { phase: "ready", version: "b" },
  ] as const) {
    launchOptions().onUpdateState(state);
  }
  expect(loading.report).not.toHaveBeenCalled();
  expect(loading.failure).not.toHaveBeenCalled();
  expect(feedback.reportFailure).not.toHaveBeenCalled();
});

it("shows a staged update's prompt from the launch", async () => {
  const pwa = await import("./index.ts");
  void pwa.setupPhoneApp(preparation, beforeLaunch);
  const shown: boolean[] = [];
  pwa.watchPromptShown(pwa.updateOffer, (visible) => shown.push(visible));
  const offer: UpdateOffer = { dismiss: vi.fn(), updateNow: vi.fn(), version: "b" };
  launchOptions().onUpdateReady(offer);
  expect(shown).toEqual([false, true]);
  pwa.updateOffer.dismiss();
  expect(offer.dismiss).toHaveBeenCalledOnce();
  expect(shown).toEqual([false, true, false]);
});

it("forwards an ordinary update check without taking the forced update path", async () => {
  const pwa = await import("./index.ts");
  await pwa.setupPhoneApp(preparation, beforeLaunch);
  pwa.requestUpdateCheck();
  expect(kit.launch.requestUpdateCheck).toHaveBeenCalledOnce();
  expect(kit.launch.requireNewer).not.toHaveBeenCalled();
});

it("forwards a forced update to the launch and its reports to requiredUpdate", async () => {
  const pwa = await import("./index.ts");
  void pwa.setupPhoneApp(preparation, beforeLaunch);
  const states: string[] = [];
  pwa.requiredUpdate.subscribe((state) => states.push(state));
  pwa.requireNewer();
  expect(kit.launch.requireNewer).toHaveBeenCalledOnce();
  launchOptions().onRequireNewer!("updating");
  launchOptions().onRequireNewer!("unavailable");
  expect(states).toEqual(["updating", "unavailable"]);
});

it.each([
  { app: false, name: "browser tab", shown: false, ua: "iPhone Safari" },
  { app: false, name: "Chrome Android tab", shown: false, ua: "Android Chrome/142.0" },
  { app: false, name: "desktop Chrome tab", shown: false, ua: "Chrome/142.0" },
  { app: true, name: "Chrome Android app", shown: true, ua: "Android Chrome/142.0" },
  { app: true, name: "desktop Chrome app", shown: true, ua: "Chrome/142.0" },
  { app: true, name: "desktop Edge app", shown: true, ua: "Chrome/142.0 Edg/142.0" },
  { app: true, name: "iOS Home Screen app", shown: false, ua: "iPhone Safari" },
  { app: true, name: "Firefox Android app", shown: false, ua: "Android Firefox/149.0" },
  { app: true, name: "Edge Android app", shown: false, ua: "Android Chrome/142.0 EdgA/142.0" },
  { app: true, name: "Samsung app", shown: false, ua: "Android Chrome/142.0 SamsungBrowser/29" },
  { app: true, name: "unknown app", shown: false, ua: "Other" },
  {
    app: true,
    historyLength: 2,
    name: "Chrome app with earlier history",
    shown: false,
    ua: "Android Chrome/142.0",
  },
  {
    app: true,
    name: "Chrome app requiring a history back guard",
    shown: false,
    ua: "Android Chrome/119.0",
    watcher: false,
  },
])(
  "shows Start Exit only in an app window that closes: $name",
  async ({ app, historyLength = 1, name, shown, ua, watcher = true }) => {
    const appNavigator = { maxTouchPoints: 5, standalone: app && /iPhone/.test(ua), userAgent: ua };
    Object.assign(window, {
      CloseWatcher: watcher ? CloseWatcher : undefined,
      history: { length: historyLength },
      matchMedia: () => ({ matches: app }),
      navigator: appNavigator,
    });
    vi.stubGlobal("navigator", appNavigator);
    const pwa = await import("./index.ts");
    pwa.setupPhoneApp(preparation, beforeLaunch);
    expect(pwa.exitShown()).toBe(shown);
    const { currentPageBackNavigation } =
      await import("@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation");
    const controller = currentPageBackNavigation(window);
    if (name === "Firefox Android app") {
      expect(controller?.guarded).toBe(false);
      expect(pwa.canLeavePlatformBack()).toBe(false);
      expect(await pwa.leavePlatformBack()).toBe(false);
    }
    controller?.dispose();
  },
);

it("closes the window for Exit and never navigates, even once the page shows in a tab", async () => {
  const close = vi.fn();
  const assign = vi.fn();
  Object.assign(window, { close, location: { assign } });
  const pwa = await import("./index.ts");
  pwa.closeApp();
  expect(close).toHaveBeenCalledOnce();
  expect(assign).not.toHaveBeenCalled();
});
