import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import AddTaskModal from "./add-task-modal";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { Activity } from "@/lib/db/types";
import ActivityTaskItem from "./activity-task-item";
import { formatSessionDuration } from "@/lib/activity/utils";
import ActivityTimelineItem from "./activity-timeline-item";
import OneTimeTaskItem from "./one-time-task-item";
import AssignActivityDialog from "./assign-activity-dialog";
import { useDailyTasks } from "./hooks/use-daily-tasks";
import ManualTimeEntryDialog from "./manual-time-entry-dialog";
import { ArchivedMemosDialog } from "./archived-memos-dialog";

import { getActiveLocaleTag } from "@/lib/i18n";
import { activityTracksTime, getActivityDisplayName } from "@/lib/activity";
import { Archive, Plus, Moon, Check } from "lucide-react";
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
  const [chooseManual, setChooseManual] = useState(false);
  const [confirmBreak, setConfirmBreak] = useState(false);
  const credit = progressItems.reduce(
    (sum, a) =>
      sum +
      Math.min(
        1,
        (taskCounts[a.id] || 0) / Math.max(1, a.completion_target ?? 1)
      ),
    0
  );
  const percent =
    progressDone === progressItems.length
      ? 100
      : Math.min(99, Math.round((100 * credit) / progressItems.length));
  const showProgress = !loading && !isBreakDay && progressItems.length > 0;
  const [reorderRequested, setReorderRequested] = useState(false);
  const reordering = isToday && reorderRequested && dailyActivities.length > 1;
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

  const byProject = new Map<
    string,
    { color: string; total: number; name: string }
  >();
  const sessions = [...timelineSessions].reverse();
  let longest = 1;
  for (const session of sessions) {
    if (session.intervalMs <= 0) continue;
    longest = Math.max(longest, session.intervalMs);
    const project = byProject.get(session.groupId);
    if (project) project.total += session.intervalMs;
    else
      byProject.set(session.groupId, {
        color: session.groupColor,
        total: session.intervalMs,
        name: daily.lookupGroupById.get(session.groupId)?.name ?? session.name,
      });
  }
  const manualOptions = !isToday ? activities.filter(activityTracksTime) : [];
  const drawerClass = cn(
    "overflow-y-auto border-0 bg-card pb-[calc(32px+var(--app-safe-bottom))] shadow-none [&>button:last-child]:text-primary",
    wide
      ? "w-[440px] p-8 sm:max-w-[440px] [&>button:last-child]:right-8 [&>button:last-child]:top-8"
      : "max-h-[90dvh] rounded-t-[22px] px-[clamp(18px,5.6vw,46px)] pt-[18px]"
  );
  const orderState: TodayOrderState = {
    canArrange: dailyActivities.length > 1,
    canReorder: isToday,
    reordering,
    onToggleReorder: () => setReorderRequested((value) => !value),
    doneLast,
    onDoneLastChange: setDoneLast,
  };

  return (
    <div className="flex flex-col gap-[30px]">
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

      <Sheet open={chooseManual} onOpenChange={setChooseManual}>
        <SheetContent
          side={wide ? "right" : "bottom"}
          className={drawerClass}
          aria-describedby={undefined}
        >
          <SheetTitle className="drawer-heading mb-4 pr-11">
            {t("logTime")}
          </SheetTitle>
          {manualOptions.map((a) => (
            <Button
              key={a.id}
              variant="ghost"
              className="h-auto min-h-11 w-full justify-start whitespace-normal text-left"
              onClick={() => {
                setChooseManual(false);
                setManualEntryActivityId(a.id);
              }}
            >
              {getActivityDisplayName(a, getGroup(a))}
            </Button>
          ))}
        </SheetContent>
      </Sheet>
      <Sheet open={confirmBreak} onOpenChange={setConfirmBreak}>
        <SheetContent side={wide ? "right" : "bottom"} className={drawerClass}>
          <SheetTitle className="mb-4 flex min-h-11 items-center pr-11 font-display text-[25px] font-medium leading-[1.1] tracking-[-0.02em]">
            {isToday
              ? t("breakDay.question")
              : t("breakDay.past", {
                  date: currentDate.toLocaleDateString(getActiveLocaleTag(), {
                    month: "short",
                    day: "numeric",
                  }),
                })}
          </SheetTitle>
          <div className="flex items-center gap-3 text-primary">
            <SleepingSun className="w-[38%] max-w-[148px] shrink-0" />
            <SheetDescription className="mt-2.5 max-w-[24ch] text-[15px] leading-[1.4]">
              {t("breakDay.confirm")}
            </SheetDescription>
          </div>
          <Button
            className="mt-3.5 h-11 rounded-full px-4 font-semibold"
            onClick={() => {
              setConfirmBreak(false);
              void toggleBreakDay();
            }}
          >
            {t("breakDay.take")}
          </Button>
        </SheetContent>
      </Sheet>
      <TodaySection
        label={t("sections.forToday")}
        meta={
          showProgress ? (
            percent === 100 ? (
              <span className="earned">
                <Check aria-hidden />
                {t("allDone")}
                <span aria-hidden>✦</span>
              </span>
            ) : (
              t("activityProgress", {
                done: progressDone,
                total: progressItems.length,
              })
            )
          ) : undefined
        }
        progress={showProgress ? percent / 100 : undefined}
        aside={
          loading ? null : (
            <Button
              type="button"
              variant={isBreakDay ? "ghost" : "bare"}
              onClick={() =>
                isBreakDay ? void toggleBreakDay() : setConfirmBreak(true)
              }
              className={cn(
                "h-11 shrink-0 gap-1 rounded-full text-sm font-semibold",
                isBreakDay
                  ? "px-0 text-primary"
                  : "bg-gold/[.13] pl-1.5 pr-[13px] text-gold-text"
              )}
              aria-haspopup={isBreakDay ? undefined : "dialog"}
            >
              {!isBreakDay && <SleepingSun className="w-10 shrink-0" />}
              {isBreakDay ? t("breakDay.resume") : t("breakDay.short")}
            </Button>
          )
        }
      >
        {isBreakDay && !loading && (
          <div className="mb-3.5 mt-2.5 flex items-center gap-3 text-primary">
            <SleepingSun className="w-[38%] max-w-[148px] shrink-0" />
            <div>
              <span className="earned rest-stamp">
                <Moon aria-hidden />
                {t("breakDay.rest")}
                <span aria-hidden>✦</span>
              </span>
              <p className="mt-2.5 max-w-[24ch] text-[15px] leading-[1.4] text-muted-foreground">
                {t("breakDay.protected")}
              </p>
            </div>
          </div>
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
          <details
            open={!isBreakDay}
            className="group/rest"
            key={toDateString(currentDate)}
          >
            <summary
              className={
                isBreakDay
                  ? "flex min-h-14 cursor-pointer items-center justify-between border-b border-line-strong/30 text-base font-medium text-muted-foreground after:content-['+'] group-open/rest:after:content-['−'] [&::-webkit-details-marker]:hidden"
                  : "hidden"
              }
            >
              {t("sections.optional")}
            </summary>
            {orderedActivities.map((activity) => (
              <TodayRow className="py-0" key={activity.id}>
                <ActivityTaskItem
                  activity={activity}
                  group={getGroup(activity)}
                  count={taskCounts[activity.id] || 0}
                  isToday={isToday}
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
            <div className="flex items-center justify-between">
              <Button
                variant="ghost"
                className="h-11 gap-1.5 px-0 font-semibold text-primary"
                onClick={onAddActivity}
                aria-haspopup="dialog"
              >
                <Plus className="size-4" aria-hidden />
                {t("addActivity")}
              </Button>
              <TodayOrderControls {...orderState} />
            </div>
          </details>
        )}
      </TodaySection>
      {!loading && (
        <TodaySection
          label={t(isToday ? "timeToday" : "timeLogged")}
          meta={
            <span className="font-display text-xl font-medium">
              {formatSessionDuration(
                sessions.reduce((sum, s) => sum + s.intervalMs, 0)
              )}
            </span>
          }
        >
          <div
            aria-hidden
            className="mb-3 mt-4 flex h-[9px] gap-[3px] overflow-hidden rounded-md"
          >
            {[...byProject].map(([id, p]) => (
              <span key={id} style={{ flex: p.total, background: p.color }} />
            ))}
          </div>
          <div className="mb-[18px] flex flex-wrap gap-x-[18px] gap-y-2.5">
            {[...byProject].map(([id, p]) => (
              <span
                className="flex items-center gap-1.5 text-[13px] text-muted-foreground [overflow-wrap:anywhere]"
                key={id}
              >
                <i
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: p.color }}
                />
                {p.name}
                <strong className="whitespace-nowrap font-semibold text-foreground">
                  {formatSessionDuration(p.total)}
                </strong>
              </span>
            ))}
          </div>
          {manualOptions.length > 0 && (
            <Button
              variant="secondary"
              className="h-11 rounded-full bg-sage text-primary"
              onClick={() => setChooseManual(true)}
            >
              <Plus aria-hidden />
              {t("logTime")}
            </Button>
          )}
          <div>
            {sessions.length > 0 && (
              <div className="mb-2 mt-5 flex items-center justify-between">
                <h3 className="font-display text-[21px] font-medium leading-[1.2]">
                  {t("sections.timeline")}
                </h3>
                <small className="text-[13px] text-muted-foreground">
                  {t("sessions", { count: sessions.length })}
                </small>
              </div>
            )}
            {sessions.map((session) => {
              const isUnknown = !session.groupId;
              return (
                <ActivityTimelineItem
                  key={session.id}
                  startTime={session.startTime}
                  longest={longest}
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
