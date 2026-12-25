'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Link2, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { PasskeysCard } from '@/components/passkeys-card';
import { useReauth } from '@/components/reauth';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useT } from '@/i18n/client';
import { ProviderIcon } from '@/app/(auth)/_components/alt-sign-in';
import { PROVIDER_LABELS, type Provider } from '@/lib/auth/providers';
import type { Schemas } from '@/lib/types';
import { linkIdentityAction, unlinkIdentityAction } from './signin-actions';

/** Passkeys with the panel's re-authentication dialog. */
export function WorkspacePasskeys(props: {
    passkeys: Schemas['Passkey'][];
    available: boolean;
    base: string;
}) {
    const { guard } = useReauth();
    return <PasskeysCard {...props} guard={guard} />;
}

/** GitHub, Google and Apple accounts linked to the person. */
export function LinkedAccountsCard({
    providers,
    identities,
    linked,
}: {
    /** The providers the platform turned on. */
    providers: Provider[];
    identities: Schemas['LinkedIdentity'][];
    /** ?linked=<provider> after coming back from the provider. */
    linked?: Provider;
}) {
    const t = useT();
    const router = useRouter();
    const { guard } = useReauth();
    const confirmDialog = useConfirm();
    const [pending, startTransition] = useTransition();

    useEffect(() => {
        if (linked) {
            toast.success(
                t('signin.linked.linkedDone', {
                    provider: PROVIDER_LABELS[linked],
                }),
            );
            router.replace('/account/security#linked');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once
    }, [linked]);

    const shown = [
        ...new Set<Provider>([
            ...providers,
            ...identities.map((i) => i.provider as Provider),
        ]),
    ];
    if (shown.length === 0) return null;

    return (
        <Card id="linked" className="scroll-mt-20">
            <CardHeader className="flex flex-row items-start gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Link2 className="size-5" />
                </span>
                <div className="min-w-0 space-y-1.5">
                    <CardTitle role="heading" aria-level={2}>
                        {t('signin.linked.title')}
                    </CardTitle>
                    <CardDescription>
                        {t('signin.linked.description')}
                    </CardDescription>
                </div>
            </CardHeader>
            <CardContent>
                <ul className="divide-y rounded-xl border">
                    {shown.map((p) => {
                        const id = identities.find((i) => i.provider === p);
                        return (
                            <li
                                key={p}
                                className="flex flex-wrap items-center gap-3 p-3"
                            >
                                <ProviderIcon provider={p} />
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium">
                                        {PROVIDER_LABELS[p]}
                                    </p>
                                    <p className="text-xs wrap-anywhere text-muted-foreground">
                                        {id
                                            ? t('signin.linked.linkedAs', {
                                                  email: id.email,
                                              })
                                            : t('signin.linked.notLinked')}
                                    </p>
                                    {id?.private_email && (
                                        <p className="text-xs text-muted-foreground">
                                            {t(
                                                id.email_disabled
                                                    ? 'signin.linked.relayOff'
                                                    : 'signin.linked.relay',
                                            )}
                                        </p>
                                    )}
                                </div>
                                {id ? (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-destructive"
                                        disabled={pending}
                                        onClick={() =>
                                            startTransition(async () => {
                                                if (
                                                    !(await confirmDialog({
                                                        destructive: true,
                                                        title: t(
                                                            'signin.linked.unlinkTitle',
                                                            {
                                                                provider:
                                                                    PROVIDER_LABELS[
                                                                        p
                                                                    ],
                                                            },
                                                        ),
                                                        description: t(
                                                            'signin.linked.unlinkBody',
                                                        ),
                                                        confirmLabel: t(
                                                            'signin.linked.unlink',
                                                        ),
                                                    }))
                                                )
                                                    return;
                                                const r = await guard(() =>
                                                    unlinkIdentityAction(p),
                                                );
                                                if (
                                                    notify(
                                                        r.ok
                                                            ? {
                                                                  ...r,
                                                                  message: t(
                                                                      'signin.linked.unlinked',
                                                                      {
                                                                          provider:
                                                                              PROVIDER_LABELS[
                                                                                  p
                                                                              ],
                                                                      },
                                                                  ),
                                                              }
                                                            : r,
                                                    )
                                                )
                                                    router.refresh();
                                            })
                                        }
                                    >
                                        <Unlink /> {t('signin.linked.unlink')}
                                    </Button>
                                ) : (
                                    providers.includes(p) && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            disabled={pending}
                                            onClick={() =>
                                                startTransition(async () => {
                                                    const r = await guard(() =>
                                                        linkIdentityAction(p),
                                                    );
                                                    if (notify(r)) {
                                                        window.location.assign(
                                                            r.data,
                                                        );
                                                    }
                                                })
                                            }
                                        >
                                            <Link2 /> {t('signin.linked.link')}
                                        </Button>
                                    )
                                )}
                            </li>
                        );
                    })}
                </ul>
            </CardContent>
        </Card>
    );
}
