import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { decodePng } from "@andornaut/art-kit/build/png";
import { gitSourceState } from "@andornaut/game-kit/build/gitHead";
import { isPositive } from "@andornaut/game-kit/runtime/json";
import type { BuildManifest } from "@andornaut/game-kit/runtime/web/pwa/buildContract";

import { BIRD_FRAME } from "../assets/index.ts";
import { ARCHETYPES } from "../data/archetypes.ts";
import { BIRD } from "../data/bird.ts";
import { CHARACTERS } from "../data/characters.ts";
import { STAGE_PREVIEW } from "../data/layout.ts";
import { SCREEN, TILE } from "../data/screen.ts";
import { STAGE_PREVIEWS } from "../data/stagePreviews.ts";
import type { Point } from "../data/types/index.ts";
import { currentScreen } from "../rules/boss/index.ts";
import {
  askedStagePreview,
  STAGE_CONTEXT,
  type StagePreview,
  stagePreviewPlan,
  stagePreviewScroll,
  zoneLayout,
} from "../rules/stage/index.ts";
import { areaOf, startZone } from "../rules/zone/index.ts";
import {
  choiceOption,
  nodeArt,
  parseCommand,
  readJson,
  requiredOption,
  runMain,
  UsageError,
} from "../sim/index.ts";

interface CaptureFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}
interface CaptureBuild {
  readonly source: string;
  readonly artifact: { readonly treeSha256: string };
}
interface BuildReceipt extends CaptureBuild {
  readonly artifact: { readonly files: number; readonly path: "dist"; readonly treeSha256: string };
}
// explicit: the caller's previewX/previewY. start: the game's own start scroll, which prepare
// computes and the frozen page must report as its startScroll.
type CaptureCamera = "explicit" | "start";
// git: prepare read HEAD and a clean tracked tree itself. caller: the caller named the source and
// attested a clean tracked tree, for a checkout without git such as the check container.
type CaptureSourceCheck = "caller" | "git";
interface PreviewMetadata {
  readonly area: string;
  readonly areaSize: { readonly width: number; readonly height: number };
  readonly assemblySeed: number;
  readonly camera: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly zoom: number;
  };
  readonly inputEnabled: boolean;
  readonly motionSeed: number;
  readonly scroll: { readonly x: number; readonly y: number };
  readonly stage: string;
  readonly startScroll: { readonly x: number; readonly y: number };
  readonly steps: number;
}
export interface CaptureObservation {
  readonly observedAt: string;
  readonly url: string;
  readonly ready: boolean;
  readonly stage: string | undefined;
  readonly metadata: PreviewMetadata | undefined;
  readonly canvas: {
    readonly width: number;
    readonly height: number;
    readonly cssWidth: number;
    readonly cssHeight: number;
    readonly dpr: number;
  };
  readonly resources: readonly { readonly url: string; readonly sha256: string }[];
}
interface CaptureRequest {
  readonly status: "prepared";
  readonly source: string;
  readonly sourceCheck: CaptureSourceCheck;
  readonly camera: CaptureCamera;
  readonly buildReceiptSha256: string;
  // The text of dist's build manifest, which hashes the files its group archives hold.
  readonly buildManifest: string;
  readonly dist: readonly CaptureFile[];
  readonly distSha256: string;
  readonly preview: StagePreview;
  readonly imageKey: string;
  readonly url: string;
}
const digest = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const treeHash = (files: readonly CaptureFile[]) =>
  digest(JSON.stringify(files, ["path", "bytes", "sha256"]));
const BUILD_MANIFEST = /^dist\/\.game-kit\/manifest-[^/]+\.json$/;
const servedPath = (pathname: string) =>
  `dist${pathname.endsWith("/") ? `${pathname}index.html` : pathname}`;

// Each served path's sha256: the files of dist, and those the build manifest lists, which the
// router serves from group archives. The manifest must be dist's own.
function servedFiles(
  dist: readonly CaptureFile[],
  buildManifest: string,
): ReadonlyMap<string, string> {
  const listed = dist.filter(({ path }) => BUILD_MANIFEST.test(path));
  if (listed.length !== 1 || listed[0]!.sha256 !== digest(buildManifest)) {
    throw new Error("Missing or mismatched build manifest");
  }
  const { files } = JSON.parse(buildManifest) as BuildManifest;
  return new Map([
    ...files.map(
      ({ sha256, url }) => [servedPath(new URL(url, "http://localhost").pathname), sha256] as const,
    ),
    ...dist.map(({ path, sha256 }) => [path, sha256] as const),
  ]);
}

// The browser probe repeats this list, since it runs as standalone source.
const PREVIEW_HOSTS = ["localhost", "127.0.0.1", "[::1]", "chibi-preview"];
const CAMERAS: readonly CaptureCamera[] = ["explicit", "start"];
const SOURCE_CHECKS: readonly CaptureSourceCheck[] = ["caller", "git"];

// The owner build receipt for the exact dist: its source and the hash of its file manifest.
export function buildReceipt(source: string, dist: readonly CaptureFile[]): BuildReceipt {
  if (!/^[a-f0-9]{40}$/.test(source) || !dist.some(({ path }) => path === "dist/play/index.html")) {
    throw new Error("Build receipt needs an exact source and a built dist");
  }
  return { artifact: { files: dist.length, path: "dist", treeSha256: treeHash(dist) }, source };
}

// The game's own start scroll for preview, as ZoneScene computes it before a preview replaces it:
// the same plan, layout and entry, and the camera following his feet. Art comes from public/art.
export function startPreviewScroll(preview: Omit<StagePreview, "scroll">): Point {
  const art = nodeArt();
  const layout = zoneLayout(
    TILE,
    BIRD_FRAME,
    { archetypes: ARCHETYPES, characters: CHARACTERS },
    art.hitboxes,
    art.tilesets,
    new Set(),
    stagePreviewPlan(STAGE_CONTEXT, preview.assemblySeed, preview.key),
  );
  const zone = startZone(BIRD, layout, preview.motionSeed);
  const { x, y } = currentScreen(BIRD, areaOf(layout, zone.area), zone.bird);
  return { x, y };
}

// This recipe matches the owner build receipt's sorted dist/ file manifest.
function captureDist(directory: string): readonly CaptureFile[] {
  const files: CaptureFile[] = [];
  const visit = (relative: string) => {
    for (const name of readdirSync(join(directory, relative))) {
      const at = join(relative, name);
      const path = join(directory, at);
      const info = lstatSync(path);
      if (info.isDirectory()) {
        visit(at);
      } else if (info.isFile()) {
        const bytes = readFileSync(path);
        files.push({
          bytes: bytes.length,
          path: `dist/${at.replaceAll("\\", "/")}`,
          sha256: digest(bytes),
        });
      } else {
        throw new Error("Capture dist must contain only regular files and directories");
      }
    }
  };
  visit("");
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

export function prepareCapture(
  context: {
    readonly camera: CaptureCamera;
    readonly origin: string;
    readonly source: string;
    readonly sourceCheck: CaptureSourceCheck;
    readonly build: CaptureBuild;
    readonly buildReceiptSha256: string;
    readonly buildManifest: string;
    readonly dist: readonly CaptureFile[];
  },
  search: string,
): CaptureRequest {
  const origin = new URL(context.origin);
  if (
    !PREVIEW_HOSTS.includes(origin.hostname) ||
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/"
  ) {
    throw new Error("Use the existing local preview origin");
  }
  const preview = askedStagePreview(Object.keys(STAGE_PREVIEWS), search);
  if (
    !preview ||
    !CAMERAS.includes(context.camera) ||
    !SOURCE_CHECKS.includes(context.sourceCheck) ||
    !/^[a-f0-9]{40}$/.test(context.source) ||
    !/^[a-f0-9]{64}$/.test(context.buildReceiptSha256) ||
    context.build.source !== context.source ||
    context.build.artifact.treeSha256 !== treeHash(context.dist) ||
    !context.dist.some(({ path }) => path === "dist/play/index.html")
  ) {
    throw new Error("Missing or mismatched exact source/build/dist evidence");
  }
  servedFiles(context.dist, context.buildManifest);
  const url = new URL("/play/", origin);
  url.searchParams.set("stagePreview", preview.key);
  url.searchParams.set("assembly", String(preview.assemblySeed));
  url.searchParams.set("seed", String(preview.motionSeed));
  url.searchParams.set("previewX", String(preview.scroll.x));
  url.searchParams.set("previewY", String(preview.scroll.y));
  return {
    buildManifest: context.buildManifest,
    buildReceiptSha256: context.buildReceiptSha256,
    camera: context.camera,
    dist: context.dist,
    distSha256: treeHash(context.dist),
    imageKey: STAGE_PREVIEWS[preview.key]!,
    preview,
    source: context.source,
    sourceCheck: context.sourceCheck,
    status: "prepared",
    url: url.href,
  };
}

// Run this function through the existing browser's evaluate tool, never through a new browser.
// Its observations are caller-supplied evidence; the CLI validates consistency, not authenticity.
export async function observePreviewCapture(): Promise<CaptureObservation> {
  if (
    !["localhost", "127.0.0.1", "[::1]", "chibi-preview"].includes(location.hostname) ||
    location.pathname !== "/play/" ||
    !new URLSearchParams(location.search).has("stagePreview")
  ) {
    throw new Error("Use the prepared local preview page");
  }
  const canvas = document.querySelector<HTMLCanvasElement>("#game canvas");
  if (!canvas) {
    throw new Error("No preview canvas");
  }
  const rect = canvas.getBoundingClientRect();
  const urls = new Set(
    [
      location.href,
      ...performance.getEntriesByType("resource").map(({ name }) => name),
      ...[...document.querySelectorAll<HTMLScriptElement>("script[src]")].map(({ src }) => src),
      ...[...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
        ({ href }) => href,
      ),
    ].filter((url) => new URL(url).origin === location.origin),
  );
  const resources = await Promise.all(
    [...urls].map(async (url) => {
      const response = await fetch(url, { credentials: "omit" });
      if (!response.ok) {
        throw new Error("Cannot observe served preview resource");
      }
      const bytes = await response.arrayBuffer();
      const hash = await crypto.subtle.digest("SHA-256", bytes);
      return {
        sha256: [...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, "0")).join(""),
        url,
      };
    }),
  );
  return {
    canvas: {
      cssHeight: rect.height,
      cssWidth: rect.width,
      dpr: devicePixelRatio,
      height: canvas.height,
      width: canvas.width,
    },
    metadata: canvas.dataset.stagePreviewMetadata
      ? (JSON.parse(canvas.dataset.stagePreviewMetadata) as PreviewMetadata)
      : undefined,
    observedAt: new Date().toISOString(),
    ready: canvas.dataset.stagePreviewReady === "true",
    resources,
    stage: canvas.dataset.stagePreview,
    url: location.href,
  };
}

export function verifyCapture(
  request: CaptureRequest,
  observation: CaptureObservation,
  png: Uint8Array,
) {
  const metadata = observation.metadata;
  const view = observation.canvas;
  if (
    request.status !== "prepared" ||
    !CAMERAS.includes(request.camera) ||
    !SOURCE_CHECKS.includes(request.sourceCheck) ||
    !/^[a-f0-9]{40}$/.test(request.source) ||
    !/^[a-f0-9]{64}$/.test(request.buildReceiptSha256) ||
    STAGE_PREVIEWS[request.preview.key] === undefined ||
    request.imageKey !== STAGE_PREVIEWS[request.preview.key] ||
    treeHash(request.dist) !== request.distSha256 ||
    observation.url !== request.url ||
    observation.ready !== true ||
    observation.stage !== request.preview.key ||
    !metadata ||
    metadata.stage !== request.preview.key ||
    metadata.steps !== 0 ||
    metadata.inputEnabled !== false ||
    metadata.assemblySeed !== request.preview.assemblySeed ||
    metadata.motionSeed !== request.preview.motionSeed ||
    !metadata.area
  ) {
    throw new Error("Missing or mismatched actual frozen-preview observation");
  }
  const dimensions = [
    view.width,
    view.height,
    view.dpr,
    metadata.areaSize.width,
    metadata.areaSize.height,
    metadata.camera.width,
    metadata.camera.height,
    metadata.camera.zoom,
  ];
  if (
    !dimensions.every(isPositive) ||
    view.cssWidth !== SCREEN.width ||
    view.cssHeight !== SCREEN.height ||
    metadata.camera.x !== 0 ||
    metadata.camera.y !== 0 ||
    metadata.camera.width !== view.width ||
    metadata.camera.height !== view.height ||
    metadata.camera.zoom !== view.width / SCREEN.width ||
    view.width / view.height !== SCREEN.width / SCREEN.height
  ) {
    throw new Error("Preview capture has unsupported letterbox, scale or canvas geometry");
  }
  const expectedScroll = stagePreviewScroll(SCREEN, metadata.areaSize, request.preview.scroll);
  if (metadata.scroll.x !== expectedScroll.x || metadata.scroll.y !== expectedScroll.y) {
    throw new Error("Actual camera does not match clamped preview request");
  }
  if (
    request.camera === "start" &&
    (metadata.startScroll?.x !== request.preview.scroll.x ||
      metadata.startScroll?.y !== request.preview.scroll.y)
  ) {
    throw new Error("Actual start camera does not match the prepared start scroll");
  }
  const expected = servedFiles(request.dist, request.buildManifest);
  const observed = new Map<string, string>();
  for (const resource of observation.resources) {
    const url = new URL(resource.url);
    if (url.origin !== new URL(request.url).origin) {
      throw new Error("Unexpected capture resource origin");
    }
    const path = servedPath(url.pathname);
    if (expected.get(path) !== resource.sha256) {
      throw new Error("Served resource differs from exact build");
    }
    observed.set(path, resource.sha256);
  }
  const page = request.dist.find(({ path }) => path === "dist/play/index.html")!;
  if (
    observed.get(page.path) !== page.sha256 ||
    ![...observed.keys()].some((path) => path.endsWith(".js")) ||
    !Number.isFinite(Date.parse(observation.observedAt))
  ) {
    throw new Error("Missing actual page, script or observation time");
  }
  const rawSha256 = digest(png);
  const image = decodePng(png);
  if (image.width !== SCREEN.width || image.height !== SCREEN.height) {
    throw new Error("Raw preview PNG must remain 720x360");
  }
  return {
    art: {
      imageKey: request.imageKey,
      operation:
        "Art uses this same raw hash, nearest-neighbour resize once, existing PNG export policy",
      size: STAGE_PREVIEW,
    },
    authority:
      "Caller-supplied browser observations checked against the exact owner build receipt; CLI did not capture",
    buildReceiptSha256: request.buildReceiptSha256,
    camera: { mode: request.camera, scroll: metadata.scroll },
    distSha256: request.distSha256,
    observation,
    raw: { bytes: png.length, height: image.height, sha256: rawSha256, width: image.width },
    request,
    source: request.source,
    status: "verified-observed-frame" as const,
  };
}

const USAGE = `Usage:
  node src/tools/stagePreviewCapture.ts build-receipt --dist DIR [--source SHA --clean-tree] --out NEW_FILE
  node src/tools/stagePreviewCapture.ts prepare --dist DIR --build-receipt FILE [--source SHA --clean-tree] \\
    --origin URL --stage KEY --assembly N --seed N (--x N --y N | --camera start) --out NEW_DIR
  node src/tools/stagePreviewCapture.ts verify --request FILE --observation FILE --png FILE --out NEW_FILE
Without --source, the tool reads HEAD and requires a clean tracked tree with git. --source SHA with
--clean-tree attests both for a checkout without git; inside the check container, CHECK_REVISION
must equal SHA and CHECK_SOURCE_DIRTY must be false. --camera start uses the game's own start scroll.
Prepare does not capture. Run observe.js in the existing browser and capture its canvas as a 720x360 PNG.
Then verify. No browser is launched.
Exits 1 when verify's observation fails its checks, and 2 on a usage error or when a command cannot run.`;

const SOURCE = { "clean-tree": { type: "boolean" }, source: { type: "string" } } as const;
const COMMANDS = {
  "build-receipt": { ...SOURCE, dist: { type: "string" }, out: { type: "string" } },
  prepare: {
    ...SOURCE,
    assembly: { type: "string" },
    "build-receipt": { type: "string" },
    camera: { type: "string" },
    dist: { type: "string" },
    origin: { type: "string" },
    out: { type: "string" },
    seed: { type: "string" },
    stage: { type: "string" },
    x: { type: "string" },
    y: { type: "string" },
  },
  verify: {
    observation: { type: "string" },
    out: { type: "string" },
    png: { type: "string" },
    request: { type: "string" },
  },
} as const;

// The checkout's source and how it was checked: git where it exists, otherwise the caller's
// attestation, cross-checked against the check container's own revision and dirty flag.
export function checkoutSource(
  context: { readonly env: NodeJS.ProcessEnv; readonly root: string },
  values: { readonly source?: string; readonly cleanTree?: boolean },
): { readonly source: string; readonly sourceCheck: CaptureSourceCheck } {
  if (values.source === undefined) {
    if (values.cleanTree) {
      throw new Error("--clean-tree attests a named --source");
    }
    const { dirty, head } = gitSourceState(context.root);
    if (dirty) {
      throw new Error("Prepare requires a clean source checkout");
    }
    return { source: head, sourceCheck: "git" };
  }
  if (!/^[a-f0-9]{40}$/.test(values.source) || !values.cleanTree) {
    throw new Error("--source needs a full commit SHA and --clean-tree");
  }
  const { CHECK_REVISION: revision, CHECK_SOURCE_DIRTY: dirty } = context.env;
  if (
    (revision !== undefined && revision !== values.source) ||
    (dirty !== undefined && dirty !== "false")
  ) {
    throw new Error("--source differs from the check container's clean revision");
  }
  return { source: values.source, sourceCheck: "caller" };
}

const writeNewJson = (path: string, value: unknown) =>
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx" });

// Runs the command args name: 0, or 1 when verify's observation fails its checks. A usage error
// or a command that could not run throws.
function main(args: readonly string[]): number {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const parsed = parseCommand(COMMANDS, args);
  if (parsed.values.help) {
    console.log(USAGE);
    return 0;
  }
  const checked = (values: { readonly "clean-tree"?: boolean; readonly source?: string }) =>
    checkoutSource(
      { env: process.env, root },
      {
        cleanTree: values["clean-tree"] === true,
        ...(values.source !== undefined && { source: values.source }),
      },
    );
  if (parsed.command === "build-receipt") {
    const { source } = checked(parsed.values);
    const receipt = buildReceipt(source, captureDist(requiredOption("dist", parsed.values.dist)));
    writeNewJson(requiredOption("out", parsed.values.out), receipt);
    console.log(JSON.stringify(receipt));
  } else if (parsed.command === "prepare") {
    const values = parsed.values;
    const { source, sourceCheck } = checked(values);
    const receipt = readFileSync(requiredOption("build-receipt", values["build-receipt"]));
    const camera = choiceOption("--camera", CAMERAS, values.camera ?? "explicit");
    if (camera === "start" && (values.x !== undefined || values.y !== undefined)) {
      throw new UsageError("--camera start replaces --x and --y");
    }
    const params = new URLSearchParams({
      assembly: requiredOption("assembly", values.assembly),
      seed: requiredOption("seed", values.seed),
      stagePreview: requiredOption("stage", values.stage),
    });
    // The start scroll is computed from the same validated stage and seeds.
    const scroll =
      camera === "start"
        ? startPreviewScroll(
            askedStagePreview(Object.keys(STAGE_PREVIEWS), `?${params}&previewX=0&previewY=0`)!,
          )
        : { x: requiredOption("x", values.x), y: requiredOption("y", values.y) };
    params.set("previewX", String(scroll.x));
    params.set("previewY", String(scroll.y));
    const directory = requiredOption("dist", values.dist);
    const dist = captureDist(directory);
    const manifest = dist.find(({ path }) => BUILD_MANIFEST.test(path));
    if (manifest === undefined) {
      throw new Error("Capture dist has no build manifest");
    }
    const request = prepareCapture(
      {
        build: JSON.parse(receipt.toString()),
        buildManifest: readFileSync(join(directory, manifest.path.slice("dist/".length)), "utf8"),
        buildReceiptSha256: digest(receipt),
        camera,
        dist,
        origin: requiredOption("origin", values.origin),
        source,
        sourceCheck,
      },
      `?${params}`,
    );
    const out = requiredOption("out", values.out);
    mkdirSync(out);
    writeNewJson(join(out, "request.json"), request);
    writeFileSync(join(out, "observe.js"), `(${observePreviewCapture.toString()})\n`, {
      flag: "wx",
    });
    console.log(
      JSON.stringify({
        camera: request.camera,
        observationFormat: "function",
        observationScript: join(out, "observe.js"),
        request: join(out, "request.json"),
        scroll: request.preview.scroll,
        status: request.status,
        url: request.url,
      }),
    );
  } else if (parsed.command === "verify") {
    const { observation, out, png, request } = parsed.values;
    const asked = readJson(requiredOption("request", request)) as CaptureRequest;
    const observed = readJson(requiredOption("observation", observation)) as CaptureObservation;
    const image = readFileSync(requiredOption("png", png));
    let receipt;
    try {
      receipt = verifyCapture(asked, observed, image);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      return 1;
    }
    writeNewJson(requiredOption("out", out), receipt);
    console.log(
      JSON.stringify({
        camera: receipt.camera,
        imageKey: receipt.art.imageKey,
        raw: receipt.raw,
        status: receipt.status,
      }),
    );
  }
  return 0;
}
runMain(import.meta.url, USAGE, main);
