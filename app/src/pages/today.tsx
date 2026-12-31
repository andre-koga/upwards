import {
  useState,
  useRef,
  useEffect,
  type TouchEvent,
  useCallback,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, BookOpen, ListChecks } from "lucide-react";
import {
  toDateString,
  fromDateString,
  todayDateString,
} from "@/lib/time-utils";
import DailyTasksList from "@/components/tasks/daily-tasks-list";
import JournalCard from "@/components/journal/journal-card";
import TodayHeader from "@/components/tasks/today-header";
import RunningActivityBar from "@/components/tasks/running-activity-bar";
import SessionDetailsDialog from "@/components/activities/session-details-dialog";
import TodayQuickActions from "@/components/tasks/today-quick-actions";
import { useTodayPage } from "@/hooks/use-today-page";
import { useDayResetTimer } from "@/hooks/use-day-reset-timer";
import { JOURNAL_JUMP_DATE_KEY } from "@/lib/journal/archive";

function consumeJournalJumpDate(): Date | null {
  try {
    const raw = sessionStorage.getItem(JOURNAL_JUMP_DATE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(JOURNAL_JUMP_DATE_KEY);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    const date = fromDateString(raw);
    if (Number.isNaN(date.getTime()) || toDateString(date) !== raw) return null;
    return date;
  } catch {
    return null;
  }
}

export default function TodayPage() {
  const { t, i18n } = useTranslation("today");
  const SWIPE_MIN_DISTANCE_PX = 70;
  const SWIPE_DIRECTION_RATIO = 1.35;
  const SWIPE_FEEDBACK_START_PX = 12;
  const SWIPE_FEEDBACK_DIRECTION_RATIO = 1.1;

  const [currentDate, setCurrentDate] = useState(
    () => consumeJournalJumpDate() ?? new Date(`${todayDateString()}T12:00:00`)
  );
  const [swipeFeedback, setSwipeFeedback] = useState<{
    direction: "prev" | "next";
    progress: number;
    blocked: boolean;
  } | null>(null);
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    canSwipe: boolean;
  } | null>(null);

  const [dayResetTick, setDayResetTick] = useState(0);
  const [editingRunningSession, setEditingRunningSession] = useState(false);

  // Re-render at midnight so the swipe "today" boundary updates live.
  const handleDayReset = useCallback(() => {
    setDayResetTick((t) => t + 1);
  }, []);
  useDayResetTimer(handleDayReset);

  const goToPreviousDay = useCallback(() => {
    setCurrentDate((prev) => {
      const next = new Date(prev);
      next.setDate(next.getDate() - 1);
      return next;
    });
  }, []);

  // Days stop at today: there is nothing to record tomorrow.
  const goToNextDay = useCallback(() => {
    setCurrentDate((prev) => {
      if (toDateString(prev) === todayDateString()) return prev;
      const next = new Date(prev);
      next.setDate(next.getDate() + 1);
      return next;
    });
  }, []);

  // Arrow keys step through days, unless something else owns the keyboard.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.isComposing || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
        return;
      }
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          "input, textarea, select, [contenteditable='true'], [role='slider'], [role='tab'], [role='menu'], [role='listbox']"
        )
      ) {
        return;
      }
      if (
        document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
      ) {
        return;
      }
      if (event.key === "ArrowLeft") goToPreviousDay();
      else goToNextDay();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goToPreviousDay, goToNextDay]);

  const {
    journal,
    entryDates,
    bookmarkedDates,
    loadJournalMeta,
    activities,
    lookupActivities,
    lookupGroups,
    loading,
    dailyTasks,
    refreshTasksData,
  } = useTodayPage(currentDate, dayResetTick);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-muted-foreground">{t("loading")}</p>
      </div>
    );
  }

  const isSwipeIgnoredTarget = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        "button, a, input, textarea, select, [role='button'], [role='link'], [contenteditable='true'], [data-no-swipe]"
      )
    );
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) {
      swipeStartRef.current = null;
      setSwipeFeedback(null);
      return;
    }

    const touch = event.touches[0];
    swipeStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      canSwipe: !isSwipeIgnoredTarget(event.target),
    };

    if (isSwipeIgnoredTarget(event.target)) {
      setSwipeFeedback(null);
    }
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start?.canSwipe || event.touches.length !== 1) {
      setSwipeFeedback(null);
      return;
    }

    const touch = event.touches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (absX < SWIPE_FEEDBACK_START_PX) {
      setSwipeFeedback(null);
      return;
    }

    if (absX < absY * SWIPE_FEEDBACK_DIRECTION_RATIO) {
      setSwipeFeedback(null);
      return;
    }

    const direction = deltaX > 0 ? "prev" : "next";
    const isBlocked =
      direction === "next" && toDateString(currentDate) === todayDateString();

    setSwipeFeedback({
      direction,
      progress: Math.min(absX / SWIPE_MIN_DISTANCE_PX, 1),
      blocked: isBlocked,
    });
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    setSwipeFeedback(null);

    if (!start?.canSwipe || event.changedTouches.length !== 1) return;

    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (absX < SWIPE_MIN_DISTANCE_PX) return;
    if (absX < absY * SWIPE_DIRECTION_RATIO) return;

    if (deltaX > 0) {
      goToPreviousDay();
      return;
    }

    goToNextDay();
  };

  return (
    <div
      className="pb-24"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        swipeStartRef.current = null;
        setSwipeFeedback(null);
      }}
    >
      {swipeFeedback && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-3">
          <div
            className="flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium shadow-sm backdrop-blur-sm"
            style={{
              transform: `scale(${0.96 + swipeFeedback.progress * 0.04})`,
            }}
          >
            {swipeFeedback.direction === "prev" ? (
              <ChevronLeft className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <span>
              {swipeFeedback.blocked
                ? t("swipe.alreadyToday")
                : swipeFeedback.direction === "prev"
                  ? t("swipe.previousDay")
                  : t("swipe.nextDay")}
            </span>
          </div>
        </div>
      )}

      <div
        data-ios-top-chrome
        className="sticky top-[var(--ios-status-shield,0px)] z-[var(--z-chrome)] overflow-hidden bg-background/85 backdrop-blur-md"
      >
        <TodayHeader
          currentDate={currentDate}
          onDateChange={setCurrentDate}
          onPreviousDay={goToPreviousDay}
          onNextDay={goToNextDay}
          entryDates={entryDates}
          bookmarkedDates={bookmarkedDates}
          loadJournalMeta={loadJournalMeta}
          running={Boolean(dailyTasks.currentActivityId)}
        >
          <RunningActivityBar
            currentActivityId={dailyTasks.currentActivityId}
            activities={lookupActivities}
            groups={lookupGroups}
            elapsedMs={dailyTasks.currentActivityElapsedMs}
            onStop={dailyTasks.handleStopActivity}
            onEdit={
              dailyTasks.runningSession
                ? () => setEditingRunningSession(true)
                : undefined
            }
          />
        </TodayHeader>
        <div className="mx-4 mb-2 flex rounded-full border bg-card p-1 md:hidden">
          {(["reflection", "plan"] as const).map((section, i) => (
            <Button
              key={section}
              variant="ghost"
              className="h-10 flex-1 rounded-full"
              onClick={() =>
                document
                  .getElementById(section)
                  ?.scrollIntoView({ block: "start" })
              }
            >
              {i === 0 ? <BookOpen size={16} /> : <ListChecks size={16} />}
              {t(`desk.${section}`)}
            </Button>
          ))}
        </div>
      </div>

      <div className="mx-auto grid max-w-2xl grid-cols-7 gap-1 px-3 pb-3 pt-2 md:gap-2">
        {Array.from({ length: 7 }, (_, i) => {
          const day = new Date(currentDate);
          day.setDate(day.getDate() - ((day.getDay() + 6) % 7) + i);
          const date = toDateString(day);
          const active = date === toDateString(currentDate);
          return (
            <Button
              key={date}
              variant={active ? "default" : "ghost"}
              className="h-16 flex-col gap-1 rounded-2xl px-0 disabled:bg-transparent disabled:opacity-40"
              aria-pressed={active}
              aria-label={day.toLocaleDateString(i18n.language, {
                dateStyle: "full",
              })}
              disabled={date > todayDateString()}
              onClick={() => setCurrentDate(day)}
            >
              <span className="text-[11px] font-medium uppercase tracking-wide">
                {day
                  .toLocaleDateString(i18n.language, { weekday: "short" })
                  .replace(".", "")}
              </span>
              <span className="font-display text-lg leading-none">
                {day.getDate()}
              </span>
              <span
                className={
                  entryDates.has(date)
                    ? "size-1 rounded-full bg-current"
                    : "size-1"
                }
              />
            </Button>
          );
        })}
      </div>
      <TodayQuickActions
        currentDate={currentDate}
        currentActivityId={dailyTasks.currentActivityId}
        activities={activities}
        getActivityDrawerElapsedMs={dailyTasks.getActivityDrawerElapsedMs}
        onStartActivity={dailyTasks.handleStartActivity}
        onStopActivity={dailyTasks.handleStopActivity}
        onAddManualActivityPeriod={dailyTasks.addManualActivityPeriod}
        onAddQuickMemo={dailyTasks.createOneTimeTask}
        onTasksDataChanged={() => {
          void refreshTasksData();
        }}
      />
      <div className="grid items-start gap-8 px-4 pb-8 pt-4 md:grid-cols-2 md:gap-5 lg:gap-8">
        <section id="reflection" className="min-w-0 scroll-mt-56">
          <h2 className="mb-3 hidden items-center gap-2 text-sm font-semibold text-primary md:flex">
            <BookOpen size={18} />
            {t("desk.reflection")}
          </h2>
          <div className="rounded-3xl border bg-card px-3 py-5 sm:p-6">
            <JournalCard
              key={toDateString(currentDate)}
              currentDate={currentDate}
              journal={journal}
              loadJournalMeta={loadJournalMeta}
            />
          </div>
        </section>
        <section id="plan" className="min-w-0 scroll-mt-56">
          <h2 className="mb-3 hidden items-center gap-2 text-sm font-semibold text-primary md:flex">
            <ListChecks size={18} />
            {t("desk.plan")}
          </h2>
          <div className="rounded-3xl border bg-card/60 p-4 lg:p-6">
            <DailyTasksList
              activities={activities}
              daily={dailyTasks}
              currentDate={currentDate}
              onDateChange={setCurrentDate}
              onTasksDataChanged={() => {
                void refreshTasksData();
              }}
            />
          </div>
        </section>
      </div>

      {editingRunningSession && dailyTasks.runningSession ? (
        <SessionDetailsDialog
          groupId={dailyTasks.runningSession.groupId}
          sessionId={dailyTasks.runningSession.sessionId}
          open
          onOpenChange={(open) => {
            if (!open) setEditingRunningSession(false);
          }}
          onSessionUpdated={() => {
            void dailyTasks.loadActivityPeriods();
          }}
        />
      ) : null}
    </div>
  );
}
