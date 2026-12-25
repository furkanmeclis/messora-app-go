import { Stack } from 'expo-router';
import { Building2, Phone, RefreshCw } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { metaProblem } from '@/i18n/meta-texts.gen';
import type { Translate } from '@/i18n/translate';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    BoxRow,
    CellSeparator,
    GroupBox,
    HeaderButton,
    MAX_FONT_SCALE,
    Notice,
    Pill,
    ScrollBody,
    SheetIcon,
    StateView,
    systemType,
    hasLargeTitle,
} from '@/ui/kit';

import {
    groupNumbers,
    nameReview,
    qualityOf,
    qualityTone,
    tierOf,
    usePhoneNumbers,
    useWhatsAppAccounts,
    type PhoneNumber,
    type WhatsAppAccount,
} from './api';

/**
 * Read-only phone numbers and their WhatsApp accounts, each account's
 * health with what Meta reported, then each number's quality, messaging
 * limit, throughput and whether it is the default. Connecting and
 * changing happens in the web panel.
 */
export function ChannelsScreen() {
    const { t } = useI18n();
    const { spacing } = useTheme();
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
                headerLargeTitle: hasLargeTitle(t('channels.title')),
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
                <ScrollBody grouped>
                    <StateView kind="loading" />
                </ScrollBody>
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
            <ScrollBody
                testID="channels-screen"
                grouped
                refreshing={numbers.isRefetching || accounts.isRefetching}
                onRefresh={refresh}
            >
                <OfflineBanner />
                {groups.map((g) => (
                    <View
                        key={g.account?.id ?? 'other'}
                        style={{ gap: spacing.md }}
                    >
                        {g.account ? (
                            <AccountCard account={g.account} />
                        ) : (
                            <Muted>{t('channels.other')}</Muted>
                        )}
                        {g.numbers.map((n) => (
                            <NumberCard key={n.id} n={n} />
                        ))}
                    </View>
                ))}
                <View style={{ paddingHorizontal: spacing.lg }}>
                    <Muted>{t('channels.readOnly')}</Muted>
                </View>
            </ScrollBody>
        </>
    );
}

function Muted({ children }: { children: string }) {
    const { colors } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.footnote, { color: colors.textMuted }]}
        >
            {children}
        </Text>
    );
}

/**
 * What Meta reported, in the reader's words: what happened, what it means
 * and what to do (the same texts as the web panel). Meta's code and its own
 * sentence follow where they say more, and always for an unknown one.
 */
export function MetaNotice({ raw, testID }: { raw: string; testID?: string }) {
    const { t, locale } = useI18n();
    const x = metaProblem(locale, raw);
    const body = [
        x.body,
        x.detail ? t('channels.meta.says', { text: x.detail }) : '',
        x.code ? t('channels.meta.code', { code: x.code }) : '',
    ]
        .filter(Boolean)
        .join('\n');
    return <Notice testID={testID} tone={x.tone} title={x.title} body={body} />;
}

const STATUS_TONE = {
    active: 'success',
    error: 'danger',
    disabled: 'neutral',
    disconnected: 'danger',
} as const;

const DISCONNECT_REASONS = [
    'partner_removed',
    'app_uninstalled',
    'offboarded',
    'token_lost',
] as const;

/** Why the account is disconnected, in the app's language. */
function disconnectReason(t: Translate, a: WhatsAppAccount): string {
    const known = DISCONNECT_REASONS.find((r) => r === a.disconnect_reason);
    return known
        ? t(`channels.account.disconnected.${known}`)
        : (a.last_error ?? '');
}

function AccountCard({ account: a }: { account: WhatsAppAccount }) {
    const { t, intl } = useI18n();
    const { spacing } = useTheme();
    const token = a.token.expires_at
        ? t('channels.account.tokenExpires', {
              when: new Intl.DateTimeFormat(intl, {
                  dateStyle: 'medium',
              }).format(new Date(a.token.expires_at)),
          })
        : a.token.type
          ? t('channels.account.tokenNever')
          : '';
    // The same trouble is stored on the account and on its token.
    const problems = [
        ...new Set(
            [
                a.status !== 'active' && a.status !== 'disconnected'
                    ? a.last_error
                    : null,
                a.token.warning,
            ].filter((x): x is string => Boolean(x)),
        ),
    ];
    return (
        <View testID={`account-${a.id}`} style={{ gap: spacing.md }}>
            <GroupBox padded={false}>
                <BoxRow
                    testID={`account-status-${a.id}`}
                    strong
                    leading={
                        <SheetIcon
                            icon={Building2}
                            tone={STATUS_TONE[a.status]}
                        />
                    }
                    title={a.name}
                    note={[
                        t(`channels.account.method.${a.connection_method}`),
                        a.last_synced_at
                            ? t('channels.account.synced', {
                                  when: formatWhen(a.last_synced_at, intl),
                              })
                            : t('channels.account.never'),
                        token,
                    ]
                        .filter(Boolean)
                        .join('\n')}
                    noteLines={0}
                    trailing={
                        <Pill
                            tone={STATUS_TONE[a.status]}
                            label={t(`channels.account.status.${a.status}`)}
                        />
                    }
                />
            </GroupBox>
            {a.status === 'disconnected' ? (
                <Notice
                    testID={`account-disconnected-${a.id}`}
                    tone="danger"
                    title={t('inbox.disconnected.title')}
                    body={`${disconnectReason(t, a)} ${t('channels.account.reconnectOnWeb')}`}
                />
            ) : null}
            {problems.map((raw, i) => (
                <MetaNotice
                    key={raw}
                    raw={raw}
                    testID={`account-problem-${a.id}-${i}`}
                />
            ))}
        </View>
    );
}

function NumberCard({ n }: { n: PhoneNumber }) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const q = qualityOf(n.quality_rating);
    // Numbers of one account share the limit; none of them may know it yet.
    const shared = n.campaign_limit;
    const tier = shared?.assumed
        ? ''
        : tierOf(shared?.tier ?? n.messaging_limit);
    const limit =
        tier === null
            ? t('channels.unlimited')
            : tier
              ? t('channels.limitValue', { tier })
              : t('channels.unknown');
    const hint =
        q === 'YELLOW' || q === 'RED' ? t(`channels.quality.hint.${q}`) : '';
    const review = nameReview(t, n);
    return (
        <GroupBox padded={false} testID={`number-${n.id}`}>
            <BoxRow
                strong
                leading={<SheetIcon icon={Phone} />}
                title={n.display_phone_number}
                note={n.verified_name || undefined}
                trailing={
                    n.is_default ? (
                        <View
                            accessible
                            accessibilityLabel={t('channels.default')}
                        >
                            <Pill
                                tone="primary"
                                label={t('channels.default')}
                            />
                        </View>
                    ) : undefined
                }
            />
            <CellSeparator inset={spacing.lg} />
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
                {review ? <Muted>{review}</Muted> : null}
                <Fact
                    label={t('channels.quality.label')}
                    value={t(`channels.quality.${q}`)}
                    color={q === 'UNKNOWN' ? undefined : colors[qualityTone(q)]}
                />
                {hint ? <Muted>{hint}</Muted> : null}
                <Fact label={t('channels.limit')} value={limit} />
                {shared?.assumed ? (
                    <Muted>
                        {t('channels.limitAssumed', { count: shared.limit })}
                    </Muted>
                ) : null}
                {n.throughput_mps ? (
                    <Fact
                        label={t('channels.throughput')}
                        value={t('channels.throughputValue', {
                            mps: n.throughput_mps,
                        })}
                    />
                ) : null}
                {n.signals_checked_at ? (
                    <Muted>
                        {t('channels.checked', {
                            when: formatWhen(n.signals_checked_at, intl),
                        })}
                    </Muted>
                ) : null}
            </View>
        </GroupBox>
    );
}

/** A label with its value at the end; under it when the text is large. */
function Fact({
    label,
    value,
    color,
}: {
    label: string;
    value: string;
    /** A dot before the value (the word says the same). */
    color?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            accessible
            accessibilityLabel={`${label}: ${value}`}
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                columnGap: spacing.md,
            }}
        >
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.subhead, { color: colors.textMuted }]}
            >
                {label}
            </Text>
            <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
                {color ? (
                    <View
                        style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            backgroundColor: color,
                        }}
                    />
                ) : null}
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {value}
                </Text>
            </View>
        </View>
    );
}
