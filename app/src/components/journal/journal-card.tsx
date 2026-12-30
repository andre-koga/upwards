import { useVideoUrl } from "@/hooks/use-media-url";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { toDateString, todayDateString } from "@/lib/time-utils";
import {
  clearJournalEditRequest,
  draftMatchesRequest,
  peekJournalEditRequest,
} from "@/lib/journal/edit-request";
import { HOLD_ACTION_DELAY_MS } from "@/lib/constants";
import {
  mergeJournalLocationRoute,
  normalizeJournalLocationRoute,
} from "@/lib/journal";
import { useAuth } from "@/lib/use-auth";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { cn } from "@/lib/utils";
import type { UseJournalEntryReturn } from "@/components/journal/hooks/use-journal-entry";
import { useAccountSettings } from "@/lib/use-account-settings";
import { useLocationDetection } from "@/components/journal/hooks/use-location-detection";
import JournalVideoSection, {
  type JournalThumbnailSource,
} from "@/components/journal/journal-video-section";
import JournalTextSection from "@/components/journal/journal-text-section";
import JournalEditDialog from "@/components/journal/journal-edit-dialog";
import JournalLocationsDialog from "@/components/journal/journal-locations-dialog";
import JournalLocationMapPicker from "@/components/journal/journal-location-map-picker";
import JournalMetaBar from "@/components/journal/journal-meta-bar";
import JournalVersionsDialog from "@/components/journal/journal-versions-dialog";
import { useJournalRevisionSummaries } from "@/hooks/use-journal-revision-summaries";
import JournalPhotoStack from "@/components/journal/journal-photo-stack";
import JournalArchivePhotoGrid from "@/components/journal/journal-archive-photos";
import type { LocationData } from "@/lib/db/types";

interface JournalCardProps {
  currentDate: Date;
  /** Single hook instance from the page — must not duplicate useJournalEntry inside this card. */
  journal: UseJournalEntryReturn;
  loadJournalMeta: () => Promise<void>;
}

export default function JournalCard({
  currentDate,
  journal,
  loadJournalMeta,
}: JournalCardProps) {
  const [journalEditOpen, setJournalEditOpen] = useState(false);
  const [journalLocationsOpen, setJournalLocationsOpen] = useState(false);
  const [placesMapOpen, setPlacesMapOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [suppressJournalOpenHitArea, setSuppressJournalOpenHitArea] =
    useState(false);
  const isOnline = useOnlineStatus();
  const [isJournalLoaded, setIsJournalLoaded] = useState(false);
  const suppressNextCardClickRef = useRef(false);
  const journalHoldTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const { isSupabaseConfigured, isAuthed } = useAuth();
  const clipEnabled = useAccountSettings().dailyClip === true;
  const dateString = toDateString(currentDate);
  const isCurrentDay = dateString === todayDateString();
  // Re-read after each save: a confirmed edit to an old day appends a version.
  const { summaries: revisionSummaries, reload: reloadRevisions } =
    useJournalRevisionSummaries(journal.entryUpdatedAt);

  const videoPlaybackSrc = useVideoUrl(
    journal.draftVideoPath,
    clipEnabled && isOnline
  );

  const journalThumbnail: JournalThumbnailSource | null = journal.draftVideoPath
    ? {
        videoSrc: videoPlaybackSrc,
        storedThumbnail: journal.videoThumbnail,
      }
    : null;

  const knownLocationRoute =
    journal.draftLocations.length > 0
      ? journal.draftLocationRoute
      : journal.persistedLocationRoute;
  const knownLocations =
    normalizeJournalLocationRoute(knownLocationRoute).locations;

  const displayLocations = knownLocations;

  const { draftRef, persistedLocationRoute, updateDraft, saveLocationRoute } =
    journal;

  const handleLocationDetected = useCallback(
    (loc: LocationData) => {
      const base =
        draftRef.current.locationRoute.locations.length > 0
          ? draftRef.current.locationRoute
          : persistedLocationRoute;
      const merged = mergeJournalLocationRoute(base, loc);
      if (merged.locations.length === base.locations.length) return;
      updateDraft({ locationRoute: merged });
      saveLocationRoute(merged);
    },
    [draftRef, persistedLocationRoute, updateDraft, saveLocationRoute]
  );

  const { detectLocation } = useLocationDetection({
    isToday: isCurrentDay,
    isJournalLoaded,
    knownLocations,
    onLocationDetected: handleLocationDetected,
  });

  useEffect(() => {
    void loadJournalMeta();
  }, [loadJournalMeta, journal.draftBookmarked]);

  // Initial load for this date. The card is keyed by date in today.tsx, so
  // mount-time state (dialogs closed, not-yet-loaded) needs no reset effect.
  const { loadJournalEntry } = journal;
  useEffect(() => {
    let cancelled = false;
    void loadJournalEntry().finally(() => {
      if (!cancelled) setIsJournalLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [loadJournalEntry]);

  useEffect(() => {
    if (!isCurrentDay) return;
    detectLocation();
  }, [detectLocation, isCurrentDay]);

  // "Keep both" in conflict review joins two versions of this day and asks for
  // it to open for editing. The editor reads its starting values once, as it
  // opens, so it waits until the draft holds the joined day; opened on the empty
  // draft this page starts with, saving would blank the day.
  const { draftTitle, draftText, draftPhotoPaths } = journal;
  useEffect(() => {
    if (!isJournalLoaded) return;
    const request = peekJournalEditRequest(dateString);
    if (!request) return;
    if (
      !draftMatchesRequest(request, {
        title: draftTitle,
        text: draftText,
        photoCount: draftPhotoPaths.length,
      })
    ) {
      return;
    }
    clearJournalEditRequest();
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- opens the editor once the loaded draft matches the request */
    setJournalEditOpen(true);
  }, [isJournalLoaded, dateString, draftTitle, draftText, draftPhotoPaths]);

  useEffect(() => {
    return () => {
      if (journalHoldTimerRef.current != null) {
        clearTimeout(journalHoldTimerRef.current);
      }
    };
  }, []);

  const clearJournalHoldTimer = () => {
    if (journalHoldTimerRef.current != null) {
      clearTimeout(journalHoldTimerRef.current);
      journalHoldTimerRef.current = null;
    }
  };

  const handleJournalEditOpenChange = (open: boolean) => {
    setJournalEditOpen((prev) => {
      if (prev && !open) {
        setSuppressJournalOpenHitArea(true);
        window.setTimeout(() => setSuppressJournalOpenHitArea(false), 0);
      }
      return open;
    });
    if (open) {
      setSuppressJournalOpenHitArea(false);
    }
  };

  const openJournalEditor = () => {
    handleJournalEditOpenChange(true);
  };

  const handleLocationsOpenChange = (open: boolean) => {
    setJournalLocationsOpen(open);
    if (open) setSuppressJournalOpenHitArea(false);
  };

  const handleJournalPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    clearJournalHoldTimer();
    journalHoldTimerRef.current = setTimeout(() => {
      journalHoldTimerRef.current = null;
      suppressNextCardClickRef.current = true;
      const next = !journal.draftBookmarked;
      journal.setDraftBookmarked(next);
      journal.saveBookmark(next);
    }, HOLD_ACTION_DELAY_MS);
  };

  const handleJournalPointerEnd = () => {
    clearJournalHoldTimer();
  };

  const handleJournalCardClick = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressNextCardClickRef.current) {
      suppressNextCardClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const el = event.target;
    if (!(el instanceof Element)) return;
    if (
      el.closest(
        "button, a, input, textarea, select, [role='button'], [role='link'], [contenteditable='true'], video"
      )
    ) {
      return;
    }
    openJournalEditor();
  };

  return (
    <>
      <div
        onPointerDown={handleJournalPointerDown}
        onPointerUp={handleJournalPointerEnd}
        onPointerLeave={handleJournalPointerEnd}
        onPointerCancel={handleJournalPointerEnd}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div
          className={cn(
            suppressJournalOpenHitArea && "[&_*]:!pointer-events-none"
          )}
          onClick={handleJournalCardClick}
        >
          {clipEnabled && journal.draftVideoPath ? (
            // The day's photos lie on the clip's corner like prints tossed
            // onto a still, so the day's media reads as one pile.
            <div
              className={cn(
                "relative",
                journal.draftPhotoPaths.length > 0 ? "mb-14" : "mb-8"
              )}
            >
              <JournalVideoSection
                videoSrc={videoPlaybackSrc ?? ""}
                canPlay={isOnline}
                thumbnail={journalThumbnail}
                onThumbnailGenerated={(thumb) => {
                  updateDraft({ videoThumbnail: thumb });
                  journal.saveDraft();
                }}
              />
              {journal.draftPhotoPaths.length > 0 ? (
                <div className="absolute -bottom-9 right-3 z-10">
                  <JournalPhotoStack photoPaths={journal.draftPhotoPaths} />
                </div>
              ) : null}
            </div>
          ) : journal.draftPhotoPaths.length > 0 ? (
            // No clip today: the photos take the clip's place at the top.
            <div className="mb-8">
              <JournalArchivePhotoGrid
                photoPaths={journal.draftPhotoPaths}
                layout="banner"
              />
            </div>
          ) : null}

          <JournalTextSection
            isToday={isCurrentDay}
            actions={
              <JournalMetaBar
                journal={journal}
                onEditRequest={openJournalEditor}
                revisions={revisionSummaries.get(dateString)}
                onOpenVersions={() => setVersionsOpen(true)}
              />
            }
            emoji={journal.draftEmoji}
            title={journal.draftTitle}
            text={journal.draftText}
            locations={
              displayLocations.length > 0 ? displayLocations : undefined
            }
            onLocationsEditClick={() => handleLocationsOpenChange(true)}
            onPlacesMapClick={
              displayLocations.length > 0
                ? () => setPlacesMapOpen(true)
                : undefined
            }
            journalCompletionStreak={
              journal.isJournalComplete &&
              typeof journal.journalCompletionStreak === "number"
                ? journal.journalCompletionStreak
                : null
            }
          />
        </div>

        <JournalEditDialog
          open={journalEditOpen}
          initialEmoji={journal.draftEmoji}
          initialTitle={journal.draftTitle}
          initialText={journal.draftText}
          initialVideoPath={journal.draftVideoPath}
          initialPhotoPaths={journal.draftPhotoPaths}
          entryDate={dateString}
          canUploadVideo={isSupabaseConfigured && isAuthed}
          clipEnabled={clipEnabled}
          onOpenChange={handleJournalEditOpenChange}
          onSave={({ emoji, title, text, videoPath, photoPaths }) => {
            // Clear the stale thumbnail only when the video actually changes.
            const videoChanged = draftRef.current.videoPath !== videoPath;
            updateDraft({
              emoji,
              title,
              text,
              videoPath,
              photoPaths,
              ...(videoChanged ? { videoThumbnail: null } : {}),
            });
            journal.saveDraft();
          }}
        />
        <JournalLocationsDialog
          open={journalLocationsOpen}
          onOpenChange={handleLocationsOpenChange}
          route={knownLocationRoute}
          onSave={(route) => {
            updateDraft({ locationRoute: route });
            saveLocationRoute(route);
          }}
        />
        {displayLocations.length > 0 ? (
          <JournalLocationMapPicker
            locations={displayLocations}
            showPreview={false}
            fullscreenOpen={placesMapOpen}
            onFullscreenOpenChange={setPlacesMapOpen}
          />
        ) : null}
      </div>
      {/* Outside the card: pointer events in a portal bubble through React, and
          a long press here would otherwise heart the day. */}
      {versionsOpen ? (
        <JournalVersionsDialog
          open
          onOpenChange={(open) => !open && setVersionsOpen(false)}
          entryDate={dateString}
          onRestored={() => {
            void loadJournalEntry({ background: true });
            void reloadRevisions();
          }}
        />
      ) : null}
    </>
  );
}
