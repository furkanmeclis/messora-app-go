'use client';

import { useEffect, useState, useTransition } from 'react';
import { useMemberId } from '@/components/member';
import { notify } from '@/components/notify';
import { RESYNCED, useRealtimeEvents } from '@/components/realtime';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useLocale, useT } from '@/i18n/client';
import { statusTone } from '@/lib/inbox-departments';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';
import { getMyStatusAction, setMyStatusAction } from './departments/actions';

type Value = Schemas['MemberStatusValue'];
export type MyStatus = Schemas['MemberStatus'];

const BREAKS = [15, 30, 60];

/** The member's own status; null in a support session. */
export function useMyStatus(enabled: boolean) {
    const [status, setStatus] = useState<MyStatus | null>(null);
    const [busy, start] = useTransition();
    const [turn, setTurn] = useState(0);
    const me = useMemberId();
    useEffect(() => {
        if (!enabled) return;
        let live = true;
        void getMyStatusAction().then((r) => {
            if (live && r.ok) setStatus(r.data);
        });
        return () => {
            live = false;
        };
    }, [enabled, turn]);
    // Changed in another tab, on the phone, or by coming back.
    useRealtimeEvents((_, e) => {
        if (
            enabled &&
            (e.type === RESYNCED ||
                (e.type === 'presence.updated' && e.user_id === me))
        )
            setTurn((n) => n + 1);
    });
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
    return { status: enabled ? status : null, busy, set };
}

export function StatusDot({
    status,
    className,
}: {
    status: MyStatus['status'];
    className?: string;
}) {
    return (
        <span
            aria-hidden
            className={cn(
                'size-2 shrink-0 rounded-full',
                statusTone(status),
                className,
            )}
        />
    );
}

/** "Available", or "Back at 14:30" during a break with a return time. */
export function useStatusText() {
    const t = useT();
    const locale = useLocale();
    return (s: MyStatus) =>
        s.status === 'break' && s.back_at
            ? t('departments.status.until', {
                  time: new Date(s.back_at).toLocaleTimeString(locale, {
                      hour: '2-digit',
                      minute: '2-digit',
                  }),
              })
            : t(`departments.status.${s.status}`);
}

/**
 * Available, busy or on a break, one tap each; a break asks when the
 * member is back.
 */
export function StatusPicker({
    status,
    busy,
    set,
    assigns,
}: {
    status: MyStatus;
    busy: boolean;
    set: (value: Value, minutes?: number) => void;
    /** Automatic assignment looks at it (Departments mode). */
    assigns: boolean;
}) {
    const t = useT();
    const [asking, setAsking] = useState(false);
    const onBreak = asking || status.status === 'break';
    return (
        <div data-testid="my-status" className="space-y-2">
            <div
                role="group"
                aria-label={t('departments.status.title')}
                className="flex gap-0.5 rounded-xl bg-muted p-0.5"
            >
                {(['available', 'busy', 'break'] as const).map((v) => {
                    const on =
                        v === 'break'
                            ? onBreak
                            : !asking && status.status === v;
                    return (
                        // Menu items, so that the arrow keys reach them; the
                        // menu stays open to show what changed.
                        <DropdownMenuItem
                            key={v}
                            role="menuitemradio"
                            aria-checked={on}
                            disabled={busy}
                            onSelect={(e) => {
                                e.preventDefault();
                                setAsking(v === 'break');
                                if (v !== 'break') set(v);
                            }}
                            className={cn(
                                'h-8 flex-1 justify-center gap-1.5 rounded-lg px-2 text-xs font-medium',
                                on
                                    ? 'bg-background text-foreground shadow-xs focus:bg-background'
                                    : 'text-muted-foreground',
                            )}
                        >
                            <StatusDot status={v} />
                            <span className="truncate">
                                {t(`departments.status.${v}`)}
                            </span>
                        </DropdownMenuItem>
                    );
                })}
            </div>
            <p className="px-1 text-xs text-muted-foreground">
                {t(
                    assigns
                        ? 'departments.status.hint'
                        : 'departments.status.teamHint',
                )}
            </p>
            {onBreak && (
                <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                        {t('departments.status.breakFor')}
                    </span>
                    {BREAKS.map((m) => (
                        <DropdownMenuItem
                            key={m}
                            disabled={busy}
                            onSelect={(e) => {
                                e.preventDefault();
                                setAsking(false);
                                set('break', m);
                            }}
                            className="h-7 shrink-0 rounded-lg border px-2 text-xs font-medium"
                        >
                            {t('departments.status.minutes', { minutes: m })}
                        </DropdownMenuItem>
                    ))}
                </div>
            )}
        </div>
    );
}
