import { useState } from "react";
import { MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { JournalEntry, LocationData } from "@/lib/db/types";
import JournalLocationMapPicker from "@/components/journal/journal-location-map-picker";
import JournalVideoSection from "@/components/journal/journal-video-section";
import MediaLightbox from "@/components/journal/media-lightbox";
import { Button } from "@/components/ui/button";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { useVideoUrl } from "@/hooks/use-media-url";
import { useViewportMedia } from "@/hooks/use-viewport-media";
import { useAccountSettings } from "@/lib/use-account-settings";

/**
 * A day's clip as its poster, opening a player. Shown only when the daily clip
 * is on and the day has one. Shared by the feed card and the reader.
 */
export function JournalEntryClip({
  entry,
}: {
  entry: Pick<JournalEntry, "video_path" | "video_thumbnail">;
}) {
  const { t } = useTranslation("journal");
  const isOnline = useOnlineStatus();
  const clipEnabled = useAccountSettings().dailyClip === true;
  const [open, setOpen] = useState(false);

  const { ref, near } = useViewportMedia<HTMLDivElement>();
  const videoSrc = useVideoUrl(
    entry.video_path,
    clipEnabled && isOnline && (near || open)
  );
  if (!clipEnabled || !(entry.video_path || entry.video_thumbnail)) return null;

  return (
    <div ref={ref}>
      <JournalVideoSection
        videoSrc={videoSrc ?? ""}
        canPlay={isOnline && Boolean(videoSrc)}
        onOpen={() => setOpen(true)}
        thumbnail={{
          videoSrc,
          storedThumbnail: entry.video_thumbnail,
        }}
      />

      <MediaLightbox
        open={open && Boolean(videoSrc)}
        onOpenChange={(next) => {
          if (!next) setOpen(false);
        }}
        title={t("archive.openVideo")}
        closeLabel={t("archive.closePhoto")}
        contentClassName="max-h-full w-full max-w-[min(92vw,40rem)] overflow-hidden rounded-xl bg-black"
      >
        {open && videoSrc ? (
          <video
            className="max-h-[85dvh] w-full object-contain"
            src={videoSrc ?? undefined}
            controls
            autoPlay
            playsInline
          />
        ) : null}
      </MediaLightbox>
    </div>
  );
}

/** A day's places as chips; any of them opens the day's map. */
export function JournalEntryPlaces({
  locations,
  className,
}: {
  locations: LocationData[];
  className?: string;
}) {
  const { t } = useTranslation("journal");
  const [mapOpen, setMapOpen] = useState(false);
  if (locations.length === 0) return null;

  return (
    <>
      <div className={className ?? "flex flex-wrap gap-1.5"}>
        {locations.map((loc, index) => (
          <Button
            key={`${index}-${loc.displayName}-${loc.lat ?? ""}-${loc.lon ?? ""}`}
            type="button"
            variant="outline"
            onClick={(e) => {
              e.stopPropagation();
              setMapOpen(true);
            }}
            className="inline-flex h-6 max-w-full items-center gap-1 rounded-full px-2 text-left text-xs font-normal leading-none text-muted-foreground shadow-none"
            title={t("locations.openFullscreenMap")}
            aria-label={`${loc.displayName}. ${t("locations.openFullscreenMap")}`}
          >
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="min-w-0 truncate">{loc.displayName}</span>
          </Button>
        ))}
      </div>
      <JournalLocationMapPicker
        locations={locations}
        showPreview={false}
        fullscreenOpen={mapOpen}
        onFullscreenOpenChange={setMapOpen}
      />
    </>
  );
}
