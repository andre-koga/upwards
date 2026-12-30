import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyMediaToDrive, mediaKey } from "./migrate";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  list: vi.fn(),
  download: vi.fn(),
  user: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  getCachedUserId: mocks.user,
  supabase: {
    functions: { invoke: mocks.invoke },
    storage: {
      from: (bucket: string) => ({
        list: (...args: unknown[]) => mocks.list(bucket, ...args),
        download: (...args: unknown[]) => mocks.download(bucket, ...args),
      }),
    },
  },
}));
const OWNER = "12345678-1234-1234-1234-123456789abc";
const path = OWNER + "/2026-12-29/a.jpg";
const blob = new Blob(["test"], { type: "image/jpeg" });
const digest =
  "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
const good = { id: "file1", size: "4", sha256Checksum: digest };
const json = (data: unknown) =>
  new Response(JSON.stringify(data), { status: 200 });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  mocks.user.mockReturnValue(OWNER);
  mocks.invoke.mockResolvedValue({
    data: { accessToken: "limited-token", expiresIn: 3600 },
  });
  mocks.list.mockImplementation(async (bucket, prefix) => {
    if (bucket === "journal-videos") return { data: [] };
    if (prefix === OWNER) return { data: [{ name: "2026-12-29", id: null }] };
    return { data: [{ name: "a.jpg", id: "source-file" }] };
  });
  mocks.download.mockResolvedValue({ data: blob });
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("copy-only Drive migration", () => {
  it("verifies an already copied object without uploading or deleting", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ files: [{ id: "folder1" }] }))
      .mockResolvedValueOnce(json({ files: [good] }));
    const progress = vi.fn();
    expect(await copyMediaToDrive(progress)).toEqual({ total: 1, verified: 1 });
    expect(progress).toHaveBeenLastCalledWith({ total: 1, verified: 1 });
    expect(mocks.download).toHaveBeenCalledWith("journal-photos", path);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([, opts]) => !opts.method)).toBe(true);
  });

  it("uploads a missing object and verifies its hash", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ files: [{ id: "folder1" }] }))
      .mockResolvedValueOnce(json({ files: [] }))
      .mockResolvedValueOnce(
        new Response(null, {
          headers: {
            Location:
              "https://www.googleapis.com/upload/drive/v3/files?upload_id=x",
          },
        })
      )
      .mockResolvedValueOnce(json(good));
    expect(await copyMediaToDrive(vi.fn())).toEqual({ total: 1, verified: 1 });
    expect(fetchMock.mock.calls[3][1].method).toBe("PUT");
    expect(fetchMock.mock.calls[3][1].body).toBe(blob);
    expect(
      JSON.parse(fetchMock.mock.calls[2][1].body).appProperties.upwardsKey
    ).toBe(await mediaKey("journal-photos", path));
  });

  it("stops on a checksum mismatch without overwriting the Drive object", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ files: [{ id: "folder1" }] }))
      .mockResolvedValueOnce(
        json({ files: [{ ...good, sha256Checksum: "wrong" }] })
      );
    await expect(copyMediaToDrive(vi.fn())).rejects.toThrow(
      "checksum mismatch"
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects upload endpoints outside Google", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ files: [{ id: "folder1" }] }))
      .mockResolvedValueOnce(json({ files: [] }))
      .mockResolvedValueOnce(
        new Response(null, {
          headers: {
            Location: "https://example.invalid/upload/drive/v3/files",
          },
        })
      );
    await expect(copyMediaToDrive(vi.fn())).rejects.toThrow(
      "Unexpected upload session URL"
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
