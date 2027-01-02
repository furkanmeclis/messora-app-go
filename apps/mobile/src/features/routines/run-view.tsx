import { useRouter } from 'expo-router';
import {
    ArrowDown,
    ArrowUp,
    BookPlus,
    CalendarClock,
    Check,
    ChevronRight,
    CircleHelp,
    Clock,
    Headset,
    MessageSquareText,
    Plus,
    UserX,
    type LucideIcon,
} from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { useTheme } from '@/design/theme';
import { handOver } from '@/features/assistant/first-message';
import type { OraHue } from '@/features/assistant/look';
import { OraLive, OraMono } from '@/features/assistant/ora-icon';
import type { OraState } from '@/features/assistant/ora-state';
import { BlockTitle, HueBox } from '@/features/assistant/parts';
import { useI18n } from '@/i18n/i18n';
import { formatIn, useTimeZone } from '@/ui/date';
import {
    MAX_FONT_SCALE,
    NativeSheet,
    SheetButton,
    StateView,
    systemType,
} from '@/ui/kit';
import { MessoraMark } from '@/ui/logo';

import { useRoutines, useRun } from './api';
import { jobLook } from './jobs';
import {
    creditsUsed,
    figureLabel,
    inWork,
    nameOf,
    reasonLabel,
    runProblem,
    runText,
    screenOf,
    type Run,
} from './logic';
import {
    changeTone,
    comparedWith,
    sinceYesterday,
    splitComment,
    unevenPeriods,
    type Summary,
} from './night';

const FIGURES: Record<string, { icon: LucideIcon; hue: OraHue }> = {
    waiting: { icon: Clock, hue: 'orange' },
    unanswered: { icon: CircleHelp, hue: 'violet' },
    handovers: { icon: Headset, hue: 'cyan' },
    team_silent: { icon: UserX, hue: 'pink' },
    ai_replies: { icon: MessageSquareText, hue: 'indigo' },
};

/** One run: how it went, and the figures of a summary. */
export function RunSheet({ id, onClose }: { id: string; onClose: () => void }) {
    const { t, intl } = useI18n();
    const { zone } = useTimeZone();
    const router = useRouter();
    const run = useRun(id);
    const gone = run.error instanceof ApiError && run.error.status === 404;
    const r = run.data;
    const look = r ? jobLook(t, r) : null;
    const when = (iso: string) =>
        formatIn(iso, zone, intl, { dateStyle: 'medium', timeStyle: 'short' });
    const go = (href: string) => {
        onClose();
        router.push(href as never);
    };
    return (
        <NativeSheet
            testID="routine-run"
            visible
            onClose={onClose}
            size={r && !r.summary ? 'auto' : 'full'}
            title={r ? nameOf(t, r) : t('routines.title')}
            subtitle={
                r?.summary
                    ? t('routines.summary.period', {
                          from: when(r.summary.from),
                          to: when(r.summary.to),
                      })
                    : r
                      ? when(r.due_at)
                      : undefined
            }
            leading={
                look ? (
                    <HueBox icon={look.icon} hue={look.hue} size={46} />
                ) : undefined
            }
            action={
                r?.thread_id
                    ? {
                          testID: 'routine-chat',
                          icon: MessageSquareText,
                          label: t(
                              r.waits_for_approval
                                  ? 'routines.reviewInChat'
                                  : 'routines.openChat',
                          ),
                          onPress: () => go(`/assistant/${r.thread_id}`),
                      }
                    : r && !r.summary
                      ? {
                            testID: 'routine-run-close',
                            icon: Check,
                            label: t('common.done'),
                            onPress: onClose,
                        }
                      : undefined
            }
        >
            {r ? (
                <RunBody run={r} when={when} onGo={go} />
            ) : run.isError ? (
                <StateView
                    kind="error"
                    title={gone ? t('routines.gone') : undefined}
                    onRetry={gone ? undefined : () => void run.refetch()}
                />
            ) : (
                <StateView kind="loading" />
            )}
        </NativeSheet>
    );
}

/** What Ora says about the run, in a card with its icon. */
function OraCard({
    state,
    tone,
    title,
    body,
    children,
    testID,
}: {
    state: OraState;
    tone: 'primarySoft' | 'warningSoft' | 'surfaceSunken';
    title: string;
    body?: string;
    children?: ReactNode;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            testID={testID}
            style={{
                flexDirection: 'row',
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: 18,
                backgroundColor: colors[tone],
            }}
        >
            <OraLive state={state} size={26} />
            <View style={{ flex: 1, gap: 4 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.bodyStrong, { color: colors.text }]}
                >
                    {title}
                </Text>
                {body ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[systemType.subhead, { color: colors.text }]}
                    >
                        {body}
                    </Text>
                ) : null}
                {children}
            </View>
        </View>
    );
}

function RunBody({
    run,
    when,
    onGo,
}: {
    run: Run;
    when: (iso: string) => string;
    onGo: (href: string) => void;
}) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const routine = useRoutines().data?.find((x) => x.id === run.routine_id);
    const note = { ...systemType.footnote, color: colors.textMuted };
    const credits = creditsUsed(t, run.credits, intl);
    const s: Summary | undefined = run.summary;
    if (s) return <Night run={run} summary={s} when={when} onGo={onGo} />;
    const bad = ['failed', 'skipped', 'missed'].includes(run.status);
    const next = bad ? routine?.next_run_at : null;
    return (
        <>
            <OraCard
                testID="routine-run-status"
                state={
                    run.waits_for_approval
                        ? 'approval'
                        : bad
                          ? 'off'
                          : inWork(run)
                            ? 'working'
                            : 'idle'
                }
                tone={
                    run.waits_for_approval
                        ? 'warningSoft'
                        : bad
                          ? 'surfaceSunken'
                          : 'primarySoft'
                }
                title={
                    run.status === 'skipped'
                        ? t('routines.skipped')
                        : runText(t, { ...run, error_code: undefined })
                }
                body={
                    bad && run.error_code
                        ? runProblem(t, run.error_code)
                        : undefined
                }
            />
            {next ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        padding: 14,
                        borderRadius: 14,
                        backgroundColor: colors.sheetCard,
                    }}
                >
                    <CalendarClock color={colors.primary} size={20} />
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.text, flex: 1 },
                        ]}
                    >
                        {t('routines.next', { when: when(next) })}
                    </Text>
                </View>
            ) : null}
            {credits ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={note}>
                    {credits}
                </Text>
            ) : null}
        </>
    );
}

/** The night in figures, Ora's comment first. */
function Night({
    run,
    summary: s,
    when,
    onGo,
}: {
    run: Run;
    summary: Summary;
    when: (iso: string) => string;
    onGo: (href: string) => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const [first, rest] = splitComment(s.comment ?? '');
    const figures = s.items.flatMap((x) => {
        const label = figureLabel(t, x.key);
        return label ? [{ ...x, label }] : [];
    });
    const credits = creditsUsed(t, run.credits, intl);
    const muted = { ...systemType.footnote, color: colors.textMuted };
    const ask = () => {
        // The figures only: the message goes in the member's own name, so
        // neither the customers' words nor Ora's comment are in it.
        const told = figures.map((x) => `${x.label}: ${x.count}`).join('\n');
        handOver({ text: `${t('routines.askText')}\n\n${told}`, files: [] });
        onGo('/assistant/new');
    };
    const answer = (question: string) =>
        onGo(`/questions?answer=${encodeURIComponent(question)}`);
    const earlier = s.before?.length ?? 0;
    return (
        <>
            {first ? (
                <OraCard
                    testID="routine-comment"
                    state="idle"
                    tone="primarySoft"
                    title={first}
                    body={rest}
                >
                    <View
                        style={{
                            flexDirection: 'row',
                            flexWrap: 'wrap',
                            gap: spacing.sm,
                            paddingTop: spacing.sm,
                        }}
                    >
                        {s.questions[0] ? (
                            <SheetButton
                                testID="routine-add-answer"
                                size="card"
                                fit
                                icon={BookPlus}
                                label={t('routines.addAnswer')}
                                onPress={() => answer(s.questions[0]!.question)}
                            />
                        ) : null}
                        <SheetButton
                            testID="routine-ask-ora"
                            plain
                            fit
                            leading={
                                <OraMono color={colors.primary} size={17} />
                            }
                            label={t('routines.askOra')}
                            onPress={ask}
                        />
                    </View>
                </OraCard>
            ) : (
                <OraCard
                    testID="routine-run-status"
                    state="idle"
                    tone="surfaceSunken"
                    title={runText(t, run)}
                    body={
                        run.error_code
                            ? runProblem(t, run.error_code)
                            : undefined
                    }
                />
            )}
            <View>
                <BlockTitle title={t('routines.figures')}>
                    {earlier > 0 ? (
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                muted,
                                { flexShrink: 1, textAlign: 'right' },
                            ]}
                        >
                            {`${t('routines.last', { count: earlier + 1 })}, ${t(
                                sinceYesterday(s)
                                    ? 'routines.sinceYesterday'
                                    : 'routines.sincePrevious',
                            )}`}
                        </Text>
                    ) : null}
                </BlockTitle>
                {figures.map((x, i) => (
                    <Fragment key={x.key}>
                        {i > 0 ? <Line /> : null}
                        <Figure
                            figure={x}
                            label={x.label}
                            note={[
                                x.conversations !== undefined
                                    ? t('routines.summary.conversations', {
                                          count: x.conversations,
                                      })
                                    : '',
                                x.since
                                    ? t('routines.summary.since', {
                                          when: when(x.since),
                                      })
                                    : '',
                                // Why it handed over belongs to that figure.
                                x.key === 'handovers'
                                    ? s.reasons
                                          .map(
                                              (r) =>
                                                  `${reasonLabel(t, r.reason)}: ${r.count}`,
                                          )
                                          .join(' · ')
                                    : '',
                            ]
                                .filter(Boolean)
                                .join(' · ')}
                            compared={comparedWith(s, x.key)}
                            onGo={onGo}
                        />
                    </Fragment>
                ))}
                {unevenPeriods(s) ? (
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={muted}>
                        {t('routines.uneven')}
                    </Text>
                ) : null}
            </View>
            {s.questions.length > 0 ? (
                <View>
                    <BlockTitle title={t('routines.summary.questions')} />
                    {s.questions.map((q, i) => (
                        <Fragment key={q.question}>
                            {i > 0 ? <Line full /> : null}
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    alignItems: 'center',
                                    gap: spacing.sm,
                                    paddingVertical: spacing.sm,
                                }}
                            >
                                <View
                                    style={{ flex: 1, minWidth: 150, gap: 1 }}
                                >
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={[
                                            systemType.subhead,
                                            { color: colors.text },
                                        ]}
                                    >
                                        {q.question}
                                    </Text>
                                    <Text
                                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                                        style={muted}
                                    >
                                        {t('routines.summary.conversations', {
                                            count: q.asked,
                                        })}
                                    </Text>
                                </View>
                                <SheetButton
                                    testID={`routine-answer-${i}`}
                                    plain
                                    fit
                                    size="compact"
                                    icon={Plus}
                                    label={t('routines.addOne')}
                                    accessibilityLabel={`${t('routines.addOne')}: ${q.question}`}
                                    onPress={() => answer(q.question)}
                                />
                            </View>
                        </Fragment>
                    ))}
                </View>
            ) : null}
            <View style={{ gap: 4, alignItems: 'center' }}>
                <WhoCounts />
                {credits ? (
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={muted}>
                        {credits}
                    </Text>
                ) : null}
            </View>
        </>
    );
}

function Line({ full }: { full?: boolean }) {
    const { colors } = useTheme();
    return (
        <View
            style={{
                height: StyleSheet.hairlineWidth,
                marginLeft: full ? 0 : 50,
                backgroundColor: colors.borderStrong,
            }}
        />
    );
}

/** A figure: its icon, the last ones as bars, the count and its change. */
function Figure({
    figure: x,
    label,
    note,
    compared,
    onGo,
}: {
    figure: Summary['items'][number];
    label: string;
    note: string;
    compared: ReturnType<typeof comparedWith>;
    onGo: (href: string) => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const look = FIGURES[x.key]!;
    const href = screenOf(x.link);
    const number = (n: number) => new Intl.NumberFormat(intl).format(n);
    const change = compared?.change ?? 0;
    const tone = changeTone(x.key, change);
    const color =
        tone === 'worse'
            ? colors.danger
            : tone === 'better'
              ? colors.success
              : colors.textMuted;
    const Arrow = change > 0 ? ArrowUp : ArrowDown;
    const most = Math.max(1, ...(compared?.counts ?? []));
    const told = !compared
        ? ''
        : change === 0
          ? t('routines.same')
          : t(change > 0 ? 'routines.more' : 'routines.less', {
                count: number(Math.abs(change)),
            });
    return (
        <Pressable
            testID={`figure-${x.key}`}
            role={href ? 'button' : undefined}
            accessible
            accessibilityLabel={[`${label}: ${number(x.count)}`, told, note]
                .filter(Boolean)
                .join(', ')}
            disabled={!href}
            onPress={href ? () => onGo(href) : undefined}
            style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                minHeight: 56,
                paddingVertical: spacing.sm,
                opacity: pressed ? 0.6 : 1,
            })}
        >
            <HueBox icon={look.icon} hue={look.hue} size={38} />
            <View style={{ flex: 1, gap: 1 }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {label}
                </Text>
                {note ? (
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {note}
                    </Text>
                ) : null}
            </View>
            {compared ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'flex-end',
                        gap: 3,
                        height: 26,
                    }}
                >
                    {compared.counts.map((n, i) => (
                        <View
                            key={i}
                            style={{
                                width: 4,
                                height: Math.max(3, (n / most) * 26),
                                borderRadius: 2,
                                backgroundColor:
                                    i === compared.counts.length - 1
                                        ? colors.primary
                                        : colors.borderStrong,
                            }}
                        />
                    ))}
                </View>
            ) : null}
            <View style={{ minWidth: 34, alignItems: 'flex-end' }}>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.headline, { color: colors.text }]}
                >
                    {number(x.count)}
                </Text>
                {compared ? (
                    <View
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 1,
                        }}
                    >
                        {change !== 0 ? (
                            <Arrow color={color} size={12} />
                        ) : null}
                        <Text
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={[
                                systemType.footnote,
                                { color, fontWeight: '600' },
                            ]}
                        >
                            {change === 0
                                ? t('routines.same')
                                : number(Math.abs(change))}
                        </Text>
                    </View>
                ) : null}
            </View>
            {href ? <ChevronRight color={colors.textMuted} size={16} /> : null}
        </Pressable>
    );
}

/** "Messora counts the figures, Ora adds the comment.", each with its mark. */
function WhoCounts() {
    const { t } = useI18n();
    const { colors } = useTheme();
    const text = t('routines.counted', { messora: '\u0001', ora: '\u0002' });
    const say = { ...systemType.footnote, color: colors.textMuted };
    const name = { ...say, color: colors.text, fontWeight: '600' as const };
    return (
        <View
            accessible
            accessibilityLabel={t('routines.counted', {
                messora: 'Messora',
                ora: 'Ora',
            })}
            style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'center',
                alignItems: 'center',
                columnGap: 4,
            }}
        >
            {text
                .split(/([\u0001\u0002])/)
                .filter((x) => x.trim())
                .map((x, i) =>
                    x === '\u0001' || x === '\u0002' ? (
                        <View
                            key={i}
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 4,
                            }}
                        >
                            {x === '\u0001' ? (
                                <MessoraMark size={14} />
                            ) : (
                                <OraLive state="idle" size={14} />
                            )}
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={name}
                            >
                                {x === '\u0001' ? 'Messora' : 'Ora'}
                            </Text>
                        </View>
                    ) : (
                        <Text
                            key={i}
                            maxFontSizeMultiplier={MAX_FONT_SCALE}
                            style={say}
                        >
                            {x.trim()}
                        </Text>
                    ),
                )}
        </View>
    );
}
