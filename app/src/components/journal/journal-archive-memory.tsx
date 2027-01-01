import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Memory } from "@/lib/db/types";
import JournalArchivePhotoGrid from "@/components/journal/journal-archive-photos";
import { Button } from "@/components/ui/button";

interface JournalArchiveMemoryProps {
  memory: Memory;
  onEdit: (memory: Memory) => void;
  onTrash: (memory: Memory) => void;
}

export default function JournalArchiveMemory({
  memory,
  onEdit,
  onTrash,
}: JournalArchiveMemoryProps) {
  const { t } = useTranslation("journal", { keyPrefix: "archive.memory" });
  const label = memory.time_label?.trim();
  const text = memory.text_content?.trim();
  const photoPaths = memory.photo_paths ?? [];
  return (
    <article className="recollection">
      <Button
        variant="bare"
        className="memory-text"
        onClick={() => onEdit(memory)}
      >
        <strong>{label || t("kicker")}</strong>
        <span>{text}</span>
      </Button>
      <Button
        variant="ghost"
        size="iconRoundMd"
        className="absolute right-0 top-2 text-muted-foreground"
        onClick={() => onTrash(memory)}
        aria-label={t("trash")}
      >
        <Trash2 size={15} />
      </Button>
      <div className="record-media">
        <JournalArchivePhotoGrid
          photoPaths={photoPaths}
          layout="strip"
          previewLimit={8}
        />
      </div>
    </article>
  );
}
