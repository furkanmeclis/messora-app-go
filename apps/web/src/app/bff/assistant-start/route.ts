import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { bffJson } from '@/lib/server/bff';
import type { Schemas } from '@/lib/types';

/* What the start of a chat shows (components/assistant/start-screen). */
export const GET = (req: NextRequest) =>
    bffJson(req, () =>
        api<Schemas['AssistantStart']>('/assistant/start', {
            patient: false,
        }).then((r) => r.data),
    );
