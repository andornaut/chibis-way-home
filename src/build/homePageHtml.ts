import { webManifestPlugin as kitWebManifestPlugin } from "@andornaut/game-kit/build/webManifestPlugin";
import { BUTTON_GAP } from "@andornaut/game-kit/runtime/ui/spacing";
import type { Plugin } from "vite";

import { TEXT } from "../data/text.ts";
import type { ControlAction, GameText } from "../data/types/index.ts";
import { actionHelpCss, actionHelpHtml, escaped } from "../homePage/index.ts";

// The steps dialog's sections, one per kind of browser in kind order, each marked data-steps with
// its kind and titled by its h2, hidden until the install button shows the browser's own.
export function installStepsHtml(steps: GameText["settings"]["installSteps"]): string {
  return Object.entries(steps)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([kind, { steps: paragraph, title }]) =>
        `<div data-steps="${kind}" hidden>` +
        `<h2 id="install-steps-${kind}">${escaped(title)}</h2>` +
        `<p>${escaped(paragraph)}</p></div>`,
    )
    .join("\n");
}

// Install and Play sit the kit's button gap apart, in CSS px.
export function homeActionsCss(): string {
  return `.actions { gap:${BUTTON_GAP}px; }`;
}

// The same escaped description fills both the visible pitch and its metadata.
export function homePageHtml(text: GameText, html: string): string {
  const copy: Readonly<Record<string, string>> = {
    DESCRIPTION: text.homePage.description,
    INSTALL: text.settings.installButton,
    PLAY: text.homePage.play,
    SUBLINE: text.homePage.subline,
  };
  const controls: Readonly<Record<string, ControlAction>> = {
    CONTROL_JUMP: "jump",
    CONTROL_MOVE: "move",
    CONTROL_USE: "use",
  };
  return html
    .replace("<!-- HOME_ACTION_STYLE -->", `<style>${actionHelpCss()}${homeActionsCss()}</style>`)
    .replace(/%HOME_([A-Z_]+)%/gu, (_, key: string) => {
      const action = controls[key];
      if (action !== undefined) {
        return actionHelpHtml(text.buttons, `{${action}}`);
      }
      if (key === "INSTALL_STEPS") {
        return installStepsHtml(text.settings.installSteps);
      }
      const value = copy[key];
      if (value === undefined) {
        throw new Error(`Unknown homepage copy token ${key}`);
      }
      return escaped(value);
    });
}

// The play page's title and game element take the game's name.
export function gameNameHtml(text: GameText, html: string): string {
  return html.replaceAll("%GAME_NAME%", escaped(text.game.name));
}

// Vite renders the copy in dev and production, before HTML assets and headers are processed.
export function homePagePlugin(): Plugin {
  return {
    name: "home-page-copy",
    transformIndexHtml: {
      handler: (html) => gameNameHtml(TEXT, homePageHtml(TEXT, html)),
      order: "pre",
    },
  };
}

// The kit's web manifest plugin, writing the home page's description into the web app manifest
// (public/manifest.webmanifest) in place of its "%HOME_DESCRIPTION%" string, in dev and in the
// build output. vite.config.ts lists it after the kit's hashedIconsPlugin and before
// precachePlugin.
export function webManifestPlugin(): Plugin {
  return kitWebManifestPlugin({
    token: '"%HOME_DESCRIPTION%"',
    value: TEXT.homePage.description,
  });
}
