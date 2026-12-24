'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Fingerprint } from 'lucide-react';
import { startPasskeyLoginAction } from '@/app/(auth)/passkey-actions';
import { FormAlert } from '@/app/(auth)/_components/fields';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import {
    conditionalMediationAvailable,
    getPasskey,
    isCancel,
    passkeysSupported,
} from '@/lib/passkey';
import { platformPasskeyLoginAction } from '../actions';

type Phase = 'idle' | 'asking' | 'signing-in';

/**
 * Passkey sign-in of the admin panel: from the e-mail field's autofill or
 * with the button. It follows a success itself with a full page load, like
 * the password form. (A redirect from the server action rejects the
 * action's promise in the browser: the sign-in page then showed "could not
 * be verified" until the first page had loaded.) The button stays busy
 * from the authenticator's answer until the panel is there.
 */
export function PlatformPasskeySignIn({ next = '/' }: { next?: string }) {
    const t = useT();
    const [error, setError] = useState<string | null>(null);
    const [phase, setPhase] = useState<Phase>('idle');
    const conditional = useRef<AbortController | null>(null);

    const fail = (message: string) => {
        setError(message);
        setPhase('idle');
    };

    const finish = async (
        ceremony: string,
        credential: Record<string, unknown>,
    ) => {
        setError(null);
        setPhase('signing-in');
        try {
            const r = await platformPasskeyLoginAction(
                ceremony,
                credential,
                next,
            );
            if (r.ok) window.location.assign(r.data.to);
            else fail(r.message);
        } catch {
            fail(t('signin.passkey.failed'));
        }
    };

    useEffect(() => {
        if (!passkeysSupported()) return;
        let stopped = false;
        void (async () => {
            if (!(await conditionalMediationAvailable()) || stopped) return;
            const o = await startPasskeyLoginAction(true);
            if (!o.ok || stopped) return;
            const ctrl = new AbortController();
            conditional.current = ctrl;
            try {
                const cred = await getPasskey(o.data.options, {
                    conditional: true,
                    signal: ctrl.signal,
                });
                if (cred) await finish(o.data.ceremony_token, cred);
            } catch {
                // Nobody asked for a passkey yet: the form stays usable,
                // and the button reports its own problems.
            }
        })();
        return () => {
            stopped = true;
            conditional.current?.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page
    }, []);

    const ask = async () => {
        setError(null);
        if (!passkeysSupported()) return fail(t('signin.passkey.unsupported'));
        setPhase('asking');
        conditional.current?.abort();
        try {
            const o = await startPasskeyLoginAction(true);
            if (!o.ok) return fail(o.message);
            const cred = await getPasskey(o.data.options);
            if (cred) await finish(o.data.ceremony_token, cred);
            else setPhase('idle');
        } catch (err) {
            fail(
                isCancel(err)
                    ? t('signin.passkey.cancelled')
                    : t('signin.passkey.failed'),
            );
        }
    };

    return (
        <div className="flex flex-col gap-2.5">
            {error && (
                <FormAlert>
                    <AlertCircle
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden
                    />
                    <span>{error}</span>
                </FormAlert>
            )}
            <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-xl text-[15px]"
                disabled={phase !== 'idle'}
                aria-busy={phase !== 'idle' || undefined}
                data-testid="passkey-sign-in"
                onClick={() => void ask()}
            >
                {phase === 'idle' ? (
                    <Fingerprint aria-hidden />
                ) : (
                    <Spinner aria-hidden />
                )}
                <span aria-live="polite">
                    {phase === 'signing-in'
                        ? t('signin.passkey.signingIn')
                        : t('signin.passkey.button')}
                </span>
            </Button>
        </div>
    );
}
