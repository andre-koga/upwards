import { useSyncExternalStore } from "react";

// Device preference. Keep original sound by default, including on older installs.
const key = "upwards.film-audio";
const changed = "upwards-film-audio-change";
function read() {
  try {
    return localStorage.getItem(key) !== "off";
  } catch {
    return true;
  }
}
function subscribe(update: () => void) {
  window.addEventListener(changed, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener("storage", update);
  };
}
export function useFilmAudio() {
  return useSyncExternalStore(subscribe, read, () => true);
}
export function setFilmAudio(enabled: boolean) {
  localStorage.setItem(key, enabled ? "on" : "off");
  window.dispatchEvent(new Event(changed));
}
