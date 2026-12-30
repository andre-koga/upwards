import { putMedia } from "@/lib/drive/storage";
import {
  supabase,
  isSupabaseConfigured,
  getCachedUserId,
} from "@/lib/supabase";
import {
  VideoCompressionError,
  type VideoCompressionCode,
} from "./video-compression-error";

export class JournalVideoUploadError extends Error {
  /** Set when the clip could not be made; the UI translates it. */
  readonly code?: VideoCompressionCode;
  constructor(message: string, code?: VideoCompressionCode) {
    super(message);
    this.name = "JournalVideoUploadError";
    this.code = code;
  }
}

const JOURNAL_VIDEO_BUCKET = "journal-videos";

export async function uploadJournalVideo(
  file: File,
  entryDate: string
): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new JournalVideoUploadError(
      "Cloud sync is not configured. Connect Supabase in Settings to upload videos."
    );
  }

  const userId = getCachedUserId();
  if (!userId) {
    throw new JournalVideoUploadError(
      "You need to be signed in to upload videos."
    );
  }

  let compressed: File;
  try {
    // Loaded on demand: the video library is large and most sessions never
    // attach a clip.
    const { compressVideo } = await import("./video-compression");
    compressed = await compressVideo(file);
  } catch (error) {
    if (error instanceof VideoCompressionError) {
      throw new JournalVideoUploadError(error.message, error.code);
    }
    throw new JournalVideoUploadError("Failed to process video.", "failed");
  }

  const safeName = compressed.name.replace(/[^\w.-]/g, "_").toLowerCase();
  const timestamp = Date.now();
  const path = `${userId}/${entryDate}/${timestamp}-${safeName}`;

  try {
    if ((await putMedia(JOURNAL_VIDEO_BUCKET, path, compressed)) !== "uploaded")
      throw new Error("Video already exists");
    return path;
  } catch (error) {
    throw new JournalVideoUploadError(
      error instanceof Error ? error.message : "Failed to upload video."
    );
  }
}

export function toJournalVideoPath(videoPathOrLegacyUrl: string): string {
  const raw = videoPathOrLegacyUrl.trim();
  if (!raw) return "";

  if (!raw.includes("://")) {
    return raw;
  }

  try {
    const parsed = new URL(raw);
    const expectedPrefix = `/storage/v1/object/public/${JOURNAL_VIDEO_BUCKET}/`;
    const pathname = parsed.pathname;
    if (!pathname.startsWith(expectedPrefix)) {
      return "";
    }

    const encodedPath = pathname.slice(expectedPrefix.length);
    return decodeURIComponent(encodedPath);
  } catch {
    return "";
  }
}
