import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MEDIA_SETTLE_MS, observeViewportMedia } from "./use-viewport-media";

class MockObserver {
  static instances: MockObserver[] = [];
  observed = new Set<Element>();
  disconnected = false;
  constructor(private callback: IntersectionObserverCallback) {
    MockObserver.instances.push(this);
  }
  observe(target: Element) {
    this.observed.add(target);
  }
  unobserve(target: Element) {
    this.observed.delete(target);
  }
  disconnect() {
    this.observed.clear();
    this.disconnected = true;
  }
  send(target: Element, isIntersecting: boolean) {
    this.callback(
      [{ target, isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}
const element = () => ({}) as Element;
let cleanups: (() => void)[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  MockObserver.instances = [];
  cleanups = [];
  vi.stubGlobal("IntersectionObserver", MockObserver);
});
afterEach(() => {
  cleanups.forEach((cleanup) => cleanup());
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function attach(
  target: Element,
  update: (near: boolean) => void,
  root: Element | null = null
) {
  const cleanup = observeViewportMedia(target, root, update);
  cleanups.push(cleanup);
  return cleanup;
}
describe("journal viewport media", () => {
  it("does not activate hundreds of previews that fly past during a fling", () => {
    const updates = vi.fn();
    const targets = Array.from({ length: 500 }, element);
    targets.forEach((target) => attach(target, updates));
    expect(MockObserver.instances).toHaveLength(1);
    const observer = MockObserver.instances[0];
    for (const target of targets) {
      observer.send(target, true);
      vi.advanceTimersByTime(10);
      observer.send(target, false);
    }
    vi.advanceTimersByTime(MEDIA_SETTLE_MS * 2);
    expect(updates).not.toHaveBeenCalled();
  });
  it("loads a settled preview then releases it immediately offscreen", () => {
    const target = element();
    const update = vi.fn();
    attach(target, update);
    const observer = MockObserver.instances[0];
    observer.send(target, true);
    vi.advanceTimersByTime(MEDIA_SETTLE_MS);
    expect(update).toHaveBeenLastCalledWith(true);
    observer.send(target, false);
    expect(update).toHaveBeenLastCalledWith(false);
    observer.send(target, true);
    vi.advanceTimersByTime(MEDIA_SETTLE_MS);
    expect(update.mock.calls).toEqual([[true], [false], [true]]);
  });
  it("cancels pending work and disconnects an empty pool", () => {
    const target = element();
    const update = vi.fn();
    const cleanup = attach(target, update);
    const observer = MockObserver.instances[0];
    observer.send(target, true);
    cleanup();
    vi.advanceTimersByTime(MEDIA_SETTLE_MS * 2);
    expect(update).not.toHaveBeenCalled();
    expect(observer.disconnected).toBe(true);
  });
  it("uses separate observers for different roots", () => {
    attach(element(), vi.fn(), element());
    attach(element(), vi.fn(), element());
    expect(MockObserver.instances).toHaveLength(2);
  });
  it("keeps media usable in environments without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const update = vi.fn();
    attach(element(), update);
    expect(update).toHaveBeenCalledWith(true);
  });
});
