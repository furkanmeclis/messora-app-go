import type { Metadata } from 'next';
import { ExternalLink, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import { statusPageURL } from '@/lib/server/status';
import type { Schemas } from '@/lib/types';
import { AdminListPage } from '../list-page';
import { IncidentList, NewIncident } from './incidents-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.incidents.title') };
}

const KINDS = ['incident', 'maintenance'] as const;

/** The status page's incidents and maintenance windows. */
export default async function StatusIncidentsPage({
    searchParams,
}: {
    searchParams: Promise<{ kind?: string }>;
}) {
    const sp = await searchParams;
    const [t, , incidents, statusURL] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['StatusIncident'][]>(
            '/platform/status/incidents?limit=100',
        ).then((r) => r.data),
        statusPageURL(),
    ]);
    // The API does not filter by kind; the whole list is on the page.
    const kind = KINDS.find((k) => k === sp.kind);
    const rows = kind ? incidents.filter((i) => i.kind === kind) : incidents;
    return (
        <AdminListPage
            icon={<Megaphone />}
            title={t('ops.incidents.title')}
            description={t('ops.incidents.description')}
            actions={
                <>
                    {statusURL && (
                        <Button asChild variant="outline">
                            <a
                                href={statusURL}
                                target="_blank"
                                rel="noreferrer"
                                data-testid="status-page-link"
                            >
                                <ExternalLink />
                                {t('ops.incidents.openPublic')}
                            </a>
                        </Button>
                    )}
                    <NewIncident />
                </>
            }
            filters={{
                chips: {
                    param: 'kind',
                    allLabel: t('admin.table.all'),
                    chips: KINDS.map((k) => ({
                        value: k,
                        label: t(`ops.incidents.kind.${k}`),
                        count: incidents.filter((i) => i.kind === k).length,
                        tone: k === 'incident' ? 'bad' : 'muted',
                    })),
                },
            }}
        >
            <IncidentList incidents={rows} />
        </AdminListPage>
    );
}
