import { Megaphone, SearchX } from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { useTimeZone } from '@/ui/date';
import {
    Cell,
    ChipBar,
    ContextMenu,
    FilterChip,
    MAX_FONT_SCALE,
    NativeList,
    systemType,
    type MenuItem,
} from '@/ui/kit';

import { useCampaignList, useCampaignsLive } from './api';
import { useCampaignControls } from './controls';
import {
    CAMPAIGN_STATUSES,
    count,
    progressOf,
    statusTone,
    type Campaign,
    type CampaignStatus,
} from './model';
import { StatusPill } from './pills';

/** The leading mark of a campaign row. */
function CampaignMark() {
    const { colors } = useTheme();
    return (
        <View
            style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.primarySoft,
            }}
        >
            <Megaphone color={colors.onPrimarySoft} size={20} />
        </View>
    );
}

/** One campaign: name, status, template and a live progress bar. */
export const CampaignRow = memo(function CampaignRow({
    campaign: c,
    selected,
    onPress,
    onLongPress,
}: {
    campaign: Campaign;
    selected?: boolean;
    onPress: () => void;
    /** Android: opens the row's context menu. */
    onLongPress?: () => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const tz = useTimeZone();
    const p = progressOf(c);
    const status = t(`campaigns.status.${c.status}`);
    const sub =
        c.status === 'scheduled' && c.scheduled_at
            ? t('campaigns.scheduledFor', {
                  when: tz.format(c.scheduled_at),
              })
            : p.total > 0
              ? t('campaigns.rowProgress', {
                    done: count(p.done, intl),
                    total: count(p.total, intl),
                })
              : c.template_name;
    return (
        <Cell
            testID={`campaign-row-${c.id}`}
            leading={<CampaignMark />}
            title={c.name}
            accessibilityLabel={`${c.name}, ${status}, ${sub}`}
            selected={selected}
            onPress={onPress}
            onLongPress={onLongPress}
            subtitle={
                <View style={{ gap: 6 }}>
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.textMuted },
                        ]}
                    >
                        {sub}
                    </Text>
                    {p.total > 0 && c.status !== 'draft' ? (
                        <View importantForAccessibility="no-hide-descendants">
                            <ProgressLine campaign={c} />
                        </View>
                    ) : null}
                </View>
            }
            accessories={
                <StatusPill tone={statusTone(c.status)} label={status} />
            }
        />
    );
});

function ProgressLine({ campaign }: { campaign: Campaign }) {
    const p = progressOf(campaign);
    const { colors } = useTheme();
    return (
        <View
            style={{
                height: 4,
                borderRadius: 2,
                backgroundColor: colors.surfaceSunken,
                overflow: 'hidden',
                flexDirection: 'row',
            }}
        >
            <View
                style={{
                    width: `${(p.total ? (p.done - p.failed) / p.total : 0) * 100}%`,
                    backgroundColor: colors.primary,
                }}
            />
            <View
                style={{
                    width: `${(p.total ? p.failed / p.total : 0) * 100}%`,
                    backgroundColor: colors.danger,
                }}
            />
        </View>
    );
}

/** A row with its long-press menu: open, analytics and the controls. */
function MenuRow({
    campaign: c,
    selected,
    onSelect,
    onAnalytics,
}: {
    campaign: Campaign;
    selected: boolean;
    onSelect: (c: Campaign) => void;
    onAnalytics: (c: Campaign) => void;
}) {
    const { t } = useI18n();
    const controls = useCampaignControls(c);
    const items: MenuItem[] = [
        {
            id: 'open',
            title: t('campaigns.open'),
            icon: 'arrow.up.right.square',
        },
        {
            id: 'analytics',
            title: t('campaigns.showAnalytics'),
            icon: 'chart.bar',
            hidden: c.status === 'draft',
        },
        ...controls.menu,
    ];
    return (
        <ContextMenu
            items={items}
            title={c.name}
            onSelect={(id) => {
                if (id === 'open') onSelect(c);
                else if (id === 'analytics') onAnalytics(c);
                else controls.select(id);
            }}
        >
            {({ onLongPress }) => (
                <CampaignRow
                    campaign={c}
                    selected={selected}
                    onPress={() => onSelect(c)}
                    onLongPress={onLongPress}
                />
            )}
        </ContextMenu>
    );
}

/**
 * Status-filtered campaigns, live, page by page, pull to refresh. The
 * screen's header search narrows the loaded campaigns by name.
 */
export function CampaignList({
    selectedId,
    onSelect,
    onAnalytics,
    query = '',
}: {
    selectedId?: string;
    onSelect: (c: Campaign) => void;
    onAnalytics?: (c: Campaign) => void;
    query?: string;
}) {
    const { t, intl } = useI18n();
    const [status, setStatus] = useState<CampaignStatus | undefined>();
    const list = useCampaignList(status);
    useCampaignsLive();
    const q = query.trim().toLocaleLowerCase(intl);
    const items = useMemo(() => {
        const all = list.data?.pages.flatMap((p) => p.data) ?? [];
        return q
            ? all.filter(
                  (c) =>
                      c.name.toLocaleLowerCase(intl).includes(q) ||
                      c.template_name.toLocaleLowerCase(intl).includes(q),
              )
            : all;
    }, [list.data, q, intl]);
    const header = (
        <ChipBar label={t('campaigns.filter')}>
            <FilterChip
                testID="campaigns-status-all"
                label={t('campaigns.all')}
                selected={!status}
                onPress={() => setStatus(undefined)}
            />
            {CAMPAIGN_STATUSES.filter((s) => s !== 'preparing').map((s) => (
                <FilterChip
                    key={s}
                    testID={`campaigns-status-${s}`}
                    label={t(`campaigns.status.${s}`)}
                    selected={status === s}
                    onPress={() => setStatus(status === s ? undefined : s)}
                />
            ))}
        </ChipBar>
    );
    return (
        <NativeList
            testID="campaigns-list"
            query={list}
            data={items}
            keyExtractor={(c) => c.id}
            extraData={selectedId}
            header={header}
            separatorInset={16 + 44 + 12}
            empty={
                q
                    ? { icon: SearchX, title: t('campaigns.noResults') }
                    : {
                          icon: Megaphone,
                          title: t('campaigns.emptyTitle'),
                          body: status
                              ? t('campaigns.emptyFiltered')
                              : t('campaigns.emptyBody'),
                      }
            }
            renderItem={({ item }) => (
                <MenuRow
                    campaign={item}
                    selected={item.id === selectedId}
                    onSelect={onSelect}
                    onAnalytics={onAnalytics ?? onSelect}
                />
            )}
        />
    );
}
