import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCurrentGoalBranches,
  getGoalHistory,
  countActiveGoals,
  deleteGoalItem,
  getGoalLineage,
  getGoalsAchievedOn,
  saveGoalItem,
  toggleGoalDone,
  toggleGoalFocus,
} from "./goals-store";
import { todayDateString } from "@/lib/time-utils";

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

describe("goals-store", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createMemoryStorage());
  });

  it("allows more than two active goals at every horizon", () => {
    for (const period of ["long", "2027", "2027-02"]) {
      const created = Array.from({ length: 10 }, (_, i) =>
        saveGoalItem({ period, name: `Goal ${i}` })
      );
      expect(created.every(Boolean)).toBe(true);
      expect(
        countActiveGoals(
          created.filter((g) => g !== null),
          period
        )
      ).toBe(10);
    }
  });

  it("nests current goals under valid parents, preserves standalone goals and separates history", () => {
    const dream = saveGoalItem({ period: "long", name: "Dream" })!;
    const year = saveGoalItem({
      period: "2027",
      name: "Year",
      parentId: dream.id,
    })!;
    const month = saveGoalItem({
      period: "2027-02",
      name: "Month",
      parentId: year.id,
    })!;
    const old = saveGoalItem({ period: "2026-12", name: "Old" })!;
    const future = saveGoalItem({ period: "2027-03", name: "Upcoming" })!;
    const standalone = saveGoalItem({ period: "2027-02", name: "Standalone" })!;
    const completed = toggleGoalDone(dream.id)!;
    const all = [completed, year, month, old, future, standalone];
    const branches = getCurrentGoalBranches(all, "2027-02");
    expect(branches.map((b) => b.goal.id)).toEqual([dream.id, standalone.id]);
    expect(branches[0].children[0].children[0].goal.id).toBe(month.id);
    expect(getGoalHistory(all, "month", "2027-02").map((g) => g.id)).toEqual([
      future.id,
      old.id,
    ]);
    expect(getGoalHistory(all, "long", "2027-02")).toEqual([completed]);
    expect(getGoalHistory(all, "year", "2027-02")).toEqual([]);
  });

  it("tracks completedOn date, parent lineage and cleans up child links on delete", () => {
    const dream = saveGoalItem({
      period: "long",
      name: "Spend a summer in Kyoto",
    })!;
    const year = saveGoalItem({
      period: "2027",
      name: "Have a conversation in Japanese",
      parentId: dream.id,
    })!;
    const month = saveGoalItem({
      period: "2027-02",
      name: "Finish my first book",
      parentId: year.id,
    })!;

    expect(getGoalLineage([dream, year, month], month)).toEqual([
      "Have a conversation in Japanese",
      "Spend a summer in Kyoto",
    ]);

    const done = toggleGoalDone(month.id)!;
    expect(done.completedOn).toBe(todayDateString());
    expect(getGoalsAchievedOn([dream, year, done], todayDateString())).toEqual([
      done,
    ]);

    deleteGoalItem(year.id);
    const remaining = JSON.parse(
      localStorage.getItem("upwards-goals-v1") ?? "{}"
    ) as { goals: Array<{ id: string; parentId?: string | null }> };
    expect(remaining.goals.find((g) => g.id === month.id)?.parentId).toBeNull();
    expect(countActiveGoals(remaining.goals, "2027")).toBe(0);
  });

  it("only allows focus on active monthly goals", () => {
    const dream = saveGoalItem({ period: "long", name: "Write a novel" })!;
    const year = saveGoalItem({ period: "2027", name: "Finish first draft" })!;
    const month = saveGoalItem({ period: "2027-02", name: "Draft chapter 1" })!;

    toggleGoalFocus(dream.id);
    toggleGoalFocus(year.id);
    let stored = JSON.parse(
      localStorage.getItem("upwards-goals-v1") ?? "{}"
    ) as { focusId: string | null };
    expect(stored.focusId).toBeNull();

    toggleGoalFocus(month.id);
    stored = JSON.parse(localStorage.getItem("upwards-goals-v1") ?? "{}") as {
      focusId: string | null;
    };
    expect(stored.focusId).toBe(month.id);
  });
});
