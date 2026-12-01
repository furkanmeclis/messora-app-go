/**
 * The signed-in shell's routes. Native tabs show only the routes they
 * declare and redirect anything else to the first tab, so every route
 * file must be a tab, a module in the More tab's stack, or a screen that
 * covers the tabs. A test checks these lists against the route files.
 */

/** The tab bar, in order (`(more)` is the More tab's stack). */
export const TAB_ROUTES = [
    'inbox',
    'contacts',
    'notifications',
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
    'library',
    'support',
    'assistant',
    'analytics',
    'agents',
    'team',
    'channels',
    'developer',
    'audit',
    'settings',
] as const;

/** Screens above the tabs (src/app/(app)/inbox): a conversation and its panel. */
export const COVER_ROUTES = ['inbox/[id]', 'inbox/info', 'inbox/new'] as const;

/** A tab badge's text: nothing for zero, "99+" past 99. */
export function tabBadge(count: number): string | undefined {
    if (!count || count < 0) return undefined;
    return count > 99 ? '99+' : String(count);
}
