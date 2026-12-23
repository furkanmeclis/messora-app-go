import Link from 'next/link';
import { getT } from '@/i18n/server';
import { WEEKDAYS, type BusinessHours } from '@/lib/departments';
import type { Schemas } from '@/lib/types';
import { Section } from '../../settings/section';

/** How the department works, beside its members. */
export async function DepartmentFacts({
    department: d,
    presence,
}: {
    department: Schemas['Department'];
    presence: Schemas['DepartmentPresence'][];
}) {
    const t = await getT();
    const hours = (d.business_hours as BusinessHours | null | undefined) ?? {};
    const days = WEEKDAYS.filter((day) => (hours[day] ?? []).length > 0);
    const facts: [string, React.ReactNode][] = [
        [
            t('departments.facts.available'),
            t('departments.facts.availableOf', {
                available: presence.filter((p) => p.status === 'available')
                    .length,
                total: d.members?.length ?? 0,
            }),
        ],
        [
            t('departments.facts.open'),
            presence.reduce((n, p) => n + p.open_count, 0),
        ],
        [
            t('departments.fields.assignmentMode'),
            t(`departments.assignmentShort.${d.assignment_mode}`),
        ],
        [
            t('departments.fields.memberCap'),
            d.member_cap ?? t('departments.facts.noLimit'),
        ],
        [
            t('departments.fields.businessHours'),
            days.length === 0 ? (
                t('departments.facts.always')
            ) : (
                <ul className="space-y-0.5">
                    {days.map((day) => (
                        <li key={day} className="flex justify-between gap-3">
                            <span className="text-muted-foreground">
                                {t(`departments.hours.days.${day}`)}
                            </span>
                            <span className="text-right tabular-nums">
                                {(hours[day] ?? [])
                                    .map((s) => `${s.start}–${s.end}`)
                                    .join(', ')}
                            </span>
                        </li>
                    ))}
                </ul>
            ),
        ],
    ];
    return (
        <Section title={t('departments.facts.title')}>
            <dl className="space-y-4 text-sm">
                {facts.map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-xs text-muted-foreground">
                            {label}
                        </dt>
                        <dd className="mt-0.5 font-medium">{value}</dd>
                    </div>
                ))}
            </dl>
            <Link
                href={`/departments/${d.id}/settings`}
                className="inline-block text-sm text-primary hover:underline"
            >
                {t('departments.facts.change')}
            </Link>
        </Section>
    );
}
