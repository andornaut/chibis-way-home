import { launchProgressSink } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";

import { loadingProgress, startupLoading } from "./progress.ts";

// The one loading bar over the kit launch's first install and BootScene's file load: the
// pre-script startupLoading during the install, then the boot file load's own, as one rising
// value. Without a launch (the development server, or a browser without service workers) the file
// load shows its own share, as does a later waited load such as a required file's retry.
export const launchLoading = launchProgressSink(loadingProgress, { startup: startupLoading });
