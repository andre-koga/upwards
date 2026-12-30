import { describe, expect, it } from "vitest";
import type { JournalEntry, LocationData } from "@/lib/db/types";
import { collapseRedundantJournalDays } from "./duplicate-days";

const location: LocationData = {
  displayName: "Nazaré Paulista",
  city: "Nazaré Paulista",
  state: "São Paulo",
  country: "Brazil",
  countryCode: "BR",
  lat: -23.2,
  lon: -46.4,
};
const date = "2026-12-29";
function row(id: string, extra: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id,
    entry_date: date,
    title: null,
    text_content: null,
    day_emoji: null,
    is_bookmarked: null,
    video_path: null,
    video_thumbnail: null,
    photo_paths: null,
    location: { locations: [location] },
    created_at: date,
    updated_at: date,
    synced_at: null,
    deleted_at: null,
    ...extra,
  };
}

describe("redundant local journal days", () => {
  it("retains the written day instead of a newer location-only duplicate", () => {
    const actual = row("written", {
      title: "Trip",
      text_content: "A day",
      photo_paths: ["a.jpg"],
    });
    const duplicate = row("automatic", { updated_at: "2026-12-30" });
    const original = [duplicate, actual];
    expect(collapseRedundantJournalDays(original)).toEqual([actual]);
    expect(original).toEqual([duplicate, actual]); // no record mutation
  });
  it("retains genuinely different data, even on the same date", () => {
    const actual = row("written", { text_content: "A day" });
    const alternatives = [
      row("mood", { day_emoji: "🙂" }),
      row("other", { text_content: "Another version" }),
      row("photo", { photo_paths: ["b.jpg"] }),
      row("clip", { video_path: "b.mp4" }),
      row("star", { is_bookmarked: true }),
      row("place", {
        location: {
          locations: [
            { ...location, city: "Another city", displayName: "Another city" },
          ],
        },
      }),
      row("tomorrow", { entry_date: "2026-12-30" }),
    ];
    expect(collapseRedundantJournalDays([actual, ...alternatives])).toEqual([
      actual,
      ...alternatives,
    ]);
  });
  it("keeps one equivalent location-only record deterministically", () => {
    const a = row("a"),
      b = row("b");
    expect(collapseRedundantJournalDays([a, b])).toEqual([b]);
    expect(collapseRedundantJournalDays([b, a])).toEqual([b]);
  });
});
