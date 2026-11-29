import { useRouter } from 'expo-router';
import {
    BarChart3,
    CirclePause,
    CirclePlay,
    Megaphone,
    Play,
    Trash2,
    XCircle,
    type LucideIcon,
} from 'lucide-react-native';
import { useMemo } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan, useMe, useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { planReadOnly } from '@/features/gates/gates';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useRealtimeState } from '@/realtime/realtime';
import {
    Badge,
    Banner,
    Button,
    EmptyState,
    ErrorState,
    Kpi,
    KpiGrid,
    ListRow,
    LoadingState,
    Section,
    StackedBar,
    Text,
    useToast,
} from '@/ui';

import {
    useCampaign,
    useCampaignAction,
    useCampaignsLive,
    useFailedRecipients,
    useGroups,
    usePhoneNumbers,
    useSegments,
} from './api';
import {
    allowedActions,
    count,
    formatEta,
    isActive,
    progressOf,
    statusTone,
    type Campaign,
    type CampaignAction,
} from './model';

const ACTION_ICON: Record<CampaignAction, LucideIcon> = {
    start: Play,
    pause: CirclePause,
    resume: CirclePlay,
    cancel: XCircle,
    delete: Trash2,
};

export function NoCampaignSelected() {
    const { t } = useI18n();
    return <EmptyState icon={Megaphone} title={t('campaigns.selectOne')} />;
}

/** A campaign's live progress, controls, details and failed recipients. */
export function CampaignDetail({
    id,
    onDeleted,
}: {
    id: string;
    onDeleted?: () => void;
}) {
    const { t, intl } = useI18n();
    const { spacing, colors } = useTheme();
    const router = useRouter();
    const toast = useToast();
    const can = useCan();
    const me = useMe();
    const readOnly = planReadOnly(me.data);
    const q = useCampaign(id);
    useCampaignsLive(id);
    const rt = useRealtimeState();
    const action = useCampaignAction(id);
    const c = q.data;

    if (!c) {
        if (q.isError)
            return (
                <ErrorState
                    body={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            );
        return <LoadingState />;
    }

    const p = progressOf(c);
    const actions = allowedActions(c.status, can, readOnly);
    const run = (a: CampaignAction) =>
        action.mutate(a === 'start' ? { action: 'start' } : { action: a }, {
            onSuccess: () => {
                toast.show(t(`campaigns.done.${a}`), 'success');
                if (a === 'delete') onDeleted?.();
            },
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
        });
    const ask = (a: CampaignAction) => {
        if (a === 'pause' || a === 'resume') return run(a);
        const k =
            a === 'start' ? 'start' : a === 'cancel' ? 'cancel' : 'delete';
        Alert.alert(
            t(`campaigns.confirm.${k}Title`),
            t(`campaigns.confirm.${k}Body`, {
                count: count(c.total_recipients, intl),
            }),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t(`campaigns.actions.${a}`),
                    style: a === 'start' ? 'default' : 'destructive',
                    onPress: () => run(a),
                },
            ],
        );
    };
    const eta = formatEta(c.eta_seconds, {
        h: t('campaigns.units.h'),
        min: t('campaigns.units.min'),
        s: t('campaigns.units.s'),
    });

    return (
        <ScrollView
            testID="campaign-detail"
            contentContainerStyle={{ paddingBottom: spacing.xxl }}
        >
            <View
                style={{
                    paddingHorizontal: spacing.lg,
                    paddingTop: spacing.md,
                    gap: spacing.sm,
                }}
            >
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        flexWrap: 'wrap',
                    }}
                >
                    <Text variant="heading" style={{ flexShrink: 1 }}>
                        {c.name}
                    </Text>
                    <Badge
                        tone={statusTone(c.status)}
                        label={t(`campaigns.status.${c.status}`)}
                    />
                    {isActive(c.status) && rt === 'connected' ? (
                        <Badge tone="ai" label={t('campaigns.live')} />
                    ) : null}
                </View>
                <PauseInfo campaign={c} />
                {c.status === 'scheduled' && c.scheduled_at ? (
                    <Text color="textMuted">
                        {t('campaigns.scheduledFor', {
                            when: formatWhen(c.scheduled_at, intl),
                        })}
                    </Text>
                ) : null}
                {c.last_error ? (
                    <Banner
                        tone="danger"
                        title={t('campaigns.lastError', {
                            error: c.last_error,
                        })}
                    />
                ) : null}
                {readOnly &&
                (c.status === 'draft' || c.status.startsWith('paused')) ? (
                    <Banner tone="warning" title={t('campaigns.readOnly')} />
                ) : null}
                {actions.length > 0 ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                        }}
                    >
                        {actions.map((a) => (
                            <Button
                                key={a}
                                testID={`campaign-${a}`}
                                label={t(`campaigns.actions.${a}`)}
                                icon={ACTION_ICON[a]}
                                variant={
                                    a === 'start' || a === 'resume'
                                        ? 'primary'
                                        : a === 'pause'
                                          ? 'secondary'
                                          : 'ghost'
                                }
                                loading={
                                    action.isPending &&
                                    action.variables?.action === a
                                }
                                disabled={action.isPending}
                                onPress={() => ask(a)}
                            />
                        ))}
                    </View>
                ) : null}
            </View>

            {c.status !== 'draft' ? (
                <Section title={t('campaigns.progress')}>
                    <View style={{ padding: spacing.md, gap: spacing.md }}>
                        <StackedBar
                            testID="campaign-progress"
                            label={t('campaigns.progress')}
                            total={Math.max(p.total, 1)}
                            segments={[
                                {
                                    label: t('campaigns.stats.read'),
                                    value: p.read,
                                    tone: 'success',
                                },
                                {
                                    label: t('campaigns.stats.delivered'),
                                    value: Math.max(0, p.delivered - p.read),
                                    tone: 'primary',
                                },
                                {
                                    label: t('campaigns.stats.sent'),
                                    value: Math.max(0, p.sent - p.delivered),
                                    tone: 'ai',
                                },
                                {
                                    label: t('campaigns.stats.failed'),
                                    value: p.failed,
                                    tone: 'danger',
                                },
                                {
                                    label: t('campaigns.stats.skipped'),
                                    value: p.skipped,
                                    tone: 'textMuted',
                                },
                            ]}
                        />
                        {isActive(c.status) && (eta || c.send_rate) ? (
                            <Text variant="caption" color="textMuted">
                                {[
                                    eta
                                        ? t('campaigns.eta', { time: eta })
                                        : null,
                                    c.send_rate
                                        ? t('campaigns.rate', {
                                              rate: new Intl.NumberFormat(
                                                  intl,
                                                  {
                                                      maximumFractionDigits: 1,
                                                  },
                                              ).format(c.send_rate),
                                          })
                                        : null,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </Text>
                        ) : null}
                        <KpiGrid>
                            <Kpi
                                testID="kpi-total"
                                label={t('campaigns.stats.total')}
                                value={count(p.total, intl)}
                            />
                            <Kpi
                                testID="kpi-sent"
                                label={t('campaigns.stats.sent')}
                                value={count(p.sent, intl)}
                            />
                            <Kpi
                                label={t('campaigns.stats.delivered')}
                                value={count(p.delivered, intl)}
                                tone="primary"
                            />
                            <Kpi
                                label={t('campaigns.stats.read')}
                                value={count(p.read, intl)}
                                tone="success"
                            />
                            <Kpi
                                label={t('campaigns.stats.failed')}
                                value={count(p.failed, intl)}
                                tone={p.failed ? 'danger' : 'text'}
                            />
                            <Kpi
                                label={t('campaigns.stats.pending')}
                                value={count(p.pending, intl)}
                            />
                        </KpiGrid>
                    </View>
                    <ListRow
                        testID="campaign-analytics"
                        title={t('campaigns.showAnalytics')}
                        leading={<BarChart3 size={20} color={colors.primary} />}
                        chevron
                        onPress={() =>
                            router.push(`/analytics?campaign=${c.id}` as never)
                        }
                    />
                </Section>
            ) : null}

            <CampaignFacts campaign={c} />

            {c.status !== 'draft' ? <FailedRecipients id={c.id} /> : null}
        </ScrollView>
    );
}

function PauseInfo({ campaign: c }: { campaign: Campaign }) {
    const { t, intl } = useI18n();
    if (c.status !== 'paused' && c.status !== 'paused_limit') return null;
    const r = c.paused_reason ?? '';
    const known = ['manual', 'messaging_limit', 'offer_expired'];
    const text = known.includes(r)
        ? t(`campaigns.pausedReason.${r}` as MessageKey)
        : r
          ? t('campaigns.pausedReason.other', { reason: r })
          : null;
    return (
        <View style={{ gap: 2 }}>
            {text ? <Text color="textMuted">{text}</Text> : null}
            {c.resume_at ? (
                <Text variant="caption" color="textMuted">
                    {t('campaigns.resumesAt', {
                        when: formatWhen(c.resume_at, intl),
                    })}
                </Text>
            ) : null}
        </View>
    );
}

function CampaignFacts({ campaign: c }: { campaign: Campaign }) {
    const { t, intl } = useI18n();
    const numbers = usePhoneNumbers();
    const a = c.audience;
    const tags = useTags();
    const groups = useGroups(Boolean(a.group_id));
    const segments = useSegments(Boolean(a.segment_id));
    const number = numbers.data?.find((n) => n.id === c.phone_number_id);
    const audience = useMemo(() => {
        if (a.all) return t('campaigns.audienceAll');
        if (a.tag_id)
            return `${t('campaigns.audienceTag')}: ${tags.data?.find((x) => x.id === a.tag_id)?.name ?? '…'}`;
        if (a.group_id)
            return `${t('campaigns.audienceGroup')}: ${groups.data?.find((x) => x.id === a.group_id)?.name ?? '…'}`;
        if (a.segment_id)
            return `${t('campaigns.audienceSegment')}: ${segments.data?.find((x) => x.id === a.segment_id)?.name ?? '…'}`;
        if (a.contact_ids)
            return `${t('campaigns.audienceContacts')} (${count(a.contact_ids.length, intl)})`;
        if (a.previous_campaign) return t('campaigns.audiencePrevious');
        return '–';
    }, [a, t, intl, tags.data, groups.data, segments.data]);
    const rows: [string, string][] = [
        [
            t('campaigns.template'),
            `${c.template_name} (${c.template_language})`,
        ],
        [
            t('campaigns.number'),
            number
                ? `${number.verified_name || number.account_name} · ${number.display_phone_number}`
                : '…',
        ],
        [t('campaigns.audience'), audience],
        [t('campaigns.createdAt'), formatWhen(c.created_at, intl)],
    ];
    if (c.started_at)
        rows.push([t('campaigns.startedAt'), formatWhen(c.started_at, intl)]);
    if (c.finished_at)
        rows.push([t('campaigns.finishedAt'), formatWhen(c.finished_at, intl)]);
    return (
        <Section title={t('campaigns.details')}>
            {rows.map(([k, v]) => (
                <ListRow key={k} title={v} subtitle={k} />
            ))}
        </Section>
    );
}

function FailedRecipients({ id }: { id: string }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const q = useFailedRecipients(id);
    const rows = q.data?.pages.flatMap((p) => p.data) ?? [];
    const total = q.data?.pages[0]?.meta.total;
    return (
        <Section
            title={`${t('campaigns.failedTitle')}${typeof total === 'number' ? ` (${total})` : ''}`}
        >
            {q.isPending ? (
                <View style={{ padding: spacing.md }}>
                    <Text color="textMuted">{t('common.loading')}</Text>
                </View>
            ) : q.isError ? (
                <View style={{ padding: spacing.md }}>
                    <Text color="danger">{errorMessage(t, q.error)}</Text>
                </View>
            ) : rows.length === 0 ? (
                <View style={{ padding: spacing.md }} testID="failed-empty">
                    <Text color="textMuted">{t('campaigns.failedEmpty')}</Text>
                </View>
            ) : (
                rows.map((r) => {
                    const cls = r.unreached_class || r.failure_class || '';
                    const reason = [
                        'temporary',
                        'rejected_by_meta',
                        'ecosystem_limit',
                        'undeliverable',
                        'permanent',
                        'never_sent',
                        'user_stopped_marketing',
                        'blocked_by_consent',
                        'cancelled',
                    ].includes(cls)
                        ? t(`campaigns.failedReason.${cls}` as MessageKey)
                        : t('campaigns.failedReason.unknown');
                    const err = [r.error_code, r.error_title]
                        .filter(Boolean)
                        .join(' · ');
                    return (
                        <ListRow
                            key={r.id}
                            testID={`failed-${r.id}`}
                            title={r.name || r.phone}
                            subtitle={[r.name ? r.phone : null, reason, err]
                                .filter(Boolean)
                                .join(' · ')}
                        />
                    );
                })
            )}
            {q.hasNextPage ? (
                <View style={{ padding: spacing.sm }}>
                    <Button
                        variant="ghost"
                        label={t('library.loadMore')}
                        loading={q.isFetchingNextPage}
                        onPress={() => void q.fetchNextPage()}
                    />
                </View>
            ) : null}
        </Section>
    );
}
