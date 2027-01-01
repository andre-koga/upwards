import { PassportStamp } from "@/components/ui/keepsake-art";

function dateJitter(dateStr: string, salt: number): number {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) | 0;
  }
  const value = Math.sin(hash * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}
import { Heart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { JournalEntry } from "@/lib/db/types";
import { normalizeJournalLocationRoute } from "@/lib/journal";
import { rememberJournalJumpDate } from "@/lib/journal/archive";

import { fromDateString } from "@/lib/time-utils";
import { getActiveLocaleTag } from "@/lib/i18n";
import {
  JournalEntryClip,
  JournalEntryPlaces,
} from "@/components/journal/journal-entry-media";
import JournalArchivePhotoGrid from "@/components/journal/journal-archive-photos";
import JournalEditedNote from "@/components/journal/journal-edited-note";
import type { RevisionSummary } from "@/lib/journal/revisions";
import { cn } from "@/lib/utils";

interface JournalArchiveEntryProps {
  entry: JournalEntry;
  /** Briefly emphasize the entry after jumping from the world map. */
  highlighted?: boolean;
  /** Present when the day was changed after the fact and has earlier versions. */
  revisions?: RevisionSummary;
  onOpenVersions?: (entryDate: string) => void;
  /**
   * With a reader beside the list: choosing the card reads the day there
   * instead of leaving for Today. Without it, the card opens the day.
   */
  onSelect?: (entryDate: string) => void;
  /** The day the reader is showing. */
  selected?: boolean;
  /** A scannable row: the words trimmed, and the media left to the reader. */
  compact?: boolean;
}

export default function JournalArchiveEntry({
  entry,
  highlighted = false,
  revisions,
  onOpenVersions,
  onSelect,
  selected = false,
  compact = false,
}: JournalArchiveEntryProps) {
  const { t } = useTranslation("journal");
  const navigate = useNavigate();

  const date = fromDateString(entry.entry_date);
  const dayNumber = date.getDate();
  const weekday = date.toLocaleDateString(getActiveLocaleTag(), {
    weekday: "short",
  });

  const photoPaths = entry.photo_paths ?? [];
  const locations = normalizeJournalLocationRoute(
    entry.location ?? { locations: [] }
  ).locations;
  const isBookmarked = Boolean(entry.is_bookmarked);

  const choose = () => {
    if (onSelect) {
      onSelect(entry.entry_date);
      return;
    }
    rememberJournalJumpDate(entry.entry_date);
    navigate("/");
  };
  const selectProps = onSelect
    ? { "aria-current": selected ? ("true" as const) : undefined }
    : {};

  const tiltDeg = ((dateJitter(entry.entry_date, 9) - 0.5) * 2.2).toFixed(2);
  const stampX = Math.round((dateJitter(entry.entry_date, 1) - 0.5) * 8);
  const stampY = Math.round(dateJitter(entry.entry_date, 2) * 4);
  const stampAngle = Math.round(70 * dateJitter(entry.entry_date, 3) - 35);

  return (
    <article
      data-journal-entry-date={entry.entry_date}
      data-hearted={isBookmarked ? "true" : undefined}
      style={
        isBookmarked
          ? ({
              backgroundImage:
                "radial-gradient(ellipse 70% 80% at 15% 15%,hsl(var(--terracotta)/.14),transparent 70%)",
              "--card-tilt": `${tiltDeg}deg`,
              transform: `rotate(${tiltDeg}deg)`,
            } as React.CSSProperties)
          : undefined
      }
      className={cn(
        "relative transition-transform duration-200",
        isBookmarked
          ? "journal-keepsake-tape my-2.5 rounded-2xl border border-terracotta/30 bg-card px-3.5 pb-3.5 pt-5 shadow-[0_8px_22px_hsl(var(--ink)/0.12)] hover:!rotate-0"
          : "rounded-2xl px-1 pb-4 pt-3.5 hover:bg-muted/35",
        highlighted && "rounded-xl ring-2 ring-primary/40"
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3">
        <div className="flex w-14 shrink-0 flex-col items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={choose}
            className="group relative flex flex-col items-center gap-0.5 text-left"
            {...selectProps}
          >
            {isBookmarked ? (
              <>
                <Heart
                  className="pointer-events-none absolute -right-3 -top-2 h-3.5 w-3.5 rotate-12 fill-terracotta-text text-terracotta-text"
                  aria-hidden
                />
                <span className="sr-only">{t("bookmarkDay")}</span>
              </>
            ) : null}
            <span
              className={cn(
                "font-display text-[1.65rem] font-medium tabular-nums leading-none tracking-tight transition-colors group-hover:text-primary",
                isBookmarked ? "text-terracotta-text" : "text-primary"
              )}
            >
              {dayNumber}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {weekday}
            </span>
          </button>
          <PassportStamp
            kind="journal"
            label={t("archive.title")}
            style={{
              transform: `translate(${stampX}px, ${stampY}px) rotate(${stampAngle}deg)`,
            }}
            className="mt-1 w-9"
          />
        </div>

        <div
          className={cn(
            "-mx-1 min-w-0 overflow-hidden rounded-xl",
            selected && "bg-muted/60"
          )}
        >
          <button
            type="button"
            onClick={choose}
            className="group w-full space-y-1 px-1 pb-2 pt-1 text-left"
            {...selectProps}
          >
            <h2 className="font-display text-[1.375rem] font-medium leading-[1.12] tracking-[-0.015em]">
              {entry.day_emoji?.trim() ? (
                <span className="mr-1.5 inline-block align-baseline text-[1.15em]">
                  {entry.day_emoji.trim()}
                </span>
              ) : null}
              {entry.title?.trim() || t("untitled")}
            </h2>
            {entry.text_content?.trim() ? (
              <p
                className={cn(
                  "whitespace-pre-wrap font-display text-[1.0625rem] leading-relaxed text-foreground/75",
                  compact &&
                    "truncate whitespace-nowrap font-sans text-sm leading-normal"
                )}
              >
                {entry.text_content}
              </p>
            ) : null}
          </button>

          {locations.length > 0 ? (
            <JournalEntryPlaces
              locations={locations}
              className="flex flex-wrap gap-1.5 px-1 pb-2"
            />
          ) : null}

          {!compact && (
            <div className="space-y-1.5 px-1 pb-2 empty:hidden">
              <JournalEntryClip entry={entry} />
              <JournalArchivePhotoGrid photoPaths={photoPaths} />
            </div>
          )}

          {revisions && onOpenVersions ? (
            <div className="px-1 pb-1">
              <JournalEditedNote
                summary={revisions}
                onOpen={() => onOpenVersions(entry.entry_date)}
              />
            </div>
          ) : null}
        </div>
        {compact && photoPaths.length > 0 && (
          <div className="w-[clamp(48px,16vw,74px)] rotate-3 self-start rounded-lg bg-card p-1 shadow-md">
            <JournalArchivePhotoGrid
              layout="strip"
              previewLimit={1}
              photoPaths={photoPaths.slice(0, 1)}
            />
          </div>
        )}
      </div>
    </article>
  );
}
