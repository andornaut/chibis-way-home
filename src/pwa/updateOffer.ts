import {
  createUpdateOfferState,
  type UpdateOfferSnapshot,
  type UpdateOfferState,
} from "@andornaut/game-kit/runtime/web/pwa/dom/launch";

// The Update now prompt's state between the kit launch and UpdateScene. The kit offers each staged
// version once a session (onUpdateReady); the prompt shows until the player chooses. Update now
// keeps the offer visible, with its card closed and play resumed, while the save settles and the
// page reloads into the staged build; an offer that arrives meanwhile is dropped. The prompt closes if its switch fails
// or its offer becomes obsolete. Dismissing it continues play on the active build, and the next
// launch switches silently.
export function createUpdateOffer(): UpdateOfferState {
  return createUpdateOfferState({
    offerWhileAccepting: "drop",
    onAcceptFailure: (error) =>
      console.warn("Update now failed; play continues on this version.", error),
  });
}

// Calls listener with whether the prompt shows: at once, then on each change of that alone.
export function watchPromptShown(
  offer: { subscribe(listener: (snapshot: UpdateOfferSnapshot) => void): () => void },
  listener: (shown: boolean) => void,
): () => void {
  let shown: boolean | undefined;
  return offer.subscribe(({ visible }) => {
    if (visible !== shown) {
      shown = visible;
      listener(visible);
    }
  });
}
