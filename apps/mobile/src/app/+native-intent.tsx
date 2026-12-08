import { nativeIntentPath } from '@/navigation/app-links';

/**
 * Every universal link, App Link and `messora://` URL, also on a cold
 * start, goes to the `/open` screen, which picks the workspace and the
 * screen (docs/DEEP_LINKS.md).
 */
export function redirectSystemPath({
    path,
}: {
    path: string;
    initial: boolean;
}) {
    try {
        return nativeIntentPath(path);
    } catch {
        return '/';
    }
}
