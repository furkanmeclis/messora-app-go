import type { Metadata } from 'next';
import { ExternalLink, Megaphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getT } from '@/i18n/server';
import { papi, requirePlatformMe } from '@/lib/server/platform';
import { statusPageURL } from '@/lib/server/status';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { IncidentList } from './incidents-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('ops.incidents.title') };
}

/** The status page's incidents and maintenance windows. */
export default async function StatusIncidentsPage() {
    const [t, , incidents, statusURL] = await Promise.all([
        getT(),
        requirePlatformMe(),
        papi<Schemas['StatusIncident'][]>(
            '/platform/status/incidents?limit=100',
        ).then((r) => r.data),
        statusPageURL(),
    ]);
    return (
        <>
            <Heading
                icon={<Megaphone />}
                title={t('ops.incidents.title')}
                description={t('ops.incidents.description')}
                actions={
                    statusURL && (
                        <Button asChild variant="outline" size="sm">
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
                    )
                }
            />
            <IncidentList incidents={incidents} />
        </>
    );
}
