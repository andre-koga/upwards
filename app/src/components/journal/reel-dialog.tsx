import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";
import { useFilmAudio, setFilmAudio } from "@/lib/journal/use-film-audio";
import { ReelCuts } from "./reel-cuts";
import {
  latestStart,
  resolveCut,
  type CutFields,
} from "@/lib/journal/reel-timing";
import { Clapperboard, Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogDismiss,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { readMedia } from "@/lib/drive/storage";
import type { JournalEntry } from "@/lib/db/types";
import { isNativeBuild } from "@/lib/platform/native";
import { toJournalVideoPath } from "@/lib/journal/video-storage";
import { VideoCompressionError } from "@/lib/journal/video-compression-error";

type Film = {
  file: File;
  url: string;
  skipped: string[];
  silent: string[];
  shortened: string[];
  count: number;
  seconds: number;
};
async function save(film: Film) {
  if (isNativeBuild) {
    const { invoke } = await import("@tauri-apps/api/core");
    const chunk = 512 * 1024;
    await invoke("start_reel");
    try {
      for (let i = 0; i < film.file.size; i += chunk) {
        await invoke(
          "append_reel",
          await film.file.slice(i, i + chunk).arrayBuffer()
        );
      }
      return await invoke<string>("finish_reel");
    } catch (error) {
      await invoke("discard_reel").catch(() => undefined);
      throw error;
    }
  }
  const link = document.createElement("a");
  link.href = film.url;
  link.download = film.file.name;
  document.body.append(link);
  link.click();
  link.remove();
  return "";
}

export function ReelDialog({ entries }: { entries: JournalEntry[] }) {
  const { t } = useTranslation("journal");
  const [open, setOpen] = useState(false);
  const clips = useMemo(
    () =>
      entries
        .filter((e) => !e.deleted_at && e.video_path?.trim())
        .sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
    [entries]
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="h-9 gap-2 rounded-full bg-sage px-3 text-xs font-bold text-primary"
          aria-label={t("reel.title")}
          title={t("reel.title")}
        >
          <Clapperboard size={16} />
          <span className="sm:hidden">{t("reel.shortTitle")}</span>
          <span className="hidden sm:inline">{t("reel.title")}</span>
        </Button>
      </DialogTrigger>
      <DialogContent
        panel
        className="film-panel grid-cols-[minmax(0,1fr)] p-4 sm:max-w-lg sm:p-6"
      >
        <DialogDismiss />
        <DialogTitle className="pr-7">{t("reel.title")}</DialogTitle>
        <DialogDescription>
          {t(clips.length ? "reel.hint" : "reel.start")}
        </DialogDescription>
        {open && clips.length > 0 && <ReelForm clips={clips} />}
      </DialogContent>
    </Dialog>
  );
}

function ReelForm({ clips }: { clips: JournalEntry[] }) {
  const includeAudio = useFilmAudio();
  const { t: settings } = useTranslation("settings");
  const { t } = useTranslation("journal");
  const [from, setFrom] = useState(clips[0].entry_date);
  const [to, setTo] = useState(clips[clips.length - 1].entry_date);
  const [duration, setDuration] = useState("1");
  const [edits, setEdits] = useState<Record<string, CutFields>>({});
  const [portrait, setPortrait] = useState(true);
  const [done, setDone] = useState<number | null>(null);
  const [film, setFilm] = useState<Film | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = clips.filter(
    (c) => from && to && c.entry_date >= from && c.entry_date <= to
  );
  const [lengths, setLengths] = useState<Record<string, number>>({});
  const cuts = selected.map((clip) => resolveCut(duration, edits[clip.id]));
  const remaining = (index: number) =>
    (lengths[selected[index].id] ?? Infinity) -
    (cuts[index]?.startSeconds ?? 0);
  const total = cuts.reduce(
    (sum, cut, i) => sum + Math.min(cut?.segmentSeconds ?? 0, remaining(i)),
    0
  );
  const valid =
    !!resolveCut(duration) &&
    cuts.every(
      (cut, i) =>
        cut !== null &&
        cut.startSeconds <=
          latestStart(lengths[selected[i].id] ?? Infinity) + 1e-6
    );
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(
    () => () => {
      if (film) URL.revokeObjectURL(film.url);
    },
    [film]
  );
  const build = async () => {
    if (!valid || !selected.length) return;
    const job = new AbortController();
    controller.current = job;
    const skipped: string[] = [];
    const silent: string[] = [];
    const shortened: string[] = [];
    setDone(0);
    setError("");
    setSaved("");
    try {
      const { compileClips } = await import("@/lib/journal/clip-compile");
      const result = await compileClips(
        selected.map(
          (e) => () =>
            readMedia(
              "journal-videos",
              toJournalVideoPath(e.video_path!),
              job.signal
            )
        ),
        {
          includeAudio,
          cuts: cuts.filter((cut) => cut !== null),
          onSilent: (i) => silent.push(selected[i].entry_date),
          onShortened: (i) => shortened.push(selected[i].entry_date),
          signal: job.signal,
          width: portrait ? 720 : 1280,
          height: portrait ? 1280 : 720,
          onProgress: (n) => {
            if (!job.signal.aborted) setDone(n);
          },
          onSkip: (i) => skipped.push(selected[i].entry_date),
        }
      );
      if (job.signal.aborted) return;
      const file = new File([result.blob], `Upwards-${from}-${to}.mp4`, {
        type: "video/mp4",
      });
      setFilm({
        file,
        url: URL.createObjectURL(file),
        skipped,
        silent,
        shortened,
        count: result.clipsUsed,
        seconds: +result.seconds.toFixed(2),
      });
    } catch (err) {
      if (!job.signal.aborted)
        setError(
          t(
            err instanceof VideoCompressionError && err.code === "no_h264"
              ? "reel.unsupported"
              : err instanceof VideoCompressionError && err.code === "audio"
                ? "reel.audioFailed"
                : "reel.failed"
          )
        );
    } finally {
      if (!job.signal.aborted) setDone(null);
    }
  };
  const deliver = async (share: boolean) => {
    setSaving(true);
    setError("");
    setSaved("");
    try {
      if (!film) return;
      if (share) await navigator.share({ files: [film.file] });
      else setSaved(await save(film));
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError"))
        setError(t("reel.saveFailed"));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="min-w-0 space-y-4">
      {film ? (
        <>
          <video
            controls
            playsInline
            className="max-h-[38dvh] w-full rounded-xl bg-muted"
            src={film.url}
          />
          <p role="status">
            {t("reel.ready", { count: film.count, seconds: film.seconds })}
          </p>
          {(["silent", "shortened", "skipped"] as const).map(
            (key) =>
              film[key].length > 0 && (
                <details key={key}>
                  <summary className="cursor-pointer text-sm">
                    {t("reel." + key)} ({film[key].length})
                  </summary>
                  <p className="text-xs">{film[key].join(", ")}</p>
                </details>
              )
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              className="h-11"
              disabled={saving}
              onClick={() => void deliver(false)}
            >
              <Download size={16} />
              {t("reel.save")}
            </Button>
            {navigator.canShare?.({ files: [film.file] }) && (
              <Button
                variant="outline"
                className="h-11"
                disabled={saving}
                onClick={() => void deliver(true)}
              >
                <Share size={16} />
                {t("reel.share")}
              </Button>
            )}
          </div>
          {saved && (
            <p className="break-all text-sm" role="status">
              {t("reel.saved", { path: saved })}
            </p>
          )}
          <Button
            variant="ghost"
            disabled={saving}
            onClick={() => {
              setFilm(null);
              setError("");
            }}
          >
            {t("reel.back")}
          </Button>
        </>
      ) : done !== null ? (
        <div className="space-y-3">
          <p role="status">
            {t("reel.progress", { done, count: selected.length })}
          </p>
          <progress
            className="w-full accent-primary"
            value={done}
            max={selected.length}
          />
          <Button
            variant="outline"
            onClick={() => {
              controller.current?.abort();
              setDone(null);
            }}
          >
            {t("reel.cancel")}
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-sm">
              {t("reel.fromDate")}
              <Input
                type="date"
                className="mt-1 h-11 min-w-0"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="min-w-0 text-sm">
              {t("reel.toDate")}
              <Input
                type="date"
                className="mt-1 h-11 min-w-0"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </div>
          <label className="flex items-center justify-between gap-3 py-2">
            {settings("filmAudio")}
            <Switch checked={includeAudio} onCheckedChange={setFilmAudio} />
          </label>
          {selected.length > 0 && (
            <ReelCuts
              clips={selected}
              duration={duration}
              setDuration={setDuration}
              edits={edits}
              onLength={(id, seconds) =>
                setLengths((prev) => ({ ...prev, [id]: seconds }))
              }
              onEdit={(id, fields) =>
                setEdits((prev) => {
                  const next = { ...prev };
                  if (Object.keys(fields).length) next[id] = fields;
                  else delete next[id];
                  return next;
                })
              }
            />
          )}
          <div role="group" aria-label={t("reel.size")} className="flex gap-2">
            {[true, false].map((vertical) => (
              <Button
                key={String(vertical)}
                className="h-11 flex-1"
                variant={portrait === vertical ? "default" : "outline"}
                aria-pressed={portrait === vertical}
                onClick={() => setPortrait(vertical)}
              >
                {t(vertical ? "reel.portrait" : "reel.landscape")}
              </Button>
            ))}
          </div>
          <p role="status" className="text-sm">
            {selected.length
              ? valid
                ? t("reel.estimate", {
                    count: selected.length,
                    seconds: +total.toFixed(2),
                  })
                : t("reel.invalid")
              : t("reel.empty")}
          </p>
          <Button
            className="h-11 w-full"
            disabled={!selected.length || !valid}
            onClick={() => void build()}
          >
            {t("reel.build")}
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
