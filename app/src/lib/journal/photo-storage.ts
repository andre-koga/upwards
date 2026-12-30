import { putMedia, removeMedia } from "@/lib/drive/storage";
import {
  supabase,
  isSupabaseConfigured,
  getCachedUserId,
} from "@/lib/supabase";
import { compressPhoto, PhotoCompressionError } from "./photo-compression";

export class JournalPhotoUploadError extends Error {}

const JOURNAL_PHOTO_BUCKET = "journal-photos";

export async function uploadJournalPhoto(
  file: File,
  entryDate: string
): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new JournalPhotoUploadError(
      "Cloud sync is not configured. Connect Supabase in Settings to upload photos."
    );
  }

  const userId = getCachedUserId();
  if (!userId) {
    throw new JournalPhotoUploadError(
      "You need to be signed in to upload photos."
    );
  }

  let compressed: File;
  try {
    compressed = await compressPhoto(file);
  } catch (error) {
    if (error instanceof PhotoCompressionError) {
      throw new JournalPhotoUploadError(error.message);
    }
    throw new JournalPhotoUploadError("Failed to process photo.");
  }

  const safeName = compressed.name.replace(/[^\w.-]/g, "_").toLowerCase();
  const timestamp = Date.now();
  const path = `${userId}/${entryDate}/${timestamp}-${safeName}`;

  try {
    if ((await putMedia(JOURNAL_PHOTO_BUCKET, path, compressed)) !== "uploaded")
      throw new Error("Photo already exists");
    return path;
  } catch (error) {
    throw new JournalPhotoUploadError(
      error instanceof Error ? error.message : "Failed to upload photo."
    );
  }
}

export async function deleteJournalPhoto(photoPath: string): Promise<void> {
  const path = photoPath.trim();
  if (!path || !isSupabaseConfigured || !supabase) {
    return;
  }

  const userId = getCachedUserId();
  if (!userId || !path.startsWith(`${userId}/`)) {
    return;
  }

  try {
    await removeMedia(JOURNAL_PHOTO_BUCKET, path);
  } catch (error) {
    throw new JournalPhotoUploadError(
      error instanceof Error ? error.message : "Failed to delete photo."
    );
  }
}
