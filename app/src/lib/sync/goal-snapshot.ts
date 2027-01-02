import { db } from "@/lib/db";
import type { GoalRecord } from "@/lib/db/types";
import { getCachedUserId, supabase } from "@/lib/supabase";
import { listUnsyncedOperations } from "./pending-operations";
import { listOpenConflictEntityIds } from "./sync-issues-store";

/** Merge the repair snapshot without touching queued edits or open conflicts.
 * The operation stream itself continues to handle conflicts and deletions. */
export async function mergeGoalSnapshot(
  rows: Record<string, unknown>[],
  account: string
): Promise<void> {
  if (!rows.length) return;
  await db.transaction(
    "rw",
    db.goalRecords,
    db.syncPendingOperations,
    db.syncIssues,
    async () => {
      if (getCachedUserId() !== account)
        throw new Error("Account changed during goal sync");
      const pending = await listUnsyncedOperations();
      const busy = await listOpenConflictEntityIds();
      for (const op of pending)
        if (op.entity_type === "goal_record" && op.entity_id)
          busy.add(op.entity_id);
      const local = new Map(
        (await db.goalRecords.toArray()).map((row) => [row.id, row])
      );
      const incoming = rows.flatMap((raw) => {
        if (typeof raw.id !== "string" || typeof raw.updated_at !== "string")
          return [];
        if (raw.user_id !== undefined && raw.user_id !== account) return [];
        const previous = local.get(raw.id);
        if (busy.has(raw.id)) return [];
        if (
          previous &&
          (!previous.synced_at ||
            Date.parse(previous.updated_at) > Date.parse(previous.synced_at) ||
            Date.parse(previous.updated_at) >= Date.parse(raw.updated_at))
        )
          return [];
        const { user_id: _owner, ...row } = raw;
        return [{ ...row, synced_at: raw.updated_at } as unknown as GoalRecord];
      });
      await db.goalRecords.bulkPut(incoming);
    }
  );
}

function missingGoalTable(error: { code?: string }): boolean {
  return error.code === "PGRST205" || error.code === "42P01";
}

/** Vercel and the database migrate independently. A legacy server accepts
 * unknown operation types into its log without projecting them. Never send
 * goal operations until the new table (and atomic SQL migration) is live. */
export async function goalRecordsAvailable(account: string): Promise<boolean> {
  if (!supabase || getCachedUserId() !== account) return false;
  const { error } = await supabase
    .from("goal_records")
    .select("id")
    .eq("user_id", account)
    .limit(1);
  if (!error) return true;
  if (missingGoalTable(error)) return false;
  throw new Error(`Goal sync failed: ${error.message}`);
}

/** A previous protocol-4 client could have consumed goal ops without applying
 * them. Hydrate only the new table once per signed-in app session, without
 * resetting the shared cursor or imposing an update gate on older devices. */
export async function hydrateGoalRecords(account: string): Promise<boolean> {
  if (!supabase || getCachedUserId() !== account) return false;
  const pageSize = 500;
  let after: string | null = null;
  for (;;) {
    let query = supabase
      .from("goal_records")
      .select("*")
      .eq("user_id", account)
      .order("id")
      .limit(pageSize);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) {
      if (missingGoalTable(error)) return false;
      throw new Error(`Goal sync failed: ${error.message}`);
    }
    const rows = (data ?? []) as Record<string, unknown>[];
    await mergeGoalSnapshot(rows, account);
    if (rows.length < pageSize) return true;
    after = rows[rows.length - 1].id as string;
  }
}
