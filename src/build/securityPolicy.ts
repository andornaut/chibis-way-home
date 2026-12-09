// The security headers the build writes to the site's _headers, which Cloudflare serves with every
// static asset. The kit's securityHeadersPlugin adds the hashes of each page's inline <script>
// and <style> blocks to its rule's policy, so this module names only the sources a page loads.
import {
  BITMAP_FONT_RULE,
  CLOUDFLARE_ANALYTICS_DIRECTIVES,
  GAME_FILE_RULES,
  type HeadersRule,
  type HtmlPage,
  type PageRule,
  PLAY_PAGE_RULE,
} from "@andornaut/game-kit/build/securityHeaders";

// The kit's game file rules (common headers, the playable game, hashed output and its
// /.game-kit/ transport files) and the bitmap font descriptors the game ships.
export const FILE_RULES: readonly HeadersRule[] = [...GAME_FILE_RULES, BITMAP_FONT_RULE];

// Each built HTML page must match exactly one of these, or the build fails: two matching
// policies would join into one header and the browser would enforce both. Analytics are
// permitted on the surrounding website, outside the playable game.
export const PAGE_RULES: readonly PageRule[] = [
  { comment: "The home page.", directives: CLOUDFLARE_ANALYTICS_DIRECTIVES, path: "/" },
  PLAY_PAGE_RULE,
];

const NAV_SCRIPT_PATTERN = /<script\b[^>]*\ssrc\s*=\s*["']?\/nav\.js["'\s>]/i;
const NAV_STYLESHEET_PATTERN = /<link\b[^>]*\shref\s*=\s*["']?\/nav\.css["'\s>]/i;

// Why the build must fail for a page, or undefined when it need not: a page that loads /nav.js
// must link /nav.css, since the CSP has no hash for a <style> a script adds.
export function pageProblem({ fileName, html }: HtmlPage): string | undefined {
  return NAV_SCRIPT_PATTERN.test(html) && !NAV_STYLESHEET_PATTERN.test(html)
    ? `${fileName} loads /nav.js but does not link /nav.css, so its nav bar would be unstyled`
    : undefined;
}
