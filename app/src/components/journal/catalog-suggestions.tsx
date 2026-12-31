import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { db } from "@/lib/db";
import { catalog, fold, tagsIn } from "@/lib/journal/catalog";
import { Button } from "@/components/ui/button";

export function CatalogSuggestions({
  text,
  onChange,
  limit,
  fieldId,
}: {
  text: string;
  onChange: (value: string) => void;
  limit: number;
  fieldId: string;
}) {
  const { t } = useTranslation("journal");
  const [items, setItems] = useState<ReturnType<typeof catalog>>([]);
  useEffect(() => {
    let live = true;
    void Promise.all([db.journalEntries.toArray(), db.memories.toArray()])
      .then(([days, memories]) => {
        if (live) setItems(catalog([...days, ...memories]));
      })
      .catch(() => {
        /* Suggestions are optional when local storage is unavailable. */
      });
    return () => {
      live = false;
    };
  }, []);
  const suffix = text.match(/(?:^|\s)([#@][\p{L}\p{M}\p{N}_-]*)$/u)?.[1] ?? "";
  const base = text.slice(0, text.length - suffix.length).trimEnd();
  const used = new Set(tagsIn(base).map(fold));
  const suggestions = items
    .filter(
      ({ tag }) => !used.has(fold(tag)) && fold(tag).startsWith(fold(suffix))
    )
    .slice(0, 6);
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{t("catalog.hint")}</p>
      {suggestions.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {suggestions.map(({ tag }) => {
            const next = (base + " " + tag).trim();
            return (
              <Button
                key={tag}
                type="button"
                size="sm"
                className="h-10 rounded-full"
                variant="outline"
                disabled={next.length > limit}
                onClick={() => {
                  onChange(next);
                  document.getElementById(fieldId)?.focus();
                }}
              >
                {tag}
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
