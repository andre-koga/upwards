import { useState } from "react";
import { useTranslation } from "react-i18next";
import { usePhotoResource } from "@/hooks/use-media-url";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

export function FullPhoto({
  path,
  alt,
  className,
}: {
  path: string;
  alt: string;
  className: string;
}) {
  const { t } = useTranslation("journal");
  const { state, url, retry } = usePhotoResource(path);
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  if (url && brokenUrl !== url) {
    return (
      <img
        src={url}
        alt={alt}
        className={className}
        draggable={false}
        onError={() => setBrokenUrl(url)}
      />
    );
  }
  return (
    <div
      className="flex h-64 w-64 flex-col items-center justify-center gap-3 rounded-lg bg-muted p-4 text-center text-muted-foreground"
      role="status"
    >
      {state.status === "loading" ? (
        <>
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
          {t("archive.photoLoading")}
        </>
      ) : (
        <>
          {t("archive.photoUnavailable")}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setBrokenUrl(null);
              retry();
            }}
          >
            {t("archive.mediaRetry")}
          </Button>
        </>
      )}
    </div>
  );
}
