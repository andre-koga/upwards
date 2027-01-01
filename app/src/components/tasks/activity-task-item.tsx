import { memo, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { Activity, ActivityGroup } from "@/lib/db/types";
import {
  getActivityDisplayName,
  getDailyTaskInteractionState,
  type SchedulableActivity,
  type TemporalVisibilityContext,
} from "@/lib/activity";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { ActivityRetiredKind } from "@/components/activities/activity-retired-info-dialog";
import DailyTaskActivityPill from "@/components/tasks/daily-task-activity-pill";
import TaskCheckbox from "@/components/tasks/task-checkbox";

interface ActivityTaskItemProps {
  activity: Activity;
  group: ActivityGroup | undefined;
  count: number;
  isToday: boolean;
  timeSpent: number;
  isPaused: boolean;
  isBreakDay: boolean;
  isCurrentActivity: boolean;
  /** Whether the viewed calendar day is within the journal edit window. */
  temporal: TemporalVisibilityContext;
  /** Definition effective on the viewed date (routine / target). */
  schedulable?: SchedulableActivity;
  onIncrement: (activityId: string, target: number) => void;
  /** "Never" tasks: tap increments slip count. */
  onNeverIncrement?: (activityId: string) => void;
  /** "Never" tasks: hold to clear slip count. */
  onNeverReset?: (activityId: string) => void;
  onStartActivity: (activityId: string) => void;
  onStopActivity: () => void;
  onManualEntry?: (activityId: string) => void;
  /** Opens the activity edit dialog hosted by the task list. */
  onEdit: (activity: Activity) => void;
  /** Opens the shared retired-info dialog hosted by the task list. */
  onShowRetiredInfo: (kind: ActivityRetiredKind, activityName: string) => void;
  /** Present while reordering: step this row up or down within its band. */
  reorder?: {
    canMoveUp: boolean;
    canMoveDown: boolean;
    onMove: (activity: Activity, direction: -1 | 1) => void;
  };
}

function ActivityTaskItem({
  activity,
  group,
  count,
  isToday,
  timeSpent,
  isPaused,
  isBreakDay,
  isCurrentActivity,
  temporal,
  schedulable,
  onIncrement,
  onNeverIncrement,
  onNeverReset,
  onStartActivity,
  onStopActivity,
  onManualEntry,
  onEdit,
  onShowRetiredInfo,

  reorder,
}: ActivityTaskItemProps) {
  const { t } = useTranslation("projects");
  const { t: label } = useTranslation("today");
  const neverPressTimeoutRef = useRef<number | null>(null);
  const longPressHandledRef = useRef(false);

  const interaction = useMemo(
    () => getDailyTaskInteractionState(activity, temporal),
    [activity, temporal]
  );

  const effective = schedulable ?? activity;
  const target = effective.completion_target ?? 1;
  const isNeverTask = effective.routine === "never";
  const isComplete = isNeverTask
    ? count >= target
    : !isPaused && count >= target;
  const canUpdateCount =
    interaction.canEditCounts && (!isPaused || isNeverTask);
  const activityDisplayName = getActivityDisplayName(activity, group);

  const handleNameClick = () => {
    if (interaction.retiredKind === "deleted") {
      onShowRetiredInfo("deleted", activityDisplayName);
      return;
    }
    if (interaction.retiredKind === "archived") {
      onShowRetiredInfo("archived", activityDisplayName);
      return;
    }
    onEdit(activity);
  };

  const clearNeverPressTimeout = () => {
    if (neverPressTimeoutRef.current === null) return;
    window.clearTimeout(neverPressTimeoutRef.current);
    neverPressTimeoutRef.current = null;
  };

  useEffect(
    () => () => {
      clearNeverPressTimeout();
    },
    []
  );

  return (
    <div className="flex min-h-[61px] items-center">
      <div className="-ml-[9px] flex min-h-11 min-w-11 shrink-0 items-center justify-center">
        {isNeverTask ? (
          <Button
            type="button"
            variant="bare"
            onClick={
              canUpdateCount && onNeverIncrement
                ? () => {
                    if (longPressHandledRef.current) {
                      longPressHandledRef.current = false;
                      return;
                    }
                    onNeverIncrement(activity.id);
                  }
                : undefined
            }
            onPointerDown={
              canUpdateCount && onNeverReset && count > 0
                ? () => {
                    longPressHandledRef.current = false;
                    clearNeverPressTimeout();
                    neverPressTimeoutRef.current = window.setTimeout(() => {
                      longPressHandledRef.current = true;
                      onNeverReset(activity.id);
                      neverPressTimeoutRef.current = null;
                    }, 500);
                  }
                : undefined
            }
            onPointerUp={clearNeverPressTimeout}
            onPointerLeave={clearNeverPressTimeout}
            onPointerCancel={clearNeverPressTimeout}
            className={cn(
              "relative h-auto rounded-[10px] p-1.5 text-xs font-semibold leading-[1.2] after:absolute after:-inset-y-2 after:inset-x-0",
              isBreakDay
                ? "border border-gold bg-gold/[.12] text-gold-text"
                : "bg-sage text-primary"
            )}
            title={canUpdateCount ? t("taskItem.neverSlipHint") : undefined}
            disabled={!canUpdateCount}
          >
            {label("slips", { count })}
          </Button>
        ) : target <= 1 || isComplete ? (
          <TaskCheckbox
            isComplete={isComplete}
            isToday={canUpdateCount}
            onClick={() => onIncrement(activity.id, target)}
            title={isPaused ? t("taskItem.pausedForDay") : undefined}
            size="sm"
            className={cn(
              "relative size-[22px] min-h-[22px] min-w-[22px] rounded-full border shadow-none after:absolute after:-inset-[11px]",
              isBreakDay || isPaused
                ? isComplete
                  ? "border-gold bg-gold text-background"
                  : "border-gold bg-gold/[.12] text-gold-text"
                : !isComplete && "border-line-strong bg-transparent"
            )}
          />
        ) : (
          <Button
            type="button"
            variant="bare"
            onClick={() => onIncrement(activity.id, target)}
            disabled={!canUpdateCount}
            className={cn(
              "relative h-auto rounded-[10px] p-1.5 text-xs font-semibold leading-[1.2] after:absolute after:-inset-y-2 after:inset-x-0",
              isBreakDay || isPaused
                ? "border border-gold bg-gold/[.12] text-gold-text"
                : "bg-sage text-primary"
            )}
            title={t("taskItem.incrementHint", { count, target })}
          >
            {count}/{target}
          </Button>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <DailyTaskActivityPill
          activity={activity}
          group={group}
          timeSpent={timeSpent}
          isCurrentActivity={isCurrentActivity}
          isPaused={isPaused}
          interaction={interaction}
          isDayComplete={isComplete && !isNeverTask}
          hideTimer={!!reorder}
          isToday={isToday}
          onNameClick={handleNameClick}
          onStartActivity={onStartActivity}
          onStopActivity={onStopActivity}
          onManualEntry={onManualEntry}
        />
      </div>
      {reorder ? (
        <div className="flex shrink-0 items-center">
          <Button
            type="button"
            variant="ghost"
            className="size-11 p-0 text-primary"
            disabled={!reorder.canMoveUp}
            onClick={() => reorder.onMove(activity, -1)}
            aria-label={t("taskItem.moveUp", { name: activityDisplayName })}
            title={t("taskItem.moveUp", { name: activityDisplayName })}
          >
            <ChevronUp className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="size-11 p-0 text-primary"
            disabled={!reorder.canMoveDown}
            onClick={() => reorder.onMove(activity, 1)}
            aria-label={t("taskItem.moveDown", { name: activityDisplayName })}
            title={t("taskItem.moveDown", { name: activityDisplayName })}
          >
            <ChevronDown className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : null}
      {!reorder &&
        isNeverTask &&
        count > 0 &&
        canUpdateCount &&
        onNeverReset && (
          <Button
            variant="ghost"
            className="px-0 text-primary"
            onClick={() => onNeverReset(activity.id)}
          >
            {label("clearSlips")}
          </Button>
        )}
    </div>
  );
}

export default memo(ActivityTaskItem);
