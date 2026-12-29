import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';

import { ApiError, unwrap, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { qk } from '@/api/keys';
import { useApi } from '@/api/use-api';
import { useAuthActions } from '@/auth/use-auth';
import { useI18n } from '@/i18n/i18n';
import { deviceTimeZone, formatIn } from '@/ui/date';
import {
    Form,
    FormChoice,
    FormItem,
    FormNotice,
    FormPicker,
    FormSection,
    FormSwitch,
    FormTextField,
    StateView,
    closeKeyboard,
    useToast,
} from '@/ui/kit';
import { useWorkspaces } from '@/workspace/workspaces';

import { SettingsPage } from './common';
import {
    choiceOf,
    choicesReady,
    deletedWorkspaces,
    recentlyCancelled,
    requestChoices,
    type Choice,
    type Choices,
    type WorkspaceOption,
} from './delete-account-logic';

type Overview = Schemas['AccountDeletionOverview'];

/**
 * Deletes the person's account (the App Store asks for it in the app):
 * what is erased and kept, a decision for each workspace the person owns
 * alone, the password (and a second-factor code), a confirmation. The API
 * ends every session, so the app signs out of every workspace of this
 * account afterwards.
 */
export function DeleteAccountScreen() {
    const { t } = useI18n();
    const { api, ws } = useApi();
    const overview = useQuery({
        queryKey: [...qk.me(ws.id), 'account-deletion'],
        queryFn: async () =>
            (await unwrap(api.GET('/me/account-deletion'))).data,
    });
    if (!overview.data)
        return (
            <SettingsPage title={t('settings.deletion.title')}>
                {overview.isPending ? (
                    <StateView kind="loading" />
                ) : (
                    <StateView
                        kind="error"
                        body={errorMessage(t, overview.error)}
                        onRetry={() => void overview.refetch()}
                    />
                )}
            </SettingsPage>
        );
    return <DeleteAccountForm overview={overview.data} />;
}

function DeleteAccountForm({ overview }: { overview: Overview }) {
    const { t, intl } = useI18n();
    const toast = useToast();
    const { api, ws } = useApi();
    const { workspaces } = useWorkspaces();
    const { signOut } = useAuthActions();
    const options = overview.workspaces;
    const days = overview.grace_days;
    const [choices, setChoices] = useState<Choices>({});
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [reason, setReason] = useState('');
    const [confirmed, setConfirmed] = useState(false);
    const deleted = deletedWorkspaces(options, choices);
    const ready =
        overview.allowed &&
        confirmed &&
        password !== '' &&
        (!overview.requires_code || code.trim() !== '') &&
        choicesReady(options, choices);

    const choose = (o: WorkspaceOption, patch: Partial<Choice>) =>
        setChoices((c) => ({
            ...c,
            [o.tenant.id]: { ...choiceOf(c, o), ...patch },
        }));

    const remove = useMutation({
        mutationFn: async () =>
            (
                await unwrap(
                    api.POST('/me/account-deletion', {
                        body: {
                            password,
                            ...(overview.requires_code
                                ? { code: code.trim() }
                                : {}),
                            confirm: true,
                            ...(reason.trim() ? { reason: reason.trim() } : {}),
                            workspaces: requestChoices(options, choices),
                        },
                    }),
                )
            ).data,
        onSuccess: async (d) => {
            await closeKeyboard();
            toast.show(
                t('settings.deletion.done', {
                    date: formatIn(
                        new Date(d.scheduled_for),
                        deviceTimeZone(),
                        intl,
                        { dateStyle: 'medium' },
                    ),
                }),
                'success',
            );
            // Every session of the account ended on the server: leave each
            // workspace this account is signed in to on this device.
            const userId = ws.user?.id;
            for (const w of workspaces) {
                if (w.id === ws.id || (userId && w.user?.id === userId))
                    await signOut(w).catch(() => undefined);
            }
        },
        onError: () => {
            setPassword('');
            setCode('');
        },
    });

    const ask = () =>
        Alert.alert(
            t('settings.deletion.alertTitle'),
            t('settings.deletion.alertBody', { days }),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('settings.deletion.submit'),
                    style: 'destructive',
                    onPress: () => remove.mutate(),
                },
            ],
        );

    const failure =
        remove.error instanceof ApiError &&
        remove.error.code === 'INVALID_CREDENTIALS'
            ? t('settings.deletion.wrongPassword')
            : remove.isError
              ? errorMessage(t, remove.error)
              : null;
    const cancelledAt = overview.deletion?.cancelled_at;

    return (
        <SettingsPage
            title={t('settings.deletion.title')}
            testID="settings-delete-account-screen"
        >
            <Form>
                {recentlyCancelled(overview.deletion) && cancelledAt ? (
                    <FormNotice
                        testID="delete-account-cancelled"
                        tone="success"
                        title={t('settings.deletion.cancelled', {
                            date: formatIn(
                                new Date(cancelledAt),
                                deviceTimeZone(),
                                intl,
                                { dateStyle: 'medium' },
                            ),
                        })}
                    />
                ) : null}
                {failure ? (
                    <FormNotice
                        testID="delete-account-error"
                        tone="danger"
                        title={failure}
                    />
                ) : null}
                <FormSection
                    title={t('settings.deletion.title')}
                    footer={t('settings.deletion.whatKept', {
                        backupDays: overview.backup_retention_days,
                    })}
                >
                    <FormItem title={t('settings.deletion.intro', { days })} />
                    <FormItem title={t('settings.deletion.whatSessions')} />
                    <FormItem
                        title={t('settings.deletion.whatErase', { days })}
                    />
                    <FormItem title={t('settings.deletion.whatWorkspaces')} />
                </FormSection>
                {!overview.allowed ? (
                    <FormNotice
                        testID="delete-account-not-allowed"
                        tone="warning"
                        title={t('settings.deletion.notAllowed')}
                    />
                ) : (
                    <>
                        {options.map((o) => {
                            const c = choiceOf(choices, o);
                            return (
                                <FormSection
                                    key={o.tenant.id}
                                    title={o.tenant.name}
                                    footer={
                                        o.sole_owner
                                            ? t(
                                                  'settings.deletion.workspacesHint',
                                              )
                                            : undefined
                                    }
                                    testID={`delete-account-workspace-${o.tenant.slug}`}
                                >
                                    {o.sole_owner ? (
                                        o.actions.map((a) => (
                                            <FormChoice
                                                key={a}
                                                testID={`delete-account-${o.tenant.slug}-${a}`}
                                                title={t(
                                                    `settings.deletion.actions.${a}`,
                                                )}
                                                subtitle={t(
                                                    `settings.deletion.actionHints.${a}`,
                                                )}
                                                selected={c.action === a}
                                                onPress={() =>
                                                    choose(o, { action: a })
                                                }
                                            />
                                        ))
                                    ) : (
                                        <FormItem
                                            title={t(
                                                'settings.deletion.actionHints.leave',
                                            )}
                                        />
                                    )}
                                    {c.action === 'transfer' ? (
                                        <FormPicker<string>
                                            testID={`delete-account-${o.tenant.slug}-owner`}
                                            label={t(
                                                'settings.deletion.chooseOwner',
                                            )}
                                            value={c.newOwnerId}
                                            options={[
                                                {
                                                    value: '',
                                                    label: t(
                                                        'settings.deletion.chooseOwner',
                                                    ),
                                                },
                                                ...o.candidates.map((p) => ({
                                                    value: p.id,
                                                    label: `${p.name} · ${p.email}`,
                                                })),
                                            ]}
                                            onChange={(v) =>
                                                choose(o, { newOwnerId: v })
                                            }
                                        />
                                    ) : null}
                                </FormSection>
                            );
                        })}
                        <FormSection>
                            <FormTextField
                                testID="delete-account-password"
                                label={t('settings.deletion.password')}
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry
                                autoCapitalize="none"
                                autoComplete="current-password"
                            />
                            {overview.requires_code ? (
                                <FormTextField
                                    testID="delete-account-code"
                                    label={t('settings.deletion.code')}
                                    hint={t('settings.deletion.codeHint')}
                                    value={code}
                                    onChangeText={setCode}
                                    keyboardType="number-pad"
                                    autoComplete="one-time-code"
                                    maxLength={20}
                                />
                            ) : null}
                            <FormTextField
                                testID="delete-account-reason"
                                label={t('settings.deletion.reason')}
                                value={reason}
                                onChangeText={setReason}
                                multiline
                                lines={2}
                                maxLength={1000}
                            />
                        </FormSection>
                        <FormSection
                            footer={
                                deleted.length > 0
                                    ? t(
                                          'settings.deletion.confirmWithWorkspaces',
                                          {
                                              days,
                                              workspaces: deleted.join(', '),
                                          },
                                      )
                                    : t('settings.deletion.confirm', { days })
                            }
                        >
                            <FormSwitch
                                testID="delete-account-confirm"
                                label={t('settings.deletion.title')}
                                value={confirmed}
                                onValueChange={setConfirmed}
                            />
                        </FormSection>
                        <FormSection>
                            <FormItem
                                testID="delete-account-submit"
                                title={t('settings.deletion.submit')}
                                tone="destructive"
                                onPress={
                                    ready && !remove.isPending ? ask : undefined
                                }
                            />
                        </FormSection>
                    </>
                )}
            </Form>
        </SettingsPage>
    );
}
