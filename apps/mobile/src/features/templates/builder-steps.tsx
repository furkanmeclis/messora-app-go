import {
    Braces,
    CalendarDays,
    Copy,
    FileText,
    Hash,
    Image as ImageIcon,
    Languages,
    Link,
    Megaphone,
    Minus,
    Package,
    Phone,
    Plus,
    Reply,
    Trash2,
    Type,
    UserRound,
    Video,
    Wallet,
    type LucideIcon,
} from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/design/theme';
import { variablesOf } from '@/features/inbox/templates';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import {
    ChoiceCard,
    FieldFrame,
    GroupBox,
    Notice,
    Segmented,
    SheetButton,
    SheetInfo,
    SheetRow,
    SheetSection,
    TextField,
    type useFormErrors,
} from '@/ui/kit';

import {
    adviceOf,
    BUTTON_TYPES,
    canAddButton,
    HEADER_KINDS,
    insertVariable,
    LIMITS,
    VARIABLE_KINDS,
    withFormat,
    type ButtonDraft,
    type ButtonType,
    type Draft,
    type Format,
    type HeaderKind,
    type VariableKind,
} from './draft';
import { LanguagePicker } from './language-picker';
import { languageName } from './languages';

export type StepProps = {
    draft: Draft;
    set: (patch: Partial<Draft>) => void;
    form: ReturnType<typeof useFormErrors<string>>;
};

/** Meta's name rule: lowercase letters, digits and underscores. */
export function normalizeName(v: string): string {
    return fold(v)
        .replace(/[\s-]+/g, '_')
        .replace(/[^a-z0-9_]/g, '');
}

function CategoryChoice({ draft: d, set }: Omit<StepProps, 'form'>) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    return (
        <FieldFrame label={t('templates.builder.categoryTitle')}>
            <View role="radiogroup" style={{ gap: spacing.sm }}>
                {(
                    [
                        ['MARKETING', Megaphone],
                        ['UTILITY', Package],
                    ] as const
                ).map(([c, icon]) => (
                    <ChoiceCard
                        key={c}
                        testID={`builder-category-${c}`}
                        icon={icon}
                        title={t(`templates.categories.${c}`)}
                        body={t(`templates.builder.categoryHints.${c}`)}
                        selected={d.category === c}
                        onPress={() => set({ category: c })}
                    />
                ))}
            </View>
        </FieldFrame>
    );
}

/**
 * The first step of an edit: what stays (the name, the language, for an
 * approved template the category) and how often Meta still allows it.
 */
export function EditPurposeStep({
    draft: d,
    set,
    locked,
    left,
}: Omit<StepProps, 'form'> & {
    /** The category cannot change. */
    locked: boolean;
    /** The edits left, where Meta limits them. */
    left: string | null;
}) {
    const { t } = useI18n();
    return (
        <>
            <SheetSection
                testID="builder-fixed"
                footer={t(
                    locked
                        ? 'templates.edit.categoryLocked'
                        : 'templates.edit.fixed',
                )}
            >
                <SheetInfo
                    icon={Type}
                    label={t('templates.builder.name')}
                    value={d.name}
                />
                <SheetInfo
                    icon={Languages}
                    label={t('templates.builder.languageOf')}
                    value={languageName(d.language)}
                />
                {locked ? (
                    <SheetInfo
                        icon={d.category === 'UTILITY' ? Package : Megaphone}
                        label={t('templates.detail.category')}
                        value={t(`templates.categories.${d.category}`)}
                    />
                ) : null}
            </SheetSection>
            {locked ? null : (
                <>
                    <CategoryChoice draft={d} set={set} />
                    <Notice title={t('templates.builder.categoryRule')} />
                </>
            )}
            {left ? <Notice testID="builder-edits-left" title={left} /> : null}
        </>
    );
}

/** What it is for, its name and its language. */
export function PurposeStep({
    draft: d,
    set,
    form,
    accounts,
}: StepProps & { accounts: { id: string; name: string }[] }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    // What was typed, before the name rule.
    const [raw, setRaw] = useState(d.name);
    const [languages, setLanguages] = useState(false);
    const name = normalizeName(raw);
    return (
        <>
            {accounts.length > 1 ? (
                <FieldFrame
                    label={t('templates.builder.account')}
                    {...form.field('account_id')}
                    errorTestID="builder-account-error"
                >
                    <View role="radiogroup" style={{ gap: spacing.sm }}>
                        {accounts.map((a) => (
                            <ChoiceCard
                                key={a.id}
                                testID={`builder-account-${a.id}`}
                                title={a.name}
                                selected={a.id === d.account_id}
                                onPress={() => {
                                    if (a.id === d.account_id) return;
                                    form.clear('account_id');
                                    set({
                                        account_id: a.id,
                                        // Example files are per account.
                                        headerHandle: '',
                                        headerAsset: undefined,
                                    });
                                }}
                            />
                        ))}
                    </View>
                </FieldFrame>
            ) : null}
            <CategoryChoice draft={d} set={set} />
            <Notice title={t('templates.builder.categoryRule')} />
            <TextField
                testID="builder-name"
                label={t('templates.builder.name')}
                placeholder="winter_sale"
                value={raw}
                autoCapitalize="none"
                autoCorrect={false}
                hint={
                    name && name !== raw
                        ? t('templates.builder.savedAs', { name })
                        : t('templates.builder.nameHint')
                }
                onChangeText={(v) => {
                    setRaw(v);
                    set({ name: normalizeName(v) });
                }}
                {...form.field('name')}
            />
            <FieldFrame
                {...form.field('language')}
                errorTestID="builder-language-error"
            >
                <SheetSection footer={t('templates.builder.languageHint')}>
                    <SheetRow
                        testID="builder-language"
                        icon={Languages}
                        title={
                            d.language
                                ? languageName(d.language)
                                : t('templates.builder.languageTitle')
                        }
                        subtitle={t('templates.builder.languageOf')}
                        chevron
                        onPress={() => setLanguages(true)}
                    />
                </SheetSection>
            </FieldFrame>
            <LanguagePicker
                visible={languages}
                onClose={() => setLanguages(false)}
                selected={d.language}
                onPick={(language) => {
                    form.clear('language');
                    set({ language });
                }}
            />
        </>
    );
}

const VARIABLE_ICON: Record<VariableKind, LucideIcon> = {
    name: UserRound,
    order: Hash,
    date: CalendarDays,
    amount: Wallet,
};

/** The example values Meta reviews the message with. */
function Examples({
    draft: d,
    set,
    form,
    part,
}: StepProps & { part: 'h' | 'b' }) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const vars = variablesOf(part === 'h' ? d.header : d.body);
    if (!vars.length) return null;
    return (
        <GroupBox
            title={t('templates.builder.examples')}
            footer={t('templates.builder.examplesHint')}
        >
            <View style={{ gap: spacing.md }}>
                {vars.map((v) => (
                    <TextField
                        key={v}
                        testID={`builder-example-${part}-${v}`}
                        label={t('templates.builder.example', {
                            name: `{{${v}}}`,
                        })}
                        value={d.examples[`${part}:${v}`] ?? ''}
                        onChangeText={(x) =>
                            set({
                                examples: {
                                    ...d.examples,
                                    [`${part}:${v}`]: x,
                                },
                            })
                        }
                        {...form.field(`example-${part}:${v}`)}
                    />
                ))}
            </View>
        </GroupBox>
    );
}

/** The text with its variables. */
export function MessageStep({ draft: d, set, form }: StepProps) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const cursor = useRef<number | undefined>(undefined);
    const insert = (kind?: VariableKind) => {
        const next = insertVariable(
            d,
            cursor.current,
            kind,
            kind && t(`templates.builder.variables.${kind}Example`),
        );
        // Behind the new variable, for the next one.
        if (cursor.current !== undefined)
            cursor.current += next.body.length - d.body.length;
        form.clear('body');
        set({ body: next.body, examples: next.examples });
    };
    const advice = adviceOf(d).filter((a) => a !== 'shortLink');
    return (
        <>
            <TextField
                testID="builder-body"
                label={t('templates.builder.body')}
                placeholder={t('templates.builder.bodyPlaceholder')}
                hint={t('templates.builder.bodyHint')}
                value={d.body}
                multiline
                maxLength={LIMITS.body}
                counter
                onSelectionChange={(e) => {
                    cursor.current = e.nativeEvent.selection.end;
                }}
                onChangeText={(body) => set({ body })}
                {...form.field('body')}
            />
            <GroupBox
                title={t('templates.builder.personal')}
                footer={t('templates.builder.personalHint')}
                padded={false}
            >
                {VARIABLE_KINDS.map((k) => (
                    <SheetRow
                        key={k}
                        testID={`builder-add-variable-${k}`}
                        icon={VARIABLE_ICON[k]}
                        title={t(`templates.builder.variables.${k}`)}
                        trailing={<PlusMark />}
                        onPress={() => insert(k)}
                    />
                ))}
                <SheetRow
                    testID="builder-add-variable"
                    icon={Braces}
                    title={t('templates.builder.variables.other')}
                    trailing={<PlusMark />}
                    onPress={() => insert()}
                />
            </GroupBox>
            <Examples draft={d} set={set} form={form} part="b" />
            {advice.map((a) => (
                <Notice
                    key={a}
                    testID={`builder-advice-${a}`}
                    tone="warning"
                    title={t(`templates.builder.advice.${a}`)}
                />
            ))}
            {variablesOf(d.body).length ? (
                <FieldFrame
                    label={t('templates.builder.format')}
                    hint={t('templates.builder.formatHint')}
                >
                    <Segmented<Format>
                        testID="builder-format"
                        label={t('templates.builder.format')}
                        value={d.format}
                        onChange={(format) => {
                            form.clear();
                            set(withFormat(d, format));
                        }}
                        options={[
                            {
                                value: 'POSITIONAL',
                                label: t('templates.builder.positional'),
                            },
                            {
                                value: 'NAMED',
                                label: t('templates.builder.named'),
                            },
                        ]}
                    />
                </FieldFrame>
            ) : null}
            <View style={{ height: spacing.xs }} />
        </>
    );
}

function PlusMark() {
    const { colors } = useTheme();
    return <Plus color={colors.primary} size={18} />;
}

const HEADER_ICON: Record<HeaderKind, LucideIcon> = {
    NONE: Minus,
    TEXT: Type,
    IMAGE: ImageIcon,
    VIDEO: Video,
    DOCUMENT: FileText,
};

/** What stands above and below the text. */
export function FrameStep({
    draft: d,
    set,
    form,
    file,
}: StepProps & {
    /** The example file of a photo, video or document. */
    file: {
        busy: boolean;
        /** The submitted template's own file is still the example. */
        kept?: boolean;
        onPick: () => void;
    };
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    return (
        <>
            <FieldFrame
                label={t('templates.builder.headerTitle')}
                {...(d.headerKind === 'TEXT' ? {} : form.field('header'))}
                errorTestID="builder-header-error"
            >
                <View role="radiogroup" style={{ gap: spacing.sm }}>
                    {HEADER_KINDS.map((k) => (
                        <ChoiceCard
                            key={k}
                            testID={`builder-header-${k}`}
                            icon={HEADER_ICON[k]}
                            title={t(`templates.builder.headerKinds.${k}`)}
                            body={t(`templates.builder.headerHints.${k}`)}
                            selected={k === d.headerKind}
                            onPress={() => {
                                if (k === d.headerKind) return;
                                form.clear('header');
                                set({
                                    headerKind: k,
                                    headerHandle: '',
                                    headerAsset: undefined,
                                });
                            }}
                        >
                            {k === 'NONE' ? null : k === 'TEXT' ? (
                                <TextField
                                    testID="builder-header-text"
                                    label={t('templates.builder.headerText')}
                                    value={d.header}
                                    maxLength={LIMITS.header}
                                    counter
                                    onChangeText={(header) => set({ header })}
                                    {...form.field('header')}
                                />
                            ) : (
                                <View style={{ gap: spacing.sm }}>
                                    <SheetButton
                                        plain
                                        testID="builder-header-file"
                                        icon={HEADER_ICON[k]}
                                        label={
                                            file.busy
                                                ? t(
                                                      'templates.builder.preparingFile',
                                                  )
                                                : (d.headerAsset?.name ??
                                                  t(
                                                      d.headerHandle
                                                          ? 'templates.builder.changeFile'
                                                          : 'templates.builder.pickFile',
                                                  ))
                                        }
                                        loading={file.busy}
                                        onPress={file.onPick}
                                    />
                                    <Notice
                                        title={t(
                                            file.kept
                                                ? 'templates.edit.fileKept'
                                                : 'templates.builder.headerFileHint',
                                        )}
                                    />
                                </View>
                            )}
                        </ChoiceCard>
                    ))}
                </View>
            </FieldFrame>
            {d.headerKind === 'TEXT' ? (
                <Examples draft={d} set={set} form={form} part="h" />
            ) : null}
            <TextField
                testID="builder-footer"
                label={t('templates.builder.footer')}
                optional
                hint={t('templates.builder.footerHint')}
                value={d.footer}
                maxLength={LIMITS.footer}
                counter
                onChangeText={(footer) => set({ footer })}
                {...form.field('footer')}
            />
        </>
    );
}

const BUTTON_ICON: Record<ButtonType, LucideIcon> = {
    QUICK_REPLY: Reply,
    URL: Link,
    PHONE_NUMBER: Phone,
    COPY_CODE: Copy,
};

/** What people can tap under the message. */
export function ButtonsStep({ draft: d, set, form }: StepProps) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const change = (i: number, patch: Partial<ButtonDraft>) =>
        set({
            buttons: d.buttons.map((b, j) =>
                j === i ? { ...b, ...patch } : b,
            ),
        });
    const addable = BUTTON_TYPES.filter((type) => canAddButton(d, type));
    return (
        <>
            {d.buttons.map((b, i) => (
                <GroupBox
                    key={b.key}
                    title={t(`templates.builder.buttonTypes.${b.type}`)}
                >
                    <View style={{ gap: spacing.md }}>
                        {b.type !== 'COPY_CODE' ? (
                            <TextField
                                testID={`builder-button-text-${i}`}
                                label={t('templates.builder.buttonText')}
                                value={b.text}
                                maxLength={LIMITS.buttonText}
                                counter
                                onChangeText={(text) => change(i, { text })}
                                {...form.field(`button-${i}-text`)}
                            />
                        ) : null}
                        {b.type === 'URL' ? (
                            <TextField
                                testID={`builder-button-url-${i}`}
                                label={t('templates.builder.url')}
                                hint={t('templates.builder.urlHint')}
                                placeholder="https://"
                                value={b.value}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="url"
                                onChangeText={(value) => change(i, { value })}
                                {...form.field(`button-${i}-value`)}
                            />
                        ) : null}
                        {b.type === 'URL' && variablesOf(b.value).length ? (
                            <TextField
                                testID={`builder-button-example-${i}`}
                                label={t('templates.builder.urlExample')}
                                placeholder="https://"
                                value={b.example}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="url"
                                onChangeText={(example) =>
                                    change(i, { example })
                                }
                                {...form.field(`button-${i}-example`)}
                            />
                        ) : null}
                        {b.type === 'PHONE_NUMBER' ? (
                            <TextField
                                testID={`builder-button-phone-${i}`}
                                label={t('templates.builder.phone')}
                                placeholder="+90 212 000 00 00"
                                value={b.value}
                                keyboardType="phone-pad"
                                onChangeText={(value) => change(i, { value })}
                                {...form.field(`button-${i}-value`)}
                            />
                        ) : null}
                        {b.type === 'COPY_CODE' ? (
                            <TextField
                                testID={`builder-button-code-${i}`}
                                label={t('templates.builder.code')}
                                value={b.value}
                                maxLength={LIMITS.coupon}
                                counter
                                autoCapitalize="characters"
                                autoCorrect={false}
                                onChangeText={(value) => change(i, { value })}
                                {...form.field(`button-${i}-value`)}
                            />
                        ) : null}
                        <SheetButton
                            plain
                            destructive
                            fit
                            testID={`builder-remove-button-${i}`}
                            icon={Trash2}
                            label={t('templates.builder.removeThisButton')}
                            onPress={() => {
                                // The ones after it get other numbers.
                                form.clear();
                                set({
                                    buttons: d.buttons.filter(
                                        (_, j) => j !== i,
                                    ),
                                });
                            }}
                        />
                    </View>
                </GroupBox>
            ))}
            <FieldFrame
                {...form.field('buttons')}
                errorTestID="builder-buttons-error"
            >
                <SheetSection
                    title={t('templates.builder.addButtonTitle')}
                    footer={t('templates.builder.buttonsRule')}
                >
                    {addable.map((type) => (
                        <SheetRow
                            key={type}
                            testID={`builder-add-${type}`}
                            icon={BUTTON_ICON[type]}
                            title={t(`templates.builder.buttonTypes.${type}`)}
                            subtitle={t(
                                `templates.builder.buttonHints.${type}`,
                            )}
                            trailing={<PlusMark />}
                            onPress={() => {
                                form.clear('buttons');
                                set({
                                    buttons: [
                                        ...d.buttons,
                                        {
                                            key:
                                                Math.max(
                                                    0,
                                                    ...d.buttons.map(
                                                        (b) => b.key,
                                                    ),
                                                ) + 1,
                                            type,
                                            text: '',
                                            value: '',
                                            example: '',
                                        },
                                    ],
                                });
                            }}
                        />
                    ))}
                </SheetSection>
            </FieldFrame>
        </>
    );
}
