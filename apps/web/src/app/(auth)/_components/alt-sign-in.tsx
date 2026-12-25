'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { AlertCircle, Fingerprint } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { SignupAttribution } from '@/lib/attribution';
import {
    conditionalMediationAvailable,
    getPasskey,
    isCancel,
    passkeysSupported,
} from '@/lib/passkey';
import { PROVIDER_LABELS, type Provider } from '@/lib/auth/providers';
import { FormAlert } from './fields';
import {
    finishPasskeyLoginAction,
    startPasskeyLoginAction,
} from '../passkey-actions';

/**
 * Apple's logo for buttons with a title: Apple's own artwork with its
 * built-in padding, as high as the button (31 × 44).
 */
const APPLE_LOGO =
    'M15.7099491,14.8846154 C16.5675461,14.8846154 17.642562,14.3048315 18.28274,13.5317864 C18.8625238,12.8312142 19.2852829,11.852829 19.2852829,10.8744437 C19.2852829,10.7415766 19.2732041,10.6087095 19.2490464,10.5 C18.2948188,10.5362365 17.1473299,11.140178 16.4588366,11.9494596 C15.9152893,12.56548 15.4200572,13.5317864 15.4200572,14.5222505 C15.4200572,14.6671964 15.4442149,14.8121424 15.4562937,14.8604577 C15.5166879,14.8725366 15.6133185,14.8846154 15.7099491,14.8846154 Z M12.6902416,29.5 C13.8618881,29.5 14.3812778,28.714876 15.8428163,28.714876 C17.3285124,28.714876 17.6546408,29.4758423 18.9591545,29.4758423 C20.2395105,29.4758423 21.0971074,28.292117 21.9063891,27.1325493 C22.8123013,25.8038779 23.1867451,24.4993643 23.2109027,24.4389701 C23.1263509,24.4148125 20.6743484,23.4122695 20.6743484,20.5979021 C20.6743484,18.1579784 22.6069612,17.0588048 22.7156707,16.974253 C21.4353147,15.1382708 19.490623,15.0899555 18.9591545,15.0899555 C17.5217737,15.0899555 16.3501271,15.9596313 15.6133185,15.9596313 C14.8161157,15.9596313 13.7652575,15.1382708 12.521138,15.1382708 C10.1536872,15.1382708 7.75,17.0950413 7.75,20.7911634 C7.75,23.0861411 8.64383344,25.513986 9.74300699,27.0842339 C10.6851558,28.4129053 11.5065162,29.5 12.6902416,29.5 Z';

/** The providers' marks (lucide has no brand icons). */
export function ProviderIcon({ provider }: { provider: Provider }) {
    if (provider === 'apple')
        return (
            <svg
                viewBox="5.5 10 20 20"
                aria-hidden
                className="size-4 fill-current"
            >
                <path d={APPLE_LOGO} />
            </svg>
        );
    return provider === 'github' ? (
        <svg viewBox="0 0 24 24" aria-hidden className="size-4 fill-current">
            <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
        </svg>
    ) : (
        <svg viewBox="0 0 24 24" aria-hidden className="size-4">
            <path
                fill="#4285F4"
                d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81Z"
            />
            <path
                fill="#34A853"
                d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
            />
            <path
                fill="#FBBC05"
                d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z"
            />
            <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.6 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.28 6.6l4 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
            />
        </svg>
    );
}

/**
 * Apple's button follows Apple's guidelines: black (white on dark pages), its
 * own titles, the system font at 43% of the height, as high as the others.
 */
function AppleButton({
    href,
    intent,
}: {
    href: string;
    intent: 'login' | 'signup';
}) {
    const t = useT();
    return (
        <Button
            asChild
            className="h-11 w-full gap-0 rounded-xl bg-black font-[-apple-system,BlinkMacSystemFont,system-ui,sans-serif] text-[19px] text-white hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/90"
        >
            <a href={href} data-provider="apple">
                <svg
                    viewBox="0 0 31 44"
                    aria-hidden
                    className="size-auto h-11 w-[31px] fill-current"
                >
                    <path d={APPLE_LOGO} />
                </svg>
                {t(
                    intent === 'signup'
                        ? 'signin.oauth.appleSignup'
                        : 'signin.oauth.appleContinue',
                )}
            </a>
        </Button>
    );
}

/** "Continue with …" links (only the providers turned on). */
export function OAuthButtons({
    providers,
    intent,
    next,
    workspace,
    invite,
    plan,
    attribution,
}: {
    providers: Provider[];
    intent: 'login' | 'signup';
    next?: string;
    workspace?: string;
    /** The sign-up link's invitation code, kept through the provider. */
    invite?: string;
    /** The plan chosen on the website, kept the same way. */
    plan?: string;
    /** How the person reached the sign-up, kept the same way. */
    attribution?: SignupAttribution;
}) {
    const t = useT();
    if (providers.length === 0) return null;
    return (
        <div className="flex flex-col gap-2.5">
            {providers.map((p) => {
                const q = new URLSearchParams({ intent });
                if (next) q.set('next', next);
                if (workspace) q.set('workspace', workspace);
                if (invite) q.set('invite', invite);
                if (plan) q.set('plan', plan);
                if (attribution)
                    q.set('attribution', JSON.stringify(attribution));
                if (p === 'apple')
                    return (
                        <AppleButton
                            key={p}
                            href={`/auth/oauth/${p}/start?${q}`}
                            intent={intent}
                        />
                    );
                return (
                    <Button
                        key={p}
                        asChild
                        variant="outline"
                        className="h-11 w-full rounded-xl text-[15px]"
                    >
                        <a
                            href={`/auth/oauth/${p}/start?${q}`}
                            data-provider={p}
                        >
                            <ProviderIcon provider={p} />
                            {t(
                                intent === 'signup'
                                    ? 'signin.oauth.signupWith'
                                    : 'signin.oauth.continueWith',
                                { provider: PROVIDER_LABELS[p] },
                            )}
                        </a>
                    </Button>
                );
            })}
        </div>
    );
}

/**
 * Passkey sign-in: offered in the e-mail field's autofill (conditional
 * mediation, autocomplete="username webauthn") and as a button that opens
 * the browser's own dialog.
 */
export function PasskeySignIn({
    next = '/',
    workspace,
}: {
    next?: string;
    workspace?: string;
}) {
    const t = useT();
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    // Busy from the authenticator's answer until the panel is there.
    const [opening, setOpening] = useState(false);
    const conditional = useRef<AbortController | null>(null);

    const finish = async (
        ceremony: string,
        credential: Record<string, unknown>,
    ) => {
        setError(null);
        setOpening(true);
        try {
            const r = await finishPasskeyLoginAction(
                ceremony,
                credential,
                next,
                workspace,
            );
            if (r.ok) {
                window.location.assign(r.data.to);
                return;
            }
            setError(r.message ?? t('signin.passkey.failed'));
        } catch {
            setError(t('signin.passkey.failed'));
        }
        setOpening(false);
    };

    useEffect(() => {
        if (!passkeysSupported()) return;
        let stopped = false;
        void (async () => {
            if (!(await conditionalMediationAvailable()) || stopped) return;
            const o = await startPasskeyLoginAction(false);
            if (!o.ok || stopped) return;
            const ctrl = new AbortController();
            conditional.current = ctrl;
            let cred: Record<string, unknown> | null;
            try {
                cred = await getPasskey(o.data.options, {
                    conditional: true,
                    signal: ctrl.signal,
                });
            } catch {
                // Nobody asked for a passkey yet: the form stays usable, and
                // the button reports its own problems.
                return;
            }
            if (cred) await finish(o.data.ceremony_token, cred);
        })();
        return () => {
            stopped = true;
            conditional.current?.abort();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page
    }, []);

    const onClick = () =>
        startTransition(async () => {
            setError(null);
            if (!passkeysSupported()) {
                setError(t('signin.passkey.unsupported'));
                return;
            }
            conditional.current?.abort();
            const o = await startPasskeyLoginAction(false);
            if (!o.ok) {
                setError(o.message ?? t('signin.passkey.failed'));
                return;
            }
            try {
                const cred = await getPasskey(o.data.options);
                if (cred) await finish(o.data.ceremony_token, cred);
            } catch (err) {
                setError(
                    isCancel(err)
                        ? t('signin.passkey.cancelled')
                        : t('signin.passkey.failed'),
                );
            }
        });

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
                disabled={pending || opening}
                aria-busy={pending || opening || undefined}
                onClick={onClick}
            >
                {opening ? (
                    <Spinner aria-hidden />
                ) : (
                    <Fingerprint aria-hidden />
                )}
                {opening
                    ? t('signin.passkey.signingIn')
                    : t('signin.passkey.button')}
            </Button>
        </div>
    );
}

/** A thin "or" rule between the password form and the other ways in. */
export function OrDivider() {
    const t = useT();
    return (
        <div className="flex items-center gap-3 text-xs text-muted-foreground uppercase">
            <span className="h-px flex-1 bg-border" />
            {t('signin.passkey.or')}
            <span className="h-px flex-1 bg-border" />
        </div>
    );
}
