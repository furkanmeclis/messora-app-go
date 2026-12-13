'use client';

import { Badge } from '@/components/ui/badge';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { cn } from '@/lib/utils';

type Tool = Schemas['PlatformAdminMCPTool'];

const GROUPS: Tool['group'][] = [
    'errors',
    'mobile',
    'support',
    'companies',
    'system',
    'google',
];

/** The admin tools by group, writes marked (consent and the gate page). */
export function AdminToolGroups({
    tools,
    compact = false,
}: {
    tools: Tool[];
    compact?: boolean;
}) {
    const t = useT();
    return (
        <ul
            className={cn('grid gap-2', !compact && 'sm:grid-cols-2')}
            data-testid="admin-tool-groups"
        >
            {GROUPS.map((g) => {
                const list = tools.filter((x) => x.group === g);
                if (list.length === 0) return null;
                const writes = list.filter((x) => !x.read_only);
                return (
                    <li key={g} className="rounded-lg border p-3">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                            {t(`mcp.gate.groups.${g}`)}
                            <span className="text-xs font-normal text-muted-foreground">
                                {t('mcp.consent.tools', { count: list.length })}
                            </span>
                            {writes.length === 0 ? (
                                <Badge
                                    variant="secondary"
                                    className="text-[11px]"
                                >
                                    {t('mcp.gate.readOnly')}
                                </Badge>
                            ) : (
                                <Badge
                                    variant="outline"
                                    className="border-amber-300 text-[11px] text-amber-700 dark:text-amber-300"
                                >
                                    {t('mcp.gate.writes')}
                                </Badge>
                            )}
                        </div>
                        {!compact && (
                            <p className="mt-1 font-mono text-[11px] leading-relaxed text-muted-foreground">
                                {list.map((x) => x.name).join(' · ')}
                            </p>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
