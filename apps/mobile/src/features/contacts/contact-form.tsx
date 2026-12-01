import { Stack, useRouter } from 'expo-router';
import { Plus, Tag as TagIcon, Trash2, Users } from 'lucide-react-native';
import { Fragment, useRef, useState } from 'react';

import { isContactLimit } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useTags } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormSection,
    FormTextField,
    HeaderTextButton,
    useToast,
} from '@/ui/kit';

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
import { TagSheet } from './tag-picker';

/**
 * Create or edit a contact as a native form, with Cancel and Save in the
 * header and the errors under their fields. A full contact tier is
 * explained in place (no billing link: the app never shows billing).
 */
export function ContactFormScreen({ contact }: { contact?: Contact }) {
    const t = useT();
    const router = useRouter();
    const toast = useToast();
    const { colors } = useTheme();
    const isNew = !contact;
    const [initial] = useState<ContactForm>(() =>
        contact ? formFromContact(contact) : emptyForm(),
    );
    const [form, setForm] = useState<ContactForm>(initial);
    // Native fields keep their own text: each custom field row keeps a
    // stable key so removing one does not shift the others' text.
    const nextKey = useRef(initial.attributes.length);
    const [rowKeys, setRowKeys] = useState<number[]>(() =>
        initial.attributes.map((_, i) => i),
    );
    const [errors, setErrors] = useState<FormErrors>({});
    const [failure, setFailure] = useState<unknown>(null);
    const [tagSheet, setTagSheet] = useState(false);
    const [tagDraft, setTagDraft] = useState<string[]>([]);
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
        setForm((f) => ({
            ...f,
            attributes: f.attributes.map((a, j) =>
                j === i ? { ...a, ...patch } : a,
            ),
        }));
    const addAttr = (key: string) => {
        setRowKeys((r) => [...r, nextKey.current++]);
        set('attributes', [...form.attributes, { key, value: '' }]);
    };
    const removeAttr = (i: number) => {
        setRowKeys((r) => r.filter((_, j) => j !== i));
        set(
            'attributes',
            form.attributes.filter((_, j) => j !== i),
        );
    };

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
    const tagNames = (tags.data ?? [])
        .filter((tag) => form.tags.includes(tag.id))
        .map((tag) => tag.name);
    const limit = failure ? isContactLimit(failure) : false;

    return (
        <>
            <Stack.Screen
                options={{
                    title: isNew
                        ? t('contacts.newTitle')
                        : t('contacts.editTitle'),
                    headerLeft: () => (
                        <HeaderTextButton
                            testID="contact-cancel"
                            label={t('common.cancel')}
                            onPress={done}
                        />
                    ),
                    headerRight: () => (
                        <HeaderTextButton
                            testID="contact-save"
                            label={t('common.save')}
                            prominent
                            loading={busy}
                            onPress={submit}
                        />
                    ),
                }}
            />
            <Form testID="contact-form">
                {failure ? (
                    <FormSection>
                        <FormItem
                            testID={limit ? 'contact-limit' : 'contact-error'}
                            title={
                                limit
                                    ? t('contacts.limitTitle')
                                    : errorMessage(t, failure)
                            }
                            subtitle={
                                limit ? errorMessage(t, failure) : undefined
                            }
                            tone={limit ? 'default' : 'destructive'}
                            leading={
                                limit ? (
                                    <Users color={colors.warning} size={20} />
                                ) : undefined
                            }
                        />
                    </FormSection>
                ) : null}
                <FormSection
                    footer={
                        hasErrors(errors)
                            ? t('errors.VALIDATION_FAILED')
                            : undefined
                    }
                >
                    {isNew ? (
                        <FormTextField
                            testID="contact-phone"
                            label={t('contacts.phone')}
                            hint={t('contacts.phoneHint')}
                            error={
                                errors.phone ? t('contacts.phoneInvalid') : null
                            }
                            value={form.phone}
                            onChangeText={(v) => set('phone', v)}
                            placeholder="+90 532 123 45 67"
                            keyboardType="phone-pad"
                            autoComplete="tel"
                            autoFocus
                        />
                    ) : null}
                    <FormTextField
                        testID="contact-name"
                        label={t('contacts.name')}
                        value={form.name}
                        onChangeText={(v) => set('name', v)}
                        placeholder={t('contacts.namePlaceholder')}
                        autoCapitalize="words"
                        autoComplete="name"
                    />
                    <FormTextField
                        testID="contact-email"
                        label={`${t('contacts.email')} (${t('common.optional')})`}
                        error={errors.email ? t('contacts.emailInvalid') : null}
                        value={form.email}
                        onChangeText={(v) => set('email', v)}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                    />
                </FormSection>

                <FormSection title={t('contacts.tags')}>
                    <FormItem
                        testID="contact-form-tags"
                        title={
                            tagNames.length
                                ? tagNames.join(', ')
                                : t('contacts.noTags')
                        }
                        leading={<TagIcon color={colors.primary} size={20} />}
                        chevron
                        onPress={() => {
                            setTagDraft(form.tags);
                            setTagSheet(true);
                        }}
                    />
                </FormSection>

                <FormSection title={t('contacts.customFields')}>
                    {form.attributes.map((a, i) => (
                        <Fragment key={rowKeys[i] ?? i}>
                            <FormTextField
                                testID={`contact-field-key-${i}`}
                                label={t('contacts.fieldKey')}
                                value={a.key}
                                onChangeText={(v) => setAttr(i, { key: v })}
                                autoCapitalize="none"
                                autoCorrect={false}
                                error={
                                    errors.attributes?.includes(i)
                                        ? t('contacts.fieldKeyInvalid')
                                        : null
                                }
                            />
                            <FormTextField
                                testID={`contact-field-value-${i}`}
                                label={t('contacts.fieldValue')}
                                value={a.value}
                                onChangeText={(v) => setAttr(i, { value: v })}
                            />
                            <FormItem
                                title={t('contacts.removeField', {
                                    name: a.key || String(i + 1),
                                })}
                                tone="destructive"
                                leading={
                                    <Trash2 color={colors.danger} size={18} />
                                }
                                onPress={() => removeAttr(i)}
                            />
                        </Fragment>
                    ))}
                    {unusedKeys.slice(0, 12).map((k) => (
                        <FormItem
                            key={k}
                            title={k}
                            tone="accent"
                            leading={<Plus color={colors.primary} size={18} />}
                            onPress={() => addAttr(k)}
                        />
                    ))}
                    <FormItem
                        testID="contact-add-field"
                        title={t('contacts.addField')}
                        tone="accent"
                        leading={<Plus color={colors.primary} size={18} />}
                        onPress={() => addAttr('')}
                    />
                </FormSection>

                <FormSection>
                    {VAR_KEYS.map((k) => (
                        <FormTextField
                            key={k}
                            testID={`contact-${k}`}
                            label={t('contacts.variable', { n: k.slice(3) })}
                            value={form.vars[k]}
                            onChangeText={(v) =>
                                setForm((f) => ({
                                    ...f,
                                    vars: { ...f.vars, [k]: v },
                                }))
                            }
                        />
                    ))}
                </FormSection>
            </Form>
            <TagSheet
                visible={tagSheet}
                onClose={() => setTagSheet(false)}
                tags={tags.data ?? []}
                value={tagDraft}
                onChange={setTagDraft}
                saveLabel={t('common.done')}
                onSave={() => {
                    set('tags', tagDraft);
                    setTagSheet(false);
                }}
            />
        </>
    );
}
