import { useRouter } from 'expo-router';
import { Plus, Users, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { isContactLimit } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Banner,
    Button,
    Chip,
    IconButton,
    Screen,
    Section,
    Text,
    TextField,
    useToast,
} from '@/ui';

import { useAttributeKeys, useCreateContact, useUpdateContact } from './api';
import {
    createBody,
    displayName,
    emptyForm,
    formFromContact,
    hasErrors,
    updateBody,
    validateForm,
    VAR_KEYS,
    type Contact,
    type ContactForm,
    type FormErrors,
} from './helpers';
import { TagChips } from './tag-picker';

/**
 * Create or edit a contact. A full contact tier is explained in place
 * (no billing link: the app never shows billing).
 */
export function ContactFormScreen({ contact }: { contact?: Contact }) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const { spacing } = useTheme();
    const isNew = !contact;
    const [initial] = useState<ContactForm>(() =>
        contact ? formFromContact(contact) : emptyForm(),
    );
    const [form, setForm] = useState<ContactForm>(initial);
    const [errors, setErrors] = useState<FormErrors>({});
    const [failure, setFailure] = useState<unknown>(null);
    const tags = useTags();
    const keys = useAttributeKeys();
    const create = useCreateContact();
    const update = useUpdateContact(contact?.id ?? '-');
    const busy = create.isPending || update.isPending;

    const set = <K extends keyof ContactForm>(k: K, v: ContactForm[K]) =>
        setForm((f) => ({ ...f, [k]: v }));
    const setAttr = (
        i: number,
        patch: Partial<{ key: string; value: string }>,
    ) =>
        set(
            'attributes',
            form.attributes.map((a, j) => (j === i ? { ...a, ...patch } : a)),
        );

    const done = () =>
        router.canGoBack() ? router.back() : router.replace('/contacts');

    const submit = () => {
        const e = validateForm(form, isNew);
        setErrors(e);
        setFailure(null);
        if (hasErrors(e)) return;
        const onError = (err: unknown) => setFailure(err);
        if (isNew) {
            create.mutate(createBody(form), {
                onSuccess: (c) => {
                    toast.show(
                        t('contacts.created_toast', { name: displayName(c) }),
                        'success',
                    );
                    router.replace(`/contacts/${c.id}` as never);
                },
                onError,
            });
            return;
        }
        const body = updateBody(initial, form);
        if (Object.keys(body).length === 0) return done();
        update.mutate(body, {
            onSuccess: () => {
                toast.show(t('contacts.saved'), 'success');
                done();
            },
            onError,
        });
    };

    const unusedKeys = (keys.data ?? []).filter(
        (k) => !form.attributes.some((a) => a.key.trim() === k),
    );

    return (
        <Screen
            title={isNew ? t('contacts.newTitle') : t('contacts.editTitle')}
            onBack={done}
            scroll={false}
            actions={
                <Button
                    testID="contact-save"
                    label={t('common.save')}
                    loading={busy}
                    onPress={submit}
                />
            }
        >
            <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{
                        paddingBottom: spacing.xxxl,
                        width: '100%',
                        maxWidth: 640,
                        alignSelf: 'center',
                    }}
                >
                    {failure ? (
                        <View
                            style={{
                                paddingHorizontal: spacing.lg,
                                marginTop: spacing.md,
                            }}
                        >
                            <Banner
                                testID={
                                    isContactLimit(failure)
                                        ? 'contact-limit'
                                        : 'contact-error'
                                }
                                tone={
                                    isContactLimit(failure)
                                        ? 'warning'
                                        : 'danger'
                                }
                                icon={
                                    isContactLimit(failure) ? Users : undefined
                                }
                                title={
                                    isContactLimit(failure)
                                        ? t('contacts.limitTitle')
                                        : errorMessage(t, failure)
                                }
                                body={
                                    isContactLimit(failure)
                                        ? errorMessage(t, failure)
                                        : undefined
                                }
                            />
                        </View>
                    ) : null}
                    <View
                        style={{
                            padding: spacing.lg,
                            gap: spacing.lg,
                        }}
                    >
                        {isNew ? (
                            <TextField
                                testID="contact-phone"
                                label={t('contacts.phone')}
                                hint={t('contacts.phoneHint')}
                                error={
                                    errors.phone
                                        ? t('contacts.phoneInvalid')
                                        : null
                                }
                                value={form.phone}
                                onChangeText={(v) => set('phone', v)}
                                placeholder="+90 532 123 45 67"
                                keyboardType="phone-pad"
                                textContentType="telephoneNumber"
                                autoComplete="tel"
                                autoFocus
                            />
                        ) : null}
                        <TextField
                            testID="contact-name"
                            label={t('contacts.name')}
                            value={form.name}
                            onChangeText={(v) => set('name', v)}
                            placeholder={t('contacts.namePlaceholder')}
                            textContentType="name"
                            autoComplete="name"
                        />
                        <TextField
                            testID="contact-email"
                            label={`${t('contacts.email')} (${t('common.optional')})`}
                            error={
                                errors.email ? t('contacts.emailInvalid') : null
                            }
                            value={form.email}
                            onChangeText={(v) => set('email', v)}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            textContentType="emailAddress"
                        />
                    </View>

                    <Section title={t('contacts.tags')}>
                        <View style={{ padding: spacing.md }}>
                            <TagChips
                                tags={tags.data ?? []}
                                value={form.tags}
                                onChange={(ids) => set('tags', ids)}
                            />
                        </View>
                    </Section>

                    <Section title={t('contacts.customFields')}>
                        <View style={{ padding: spacing.md, gap: spacing.md }}>
                            {form.attributes.map((a, i) => (
                                <View
                                    key={i}
                                    style={{
                                        flexDirection: 'row',
                                        gap: spacing.sm,
                                        alignItems: 'flex-end',
                                    }}
                                >
                                    <View style={{ flex: 1 }}>
                                        <TextField
                                            label={t('contacts.fieldKey')}
                                            value={a.key}
                                            onChangeText={(v) =>
                                                setAttr(i, { key: v })
                                            }
                                            autoCapitalize="none"
                                            autoCorrect={false}
                                            error={
                                                errors.attributes?.includes(i)
                                                    ? t(
                                                          'contacts.fieldKeyInvalid',
                                                      )
                                                    : null
                                            }
                                        />
                                    </View>
                                    <View style={{ flex: 1.4 }}>
                                        <TextField
                                            label={t('contacts.fieldValue')}
                                            value={a.value}
                                            onChangeText={(v) =>
                                                setAttr(i, { value: v })
                                            }
                                        />
                                    </View>
                                    <IconButton
                                        icon={X}
                                        label={t('contacts.removeField', {
                                            name: a.key || String(i + 1),
                                        })}
                                        tone="textMuted"
                                        onPress={() =>
                                            set(
                                                'attributes',
                                                form.attributes.filter(
                                                    (_, j) => j !== i,
                                                ),
                                            )
                                        }
                                    />
                                </View>
                            ))}
                            {unusedKeys.length > 0 ? (
                                <View
                                    style={{
                                        flexDirection: 'row',
                                        flexWrap: 'wrap',
                                        gap: spacing.sm,
                                    }}
                                >
                                    {unusedKeys.slice(0, 12).map((k) => (
                                        <Chip
                                            key={k}
                                            label={k}
                                            icon={Plus}
                                            onPress={() =>
                                                set('attributes', [
                                                    ...form.attributes,
                                                    { key: k, value: '' },
                                                ])
                                            }
                                        />
                                    ))}
                                </View>
                            ) : null}
                            <Button
                                testID="contact-add-field"
                                label={t('contacts.addField')}
                                icon={Plus}
                                variant="ghost"
                                onPress={() =>
                                    set('attributes', [
                                        ...form.attributes,
                                        { key: '', value: '' },
                                    ])
                                }
                            />
                            {VAR_KEYS.map((k) => (
                                <TextField
                                    key={k}
                                    label={t('contacts.variable', {
                                        n: k.slice(3),
                                    })}
                                    value={form.vars[k]}
                                    onChangeText={(v) =>
                                        set('vars', { ...form.vars, [k]: v })
                                    }
                                />
                            ))}
                        </View>
                    </Section>
                    {hasErrors(errors) ? (
                        <Text
                            color="danger"
                            role="alert"
                            style={{ padding: spacing.lg }}
                        >
                            {t('errors.VALIDATION_FAILED')}
                        </Text>
                    ) : null}
                </ScrollView>
            </KeyboardAvoidingView>
        </Screen>
    );
}
