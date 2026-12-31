import {
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useMapCamera } from "./use-map-camera";
import { Scan } from "lucide-react";
import { Expand, MapPin, ZoomIn, ZoomOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import MediaLightbox from "@/components/journal/media-lightbox";
import type { LocationData } from "@/lib/db/types";
import { normalizeJournalLocationRoute } from "@/lib/journal";
import { cn } from "@/lib/utils";

interface JournalLocationMapPickerProps {
  locations: LocationData[];
  className?: string;
  ariaLabel?: string;
  /** Inline preview map. Set false when only the fullscreen viewer is needed. */
  showPreview?: boolean;
  /** Always show the bottom-left expand control on the preview. */
  showFullscreenButton?: boolean;
  /** Controlled fullscreen open state. */
  fullscreenOpen?: boolean;
  onFullscreenOpenChange?: (open: boolean) => void;
}

interface JournalLocationMapSurfaceProps {
  locations: LocationData[];
  className?: string;
  ariaLabel?: string;
  interactive: boolean;
  fullscreen?: boolean;
  showFullscreenButton?: boolean;
  onOpenFullscreen?: () => void;
}

function JournalLocationMapSurface({
  locations,
  className,
  ariaLabel,
  interactive,
  fullscreen = false,
  showFullscreenButton = false,
  onOpenFullscreen,
}: JournalLocationMapSurfaceProps) {
  const { t } = useTranslation("journal");
  const { mapRef, handlers, level, tileSize, tiles, position, zoomBy, reset } =
    useMapCamera(locations, fullscreen);
  const markers = locations.flatMap((loc, index) =>
    loc.lat != null && loc.lon != null
      ? [{ loc, index, ...position(loc.lat, loc.lon) }]
      : []
  );
  const stopControlPointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  return (
    <div
      ref={mapRef}
      role="region"
      aria-label={ariaLabel ?? t("locations.mapAriaLabel")}
      className={cn(
        "relative h-56 overflow-hidden rounded-lg border bg-muted",
        interactive
          ? "cursor-grab touch-none active:cursor-grabbing"
          : "cursor-default",
        className
      )}
      {...(interactive ? handlers : {})}
    >
      <div className="absolute left-1/2 top-1/2">
        {tiles.map((tile) => (
          <img
            key={`${level}-${tile.id}-${tile.y}`}
            src={`https://tile.openstreetmap.org/${level}/${tile.x}/${tile.y}.png`}
            alt=""
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
            draggable={false}
            className="absolute max-w-none select-none"
            style={{
              width: tileSize + 0.4,
              height: tileSize + 0.4,
              left: tile.left,
              top: tile.top,
            }}
          />
        ))}

        {markers.map((marker) => (
          <div
            key={`${marker.index}-${marker.loc.displayName}-${marker.loc.lat}-${marker.loc.lon}`}
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow-sm"
            style={{ left: marker.left, top: marker.top }}
            title={marker.loc.displayName}
            aria-hidden
          />
        ))}
      </div>

      {showFullscreenButton ? (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="absolute bottom-5 left-2 z-10 h-9 w-9 bg-background shadow-sm"
          onPointerDown={stopControlPointer}
          onPointerUp={stopControlPointer}
          onPointerCancel={stopControlPointer}
          onClick={(event) => {
            event.stopPropagation();
            onOpenFullscreen?.();
          }}
          title={t("locations.openFullscreenMap")}
          aria-label={t("locations.openFullscreenMap")}
        >
          <Expand className="h-4 w-4" aria-hidden />
        </Button>
      ) : null}

      <a
        className="absolute bottom-0 left-0 bg-background/90 px-1 text-[10px]"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap
      </a>
      {fullscreen ? (
        <div className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-md border bg-background shadow-sm">
          <Button
            variant="ghost"
            size="icon"
            className="size-11 rounded-none border-b"
            onClick={reset}
            aria-label={t("browse.reset")}
          >
            <Scan size={16} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-none"
            onPointerDown={stopControlPointer}
            onPointerUp={stopControlPointer}
            onPointerCancel={stopControlPointer}
            onClick={(event) => {
              event.stopPropagation();
              zoomBy(1);
            }}
            aria-label={t("locations.zoomIn")}
          >
            <ZoomIn className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 rounded-none border-t"
            onPointerDown={stopControlPointer}
            onPointerUp={stopControlPointer}
            onPointerCancel={stopControlPointer}
            onClick={(event) => {
              event.stopPropagation();
              zoomBy(-1);
            }}
            aria-label={t("locations.zoomOut")}
          >
            <ZoomOut className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : null}

      {fullscreen && locations.length > 0 ? (
        <div className="pointer-events-none absolute inset-x-2 top-2 flex flex-wrap gap-1.5">
          {locations.map((loc, index) => (
            <span
              key={`${index}-${loc.displayName}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-border/80 bg-background/90 px-2 py-0.5 text-xs text-muted-foreground shadow-sm"
            >
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="min-w-0 truncate">{loc.displayName}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function JournalLocationMapPicker({
  locations,
  className,
  ariaLabel,
  showPreview = true,
  showFullscreenButton = true,
  fullscreenOpen: controlledFullscreenOpen,
  onFullscreenOpenChange,
}: JournalLocationMapPickerProps) {
  const { t } = useTranslation("journal");
  const [uncontrolledFullscreenOpen, setUncontrolledFullscreenOpen] =
    useState(false);
  const fullscreenOpen = controlledFullscreenOpen ?? uncontrolledFullscreenOpen;
  const setFullscreenOpen =
    onFullscreenOpenChange ?? setUncontrolledFullscreenOpen;

  const uniqueLocations = useMemo(
    () => normalizeJournalLocationRoute({ locations }).locations,
    [locations]
  );

  const locationsKey = useMemo(
    () =>
      uniqueLocations
        .map(
          (loc, index) =>
            `${index}:${loc.displayName}:${loc.lat ?? ""}:${loc.lon ?? ""}`
        )
        .join("|"),
    [uniqueLocations]
  );

  return (
    <>
      {showPreview ? (
        <JournalLocationMapSurface
          key={`inline-${locationsKey}`}
          locations={uniqueLocations}
          className={className}
          ariaLabel={ariaLabel}
          interactive={false}
          showFullscreenButton={showFullscreenButton}
          onOpenFullscreen={() => setFullscreenOpen(true)}
        />
      ) : null}

      <MediaLightbox
        open={fullscreenOpen}
        onOpenChange={setFullscreenOpen}
        title={t("locations.fullscreenTitle")}
        closeLabel={t("locations.closeFullscreenMap")}
        contentClassName="h-full max-h-full w-full max-w-none p-3 sm:p-6"
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <div className="h-full min-h-0 w-full overflow-hidden rounded-xl border bg-background shadow-2xl">
          <JournalLocationMapSurface
            key={`fullscreen-${locationsKey}`}
            locations={uniqueLocations}
            className="h-full rounded-none border-0"
            ariaLabel={t("locations.mapAriaLabel")}
            interactive
            fullscreen
          />
        </div>
      </MediaLightbox>
    </>
  );
}
