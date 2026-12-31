import { RNHostView } from '@expo/ui';
import { useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { groups, moduleHref, phoneTabs } from '@/navigation/modules';
import { useModules, useOraTab } from '@/navigation/use-modules';
import { WorkspaceSwitcher } from '@/navigation/workspace-switcher';
import { Form, FormItem, FormSection } from '@/ui/kit';

/** The More tab: the workspace picker and every module that is not a tab. */
export default function More() {
    const t = useT();
    const router = useRouter();
    const { colors } = useTheme();
    const tabs = phoneTabs(useOraTab());
    const moreModules = useModules().filter(
        (m) => !tabs.some((p) => p.key === m.key),
    );
    return (
        <Form testID="more-screen">
            <FormSection>
                {/* The row's full width, so the chevron sits at the edge. */}
                <RNHostView matchContents={{ vertical: true }}>
                    <View style={{ width: '100%' }}>
                        <WorkspaceSwitcher />
                    </View>
                </RNHostView>
            </FormSection>
            {groups.map((g) => {
                const items = moreModules.filter((m) => m.group === g.key);
                if (items.length === 0) return null;
                return (
                    <FormSection key={g.key} title={t(g.title)}>
                        {items.map((m) => {
                            const Icon = m.locked ? Lock : m.icon;
                            return (
                                <FormItem
                                    key={m.key}
                                    testID={`more-${m.key}`}
                                    title={t(m.title)}
                                    leading={
                                        <Icon
                                            color={
                                                m.locked
                                                    ? colors.textMuted
                                                    : colors.primary
                                            }
                                            size={20}
                                        />
                                    }
                                    trailing={
                                        m.locked ? t('gates.locked') : undefined
                                    }
                                    chevron={!m.locked}
                                    onPress={() =>
                                        router.navigate(
                                            moduleHref(
                                                m.key,
                                                Boolean(m.locked),
                                            ) as never,
                                        )
                                    }
                                />
                            );
                        })}
                    </FormSection>
                );
            })}
        </Form>
    );
}
