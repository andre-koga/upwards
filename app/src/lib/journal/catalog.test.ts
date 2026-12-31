import { describe, expect, it } from "vitest";
import { catalog, fold, matchesText, tagsIn } from "./catalog";

describe("journal catalog", () => {
  it("combines spellings, counts each record once and excludes trash", () => {
    expect(
      catalog([
        { title: "#Café", text_content: "#CAFE @João" },
        { time_label: "#cafe" },
        { deleted_at: "x", text_content: "#hidden" },
      ])
    ).toEqual([
      { tag: "#Café", count: 2 },
      { tag: "@João", count: 1 },
    ]);
  });
  it("leaves emails alone and recognizes Japanese labels", () => {
    expect(tagsIn("me@example.com #日本語 @みどり #big-trip")).toEqual([
      "#日本語",
      "@みどり",
      "#big-trip",
    ]);
    expect(fold("が")).not.toEqual(fold("か"));
  });
  it("matches complete tags and partial words across accents", () => {
    expect(
      matchesText("São Paulo @João #Climbing", "sao @joao #climbing")
    ).toBe(true);
    expect(matchesText("@annette #running", "@ann")).toBe(false);
    expect(matchesText("@annette #running", "#run")).toBe(false);
    expect(matchesText("@annette #running", "run")).toBe(true);
  });
});
