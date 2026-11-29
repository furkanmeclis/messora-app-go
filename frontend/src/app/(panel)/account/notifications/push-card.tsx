'use client';

import { useEffect, useState, useTransition } from 'react';
import { BellRing, Laptop, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { useAgo } from '@/components/notification-center';
import { useT } from '@/i18n/client';
import { vapidKeyBytes } from '@/lib/notifications';
import type { Schemas } from '@/lib/types';
import {
    addPushDeviceAction,
    removePushDeviceAction,
    testPushAction,
} from './actions';

/** The push-only service worker and the scope it never controls pages in. */
const SW_URL = '/push-sw.js';
const SW_SCOPE = '/push/';
const DEVICE_KEY = 'messora.push.device';

function supported() {
    return (
        typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    );
}

async function registration(): Promise<ServiceWorkerRegistration> {
    const reg =
        (await navigator.serviceWorker.getRegistration(SW_SCOPE)) ??
        (await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE }));
    const worker = reg.installing ?? reg.waiting;
    if (!reg.active && worker) {
        await new Promise<void>((resolve) => {
            worker.addEventListener('statechange', () => {
                if (worker.state === 'activated') resolve();
            });
        });
    }
    return reg;
}

function readDevice(): string | null {
    try {
        return localStorage.getItem(DEVICE_KEY);
    } catch {
        return null;
    }
}

function writeDevice(id: string | null) {
    try {
        if (id) localStorage.setItem(DEVICE_KEY, id);
        else localStorage.removeItem(DEVICE_KEY);
    } catch {
        // storage blocked: only "this device" labelling is lost
    }
}

/**
 * Web push on this browser: subscribe with the platform's VAPID key
 * through a push-only service worker (no page caching), list and remove
 * the person's devices, send a test.
 */
export function PushCard({
    devices,
}: {
    devices: Schemas['PushSubscriptionList'];
}) {
    const t = useT();
    const ago = useAgo();
    const [pending, start] = useTransition();
    const [state, setState] = useState<
        'unknown' | 'unsupported' | 'denied' | 'off' | 'on'
    >('unknown');
    const [mine, setMine] = useState<string | null>(null);

    useEffect(() => {
        let alive = true;
        const set = (v: typeof state) => {
            if (alive) setState(v);
        };
        void (async () => {
            if (!supported()) return set('unsupported');
            setMine(readDevice());
            if (Notification.permission === 'denied') return set('denied');
            const reg = await navigator.serviceWorker
                .getRegistration(SW_SCOPE)
                .catch(() => undefined);
            const sub = await reg?.pushManager
                .getSubscription()
                .catch(() => null);
            set(sub ? 'on' : 'off');
        })();
        return () => {
            alive = false;
        };
    }, []);

    const enable = () =>
        start(async () => {
            try {
                const perm = await Notification.requestPermission();
                if (perm !== 'granted') {
                    setState(perm === 'denied' ? 'denied' : 'off');
                    return;
                }
                const reg = await registration();
                const sub =
                    (await reg.pushManager.getSubscription()) ??
                    (await reg.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: vapidKeyBytes(devices.public_key),
                    }));
                const json = sub.toJSON();
                const res = await addPushDeviceAction({
                    endpoint: sub.endpoint,
                    keys: {
                        p256dh: json.keys?.p256dh ?? '',
                        auth: json.keys?.auth ?? '',
                    },
                    user_agent: navigator.userAgent.slice(0, 300),
                });
                if (!res.ok) return void toast.error(res.message);
                writeDevice(res.data.id);
                setMine(res.data.id);
                setState('on');
                toast.success(t('notifications.push.enabled'));
            } catch (err) {
                toast.error(err instanceof Error ? err.message : String(err));
            }
        });

    const disable = () =>
        start(async () => {
            const reg = await navigator.serviceWorker.getRegistration(SW_SCOPE);
            const sub = await reg?.pushManager.getSubscription();
            await sub?.unsubscribe().catch(() => false);
            if (mine) await removePushDeviceAction(mine);
            writeDevice(null);
            setMine(null);
            setState('off');
        });

    const test = () =>
        start(async () => {
            const res = await testPushAction();
            if (!res.ok) return void toast.error(res.message);
            if (res.data.sent > 0) {
                toast.success(
                    t('notifications.push.testSent', { count: res.data.sent }),
                );
            } else toast.warning(t('notifications.push.testNone'));
        });

    const remove = (id: string) =>
        start(async () => {
            const res = await removePushDeviceAction(id);
            if (!res.ok) return void toast.error(res.message);
            toast.success(res.message);
            if (id === mine) {
                writeDevice(null);
                setMine(null);
            }
        });

    return (
        <Card data-testid="push-card">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <BellRing className="size-4 text-primary" />
                    {t('notifications.push.title')}
                </CardTitle>
                <CardDescription>
                    {t('notifications.push.description')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {!devices.enabled ? (
                    <Alert>
                        <AlertDescription>
                            {t('notifications.push.unavailable')}
                        </AlertDescription>
                    </Alert>
                ) : state === 'unsupported' ? (
                    <Alert>
                        <AlertDescription>
                            {t('notifications.push.unsupported')}
                        </AlertDescription>
                    </Alert>
                ) : state === 'denied' ? (
                    <Alert variant="destructive">
                        <AlertDescription>
                            {t('notifications.push.denied')}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {state === 'on' ? (
                            <Button
                                variant="outline"
                                onClick={disable}
                                disabled={pending}
                            >
                                {t('notifications.push.disable')}
                            </Button>
                        ) : (
                            <Button
                                onClick={enable}
                                disabled={pending || state === 'unknown'}
                            >
                                {t('notifications.push.enable')}
                            </Button>
                        )}
                        <Button
                            variant="ghost"
                            onClick={test}
                            disabled={pending || devices.items.length === 0}
                        >
                            {t('notifications.push.test')}
                        </Button>
                    </div>
                )}
                <div>
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                        {t('notifications.push.devices')}
                    </p>
                    {devices.items.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            {t('notifications.push.noDevices')}
                        </p>
                    ) : (
                        <ul className="divide-y rounded-lg border">
                            {devices.items.map((d) => (
                                <li
                                    key={d.id}
                                    className="flex items-center gap-3 px-3 py-2 text-sm"
                                >
                                    <Laptop className="size-4 shrink-0 text-muted-foreground" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate">
                                            {d.user_agent || '—'}
                                            {d.id === mine && (
                                                <span className="ml-2 rounded bg-primary/10 px-1.5 text-[11px] text-primary">
                                                    {t(
                                                        'notifications.push.thisDevice',
                                                    )}
                                                </span>
                                            )}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {d.last_used_at
                                                ? t(
                                                      'notifications.push.lastUsed',
                                                      {
                                                          time: ago(
                                                              d.last_used_at,
                                                          ),
                                                      },
                                                  )
                                                : t(
                                                      'notifications.push.neverUsed',
                                                  )}
                                        </span>
                                    </span>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        aria-label={t(
                                            'notifications.push.remove',
                                        )}
                                        onClick={() => remove(d.id)}
                                        disabled={pending}
                                    >
                                        <Trash2 className="size-4" />
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
