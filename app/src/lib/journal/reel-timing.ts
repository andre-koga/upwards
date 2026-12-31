import { CLIP_MAX_SECONDS } from "./clip-plan";

export interface ClipTiming {
  startSeconds: number;
  segmentSeconds: number;
}

// Keep audio and picture on the same integer clock, even after hundreds of cuts.
export const REEL_SAMPLE_RATE = 48_000;
export function clipWindow(timing: ClipTiming, first: number, end: number) {
  const { startSeconds, segmentSeconds } = timing;
  if (
    !Number.isFinite(first) ||
    !Number.isFinite(end) ||
    !Number.isFinite(startSeconds) ||
    startSeconds < 0 ||
    !Number.isFinite(segmentSeconds) ||
    segmentSeconds <= 0 ||
    segmentSeconds > CLIP_MAX_SECONDS
  )
    return null;
  const start = first + startSeconds;
  const frames = Math.round(
    Math.min(segmentSeconds, end - start) * REEL_SAMPLE_RATE
  );
  if (frames < 1) return null;
  return { start, frames, seconds: frames / REEL_SAMPLE_RATE };
}
export type ClipWindow = NonNullable<ReturnType<typeof clipWindow>>;

// Empty overrides follow the default when it changes. A zero start is valid.
export interface CutFields {
  start?: string;
  duration?: string;
}
export function resolveCut(
  defaultDuration: string,
  fields: CutFields = {}
): ClipTiming | null {
  const duration = Number(fields.duration ?? defaultDuration);
  const start = Number(fields.start ?? 0);
  if (
    !Number.isFinite(start) ||
    start < 0 ||
    fields.start === "" ||
    !Number.isFinite(duration) ||
    duration < 0.1 ||
    duration > CLIP_MAX_SECONDS
  )
    return null;
  return { startSeconds: start, segmentSeconds: duration };
}
