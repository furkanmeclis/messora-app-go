import { useQuery } from '@tanstack/react-query';

import { unwrap, type Schemas } from '@/api/client';
import { qk } from '@/api/keys';
import { clientFor } from '@/api/use-api';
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
    ws: Pick<Workspace, 'origin' | 'name'> & { logoUrl?: string | null },
    appearance: Schemas['Appearance'] | null | undefined,
): WorkspaceBrand {
    if (!appearance)
        return { name: ws.name, logoUri: ws.logoUrl ?? null, accent: null };
    const accent = (appearance as { accent_color?: unknown }).accent_color;
    return {
        name: appearance.organization_name || ws.name,
        // The membership's logo URL names the workspace even at the shared
        // host, where /appearance/logo without a session is Messora's.
        logoUri:
            ws.logoUrl ??
            (appearance.logo
                ? `${ws.origin}/api/v1/appearance/logo?v=${encodeURIComponent(appearance.logo.version)}`
                : null),
        accent: typeof accent === 'string' && parseHex(accent) ? accent : null,
    };
}

/**
 * The workspace's appearance (GET /appearance): its name, logo and whether
 * the owner finished the setup. Cached per host for ten minutes.
 */
export function useAppearance(ws: Workspace | null) {
    return useQuery({
        queryKey: qk.appearance(ws?.id ?? '-'),
        enabled: Boolean(ws),
        staleTime: 10 * 60 * 1000,
        // The appearance is public; when it cannot be read the Messora
        // defaults are the right fallback, not an error.
        retry: false,
        queryFn: async () => {
            const res = await unwrap(clientFor(ws!).GET('/appearance'));
            return res.data;
        },
    });
}

/** The active workspace's brand, cached per host and usable offline. */
export function useWorkspaceBrand(ws: Workspace | null): WorkspaceBrand | null {
    const query = useAppearance(ws);
    if (!ws) return null;
    return brandFromAppearance(ws, query.data);
}
