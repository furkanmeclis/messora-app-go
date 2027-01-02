import {
    CircleAlert,
    CircleCheck,
    CirclePause,
    Clock,
    Hourglass,
    Plus,
    RotateCw,
    type LucideIcon,
} from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Switch, Text, View } from 'react-native';

import { softColors } from '@/design/color';
import { useTheme } from '@/design/theme';
import { touchSlop, type Palette } from '@/design/tokens';
import { colorOf } from '@/features/assistant/look';
import { HueBox } from '@/features/assistant/parts';
import { useI18n } from '@/i18n/i18n';
import { formatIn, toWall, useTimeZone } from '@/ui/date';
import { MAX_FONT_SCALE, SheetButton, systemType } from '@/ui/kit';

import { jobLook, type Job } from './jobs';
import { daysLabel, inWork, nameOf, runText, type Routine } from './logic';

/** The frame both rows share: the icon, the words, something at the end. */
function Row({
    look,
    children,
    end,
    label,
    onPress,
    testID,
}: {
    look: { icon: LucideIcon; hue: string };
    children: ReactNode;
    end: ReactNode;
    /** What a screen reader says for the words. */
    label: string;
    onPress: () => void;
    testID: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <View
            style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: 10,
            }}
        >
            <Pressable
                testID={testID}
                role="button"
                accessibilityLabel={label}
                onPress={onPress}
                android_ripple={{ color: colors.border }}
                style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    gap: spacing.md,
                    minHeight: 48,
                    opacity: pressed ? 0.6 : 1,
                })}
            >
                <HueBox icon={look.icon} hue={look.hue} size={44} />
                <View style={{ flex: 1, gap: 2 }}>{children}</View>
            </Pressable>
            {end}
        </View>
    );
}

/** "Completed · today", "Paused", or why it stopped. */
function useStatus(r: Routine): {
    icon?: LucideIcon;
    color: keyof Palette;
    text: string;
} {
    const { t, intl } = useI18n();
    const { zone } = useTimeZone();
    const run = r.last_run;
    if (r.status === 'stopped')
        return {
            icon: CircleAlert,
            color: 'danger',
            text: r.stop_reason
                ? t(`routines.stopReasons.${r.stop_reason}`)
                : t('routines.status.stopped'),
        };
    if (r.status === 'paused')
        return {
            icon: CirclePause,
            color: 'textMuted',
            text: t('routines.status.paused'),
        };
    if (!run)
        return {
            icon: Clock,
            color: 'textMuted',
            text: t('routines.noRuns'),
        };
    if (inWork(run)) return { color: 'textMuted', text: runText(t, run) };
    const good = run.status === 'done' || run.status === 'nothing';
    const day = (at: Date) => {
        const w = toWall(at, zone);
        return Date.UTC(w.year, w.month - 1, w.day) / 86_400_000;
    };
    const days = day(new Date(run.due_at)) - day(new Date());
    const when =
        days === 0
            ? t('common.today')
            : days === -1
              ? t('common.yesterday')
              : formatIn(run.due_at, zone, intl, {
                    day: 'numeric',
                    month: 'short',
                });
    if (run.waits_for_approval)
        return {
            icon: Hourglass,
            color: 'onWarningSoft',
            text: t('routines.waits'),
        };
    return {
        icon: good ? CircleCheck : CircleAlert,
        color: good ? 'success' : 'danger',
        text: `${runText(t, run)} · ${when}`,
    };
}

/** One of the member's jobs: when, how it went last, and its switch. */
export function JobRow({
    routine: r,
    busy,
    onOpen,
    onToggle,
}: {
    routine: Routine;
    /** Its switch is being changed. */
    busy: boolean;
    onOpen: () => void;
    onToggle: (active: boolean) => void;
}) {
    const { t, intl } = useI18n();
    const { colors, spacing } = useTheme();
    const status = useStatus(r);
    const name = nameOf(t, r);
    const when = `${daysLabel(t, r.days, intl)} ${r.time}`;
    const stopped = r.status === 'stopped';
    return (
        <View>
            <Row
                testID={`routine-${r.id}`}
                look={jobLook(t, r)}
                label={[name, when, status.text].join(', ')}
                onPress={onOpen}
                end={
                    <Switch
                        testID={`routine-switch-${r.id}`}
                        accessibilityLabel={name}
                        value={r.status === 'active'}
                        disabled={busy}
                        onValueChange={onToggle}
                        trackColor={{
                            true: colors.primary,
                            false: colors.borderStrong,
                        }}
                        thumbColor="#FFFFFF"
                        ios_backgroundColor={colors.borderStrong}
                    />
                }
            >
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.bodyStrong, { color: colors.text }]}
                >
                    {name}
                </Text>
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[systemType.subhead, { color: colors.textMuted }]}
                >
                    {when}
                </Text>
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'flex-start',
                        gap: 5,
                    }}
                >
                    <View style={{ paddingTop: 2 }}>
                        {status.icon ? (
                            <status.icon
                                color={colors[status.color]}
                                size={14}
                            />
                        ) : (
                            <ActivityIndicator
                                size="small"
                                color={colors.primary}
                            />
                        )}
                    </View>
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors[status.color], flex: 1 },
                        ]}
                    >
                        {status.text}
                    </Text>
                </View>
            </Row>
            {stopped ? (
                <View
                    style={{
                        paddingLeft: 44 + spacing.md,
                        paddingBottom: spacing.md,
                    }}
                >
                    <SheetButton
                        plain
                        fit
                        testID={`routine-restart-${r.id}`}
                        icon={RotateCw}
                        label={t('routines.start')}
                        accessibilityLabel={`${t('routines.start')}: ${name}`}
                        disabled={busy}
                        onPress={() => onToggle(true)}
                    />
                </View>
            ) : null}
        </View>
    );
}

/** A ready job: what it does, when, and a plus that opens it filled in. */
export function ReadyRow({ job, onAdd }: { job: Job; onAdd: () => void }) {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const when = `${daysLabel(t, job.draft.days ?? [], intl)} ${job.draft.time ?? ''}`;
    return (
        <Row
            testID={`routine-add-${job.key}`}
            look={job.look}
            label={`${t('routines.add')}: ${[job.name, job.about, when].join(', ')}`}
            onPress={onAdd}
            end={
                <Pressable
                    // The row says it already.
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    hitSlop={touchSlop(40)}
                    onPress={onAdd}
                    style={({ pressed }) => ({
                        width: 40,
                        height: 40,
                        borderRadius: 20,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.primarySoft,
                        opacity: pressed ? 0.6 : 1,
                    })}
                >
                    <Plus color={colors.onPrimarySoft} size={20} />
                </Pressable>
            }
        >
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[
                    systemType.subhead,
                    { color: colors.text, fontWeight: '600' },
                ]}
            >
                {job.name}
            </Text>
            <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.footnote, { color: colors.textMuted }]}
            >
                {job.about}
            </Text>
            <HueText hue={job.look.hue}>{when}</HueText>
        </Row>
    );
}

function HueText({ hue, children }: { hue: string; children: string }) {
    const { scheme } = useTheme();
    return (
        <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[
                systemType.footnote,
                {
                    color: softColors(colorOf(hue), scheme).fg,
                    fontWeight: '600',
                },
            ]}
        >
            {children}
        </Text>
    );
}
