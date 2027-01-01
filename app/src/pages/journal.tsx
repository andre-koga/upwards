import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  CalendarDays,
  Map as MapIcon,
  Heart,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
  ArrowUpToLine,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { ReelDialog } from "@/components/journal/reel-dialog";
import { JournalMilestoneGroup } from "@/components/goals/goal-milestones";
import { catalog, fold } from "@/lib/journal/catalog";
import {
  DialogDismiss,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { FloatingBackButton } from "@/components/ui/floating-back-button";
import { AppPageShell } from "@/components/layout/app-page-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useJournalArchive } from "@/hooks/use-journal-archive";
import { useMediaQuery } from "@/hooks/use-media-query";
import JournalArchiveEntry from "@/components/journal/journal-archive-entry";
import JournalArchiveBanner from "@/components/journal/journal-archive-banner";
import JournalVersionsDialog from "@/components/journal/journal-versions-dialog";
import { useJournalRevisionSummaries } from "@/hooks/use-journal-revision-summaries";
import JournalArchiveMemory from "@/components/journal/journal-archive-memory";
import { DeletedMemoriesDialog } from "@/components/memories/deleted-memories-dialog";
import { MemoryEditDialog } from "@/components/memories/memory-edit-dialog";
import type { JournalEntry, Memory } from "@/lib/db/types";
import {
  blankMemory,
  saveMemoryValues,
  trashMemory,
  type MemoryValues,
} from "@/lib/memories-actions";
import JournalArchiveMapView, {
  type JournalArchiveMapClusterSelection,
} from "@/components/journal/journal-archive-world-map";
import JournalReader from "@/components/journal/journal-reader";
import JournalArchiveCalendar from "@/components/journal/journal-archive-calendar";
import JournalArchiveGallery from "@/components/journal/journal-archive-gallery";
import {
  DEFAULT_JOURNAL_VIEW,
  parseJournalView,
  type JournalView,
} from "@/lib/journal/view-modes";
import JournalArchiveSearchFilters from "@/components/journal/journal-archive-search-filters";
import {
  DEFAULT_JOURNAL_ARCHIVE_FILTERS,
  formatArchiveMonthLabel,
  journalArchiveFiltersAreActive,
  type JournalArchiveFilters,
} from "@/lib/journal/archive";
import { memoriesByDate, memoryRememberedDate } from "@/lib/journal/record";
import { useAccountSettings } from "@/lib/use-account-settings";

import { scrollAppToTop } from "@/lib/scroll-app-to-top";
import { cn } from "@/lib/utils";

export default function JournalPage() {
  const { t } = useTranslation("journal");
  const { t: tNav } = useTranslation("nav");
  const clipEnabled = useAccountSettings().dailyClip === true;

  const [chosenFilters, setFilters] = useState<JournalArchiveFilters>(
    DEFAULT_JOURNAL_ARCHIVE_FILTERS
  );
  // The video chip disappears when the daily clip is off, so a "has video"
  // filter chosen earlier must not keep hiding entries with no way to clear it.
  const filters = useMemo<JournalArchiveFilters>(
    () =>
      clipEnabled || chosenFilters.hasVideo === "any"
        ? chosenFilters
        : { ...chosenFilters, hasVideo: "any" },
    [clipEnabled, chosenFilters]
  );
  const structured = journalArchiveFiltersAreActive({ ...filters, query: "" });
  const [expanded, setExpanded] = useState(false);
  const [reading, setReading] = useState(false);
  const searchInput = filters.query;
  const setSearchInput = (query: string) =>
    setFilters((prev) => ({ ...prev, query }));
  const [mapJumpDate, setMapJumpDate] = useState<string | null>(null);
  const [jumpMemoryId, setJumpMemoryId] = useState<string | null>(null);
  // The day being read: in the rail at `md`, under the calendar below it.
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const isWide = useMediaQuery("(min-width: 960px)");
  // The view lives in the address, so Back, a reload and a shared link all
  // land on the same view of the record.
  const [searchParams, setSearchParams] = useSearchParams();
  const view = parseJournalView(searchParams.get("view"));
  const setView = (next: JournalView) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === DEFAULT_JOURNAL_VIEW) params.delete("view");
        else params.set("view", next);
        return params;
      },
      { replace: true }
    );
  const focusDateParam = searchParams.get("focus");
  const focusMemoryParam = searchParams.get("memory");
  const feedRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ element: Element; top: number } | null>(null);
  const [currentMonth, setCurrentMonth] = useState("");
  // `undefined` is closed; a memory is open for editing; `isNew` marks a blank.
  const [editingMemory, setEditingMemory] = useState<
    { memory: Memory; isNew: boolean } | undefined
  >(undefined);
  const [deletedOpen, setDeletedOpen] = useState(false);
  // The day whose earlier versions are open, if any.
  const [versionsDate, setVersionsDate] = useState<string | null>(null);
  const { summaries: revisionSummaries, reload: reloadRevisions } =
    useJournalRevisionSummaries();

  const {
    loading,
    visibleItems,
    hasMore,
    first,
    moveWindow,
    allEntries,
    allMemories,
    months,
    jumpTo,
    totalMatching,
    totalEntries,
    mapPins,
    availableYears,
    entryDates,
    bookmarkedDates,
    matchingEntries,
    matchingMemories,
    focusEntryDate,
    revealEntryDate,
    clearFocusEntryDate,
    focusMemoryId,
    revealMemory,
    clearFocusMemoryId,
    trashedMemories,
    reload,
  } = useJournalArchive(filters);

  const tags = useMemo(
    () => catalog([...allEntries, ...allMemories]),
    [allEntries, allMemories]
  );
  const term = searchInput.split(/\s+/).at(-1) ?? "";
  const suggestions =
    term.startsWith("#") || term.startsWith("@")
      ? tags
          .filter((item) => fold(item.tag).startsWith(fold(term)))
          .slice(0, 12)
      : expanded && !term
        ? tags.slice(0, 12)
        : [];
  useLayoutEffect(() => {
    scrollAppToTop();
  }, []);

  // Keep one visible card stationary while replacing a page at the far end.
  useLayoutEffect(() => {
    const saved = anchor.current;
    anchor.current = null;
    if (saved?.element.isConnected)
      window.scrollBy(0, saved.element.getBoundingClientRect().top - saved.top);
  }, [visibleItems]);
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || view !== "feed") return;
    let previous = window.scrollY;
    let frame = 0;
    const track = () => {
      frame = 0;
      const y = window.scrollY;
      const bounds = feed.getBoundingClientRect();
      const cards = feed.querySelectorAll<HTMLElement>("[data-record-date]");
      const element = Array.from(cards).find(
        (node) => node.getBoundingClientRect().bottom > 80
      );
      if (element) {
        setCurrentMonth(element.dataset.recordDate!.slice(0, 7));
        const direction =
          y > previous && hasMore && bounds.bottom < innerHeight + 300
            ? 1
            : y < previous && first > 0 && bounds.top > -300
              ? -1
              : 0;
        if (direction && !focusEntryDate && !focusMemoryId) {
          anchor.current = {
            element,
            top: element.getBoundingClientRect().top,
          };
          moveWindow(direction);
        }
      }
      previous = y;
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(track);
    };
    request();
    window.addEventListener("scroll", request, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", request);
    };
  }, [
    view,
    visibleItems,
    first,
    hasMore,
    moveWindow,
    focusEntryDate,
    focusMemoryId,
  ]);

  function goToMonth(key: string) {
    const month = months.find((m) => m.key === key);
    if (!month) return;
    setSelectedDate(month.date);
    setCurrentMonth(key);
    jumpTo(month.index);
    requestAnimationFrame(() =>
      document
        .getElementById("month-" + key)
        ?.scrollIntoView({ block: "start" })
    );
  }
  const monthIndex = Math.max(
    0,
    months.findIndex((m) => m.key === currentMonth)
  );
  // Consume a pending map-jump request once filters allow it, then clear it
  // so it doesn't fire again on the next render.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!mapJumpDate) return;
    if (journalArchiveFiltersAreActive(filters)) return;
    revealEntryDate(mapJumpDate);
    setMapJumpDate(null);
  }, [mapJumpDate, filters, revealEntryDate]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // The command palette sends people here with `?focus=<date>` or
  // `?memory=<id>`. Show the whole record, then let the jump effects above and
  // below find the card; the address is cleaned up so a reload does not jump
  // again.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (loading || (!focusDateParam && !focusMemoryParam)) return;
    setSearchInput("");
    setFilters(DEFAULT_JOURNAL_ARCHIVE_FILTERS);
    setMapJumpDate(focusDateParam);
    setJumpMemoryId(focusMemoryParam);
    if (focusDateParam) setSelectedDate(focusDateParam);
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.delete("focus");
        params.delete("memory");
        params.delete("view");
        return params;
      },
      { replace: true }
    );
  }, [loading, focusDateParam, focusMemoryParam, setSearchParams]);

  useEffect(() => {
    if (!jumpMemoryId) return;
    if (journalArchiveFiltersAreActive(filters)) return;
    revealMemory(jumpMemoryId);
    const jumped = matchingMemories.find((m) => m.id === jumpMemoryId);
    if (jumped) setSelectedDate(memoryRememberedDate(jumped));
    setJumpMemoryId(null);
  }, [jumpMemoryId, filters, revealMemory, matchingMemories]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!focusMemoryId) return;

    const frame = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-journal-memory-id="${focusMemoryId}"]`
      );
      if (!target) return;
      target.scrollIntoView({ block: "start" });
      clearFocusMemoryId();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [focusMemoryId, visibleItems, clearFocusMemoryId]);

  useEffect(() => {
    if (!focusEntryDate) return;

    const frame = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-journal-entry-date="${focusEntryDate}"]`
      );
      if (!target) return;
      target.scrollIntoView({ block: "start" });
      clearFocusEntryDate();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [focusEntryDate, visibleItems, clearFocusEntryDate]);

  const handleWorldMapSelect = (
    selection: JournalArchiveMapClusterSelection
  ) => {
    const date = selection.entryDates[0];
    if (!date) return;
    setView("feed");
    setSelectedDate(date);
    revealEntryDate(date);
  };

  const filtersActive = journalArchiveFiltersAreActive(filters);

  const saveMemory = async (values: MemoryValues) => {
    if (!editingMemory) return;
    await saveMemoryValues(editingMemory.memory, values);
    await reload();
  };
  const trashOneMemory = async (memory: Memory) => {
    await trashMemory(memory);
    await reload();
  };

  // The rail beside the list: the Feed and the Calendar read a day there. The
  // Map and the Gallery use the whole width instead.
  const showRail =
    isWide &&
    !loading &&
    totalEntries > 0 &&
    (view === "feed" || view === "calendar");
  // The newest record in the feed, a day or a memory, is the day opened first.
  const firstRecordDate = (() => {
    for (const item of visibleItems) {
      if (item.kind === "entry") return item.entry.entry_date;
      if (item.kind === "memory") return item.date;
    }
    return null;
  })();
  const memoriesOnDate = memoriesByDate(matchingMemories);
  const pickedInView =
    selectedDate !== null &&
    (matchingEntries.some((entry) => entry.entry_date === selectedDate) ||
      memoriesOnDate.has(selectedDate));
  // The Feed always has something open: the day picked, else the newest. The
  // Calendar keeps an empty day so it can say so.
  const readerDate =
    pickedInView || (view === "calendar" && selectedDate)
      ? selectedDate
      : view === "feed"
        ? firstRecordDate
        : null;
  const readerEntry = readerDate
    ? (matchingEntries.find((entry) => entry.entry_date === readerDate) ?? null)
    : null;
  const readerMemories = readerDate
    ? (memoriesOnDate.get(readerDate) ?? [])
    : [];

  const renderEntry = (entry: JournalEntry) => (
    <JournalArchiveEntry
      key={entry.id}
      entry={entry}
      highlighted={focusEntryDate === entry.entry_date}
      revisions={revisionSummaries.get(entry.entry_date)}
      onOpenVersions={setVersionsDate}
      onSelect={(date) => {
        setSelectedDate(date);
        if (!showRail) setReading(true);
      }}
      selected={showRail && readerDate === entry.entry_date}
      compact
    />
  );

  // A memory stands on the day it was remembered, so it appears in the Feed,
  // the Calendar and the reader. It has no place, so the Map leaves it out.
  const renderMemory = (memory: Memory, showDate: boolean) => (
    <JournalArchiveMemory
      key={memory.id}
      standalone={view === "memories"}
      memory={memory}
      showDate={showDate}
      onEdit={(m) => setEditingMemory({ memory: m, isNew: false })}
      onTrash={(m) => void trashOneMemory(m)}
    />
  );

  const showMemoryInFeed = (memoryId: string) => {
    const memory = matchingMemories.find((m) => m.id === memoryId);
    if (memory) setSelectedDate(memoryRememberedDate(memory));
    revealMemory(memoryId);
    setView("feed");
  };

  return (
    <AppPageShell
      title={t("archive.title")}
      actions={
        <div className="flex text-primary">
          {view === "memories" ? (
            <>
              <Button
                type="button"
                variant="default"
                className="h-11 shrink-0 rounded-full px-3"
                onClick={() =>
                  setEditingMemory({ memory: blankMemory(), isNew: true })
                }
                title={t("archive.memory.add")}
                aria-label={t("archive.memory.add")}
              >
                <Plus className="h-4 w-4" aria-hidden />
                <span className="hidden min-[370px]:inline">
                  {t("newMemory")}
                </span>
              </Button>
              {trashedMemories.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-12 w-12 shrink-0 rounded-full text-muted-foreground"
                  onClick={() => setDeletedOpen(true)}
                  title={t("archive.memory.deleted", {
                    count: trashedMemories.length,
                  })}
                  aria-label={t("archive.memory.deleted", {
                    count: trashedMemories.length,
                  })}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              ) : null}
            </>
          ) : (
            view !== "gallery" && (
              <>
                <Button
                  variant="ghost"
                  size="iconRoundLg"
                  aria-pressed={filters.bookmarked === "yes"}
                  aria-label={t("favoritesOnly")}
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      bookmarked: prev.bookmarked === "yes" ? "any" : "yes",
                    }))
                  }
                >
                  <Heart
                    className={cn(
                      "size-5",
                      filters.bookmarked === "yes" &&
                        "fill-terracotta text-terracotta"
                    )}
                  />
                </Button>
                <Button
                  variant="ghost"
                  size="iconRoundLg"
                  aria-label={t("archive.views.map")}
                  aria-pressed={view === "map"}
                  onClick={() => setView(view === "map" ? "feed" : "map")}
                >
                  <MapIcon className="size-5" />
                </Button>
                <Button
                  variant="ghost"
                  size="iconRoundLg"
                  aria-label={t("archive.views.calendar")}
                  aria-pressed={view === "calendar"}
                  onClick={() =>
                    setView(view === "calendar" ? "feed" : "calendar")
                  }
                >
                  <CalendarDays className="size-5" />
                </Button>
              </>
            )
          )}
        </div>
      }
      className="journal-page space-y-5"
    >
      <div
        className={cn(
          showRail &&
            "md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-start md:gap-x-9"
        )}
      >
        <div className="min-w-0 space-y-3">
          <Tabs
            value={view === "map" || view === "calendar" ? "feed" : view}
            onValueChange={(next) => setView(parseJournalView(next))}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border">
              <TabsList
                className="journal-tabs h-12 min-w-0 flex-1 rounded-none bg-transparent p-0 [&_button[data-state=active]]:bg-transparent [&_button[data-state=active]]:text-primary [&_button[data-state=active]]:shadow-[inset_0_-2px_currentColor] [&_button]:rounded-none [&_button]:px-1 [&_button]:text-[clamp(11px,3.5vw,14px)] [&_button]:font-semibold"
                aria-label={t("archive.views.label")}
              >
                <TabsTrigger
                  value="feed"
                  onClick={() => {
                    if (view === "calendar" || view === "map") setView("feed");
                  }}
                >
                  {t("archive.views.feed")}
                </TabsTrigger>
                <TabsTrigger value="memories">{t("memoriesTab")}</TabsTrigger>
                <TabsTrigger value="gallery">
                  {t("archive.views.gallery")}
                </TabsTrigger>
              </TabsList>
              {!loading ? (
                <div className="shrink-0">
                  <ReelDialog entries={allEntries} />
                </div>
              ) : null}
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={t(
                      view === "memories"
                        ? "searchMemories"
                        : view === "gallery"
                          ? "searchGallery"
                          : "searchEntries"
                    )}
                    className={cn(
                      "h-12 rounded-full border-transparent bg-muted/70 pl-11 [&::-webkit-search-cancel-button]:hidden",
                      searchInput ? "pr-10" : "pr-2"
                    )}
                    aria-label={t("archive.searchPlaceholder")}
                  />
                  {searchInput ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 rounded-full"
                      onClick={() => setSearchInput("")}
                      title={t("archive.clearSearch")}
                      aria-label={t("archive.clearSearch")}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>

                {(view === "feed" || structured || expanded) && (
                  <Button
                    variant={expanded || structured ? "default" : "ghost"}
                    size="iconRoundLg"
                    className="size-12"
                    aria-expanded={expanded}
                    aria-label={t("browse.filters")}
                    onClick={() => setExpanded(!expanded)}
                  >
                    <SlidersHorizontal size={18} />
                  </Button>
                )}
              </div>

              {!loading && totalEntries > 0 && expanded ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <JournalArchiveSearchFilters
                    filters={filters}
                    onChange={setFilters}
                    availableYears={availableYears}
                    entryDates={entryDates}
                    bookmarkedDates={bookmarkedDates}
                    className="justify-center gap-2"
                  />
                </div>
              ) : null}
              {suggestions.length > 0 && (
                <div
                  role="group"
                  aria-label={t("catalog.filter")}
                  className="flex gap-2 overflow-x-auto pb-1"
                >
                  {suggestions.map(({ tag, count }) => (
                    <Button
                      key={tag}
                      variant={term === tag ? "default" : "outline"}
                      size="sm"
                      className="h-10 rounded-full"
                      onClick={() => {
                        const prefix = searchInput.slice(
                          0,
                          searchInput.length - term.length
                        );
                        setSearchInput(
                          term === tag ? prefix.trimEnd() : prefix + tag
                        );
                      }}
                    >
                      {tag}
                      <span className="opacity-75">{count}</span>
                    </Button>
                  ))}
                </div>
              )}
            </div>

            {!loading && totalEntries > 0 && filtersActive ? (
              <div className="flex flex-col items-center gap-1 text-center">
                {totalMatching > 0 ? (
                  <p className="font-display text-2xl font-medium tracking-tight">
                    {t("archive.resultCount", { count: totalMatching })}
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 rounded-full px-3 text-[0.8125rem] text-muted-foreground"
                  onClick={() => {
                    setSearchInput("");
                    setFilters(DEFAULT_JOURNAL_ARCHIVE_FILTERS);
                  }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                  {t("archive.filters.clear")}
                </Button>
              </div>
            ) : null}

            {loading ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {t("archive.loading")}
              </p>
            ) : totalEntries === 0 ? (
              <div className="space-y-2 py-12 text-center">
                <p className="font-display text-xl font-medium">
                  {t("archive.empty")}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("archive.emptyHelper")}
                </p>
              </div>
            ) : (
              <>
                <TabsContent value="feed">
                  {view === "calendar" ? (
                    <JournalArchiveCalendar
                      entries={matchingEntries}
                      memories={matchingMemories}
                      selected={selectedDate}
                      onSelect={setSelectedDate}
                      renderEntry={renderEntry}
                      renderMemory={(memory) => renderMemory(memory, false)}
                      showDetail={!showRail}
                    />
                  ) : view === "map" ? (
                    <JournalArchiveMapView
                      pins={mapPins}
                      onSelectCluster={handleWorldMapSelect}
                    />
                  ) : totalMatching === 0 ? (
                    <div className="space-y-2 py-12 text-center">
                      <p className="font-display text-xl font-medium">
                        {t("archive.noResults")}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {t("archive.noResultsHelper")}
                      </p>
                    </div>
                  ) : (
                    <div
                      ref={feedRef}
                      className="space-y-2.5 [overflow-anchor:none]"
                    >
                      <div className="archive-jump sticky top-[var(--ios-status-shield,0px)] z-20 flex items-center gap-1 bg-background py-1">
                        <Button
                          variant="ghost"
                          size="iconRoundLg"
                          disabled={monthIndex === 0}
                          aria-label={t("browse.newer")}
                          onClick={() => goToMonth(months[monthIndex - 1].key)}
                        >
                          <ChevronUp size={18} />
                        </Button>
                        <select
                          className="order-first h-11 min-w-0 flex-1 appearance-none bg-transparent text-left font-display text-[clamp(28px,7.2vw,34px)] font-medium tracking-tight"
                          aria-label={t("browse.jump")}
                          value={months[monthIndex]?.key}
                          onChange={(e) => goToMonth(e.target.value)}
                        >
                          {months.map(({ key }) => (
                            <option key={key} value={key}>
                              {formatArchiveMonthLabel(
                                +key.slice(0, 4),
                                +key.slice(5)
                              )}
                            </option>
                          ))}
                        </select>
                        <Button
                          variant="ghost"
                          size="iconRoundLg"
                          disabled={monthIndex >= months.length - 1}
                          aria-label={t("browse.older")}
                          onClick={() => goToMonth(months[monthIndex + 1].key)}
                        >
                          <ChevronDown size={18} />
                        </Button>
                        <Button
                          variant="outline"
                          size="iconRoundLg"
                          aria-label={t("browse.latest")}
                          title={t("browse.latest")}
                          onClick={() => {
                            jumpTo(0);
                            setSelectedDate(months[0]?.date ?? null);
                            scrollAppToTop();
                          }}
                        >
                          <ArrowUpToLine size={17} />
                        </Button>
                      </div>
                      {first > 0 && (
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => moveWindow(-1)}
                        >
                          {t("browse.moreRecent")}
                        </Button>
                      )}
                      {visibleItems.map((item) => {
                        if (item.kind === "month") {
                          return (
                            <div
                              key={item.key}
                              className="scroll-mt-16"
                              id={"month-" + item.key}
                            >
                              {item.key !== months[0]?.key && (
                                <h2 className="pt-3 font-display text-[28px] font-medium tracking-tight">
                                  {formatArchiveMonthLabel(
                                    item.year,
                                    item.month
                                  )}
                                </h2>
                              )}
                            </div>
                          );
                        }
                        if (item.kind === "holiday") {
                          return (
                            <JournalArchiveBanner
                              key={item.key}
                              variant="holiday"
                              label={item.name}
                            />
                          );
                        }
                        if (item.kind === "memory") {
                          return (
                            <div
                              key={item.memory.id}
                              data-record-date={item.date}
                            >
                              {renderMemory(item.memory, true)}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={item.entry.id}
                            data-record-date={item.entry.entry_date}
                          >
                            <JournalMilestoneGroup
                              dateStr={item.entry.entry_date}
                            />
                            {renderEntry(item.entry)}
                          </div>
                        );
                      })}

                      {hasMore ? (
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => moveWindow(1)}
                        >
                          {t("browse.moreOlder")}
                        </Button>
                      ) : (
                        <p className="pb-4 text-center text-xs text-muted-foreground">
                          {t("archive.end")}
                        </p>
                      )}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="memories" className="space-y-5">
                  {matchingMemories.length ? (
                    matchingMemories.map((memory) => renderMemory(memory, true))
                  ) : (
                    <p className="py-8 text-center text-muted-foreground">
                      {t("archive.noResults")}
                    </p>
                  )}
                </TabsContent>
                <TabsContent value="gallery">
                  <JournalArchiveGallery
                    entries={matchingEntries}
                    memories={matchingMemories}
                    includeVideo={clipEnabled}
                    onShowMemory={showMemoryInFeed}
                  />
                </TabsContent>
              </>
            )}
          </Tabs>
        </div>

        {showRail ? (
          <aside
            key={readerDate}
            aria-label={t("reader.rail")}
            className="min-w-0 border-l border-border pl-4 [overflow-wrap:anywhere] md:sticky md:top-4 md:max-h-[calc(100dvh-6rem)] md:overflow-y-auto lg:pl-6"
          >
            <JournalReader
              date={readerDate}
              entry={readerEntry}
              memories={readerMemories}
              renderMemory={(memory) => renderMemory(memory, false)}
              revisions={
                readerDate ? revisionSummaries.get(readerDate) : undefined
              }
              onOpenVersions={setVersionsDate}
            />
          </aside>
        ) : null}
      </div>

      {!showRail && reading && (
        <Dialog open onOpenChange={setReading}>
          <DialogContent
            className="pt-10 [overflow-wrap:anywhere]"
            aria-describedby={undefined}
          >
            <DialogDismiss />
            <DialogTitle className="sr-only">{t("catalog.read")}</DialogTitle>
            <JournalReader
              date={readerDate}
              entry={readerEntry}
              memories={readerMemories}
              renderMemory={(m) => renderMemory(m, false)}
              revisions={
                readerDate ? revisionSummaries.get(readerDate) : undefined
              }
              onOpenVersions={setVersionsDate}
            />
          </DialogContent>
        </Dialog>
      )}
      <MemoryEditDialog
        open={editingMemory !== undefined}
        memory={editingMemory?.memory ?? null}
        isNew={editingMemory?.isNew ?? false}
        onOpenChange={(open) => !open && setEditingMemory(undefined)}
        onSave={saveMemory}
      />
      <DeletedMemoriesDialog
        open={deletedOpen}
        onOpenChange={setDeletedOpen}
        memories={trashedMemories}
        onChanged={() => void reload()}
      />
      {versionsDate ? (
        <JournalVersionsDialog
          open
          onOpenChange={(open) => !open && setVersionsDate(null)}
          entryDate={versionsDate}
          onRestored={() => {
            void reload();
            void reloadRevisions();
          }}
        />
      ) : null}

      <FloatingBackButton to="/" title={tNav("tabs.today")} />
    </AppPageShell>
  );
}
