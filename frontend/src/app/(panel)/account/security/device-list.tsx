'use client';

import { useTransition } from 'react';
import { Bell, BellOff, LogOut, Smartphone } from 'lucide-react';
import { useConfirm } from '@/components/confirm';
import { notify } from '@/components/notify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useFormatDateTime } from '@/components/display-preferences';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { revokeDeviceAction } from '../../actions';

type Device = Schemas['MobileDevice'];

/** The person's phones and tablets signed in to the Messora app. */
export function DeviceList({ devices }: { devices: Device[] }) {
    const t = useT();
    const formatDateTime = useFormatDateTime();
    const ask = useConfirm();
    const [pending, startTransition] = useTransition();
    if (devices.length === 0)
        return (
            <p className="text-sm text-muted-foreground">
                {t('account.devices.empty')}
            </p>
        );
    return (
        <ul className="grid gap-2" data-testid="mobile-devices">
            {devices.map((d) => {
                const platform = t(`account.devices.platforms.${d.platform}`);
                const name = d.name || platform;
                return (
                    <li
                        key={d.id}
                        className="flex items-center gap-3 rounded-xl border p-3"
                        data-testid="mobile-device"
                    >
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                            <Smartphone className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="flex flex-wrap items-center gap-2 font-medium">
                                {name}
                                <Badge variant="secondary" className="gap-1">
                                    {d.push ? (
                                        <Bell className="size-3" />
                                    ) : (
                                        <BellOff className="size-3" />
                                    )}
                                    {d.push
                                        ? t('account.devices.push')
                                        : t('account.devices.noPush')}
                                </Badge>
                            </div>
                            <div className="truncate text-muted-foreground">
                                {t('account.devices.details', {
                                    platform,
                                    os: d.os_version,
                                    version: d.app_version || '—',
                                })}
                                {' · '}
                                {t('account.devices.lastSeen', {
                                    time: formatDateTime(d.last_seen_at),
                                })}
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
