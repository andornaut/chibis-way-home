// @vitest-environment happy-dom
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setImmediate } from "node:timers/promises";

import { webManifestPlugin } from "@andornaut/game-kit/build/webManifestPlugin";
import { BUTTON_GAP } from "@andornaut/game-kit/runtime/ui/spacing";
import { DEFAULT_SERVICE_WORKER_URL } from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { setupLandingPage } from "@andornaut/game-kit/runtime/web/pwa/dom/landingPage";
import { describe, expect, it, vi } from "vitest";

import manifest from "../../public/art/manifest.json" with { type: "json" };
import palette from "../../public/art/palette.json" with { type: "json" };
import { gameNameHtml, homePageHtml } from "../build/homePageHtml.ts";
import { CHUNKS } from "../data/chunks.ts";
import { TEXT } from "../data/text.ts";
import { RECIPES } from "../data/zones.ts";
import { themesOf } from "../rules/stage/assemble.ts";
import { GAMEPLAY_KEYS, keyIntent } from "../ui/index.ts";
import { MOUSE_KEYS } from "../ui/input/mouseActions.ts";
import { escaped } from "./actionHelp.ts";

// The home page and the nav bar are static files, so what they state is checked against the
// game here.
const HOME_PAGE = resolve(import.meta.dirname, "../../pages/index.html");
const NAV_SCRIPT = resolve(import.meta.dirname, "../../public/nav.js");
const PLAY_PAGE = resolve(import.meta.dirname, "../../pages/play/index.html");
const WEB_MANIFEST = resolve(import.meta.dirname, "../../public/manifest.webmanifest");
const HOME_SCRIPT = resolve(import.meta.dirname, "./main.ts");
const GAME_PWA_SCRIPT = resolve(import.meta.dirname, "../pwa/index.ts");

const pageText = async () =>
  homePageHtml(TEXT, await readFile(HOME_PAGE, "utf8")).replaceAll(/\s+/gu, " ");

function artImage(key: string) {
  const image = manifest.images.find((entry) => entry.key === key);
  return { height: image?.height, src: `/art/${image?.png}`, width: image?.width };
}

it("renders one escaped description in the pitch and metadata", async () => {
  const text = {
    ...TEXT,
    homePage: { ...TEXT.homePage, description: 'A "bird" & <ferret>' },
  };
  const rendered = homePageHtml(text, await readFile(HOME_PAGE, "utf8")).replaceAll(/\s+/gu, " ");
  const description = "A &quot;bird&quot; &amp; &lt;ferret&gt;";
  expect(rendered).toContain(`name="description" content="${description}"`);
  expect(rendered).toContain(`<p class="pitch">${description}</p>`);
  expect(rendered).not.toMatch(/%HOME_[A-Z_]+%/u);
});

it("names the play page's title and game element from the text data", async () => {
  const source = await readFile(PLAY_PAGE, "utf8");
  expect(source).not.toContain(TEXT.game.name);
  const text = { ...TEXT, game: { name: 'A "bird" & <ferret>' } };
  const html = gameNameHtml(text, source);
  const shown = "A &quot;bird&quot; &amp; &lt;ferret&gt;";
  expect(html).toContain(`<title>${shown}</title>`);
  expect(html).toContain(`name="apple-mobile-web-app-title" content="${shown}"`);
  expect(html).toContain(`id="game" role="application" aria-label="${shown}"`);
  expect(html).not.toContain("%GAME_NAME%");
});

it("keeps Play before Install with the kit gap and omits only homepage navigation", async () => {
  const html = await pageText();
  const gaps = [...html.matchAll(/(?:^|[}>]) *\.actions *\{([^}]*)\}/gu)].flatMap(([, body]) =>
    [...body!.matchAll(/gap: *([^;]+);/gu)].map(([, value]) => value),
  );
  expect(gaps).toEqual([`${BUTTON_GAP}px`]);
  expect(html).toMatch(/<a class="play" href="\/play\/">.*?<\/a> <button class="install"/u);
  expect(html).toContain('id="install" type="button" hidden');
  expect(html).not.toMatch(/<nav\b|<footer\b|home-footer|href="\/nav.css"|src="\/nav.js"/u);
});

it("renders the home page's description into the web app manifest", async () => {
  const file = { source: await readFile(WEB_MANIFEST, "utf8"), type: "asset" };
  const generateBundle = webManifestPlugin({ value: TEXT.homePage.description }).generateBundle as (
    this: { error(message: string): never },
    options: unknown,
    bundle: Record<string, typeof file>,
  ) => void;
  const error = (message: string): never => {
    throw new Error(message);
  };
  generateBundle.call({ error }, {}, { "manifest.webmanifest": file });
  expect(JSON.parse(file.source)).toMatchObject({ description: TEXT.homePage.description });
});

describe("the logos", () => {
  it("shows the home page's logo at art's size", async () => {
    const pattern = /<img\s+class="logo"\s+src="([^"]+)"\s+width="(\d+)"\s+height="(\d+)"/u;
    const [, src, width, height] = pattern.exec(await readFile(HOME_PAGE, "utf8")) ?? [];
    expect({ height: Number(height), src, width: Number(width) }).toEqual(artImage("logo"));
  });

  it("shows the nav bar's logos, the column's then the row's, at art's sizes", async () => {
    const pattern = /\{ height: (\d+), src: "([^"]+)", width: (\d+) \}/gu;
    const shown = [...(await readFile(NAV_SCRIPT, "utf8")).matchAll(pattern)].map(
      ([, height, src, width]) => ({ height: Number(height), src, width: Number(width) }),
    );
    expect(shown).toEqual([artImage("logo-icon"), artImage("logo-nav")]);
  });
});

describe("the home page's controls", () => {
  it("renders each authored action beside a filled vector control icon", async () => {
    const html = await pageText();
    const controls = /<section class="controls"[^>]*>(.*?)<\/section>/u.exec(html)![1]!;
    expect([...controls.matchAll(/<table>/gu)]).toHaveLength(2);
    expect(controls).toContain("<caption> Gameplay </caption>");
    expect(controls).toContain("<caption> Menu </caption>");
    const headings = [...controls.matchAll(/<th scope="row">(.*?)<\/th>/gu)].map(([, row]) => row!);
    expect(headings).toHaveLength(7);
    for (const action of ["move", "jump", "use"] as const) {
      const heading = headings.find((row) => row.includes(`action-help-${action}`));
      expect(heading).toContain(`<span>${escaped(TEXT.buttons[action])}</span>`);
      expect(heading).toContain(`fill="${palette.colours.navy}"`);
      expect(heading).toContain('aria-hidden="true"');
    }
    expect(controls).not.toContain("style=");
    expect(controls).not.toMatch(/\{(?:move|jump|use)\}|%HOME_/u);
  });
  it.each([...GAMEPLAY_KEYS, ...Object.values(MOUSE_KEYS)])(
    "names the bound %s in its action's row",
    async (code) => {
      const intent = keyIntent(new Set([code]));
      const action = intent.jump ? "jump" : intent.use ? "use" : "move";
      const html = await pageText();
      const rows = [...html.matchAll(/<th scope="row">(.*?)<\/th> <td>(.*?)<\/td>/gu)];
      const input = rows.find(([, heading]) => heading!.includes(`action-help-${action}`))![2]!;
      const name =
        { MouseLeft: "Left-click", MouseRight: "Right-click" }[code] ??
        code.replace(/^Key/u, "").replace(/^Arrow(.+)$/u, "$1 arrow");
      expect(input).toMatch(new RegExp(String.raw`\b${name}\b`, "u"));
    },
  );
  it("escapes action labels and prose while preserving only renderer-owned markup", async () => {
    const html = homePageHtml(
      {
        ...TEXT,
        buttons: { ...TEXT.buttons, use: "Use <unsafe>" },
        homePage: { ...TEXT.homePage, subline: "<script>{use}</script> & overview" },
      },
      await readFile(HOME_PAGE, "utf8"),
    );
    expect(html).toContain('<p class="sub">&lt;script&gt;{use}&lt;/script&gt; &amp; overview</p>');
    expect(html).toContain("Use &lt;unsafe&gt;");
    expect(html).not.toContain("<unsafe>");
    expect(html).not.toContain("<script>{use}</script>");
    expect([...html.matchAll(/<svg /gu)]).toHaveLength(3);
  });
});

// The first stage's available authored features, including optional randomized middle chunks.
const streetRecipe = RECIPES.street;
const streetTheme = streetRecipe && "theme" in streetRecipe ? streetRecipe.theme : "";
const streetCharacters = new Set(
  Object.values(CHUNKS)
    .filter((chunk) => themesOf(chunk).includes(streetTheme))
    .flatMap(({ objects }) => objects.map(({ character }) => character)),
);

describe("the home page's zone 1", () => {
  it.each([[TEXT.homePage.subline, "red-edge-top"]])(
    "states %s, which zone 1 can include",
    async (phrase, character) => {
      expect({
        placed: streetCharacters.has(character),
        stated: (await pageText()).includes(phrase),
      }).toEqual({ placed: true, stated: true });
    },
  );
});

describe("the home page's install offer", () => {
  const CHROME_DESKTOP =
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  const KINDS = Object.keys(TEXT.settings.installSteps);

  it("renders a titled data-steps section for every kind from the data", async () => {
    const dialog = /<dialog [^>]*id="install-steps"[^>]*>(.*?)<\/dialog>/u.exec(
      await pageText(),
    )![1]!;
    const pattern =
      /<div data-steps="(\w+)" hidden><h2 id="install-steps-\1">(.*?)<\/h2><p>(.*?)<\/p><\/div>/gu;
    const sections = [...dialog.matchAll(pattern)].map(([, kind, title, steps]) => [
      kind,
      { steps, title },
    ]);
    expect(sections.map(([kind]) => kind)).toEqual([...KINDS].sort());
    expect(Object.fromEntries(sections)).toEqual(
      Object.fromEntries(
        Object.entries(TEXT.settings.installSteps).map(([kind, { steps, title }]) => [
          kind,
          { steps: escaped(steps), title: escaped(title) },
        ]),
      ),
    );
    expect(dialog).not.toContain("data-browser");
    expect(await pageText()).toContain(
      '<dialog class="game-kit-install-steps steps" id="install-steps" ' +
        'aria-labelledby="install-steps-other"> <div class="game-kit-install-steps-body steps-body">',
    );
    expect(dialog).toContain(
      `<button class="game-kit-install-steps-close steps-close" type="button">` +
        `${escaped(TEXT.settings.close)}</button>`,
    );
  });

  async function mountInstallOffer() {
    const page = document.implementation.createHTMLDocument();
    const markup = page.createElement("template");
    markup.innerHTML = homePageHtml(TEXT, await readFile(HOME_PAGE, "utf8"));
    const button = markup.content.querySelector<HTMLButtonElement>("button#install")!;
    const dialog = markup.content.querySelector<HTMLDialogElement>("dialog#install-steps")!;
    page.body.append(button, dialog);
    const host = Object.assign(new EventTarget(), {
      HTMLDialogElement,
      document: page,
      matchMedia: () => ({ matches: false }),
      navigator: { maxTouchPoints: 0, userAgent: CHROME_DESKTOP },
    });
    expect(button.hidden).toBe(true);
    setupLandingPage(
      {
        installId: "install",
        register: false,
        serviceWorkerUrl: DEFAULT_SERVICE_WORKER_URL,
        stepsId: "install-steps",
      },
      host,
    );
    return { button, dialog, host };
  }

  async function expectChromeSteps(dialog: HTMLDialogElement) {
    await vi.waitFor(() => expect(dialog.open).toBe(true));
    expect(
      [...dialog.querySelectorAll<HTMLElement>("[data-steps]:not([hidden])")].map(
        (section) => section.dataset.steps,
      ),
    ).toEqual(["chromiumDesktop"]);
    expect(dialog.getAttribute("aria-labelledby")).toBe("install-steps-chromiumDesktop");
  }

  it("shows Install in Chrome without a held prompt and opens the Chrome steps", async () => {
    const { button, dialog } = await mountInstallOffer();
    const showModal = vi.spyOn(dialog, "showModal");
    expect(button.hidden).toBe(false);
    button.click();
    await expectChromeSteps(dialog);
    expect(showModal).toHaveBeenCalledOnce();

    dialog.querySelector("button")!.click();
    expect(dialog.open).toBe(false);
    button.click();
    await expectChromeSteps(dialog);
    dialog.click();
    expect(dialog.open).toBe(false);
  });

  it.each(["accepted", "dismissed"] as const)(
    "uses a held native prompt once when the choice is %s",
    async (outcome) => {
      const { button, dialog, host } = await mountInstallOffer();
      const prompt = vi.fn(async () => {});
      const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt,
        userChoice: Promise.resolve({ outcome }),
      });

      host.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
      expect(button.hidden).toBe(false);
      button.click();
      expect(prompt).toHaveBeenCalledOnce();
      if (outcome === "accepted") {
        await vi.waitFor(() => expect(button.hidden).toBe(true));
        expect(dialog.open).toBe(false);
      } else {
        // Let the native choice settle before checking that the next click goes to the steps.
        await setImmediate();
        expect(button.hidden).toBe(false);
        expect(dialog.open).toBe(false);
        button.click();
        await expectChromeSteps(dialog);
        expect(prompt).toHaveBeenCalledOnce();
        host.dispatchEvent(new Event("appinstalled"));
        expect(button.hidden).toBe(true);
      }
    },
  );
});

it("pins the home router to the shared default used by game launch", async () => {
  const kitUrl = "serviceWorkerUrl: DEFAULT_SERVICE_WORKER_URL,";
  expect(await readFile(HOME_SCRIPT, "utf8")).toContain(kitUrl);
  expect(await readFile(GAME_PWA_SCRIPT, "utf8")).not.toMatch(/serviceWorkerUrl:/u);
});
