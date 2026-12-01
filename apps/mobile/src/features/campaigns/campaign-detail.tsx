import { RNHostView } from '@expo/ui';
import { Stack, useRouter } from 'expo-router';
import {
    BarChart3,
    CirclePause,
    CirclePlay,
    Ellipsis,
    Megaphone,
    Play,
    Trash2,
    TriangleAlert,
    XCircle,
    type LucideIcon,
} from 'lucide-react-native';
import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useRealtimeState } from '@/realtime/realtime';
import { Kpi, KpiGrid, StackedBar } from '@/ui/charts';
import {
    ActionMenu,
    Form,
    FormItem,
    FormSection,
    MAX_FONT_SCALE,
    StateView,
    systemType,
} from '@/ui/kit';

import {
    useCampaign,
    useCampaignsLive,
    useFailedRecipients,
    useGroups,
    usePhoneNumbers,
    useSegments,
} from './api';
import { useCampaignControls } from './controls';
import {
    count,
    formatEta,
    isActive,
    progressOf,
    statusTone,
    type Campaign,
    type CampaignAction,
} from './model';
import { Notice, StatusPill } from './pills';

const ACTION_ICON: Record<CampaignAction, LucideIcon> = {
    start: Play,
    pause: CirclePause,
    resume: CirclePlay,
    cancel: XCircle,
    delete: Trash2,
};

export function NoCampaignSelected() {
    const { t } = useI18n();
    return (
        <StateView
            kind="empty"
            icon={Megaphone}
            title={t('campaigns.selectOne')}
        />
    );
}

/**
 * A campaign's live progress, controls, details and failed recipients as
 * a native grouped list. `header` (phones) also puts the controls in the
 * native header's menu.
 */
export function CampaignDetail({
    id,
    onDeleted,
    header,
}: {
    id: string;
    onDeleted?: () => void;
    header?: boolean;
}) {
    const { t } = useI18n();
    const q = useCampaign(id);
    useCampaignsLive(id);
    const c = q.data;
    if (!c) {
        if (q.isError)
            return (
                <StateView
                    kind="error"
                    body={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
            );
        return <StateView kind="loading" />;
    }
    return <Loaded campaign={c} onDeleted={onDeleted} header={header} />;
}

function Loaded({
    campaign: c,
    onDeleted,
    header,
}: {
    campaign: Campaign;
    onDeleted?: () => void;
    header?: boolean;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const router = useRouter();
    const rt = useRealtimeState();
    const controls = useCampaignControls(c, onDeleted);
    const p = progressOf(c);
    const eta = formatEta(c.eta_seconds, {
        h: t('campaigns.units.h'),
        min: t('campaigns.units.min'),
        s: t('campaigns.units.s'),
    });
    const icon = (I: LucideIcon, color = colors.primary) => (
        <I color={color} size={20} />
    );
    const status = t(`campaigns.status.${c.status}`);

    return (
        <>
            {header ? (
                <Stack.Screen
                    options={{
                        title: c.name,
                        headerRight: controls.menu.length
                            ? () => (
                                  <ActionMenu
                                      testID="campaign-menu"
                                      label={t('campaigns.more')}
                                      title={c.name}
                                      items={controls.menu}
                                      onSelect={controls.select}
                                  >
                                      <Ellipsis
                                          color={colors.primary}
                                          size={22}
                                      />
                                  </ActionMenu>
                              )
                            : undefined,
                    }}
                />
            ) : null}
            <View testID="campaign-detail" style={{ flex: 1 }}>
                <Form>
                    <FormSection>
                        <RNHostView matchContents>
                            <View
                                style={{ gap: spacing.sm, paddingVertical: 4 }}
                            >
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: spacing.sm,
                                    }}
                                >
                                    <Text
                                        role="heading"
                                        selectable
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.title,
                                            {
                                                color: colors.text,
                                                flexShrink: 1,
                                            },
                                        ]}
                                    >
                                        {c.name}
                                    </Text>
                                    <StatusPill
                                        tone={statusTone(c.status)}
                                        label={status}
                                    />
                                    {isActive(c.status) &&
                                    rt === 'connected' ? (
                                        <StatusPill
                                            tone="ai"
                                            label={t('campaigns.live')}
                                        />
                                    ) : null}
                                </View>
                                <PauseInfo campaign={c} />
                                {c.status === 'scheduled' && c.scheduled_at ? (
                                    <Muted>
                                        {t('campaigns.scheduledFor', {
                                            when: formatWhen(
                                                c.scheduled_at,
                                                intl,
                                            ),
                                        })}
                                    </Muted>
                                ) : null}
                                {c.last_error ? (
                                    <Notice
                                        tone="danger"
                                        icon={TriangleAlert}
                                        title={t('campaigns.lastError', {
                                            error: c.last_error,
                                        })}
                                    />
                                ) : null}
                                {controls.readOnly &&
                                (c.status === 'draft' ||
                                    c.status.startsWith('paused')) ? (
                                    <Notice
                                        tone="warning"
                                        title={t('campaigns.readOnly')}
                                    />
                                ) : null}
                            </View>
                        </RNHostView>
                    </FormSection>

                    {controls.actions.length > 0 ? (
                        <FormSection title={t('campaigns.controls')}>
                            {controls.actions.map((a) => (
                                <FormItem
                                    key={a}
                                    testID={`campaign-${a}`}
                                    title={
                                        controls.pending === a
                                            ? `${t(`campaigns.actions.${a}`)}…`
                                            : t(`campaigns.actions.${a}`)
                                    }
                                    leading={icon(
                                        ACTION_ICON[a],
                                        a === 'cancel' || a === 'delete'
                                            ? colors.danger
                                            : colors.primary,
                                    )}
                                    tone={
                                        a === 'cancel' || a === 'delete'
                                            ? 'destructive'
                                            : 'accent'
                                    }
                                    onPress={
                                        controls.busy
                                            ? undefined
                                            : () => controls.ask(a)
                                    }
                                />
                            ))}
                        </FormSection>
                    ) : null}

                    {c.status !== 'draft' ? (
                        <FormSection
                            title={t('campaigns.progress')}
                            footer={
                                isActive(c.status) && (eta || c.send_rate)
                                    ? [
                                          eta
                                              ? t('campaigns.eta', {
                                                    time: eta,
                                                })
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
                                          .join(' · ')
                                    : undefined
                            }
                        >
                            <RNHostView matchContents>
                                <View
                                    style={{
                                        gap: spacing.md,
                                        paddingVertical: spacing.xs,
                                    }}
                                >
                                    <StackedBar
                                        testID="campaign-progress"
                                        label={t('campaigns.progress')}
                                        total={Math.max(p.total, 1)}
                                        segments={[
                                            {
                                                label: t(
                                                    'campaigns.stats.read',
                                                ),
                                                value: p.read,
                                                tone: 'success',
                                            },
                                            {
                                                label: t(
                                                    'campaigns.stats.delivered',
                                                ),
                                                value: Math.max(
                                                    0,
                                                    p.delivered - p.read,
                                                ),
                                                tone: 'primary',
                                            },
                                            {
                                                label: t(
                                                    'campaigns.stats.sent',
                                                ),
                                                value: Math.max(
                                                    0,
                                                    p.sent - p.delivered,
                                                ),
                                                tone: 'ai',
                                            },
                                            {
                                                label: t(
                                                    'campaigns.stats.failed',
                                                ),
                                                value: p.failed,
                                                tone: 'danger',
                                            },
                                            {
                                                label: t(
                                                    'campaigns.stats.skipped',
                                                ),
                                                value: p.skipped,
                                                tone: 'textMuted',
                                            },
                                        ]}
                                    />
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
                                            label={t(
                                                'campaigns.stats.delivered',
                                            )}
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
                            </RNHostView>
                            <FormItem
                                testID="campaign-analytics"
                                title={t('campaigns.showAnalytics')}
                                leading={icon(BarChart3)}
                                chevron
                                onPress={() =>
                                    router.push(
                                        `/analytics?campaign=${c.id}` as never,
                                    )
                                }
                            />
                        </FormSection>
                    ) : null}

                    <CampaignFacts campaign={c} />

                    {c.status !== 'draft' ? (
                        <FailedRecipients id={c.id} />
                    ) : null}
                </Form>
            </View>
        </>
    );
}

function Muted({ children }: { children: string }) {
    const { colors } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.subhead, { color: colors.textMuted }]}
        >
            {children}
        </Text>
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
            {text ? <Muted>{text}</Muted> : null}
            {c.resume_at ? (
                <Muted>
                    {t('campaigns.resumesAt', {
                        when: formatWhen(c.resume_at, intl),
                    })}
                </Muted>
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
        <FormSection title={t('campaigns.details')}>
            {rows.map(([k, v]) => (
                <FormItem key={k} title={v} subtitle={k} />
            ))}
        </FormSection>
    );
}

const FAILED_CLASSES = [
    'temporary',
    'rejected_by_meta',
    'ecosystem_limit',
    'undeliverable',
    'permanent',
    'never_sent',
    'user_stopped_marketing',
    'blocked_by_consent',
    'cancelled',
];

function FailedRecipients({ id }: { id: string }) {
    const { t } = useI18n();
    const q = useFailedRecipients(id);
    const rows = q.data?.pages.flatMap((p) => p.data) ?? [];
    const total = q.data?.pages[0]?.meta.total;
    return (
        <FormSection
            title={`${t('campaigns.failedTitle')}${typeof total === 'number' ? ` (${total})` : ''}`}
        >
            {q.isPending ? (
                <FormItem title={t('common.loading')} />
            ) : q.isError ? (
                <FormItem
                    title={errorMessage(t, q.error)}
                    tone="destructive"
                    onPress={() => void q.refetch()}
                />
            ) : rows.length === 0 ? (
                <FormItem
                    testID="failed-empty"
                    title={t('campaigns.failedEmpty')}
                />
            ) : (
                rows.map((r) => {
                    const cls = r.unreached_class || r.failure_class || '';
                    const reason = FAILED_CLASSES.includes(cls)
                        ? t(`campaigns.failedReason.${cls}` as MessageKey)
                        : t('campaigns.failedReason.unknown');
                    const err = [r.error_code, r.error_title]
                        .filter(Boolean)
                        .join(' · ');
                    return (
                        <FormItem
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
                <FormItem
                    testID="failed-more"
                    title={
                        q.isFetchingNextPage
                            ? t('common.loading')
                            : t('library.loadMore')
                    }
                    tone="accent"
                    onPress={
                        q.isFetchingNextPage
                            ? undefined
                            : () => void q.fetchNextPage()
                    }
                />
            ) : null}
        </FormSection>
    );
}
