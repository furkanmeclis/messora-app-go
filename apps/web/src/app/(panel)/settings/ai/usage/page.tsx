import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { requirePermission } from '@/lib/server/auth';
import { extensionActive } from '@/lib/feature-gates';
import type { Schemas } from '@/lib/types';
import { SettingsHeading } from '../../heading';
import { RANGES, type Range } from './ranges';
import { UsageClient } from './usage-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ai.usage.title') };
}

type Summary = Schemas['AIUsageSummary'];

/** The instants of a preset period, ending now. */
function period(range: Range, now: Date): { from: Date; to: Date } {
    const to = new Date(now.getTime() + 60_000);
    if (range === 'month')
        return {
            from: new Date(
                Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
            ),
            to,
        };
    const days = Number(range);
    const from = new Date(now);
    from.setUTCHours(0, 0, 0, 0);
    from.setUTCDate(from.getUTCDate() - (days - 1));
    return { from, to };
}

export default async function AIUsagePage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('ai.read');
    const sp = await searchParams;
    const range: Range = (RANGES as readonly string[]).includes(sp.range ?? '')
        ? (sp.range as Range)
        : '30';
    const { from, to } = period(range, new Date());
    const load = (group: string, extra: Record<string, string> = {}) =>
        api<Summary>(
            `/ai/usage/summary?${new URLSearchParams({
                from: from.toISOString(),
                to: to.toISOString(),
                group_by: group,
                ...extra,
            })}`,
        ).then((r) => r.data);
    const [day, campaign, purpose] = await Promise.all([
        load('day'),
        load('campaign'),
        load('purpose'),
    ]);
    // Departments mode: the AI routing calls by the department they named.
    const routing = extensionActive('departments', me.tenant?.plan?.extensions)
        ? await load('department', { purpose: 'route' }).catch(() => null)
        : null;
    return (
        <>
            <SettingsHeading page="ai-usage" />
            <UsageClient
                range={range}
                from={from.toISOString()}
                summary={day}
                byCampaign={campaign.groups}
                byPurpose={purpose.groups}
                routing={routing}
            />
        </>
    );
}
