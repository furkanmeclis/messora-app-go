import type { Metadata } from 'next';
import { Lock } from 'lucide-react';
import { NotFoundPage } from '@/components/not-found';
import { getT } from '@/i18n/server';
import { requireMe } from '@/lib/server/auth';

export async function generateMetadata(): Promise<Metadata> {
    return { title: (await getT())('common.noAccess.title') };
}

/** Where requirePermission sends a member whose role may not open a page. */
export default async function NoAccessPage() {
    await requireMe();
    return <NotFoundPage text="noAccess" icon={<Lock />} />;
}
