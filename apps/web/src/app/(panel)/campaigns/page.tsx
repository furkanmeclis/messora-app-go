import type { Metadata } from 'next';
import Link from 'next/link';
import { GitCompareArrows, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/server/api';
import { can, requirePermission } from '@/lib/server/auth';
import type { Campaign } from '@/lib/types';
import { getT } from '@/i18n/server';
import { PageHeading } from '../panel-header';
import { CAMPAIGN_STATUSES } from './campaign-ui';
import { CampaignList, LabelFilterRow, StatusFilter } from './campaigns-client';
import type { CampaignLabel } from './compare-actions';
import { ManageLabels } from './labels';
import { listParams, parseListFilter } from './list-filter';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('campaigns.title') };
}

export default async function CampaignsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const me = await requirePermission('campaigns.read');
    const sp = await searchParams;
    const status = CAMPAIGN_STATUSES.find((s) => s === sp.status) ?? '';
    const labels = (await api<CampaignLabel[]>('/campaign-labels')).data;
    const filter = parseListFilter(
        sp,
        status,
        labels.map((l) => l.id),
    );
    const [list, t] = await Promise.all([
        api<Campaign[]>(`/campaigns?${listParams(filter)}`),
        getT(),
    ]);
    const canCreate = can(me, 'campaigns.create');

    return (
        <>
            <PageHeading
                title={t('campaigns.title')}
                description={t('campaigns.description')}
                actions={
                    <>
                        {canCreate && <ManageLabels labels={labels} />}
                        <Button asChild variant="outline">
                            <Link href="/campaigns/compare">
                                <GitCompareArrows /> {t('compare.compare')}
                            </Link>
                        </Button>
                        {canCreate && (
                            <Button asChild shortcut="n">
                                <Link href="/campaigns/new">
                                    <Plus /> {t('campaigns.newCampaign')}
                                </Link>
                            </Button>
                        )}
                    </>
                }
            />
            <div className="space-y-4">
                <StatusFilter filter={filter} />
                <LabelFilterRow filter={filter} labels={labels} />
                <CampaignList
                    key={listParams(filter)}
                    initial={list.data}
                    initialCursor={list.nextCursor}
                    filter={filter}
                    labels={labels}
                    canCreate={canCreate}
                />
            </div>
        </>
    );
}
