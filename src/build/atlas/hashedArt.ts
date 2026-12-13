import { contentHash } from "@andornaut/game-kit/build/contentHash";
import { hashedIconUrl } from "@andornaut/game-kit/build/hashedIcons";

// An atlas page's file name in the build output, with its content hash.
export function atlasPageFileName(page: number, extension: string, bytes: Uint8Array): string {
  return hashedIconUrl("assets", `/art/atlas-${page}.${extension}`, contentHash(bytes)).slice(1);
}
