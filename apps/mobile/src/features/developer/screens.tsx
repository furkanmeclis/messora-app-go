import { Stack, useRouter } from 'expo-router';
import {
    Code2,
    KeyRound,
    Lock,
    Plug,
    Webhook,
    type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { useMe } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';
import { Form, FormItem, FormSection, StateView } from '@/ui/kit';

import { developerSections, type DevSection, type SectionKey } from './api';
import { ApiKeysSection } from './api-keys';
import { McpSection } from './mcp';
import { WebhookDetail } from './webhook-detail';
import { NoWebhookSelected, WebhooksSection } from './webhooks';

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

/** A list column and a detail column (tablets). */
function Split({ list, detail }: { list: ReactNode; detail: ReactNode }) {
    const { listWidth } = useLayout();
    const { colors } = useTheme();
    return (
        <View style={{ flex: 1, flexDirection: 'row' }}>
            <View
                testID="split-list"
                style={{
                    width: listWidth,
                    borderRightWidth: 1,
                    borderRightColor: colors.border,
                }}
            >
                {list}
            </View>
            <View testID="split-detail" style={{ flex: 1 }}>
                {detail}
            </View>
        </View>
    );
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
    const { colors } = useTheme();
    const { loading, sections } = useDeveloperSections();
    const [selected, setSelected] = useState<SectionKey | undefined>();
    const current = selected ?? (split ? sections[0]?.key : undefined);

    const list = (
        <Form>
            <FormSection footer={t('developer.hubIntro')}>
                {sections.map((s) => {
                    const Icon = ICON[s.key];
                    return (
                        <FormItem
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
                            trailing={s.locked ? t('gates.locked') : undefined}
                            tone={
                                split && current === s.key
                                    ? 'accent'
                                    : 'default'
                            }
                            chevron={!split && !s.locked}
                            onPress={() =>
                                split
                                    ? setSelected(s.key)
                                    : router.push(ROUTE[s.key] as never)
                            }
                        />
                    );
                })}
            </FormSection>
        </Form>
    );

    return (
        <ModuleGate module="developer">
            <View testID="developer-hub" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('developer.title'),
                        headerLargeTitle: Platform.OS === 'ios' && !split,
                    }}
                />
                <OfflineBanner />
                {loading ? (
                    <StateView kind="loading" />
                ) : sections.length === 0 ? (
                    <StateView
                        kind="empty"
                        icon={Code2}
                        title={t('developer.noSections')}
                        body={t('developer.noSectionsBody')}
                    />
                ) : split ? (
                    <Split
                        list={list}
                        detail={
                            current ? (
                                <SectionContent
                                    key={current}
                                    section={current}
                                />
                            ) : null
                        }
                    />
                ) : (
                    list
                )}
            </View>
        </ModuleGate>
    );
}

/** A section pushed on its own (phones, or a deep link). */
function SectionScreen({
    section,
    children,
}: {
    section: SectionKey;
    children: ReactNode;
}) {
    const t = useT();
    const { loading, sections } = useDeveloperSections();
    const visible = sections.some((s) => s.key === section);
    return (
        <ModuleGate module="developer">
            <View style={{ flex: 1 }}>
                <Stack.Screen
                    options={{ title: t(`developer.sections.${section}`) }}
                />
                <OfflineBanner />
                {loading ? (
                    <StateView kind="loading" />
                ) : visible ? (
                    children
                ) : (
                    <StateView
                        kind="empty"
                        icon={Code2}
                        title={t('errors.FORBIDDEN')}
                        body={t('states.noAccess')}
                    />
                )}
            </View>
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
    const list = (
        <WebhooksSection
            selectedId={split ? selected : undefined}
            onSelect={(e) =>
                split
                    ? setSelected(e.id)
                    : router.push(`/developer/webhooks/${e.id}` as never)
            }
        />
    );
    return (
        <SectionScreen section="webhooks">
            {split ? (
                <Split
                    list={list}
                    detail={
                        selected ? (
                            <WebhookDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <NoWebhookSelected />
                        )
                    }
                />
            ) : (
                list
            )}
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
