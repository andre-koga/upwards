import { useCallback, useSyncExternalStore } from "react";
import { getCachedUserId, subscribeCachedUserId } from "@/lib/supabase";
import type { MediaBucket } from "@/lib/backup/format";
import { PHOTO_BUCKET, VIDEO_BUCKET } from "@/lib/backup/format";
import { toJournalVideoPath } from "@/lib/journal/video-storage";
import { resolveMedia } from "@/lib/drive/storage";
import {
  MediaResourcePool,
  type MediaResourceState,
} from "./media-resource-pool";

const pool = new MediaResourcePool();
const inactive: MediaResourceState = { status: "error" };

function useMediaResource(
  bucket: MediaBucket,
  path: string,
  enabled = true,
  priority = false
) {
  const owner = useSyncExternalStore(
    subscribeCachedUserId,
    getCachedUserId,
    () => null
  );
  const key =
    owner && path && enabled ? JSON.stringify([owner, bucket, path]) : "";
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!key) return () => {};
      return pool.subscribe(
        key,
        (signal) => {
          if (getCachedUserId() !== owner) throw new Error("Account changed");
          return resolveMedia(bucket, path, signal);
        },
        priority,
        listener
      );
    },
    [key, bucket, path, owner, priority]
  );
  const snapshot = useCallback(
    () => (key ? pool.snapshot(key) : inactive),
    [key]
  );
  const state = useSyncExternalStore(subscribe, snapshot, () => inactive);
  const retry = useCallback(() => {
    if (key) pool.retry(key);
  }, [key]);
  return { state, retry, url: state.status === "ready" ? state.url : null };
}

export function usePhotoResource(path: string | undefined, enabled = true) {
  return useMediaResource(PHOTO_BUCKET, path ?? "", enabled, true);
}
export function usePhotoUrl(path: string | undefined, enabled = true) {
  return useMediaResource(PHOTO_BUCKET, path ?? "", enabled).url;
}
export function useVideoResource(
  path: string | undefined | null,
  enabled = true
) {
  return useMediaResource(
    VIDEO_BUCKET,
    toJournalVideoPath(path ?? ""),
    enabled,
    true
  );
}
export function useVideoUrl(path: string | undefined | null, enabled = true) {
  return useMediaResource(VIDEO_BUCKET, toJournalVideoPath(path ?? ""), enabled)
    .url;
}
