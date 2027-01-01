import { Heart } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { UseJournalEntryReturn } from "@/components/journal/hooks/use-journal-entry";
import { Button } from "@/components/ui/button";

import { cn } from "@/lib/utils";

type Journal = UseJournalEntryReturn;

interface JournalMetaBarProps {
  journal: Journal;
  onEditRequest: () => void;
}

export default function JournalMetaBar({
  journal,
  onEditRequest,
}: JournalMetaBarProps) {
  const { t } = useTranslation("journal");
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <Button
        variant="ghost"
        size="iconRoundMd"
        onClick={() => {
          const next = !journal.draftBookmarked;
          journal.setDraftBookmarked(next);
          journal.saveBookmark(next);
        }}
        aria-pressed={journal.draftBookmarked}
        className="size-11 text-primary"
        title={journal.draftBookmarked ? t("removeBookmark") : t("bookmarkDay")}
        aria-label={
          journal.draftBookmarked ? t("removeBookmark") : t("bookmarkDay")
        }
      >
        <Heart
          className={cn(
            "size-5 transition-colors",
            journal.draftBookmarked &&
              "fill-terracotta-text text-terracotta-text"
          )}
        />
      </Button>
      <Button
        variant="ghost"
        onClick={onEditRequest}
        className="order-first h-11 px-0 text-sm font-semibold text-primary"
        aria-label={t("editJournal")}
      >
        {t("editShort")}
      </Button>
    </div>
  );
}
