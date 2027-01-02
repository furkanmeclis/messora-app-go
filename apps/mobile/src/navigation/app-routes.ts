/**
 * The signed-in shell's routes. Native tabs show only the routes they
 * declare and redirect anything else to the first tab, so every route
 * file must be a tab, a module in the More tab's stack, or a screen that
 * covers the tabs. A test checks these lists against the route files.
 */

/**
 * The tab bar, in order (`(more)` is the More tab's stack). A member sees
 * either `assistant` (Ora) or `alerts` (the notifications).
 */
export const TAB_ROUTES = [
    'inbox',
    'contacts',
    'assistant',
    'alerts',
    'search',
    '(more)',
] as const;

/** Modules pushed in the More tab's stack (src/app/(app)/(tabs)/(more)). */
export const MORE_ROUTES = [
    'more',
    'overview',
    'campaigns',
    'templates',
    'automations',
    'offers',
    'tickets',
    'library',
    'support',
    'ora',
    'analytics',
    'agents',
    'questions',
    'answer-reviews',
    'team',
    'channels',
    'ai-apps',
    'audit',
    'market',
    'settings',
] as const;

/**
 * Screens above the tabs (src/app/(app)/*): a conversation, its panel and
 * a new one, and the other chats (the assistant's, a support ticket), whose
 * composers belong on the screen's bottom edge, not under the tab bar;
 * and the notifications, which the bell and links open from anywhere.
 */
export const COVER_ROUTES = [
    'inbox/[id]',
    'inbox/info',
    'inbox/new',
    'assistant/[id]',
    'assistant/file/[id]',
    'assistant/routines',
    'assistant/settings',
    'support/[id]',
    'notifications/index',
    'notifications/preferences',
] as const;

/** A tab badge's text: nothing for zero, "99+" past 99. */
export function tabBadge(count: number): string | undefined {
    if (!count || count < 0) return undefined;
    return count > 99 ? '99+' : String(count);
}
