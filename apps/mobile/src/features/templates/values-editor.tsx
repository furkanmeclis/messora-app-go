import {
    AtSign,
    Check,
    ChevronRight,
    FileImage,
    FileText,
    Film,
    Hash,
    Phone,
    Search,
    Tag,
    UserRound,
    type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useCan } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useAttributeKeys } from '@/features/contacts/api';
import { LibraryPicker } from '@/features/library/picker';
import type { MediaAsset } from '@/features/library/api';
import { useI18n } from '@/i18n/i18n';
import { fold } from '@/i18n/text';
import { DateTimeField } from '@/ui/date';
import {
    FieldFrame,
    fieldBox,
    FilterChip,
    GroupBox,
    MAX_FONT_SCALE,
    NativeSheet,
    SheetRow,
    SheetSection,
    StateView,
    systemType,
    TextField,
    type useFormErrors,
} from '@/ui/kit';

import type { Template } from './api';
import { fieldLabel, QUICK_FIELDS } from './fields';
import {
    CONTACT_FIELDS,
    fieldOf,
    fieldToken,
    isMediaHeader,
    sampleValue,
    shapeOf,
    type MediaHeaderKind,
    type ParamValues,
    type SampleContact,
} from './params';
import {
    readSlot,
    resolveValue,
    sentenceOf,
    templateSlots,
    writeSlot,
    type Slot,
} from './slots';

type Errors = ReturnType<typeof useFormErrors<string>>;

const FIELD_ICON: Record<string, LucideIcon> = {
    name: UserRound,
    first_name: UserRound,
    phone: Phone,
    email: AtSign,
};
const fieldIcon = (f: string) =>
    FIELD_ICON[f] ?? (f.startsWith('attr:') ? Tag : Hash);

/** The customer's fields by name, each with what a real contact has in it. */
export function FieldPicker({
    visible,
    onClose,
    onPick,
    contact,
    selected,
}: {
    visible: boolean;
    onClose: () => void;
    onPick: (field: string) => void;
    contact?: SampleContact;
    selected?: string;
}) {
    const { t } = useI18n();
    const can = useCan();
    const keys = useAttributeKeys(visible && can('contacts.read'));
    const [q, setQ] = useState('');
    const groups: { title: string; fields: string[] }[] = [
        {
            title: t('params.groups.contact'),
            fields: CONTACT_FIELDS.filter((f) => !f.startsWith('var')),
        },
        {
            title: t('params.groups.custom'),
            fields: (keys.data ?? []).map((k) => `attr:${k}`),
        },
        {
            title: t('params.groups.variables'),
            fields: CONTACT_FIELDS.filter((f) => f.startsWith('var')),
        },
    ];
    const needle = fold(q.trim());
    const shown = groups.map((g) => ({
        ...g,
        fields: g.fields.filter(
            (f) => !needle || fold(fieldLabel(t, f)).includes(needle),
        ),
    }));
    const many = groups.reduce((n, g) => n + g.fields.length, 0) > 12;
    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            size="full"
            title={t('params.chooseField')}
            subtitle={
                contact?.name
                    ? t('params.valuesOf', { name: contact.name })
                    : undefined
            }
            testID="field-picker"
        >
            {many ? (
                <TextField
                    testID="field-search"
                    label={t('params.searchField')}
                    icon={Search}
                    value={q}
                    onChangeText={setQ}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
            ) : null}
            {shown.map((g) => (
                <SheetSection key={g.title} title={g.title}>
                    {g.fields.map((f) => (
                        <SheetRow
                            key={f}
                            testID={`field-${f}`}
                            icon={fieldIcon(f)}
                            title={fieldLabel(t, f)}
                            subtitle={
                                contact
                                    ? (sampleValue(f, contact) ??
                                      t('params.emptyField'))
                                    : undefined
                            }
                            checked={f === selected}
                            onPress={() => {
                                onPick(f);
                                setQ('');
                                onClose();
                            }}
                        />
                    ))}
                </SheetSection>
            ))}
            {shown.every((g) => !g.fields.length) ? (
                <StateView kind="empty" title={t('params.noField')} />
            ) : null}
        </NativeSheet>
    );
}

/** The sentence around a variable, with every value in its place. */
function Sentence({
    slot,
    slots,
    values,
    contact,
}: {
    slot: Slot;
    slots: Slot[];
    values: ParamValues;
    contact?: SampleContact;
}) {
    const { t } = useI18n();
    const { colors } = useTheme();
    const shown = (s: Slot | undefined, variable: string) => {
        const r = s
            ? resolveValue(readSlot(values, s.id), contact, values.fallback)
            : undefined;
        if (r?.text) return r.text;
        // Without a contact a field is shown by its name.
        const field = s ? fieldOf(readSlot(values, s.id)) : undefined;
        return field ? fieldLabel(t, field) : `{{${variable}}}`;
    };
    return (
        <Text
            testID={`sentence-${slot.id}`}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[systemType.callout, { color: colors.textMuted }]}
        >
            {sentenceOf(slot.text, slot.variable).map((p, i) => {
                if ('text' in p) return p.text;
                const mine = p.variable === slot.variable;
                const s = mine
                    ? slot
                    : slots.find(
                          (x) =>
                              x.place === slot.place &&
                              x.card === slot.card &&
                              x.variable === p.variable,
                      );
                return (
                    <Text
                        key={i}
                        style={
                            mine
                                ? {
                                      color: colors.onPrimarySoft,
                                      backgroundColor: colors.primarySoft,
                                      fontWeight: '700',
                                  }
                                : { color: colors.text }
                        }
                    >
                        {mine
                            ? ` ${shown(s, p.variable)} `
                            : shown(s, p.variable)}
                    </Text>
                );
            })}
        </Text>
    );
}

/** A control that looks like a field and opens a sheet. */
function PickRow({
    icon: Icon,
    title,
    value,
    empty,
    error,
    onPress,
    testID,
}: {
    icon: LucideIcon;
    title: string;
    value?: string;
    /** Nothing is chosen yet: `title` is the invitation to do it. */
    empty?: boolean;
    error?: boolean;
    onPress: () => void;
    testID?: string;
}) {
    const { colors, spacing } = useTheme();
    return (
        <Pressable
            testID={testID}
            role="button"
            accessibilityLabel={value ? `${title}, ${value}` : title}
            onPress={onPress}
            style={[
                fieldBox(colors, { error }),
                {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    minHeight: 48,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 8,
                },
            ]}
        >
            <Icon color={colors.primary} size={18} />
            <View style={{ flex: 1 }}>
                <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                        systemType.callout,
                        {
                            color: empty ? colors.primary : colors.text,
                            fontWeight: '500',
                        },
                    ]}
                >
                    {title}
                </Text>
                {value ? (
                    <Text
                        numberOfLines={1}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.textMuted },
                        ]}
                    >
                        {value}
                    </Text>
                ) : null}
            </View>
            <ChevronRight color={colors.textMuted} size={18} />
        </Pressable>
    );
}

function SlotCard({
    slot,
    slots,
    title,
    values,
    onChange,
    contact,
    errors,
    pickField,
}: {
    slot: Slot;
    slots: Slot[];
    title: string;
    values: ParamValues;
    onChange: (v: ParamValues) => void;
    contact?: SampleContact;
    errors: Errors;
    pickField: (id: string) => void;
}) {
    const { t } = useI18n();
    const { colors, spacing } = useTheme();
    const value = readSlot(values, slot.id);
    const field = fieldOf(value);
    // Until something is filled in, the person decides where it comes from.
    const [asText, setAsText] = useState(Boolean(value) && !field);
    const text = field ? false : asText;
    const error = errors.errors[slot.id];
    const r = resolveValue(value, contact, values.fallback);
    const set = (v: string) => {
        errors.clear(slot.id);
        onChange(writeSlot(values, slot.id, v));
    };
    const name = field ? fieldLabel(t, field) : '';
    return (
        <GroupBox title={title} testID={`slot-${slot.id}`}>
            <View style={{ gap: spacing.md }}>
                <Sentence
                    slot={slot}
                    slots={slots}
                    values={values}
                    contact={contact}
                />
                <View
                    role="radiogroup"
                    style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
                >
                    <FilterChip
                        testID={`slot-${slot.id}-field`}
                        label={t('params.modes.field')}
                        selected={!text}
                        onPress={() => {
                            if (text) {
                                setAsText(false);
                                set('');
                            }
                        }}
                    />
                    <FilterChip
                        testID={`slot-${slot.id}-text`}
                        label={t('params.modes.text')}
                        selected={text}
                        onPress={() => {
                            if (!text) {
                                setAsText(true);
                                set('');
                            }
                        }}
                    />
                </View>
                {text ? (
                    <TextField
                        testID={`slot-${slot.id}-value`}
                        label={t('params.textLabel')}
                        value={value}
                        onChangeText={set}
                        placeholder={
                            slot.example
                                ? t('params.example', { value: slot.example })
                                : undefined
                        }
                        hint={t('params.textHint')}
                        maxLength={slot.place === 'header' ? 60 : 1024}
                        autoCapitalize={
                            slot.place === 'button' ? 'none' : 'sentences'
                        }
                        autoCorrect={slot.place !== 'button'}
                        {...errors.field(slot.id)}
                    />
                ) : (
                    <FieldFrame
                        {...errors.field(slot.id)}
                        errorTestID={`slot-${slot.id}-error`}
                    >
                        <PickRow
                            testID={`slot-${slot.id}-pick`}
                            icon={field ? fieldIcon(field) : UserRound}
                            title={field ? name : t('params.chooseField')}
                            empty={!field}
                            value={
                                field && contact
                                    ? (sampleValue(field, contact) ??
                                      t('params.emptyFor', {
                                          name: contact.name ?? '',
                                      }))
                                    : undefined
                            }
                            error={Boolean(error)}
                            onPress={() => pickField(slot.id)}
                        />
                        {!field ? (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    gap: 8,
                                    marginTop: 4,
                                }}
                            >
                                {QUICK_FIELDS.map((f) => (
                                    <FilterChip
                                        key={f}
                                        testID={`slot-${slot.id}-quick-${f}`}
                                        label={fieldLabel(t, f)}
                                        onPress={() => set(fieldToken(f))}
                                    />
                                ))}
                            </View>
                        ) : null}
                    </FieldFrame>
                )}
                {field ? (
                    <TextField
                        testID={`slot-${slot.id}-fallback`}
                        label={t('params.fallback')}
                        optional
                        value={values.fallback[field] ?? ''}
                        onChangeText={(v) =>
                            onChange({
                                ...values,
                                fallback: { ...values.fallback, [field]: v },
                            })
                        }
                        placeholder={t('params.fallbackExample')}
                        hint={t('params.fallbackHint', { field: name })}
                        maxLength={200}
                    />
                ) : null}
                {r.missing.length && contact ? (
                    <Text
                        testID={`slot-${slot.id}-missing`}
                        maxFontSizeMultiplier={MAX_FONT_SCALE}
                        style={[
                            systemType.footnote,
                            { color: colors.onWarningSoft, fontWeight: '500' },
                        ]}
                    >
                        {t('params.skipped', { name: contact.name ?? '' })}
                    </Text>
                ) : null}
            </View>
        </GroupBox>
    );
}

const FILE_ICON: Record<MediaHeaderKind, LucideIcon> = {
    image: FileImage,
    video: Film,
    document: FileText,
};

function FileField({
    id,
    kind,
    name,
    errors,
    onPress,
    label,
    hint,
}: {
    id: string;
    kind: MediaHeaderKind;
    name?: string;
    errors: Errors;
    onPress: () => void;
    label: string;
    hint?: string;
}) {
    const { t } = useI18n();
    return (
        <FieldFrame
            label={label}
            hint={hint}
            {...errors.field(id)}
            errorTestID={`slot-${id}-error`}
        >
            <PickRow
                testID={`slot-${id}`}
                icon={name ? Check : FILE_ICON[kind]}
                title={name ?? t(`params.pickFile.${kind}`)}
                value={name ? t('params.changeFile') : undefined}
                empty={!name}
                error={Boolean(errors.errors[id])}
                onPress={onPress}
            />
        </FieldFrame>
    );
}

/**
 * Where a template's values come from when it is sent to many: every
 * variable in its own sentence, filled with a field of the contact (picked
 * by name, with a value for contacts where it is empty) or with the same
 * text for everyone; and the header's file, a coupon, an offer's end, a
 * place and the cards of a carousel when the template has them. `contact`
 * is a real contact of the audience, whose values are shown.
 */
export function TemplateValuesEditor({
    template,
    values,
    onChange,
    contact,
    errors,
}: {
    template: Template;
    values: ParamValues;
    onChange: (v: ParamValues) => void;
    contact?: SampleContact;
    errors: Errors;
}) {
    const { t } = useI18n();
    const { spacing } = useTheme();
    const shape = useMemo(() => shapeOf(template), [template]);
    const slots = useMemo(() => templateSlots(template), [template]);
    const [picking, setPicking] = useState<string | null>(null);
    const [file, setFile] = useState<{
        id: string;
        kind: MediaHeaderKind;
        card?: number;
    } | null>(null);
    const [fileOpen, setFileOpen] = useState(false);
    const openFile = (f: NonNullable<typeof file>) => {
        setFile(f);
        setFileOpen(true);
    };

    const picked = (a: MediaAsset) => {
        if (!file) return;
        errors.clear(file.id);
        const media = {
            type: file.kind,
            asset_id: a.id,
            ...(file.kind === 'document'
                ? { filename: a.name.slice(0, 240) }
                : {}),
        };
        if (file.card === undefined)
            return onChange({ ...values, media, mediaName: a.name });
        const cards = shape.cards.map(
            (_, k) => values.cards[k] ?? { body: {}, buttons: {} },
        );
        cards[file.card] = {
            ...cards[file.card]!,
            media,
            mediaName: a.name,
        };
        onChange({ ...values, cards });
    };

    const titleOf = (s: Slot) => {
        const own = slots.filter(
            (x) => x.place === s.place && x.card === s.card,
        );
        const where =
            s.place === 'otp'
                ? t('params.otp')
                : s.place === 'button'
                  ? t('params.buttonOf', { text: s.button ?? '' })
                  : s.place === 'header'
                    ? t('params.places.header')
                    : t('params.places.body');
        const nth =
            own.length > 1
                ? ` · ${t('params.nth', {
                      index: own.indexOf(s) + 1,
                      count: own.length,
                  })}`
                : '';
        return s.card === undefined
            ? `${where}${nth}`
            : `${t('params.card', { n: s.card + 1 })} · ${where}${nth}`;
    };
    const location = values.location ?? {
        latitude: '',
        longitude: '',
        name: '',
        address: '',
    };
    const place = (patch: Partial<typeof location>) =>
        onChange({ ...values, location: { ...location, ...patch } });

    const card = (s: Slot) => (
        <SlotCard
            key={s.id}
            slot={s}
            slots={slots}
            title={titleOf(s)}
            values={values}
            onChange={onChange}
            contact={contact}
            errors={errors}
            pickField={setPicking}
        />
    );

    return (
        <View style={{ gap: spacing.lg }}>
            {isMediaHeader(shape.header) ? (
                <GroupBox title={t('params.places.header')}>
                    <FileField
                        id="media"
                        kind={shape.header}
                        label={t('params.file')}
                        hint={t('params.fileHint')}
                        name={values.media ? values.mediaName : undefined}
                        errors={errors}
                        onPress={() =>
                            openFile({
                                id: 'media',
                                kind: shape.header as MediaHeaderKind,
                            })
                        }
                    />
                </GroupBox>
            ) : null}
            {shape.header === 'location' ? (
                <GroupBox title={t('params.location.title')}>
                    <View style={{ gap: spacing.md }}>
                        <TextField
                            testID="slot-location-name"
                            label={t('params.location.name')}
                            optional
                            value={location.name}
                            onChangeText={(name) => place({ name })}
                        />
                        <TextField
                            testID="slot-location-address"
                            label={t('params.location.address')}
                            optional
                            value={location.address}
                            onChangeText={(address) => place({ address })}
                        />
                        <TextField
                            testID="slot-location-latitude"
                            label={t('params.location.latitude')}
                            value={location.latitude}
                            placeholder="41.0082"
                            keyboardType="numbers-and-punctuation"
                            onChangeText={(latitude) => place({ latitude })}
                            {...errors.field('location')}
                        />
                        <TextField
                            testID="slot-location-longitude"
                            label={t('params.location.longitude')}
                            value={location.longitude}
                            placeholder="28.9784"
                            hint={t('params.location.hint')}
                            keyboardType="numbers-and-punctuation"
                            onChangeText={(longitude) => {
                                errors.clear('location');
                                place({ longitude });
                            }}
                        />
                    </View>
                </GroupBox>
            ) : null}
            {slots.filter((s) => s.card === undefined).map(card)}
            {shape.copyCode.length || shape.lto ? (
                <GroupBox title={t('params.offer.title')}>
                    <View style={{ gap: spacing.md }}>
                        {shape.copyCode.length ? (
                            <TextField
                                testID="slot-coupon"
                                label={t('params.coupon')}
                                value={values.coupon}
                                placeholder={
                                    shape.examples.coupon
                                        ? t('params.example', {
                                              value: shape.examples.coupon,
                                          })
                                        : undefined
                                }
                                autoCapitalize="characters"
                                autoCorrect={false}
                                maxLength={shape.lto ? 15 : 20}
                                onChangeText={(coupon) =>
                                    onChange({ ...values, coupon })
                                }
                                {...errors.field('coupon')}
                            />
                        ) : null}
                        {shape.lto ? (
                            <DateTimeField
                                testID="slot-expiration"
                                label={t('params.expiration')}
                                hint={t('params.expirationHint')}
                                min={new Date()}
                                value={
                                    values.expirationMs
                                        ? new Date(
                                              values.expirationMs,
                                          ).toISOString()
                                        : null
                                }
                                onChange={(iso) =>
                                    onChange({
                                        ...values,
                                        expirationMs: iso
                                            ? new Date(iso).getTime()
                                            : undefined,
                                    })
                                }
                                {...errors.field('expiration')}
                            />
                        ) : null}
                    </View>
                </GroupBox>
            ) : null}
            {shape.cards.map((c, k) => (
                <View key={k} style={{ gap: spacing.lg }}>
                    <GroupBox title={t('params.card', { n: k + 1 })}>
                        <FileField
                            id={`card:${k}:media`}
                            kind={c.header}
                            label={t('params.file')}
                            name={
                                values.cards[k]?.media
                                    ? values.cards[k]?.mediaName
                                    : undefined
                            }
                            errors={errors}
                            onPress={() =>
                                openFile({
                                    id: `card:${k}:media`,
                                    kind: c.header,
                                    card: k,
                                })
                            }
                        />
                    </GroupBox>
                    {slots.filter((s) => s.card === k).map(card)}
                </View>
            ))}
            <FieldPicker
                visible={picking !== null}
                onClose={() => setPicking(null)}
                contact={contact}
                selected={
                    picking ? fieldOf(readSlot(values, picking)) : undefined
                }
                onPick={(f) => {
                    if (!picking) return;
                    errors.clear(picking);
                    onChange(writeSlot(values, picking, fieldToken(f)));
                }}
            />
            {file ? (
                <LibraryPicker
                    visible={fileOpen}
                    onClose={() => setFileOpen(false)}
                    kinds={[file.kind]}
                    onPick={picked}
                />
            ) : null}
        </View>
    );
}
