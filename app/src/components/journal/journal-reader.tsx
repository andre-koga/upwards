import { JournalGoalProgress } from "@/components/goals/goals-panel";
import { useState } from "react";
import { ArchiveStamps, type DayMark } from "./archive-stamps";
import { db, now } from "@/lib/db";
import { saveJournalEntry } from "@/lib/sync/mutate-synced";

import { logError } from "@/lib/error-utils";
import { Heart } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { JournalEntry, Memory } from "@/lib/db/types";
import JournalArchivePhotoGrid from "@/components/journal/journal-archive-photos";
import JournalEditedNote from "@/components/journal/journal-edited-note";
import {
  JournalEntryClip,
  JournalEntryPlaces,
} from "@/components/journal/journal-entry-media";
import { Button } from "@/components/ui/button";
import { GoalMilestoneBanner } from "@/components/goals/goal-milestones";
import { normalizeJournalLocationRoute } from "@/lib/journal";
import { rememberJournalJumpDate } from "@/lib/journal/archive";
import type { RevisionSummary } from "@/lib/journal/revisions";
import { getActiveLocaleTag } from "@/lib/i18n";
import { formatWeekdayShortDate, fromDateString } from "@/lib/time-utils";

/** Photos shown before the rest fold into a "+N" tile; the rail is narrow. */
const READER_PHOTO_PREVIEW = 8;

interface JournalReaderProps {
  /** The day being read; null until one is chosen. */
  extra?: DayMark;
  onEdit: (date: string) => void;
  onChanged: () => Promise<void>;
  date: string | null;
  /** That day's entry among the days in view, or null if none is. */
  entry: JournalEntry | null;
  /** Memories remembered on that day, which stand beneath its entry. */
  memories: readonly Memory[];
  renderMemory: (memory: Memory) => ReactNode;
  revisions?: RevisionSummary;
  onOpenVersions: (entryDate: string) => void;
}

/**
 * The context rail of the Journal at `lg`: one day, read at full size beside
 * the list that chose it. It is the editorial register throughout: the day's
 * own words in serif with room around them.
 */
export default function JournalReader({
  extra,
  onEdit,
  onChanged,
  date,
  entry,
  memories,
  renderMemory,
  revisions,
  onOpenVersions,
}: JournalReaderProps) {
  const { t } = useTranslation("journal");
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  async function favorite(row: JournalEntry) {
    setSaving(true);
    setFailed(false);
    try {
      const fresh = await db.journalEntries.get(row.id);
      if (fresh && !fresh.deleted_at)
        await saveJournalEntry(
          { ...fresh, is_bookmarked: !fresh.is_bookmarked, updated_at: now() },
          fresh.updated_at
        );
      await onChanged();
    } catch (error) {
      logError("Could not update journal favorite", error);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  const openDay = (target: string) => {
    rememberJournalJumpDate(target);
    navigate("/");
  };

  if (!date) {
    return (
      <p className="rounded-2xl border border-dashed border-border p-5 text-sm text-muted-foreground">
        {t("reader.hint")}
      </p>
    );
  }

  const day = fromDateString(date);
  const longDate = day.toLocaleDateString(getActiveLocaleTag(), {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (!entry && memories.length > 0) {
    return (
      <div className="space-y-6">
        <h2 className="px-3 pt-2 text-center text-[0.75rem] font-medium uppercase tracking-[0.12em] text-muted-foreground">
          {longDate}
        </h2>
        {memories.map(renderMemory)}
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="flex flex-col items-center space-y-4 px-3 py-8 text-center">
        <p className="font-display text-[1.0625rem] italic leading-relaxed text-muted-foreground">
          {t("archive.calendar.noEntry", {
            date: `${formatWeekdayShortDate(day)} ${day.getFullYear()}`,
          })}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 rounded-full px-3.5"
          onClick={() => openDay(date)}
        >
          {t("archive.calendar.openDay")}
        </Button>
      </div>
    );
  }

  const locations = normalizeJournalLocationRoute(
    entry.location ?? { locations: [] }
  ).locations;
  const text = entry.text_content?.trim();
  const photoPaths = entry.photo_paths ?? [];

  return (
    <div className="space-y-8">
      <article
        aria-label={t("reader.label", { date: longDate })}
        className="archive-story"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase leading-normal tracking-[0.13em] text-primary">
              {day.toLocaleDateString(getActiveLocaleTag(), {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </p>
            <JournalEntryPlaces
              locations={locations}
              className="story-places"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2.5 text-primary">
            <Button
              variant="ghost"
              className="h-11 px-0 font-semibold"
              onClick={() => {
                onEdit(date);
              }}
            >
              {t("editShort")}
            </Button>
            <Button
              variant="ghost"
              className="size-11 p-0"
              aria-label={
                entry.is_bookmarked ? t("removeBookmark") : t("bookmarkDay")
              }
              aria-pressed={!!entry.is_bookmarked}
              disabled={saving}
              onClick={() => void favorite(entry)}
            >
              <Heart
                aria-hidden
                className={
                  entry.is_bookmarked
                    ? "size-5 fill-terracotta-text text-terracotta-text"
                    : "size-5"
                }
              />
            </Button>
          </div>
        </div>
        {failed && <p role="alert">{t("archive.bookmarkError")}</p>}
        <GoalMilestoneBanner dateStr={date} compact />
        <ArchiveStamps entry={entry} extra={extra} />
        <div className="story-page">
          <strong>
            {entry.day_emoji?.trim() && (
              <>
                <span className="journal-emoji">{entry.day_emoji}</span>{" "}
              </>
            )}
            {entry.title?.trim() || t("untitled")}
          </strong>
          {text && <span>{text}</span>}
        </div>
        <div className="record-media">
          <JournalEntryClip entry={entry} />
          <JournalArchivePhotoGrid
            photoPaths={photoPaths}
            layout="strip"
            previewLimit={READER_PHOTO_PREVIEW}
          />
        </div>
        <JournalGoalProgress key={date} date={date} />
        {revisions && (
          <JournalEditedNote
            summary={revisions}
            onOpen={() => onOpenVersions(entry.entry_date)}
          />
        )}
        <Button
          variant="secondary"
          className="mt-5 h-12 w-full rounded-full bg-sage px-5 font-semibold text-primary"
          onClick={() => openDay(date)}
        >
          {t("reader.openDay")}
        </Button>
      </article>
      {memories.map(renderMemory)}
    </div>
  );
}
