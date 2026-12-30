import 'server-only';
import { api } from '@/lib/server/api';
import type { Me, Schemas } from '@/lib/types';

/**
 * Whether the ClickFix connection may be suggested to the member: only to
 * who can install extensions, while the workspace sees the extension and has
 * not installed it.
 */
export async function mayOfferClickfix(me: Me): Promise<boolean> {
    if (!me.permissions.includes('extensions.manage')) return false;
    try {
        const { data } = await api<Schemas['Extension']>(
            '/extensions/clickfix',
        );
        return !data.installed;
    } catch {
        return false; // not visible here, or not known right now
    }
}
