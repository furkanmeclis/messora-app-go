import { Lock } from 'lucide-react';
import { NotFoundPage } from '@/components/not-found';
import { requireMe } from '@/lib/server/auth';

/** Where requirePermission sends a member whose role may not open a page. */
export default async function NoAccessPage() {
    await requireMe();
    return <NotFoundPage text="noAccess" icon={<Lock />} />;
}
