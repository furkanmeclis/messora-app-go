import { useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { systemType } from '@/ui/kit';

import { moduleHref, type ModuleKey } from './modules';
import { useModules } from './use-modules';

/**
 * Tiles that open parts of the app, in the order of `keys`: only what the
 * member may see, with a lock on what the plan lacks.
 */
export function ModuleTiles({ keys }: { keys: readonly ModuleKey[] }) {
    const t = useT();
    const router = useRouter();
    const { colors, spacing } = useTheme();
    const all = useModules();
    // Three in a row on a phone, more where they fit; all the same width.
    const [width, setWidth] = useState(0);
    const columns = Math.max(3, Math.floor(width / 132));
    const tile = width
        ? Math.floor((width - spacing.sm * (columns - 1)) / columns)
        : '31%';
    const mods = keys.flatMap((k) => all.filter((m) => m.key === k));
    return (
        <View
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}
        >
            {mods.map((m) => {
                const Icon = m.locked ? Lock : m.icon;
                return (
                    <Pressable
                        key={m.key}
                        testID={`shortcut-${m.key}`}
                        role="button"
                        accessibilityLabel={
                            m.locked
                                ? `${t(m.title)}, ${t('gates.locked')}`
                                : t(m.title)
                        }
                        onPress={() =>
                            router.navigate(
                                moduleHref(m.key, Boolean(m.locked)) as never,
                            )
                        }
                        style={({ pressed }) => ({
                            width: tile,
                            minHeight: 76,
                            paddingVertical: spacing.sm,
                            paddingHorizontal: 4,
                            gap: 6,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 12,
                            backgroundColor: colors.primarySoft,
                            opacity: pressed ? 0.7 : 1,
                        })}
                    >
                        <Icon
                            color={
                                m.locked
                                    ? colors.textMuted
                                    : colors.onPrimarySoft
                            }
                            size={22}
                        />
                        <Text
                            numberOfLines={2}
                            adjustsFontSizeToFit
                            minimumFontScale={0.8}
                            maxFontSizeMultiplier={1.4}
                            style={[
                                systemType.footnote,
                                {
                                    color: colors.onPrimarySoft,
                                    fontWeight: '600',
                                    textAlign: 'center',
                                },
                            ]}
                        >
                            {t(m.title)}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}
