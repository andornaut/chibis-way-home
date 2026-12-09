import type { ProgressSnapshot } from "@andornaut/game-kit/runtime/progressState";
import type { LaunchProgress } from "@andornaut/game-kit/runtime/web/pwa/buildContract";
import { expect, it, vi } from "vitest";

const at = (phase: LaunchProgress["phase"], value: number): LaunchProgress => ({
  phase,
  receivedBytes: 0,
  totalBytes: 0,
  value,
});

// A fresh page's launch loading, with the snapshots its loading bar was shown.
async function bar() {
  vi.resetModules();
  const { loadingProgress } = await import("./progress.ts");
  const { launchLoading } = await import("./launch.ts");
  const shown: ProgressSnapshot[] = [];
  loadingProgress.subscribe((snapshot) => shown.push(snapshot));
  return { loading: launchLoading, shown };
}

it("shows a first install and the boot's file load as the launch's one rising value", async () => {
  const { loading, shown } = await bar();
  const bootProgress = vi.fn((done: number, total: number) =>
    loading.report(at(done >= total ? "ready" : "booting", 0.6 + 0.4 * (done / total))),
  );
  loading.bind(bootProgress);
  loading.report(at("installing", 0.3));
  loading.report(at("installing", 0.6));
  expect(shown.at(-1)).toEqual({ active: true, value: 0.6 });
  const files = loading.boot.begin();
  expect(shown.at(-1)).toEqual({ active: true, value: 0.6 });
  files.progress(undefined);
  files.progress(0.5);
  expect(bootProgress).toHaveBeenLastCalledWith(0.5, 1);
  expect(shown.at(-1)).toEqual({ active: true, value: 0.8 });
  // "ready" fills the bar and ends the shown load; the launch's later reports are ignored.
  files.progress(1);
  expect(shown).toContainEqual({ active: true, value: 1 });
  expect(shown.at(-1)).toEqual({ active: false, value: undefined });
  files.finish();
  loading.report(at("booting", 0.5));
  expect(shown.at(-1)).toEqual({ active: false, value: undefined });
  expect(bootProgress).toHaveBeenCalledTimes(2);
  // A later waited load, such as a required file's retry, shows its own share.
  const retry = loading.boot.begin();
  retry.progress(0.25);
  expect(shown.at(-1)).toEqual({ active: true, value: 0.25 });
  expect(bootProgress).toHaveBeenCalledTimes(2);
  retry.finish();
});

it("shows the file load's own share without a launch", async () => {
  const { loading, shown } = await bar();
  const files = loading.boot.begin();
  files.progress(0.4);
  expect(shown.at(-1)).toEqual({ active: true, value: 0.4 });
  files.finish();
});

it("ends a failed install's bar without a full hold and resumes it at the same value on Retry", async () => {
  const { loading, shown } = await bar();
  loading.bind(vi.fn());
  loading.report(at("installing", 0.4));
  const report = vi.fn();
  const retry = vi.fn();
  loading.onFailure(report)({ reason: "verification", retry });
  expect(shown.at(-1)).toEqual({ active: false, value: undefined });
  expect(shown.some(({ value }) => value === 1)).toBe(false);
  const failure = report.mock.calls[0]![0] as { reason: string; retry: () => void };
  expect(failure.reason).toBe("verification");
  expect(retry).not.toHaveBeenCalled();
  failure.retry();
  expect(retry).toHaveBeenCalledOnce();
  expect(shown.at(-1)).toEqual({ active: true, value: 0.4 });
  loading.report(at("installing", 0.7));
  expect(shown.at(-1)).toEqual({ active: true, value: 0.7 });
});
