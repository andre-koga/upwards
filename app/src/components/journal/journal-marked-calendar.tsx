import { useMemo, useState, type ComponentProps } from "react";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getActiveLocaleTag } from "@/lib/i18n";
import { toDateString, todayDateString } from "@/lib/time-utils";

type JournalMarkedCalendarProps = ComponentProps<typeof Calendar> & {
  /** Days that have something written: marked with a dot. */
  entryDates?: ReadonlySet<string>;
  /** Hearted days: soft terracotta tint and top-right heart badge. */
  bookmarkedDates?: ReadonlySet<string>;
  /** Optional map of YYYY-MM-DD -> day emoji rendered as a tiny tilted sticker. */
  dayEmojis?: Record<string, string>;
};

const NO_DATES: ReadonlySet<string> = new Set();

function emojiTilt(dateStr: string): number {
  let h = 0;
  for (let i = 0; i < dateStr.length; i++)
    h = (h * 31 + dateStr.charCodeAt(i)) | 0;
  return (((Math.abs(h) * 7) % 5) - 2) * 8;
}

/**
 * The shared calendar with journal day markers, emoji stickers, and an inline
 * custom month/year pill grid (no native OS dropdown menus).
 */
export default function JournalMarkedCalendar({
  entryDates = NO_DATES,
  bookmarkedDates = NO_DATES,
  dayEmojis,
  components,
  captionLayout,
  month,
  onMonthChange,
  startMonth,
  endMonth,
  className,
  ...props
}: JournalMarkedCalendarProps) {
  const [pickerMode, setPickerMode] = useState<"days" | "month" | "year">(
    "days"
  );
  const useInlinePicker =
    captionLayout === "dropdown" && Boolean(onMonthChange);
  const activeMonth =
    month ?? new Date(`${todayDateString().slice(0, 7)}-01T12:00:00`);
  const activeYear = activeMonth.getFullYear();
  const activeMonthIdx = activeMonth.getMonth();
  const firstYear = startMonth ? startMonth.getFullYear() : 2020;
  const lastYear = endMonth
    ? endMonth.getFullYear()
    : Number(todayDateString().slice(0, 4));
  const locale = getActiveLocaleTag();

  const monthNames = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) =>
        new Date(2020, i, 1).toLocaleDateString(locale, { month: "short" })
      ),
    [locale]
  );

  const years = useMemo(
    () =>
      Array.from(
        { length: Math.max(1, lastYear - firstYear + 1) },
        (_, i) => firstYear + i
      ),
    [firstYear, lastYear]
  );

  const markedComponents = useMemo(
    () => ({
      ...components,
      DayButton: ({
        day,
        modifiers,
        className: dayBtnClass,
        ...buttonProps
      }: ComponentProps<typeof CalendarDayButton>) => {
        const dateString = toDateString(day.date);
        const isBookmarked = bookmarkedDates.has(dateString);
        const hasEntry = entryDates.has(dateString);
        const emoji = dayEmojis?.[dateString]?.trim();
        return (
          <CalendarDayButton
            day={day}
            modifiers={modifiers}
            className={cn(
              "relative rounded-xl p-0",
              isBookmarked &&
                !modifiers.selected &&
                "bg-terracotta/15 text-terracotta-text hover:bg-terracotta/25",
              dayBtnClass
            )}
            {...buttonProps}
          >
            {buttonProps.children}
            {isBookmarked ? (
              <Heart
                className={cn(
                  "pointer-events-none absolute right-1 top-1 h-2.5 w-2.5 fill-current",
                  modifiers.selected
                    ? "text-primary-foreground"
                    : "text-terracotta-text"
                )}
                aria-hidden
              />
            ) : null}
            {emoji ? (
              <span
                className="pointer-events-none absolute bottom-0.5 left-1/2 -ml-[6.5px] text-[13px] leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.22)]"
                style={{ transform: `rotate(${emojiTilt(dateString)}deg)` }}
                aria-hidden
              >
                {emoji}
              </span>
            ) : hasEntry && !isBookmarked ? (
              <span
                className={cn(
                  "pointer-events-none absolute bottom-1.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full",
                  modifiers.selected
                    ? "bg-primary-foreground"
                    : "bg-terracotta-text"
                )}
                aria-hidden
              />
            ) : null}
          </CalendarDayButton>
        );
      },
    }),
    [components, entryDates, bookmarkedDates, dayEmojis]
  );

  if (useInlinePicker && onMonthChange) {
    const canPrev =
      pickerMode === "days" && (activeYear > firstYear || activeMonthIdx > 0);
    const nextDate = new Date(activeYear, activeMonthIdx + 1, 1);
    const canNext =
      pickerMode === "days" && (!endMonth || nextDate <= endMonth);

    return (
      <div className={cn("p-3", className)}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-full"
            disabled={!canPrev}
            aria-label="Previous month"
            onClick={() =>
              onMonthChange(new Date(activeYear, activeMonthIdx - 1, 1))
            }
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </Button>
          <div className="inline-flex items-baseline gap-1">
            <Button
              type="button"
              variant="ghost"
              aria-pressed={pickerMode === "month"}
              onClick={() =>
                setPickerMode((m) => (m === "month" ? "days" : "month"))
              }
              className={cn(
                "h-9 rounded-lg px-2.5 font-display text-[1.375rem] font-medium leading-none text-foreground",
                pickerMode === "month" && "bg-sage text-primary"
              )}
            >
              {monthNames[activeMonthIdx]}
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-pressed={pickerMode === "year"}
              onClick={() =>
                setPickerMode((m) => (m === "year" ? "days" : "year"))
              }
              className={cn(
                "h-9 rounded-lg px-2.5 font-display text-[1.1875rem] italic leading-none text-muted-foreground",
                pickerMode === "year" && "bg-sage text-primary"
              )}
            >
              {activeYear}
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-10 w-10 rounded-full"
            disabled={!canNext}
            aria-label="Next month"
            onClick={() => onMonthChange(nextDate)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>

        {pickerMode === "month" ? (
          <div className="grid min-h-[268px] grid-cols-3 content-start gap-2 pt-3">
            {monthNames.map((label, i) => {
              const target = new Date(activeYear, i, 1);
              const disabled = Boolean(
                (endMonth && target > endMonth) ||
                (startMonth && target < startMonth)
              );
              const active = i === activeMonthIdx;
              return (
                <Button
                  key={label}
                  type="button"
                  variant={active ? "default" : "secondary"}
                  disabled={disabled}
                  aria-pressed={active}
                  className="h-12 rounded-xl text-[0.9375rem] font-medium"
                  onClick={() => {
                    onMonthChange(target);
                    setPickerMode("days");
                  }}
                >
                  {label}
                </Button>
              );
            })}
          </div>
        ) : pickerMode === "year" ? (
          <div className="grid max-h-[268px] min-h-[268px] grid-cols-3 content-start gap-2 overflow-y-auto pt-3">
            {years.map((y) => {
              const clampedMonth =
                endMonth && y === endMonth.getFullYear()
                  ? Math.min(activeMonthIdx, endMonth.getMonth())
                  : activeMonthIdx;
              const active = y === activeYear;
              return (
                <Button
                  key={y}
                  type="button"
                  variant={active ? "default" : "secondary"}
                  aria-pressed={active}
                  className="h-12 rounded-xl text-[0.9375rem] font-medium tabular-nums"
                  onClick={() => {
                    onMonthChange(new Date(y, clampedMonth, 1));
                    setPickerMode("days");
                  }}
                >
                  {y}
                </Button>
              );
            })}
          </div>
        ) : (
          <Calendar
            components={markedComponents}
            captionLayout="label"
            hideNavigation
            month={activeMonth}
            onMonthChange={onMonthChange}
            startMonth={startMonth}
            endMonth={endMonth}
            className="w-full bg-transparent p-0"
            formatters={{
              formatWeekdayName: (date) =>
                date.toLocaleDateString(getActiveLocaleTag(), {
                  weekday: "narrow",
                }),
            }}
            classNames={{ month_caption: "hidden" }}
            {...props}
          />
        )}
      </div>
    );
  }

  return (
    <Calendar
      components={markedComponents}
      captionLayout={captionLayout}
      month={month}
      onMonthChange={onMonthChange}
      startMonth={startMonth}
      endMonth={endMonth}
      className={className}
      {...props}
    />
  );
}
