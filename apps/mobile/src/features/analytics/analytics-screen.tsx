import { Stack } from 'expo-router';
import {
    BarChart3,
    ChevronsUpDown,
    Megaphone,
    Search,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { Line, Pill } from '@/features/automations/parts';
import {
    useCampaign,
    useCampaignList,
    useCampaignsLive,
} from '@/features/campaigns/api';
import { statusTone } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import { ModuleGate } from '@/navigation/use-modules';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    NativeSheet,
    SheetButton,
    SheetIcon,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    hasLargeTitle,
} from '@/ui/kit';

import { CampaignAnalytics } from './campaign-analytics';
import { Overview } from './overview';

/**
 * Analytics: all campaigns of a period together, or one campaign. The card
 * at the top says which and changes it.
 */
export function AnalyticsScreen({ initialId }: { initialId?: string }) {
    const { t } = useI18n();
    const { spacing, colors } = useTheme();
    const [picked, setPicked] = useState<string | undefined>(initialId);
    const [picker, setPicker] = useState(false);
    useCampaignsLive(picked);
    const campaign = useCampaign(picked);
    const c = campaign.data;
    const name = picked ? (c?.name ?? '…') : t('campaigns.analytics.all');
    const chooser = (
        <Pressable
            testID="analytics-pick"
            role="button"
            accessibilityLabel={`${t('campaigns.analytics.pick')}: ${name}`}
            accessibilityHint={t('campaigns.analytics.pickTitle')}
            onPress={() => setPicker(true)}
            android_ripple={{ color: colors.border }}
            style={({ pressed }) => ({
                minHeight: 60,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                borderRadius: Platform.OS === 'ios' ? 12 : 16,
                backgroundColor:
                    pressed && Platform.OS === 'ios'
                        ? colors.surfaceSunken
                        : colors.surface,
            })}
        >
            <SheetIcon icon={picked ? Megaphone : BarChart3} />
            <View style={{ flex: 1, gap: 2 }}>
                <Line role="footnote" muted>
                    {t('campaigns.analytics.pick')}
                </Line>
                <Line role="bodyStrong" numberOfLines={2}>
                    {name}
                </Line>
            </View>
            <ChevronsUpDown color={colors.textMuted} size={18} />
        </Pressable>
    );
    return (
        <ModuleGate module="analytics">
            <View testID="analytics-screen" style={{ flex: 1 }}>
                <Stack.Screen
                    options={{
                        title: t('campaigns.analytics.title'),
                        headerLargeTitle: hasLargeTitle(
                            t('campaigns.analytics.title'),
                        ),
                    }}
                />
                <OfflineBanner />
                {picked ? (
                    <CampaignAnalytics
                        key={picked}
                        id={picked}
                        campaign={c}
                        header={chooser}
                    />
                ) : (
                    <Overview header={chooser} onCampaign={setPicked} />
                )}
                <Picker
                    visible={picker}
                    onClose={() => setPicker(false)}
                    selected={picked}
                    onPick={(id) => {
                        setPicked(id);
                        setPicker(false);
                    }}
                />
            </View>
        </ModuleGate>
    );
}

function Picker({
    visible,
    onClose,
    selected,
    onPick,
}: {
    visible: boolean;
    onClose: () => void;
    selected?: string;
    /** Undefined: all campaigns. */
    onPick: (id: string | undefined) => void;
}) {
    const { t } = useI18n();
    const [q, setQ] = useState('');
    const list = useCampaignList();
    const needle = fold(q.trim());
    const found = useMemo(
        () =>
            (list.data?.pages.flatMap((p) => p.data) ?? []).filter(
                (c) =>
                    c.status !== 'draft' &&
                    (!needle || fold(c.name).includes(needle)),
            ),
        [list.data, needle],
    );
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            title={t('campaigns.analytics.pickTitle')}
            testID="analytics-picker"
        >
            <SheetSection>
                <SheetRow
                    testID="analytics-all"
                    icon={BarChart3}
                    title={t('campaigns.analytics.all')}
                    subtitle={t('campaigns.analytics.allHint')}
                    checked={!selected}
                    onPress={() => onPick(undefined)}
                />
            </SheetSection>
            <TextField
                testID="analytics-search"
                label={t('campaigns.search')}
                icon={Search}
                value={q}
                onChangeText={setQ}
                autoCapitalize="none"
                autoCorrect={false}
            />
            {found.length ? (
                <SheetSection title={t('campaigns.title')}>
                    {found.map((c) => (
                        <SheetRow
                            key={c.id}
                            testID={`analytics-campaign-${c.id}`}
                            title={c.name}
                            trailing={
                                <Pill
                                    tone={statusTone(c.status)}
                                    label={t(`campaigns.status.${c.status}`)}
                                />
                            }
                            checked={c.id === selected}
                            onPress={() => onPick(c.id)}
                        />
                    ))}
                </SheetSection>
            ) : list.isPending ? (
                <SheetText>{t('common.loading')}</SheetText>
            ) : (
                <SheetText>{t('campaigns.noResults')}</SheetText>
            )}
            {list.hasNextPage ? (
                <SheetButton
                    plain
                    testID="analytics-more"
                    label={t('library.loadMore')}
                    loading={list.isFetchingNextPage}
                    onPress={() => void list.fetchNextPage()}
                />
            ) : null}
        </NativeSheet>
    );
}
