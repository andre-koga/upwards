import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { fromDateString } from "@/lib/time-utils";
import { shouldShowActivity } from "@/lib/activity/utils";
import type { JournalArchiveItem } from "@/lib/journal/archive";
import type { DayMark } from "@/components/journal/archive-stamps";
import { logError } from "@/lib/error-utils";

// Bound work to the paged feed and selected reader. A rest stamp takes precedence.
export function useArchiveMarks(
  items: JournalArchiveItem[],
  selected: string | null
) {
  const [marks, setMarks] = useState(new Map<string, DayMark>());
  useEffect(() => {
    let cancelled = false;
    async function load() {
      const dates = new Set<string>();
      for (const item of items)
        if (item.kind === "entry") dates.add(item.entry.entry_date);
      if (selected) dates.add(selected);
      if (!dates.size) return;
      const [logs, activities, groups] = await Promise.all([
        db.dailyEntries
          .where("date")
          .anyOf([...dates])
          .toArray(),
        db.activities.toArray(),
        db.activityGroups.toArray(),
      ]);
      const byGroup = new Map(groups.map((g) => [g.id, g]));
      const result = new Map<string, DayMark>();
      for (const log of logs) {
        if (log.deleted_at) continue;
        if (log.is_break_day) {
          result.set(log.date, "rest");
          continue;
        }
        const day = fromDateString(log.date);
        const targets = activities.filter(
          (a) =>
            a.routine !== "never" &&
            a.routine !== "anytime" &&
            !log.paused_task_ids?.includes(a.id) &&
            shouldShowActivity(a, day, byGroup.get(a.group_id), {
              viewDate: day,
            })
        );
        if (
          targets.length &&
          targets.every(
            (a) => (log.task_counts?.[a.id] ?? 0) >= (a.completion_target ?? 1)
          )
        )
          result.set(log.date, "tasks");
      }
      if (!cancelled) setMarks(result);
    }
    void load().catch((error) =>
      logError("Could not load journal stamps", error)
    );
    return () => {
      cancelled = true;
    };
  }, [items, selected]);
  return marks;
}
