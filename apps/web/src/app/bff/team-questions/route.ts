import type { NextRequest } from 'next/server';
import { api } from '@/lib/server/api';
import { bffJson } from '@/lib/server/bff';
import type { Schemas } from '@/lib/types';

/* The questions the AI asks the team now (components/team-questions). */
export const GET = (req: NextRequest) =>
    bffJson(req, () =>
        api<Schemas['TeamQuestion'][]>('/team-questions', {
            patient: false,
        }).then((r) => r.data ?? []),
    );
