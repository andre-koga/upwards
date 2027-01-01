import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Square } from "lucide-react";
import { db } from "@/lib/db";
import type { Activity, ActivityGroup } from "@/lib/db/types";
import {
  formatTimerDisplay,
  getActivityDisplayName,
  getGroup,
} from "@/lib/activity";
import { DEFAULT_GROUP_COLOR, getContrastColor } from "@/lib/color-utils";
import { Button } from "@/components/ui/button";

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace("#", "");
  const safeHex =
    normalized.length === 3
      ? normalized
          .split("")
          .map((char) => char + char)
          .join("")
      : normalized;
  const r = parseInt(safeHex.slice(0, 2), 16);
  const g = parseInt(safeHex.slice(2, 4), 16);
  const b = parseInt(safeHex.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return `rgba(59, 130, 246, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface RunningActivityBarProps {
  currentActivityId: string | null;
  activities: Activity[];
  groups: ActivityGroup[];
  elapsedMs: number;
  onStop: () => void;
  /** Opens the running session's details (rename note, adjust start). */
  onEdit?: () => void;
}

/**
 * The live session, pinned under the day header so it is on screen whatever the
 * list is doing: name, a running clock, and Stop. It is the one place a group's
 * color fills a whole surface, with a soft glow, so a running timer is
 * unmistakable. The text color is picked for contrast against that fill.
 */
export default function RunningActivityBar({
  currentActivityId,
  activities,
  groups,
  elapsedMs,
  onStop,
  onEdit,
}: RunningActivityBarProps) {
  const { t } = useTranslation("today", { keyPrefix: "running" });
  const [resolvedActivity, setResolvedActivity] = useState<Activity | null>(
    null
  );
  const [resolvedGroup, setResolvedGroup] = useState<ActivityGroup | null>(
    null
  );

  useEffect(() => {
    if (!currentActivityId) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- clearing when activity stops */
      setResolvedActivity(null);
      setResolvedGroup(null);
      return;
    }

    const fromProps = activities.find((a) => a.id === currentActivityId);
    if (fromProps) {
      setResolvedActivity(fromProps);
      setResolvedGroup(getGroup(groups, fromProps.group_id) ?? null);
      return;
    }

    // Archived or deleted since it started: fall back to the database.
    let cancelled = false;
    const loadFromDb = async () => {
      try {
        const activity = await db.activities.get(currentActivityId);
        if (!activity || cancelled) return;
        const group =
          getGroup(groups, activity.group_id) ||
          (await db.activityGroups.get(activity.group_id)) ||
          null;
        if (!cancelled) {
          setResolvedActivity(activity);
          setResolvedGroup(group);
        }
      } catch (error) {
        console.error("Error loading active activity:", error);
      }
    };
    void loadFromDb();
    return () => {
      cancelled = true;
    };
  }, [currentActivityId, activities, groups]);

  const color = resolvedGroup?.color || DEFAULT_GROUP_COLOR;
  const textColor = useMemo(() => getContrastColor(color), [color]);
  const boxShadow = useMemo(
    () =>
      `0 0 16px ${hexToRgba(color, 0.4)}, 0 0 34px ${hexToRgba(color, 0.28)}`,
    [color]
  );

  if (!currentActivityId || !resolvedActivity) return null;

  const name = getActivityDisplayName(resolvedActivity, resolvedGroup);
  const secondsAngle = (Math.floor(elapsedMs / 1000) % 60) * 6;
  const isLight = textColor === "#000000";

  return (
    <section aria-label={t("label")} className="min-w-0 flex-1">
      <div
        className="running-glow relative isolate flex items-center gap-3 overflow-hidden rounded-b-[14px] pb-3.5 pl-4 pr-[13px] pt-2.5 shadow-[0_4px_14px_rgba(0,0,0,0.16)]"
        style={{ backgroundColor: color, color: textColor, boxShadow }}
      >
        <Button
          type="button"
          variant="bare"
          onClick={onEdit}
          disabled={!onEdit}
          title={t("edit", { name })}
          aria-label={t("edit", { name })}
          className="h-auto min-w-0 flex-1 flex-col items-start justify-center gap-0.5 rounded-xl py-1 text-left hover:opacity-90 disabled:opacity-100"
          style={{ color: textColor }}
        >
          <span className="flex w-full items-center gap-1.5 truncate text-[0.625rem] font-semibold uppercase tracking-[0.1em]">
            <span
              className="inline-flex -rotate-[5deg] items-center gap-1 rounded border px-1 py-px text-[0.5625rem] leading-none"
              style={{ borderColor: hexToRgba(textColor, 0.75) }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: isLight ? textColor : "#ffda87",
                }}
                aria-hidden
              />
              {t("label")}
            </span>
            {resolvedGroup?.name ? (
              <span className="truncate opacity-85">{resolvedGroup.name}</span>
            ) : null}
          </span>
          <span className="line-clamp-2 w-full font-display text-[20px] font-medium leading-[1.15]">
            {name}
          </span>
        </Button>

        <span className="shrink-0 text-[20px] font-bold tabular-nums tracking-tight">
          {elapsedMs < 3600000 ? "00:" : ""}
          {formatTimerDisplay(elapsedMs)}
        </span>

        <Button
          type="button"
          variant="bare"
          onClick={onStop}
          title={t("stopNamed", { name })}
          aria-label={t("stopNamed", { name })}
          className="relative h-11 w-11 shrink-0 rounded-full border-2 p-0 hover:opacity-85"
          style={{
            color: textColor,
            borderColor: hexToRgba(textColor, 0.45),
            backgroundColor: hexToRgba(textColor, 0.1),
          }}
        >
          <span
            className="pointer-events-none absolute h-[7px] w-[7px] rounded-full motion-reduce:hidden"
            style={{
              backgroundColor: isLight ? textColor : "#ffda87",
              transform: `rotate(${secondsAngle}deg) translateY(-21px)`,
            }}
            aria-hidden
          />
          <Square
            className="h-3.5 w-3.5"
            style={{ fill: textColor }}
            aria-hidden
          />
        </Button>
      </div>
    </section>
  );
}
