'use client';

import { useTransition } from 'react';
import { Monitor, Smartphone } from 'lucide-react';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { forgetRecognizedDeviceAction } from './signin-actions';

/** Devices where the password alone signs in (docs/SIGN_IN.md). */
export function RecognizedList({
    devices,
}: {
    devices: Schemas['RecognizedDevice'][];
}) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const [pending, startTransition] = useTransition();
    return (
        <ul className="grid gap-2" data-testid="recognized-devices">
            {devices.map((d) => {
                const Icon = d.kind === 'mobile' ? Smartphone : Monitor;
                return (
                    <li
                        key={d.id}
                        className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                            <Icon className="size-5" />
                        </span>
                        <div className="min-w-48 flex-1 text-sm">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                                {d.label ||
                                    t(
                                        d.kind === 'mobile'
                                            ? 'account.recognized.app'
                                            : 'account.sessions.unknownDevice',
                                    )}
                                {d.current && (
                                    <Badge variant="secondary">
                                        {t('account.recognized.thisDevice')}
                                    </Badge>
                                )}
                            </div>
                            <p className="text-muted-foreground">
                                {t('account.recognized.lastUsed', {
                                    time: formatDateTime(d.last_used_at),
                                    until: formatDateTime(d.expires_at),
                                })}
                            </p>
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            aria-label={`${t('account.recognized.forget')}: ${d.label}`}
                            onClick={() =>
                                startTransition(
                                    async () =>
                                        void notify(
                                            await forgetRecognizedDeviceAction(
                                                d.id,
                                            ),
                                        ),
                                )
                            }
                        >
                            {t('account.recognized.forget')}
                        </Button>
                    </li>
                );
            })}
        </ul>
    );
}
