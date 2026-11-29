import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { groups, phoneTabs } from '@/navigation/modules';
import { useModules } from '@/navigation/use-modules';
import { WorkspaceSwitcher } from '@/navigation/workspace-switcher';
import { Lock } from 'lucide-react-native';

import { Badge, ListRow, Screen, Section } from '@/ui';

/** Phones: every module that is not a bottom tab, and the workspace picker. */
export default function More() {
    const t = useT();
    const router = useRouter();
    const { colors } = useTheme();
    const moreModules = useModules().filter(
        (m) => !phoneTabs.some((p) => p.key === m.key),
    );
    return (
        <Screen title={t('nav.more')}>
            <Section>
                <View style={{ paddingHorizontal: 4 }}>
                    <WorkspaceSwitcher />
                </View>
            </Section>
            {groups.map((g) => {
                const items = moreModules.filter((m) => m.group === g.key);
                if (items.length === 0) return null;
                return (
                    <Section key={g.key} title={t(g.title)}>
                        {items.map((m) => {
                            const Icon = m.icon;
                            return (
                                <ListRow
                                    key={m.key}
                                    testID={`more-${m.key}`}
                                    title={t(m.title)}
                                    trailing={
                                        m.locked ? (
                                            <Badge
                                                tone="neutral"
                                                label={t('gates.locked')}
                                            />
                                        ) : undefined
                                    }
                                    leading={
                                        m.locked ? (
                                            <Lock
                                                color={colors.textMuted}
                                                size={20}
                                            />
                                        ) : (
                                            <Icon
                                                color={colors.primary}
                                                size={20}
                                            />
                                        )
                                    }
                                    chevron
                                    onPress={() => router.navigate(`/${m.key}`)}
                                />
                            );
                        })}
                    </Section>
                );
            })}
        </Screen>
    );
}
