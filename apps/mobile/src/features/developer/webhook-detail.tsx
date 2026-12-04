import {
    Pencil,
    Power,
    RefreshCw,
    Send,
    Trash2,
    TriangleAlert,
} from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useMe } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planHas } from '@/features/gates/gates';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormPicker,
    FormSection,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    SheetInfo,
    SheetRow,
    SheetSection,
    StateView,
    systemType,
    useToast,
} from '@/ui/kit';

import {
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
import { SecretSheet, useWhen } from './parts';
import { EndpointEditor, useEndpointStateLabel } from './webhooks';

const STATUSES: DeliveryStatus[] = [
    'succeeded',
    'failed',
    'retrying',
    'pending',
];

/**
 * One endpoint: its URL, events and health, the actions (edit, enable or
 * disable, send a test, rotate the secret, delete) and its delivery log,
 * as a native grouped form.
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
    const stateLabel = useEndpointStateLabel();
    const { colors } = useTheme();
    const ep = useEndpoint(id);
    const update = useUpdateEndpoint(id);
    const test = useSendTest(id);
    const remove = useDeleteEndpoint();
    const [editing, setEditing] = useState(false);
    const [rotating, setRotating] = useState(false);
    const [secret, setSecret] = useState<string | null>(null);
    const [status, setStatus] = useState<DeliveryStatus | 'all'>('all');
    const [open, setOpen] = useState<WebhookDelivery | null>(null);
    const deliveries = useDeliveries(id, status === 'all' ? undefined : status);
    const locked = !planHas(me.data, 'webhooks');
    const onError = (e: unknown) => toast.show(errorMessage(t, e), 'error');

    if (ep.isPending) return <StateView kind="loading" />;
    if (ep.isError)
        return (
            <StateView
                kind="error"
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
    const spinner = (busy: boolean, color = colors.primary) =>
        busy ? <ActivityIndicator color={color} /> : undefined;
    const icon = (I: typeof Pencil, color = colors.primary) => (
        <I color={color} size={20} />
    );
    const filtered = status !== 'all';
    const items = deliveries.data?.pages.flatMap((p) => p.data) ?? [];

    return (
        <>
            <View testID="webhook-detail" style={{ flex: 1 }}>
                <Form>
                    <FormSection>
                        <FormItem
                            title={e.description || e.url}
                            subtitle={e.description ? e.url : undefined}
                            trailing={stateLabel(e)}
                        />
                        <FormItem
                            title={t('developer.webhooks.secretEnds', {
                                last4: e.secret_last4,
                            })}
                            subtitle={
                                [
                                    e.last_success_at
                                        ? t('developer.webhooks.lastSuccess', {
                                              when: when(e.last_success_at),
                                          })
                                        : null,
                                    e.previous_secret_expires_at
                                        ? t(
                                              'developer.webhooks.previousUntil',
                                              {
                                                  when: when(
                                                      e.previous_secret_expires_at,
                                                  ),
                                              },
                                          )
                                        : null,
                                ]
                                    .filter(Boolean)
                                    .join('\n') || undefined
                            }
                        />
                    </FormSection>
                    {e.disabled_at ? (
                        <FormSection>
                            <FormItem
                                leading={icon(TriangleAlert, colors.danger)}
                                title={t('developer.webhooks.disabledAt', {
                                    when: when(e.disabled_at),
                                })}
                                subtitle={
                                    e.disabled_reason
                                        ? t(
                                              'developer.webhooks.disabledReason',
                                              {
                                                  reason: e.disabled_reason,
                                              },
                                          )
                                        : undefined
                                }
                            />
                        </FormSection>
                    ) : e.failure_streak > 0 ? (
                        <FormSection>
                            <FormItem
                                leading={icon(TriangleAlert, colors.warning)}
                                title={t('developer.webhooks.failing', {
                                    count: e.failure_streak,
                                })}
                            />
                        </FormSection>
                    ) : null}
                    <FormSection title={t('developer.webhooks.events')}>
                        {e.event_types.map((x) => (
                            <FormItem key={x} title={x} />
                        ))}
                    </FormSection>
                    <FormSection>
                        {!locked ? (
                            <>
                                <FormItem
                                    testID="webhook-edit"
                                    leading={icon(Pencil)}
                                    title={t('developer.webhooks.edit')}
                                    onPress={() => setEditing(true)}
                                />
                                <FormItem
                                    testID="webhook-toggle"
                                    leading={icon(Power)}
                                    title={
                                        e.active && !e.disabled_at
                                            ? t('developer.webhooks.disable')
                                            : t('developer.webhooks.enable')
                                    }
                                    trailing={spinner(update.isPending)}
                                    onPress={
                                        update.isPending ? undefined : toggle
                                    }
                                />
                                <FormItem
                                    testID="webhook-test"
                                    leading={icon(Send)}
                                    title={t('developer.webhooks.sendTest')}
                                    trailing={spinner(test.isPending)}
                                    onPress={
                                        test.isPending
                                            ? undefined
                                            : () =>
                                                  test.mutate(undefined, {
                                                      onSuccess: () =>
                                                          toast.show(
                                                              t(
                                                                  'developer.webhooks.testQueued',
                                                              ),
                                                              'success',
                                                          ),
                                                      onError,
                                                  })
                                    }
                                />
                                <FormItem
                                    testID="webhook-rotate"
                                    leading={icon(RefreshCw)}
                                    title={t('developer.webhooks.rotate')}
                                    onPress={() => setRotating(true)}
                                />
                            </>
                        ) : null}
                        <FormItem
                            testID="webhook-delete"
                            leading={icon(Trash2, colors.danger)}
                            title={t('developer.webhooks.delete')}
                            tone="destructive"
                            trailing={spinner(remove.isPending, colors.danger)}
                            onPress={
                                remove.isPending ? undefined : confirmDelete
                            }
                        />
                    </FormSection>
                    {filtered || items.length || !deliveries.isSuccess ? (
                        <>
                            <FormSection
                                title={t('developer.deliveries.status')}
                            >
                                <FormPicker<DeliveryStatus | 'all'>
                                    testID="delivery-status"
                                    label={t('developer.deliveries.status')}
                                    value={status}
                                    onChange={setStatus}
                                    options={[
                                        {
                                            value: 'all',
                                            label: t(
                                                'developer.deliveries.all',
                                            ),
                                        },
                                        ...STATUSES.map((s) => ({
                                            value: s,
                                            label: t(
                                                `developer.deliveries.statuses.${s}`,
                                            ),
                                        })),
                                    ]}
                                />
                            </FormSection>
                            <FormSection
                                title={t('developer.deliveries.title')}
                            >
                                {deliveries.isPending ? (
                                    <FormItem
                                        title={t('common.loading')}
                                        trailing={spinner(true)}
                                    />
                                ) : deliveries.isError ? (
                                    <FormItem
                                        title={errorMessage(
                                            t,
                                            deliveries.error,
                                        )}
                                        subtitle={t('common.retry')}
                                        tone="destructive"
                                        onPress={() =>
                                            void deliveries.refetch()
                                        }
                                    />
                                ) : items.length === 0 ? (
                                    <FormItem
                                        title={t('developer.deliveries.empty')}
                                    />
                                ) : (
                                    items.map((d) => (
                                        <FormItem
                                            key={d.id}
                                            testID={`delivery-${d.id}`}
                                            title={d.event_type}
                                            subtitle={[
                                                when(
                                                    d.last_attempt_at ??
                                                        d.created_at,
                                                ),
                                                t(
                                                    'developer.deliveries.attempts',
                                                    {
                                                        count: d.attempts,
                                                    },
                                                ),
                                                d.last_status_code
                                                    ? `HTTP ${d.last_status_code}`
                                                    : null,
                                                d.last_duration_ms != null
                                                    ? t(
                                                          'developer.deliveries.duration',
                                                          {
                                                              ms: d.last_duration_ms,
                                                          },
                                                      )
                                                    : null,
                                            ]
                                                .filter(Boolean)
                                                .join(' · ')}
                                            trailing={t(
                                                `developer.deliveries.statuses.${d.status}`,
                                            )}
                                            onPress={() => setOpen(d)}
                                        />
                                    ))
                                )}
                                {deliveries.hasNextPage ? (
                                    <FormItem
                                        testID="deliveries-more"
                                        title={t(
                                            'developer.deliveries.loadMore',
                                        )}
                                        tone="accent"
                                        trailing={spinner(
                                            deliveries.isFetchingNextPage,
                                        )}
                                        onPress={() =>
                                            void deliveries.fetchNextPage()
                                        }
                                    />
                                ) : null}
                            </FormSection>
                        </>
                    ) : null}
                </Form>
            </View>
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
            <DeliverySheet
                delivery={open}
                endpointId={e.id}
                canRedeliver={!locked}
                onClose={() => setOpen(null)}
            />
        </>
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
    const [grace, setGrace] = useState(24);
    const rotate = useRotateSecret(id);
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('developer.webhooks.rotateTitle')}
            subtitle={t('developer.webhooks.rotateBody')}
            error={rotate.isError ? errorMessage(t, rotate.error) : null}
            footer={
                <SheetButton
                    label={t('developer.webhooks.rotate')}
                    loading={rotate.isPending}
                    testID="webhook-rotate-confirm"
                    onPress={() =>
                        rotate.mutate(grace, {
                            onSuccess: (d) => onRotated(d.secret),
                        })
                    }
                />
            }
        >
            <SheetSection title={t('developer.webhooks.grace')}>
                {GRACE.map((g) => (
                    <SheetRow
                        key={g.hours}
                        testID={`grace-${g.hours}`}
                        title={t(g.label)}
                        checked={grace === g.hours}
                        onPress={() => setGrace(g.hours)}
                    />
                ))}
            </SheetSection>
        </NativeSheet>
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
    const { colors } = useTheme();
    const redeliver = useRedeliver(endpointId);
    return (
        <NativeSheet
            visible={d !== null}
            onClose={onClose}
            size="half"
            title={t('developer.deliveries.detailTitle')}
            testID="delivery-sheet"
            error={redeliver.isError ? errorMessage(t, redeliver.error) : null}
        >
            {d ? (
                <>
                    <SheetSection>
                        <SheetInfo
                            label={t('developer.deliveries.event')}
                            value={d.event_type}
                        />
                        <SheetInfo
                            label={t('developer.deliveries.eventId')}
                            value={d.event_id}
                        />
                        <SheetInfo
                            label={t('developer.deliveries.status')}
                            value={`${t(`developer.deliveries.statuses.${d.status}`)} · ${t(
                                'developer.deliveries.attempts',
                                { count: d.attempts },
                            )}`}
                        />
                        <SheetInfo
                            label={t('developer.deliveries.statusCode')}
                            value={
                                d.last_status_code
                                    ? String(d.last_status_code)
                                    : t('developer.deliveries.noResponse')
                            }
                        />
                        {d.last_duration_ms != null ? (
                            <SheetInfo
                                label={t('developer.deliveries.latency')}
                                value={t('developer.deliveries.duration', {
                                    ms: d.last_duration_ms,
                                })}
                            />
                        ) : null}
                        <SheetInfo
                            label={t('developer.deliveries.created')}
                            value={when(d.created_at)}
                        />
                        {d.last_attempt_at ? (
                            <SheetInfo
                                label={t('developer.deliveries.lastAttempt')}
                                value={when(d.last_attempt_at)}
                            />
                        ) : null}
                        {d.next_attempt_at ? (
                            <SheetInfo
                                label={t('developer.deliveries.nextTry')}
                                value={when(d.next_attempt_at)}
                            />
                        ) : null}
                        {d.last_error ? (
                            <SheetInfo
                                label={t('developer.deliveries.error')}
                                value={d.last_error}
                            />
                        ) : null}
                    </SheetSection>
                    <SheetSection
                        title={t('developer.deliveries.response')}
                        padded
                    >
                        {d.last_response_body ? (
                            <Text
                                selectable
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    {
                                        color: colors.text,
                                        fontFamily: 'monospace',
                                    },
                                ]}
                            >
                                {d.last_response_body}
                            </Text>
                        ) : null}
                    </SheetSection>
                    {canRedeliver &&
                    d.status !== 'pending' &&
                    d.status !== 'delivering' ? (
                        <SheetButton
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
                                })
                            }
                        />
                    ) : null}
                </>
            ) : null}
        </NativeSheet>
    );
}
