'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Eye, Inbox } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { usePlanName } from '@/components/plan-usage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { resolvePlanRequestAction } from '../../plan-actions';
import {
    ClearFilters,
    CsvButton,
    DateRange,
    EmptyState,
    SearchBox,
    StatusChips,
    type AdminClientColumn,
} from '../admin-table';

type Req = Schemas['PlatformPlanRequest'];

export function RequestsClient({
    requests,
    plans,
}: {
    requests: Req[];
    plans: Schemas['PlatformPlan'][];
}) {
    const t = useT();
    const fmt = useFormatDateTime();
    const router = useRouter();
    const planName = usePlanName();
    const [resolving, setResolving] = useState<Req | null>(null);
    const nameOf = (key: string | null) => {
        if (!key) return '—';
        const p = plans.find((x) => x.key === key);
        return p ? planName(p) : key;
    };
    const columns: AdminClientColumn<Req>[] = [
        {
            id: 'company',
            header: t('plans.admin.requests.company'),
            hideable: false,
            sortValue: (r) => r.tenant.name,
            csv: (r) => r.tenant.name,
            cell: (r) => (
                <div>
                    <Link
                        href={`/tenants/${r.tenant.id}`}
                        className="font-medium hover:underline"
                    >
                        {r.tenant.name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                        {r.tenant.slug}
                    </div>
                </div>
            ),
        },
        {
            id: 'from',
            header: t('plans.admin.requests.from'),
            csv: (r) => r.current_plan,
            cell: (r) => nameOf(r.current_plan),
        },
        {
            id: 'to',
            header: t('plans.admin.requests.to'),
            sortValue: (r) => r.requested_plan,
            csv: (r) => r.requested_plan,
            cell: (r) => (
                <span className="font-medium">{nameOf(r.requested_plan)}</span>
            ),
        },
        {
            id: 'cycle',
            header: t('plans.admin.requests.cycle'),
            csv: (r) => r.billing_cycle,
            cell: (r) =>
                r.billing_cycle === 'yearly'
                    ? t('plans.yearly')
                    : t('plans.monthly'),
        },
        {
            id: 'message',
            header: t('plans.admin.requests.message'),
            csv: (r) => r.message,
            cell: (r) => (
                <div className="max-w-64 text-sm">
                    <p className="line-clamp-2">{r.message || '—'}</p>
                    {r.resolution_note && (
                        <p className="mt-1 text-xs text-muted-foreground">
                            {r.resolution_note}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'requestedBy',
            header: t('plans.admin.requests.requestedBy'),
            csv: (r) => r.requested_by?.email,
            cell: (r) =>
                r.requested_by ? (
                    <div className="text-sm">
                        {r.requested_by.name}
                        <div className="text-xs text-muted-foreground">
                            {r.requested_by.email}
                        </div>
                    </div>
                ) : (
                    '—'
                ),
        },
        {
            id: 'created',
            header: t('plans.admin.requests.created'),
            sortValue: (r) => r.created_at,
            csv: (r) => r.created_at,
            cell: (r) => (
                <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {fmt(r.created_at)}
                </span>
            ),
        },
        {
            id: 'status',
            header: t('admin.table.status'),
            csv: (r) => r.status,
            cell: (r) =>
                r.status === 'open' ? (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setResolving(r)}
                    >
                        {t('plans.admin.requests.resolve')}
                    </Button>
                ) : (
                    <Badge variant="outline">
                        {t(`plans.admin.requests.status.${r.status}`)}
                    </Badge>
                ),
        },
    ];
    return (
        <div className="grid gap-4" data-testid="plan-requests">
            <ClientDataTable
                rows={requests}
                columns={columns}
                rowId={(r) => r.id}
                storageKey="admin:plan-requests"
                initialSort="-created"
                rowTestId="plan-request-row"
                rowMenu={(r) => [
                    [
                        {
                            id: 'tenant',
                            label: t('admin.onboardings.openCompany'),
                            icon: Eye,
                            run: () => router.push(`/tenants/${r.tenant.id}`),
                        },
                        ...(r.status === 'open'
                            ? [
                                  {
                                      id: 'resolve',
                                      label: t('plans.admin.requests.resolve'),
                                      icon: CheckCircle2,
                                      run: () => setResolving(r),
                                  },
                              ]
                            : []),
                    ],
                ]}
                toolbar={
                    <>
                        <SearchBox placeholder={t('admin.requests.search')} />
                        <StatusChips
                            allLabel={t('plans.admin.requests.all')}
                            allValue="all"
                            fallback="open"
                            chips={[
                                {
                                    value: 'open',
                                    label: t(
                                        'plans.admin.requests.status.open',
                                    ),
                                    tone: 'warn',
                                },
                                {
                                    value: 'done',
                                    label: t(
                                        'plans.admin.requests.status.done',
                                    ),
                                    tone: 'good',
                                },
                                {
                                    value: 'declined',
                                    label: t(
                                        'plans.admin.requests.status.declined',
                                    ),
                                    tone: 'muted',
                                },
                            ]}
                        />
                        <DateRange />
                        <ClearFilters keys={['q', 'from', 'to']} />
                        <CsvButton
                            rows={requests}
                            columns={columns}
                            name="plan-requests"
                        />
                    </>
                }
                empty={
                    <EmptyState
                        icon={<Inbox />}
                        title={t('plans.admin.requests.empty')}
                    />
                }
                noMatch={<EmptyState title={t('table.noMatch')} />}
            />
            {resolving && (
                <ResolveDialog
                    request={resolving}
                    onClose={() => setResolving(null)}
                />
            )}
        </div>
    );
}

function ResolveDialog({
    request,
    onClose,
}: {
    request: Req;
    onClose: () => void;
}) {
    const t = useT();
    const router = useRouter();
    const [status, setStatus] = useState<'done' | 'declined'>('done');
    const [note, setNote] = useState('');
    const [apply, setApply] = useState(true);
    const [pending, start] = useTransition();
    const submit = () =>
        start(async () => {
            const r = await resolvePlanRequestAction(request.id, {
                status,
                note: note.trim(),
                apply: status === 'done' && apply,
            });
            if (notify(r)) {
                onClose();
                router.refresh();
            }
        });
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('plans.admin.requests.resolveTitle')}
                    </DialogTitle>
                </DialogHeader>
                <div className="grid gap-4">
                    <div className="grid gap-2">
                        <Label>{t('plans.admin.requests.outcome')}</Label>
                        <Segmented
                            value={status}
                            onValueChange={setStatus}
                            options={(['done', 'declined'] as const).map(
                                (k) => ({
                                    value: k,
                                    label: t(
                                        `plans.admin.requests.status.${k}`,
                                    ),
                                }),
                            )}
                        />
                    </div>
                    {status === 'done' && (
                        <Label className="flex items-center gap-2 font-normal">
                            <Checkbox
                                checked={apply}
                                onCheckedChange={(v) => setApply(v === true)}
                            />
                            {t('plans.admin.requests.apply')}
                        </Label>
                    )}
                    <div className="grid gap-2">
                        <Label htmlFor="resolve-note">
                            {t('plans.admin.requests.note')}
                        </Label>
                        <Textarea
                            id="resolve-note"
                            value={note}
                            maxLength={1000}
                            onChange={(e) => setNote(e.target.value)}
                        />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button onClick={submit} disabled={pending}>
                        {t('plans.admin.requests.resolve')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
