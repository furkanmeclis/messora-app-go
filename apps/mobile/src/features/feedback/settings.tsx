import { useState } from 'react';
import { Alert } from 'react-native';

import { errorMessage } from '@/api/error-message';
import { SettingsPage } from '@/features/settings/common';
import { useT } from '@/i18n/i18n';
import {
    Form,
    FormChoice,
    FormItem,
    FormSection,
    NativeSheet,
    useToast,
} from '@/ui/kit';

import {
    useFeedbackPermissions,
    useFeedbackState,
    useSetFrequency,
    useWithdraw,
} from './api';
import { openFeedbackForms } from './engine';
import { Why } from './frequency';
import { FREQUENCIES, moduleName } from './logic';

/** Settings → Feedback: how often to be asked, and what may be published. */
export function FeedbackSettings() {
    const t = useT();
    const toast = useToast();
    const state = useFeedbackState().data;
    const permissions = useFeedbackPermissions().data ?? [];
    const set = useSetFrequency();
    const withdraw = useWithdraw();
    const [why, setWhy] = useState(false);
    const failed = (err: unknown) => toast.show(errorMessage(t, err), 'error');
    const ask = (id: string) =>
        Alert.alert(
            t('feedback.settings.withdrawTitle'),
            t('feedback.settings.withdrawBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('feedback.settings.withdraw'),
                    onPress: () =>
                        withdraw.mutate(id, {
                            onSuccess: () =>
                                toast.show(
                                    t('feedback.settings.withdrawnToast'),
                                    'success',
                                ),
                            onError: failed,
                        }),
                },
            ],
        );
    const status = (p: (typeof permissions)[number]) =>
        p.withdrawn_at
            ? p.published
                ? t('feedback.settings.leaving')
                : t('feedback.settings.withdrawn')
            : p.published
              ? t('feedback.settings.published')
              : t('feedback.settings.waiting');
    return (
        <SettingsPage
            title={t('feedback.settings.title')}
            testID="feedback-settings"
        >
            <Form>
                {state?.enabled ? (
                    <FormSection
                        title={t('feedback.frequency.label')}
                        footer={`${t('feedback.settings.description')}\n\n${t('feedback.settings.usage')}`}
                    >
                        {FREQUENCIES.map((f) => (
                            <FormChoice
                                key={f}
                                testID={`feedback-settings-${f}`}
                                title={t(`feedback.frequency.${f}`)}
                                selected={state.frequency === f}
                                onPress={() =>
                                    set.mutate(
                                        { frequency: f },
                                        {
                                            onSuccess: () => {
                                                if (f === 'never') setWhy(true);
                                                else
                                                    toast.show(
                                                        t(
                                                            'feedback.frequency.saved',
                                                        ),
                                                        'success',
                                                    );
                                            },
                                            onError: failed,
                                        },
                                    )
                                }
                            />
                        ))}
                    </FormSection>
                ) : null}
                {state?.enabled && state.forms.length ? (
                    <FormSection>
                        <FormItem
                            testID="feedback-settings-open"
                            title={t('feedback.menu')}
                            tone="accent"
                            onPress={openFeedbackForms}
                        />
                    </FormSection>
                ) : null}
                {permissions.length ? (
                    <FormSection title={t('feedback.settings.permissions')}>
                        {permissions.map((p) => (
                            <FormItem
                                key={p.id}
                                testID={`feedback-permission-${p.id}`}
                                title={
                                    p.text ||
                                    t('feedback.settings.listing', {
                                        company: p.shown_company,
                                    })
                                }
                                subtitle={[
                                    p.module && moduleName(t, p.module),
                                    status(p),
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                trailing={
                                    p.withdrawn_at
                                        ? undefined
                                        : t('feedback.settings.withdraw')
                                }
                                onPress={
                                    p.withdrawn_at ? undefined : () => ask(p.id)
                                }
                            />
                        ))}
                    </FormSection>
                ) : null}
            </Form>
            <NativeSheet
                testID="feedback-why-sheet"
                visible={why}
                onClose={() => setWhy(false)}
                title={t('feedback.settings.title')}
                subtitle={t('feedback.frequency.neverSaved')}
            >
                <Why onDone={() => setWhy(false)} />
            </NativeSheet>
        </SettingsPage>
    );
}
