// Help center search matching (pure; help-match.test.ts). Items come from
// /help/search-index.json (src/lib/help.ts → helpIndex).

export interface Item { u: string; t: string; d: string; c: string; h: string; b: string }

/** Lower case without accents; Turkish ı/İ fold to i. */
export function fold(s: string): string {
  return s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '');
}

const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

/** Question words and particles that say nothing about the subject (folded). */
const FILLER = new Set(('mi mu ne ve ya da de ile icin bir bu nasil neden nerede olur ben benim var yok '
  + 'a an the is are do does to of in on my i can how what when where why it and or for').split(' '));

/** The words of a query that are searched: without fillers, unless there is nothing else. */
export function terms(query: string): string[] {
  const all = words(query);
  const kept = all.filter((w) => !FILLER.has(w));
  return kept.length ? kept : all;
}

/** The start of a word without a suffix of up to three letters ("numaram" → "numa", "bitince" → "biti"). */
export const stem = (w: string) => (w.length < 5 ? w : w.slice(0, Math.max(4, w.length - 3)));

/** How well a query word fits a word of a text: whole 1.5, prefix 1, the same stem 0.5, else 0. */
function fit(w: string, x: string): number {
  if (x === w) return 1.5;
  if (x.startsWith(w)) return 1;
  return w.length >= 5 && (x.startsWith(stem(w)) || (x.length >= 5 && w.startsWith(x))) ? 0.5 : 0;
}

/**
 * Articles for a query, best first. A word matches as a whole word, a prefix
 * or by its stem; a title hit weighs most, then headings, the category and
 * description, then the text. Articles that have every word come first; only
 * when there is none are those with at least half of the words shown.
 */
export function search(items: Item[], query: string): Item[] {
  const q = terms(query);
  if (!q.length) return [];
  const scored: { item: Item; score: number; found: number }[] = [];
  for (const item of items) {
    const fields = [[words(item.t), 12], [words(item.h), 5], [words(item.c), 3], [words(item.d), 3], [words(item.b), 1]] as const;
    let score = 0;
    let found = 0;
    for (const w of q) {
      let best = 0;
      let times = 0;
      for (const [ws, weight] of fields) {
        for (const x of ws) {
          const f = fit(w, x);
          if (f) times++;
          best = Math.max(best, weight * f);
        }
      }
      // How often the word occurs only decides between equal places.
      if (best) { found++; score += best + Math.min(times, 40) / 40; }
    }
    if (found) scored.push({ item, score, found });
  }
  const whole = scored.filter((s) => s.found === q.length);
  const list = whole.length ? whole : scored.filter((s) => s.found * 2 >= q.length);
  return list.sort((a, b) => b.found - a.found || b.score - a.score).map((s) => s.item);
}
