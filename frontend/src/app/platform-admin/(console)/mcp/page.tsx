import type { Metadata } from 'next';
import { Plug } from 'lucide-react';
import { getT } from '@/i18n/server';
import { papi } from '@/lib/server/platform';
import type { Schemas } from '@/lib/types';
import { Heading } from '../heading';
import { apiQuery, pageParams } from '../table-params';
import { McpConnectionList } from './mcp-client';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getT();
    return { title: t('mcp.admin.title') };
}

/** Every workspace's MCP connections (Phase 18 P10). */
export default async function McpConnectionsPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | undefined>>;
}) {
    const sp = await searchParams;
    const { page, limit } = pageParams(sp, []);
    const q = apiQuery(sp, ['q', 'status', 'tenant_id'], { page, limit });
    const [t, list] = await Promise.all([
        getT(),
        papi<Schemas['PlatformMCPConnection'][]>(
            `/platform/mcp/connections?${q}`,
        ),
    ]);
    const summary = (list.summary ?? {
        active: 0,
        tenants: 0,
        tool_calls: 0,
    }) as Schemas['PlatformMCPConnectionListResponse']['summary'];
    return (
        <>
            <Heading
                icon={<Plug />}
                title={t('mcp.admin.title')}
                description={t('mcp.admin.description')}
            />
            <McpConnectionList
                rows={list.data}
                total={list.total ?? list.data.length}
                page={page}
                pageSize={limit}
                summary={summary}
            />
        </>
    );
}
