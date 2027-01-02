import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Calendar, Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDismiss,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormSelectField } from "@/components/forms/form-select-field";
import {
  CompletionStamp,
  PottedPlant,
  RingMark,
  SproutMark,
} from "@/components/ui/keepsake-art";
import { GoalCelebrationDialog } from "@/components/goals/goal-milestones";
import {
  ACTIVE_GOAL_LIMIT,
  goalAppliesToDate,
  countActiveGoals,
  deleteGoalItem,
  getGoalLineage,
  markPeriodWelcomed,
  saveGoalItem,
  toggleGoalDone,
  toggleGoalFocus,
  useGoalsState,
  type GoalItem,
} from "@/lib/goals/goals-store";
import {
  loadGoalProgressDays,
  loadLinkableActivities,
  type GoalProgressDay,
  type LinkableActivityOption,
} from "@/lib/goals/goal-activity";
import { rememberJournalJumpDate } from "@/lib/journal/archive";
import { getActiveLocaleTag } from "@/lib/i18n";
import {
  formatDateShort,
  fromDateString,
  todayDateString,
} from "@/lib/time-utils";
import { cn } from "@/lib/utils";

const NONE_VALUE = "__none__";

function formatMonthLabel(key: string): string {
  return new Date(`${key}-01T12:00:00`).toLocaleDateString(
    getActiveLocaleTag(),
    { month: "long", year: "numeric" }
  );
}

function shiftMonthKey(key: string, delta: number): string {
  const d = new Date(`${key}-01T12:00:00`);
  d.setMonth(d.getMonth() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatEffort(day: GoalProgressDay): string {
  const parts: string[] = [];
  if (day.count > 0) parts.push(`${day.count}×`);
  if (day.seconds > 0) {
    const h = Math.floor(day.seconds / 3600);
    const m = Math.floor(day.seconds / 60) % 60;
    const s = day.seconds % 60;
    const dur = [
      h ? `${h}h` : "",
      m ? `${m}m` : "",
      !h && !m && s ? `${s}s` : "",
    ]
      .filter(Boolean)
      .join(" ");
    if (dur) parts.push(dur);
  }
  return parts.join(" · ");
}

function CapacityDots({
  count,
  isLong,
  tone,
}: {
  count: number;
  isLong: boolean;
  tone: "gold" | "sky" | "green";
}) {
  const { t } = useTranslation("you");
  const full = count >= ACTIVE_GOAL_LIMIT;
  const label = full
    ? t("goals.capFull", { count, max: ACTIVE_GOAL_LIMIT })
    : isLong
      ? t("goals.capDreams", { count, max: ACTIVE_GOAL_LIMIT })
      : t("goals.capOpen", { count, max: ACTIVE_GOAL_LIMIT });
  const filledClass =
    full || tone === "gold"
      ? "bg-gold border-gold"
      : tone === "sky"
        ? "bg-sky border-sky"
        : "bg-primary border-primary";
  return (
    <div
      className={cn(
        "mb-2.5 inline-flex items-center gap-2 text-xs font-medium",
        full ? "text-gold-text" : "text-muted-foreground"
      )}
      aria-label={label}
    >
      <span className="inline-flex gap-1" aria-hidden>
        {Array.from({ length: ACTIVE_GOAL_LIMIT }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-[7px] w-[7px] rounded-full border-[1.5px] border-input/70",
              i < count && filledClass
            )}
          />
        ))}
      </span>
      <span>{label}</span>
    </div>
  );
}

function HorizonFlow() {
  return (
    <div
      className="grid justify-items-center pb-1.5 pt-2.5 text-muted-foreground/60"
      aria-hidden
    >
      <span className="grid h-6 w-6 place-items-center rounded-full border border-dashed border-border text-xs leading-none">
        ↓
      </span>
    </div>
  );
}

export function GoalsPanel() {
  const { t } = useTranslation("you");
  const { goals, focusId, welcomedPeriods } = useGoalsState();
  const today = todayDateString();
  const currentMonth = today.slice(0, 7);
  const currentYear = Number(today.slice(0, 4));
  const nextMonthKey = shiftMonthKey(currentMonth, 1);
  const nextMonthName = new Date(
    `${nextMonthKey}-01T12:00:00`
  ).toLocaleDateString(getActiveLocaleTag(), { month: "long" });

  const [monthKey, setMonthKey] = useState(currentMonth);
  const [yearNum, setYearNum] = useState(currentYear);
  const [activities, setActivities] = useState<LinkableActivityOption[]>([]);
  const [focusProgress, setFocusProgress] = useState<{
    id: string;
    activityId: string;
    days: GoalProgressDay[];
  } | null>(null);
  const [choosingFocus, setChoosingFocus] = useState(false);
  const [editing, setEditing] = useState<{
    goal?: GoalItem;
    period: string;
  } | null>(null);
  const [trailGoal, setTrailGoal] = useState<GoalItem | null>(null);
  const [celebrating, setCelebrating] = useState<{
    goal: GoalItem;
    effortDays: number;
  } | null>(null);
  const [welcomeKey, setWelcomeKey] = useState<string | null>(() => {
    if (today.endsWith("-01") && !welcomedPeriods.includes(currentMonth)) {
      return currentMonth;
    }
    return null;
  });

  useEffect(() => {
    let cancelled = false;
    void loadLinkableActivities().then((items) => {
      if (!cancelled) setActivities(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activityById = useMemo(
    () => new Map(activities.map((a) => [a.id, a])),
    [activities]
  );

  const focusGoal = useMemo(
    () =>
      goals.find((g) => g.id === focusId && g.period === currentMonth) ?? null,
    [goals, focusId, currentMonth]
  );
  const focusParent = focusGoal?.parentId
    ? goals.find((g) => g.id === focusGoal.parentId)
    : undefined;

  const focusDays =
    focusGoal &&
    focusProgress?.id === focusGoal.id &&
    focusGoal.activityId &&
    focusProgress.activityId === focusGoal.activityId
      ? focusProgress.days
      : [];
  const focusChoices = goals.filter(
    (g) => g.period === currentMonth && !g.done
  );

  useEffect(() => {
    if (!focusGoal?.activityId) return;
    const activityId = focusGoal.activityId;
    let cancelled = false;
    void loadGoalProgressDays(focusGoal).then((rows) => {
      if (!cancelled)
        setFocusProgress({ id: focusGoal.id, activityId, days: rows });
    });
    return () => {
      cancelled = true;
    };
  }, [focusGoal]);

  const yearKey = String(yearNum);
  const longGoals = goals.filter((g) => g.period === "long");
  const yearGoals = goals.filter((g) => g.period === yearKey);
  const monthGoals = goals.filter((g) => g.period === monthKey);
  const openFocusPicker = () => {
    if (focusChoices.length) setChoosingFocus(true);
    else setEditing({ period: currentMonth });
  };

  const handleToggle = (id: string) => {
    const updated = toggleGoalDone(id);
    if (updated?.done) {
      void loadGoalProgressDays(updated).then((rows) => {
        setCelebrating({ goal: updated, effortDays: rows.length });
      });
    }
  };

  const renderProgressBar = (list: GoalItem[], tone: "sky" | "green") => {
    if (list.length === 0) return null;
    const done = list.filter((g) => g.done).length;
    const pct =
      done === list.length
        ? 100
        : Math.min(99, Math.round((done / list.length) * 100));
    return (
      <div className="mb-2.5 mt-1 space-y-[5px]">
        <div className="flex min-h-[30px] items-center justify-between text-xs font-medium text-muted-foreground">
          {pct === 100 ? (
            <CompletionStamp kind="goals" label={t("goals.allComplete")} />
          ) : (
            <span>
              {t("goals.completeCount", { done, total: list.length })}
            </span>
          )}
          <strong
            className={cn(
              "text-sm font-semibold tabular-nums",
              tone === "sky" ? "text-sky" : "text-primary"
            )}
          >
            {pct}%
          </strong>
        </div>
        <div
          className="h-[7px] overflow-hidden rounded-full bg-sage"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-500 ease-out",
              tone === "sky" ? "bg-sky" : "bg-primary"
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  };

  const renderAddButton = (period: string, label: string, list: GoalItem[]) => {
    const full = countActiveGoals(list, period) >= ACTIVE_GOAL_LIMIT;
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={full}
        onClick={() => setEditing({ period })}
        aria-label={
          full ? t("goals.finishFirst") : t("goals.addFor", { period: label })
        }
        title={
          full ? t("goals.finishFirst") : t("goals.addFor", { period: label })
        }
        className="ml-1 size-[38px] shrink-0 rounded-full bg-sage text-primary disabled:opacity-40"
      >
        <Plus className="h-4 w-4" aria-hidden />
      </Button>
    );
  };

  const longOpen = longGoals.filter((g) => !g.done);
  const longDone = longGoals.filter((g) => g.done);
  const yearOpen = yearGoals.filter((g) => !g.done);
  const yearDone = yearGoals.filter((g) => g.done);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h1 className="library-title">{t("title")}</h1>
        <Button
          type="button"
          variant="ghost"
          className="h-11 shrink-0 gap-1.5 rounded-full px-2 text-sm font-semibold text-primary"
          onClick={() => setWelcomeKey(nextMonthKey)}
        >
          <Calendar className="h-4 w-4" aria-hidden />
          {t("goals.planNext", { month: nextMonthName })}
        </Button>
      </div>

      {/* Focus Hero */}
      <Button
        type="button"
        variant="bare"
        onClick={() =>
          focusGoal && !focusGoal.done
            ? setTrailGoal(focusGoal)
            : openFocusPicker()
        }
        className="mb-2 flex h-auto w-full items-center justify-between gap-2 whitespace-normal rounded-2xl px-0 pb-[22px] pt-4 text-left"
        style={{
          background:
            "radial-gradient(ellipse 22% 48% at 79% 54%, hsl(var(--gold) / 0.15), transparent)",
        }}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-[0.13em] text-primary">
            {focusGoal?.done
              ? t("goals.goalReached")
              : focusGoal
                ? t("goals.inFocus")
                : t("goals.yourFocus")}
          </span>
          <strong className="my-2.5 block max-w-[22ch] whitespace-normal font-display text-[clamp(22px,6.4vw,32px)] font-medium leading-[1.12] tracking-[-0.025em] text-foreground [overflow-wrap:anywhere]">
            {focusGoal ? focusGoal.name : t("goals.whatToGrow")}
          </strong>
          {focusParent ? (
            <span className="-mt-1 mb-2 block text-[13px] font-medium text-muted-foreground">
              ↳ {focusParent.name}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
            {focusGoal?.done
              ? t("goals.chooseNext")
              : focusGoal
                ? focusDays.length > 0
                  ? t("goals.progressDays", { count: focusDays.length })
                  : t("goals.viewGoal")
                : t("goals.chooseGoal")}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </span>
        </span>
        <PottedPlant
          blooms={focusGoal?.done ? 5 : focusDays.length}
          className="h-auto w-[35%] max-w-[158px] shrink-0"
        />
      </Button>

      {/* NORTH STAR · Full-bleed golden horizon */}
      <section
        className="mx-[calc(-1*var(--page-edge))] px-[var(--page-edge)] pb-4 pt-[18px] min-[760px]:rounded-t-3xl"
        style={{
          background:
            "radial-gradient(ellipse 85% 65% at 50% 0%, hsl(var(--gold) / 0.2), transparent 72%), linear-gradient(180deg, hsl(var(--gold) / 0.08), transparent 92%)",
        }}
      >
        <div className="mb-2 flex items-end justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.13em] text-gold-text">
              <RingMark rings={3} />
              {t("goals.northStar")}
            </span>
            <h2 className="font-display text-[clamp(32px,8.8vw,40px)] font-medium leading-[1.08] tracking-[-0.04em]">
              {t("goals.longTerm")}
            </h2>
          </div>
          {renderAddButton("long", t("goals.longTerm"), longGoals)}
        </div>
        <CapacityDots count={longOpen.length} isLong tone="gold" />

        {longOpen.length > 0 ? (
          <div className="mt-1 grid grid-cols-[repeat(auto-fit,minmax(min(136px,100%),1fr))] gap-2.5">
            {longOpen.map((goal) => {
              const linked = yearGoals.filter(
                (y) => y.parentId === goal.id
              ).length;
              const linkedAct = goal.activityId
                ? activityById.get(goal.activityId)
                : undefined;
              return (
                <Button
                  key={goal.id}
                  type="button"
                  variant="bare"
                  onClick={() => setEditing({ goal, period: "long" })}
                  className="flex h-auto min-w-0 flex-col items-start justify-start gap-1.5 whitespace-normal rounded-2xl border border-gold/35 bg-card px-3.5 pb-[15px] pt-3.5 text-left [overflow-wrap:anywhere]"
                  style={{
                    backgroundImage:
                      "radial-gradient(ellipse 70% 70% at 100% 0%, hsl(var(--gold) / 0.16), transparent 75%)",
                  }}
                >
                  <span
                    className="grid h-6 w-6 place-items-center rounded-full bg-gold/20 text-xs text-gold-text"
                    aria-hidden
                  >
                    ✦
                  </span>
                  <strong className="font-display text-[clamp(17px,4.4vw,20px)] font-medium italic leading-[1.18] text-foreground">
                    {goal.name}
                  </strong>
                  {linkedAct && (
                    <span className="flex items-center gap-1.5 text-xs text-gold-text">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: linkedAct.color }}
                      />
                      {linkedAct.label}
                    </span>
                  )}
                  {linked > 0 ? (
                    <span className="text-xs text-gold-text">
                      {t("goals.linkedInYear", {
                        count: linked,
                        year: yearNum,
                      })}
                    </span>
                  ) : null}
                </Button>
              );
            })}
          </div>
        ) : longDone.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">
            {t("goals.empty", { period: t("goals.longTerm") })}
          </p>
        ) : null}

        {longDone.length > 0 ? (
          <div className="mt-2 space-y-1">
            {longDone.map((goal) => (
              <div key={goal.id} className="flex items-center gap-2 py-1">
                <Button
                  type="button"
                  variant="bare"
                  aria-label={t(
                    goal.done ? "goals.reopenGoal" : "goals.completeGoal",
                    { name: goal.name }
                  )}
                  aria-pressed="true"
                  onClick={() => handleToggle(goal.id)}
                  className="grid size-11 shrink-0 place-items-center rounded-full p-0 text-primary-foreground"
                >
                  <span
                    className="grid size-[22px] place-items-center rounded-full bg-gold"
                    aria-hidden
                  >
                    <Check className="size-[15px] stroke-[2.6]" />
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="bare"
                  onClick={() => setEditing({ goal, period: "long" })}
                  className="min-h-11 min-w-0 flex-1 justify-start whitespace-normal p-0 text-left text-sm text-muted-foreground line-through [overflow-wrap:anywhere]"
                >
                  {goal.name}
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <HorizonFlow />

      {/* THIS YEAR */}
      <section className="pt-0.5">
        <div className="mb-2 flex items-end justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.13em] text-sky">
              <RingMark rings={2} />
              {yearNum === currentYear ? t("goals.thisYear") : t("goals.year")}
            </span>
            <h2 className="font-display text-[clamp(34px,9.4vw,44px)] font-medium leading-none tracking-[-0.045em]">
              {yearKey}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-[38px] rounded-full max-[350px]:size-9"
              aria-label={t("goals.previousYear")}
              onClick={() => setYearNum((y) => y - 1)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-[38px] rounded-full max-[350px]:size-9"
              aria-label={t("goals.nextYear")}
              onClick={() => setYearNum((y) => y + 1)}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
            {renderAddButton(yearKey, yearKey, yearGoals)}
          </div>
        </div>
        <CapacityDots count={yearOpen.length} isLong={false} tone="sky" />
        {renderProgressBar(yearGoals, "sky")}

        {yearOpen.length > 0 ? (
          <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(144px,100%),1fr))] gap-2.5">
            {yearOpen.map((goal) => {
              const parent = goal.parentId
                ? goals.find((g) => g.id === goal.parentId)
                : undefined;
              const linkedAct = goal.activityId
                ? activityById.get(goal.activityId)
                : undefined;
              return (
                <article
                  key={goal.id}
                  className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-sky/25 bg-card px-3 pb-3.5 pt-2.5"
                  style={{
                    backgroundImage:
                      "linear-gradient(160deg, hsl(var(--sky) / 0.1), transparent 70%)",
                  }}
                >
                  <Button
                    type="button"
                    variant="bare"
                    aria-label={t(
                      goal.done ? "goals.reopenGoal" : "goals.completeGoal",
                      { name: goal.name }
                    )}
                    aria-pressed="false"
                    onClick={() => handleToggle(goal.id)}
                    className="-ml-1 -mt-0.5 size-[34px] justify-center rounded-full p-0"
                  >
                    <span
                      aria-hidden
                      className="size-[22px] rounded-full border border-input"
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="bare"
                    onClick={() => setTrailGoal(goal)}
                    className="flex h-auto min-w-0 flex-col items-start gap-[5px] whitespace-normal p-0 text-left [overflow-wrap:anywhere]"
                  >
                    <strong className="text-[15px] font-medium leading-[1.28] text-foreground">
                      {goal.name}
                    </strong>
                    {parent ? (
                      <span className="text-xs italic text-muted-foreground">
                        ↳ {parent.name}
                      </span>
                    ) : null}
                    {linkedAct ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: linkedAct.color }}
                          aria-hidden
                        />
                        {linkedAct.label}
                      </span>
                    ) : null}
                  </Button>
                </article>
              );
            })}
          </div>
        ) : yearDone.length === 0 ? (
          <p className="py-2 text-xs text-muted-foreground">
            {t("goals.empty", { period: yearKey })}
          </p>
        ) : null}

        {yearDone.length > 0 ? (
          <div className="mt-2 space-y-1">
            {yearDone.map((goal) => (
              <div key={goal.id} className="flex items-center gap-2 py-1">
                <Button
                  type="button"
                  variant="bare"
                  aria-label={t(
                    goal.done ? "goals.reopenGoal" : "goals.completeGoal",
                    { name: goal.name }
                  )}
                  aria-pressed="true"
                  onClick={() => handleToggle(goal.id)}
                  className="grid size-11 shrink-0 place-items-center rounded-full p-0 text-primary-foreground"
                >
                  <span
                    className="grid size-[22px] place-items-center rounded-full bg-sky"
                    aria-hidden
                  >
                    <Check className="size-[15px] stroke-[2.6]" />
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="bare"
                  onClick={() => setEditing({ goal, period: yearKey })}
                  className="min-h-11 min-w-0 flex-1 justify-start whitespace-normal p-0 text-left text-sm text-muted-foreground line-through [overflow-wrap:anywhere]"
                >
                  {goal.name}
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <HorizonFlow />

      {/* THIS MONTH */}
      <section className="pt-0.5">
        <div className="mb-2 flex items-end justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.13em] text-primary">
              <RingMark rings={1} />
              {monthKey === currentMonth
                ? t("goals.thisMonth")
                : t("goals.month")}
            </span>
            <h2 className="font-display text-[clamp(21px,5.2vw,24px)] font-medium leading-tight tracking-[-0.02em]">
              {formatMonthLabel(monthKey)}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-[38px] rounded-full max-[350px]:size-9"
              aria-label={t("goals.previousMonth")}
              onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-[38px] rounded-full max-[350px]:size-9"
              aria-label={t("goals.nextMonth")}
              onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
            {renderAddButton(monthKey, formatMonthLabel(monthKey), monthGoals)}
          </div>
        </div>
        <CapacityDots
          count={monthGoals.filter((g) => !g.done).length}
          isLong={false}
          tone="green"
        />
        {renderProgressBar(monthGoals, "green")}

        {monthGoals.length > 0 ? (
          <div className="divide-y divide-border">
            {monthGoals.map((goal) => {
              const parent = goal.parentId
                ? goals.find((g) => g.id === goal.parentId)
                : undefined;
              const linkedAct = goal.activityId
                ? activityById.get(goal.activityId)
                : undefined;
              const isFocus = goal.id === focusId && !goal.done;
              return (
                <div key={goal.id} className="flex min-h-14 items-center gap-1">
                  <Button
                    type="button"
                    variant="bare"
                    aria-label={t(
                      goal.done ? "goals.reopenGoal" : "goals.completeGoal",
                      { name: goal.name }
                    )}
                    aria-pressed={Boolean(goal.done)}
                    onClick={() => handleToggle(goal.id)}
                    className={cn(
                      "-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full p-0"
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-[22px] place-items-center rounded-full border",
                        goal.done
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input"
                      )}
                    >
                      {goal.done && (
                        <Check className="size-[15px] stroke-[2.6]" />
                      )}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="bare"
                    onClick={() => setTrailGoal(goal)}
                    className="flex h-auto min-h-14 min-w-0 flex-1 flex-col items-start justify-center gap-1 whitespace-normal px-0 py-2 text-left [overflow-wrap:anywhere]"
                  >
                    <span
                      className={cn(
                        "text-base font-medium leading-snug",
                        goal.done
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      )}
                    >
                      {goal.name}
                    </span>
                    {parent || linkedAct ? (
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                        {parent ? (
                          <span className="italic">↳ {parent.name}</span>
                        ) : null}
                        {linkedAct ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: linkedAct.color }}
                              aria-hidden
                            />
                            {linkedAct.label}
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </Button>
                  {!goal.done && monthKey === currentMonth ? (
                    <Button
                      type="button"
                      variant="bare"
                      aria-label={t("goals.focusButton", { name: goal.name })}
                      aria-pressed={isFocus}
                      title={t("goals.showOnToday")}
                      onClick={() => toggleGoalFocus(goal.id)}
                      className={cn(
                        "h-9 w-9 shrink-0 rounded-full p-0",
                        isFocus
                          ? "bg-sage text-primary"
                          : "text-muted-foreground hover:bg-muted/60"
                      )}
                    >
                      <SproutMark filled={isFocus} />
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="py-2 text-xs text-muted-foreground">
            {t("goals.empty", { period: formatMonthLabel(monthKey) })}
          </p>
        )}
      </section>

      {choosingFocus && (
        <Dialog open onOpenChange={(open) => !open && setChoosingFocus(false)}>
          <DialogContent panel>
            <DialogDismiss />
            <DialogTitle>{t("goals.chooseGoal")}</DialogTitle>
            <div className="grid gap-1">
              {focusChoices.map((goal) => (
                <Button
                  key={goal.id}
                  variant="ghost"
                  className="h-auto min-h-12 justify-start whitespace-normal rounded-xl px-3 py-2 text-left [overflow-wrap:anywhere]"
                  onClick={() => {
                    toggleGoalFocus(goal.id);
                    setChoosingFocus(false);
                  }}
                >
                  <SproutMark />
                  {goal.name}
                </Button>
              ))}
              {focusChoices.length < ACTIVE_GOAL_LIMIT && (
                <Button
                  variant="ghost"
                  className="h-11 justify-start px-3 text-primary"
                  onClick={() => {
                    setChoosingFocus(false);
                    setEditing({ period: currentMonth });
                  }}
                >
                  <Plus size={16} />
                  {t("goals.newMonthlyGoal")}
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {trailGoal ? (
        <GoalTrailDialog
          goal={trailGoal}
          allGoals={goals}
          activity={
            trailGoal.activityId
              ? activityById.get(trailGoal.activityId)
              : undefined
          }
          onClose={() => setTrailGoal(null)}
          onEdit={() => {
            setEditing({ goal: trailGoal, period: trailGoal.period });
            setTrailGoal(null);
          }}
        />
      ) : null}

      {editing ? (
        <GoalEditorDialog
          goal={editing.goal}
          period={editing.period}
          allGoals={goals}
          activities={activities}
          onClose={() => setEditing(null)}
          onCelebrate={(g, effortDays) =>
            setCelebrating({ goal: g, effortDays })
          }
        />
      ) : null}

      {welcomeKey ? (
        <GoalWelcomeDialog
          periodKey={welcomeKey}
          activities={activities}
          onClose={() => {
            markPeriodWelcomed(welcomeKey);
            setWelcomeKey(null);
          }}
          onSaved={(savedPeriod) => {
            markPeriodWelcomed(savedPeriod);
            setMonthKey(savedPeriod);
            setYearNum(Number(savedPeriod.slice(0, 4)));
            setWelcomeKey(null);
          }}
        />
      ) : null}

      <GoalCelebrationDialog
        goal={celebrating?.goal ?? null}
        allGoals={goals}
        effortDays={celebrating?.effortDays ?? 0}
        onClose={() => setCelebrating(null)}
      />
    </div>
  );
}

function GoalTrailDialog({
  goal,
  allGoals,
  activity,
  onClose,
  onEdit,
}: {
  goal: GoalItem;
  allGoals: GoalItem[];
  activity?: LinkableActivityOption;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { t } = useTranslation("you");
  const navigate = useNavigate();
  const [days, setDays] = useState<GoalProgressDay[]>([]);
  const chain = getGoalLineage(allGoals, goal);

  useEffect(() => {
    if (!goal.activityId) return;
    let cancelled = false;
    void loadGoalProgressDays(goal).then((rows) => {
      if (!cancelled) setDays(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [goal]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent panel>
        <DialogDismiss />
        <DialogTitle className="pr-8 font-display text-2xl font-medium leading-tight">
          {goal.name}
        </DialogTitle>
        <div className="mt-2 space-y-3">
          {chain.length > 0 ? (
            <p className="text-xs italic text-muted-foreground">
              ↳ {chain.join(" → ")}
            </p>
          ) : null}
          {activity ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: activity.color }}
                aria-hidden
              />
              {activity.label}
            </p>
          ) : null}
          {days.length > 0 ? (
            <div className="max-h-60 divide-y divide-border/70 overflow-y-auto">
              {days.map((d) => (
                <Button
                  key={d.date}
                  type="button"
                  variant="bare"
                  onClick={() => {
                    rememberJournalJumpDate(d.date);
                    onClose();
                    navigate("/");
                  }}
                  className="flex h-11 w-full items-center justify-between px-1 text-left text-sm"
                >
                  <span>{formatDateShort(fromDateString(d.date))}</span>
                  <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                    {formatEffort(d)}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("goals.form.hint")}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full rounded-full"
            onClick={onEdit}
          >
            {t("goals.form.editTitle")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GoalEditorDialog({
  goal,
  period,
  allGoals,
  activities,
  onClose,
  onCelebrate,
}: {
  goal?: GoalItem;
  period: string;
  allGoals: GoalItem[];
  activities: LinkableActivityOption[];
  onClose: () => void;
  onCelebrate: (g: GoalItem, effortDays: number) => void;
}) {
  const { t } = useTranslation("you");
  const [name, setName] = useState(goal?.name ?? "");
  const [parentId, setParentId] = useState(goal?.parentId ?? NONE_VALUE);
  const [activityId, setActivityId] = useState(goal?.activityId ?? NONE_VALUE);
  const [limitReached, setLimitReached] = useState(false);
  const periodLabel =
    period === "long"
      ? t("goals.longTerm")
      : period.length === 4
        ? period
        : formatMonthLabel(period);

  const parentTarget =
    period === "long"
      ? null
      : period.length === 7
        ? period.slice(0, 4)
        : "long";
  const parentOptions = parentTarget
    ? allGoals.filter((g) => g.period === parentTarget)
    : [];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent panel>
        <DialogDismiss />
        <DialogTitle className="pr-8">
          {goal ? t("goals.form.editTitle") : t("goals.form.newTitle")}
        </DialogTitle>
        <form
          className="mt-3 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const saved = saveGoalItem({
              id: goal?.id,
              period,
              name,
              parentId: parentId === NONE_VALUE ? null : parentId,
              activityId: activityId === NONE_VALUE ? null : activityId,
            });
            if (!saved) {
              setLimitReached(true);
              return;
            }
            onClose();
          }}
        >
          {limitReached && (
            <p role="alert" className="text-sm text-destructive">
              {t("goals.form.maxBody", {
                period: periodLabel,
                max: ACTIVE_GOAL_LIMIT,
              })}
            </p>
          )}
          <p className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">
            {periodLabel}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="goal-name">{t("goals.form.goalLabel")}</Label>
            <Input
              id="goal-name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("goals.form.goalPlaceholder")}
              className="h-12 rounded-xl"
            />
          </div>
          {parentOptions.length > 0 ? (
            <FormSelectField
              id="goal-parent"
              label={
                period.length === 7
                  ? t("goals.form.parentYear", { year: period.slice(0, 4) })
                  : t("goals.form.parentLong")
              }
              value={parentId}
              onValueChange={setParentId}
              options={[
                { value: NONE_VALUE, label: t("goals.form.noParent") },
                ...parentOptions.map((opt) => ({
                  value: opt.id,
                  label: opt.name,
                })),
              ]}
            />
          ) : null}
          {activities.length > 0 ? (
            <FormSelectField
              id="goal-activity"
              label={t("goals.form.activityLabel")}
              value={activityId}
              onValueChange={setActivityId}
              options={[
                { value: NONE_VALUE, label: t("goals.form.noActivity") },
                ...activities.map((act) => ({
                  value: act.id,
                  label: act.label,
                })),
              ]}
            />
          ) : null}
          <div className="grid gap-2 pt-1">
            <Button type="submit" className="h-11 w-full rounded-full">
              {t("goals.form.save")}
            </Button>
            {goal && goal.period === "long" ? (
              <Button
                type="button"
                variant="secondary"
                className="h-11 w-full rounded-full"
                onClick={() => {
                  const updated = toggleGoalDone(goal.id);
                  onClose();
                  if (updated?.done) {
                    void loadGoalProgressDays(updated).then((rows) => {
                      onCelebrate(updated, rows.length);
                    });
                  }
                }}
              >
                {goal.done
                  ? t("goals.form.reopenDream")
                  : t("goals.form.markDream")}
              </Button>
            ) : null}
            {goal ? (
              <Button
                type="button"
                variant="ghost"
                className="h-10 w-full rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  deleteGoalItem(goal.id);
                  onClose();
                }}
              >
                {t("goals.form.delete")}
              </Button>
            ) : null}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function GoalWelcomeDialog({
  periodKey,
  activities,
  onClose,
  onSaved,
}: {
  periodKey: string;
  activities: LinkableActivityOption[];
  onClose: () => void;
  onSaved: (periodKey: string) => void;
}) {
  const { t } = useTranslation("you");
  const isJanuary = periodKey.endsWith("-01");
  const year = periodKey.slice(0, 4);
  const monthName = new Date(`${periodKey}-01T12:00:00`).toLocaleDateString(
    getActiveLocaleTag(),
    { month: "long" }
  );
  const [yearGoal, setYearGoal] = useState("");
  const [monthGoal, setMonthGoal] = useState("");
  const [activityId, setActivityId] = useState(NONE_VALUE);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="goal-welcome bg-background">
        <DialogDismiss />
        <DialogTitle className="font-display text-2xl font-medium">
          {isJanuary
            ? t("goals.welcome.helloYear", { year })
            : t("goals.welcome.helloMonth", { month: monthName })}
        </DialogTitle>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!yearGoal.trim() && !monthGoal.trim()) return;
            const chosenActivity =
              activityId === NONE_VALUE ? null : activityId;
            const savedYear = yearGoal.trim()
              ? saveGoalItem({
                  period: year,
                  name: yearGoal,
                  activityId: monthGoal.trim() ? null : chosenActivity,
                })
              : null;
            if (monthGoal.trim()) {
              saveGoalItem({
                period: periodKey,
                name: monthGoal,
                parentId: savedYear?.id ?? null,
                activityId: chosenActivity,
              });
            }
            onSaved(periodKey);
          }}
        >
          <img
            alt=""
            className="w-full rounded-[14px]"
            width="600"
            height="210"
            src={isJanuary ? "/welcome-0.svg" : "/welcome-1.svg"}
          />
          <p className="font-display text-[25px] font-medium leading-[1.1] tracking-tight text-foreground">
            {t("goals.welcome.prompt")}
          </p>
          {isJanuary ? (
            <div className="space-y-1.5">
              <Label htmlFor="welcome-year">
                {t("goals.welcome.thisYearLabel")}
              </Label>
              <Input
                id="welcome-year"
                value={yearGoal}
                onChange={(e) => setYearGoal(e.target.value)}
                placeholder={t("goals.welcome.thisYearPlaceholder", { year })}
                className="h-12 rounded-xl"
              />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="welcome-month">
              {t("goals.welcome.inMonthLabel", { month: monthName })}
            </Label>
            <Input
              id="welcome-month"
              required={!isJanuary}
              value={monthGoal}
              onChange={(e) => setMonthGoal(e.target.value)}
              placeholder={t("goals.welcome.inMonthPlaceholder")}
              className="h-12 rounded-xl"
            />
          </div>
          {activities.length > 0 ? (
            <FormSelectField
              id="welcome-activity"
              label={t("goals.form.activityLabel")}
              value={activityId}
              onValueChange={setActivityId}
              options={[
                { value: NONE_VALUE, label: t("goals.form.noActivity") },
                ...activities.map((act) => ({
                  value: act.id,
                  label: act.label,
                })),
              ]}
            />
          ) : null}
          <div className="grid gap-1.5 pt-1">
            <Button type="submit" className="h-11 w-full rounded-full">
              {isJanuary
                ? t("goals.welcome.saveBoth")
                : t("goals.welcome.saveOne")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-10 w-full rounded-full text-primary"
              onClick={onClose}
            >
              {t("goals.welcome.later")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Reuse the same trail and goal editor as You, without leaving the selected day.
export function JournalGoalProgress({ date }: { date: string }) {
  const { t } = useTranslation("journal");
  const { goals } = useGoalsState();
  const [steps, setSteps] = useState<
    { goal: GoalItem; day: GoalProgressDay }[]
  >([]);
  const [activities, setActivities] = useState<LinkableActivityOption[]>([]);
  const [trail, setTrail] = useState<GoalItem | null>(null);
  const [edit, setEdit] = useState<GoalItem | null>(null);
  const [celebration, setCelebration] = useState<{
    goal: GoalItem;
    days: number;
  } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const linked = goals.filter(
      (g) => g.activityId && goalAppliesToDate(g, date)
    );
    async function load() {
      const [options, progress] = await Promise.all([
        linked.length ? loadLinkableActivities() : [],
        Promise.all(
          linked.map(async (goal) => {
            const day = (await loadGoalProgressDays(goal)).find(
              (d) => d.date === date
            );
            return day ? [{ goal, day }] : [];
          })
        ),
      ]);
      if (!cancelled) {
        setActivities(options);
        setSteps(progress.flat());
      }
    }
    void load().catch((error) =>
      console.error("Could not read goal progress", error)
    );
    return () => {
      cancelled = true;
    };
  }, [date, goals]);
  const activity = (goal: GoalItem) =>
    activities.find((a) => a.id === goal.activityId);
  return (
    <>
      {steps.map(({ goal, day }) => (
        <Button
          key={goal.id}
          variant="bare"
          onClick={() => setTrail(goal)}
          className="my-3 flex h-auto w-full items-center gap-3 rounded-xl bg-sage/70 p-3 text-left text-primary"
        >
          <SproutMark className="size-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <small className="block">
              {t("archive.goalProgress")} · {formatEffort(day)}
            </small>
            <strong className="block text-sm text-foreground">
              {goal.name}
            </strong>
            <small>{activity(goal)?.label}</small>
          </span>
          <ChevronRight className="size-4" />
        </Button>
      ))}
      {trail && (
        <GoalTrailDialog
          goal={trail}
          allGoals={goals}
          activity={activity(trail)}
          onClose={() => setTrail(null)}
          onEdit={() => {
            setEdit(trail);
            setTrail(null);
          }}
        />
      )}
      {edit && (
        <GoalEditorDialog
          goal={edit}
          period={edit.period}
          allGoals={goals}
          activities={activities}
          onClose={() => setEdit(null)}
          onCelebrate={(goal, days) => setCelebration({ goal, days })}
        />
      )}
      {celebration && (
        <GoalCelebrationDialog
          goal={celebration.goal}
          allGoals={goals}
          effortDays={celebration.days}
          onClose={() => setCelebration(null)}
        />
      )}
    </>
  );
}
