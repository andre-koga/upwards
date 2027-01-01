import { useState } from "react";
import { CloudOff, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useDirectVideoThumbnail } from "./hooks/use-direct-video-thumbnail";
import { useViewportMedia } from "@/hooks/use-viewport-media";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export interface JournalThumbnailSource {
  videoSrc: string | null;
  storedThumbnail: string | null;
}

interface JournalVideoSectionProps {
  compact?: boolean;
  videoSrc: string;
  thumbnail: JournalThumbnailSource | null;
  canPlay: boolean;
  onThumbnailGenerated?: (dataUrl: string | null) => void;
  /** The archive opens a lightbox; Today's card plays inline. */
  onOpen?: () => void;
}

function JournalVideoPlayOverlay({ canPlay }: { canPlay: boolean }) {
  const { t } = useTranslation("journal");
  return (
    <>
      <span
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/45 to-transparent"
        aria-hidden
      />
      <span className="absolute bottom-3 left-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-black/35 pl-2.5 pr-3 text-[0.8125rem] font-medium text-white backdrop-blur-md">
        {canPlay ? (
          <Play className="h-3.5 w-3.5 fill-white" aria-hidden />
        ) : (
          <CloudOff className="h-3.5 w-3.5" aria-hidden />
        )}
        {t("versions.clip")}
      </span>
    </>
  );
}

export default function JournalVideoSection({
  compact = false,
  videoSrc,
  thumbnail,
  canPlay,
  onThumbnailGenerated,
  onOpen,
}: JournalVideoSectionProps) {
  const { t } = useTranslation("journal");
  const { ref: viewportRef, near } = useViewportMedia<HTMLDivElement>();
  const [playingSrc, setPlayingSrc] = useState<string | null>(null);
  const [portrait, setPortrait] = useState(false);
  const storedThumbnail = thumbnail?.storedThumbnail ?? null;
  const videoSrcForThumb = thumbnail?.videoSrc ?? videoSrc;
  const hasVideo = videoSrcForThumb.trim().length > 0;
  const hasPreview = hasVideo || Boolean(storedThumbnail);
  const playing = hasVideo && playingSrc === videoSrcForThumb;
  const { directVideoThumb, directVideoThumbError } = useDirectVideoThumbnail({
    hasDirectVideo: hasVideo,
    enabled: near && !playing,
    storedThumbnail,
    videoUrlForThumb: videoSrcForThumb,
    onThumbnailGenerated,
  });
  const preview = storedThumbnail || directVideoThumb;
  const label = canPlay
    ? t("archive.openVideo")
    : t("archive.gallery.clipOffline");
  return (
    <div
      ref={viewportRef}
      className={cn(
        "relative w-full overflow-hidden rounded-3xl bg-muted ring-1 ring-inset ring-foreground/5",
        compact && !playing
          ? "aspect-square rounded-[10px]"
          : portrait
            ? "mx-auto aspect-[4/5] max-w-[20rem]"
            : "aspect-video"
      )}
    >
      {playing ? (
        <video
          className="absolute inset-0 h-full w-full bg-black object-contain"
          src={videoSrcForThumb}
          controls
          autoPlay
          playsInline
        />
      ) : hasPreview ? (
        <Button
          type="button"
          variant="bare"
          onClick={(event) => {
            event.stopPropagation();
            if (!canPlay) return;
            if (onOpen) onOpen();
            else setPlayingSrc(videoSrcForThumb);
          }}
          className="absolute inset-0 !block h-full w-full rounded-none"
          title={label}
          aria-label={label}
        >
          {near && preview ? (
            <img
              src={preview}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={(e) =>
                setPortrait(
                  e.currentTarget.naturalHeight > e.currentTarget.naturalWidth
                )
              }
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : near && directVideoThumbError ? (
            <div className="absolute inset-0 flex h-full w-full items-center justify-center bg-muted">
              <span className="text-xs text-muted-foreground">
                {directVideoThumbError}
              </span>
            </div>
          ) : null}
          {compact ? (
            <span className="absolute inset-0 m-auto grid size-[34px] place-items-center rounded-full bg-black/60 text-white">
              {canPlay ? (
                <Play className="size-3.5 fill-current" />
              ) : (
                <CloudOff className="size-4" />
              )}
            </span>
          ) : (
            <JournalVideoPlayOverlay canPlay={canPlay} />
          )}
        </Button>
      ) : null}
    </div>
  );
}
