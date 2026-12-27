'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Fingerprint, X } from 'lucide-react';
import {
    registerPasskeyAction,
    startPasskeyRegistrationAction,
} from '@/app/(panel)/account/security/signin-actions';
import { notify } from '@/components/notify';
import { useReauth } from '@/components/reauth';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import {
    PASSKEY_OFFER_COOKIE,
    readOffered,
    withOffered,
} from '@/lib/auth/passkey-offer';
import {
    createPasskey,
    deviceName,
    isCancel,
    platformPasskeysAvailable,
} from '@/lib/passkey';

const KEY = 'messora.passkeyOffer';

/**
 * After a sign-in with a password: offers once per person and browser to add
 * a passkey on this device. Shown only where the device can hold one.
 */
export function PasskeyOffer({ userId }: { userId: string }) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    const [open, setOpen] = useState(false);
    const [pending, startTransition] = useTransition();

    useEffect(() => {
        let stopped = false;
        void (async () => {
            const available = await platformPasskeysAvailable();
            if (stopped) return;
            document.cookie = `${PASSKEY_OFFER_COOKIE}=; path=/; max-age=0`;
            if (!available) return;
            try {
                const seen = readOffered(localStorage.getItem(KEY));
                if (seen.includes(userId)) return;
                localStorage.setItem(
                    KEY,
                    JSON.stringify(withOffered(seen, userId)),
                );
            } catch {
                return; // nowhere to remember it: rather not at all
            }
            setOpen(true);
        })();
        return () => {
            stopped = true;
        };
    }, [userId]);

    if (!open) return null;

    const add = () =>
        startTransition(async () => {
            const o = await guard(() => startPasskeyRegistrationAction());
            if (!notify(o)) return;
            let cred: Record<string, unknown>;
            try {
                cred = await createPasskey(o.data.options);
            } catch (err) {
                if (!isCancel(err))
                    notify({
                        ok: false,
                        code: 'PASSKEY',
                        message: t('signin.passkey.failed'),
                    });
                return;
            }
            const r = await registerPasskeyAction(
                false,
                o.data.ceremony_token,
                deviceName(navigator.userAgent),
                cred,
            );
            if (
                notify(r.ok ? { ...r, message: t('signin.passkeys.added') } : r)
            ) {
                setOpen(false);
                router.refresh();
            }
        });

    return (
        <section
            aria-labelledby="passkey-offer-title"
            data-testid="passkey-offer"
            className="fixed right-4 bottom-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-card p-4 text-card-foreground shadow-lg"
        >
            <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('signin.offer.later')}
                className="absolute top-2 right-2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
                <X className="size-4" />
            </button>
            <div className="flex gap-3 pr-6">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Fingerprint className="size-5" />
                </span>
                <div className="grid gap-1" role="status">
                    <p
                        id="passkey-offer-title"
                        className="text-sm font-semibold"
                    >
                        {t('signin.offer.title')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        {t('signin.offer.body')}
                    </p>
                </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpen(false)}
                >
                    {t('signin.offer.later')}
                </Button>
                <Button size="sm" disabled={pending} onClick={add}>
                    {t('signin.offer.add')}
                </Button>
            </div>
        </section>
    );
}
