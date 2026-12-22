'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Eye, MessageSquareHeart, Tag, TicketPlus } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { AttachmentChip } from '@/components/support/attachments';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { RATING_EMOJI } from '@/lib/support';
import type { Schemas } from '@/lib/types';
import {
    convertFeedbackAction,
    updateFeedbackAction,
} from '../../support-actions';
import { DetailSheet, EmptyState, Facts } from '../admin-table';
import { categoryLabelOf } from '../tickets/inbox-client';

type Item = Schemas['PlatformFeedbackItem'];

export function FeedbackBoard({
    items,
    categories,
}: {
    items: Item[];
    categories: Schemas['SupportCategory'][];
}) {
    const t = useT();
    const { number } = useNumbers();
    const router = useRouter();
    const fmt = useFormatDateTime();
    const [editing, setEditing] = useState<Item | null>(null);
    const [open, setOpen] = useState<Item | null>(null);
    const [pending, start] = useTransition();
    const avg = items.length
        ? items.reduce((s, i) => s + i.rating, 0) / items.length
        : 0;
    const review = (i: Item) =>
        start(async () => {
            if (
                notify(await updateFeedbackAction(i.id, { status: 'reviewed' }))
            ) {
                setOpen(null);
                router.refresh();
            }
        });
    return (
        <>
            <ClientDataTable
                rows={items}
                rowId={(x) => x.id}
                storageKey="platform-feedback"
                initialSort="-created"
                rowTestId="feedback-row"
                searchText={(x) =>
                    `${x.message} ${x.tenant.name} ${x.tags.join(' ')}`
                }
                searchPlaceholder={t('table.search')}
                onRowClick={setOpen}
                toolbar={
                    items.length > 0 && (
                        <span
                            className="text-sm text-muted-foreground"
                            data-testid="feedback-average"
                        >
                            {RATING_EMOJI[Math.max(0, Math.round(avg) - 1)]}{' '}
                            {number(avg, 1)} / 5 · {items.length}
                        </span>
                    )
                }
                empty={
                    <EmptyState
                        icon={<MessageSquareHeart />}
                        title={t('support.admin.feedback.empty')}
                    />
                }
                rowMenu={(x) => [
                    [
                        {
                            id: 'open',
                            label: t('admin.table.details'),
                            icon: Eye,
                            run: () => setOpen(x),
                        },
                    ],
                ]}
                rowActions={(x) => (
                    <div className="flex justify-end gap-1">
                        {x.status === 'new' && (
                            <Button
                                size="sm"
                                variant="ghost"
                                disabled={pending}
                                onClick={() => review(x)}
                                title={t('support.admin.feedback.markReviewed')}
                            >
                                <Check />
                            </Button>
                        )}
                        {x.ticket_id ? (
                            <Button size="sm" variant="ghost" asChild>
                                <Link href={`/tickets/${x.ticket_id}`}>
                                    {t('support.admin.feedback.openTicket')}
                                </Link>
                            </Button>
                        ) : (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditing(x)}
                                data-testid="feedback-edit"
                            >
                                <Tag />
                                {t('support.admin.feedback.tags')}
                            </Button>
                        )}
                    </div>
                )}
                columns={[
                    {
                        id: 'rating',
                        header: t('support.admin.feedback.columns.rating'),
                        sortValue: (x) => x.rating,
                        cell: (x) => (
                            <span className="text-xl" title={`${x.rating}/5`}>
                                {RATING_EMOJI[x.rating - 1]}
                            </span>
                        ),
                    },
                    {
                        id: 'message',
                        header: t('support.admin.feedback.columns.message'),
                        hideable: false,
                        cell: (x) => (
                            <div className="grid max-w-md gap-1">
                                <p className="line-clamp-3 text-sm whitespace-pre-line">
                                    {x.message || '—'}
                                </p>
                                {x.attachments.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                        {x.attachments.map((a) => (
                                            <AttachmentChip
                                                key={a.id}
                                                a={a}
                                                href={`/bff/support/attachments/${a.id}`}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'company',
                        header: t('support.admin.feedback.columns.company'),
                        sortValue: (x) => x.tenant.name,
                        cell: (x) => (
                            <div>
                                <Link
                                    href={`/tenants/${x.tenant.id}`}
                                    className="hover:underline"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    {x.tenant.name}
                                </Link>
                                <div className="text-xs text-muted-foreground">
                                    {x.created_by?.name}
                                </div>
                            </div>
                        ),
                    },
                    {
                        id: 'page',
                        header: t('support.admin.feedback.columns.page'),
                        defaultHidden: true,
                        cell: (x) => (
                            <span className="font-mono text-xs break-all">
                                {x.page_url
                                    ? new URL(x.page_url, 'https://x').pathname
                                    : '—'}
                            </span>
                        ),
                    },
                    {
                        id: 'tags',
                        header: t('support.admin.feedback.columns.tags'),
                        cell: (x) => (
                            <div className="flex flex-wrap gap-1">
                                {x.tags.map((tag) => (
                                    <Badge key={tag} variant="secondary">
                                        {tag}
                                    </Badge>
                                ))}
                            </div>
                        ),
                    },
                    {
                        id: 'status',
                        header: t('support.admin.feedback.columns.status'),
                        sortValue: (x) => x.status,
                        cell: (x) => (
                            <Badge variant="outline">
                                {t(`support.admin.feedback.status.${x.status}`)}
                            </Badge>
                        ),
                    },
                    {
                        id: 'created',
                        header: t('support.admin.feedback.columns.created'),
                        sortValue: (x) => new Date(x.created_at),
                        cell: (x) => (
                            <span className="text-sm whitespace-nowrap text-muted-foreground">
                                {fmt(x.created_at)}
                            </span>
                        ),
                    },
                ]}
            />
            <DetailSheet
                open={open !== null}
                onOpenChange={(o) => !o && setOpen(null)}
                title={
                    open && (
                        <>
                            {RATING_EMOJI[open.rating - 1]} {open.tenant.name}
                        </>
                    )
                }
                description={open ? fmt(open.created_at) : undefined}
                footer={
                    open && (
                        <>
                            {open.status === 'new' && (
                                <Button
                                    variant="outline"
                                    disabled={pending}
                                    onClick={() => review(open)}
                                >
                                    <Check />
                                    {t('support.admin.feedback.markReviewed')}
                                </Button>
                            )}
                            {open.ticket_id ? (
                                <Button asChild>
                                    <Link href={`/tickets/${open.ticket_id}`}>
                                        {t('support.admin.feedback.openTicket')}
                                    </Link>
                                </Button>
                            ) : (
                                <Button
                                    onClick={() => {
                                        setEditing(open);
                                        setOpen(null);
                                    }}
                                >
                                    <Tag />
                                    {t('support.admin.feedback.tags')}
                                </Button>
                            )}
                        </>
                    )
                }
            >
                {open && (
                    <>
                        <p className="text-sm whitespace-pre-line">
                            {open.message || '—'}
                        </p>
                        {open.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                                {open.attachments.map((a) => (
                                    <AttachmentChip
                                        key={a.id}
                                        a={a}
                                        href={`/bff/support/attachments/${a.id}`}
                                    />
                                ))}
                            </div>
                        )}
                        <Facts
                            items={[
                                {
                                    label: t(
                                        'support.admin.feedback.columns.status',
                                    ),
                                    value: t(
                                        `support.admin.feedback.status.${open.status}`,
                                    ),
                                },
                                {
                                    label: t(
                                        'support.admin.feedback.columns.company',
                                    ),
                                    value: (
                                        <Link
                                            href={`/tenants/${open.tenant.id}`}
                                            className="hover:underline"
                                        >
                                            {open.tenant.name}
                                        </Link>
                                    ),
                                },
                                {
                                    label: t(
                                        'support.admin.feedback.columns.person',
                                    ),
                                    value: open.created_by
                                        ? open.created_by.name
                                        : null,
                                },
                                {
                                    label: t(
                                        'support.admin.feedback.columns.page',
                                    ),
                                    value: open.page_url || null,
                                    mono: true,
                                },
                                {
                                    label: t(
                                        'support.admin.feedback.columns.tags',
                                    ),
                                    value: open.tags.length
                                        ? open.tags.join(', ')
                                        : null,
                                },
                                ...Object.entries(open.context).map(
                                    ([k, v]) => ({
                                        label: k,
                                        value: v,
                                        mono: true,
                                    }),
                                ),
                            ]}
                        />
                    </>
                )}
            </DetailSheet>
            {editing && (
                <EditDialog
                    item={editing}
                    categories={categories}
                    onClose={() => setEditing(null)}
                />
            )}
        </>
    );
}

function EditDialog({
    item,
    categories,
    onClose,
}: {
    item: Item;
    categories: Schemas['SupportCategory'][];
    onClose: () => void;
}) {
    const t = useT();
    const locale = useLocale();
    const router = useRouter();
    const label = categoryLabelOf(categories, locale);
    const active = categories.filter((c) => c.active);
    const [tags, setTags] = useState(item.tags.join(', '));
    const [category, setCategory] = useState(active[0]?.key ?? '');
    const [pending, start] = useTransition();
    const saveTags = () =>
        start(async () => {
            const r = await updateFeedbackAction(item.id, {
                tags: tags
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean),
            });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    const convert = () =>
        start(async () => {
            const r = await convertFeedbackAction(item.id, { category });
            if (notify(r)) router.push(`/tickets/${r.data.id}`);
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {RATING_EMOJI[item.rating - 1]} {item.tenant.name}
                    </DialogTitle>
                </DialogHeader>
                <p className="text-sm whitespace-pre-line">
                    {item.message || '—'}
                </p>
                <div className="grid gap-2">
                    <Label htmlFor="feedback-tags">
                        {t('support.admin.feedback.tags')}
                    </Label>
                    <Input
                        id="feedback-tags"
                        value={tags}
                        onChange={(e) => setTags(e.target.value)}
                        placeholder={t('support.admin.feedback.tagsHint')}
                    />
                    <div>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={saveTags}
                            disabled={pending}
                        >
                            {pending && <Spinner />}
                            {t('support.admin.settings.canned.save')}
                        </Button>
                    </div>
                </div>
                <DialogFooter className="items-end gap-2 sm:justify-between">
                    <div className="grid gap-1">
                        <Label className="text-xs text-muted-foreground">
                            {t('support.admin.ticket.category')}
                        </Label>
                        <Select value={category} onValueChange={setCategory}>
                            <SelectTrigger size="sm" className="w-44">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {active.map((c) => (
                                    <SelectItem key={c.key} value={c.key}>
                                        {label(c.key)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button
                        onClick={convert}
                        disabled={pending || !category}
                        data-testid="feedback-convert"
                    >
                        <TicketPlus />
                        {t('support.admin.feedback.convert')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
