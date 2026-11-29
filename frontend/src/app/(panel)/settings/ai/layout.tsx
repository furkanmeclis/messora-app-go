import { requirePermission } from '@/lib/server/auth';
import { SettingsHeading } from '../heading';

/** Settings → AI: its pages are entries of the settings navigation. */
export default async function AISettingsLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    await requirePermission('ai.read');
    return (
        <>
            <SettingsHeading page="ai" />
            {children}
        </>
    );
}
