'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Eye, Plus, Search, Users } from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { TextField } from '@/components/forms';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useNumbers, useT } from '@/i18n/client';
import { balanceTone, customerBody, type FormError } from '@/lib/partner-panel';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { createCustomerAction, loadCustomersPage } from '../actions';
import { CustomerStatus, NAME_CELL } from '../partner-ui';

type Row = Schemas['PartnerUsageCustomer'];

/** The customer list: server-side search and status, cursor-paged. */
export function CustomersTable({
    query,
    initial,
    initialCursor,
    total,
    q,
    status,
    threshold,
}: {
    query: string;
    initial: Row[];
    initialCursor?: string;
    total: number;
    q: string;
    status: string;
    threshold: number | null;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const router = useRouter();
    const formatDateTime = useFormatDateTime();
    const formatDate = useFormatDate();
    const [text, setText] = useState(q);
    const [pending, startTransition] = useTransition();
    const { rows, paging } = useCursorRows({
        initial,
        initialCursor,
        rowId: (r) => r.customer.id,
        fetchPage: async (cursor) => {
            const r = await loadCustomersPage(query, cursor);
            return notify(r)
                ? { items: r.data.items, next: r.data.next }
                : null;
        },
    });
    const go = (next: { q?: string; status?: string }) => {
        const p = new URLSearchParams();
        const nq = next.q ?? q;
        const ns = next.status ?? status;
        if (nq.trim()) p.set('q', nq.trim());
        if (ns) p.set('status', ns);
        startTransition(() =>
            router.push(
                p.size ? `/partner/customers?${p}` : '/partner/customers',
            ),
        );
    };
    const open = (r: Row) => router.push(`/partner/customers/${r.customer.id}`);
    const filtered = Boolean(q || status);

    return (
        <ClientDataTable
            rows={rows}
            paging={paging}
            rowId={(r) => r.customer.id}
            storageKey="partner-customers"
            pageSize={50}
            rowTestId="partner-customer-row"
            onRowClick={open}
            toolbar={
                <div className="flex flex-wrap items-center gap-2">
                    <form
                        role="search"
                        className="relative"
                        onSubmit={(e) => {
                            e.preventDefault();
                            go({ q: text });
                        }}
                    >
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="search"
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            onBlur={() => text !== q && go({ q: text })}
                            placeholder={t('provider.customers.search')}
                            aria-label={t('provider.customers.search')}
                            className="w-72 max-w-full pl-8"
                            data-testid="partner-customer-search"
                        />
                    </form>
                    <Select
                        value={status || 'all'}
                        onValueChange={(v) =>
                            go({ status: v === 'all' ? '' : v })
                        }
                    >
                        <SelectTrigger
                            className="w-40"
                            aria-label={t('provider.customers.columns.status')}
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">
                                {t('provider.customers.allStatuses')}
                            </SelectItem>
                            <SelectItem value="active">
                                {t('provider.common.active')}
                            </SelectItem>
                            <SelectItem value="suspended">
                                {t('provider.common.suspended')}
                            </SelectItem>
                        </SelectContent>
                    </Select>
                    {pending && <Spinner className="text-muted-foreground" />}
                    <span className="text-sm text-muted-foreground tabular-nums">
                        {t('provider.customers.count', {
                            count: total,
                        })}
                    </span>
                </div>
            }
            empty={
                <Empty className="py-12">
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <Users />
                        </EmptyMedia>
                        <EmptyTitle>
                            {filtered
                                ? t('provider.customers.noMatch')
                                : t('provider.customers.empty')}
                        </EmptyTitle>
                        {!filtered && (
                            <EmptyDescription>
                                {t('provider.customers.emptyHint')}
                            </EmptyDescription>
                        )}
                    </EmptyHeader>
                </Empty>
            }
            columns={[
                {
                    id: 'customer',
                    header: t('provider.customers.columns.customer'),
                    hideable: false,
                    sortValue: (r) => r.customer.display_name,
                    cell: (r) => (
                        <div className={NAME_CELL}>
                            <Link
                                href={`/partner/customers/${r.customer.id}`}
                                title={r.customer.display_name}
                                className="block truncate font-medium hover:underline"
                            >
                                {r.customer.display_name}
                            </Link>
                            <div className="truncate font-mono text-xs text-muted-foreground">
                                {r.customer.external_id}
                                {r.name !== r.customer.display_name && (
                                    <span className="ml-2 font-sans">
                                        {r.name}
                                    </span>
                                )}
                            </div>
                        </div>
                    ),
                },
                {
                    id: 'status',
                    header: t('provider.customers.columns.status'),
                    sortValue: (r) => r.status,
                    cell: (r) => <CustomerStatus status={r.status} />,
                },
                {
                    id: 'balance',
                    header: t('provider.customers.columns.balance'),
                    sortValue: (r) =>
                        r.unlimited_credits
                            ? Number.MAX_SAFE_INTEGER
                            : r.balance.available,
                    cell: (r) => {
                        if (r.unlimited_credits)
                            return (
                                <span className="text-sm font-medium">
                                    {t('provider.common.unlimited')}
                                </span>
                            );
                        const tone = balanceTone(
                            r.balance,
                            r.credit_low_threshold ?? threshold,
                        );
                        return (
                            <div className="text-sm">
                                <span
                                    className={cn(
                                        'font-medium tabular-nums',
                                        tone === 'empty' && 'text-destructive',
                                        tone === 'low' &&
                                            'text-amber-600 dark:text-amber-400',
                                    )}
                                >
                                    {fmtNumber(r.balance.available)}
                                </span>
                                {tone !== 'ok' && (
                                    <span className="ml-1.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
                                        <AlertTriangle className="size-3" />
                                        {tone === 'empty'
                                            ? t(
                                                  'provider.customers.balanceEmpty',
                                              )
                                            : t(
                                                  'provider.customers.balanceLow',
                                              )}
                                    </span>
                                )}
                                {r.balance.expiring_soon > 0 && (
                                    <div className="text-xs text-muted-foreground">
                                        {t('provider.customers.expiringSoon', {
                                            count: fmtNumber(
                                                r.balance.expiring_soon,
                                            ),
                                        })}
                                        {r.balance.next_expiry &&
                                            ` · ${formatDate(r.balance.next_expiry)}`}
                                    </div>
                                )}
                            </div>
                        );
                    },
                },
                {
                    id: 'month',
                    header: t('provider.customers.columns.month'),
                    sortValue: (r) => r.messages.total,
                    cell: (r) => (
                        <div className="text-sm">
                            <span className="font-medium tabular-nums">
                                {fmtNumber(r.messages.total)}
                            </span>
                            {r.messages.total > 0 && (
                                <div className="text-xs text-muted-foreground">
                                    {t('provider.customers.monthHint', {
                                        delivered: fmtNumber(
                                            r.messages.delivered +
                                                r.messages.read,
                                        ),
                                        failed: fmtNumber(r.messages.failed),
                                    })}
                                </div>
                            )}
                        </div>
                    ),
                },
                {
                    id: 'last',
                    header: t('provider.customers.columns.lastSent'),
                    sortValue: (r) => r.last_sent_at ?? '',
                    cell: (r) => (
                        <span className="text-sm whitespace-nowrap text-muted-foreground">
                            {r.last_sent_at
                                ? formatDateTime(r.last_sent_at)
                                : t('provider.common.never')}
                        </span>
                    ),
                },
            ]}
            rowMenu={(r) => [
                [
                    {
                        id: 'open',
                        label: t('provider.customers.open'),
                        icon: Eye,
                        run: () => open(r),
                    },
                ],
            ]}
        />
    );
}

/** A new customer (external id, name, display name). */
export function CreateCustomerDialog() {
    const t = useT();
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState<FormError | null>(null);
    const [apiErrors, setApiErrors] = useState<Record<string, string>>({});

    const submit = (form: FormData) => {
        setApiErrors({});
        const r = customerBody({
            externalId: String(form.get('external_id') ?? ''),
            name: String(form.get('name') ?? ''),
            displayName: String(form.get('display_name') ?? ''),
        });
        if ('error' in r) {
            setError(r.error);
            return;
        }
        setError(null);
        startTransition(async () => {
            const res = await createCustomerAction(r.body);
            if (!res.ok) setApiErrors(res.fieldErrors ?? {});
            if (notify(res)) {
                setOpen(false);
                router.push(`/partner/customers/${res.data.id}`);
            }
        });
    };
    const msg = (e: FormError | null) =>
        e ? t(`provider.detail.errors.${e}`) : undefined;

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                setError(null);
                setApiErrors({});
            }}
        >
            <DialogTrigger asChild>
                <Button data-testid="partner-customer-new">
                    <Plus />
                    {t('provider.customers.create.button')}
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {t('provider.customers.create.title')}
                    </DialogTitle>
                    <DialogDescription>
                        {t('provider.customers.create.description')}
                    </DialogDescription>
                </DialogHeader>
                {/* onSubmit, not action: an action empties the fields after it
                    ran, also when it was refused. */}
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit(new FormData(e.currentTarget));
                    }}
                    noValidate
                    className="grid gap-4"
                >
                    <FieldGroup>
                        <TextField
                            name="external_id"
                            label={t('provider.customers.create.externalId')}
                            maxLength={128}
                            required
                            autoComplete="off"
                            className="font-mono"
                            error={
                                error === 'externalId'
                                    ? msg(error)
                                    : apiErrors.external_id
                            }
                        />
                        <TextField
                            name="name"
                            label={t('provider.customers.create.name')}
                            maxLength={200}
                            required
                            error={
                                error === 'name' ? msg(error) : apiErrors.name
                            }
                        />
                        <TextField
                            name="display_name"
                            label={t('provider.customers.create.displayName')}
                            hint={t(
                                'provider.customers.create.displayNameHint',
                            )}
                            maxLength={100}
                            error={apiErrors.display_name}
                        />
                    </FieldGroup>
                    <DialogFooter>
                        <Button type="submit" disabled={pending}>
                            {pending && <Spinner />}
                            {t('provider.customers.create.submit')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
