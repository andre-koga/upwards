import { Heart, MapPin, Video } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CSSProperties } from "react";
import type { JournalEntry } from "@/lib/db/types";
import { normalizeJournalLocationRoute } from "@/lib/journal";
import { fromDateString } from "@/lib/time-utils";
import { getActiveLocaleTag } from "@/lib/i18n";
import JournalArchivePhotoGrid from "./journal-archive-photos";
import JournalEditedNote from "./journal-edited-note";
import type { RevisionSummary } from "@/lib/journal/revisions";
import { ArchiveStamps, type DayMark } from "./archive-stamps";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  entry: JournalEntry;
  extra?: DayMark;
  clipEnabled: boolean;
  highlighted?: boolean;
  revisions?: RevisionSummary;
  onOpenVersions: (date: string) => void;
  onSelect: (date: string) => void;
  selected: boolean;
}

export default function JournalArchiveEntry({
  entry,
  extra,
  clipEnabled,
  highlighted,
  revisions,
  onOpenVersions,
  onSelect,
  selected,
}: Props) {
  const { t } = useTranslation("journal");
  const date = fromDateString(entry.entry_date);
  const photos = entry.photo_paths ?? [];
  const places = normalizeJournalLocationRoute(
    entry.location ?? { locations: [] }
  ).locations;
  const favorite = entry.is_bookmarked;
  const tilt = (((Date.parse(entry.entry_date) / 86400000) % 5) - 2) * 0.55;
  const choose = () => onSelect(entry.entry_date);
  return (
    <article
      data-journal-entry-date={entry.entry_date}
      className={cn(
        "entry",
        favorite && "is-favorite",
        highlighted && "ring-2 ring-primary/40"
      )}
      style={
        {
          "--card-tilt": tilt.toFixed(2) + "deg",
          "--photo-tilt": (tilt * 1.4).toFixed(2) + "deg",
        } as CSSProperties
      }
    >
      <Button
        variant="bare"
        onClick={choose}
        aria-pressed={selected}
        className="record-select"
      >
        <span>
          {favorite && (
            <span
              className="fav-heart"
              role="img"
              aria-label={t("bookmarkDay")}
            >
              <Heart aria-hidden />
            </span>
          )}
          {date.getDate()}
          <small>
            {date.toLocaleDateString(getActiveLocaleTag(), {
              weekday: "short",
            })}
          </small>
          <ArchiveStamps entry={entry} extra={extra} compact />
        </span>
        <span className="entry-copy">
          <strong>
            {entry.day_emoji?.trim() && (
              <>
                <span className="journal-emoji">{entry.day_emoji}</span>{" "}
              </>
            )}
            {entry.title?.trim() || t("untitled")}
          </strong>
          {entry.text_content?.trim() && <span>{entry.text_content}</span>}
          {places.length > 0 && (
            <small>
              <MapPin className="size-[15px]" aria-hidden />
              {places.map((p) => p.displayName).join(" → ")}
            </small>
          )}
        </span>
      </Button>
      {photos.length > 0 ? (
        <div className="print">
          <JournalArchivePhotoGrid
            layout="strip"
            previewLimit={1}
            photoPaths={photos.slice(0, 1)}
          />
        </div>
      ) : clipEnabled && (entry.video_path || entry.video_thumbnail) ? (
        <Button
          variant="bare"
          className="print"
          onClick={choose}
          aria-label={t("archive.openVideo")}
        >
          {entry.video_thumbnail ? (
            <img alt="" src={entry.video_thumbnail} />
          ) : (
            <Video aria-hidden />
          )}
        </Button>
      ) : null}
      {revisions && (
        <div className="col-start-2">
          <JournalEditedNote
            summary={revisions}
            onOpen={() => onOpenVersions(entry.entry_date)}
          />
        </div>
      )}
    </article>
  );
}
