import { Stack, useRouter } from 'expo-router';
import {
    ChevronDown,
    ChevronUp,
    FileDown,
    GitCompareArrows,
    SlidersHorizontal,
} from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useLayout } from '@/design/layout';
import { useTheme } from '@/design/theme';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { shapeOf, valuesFromParams } from '@/features/templates/params';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { messageView } from '@/features/templates/slots';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/translate';
import { useTimeZone } from '@/ui/date';
import { OfflineBanner } from '@/ui/error-boundary';
import {
    ActionMenu,
    BoxRow,
    ChipBar,
    ErrorNotice,
    FilterChip,
    GroupBox,
    Notice,
    ScrollBody,
    SheetButton,
    StateView,
    type MenuIcon,
} from '@/ui/kit';

import {
    audienceName,
    chanceNote,
    chanceText,
    compareNotes,
    compareRequest,
    differenceValue,
    duration,
    failureRows,
    figureRows,
    messagesOf,
    rateOf,
    replyCurve,
    WINDOWS,
    type CompareColumn,
    type CompareFormat,
    type Comparison,
    type Selection,
} from './compare';
import {
    EXPORT_FORMATS,
    useComparison,
    useComparisonExport,
    wallToInstant,
    type ExportFormat,
    type ExportSelection,
} from './compare-api';
import { ChooseSheet } from './compare-choose';
import {
    CurveChart,
    Matrix,
    SideName,
    Sides,
    Swatch,
    Words,
    type MatrixRow,
} from './compare-parts';
import { LabelChips } from './labels';
import { useCampaignLabels } from './labels-api';
import { count, money, percent } from './model';

/** Wider than a page of text: a tablet's tables use the room. */
const MAX_WIDTH = 1200;

/** The rate behind a row of the key figures, where chance was weighed. */
const RATE_OF: Record<string, string> = {
    delivered: 'delivery',
    read: 'read',
    replied: 'reply',
    positive: 'positive',
    opted_out: 'opt_out',
};

function useCompareFormat(): CompareFormat {
    const { t, intl } = useI18n();
    return useMemo(() => {
        const x = (key: string, vars?: Record<string, string | number>) =>
            t(`compare.x.${key}` as MessageKey, vars);
        const at = (iso: string, options: Intl.DateTimeFormatOptions) =>
            new Intl.DateTimeFormat(intl, {
                ...options,
                timeZone: 'UTC',
            }).format(new Date(iso));
        return {
            x,
            has: (key) => x(key) !== `compare.x.${key}`,
            number: (n) => count(n, intl),
            percent: (v) => percent(v, intl),
            amount: (v, currency) =>
                v == null ? '–' : money(v, currency, intl),
            // The API already gives days and times on the person's clock.
            date: (day) =>
                at(`${day}T12:00:00Z`, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                }),
            time: (hhmm) =>
                at(`2026-01-01T${hhmm}:00Z`, {
                    hour: '2-digit',
                    minute: '2-digit',
                }),
        };
    }, [t, intl]);
}

const EXPORTS: Record<
    ExportFormat,
    {
        icon: MenuIcon;
        title: 'compare.exportPdf' | 'compare.exportXlsx' | 'compare.exportCsv';
    }
> = {
    pdf: { icon: 'doc.richtext', title: 'compare.exportPdf' },
    xlsx: { icon: 'tablecells', title: 'compare.exportXlsx' },
    csv: { icon: 'doc.plaintext', title: 'compare.exportCsv' },
};

/** A header button: a file of what is on the screen, in the share sheet. */
export function ExportButton({
    selection,
    label,
}: {
    selection: ExportSelection;
    label: string;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const { busy, run } = useComparisonExport();
    if (busy)
        return (
            <ActivityIndicator
                testID="compare-exporting"
                color={colors.primary}
                accessibilityLabel={t('compare.preparing')}
                style={{ width: 36, height: 36 }}
            />
        );
    return (
        <ActionMenu
            testID="compare-export"
            label={label}
            title={t('compare.exportHint')}
            items={EXPORT_FORMATS.map((f) => ({
                id: f,
                title: t(EXPORTS[f].title),
                icon: EXPORTS[f].icon,
            }))}
            onSelect={(f) => void run(f as ExportFormat, selection)}
        >
            <View
                style={{
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                <FileDown color={colors.primary} size={22} />
            </View>
        </ActionMenu>
    );
}

/**
 * Campaigns or labels side by side. The numbers and every sentence come from
 * the API's comparison, as in the panel and in the files. A phone shows one
 * figure at a time for all sides; where there is width it is a table.
 */
export function CompareScreen({ initial }: { initial: Selection }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const { split: wide } = useLayout();
    const tz = useTimeZone();
    const [s, setS] = useState(initial);
    const [choosing, setChoosing] = useState(false);
    const labels = useCampaignLabels();
    const q = useComparison(s);
    const c = s.ids.length >= 2 ? q.data : undefined;
    const request = compareRequest(s, (at) => wallToInstant(at, tz.zone));
    const some = Boolean(c?.campaigns.length);
    let body: ReactNode;
    if (labels.missing)
        body = (
            <StateView
                kind="empty"
                testID="compare-unavailable"
                icon={GitCompareArrows}
                title={t('compare.unavailable')}
            />
        );
    else if (s.ids.length < 2)
        body = (
            <StateView
                kind="empty"
                testID="compare-start"
                icon={GitCompareArrows}
                title={
                    s.ids.length === 1
                        ? t('compare.oneMore')
                        : t('compare.startTitle')
                }
                body={t('compare.startText')}
                action={{
                    label: t('compare.kind'),
                    onPress: () => setChoosing(true),
                }}
            />
        );
    else if (q.isError)
        body = (
            <>
                <ErrorNotice
                    title={errorMessage(t, q.error)}
                    onRetry={() => void q.refetch()}
                />
                <SheetButton
                    plain
                    testID="compare-change"
                    label={t('compare.summary')}
                    onPress={() => setChoosing(true)}
                />
            </>
        );
    else if (!c) body = <StateView kind="loading" />;
    else
        body = (
            <>
                <Chosen c={c} onChange={() => setChoosing(true)} />
                <ChipBarFor
                    label={t('compare.x.window')}
                    footer={t(s.window ? 'compare.windowHint' : 'compare.x.w0')}
                >
                    {WINDOWS.map((w) => (
                        <FilterChip
                            key={w}
                            testID={`compare-window-${w}`}
                            label={t(`compare.s${w}`)}
                            selected={s.window === w}
                            onPress={() => setS({ ...s, window: w })}
                        />
                    ))}
                </ChipBarFor>
                {some ? (
                    <View
                        style={{
                            gap: spacing.lg,
                            opacity: q.isPlaceholderData ? 0.55 : 1,
                        }}
                    >
                        <Results c={c} wide={wide} />
                    </View>
                ) : (
                    <StateView
                        kind="empty"
                        testID="compare-nothing"
                        icon={GitCompareArrows}
                        title={t('compare.emptyResult')}
                    />
                )}
            </>
        );
    return (
        <View testID="compare-screen" style={{ flex: 1 }}>
            <Stack.Screen
                options={{
                    title: t('compare.x.compare_title'),
                    headerRight:
                        some && !q.isPlaceholderData && !q.isError
                            ? () => (
                                  <ExportButton
                                      label={t('compare.export')}
                                      selection={request}
                                  />
                              )
                            : undefined,
                }}
            />
            <OfflineBanner />
            <ScrollBody
                grouped
                padded={false}
                testID="compare-body"
                refreshing={q.isRefetching && !q.isPlaceholderData}
                onRefresh={
                    s.ids.length >= 2 ? () => void q.refetch() : undefined
                }
            >
                <View
                    style={{
                        flexGrow: 1,
                        width: '100%',
                        maxWidth: MAX_WIDTH,
                        alignSelf: 'center',
                        gap: spacing.lg,
                        paddingHorizontal: spacing.lg,
                        paddingTop: spacing.md,
                    }}
                >
                    {body}
                </View>
            </ScrollBody>
            {choosing ? (
                <ChooseSheet
                    value={s}
                    onClose={() => setChoosing(false)}
                    onDone={(next) => {
                        setS(next);
                        setChoosing(false);
                    }}
                />
            ) : null}
        </View>
    );
}

/** What is compared, and the button that changes it. */
function Chosen({ c, onChange }: { c: Comparison; onChange: () => void }) {
    const { t } = useI18n();
    const { spacing, colors } = useTheme();
    const f = useCompareFormat();
    const span =
        c.from || c.to
            ? [c.from, c.to]
                  .map((at, i) =>
                      at
                          ? f.date(
                                // The end is the midnight after the last day.
                                dayIn(at, c.timezone, i === 1 ? -1 : 0),
                            )
                          : '…',
                  )
                  .join(' – ')
            : '';
    return (
        <GroupBox testID="compare-chosen-box" title={f.x('selection')}>
            <View style={{ gap: spacing.md }}>
                <View style={{ gap: 6 }}>
                    {c.columns.map((k, i) => (
                        <SideName key={k.id} i={i} name={k.name} strong />
                    ))}
                </View>
                {c.within.length ? (
                    <Words muted role="footnote">
                        {`${f.x('within')}: ${c.within.map((l) => l.name).join(', ')}`}
                    </Words>
                ) : null}
                {span ? (
                    <Words muted role="footnote">
                        {`${f.x('period')}: ${span}`}
                    </Words>
                ) : null}
                <Pressable
                    testID="compare-change"
                    role="button"
                    onPress={onChange}
                    hitSlop={8}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        minHeight: 32,
                    }}
                >
                    <SlidersHorizontal color={colors.primary} size={18} />
                    <Words style={{ color: colors.primary, fontWeight: '600' }}>
                        {t('compare.summary')}
                    </Words>
                </Pressable>
            </View>
        </GroupBox>
    );
}

/** The day (YYYY-MM-DD) of an instant in a zone, moved by some days. */
function dayIn(iso: string, zone: string, move: number): string {
    const at = new Date(Date.parse(iso) + move * 86_400_000);
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(at);
}

/** Chips over the page's full width, with a line of explanation. */
function ChipBarFor({
    label,
    footer,
    children,
}: {
    label: string;
    footer?: string;
    children: ReactNode;
}) {
    const { spacing } = useTheme();
    return (
        <View style={{ gap: 2 }}>
            <View style={{ marginHorizontal: -spacing.lg }}>
                <ChipBar label={label}>{children}</ChipBar>
            </View>
            {footer ? (
                <Words muted role="footnote">
                    {footer}
                </Words>
            ) : null}
        </View>
    );
}

function Results({ c, wide }: { c: Comparison; wide: boolean }) {
    const f = useCompareFormat();
    return (
        <>
            <SidesBehind c={c} f={f} wide={wide} />
            <Chances c={c} f={f} />
            <KeyFigures c={c} f={f} wide={wide} />
            <Curve c={c} f={f} />
            <Differences c={c} f={f} wide={wide} />
            <Failures c={c} f={f} wide={wide} />
            <Messages c={c} f={f} wide={wide} />
            <GroupBox title={f.x('notes')} testID="compare-notes">
                <View style={{ gap: 8 }}>
                    {compareNotes(c, f).map((n) => (
                        <View key={n} style={{ flexDirection: 'row', gap: 8 }}>
                            <Words muted>•</Words>
                            <Words muted style={{ flex: 1 }}>
                                {n}
                            </Words>
                        </View>
                    ))}
                </View>
            </GroupBox>
        </>
    );
}

type PartProps = { c: Comparison; f: CompareFormat; wide: boolean };

/** What stands behind each side; a label's campaigns open below its name. */
function SidesBehind({ c, f, wide }: PartProps) {
    const { t } = useI18n();
    const { spacing, colors } = useTheme();
    const router = useRouter();
    const [open, setOpen] = useState<string>();
    const go = (id: string) => router.push(`/campaigns/${id}` as never);
    return (
        <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}
        >
            {c.columns.map((k, i) => {
                const one =
                    c.kind === 'campaigns'
                        ? c.campaigns.find((y) => y.id === k.id)
                        : undefined;
                const reply = rateOf(k.figures, 'reply');
                const behind = [...k.campaign_ids, ...k.waiting_ids];
                const shown = open === k.id;
                const Arrow = shown ? ChevronUp : ChevronDown;
                return (
                    <GroupBox
                        key={k.id}
                        testID="compare-column"
                        style={{
                            flexGrow: 1,
                            flexBasis: wide ? 280 : '100%',
                        }}
                    >
                        <View style={{ gap: spacing.sm }}>
                            {k.group ? (
                                <Words muted role="footnote">
                                    {k.group}
                                </Words>
                            ) : null}
                            {one ? (
                                <Pressable
                                    role="link"
                                    accessibilityLabel={k.name}
                                    onPress={() => go(k.id)}
                                    hitSlop={8}
                                >
                                    <SideName i={i} name={k.name} strong />
                                </Pressable>
                            ) : (
                                <SideName i={i} name={k.name} strong />
                            )}
                            <View
                                accessible
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    alignItems: 'baseline',
                                    columnGap: 8,
                                }}
                            >
                                <Words role="title">
                                    {f.percent(reply.value)}
                                </Words>
                                <Words muted role="footnote">
                                    {`${f.x('rate_reply')} (${t('compare.of', {
                                        count: f.number(reply.count),
                                        total: f.number(reply.of),
                                    })})`}
                                </Words>
                            </View>
                            {one ? (
                                <CampaignFacts k={one} f={f} />
                            ) : (
                                <>
                                    <Words muted>
                                        {t('compare.behind', {
                                            campaigns: f.number(
                                                k.campaign_ids.length,
                                            ),
                                            people: f.number(
                                                k.figures.audience,
                                            ),
                                        })}
                                    </Words>
                                    {k.waiting_ids.length ? (
                                        <Words muted role="footnote">
                                            {t('compare.waitingShort', {
                                                count: f.number(
                                                    k.waiting_ids.length,
                                                ),
                                            })}
                                        </Words>
                                    ) : null}
                                    {behind.length ? (
                                        <Pressable
                                            testID={`compare-open-${k.id}`}
                                            role="button"
                                            accessibilityState={{
                                                expanded: shown,
                                            }}
                                            onPress={() =>
                                                setOpen(
                                                    shown ? undefined : k.id,
                                                )
                                            }
                                            hitSlop={6}
                                            style={{
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 6,
                                                minHeight: 32,
                                            }}
                                        >
                                            <Words
                                                style={{
                                                    color: colors.primary,
                                                    fontWeight: '600',
                                                }}
                                            >
                                                {t(
                                                    shown
                                                        ? 'compare.hideCampaigns'
                                                        : 'compare.showCampaigns',
                                                )}
                                            </Words>
                                            <Arrow
                                                color={colors.primary}
                                                size={16}
                                            />
                                        </Pressable>
                                    ) : null}
                                    {shown ? (
                                        <View
                                            style={{
                                                marginHorizontal: -spacing.lg,
                                                marginBottom: -spacing.lg,
                                            }}
                                        >
                                            {behind.map((id) => (
                                                <Behind
                                                    key={id}
                                                    k={c.campaigns.find(
                                                        (y) => y.id === id,
                                                    )}
                                                    f={f}
                                                    onPress={() => go(id)}
                                                />
                                            ))}
                                        </View>
                                    ) : null}
                                </>
                            )}
                        </View>
                    </GroupBox>
                );
            })}
        </View>
    );
}

function Behind({
    k,
    f,
    onPress,
}: {
    k: Comparison['campaigns'][number] | undefined;
    f: CompareFormat;
    onPress: () => void;
}) {
    const { t } = useI18n();
    const tz = useTimeZone();
    if (!k) return null;
    const reply = rateOf(k.figures, 'reply');
    return (
        <BoxRow
            testID={`compare-behind-${k.id}`}
            title={k.name}
            note={[
                tz.format(k.started_at),
                `${f.x('audience')}: ${f.number(k.figures.audience)}`,
                k.window_reached
                    ? `${f.x('rate_reply')}: ${f.percent(reply.value)} (${f.number(reply.count)} / ${f.number(reply.of)})`
                    : t('compare.notCounted'),
            ].join('\n')}
            noteLines={4}
            onPress={onPress}
        />
    );
}

function CampaignFacts({
    k,
    f,
}: {
    k: Comparison['campaigns'][number];
    f: CompareFormat;
}) {
    const { t } = useI18n();
    const tz = useTimeZone();
    const facts = [
        ['started', tz.format(k.started_at)],
        ['diff_duration', duration(f.x, f.number, k.duration_seconds / 60)],
        ['target', audienceName(k.audience.kind, k.audience.name, f)],
        ['phone_number', k.phone_number || '–'],
    ] as const;
    return (
        <View style={{ gap: 4 }}>
            {facts.map(([key, v]) => (
                <Words key={key} role="footnote">
                    <Words role="footnote" muted>
                        {f.x(key)}:{' '}
                    </Words>
                    {v}
                </Words>
            ))}
            <LabelChips labels={k.labels} />
            {k.window_reached ? null : (
                <Notice title={t('compare.notCounted')} />
            )}
        </View>
    );
}

function Chances({ c, f }: { c: Comparison; f: CompareFormat }) {
    const { spacing } = useTheme();
    if (!c.chances.length) return null;
    const lines = c.chances
        .map((v) => ({ v, text: chanceText(c, v.metric, f.x) }))
        .filter((l) => l.text);
    return (
        <GroupBox
            testID="compare-chances"
            title={f.x('chance_title')}
            footer={lines.length ? chanceNote(c, f.x) : undefined}
        >
            {lines.length ? (
                <View style={{ gap: spacing.md }}>
                    {lines.map(({ v, text }) => {
                        const i = c.columns.findIndex((k) => k.id === v.leader);
                        return (
                            <View key={v.metric} accessible style={{ gap: 2 }}>
                                <Words style={{ fontWeight: '600' }}>
                                    {f.x(`rate_${v.metric}`)}
                                </Words>
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}
                                >
                                    {i >= 0 ? <Swatch i={i} /> : null}
                                    <Words
                                        muted={v.verdict !== 'likely'}
                                        style={{ flex: 1 }}
                                    >
                                        {text}
                                    </Words>
                                </View>
                            </View>
                        );
                    })}
                </View>
            ) : (
                <Words muted>{chanceNote(c, f.x)}</Words>
            )}
        </GroupBox>
    );
}

function KeyFigures({ c, f, wide }: PartProps) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const [metric, setMetric] = useState('replied');
    const rows: MatrixRow[] = figureRows(
        c.columns.map((k) => k.figures),
        f,
    ).map((r) => {
        const v = c.chances.find((y) => y.metric === RATE_OF[r.id]);
        return {
            ...r,
            leader:
                v?.verdict === 'likely'
                    ? c.columns.findIndex((k) => k.id === v.leader)
                    : undefined,
        };
    });
    const hint = `${f.x('window')}: ${f.x(`w${c.window_hours}`)}. ${f.x('bars_hint')}`;
    if (wide)
        return (
            <GroupBox title={f.x('key_figures')} footer={hint}>
                <Matrix
                    wide
                    rows={rows}
                    columns={c.columns}
                    testID="compare-figures"
                />
            </GroupBox>
        );
    // Another selection may not have the figure that was chosen.
    const row = rows.find((r) => r.id === metric) ?? rows[0]!;
    return (
        <View style={{ gap: spacing.xs }}>
            <ChipBarFor label={t('compare.metric')}>
                {rows.map((r) => (
                    <FilterChip
                        key={r.id}
                        testID={`compare-metric-${r.id}`}
                        label={r.label}
                        selected={r.id === row.id}
                        onPress={() => setMetric(r.id)}
                    />
                ))}
            </ChipBarFor>
            <GroupBox testID="compare-figures" title={row.label} footer={hint}>
                <Sides row={row} columns={c.columns} />
            </GroupBox>
        </View>
    );
}

function Curve({ c, f }: { c: Comparison; f: CompareFormat }) {
    const { t } = useI18n();
    const points = useMemo(() => replyCurve(c.columns), [c.columns]);
    return (
        <GroupBox
            title={f.x('reply_curve')}
            footer={points.length ? t('compare.app.pick') : undefined}
        >
            {points.length ? (
                <CurveChart
                    points={points}
                    columns={c.columns}
                    label={f.x('reply_curve')}
                    hour={(n) => f.x('u_hour', { n: f.number(n) })}
                    percent={f.percent}
                />
            ) : (
                <Words muted>{t('compare.noReplies')}</Words>
            )}
        </GroupBox>
    );
}

function Differences({ c, f, wide }: PartProps) {
    if (c.columns.length < 2) return null;
    return (
        <GroupBox title={f.x('diff_title')}>
            {c.differences.length ? (
                <Matrix
                    testID="compare-differences"
                    wide={wide}
                    columns={c.columns}
                    rows={c.differences.map((d) => ({
                        id: `diff-${d.kind}`,
                        label: f.has(`diff_${d.kind}`)
                            ? f.x(`diff_${d.kind}`)
                            : f.x('other'),
                        cells: c.columns.map((_, i) => ({
                            main:
                                (d.values[i] ?? [])
                                    .map((v) => differenceValue(d.kind, v, f))
                                    .join(', ') || '–',
                        })),
                    }))}
                />
            ) : (
                <Words muted>{f.x('diff_none')}</Words>
            )}
        </GroupBox>
    );
}

function Failures({ c, f, wide }: PartProps) {
    const { t } = useI18n();
    const rows = failureRows(c.columns, f);
    const share = (n: number, k: CompareColumn) =>
        n > 0 ? f.percent(n / k.figures.failed) : undefined;
    return (
        <GroupBox title={f.x('failures')}>
            {rows.length ? (
                <Matrix
                    testID="compare-failures"
                    wide={wide}
                    columns={c.columns}
                    rows={rows.map((r) => ({
                        id: `fail-${r.id}`,
                        label: r.label,
                        cells: r.counts.map((n, i) => ({
                            main: f.number(n),
                            sub: share(n, c.columns[i]!),
                        })),
                    }))}
                />
            ) : (
                <Words muted>{t('compare.noFailures')}</Words>
            )}
        </GroupBox>
    );
}

/** The different messages, as they were sent, with their variables. */
function Messages({ c, f, wide }: PartProps) {
    const { ws } = useApi();
    const { spacing } = useTheme();
    const headers = useAuthHeaders(ws);
    const messages = useMemo(() => messagesOf(c), [c]);
    return (
        <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}
        >
            {messages.map(({ template: m, names }) => {
                const template = {
                    id: '',
                    name: m.name,
                    language: m.language,
                    category: m.category,
                    components: m.components,
                    parameter_format: '',
                } as unknown as Schemas['Template'];
                const shape = shapeOf(template);
                const values = valuesFromParams(m.params, shape);
                const vars = [
                    ...Object.entries(values.header),
                    ...Object.entries(values.body),
                ].filter(([, v]) => v);
                const category = `c_${m.category.toLowerCase()}`;
                return (
                    <GroupBox
                        key={names.join('|')}
                        testID="compare-message"
                        verbatim
                        title={names.join(', ')}
                        padded={m.missing}
                        footer={[
                            `${m.name} (${m.language})`,
                            m.category &&
                                (f.has(category) ? f.x(category) : m.category),
                            `${f.x('h_label')}: ${f.has(`h_${m.header}`) ? f.x(`h_${m.header}`) : m.header}`,
                            vars.length
                                ? `${f.x('variables')}: ${vars
                                      .map(([k, v]) => `{{${k}}} = ${v}`)
                                      .join(', ')}`
                                : '',
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                        style={{
                            flexGrow: 1,
                            flexShrink: 1,
                            flexBasis: wide ? 320 : '100%',
                        }}
                    >
                        {m.missing ? (
                            <Words muted>{f.x('template_missing')}</Words>
                        ) : (
                            <TemplatePreviewBubble
                                label={f.x('messages')}
                                ws={ws}
                                headers={headers}
                                view={messageView(
                                    template,
                                    values,
                                    undefined,
                                    (id) => libraryAssetUrl(ws, id),
                                )}
                            />
                        )}
                    </GroupBox>
                );
            })}
        </View>
    );
}
