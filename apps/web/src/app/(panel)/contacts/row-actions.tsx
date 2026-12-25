'use client';

import { Fragment } from 'react';
import { Ellipsis } from 'lucide-react';
import type { MenuGroup } from '@/components/context-menu';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useT } from '@/i18n/client';

/** The "…" menu of a table row; the same items as on right-click. */
export function RowActions({
    name,
    groups,
}: {
    /** What the row is called, for the button's name. */
    name: string;
    groups: MenuGroup[];
}) {
    const t = useT();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('table.actionsFor', { name })}
                >
                    <Ellipsis />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto">
                {groups
                    .filter((g) => g.length > 0)
                    .map((g, i) => (
                        <Fragment key={g[0]!.id}>
                            {i > 0 && <DropdownMenuSeparator />}
                            {g.map(({ id, label, icon: Icon, danger, run }) => (
                                <DropdownMenuItem
                                    key={id}
                                    variant={danger ? 'destructive' : 'default'}
                                    onSelect={run}
                                >
                                    {Icon && <Icon />}
                                    {label}
                                </DropdownMenuItem>
                            ))}
                        </Fragment>
                    ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
