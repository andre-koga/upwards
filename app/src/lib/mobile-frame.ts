/** Shared portal target for full-window overlays. */
export const MOBILE_FRAME_ID = "mobile-frame";

export function mobileFrame(): HTMLElement | undefined {
  if (typeof document === "undefined") return undefined;
  return document.getElementById(MOBILE_FRAME_ID) ?? undefined;
}
