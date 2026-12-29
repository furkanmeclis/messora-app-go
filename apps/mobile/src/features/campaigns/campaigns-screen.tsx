import { Stack, useRouter } from 'expo-router';
import { GitCompareArrows, ListChecks, Plus, Tags } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { useDebounced } from '@/features/contacts/parts';
import { useT } from '@/i18n/i18n';
import { useHideTabBar } from '@/navigation/tab-bar';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    FloatingBar,
    HeaderButton,
    HeaderTextButton,
    searchBarOptions,
    hasLargeTitle,
    useToast,
} from '@/ui/kit';

import { CampaignDetail, NoCampaignSelected } from './campaign-detail';
import { CampaignList } from './campaign-list';
import { COMPARE_MAX, comparePath, EMPTY_SELECTION } from './compare';
import { BulkLabelsSheet } from './labels';
import { useCampaignLabels } from './labels-api';
import type { Campaign } from './model';

/**
 * The campaigns module under a large native title with a search bar and
 * the new-campaign action. Phones push a campaign's screen; wide windows
 * keep the list and the selected campaign side by side. Selecting campaigns
 * (the header, or a row's long-press menu) labels or compares them.
 */
export function CampaignsScreen({ initialId }: { initialId?: string }) {
    const t = useT();
    const router = useRouter();
    const can = useCan();
    const { split, listWidth } = useLayout();
    const { colors } = useTheme();
    const [selected, setSelected] = useState<string | undefined>(initialId);
    const [q, setQ] = useState('');
    const query = useDebounced(q, 250);
    const toast = useToast();
    const { supported } = useCampaignLabels();
    // Selecting: the chosen campaigns, whatever the list shows meanwhile.
    const [picked, setPicked] = useState<Campaign[]>();
    const [labelling, setLabelling] = useState(false);
    const selecting = picked !== undefined;
    useHideTabBar(selecting);
    useEffect(() => {
        if (!selecting) return;
        const back = BackHandler.addEventListener('hardwareBackPress', () => {
            setPicked(undefined);
            return true;
        });
        return () => back.remove();
    }, [selecting]);
    const tick = (c: Campaign) =>
        setPicked((old = []) =>
            old.some((x) => x.id === c.id)
                ? old.filter((x) => x.id !== c.id)
                : [...old, c],
        );
    const compare = () => {
        const ids = (picked ?? []).filter((c) => c.started_at).map((c) => c.id);
        if (ids.length < 2 || ids.length > COMPARE_MAX) {
            toast.show(t('compare.app.needStarted'), 'info');
            return;
        }
        setPicked(undefined);
        router.push(
            comparePath({
                ...EMPTY_SELECTION,
                kind: 'campaigns',
                ids,
            }) as never,
        );
    };
    const list = (
        <CampaignList
            query={query}
            selectedId={split ? selected : undefined}
            ticked={picked?.map((c) => c.id)}
            onTick={tick}
            onStartSelect={(c) => setPicked([c])}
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
                        title: selecting
                            ? picked.length
                                ? t('compare.app.selected', {
                                      count: picked.length,
                                  })
                                : t('compare.app.select')
                            : t('campaigns.title'),
                        headerLargeTitle: hasLargeTitle(t('campaigns.title')),
                        headerSearchBarOptions: searchBarOptions({
                            placeholder: t('campaigns.search'),
                            onChange: setQ,
                        }),
                        headerRight: selecting
                            ? () => (
                                  <HeaderTextButton
                                      testID="campaigns-select-done"
                                      label={t('common.done')}
                                      prominent
                                      onPress={() => setPicked(undefined)}
                                  />
                              )
                            : supported || can('campaigns.create')
                              ? () => (
                                    <View
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            gap: 4,
                                        }}
                                    >
                                        {supported ? (
                                            <>
                                                <HeaderButton
                                                    testID="campaigns-compare"
                                                    icon={GitCompareArrows}
                                                    label={t('compare.compare')}
                                                    onPress={() =>
                                                        router.push(
                                                            '/campaigns/compare' as never,
                                                        )
                                                    }
                                                />
                                                <HeaderButton
                                                    testID="campaigns-select"
                                                    icon={ListChecks}
                                                    label={t(
                                                        'compare.app.select',
                                                    )}
                                                    onPress={() =>
                                                        setPicked([])
                                                    }
                                                />
                                            </>
                                        ) : null}
                                        {can('campaigns.create') ? (
                                            <HeaderButton
                                                testID="campaigns-add"
                                                icon={Plus}
                                                label={t('campaigns.create')}
                                                onPress={() =>
                                                    router.push(
                                                        '/campaigns/new' as never,
                                                    )
                                                }
                                            />
                                        ) : null}
                                    </View>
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
                {selecting ? (
                    <FloatingBar
                        testID="campaigns-bulk"
                        label={t('compare.app.actions')}
                        actions={[
                            ...(can('campaigns.create')
                                ? [
                                      {
                                          key: 'labels',
                                          testID: 'bulk-labels',
                                          label: t('compare.labels.edit'),
                                          icon: Tags,
                                          disabled: !picked.length,
                                          onPress: () => setLabelling(true),
                                      },
                                  ]
                                : []),
                            {
                                key: 'compare',
                                testID: 'bulk-compare',
                                label: t('compare.compare'),
                                icon: GitCompareArrows,
                                disabled: picked.length < 2,
                                onPress: compare,
                            },
                        ]}
                    />
                ) : null}
                {labelling && picked ? (
                    <BulkLabelsSheet
                        campaigns={picked.map((c) => c.id)}
                        onClose={() => setLabelling(false)}
                        onDone={() => {
                            setLabelling(false);
                            setPicked(undefined);
                        }}
                    />
                ) : null}
            </View>
        </ModuleGate>
    );
}
