'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Bug } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updateErrorGroupAction } from '../../../ops-actions';
import { Facts } from '../../admin-table';
import { AdminDetailPage, FactsCard } from '../../detail-page';
import { ToneBadge } from '../../ops-ui';

export function ErrorDetail({
    group: g,
    title,
    description,
    back,
}: {
    group: Schemas['ErrorGroupDetail'];
    title: string;
    description?: string;
    back: { href: string; label: string };
}) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [pending, start] = useTransition();
    const set = (status: Schemas['ErrorGroupStatus']) =>
        start(async () => {
            if (notify(await updateErrorGroupAction(g.id, status)))
                router.refresh();
        });
    const facts = [
        {
            label: t('ops.errors.detail.kind'),
            value: t(`ops.errors.kinds.${g.kind}`),
        },
        { label: t('ops.errors.detail.count'), value: number(g.count) },
        { label: t('ops.errors.detail.firstSeen'), value: fmt(g.first_seen) },
        { label: t('ops.errors.detail.lastSeen'), value: fmt(g.last_seen) },
        { label: t('ops.errors.detail.release'), value: g.release || '—' },
        {
            label: t('ops.errors.detail.request'),
            value: g.sample_request || '—',
            mono: true,
        },
    ];
    return (
        <AdminDetailPage
            back={back}
            icon={<Bug />}
            title={title}
            description={description}
            status={
                <ToneBadge level={g.status} data-testid="error-status">
                    {t(`ops.errors.status.${g.status}`)}
                </ToneBadge>
            }
            actions={
                <>
                    {g.status !== 'resolved' && (
                        <Button
                            disabled={pending}
                            onClick={() => set('resolved')}
                        >
                            {t('ops.errors.detail.resolve')}
                        </Button>
                    )}
                    {g.status !== 'ignored' && (
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => set('ignored')}
                        >
                            {t('ops.errors.detail.ignore')}
                        </Button>
                    )}
                    {g.status !== 'open' && (
                        <Button
                            variant="outline"
                            disabled={pending}
                            onClick={() => set('open')}
                        >
                            {t('ops.errors.detail.reopen')}
                        </Button>
                    )}
                </>
            }
            facts={
                <FactsCard>
                    <Facts items={facts} />
                </FactsCard>
            }
        >
            <div className="grid gap-6" data-testid="error-detail">
                <Card>
                    <CardHeader>
                        <CardTitle className="font-mono text-sm break-all">
                            {g.message}
                        </CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('ops.errors.detail.stack')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {g.sample_stack ? (
                            <pre className="max-h-[60vh] overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre">
                                {g.sample_stack}
                            </pre>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                {t('ops.errors.detail.noStack')}
                            </p>
                        )}
                    </CardContent>
                </Card>
            </div>
        </AdminDetailPage>
    );
}
