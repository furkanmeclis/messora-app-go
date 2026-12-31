import 'server-only';

import { api } from '@/lib/server/api';
import { can } from '@/lib/server/auth';
import type { Me, Schemas } from '@/lib/types';

export type EditorData = {
    numbers: Schemas['PhoneNumber'][];
    automations: { id: string; name: string }[];
    attributeKeys: string[];
    settings: Schemas['AISettings'];
    /** Who a handed over conversation can be given to. */
    assignees: { id: string; name: string }[];
};

/** What the profile editor offers; lists the user may not read stay empty. */
export async function loadEditorData(me: Me): Promise<EditorData> {
    const optional = <T>(perm: string, path: string, fallback: T) =>
        can(me, perm)
            ? api<T>(path)
                  .then((r) => r.data)
                  .catch(() => fallback)
            : Promise.resolve(fallback);
    const [settings, numbers, automations, attributeKeys, assignees] =
        await Promise.all([
            api<Schemas['AISettings']>('/ai/settings').then((r) => r.data),
            optional<Schemas['PhoneNumber'][]>(
                'channels.read',
                '/channels/phone-numbers',
                [],
            ),
            optional<Schemas['Automation'][]>(
                'automations.read',
                '/automations',
                [],
            ),
            optional<string[]>('contacts.read', '/contacts/attribute-keys', []),
            optional<Schemas['ConversationAssignee'][]>(
                'conversations.reply',
                '/conversations/assignees',
                [],
            ),
        ]);
    return {
        settings,
        numbers,
        automations: automations.map((a) => ({ id: a.id, name: a.name })),
        attributeKeys,
        assignees: assignees.map((a) => ({ id: a.id, name: a.name })),
    };
}
