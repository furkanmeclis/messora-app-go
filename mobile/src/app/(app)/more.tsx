import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { groups, moreModules } from '@/navigation/modules';
import { WorkspaceSwitcher } from '@/navigation/workspace-switcher';
import { ListRow, Screen, Section } from '@/ui';

/** Phones: every module that is not a bottom tab, and the workspace picker. */
export default function More() {
    const t = useT();
    const router = useRouter();
    const { colors } = useTheme();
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
                                    leading={
                                        <Icon
                                            color={colors.primary}
                                            size={20}
                                        />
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
