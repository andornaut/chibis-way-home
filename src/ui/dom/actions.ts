import type {
  ActionArrangement,
  ActionEdge,
  ActionGridArrangement,
} from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonRole, ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import {
  type ActionGroupFitOptions,
  type ActionGroupView,
  bindActionGroupFit,
  createActionGroup,
  type DomAction,
  type DomActionGridContext,
  type DomActionGroupContext,
  type FitAction,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";

import { registerLayout } from "./layout.ts";

// A group of actions in the HTML UI on the kit's action group (actionGroup.css): the group owns
// the gaps between its faces and each action's press area, which reaches the hit margin past its
// face and half the gap toward a neighbour. Each action's box is its face. Each arrangement puts
// the group's children in screen order, a primary action last in a row, and the DOM order is the
// focus order.

export type ActionsContext = Omit<DomActionGroupContext, "width">;

// A grid's context, and which of its actions keep their own size in their cells.
export type ActionsGridContext = Omit<DomActionGridContext, "width"> & {
  readonly locked?: (element: HTMLElement) => boolean;
};

export interface ActionsView {
  readonly element: HTMLElement;
  readonly group: ActionGroupView;
  // Measures and places the actions; undefined while the group is not rendered.
  arrange(): ActionArrangement<HTMLElement> | ActionGridArrangement<HTMLElement> | undefined;
}

// A text button's role: art's primary face, or the ordinary one.
export function actionRole(button: HTMLElement): ButtonRole {
  return button.classList.contains("ui-text-button-primary") ? "primary" : "secondary";
}

// Each element as an action at its measured face size, for a modal frame's footer, whose actions
// each take a size: a hidden one takes no room.
export function measuredActions(
  group: ActionGroupView,
  elements: readonly HTMLElement[],
  size?: ButtonSize,
): DomAction[] {
  const sizes = size === undefined ? group.measure(elements) : elements.map(() => size);
  return elements.map((element, index) => ({
    element,
    role: actionRole(element),
    size: element.hidden ? { height: 1, width: 1 } : sizes[index]!,
  }));
}

// A group holding elements, listed as they show, fitted by the kit (bindActionGroupFit) in
// context within width base px, or within its parent's content width, or as a grid while grid
// gives one. size fixes every face's size instead of measuring it.
export function createActions(
  document: Document,
  elements: readonly HTMLElement[],
  options: {
    readonly className?: string;
    readonly context?: ActionsContext | (() => ActionsContext);
    // The footer edge each listed action sits at, whatever its role and the count shown.
    readonly edges?: ReadonlyMap<HTMLElement, ActionEdge>;
    readonly grid?: () => ActionsGridContext | undefined;
    readonly size?: () => ButtonSize | undefined;
    // The room across in base px; "content" makes a row exactly as wide as its faces and gaps.
    readonly width?: number | "content";
  } = {},
): ActionsView {
  const group = createActionGroup(
    document,
    options.className === undefined ? {} : { className: options.className },
  );
  group.element.append(...elements);
  const context = () =>
    typeof options.context === "function" ? options.context() : options.context;
  const { width } = options;
  const fitting: ActionGroupFitOptions = {
    context: () => ({ ...context(), ...(width === "content" ? { axis: "row" as const } : {}) }),
    // The kit reads a grid context's own fields; each action carries its lock.
    grid: () => options.grid?.(),
    ...(typeof width === "number" ? { room: () => width } : {}),
    ...(width === "content" ? { width: "row" as const } : {}),
  };
  const actions = (): FitAction[] => {
    const grid = options.grid?.();
    const middle = grid === undefined ? context()?.middle?.element : undefined;
    const size = options.size?.();
    return ([...group.element.children] as HTMLElement[])
      .filter((child) => child !== middle)
      .map((element) => {
        const edge = grid === undefined ? options.edges?.get(element) : undefined;
        return {
          element,
          role: actionRole(element),
          ...(edge === undefined ? {} : { edge }),
          ...(grid?.locked?.(element) === true ? { locked: true } : {}),
          ...(size === undefined ? {} : { size }),
        };
      });
  };
  // The game's layout passes (registerLayout) own every refit, so each pass binds the kit's fit,
  // fits once and releases its window listeners.
  const arrange = () => {
    const fit = bindActionGroupFit(fitting, group, actions);
    try {
      return fit.fit();
    } finally {
      fit.dispose();
    }
  };
  registerLayout(arrange, group.element);
  return { arrange, element: group.element, group };
}
