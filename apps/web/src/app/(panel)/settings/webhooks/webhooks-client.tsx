'use client';

import {
    Fragment,
    useCallback,
    useEffect,
    useRef,
    useState,
    useTransition,
} from 'react';
import {
    MoreHorizontal,
    Pencil,
    RotateCw,
    ScrollText,
    Send,
    Trash2,
    Webhook,
} from 'lucide-react';
import { ClientDataTable } from '@/components/client-data-table';
import type { MenuGroup } from '@/components/context-menu';
import { notify } from '@/components/notify';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from '@/components/ui/empty';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { useFormatDateTime } from '@/components/display-preferences';
import { useCursorRows } from '@/hooks/use-cursor-rows';
import { useOpenRecordFromQuery } from '@/hooks/use-open-from-query';
import { useLocale, useNumbers, useT } from '@/i18n/client';
import { storedError } from '@/i18n/stored-errors';
import type { ActionResult, Schemas } from '@/lib/types';
import {
    deleteWebhookAction,
    loadWebhookDeliveries,
    loadWebhookEndpoint,
    redeliverWebhookAction,
    rotateWebhookSecretAction,
    sendWebhookTestAction,
    setWebhookActiveAction,
} from './actions';
import { EndpointEditor, SecretNotice } from './endpoint-editor';
import { HelpLink } from '@/components/help-link';

type Endpoint = Schemas['WebhookEndpoint'];
type EventInfo = Schemas['WebhookEventTypeInfo'];
type Delivery = Schemas['WebhookDelivery'];
type DeliveryStatus = Schemas['WebhookDeliveryStatus'];

type Confirm = { kind: 'rotate' | 'delete'; endpoint: Endpoint } | null;

/** Overlap choices after a secret rotation, in hours (API: 0–168). */
const GRACE_HOURS = [0, 24, 72, 168] as const;

export function EndpointTable({
    endpoints,
    catalogue,
    partner = false,
}: {
    endpoints: Endpoint[];
    catalogue: EventInfo[];
    /** A provider workspace: Partner API events are part of the form. */
    partner?: boolean;
}) {
    const t = useT();
    const locale = useLocale();
    const [pending, startTransition] = useTransition();
    const [busyId, setBusyId] = useState<string | null>(null);
    // The endpoint a dialog shows stays set while the dialog animates out.
    const [editFor, setEditFor] = useState<Endpoint | null>(null);
    const [editing, setEditing] = useState(false);
    const [logFor, setLogFor] = useState<Endpoint | null>(null);
    const [logOpen, setLogOpen] = useState(false);
    const [confirm, setConfirm] = useState<Confirm>(null);
    const [secret, setSecret] = useState<string | null>(null);
    const [grace, setGrace] = useState<string>('24');
    const formatDateTime = useFormatDateTime();
    // Events of an extension that is not active: subscriptions are kept
    // and shown as paused.
    const unavailable = new Set(
        catalogue.filter((e) => e.available === false).map((e) => e.type),
    );
    const graceLabels: Record<(typeof GRACE_HOURS)[number], string> = {
        0: t('webhooks.graceNone'),
        24: t('webhooks.graceDay'),
        72: t('webhooks.grace3'),
        168: t('webhooks.graceWeek'),
    };

    const run = (id: string, fn: () => Promise<ActionResult<unknown>>) =>
        startTransition(async () => {
            setBusyId(id);
            notify(await fn());
            setBusyId(null);
        });
    const edit = (e: Endpoint) => {
        setEditFor(e);
        setEditing(true);
    };
    const openLog = (e: Endpoint) => {
        setLogFor(e);
        setLogOpen(true);
    };
    const [highlight, setHighlight] = useState<string>();
    // ?id= (search results) marks the endpoint's row and opens its
    // deliveries, as a click on the row does.
    useOpenRecordFromQuery(
        (id) => endpoints.find((e) => e.id === id),
        (found: Endpoint) => {
            setHighlight(found.id);
            openLog(found);
        },
        loadWebhookEndpoint,
    );

    const actions = (e: Endpoint): MenuGroup[] => [
        [
            {
                id: 'deliveries',
                label: t('webhooks.deliveries'),
                icon: ScrollText,
                run: () => openLog(e),
            },
            {
                id: 'edit',
                label: t('common.edit'),
                icon: Pencil,
                run: () => edit(e),
            },
            {
                id: 'test',
                label: t('webhooks.sendTest'),
                icon: Send,
                disabled: pending,
                run: () => run(e.id, () => sendWebhookTestAction(e.id)),
            },
            {
                id: 'active',
                label: e.active ? t('webhooks.disable') : t('webhooks.enable'),
                icon: Webhook,
                disabled: pending,
                run: () =>
                    run(e.id, () => setWebhookActiveAction(e.id, !e.active)),
            },
            {
                id: 'rotate',
                label: t('webhooks.rotateSecret'),
                icon: RotateCw,
                run: () => setConfirm({ kind: 'rotate', endpoint: e }),
            },
        ],
        [
            {
                id: 'delete',
                label: t('common.delete'),
                icon: Trash2,
                danger: true,
                run: () => setConfirm({ kind: 'delete', endpoint: e }),
            },
        ],
    ];

    return (
        <>
            <ClientDataTable
                rows={endpoints}
                rowId={(e) => e.id}
                storageKey="webhook-endpoints"
                initialSort="endpoint"
                highlightId={highlight}
                searchText={(e) =>
                    `${e.url} ${e.description ?? ''} ${e.event_types.join(' ')}`
                }
                searchPlaceholder={t('table.search')}
                empty={
                    <Empty className="py-12">
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <Webhook />
                            </EmptyMedia>
                            <EmptyTitle>{t('webhooks.empty')}</EmptyTitle>
                            <EmptyDescription>
                                {t('webhooks.emptyHint')}
                            </EmptyDescription>
                        </EmptyHeader>
                        <HelpLink article="api-keys-and-webhooks" />
                    </Empty>
                }
                noMatch={
                    <p className="p-8 text-center text-sm text-muted-foreground">
                        {t('table.noMatch')}
                    </p>
                }
                columns={[
                    {
                        id: 'endpoint',
                        header: t('webhooks.columns.endpoint'),
                        hideable: false,
                        sortValue: (e) => e.url,
                        className: 'max-w-56 2xl:max-w-sm',
                        cell: (e) => (
                            <div className="min-w-0">
                                <div
                                    className="truncate font-mono text-xs"
                                    title={e.url}
                                >
                                    {e.url}
                                </div>
                                {e.description && (
                                    <div className="truncate text-sm text-muted-foreground">
                                        {e.description}
                                    </div>
                                )}
                            </div>
                        ),
                    },
                    {
                        id: 'events',
                        header: t('webhooks.columns.events'),
                        sortValue: (e) => e.event_types.length,
                        cell: (e) => (
                            <div className="flex max-w-xs flex-wrap gap-1">
                                {e.event_types.map((type) => {
                                    const paused = unavailable.has(type);
                                    return (
                                        <Badge
                                            key={type}
                                            variant="outline"
                                            className={
                                                paused
                                                    ? 'font-mono text-xs opacity-60'
                                                    : 'font-mono text-xs'
                                            }
                                            title={
                                                paused
                                                    ? t('webhooks.pausedEvent')
                                                    : undefined
                                            }
                                        >
                                            {type}
                                            {paused &&
                                                ` · ${t('webhooks.pausedEvent')}`}
                                        </Badge>
                                    );
                                })}
                            </div>
                        ),
                    },
                    {
                        id: 'status',
                        header: t('webhooks.columns.status'),
                        sortValue: (e) => (e.active ? 0 : 1),
                        cell: (e) =>
                            e.active ? (
                                <div className="grid justify-items-start gap-1">
                                    <Badge variant="secondary">
                                        {t('webhooks.active')}
                                    </Badge>
                                    {e.failure_streak > 0 && (
                                        <Badge
                                            variant="outline"
                                            className="border-amber-500/50 text-amber-700 dark:text-amber-400"
                                            data-testid="webhook-failing"
                                        >
                                            {t('webhooks.failing', {
                                                count: e.failure_streak,
                                            })}
                                        </Badge>
                                    )}
                                </div>
                            ) : (
                                <div className="grid justify-items-start gap-1">
                                    <Badge variant="destructive">
                                        {t('webhooks.disabled')}
                                    </Badge>
                                    {e.disabled_reason && (
                                        <span className="text-xs text-muted-foreground">
                                            {storedError(
                                                locale,
                                                e.disabled_reason.replace(
                                                    /\d{4}-\d\d-\d\dT[\d:]+Z/,
                                                    formatDateTime,
                                                ),
                                            )}
                                        </span>
                                    )}
                                    {e.disabled_at && (
                                        <span className="text-xs text-muted-foreground">
                                            {t('webhooks.disabledAt', {
                                                date: formatDateTime(
                                                    e.disabled_at,
                                                ),
                                            })}
                                        </span>
                                    )}
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={busyId === e.id}
                                        onClick={(ev) => {
                                            ev.stopPropagation();
                                            run(e.id, () =>
                                                setWebhookActiveAction(
                                                    e.id,
                                                    true,
                                                ),
                                            );
                                        }}
                                    >
                                        <Webhook /> {t('webhooks.reEnable')}
                                    </Button>
                                </div>
                            ),
                    },
                    {
                        id: 'secret',
                        header: t('webhooks.columns.secret'),
                        cell: (e) => (
                            <div className="grid gap-1">
                                <span className="font-mono text-xs text-muted-foreground">
                                    whsec_…{e.secret_last4}
                                </span>
                                {e.previous_secret_expires_at && (
                                    <span className="text-xs text-muted-foreground">
                                        {t('webhooks.previousUntil', {
                                            date: formatDateTime(
                                                e.previous_secret_expires_at,
                                            ),
                                        })}
                                    </span>
                                )}
                            </div>
                        ),
                    },
                ]}
                rowActions={(e) => (
                    <span className="whitespace-nowrap">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openLog(e)}
                        >
                            <ScrollText /> {t('webhooks.deliveries')}
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={t('webhooks.moreActions')}
                                    disabled={busyId === e.id}
                                    className="ml-1"
                                >
                                    {busyId === e.id ? (
                                        <Spinner />
                                    ) : (
                                        <MoreHorizontal />
                                    )}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {actions(e).map((group, gi) => (
                                    <Fragment key={gi}>
                                        {gi > 0 && <DropdownMenuSeparator />}
                                        {group
                                            .filter(
                                                (i) => i.id !== 'deliveries',
                                            )
                                            .map((i) => (
                                                <DropdownMenuItem
                                                    key={i.id}
                                                    variant={
                                                        i.danger
                                                            ? 'destructive'
                                                            : 'default'
                                                    }
                                                    disabled={i.disabled}
                                                    onSelect={i.run}
                                                >
                                                    {i.icon && <i.icon />}{' '}
                                                    {i.label}
                                                </DropdownMenuItem>
                                            ))}
                                    </Fragment>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </span>
                )}
                rowMenu={actions}
                onRowClick={openLog}
            />

            {editFor && (
                <EndpointEditor
                    key={editFor.id}
                    endpoint={editFor}
                    catalogue={catalogue}
                    partner={partner}
                    open={editing}
                    onOpenChange={setEditing}
                    onRotate={() => {
                        setEditing(false);
                        setConfirm({ kind: 'rotate', endpoint: editFor });
                    }}
                />
            )}
            {logFor && (
                <DeliveryLog
                    key={logFor.id}
                    endpoint={logFor}
                    open={logOpen}
                    onOpenChange={setLogOpen}
                />
            )}
            <AlertDialog
                open={confirm !== null}
                onOpenChange={(o) => !o && setConfirm(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirm?.kind === 'rotate'
                                ? t('webhooks.confirmRotateTitle')
                                : t('webhooks.confirmDeleteTitle')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirm?.kind === 'rotate'
                                ? t('webhooks.confirmRotateBody')
                                : t('webhooks.confirmDeleteBody')}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {confirm?.kind === 'rotate' && (
                        <div className="space-y-1.5">
                            <Label htmlFor="webhook-grace">
                                {t('webhooks.grace')}
                            </Label>
                            <Select value={grace} onValueChange={setGrace}>
                                <SelectTrigger
                                    id="webhook-grace"
                                    className="w-full"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {GRACE_HOURS.map((h) => (
                                        <SelectItem key={h} value={String(h)}>
                                            {graceLabels[h]}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel>
                            {t('common.cancel')}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            variant={
                                confirm?.kind === 'delete'
                                    ? 'destructive'
                                    : 'default'
                            }
                            onClick={() => {
                                if (!confirm) return;
                                const id = confirm.endpoint.id;
                                if (confirm.kind === 'delete') {
                                    run(id, () => deleteWebhookAction(id));
                                    return;
                                }
                                startTransition(async () => {
                                    setBusyId(id);
                                    const r = await rotateWebhookSecretAction(
                                        id,
                                        Number(grace),
                                    );
                                    setBusyId(null);
                                    if (notify(r)) setSecret(r.data);
                                });
                            }}
                        >
                            {confirm?.kind === 'rotate'
                                ? t('webhooks.rotate')
                                : t('common.delete')}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
            <Dialog
                open={secret !== null}
                onOpenChange={(o) => !o && setSecret(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{t('webhooks.newSecret')}</DialogTitle>
                    </DialogHeader>
                    {secret && <SecretNotice secret={secret} />}
                </DialogContent>
            </Dialog>
        </>
    );
}

const STATUS_VARIANT: Record<
    DeliveryStatus,
    'secondary' | 'destructive' | 'outline' | 'default'
> = {
    succeeded: 'secondary',
    failed: 'destructive',
    retrying: 'outline',
    pending: 'outline',
    delivering: 'default',
};

const NO_DELIVERIES: Delivery[] = [];

function DeliveryLog({
    endpoint,
    open,
    onOpenChange,
}: {
    endpoint: Endpoint;
    open: boolean;
    onOpenChange: (o: boolean) => void;
}) {
    const t = useT();
    const { number: fmt } = useNumbers();
    const formatDateTime = useFormatDateTime();
    const [status, setStatus] = useState<DeliveryStatus | 'all'>('all');
    const [loading, startLoading] = useTransition();
    const [redelivering, startRedeliver] = useTransition();
    const [busyId, setBusyId] = useState<string | null>(null);
    const [details, setDetails] = useState<Delivery | null>(null);

    const fetchPage = useCallback(
        async (cursor?: string) => {
            const r = await loadWebhookDeliveries(
                endpoint.id,
                cursor,
                status === 'all' ? undefined : status,
            );
            return notify(r)
                ? { items: r.data.deliveries, next: r.data.next }
                : null;
        },
        [endpoint.id, status],
    );
    const {
        rows: items,
        paging,
        update,
        reset,
    } = useCursorRows<Delivery>({
        initial: NO_DELIVERIES,
        rowId: (d) => d.id,
        fetchPage,
    });
    // The first chunk; later ones follow the table's pager.
    const load = useCallback(
        () =>
            startLoading(async () => {
                const page = await fetchPage();
                if (page) reset(page.items, page.next);
            }),
        [fetchPage, reset],
    );

    useEffect(() => {
        if (open) load();
    }, [open, load]);

    const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(settle.current), []);
    const redeliver = (d: Delivery) =>
        startRedeliver(async () => {
            setBusyId(d.id);
            const r = await redeliverWebhookAction(d.id);
            setBusyId(null);
            if (notify(r)) {
                update((x) => (x.id === r.data.id ? r.data : x));
                // The new attempt runs in the background: its result shows
                // without a press on "refresh".
                clearTimeout(settle.current);
                settle.current = setTimeout(load, 2500);
            }
        });
    const hasDetails = (d: Delivery) =>
        Boolean(d.last_error || d.last_response_body);

    // Over the page, not beside it: the table needs the width.
    return (
        <Sheet modal open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-5xl">
                <SheetHeader>
                    <SheetTitle>{t('webhooks.log.title')}</SheetTitle>
                    <SheetDescription className="truncate font-mono text-xs">
                        {endpoint.url}
                    </SheetDescription>
                </SheetHeader>
                <div className="space-y-3 px-4 pb-4">
                    <ClientDataTable
                        rows={items}
                        paging={paging}
                        rowId={(d) => d.id}
                        storageKey="webhook-deliveries"
                        initialSort="-when"
                        searchText={(d) =>
                            `${d.event_type} ${d.event_id} ${d.last_status_code ?? ''} ${d.last_error ?? ''}`
                        }
                        searchPlaceholder={t('table.search')}
                        toolbar={
                            <>
                                <Select
                                    value={status}
                                    onValueChange={(v) =>
                                        setStatus(v as DeliveryStatus | 'all')
                                    }
                                >
                                    <SelectTrigger
                                        className="w-40"
                                        aria-label={t('webhooks.log.status')}
                                    >
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            {t('webhooks.log.allStatuses')}
                                        </SelectItem>
                                        <SelectItem value="succeeded">
                                            {t('webhooks.log.succeeded')}
                                        </SelectItem>
                                        <SelectItem value="failed">
                                            {t('webhooks.log.failed')}
                                        </SelectItem>
                                        <SelectItem value="retrying">
                                            {t('webhooks.log.retrying')}
                                        </SelectItem>
                                        <SelectItem value="pending">
                                            {t('webhooks.log.pending')}
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={loading}
                                    onClick={() => load()}
                                >
                                    {loading ? <Spinner /> : <RotateCw />}{' '}
                                    {t('webhooks.log.refresh')}
                                </Button>
                            </>
                        }
                        empty={
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                {loading
                                    ? t('table.loading')
                                    : t('webhooks.log.empty')}
                            </p>
                        }
                        noMatch={
                            <p className="p-8 text-center text-sm text-muted-foreground">
                                {t('table.noMatch')}
                            </p>
                        }
                        columns={[
                            {
                                id: 'status',
                                header: t('webhooks.log.status'),
                                sortValue: (d) => d.status,
                                cell: (d) => (
                                    <Badge variant={STATUS_VARIANT[d.status]}>
                                        {t(
                                            `webhooks.deliveryStatuses.${d.status}`,
                                        )}
                                    </Badge>
                                ),
                            },
                            {
                                id: 'event',
                                header: t('webhooks.eventColumn'),
                                hideable: false,
                                sortValue: (d) => d.event_type,
                                cell: (d) => (
                                    <span className="font-mono text-xs">
                                        {d.event_type}
                                    </span>
                                ),
                            },
                            {
                                id: 'attempts',
                                header: t('webhooks.attemptsColumn'),
                                className: 'text-right',
                                sortValue: (d) => d.attempts,
                                cell: (d) => (
                                    <div className="text-xs text-muted-foreground tabular-nums">
                                        {t('webhooks.attempts', {
                                            count: d.attempts,
                                        })}
                                        {d.next_attempt_at && (
                                            <div>
                                                {t('webhooks.nextTry', {
                                                    time: formatDateTime(
                                                        d.next_attempt_at,
                                                    ),
                                                })}
                                            </div>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                id: 'response',
                                header: t('webhooks.responseColumn'),
                                sortValue: (d) => d.last_status_code,
                                cell: (d) => (
                                    <div className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                                        {d.last_status_code != null
                                            ? `HTTP ${d.last_status_code}`
                                            : '—'}
                                        {d.last_duration_ms != null && (
                                            <div>
                                                {fmt(d.last_duration_ms)} ms
                                            </div>
                                        )}
                                    </div>
                                ),
                            },
                            {
                                id: 'when',
                                header: t('webhooks.whenColumn'),
                                sortValue: (d) =>
                                    d.last_attempt_at ?? d.created_at,
                                cell: (d) => (
                                    <span className="text-xs whitespace-nowrap text-muted-foreground">
                                        {formatDateTime(
                                            d.last_attempt_at ?? d.created_at,
                                        )}
                                    </span>
                                ),
                            },
                        ]}
                        rowActions={(d) => (
                            <span className="flex justify-end gap-1">
                                {hasDetails(d) && (
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setDetails(d)}
                                    >
                                        {t('webhooks.details')}
                                    </Button>
                                )}
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                        redelivering ||
                                        d.status === 'delivering'
                                    }
                                    onClick={() => redeliver(d)}
                                >
                                    {busyId === d.id ? (
                                        <Spinner />
                                    ) : (
                                        <RotateCw />
                                    )}{' '}
                                    {t('webhooks.redeliver')}
                                </Button>
                            </span>
                        )}
                        rowMenu={(d) => [
                            [
                                ...(hasDetails(d)
                                    ? [
                                          {
                                              id: 'details',
                                              label: t('webhooks.details'),
                                              icon: ScrollText,
                                              run: () => setDetails(d),
                                          },
                                      ]
                                    : []),
                                {
                                    id: 'redeliver',
                                    label: t('webhooks.redeliver'),
                                    icon: RotateCw,
                                    disabled:
                                        redelivering ||
                                        d.status === 'delivering',
                                    run: () => redeliver(d),
                                },
                            ],
                        ]}
                    />
                </div>
                <Dialog
                    open={details !== null}
                    onOpenChange={(o) => !o && setDetails(null)}
                >
                    <DialogContent className="max-h-[90svh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle>{t('webhooks.details')}</DialogTitle>
                            <DialogDescription className="font-mono text-xs">
                                {details &&
                                    t('webhooks.event', {
                                        id: details.event_id,
                                    })}
                            </DialogDescription>
                        </DialogHeader>
                        {details?.last_error && (
                            <p className="text-sm text-destructive">
                                {details.last_error}
                            </p>
                        )}
                        {details?.last_response_body && (
                            <pre className="max-h-80 overflow-auto rounded-md bg-muted p-2 font-mono text-xs break-all whitespace-pre-wrap">
                                {details.last_response_body}
                            </pre>
                        )}
                    </DialogContent>
                </Dialog>
            </SheetContent>
        </Sheet>
    );
}
