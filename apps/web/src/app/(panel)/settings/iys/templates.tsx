'use client';

import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useT } from '@/i18n/client';
import type { Schemas } from '@/lib/types';
import { Section } from '../section';

/** What the marketing templates seem to lack for İYS (hints only). */
export function IysTemplates({
    checks,
}: {
    checks: Schemas['IysTemplateCheck'][];
}) {
    const t = useT();
    return (
        <Section
            title={t('iys.templates.title')}
            description={t('iys.templates.description')}
        >
            {checks.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    {t('iys.templates.empty')}
                </p>
            ) : (
                <ul className="divide-y" data-testid="iys-template-checks">
                    {checks.map((c) => (
                        <li
                            key={c.template.id}
                            className="space-y-1 py-3"
                            data-findings={c.findings.length}
                        >
                            <p className="text-sm font-medium">
                                {c.template.name}{' '}
                                <span className="text-xs text-muted-foreground">
                                    {c.template.language}
                                </span>
                            </p>
                            {c.findings.length === 0 ? (
                                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <CircleCheck className="size-3.5 text-success" />
                                    {t('iys.templates.ok')}
                                </p>
                            ) : (
                                <ul className="space-y-0.5">
                                    {c.findings.map((f) => (
                                        <li
                                            key={f}
                                            className="flex items-center gap-1.5 text-xs"
                                        >
                                            <TriangleAlert className="size-3.5 text-amber-600" />
                                            {t(`iys.templates.findings.${f}`)}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Section>
    );
}
