import { AudioBufferSink, type InputAudioTrack } from "mediabunny";
import { REEL_SAMPLE_RATE, type ClipWindow } from "./reel-timing";
import { VideoCompressionError } from "./video-compression-error";

// Render just this cut, relative to the video's time origin. A delayed audio
// track, missing packets or a silent day must never shift the next day's sound.
export async function cutAudio(
  track: InputAudioTrack | null,
  cut: ClipWindow,
  signal?: AbortSignal
) {
  const settings = {
    numberOfChannels: 2,
    length: cut.frames,
    sampleRate: REEL_SAMPLE_RATE,
  };
  if (!track) return new AudioBuffer(settings);
  try {
    if (!(await track.canDecode())) throw new Error("Unsupported audio track");
    const mix = new OfflineAudioContext(settings);
    const sink = new AudioBufferSink(track);
    const end = cut.start + cut.seconds;
    for await (const { buffer, timestamp } of sink.buffers(cut.start, end)) {
      signal?.throwIfAborted();
      const at = Math.max(cut.start, timestamp);
      const length = Math.min(end, timestamp + buffer.duration) - at;
      if (length <= 0) continue;
      const source = mix.createBufferSource();
      source.buffer = buffer;
      source.connect(mix.destination);
      source.start(at - cut.start, at - timestamp, length);
    }
    signal?.throwIfAborted();
    return await mix.startRendering();
  } catch {
    signal?.throwIfAborted();
    throw new VideoCompressionError(
      "audio",
      "Cannot decode the original audio"
    );
  }
}
