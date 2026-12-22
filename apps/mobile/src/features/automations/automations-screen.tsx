import { Stack, useRouter } from 'expo-router';
import { Library, Workflow } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import { OfflineBanner } from '@/ui/error-boundary';
import { HeaderButton, StateView, hasLargeTitle } from '@/ui/kit';

import { AutomationDetail } from './automation-detail';
import { AutomationList } from './automation-list';

/**
 * The automations module under a large native title (the preset library
 * in the header). Phones push an automation's screen; wide windows keep
 * the list and the selected automation side by side.
 */
export function AutomationsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { colors } = useTheme();
    const { split, listWidth } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const list = (
        <AutomationList
            selectedId={split ? selected : undefined}
            header={<OfflineBanner />}
            onSelect={(a) =>
                split
                    ? setSelected(a.id)
                    : router.push(`/automations/${a.id}` as never)
            }
        />
    );
    return (
        <View testID="automations-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('automations.title'),
                    headerLargeTitle: hasLargeTitle(t('automations.title')),
                    // The ready automations are Market packs: installing
                    // them needs extensions.manage.
                    headerRight: can('extensions.manage')
                        ? () => (
                              <HeaderButton
                                  testID="automations-presets"
                                  icon={Library}
                                  label={t('automations.presets.title')}
                                  onPress={() =>
                                      router.push(
                                          '/automations/presets' as never,
                                      )
                                  }
                              />
                          )
                        : undefined,
                }}
            />
            {split ? (
                <View style={{ flex: 1, flexDirection: 'row' }}>
                    <View
                        style={{
                            width: listWidth,
                            borderRightWidth: 1,
                            borderRightColor: colors.border,
                        }}
                    >
                        {list}
                    </View>
                    <View style={{ flex: 1 }}>
                        {selected ? (
                            <AutomationDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <StateView
                                kind="empty"
                                icon={Workflow}
                                title={t('automations.selectTitle')}
                            />
                        )}
                    </View>
                </View>
            ) : (
                list
            )}
        </View>
    );
}
