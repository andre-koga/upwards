import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Calendar } from "lucide-react";
import { getActiveLocaleTag } from "@/lib/i18n";
import { toDateString, todayDateString } from "@/lib/time-utils";
import { JournalDateCalendarDialog } from "@/components/journal/journal-date-calendar-dialog";
import { Button } from "@/components/ui/button";

interface TodayHeaderProps {
  placesRef: (element: HTMLDivElement | null) => void;
  actionsRef: (element: HTMLDivElement | null) => void;
  currentDate: Date;
  onDateChange: (date: Date) => void;
  onPreviousDay: () => void;
  onNextDay: () => void;
  entryDates: Set<string>;
  bookmarkedDates: Set<string>;
  dayEmojis?: Record<string, string>;
  loadJournalMeta: () => Promise<void>;
  /** A session is running: the running card gets its own row under the date. */
  running?: boolean;
  /** The running-session card; a full-width row under the masthead. */
  children?: ReactNode;
}

export default function TodayHeader({
  placesRef,
  actionsRef,
  currentDate,
  onDateChange,
  onPreviousDay,
  onNextDay,
  entryDates,
  bookmarkedDates,
  dayEmojis,
  loadJournalMeta,
  running = false,
  children,
}: TodayHeaderProps) {
  const { t } = useTranslation("nav");
  const { t: tToday } = useTranslation("today");
  const [calendarOpen, setCalendarOpen] = useState(false);

  const locale = getActiveLocaleTag();
  const selected = toDateString(currentDate);
  const today = todayDateString();
  const isSelectedToday = selected === today;
  const weekday = currentDate.toLocaleDateString(locale, { weekday: "long" });
  const longDate = currentDate.toLocaleDateString(locale, {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const prevButton = (
    <Button
      type="button"
      variant="ghost"
      size="iconRoundMd"
      onClick={onPreviousDay}
      className="text-muted-foreground"
      title={tToday("swipe.previousDay")}
      aria-label={tToday("swipe.previousDay")}
    >
      <ChevronLeft className="h-5 w-5" aria-hidden />
    </Button>
  );
  const nextButton = (
    <Button
      type="button"
      variant="ghost"
      size="iconRoundMd"
      onClick={onNextDay}
      disabled={isSelectedToday}
      className="text-muted-foreground disabled:bg-transparent disabled:opacity-30"
      title={
        isSelectedToday ? tToday("swipe.alreadyToday") : tToday("swipe.nextDay")
      }
      aria-label={tToday("swipe.nextDay")}
    >
      <ChevronRight className="h-5 w-5" aria-hidden />
    </Button>
  );

  return (
    <>
      {running && (
        <div className="timer-pin sticky top-[var(--ios-status-shield,0px)] z-[var(--z-chrome)] mb-5 bg-background">
          {children}
        </div>
      )}
      <div className="flex items-center justify-between gap-1 text-[11px] tracking-[0.13em] max-[360px]:text-[10px] max-[360px]:tracking-[0.07em]">
        <Button
          variant="ghost"
          aria-haspopup="dialog"
          onClick={() => setCalendarOpen(true)}
          className="-my-3.5 flex h-11 gap-2 whitespace-normal p-0 text-left text-[length:inherit] font-bold uppercase leading-normal tracking-[inherit] text-primary"
        >
          {longDate}
          <Calendar className="size-[15px]" aria-hidden />
          <span className="sr-only">{t("pickDate")}</span>
        </Button>
        {!isSelectedToday && (
          <Button
            variant="ghost"
            className="-my-3.5 h-11 p-0 text-[length:inherit] font-bold uppercase tracking-[inherit] text-primary"
            onClick={() => onDateChange(new Date(today + "T12:00:00"))}
            aria-label={tToday("header.goToToday")}
          >
            {t("tabs.today")}
          </Button>
        )}
      </div>
      <header className="mb-[22px] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="library-title mt-[7px] first-letter:uppercase max-[360px]:text-[31px]">
            {weekday}
          </h1>
          <div ref={placesRef} />
          <div className="sr-only flex items-center focus-within:not-sr-only">
            {prevButton}
            {nextButton}
          </div>
        </div>
        <div ref={actionsRef} className="shrink-0" />
      </header>
      <JournalDateCalendarDialog
        open={calendarOpen}
        onOpenChange={setCalendarOpen}
        currentDate={currentDate}
        onSelectDate={onDateChange}
        entryDates={entryDates}
        bookmarkedDates={bookmarkedDates}
        dayEmojis={dayEmojis}
        onCalendarOpen={loadJournalMeta}
      />
    </>
  );
}
