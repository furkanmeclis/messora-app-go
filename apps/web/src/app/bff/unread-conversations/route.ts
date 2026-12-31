import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { bffJson } from '@/lib/server/bff';
import type { Schemas } from '@/lib/types';

/*
 * The menu's count of unread conversations (hooks/use-unread-
 * conversations.ts). A route handler rather than a Server Action so it can
 * be read while other actions run.
 */
export const GET = (req: NextRequest) =>
    bffJson(req, async () => {
        const r = await api<Schemas['UnreadConversations']>(
            '/conversations/unread-count',
            // The browser waits when the request limit is used up.
            { patient: false },
        );
        // The menu is on every page: an answer that lacks something must not
        // take the page down.
        return {
            unread: r.data.unread ?? 0,
            waiting_human: r.data.waiting_human ?? 0,
            department_ids: r.data.department_ids ?? [],
        };
    });
