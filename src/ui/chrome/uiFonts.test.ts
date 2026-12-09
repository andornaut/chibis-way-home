// @vitest-environment happy-dom
import { readFileSync } from "node:fs";

import { afterEach, expect, it, vi } from "vitest";

import { createUiLayer, loadUiFonts } from "../dom/layer.ts";
import { FONT_METRICS } from "../layout/index.ts";
import { registerUiFonts, UI_FONT_FAMILY, UI_FONT_RESOURCES } from "./uiFonts.ts";

const layers: ReturnType<typeof createUiLayer>[] = [];
afterEach(() => {
  layers.splice(0).forEach((layer) => layer.dispose());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fontsDocument() {
  const document = globalThis.document.implementation.createHTMLDocument();
  const faces: { descriptors: FontFaceDescriptors; family: string; source: string }[] = [];
  vi.stubGlobal(
    "FontFace",
    class {
      loaded = new Promise<never>(() => {});
      constructor(family: string, source: string, descriptors: FontFaceDescriptors) {
        faces.push({ descriptors, family, source });
      }
    },
  );
  const fonts = Object.assign(new EventTarget(), {
    add: vi.fn(),
    load: vi.fn<FontFaceSet["load"]>(),
  });
  Object.defineProperty(document, "fonts", { value: fonts });
  return { document, faces, fonts };
}

it("registers exactly the two former CSS face declarations once per document", () => {
  const { document, faces, fonts } = fontsDocument();
  registerUiFonts(document);
  registerUiFonts(document);
  expect(faces).toEqual([
    {
      descriptors: { display: "block", style: "normal", weight: "400" },
      family: "Chibi Sans",
      source: 'url("/art/fonts/chibi-sans/ChibiSans-Regular.woff2") format("woff2")',
    },
    {
      descriptors: { display: "block", style: "normal", weight: "700" },
      family: "Chibi Sans",
      source: 'url("/art/fonts/chibi-sans/ChibiSans-Bold.woff2") format("woff2")',
    },
  ]);
  expect(fonts.add).toHaveBeenCalledTimes(2);
  expect(fonts.load).not.toHaveBeenCalled();
  const crashCss = readFileSync("src/crash/theme.css", "utf8");
  for (const { url } of UI_FONT_RESOURCES) {
    expect(crashCss).toContain(`url("${url}") format("woff2")`);
  }
  expect(crashCss).not.toContain(".ttf");
  const other = globalThis.document.implementation.createHTMLDocument();
  const add = vi.fn();
  Object.defineProperty(other, "fonts", { value: { add } });
  registerUiFonts(other);
  expect(add).toHaveBeenCalledTimes(2);
});

it("registers before Boot font requests and keeps both weights ready across layer recreation", async () => {
  const { document, fonts } = fontsDocument();
  const pending: ((faces: FontFace[]) => void)[] = [];
  fonts.load.mockImplementation(() => {
    expect(fonts.add).toHaveBeenCalledTimes(2);
    return new Promise<FontFace[]>((resolve) => {
      pending.push(resolve);
    });
  });
  const layer = createUiLayer([], document);
  layers.push(layer, createUiLayer([], document));
  expect(fonts.add).toHaveBeenCalledTimes(2);
  expect(layer.element.style.getPropertyValue("--ui-font-family")).toBe('"Chibi Sans"');
  let ready = false;
  const loading = loadUiFonts(document.fonts).then(() => {
    ready = true;
  });
  expect(fonts.load.mock.calls).toEqual([
    [`normal 400 ${FONT_METRICS.body.size}px "${UI_FONT_FAMILY}"`],
    [`normal 700 ${FONT_METRICS.body.size}px "${UI_FONT_FAMILY}"`],
  ]);
  expect(UI_FONT_RESOURCES.map(({ weight }) => weight)).toEqual(["400", "700"]);
  pending[0]!([]);
  await Promise.resolve();
  expect(ready).toBe(false);
  pending[1]!([]);
  await loading;
  expect(ready).toBe(true);
});

it("keeps the existing warning and resolved fallback when a requested face fails", async () => {
  const { document, fonts } = fontsDocument();
  const failure = new Error("Font unavailable");
  fonts.load.mockRejectedValue(failure);
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  layers.push(createUiLayer([], document));
  await expect(loadUiFonts(document.fonts)).resolves.toBeUndefined();
  expect(warning).toHaveBeenCalledExactlyOnceWith("UI fonts failed to load", failure);
});

it("waits for the other weight after one font fails before allowing the UI to reveal", async () => {
  const { document, fonts } = fontsDocument();
  const failure = new Error("Regular font unavailable");
  let finish!: (faces: FontFace[]) => void;
  fonts.load.mockRejectedValueOnce(failure).mockImplementationOnce(
    () =>
      new Promise<FontFace[]>((resolve) => {
        finish = resolve;
      }),
  );
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  layers.push(createUiLayer([], document));
  let ready = false;
  const loading = loadUiFonts(document.fonts).then(() => {
    ready = true;
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  expect(ready).toBe(false);
  expect(warning).toHaveBeenCalledExactlyOnceWith("UI fonts failed to load", failure);
  finish([]);
  await loading;
  expect(ready).toBe(true);
  expect(fonts.load).toHaveBeenCalledTimes(2);
});

it("waits for a pending first weight and warns once with the earliest failure", async () => {
  const { document, fonts } = fontsDocument();
  const firstFailure = new Error("Bold font unavailable");
  const laterFailure = new Error("Regular font unavailable");
  let failFirst!: (reason: unknown) => void;
  fonts.load
    .mockImplementationOnce(
      () =>
        new Promise<FontFace[]>((_, reject) => {
          failFirst = reject;
        }),
    )
    .mockRejectedValueOnce(firstFailure);
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  layers.push(createUiLayer([], document));
  let ready = false;
  const loading = loadUiFonts(document.fonts).then(() => {
    ready = true;
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  expect(ready).toBe(false);
  failFirst(laterFailure);
  await loading;
  expect(ready).toBe(true);
  expect(warning).toHaveBeenCalledExactlyOnceWith("UI fonts failed to load", firstFailure);
});

it("retains a successful required weight and recreates only the failed face on explicit retry", async () => {
  const { requiredUiFonts } = await import("./uiFonts.ts");
  const document = globalThis.document.implementation.createHTMLDocument();
  const created: { load: ReturnType<typeof vi.fn>; status: string }[] = [];
  let failedBold = false;
  vi.stubGlobal(
    "FontFace",
    class {
      loaded = new Promise<never>(() => {});
      status = "unloaded";
      load: ReturnType<typeof vi.fn>;
      constructor(_family: string, _source: string, descriptors: FontFaceDescriptors) {
        this.load = vi.fn(async () => {
          if (descriptors.weight === "700" && !failedBold) {
            failedBold = true;
            this.status = "error";
            throw new Error("Font request failed");
          }
          this.status = "loaded";
          return this;
        });
        created.push(this);
      }
    },
  );
  const fonts = Object.assign(new EventTarget(), { add: vi.fn(), delete: vi.fn() });
  Object.defineProperty(document, "fonts", { value: fonts });
  const resources = requiredUiFonts(document);
  await Promise.allSettled(resources.map((resource) => resource.retry()));
  expect(resources.map((resource) => resource.status())).toEqual(["ready", "failed"]);
  requiredUiFonts(document).forEach((resource, index) => expect(resource).toBe(resources[index]));
  await Promise.all(resources.map((resource) => resource.retry()));
  expect(resources.map((resource) => resource.status())).toEqual(["ready", "ready"]);
  expect(created).toHaveLength(3);
  expect(created[0]!.load).toHaveBeenCalledOnce();
  expect(fonts.delete).toHaveBeenCalledExactlyOnceWith(created[1]);
  expect(fonts.add).toHaveBeenCalledTimes(3);
});
