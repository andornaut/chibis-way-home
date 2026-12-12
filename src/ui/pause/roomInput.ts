import { focusKeyAction } from "../focus/index.ts";

// Room focus and activation input. Pause and Menu shortcuts are handled separately.
export type RoomEvent =
  | {
      readonly key: string;
      readonly kind: "key";
      readonly repeat: boolean;
      readonly shift: boolean;
    }
  | {
      readonly down: "leave" | undefined;
      readonly kind: "press";
      readonly up: "leave" | undefined;
    };

// Whether Leave has the keyboard's focus, and whether he leaves.
export interface RoomOutcome {
  readonly focused: boolean;
  readonly leaves: boolean;
}

// A press that goes down and lifts on Leave exits. Tab and the arrows focus Leave, and Enter
// and Space press it once focused. A held key's repeats never leave.
export function roomEvent(focused: boolean, event: RoomEvent): RoomOutcome {
  switch (event.kind) {
    case "press":
      return { focused, leaves: event.down === "leave" && event.up === "leave" };
    default: {
      const action = focusKeyAction(event.key, event.shift, event.repeat);
      if (action === "next" || action === "previous") {
        return { focused: true, leaves: false };
      }
      return { focused, leaves: action === "press" && focused };
    }
  }
}
