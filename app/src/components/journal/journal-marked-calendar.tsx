import { useMemo, type ComponentProps } from "react";
import { Heart } from "lucide-react";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { toDateString } from "@/lib/time-utils";

type JournalMarkedCalendarProps = ComponentProps<typeof Calendar> & {
  /** Days that have something written: marked with a dot. */
  entryDates?: ReadonlySet<string>;
  /** Hearted days: marked with a heart instead. */
  bookmarkedDates?: ReadonlySet<string>;
};

const NO_DATES: ReadonlySet<string> = new Set();

/**
 * The shared calendar with the journal's day markers, so every place that
 * shows a month of the record marks it the same way.
 */
export default function JournalMarkedCalendar({
  entryDates = NO_DATES,
  bookmarkedDates = NO_DATES,
  components,
  ...props
}: JournalMarkedCalendarProps) {
  const markedComponents = useMemo(
    () => ({
      ...components,
      DayButton: ({
        day,
        modifiers,
        className,
        ...buttonProps
      }: ComponentProps<typeof CalendarDayButton>) => {
        const dateString = toDateString(day.date);
        const isBookmarked = bookmarkedDates.has(dateString);
        const hasEntry = entryDates.has(dateString);
        return (
          <CalendarDayButton
            day={day}
            modifiers={modifiers}
            className={cn(
              "relative rounded-xl p-0",
              isBookmarked &&
                !modifiers.selected &&
                "bg-terracotta/15 text-terracotta-text hover:bg-terracotta/25",
              className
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
            {hasEntry && !isBookmarked ? (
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
    [components, entryDates, bookmarkedDates]
  );

  return <Calendar components={markedComponents} {...props} />;
}
