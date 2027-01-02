import { RNHostView } from '@expo/ui';
import { Stack } from 'expo-router';
import { Copy, ImagePlus, Send, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import { useTheme } from '@/design/theme';
import { libraryAssetUrl, useAuthHeaders } from '@/features/inbox/media';
import { variablesOf } from '@/features/inbox/templates';
import { definitionView } from '@/features/inbox/template-view';
import { LibraryPicker } from '@/features/library/picker';
import {
    useTemplateDefaults,
    useWhatsAppAccounts,
} from '@/features/templates/api';
import { languageName } from '@/features/templates/languages';
import { TemplatePreviewBubble } from '@/features/templates/preview';
import { useT } from '@/i18n/i18n';
import { FormDateTimeField } from '@/ui/date';
import {
    Form,
    FormChoice,
    FormItem,
    FormNotice,
    FormSection,
    FormSwitch,
    FormTextField,
    HeaderTextButton,
    useConfirm,
    useFormErrors,
    useLeaveForm,
    useToast,
} from '@/ui/kit';

import { useCreateGuidedOffer, useOfferList, useOfferTemplates } from './api';
import type { Offer } from './form';
import {
    GUIDE_LIMITS,
    defaultAccount,
    emptyGuide,
    guideBody,
    guideProblems,
    previewTemplate,
    recentCoupons,
    reusableTemplates,
    type GuideForm,
} from './guide';
import { OfferImage } from './parts';

const FIELDS = [
    'title',
    'ends_at',
    'coupon_code',
    'cta_url',
    'button_text',
    'body',
    'body_examples',
    'template_id',
    'account_id',
    'name',
    'language',
    'image',
] as const;
type Field = (typeof FIELDS)[number];

/** The API's field names on this form. */
const SERVER_FIELDS: Record<string, Field> = {
    title: 'title',
    ends_at: 'ends_at',
    coupon_code: 'coupon_code',
    cta_url: 'cta_url',
    template_id: 'template_id',
    image_asset_id: 'image',
    'template.body': 'body',
    'template.body_examples': 'body_examples',
    'template.button_text': 'button_text',
    'template.name': 'name',
    'template.language': 'language',
    'template.account_id': 'account_id',
};

/**
 * "New offer" as one guided native form, like the panel's offer screen:
 * the offer's title and end, coupon and link, the message with a live
 * WhatsApp preview, then submit. Messora creates the limited-time offer
 * template from the same fields (or reuses an approved one).
 */
export function OfferGuideScreen({
    onDone,
    onCancel,
}: {
    onDone: (o: Offer) => void;
    onCancel?: () => void;
}) {
    const t = useT();
    const toast = useToast();
    const confirm = useConfirm();
    const { colors } = useTheme();
    const { ws } = useApi();
    const headers = useAuthHeaders(ws);
    const accounts = useWhatsAppAccounts();
    const defaults = useTemplateDefaults();
    const templates = useOfferTemplates();
    const offers = useOfferList();
    const create = useCreateGuidedOffer();
    const leave = useLeaveForm();
    const errors = useFormErrors<Field>();
    const [picker, setPicker] = useState(false);
    const [advanced, setAdvanced] = useState(false);
    const [f, setF] = useState<GuideForm>(() =>
        emptyGuide(new Date(), {
            // '' until chosen: the workspace's default language.
            language: '',
            account_id: '',
            body: t('offers.guide.defaultBody'),
            button_text: t('offers.guide.defaultButton'),
        }),
    );
    const set = <K extends keyof GuideForm>(k: K, v: GuideForm[K]) =>
        setF((p) => ({ ...p, [k]: v }));
    // Defaults arrive after the first render: the workspace's language and
    // the newest template's account, unless already chosen.
    const accountList = accounts.data ?? [];
    const account =
        f.account_id || defaultAccount(accountList, templates.data ?? []);
    const language = f.language || defaults.data?.language || 'tr';
    const form: GuideForm = { ...f, account_id: account, language };
    const reusable = useMemo(
        () => reusableTemplates(templates.data ?? []),
        [templates.data],
    );
    const coupons = useMemo(
        () => recentCoupons(offers.data ?? []),
        [offers.data],
    );
    const reused = reusable.find((x) => x.id === f.template_id);
    const vars = variablesOf(f.body);

    const view = useMemo(() => {
        const tpl =
            f.mode === 'reuse' && reused ? reused : previewTemplate(form);
        return {
            ...definitionView(tpl, {
                body: Object.fromEntries(
                    vars.map((v, i) => [v, f.body_examples[i] ?? '']),
                ),
            }),
            coupon: f.coupon_code || undefined,
            expiresAt: Date.parse(f.ends_at) || undefined,
            ...(f.image_asset_id
                ? { mediaSrc: libraryAssetUrl(ws, f.image_asset_id) }
                : {}),
        };
        // form is derived from f, language and account.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [f, reused, ws, language, account]);

    const send = () =>
        create.mutate(guideBody(form), {
            onSuccess: (o) => {
                toast.show(t('offers.created'), 'success');
                void leave(() => onDone(o));
            },
            onError: (err) => errors.fromApi(err, SERVER_FIELDS),
        });

    const submit = async () => {
        const p = guideProblems(form, new Date(), accountList.length);
        const msg = (k: string) =>
            p[k] ? t(`offers.guide.problems.${p[k]}`) : undefined;
        const ok = errors.check(
            Object.fromEntries(FIELDS.map((k) => [k, msg(k)])) as Partial<
                Record<Field, string>
            >,
        );
        if (!ok) {
            if (p.account_id) setAdvanced(true);
            return;
        }
        if (f.mode === 'reuse') return send();
        const sure = await confirm({
            title: t('offers.guide.confirmTitle'),
            name: f.title,
            body: t('offers.guide.confirmBody'),
            confirmLabel: t('offers.guide.confirm'),
            icon: Send,
        });
        if (sure) send();
    };

    return (
        <>
            <Stack.Screen
                options={{
                    title: t('offers.guide.title'),
                    headerLeft: onCancel
                        ? () => (
                              <HeaderTextButton
                                  testID="offer-guide-cancel"
                                  label={t('common.cancel')}
                                  onPress={() => void leave(onCancel)}
                              />
                          )
                        : undefined,
                    headerRight: () => (
                        <HeaderTextButton
                            testID="offer-guide-submit"
                            label={
                                f.mode === 'new'
                                    ? t('offers.guide.submit')
                                    : t('offers.guide.create')
                            }
                            prominent
                            loading={create.isPending}
                            onPress={() => void submit()}
                        />
                    ),
                }}
            />
            <Form testID="offer-guide">
                {create.isError ? (
                    <FormNotice
                        testID="offer-guide-error"
                        tone="danger"
                        title={errorMessage(t, create.error)}
                    />
                ) : null}
                <FormSection
                    title={t('offers.guide.offer')}
                    footer={t('offers.guide.endsHint')}
                >
                    <FormTextField
                        testID="offer-guide-title"
                        label={t('offers.guide.headline')}
                        hint={t('offers.guide.headlineHint')}
                        value={f.title}
                        onChangeText={(v) => set('title', v)}
                        maxLength={f.mode === 'new' ? GUIDE_LIMITS.title : 120}
                        {...errors.field('title')}
                    />
                    <FormDateTimeField
                        testID="offer-guide-ends"
                        label={t('offers.guide.ends')}
                        value={f.ends_at}
                        onChange={(v) => v && set('ends_at', v)}
                        min={new Date()}
                        {...errors.field('ends_at')}
                    />
                </FormSection>
                <FormSection
                    title={t('offers.guide.buttons')}
                    footer={t('offers.guide.buttonsHint')}
                >
                    <FormTextField
                        testID="offer-guide-coupon"
                        label={t('offers.guide.coupon')}
                        hint={t('offers.guide.couponHint')}
                        value={f.coupon_code}
                        onChangeText={(v) =>
                            set('coupon_code', v.toUpperCase())
                        }
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={GUIDE_LIMITS.coupon}
                        {...errors.field('coupon_code')}
                    />
                    {coupons
                        .filter((c) => c !== f.coupon_code)
                        .map((c) => (
                            <FormItem
                                key={c}
                                testID={`offer-guide-recent-${c}`}
                                title={c}
                                subtitle={t('offers.guide.recent')}
                                leading={
                                    <Copy color={colors.primary} size={18} />
                                }
                                tone="accent"
                                onPress={() => set('coupon_code', c)}
                            />
                        ))}
                    <FormTextField
                        testID="offer-guide-url"
                        label={t('offers.guide.url')}
                        value={f.cta_url}
                        onChangeText={(v) => set('cta_url', v)}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        placeholder="https://"
                        {...errors.field('cta_url')}
                    />
                    {f.mode === 'new' ? (
                        <FormTextField
                            testID="offer-guide-button"
                            label={t('offers.guide.buttonText')}
                            value={f.button_text}
                            onChangeText={(v) => set('button_text', v)}
                            maxLength={GUIDE_LIMITS.button}
                            {...errors.field('button_text')}
                        />
                    ) : null}
                </FormSection>
                <FormSection
                    title={t('offers.guide.message')}
                    footer={
                        f.mode === 'new'
                            ? t('offers.guide.bodyHint')
                            : t('offers.guide.modes.reuseHint')
                    }
                >
                    {reusable.length > 0 ? (
                        <>
                            <FormChoice
                                testID="offer-guide-mode-new"
                                title={t('offers.guide.modes.new')}
                                subtitle={t('offers.guide.modes.newHint')}
                                selected={f.mode === 'new'}
                                onPress={() =>
                                    setF((p) => ({
                                        ...p,
                                        mode: 'new',
                                        template_id: '',
                                    }))
                                }
                            />
                            <FormChoice
                                testID="offer-guide-mode-reuse"
                                title={t('offers.guide.modes.reuse')}
                                subtitle={t('offers.guide.modes.reuseHint')}
                                selected={f.mode === 'reuse'}
                                onPress={() =>
                                    setF((p) => ({
                                        ...p,
                                        mode: 'reuse',
                                        // The newest approved one, for you.
                                        template_id:
                                            p.template_id || reusable[0]!.id,
                                    }))
                                }
                            />
                        </>
                    ) : null}
                    {f.mode === 'reuse'
                        ? reusable.map((x) => (
                              <FormChoice
                                  key={x.id}
                                  testID={`offer-guide-template-${x.name}`}
                                  title={x.name}
                                  subtitle={languageName(x.language)}
                                  selected={f.template_id === x.id}
                                  onPress={() => set('template_id', x.id)}
                              />
                          ))
                        : null}
                    {f.mode === 'new' ? (
                        <>
                            <FormTextField
                                testID="offer-guide-body"
                                label={t('offers.guide.body')}
                                value={f.body}
                                onChangeText={(v) => set('body', v)}
                                multiline
                                lines={4}
                                maxLength={GUIDE_LIMITS.body}
                                {...errors.field('body')}
                            />
                            {vars.map((v, i) => (
                                <FormTextField
                                    key={v}
                                    testID={`offer-guide-example-${i}`}
                                    label={t('offers.guide.example', { n: v })}
                                    value={f.body_examples[i] ?? ''}
                                    onChangeText={(x) => {
                                        const ex = [...f.body_examples];
                                        ex[i] = x;
                                        set('body_examples', ex);
                                    }}
                                    {...(i === 0
                                        ? errors.field('body_examples')
                                        : {})}
                                />
                            ))}
                        </>
                    ) : null}
                </FormSection>
                <FormSection title={t('offers.guide.image')}>
                    {f.image_asset_id ? (
                        <FormItem
                            testID="offer-guide-image-remove"
                            title={t('offers.guide.removeImage')}
                            leading={
                                <OfferImage
                                    assetId={f.image_asset_id}
                                    size={44}
                                />
                            }
                            trailing={<X color={colors.danger} size={18} />}
                            tone="destructive"
                            onPress={() => set('image_asset_id', '')}
                        />
                    ) : (
                        <FormItem
                            testID="offer-guide-image"
                            title={t('offers.chooseImage')}
                            leading={
                                <ImagePlus color={colors.primary} size={20} />
                            }
                            tone="accent"
                            onPress={() => setPicker(true)}
                        />
                    )}
                </FormSection>
                <FormSection
                    title={t('offers.guide.preview')}
                    footer={t('offers.guide.previewHint')}
                >
                    <RNHostView matchContents={{ vertical: true }}>
                        <View style={{ paddingVertical: 6 }}>
                            <TemplatePreviewBubble
                                testID="offer-guide-preview"
                                label={t('offers.guide.preview')}
                                ws={ws}
                                headers={headers}
                                view={view}
                            />
                        </View>
                    </RNHostView>
                </FormSection>
                <FormSection footer={t('offers.guide.advancedHint')}>
                    <FormSwitch
                        testID="offer-guide-advanced"
                        label={t('offers.guide.advanced')}
                        value={advanced}
                        onValueChange={setAdvanced}
                    />
                </FormSection>
                {advanced ? (
                    <FormSection testID="offer-guide-advanced-options">
                        {f.mode === 'new' && accountList.length > 1
                            ? accountList.map((a) => (
                                  <FormChoice
                                      key={a.id}
                                      testID={`offer-guide-account-${a.id}`}
                                      title={a.name}
                                      subtitle={t('offers.guide.account')}
                                      selected={account === a.id}
                                      onPress={() => set('account_id', a.id)}
                                  />
                              ))
                            : null}
                        {f.mode === 'new' ? (
                            <FormTextField
                                testID="offer-guide-name"
                                label={t('offers.guide.name')}
                                placeholder={t('offers.guide.namePlaceholder')}
                                value={f.name}
                                onChangeText={(v) =>
                                    set(
                                        'name',
                                        v
                                            .toLowerCase()
                                            .replace(/[^a-z0-9_]/g, '_'),
                                    )
                                }
                                autoCapitalize="none"
                                autoCorrect={false}
                                {...errors.field('name')}
                            />
                        ) : null}
                        {f.mode === 'new' ? (
                            <FormTextField
                                testID="offer-guide-language"
                                label={t('offers.guide.language')}
                                value={language}
                                onChangeText={(v) =>
                                    set('language', v.trim() || language)
                                }
                                autoCapitalize="none"
                                autoCorrect={false}
                                {...errors.field('language')}
                            />
                        ) : null}
                        <FormDateTimeField
                            testID="offer-guide-starts"
                            label={t('offers.guide.starts')}
                            value={f.starts_at}
                            onChange={(v) => v && set('starts_at', v)}
                        />
                        <FormTextField
                            testID="offer-guide-discount"
                            label={t('offers.fields.discount')}
                            placeholder={t('offers.fields.discountPlaceholder')}
                            value={f.discount_text}
                            onChangeText={(v) => set('discount_text', v)}
                            maxLength={60}
                        />
                        <FormSwitch
                            testID="offer-guide-draft"
                            label={t('offers.guide.draft')}
                            value={!f.publish}
                            onValueChange={(v) => set('publish', !v)}
                        />
                    </FormSection>
                ) : null}
            </Form>
            <LibraryPicker
                visible={picker}
                onClose={() => setPicker(false)}
                kinds={['image']}
                onPick={(a) => set('image_asset_id', a.id)}
            />
        </>
    );
}
