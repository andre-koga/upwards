import {
  ALL_FORMATS,
  AudioBufferSource,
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
import { ensureAac } from "./clip-audio";
import { cutAudio } from "./reel-audio";
import { clipWindow, REEL_SAMPLE_RATE, type ClipTiming } from "./reel-timing";
import { CLIP_FRAME_RATE, CLIP_KEYFRAME_SECONDS } from "./clip-plan";
import { VideoCompressionError } from "./video-compression-error";

export interface CompileOptions {
  includeAudio?: boolean;
  /** Seconds taken from each clip. Default 1, as in "1 Second Everyday". */
  segmentSeconds?: number;
  /** Where in each clip the segment starts, in seconds. Default 0. */
  startSeconds?: number;
  /** Overrides in the same order as the input clips. */
  cuts?: readonly ClipTiming[];
  onSilent?: (index: number) => void;
  onShortened?: (index: number) => void;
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
 * Load and dispose one clip at a time. Source failures are recoverable;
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
  const includeAudio = options.includeAudio !== false;
  if (includeAudio) await ensureAac();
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
  const audio = includeAudio
    ? new AudioBufferSource({ codec: "aac", quality: QUALITY_HIGH })
    : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();

  let timelineFrames = 0;
  let used = 0;
  let skipped = 0;

  try {
    for (let i = 0; i < clips.length; i += 1) {
      const clip = clips[i];
      let input: Input | undefined;
      const cursor = timelineFrames / REEL_SAMPLE_RATE;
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
        const timing = options.cuts?.[i] ?? {
          startSeconds: start,
          segmentSeconds: segment,
        };
        const cut = clipWindow(
          timing,
          await track.getFirstTimestamp(),
          await track.computeDuration()
        );
        if (!cut) continue;
        const audioTrack = audio ? await input.getPrimaryAudioTrack() : null;
        const sound = audio
          ? await cutAudio(audioTrack, cut, options.signal)
          : null;
        options.signal?.throwIfAborted();
        const first = cut.start;
        let end = 0;
        for await (const sample of sink.samples(first, first + cut.seconds)) {
          let offset: number, duration: number;
          try {
            options.signal?.throwIfAborted();
            const sampleEnd =
              sample.timestamp +
              (sample.duration > 0 ? sample.duration : frameDuration);
            offset = wrote ? Math.max(0, sample.timestamp - first) : 0;
            duration = Math.min(cut.seconds, sampleEnd - first) - offset;
            if (duration <= 0) continue;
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
        // Fill only sub-frame gaps in the source timestamps.
        if (wrote && cut.seconds - end > 0.001) {
          encoding = true;
          await source.add(cursor + end, cut.seconds - end);
          encoding = false;
        }
        if (wrote) {
          options.signal?.throwIfAborted();
          if (audio && sound) await audio.add(sound);
          timelineFrames += cut.frames;
          if (audio && !audioTrack) options.onSilent?.(i);
          if (cut.seconds + 0.001 < timing.segmentSeconds)
            options.onShortened?.(i);
        }
      } catch (error) {
        if (
          options.signal?.aborted ||
          encoding ||
          wrote ||
          error instanceof VideoCompressionError
        )
          throw error;
      } finally {
        input?.dispose();
        if (wrote) {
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
    audio?.close();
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
    seconds: timelineFrames / REEL_SAMPLE_RATE,
    elapsedMs: performance.now() - startedAt,
  };
}
