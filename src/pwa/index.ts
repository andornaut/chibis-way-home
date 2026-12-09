// The game as an installed phone app: install and updates, the back gesture, the screen wake lock
// and persistent storage. setupPhoneApp runs once from play.ts; the scenes listen for
// PHONE_EVENTS on window and call the functions below, and the settings card follows installOffer.
// The build reads the cache policy to write the service worker's precache.
//
// The kit's launch installs the complete build under the loading bar before the game exists, and
// a fresh document already runs a complete staged build, which the router promotes silently at
// the launch navigation. During play, a newer build stages in the background and switches only
// through Update now or the newer-save guard.
import type {
  LaunchResult,
  NetworkPlayNotice,
} from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { browserExitPage, exitApp } from "@andornaut/game-kit/runtime/web/pwa/dom/exitApp";
import { pageRunsAsApp } from "@andornaut/game-kit/runtime/web/pwa/dom/installFlow";
import {
  type BrowserLaunchPreparation,
  createLaunch,
  createReplayState,
  type LaunchContext,
  prepareBrowserLaunch,
  type PreparedBrowserLaunch,
  type RequiredUpdateState,
} from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import {
  createPageBackNavigation,
  type PageBackNavigation,
  type PlatformBackExit,
} from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import {
  createScreenWakeLock,
  type ScreenWakeLock,
} from "@andornaut/game-kit/runtime/web/pwa/dom/wakeLock";
import { requestPersistentStorage } from "@andornaut/game-kit/runtime/web/pwa/storagePersistence";

import { installationFailure, launchLoading } from "../loading/index.ts";
import { CACHE_POLICY, SERVICE_WORKER_URL, SOUND_FORMAT } from "./cachePolicy.ts";
import { dispatchPhoneEvent, PHONE_EVENTS } from "./events.ts";
import { createUpdateOffer } from "./updateOffer.ts";

export { CACHE_POLICY, SOUNDS } from "./cachePolicy.ts";
export { PHONE_EVENTS } from "./events.ts";
export { installOffer } from "./installOffer.ts";
export { watchPromptShown } from "./updateOffer.ts";

// The history state key of the extra entry that back pops instead of leaving the game.
const BACK_GUARD_KEY = "birdBackGuard";
let launch: ReturnType<typeof createLaunch> | undefined;
// The staged update's Update now prompt, which UpdateScene shows over whatever the player is in.
export const updateOffer = createUpdateOffer();
// The forced update for a save a newer version wrote (requireNewer), as the kit reports it: each
// report reaches every listener, and a new listener gets the latest at once.
export const requiredUpdate = createReplayState<RequiredUpdateState>();
// A device that could not install the game, which plays from the network: the launch reports it
// (onNetworkPlay) before the game exists, and the notice scene takes the first report once.
export const networkPlay = createReplayState<NetworkPlayNotice>();

// The page's platform Back owner, which also holds Exit eligibility.
let backNavigation: PageBackNavigation | undefined;
let screenWakeLock: ScreenWakeLock | undefined;
let platformBackExit: { readonly controller: PlatformBackExit } | undefined;

// A first install reports progress and failure to the page shell before the game loads.
function setupLaunch(context: LaunchContext): Promise<LaunchResult> {
  launch = createLaunch(context, {
    onFailure: (failure) => {
      launchLoading.failed();
      installationFailure.reportFailure({
        ...failure,
        retry: () => {
          launchLoading.retried();
          failure.retry();
        },
      });
    },
    onNetworkPlay: networkPlay.report,
    onProgress: launchLoading.report,
    onRequireNewer: requiredUpdate.report,
    onUpdateReady: updateOffer.offer,
    onUpdateState: () => undefined,
    serviceWorkerUrl: SERVICE_WORKER_URL,
    soundFormat: SOUND_FORMAT,
  });
  launchLoading.bind(launch.bootProgress);
  return launch.run();
}

// Production requires the browser capabilities used to serve the archived game. Development
// starts from the dev server. The page imports the game only after the launch resolves "play".
export function setupPhoneApp(
  preparation: BrowserLaunchPreparation,
  beforeLaunch: () => void,
): Promise<LaunchResult> | Extract<PreparedBrowserLaunch, { kind: "unsupported" }> {
  const prepared = import.meta.env.PROD
    ? prepareBrowserLaunch(preparation, CACHE_POLICY)
    : undefined;
  if (prepared?.kind === "unsupported") {
    return prepared;
  }
  beforeLaunch();
  const result = prepared ? setupLaunch(prepared.context) : Promise.resolve<LaunchResult>("play");
  // Asked once per launch of the installed app, never in a browser tab. Not waited for: the game
  // boots whatever the browser answers, or if it never does.
  void requestPersistentStorage(
    pageRunsAsApp(window),
    "storage" in navigator ? navigator.storage : undefined,
  );
  // Exit eligibility is read before the guard can add a history entry. Firefox for Android's
  // installed app keeps its own back.
  // WORKAROUND: https://bugzilla.mozilla.org/show_bug.cgi?id=2079243 (see isFirefoxAndroidApp).
  backNavigation = createPageBackNavigation(
    {
      bindExit: bindPlatformBackExit,
      firefoxAndroidApp: "skip",
      onBack: () => dispatchPhoneEvent(window, PHONE_EVENTS.backPressed),
      stateKey: BACK_GUARD_KEY,
    },
    window,
  );
  screenWakeLock = createScreenWakeLock(
    window,
    document,
    "wakeLock" in navigator ? navigator.wakeLock : undefined,
  );
  return result;
}

// Ordinary discovery on return to Start. The launch owns eligibility, timing and offers.
export function requestUpdateCheck(): void {
  launch?.requestUpdateCheck();
}

// Whether the start screen shows Exit: only in an installed app's window that a script can close.
export function exitShown(): boolean {
  return backNavigation?.exitOffered ?? false;
}

// Closes the app's window, for Exit; it never navigates to another page, even in a tab.
export function closeApp(): void {
  exitApp(browserExitPage(), { tab: "close" });
}

// The page binds the checked shared native continuation for its current launch.
export function bindPlatformBackExit(controller: PlatformBackExit): () => void {
  const binding = { controller };
  platformBackExit = binding;
  return () => {
    if (platformBackExit === binding) {
      platformBackExit = undefined;
    }
  };
}

// A missing or unsupported native continuation leaves the confirmation available.
export function leavePlatformBack(): Promise<boolean> {
  return canLeavePlatformBack() ? platformBackExit!.controller.leave() : Promise.resolve(false);
}

export function canLeavePlatformBack(): boolean {
  return platformBackExit?.controller.canLeave() ?? false;
}

// Updates to a version at least as new as the one that wrote the save, by itself and with no
// offer, reporting through requiredUpdate. Without a launch (the dev server) none can come, so it
// reports "unavailable" at once.
export function requireNewer(): void {
  if (launch === undefined) {
    requiredUpdate.report("unavailable");
  } else {
    launch.requireNewer();
  }
}

// Keep the screen on while the game is visible: during play.
export function startWakeLock(): void {
  screenWakeLock?.start();
}

// Let the screen sleep: while the pause card is open.
export function stopWakeLock(): void {
  screenWakeLock?.stop();
}
