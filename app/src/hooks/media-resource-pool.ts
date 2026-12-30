// Retain at most one URL/download per visible attachment. A tapped thumbnail
// and its full-screen viewer can share the exact same authenticated bytes.
export type MediaResourceState =
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error" };

const loading: MediaResourceState = { status: "loading" };
const failed: MediaResourceState = { status: "error" };
type Entry = {
  key: string;
  load: (signal: AbortSignal) => Promise<string | Blob>;
  state: MediaResourceState;
  listeners: Set<() => void>;
  controller: AbortController;
  priority: boolean;
  releaseTimer?: ReturnType<typeof setTimeout>;
  objectUrl?: string;
};

export class MediaResourcePool {
  private entries = new Map<string, Entry>();
  private pending: Entry[] = [];
  private running = 0;

  private readonly limit: number;
  private readonly releaseDelay: number;

  constructor(limit = 4, releaseDelay = 300) {
    this.limit = limit;
    this.releaseDelay = releaseDelay;
  }

  snapshot(key: string): MediaResourceState {
    return this.entries.get(key)?.state ?? loading;
  }

  subscribe(
    key: string,
    load: Entry["load"],
    priority: boolean,
    listener: () => void
  ) {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = {
        key,
        load,
        state: loading,
        listeners: new Set(),
        controller: new AbortController(),
        priority,
      };
      this.entries.set(key, entry);
      this.pending.push(entry);
    }
    if (entry.releaseTimer !== undefined) clearTimeout(entry.releaseTimer);
    entry.releaseTimer = undefined;
    entry.priority ||= priority;
    entry.listeners.add(listener);
    this.pump();
    return () => {
      entry.listeners.delete(listener);
      if (entry.listeners.size) return;
      // Radix's scroll lock can move a thumbnail offscreen as the dialog mounts.
      // Briefly retain the reference so the viewer can take over without a fetch.
      entry.releaseTimer = setTimeout(() => {
        if (!entry.listeners.size) this.dispose(entry);
      }, this.releaseDelay);
    };
  }

  retry(key: string) {
    const entry = this.entries.get(key);
    if (!entry || entry.state.status === "loading") return;
    if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    entry.objectUrl = undefined;
    entry.controller = new AbortController();
    entry.priority = true;
    this.publish(entry, loading);
    this.pending.push(entry);
    this.pump();
  }

  private publish(entry: Entry, state: MediaResourceState) {
    if (this.entries.get(entry.key) !== entry) return;
    entry.state = state;
    for (const listener of entry.listeners) listener();
  }

  private dispose(entry: Entry) {
    if (this.entries.get(entry.key) !== entry) return;
    this.entries.delete(entry.key);
    entry.controller.abort();
    this.pending = this.pending.filter((item) => item !== entry);
    if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
  }

  private pump() {
    while (this.running < this.limit && this.pending.length) {
      const urgent = this.pending.findIndex(
        (entry) => entry.priority && entry.listeners.size > 0
      );
      const index =
        urgent >= 0
          ? urgent
          : this.pending.findIndex((entry) => entry.listeners.size > 0);
      if (index < 0) return;
      const [entry] = this.pending.splice(index, 1);
      this.running++;
      const controller = entry.controller;
      const timeout = setTimeout(() => {
        controller.abort();
        this.publish(entry, failed);
      }, 45_000);
      void Promise.resolve()
        .then(() => {
          controller.signal.throwIfAborted();
          return entry.load(controller.signal);
        })
        .then((result) => {
          if (
            controller.signal.aborted ||
            this.entries.get(entry.key) !== entry
          )
            return;
          if (typeof result !== "string")
            entry.objectUrl = URL.createObjectURL(result);
          this.publish(entry, {
            status: "ready",
            url: typeof result === "string" ? result : entry.objectUrl!,
          });
        })
        .catch(() => {
          if (entry.controller === controller) this.publish(entry, failed);
        })
        .finally(() => {
          clearTimeout(timeout);
          this.running--;
          this.pump();
        });
    }
  }
}
