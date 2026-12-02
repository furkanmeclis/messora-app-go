import { notFound } from 'next/navigation';
import { requireMe } from '@/lib/server/auth';
import { partnerEnabled } from '@/lib/server/partner';
import { PartnerNav } from './partner-ui';

/** The provider pages: only for workspaces with the partner feature
 * (docs/PARTNERS.md "Panel"); others get a 404, like the API's section. */
export default async function PartnerLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const me = await requireMe();
    if (!(await partnerEnabled(me))) notFound();
    return (
        <>
            <PartnerNav />
            {children}
        </>
    );
}
