import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogDismiss,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  MilestoneCrest,
  SproutMark,
  type GoalTier,
} from "@/components/ui/keepsake-art";
import {
  getGoalLineage,
  getGoalTier,
  getGoalsAchievedOn,
  useGoalsState,
  type GoalItem,
} from "@/lib/goals/goals-store";
import { rememberJournalJumpDate } from "@/lib/journal/archive";
import {
  formatDateShort,
  fromDateString,
  todayDateString,
} from "@/lib/time-utils";
import { cn } from "@/lib/utils";

function tierKickerKey(tier: GoalTier): string {
  if (tier === "long") return "goals.northStarReached";
  if (tier === "year") return "goals.chapterComplete";
  return "goals.goalReached";
}

function tierTextClass(tier: GoalTier): string {
  if (tier === "long") return "text-gold-text";
  if (tier === "year") return "text-sky";
  return "text-primary";
}

function tierBgClass(tier: GoalTier): string {
  if (tier === "long")
    return "bg-gradient-to-r from-gold/20 via-terracotta/5 to-transparent";
  if (tier === "year")
    return "bg-gradient-to-r from-sky/15 via-gold/5 to-transparent";
  return "bg-gradient-to-r from-primary/15 via-gold/5 to-transparent";
}

/** Compact borderless milestone strip shown on Today (and inside the Journal reader). */
export function GoalMilestoneBanner({
  dateStr,
  compact = false,
}: {
  dateStr: string;
  compact?: boolean;
}) {
  const { t } = useTranslation("you");
  const navigate = useNavigate();
  const { goals } = useGoalsState();
  const achieved = getGoalsAchievedOn(goals, dateStr);
  if (achieved.length === 0) return null;

  return (
    <div className={cn("space-y-2", compact ? "mb-3" : "mb-4")}>
      {achieved.map((goal) => {
        const tier = getGoalTier(goal);
        return (
          <Button
            key={goal.id}
            type="button"
            variant="bare"
            onClick={() => navigate("/you")}
            className={cn(
              "flex h-auto w-full items-center gap-2.5 rounded-2xl text-left transition-transform hover:-translate-y-px",
              compact ? "py-2 pl-2 pr-3" : "py-2.5 pl-2.5 pr-3.5",
              tierBgClass(tier)
            )}
          >
            <MilestoneCrest
              tier={tier}
              className={cn(
                "-rotate-[7deg]",
                compact ? "h-10 w-10" : "h-12 w-12"
              )}
            />
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block text-[10px] font-bold uppercase tracking-[0.12em]",
                  tierTextClass(tier)
                )}
              >
                {t(tierKickerKey(tier))} ✦
              </span>
              <span className="block truncate font-display text-[1.0625rem] font-medium italic leading-tight text-foreground">
                {goal.name}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </Button>
        );
      })}
    </div>
  );
}

/** Quiet sage reminder of the current monthly goal in focus on Today. */
export function TodayFocusNote({
  dateStr,
  hide = false,
}: {
  dateStr: string;
  hide?: boolean;
}) {
  const { t } = useTranslation("you");
  const navigate = useNavigate();
  const { goals, focusId } = useGoalsState();
  if (hide || dateStr !== todayDateString()) return null;
  const focus = goals.find((g) => g.id === focusId && !g.done);
  if (!focus || !dateStr.startsWith(focus.period)) return null;

  return (
    <Button
      type="button"
      variant="bare"
      onClick={() => navigate("/you")}
      className="my-2 flex h-auto w-full items-center gap-2.5 whitespace-normal rounded-xl bg-[linear-gradient(105deg,hsl(var(--sage)),hsl(var(--sage)/.28))] px-3 py-2.5 text-left text-primary"
    >
      <SproutMark className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="my-0.5 block text-xs font-medium text-muted-foreground">
          {t("goals.inFocus")}
        </span>
        <span className="block text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
          {focus.name}
        </span>
      </span>
      <ChevronRight
        className="h-4 w-4 shrink-0 text-muted-foreground"
        aria-hidden
      />
    </Button>
  );
}

/** Compact grouped milestone rosette block rendered between entries in Journal. */
export function JournalMilestoneGroup({ dateStr }: { dateStr: string }) {
  const { t } = useTranslation("you");
  const navigate = useNavigate();
  const { goals } = useGoalsState();
  const achieved = getGoalsAchievedOn(goals, dateStr);
  if (achieved.length === 0) return null;
  const formattedDate = formatDateShort(fromDateString(dateStr));

  return (
    <div className="mx-1.5 my-1 grid gap-1 rounded-2xl bg-muted/55 px-2 py-1.5">
      {achieved.length > 1 ? (
        <span className="px-2 pt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          {t("goals.milestones", {
            date: formattedDate,
            count: achieved.length,
          })}
        </span>
      ) : null}
      {achieved.map((goal) => {
        const tier = getGoalTier(goal);
        return (
          <Button
            key={goal.id}
            type="button"
            variant="bare"
            onClick={() => navigate("/you")}
            className="flex h-auto w-full items-center gap-2.5 rounded-xl py-1.5 pl-1 pr-2 text-left transition-colors hover:bg-foreground/[0.04]"
          >
            <MilestoneCrest
              tier={tier}
              className="h-[34px] w-[34px] -rotate-[5deg]"
            />
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block text-[10px] font-bold uppercase tracking-[0.1em]",
                  tierTextClass(tier)
                )}
              >
                {t(tierKickerKey(tier))}
                {achieved.length === 1 ? ` · ${formattedDate}` : ""}
              </span>
              <span className="block truncate font-display text-[1.0625rem] font-medium italic leading-tight text-foreground">
                {goal.name}
              </span>
            </span>
            <ChevronRight
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </Button>
        );
      })}
    </div>
  );
}

const PETAL_COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--gold))",
  "hsl(var(--terracotta))",
  "hsl(var(--sky))",
];

/** Monumental keepsake celebration dialog opened when a goal or dream is achieved. */
export function GoalCelebrationDialog({
  goal,
  allGoals,
  effortDays = 0,
  onClose,
}: {
  goal: GoalItem | null;
  allGoals: GoalItem[];
  effortDays?: number;
  onClose: () => void;
}) {
  const { t } = useTranslation("you");
  const navigate = useNavigate();
  if (!goal) return null;
  const tier = getGoalTier(goal);
  const chain = getGoalLineage(allGoals, goal);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-sm rounded-3xl bg-background p-6 text-center">
        <DialogDismiss />
        <DialogTitle className="sr-only">{t(tierKickerKey(tier))}</DialogTitle>
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-44 rounded-t-3xl"
          style={{
            background:
              "radial-gradient(ellipse 85% 75% at 50% 25%, hsl(var(--gold) / 0.22), transparent 72%)",
          }}
          aria-hidden
        />
        <div className="relative flex flex-col items-center gap-3 pt-2">
          <div className="relative grid h-28 w-28 place-items-center">
            {Array.from({ length: 14 }, (_, i) => (
              <span
                key={i}
                className="animate-petal-burst absolute h-2.5 w-1.5 rounded-[3px] opacity-0 motion-reduce:hidden"
                style={
                  {
                    backgroundColor: PETAL_COLORS[i % PETAL_COLORS.length],
                    "--petal-angle": `${i * 25.7}deg`,
                    "--petal-delay": `${(i % 5) * 0.08}s`,
                  } as React.CSSProperties
                }
                aria-hidden
              />
            ))}
            <MilestoneCrest
              tier={tier}
              className="animate-press-seal h-24 w-24"
            />
          </div>

          <span
            className={cn(
              "text-[11px] font-bold uppercase tracking-[0.14em]",
              tierTextClass(tier)
            )}
          >
            {t(tierKickerKey(tier))}
          </span>
          <h2 className="font-display text-[1.75rem] font-medium italic leading-tight tracking-[-0.02em] text-foreground">
            {goal.name}
          </h2>
          {chain.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              ↳ {chain.join(" → ")}
            </p>
          ) : null}
          {effortDays > 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("goals.celebration.daysEffort", { count: effortDays })}
            </p>
          ) : goal.completedOn ? (
            <p className="text-xs text-muted-foreground">
              {t("goals.celebration.savedOn", {
                date: formatDateShort(fromDateString(goal.completedOn)),
              })}
            </p>
          ) : null}

          <div className="mt-3 grid w-full gap-1.5">
            <Button
              type="button"
              className="h-11 w-full rounded-full"
              onClick={() => {
                rememberJournalJumpDate(goal.completedOn ?? todayDateString());
                onClose();
                navigate("/");
              }}
            >
              {t("goals.celebration.writeToday")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 w-full rounded-full text-primary"
              onClick={onClose}
            >
              {t("goals.celebration.keepGoing")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
