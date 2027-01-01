import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { MapPin, BookOpen, Plus } from "lucide-react";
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
  "inline-flex h-8 max-w-full items-center gap-1 rounded-full border-0 px-0 pr-2 text-left text-[0.8125rem] font-medium leading-none text-muted-foreground shadow-none";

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
    <div className="space-y-3">
      {recorded && (
        <div className="day-seals">
          <span className="earned journal-stamp">
            <BookOpen aria-hidden />
            {t("recorded")}
            <span aria-hidden>✦</span>
          </span>
          {showStreak && journalCompletionStreak > 0 && (
            <span
              className="earned streak-seal"
              title={streakLabel}
              aria-label={streakLabel}
            >
              <svg
                viewBox="0 0 24 24"
                width="21"
                height="21"
                aria-hidden="true"
              >
                <path
                  fill="currentColor"
                  d="M11 1C13 7 4 9 5 16a7.6 7.6 0 0 0 15-1c0-3-1.5-6-3-7 .2 2-.6 3-1.6 3C16 6 14 3 11 1Z"
                />
                <path
                  fill="hsl(var(--gold))"
                  d="M12 11c0 4-4 4-3 8 1 3 6 3 7-1 .5-3-2-4-4-7Z"
                />
                <path
                  fill="currentColor"
                  d="m4 4 1 2 2 1-2 1-1 2-1-2-2-1 2-1zm16-3 1 2 2 1-2 1-1 2-1-2-2-1 2-1Z"
                />
              </svg>
              {t("streakDays", { count: journalCompletionStreak })}
            </span>
          )}
        </div>
      )}
      {isEmpty ? (
        <Button
          variant="ghost"
          onClick={onWrite}
          className="h-auto min-h-11 w-full justify-start whitespace-normal p-0 text-left font-display text-[19px] font-normal leading-normal"
        >
          {isToday || !recorded ? t("reflectionPrompt") : t("prompt.past")}
        </Button>
      ) : (
        <div className="space-y-[7px]">
          <h2 className="break-words font-display text-[clamp(25px,6vw,30px)] font-normal leading-[1.2] tracking-[-0.015em] min-[1100px]:text-[28px]">
            {emoji && (
              <span
                className="mr-1 align-middle text-[clamp(34px,9vw,42px)] leading-none"
                aria-hidden
              >
                {emoji}
              </span>
            )}
            {emoji && " "}
            <span className="min-w-0">{title || t("untitled")}</span>
          </h2>
          {text && (
            <p className="whitespace-pre-wrap break-words font-display text-[19px] leading-normal max-[699px]:line-clamp-3 min-[1100px]:text-[21px]">
              {text}
            </p>
          )}
          {trailing}
        </div>
      )}
      {placesHost &&
        hasLocations &&
        createPortal(
          <div className="mt-1.5 flex flex-wrap items-center text-muted-foreground">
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
                        <MapPin className="size-[15px] shrink-0" />
                        <span className="min-w-0 truncate">{label}</span>
                      </Button>
                    );
                  }
                  return (
                    <span key={key} className={CHIP_CLASS} title={label}>
                      <MapPin className="size-[15px] shrink-0" />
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
                  <Plus className="size-[15px] shrink-0" />
                ) : (
                  <>
                    <MapPin className="size-[15px] shrink-0" />
                    <span>{t("addLocations")}</span>
                  </>
                )}
              </Button>
            ) : null}
          </div>,
          placesHost
        )}
      {actions && (
        <div className="flex justify-end text-xs text-muted-foreground">
          {actions}
        </div>
      )}
    </div>
  );
}
