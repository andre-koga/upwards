import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { JournalEntry } from "@/lib/db/types";
import JournalArchiveEntry from "./journal-archive-entry";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/lib/i18n", () => ({ getActiveLocaleTag: () => "en-US" }));
vi.mock("./archive-stamps", () => ({ ArchiveStamps: () => null }));
vi.mock("./journal-edited-note", () => ({ default: () => null }));
vi.mock("./journal-entry-media", () => ({
  JournalEntryClip: () => <div data-test="clip" />,
}));
vi.mock("./journal-archive-photos", () => ({
  default: ({
    photoPaths,
    layout,
  }: {
    photoPaths: string[];
    layout: string;
  }) => (
    <div
      data-test="photos"
      data-layout={layout}
      data-paths={photoPaths.join(",")}
    />
  ),
}));

const entry: JournalEntry = {
  id: "day",
  entry_date: "2026-12-31",
  title: "A slower morning",
  text_content: "The first paragraph.\n\nThe second paragraph.",
  day_emoji: null,
  is_bookmarked: true,
  video_path: "clip.mp4",
  video_thumbnail: null,
  photo_paths: ["a", "b", "c", "d"],
  location: null,
  created_at: "2026-12-31T00:00:00Z",
  updated_at: "2026-12-31T00:00:00Z",
  synced_at: null,
  deleted_at: null,
};

function render(patch: Partial<JournalEntry> = {}, clipEnabled = true) {
  return renderToStaticMarkup(
    <JournalArchiveEntry
      entry={{ ...entry, ...patch }}
      clipEnabled={clipEnabled}
      onOpenVersions={vi.fn()}
      onSelect={vi.fn()}
      selected={false}
    />
  );
}

describe("journal archive entry", () => {
  it("keeps full text and both kinds of media, with all photos in the viewer", () => {
    const html = render();
    expect(html).toContain("entry is-favorite");
    expect(html).toContain("The first paragraph.\n\nThe second paragraph.");
    expect(html).toContain("archive-entry-media has-clip");
    expect(html).toContain('data-test="clip"');
    expect(html).toContain('data-layout="banner"');
    expect(html).toContain('data-paths="a,b,c,d"');
  });

  it("keeps photos when the clip preference is off", () => {
    const html = render({}, false);
    expect(html).toContain('data-test="photos"');
    expect(html).not.toContain('data-test="clip"');
    expect(html).not.toContain("has-clip");
  });

  it("does not reserve a media row for a text-only day", () => {
    const html = render({ photo_paths: [], video_path: null });
    expect(html).not.toContain("archive-entry-media");
  });

  it("renders a clip-only day with no empty photo grid", () => {
    const html = render({ photo_paths: [] });
    expect(html).toContain('data-test="clip"');
    expect(html).not.toContain('data-test="photos"');
  });
});
