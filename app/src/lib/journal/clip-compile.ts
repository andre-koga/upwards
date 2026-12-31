import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  VideoSampleSink,
} from "mediabunny";
import { CLIP_FRAME_RATE, CLIP_KEYFRAME_SECONDS } from "./clip-plan";
import { VideoCompressionError } from "./video-compression-error";

export interface CompileOptions {
  /** Seconds taken from each clip. Default 1, as in "1 Second Everyday". */
  segmentSeconds?: number;
  /** Where in each clip the segment starts, in seconds. Default 0. */
  startSeconds?: number;
  /** Output size. Every segment is fitted into it, so portrait and landscape can mix. */
  width?: number;
  height?: number;
  onSkip?: (index: number) => void;
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

export interface CompileResult {
  blob: Blob;
  clipsUsed: number;
  clipsSkipped: number;
  seconds: number;
  elapsedMs: number;
}

/**
 * Join a short segment from each clip into one video, entirely on this device.
 * The result is never uploaded, so a compilation costs no storage and can be
 * regenerated whenever the clips change.
 *
 * Silent. Load and dispose one clip at a time. Source failures are recoverable;
 * an encoder failure invalidates the whole MP4 and must stop the export.
 */
export async function compileClips(
  clips: readonly (Blob | (() => Promise<Blob>))[],
  options: CompileOptions = {}
): Promise<CompileResult> {
  if (clips.length === 0) {
    throw new VideoCompressionError("failed", "There are no clips to join.");
  }
  const segment = options.segmentSeconds ?? 1;
  const start = options.startSeconds ?? 0;
  const width = options.width ?? 1080;
  const height = options.height ?? 1920;
  const frameDuration = 1 / CLIP_FRAME_RATE;
  const startedAt = performance.now();

  if (
    typeof VideoDecoder === "undefined" ||
    !(await canEncodeVideo("avc", { width, height }))
  )
    throw new VideoCompressionError("no_h264", "H.264 unavailable");
  const canvas =
    typeof OffscreenCanvas === "undefined"
      ? Object.assign(document.createElement("canvas"), { width, height })
      : new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx)
    throw new VideoCompressionError("failed", "Drawing is not available.");

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });
  const source = new CanvasSource(canvas, {
    codec: "avc",
    quality: QUALITY_HIGH,
    keyFrameInterval: CLIP_KEYFRAME_SECONDS,
  });
  output.addVideoTrack(source, { frameRate: CLIP_FRAME_RATE });
  await output.start();

  let cursor = 0;
  let used = 0;
  let skipped = 0;

  try {
    for (let i = 0; i < clips.length; i += 1) {
      const clip = clips[i];
      let input: Input | undefined;
      let wrote = false,
        encoding = false;
      try {
        options.signal?.throwIfAborted();
        const blob = typeof clip === "function" ? await clip() : clip;
        options.signal?.throwIfAborted();
        input = new Input({
          source: new BlobSource(blob),
          formats: ALL_FORMATS,
        });
        const track = await input.getPrimaryVideoTrack();
        if (!track || !(await track.canDecode())) continue;
        const sink = new VideoSampleSink(track);
        const first = (await track.getFirstTimestamp()) + start;
        let base: number | undefined;
        let end = 0;
        for await (const sample of sink.samples(first, first + segment)) {
          let offset: number, duration: number;
          try {
            options.signal?.throwIfAborted();
            base ??= sample.timestamp;
            offset = sample.timestamp - base;
            if (offset >= segment) break;
            duration = Math.min(
              sample.duration > 0 ? sample.duration : frameDuration,
              segment - offset
            );
            ctx.fillStyle = "black";
            ctx.fillRect(0, 0, width, height);
            sample.drawWithFit(ctx, { fit: "contain" });
          } finally {
            sample.close();
          }
          encoding = true;
          await source.add(cursor + offset, duration);
          encoding = false;
          wrote = true;
          end = offset + duration;
        }
        // Hold the last frame for short clips, including the final day.
        if (wrote && segment - end > 0.001) {
          encoding = true;
          await source.add(cursor + end, segment - end);
          encoding = false;
        }
      } catch (error) {
        if (options.signal?.aborted || encoding || wrote) throw error;
      } finally {
        input?.dispose();
        if (wrote) {
          cursor += segment;
          used++;
        } else if (!options.signal?.aborted) {
          skipped++;
          options.onSkip?.(i);
        }
        options.onProgress?.(i + 1, clips.length);
      }
    }
    options.signal?.throwIfAborted();
    if (used === 0) {
      throw new VideoCompressionError(
        "failed",
        "None of the clips could be read."
      );
    }
    source.close();
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => undefined);
    if (error instanceof VideoCompressionError) throw error;
    throw new VideoCompressionError("failed", "Failed to join the clips.");
  }

  if (!target.buffer)
    throw new VideoCompressionError("failed", "Joining failed.");
  return {
    blob: new Blob([target.buffer], { type: "video/mp4" }),
    clipsUsed: used,
    clipsSkipped: skipped,
    seconds: cursor,
    elapsedMs: performance.now() - startedAt,
  };
}
