import {
    Pencil,
    Power,
    RefreshCw,
    RotateCcw,
    Send,
    Trash2,
    Webhook,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planHas } from '@/features/gates/gates';
import { useT } from '@/i18n/i18n';
import {
    Badge,
    Banner,
    Button,
    Card,
    Chip,
    ChipRow,
    EmptyState,
    ErrorState,
    ListRow,
    LoadingState,
    Section,
    SegmentedControl,
    Sheet,
    Text,
    useToast,
} from '@/ui';

import {
    deliveryTone,
    useDeleteEndpoint,
    useDeliveries,
    useEndpoint,
    useRedeliver,
    useRotateSecret,
    useSendTest,
    useUpdateEndpoint,
    type DeliveryStatus,
    type WebhookDelivery,
} from './api';
import { Field, SecretSheet, useWhen } from './parts';
import { EndpointEditor, EndpointStatusBadge } from './webhooks';

const STATUSES: DeliveryStatus[] = [
    'succeeded',
    'failed',
    'retrying',
    'pending',
];

/**
 * One endpoint: its URL, events and health, the actions (edit, enable or
 * disable, send a test, rotate the secret, delete) and its delivery log.
 */
export function WebhookDetail({
    id,
    onDeleted,
}: {
    id: string;
    onDeleted: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const when = useWhen();
    const me = useMe();
    const { spacing } = useTheme();
    const ep = useEndpoint(id);
    const update = useUpdateEndpoint(id);
    const test = useSendTest(id);
    const remove = useDeleteEndpoint();
    const [editing, setEditing] = useState(false);
    const [rotating, setRotating] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);
    const locked = !planHas(me.data, 'webhooks');
    const onError = (e: unknown) => toast.show(errorMessage(t, e), 'error');

    if (ep.isPending) return <LoadingState />;
    if (ep.isError)
        return (
            <ErrorState
                body={errorMessage(t, ep.error)}
                onRetry={() => void ep.refetch()}
            />
        );
    const e = ep.data;
    const toggle = () =>
        update.mutate(
            { active: !e.active || Boolean(e.disabled_at) },
            {
                onSuccess: (next) =>
                    toast.show(
                        next.active
                            ? t('developer.webhooks.enabled')
                            : t('developer.webhooks.disabledToast'),
                        'success',
                    ),
                onError,
            },
        );
    const confirmDelete = () =>
        Alert.alert(
            t('developer.webhooks.deleteTitle'),
            t('developer.webhooks.deleteBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('developer.webhooks.delete'),
                    style: 'destructive',
                    onPress: () =>
                        remove.mutate(e.id, {
                            onSuccess: () => {
                                toast.show(
                                    t('developer.webhooks.deleted'),
                                    'success',
                                );
                                onDeleted();
                            },
                            onError,
                        }),
                },
            ],
        );

    return (
        <View
            testID="webhook-detail"
            style={{ padding: spacing.lg, gap: spacing.lg }}
        >
            <Card>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                    }}
                >
                    <Text variant="heading" style={{ flex: 1 }} selectable>
                        {e.description || e.url}
                    </Text>
                    <EndpointStatusBadge e={e} />
                </View>
                {e.description ? (
                    <Text color="textMuted" selectable>
                        {e.url}
                    </Text>
                ) : null}
                <Text variant="caption" color="textMuted">
                    {t('developer.webhooks.secretEnds', {
                        last4: e.secret_last4,
                    })}
                    {e.last_success_at
                        ? ` · ${t('developer.webhooks.lastSuccess', { when: when(e.last_success_at) })}`
                        : ''}
                </Text>
                {e.previous_secret_expires_at ? (
                    <Text variant="caption" color="textMuted">
                        {t('developer.webhooks.previousUntil', {
                            when: when(e.previous_secret_expires_at),
                        })}
                    </Text>
                ) : null}
                <View
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
                >
                    {e.event_types.map((x) => (
                        <Badge key={x} tone="neutral" label={x} />
                    ))}
                </View>
            </Card>
            {e.disabled_at ? (
                <Banner
                    tone="danger"
                    title={t('developer.webhooks.disabledAt', {
                        when: when(e.disabled_at),
                    })}
                    body={
                        e.disabled_reason
                            ? t('developer.webhooks.disabledReason', {
                                  reason: e.disabled_reason,
                              })
                            : undefined
                    }
                />
            ) : e.failure_streak > 0 ? (
                <Banner
                    tone="warning"
                    title={t('developer.webhooks.failing', {
                        count: e.failure_streak,
                    })}
                />
            ) : null}
            <View
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: spacing.sm,
                }}
            >
                {!locked ? (
                    <>
                        <Button
                            variant="secondary"
                            icon={Pencil}
                            label={t('developer.webhooks.edit')}
                            onPress={() => setEditing(true)}
                            testID="webhook-edit"
                        />
                        <Button
                            variant="secondary"
                            icon={Power}
                            label={
                                e.active && !e.disabled_at
                                    ? t('developer.webhooks.disable')
                                    : t('developer.webhooks.enable')
                            }
                            loading={update.isPending}
                            onPress={toggle}
                            testID="webhook-toggle"
                        />
                        <Button
                            variant="secondary"
                            icon={Send}
                            label={t('developer.webhooks.sendTest')}
                            loading={test.isPending}
                            onPress={() =>
                                test.mutate(undefined, {
                                    onSuccess: () =>
                                        toast.show(
                                            t('developer.webhooks.testQueued'),
                                            'success',
                                        ),
                                    onError,
                                })
                            }
                            testID="webhook-test"
                        />
                        <Button
                            variant="secondary"
                            icon={RefreshCw}
                            label={t('developer.webhooks.rotate')}
                            onPress={() => setRotating(true)}
                            testID="webhook-rotate"
                        />
                    </>
                ) : null}
                <Button
                    variant="danger"
                    icon={Trash2}
                    label={t('developer.webhooks.delete')}
                    loading={remove.isPending}
                    onPress={confirmDelete}
                    testID="webhook-delete"
                />
            </View>
            <DeliveryLog endpointId={e.id} canRedeliver={!locked} />
            <EndpointEditor
                visible={editing}
                endpoint={e}
                onClose={() => setEditing(false)}
            />
            <RotateSheet
                id={e.id}
                visible={rotating}
                onClose={() => setRotating(false)}
                onRotated={(s) => {
                    setRotating(false);
                    setSecret(s);
                }}
            />
            <SecretSheet
                secret={secret}
                title={t('developer.webhooks.newSecret')}
                body={t('developer.webhooks.secretBody')}
                onClose={() => setSecret(null)}
            />
        </View>
    );
}

const GRACE = [
    { hours: 0, label: 'developer.webhooks.graceNone' },
    { hours: 24, label: 'developer.webhooks.graceDay' },
    { hours: 72, label: 'developer.webhooks.grace3' },
    { hours: 168, label: 'developer.webhooks.graceWeek' },
] as const;

function RotateSheet({
    id,
    visible,
    onClose,
    onRotated,
}: {
    id: string;
    visible: boolean;
    onClose: () => void;
    onRotated: (secret: string) => void;
}) {
    const t = useT();
    const toast = useToast();
    const { spacing } = useTheme();
    const [grace, setGrace] = useState(24);
    const rotate = useRotateSecret(id);
    return (
        <Sheet
            visible={visible}
            onClose={onClose}
            title={t('developer.webhooks.rotateTitle')}
        >
            <View style={{ gap: spacing.md }}>
                <Text color="textMuted">
                    {t('developer.webhooks.rotateBody')}
                </Text>
                <Text variant="label">{t('developer.webhooks.grace')}</Text>
                <ChipRow>
                    {GRACE.map((g) => (
                        <Chip
                            key={g.hours}
                            label={t(g.label)}
                            selected={grace === g.hours}
                            onPress={() => setGrace(g.hours)}
                        />
                    ))}
                </ChipRow>
                <Button
                    label={t('developer.webhooks.rotate')}
                    loading={rotate.isPending}
                    testID="webhook-rotate-confirm"
                    onPress={() =>
                        rotate.mutate(grace, {
                            onSuccess: (d) => onRotated(d.secret),
                            onError: (e) =>
                                toast.show(errorMessage(t, e), 'error'),
                        })
                    }
                />
            </View>
        </Sheet>
    );
}

function DeliveryLog({
    endpointId,
    canRedeliver,
}: {
    endpointId: string;
    canRedeliver: boolean;
}) {
    const t = useT();
    const when = useWhen();
    const { spacing } = useTheme();
    const [status, setStatus] = useState<DeliveryStatus | 'all'>('all');
    const [open, setOpen] = useState<WebhookDelivery | null>(null);
    const list = useDeliveries(
        endpointId,
        status === 'all' ? undefined : status,
    );
    const items = list.data?.pages.flatMap((p) => p.data) ?? [];
    return (
        <View style={{ gap: spacing.sm }}>
            <Text variant="heading" role="heading">
                {t('developer.deliveries.title')}
            </Text>
            <SegmentedControl
                label={t('developer.deliveries.status')}
                value={status}
                onChange={setStatus}
                options={[
                    { value: 'all', label: t('developer.deliveries.all') },
                    ...STATUSES.map((s) => ({
                        value: s,
                        label: t(`developer.deliveries.statuses.${s}`),
                    })),
                ]}
            />
            {list.isPending ? (
                <LoadingState />
            ) : list.isError ? (
                <ErrorState
                    body={errorMessage(t, list.error)}
                    onRetry={() => void list.refetch()}
                />
            ) : items.length === 0 ? (
                <EmptyState
                    icon={Webhook}
                    title={t('developer.deliveries.empty')}
                />
            ) : (
                <View style={{ marginHorizontal: -spacing.lg }}>
                    <Section>
                        {items.map((d) => (
                            <ListRow
                                key={d.id}
                                testID={`delivery-${d.id}`}
                                title={d.event_type}
                                subtitle={[
                                    when(d.last_attempt_at ?? d.created_at),
                                    t('developer.deliveries.attempts', {
                                        count: d.attempts,
                                    }),
                                    d.last_status_code
                                        ? `HTTP ${d.last_status_code}`
                                        : null,
                                    d.last_duration_ms != null
                                        ? t('developer.deliveries.duration', {
                                              ms: d.last_duration_ms,
                                          })
                                        : null,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                trailing={
                                    <Badge
                                        tone={deliveryTone(d.status)}
                                        label={t(
                                            `developer.deliveries.statuses.${d.status}`,
                                        )}
                                    />
                                }
                                onPress={() => setOpen(d)}
                            />
                        ))}
                    </Section>
                </View>
            )}
            {list.hasNextPage ? (
                <Button
                    variant="ghost"
                    label={t('developer.deliveries.loadMore')}
                    loading={list.isFetchingNextPage}
                    onPress={() => void list.fetchNextPage()}
                />
            ) : null}
            <DeliverySheet
                delivery={open}
                endpointId={endpointId}
                canRedeliver={canRedeliver}
                onClose={() => setOpen(null)}
            />
        </View>
    );
}

function DeliverySheet({
    delivery: d,
    endpointId,
    canRedeliver,
    onClose,
}: {
    delivery: WebhookDelivery | null;
    endpointId: string;
    canRedeliver: boolean;
    onClose: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const when = useWhen();
    const { colors, spacing, radius } = useTheme();
    const redeliver = useRedeliver(endpointId);
    return (
        <Sheet
            visible={d !== null}
            onClose={onClose}
            title={t('developer.deliveries.detailTitle')}
        >
            {d ? (
                <View testID="delivery-sheet" style={{ gap: spacing.md }}>
                    <Field
                        label={t('developer.deliveries.event')}
                        value={d.event_type}
                    />
                    <Field
                        label={t('developer.deliveries.eventId')}
                        value={d.event_id}
                    />
                    <Field
                        label={t('developer.deliveries.status')}
                        value={`${t(`developer.deliveries.statuses.${d.status}`)} · ${t(
                            'developer.deliveries.attempts',
                            { count: d.attempts },
                        )}`}
                    />
                    <Field
                        label={t('developer.deliveries.statusCode')}
                        value={
                            d.last_status_code
                                ? String(d.last_status_code)
                                : t('developer.deliveries.noResponse')
                        }
                    />
                    {d.last_duration_ms != null ? (
                        <Field
                            label={t('developer.deliveries.latency')}
                            value={t('developer.deliveries.duration', {
                                ms: d.last_duration_ms,
                            })}
                        />
                    ) : null}
                    <Field
                        label={t('developer.deliveries.created')}
                        value={when(d.created_at)}
                    />
                    {d.last_attempt_at ? (
                        <Field
                            label={t('developer.deliveries.lastAttempt')}
                            value={when(d.last_attempt_at)}
                        />
                    ) : null}
                    {d.next_attempt_at ? (
                        <Field
                            label={t('developer.deliveries.nextTry')}
                            value={when(d.next_attempt_at)}
                        />
                    ) : null}
                    {d.last_error ? (
                        <Field
                            label={t('developer.deliveries.error')}
                            value={d.last_error}
                        />
                    ) : null}
                    <Text variant="caption" color="textMuted">
                        {t('developer.deliveries.response')}
                    </Text>
                    <View
                        style={{
                            padding: spacing.md,
                            borderRadius: radius.lg,
                            backgroundColor: colors.surfaceSunken,
                        }}
                    >
                        <Text
                            selectable
                            variant="caption"
                            style={{ fontFamily: 'monospace' }}
                        >
                            {d.last_response_body ||
                                t('developer.deliveries.noBody')}
                        </Text>
                    </View>
                    {canRedeliver &&
                    d.status !== 'pending' &&
                    d.status !== 'delivering' ? (
                        <Button
                            icon={RotateCcw}
                            label={t('developer.deliveries.redeliver')}
                            loading={redeliver.isPending}
                            testID="delivery-redeliver"
                            onPress={() =>
                                redeliver.mutate(d.id, {
                                    onSuccess: () => {
                                        toast.show(
                                            t(
                                                'developer.deliveries.redelivered',
                                            ),
                                            'success',
                                        );
                                        onClose();
                                    },
                                    onError: (e) =>
                                        toast.show(errorMessage(t, e), 'error'),
                                })
                            }
                        />
                    ) : null}
                </View>
            ) : null}
        </Sheet>
    );
}
