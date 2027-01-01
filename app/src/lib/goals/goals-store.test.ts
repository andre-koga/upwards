import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_GOAL_LIMIT,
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

  it("caps active goals at two per horizon and allows more once one is completed", () => {
    const first = saveGoalItem({ period: "2027-02", name: "Read 20 pages" });
    const second = saveGoalItem({ period: "2027-02", name: "Walk daily" });
    const third = saveGoalItem({ period: "2027-02", name: "Learn piano" });

    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(third).toBeNull();
    expect(ACTIVE_GOAL_LIMIT).toBe(2);

    toggleGoalDone(first!.id);
    const replacement = saveGoalItem({
      period: "2027-02",
      name: "Learn piano",
    });
    expect(replacement).not.toBeNull();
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
