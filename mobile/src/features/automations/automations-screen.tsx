import { useRouter } from 'expo-router';
import { Library, Workflow } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useT } from '@/i18n/i18n';
import { EmptyState, IconButton, OfflineBanner, Screen, SplitView } from '@/ui';

import { AutomationDetail } from './automation-detail';
import { AutomationList } from './automation-list';

/**
 * The automations module. Phones push an automation's screen; wide
 * windows keep the list and the selected automation side by side.
 */
export function AutomationsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    return (
        <Screen
            testID="automations-screen"
            title={t('automations.title')}
            scroll={false}
            actions={
                can('automations.manage') ? (
                    <IconButton
                        testID="automations-presets"
                        icon={Library}
                        label={t('automations.presets.title')}
                        tone="primary"
                        onPress={() =>
                            router.push('/automations/presets' as never)
                        }
                    />
                ) : null
            }
        >
            <OfflineBanner />
            <View style={{ flex: 1 }}>
                <SplitView
                    list={
                        <AutomationList
                            selectedId={split ? selected : undefined}
                            onSelect={(a) =>
                                split
                                    ? setSelected(a.id)
                                    : router.push(
                                          `/automations/${a.id}` as never,
                                      )
                            }
                        />
                    }
                    detail={
                        selected ? (
                            <AutomationDetail
                                key={selected}
                                id={selected}
                                onDeleted={() => setSelected(undefined)}
                            />
                        ) : (
                            <EmptyState
                                icon={Workflow}
                                title={t('automations.selectTitle')}
                            />
                        )
                    }
                />
            </View>
        </Screen>
    );
}
