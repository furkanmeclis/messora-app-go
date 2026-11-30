'use client';

import { useCallback, useState } from 'react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from 'fumadocs-ui/components/ui/popover';
import { ThemeSwitch } from 'fumadocs-ui/layouts/shared/slots/theme-switch';

/** The public status document (same origin, no sign-in). */
const STATUS_URL = '/api/v1/status';

type State =
    | 'operational'
    | 'degraded'
    | 'partial_outage'
    | 'major_outage'
    | 'maintenance';

type Status = {
    status: State;
    components: { key: string; name: { en: string }; status: State }[];
    updated_at?: string;
};

const LABEL: Record<State, string> = {
    operational: 'Operational',
    degraded: 'Degraded performance',
    partial_outage: 'Partial outage',
    major_outage: 'Major outage',
    maintenance: 'Under maintenance',
};

const DOT: Record<State, string> = {
    operational: 'bg-emerald-500',
    degraded: 'bg-amber-500',
    partial_outage: 'bg-orange-500',
    major_outage: 'bg-red-500',
    maintenance: 'bg-sky-500',
};

function Dot({ state }: { state: State | undefined }) {
    return (
        <span
            aria-hidden
            className={`size-2 shrink-0 rounded-full ${state ? (DOT[state] ?? 'bg-fd-muted-foreground') : 'bg-fd-muted-foreground/50'}`}
        />
    );
}

/**
 * The bottom of the sidebar: the API version, the services' health (read
 * when the popover opens) and the theme switch.
 */
export function SidebarFooter() {
    const [status, setStatus] = useState<Status | null>(null);
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setFailed(false);
        try {
            const res = await fetch(STATUS_URL, {
                headers: { accept: 'application/json' },
                cache: 'no-store',
            });
            if (!res.ok) throw new Error(String(res.status));
            setStatus((await res.json()) as Status);
        } catch {
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, []);

    return (
        <div className="flex items-center gap-2 text-fd-muted-foreground">
            <span className="rounded-md border bg-fd-secondary/50 px-1.5 py-0.5 font-mono text-[11px] font-medium tracking-wide">
                API v1
            </span>
            <Popover
                onOpenChange={(open) => {
                    if (open) void load();
                }}
            >
                <PopoverTrigger className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground">
                    <Dot state={status?.status} />
                    System health
                </PopoverTrigger>
                <PopoverContent
                    align="start"
                    className="w-72 p-3 text-sm"
                    aria-label="System health"
                >
                    <p className="mb-2 font-medium text-fd-popover-foreground">
                        {status
                            ? LABEL[status.status] ?? status.status
                            : 'System health'}
                    </p>
                    {failed ? (
                        <p className="text-fd-muted-foreground">
                            The service status could not be loaded.
                        </p>
                    ) : !status ? (
                        <p className="text-fd-muted-foreground">
                            {loading ? 'Loading…' : ''}
                        </p>
                    ) : (
                        <ul className="flex flex-col gap-1.5">
                            {status.components.map((c) => (
                                <li
                                    key={c.key}
                                    className="flex items-center gap-2"
                                >
                                    <Dot state={c.status} />
                                    <span className="text-fd-popover-foreground">
                                        {c.name.en}
                                    </span>
                                    <span className="ms-auto text-xs text-fd-muted-foreground">
                                        {LABEL[c.status] ?? c.status}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </PopoverContent>
            </Popover>
            <ThemeSwitch className="ms-auto p-0" />
        </div>
    );
}
