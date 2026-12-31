'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Copy, Quote, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { markPublicationAction } from '../../../support-actions';
import { EmptyState } from '../../admin-table';
import { moduleName } from '@/lib/feedback-modules';

type Item = Schemas['PlatformFeedbackPublication'];

const TONE: Record<Item['state'], string> = {
    ready: 'border-primary/40 bg-primary/10',
    published: 'border-success/40 bg-success/10 text-success',
    to_remove: 'border-destructive/40 bg-destructive/10 text-destructive',
    removed: '',
    withdrawn: '',
};

/** The texts with copy and the marks "published" and "removed". */
export function PublicationsTable({ items }: { items: Item[] }) {
    const t = useT();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [pending, start] = useTransition();
    const mark = (id: string, state: 'published' | 'removed') =>
        start(async () => {
            if (notify(await markPublicationAction(id, state)))
                router.refresh();
        });
    const copy = (text: string) =>
        navigator.clipboard
            .writeText(text)
            .then(() => toast.success(t('feedback.admin.publications.copied')))
            .catch(() => undefined);
    return (
        <ClientDataTable
            rows={items}
            rowId={(x) => x.id}
            storageKey="platform-feedback-publications"
            initialSort="-when"
            rowTestId="feedback-publication-row"
            searchText={(x) =>
                `${x.text} ${x.shown_as} ${x.tenant?.name ?? ''}`
            }
            searchPlaceholder={t('table.search')}
            empty={
                <EmptyState
                    icon={<Quote />}
                    title={t('feedback.admin.publications.empty')}
                />
            }
            rowActions={(x) => (
                <div className="flex justify-end gap-1">
                    {x.text && (
                        <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={t('feedback.admin.publications.copy')}
                            title={t('feedback.admin.publications.copy')}
                            onClick={() => void copy(x.text)}
                        >
                            <Copy />
                        </Button>
                    )}
                    {x.state === 'ready' && (
                        <Button
                            size="sm"
                            disabled={pending}
                            onClick={() => mark(x.id, 'published')}
                        >
                            <Check />
                            {t('feedback.admin.publications.markPublished')}
                        </Button>
                    )}
                    {(x.state === 'published' || x.state === 'to_remove') && (
                        <Button
                            size="sm"
                            variant={
                                x.state === 'to_remove'
                                    ? 'destructive'
                                    : 'outline'
                            }
                            disabled={pending}
                            onClick={() => mark(x.id, 'removed')}
                        >
                            <Trash2 />
                            {t('feedback.admin.publications.markRemoved')}
                        </Button>
                    )}
                </div>
            )}
            columns={[
                {
                    id: 'text',
                    header: t('feedback.admin.publications.text'),
                    hideable: false,
                    cell: (x) => (
                        <div className="grid max-w-lg gap-1">
                            <p className="text-sm break-words whitespace-pre-line">
                                {x.text || '—'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {x.kind === 'listing'
                                    ? t('feedback.admin.publications.listing')
                                    : moduleName(t, x.module)}
                            </p>
                        </div>
                    ),
                },
                {
                    id: 'signed',
                    header: t('feedback.admin.publications.signed'),
                    sortValue: (x) => x.shown_as,
                    cell: (x) => (
                        <div className="text-sm">
                            {x.shown_as ||
                                t('feedback.admin.publications.anonymous')}
                            {x.logo && (
                                <div className="text-xs text-muted-foreground">
                                    {t('feedback.admin.publications.withLogo')}
                                </div>
                            )}
                        </div>
                    ),
                },
                {
                    id: 'state',
                    header: t('support.admin.feedback.columns.status'),
                    sortValue: (x) => x.state,
                    cell: (x) => (
                        <Badge
                            variant="outline"
                            className={TONE[x.state]}
                            data-state={x.state}
                        >
                            {t(`feedback.admin.publications.state.${x.state}`)}
                        </Badge>
                    ),
                },
                {
                    id: 'company',
                    header: t('support.admin.feedback.columns.company'),
                    sortValue: (x) => x.tenant?.name,
                    cell: (x) =>
                        x.tenant ? (
                            <Link
                                href={`/tenants/${x.tenant.id}`}
                                className="hover:underline"
                            >
                                {x.tenant.name}
                            </Link>
                        ) : (
                            <span className="text-muted-foreground">
                                {t('feedback.admin.publications.deleted')}
                            </span>
                        ),
                },
                {
                    id: 'consent',
                    header: t('feedback.admin.publications.consent'),
                    defaultHidden: true,
                    cell: (x) => (
                        <span className="block max-w-xs text-xs text-muted-foreground">
                            {x.consent_text || '—'}
                            {x.consent_version !== null &&
                                ` (${t('feedback.admin.settings.version', { version: x.consent_version })}, ${x.locale})`}
                        </span>
                    ),
                },
                {
                    id: 'when',
                    header: t('feedback.admin.publications.when'),
                    sortValue: (x) =>
                        new Date(x.consented_at ?? x.published_at ?? 0),
                    cell: (x) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {x.consented_at ? fmt(x.consented_at) : '—'}
                        </span>
                    ),
                },
            ]}
        />
    );
}
