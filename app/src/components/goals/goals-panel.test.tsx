import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GoalsPanel } from "./goals-panel";
import { todayDateString } from "@/lib/time-utils";
import type { GoalItem } from "@/lib/goals/goals-store";

const state = vi.hoisted(() => ({
  goals: [] as GoalItem[],
  focusId: null as string | null,
  welcomedPeriods: [] as string[],
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/lib/i18n", () => ({ getActiveLocaleTag: () => "en-US" }));
vi.mock("@/lib/goals/goals-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/goals/goals-store")>()),
  useGoalsState: () => state,
}));
vi.mock("@/components/goals/goal-milestones", () => ({
  GoalCelebrationDialog: () => null,
}));
vi.mock("@/lib/journal/archive", () => ({ rememberJournalJumpDate: () => {} }));

const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <GoalsPanel />
    </MemoryRouter>
  );
const month = todayDateString().slice(0, 7);
describe("You goal horizons", () => {
  beforeEach(() => {
    state.goals = [];
    state.focusId = null;
    state.welcomedPeriods = [month];
  });
  it("shows the chosen active goal in the focus hero", () => {
    state.goals = [{ id: "a", period: month, name: "Read more" }];
    state.focusId = "a";
    const html = render();
    expect(html).toContain("goals.inFocus");
    expect(html).toContain("Read more");
    expect(html.match(/<strong>Read more<\/strong>/g)).toHaveLength(1);
    expect(html).not.toContain("monthly-goal-row");
  });
  it("shows completed flowers once without a duplicate focus", () => {
    state.goals = [
      {
        id: "a",
        period: month,
        name: "Read",
        done: true,
        details: "<b>Book</b>",
      },
    ];
    state.focusId = "a";
    const html = render();
    expect(html).not.toContain("featured-goal");
    expect(html).toContain("monthly-goal-row is-done");
    expect(html).toContain("&lt;b&gt;Book&lt;/b&gt;");
  });
  it("defaults to Month and keeps the calendar closed", () => {
    state.goals = [
      { id: "l", period: "long", name: "Dream goal" },
      { id: "y", period: month.slice(0, 4), name: "Year goal" },
      { id: "m", period: month, name: "Month goal" },
      { id: "p", period: "2000-01", name: "Past goal" },
    ];
    const html = render();
    expect(html).toContain("Month goal");
    expect(html).toContain("garden.pickMonth");
    expect(html).toContain("garden.dreams");
    expect(html).not.toMatch(
      /Dream goal|Year goal|Past goal|goal-branches|progressbar|role="dialog"/
    );
    expect(html.match(/aria-label="goals.addFor"/g)).toHaveLength(1);
  });
});

it("uses six unique species per horizon with distinct earned stages", async () => {
  const { plants, stages, plantArt } = await import("./plants.js");
  expect(new Set(Object.values(plants).flat()).size).toBe(18);
  expect(stages).toEqual({ month: 1, year: 6, long: 12 });
  for (const tier of Object.keys(stages) as Array<keyof typeof stages>) {
    expect(plants[tier]).toHaveLength(6);
    for (const name of plants[tier]) {
      const frames = new Set(
        Array.from({ length: stages[tier] + 1 }, (_, i) =>
          plantArt(name, i).replace(/^<svg[^>]*>/, "")
        )
      );
      expect(frames.size).toBe(stages[tier] + 1);
    }
  }
});
