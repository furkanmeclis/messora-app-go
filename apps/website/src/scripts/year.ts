// The year of the copyright line. The build writes its own year into the page;
// a site that is not rebuilt at New Year catches up when the page opens.

/** The later of the written year and now: a device's wrong clock never takes the line back. */
export function copyrightYear(written: string | null | undefined, now: Date = new Date()): string {
  return String(Math.max(Number(written) || 0, now.getFullYear()));
}

export function showCopyrightYear(root: Pick<ParentNode, 'querySelectorAll'> = document, now: Date = new Date()) {
  for (const el of root.querySelectorAll('[data-year]')) {
    const year = copyrightYear(el.textContent, now);
    if (el.textContent !== year) el.textContent = year;
  }
}
