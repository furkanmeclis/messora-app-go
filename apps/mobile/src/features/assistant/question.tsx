import { Check, Square, SquareCheckBig } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { MAX_FONT_SCALE, RadioMark, systemType } from '@/ui/kit';

import { canAnswer, toggle, type AssistantQuestion } from './view';

/**
 * A question with choices, each a row wide enough for a thumb: one of a
 * few, any number, or buttons sent with a tap. The answer becomes the
 * member's message; it never approves an action. An answered or closed
 * question only shows what was chosen.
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
    const { colors, spacing } = useTheme();
    const [picked, setPicked] = useState<string[]>([]);
    const [other, setOther] = useState('');
    const open = q.state === 'open';
    const many = q.kind === 'multiple';
    const buttons = q.kind === 'buttons';
    const chosen = open ? picked : q.selected;
    const ready = canAnswer(q, picked, other) && !busy;
    const muted = {
        maxFontSizeMultiplier: MAX_FONT_SCALE,
        style: [systemType.footnote, { color: colors.textMuted }],
    };
    return (
        <View
            testID="assistant-question"
            style={{
                gap: spacing.sm,
                padding: spacing.md,
                borderWidth: 1,
                borderColor: open ? colors.primary : colors.border,
                borderRadius: 16,
                backgroundColor: colors.surface,
            }}
        >
            <Text
                role="heading"
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[systemType.bodyStrong, { color: colors.text }]}
            >
                {q.text}
            </Text>
            {open && many ? (
                <Text {...muted}>{t('assistant.question.many')}</Text>
            ) : null}
            <View
                role={open && !many && !buttons ? 'radiogroup' : undefined}
                style={{ gap: spacing.sm }}
            >
                {q.options.map((o) => {
                    const on = chosen.includes(o.id);
                    const Box = on ? SquareCheckBig : Square;
                    return (
                        <Pressable
                            key={o.id}
                            testID={`assistant-option-${o.id}`}
                            role={
                                !open || buttons
                                    ? open
                                        ? 'button'
                                        : undefined
                                    : many
                                      ? 'checkbox'
                                      : 'radio'
                            }
                            accessible
                            accessibilityLabel={[o.label, o.description]
                                .filter(Boolean)
                                .join(', ')}
                            accessibilityState={{
                                disabled: !open || busy,
                                ...(buttons && open ? {} : { checked: on }),
                            }}
                            disabled={!open || busy}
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
                                minHeight: 48,
                                paddingHorizontal: spacing.md,
                                paddingVertical: spacing.sm,
                                borderRadius: 14,
                                borderWidth: 1,
                                borderColor: on
                                    ? colors.primary
                                    : colors.border,
                                backgroundColor:
                                    pressed || (on && open)
                                        ? colors.surfaceSunken
                                        : colors.surface,
                                opacity:
                                    (open && busy) || (!open && !on) ? 0.6 : 1,
                            })}
                        >
                            {!open ? (
                                on ? (
                                    <Check color={colors.primary} size={18} />
                                ) : null
                            ) : buttons ? null : many ? (
                                <Box
                                    color={
                                        on ? colors.primary : colors.textMuted
                                    }
                                    size={22}
                                />
                            ) : (
                                <RadioMark selected={on} />
                            )}
                            <View style={{ flex: 1, gap: 2 }}>
                                <Text
                                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                                    style={[
                                        systemType.subhead,
                                        {
                                            color:
                                                buttons && open
                                                    ? colors.primary
                                                    : colors.text,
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
                        </Pressable>
                    );
                })}
            </View>
            {open && q.allow_other ? (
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
                        systemType.body,
                        {
                            minHeight: 48,
                            color: colors.text,
                            backgroundColor: colors.surfaceSunken,
                            borderRadius: 14,
                            paddingHorizontal: 14,
                        },
                    ]}
                />
            ) : null}
            {!open && q.other ? (
                <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.subhead,
                        { color: colors.text, fontWeight: '600' },
                    ]}
                >
                    {q.other}
                </Text>
            ) : null}
            {!open ? (
                <Text {...muted}>
                    {t(
                        q.state === 'answered'
                            ? 'assistant.question.answered'
                            : 'assistant.question.closed',
                    )}
                </Text>
            ) : !buttons || q.allow_other ? (
                <Pressable
                    testID="assistant-question-send"
                    role="button"
                    accessibilityLabel={t('assistant.question.send')}
                    accessibilityState={{ disabled: !ready }}
                    disabled={!ready}
                    onPress={() => onAnswer(picked, other.trim())}
                    style={({ pressed }) => ({
                        minHeight: 48,
                        borderRadius: 24,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: colors.primary,
                        opacity: !ready ? 0.45 : pressed ? 0.8 : 1,
                    })}
                >
                    <Text
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.subhead,
                            { color: colors.onPrimary, fontWeight: '600' },
                        ]}
                    >
                        {t('assistant.question.send')}
                    </Text>
                </Pressable>
            ) : null}
        </View>
    );
}
