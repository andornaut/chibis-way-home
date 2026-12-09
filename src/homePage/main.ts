// The home page's Install button beside Play, on the kit's install button: the browser's install
// prompt where it holds one, otherwise the steps dialog for the browser's own install steps, and
// hidden once installed. Homepage copy from data/text.ts is rendered into pages/index.html by
// Vite. The production page also registers the game's router worker without installing, so an
// app installed from this page opens through the router, offline once the game has installed.
// The dev server has no sw.js.
import { DEFAULT_SERVICE_WORKER_URL } from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { setupLandingPage } from "@andornaut/game-kit/runtime/web/pwa/dom/landingPage";

// The steps dialog in pages/index.html holds one section per InstallStepsKind, each marked
// data-steps with its kind and titled by its h2.
setupLandingPage(
  {
    installId: "install",
    register: import.meta.env.PROD,
    serviceWorkerUrl: DEFAULT_SERVICE_WORKER_URL,
    stepsId: "install-steps",
  },
  window,
);
