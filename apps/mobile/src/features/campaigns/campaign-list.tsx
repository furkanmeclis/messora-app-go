import {
    CalendarClock,
    ChevronDown,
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
import { useCan } from '@/api/use-api';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import type { Translate } from '@/i18n/translate';
import { useTimeZone } from '@/ui/date';
import {
    Cell,
    ChipBar,
    ChoiceMark,
    ContextMenu,
    FilterChip,
    FLOATING_BAR_SPACE,
    MAX_FONT_SCALE,
    NativeList,
    systemType,
    type MenuItem,
} from '@/ui/kit';

import { useCampaignList, useCampaignsLive, type ListNarrow } from './api';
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
import {
    isFiltered,
    LabelChips,
    LabelFilterSheet,
    ManageLabelsSheet,
    NO_LABEL_FILTER,
    CampaignLabelsSheet,
    type LabelFilterValue,
} from './labels';
import { useCampaignLabels } from './labels-api';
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
    selecting,
    onPress,
    onLongPress,
}: {
    campaign: Campaign;
    /** The open one, or ticked while `selecting`. */
    selected?: boolean;
    selecting?: boolean;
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
            leading={
                selecting ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                        }}
                    >
                        <ChoiceMark kind="checkbox" on={Boolean(selected)} />
                        <CampaignMark status={c.status} />
                    </View>
                ) : (
                    <CampaignMark status={c.status} />
                )
            }
            title={c.name}
            accessibilityLabel={[
                c.name,
                ...(selecting
                    ? [t(selected ? 'contacts.checked' : 'contacts.notChecked')]
                    : []),
                status,
                ...(c.labels?.length
                    ? [
                          `${t('compare.x.labels')}: ${c.labels.map((l) => l.name).join(', ')}`,
                      ]
                    : []),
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
                    <LabelChips labels={c.labels} max={3} />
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
    onLabels,
    onStartSelect,
}: {
    campaign: Campaign;
    selected: boolean;
    onSelect: (c: Campaign) => void;
    onAnalytics: (c: Campaign) => void;
    onLabels?: (c: Campaign) => void;
    onStartSelect?: (c: Campaign) => void;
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
        {
            id: 'labels',
            title: t('compare.labels.edit'),
            icon: 'tag',
            hidden: !onLabels,
        },
        {
            id: 'select',
            title: t('compare.app.select'),
            icon: 'checkmark.circle',
            hidden: !onStartSelect,
        },
        ...controls.menu,
    ];
    return (
        <>
            {controls.sheet}
            <ContextMenu
                items={items}
                title={c.name}
                onSelect={(id) => {
                    if (id === 'open') onSelect(c);
                    else if (id === 'analytics') onAnalytics(c);
                    else if (id === 'labels') onLabels?.(c);
                    else if (id === 'select') onStartSelect?.(c);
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
        </>
    );
}

/**
 * The campaigns of a status, labels and the header's search, live, page by
 * page, pull to refresh. The server searches names, templates and labels; one
 * that is older than labels cannot, so then the loaded campaigns are narrowed
 * here and everything about labels stays away. With `ticked` the rows are
 * being selected: they show a check and a tap ticks them.
 */
export function CampaignList({
    selectedId,
    onSelect,
    onAnalytics,
    ticked,
    onTick,
    onStartSelect,
    query = '',
}: {
    selectedId?: string;
    onSelect: (c: Campaign) => void;
    onAnalytics?: (c: Campaign) => void;
    /** The selected campaigns while selecting. */
    ticked?: readonly string[];
    onTick?: (c: Campaign) => void;
    onStartSelect?: (c: Campaign) => void;
    query?: string;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const [filter, setFilter] = useState<CampaignFilter>('all');
    const [byLabel, setByLabel] = useState<LabelFilterValue>(NO_LABEL_FILTER);
    const [sheet, setSheet] = useState<'filter' | 'manage'>();
    const [labelling, setLabelling] = useState<Campaign>();
    const can = useCan();
    const labels = useCampaignLabels();
    const server = labels.supported;
    const q = fold(query.trim());
    const narrow = useMemo(() => {
        const text = query.trim().slice(0, 100);
        const n: ListNarrow = {
            ...(text ? { q: text } : {}),
            ...(byLabel.match === 'none' ? { label_match: 'none' } : {}),
            ...(byLabel.ids.length
                ? { label_ids: byLabel.ids, label_match: byLabel.match }
                : {}),
        };
        return server && Object.keys(n).length ? n : undefined;
    }, [server, query, byLabel]);
    const list = useCampaignList(filter, narrow);
    useCampaignsLive();
    const items = useMemo(() => {
        const all = list.data?.pages.flatMap((p) => p.data) ?? [];
        return q && !server
            ? all.filter((c) =>
                  fold(`${c.name} ${c.template_name}`).includes(q),
              )
            : all;
    }, [list.data, q, server]);
    const filtered = isFiltered(byLabel);
    const chosen = labels.labels.filter((l) => byLabel.ids.includes(l.id));
    const canLabel = server && can('campaigns.create');
    const header = (
        <ChipBar label={t('campaigns.filter')}>
            {server ? (
                <FilterChip
                    testID="campaigns-labels"
                    label={
                        byLabel.match === 'none'
                            ? t('compare.labels.unlabelled')
                            : chosen.length
                              ? chosen.map((l) => l.name).join(', ')
                              : t('compare.x.labels')
                    }
                    selected={filtered}
                    trailing={
                        <ChevronDown
                            color={
                                filtered
                                    ? colors.onPrimarySoft
                                    : colors.textMuted
                            }
                            size={14}
                        />
                    }
                    onPress={() => setSheet('filter')}
                />
            ) : null}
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
        <>
            <NativeList
                testID="campaigns-list"
                query={list}
                data={items}
                keyExtractor={(c) => c.id}
                extraData={`${selectedId}|${ticked?.join(',')}`}
                bottomExtra={ticked ? FLOATING_BAR_SPACE : 0}
                header={header}
                separatorInset={16 + 44 + 12 + (ticked ? 36 : 0)}
                empty={
                    q
                        ? { icon: SearchX, title: t('campaigns.noResults') }
                        : filtered
                          ? {
                                icon: SearchX,
                                title: t('compare.labels.noMatch'),
                                action: {
                                    label: t('compare.labels.clear'),
                                    onPress: () => setByLabel(NO_LABEL_FILTER),
                                },
                            }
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
                renderItem={({ item }) =>
                    ticked ? (
                        <CampaignRow
                            campaign={item}
                            selecting
                            selected={ticked.includes(item.id)}
                            onPress={() => onTick?.(item)}
                        />
                    ) : (
                        <MenuRow
                            campaign={item}
                            selected={item.id === selectedId}
                            onSelect={onSelect}
                            onAnalytics={onAnalytics ?? onSelect}
                            onLabels={canLabel ? setLabelling : undefined}
                            onStartSelect={server ? onStartSelect : undefined}
                        />
                    )
                }
            />
            {sheet === 'filter' ? (
                <LabelFilterSheet
                    value={byLabel}
                    onChange={setByLabel}
                    onClose={() => setSheet(undefined)}
                    onManage={canLabel ? () => setSheet('manage') : undefined}
                />
            ) : null}
            {sheet === 'manage' ? (
                <ManageLabelsSheet onClose={() => setSheet(undefined)} />
            ) : null}
            {labelling ? (
                <CampaignLabelsSheet
                    campaign={labelling}
                    onClose={() => setLabelling(undefined)}
                />
            ) : null}
        </>
    );
}
