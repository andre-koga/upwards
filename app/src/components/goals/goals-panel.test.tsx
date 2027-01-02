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
vi.mock("@/lib/goals/goal-activity", () => ({
  loadLinkableActivities: async () => [],
  loadGoalProgressDays: async () => [],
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
    expect(html).toContain("goals.viewGoal");
  });
  it("keeps a completed focus visible and prompts choosing the next goal", () => {
    state.goals = [{ id: "a", period: month, name: "Read more", done: true }];
    state.focusId = "a";
    const html = render();
    expect(html).toContain("goals.goalReached");
    expect(html).toContain("goals.chooseNext");
    expect(html).toContain("goals.allComplete");
  });
  it("does not display a stale focus from a different month", () => {
    state.goals = [{ id: "a", period: "2000-01", name: "Old focus" }];
    state.focusId = "a";
    const html = render();
    expect(html).toContain("goals.chooseGoal");
    expect(html).not.toContain("Old focus");
  });
});
