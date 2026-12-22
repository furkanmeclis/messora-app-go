import type { Metadata } from 'next';
import { getT } from '@/i18n/server';
import { api } from '@/lib/server/api';
import { can, requireMe } from '@/lib/server/auth';
import type { Schemas } from '@/lib/types';
import { FeatureLockedPage } from '@/components/feature-intro';
import { UpgradeHint } from '@/components/plan-hint';
import { planCatalog } from '@/lib/server/plan-catalog';
import { SettingsHeading } from '../heading';
import {
    ConnectionsTable,
    EndpointCard,
    PacksCard,
} from './connected-apps-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('settingsNav.pages.mcp.title') };
}

/**
 * Connected apps: the workspace's MCP address, how to
 * connect Claude, ChatGPT, Cursor or VS Code, the plan's tool packs and
 * the AI clients connected as the member (every member's for admins).
 */
export default async function ConnectedAppsPage({
    searchParams,
}: {
    searchParams: Promise<{ scope?: string }>;
}) {
    const me = await requireMe();
    const t = await getT();
    const admin = can(me, 'api_keys.manage');
    const scope =
        admin && (await searchParams).scope === 'workspace'
            ? 'workspace'
            : 'mine';
    const [info, connections] = await Promise.all([
        api<Schemas['MCPInfo']>('/mcp/info').then((r) => r.data),
        api<Schemas['MCPConnection'][]>(`/mcp/connections?scope=${scope}`).then(
            (r) => r.data,
        ),
    ]);
    if (!info.in_plan && connections.length === 0) {
        return (
            <FeatureLockedPage
                feature="mcp_server"
                plans={await planCatalog()}
                states={me.tenant?.plan?.extensions}
            />
        );
    }
    return (
        <>
            <SettingsHeading page="mcp" />
            {!info.in_plan && (
                <div className="mb-4">
                    <UpgradeHint
                        testId="mcp-locked"
                        feature="mcp_server"
                        states={me.tenant?.plan?.extensions}
                    >
                        {t('mcp.consent.planBody')}
                    </UpgradeHint>
                </div>
            )}
            <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <EndpointCard endpoint={info.endpoint} />
                <PacksCard info={info} />
            </div>
            <ConnectionsTable
                connections={connections}
                admin={admin}
                scope={scope}
            />
        </>
    );
}
