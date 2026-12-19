import type { ActionFooterAlign } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { HIT_RULE } from "@andornaut/game-kit/runtime/ui/hitAreas";
import { MODAL_FRAME, type ModalFrameLayout } from "@andornaut/game-kit/runtime/ui/modalFrame";
import {
  createPressContext,
  type PressContext,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";
import { mountModalCard } from "@andornaut/game-kit/runtime/web/ui/dom/modalCard";
import {
  createModalFrame,
  type DomModalFrameContext,
  type ModalFrameParts,
  type ModalFrameView,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";
import { readUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { createGameCloseButton } from "../binding/index.ts";
import { type CardWidth, FONT_METRICS, hitMargin, UI_FONT_FACE } from "../layout/index.ts";
import { type ActionsContext, measuredActions } from "./actions.ts";
import { rendered, watchLayout } from "./refit.ts";

// A modal card in the HTML UI on the kit's modal frame (modalFrame.css), fitted by the kit's
// modal card (mountModalCard): the frame's backdrop covers the whole viewport, letterbox bars
// included, and takes the presses outside the card, and on the play view the card in art's
// ui-settings-card frame at its width family's width, centred, as tall as its content up to the
// view's height less the screen margin, past which its body scrolls. The card holds its title,
// its content, an optional pinned footer and an optional close X (the kit's closeButton), which
// is last in the focus order. Every part is placed from the card's outer edge in whole base px.
// The card's press context clamps the press areas of the groups and rows added to it, and of its
// footer, toward each other. A footer without a pager centres its actions as one group on a small
// or medium card, and on a large card centres one or two and pins three or more to its edges
// (cardFooterAlign).

// The play view a card is centred in.
const VIEW = { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 } as const;

// The close X's face in from the card's top and right edges; its press target is the hit rule's.
const CLOSE = {
  face: {
    height: CARD_CONTENT.closeSize,
    width: CARD_CONTENT.closeSize,
    x: CARD_CONTENT.closeInset,
    y: CARD_CONTENT.closeInset,
  },
} as const;

// The title's ink sits as far below the frame's inner edge as the content sits below its ink:
// the title's box is centred in the header, then moved down by half the frame's edge. Beside a
// close X the header is taller than the title by an odd length, whose spare unit goes above.
const TITLE_INSET = CARD_CONTENT.padding - CARD_CONTENT.frameBorder / 2;
const TITLE_INK_OFFSET = CARD_CONTENT.frameBorder / 2;

// A one-line title's box: the heading's cap height, rounded up to a whole base px.
const TITLE_LINE = FONT_METRICS.mainHeading.size * UI_FONT_FACE.capHeight;

// Layout measures the heading on the game's axes, including when the play frame turns 90°.
function measuredTitleHeight(title: HTMLElement, unit: number): number {
  const units = layoutBorderBoxSize(title).height / unit;
  return Math.ceil(Math.max(TITLE_LINE, units - 1e-6));
}

// A closeable card's body starts where its first press area clears the close X's press target by
// the gap: by default a text button's, which reaches the hit margin above its face.
const CLOSEABLE_BODY_OUTSET = hitMargin({
  height: TEXT_BUTTON.height,
  width: TEXT_BUTTON.height,
  x: 0,
  y: 0,
});

// The close X's press target ends this far below the card's top, the gap included.
const CLOSE_CLEAR =
  CLOSE.face.y + CLOSE.face.height / 2 + HIT_RULE.minTarget / 2 + CARD_CONTENT.gap;

// A footer's placement without a middle slot (a pager) by the card's width family: the kit's
// centre on small and medium cards, its auto on large ones. A pager footer keeps auto.
export function cardFooterAlign(family: CardWidth, pager = false): ActionFooterAlign {
  return pager || family === "large" ? "auto" : "centre";
}

// What the kit's frame places a card from: its context, its title's insets and how far the
// body's first press area reaches above the body.
export function cardFramePlacement(card: {
  // How far the body's first press area reaches above it, on a closeable card.
  readonly bodyOutset?: number;
  readonly bottomInset?: number;
  readonly close: boolean;
  readonly content?: Rect;
  readonly family: CardWidth;
  // The title's measured height, where it is not one line.
  readonly titleHeight?: number;
  readonly titleInset?: number;
  readonly titled: boolean;
}): {
  readonly bodyOutset?: number;
  readonly context: DomModalFrameContext;
  // A titled card's title insets.
  readonly title?: { readonly inkOffset?: number; readonly inset: number };
} {
  const bodyOutset = card.bodyOutset ?? CLOSEABLE_BODY_OUTSET;
  const height = card.titleHeight ?? Math.ceil(TITLE_LINE);
  const titleInset = card.titleInset ?? TITLE_INSET;
  // The header the close X's clearance sets, unless a taller title sets it. The title's ink is
  // centred between the frame's inner edge and the header's end, on the nearest whole pixel.
  const header = CLOSE_CLEAR + bodyOutset;
  const fits = card.close && height + 2 * titleInset < header;
  const top = Math.round((CARD_CONTENT.frameBorder + header - TITLE_LINE) / 2);
  return {
    ...(card.close ? { bodyOutset } : {}),
    context: {
      ...(card.close ? { close: CLOSE } : {}),
      content: card.content ?? VIEW,
      families: CARD_WIDTH,
      family: card.family,
      gap: CARD_CONTENT.gap,
      ...(card.bottomInset === undefined ? {} : { insets: { bottom: card.bottomInset } }),
      margin: MODAL_FRAME.margin,
      padding: CARD_CONTENT.padding,
    },
    ...(card.titled
      ? {
          title: {
            inkOffset: fits ? top - Math.floor((header - height) / 2) : TITLE_INK_OFFSET,
            inset: titleInset,
          },
        }
      : {}),
  };
}

export interface CardFrameOptions {
  // A card the player must answer rather than one they may browse past.
  readonly alert?: boolean;
  // The card's own class names.
  readonly className?: string;
  // How far the body's first press area reaches above it on a closeable card: a text button's
  // hit margin by default, and none for a body that starts with text or rows.
  readonly bodyOutset?: number;
  readonly bottomInset?: number;
  // The close X's accessible name, for a card with one.
  readonly close?: string;
  // The rect of the play view the card is centred in; the whole view by default.
  readonly content?: Rect | (() => Rect);
  // Text the card is described by, as its content's first paragraph.
  readonly description?: string;
  readonly id: string;
  // The scene view's own class names.
  readonly sceneClassName?: string;
  // The card's title, which names it. A card without one starts its content at the top padding
  // and is named by label.
  readonly title?: string;
  readonly titleInset?: number;
  // An untitled card's accessible name.
  readonly label?: string;
  readonly width: CardWidth;
}

type FooterGrid = Extract<
  ModalFrameParts["footer"],
  { actions: readonly unknown[] }
>["fallbackGrid"];

export interface CardFrame {
  readonly backdrop: HTMLElement;
  readonly close?: HTMLButtonElement;
  // The box the card's content is appended to.
  readonly content: HTMLElement;
  // The card itself: role dialog or alertdialog, named by its title.
  readonly dialog: HTMLElement;
  readonly frame: ModalFrameView;
  // The press context of the card's neighbouring groups and rows; the footer is in it.
  readonly presses: PressContext;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  readonly title: HTMLElement;
  // Releases the card's fits and its frame.
  dispose(): void;
  // Measures and places the card; its last placement while it is not rendered, undefined before
  // its first.
  layout(): ModalFrameLayout | undefined;
  // Pins actions in the card's footer below its scrolling body, in screen order with any middle
  // slot. Omit the footer by passing no actions.
  setFooter(
    actions: readonly HTMLElement[],
    context?: ActionsContext | (() => ActionsContext),
    fallbackGrid?: FooterGrid,
  ): void;
}

// A card frame's appearance: art's card frame over a backdrop that covers the viewport.
const CARD_APPEARANCE = {
  backdropCover: "viewport",
  cardClassName: "ui-card",
  skinClassName: "ui-frame ui-card-skin",
  titleClassName: "ui-card-title",
} as const;

// The modal card context and frame appearance of a titled, closeable card that a kit component
// builds in host and fits (mountModalCard), such as the update offer card: family's width,
// centred in the play view while its frame, host's first child, is rendered, with the body
// outset and title insets of createCardFrame's cards.
export function kitCardFrame(family: CardWidth, host: HTMLElement) {
  const place = (titleHeight?: number) =>
    cardFramePlacement({
      close: true,
      family,
      ...(titleHeight === undefined ? {} : { titleHeight }),
      titled: true,
    });
  const { context } = place();
  return {
    appearance: CARD_APPEARANCE,
    card: {
      content: () => {
        const frame = host.firstElementChild;
        return frame !== null && rendered(frame) ? VIEW : undefined;
      },
      families: CARD_WIDTH,
      family,
      frame: { ...context, close: CLOSE },
      onMiss: (error: RangeError) => console.warn("A UI layout does not fit", error),
      parts: () => {
        const title = host.querySelector<HTMLElement>(`.${CARD_APPEARANCE.titleClassName}`);
        const placed = place(
          title === null ? undefined : measuredTitleHeight(title, readUnit(title)),
        );
        return {
          bodyOutset: placed.bodyOutset!,
          footer: { align: cardFooterAlign(family) },
          title: placed.title!,
        };
      },
    },
  };
}

export function createCardFrame(document: Document, options: CardFrameOptions): CardFrame {
  const frame = createModalFrame(document, {
    ...CARD_APPEARANCE,
    cardClassName: [CARD_APPEARANCE.cardClassName, options.className].filter(Boolean).join(" "),
    ...(options.description === undefined ? {} : { description: options.description }),
    id: options.id,
    role: options.alert === true ? "alertdialog" : "dialog",
    ...(options.title === undefined ? { label: options.label! } : { title: options.title }),
  });
  frame.content.classList.add("ui-card-content");
  frame.content.querySelector(".ui-modal-text")?.classList.add("ui-card-text");
  const root = document.createElement("div");
  root.className = ["ui-card-scene", options.sceneClassName].filter(Boolean).join(" ");
  const view = document.createElement("div");
  view.className = "ui-view";
  view.append(frame.element);
  root.append(view);
  const close =
    options.close === undefined
      ? undefined
      : createGameCloseButton(document, options.close).element;
  if (close !== undefined) {
    frame.card.append(close);
  }
  const presses = createPressContext(frame.card);
  let footer:
    | {
        readonly actions: readonly HTMLElement[];
        readonly context?: ActionsContext | (() => ActionsContext);
        readonly fallbackGrid?: FooterGrid;
      }
    | undefined;
  const place = (titleHeight?: number) =>
    cardFramePlacement({
      ...(options.bodyOutset === undefined ? {} : { bodyOutset: options.bodyOutset }),
      ...(options.bottomInset === undefined ? {} : { bottomInset: options.bottomInset }),
      close: close !== undefined,
      family: options.width,
      ...(titleHeight === undefined ? {} : { titleHeight }),
      ...(options.titleInset === undefined ? {} : { titleInset: options.titleInset }),
      titled: options.title !== undefined,
    });
  const { bodyOutset, context } = place();
  // The caller's footer context over the width family's align.
  const footerContext = (given?: ActionsContext | (() => ActionsContext)): ActionsContext => {
    const resolved = typeof given === "function" ? given() : given;
    return {
      align: cardFooterAlign(options.width, resolved?.middle !== undefined),
      ...resolved,
    };
  };
  const card = mountModalCard(
    {
      content: () => {
        if (!rendered(frame.element)) {
          return undefined;
        }
        return typeof options.content === "function"
          ? options.content()
          : (options.content ?? VIEW);
      },
      families: CARD_WIDTH,
      family: options.width,
      // The kit's card sets the content rect, width families and family over the context's.
      frame: context,
      onMiss: (error) => console.warn("A UI layout does not fit", error),
      parts: () => ({
        ...(bodyOutset === undefined ? {} : { bodyOutset }),
        ...(close === undefined ? {} : { close }),
        ...(footer === undefined
          ? {}
          : {
              footer: {
                actions: measuredActions(frame.footer, footer.actions),
                ...(footer.fallbackGrid === undefined ? {} : { fallbackGrid: footer.fallbackGrid }),
                context: footerContext(footer.context),
              },
            }),
        ...(options.title === undefined
          ? {}
          : { title: place(measuredTitleHeight(frame.title, readUnit(frame.card))).title! }),
      }),
    },
    frame,
  );
  const applyPresses = () => {
    if (rendered(frame.element)) {
      presses.apply();
    }
  };
  const layout = () => {
    const placed = card.fit();
    applyPresses();
    return placed?.frame;
  };
  layout();
  // The kit's card fits again on its refits (mountModalCard), and the press areas follow.
  const stopPresses = watchLayout(applyPresses, frame.card);
  return {
    backdrop: frame.backdrop,
    ...(close === undefined ? {} : { close }),
    content: frame.content,
    dialog: frame.card,
    dispose() {
      stopPresses();
      card.dispose();
      frame.dispose();
    },
    frame,
    layout,
    presses,
    root,
    setFooter(actions, context, fallbackGrid) {
      if (actions.length === 0) {
        presses.remove(frame.footer);
        footer?.actions
          .filter((action) => action.parentElement === frame.footer.element)
          .forEach((action) => action.remove());
        footer = undefined;
      } else {
        frame.footer.element.append(...actions);
        presses.add(frame.footer);
        footer = {
          actions,
          ...(context === undefined ? {} : { context }),
          ...(fallbackGrid === undefined ? {} : { fallbackGrid }),
        };
      }
      layout();
    },
    title: frame.title,
  };
}
