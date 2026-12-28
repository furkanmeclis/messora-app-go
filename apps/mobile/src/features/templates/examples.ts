import type { Schemas } from '@/api/client';

import { shapeOf } from './params';

/**
 * Example values of a template's variables as Meta approved them, for
 * previews: "Hi Ayşe" reads better than "Hi {{1}}".
 */
export function exampleText(t: Schemas['Template']): {
    header: Record<string, string>;
    body: Record<string, string>;
} {
    const header: Record<string, string> = {};
    const body: Record<string, string> = {};
    for (const [k, v] of Object.entries(shapeOf(t).examples)) {
        if (k.startsWith('header:')) header[k.slice(7)] = v;
        else if (k.startsWith('body:')) body[k.slice(5)] = v;
    }
    return { header, body };
}
