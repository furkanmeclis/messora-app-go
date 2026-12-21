import { Stack } from 'expo-router';
import {
    BarChart3,
    BookUser,
    Bot,
    FolderOpen,
    Inbox,
    LayoutTemplate,
    LifeBuoy,
    Lock,
    Megaphone,
    Plug,
    Puzzle,
    Send,
    Webhook,
    Workflow,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { LockedFeature } from '@/features/gates/locked';
import { formatWhen } from '@/features/notifications/center';
import { useI18n } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    BoxRow,
    BoxRows,
    GroupBox,
    MAX_FONT_SCALE,
    Notice,
    Pill,
    ScrollBody,
    Segmented,
    SheetIcon,
    StateView,
    systemType,
    hasLargeTitle,
} from '@/ui/kit';

import {
    useAiAppsInfo,
    useAiConnections,
    type AiAppPack,
    type AiAppsScope,
    type AiConnection,
} from './api';
import { appName, BrandLogo } from './brand-logo';
import {
    ConnectSheet,
    setupBrand,
    setupName,
    SETUPS,
    type Setup,
} from './connect-sheet';
import { ConnectionSheet, packName } from './connection-sheet';

const PACK_ICONS: Record<string, LucideIcon> = {
    contacts: BookUser,
    inbox: Inbox,
    messaging: Send,
    templates: LayoutTemplate,
    campaigns: Megaphone,
    automations: Workflow,
    webhooks: Webhook,
    library: FolderOpen,
    insights: BarChart3,
    market: Puzzle,
    ai_profiles: Bot,
    support: LifeBuoy,
};

/**
 * AI apps (Claude, ChatGPT, Cursor …) that work in the workspace for the
 * member over MCP: what that is, the connected ones with their access,
 * connecting one step by step, and what they can be given. Without the
 * plan feature, existing connections can still be ended.
 */
export function AiAppsScreen() {
    const { t } = useI18n();
    const can = useCan();
    const admin = can('api_keys.manage');
    const [scope, setScope] = useState<AiAppsScope>('mine');
    const [setup, setSetup] = useState<Setup | null>(null);
    const [opened, setOpened] = useState<AiConnection | null>(null);
    const info = useAiAppsInfo();
    const shown = admin ? scope : 'mine';
    const conns = useAiConnections(shown);
    const refresh = () => {
        void info.refetch();
        void conns.refetch();
    };
    const header = (
        <Stack.Screen
            options={{
                title: t('aiApps.title'),
                headerLargeTitle: hasLargeTitle(t('aiApps.title')),
            }}
        />
    );
    if (info.isPending || (conns.isPending && scope === 'mine'))
        return (
            <>
                {header}
                <ScrollBody grouped>
                    <StateView kind="loading" />
                </ScrollBody>
            </>
        );
    if (!info.data)
        return (
            <>
                {header}
                <StateView
                    kind="error"
                    body={errorMessage(t, info.error)}
                    onRetry={refresh}
                />
            </>
        );
    const locked = !info.data.in_plan;
    // Running connections first; ended ones stay as a record.
    const list = [...(conns.data ?? [])].sort(
        (a, b) => Number(Boolean(a.revoked_at)) - Number(Boolean(b.revoked_at)),
    );
    if (locked && !conns.isError && list.length === 0 && scope === 'mine')
        return (
            <>
                {header}
                <LockedFeature feature="mcp_server" />
            </>
        );
    return (
        <>
            {header}
            <ScrollBody
                testID="ai-apps"
                grouped
                refreshing={info.isRefetching || conns.isRefetching}
                onRefresh={refresh}
            >
                <OfflineBanner />
                {locked ? (
                    <Notice
                        testID="ai-apps-locked"
                        tone="warning"
                        icon={Lock}
                        title={t('aiApps.keptTitle')}
                        body={t('aiApps.keptBody')}
                    />
                ) : (
                    <Hero />
                )}
                {admin ? (
                    <Segmented<AiAppsScope>
                        testID="ai-apps-scope"
                        label={t('aiApps.connected')}
                        value={scope}
                        onChange={setScope}
                        options={[
                            { value: 'mine', label: t('aiApps.mine') },
                            { value: 'workspace', label: t('aiApps.everyone') },
                        ]}
                    />
                ) : null}
                {conns.isError && !conns.data ? (
                    <StateView
                        kind="error"
                        body={errorMessage(t, conns.error)}
                        onRetry={() => void conns.refetch()}
                    />
                ) : conns.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <GroupBox title={t('aiApps.connected')} padded={false}>
                        {list.length === 0 ? (
                            <BoxRow
                                testID="ai-apps-none"
                                leading={
                                    <SheetIcon icon={Plug} tone="neutral" />
                                }
                                title={t('aiApps.none')}
                            />
                        ) : (
                            <BoxRows>
                                {list.map((c) => (
                                    <ConnectionRow
                                        key={c.id}
                                        c={c}
                                        showMember={shown === 'workspace'}
                                        onPress={() => setOpened(c)}
                                    />
                                ))}
                            </BoxRows>
                        )}
                    </GroupBox>
                )}
                {locked ? null : (
                    <>
                        <GroupBox
                            title={t('aiApps.connect')}
                            footer={t('aiApps.connectHint')}
                            padded={false}
                        >
                            <BoxRows>
                                {SETUPS.map((s) => (
                                    <BoxRow
                                        key={s}
                                        testID={`ai-apps-setup-${s}`}
                                        leading={
                                            <BrandLogo brand={setupBrand(s)} />
                                        }
                                        title={setupName(t, s)}
                                        note={
                                            s === 'claudeCode'
                                                ? t('aiApps.claudeCodeNote')
                                                : s === 'other'
                                                  ? t('aiApps.otherNote')
                                                  : undefined
                                        }
                                        onPress={() => setSetup(s)}
                                    />
                                ))}
                            </BoxRows>
                        </GroupBox>
                        <GroupBox
                            title={t('aiApps.can')}
                            footer={t('aiApps.canHint')}
                            padded={false}
                        >
                            <BoxRows>
                                {info.data.categories.map((p) => (
                                    <PackRow key={p.key} pack={p} />
                                ))}
                            </BoxRows>
                        </GroupBox>
                    </>
                )}
            </ScrollBody>
            <ConnectSheet
                setup={setup}
                endpoint={info.data.endpoint}
                onClose={() => setSetup(null)}
            />
            <ConnectionSheet
                connection={opened}
                showMember={shown === 'workspace'}
                onClose={() => setOpened(null)}
            />
        </>
    );
}

function Hero() {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    return (
        <GroupBox>
            <View style={{ gap: spacing.md, alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    {['claude', 'chatgpt', 'cursor', 'vscode'].map((b) => (
                        <BrandLogo key={b} brand={b} size={44} />
                    ))}
                </View>
                <Text
                    role="heading"
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.title,
                        { color: colors.text, textAlign: 'center' },
                    ]}
                >
                    {t('aiApps.heroTitle')}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.textMuted, textAlign: 'center' },
                    ]}
                >
                    {t('aiApps.heroBody')}
                </Text>
            </View>
        </GroupBox>
    );
}

function ConnectionRow({
    c,
    showMember,
    onPress,
}: {
    c: AiConnection;
    showMember: boolean;
    onPress: () => void;
}) {
    const { t, intl } = useI18n();
    return (
        <BoxRow
            testID={`ai-app-${c.id}`}
            strong={!c.revoked_at}
            leading={
                <BrandLogo brand={c.client.brand} warn={!c.client.verified} />
            }
            title={appName(c.client.brand, c.client.name)}
            note={[
                showMember ? c.user.name : '',
                c.revoked_at
                    ? t('aiApps.ended')
                    : c.last_used_at
                      ? t('aiApps.lastUsed', {
                            when: formatWhen(c.last_used_at, intl),
                        })
                      : t('aiApps.neverUsed'),
                c.client.verified ? '' : t('aiApps.unverified'),
            ]
                .filter(Boolean)
                .join(' · ')}
            onPress={onPress}
        />
    );
}

function PackRow({ pack: p }: { pack: AiAppPack }) {
    const { t } = useI18n();
    const usable = p.in_plan && p.tools > 0;
    const state = !p.in_plan
        ? t('aiApps.notInPlan')
        : p.tools === 0
          ? t('aiApps.notForRole')
          : p.read_only
            ? t('aiApps.readOnly')
            : null;
    return (
        <BoxRow
            testID={`ai-pack-${p.key}`}
            leading={
                <SheetIcon
                    icon={p.in_plan ? (PACK_ICONS[p.key] ?? Plug) : Lock}
                    tone={usable ? 'primary' : 'neutral'}
                />
            }
            title={packName(t, p.key)}
            note={t(`aiApps.packs.${p.key}.desc`)}
            trailing={state ? <Pill label={state} /> : undefined}
        />
    );
}
