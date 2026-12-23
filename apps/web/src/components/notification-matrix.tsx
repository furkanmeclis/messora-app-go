'use client';

import { Lock } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useT } from '@/i18n/client';
import type { MessageKey } from '@/i18n/translate';
import { cn } from '@/lib/utils';

export type Channel = 'in_app' | 'push' | 'mobile_push' | 'email';
export const CHANNELS: Channel[] = ['in_app', 'push', 'mobile_push', 'email'];

export type MatrixRow = {
    kind: string;
    category: string;
    in_app: boolean;
    push: boolean;
    mobile_push: boolean;
    email: boolean;
    /** The value of the next level (workspace or Messora default). */
    defaults: Record<Channel, boolean>;
    locked: string[];
};

/**
 * The event × channel matrix of notification preferences, grouped by
 * category. A switch that differs from the next level's default is
 * marked, so the person sees what they chose themselves.
 */
export function NotificationMatrix({
    rows,
    onChange,
    disabled,
}: {
    rows: MatrixRow[];
    onChange: (kind: string, channel: Channel, on: boolean) => void;
    disabled?: boolean;
}) {
    const t = useT();
    const categories = [...new Set(rows.map((r) => r.category))];
    return (
        <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm sm:min-w-[38rem]">
                <thead>
                    <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <th className="px-3 py-2.5 text-left font-medium sm:px-4">
                            {t('notifications.prefs.event')}
                        </th>
                        {CHANNELS.map((c) => (
                            <th
                                key={c}
                                className="w-[3.25rem] px-0.5 py-2.5 text-center text-[10px] font-medium sm:w-24 sm:px-2 sm:text-xs"
                            >
                                {t(`notifications.channels.${c}`)}
                            </th>
                        ))}
                    </tr>
                </thead>
                {categories.map((cat) => (
                    <tbody key={cat} className="border-b last:border-b-0">
                        <tr>
                            <th
                                colSpan={CHANNELS.length + 1}
                                className="bg-muted/20 px-4 pt-3 pb-1.5 text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase"
                            >
                                {t(
                                    `notifications.categories.${cat}` as MessageKey,
                                )}
                            </th>
                        </tr>
                        {rows
                            .filter((r) => r.category === cat)
                            .map((r) => (
                                <tr
                                    key={r.kind}
                                    data-testid="notification-pref"
                                    data-kind={r.kind}
                                    className="border-t first:border-t-0"
                                >
                                    <td className="px-3 py-2.5 sm:px-4">
                                        {t(
                                            `notifications.kinds.${r.kind}` as MessageKey,
                                        )}
                                    </td>
                                    {CHANNELS.map((c) => {
                                        const locked = r.locked.includes(c);
                                        const changed = r[c] !== r.defaults[c];
                                        return (
                                            <td
                                                key={c}
                                                className="px-1 py-2.5 text-center sm:px-2"
                                            >
                                                <span className="relative inline-flex items-center justify-center">
                                                    <Switch
                                                        checked={r[c]}
                                                        disabled={
                                                            disabled || locked
                                                        }
                                                        aria-label={`${t(`notifications.kinds.${r.kind}` as MessageKey)} — ${t(`notifications.channels.${c}`)}`}
                                                        title={
                                                            locked
                                                                ? t(
                                                                      'notifications.locked',
                                                                  )
                                                                : t(
                                                                      'notifications.defaultHint',
                                                                      {
                                                                          value: t(
                                                                              r
                                                                                  .defaults[
                                                                                  c
                                                                              ]
                                                                                  ? 'notifications.on'
                                                                                  : 'notifications.off',
                                                                          ),
                                                                      },
                                                                  )
                                                        }
                                                        data-channel={c}
                                                        onCheckedChange={(v) =>
                                                            onChange(
                                                                r.kind,
                                                                c,
                                                                v,
                                                            )
                                                        }
                                                    />
                                                    {locked && (
                                                        <Lock className="absolute -right-4 size-3 text-muted-foreground" />
                                                    )}
                                                    {!locked && (
                                                        <span
                                                            aria-hidden
                                                            className={cn(
                                                                'absolute -right-3 size-1.5 rounded-full bg-primary transition-opacity',
                                                                changed
                                                                    ? 'opacity-100'
                                                                    : 'opacity-0',
                                                            )}
                                                        />
                                                    )}
                                                </span>
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                    </tbody>
                ))}
            </table>
        </div>
    );
}
