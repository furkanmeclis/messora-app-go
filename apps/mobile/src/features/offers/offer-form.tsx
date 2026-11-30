import { FileText, ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { useTheme } from '@/design/theme';
import { LibraryPicker } from '@/features/library/picker';
import { useT } from '@/i18n/i18n';
import {
    Button,
    ErrorState,
    IconButton,
    ListRow,
    LoadingState,
    Sheet,
    SwitchRow,
    Text,
    TextField,
    useToast,
} from '@/ui';

import { useOffer, useOfferTemplates, useSaveOffer } from './api';
import {
    emptyForm,
    formOf,
    formProblems,
    type Offer,
    type OfferForm,
} from './form';
import { DateStepper, OfferImage } from './parts';

/** Create (no id) or edit an offer; loads the offer first when editing. */
export function OfferFormScreen({
    id,
    onDone,
}: {
    id?: string;
    onDone: (o: Offer) => void;
}) {
    const t = useT();
    const q = useOffer(id);
    if (id && q.isPending) return <LoadingState />;
    if (id && !q.data)
        return (
            <ErrorState
                body={errorMessage(t, q.error)}
                onRetry={() => void q.refetch()}
            />
        );
    return (
        <OfferFormBody
            key={q.data?.id ?? 'new'}
            id={id}
            initial={q.data ? formOf(q.data) : emptyForm()}
            onDone={onDone}
        />
    );
}

function OfferFormBody({
    id,
    initial,
    onDone,
}: {
    id?: string;
    initial: OfferForm;
    onDone: (o: Offer) => void;
}) {
    const t = useT();
    const toast = useToast();
    const { spacing } = useTheme();
    const [f, setF] = useState<OfferForm>(initial);
    const [tried, setTried] = useState(false);
    const [picker, setPicker] = useState(false);
    const [templatePicker, setTemplatePicker] = useState(false);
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
    const tpl = templates.data?.find((x) => x.id === f.template_id);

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
        <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                testID="offer-form"
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                    padding: spacing.lg,
                    gap: spacing.md,
                    paddingBottom: spacing.xxl,
                    maxWidth: 720,
                    width: '100%',
                    alignSelf: 'center',
                }}
            >
                <Text variant="caption" color="textMuted">
                    {t('offers.dialogHint')}
                </Text>
                <TextField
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
                <TextField
                    testID="offer-discount"
                    label={t('offers.fields.discount')}
                    placeholder={t('offers.fields.discountPlaceholder')}
                    value={f.discount_text}
                    onChangeText={(v) => set('discount_text', v)}
                    maxLength={60}
                    error={fieldError('discount_text')}
                />
                <TextField
                    label={t('offers.fields.coupon')}
                    hint={t('offers.fields.couponHint')}
                    value={f.coupon_code}
                    onChangeText={(v) => set('coupon_code', v)}
                    autoCapitalize="characters"
                    maxLength={20}
                    error={fieldError('coupon_code')}
                />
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
                <TextField
                    label={t('offers.fields.product')}
                    value={f.product}
                    onChangeText={(v) => set('product', v)}
                    maxLength={200}
                />
                <TextField
                    label={t('offers.fields.description')}
                    value={f.description}
                    onChangeText={(v) => set('description', v)}
                    multiline
                    maxLength={2000}
                    style={{ minHeight: 88, textAlignVertical: 'top' }}
                />
                <View style={{ gap: spacing.xs }}>
                    <Text variant="label">{t('offers.fields.image')}</Text>
                    {f.image_asset_id ? (
                        <View
                            style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: spacing.md,
                            }}
                        >
                            <OfferImage assetId={f.image_asset_id} size={72} />
                            <Text style={{ flex: 1 }} color="textMuted">
                                {t('offers.libraryImage')}
                            </Text>
                            <IconButton
                                icon={X}
                                label={t('offers.removeImage')}
                                onPress={() => set('image_asset_id', '')}
                            />
                        </View>
                    ) : null}
                    <Button
                        testID="offer-image"
                        variant="secondary"
                        icon={ImagePlus}
                        label={t('offers.chooseImage')}
                        onPress={() => setPicker(true)}
                    />
                </View>
                {!f.image_asset_id ? (
                    <TextField
                        label={t('offers.fields.imageUrl')}
                        value={f.image_url}
                        onChangeText={(v) => set('image_url', v)}
                        autoCapitalize="none"
                        keyboardType="url"
                        error={fieldError('image_url')}
                    />
                ) : null}
                <TextField
                    label={t('offers.fields.cta')}
                    value={f.cta_url}
                    onChangeText={(v) => set('cta_url', v)}
                    autoCapitalize="none"
                    keyboardType="url"
                    placeholder="https://"
                    error={fieldError('cta_url')}
                />
                <View style={{ gap: spacing.xs }}>
                    <Text variant="label">{t('offers.fields.template')}</Text>
                    <ListRow
                        testID="offer-template"
                        title={
                            tpl
                                ? `${tpl.name} (${tpl.language})`
                                : f.template_id
                                  ? '…'
                                  : t('offers.noTemplate')
                        }
                        leading={<FileText size={20} />}
                        chevron
                        onPress={() => setTemplatePicker(true)}
                    />
                    <Text variant="caption" color="textMuted">
                        {t('offers.fallbackNote')}
                    </Text>
                </View>
                <SwitchRow
                    testID="offer-publish"
                    title={t('offers.publish')}
                    value={f.publish}
                    onValueChange={(v) => set('publish', v)}
                />
                <Button
                    testID="offer-save"
                    label={id ? t('offers.save') : t('offers.create')}
                    loading={save.isPending}
                    onPress={submit}
                    block
                />
            </ScrollView>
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
            <Sheet
                visible={templatePicker}
                onClose={() => setTemplatePicker(false)}
                title={t('offers.chooseTemplate')}
            >
                <ListRow
                    title={t('offers.noTemplate')}
                    selected={!f.template_id}
                    onPress={() => {
                        set('template_id', '');
                        setTemplatePicker(false);
                    }}
                />
                {templates.isPending ? <LoadingState /> : null}
                {(templates.data ?? []).map((x) => (
                    <ListRow
                        key={x.id}
                        testID={`offer-template-${x.id}`}
                        title={`${x.name} (${x.language})`}
                        subtitle={[x.account_name, x.status]
                            .filter(Boolean)
                            .join(' · ')}
                        selected={x.id === f.template_id}
                        onPress={() => {
                            set('template_id', x.id);
                            setTemplatePicker(false);
                        }}
                    />
                ))}
            </Sheet>
        </KeyboardAvoidingView>
    );
}
