import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDismiss,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import JournalMarkedCalendar from "@/components/journal/journal-marked-calendar";
import { fromDateString, todayDateString } from "@/lib/time-utils";

export interface JournalDateCalendarDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentDate: Date;
  onSelectDate: (date: Date) => void;
  entryDates?: Set<string>;
  bookmarkedDates?: Set<string>;
  dayEmojis?: Record<string, string>;
  /** Called when the dialog opens (e.g. refresh journal meta for markers). */
  onCalendarOpen?: () => void;
}

export function JournalDateCalendarDialog({
  open,
  onOpenChange,
  currentDate,
  onSelectDate,
  entryDates = new Set(),
  bookmarkedDates = new Set(),
  dayEmojis,
  onCalendarOpen,
}: JournalDateCalendarDialogProps) {
  const { t } = useTranslation("nav");
  const effectiveToday = fromDateString(todayDateString());
  const [calendarMonth, setCalendarMonth] = useState(currentDate);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setCalendarMonth(currentDate);
      onCalendarOpen?.();
    }
    prevOpenRef.current = open;
  }, [open, currentDate, onCalendarOpen]);

  const handleDaySelect = (date: Date | undefined) => {
    if (!date) return;
    onSelectDate(date);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent panel className="day-picker">
        <DialogTitle>{t("chooseDay")}</DialogTitle>
        <DialogDismiss />
        <JournalMarkedCalendar
          entryDates={entryDates}
          bookmarkedDates={bookmarkedDates}
          dayEmojis={dayEmojis}
          mode="single"
          selected={currentDate}
          onSelect={handleDaySelect}
          month={calendarMonth}
          onMonthChange={setCalendarMonth}
          disabled={{ after: effectiveToday }}
          captionLayout="dropdown"
          startMonth={new Date(2020, 0)}
          endMonth={effectiveToday}
          showOutsideDays={false}
          fixedWeeks
          className="w-full p-0 [--cell-size:3rem]"
        />
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            className="h-11 px-0 font-bold text-primary"
            onClick={() => handleDaySelect(effectiveToday)}
          >
            {t("returnToday")}
          </Button>
          <span className="text-xs text-muted-foreground">
            <span className="text-terracotta-text">●</span> {t("entryMarker")} ·{" "}
            <span className="text-terracotta-text">♥</span>{" "}
            {t("favoriteMarker")}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
