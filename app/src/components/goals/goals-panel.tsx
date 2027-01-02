import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Check, ChevronRight, Plus, Search } from "lucide-react";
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
  PottedPlant,
  RingMark,
  SproutMark,
  type GoalTier,
} from "@/components/ui/keepsake-art";
import { GoalCelebrationDialog } from "@/components/goals/goal-milestones";
import {
  goalAppliesToDate,
  getCurrentGoalBranches,
  getGoalHistory,
  getGoalTier,
  type GoalBranch,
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

import "./goal-hierarchy.css";

const NONE_VALUE = "__none__";

function formatMonthLabel(key: string): string {
  return new Date(`${key}-01T12:00:00`).toLocaleDateString(
    getActiveLocaleTag(),
    { month: "long", year: "numeric" }
  );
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

export function GoalsPanel() {
  const { t } = useTranslation("you");
  const { goals, focusId, welcomedPeriods } = useGoalsState();
  const today = todayDateString();
  const currentMonth = today.slice(0, 7);
  const yearKey = currentMonth.slice(0, 4);
  const [history, setHistory] = useState<GoalTier | null>(null);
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

  const focusGoal =
    goals.find((g) => g.id === focusId && g.period === currentMonth) ?? null;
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

  const longGoals = goals.filter((g) => g.period === "long");
  const yearGoals = goals.filter((g) => g.period === yearKey);
  const monthGoals = goals.filter((g) => g.period === currentMonth);
  const branches = getCurrentGoalBranches(goals, currentMonth);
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

  const renderHorizon = (
    tier: GoalTier,
    period: string,
    label: string,
    kicker: string,
    list: GoalItem[],
    upper: number,
    range: string,
    rings: 1 | 2 | 3
  ) => {
    const done = list.filter((g) => g.done).length;
    const open = list.length - done;
    const pct = list.length
      ? done === list.length
        ? 100
        : Math.min(99, Math.round((done / list.length) * 100))
      : 0;
    return (
      <section className={`goal-horizon tier-${tier}`} data-period={period}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="goal-kicker">
              <RingMark rings={rings} />
              {kicker}
            </span>
            <h2>{label}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl px-1.5 text-xs text-muted-foreground"
              aria-label={t("goals.historyTitle", { period: label })}
              title={t("goals.historyTitle", { period: label })}
              onClick={() => setHistory(tier)}
            >
              {t("goals.history")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 rounded-full bg-sage text-primary"
              aria-label={t("goals.addFor", { period: label })}
              onClick={() => setEditing({ period })}
            >
              <Plus aria-hidden />
            </Button>
          </div>
        </div>
        <div className="goal-horizon-meta">
          <span>
            {t("goals.activeCount", { count: open })}
            {open > upper ? ` · ${t("goals.suggested", { range })}` : ""}
          </span>
          {tier !== "long" && list.length > 0 && (
            <span>
              {pct === 100
                ? t("goals.allComplete")
                : t("goals.compactComplete", { done, total: list.length })}
            </span>
          )}
        </div>
        {tier !== "long" && list.length > 0 && (
          <div
            className="goal-horizon-track"
            role="progressbar"
            aria-label={t("goals.progressFor", { period: label })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <i style={{ width: `${pct}%` }} />
          </div>
        )}
      </section>
    );
  };

  const renderNode = (branch: GoalBranch, inHistory = false) => {
    const { goal, children } = branch;
    const tier = getGoalTier(goal);
    const canFocus = !inHistory && !goal.done && goal.period === currentMonth;
    const linkedAct = goal.activityId
      ? activityById.get(goal.activityId)
      : undefined;
    const tierLabel = t(
      tier === "long"
        ? "goals.longTerm"
        : tier === "year"
          ? "goals.yearly"
          : "goals.monthly"
    );
    return (
      <li key={goal.id} className={`goal-node tier-${tier}`}>
        <div className={cn("goal-node-card", goal.done && "is-done")}>
          <Button
            type="button"
            variant="bare"
            className="goal-node-check"
            aria-label={t(
              goal.done ? "goals.reopenGoal" : "goals.completeGoal",
              { name: goal.name }
            )}
            aria-pressed={Boolean(goal.done)}
            onClick={() => {
              if (inHistory && !goal.done) setHistory(null);
              handleToggle(goal.id);
            }}
          >
            <span className="goal-check" aria-hidden>
              {goal.done && <Check className="size-[15px] stroke-[2.6]" />}
            </span>
          </Button>
          <Button
            type="button"
            variant="bare"
            className="goal-node-body"
            onClick={() => {
              if (inHistory) setHistory(null);
              if (tier === "long") setEditing({ goal, period: goal.period });
              else setTrailGoal(goal);
            }}
          >
            {!inHistory && <span className="goal-kicker">{tierLabel}</span>}
            <strong>{goal.name}</strong>
            {linkedAct && (
              <small>
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: linkedAct.color }}
                  aria-hidden
                />
                {linkedAct.label}
              </small>
            )}
          </Button>
          {canFocus && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "size-9 shrink-0 rounded-full",
                goal.id === focusId
                  ? "bg-sage text-primary"
                  : "text-muted-foreground"
              )}
              aria-label={t("goals.focusButton", { name: goal.name })}
              aria-pressed={goal.id === focusId}
              title={t("goals.showOnToday")}
              onClick={() => toggleGoalFocus(goal.id)}
            >
              <SproutMark filled={goal.id === focusId} />
            </Button>
          )}
        </div>
        {children.length > 0 && (
          <ul className="goal-branches">
            {children.map((child) => renderNode(child))}
          </ul>
        )}
      </li>
    );
  };

  const archive = history ? getGoalHistory(goals, history, currentMonth) : [];
  const archivePeriods = [...new Set(archive.map((g) => g.period))];
  const archiveLabel = t(
    history === "long"
      ? "goals.longTerm"
      : history === "year"
        ? "goals.yearly"
        : "goals.monthly"
  );

  return (
    <div>
      <h1 className="library-title">{t("title")}</h1>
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

      <div className="goal-horizons">
        {renderHorizon(
          "long",
          "long",
          t("goals.longTerm"),
          t("goals.northStar"),
          longGoals,
          5,
          "3–5",
          3
        )}
        {renderHorizon(
          "year",
          yearKey,
          yearKey,
          t("goals.thisYear"),
          yearGoals,
          8,
          "5–8",
          2
        )}
        {renderHorizon(
          "month",
          currentMonth,
          formatMonthLabel(currentMonth),
          t("goals.thisMonth"),
          monthGoals,
          4,
          "2–4",
          1
        )}
      </div>
      {branches.length ? (
        <ul className="goal-tree">
          {branches.map((branch) => renderNode(branch))}
        </ul>
      ) : (
        <p className="py-2 text-sm text-muted-foreground">
          {t("goals.noCurrent")}
        </p>
      )}

      {history && (
        <Dialog open onOpenChange={(open) => !open && setHistory(null)}>
          <DialogContent panel>
            <DialogDismiss />
            <DialogTitle className="pr-8">
              {t("goals.historyTitle", { period: archiveLabel })}
            </DialogTitle>
            {archivePeriods.length ? (
              archivePeriods.map((period) => (
                <section key={period} className="goal-history-group">
                  <h3>
                    {period === "long"
                      ? t("goals.completed")
                      : period.length === 4
                        ? period
                        : formatMonthLabel(period)}
                    {period !== "long" &&
                    period > (history === "year" ? yearKey : currentMonth)
                      ? ` · ${t("goals.upcoming")}`
                      : ""}
                  </h3>
                  <ul className="goal-tree">
                    {archive
                      .filter((g) => g.period === period)
                      .map((goal) => renderNode({ goal, children: [] }, true))}
                  </ul>
                </section>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                {t("goals.noHistory")}
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}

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
              {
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
              }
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

function GoalActivityPicker({
  value,
  onValueChange,
  activities,
}: {
  value: string;
  onValueChange: (value: string) => void;
  activities: LinkableActivityOption[];
}) {
  const { t } = useTranslation("you");
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = activities.find((a) => a.id === value);
  const matches = activities.filter((a) =>
    `${a.label} ${a.project ?? ""}`
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase())
  );
  const label =
    selected?.label ??
    t(
      value === NONE_VALUE
        ? "goals.form.noActivity"
        : "goals.form.unavailableActivity"
    );
  const choose = (id: string) => {
    onValueChange(id);
    setExpanded(false);
    setQuery("");
    triggerRef.current?.focus();
  };
  return (
    <div className="space-y-1.5">
      <Label>{t("goals.form.activityLabel")}</Label>
      <div className="rounded-xl border border-border px-2.5">
        <Button
          ref={triggerRef}
          type="button"
          variant="bare"
          aria-expanded={expanded}
          aria-label={`${t("goals.form.activityLabel")}: ${label}`}
          className="flex h-auto min-h-11 w-full justify-between gap-2 whitespace-normal text-left"
          onClick={() => {
            setExpanded(!expanded);
            setQuery("");
          }}
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
          <ChevronRight
            className={cn("size-4", expanded && "rotate-90")}
            aria-hidden
          />
        </Button>
        {expanded && (
          <>
            <div className="relative">
              <Search
                className="absolute left-3 top-3.5 size-4 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                aria-label={t("goals.form.searchActivity")}
                placeholder={t("goals.form.searchActivity")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-11 pl-9 text-base"
              />
            </div>
            <div className="my-1 max-h-[min(224px,32dvh)] overflow-y-auto">
              {!query.trim() && (
                <Button
                  type="button"
                  variant="ghost"
                  aria-pressed={value === NONE_VALUE}
                  className="h-11 w-full justify-between text-left"
                  onClick={() => choose(NONE_VALUE)}
                >
                  {t("goals.form.noActivity")}
                  {value === NONE_VALUE && <Check className="size-4" />}
                </Button>
              )}
              {matches.map((a) => (
                <Button
                  key={a.id}
                  type="button"
                  variant="ghost"
                  aria-pressed={a.id === value}
                  className="h-auto min-h-11 w-full justify-start gap-2 whitespace-normal px-2 py-1 text-left"
                  onClick={() => choose(a.id)}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: a.color }}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {a.label}
                    {a.project && (
                      <small className="block text-xs font-normal text-muted-foreground">
                        {a.project}
                      </small>
                    )}
                  </span>
                  {value === a.id && <Check className="size-4" aria-hidden />}
                </Button>
              ))}
              {!matches.length && (
                <p className="px-2 py-3 text-xs text-muted-foreground">
                  {t("goals.form.noMatchingActivities")}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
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
  const [saveFailed, setSaveFailed] = useState(false);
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
              setSaveFailed(true);
              return;
            }
            onClose();
          }}
        >
          {saveFailed && (
            <p role="alert" className="text-sm text-destructive">
              {t("goals.form.saveFailed")}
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
          <GoalActivityPicker
            value={activityId}
            onValueChange={setActivityId}
            activities={activities}
          />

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
          <GoalActivityPicker
            value={activityId}
            onValueChange={setActivityId}
            activities={activities}
          />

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
