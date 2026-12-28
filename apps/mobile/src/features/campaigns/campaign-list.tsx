import {
    CalendarClock,
    CircleCheck,
    CirclePause,
    CircleSlash,
    Clock,
    Hourglass,
    Megaphone,
    PencilLine,
    SearchX,
    Send,
    TriangleAlert,
    UsersRound,
    type LucideIcon,
} from 'lucide-react-native';
import { memo, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import type { Translate } from '@/i18n/translate';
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
import { useAudienceName } from './audience-name';
import { useCampaignControls } from './controls';
import {
    CAMPAIGN_FILTERS,
    count,
    percent,
    progressOf,
    resendText,
    statusText,
    resultsOf,
    statusTone,
    type Campaign,
    type CampaignFilter,
    type CampaignStatus,
} from './model';
import { StatusPill } from './pills';
import { ProgressBar } from './results';

const STATUS_ICON: Record<CampaignStatus, LucideIcon> = {
    draft: PencilLine,
    scheduled: CalendarClock,
    preparing: Send,
    running: Send,
    paused: CirclePause,
    paused_limit: Hourglass,
    completed: CircleCheck,
    cancelled: CircleSlash,
    failed: TriangleAlert,
};

/** The status as a round mark at the row's start. */
function CampaignMark({ status }: { status: CampaignStatus }) {
    const { colors } = useTheme();
    const Icon = STATUS_ICON[status];
    const [bg, ink] = {
        primary: [colors.primarySoft, colors.onPrimarySoft],
        success: [colors.successSoft, colors.onSuccessSoft],
        warning: [colors.warningSoft, colors.onWarningSoft],
        danger: [colors.dangerSoft, colors.onDangerSoft],
        neutral: [colors.surfaceSunken, colors.textMuted],
        ai: [colors.surfaceSunken, colors.textMuted],
    }[statusTone(status)];
    return (
        <View
            style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: bg,
            }}
        >
            <Icon color={ink} size={20} />
        </View>
    );
}

function Fact({
    icon: Icon,
    children,
}: {
    icon: LucideIcon;
    children: string;
}) {
    const { colors } = useTheme();
    return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon color={colors.textMuted} size={14} />
            <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.textMuted, flexShrink: 1 },
                ]}
            >
                {children}
            </Text>
        </View>
    );
}

/** When it starts, started or ended, whichever counts for its status. */
function timeOf(
    t: Translate,
    c: Campaign,
    format: (at: string) => string,
): string {
    if (c.status === 'scheduled' && c.scheduled_at)
        return t('campaigns.scheduledFor', { when: format(c.scheduled_at) });
    if (c.finished_at)
        return t('campaigns.endedOn', { when: format(c.finished_at) });
    if (c.started_at)
        return t('campaigns.startedOn', { when: format(c.started_at) });
    return t('campaigns.createdOn', { when: format(c.created_at) });
}

const SHORT: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
};

/**
 * One campaign at a glance: its status, who gets it, when, how far it is
 * while it sends, and its result once something was delivered.
 */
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
    const { colors, spacing } = useTheme();
    const tz = useTimeZone();
    const audience = useAudienceName(c.audience);
    const p = progressOf(c);
    const r = resultsOf([c]);
    const status = statusText(t, c);
    const started = c.status !== 'draft' && c.status !== 'scheduled';
    const open =
        started && !['completed', 'cancelled', 'failed'].includes(c.status);
    const who = [
        audience.name ?? audience.kind,
        p.total > 0 && !c.audience.contact_ids
            ? t('campaigns.recipients', { count: p.total })
            : null,
    ]
        .filter(Boolean)
        .join(' · ');
    const when = timeOf(t, c, (at) => tz.format(at, SHORT));
    const progress =
        open && p.total > 0
            ? t('campaigns.rowProgress', {
                  done: count(p.done, intl),
                  total: count(p.round, intl),
              })
            : null;
    const resends = open
        ? resendText(t, p.waiting, c.progress?.next_retry_at, (at) =>
              tz.format(at, SHORT),
          )
        : null;
    const result =
        started && r.sent > 0
            ? ([
                  ['delivered', r.rates.delivery],
                  ['read', r.rates.read],
                  ['replied', r.rates.reply],
              ] as const)
            : [];
    return (
        <Cell
            testID={`campaign-row-${c.id}`}
            leading={<CampaignMark status={c.status} />}
            title={c.name}
            accessibilityLabel={[
                c.name,
                status,
                who,
                when,
                progress,
                resends,
                ...result.map(
                    ([k, v]) =>
                        `${t(`campaigns.stats.${k}`)} ${percent(v, intl)}`,
                ),
            ]
                .filter(Boolean)
                .join(', ')}
            selected={selected}
            onPress={onPress}
            onLongPress={onLongPress}
            subtitle={
                <View style={{ gap: 4, paddingTop: 2 }}>
                    <Fact icon={UsersRound}>{who}</Fact>
                    <Fact icon={Clock}>{when}</Fact>
                    {progress ? (
                        <View style={{ gap: 4, paddingTop: 4 }}>
                            <ProgressBar
                                done={p.done}
                                failed={p.failed}
                                total={p.round}
                            />
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.footnote,
                                    { color: colors.textMuted },
                                ]}
                            >
                                {progress}
                            </Text>
                            {resends ? (
                                <Text
                                    testID={`campaign-resends-${c.id}`}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {resends}
                                </Text>
                            ) : null}
                        </View>
                    ) : null}
                    {result.length ? (
                        <View
                            style={{
                                flexDirection: 'row',
                                flexWrap: 'wrap',
                                columnGap: spacing.md,
                                rowGap: 2,
                                paddingTop: 2,
                            }}
                        >
                            {result.map(([k, v]) => (
                                <Text
                                    key={k}
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.footnote,
                                        { color: colors.textMuted },
                                    ]}
                                >
                                    {t(`campaigns.stats.${k}`)}{' '}
                                    <Text
                                        style={{
                                            color: colors.text,
                                            fontWeight: '600',
                                        }}
                                    >
                                        {percent(v, intl)}
                                    </Text>
                                </Text>
                            ))}
                        </View>
                    ) : null}
                    {r.failed > 0 ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color: colors.danger },
                            ]}
                        >
                            {t('campaigns.failedCount', {
                                count: r.failed,
                            })}
                        </Text>
                    ) : null}
                </View>
            }
            accessories={
                <StatusPill tone={statusTone(c.status)} label={status} />
            }
        />
    );
});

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
    const [filter, setFilter] = useState<CampaignFilter>('all');
    const list = useCampaignList(filter);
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
            {CAMPAIGN_FILTERS.map((f) => (
                <FilterChip
                    key={f}
                    testID={`campaigns-status-${f}`}
                    label={t(`campaigns.filters.${f}`)}
                    selected={filter === f}
                    onPress={() => setFilter(f)}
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
                          title: t(
                              filter === 'all'
                                  ? 'campaigns.emptyTitle'
                                  : 'campaigns.emptyFiltered',
                          ),
                          body:
                              filter === 'all'
                                  ? t('campaigns.emptyBody')
                                  : undefined,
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
