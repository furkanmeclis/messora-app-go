import { Stack, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useT } from '@/i18n/i18n';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';
import { HeaderButton, searchBarOptions, hasLargeTitle } from '@/ui/kit';

import { CampaignDetail, NoCampaignSelected } from './campaign-detail';
import { CampaignList } from './campaign-list';

/**
 * The campaigns module under a large native title with a search bar and
 * the new-campaign action. Phones push a campaign's screen; wide windows
 * keep the list and the selected campaign side by side.
 */
export function CampaignsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [q, setQ] = useState('');
    const query = useDebounced(q, 200);
    const list = (
        <CampaignList
            query={query}
            selectedId={split ? selected : undefined}
            onSelect={(c) =>
                split
                    ? setSelected(c.id)
                    : router.push(`/campaigns/${c.id}` as never)
            }
            onAnalytics={(c) =>
                router.push(`/analytics?campaign=${c.id}` as never)
            }
        />
    );
    return (
        <ModuleGate module="campaigns">
            <View testID="campaigns-screen" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('campaigns.title'),
                        headerLargeTitle: hasLargeTitle(t('campaigns.title')),
                        headerSearchBarOptions: searchBarOptions({
                            placeholder: t('campaigns.search'),
                            onChange: setQ,
                        }),
                        headerRight: can('campaigns.create')
                            ? () => (
                                  <HeaderButton
                                      testID="campaigns-add"
                                      icon={Plus}
                                      label={t('campaigns.create')}
                                      onPress={() =>
                                          router.push('/campaigns/new' as never)
                                      }
                                  />
                              )
                            : undefined,
                    }}
                />
                <OfflineBanner />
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
                                <CampaignDetail
                                    key={selected}
                                    id={selected}
                                    onDeleted={() => setSelected(undefined)}
                                />
                            ) : (
                                <NoCampaignSelected />
                            )}
                        </View>
                    </View>
                ) : (
                    list
                )}
            </View>
        </ModuleGate>
    );
}
