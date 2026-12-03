'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useT, useNumbers } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { updateErrorGroupAction } from '../../../ops-actions';
import { ToneBadge } from '../../ops-ui';

export function ErrorDetail({
    group: g,
}: {
    group: Schemas['ErrorGroupDetail'];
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
    const facts: [string, React.ReactNode][] = [
        [
            t('ops.errors.columns.status'),
            <ToneBadge key="s" level={g.status} data-testid="error-status">
                {t(`ops.errors.status.${g.status}`)}
            </ToneBadge>,
        ],
        [t('ops.errors.detail.kind'), t(`ops.errors.kinds.${g.kind}`)],
        [t('ops.errors.detail.count'), number(g.count)],
        [t('ops.errors.detail.firstSeen'), fmt(g.first_seen)],
        [t('ops.errors.detail.lastSeen'), fmt(g.last_seen)],
        [t('ops.errors.detail.release'), g.release || '—'],
        [
            t('ops.errors.detail.request'),
            <span key="r" className="font-mono">
                {g.sample_request || '—'}
            </span>,
        ],
    ];
    return (
        <div className="grid gap-6" data-testid="error-detail">
            <Card>
                <CardHeader>
                    <CardTitle className="font-mono text-sm break-all">
                        {g.message}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                        {facts.map(([k, v]) => (
                            <div key={k} className="contents">
                                <dt className="text-muted-foreground">{k}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="flex flex-wrap gap-2">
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
                    </div>
                </CardContent>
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
    );
}
