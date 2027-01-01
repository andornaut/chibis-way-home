// The built site a stage capture is checked against: its files, their hashes and the build manifest
// of those the site serves from group archives.
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { BuildManifest } from "@andornaut/game-kit/runtime/web/pwa/buildContract";

export interface CaptureFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}

export const digest = (bytes: string | Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
export const treeHash = (files: readonly CaptureFile[]) =>
  digest(JSON.stringify(files, ["path", "bytes", "sha256"]));

// This recipe matches the owner build receipt's sorted dist/ file manifest.
export function captureDist(directory: string): readonly CaptureFile[] {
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

const BUILD_MANIFEST = /^dist\/\.game-kit\/manifest-[^/]+\.json$/;
export const servedPath = (pathname: string) =>
  `dist${pathname.endsWith("/") ? `${pathname}index.html` : pathname}`;

// Each served path's sha256: the files of dist, and those the build manifest lists, which the
// router serves from group archives. The manifest must be dist's own.
export function servedFiles(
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

// The text of the build manifest in directory, whose files are dist.
export function readBuildManifest(directory: string, dist: readonly CaptureFile[]): string {
  const manifest = dist.find(({ path }) => BUILD_MANIFEST.test(path));
  if (manifest === undefined) {
    throw new Error("Capture dist has no build manifest");
  }
  return readFileSync(join(directory, manifest.path.slice("dist/".length)), "utf8");
}
