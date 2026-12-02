import { RNHostView } from '@expo/ui';
import { Stack } from 'expo-router';
import { ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { LibraryPicker } from '@/features/library/picker';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormItem,
    FormPicker,
    FormSection,
    FormSwitch,
    FormTextField,
    HeaderTextButton,
    StateView,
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
import { DateStepper, OfferImage } from './parts';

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
    const [tried, setTried] = useState(false);
    const [picker, setPicker] = useState(false);
    const templates = useOfferTemplates();
    const save = useSaveOffer(id);
    const set = <K extends keyof OfferForm>(k: K, v: OfferForm[K]) =>
        setF((p) => ({ ...p, [k]: v }));
    const problems = formProblems(f);
    const fieldError = (field: string) => {
        const e = save.error;
        if (e instanceof ApiError)
            return e.details.find((d) => d.field === field)?.message;
        return undefined;
    };
    const known = (templates.data ?? []).some((x) => x.id === f.template_id);

    const submit = () => {
        setTried(true);
        if (problems.length) return;
        save.mutate(f, {
            onSuccess: (o) => {
                toast.show(
                    t(id ? 'offers.saved' : 'offers.created'),
                    'success',
                );
                onDone(o);
            },
            onError: (err) => toast.show(errorMessage(t, err), 'error'),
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
                                  onPress={onCancel}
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
                <FormSection footer={t('offers.dialogHint')}>
                    <FormTextField
                        testID="offer-title"
                        label={t('offers.fields.title')}
                        value={f.title}
                        onChangeText={(v) => set('title', v)}
                        maxLength={120}
                        error={
                            (tried && problems.includes('title')
                                ? t('offers.problems.title')
                                : undefined) ?? fieldError('title')
                        }
                    />
                    <FormTextField
                        testID="offer-discount"
                        label={t('offers.fields.discount')}
                        placeholder={t('offers.fields.discountPlaceholder')}
                        value={f.discount_text}
                        onChangeText={(v) => set('discount_text', v)}
                        maxLength={60}
                        error={fieldError('discount_text')}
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
                        error={fieldError('coupon_code')}
                    />
                </FormSection>
                <FormSection>
                    <RNHostView matchContents={{ vertical: true }}>
                        <View style={{ gap: 8 }}>
                            <DateStepper
                                testID="offer-starts"
                                label={t('offers.fields.starts')}
                                value={f.starts_at}
                                onChange={(v) => set('starts_at', v)}
                            />
                            <DateStepper
                                testID="offer-ends"
                                label={t('offers.fields.ends')}
                                value={f.ends_at}
                                onChange={(v) => set('ends_at', v)}
                                error={
                                    tried && problems.includes('ends')
                                        ? t('offers.problems.ends')
                                        : fieldError('ends_at')
                                }
                            />
                        </View>
                    </RNHostView>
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
                            error={fieldError('image_url')}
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
                        error={fieldError('cta_url')}
                    />
                </FormSection>
                <FormSection
                    title={t('offers.fields.template')}
                    footer={t('offers.fallbackNote')}
                >
                    <FormPicker
                        testID="offer-template"
                        label={t('offers.chooseTemplate')}
                        value={f.template_id}
                        options={[
                            { value: '', label: t('offers.noTemplate') },
                            ...(f.template_id && !known
                                ? [{ value: f.template_id, label: '…' }]
                                : []),
                            ...(templates.data ?? []).map((x) => ({
                                value: x.id,
                                label: `${x.name} (${x.language})`,
                            })),
                        ]}
                        onChange={(v) => set('template_id', v)}
                    />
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
