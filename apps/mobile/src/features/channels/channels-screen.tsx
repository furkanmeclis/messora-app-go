import { Stack } from 'expo-router';
import {
    AlertTriangle,
    BadgeCheck,
    Phone,
    RefreshCw,
    Star,
} from 'lucide-react-native';
import { Fragment } from 'react';
import { Platform, Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    HeaderButton,
    MAX_FONT_SCALE,
    StateView,
    systemType,
} from '@/ui/kit';

import {
    groupNumbers,
    qualityOf,
    qualityTone,
    tierOf,
    usePhoneNumbers,
    useWhatsAppAccounts,
    type PhoneNumber,
    type Tone,
    type WhatsAppAccount,
} from './api';

/** A small coloured status dot for a row's leading slot. */
function Dot({ tone }: { tone: Tone }) {
    const { colors } = useTheme();
    const color =
        tone === 'success'
            ? colors.success
            : tone === 'warning'
              ? colors.warning
              : tone === 'danger'
                ? colors.danger
                : colors.textMuted;
    return (
        <View
            style={{
                width: 20,
                alignItems: 'center',
            }}
        >
            <View
                style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: color,
                }}
            />
        </View>
    );
}

/**
 * Read-only phone numbers and their WhatsApp accounts, as a native grouped
 * list: each account's health, then each number's quality, messaging
 * limit, throughput and whether it is the default. Connecting and
 * changing happens in the web panel.
 */
export function ChannelsScreen() {
    const { t } = useI18n();
    const numbers = usePhoneNumbers();
    const accounts = useWhatsAppAccounts();
    const loading = numbers.isPending || accounts.isPending;
    const error = numbers.error ?? accounts.error;
    const refresh = () => {
        void numbers.refetch();
        void accounts.refetch();
    };
    const header = (
        <Stack.Screen
            options={{
                title: t('channels.title'),
                headerLargeTitle: Platform.OS === 'ios',
                headerRight: () => (
                    <HeaderButton
                        testID="channels-refresh"
                        icon={RefreshCw}
                        label={t('channels.refresh')}
                        onPress={refresh}
                    />
                ),
            }}
        />
    );
    if (loading)
        return (
            <>
                {header}
                <StateView kind="loading" />
            </>
        );
    if (error && !numbers.data)
        return (
            <>
                {header}
                <StateView
                    kind="error"
                    body={errorMessage(t, error)}
                    onRetry={refresh}
                />
            </>
        );
    const groups = groupNumbers(accounts.data ?? [], numbers.data ?? []);
    if (groups.length === 0)
        return (
            <>
                {header}
                <StateView
                    kind="empty"
                    icon={Phone}
                    title={t('channels.empty')}
                    body={t('channels.readOnly')}
                />
            </>
        );
    return (
        <>
            {header}
            <Form testID="channels-screen">
                {groups.map((g, i) => (
                    <Fragment key={g.account?.id ?? 'other'}>
                        {g.account ? (
                            <AccountSection
                                account={g.account}
                                footer={
                                    i === 0 ? t('channels.readOnly') : undefined
                                }
                            />
                        ) : null}
                        {g.numbers.map((n) => (
                            <NumberSection
                                key={n.id}
                                n={n}
                                group={
                                    g.account ? undefined : t('channels.other')
                                }
                            />
                        ))}
                    </Fragment>
                ))}
            </Form>
        </>
    );
}

function AccountSection({
    account: a,
    footer,
}: {
    account: WhatsAppAccount;
    footer?: string;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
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
    const tone: Tone =
        a.status === 'active'
            ? 'success'
            : a.status === 'error'
              ? 'danger'
              : 'neutral';
    return (
        <FormSection title={a.name} footer={footer} testID={`account-${a.id}`}>
            <FormItem
                testID={`account-status-${a.id}`}
                title={t(`channels.account.status.${a.status}`)}
                subtitle={lines.join(' · ')}
                leading={<Dot tone={tone} />}
            />
            {a.status !== 'active' && a.last_error ? (
                <FormItem
                    title={a.last_error}
                    tone="destructive"
                    leading={<AlertTriangle color={colors.danger} size={20} />}
                />
            ) : null}
            {a.token.warning ? (
                <FormItem
                    title={a.token.warning}
                    leading={<AlertTriangle color={colors.warning} size={20} />}
                />
            ) : null}
        </FormSection>
    );
}

function NumberSection({ n, group }: { n: PhoneNumber; group?: string }) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const q = qualityOf(n.quality_rating);
    const tier = tierOf(n.messaging_limit);
    const limit =
        tier === null
            ? t('channels.unlimited')
            : tier
              ? t('channels.limitValue', { tier })
              : t('channels.unknown');
    return (
        <FormSection
            title={
                group
                    ? `${group} · ${n.display_phone_number}`
                    : n.display_phone_number
            }
            footer={
                n.signals_checked_at
                    ? t('channels.checked', {
                          when: formatWhen(n.signals_checked_at, intl),
                      })
                    : undefined
            }
            testID={`number-${n.id}`}
        >
            <FormItem
                testID={`number-name-${n.id}`}
                title={n.verified_name || n.display_phone_number}
                subtitle={n.display_phone_number}
                leading={<BadgeCheck color={colors.primary} size={20} />}
                trailing={
                    n.is_default ? (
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
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {t('channels.default')}
                            </Text>
                        </View>
                    ) : undefined
                }
            />
            <FormItem
                title={t('channels.quality.label')}
                leading={<Dot tone={qualityTone(q)} />}
                trailing={t(`channels.quality.${q}`)}
            />
            <FormItem title={t('channels.limit')} trailing={limit} />
            {n.throughput_mps ? (
                <FormItem
                    title={t('channels.throughput')}
                    trailing={t('channels.throughputValue', {
                        mps: n.throughput_mps,
                    })}
                />
            ) : null}
        </FormSection>
    );
}
