import type { ReactNode } from "react";
import { MOBILE_FRAME_ID } from "@/lib/mobile-frame";

// The portal root stays outside the navigation rail and page width constraints.
export function WideScreenStage({ children }: { children: ReactNode }) {
  return <div id={MOBILE_FRAME_ID}>{children}</div>;
}
