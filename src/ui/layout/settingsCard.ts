import { FORM_ROW_ICON_TEXT_GAP, type FormRowLayout } from "@andornaut/game-kit/runtime/ui/formRow";
import { HIT_RULE } from "@andornaut/game-kit/runtime/ui/hitAreas";
import type { LayoutValues } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { CARD_CONTENT, SETTINGS_CARD, TEXT_BUTTON } from "../../data/layout.ts";
import { ACTION_HELP } from "./actionHelp.ts";
import { FONT_METRICS } from "./fontRoles.ts";
import { hitMargin } from "./hitAreas.ts";

// A switch row's geometry in base px, on the kit's form rows (formRow.css): each row is its own
// press target, at least the minimum target high and taller where its text wraps, so it gains no
// margin. Its label over its note is one block, centred on the row's height as its switch is. The
// switch, at art's size, sits over its state word, centred on it, the row gap apart, in a value
// column as wide as its list's widest state word or the switch, whichever is wider.
export const SWITCH_ROWS = {
  columnGap: CARD_CONTENT.gap,
  height: HIT_RULE.minTarget,
  switch: SETTINGS_CARD.switch,
  value: { gap: CARD_CONTENT.rowGap, state: "center" },
} as const satisfies FormRowLayout;

// The gap between a touch row's two control icons.
const ICON_GAP = ACTION_HELP.gap;

// A Settings row leads with a one-icon-wide slot. Its first icon aligns with the label line.
export const SETTINGS_ROWS = {
  ...SWITCH_ROWS,
  align: "start",
  icon: { size: SETTINGS_CARD.icon, slot: FONT_METRICS.body.lineHeight },
  iconTextGap: FORM_ROW_ICON_TEXT_GAP,
  value: { ...SWITCH_ROWS.value, flowAlign: "center", gap: CARD_CONTENT.rowGap + 2 },
} as const satisfies FormRowLayout;

// The metadata owns its press area. The footer can reach above its face by the shared margin.
const footerOutset = hitMargin({
  height: TEXT_BUTTON.height,
  width: TEXT_BUTTON.height,
  x: 0,
  y: 0,
});

// The lengths settings.css reads, in base px: the sprite icon's side, the gap between a touch
// row's control icons, the gap between Install's icon and its label, and the width install steps
// wrap within beside their glyph (and across the glyph's width as well without one).
export const SETTINGS_LAYOUT = {
  "--settings-footer-clearance": Math.max(0, footerOutset - CARD_CONTENT.gap),
  "--settings-icon": SETTINGS_CARD.icon,
  "--settings-icon-gap": ICON_GAP,
  "--settings-install-gap": SETTINGS_CARD.installIconGap,
  "--settings-steps-width": SETTINGS_CARD.stepsTextWidth,
} satisfies LayoutValues;
