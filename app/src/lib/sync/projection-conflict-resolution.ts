import { db, now } from "@/lib/db";
import type { SyncIssue } from "@/lib/db/types";
import {
  differingFields,
  formatConflictFieldValue,
  type ConflictChoice,
} from "@/lib/sync/field-diff";
import { getOrCreateDeviceId } from "@/lib/sync/device-id";
import {
  entityTypeToSyncTable,
  dexieTableForSyncTable,
} from "@/lib/sync/projection-sync";
import { applyConflictResolution } from "@/lib/sync/mutate-synced";
import { deferSyncIssue } from "@/lib/sync/sync-issues-store";
import { normalizeSyncRow } from "@/lib/sync/sync-transformers";
import { getCachedUserId, supabase } from "@/lib/supabase";
import type { RemoteSyncOperation } from "./sync-operations";

const PROJECTION_FIELD_KEYS: Record<string, readonly string[]> = {
  memory: ["text_content", "photo_paths", "time_label", "deleted_at"],
  personality_sitting: ["answers", "scores", "completed_at", "deleted_at"],
  journal_reading: ["scores", "notes", "quotes", "deleted_at"],
  question_answer: ["choice_id", "why", "in_crowd", "deleted_at"],
  goal_record: [
    "name",
    "details",
    "plant",
    "parent_ids",
    "legacy_parent_id",
    "legacy_activity_id",
    "done",
    "completed_on",
    "focus_id",
    "deleted_at",
  ],
  activity_period: [
    "activity_id",
    "start_time",
    "end_time",
    "note",
    "deleted_at",
  ],
  one_time_task: [
    "title",
    "date",
    "due_date",
    "is_completed",
    "is_pinned",
    "is_archived",
    "order_index",
    "deleted_at",
  ],
  activity: [
    "name",
    "routine",
    "completion_target",
    "group_id",
    "order_index",
    "archived_at",
    "tracks_time",
    "is_pinned",
    "deleted_at",
  ],
  activity_group: ["name", "color", "order_index", "archived_at", "deleted_at"],
  activity_streak: ["activity_id", "date", "streak", "deleted_at"],
};

export interface ProjectionConflictSnapshot {
  device_id: string | null;
  updated_at: string | null;
  base_revision: string | null;
  fields: Record<string, unknown>;
}

export interface ProjectionConflictPayload {
  kind: "projection_conflict";
  entity_type: string;
  entity_id: string;
  entity_label: string | null;
  local: ProjectionConflictSnapshot;
  remote: ProjectionConflictSnapshot | null;
  base: ProjectionConflictSnapshot | null;
  differing_fields: string[];
  resolution?: {
    /** Older issues also carry "combine", which per-field merging used to offer. */
    choice: Exclude<ConflictChoice, "keep_both"> | "combine" | "defer";
    resolved_at: string;
    resulting_updated_at?: string | null;
  };
}

export function isProjectionConflictPayload(
  value: unknown
): value is ProjectionConflictPayload {
  return (
    !!value &&
    typeof value === "object" &&
    (value as ProjectionConflictPayload).kind === "projection_conflict"
  );
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function fieldsFromRow(
  entityType: string,
  row: Record<string, unknown>
): Record<string, unknown> {
  const keys = PROJECTION_FIELD_KEYS[entityType] ?? Object.keys(row);
  const fields: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in row) fields[key] = row[key];
  }
  return fields;
}

function snapshotFromRow(
  entityType: string,
  row: Record<string, unknown>,
  deviceId: string | null,
  baseRevision?: string | null
): ProjectionConflictSnapshot {
  return {
    device_id: deviceId,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
    base_revision: baseRevision ?? null,
    fields: fieldsFromRow(entityType, row),
  };
}

function entityLabel(
  entityType: string,
  fields: Record<string, unknown>
): string {
  if (typeof fields.title === "string" && fields.title.trim()) {
    return fields.title.trim();
  }
  if (typeof fields.name === "string" && fields.name.trim()) {
    return fields.name.trim();
  }
  if (entityType === "activity_period") return "Timeline session";
  if (entityType === "one_time_task") return "Memo";
  if (entityType === "activity_streak") return "Streak";
  if (entityType === "personality_sitting") return "Big Five test";
  if (entityType === "journal_reading") return "Journal reading";
  if (entityType === "goal_record") return "Goal";
  if (entityType === "question_answer") return "Daily question";
  if (entityType === "memory") {
    if (typeof fields.time_label === "string" && fields.time_label.trim()) {
      return fields.time_label.trim();
    }
    return "Memory";
  }
  return entityType.replace(/_/g, " ");
}

async function fetchRemoteProjectionRow(
  entityType: string,
  entityId: string
): Promise<Record<string, unknown> | null> {
  const table = entityTypeToSyncTable(entityType);
  const userId = getCachedUserId();
  if (!table || !supabase || !userId) return null;

  const { data, error } = await supabase
    .from(table)
    .select("*")
    .eq("id", entityId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return null;
  return normalizeSyncRow(table, data as Record<string, unknown>);
}

async function loadLocalProjectionRow(
  entityType: string,
  entityId: string
): Promise<Record<string, unknown> | null> {
  const table = entityTypeToSyncTable(entityType);
  if (!table) return null;
  const dexieKey = dexieTableForSyncTable(table);
  if (!dexieKey) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = await (db as any)[dexieKey].get(entityId);
  return row ? (row as Record<string, unknown>) : null;
}

export async function buildProjectionConflictPayload(params: {
  entity_type: string;
  entity_id: string;
  localRow?: Record<string, unknown> | null;
  remoteRow?: Record<string, unknown> | null;
  localDeviceId?: string | null;
  remoteDeviceId?: string | null;
  baseRevision?: string | null;
}): Promise<ProjectionConflictPayload> {
  const localRow =
    params.localRow ??
    (await loadLocalProjectionRow(params.entity_type, params.entity_id));
  if (!localRow) {
    throw new Error("The row for this conflict is no longer on this device");
  }

  const remoteRow =
    params.remoteRow ??
    (await fetchRemoteProjectionRow(params.entity_type, params.entity_id));

  const local = snapshotFromRow(
    params.entity_type,
    localRow,
    params.localDeviceId ?? getOrCreateDeviceId(),
    params.baseRevision ?? null
  );
  const remote = remoteRow
    ? snapshotFromRow(
        params.entity_type,
        remoteRow,
        params.remoteDeviceId ?? null,
        params.baseRevision ?? null
      )
    : null;

  return {
    kind: "projection_conflict",
    entity_type: params.entity_type,
    entity_id: params.entity_id,
    entity_label: entityLabel(params.entity_type, local.fields),
    local,
    remote,
    base: null,
    differing_fields: differingFields(local.fields, remote?.fields ?? null),
  };
}

export async function buildProjectionConflictPayloadFromOp(
  op: RemoteSyncOperation,
  localRow?: Record<string, unknown> | null
): Promise<ProjectionConflictPayload> {
  const remoteRow = asRecord(asRecord(op.payload).row);
  return buildProjectionConflictPayload({
    entity_type: op.entity_type,
    entity_id: op.entity_id ?? "",
    localRow,
    remoteRow,
    remoteDeviceId: op.device_id,
    baseRevision: op.base_revision,
  });
}

export async function refreshProjectionConflictPayload(
  payload: ProjectionConflictPayload
): Promise<ProjectionConflictPayload> {
  const refreshed = await buildProjectionConflictPayload({
    entity_type: payload.entity_type,
    entity_id: payload.entity_id,
    localDeviceId: payload.local.device_id,
    remoteDeviceId: payload.remote?.device_id ?? null,
    baseRevision: payload.local.base_revision,
  });
  // Offline (or the row is gone from the server), the other version cannot be
  // fetched again. The copy captured when the conflict arose is still the other
  // version to choose, so keep it rather than leave nothing to keep.
  if (refreshed.remote || !payload.remote) return refreshed;
  return {
    ...refreshed,
    remote: payload.remote,
    differing_fields: differingFields(
      refreshed.local.fields,
      payload.remote.fields
    ),
  };
}

async function markProjectionIssueResolved(
  issue: SyncIssue,
  payload: ProjectionConflictPayload,
  choice: Exclude<ConflictChoice, "keep_both"> | "defer",
  resultingUpdatedAt: string | null
): Promise<void> {
  const ts = now();
  const nextPayload: ProjectionConflictPayload = {
    ...payload,
    resolution: {
      choice,
      resolved_at: ts,
      resulting_updated_at: resultingUpdatedAt,
    },
  };

  await db.syncIssues.update(issue.id, {
    status: choice === "defer" ? "deferred" : "resolved",
    resolved_at: choice === "defer" ? null : ts,
    updated_at: ts,
    payload: nextPayload,
  });
}

/**
 * Resolve an activity, group, memo or timeline session by keeping one whole
 * version: this device's or the other's. The kept
 * version is written as an ordinary edit made on the other side's revision, so
 * it syncs and can be revised like any edit. There is no per-field choice.
 */
export async function resolveProjectionConflict(
  issue: SyncIssue,
  choice: Exclude<ConflictChoice, "keep_both">
): Promise<void> {
  if (!isProjectionConflictPayload(issue.payload)) {
    throw new Error("Conflict issue is missing a projection conflict payload");
  }
  // A second tap, or a second tab, must not write the choice twice.
  if ((await db.syncIssues.get(issue.id))?.status === "resolved") return;

  const payload = await refreshProjectionConflictPayload(issue.payload);
  const remoteFields = payload.remote?.fields ?? null;
  if (choice === "keep_remote" && !remoteFields) {
    throw new Error("The other version is unavailable for this conflict");
  }
  const chosenFields =
    choice === "keep_local" ? payload.local.fields : (remoteFields ?? {});

  const resultingUpdatedAt = await applyConflictResolution({
    entityType: payload.entity_type,
    entityId: payload.entity_id,
    fields: chosenFields,
    baseRevision: payload.remote?.updated_at ?? null,
  });

  await markProjectionIssueResolved(issue, payload, choice, resultingUpdatedAt);
}

export async function deferProjectionConflict(issue: SyncIssue): Promise<void> {
  if (!isProjectionConflictPayload(issue.payload)) {
    await deferSyncIssue(issue.id);
    return;
  }
  const payload = await refreshProjectionConflictPayload(issue.payload);
  await markProjectionIssueResolved(issue, payload, "defer", null);
}

export async function resolveGenericProjectionConflictKeepLocal(
  issue: SyncIssue
): Promise<void> {
  if (isProjectionConflictPayload(issue.payload)) {
    await resolveProjectionConflict(issue, "keep_local");
    return;
  }

  const entityType = issue.entity_type;
  const entityId = issue.entity_id;
  if (!entityType || !entityId) {
    throw new Error("Conflict issue is missing entity metadata");
  }

  const payload = await buildProjectionConflictPayload({
    entity_type: entityType,
    entity_id: entityId,
  });
  await resolveProjectionConflict({ ...issue, payload }, "keep_local");
}

export function formatProjectionConflictFieldValue(
  field: string,
  value: unknown
): string {
  return formatConflictFieldValue(value);
}
