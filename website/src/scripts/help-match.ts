// Help center search matching (pure; help-match.test.ts). Items come from
// /help/search-index.json (src/lib/help.ts → helpIndex).

export interface Item { u: string; t: string; d: string; c: string; h: string; b: string }

/** Lower case without accents; Turkish ı/İ fold to i. */
export function fold(s: string): string {
  return s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

/**
 * Articles matching every query word (as a word prefix), best first: a
 * title hit weighs most, then headings, the category and description, then
 * the text; a whole-word hit counts half again.
 */
export function search(items: Item[], query: string): Item[] {
  const q = words(query);
  if (!q.length) return [];
  const scored: { item: Item; score: number }[] = [];
  for (const item of items) {
    const fields = [[words(item.t), 12], [words(item.h), 5], [words(item.c), 3], [words(item.d), 3], [words(item.b), 1]] as const;
    let score = 0;
    let all = true;
    for (const w of q) {
      let best = 0;
      for (const [ws, weight] of fields) {
        for (const x of ws) {
          if (x === w) { best = Math.max(best, weight * 1.5); break; }
          if (x.startsWith(w)) best = Math.max(best, weight);
        }
      }
      if (!best) { all = false; break; }
      score += best;
    }
    if (all) scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score).map((s) => s.item);
}
