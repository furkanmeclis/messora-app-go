import { Stack } from 'expo-router';
import { ImagePlus, LayoutTemplate, X } from 'lucide-react-native';
import { useState } from 'react';

import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { templateKey } from '@/features/inbox/templates';
import { LibraryPicker } from '@/features/library/picker';
import { languageName } from '@/features/templates/languages';
import { TemplatePicker } from '@/features/templates/template-picker';
import { useT } from '@/i18n/i18n';
import { FormDateTimeField } from '@/ui/date';
import {
    Form,
    FormItem,
    FormNotice,
    FormSection,
    FormSwitch,
    FormTextField,
    HeaderTextButton,
    StateView,
    useFormErrors,
    useLeaveForm,
    useToast,
} from '@/ui/kit';

import { useOffer, useOfferTemplates, useSaveOffer } from './api';
import {
    emptyForm,
    formOf,
    formProblems,
    type Offer,
    type OfferForm,
} from './form';
import { OfferImage } from './parts';

const OFFER_FIELDS = [
    'title',
    'discount_text',
    'coupon_code',
    'starts_at',
    'ends_at',
    'image_url',
    'cta_url',
] as const;
type OfferField = (typeof OFFER_FIELDS)[number];

/**
 * Create (no id) or edit an offer as a native form; loads the offer first
 * when editing. Save and Cancel sit in the native header.
 */
export function OfferFormScreen({
    id,
    onDone,
    onCancel,
}: {
    id?: string;
    onDone: (o: Offer) => void;
    /** Shows a Cancel button in the header. */
    onCancel?: () => void;
}) {
    const t = useT();
    const q = useOffer(id);
    const title = id ? t('offers.edit') : t('offers.new');
    if (id && (q.isPending || !q.data))
        return (
            <>
                <Stack.Screen options={{ title }} />
                {q.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView
                        kind="error"
                        body={errorMessage(t, q.error)}
                        onRetry={() => void q.refetch()}
                    />
                )}
            </>
        );
    return (
        <OfferFormBody
            key={q.data?.id ?? 'new'}
            id={id}
            title={title}
            initial={q.data ? formOf(q.data) : emptyForm()}
            onDone={onDone}
            onCancel={onCancel}
        />
    );
}

function OfferFormBody({
    id,
    title,
    initial,
    onDone,
    onCancel,
}: {
    id?: string;
    title: string;
    initial: OfferForm;
    onDone: (o: Offer) => void;
    onCancel?: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const { colors } = useTheme();
    const [f, setF] = useState<OfferForm>(initial);
    const [picker, setPicker] = useState(false);
    const [choosing, setChoosing] = useState(false);
    const templates = useOfferTemplates();
    const save = useSaveOffer(id);
    const leave = useLeaveForm();
    const set = <K extends keyof OfferForm>(k: K, v: OfferForm[K]) =>
        setF((p) => ({ ...p, [k]: v }));
    const errors = useFormErrors<OfferField>();
    const chosen = (templates.data ?? []).find((x) => x.id === f.template_id);

    const submit = () => {
        const problems = formProblems(f);
        const ok = errors.check({
            title: problems.includes('title') && t('offers.problems.title'),
            ends_at: problems.includes('ends') && t('offers.problems.ends'),
        });
        if (!ok) return;
        save.mutate(f, {
            onSuccess: (o) => {
                toast.show(
                    t(id ? 'offers.saved' : 'offers.created'),
                    'success',
                );
                void leave(() => onDone(o));
            },
            onError: (err) => errors.fromApi(err, OFFER_FIELDS),
        });
    };

    return (
        <>
            <Stack.Screen
                options={{
                    title,
                    headerLeft: onCancel
                        ? () => (
                              <HeaderTextButton
                                  testID="offer-cancel"
                                  label={t('common.cancel')}
                                  onPress={() => void leave(onCancel)}
                              />
                          )
                        : undefined,
                    headerRight: () => (
                        <HeaderTextButton
                            testID="offer-save"
                            label={id ? t('common.save') : t('offers.create')}
                            prominent
                            loading={save.isPending}
                            onPress={submit}
                        />
                    ),
                }}
            />
            <Form testID="offer-form">
                {save.isError ? (
                    <FormNotice
                        testID="offer-error"
                        tone="danger"
                        title={errorMessage(t, save.error)}
                    />
                ) : null}
                <FormSection footer={t('offers.dialogHint')}>
                    <FormTextField
                        testID="offer-title"
                        label={t('offers.fields.title')}
                        value={f.title}
                        onChangeText={(v) => set('title', v)}
                        maxLength={120}
                        {...errors.field('title')}
                    />
                    <FormTextField
                        testID="offer-discount"
                        label={t('offers.fields.discount')}
                        placeholder={t('offers.fields.discountPlaceholder')}
                        value={f.discount_text}
                        onChangeText={(v) => set('discount_text', v)}
                        maxLength={60}
                        {...errors.field('discount_text')}
                    />
                    <FormTextField
                        testID="offer-coupon"
                        label={t('offers.fields.coupon')}
                        hint={t('offers.fields.couponHint')}
                        value={f.coupon_code}
                        onChangeText={(v) => set('coupon_code', v)}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={20}
                        {...errors.field('coupon_code')}
                    />
                </FormSection>
                <FormSection>
                    <FormDateTimeField
                        testID="offer-starts"
                        label={t('offers.fields.starts')}
                        value={f.starts_at}
                        onChange={(v) => v && set('starts_at', v)}
                        {...errors.field('starts_at')}
                    />
                    <FormDateTimeField
                        testID="offer-ends"
                        label={t('offers.fields.ends')}
                        value={f.ends_at}
                        onChange={(v) => v && set('ends_at', v)}
                        min={new Date(f.starts_at)}
                        {...errors.field('ends_at')}
                    />
                </FormSection>
                <FormSection>
                    <FormTextField
                        label={t('offers.fields.product')}
                        value={f.product}
                        onChangeText={(v) => set('product', v)}
                        maxLength={200}
                    />
                    <FormTextField
                        label={t('offers.fields.description')}
                        value={f.description}
                        onChangeText={(v) => set('description', v)}
                        multiline
                        lines={4}
                        maxLength={2000}
                    />
                </FormSection>
                <FormSection title={t('offers.fields.image')}>
                    {f.image_asset_id ? (
                        <FormItem
                            title={t('offers.libraryImage')}
                            leading={
                                <OfferImage
                                    assetId={f.image_asset_id}
                                    size={44}
                                />
                            }
                        />
                    ) : null}
                    <FormItem
                        testID="offer-image"
                        title={t('offers.chooseImage')}
                        leading={<ImagePlus color={colors.primary} size={20} />}
                        tone="accent"
                        onPress={() => setPicker(true)}
                    />
                    {f.image_asset_id ? (
                        <FormItem
                            testID="offer-image-remove"
                            title={t('offers.removeImage')}
                            leading={<X color={colors.danger} size={20} />}
                            tone="destructive"
                            onPress={() => set('image_asset_id', '')}
                        />
                    ) : (
                        <FormTextField
                            label={t('offers.fields.imageUrl')}
                            value={f.image_url}
                            onChangeText={(v) => set('image_url', v)}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="url"
                            {...errors.field('image_url')}
                        />
                    )}
                </FormSection>
                <FormSection>
                    <FormTextField
                        label={t('offers.fields.cta')}
                        value={f.cta_url}
                        onChangeText={(v) => set('cta_url', v)}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        placeholder="https://"
                        {...errors.field('cta_url')}
                    />
                </FormSection>
                <FormSection
                    title={t('offers.fields.template')}
                    footer={t('offers.fallbackNote')}
                >
                    <FormItem
                        testID="offer-template"
                        title={
                            chosen
                                ? chosen.name
                                : f.template_id
                                  ? '…'
                                  : t('offers.chooseTemplate')
                        }
                        subtitle={
                            chosen
                                ? `${languageName(chosen.language)} · ${t('offers.changeTemplate')}`
                                : undefined
                        }
                        tone={f.template_id ? 'default' : 'accent'}
                        leading={
                            <LayoutTemplate color={colors.primary} size={20} />
                        }
                        onPress={() => setChoosing(true)}
                    />
                    {f.template_id ? (
                        <FormItem
                            testID="offer-template-none"
                            title={t('offers.removeTemplate')}
                            leading={<X color={colors.danger} size={20} />}
                            tone="destructive"
                            onPress={() => set('template_id', '')}
                        />
                    ) : null}
                </FormSection>
                <FormSection>
                    <FormSwitch
                        testID="offer-publish"
                        label={t('offers.publish')}
                        value={f.publish}
                        onValueChange={(v) => set('publish', v)}
                    />
                </FormSection>
            </Form>
            <TemplatePicker
                visible={choosing}
                onClose={() => setChoosing(false)}
                category="MARKETING"
                selected={chosen ? templateKey(chosen) : undefined}
                onPick={(x) => set('template_id', x.id)}
            />
            <LibraryPicker
                visible={picker}
                onClose={() => setPicker(false)}
                kinds={['image']}
                onPick={(a) => {
                    setF((p) => ({
                        ...p,
                        image_asset_id: a.id,
                        image_url: '',
                    }));
                }}
            />
        </>
    );
}
