import { useEffect, useRef, useState } from "react";
import { useFilmAudio } from "@/lib/journal/use-film-audio";
import { useTranslation } from "react-i18next";
import { ChevronDown, Play, RotateCcw, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readMedia } from "@/lib/drive/storage";
import type { JournalEntry } from "@/lib/db/types";
import { toJournalVideoPath } from "@/lib/journal/video-storage";
import { CLIP_MAX_SECONDS } from "@/lib/journal/clip-plan";
import {
  resolveCut,
  REEL_MIN_SECONDS,
  latestStart,
  type ClipTiming,
  type CutFields,
} from "@/lib/journal/reel-timing";
import { cn } from "@/lib/utils";

function Seconds({
  value,
  label,
  onChange,
  start = false,
  invalid = false,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
  start?: boolean;
  invalid?: boolean;
}) {
  return (
    <div className="relative w-[5.25rem] shrink-0">
      <Input
        type="number"
        inputMode="decimal"
        step="0.1"
        min={start ? 0 : REEL_MIN_SECONDS}
        max={start ? undefined : CLIP_MAX_SECONDS}
        aria-label={label}
        aria-invalid={invalid}
        className="aria-invalid:border-destructive h-11 rounded-xl pl-2 pr-5 text-center tabular-nums"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span
        className="pointer-events-none absolute right-2 top-3 text-sm text-muted-foreground"
        aria-hidden
      >
        s
      </span>
    </div>
  );
}

function CutPreview({
  clip,
  timing,
  onStart,
  onLength,
}: {
  clip: JournalEntry;
  timing: ClipTiming | null;
  onStart: (v: string) => void;
  onLength: (seconds: number) => void;
}) {
  const { t } = useTranslation("journal");
  const ref = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [length, setLength] = useState(0);
  const includeAudio = useFilmAudio();
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const task = new AbortController();
    let src = "";
    void readMedia(
      "journal-videos",
      toJournalVideoPath(clip.video_path!),
      task.signal
    )
      .then((blob) => {
        if (task.signal.aborted) return;
        src = URL.createObjectURL(blob);
        setUrl(src);
      })
      .catch(() => {
        if (!task.signal.aborted) setFailed(true);
      });
    return () => {
      task.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [clip.video_path]);
  const start = timing?.startSeconds ?? 0;
  const end = start + (timing?.segmentSeconds ?? 0);
  useEffect(() => {
    const video = ref.current;
    if (!video || !length) return;
    video.pause();
    video.currentTime = Math.min(start, length);
  }, [start, end, length]);
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const tick = () => {
      const video = ref.current;
      if (!video || video.paused) return;
      if (video.currentTime >= end) {
        video.pause();
        return;
      }
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [playing, end]);
  if (failed)
    return (
      <p className="text-sm text-muted-foreground">{t("reel.previewFailed")}</p>
    );
  if (!url)
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {t("reel.loading")}
      </p>
    );
  return (
    <div className="space-y-2">
      <video
        muted={!includeAudio}
        playsInline
        preload="auto"
        ref={ref}
        src={url}
        className="max-h-44 w-full rounded-xl bg-muted"
        onError={() => setFailed(true)}
        onLoadedMetadata={(e) => {
          const seconds = e.currentTarget.duration;
          if (Number.isFinite(seconds) && seconds > 0) {
            setLength(seconds);
            onLength(seconds);
          }
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      {length > 0 && (
        <>
          <input
            type="range"
            className="h-8 w-full accent-primary"
            aria-label={t("reel.scrub")}
            min={0}
            max={Math.floor((latestStart(length) + 1e-6) * 10) / 10}
            step=".1"
            value={start}
            onChange={(e) => onStart(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs tabular-nums text-muted-foreground">
              {t("reel.available", { seconds: +length.toFixed(2) })}
            </span>
            <Button
              variant="outline"
              className="h-11 rounded-full"
              disabled={!timing || start > latestStart(length) + 1e-6}
              onClick={() => {
                const video = ref.current;
                if (!video) return;
                video.currentTime = start;
                void video.play().catch(() => setFailed(true));
              }}
            >
              <Play size={14} />
              {t("reel.preview")}
            </Button>
          </div>
          {start > latestStart(length) + 1e-6 ? (
            <p role="alert" className="text-sm text-destructive">
              {t("reel.tooLate")}
            </p>
          ) : (
            end > length + 0.001 && (
              <p className="text-xs text-muted-foreground">
                {t("reel.endsEarly", { seconds: +(length - start).toFixed(2) })}
              </p>
            )
          )}
        </>
      )}
    </div>
  );
}

interface CutEditorProps {
  clips: JournalEntry[];
  duration: string;
  setDuration: (value: string) => void;
  edits: Record<string, CutFields>;
  onEdit: (id: string, fields: CutFields) => void;
  onLength: (id: string, seconds: number) => void;
}

export function ReelCuts({
  clips,
  duration,
  setDuration,
  edits,
  onEdit,
  onLength,
}: CutEditorProps) {
  const { t } = useTranslation("journal");
  const [expanded, setExpanded] = useState(false);
  const [current, setCurrent] = useState("");
  const custom = clips.filter((c) => edits[c.id]).length;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{t("reel.duration")}</p>
          <p className="text-xs text-muted-foreground">
            {t("reel.limit", { min: REEL_MIN_SECONDS, max: CLIP_MAX_SECONDS })}
          </p>
        </div>
        <Seconds
          label={t("reel.duration")}
          value={duration}
          onChange={setDuration}
          invalid={!resolveCut(duration)}
        />
      </div>
      <div className="rounded-2xl border">
        <Button
          variant="ghost"
          className="h-12 w-full justify-start rounded-2xl px-3"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <Scissors size={16} />
          {t("reel.customize")}
          <span className="ml-auto text-xs tabular-nums text-muted-foreground">
            {custom}/{clips.length}
          </span>
          <ChevronDown size={16} className={cn(expanded && "rotate-180")} />
        </Button>
        {expanded && (
          <div className="divide-y border-t">
            <p className="px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {t("reel.customHint")}
            </p>
            <div className="max-h-[52dvh] divide-y overflow-y-auto">
              {clips.map((clip) => {
                const { id, entry_date: date } = clip;
                const fields = edits[id] ?? {};
                const timing = resolveCut(duration, fields);
                const open = current === id;
                const setStart = (start: string) =>
                  onEdit(id, { ...fields, start });
                return (
                  <div
                    key={id}
                    className={cn("space-y-2 px-2 py-2", open && "bg-muted/25")}
                  >
                    <div className="flex items-center gap-1">
                      <Button
                        className="h-auto min-h-11 min-w-0 flex-1 justify-start gap-1 px-1 text-left"
                        variant="ghost"
                        aria-expanded={open}
                        onClick={(e) => {
                          const row =
                            e.currentTarget.parentElement?.parentElement;
                          setCurrent(open ? "" : id);
                          if (!open)
                            requestAnimationFrame(() =>
                              row?.scrollIntoView({ block: "start" })
                            );
                        }}
                      >
                        <ChevronDown
                          size={15}
                          className={cn(open && "rotate-180")}
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold tabular-nums">
                            {date}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {clip.day_emoji} {clip.title}
                          </span>
                        </span>
                      </Button>
                      <Seconds
                        label={t("reel.lengthFor", { date })}
                        value={fields.duration ?? duration}
                        invalid={!timing}
                        onChange={(value) =>
                          onEdit(id, { ...fields, duration: value })
                        }
                      />
                    </div>
                    {open && (
                      <div className="space-y-2 px-1">
                        <div className="flex items-center justify-between gap-1 text-sm">
                          {t("reel.startAt")}
                          <Seconds
                            label={t("reel.startAt")}
                            value={fields.start ?? "0"}
                            start
                            onChange={setStart}
                          />
                        </div>
                        <CutPreview
                          clip={clip}
                          timing={timing}
                          onStart={setStart}
                          onLength={(seconds) => onLength(id, seconds)}
                        />
                      </div>
                    )}
                    {edits[id] && (
                      <Button
                        variant="ghost"
                        className="h-10 rounded-full text-xs text-primary"
                        onClick={() => onEdit(id, {})}
                      >
                        <RotateCcw size={14} />
                        {t("reel.reset")}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
