import { db } from "@/lib/db";
import type { Activity, ActivityGroup } from "@/lib/db/types";
import { getActivityDisplayName } from "@/lib/activity";
import { DEFAULT_GROUP_COLOR } from "@/lib/color-utils";
import { toDateString } from "@/lib/time-utils";
import { goalAppliesToDate, type GoalItem } from "@/lib/goals/goals-store";

export interface LinkableActivityOption {
  id: string;
  label: string;
  color: string;
  project?: string;
}

export interface GoalProgressDay {
  date: string;
  count: number;
  seconds: number;
}

export async function loadLinkableActivities(): Promise<
  LinkableActivityOption[]
> {
  const [groups, activities] = await Promise.all([
    db.activityGroups.filter((g) => !g.deleted_at && !g.archived_at).toArray(),
    db.activities.filter((a) => !a.deleted_at && !a.archived_at).toArray(),
  ]);
  const groupById = new Map<string, ActivityGroup>(
    groups.map((g) => [g.id, g])
  );
  return activities
    .filter((a: Activity) => a.routine !== "avoid")
    .map((a) => {
      const group = groupById.get(a.group_id);
      return {
        id: a.id,
        label: getActivityDisplayName(a, group),
        color: group?.color || DEFAULT_GROUP_COLOR,
        project: group?.name,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

export async function loadGoalProgressDays(
  goal: Pick<GoalItem, "period" | "activityId">
): Promise<GoalProgressDay[]> {
  if (!goal.activityId) return [];
  const activityId = goal.activityId;
  const [dailyEntries, periods] = await Promise.all([
    db.dailyEntries.filter((d) => !d.deleted_at).toArray(),
    db.activityPeriods
      .filter((p) => !p.deleted_at && p.activity_id === activityId)
      .toArray(),
  ]);

  const byDate = new Map<string, { count: number; seconds: number }>();
  for (const entry of dailyEntries) {
    if (!goalAppliesToDate(goal, entry.date)) continue;
    const count = entry.task_counts?.[activityId] ?? 0;
    if (count > 0) {
      byDate.set(entry.date, {
        count,
        seconds: byDate.get(entry.date)?.seconds ?? 0,
      });
    }
  }
  for (const period of periods) {
    const date = toDateString(new Date(period.start_time));
    if (!goalAppliesToDate(goal, date)) continue;
    const endMs = period.end_time
      ? new Date(period.end_time).getTime()
      : Date.now();
    const startMs = new Date(period.start_time).getTime();
    const secs = Math.max(0, Math.round((endMs - startMs) / 1000));
    if (secs <= 0) continue;
    const prev = byDate.get(date) ?? { count: 0, seconds: 0 };
    byDate.set(date, { count: prev.count, seconds: prev.seconds + secs });
  }

  return [...byDate.entries()]
    .map(([date, data]) => ({ date, ...data }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
