import { useTranslation } from "react-i18next";
import { PassportStamp, CompletionStamp } from "@/components/ui/keepsake-art";
import { isJournalEntryComplete } from "@/lib/journal";
import type { JournalEntry } from "@/lib/db/types";

export type DayMark = "rest" | "tasks";
function dayNumber(date: string) {
  return Date.parse(date) / 86400000;
}

export function ArchiveStamps({
  entry,
  extra,
  compact = false,
}: {
  entry: JournalEntry;
  extra?: DayMark;
  compact?: boolean;
}) {
  const { t } = useTranslation("journal");
  if (!isJournalEntryComplete(entry)) return null;
  const key = dayNumber(entry.entry_date);
  const jitter = (n: number) => {
    const v = Math.sin(key * 12.9898 + n * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  const tilt = Math.round(90 * jitter(8) - 45);
  const angle = Math.round(90 * jitter(extra === "rest" ? 5 : 7) - 45);
  const alternate = (tilt > 0 ? -1 : 1) * (24 + Math.round(21 * jitter(4)));
  const render = (kind: "journal" | DayMark, n: number, rotation: number) => {
    const label = t(
      kind === "journal"
        ? "recorded"
        : kind === "rest"
          ? "archive.rest"
          : "archive.done"
    );
    if (!compact)
      return (
        <CompletionStamp
          kind={kind}
          label={label}
          className={kind === "tasks" ? "-rotate-3 py-[3px]" : "py-[3px]"}
        />
      );
    const x = Math.round((jitter(n) - 0.5) * (extra ? 8 : 14)),
      y = Math.round(8 * jitter(n + 1)) - 2;
    return (
      <PassportStamp
        kind={kind}
        label={label}
        className="archive-imprint"
        style={{ transform: `translate(${x}px,${y}px) rotate(${rotation}deg)` }}
      />
    );
  };
  return (
    <span className={compact ? "date-stamps" : "entry-stamps"}>
      {render("journal", 1, tilt)}
      {extra &&
        render(extra, 7, Math.abs(angle - tilt) < 24 ? alternate : angle)}
    </span>
  );
}
