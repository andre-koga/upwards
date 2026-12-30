import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MediaResourcePool } from "./media-resource-pool";

const drain = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

describe("shared media resources", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reuses one authenticated blob for a thumbnail and lightbox and releases it only when both leave", async () => {
    const pool = new MediaResourcePool();
    const load = vi.fn(async () => new Blob(["photo"]));
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const closeThumbnail = pool.subscribe("owner/photo", load, false, vi.fn());
    await drain();
    const ready = pool.snapshot("owner/photo");
    expect(ready.status).toBe("ready");
    const closeViewer = pool.subscribe("owner/photo", load, true, vi.fn());
    expect(pool.snapshot("owner/photo")).toBe(ready);
    expect(load).toHaveBeenCalledTimes(1);
    closeThumbnail();
    await vi.advanceTimersByTimeAsync(301);
    expect(revoke).not.toHaveBeenCalled();
    closeViewer();
    await vi.advanceTimersByTimeAsync(301);
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(pool.snapshot("owner/photo").status).toBe("loading");
  });

  it("hands off to the viewer even when scroll locking unmounts the thumbnail first", async () => {
    const pool = new MediaResourcePool();
    const load = vi.fn(async () => "https://example.test/photo");
    const thumbnail = pool.subscribe("photo", load, false, vi.fn());
    await drain();
    thumbnail();
    const viewer = pool.subscribe("photo", load, true, vi.fn());
    await vi.advanceTimersByTimeAsync(301);
    expect(pool.snapshot("photo")).toEqual({
      status: "ready",
      url: "https://example.test/photo",
    });
    expect(load).toHaveBeenCalledTimes(1);
    viewer();
    await vi.advanceTimersByTimeAsync(301);
  });

  it("gives the selected photo priority over queued previews", async () => {
    const pool = new MediaResourcePool(1);
    const first = deferred<string>();
    const order: string[] = [];
    const unsub = [
      pool.subscribe("first", () => first.promise, false, vi.fn()),
      pool.subscribe(
        "queued",
        async () => {
          order.push("queued");
          return "queued";
        },
        false,
        vi.fn()
      ),
      pool.subscribe(
        "chosen",
        async () => {
          order.push("chosen");
          return "chosen";
        },
        true,
        vi.fn()
      ),
    ];
    first.resolve("first");
    await drain();
    await drain();
    expect(order).toEqual(["chosen", "queued"]);
    unsub.forEach((fn) => fn());
    await vi.advanceTimersByTimeAsync(301);
  });

  it("reports actual failures separately from loading and retries", async () => {
    const pool = new MediaResourcePool();
    const pending = deferred<string>();
    const load = vi
      .fn()
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce("photo");
    const close = pool.subscribe("photo", load, true, vi.fn());
    expect(pool.snapshot("photo").status).toBe("loading");
    pending.reject(new Error("offline"));
    await drain();
    expect(pool.snapshot("photo").status).toBe("error");
    pool.retry("photo");
    expect(pool.snapshot("photo").status).toBe("loading");
    await drain();
    expect(pool.snapshot("photo")).toEqual({ status: "ready", url: "photo" });
    close();
    await vi.advanceTimersByTimeAsync(301);
  });

  it("aborts offscreen downloads and never publishes their result into a newer entry", async () => {
    const pool = new MediaResourcePool();
    const pending = deferred<string>();
    let signal: AbortSignal | undefined;
    const close = pool.subscribe(
      "photo",
      (s) => {
        signal = s;
        return pending.promise;
      },
      false,
      vi.fn()
    );
    await drain();
    close();
    await vi.advanceTimersByTimeAsync(301);
    expect(signal?.aborted).toBe(true);
    const next = pool.subscribe("photo", async () => "new", true, vi.fn());
    await drain();
    pending.resolve("stale");
    await drain();
    expect(pool.snapshot("photo")).toEqual({ status: "ready", url: "new" });
    next();
    await vi.advanceTimersByTimeAsync(301);
  });
});
