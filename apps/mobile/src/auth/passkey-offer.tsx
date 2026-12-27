import { KeyRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { errorMessage } from '@/api/error-message';
import { useT } from '@/i18n/i18n';
import { usePreferences } from '@/preferences/preferences';
import { NativeSheet, SheetButton, useToast } from '@/ui/kit';
import { useActiveWorkspace } from '@/workspace/workspaces';

import { useBiometricSupport } from './biometric';
import { clearPasswordSignIn, usePasswordSignIn } from './passkey-offer-state';
import {
    useAddPasskey,
    usePasskeyList,
    usePasskeysOffered,
} from './use-passkeys';

/** The system needs a moment to close one sheet before the next opens. */
const SHEET_GAP_MS = 900;

/**
 * Once, after a sign-in with a password: the offer to add a passkey, so the
 * next one needs neither password nor code. Not when the account has one,
 * and only after the app lock's own offer (one sheet at a time).
 */
export function PasskeyOffer() {
    const t = useT();
    const toast = useToast();
    const ws = useActiveWorkspace();
    const { preferences, setPreference } = usePreferences();
    const biometrics = useBiometricSupport();
    const signedIn = usePasswordSignIn() === ws.id;
    const wanted = signedIn && !preferences.passkeyOffered;
    const offered = usePasskeysOffered(wanted);
    const list = usePasskeyList(wanted && offered);
    const add = useAddPasskey();
    const free = Boolean(
        preferences.biometricOffered || (biometrics && !biometrics.available),
    );
    const [turn, setTurn] = useState(false);
    useEffect(() => {
        if (!wanted || !free || turn) return;
        const timer = setTimeout(() => setTurn(true), SHEET_GAP_MS);
        return () => clearTimeout(timer);
    }, [wanted, free, turn]);
    const visible = Boolean(
        wanted && offered && turn && list.data?.length === 0,
    );
    const done = () => {
        setPreference('passkeyOffered', true);
        clearPasswordSignIn();
    };
    return (
        <NativeSheet
            testID="passkey-offer"
            visible={visible}
            onClose={done}
            title={t('auth.passkeyOffer.title')}
            icon={KeyRound}
            subtitle={t('auth.passkeyOffer.body')}
            error={add.isError ? errorMessage(t, add.error) : null}
            footer={
                <>
                    <SheetButton
                        testID="passkey-offer-add"
                        label={t('auth.passkeyOffer.add')}
                        loading={add.isPending}
                        onPress={() =>
                            add.mutate(undefined, {
                                // A closed system sheet leaves the offer open.
                                onSuccess: (added) => {
                                    if (!added) return;
                                    done();
                                    toast.show(
                                        t('settings.passkeys.added'),
                                        'success',
                                    );
                                },
                            })
                        }
                    />
                    <SheetButton
                        testID="passkey-offer-later"
                        label={t('auth.passkeyOffer.later')}
                        plain
                        disabled={add.isPending}
                        onPress={done}
                    />
                </>
            }
        />
    );
}
