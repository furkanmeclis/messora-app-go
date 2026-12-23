import 'server-only';

import { headers } from 'next/headers';

/**
 * Whether this render is the refresh Next adds to a server action's
 * response (the action set a cookie). The sign-in forms navigate
 * themselves after their action; a page that redirects in that refresh as
 * well empties the screen until the first page of the panel has loaded,
 * and loads that page twice.
 */
export async function isActionRender(): Promise<boolean> {
    return (await headers()).has('next-action');
}
