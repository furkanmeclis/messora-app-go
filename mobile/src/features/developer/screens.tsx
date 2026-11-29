import { useRouter } from 'expo-router';
import {
    Code2,
    KeyRound,
    Lock,
    Plug,
    Webhook,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import {
    Badge,
    EmptyState,
    ListRow,
    LoadingState,
    OfflineBanner,
    Screen,
    Section,
    SplitView,
    Text,
} from '@/ui';

import { developerSections, type DevSection, type SectionKey } from './api';
import { ApiKeysSection } from './api-keys';
import { McpSection } from './mcp';
import { WebhookDetail } from './webhook-detail';
import { WebhooksSection } from './webhooks';

const ICON: Record<SectionKey, LucideIcon> = {
    apiKeys: KeyRound,
    webhooks: Webhook,
    mcp: Plug,
};

const ROUTE: Record<SectionKey, string> = {
    apiKeys: '/developer/api-keys',
    webhooks: '/developer/webhooks',
    mcp: '/developer/mcp',
};

/** The sections this member sees, with their plan locks. */
export function useDeveloperSections(): {
    loading: boolean;
    sections: DevSection[];
} {
    const me = useMe();
    return {
        loading: me.isPending,
        sections: developerSections(me.data),
    };
}

function SectionContent({ section }: { section: SectionKey }) {
    const router = useRouter();
    switch (section) {
        case 'apiKeys':
            return <ApiKeysSection />;
        case 'mcp':
            return <McpSection />;
        case 'webhooks':
            return (
                <WebhooksSection
                    onSelect={(e) =>
                        router.push(`/developer/webhooks/${e.id}` as never)
                    }
                />
            );
    }
}

/**
 * The developer hub: API keys, webhooks and connected AI apps, each shown
 * only with its permission. Phones list the sections and push each one;
 * tablets keep the list beside the selected section.
 */
export function DeveloperHub() {
    const t = useT();
    const router = useRouter();
    const { split } = useLayout();
    const { colors, spacing } = useTheme();
    const { loading, sections } = useDeveloperSections();
    const [selected, setSelected] = useState<SectionKey | undefined>();
    const current = selected ?? (split ? sections[0]?.key : undefined);

    const list = (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl }}>
            <Text
                color="textMuted"
                style={{ paddingHorizontal: spacing.lg, marginTop: spacing.sm }}
            >
                {t('developer.hubIntro')}
            </Text>
            <Section>
                {sections.map((s) => {
                    const Icon = ICON[s.key];
                    return (
                        <ListRow
                            key={s.key}
                            testID={`developer-${s.key}`}
                            title={t(`developer.sections.${s.key}`)}
                            subtitle={t(`developer.sections.${s.key}Hint`)}
                            leading={
                                s.locked ? (
                                    <Lock color={colors.textMuted} size={20} />
                                ) : (
                                    <Icon color={colors.primary} size={20} />
                                )
                            }
                            trailing={
                                s.locked ? (
                                    <Badge
                                        tone="neutral"
                                        label={t('gates.locked')}
                                    />
                                ) : undefined
                            }
                            selected={split && current === s.key}
                            chevron={!split}
                            onPress={() =>
                                split
                                    ? setSelected(s.key)
                                    : router.push(ROUTE[s.key] as never)
                            }
                        />
                    );
                })}
            </Section>
        </ScrollView>
    );

    return (
        <ModuleGate module="developer">
            <Screen
                testID="developer-hub"
                title={t('developer.title')}
                scroll={false}
            >
                <OfflineBanner />
                {loading ? (
                    <LoadingState />
                ) : sections.length === 0 ? (
                    <EmptyState
                        icon={Code2}
                        title={t('developer.noSections')}
                        body={t('developer.noSectionsBody')}
                    />
                ) : (
                    <SplitView
                        list={list}
                        detail={
                            current ? (
                                <ScrollView key={current}>
                                    <SectionContent section={current} />
                                </ScrollView>
                            ) : null
                        }
                    />
                )}
            </Screen>
        </ModuleGate>
    );
}

/** A section pushed on its own (phones, or a deep link). */
function SectionScreen({
    section,
    children,
    scroll = true,
}: {
    section: SectionKey;
    children: ReactNode;
    scroll?: boolean;
}) {
    const t = useT();
    const router = useRouter();
    const { loading, sections } = useDeveloperSections();
    const visible = sections.some((s) => s.key === section);
    const back = () =>
        router.canGoBack() ? router.back() : router.replace('/developer');
    return (
        <ModuleGate module="developer">
            <Screen
                title={t(`developer.sections.${section}`)}
                onBack={back}
                scroll={scroll}
            >
                <OfflineBanner />
                {loading ? (
                    <LoadingState />
                ) : visible ? (
                    children
                ) : (
                    <EmptyState
                        icon={Code2}
                        title={t('errors.FORBIDDEN')}
                        body={t('states.noAccess')}
                    />
                )}
            </Screen>
        </ModuleGate>
    );
}

export function ApiKeysScreen() {
    return (
        <SectionScreen section="apiKeys">
            <ApiKeysSection />
        </SectionScreen>
    );
}

export function McpScreen() {
    return (
        <SectionScreen section="mcp">
            <McpSection />
        </SectionScreen>
    );
}

/**
 * Webhook endpoints: phones push an endpoint's screen; tablets show the
 * list and the selected endpoint side by side.
 */
export function WebhooksScreen({ initialId }: { initialId?: string }) {
    const router = useRouter();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const t = useT();
    return (
        <SectionScreen section="webhooks" scroll={false}>
            <View style={{ flex: 1 }}>
                <SplitView
                    list={
                        <ScrollView>
                            <WebhooksSection
                                selectedId={split ? selected : undefined}
                                onSelect={(e) =>
                                    split
                                        ? setSelected(e.id)
                                        : router.push(
                                              `/developer/webhooks/${e.id}` as never,
                                          )
                                }
                            />
                        </ScrollView>
                    }
                    detail={
                        selected ? (
                            <ScrollView key={selected}>
                                <WebhookDetail
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                />
                            </ScrollView>
                        ) : (
                            <EmptyState
                                icon={Webhook}
                                title={t('states.selectItem')}
                            />
                        )
                    }
                />
            </View>
        </SectionScreen>
    );
}

export function WebhookScreen({ id }: { id: string }) {
    const router = useRouter();
    const { split } = useLayout();
    if (split) return <WebhooksScreen initialId={id} />;
    const back = () =>
        router.canGoBack()
            ? router.back()
            : router.replace('/developer/webhooks' as never);
    return (
        <SectionScreen section="webhooks">
            <WebhookDetail id={id} onDeleted={back} />
        </SectionScreen>
    );
}
