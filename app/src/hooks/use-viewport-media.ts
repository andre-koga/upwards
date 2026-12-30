import { useCallback, useState, type RefCallback } from "react";

const PRELOAD_MARGIN = "240px 0px";
export const MEDIA_SETTLE_MS = 120;
type Listener = (visible: boolean) => void;
type Pool = {
  observer: IntersectionObserver;
  listeners: Map<Element, Listener>;
};
const pools = new Map<Element | null, Pool>();

/**
 * One observer per scroll root, not one per photo. Wait briefly before
 * allocating a decoder so a fling across dozens of days doesn't start dozens
 * of downloads. Release the preview as soon as it leaves the near viewport.
 */
export function observeViewportMedia(
  target: Element,
  root: Element | null,
  update: Listener
): () => void {
  if (typeof IntersectionObserver === "undefined") {
    update(true);
    return () => {};
  }
  let pool = pools.get(root);
  if (!pool) {
    const listeners = new Map<Element, Listener>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          listeners.get(entry.target)?.(entry.isIntersecting);
        }
      },
      { root, rootMargin: PRELOAD_MARGIN }
    );
    pool = { observer, listeners };
    pools.set(root, pool);
  }
  const activePool = pool;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = false;
  let closed = false;
  const clear = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  activePool.listeners.set(target, (near) => {
    if (closed) return;
    if (near) {
      if (active || timer !== undefined) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (closed) return;
        active = true;
        update(true);
      }, MEDIA_SETTLE_MS);
    } else {
      clear();
      if (active) {
        active = false;
        update(false);
      }
    }
  });
  activePool.observer.observe(target);
  return () => {
    if (closed) return;
    closed = true;
    clear();
    activePool.observer.unobserve(target);
    activePool.listeners.delete(target);
    if (activePool.listeners.size === 0) {
      activePool.observer.disconnect();
      if (pools.get(root) === activePool) pools.delete(root);
    }
  };
}

/** Keep the layout and interactive controls mounted, but not offscreen media. */
export function useViewportMedia<T extends HTMLElement>() {
  const [near, setNear] = useState(false);
  const ref: RefCallback<T> = useCallback((node) => {
    if (!node) return;
    // Resolve the app scroll root directly rather than walking and measuring
    // every ancestor of every image in a large gallery.
    const appScroll = node.closest<HTMLElement>("[data-app-scroll]");
    const root =
      appScroll &&
      /(auto|scroll|overlay)/.test(getComputedStyle(appScroll).overflowY)
        ? appScroll
        : null;
    setNear(false);
    return observeViewportMedia(node, root, setNear);
  }, []);
  return { ref, near };
}
