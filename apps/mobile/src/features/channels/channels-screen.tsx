import { Phone, Star } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Badge,
    Banner,
    Card,
    EmptyState,
    ErrorState,
    LoadingState,
    OfflineBanner,
    Screen,
    Text,
} from '@/ui';

import {
    groupNumbers,
    qualityOf,
    qualityTone,
    tierOf,
    usePhoneNumbers,
    useWhatsAppAccounts,
    type PhoneNumber,
    type WhatsAppAccount,
} from './api';

/**
 * Read-only phone numbers and their WhatsApp accounts: quality, messaging
 * limit, throughput, the default number and the account's health.
 * Connecting and changing happens in the web panel.
 */
export function ChannelsScreen() {
    const { t } = useI18n();
    const numbers = usePhoneNumbers();
    const accounts = useWhatsAppAccounts();
    const { spacing, colors } = useTheme();
    const { split } = useLayout();
    const loading = numbers.isPending || accounts.isPending;
    const error = numbers.error ?? accounts.error;
    const refresh = () => {
        void numbers.refetch();
        void accounts.refetch();
    };
    let body;
    if (loading) body = <LoadingState />;
    else if (error && !numbers.data)
        body = <ErrorState body={errorMessage(t, error)} onRetry={refresh} />;
    else {
        const groups = groupNumbers(accounts.data ?? [], numbers.data ?? []);
        body =
            groups.length === 0 ? (
                <EmptyState icon={Phone} title={t('channels.empty')} />
            ) : (
                <View style={{ gap: spacing.lg }}>
                    {groups.map((g) => (
                        <View
                            key={g.account?.id ?? 'other'}
                            style={{ gap: spacing.sm }}
                        >
                            {g.account ? (
                                <AccountHeader account={g.account} />
                            ) : (
                                <Text variant="overline" color="textMuted">
                                    {t('channels.other')}
                                </Text>
                            )}
                            <View
                                style={{
                                    flexDirection: split ? 'row' : 'column',
                                    flexWrap: 'wrap',
                                    gap: spacing.sm,
                                }}
                            >
                                {g.numbers.map((n) => (
                                    <NumberCard key={n.id} n={n} wide={split} />
                                ))}
                            </View>
                        </View>
                    ))}
                </View>
            );
    }
    return (
        <Screen
            testID="channels-screen"
            title={t('channels.title')}
            scroll={false}
        >
            <OfflineBanner />
            <ScrollView
                contentContainerStyle={{
                    padding: spacing.lg,
                    gap: spacing.lg,
                    paddingBottom: spacing.xxl,
                    flexGrow: 1,
                }}
                refreshControl={
                    <RefreshControl
                        refreshing={
                            numbers.isRefetching || accounts.isRefetching
                        }
                        onRefresh={refresh}
                        tintColor={colors.primary}
                    />
                }
            >
                <Text variant="caption" color="textMuted">
                    {t('channels.readOnly')}
                </Text>
                {body}
            </ScrollView>
        </Screen>
    );
}

function AccountHeader({ account: a }: { account: WhatsAppAccount }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const lines = [
        t(`channels.account.method.${a.connection_method}`),
        a.last_synced_at
            ? t('channels.account.synced', {
                  when: formatWhen(a.last_synced_at, intl),
              })
            : t('channels.account.never'),
    ];
    const token = a.token.expires_at
        ? t('channels.account.tokenExpires', {
              when: formatWhen(a.token.expires_at, intl),
          })
        : a.token.type
          ? t('channels.account.tokenNever')
          : '';
    if (token) lines.push(token);
    return (
        <View testID={`account-${a.id}`} style={{ gap: spacing.xs }}>
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>
                    {a.name}
                </Text>
                <Badge
                    tone={
                        a.status === 'active'
                            ? 'success'
                            : a.status === 'error'
                              ? 'danger'
                              : 'neutral'
                    }
                    label={t(`channels.account.status.${a.status}`)}
                />
            </View>
            <Text variant="caption" color="textMuted">
                {lines.join(' · ')}
            </Text>
            {a.status !== 'active' && a.last_error ? (
                <Banner tone="danger" title={a.last_error} />
            ) : null}
            {a.token.warning ? (
                <Banner tone="warning" title={a.token.warning} />
            ) : null}
        </View>
    );
}

function NumberCard({ n, wide }: { n: PhoneNumber; wide: boolean }) {
    const { t, intl } = useI18n();
    const { spacing, colors } = useTheme();
    const q = qualityOf(n.quality_rating);
    const tier = tierOf(n.messaging_limit);
    const limit =
        tier === null
            ? t('channels.unlimited')
            : tier
              ? t('channels.limitValue', { tier })
              : t('channels.unknown');
    return (
        <Card
            testID={`number-${n.id}`}
            style={wide ? { flexBasis: '48%', flexGrow: 1 } : undefined}
        >
            <View
                style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                }}
            >
                <Phone color={colors.primary} size={18} />
                <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                        {n.display_phone_number}
                    </Text>
                    <Text variant="caption" color="textMuted" numberOfLines={1}>
                        {n.verified_name}
                    </Text>
                </View>
                {n.is_default ? (
                    <View
                        accessible
                        accessibilityLabel={t('channels.default')}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                        }}
                    >
                        <Star
                            color={colors.warning}
                            size={14}
                            fill={colors.warning}
                        />
                        <Text variant="caption">{t('channels.default')}</Text>
                    </View>
                ) : null}
            </View>
            <Fact
                label={t('channels.quality.label')}
                value={
                    <Badge
                        tone={qualityTone(q)}
                        label={t(`channels.quality.${q}`)}
                    />
                }
            />
            <Fact label={t('channels.limit')} value={<Text>{limit}</Text>} />
            {n.throughput_mps ? (
                <Fact
                    label={t('channels.throughput')}
                    value={
                        <Text>
                            {t('channels.throughputValue', {
                                mps: n.throughput_mps,
                            })}
                        </Text>
                    }
                />
            ) : null}
            {n.signals_checked_at ? (
                <Text variant="caption" color="textMuted">
                    {t('channels.checked', {
                        when: formatWhen(n.signals_checked_at, intl),
                    })}
                </Text>
            ) : null}
        </Card>
    );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
    const { spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 28,
            }}
        >
            <Text color="textMuted" style={{ width: 120 }}>
                {label}
            </Text>
            <View style={{ flex: 1, alignItems: 'flex-start' }}>{value}</View>
        </View>
    );
}
