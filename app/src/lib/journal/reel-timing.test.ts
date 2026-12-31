import { describe, expect, it } from "vitest";
import { clipWindow, resolveCut, REEL_SAMPLE_RATE } from "./reel-timing";

describe("individual reel cuts", () => {
  it("updates unedited lengths without changing overrides or start points", () => {
    expect(resolveCut("1.5")).toEqual({ startSeconds: 0, segmentSeconds: 1.5 });
    expect(resolveCut("1.5", { start: "2.1" })).toEqual({
      startSeconds: 2.1,
      segmentSeconds: 1.5,
    });
    expect(resolveCut("1.5", { start: "0", duration: "2.4" })).toEqual({
      startSeconds: 0,
      segmentSeconds: 2.4,
    });
  });
  it("accepts 1 through 10 seconds for defaults and overrides", () => {
    for (const n of [1, 1.1, 5.5, 10]) {
      expect(resolveCut(String(n))?.segmentSeconds).toBe(n);
      expect(resolveCut("1", { duration: String(n) })?.segmentSeconds).toBe(n);
      expect(
        clipWindow({ startSeconds: 0.1, segmentSeconds: n }, 0, 12)?.seconds
      ).toBe(n);
    }
    for (const n of [0.1, 0.99, 10.1]) {
      expect(resolveCut(String(n))).toBeNull();
      expect(resolveCut("1", { duration: String(n) })).toBeNull();
      expect(
        clipWindow({ startSeconds: 0, segmentSeconds: n }, 0, 12)
      ).toBeNull();
    }
  });
  it("rejects blank and invalid fields", () => {
    for (const duration of ["", "NaN", "0", "-1", "12", "Infinity"])
      expect(resolveCut("1", { duration })).toBeNull();
    for (const start of ["", "-1", "NaN"])
      expect(resolveCut("1", { start })).toBeNull();
  });
  it("uses source timestamps and clamps to the real end instead of freezing", () => {
    const cut = clipWindow({ startSeconds: 1, segmentSeconds: 3 }, 0.5, 2.5);
    expect(cut).toEqual({ start: 1.5, frames: 48000, seconds: 1 });
  });
  it("preserves short originals but prevents trimming longer videos below one second", () => {
    expect(
      clipWindow({ startSeconds: 0, segmentSeconds: 1 }, 0, 0.7)?.seconds
    ).toBe(0.7);
    expect(
      clipWindow({ startSeconds: 0.2, segmentSeconds: 1 }, 0, 1.1)
    ).toBeNull();
  });
  it("skips a selection beyond the end, without a phantom second", () => {
    expect(
      clipWindow({ startSeconds: 1.1, segmentSeconds: 1 }, 0, 1.1)
    ).toBeNull();
  });
  it("keeps fractional cuts on one sample clock throughout a year", () => {
    const frames = Array.from(
      { length: 365 },
      (_, i) =>
        clipWindow(
          { startSeconds: 0.1, segmentSeconds: i % 2 ? 1.3 : 1.7 },
          0,
          2
        )!.frames
    ).reduce((a, b) => a + b);
    expect(frames / REEL_SAMPLE_RATE).toBe(547.7);
  });
});
