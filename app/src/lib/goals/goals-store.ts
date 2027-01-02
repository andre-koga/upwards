import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import type { GoalRecord } from "@/lib/db/types";
import { getQueueAccountId } from "@/lib/supabase";
import { getOrCreateDeviceId } from "@/lib/sync/device-id";
import { enqueuePendingOperation } from "@/lib/sync/pending-operations";
import { naturalGoalMetadataId, syncUserKey } from "@/lib/sync/natural-ids";
import { isValidUuid } from "@/lib/sync/sync-transformers";
import { loadLastSignedInUserId } from "@/lib/sync/sync-storage";
import { requestDebouncedSync } from "@/lib/sync/sync-scheduler";
import { v4 as uuidv4 } from "uuid";
import { todayDateString } from "@/lib/time-utils";
import type { GoalTier } from "@/components/ui/keepsake-art";

export interface GoalItem {
  id: string;
  /** "YYYY-MM" for monthly, "YYYY" for yearly, or "long" for North star dreams. */
  period: string;
  name: string;
  details?: string;
  plant?: string;
  parentId?: string | null;
  activityId?: string | null;
  done?: boolean;
  parentIds?: string[];
  /** "YYYY-MM-DD" when completed, used to surface milestone banners & Journal breaks. */
  completedOn?: string | null;
}

interface GoalsState {
  goals: GoalItem[];
  focusId: string | null;
  welcomedPeriods: string[];
}

const STORAGE_KEY = "upwards-goals-v1";
const EMPTY_STATE: GoalsState = {
  goals: [],
  focusId: null,
  welcomedPeriods: [],
};

function asGoal(row: GoalRecord): GoalItem {
  return {
    id: row.id,
    period: row.period,
    name: row.name ?? "",
    details: row.details ?? undefined,
    plant: row.plant ?? undefined,
    parentIds: row.parent_ids ?? undefined,
    parentId: row.legacy_parent_id,
    activityId: row.legacy_activity_id,
    done: row.done,
    completedOn: row.completed_on,
  };
}

function stateFromRows(rows: GoalRecord[]): GoalsState {
  const live = rows.filter((row) => !row.deleted_at);
  const goals = live
    .filter((row) => row.kind === "goal")
    .sort(
      (a, b) =>
        a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
    )
    .map(asGoal);
  const ids = new Set(goals.map((g) => g.id));
  // A deletion and its child updates can arrive on different sync pages.
  // Never display a connection to a deleted / missing goal.
  for (const g of goals) {
    if (g.parentId && !ids.has(g.parentId)) g.parentId = null;
    if (g.parentIds) g.parentIds = g.parentIds.filter((id) => ids.has(id));
  }
  const focus = live.find((row) => row.kind === "focus")?.focus_id ?? null;
  return {
    goals,
    focusId: goals.some((g) => g.id === focus && !g.done && isMonthlyGoal(g))
      ? focus
      : null,
    welcomedPeriods: live
      .filter((row) => row.kind === "welcome")
      .map((row) => row.period),
  };
}

export async function readGoalsState(): Promise<GoalsState> {
  return stateFromRows(await db.goalRecords.toArray());
}

function revision(previous?: GoalRecord): string {
  // Sequential quick taps must have distinct revisions, even in one ms.
  return new Date(
    Math.max(Date.now(), previous ? Date.parse(previous.updated_at) + 1 : 0)
  ).toISOString();
}

function blankRecord(
  id: string,
  kind: GoalRecord["kind"],
  period: string,
  previous?: GoalRecord
): GoalRecord {
  const timestamp = revision(previous);
  return {
    id,
    kind,
    period,
    name: null,
    details: null,
    plant: null,
    parent_ids: null,
    legacy_parent_id: null,
    legacy_activity_id: null,
    done: false,
    completed_on: null,
    focus_id: null,
    created_at: previous?.created_at ?? timestamp,
    updated_at: timestamp,
    synced_at: previous?.synced_at ?? null,
    deleted_at: null,
  };
}

function goalRecord(goal: GoalItem, previous?: GoalRecord): GoalRecord {
  return {
    ...blankRecord(goal.id, "goal", goal.period, previous),
    name: goal.name,
    details: goal.details ?? null,
    plant: goal.plant ?? null,
    parent_ids: goal.parentIds ?? null,
    legacy_parent_id: goal.parentId ?? null,
    legacy_activity_id: goal.activityId ?? null,
    done: !!goal.done,
    completed_on: goal.completedOn ?? null,
  };
}

/** Write row and durable queue entry in the same IndexedDB transaction.
 * Explicit account argument allows importing the previous user's legacy data
 * before the account-switch guard runs. Never queue it to the new account. */
async function putRecord(
  row: GoalRecord,
  previous: GoalRecord | undefined,
  account: string | null
) {
  await db.goalRecords.put(row);
  if (!account) return;
  const { synced_at: _synced, ...payload } = row;
  await enqueuePendingOperation({
    operation_id: uuidv4(),
    account_id: account,
    device_id: getOrCreateDeviceId(),
    entity_type: "goal_record",
    entity_id: row.id,
    operation_type: "projection.upsert",
    payload: { row: payload },
    base_revision: previous?.updated_at ?? null,
  });
}

function metadataRecord(
  account: string | null,
  kind: "focus" | "welcome",
  period: string,
  rows: Map<string, GoalRecord>
) {
  const id = naturalGoalMetadataId(syncUserKey(account), kind, period);
  return blankRecord(id, kind, period, rows.get(id));
}

/** Every edit reads current IndexedDB state, not the last rendered snapshot.
 * Only changed rows are enqueued, so edits to other goals on other devices survive. */
async function mutateState<T>(change: (state: GoalsState) => T): Promise<T> {
  const account = getQueueAccountId();
  const owner = loadLastSignedInUserId();
  if (owner && owner !== account) throw new Error("Account changed");
  const result = await db.transaction(
    "rw",
    db.goalRecords,
    db.syncPendingOperations,
    async () => {
      if (getQueueAccountId() !== account || loadLastSignedInUserId() !== owner)
        throw new Error("Account changed");
      const rows = await db.goalRecords.toArray();
      const byId = new Map(rows.map((row) => [row.id, row]));
      const before = stateFromRows(rows);
      const next = structuredClone(before);
      const result = change(next);
      const beforeById = new Map(before.goals.map((g) => [g.id, g]));
      for (const goal of next.goals) {
        if (JSON.stringify(beforeById.get(goal.id)) !== JSON.stringify(goal)) {
          await putRecord(
            goalRecord(goal, byId.get(goal.id)),
            byId.get(goal.id),
            account
          );
        }
        beforeById.delete(goal.id);
      }
      for (const id of beforeById.keys()) {
        const row = byId.get(id)!;
        const timestamp = revision(row);
        await putRecord(
          { ...row, deleted_at: timestamp, updated_at: timestamp },
          row,
          account
        );
      }
      if (before.focusId !== next.focusId) {
        const row = metadataRecord(account, "focus", "long", byId);
        await putRecord(
          { ...row, focus_id: next.focusId },
          byId.get(row.id),
          account
        );
      }
      for (const period of next.welcomedPeriods) {
        if (before.welcomedPeriods.includes(period)) continue;
        const row = metadataRecord(account, "welcome", period, byId);
        await putRecord(row, byId.get(row.id), account);
      }
      return result;
    }
  );
  requestDebouncedSync();
  return result;
}

/** One-time migration of the old localStorage garden. Keep the legacy copy
 * until the transaction commits, and never overwrite a row already imported. */
export async function migrateLegacyGoals(account: string): Promise<void> {
  if (typeof localStorage === "undefined") return;
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  const state = JSON.parse(raw) as Partial<GoalsState>;
  await db.transaction(
    "rw",
    db.goalRecords,
    db.syncPendingOperations,
    async () => {
      const rows = new Map(
        (await db.goalRecords.toArray()).map((row) => [row.id, row])
      );
      for (const goal of state.goals ?? []) {
        if (
          !isValidUuid(goal.id) ||
          typeof goal.name !== "string" ||
          typeof goal.period !== "string"
        )
          throw new Error("Invalid legacy goal");
        if (rows.has(goal.id)) continue;
        await putRecord(goalRecord(goal), undefined, account);
      }
      if (typeof state.focusId === "string" && isValidUuid(state.focusId)) {
        const row = metadataRecord(account, "focus", "long", rows);
        if (!rows.has(row.id))
          await putRecord(
            { ...row, focus_id: state.focusId },
            undefined,
            account
          );
      }
      for (const period of new Set(state.welcomedPeriods ?? [])) {
        const row = metadataRecord(account, "welcome", period, rows);
        if (!rows.has(row.id)) await putRecord(row, undefined, account);
      }
    }
  );
  if (localStorage.getItem(STORAGE_KEY) === raw)
    localStorage.removeItem(STORAGE_KEY);
  requestDebouncedSync();
}

export function getGoalTier(goal: Pick<GoalItem, "period">): GoalTier {
  if (goal.period === "long") return "long";
  return goal.period.length === 4 ? "year" : "month";
}

export function isMonthlyGoal(goal: Pick<GoalItem, "period">): boolean {
  return goal.period.length === 7;
}

export function goalAppliesToDate(
  goal: Pick<GoalItem, "period">,
  dateStr: string
): boolean {
  return goal.period === "long" || dateStr.startsWith(goal.period);
}

export function countActiveGoals(goals: GoalItem[], period: string): number {
  return goals.filter((g) => g.period === period && !g.done).length;
}

export interface GoalBranch {
  goal: GoalItem;
  children: GoalBranch[];
}

/** Keep current-period goals connected, including completed parents of current goals. */
export function getCurrentGoalBranches(
  goals: GoalItem[],
  month: string
): GoalBranch[] {
  const year = month.slice(0, 4);
  const current = goals.filter(
    (g) =>
      g.period === month ||
      g.period === year ||
      (g.period === "long" &&
        (!g.done ||
          goals.some((c) => c.period === year && c.parentId === g.id)))
  );
  const nodes = new Map(
    current.map((goal) => [goal.id, { goal, children: [] as GoalBranch[] }])
  );
  const roots: GoalBranch[] = [];
  for (const node of nodes.values()) {
    const parent = node.goal.parentId
      ? nodes.get(node.goal.parentId)
      : undefined;
    if (
      parent &&
      ((parent.goal.period === "long" && node.goal.period === year) ||
        (parent.goal.period === year && node.goal.period === month))
    ) {
      parent.children.push(node);
    } else roots.push(node);
  }
  const order = (g: GoalItem) =>
    g.period === "long" ? 0 : g.period === year ? 1 : 2;
  return roots.sort((a, b) => order(a.goal) - order(b.goal));
}

export function getGoalHistory(
  goals: GoalItem[],
  tier: GoalTier,
  month: string
): GoalItem[] {
  return goals
    .filter(
      (g) =>
        getGoalTier(g) === tier &&
        (tier === "long"
          ? g.done
          : g.period !== (tier === "year" ? month.slice(0, 4) : month))
    )
    .sort(
      (a, b) =>
        b.period.localeCompare(a.period) ||
        (b.completedOn ?? "").localeCompare(a.completedOn ?? "")
    );
}

export async function saveGoalItem(input: {
  id?: string;
  period: string;
  name: string;
  details?: string;
  plant?: string;
  parentId?: string | null;
  activityId?: string | null;
}): Promise<GoalItem | null> {
  const trimmed = input.name.trim();
  if (!trimmed) return null;
  return mutateState((state) => {
    if (input.id) {
      const existing = state.goals.find((g) => g.id === input.id);
      if (!existing) return null;
      existing.name = trimmed;
      existing.details = input.details?.trim() ?? existing.details;
      existing.plant = input.plant ?? existing.plant;
      if (input.parentId !== undefined)
        existing.parentId = input.parentId || null;
      if (input.activityId !== undefined)
        existing.activityId = input.activityId || null;
      return existing;
    }
    const created: GoalItem = {
      id: uuidv4(),
      period: input.period,
      name: trimmed,
      details: input.details?.trim(),
      plant: input.plant,
      parentId: input.parentId || null,
      activityId: input.activityId || null,
      done: false,
      completedOn: null,
    };
    state.goals.push(created);
    const currentMonth = todayDateString().slice(0, 7);
    const currentFocus = state.goals.find((g) => g.id === state.focusId);
    if (
      (!currentFocus ||
        currentFocus.done ||
        currentFocus.period !== currentMonth) &&
      created.period === currentMonth
    ) {
      state.focusId = created.id;
    }
    return created;
  });
}

export async function toggleGoalDone(id: string): Promise<GoalItem | null> {
  return mutateState((state) => {
    const goal = state.goals.find((g) => g.id === id);
    if (!goal) return null;
    goal.done = !goal.done;
    if (goal.done && state.focusId === id) state.focusId = null;
    if (!goal.done) {
      goal.parentIds = [];
      goal.parentId = null;
    }
    goal.completedOn = goal.done ? todayDateString() : null;
    return goal;
  });
}

export async function deleteGoalItem(id: string): Promise<void> {
  return mutateState((state) => {
    state.goals = state.goals
      .filter((g) => g.id !== id)
      .map((g) => ({
        ...g,
        parentId: g.parentId === id ? null : g.parentId,
        parentIds: g.parentIds?.filter((p) => p !== id),
      }));
    if (state.focusId === id) state.focusId = null;
  });
}

export async function toggleGoalFocus(id: string): Promise<void> {
  return mutateState((state) => {
    const goal = state.goals.find((g) => g.id === id);
    if (!goal || goal.done || !isMonthlyGoal(goal)) return;
    state.focusId = state.focusId === id ? null : id;
  });
}

export async function markPeriodWelcomed(period: string): Promise<void> {
  return mutateState((state) => {
    if (state.welcomedPeriods.includes(period)) return;
    state.welcomedPeriods.push(period);
  });
}

export function useGoalsState(): GoalsState & { ready: boolean } {
  const [state, setState] = useState<GoalsState>();
  useEffect(() => {
    const sub = liveQuery(readGoalsState).subscribe({
      next: setState,
      error: (error) => console.error("Goals query failed", error),
    });
    return () => sub.unsubscribe();
  }, []);
  return { ...(state ?? EMPTY_STATE), ready: state !== undefined };
}

export function getGoalsAchievedOn(
  goals: GoalItem[],
  dateStr: string
): GoalItem[] {
  return goals.filter((g) => g.done && g.completedOn === dateStr);
}

export function getGoalLineage(goals: GoalItem[], goal: GoalItem): string[] {
  const chain: string[] = [];
  let cursor = goal.parentId
    ? goals.find((g) => g.id === goal.parentId)
    : undefined;
  while (cursor && chain.length < 3) {
    chain.push(cursor.name);
    cursor = cursor.parentId
      ? goals.find((g) => g.id === cursor!.parentId)
      : undefined;
  }
  return chain;
}

export function connections(g: GoalItem) {
  return g.parentIds ?? (g.parentId ? [g.parentId] : []);
}
export function canPlant(g: GoalItem, target: GoalItem) {
  return (
    !!g.done &&
    g.period !== "long" &&
    target.period === (isMonthlyGoal(g) ? g.period.slice(0, 4) : "long") &&
    (!target.done || connections(g).includes(target.id))
  );
}
export function contributions(goals: GoalItem[], target: GoalItem) {
  return goals.filter((g) => g.done && connections(g).includes(target.id));
}
export async function toggleConnection(id: string, targetId: string) {
  return mutateState((state) => {
    const g = state.goals.find((x) => x.id === id),
      target = state.goals.find((x) => x.id === targetId);
    if (!g || !target || !canPlant(g, target)) return;
    const ids = new Set(connections(g));
    if (ids.has(targetId)) ids.delete(targetId);
    else ids.add(targetId);
    g.parentIds = [...ids];
    g.parentId = null;
  });
}
