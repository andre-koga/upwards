// Private Drive client and copy/verification workflow. Stable keys are SHA-256(bucket/path).
import { supabase, getCachedUserId } from "@/lib/supabase";
import {
  PHOTO_BUCKET,
  VIDEO_BUCKET,
  type MediaBucket,
} from "@/lib/backup/format";

interface DriveFile {
  id: string;
  name?: string;
  size?: string;
  sha256Checksum?: string;
}
interface ObjectRef {
  bucket: MediaBucket;
  path: string;
}
export interface CopyProgress {
  total: number;
  verified: number;
}

const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FILE_FIELDS = "id,name,size,sha256Checksum";
const FOLDER_TYPE = "application/vnd.google-apps.folder";
const sha256 = async (value: ArrayBuffer) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", value)),
    (b) => b.toString(16).padStart(2, "0")
  ).join("");
export async function mediaKey(bucket: MediaBucket, path: string) {
  return sha256(new TextEncoder().encode(bucket + "/" + path).buffer);
}

async function invoke<T>(action: string): Promise<T> {
  if (!supabase) throw new Error("Supabase unavailable");
  const { data, error } = await supabase.functions.invoke(
    "google-drive-oauth",
    { body: { action } }
  );
  if (error || !data) throw new Error("Google Drive connection failed");
  return data as T;
}
export const driveStatus = () =>
  invoke<{ connected: boolean; enabled: boolean }>("status");
export const enableDriveMedia = () =>
  invoke<{ enabled: boolean }>("enable-media");
export const startDrive = () => invoke<{ url: string }>("start");

function assertOwner(owner: string) {
  if (getCachedUserId() !== owner) throw new Error("Account changed");
}

export function createDriveClient(owner: string) {
  let token: string | null = null;
  let expires = 0;
  let refreshing: Promise<void> | null = null;
  async function request(url: string, init?: RequestInit) {
    assertOwner(owner);
    if (!token || Date.now() >= expires) {
      refreshing ??= invoke<{ accessToken: string; expiresIn: number }>("token")
        .then((result) => {
          assertOwner(owner);
          token = result.accessToken;
          expires = Date.now() + Math.max(0, result.expiresIn - 120) * 1000;
        })
        .finally(() => {
          refreshing = null;
        });
      await refreshing;
    }
    assertOwner(owner);
    const headers = new Headers(init?.headers);
    headers.set("Authorization", "Bearer " + token);
    const response = await fetch(url, {
      ...init,
      headers,
      redirect: "error",
      cache: "no-store",
    });
    assertOwner(owner);
    if (!response.ok) throw new Error("Google Drive HTTP " + response.status);
    return response;
  }
  async function find(
    query: string,
    signal?: AbortSignal
  ): Promise<DriveFile[]> {
    const result: DriveFile[] = [];
    let page = "";
    do {
      const params = new URLSearchParams({
        q: query + " and trashed = false",
        fields: "nextPageToken,files(" + FILE_FIELDS + ")",
        pageSize: "100",
      });
      if (page) params.set("pageToken", page);
      const data = await (
        await request(DRIVE + "/files?" + params, { signal })
      ).json();
      result.push(...(data.files ?? []));
      page = data.nextPageToken ?? "";
    } while (page);
    return result;
  }
  async function createFolder() {
    const query =
      "mimeType = '" +
      FOLDER_TYPE +
      "' and appProperties has { key='upwardsOwner' and value='" +
      owner +
      "' }";
    const existing = await find(query);
    if (existing.length > 1) throw new Error("More than one Upwards folder");
    if (existing.length === 1) return existing[0].id;
    const response = await request(DRIVE + "/files?fields=id", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Upwards",
        mimeType: FOLDER_TYPE,
        appProperties: { upwardsOwner: owner },
      }),
    });
    const data = await response.json();
    if (typeof data.id !== "string") throw new Error("Missing Drive folder ID");
    return data.id as string;
  }
  async function upload(
    folder: string,
    ref: ObjectRef,
    blob: Blob,
    key: string
  ) {
    const metadata = {
      name: ref.path.split("/").at(-1),
      parents: [folder],
      description: ref.bucket + "/" + ref.path,
      appProperties: { upwardsKey: key },
    };
    const type = blob.type || "application/octet-stream";
    // Resumable session works for both small photos and larger video clips.
    // A session sends only metadata first, then the actual binary in one PUT.
    const session = await request(
      UPLOAD + "?uploadType=resumable&fields=" + FILE_FIELDS,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": type,
          "X-Upload-Content-Length": String(blob.size),
        },
        body: JSON.stringify(metadata),
      }
    );
    const location = session.headers.get("Location");
    if (!location) throw new Error("Drive did not expose an upload session");
    const target = new URL(location);
    // Never send the OAuth token to arbitrary locations.
    if (
      target.protocol !== "https:" ||
      target.hostname !== "www.googleapis.com" ||
      !target.pathname.startsWith("/upload/drive/")
    )
      throw new Error("Unexpected upload session URL");
    const result = await request(target.href, {
      method: "PUT",
      headers: { "Content-Type": type },
      body: blob,
    });
    return (await result.json()) as DriveFile;
  }
  async function verify(file: DriveFile, source: Blob, digest: string) {
    if (file.size !== undefined && Number(file.size) !== source.size)
      throw new Error("Drive file size mismatch");
    if (file.sha256Checksum) {
      if (file.sha256Checksum.toLowerCase() !== digest)
        throw new Error("Drive checksum mismatch");
    } else {
      const result = await request(
        DRIVE + "/files/" + encodeURIComponent(file.id) + "?alt=media"
      );
      if ((await sha256(await result.arrayBuffer())) !== digest)
        throw new Error("Drive checksum mismatch");
    }
  }
  async function lookup(ref: ObjectRef, signal?: AbortSignal) {
    assertOwner(owner);
    if (!ref.path.startsWith(owner + "/"))
      throw new Error("Invalid media owner");
    const key = await mediaKey(ref.bucket, ref.path);
    const files = await find(
      "appProperties has { key='upwardsKey' and value='" + key + "' }",
      signal
    );
    if (files.length > 1) throw new Error("Duplicate Drive media key");
    return files[0] ?? null;
  }
  async function download(file: DriveFile, signal?: AbortSignal) {
    const response = await request(
      DRIVE + "/files/" + encodeURIComponent(file.id) + "?alt=media",
      { signal }
    );
    const blob = await response.blob();
    assertOwner(owner);
    return blob;
  }
  async function trash(file: DriveFile) {
    await request(DRIVE + "/files/" + encodeURIComponent(file.id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    });
  }
  return { createFolder, find, upload, verify, lookup, download, trash };
}

async function listObjects(
  bucket: MediaBucket,
  owner: string
): Promise<ObjectRef[]> {
  if (!supabase) throw new Error("Supabase unavailable");
  const result: ObjectRef[] = [];
  const queue = [owner];
  for (const prefix of queue) {
    for (let offset = 0; ; offset += 100) {
      assertOwner(owner);
      const { data, error } = await supabase.storage.from(bucket).list(prefix, {
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error || !data) throw new Error("Unable to list source media");
      for (const item of data) {
        const path = prefix + "/" + item.name;
        if (item.id === null) queue.push(path);
        else result.push({ bucket, path });
      }
      if (data.length < 100) break;
    }
  }
  return result;
}

/** No source mutation. Re-running verifies existing files, never overwrites
 * mismatches, and resumes by skipping files whose content matches. */
export async function copyMediaToDrive(
  onProgress: (state: CopyProgress) => void
) {
  const owner = getCachedUserId();
  if (!supabase || !owner || !/^[a-f0-9-]{36}$/i.test(owner))
    throw new Error("Sign in required");
  const client = createDriveClient(owner);
  const refs = [
    ...(await listObjects(PHOTO_BUCKET, owner)),
    ...(await listObjects(VIDEO_BUCKET, owner)),
  ];
  if (!refs.length) throw new Error("No media found");
  onProgress({ total: refs.length, verified: 0 });
  const folder = await client.createFolder();
  if (!/^[\w-]+$/.test(folder)) throw new Error("Invalid Drive folder");
  let verified = 0;
  for (const ref of refs) {
    assertOwner(owner);
    const { data: blob, error } = await supabase.storage
      .from(ref.bucket)
      .download(ref.path);
    if (error || !blob) throw new Error("Source download failed");
    const key = await mediaKey(ref.bucket, ref.path);
    const digest = await sha256(await blob.arrayBuffer());
    const files = await client.find(
      "'" +
        folder +
        "' in parents and appProperties has { key='upwardsKey' and value='" +
        key +
        "' }"
    );
    if (files.length > 1) throw new Error("Duplicate Drive media key");
    const file = files[0] ?? (await client.upload(folder, ref, blob, key));
    await client.verify(file, blob, digest);
    onProgress({ total: refs.length, verified: ++verified });
  }
  return { total: refs.length, verified };
}
