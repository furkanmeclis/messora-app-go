import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { bffJson, listOnceEnrolled } from '@/lib/server/bff';
import type { Schemas } from '@/lib/types';

/* Questions between the member and colleagues (components/colleague-questions);
   with ?thread the member's own in that chat with Ora. */
export const GET = (req: NextRequest) =>
    bffJson(req, () => {
        const thread = req.nextUrl.searchParams.get('thread');
        return listOnceEnrolled(() =>
            api<Schemas['ColleagueQuestion'][]>(
                `/colleague-questions${thread ? `?thread_id=${encodeURIComponent(thread)}` : ''}`,
                { patient: false },
            ),
        );
    });
