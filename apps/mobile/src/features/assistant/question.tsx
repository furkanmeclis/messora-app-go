import {
    Check,
    ChevronRight,
    MessageCircleQuestion,
    Pencil,
    Square,
    SquareCheckBig,
    X,
    type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { softColors } from '@/design/color';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, RadioMark, SheetButton, systemType } from '@/ui/kit';

import { colorOf, namedIcon, optionHue } from './look';
import { HueBox } from './parts';
import { CompactRow } from './steps';
import { canAnswer, toggle, type AssistantQuestion } from './view';

/**
 * A question with choices, each a row wide enough for a thumb: one of a
 * few, any number, or buttons sent with a tap. The answer becomes the
 * member's message; it never approves an action. An answered or closed
 * question is one row with what was chosen.
 */
export function QuestionPart({
    question: q,
    busy,
    onAnswer,
}: {
    question: AssistantQuestion;
    busy: boolean;
    onAnswer: (optionIds: string[], other: string) => void;
}) {
    const { t } = useI18n();
    const { colors, elevation, spacing } = useTheme();
    const [picked, setPicked] = useState<string[]>([]);
    const [other, setOther] = useState('');
    const many = q.kind === 'multiple';
    const buttons = q.kind === 'buttons';
    const ready = canAnswer(q, picked, other) && !busy;
    if (q.state !== 'open') {
        const chosen = q.options.findIndex((o) => q.selected.includes(o.id));
        const answer = [
            ...q.options.flatMap((o) =>
                q.selected.includes(o.id) ? [o.label] : [],
            ),
            q.other ?? '',
        ]
            .filter(Boolean)
            .join(', ');
        const answered = q.state === 'answered';
        const state = t(
            answered
                ? 'assistant.question.answered'
                : 'assistant.question.closed',
        );
        return (
            <CompactRow
                testID="assistant-question"
                icon={answered ? MessageCircleQuestion : X}
                hue={answered && chosen >= 0 ? optionHue(chosen) : 'grey'}
                small={q.text}
                strong={(answered && answer) || state}
                label={[q.text, answer, state].filter(Boolean).join(', ')}
                mark={
                    answered ? <Check color={colors.success} size={18} /> : null
                }
            />
        );
    }
    const muted = {
        maxFontSizeMultiplier: MAX_FONT_SCALE,
        style: [systemType.footnote, { color: colors.textMuted }],
    };
    return (
        <View
            testID="assistant-question"
            style={[
                elevation.low,
                {
                    gap: spacing.sm,
                    padding: spacing.lg,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 18,
                    backgroundColor: colors.surface,
                },
            ]}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.bodyStrong, { color: colors.text }]}
            >
                {q.text}
            </Text>
            {many ? (
                <Text {...muted}>{t('assistant.question.many')}</Text>
            ) : null}
            <View
                role={!many && !buttons ? 'radiogroup' : undefined}
                style={{ gap: spacing.sm }}
            >
                {q.options.map((o, i) => {
                    const on = picked.includes(o.id);
                    const Box = on ? SquareCheckBig : Square;
                    return (
                        <Pressable
                            key={o.id}
                            testID={`assistant-option-${o.id}`}
                            role={
                                buttons ? 'button' : many ? 'checkbox' : 'radio'
                            }
                            accessible
                            accessibilityLabel={[o.label, o.description]
                                .filter(Boolean)
                                .join(', ')}
                            accessibilityState={{
                                disabled: busy,
                                ...(buttons ? {} : { checked: on }),
                            }}
                            disabled={busy}
                            onPress={() => {
                                if (buttons) return onAnswer([o.id], '');
                                setPicked(toggle(q, picked, o.id));
                                if (!many) setOther('');
                            }}
                            android_ripple={{ color: colors.border }}
                            style={({ pressed }) => ({
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.md,
                                minHeight: 56,
                                paddingHorizontal: 10,
                                paddingVertical: spacing.sm,
                                borderRadius: 14,
                                borderWidth: 1,
                                borderColor: on
                                    ? colors.primary
                                    : colors.border,
                                backgroundColor: on
                                    ? colors.primarySoft
                                    : pressed
                                      ? colors.surfaceSunken
                                      : colors.surface,
                                opacity: busy ? 0.6 : 1,
                            })}
                        >
                            <ChoiceBox
                                label={o.label}
                                icon={namedIcon((o as { icon?: unknown }).icon)}
                                hue={optionHue(i)}
                            />
                            <View style={{ flex: 1, gap: 1 }}>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        {
                                            color: colors.text,
                                            fontWeight: '600',
                                        },
                                    ]}
                                >
                                    {o.label}
                                </Text>
                                {o.description ? (
                                    <Text {...muted}>{o.description}</Text>
                                ) : null}
                            </View>
                            {buttons ? (
                                <ChevronRight
                                    color={colors.textMuted}
                                    size={18}
                                />
                            ) : many ? (
                                <Box
                                    color={
                                        on ? colors.primary : colors.textMuted
                                    }
                                    size={22}
                                />
                            ) : (
                                <RadioMark selected={on} />
                            )}
                        </Pressable>
                    );
                })}
            </View>
            {q.allow_other ? (
                <View
                    style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        paddingLeft: 14,
                        borderRadius: 14,
                        backgroundColor: colors.surfaceSunken,
                    }}
                >
                    <Pencil color={colors.textMuted} size={16} />
                    <TextInput
                        testID="assistant-question-other"
                        value={other}
                        onChangeText={(v) => {
                            setOther(v);
                            if (!many && v) setPicked([]);
                        }}
                        editable={!busy}
                        maxLength={1000}
                        placeholder={t('assistant.question.other')}
                        placeholderTextColor={colors.textMuted}
                        accessibilityLabel={t('assistant.question.other')}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        selectionColor={colors.primary}
                        cursorColor={colors.primary}
                        style={[
                            systemType.subhead,
                            {
                                flex: 1,
                                minHeight: 48,
                                color: colors.text,
                                paddingRight: 14,
                            },
                        ]}
                    />
                </View>
            ) : null}
            {!buttons || q.allow_other ? (
                <SheetButton
                    testID="assistant-question-send"
                    icon={Check}
                    label={t('assistant.question.send')}
                    disabled={!ready}
                    onPress={() => onAnswer(picked, other.trim())}
                />
            ) : null}
        </View>
    );
}

/** A choice's own colour, with its first letter until a server names an icon. */
function ChoiceBox({
    label,
    icon,
    hue,
}: {
    label: string;
    icon?: LucideIcon;
    hue: string;
}) {
    const { scheme } = useTheme();
    if (icon) return <HueBox icon={icon} hue={hue} size={38} />;
    const c = softColors(colorOf(hue), scheme);
    return (
        <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
                width: 38,
                height: 38,
                borderRadius: 11,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.bg,
            }}
        >
            <Text
                allowFontScaling={false}
                style={{ color: c.fg, fontSize: 16, fontWeight: '700' }}
            >
                {[...label.trim()][0]?.toLocaleUpperCase('tr')}
            </Text>
        </View>
    );
}
