import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { Plus, Play } from "lucide-react";
import { formatTimerDisplay } from "@/lib/activity";
import type { Activity, ActivityGroup } from "@/lib/db/types";
import { getActivityDisplayName } from "@/lib/activity";
import { DEFAULT_GROUP_COLOR } from "@/lib/color-utils";
import type { DailyTaskInteractionState } from "@/lib/activity";

interface DailyTaskActivityPillProps {
  hideTimer: boolean;
  isToday: boolean;
  activity: Activity;
  group: ActivityGroup | undefined;
  timeSpent: number;
  isCurrentActivity: boolean;
  isPaused: boolean;
  interaction: DailyTaskInteractionState;
  isDayComplete: boolean;
  onNameClick: () => void;
  onStartActivity: (activityId: string) => void;
  onStopActivity: () => void;
  onManualEntry?: (activityId: string) => void;
}

export default function DailyTaskActivityPill({
  hideTimer,
  isToday,
  activity,
  group,
  timeSpent,
  isCurrentActivity,
  isPaused,
  interaction,
  isDayComplete,
  onNameClick,
  onStartActivity,
  onStopActivity,
  onManualEntry,
}: DailyTaskActivityPillProps) {
  const groupColor = group?.color || DEFAULT_GROUP_COLOR;
  const { t } = useTranslation("today");
  const { t: projects } = useTranslation("projects");
  const name = getActivityDisplayName(activity, group);
  const canUseTimer = interaction.canUseTimer && !isPaused && !hideTimer;
  const tool =
    "size-11 shrink-0 rounded-full p-0 text-primary [&_svg]:size-[17px]";
  return (
    <div className="flex items-center">
      <Button
        variant="bare"
        disabled={!interaction.canClickName}
        onClick={onNameClick}
        className="grid h-auto min-h-11 min-w-0 flex-1 grid-cols-1 justify-items-start gap-px whitespace-normal px-1 py-[9px] text-left text-base font-medium leading-[1.45] [overflow-wrap:anywhere]"
      >
        <span
          className={
            isDayComplete ? "text-muted-foreground line-through" : undefined
          }
        >
          {name}
        </span>
        <span className="flex items-center gap-1 text-xs font-medium leading-[1.45] text-muted-foreground">
          <span
            aria-hidden
            className="mr-0.5 size-1.5 shrink-0 rounded-full"
            style={{ background: groupColor }}
          />
          {group?.name}
          {isPaused && " · " + projects("taskItem.pausedForDay")}
        </span>
      </Button>
      {canUseTimer && onManualEntry && (
        <Button
          variant="ghost"
          aria-label={t("manualFor", { name })}
          title={t("timer.manualEntry")}
          className={tool}
          onClick={() => onManualEntry(activity.id)}
        >
          <Plus aria-hidden />
        </Button>
      )}
      {canUseTimer && isToday && !interaction.retiredKind && (
        <Button
          variant="ghost"
          className={
            isCurrentActivity ? "h-11 px-0 font-semibold text-primary" : tool
          }
          aria-label={t(isCurrentActivity ? "timer.stop" : "timer.start", {
            name,
          })}
          title={formatTimerDisplay(timeSpent)}
          onClick={() =>
            isCurrentActivity ? onStopActivity() : onStartActivity(activity.id)
          }
        >
          {isCurrentActivity ? t("stopShort") : <Play aria-hidden />}
        </Button>
      )}
    </div>
  );
}
