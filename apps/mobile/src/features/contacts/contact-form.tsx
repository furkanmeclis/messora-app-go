import { getLocales } from 'expo-localization';
import {
    ChevronRight,
    Mail,
    Phone,
    Plus,
    SlidersHorizontal,
    Tag as TagIcon,
    Trash2,
    UserRound,
} from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { isContactLimit } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    FilterChip,
    IconTap,
    NativeSheet,
    Notice,
    SheetRow,
    SheetSection,
    SheetText,
    TextField,
    useFormErrors,
} from '@/ui/kit';

import { useAttributeKeys, useCreateContact, useUpdateContact } from './api';
import {
    createBody,
    displayName,
    emptyForm,
    formatAddress,
    formFromContact,
    phonePrefix,
    sameTag,
    updateBody,
    validateForm,
    VAR_KEYS,
    type Contact,
    type ContactForm,
} from './helpers';
import { TagChip, TagPicker } from './tag-picker';

/**
 * A new contact, or one being edited, in a sheet. What everybody fills in
 * comes first (number, name, e-mail, tags); the workspace's own fields wait
 * behind "More fields" and open by themselves when the contact has some.
 * Tags are the sheet's second page, with a back button. A full contact tier
 * is explained in place (the app never shows billing).
 *
 * Mount it with a `key` per opening: it starts from `contact` then.
 */
export function ContactFormSheet({
    visible,
    contact,
    onClose,
    onSaved,
}: {
    visible: boolean;
    contact?: Contact;
    onClose: () => void;
    /** With the saved contact; the sheet is closed by its parent. */
    onSaved: (contact: Contact) => void;
}) {
    const t = useT();
    const { colors, spacing } = useTheme();
    const isNew = !contact;
    const [initial] = useState<ContactForm>(() =>
        contact
            ? formFromContact(contact)
            : {
                  ...emptyForm(),
                  phone: phonePrefix(getLocales()[0]?.regionCode),
              },
    );
    const [form, setForm] = useState<ContactForm>(initial);
    // A row's key follows it when another one is removed.
    const nextKey = useRef(initial.attributes.length);
    const [rowKeys, setRowKeys] = useState<number[]>(() =>
        initial.attributes.map((_, i) => i),
    );
    const [page, setPage] = useState<'form' | 'tags'>('form');
    const [more, setMore] = useState(
        () =>
            initial.attributes.length > 0 ||
            VAR_KEYS.some((k) => initial.vars[k]),
    );
    const errors = useFormErrors<string>();
    const [failure, setFailure] = useState<unknown>(null);
    const tags = useTags();
    const keys = useAttributeKeys(visible);
    const create = useCreateContact();
    const update = useUpdateContact(contact?.id ?? '-');
    const busy = create.isPending || update.isPending;

    const set = <K extends keyof ContactForm>(k: K, v: ContactForm[K]) =>
        setForm((f) => ({ ...f, [k]: v }));
    const setAttr = (
        i: number,
        patch: Partial<{ key: string; value: string }>,
    ) =>
        setForm((f) => ({
            ...f,
            attributes: f.attributes.map((a, j) =>
                j === i ? { ...a, ...patch } : a,
            ),
        }));
    const addAttr = (key: string) => {
        const row = nextKey.current++;
        setRowKeys((r) => [...r, row]);
        setForm((f) => ({
            ...f,
            attributes: [...f.attributes, { key, value: '' }],
        }));
    };
    const removeAttr = (i: number) => {
        setRowKeys((r) => r.filter((_, j) => j !== i));
        setForm((f) => ({
            ...f,
            attributes: f.attributes.filter((_, j) => j !== i),
        }));
    };

    const submit = () => {
        const e = validateForm(form, isNew);
        setFailure(null);
        const ok = errors.check({
            phone: e.phone && t('contacts.phoneInvalid'),
            email: e.email && t('contacts.emailInvalid'),
            ...Object.fromEntries(
                (e.attributes ?? []).map((i) => [
                    `key.${rowKeys[i] ?? i}`,
                    t('contacts.fieldKeyInvalid'),
                ]),
            ),
        });
        if (!ok) return;
        const handlers = {
            onSuccess: (saved: Contact) => onSaved(saved),
            onError: (err: unknown) => {
                setFailure(err);
                errors.fromApi(err, ['phone', 'name', 'email']);
            },
        };
        if (!contact) return create.mutate(createBody(form), handlers);
        const body = updateBody(initial, form);
        if (Object.keys(body).length === 0) return onClose();
        update.mutate(body, handlers);
    };

    const unusedKeys = (keys.data ?? []).filter(
        (k) => !form.attributes.some((a) => a.key.trim() === k),
    );
    const limit = failure ? isContactLimit(failure) : false;

    return (
        <NativeSheet
            visible={visible}
            onClose={onClose}
            onBack={page === 'tags' ? () => setPage('form') : undefined}
            size="full"
            testID="contact-form"
            title={
                page === 'tags'
                    ? t('contacts.tags')
                    : isNew
                      ? t('contacts.newTitle')
                      : t('contacts.editTitle')
            }
            subtitle={
                page === 'form' && contact
                    ? [displayName(t, contact), formatAddress(contact)]
                          .filter(Boolean)
                          .join(' · ')
                    : undefined
            }
            action={
                page === 'tags'
                    ? {
                          testID: 'contact-tags-done',
                          label: t('common.done'),
                          onPress: () => setPage('form'),
                      }
                    : {
                          testID: 'contact-save',
                          label: t('common.save'),
                          loading: busy,
                          onPress: submit,
                      }
            }
            error={failure && !limit ? errorMessage(t, failure) : null}
        >
            {page === 'tags' ? (
                <TagPicker
                    tags={tags.data}
                    value={form.tags}
                    onChange={(v) => set('tags', v)}
                />
            ) : (
                <>
                    {limit ? (
                        <Notice
                            testID="contact-limit"
                            tone="warning"
                            title={t('contacts.limitTitle')}
                            body={errorMessage(t, failure)}
                        />
                    ) : null}
                    {isNew ? (
                        <TextField
                            testID="contact-phone"
                            label={t('contacts.phone')}
                            hint={t('contacts.phoneHint')}
                            icon={Phone}
                            value={form.phone}
                            onChangeText={(v) => set('phone', v)}
                            placeholder="+90 532 123 45 67"
                            keyboardType="phone-pad"
                            autoComplete="tel"
                            autoFocus
                            {...errors.field('phone')}
                        />
                    ) : null}
                    <TextField
                        testID="contact-name"
                        label={t('contacts.name')}
                        icon={UserRound}
                        value={form.name}
                        onChangeText={(v) => set('name', v)}
                        placeholder={t('contacts.namePlaceholder')}
                        autoCapitalize="words"
                        autoComplete="name"
                        maxLength={200}
                        optional
                        {...errors.field('name')}
                    />
                    <TextField
                        testID="contact-email"
                        label={t('contacts.email')}
                        icon={Mail}
                        optional
                        value={form.email}
                        onChangeText={(v) => set('email', v)}
                        placeholder="ayse@example.com"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        maxLength={254}
                        {...errors.field('email')}
                    />

                    <View style={{ gap: spacing.sm }}>
                        <SheetText kind="heading">
                            {t('contacts.tags')}
                        </SheetText>
                        {form.tags.length ? (
                            <View
                                style={{
                                    flexDirection: 'row',
                                    flexWrap: 'wrap',
                                    gap: spacing.sm,
                                }}
                            >
                                {form.tags.map((name) => (
                                    <TagChip
                                        key={name}
                                        name={name}
                                        color={
                                            tags.data?.find((x) =>
                                                sameTag(x.name, name),
                                            )?.color
                                        }
                                        onRemove={() =>
                                            set(
                                                'tags',
                                                form.tags.filter(
                                                    (n) => n !== name,
                                                ),
                                            )
                                        }
                                    />
                                ))}
                            </View>
                        ) : null}
                        <SheetSection>
                            <SheetRow
                                testID="contact-form-tags"
                                icon={TagIcon}
                                title={t('contacts.chooseTags')}
                                chevron
                                onPress={() => setPage('tags')}
                            />
                        </SheetSection>
                    </View>

                    {!more ? (
                        <SheetSection>
                            <SheetRow
                                testID="contact-more-fields"
                                icon={SlidersHorizontal}
                                title={t('contacts.moreFields')}
                                subtitle={t('contacts.moreFieldsBody')}
                                trailing={
                                    <ChevronRight
                                        color={colors.textMuted}
                                        size={18}
                                        style={{
                                            transform: [{ rotate: '90deg' }],
                                        }}
                                    />
                                }
                                onPress={() => setMore(true)}
                            />
                        </SheetSection>
                    ) : (
                        <>
                            <View style={{ gap: spacing.md }}>
                                <SheetText kind="heading">
                                    {t('contacts.customFields')}
                                </SheetText>
                                {form.attributes.map((a, i) => {
                                    const key = rowKeys[i] ?? i;
                                    return (
                                        <View
                                            key={key}
                                            style={{
                                                gap: spacing.md,
                                                padding: spacing.md,
                                                borderRadius: 14,
                                                backgroundColor:
                                                    colors.sheetCard,
                                            }}
                                        >
                                            <View
                                                style={{
                                                    flexDirection: 'row',
                                                    gap: spacing.sm,
                                                }}
                                            >
                                                <TextField
                                                    testID={`contact-field-key-${i}`}
                                                    label={t(
                                                        'contacts.fieldKey',
                                                    )}
                                                    placeholder="city"
                                                    value={a.key}
                                                    onChangeText={(v) =>
                                                        setAttr(i, { key: v })
                                                    }
                                                    autoCapitalize="none"
                                                    autoCorrect={false}
                                                    style={{ flex: 1 }}
                                                    {...errors.field(
                                                        `key.${key}`,
                                                    )}
                                                />
                                                <View
                                                    style={{ paddingTop: 28 }}
                                                >
                                                    <IconTap
                                                        icon={Trash2}
                                                        color={colors.danger}
                                                        label={t(
                                                            'contacts.removeField',
                                                            {
                                                                name:
                                                                    a.key ||
                                                                    String(
                                                                        i + 1,
                                                                    ),
                                                            },
                                                        )}
                                                        onPress={() =>
                                                            removeAttr(i)
                                                        }
                                                    />
                                                </View>
                                            </View>
                                            <TextField
                                                testID={`contact-field-value-${i}`}
                                                label={t('contacts.fieldValue')}
                                                value={a.value}
                                                onChangeText={(v) =>
                                                    setAttr(i, { value: v })
                                                }
                                                maxLength={1000}
                                            />
                                        </View>
                                    );
                                })}
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        flexWrap: 'wrap',
                                        gap: spacing.sm,
                                    }}
                                >
                                    {unusedKeys.slice(0, 12).map((k) => (
                                        <FilterChip
                                            key={k}
                                            label={k}
                                            trailing={
                                                <Plus
                                                    color={colors.textMuted}
                                                    size={14}
                                                />
                                            }
                                            onPress={() => addAttr(k)}
                                        />
                                    ))}
                                </View>
                                <SheetSection>
                                    <SheetRow
                                        testID="contact-add-field"
                                        icon={Plus}
                                        title={t('contacts.addField')}
                                        onPress={() => addAttr('')}
                                    />
                                </SheetSection>
                            </View>
                            <SheetText kind="heading">
                                {t('contacts.variables')}
                            </SheetText>
                            {VAR_KEYS.map((k) => (
                                <TextField
                                    key={k}
                                    testID={`contact-${k}`}
                                    label={t('contacts.variable', {
                                        n: k.slice(3),
                                    })}
                                    value={form.vars[k]}
                                    onChangeText={(v) =>
                                        setForm((f) => ({
                                            ...f,
                                            vars: { ...f.vars, [k]: v },
                                        }))
                                    }
                                    maxLength={500}
                                />
                            ))}
                        </>
                    )}
                </>
            )}
        </NativeSheet>
    );
}
