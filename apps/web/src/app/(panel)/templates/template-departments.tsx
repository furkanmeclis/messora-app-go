'use client';

import { useState, useTransition } from 'react';
import { notify } from '@/components/notify';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useT } from '@/i18n/client';
import type { Schemas, Template } from '@/lib/types';
import { setTemplateDepartmentsAction } from './actions';

/** Which departments a template is opened to (Departments mode). */
export function TemplateDepartments({
    template,
    departments,
}: {
    template: Template;
    departments: Schemas['DepartmentRef'][];
}) {
    const t = useT();
    const initial = (template.departments ?? []).map((d) => d.id);
    const [server, setServer] = useState(initial);
    const [ids, setIds] = useState(initial);
    const [busy, start] = useTransition();
    const dirty = [...ids].sort().join() !== [...server].sort().join();
    const save = () =>
        start(async () => {
            const r = await setTemplateDepartmentsAction(template.id, ids);
            if (notify(r)) setServer(ids);
        });
    return (
        <div
            className="space-y-2 rounded-xl border p-3"
            data-testid="template-departments"
        >
            <p className="text-sm font-medium">
                {t('approvals.templateDepartments')}
            </p>
            <p className="text-xs text-muted-foreground">
                {t('approvals.templateDepartmentsHint')}
            </p>
            <ul className="grid gap-1.5 sm:grid-cols-2">
                {departments.map((d) => (
                    <li key={d.id}>
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={ids.includes(d.id)}
                                onCheckedChange={(on) =>
                                    setIds((x) =>
                                        on
                                            ? [...x, d.id]
                                            : x.filter((y) => y !== d.id),
                                    )
                                }
                            />
                            {d.name}
                        </label>
                    </li>
                ))}
            </ul>
            {dirty && (
                <Button size="sm" disabled={busy} onClick={save}>
                    {t('common.save')}
                </Button>
            )}
        </div>
    );
}
