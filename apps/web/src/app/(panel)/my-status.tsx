'use client';

import { useEffect, useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLocale, useT } from '@/i18n/client';
import { statusTone } from '@/lib/inbox-departments';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { getMyStatusAction, setMyStatusAction } from './departments/actions';

type Value = Schemas['MemberStatusValue'];

/** The member's own status in Departments mode (available / busy / on a
 * break with a return time). */
export function MyStatus() {
    const t = useT();
    const locale = useLocale();
    const [status, setStatus] = useState<Schemas['MemberStatus'] | null>(null);
    const [busy, start] = useTransition();
    useEffect(() => {
        let live = true;
        void getMyStatusAction().then((r) => {
            if (live && r.ok) setStatus(r.data);
        });
        return () => {
            live = false;
        };
    }, []);
    if (!status) return null;
    const set = (value: Value, minutes?: number) =>
        start(async () => {
            const r = await setMyStatusAction({
                status: value,
                ...(minutes
                    ? {
                          back_at: new Date(
                              Date.now() + minutes * 60_000,
                          ).toISOString(),
                      }
                    : {}),
            });
            if (notify(r)) setStatus(r.data);
        });
    const label = t(`departments.status.${status.status}`);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs hover:bg-muted"
                disabled={busy}
                data-testid="my-status"
            >
                <span
                    className={cn(
                        'size-2 rounded-full',
                        statusTone(status.status),
                    )}
                />
                {label}
                {status.back_at && (
                    <span className="text-muted-foreground">
                        ·{' '}
                        {new Date(status.back_at).toLocaleTimeString(locale, {
                            hour: '2-digit',
                            minute: '2-digit',
                        })}
                    </span>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>
                    {t('departments.status.title')}
                </DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => set('available')}>
                    <span
                        className={cn(
                            'size-2 rounded-full',
                            statusTone('available'),
                        )}
                    />
                    {t('departments.status.available')}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => set('busy')}>
                    <span
                        className={cn(
                            'size-2 rounded-full',
                            statusTone('busy'),
                        )}
                    />
                    {t('departments.status.busy')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                    {t('departments.status.break')}
                </DropdownMenuLabel>
                {[15, 30, 60].map((m) => (
                    <DropdownMenuItem key={m} onSelect={() => set('break', m)}>
                        <span
                            className={cn(
                                'size-2 rounded-full',
                                statusTone('break'),
                            )}
                        />
                        {t('departments.status.backIn', { minutes: m })}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
