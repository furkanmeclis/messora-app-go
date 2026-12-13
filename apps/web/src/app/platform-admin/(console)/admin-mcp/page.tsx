import type { Metadata } from 'next';
import { BotMessageSquare, TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { CopyField } from '../copy-field';
import { Heading } from '../heading';
import { AdminMcpConnections } from './connections';
import { AdminToolGroups } from './tool-groups';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mcp.gate.title') };
}

/** The admin MCP gate (docs/MCP.md "Admin gate"): address, tools, connections. */
export default async function AdminMcpPage() {
    const [t, info, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformAdminMCPInfo']>('/platform/admin-mcp/info'),
        papi<Schemas['PlatformAdminMCPConnection'][]>(
            '/platform/admin-mcp/connections',
        ),
    ]);
    return (
        <>
            <Heading
                icon={<BotMessageSquare />}
                title={t('mcp.gate.title')}
                description={t('mcp.gate.description')}
            />
            <div className="grid gap-6">
                <section className="rounded-2xl border bg-card p-5 shadow-xs">
                    <h2 className="text-sm font-semibold">
                        {t('mcp.gate.endpointTitle')}
                    </h2>
                    <p className="mt-1 mb-3 text-sm text-muted-foreground">
                        {t('mcp.gate.endpointHint')}
                    </p>
                    <CopyField
                        value={info.data.endpoint}
                        testId="admin-mcp-endpoint"
                    />
                    <Alert className="mt-4">
                        <TriangleAlert />
                        <AlertDescription>
                            {t('mcp.gate.warning')}
                        </AlertDescription>
                    </Alert>
                </section>
                <section>
                    <h2 className="mb-3 text-sm font-semibold">
                        {t('mcp.gate.toolsTitle')}
                    </h2>
                    <AdminToolGroups tools={info.data.tools} />
                </section>
                <section>
                    <h2 className="mb-3 text-sm font-semibold">
                        {t('mcp.gate.connectionsTitle')}
                    </h2>
                    <AdminMcpConnections rows={list.data} />
                </section>
            </div>
        </>
    );
}
