import "fake-indexeddb/auto";
import { db } from "@/lib/db";
import { collapseDuplicatePendingProjectionUpserts } from "@/lib/sync/pending-operations";
import { mergeGoalSnapshot } from "@/lib/sync/goal-snapshot";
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
  toggleConnection,
  contributions,
  type GoalItem,
  readGoalsState,
  migrateLegacyGoals,
  markPeriodWelcomed,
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

vi.mock("@/lib/supabase", () => ({
  getQueueAccountId: () => "account-a",
  getCachedUserId: () => "account-a",
  supabase: null,
}));

describe("goals-store", () => {
  beforeEach(async () => {
    vi.stubGlobal("localStorage", createMemoryStorage());
    await db.goalRecords.clear();
    await db.syncPendingOperations.clear();
    await db.syncIssues.clear();
  });

  it("allows more than two active goals at every horizon", async () => {
    for (const period of ["long", "2027", "2027-02"]) {
      const created = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          saveGoalItem({ period, name: `Goal ${i}` })
        )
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

  it("nests current goals under valid parents, preserves standalone goals and separates history", async () => {
    const dream = (await saveGoalItem({ period: "long", name: "Dream" }))!;
    const year = (await saveGoalItem({
      period: "2027",
      name: "Year",
      parentId: dream.id,
    }))!;
    const month = (await saveGoalItem({
      period: "2027-02",
      name: "Month",
      parentId: year.id,
    }))!;
    const old = (await saveGoalItem({ period: "2026-12", name: "Old" }))!;
    const future = (await saveGoalItem({
      period: "2027-03",
      name: "Upcoming",
    }))!;
    const standalone = (await saveGoalItem({
      period: "2027-02",
      name: "Standalone",
    }))!;
    const completed = (await toggleGoalDone(dream.id))!;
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

  it("tracks completedOn date, parent lineage and cleans up child links on delete", async () => {
    const dream = (await saveGoalItem({
      period: "long",
      name: "Spend a summer in Kyoto",
    }))!;
    const year = (await saveGoalItem({
      period: "2027",
      name: "Have a conversation in Japanese",
      parentId: dream.id,
    }))!;
    const month = (await saveGoalItem({
      period: "2027-02",
      name: "Finish my first book",
      parentId: year.id,
    }))!;

    expect(getGoalLineage([dream, year, month], month)).toEqual([
      "Have a conversation in Japanese",
      "Spend a summer in Kyoto",
    ]);

    const done = (await toggleGoalDone(month.id))!;
    expect(done.completedOn).toBe(todayDateString());
    expect(getGoalsAchievedOn([dream, year, done], todayDateString())).toEqual([
      done,
    ]);

    await deleteGoalItem(year.id);
    const remaining = await readGoalsState();
    expect(remaining.goals.find((g) => g.id === month.id)?.parentId).toBeNull();
    expect(countActiveGoals(remaining.goals, "2027")).toBe(0);
  });

  it("only allows focus on active monthly goals", async () => {
    const dream = (await saveGoalItem({
      period: "long",
      name: "Write a novel",
    }))!;
    const year = (await saveGoalItem({
      period: "2027",
      name: "Finish first draft",
    }))!;
    const month = (await saveGoalItem({
      period: "2027-02",
      name: "Draft chapter 1",
    }))!;

    await toggleGoalFocus(dream.id);
    await toggleGoalFocus(year.id);
    let stored = await readGoalsState();
    expect(stored.focusId).toBeNull();

    await toggleGoalFocus(month.id);
    stored = await readGoalsState();
    expect(stored.focusId).toBe(month.id);
  });
  it("keeps plant and notes, counts a completed goal once per valid target, and undoes links", async () => {
    const save = async (period: string, name: string) =>
      (await saveGoalItem({ period, name }))!;
    const m = await save("2026-12", "Read"),
      a = await save("2026", "Study"),
      b = await save("2026", "Language"),
      wrong = await save("2025", "Past"),
      dream = await save("long", "Travel");
    const read = async (): Promise<GoalItem[]> =>
      (await readGoalsState()).goals;
    const count = async (g: GoalItem) => contributions(await read(), g).length;
    await toggleConnection(m.id, a.id);
    expect(
      (await read()).find((g) => g.id === m.id)!.parentIds
    ).toBeUndefined();
    await toggleGoalDone(m.id);
    for (const g of [a, b, wrong, dream]) await toggleConnection(m.id, g.id);
    expect(await Promise.all([a, b, wrong, dream].map(count))).toEqual([
      1, 1, 0, 0,
    ]);
    await saveGoalItem({
      ...m,
      plant: "Tulip",
      details: "text",
      parentId: undefined,
    });
    expect((await read()).find((g) => g.id === m.id)!).toMatchObject({
      plant: "Tulip",
      details: "text",
      parentIds: [a.id, b.id],
    });
    await toggleConnection(m.id, b.id);
    expect(await count(b)).toBe(0);
    await toggleGoalDone(a.id);
    await toggleConnection(a.id, dream.id);
    expect(await count(dream)).toBe(1);
    await deleteGoalItem(a.id);
    expect(await count(dream)).toBe(0);
    expect((await read()).find((g) => g.id === m.id)!.parentIds).toEqual([]);
    await toggleConnection(m.id, b.id);
    await toggleGoalDone(m.id);
    await toggleGoalDone(m.id);
    expect(await count(b)).toBe(0);
  });

  it("migrates legacy data once and durably queues every independent record", async () => {
    const id = "bd8f4db4-5319-4138-bc9f-d2aac044d6b5";
    localStorage.setItem(
      "upwards-goals-v1",
      JSON.stringify({
        goals: [
          {
            id,
            name: "Grow",
            period: "2027-02",
            plant: "Lavender",
            details: "Notes",
          },
        ],
        focusId: id,
        welcomedPeriods: ["2027-02"],
      })
    );
    await migrateLegacyGoals("account-a");
    await migrateLegacyGoals("account-a");
    expect(localStorage.getItem("upwards-goals-v1")).toBeNull();
    expect(await readGoalsState()).toMatchObject({
      goals: [{ id, name: "Grow", plant: "Lavender", details: "Notes" }],
      focusId: id,
      welcomedPeriods: ["2027-02"],
    });
    const ops = await db.syncPendingOperations.toArray();
    expect(ops).toHaveLength(3);
    expect(
      ops.every(
        (op) =>
          op.account_id === "account-a" && op.entity_type === "goal_record"
      )
    ).toBe(true);
    await markPeriodWelcomed("2027-02");
    expect(await db.syncPendingOperations.count()).toBe(3);
    await deleteGoalItem(id);
    expect((await readGoalsState()).goals).toEqual([]);
    expect((await db.goalRecords.get(id))?.deleted_at).toBeTruthy();
  });
  it("retains a strict offline revision chain instead of collapsing the initial insert", async () => {
    const goal = (await saveGoalItem({ period: "2027-02", name: "First" }))!;
    await saveGoalItem({ ...goal, name: "Second" });
    await toggleGoalDone(goal.id);
    await collapseDuplicatePendingProjectionUpserts();
    const operations = (await db.syncPendingOperations.toArray()).filter(
      (op) => op.entity_id === goal.id
    );
    const ordered = operations
      .map((op) => ({
        revision: (op.payload as { row: { updated_at: string } }).row
          .updated_at,
        base: op.base_revision,
        status: op.status,
      }))
      .sort((a, b) => a.revision.localeCompare(b.revision));
    expect(ordered).toHaveLength(3);
    expect(ordered.map((op) => op.status)).toEqual([
      "pending",
      "pending",
      "pending",
    ]);
    expect(ordered[0].base).toBeNull();
    expect(ordered[1].base).toBe(ordered[0].revision);
    expect(ordered[2].base).toBe(ordered[1].revision);
  });

  it("hydrates independent remote rows but preserves an unsent change and applies tombstones", async () => {
    const goal = (await saveGoalItem({
      period: "2027-02",
      name: "Local edit",
    }))!;
    const local = (await db.goalRecords.get(goal.id))!;
    const remoteId = "1ae35c72-d6bd-458a-a837-b051be9150df";
    const remote = {
      ...local,
      id: remoteId,
      name: "Remote plant",
      plant: "Daisy",
      updated_at: "2028-01-01T00:00:00.000Z",
    };
    await mergeGoalSnapshot(
      [
        { ...local, name: "Must not replace", updated_at: remote.updated_at },
        remote,
      ],
      "account-a"
    );
    expect((await readGoalsState()).goals.map((g) => g.name).sort()).toEqual([
      "Local edit",
      "Remote plant",
    ]);
    await mergeGoalSnapshot(
      [
        {
          ...remote,
          updated_at: "2028-01-02T00:00:00.000Z",
          deleted_at: "2028-01-02T00:00:00.000Z",
        },
      ],
      "account-a"
    );
    expect((await readGoalsState()).goals.map((g) => g.name)).toEqual([
      "Local edit",
    ]);
    await mergeGoalSnapshot([remote], "account-a");
    expect((await readGoalsState()).goals.map((g) => g.name)).toEqual([
      "Local edit",
    ]);
  });
});
