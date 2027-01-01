import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { Flame, MapPin, BookOpen, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LocationData } from "@/lib/db/types";
import { Button } from "@/components/ui/button";

interface JournalTextSectionProps {
  /** The day's emoji; nothing shows until one is chosen. */
  placesHost: HTMLDivElement | null;
  emoji?: string;
  /** Sits under the text (the photos, when a clip holds the top). */
  trailing?: ReactNode;
  title: string;
  text: string;
  /** Today reads "How did today go?", another day "Nothing written". */
  isToday?: boolean;
  onWrite: () => void;
  recorded: boolean;
  /** Distinct places visited that day (unordered). */
  locations?: LocationData[];
  /** Opens the places editor (search / manage). */
  onLocationsEditClick?: () => void;
  /** Opens the fullscreen places map. */
  onPlacesMapClick?: () => void;
  /** Shown next to location when the day’s journal is complete. */
  journalCompletionStreak?: number | null;
  /** Trailing controls on the footer row (heart, edit, versions). */
  actions?: ReactNode;
}

const CHIP_CLASS =
  "inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border-0 px-0 pr-2 text-left text-[0.8125rem] font-normal leading-none text-muted-foreground shadow-none";

export default function JournalTextSection({
  placesHost,
  emoji,
  trailing,
  title,
  text,
  isToday = false,
  onWrite,
  recorded,
  locations,
  onLocationsEditClick,
  onPlacesMapClick,
  journalCompletionStreak,
  actions,
}: JournalTextSectionProps) {
  const { t } = useTranslation("journal");
  const showStreak = typeof journalCompletionStreak === "number";
  const hasLocations = Boolean(locations?.length);
  const canEditLocations = typeof onLocationsEditClick === "function";
  const canOpenMap = typeof onPlacesMapClick === "function" && hasLocations;
  const isEmpty = !title && !text && !emoji;

  const streakLabel = t("journalStreak", {
    count: journalCompletionStreak ?? 0,
  });

  return (
    <div className="mb-4 space-y-3">
      {recorded && (
        <div className="ml-0.5 flex w-fit -rotate-2 items-center gap-1.5 rounded-lg border-[3px] border-double border-current px-2 py-1 text-[11px] font-bold uppercase leading-none tracking-widest text-terracotta-text">
          <BookOpen className="size-3.5" aria-hidden />
          {t("recorded")} <span aria-hidden>✦</span>
        </div>
      )}
      {isEmpty ? (
        <Button
          variant="ghost"
          onClick={onWrite}
          className="h-auto w-full justify-start whitespace-normal p-0 text-left font-display text-[19px] font-normal leading-normal"
        >
          {isToday || !recorded ? t("reflectionPrompt") : t("prompt.past")}
        </Button>
      ) : (
        <div className="space-y-[7px]">
          <h2 className="flex items-center gap-2 break-words font-display text-[clamp(25px,6vw,28px)] font-normal leading-[1.2] tracking-[-0.015em]">
            {emoji && (
              <span className="text-[clamp(34px,9vw,42px)]" aria-hidden>
                {emoji}
              </span>
            )}
            <span className="min-w-0">{title || t("untitled")}</span>
          </h2>
          {text && (
            <p className="whitespace-pre-wrap break-words font-display text-[19px] leading-normal min-[1100px]:text-[21px]">
              {text}
            </p>
          )}
          {trailing}
        </div>
      )}
      {placesHost &&
        hasLocations &&
        createPortal(
          <div className="mt-1 flex flex-wrap items-center text-muted-foreground">
            {hasLocations
              ? locations!.map((loc, index) => {
                  const label = loc.displayName;
                  const key = `${index}-${label}-${loc.lat ?? ""}-${loc.lon ?? ""}`;
                  if (canOpenMap) {
                    return (
                      <Button
                        key={key}
                        type="button"
                        variant="ghost"
                        onClick={onPlacesMapClick}
                        className={CHIP_CLASS}
                        title={t("locations.openFullscreenMap")}
                        aria-label={`${label}. ${t("locations.openFullscreenMap")}`}
                      >
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 truncate">{label}</span>
                      </Button>
                    );
                  }
                  return (
                    <span key={key} className={CHIP_CLASS} title={label}>
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="min-w-0 truncate">{label}</span>
                    </span>
                  );
                })
              : null}

            {canEditLocations ? (
              <Button
                type="button"
                variant="ghost"
                onClick={onLocationsEditClick}
                className={hasLocations ? `${CHIP_CLASS} w-8 px-0` : CHIP_CLASS}
                title={t("addLocationsVisited")}
                aria-label={t("addLocationsVisited")}
              >
                {hasLocations ? (
                  <Plus className="h-3 w-3 shrink-0" />
                ) : (
                  <>
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span>{t("addLocations")}</span>
                  </>
                )}
              </Button>
            ) : null}
          </div>,
          placesHost
        )}
      {(showStreak || actions) && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className="flex min-w-0 flex-1 items-center">
            {!hasLocations && canEditLocations && (
              <Button
                variant="ghost"
                onClick={onLocationsEditClick}
                className={CHIP_CLASS}
                aria-label={t("addLocationsVisited")}
              >
                <MapPin className="size-3" aria-hidden />
                {t("addLocations")}
              </Button>
            )}
            {showStreak && (
              <span
                className="inline-flex shrink-0 items-center gap-0.5 px-1 tabular-nums"
                title={streakLabel}
                aria-label={streakLabel}
              >
                <Flame className="h-3 w-3 shrink-0" />
                {journalCompletionStreak}
              </span>
            )}
          </div>
          {actions}
        </div>
      )}
    </div>
  );
}
