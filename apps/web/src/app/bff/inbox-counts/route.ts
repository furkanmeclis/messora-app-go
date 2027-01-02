import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { bffJson } from '@/lib/server/bff';
import type { Schemas } from '@/lib/types';

/*
 * How many open conversations each tab of the inbox holds (hooks/use-unread-
 * conversations.ts). A number the server left out stays out: the tab then
 * shows its name only.
 */
export const GET = (req: NextRequest) =>
    bffJson(req, async () => {
        const r = await api<Schemas['InboxCounts']>(
            '/conversations/counts',
            // The browser waits when the request limit is used up.
            { patient: false },
        );
        return r.data;
    });
