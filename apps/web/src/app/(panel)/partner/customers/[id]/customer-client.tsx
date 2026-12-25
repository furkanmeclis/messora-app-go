'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    ArrowLeft,
    CalendarClock,
    Hourglass,
    Lock,
    PauseCircle,
    PlayCircle,
    Plus,
    Send,
    SlidersHorizontal,
    Trash2,
    Wallet,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import { useConfirm } from '@/components/confirm';
import {
    useFormatDate,
    useFormatDateTime,
} from '@/components/display-preferences';
import { newIdempotencyKey, notify } from '@/components/notify';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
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
    Field,
    FieldContent,
    FieldDescription,
    FieldGroup,
    FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NumberField } from '@/components/ui/number-field';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useNumbers, useT } from '@/i18n/client';
import {
    addDays,
    adjustBody,
    creditStateKey,
    grantBody,
    profilePatch,
    type FormError,
} from '@/lib/partner-panel';
import type { ActionResult, Schemas } from '@/lib/types';
import { contactAddress } from '@/lib/contact-label';
import { cn } from '@/lib/utils';
import {
    adjustCreditsAction,
    grantCreditsAction,
    loadEntriesPage,
    loadSendsPage,
    removeOptOutAction,
    updateCustomerAction,
} from '../../actions';
import { CustomerStatus, Kpi, SendStatus } from '../../partner-ui';

type Customer = Schemas['PartnerCustomer'];
type Statement = Schemas['PartnerCreditStatement'];

export function CustomerDetail({
    customer,
    statement,
    entriesCursor,
    month,
    sends,
    sendsCursor,
    optOuts,
    defaultThreshold,
    today,
    manage,
}: {
    customer: Customer;
    statement: Statement;
    entriesCursor?: string;
    month: Schemas['PartnerUsageCustomer'] | null;
    sends: Schemas['PartnerMessage'][];
    sendsCursor?: string;
    optOuts: Schemas['PartnerOptOut'][];
    defaultThreshold: number | null;
    today: string;
    manage: boolean;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const formatDate = useFormatDate();
    const b = statement.balance;
    const suspended = customer.status === 'suspended';
    const threshold = customer.credit_low_threshold ?? defaultThreshold;
    const unlimited = customer.unlimited_credits;
    const low = threshold != null && b.available < threshold;

    return (
        <div className="space-y-6" data-testid="partner-customer">
            <div className="space-y-3">
                <Link
                    href="/partner/customers"
                    className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft className="size-4" />
                    {t('provider.detail.back')}
                </Link>
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight break-words">
                            {customer.display_name}
                            <CustomerStatus status={customer.status} />
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            <span className="font-mono">
                                {customer.external_id}
                            </span>
                            {customer.name !== customer.display_name &&
                                ` · ${customer.name}`}
                            {' · '}
                            {t('provider.detail.created', {
                                date: formatDate(customer.created_at),
                            })}
                        </p>
                    </div>
                    {manage && (
                        <div className="flex flex-wrap items-center gap-2">
                            <GrantDialog customer={customer} today={today} />
                            <AdjustDialog customer={customer} today={today} />
                            <StatusButton customer={customer} />
                        </div>
                    )}
                </div>
            </div>

            {suspended && (
                <Alert>
                    <Lock />
                    <AlertDescription>
                        {t('provider.detail.status.banner')}
                    </AlertDescription>
                </Alert>
            )}

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Kpi
                    icon={Wallet}
                    label={t('provider.detail.stats.available')}
                    value={
                        unlimited
                            ? t('provider.common.unlimited')
                            : fmtNumber(b.available)
                    }
                    hint={
                        unlimited && b.available > 0
                            ? t('provider.detail.stats.unlimitedHint', {
                                  count: fmtNumber(b.available),
                              })
                            : undefined
                    }
                    tone={
                        unlimited
                            ? undefined
                            : b.available <= 0
                              ? 'bad'
                              : low
                                ? 'warn'
                                : undefined
                    }
                    testId="partner-balance-available"
                />
                <Kpi
                    icon={Hourglass}
                    label={t('provider.detail.stats.reserved')}
                    value={fmtNumber(b.reserved)}
                />
                <Kpi
                    icon={CalendarClock}
                    label={t('provider.detail.stats.nextExpiry')}
                    value={
                        b.next_expiry
                            ? formatDate(b.next_expiry)
                            : t('provider.common.none')
                    }
                    hint={
                        b.next_expiry
                            ? t('provider.common.credits', {
                                  count: b.next_expiry_amount,
                              })
                            : month && month.balance.expiring_soon > 0
                              ? `${t('provider.detail.stats.expiringSoon')}: ${fmtNumber(month.balance.expiring_soon)}`
                              : undefined
                    }
                />
                <Kpi
                    icon={Send}
                    label={t('provider.detail.stats.month')}
                    value={fmtNumber(month?.messages.total ?? 0)}
                    hint={
                        month && month.messages.total > 0
                            ? t('provider.customers.monthHint', {
                                  delivered: fmtNumber(
                                      month.messages.delivered +
                                          month.messages.read,
                                  ),
                                  failed: fmtNumber(month.messages.failed),
                              })
                            : undefined
                    }
                />
            </div>

            <Tabs defaultValue="overview" className="gap-4">
                <TabsList className="max-w-full overflow-x-auto">
                    <TabsTrigger value="overview">
                        {t('provider.detail.tabs.overview')}
                    </TabsTrigger>
                    <TabsTrigger
                        value="credits"
                        data-testid="partner-tab-credits"
                    >
                        {t('provider.detail.tabs.credits')}
                    </TabsTrigger>
                    <TabsTrigger value="sends">
                        {t('provider.detail.tabs.sends')}
                    </TabsTrigger>
                    <TabsTrigger value="opt-outs">
                        {t('provider.detail.tabs.optOuts')}
                        {optOuts.length > 0 && (
                            <span className="ml-1 rounded-full bg-muted px-1.5 text-[11px] tabular-nums">
                                {optOuts.length}
                            </span>
                        )}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="overview">
                    {/* A saved change resets the form to it, and only the
                        form: the open tab stays. */}
                    <ProfileCard
                        key={customer.updated_at}
                        customer={customer}
                        defaultThreshold={defaultThreshold}
                        manage={manage}
                    />
                </TabsContent>
                <TabsContent value="credits" className="space-y-6">
                    <LotsCard lots={statement.lots} />
                    <EntriesCard
                        customerId={customer.id}
                        initial={statement.entries}
                        cursor={entriesCursor}
                    />
                </TabsContent>
                <TabsContent value="sends">
                    <SendsCard
                        customerId={customer.id}
                        initial={sends}
                        cursor={sendsCursor}
                    />
                </TabsContent>
                <TabsContent value="opt-outs">
                    <OptOutsCard
                        customerId={customer.id}
                        optOuts={optOuts}
                        manage={manage}
                    />
                </TabsContent>
            </Tabs>
        </div>
    );
}

// ── Profile ─────────────────────────────────────────────────────────────

function ProfileCard({
    customer,
    defaultThreshold,
    manage,
}: {
    customer: Customer;
    defaultThreshold: number | null;
    manage: boolean;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const [display, setDisplay] = useState(customer.display_name);
    const [limit, setLimit] = useState<number | null>(
        customer.daily_limit ?? null,
    );
    const [threshold, setThreshold] = useState<number | null>(
        customer.credit_low_threshold ?? null,
    );
    const [unlimited, setUnlimited] = useState(customer.unlimited_credits);
    const [error, setError] = useState<FormError | null>(null);
    const [pending, startTransition] = useTransition();

    const save = () => {
        const patch = profilePatch(customer, {
            displayName: display,
            dailyLimit: limit,
            threshold,
            unlimited,
        });
        if ('error' in patch) {
            setError(patch.error as FormError);
            return;
        }
        setError(null);
        if (Object.keys(patch).length === 0) {
            notify({
                ok: true,
                data: undefined,
                message: t('provider.detail.profile.unchanged'),
            });
            return;
        }
        startTransition(async () => {
            notify(await updateCustomerAction(customer.id, patch));
        });
    };
    const err = (e: FormError) =>
        error === e ? t(`provider.detail.errors.${e}`) : undefined;

    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.detail.profile.title')}</CardTitle>
                <CardDescription>
                    {t('provider.detail.profile.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form
                    className="grid max-w-2xl gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        save();
                    }}
                >
                    <FieldGroup>
                        <Field data-invalid={err('name') ? true : undefined}>
                            <FieldLabel htmlFor="partner-display-name">
                                {t('provider.detail.profile.displayName')}
                            </FieldLabel>
                            <Input
                                id="partner-display-name"
                                value={display}
                                maxLength={100}
                                disabled={!manage}
                                onChange={(e) => setDisplay(e.target.value)}
                                aria-invalid={err('name') ? true : undefined}
                            />
                            {err('name') && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {err('name')}
                                </p>
                            )}
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field
                                data-invalid={err('limit') ? true : undefined}
                            >
                                <FieldLabel htmlFor="partner-daily-limit">
                                    {t('provider.detail.profile.dailyLimit')}
                                </FieldLabel>
                                <NumberField
                                    id="partner-daily-limit"
                                    value={limit}
                                    onValueChange={setLimit}
                                    min={1}
                                    max={10_000_000}
                                    allowEmpty
                                    disabled={!manage}
                                />
                                <FieldDescription>
                                    {t(
                                        'provider.detail.profile.dailyLimitHint',
                                    )}
                                </FieldDescription>
                            </Field>
                            <Field
                                data-invalid={err('limit') ? true : undefined}
                            >
                                <FieldLabel htmlFor="partner-threshold">
                                    {t('provider.detail.profile.threshold')}
                                </FieldLabel>
                                <NumberField
                                    id="partner-threshold"
                                    value={threshold}
                                    onValueChange={setThreshold}
                                    min={1}
                                    max={1_000_000_000}
                                    allowEmpty
                                    disabled={!manage}
                                />
                                <FieldDescription>
                                    {t(
                                        'provider.detail.profile.thresholdHint',
                                        {
                                            value:
                                                defaultThreshold == null
                                                    ? t(
                                                          'provider.detail.profile.thresholdOff',
                                                      )
                                                    : fmtNumber(
                                                          defaultThreshold,
                                                      ),
                                        },
                                    )}
                                </FieldDescription>
                            </Field>
                        </div>
                        {err('limit') && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {err('limit')}
                            </p>
                        )}
                        <Field orientation="horizontal">
                            <FieldContent>
                                <FieldLabel htmlFor="partner-unlimited">
                                    {t('provider.detail.profile.unlimited')}
                                </FieldLabel>
                                <FieldDescription>
                                    {t('provider.detail.profile.unlimitedHint')}
                                </FieldDescription>
                            </FieldContent>
                            <Switch
                                id="partner-unlimited"
                                checked={unlimited}
                                onCheckedChange={setUnlimited}
                                disabled={!manage}
                                data-testid="partner-unlimited"
                            />
                        </Field>
                    </FieldGroup>
                    {manage && (
                        <div>
                            <Button
                                type="submit"
                                disabled={pending}
                                data-testid="partner-profile-save"
                            >
                                {pending && <Spinner />}
                                {t('provider.detail.profile.save')}
                            </Button>
                        </div>
                    )}
                </form>
            </CardContent>
        </Card>
    );
}

function StatusButton({ customer }: { customer: Customer }) {
    const t = useT();
    const ask = useConfirm();
    const [pending, startTransition] = useTransition();
    const suspend = customer.status === 'active';
    const run = async () => {
        const ok = await ask(
            suspend
                ? {
                      title: t('provider.detail.status.suspendTitle'),
                      description: t(
                          'provider.detail.status.suspendDescription',
                      ),
                      confirmLabel: t('provider.detail.status.suspend'),
                      destructive: true,
                  }
                : {
                      title: t('provider.detail.status.reactivateTitle'),
                      description: t(
                          'provider.detail.status.reactivateDescription',
                      ),
                      confirmLabel: t('provider.detail.status.reactivate'),
                  },
        );
        if (!ok) return;
        startTransition(async () => {
            notify(
                await updateCustomerAction(
                    customer.id,
                    { status: suspend ? 'suspended' : 'active' },
                    suspend ? 'suspended' : 'reactivated',
                ),
            );
        });
    };
    return (
        <Button
            variant="outline"
            onClick={run}
            disabled={pending}
            data-testid="partner-status-toggle"
        >
            {pending ? <Spinner /> : suspend ? <PauseCircle /> : <PlayCircle />}
            {suspend
                ? t('provider.detail.status.suspend')
                : t('provider.detail.status.reactivate')}
        </Button>
    );
}

// ── Credits ─────────────────────────────────────────────────────────────

/** The grant and the adjustment dialogs share their form. */
function CreditDialog({
    kind,
    customer,
    today,
}: {
    kind: 'grant' | 'adjust';
    customer: Customer;
    today: string;
}) {
    const t = useT();
    const [open, setOpen] = useState(false);
    const [amount, setAmount] = useState<number | null>(null);
    const [expires, setExpires] = useState(
        kind === 'grant' ? addDays(today, 365) : '',
    );
    const [reason, setReason] = useState('');
    const [error, setError] = useState<FormError | null>(null);
    const [key, setKey] = useState(newIdempotencyKey);
    const [pending, startTransition] = useTransition();
    const reset = () => {
        setAmount(null);
        setReason('');
        setError(null);
        setExpires(kind === 'grant' ? addDays(today, 365) : '');
        setKey(newIdempotencyKey());
    };
    const submit = () => {
        const draft = { amount, expires, reason };
        const r =
            kind === 'grant'
                ? grantBody(draft, today)
                : adjustBody(draft, today);
        if ('error' in r) {
            setError(r.error);
            return;
        }
        setError(null);
        startTransition(async () => {
            const res: ActionResult<unknown> =
                kind === 'grant'
                    ? await grantCreditsAction(
                          customer.id,
                          r.body as Schemas['PartnerCreditGrant'],
                          key,
                      )
                    : await adjustCreditsAction(customer.id, r.body, key);
            if (notify(res)) {
                setOpen(false);
                reset();
            }
        });
    };
    const field = (f: FormError[]) =>
        error && f.includes(error)
            ? t(`provider.detail.errors.${error}`)
            : undefined;
    const p = `provider.detail.${kind}` as const;
    const showExpiry = kind === 'grant' || (amount ?? 0) > 0;

    return (
        <Dialog
            open={open}
            onOpenChange={(o) => {
                setOpen(o);
                if (!o) reset();
            }}
        >
            <DialogTrigger asChild>
                {kind === 'grant' ? (
                    <Button data-testid="partner-grant-open">
                        <Plus />
                        {t('provider.detail.grant.button')}
                    </Button>
                ) : (
                    <Button variant="outline" data-testid="partner-adjust-open">
                        <SlidersHorizontal />
                        {t('provider.detail.adjust.button')}
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent
                onInteractOutside={(e) => {
                    // A click beside it must not lose what was typed.
                    if (amount !== null || reason) e.preventDefault();
                }}
            >
                <DialogHeader>
                    <DialogTitle>{t(`${p}.title`)}</DialogTitle>
                    <DialogDescription>
                        {t(`${p}.description`)}
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <FieldGroup>
                        <Field
                            data-invalid={
                                field(['amount', 'amountNonZero'])
                                    ? true
                                    : undefined
                            }
                        >
                            <FieldLabel htmlFor={`partner-${kind}-amount`}>
                                {t(`${p}.amount`)}
                            </FieldLabel>
                            <NumberField
                                id={`partner-${kind}-amount`}
                                value={amount}
                                onValueChange={setAmount}
                                min={kind === 'grant' ? 1 : -1_000_000_000}
                                max={1_000_000_000}
                                allowEmpty
                                aria-invalid={
                                    field(['amount', 'amountNonZero'])
                                        ? true
                                        : undefined
                                }
                            />
                            {field(['amount', 'amountNonZero']) && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {field(['amount', 'amountNonZero'])}
                                </p>
                            )}
                        </Field>
                        {showExpiry && (
                            <Field
                                data-invalid={
                                    field(['expiry', 'expiryPast'])
                                        ? true
                                        : undefined
                                }
                            >
                                <FieldLabel htmlFor={`partner-${kind}-expires`}>
                                    {t(`${p}.expires`)}
                                </FieldLabel>
                                <DatePicker
                                    id={`partner-${kind}-expires`}
                                    value={expires}
                                    onValueChange={setExpires}
                                    min={addDays(today, 1)}
                                />
                                <FieldDescription>
                                    {t(`${p}.expiresHint`)}
                                </FieldDescription>
                                {field(['expiry', 'expiryPast']) && (
                                    <p
                                        role="alert"
                                        className="text-sm text-destructive"
                                    >
                                        {field(['expiry', 'expiryPast'])}
                                    </p>
                                )}
                            </Field>
                        )}
                        <Field
                            data-invalid={field(['reason']) ? true : undefined}
                        >
                            <FieldLabel htmlFor={`partner-${kind}-reason`}>
                                {t(`${p}.reason`)}
                            </FieldLabel>
                            <Textarea
                                id={`partner-${kind}-reason`}
                                value={reason}
                                maxLength={500}
                                rows={2}
                                placeholder={
                                    kind === 'grant'
                                        ? t(
                                              'provider.detail.grant.reasonPlaceholder',
                                          )
                                        : undefined
                                }
                                onChange={(e) => setReason(e.target.value)}
                                aria-required
                                aria-invalid={
                                    field(['reason']) ? true : undefined
                                }
                            />
                            <FieldDescription>
                                {t('provider.detail.errors.reasonHint')}
                            </FieldDescription>
                            {field(['reason']) && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {field(['reason'])}
                                </p>
                            )}
                        </Field>
                    </FieldGroup>
                    <DialogFooter>
                        <Button
                            type="submit"
                            disabled={pending}
                            data-testid={`partner-${kind}-submit`}
                        >
                            {pending && <Spinner />}
                            {t(`${p}.submit`)}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function GrantDialog(props: { customer: Customer; today: string }) {
    return <CreditDialog kind="grant" {...props} />;
}

function AdjustDialog(props: { customer: Customer; today: string }) {
    return <CreditDialog kind="adjust" {...props} />;
}

function LotsCard({ lots }: { lots: Schemas['PartnerCreditLot'][] }) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const formatDate = useFormatDate();
    const formatDateTime = useFormatDateTime();
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.detail.lots.title')}</CardTitle>
                <CardDescription>
                    {t('provider.detail.lots.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ClientDataTable
                    rows={lots}
                    rowId={(l) => l.id}
                    storageKey="partner-lots"
                    pageSize={10}
                    rowTestId="partner-lot-row"
                    empty={
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {t('provider.detail.lots.empty')}
                        </p>
                    }
                    columns={[
                        {
                            id: 'expires',
                            header: t('provider.detail.lots.columns.expires'),
                            hideable: false,
                            sortValue: (l) => l.expires_at,
                            cell: (l) => (
                                <span className="text-sm whitespace-nowrap">
                                    {formatDate(l.expires_at)}
                                    {l.expired_at && (
                                        <Badge
                                            variant="outline"
                                            className="ml-2 text-muted-foreground"
                                        >
                                            {t('provider.detail.lots.expired')}
                                        </Badge>
                                    )}
                                </span>
                            ),
                        },
                        {
                            id: 'remaining',
                            header: t('provider.detail.lots.columns.remaining'),
                            sortValue: (l) => l.remaining,
                            cell: (l) => (
                                <span className="font-medium tabular-nums">
                                    {fmtNumber(l.remaining)}
                                </span>
                            ),
                        },
                        {
                            id: 'reserved',
                            header: t('provider.detail.lots.columns.reserved'),
                            sortValue: (l) => l.reserved,
                            cell: (l) => (
                                <span className="tabular-nums">
                                    {fmtNumber(l.reserved)}
                                </span>
                            ),
                        },
                        {
                            id: 'amount',
                            header: t('provider.detail.lots.columns.amount'),
                            sortValue: (l) => l.amount,
                            cell: (l) => (
                                <span className="text-muted-foreground tabular-nums">
                                    {fmtNumber(l.amount)}
                                </span>
                            ),
                        },
                        {
                            id: 'source',
                            header: t('provider.detail.lots.columns.source'),
                            cell: (l) =>
                                t(`provider.detail.lots.sources.${l.source}`),
                        },
                        {
                            id: 'reason',
                            header: t('provider.detail.lots.columns.reason'),
                            cell: (l) => (
                                <span
                                    className="line-clamp-2 max-w-xs text-sm text-muted-foreground"
                                    title={l.reason}
                                >
                                    {l.reason}
                                </span>
                            ),
                        },
                        {
                            id: 'created',
                            header: t('provider.detail.lots.columns.created'),
                            sortValue: (l) => l.created_at,
                            defaultHidden: true,
                            cell: (l) => (
                                <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    {formatDateTime(l.created_at)}
                                </span>
                            ),
                        },
                    ]}
                />
            </CardContent>
        </Card>
    );
}

const SIGNED = new Set(['grant', 'release', 'adjust']);

function EntriesCard({
    customerId,
    initial,
    cursor,
}: {
    customerId: string;
    initial: Schemas['PartnerCreditEntry'][];
    cursor?: string;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const { rows, paging } = useCursorRows({
        initial,
        initialCursor: cursor,
        rowId: (e) => e.id,
        fetchPage: async (c) => {
            const r = await loadEntriesPage(customerId, c);
            return notify(r)
                ? { items: r.data.items, next: r.data.next }
                : null;
        },
    });
    // The effect on the available credits: grants, releases and positive
    // adjustments add; reservations and expiries take away.
    const signed = (e: Schemas['PartnerCreditEntry']) =>
        e.kind === 'adjust'
            ? e.amount
            : SIGNED.has(e.kind)
              ? e.amount
              : e.kind === 'consume'
                ? 0
                : -e.amount;
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.detail.entries.title')}</CardTitle>
                <CardDescription>
                    {t('provider.detail.entries.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ClientDataTable
                    rows={rows}
                    paging={paging}
                    rowId={(e) => e.id}
                    storageKey="partner-entries"
                    initialSort="-when"
                    pageSize={25}
                    rowTestId="partner-entry-row"
                    empty={
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {t('provider.detail.entries.empty')}
                        </p>
                    }
                    columns={[
                        {
                            id: 'when',
                            header: t('provider.detail.entries.columns.when'),
                            sortValue: (e) => e.created_at,
                            cell: (e) => (
                                <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    {formatDateTime(e.created_at)}
                                </span>
                            ),
                        },
                        {
                            id: 'kind',
                            header: t('provider.detail.entries.columns.kind'),
                            hideable: false,
                            sortValue: (e) => e.kind,
                            cell: (e) => (
                                <Badge variant="outline">
                                    {t(
                                        `provider.detail.entries.kinds.${e.kind}`,
                                    )}
                                </Badge>
                            ),
                        },
                        {
                            id: 'amount',
                            header: t('provider.detail.entries.columns.amount'),
                            sortValue: (e) => signed(e),
                            cell: (e) => {
                                const v = signed(e);
                                return (
                                    <span
                                        className={cn(
                                            'font-medium tabular-nums',
                                            v > 0 && 'text-success',
                                            v < 0 && 'text-muted-foreground',
                                        )}
                                    >
                                        {v > 0 ? '+' : v < 0 ? '−' : ''}
                                        {fmtNumber(
                                            v === 0 ? e.amount : Math.abs(v),
                                        )}
                                    </span>
                                );
                            },
                        },
                        {
                            id: 'reason',
                            header: t('provider.detail.entries.columns.reason'),
                            cell: (e) => (
                                <span
                                    className="line-clamp-2 max-w-sm text-sm text-muted-foreground"
                                    title={e.reason || e.reference}
                                >
                                    {e.reason || (
                                        <span className="font-mono text-xs">
                                            {e.reference}
                                        </span>
                                    )}
                                </span>
                            ),
                        },
                        {
                            id: 'actor',
                            header: t('provider.detail.entries.columns.actor'),
                            cell: (e) => (
                                <span className="text-sm text-muted-foreground">
                                    {t(
                                        `provider.detail.entries.actors.${e.actor_type}`,
                                    )}
                                </span>
                            ),
                        },
                    ]}
                />
            </CardContent>
        </Card>
    );
}

// ── Sends and opt-outs ──────────────────────────────────────────────────

function SendsCard({
    customerId,
    initial,
    cursor,
}: {
    customerId: string;
    initial: Schemas['PartnerMessage'][];
    cursor?: string;
}) {
    const t = useT();
    const { number: fmtNumber } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const { rows, paging } = useCursorRows({
        initial,
        initialCursor: cursor,
        rowId: (m) => m.id,
        fetchPage: async (c) => {
            const r = await loadSendsPage(customerId, c);
            return notify(r)
                ? { items: r.data.items, next: r.data.next }
                : null;
        },
    });
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.detail.sends.title')}</CardTitle>
                <CardDescription>
                    {t('provider.detail.sends.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ClientDataTable
                    rows={rows}
                    paging={paging}
                    rowId={(m) => m.id}
                    storageKey="partner-sends"
                    initialSort="-when"
                    pageSize={25}
                    rowTestId="partner-send-row"
                    searchText={(m) => `${m.to} ${m.template.name} ${m.status}`}
                    searchPlaceholder={t('table.search')}
                    empty={
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {t('provider.detail.sends.empty')}
                        </p>
                    }
                    columns={[
                        {
                            id: 'when',
                            header: t('provider.detail.sends.columns.when'),
                            sortValue: (m) => m.created_at,
                            cell: (m) => (
                                <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    {formatDateTime(m.created_at)}
                                </span>
                            ),
                        },
                        {
                            id: 'to',
                            header: t('provider.detail.sends.columns.to'),
                            hideable: false,
                            sortValue: (m) => m.to,
                            cell: (m) => (
                                <span className="font-mono text-sm">
                                    {m.to}
                                </span>
                            ),
                        },
                        {
                            id: 'template',
                            header: t('provider.detail.sends.columns.template'),
                            sortValue: (m) => m.template.name,
                            cell: (m) => (
                                <span className="text-sm">
                                    {m.template.name}
                                    <span className="ml-1 text-xs text-muted-foreground">
                                        {m.template.language}
                                    </span>
                                </span>
                            ),
                        },
                        {
                            id: 'status',
                            header: t('provider.detail.sends.columns.status'),
                            sortValue: (m) => m.status,
                            cell: (m) => <SendStatus status={m.status} />,
                        },
                        {
                            id: 'credits',
                            header: t('provider.detail.sends.columns.credits'),
                            sortValue: (m) => m.credits.amount,
                            cell: (m) => (
                                <span className="text-sm whitespace-nowrap">
                                    <span className="tabular-nums">
                                        {fmtNumber(m.credits.amount)}
                                    </span>
                                    <span className="ml-1.5 text-xs text-muted-foreground">
                                        {t(
                                            `provider.common.creditStates.${creditStateKey(m.credits)}`,
                                        )}
                                    </span>
                                </span>
                            ),
                        },
                        {
                            id: 'error',
                            header: t('provider.detail.sends.columns.error'),
                            cell: (m) =>
                                m.error ? (
                                    <span
                                        className="line-clamp-2 max-w-xs text-xs text-destructive"
                                        title={m.error.title ?? ''}
                                    >
                                        {[m.error.code, m.error.title]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </span>
                                ) : null,
                        },
                    ]}
                />
            </CardContent>
        </Card>
    );
}

function OptOutsCard({
    customerId,
    optOuts,
    manage,
}: {
    customerId: string;
    optOuts: Schemas['PartnerOptOut'][];
    manage: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const ask = useConfirm();
    const formatDateTime = useFormatDateTime();
    const [pending, startTransition] = useTransition();
    const remove = async (o: Schemas['PartnerOptOut']) => {
        const ok = await ask({
            title: t('provider.detail.optOuts.removeTitle'),
            description: t(
                o.customer
                    ? 'provider.detail.optOuts.removeDescription'
                    : 'provider.detail.optOuts.removeGlobalDescription',
                { phone: o.phone },
            ),
            confirmLabel: t('provider.detail.optOuts.remove'),
            destructive: true,
        });
        if (!ok) return;
        startTransition(async () => {
            if (
                notify(
                    await removeOptOutAction(
                        o.phone,
                        o.customer ? o.customer.id : null,
                        customerId,
                    ),
                )
            )
                router.refresh();
        });
    };
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('provider.detail.optOuts.title')}</CardTitle>
                <CardDescription>
                    {t('provider.detail.optOuts.description')}
                </CardDescription>
            </CardHeader>
            <CardContent>
                <ClientDataTable
                    rows={optOuts}
                    rowId={(o) => o.id}
                    storageKey="partner-opt-outs"
                    initialSort="-when"
                    pageSize={25}
                    empty={
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            {t('provider.detail.optOuts.empty')}
                        </p>
                    }
                    rowActions={
                        manage
                            ? // Removed by phone: none without one.
                              (o) =>
                                  o.phone ? (
                                      <Button
                                          size="icon"
                                          variant="ghost"
                                          disabled={pending}
                                          aria-label={t(
                                              'provider.detail.optOuts.remove',
                                          )}
                                          onClick={() => remove(o)}
                                      >
                                          <Trash2 />
                                      </Button>
                                  ) : null
                            : undefined
                    }
                    columns={[
                        {
                            id: 'phone',
                            header: t('provider.detail.optOuts.columns.phone'),
                            hideable: false,
                            sortValue: (o) => contactAddress(o),
                            cell: (o) => (
                                <span className="font-mono text-sm">
                                    {contactAddress(o) ||
                                        t('contacts.whatsappUser')}
                                </span>
                            ),
                        },
                        {
                            id: 'scope',
                            header: t('provider.detail.optOuts.columns.scope'),
                            cell: (o) =>
                                t(
                                    `provider.detail.optOuts.scopes.${o.customer ? 'customer' : 'global'}`,
                                ),
                        },
                        {
                            id: 'source',
                            header: t('provider.detail.optOuts.columns.source'),
                            cell: (o) => (
                                <Badge variant="outline">
                                    {t(
                                        `provider.detail.optOuts.sources.${o.source}`,
                                    )}
                                </Badge>
                            ),
                        },
                        {
                            id: 'reason',
                            header: t('provider.detail.optOuts.columns.reason'),
                            cell: (o) => (
                                <span className="line-clamp-2 max-w-xs text-sm text-muted-foreground">
                                    {o.reason}
                                </span>
                            ),
                        },
                        {
                            id: 'when',
                            header: t('provider.detail.optOuts.columns.when'),
                            sortValue: (o) => o.created_at,
                            cell: (o) => (
                                <span className="text-sm whitespace-nowrap text-muted-foreground">
                                    {formatDateTime(o.created_at)}
                                </span>
                            ),
                        },
                    ]}
                />
            </CardContent>
        </Card>
    );
}
