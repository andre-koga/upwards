import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "@/lib/db";
import { collapseRedundantJournalDays } from "@/lib/journal/duplicate-days";
import type { JournalEntry, Memory } from "@/lib/db/types";
import {
  JOURNAL_ARCHIVE_PAGE_SIZE,
  buildJournalArchiveFeed,
  collectJournalArchiveMapPins,
  collectJournalArchiveYears,
  isArchiveRecord,
  journalArchiveFiltersKey,
  journalEntryHasContent,
  journalEntryMatchesFilters,
  type JournalArchiveFilters,
  type JournalArchiveMapPin,
} from "@/lib/journal/archive";
import {
  collectMemoryYears,
  memoryMatchesFilters,
  recordMemories,
} from "@/lib/journal/record";
import type { LocaleValue } from "@/lib/i18n/locale-storage";
import { logError } from "@/lib/error-utils";
import {
  useBirthday,
  useHolidayCalendars,
} from "@/lib/holidays/use-holiday-calendars";

export function useJournalArchive(filters: JournalArchiveFilters) {
  const { i18n } = useTranslation();
  const locale = (i18n.language as LocaleValue) || "en";
  const calendars = useHolidayCalendars();
  const birthday = useBirthday();

  const [allEntries, setAllEntries] = useState<JournalEntry[]>([]);
  const [allMemories, setAllMemories] = useState<Memory[]>([]);
  const [trashedMemories, setTrashedMemories] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [start, setStart] = useState(0);
  const [focusEntryDate, setFocusEntryDate] = useState<string | null>(null);
  const [focusMemoryId, setFocusMemoryId] = useState<string | null>(null);
  const filterKey = `${locale}\0${journalArchiveFiltersKey(filters)}`;
  const [activeFilterKey, setActiveFilterKey] = useState(filterKey);

  if (activeFilterKey !== filterKey) {
    setActiveFilterKey(filterKey);
    setStart(0);
  }

  const loadEntries = useCallback(async () => {
    try {
      const [rows, memoryRows] = await Promise.all([
        db.journalEntries.filter((e) => journalEntryHasContent(e)).toArray(),
        db.memories.toArray(),
      ]);
      setAllEntries(collapseRedundantJournalDays(rows));
      setAllMemories(recordMemories(memoryRows));
      setTrashedMemories(memoryRows.filter((m) => Boolean(m.deleted_at)));
    } catch (err) {
      logError("Error loading journal archive", err);
      setAllEntries([]);
      setAllMemories([]);
      setTrashedMemories([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- loading IndexedDB journal entries into local state */
    void loadEntries();
  }, [loadEntries]);

  const filteredEntries = useMemo(() => {
    return allEntries.filter((e) =>
      journalEntryMatchesFilters(e, filters, locale, calendars, birthday)
    );
  }, [allEntries, filters, locale, calendars, birthday]);

  const filteredMemories = useMemo(
    () => allMemories.filter((m) => memoryMatchesFilters(m, filters)),
    [allMemories, filters]
  );

  const fullFeed = useMemo(
    () =>
      buildJournalArchiveFeed(
        filteredEntries,
        locale,
        calendars,
        birthday,
        filteredMemories
      ),
    [filteredEntries, filteredMemories, locale, calendars, birthday]
  );

  // The map shows the days the search and filters leave in, like every other
  // view of the record.
  const mapPins: JournalArchiveMapPin[] = useMemo(
    () => collectJournalArchiveMapPins(filteredEntries),
    [filteredEntries]
  );

  const availableYears = useMemo(() => {
    const years = new Set([
      ...collectJournalArchiveYears(allEntries),
      ...collectMemoryYears(allMemories),
    ]);
    return [...years].sort((a, b) => b - a);
  }, [allEntries, allMemories]);

  const entryDates = useMemo(() => {
    const dates = new Set<string>();
    for (const entry of allEntries) {
      dates.add(entry.entry_date);
    }
    return dates;
  }, [allEntries]);

  const bookmarkedDates = useMemo(() => {
    const dates = new Set<string>();
    for (const entry of allEntries) {
      if (entry.is_bookmarked) dates.add(entry.entry_date);
    }
    return dates;
  }, [allEntries]);

  const { offsets, months } = useMemo(() => {
    const offsets: number[] = [];
    const months: { key: string; index: number; date: string }[] = [];
    let pending = 0;
    for (const [index, item] of fullFeed.entries()) {
      if (!isArchiveRecord(item)) continue;
      const date = item.kind === "entry" ? item.entry.entry_date : item.date;
      const key = date.slice(0, 7);
      if (months.at(-1)?.key !== key)
        months.push({ key, index: offsets.length, date });
      offsets.push(pending);
      pending = index + 1;
    }
    return { offsets, months };
  }, [fullFeed]);
  const totalMatching = offsets.length;
  const step = JOURNAL_ARCHIVE_PAGE_SIZE;
  const first = Math.min(start, Math.max(0, totalMatching - step));
  const visibleItems = useMemo(
    () => fullFeed.slice(offsets[first] ?? 0, offsets[first + step * 3]),
    [first, fullFeed, offsets, step]
  );
  const jumpTo = useCallback(
    (index: number) => setStart(Math.max(0, index - step)),
    [step]
  );
  const revealEntryDate = useCallback(
    (date: string) => {
      const index = fullFeed
        .filter(isArchiveRecord)
        .findIndex(
          (item) => item.kind === "entry" && item.entry.entry_date === date
        );
      if (index < 0) return;
      jumpTo(index);
      setFocusEntryDate(date);
    },
    [fullFeed, jumpTo]
  );
  const revealMemory = useCallback(
    (id: string) => {
      const index = fullFeed
        .filter(isArchiveRecord)
        .findIndex((item) => item.kind === "memory" && item.memory.id === id);
      if (index < 0) return;
      jumpTo(index);
      setFocusMemoryId(id);
    },
    [fullFeed, jumpTo]
  );
  const clearFocusEntryDate = useCallback(() => {
    setFocusEntryDate(null);
  }, []);

  const clearFocusMemoryId = useCallback(() => {
    setFocusMemoryId(null);
  }, []);

  return {
    loading,
    visibleItems,
    allEntries,
    allMemories,
    months,
    jumpTo,
    first,
    hasMore: first + step * 3 < totalMatching,
    moveWindow: useCallback(
      (direction: number) => setStart(Math.max(0, first + step * direction)),
      [first, step]
    ),
    totalMatching,
    totalEntries: allEntries.length + allMemories.length,
    trashedMemories,
    mapPins,
    availableYears,
    entryDates,
    bookmarkedDates,
    matchingEntries: filteredEntries,
    matchingMemories: filteredMemories,
    focusEntryDate,
    revealEntryDate,
    clearFocusEntryDate,
    focusMemoryId,
    revealMemory,
    clearFocusMemoryId,
    reload: loadEntries,
  };
}
