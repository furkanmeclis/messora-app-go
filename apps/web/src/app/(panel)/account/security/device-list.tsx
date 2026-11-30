'use client';

import { useTransition } from 'react';
import { BellRing, LogOut, Smartphone } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { useFormatDateTime } from '@/components/display-preferences';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { revokeDeviceAction } from '../../actions';

type Device = Schemas['MobileDevice'];

/**
 * The person's signed-in devices of the mobile app in this workspace
 * (docs/MOBILE.md). Signing one out ends its sessions and tokens at once
 * and stops its push notifications.
 */
export function DeviceList({ devices }: { devices: Device[] }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const ask = useConfirm();
    const [pending, startTransition] = useTransition();
    return (
        <ul className="grid gap-2" data-testid="mobile-devices">
            {devices.map((d) => {
                const name = d.name || t('account.devices.unnamed');
                const details = [
                    t(`account.devices.platform.${d.platform}`) +
                        (d.os_version ? ` ${d.os_version}` : ''),
                    d.app_version
                        ? t('account.devices.app', { version: d.app_version })
                        : '',
                ].filter(Boolean);
                return (
                    <li
                        key={d.id}
                        data-testid="mobile-device"
                        className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                            <Smartphone className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="flex flex-wrap items-center gap-2 font-medium">
                                {name}
                                {d.push && (
                                    <Badge variant="secondary">
                                        <BellRing />
                                        {t('account.devices.push')}
                                    </Badge>
                                )}
                            </div>
                            <div className="truncate text-muted-foreground">
                                {[
                                    ...details,
                                    t('account.devices.lastActive', {
                                        time: formatDateTime(d.last_seen_at),
                                    }),
                                ].join(' · ')}
                            </div>
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={() =>
                                startTransition(async () => {
                                    if (
                                        !(await ask({
                                            destructive: true,
                                            title: t(
                                                'account.devices.confirmTitle',
                                                { name },
                                            ),
                                            description: t(
                                                'account.devices.confirmBody',
                                            ),
                                            confirmLabel: t(
                                                'account.devices.signOut',
                                            ),
                                        }))
                                    )
                                        return;
                                    notify(await revokeDeviceAction(d.id));
                                })
                            }
                        >
                            <LogOut />
                            {t('account.devices.signOut')}
                        </Button>
                    </li>
                );
            })}
        </ul>
    );
}
