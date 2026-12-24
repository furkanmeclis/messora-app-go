// Replies a member started but did not send, kept per conversation in the
// browser tab: opening another chat, going back or signing in again does not
// lose them. Never on the server, gone with the tab.

const PREFIX = 'reply-draft:';
const listeners = new Set<() => void>();

const keyOf = (member: string, conversation: string) =>
    `${PREFIX}${member}:${conversation}`;

function store(): Storage | null {
    try {
        return typeof window === 'undefined' ? null : window.sessionStorage;
    } catch {
        return null;
    }
}

export function readDraft(member: string, conversation: string): string {
    return store()?.getItem(keyOf(member, conversation)) ?? '';
}

/** Keeps the text; an empty one is forgotten. */
export function writeDraft(member: string, conversation: string, text: string) {
    const key = keyOf(member, conversation);
    const s = store();
    if (!s) return;
    const had = s.getItem(key) !== null;
    try {
        if (text.trim()) s.setItem(key, text);
        else s.removeItem(key);
    } catch {
        // A full or blocked storage only loses the convenience.
    }
    // The list marks which chats have one, not what it says.
    if (had !== !!text.trim()) listeners.forEach((l) => l());
}

export function onDrafts(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** The member's conversations with a draft, as one comparable string. */
export function draftedConversations(member: string): string {
    const s = store();
    if (!s) return '';
    const prefix = keyOf(member, '');
    const ids: string[] = [];
    for (let i = 0; i < s.length; i++) {
        const k = s.key(i);
        if (k?.startsWith(prefix)) ids.push(k.slice(prefix.length));
    }
    return ids.sort().join(',');
}
