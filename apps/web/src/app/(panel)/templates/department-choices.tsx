'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';

/**
 * The departments a new template is opened to (Departments mode), in the
 * template builder and on the offer screen.
 */
export function DepartmentChoices({
    departments,
    value,
    onChange,
}: {
    departments: Schemas['DepartmentRef'][];
    value: string[];
    onChange: (ids: string[]) => void;
}) {
    const t = useT();
    return (
        <>
            <ul className="grid gap-2 sm:grid-cols-2">
                {departments.map((dep) => (
                    <li key={dep.id}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/50 has-data-[state=checked]:border-primary/50 has-data-[state=checked]:bg-primary/5">
                            <Checkbox
                                checked={value.includes(dep.id)}
                                onCheckedChange={(on) =>
                                    onChange(
                                        on
                                            ? [...value, dep.id]
                                            : value.filter(
                                                  (id) => id !== dep.id,
                                              ),
                                    )
                                }
                            />
                            <span className="min-w-0 truncate">{dep.name}</span>
                        </label>
                    </li>
                ))}
            </ul>
            {value.length === 0 && (
                <p className="text-xs text-muted-foreground">
                    {t('templates.builder.departmentsNone')}
                </p>
            )}
        </>
    );
}
