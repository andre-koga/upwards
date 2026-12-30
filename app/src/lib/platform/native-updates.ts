import { useSyncExternalStore } from "react";
import { isNativeBuild } from "./native";

type Status =
  | "idle"
  | "disabled"
  | "checking"
  | "current"
  | "available"
  | "installing"
  | "installed"
  | "error";
interface UpdateState {
  status: Status;
  version?: string;
}
let state: UpdateState = { status: "idle" };
const listeners = new Set<() => void>();
let inFlight: Promise<void> | null = null;
function publish(next: UpdateState) {
  state = next;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useNativeUpdateState() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state
  );
}
async function command<T>(
  name: string,
  args?: Record<string, unknown>
): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(name, args);
}

export function checkNativeUpdate() {
  if (
    !isNativeBuild ||
    state.status === "disabled" ||
    state.status === "installed"
  )
    return Promise.resolve();
  if (inFlight) return inFlight;
  publish({ status: "checking" });
  inFlight = (async () => {
    try {
      if (!(await command<boolean>("native_update_enabled"))) {
        publish({ status: "disabled" });
        return;
      }
      const version = await command<string | null>("check_native_update");
      publish(
        version ? { status: "available", version } : { status: "current" }
      );
    } catch {
      publish({ status: "error" });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function installNativeUpdate() {
  if (inFlight) return inFlight;
  if (state.status !== "available" || !state.version) return Promise.resolve();
  const version = state.version;
  publish({ status: "installing", version });
  inFlight = (async () => {
    try {
      await command<void>("install_native_update", { version });
      publish({ status: "installed", version });
    } catch {
      publish({ status: "error", version });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
export async function restartNativeApp() {
  if (state.status !== "installed") return;
  // The installer never restarts automatically, so the user can save work.
  try {
    await command<void>("restart_native_app");
  } catch {
    // Version remains installed; the user can quit and reopen instead.
  }
}
