// One history of a ticket from its events and its notes.
import type { Schemas } from './types';

type Event = Schemas['TicketEvent'];
type Note = Schemas['TicketNote'];

export type TimelineItem =
    | { kind: 'event'; id: string; at: string; event: Event }
    | { kind: 'note'; id: string; at: string; note: Note };

/** Events and notes together, oldest first. A "note added" event gives way
 * to its note when the note is there; without it (a note of a department
 * the reader is not in) the event stays. */
export function ticketTimeline(events: Event[], notes: Note[]): TimelineItem[] {
    const shown = new Set(notes.map((n) => n.id));
    const items: TimelineItem[] = [
        ...events
            .filter(
                (e) =>
                    e.kind !== 'note_added' ||
                    !shown.has(String(e.data.note_id ?? '')),
            )
            .map((event) => ({
                kind: 'event' as const,
                id: event.id,
                at: event.created_at,
                event,
            })),
        ...notes.map((note) => ({
            kind: 'note' as const,
            id: note.id,
            at: note.created_at,
            note,
        })),
    ];
    return items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** The before and after of a change event, null for other events. */
export function changeOf(
    e: Event,
): { from: string | null; to: string | null } | null {
    if (!e.kind.endsWith('_changed') && e.kind !== 'archive_moved') return null;
    const { from, to } = e.data;
    if (from === undefined && to === undefined) return null;
    const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);
    return { from: text(from), to: text(to) };
}
