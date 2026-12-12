import {
  ObsoleteUpdateOfferError,
  type UpdateOffer,
} from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { describe, expect, it, vi } from "vitest";

import { createUpdateOffer, watchPromptShown } from "./updateOffer.ts";

// A staged version's offer, whose updateNow awaits the save it is given and then settles as
// settle says.
function staged(settle: () => Promise<void> = () => new Promise<void>(() => {})) {
  const updateNow = vi.fn(async (save: () => void | PromiseLike<void>) => {
    await save();
    await settle();
  });
  return { dismiss: vi.fn(), updateNow, version: "b" } satisfies UpdateOffer;
}

describe("Update now prompt", () => {
  it("shows the kit's offer and ignores choices while none shows", () => {
    const prompt = createUpdateOffer();
    const shown = vi.fn();
    watchPromptShown(prompt, shown);
    const save = vi.fn(async () => {});
    prompt.accept(save);
    prompt.dismiss();
    expect(save).not.toHaveBeenCalled();
    const offer = staged();
    prompt.offer(offer);
    expect(shown.mock.calls).toEqual([[false], [true]]);
  });

  it("dismisses once, continuing play, and shows only a later offer again", () => {
    const prompt = createUpdateOffer();
    const shown = vi.fn();
    watchPromptShown(prompt, shown);
    const offer = staged();
    prompt.offer(offer);
    prompt.dismiss();
    prompt.dismiss();
    expect(offer.dismiss).toHaveBeenCalledOnce();
    expect(offer.updateNow).not.toHaveBeenCalled();
    expect(shown.mock.calls).toEqual([[false], [true], [false]]);
    prompt.offer(staged());
    expect(shown).toHaveBeenLastCalledWith(true);
  });

  it("passes the save to Update now once and keeps the prompt shown while it switches", async () => {
    const prompt = createUpdateOffer();
    const shown = vi.fn();
    watchPromptShown(prompt, shown);
    const offer = staged();
    prompt.offer(offer);
    let saved!: () => void;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          saved = resolve;
        }),
    );
    prompt.accept(save);
    prompt.accept(save);
    prompt.dismiss();
    prompt.offer(staged());
    expect(offer.updateNow).toHaveBeenCalledOnce();
    expect(offer.updateNow.mock.calls[0]![0]).toBe(save);
    expect(offer.dismiss).not.toHaveBeenCalled();
    saved();
    await Promise.resolve();
    expect(shown.mock.calls).toEqual([[false], [true]]);
  });

  it("closes an obsolete accepted prompt without accepting a later offer", async () => {
    const prompt = createUpdateOffer();
    const shown = vi.fn();
    watchPromptShown(prompt, shown);
    const offer = staged();
    offer.updateNow.mockRejectedValueOnce(new ObsoleteUpdateOfferError(offer.version));
    prompt.offer(offer);
    prompt.accept(async () => {});
    await offer.updateNow.mock.results[0]!.value.catch(() => {});
    expect(shown.mock.calls).toEqual([[false], [true], [false]]);

    const next = { ...staged(), version: "c" };
    prompt.offer(next);
    expect(shown).toHaveBeenLastCalledWith(true);
    expect(next.updateNow).not.toHaveBeenCalled();
    const save = vi.fn(async () => {});
    prompt.accept(save);
    expect(next.updateNow).toHaveBeenCalledExactlyOnceWith(save);
  });

  it("keeps the displayed newer offer actionable when a shared switch rejects for the older one", async () => {
    const prompt = createUpdateOffer();
    const shown = vi.fn();
    watchPromptShown(prompt, shown);
    const older = staged();
    const newer = { ...staged(), version: "c" };
    let rejectShared!: (error: Error) => void;
    const shared = new Promise<void>((_, reject) => {
      rejectShared = reject;
    });
    newer.updateNow.mockReturnValueOnce(shared);
    prompt.offer(older);
    prompt.offer(newer);
    const save = vi.fn(async () => {});
    prompt.accept(save);
    const unsolicited = { ...staged(), version: "d" };
    prompt.offer(unsolicited);
    prompt.accept(save);
    expect(newer.updateNow).toHaveBeenCalledOnce();
    rejectShared(new ObsoleteUpdateOfferError(older.version));
    await shared.catch(() => {});
    expect(shown.mock.calls).toEqual([[false], [true]]);
    expect(save).not.toHaveBeenCalled();

    prompt.accept(save);
    expect(newer.updateNow).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledOnce();
    expect(unsolicited.updateNow).not.toHaveBeenCalled();
  });

  it.each(["save", "activation"] as const)(
    "hides the prompt and continues play on %s failure",
    async (source) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const prompt = createUpdateOffer();
      const shown = vi.fn();
      watchPromptShown(prompt, shown);
      const failure = new Error(`${source} failed`);
      const offer = staged(() =>
        source === "activation" ? Promise.reject(failure) : Promise.resolve(),
      );
      prompt.offer(offer);
      prompt.accept(() => (source === "save" ? Promise.reject(failure) : Promise.resolve()));
      await expect(offer.updateNow.mock.results[0]!.value).rejects.toBe(failure);
      expect(shown.mock.calls).toEqual([[false], [true], [false]]);
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        "Update now failed; play continues on this version.",
        failure,
      );
      prompt.offer(staged());
      expect(shown).toHaveBeenLastCalledWith(true);
      warn.mockRestore();
    },
  );

  it("disconnects a destroyed modal bridge", () => {
    const prompt = createUpdateOffer();
    const shown = vi.fn();
    watchPromptShown(prompt, shown)();
    prompt.offer(staged());
    expect(shown.mock.calls).toEqual([[false]]);
  });
});
