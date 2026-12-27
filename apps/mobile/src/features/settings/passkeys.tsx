import { KeyRound, Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { ApiError, unwrap, type Schemas } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { useApi } from '@/api/use-api';
import {
    useAddPasskey,
    usePasskeyList,
    usePasskeysOffered,
    useRemovePasskey,
    useRenamePasskey,
} from '@/auth/use-passkeys';
import { useTheme } from '@/design/theme';
import { useI18n } from '@/i18n/i18n';
import { deviceTimeZone, formatIn } from '@/ui/date';
import {
    FormItem,
    FormSection,
    NativeSheet,
    SheetButton,
    TextField,
    useFormErrors,
    useToast,
} from '@/ui/kit';

type Passkey = Schemas['Passkey'];

/**
 * The account's passkeys in Settings › Security: add one on this phone,
 * rename, remove. Nothing where the address offers none. Adding and removing
 * need a recent sign-in; otherwise the person confirms with the password or
 * the authenticator code first, then it goes on.
 *
 * Answers the Form's section and the sheets separately: the sheets are drawn
 * outside the native Form.
 */
export function usePasskeySettings(mfa: boolean): {
    section: ReactNode;
    sheets: ReactNode;
} {
    const { t, intl } = useI18n();
    const { colors } = useTheme();
    const toast = useToast();
    const offered = usePasskeysOffered();
    const list = usePasskeyList(offered);
    const add = useAddPasskey();
    const remove = useRemovePasskey();
    const [open, setOpen] = useState<Passkey | null>(null);
    // What waits for the person to confirm who they are.
    const [waiting, setWaiting] = useState<{ run: () => void } | null>(null);

    if (!offered) return { section: null, sheets: null };

    const failed = (again: () => void) => (err: unknown) => {
        if (err instanceof ApiError && err.code === 'REAUTH_REQUIRED')
            setWaiting({ run: again });
        else toast.show(errorMessage(t, err), 'error');
    };
    const doAdd = () =>
        add.mutate(undefined, {
            onSuccess: (added) => {
                if (added) toast.show(t('settings.passkeys.added'), 'success');
            },
            onError: failed(doAdd),
        });
    const doRemove = (id: string) =>
        remove.mutate(id, {
            onSuccess: () =>
                toast.show(t('settings.passkeys.removed'), 'success'),
            onError: failed(() => doRemove(id)),
        });
    const askRemove = (p: Passkey) =>
        Alert.alert(
            t('settings.passkeys.removeConfirm', { name: p.name }),
            t('settings.passkeys.removeBody'),
            [
                { text: t('common.cancel'), style: 'cancel' },
                {
                    text: t('settings.passkeys.remove'),
                    style: 'destructive',
                    onPress: () => {
                        setOpen(null);
                        doRemove(p.id);
                    },
                },
            ],
        );

    const date = (iso: string) =>
        formatIn(new Date(iso), deviceTimeZone(), intl, {
            dateStyle: 'medium',
        });
    const icon = <KeyRound color={colors.primary} size={20} />;

    const section = (
        <FormSection
            title={t('settings.passkeys.title')}
            footer={t('settings.passkeys.hint')}
        >
            {list.data?.length === 0 ? (
                <FormItem title={t('settings.passkeys.none')} />
            ) : null}
            {list.isError ? (
                <FormItem
                    title={errorMessage(t, list.error)}
                    onPress={() => void list.refetch()}
                />
            ) : null}
            {(list.data ?? []).map((p) => (
                <FormItem
                    key={p.id}
                    testID={`passkey-${p.id}`}
                    title={p.name}
                    subtitle={
                        p.last_used_at
                            ? t('settings.passkeys.lastUsed', {
                                  date: date(p.last_used_at),
                              })
                            : t('settings.passkeys.created', {
                                  date: date(p.created_at),
                              })
                    }
                    leading={icon}
                    chevron
                    onPress={() => setOpen(p)}
                />
            ))}
            <FormItem
                testID="passkey-add"
                title={t('settings.passkeys.add')}
                tone="accent"
                leading={<Plus color={colors.primary} size={20} />}
                onPress={add.isPending ? undefined : doAdd}
            />
        </FormSection>
    );

    const sheets = (
        <>
            <PasskeySheet
                passkey={open}
                onClose={() => setOpen(null)}
                onRemove={askRemove}
            />
            <ReauthSheet
                visible={waiting !== null}
                mfa={mfa}
                onClose={() => setWaiting(null)}
                onDone={() => {
                    const next = waiting?.run;
                    setWaiting(null);
                    next?.();
                }}
            />
        </>
    );
    return { section, sheets };
}

/** One passkey: its name, and removing it. */
function PasskeySheet({
    passkey,
    onClose,
    onRemove,
}: {
    passkey: Passkey | null;
    onClose: () => void;
    onRemove: (p: Passkey) => void;
}) {
    const { t } = useI18n();
    const toast = useToast();
    const rename = useRenamePasskey();
    const errors = useFormErrors<'name'>();
    const [name, setName] = useState('');
    const [shown, setShown] = useState<string | null>(null);
    if (passkey && passkey.id !== shown) {
        setShown(passkey.id);
        setName(passkey.name);
    }
    const close = () => {
        rename.reset();
        errors.clear();
        setShown(null);
        onClose();
    };
    const save = () => {
        if (!passkey || rename.isPending) return;
        const n = name.trim();
        if (!errors.check({ name: !n && t('ui.fieldInvalid') })) return;
        rename.mutate(
            { id: passkey.id, name: n },
            {
                onSuccess: () => {
                    close();
                    toast.show(t('settings.passkeys.renamed'), 'success');
                },
                onError: (err) => {
                    if (errors.fromApi(err, ['name'])) rename.reset();
                },
            },
        );
    };
    return (
        <NativeSheet
            visible={passkey !== null}
            onClose={close}
            title={t('settings.passkeys.rename')}
            icon={KeyRound}
            testID="passkey-sheet"
            error={rename.isError ? errorMessage(t, rename.error) : null}
            action={{
                testID: 'passkey-save',
                label: t('settings.passkeys.save'),
                loading: rename.isPending,
                onPress: save,
            }}
            footer={
                <SheetButton
                    testID="passkey-remove"
                    label={t('settings.passkeys.remove')}
                    destructive
                    plain
                    onPress={() => passkey && onRemove(passkey)}
                />
            }
        >
            {passkey ? (
                <TextField
                    key={passkey.id}
                    testID="passkey-name"
                    label={t('settings.passkeys.name')}
                    value={name}
                    onChangeText={setName}
                    maxLength={64}
                    returnKeyType="done"
                    onSubmitEditing={save}
                    {...errors.field('name')}
                />
            ) : null}
        </NativeSheet>
    );
}

/** Confirms who is holding the phone: the password, or a code with 2FA on. */
function ReauthSheet({
    visible,
    mfa,
    onClose,
    onDone,
}: {
    visible: boolean;
    mfa: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const { t } = useI18n();
    const { api } = useApi();
    const [withCode, setWithCode] = useState(false);
    const [value, setValue] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const reset = () => {
        setValue('');
        setError(null);
    };
    const close = () => {
        reset();
        onClose();
    };
    const submit = async () => {
        if (busy || !value.trim()) return;
        setBusy(true);
        setError(null);
        try {
            await unwrap(
                api.POST('/auth/reauth', {
                    body: withCode
                        ? { code: value.replace(/\D/g, '') }
                        : { password: value },
                }),
            );
            reset();
            onDone();
        } catch (err) {
            setValue('');
            setError(
                err instanceof ApiError && err.code === 'INVALID_CREDENTIALS'
                    ? t('settings.deletion.wrongPassword')
                    : errorMessage(t, err),
            );
        } finally {
            setBusy(false);
        }
    };
    return (
        <NativeSheet
            visible={visible}
            onClose={close}
            title={t('settings.reauth.title')}
            subtitle={t('settings.reauth.body')}
            icon={KeyRound}
            testID="reauth-sheet"
            error={error}
            footer={
                <>
                    <SheetButton
                        testID="reauth-submit"
                        label={t('settings.reauth.submit')}
                        loading={busy}
                        disabled={!value.trim()}
                        onPress={() => void submit()}
                    />
                    {mfa ? (
                        <SheetButton
                            testID="reauth-switch"
                            label={t(
                                withCode
                                    ? 'settings.reauth.usePassword'
                                    : 'settings.reauth.useCode',
                            )}
                            plain
                            disabled={busy}
                            onPress={() => {
                                reset();
                                setWithCode((v) => !v);
                            }}
                        />
                    ) : null}
                </>
            }
        >
            <TextField
                key={withCode ? 'code' : 'password'}
                testID="reauth-value"
                label={t(
                    withCode
                        ? 'settings.reauth.code'
                        : 'settings.reauth.password',
                )}
                value={value}
                onChangeText={setValue}
                secureTextEntry={!withCode}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete={withCode ? 'one-time-code' : 'current-password'}
                keyboardType={withCode ? 'number-pad' : 'default'}
                maxLength={withCode ? 8 : undefined}
                autoFocus
                returnKeyType="go"
                onSubmitEditing={() => void submit()}
            />
        </NativeSheet>
    );
}
