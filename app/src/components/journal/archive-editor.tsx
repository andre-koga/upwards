import { useMemo, useState } from "react";
import { useAuth } from "@/lib/use-auth";
import { useAccountSettings } from "@/lib/use-account-settings";
import { fromDateString } from "@/lib/time-utils";
import {
  normalizeJournalLocationRoute,
  serializeJournalLocationRoute,
} from "@/lib/journal";
import type { JournalEntry } from "@/lib/db/types";
import { useJournalEntry } from "./hooks/use-journal-entry";
import JournalEditDialog from "./journal-edit-dialog";
import JournalLocationsDialog from "./journal-locations-dialog";

export default function ArchiveEditor({
  date,
  entry,
  close,
  refresh,
}: {
  date: string;
  entry?: JournalEntry;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const day = useMemo(() => fromDateString(date), [date]);
  const { saveJournalEntry } = useJournalEntry(day);
  const [route, setRoute] = useState(() =>
    normalizeJournalLocationRoute(entry?.location ?? { locations: [] })
  );
  const [places, setPlaces] = useState(false);
  const { isSupabaseConfigured, isAuthed } = useAuth();
  const clipEnabled = useAccountSettings().dailyClip === true;
  return (
    <>
      <JournalEditDialog
        open
        entryDate={date}
        initialEmoji={entry?.day_emoji ?? ""}
        initialTitle={entry?.title ?? ""}
        initialText={entry?.text_content ?? ""}
        initialVideoPath={entry?.video_path ?? ""}
        initialPhotoPaths={entry?.photo_paths ?? []}
        placeNames={route.locations.map((p) => p.displayName)}
        onEditPlaces={() => setPlaces(true)}
        canUploadVideo={isSupabaseConfigured && isAuthed}
        clipEnabled={clipEnabled}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        onSave={async (values) => {
          const saved = await saveJournalEntry({
            day_emoji: values.emoji || null,
            title: values.title || null,
            text_content: values.text || null,
            photo_paths: values.photoPaths.length ? values.photoPaths : null,
            video_path: values.videoPath || null,
            video_thumbnail:
              values.videoPath === entry?.video_path
                ? entry.video_thumbnail
                : null,
            location: serializeJournalLocationRoute(route),
            is_bookmarked: entry?.is_bookmarked ?? false,
          });
          if (saved) await refresh();
          return saved;
        }}
      />
      <JournalLocationsDialog
        open={places}
        onOpenChange={setPlaces}
        route={route}
        onSave={setRoute}
      />
    </>
  );
}
