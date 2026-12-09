import { CARD_CONTENT } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";

// The opening's and a conversation's Previous and Next: a footer row across the view, the card
// padding in from each side. Previous takes the start edge and Next the end edge (the kit's
// footer action edges), so each keeps its edge alone or together.
export const PAGING_ROW = {
  context: { axis: "row", variant: "footer" },
  edges: { next: "end", previous: "start" },
  width: SCREEN.width - 2 * CARD_CONTENT.padding,
} as const;
