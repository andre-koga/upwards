import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncPendingOperation } from "@/lib/db/types";

vi.mock("@/lib/db", () => ({
  db: {
    syncPendingOperations: {
      add: async (row: SyncPendingOperation) => {
        pendingOps.push(row);
      },
      toArray: async () => [...pendingOps],
      get: async (id: string) => pendingOps.find((op) => op.id === id),
      where: (index: string) => ({
        equals: (value: string) => ({
          toArray: async () =>
            pendingOps.filter((row) => {
              if (index === "status") return row.status === value;
              return true;
            }),
          count: async () =>
            pendingOps.filter((row) => {
              if (index === "status") return row.status === value;
              return true;
            }).length,
        }),
        anyOf: (values: string[]) => ({
          count: async () =>
            pendingOps.filter((row) => {
              if (index === "status") return values.includes(row.status);
              return true;
            }).length,
        }),
      }),
      count: async () => pendingOps.length,
      update: async (id: string, patch: Partial<SyncPendingOperation>) => {
        const row = pendingOps.find((op) => op.id === id);
        if (row) Object.assign(row, patch);
      },
    },
  },
  newId: () => `op-row-${++idCounter}`,
  now: () => "2026-08-01T12:00:00.000Z",
}));

vi.mock("@/lib/supabase", () => ({ getCachedUserId: () => "account-1" }));

vi.mock("./sync-issues-store", () => ({
  recordSyncIssue: vi.fn(async () => ({ id: "issue-1" })),
}));

const pendingOps: SyncPendingOperation[] = [];
let idCounter = 0;

import {
  enqueuePendingOperation,
  listPendingOperations,
  countPendingOperations,
  markOperationAcked,
  markOperationFailed,
  markOperationRetryableError,
  requeueFailedOperations,
  MAX_PUSH_ATTEMPTS,
  discardPendingOperation,
  collapseDuplicatePendingProjectionUpserts,
} from "./pending-operations";

describe("pending-operations", () => {
  beforeEach(() => {
    pendingOps.length = 0;
    idCounter = 0;
  });

  it("enqueuePendingOperation adds a pending row", async () => {
    const row = await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: { delta: 1 },
    });

    expect(row.status).toBe("pending");
    expect(row.operation_id).toBe("op-1");
    expect(pendingOps.length).toBe(1);
  });

  it("listPendingOperations filters by status", async () => {
    const row = await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: {},
    });
    await markOperationAcked(row.id);

    await enqueuePendingOperation({
      operation_id: "op-2",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: {},
    });

    const pending = await listPendingOperations({ status: "pending" });
    expect(pending.length).toBe(1);
    expect(pending[0].operation_id).toBe("op-2");
  });

  it("countPendingOperations returns pending count", async () => {
    await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: {},
    });
    expect(await countPendingOperations({ status: "pending" })).toBe(1);
  });

  it("markOperationFailed and discardPendingOperation update status", async () => {
    const row = await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: {},
    });

    await markOperationFailed(row.id, "network");
    expect(pendingOps[0].status).toBe("failed");
    expect(pendingOps[0].last_error).toBe("network");

    await discardPendingOperation(row.id);
    expect(pendingOps[0].status).toBe("discarded");
  });

  it("markOperationRetryableError keeps status pending", async () => {
    const row = await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: {},
    });

    await markOperationRetryableError(row.id, "Failed to fetch");
    expect(pendingOps[0].status).toBe("pending");
    expect(pendingOps[0].last_error).toBe("Failed to fetch");
  });

  it("requeueFailedOperations moves failed rows back to pending", async () => {
    const row = await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "increment",
      payload: {},
    });
    await markOperationFailed(row.id, "boom");

    expect(await requeueFailedOperations()).toBe(1);
    expect(pendingOps[0].status).toBe("pending");
  });

  it("restores the retry budget once for valid journal readings rejected by the old limit", async () => {
    const op = await enqueuePendingOperation({
      operation_id: "long-reading",
      account_id: "account-1",
      device_id: "device-1",
      entity_type: "journal_reading",
      operation_type: "projection.upsert",
      payload: { row: { days_read: 180, notes: { openness: "Saved note" } } },
    });
    const error =
      'new row for relation "journal_readings" violates check constraint "journal_readings_days_limit"';
    for (let i = 0; i < MAX_PUSH_ATTEMPTS; i++)
      await markOperationFailed(op.id, error);
    expect(await requeueFailedOperations()).toBe(1);
    expect(pendingOps[0]).toMatchObject({
      status: "pending",
      attempt_count: 0,
      journal_reading_limit_retry: true,
      operation_id: "long-reading",
      payload: { row: { days_read: 180, notes: { openness: "Saved note" } } },
    });

    // A continuing rejection still honors the ordinary ceiling.
    for (let i = 0; i < MAX_PUSH_ATTEMPTS; i++)
      await markOperationFailed(op.id, error);
    expect(await requeueFailedOperations()).toBe(0);
    expect(pendingOps[0].status).toBe("failed");
  });

  it("does not restore unrelated, invalid, other-account, or discarded operations", async () => {
    const error = 'violates check constraint "journal_readings_days_limit"';
    const cases = [
      {
        entity_type: "journal_reading",
        account_id: "account-1",
        days: 181,
        error,
      },
      {
        entity_type: "journal_reading",
        account_id: "account-1",
        days: 60,
        error,
      },
      { entity_type: "journal_reading", account_id: "other", days: 90, error },
      {
        entity_type: "journal_reading",
        account_id: "account-1",
        days: 90,
        error: "network",
      },
      { entity_type: "activity", account_id: "account-1", days: 90, error },
      {
        entity_type: "journal_reading",
        account_id: "account-1",
        days: 90,
        error,
        discarded: true,
      },
    ];
    for (const [index, example] of cases.entries()) {
      const op = await enqueuePendingOperation({
        operation_id: `op-${index}`,
        device_id: "device-1",
        account_id: example.account_id,
        entity_type: example.entity_type,
        operation_type: "projection.upsert",
        payload: { row: { days_read: example.days } },
      });
      for (let i = 0; i < MAX_PUSH_ATTEMPTS; i++)
        await markOperationFailed(op.id, example.error);
      if (example.discarded) await discardPendingOperation(op.id);
    }
    expect(await requeueFailedOperations()).toBe(0);
    expect(pendingOps.every((op) => !op.journal_reading_limit_retry)).toBe(
      true
    );
  });

  it("reportOpsUnavailablePending leaves pending ops and records an issue", async () => {
    const { reportOpsUnavailablePending } =
      await import("./pending-operations");

    await enqueuePendingOperation({
      operation_id: "op-1",
      device_id: "device-1",
      entity_type: "activity",
      operation_type: "projection.upsert",
      payload: {},
    });

    const count = await reportOpsUnavailablePending();
    expect(count).toBe(1);
    expect(pendingOps.every((row) => row.status === "pending")).toBe(true);
  });

  it("collapseDuplicatePendingProjectionUpserts keeps the newest upsert per entity", async () => {
    await enqueuePendingOperation({
      operation_id: "op-old",
      device_id: "device-1",
      entity_type: "activity",
      entity_id: "act-1",
      operation_type: "projection.upsert",
      payload: { row: { name: "old" } },
    });
    pendingOps[0].created_at = "2026-08-01T10:00:00.000Z";
    await enqueuePendingOperation({
      operation_id: "op-new",
      device_id: "device-1",
      entity_type: "activity",
      entity_id: "act-1",
      operation_type: "projection.upsert",
      payload: { row: { name: "new" } },
    });
    pendingOps[1].created_at = "2026-08-01T11:00:00.000Z";
    await enqueuePendingOperation({
      operation_id: "op-other",
      device_id: "device-1",
      entity_type: "activity",
      entity_id: "act-2",
      operation_type: "projection.upsert",
      payload: {},
    });
    await enqueuePendingOperation({
      operation_id: "op-delta",
      device_id: "device-1",
      entity_type: "daily_entry",
      entity_id: "act-1",
      operation_type: "count.delta",
      payload: { delta: 1 },
    });

    const discarded = await collapseDuplicatePendingProjectionUpserts();
    expect(discarded).toBe(1);
    expect(
      pendingOps.find((row) => row.operation_id === "op-old")?.status
    ).toBe("discarded");
    expect(
      pendingOps.find((row) => row.operation_id === "op-new")?.status
    ).toBe("pending");
    expect(
      pendingOps.find((row) => row.operation_id === "op-other")?.status
    ).toBe("pending");
    expect(
      pendingOps.find((row) => row.operation_id === "op-delta")?.status
    ).toBe("pending");
  });

  it("requeues a failed newest upsert when collapsing duplicates", async () => {
    await enqueuePendingOperation({
      operation_id: "op-old",
      device_id: "device-1",
      entity_type: "one_time_task",
      entity_id: "task-1",
      operation_type: "projection.upsert",
      payload: {},
    });
    pendingOps[0].created_at = "2026-08-01T10:00:00.000Z";
    const newest = await enqueuePendingOperation({
      operation_id: "op-new",
      device_id: "device-1",
      entity_type: "one_time_task",
      entity_id: "task-1",
      operation_type: "projection.upsert",
      payload: {},
    });
    pendingOps[1].created_at = "2026-08-01T11:00:00.000Z";
    await markOperationFailed(newest.id, "payload too large");

    await collapseDuplicatePendingProjectionUpserts();
    expect(
      pendingOps.find((row) => row.operation_id === "op-old")?.status
    ).toBe("discarded");
    expect(
      pendingOps.find((row) => row.operation_id === "op-new")?.status
    ).toBe("pending");
  });
});
