import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { IconButton, OfflineBanner, Screen, SplitView } from '@/ui';

import { CampaignDetail, NoCampaignSelected } from './campaign-detail';
import { CampaignList } from './campaign-list';

/**
 * The campaigns module. Phones show the list and push a campaign's screen;
 * wide windows keep the list and the selected campaign side by side.
 */
export function CampaignsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split } = useLayout();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    return (
        <ModuleGate module="campaigns">
            <Screen
                testID="campaigns-screen"
                title={t('campaigns.title')}
                scroll={false}
                actions={
                    can('campaigns.create') ? (
                        <IconButton
                            testID="campaigns-add"
                            icon={Plus}
                            label={t('campaigns.create')}
                            tone="primary"
                            onPress={() =>
                                router.push('/campaigns/new' as never)
                            }
                        />
                    ) : null
                }
            >
                <OfflineBanner />
                <View style={{ flex: 1 }}>
                    <SplitView
                        list={
                            <CampaignList
                                selectedId={split ? selected : undefined}
                                onSelect={(c) =>
                                    split
                                        ? setSelected(c.id)
                                        : router.push(
                                              `/campaigns/${c.id}` as never,
                                          )
                                }
                            />
                        }
                        detail={
                            selected ? (
                                <CampaignDetail
                                    key={selected}
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                />
                            ) : (
                                <NoCampaignSelected />
                            )
                        }
                    />
                </View>
            </Screen>
        </ModuleGate>
    );
}
