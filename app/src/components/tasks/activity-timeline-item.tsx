import { formatSessionDuration } from "@/lib/activity/utils";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { formatTimeInput } from "@/lib/time-utils";
import { Button } from "@/components/ui/button";

export const TIMELINE_ITEM_NAME_CLASS =
  "block whitespace-normal break-words text-sm";
export const TIMELINE_ITEM_NOTE_CLASS =
  "mt-0.5 block whitespace-pre-wrap break-words text-xs text-muted-foreground";
interface ActivityTimelineItemProps {
  startTime: number;
  longest: number;
  activityName: string;
  groupColor: string;
  intervalMs: number;
  activityId: string;
  note?: string | null;
  untimed?: boolean;
  completedAtIso?: string | null;
  fromPreviousDay?: boolean;
  continuesNextDay?: boolean;
  onStartActivity?: (activityId: string) => void;
  onClick?: () => void;
  className?: string;
}

function ActivityTimelineItem({
  startTime,
  longest,
  activityName,
  groupColor,
  intervalMs,
  activityId,
  note,
  untimed = false,
  completedAtIso,
  fromPreviousDay = false,
  continuesNextDay = false,
  onStartActivity,
  onClick,
  className = "",
}: ActivityTimelineItemProps) {
  const { t } = useTranslation("today");
  const hasPlayAction = !!onStartActivity && !untimed;
  const trimmedNote = note?.trim() || "";
  const clockTime =
    untimed && !completedAtIso
      ? ""
      : formatTimeInput(new Date(startTime).toISOString()).slice(0, 5);
  const time = formatSessionDuration(intervalMs);
  return (
    <div className={"session-row flex items-center gap-2 " + className}>
      <Button
        variant="bare"
        className="grid h-auto min-h-11 min-w-0 flex-1 grid-cols-[5ch_14px_minmax(0,1fr)_auto] items-center gap-2 p-0 text-left text-sm font-medium tabular-nums"
        onClick={onClick}
      >
        <time className="text-[13px] text-muted-foreground">{clockTime}</time>
        <span
          className="rail relative grid place-items-center self-stretch before:absolute before:inset-y-0 before:border-l before:border-dashed before:border-line-strong/30"
          aria-hidden
        >
          <i
            className="relative size-2 rounded-full ring-[3px] ring-background"
            style={{ background: groupColor }}
          />
        </span>
        <span className="min-w-0 py-[9px] leading-tight">
          <span className={TIMELINE_ITEM_NAME_CLASS}>{activityName}</span>
          {fromPreviousDay || continuesNextDay ? (
            <span className={TIMELINE_ITEM_NOTE_CLASS}>
              {[
                fromPreviousDay ? t("timelineItem.fromPreviousDay") : null,
                continuesNextDay ? t("timelineItem.continuesNextDay") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : null}
          {trimmedNote ? (
            <span className={TIMELINE_ITEM_NOTE_CLASS}>{trimmedNote}</span>
          ) : null}
          {!untimed && (
            <i
              aria-hidden
              className="mt-1 block h-[3px] min-w-1 rounded opacity-65"
              style={{
                width: (100 * intervalMs) / longest + "%",
                background: groupColor,
              }}
            />
          )}
        </span>
        {!hasPlayAction && !untimed && (
          <strong className="text-[13px]">{time}</strong>
        )}
      </Button>
      {hasPlayAction && (
        <Button
          variant="ghost"
          className="h-11 min-w-11 px-0 text-[13px] font-bold tabular-nums"
          title={t("timer.start", { name: activityName })}
          aria-label={t("timer.start", { name: activityName }) + ", " + time}
          onClick={() => onStartActivity(activityId)}
        >
          {time}
        </Button>
      )}
    </div>
  );
}
export default memo(ActivityTimelineItem);
