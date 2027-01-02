import type { ApiClient, Schemas } from '@/api/client';

/*
 * What servers newer than this app's API description send. Everything here
 * can be missing: an older server leaves it out or answers 404.
 */

/** Of a greeting and of the start of a chat: what the newest one is about. */
export type OpenItem = Schemas['AssistantGreetingItem'] & {
    /** Who asked the newest question. */
    person?: string;
    /** The question, the record of the change or the file's name. */
    text?: string;
    /** As `text` (or the person), in the start of a chat. */
    name?: string;
    /** The tool of the newest change that waits. */
    tool?: string;
    /** How many people that change reaches. */
    people?: number;
};

/** A night summary's figures before this one, oldest first. */
export type SummaryBefore = {
    from: string;
    to: string;
    items: { key: string; count: number }[];
};

/** How long a step took, in milliseconds. */
export const durationOf = (part: object): number => {
    const ms = (part as { duration_ms?: unknown }).duration_ms;
    return typeof ms === 'number' && ms > 0 ? ms : 0;
};

const isItem = (x: unknown): x is OpenItem =>
    typeof x === 'object' &&
    x !== null &&
    typeof (x as OpenItem).kind === 'string' &&
    typeof (x as OpenItem).count === 'number';

/** What waits for the member now; nothing from a server without it. */
export async function readWaiting(api: ApiClient): Promise<OpenItem[]> {
    const get = api.GET as unknown as (
        path: string,
    ) => Promise<{ data?: unknown; response: Response }>;
    const r = await get('/assistant/start');
    if (!r.response.ok) return [];
    const items = (r.data as { data?: { items?: unknown } } | undefined)?.data
        ?.items;
    return Array.isArray(items) ? items.filter(isItem) : [];
}
