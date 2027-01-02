import { useRouter } from 'expo-router';
import {
    CalendarClock,
    Check,
    Info,
    Plus,
    Puzzle,
    Send,
    TriangleAlert,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { stepLabel, triggerLabel } from '@/features/automations/format';
import { money } from '@/features/campaigns/model';
import { useI18n } from '@/i18n/i18n';
import { Avatar } from '@/ui/avatar';
import {
    MAX_FONT_SCALE,
    SheetActions,
    SheetButton,
    systemType,
} from '@/ui/kit';

import {
    approvalNote,
    approvalOf,
    approveLabel,
    isFinal,
    type Act,
} from './approval';
import type { OraHue } from './look';
import type { AssistantPart } from './logic';
import { HueBox } from './parts';
import { privacyLines, toolIcon } from './tools';

const LOOK: Record<Act, { icon: LucideIcon; hue: OraHue }> = {
    send: { icon: Send, hue: 'teal' },
    start: { icon: CalendarClock, hue: 'orange' },
    add: { icon: Plus, hue: 'blue' },
    install: { icon: Puzzle, hue: 'violet' },
    change: { icon: Check, hue: 'indigo' },
    run: { icon: Check, hue: 'indigo' },
};

/**
 * A call that changes something, waiting for the member: the question, whom
 * it is about, the message as it will be read, the figures and every other
 * argument, what happens then, and the two buttons.
 */
export function ApprovalCard({
    part,
    busy,
    onDecide,
}: {
    part: AssistantPart;
    busy: boolean;
    onDecide: (callId: string, approve: boolean) => void;
}) {
    const { t, intl } = useI18n();
    const { colors, elevation, spacing } = useTheme();
    const router = useRouter();
    const a = approvalOf(
        {
            t,
            date: (iso) =>
                new Intl.DateTimeFormat(intl, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                }).format(new Date(iso)),
            step: (type) => stepLabel(t, type),
            trigger: (type) => triggerLabel(t, type),
            records: part.records,
            people: part.people,
            cost: part.cost,
            credits: part.credits,
            money: (amount, currency) => money(amount, currency, intl),
        },
        part,
    );
    const look = LOOK[a.act];
    const final = isFinal(a.act);
    const NoteIcon = final ? TriangleAlert : Info;
    const words = (
        role: keyof typeof systemType,
        color: string,
        strong?: boolean,
    ) => ({
        maxFontSizeMultiplier: MAX_FONT_SCALE,
        style: [
            systemType[role],
            { color, ...(strong ? { fontWeight: '600' as const } : {}) },
        ],
    });
    const details = a.person || a.message || a.figures.length || a.facts.length;
    return (
        <View
            testID="assistant-tool"
            style={[
                elevation.low,
                {
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 18,
                    backgroundColor: colors.surface,
                },
            ]}
        >
            <View style={{ padding: spacing.lg, gap: spacing.md }}>
                <View
                    testID="assistant-tool-head"
                    accessible
                    accessibilityRole="header"
                    accessibilityLabel={`${a.question} ${t('assistant.approval.waits')}`}
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                    }}
                >
                    <HueBox
                        icon={a.act === 'add' ? toolIcon(part.name) : look.icon}
                        hue={look.hue}
                        size={44}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                        <Text {...words('bodyStrong', colors.text)}>
                            {a.question}
                        </Text>
                        <Text {...words('footnote', colors.textMuted)}>
                            {t('assistant.approval.waits')}
                        </Text>
                    </View>
                </View>
                {details ? (
                    <View
                        testID="assistant-tool-details"
                        style={{ gap: spacing.md }}
                    >
                        {a.person ? (
                            <View
                                accessible
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: spacing.md,
                                    padding: spacing.md,
                                    borderWidth: 1,
                                    borderColor: colors.border,
                                    borderRadius: 14,
                                }}
                            >
                                <Avatar name={a.person.name} size={40} />
                                <View style={{ flex: 1, gap: 1 }}>
                                    <Text
                                        {...words('subhead', colors.text, true)}
                                    >
                                        {a.person.name}
                                    </Text>
                                    {a.person.line ? (
                                        <Text
                                            selectable
                                            {...words(
                                                'footnote',
                                                colors.textMuted,
                                            )}
                                        >
                                            {a.person.line}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>
                        ) : null}
                        {a.message ? (
                            <View
                                testID="assistant-approval-message"
                                accessible
                                accessibilityLabel={`${t('assistant.args.message')}: ${a.message}`}
                                style={{
                                    padding: spacing.md,
                                    paddingLeft: 36,
                                    borderRadius: 14,
                                    backgroundColor: colors.surfaceSunken,
                                }}
                            >
                                <View
                                    style={{
                                        alignSelf: 'flex-end',
                                        paddingHorizontal: 12,
                                        paddingVertical: 10,
                                        borderRadius: 14,
                                        borderBottomRightRadius: 4,
                                        backgroundColor: colors.successSoft,
                                    }}
                                >
                                    <Text
                                        selectable
                                        {...words('subhead', colors.text)}
                                    >
                                        {a.message}
                                    </Text>
                                </View>
                            </View>
                        ) : null}
                        {a.figures.length ? (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    gap: spacing.sm,
                                }}
                            >
                                {a.figures.map((f) => (
                                    <View
                                        key={f.label}
                                        accessible
                                        style={{
                                            flexGrow: 1,
                                            flexBasis: 120,
                                            gap: 2,
                                            padding: spacing.md,
                                            borderRadius: 14,
                                            backgroundColor:
                                                colors.surfaceSunken,
                                        }}
                                    >
                                        <Text
                                            {...words(
                                                'footnote',
                                                colors.textMuted,
                                            )}
                                        >
                                            {f.label}
                                        </Text>
                                        <Text
                                            selectable
                                            {...words('headline', colors.text)}
                                        >
                                            {f.value}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}
                        {a.facts.map((f, i) => (
                            <View key={i} accessible style={{ gap: 1 }}>
                                <Text {...words('footnote', colors.textMuted)}>
                                    {f.label}
                                </Text>
                                <Text
                                    selectable
                                    {...words('subhead', colors.text)}
                                >
                                    {f.value}
                                </Text>
                            </View>
                        ))}
                    </View>
                ) : null}
                {part.extension ? (
                    <View
                        testID="assistant-extension-privacy"
                        accessible
                        style={{ gap: 2 }}
                    >
                        {privacyLines(t, part.extension).map((l, i) => (
                            <Text
                                key={i}
                                selectable
                                {...words(
                                    'footnote',
                                    i === 0 ? colors.text : colors.textMuted,
                                )}
                            >
                                {l}
                            </Text>
                        ))}
                        <Pressable
                            testID="assistant-extension-privacy-link"
                            role="link"
                            hitSlop={12}
                            onPress={() =>
                                router.push({
                                    pathname: '/market/[key]',
                                    params: { key: part.extension!.key },
                                } as never)
                            }
                        >
                            <Text {...words('footnote', colors.primary)}>
                                {t('assistant.approval.privacyFull')}
                            </Text>
                        </Pressable>
                    </View>
                ) : null}
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    <NoteIcon
                        color={final ? colors.danger : colors.textMuted}
                        size={15}
                        style={{ marginTop: 2 }}
                    />
                    <View style={{ flex: 1 }}>
                        <Text
                            {...words(
                                'footnote',
                                final ? colors.danger : colors.textMuted,
                                final,
                            )}
                        >
                            {approvalNote(t, a.act)}
                        </Text>
                    </View>
                </View>
            </View>
            {part.id ? (
                <View
                    testID="assistant-approval"
                    style={{
                        padding: spacing.md,
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                        borderBottomLeftRadius: 17,
                        borderBottomRightRadius: 17,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <SheetActions>
                        <SheetButton
                            testID="assistant-deny"
                            plain
                            icon={X}
                            label={t('assistant.approval.deny')}
                            disabled={busy}
                            onPress={() => onDecide(part.id!, false)}
                        />
                        <SheetButton
                            testID="assistant-approve"
                            size="card"
                            icon={a.act === 'send' ? Send : Check}
                            label={approveLabel(t, a.act)}
                            disabled={busy}
                            onPress={() => onDecide(part.id!, true)}
                        />
                    </SheetActions>
                </View>
            ) : null}
        </View>
    );
}
