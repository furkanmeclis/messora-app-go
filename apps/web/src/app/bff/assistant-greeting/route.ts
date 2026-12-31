import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { bffJson } from '@/lib/server/bff';
import type { Schemas } from '@/lib/types';

/* What is open for the member after a break (components/routines/greeting). */
export const POST = (req: NextRequest) =>
    bffJson(req, () =>
        api<Schemas['AssistantGreeting']>('/assistant/greeting', {
            method: 'POST',
            patient: false,
        }).then((r) => r.data),
    );
