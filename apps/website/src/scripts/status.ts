// The live state on /status: reads the public document of status.messora.tech in
// the browser. Whatever cannot be read or trusted is shown as "could not be
// read", never as "all is well" or as an outage.

/** What the status page can say about the system and about one service. */
export const STATES = ['operational', 'degraded', 'partial_outage', 'major_outage', 'maintenance'] as const;
export type State = (typeof STATES)[number];
export interface Snapshot { overall: State; services: Record<string, State>; checked: Date }

const isState = (v: unknown): v is State => (STATES as readonly unknown[]).includes(v);

/** The services are checked every minute; good news older than this proves nothing. */
export const TOO_OLD = 15 * 60_000;

/** The document as a snapshot, or null when it says nothing reliable. */
export function readSnapshot(doc: unknown, now: Date = new Date()): Snapshot | null {
  const d = doc as { status?: unknown; updated_at?: unknown; components?: unknown } | null;
  if (!d || typeof d !== 'object' || !isState(d.status) || !Array.isArray(d.components)) return null;
  const checked = new Date(typeof d.updated_at === 'string' ? d.updated_at : NaN);
  if (Number.isNaN(checked.getTime())) return null;
  if (d.status === 'operational' && now.getTime() - checked.getTime() > TOO_OLD) return null;
  const services: Record<string, State> = {};
  for (const c of d.components) if (c && typeof c.key === 'string' && isState(c.status)) services[c.key] = c.status;
  return Object.keys(services).length ? { overall: d.status, services, checked } : null;
}

/** Day and time in Turkish time, as on the status page. */
export function formatChecked(d: Date, intl: string): string {
  return `${new Intl.DateTimeFormat(intl, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(d)}\u00a0(UTC+3)`;
}

interface Copy { overall: Record<State, string>; state: Record<State, string>; checked: string; failed: string; intl: string }

export function start(root: HTMLElement, load: typeof fetch = fetch) {
  const copy = JSON.parse(root.dataset.copy!) as Copy;
  const head = root.querySelector<HTMLElement>('[data-overall]')!;
  const note = root.querySelector<HTMLElement>('[data-note]')!;
  // Unchanged text is left alone, so a screen reader is not told it again.
  const say = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

  function show(s: Snapshot | null) {
    root.dataset.state = s?.overall ?? 'unknown';
    head.hidden = !s;
    say(head, s ? copy.overall[s.overall] : '');
    say(note, s ? copy.checked.replace('{0}', formatChecked(s.checked, copy.intl)) : copy.failed);
    for (const row of root.querySelectorAll<HTMLElement>('[data-service]')) {
      const state = s?.services[row.dataset.service!];
      row.dataset.state = state ?? 'unknown';
      say(row.querySelector('[data-state-text]')!, state ? copy.state[state] : '');
    }
  }

  async function refresh() {
    try {
      const res = await load(root.dataset.src!, { signal: AbortSignal.timeout(10_000), credentials: 'omit' });
      show(res.ok ? readSnapshot(await res.json()) : null);
    } catch {
      show(null);
    }
  }
  setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  return refresh();
}
