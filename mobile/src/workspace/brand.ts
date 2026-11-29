import { useQuery } from '@tanstack/react-query';

import { createApiClient, unwrap, type Schemas } from '@/api/client';
import { wsKey } from '@/api/query';
import { parseHex } from '@/design/color';

import type { Workspace } from './workspaces';

/** What the app shows of a workspace's own branding. */
export type WorkspaceBrand = {
    name: string;
    /** Logo URL with a cache key, or null for the Messora mark. */
    logoUri: string | null;
    /** Accent colour (#rrggbb), or null for Messora's indigo. */
    accent: string | null;
};

/**
 * Brand from the workspace's appearance. `accent_color` is read when the API
 * sends one: today the panel shares Messora's palette across workspaces and
 * only the name and logo are per workspace.
 */
export function brandFromAppearance(
    ws: Pick<Workspace, 'origin' | 'name'>,
    appearance: Schemas['Appearance'] | null | undefined,
): WorkspaceBrand {
    if (!appearance) return { name: ws.name, logoUri: null, accent: null };
    const accent = (appearance as { accent_color?: unknown }).accent_color;
    return {
        name: appearance.organization_name || ws.name,
        logoUri: appearance.logo
            ? `${ws.origin}/api/v1/appearance/logo?v=${encodeURIComponent(appearance.logo.version)}`
            : null,
        accent: typeof accent === 'string' && parseHex(accent) ? accent : null,
    };
}

/** The active workspace's brand, cached per host and usable offline. */
export function useWorkspaceBrand(ws: Workspace | null): WorkspaceBrand | null {
    const query = useQuery({
        queryKey: wsKey(ws?.host ?? '-', 'appearance'),
        enabled: Boolean(ws),
        staleTime: 10 * 60 * 1000,
        // Until the mobile sign-in exists (Mobile 2/4) the API may refuse the
        // call; the Messora defaults are the right fallback, not an error.
        retry: false,
        queryFn: async () => {
            const client = createApiClient({
                origin: ws!.origin,
                host: ws!.host,
            });
            const res = await unwrap(client.GET('/appearance'));
            return res.data;
        },
    });
    if (!ws) return null;
    return brandFromAppearance(ws, query.data);
}
