import { Pressable, Text, View } from 'react-native';

import { useTheme } from '@/design/theme';
import type { SupportAttachment } from '@/features/support/api';
import { useT } from '@/i18n/i18n';
import {
    FieldFrame,
    MAX_FONT_SCALE,
    SheetRow,
    SheetSection,
    SheetText,
    systemType,
    TextField,
} from '@/ui/kit';

import {
    asked,
    emptyPart,
    moduleName,
    publishText,
    questionText,
    type Display,
    type Form,
    type PartDraft,
} from './logic';
import { Screenshots } from './screenshots';

export type Draft = {
    parts: PartDraft[];
    files: SupportAttachment[];
    /** The listing form. */
    text: string;
    consent: boolean;
    logo: boolean;
};
export const emptyDraft = (): Draft => ({
    parts: [],
    files: [],
    text: '',
    consent: false,
    logo: false,
});

const SCORES = Array.from({ length: 10 }, (_, i) => i + 1);

/** 1–10 as one choice, in two rows a finger can hit. */
function Score({
    label,
    value,
    error,
    onChange,
    testID,
}: {
    label: string;
    value: number | undefined;
    error?: string;
    onChange: (v: number) => void;
    testID: string;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    return (
        <FieldFrame label={label} error={error} errorTestID={`${testID}-error`}>
            <View
                role="radiogroup"
                accessibilityLabel={label}
                testID={testID}
                style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    rowGap: spacing.xs,
                    justifyContent: 'space-between',
                }}
            >
                {SCORES.map((n) => {
                    const on = value === n;
                    return (
                        <Pressable
                            key={n}
                            testID={`${testID}-${n}`}
                            role="radio"
                            accessibilityLabel={`${n} / 10`}
                            accessibilityState={{ checked: on }}
                            onPress={() => onChange(n)}
                            style={{
                                width: '18.5%',
                                height: 46,
                                borderRadius: 12,
                                borderWidth: 1,
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderColor: on
                                    ? colors.primary
                                    : colors.border,
                                backgroundColor: on
                                    ? colors.primarySoft
                                    : colors.sheetCard,
                            }}
                        >
                            <Text
                                maxFontSizeMultiplier={MAX_FONT_SCALE}
                                style={[
                                    systemType.callout,
                                    {
                                        fontWeight: '600',
                                        color: on
                                            ? colors.onPrimarySoft
                                            : colors.text,
                                    },
                                ]}
                            >
                                {n}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
            <SheetText kind="note">
                {`1 · ${t('feedback.panel.lowest')}   10 · ${t('feedback.panel.highest')}`}
            </SheetText>
        </FieldFrame>
    );
}

/** The optional permission to publish one answer, with what would show. */
function Publish({
    question,
    text,
    value,
    onChange,
}: {
    question: NonNullable<Form['publish']>;
    text: string;
    value: Display | undefined;
    onChange: (v: Display | undefined) => void;
}) {
    const t = useT();
    const shown = question.displays.find((d) => d.key === value);
    return (
        <View testID="feedback-publish" style={{ gap: 12 }}>
            <SheetSection footer={t('feedback.publish.hint')}>
                <SheetRow
                    testID="feedback-publish-consent"
                    title={question.text}
                    choice="checkbox"
                    checked={Boolean(shown)}
                    onPress={() =>
                        onChange(
                            shown
                                ? undefined
                                : question.displays[
                                      question.displays.length - 1
                                  ]!.key,
                        )
                    }
                />
            </SheetSection>
            {shown && question.displays.length > 1 ? (
                <SheetSection title={t('feedback.publish.signedAs')}>
                    {question.displays.map((d) => (
                        <SheetRow
                            key={d.key}
                            testID={`feedback-as-${d.key}`}
                            title={t(`feedback.publish.display.${d.key}`)}
                            subtitle={d.shown_as || undefined}
                            choice="radio"
                            checked={d.key === value}
                            onPress={() => onChange(d.key)}
                        />
                    ))}
                </SheetSection>
            ) : null}
            {shown ? (
                <SheetSection
                    padded
                    title={t('feedback.publish.preview')}
                    testID="feedback-publish-preview"
                >
                    <View style={{ gap: 6 }}>
                        <SheetText>{text}</SheetText>
                        <SheetText kind="note">
                            {`— ${shown.shown_as || t('feedback.publish.anonymousAs')}`}
                        </SheetText>
                    </View>
                </SheetSection>
            ) : null}
        </View>
    );
}

/** The questions of a form: a module, two modules, or Messora as a whole. */
export function Survey({
    form,
    draft,
    onDraft,
    missing,
    maxFiles,
}: {
    form: Form;
    draft: Draft;
    onDraft: (d: Draft) => void;
    /** Parts sent without a score. */
    missing: number[];
    maxFiles: number;
}) {
    const t = useT();
    const change = (i: number, patch: Partial<PartDraft>) => {
        const parts = form.parts.map((_, j) => draft.parts[j] ?? emptyPart());
        parts[i] = { ...parts[i]!, ...patch };
        onDraft({ ...draft, parts });
    };
    return (
        <>
            <SheetText kind="note">
                {`${t('feedback.panel.use')} ${t('feedback.panel.private')}`}
            </SheetText>
            {form.parts.map((p, i) => {
                const d = draft.parts[i] ?? emptyPart();
                const text = publishText(form, d);
                return (
                    <View key={p.module ?? 'all'} style={{ gap: 16 }}>
                        {form.parts.length > 1 && p.module ? (
                            <SheetText kind="heading">
                                {moduleName(t, p.module)}
                            </SheetText>
                        ) : null}
                        {p.questions
                            .filter((q) => asked(q, d.score))
                            .map((q) =>
                                q.type === 'score' ? (
                                    <Score
                                        key={q.key}
                                        testID={`feedback-score-${i}`}
                                        label={questionText(
                                            t,
                                            q.text,
                                            p.module,
                                        )}
                                        value={d.score}
                                        error={
                                            missing.includes(i) && !d.score
                                                ? t(
                                                      'feedback.panel.scoreNeeded',
                                                  )
                                                : undefined
                                        }
                                        onChange={(score) =>
                                            change(i, { score })
                                        }
                                    />
                                ) : (
                                    <TextField
                                        key={q.key}
                                        testID={`feedback-${q.key}-${i}`}
                                        label={questionText(
                                            t,
                                            q.text,
                                            p.module,
                                        )}
                                        optional
                                        multiline
                                        maxLength={2000}
                                        value={d.answers[q.key] ?? ''}
                                        onChangeText={(v) =>
                                            change(i, {
                                                answers: {
                                                    ...d.answers,
                                                    [q.key]: v,
                                                },
                                            })
                                        }
                                    />
                                ),
                            )}
                        {form.publish && !p.unused && text ? (
                            <Publish
                                question={form.publish}
                                text={text}
                                value={d.publish}
                                onChange={(publish) => change(i, { publish })}
                            />
                        ) : null}
                    </View>
                );
            })}
            <Screenshots
                value={draft.files}
                onChange={(files) => onDraft({ ...draft, files })}
                max={maxFiles}
            />
        </>
    );
}

/** The company's place among the customers on the website. */
export function Listing({
    listing,
    draft,
    onDraft,
}: {
    listing: NonNullable<Form['listing']>;
    draft: Draft;
    onDraft: (d: Draft) => void;
}) {
    const t = useT();
    return (
        <>
            <SheetText>
                {t('feedback.listing.intro', { company: listing.company })}
            </SheetText>
            <TextField
                testID="feedback-listing-text"
                label={listing.question}
                optional
                multiline
                maxLength={2000}
                value={draft.text}
                onChangeText={(text) => onDraft({ ...draft, text })}
            />
            <SheetSection footer={t('feedback.publish.hint')}>
                <SheetRow
                    testID="feedback-listing-consent"
                    title={listing.consent}
                    choice="checkbox"
                    checked={draft.consent}
                    onPress={() =>
                        onDraft({ ...draft, consent: !draft.consent })
                    }
                />
                {listing.has_logo ? (
                    <SheetRow
                        testID="feedback-listing-logo"
                        title={t('feedback.listing.logo')}
                        choice="checkbox"
                        checked={draft.logo}
                        onPress={() => onDraft({ ...draft, logo: !draft.logo })}
                    />
                ) : null}
            </SheetSection>
        </>
    );
}
