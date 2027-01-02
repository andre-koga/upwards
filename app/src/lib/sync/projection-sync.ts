import { db } from "@/lib/db";
import type { SyncTable } from "@/lib/sync/sync-transformers";
import { normalizeSyncRow } from "@/lib/sync/sync-transformers";
import { getOrCreateDeviceId } from "@/lib/sync/device-id";
import { enqueuePendingOperation } from "@/lib/sync/pending-operations";
import { getCachedUserId, getQueueAccountId } from "@/lib/supabase";
import { newId } from "@/lib/db";
import { stripOpOwnedFields } from "@/lib/sync/op-owned-fields";
import type { RemoteSyncOperation } from "./sync-operations";
import {
  listOpenConflictEntityIds,
  recordSyncIssue,
} from "./sync-issues-store";
import { hasPendingOperationForEntity } from "./unsynced-data";
import { buildProjectionConflictPayloadFromOp } from "./projection-conflict-resolution";
import type { ActivityPeriod } from "@/lib/db/types";
import { maybeRecordTimelineOverlapInfo } from "./timeline-overlap";

/** Current-state rows that sync via projection.upsert. Streaks are local-only. */
export const OPS_MANAGED_SYNC_TABLES: SyncTable[] = [
  "journal_entries",
  "journal_entry_revisions",
  "memories",
  "personality_sittings",
  "journal_readings",
  "question_answers",
  "goal_records",
  "activity_periods",
  "one_time_tasks",
  "activities",
  "activity_groups",
];

const SYNC_TABLE_TO_ENTITY_TYPE: Partial<Record<SyncTable, string>> = {
  journal_entries: "journal_entry",
  journal_entry_revisions: "journal_entry_revision",
  memories: "memory",
  personality_sittings: "personality_sitting",
  journal_readings: "journal_reading",
  question_answers: "question_answer",
  goal_records: "goal_record",
  activity_periods: "activity_period",
  one_time_tasks: "one_time_task",
  activities: "activity",
  activity_groups: "activity_group",
};

const ENTITY_TYPE_TO_SYNC_TABLE: Record<string, SyncTable> = {
  journal_entry: "journal_entries",
  journal_entry_revision: "journal_entry_revisions",
  memory: "memories",
  personality_sitting: "personality_sittings",
  journal_reading: "journal_readings",
  question_answer: "question_answers",
  goal_record: "goal_records",
  activity_period: "activity_periods",
  one_time_task: "one_time_tasks",
  activity: "activities",
  activity_group: "activity_groups",
};

const ENTITY_TYPE_TO_DEXIE_TABLE: Record<string, keyof typeof db> = {
  journal_entry: "journalEntries",
  journal_entry_revision: "journalEntryRevisions",
  memory: "memories",
  personality_sitting: "personalitySittings",
  journal_reading: "journalReadings",
  question_answer: "questionAnswers",
  goal_record: "goalRecords",
  activity_period: "activityPeriods",
  one_time_task: "oneTimeTasks",
  activity: "activities",
  activity_group: "activityGroups",
};

/** Append-only rows never conflict: no base_revision. */
const APPEND_ONLY_ENTITY_TYPES = new Set(["journal_entry_revision"]);

let suppressProjectionEnqueue = 0;

export function withSuppressedProjectionEnqueue<T>(
  operation: () => Promise<T>
): Promise<T> {
  suppressProjectionEnqueue += 1;
  return operation().finally(() => {
    suppressProjectionEnqueue -= 1;
  });
}

function isProjectionEnqueueSuppressed(): boolean {
  return suppressProjectionEnqueue > 0;
}

export function syncTableToEntityType(table: SyncTable): string | null {
  return SYNC_TABLE_TO_ENTITY_TYPE[table] ?? null;
}

export function entityTypeToSyncTable(entityType: string): SyncTable | null {
  return ENTITY_TYPE_TO_SYNC_TABLE[entityType] ?? null;
}

export function dexieTableForSyncTable(
  table: SyncTable
): keyof typeof db | null {
  const entityType = syncTableToEntityType(table);
  if (!entityType) return null;
  return ENTITY_TYPE_TO_DEXIE_TABLE[entityType] ?? null;
}

function rowForProjectionPayload(
  table: SyncTable,
  row: Record<string, unknown>
): Record<string, unknown> {
  const copy = { ...row };
  delete copy.synced_at;
  if (table === "daily_entries") {
    return stripOpOwnedFields(table, copy);
  }
  return copy;
}

function hasMeaningfulProjectionPayload(
  table: SyncTable,
  row: Record<string, unknown>
): boolean {
  const payload = rowForProjectionPayload(table, row);
  const keys = Object.keys(payload).filter((k) => k !== "id");
  return keys.length > 0;
}

export async function enqueueProjectionUpsertForTable(
  table: SyncTable,
  row: Record<string, unknown>,
  baseRevision?: string | null,
  options?: { operationId?: string }
): Promise<void> {
  if (isProjectionEnqueueSuppressed()) return;
  if (!getQueueAccountId()) return;
  if (table === "daily_entries") return;

  const entityType = syncTableToEntityType(table);
  if (!entityType) return;

  const id = typeof row.id === "string" ? row.id : null;
  if (!id) return;

  if (table === "activity_periods") {
    const start = typeof row.start_time === "string" ? row.start_time : "";
    const end = typeof row.end_time === "string" ? row.end_time : null;
    if (end && start === end) return;
  }

  if (!hasMeaningfulProjectionPayload(table, row)) return;

  const payloadRow = rowForProjectionPayload(table, row);

  await enqueuePendingOperation({
    operation_id: options?.operationId ?? newId(),
    account_id: getQueueAccountId(),
    device_id: getOrCreateDeviceId(),
    entity_type: entityType,
    entity_id: id,
    operation_type: "projection.upsert",
    payload: { row: payloadRow },
    base_revision: APPEND_ONLY_ENTITY_TYPES.has(entityType)
      ? null
      : (baseRevision ?? null),
  });
}

export async function applyAcceptedProjectionOp(
  op: RemoteSyncOperation
): Promise<boolean> {
  const table = entityTypeToSyncTable(op.entity_type);
  const dexieKey = ENTITY_TYPE_TO_DEXIE_TABLE[op.entity_type];
  if (!table || !dexieKey) return false;

  const entityId = op.entity_id;
  if (!entityId) return false;

  const openConflicts = await listOpenConflictEntityIds();
  if (openConflicts.has(entityId)) {
    return false;
  }

  if (await hasPendingOperationForEntity(entityId)) {
    try {
      const payload = await buildProjectionConflictPayloadFromOp(op);
      await recordSyncIssue({
        kind: "conflict",
        title: "Unsent local edits",
        detail:
          "Another device changed this item while you still have unsent edits on this device.",
        entity_type: op.entity_type,
        entity_id: entityId,
        operation_id: op.operation_id,
        payload,
        account_id: getCachedUserId(),
      });
    } catch (err) {
      console.warn("[sync] failed to record pending-entity conflict", err);
    }
    return false;
  }

  if (op.entity_type === "activity_streak") return false;

  const payload = op.payload ?? {};
  const row = payload.row;
  if (!row || typeof row !== "object" || Array.isArray(row)) return false;

  const normalized: Record<string, unknown> & { synced_at: string | null } = {
    ...normalizeSyncRow(table, row as Record<string, unknown>),
    synced_at: (row as { updated_at?: string }).updated_at ?? null,
  };

  if (op.entity_type === "activity_period") {
    const start =
      typeof normalized.start_time === "string" ? normalized.start_time : "";
    const end =
      typeof normalized.end_time === "string" ? normalized.end_time : null;
    if (end && start === end) return false;
  }

  if (op.entity_type === "goal_record") {
    // The repair snapshot may already contain a newer revision than this
    // operation page. Do not roll back the goal while catching up.
    await db.transaction(
      "rw",
      db.goalRecords,
      db.syncPendingOperations,
      db.syncIssues,
      async () => {
        const local = await db.goalRecords.get(entityId);
        if (
          (await hasPendingOperationForEntity(entityId)) ||
          (await listOpenConflictEntityIds()).has(entityId)
        )
          return;
        if (
          local &&
          Date.parse(local.updated_at) >=
            Date.parse(String(normalized.updated_at))
        )
          return;
        await db.goalRecords.put(
          normalized as unknown as import("@/lib/db/types").GoalRecord
        );
      }
    );
  } else {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (db[dexieKey] as any).put(normalized);
  }

  if (
    op.entity_type === "activity_period" &&
    typeof normalized.activity_id === "string" &&
    typeof normalized.start_time === "string"
  ) {
    void maybeRecordTimelineOverlapInfo(
      normalized as unknown as ActivityPeriod
    );
  }

  return true;
}

export function isProjectionUpsertEntityType(entityType: string): boolean {
  return entityType in ENTITY_TYPE_TO_SYNC_TABLE;
}
