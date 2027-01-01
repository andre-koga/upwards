import {
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useMapCamera } from "./use-map-camera";
import {
  Dialog,
  DialogContent,
  DialogDismiss,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Scan } from "lucide-react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  clusterJournalArchiveMapPins,
  type JournalArchiveMapPin,
} from "@/lib/journal/archive";
import { cn } from "@/lib/utils";

export interface JournalArchiveMapClusterSelection {
  entryDates: string[];
  placeLabel: string;
}

interface WorldMapSurfaceProps {
  pins: JournalArchiveMapPin[];
  className?: string;
  ariaLabel: string;
  interactive: boolean;
  fullscreen?: boolean;
  /**
   * Whether the scroll wheel zooms the map. Off when the map sits inside a
   * scrolling page, so scrolling past it still scrolls the page.
   */
  captureWheel?: boolean;
  onSelectCluster?: (selection: JournalArchiveMapClusterSelection) => void;
}

function WorldMapSurface({
  pins,
  className,
  ariaLabel,
  interactive,
  fullscreen = false,
  captureWheel = interactive,
  onSelectCluster,
}: WorldMapSurfaceProps) {
  const { t } = useTranslation("journal");
  const {
    mapRef,
    handlers,
    level,
    tileSize,
    tiles,
    position,
    zoomBy,
    reset,
    zoom,
  } = useMapCamera(pins, captureWheel);
  const clusters = useMemo(
    () => clusterJournalArchiveMapPins(pins, zoom),
    [pins, zoom]
  );

  const markers = clusters.map((cluster) => ({
    cluster,
    ...position(cluster.lat, cluster.lon),
  }));
  const [choice, setChoice] = useState<(typeof clusters)[number] | null>(null);
  const [tileError, setTileError] = useState(false);
  const stopControlPointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  return (
    <div
      ref={mapRef}
      role="region"
      aria-label={ariaLabel}
      className={cn(
        "upwards-map-surface relative touch-none overflow-hidden",
        interactive ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        className
      )}
      {...handlers}
    >
      <div className="upwards-map-tiles absolute left-1/2 top-1/2">
        {tiles.map((tile) => (
          <img
            key={`${level}-${tile.id}-${tile.y}`}
            src={`https://tile.openstreetmap.org/${level}/${tile.x}/${tile.y}.png`}
            alt=""
            onError={(e) => {
              e.currentTarget.hidden = true;
              setTileError(true);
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

        {markers.map(({ cluster, left, top }) => {
          const count = cluster.pins.length;
          const isCluster = count > 1;
          const newest = cluster.pins[0];
          const title = isCluster
            ? `${cluster.placeLabel} · ${count}`
            : `${newest?.displayName ?? cluster.placeLabel} · ${newest?.entryDate ?? ""}`;

          return (
            <Button
              variant="bare"
              key={cluster.id}
              type="button"
              title={title}
              aria-label={
                isCluster
                  ? t("archive.mapClusterAria", {
                      place: cluster.placeLabel,
                      count,
                    })
                  : t("archive.mapPinAria", {
                      place: newest?.displayName ?? cluster.placeLabel,
                      date: newest?.entryDate ?? "",
                    })
              }
              className={cn(
                "absolute z-[1] flex -translate-x-1/2 -translate-y-full items-center justify-center rounded-full border-2 border-background bg-primary text-[10px] font-semibold text-primary-foreground shadow-sm",
                fullscreen
                  ? isCluster
                    ? "h-10 min-w-10 px-2"
                    : "h-10 w-10"
                  : isCluster
                    ? "pointer-events-none h-4 min-w-4 px-0.5"
                    : "pointer-events-none h-3 w-3"
              )}
              style={{ left, top }}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
              onClick={(event) => {
                event.stopPropagation();
                if (!fullscreen || !onSelectCluster) return;
                if (isCluster) {
                  setChoice(cluster);
                  return;
                }
                onSelectCluster({
                  entryDates: cluster.pins.map((pin) => pin.entryDate),
                  placeLabel: cluster.placeLabel,
                });
              }}
            >
              {fullscreen ? (
                isCluster ? (
                  <span className="tabular-nums leading-none" aria-hidden>
                    {count}
                  </span>
                ) : (
                  <span className="leading-none" aria-hidden>
                    {newest?.dayEmoji?.trim() || "📍"}
                  </span>
                )
              ) : isCluster ? (
                <span
                  className="scale-75 tabular-nums leading-none"
                  aria-hidden
                >
                  {count}
                </span>
              ) : null}
            </Button>
          );
        })}
      </div>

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

      <Dialog
        open={!!choice}
        onOpenChange={(open) => {
          if (!open) setChoice(null);
        }}
      >
        <DialogContent>
          <DialogDismiss />
          <DialogTitle className="pr-7">{choice?.placeLabel}</DialogTitle>
          <DialogDescription>{t("browse.pick")}</DialogDescription>
          <div className="max-h-[55dvh] overflow-y-auto">
            {choice?.pins.map((p, i) => (
              <Button
                key={i}
                variant="ghost"
                className="h-auto min-h-12 w-full justify-start text-left"
                onClick={() =>
                  onSelectCluster?.({
                    entryDates: [p.entryDate],
                    placeLabel: p.displayName,
                  })
                }
              >
                <span className="tabular-nums text-muted-foreground">
                  {p.entryDate}
                </span>
                <span className="truncate">
                  {p.dayEmoji} {p.title || p.displayName}
                </span>
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {tileError && (
        <p
          role="status"
          className="pointer-events-none absolute bottom-6 left-3 max-w-[65%] rounded-xl bg-background/90 p-2 text-xs"
        >
          {t("browse.offline")}
        </p>
      )}
      {fullscreen ? (
        <p className="pointer-events-none absolute inset-x-2 top-2 rounded-md bg-background/90 px-2 py-1 text-center text-[11px] text-muted-foreground shadow-sm">
          {pins.length > 0
            ? t("archive.worldMapHint", { count: pins.length })
            : t("archive.worldMapEmpty")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The Map view of the record: every day with a place, on a map that fills the
 * view. A pin opens that day and a cluster offers a choice of dates.
 */
export default function JournalArchiveMapView({
  pins,
  onSelectCluster,
  className,
}: {
  pins: JournalArchiveMapPin[];
  onSelectCluster: (selection: JournalArchiveMapClusterSelection) => void;
  className?: string;
}) {
  const { t } = useTranslation("journal");
  const places = useMemo(() => {
    const groups = new Map<string, JournalArchiveMapPin[]>();
    for (const pin of pins) {
      const list = groups.get(pin.displayName) ?? [];
      list.push(pin);
      groups.set(pin.displayName, list);
    }
    return Array.from(groups);
  }, [pins]);
  return (
    <div className="space-y-4">
      <WorldMapSurface
        key={pins.map((p) => [p.entryId, p.lat, p.lon].join(":")).join("|")}
        pins={pins}
        className={cn(
          "h-[min(48dvh,32rem)] min-h-64 rounded-xl border border-border md:h-[min(60dvh,40rem)]",
          className
        )}
        ariaLabel={t("archive.worldMapTitle")}
        interactive
        fullscreen
        captureWheel={false}
        onSelectCluster={onSelectCluster}
      />
      {places.length > 0 && (
        <div className="divide-y rounded-2xl border bg-card px-4">
          {places.map(([name, rows]) => (
            <details key={name} className="group">
              <summary className="cursor-pointer py-4 text-sm font-medium">
                {name} · {rows.length}
              </summary>
              <div className="max-h-72 overflow-y-auto pb-2">
                {rows.map((p, i) => (
                  <Button
                    variant="ghost"
                    className="h-11 w-full justify-start"
                    key={i}
                    onClick={() =>
                      onSelectCluster({
                        entryDates: [p.entryDate],
                        placeLabel: name,
                      })
                    }
                  >
                    <span className="text-muted-foreground">{p.entryDate}</span>
                    <span className="truncate">
                      {p.dayEmoji} {p.title}
                    </span>
                  </Button>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
