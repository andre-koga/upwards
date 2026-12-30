import { useEffect, useState, useSyncExternalStore } from "react";
import { getCachedUserId, subscribeCachedUserId } from "@/lib/supabase";
import type { MediaBucket } from "@/lib/backup/format";
import { PHOTO_BUCKET, VIDEO_BUCKET } from "@/lib/backup/format";
import { toJournalVideoPath } from "@/lib/journal/video-storage";
import { resolveMedia } from "@/lib/drive/storage";

// Limit simultaneous private downloads, especially while scrolling on WebKit.
let running = 0;
const waiting: (() => void)[] = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= 4) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

function useMediaUrl(bucket: MediaBucket, path: string, enabled = true) {
  const owner = useSyncExternalStore(
    subscribeCachedUserId,
    getCachedUserId,
    () => null
  );
  const key = owner && path && enabled ? owner + "/" + bucket + "/" + path : "";
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(
    null
  );
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    void limited(async () => {
      controller.signal.throwIfAborted();
      return resolveMedia(bucket, path, controller.signal);
    })
      .then((result) => {
        if (controller.signal.aborted || getCachedUserId() !== owner) return;
        const url =
          typeof result === "string"
            ? result
            : (objectUrl = URL.createObjectURL(result));
        setLoaded({ key, url });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded(null);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setLoaded((current) => (current?.key === key ? null : current));
    };
  }, [bucket, key, owner, path]);
  return loaded?.key === key ? loaded.url : null;
}

export function usePhotoUrl(path: string | undefined, enabled = true) {
  return useMediaUrl(PHOTO_BUCKET, path ?? "", enabled);
}
export function useVideoUrl(path: string | undefined | null, enabled = true) {
  return useMediaUrl(VIDEO_BUCKET, toJournalVideoPath(path ?? ""), enabled);
}
