import type { ComponentProps, ReactNode } from "react";
import { usePhotoUrl } from "@/hooks/use-media-url";

export function StoredPhoto({
  path,
  enabled = true,
  fallback = null,
  ...props
}: Omit<ComponentProps<"img">, "src"> & {
  path: string;
  enabled?: boolean;
  fallback?: ReactNode;
}) {
  const url = usePhotoUrl(path, enabled);
  return url && enabled ? <img {...props} src={url} /> : fallback;
}
