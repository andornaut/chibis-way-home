import type { FilledSlot, ZoneRecipe } from "../../data/types/index.ts";
import type { GiftBinding, GiftSlotFills } from "./assemblyContext.ts";

// The reservation has already consumed its canonical slot shuffle and capacity.
export function bindGiftSlots(
  binding: GiftBinding | undefined,
  filled: Map<FilledSlot, string>,
): void {
  if (!binding) {
    return;
  }
  for (const [slot, room] of filled) {
    if (slot.kind === "door" && room === binding.reservedRoom) {
      if (binding.room === null) {
        filled.delete(slot);
      } else {
        filled.set(slot, binding.room);
      }
    }
  }
}

export function slotFills(
  binding: GiftBinding | undefined,
  recipe: Pick<ZoneRecipe, "doors" | "events"> & Partial<Pick<ZoneRecipe, "start" | "startDoors">>,
): GiftSlotFills {
  return {
    door: recipe.doors.flatMap(({ count, room }) => Array<string>(count).fill(room)),
    event: recipe.events.flatMap(({ count, id }) => Array<string>(count).fill(id)),
    ...(binding && { giftBinding: binding }),
    ...(recipe.start !== undefined && { start: recipe.start }),
    ...(recipe.startDoors && { startDoors: recipe.startDoors }),
  };
}
