import { supabase, getCachedUserId } from "@/lib/supabase";
import type { MediaBucket } from "@/lib/backup/format";
import { createDriveClient, mediaKey } from "./migrate";

let cachedClient: {
  owner: string;
  client: ReturnType<typeof createDriveClient>;
} | null = null;
function ownerFor(path: string) {
  const owner = getCachedUserId();
  if (!owner || !path.startsWith(owner + "/"))
    throw new Error("Invalid media owner");
  return owner;
}
function clientFor(owner: string) {
  if (cachedClient?.owner !== owner)
    cachedClient = { owner, client: createDriveClient(owner) };
  return cachedClient.client;
}

let readProvider: {
  owner: string;
  until: number;
  pending: Promise<boolean>;
} | null = null;
export function invalidateMediaProvider() {
  readProvider = null;
}
async function isDrive(owner: string, fresh = false): Promise<boolean> {
  if (!supabase) throw new Error("Storage unavailable");
  if (
    !fresh &&
    readProvider?.owner === owner &&
    readProvider.until > Date.now()
  )
    return readProvider.pending;
  const pending = Promise.resolve(supabase.rpc("uses_google_drive_media")).then(
    ({ data, error }) => {
      if (getCachedUserId() !== owner) throw new Error("Account changed");
      if (error || typeof data !== "boolean")
        throw new Error("Could not determine media provider");
      return data;
    }
  );
  const current = { owner, until: Date.now() + 30_000, pending };
  readProvider = current;
  void pending.catch(() => {
    if (readProvider === current) readProvider = null;
  });
  return pending;
}

export async function readMedia(
  bucket: MediaBucket,
  path: string,
  signal?: AbortSignal
): Promise<Blob> {
  if (!supabase) throw new Error("Storage unavailable");
  const owner = ownerFor(path);
  const active = await isDrive(owner);
  if (getCachedUserId() !== owner) throw new Error("Account changed");
  if (active) {
    signal?.throwIfAborted();
    const client = clientFor(owner);
    const file = await client.lookup({ bucket, path }, signal);
    if (file) return client.download(file, signal);
    // Only a confirmed missing Drive key can use the retained legacy copy.
    // Never disguise permission, token or transport failures as a missing file.
  }
  signal?.throwIfAborted();
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (getCachedUserId() !== owner) throw new Error("Account changed");
  if (error || !data) throw new Error(error?.message ?? "Download failed");
  return data;
}

/** Public legacy links avoid downloading whole clips before playback for non-Drive users. */
export async function resolveMedia(
  bucket: MediaBucket,
  path: string,
  signal: AbortSignal
): Promise<string | Blob> {
  if (!supabase) throw new Error("Storage unavailable");
  const owner = ownerFor(path);
  const active = await isDrive(owner);
  if (getCachedUserId() !== owner) throw new Error("Account changed");
  signal.throwIfAborted();
  if (active) {
    const client = clientFor(owner);
    const file = await client.lookup({ bucket, path }, signal);
    if (file) return client.download(file, signal);
  }
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function putMedia(
  bucket: MediaBucket,
  path: string,
  blob: Blob
): Promise<"uploaded" | "exists"> {
  if (!supabase) throw new Error("Storage unavailable");
  const owner = ownerFor(path);
  if (await isDrive(owner, true)) {
    const client = clientFor(owner);
    const existing = await client.lookup({ bucket, path });
    if (existing) return "exists";
    const folder = await client.createFolder();
    if (!/^[\w-]+$/.test(folder)) throw new Error("Invalid Drive folder");
    const key = await mediaKey(bucket, path);
    const digest = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())
      ),
      (b) => b.toString(16).padStart(2, "0")
    ).join("");
    const file = await client.upload(folder, { bucket, path }, blob, key);
    await client.verify(file, blob, digest);
    return "uploaded";
  }
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, blob, { cacheControl: "3600", upsert: false });
  if (!error) return "uploaded";
  if (
    String(error.statusCode) === "409" ||
    /already exists|duplicate/i.test(error.message)
  )
    return "exists";
  throw new Error(error.message);
}

/** During the migration, retain original Supabase objects. Drive removes are
 * reversible via Drive Trash; a source-only path is intentionally retained. */
export async function removeMedia(bucket: MediaBucket, path: string) {
  if (!supabase) throw new Error("Storage unavailable");
  const owner = ownerFor(path);
  if (await isDrive(owner, true)) {
    const client = clientFor(owner);
    const file = await client.lookup({ bucket, path });
    if (file) await client.trash(file);
    return;
  }
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) throw new Error(error.message);
}
