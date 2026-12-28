import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { api, ApiError } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { errorMessage } from '@/lib/server/actions';
import { compareRequest, parseSelection, type Comparison } from '@/lib/compare';
import { zonedToUtc } from '@/lib/timezone';
import { getT } from '@/i18n/server';
import type { Campaign } from '@/lib/types';
import type { CampaignLabel } from '../compare-actions';
import { CompareView } from './compare-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('compare.x.compare_title') };
}

export default async function ComparePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('campaigns.read');
    const sel = parseSelection(await searchParams);
    const timezone = me.user.timezone || 'UTC';
    const labels = (await api<CampaignLabel[]>('/campaign-labels')).data;
    // Labels that were deleted since the address was shared.
    if (sel.kind === 'labels') {
        const known = (id: string) => labels.some((l) => l.id === id);
        sel.ids = sel.ids.filter(known);
        sel.within = sel.within.filter(known);
    }
    let result: Comparison | null = null;
    let problem = '';
    if (sel.ids.length > 1) {
        const q = new URLSearchParams({ tz: timezone });
        const request = compareRequest(sel, (at) => zonedToUtc(at, timezone));
        for (const [k, v] of Object.entries(request))
            if (v !== undefined) q.set(k, String(v));
        try {
            result = (await api<Comparison>(`/campaigns/compare?${q}`)).data;
        } catch (err) {
            if (!(err instanceof ApiError) || err.status === 401) throw err;
            problem = await errorMessage(err);
        }
    }
    // The names of chosen campaigns the result does not have.
    const names: Record<string, string> = {};
    if (sel.kind === 'campaigns') {
        for (const c of result?.campaigns ?? []) names[c.id] = c.name;
        await Promise.all(
            sel.ids
                .filter((id) => !names[id])
                .map(async (id) => {
                    const c = await api<Campaign>(`/campaigns/${id}`).catch(
                        () => null,
                    );
                    if (c) names[id] = c.data.name;
                }),
        );
        sel.ids = sel.ids.filter((id) => names[id]);
    }
    const t = await getT();
    return (
        <div className="space-y-4">
            <Link
                href="/campaigns"
                className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" /> {t('nav.campaigns')}
            </Link>
            <CompareView
                selection={sel}
                labels={labels}
                names={names}
                result={result}
                problem={problem}
                timezone={timezone}
            />
        </div>
    );
}
