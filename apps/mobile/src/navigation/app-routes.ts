/**
 * Every route of the signed-in shell. Expo Router renders only the screens
 * a layout declares, so a module missing here is a blank screen (the app
 * showed nothing at all before this list existed); a test checks it against
 * the route files.
 */
export const APP_ROUTES = [
    'inbox',
    'overview',
    'contacts',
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
    'notifications',
    'search',
    'settings',
    'more',
] as const;
