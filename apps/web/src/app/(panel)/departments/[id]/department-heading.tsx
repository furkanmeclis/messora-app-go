import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { getT } from '@/i18n/server';
import type { Schemas } from '@/lib/types';
import { PageHeading } from '../../panel-header';
import { DepartmentTabs } from './department-tabs';

/** The heading and tabs of one department's pages. */
export async function DepartmentHeading({
    department,
    sla,
}: {
    department: Schemas['Department'];
    sla: boolean;
}) {
    const t = await getT();
    return (
        <>
            <Link
                href="/departments"
                className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft className="size-4" /> {t('departments.title')}
            </Link>
            <PageHeading
                title={department.name}
                description={department.description || `@${department.code}`}
                actions={
                    <>
                        <Badge variant="outline" className="font-mono">
                            @{department.code}
                        </Badge>
                        {department.is_default && (
                            <Badge variant="secondary">
                                {t('departments.isDefault')}
                            </Badge>
                        )}
                        {department.status !== 'active' && (
                            <Badge variant="outline">
                                {t('departments.archived')}
                            </Badge>
                        )}
                    </>
                }
            />
            <DepartmentTabs
                id={department.id}
                members={department.members?.length ?? 0}
                sla={sla}
            />
        </>
    );
}
