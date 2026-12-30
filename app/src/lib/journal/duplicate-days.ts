import type { JournalEntry } from "@/lib/db/types";
import { isSameJournalPlace, normalizeJournalLocationRoute } from "./utils";

function hasAuthoredContent(entry: JournalEntry) {
  return Boolean(
    entry.title?.trim() ||
    entry.text_content?.trim() ||
    entry.day_emoji?.trim() ||
    entry.is_bookmarked ||
    entry.video_path?.trim() ||
    entry.video_thumbnail ||
    entry.photo_paths?.length
  );
}

function places(entry: JournalEntry) {
  return normalizeJournalLocationRoute(entry.location ?? { locations: [] })
    .locations;
}

/** A location-only row contributes no new journal content when the other
 * entry already includes all its places. Never discard a mood, bookmark,
 * words, attachment or distinct place. This is a read projection, not a
 * mutation: pending edits, conflicts and originals remain in the database. */
export function isRedundantLocationEntry(
  candidate: JournalEntry,
  other: JournalEntry
) {
  if (
    candidate.id === other.id ||
    candidate.entry_date !== other.entry_date ||
    candidate.deleted_at ||
    other.deleted_at ||
    hasAuthoredContent(candidate)
  )
    return false;
  const candidatePlaces = places(candidate);
  const otherPlaces = places(other);
  return (
    candidatePlaces.length > 0 &&
    candidatePlaces.every((place) =>
      otherPlaces.some((existing) => isSameJournalPlace(place, existing))
    )
  );
}

export function collapseRedundantJournalDays(
  entries: readonly JournalEntry[]
): JournalEntry[] {
  const days = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    if (entry.deleted_at) continue;
    const day = days.get(entry.entry_date) ?? [];
    day.push(entry);
    days.set(entry.entry_date, day);
  }
  const visible = new Set<string>();
  for (const day of days.values()) {
    const kept: JournalEntry[] = [];
    // Prefer authored entries, then more complete place records, then newer
    // ones. Only suppress a row when a retained row covers it.
    day.sort(
      (a, b) =>
        Number(hasAuthoredContent(b)) - Number(hasAuthoredContent(a)) ||
        places(b).length - places(a).length ||
        b.updated_at.localeCompare(a.updated_at) ||
        b.id.localeCompare(a.id)
    );
    for (const entry of day) {
      if (kept.some((other) => isRedundantLocationEntry(entry, other)))
        continue;
      kept.push(entry);
      visible.add(entry.id);
    }
  }
  return entries.filter((entry) => !entry.deleted_at && visible.has(entry.id));
}
