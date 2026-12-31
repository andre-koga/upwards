/** Keep Japanese combining marks while making Latin names accent-insensitive. */
export function fold(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
    .normalize("NFC");
}

export function tagsIn(text: string) {
  const pattern =
    /(?:^|[^\p{L}\p{M}\p{N}_])([@#][\p{L}\p{N}_][\p{L}\p{M}\p{N}_-]*)/gu;
  return Array.from(text.matchAll(pattern), (m) => m[1]);
}

export function catalog(
  rows: readonly {
    text_content?: string | null;
    title?: string | null;
    time_label?: string | null;
    deleted_at?: string | null;
  }[]
) {
  const counts = new Map<string, { tag: string; count: number }>();
  for (const row of rows) {
    if (row.deleted_at) continue;
    const seen = new Set<string>();
    for (const tag of tagsIn(
      [row.title, row.text_content, row.time_label].join(" ")
    )) {
      const key = fold(tag);
      if (seen.has(key)) continue;
      seen.add(key);
      const item = counts.get(key) ?? { tag, count: 0 };
      item.count++;
      counts.set(key, item);
    }
  }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag)
  );
}

export function matchesText(text: string, query: string) {
  const normalized = fold(text);
  const terms = fold(query).trim().split(/\s+/);
  let tags: Set<string> | undefined;
  return terms.every((term) => {
    if (!/^[@#].+/u.test(term)) return normalized.includes(term);
    tags ??= new Set(tagsIn(normalized));
    return tags.has(term);
  });
}
