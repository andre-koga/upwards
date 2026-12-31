import { canEncodeAudio } from "mediabunny";
import { REEL_SAMPLE_RATE } from "./reel-timing";
import { VideoCompressionError } from "./video-compression-error";

let setup: Promise<void> | undefined;

// A number of browsers support H.264 video but have no native AAC encoder.
// Load the local WebAssembly encoder only on those devices.
export async function ensureAac() {
  const config = { sampleRate: REEL_SAMPLE_RATE, numberOfChannels: 2 };
  if (await canEncodeAudio("aac", config)) return;
  try {
    setup ??= import("@mediabunny/aac-encoder").then(({ registerAacEncoder }) =>
      registerAacEncoder()
    );
    await setup;
    if (await canEncodeAudio("aac", config)) return;
  } catch {
    setup = undefined;
  }
  throw new VideoCompressionError("audio", "AAC encoding is unavailable");
}
