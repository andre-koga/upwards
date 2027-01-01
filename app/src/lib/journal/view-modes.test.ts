import { describe, expect, it } from "vitest";
import type { JournalEntry, Memory } from "@/lib/db/types";
import { buildGalleryMonths, parseJournalView } from "./view-modes";

function entry(date: string, over: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: date,
    entry_date: date,
    title: null,
    text_content: null,
    day_emoji: null,
    is_bookmarked: null,
    video_path: null,
    video_thumbnail: null,
    photo_paths: null,
    location: null,
    created_at: `${date}T00:00:00.000Z`,
    updated_at: `${date}T00:00:00.000Z`,
    synced_at: null,
    deleted_at: null,
    ...over,
  };
}

describe("parseJournalView", () => {
  it("accepts the journal views and falls back to the feed", () => {
    expect(parseJournalView("memories")).toBe("memories");
    expect(parseJournalView("calendar")).toBe("calendar");
    expect(parseJournalView("map")).toBe("map");
    expect(parseJournalView("gallery")).toBe("gallery");
    expect(parseJournalView("feed")).toBe("feed");
    expect(parseJournalView(null)).toBe("feed");
    expect(parseJournalView("timeline")).toBe("feed");
    expect(parseJournalView("")).toBe("feed");
  });
});

function memory(id: string, over: Partial<Memory> = {}): Memory {
  return {
    id,
    text_content: "A moment",
    photo_paths: null,
    time_label: null,
    created_at: "2026-10-12T12:00:00.000Z",
    updated_at: "2026-10-12T12:00:00.000Z",
    synced_at: null,
    deleted_at: null,
    ...over,
  };
}

describe("buildGalleryMonths", () => {
  const photos = { includeVideo: false };

  it("groups photos by month, newest first, keeping each day's order", () => {
    const months = buildGalleryMonths(
      [
        entry("2026-09-30", { photo_paths: ["a.jpg"] }),
        entry("2026-10-12", { photo_paths: ["b1.jpg", "b2.jpg"] }),
        entry("2026-10-03", { photo_paths: ["c.jpg"] }),
      ],
      [],
      photos
    );

    expect(months.map((m) => m.key)).toEqual(["2026-10", "2026-09"]);
    expect(months[0]).toMatchObject({ year: 2026, month: 10 });
    expect(months[0].items.map((i) => i.path)).toEqual([
      "b1.jpg",
      "b2.jpg",
      "c.jpg",
    ]);
    expect(months[1].items.map((i) => i.path)).toEqual(["a.jpg"]);
  });

  it("skips days with no media and trashed days", () => {
    const months = buildGalleryMonths(
      [
        entry("2026-10-12", { title: "Words only" }),
        entry("2026-10-11", {
          photo_paths: ["gone.jpg"],
          deleted_at: "2026-10-12T00:00:00.000Z",
        }),
        entry("2026-10-10", { photo_paths: ["  ", "kept.jpg"] }),
      ],
      [],
      photos
    );
    expect(months).toHaveLength(1);
    expect(months[0].items.map((i) => i.path)).toEqual(["kept.jpg"]);
  });

  it("includes clips only when the daily clip is on, ahead of the day's photos", () => {
    const entries = [
      entry("2026-10-12", {
        photo_paths: ["p.jpg"],
        video_path: "u/clip.mp4",
        video_thumbnail: "data:image/jpeg;base64,xx",
      }),
    ];

    const withClips = buildGalleryMonths(entries, [], { includeVideo: true });
    expect(withClips[0].items.map((i) => i.kind)).toEqual(["video", "photo"]);
    expect(withClips[0].items[0]).toMatchObject({
      path: "u/clip.mp4",
      poster: "data:image/jpeg;base64,xx",
    });

    const without = buildGalleryMonths(entries, [], photos);
    expect(without[0].items.map((i) => i.kind)).toEqual(["photo"]);
  });

  it("gives every item a distinct key, even for a repeated photo on two days", () => {
    const months = buildGalleryMonths(
      [
        entry("2026-10-12", { photo_paths: ["same.jpg"] }),
        entry("2026-10-11", { photo_paths: ["same.jpg"] }),
      ],
      [],
      photos
    );
    const keys = months.flatMap((m) => m.items.map((i) => i.key));
    expect(new Set(keys).size).toBe(2);
  });

  it("returns nothing for an empty record", () => {
    expect(buildGalleryMonths([], [], { includeVideo: true })).toEqual([]);
  });

  describe("with memories", () => {
    it("puts a memory's photos on the day it was remembered, after that day's own", () => {
      const months = buildGalleryMonths(
        [entry("2026-10-12", { photo_paths: ["day.jpg"] })],
        [memory("m", { photo_paths: ["mem.jpg"] })],
        photos
      );
      expect(months).toHaveLength(1);
      expect(months[0].items.map((i) => i.path)).toEqual([
        "day.jpg",
        "mem.jpg",
      ]);
      expect(months[0].items[1]).toMatchObject({
        memoryId: "m",
        entryDate: "2026-10-12",
      });
    });

    it("gives a memory-only day its month, ignoring the label's year", () => {
      const months = buildGalleryMonths(
        [entry("2026-10-12", { photo_paths: ["day.jpg"] })],
        [
          memory("m", {
            photo_paths: ["mem.jpg"],
            time_label: "Summer 2019",
            created_at: "2026-08-20T12:00:00.000Z",
          }),
        ],
        photos
      );
      expect(months.map((m) => m.key)).toEqual(["2026-10", "2026-08"]);
      expect(months[1].items[0]).toMatchObject({
        memoryId: "m",
        caption: "Summer 2019",
      });
    });

    it("lists a day's memories latest first, and skips ones without photos or trashed", () => {
      const months = buildGalleryMonths(
        [],
        [
          memory("early", {
            photo_paths: ["e.jpg"],
            created_at: "2026-10-12T08:00:00.000Z",
          }),
          memory("late", {
            photo_paths: ["l.jpg"],
            created_at: "2026-10-12T20:00:00.000Z",
          }),
          memory("none"),
          memory("gone", {
            photo_paths: ["x.jpg"],
            deleted_at: "2026-10-13T00:00:00.000Z",
          }),
        ],
        photos
      );
      expect(months[0].items.map((i) => i.path)).toEqual(["l.jpg", "e.jpg"]);
    });
  });
});
