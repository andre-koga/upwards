import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  invalidateMediaProvider,
  putMedia,
  readMedia,
  removeMedia,
  resolveMedia,
} from "./storage";

const m = vi.hoisted(() => ({
  owner: vi.fn(),
  rpc: vi.fn(),
  lookup: vi.fn(),
  upload: vi.fn(),
  verify: vi.fn(),
  download: vi.fn(),
  createFolder: vi.fn(),
  trash: vi.fn(),
  legacyDownload: vi.fn(),
  legacyUpload: vi.fn(),
  legacyRemove: vi.fn(),
  getPublicUrl: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  getCachedUserId: m.owner,
  supabase: {
    rpc: m.rpc,
    storage: {
      from: () => ({
        download: m.legacyDownload,
        upload: m.legacyUpload,
        remove: m.legacyRemove,
        getPublicUrl: m.getPublicUrl,
      }),
    },
  },
}));
vi.mock("./migrate", () => ({
  mediaKey: async () => "stable-key",
  createDriveClient: () => ({
    lookup: m.lookup,
    upload: m.upload,
    verify: m.verify,
    download: m.download,
    createFolder: m.createFolder,
    trash: m.trash,
  }),
}));
const owner = "12345678-1234-1234-1234-123456789abc";
const path = owner + "/2026-12-30/a.jpg";
const bucket = "journal-photos";
const file = { id: "drive-file" };
const blob = new Blob(["hello"], { type: "image/jpeg" });

beforeEach(() => {
  vi.resetAllMocks();
  invalidateMediaProvider();
  m.owner.mockReturnValue(owner);
  m.rpc.mockResolvedValue({ data: true });
  m.lookup.mockResolvedValue(file);
  m.download.mockResolvedValue(blob);
  m.legacyDownload.mockResolvedValue({ data: blob });
  m.legacyUpload.mockResolvedValue({ error: null });
  m.legacyRemove.mockResolvedValue({ error: null });
  m.getPublicUrl.mockReturnValue({ data: { publicUrl: "https://old.test/a" } });
  m.createFolder.mockResolvedValue("folder");
  m.upload.mockResolvedValue(file);
});

describe("live media provider", () => {
  it("reads existing copied paths from Drive for display and backups", async () => {
    expect(await resolveMedia(bucket, path, new AbortController().signal)).toBe(
      blob
    );
    expect(await readMedia(bucket, path)).toBe(blob);
    expect(m.lookup).toHaveBeenCalledWith({ bucket, path }, undefined);
    expect(m.legacyDownload).not.toHaveBeenCalled();
    expect(m.getPublicUrl).not.toHaveBeenCalled();
    expect(m.rpc).toHaveBeenCalledTimes(1);
  });

  it("uses legacy storage when activation has not happened", async () => {
    m.rpc.mockResolvedValue({ data: false });
    expect(await resolveMedia(bucket, path, new AbortController().signal)).toBe(
      "https://old.test/a"
    );
    expect(await putMedia(bucket, path, blob)).toBe("uploaded");
    await removeMedia(bucket, path);
    expect(m.legacyUpload).toHaveBeenCalled();
    expect(m.legacyRemove).toHaveBeenCalled();
    expect(m.lookup).not.toHaveBeenCalled();
  });

  it("falls back only for a missing Drive path, not an authorization error", async () => {
    m.lookup.mockResolvedValueOnce(null);
    expect(await readMedia(bucket, path)).toBe(blob);
    expect(m.legacyDownload).toHaveBeenCalledTimes(1);
    m.lookup.mockRejectedValueOnce(new Error("Google Drive HTTP 403"));
    await expect(readMedia(bucket, path)).rejects.toThrow("403");
    expect(m.legacyDownload).toHaveBeenCalledTimes(1);
  });

  it("verifies a new upload and leaves the original bucket untouched", async () => {
    m.lookup.mockResolvedValue(null);
    expect(await putMedia(bucket, path, blob)).toBe("uploaded");
    expect(m.upload).toHaveBeenCalledWith(
      "folder",
      { bucket, path },
      blob,
      "stable-key"
    );
    expect(m.verify).toHaveBeenCalledWith(
      file,
      blob,
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    );
    expect(m.legacyUpload).not.toHaveBeenCalled();
  });

  it("never overwrites a Drive key during a backup restore", async () => {
    expect(await putMedia(bucket, path, blob)).toBe("exists");
    expect(m.upload).not.toHaveBeenCalled();
  });

  it("trashes a Drive copy while retaining the source original", async () => {
    await removeMedia(bucket, path);
    expect(m.trash).toHaveBeenCalledWith(file);
    expect(m.legacyRemove).not.toHaveBeenCalled();
  });

  it("fails closed for writes when provider lookup fails", async () => {
    m.rpc.mockResolvedValue({ error: { message: "offline" } });
    await expect(putMedia(bucket, path, blob)).rejects.toThrow("provider");
    expect(m.upload).not.toHaveBeenCalled();
    expect(m.legacyUpload).not.toHaveBeenCalled();
  });

  it("checks the current provider on every write despite a cached inactive read", async () => {
    m.rpc.mockResolvedValueOnce({ data: false });
    await resolveMedia(bucket, path, new AbortController().signal);
    m.lookup.mockResolvedValue(null);
    expect(await putMedia(bucket, path, blob)).toBe("uploaded");
    expect(m.upload).toHaveBeenCalled();
    expect(m.legacyUpload).not.toHaveBeenCalled();
  });

  it("rejects another account's path and aborts canceled previews", async () => {
    await expect(readMedia(bucket, "another/a.jpg")).rejects.toThrow("owner");
    const controller = new AbortController();
    controller.abort();
    await expect(
      resolveMedia(bucket, path, controller.signal)
    ).rejects.toThrow();
    expect(m.lookup).not.toHaveBeenCalled();
  });
});
