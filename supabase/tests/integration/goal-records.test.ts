import { beforeAll, describe, expect, it } from "vitest";
import {
  createIsolatedUser,
  newId,
  pullOps,
  pullSnapshot,
  submitOps,
  type IsolatedUser,
  type SyncOpInput,
} from "./helpers";

const T0 = "2027-01-02T10:00:00.000Z";
const T1 = "2027-01-02T10:01:00.000Z";
const T2 = "2027-01-02T10:02:00.000Z";

function goalOp(
  id: string,
  row: Record<string, unknown>,
  base: string | null = null,
): SyncOpInput {
  return {
    operation_id: newId(),
    device_id: "goal-test",
    entity_type: "goal_record",
    entity_id: id,
    operation_type: "projection.upsert",
    base_revision: base,
    payload: {
      row: {
        id,
        kind: "goal",
        period: "2027-01",
        name: "Read in Japanese",
        details: "Finish the first chapter",
        plant: "Lavender",
        done: false,
        created_at: T0,
        updated_at: T0,
        deleted_at: null,
        ...row,
      },
    },
  };
}

describe("garden goal database sync", () => {
  let user: IsolatedUser;
  let other: IsolatedUser;
  beforeAll(async () => {
    user = await createIsolatedUser();
    other = await createIsolatedUser();
  }, 60_000);

  it("persists plant, details, completion and multiple connections, including retry and deletion", async () => {
    const month = newId(),
      yearA = newId(),
      yearB = newId(),
      dream = newId(),
      focus = newId();
    const initial = goalOp(month, {});
    const results = await submitOps(user.deviceA, [
      goalOp(yearA, { period: "2027", name: "Conversation" }),
      goalOp(yearB, { period: "2027", name: "Read books" }),
      goalOp(dream, { period: "long", name: "Kyoto" }),
      initial,
      goalOp(focus, {
        kind: "focus",
        period: "long",
        name: null,
        focus_id: month,
      }),
    ]);
    expect(results.every((r) => r.status === "accepted")).toBe(true);
    expect((await submitOps(user.deviceA, [initial]))[0].status).toBe(
      "duplicate",
    );
    const done = goalOp(
      month,
      {
        done: true,
        completed_on: "2027-01-02",
        parent_ids: [yearA, yearB],
        updated_at: T1,
      },
      T0,
    );
    expect((await submitOps(user.deviceA, [done]))[0].status).toBe("accepted");
    const snapshot = await pullSnapshot(user.deviceB);
    const goals = snapshot.goal_records as Record<string, unknown>[];
    expect(goals.find((g) => g.id === month)).toMatchObject({
      name: "Read in Japanese",
      details: "Finish the first chapter",
      plant: "Lavender",
      parent_ids: [yearA, yearB],
      done: true,
      completed_on: "2027-01-02",
    });
    expect(goals.find((g) => g.id === focus)?.focus_id).toBe(month);
    expect(
      (await pullOps(user.deviceB)).some((op) => op.entity_id === month),
    ).toBe(true);
    const deletion = goalOp(
      month,
      {
        done: true,
        completed_on: "2027-01-02",
        deleted_at: T2,
        updated_at: T2,
      },
      T1,
    );
    expect((await submitOps(user.deviceB, [deletion]))[0].status).toBe(
      "accepted",
    );
    const after = (await pullSnapshot(user.deviceA)).goal_records as Record<
      string,
      unknown
    >[];
    expect(after.find((g) => g.id === month)?.deleted_at).toBeTruthy();
  });

  it("rejects stale edits and cross-account writes without leaking private goals", async () => {
    const id = newId();
    expect((await submitOps(user.deviceA, [goalOp(id, {})]))[0].status).toBe(
      "accepted",
    );
    expect(
      (
        await submitOps(user.deviceA, [
          goalOp(id, { name: "First edit", updated_at: T1 }, T0),
        ])
      )[0].status,
    ).toBe("accepted");
    const conflict = goalOp(id, { name: "Stale edit", updated_at: T2 }, T0);
    expect((await submitOps(user.deviceB, [conflict]))[0].status).toBe(
      "conflict",
    );
    expect((await submitOps(user.deviceB, [conflict]))[0].status).toBe(
      "conflict",
    );
    expect(
      (
        await submitOps(other.deviceA, [goalOp(id, { name: "Wrong account" })])
      )[0].status,
    ).toBe("error");
    const rows = (await pullSnapshot(user.deviceB)).goal_records as Record<
      string,
      unknown
    >[];
    expect(rows.find((g) => g.id === id)?.name).toBe("First edit");
    expect(
      (
        (await pullSnapshot(other.deviceA)).goal_records as Record<
          string,
          unknown
        >[]
      ).some((g) => g.id === id),
    ).toBe(false);
    const { data, error } = await other.deviceA
      .from("goal_records")
      .select("*")
      .eq("id", id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const directWrite = await user.deviceA
      .from("goal_records")
      .update({ name: "Bypass" })
      .eq("id", id);
    expect(directWrite.error).toBeTruthy();
  });
});
