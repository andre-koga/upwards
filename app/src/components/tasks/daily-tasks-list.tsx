import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import AddTaskModal from "./add-task-modal";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Activity } from "@/lib/db/types";
import ActivityTaskItem from "./activity-task-item";
import ActivityTimelineItem from "./activity-timeline-item";
import OneTimeTaskItem from "./one-time-task-item";
import AssignActivityDialog from "./assign-activity-dialog";
import { useDailyTasks } from "./hooks/use-daily-tasks";
import ManualTimeEntryDialog from "./manual-time-entry-dialog";
import { ArchivedMemosDialog } from "./archived-memos-dialog";
import { Archive, Plus } from "lucide-react";
import { TodayFocusNote } from "@/components/goals/goal-milestones";
import { SleepingSun } from "@/components/ui/keepsake-art";
import { Button } from "@/components/ui/button";
import { TodayRow, TodaySection } from "./today-section";
import { cn } from "@/lib/utils";
import SessionDetailsDialog from "@/components/activities/session-details-dialog";
import { ActivityDialogForm } from "@/components/activities/activity-dialog-form";
import {
  ActivityRetiredInfoDialog,
  type ActivityRetiredKind,
} from "@/components/activities/activity-retired-info-dialog";
import { toDateString, todayDateString } from "@/lib/time-utils";
import {
  canMoveActivity,
  orderActivitiesForToday,
  planActivityMove,
} from "@/lib/activity/today-order";
import { setDoneLast, useDoneLast } from "@/lib/today-order-preference";
import { now } from "@/lib/db";
import { logError } from "@/lib/error-utils";
import { patchActivity } from "@/lib/sync/mutate-synced";
import {
  TodayOrderControls,
  type TodayOrderState,
} from "./today-order-controls";

export type DailyTasksState = ReturnType<typeof useDailyTasks>;

interface DailyTasksListProps {
  onAddActivity: () => void;
  memosOpen: boolean;
  onMemosChange: (open: boolean) => void;
  /** Active habits — used for starting new tracking. */
  activities: Activity[];
  /**  */
  daily: DailyTasksState;
  currentDate: Date;
  onDateChange: (date: Date) => void;
  onTasksDataChanged?: () => void;
}

export default function DailyTasksList({
  onAddActivity,
  memosOpen,
  onMemosChange,
  activities,
  daily,
  currentDate,
  onDateChange,
  onTasksDataChanged,
}: DailyTasksListProps) {
  const { t } = useTranslation("today");
  const { t: nav } = useTranslation("nav");
  const wide = useMediaQuery("(min-width: 700px)");
  const [assignPeriodId, setAssignPeriodId] = useState<string | null>(null);
  const [assignIntervalMs, setAssignIntervalMs] = useState(0);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<{
    groupId: string;
    sessionId: string;
  } | null>(null);
  const [manualEntryActivityId, setManualEntryActivityId] = useState<
    string | null
  >(null);
  const [archivedMemosDialogOpen, setArchivedMemosDialogOpen] = useState(false);
  const [activityToStartOnToday, setActivityToStartOnToday] = useState<
    string | null
  >(null);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
  const [retiredInfo, setRetiredInfo] = useState<{
    kind: ActivityRetiredKind;
    activityName: string;
  } | null>(null);

  const {
    isToday,
    temporalForViewDate,
    loading,
    activityStreaks,
    dailyActivities,
    getGroup,
    timelineSessions,
    currentActivityId,
    taskCounts,
    pausedTaskIds,
    isBreakDay,
    oneTimeTasks,
    archivedMemos,
    toggleOneTimeTask,
    deleteOneTimeTask,
    updateOneTimeTask,
    loadOneTimeTasks,
    loadArchivedMemos,
    incrementTask,
    incrementNeverSlip,
    resetNeverTaskCount,
    toggleBreakDay,
    handleStartActivity,
    handleStopActivity,
    loadActivityPeriods,
    getActivityElapsedMs,
    addManualActivityPeriod,
    formatTimerDisplay,
  } = daily;

  // When we navigate back to today with a pending activity, consume the
  // intent: start tracking and clear it. This is an event-driven one-shot,
  // not derived state, so it must live in an effect.
  useEffect(() => {
    if (!isToday || !activityToStartOnToday) return;
    const activityId = activityToStartOnToday;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clearing the consumed one-shot intent after acting on it
    setActivityToStartOnToday(null);
    handleStartActivity(activityId);
  }, [isToday, activityToStartOnToday, handleStartActivity]);
  const pausedTaskIdSet = new Set(pausedTaskIds);
  const doneLast = useDoneLast();
  const orderOptions = useMemo(() => ({ doneLast }), [doneLast]);
  // Pinned first, then not yet done (unless done habits stay in place), then
  // the person's own stored order.
  const orderedActivities = useMemo(
    () => orderActivitiesForToday(dailyActivities, taskCounts, orderOptions),
    [dailyActivities, taskCounts, orderOptions]
  );
  // Progress counts what can be finished today: not avoid habits (a full count
  // there is a slip), not anytime activities, not habits paused for the day.
  const progressItems = dailyActivities.filter(
    (activity) =>
      activity.routine !== "never" &&
      activity.routine !== "anytime" &&
      !pausedTaskIds.includes(activity.id)
  );
  const memosDone = oneTimeTasks.filter((task) => task.is_completed).length;
  const progressDone = progressItems.filter(
    (activity) =>
      (taskCounts[activity.id] || 0) >= (activity.completion_target ?? 1)
  ).length;
  const [reorderRequested, setReorderRequested] = useState(false);
  const reordering = isToday && reorderRequested;
  const moveInFlight = useRef(false);

  // A reload after a move hands back fresh rows; until then a second tap would
  // plan against the old order and undo the first.
  useEffect(() => {
    moveInFlight.current = false;
  }, [orderedActivities]);

  const moveActivity = useCallback(
    async (activity: Activity, direction: -1 | 1) => {
      if (moveInFlight.current) return;
      const patches = planActivityMove(
        activities,
        orderedActivities,
        activity.id,
        direction,
        taskCounts,
        orderOptions
      );
      if (patches.length === 0) return;
      moveInFlight.current = true;
      try {
        const updated_at = now();
        for (const patch of patches) {
          await patchActivity(patch.id, {
            order_index: patch.order_index,
            updated_at,
          });
        }
        onTasksDataChanged?.();
      } catch (error) {
        moveInFlight.current = false;
        logError("Error reordering activities", error);
      }
    },
    [
      activities,
      orderedActivities,
      taskCounts,
      orderOptions,
      onTasksDataChanged,
    ]
  );
  const togglePin = useCallback(
    async (activity: Activity) => {
      await patchActivity(activity.id, {
        is_pinned: activity.is_pinned !== true,
        updated_at: now(),
      });
      onTasksDataChanged?.();
    },
    [onTasksDataChanged]
  );
  const manualEntryActivity = manualEntryActivityId
    ? (activities.find((item) => item.id === manualEntryActivityId) ?? null)
    : null;
  const manualEntryGroup = manualEntryActivity
    ? getGroup(manualEntryActivity)
    : undefined;
  const editingGroup = editingActivity ? getGroup(editingActivity) : undefined;

  const openAssignDialog = (periodId: string, intervalMs: number) => {
    setAssignPeriodId(periodId);
    setAssignIntervalMs(intervalMs);
    setAssignDialogOpen(true);
  };

  const handleAssignSuccess = () => {
    void loadActivityPeriods();
  };

  const handleStartActivityFromPastDay = (activityId: string) => {
    if (isToday) {
      handleStartActivity(activityId);
    } else {
      // Set the activity to start and navigate to today
      setActivityToStartOnToday(activityId);
      const today = new Date(todayDateString() + "T12:00:00");
      onDateChange(today);
    }
  };

  const orderState: TodayOrderState = {
    canArrange: dailyActivities.length > 1,
    canReorder: isToday,
    reordering,
    onToggleReorder: () => setReorderRequested((value) => !value),
    doneLast,
    onDoneLastChange: setDoneLast,
  };

  return (
    <div className="flex flex-col gap-8">
      <Sheet open={memosOpen} onOpenChange={onMemosChange}>
        <SheetContent
          side={wide ? "right" : "bottom"}
          aria-describedby={undefined}
          className={cn(
            "library-drawer overflow-y-auto bg-background p-6 pb-[calc(24px+var(--app-safe-bottom))]",
            wide
              ? "w-[440px] pt-[calc(32px+var(--ios-status-shield,0px))] sm:max-w-[440px]"
              : "max-h-[90dvh] rounded-t-3xl"
          )}
        >
          <SheetTitle className="drawer-heading mb-4 pr-12">
            {t("sections.memos")}
          </SheetTitle>
          <div>
            {oneTimeTasks.length > 0 && (
              <div className="mb-2">
                <div className="flex justify-between text-sm font-bold text-muted-foreground">
                  {t("progress", {
                    done: memosDone,
                    total: oneTimeTasks.length,
                  })}
                  <span className="text-primary">
                    {Math.round((memosDone / oneTimeTasks.length) * 100)}%
                  </span>
                </div>
                <div className="mt-2 h-[7px] overflow-hidden rounded-full bg-sage">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: (memosDone / oneTimeTasks.length) * 100 + "%",
                    }}
                  />
                </div>
              </div>
            )}
            {oneTimeTasks.length === 0 ? (
              <p className="py-1 text-sm text-muted-foreground">
                {t("memosEmpty")}
              </p>
            ) : null}
            {oneTimeTasks.map((task) => (
              <TodayRow key={task.id}>
                <OneTimeTaskItem
                  task={task}
                  isToday={isToday}
                  onToggle={toggleOneTimeTask}
                  onDelete={deleteOneTimeTask}
                  onUpdate={updateOneTimeTask}
                  onArchive={() => {
                    void loadOneTimeTasks();
                    void loadArchivedMemos();
                  }}
                />
              </TodayRow>
            ))}
          </div>
          <AddTaskModal
            floating={false}
            onAdd={daily.createOneTimeTask}
            triggerLabel={t("newMemo")}
            triggerTitle={nav("addQuickMemo")}
            triggerVariant="ghost"
            triggerClassName="justify-start px-0 text-primary shadow-none"
          />
          <div className="mt-3 border-t border-line-strong/30 py-2">
            {" "}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                void loadArchivedMemos();
                setArchivedMemosDialogOpen(true);
              }}
              className="-mr-2 h-8 gap-1.5 px-2 text-xs font-medium text-muted-foreground"
              aria-label={t("viewArchivedMemos")}
            >
              <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {t("archiveButton")}
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <TodaySection
        label={t("sections.forToday")}
        meta={
          !loading && progressItems.length > 0
            ? t("progress", {
                done: progressDone,
                total: progressItems.length,
              })
            : undefined
        }
        progress={
          !loading && progressItems.length > 0
            ? progressDone / progressItems.length
            : undefined
        }
        aside={
          loading ? null : (
            <Button
              type="button"
              variant="bare"
              onClick={() => {
                void toggleBreakDay();
              }}
              className={cn(
                "h-11 shrink-0 gap-1 rounded-full pl-1.5 pr-3.5 text-sm font-semibold transition-colors",
                isBreakDay
                  ? "bg-gold/25 text-gold-text"
                  : "bg-gold/15 text-gold-text hover:bg-gold/25"
              )}
              aria-pressed={isBreakDay}
              title={isBreakDay ? t("breakDay.unset") : t("breakDay.set")}
            >
              <SleepingSun className="h-7 w-9 shrink-0" />
              {isBreakDay ? t("breakDay.active") : t("breakDay.short")}
            </Button>
          )
        }
      >
        {loading || !reordering ? null : (
          <p className="pb-2 text-xs text-muted-foreground">
            {t("order.reorderHint")}
          </p>
        )}

        {loading ? null : (
          <TodayFocusNote
            dateStr={toDateString(currentDate)}
            hide={isBreakDay}
          />
        )}
        {loading && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {t("loading")}
          </p>
        )}
        {!loading && (
          <details open={!isBreakDay} className="[&:not([open])]:mb-2">
            <summary
              className={
                isBreakDay
                  ? "cursor-pointer py-3 text-sm font-semibold text-primary"
                  : "hidden"
              }
            >
              {t("sections.optional")}
            </summary>
            {orderedActivities.map((activity) => (
              <TodayRow key={activity.id}>
                <ActivityTaskItem
                  activity={activity}
                  group={getGroup(activity)}
                  count={taskCounts[activity.id] || 0}
                  streak={activityStreaks[activity.id] || 0}
                  timeSpent={getActivityElapsedMs(activity.id)}
                  isPaused={pausedTaskIdSet.has(activity.id)}
                  isBreakDay={isBreakDay}
                  isCurrentActivity={currentActivityId === activity.id}
                  temporal={temporalForViewDate}
                  onIncrement={incrementTask}
                  onNeverIncrement={incrementNeverSlip}
                  onNeverReset={resetNeverTaskCount}
                  onStartActivity={handleStartActivity}
                  onStopActivity={handleStopActivity}
                  onManualEntry={setManualEntryActivityId}
                  onEdit={setEditingActivity}
                  onShowRetiredInfo={(kind, activityName) =>
                    setRetiredInfo({ kind, activityName })
                  }
                  onTogglePin={togglePin}
                  reorder={
                    reordering
                      ? {
                          canMoveUp: canMoveActivity(
                            orderedActivities,
                            activity.id,
                            -1,
                            taskCounts,
                            orderOptions
                          ),
                          canMoveDown: canMoveActivity(
                            orderedActivities,
                            activity.id,
                            1,
                            taskCounts,
                            orderOptions
                          ),
                          onMove: (item, direction) =>
                            void moveActivity(item, direction),
                        }
                      : undefined
                  }
                />
              </TodayRow>
            ))}
          </details>
        )}
        {isBreakDay && (
          <p className="text-sm text-muted-foreground">
            {t("breakDay.helper")}
          </p>
        )}
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            className="h-11 gap-2 px-0 text-primary"
            onClick={onAddActivity}
            aria-haspopup="dialog"
          >
            <Plus className="size-4" aria-hidden />
            {t("addActivity")}
          </Button>
          <TodayOrderControls {...orderState} />
        </div>
      </TodaySection>
      {timelineSessions.length > 0 && (
        <TodaySection
          label={t(isToday ? "timeToday" : "timeLogged")}
          meta={
            <span className="tabular-nums">
              {formatTimerDisplay(
                timelineSessions.reduce(
                  (total, session) => total + session.intervalMs,
                  0
                )
              )}
            </span>
          }
        >
          <div
            aria-hidden
            className="mb-3 flex h-2 overflow-hidden rounded-full bg-sage"
          >
            {timelineSessions
              .filter((session) => session.intervalMs > 0)
              .map((session) => (
                <span
                  key={session.id}
                  style={{
                    flex: session.intervalMs,
                    backgroundColor: session.groupColor,
                  }}
                />
              ))}
          </div>
          <div className="-mx-1.5 space-y-0.5">
            {timelineSessions.map((session) => {
              const isUnknown = !session.groupId;
              return (
                <ActivityTimelineItem
                  key={session.id}
                  activityName={session.name}
                  groupColor={session.groupColor}
                  intervalMs={session.intervalMs}
                  activityId={session.activityId || ""}
                  note={session.note}
                  untimed={session.untimed}
                  completedAtIso={session.completedAtIso}
                  fromPreviousDay={session.fromPreviousDay}
                  continuesNextDay={session.continuesNextDay}
                  onClick={
                    isUnknown
                      ? () => openAssignDialog(session.id, session.intervalMs)
                      : () =>
                          setEditingSession({
                            groupId: session.groupId,
                            sessionId: session.id,
                          })
                  }
                  onStartActivity={
                    !isUnknown && !session.untimed
                      ? handleStartActivityFromPastDay
                      : undefined
                  }
                />
              );
            })}
          </div>
        </TodaySection>
      )}

      {assignPeriodId && (
        <AssignActivityDialog
          periodId={assignPeriodId}
          intervalMs={assignIntervalMs}
          open={assignDialogOpen}
          onOpenChange={(open) => {
            setAssignDialogOpen(open);
            if (!open) setAssignPeriodId(null);
          }}
          onSuccess={handleAssignSuccess}
        />
      )}

      {editingSession && (
        <SessionDetailsDialog
          groupId={editingSession.groupId}
          sessionId={editingSession.sessionId}
          open={editingSession !== null}
          onOpenChange={(open) => {
            if (!open) {
              setEditingSession(null);
            }
          }}
          onSessionUpdated={() => {
            void loadActivityPeriods();
          }}
        />
      )}

      <ManualTimeEntryDialog
        open={manualEntryActivityId !== null}
        activity={manualEntryActivity}
        group={manualEntryGroup}
        initialDate={currentDate}
        onOpenChange={(open) => {
          if (!open) {
            setManualEntryActivityId(null);
          }
        }}
        onSave={addManualActivityPeriod}
      />

      <ArchivedMemosDialog
        open={archivedMemosDialogOpen}
        onOpenChange={setArchivedMemosDialogOpen}
        archivedMemos={archivedMemos}
        onMemoRestored={() => {
          void loadArchivedMemos();
        }}
      />

      {editingActivity && editingGroup ? (
        <ActivityDialogForm
          open={editingActivity !== null}
          onOpenChange={(open) => {
            if (!open) setEditingActivity(null);
          }}
          group={editingGroup}
          activity={editingActivity}
          onSaved={() => {
            setEditingActivity(null);
            onTasksDataChanged?.();
          }}
          onArchived={() => {
            setEditingActivity(null);
            onTasksDataChanged?.();
          }}
        />
      ) : null}

      <ActivityRetiredInfoDialog
        open={retiredInfo !== null}
        kind={retiredInfo?.kind ?? null}
        activityName={retiredInfo?.activityName ?? ""}
        onOpenChange={(open) => {
          if (!open) setRetiredInfo(null);
        }}
      />
    </div>
  );
}
